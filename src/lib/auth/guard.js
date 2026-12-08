import { ForbiddenError } from '../errors.js';
import { punyaIzin } from '../permissions.js';

/**
 * Menjaga halaman agar hanya dapat diakses pengguna dengan izin tertentu.
 *
 * Middleware sudah memastikan pengguna sudah login untuk rute /app dan /api.
 * Fungsi ini menambahkan pemeriksaan izin granular. Bila izin tidak cukup,
 * pengguna diarahkan ke halaman 403 dengan pesan yang jelas.
 *
 * @param {import('astro').APIContext} konteks
 * @param {string[]} daftarIzin minimal salah satu izin harus dimiliki
 * @returns {Promise<{pengguna: object} | {redirect: Response}>}
 */
export async function jaga(konteks, daftarIzin = []) {
  const pengguna = konteks.locals.pengguna;
  if (!pengguna) {
    return { redirect: konteks.redirect(`/login?next=${encodeURIComponent(konteks.url.pathname)}`) };
  }
  if (daftarIzin.length > 0 && !daftarIzin.some((izin) => punyaIzin(pengguna.peran, izin))) {
    return { redirect: konteks.redirect('/403') };
  }
  return { pengguna };
}

/**
 * Versi yang melempar error, dipakai di dalam service dan API.
 * @param {object} pengguna
 * @param {string} izin
 */
export function pastikanIzin(pengguna, izin) {
  if (!pengguna) throw new ForbiddenError('Sesi tidak ditemukan. Silakan masuk kembali.');
  if (!punyaIzin(pengguna.peran, izin)) {
    throw new ForbiddenError('Anda tidak memiliki akses untuk tindakan ini.');
  }
}
