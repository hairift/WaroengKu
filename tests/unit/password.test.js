import { describe, expect, it } from 'vitest';
import { hashKataSandi, periksaKekuatanKataSandi, verifikasiKataSandi } from '../../src/lib/auth/password.js';

describe('hash kata sandi', () => {
  it('menghasilkan format scrypt dengan garam berbeda tiap kali', async () => {
    const satu = await hashKataSandi('Waroeng123!');
    const dua = await hashKataSandi('Waroeng123!');
    expect(satu.startsWith('scrypt$')).toBe(true);
    expect(satu).not.toBe(dua);
  });

  it('memverifikasi kata sandi yang benar', async () => {
    const hash = await hashKataSandi('rahasia-warung');
    expect(await verifikasiKataSandi('rahasia-warung', hash)).toBe(true);
  });

  it('menolak kata sandi yang salah', async () => {
    const hash = await hashKataSandi('rahasia-warung');
    expect(await verifikasiKataSandi('rahasia-warung2', hash)).toBe(false);
    expect(await verifikasiKataSandi('', hash)).toBe(false);
  });

  it('menolak hash dengan format rusak tanpa melempar error', async () => {
    expect(await verifikasiKataSandi('apa saja', 'bukan-hash')).toBe(false);
    expect(await verifikasiKataSandi('apa saja', 'scrypt$1$2$3$4')).toBe(false);
    expect(await verifikasiKataSandi('apa saja', null)).toBe(false);
  });
});

describe('kekuatan kata sandi', () => {
  it('menolak kata sandi terlalu pendek', () => {
    expect(periksaKekuatanKataSandi('pendek')).toBeTruthy();
  });

  it('menolak kata sandi tanpa variasi karakter', () => {
    expect(periksaKekuatanKataSandi('aaaaaaaaaa')).toBeTruthy();
  });

  it('menerima kata sandi yang wajar', () => {
    expect(periksaKekuatanKataSandi('Waroeng123!')).toBeNull();
  });
});
