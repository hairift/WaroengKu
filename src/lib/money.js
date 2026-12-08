/**
 * Utilitas uang.
 *
 * Semua perhitungan uang dilakukan dalam satuan sen (integer) agar tidak
 * terkena galat pembulatan floating point. Nilai dari database berupa string
 * DECIMAL, nilai dari form berupa string, dan keduanya diubah ke sen lebih dulu
 * sebelum dihitung.
 */

export class MoneyError extends Error {
  constructor(pesan) {
    super(pesan);
    this.name = 'MoneyError';
  }
}

/**
 * Mengubah nilai uang (string DECIMAL, number, atau null) menjadi sen (integer).
 * Pembulatan memakai half-up pada digit desimal ketiga.
 *
 * @param {string|number|null|undefined} nilai
 * @returns {number} jumlah sen
 */
export function keSen(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return 0;
  if (typeof nilai === 'number') {
    if (!Number.isFinite(nilai)) throw new MoneyError(`Nilai uang tidak valid: ${nilai}`);
    nilai = nilai.toFixed(4);
  }
  const teks = String(nilai).trim().replace(/\s/g, '');
  const cocok = /^(-)?(\d*)(?:\.(\d*))?$/.exec(teks);
  if (!cocok) throw new MoneyError(`Nilai uang tidak valid: ${nilai}`);
  const negatif = cocok[1] === '-';
  const bulat = cocok[2] === '' ? '0' : cocok[2];
  const pecahan = (cocok[3] ?? '').padEnd(3, '0');
  let sen = Number(bulat) * 100 + Number(pecahan.slice(0, 2));
  if (Number(pecahan[2] ?? '0') >= 5) sen += 1;
  return negatif ? -sen : sen;
}

/**
 * Mengubah sen menjadi string DECIMAL dua desimal untuk disimpan ke database.
 * @param {number} sen
 * @returns {string}
 */
export function dariSen(sen) {
  if (!Number.isInteger(sen)) throw new MoneyError(`Sen harus bilangan bulat: ${sen}`);
  const negatif = sen < 0;
  const absolut = Math.abs(sen);
  const bulat = Math.floor(absolut / 100);
  const pecahan = String(absolut % 100).padStart(2, '0');
  return `${negatif ? '-' : ''}${bulat}.${pecahan}`;
}

/**
 * Mengubah kuantitas (string DECIMAL 3 desimal) menjadi bilangan bulat per seribu.
 * @param {string|number|null|undefined} nilai
 * @returns {number}
 */
export function keMili(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return 0;
  if (typeof nilai === 'number') nilai = nilai.toFixed(4);
  const teks = String(nilai).trim();
  const cocok = /^(-)?(\d*)(?:\.(\d*))?$/.exec(teks);
  if (!cocok) throw new MoneyError(`Kuantitas tidak valid: ${nilai}`);
  const negatif = cocok[1] === '-';
  const bulat = cocok[2] === '' ? '0' : cocok[2];
  const pecahan = (cocok[3] ?? '').padEnd(4, '0');
  let mili = Number(bulat) * 1000 + Number(pecahan.slice(0, 3));
  if (Number(pecahan[3] ?? '0') >= 5) mili += 1;
  return negatif ? -mili : mili;
}

/**
 * Mengubah mili-kuantitas menjadi string DECIMAL tiga desimal.
 * @param {number} mili
 * @returns {string}
 */
export function dariMili(mili) {
  if (!Number.isInteger(mili)) throw new MoneyError(`Kuantitas harus bilangan bulat: ${mili}`);
  const negatif = mili < 0;
  const absolut = Math.abs(mili);
  const bulat = Math.floor(absolut / 1000);
  const pecahan = String(absolut % 1000).padStart(3, '0');
  return `${negatif ? '-' : ''}${bulat}.${pecahan}`;
}

/**
 * Mengalikan kuantitas dengan harga satuan, menghasilkan sen (dibulatkan half-up).
 * @param {string|number} qty
 * @param {string|number} hargaSatuan nilai uang
 * @returns {number} sen
 */
export function kaliUang(qty, hargaSatuan) {
  const mili = keMili(qty);
  const sen = keSen(hargaSatuan);
  const hasil = (mili * sen) / 1000;
  return Math.round(hasil);
}

/**
 * Menjumlahkan sekumpulan nilai uang.
 * @param {Array<string|number>} daftar
 * @returns {number} sen
 */
export function jumlahSen(daftar) {
  return daftar.reduce((total, nilai) => total + keSen(nilai), 0);
}

const formatterRupiah = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const formatterRupiahPecahan = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Memformat sen menjadi teks rupiah, contoh: 1250000 -> "Rp 12.500".
 * Desimal hanya ditampilkan bila memang ada.
 * @param {number|string} nilai sen atau nilai DECIMAL
 * @param {{denganSimbol?: boolean}} opsi
 * @returns {string}
 */
export function formatRupiah(nilai, opsi = {}) {
  const sen = Number.isInteger(nilai) ? nilai : keSen(nilai);
  // Rupiah tidak memakai sen dalam praktik sehari-hari, jadi nilai dibulatkan
  // ke rupiah penuh. Gunakan { pecahan: true } bila pecahan memang perlu tampil
  // (misalnya pada perhitungan pajak atau rata-rata).
  const adaPecahan = opsi.pecahan === true && sen % 100 !== 0;
  const angka = (adaPecahan ? formatterRupiahPecahan : formatterRupiah).format(Math.abs(sen) / 100);
  const tanda = sen < 0 ? '-' : '';
  const simbol = opsi.denganSimbol === false ? '' : 'Rp ';
  return `${tanda}${simbol}${angka}`;
}

/**
 * Memformat kuantitas agar nol di belakang koma tidak mengganggu pembacaan.
 * @param {string|number} nilai
 * @returns {string}
 */
export function formatQty(nilai) {
  const mili = keMili(nilai);
  const bulat = Math.trunc(mili / 1000);
  const pecahan = Math.abs(mili % 1000);
  if (pecahan === 0) return String(bulat);
  return `${bulat},${String(pecahan).padStart(3, '0').replace(/0+$/, '')}`;
}

/**
 * Menghitung persentase diskon dari nominal, dibatasi 0..100.
 * @param {number} nominalSen
 * @param {number} dasarSen
 * @returns {number}
 */
export function persenDiskon(nominalSen, dasarSen) {
  if (dasarSen <= 0) return 0;
  return Math.min(100, Math.max(0, (nominalSen / dasarSen) * 100));
}

/**
 * Menghitung margin keuntungan dalam persen dari harga jual.
 * @param {string|number} hargaBeli
 * @param {string|number} hargaJual
 * @returns {number}
 */
export function marginPersen(hargaBeli, hargaJual) {
  const jual = keSen(hargaJual);
  if (jual <= 0) return 0;
  return ((jual - keSen(hargaBeli)) / jual) * 100;
}
