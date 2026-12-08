import { migrate } from 'drizzle-orm/mysql2/migrator';
import { getDb, tutupKoneksi } from '../../src/db/client.js';
import { kosongkanSemuaTabel } from '../../src/db/reset.js';
import {
  cashAccounts,
  categories,
  customers,
  expenseCategories,
  productUnits,
  products,
  shops,
  suppliers,
  units,
  users,
} from '../../src/db/schema.js';

/**
 * Menyiapkan database uji: menjalankan migrasi lalu mengosongkan seluruh tabel.
 * Dipakai di `beforeAll` setiap berkas test integrasi.
 */
let sudahMigrasi = false;

export async function siapkanDatabase() {
  const db = getDb();
  if (!sudahMigrasi) {
    await migrate(db, { migrationsFolder: './drizzle' });
    sudahMigrasi = true;
  }
  await kosongkanSemuaTabel();
  return db;
}

/**
 * Mengisi data dasar yang dibutuhkan hampir semua test integrasi.
 *
 * @returns {Promise<{
 *   db: ReturnType<typeof getDb>,
 *   pengguna: {id: number, nama: string, peran: string},
 *   produk: {id: number, nama: string},
 *   satuanDus: {id: number, faktor: string},
 *   pelanggan: {id: number, nama: string},
 *   supplier: {id: number, nama: string},
 *   akunTunai: number,
 *   akunBank: number
 * }>}
 */
export async function buatDataUji() {
  const db = await siapkanDatabase();

  await db.insert(shops).values({ nama: 'Warung Uji', alamat: 'Jl. Uji No. 1', footerNota: 'Terima kasih.' });

  const [pcs] = await db.insert(units).values({ nama: 'Pieces', kode: 'pcs' });
  const [dus] = await db.insert(units).values({ nama: 'Dus', kode: 'dus' });
  await db.insert(units).values({ nama: 'Kilogram', kode: 'kg', bolehPecahan: true });

  const [tunai] = await db
    .insert(cashAccounts)
    .values({ nama: 'Kas Toko', jenis: 'tunai', saldoAwal: '0.00' });
  const [bank] = await db
    .insert(cashAccounts)
    .values({ nama: 'Bank', jenis: 'bank', saldoAwal: '0.00' });
  await db.insert(cashAccounts).values({ nama: 'QRIS', jenis: 'qris', saldoAwal: '0.00' });

  const [kategori] = await db.insert(categories).values({ nama: 'Makanan' });
  await db.insert(expenseCategories).values({ nama: 'Listrik' });

  const [pengguna] = await db.insert(users).values({
    nama: 'Pemilik Uji',
    email: 'owner@uji.local',
    kataSandiHash: 'scrypt$16384$8$1$aa$bb',
    peran: 'owner',
  });

  const [produk] = await db.insert(products).values({
    sku: 'UJI-001',
    nama: 'Indomie Goreng',
    categoryId: kategori.insertId,
    satuanDasarId: pcs.insertId,
    hargaBeli: '2500.00',
    hargaJual: '3000.00',
    stok: '0.000',
    stokMinimal: '5.000',
    lacakStok: true,
    aktif: true,
  });

  const [satuanDus] = await db.insert(productUnits).values({
    productId: produk.insertId,
    unitId: dus.insertId,
    faktorKonversi: '12.000',
    hargaJual: '34000.00',
  });

  const [pelanggan] = await db.insert(customers).values({
    nama: 'Bu Ani',
    telepon: '081200000001',
    limitKredit: '500000.00',
  });

  const [supplier] = await db.insert(suppliers).values({
    nama: 'Toko Grosir Jaya',
    telepon: '081200000002',
  });

  return {
    db,
    pengguna: { id: pengguna.insertId, nama: 'Pemilik Uji', peran: 'owner' },
    produk: { id: produk.insertId, nama: 'Indomie Goreng' },
    satuanDus: { id: satuanDus.insertId, faktor: '12.000' },
    pelanggan: { id: pelanggan.insertId, nama: 'Bu Ani' },
    supplier: { id: supplier.insertId, nama: 'Toko Grosir Jaya' },
    akunTunai: tunai.insertId,
    akunBank: bank.insertId,
  };
}

export { tutupKoneksi };
