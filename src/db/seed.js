import { eq } from 'drizzle-orm';
import { getDb, tutupKoneksi } from './client.js';
import {
  cashAccounts,
  categories,
  expenseCategories,
  productUnits,
  products,
  shops,
  units,
  users,
} from './schema.js';
import { kosongkanSemuaTabel } from './reset.js';
import { hashKataSandi } from '../lib/auth/password.js';
import { awalHariJakarta, geserTanggal, hariIniJakarta } from '../lib/dates.js';
import { buatProduk } from '../services/product.service.js';
import { buatPenjualan } from '../services/sale.service.js';
import { buatPembelian } from '../services/purchase.service.js';
import { bayarPiutang, buatPelanggan } from '../services/customer.service.js';
import { buatSupplier } from '../services/supplier.service.js';
import { buatKategoriPengeluaran, catatKasMasuk, catatPengeluaran } from '../services/finance.service.js';

const adalahProduction = process.env.NODE_ENV === 'production';
if (adalahProduction && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
  console.error(
    '[WaroengKu] Seed ditolak: NODE_ENV=production. Seed berisi data demo dan akun contoh.\n' +
      'Jika benar-benar diperlukan, jalankan dengan SEED_ALLOW_PRODUCTION=true.',
  );
  process.exit(1);
}

/**
 * Membuat Date untuk jam tertentu pada tanggal Jakarta.
 * Ditambahkan sebagai selisih milidetik dari tengah malam Jakarta agar tidak
 * bergeser ke hari sebelumnya seperti bila memakai setUTCHours.
 */
const denganJam = (tanggal, jam, menit = 0) => {
  const tengahMalamJakarta = awalHariJakarta(tanggal);
  return new Date(tengahMalamJakarta.getTime() + (jam * 60 + menit) * 60_000);
};

async function seed() {
  const mulai = Date.now();
  console.log('[WaroengKu] Menyiapkan data awal...');
  await kosongkanSemuaTabel();
  const db = getDb();

  /* ---------------- Profil warung ---------------- */
  await db.insert(shops).values({
    nama: 'Waroeng Bu Siti',
    alamat: 'Jl. Melati No. 12, RT 03/RW 05, Bandung',
    telepon: '0812-3456-7890',
    footerNota: 'Terima kasih sudah berbelanja. Barang yang sudah dibeli tidak dapat ditukar.',
    pajakAktif: false,
    pajakPersen: '0.00',
    ukuranKertasNota: '58mm',
    stokMinimalDefault: '5.000',
  });

  /* ---------------- Akun kas ---------------- */
  await db.insert(cashAccounts).values([
    { nama: 'Kas Toko', jenis: 'tunai', saldoAwal: '500000.00' },
    { nama: 'Bank BRI', jenis: 'bank', saldoAwal: '1500000.00' },
    { nama: 'QRIS', jenis: 'qris', saldoAwal: '0.00' },
  ]);

  /* ---------------- Satuan ---------------- */
  await db.insert(units).values([
    { nama: 'Pcs', kode: 'pcs', bolehPecahan: false },
    { nama: 'Dus', kode: 'dus', bolehPecahan: false },
    { nama: 'Pack', kode: 'pack', bolehPecahan: false },
    { nama: 'Bungkus', kode: 'bks', bolehPecahan: false },
    { nama: 'Sachet', kode: 'sachet', bolehPecahan: false },
    { nama: 'Botol', kode: 'botol', bolehPecahan: false },
    { nama: 'Kilogram', kode: 'kg', bolehPecahan: true },
    { nama: 'Liter', kode: 'liter', bolehPecahan: true },
    { nama: 'Ikat', kode: 'ikat', bolehPecahan: false },
    { nama: 'Botol Kaca', kode: 'btl', bolehPecahan: false },
    { nama: 'Tabung', kode: 'tabung', bolehPecahan: false },
    { nama: 'Galon', kode: 'galon', bolehPecahan: false },
    { nama: 'Renceng', kode: 'renceng', bolehPecahan: false },
  ]);

  const daftarSatuan = await db.select().from(units);

  // Gagal keras bila kode satuan tidak dikenal, supaya data seed tidak pernah
  // diam-diam menyimpan produk tanpa satuan dasar.
  const idSatuan = (kode) => {
    const satuan = daftarSatuan.find((s) => s.kode === kode);
    if (!satuan) throw new Error(`Satuan "${kode}" belum terdaftar di seed.`);
    return satuan.id;
  };

  /* ---------------- Kategori ---------------- */
  await db.insert(categories).values([
    { nama: 'Makanan Ringan', urutan: 1 },
    { nama: 'Minuman', urutan: 2 },
    { nama: 'Sembako', urutan: 3 },
    { nama: 'Mie Instan', urutan: 4 },
    { nama: 'Perlengkapan Mandi', urutan: 5 },
    { nama: 'Kebutuhan Rumah', urutan: 6 },
  ]);
  const daftarKategori = await db.select().from(categories);
  const idKategori = (nama) => daftarKategori.find((k) => k.nama === nama)?.id ?? null;

  /* ---------------- Kategori pengeluaran ---------------- */
  for (const nama of [
    'Belanja stok',
    'Listrik',
    'Air',
    'Internet',
    'Transportasi',
    'Gaji',
    'Sewa',
    'Perawatan',
    'Lainnya',
  ]) {
    await buatKategoriPengeluaran(nama);
  }
  const kategoriPengeluaran = await db.select().from(expenseCategories);
  const idPengeluaran = (nama) => kategoriPengeluaran.find((k) => k.nama === nama)?.id ?? null;

  /* ---------------- Pengguna ---------------- */
  const daftarPengguna = [
    {
      nama: 'Siti Nurhaliza',
      email: process.env.SEED_OWNER_EMAIL ?? 'owner@waroengku.local',
      kataSandi: process.env.SEED_OWNER_PASSWORD ?? 'Waroeng123!',
      peran: 'owner',
    },
    {
      nama: 'Andi Pratama',
      email: process.env.SEED_ADMIN_EMAIL ?? 'admin@waroengku.local',
      kataSandi: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!',
      peran: 'admin',
    },
    {
      nama: 'Rina Kasir',
      email: process.env.SEED_CASHIER_EMAIL ?? 'kasir@waroengku.local',
      kataSandi: process.env.SEED_CASHIER_PASSWORD ?? 'Kasir123!',
      peran: 'kasir',
    },
  ];

  for (const orang of daftarPengguna) {
    await db.insert(users).values({
      nama: orang.nama,
      email: orang.email.toLowerCase(),
      kataSandiHash: await hashKataSandi(orang.kataSandi),
      peran: orang.peran,
    });
  }

  const [owner] = await db.select().from(users).where(eq(users.peran, 'owner')).limit(1);
  const [kasir] = await db.select().from(users).where(eq(users.peran, 'kasir')).limit(1);

  /* ---------------- Supplier ---------------- */
  const supplierSembako = await buatSupplier({
    nama: 'PT Sumber Rejeki',
    kontak: 'Pak Hendra',
    telepon: '022-7654321',
    email: 'sales@sumberrejeki.co.id',
    alamat: 'Jl. Soekarno Hatta No. 88, Bandung',
  });
  const supplierMinuman = await buatSupplier({
    nama: 'CV Aneka Minuman',
    kontak: 'Bu Lestari',
    telepon: '0813-2211-3344',
    alamat: 'Jl. Kopo No. 45, Bandung',
  });
  await buatSupplier({
    nama: 'Toko Grosir Berkah',
    kontak: 'Pak Ahmad',
    telepon: '0857-8899-1122',
    alamat: 'Pasar Baru Lantai 2 Blok C, Bandung',
  });

  /* ---------------- Pelanggan ---------------- */
  const pelangganSiti = await buatPelanggan({
    nama: 'Bu Siti (Warung Makan)',
    telepon: '0812-1111-2222',
    alamat: 'Jl. Kenanga No. 5',
    catatan: 'Langganan belanja mingguan, biasa bayar tempo.',
    limitKredit: '500000',
  });
  await buatPelanggan({
    nama: 'Pak Budi',
    telepon: '0813-3333-4444',
    alamat: 'Jl. Anggrek No. 21',
    limitKredit: '300000',
  });
  await buatPelanggan({
    nama: 'Ibu Rina',
    telepon: '0857-5555-6666',
    catatan: 'Sering membeli minuman kemasan.',
    limitKredit: '0',
  });

  /* ---------------- Produk ---------------- */
  // `foto` merujuk ke berkas di public/gambar/produk/. Foto ini hanya contoh
  // untuk data demo; pengguna bisa menggantinya lewat tombol ganti foto di kasir.
  const dataProduk = [
    { nama: 'Indomie Goreng', kategori: 'Mie Instan', satuan: 'pcs', beli: 2900, jual: 3500, stok: 48, min: 12, supplier: supplierSembako, foto: 'indomie-goreng' },
    { nama: 'Indomie Kuah Ayam Bawang', kategori: 'Mie Instan', satuan: 'pcs', beli: 2800, jual: 3500, stok: 36, min: 12, supplier: supplierSembako, foto: 'indomie-kuah' },
    { nama: 'Beng-Beng', kategori: 'Makanan Ringan', satuan: 'pcs', beli: 2000, jual: 2500, stok: 60, min: 15, supplier: supplierSembako, foto: 'beng-beng' },
    { nama: 'Chitato Sapi Panggang 68g', kategori: 'Makanan Ringan', satuan: 'pcs', beli: 8000, jual: 10000, stok: 14, min: 6, supplier: supplierSembako, foto: 'chitato' },
    { nama: 'Taro Net Seaweed', kategori: 'Makanan Ringan', satuan: 'pcs', beli: 6500, jual: 8000, stok: 10, min: 6, supplier: supplierSembako, foto: 'taro-net' },
    { nama: 'Aqua 600ml', kategori: 'Minuman', satuan: 'botol', beli: 3000, jual: 4000, stok: 42, min: 12, supplier: supplierMinuman, foto: 'aqua-600ml' },
    { nama: 'Teh Botol Sosro 350ml', kategori: 'Minuman', satuan: 'botol', beli: 4000, jual: 5000, stok: 28, min: 12, supplier: supplierMinuman, foto: 'teh-botol-sosro' },
    { nama: 'Kopi Kapal Api Sachet', kategori: 'Minuman', satuan: 'sachet', beli: 1200, jual: 2000, stok: 96, min: 24, supplier: supplierSembako, foto: 'kopi-kapal-api' },
    { nama: 'Susu Ultra Milk 250ml', kategori: 'Minuman', satuan: 'pcs', beli: 5000, jual: 6500, stok: 18, min: 6, supplier: supplierMinuman, foto: 'ultra-milk' },
    { nama: 'Beras Premium 5kg', kategori: 'Sembako', satuan: 'pack', beli: 62000, jual: 70000, stok: 9, min: 3, supplier: supplierSembako, foto: 'beras-premium' },
    { nama: 'Telur Ayam', kategori: 'Sembako', satuan: 'kg', beli: 26000, jual: 29000, stok: 18.5, min: 5, supplier: supplierSembako, foto: 'telur-ayam' },
    { nama: 'Gula Pasir', kategori: 'Sembako', satuan: 'kg', beli: 14000, jual: 16000, stok: 12, min: 4, supplier: supplierSembako, foto: 'gula-pasir' },
    { nama: 'Minyak Goreng 1L', kategori: 'Sembako', satuan: 'botol', beli: 15000, jual: 17500, stok: 16, min: 6, supplier: supplierSembako, foto: 'minyak-goreng' },
    { nama: 'Sabun Lifebuoy Batang', kategori: 'Perlengkapan Mandi', satuan: 'pcs', beli: 3500, jual: 4500, stok: 22, min: 8, supplier: supplierSembako, foto: 'lifebuoy' },
    { nama: 'Shampo Sachet Sunsilk', kategori: 'Perlengkapan Mandi', satuan: 'sachet', beli: 500, jual: 1000, stok: 80, min: 20, supplier: supplierSembako, foto: 'sunsilk' },
    { nama: 'Gas LPG 3kg (isi ulang)', kategori: 'Kebutuhan Rumah', satuan: 'tabung', beli: 18000, jual: 22000, stok: 7, min: 4, supplier: supplierSembako, foto: 'lpg-3kg' },
    { nama: 'Air Galon Isi Ulang', kategori: 'Kebutuhan Rumah', satuan: 'galon', beli: 5000, jual: 7000, stok: 5, min: 3, supplier: supplierMinuman, foto: 'galon' },
    { nama: 'Tissue Paseo 250 Sheet', kategori: 'Kebutuhan Rumah', satuan: 'pack', beli: 9000, jual: 11500, stok: 8, min: 3, supplier: supplierSembako, foto: 'paseo' },
  ];

  const petaProduk = {};
  for (const p of dataProduk) {
    const id = await buatProduk(
      {
        nama: p.nama,
        categoryId: idKategori(p.kategori),
        supplierId: p.supplier,
        satuanDasarId: idSatuan(p.satuan),
        hargaBeli: String(p.beli),
        hargaJual: String(p.jual),
        stokAwal: String(p.stok),
        stokMinimal: String(p.min),
        lacakStok: true,
        aktif: true,
        fotoPath: p.foto ? `/gambar/produk/${p.foto}.webp` : null,
      },
      owner,
    );
    petaProduk[p.nama] = id;
  }

  // Contoh produk dengan satuan ganda: dijual per pcs maupun per dus.
  await db.insert(productUnits).values([
    {
      productId: petaProduk['Indomie Goreng'],
      unitId: idSatuan('dus'),
      faktorKonversi: '40.000',
      hargaJual: '135000.00',
    },
    {
      productId: petaProduk['Aqua 600ml'],
      unitId: idSatuan('dus'),
      faktorKonversi: '24.000',
      hargaJual: '90000.00',
    },
    {
      productId: petaProduk['Kopi Kapal Api Sachet'],
      unitId: idSatuan('pack'),
      faktorKonversi: '10.000',
      hargaJual: '18000.00',
    },
  ]);

  /* ---------------- Transaksi demo ---------------- */
  const buatDemo = process.env.SEED_DEMO !== 'false';
  if (buatDemo) {
    console.log('[WaroengKu] Membuat transaksi demo 7 hari terakhir...');
    const hariIni = hariIniJakarta();
    const hari = (mundur) => geserTanggal(hariIni, -mundur);

    const polaPenjualan = [
      { mundur: 6, jam: 8, menit: 15, item: [['Indomie Goreng', 3], ['Kopi Kapal Api Sachet', 2]] },
      { mundur: 6, jam: 10, menit: 40, item: [['Aqua 600ml', 2], ['Beng-Beng', 4]] },
      { mundur: 5, jam: 9, menit: 5, item: [['Teh Botol Sosro 350ml', 3], ['Chitato Sapi Panggang 68g', 1]] },
      { mundur: 5, jam: 16, menit: 20, item: [['Telur Ayam', 2], ['Minyak Goreng 1L', 1]] },
      { mundur: 4, jam: 7, menit: 50, item: [['Beras Premium 5kg', 1], ['Gula Pasir', 2]] },
      { mundur: 4, jam: 13, menit: 10, item: [['Indomie Kuah Ayam Bawang', 5], ['Kopi Kapal Api Sachet', 3]] },
      { mundur: 3, jam: 11, menit: 0, item: [['Aqua 600ml', 6], ['Susu Ultra Milk 250ml', 2]] },
      { mundur: 3, jam: 17, menit: 35, item: [['Sabun Lifebuoy Batang', 3], ['Shampo Sachet Sunsilk', 10]] },
      { mundur: 2, jam: 8, menit: 25, item: [['Indomie Goreng', 4], ['Telur Ayam', 1]] },
      { mundur: 2, jam: 15, menit: 45, item: [['Gas LPG 3kg (isi ulang)', 1]] },
      { mundur: 1, jam: 9, menit: 30, item: [['Beng-Beng', 6], ['Taro Net Seaweed', 2], ['Teh Botol Sosro 350ml', 2]] },
      { mundur: 1, jam: 18, menit: 10, item: [['Tissue Paseo 250 Sheet', 2], ['Air Galon Isi Ulang', 1]] },
      { mundur: 0, jam: 8, menit: 5, item: [['Indomie Goreng', 2], ['Kopi Kapal Api Sachet', 2]] },
      { mundur: 0, jam: 9, menit: 20, item: [['Aqua 600ml', 4], ['Beng-Beng', 3]] },
      { mundur: 0, jam: 10, menit: 45, item: [['Beras Premium 5kg', 1], ['Minyak Goreng 1L', 2], ['Gula Pasir', 1]] },
    ];

    for (const transaksi of polaPenjualan) {
      const tanggal = denganJam(hari(transaksi.mundur), transaksi.jam, transaksi.menit);
      await buatPenjualan(
        {
          items: transaksi.item.map(([nama, qty]) => ({ productId: petaProduk[nama], qty: String(qty) })),
          pembayaran: [{ metode: 'tunai', jumlah: '500000' }],
        },
        transaksi.mundur % 2 === 0 ? kasir : owner,
        { tanggal },
      );
    }

    // Penjualan tempo (utang pelanggan) yang belum lunas
    const penjualanTempo = await buatPenjualan(
      {
        items: [
          { productId: petaProduk['Beras Premium 5kg'], qty: '2' },
          { productId: petaProduk['Minyak Goreng 1L'], qty: '3' },
          { productId: petaProduk['Gula Pasir'], qty: '2' },
        ],
        pembayaran: [],
        customerId: pelangganSiti,
        jatuhTempo: geserTanggal(hariIni, 7),
        catatan: 'Belanja mingguan, dibayar minggu depan.',
      },
      owner,
      { tanggal: denganJam(hari(2), 14, 0) },
    );

    // Pembayaran sebagian piutang untuk menunjukkan status "sebagian"
    const { daftarPiutang } = await import('../services/customer.service.js');
    const piutang = await daftarPiutang({ status: 'belum_bayar' });
    if (piutang.baris.length > 0) {
      await bayarPiutang(
        piutang.baris[0].id,
        { jumlah: '100000', metode: 'tunai', catatan: 'Cicilan pertama', pengguna: owner },
      );
    }

    // Pembelian tunai
    await buatPembelian(
      {
        supplierId: supplierSembako,
        items: [
          { productId: petaProduk['Indomie Goreng'], qty: '40', hargaSatuan: '2900' },
          { productId: petaProduk['Kopi Kapal Api Sachet'], qty: '50', hargaSatuan: '1200' },
        ],
        metodePembayaran: 'tunai',
      },
      owner,
      { tanggal: denganJam(hari(3), 7, 30) },
    );

    // Pembelian kredit (menambah utang supplier, bukan kas keluar)
    await buatPembelian(
      {
        supplierId: supplierMinuman,
        items: [
          { productId: petaProduk['Aqua 600ml'], qty: '48', hargaSatuan: '3000' },
          { productId: petaProduk['Teh Botol Sosro 350ml'], qty: '24', hargaSatuan: '4000' },
        ],
        metodePembayaran: 'kredit',
        jatuhTempo: geserTanggal(hariIni, 14),
        catatan: 'Tempo 14 hari.',
      },
      owner,
      { tanggal: denganJam(hari(2), 8, 0) },
    );

    // Pengeluaran operasional
    await catatPengeluaran(
      {
        categoryId: idPengeluaran('Listrik'),
        keterangan: 'Token listrik warung',
        jumlah: '150000',
        tanggal: hari(4),
        metode: 'tunai',
      },
      owner,
    );
    await catatPengeluaran(
      {
        categoryId: idPengeluaran('Transportasi'),
        keterangan: 'Ongkos angkut belanja pasar',
        jumlah: '35000',
        tanggal: hari(3),
        metode: 'tunai',
      },
      owner,
    );
    await catatPengeluaran(
      {
        categoryId: idPengeluaran('Internet'),
        keterangan: 'Paket data kasir',
        jumlah: '50000',
        tanggal: hari(1),
        metode: 'transfer',
      },
      owner,
    );

    // Modal tambahan dari pemilik
    await catatKasMasuk({
      jumlah: '300000',
      keterangan: 'Tambahan modal untuk stok akhir pekan',
      sumber: 'modal_pemilik',
      pengguna: owner,
    });

    console.log(
      `[WaroengKu] Transaksi demo dibuat (nota tempo ${penjualanTempo.nomorNota}).`,
    );
  }

  /* ---------------- Ringkasan ---------------- */
  const [jumlahProduk] = await db.select({ n: products.id }).from(products).limit(1);
  const totalProduk = await db.execute('SELECT COUNT(*) AS n FROM products');
  const totalPenjualan = await db.execute('SELECT COUNT(*) AS n FROM sales');

  console.log('\n[WaroengKu] Seed selesai dalam %d ms.', Date.now() - mulai);
  console.log(`  Produk   : ${(Array.isArray(totalProduk) ? totalProduk[0] : totalProduk)[0].n}`);
  console.log(`  Penjualan: ${(Array.isArray(totalPenjualan) ? totalPenjualan[0] : totalPenjualan)[0].n}`);
  console.log('\n  Akun demo (ganti kata sandi sebelum dipakai di server publik):');
  for (const orang of daftarPengguna) {
    console.log(`   - ${orang.peran.padEnd(6)} ${orang.email} / ${orang.kataSandi}`);
  }
  void jumlahProduk;
}

seed()
  .catch((error) => {
    console.error('[WaroengKu] Seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await tutupKoneksi();
  });
