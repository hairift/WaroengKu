CREATE TABLE `activity_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` int,
	`aksi` varchar(80) NOT NULL,
	`entitas` varchar(60),
	`entitas_id` varchar(40),
	`deskripsi` varchar(255),
	`metadata` json,
	`ip` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `activity_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_accounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(80) NOT NULL,
	`jenis` enum('tunai','bank','qris') NOT NULL DEFAULT 'tunai',
	`saldo_awal` decimal(18,2) NOT NULL DEFAULT '0.00',
	`aktif` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cash_accounts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cash_account_id` int NOT NULL,
	`jenis` enum('masuk','keluar') NOT NULL,
	`sumber` enum('penjualan','pembelian','pengeluaran','pembayaran_piutang','pembayaran_utang','modal_pemilik','prive','transfer','penyesuaian') NOT NULL,
	`jumlah` decimal(18,2) NOT NULL,
	`referensi_tipe` varchar(40),
	`referensi_id` int,
	`keterangan` varchar(255),
	`user_id` int,
	`terjadi_pada` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cash_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`cash_account_id` int,
	`dibuka_pada` timestamp NOT NULL DEFAULT (now()),
	`ditutup_pada` timestamp,
	`modal_awal` decimal(18,2) NOT NULL DEFAULT '0.00',
	`kas_sistem` decimal(18,2) NOT NULL DEFAULT '0.00',
	`kas_fisik` decimal(18,2),
	`selisih` decimal(18,2),
	`status` enum('terbuka','ditutup') NOT NULL DEFAULT 'terbuka',
	`catatan` varchar(255),
	CONSTRAINT `cash_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(100) NOT NULL,
	`deskripsi` varchar(255),
	`urutan` int NOT NULL DEFAULT 0,
	`aktif` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_nama_unique` UNIQUE(`nama`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(150) NOT NULL,
	`telepon` varchar(40),
	`alamat` text,
	`catatan` text,
	`limit_kredit` decimal(18,2) NOT NULL DEFAULT '0.00',
	`aktif` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`dihapus_pada` timestamp,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `debt_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`receivable_id` int,
	`payable_id` int,
	`jumlah` decimal(18,2) NOT NULL,
	`metode` enum('tunai','transfer','qris') NOT NULL DEFAULT 'tunai',
	`cash_account_id` int,
	`user_id` int,
	`dibayar_pada` timestamp NOT NULL DEFAULT (now()),
	`catatan` varchar(255),
	CONSTRAINT `debt_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `expense_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(80) NOT NULL,
	`aktif` boolean NOT NULL DEFAULT true,
	CONSTRAINT `expense_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `expense_categories_nama_unique` UNIQUE(`nama`)
);
--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category_id` int,
	`keterangan` varchar(200) NOT NULL,
	`jumlah` decimal(18,2) NOT NULL,
	`tanggal` date NOT NULL,
	`metode` enum('tunai','transfer','qris') NOT NULL DEFAULT 'tunai',
	`cash_account_id` int,
	`user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `expenses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `held_carts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`label` varchar(120) NOT NULL,
	`customer_id` int,
	`payload` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `held_carts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payables` (
	`id` int AUTO_INCREMENT NOT NULL,
	`supplier_id` int,
	`purchase_id` int,
	`total` decimal(18,2) NOT NULL,
	`dibayar` decimal(18,2) NOT NULL DEFAULT '0.00',
	`jatuh_tempo` date,
	`status` enum('belum_bayar','sebagian','lunas') NOT NULL DEFAULT 'belum_bayar',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `payables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `price_histories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`product_id` int NOT NULL,
	`harga_beli_lama` decimal(18,2) NOT NULL DEFAULT '0.00',
	`harga_beli_baru` decimal(18,2) NOT NULL DEFAULT '0.00',
	`harga_jual_lama` decimal(18,2) NOT NULL DEFAULT '0.00',
	`harga_jual_baru` decimal(18,2) NOT NULL DEFAULT '0.00',
	`user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `price_histories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_units` (
	`id` int AUTO_INCREMENT NOT NULL,
	`product_id` int NOT NULL,
	`unit_id` int NOT NULL,
	`faktor_konversi` decimal(14,3) NOT NULL DEFAULT '1.000',
	`harga_jual` decimal(18,2) NOT NULL DEFAULT '0.00',
	`barcode` varchar(80),
	`utama` boolean NOT NULL DEFAULT false,
	CONSTRAINT `product_units_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_units_unique` UNIQUE(`product_id`,`unit_id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sku` varchar(60) NOT NULL,
	`barcode` varchar(80),
	`nama` varchar(180) NOT NULL,
	`deskripsi` text,
	`category_id` int,
	`supplier_id` int,
	`satuan_dasar_id` int,
	`harga_beli` decimal(18,2) NOT NULL DEFAULT '0.00',
	`harga_jual` decimal(18,2) NOT NULL DEFAULT '0.00',
	`stok` decimal(14,3) NOT NULL DEFAULT '0.000',
	`stok_minimal` decimal(14,3) NOT NULL DEFAULT '5.000',
	`lacak_stok` boolean NOT NULL DEFAULT true,
	`foto_path` varchar(255),
	`aktif` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`dihapus_pada` timestamp,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_sku_unique` UNIQUE(`sku`)
);
--> statement-breakpoint
CREATE TABLE `purchase_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchase_id` int NOT NULL,
	`product_id` int,
	`nama_produk` varchar(180) NOT NULL,
	`qty` decimal(14,3) NOT NULL,
	`qty_dasar` decimal(14,3) NOT NULL,
	`satuan` varchar(40) NOT NULL DEFAULT 'pcs',
	`harga_satuan` decimal(18,2) NOT NULL,
	`total_baris` decimal(18,2) NOT NULL,
	CONSTRAINT `purchase_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nomor_pembelian` varchar(40) NOT NULL,
	`supplier_id` int,
	`user_id` int,
	`tanggal` timestamp NOT NULL DEFAULT (now()),
	`subtotal` decimal(18,2) NOT NULL DEFAULT '0.00',
	`diskon` decimal(18,2) NOT NULL DEFAULT '0.00',
	`biaya_tambahan` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total` decimal(18,2) NOT NULL DEFAULT '0.00',
	`dibayar` decimal(18,2) NOT NULL DEFAULT '0.00',
	`sisa_tagihan` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status_pembayaran` enum('lunas','sebagian','belum_bayar') NOT NULL DEFAULT 'lunas',
	`metode_pembayaran` enum('tunai','transfer','kredit') NOT NULL DEFAULT 'tunai',
	`status` enum('diterima','dibatalkan') NOT NULL DEFAULT 'diterima',
	`catatan` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchases_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchases_nomor_unique` UNIQUE(`nomor_pembelian`)
);
--> statement-breakpoint
CREATE TABLE `receivables` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customer_id` int,
	`sale_id` int,
	`total` decimal(18,2) NOT NULL,
	`dibayar` decimal(18,2) NOT NULL DEFAULT '0.00',
	`jatuh_tempo` date,
	`status` enum('belum_bayar','sebagian','lunas') NOT NULL DEFAULT 'belum_bayar',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `receivables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `return_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`return_id` int NOT NULL,
	`sale_item_id` int,
	`product_id` int,
	`nama_produk` varchar(180) NOT NULL,
	`qty` decimal(14,3) NOT NULL,
	`qty_dasar` decimal(14,3) NOT NULL,
	`harga_satuan` decimal(18,2) NOT NULL,
	`total_baris` decimal(18,2) NOT NULL,
	CONSTRAINT `return_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `returns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nomor_retur` varchar(40) NOT NULL,
	`jenis` enum('penjualan','pembelian') NOT NULL,
	`sale_id` int,
	`purchase_id` int,
	`alasan` varchar(255),
	`total` decimal(18,2) NOT NULL DEFAULT '0.00',
	`user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `returns_id` PRIMARY KEY(`id`),
	CONSTRAINT `returns_nomor_unique` UNIQUE(`nomor_retur`)
);
--> statement-breakpoint
CREATE TABLE `sale_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sale_id` int NOT NULL,
	`product_id` int,
	`nama_produk` varchar(180) NOT NULL,
	`satuan` varchar(40) NOT NULL DEFAULT 'pcs',
	`qty` decimal(14,3) NOT NULL,
	`qty_dasar` decimal(14,3) NOT NULL,
	`harga_satuan` decimal(18,2) NOT NULL,
	`diskon` decimal(18,2) NOT NULL DEFAULT '0.00',
	`harga_beli_satuan` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_baris` decimal(18,2) NOT NULL,
	CONSTRAINT `sale_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sale_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sale_id` int NOT NULL,
	`metode` enum('tunai','transfer','qris','tempo') NOT NULL,
	`jumlah` decimal(18,2) NOT NULL,
	`cash_account_id` int,
	`user_id` int,
	`dibayar_pada` timestamp NOT NULL DEFAULT (now()),
	`catatan` varchar(255),
	CONSTRAINT `sale_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nomor_nota` varchar(40) NOT NULL,
	`user_id` int NOT NULL,
	`customer_id` int,
	`tanggal` timestamp NOT NULL DEFAULT (now()),
	`subtotal` decimal(18,2) NOT NULL DEFAULT '0.00',
	`diskon` decimal(18,2) NOT NULL DEFAULT '0.00',
	`pajak` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_hpp` decimal(18,2) NOT NULL DEFAULT '0.00',
	`dibayar` decimal(18,2) NOT NULL DEFAULT '0.00',
	`sisa_tagihan` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status_pembayaran` enum('lunas','sebagian','belum_bayar') NOT NULL DEFAULT 'lunas',
	`metode_pembayaran` enum('tunai','transfer','qris','tempo','campuran') NOT NULL DEFAULT 'tunai',
	`status` enum('selesai','dibatalkan') NOT NULL DEFAULT 'selesai',
	`catatan` varchar(255),
	`idempotency_key` varchar(80),
	`dibatalkan_oleh` int,
	`alasan_batal` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sales_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_nomor_nota_unique` UNIQUE(`nomor_nota`),
	CONSTRAINT `sales_idempotency_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` int NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`kedaluwarsa` timestamp NOT NULL,
	`ip` varchar(64),
	`user_agent` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kunci` varchar(80) NOT NULL,
	`nilai` text,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `shop_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_settings_kunci_unique` UNIQUE(`kunci`)
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(150) NOT NULL,
	`alamat` text,
	`telepon` varchar(40),
	`logo_path` varchar(255),
	`mata_uang` varchar(8) NOT NULL DEFAULT 'IDR',
	`zona_waktu` varchar(64) NOT NULL DEFAULT 'Asia/Jakarta',
	`format_tanggal` varchar(24) NOT NULL DEFAULT 'dd/MM/yyyy',
	`pajak_aktif` boolean NOT NULL DEFAULT false,
	`pajak_persen` decimal(5,2) NOT NULL DEFAULT '0.00',
	`pajak_termasuk_harga` boolean NOT NULL DEFAULT false,
	`footer_nota` varchar(255),
	`ukuran_kertas_nota` enum('58mm','80mm','a4') NOT NULL DEFAULT '58mm',
	`stok_minimal_default` decimal(14,3) NOT NULL DEFAULT '5.000',
	`izinkan_stok_minus` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `shops_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`product_id` int NOT NULL,
	`jenis` enum('penjualan','pembelian','penyesuaian','opname','retur_penjualan','retur_pembelian','awal') NOT NULL,
	`perubahan` decimal(14,3) NOT NULL,
	`stok_sebelum` decimal(14,3) NOT NULL,
	`stok_sesudah` decimal(14,3) NOT NULL,
	`harga_satuan` decimal(18,2) NOT NULL DEFAULT '0.00',
	`referensi_tipe` varchar(40),
	`referensi_id` int,
	`catatan` varchar(255),
	`user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stock_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(150) NOT NULL,
	`kontak` varchar(120),
	`telepon` varchar(40),
	`email` varchar(190),
	`alamat` text,
	`catatan` text,
	`aktif` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`dihapus_pada` timestamp,
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `units` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(40) NOT NULL,
	`kode` varchar(16) NOT NULL,
	`boleh_pecahan` boolean NOT NULL DEFAULT false,
	CONSTRAINT `units_id` PRIMARY KEY(`id`),
	CONSTRAINT `units_kode_unique` UNIQUE(`kode`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama` varchar(120) NOT NULL,
	`email` varchar(190) NOT NULL,
	`kata_sandi_hash` varchar(255) NOT NULL,
	`peran` enum('owner','admin','kasir') NOT NULL DEFAULT 'kasir',
	`aktif` boolean NOT NULL DEFAULT true,
	`login_terakhir` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`dihapus_pada` timestamp,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cash_movements` ADD CONSTRAINT `cash_movements_cash_account_id_cash_accounts_id_fk` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cash_movements` ADD CONSTRAINT `cash_movements_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cash_sessions` ADD CONSTRAINT `cash_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cash_sessions` ADD CONSTRAINT `cash_sessions_cash_account_id_cash_accounts_id_fk` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `debt_payments` ADD CONSTRAINT `debt_payments_receivable_id_receivables_id_fk` FOREIGN KEY (`receivable_id`) REFERENCES `receivables`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `debt_payments` ADD CONSTRAINT `debt_payments_payable_id_payables_id_fk` FOREIGN KEY (`payable_id`) REFERENCES `payables`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `debt_payments` ADD CONSTRAINT `debt_payments_cash_account_id_cash_accounts_id_fk` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `debt_payments` ADD CONSTRAINT `debt_payments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_category_id_expense_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_cash_account_id_cash_accounts_id_fk` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `held_carts` ADD CONSTRAINT `held_carts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `held_carts` ADD CONSTRAINT `held_carts_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payables` ADD CONSTRAINT `payables_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payables` ADD CONSTRAINT `payables_purchase_id_purchases_id_fk` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `price_histories` ADD CONSTRAINT `price_histories_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `price_histories` ADD CONSTRAINT `price_histories_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_unit_id_units_id_fk` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_satuan_dasar_id_units_id_fk` FOREIGN KEY (`satuan_dasar_id`) REFERENCES `units`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_purchase_id_purchases_id_fk` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `receivables` ADD CONSTRAINT `receivables_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `receivables` ADD CONSTRAINT `receivables_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `return_items` ADD CONSTRAINT `return_items_return_id_returns_id_fk` FOREIGN KEY (`return_id`) REFERENCES `returns`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `return_items` ADD CONSTRAINT `return_items_sale_item_id_sale_items_id_fk` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `return_items` ADD CONSTRAINT `return_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `returns` ADD CONSTRAINT `returns_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `returns` ADD CONSTRAINT `returns_purchase_id_purchases_id_fk` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `returns` ADD CONSTRAINT `returns_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_cash_account_id_cash_accounts_id_fk` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_dibatalkan_oleh_users_id_fk` FOREIGN KEY (`dibatalkan_oleh`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `activity_logs_date_idx` ON `activity_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `activity_logs_user_idx` ON `activity_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `activity_logs_entity_idx` ON `activity_logs` (`entitas`,`entitas_id`);--> statement-breakpoint
CREATE INDEX `cash_movements_date_idx` ON `cash_movements` (`terjadi_pada`);--> statement-breakpoint
CREATE INDEX `cash_movements_account_idx` ON `cash_movements` (`cash_account_id`);--> statement-breakpoint
CREATE INDEX `cash_movements_source_idx` ON `cash_movements` (`sumber`);--> statement-breakpoint
CREATE INDEX `cash_sessions_user_idx` ON `cash_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `cash_sessions_status_idx` ON `cash_sessions` (`status`);--> statement-breakpoint
CREATE INDEX `customers_nama_idx` ON `customers` (`nama`);--> statement-breakpoint
CREATE INDEX `debt_payments_receivable_idx` ON `debt_payments` (`receivable_id`);--> statement-breakpoint
CREATE INDEX `debt_payments_payable_idx` ON `debt_payments` (`payable_id`);--> statement-breakpoint
CREATE INDEX `expenses_tanggal_idx` ON `expenses` (`tanggal`);--> statement-breakpoint
CREATE INDEX `held_carts_user_idx` ON `held_carts` (`user_id`);--> statement-breakpoint
CREATE INDEX `payables_supplier_idx` ON `payables` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `payables_status_idx` ON `payables` (`status`);--> statement-breakpoint
CREATE INDEX `price_histories_product_idx` ON `price_histories` (`product_id`);--> statement-breakpoint
CREATE INDEX `product_units_product_idx` ON `product_units` (`product_id`);--> statement-breakpoint
CREATE INDEX `products_nama_idx` ON `products` (`nama`);--> statement-breakpoint
CREATE INDEX `products_barcode_idx` ON `products` (`barcode`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category_id`);--> statement-breakpoint
CREATE INDEX `purchase_items_purchase_idx` ON `purchase_items` (`purchase_id`);--> statement-breakpoint
CREATE INDEX `purchases_tanggal_idx` ON `purchases` (`tanggal`);--> statement-breakpoint
CREATE INDEX `purchases_supplier_idx` ON `purchases` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `receivables_customer_idx` ON `receivables` (`customer_id`);--> statement-breakpoint
CREATE INDEX `receivables_status_idx` ON `receivables` (`status`);--> statement-breakpoint
CREATE INDEX `return_items_return_idx` ON `return_items` (`return_id`);--> statement-breakpoint
CREATE INDEX `sale_items_sale_idx` ON `sale_items` (`sale_id`);--> statement-breakpoint
CREATE INDEX `sale_items_product_idx` ON `sale_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `sale_payments_sale_idx` ON `sale_payments` (`sale_id`);--> statement-breakpoint
CREATE INDEX `sales_tanggal_idx` ON `sales` (`tanggal`);--> statement-breakpoint
CREATE INDEX `sales_customer_idx` ON `sales` (`customer_id`);--> statement-breakpoint
CREATE INDEX `sales_status_idx` ON `sales` (`status`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_token_idx` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_expiry_idx` ON `sessions` (`kedaluwarsa`);--> statement-breakpoint
CREATE INDEX `stock_movements_product_idx` ON `stock_movements` (`product_id`);--> statement-breakpoint
CREATE INDEX `stock_movements_date_idx` ON `stock_movements` (`created_at`);--> statement-breakpoint
CREATE INDEX `stock_movements_ref_idx` ON `stock_movements` (`referensi_tipe`,`referensi_id`);--> statement-breakpoint
CREATE INDEX `suppliers_nama_idx` ON `suppliers` (`nama`);--> statement-breakpoint
CREATE INDEX `users_peran_idx` ON `users` (`peran`);