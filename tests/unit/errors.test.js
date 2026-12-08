import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError, ValidationError, periksaSkema, pesanAman } from '../../src/lib/errors.js';

describe('periksaSkema', () => {
  const skema = z.object({
    nama: z.string().trim().min(2, 'Nama minimal 2 karakter'),
    jumlah: z.coerce.number({ error: 'Jumlah wajib diisi' }).positive('Jumlah harus lebih dari 0'),
  });

  it('mengembalikan data yang sudah divalidasi', () => {
    const hasil = periksaSkema(skema, { nama: '  Indomie  ', jumlah: '3' });
    expect(hasil).toEqual({ nama: 'Indomie', jumlah: 3 });
  });

  it('mengubah kegagalan validasi menjadi ValidationError 422', () => {
    expect(() => periksaSkema(skema, { nama: 'x', jumlah: '0' })).toThrow(ValidationError);
  });

  it('menyimpan pesan galat per kolom dalam bahasa Indonesia', () => {
    try {
      periksaSkema(skema, { nama: 'x', jumlah: '0' });
      throw new Error('seharusnya gagal');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect(error.status).toBe(422);
      expect(error.fieldErrors).toEqual({
        nama: 'Nama minimal 2 karakter',
        jumlah: 'Jumlah harus lebih dari 0',
      });
      // Pesan utama tetap ramah pengguna, bukan dump teknis Zod.
      expect(pesanAman(error)).toBe('Periksa kembali data yang diisi.');
    }
  });

  it('memakai kunci "_" untuk galat tingkat objek', () => {
    const ketat = z.object({}).strict();
    try {
      periksaSkema(ketat, { tambahan: 1 });
      throw new Error('seharusnya gagal');
    } catch (error) {
      expect(Object.keys(error.fieldErrors)).toEqual(['_']);
    }
  });
});
