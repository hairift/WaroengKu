/**
 * Izin akses berbasis peran.
 *
 * Izin diverifikasi di server pada setiap halaman dan setiap aksi. Menyembunyikan
 * tombol di UI hanya untuk kenyamanan, bukan untuk keamanan.
 */

export const IZIN = Object.freeze({
  KASIR_GUNAKAN: 'kasir.gunakan',
  PRODUK_LIHAT: 'produk.lihat',
  PRODUK_KELOLA: 'produk.kelola',
  // Mengganti foto produk saja, tanpa mengubah harga, stok, atau data lain.
  // Kasir boleh, supaya foto kartu di layar kasir bisa dilengkapi sendiri.
  PRODUK_FOTO: 'produk.foto',
  STOK_LIHAT: 'stok.lihat',
  STOK_KELOLA: 'stok.kelola',
  PEMBELIAN_LIHAT: 'pembelian.lihat',
  PEMBELIAN_KELOLA: 'pembelian.kelola',
  SUPPLIER_LIHAT: 'supplier.lihat',
  SUPPLIER_KELOLA: 'supplier.kelola',
  PELANGGAN_LIHAT: 'pelanggan.lihat',
  PELANGGAN_KELOLA: 'pelanggan.kelola',
  PIUTANG_LIHAT: 'piutang.lihat',
  PIUTANG_KELOLA: 'piutang.kelola',
  UTANG_LIHAT: 'utang.lihat',
  UTANG_KELOLA: 'utang.kelola',
  KEUANGAN_LIHAT: 'keuangan.lihat',
  KEUANGAN_KELOLA: 'keuangan.kelola',
  LAPORAN_LIHAT: 'laporan.lihat',
  LAPORAN_EKSPOR: 'laporan.ekspor',
  PENJUALAN_LIHAT: 'penjualan.lihat',
  PENJUALAN_BATAL: 'penjualan.batal',
  PENGGUNA_LIHAT: 'pengguna.lihat',
  PENGGUNA_KELOLA: 'pengguna.kelola',
  PENGATURAN_LIHAT: 'pengaturan.lihat',
  PENGATURAN_KELOLA: 'pengaturan.kelola',
  AUDIT_LIHAT: 'audit.lihat',
});

const SEMUA_IZIN = Object.values(IZIN);

/** Izin untuk peran kasir: cukup untuk melayani transaksi, tanpa data keuangan. */
const IZIN_KASIR = [
  IZIN.KASIR_GUNAKAN,
  IZIN.PRODUK_LIHAT,
  IZIN.PRODUK_FOTO,
  IZIN.STOK_LIHAT,
  IZIN.PELANGGAN_LIHAT,
  IZIN.PELANGGAN_KELOLA,
  IZIN.PENJUALAN_LIHAT,
  IZIN.PIUTANG_LIHAT,
  IZIN.LAPORAN_LIHAT,
];

/** Izin untuk admin: operasional penuh, tetapi bukan konfigurasi pemilik. */
const IZIN_ADMIN = SEMUA_IZIN.filter(
  (izin) => ![IZIN.PENGGUNA_KELOLA, IZIN.PENGATURAN_KELOLA].includes(izin),
);

export const IZIN_PERAN = Object.freeze({
  owner: SEMUA_IZIN,
  admin: IZIN_ADMIN,
  kasir: IZIN_KASIR,
});

export const LABEL_PERAN = Object.freeze({
  owner: 'Pemilik',
  admin: 'Admin',
  kasir: 'Kasir',
});

/**
 * Memeriksa apakah sebuah peran memiliki izin tertentu.
 * @param {string} peran
 * @param {string} izin
 * @returns {boolean}
 */
export function punyaIzin(peran, izin) {
  const daftar = IZIN_PERAN[peran];
  if (!daftar) return false;
  return daftar.includes(izin);
}

/**
 * Memeriksa apakah peran memiliki salah satu dari beberapa izin.
 * @param {string} peran
 * @param {string[]} daftarIzin
 * @returns {boolean}
 */
export function punyaSalahSatuIzin(peran, daftarIzin) {
  return daftarIzin.some((izin) => punyaIzin(peran, izin));
}
