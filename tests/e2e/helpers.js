import { expect } from '@playwright/test';

export const AKUN = {
  owner: {
    email: process.env.SEED_OWNER_EMAIL ?? 'owner@waroengku.local',
    sandi: process.env.SEED_OWNER_PASSWORD ?? 'Waroeng123!',
  },
  kasir: {
    email: process.env.SEED_CASHIER_EMAIL ?? 'kasir@waroengku.local',
    sandi: process.env.SEED_CASHIER_PASSWORD ?? 'Kasir123!',
  },
};

/** Masuk ke aplikasi memakai akun tertentu, lalu tunggu sampai dashboard tampil. */
export async function masuk(page, akun = AKUN.owner) {
  await page.goto('/login');
  await page.fill('input[name="email"]', akun.email);
  await page.fill('input[name="kataSandi"]', akun.sandi);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/app(\?|$)/);
}

/** Akhiran unik agar data uji tidak bentrok saat dijalankan berulang. */
export function akhiranUnik() {
  return `${Date.now().toString().slice(-6)}`;
}

/** Mengubah teks rupiah "Rp 12.500" menjadi angka 12500. */
export function angkaRupiah(teks) {
  return Number(String(teks).replace(/[^\d-]/g, ''));
}
