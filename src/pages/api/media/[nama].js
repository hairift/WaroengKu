import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { direktoriUnggahan, EKSTENSI_VALID } from '../../../lib/upload.js';

/**
 * GET /api/media/[nama]
 * Menyajikan foto produk yang diunggah pengguna.
 *
 * Nama file divalidasi ketat (hex + ekstensi yang dikenal) sehingga tidak ada
 * celah path traversal. Foto bersifat publik di dalam aplikasi tetapi tidak
 * dapat diakses tanpa login karena middleware melindungi /api/*.
 */
export async function GET({ params, locals }) {
  if (!locals.pengguna) {
    return new Response('Tidak diizinkan', { status: 401 });
  }

  const nama = String(params.nama ?? '');
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(nama)) {
    return new Response('Tidak ditemukan', { status: 404 });
  }

  const ekstensi = nama.split('.').pop();
  if (!EKSTENSI_VALID.has(ekstensi)) {
    return new Response('Tidak ditemukan', { status: 404 });
  }

  try {
    const isi = await readFile(path.join(direktoriUnggahan(), nama));
    const tipe = ekstensi === 'png' ? 'image/png' : ekstensi === 'webp' ? 'image/webp' : 'image/jpeg';
    return new Response(isi, {
      status: 200,
      headers: {
        'content-type': tipe,
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return new Response('Tidak ditemukan', { status: 404 });
  }
}
