/**
 * Setup global untuk seluruh test.
 *
 * Test integrasi memakai database MySQL terpisah (DB_NAME=waroengku_test) agar
 * data pengembangan tidak ikut terhapus. Bila variabel belum diatur, nilai
 * bawaan di bawah yang dipakai.
 */

process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
process.env.DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
process.env.DB_PORT = process.env.DB_PORT ?? '3306';
process.env.DB_USER = process.env.DB_USER ?? 'waroengku';
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? 'waroengku_dev_pw';
process.env.DB_NAME = process.env.DB_NAME ?? 'waroengku_test';
process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? 'test-secret-untuk-pengujian-otomatis';
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR ?? './storage/uploads-test';
process.env.APP_URL = process.env.APP_URL ?? 'http://localhost:4321';
