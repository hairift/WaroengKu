/**
 * Pembatas percobaan login sederhana (in-memory).
 *
 * Cukup untuk satu instance aplikasi. Jika WaroengKu dijalankan dengan beberapa
 * instance, gunakan penyimpanan bersama (misalnya Redis) agar batasnya berlaku
 * global. Hal ini didokumentasikan di docs/security.md.
 */

const MAKS_PERCOBAAN = 5;
const JENDELA_MS = 15 * 60 * 1000;
const PEMBERSIHAN_MS = 5 * 60 * 1000;

/** @type {Map<string, {jumlah: number, mulai: number, terkunciSampai: number}>} */
const catatan = new Map();
let pembersihanTerakhir = 0;

function kunciUntuk(ip, email) {
  return `${ip ?? 'tanpa-ip'}|${(email ?? '').toLowerCase()}`;
}

function bersihkanKedaluwarsa(sekarang) {
  if (sekarang - pembersihanTerakhir < PEMBERSIHAN_MS) return;
  pembersihanTerakhir = sekarang;
  for (const [kunci, nilai] of catatan) {
    if (sekarang - nilai.mulai > JENDELA_MS && nilai.terkunciSampai < sekarang) {
      catatan.delete(kunci);
    }
  }
}

/**
 * Memeriksa apakah percobaan login masih diizinkan.
 * @param {string} ip
 * @param {string} email
 * @returns {{diizinkan: boolean, sisaDetik: number}}
 */
export function cekBatasLogin(ip, email) {
  const sekarang = Date.now();
  bersihkanKedaluwarsa(sekarang);
  const kunci = kunciUntuk(ip, email);
  const data = catatan.get(kunci);

  if (!data) return { diizinkan: true, sisaDetik: 0 };
  if (data.terkunciSampai > sekarang) {
    return { diizinkan: false, sisaDetik: Math.ceil((data.terkunciSampai - sekarang) / 1000) };
  }
  if (sekarang - data.mulai > JENDELA_MS) {
    catatan.delete(kunci);
    return { diizinkan: true, sisaDetik: 0 };
  }
  return { diizinkan: data.jumlah < MAKS_PERCOBAAN, sisaDetik: 0 };
}

/**
 * Mencatat percobaan login yang gagal.
 * @param {string} ip
 * @param {string} email
 */
export function catatLoginGagal(ip, email) {
  const sekarang = Date.now();
  const kunci = kunciUntuk(ip, email);
  const data = catatan.get(kunci);

  if (!data || sekarang - data.mulai > JENDELA_MS) {
    catatan.set(kunci, { jumlah: 1, mulai: sekarang, terkunciSampai: 0 });
    return;
  }

  data.jumlah += 1;
  if (data.jumlah >= MAKS_PERCOBAAN) {
    data.terkunciSampai = sekarang + JENDELA_MS;
  }
}

/**
 * Menghapus catatan setelah login berhasil.
 * @param {string} ip
 * @param {string} email
 */
export function resetBatasLogin(ip, email) {
  catatan.delete(kunciUntuk(ip, email));
}

/** Hanya dipakai oleh test. */
export function _resetSemuaBatasLogin() {
  catatan.clear();
  pembersihanTerakhir = 0;
}
