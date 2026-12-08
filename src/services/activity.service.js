import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { activityLogs } from '../db/schema.js';

/**
 * Mencatat jejak audit untuk perubahan penting.
 *
 * @param {any} klien instance db atau transaksi
 * @param {{userId?: number|null, aksi: string, entitas?: string, entitasId?: string|number|null, deskripsi?: string, metadata?: object, ip?: string}} data
 */
export async function catatAktivitas(klien, data) {
  await klien.insert(activityLogs).values({
    userId: data.userId ?? null,
    aksi: data.aksi,
    entitas: data.entitas ?? null,
    entitasId: data.entitasId != null ? String(data.entitasId) : null,
    deskripsi: data.deskripsi?.slice(0, 255) ?? null,
    metadata: data.metadata ?? null,
    ip: data.ip?.slice(0, 64) ?? null,
  });
}

/**
 * Daftar aktivitas terbaru untuk halaman audit.
 *
 * @param {{halaman?: number, perHalaman?: number, aksi?: string, userId?: number}} filter
 * @returns {Promise<{baris: Array<object>, total: number, halaman: number, perHalaman: number}>}
 */
export async function daftarAktivitas(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(100, Math.max(10, filter.perHalaman ?? 30));

  const syarat = [];
  if (filter.aksi) syarat.push(eq(activityLogs.aksi, filter.aksi));
  if (filter.userId) syarat.push(eq(activityLogs.userId, filter.userId));
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: activityLogs.id,
      aksi: activityLogs.aksi,
      entitas: activityLogs.entitas,
      entitasId: activityLogs.entitasId,
      deskripsi: activityLogs.deskripsi,
      dibuatPada: activityLogs.dibuatPada,
      userId: activityLogs.userId,
      ip: activityLogs.ip,
      metadata: activityLogs.metadata,
      namaPengguna: sql`(SELECT nama FROM users WHERE users.id = ${activityLogs.userId})`,
    })
    .from(activityLogs)
    .where(where)
    .orderBy(desc(activityLogs.dibuatPada), desc(activityLogs.id))
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({ total: sql`COUNT(*)`.mapWith(Number) })
    .from(activityLogs)
    .where(where);

  return { baris, total: hitung?.total ?? 0, halaman, perHalaman };
}
