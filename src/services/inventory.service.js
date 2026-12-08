import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { products, stockMovements, units } from '../db/schema.js';
import { AppError, NotFoundError } from '../lib/errors.js';
import { dariMili, keMili, keSen } from '../lib/money.js';
import { catatAktivitas } from './activity.service.js';
import { ambilToko } from './settings.service.js';

/**
 * Mencatat pergerakan stok sekaligus memperbarui cache stok produk.
 *
 * Fungsi ini WAJIB dipanggil di dalam transaksi database. Baris produk dikunci
 * dengan SELECT ... FOR UPDATE sehingga dua transaksi bersamaan tidak dapat
 * membuat stok menjadi tidak konsisten.
 *
 * @param {any} klien instance db atau transaksi
 * @param {{
 *   productId: number,
 *   jenis: 'penjualan'|'pembelian'|'penyesuaian'|'opname'|'retur_penjualan'|'retur_pembelian'|'awal',
 *   perubahan: string,
 *   hargaSatuan?: string,
 *   referensiTipe?: string,
 *   referensiId?: number|null,
 *   catatan?: string,
 *   userId?: number|null,
 *   izinkanMinus?: boolean
 * }} data
 * @returns {Promise<{stokSebelum: string, stokSesudah: string}>}
 */
export async function catatMutasi(klien, data) {
  const [produk] = await klien
    .select({
      id: products.id,
      nama: products.nama,
      stok: products.stok,
      lacakStok: products.lacakStok,
      hargaBeli: products.hargaBeli,
    })
    .from(products)
    .where(eq(products.id, data.productId))
    .for('update')
    .limit(1);

  if (!produk) throw new NotFoundError('Produk tidak ditemukan.');
  if (!produk.lacakStok) {
    // Produk jasa / tanpa pelacakan stok tidak memiliki mutasi.
    return { stokSebelum: produk.stok, stokSesudah: produk.stok };
  }

  const stokSebelumMili = keMili(produk.stok);
  const perubahanMili = keMili(data.perubahan);
  const stokSesudahMili = stokSebelumMili + perubahanMili;

  const toko = await ambilToko();
  const izinkanMinus = data.izinkanMinus ?? toko.izinkanStokMinus;
  if (stokSesudahMili < 0 && !izinkanMinus) {
    throw new AppError(
      `Stok "${produk.nama}" tidak cukup. Tersedia ${produk.stok.replace(/\.000$/, '')}, diminta ${String(
        data.perubahan,
      ).replace(/^-/, '').replace(/\.000$/, '')}.`,
      { status: 409, kode: 'stok_tidak_cukup', fieldErrors: { stok: 'Stok tidak mencukupi' } },
    );
  }

  const stokSesudah = dariMili(stokSesudahMili);

  await klien.update(products).set({ stok: stokSesudah }).where(eq(products.id, produk.id));
  await klien.insert(stockMovements).values({
    productId: produk.id,
    jenis: data.jenis,
    perubahan: dariMili(perubahanMili),
    stokSebelum: dariMili(stokSebelumMili),
    stokSesudah,
    hargaSatuan: data.hargaSatuan ?? produk.hargaBeli ?? '0.00',
    referensiTipe: data.referensiTipe ?? null,
    referensiId: data.referensiId ?? null,
    catatan: data.catatan?.slice(0, 255) ?? null,
    userId: data.userId ?? null,
  });

  return { stokSebelum: dariMili(stokSebelumMili), stokSesudah };
}

/**
 * Penyesuaian stok manual (misalnya barang rusak atau salah hitung).
 * @param {{productId: number, stokBaru: string, alasan: string, pengguna: {id: number}, ip?: string}} data
 */
export async function sesuaikanStok(data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [produk] = await tx
      .select({ id: products.id, nama: products.nama, stok: products.stok, hargaBeli: products.hargaBeli })
      .from(products)
      .where(eq(products.id, data.productId))
      .for('update')
      .limit(1);

    if (!produk) throw new NotFoundError('Produk tidak ditemukan.');

    const selisihMili = keMili(data.stokBaru) - keMili(produk.stok);
    if (selisihMili === 0) {
      throw new AppError('Jumlah stok baru sama dengan stok saat ini, tidak ada yang perlu disesuaikan.');
    }

    const hasil = await catatMutasi(tx, {
      productId: produk.id,
      jenis: 'penyesuaian',
      perubahan: dariMili(selisihMili),
      hargaSatuan: produk.hargaBeli,
      referensiTipe: 'penyesuaian_manual',
      catatan: data.alasan,
      userId: data.pengguna.id,
      izinkanMinus: true,
    });

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'stok.sesuaikan',
      entitas: 'products',
      entitasId: produk.id,
      deskripsi: `Stok ${produk.nama} disesuaikan dari ${produk.stok} menjadi ${data.stokBaru}. Alasan: ${data.alasan}`,
      ip: data.ip,
    });

    return hasil;
  });
}

/**
 * Stock opname: mencatat stok fisik hasil hitung ulang.
 * @param {{items: Array<{productId: number, stokFisik: string}>, catatan?: string, pengguna: {id: number}, ip?: string}} data
 * @returns {Promise<{disesuaikan: number}>}
 */
export async function opnameStok(data) {
  const db = getDb();
  return db.transaction(async (tx) => {
    let disesuaikan = 0;
    for (const item of data.items) {
      const [produk] = await tx
        .select({ id: products.id, nama: products.nama, stok: products.stok, hargaBeli: products.hargaBeli })
        .from(products)
        .where(eq(products.id, item.productId))
        .for('update')
        .limit(1);
      if (!produk) continue;

      const selisihMili = keMili(item.stokFisik) - keMili(produk.stok);
      if (selisihMili === 0) continue;

      await catatMutasi(tx, {
        productId: produk.id,
        jenis: 'opname',
        perubahan: dariMili(selisihMili),
        hargaSatuan: produk.hargaBeli,
        referensiTipe: 'opname',
        catatan: data.catatan ?? 'Stock opname',
        userId: data.pengguna.id,
        izinkanMinus: true,
      });
      disesuaikan += 1;
    }

    await catatAktivitas(tx, {
      userId: data.pengguna.id,
      aksi: 'stok.opname',
      entitas: 'stock_movements',
      deskripsi: `Stock opname menyesuaikan ${disesuaikan} produk.`,
      ip: data.ip,
    });

    return { disesuaikan };
  });
}

/**
 * Riwayat mutasi stok dengan filter.
 * @param {{productId?: number, jenis?: string, dari?: Date, sampai?: Date, halaman?: number, perHalaman?: number}} filter
 */
export async function daftarMutasi(filter = {}) {
  const db = getDb();
  const halaman = Math.max(1, filter.halaman ?? 1);
  const perHalaman = Math.min(200, Math.max(10, filter.perHalaman ?? 40));

  const syarat = [];
  if (filter.productId) syarat.push(eq(stockMovements.productId, filter.productId));
  if (filter.jenis) syarat.push(eq(stockMovements.jenis, filter.jenis));
  if (filter.dari) syarat.push(gte(stockMovements.dibuatPada, filter.dari));
  if (filter.sampai) syarat.push(lte(stockMovements.dibuatPada, filter.sampai));
  const where = syarat.length ? and(...syarat) : undefined;

  const baris = await db
    .select({
      id: stockMovements.id,
      jenis: stockMovements.jenis,
      perubahan: stockMovements.perubahan,
      stokSebelum: stockMovements.stokSebelum,
      stokSesudah: stockMovements.stokSesudah,
      catatan: stockMovements.catatan,
      dibuatPada: stockMovements.dibuatPada,
      referensiTipe: stockMovements.referensiTipe,
      referensiId: stockMovements.referensiId,
      productId: stockMovements.productId,
      namaProduk: products.nama,
      satuan: units.kode,
      namaPengguna: sql`(SELECT nama FROM users WHERE users.id = ${stockMovements.userId})`,
    })
    .from(stockMovements)
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(where)
    .orderBy(desc(stockMovements.dibuatPada), desc(stockMovements.id))
    .limit(perHalaman)
    .offset((halaman - 1) * perHalaman);

  const [hitung] = await db
    .select({ total: sql`COUNT(*)`.mapWith(Number) })
    .from(stockMovements)
    .where(where);

  return { baris, total: hitung?.total ?? 0, halaman, perHalaman };
}

/**
 * Daftar produk yang dilacak stoknya, dipakai dropdown penyesuaian dan opname.
 * @param {{batas?: number}} opsi
 */
export async function daftarProdukUntukStok(opsi = {}) {
  return getDb()
    .select({
      id: products.id,
      nama: products.nama,
      sku: products.sku,
      stok: products.stok,
      stokMinimal: products.stokMinimal,
      satuan: units.kode,
    })
    .from(products)
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(and(eq(products.lacakStok, true), sql`${products.dihapusPada} IS NULL`))
    .orderBy(products.nama)
    .limit(Math.min(500, opsi.batas ?? 300));
}

/**
 * Ringkasan kondisi stok untuk halaman inventaris.
 */
export async function ringkasanStok() {
  const db = getDb();
  const [ringkasan] = await db
    .select({
      jumlahProduk: sql`COUNT(*)`.mapWith(Number),
      jumlahStokRendah: sql`SUM(CASE WHEN ${products.stok} <= ${products.stokMinimal} AND ${products.stok} > 0 THEN 1 ELSE 0 END)`.mapWith(
        Number,
      ),
      jumlahStokHabis: sql`SUM(CASE WHEN ${products.stok} <= 0 THEN 1 ELSE 0 END)`.mapWith(Number),
      nilaiStok: sql`COALESCE(SUM(${products.stok} * ${products.hargaBeli}), 0)`.mapWith(String),
      totalUnit: sql`COALESCE(SUM(${products.stok}), 0)`.mapWith(String),
    })
    .from(products)
    .where(and(eq(products.lacakStok, true), sql`${products.dihapusPada} IS NULL`));

  return {
    jumlahProduk: ringkasan?.jumlahProduk ?? 0,
    jumlahStokRendah: ringkasan?.jumlahStokRendah ?? 0,
    jumlahStokHabis: ringkasan?.jumlahStokHabis ?? 0,
    nilaiStokSen: keSen(ringkasan?.nilaiStok ?? '0'),
    totalUnit: ringkasan?.totalUnit ?? '0',
  };
}

/**
 * Daftar produk yang perlu segera dibeli ulang.
 * @param {number} batas
 */
export async function produkStokRendah(batas = 8) {
  const db = getDb();
  return db
    .select({
      id: products.id,
      nama: products.nama,
      stok: products.stok,
      stokMinimal: products.stokMinimal,
      satuan: units.kode,
    })
    .from(products)
    .leftJoin(units, eq(products.satuanDasarId, units.id))
    .where(
      and(
        eq(products.aktif, true),
        eq(products.lacakStok, true),
        sql`${products.dihapusPada} IS NULL`,
        sql`${products.stok} <= ${products.stokMinimal}`,
      ),
    )
    .orderBy(sql`${products.stok} ASC`)
    .limit(batas);
}

/**
 * Memeriksa apakah cache stok produk masih sama dengan total mutasi.
 * Dipakai halaman inventaris dan test integritas.
 *
 * @returns {Promise<Array<{id: number, nama: string, stokTercatat: string, stokMutasi: string}>>}
 */
export async function periksaKonsistensiStok() {
  const hasil = await getDb().execute(sql`
    SELECT p.id,
           p.nama,
           p.stok AS stok_tercatat,
           COALESCE(SUM(m.perubahan), 0) AS stok_mutasi
    FROM products p
    LEFT JOIN stock_movements m ON m.product_id = p.id
    WHERE p.lacak_stok = 1 AND p.dihapus_pada IS NULL
    GROUP BY p.id, p.nama, p.stok
    HAVING ABS(p.stok - COALESCE(SUM(m.perubahan), 0)) > 0.0005
  `);

  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    id: b.id,
    nama: b.nama,
    stokTercatat: String(b.stok_tercatat),
    stokMutasi: String(b.stok_mutasi),
  }));
}

/**
 * Valuasi stok per kategori untuk laporan inventaris.
 */
export async function valuasiStok() {
  const hasil = await getDb().execute(sql`
    SELECT COALESCE(c.nama, 'Tanpa kategori') AS kategori,
           COUNT(p.id) AS jumlah_produk,
           COALESCE(SUM(p.stok), 0) AS total_unit,
           COALESCE(SUM(p.stok * p.harga_beli), 0) AS nilai_modal,
           COALESCE(SUM(p.stok * p.harga_jual), 0) AS nilai_jual
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.lacak_stok = 1 AND p.dihapus_pada IS NULL
    GROUP BY c.nama
    ORDER BY nilai_modal DESC
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    kategori: b.kategori,
    jumlahProduk: Number(b.jumlah_produk),
    totalUnit: String(b.total_unit),
    nilaiModalSen: keSen(b.nilai_modal),
    nilaiJualSen: keSen(b.nilai_jual),
  }));
}

