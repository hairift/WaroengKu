/**
 * Mengambil tangkapan layar asli aplikasi untuk dokumentasi.
 *
 * Jalankan dev server lebih dulu (`npm run dev`), lalu:
 *   node scripts/screenshot.mjs
 *
 * Hasil disimpan ke docs/screenshots/.
 */
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.APP_URL ?? 'http://localhost:4321';
const EMAIL = process.env.SEED_OWNER_EMAIL ?? 'owner@waroengku.local';
const SANDI = process.env.SEED_OWNER_PASSWORD ?? 'Waroeng123!';
const KELUAR = 'docs/screenshots';

const halaman = [
  { nama: '01-login', jalur: '/login', tanpaLogin: true },
  { nama: '02-dashboard', jalur: '/app' },
  {
    nama: '03-kasir',
    jalur: '/app/kasir',
    // Isi keranjang lebih dulu supaya tangkapan layar memperlihatkan
    // transaksi yang benar-benar berjalan, bukan keranjang kosong.
    aksi: async (page) => {
      await tambahKeKeranjang(page, ['Indomie Goreng', 'Aqua 600ml', 'Beng-Beng']);
      await page.fill('#uangDiterima', '20000');
      await page.waitForTimeout(400);
    },
  },
  { nama: '04-produk', jalur: '/app/produk' },
  { nama: '05-produk-detail', jalur: '/app/produk/1' },
  { nama: '06-stok', jalur: '/app/stok' },
  { nama: '07-pembelian', jalur: '/app/pembelian' },
  { nama: '08-pembelian-baru', jalur: '/app/pembelian/baru' },
  { nama: '09-supplier', jalur: '/app/supplier' },
  { nama: '10-utang-supplier', jalur: '/app/utang' },
  { nama: '11-pelanggan', jalur: '/app/pelanggan' },
  { nama: '12-piutang', jalur: '/app/piutang' },
  { nama: '13-keuangan', jalur: '/app/keuangan' },
  { nama: '14-laporan', jalur: '/app/laporan' },
  { nama: '15-laporan-laba-rugi', jalur: '/app/laporan?tab=laba-rugi' },
  { nama: '16-pengguna', jalur: '/app/pengguna' },
  { nama: '17-pengaturan', jalur: '/app/pengaturan' },
  { nama: '18-audit', jalur: '/app/audit' },
  { nama: '19-nota', jalur: '/nota/1' },
];

const mobile = [
  { nama: '20-mobile-dashboard', jalur: '/app' },
  {
    nama: '21-mobile-kasir',
    jalur: '/app/kasir',
    aksi: async (page) => {
      await tambahKeKeranjang(page, ['Indomie Goreng', 'Aqua 600ml']);
      await page.waitForTimeout(400);
    },
  },
];

/**
 * Menambahkan produk ke keranjang kasir dengan mengklik kartunya,
 * sama seperti yang dilakukan kasir sungguhan.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} daftarNama
 */
async function tambahKeKeranjang(page, daftarNama) {
  for (const nama of daftarNama) {
    await page
      .getByRole('button', { name: new RegExp(nama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
      .first()
      .click();
  }
}

await mkdir(KELUAR, { recursive: true });

const browser = await chromium.launch();
const konteks = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  locale: 'id-ID',
  timezoneId: 'Asia/Jakarta',
});
const page = await konteks.newPage();

console.log(`[screenshot] Membuka ${BASE}/login`);
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.screenshot({ path: `${KELUAR}/01-login.png` });

await page.fill('input[name="email"]', EMAIL);
await page.fill('input[name="kataSandi"]', SANDI);
await page.click('button[type="submit"]');
await page.waitForURL(/\/app(\?|$)/, { timeout: 30_000 });
console.log('[screenshot] Login berhasil');

for (const item of halaman) {
  if (item.tanpaLogin) continue;
  await page.goto(`${BASE}${item.jalur}`, { waitUntil: 'networkidle' });
  // Grafik ECharts baru tergambar setelah komponen Svelte aktif dan animasi
  // masuknya selesai; beri jeda cukup agar tangkapan layar tidak kosong.
  await page.waitForTimeout(2400);
  if (item.aksi) {
    await item.aksi(page);
    // Klik kartu produk dapat menggeser halaman; kembalikan ke atas agar
    // kepala halaman tetap terlihat pada tangkapan layar.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: `${KELUAR}/${item.nama}.png`, fullPage: true });
  console.log(`[screenshot] ${item.nama}`);
}

const konteksMobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'id-ID',
  timezoneId: 'Asia/Jakarta',
});
const pageMobile = await konteksMobile.newPage();
await pageMobile.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await pageMobile.fill('input[name="email"]', EMAIL);
await pageMobile.fill('input[name="kataSandi"]', SANDI);
await pageMobile.click('button[type="submit"]');
await pageMobile.waitForURL(/\/app(\?|$)/, { timeout: 30_000 });

for (const item of mobile) {
  await pageMobile.goto(`${BASE}${item.jalur}`, { waitUntil: 'networkidle' });
  await pageMobile.waitForTimeout(2400);
  if (item.aksi) {
    await item.aksi(pageMobile);
    await pageMobile.evaluate(() => window.scrollTo(0, 0));
    await pageMobile.waitForTimeout(600);
  }
  await pageMobile.screenshot({ path: `${KELUAR}/${item.nama}.png`, fullPage: false });
  console.log(`[screenshot] ${item.nama}`);
}

await browser.close();
console.log('[screenshot] Selesai.');
