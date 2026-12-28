/**
 * Inisial nama produk untuk pengganti foto.
 *
 * Dipakai saat produk belum punya foto: kartu produk menampilkan satu atau dua
 * huruf dari namanya, bukan ikon atau gambar pinjaman. Aturannya:
 *
 * - Ambil huruf pertama dari dua kata pertama yang berawalan huruf.
 *   "Indomie Goreng" -> "IG", "Beng-Beng" -> "BB", "Aqua 600ml" -> "AQ".
 * - Bila hanya ada satu kata, ambil dua huruf pertamanya.
 *   "Indomie" -> "IN".
 * - Nama kosong atau tanpa huruf menghasilkan string kosong, supaya pemanggil
 *   bisa memutuskan sendiri cadangan yang dipakai.
 *
 * @param {string|null|undefined} nama
 * @returns {string}
 */
export function inisialProduk(nama) {
  const kata = String(nama ?? '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((k) => /^[A-Za-z]/.test(k));

  if (kata.length === 0) return '';
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return `${kata[0][0]}${kata[1][0]}`.toUpperCase();
}
