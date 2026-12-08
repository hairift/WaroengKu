import { z } from 'zod';
import { and, asc, desc, eq, isNull, like, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { debtPayments, payables, purchases, suppliers } from '../db/schema.js';
import { ConflictError, NotFoundError, periksaSkema } from '../lib/errors.js';
import { keSen } from '../lib/money.js';

const skemaSupplier = z.object({
  nama: z.string().trim().min(2, 'Nama supplier minimal 2 karakter').max(150),
  kontak: z.string().trim().max(120).optional().default(''),
  telepon: z.string().trim().max(40).optional().default(''),
  email: z.union([z.string().trim().email('Format email tidak valid'), z.literal('')]).optional().default(''),
  alamat: z.string().trim().max(500).optional().default(''),
  catatan: z.string().trim().max(500).optional().default(''),
});

/**
 * Daftar supplier beserta nilai pembelian dan utang berjalan.
 * @param {{cari?: string}} filter
 */
export async function daftarSupplier(filter = {}) {
  const db = getDb();
  const syarat = [isNull(suppliers.dihapusPada)];
  if (filter.cari) {
    const pola = `%${filter.cari.trim()}%`;
    syarat.push(or(like(suppliers.nama, pola), like(suppliers.telepon, pola), like(suppliers.kontak, pola)));
  }

  return db
    .select({
      id: suppliers.id,
      nama: suppliers.nama,
      kontak: suppliers.kontak,
      telepon: suppliers.telepon,
      email: suppliers.email,
      alamat: suppliers.alamat,
      catatan: suppliers.catatan,
      aktif: suppliers.aktif,
      totalPembelian: sql`COALESCE((SELECT SUM(total) FROM purchases WHERE purchases.supplier_id = ${suppliers.id} AND purchases.status = 'diterima'), 0)`.mapWith(
        String,
      ),
      utang: sql`COALESCE((SELECT SUM(total - dibayar) FROM payables WHERE payables.supplier_id = ${suppliers.id} AND payables.status <> 'lunas'), 0)`.mapWith(
        String,
      ),
    })
    .from(suppliers)
    .where(and(...syarat))
    .orderBy(asc(suppliers.nama));
}

/**
 * @param {number} id
 */
export async function ambilSupplier(id) {
  const [supplier] = await getDb()
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.id, id), isNull(suppliers.dihapusPada)))
    .limit(1);
  if (!supplier) throw new NotFoundError('Supplier tidak ditemukan.');
  return supplier;
}

/**
 * @param {object} input
 */
export async function buatSupplier(input) {
  const data = periksaSkema(skemaSupplier, input);
  const [hasil] = await getDb().insert(suppliers).values({
    nama: data.nama,
    kontak: data.kontak || null,
    telepon: data.telepon || null,
    email: data.email || null,
    alamat: data.alamat || null,
    catatan: data.catatan || null,
  });
  return hasil.insertId;
}

/**
 * @param {number} id
 * @param {object} input
 */
export async function ubahSupplier(id, input) {
  const data = periksaSkema(skemaSupplier, input);
  await ambilSupplier(id);
  await getDb()
    .update(suppliers)
    .set({
      nama: data.nama,
      kontak: data.kontak || null,
      telepon: data.telepon || null,
      email: data.email || null,
      alamat: data.alamat || null,
      catatan: data.catatan || null,
    })
    .where(eq(suppliers.id, id));
}

/**
 * Menonaktifkan supplier. Ditolak bila masih ada utang berjalan.
 * @param {number} id
 */
export async function nonaktifkanSupplier(id) {
  const [utang] = await getDb()
    .select({ sisa: sql`COALESCE(SUM(${payables.total} - ${payables.dibayar}), 0)`.mapWith(String) })
    .from(payables)
    .where(and(eq(payables.supplierId, id), sql`${payables.status} <> 'lunas'`));

  if (keSen(utang?.sisa ?? '0') > 0) {
    throw new ConflictError('Supplier masih memiliki utang yang belum lunas.');
  }

  await getDb()
    .update(suppliers)
    .set({ aktif: false, dihapusPada: new Date() })
    .where(eq(suppliers.id, id));
}

/**
 * Riwayat pembelian dan pembayaran utang seorang supplier.
 * @param {number} supplierId
 */
export async function riwayatSupplier(supplierId) {
  const db = getDb();
  const pembelian = await db
    .select({
      id: purchases.id,
      nomorPembelian: purchases.nomorPembelian,
      tanggal: purchases.tanggal,
      total: purchases.total,
      dibayar: purchases.dibayar,
      sisaTagihan: purchases.sisaTagihan,
      statusPembayaran: purchases.statusPembayaran,
    })
    .from(purchases)
    .where(eq(purchases.supplierId, supplierId))
    .orderBy(desc(purchases.tanggal))
    .limit(50);

  const pembayaran = await db
    .select({
      id: debtPayments.id,
      jumlah: debtPayments.jumlah,
      metode: debtPayments.metode,
      dibayarPada: debtPayments.dibayarPada,
      nomorPembelian: purchases.nomorPembelian,
    })
    .from(debtPayments)
    .innerJoin(payables, eq(debtPayments.payableId, payables.id))
    .leftJoin(purchases, eq(payables.purchaseId, purchases.id))
    .where(eq(payables.supplierId, supplierId))
    .orderBy(desc(debtPayments.dibayarPada))
    .limit(50);

  const [ringkasan] = await db
    .select({
      totalPembelian: sql`COALESCE(SUM(${purchases.total}), 0)`.mapWith(String),
      jumlahPembelian: sql`COUNT(*)`.mapWith(Number),
    })
    .from(purchases)
    .where(and(eq(purchases.supplierId, supplierId), eq(purchases.status, 'diterima')));

  const [utang] = await db
    .select({ sisa: sql`COALESCE(SUM(${payables.total} - ${payables.dibayar}), 0)`.mapWith(String) })
    .from(payables)
    .where(and(eq(payables.supplierId, supplierId), sql`${payables.status} <> 'lunas'`));

  return {
    pembelian,
    pembayaran,
    totalPembelianSen: keSen(ringkasan?.totalPembelian ?? '0'),
    jumlahPembelian: ringkasan?.jumlahPembelian ?? 0,
    utangSen: keSen(utang?.sisa ?? '0'),
  };
}
