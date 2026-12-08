import {
  mysqlTable,
  int,
  bigint,
  varchar,
  text,
  decimal,
  boolean,
  timestamp,
  date,
  mysqlEnum,
  json,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';

/**
 * Skema database WaroengKu.
 *
 * Aturan yang dipakai di seluruh skema:
 * - Semua nilai uang memakai DECIMAL(18,2), tidak pernah FLOAT.
 * - Semua kuantitas memakai DECIMAL(14,3) agar satuan pecahan (kg, liter) tetap akurat.
 * - Data master memakai soft delete (deleted_at) bila datanya pernah dipakai transaksi.
 * - Data transaksi tidak pernah dihapus permanen; pembatalan memakai status.
 * - Setiap perubahan stok wajib punya baris di stock_movements.
 */

const uang = (nama) => decimal(nama, { precision: 18, scale: 2 });
const kuantitas = (nama) => decimal(nama, { precision: 14, scale: 3 });
const dibuatPada = () => timestamp('created_at').defaultNow().notNull();
const diperbaruiPada = () => timestamp('updated_at').defaultNow().onUpdateNow().notNull();

/* ------------------------------------------------------------------ */
/* Pengguna dan sesi                                                   */
/* ------------------------------------------------------------------ */

export const users = mysqlTable(
  'users',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 120 }).notNull(),
    email: varchar('email', { length: 190 }).notNull(),
    kataSandiHash: varchar('kata_sandi_hash', { length: 255 }).notNull(),
    peran: mysqlEnum('peran', ['owner', 'admin', 'kasir']).notNull().default('kasir'),
    aktif: boolean('aktif').notNull().default(true),
    loginTerakhir: timestamp('login_terakhir'),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
    dihapusPada: timestamp('dihapus_pada'),
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email), index('users_peran_idx').on(t.peran)],
);

export const sessions = mysqlTable(
  'sessions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    kedaluwarsa: timestamp('kedaluwarsa').notNull(),
    ip: varchar('ip', { length: 64 }),
    userAgent: varchar('user_agent', { length: 255 }),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index('sessions_user_idx').on(t.userId),
    index('sessions_token_idx').on(t.tokenHash),
    index('sessions_expiry_idx').on(t.kedaluwarsa),
  ],
);

/* ------------------------------------------------------------------ */
/* Profil warung dan pengaturan                                        */
/* ------------------------------------------------------------------ */

export const shops = mysqlTable('shops', {
  id: int('id').autoincrement().primaryKey(),
  nama: varchar('nama', { length: 150 }).notNull(),
  alamat: text('alamat'),
  telepon: varchar('telepon', { length: 40 }),
  logoPath: varchar('logo_path', { length: 255 }),
  mataUang: varchar('mata_uang', { length: 8 }).notNull().default('IDR'),
  zonaWaktu: varchar('zona_waktu', { length: 64 }).notNull().default('Asia/Jakarta'),
  formatTanggal: varchar('format_tanggal', { length: 24 }).notNull().default('dd/MM/yyyy'),
  pajakAktif: boolean('pajak_aktif').notNull().default(false),
  pajakPersen: decimal('pajak_persen', { precision: 5, scale: 2 }).notNull().default('0.00'),
  pajakTermasukHarga: boolean('pajak_termasuk_harga').notNull().default(false),
  footerNota: varchar('footer_nota', { length: 255 }),
  ukuranKertasNota: mysqlEnum('ukuran_kertas_nota', ['58mm', '80mm', 'a4'])
    .notNull()
    .default('58mm'),
  stokMinimalDefault: kuantitas('stok_minimal_default').notNull().default('5.000'),
  izinkanStokMinus: boolean('izinkan_stok_minus').notNull().default(false),
  dibuatPada: dibuatPada(),
  diperbaruiPada: diperbaruiPada(),
});

export const shopSettings = mysqlTable(
  'shop_settings',
  {
    id: int('id').autoincrement().primaryKey(),
    kunci: varchar('kunci', { length: 80 }).notNull(),
    nilai: text('nilai'),
    diperbaruiPada: diperbaruiPada(),
  },
  (t) => [uniqueIndex('shop_settings_kunci_unique').on(t.kunci)],
);

/* ------------------------------------------------------------------ */
/* Katalog                                                             */
/* ------------------------------------------------------------------ */

export const categories = mysqlTable(
  'categories',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 100 }).notNull(),
    deskripsi: varchar('deskripsi', { length: 255 }),
    urutan: int('urutan').notNull().default(0),
    aktif: boolean('aktif').notNull().default(true),
    dibuatPada: dibuatPada(),
  },
  (t) => [uniqueIndex('categories_nama_unique').on(t.nama)],
);

export const units = mysqlTable(
  'units',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 40 }).notNull(),
    kode: varchar('kode', { length: 16 }).notNull(),
    bolehPecahan: boolean('boleh_pecahan').notNull().default(false),
  },
  (t) => [uniqueIndex('units_kode_unique').on(t.kode)],
);

export const suppliers = mysqlTable(
  'suppliers',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 150 }).notNull(),
    kontak: varchar('kontak', { length: 120 }),
    telepon: varchar('telepon', { length: 40 }),
    email: varchar('email', { length: 190 }),
    alamat: text('alamat'),
    catatan: text('catatan'),
    aktif: boolean('aktif').notNull().default(true),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
    dihapusPada: timestamp('dihapus_pada'),
  },
  (t) => [index('suppliers_nama_idx').on(t.nama)],
);

export const customers = mysqlTable(
  'customers',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 150 }).notNull(),
    telepon: varchar('telepon', { length: 40 }),
    alamat: text('alamat'),
    catatan: text('catatan'),
    limitKredit: uang('limit_kredit').notNull().default('0.00'),
    aktif: boolean('aktif').notNull().default(true),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
    dihapusPada: timestamp('dihapus_pada'),
  },
  (t) => [index('customers_nama_idx').on(t.nama)],
);

export const products = mysqlTable(
  'products',
  {
    id: int('id').autoincrement().primaryKey(),
    sku: varchar('sku', { length: 60 }).notNull(),
    barcode: varchar('barcode', { length: 80 }),
    nama: varchar('nama', { length: 180 }).notNull(),
    deskripsi: text('deskripsi'),
    categoryId: int('category_id').references(() => categories.id, { onDelete: 'set null' }),
    supplierId: int('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    satuanDasarId: int('satuan_dasar_id').references(() => units.id, { onDelete: 'set null' }),
    hargaBeli: uang('harga_beli').notNull().default('0.00'),
    hargaJual: uang('harga_jual').notNull().default('0.00'),
    // Cache agregat dari stock_movements. Selalu diperbarui dalam transaksi
    // yang sama dengan pencatatan movement, dan diverifikasi oleh
    // inventoryService.periksaKonsistensiStok().
    stok: kuantitas('stok').notNull().default('0.000'),
    stokMinimal: kuantitas('stok_minimal').notNull().default('5.000'),
    lacakStok: boolean('lacak_stok').notNull().default(true),
    fotoPath: varchar('foto_path', { length: 255 }),
    aktif: boolean('aktif').notNull().default(true),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
    dihapusPada: timestamp('dihapus_pada'),
  },
  (t) => [
    uniqueIndex('products_sku_unique').on(t.sku),
    index('products_nama_idx').on(t.nama),
    index('products_barcode_idx').on(t.barcode),
    index('products_category_idx').on(t.categoryId),
  ],
);

export const productUnits = mysqlTable(
  'product_units',
  {
    id: int('id').autoincrement().primaryKey(),
    productId: int('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    unitId: int('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    // 1 satuan ini = berapa satuan dasar. Contoh: 1 dus = 12 pcs.
    faktorKonversi: kuantitas('faktor_konversi').notNull().default('1.000'),
    hargaJual: uang('harga_jual').notNull().default('0.00'),
    barcode: varchar('barcode', { length: 80 }),
    utama: boolean('utama').notNull().default(false),
  },
  (t) => [
    uniqueIndex('product_units_unique').on(t.productId, t.unitId),
    index('product_units_product_idx').on(t.productId),
  ],
);

export const priceHistories = mysqlTable(
  'price_histories',
  {
    id: int('id').autoincrement().primaryKey(),
    productId: int('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    hargaBeliLama: uang('harga_beli_lama').notNull().default('0.00'),
    hargaBeliBaru: uang('harga_beli_baru').notNull().default('0.00'),
    hargaJualLama: uang('harga_jual_lama').notNull().default('0.00'),
    hargaJualBaru: uang('harga_jual_baru').notNull().default('0.00'),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibuatPada: dibuatPada(),
  },
  (t) => [index('price_histories_product_idx').on(t.productId)],
);

/* ------------------------------------------------------------------ */
/* Akun kas                                                            */
/* ------------------------------------------------------------------ */

export const cashAccounts = mysqlTable('cash_accounts', {
  id: int('id').autoincrement().primaryKey(),
  nama: varchar('nama', { length: 80 }).notNull(),
  jenis: mysqlEnum('jenis', ['tunai', 'bank', 'qris']).notNull().default('tunai'),
  saldoAwal: uang('saldo_awal').notNull().default('0.00'),
  aktif: boolean('aktif').notNull().default(true),
  dibuatPada: dibuatPada(),
});

export const cashSessions = mysqlTable(
  'cash_sessions',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    cashAccountId: int('cash_account_id').references(() => cashAccounts.id, { onDelete: 'set null' }),
    dibukaPada: timestamp('dibuka_pada').defaultNow().notNull(),
    ditutupPada: timestamp('ditutup_pada'),
    modalAwal: uang('modal_awal').notNull().default('0.00'),
    kasSistem: uang('kas_sistem').notNull().default('0.00'),
    kasFisik: uang('kas_fisik'),
    selisih: uang('selisih'),
    status: mysqlEnum('status', ['terbuka', 'ditutup']).notNull().default('terbuka'),
    catatan: varchar('catatan', { length: 255 }),
  },
  (t) => [index('cash_sessions_user_idx').on(t.userId), index('cash_sessions_status_idx').on(t.status)],
);

/* ------------------------------------------------------------------ */
/* Penjualan                                                           */
/* ------------------------------------------------------------------ */

export const sales = mysqlTable(
  'sales',
  {
    id: int('id').autoincrement().primaryKey(),
    nomorNota: varchar('nomor_nota', { length: 40 }).notNull(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    customerId: int('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    tanggal: timestamp('tanggal').defaultNow().notNull(),
    subtotal: uang('subtotal').notNull().default('0.00'),
    diskon: uang('diskon').notNull().default('0.00'),
    pajak: uang('pajak').notNull().default('0.00'),
    total: uang('total').notNull().default('0.00'),
    totalHpp: uang('total_hpp').notNull().default('0.00'),
    dibayar: uang('dibayar').notNull().default('0.00'),
    // Uang yang diserahkan pembeli dan kembaliannya. `dibayar` adalah nilai yang
    // benar-benar masuk kas, sedangkan `diterima` adalah uang fisik dari pembeli.
    diterima: uang('diterima').notNull().default('0.00'),
    kembalian: uang('kembalian').notNull().default('0.00'),
    sisaTagihan: uang('sisa_tagihan').notNull().default('0.00'),
    statusPembayaran: mysqlEnum('status_pembayaran', ['lunas', 'sebagian', 'belum_bayar'])
      .notNull()
      .default('lunas'),
    metodePembayaran: mysqlEnum('metode_pembayaran', ['tunai', 'transfer', 'qris', 'tempo', 'campuran'])
      .notNull()
      .default('tunai'),
    status: mysqlEnum('status', ['selesai', 'dibatalkan']).notNull().default('selesai'),
    catatan: varchar('catatan', { length: 255 }),
    idempotencyKey: varchar('idempotency_key', { length: 80 }),
    dibatalkanOleh: int('dibatalkan_oleh').references(() => users.id, { onDelete: 'set null' }),
    alasanBatal: varchar('alasan_batal', { length: 255 }),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    uniqueIndex('sales_nomor_nota_unique').on(t.nomorNota),
    uniqueIndex('sales_idempotency_unique').on(t.idempotencyKey),
    index('sales_tanggal_idx').on(t.tanggal),
    index('sales_customer_idx').on(t.customerId),
    index('sales_status_idx').on(t.status),
  ],
);

export const saleItems = mysqlTable(
  'sale_items',
  {
    id: int('id').autoincrement().primaryKey(),
    saleId: int('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: int('product_id').references(() => products.id, { onDelete: 'set null' }),
    // Snapshot agar nota lama tidak berubah saat produk diedit.
    namaProduk: varchar('nama_produk', { length: 180 }).notNull(),
    satuan: varchar('satuan', { length: 40 }).notNull().default('pcs'),
    qty: kuantitas('qty').notNull(),
    qtyDasar: kuantitas('qty_dasar').notNull(),
    hargaSatuan: uang('harga_satuan').notNull(),
    diskon: uang('diskon').notNull().default('0.00'),
    hargaBeliSatuan: uang('harga_beli_satuan').notNull().default('0.00'),
    totalBaris: uang('total_baris').notNull(),
  },
  (t) => [
    index('sale_items_sale_idx').on(t.saleId),
    index('sale_items_product_idx').on(t.productId),
  ],
);

export const salePayments = mysqlTable(
  'sale_payments',
  {
    id: int('id').autoincrement().primaryKey(),
    saleId: int('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    metode: mysqlEnum('metode', ['tunai', 'transfer', 'qris', 'tempo']).notNull(),
    jumlah: uang('jumlah').notNull(),
    cashAccountId: int('cash_account_id').references(() => cashAccounts.id, { onDelete: 'set null' }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibayarPada: timestamp('dibayar_pada').defaultNow().notNull(),
    catatan: varchar('catatan', { length: 255 }),
  },
  (t) => [index('sale_payments_sale_idx').on(t.saleId)],
);

/* ------------------------------------------------------------------ */
/* Stok                                                                */
/* ------------------------------------------------------------------ */

export const stockMovements = mysqlTable(
  'stock_movements',
  {
    id: int('id').autoincrement().primaryKey(),
    productId: int('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    jenis: mysqlEnum('jenis', [
      'penjualan',
      'pembelian',
      'penyesuaian',
      'opname',
      'retur_penjualan',
      'retur_pembelian',
      'awal',
    ]).notNull(),
    perubahan: kuantitas('perubahan').notNull(),
    stokSebelum: kuantitas('stok_sebelum').notNull(),
    stokSesudah: kuantitas('stok_sesudah').notNull(),
    hargaSatuan: uang('harga_satuan').notNull().default('0.00'),
    referensiTipe: varchar('referensi_tipe', { length: 40 }),
    referensiId: int('referensi_id'),
    catatan: varchar('catatan', { length: 255 }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index('stock_movements_product_idx').on(t.productId),
    index('stock_movements_date_idx').on(t.dibuatPada),
    index('stock_movements_ref_idx').on(t.referensiTipe, t.referensiId),
  ],
);

/* ------------------------------------------------------------------ */
/* Pembelian                                                           */
/* ------------------------------------------------------------------ */

export const purchases = mysqlTable(
  'purchases',
  {
    id: int('id').autoincrement().primaryKey(),
    nomorPembelian: varchar('nomor_pembelian', { length: 40 }).notNull(),
    supplierId: int('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    tanggal: timestamp('tanggal').defaultNow().notNull(),
    subtotal: uang('subtotal').notNull().default('0.00'),
    diskon: uang('diskon').notNull().default('0.00'),
    biayaTambahan: uang('biaya_tambahan').notNull().default('0.00'),
    total: uang('total').notNull().default('0.00'),
    dibayar: uang('dibayar').notNull().default('0.00'),
    sisaTagihan: uang('sisa_tagihan').notNull().default('0.00'),
    statusPembayaran: mysqlEnum('status_pembayaran', ['lunas', 'sebagian', 'belum_bayar'])
      .notNull()
      .default('lunas'),
    metodePembayaran: mysqlEnum('metode_pembayaran', ['tunai', 'transfer', 'kredit'])
      .notNull()
      .default('tunai'),
    status: mysqlEnum('status', ['diterima', 'dibatalkan']).notNull().default('diterima'),
    catatan: varchar('catatan', { length: 255 }),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    uniqueIndex('purchases_nomor_unique').on(t.nomorPembelian),
    index('purchases_tanggal_idx').on(t.tanggal),
    index('purchases_supplier_idx').on(t.supplierId),
  ],
);

export const purchaseItems = mysqlTable(
  'purchase_items',
  {
    id: int('id').autoincrement().primaryKey(),
    purchaseId: int('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'cascade' }),
    productId: int('product_id').references(() => products.id, { onDelete: 'set null' }),
    namaProduk: varchar('nama_produk', { length: 180 }).notNull(),
    qty: kuantitas('qty').notNull(),
    qtyDasar: kuantitas('qty_dasar').notNull(),
    satuan: varchar('satuan', { length: 40 }).notNull().default('pcs'),
    hargaSatuan: uang('harga_satuan').notNull(),
    totalBaris: uang('total_baris').notNull(),
  },
  (t) => [index('purchase_items_purchase_idx').on(t.purchaseId)],
);

/* ------------------------------------------------------------------ */
/* Utang dan piutang                                                   */
/* ------------------------------------------------------------------ */

export const receivables = mysqlTable(
  'receivables',
  {
    id: int('id').autoincrement().primaryKey(),
    customerId: int('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    saleId: int('sale_id').references(() => sales.id, { onDelete: 'cascade' }),
    total: uang('total').notNull(),
    dibayar: uang('dibayar').notNull().default('0.00'),
    jatuhTempo: date('jatuh_tempo'),
    status: mysqlEnum('status', ['belum_bayar', 'sebagian', 'lunas']).notNull().default('belum_bayar'),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
  },
  (t) => [
    index('receivables_customer_idx').on(t.customerId),
    index('receivables_status_idx').on(t.status),
  ],
);

export const payables = mysqlTable(
  'payables',
  {
    id: int('id').autoincrement().primaryKey(),
    supplierId: int('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    purchaseId: int('purchase_id').references(() => purchases.id, { onDelete: 'cascade' }),
    total: uang('total').notNull(),
    dibayar: uang('dibayar').notNull().default('0.00'),
    jatuhTempo: date('jatuh_tempo'),
    status: mysqlEnum('status', ['belum_bayar', 'sebagian', 'lunas']).notNull().default('belum_bayar'),
    dibuatPada: dibuatPada(),
    diperbaruiPada: diperbaruiPada(),
  },
  (t) => [index('payables_supplier_idx').on(t.supplierId), index('payables_status_idx').on(t.status)],
);

export const debtPayments = mysqlTable(
  'debt_payments',
  {
    id: int('id').autoincrement().primaryKey(),
    receivableId: int('receivable_id').references(() => receivables.id, { onDelete: 'cascade' }),
    payableId: int('payable_id').references(() => payables.id, { onDelete: 'cascade' }),
    jumlah: uang('jumlah').notNull(),
    metode: mysqlEnum('metode', ['tunai', 'transfer', 'qris']).notNull().default('tunai'),
    cashAccountId: int('cash_account_id').references(() => cashAccounts.id, { onDelete: 'set null' }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibayarPada: timestamp('dibayar_pada').defaultNow().notNull(),
    catatan: varchar('catatan', { length: 255 }),
  },
  (t) => [
    index('debt_payments_receivable_idx').on(t.receivableId),
    index('debt_payments_payable_idx').on(t.payableId),
  ],
);

/* ------------------------------------------------------------------ */
/* Keuangan                                                            */
/* ------------------------------------------------------------------ */

export const expenseCategories = mysqlTable(
  'expense_categories',
  {
    id: int('id').autoincrement().primaryKey(),
    nama: varchar('nama', { length: 80 }).notNull(),
    aktif: boolean('aktif').notNull().default(true),
  },
  (t) => [uniqueIndex('expense_categories_nama_unique').on(t.nama)],
);

export const expenses = mysqlTable(
  'expenses',
  {
    id: int('id').autoincrement().primaryKey(),
    categoryId: int('category_id').references(() => expenseCategories.id, { onDelete: 'set null' }),
    keterangan: varchar('keterangan', { length: 200 }).notNull(),
    jumlah: uang('jumlah').notNull(),
    tanggal: date('tanggal').notNull(),
    metode: mysqlEnum('metode', ['tunai', 'transfer', 'qris']).notNull().default('tunai'),
    cashAccountId: int('cash_account_id').references(() => cashAccounts.id, { onDelete: 'set null' }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibuatPada: dibuatPada(),
  },
  (t) => [index('expenses_tanggal_idx').on(t.tanggal)],
);

export const cashMovements = mysqlTable(
  'cash_movements',
  {
    id: int('id').autoincrement().primaryKey(),
    cashAccountId: int('cash_account_id')
      .notNull()
      .references(() => cashAccounts.id, { onDelete: 'restrict' }),
    jenis: mysqlEnum('jenis', ['masuk', 'keluar']).notNull(),
    sumber: mysqlEnum('sumber', [
      'penjualan',
      'pembelian',
      'pengeluaran',
      'pembayaran_piutang',
      'pembayaran_utang',
      'modal_pemilik',
      'prive',
      'transfer',
      'penyesuaian',
    ]).notNull(),
    jumlah: uang('jumlah').notNull(),
    referensiTipe: varchar('referensi_tipe', { length: 40 }),
    referensiId: int('referensi_id'),
    keterangan: varchar('keterangan', { length: 255 }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    terjadiPada: timestamp('terjadi_pada').defaultNow().notNull(),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index('cash_movements_date_idx').on(t.terjadiPada),
    index('cash_movements_account_idx').on(t.cashAccountId),
    index('cash_movements_source_idx').on(t.sumber),
  ],
);

/* ------------------------------------------------------------------ */
/* Retur                                                               */
/* ------------------------------------------------------------------ */

export const returns = mysqlTable(
  'returns',
  {
    id: int('id').autoincrement().primaryKey(),
    nomorRetur: varchar('nomor_retur', { length: 40 }).notNull(),
    jenis: mysqlEnum('jenis', ['penjualan', 'pembelian']).notNull(),
    saleId: int('sale_id').references(() => sales.id, { onDelete: 'set null' }),
    purchaseId: int('purchase_id').references(() => purchases.id, { onDelete: 'set null' }),
    alasan: varchar('alasan', { length: 255 }),
    total: uang('total').notNull().default('0.00'),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    dibuatPada: dibuatPada(),
  },
  (t) => [uniqueIndex('returns_nomor_unique').on(t.nomorRetur)],
);

export const returnItems = mysqlTable(
  'return_items',
  {
    id: int('id').autoincrement().primaryKey(),
    returnId: int('return_id')
      .notNull()
      .references(() => returns.id, { onDelete: 'cascade' }),
    saleItemId: int('sale_item_id').references(() => saleItems.id, { onDelete: 'set null' }),
    productId: int('product_id').references(() => products.id, { onDelete: 'set null' }),
    namaProduk: varchar('nama_produk', { length: 180 }).notNull(),
    qty: kuantitas('qty').notNull(),
    qtyDasar: kuantitas('qty_dasar').notNull(),
    hargaSatuan: uang('harga_satuan').notNull(),
    totalBaris: uang('total_baris').notNull(),
  },
  (t) => [index('return_items_return_idx').on(t.returnId)],
);

/* ------------------------------------------------------------------ */
/* Operasional                                                         */
/* ------------------------------------------------------------------ */

export const heldCarts = mysqlTable(
  'held_carts',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 120 }).notNull(),
    customerId: int('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    payload: json('payload').notNull(),
    dibuatPada: dibuatPada(),
  },
  (t) => [index('held_carts_user_idx').on(t.userId)],
);

export const activityLogs = mysqlTable(
  'activity_logs',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    aksi: varchar('aksi', { length: 80 }).notNull(),
    entitas: varchar('entitas', { length: 60 }),
    entitasId: varchar('entitas_id', { length: 40 }),
    deskripsi: varchar('deskripsi', { length: 255 }),
    metadata: json('metadata'),
    ip: varchar('ip', { length: 64 }),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index('activity_logs_date_idx').on(t.dibuatPada),
    index('activity_logs_user_idx').on(t.userId),
    index('activity_logs_entity_idx').on(t.entitas, t.entitasId),
  ],
);
