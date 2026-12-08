import { IZIN } from './permissions.js';

/**
 * Struktur menu navigasi aplikasi.
 *
 * `izin` kosong berarti semua pengguna yang sudah login boleh melihat.
 * Menu tetap disaring di server; menyembunyikan menu bukan pengganti
 * pemeriksaan izin pada halaman dan aksi.
 */
export const NAVIGASI = [
  {
    judul: 'Operasional',
    item: [
      { label: 'Dashboard', href: '/app', ikon: 'layout-dashboard', izin: [] },
      { label: 'Kasir', href: '/app/kasir', ikon: 'shopping-cart', izin: [IZIN.KASIR_GUNAKAN] },
      { label: 'Riwayat Penjualan', href: '/app/penjualan', ikon: 'receipt-text', izin: [IZIN.PENJUALAN_LIHAT] },
    ],
  },
  {
    judul: 'Produk & Stok',
    item: [
      { label: 'Produk', href: '/app/produk', ikon: 'package', izin: [IZIN.PRODUK_LIHAT] },
      { label: 'Stok & Mutasi', href: '/app/stok', ikon: 'boxes', izin: [IZIN.STOK_LIHAT] },
    ],
  },
  {
    judul: 'Pembelian',
    item: [
      { label: 'Pembelian', href: '/app/pembelian', ikon: 'truck', izin: [IZIN.PEMBELIAN_LIHAT] },
      { label: 'Supplier', href: '/app/supplier', ikon: 'building-2', izin: [IZIN.SUPPLIER_LIHAT] },
      { label: 'Utang Supplier', href: '/app/utang', ikon: 'hand-coins', izin: [IZIN.UTANG_LIHAT] },
    ],
  },
  {
    judul: 'Pelanggan',
    item: [
      { label: 'Pelanggan', href: '/app/pelanggan', ikon: 'users', izin: [IZIN.PELANGGAN_LIHAT] },
      { label: 'Piutang', href: '/app/piutang', ikon: 'notebook-pen', izin: [IZIN.PIUTANG_LIHAT] },
    ],
  },
  {
    judul: 'Keuangan',
    item: [
      { label: 'Kas & Pengeluaran', href: '/app/keuangan', ikon: 'wallet', izin: [IZIN.KEUANGAN_LIHAT] },
      { label: 'Laporan', href: '/app/laporan', ikon: 'bar-chart-3', izin: [IZIN.LAPORAN_LIHAT] },
    ],
  },
  {
    judul: 'Sistem',
    item: [
      { label: 'Pengguna', href: '/app/pengguna', ikon: 'shield-check', izin: [IZIN.PENGGUNA_LIHAT] },
      { label: 'Pengaturan', href: '/app/pengaturan', ikon: 'settings', izin: [IZIN.PENGATURAN_LIHAT] },
      { label: 'Log Aktivitas', href: '/app/audit', ikon: 'scroll-text', izin: [IZIN.AUDIT_LIHAT] },
    ],
  },
];

/**
 * Menyaring menu sesuai izin pengguna.
 * @param {string} peran
 * @param {(peran: string, izin: string) => boolean} punyaIzin
 */
export function navigasiUntuk(peran, punyaIzin) {
  return NAVIGASI.map((kelompok) => ({
    ...kelompok,
    item: kelompok.item.filter((menu) => menu.izin.length === 0 || menu.izin.some((izin) => punyaIzin(peran, izin))),
  })).filter((kelompok) => kelompok.item.length > 0);
}
