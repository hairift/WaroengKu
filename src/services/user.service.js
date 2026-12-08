import { z } from 'zod';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { users } from '../db/schema.js';
import { ConflictError, ForbiddenError, NotFoundError, AppError, periksaSkema } from '../lib/errors.js';
import {
  hashKataSandi,
  periksaKekuatanKataSandi,
  verifikasiKataSandi,
} from '../lib/auth/password.js';
import { catatAktivitas } from './activity.service.js';

const skemaPenggunaBaru = z.object({
  nama: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid').max(190),
  kataSandi: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200),
  peran: z.enum(['owner', 'admin', 'kasir']),
});

const skemaUbahPengguna = z.object({
  nama: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid').max(190),
  peran: z.enum(['owner', 'admin', 'kasir']),
  aktif: z.preprocess((v) => v === true || v === 'true' || v === 'on' || v === '1', z.boolean()),
});

/**
 * Daftar pengguna aktif dan nonaktif.
 */
export async function daftarPengguna() {
  return getDb()
    .select({
      id: users.id,
      nama: users.nama,
      email: users.email,
      peran: users.peran,
      aktif: users.aktif,
      loginTerakhir: users.loginTerakhir,
      dibuatPada: users.dibuatPada,
    })
    .from(users)
    .where(isNull(users.dihapusPada))
    .orderBy(asc(users.nama));
}

/**
 * Memverifikasi kredensial login.
 * Mengembalikan null bila email tidak ada atau kata sandi salah, tanpa
 * membedakan keduanya agar tidak membocorkan email mana yang terdaftar.
 *
 * @param {string} email
 * @param {string} kataSandi
 */
export async function autentikasi(email, kataSandi) {
  const emailBersih = String(email ?? '').trim().toLowerCase();
  if (!emailBersih || !kataSandi) return null;

  const [pengguna] = await getDb()
    .select()
    .from(users)
    .where(and(eq(users.email, emailBersih), isNull(users.dihapusPada)))
    .limit(1);

  if (!pengguna || !pengguna.aktif) return null;

  const cocok = await verifikasiKataSandi(String(kataSandi), pengguna.kataSandiHash);
  if (!cocok) return null;

  await getDb().update(users).set({ loginTerakhir: new Date() }).where(eq(users.id, pengguna.id));

  return { id: pengguna.id, nama: pengguna.nama, email: pengguna.email, peran: pengguna.peran };
}

/**
 * Membuat pengguna baru.
 * @param {object} input
 * @param {{id: number}} admin
 */
export async function buatPengguna(input, admin) {
  const data = periksaSkema(skemaPenggunaBaru, input);

  const masalahSandi = periksaKekuatanKataSandi(data.kataSandi);
  if (masalahSandi) throw new AppError(masalahSandi, { fieldErrors: { kataSandi: masalahSandi } });

  const [duplikat] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, data.email)).limit(1);
  if (duplikat) throw new ConflictError('Email sudah dipakai pengguna lain.', { email: 'Email sudah terdaftar' });

  const hash = await hashKataSandi(data.kataSandi);
  const [hasil] = await getDb().insert(users).values({
    nama: data.nama,
    email: data.email,
    kataSandiHash: hash,
    peran: data.peran,
  });

  await catatAktivitas(getDb(), {
    userId: admin.id,
    aksi: 'pengguna.buat',
    entitas: 'users',
    entitasId: hasil.insertId,
    deskripsi: `Menambahkan pengguna ${data.email} dengan peran ${data.peran}`,
  });

  return hasil.insertId;
}

/**
 * Mengubah data pengguna.
 * @param {number} id
 * @param {object} input
 * @param {{id: number}} admin
 */
export async function ubahPengguna(id, input, admin) {
  const data = periksaSkema(skemaUbahPengguna, input);
  const db = getDb();

  const [pengguna] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!pengguna) throw new NotFoundError('Pengguna tidak ditemukan.');

  if (pengguna.email !== data.email) {
    const [duplikat] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email)).limit(1);
    if (duplikat) throw new ConflictError('Email sudah dipakai pengguna lain.', { email: 'Email sudah terdaftar' });
  }

  // Jangan sampai tidak ada pemilik aktif yang tersisa.
  if (pengguna.peran === 'owner' && (data.peran !== 'owner' || !data.aktif)) {
    const [jumlahOwner] = await db
      .select({ jumlah: sql`COUNT(*)`.mapWith(Number) })
      .from(users)
      .where(and(eq(users.peran, 'owner'), eq(users.aktif, true), isNull(users.dihapusPada)));
    if ((jumlahOwner?.jumlah ?? 0) <= 1) {
      throw new AppError('Minimal harus ada satu pemilik (owner) yang aktif.');
    }
  }

  await db
    .update(users)
    .set({ nama: data.nama, email: data.email, peran: data.peran, aktif: data.aktif })
    .where(eq(users.id, id));

  await catatAktivitas(db, {
    userId: admin.id,
    aksi: 'pengguna.ubah',
    entitas: 'users',
    entitasId: id,
    deskripsi: `Memperbarui pengguna ${data.email}`,
  });
}

/**
 * Mengatur ulang kata sandi pengguna (oleh owner).
 * @param {number} id
 * @param {string} kataSandiBaru
 * @param {{id: number}} admin
 */
export async function aturUlangKataSandi(id, kataSandiBaru, admin) {
  const masalah = periksaKekuatanKataSandi(kataSandiBaru);
  if (masalah) throw new AppError(masalah, { fieldErrors: { kataSandi: masalah } });

  const [pengguna] = await getDb().select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  if (!pengguna) throw new NotFoundError('Pengguna tidak ditemukan.');

  const hash = await hashKataSandi(kataSandiBaru);
  await getDb().update(users).set({ kataSandiHash: hash }).where(eq(users.id, id));

  await catatAktivitas(getDb(), {
    userId: admin.id,
    aksi: 'pengguna.reset_sandi',
    entitas: 'users',
    entitasId: id,
    deskripsi: `Mengatur ulang kata sandi ${pengguna.email}`,
  });
}

/**
 * Mengubah kata sandi sendiri.
 * @param {number} userId
 * @param {{kataSandiLama: string, kataSandiBaru: string}} input
 */
export async function ubahKataSandiSendiri(userId, input) {
  const db = getDb();
  const [pengguna] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!pengguna) throw new NotFoundError('Pengguna tidak ditemukan.');

  const cocok = await verifikasiKataSandi(input.kataSandiLama ?? '', pengguna.kataSandiHash);
  if (!cocok) throw new ForbiddenError('Kata sandi lama tidak sesuai.');

  const masalah = periksaKekuatanKataSandi(input.kataSandiBaru ?? '');
  if (masalah) throw new AppError(masalah, { fieldErrors: { kataSandiBaru: masalah } });

  const hash = await hashKataSandi(input.kataSandiBaru);
  await db.update(users).set({ kataSandiHash: hash }).where(eq(users.id, userId));

  await catatAktivitas(db, {
    userId,
    aksi: 'pengguna.ubah_sandi',
    entitas: 'users',
    entitasId: userId,
    deskripsi: 'Mengubah kata sandi sendiri',
  });
}

/**
 * Mengambil data pengguna berdasarkan id.
 * @param {number} id
 */
export async function ambilPengguna(id) {
  const [pengguna] = await getDb()
    .select({ id: users.id, nama: users.nama, email: users.email, peran: users.peran, aktif: users.aktif })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!pengguna) throw new NotFoundError('Pengguna tidak ditemukan.');
  return pengguna;
}
