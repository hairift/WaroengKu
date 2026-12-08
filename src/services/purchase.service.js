import { z } from 'zod';
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import {
  cashAccounts,
  cashMovements,
  debtPayments,
  payables,
  priceHistories,
  productUnits,
  products,
  purchaseItems,
  purchases,
  suppliers,
  units,
  users,
} from '../db/schema.js';
import { AppError, NotFoundError } from '../lib/errors.js';
import { dariSen, formatRupiah, keMili, keSen, kaliUang } from '../lib/money.js';
import { akhirHariJakarta, awalHariJakarta, hariIniJakarta, keTanggalJakarta } from '../lib/dates.js';
import { catatAktivitas } from './activity.service.js';
import { catatMutasi } from './inventory.service.js';

/** Tanggal hari ini menurut zona Asia/Jakarta, dihitung di dalam SQL. */
const HARI_INI = sql.raw("DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'))");

const angkaUang = z.preprocess((nilai) => {
  if (nilai === null || nilai === undefined || nilai === '') return '0';
  if (typeof nilai === 'number') return nilai.toFixed(2);
  return String(nilai).replace(/\s|Rp/gi, '').replace(/,/g, '.');
}, z.string().regex(/^-?\d{1,15}(\.\d{1,4})?$/, 'Format angka tidak valid').transform((v) => dariSen(keSen(v))));

const angkaQty = z.preprocess((nilai) => {
  if (nilai === null || nilai === undefined || nilai === '') return '0';
  if (typeof nilai === 'number') return nilai.toFixed(3);
  return String(nilai).replace(/\s/g, '').replace(/,/g, '.');
}, z.string().regex(/^-?\d{1,12}(\.\d{1,4})?$/, 'Format jumlah tidak valid').transform((v) => {
  const [bulat, pecahan = ''] = v.split('.');
  return `${bulat}.${pecahan.padEnd(3, '0').slice(0, 3)}`;
}));

const idOpsional = z.preprocess(
  (nilai) => (nilai === '' || nilai === null || nilai === undefined || nilai === '0' ? null : nilai),
  z.coerce.number().int().positive().nullable(),
);

export const skemaPembelian = z.object({
  supplierId: z.coerce.number().int().positive({ message: 'Pilih supplier' }),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        productUnitId: idOpsional,
        qty: angkaQty.refine((v) => keMili(v) > 0, 'Jumlah harus lebih dari 0'),
        hargaSatuan: angkaUang,
      }),
    )
    .min(1, 'Tambahkan minimal satu barang'),
  diskon: angkaUang.optional().default('0.00'),
  biayaTambahan: angkaUang.optional().default('0.00'),
  metodePembayaran: z.enum(['tunai', 'transfer', 'kredit']).default('tunai'),
  dibayar: angkaUang.optional().default('0.00'),
  jatuhTempo: z.string().trim().max(10).optional().default(''),
  catatan: z.string().trim().max(255).optional().default(''),
});

/**
 * Menentukan akun kas untuk pembayaran ke supplier.
 * @param {any} klien
 * @param {string} metode
 */
async function akunKasUntuk(klien, metode) {
  const daftar = await klien
    .select({ id: cashAccounts.id, jenis: cashAccounts.jenis })
    .from(cashAccounts)
    .where(eq(cashAccounts.aktif, true));
  if (daftar.length === 0) throw new AppError('Belum ada akun kas aktif.');
  const jenisDicari = metode === 'tunai' ? 'tunai' : 'bank';
  return (daftar.find((a) => a.jenis === jenisDicari) ?? daftar[0]).id;
}

/**
 * Mencatat pembelian barang dari supplier.
 *
 * Aturan bisnis:
 * - Stok hanya bertambah untuk barang yang benar-benar diterima (semua item di form).
 * - Pembelian kredit TIDAK dicatat sebagai kas keluar; hanya menambah utang.
 * - Harga beli produk diperbarui memakai rata-rata bergerak (moving average)
 *   agar nilai persediaan dan HPP penjualan berikutnya wajar.
 *
 * @param {object} input
 * @param {{id: number}} pengguna
 * @param {{ip?: string}} meta
 */
export async function buatPembelian(input, pengguna, meta = {}) {
  const data = skemaPembelian.parse(input);
  const db = getDb();

  return db.transaction(async (tx) => {
    const [supplier] = await tx
      .select({ id: suppliers.id, nama: suppliers.nama })
      .from(suppliers)
      .where(and(eq(suppliers.id, data.supplierId), isNull(suppliers.dihapusPada)))
      .limit(1);
    if (!supplier) throw new AppError('Supplier tidak ditemukan.');

    const idProduk = [...new Set(data.items.map((i) => i.productId))];
    const dataProduk = await tx
      .select({
        id: products.id,
        nama: products.nama,
        stok: products.stok,
        hargaBeli: products.hargaBeli,
        hargaJual: products.hargaJual,
        lacakStok: products.lacakStok,
        satuanKode: units.kode,
      })
      .from(products)
      .leftJoin(units, eq(products.satuanDasarId, units.id))
      .where(inArray(products.id, idProduk));
    const petaProduk = new Map(dataProduk.map((p) => [p.id, p]));

    const idSatuan = data.items.map((i) => i.productUnitId).filter(Boolean);
    const dataSatuan = idSatuan.length
      ? await tx
          .select({
            id: productUnits.id,
            productId: productUnits.productId,
            faktor: productUnits.faktorKonversi,
            kode: units.kode,
          })
          .from(productUnits)
          .innerJoin(units, eq(productUnits.unitId, units.id))
          .where(inArray(productUnits.id, idSatuan))
      : [];
    const petaSatuan = new Map(dataSatuan.map((s) => [s.id, s]));

    let subtotalSen = 0;
    const baris = [];

    for (const item of data.items) {
      const produk = petaProduk.get(item.productId);
      if (!produk) throw new AppError('Ada barang yang tidak ditemukan pada daftar pembelian.');

      const satuan = item.productUnitId ? petaSatuan.get(item.productUnitId) : null;
      if (item.productUnitId && (!satuan || satuan.productId !== produk.id)) {
        throw new AppError(`Satuan untuk "${produk.nama}" tidak valid.`);
      }

      const faktorMili = satuan ? keMili(satuan.faktor) : 1000;
      const qtyDasarMili = Math.round((keMili(item.qty) * faktorMili) / 1000);
      const totalBarisSen = kaliUang(item.qty, item.hargaSatuan);
      subtotalSen += totalBarisSen;

      baris.push({
        productId: produk.id,
        namaProduk: produk.nama,
        qty: item.qty,
        qtyDasar: `${Math.floor(qtyDasarMili / 1000)}.${String(Math.abs(qtyDasarMili % 1000)).padStart(3, '0')}`,
        qtyDasarMili,
        satuan: satuan ? satuan.kode : (produk.satuanKode ?? 'pcs'),
        hargaSatuan: item.hargaSatuan,
        totalBaris: dariSen(totalBarisSen),
        stokLama: produk.stok,
        hargaBeliLama: produk.hargaBeli,
        lacakStok: produk.lacakStok,
      });
    }

    const diskonSen = keSen(data.diskon);
    const biayaSen = keSen(data.biayaTambahan);
    if (diskonSen > subtotalSen) throw new AppError('Diskon pembelian melebihi subtotal.');
    const totalSen = subtotalSen - diskonSen + biayaSen;
    if (totalSen <= 0) throw new AppError('Total pembelian harus lebih dari nol.');

    let dibayarSen = keSen(data.dibayar);
    if (data.metodePembayaran !== 'kredit' && dibayarSen === 0) dibayarSen = totalSen;
    if (dibayarSen > totalSen) {
      throw new AppError('Jumlah dibayar melebihi total pembelian.');
    }
    const sisaSen = totalSen - dibayarSen;

    const tanggal = meta.tanggal instanceof Date ? meta.tanggal : new Date();
    const awalan = `PO-${keTanggalJakarta(tanggal).replace(/-/g, '')}-`;
    const [terakhir] = await tx
      .select({ nomor: purchases.nomorPembelian })
      .from(purchases)
      .where(sql`${purchases.nomorPembelian} LIKE ${`${awalan}%`}`)
      .orderBy(desc(purchases.nomorPembelian))
      .limit(1);
    const nomorPembelian = `${awalan}${String(terakhir ? Number(terakhir.nomor.slice(awalan.length)) + 1 : 1).padStart(4, '0')}`;

    const [hasil] = await tx.insert(purchases).values({
      nomorPembelian,
      supplierId: supplier.id,
      userId: pengguna.id,
      tanggal,
      subtotal: dariSen(subtotalSen),
      diskon: dariSen(diskonSen),
      biayaTambahan: dariSen(biayaSen),
      total: dariSen(totalSen),
      dibayar: dariSen(dibayarSen),
      sisaTagihan: dariSen(sisaSen),
      statusPembayaran: sisaSen === 0 ? 'lunas' : dibayarSen > 0 ? 'sebagian' : 'belum_bayar',
      metodePembayaran: data.metodePembayaran,
      catatan: data.catatan || null,
    });

    const purchaseId = hasil.insertId;

    await tx.insert(purchaseItems).values(
      baris.map((b) => ({
        purchaseId,
        productId: b.productId,
        namaProduk: b.namaProduk,
        qty: b.qty,
        qtyDasar: b.qtyDasar,
        satuan: b.satuan,
        hargaSatuan: b.hargaSatuan,
        totalBaris: b.totalBaris,
      })),
    );

    // Stok masuk + pembaruan harga beli rata-rata bergerak
    for (const b of baris) {
      if (b.lacakStok) {
        await catatMutasi(tx, {
          productId: b.productId,
          jenis: 'pembelian',
          perubahan: b.qtyDasar,
          hargaSatuan: b.hargaSatuan,
          referensiTipe: 'purchase',
          referensiId: purchaseId,
          catatan: `Pembelian ${nomorPembelian}`,
          userId: pengguna.id,
          izinkanMinus: true,
        });
      }

      const stokLamaMili = keMili(b.stokLama);
      const qtyMasukMili = b.qtyDasarMili;
      const totalNilaiLama = Math.round((stokLamaMili * keSen(b.hargaBeliLama)) / 1000);
      const totalNilaiBaru = totalNilaiLama + kaliUang(b.qty, b.hargaSatuan);
      const stokBaruMili = Math.max(0, stokLamaMili) + qtyMasukMili;
      const hargaRataRata = stokBaruMili > 0 ? Math.round((totalNilaiBaru * 1000) / stokBaruMili) : keSen(b.hargaSatuan);

      if (hargaRataRata !== keSen(b.hargaBeliLama)) {
        await tx
          .update(products)
          .set({ hargaBeli: dariSen(hargaRataRata) })
          .where(eq(products.id, b.productId));
        await tx.insert(priceHistories).values({
          productId: b.productId,
          hargaBeliLama: b.hargaBeliLama,
          hargaBeliBaru: dariSen(hargaRataRata),
          hargaJualLama: '0.00',
          hargaJualBaru: '0.00',
          userId: pengguna.id,
        });
      }
    }

    // Kas keluar hanya sebesar yang benar-benar dibayar
    if (dibayarSen > 0) {
      const akunId = await akunKasUntuk(tx, data.metodePembayaran === 'kredit' ? 'tunai' : data.metodePembayaran);
      await tx.insert(cashMovements).values({
        cashAccountId: akunId,
        jenis: 'keluar',
        sumber: 'pembelian',
        jumlah: dariSen(dibayarSen),
        referensiTipe: 'purchase',
        referensiId: purchaseId,
        keterangan: `Pembelian ${nomorPembelian} dari ${supplier.nama}`,
        userId: pengguna.id,
        terjadiPada: tanggal,
      });
    }

    if (sisaSen > 0) {
      await tx.insert(payables).values({
        supplierId: supplier.id,
        purchaseId,
        total: dariSen(sisaSen),
        dibayar: '0.00',
        jatuhTempo: data.jatuhTempo || null,
        status: 'belum_bayar',
      });
    }

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'pembelian.buat',
      entitas: 'purchases',
      entitasId: purchaseId,
      deskripsi: `Pembelian ${nomorPembelian} dari ${supplier.nama} sebesar ${formatRupiah(totalSen)}`,
      ip: meta.ip,
    });

    return { id: purchaseId, nomorPembelian, totalSen, sisaSen };
  });
}

/**
 * Membayar utang supplier, baik sebagian maupun lunas.
 *
 * @param {number} payableId
 * @param {{jumlah: string, metode: 'tunai'|'transfer'|'qris', catatan?: string, pengguna: {id: number}, ip?: string}} data
 */
export async function bayarUtang(payableId, data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [utang] = await tx.select().from(payables).where(eq(payables.id, payableId)).for('update').limit(1);
    if (!utang) throw new NotFoundError('Utang tidak ditemukan.');
    if (utang.status === 'lunas') throw new AppError('Utang ini sudah lunas.');

    const sisaSen = keSen(utang.total) - keSen(utang.dibayar);
    const jumlahSen = keSen(data.jumlah);
    if (jumlahSen <= 0) throw new AppError('Jumlah pembayaran harus lebih dari nol.');
    if (jumlahSen > sisaSen) {
      throw new AppError(
        `Jumlah pembayaran melebihi sisa utang (${formatRupiah(sisaSen)}).`,
        { fieldErrors: { jumlah: 'Melebihi sisa utang' } },
      );
    }

    const akunId = await akunKasUntuk(tx, data.metode);
    await tx.insert(debtPayments).values({
      payableId,
      jumlah: dariSen(jumlahSen),
      metode: data.metode,
      cashAccountId: akunId,
      userId: data.pengguna.id,
      catatan: data.catatan?.slice(0, 255) ?? null,
    });

    const dibayarBaruSen = keSen(utang.dibayar) + jumlahSen;
    const status = dibayarBaruSen >= keSen(utang.total) ? 'lunas' : 'sebagian';
    await tx.update(payables).set({ dibayar: dariSen(dibayarBaruSen), status }).where(eq(payables.id, payableId));

    await tx
      .update(purchases)
      .set({ dibayar: dariSen(dibayarBaruSen), sisaTagihan: dariSen(Math.max(0, keSen(utang.total) - dibayarBaruSen)), statusPembayaran: status })
      .where(eq(purchases.id, utang.purchaseId));

    await tx.insert(cashMovements).values({
      cashAccountId: akunId,
      jenis: 'keluar',
      sumber: 'pembayaran_utang',
      jumlah: dariSen(jumlahSen),
      referensiTipe: 'payable',
      referensiId: payableId,
      keterangan: 'Pembayaran utang supplier',
      userId: data.pengguna.id,
    });

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'utang.bayar',
      entitas: 'payables',
      entitasId: payableId,
      deskripsi: `Membayar utang supplier ${formatRupiah(jumlahSen)}`,
      ip: data.ip,
    });

    return { sisaSen: keSen(utang.total) - dibayarBaruSen, status };
  });
}

/**
 * Daftar utang supplier dengan status dan umur utang.
 * @param {{status?: string, supplierId?: number}} filter
 */
export async function daftarUtang(filter = {}) {
  const db = getDb();
  const syarat = [];
  if (filter.status === 'belum_lunas') syarat.push(sql`${payables.status} <> 'lunas'`);
  else if (filter.status && filter.status !== 'semua') syarat.push(eq(payables.status, filter.status));
  if (filter.supplierId) syarat.push(eq(payables.supplierId, filter.supplierId));

  const baris = await db
    .select({
      id: payables.id,
      total: payables.total,
      dibayar: payables.dibayar,
      sisa: sql`${payables.total} - ${payables.dibayar}`.mapWith(String),
      jatuhTempo: payables.jatuhTempo,
      status: payables.status,
      dibuatPada: payables.dibuatPada,
      supplierId: payables.supplierId,
      namaSupplier: suppliers.nama,
      teleponSupplier: suppliers.telepon,
      nomorPembelian: purchases.nomorPembelian,
      purchaseId: payables.purchaseId,
    })
    .from(payables)
    .leftJoin(suppliers, eq(payables.supplierId, suppliers.id))
    .leftJoin(purchases, eq(payables.purchaseId, purchases.id))
    .where(syarat.length ? and(...syarat) : undefined)
    .orderBy(asc(payables.status), asc(payables.jatuhTempo), desc(payables.dibuatPada));

  const [ringkasan] = await db
    .select({
      totalSisa: sql`COALESCE(SUM(${payables.total} - ${payables.dibayar}), 0)`.mapWith(String),
      jumlahBelumLunas: sql`SUM(CASE WHEN ${payables.status} <> 'lunas' THEN 1 ELSE 0 END)`.mapWith(Number),
      jumlahTerlambat: sql`SUM(CASE WHEN ${payables.status} <> 'lunas' AND ${payables.jatuhTempo} IS NOT NULL AND ${payables.jatuhTempo} < ${HARI_INI} THEN 1 ELSE 0 END)`.mapWith(
        Number,
      ),
    })
    .from(payables);

  return {
    baris,
    totalSisaSen: keSen(ringkasan?.totalSisa ?? '0'),
    jumlahBelumLunas: ringkasan?.jumlahBelumLunas ?? 0,
    jumlahTerlambat: ringkasan?.jumlahTerlambat ?? 0,
  };
}

/**
 * Riwayat pembelian.
 * @param {{dari?: Date, sampai?: Date, supplierId?: number, halaman?: number, perHalaman?: number}} filter
 */
export async function daftarPembelian(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(100, Math.max(10, filter.perHalaman ?? 20));

  const syarat = [];
  if (filter.dari) syarat.push(gte(purchases.tanggal, filter.dari));
  if (filter.sampai) syarat.push(lte(purchases.tanggal, filter.sampai));
  if (filter.supplierId) syarat.push(eq(purchases.supplierId, filter.supplierId));
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: purchases.id,
      nomorPembelian: purchases.nomorPembelian,
      tanggal: purchases.tanggal,
      total: purchases.total,
      dibayar: purchases.dibayar,
      sisaTagihan: purchases.sisaTagihan,
      statusPembayaran: purchases.statusPembayaran,
      metodePembayaran: purchases.metodePembayaran,
      namaSupplier: suppliers.nama,
      namaPengguna: users.nama,
    })
    .from(purchases)
    .leftJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .leftJoin(users, eq(purchases.userId, users.id))
    .where(where)
    .orderBy(desc(purchases.tanggal), desc(purchases.id))
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({
      total: sql`COUNT(*)`.mapWith(Number),
      nilai: sql`COALESCE(SUM(${purchases.total}), 0)`.mapWith(String),
    })
    .from(purchases)
    .where(where);

  return { baris, total: hitung?.total ?? 0, nilaiSen: keSen(hitung?.nilai ?? '0'), halaman, perHalaman };
}

/**
 * Detail satu pembelian.
 * @param {number} id
 */
export async function ambilPembelian(id) {
  const db = getDb();
  const [pembelian] = await db
    .select({
      id: purchases.id,
      nomorPembelian: purchases.nomorPembelian,
      tanggal: purchases.tanggal,
      subtotal: purchases.subtotal,
      diskon: purchases.diskon,
      biayaTambahan: purchases.biayaTambahan,
      total: purchases.total,
      dibayar: purchases.dibayar,
      sisaTagihan: purchases.sisaTagihan,
      statusPembayaran: purchases.statusPembayaran,
      metodePembayaran: purchases.metodePembayaran,
      catatan: purchases.catatan,
      namaSupplier: suppliers.nama,
      supplierId: purchases.supplierId,
      namaPengguna: users.nama,
    })
    .from(purchases)
    .leftJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .leftJoin(users, eq(purchases.userId, users.id))
    .where(eq(purchases.id, id))
    .limit(1);

  if (!pembelian) throw new NotFoundError('Pembelian tidak ditemukan.');

  const item = await db.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, id));
  const [utang] = await db.select().from(payables).where(eq(payables.purchaseId, id)).limit(1);
  const pembayaran = utang
    ? await db.select().from(debtPayments).where(eq(debtPayments.payableId, utang.id)).orderBy(desc(debtPayments.dibayarPada))
    : [];

  return { ...pembelian, item, utang: utang ?? null, pembayaran };
}

/**
 * Ringkasan pembelian dan utang untuk dashboard.
 * @param {string} tanggal format YYYY-MM-DD
 */
export async function ringkasanPembelianHari(tanggal = hariIniJakarta()) {
  const [hasil] = await getDb()
    .select({
      nilai: sql`COALESCE(SUM(${purchases.total}), 0)`.mapWith(String),
      jumlah: sql`COUNT(*)`.mapWith(Number),
    })
    .from(purchases)
    .where(
      and(
        gte(purchases.tanggal, awalHariJakarta(tanggal)),
        lte(purchases.tanggal, akhirHariJakarta(tanggal)),
        eq(purchases.status, 'diterima'),
      ),
    );

  return { nilaiSen: keSen(hasil?.nilai ?? '0'), jumlah: hasil?.jumlah ?? 0 };
}
