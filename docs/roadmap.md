# Rencana pengembangan

Dokumen ini jujur tentang apa yang sudah ada, apa yang belum, dan mengapa.

## Sudah selesai

- [x] Autentikasi sesi dengan scrypt, cookie HttpOnly, batas percobaan login
- [x] Otorisasi tiga peran dengan pemeriksaan izin di server
- [x] Kasir: pencarian, barcode, keranjang, tahan/lanjutkan, diskon, pajak, empat metode bayar
- [x] Nota 58 mm / 80 mm / A4 dengan gaya cetak dan opsi simpan PDF
- [x] Produk: kategori, satuan dasar + satuan tambahan, riwayat harga, foto, impor/ekspor CSV
- [x] Inventori: buku mutasi, penyesuaian beralasan, stok opname, valuasi, pemeriksa konsistensi
- [x] Pembelian tunai/kredit, harga beli rata-rata bergerak, utang supplier
- [x] Pelanggan, limit kredit, umur piutang, pembayaran sebagian
- [x] Keuangan: akun kas, pengeluaran, kas masuk, prive, transfer, sesi kas
- [x] Laporan sembilan tab dengan ekspor CSV
- [x] Log aktivitas
- [x] PWA dan ikon aplikasi
- [x] Uji unit, integrasi, dan end-to-end
- [x] CI: lint, uji, build, e2e

## Berikutnya (prioritas tinggi)

### 1. Cetak langsung ke printer thermal

**Masalah.** Saat ini mencetak membuka dialog browser. Di warung yang memakai printer thermal
Bluetooth/USB, ini menambah beberapa langkah setiap transaksi.

**Rencana.** Hubungkan ke printer lewat Web Serial/Web Bluetooth, atau sediakan agen lokal kecil
yang menerima perintah cetak dari aplikasi. ESC/POS dikirim langsung, tanpa dialog.

**Kendala.** Web Serial hanya tersedia di Chrome desktop; Bluetooth bergantung pada merek printer.
Solusi agen lokal lebih universal tetapi menambah satu program yang harus dipasang.

### 2. Impor data dari buku catatan atau Excel lama

**Masalah.** Warung yang sudah berjalan punya daftar barang di Excel atau buku tulis. Memasukkan
ratusan produk satu per satu tidak realistis.

**Rencana.** Perluas impor CSV agar bisa memetakan kolom bebas (nama kolom berbeda-beda),
menampilkan pratinjau sebelum menyimpan, dan melaporkan baris yang gagal beserta alasannya.

**Kendala.** Butuh antarmuka pemetaan kolom yang tetap sederhana untuk pengguna non-teknis.

### 3. Notifikasi stok menipis di luar aplikasi

**Masalah.** Peringatan stok hanya terlihat bila dashboard dibuka.

**Rencana.** Ringkasan harian lewat email atau WhatsApp (WhatsApp Business API berbayar).

**Kendala.** Email butuh konfigurasi SMTP; WhatsApp butuh akun bisnis dan biaya per percakapan.

## Mungkin nanti (prioritas menengah)

### 4. Multi-cabang

Satu instalasi untuk beberapa warung dengan pemisahan data. Saat ini satu instalasi = satu warung.
Menambahkan `shop_id` ke seluruh tabel adalah perubahan besar yang harus direncanakan hati-hati;
salah sedikit bisa membuat data antarwarung tercampur.

### 5. Peran khusus gudang

Peran keempat yang hanya bisa menerima barang dan stok opname, tanpa melihat uang.

### 6. Diskon per item, bukan hanya per nota

Saat ini diskon berlaku untuk total nota. Diskon per baris barang lebih sesuai untuk obral
barang tertentu.

### 7. Riwayat perubahan harga jual beserta alasannya

`price_histories` sudah mencatat perubahan, tetapi belum ada kolom alasan. Berguna untuk menjawab
"kenapa harga Indomie naik bulan lalu?".

### 8. Mode luring (offline)

Warung dengan internet tidak stabil tetap bisa berjualan saat koneksi putus, lalu menyinkronkan
saat kembali daring. Ini pekerjaan besar: butuh penyimpanan lokal (IndexedDB), antrean sinkronisasi,
dan penanganan konflik stok. Tidak dikerjakan setengah-setengah karena risiko data ganda tinggi.

## Tidak akan dikerjakan

### Akuntansi double-entry penuh

WaroengKu sengaja memakai pencatatan sederhana (arus kas + laba rugi), bukan jurnal berpasangan.
Alasannya: pemilik warung tidak perlu neraca, dan memaksakan double-entry membuat aplikasi jauh
lebih rumit tanpa manfaat yang dirasakan. Bila usaha tumbuh menjadi badan hukum, saatnya pindah
ke perangkat akuntansi khusus.

### Integrasi QRIS otomatis

Butuh kerja sama penyedia pembayaran (PJP) dan biaya per transaksi. Saat ini QRIS dicatat manual
sebagai metode pembayaran; dana yang masuk diverifikasi dari mutasi rekening.

### Aplikasi mobile native

PWA sudah bisa dipasang di layar utama dan dipakai seperti aplikasi. Membangun aplikasi native
berarti memelihara dua basis kode untuk manfaat yang kecil.

### Dukungan SQLite

Skema memakai fitur khusus MySQL (enum, `DECIMAL`, `CONVERT_TZ` dengan zona waktu bernama,
`SELECT ... FOR UPDATE`). Mengganti ke SQLite akan mengubah perilaku transaksi dan konkurensi —
bertentangan dengan jaminan integritas data yang dijanjikan aplikasi ini.

## Cara mengusulkan fitur

Buka issue dengan format:

1. **Masalah** — situasi nyata di warung yang membuat fitur ini dibutuhkan.
2. **Usulan** — perilaku yang diharapkan, dari sudut pandang pemilik warung.
3. **Alternatif** — cara lain yang sudah dicoba (misalnya mencatat manual).

Fitur yang datang dari masalah nyata lebih diutamakan daripada yang datang dari daftar keinginan.
