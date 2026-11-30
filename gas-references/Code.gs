const CONFIG = {
  SHEET_ID: "19_10re_-6do1MBQPmsHJ5GflhLRpzxhQbBpV8eFq5HI",
  SUPABASE_URL_PROPERTY: "SUPABASE_URL",
  SUPABASE_SCHEMA_PROPERTY: "SUPABASE_SCHEMA",
  SUPABASE_SERVICE_ROLE_KEY_PROPERTY: "SUPABASE_SERVICE_ROLE_KEY",
  CHUNK_SIZE: 1000,
  API_SLEEP_MS: 500,
  API_MAX_RETRIES: 3,
  API_RETRY_BASE_SLEEP_MS: 5000,
  QUOTA_RESUME_DELAY_MS: 15 * 60 * 1000,
  MAX_EXECUTION_TIME_MS: 4.5 * 60 * 1000,
  MAIN_FUNC_NAME: "Automasi_Jam_5_Pagi",
  RESUME_FUNC_NAME: "Proses_Sambungan"
};

const STATE_KEY = 'AUTOMATION_SYNC_STATE';

function getState() {
  const props = PropertiesService.getScriptProperties();
  const stateStr = props.getProperty(STATE_KEY);
  if (stateStr) {
    return JSON.parse(stateStr);
  }
  return {
    module: "SEKOLAH",
    index: 1,
    sync_timestamp: new Date().toISOString()
  };
}

function saveState(module, index, sync_timestamp) {
  const props = PropertiesService.getScriptProperties();
  props.setProperty(STATE_KEY, JSON.stringify({
    module: module,
    index: index,
    sync_timestamp: sync_timestamp
  }));
}

function clearState() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(STATE_KEY);
}

function Automasi_Jam_5_Pagi() {
  Logger.log("▶️ PANGGILAN TRIGGER UTAMA HARIAN DIMULAKAN...");
  Enjin_Sinkronisasi_Utama();
}

function Proses_Sambungan() {
  Logger.log("▶️ PANGGILAN TRIGGER SAMBUNGAN DIMULAKAN...");
  Enjin_Sinkronisasi_Utama();
}

function Enjin_Sinkronisasi_Utama() {
  const startTime = Date.now();
  const state = getState();

  if (state.module === "SEKOLAH" && state.index === 1) {
    state.sync_timestamp = new Date().toISOString();
    saveState(state.module, state.index, state.sync_timestamp);
  }

  Logger.log(`Memulakan/Menyambung Proses Sinkronisasi Pukal... (Modul: ${state.module}, Indeks: ${state.index}, Timestamp: ${state.sync_timestamp})`);

  deleteTemporaryTriggers();

  try {
    getSupabaseRuntimeConfig();

    if (state.module === "SEKOLAH") {
      const sekolahCompleted = syncDataSekolah(state.index, startTime, state.sync_timestamp);
      if (!sekolahCompleted) return;

      state.module = "ADMIN";
      state.index = 1;
      saveState(state.module, state.index, state.sync_timestamp);
    }

    if (state.module === "ADMIN") {
      const adminCompleted = syncSalinanAdmin(state.index, startTime, state.sync_timestamp);
      if (!adminCompleted) return;
    }

    Logger.log("🧹 Memulakan pembersihan data lapuk (Orphaned Records) di Supabase...");
    cleanupStaleRecords("delima_data_sekolah", state.sync_timestamp);
    cleanupStaleRecords("delima_salinan_admin", state.sync_timestamp);

    Logger.log("✅ Sinkronisasi Keseluruhan & Pembersihan Berjaya Ditamatkan.");
    clearState();

  } catch (error) {
    Logger.log("❌ RALAT KRITIKAL: " + error.message);

    if (isTransientSupabaseOrQuotaError(error)) {
      Logger.log("⚠️ Ralat sementara/quota dikesan. State dikekalkan dan trigger sambungan lewat akan dicipta.");
      createResumeTrigger(CONFIG.QUOTA_RESUME_DELAY_MS);
      return;
    }

    clearState();
  }
}

function getSpreadsheetId() {
  const customSheetId = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  return (customSheetId && String(customSheetId).trim()) ? String(customSheetId).trim() : CONFIG.SHEET_ID;
}

function syncDataSekolah(startIndex, startTime, syncTimestamp) {
  Logger.log(`-> Mengekstrak 'DATA SEKOLAH' bermula indeks ${startIndex}...`);
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  let sheet = ss.getSheetByName("DATA SEKOLAH");
  if (!sheet) sheet = ss.getSheets()[0];

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1 || startIndex >= data.length) {
    Logger.log("Tiada data baharu dijumpai dalam sheet DATA SEKOLAH.");
    return true;
  }

  let payload = [];
  let absoluteStartRow = startIndex + 1;

  for (let i = startIndex; i < data.length; i++) {
    if (Date.now() - startTime > CONFIG.MAX_EXECUTION_TIME_MS) {
      Logger.log(`⚠️ Menghampiri had masa! Menyimpan state pada indeks sekolah: ${i}`);
      if (payload.length > 0) {
        Logger.log(`⏳ Memuat naik sebelum timeout DATA SEKOLAH (Baris ${absoluteStartRow} hingga ${i})...`);
        pushToSupabaseInChunks("delima_data_sekolah", payload, "kod_sekolah");
      }
      saveState("SEKOLAH", i, syncTimestamp);
      createResumeTrigger();
      return false;
    }

    let row = data[i];

    if (!row[1] || !row[2]) continue;

    payload.push({
      kod_sekolah: String(row[1]).trim(),
      nama_sekolah: String(row[2]).trim(),
      jenis_sekolah: String(row[3]).trim(),
      kod_ou: String(row[4]).trim(),

      jumlah_akaun: parseInt(row[5]) || 0,
      jumlah_aktif: parseInt(row[6]) || 0,
      jumlah_tidak_aktif: parseInt(row[7]) || 0,
      jumlah_belum_login: parseInt(row[8]) || 0,

      murid_keseluruhan: parseInt(row[9]) || 0,
      murid_aktif: parseInt(row[10]) || 0,
      murid_tidak_aktif: parseInt(row[11]) || 0,
      murid_belum_login: parseInt(row[12]) || 0,

      guru_keseluruhan: parseInt(row[13]) || 0,
      guru_aktif: parseInt(row[14]) || 0,
      guru_tidak_aktif: parseInt(row[15]) || 0,
      guru_belum_login: parseInt(row[16]) || 0,

      sekolah_keseluruhan: parseInt(row[17]) || 0,
      sekolah_aktif: parseInt(row[18]) || 0,
      sekolah_tidak_aktif: parseInt(row[19]) || 0,
      sekolah_belum_login: parseInt(row[20]) || 0,

      pautan_rekod: row[21] ? String(row[21]).trim() : "",
      last_synced: syncTimestamp
    });

    if (payload.length >= CONFIG.CHUNK_SIZE) {
      let absoluteEndRow = i + 1;
      Logger.log(`🚀 Memuat naik kelompok DATA SEKOLAH (Baris ${absoluteStartRow} hingga ${absoluteEndRow})...`);
      pushToSupabaseInChunks("delima_data_sekolah", payload, "kod_sekolah");
      payload = [];
      absoluteStartRow = i + 2;
      saveState("SEKOLAH", i + 1, syncTimestamp);
    }
  }

  if (payload.length > 0) {
    let absoluteEndRow = data.length;
    Logger.log(`🚀 Memuat naik baki DATA SEKOLAH (Baris ${absoluteStartRow} hingga ${absoluteEndRow})...`);
    pushToSupabaseInChunks("delima_data_sekolah", payload, "kod_sekolah");
  }

  Logger.log("✅ Modul Data Sekolah Selesai.");
  return true;
}

function syncSalinanAdmin(startIndex, startTime, syncTimestamp) {
  Logger.log(`-> Mengekstrak 'SALINAN ADMIN' bermula indeks ${startIndex}...`);
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const masterSheet = ss.getSheetByName("SALINAN ADMIN");

  if (!masterSheet) {
    throw new Error("Sheet 'SALINAN ADMIN' tidak dijumpai.");
  }

  const data = masterSheet.getDataRange().getValues();
  if (data.length <= 1 || startIndex >= data.length) {
    Logger.log("Tiada data baharu dijumpai dalam sheet SALINAN ADMIN.");
    return true;
  }

  let payload = [];
  let absoluteStartRow = startIndex + 1;

  for (let i = startIndex; i < data.length; i++) {
    if (Date.now() - startTime > CONFIG.MAX_EXECUTION_TIME_MS) {
      Logger.log(`⚠️ Menghampiri had masa! Menyimpan state pada indeks admin: ${i}`);
      if (payload.length > 0) {
        Logger.log(`⏳ Memuat naik sebelum timeout SALINAN ADMIN (Baris ${absoluteStartRow} hingga ${i})...`);
        pushToSupabaseInChunks("delima_salinan_admin", payload, "emel");
      }
      saveState("ADMIN", i, syncTimestamp);
      createResumeTrigger();
      return false;
    }

    let row = data[i];

    if (!row[0] || !row[3]) continue;

    payload.push({
      kod_sekolah: String(row[0]).trim(),
      nama_sekolah: String(row[1]).trim(),
      nama_penuh: String(row[2]).trim(),
      emel: String(row[3]).trim(),
      ou: String(row[4]).trim(),
      kategori: String(row[5]).trim(),
      status: String(row[6]).trim(),
      last_synced: syncTimestamp
    });

    if (payload.length >= CONFIG.CHUNK_SIZE) {
      let absoluteEndRow = i + 1;
      Logger.log(`🚀 Memuat naik kelompok SALINAN ADMIN (Baris ${absoluteStartRow} hingga ${absoluteEndRow})...`);
      pushToSupabaseInChunks("delima_salinan_admin", payload, "emel");
      payload = [];
      absoluteStartRow = i + 2;
      saveState("ADMIN", i + 1, syncTimestamp);
    }
  }

  if (payload.length > 0) {
    let absoluteEndRow = data.length;
    Logger.log(`🚀 Memuat naik baki SALINAN ADMIN (Baris ${absoluteStartRow} hingga ${absoluteEndRow})...`);
    pushToSupabaseInChunks("delima_salinan_admin", payload, "emel");
  }

  Logger.log("✅ Modul Salinan Admin Selesai.");
  return true;
}

function getSupabaseRuntimeConfig() {
  const props = PropertiesService.getScriptProperties();
  const rawUrl = props.getProperty(CONFIG.SUPABASE_URL_PROPERTY);
  const rawSchema = props.getProperty(CONFIG.SUPABASE_SCHEMA_PROPERTY);
  const rawServiceKey = props.getProperty(CONFIG.SUPABASE_SERVICE_ROLE_KEY_PROPERTY);

  if (!rawUrl || !String(rawUrl).trim()) {
    throw new Error(`Script Property '${CONFIG.SUPABASE_URL_PROPERTY}' tidak dijumpai atau kosong.`);
  }

  if (!rawSchema || !String(rawSchema).trim()) {
    throw new Error(`Script Property '${CONFIG.SUPABASE_SCHEMA_PROPERTY}' tidak dijumpai atau kosong.`);
  }

  if (!rawServiceKey || !String(rawServiceKey).trim()) {
    throw new Error(`Script Property '${CONFIG.SUPABASE_SERVICE_ROLE_KEY_PROPERTY}' tidak dijumpai atau kosong.`);
  }

  return {
    baseUrl: String(rawUrl).trim().replace(/\/+$/, ""),
    schema: String(rawSchema).trim(),
    serviceRoleKey: String(rawServiceKey).trim()
  };
}

function isTransientSupabaseOrQuotaError(error) {
  const message = String(error && error.message ? error.message : error).toLowerCase();

  return message.indexOf("bandwidth quota exceeded") !== -1 ||
    message.indexOf("quota exceeded") !== -1 ||
    message.indexOf("try reducing the rate of data transfer") !== -1 ||
    message.indexOf("too many requests") !== -1 ||
    message.indexOf("rate limit") !== -1 ||
    message.indexOf("timeout") !== -1 ||
    message.indexOf("timed out") !== -1 ||
    message.indexOf("service invoked too many times") !== -1 ||
    message.indexOf("exception: address unavailable") !== -1 ||
    message.indexOf("connection") !== -1;
}

function fetchWithRetry(url, options, contextLabel) {
  let lastError = null;

  for (let attempt = 1; attempt <= CONFIG.API_MAX_RETRIES; attempt++) {
    try {
      const response = UrlFetchApp.fetch(url, options);
      const responseCode = response.getResponseCode();
      const responseText = response.getContentText();

      if (responseCode >= 500 || responseCode === 408 || responseCode === 425 || responseCode === 429) {
        lastError = new Error(`${contextLabel}. Status: ${responseCode}, Respons: ${responseText}`);

        if (attempt < CONFIG.API_MAX_RETRIES) {
          const sleepMs = CONFIG.API_RETRY_BASE_SLEEP_MS * attempt;
          Logger.log(`⚠️ Percubaan ${attempt}/${CONFIG.API_MAX_RETRIES} gagal sementara untuk ${contextLabel}. Menunggu ${sleepMs}ms sebelum cuba semula.`);
          Utilities.sleep(sleepMs);
          continue;
        }

        throw lastError;
      }

      return response;
    } catch (error) {
      lastError = error;

      if (!isTransientSupabaseOrQuotaError(error) || attempt >= CONFIG.API_MAX_RETRIES) {
        throw error;
      }

      const sleepMs = CONFIG.API_RETRY_BASE_SLEEP_MS * attempt;
      Logger.log(`⚠️ Percubaan ${attempt}/${CONFIG.API_MAX_RETRIES} gagal untuk ${contextLabel}: ${error.message}. Menunggu ${sleepMs}ms sebelum cuba semula.`);
      Utilities.sleep(sleepMs);
    }
  }

  throw lastError;
}

function deduplicatePayload(payload, conflictColumn) {
  if (!conflictColumn) return payload;

  const map = new Map();
  for (const item of payload) {
    map.set(item[conflictColumn], item);
  }
  return Array.from(map.values());
}

function pushToSupabaseInChunks(tableName, rawPayload, conflictColumn) {
  if (!rawPayload || rawPayload.length === 0) return;

  const fullPayload = deduplicatePayload(rawPayload, conflictColumn);
  const runtimeCfg = getSupabaseRuntimeConfig();
  const url = `${runtimeCfg.baseUrl}/rest/v1/${tableName}`;

  for (let i = 0; i < fullPayload.length; i += CONFIG.CHUNK_SIZE) {
    let chunk = fullPayload.slice(i, i + CONFIG.CHUNK_SIZE);

    let headers = {
      "apikey": runtimeCfg.serviceRoleKey,
      "Authorization": `Bearer ${runtimeCfg.serviceRoleKey}`,
      "Content-Type": "application/json",
      "Accept-Profile": runtimeCfg.schema,
      "Content-Profile": runtimeCfg.schema
    };

    let urlWithConflict = url;

    if (conflictColumn) {
      headers["Prefer"] = `resolution=merge-duplicates`;
      urlWithConflict = `${url}?on_conflict=${conflictColumn}`;
    } else {
      headers["Prefer"] = `return=minimal`;
    }

    let options = {
      method: "post",
      headers: headers,
      payload: JSON.stringify(chunk),
      muteHttpExceptions: true
    };

    let response = fetchWithRetry(urlWithConflict, options, `Gagal memuat naik kelompok jadual ${tableName}`);

    if (response.getResponseCode() >= 400) {
      throw new Error(`Gagal memuat naik kelompok. Status: ${response.getResponseCode()}, Respons: ${response.getContentText()}`);
    }

    Utilities.sleep(CONFIG.API_SLEEP_MS);
  }
}

function cleanupStaleRecords(tableName, syncTimestamp) {
  const runtimeCfg = getSupabaseRuntimeConfig();
  const url = `${runtimeCfg.baseUrl}/rest/v1/${tableName}?last_synced=lt.${syncTimestamp}`;

  let options = {
    method: "delete",
    headers: {
      "apikey": runtimeCfg.serviceRoleKey,
      "Authorization": `Bearer ${runtimeCfg.serviceRoleKey}`,
      "Accept-Profile": runtimeCfg.schema,
      "Content-Profile": runtimeCfg.schema
    },
    muteHttpExceptions: true
  };

  let response = fetchWithRetry(url, options, `Gagal memadam rekod lapuk untuk jadual ${tableName}`);

  if (response.getResponseCode() >= 400) {
    Logger.log(`⚠️ Gagal memadam rekod lapuk untuk jadual ${tableName}. Status: ${response.getResponseCode()}, Respons: ${response.getContentText()}`);
  } else {
    Logger.log(`🗑️ Jadual ${tableName}: Rekod lapuk berjaya dibersihkan.`);
  }
}

function createResumeTrigger(delayMs) {
  const resumeDelayMs = delayMs || (60 * 1000);
  ScriptApp.newTrigger(CONFIG.RESUME_FUNC_NAME)
    .timeBased()
    .after(resumeDelayMs)
    .create();
  Logger.log("⏳ Trigger auto-sambung telah dicipta khusus untuk fungsi: " + CONFIG.RESUME_FUNC_NAME);
}

function deleteTemporaryTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (const trigger of triggers) {
    if (trigger.getHandlerFunction() === CONFIG.RESUME_FUNC_NAME) {
      ScriptApp.deleteTrigger(trigger);
      Logger.log("🧹 Trigger sementara [" + CONFIG.RESUME_FUNC_NAME + "] telah dibersihkan.");
    }
  }
}