import { describe, expect, it } from 'vitest';
import { IZIN, IZIN_PERAN, LABEL_PERAN, punyaIzin, punyaSalahSatuIzin } from '../../src/lib/permissions.js';

describe('hak akses peran', () => {
  it('pemilik memiliki seluruh izin', () => {
    for (const izin of Object.values(IZIN)) {
      expect(punyaIzin('owner', izin)).toBe(true);
    }
  });

  it('kasir tidak bisa mengubah produk atau melihat keuangan', () => {
    expect(punyaIzin('kasir', IZIN.KASIR_GUNAKAN)).toBe(true);
    expect(punyaIzin('kasir', IZIN.PRODUK_LIHAT)).toBe(true);
    expect(punyaIzin('kasir', IZIN.PRODUK_KELOLA)).toBe(false);
    expect(punyaIzin('kasir', IZIN.KEUANGAN_LIHAT)).toBe(false);
    expect(punyaIzin('kasir', IZIN.KEUANGAN_KELOLA)).toBe(false);
    expect(punyaIzin('kasir', IZIN.PENGGUNA_KELOLA)).toBe(false);
  });

  it('admin boleh operasional tetapi tidak mengelola pengguna', () => {
    expect(punyaIzin('admin', IZIN.PEMBELIAN_KELOLA)).toBe(true);
    expect(punyaIzin('admin', IZIN.KEUANGAN_KELOLA)).toBe(true);
    expect(punyaIzin('admin', IZIN.PENGGUNA_KELOLA)).toBe(false);
    expect(punyaIzin('admin', IZIN.PENGATURAN_KELOLA)).toBe(false);
  });

  it('peran tidak dikenal tidak mendapat izin apa pun', () => {
    expect(punyaIzin('tamu', IZIN.PRODUK_LIHAT)).toBe(false);
    expect(punyaSalahSatuIzin('tamu', [IZIN.PRODUK_LIHAT])).toBe(false);
  });

  it('hanya kasir yang boleh memakai menu kasir selain pemilik dan admin', () => {
    expect(punyaIzin('owner', IZIN.KASIR_GUNAKAN)).toBe(true);
    expect(punyaIzin('admin', IZIN.KASIR_GUNAKAN)).toBe(true);
    expect(punyaIzin('kasir', IZIN.KASIR_GUNAKAN)).toBe(true);
  });

  it('memeriksa salah satu izin', () => {
    expect(punyaSalahSatuIzin('kasir', [IZIN.KEUANGAN_LIHAT, IZIN.PRODUK_LIHAT])).toBe(true);
    expect(punyaSalahSatuIzin('kasir', [IZIN.KEUANGAN_LIHAT, IZIN.PENGATURAN_KELOLA])).toBe(false);
  });

  it('setiap peran punya label yang bisa ditampilkan', () => {
    for (const peran of Object.keys(IZIN_PERAN)) {
      expect(LABEL_PERAN[peran]).toBeTruthy();
    }
  });
});
