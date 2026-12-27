import { z } from 'zod';
import { and, asc, desc, eq, isNull, like, or, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import {
  categories,
  priceHistories,
  productUnits,
  products,
  suppliers,
  units,
  users,
} from '../db/schema.js';
import { AppError, ConflictError, NotFoundError, periksaSkema } from '../lib/errors.js';
import { dariSen, keSen, marginPersen } from '../lib/money.js';
import { catatAktivitas } from './activity.service.js';
import { catatMutasi } from './inventory.service.js';
import { hapusFoto } from '../lib/upload.js';
import { tebakTemplat } from '../lib/fotoTemplat.js';

/* ------------------------------------------------------------------ */
/* Skema validasi input                                                */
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

// Satuan dasar wajib ada: tanpa satuan, stok, pembelian, dan struk jadi ambigu.
const idSatuanWajib = z.preprocess(
  (nilai) => (nilai === '' || nilai === null || nilai === undefined || nilai === '0' ? undefined : nilai),
  z.coerce
    .number({ error: 'Pilih satuan dasar produk' })
    .int('Pilih satuan dasar produk')
    .positive('Pilih satuan dasar produk'),
);

const booleanInput = z.preprocess(
  (nilai) => nilai === true || nilai === 'true' || nilai === 'on' || nilai === '1' || nilai === 1,
  z.boolean(),
);

export const skemaProduk = z.object({
  nama: z.string().trim().min(2, 'Nama produk minimal 2 karakter').max(180),
  sku: z.string().trim().max(60).optional().default(''),
  barcode: z.string().trim().max(80).optional().default(''),
  deskripsi: z.string().trim().max(2000).optional().default(''),
  categoryId: idOpsional,
  supplierId: idOpsional,
  satuanDasarId: idSatuanWajib,
  hargaBeli: angkaUang,
  hargaJual: angkaUang,
  stokAwal: angkaQty.optional().default('0.000'),
  stokMinimal: angkaQty.optional().default('5.000'),
  lacakStok: booleanInput.optional().default(true),
  aktif: booleanInput.optional().default(true),
  fotoPath: z.string().trim().max(255).optional().default(''),
});

export const skemaKategori = z.object({
  nama: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(100),
  deskripsi: z.string().trim().max(255).optional().default(''),
});

/* ------------------------------------------------------------------ */
/* Baca data                                                           */
/* ------------------------------------------------------------------ */

/**
 * Daftar produk dengan pencarian, filter, dan paginasi.
 *
 * @param {{cari?: string, categoryId?: number|null, status?: 'aktif'|'nonaktif'|'semua', urut?: string, halaman?: number, perHalaman?: number}} filter
 */
export async function daftarProduk(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(100, Math.max(10, filter.perHalaman ?? 20));

  const syarat = [isNull(products.dihapusPada)];
  if (filter.cari) {
    const pola = `%${filter.cari.trim()}%`;
    syarat.push(or(like(products.nama, pola), like(products.sku, pola), like(products.barcode, pola)));
  }
  if (filter.categoryId) syarat.push(eq(products.categoryId, filter.categoryId));
  if (filter.status === 'aktif') syarat.push(eq(products.aktif, true));
  if (filter.status === 'nonaktif') syarat.push(eq(products.aktif, false));

  const where = and(...syarat);
  const urutan =
    filter.urut === 'nama'
      ? asc(products.nama)
      : filter.urut === 'stok'
        ? asc(products.stok)
        : filter.urut === 'harga'
          ? desc(products.hargaJual)
          : desc(products.diperbaruiPada);

  const baris = await db
    .select({
      id: products.id,
      sku: products.sku,
      barcode: products.barcode,
      nama: products.nama,
      hargaBeli: products.hargaBeli,
      hargaJual: products.hargaJual,
      stok: products.stok,
      stokMinimal: products.stokMinimal,
      lacakStok: products.lacakStok,
      aktif: products.aktif,
      fotoPath: products.fotoPath,
      categoryId: products.categoryId,
      namaKategori: categories.nama,
      satuan: units.kode,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(where)
    .orderBy(urutan)
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({ total: sql`COUNT(*)`.mapWith(Number) })
    .from(products)
    .where(where);

  return { baris, total: hitung?.total ?? 0, halaman, perHalaman };
}

/**
 * Mengambil satu produk lengkap dengan satuan tambahan.
 * @param {number} id
 */
export async function ambilProduk(id) {
  const db = getDb();
  const [produk] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), isNull(products.dihapusPada)))
    .limit(1);
  if (!produk) throw new NotFoundError('Produk tidak ditemukan.');

  const satuanTambahan = await db
    .select({
      id: productUnits.id,
      unitId: productUnits.unitId,
      kode: units.kode,
      nama: units.nama,
      faktorKonversi: productUnits.faktorKonversi,
      hargaJual: productUnits.hargaJual,
      barcode: productUnits.barcode,
      utama: productUnits.utama,
    })
    .from(productUnits)
    .innerJoin(units, eq(productUnits.unitId, units.id))
    .where(eq(productUnits.productId, id));

  const [satuanDasar] = produk.satuanDasarId
    ? await db
        .select({ kode: units.kode, nama: units.nama })
        .from(units)
        .where(eq(units.id, produk.satuanDasarId))
        .limit(1)
    : [];

  return {
    ...produk,
    satuanDasarKode: satuanDasar?.kode ?? null,
    satuanDasarNama: satuanDasar?.nama ?? null,
    satuanTambahan,
  };
}

/**
 * Pencarian produk untuk halaman kasir.
 * @param {{cari?: string, categoryId?: number|null, batas?: number}} filter
 */
export async function cariProdukKasir(filter = {}) {
  const db = getDb();
  const syarat = [eq(products.aktif, true), isNull(products.dihapusPada)];
  if (filter.cari) {
    const pola = `%${filter.cari.trim()}%`;
    syarat.push(or(like(products.nama, pola), like(products.sku, pola), like(products.barcode, pola)));
  }
  if (filter.categoryId) syarat.push(eq(products.categoryId, filter.categoryId));

  const baris = await db
    .select({
      id: products.id,
      nama: products.nama,
      sku: products.sku,
      barcode: products.barcode,
      hargaJual: products.hargaJual,
      stok: products.stok,
      stokMinimal: products.stokMinimal,
      lacakStok: products.lacakStok,
      fotoPath: products.fotoPath,
      namaKategori: categories.nama,
      satuan: units.kode,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(and(...syarat))
    .orderBy(asc(products.nama))
    .limit(Math.min(60, filter.batas ?? 40));

  if (baris.length === 0) return [];

  const daftarSatuan = await db
    .select({
      productId: productUnits.productId,
      id: productUnits.id,
      kode: units.kode,
      nama: units.nama,
      faktorKonversi: productUnits.faktorKonversi,
      hargaJual: productUnits.hargaJual,
      barcode: productUnits.barcode,
    })
    .from(productUnits)
    .innerJoin(units, eq(productUnits.unitId, units.id))
    .where(
      sql`${productUnits.productId} IN (${sql.join(
        baris.map((b) => sql`${b.id}`),
        sql`, `,
      )})`,
    );

  return baris.map((produk) => ({
    ...produk,
    // Kartu kasir selalu punya gambar: foto unggahan bila ada, kalau tidak templat.
    fotoTampil: produk.fotoPath || tebakTemplat(produk.nama, produk.namaKategori),
    daftarSatuan: daftarSatuan.filter((s) => s.productId === produk.id),
  }));
}

/**
 * Daftar produk aktif beserta seluruh satuannya, dipakai form pembelian.
 */
export async function daftarProdukPembelian() {
  const db = getDb();
  const baris = await db
    .select({
      id: products.id,
      nama: products.nama,
      sku: products.sku,
      satuanDasarId: products.satuanDasarId,
      satuanKode: units.kode,
      hargaBeli: products.hargaBeli,
      lacakStok: products.lacakStok,
    })
    .from(products)
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(and(eq(products.aktif, true), isNull(products.dihapusPada)))
    .orderBy(asc(products.nama))
    .limit(500);

  if (baris.length === 0) return [];

  const daftarSatuan = await db
    .select({
      id: productUnits.id,
      productId: productUnits.productId,
      kode: units.kode,
      nama: units.nama,
      faktorKonversi: productUnits.faktorKonversi,
    })
    .from(productUnits)
    .innerJoin(units, eq(productUnits.unitId, units.id));

  return baris.map((produk) => ({
    ...produk,
    daftarSatuan: daftarSatuan.filter((s) => s.productId === produk.id),
  }));
}

/**
 * Daftar kategori aktif untuk filter dan form.
 */
export async function daftarKategori() {
  return getDb()
    .select({ id: categories.id, nama: categories.nama, deskripsi: categories.deskripsi })
    .from(categories)
    .orderBy(asc(categories.urutan), asc(categories.nama));
}

/**
 * Daftar satuan yang tersedia.
 */
export async function daftarSatuan() {
  return getDb()
    .select({ id: units.id, nama: units.nama, kode: units.kode, bolehPecahan: units.bolehPecahan })
    .from(units)
    .orderBy(asc(units.id));
}

/**
 * Daftar supplier ringkas untuk dropdown.
 */
export async function daftarSupplierRingkas() {
  return getDb()
    .select({ id: suppliers.id, nama: suppliers.nama })
    .from(suppliers)
    .where(and(eq(suppliers.aktif, true), isNull(suppliers.dihapusPada)))
    .orderBy(asc(suppliers.nama));
}

/* ------------------------------------------------------------------ */
/* Tulis data                                                          */
/* ------------------------------------------------------------------ */

function buatSkuOtomatis(nama) {
  const inisial = nama
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((kata) => kata.slice(0, 3))
    .join('-');
  const acak = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${inisial || 'PRD'}-${acak}`;
}

/**
 * Membuat produk baru beserta stok awal (tercatat sebagai mutasi).
 *
 * @param {object} input
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function buatProduk(input, pengguna, ip) {
  const data = periksaSkema(skemaProduk, input);
  const db = getDb();

  return db.transaction(async (tx) => {
    const sku = data.sku || buatSkuOtomatis(data.nama);
    const [duplikat] = await tx.select({ id: products.id }).from(products).where(eq(products.sku, sku)).limit(1);
    if (duplikat) throw new ConflictError('SKU sudah dipakai produk lain.', { sku: 'SKU sudah dipakai' });

    if (data.barcode) {
      const [barcodeDipakai] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.barcode, data.barcode))
        .limit(1);
      if (barcodeDipakai) throw new ConflictError('Barcode sudah dipakai produk lain.', { barcode: 'Barcode sudah dipakai' });
    }

    const [hasil] = await tx.insert(products).values({
      sku,
      barcode: data.barcode || null,
      nama: data.nama,
      deskripsi: data.deskripsi || null,
      categoryId: data.categoryId,
      supplierId: data.supplierId,
      satuanDasarId: data.satuanDasarId,
      hargaBeli: data.hargaBeli,
      hargaJual: data.hargaJual,
      stok: '0.000',
      stokMinimal: data.stokMinimal,
      lacakStok: data.lacakStok,
      aktif: data.aktif,
      fotoPath: data.fotoPath || null,
    });

    const produkId = hasil.insertId;

    if (data.lacakStok && keSen(data.stokAwal) !== 0) {
      await catatMutasi(tx, {
        productId: produkId,
        jenis: 'awal',
        perubahan: data.stokAwal,
        hargaSatuan: data.hargaBeli,
        referensiTipe: 'produk_baru',
        referensiId: produkId,
        catatan: 'Stok awal saat produk dibuat',
        userId: pengguna.id,
        izinkanMinus: true,
      });
    }

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'produk.buat',
      entitas: 'products',
      entitasId: produkId,
      deskripsi: `Menambahkan produk ${data.nama}`,
      ip,
    });

    return produkId;
  });
}

/**
 * Memperbarui produk dan mencatat riwayat perubahan harga.
 *
 * @param {number} id
 * @param {object} input
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function ubahProduk(id, input, pengguna, ip) {
  const data = periksaSkema(skemaProduk, input);
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lama] = await tx.select().from(products).where(eq(products.id, id)).for('update').limit(1);
    if (!lama) throw new NotFoundError('Produk tidak ditemukan.');

    const sku = data.sku || lama.sku;
    if (sku !== lama.sku) {
      const [duplikat] = await tx.select({ id: products.id }).from(products).where(eq(products.sku, sku)).limit(1);
      if (duplikat) throw new ConflictError('SKU sudah dipakai produk lain.', { sku: 'SKU sudah dipakai' });
    }
    if (data.barcode && data.barcode !== lama.barcode) {
      const [barcodeDipakai] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.barcode, data.barcode))
        .limit(1);
      if (barcodeDipakai) throw new ConflictError('Barcode sudah dipakai produk lain.', { barcode: 'Barcode sudah dipakai' });
    }

    await tx
      .update(products)
      .set({
        sku,
        barcode: data.barcode || null,
        nama: data.nama,
        deskripsi: data.deskripsi || null,
        categoryId: data.categoryId,
        supplierId: data.supplierId,
        satuanDasarId: data.satuanDasarId,
        hargaBeli: data.hargaBeli,
        hargaJual: data.hargaJual,
        stokMinimal: data.stokMinimal,
        lacakStok: data.lacakStok,
        aktif: data.aktif,
        fotoPath: data.fotoPath || lama.fotoPath,
      })
      .where(eq(products.id, id));

    const hargaBerubah =
      keSen(lama.hargaBeli) !== keSen(data.hargaBeli) || keSen(lama.hargaJual) !== keSen(data.hargaJual);
    if (hargaBerubah) {
      await tx.insert(priceHistories).values({
        productId: id,
        hargaBeliLama: lama.hargaBeli,
        hargaBeliBaru: data.hargaBeli,
        hargaJualLama: lama.hargaJual,
        hargaJualBaru: data.hargaJual,
        userId: pengguna.id,
      });
    }

    // Stok tidak boleh diubah lewat form edit produk. Perubahan stok harus
    // melalui penyesuaian/opname agar selalu memiliki jejak mutasi.
    if (data.lacakStok && !lama.lacakStok) {
      await catatMutasi(tx, {
        productId: id,
        jenis: 'penyesuaian',
        perubahan: lama.stok,
        referensiTipe: 'aktifkan_pelacakan',
        catatan: 'Pelacakan stok diaktifkan',
        userId: pengguna.id,
        izinkanMinus: true,
      });
    }

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'produk.ubah',
      entitas: 'products',
      entitasId: id,
      deskripsi: `Memperbarui produk ${data.nama}`,
      metadata: hargaBerubah ? { hargaBeliLama: lama.hargaBeli, hargaJualLama: lama.hargaJual } : null,
      ip,
    });

    return id;
  });
}

/**
 * Menonaktifkan produk (soft delete). Produk tidak dihapus dari database agar
 * nota dan laporan lama tetap valid; produk hanya disembunyikan dari kasir.
 *
 * @param {number} id
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function nonaktifkanProduk(id, pengguna, ip) {
  const db = getDb();
  const [produk] = await db.select({ nama: products.nama }).from(products).where(eq(products.id, id)).limit(1);
  if (!produk) throw new NotFoundError('Produk tidak ditemukan.');

  await db.update(products).set({ aktif: false }).where(eq(products.id, id));

  await catatAktivitas(db, {
    userId: pengguna.id,
    aksi: 'produk.nonaktifkan',
    entitas: 'products',
    entitasId: id,
    deskripsi: `Menonaktifkan produk ${produk.nama}`,
    ip,
  });
}

/**
 * Mengaktifkan kembali produk yang sebelumnya dinonaktifkan.
 *
 * @param {number} id
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function aktifkanProduk(id, pengguna, ip) {
  const db = getDb();
  const [produk] = await db.select({ nama: products.nama }).from(products).where(eq(products.id, id)).limit(1);
  if (!produk) throw new NotFoundError('Produk tidak ditemukan.');

  await db.update(products).set({ aktif: true }).where(eq(products.id, id));

  await catatAktivitas(db, {
    userId: pengguna.id,
    aksi: 'produk.aktifkan',
    entitas: 'products',
    entitasId: id,
    deskripsi: `Mengaktifkan kembali produk ${produk.nama}`,
    ip,
  });
}

/**
 * Menambah kategori.
 * @param {{nama: string, deskripsi?: string}} input
 */
export async function buatKategori(input) {
  const data = periksaSkema(skemaKategori, input);
  const [duplikat] = await getDb()
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.nama, data.nama))
    .limit(1);
  if (duplikat) throw new ConflictError('Kategori dengan nama ini sudah ada.', { nama: 'Sudah ada' });

  const [hasil] = await getDb()
    .insert(categories)
    .values({ nama: data.nama, deskripsi: data.deskripsi || null });
  return hasil.insertId;
}

/**
 * Menyimpan satuan tambahan produk (misalnya dus berisi 12 pcs).
 *
 * @param {number} productId
 * @param {{unitId: number, faktorKonversi: string, hargaJual: string, barcode?: string}} input
 * @param {{id: number}} pengguna
 */
export async function tambahSatuanProduk(productId, input, pengguna) {
  const skemaSatuanTambahan = z.object({
    unitId: z.coerce.number().int().positive(),
    faktorKonversi: angkaQty,
    hargaJual: angkaUang,
    barcode: z.string().trim().max(80).optional().default(''),
  });
  const data = periksaSkema(skemaSatuanTambahan, input);

  if (keSen(data.faktorKonversi) <= 0) {
    throw new AppError('Faktor konversi harus lebih dari 0.', { fieldErrors: { faktorKonversi: 'Harus > 0' } });
  }

  const db = getDb();
  const [produk] = await db.select({ satuanDasarId: products.satuanDasarId }).from(products).where(eq(products.id, productId)).limit(1);
  if (!produk) throw new NotFoundError('Produk tidak ditemukan.');
  if (produk.satuanDasarId === data.unitId) {
    throw new AppError('Satuan tambahan tidak boleh sama dengan satuan dasar.');
  }

  const [duplikat] = await db
    .select({ id: productUnits.id })
    .from(productUnits)
    .where(and(eq(productUnits.productId, productId), eq(productUnits.unitId, data.unitId)))
    .limit(1);
  if (duplikat) throw new ConflictError('Satuan ini sudah ditambahkan pada produk.');

  await db.insert(productUnits).values({
    productId,
    unitId: data.unitId,
    faktorKonversi: data.faktorKonversi,
    hargaJual: data.hargaJual,
    barcode: data.barcode || null,
  });

  await catatAktivitas(db, {
    userId: pengguna.id,
    aksi: 'produk.satuan_tambah',
    entitas: 'product_units',
    entitasId: productId,
    deskripsi: `Menambah satuan penjualan pada produk #${productId}`,
  });
}

/**
 * Menghapus satuan tambahan produk.
 * @param {number} productId
 * @param {number} satuanId
 */
export async function hapusSatuanProduk(productId, satuanId) {
  await getDb()
    .delete(productUnits)
    .where(and(eq(productUnits.productId, productId), eq(productUnits.id, satuanId)));
}

/* ------------------------------------------------------------------ */
/* Impor dan ekspor CSV                                                */
/* ------------------------------------------------------------------ */

const KOLOM_IMPOR = ['nama', 'sku', 'barcode', 'kategori', 'satuan', 'harga_beli', 'harga_jual', 'stok', 'stok_minimal'];

/**
 * Mengimpor produk dari CSV.
 * Format kolom: nama, sku, barcode, kategori, satuan, harga_beli, harga_jual, stok, stok_minimal
 *
 * @param {string} teks
 * @param {{id: number}} pengguna
 * @returns {Promise<{berhasil: number, gagal: Array<{baris: number, alasan: string}>}>}
 */
export async function imporProdukCsv(teks, pengguna) {
  const baris = teks
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((b) => b.trim() !== '');

  if (baris.length < 2) throw new AppError('File CSV kosong atau hanya berisi judul kolom.');

  const kepala = baris[0].split(',').map((k) => k.trim().toLowerCase());
  const indeks = Object.fromEntries(KOLOM_IMPOR.map((k) => [k, kepala.indexOf(k)]));
  if (indeks.nama === -1) throw new AppError('Kolom "nama" wajib ada pada baris pertama CSV.');

  const db = getDb();
  const kategoriAda = await db.select({ id: categories.id, nama: categories.nama }).from(categories);
  const satuanAda = await db.select({ id: units.id, kode: units.kode }).from(units);

  const berhasil = [];
  const gagal = [];

  for (let i = 1; i < baris.length; i += 1) {
    const kolom = baris[i].match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((sel) =>
      sel.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim(),
    ) ?? [];
    const ambil = (kunci) => (indeks[kunci] >= 0 ? (kolom[indeks[kunci]] ?? '') : '');

    try {
      const namaKategori = ambil('kategori');
      const kodeSatuan = ambil('satuan') || 'pcs';
      let categoryId = kategoriAda.find((k) => k.nama.toLowerCase() === namaKategori.toLowerCase())?.id ?? null;
      if (!categoryId && namaKategori) {
        const [baru] = await db.insert(categories).values({ nama: namaKategori });
        categoryId = baru.insertId;
        kategoriAda.push({ id: categoryId, nama: namaKategori });
      }
      const satuanDasarId = satuanAda.find((s) => s.kode.toLowerCase() === kodeSatuan.toLowerCase())?.id ?? null;
      if (!satuanDasarId) {
        throw new AppError(
          `Satuan "${kodeSatuan}" belum terdaftar. Gunakan kode satuan yang ada, misalnya pcs, dus, kg, atau botol.`,
        );
      }

      await buatProduk(
        {
          nama: ambil('nama'),
          sku: ambil('sku'),
          barcode: ambil('barcode'),
          categoryId,
          satuanDasarId,
          hargaBeli: ambil('harga_beli') || '0',
          hargaJual: ambil('harga_jual') || '0',
          stokAwal: ambil('stok') || '0',
          stokMinimal: ambil('stok_minimal') || '5',
          lacakStok: true,
          aktif: true,
        },
        pengguna,
      );
      berhasil.push(i);
    } catch (error) {
      gagal.push({ baris: i + 1, alasan: error instanceof AppError ? error.message : 'Data tidak valid' });
    }
  }

  return { berhasil: berhasil.length, gagal };
}

/**
 * Data ekspor CSV seluruh produk.
 */
export async function dataEksporProduk() {
  const db = getDb();
  return db
    .select({
      nama: products.nama,
      sku: products.sku,
      barcode: products.barcode,
      kategori: categories.nama,
      satuan: units.kode,
      harga_beli: products.hargaBeli,
      harga_jual: products.hargaJual,
      stok: products.stok,
      stok_minimal: products.stokMinimal,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(isNull(products.dihapusPada))
    .orderBy(asc(products.nama));
}

/**
 * Data untuk kartu ringkasan katalog.
 */
export async function ringkasanProduk() {
  const [hasil] = await getDb()
    .select({
      total: sql`COUNT(*)`.mapWith(Number),
      aktif: sql`SUM(CASE WHEN ${products.aktif} = 1 THEN 1 ELSE 0 END)`.mapWith(Number),
      nilaiJual: sql`COALESCE(SUM(${products.stok} * ${products.hargaJual}), 0)`.mapWith(String),
    })
    .from(products)
    .where(isNull(products.dihapusPada));

  return {
    total: hasil?.total ?? 0,
    aktif: hasil?.aktif ?? 0,
    nilaiJualSen: keSen(hasil?.nilaiJual ?? '0'),
  };
}

export { marginPersen };

/**
 * Mengganti foto produk saja. Dipakai tombol ganti foto di layar kasir, sehingga
 * kasir dan pemilik bisa melengkapi foto tanpa membuka form produk lengkap.
 *
 * @param {number} id
 * @param {string} fotoPath path publik foto baru
 * @param {{id: number}} pengguna
 * @param {string} [ip]
 */
export async function ubahFotoProduk(id, fotoPath, pengguna, ip) {
  if (!fotoPath) throw new AppError('Pilih file gambar terlebih dahulu.');
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lama] = await tx
      .select({ id: products.id, nama: products.nama, fotoPath: products.fotoPath })
      .from(products)
      .where(and(eq(products.id, id), isNull(products.dihapusPada)))
      .for('update')
      .limit(1);
    if (!lama) throw new NotFoundError('Produk tidak ditemukan.');

    await tx.update(products).set({ fotoPath }).where(eq(products.id, id));

    await catatAktivitas(tx, {
      userId: pengguna.id,
      aksi: 'produk.foto',
      entitas: 'products',
      entitasId: id,
      deskripsi: `Memperbarui foto produk ${lama.nama}`,
      ip,
    });

    // Foto lama dibersihkan setelah perubahan tersimpan; kegagalannya diabaikan.
    if (lama.fotoPath && lama.fotoPath !== fotoPath) {
      await hapusFoto(lama.fotoPath);
    }

    return fotoPath;
  });
}

/**
 * Riwayat perubahan harga produk.
 * @param {number} productId
 * @param {number} batas
 */
export async function riwayatHarga(productId, batas = 8) {
  return getDb()
    .select({
      id: priceHistories.id,
      hargaBeliLama: priceHistories.hargaBeliLama,
      hargaBeliBaru: priceHistories.hargaBeliBaru,
      hargaJualLama: priceHistories.hargaJualLama,
      hargaJualBaru: priceHistories.hargaJualBaru,
      dibuatPada: priceHistories.dibuatPada,
      namaPengguna: users.nama,
    })
    .from(priceHistories)
    .leftJoin(users, eq(priceHistories.userId, users.id))
    .where(eq(priceHistories.productId, productId))
    .orderBy(desc(priceHistories.dibuatPada))
    .limit(batas);
}
