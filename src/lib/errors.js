/**
 * Kesalahan aplikasi yang aman ditampilkan ke pengguna.
 *
 * Pesan dari AppError memang ditujukan untuk pengguna akhir (bahasa Indonesia,
 * tanpa detail teknis). Kesalahan lain yang tidak terduga harus dianggap 500 dan
 * tidak membocorkan stack trace ke UI.
 */
export class AppError extends Error {
  /**
   * @param {string} pesan pesan ramah pengguna
   * @param {{status?: number, kode?: string, fieldErrors?: Record<string,string>}} opsi
   */
  constructor(pesan, opsi = {}) {
    super(pesan);
    this.name = 'AppError';
    this.status = opsi.status ?? 400;
    this.kode = opsi.kode ?? 'kesalahan_input';
    this.fieldErrors = opsi.fieldErrors ?? {};
    this.dapatDitampilkan = true;
  }
}

export class ValidationError extends AppError {
  constructor(fieldErrors, pesan = 'Periksa kembali data yang diisi.') {
    super(pesan, { status: 422, kode: 'validasi_gagal', fieldErrors });
    this.name = 'ValidationError';
  }
}

/**
 * Menjalankan validasi skema Zod dan mengubah kegagalannya menjadi
 * ValidationError, supaya pesan per kolom bisa ditampilkan di formulir.
 *
 * Tanpa ini, ZodError mentah akan dianggap kesalahan server (500) sehingga
 * pengguna hanya melihat "Terjadi kesalahan pada server".
 *
 * @template T
 * @param {{ safeParse: (nilai: unknown) => {success: true, data: T} | {success: false, error: {issues: Array<{path: (string|number)[], message: string}>}} }} skema
 * @param {unknown} input
 * @returns {T}
 */
export function periksaSkema(skema, input) {
  const hasil = skema.safeParse(input);
  if (hasil.success) return hasil.data;

  /** @type {Record<string,string>} */
  const fieldErrors = {};
  for (const isu of hasil.error.issues) {
    const kunci = isu.path.length ? isu.path.join('.') : '_';
    if (!fieldErrors[kunci]) fieldErrors[kunci] = isu.message;
  }
  throw new ValidationError(fieldErrors);
}

export class NotFoundError extends AppError {
  constructor(pesan = 'Data tidak ditemukan.') {
    super(pesan, { status: 404, kode: 'tidak_ditemukan' });
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends AppError {
  constructor(pesan = 'Anda tidak memiliki akses untuk tindakan ini.') {
    super(pesan, { status: 403, kode: 'tidak_diizinkan' });
    this.name = 'ForbiddenError';
  }
}

export class ConflictError extends AppError {
  constructor(pesan, fieldErrors = {}) {
    super(pesan, { status: 409, kode: 'konflik_data', fieldErrors });
    this.name = 'ConflictError';
  }
}

/**
 * Mengubah error apa pun menjadi payload JSON yang konsisten.
 * @param {unknown} error
 * @returns {{status: number, body: {sukses: false, pesan: string, kode: string, fieldErrors?: Record<string,string>}}}
 */
export function keResponsError(error) {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: {
        sukses: false,
        pesan: error.message,
        kode: error.kode,
        ...(Object.keys(error.fieldErrors).length ? { fieldErrors: error.fieldErrors } : {}),
      },
    };
  }
  console.error('[WaroengKu] Kesalahan tak terduga:', error);
  return {
    status: 500,
    body: {
      sukses: false,
      pesan: 'Terjadi kesalahan pada server. Silakan coba lagi.',
      kode: 'kesalahan_server',
    },
  };
}

/**
 * Mengambil pesan error yang layak ditampilkan pada halaman.
 * @param {unknown} error
 * @returns {string}
 */
export function pesanAman(error) {
  if (error instanceof AppError) return error.message;
  console.error('[WaroengKu] Kesalahan tak terduga:', error);
  return 'Terjadi kesalahan pada server. Silakan coba lagi.';
}
