import { asc, eq } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { cashAccounts, shops } from '../db/schema.js';
import { AppError } from '../lib/errors.js';

/** Nilai bawaan bila tabel shops belum diisi (misalnya sebelum seed). */
const TOKO_BAWAAN = {
  id: 1,
  nama: 'WaroengKu',
  alamat: null,
  telepon: null,
  logoPath: null,
  mataUang: 'IDR',
  zonaWaktu: 'Asia/Jakarta',
  formatTanggal: 'dd/MM/yyyy',
  pajakAktif: false,
  pajakPersen: '0.00',
  pajakTermasukHarga: false,
  footerNota: 'Terima kasih telah berbelanja.',
  ukuranKertasNota: '58mm',
  stokMinimalDefault: '5.000',
  izinkanStokMinus: false,
};

/**
 * Mengambil profil warung (selalu satu baris).
 * @returns {Promise<typeof TOKO_BAWAAN>}
 */
export async function ambilToko() {
  const [toko] = await getDb().select().from(shops).limit(1);
  return toko ?? TOKO_BAWAAN;
}

/**
 * Menyimpan profil dan konfigurasi warung.
 * @param {Record<string, unknown>} data
 * @returns {Promise<void>}
 */
export async function simpanToko(data) {
  const db = getDb();
  const [toko] = await db.select({ id: shops.id }).from(shops).limit(1);
  const nilai = {
    nama: String(data.nama ?? '').trim(),
    alamat: data.alamat ? String(data.alamat).trim() : null,
    telepon: data.telepon ? String(data.telepon).trim() : null,
    footerNota: data.footerNota ? String(data.footerNota).trim() : null,
    pajakAktif: Boolean(data.pajakAktif),
    pajakPersen: data.pajakPersen ?? '0.00',
    pajakTermasukHarga: Boolean(data.pajakTermasukHarga),
    ukuranKertasNota: data.ukuranKertasNota ?? '58mm',
    stokMinimalDefault: data.stokMinimalDefault ?? '5.000',
    izinkanStokMinus: Boolean(data.izinkanStokMinus),
    logoPath: data.logoPath ?? null,
  };

  if (!nilai.nama) throw new AppError('Nama warung wajib diisi.', { fieldErrors: { nama: 'Wajib diisi' } });

  if (toko) {
    await db.update(shops).set(nilai).where(eq(shops.id, toko.id));
  } else {
    await db.insert(shops).values(nilai);
  }
}

/**
 * Daftar akun kas aktif.
 * @returns {Promise<Array<{id: number, nama: string, jenis: string, saldoAwal: string}>>}
 */
export async function daftarAkunKas() {
  return getDb()
    .select({
      id: cashAccounts.id,
      nama: cashAccounts.nama,
      jenis: cashAccounts.jenis,
      saldoAwal: cashAccounts.saldoAwal,
    })
    .from(cashAccounts)
    .where(eq(cashAccounts.aktif, true))
    .orderBy(asc(cashAccounts.id));
}

/**
 * Menambah akun kas baru (misalnya rekening bank atau akun QRIS).
 *
 * @param {{nama: string, jenis: 'tunai'|'bank'|'qris', saldoAwal?: string}} input
 * @returns {Promise<number>} id akun
 */
export async function buatAkunKas(input) {
  const nama = String(input.nama ?? '').trim();
  if (nama.length < 2) throw new AppError('Nama akun minimal 2 karakter.', { fieldErrors: { nama: 'Wajib diisi' } });

  const jenis = ['tunai', 'bank', 'qris'].includes(input.jenis) ? input.jenis : 'tunai';
  const [duplikat] = await getDb()
    .select({ id: cashAccounts.id })
    .from(cashAccounts)
    .where(eq(cashAccounts.nama, nama))
    .limit(1);
  if (duplikat) throw new AppError('Nama akun kas sudah dipakai.');

  const [hasil] = await getDb()
    .insert(cashAccounts)
    .values({ nama, jenis, saldoAwal: input.saldoAwal || '0.00' });
  return hasil.insertId;
}

/**
 * Menentukan akun kas yang dipakai untuk sebuah metode pembayaran.
 * Pembayaran tunai masuk ke akun tunai, transfer/QRIS ke akun bank/QRIS.
 *
 * @param {string} metode
 * @returns {Promise<number>} id akun kas
 */
export async function akunUntukMetode(metode) {
  const daftar = await daftarAkunKas();
  if (daftar.length === 0) {
    throw new AppError('Belum ada akun kas. Tambahkan akun kas di halaman Pengaturan.');
  }
  const jenisDicari = metode === 'tunai' ? 'tunai' : metode === 'qris' ? 'qris' : 'bank';
  const cocok = daftar.find((akun) => akun.jenis === jenisDicari) ?? daftar[0];
  return cocok.id;
}
