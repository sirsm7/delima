const NUMBER_FORMATTER = new Intl.NumberFormat('ms-MY');

const FILTER_STATUSES = ['aktif', 'tidak_aktif', 'belum_login'];
const FILTER_CATEGORIES = ['murid', 'guru', 'sekolah'];

const STATUS_TITLE_MAP = {
  aktif: 'Aktif Log Masuk',
  tidak_aktif: 'Tidak Aktif (>90 Hari)',
  belum_login: 'Belum Pernah Login'
};

const STATUS_COLUMN_MAP = {
  aktif: 'Aktif Login',
  tidak_aktif: 'Tidak Aktif',
  belum_login: 'Belum Login'
};

const STATUS_SLUG_MAP = {
  aktif: 'Aktif_Log_Masuk',
  tidak_aktif: 'Tidak_Aktif',
  belum_login: 'Belum_Login'
};

const LEGACY_CATEGORY_META = {
  murid: { badgeTitle: 'Murid Sahaja', columnName: 'Pernah Login', fileSlug: 'Murid' },
  guru: { badgeTitle: 'Guru Sahaja', columnName: 'Pernah Login', fileSlug: 'Guru' },
  sekolah: { badgeTitle: 'Sekolah Sahaja', columnName: 'Pernah Login', fileSlug: 'Sekolah' }
};

export function formatNumber(num) {
  const value = Number(num);
  return NUMBER_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

export function calculatePercentage(part, total) {
  const numerator = Number(part) || 0;
  const denominator = Number(total) || 0;
  if (denominator <= 0) {
    return '0.0';
  }
  return ((numerator / denominator) * 100).toFixed(1);
}

export function getStatusLabel(statusKey) {
  const normalized = String(statusKey || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (normalized === 'AKTIF') return 'Aktif Log Masuk';
  if (normalized === 'TIDAK_AKTIF') return 'Tidak Aktif (>90 Hari)';
  if (normalized === 'BELUM_LOGIN') return 'Belum Pernah Login';
  return 'Keseluruhan Akaun';
}

export function getCategoryLabel(categoryKey) {
  const normalized = String(categoryKey || '').trim().toUpperCase();
  if (normalized === 'MURID') return 'Akaun Murid';
  if (normalized === 'GURU') return 'Akaun Guru';
  if (normalized === 'SEKOLAH') return 'Akaun Sekolah';
  return 'Semua Kategori';
}

export function deriveFilterType(filterState) {
  const status = filterState && filterState.status
    ? String(filterState.status).trim().toLowerCase()
    : '';
  const category = filterState && filterState.category
    ? String(filterState.category).trim().toLowerCase()
    : '';

  if (!status && !category) return 'keseluruhan';
  if (status && !category) return status;
  if (status && category) return `${status}_${category}`;
  return category;
}

export function parseLeaderboardFilterState(type) {
  const raw = String(type || 'keseluruhan').toLowerCase().trim();
  if (raw === 'keseluruhan') {
    return { status: null, category: null };
  }
  if (FILTER_STATUSES.includes(raw)) {
    return { status: raw, category: null };
  }
  if (FILTER_CATEGORIES.includes(raw)) {
    return { status: null, category: raw };
  }
  for (const status of FILTER_STATUSES) {
    for (const category of FILTER_CATEGORIES) {
      if (raw === `${status}_${category}`) {
        return { status, category };
      }
    }
  }
  return { status: null, category: null };
}

export function resolveLeaderboardFilterMeta(filterType) {
  const parsed = parseLeaderboardFilterState(filterType);
  const { status, category } = parsed;

  if (!status && !category) {
    return {
      status: null,
      category: null,
      badgeTitle: 'Keseluruhan Akaun',
      columnName: 'Pernah Login',
      fileSlug: 'Keseluruhan'
    };
  }

  if (!status && category) {
    return {
      status: null,
      category,
      ...LEGACY_CATEGORY_META[category]
    };
  }

  if (!category) {
    return {
      status,
      category: null,
      badgeTitle: `${STATUS_TITLE_MAP[status]} (Semua Kategori)`,
      columnName: STATUS_COLUMN_MAP[status],
      fileSlug: STATUS_SLUG_MAP[status]
    };
  }

  const catTitle = getCategoryLabel(category);
  const catShort = category.charAt(0).toUpperCase() + category.slice(1);
  return {
    status,
    category,
    badgeTitle: `${STATUS_TITLE_MAP[status]} \u2022 ${catTitle}`,
    columnName: `${STATUS_COLUMN_MAP[status]} (${catShort})`,
    fileSlug: `${STATUS_SLUG_MAP[status]}_${catShort}`
  };
}

export function getPercentageIndicatorStyle(percentage, status) {
  const pct = Number.isFinite(Number(percentage)) ? Number(percentage) : 0;
  const normalizedStatus = String(status || '').toLowerCase().trim().replace(/\s+/g, '_');
  const isInverseStatus = normalizedStatus === 'tidak_aktif' || normalizedStatus === 'belum_login';

  if (isInverseStatus) {
    if (pct <= 20) {
      return {
        badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300',
        emoji: '\uD83D\uDFE2 '
      };
    }
    if (pct <= 50) {
      return {
        badgeClass: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-300',
        emoji: '\uD83D\uDFE1 '
      };
    }
    return {
      badgeClass: 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-300',
      emoji: '\uD83D\uDD34 '
    };
  }

  if (pct >= 80) {
    return {
      badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300',
      emoji: '\uD83D\uDFE2 '
    };
  }
  if (pct >= 50) {
    return {
      badgeClass: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-300',
      emoji: '\uD83D\uDFE1 '
    };
  }
  return {
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-300',
    emoji: '\uD83D\uDD34 '
  };
}

function resolveSchoolCounts(school, meta) {
  let prefix = 'jumlah';
  let totalField = 'jumlah_akaun';

  if (meta.category === 'murid') {
    prefix = 'murid';
    totalField = 'murid_keseluruhan';
  } else if (meta.category === 'guru') {
    prefix = 'guru';
    totalField = 'guru_keseluruhan';
  } else if (meta.category === 'sekolah') {
    prefix = 'sekolah';
    totalField = 'sekolah_keseluruhan';
  }

  const total = Number(school[totalField]) || 0;
  let metricCount = 0;

  if (meta.status === 'aktif') {
    metricCount = Number(school[`${prefix}_aktif`]) || 0;
  } else if (meta.status === 'tidak_aktif') {
    metricCount = Number(school[`${prefix}_tidak_aktif`]) || 0;
  } else if (meta.status === 'belum_login') {
    metricCount = Number(school[`${prefix}_belum_login`]) || 0;
  } else {
    metricCount = (Number(school[`${prefix}_aktif`]) || 0) + (Number(school[`${prefix}_tidak_aktif`]) || 0);
  }

  return { total, metricCount };
}

export function buildLeaderboardRows(schools, filterType, sortDirection = 'desc') {
  if (!Array.isArray(schools)) {
    return [];
  }

  const meta = resolveLeaderboardFilterMeta(filterType);
  const filtered = [];

  schools.forEach((school) => {
    if (!school) return;
    const { total, metricCount } = resolveSchoolCounts(school, meta);
    if (total > 0 && metricCount > 0) {
      const percentage = (metricCount / total) * 100;
      filtered.push({
        ...school,
        mappedTotal: total,
        metricCount,
        percentage
      });
    }
  });

  const isAscending = sortDirection === 'asc';
  return filtered.sort((a, b) => {
    const diff = isAscending ? (a.percentage - b.percentage) : (b.percentage - a.percentage);
    if (Math.abs(diff) > 1e-9) {
      return diff;
    }
    return isAscending ? (a.metricCount - b.metricCount) : (b.metricCount - a.metricCount);
  });
}

export function sanitizeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedLeading = raw.replace(/^\s+/, '');
  const needsNeutralization = /^[=+\-@\t\r]/.test(raw) || /^[=+\-@]/.test(trimmedLeading);
  const safeValue = needsNeutralization ? `'${raw}` : raw;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function getDateStamp(dateObj = new Date()) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTimeStamp(dateObj = new Date()) {
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  const seconds = String(dateObj.getSeconds()).padStart(2, '0');
  return `${hours}${minutes}${seconds}`;
}

function sanitizeFilenamePart(value, fallback = 'DATA') {
  const cleaned = String(value || fallback)
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return cleaned || fallback;
}

function triggerCsvDownload(csvContent, filename) {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

function buildUserCsvContent(users) {
  let csvContent = '\uFEFF';
  csvContent += 'Nama Penuh,ID DELIMa,Kategori,Status\n';

  users.forEach((user) => {
    const row = [
      sanitizeCsvCell(user && user.nama ? user.nama : 'TIADA NAMA'),
      sanitizeCsvCell(user && user.emel ? user.emel : 'TIADA EMEL'),
      sanitizeCsvCell(user && user.kategori ? user.kategori : 'TIADA'),
      sanitizeCsvCell(user && user.status ? user.status : 'TIADA')
    ];
    csvContent += `${row.join(',')}\n`;
  });

  return csvContent;
}

export function exportLeaderboardCSV(leaderboardData, filterType) {
  if (!Array.isArray(leaderboardData) || leaderboardData.length === 0) {
    return { success: false, message: 'Tiada data untuk dieksport.' };
  }

  const meta = resolveLeaderboardFilterMeta(filterType);
  let csvContent = '\uFEFF';
  csvContent += [
    'Kedudukan',
    'Daerah',
    'Nama Sekolah',
    'Kod Sekolah',
    'Jenis Sekolah',
    'Jumlah ID',
    sanitizeCsvCell(meta.columnName),
    'Peratusan (%)'
  ].join(',') + '\n';

  leaderboardData.forEach((school, index) => {
    const mappedTotal = Number.isFinite(Number(school && school.mappedTotal))
      ? Number(school.mappedTotal)
      : 0;
    const metricCount = Number.isFinite(Number(school && school.metricCount))
      ? Number(school.metricCount)
      : 0;
    const percentage = Number.isFinite(Number(school && school.percentage))
      ? Number(school.percentage).toFixed(2)
      : '0.00';

    const row = [
      index + 1,
      sanitizeCsvCell(school && school.daerah ? school.daerah : ''),
      sanitizeCsvCell(school && school.nama_sekolah ? school.nama_sekolah : ''),
      sanitizeCsvCell(school && school.kod_sekolah ? school.kod_sekolah : ''),
      sanitizeCsvCell(school && school.jenis_sekolah ? school.jenis_sekolah : ''),
      mappedTotal,
      metricCount,
      percentage
    ];
    csvContent += `${row.join(',')}\n`;
  });

  const filename = `Prestasi_DELIMa_${meta.fileSlug}_${getDateStamp()}.csv`;
  const downloaded = triggerCsvDownload(csvContent, filename);
  return {
    success: downloaded,
    count: leaderboardData.length,
    filename,
    message: downloaded ? '' : 'Gagal memuat turun fail CSV pada pelayar ini.'
  };
}

export function exportSpecificUserListCSV(users, labelTitle, kodSekolah) {
  if (!Array.isArray(users) || users.length === 0) {
    return { success: false, message: 'Tiada data untuk dieksport.' };
  }

  const safeTitle = sanitizeFilenamePart(labelTitle, 'SARINGAN');
  const safeKod = sanitizeFilenamePart(kodSekolah, 'SEKOLAH');
  const filename = `Senarai_${safeTitle}_${safeKod}_${getDateStamp()}.csv`;
  const downloaded = triggerCsvDownload(buildUserCsvContent(users), filename);

  return {
    success: downloaded,
    count: users.length,
    filename,
    message: downloaded ? '' : 'Gagal memuat turun fail CSV pada pelayar ini.'
  };
}

export function exportSchoolAllUsersCSV(users, kodSekolah, namaSekolah) {
  if (!Array.isArray(users) || users.length === 0) {
    return { success: false, message: 'Tiada rekod pengguna dijumpai untuk dieksport.' };
  }

  const now = new Date();
  const safeKod = sanitizeFilenamePart(kodSekolah, 'SEKOLAH');
  const safeNama = sanitizeFilenamePart(namaSekolah, 'SEKOLAH');
  const filename = `DELIMa_${safeKod}_${safeNama}_${getDateStamp(now)}_${getTimeStamp(now)}.csv`;
  const downloaded = triggerCsvDownload(buildUserCsvContent(users), filename);

  return {
    success: downloaded,
    count: users.length,
    filename,
    message: downloaded ? '' : 'Gagal memuat turun fail CSV pada pelayar ini.'
  };
}

function getStatusDescriptionForTelegram(statusKey) {
  const normalized = String(statusKey || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (normalized === 'AKTIF') {
    return '__Penerangan: AKTIF LOG MASUK adalah akaun DELIMa yang ada aktiviti log keluar dan masuk di GMAIL melalui Portal DELIMa 3.0, kurang 90 hari.__\n\n';
  }
  if (normalized === 'TIDAK_AKTIF') {
    return '__Penerangan: TIDAK AKTIF (>90 HARI) adalah akaun DELIMa yang tiada aktiviti log keluar dan masuk di GMAIL melalui Portal DELIMa 3.0, melebihi 90 hari.__\n\n';
  }
  if (normalized === 'BELUM_LOGIN') {
    return '__Penerangan: BELUM PERNAH LOGIN adalah akaun DELIMa yang BELUM login ke GMAIL melalui Portal DELIMa 3.0.__\n\n';
  }
  return '';
}

export function formatLeaderboardTelegramText(leaderboardData, filterType, selectedDaerah = 'SEMUA') {
  if (!Array.isArray(leaderboardData) || leaderboardData.length === 0) {
    return '';
  }

  const meta = resolveLeaderboardFilterMeta(filterType);
  const normalizedDaerah = String(selectedDaerah || 'SEMUA').trim().toUpperCase() || 'SEMUA';
  const peringkatText = normalizedDaerah === 'SEMUA' ? 'NEGERI MELAKA' : `PPD ${normalizedDaerah}`;

  let text = '\uD83D\uDCCA **PRESTASI ID DELIMA**\n';
  text += `Kategori: **${meta.badgeTitle}**\n`;
  text += `Peringkat: **${peringkatText}**\n\n`;
  text += getStatusDescriptionForTelegram(meta.status);

  leaderboardData.forEach((school, index) => {
    const pct = Number.isFinite(Number(school && school.percentage)) ? Number(school.percentage) : 0;
    const indicator = getPercentageIndicatorStyle(pct, meta.status);
    const schoolName = school && school.nama_sekolah ? school.nama_sekolah : 'TIADA NAMA';
    text += `${index + 1}. ${indicator.emoji}${schoolName} - **${pct.toFixed(1)}%**\n`;
  });

  text += '\n---\n';
  if (normalizedDaerah === 'SEMUA') {
    text += '__Disediakan oleh:__\n__SEKTOR SUMBER TEKNOLOGI PENDIDIKAN__\n__JABATAN PENDIDIKAN NEGERI MELAKA__';
  } else {
    text += `__Disediakan oleh:__\n__UNIT SUMBER TEKNOLOGI PENDIDIKAN__\n__PEJABAT PENDIDIKAN DAERAH ${normalizedDaerah}__`;
  }

  return text;
}

export function formatSpecificUserListTelegramText(
  users,
  labelTitle,
  kodSekolah,
  typeFilter,
  schoolData = null
) {
  if (!Array.isArray(users) || users.length === 0) {
    return '';
  }

  const safeKod = String(kodSekolah || '').trim().toUpperCase();
  const namaSekolah = schoolData && schoolData.nama_sekolah ? schoolData.nama_sekolah : safeKod;
  const daerahSekolah = schoolData && schoolData.daerah
    ? String(schoolData.daerah).trim().toUpperCase()
    : '';

  let text = '\uD83D\uDCCB **SENARAI ID DELIMA SEKOLAH**\n';
  text += `Sekolah: **${namaSekolah}** (${safeKod})\n`;
  if (daerahSekolah) {
    text += `Daerah: **${daerahSekolah}**\n`;
  }
  text += `Kategori: **${labelTitle}**\n`;
  text += `Jumlah Rekod: **${users.length} Akaun**\n\n`;
  text += getStatusDescriptionForTelegram(typeFilter);

  users.forEach((user, index) => {
    const namaPengguna = (user && user.nama ? String(user.nama) : 'TIADA NAMA').trim();
    const emelPengguna = (user && user.emel ? String(user.emel) : 'TIADA EMEL').trim();
    text += `${index + 1}. **${namaPengguna}**\n   ID: \`${emelPengguna}\`\n`;
  });

  text += '\n---\n';
  if (daerahSekolah && daerahSekolah !== 'TIADA MAKLUMAT DAERAH') {
    text += `__Disediakan melalui Dashboard ID DELIMa (${daerahSekolah})__`;
  } else {
    text += '__Disediakan melalui Dashboard ID DELIMa__';
  }

  return text;
}

function legacyCopyFallback(text) {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.className = 'fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none';
  document.body.appendChild(textArea);

  let copied = false;
  try {
    textArea.focus();
    textArea.select();
    if (typeof textArea.setSelectionRange === 'function') {
      textArea.setSelectionRange(0, text.length);
    }
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textArea);
  }

  return copied;
}

export async function copyTextToClipboard(text) {
  const value = text === null || text === undefined ? '' : String(text);
  if (!value) {
    return false;
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function' &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  ) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return legacyCopyFallback(value);
    }
  }

  return legacyCopyFallback(value);
}

export async function copyLeaderboardToTelegram(leaderboardData, filterType, selectedDaerah = 'SEMUA') {
  const text = formatLeaderboardTelegramText(leaderboardData, filterType, selectedDaerah);
  if (!text) {
    return { success: false, text: '', message: 'Tiada data untuk disalin.' };
  }

  const copied = await copyTextToClipboard(text);
  return {
    success: copied,
    text,
    message: copied ? '' : 'Gagal menyalin teks pada pelayar ini.'
  };
}

export async function copySpecificUserListToTelegram(
  users,
  labelTitle,
  kodSekolah,
  typeFilter,
  schoolData = null
) {
  const text = formatSpecificUserListTelegramText(users, labelTitle, kodSekolah, typeFilter, schoolData);
  if (!text) {
    return { success: false, text: '', message: 'Tiada data untuk disalin.' };
  }

  const copied = await copyTextToClipboard(text);
  return {
    success: copied,
    text,
    message: copied ? '' : 'Gagal menyalin teks pada pelayar ini.'
  };
}