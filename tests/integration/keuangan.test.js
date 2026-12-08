import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buatDataUji, tutupKoneksi } from '../helpers/db.js';
import {
  arusKas,
  bukaSesiKas,
  catatKasMasuk,
  catatPengeluaran,
  catatPrive,
  daftarAkunKasDenganSaldo,
  daftarMutasiKas,
  daftarPengeluaran,
  sesiKasAktif,
  totalSaldoKas,
  transferKas,
  tutupSesiKas,
} from '../../src/services/finance.service.js';
import { buatPenjualan } from '../../src/services/sale.service.js';
import { bayarPiutang } from '../../src/services/customer.service.js';
import { sesuaikanStok } from '../../src/services/inventory.service.js';
import { labaRugi, ringkasanPenjualan } from '../../src/services/report.service.js';
import { cashMovements, receivables } from '../../src/db/schema.js';
import { keSen } from '../../src/lib/money.js';
import { hariIniJakarta } from '../../src/lib/dates.js';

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

describe('pengeluaran', () => {
  it('mengurangi saldo kas dan tercatat di mutasi', async () => {
    await catatKasMasuk({
      jumlah: '100000.00',
      keterangan: 'Modal awal',
      cashAccountId: ctx.akunTunai,
      pengguna: ctx.pengguna,
    });

    await catatPengeluaran(
      {
        keterangan: 'Bayar listrik',
        jumlah: '35000.00',
        tanggal: hariIniJakarta(),
        metode: 'tunai',
        categoryId: null,
      },
      ctx.pengguna,
    );

    expect(await totalSaldoKas()).toBe(6500000);

    const daftar = await daftarPengeluaran({ dari: hariIniJakarta(), sampai: hariIniJakarta() });
    expect(daftar.totalSen).toBe(3500000);
    expect(daftar.baris[0].keterangan).toBe('Bayar listrik');
  });

  it('menolak pengeluaran tanpa keterangan', async () => {
    await expect(
      catatPengeluaran(
        { keterangan: '', jumlah: '1000.00', tanggal: hariIniJakarta(), metode: 'tunai' },
        ctx.pengguna,
      ),
    ).rejects.toThrow(/keterangan/i);
  });
});

describe('kas masuk dan prive', () => {
  it('menambah saldo lewat kas masuk', async () => {
    await catatKasMasuk({
      jumlah: '250000.00',
      keterangan: 'Tambah modal',
      cashAccountId: ctx.akunTunai,
      pengguna: ctx.pengguna,
    });

    const akun = await daftarAkunKasDenganSaldo();
    const tunai = akun.find((a) => a.id === ctx.akunTunai);
    expect(tunai.saldoSen).toBe(25000000);
  });

  it('menolak prive melebihi saldo kas', async () => {
    await catatKasMasuk({
      jumlah: '50000.00',
      keterangan: 'Modal',
      cashAccountId: ctx.akunTunai,
      pengguna: ctx.pengguna,
    });

    await expect(
      catatPrive({
        jumlah: '90000.00',
        keterangan: 'Ambil terlalu banyak',
        cashAccountId: ctx.akunTunai,
        pengguna: ctx.pengguna,
      }),
    ).rejects.toThrow(/saldo kas tidak cukup/i);
  });

  it('memindahkan saldo antar akun lewat transfer', async () => {
    await catatKasMasuk({
      jumlah: '100000.00',
      keterangan: 'Modal',
      cashAccountId: ctx.akunTunai,
      pengguna: ctx.pengguna,
    });

    await transferKas({
      dariAkunId: ctx.akunTunai,
      keAkunId: ctx.akunBank,
      jumlah: '40000.00',
      keterangan: 'Setor ke bank',
      pengguna: ctx.pengguna,
    });

    const akun = await daftarAkunKasDenganSaldo();
    expect(akun.find((a) => a.id === ctx.akunTunai).saldoSen).toBe(6000000);
    expect(akun.find((a) => a.id === ctx.akunBank).saldoSen).toBe(4000000);
    // Transfer tidak mengubah total kas.
    expect(await totalSaldoKas()).toBe(10000000);
  });

  it('menolak transfer ke akun yang sama', async () => {
    await expect(
      transferKas({
        dariAkunId: ctx.akunTunai,
        keAkunId: ctx.akunTunai,
        jumlah: '1000.00',
        pengguna: ctx.pengguna,
      }),
    ).rejects.toThrow(/tidak boleh sama/i);
  });
});

describe('sesi kas', () => {
  it('membuka sesi lalu menutupnya tanpa selisih', async () => {
    await bukaSesiKas({ modalAwal: '50000.00', cashAccountId: ctx.akunTunai, pengguna: ctx.pengguna });

    const aktif = await sesiKasAktif(ctx.pengguna.id);
    expect(aktif.status).toBe('terbuka');

    await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '1' }],
        pembayaran: [{ metode: 'tunai', jumlah: '3000.00' }],
      },
      ctx.pengguna,
    );

    const hasil = await tutupSesiKas({ kasFisik: '53000.00', pengguna: ctx.pengguna });
    expect(hasil.kasSistemSen).toBe(5300000);
    expect(hasil.selisihSen).toBe(0);

    expect(await sesiKasAktif(ctx.pengguna.id)).toBeNull();
  });

  it('mencatat selisih bila uang fisik kurang', async () => {
    await bukaSesiKas({ modalAwal: '50000.00', cashAccountId: ctx.akunTunai, pengguna: ctx.pengguna });
    const hasil = await tutupSesiKas({ kasFisik: '45000.00', pengguna: ctx.pengguna });
    expect(hasil.selisihSen).toBe(-500000);
  });

  it('menolak membuka dua sesi sekaligus', async () => {
    await bukaSesiKas({ modalAwal: '0', cashAccountId: ctx.akunTunai, pengguna: ctx.pengguna });
    await expect(
      bukaSesiKas({ modalAwal: '0', cashAccountId: ctx.akunTunai, pengguna: ctx.pengguna }),
    ).rejects.toThrow(/masih ada sesi/i);
  });
});

describe('arus kas', () => {
  it('meringkas uang masuk dan keluar per sumber', async () => {
    await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '2' }],
        pembayaran: [{ metode: 'tunai', jumlah: '6000.00' }],
      },
      ctx.pengguna,
    );
    await catatPengeluaran(
      {
        keterangan: 'Beli plastik',
        jumlah: '1000.00',
        tanggal: hariIniJakarta(),
        metode: 'tunai',
      },
      ctx.pengguna,
    );

    const arus = await arusKas({ dari: hariIniJakarta(), sampai: hariIniJakarta() });
    expect(arus.totalMasukSen).toBe(600000);
    expect(arus.totalKeluarSen).toBe(100000);
    expect(arus.selisihSen).toBe(500000);

    const mutasi = await daftarMutasiKas({ cashAccountId: ctx.akunTunai });
    expect(mutasi.total).toBe(2);
  });
});

describe('laporan tidak menghitung ganda', () => {
  it('pembayaran piutang tidak menambah omzet', async () => {
    const penjualan = await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '4' }],
        customerId: ctx.pelanggan.id,
        pembayaran: [],
      },
      ctx.pengguna,
    );

    const [piutang] = await ctx.db.select().from(receivables).where(eq(receivables.saleId, penjualan.id));
    await bayarPiutang(piutang.id, { jumlah: '12000.00', metode: 'tunai', pengguna: ctx.pengguna });

    const ringkasan = await ringkasanPenjualan({ dari: hariIniJakarta(), sampai: hariIniJakarta() });
    expect(ringkasan.omzetSen).toBe(1200000);
    expect(ringkasan.jumlahTransaksi).toBe(1);

    const kas = await ctx.db.select().from(cashMovements);
    const masuk = kas.filter((k) => k.jenis === 'masuk');
    expect(masuk).toHaveLength(1);
    expect(masuk[0].sumber).toBe('pembayaran_piutang');
  });

  it('laba bersih mengurangi pengeluaran operasional', async () => {
    await buatPenjualan(
      {
        items: [{ productId: ctx.produk.id, qty: '10' }],
        pembayaran: [{ metode: 'tunai', jumlah: '30000.00' }],
      },
      ctx.pengguna,
    );
    await catatPengeluaran(
      { keterangan: 'Sewa lapak', jumlah: '2000.00', tanggal: hariIniJakarta(), metode: 'tunai' },
      ctx.pengguna,
    );

    const laporan = await labaRugi({ dari: hariIniJakarta(), sampai: hariIniJakarta() });
    expect(laporan.omzetSen).toBe(3000000);
    expect(laporan.hppSen).toBe(2500000);
    expect(laporan.labaKotorSen).toBe(500000);
    expect(laporan.totalPengeluaranSen).toBe(200000);
    expect(laporan.labaBersihSen).toBe(300000);

    expect(laporan.omzetBersihSen).toBe(3000000);
  });
});
