/**
 * Utilitas tanggal dan waktu.
 *
 * Database menyimpan timestamp dalam UTC, sedangkan pengguna melihat waktu
 * Asia/Jakarta (UTC+7, tanpa daylight saving). Semua konversi "hari ini" atau
 * "awal bulan" dilakukan di zona Jakarta agar laporan tidak bergeser satu hari.
 */

export const ZONA_WAKTU = 'Asia/Jakarta';
const OFFSET_JAKARTA = '+07:00';

const formatterTanggal = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: ZONA_WAKTU,
});

const formatterTanggalPanjang = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: ZONA_WAKTU,
});

const formatterWaktu = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: ZONA_WAKTU,
});

const formatterTanggalWaktu = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: ZONA_WAKTU,
});

const formatterIsoJakarta = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: ZONA_WAKTU,
});

/**
 * Tanggal hari ini di Jakarta dalam format YYYY-MM-DD.
 * @returns {string}
 */
export function hariIniJakarta() {
  return formatterIsoJakarta.format(new Date());
}

/**
 * Mengubah string tanggal YYYY-MM-DD (waktu Jakarta) menjadi Date UTC awal hari.
 * @param {string} tanggal
 * @returns {Date}
 */
export function awalHariJakarta(tanggal) {
  return new Date(`${tanggal}T00:00:00.000${OFFSET_JAKARTA}`);
}

/**
 * Mengubah string tanggal YYYY-MM-DD menjadi Date UTC akhir hari.
 * @param {string} tanggal
 * @returns {Date}
 */
export function akhirHariJakarta(tanggal) {
  return new Date(`${tanggal}T23:59:59.999${OFFSET_JAKARTA}`);
}

/**
 * Tanggal (YYYY-MM-DD) dari sebuah Date pada zona Jakarta.
 * @param {Date} tanggal
 * @returns {string}
 */
export function keTanggalJakarta(tanggal) {
  return formatterIsoJakarta.format(tanggal);
}

/**
 * Format tanggal ringkas, contoh: "08 Des 2026".
 * @param {Date|string|null|undefined} tanggal
 * @returns {string}
 */
export function formatTanggal(tanggal) {
  if (!tanggal) return '-';
  const d = tanggal instanceof Date ? tanggal : new Date(tanggal);
  if (Number.isNaN(d.getTime())) return '-';
  return formatterTanggal.format(d);
}

/**
 * Format tanggal panjang, contoh: "8 Desember 2026".
 * @param {Date|string|null|undefined} tanggal
 * @returns {string}
 */
export function formatTanggalPanjang(tanggal) {
  if (!tanggal) return '-';
  const d = tanggal instanceof Date ? tanggal : new Date(tanggal);
  if (Number.isNaN(d.getTime())) return '-';
  return formatterTanggalPanjang.format(d);
}

/**
 * Format jam, contoh: "14:05".
 * @param {Date|string|null|undefined} tanggal
 * @returns {string}
 */
export function formatWaktu(tanggal) {
  if (!tanggal) return '-';
  const d = tanggal instanceof Date ? tanggal : new Date(tanggal);
  if (Number.isNaN(d.getTime())) return '-';
  return formatterWaktu.format(d);
}

/**
 * Format tanggal dan jam, contoh: "08 Des 2026, 14:05".
 * @param {Date|string|null|undefined} tanggal
 * @returns {string}
 */
export function formatTanggalWaktu(tanggal) {
  if (!tanggal) return '-';
  const d = tanggal instanceof Date ? tanggal : new Date(tanggal);
  if (Number.isNaN(d.getTime())) return '-';
  return formatterTanggalWaktu.format(d);
}

/**
 * Menggeser string tanggal sejumlah hari.
 * @param {string} tanggal format YYYY-MM-DD
 * @param {number} hari
 * @returns {string}
 */
export function geserTanggal(tanggal, hari) {
  const d = awalHariJakarta(tanggal);
  d.setUTCDate(d.getUTCDate() + hari);
  return keTanggalJakarta(d);
}

/**
 * Rentang tanggal berdasarkan preset periode yang dipakai filter laporan.
 *
 * @param {string} preset
 * @param {{dari?: string, sampai?: string}} kustom
 * @returns {{dari: string, sampai: string, label: string}}
 */
export function rentangPeriode(preset = 'bulan_ini', kustom = {}) {
  const hariIni = hariIniJakarta();
  const tahun = Number(hariIni.slice(0, 4));
  const bulan = Number(hariIni.slice(5, 7));

  switch (preset) {
    case 'hari_ini':
      return { dari: hariIni, sampai: hariIni, label: 'Hari ini' };
    case '7_hari':
      return { dari: geserTanggal(hariIni, -6), sampai: hariIni, label: '7 hari terakhir' };
    case '30_hari':
      return { dari: geserTanggal(hariIni, -29), sampai: hariIni, label: '30 hari terakhir' };
    case 'bulan_lalu': {
      const awalBulanLalu = new Date(Date.UTC(tahun, bulan - 2, 1));
      const akhirBulanLalu = new Date(Date.UTC(tahun, bulan - 1, 0));
      return {
        dari: keTanggalJakarta(awalBulanLalu),
        sampai: keTanggalJakarta(akhirBulanLalu),
        label: 'Bulan lalu',
      };
    }
    case 'tahun_ini':
      return { dari: `${tahun}-01-01`, sampai: hariIni, label: `Tahun ${tahun}` };
    case 'kustom': {
      const dari = kustom.dari || hariIni;
      const sampai = kustom.sampai || hariIni;
      return {
        dari: dari <= sampai ? dari : sampai,
        sampai: dari <= sampai ? sampai : dari,
        label: 'Periode pilihan',
      };
    }
    case 'bulan_ini':
    default: {
      const awal = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
      return { dari: awal, sampai: hariIni, label: 'Bulan ini' };
    }
  }
}

/**
 * Menghitung jumlah hari keterlambatan pembayaran.
 * @param {string|Date|null} jatuhTempo
 * @returns {number} 0 bila belum lewat
 */
export function hariTerlambat(jatuhTempo) {
  if (!jatuhTempo) return 0;
  const tanggalJatuhTempo =
    typeof jatuhTempo === 'string' ? jatuhTempo.slice(0, 10) : keTanggalJakarta(jatuhTempo);
  const selisih = awalHariJakarta(hariIniJakarta()) - awalHariJakarta(tanggalJatuhTempo);
  return Math.max(0, Math.round(selisih / 86_400_000));
}
