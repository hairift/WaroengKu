import { z } from 'zod';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import {
  cashAccounts,
  cashMovements,
  cashSessions,
  expenseCategories,
  expenses,
  users,
} from '../db/schema.js';
import { AppError, NotFoundError, periksaSkema } from '../lib/errors.js';
import { dariSen, formatRupiah, keSen } from '../lib/money.js';
import { akhirHariJakarta, awalHariJakarta, hariIniJakarta } from '../lib/dates.js';
import { catatAktivitas } from './activity.service.js';

const angkaUang = z.preprocess((nilai) => {
  if (nilai === null || nilai === undefined || nilai === '') return '0';
  if (typeof nilai === 'number') return nilai.toFixed(2);
  return String(nilai).replace(/\s|Rp/gi, '').replace(/,/g, '.');
}, z.string().regex(/^-?\d{1,15}(\.\d{1,4})?$/, 'Format angka tidak valid').transform((v) => dariSen(keSen(v))));

export const skemaPengeluaran = z.object({
  categoryId: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().int().positive().nullable(),
  ),
  keterangan: z.string().trim().min(3, 'Keterangan minimal 3 karakter').max(200),
  jumlah: angkaUang.refine((v) => keSen(v) > 0, 'Jumlah harus lebih dari nol'),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid'),
  metode: z.enum(['tunai', 'transfer', 'qris']).default('tunai'),
  cashAccountId: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().int().positive().nullable(),
  ),
});

/**
 * Daftar akun kas beserta saldo berjalan.
 *
 * Saldo = saldo awal + total kas masuk - total kas keluar. Tidak ada kolom saldo
 * yang disimpan, sehingga tidak mungkin berbeda dari ledger.
 */
export async function daftarAkunKasDenganSaldo() {
  const db = getDb();
  const akun = await db.select().from(cashAccounts).orderBy(asc(cashAccounts.id));

  const saldo = await db
    .select({
      cashAccountId: cashMovements.cashAccountId,
      masuk: sql`COALESCE(SUM(CASE WHEN ${cashMovements.jenis} = 'masuk' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(
        String,
      ),
      keluar: sql`COALESCE(SUM(CASE WHEN ${cashMovements.jenis} = 'keluar' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(
        String,
      ),
    })
    .from(cashMovements)
    .groupBy(cashMovements.cashAccountId);

  const petaSaldo = new Map(saldo.map((s) => [s.cashAccountId, s]));

  return akun.map((a) => {
    const s = petaSaldo.get(a.id);
    const masukSen = keSen(s?.masuk ?? '0');
    const keluarSen = keSen(s?.keluar ?? '0');
    return {
      ...a,
      masukSen,
      keluarSen,
      saldoSen: keSen(a.saldoAwal) + masukSen - keluarSen,
    };
  });
}

/**
 * Total saldo kas seluruh akun.
 * @returns {Promise<number>} sen
 */
export async function totalSaldoKas() {
  const akun = await daftarAkunKasDenganSaldo();
  return akun.reduce((total, a) => total + a.saldoSen, 0);
}

async function pilihAkun(klien, metode, cashAccountId) {
  if (cashAccountId) {
    const [akun] = await klien.select({ id: cashAccounts.id }).from(cashAccounts).where(eq(cashAccounts.id, cashAccountId)).limit(1);
    if (!akun) throw new AppError('Akun kas tidak ditemukan.');
    return akun.id;
  }
  const daftar = await klien.select({ id: cashAccounts.id, jenis: cashAccounts.jenis }).from(cashAccounts).where(eq(cashAccounts.aktif, true));
  if (daftar.length === 0) throw new AppError('Belum ada akun kas aktif.');
  const jenisDicari = metode === 'tunai' ? 'tunai' : metode === 'qris' ? 'qris' : 'bank';
  return (daftar.find((a) => a.jenis === jenisDicari) ?? daftar[0]).id;
}

/**
 * Mencatat pengeluaran operasional (listrik, gaji, sewa, dan sebagainya).
 * Pengeluaran langsung mengurangi kas.
 *
 * @param {object} input
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function catatPengeluaran(input, pengguna, ip) {
  const data = periksaSkema(skemaPengeluaran, input);
  const db = getDb();

  return db.transaction(async (tx) => {
    const akunId = await pilihAkun(tx, data.metode, data.cashAccountId);
    const [hasil] = await tx.insert(expenses).values({
      categoryId: data.categoryId,
      keterangan: data.keterangan,
      jumlah: data.jumlah,
      tanggal: data.tanggal,
      metode: data.metode,
      cashAccountId: akunId,
      userId: pengguna.id,
    });

    await tx.insert(cashMovements).values({
      cashAccountId: akunId,
      jenis: 'keluar',
      sumber: 'pengeluaran',
      jumlah: data.jumlah,
      referensiTipe: 'expense',
      referensiId: hasil.insertId,
      keterangan: data.keterangan,
      userId: pengguna.id,
      terjadiPada: new Date(),
    });

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'pengeluaran.buat',
      entitas: 'expenses',
      entitasId: hasil.insertId,
      deskripsi: `Mencatat pengeluaran ${data.keterangan} sebesar ${formatRupiah(keSen(data.jumlah))}`,
      ip,
    });

    return hasil.insertId;
  });
}

/**
 * Daftar pengeluaran pada suatu periode.
 * @param {{dari?: string, sampai?: string, categoryId?: number}} filter
 */
export async function daftarPengeluaran(filter = {}) {
  const db = getDb();
  const syarat = [];
  if (filter.dari) syarat.push(gte(expenses.tanggal, filter.dari));
  if (filter.sampai) syarat.push(lte(expenses.tanggal, filter.sampai));
  if (filter.categoryId) syarat.push(eq(expenses.categoryId, filter.categoryId));
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: expenses.id,
      keterangan: expenses.keterangan,
      jumlah: expenses.jumlah,
      tanggal: expenses.tanggal,
      metode: expenses.metode,
      namaKategori: expenseCategories.nama,
      namaPengguna: users.nama,
      cashAccountId: expenses.cashAccountId,
    })
    .from(expenses)
    .leftJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
    .leftJoin(users, eq(expenses.userId, users.id))
    .where(where)
    .orderBy(desc(expenses.tanggal), desc(expenses.id))
    .limit(200);

  const [total] = await db
    .select({ nilai: sql`COALESCE(SUM(${expenses.jumlah}), 0)`.mapWith(String) })
    .from(expenses)
    .where(where);

  return { baris, totalSen: keSen(total?.nilai ?? '0') };
}

/**
 * Daftar kategori pengeluaran.
 */
export async function daftarKategoriPengeluaran() {
  return getDb()
    .select({ id: expenseCategories.id, nama: expenseCategories.nama })
    .from(expenseCategories)
    .where(eq(expenseCategories.aktif, true))
    .orderBy(asc(expenseCategories.nama));
}

/**
 * Menambah kategori pengeluaran baru.
 * @param {string} nama
 */
export async function buatKategoriPengeluaran(nama) {
  const bersih = String(nama ?? '').trim();
  if (bersih.length < 2) throw new AppError('Nama kategori minimal 2 karakter.');
  const [ada] = await getDb()
    .select({ id: expenseCategories.id })
    .from(expenseCategories)
    .where(eq(expenseCategories.nama, bersih))
    .limit(1);
  if (ada) return ada.id;
  const [hasil] = await getDb().insert(expenseCategories).values({ nama: bersih });
  return hasil.insertId;
}

/**
 * Mencatat uang masuk di luar penjualan (misalnya modal pemilik).
 *
 * @param {{jumlah: string, keterangan: string, sumber?: 'modal_pemilik'|'penyesuaian', cashAccountId?: number, pengguna: {id: number}, ip?: string}} data
 */
export async function catatKasMasuk(data) {
  const jumlahSen = keSen(data.jumlah);
  if (jumlahSen <= 0) throw new AppError('Jumlah harus lebih dari nol.');
  const db = getDb();

  return db.transaction(async (tx) => {
    const akunId = await pilihAkun(tx, 'tunai', data.cashAccountId);
    await tx.insert(cashMovements).values({
      cashAccountId: akunId,
      jenis: 'masuk',
      sumber: data.sumber ?? 'modal_pemilik',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'kas_manual',
      keterangan: data.keterangan?.slice(0, 255) ?? null,
      userId: data.pengguna.id,
    });
    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'kas.masuk',
      entitas: 'cash_movements',
      deskripsi: `Kas masuk ${formatRupiah(jumlahSen)}: ${data.keterangan ?? '-'}`,
      ip: data.ip,
    });
  });
}

/**
 * Mencatat uang keluar untuk keperluan pribadi pemilik (prive).
 * @param {{jumlah: string, keterangan: string, cashAccountId?: number, pengguna: {id: number}, ip?: string}} data
 */
export async function catatPrive(data) {
  const jumlahSen = keSen(data.jumlah);
  if (jumlahSen <= 0) throw new AppError('Jumlah harus lebih dari nol.');
  const db = getDb();

  return db.transaction(async (tx) => {
    const akunId = await pilihAkun(tx, 'tunai', data.cashAccountId);
    const saldoSekarang = await saldoAkun(tx, akunId);
    if (jumlahSen > saldoSekarang) {
      throw new AppError(
        `Saldo kas tidak cukup. Saldo saat ini ${formatRupiah(saldoSekarang)}.`,
        { status: 409 },
      );
    }
    await tx.insert(cashMovements).values({
      cashAccountId: akunId,
      jenis: 'keluar',
      sumber: 'prive',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'prive',
      keterangan: data.keterangan?.slice(0, 255) ?? 'Pengambilan uang pemilik',
      userId: data.pengguna.id,
    });
    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'kas.prive',
      entitas: 'cash_movements',
      deskripsi: `Prive ${formatRupiah(jumlahSen)}: ${data.keterangan ?? '-'}`,
      ip: data.ip,
    });
  });
}

/**
 * Saldo satu akun kas.
 * @param {any} klien
 * @param {number} akunId
 * @returns {Promise<number>} sen
 */
async function saldoAkun(klien, akunId) {
  const [akun] = await klien.select({ saldoAwal: cashAccounts.saldoAwal }).from(cashAccounts).where(eq(cashAccounts.id, akunId)).limit(1);
  if (!akun) throw new NotFoundError('Akun kas tidak ditemukan.');
  const [mutasi] = await klien
    .select({
      masuk: sql`COALESCE(SUM(CASE WHEN ${cashMovements.jenis} = 'masuk' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(String),
      keluar: sql`COALESCE(SUM(CASE WHEN ${cashMovements.jenis} = 'keluar' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(String),
    })
    .from(cashMovements)
    .where(eq(cashMovements.cashAccountId, akunId));
  return keSen(akun.saldoAwal) + keSen(mutasi?.masuk ?? '0') - keSen(mutasi?.keluar ?? '0');
}

/**
 * Transfer antar akun kas (misalnya setor tunai ke bank).
 * @param {{dariAkunId: number, keAkunId: number, jumlah: string, keterangan?: string, pengguna: {id: number}, ip?: string}} data
 */
export async function transferKas(data) {
  const jumlahSen = keSen(data.jumlah);
  if (jumlahSen <= 0) throw new AppError('Jumlah transfer harus lebih dari nol.');
  if (data.dariAkunId === data.keAkunId) throw new AppError('Akun asal dan tujuan tidak boleh sama.');
  const db = getDb();

  return db.transaction(async (tx) => {
    const saldo = await saldoAkun(tx, data.dariAkunId);
    if (jumlahSen > saldo) {
      throw new AppError(`Saldo akun asal tidak cukup. Saldo saat ini ${formatRupiah(saldo)}.`, { status: 409 });
    }

    const [keluar] = await tx.insert(cashMovements).values({
      cashAccountId: data.dariAkunId,
      jenis: 'keluar',
      sumber: 'transfer',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'transfer',
      keterangan: data.keterangan?.slice(0, 255) ?? 'Transfer antar akun',
      userId: data.pengguna.id,
    });

    await tx.insert(cashMovements).values({
      cashAccountId: data.keAkunId,
      jenis: 'masuk',
      sumber: 'transfer',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'transfer',
      referensiId: keluar.insertId,
      keterangan: data.keterangan?.slice(0, 255) ?? 'Transfer antar akun',
      userId: data.pengguna.id,
    });

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'kas.transfer',
      entitas: 'cash_movements',
      deskripsi: `Transfer kas ${formatRupiah(jumlahSen)}`,
      ip: data.ip,
    });
  });
}

/**
 * Riwayat mutasi kas.
 * @param {{dari?: Date, sampai?: Date, cashAccountId?: number, halaman?: number, perHalaman?: number}} filter
 */
export async function daftarMutasiKas(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(200, Math.max(10, filter.perHalaman ?? 30));

  const syarat = [];
  if (filter.dari) syarat.push(gte(cashMovements.terjadiPada, filter.dari));
  if (filter.sampai) syarat.push(lte(cashMovements.terjadiPada, filter.sampai));
  if (filter.cashAccountId) syarat.push(eq(cashMovements.cashAccountId, filter.cashAccountId));
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: cashMovements.id,
      jenis: cashMovements.jenis,
      sumber: cashMovements.sumber,
      jumlah: cashMovements.jumlah,
      keterangan: cashMovements.keterangan,
      terjadiPada: cashMovements.terjadiPada,
      namaAkun: cashAccounts.nama,
      namaPengguna: users.nama,
    })
    .from(cashMovements)
    .leftJoin(cashAccounts, eq(cashMovements.cashAccountId, cashAccounts.id))
    .leftJoin(users, eq(cashMovements.userId, users.id))
    .where(where)
    .orderBy(desc(cashMovements.terjadiPada), desc(cashMovements.id))
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({ total: sql`COUNT(*)`.mapWith(Number) })
    .from(cashMovements)
    .where(where);

  return { baris, total: hitung?.total ?? 0, halaman, perHalaman };
}

/**
 * Ringkasan uang masuk dan keluar pada suatu periode, dikelompokkan per sumber.
 * @param {{dari: string, sampai: string}} periode tanggal YYYY-MM-DD
 */
export async function arusKas(periode) {
  const db = getDb();
  const dari = awalHariJakarta(periode.dari);
  const sampai = akhirHariJakarta(periode.sampai);

  const baris = await db
    .select({
      sumber: cashMovements.sumber,
      jenis: cashMovements.jenis,
      total: sql`COALESCE(SUM(${cashMovements.jumlah}), 0)`.mapWith(String),
    })
    .from(cashMovements)
    .where(and(gte(cashMovements.terjadiPada, dari), lte(cashMovements.terjadiPada, sampai)))
    .groupBy(cashMovements.sumber, cashMovements.jenis);

  const masuk = baris.filter((b) => b.jenis === 'masuk');
  const keluar = baris.filter((b) => b.jenis === 'keluar');
  const totalMasukSen = masuk.reduce((t, b) => t + keSen(b.total), 0);
  const totalKeluarSen = keluar.reduce((t, b) => t + keSen(b.total), 0);

  return {
    masuk: masuk.map((b) => ({ sumber: b.sumber, totalSen: keSen(b.total) })),
    keluar: keluar.map((b) => ({ sumber: b.sumber, totalSen: keSen(b.total) })),
    totalMasukSen,
    totalKeluarSen,
    selisihSen: totalMasukSen - totalKeluarSen,
  };
}

/* ------------------------------------------------------------------ */
/* Sesi kas (buka/tutup kasir)                                         */
/* ------------------------------------------------------------------ */

/**
 * Sesi kas yang masih terbuka untuk pengguna ini.
 * @param {number} userId
 */
export async function sesiKasAktif(userId) {
  const [sesi] = await getDb()
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.userId, userId), eq(cashSessions.status, 'terbuka')))
    .orderBy(desc(cashSessions.dibukaPada))
    .limit(1);
  return sesi ?? null;
}

/**
 * Membuka sesi kas dengan modal awal.
 * @param {{modalAwal: string, cashAccountId?: number, pengguna: {id: number}}} data
 */
export async function bukaSesiKas(data) {
  const modalSen = keSen(data.modalAwal);
  if (modalSen < 0) throw new AppError('Modal awal tidak boleh negatif.');
  const aktif = await sesiKasAktif(data.pengguna.id);
  if (aktif) throw new AppError('Masih ada sesi kas yang terbuka. Tutup dulu sesi sebelumnya.');

  const db = getDb();
  return db.transaction(async (tx) => {
    const akunId = await pilihAkun(tx, 'tunai', data.cashAccountId);
    const [hasil] = await tx.insert(cashSessions).values({
      userId: data.pengguna.id,
      cashAccountId: akunId,
      modalAwal: dariSen(modalSen),
      status: 'terbuka',
    });
    return hasil.insertId;
  });
}

/**
 * Menutup sesi kas dan menghitung selisih uang fisik.
 * @param {{kasFisik: string, catatan?: string, pengguna: {id: number}, ip?: string}} data
 */
export async function tutupSesiKas(data) {
  const aktif = await sesiKasAktif(data.pengguna.id);
  if (!aktif) throw new AppError('Tidak ada sesi kas yang terbuka.');

  const db = getDb();
  return db.transaction(async (tx) => {
    // Kas sistem = modal awal + penjualan tunai + pembayaran piutang tunai - prive - pengeluaran tunai
    const [masuk] = await tx
      .select({
        penjualan: sql`COALESCE(SUM(CASE WHEN ${cashMovements.sumber} = 'penjualan' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(String),
        piutang: sql`COALESCE(SUM(CASE WHEN ${cashMovements.sumber} = 'pembayaran_piutang' THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(String),
      })
      .from(cashMovements)
      .where(
        and(
          eq(cashMovements.cashAccountId, aktif.cashAccountId ?? 0),
          eq(cashMovements.jenis, 'masuk'),
          gte(cashMovements.terjadiPada, aktif.dibukaPada),
        ),
      );

    const [keluar] = await tx
      .select({
        pengeluaran: sql`COALESCE(SUM(CASE WHEN ${cashMovements.sumber} IN ('pengeluaran','prive','pembelian','pembayaran_utang') THEN ${cashMovements.jumlah} ELSE 0 END), 0)`.mapWith(
          String,
        ),
      })
      .from(cashMovements)
      .where(
        and(
          eq(cashMovements.cashAccountId, aktif.cashAccountId ?? 0),
          eq(cashMovements.jenis, 'keluar'),
          gte(cashMovements.terjadiPada, aktif.dibukaPada),
        ),
      );

    const kasSistemSen =
      keSen(aktif.modalAwal) +
      keSen(masuk?.penjualan ?? '0') +
      keSen(masuk?.piutang ?? '0') -
      keSen(keluar?.pengeluaran ?? '0');
    const kasFisikSen = keSen(data.kasFisik);
    const selisihSen = kasFisikSen - kasSistemSen;

    await tx
      .update(cashSessions)
      .set({
        ditutupPada: new Date(),
        kasSistem: dariSen(kasSistemSen),
        kasFisik: dariSen(kasFisikSen),
        selisih: dariSen(selisihSen),
        status: 'ditutup',
        catatan: data.catatan?.slice(0, 255) ?? null,
      })
      .where(eq(cashSessions.id, aktif.id));

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'kas.tutup',
      entitas: 'cash_sessions',
      entitasId: aktif.id,
      deskripsi: `Menutup sesi kas. Sistem ${formatRupiah(kasSistemSen)}, fisik ${formatRupiah(kasFisikSen)}, selisih ${formatRupiah(selisihSen)}`,
      ip: data.ip,
    });

    return { kasSistemSen, kasFisikSen, selisihSen };
  });
}

/**
 * Riwayat sesi kas.
 * @param {number} batas
 */
export async function riwayatSesiKas(batas = 10) {
  return getDb()
    .select({
      id: cashSessions.id,
      dibukaPada: cashSessions.dibukaPada,
      ditutupPada: cashSessions.ditutupPada,
      modalAwal: cashSessions.modalAwal,
      kasSistem: cashSessions.kasSistem,
      kasFisik: cashSessions.kasFisik,
      selisih: cashSessions.selisih,
      status: cashSessions.status,
      catatan: cashSessions.catatan,
      namaPengguna: users.nama,
    })
    .from(cashSessions)
    .leftJoin(users, eq(cashSessions.userId, users.id))
    .orderBy(desc(cashSessions.dibukaPada))
    .limit(batas);
}

/**
 * Total pengeluaran pada satu hari.
 * @param {string} tanggal
 */
export async function totalPengeluaranHari(tanggal = hariIniJakarta()) {
  const [hasil] = await getDb()
    .select({ nilai: sql`COALESCE(SUM(${expenses.jumlah}), 0)`.mapWith(String) })
    .from(expenses)
    .where(eq(expenses.tanggal, tanggal));
  return keSen(hasil?.nilai ?? '0');
}

/**
 * Total pengeluaran pada rentang tanggal.
 * @param {{dari: string, sampai: string}} periode
 * @returns {Promise<number>} sen
 */
export async function totalPengeluaranPeriode(periode) {
  const [hasil] = await getDb()
    .select({ nilai: sql`COALESCE(SUM(${expenses.jumlah}), 0)`.mapWith(String) })
    .from(expenses)
    .where(and(gte(expenses.tanggal, periode.dari), lte(expenses.tanggal, periode.sampai)));
  return keSen(hasil?.nilai ?? '0');
}
