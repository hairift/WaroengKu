import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from './errors.js';

/** Tipe gambar yang diterima untuk foto produk. */
const TIPE_DIIZINKAN = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

/** Ekstensi dipakai saat menyajikan file, bukan dari nama unggahan pengguna. */
export const EKSTENSI_VALID = new Set(['jpg', 'png', 'webp']);

/**
 * Direktori penyimpanan unggahan.
 * @returns {string}
 */
export function direktoriUnggahan() {
  return path.resolve(process.env.UPLOAD_DIR ?? './storage/uploads');
}

/**
 * Menyimpan foto produk yang diunggah.
 *
 * Nama file dibuat acak dan ekstensinya ditentukan dari MIME type yang
 * terdeteksi, bukan dari nama file pengguna, sehingga tidak bisa dipakai untuk
 * menulis file berbahaya atau menimpa file lain.
 *
 * @param {File} file
 * @returns {Promise<string>} path publik, contoh /api/media/ab12….jpg
 */
export async function simpanFotoProduk(file) {
  if (!(file instanceof File) || file.size === 0) {
    throw new AppError('Pilih file gambar terlebih dahulu.');
  }

  const batas = Number(process.env.MAX_UPLOAD_BYTES ?? 2_097_152);
  if (file.size > batas) {
    throw new AppError(`Ukuran gambar maksimal ${(batas / 1024 / 1024).toFixed(1)} MB.`);
  }

  const ekstensi = TIPE_DIIZINKAN.get(file.type);
  if (!ekstensi) {
    throw new AppError('Format gambar harus JPG, PNG, atau WEBP.');
  }

  const isi = Buffer.from(await file.arrayBuffer());
  // Verifikasi signature file agar MIME palsu tidak lolos.
  if (!cocokSignature(isi, ekstensi)) {
    throw new AppError('File yang diunggah bukan gambar yang valid.');
  }

  const direktori = direktoriUnggahan();
  await mkdir(direktori, { recursive: true });

  const namaFile = `${randomBytes(16).toString('hex')}.${ekstensi}`;
  await writeFile(path.join(direktori, namaFile), isi);

  return `/api/media/${namaFile}`;
}

/**
 * Menghapus foto lama bila ada. Kegagalan penghapusan tidak boleh menggagalkan
 * penyimpanan produk, jadi error diabaikan setelah dicatat.
 * @param {string|null} pathPublik
 */
export async function hapusFoto(pathPublik) {
  if (!pathPublik || !pathPublik.startsWith('/api/media/')) return;
  const namaFile = pathPublik.replace('/api/media/', '');
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(namaFile)) return;
  try {
    await unlink(path.join(direktoriUnggahan(), namaFile));
  } catch {
    // File mungkin sudah tidak ada; bukan masalah bagi pengguna.
  }
}

/**
 * Memeriksa magic bytes file gambar.
 * @param {Buffer} isi
 * @param {string} ekstensi
 * @returns {boolean}
 */
function cocokSignature(isi, ekstensi) {
  if (isi.length < 12) return false;
  if (ekstensi === 'jpg') return isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff;
  if (ekstensi === 'png') {
    return isi[0] === 0x89 && isi[1] === 0x50 && isi[2] === 0x4e && isi[3] === 0x47;
  }
  if (ekstensi === 'webp') {
    return isi.slice(0, 4).toString('ascii') === 'RIFF' && isi.slice(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}
