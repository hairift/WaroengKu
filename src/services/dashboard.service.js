import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { sales, customers, products } from '../db/schema.js';
import { rentangPeriode, geserTanggal, hariIniJakarta } from '../lib/dates.js';
import { ringkasanPenjualan, deretPenjualanHarian, produkTerlaris } from './report.service.js';
import { totalPengeluaranPeriode, totalSaldoKas } from './finance.service.js';
import { ringkasanPiutang } from './customer.service.js';
import { daftarUtang } from './purchase.service.js';
import { produkStokRendah } from './inventory.service.js';

/** Preset periode yang didukung dashboard. */
export const PRESET_DASHBOARD = ['hari_ini', '7_hari', '30_hari', 'bulan_ini'];

/**
 * Menghitung periode pembanding (sama panjang, tepat sebelum periode utama)
 * agar indikator naik/turun punya dasar yang adil.
 * @param {{dari: string, sampai: string}} periode
 */
function periodePembanding(periode) {
  const jumlahHari =
    Math.round(
      (new Date(`${periode.sampai}T00:00:00+07:00`) - new Date(`${periode.dari}T00:00:00+07:00`)) / 86_400_000,
    ) + 1;
  const sampai = geserTanggal(periode.dari, -1);
  const dari = geserTanggal(sampai, -(jumlahHari - 1));
  return { dari, sampai };
}

/**
 * Data ringkasan dashboard untuk periode tertentu.
 *
 * Semua angka berasal dari database. Tidak ada angka contoh atau statistik statis.
 *
 * @param {string} preset salah satu dari PRESET_DASHBOARD
 */
export async function dataDashboard(preset = 'hari_ini') {
  const presetAman = PRESET_DASHBOARD.includes(preset) ? preset : 'hari_ini';
  const periode = rentangPeriode(presetAman);
  const pembanding = periodePembanding(periode);
  const hariIni = hariIniJakarta();

  const [ringkasan, sebelumnya, pengeluaranSen, saldoKasSen, piutang, utang, stokRendah, terlaris, deret] =
    await Promise.all([
      ringkasanPenjualan(periode),
      ringkasanPenjualan(pembanding),
      totalPengeluaranPeriode(periode),
      totalSaldoKas(),
      ringkasanPiutang(),
      daftarUtang({ status: 'belum_bayar' }),
      produkStokRendah(6),
      produkTerlaris({ ...periode, batas: 5 }),
      deretPenjualanHarian(
        presetAman === 'hari_ini' ? { dari: geserTanggal(hariIni, -13), sampai: hariIni } : periode,
      ),
    ]);

  const db = getDb();
  const [stokHabis] = await db
    .select({ jumlah: sql`COUNT(*)`.mapWith(Number) })
    .from(products)
    .where(and(eq(products.aktif, true), eq(products.lacakStok, true), sql`${products.stok} <= 0`));

  const transaksiTerakhir = await db
    .select({
      id: sales.id,
      nomorNota: sales.nomorNota,
      tanggal: sales.tanggal,
      total: sales.total,
      statusPembayaran: sales.statusPembayaran,
      metodePembayaran: sales.metodePembayaran,
      namaPelanggan: customers.nama,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(eq(sales.status, 'selesai'))
    .orderBy(desc(sales.tanggal), desc(sales.id))
    .limit(6);

  const [jumlahPelanggan] = await db
    .select({ jumlah: sql`COUNT(*)`.mapWith(Number) })
    .from(customers)
    .where(sql`${customers.dihapusPada} IS NULL`);

  const selisihOmzetSen = ringkasan.omzetSen - sebelumnya.omzetSen;
  const persenPerubahan =
    sebelumnya.omzetSen > 0 ? (selisihOmzetSen / sebelumnya.omzetSen) * 100 : null;

  return {
    preset: presetAman,
    periode,
    pembanding,
    hariIni,
    ringkasan,
    sebelumnya,
    selisihOmzetSen,
    persenPerubahan,
    pengeluaranSen,
    labaBersihSen: ringkasan.labaKotorSen - pengeluaranSen,
    saldoKasSen,
    piutang,
    utang: { totalSisaSen: utang.totalSisaSen, jumlah: utang.jumlahBelumLunas },
    stokRendah,
    jumlahStokHabis: stokHabis?.jumlah ?? 0,
    produkTerlaris: terlaris,
    deretPenjualan: deret,
    transaksiTerakhir,
    jumlahPelanggan: jumlahPelanggan?.jumlah ?? 0,
  };
}

export { hariIniJakarta };
