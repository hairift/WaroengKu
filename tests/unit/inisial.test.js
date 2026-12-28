import { describe, it, expect } from 'vitest';
import { inisialProduk } from '../../src/lib/inisial.js';

describe('inisial nama produk', () => {
  it('mengambil huruf pertama dari dua kata pertama', () => {
    expect(inisialProduk('Indomie Goreng')).toBe('IG');
    expect(inisialProduk('Beras Premium 5kg')).toBe('BP');
    expect(inisialProduk('Tissue Paseo 250 Sheet')).toBe('TP');
  });

  it('mengabaikan angka dan tanda baca saat memilih kata', () => {
    expect(inisialProduk('Aqua 600ml')).toBe('AQ');
    expect(inisialProduk('Beng-Beng')).toBe('BB');
    expect(inisialProduk('Gas LPG 3kg (isi ulang)')).toBe('GL');
  });

  it('memakai dua huruf pertama bila namanya satu kata', () => {
    expect(inisialProduk('Indomie')).toBe('IN');
    expect(inisialProduk('Aqua')).toBe('AQ');
  });

  it('mengembalikan string kosong untuk nama kosong atau tanpa huruf', () => {
    expect(inisialProduk('')).toBe('');
    expect(inisialProduk(null)).toBe('');
    expect(inisialProduk(undefined)).toBe('');
    expect(inisialProduk('123')).toBe('');
  });
});
