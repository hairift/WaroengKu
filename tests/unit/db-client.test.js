import { afterEach, describe, expect, it } from 'vitest';
import { bacaKonfigurasi } from '../../src/db/client.js';

const AWAL = { ...process.env };

afterEach(() => {
  process.env = { ...AWAL };
});

describe('konfigurasi koneksi basis data', () => {
  it('mengizinkan pengambilan kunci publik saat TLS tidak dipakai', () => {
    delete process.env.DB_SSL;

    // MySQL 8 memakai caching_sha2_password; tanpa izin ini koneksi gagal
    // dengan PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED.
    expect(bacaKonfigurasi().allowPublicKeyRetrieval).toBe(true);
    expect(bacaKonfigurasi().ssl).toBeUndefined();
  });

  it('menutup pengambilan kunci publik saat TLS aktif', () => {
    process.env.DB_SSL = 'true';
    delete process.env.DB_SSL_VERIFY;

    const konfigurasi = bacaKonfigurasi();
    expect(konfigurasi.allowPublicKeyRetrieval).toBe(false);
    expect(konfigurasi.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('bisa mematikan verifikasi sertifikat untuk sertifikat sendiri', () => {
    process.env.DB_SSL = 'true';
    process.env.DB_SSL_VERIFY = 'false';

    expect(bacaKonfigurasi().ssl).toEqual({ rejectUnauthorized: false });
  });

  it('memakai nilai bawaan yang masuk akal', () => {
    delete process.env.DB_HOST;
    delete process.env.DB_PORT;
    delete process.env.DB_NAME;

    const konfigurasi = bacaKonfigurasi();
    expect(konfigurasi.host).toBe('127.0.0.1');
    expect(konfigurasi.port).toBe(3306);
    expect(konfigurasi.database).toBe('waroengku_dev');
  });
});
