import { test, expect } from '@playwright/test';
import { AKUN, masuk } from './helpers.js';

test.describe('Masuk dan keluar', () => {
  test('halaman terlindungi dialihkan ke halaman masuk', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Masuk ke WaroengKu/i })).toBeVisible();
  });

  test('kata sandi salah menampilkan pesan galat', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="email"]', AKUN.owner.email);
    await page.fill('input[name="kataSandi"]', 'sandi-yang-salah');
    await page.click('button[type="submit"]');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('pemilik dapat masuk lalu keluar kembali', async ({ page }) => {
    await masuk(page);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.getByRole('button', { name: /Keluar dari akun/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('kasir tidak melihat menu pengguna', async ({ page }) => {
    await masuk(page, AKUN.kasir);
    await expect(page.getByRole('link', { name: 'Kasir' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Pengguna' })).toHaveCount(0);
  });
});
