import { describe, expect, it } from 'vitest';
import { buatCsv, formKeObjek, validasi } from '../../src/lib/http.js';
import { z } from 'zod';
import { ValidationError } from '../../src/lib/errors.js';

describe('buatCsv', () => {
  const kolom = [
    { kunci: 'nama', judul: 'nama' },
    { kunci: 'total', judul: 'total' },
  ];

  it('menambahkan BOM agar Excel membaca UTF-8', () => {
    const csv = buatCsv([{ nama: 'Indomie', total: '3000' }], kolom);
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });

  it('mengapit nilai yang mengandung koma atau kutip', () => {
    const csv = buatCsv([{ nama: 'Mie, Goreng "Spesial"', total: '3000' }], kolom);
    expect(csv).toContain('"Mie, Goreng ""Spesial"""');
  });

  it('mengamankan formula agar tidak dieksekusi spreadsheet', () => {
    const csv = buatCsv([{ nama: '=1+1', total: '0' }], kolom);
    expect(csv).toContain("'=1+1");
  });

  it('memakai CRLF sesuai RFC 4180', () => {
    const csv = buatCsv([{ nama: 'A', total: '1' }], kolom);
    expect(csv.split('\r\n').length).toBeGreaterThanOrEqual(3);
  });

  it('mengosongkan sel null', () => {
    const csv = buatCsv([{ nama: null, total: undefined }], kolom);
    expect(csv).toContain('\r\n,\r\n');
  });
});

describe('formKeObjek', () => {
  it('mengambil nilai string dan menggabungkan field berulang', () => {
    const form = new FormData();
    form.append('nama', 'Indomie');
    form.append('tag', 'a');
    form.append('tag', 'b');
    const hasil = formKeObjek(form);
    expect(hasil.nama).toBe('Indomie');
    expect(hasil.tag).toEqual(['a', 'b']);
  });
});

describe('validasi', () => {
  it('mengembalikan data yang valid', () => {
    const skema = z.object({ nama: z.string().min(2) });
    expect(validasi(skema, { nama: 'Ani' })).toEqual({ nama: 'Ani' });
  });

  it('melempar ValidationError dengan pesan per field', () => {
    const skema = z.object({ nama: z.string().min(2, 'Nama minimal 2 karakter') });
    try {
      validasi(skema, { nama: 'A' });
      throw new Error('seharusnya gagal');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.fieldErrors.nama).toBe('Nama minimal 2 karakter');
    }
  });
});
