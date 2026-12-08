import { z } from 'zod';
import { and, asc, desc, eq, isNull, like, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import {
  cashAccounts,
  cashMovements,
  customers,
  debtPayments,
  receivables,
  salePayments,
  sales,
} from '../db/schema.js';
import { AppError, ConflictError, NotFoundError } from '../lib/errors.js';
import { dariSen, formatRupiah, keSen } from '../lib/money.js';
import { catatAktivitas } from './activity.service.js';

/**
 * Tanggal hari ini menurut zona Asia/Jakarta, dihitung di dalam SQL.
 * Database menyimpan timestamp dalam UTC sehingga CURDATE() bisa berbeda
 * satu hari saat malam hari WIB.
 */
const HARI_INI = sql.raw("DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'))");

const skemaPelanggan = z.object({
  nama: z.string().trim().min(2, 'Nama pelanggan minimal 2 karakter').max(150),
  telepon: z.string().trim().max(40).optional().default(''),
  alamat: z.string().trim().max(500).optional().default(''),
  catatan: z.string().trim().max(500).optional().default(''),
  limitKredit: z.preprocess(
    (nilai) => {
      if (nilai === null || nilai === undefined || nilai === '') return '0';
      if (typeof nilai === 'number') return nilai.toFixed(2);
      return String(nilai).replace(/\s|Rp/gi, '').replace(/,/g, '.');
    },
    z.string().regex(/^\d{1,15}(\.\d{1,4})?$/, 'Format angka tidak valid').transform((v) => dariSen(keSen(v))),
  ),
});

/**
 * Daftar pelanggan beserta saldo utangnya.
 * @param {{cari?: string}} filter
 */
export async function daftarPelanggan(filter = {}) {
  const db = getDb();
  const syarat = [isNull(customers.dihapusPada)];
  if (filter.cari) {
    const pola = `%${filter.cari.trim()}%`;
    syarat.push(or(like(customers.nama, pola), like(customers.telepon, pola)));
  }

  return db
    .select({
      id: customers.id,
      nama: customers.nama,
      telepon: customers.telepon,
      alamat: customers.alamat,
      catatan: customers.catatan,
      limitKredit: customers.limitKredit,
      aktif: customers.aktif,
      totalBelanja: sql`COALESCE((SELECT SUM(total) FROM sales WHERE sales.customer_id = ${customers.id} AND sales.status = 'selesai'), 0)`.mapWith(
        String,
      ),
      utang: sql`COALESCE((SELECT SUM(total - dibayar) FROM receivables WHERE receivables.customer_id = ${customers.id} AND receivables.status <> 'lunas'), 0)`.mapWith(
        String,
      ),
      transaksiTerakhir: sql`(SELECT MAX(tanggal) FROM sales WHERE sales.customer_id = ${customers.id})`,
    })
    .from(customers)
    .where(and(...syarat))
    .orderBy(asc(customers.nama));
}

/**
 * Mengambil satu pelanggan.
 * @param {number} id
 */
export async function ambilPelanggan(id) {
  const [pelanggan] = await getDb()
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), isNull(customers.dihapusPada)))
    .limit(1);
  if (!pelanggan) throw new NotFoundError('Pelanggan tidak ditemukan.');
  return pelanggan;
}

/**
 * Menambah pelanggan.
 * @param {object} input
 */
export async function buatPelanggan(input) {
  const data = skemaPelanggan.parse(input);
  const [hasil] = await getDb().insert(customers).values({
    nama: data.nama,
    telepon: data.telepon || null,
    alamat: data.alamat || null,
    catatan: data.catatan || null,
    limitKredit: data.limitKredit,
  });
  return hasil.insertId;
}

/**
 * Mengubah data pelanggan.
 * @param {number} id
 * @param {object} input
 */
export async function ubahPelanggan(id, input) {
  const data = skemaPelanggan.parse(input);
  await ambilPelanggan(id);
  await getDb()
    .update(customers)
    .set({
      nama: data.nama,
      telepon: data.telepon || null,
      alamat: data.alamat || null,
      catatan: data.catatan || null,
      limitKredit: data.limitKredit,
    })
    .where(eq(customers.id, id));
}

/**
 * Menonaktifkan pelanggan tanpa menghapus riwayat transaksi.
 * @param {number} id
 */
export async function nonaktifkanPelanggan(id) {
  const [utang] = await getDb()
    .select({ sisa: sql`COALESCE(SUM(${receivables.total} - ${receivables.dibayar}), 0)`.mapWith(String) })
    .from(receivables)
    .where(and(eq(receivables.customerId, id), sql`${receivables.status} <> 'lunas'`));

  if (keSen(utang?.sisa ?? '0') > 0) {
    throw new ConflictError('Pelanggan masih memiliki utang yang belum lunas.');
  }

  await getDb()
    .update(customers)
    .set({ aktif: false, dihapusPada: new Date() })
    .where(eq(customers.id, id));
}

/**
 * Daftar piutang pelanggan (uang yang harus ditagih).
 * @param {{status?: string, customerId?: number, cari?: string}} filter
 */
export async function daftarPiutang(filter = {}) {
  const db = getDb();
  const syarat = [];
  if (filter.status === 'belum_lunas') syarat.push(sql`${receivables.status} <> 'lunas'`);
  else if (filter.status && filter.status !== 'semua') syarat.push(eq(receivables.status, filter.status));
  if (filter.customerId) syarat.push(eq(receivables.customerId, filter.customerId));
  if (filter.cari) syarat.push(like(customers.nama, `%${filter.cari}%`));

  const baris = await db
    .select({
      id: receivables.id,
      total: receivables.total,
      dibayar: receivables.dibayar,
      sisa: sql`${receivables.total} - ${receivables.dibayar}`.mapWith(String),
      jatuhTempo: receivables.jatuhTempo,
      status: receivables.status,
      dibuatPada: receivables.dibuatPada,
      customerId: receivables.customerId,
      namaPelanggan: customers.nama,
      teleponPelanggan: customers.telepon,
      nomorNota: sales.nomorNota,
      saleId: receivables.saleId,
      umurHari: sql`DATEDIFF(${HARI_INI}, DATE(CONVERT_TZ(${receivables.dibuatPada}, '+00:00', '+07:00')))`.mapWith(Number),
    })
    .from(receivables)
    .leftJoin(customers, eq(receivables.customerId, customers.id))
    .leftJoin(sales, eq(receivables.saleId, sales.id))
    .where(syarat.length ? and(...syarat) : undefined)
    .orderBy(asc(receivables.status), asc(receivables.jatuhTempo), desc(receivables.dibuatPada));

  const [ringkasan] = await db
    .select({
      totalSisa: sql`COALESCE(SUM(${receivables.total} - ${receivables.dibayar}), 0)`.mapWith(String),
      jumlahBelumLunas: sql`SUM(CASE WHEN ${receivables.status} <> 'lunas' THEN 1 ELSE 0 END)`.mapWith(Number),
      jumlahTerlambat: sql`SUM(CASE WHEN ${receivables.status} <> 'lunas' AND ${receivables.jatuhTempo} IS NOT NULL AND ${receivables.jatuhTempo} < ${HARI_INI} THEN 1 ELSE 0 END)`.mapWith(
        Number,
      ),
    })
    .from(receivables);

  return {
    baris,
    totalSisaSen: keSen(ringkasan?.totalSisa ?? '0'),
    jumlahBelumLunas: ringkasan?.jumlahBelumLunas ?? 0,
    jumlahTerlambat: ringkasan?.jumlahTerlambat ?? 0,
  };
}

/**
 * Mencatat pembayaran piutang pelanggan.
 *
 * Uang yang diterima dicatat sebagai kas masuk, bukan sebagai penjualan baru,
 * agar omzet tidak dihitung dua kali.
 *
 * @param {number} receivableId
 * @param {{jumlah: string, metode: 'tunai'|'transfer'|'qris', catatan?: string, pengguna: {id: number}, ip?: string}} data
 */
export async function bayarPiutang(receivableId, data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [piutang] = await tx.select().from(receivables).where(eq(receivables.id, receivableId)).for('update').limit(1);
    if (!piutang) throw new NotFoundError('Piutang tidak ditemukan.');
    if (piutang.status === 'lunas') throw new AppError('Piutang ini sudah lunas.');

    const sisaSen = keSen(piutang.total) - keSen(piutang.dibayar);
    const jumlahSen = keSen(data.jumlah);
    if (jumlahSen <= 0) throw new AppError('Jumlah pembayaran harus lebih dari nol.');
    if (jumlahSen > sisaSen) {
      throw new AppError(`Jumlah pembayaran melebihi sisa tagihan (${formatRupiah(sisaSen)}).`, {
        fieldErrors: { jumlah: 'Melebihi sisa tagihan' },
      });
    }

    const daftarAkun = await tx
      .select({ id: cashAccounts.id, jenis: cashAccounts.jenis })
      .from(cashAccounts)
      .where(eq(cashAccounts.aktif, true));
    const jenisDicari = data.metode === 'tunai' ? 'tunai' : data.metode === 'qris' ? 'qris' : 'bank';
    const akunId = (daftarAkun.find((a) => a.jenis === jenisDicari) ?? daftarAkun[0])?.id;
    if (!akunId) throw new AppError('Belum ada akun kas aktif.');

    await tx.insert(debtPayments).values({
      receivableId,
      jumlah: dariSen(jumlahSen),
      metode: data.metode,
      cashAccountId: akunId,
      userId: data.pengguna.id,
      catatan: data.catatan?.slice(0, 255) ?? null,
    });

    const dibayarBaruSen = keSen(piutang.dibayar) + jumlahSen;
    const lunas = dibayarBaruSen >= keSen(piutang.total);
    await tx
      .update(receivables)
      .set({ dibayar: dariSen(dibayarBaruSen), status: lunas ? 'lunas' : 'sebagian' })
      .where(eq(receivables.id, receivableId));

    if (piutang.saleId) {
      const [penjualan] = await tx.select().from(sales).where(eq(sales.id, piutang.saleId)).limit(1);
      if (penjualan) {
        const totalDibayarSen = keSen(penjualan.dibayar) + jumlahSen;
        await tx
          .update(sales)
          .set({
            dibayar: dariSen(totalDibayarSen),
            sisaTagihan: dariSen(Math.max(0, keSen(penjualan.total) - totalDibayarSen)),
            statusPembayaran: lunas ? 'lunas' : totalDibayarSen > 0 ? 'sebagian' : 'belum_bayar',
          })
          .where(eq(sales.id, piutang.saleId));
      }
    }

    await tx.insert(cashMovements).values({
      cashAccountId: akunId,
      jenis: 'masuk',
      sumber: 'pembayaran_piutang',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'receivable',
      referensiId: receivableId,
      keterangan: 'Pembayaran piutang pelanggan',
      userId: data.pengguna.id,
    });

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'piutang.bayar',
      entitas: 'receivables',
      entitasId: receivableId,
      deskripsi: `Menerima pembayaran piutang ${formatRupiah(jumlahSen)}`,
      ip: data.ip,
    });

    return { sisaSen: keSen(piutang.total) - dibayarBaruSen, lunas };
  });
}

/**
 * Analisis umur piutang (aging) untuk membantu penagihan.
 */
export async function agingPiutang() {
  const hasil = await getDb().execute(sql`
    SELECT
      CASE
        WHEN DATEDIFF(${HARI_INI}, DATE(CONVERT_TZ(created_at, '+00:00', '+07:00'))) <= 30 THEN '0-30 hari'
        WHEN DATEDIFF(${HARI_INI}, DATE(CONVERT_TZ(created_at, '+00:00', '+07:00'))) <= 60 THEN '31-60 hari'
        WHEN DATEDIFF(${HARI_INI}, DATE(CONVERT_TZ(created_at, '+00:00', '+07:00'))) <= 90 THEN '61-90 hari'
        ELSE 'Lebih dari 90 hari'
      END AS kelompok,
      COUNT(*) AS jumlah,
      COALESCE(SUM(total - dibayar), 0) AS sisa
    FROM receivables
    WHERE status <> 'lunas'
    GROUP BY kelompok
    ORDER BY MIN(DATEDIFF(${HARI_INI}, DATE(CONVERT_TZ(created_at, '+00:00', '+07:00'))))
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    kelompok: b.kelompok,
    jumlah: Number(b.jumlah),
    sisaSen: keSen(b.sisa),
  }));
}

/**
 * Riwayat transaksi dan pembayaran seorang pelanggan (untuk halaman detail).
 * @param {number} customerId
 */
export async function riwayatPelanggan(customerId) {
  const db = getDb();
  const transaksi = await db
    .select({
      id: sales.id,
      nomorNota: sales.nomorNota,
      tanggal: sales.tanggal,
      total: sales.total,
      dibayar: sales.dibayar,
      sisaTagihan: sales.sisaTagihan,
      statusPembayaran: sales.statusPembayaran,
      status: sales.status,
    })
    .from(sales)
    .where(eq(sales.customerId, customerId))
    .orderBy(desc(sales.tanggal))
    .limit(50);

  const pembayaran = await db
    .select({
      id: debtPayments.id,
      jumlah: debtPayments.jumlah,
      metode: debtPayments.metode,
      dibayarPada: debtPayments.dibayarPada,
      catatan: debtPayments.catatan,
      nomorNota: sales.nomorNota,
    })
    .from(debtPayments)
    .innerJoin(receivables, eq(debtPayments.receivableId, receivables.id))
    .leftJoin(sales, eq(receivables.saleId, sales.id))
    .where(eq(receivables.customerId, customerId))
    .orderBy(desc(debtPayments.dibayarPada))
    .limit(50);

  const [ringkasan] = await db
    .select({
      totalBelanja: sql`COALESCE(SUM(CASE WHEN ${sales.status} = 'selesai' THEN ${sales.total} ELSE 0 END), 0)`.mapWith(String),
      jumlahTransaksi: sql`SUM(CASE WHEN ${sales.status} = 'selesai' THEN 1 ELSE 0 END)`.mapWith(Number),
    })
    .from(sales)
    .where(eq(sales.customerId, customerId));

  const [utang] = await db
    .select({ sisa: sql`COALESCE(SUM(${receivables.total} - ${receivables.dibayar}), 0)`.mapWith(String) })
    .from(receivables)
    .where(and(eq(receivables.customerId, customerId), sql`${receivables.status} <> 'lunas'`));

  return {
    transaksi,
    pembayaran,
    totalBelanjaSen: keSen(ringkasan?.totalBelanja ?? '0'),
    jumlahTransaksi: ringkasan?.jumlahTransaksi ?? 0,
    utangSen: keSen(utang?.sisa ?? '0'),
  };
}

/**
 * Ringkasan piutang untuk dashboard.
 */
export async function ringkasanPiutang() {
  const [hasil] = await getDb()
    .select({
      sisa: sql`COALESCE(SUM(${receivables.total} - ${receivables.dibayar}), 0)`.mapWith(String),
      jumlah: sql`SUM(CASE WHEN ${receivables.status} <> 'lunas' THEN 1 ELSE 0 END)`.mapWith(Number),
      terlambat: sql`SUM(CASE WHEN ${receivables.status} <> 'lunas' AND ${receivables.jatuhTempo} IS NOT NULL AND ${receivables.jatuhTempo} < ${HARI_INI} THEN 1 ELSE 0 END)`.mapWith(
        Number,
      ),
    })
    .from(receivables);

  return {
    sisaSen: keSen(hasil?.sisa ?? '0'),
    jumlah: hasil?.jumlah ?? 0,
    terlambat: hasil?.terlambat ?? 0,
  };
}

export { salePayments };
