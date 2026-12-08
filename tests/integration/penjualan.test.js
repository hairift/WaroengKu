import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buatDataUji, tutupKoneksi } from '../helpers/db.js';
import { buatPenjualan, batalkanPenjualan, returPenjualan, ambilPenjualan } from '../../src/services/sale.service.js';
import { sesuaikanStok } from '../../src/services/inventory.service.js';
import { bayarPiutang, daftarPiutang } from '../../src/services/customer.service.js';
import { cashMovements, products, receivables, sales, stockMovements } from '../../src/db/schema.js';
import { keSen } from '../../src/lib/money.js';

let ctx;

beforeEach(async () => {
  ctx = await buatDataUji();
  await sesuaikanStok({
    productId: ctx.produk.id,
    stokBaru: '100',
    alasan: 'Stok awal pengujian',
    pengguna: ctx.pengguna,
  });
});

afterAll(async () => {
  await tutupKoneksi();
});

async function stokSekarang() {
  const [baris] = await ctx.db.select({ stok: products.stok }).from(products).where(eq(products.id, ctx.produk.id));
  return baris.stok;
}

describe('penjualan tunai', () => {
  it('mengurangi stok dan menambah kas tanpa membuat piutang', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '2' }],
        pembayaran: [{ metode: 'tunai', jumlah: '6000.00' }],
      },
      ctx.pengguna,
    );

    expect(hasil.totalSen).toBe(600000);
    expect(await stokSekarang()).toBe('98.000');

    const [penjualan] = await ctx.db.select().from(sales).where(eq(sales.id, hasil.id));
    expect(penjualan.statusPembayaran).toBe('lunas');
    expect(keSen(penjualan.sisaTagihan)).toBe(0);

    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, hasil.id));
    expect(piutang).toBeUndefined();

    const [kas] = await ctx.db
      .select()
      .from(cashMovements)
      .where(eq(cashMovements.referensiId, hasil.id));
    expect(kas.jenis).toBe('masuk');
    expect(keSen(kas.jumlah)).toBe(600000);

    const mutasi = await ctx.db.select().from(stockMovements).where(eq(stockMovements.referensiId, hasil.id));
    expect(mutasi).toHaveLength(1);
    expect(mutasi[0].jenis).toBe('penjualan');
    expect(mutasi[0].perubahan).toBe('-2.000');
  });

  it('menghitung kembalian dari uang yang diterima', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '1' }],
        pembayaran: [{ metode: 'tunai', jumlah: '10000.00' }],
      },
      ctx.pengguna,
    );

    expect(hasil.totalSen).toBe(300000);
    const [penjualan] = await ctx.db.select().from(sales).where(eq(sales.id, hasil.id));
    expect(keSen(penjualan.diterima)).toBe(1000000);
    expect(keSen(penjualan.kembalian)).toBe(700000);
  });

  it('menolak penjualan melebihi stok tersedia', async () => {
    await expect(
      buatPenjualan(
        {
          items: [{ productId: ctx.produk.id, qty: '500' }],
          pembayaran: [{ metode: 'tunai', jumlah: '1500000.00' }],
        },
        ctx.pengguna,
      ),
    ).rejects.toThrow(/tidak cukup/i);

    expect(await stokSekarang()).toBe('100.000');
    const semua = await ctx.db.select().from(sales);
    expect(semua).toHaveLength(0);
  });

  it('menghitung satuan tambahan menjadi satuan dasar', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, productUnitId: ctx.satuanDus.id, qty: '1' }],
        pembayaran: [{ metode: 'tunai', jumlah: '34000.00' }],
      },
      ctx.pengguna,
    );

    expect(hasil.totalSen).toBe(3400000);
    expect(await stokSekarang()).toBe('88.000');
  });
});

describe('penjualan kredit dan piutang', () => {
  it('membuat piutang penuh saat tidak ada pembayaran', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '4' }],
        customerId: ctx.pelanggan.id,
        pembayaran: [],
      },
      ctx.pengguna,
    );

    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, hasil.id));
    expect(piutang.status).toBe('belum_bayar');
    expect(keSen(piutang.total)).toBe(1200000);

    const kas = await ctx.db.select().from(cashMovements).where(eq(cashMovements.referensiId, hasil.id));
    expect(kas).toHaveLength(0);
  });

  it('mencatat sisa piutang saat dibayar sebagian', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '4' }],
        customerId: ctx.pelanggan.id,
        pembayaran: [{ metode: 'tunai', jumlah: '5000.00' }],
      },
      ctx.pengguna,
    );

    // Piutang menyimpan sisa tagihan, bukan total nota.
    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, hasil.id));
    expect(piutang.status).toBe('belum_bayar');
    expect(keSen(piutang.total)).toBe(700000);

    const [penjualan] = await ctx.db.select().from(sales).where(eq(sales.id, hasil.id));
    expect(penjualan.statusPembayaran).toBe('sebagian');
  });

  it('menolak kredit tanpa pelanggan', async () => {
    await expect(
      buatPenjualan({ items: [{ productId: ctx.produk.id, qty: '1' }], pembayaran: [] }, ctx.pengguna),
    ).rejects.toThrow(/pelanggan/i);
  });

  it('menolak kredit melebihi batas bon pelanggan', async () => {
    await sesuaikanStok({
      productId: ctx.produk.id,
      stokBaru: '500',
      alasan: 'Tambah stok untuk uji batas bon',
      pengguna: ctx.pengguna,
    });

    await expect(
      buatPenjualan(
        {
          items: [{ productId: ctx.produk.id, qty: '200' }],
          customerId: ctx.pelanggan.id,
          pembayaran: [],
        },
        ctx.pengguna,
      ),
    ).rejects.toThrow(/batas/i);
  });

  it('menerima pembayaran piutang sebagian lalu lunas', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '4' }],
        customerId: ctx.pelanggan.id,
        pembayaran: [],
      },
      ctx.pengguna,
    );

    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, hasil.id));

    const pertama = await bayarPiutang(piutang.id, {
      jumlah: '5000.00',
      metode: 'tunai',
      pengguna: ctx.pengguna,
    });
    expect(pertama.lunas).toBe(false);
    expect(pertama.sisaSen).toBe(700000);

    const kedua = await bayarPiutang(piutang.id, {
      jumlah: '7000.00',
      metode: 'tunai',
      pengguna: ctx.pengguna,
    });
    expect(kedua.lunas).toBe(true);
    expect(kedua.sisaSen).toBe(0);

    const daftar = await daftarPiutang({ status: 'semua' });
    expect(daftar.totalSisaSen).toBe(0);

    const [penjualan] = await ctx.db.select().from(sales).where(eq(sales.id, hasil.id));
    expect(penjualan.statusPembayaran).toBe('lunas');
  });

  it('menolak pembayaran piutang melebihi sisa', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '2' }],
        customerId: ctx.pelanggan.id,
        pembayaran: [],
      },
      ctx.pengguna,
    );
    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, hasil.id));

    await expect(
      bayarPiutang(piutang.id, { jumlah: '9000.00', metode: 'tunai', pengguna: ctx.pengguna }),
    ).rejects.toThrow(/melebihi/i);
  });
});

describe('idempotensi transaksi', () => {
  it('kunci idempotensi yang sama tidak menggandakan penjualan', async () => {
    const input = {
      items: [{ productId: ctx.produk.id, qty: '1' }],
      pembayaran: [{ metode: 'tunai', jumlah: '3000.00' }],
      idempotencyKey: 'kunci-uji-1',
    };

    const pertama = await buatPenjualan(input, ctx.pengguna);
    const kedua = await buatPenjualan(input, ctx.pengguna);

    expect(kedua.id).toBe(pertama.id);
    expect(await stokSekarang()).toBe('99.000');
    const semua = await ctx.db.select().from(sales);
    expect(semua).toHaveLength(1);
  });
});

describe('pembatalan dan retur', () => {
  it('pembatalan mengembalikan stok dan mengeluarkan kas', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '3' }],
        pembayaran: [{ metode: 'tunai', jumlah: '9000.00' }],
      },
      ctx.pengguna,
    );

    expect(await stokSekarang()).toBe('97.000');

    await batalkanPenjualan(hasil.id, { alasan: 'Salah input', pengguna: ctx.pengguna });

    expect(await stokSekarang()).toBe('100.000');
    const [penjualan] = await ctx.db.select().from(sales).where(eq(sales.id, hasil.id));
    expect(penjualan.status).toBe('dibatalkan');

    const kas = await ctx.db.select().from(cashMovements).where(eq(cashMovements.referensiId, hasil.id));
    const keluar = kas.filter((k) => k.jenis === 'keluar');
    expect(keluar).toHaveLength(1);
    expect(keSen(keluar[0].jumlah)).toBe(900000);
  });

  it('pembatalan dua kali ditolak', async () => {
    const hasil = await buatPenjualan(
      { items: [{ productId: ctx.produk.id, qty: '1' }], pembayaran: [{ metode: 'tunai', jumlah: '3000.00' }] },
      ctx.pengguna,
    );
    await batalkanPenjualan(hasil.id, { alasan: 'Batal pertama', pengguna: ctx.pengguna });
    await expect(
      batalkanPenjualan(hasil.id, { alasan: 'Batal kedua', pengguna: ctx.pengguna }),
    ).rejects.toThrow(/sudah dibatalkan/i);
  });

  it('retur sebagian mengembalikan stok sesuai jumlah yang diretur', async () => {
    const hasil = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '5' }],
        pembayaran: [{ metode: 'tunai', jumlah: '15000.00' }],
      },
      ctx.pengguna,
    );
    expect(await stokSekarang()).toBe('95.000');

    const detail = await ambilPenjualan(hasil.id);
    const item = detail.item[0];

    await returPenjualan(hasil.id, {
      items: [{ saleItemId: item.id, qty: '2' }],
      alasan: 'Barang rusak',
      kembalikanUang: true,
      pengguna: ctx.pengguna,
    });

    expect(await stokSekarang()).toBe('97.000');
  });
});
