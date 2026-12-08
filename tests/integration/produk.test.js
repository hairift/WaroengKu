import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { buatDataUji, tutupKoneksi } from '../helpers/db.js';
import { buatProduk, tambahSatuanProduk, ubahProduk } from '../../src/services/product.service.js';
import { productUnits, products, units } from '../../src/db/schema.js';

let ctx;

beforeEach(async () => {
  ctx = await buatDataUji();
});

afterAll(async () => {
  await tutupKoneksi();
});

/** Mengambil id satuan berdasarkan kode, supaya test tidak bergantung urutan insert. */
async function idSatuan(kode) {
  const [baris] = await ctx.db.select({ id: units.id }).from(units).where(eq(units.kode, kode)).limit(1);
  if (!baris) throw new Error(`Satuan "${kode}" tidak ada di data uji.`);
  return baris.id;
}

describe('satuan tambahan produk', () => {
  it('menyimpan satuan tambahan dengan faktor konversi dan harga jualnya', async () => {
    const unitId = await idSatuan('kg');

    const produkId = await tambahSatuanProduk(
      ctx.produk.id,
      { unitId, faktorKonversi: '1000', hargaJual: '45000' },
      ctx.pengguna,
    );

    const [baris] = await ctx.db
      .select()
      .from(productUnits)
      .where(and(eq(productUnits.productId, ctx.produk.id), eq(productUnits.unitId, unitId)))
      .limit(1);

    expect(baris).toBeTruthy();
    expect(Number(baris.faktorKonversi)).toBe(1000);
    expect(Number(baris.hargaJual)).toBe(45000);
    expect(baris.unitId).toBe(unitId);
    expect(produkId).toBeUndefined();
  });

  it('menolak satuan tambahan tanpa satuan yang dipilih', async () => {
    await expect(
      tambahSatuanProduk(ctx.produk.id, { faktorKonversi: '1000', hargaJual: '45000' }, ctx.pengguna),
    ).rejects.toMatchObject({
      status: 422,
      fieldErrors: expect.objectContaining({ unitId: expect.any(String) }),
    });
  });

  it('menolak satuan tambahan yang sama dengan satuan dasar', async () => {
    const pcsId = await idSatuan('pcs');

    await expect(
      tambahSatuanProduk(ctx.produk.id, { unitId: pcsId, faktorKonversi: '1', hargaJual: '3000' }, ctx.pengguna),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('menolak faktor konversi nol', async () => {
    const unitId = await idSatuan('kg');

    await expect(
      tambahSatuanProduk(ctx.produk.id, { unitId, faktorKonversi: '0', hargaJual: '45000' }, ctx.pengguna),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('satuan dasar wajib', () => {
  it('menolak produk baru tanpa satuan dasar', async () => {
    await expect(
      buatProduk(
        {
          nama: 'Produk Tanpa Satuan',
          satuanDasarId: '',
          hargaBeli: '1000',
          hargaJual: '1500',
        },
        ctx.pengguna,
      ),
    ).rejects.toMatchObject({
      status: 422,
      fieldErrors: expect.objectContaining({ satuanDasarId: expect.any(String) }),
    });
  });

  it('menyimpan produk baru dengan satuan dasar yang dipilih', async () => {
    const pcsId = await idSatuan('pcs');

    const produkId = await buatProduk(
      {
        nama: 'Teh Kotak',
        satuanDasarId: pcsId,
        hargaBeli: '3000',
        hargaJual: '4000',
        lacakStok: true,
      },
      ctx.pengguna,
    );

    const [baris] = await ctx.db
      .select({ satuanDasarId: products.satuanDasarId })
      .from(products)
      .where(eq(products.id, produkId));

    expect(baris.satuanDasarId).toBe(pcsId);
  });
});

describe('ubah produk', () => {
  it('memperbarui harga jual tanpa menghapus satuan dasar', async () => {
    const pcsId = await idSatuan('pcs');

    await ubahProduk(
      ctx.produk.id,
      {
        nama: 'Indomie Goreng',
        satuanDasarId: pcsId,
        hargaBeli: '2500',
        hargaJual: '3500',
        lacakStok: true,
      },
      ctx.pengguna,
    );

    const [baris] = await ctx.db
      .select({ hargaJual: products.hargaJual, satuanDasarId: products.satuanDasarId })
      .from(products)
      .where(eq(products.id, ctx.produk.id));

    expect(Number(baris.hargaJual)).toBe(3500);
    expect(baris.satuanDasarId).toBe(pcsId);
  });
});
