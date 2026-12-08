import { test, expect } from '@playwright/test';
import { masuk } from './helpers.js';

test.describe('Laporan', () => {
  test('setiap tab laporan terbuka tanpa galat', async ({ page }) => {
    await masuk(page);

    const tab = [
      ['penjualan', /Penjualan/i],
      ['produk', /Produk/i],
      ['laba-rugi', /Laba|Rugi/i],
      ['kas', /Kas/i],
      ['piutang', /Piutang/i],
      ['utang', /Utang/i],
      ['pembelian', /Pembelian/i],
      ['stok', /Stok/i],
      ['kasir', /Kasir/i],
    ];

    for (const [kunci, judul] of tab) {
      await page.goto(`/app/laporan?tab=${kunci}`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Laporan');
      await expect(page.getByText(judul).first()).toBeVisible();
      // Halaman galat Astro punya judul "Error".
      await expect(page.locator('body')).not.toContainText('An error occurred');
    }
  });

  test('ekspor CSV penjualan menghasilkan berkas', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/laporan?tab=penjualan');

    const unduhan = page.waitForEvent('download');
    await page.getByRole('link', { name: /CSV|Ekspor/i }).first().click();
    const berkas = await unduhan;

    expect(berkas.suggestedFilename()).toMatch(/\.csv$/i);
  });

  test('grafik penjualan tergambar di dashboard', async ({ page }) => {
    await masuk(page);
    await expect(page.locator('canvas').first()).toBeVisible();

    // Canvas ECharts harus punya ukuran nyata, bukan 0x0.
    const ukuran = await page.locator('canvas').first().evaluate((el) => ({
      lebar: el.width,
      tinggi: el.height,
    }));
    expect(ukuran.lebar).toBeGreaterThan(100);
    expect(ukuran.tinggi).toBeGreaterThan(50);
  });
});
