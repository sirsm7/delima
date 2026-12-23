import { getEnv } from './config.js';

const DEFAULT_DB_NAME = 'delima_hybrid_db';
const DEFAULT_DB_VERSION = 2;
const DEFAULT_STORES = ['dashboard_cache', 'school_users_cache'];
const DEFAULT_TTL_MS = 15 * 60 * 1000;

const memoryCache = new Map();
let dbInstance = null;
let initPromise = null;
let useMemoryFallback = false;

function getIdbSettings() {
  const env = getEnv();
  const idb = env && env.IDB ? env.IDB : {};
  const storeValues = idb.STORES ? Object.values(idb.STORES) : DEFAULT_STORES;

  return {
    dbName: idb.DB_NAME || DEFAULT_DB_NAME,
    dbVersion: typeof idb.DB_VERSION === 'number' ? idb.DB_VERSION : DEFAULT_DB_VERSION,
    stores: storeValues.length > 0 ? storeValues : DEFAULT_STORES,
    defaultTtlMs: typeof idb.DEFAULT_TTL_MS === 'number' ? idb.DEFAULT_TTL_MS : DEFAULT_TTL_MS
  };
}

function makeMemoryKey(storeName, key) {
  return `${storeName}:${String(key)}`;
}

function readFromMemory(storeName, key) {
  const memKey = makeMemoryKey(storeName, key);
  const record = memoryCache.get(memKey);
  if (!record) return null;

  if (record.expiry && Date.now() > record.expiry) {
    memoryCache.delete(memKey);
    return null;
  }

  return record.value;
}

function writeToMemory(storeName, key, record) {
  memoryCache.set(makeMemoryKey(storeName, key), record);
}

function clearMemoryByStore(storeName) {
  const prefix = `${storeName}:`;
  for (const memKey of memoryCache.keys()) {
    if (memKey.startsWith(prefix)) {
      memoryCache.delete(memKey);
    }
  }
}

async function init() {
  if (dbInstance) return dbInstance;
  if (useMemoryFallback) return null;
  if (initPromise) return initPromise;

  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    useMemoryFallback = true;
    return null;
  }

  const settings = getIdbSettings();

  initPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(settings.dbName, settings.dbVersion);

      request.onupgradeneeded = (event) => {
        const database = event.target.result;
        const tx = event.target.transaction;

        settings.stores.forEach((storeName) => {
          if (!database.objectStoreNames.contains(storeName)) {
            database.createObjectStore(storeName, { keyPath: 'key' });
          } else if (event.oldVersion > 0 && tx) {
            tx.objectStore(storeName).clear();
          }
        });
      };

      request.onsuccess = (event) => {
        const database = event.target.result;
        database.onversionchange = () => {
          database.close();
          dbInstance = null;
          initPromise = null;
          useMemoryFallback = false;
        };
        dbInstance = database;
        useMemoryFallback = false;
        resolve(database);
      };

      request.onerror = () => {
        useMemoryFallback = true;
        initPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        useMemoryFallback = true;
        initPromise = null;
        resolve(null);
      };
    } catch {
      useMemoryFallback = true;
      initPromise = null;
      resolve(null);
    }
  });

  return initPromise;
}

async function get(storeName, key) {
  if (!storeName || key === undefined || key === null) return null;

  const memKey = makeMemoryKey(storeName, key);
  const memRecord = memoryCache.get(memKey);
  if (memRecord) {
    if (!memRecord.expiry || Date.now() <= memRecord.expiry) {
      return memRecord.value;
    }
    memoryCache.delete(memKey);
  }

  const database = await init();
  if (!database || useMemoryFallback || !database.objectStoreNames.contains(storeName)) {
    return readFromMemory(storeName, key);
  }

  return new Promise((resolve) => {
    try {
      const tx = database.transaction([storeName], 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.get(key);

      request.onsuccess = () => {
        const record = request.result;
        if (!record) {
          resolve(null);
          return;
        }

        if (record.expiry && Date.now() > record.expiry) {
          void remove(storeName, key);
          resolve(null);
          return;
        }

        resolve(record.value);
      };

      request.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function set(storeName, key, value, ttlMs) {
  if (!storeName || key === undefined || key === null) return false;

  const settings = getIdbSettings();
  const effectiveTTL = typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs >= 0
    ? ttlMs
    : settings.defaultTtlMs;
  const now = Date.now();
  const record = {
    key,
    value,
    storedAt: now,
    expiry: now + effectiveTTL
  };

  const memKey = makeMemoryKey(storeName, key);
  const database = await init();
  if (!database || useMemoryFallback || !database.objectStoreNames.contains(storeName)) {
    writeToMemory(storeName, key, record);
    return true;
  }

  return new Promise((resolve) => {
    try {
      const tx = database.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(record);

      tx.oncomplete = () => {
        memoryCache.delete(memKey);
        resolve(true);
      };

      tx.onabort = () => {
        writeToMemory(storeName, key, record);
        resolve(false);
      };

      tx.onerror = () => {
        writeToMemory(storeName, key, record);
        resolve(false);
      };
    } catch {
      writeToMemory(storeName, key, record);
      resolve(false);
    }
  });
}

async function remove(storeName, key) {
  if (!storeName || key === undefined || key === null) return false;

  memoryCache.delete(makeMemoryKey(storeName, key));

  const database = await init();
  if (!database || useMemoryFallback || !database.objectStoreNames.contains(storeName)) {
    return true;
  }

  return new Promise((resolve) => {
    try {
      const tx = database.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);

      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function clear(storeName) {
  if (!storeName) return false;

  clearMemoryByStore(storeName);

  const database = await init();
  if (!database || useMemoryFallback || !database.objectStoreNames.contains(storeName)) {
    return true;
  }

  return new Promise((resolve) => {
    try {
      const tx = database.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();

      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export const IDBCache = {
  init,
  get,
  set,
  delete: remove,
  clear
};