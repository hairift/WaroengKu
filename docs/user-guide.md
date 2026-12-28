# Panduan pengguna

Panduan ini ditulis untuk pemilik warung, bukan untuk programmer. Tidak ada istilah akuntansi
yang tidak dijelaskan.

## Masuk pertama kali

1. Buka alamat aplikasi di browser (Chrome, Edge, atau Safari).
2. Masukkan email dan kata sandi yang diberikan admin.
3. Setelah masuk, Anda akan melihat **Dashboard** berisi ringkasan hari ini.

> Di HP, Anda bisa menambahkan aplikasi ke layar utama: buka menu browser → **Tambahkan ke layar
> utama**. Tampilannya akan seperti aplikasi biasa.

## Mengenal layar utama

Menu di sebelah kiri dibagi lima kelompok:

- **Operasional**: Dashboard, Kasir, Riwayat Penjualan.
- **Produk & Stok**: daftar barang dan pergerakan stok.
- **Pembelian**: belanja ke supplier, daftar supplier, utang supplier.
- **Pelanggan**: daftar pelanggan dan bon (utang pelanggan).
- **Keuangan**: kas, pengeluaran, laporan.

## Menjual barang (kasir)

1. Buka menu **Kasir**.
2. Cari barang: ketik namanya, atau arahkan kursor ke kolom cari lalu pindai barcode.
3. Klik kartu barang untuk memasukkannya ke keranjang. Klik lagi untuk menambah jumlah.
4. Ingin menjual per dus? Setelah barang masuk keranjang, ubah pilihan satuan di baris keranjang.
5. Ada diskon? Isi kolom **Diskon** dalam rupiah.
6. Pilih metode pembayaran:
   - **Tunai**: isi uang yang diterima; kembalian dihitung otomatis. Tombol **Uang pas** mengisi
     sesuai total.
   - **Transfer** / **QRIS**: uang dianggap sudah diterima.
   - **Tempo**: pelanggan berutang. Pilih nama pelanggan, isi uang muka bila ada.
7. Klik **Bayar**. Nota langsung terbuka.

**Mencetak nota.** Klik **Cetak / Simpan PDF**. Untuk printer thermal, pilih ukuran kertas
yang sesuai di **Pengaturan → Ukuran kertas nota**.

**Pelanggan belum membawa uang?** Klik **Tahan** untuk menyimpan keranjang, lalu **Lanjutkan**
saat pelanggan kembali.

**Foto barang belum ada atau kurang tepat?** Produk demo sudah dilengkapi foto contoh, jadi
kartu barang langsung terlihat jelas. Produk baru yang belum diberi foto akan menampilkan
**inisial nama** barangnya (misalnya "Gula Uji" menjadi "GU") — bukan ikon atau gambar
pinjaman. Untuk menambah atau mengganti foto, klik tombol kamera kecil di pojok kanan atas
kartu barang, lalu pilih foto (JPG, PNG, atau WebP, maksimal 2 MB). Hanya foto barang yang
berubah; harga dan stok tidak tersentuh. Foto juga bisa diunggah lewat formulir produk saat
menambah barang baru.

## Menambah barang baru

1. Menu **Produk** → **Tambah produk**.
2. Isi nama, harga beli (harga kulakan), dan harga jual.
3. Pilih **Satuan dasar**: ini satuan terkecil yang Anda jual, misalnya pcs, kg, atau botol.
   Satuan ini wajib diisi karena dipakai untuk menghitung stok dan mencetak nota.
4. Isi stok awal bila barang sudah ada di rak.
5. Simpan.

**Menjual per dus juga?** Buka produk tersebut → bagian **Satuan penjualan** → tambahkan dus
dengan faktor konversi (misalnya 1 dus = 40 pcs) dan harganya.

## Mencatat barang datang (pembelian)

1. Menu **Pembelian** → **Pembelian baru**.
2. Pilih supplier.
3. Pilih barang, jumlah, dan harga beli. Harga jual tidak berubah otomatis; periksa kembali
   bila harga kulakan naik banyak.
4. Pilih **Tunai** bila langsung dibayar, atau **Kredit** bila dibayar nanti (isi uang muka
   bila ada).
5. Simpan. Stok bertambah otomatis.

**Membayar utang ke supplier.** Menu **Utang supplier** → cari baris supplier → **Bayar**.

## Mencatat bon pelanggan

Saat menjual dengan metode **Tempo**, pilih nama pelanggan. Sisa yang belum dibayar otomatis
masuk ke menu **Piutang**.

**Pelanggan membayar bon:**

1. Menu **Piutang**.
2. Cari nama pelanggan.
3. Klik **Terima bayar**, isi jumlah yang diterima, pilih metode, simpan.

Jumlah yang diisi tidak boleh melebihi sisa tagihan. Bila pelanggan membayar sebagian, sisa
tagihan berkurang dan statusnya menjadi "Dibayar sebagian".

> Membayar bon **bukan** penjualan baru. Omzet tidak bertambah, karena barangnya sudah terjual
> saat bon dibuat.

## Mencatat pengeluaran

Menu **Kas & Pengeluaran** → bagian **Catat pengeluaran**: isi keterangan (misalnya "Bayar
listrik"), jumlah, tanggal, dan kategori.

Bedakan tiga hal yang mirip tetapi berbeda:

| Jenis | Contoh | Mengurangi laba? |
| --- | --- | --- |
| **Pengeluaran** | Bayar listrik, gaji, transportasi | Ya |
| **Prive** | Ambil uang untuk keperluan rumah | Tidak (itu uang Anda sendiri) |
| **Transfer** | Pindah uang dari kas ke rekening bank | Tidak (uangnya masih milik warung) |

## Membuka dan menutup kas

Bila Anda ingin tahu apakah uang di kas sesuai catatan:

1. Pagi: **Kas & Pengeluaran** → **Buka sesi kas**, isi modal awal.
2. Sore: hitung uang fisik, lalu **Tutup sesi kas** dan isi hasil hitungan.
3. Aplikasi menampilkan selisih. Selisih bukan vonis; bisa jadi ada uang kembalian yang salah,
   atau ada penjualan yang belum dicatat.

## Membaca laporan

Menu **Laporan** punya sembilan tab. Yang paling sering dipakai:

- **Penjualan**: berapa transaksi dan berapa omzet pada periode tertentu.
- **Produk**: barang apa yang paling laku.
- **Laba rugi**: apakah warung untung bulan ini.

Istilah di laporan laba rugi:

| Istilah | Arti sederhana |
| --- | --- |
| **Omzet** | Total uang dari penjualan |
| **Harga pokok penjualan** | Modal barang yang terjual |
| **Laba kotor** | Omzet − modal barang |
| **Pengeluaran** | Biaya operasional (listrik, gaji, transportasi) |
| **Laba bersih** | Laba kotor − pengeluaran |

Semua tab bisa diunduh sebagai CSV untuk dibuka di Excel.

## Mengelola pengguna

Menu **Pengguna** (hanya pemilik). Tiga peran:

- **Pemilik**: akses penuh, termasuk mengubah pengaturan dan pengguna.
- **Admin**: mengurus operasional harian, tidak bisa mengubah pengguna dan pengaturan.
- **Kasir**: hanya menjalankan kasir dan melihat data yang diperlukan.

**Bila kasir berhenti:** jangan hapus akunnya. Nonaktifkan saja, agar riwayat transaksinya tetap
tercatat dengan nama yang benar.

## Melihat siapa melakukan apa

Menu **Log Aktivitas** mencatat transaksi, pembatalan, perubahan produk, penyesuaian stok,
pembayaran, dan perubahan pengaturan. Gunakan ini bila ada angka yang terasa janggal.

## Pertanyaan yang sering muncul

**Stok saya tidak cocok padahal tidak ada penjualan.**
Buka **Stok & Mutasi**, cari produknya, lalu periksa riwayat mutasi. Bila perlu, lakukan
**Sesuaikan stok** dengan alasan yang jelas (misalnya "barang rusak").

**Salah memasukkan transaksi.**
Buka **Riwayat Penjualan**, cari notanya, lalu batalkan. Stok kembali dan kas tercatat keluar.
Pembatalan tidak bisa dibatalkan.

**Harga barang naik dari supplier.**
Ubah harga beli di produk, atau catat lewat pembelian baru agar harga rata-rata ikut menyesuaikan.

**Bisa dipakai di dua HP sekaligus?**
Bisa. Setiap pengguna punya akun sendiri, dan stok dikunci saat transaksi sehingga dua kasir tidak
bisa menjual barang terakhir bersamaan.

**Data saya aman?**
Data tersimpan di server yang Anda (atau admin Anda) kelola. Pastikan cadangan harian berjalan;
lihat [backup-restore.md](backup-restore.md).

**Lupa kata sandi.**
Minta pemilik atau admin mengatur ulang lewat menu **Pengguna** → **Atur ulang sandi**.
