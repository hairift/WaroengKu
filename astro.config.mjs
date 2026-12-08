import { loadEnv } from 'vite';
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';
import icon from 'astro-icon';

// Astro memuat .env ke import.meta.env (khusus klien hanya yang berawalan PUBLIC_).
// Kode server dan skrip CLI membaca process.env, jadi nilainya disalin ke sini
// sekali saat konfigurasi dimuat. Di production, variabel berasal dari host.
Object.assign(process.env, loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), ''));

// WaroengKu dijalankan sebagai aplikasi SSR karena membutuhkan session,
// database, dan transaksi yang harus divalidasi di server.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [svelte(), icon()],
  vite: {
    plugins: [tailwindcss()],
    server: {
      watch: {
        // Folder migrasi dan seed tidak perlu memicu reload penuh.
        ignored: ['**/drizzle/**'],
      },
    },
  },
  server: {
    port: 4321,
    host: true,
  },
  security: {
    // Menolak request POST lintas origin (mitigasi CSRF untuk form biasa).
    checkOrigin: true,
  },
  devToolbar: {
    // Toolbar pengembang Astro menutupi antarmuka saat mengambil tangkapan layar.
    enabled: false,
  },
});
