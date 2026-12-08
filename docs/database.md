# Basis data

WaroengKu memakai MySQL 8 dengan Drizzle ORM. Skema didefinisikan di `src/db/schema.js`,
dan setiap perubahan menghasilkan berkas migrasi SQL di `drizzle/`.

## Konvensi penyimpanan

| Jenis | Tipe kolom | Satuan | Contoh |
| --- | --- | --- | --- |
| Uang | `DECIMAL(15,2)` | rupiah | `harga_jual = 3500.00` |
| Uang di JavaScript | `number` | **sen** | `350000` (= Rp 3.500) |
| Kuantitas | `DECIMAL(12,3)` | satuan dasar | `18.500` (= 18,5 kg) |
| Kuantitas di JavaScript | `number` | **mili** | `18500` |
| Waktu | `TIMESTAMP` | UTC | Zona ditampilkan sebagai Asia/Jakarta |

Alasannya: `DECIMAL` aman untuk penyimpanan, tetapi aritmetika di JavaScript atas `DECIMAL`
tetap berisiko pembulatan bila dikonversi ke `float`. Karena itu seluruh perhitungan dilakukan
dalam bilangan bulat (`keSen`, `keMili`) dan dikembalikan ke `DECIMAL` saat disimpan.

Zona waktu: setiap koneksi di `src/db/client.js` dipaksa `SET time_zone = '+00:00'`, sehingga
`TIMESTAMP` selalu dibaca dan ditulis sebagai UTC. Konversi ke hari Asia/Jakarta dilakukan
secara eksplisit di SQL (`CONVERT_TZ(...)`) atau di `src/lib/dates.js`.

## Tabel

### Pengguna dan sesi

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `users` | Akun pengguna | `email` unik, `kata_sandi_hash` (scrypt), `peran` (`owner`/`admin`/`kasir`), `aktif` |
| `sessions` | Sesi aktif | Menyimpan **hash** token, bukan token asli; ada `kedaluwarsa_pada` |

### Warung

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `shops` | Profil warung | Nama, alamat, telepon, logo, mata uang, zona waktu, `pajak_aktif`, `pajak_persen`, `ukuran_kertas_nota` (`58mm`/`80mm`/`a4`) |
| `shop_settings` | Preferensi tambahan | `stok_minimal_default`, `izinkan_stok_minus`, footer nota |

### Produk

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `categories` | Kategori produk | `urutan` untuk tampilan |
| `units` | Satuan | `kode` (`pcs`, `dus`, `kg`), `boleh_pecahan` untuk satuan seperti kg/liter |
| `products` | Produk | `sku` unik, `barcode` (indeks), `satuan_dasar_id`, `harga_beli` (rata-rata bergerak), `harga_jual`, `stok` (cache), `stok_minimal`, `lacak_stok`, `aktif`, `dihapus_pada` |
| `product_units` | Satuan tambahan | `faktor_konversi` (1 dus = 40 pcs), `harga_jual` per satuan, `barcode` sendiri |
| `price_histories` | Riwayat harga | Mencatat harga beli/jual lama dan baru setiap perubahan |

`products.stok` adalah **cache**, bukan sumber kebenaran. Nilainya selalu diperbarui dalam
transaksi yang sama dengan pencatatan `stock_movements`, dan dapat diverifikasi lewat
`periksaKonsistensiStok()`.

### Penjualan

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `sales` | Kepala nota | `nomor_nota` unik, `subtotal`, `diskon`, `pajak`, `total`, `total_hpp`, `dibayar`, `diterima`, `kembalian`, `status` (`lunas`/`sebagian`/`belum_bayar`/`dibatalkan`), `idempotency_key` unik |
| `sale_items` | Baris barang | Menyimpan `qty` dalam satuan dasar, `faktor_konversi`, `harga_satuan`, `hpp_satuan` (harga pokok saat transaksi) |
| `sale_payments` | Pembayaran nota | Satu nota bisa punya beberapa pembayaran; `metode` (`tunai`/`transfer`/`qris`/`tempo`) |
| `returns` / `return_items` | Retur penjualan | Mengembalikan stok dan menyesuaikan kas |
| `held_carts` | Keranjang ditahan | Menyimpan keranjang sebagai JSON agar bisa dilanjutkan |

`hpp_satuan` disimpan pada baris penjualan supaya laba kotor dihitung dari harga pokok
**saat transaksi terjadi**, bukan harga pokok hari ini.

### Pembelian

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `purchases` | Kepala pembelian | `nomor` unik (`PO-YYYYMMDD-NNNN`), `status_bayar`, `jatuh_tempo` |
| `purchase_items` | Baris pembelian | `qty` dalam satuan dasar setelah konversi |
| `suppliers` | Supplier | `dihapus_pada` untuk penonaktifan |
| `payables` | Utang ke supplier | `sisa`, `status` (`belum_bayar`/`sebagian`/`lunas`) |
| `debt_payments` | Riwayat pembayaran utang/piutang | Satu tabel untuk keduanya, dibedakan kolom `jenis` |

### Pelanggan dan piutang

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `customers` | Pelanggan | `limit_kredit`, `dihapus_pada` |
| `receivables` | Bon pelanggan | `total`, `sisa`, `jatuh_tempo`, `status` |

Saat penjualan dibayar sebagian, baris `receivables` menyimpan **sisa** tagihan dengan status
`belum_bayar`, sementara `sales.status` bernilai `sebagian`. Keduanya sengaja berbeda peran:
`sales.status` menjawab "apakah nota ini lunas?", `receivables.sisa` menjawab "berapa yang masih
harus ditagih?".

### Kas dan keuangan

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `cash_accounts` | Akun kas | `jenis` (`tunai`/`bank`/`qris`), `saldo_awal` |
| `cash_sessions` | Sesi kas kasir | `dibuka_pada`, `ditutup_pada`, `modal_awal`, `kas_fisik`, `selisih` |
| `cash_movements` | Buku kas | `jenis` (`masuk`/`keluar`), `sumber` (`penjualan`, `pembelian`, `pengeluaran`, `piutang`, `utang`, `modal`, `prive`, `transfer`), `referensi_tipe`, `referensi_id` |
| `expense_categories` | Kategori pengeluaran | Listrik, transportasi, gaji, dll. |
| `expenses` | Pengeluaran | Terhubung ke kategori dan akun kas |

`cash_movements.sumber` + `referensi_tipe`/`referensi_id` mencegah penghitungan ganda: laporan
arus kas membaca tabel ini, bukan menjumlahkan ulang dari penjualan dan pembelian.

### Jejak audit

| Tabel | Isi |
| --- | --- |
| `stock_movements` | Setiap perubahan stok: `jenis` (`awal`, `penjualan`, `pembelian`, `penyesuaian`, `retur`, `opname`), `perubahan`, `stok_sebelum`, `stok_sesudah`, `referensi_tipe`, `referensi_id`, `catatan`, `user_id` |
| `activity_logs` | Tindakan pengguna: `user_id`, `aksi`, `kategori`, `deskripsi`, `ip`, `dibuat_pada` |

## Relasi utama

```
users ──< sales ──< sale_items >── products
  │         │                        │
  │         └──< sale_payments       ├──< product_units >── units
  │         └──< receivables         └──< stock_movements
  │              └──< debt_payments
  │
  └──< purchases ──< purchase_items >── products
          └──< payables ──< debt_payments

cash_accounts ──< cash_movements
      └──< cash_sessions
expenses >── expense_categories
```

## Indeks dan batasan

- `products.sku` unik; `products.barcode` berindeks (bukan unik, karena barcode bisa dipakai
  satuan tambahan di `product_units`).
- `sales.nomor_nota` unik; `sales.idempotency_key` unik untuk mencegah transaksi ganda.
- `sales.tanggal`, `purchases.tanggal`, `cash_movements.dibuat_pada`, dan `stock_movements.dibuat_pada`
  berindeks karena selalu dipakai untuk penyaringan periode.
- Foreign key memakai `ON DELETE RESTRICT` untuk data transaksi (tidak boleh hilang diam-diam)
  dan `ON DELETE SET NULL` untuk referensi opsional seperti kategori atau supplier.

## Soft delete

Data master (`products`, `customers`, `suppliers`) tidak dihapus fisik. Penonaktifan memakai
`aktif = false`, sedangkan `dihapus_pada` disediakan untuk kebutuhan penyaringan arsip.
Alasannya: nota lama harus tetap bisa menampilkan nama produk yang sudah tidak dijual.

## Migrasi

```bash
# Setelah mengubah src/db/schema.js
npm run db:generate     # menghasilkan drizzle/000X_nama_acak.sql
npm run db:migrate      # menerapkannya
```

Aturan:

1. Berkas migrasi **ikut di-commit**. Tanpa itu, server lain tidak bisa dibangun ulang.
2. Migrasi yang sudah diterapkan **tidak boleh diubah**. Perbaikan dilakukan lewat migrasi baru.
3. Migrasi harus aman dijalankan pada basis data kosong (diuji di CI setiap push).

## Melihat isi basis data

```bash
mysql -u waroengku -p waroengku_dev

-- 10 penjualan terakhir
SELECT nomor_nota, tanggal, total, status FROM sales ORDER BY id DESC LIMIT 10;

-- Selisih antara cache stok dan buku mutasi (harus kosong)
SELECT p.id, p.nama, p.stok,
       COALESCE(SUM(m.perubahan), 0) AS dari_mutasi
FROM products p
LEFT JOIN stock_movements m ON m.product_id = p.id
GROUP BY p.id
HAVING ABS(p.stok - COALESCE(SUM(m.perubahan), 0)) > 0.0005;
```

Pemeriksaan konsistensi yang sama tersedia di aplikasi: **Stok & Mutasi → Periksa konsistensi**.
