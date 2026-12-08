import { test, expect } from '@playwright/test';
import { masuk } from './helpers.js';

test.describe('Bon pelanggan (piutang)', () => {
  test('membayar sebagian bon mengurangi sisa tagihan', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/piutang?status=belum_lunas');

    const baris = page.locator('tbody tr').first();
    await expect(baris).toBeVisible();

    // Sisa tagihan ada di kolom keempat.
    const sisaTeks = await baris.locator('td').nth(3).innerText();
    const sisa = Number(sisaTeks.replace(/[^\d]/g, ''));
    expect(sisa).toBeGreaterThan(0);

    const bayar = Math.min(5000, sisa);
    await baris.getByText('Terima bayar').click();
    await baris.locator('input[name="jumlah"]').fill(String(bayar));
    await baris.getByRole('button', { name: 'Simpan pembayaran' }).click();

    await expect(page.getByText(/Pembayaran dicatat|sudah lunas/i).first()).toBeVisible();

    if (bayar < sisa) {
      // Sisa tagihan berkurang tepat sebesar pembayaran.
      await page.goto('/app/piutang?status=belum_lunas');
      const barisBaru = page.locator('tbody tr').first();
      const sisaBaru = Number((await barisBaru.locator('td').nth(3).innerText()).replace(/[^\d]/g, ''));
      expect(sisaBaru).toBe(sisa - bayar);
    }
  });

  test('pembayaran melebihi sisa tagihan ditolak', async ({ page }) => {
    await masuk(page);
    await page.goto('/app/piutang?status=belum_lunas');

    const baris = page.locator('tbody tr').first();
    await expect(baris).toBeVisible();
    const sisa = Number((await baris.locator('td').nth(3).innerText()).replace(/[^\d]/g, ''));

    await baris.getByText('Terima bayar').click();
    await baris.locator('input[name="jumlah"]').fill(String(sisa + 100_000));
    await baris.getByRole('button', { name: 'Simpan pembayaran' }).click();

    await expect(page.getByRole('alert').first()).toContainText(/melebihi|lebih besar|tidak boleh/i);
  });
});
