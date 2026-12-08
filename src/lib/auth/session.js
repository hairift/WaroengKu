import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq, lt } from 'drizzle-orm';
import { getDb } from '../../db/client.js';
import { sessions, users } from '../../db/schema.js';

export const NAMA_COOKIE_SESI = 'wk_sesi';

/** Umur sesi: 7 hari, diperpanjang otomatis saat dipakai. */
const UMUR_SESI_MS = 7 * 24 * 60 * 60 * 1000;
const PERPANJANG_JIKA_SISA_MS = 3 * 24 * 60 * 60 * 1000;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function samaAman(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Membuat sesi baru dan mengembalikan token yang harus disimpan di cookie.
 * Yang disimpan di database hanya hash token, bukan token aslinya.
 *
 * @param {number} userId
 * @param {{ip?: string, userAgent?: string}} info
 * @returns {Promise<{token: string, kedaluwarsa: Date}>}
 */
export async function buatSesi(userId, info = {}) {
  const id = randomBytes(16).toString('hex');
  const token = randomBytes(32).toString('base64url');
  const kedaluwarsa = new Date(Date.now() + UMUR_SESI_MS);

  await getDb()
    .insert(sessions)
    .values({
      id,
      userId,
      tokenHash: hashToken(token),
      kedaluwarsa,
      ip: info.ip ? String(info.ip).slice(0, 64) : null,
      userAgent: info.userAgent ? String(info.userAgent).slice(0, 255) : null,
    });

  return { token: `${id}.${token}`, kedaluwarsa };
}

/**
 * Membaca sesi dari cookie dan mengembalikan data pengguna bila valid.
 *
 * @param {{get: (nama: string) => {value?: string} | undefined}} cookies
 * @returns {Promise<{id: number, nama: string, email: string, peran: string} | null>}
 */
export async function bacaSesi(cookies) {
  const cookie = cookies.get(NAMA_COOKIE_SESI);
  const nilai = cookie?.value;
  if (!nilai || typeof nilai !== 'string') return null;

  const [id, token] = nilai.split('.');
  if (!id || !token) return null;

  const baris = await getDb()
    .select({
      sessionId: sessions.id,
      tokenHash: sessions.tokenHash,
      kedaluwarsa: sessions.kedaluwarsa,
      userId: users.id,
      nama: users.nama,
      email: users.email,
      peran: users.peran,
      aktif: users.aktif,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, id))
    .limit(1);

  const sesi = baris[0];
  if (!sesi) return null;
  if (!sesi.aktif) return null;
  if (!samaAman(hashToken(token), sesi.tokenHash)) return null;

  if (sesi.kedaluwarsa.getTime() <= Date.now()) {
    await getDb().delete(sessions).where(eq(sessions.id, id));
    return null;
  }

  // Perpanjang sesi yang hampir habis agar pengguna tidak tiba-tiba keluar.
  if (sesi.kedaluwarsa.getTime() - Date.now() < PERPANJANG_JIKA_SISA_MS) {
    const kedaluwarsaBaru = new Date(Date.now() + UMUR_SESI_MS);
    await getDb().update(sessions).set({ kedaluwarsa: kedaluwarsaBaru }).where(eq(sessions.id, id));
    cookies.set(NAMA_COOKIE_SESI, nilai, opsiCookieSesi(kedaluwarsaBaru));
  }

  return {
    id: sesi.userId,
    nama: sesi.nama,
    email: sesi.email,
    peran: sesi.peran,
  };
}

/**
 * Menghapus sesi dari database dan dari cookie.
 * @param {{get: Function, delete: Function}} cookies
 */
export async function hapusSesi(cookies) {
  const cookie = cookies.get(NAMA_COOKIE_SESI);
  const id = cookie?.value?.split('.')?.[0];
  if (id) {
    await getDb().delete(sessions).where(eq(sessions.id, id));
  }
  cookies.delete(NAMA_COOKIE_SESI, { path: '/' });
}

/**
 * Menghapus semua sesi kedaluwarsa. Dipanggil saat login agar tabel tidak menumpuk.
 */
export async function bersihkanSesiKedaluwarsa() {
  await getDb().delete(sessions).where(lt(sessions.kedaluwarsa, new Date()));
}

/**
 * Opsi cookie sesi: HttpOnly, SameSite Lax, Secure di production.
 * @param {Date} kedaluwarsa
 */
export function opsiCookieSesi(kedaluwarsa) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: kedaluwarsa,
  };
}
