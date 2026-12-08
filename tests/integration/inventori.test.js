import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buatDataUji, tutupKoneksi } from '../helpers/db.js';
import {
  catatMutasi,
  daftarMutasi,
  opnameStok,
  periksaKonsistensiStok,
  produkStokRendah,
  ringkasanStok,
  sesuaikanStok,
  valuasiStok,
} from '../../src/services/inventory.service.js';
import { products, stockMovements } from '../../src/db/schema.js';
import { keMili } from '../../src/lib/money.js';
import { getDb } from '../../src/db/client.js';

let ctx;

beforeEach(async () => {
  ctx = await buatDataUji();
});

afterAll(async () => {
  await tutupKoneksi();
});

async function stok() {
  const [baris] = await ctx.db.select({ stok: products.stok }).from(products).where(eq(products.id, ctx.produk.id));
  return baris.stok;
}

describe('penyesuaian stok', () => {
  it('menaikkan stok dan mencatat mutasi penyesuaian', async () => {
    await sesuaikanStok({
      productId: ctx.produk.id,
      stokBaru: '25',
      alasan: 'Barang datang belum tercatat',
      pengguna: ctx.pengguna,
    });

    expect(await stok()).toBe('25.000');

    const mutasi = await ctx.db.select().from(stockMovements).where(eq(stockMovements.productId, ctx.produk.id));
    expect(mutasi).toHaveLength(1);
    expect(mutasi[0].jenis).toBe('penyesuaian');
    expect(mutasi[0].perubahan).toBe('25.000');
    expect(mutasi[0].catatan).toContain('Barang datang');
  });

  it('menurunkan stok dan menyimpan stok sebelum/sesudah', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '10', alasan: 'Stok awal', pengguna: ctx.pengguna });
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '7', alasan: 'Rusak 3', pengguna: ctx.pengguna });

    const mutasi = await ctx.db.select().from(stockMovements).where(eq(stockMovements.productId, ctx.produk.id));
    const terakhir = mutasi[mutasi.length - 1];
    expect(terakhir.perubahan).toBe('-3.000');
    expect(terakhir.stokSebelum).toBe('10.000');
    expect(terakhir.stokSesudah).toBe('7.000');
  });

  it('menolak penyesuaian tanpa perubahan', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '5', alasan: 'Stok awal', pengguna: ctx.pengguna });
    await expect(
      sesuaikanStok({ productId: ctx.produk.id, stokBaru: '5', alasan: 'Sama saja', pengguna: ctx.pengguna }),
    ).rejects.toThrow(/sama dengan stok/i);
  });
});

describe('stock opname', () => {
  it('menyesuaikan beberapa produk dan melewati yang tidak berubah', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '10', alasan: 'Stok awal', pengguna: ctx.pengguna });

    const hasil = await opnameStok({
      items: [{ productId: ctx.produk.id, stokFisik: '8' }],
      catatan: 'Opname mingguan',
      pengguna: ctx.pengguna,
    });

    expect(hasil.disesuaikan).toBe(1);
    expect(await stok()).toBe('8.000');

    const mutasi = await ctx.db.select().from(stockMovements).where(eq(stockMovements.productId, ctx.produk.id));
    expect(mutasi[mutasi.length - 1].jenis).toBe('opname');
  });

  it('tidak mencatat mutasi bila hitungan fisik sama', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '10', alasan: 'Stok awal', pengguna: ctx.pengguna });

    const hasil = await opnameStok({
      items: [{ productId: ctx.produk.id, stokFisik: '10' }],
      pengguna: ctx.pengguna,
    });

    expect(hasil.disesuaikan).toBe(0);
    expect(await stok()).toBe('10.000');
  });
});

describe('kebijakan stok minus', () => {
  it('menolak mutasi keluar bila stok tidak cukup', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '2', alasan: 'Stok awal', pengguna: ctx.pengguna });

    await expect(
      catatMutasi(getDb(), {
        productId: ctx.produk.id,
        jenis: 'penjualan',
        perubahan: '-5',
        userId: ctx.pengguna.id,
      }),
    ).rejects.toThrow(/tidak cukup/i);

    expect(await stok()).toBe('2.000');
  });

  it('mengizinkan stok minus bila diminta eksplisit', async () => {
    await catatMutasi(getDb(), {
      productId: ctx.produk.id,
      jenis: 'penjualan',
      perubahan: '-3',
      izinkanMinus: true,
      userId: ctx.pengguna.id,
    });

    expect(await stok()).toBe('-3.000');
  });
});

describe('konsistensi dan laporan stok', () => {
  it('tidak menemukan selisih setelah seluruh mutasi tercatat', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '12', alasan: 'Stok awal', pengguna: ctx.pengguna });
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '9', alasan: 'Koreksi', pengguna: ctx.pengguna });

    const selisih = await periksaKonsistensiStok();
    expect(selisih).toHaveLength(0);
  });

  it('menghitung ringkasan stok dan valuasi', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '10', alasan: 'Stok awal', pengguna: ctx.pengguna });

    const ringkasan = await ringkasanStok();
    expect(ringkasan.jumlahProduk).toBe(1);
    expect(ringkasan.nilaiStokSen).toBe(2500000); // 10 x 2500

    const valuasi = await valuasiStok();
    expect(valuasi).toHaveLength(1);
    expect(valuasi[0].kategori).toBe('Makanan');
    expect(valuasi[0].nilaiModalSen).toBe(2500000);
  });

  it('menandai produk yang menyentuh stok minimal', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '3', alasan: 'Stok awal', pengguna: ctx.pengguna });

    const rendah = await produkStokRendah();
    expect(rendah).toHaveLength(1);
    expect(rendah[0].nama).toBe('Indomie Goreng');
  });

  it('mencatat daftar mutasi dengan filter jenis', async () => {
    await sesuaikanStok({ productId: ctx.produk.id, stokBaru: '10', alasan: 'Stok awal', pengguna: ctx.pengguna });

    const semua = await daftarMutasi({ productId: ctx.produk.id });
    expect(semua.total).toBe(1);

    const kosong = await daftarMutasi({ productId: ctx.produk.id, jenis: 'opname' });
    expect(kosong.total).toBe(0);
  });
});

describe('konversi satuan pada mutasi', () => {
  it('menyimpan perubahan dalam satuan dasar', async () => {
    await catatMutasi(getDb(), {
      productId: ctx.produk.id,
      jenis: 'awal',
      perubahan: '2.500',
      izinkanMinus: true,
      userId: ctx.pengguna.id,
    });

    expect(keMili(await stok())).toBe(2500);
  });
});
