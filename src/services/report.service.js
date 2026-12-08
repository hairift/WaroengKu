import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { sales, saleItems, products, categories, users, returns, returnItems, expenses, expenseCategories } from '../db/schema.js';
import { keSen } from '../lib/money.js';
import { akhirHariJakarta, awalHariJakarta } from '../lib/dates.js';

/**
 * Service laporan.
 *
 * Asumsi perhitungan yang dipakai (dijelaskan juga di docs/features.md):
 * - Omzet = total nota penjualan berstatus selesai, dikurangi nilai retur penjualan.
 * - HPP memakai harga beli rata-rata bergerak yang tersimpan pada produk saat
 *   transaksi terjadi (snapshot di sale_items.harga_beli_satuan).
 * - Laba kotor = omzet bersih - HPP bersih.
 * - Laba bersih estimasi = laba kotor - pengeluaran operasional pada periode yang sama.
 * - Pembayaran utang supplier dan pembayaran piutang pelanggan TIDAK dihitung
 *   sebagai pengeluaran/pemasukan baru karena bukan transaksi baru.
 */

const zona = sql.raw("'+00:00'");
const zonaJakarta = sql.raw("'+07:00'");

/**
 * Ringkasan penjualan pada periode tertentu.
 * @param {{dari: string, sampai: string}} periode
 */
export async function ringkasanPenjualan(periode) {
  const db = getDb();
  const dari = awalHariJakarta(periode.dari);
  const sampai = akhirHariJakarta(periode.sampai);

  const [utama] = await db
    .select({
      jumlahTransaksi: sql`COUNT(*)`.mapWith(Number),
      omzet: sql`COALESCE(SUM(${sales.total}), 0)`.mapWith(String),
      hpp: sql`COALESCE(SUM(${sales.totalHpp}), 0)`.mapWith(String),
      diskon: sql`COALESCE(SUM(${sales.diskon}), 0)`.mapWith(String),
      belumLunas: sql`COALESCE(SUM(${sales.sisaTagihan}), 0)`.mapWith(String),
    })
    .from(sales)
    .where(and(eq(sales.status, 'selesai'), gte(sales.tanggal, dari), lte(sales.tanggal, sampai)));

  const [retur] = await db
    .select({
      jumlah: sql`COUNT(*)`.mapWith(Number),
      nilai: sql`COALESCE(SUM(${returns.total}), 0)`.mapWith(String),
    })
    .from(returns)
    .where(and(eq(returns.jenis, 'penjualan'), gte(returns.dibuatPada, dari), lte(returns.dibuatPada, sampai)));

  const omzetSen = keSen(utama?.omzet ?? '0');
  const returSen = keSen(retur?.nilai ?? '0');
  const hppSen = keSen(utama?.hpp ?? '0');

  return {
    jumlahTransaksi: utama?.jumlahTransaksi ?? 0,
    omzetSen,
    returSen,
    omzetBersihSen: omzetSen - returSen,
    hppSen,
    labaKotorSen: omzetSen - returSen - hppSen,
    diskonSen: keSen(utama?.diskon ?? '0'),
    belumTertagihSen: keSen(utama?.belumLunas ?? '0'),
    rataRataTransaksiSen: utama?.jumlahTransaksi ? Math.round(omzetSen / utama.jumlahTransaksi) : 0,
  };
}

/**
 * Deret penjualan harian untuk grafik.
 * @param {{dari: string, sampai: string}} periode
 */
export async function deretPenjualanHarian(periode) {
  const hasil = await getDb().execute(sql`
    SELECT DATE(CONVERT_TZ(tanggal, ${zona}, ${zonaJakarta})) AS tanggal,
           COUNT(*) AS jumlah,
           COALESCE(SUM(total), 0) AS omzet,
           COALESCE(SUM(total_hpp), 0) AS hpp
    FROM sales
    WHERE status = 'selesai'
      AND tanggal BETWEEN ${awalHariJakarta(periode.dari)} AND ${akhirHariJakarta(periode.sampai)}
    GROUP BY DATE(CONVERT_TZ(tanggal, ${zona}, ${zonaJakarta}))
    ORDER BY tanggal ASC
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;

  return (baris ?? []).map((b) => ({
    tanggal: typeof b.tanggal === 'string' ? b.tanggal : b.tanggal?.toISOString?.().slice(0, 10),
    jumlah: Number(b.jumlah),
    omzetSen: keSen(b.omzet),
    hppSen: keSen(b.hpp),
    labaKotorSen: keSen(b.omzet) - keSen(b.hpp),
  }));
}

/**
 * Produk terlaris berdasarkan jumlah terjual.
 * @param {{dari: string, sampai: string, batas?: number}} filter
 */
export async function produkTerlaris(filter) {
  const hasil = await getDb().execute(sql`
    SELECT si.product_id,
           si.nama_produk,
           SUM(si.qty_dasar) AS total_qty,
           SUM(si.total_baris) AS total_omzet,
           SUM(si.qty_dasar * si.harga_beli_satuan) AS total_hpp,
           COUNT(DISTINCT si.sale_id) AS jumlah_transaksi
    FROM sale_items si
    INNER JOIN sales s ON s.id = si.sale_id
    WHERE s.status = 'selesai'
      AND s.tanggal BETWEEN ${awalHariJakarta(filter.dari)} AND ${akhirHariJakarta(filter.sampai)}
    GROUP BY si.product_id, si.nama_produk
    ORDER BY total_qty DESC
    LIMIT ${Number(filter.batas ?? 10)}
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    productId: b.product_id,
    nama: b.nama_produk,
    totalQty: String(b.total_qty),
    omzetSen: keSen(b.total_omzet),
    hppSen: keSen(b.total_hpp),
    labaSen: keSen(b.total_omzet) - keSen(b.total_hpp),
    jumlahTransaksi: Number(b.jumlah_transaksi),
  }));
}

/**
 * Produk yang paling lambat terjual (termasuk yang tidak terjual sama sekali).
 * @param {{dari: string, sampai: string, batas?: number}} filter
 */
export async function produkKurangLaku(filter) {
  const hasil = await getDb().execute(sql`
    SELECT p.id, p.nama, p.stok, p.harga_jual,
           COALESCE(SUM(si.qty_dasar), 0) AS total_qty
    FROM products p
    LEFT JOIN sale_items si ON si.product_id = p.id
    LEFT JOIN sales s ON s.id = si.sale_id
      AND s.status = 'selesai'
      AND s.tanggal BETWEEN ${awalHariJakarta(filter.dari)} AND ${akhirHariJakarta(filter.sampai)}
    WHERE p.dihapus_pada IS NULL AND p.aktif = 1
    GROUP BY p.id, p.nama, p.stok, p.harga_jual
    ORDER BY total_qty ASC, p.nama ASC
    LIMIT ${Number(filter.batas ?? 10)}
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    id: b.id,
    nama: b.nama,
    stok: String(b.stok),
    hargaJualSen: keSen(b.harga_jual),
    totalQty: String(b.total_qty),
  }));
}

/**
 * Laporan laba rugi sederhana.
 * @param {{dari: string, sampai: string}} periode
 */
export async function labaRugi(periode) {
  const db = getDb();
  const ringkasan = await ringkasanPenjualan(periode);

  const perKategori = await db
    .select({
      nama: sql`COALESCE(${expenseCategories.nama}, 'Tanpa kategori')`,
      total: sql`COALESCE(SUM(${expenses.jumlah}), 0)`.mapWith(String),
    })
    .from(expenses)
    .leftJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
    .where(and(gte(expenses.tanggal, periode.dari), lte(expenses.tanggal, periode.sampai)))
    .groupBy(sql`COALESCE(${expenseCategories.nama}, 'Tanpa kategori')`)
    .orderBy(desc(sql`COALESCE(SUM(${expenses.jumlah}), 0)`));

  const pengeluaranSen = perKategori.reduce((total, k) => total + keSen(k.total), 0);
  const labaBersihSen = ringkasan.labaKotorSen - pengeluaranSen;

  return {
    ...ringkasan,
    pengeluaran: perKategori.map((k) => ({ nama: k.nama, totalSen: keSen(k.total) })),
    totalPengeluaranSen: pengeluaranSen,
    labaBersihSen,
    marginKotorPersen: ringkasan.omzetBersihSen > 0 ? (ringkasan.labaKotorSen / ringkasan.omzetBersihSen) * 100 : 0,
    marginBersihPersen: ringkasan.omzetBersihSen > 0 ? (labaBersihSen / ringkasan.omzetBersihSen) * 100 : 0,
  };
}

/**
 * Performa kasir pada periode tertentu.
 * @param {{dari: string, sampai: string}} periode
 */
export async function performaKasir(periode) {
  return getDb()
    .select({
      userId: sales.userId,
      nama: users.nama,
      jumlahTransaksi: sql`COUNT(*)`.mapWith(Number),
      omzet: sql`COALESCE(SUM(${sales.total}), 0)`.mapWith(String),
      rataRata: sql`COALESCE(AVG(${sales.total}), 0)`.mapWith(String),
    })
    .from(sales)
    .leftJoin(users, eq(sales.userId, users.id))
    .where(
      and(
        eq(sales.status, 'selesai'),
        gte(sales.tanggal, awalHariJakarta(periode.dari)),
        lte(sales.tanggal, akhirHariJakarta(periode.sampai)),
      ),
    )
    .groupBy(sales.userId, users.nama)
    .orderBy(desc(sql`COALESCE(SUM(${sales.total}), 0)`));
}

/**
 * Rekap penjualan per metode pembayaran.
 * @param {{dari: string, sampai: string}} periode
 */
export async function penjualanPerMetode(periode) {
  return getDb()
    .select({
      metode: sales.metodePembayaran,
      jumlah: sql`COUNT(*)`.mapWith(Number),
      total: sql`COALESCE(SUM(${sales.total}), 0)`.mapWith(String),
    })
    .from(sales)
    .where(
      and(
        eq(sales.status, 'selesai'),
        gte(sales.tanggal, awalHariJakarta(periode.dari)),
        lte(sales.tanggal, akhirHariJakarta(periode.sampai)),
      ),
    )
    .groupBy(sales.metodePembayaran);
}

/**
 * Rekap penjualan per kategori produk.
 * @param {{dari: string, sampai: string}} periode
 */
export async function penjualanPerKategori(periode) {
  const hasil = await getDb().execute(sql`
    SELECT COALESCE(c.nama, 'Tanpa kategori') AS kategori,
           COALESCE(SUM(si.total_baris), 0) AS omzet,
           COALESCE(SUM(si.qty_dasar), 0) AS qty
    FROM sale_items si
    INNER JOIN sales s ON s.id = si.sale_id
    LEFT JOIN products p ON p.id = si.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE s.status = 'selesai'
      AND s.tanggal BETWEEN ${awalHariJakarta(periode.dari)} AND ${akhirHariJakarta(periode.sampai)}
    GROUP BY COALESCE(c.nama, 'Tanpa kategori')
    ORDER BY omzet DESC
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    kategori: b.kategori,
    omzetSen: keSen(b.omzet),
    qty: String(b.qty),
  }));
}

/**
 * Data detail penjualan untuk ekspor CSV.
 * @param {{dari: string, sampai: string}} periode
 */
export async function dataEksporPenjualan(periode) {
  return getDb()
    .select({
      nomor_nota: sales.nomorNota,
      tanggal: sales.tanggal,
      kasir: users.nama,
      total: sales.total,
      dibayar: sales.dibayar,
      sisa: sales.sisaTagihan,
      metode: sales.metodePembayaran,
      status: sales.status,
    })
    .from(sales)
    .leftJoin(users, eq(sales.userId, users.id))
    .where(and(gte(sales.tanggal, awalHariJakarta(periode.dari)), lte(sales.tanggal, akhirHariJakarta(periode.sampai))))
    .orderBy(desc(sales.tanggal));
}

/**
 * Data detail item terjual untuk ekspor CSV.
 * @param {{dari: string, sampai: string}} periode
 */
export async function dataEksporItemPenjualan(periode) {
  const hasil = await getDb().execute(sql`
    SELECT s.nomor_nota, s.tanggal, si.nama_produk, si.qty, si.satuan,
           si.harga_satuan, si.diskon, si.total_baris
    FROM sale_items si
    INNER JOIN sales s ON s.id = si.sale_id
    WHERE s.status = 'selesai'
      AND s.tanggal BETWEEN ${awalHariJakarta(periode.dari)} AND ${akhirHariJakarta(periode.sampai)}
    ORDER BY s.tanggal DESC
  `);
  const baris = Array.isArray(hasil) ? hasil[0] : hasil;
  return (baris ?? []).map((b) => ({
    nomor_nota: b.nomor_nota,
    tanggal: b.tanggal,
    nama_produk: b.nama_produk,
    qty: String(b.qty),
    satuan: b.satuan,
    harga_satuan: b.harga_satuan,
    diskon: b.diskon,
    total: b.total_baris,
  }));
}

export { saleItems, products, categories, returnItems };
