import { defineConfig } from 'drizzle-kit';

// Konfigurasi ini hanya dipakai untuk menghasilkan file migrasi SQL.
// Aplikasi menjalankan migrasi lewat src/db/migrate.js.
export default defineConfig({
  dialect: 'mysql',
  schema: './src/db/schema.js',
  out: './drizzle',
  dbCredentials: {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'waroengku',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'waroengku_dev',
  },
  verbose: true,
  strict: false,
});
