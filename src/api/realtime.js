const Realtime = {
    presenceChannel: null,
    tableChannel: null,
    sessionUUID: null,
    presenceCallback: null,

    getEnvConfig() {
        return window.__ENV || window.APP_CONFIG || {};
    },

    getTargetSchema() {
        const envCfg = this.getEnvConfig();
        return envCfg.SUPABASE_SCHEMA || 'delima_data';
    },

    async resolveClient() {
        if (window.ENV_READY && typeof window.ENV_READY.then === 'function') {
            await window.ENV_READY;
        }

        if (window.API && typeof window.API.getClient === 'function') {
            return await window.API.getClient();
        }

        return window.supabaseClient || (window.API && window.API.client) || null;
    },

    async initPresence(onPresenceChangeCallback) {
        const client = await this.resolveClient();
        if (!client) {
            return null;
        }

        if (typeof onPresenceChangeCallback === 'function') {
            this.presenceCallback = onPresenceChangeCallback;
        }

        if (this.presenceChannel) {
            client.removeChannel(this.presenceChannel);
            this.presenceChannel = null;
        }

        const envCfg = this.getEnvConfig();
        const channelName = (envCfg.REALTIME && envCfg.REALTIME.PRESENCE_CHANNEL)
            ? envCfg.REALTIME.PRESENCE_CHANNEL
            : 'dashboard-viewers';

        if (!this.sessionUUID) {
            this.sessionUUID = (typeof crypto !== 'undefined' && crypto.randomUUID)
                ? crypto.randomUUID()
                : 'user-' + Math.random().toString(36).substring(2, 11);
        }

        this.presenceChannel = client.channel(channelName);

        this.presenceChannel
            .on('presence', { event: 'sync' }, () => {
                if (!this.presenceChannel) return;
                const presenceState = this.presenceChannel.presenceState();
                const totalViewers = Object.keys(presenceState).length;

                if (typeof this.presenceCallback === 'function') {
                    this.presenceCallback(totalViewers);
                }
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED' && this.presenceChannel) {
                    await this.presenceChannel.track({
                        user: this.sessionUUID,
                        online_at: new Date().toISOString()
                    });
                }
            });

        return this.presenceChannel;
    },

    async initTableSubscription() {
        const client = await this.resolveClient();
        if (!client) {
            return null;
        }

        if (this.tableChannel) {
            client.removeChannel(this.tableChannel);
            this.tableChannel = null;
        }

        const envCfg = this.getEnvConfig();
        const targetSchema = this.getTargetSchema();
        const tableName = (envCfg.REALTIME && envCfg.REALTIME.TABLE_WATCH_SEKOLAH)
            ? envCfg.REALTIME.TABLE_WATCH_SEKOLAH
            : 'delima_data_sekolah';

        this.tableChannel = client
            .channel(`watch-${targetSchema}-${tableName}`)
            .on(
                'postgres_changes',
                { event: '*', schema: targetSchema, table: tableName },
                (payload) => this.handleTableChange(payload)
            )
            .subscribe();

        return this.tableChannel;
    },

    async handleTableChange(payload) {
        if (!payload) return;

        const eventType = (payload.eventType || '').toUpperCase();
        const envCfg = this.getEnvConfig();
        const storeName = (envCfg.IDB && envCfg.IDB.STORES)
            ? envCfg.IDB.STORES.DASHBOARD_CACHE
            : 'dashboard_cache';
        const cacheKey = 'main_dashboard_data';

        if (!window.IDBCache) return;

        try {
            const cachedDashboard = await window.IDBCache.get(storeName, cacheKey);
            if (!cachedDashboard || !Array.isArray(cachedDashboard.schools)) return;

            if (eventType === 'DELETE') {
                const oldRecord = payload.old || {};
                const deletedKod = oldRecord.kod_sekolah;
                if (!deletedKod) return;

                const existingIndex = cachedDashboard.schools.findIndex(s => s.kod_sekolah === deletedKod);
                if (existingIndex === -1) return;

                cachedDashboard.schools.splice(existingIndex, 1);
                this.recalculateCachedTotals(cachedDashboard);
                await window.IDBCache.set(storeName, cacheKey, cachedDashboard);

                window.dispatchEvent(new CustomEvent('delima:school-updated', {
                    detail: {
                        eventType: 'DELETE',
                        school: null,
                        deletedKodSekolah: deletedKod,
                        overall: cachedDashboard.overall,
                        allSchools: cachedDashboard.schools
                    }
                }));
                return;
            }

            const newRecord = payload.new;
            if (!newRecord || !newRecord.kod_sekolah) return;

            const kodSekolah = newRecord.kod_sekolah;
            const existingIndex = cachedDashboard.schools.findIndex(s => s.kod_sekolah === kodSekolah);
            let updatedSchool = null;

            if (existingIndex !== -1) {
                const currentRecord = cachedDashboard.schools[existingIndex];
                const hasTimestamps = Boolean(currentRecord.last_synced && newRecord.last_synced);
                const currentSyncTime = hasTimestamps ? new Date(currentRecord.last_synced).getTime() : 0;
                const newSyncTime = hasTimestamps ? new Date(newRecord.last_synced).getTime() : 0;

                if (hasTimestamps && newSyncTime < currentSyncTime) {
                    return;
                }

                const preservedDaerah = currentRecord.daerah;
                updatedSchool = {
                    ...newRecord,
                    daerah: (newRecord.daerah && newRecord.daerah.trim() !== '')
                        ? newRecord.daerah.trim().toUpperCase()
                        : preservedDaerah
                };
                cachedDashboard.schools[existingIndex] = updatedSchool;
            } else {
                updatedSchool = {
                    ...newRecord,
                    daerah: (newRecord.daerah && newRecord.daerah.trim() !== '')
                        ? newRecord.daerah.trim().toUpperCase()
                        : 'TIADA MAKLUMAT DAERAH'
                };
                cachedDashboard.schools.push(updatedSchool);
            }

            cachedDashboard.schools.sort((a, b) => (b.jumlah_akaun || 0) - (a.jumlah_akaun || 0));
            this.recalculateCachedTotals(cachedDashboard);
            await window.IDBCache.set(storeName, cacheKey, cachedDashboard);

            window.dispatchEvent(new CustomEvent('delima:school-updated', {
                detail: {
                    eventType: eventType || (existingIndex !== -1 ? 'UPDATE' : 'INSERT'),
                    school: updatedSchool,
                    deletedKodSekolah: null,
                    overall: cachedDashboard.overall,
                    allSchools: cachedDashboard.schools
                }
            }));
        } catch (err) {
        }
    },

    recalculateCachedTotals(dashboardObj) {
        const metrikTeras = [
            'jumlah_akaun', 'jumlah_aktif', 'jumlah_tidak_aktif', 'jumlah_belum_login',
            'murid_keseluruhan', 'murid_aktif', 'murid_tidak_aktif', 'murid_belum_login',
            'guru_keseluruhan', 'guru_aktif', 'guru_tidak_aktif', 'guru_belum_login',
            'sekolah_keseluruhan', 'sekolah_aktif', 'sekolah_tidak_aktif', 'sekolah_belum_login'
        ];

        const totals = {};
        metrikTeras.forEach(key => { totals[key] = 0; });

        dashboardObj.schools.forEach(school => {
            metrikTeras.forEach(key => {
                totals[key] += (school[key] || 0);
            });
        });

        dashboardObj.overall = totals;
        dashboardObj.timestamp = new Date().toISOString();
    },

    cleanup() {
        const client = window.supabaseClient || (window.API && window.API.client);
        if (!client) return;

        if (this.presenceChannel) {
            client.removeChannel(this.presenceChannel);
            this.presenceChannel = null;
        }

        if (this.tableChannel) {
            client.removeChannel(this.tableChannel);
            this.tableChannel = null;
        }
    }
};

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        if (Realtime.presenceChannel && Realtime.presenceChannel.state !== 'joined') {
            Realtime.initPresence();
        }
        if (Realtime.tableChannel && Realtime.tableChannel.state !== 'joined') {
            Realtime.initTableSubscription();
        }
    }
});

window.addEventListener('online', () => {
    if (Realtime.presenceChannel && Realtime.presenceChannel.state !== 'joined') {
        Realtime.initPresence();
    }
    if (Realtime.tableChannel && Realtime.tableChannel.state !== 'joined') {
        Realtime.initTableSubscription();
    }
    if (window.API && typeof window.API.fetchDashboardData === 'function') {
        window.API.fetchDashboardData(true);
    }
});

window.addEventListener('beforeunload', () => {
    Realtime.cleanup();
});

window.Realtime = Realtime;