/**
 * Foto templat produk.
 *
 * Produk yang belum punya foto sendiri memakai gambar templat bergaya foto produk
 * supaya kartu di kasir tidak kosong. Gambar templat adalah ilustrasi orisinal
 * proyek ini (dibuat oleh scripts/render-foto-templat.mjs), bukan foto kemasan
 * merek pihak ketiga. Pemilik atau kasir tetap bisa menggantinya dengan foto
 * barang sendiri kapan saja.
 */

/** Folder penyimpanan gambar templat (relatif dari akar situs). */
export const FOLDER_TEMPLAT = '/gambar/templat';

/** Templat bawaan untuk produk yang tidak dikenali. */
export const TEMPLAT_UMUM = `${FOLDER_TEMPLAT}/produk.svg`;

/**
 * Daftar templat yang tersedia, dipakai pemilih templat di form produk.
 * @type {{kode: string, label: string, berkas: string}[]}
 */
export const DAFTAR_TEMPLAT = Object.freeze(
  [
    ['indomie-goreng', 'Mie goreng'],
    ['indomie-kuah', 'Mie kuah'],
    ['beng-beng', 'Wafer / biskuit'],
    ['chitato', 'Keripik / snack'],
    ['taro', 'Snack lain'],
    ['aqua', 'Air mineral'],
    ['teh-botol', 'Teh botol'],
    ['kopi-sachet', 'Kopi sachet'],
    ['ultra-milk', 'Susu kotak'],
    ['beras', 'Beras'],
    ['telur', 'Telur'],
    ['gula', 'Gula'],
    ['minyak-goreng', 'Minyak goreng'],
    ['sabun', 'Sabun'],
    ['shampo', 'Shampo'],
    ['lpg', 'Gas LPG'],
    ['galon', 'Galon air'],
    ['tissue', 'Tisu'],
    ['produk', 'Umum'],
  ].map(([kode, label]) => Object.freeze({ kode, label, berkas: `${FOLDER_TEMPLAT}/${kode}.svg` })),
);

/**
 * Aturan tebakan templat dari nama produk. Urutan menentukan: aturan yang lebih
 * khas diletakkan lebih dulu.
 */
const ATURAN = [
  [/indomie.*(kuah|ayam|kari|soto|kaldu)|mie\s*kuah|mi\s*kuah/, 'indomie-kuah'],
  [/indomie|mie\s*goreng|mi\s*goreng|pop\s*mie|supermi|sarimi|sedap/, 'indomie-goreng'],
  [/beng[\s-]?beng|wafer|oreo|biskuit|bikuit|good\s*day|crispy/, 'beng-beng'],
  [/chitato|chips|keripik|kerupuk|pilus|qtela|lay'?s/, 'chitato'],
  [/taro|snack|makaroni|cheetos|jajan/, 'taro'],
  [/aqua|air\s*mineral|le minerale|cleo|nestle\s*pure/, 'aqua'],
  [/teh\s*botol|sosro|teh\s*kotak|teh\s*pucuk|teh\s*gelas|icha/, 'teh-botol'],
  [/kopi|kapal\s*api|good\s*day\s*sachet|abc\s*kopi|luwak|torabika/, 'kopi-sachet'],
  [/ultra|susu\s*(kotak|uht|coklat|putih)?|bear\s*brand|dancow|frisian/, 'ultra-milk'],
  [/beras|ketan/, 'beras'],
  [/telur/, 'telur'],
  [/gula/, 'gula'],
  [/minyak|santan|margarin|mentega/, 'minyak-goreng'],
  [/sabun|lifebuoy|dettol|nuvo|biore|mandi/, 'sabun'],
  [/shampo|sampo|sunsilk|pantene|clear|head\s*&?\s*shoulders|lifebuoy\s*hair/, 'shampo'],
  [/lpg|gas\s*(3|5|12)?\s*kg|tabung\s*gas|elpiji/, 'lpg'],
  [/galon|air\s*isi\s*ulang/, 'galon'],
  [/tisu|tissue|paseo|nice\s*tissue|pascoe/, 'tissue'],
];

/** Kode templat yang benar-benar berkasnya ada. */
const KODE_ADA = new Set(DAFTAR_TEMPLAT.map((t) => t.kode));

/**
 * Cadangan terakhir: kategori ke templat. Dipakai hanya bila nama produk tidak
 * dikenali, supaya produk di kategori yang sama tetap bergambar pantas.
 */
const ATURAN_KATEGORI = [
  [/minuman/, 'aqua'],
  [/mie|mi\b/, 'indomie-goreng'],
  [/makanan ringan|snack|jajan/, 'taro'],
  [/sembako|bahan pokok/, 'beras'],
  [/mandi|kebersihan/, 'sabun'],
  [/rumah|rumah tangga/, 'tissue'],
];

/**
 * Menebak foto templat yang cocok untuk sebuah produk dari nama dan kategorinya.
 *
 * Nama produk diutamakan karena lebih khas. Kategori hanya dipakai bila nama
 * tidak dikenali sama sekali.
 *
 * @param {string} nama
 * @param {string} [kategori]
 * @returns {string} path publik ke gambar templat, atau templat umum.
 */
export function tebakTemplat(nama, kategori = '') {
  const teksNama = String(nama ?? '').toLowerCase();
  for (const [pola, kode] of ATURAN) {
    if (pola.test(teksNama) && KODE_ADA.has(kode)) return `${FOLDER_TEMPLAT}/${kode}.svg`;
  }

  const teksKategori = String(kategori ?? '').toLowerCase();
  for (const [pola, kode] of ATURAN_KATEGORI) {
    if (pola.test(teksKategori) && KODE_ADA.has(kode)) return `${FOLDER_TEMPLAT}/${kode}.svg`;
  }

  return TEMPLAT_UMUM;
}

/**
 * Foto yang ditampilkan untuk sebuah produk: foto unggahan bila ada, kalau
 * tidak ada foto templat.
 *
 * @param {{fotoPath?: string|null, nama?: string, namaKategori?: string|null}} produk
 * @returns {string}
 */
export function fotoTampil(produk) {
  if (produk?.fotoPath) return produk.fotoPath;
  return tebakTemplat(produk?.nama, produk?.namaKategori ?? '');
}
