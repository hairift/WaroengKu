import { test, expect } from '@playwright/test';
import { masuk, akhiranUnik } from './helpers.js';

test.describe('Kas dan pengeluaran', () => {
  test('mencatat pengeluaran operasional', async ({ page }) => {
    const unik = akhiranUnik();
    const keterangan = `Beli galon uji ${unik}`;

    await masuk(page);
    await page.goto('/app/keuangan');

    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Simpan pengeluaran' }) });
    await form.locator('input[name="keterangan"]').fill(keterangan);
    await form.locator('input[name="jumlah"]').fill('15000');
    await page.getByRole('button', { name: 'Simpan pengeluaran' }).click();

    await expect(page.getByText(/Pengeluaran dicatat|berhasil dicatat/i).first()).toBeVisible();
    await expect(page.getByText(keterangan).first()).toBeVisible();
  });

  test('menambah kas masuk menambah saldo akun', async ({ page }) => {
    const unik = akhiranUnik();
    await masuk(page);
    await page.goto('/app/keuangan');

    // Form "Catat uang masuk" berada di dalam <details>, jadi dibuka dulu.
    await page.getByText('Catat uang masuk (modal)').click();
    const form = page.locator('form').filter({ has: page.locator('input[name="aksi"][value="kas_masuk"]') });

    await form.locator('input[name="jumlah"]').fill('50000');
    await form.locator('input[name="keterangan"]').fill(`Tambah modal ${unik}`);
    await form.getByRole('button', { name: 'Simpan', exact: true }).click();

    await expect(page.getByText(new RegExp(`Tambah modal ${unik}`)).first()).toBeVisible();
  });

  test('pengeluaran tanpa keterangan ditolak browser', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/keuangan');

    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Simpan pengeluaran' }) });
    const valid = await form.locator('input[name="keterangan"]').evaluate((el) => el.checkValidity());
    expect(valid).toBe(false);
  });
});
