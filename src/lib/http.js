import { AppError, ValidationError } from './errors.js';

/**
 * Membuat respons JSON sukses.
 * @param {unknown} data
 * @param {{status?: number}} opsi
 * @returns {Response}
 */
export function responsSukses(data, opsi = {}) {
  return new Response(JSON.stringify({ sukses: true, data }), {
    status: opsi.status ?? 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * Membaca body JSON dengan aman.
 * @param {Request} request
 * @returns {Promise<unknown>}
 */
export async function bacaJson(request) {
  const tipe = request.headers.get('content-type') ?? '';
  if (!tipe.includes('application/json')) {
    throw new AppError('Format permintaan tidak dikenali.', { status: 415, kode: 'format_salah' });
  }
  try {
    return await request.json();
  } catch {
    throw new AppError('Data yang dikirim tidak valid.', { status: 400, kode: 'json_tidak_valid' });
  }
}

/**
 * Memvalidasi data dengan skema Zod dan mengubah kegagalan menjadi ValidationError
 * dengan pesan per field agar bisa ditampilkan di form.
 *
 * @template T
 * @param {import('zod').ZodType<T>} skema
 * @param {unknown} data
 * @returns {T}
 */
export function validasi(skema, data) {
  const hasil = skema.safeParse(data);
  if (hasil.success) return hasil.data;

  /** @type {Record<string, string>} */
  const fieldErrors = {};
  for (const masalah of hasil.error.issues) {
    const kunci = masalah.path.join('.') || 'umum';
    if (!fieldErrors[kunci]) fieldErrors[kunci] = masalah.message;
  }
  throw new ValidationError(fieldErrors);
}

/**
 * Mengubah FormData menjadi objek biasa. Field berulang diambil sebagai array.
 * @param {FormData} formData
 * @returns {Record<string, string|string[]>}
 */
export function formKeObjek(formData) {
  /** @type {Record<string, string|string[]>} */
  const hasil = {};
  for (const [kunci, nilai] of formData.entries()) {
    const teks = typeof nilai === 'string' ? nilai : nilai.name;
    if (kunci in hasil) {
      const sebelumnya = hasil[kunci];
      hasil[kunci] = Array.isArray(sebelumnya) ? [...sebelumnya, teks] : [sebelumnya, teks];
    } else {
      hasil[kunci] = teks;
    }
  }
  return hasil;
}

/**
 * Meng-escape satu sel CSV sesuai RFC 4180.
 * @param {unknown} nilai
 * @returns {string}
 */
function selCsv(nilai) {
  if (nilai === null || nilai === undefined) return '';
  let teks = String(nilai);
  // Cegah formula injection saat file dibuka di spreadsheet.
  if (/^[=+\-@]/.test(teks)) teks = `'${teks}`;
  if (/["\n\r,;]/.test(teks)) return `"${teks.replace(/"/g, '""')}"`;
  return teks;
}

/**
 * Membuat isi CSV dari daftar objek.
 * @param {Array<Record<string, unknown>>} baris
 * @param {Array<{kunci: string, judul: string}>} kolom
 * @returns {string}
 */
export function buatCsv(baris, kolom) {
  const kepala = kolom.map((k) => selCsv(k.judul)).join(',');
  const isi = baris.map((b) => kolom.map((k) => selCsv(b[k.kunci])).join(','));
  // BOM agar Excel membaca UTF-8 dengan benar.
  return `\uFEFF${[kepala, ...isi].join('\r\n')}\r\n`;
}

/**
 * Respons unduhan CSV.
 * @param {string} isi
 * @param {string} namaFile
 * @returns {Response}
 */
export function responsCsv(isi, namaFile) {
  return new Response(isi, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${namaFile.replace(/[^\w.\-]/g, '_')}"`,
      'cache-control': 'no-store',
    },
  });
}

/**
 * Mengambil alamat IP klien dari header proxy.
 * @param {Request} request
 * @returns {string}
 */
export function ipKlien(request) {
  const diteruskan = request.headers.get('x-forwarded-for');
  if (diteruskan) return diteruskan.split(',')[0].trim().slice(0, 64);
  return request.headers.get('x-real-ip')?.slice(0, 64) ?? 'lokal';
}
