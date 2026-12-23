import { getEnv, getSupabase } from './config.js';
import { IDBCache } from './idb-cache.js';
import {
  DASHBOARD_CACHE_KEY,
  getDashboardStoreName,
  recalculateOverallMetrics,
  revalidateDashboardData
} from './api.js';

export const SCHOOL_UPDATED_EVENT = 'delima:school-updated';

let cachedClient = null;
let presenceChannel = null;
let tableChannel = null;
let sessionUUID = null;
let presenceCallback = null;
let presenceActive = false;
let tableActive = false;
let presenceConnecting = false;
let tableConnecting = false;
let presenceInitSeq = 0;
let tableInitSeq = 0;
let lifecycleBound = false;
let changeQueue = Promise.resolve();

function getRealtimeSettings() {
  const env = getEnv();
  const realtimeCfg = env && env.REALTIME ? env.REALTIME : {};
  return {
    schema: env && env.SUPABASE_SCHEMA ? String(env.SUPABASE_SCHEMA).trim() : 'delima_data',
    presenceChannel: realtimeCfg.PRESENCE_CHANNEL || 'dashboard-viewers',
    tableName: realtimeCfg.TABLE_WATCH_SEKOLAH || 'delima_data_sekolah'
  };
}

function getSessionUUID() {
  if (sessionUUID) return sessionUUID;

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    sessionUUID = crypto.randomUUID();
  } else {
    sessionUUID = `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
  }

  return sessionUUID;
}

function normalizeSchoolCode(kodSekolah) {
  return String(kodSekolah || '').trim().toUpperCase();
}

function normalizeDaerah(rawDaerah, fallback = 'TIADA MAKLUMAT DAERAH') {
  if (rawDaerah && String(rawDaerah).trim() !== '') {
    return String(rawDaerah).trim().toUpperCase();
  }
  return fallback;
}

function isOlderSync(currentTimestamp, incomingTimestamp) {
  if (!currentTimestamp || !incomingTimestamp) return false;
  const currentTime = new Date(currentTimestamp).getTime();
  const incomingTime = new Date(incomingTimestamp).getTime();
  if (!Number.isFinite(currentTime) || !Number.isFinite(incomingTime)) return false;
  return incomingTime < currentTime;
}

function removeChannelSafely(client, channel) {
  if (!client || !channel || typeof client.removeChannel !== 'function') return;
  try {
    void client.removeChannel(channel);
  } catch {
  }
}

function shouldReconnectChannel(channel) {
  if (!channel) return true;
  return channel.state !== 'joined' && channel.state !== 'joining';
}

function emitSchoolUpdated(detail) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }
  window.dispatchEvent(new CustomEvent(SCHOOL_UPDATED_EVENT, { detail }));
}

function handleVisibilityChange() {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') {
    return;
  }

  if (presenceActive && !presenceConnecting && shouldReconnectChannel(presenceChannel)) {
    void initPresence();
  }
  if (tableActive && !tableConnecting && shouldReconnectChannel(tableChannel)) {
    void initTableSubscription();
  }
}

function handleOnline() {
  if (presenceActive && !presenceConnecting && shouldReconnectChannel(presenceChannel)) {
    void initPresence();
  }
  if (tableActive && !tableConnecting && shouldReconnectChannel(tableChannel)) {
    void initTableSubscription();
  }
  void revalidateDashboardData();
}

function handleBeforeUnload() {
  cleanup();
}

function bindLifecycleListeners() {
  if (lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', handleOnline);
  window.addEventListener('beforeunload', handleBeforeUnload);
  lifecycleBound = true;
}

function unbindLifecycleListeners() {
  if (!lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('beforeunload', handleBeforeUnload);
  lifecycleBound = false;
}

async function processTableChange(payload) {
  if (!payload) return;

  const eventType = String(payload.eventType || '').toUpperCase();
  const storeName = getDashboardStoreName();
  const cacheKey = DASHBOARD_CACHE_KEY;

  try {
    const cachedDashboard = await IDBCache.get(storeName, cacheKey);
    if (!cachedDashboard || !Array.isArray(cachedDashboard.schools)) {
      return;
    }

    const schools = [...cachedDashboard.schools];

    if (eventType === 'DELETE') {
      const oldRecord = payload.old || {};
      const deletedKod = normalizeSchoolCode(oldRecord.kod_sekolah);
      if (!deletedKod) return;

      const existingIndex = schools.findIndex(
        (item) => normalizeSchoolCode(item && item.kod_sekolah) === deletedKod
      );
      if (existingIndex === -1) return;

      schools.splice(existingIndex, 1);
      const updatedDashboard = {
        ...cachedDashboard,
        schools,
        overall: recalculateOverallMetrics(schools),
        timestamp: new Date().toISOString()
      };

      await IDBCache.set(storeName, cacheKey, updatedDashboard);
      emitSchoolUpdated({
        eventType: 'DELETE',
        school: null,
        deletedKodSekolah: deletedKod,
        overall: updatedDashboard.overall,
        allSchools: schools
      });
      return;
    }

    const newRecord = payload.new;
    if (!newRecord || !newRecord.kod_sekolah) return;

    const kodSekolah = normalizeSchoolCode(newRecord.kod_sekolah);
    const existingIndex = schools.findIndex(
      (item) => normalizeSchoolCode(item && item.kod_sekolah) === kodSekolah
    );

    let updatedSchool = null;
    if (existingIndex !== -1) {
      const currentRecord = schools[existingIndex];
      if (isOlderSync(currentRecord && currentRecord.last_synced, newRecord.last_synced)) {
        return;
      }

      updatedSchool = {
        ...newRecord,
        kod_sekolah: kodSekolah,
        daerah: normalizeDaerah(newRecord.daerah, normalizeDaerah(currentRecord && currentRecord.daerah))
      };
      schools[existingIndex] = updatedSchool;
    } else {
      updatedSchool = {
        ...newRecord,
        kod_sekolah: kodSekolah,
        daerah: normalizeDaerah(newRecord.daerah)
      };
      schools.push(updatedSchool);
    }

    schools.sort((a, b) => (Number(b && b.jumlah_akaun) || 0) - (Number(a && a.jumlah_akaun) || 0));

    const updatedDashboard = {
      ...cachedDashboard,
      schools,
      overall: recalculateOverallMetrics(schools),
      timestamp: new Date().toISOString()
    };

    await IDBCache.set(storeName, cacheKey, updatedDashboard);
    emitSchoolUpdated({
      eventType: eventType || (existingIndex !== -1 ? 'UPDATE' : 'INSERT'),
      school: updatedSchool,
      deletedKodSekolah: null,
      overall: updatedDashboard.overall,
      allSchools: schools
    });
  } catch {
  }
}

export function handleTableChange(payload) {
  changeQueue = changeQueue
    .then(() => processTableChange(payload))
    .catch(() => {});
  return changeQueue;
}

export async function initPresence(onPresenceChangeCallback) {
  if (typeof onPresenceChangeCallback === 'function') {
    presenceCallback = onPresenceChangeCallback;
  }

  const seq = ++presenceInitSeq;
  presenceActive = true;
  presenceConnecting = true;
  bindLifecycleListeners();

  try {
    const client = await getSupabase();
    if (seq !== presenceInitSeq || !presenceActive) {
      return null;
    }

    cachedClient = client;
    removeChannelSafely(client, presenceChannel);
    presenceChannel = null;

    const settings = getRealtimeSettings();
    const userKey = getSessionUUID();
    const channel = client.channel(settings.presenceChannel, {
      config: {
        presence: {
          key: userKey
        }
      }
    });

    presenceChannel = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        if (presenceChannel !== channel) return;
        const presenceState = channel.presenceState();
        const totalViewers = Object.keys(presenceState).length;
        if (typeof presenceCallback === 'function') {
          presenceCallback(totalViewers);
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && presenceChannel === channel) {
          try {
            await channel.track({
              user: userKey,
              online_at: new Date().toISOString()
            });
          } catch {
          }
        }
      });

    return channel;
  } catch {
    return null;
  } finally {
    if (seq === presenceInitSeq) {
      presenceConnecting = false;
    }
  }
}

export async function initTableSubscription() {
  const seq = ++tableInitSeq;
  tableActive = true;
  tableConnecting = true;
  bindLifecycleListeners();

  try {
    const client = await getSupabase();
    if (seq !== tableInitSeq || !tableActive) {
      return null;
    }

    cachedClient = client;
    removeChannelSafely(client, tableChannel);
    tableChannel = null;

    const settings = getRealtimeSettings();
    const channel = client
      .channel(`watch-${settings.schema}-${settings.tableName}`)
      .on(
        'postgres_changes',
        { event: '*', schema: settings.schema, table: settings.tableName },
        (payload) => {
          void handleTableChange(payload);
        }
      )
      .subscribe();

    tableChannel = channel;
    return channel;
  } catch {
    return null;
  } finally {
    if (seq === tableInitSeq) {
      tableConnecting = false;
    }
  }
}

export function cleanup() {
  presenceInitSeq += 1;
  tableInitSeq += 1;
  presenceActive = false;
  tableActive = false;
  presenceConnecting = false;
  tableConnecting = false;
  presenceCallback = null;

  if (cachedClient) {
    removeChannelSafely(cachedClient, presenceChannel);
    removeChannelSafely(cachedClient, tableChannel);
  }

  presenceChannel = null;
  tableChannel = null;
  unbindLifecycleListeners();
}

export const Realtime = {
  initPresence,
  initTableSubscription,
  handleTableChange,
  cleanup
};