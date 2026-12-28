import { test, expect } from '@playwright/test';
import { masuk, angkaRupiah, akhiranUnik } from './helpers.js';

/** Mencari produk di katalog kasir lalu memasukkannya ke keranjang. */
async function tambahKeKeranjang(page, namaProduk) {
  await page.goto('/app/kasir');
  await page.fill('input[aria-label="Cari produk"]', namaProduk);
  const kartu = page.getByRole('button', { name: `Tambahkan ${namaProduk} ke keranjang` });
  await expect(kartu).toBeVisible();
  await kartu.click();
}

test.describe('Kasir', () => {
  test('penjualan tunai tersimpan dan menghasilkan nota', async ({ page }) => {
    await masuk(page);
    await tambahKeKeranjang(page, 'Indomie Goreng');

    // Tombol "Uang pas" mengisi uang diterima sesuai total.
    await page.getByRole('button', { name: 'Uang pas' }).click();
    await page.getByRole('button', { name: /^Bayar Rp/ }).click();

    await expect(page).toHaveURL(/\/nota\/\d+/, { timeout: 20_000 });
    await expect(page.getByText(/Indomie Goreng/i).first()).toBeVisible();

    const total = await page.getByText(/^Rp\s?[\d.]+$/).first().textContent();
    expect(angkaRupiah(total)).toBeGreaterThan(0);

    const isiNota = await page.locator('body').innerText();
    const nomorNota = isiNota.match(/INV-\d{8}-\d{4}/)?.[0];
    expect(nomorNota, 'nota memuat nomor transaksi').toBeTruthy();

    // Transaksi muncul di riwayat penjualan.
    await page.goto('/app/penjualan');
    await expect(page.getByText(nomorNota).first()).toBeVisible();
  });

  test('nota dapat dibuka ulang dari riwayat penjualan', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/penjualan');

    const baris = page.locator('tbody tr').first();
    await expect(baris).toBeVisible();
    await baris.getByTitle('Lihat nota').click();

    await expect(page).toHaveURL(/\/nota\/\d+/);
    await expect(page.getByRole('button', { name: /Cetak/i })).toBeVisible();
  });

  test('keranjang kosong tidak bisa dibayar', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/kasir');
    await expect(page.getByRole('button', { name: /^Bayar Rp/ })).toBeDisabled();
  });

  test('kartu produk memakai foto contoh, produk tanpa foto memakai inisial', async ({ page }) => {
    await masuk(page);

    // Produk demo sudah punya foto contoh dari public/gambar/produk/.
    await page.goto('/app/kasir');
    const kartuDemo = page.getByRole('button', { name: 'Tambahkan Beng-Beng ke keranjang' });
    await expect(kartuDemo.locator('img')).toHaveAttribute('src', '/gambar/produk/beng-beng.webp');

    // Produk baru tanpa foto harus menampilkan inisial nama, bukan gambar pinjaman.
    const unik = akhiranUnik();
    const nama = `Gula Uji ${unik}`;
    await page.goto('/app/produk/baru');
    await page.fill('input[name="nama"]', nama);
    await page.fill('input[name="hargaJual"]', '1500');
    await page.selectOption('select[name="satuanDasarId"]', { index: 1 });
    await page.getByRole('button', { name: /Simpan produk/i }).click();
    await expect(page).toHaveURL(/\/app\/produk\/\d+/);

    await page.goto('/app/kasir');
    await page.fill('input[aria-label="Cari produk"]', nama);
    const kartu = page.getByRole('button', { name: `Tambahkan ${nama} ke keranjang` });
    await expect(kartu).toBeVisible();
    await expect(kartu.locator('img')).toHaveCount(0);
    await expect(kartu.locator('span[aria-hidden="true"]')).toHaveText('GU');
  });
});
