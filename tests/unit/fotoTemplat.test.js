import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  DAFTAR_TEMPLAT,
  FOLDER_TEMPLAT,
  TEMPLAT_UMUM,
  fotoTampil,
  tebakTemplat,
} from '../../src/lib/fotoTemplat.js';

const AKAR_PUBLIK = path.resolve(process.cwd(), 'public');

describe('foto templat produk', () => {
  it('setiap templat yang ditawarkan benar-benar punya berkas gambar', () => {
    for (const t of DAFTAR_TEMPLAT) {
      const berkas = path.join(AKAR_PUBLIK, t.berkas.replace(/^\//, ''));
      expect(existsSync(berkas), t.berkas).toBe(true);
    }
  });

  it('templat umum ada di folder templat', () => {
    expect(TEMPLAT_UMUM.startsWith(`${FOLDER_TEMPLAT}/`)).toBe(true);
    expect(existsSync(path.join(AKAR_PUBLIK, TEMPLAT_UMUM.replace(/^\//, '')))).toBe(true);
  });

  it('menebak templat dari nama produk', () => {
    expect(tebakTemplat('Indomie Goreng')).toBe(`${FOLDER_TEMPLAT}/indomie-goreng.svg`);
    expect(tebakTemplat('Indomie Kuah Ayam Bawang')).toBe(`${FOLDER_TEMPLAT}/indomie-kuah.svg`);
    expect(tebakTemplat('Aqua 600ml')).toBe(`${FOLDER_TEMPLAT}/aqua.svg`);
    expect(tebakTemplat('Teh Botol Sosro 350ml')).toBe(`${FOLDER_TEMPLAT}/teh-botol.svg`);
    expect(tebakTemplat('Beras Premium 5kg')).toBe(`${FOLDER_TEMPLAT}/beras.svg`);
    expect(tebakTemplat('Gas LPG 3kg (isi ulang)')).toBe(`${FOLDER_TEMPLAT}/lpg.svg`);
  });

  it('memakai kategori bila nama produk tidak dikenali', () => {
    expect(tebakTemplat('Barang X', 'Minuman')).toBe(`${FOLDER_TEMPLAT}/aqua.svg`);
  });

  it('produk tanpa padanan memakai templat umum, bukan kosong', () => {
    expect(tebakTemplat('Barang Aneh Sekali')).toBe(TEMPLAT_UMUM);
    expect(tebakTemplat('')).toBe(TEMPLAT_UMUM);
    expect(tebakTemplat(null)).toBe(TEMPLAT_UMUM);
  });

  it('foto unggahan menang atas templat', () => {
    const unggahan = '/api/media/abcdef0123456789abcdef0123456789.jpg';
    expect(fotoTampil({ fotoPath: unggahan, nama: 'Indomie Goreng' })).toBe(unggahan);
    expect(fotoTampil({ fotoPath: null, nama: 'Indomie Goreng' })).toBe(
      `${FOLDER_TEMPLAT}/indomie-goreng.svg`,
    );
  });
});
