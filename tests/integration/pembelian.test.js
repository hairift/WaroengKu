import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buatDataUji, tutupKoneksi } from '../helpers/db.js';
import { buatPembelian, bayarUtang, daftarUtang, ambilPembelian } from '../../src/services/purchase.service.js';
import { cashMovements, payables, products, stockMovements } from '../../src/db/schema.js';
import { keSen } from '../../src/lib/money.js';

let ctx;

beforeEach(async () => {
  ctx = await buatDataUji();
});

afterAll(async () => {
  await tutupKoneksi();
});

async function produkSekarang() {
  const [baris] = await ctx.db.select().from(products).where(eq(products.id, ctx.produk.id));
  return baris;
}

describe('pembelian tunai', () => {
  it('menambah stok, mencatat kas keluar, dan memperbarui harga beli rata-rata', async () => {
    const hasil = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '2500.00' }],
        metodePembayaran: 'tunai',
      },
      ctx.pengguna,
    );

    expect(hasil.totalSen).toBe(2500000);
    expect(hasil.sisaSen).toBe(0);

    const produk = await produkSekarang();
    expect(produk.stok).toBe('10.000');
    // Beli 10 @ 2500 dari stok 0 @ 2500 tetap 2500.
    expect(keSen(produk.hargaBeli)).toBe(250000);

    const mutasi = await ctx.db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.referensiId, hasil.id));
    expect(mutasi).toHaveLength(1);
    expect(mutasi[0].jenis).toBe('pembelian');
    expect(mutasi[0].perubahan).toBe('10.000');

    const kas = await ctx.db.select().from(cashMovements).where(eq(cashMovements.referensiId, hasil.id));
    expect(kas).toHaveLength(1);
    expect(kas[0].jenis).toBe('keluar');
    expect(keSen(kas[0].jumlah)).toBe(2500000);
  });

  it('menghitung harga beli rata-rata bergerak', async () => {
    await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '2000.00' }],
        metodePembayaran: 'tunai',
      },
      ctx.pengguna,
    );
    await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '3000.00' }],
        metodePembayaran: 'tunai',
      },
      ctx.pengguna,
    );

    const produk = await produkSekarang();
    expect(produk.stok).toBe('20.000');
    // (10x2000 + 10x3000) / 20 = 2500
    expect(keSen(produk.hargaBeli)).toBe(250000);
  });

  it('mengubah jumlah satuan tambahan menjadi satuan dasar', async () => {
    await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, productUnitId: ctx.satuanDus.id, qty: '2', hargaSatuan: '28000.00' }],
        metodePembayaran: 'tunai',
      },
      ctx.pengguna,
    );

    const produk = await produkSekarang();
    expect(produk.stok).toBe('24.000');
  });
});

describe('pembelian kredit', () => {
  it('tidak mengeluarkan kas dan membuat utang sebesar sisa', async () => {
    const hasil = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '2500.00' }],
        metodePembayaran: 'kredit',
        dibayar: '0',
        jatuhTempo: '2026-12-31',
      },
      ctx.pengguna,
    );

    expect(hasil.sisaSen).toBe(2500000);

    const kas = await ctx.db.select().from(cashMovements).where(eq(cashMovements.referensiId, hasil.id));
    expect(kas).toHaveLength(0);

    const [utang] = await ctx.db.select().from(payables).where(eq(payables.purchaseId, hasil.id));
    expect(utang.status).toBe('belum_bayar');
    expect(keSen(utang.total)).toBe(2500000);
    expect(new Date(utang.jatuhTempo).toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('mencatat kas keluar hanya sebesar uang muka', async () => {
    const hasil = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '2500.00' }],
        metodePembayaran: 'kredit',
        dibayar: '10000.00',
      },
      ctx.pengguna,
    );

    expect(hasil.sisaSen).toBe(1500000);

    const kas = await ctx.db.select().from(cashMovements).where(eq(cashMovements.referensiId, hasil.id));
    expect(kas).toHaveLength(1);
    expect(keSen(kas[0].jumlah)).toBe(1000000);
  });

  it('menolak pembayaran melebihi total pembelian', async () => {
    await expect(
      buatPembelian(
        {
          supplierId: ctx.supplier.id,
          items: [{ productId: ctx.produk.id, qty: '1', hargaSatuan: '2500.00' }],
          metodePembayaran: 'tunai',
          dibayar: '9000.00',
        },
        ctx.pengguna,
      ),
    ).rejects.toThrow(/melebihi/i);
  });
});

describe('pembayaran utang supplier', () => {
  it('mengurangi sisa utang dan mencatat kas keluar', async () => {
    const pembelian = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '10', hargaSatuan: '2500.00' }],
        metodePembayaran: 'kredit',
        dibayar: '0',
      },
      ctx.pengguna,
    );

    const [utang] = await ctx.db.select().from(payables).where(eq(payables.purchaseId, pembelian.id));

    const sebagian = await bayarUtang(utang.id, {
      jumlah: '10000.00',
      metode: 'tunai',
      pengguna: ctx.pengguna,
    });
    expect(sebagian.status).toBe('sebagian');
    expect(sebagian.sisaSen).toBe(1500000);

    const lunas = await bayarUtang(utang.id, {
      jumlah: '15000.00',
      metode: 'transfer',
      pengguna: ctx.pengguna,
    });
    expect(lunas.status).toBe('lunas');
    expect(lunas.sisaSen).toBe(0);

    const daftar = await daftarUtang({ status: 'semua' });
    expect(daftar.totalSisaSen).toBe(0);

    const detail = await ambilPembelian(pembelian.id);
    expect(detail.pembayaran).toHaveLength(2);
    expect(keSen(detail.dibayar)).toBe(2500000);
  });

  it('menolak pembayaran melebihi sisa utang', async () => {
    const pembelian = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '2', hargaSatuan: '2500.00' }],
        metodePembayaran: 'kredit',
        dibayar: '0',
      },
      ctx.pengguna,
    );
    const [utang] = await ctx.db.select().from(payables).where(eq(payables.purchaseId, pembelian.id));

    await expect(
      bayarUtang(utang.id, { jumlah: '9000.00', metode: 'tunai', pengguna: ctx.pengguna }),
    ).rejects.toThrow(/melebihi/i);
  });

  it('menolak pembayaran pada utang yang sudah lunas', async () => {
    const pembelian = await buatPembelian(
      {
        supplierId: ctx.supplier.id,
        items: [{ productId: ctx.produk.id, qty: '1', hargaSatuan: '2500.00' }],
        metodePembayaran: 'kredit',
        dibayar: '0',
      },
      ctx.pengguna,
    );
    const [utang] = await ctx.db.select().from(payables).where(eq(payables.purchaseId, pembelian.id));
    await bayarUtang(utang.id, { jumlah: '2500.00', metode: 'tunai', pengguna: ctx.pengguna });

    await expect(
      bayarUtang(utang.id, { jumlah: '100.00', metode: 'tunai', pengguna: ctx.pengguna }),
    ).rejects.toThrow(/lunas/i);
  });
});
