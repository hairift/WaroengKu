import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import * as schema from './schema.js';

/** @type {import('mysql2/promise').Pool | null} */
let pool = null;
/** @type {ReturnType<typeof drizzle> | null} */
let db = null;

function bacaKonfigurasi() {
  return {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'waroengku',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'waroengku_dev',
    connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
  };
}

/**
 * Pool koneksi MySQL (satu instance per proses).
 * @returns {import('mysql2/promise').Pool}
 */
export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...bacaKonfigurasi(),
      waitForConnections: true,
      queueLimit: 0,
      timezone: 'Z',
      decimalNumbers: false,
      dateStrings: false,
      charset: 'utf8mb4_general_ci',
      namedPlaceholders: false,
    });

    // Semua timestamp disimpan dalam UTC. Sesi MySQL dipaksa UTC agar nilai
    // bawaan seperti NOW() dan CURRENT_TIMESTAMP konsisten dengan Date yang
    // dikirim dari JavaScript. Tanpa ini, kolom TIMESTAMP bisa bergeser
    // sebesar offset zona waktu server (misalnya WIB +07:00).
    pool.on('connection', (koneksi) => {
      koneksi.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

/**
 * Instance Drizzle ORM.
 * @returns {ReturnType<typeof drizzle<typeof schema>>}
 */
export function getDb() {
  if (!db) {
    db = drizzle(getPool(), { schema, mode: 'default' });
  }
  return db;
}

/**
 * Menutup pool. Dipakai oleh skrip CLI dan test agar proses bisa berhenti.
 */
export async function tutupKoneksi() {
  if (pool) {
    await pool.end();
    pool = null;
    db = null;
  }
}

/**
 * Menjalankan fungsi di dalam satu transaksi database.
 *
 * Jika fungsi melempar error, seluruh perubahan di-rollback sehingga stok,
 * kas, dan piutang tidak pernah setengah tersimpan.
 *
 * @template T
 * @param {(tx: ReturnType<typeof drizzle<typeof schema>>) => Promise<T>} kerja
 * @returns {Promise<T>}
 */
export async function dalamTransaksi(kerja) {
  return getDb().transaction(async (tx) => kerja(tx));
}
