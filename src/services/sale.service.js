import { z } from 'zod';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import {
  cashAccounts,
  cashMovements,
  customers,
  debtPayments,
  productUnits,
  products,
  receivables,
  returnItems,
  returns,
  saleItems,
  salePayments,
  sales,
  units,
  users,
} from '../db/schema.js';
import { AppError, NotFoundError } from '../lib/errors.js';
import { dariSen, formatRupiah, keMili, keSen, kaliUang } from '../lib/money.js';
import { awalHariJakarta, akhirHariJakarta, hariIniJakarta, keTanggalJakarta } from '../lib/dates.js';
import { catatAktivitas } from './activity.service.js';
import { catatMutasi } from './inventory.service.js';
import { ambilToko } from './settings.service.js';

/* ------------------------------------------------------------------ */
/* Skema validasi                                                      */
/* ------------------------------------------------------------------ */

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

export const skemaItemPenjualan = z.object({
  productId: z.coerce.number().int().positive(),
  productUnitId: idOpsional,
  qty: angkaQty.refine((v) => keMili(v) > 0, 'Jumlah harus lebih dari 0'),
  diskon: angkaUang.optional().default('0.00'),
});

export const skemaPenjualan = z.object({
  items: z.array(skemaItemPenjualan).min(1, 'Keranjang masih kosong'),
  diskonTransaksi: angkaUang.optional().default('0.00'),
  pembayaran: z
    .array(
      z.object({
        metode: z.enum(['tunai', 'transfer', 'qris']),
        jumlah: angkaUang,
        cashAccountId: idOpsional,
      }),
    )
    .optional()
    .default([]),
  customerId: idOpsional,
  catatan: z.string().trim().max(255).optional().default(''),
  idempotencyKey: z.string().trim().max(80).optional().default(''),
  jatuhTempo: z.string().trim().max(10).optional().default(''),
});

/* ------------------------------------------------------------------ */
/* Utilitas internal                                                   */
/* ------------------------------------------------------------------ */

/**
 * Membuat nomor nota berurutan per hari, contoh INV-20261208-0001.
 * @param {any} klien
 * @param {Date} tanggal
 * @returns {Promise<string>}
 */
async function nomorNotaBerikutnya(klien, tanggal) {
  const tanggalJakarta = keTanggalJakarta(tanggal).replace(/-/g, '');
  const awalan = `INV-${tanggalJakarta}-`;
  const [terakhir] = await klien
    .select({ nomor: sales.nomorNota })
    .from(sales)
    .where(sql`${sales.nomorNota} LIKE ${`${awalan}%`}`)
    .orderBy(desc(sales.nomorNota))
    .limit(1);

  const urutan = terakhir ? Number(terakhir.nomor.slice(awalan.length)) + 1 : 1;
  return `${awalan}${String(urutan).padStart(4, '0')}`;
}

/**
 * Menentukan akun kas untuk metode pembayaran tertentu.
 * @param {any} klien
 * @param {string} metode
 * @returns {Promise<number>}
 */
async function akunKasUntuk(klien, metode) {
  const daftar = await klien
    .select({ id: cashAccounts.id, jenis: cashAccounts.jenis })
    .from(cashAccounts)
    .where(eq(cashAccounts.aktif, true));
  if (daftar.length === 0) throw new AppError('Belum ada akun kas aktif.');
  const jenisDicari = metode === 'tunai' ? 'tunai' : metode === 'qris' ? 'qris' : 'bank';
  return (daftar.find((a) => a.jenis === jenisDicari) ?? daftar[0]).id;
}

/**
 * Menghitung ulang isi keranjang di server.
 *
 * Harga, konversi satuan, dan HPP selalu diambil dari database. Nilai yang
 * dikirim klien hanya dipakai untuk jumlah dan diskon, bukan untuk harga.
 *
 * @param {any} klien
 * @param {Array<{productId: number, productUnitId: number|null, qty: string, diskon: string}>} items
 * @returns {Promise<{baris: Array<object>, subtotalSen: number, totalHppSen: number, diskonBarisSen: number}>}
 */
async function hitungKeranjang(klien, items) {
  const idProduk = [...new Set(items.map((i) => i.productId))];
  const dataProduk = await klien
    .select({
      id: products.id,
      nama: products.nama,
      sku: products.sku,
      hargaJual: products.hargaJual,
      hargaBeli: products.hargaBeli,
      stok: products.stok,
      lacakStok: products.lacakStok,
      aktif: products.aktif,
      satuanKode: units.kode,
    })
    .from(products)
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(inArray(products.id, idProduk));

  const petaProduk = new Map(dataProduk.map((p) => [p.id, p]));
  const idSatuan = items.map((i) => i.productUnitId).filter(Boolean);
  const dataSatuan = idSatuan.length
    ? await klien
        .select({
          id: productUnits.id,
          productId: productUnits.productId,
          faktor: productUnits.faktorKonversi,
          hargaJual: productUnits.hargaJual,
          kode: units.kode,
        })
        .from(productUnits)
        .innerJoin(units, eq(productUnits.unitId, units.id))
        .where(inArray(productUnits.id, idSatuan))
    : [];
  const petaSatuan = new Map(dataSatuan.map((s) => [s.id, s]));

  let subtotalSen = 0;
  let totalHppSen = 0;
  let diskonBarisSen = 0;
  const baris = [];

  for (const item of items) {
    const produk = petaProduk.get(item.productId);
    if (!produk) throw new AppError('Ada produk pada keranjang yang tidak ditemukan.', { status: 404 });
    if (!produk.aktif) throw new AppError(`Produk "${produk.nama}" sudah tidak dijual.`);

    const satuan = item.productUnitId ? petaSatuan.get(item.productUnitId) : null;
    if (item.productUnitId && (!satuan || satuan.productId !== produk.id)) {
      throw new AppError(`Satuan untuk produk "${produk.nama}" tidak valid.`);
    }

    const faktor = satuan ? satuan.faktor : '1.000';
    const hargaSatuan = satuan ? satuan.hargaJual : produk.hargaJual;
    const qtyDasarMili = Math.round((keMili(item.qty) * keMili(faktor)) / 1000);
    const qtyDasar = `${Math.floor(qtyDasarMili / 1000)}.${String(Math.abs(qtyDasarMili % 1000)).padStart(3, '0')}`;

    const brutoSen = kaliUang(item.qty, hargaSatuan);
    const diskonSen = keSen(item.diskon);
    if (diskonSen > brutoSen) {
      throw new AppError(`Diskon untuk "${produk.nama}" melebihi harga barang.`);
    }

    subtotalSen += brutoSen;
    diskonBarisSen += diskonSen;
    totalHppSen += Math.round((qtyDasarMili * keSen(produk.hargaBeli)) / 1000);

    baris.push({
      productId: produk.id,
      namaProduk: produk.nama,
      satuan: satuan ? satuan.kode : (produk.satuanKode ?? 'pcs'),
      qty: item.qty,
      qtyDasar,
      hargaSatuan,
      diskon: dariSen(diskonSen),
      hargaBeliSatuan: produk.hargaBeli,
      totalBaris: dariSen(brutoSen - diskonSen),
      lacakStok: produk.lacakStok,
      stokTersedia: produk.stok,
      namaUntukPesan: produk.nama,
    });
  }

  return { baris, subtotalSen, totalHppSen, diskonBarisSen };
}

/* ------------------------------------------------------------------ */
/* Membuat penjualan                                                   */
/* ------------------------------------------------------------------ */

/**
 * Membuat transaksi penjualan secara atomik.
 *
 * Langkah: validasi → hitung total di server → simpan penjualan → simpan item →
 * catat pembayaran → kurangi stok + mutasi → catat kas masuk → catat piutang
 * bila kurang bayar. Semua dalam satu transaksi database.
 *
 * @param {object} input
 * @param {{id: number}} pengguna
 * @param {{ip?: string}} meta
 * @returns {Promise<{id: number, nomorNota: string, totalSen: number, kembalianSen: number, sisaTagihanSen: number}>}
 */
export async function buatPenjualan(input, pengguna, meta = {}) {
  const data = skemaPenjualan.parse(input);
  const toko = await ambilToko();
  const db = getDb();

  // Idempotensi: request ulang dengan kunci yang sama mengembalikan transaksi
  // yang sudah ada, bukan membuat nota baru.
  if (data.idempotencyKey) {
    const [ada] = await db
      .select({ id: sales.id, nomorNota: sales.nomorNota, total: sales.total, sisa: sales.sisaTagihan })
      .from(sales)
      .where(eq(sales.idempotencyKey, data.idempotencyKey))
      .limit(1);
    if (ada) {
      return {
        id: ada.id,
        nomorNota: ada.nomorNota,
        totalSen: keSen(ada.total),
        kembalianSen: 0,
        sisaTagihanSen: keSen(ada.sisa),
        duplikat: true,
      };
    }
  }

  return db.transaction(async (tx) => {
    const { baris, subtotalSen, totalHppSen, diskonBarisSen } = await hitungKeranjang(tx, data.items);

    const diskonTransaksiSen = keSen(data.diskonTransaksi);
    const maksDiskon = subtotalSen - diskonBarisSen;
    if (diskonTransaksiSen > maksDiskon) {
      throw new AppError('Diskon transaksi melebihi total belanja.');
    }

    const dasarPajakSen = subtotalSen - diskonBarisSen - diskonTransaksiSen;
    const pajakSen =
      toko.pajakAktif && !toko.pajakTermasukHarga
        ? Math.round((dasarPajakSen * keSen(toko.pajakPersen)) / 10000)
        : 0;
    const totalSen = dasarPajakSen + pajakSen;

    if (totalSen <= 0) throw new AppError('Total transaksi harus lebih dari nol.');

    // Validasi pembayaran
    let pembayaran = data.pembayaran.filter((p) => keSen(p.jumlah) > 0);
    const totalDibayarDitawarkan = pembayaran.reduce((t, p) => t + keSen(p.jumlah), 0);
    const adaTunai = pembayaran.some((p) => p.metode === 'tunai');

    if (totalDibayarDitawarkan > totalSen && !adaTunai) {
      throw new AppError('Jumlah pembayaran melebihi total tagihan.');
    }

    // Kelebihan pembayaran hanya boleh dari tunai dan diperlakukan sebagai kembalian.
    let kembalianSen = 0;
    let dibayarSen = totalDibayarDitawarkan;
    if (dibayarSen > totalSen) {
      kembalianSen = dibayarSen - totalSen;
      dibayarSen = totalSen;
      // Sesuaikan nominal pembayaran tunai terakhir agar total tersimpan = total.
      let sisaPenyesuaian = kembalianSen;
      for (let i = pembayaran.length - 1; i >= 0 && sisaPenyesuaian > 0; i -= 1) {
        if (pembayaran[i].metode !== 'tunai') continue;
        const nominal = keSen(pembayaran[i].jumlah);
        const potong = Math.min(nominal, sisaPenyesuaian);
        pembayaran[i] = { ...pembayaran[i], jumlah: dariSen(nominal - potong) };
        sisaPenyesuaian -= potong;
      }
      pembayaran = pembayaran.filter((p) => keSen(p.jumlah) > 0);
    }

    const sisaTagihanSen = totalSen - dibayarSen;
    if (sisaTagihanSen > 0 && !data.customerId) {
      throw new AppError(
        'Pembayaran kurang dari total. Pilih pelanggan terlebih dahulu bila ingin mencatat sisa sebagai utang pelanggan.',
        { fieldErrors: { customerId: 'Wajib dipilih untuk penjualan tempo' } },
      );
    }

    if (data.customerId) {
      const [pelanggan] = await tx
        .select({ id: customers.id, nama: customers.nama, limitKredit: customers.limitKredit })
        .from(customers)
        .where(eq(customers.id, data.customerId))
        .limit(1);
      if (!pelanggan) throw new AppError('Pelanggan tidak ditemukan.');

      const limitSen = keSen(pelanggan.limitKredit);
      if (sisaTagihanSen > 0 && limitSen > 0) {
        const [utang] = await tx
          .select({ total: sql`COALESCE(SUM(${receivables.total} - ${receivables.dibayar}), 0)`.mapWith(String) })
          .from(receivables)
          .where(and(eq(receivables.customerId, data.customerId), sql`${receivables.status} <> 'lunas'`));
        const utangBerjalan = keSen(utang?.total ?? '0');
        if (utangBerjalan + sisaTagihanSen > limitSen) {
          throw new AppError(
            `Melebihi batas utang pelanggan ${pelanggan.nama} (${formatRupiah(limitSen)}). Sisa limit ${formatRupiah(
              Math.max(0, limitSen - utangBerjalan),
            )}.`,
            { status: 409, kode: 'limit_kredit' },
          );
        }
      }
    }

    // Validasi stok sebelum menyimpan apa pun.
    for (const item of baris) {
      if (!item.lacakStok) continue;
      const tersediaMili = keMili(item.stokTersedia);
      const dimintaMili = keMili(item.qtyDasar);
      if (dimintaMili > tersediaMili && !toko.izinkanStokMinus) {
        throw new AppError(
          `Stok "${item.namaUntukPesan}" tidak cukup. Tersedia ${item.stokTersedia.replace(/\.000$/, '')}, diminta ${item.qtyDasar.replace(/\.000$/, '')}.`,
          { status: 409, kode: 'stok_tidak_cukup', fieldErrors: { stok: `Stok ${item.namaUntukPesan} tidak cukup` } },
        );
      }
    }

    const metodeUtama =
      sisaTagihanSen > 0 && dibayarSen === 0
        ? 'tempo'
        : pembayaran.length > 1
          ? 'campuran'
          : (pembayaran[0]?.metode ?? 'tempo');

    // Tanggal transaksi dapat diisi oleh proses seed untuk membuat data demo
    // beberapa hari ke belakang. Nilai ini tidak pernah berasal dari input pengguna.
    const tanggal = meta.tanggal instanceof Date ? meta.tanggal : new Date();
    const nomorNota = await nomorNotaBerikutnya(tx, tanggal);

    const [hasil] = await tx.insert(sales).values({
      nomorNota,
      userId: pengguna.id,
      customerId: data.customerId,
      tanggal,
      subtotal: dariSen(subtotalSen),
      diskon: dariSen(diskonBarisSen + diskonTransaksiSen),
      pajak: dariSen(pajakSen),
      total: dariSen(totalSen),
      totalHpp: dariSen(totalHppSen),
      dibayar: dariSen(dibayarSen),
      diterima: dariSen(totalDibayarDitawarkan),
      kembalian: dariSen(kembalianSen),
      sisaTagihan: dariSen(sisaTagihanSen),
      statusPembayaran: sisaTagihanSen === 0 ? 'lunas' : dibayarSen > 0 ? 'sebagian' : 'belum_bayar',
      metodePembayaran: metodeUtama,
      catatan: data.catatan || null,
      idempotencyKey: data.idempotencyKey || null,
    });

    const saleId = hasil.insertId;

    await tx.insert(saleItems).values(
      baris.map((b) => ({
        saleId,
        productId: b.productId,
        namaProduk: b.namaProduk,
        satuan: b.satuan,
        qty: b.qty,
        qtyDasar: b.qtyDasar,
        hargaSatuan: b.hargaSatuan,
        diskon: b.diskon,
        hargaBeliSatuan: b.hargaBeliSatuan,
        totalBaris: b.totalBaris,
      })),
    );

    // Pembayaran dan kas masuk
    for (const bayar of pembayaran) {
      const jumlahSen = keSen(bayar.jumlah);
      if (jumlahSen <= 0) continue;
      const akunId = bayar.cashAccountId ?? (await akunKasUntuk(tx, bayar.metode));
      await tx.insert(salePayments).values({
        saleId,
        metode: bayar.metode,
        jumlah: dariSen(jumlahSen),
        cashAccountId: akunId,
        userId: pengguna.id,
      });
      await tx.insert(cashMovements).values({
        cashAccountId: akunId,
        jenis: 'masuk',
        sumber: 'penjualan',
        jumlah: dariSen(jumlahSen),
        referensiTipe: 'sale',
        referensiId: saleId,
        keterangan: `Pembayaran nota ${nomorNota}`,
        userId: pengguna.id,
        terjadiPada: tanggal,
      });
    }

    // Stok keluar
    for (const item of baris) {
      if (!item.lacakStok) continue;
      await catatMutasi(tx, {
        productId: item.productId,
        jenis: 'penjualan',
        perubahan: dariSen(-keSen(item.qtyDasar)),
        hargaSatuan: item.hargaBeliSatuan,
        referensiTipe: 'sale',
        referensiId: saleId,
        catatan: `Penjualan ${nomorNota}`,
        userId: pengguna.id,
      });
    }

    // Piutang bila kurang bayar
    if (sisaTagihanSen > 0) {
      await tx.insert(receivables).values({
        customerId: data.customerId,
        saleId,
        total: dariSen(sisaTagihanSen),
        dibayar: '0.00',
        jatuhTempo: data.jatuhTempo || null,
        status: 'belum_bayar',
      });
    }

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'penjualan.buat',
      entitas: 'sales',
      entitasId: saleId,
      deskripsi: `Transaksi ${nomorNota} sebesar ${formatRupiah(totalSen)}`,
      metadata: { jumlahItem: baris.length, metode: metodeUtama },
      ip: meta.ip,
    });

    return {
      id: saleId,
      nomorNota,
      totalSen,
      kembalianSen,
      sisaTagihanSen,
      dibayarSen,
    };
  });
}

/**
 * Membatalkan (void) transaksi penjualan.
 *
 * Stok dikembalikan, kas dikeluarkan kembali, dan piutang yang belum dibayar
 * dihapus. Transaksi yang piutangnya sudah dicicil tidak boleh dibatalkan agar
 * riwayat pembayaran tidak hilang; gunakan retur penjualan.
 *
 * @param {number} saleId
 * @param {{alasan: string, pengguna: {id: number}, ip?: string}} data
 */
export async function batalkanPenjualan(saleId, data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [penjualan] = await tx.select().from(sales).where(eq(sales.id, saleId)).for('update').limit(1);
    if (!penjualan) throw new NotFoundError('Transaksi tidak ditemukan.');
    if (penjualan.status === 'dibatalkan') throw new AppError('Transaksi ini sudah dibatalkan.');

    const [piutang] = await tx.select().from(receivables).where(eq(receivables.saleId, saleId)).limit(1);
    if (piutang) {
      const [pembayaranPiutang] = await tx
        .select({ jumlah: sql`COUNT(*)`.mapWith(Number) })
        .from(debtPayments)
        .where(eq(debtPayments.receivableId, piutang.id));
      if ((pembayaranPiutang?.jumlah ?? 0) > 0) {
        throw new AppError(
          'Piutang transaksi ini sudah memiliki pembayaran cicilan sehingga tidak bisa dibatalkan. Gunakan retur penjualan.',
          { status: 409 },
        );
      }
      await tx.delete(receivables).where(eq(receivables.id, piutang.id));
    }

    const item = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    for (const baris of item) {
      if (!baris.productId) continue;
      await catatMutasi(tx, {
        productId: baris.productId,
        jenis: 'retur_penjualan',
        perubahan: baris.qtyDasar,
        hargaSatuan: baris.hargaBeliSatuan,
        referensiTipe: 'pembatalan_sale',
        referensiId: saleId,
        catatan: `Pembatalan nota ${penjualan.nomorNota}`,
        userId: data.pengguna.id,
        izinkanMinus: true,
      });
    }

    const pembayaran = await tx.select().from(salePayments).where(eq(salePayments.saleId, saleId));
    for (const bayar of pembayaran) {
      const jumlahSen = keSen(bayar.jumlah);
      if (jumlahSen <= 0) continue;
      const akunId = bayar.cashAccountId ?? (await akunKasUntuk(tx, bayar.metode));
      await tx.insert(cashMovements).values({
        cashAccountId: akunId,
        jenis: 'keluar',
        sumber: 'penyesuaian',
        jumlah: dariSen(jumlahSen),
        referensiTipe: 'sale_batal',
        referensiId: saleId,
        keterangan: `Pembatalan nota ${penjualan.nomorNota}`,
        userId: data.pengguna.id,
      });
    }

    await tx
      .update(sales)
      .set({
        status: 'dibatalkan',
        dibatalkanOleh: data.pengguna.id,
        alasanBatal: data.alasan.slice(0, 255),
        sisaTagihan: '0.00',
      })
      .where(eq(sales.id, saleId));

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'penjualan.batal',
      entitas: 'sales',
      entitasId: saleId,
      deskripsi: `Membatalkan nota ${penjualan.nomorNota}. Alasan: ${data.alasan}`,
      ip: data.ip,
    });

    return { nomorNota: penjualan.nomorNota };
  });
}

/* ------------------------------------------------------------------ */
/* Retur penjualan                                                     */
/* ------------------------------------------------------------------ */

/**
 * Retur penjualan sebagian: barang kembali ke stok dan uang dikembalikan.
 *
 * @param {number} saleId
 * @param {{items: Array<{saleItemId: number, qty: string}>, alasan: string, kembalikanUang: boolean, pengguna: {id: number}, ip?: string}} data
 */
export async function returPenjualan(saleId, data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [penjualan] = await tx.select().from(sales).where(eq(sales.id, saleId)).for('update').limit(1);
    if (!penjualan) throw new NotFoundError('Transaksi tidak ditemukan.');
    if (penjualan.status === 'dibatalkan') throw new AppError('Transaksi yang dibatalkan tidak bisa diretur.');

    const itemPenjualan = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const petaItem = new Map(itemPenjualan.map((i) => [i.id, i]));

    const sudahDiretur = await tx
      .select({
        saleItemId: returnItems.saleItemId,
        total: sql`COALESCE(SUM(${returnItems.qty}), 0)`.mapWith(String),
      })
      .from(returnItems)
      .innerJoin(returns, eq(returnItems.returnId, returns.id))
      .where(and(eq(returns.saleId, saleId), eq(returns.jenis, 'penjualan')))
      .groupBy(returnItems.saleItemId);
    const petaRetur = new Map(sudahDiretur.map((r) => [r.saleItemId, r.total]));

    let totalSen = 0;
    const barisRetur = [];

    for (const item of data.items) {
      const asal = petaItem.get(item.saleItemId);
      if (!asal) throw new AppError('Item yang diretur tidak berasal dari nota ini.');
      const qtyMili = keMili(item.qty);
      if (qtyMili <= 0) continue;

      const sudahMili = keMili(petaRetur.get(asal.id) ?? '0');
      if (sudahMili + qtyMili > keMili(asal.qty)) {
        throw new AppError(
          `Jumlah retur untuk "${asal.namaProduk}" melebihi jumlah yang dibeli. Sisa yang bisa diretur: ${(
            (keMili(asal.qty) - sudahMili) / 1000
          ).toFixed(3)}`,
        );
      }

      const nilaiSen = kaliUang(item.qty, asal.hargaSatuan) - Math.round((keSen(asal.diskon) * qtyMili) / keMili(asal.qty));
      totalSen += Math.max(0, nilaiSen);

      barisRetur.push({
        saleItemId: asal.id,
        productId: asal.productId,
        namaProduk: asal.namaProduk,
        qty: item.qty,
        qtyDasar: `${Math.floor((qtyMili * keMili(asal.qtyDasar)) / keMili(asal.qty) / 1000)}.${String(
          Math.abs(Math.round(((qtyMili * keMili(asal.qtyDasar)) / keMili(asal.qty)) % 1000)),
        ).padStart(3, '0')}`,
        hargaSatuan: asal.hargaSatuan,
        totalBaris: dariSen(Math.max(0, nilaiSen)),
      });
    }

    if (barisRetur.length === 0) throw new AppError('Tidak ada item yang diretur.');

    const tanggal = new Date();
    const awalan = `RET-${keTanggalJakarta(tanggal).replace(/-/g, '')}-`;
    const [terakhir] = await tx
      .select({ nomor: returns.nomorRetur })
      .from(returns)
      .where(sql`${returns.nomorRetur} LIKE ${`${awalan}%`}`)
      .orderBy(desc(returns.nomorRetur))
      .limit(1);
    const nomorRetur = `${awalan}${String(terakhir ? Number(terakhir.nomor.slice(awalan.length)) + 1 : 1).padStart(4, '0')}`;

    const [hasil] = await tx.insert(returns).values({
      nomorRetur,
      jenis: 'penjualan',
      saleId,
      alasan: data.alasan?.slice(0, 255) ?? null,
      total: dariSen(totalSen),
      userId: data.pengguna.id,
    });

    await tx.insert(returnItems).values(
      barisRetur.map((b) => ({
        returnId: hasil.insertId,
        saleItemId: b.saleItemId,
        productId: b.productId,
        namaProduk: b.namaProduk,
        qty: b.qty,
        qtyDasar: b.qtyDasar,
        hargaSatuan: b.hargaSatuan,
        totalBaris: b.totalBaris,
      })),
    );

    for (const b of barisRetur) {
      if (!b.productId) continue;
      await catatMutasi(tx, {
        productId: b.productId,
        jenis: 'retur_penjualan',
        perubahan: b.qtyDasar,
        referensiTipe: 'retur',
        referensiId: hasil.insertId,
        catatan: `Retur ${nomorRetur}`,
        userId: data.pengguna.id,
        izinkanMinus: true,
      });
    }

    if (data.kembalikanUang && totalSen > 0) {
      const [pembayaranPertama] = await tx
        .select()
        .from(salePayments)
        .where(eq(salePayments.saleId, saleId))
        .limit(1);
      const akunId = pembayaranPertama?.cashAccountId ?? (await akunKasUntuk(tx, 'tunai'));
      await tx.insert(cashMovements).values({
        cashAccountId: akunId,
        jenis: 'keluar',
        sumber: 'penyesuaian',
        jumlah: dariSen(totalSen),
        referensiTipe: 'retur',
        referensiId: hasil.insertId,
        keterangan: `Pengembalian uang retur ${nomorRetur}`,
        userId: data.pengguna.id,
      });
    }

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'penjualan.retur',
      entitas: 'returns',
      entitasId: hasil.insertId,
      deskripsi: `Retur ${nomorRetur} untuk nota ${penjualan.nomorNota} sebesar ${formatRupiah(totalSen)}`,
      ip: data.ip,
    });

    return { nomorRetur, totalSen };
  });
}

/* ------------------------------------------------------------------ */
/* Baca data                                                           */
/* ------------------------------------------------------------------ */

/**
 * Daftar transaksi penjualan dengan filter periode.
 *
 * @param {{dari?: Date, sampai?: Date, cari?: string, kasirId?: number, status?: string, halaman?: number, perHalaman?: number}} filter
 */
export async function daftarPenjualan(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(100, Math.max(10, filter.perHalaman ?? 20));

  const syarat = [];
  if (filter.dari) syarat.push(gte(sales.tanggal, filter.dari));
  if (filter.sampai) syarat.push(lte(sales.tanggal, filter.sampai));
  if (filter.kasirId) syarat.push(eq(sales.userId, filter.kasirId));
  if (filter.status) syarat.push(eq(sales.status, filter.status));
  if (filter.cari) syarat.push(sql`${sales.nomorNota} LIKE ${`%${filter.cari}%`}`);
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: sales.id,
      nomorNota: sales.nomorNota,
      tanggal: sales.tanggal,
      total: sales.total,
      dibayar: sales.dibayar,
      sisaTagihan: sales.sisaTagihan,
      statusPembayaran: sales.statusPembayaran,
      metodePembayaran: sales.metodePembayaran,
      status: sales.status,
      namaKasir: users.nama,
      namaPelanggan: customers.nama,
      customerId: sales.customerId,
      jumlahItem: sql`(SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = ${sales.id})`.mapWith(Number),
    })
    .from(sales)
    .leftJoin(users, eq(sales.userId, users.id))
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(where)
    .orderBy(desc(sales.tanggal), desc(sales.id))
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({
      total: sql`COUNT(*)`.mapWith(Number),
      omzet: sql`COALESCE(SUM(CASE WHEN ${sales.status} = 'selesai' THEN ${sales.total} ELSE 0 END), 0)`.mapWith(String),
    })
    .from(sales)
    .where(where);

  return {
    baris,
    total: hitung?.total ?? 0,
    omzetSen: keSen(hitung?.omzet ?? '0'),
    halaman,
    perHalaman,
  };
}

/**
 * Mengambil detail nota lengkap untuk halaman detail dan cetak.
 * @param {number} id
 */
export async function ambilPenjualan(id) {
  const db = getDb();
  const [penjualan] = await db
    .select({
      id: sales.id,
      nomorNota: sales.nomorNota,
      tanggal: sales.tanggal,
      subtotal: sales.subtotal,
      diskon: sales.diskon,
      pajak: sales.pajak,
      total: sales.total,
      totalHpp: sales.totalHpp,
      dibayar: sales.dibayar,
      diterima: sales.diterima,
      kembalian: sales.kembalian,
      sisaTagihan: sales.sisaTagihan,
      statusPembayaran: sales.statusPembayaran,
      metodePembayaran: sales.metodePembayaran,
      status: sales.status,
      catatan: sales.catatan,
      alasanBatal: sales.alasanBatal,
      namaKasir: users.nama,
      customerId: sales.customerId,
      namaPelanggan: customers.nama,
      teleponPelanggan: customers.telepon,
    })
    .from(sales)
    .leftJoin(users, eq(sales.userId, users.id))
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(eq(sales.id, id))
    .limit(1);

  if (!penjualan) throw new NotFoundError('Transaksi tidak ditemukan.');

  const item = await db
    .select()
    .from(saleItems)
    .where(eq(saleItems.saleId, id))
    .orderBy(saleItems.id);

  const pembayaran = await db
    .select({
      id: salePayments.id,
      metode: salePayments.metode,
      jumlah: salePayments.jumlah,
      dibayarPada: salePayments.dibayarPada,
      namaAkun: cashAccounts.nama,
    })
    .from(salePayments)
    .leftJoin(cashAccounts, eq(salePayments.cashAccountId, cashAccounts.id))
    .where(eq(salePayments.saleId, id));

  const [piutang] = await db.select().from(receivables).where(eq(receivables.saleId, id)).limit(1);
  const riwayatRetur = await db
    .select({
      id: returns.id,
      nomorRetur: returns.nomorRetur,
      total: returns.total,
      dibuatPada: returns.dibuatPada,
      alasan: returns.alasan,
    })
    .from(returns)
    .where(and(eq(returns.saleId, id), eq(returns.jenis, 'penjualan')));

  return { ...penjualan, item, pembayaran, piutang: piutang ?? null, retur: riwayatRetur };
}

/**
 * Ringkasan penjualan hari ini untuk dashboard dan header kasir.
 * @param {string} [tanggal] format YYYY-MM-DD
 */
export async function ringkasanPenjualanHari(tanggal = hariIniJakarta()) {
  const db = getDb();
  const [hasil] = await db
    .select({
      jumlahTransaksi: sql`COUNT(*)`.mapWith(Number),
      omzet: sql`COALESCE(SUM(${sales.total}), 0)`.mapWith(String),
      hpp: sql`COALESCE(SUM(${sales.totalHpp}), 0)`.mapWith(String),
      tunai: sql`COALESCE(SUM(CASE WHEN ${sales.metodePembayaran} = 'tunai' THEN ${sales.total} ELSE 0 END), 0)`.mapWith(String),
    })
    .from(sales)
    .where(
      and(
        eq(sales.status, 'selesai'),
        gte(sales.tanggal, awalHariJakarta(tanggal)),
        lte(sales.tanggal, akhirHariJakarta(tanggal)),
      ),
    );

  return {
    jumlahTransaksi: hasil?.jumlahTransaksi ?? 0,
    omzetSen: keSen(hasil?.omzet ?? '0'),
    hppSen: keSen(hasil?.hpp ?? '0'),
  };
}
