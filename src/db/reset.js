import { sql } from 'drizzle-orm';
import { getDb, tutupKoneksi } from './client.js';

/** Urutan hapus mengikuti foreign key (anak lebih dulu). */
const TABEL = [
  'return_items',
  'returns',
  'debt_payments',
  'receivables',
  'payables',
  'sale_payments',
  'sale_items',
  'stock_movements',
  'purchase_items',
  'purchases',
  'sales',
  'cash_movements',
  'cash_sessions',
  'expenses',
  'held_carts',
  'activity_logs',
  'price_histories',
  'product_units',
  'products',
  'categories',
  'units',
  'suppliers',
  'customers',
  'expense_categories',
  'cash_accounts',
  'shop_settings',
  'shops',
  'sessions',
  'users',
];

/**
 * Mengosongkan seluruh tabel data (bukan struktur).
 * Dijalankan oleh `npm run db:reset` sebelum seed.
 */
export async function kosongkanSemuaTabel() {
  const db = getDb();
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
  for (const tabel of TABEL) {
    await db.execute(sql.raw(`TRUNCATE TABLE \`${tabel}\``));
  }
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
}

export default kosongkanSemuaTabel;

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  kosongkanSemuaTabel()
    .then(() => console.log('[WaroengKu] Semua tabel dikosongkan.'))
    .catch((error) => {
      console.error('[WaroengKu] Gagal mengosongkan tabel:', error);
      process.exitCode = 1;
    })
    .finally(() => tutupKoneksi());
}
