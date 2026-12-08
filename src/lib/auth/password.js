import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

// Parameter scrypt mengikuti rekomendasi OWASP untuk kata sandi.
const N = 16384;
const R = 8;
const P = 1;
const PANJANG_KUNCI = 64;
const MAKS_MEMORI = 64 * 1024 * 1024;

/**
 * Membuat hash kata sandi dengan scrypt dan salt acak.
 * Format: scrypt$N$r$p$salt$hash (base64).
 *
 * @param {string} kataSandi
 * @returns {Promise<string>}
 */
export async function hashKataSandi(kataSandi) {
  const salt = randomBytes(16);
  const kunci = await scrypt(kataSandi.normalize('NFKC'), salt, PANJANG_KUNCI, {
    N,
    r: R,
    p: P,
    maxmem: MAKS_MEMORI,
  });
  return ['scrypt', N, R, P, salt.toString('base64'), kunci.toString('base64')].join('$');
}

/**
 * Memverifikasi kata sandi terhadap hash tersimpan.
 * Perbandingan memakai timingSafeEqual untuk menghindari timing attack.
 *
 * @param {string} kataSandi
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
export async function verifikasiKataSandi(kataSandi, hash) {
  if (typeof hash !== 'string') return false;
  const bagian = hash.split('$');
  if (bagian.length !== 6 || bagian[0] !== 'scrypt') return false;

  const [, n, r, p, saltB64, kunciB64] = bagian;
  const salt = Buffer.from(saltB64, 'base64');
  const kunciTersimpan = Buffer.from(kunciB64, 'base64');

  try {
    const kunci = await scrypt(kataSandi.normalize('NFKC'), salt, kunciTersimpan.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: MAKS_MEMORI,
    });
    return timingSafeEqual(kunci, kunciTersimpan);
  } catch {
    return false;
  }
}

/**
 * Aturan kekuatan kata sandi minimum.
 * @param {string} kataSandi
 * @returns {string | null} pesan kesalahan atau null bila valid
 */
export function periksaKekuatanKataSandi(kataSandi) {
  if (typeof kataSandi !== 'string' || kataSandi.length < 8) {
    return 'Kata sandi minimal 8 karakter.';
  }
  if (kataSandi.length > 200) {
    return 'Kata sandi maksimal 200 karakter.';
  }
  if (!/[A-Za-z]/.test(kataSandi) || !/[0-9]/.test(kataSandi)) {
    return 'Kata sandi harus mengandung huruf dan angka.';
  }
  return null;
}
