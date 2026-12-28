import { describe, it, expect } from 'vitest';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const AKAR = path.resolve(import.meta.dirname, '../..');
const SEED = path.join(AKAR, 'src/db/seed.js');
const FOLDER = path.join(AKAR, 'public/gambar/produk');

/**
 * Mengambil slug foto dari data awal produk di seed.
 * Setiap entri produk demo wajib menunjuk ke satu berkas foto contoh.
 */
async function slugSeed() {
  const isi = await readFile(SEED, 'utf8');
  const blok = isi.slice(isi.indexOf('const dataProduk = ['), isi.indexOf('const petaProduk'));
  return [...blok.matchAll(/foto:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
}

describe('foto contoh produk', () => {
  it('setiap produk demo punya foto contoh yang berkasnya ada', async () => {
    const slug = await slugSeed();
    expect(slug.length).toBe(18);

    for (const kode of slug) {
      const berkas = path.join(FOLDER, `${kode}.webp`);
      const info = await stat(berkas);
      expect(info.size, `${kode}.webp harus ada dan tidak kosong`).toBeGreaterThan(1000);
      expect(info.size, `${kode}.webp tidak boleh terlalu besar`).toBeLessThan(150 * 1024);
    }
  });

  it('semua foto contoh berbentuk persegi 480 px', async () => {
    const slug = await slugSeed();
    for (const kode of slug) {
      const meta = await sharp(path.join(FOLDER, `${kode}.webp`)).metadata();
      expect(meta.format, `${kode}.webp`).toBe('webp');
      expect(meta.width, `${kode}.webp`).toBe(480);
      expect(meta.height, `${kode}.webp`).toBe(480);
    }
  });

  it('tidak ada berkas foto contoh yang tidak dipakai seed', async () => {
    const slug = await slugSeed();
    const { readdir } = await import('node:fs/promises');
    const berkas = (await readdir(FOLDER)).filter((f) => f.endsWith('.webp'));
    expect(berkas.sort()).toEqual(slug.map((s) => `${s}.webp`).sort());
  });
});
