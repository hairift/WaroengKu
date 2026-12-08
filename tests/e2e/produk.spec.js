import { test, expect } from '@playwright/test';
import { masuk, akhiranUnik } from './helpers.js';

test.describe('Produk', () => {
  test('menambah produk baru lewat formulir', async ({ page }) => {
    const unik = akhiranUnik();
    const nama = `Kopi Uji ${unik}`;

    await masuk(page);
    await page.goto('/app/produk/baru');

    await page.fill('input[name="nama"]', nama);
    await page.fill('input[name="hargaBeli"]', '2000');
    await page.fill('input[name="hargaJual"]', '3000');
    await page.fill('input[name="stokAwal"]', '10');
    await page.selectOption('select[name="satuanDasarId"]', { index: 1 });

    await page.getByRole('button', { name: /Simpan produk/i }).click();

    // Setelah tersimpan, pengguna diarahkan ke halaman detail produk baru.
    await expect(page).toHaveURL(/\/app\/produk\/\d+/);
    await expect(page.getByRole('heading', { name: nama })).toBeVisible();
    await expect(page.getByText(/Produk berhasil ditambahkan/i)).toBeVisible();

    // Produk baru muncul saat dicari di daftar produk.
    await page.goto(`/app/produk?cari=${encodeURIComponent(unik)}`);
    await expect(page.getByRole('link', { name: new RegExp(nama) }).first()).toBeVisible();
  });

  test('satuan dasar wajib dipilih', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/produk/baru');
    await page.fill('input[name="nama"]', 'Produk Tanpa Satuan');
    await page.fill('input[name="hargaJual"]', '1000');

    // Atribut required membuat browser menahan pengiriman formulir.
    const valid = await page
      .locator('select[name="satuanDasarId"]')
      .evaluate((el) => el.checkValidity());
    expect(valid).toBe(false);
  });

  test('mengubah harga jual tercatat di riwayat harga', async ({ page }) => {
    const unik = akhiranUnik();
    const nama = `Teh Uji ${unik}`;

    await masuk(page);
    await page.goto('/app/produk/baru');
    await page.fill('input[name="nama"]', nama);
    await page.fill('input[name="hargaBeli"]', '1000');
    await page.fill('input[name="hargaJual"]', '1500');
    await page.selectOption('select[name="satuanDasarId"]', { index: 1 });
    await page.getByRole('button', { name: /Simpan produk/i }).click();
    await expect(page).toHaveURL(/\/app\/produk\/\d+/);

    await page.fill('input[name="hargaJual"]', '1800');
    await page.getByRole('button', { name: /Simpan perubahan/i }).click();
    await expect(page.getByText('Perubahan produk disimpan.')).toBeVisible();

    await page.goto(page.url());
    await expect(page.getByText(/1\.800/).first()).toBeVisible();
  });
});
