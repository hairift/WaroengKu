import { migrate } from 'drizzle-orm/mysql2/migrator';
import { getDb, tutupKoneksi } from './client.js';

/**
 * Menjalankan seluruh migrasi SQL yang ada di folder drizzle/.
 * Migrasi bersifat idempotent: aman dijalankan berulang kali.
 */
async function jalankanMigrasi() {
  const mulai = Date.now();
  console.log('[WaroengKu] Menjalankan migrasi database...');

  try {
    await migrate(getDb(), { migrationsFolder: './drizzle' });
    console.log(`[WaroengKu] Migrasi selesai dalam ${Date.now() - mulai} ms.`);
  } catch (error) {
    console.error('[WaroengKu] Migrasi gagal:', error);
    process.exitCode = 1;
  } finally {
    await tutupKoneksi();
  }
}

jalankanMigrasi();
