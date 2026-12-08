import { test, expect } from '@playwright/test';
import { masuk } from './helpers.js';

/** Membaca angka stok dari kartu "Stok saat ini" di halaman detail produk. */
async function bacaStok(page, idProduk) {
  await page.goto(`/app/produk/${idProduk}`);
  const teks = await page.locator('p:has-text("Stok saat ini") + p').first().innerText();
  return Number(teks.replace(/[^\d]/g, ''));
}

test.describe('Pembelian dan stok', () => {
  test('menerima stok lewat pembelian tunai', async ({ page }) => {
    await masuk(page);

    // Cari produk lalu buka detailnya untuk mencatat stok awal.
    await page.goto('/app/produk?cari=Indomie+Goreng');
    const tautan = page.getByRole('link', { name: 'Indomie Goreng', exact: true }).first();
    await expect(tautan).toBeVisible();
    const href = await tautan.getAttribute('href');
    const idProduk = href.split('/').pop();
    const stokSebelum = await bacaStok(page, idProduk);
    expect(stokSebelum).toBeGreaterThan(0);

    await page.goto('/app/pembelian/baru');
    await page.selectOption('select#supplierId', { index: 1 });
    await page.selectOption('select[id^="produk-"]', { label: 'Indomie Goreng' });
    await page.fill('input[id^="qty-"]', '5');
    await page.getByRole('button', { name: 'Tunai', exact: true }).click();

    const tombolSimpan = page.getByRole('button', { name: 'Simpan pembelian' });
    await expect(tombolSimpan).toBeEnabled();
    await tombolSimpan.click();

    await expect(page).toHaveURL(/\/app\/pembelian\/\d+/, { timeout: 20_000 });
    await expect(page.getByText(/PO-\d{8}-\d{4}/).first()).toBeVisible();

    // Stok bertambah tepat sejumlah yang dibeli.
    const stokSesudah = await bacaStok(page, idProduk);
    expect(stokSesudah).toBe(stokSebelum + 5);

    // Mutasi stok mencatat pembelian tersebut.
    await page.goto('/app/stok?jenis=pembelian');
    await expect(page.getByText('pembelian').first()).toBeVisible();
  });

  test('penyesuaian stok wajib menyertakan alasan', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/stok');

    const alasan = page.locator('input[name="alasan"]');
    await expect(alasan).toHaveAttribute('required', '');
    await expect(alasan).toHaveAttribute('minlength', '3');

    // Penyesuaian benar-benar tersimpan dan muncul di riwayat mutasi.
    const nilaiOpsi = await page
      .locator('select[name="productId"] option')
      .filter({ hasText: 'Indomie Goreng' })
      .first()
      .getAttribute('value');
    await page.selectOption('select[name="productId"]', nilaiOpsi);
    await page.fill('input[name="stokBaru"]', '40');
    await page.fill('input[name="alasan"]', 'Uji penyesuaian otomatis');
    await page.getByRole('button', { name: 'Simpan penyesuaian' }).click();

    await expect(page.getByText(/Stok disesuaikan menjadi/i)).toBeVisible();
    await expect(page.getByText('Uji penyesuaian otomatis').first()).toBeVisible();
  });
});
