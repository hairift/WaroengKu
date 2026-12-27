# Riwayat perubahan

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan
penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [0.2.0] - 2026-12-27

### Ditambahkan

- Foto templat produk di layar kasir: produk tanpa foto unggahan memakai gambar templat bergaya
  foto produk (set orisinal WaroengKu, `public/gambar/templat/`), dipilih dari nama lalu kategori
  produk, sehingga kartu kasir tidak pernah kosong.
- Tombol ganti foto di setiap kartu produk kasir. Kasir dan pemilik bisa mengunggah foto sendiri
  tanpa membuka form produk lengkap (`POST /api/kasir/foto`, izin baru `produk.foto`).
- `ubahFotoProduk` di `services/product.service.js`: hanya menyentuh kolom `foto_path`, mencatat
  aktivitas `produk.foto`, dan membersihkan foto lama.
- Uji unit `tests/unit/fotoTemplat.test.js` untuk tebakan templat dan keberadaan berkasnya
  (total uji unit kini 65).
- Panduan pengguna menjelaskan tombol ganti foto di kartu kasir; tabel fitur di README menyebut
  foto templat dan ganti foto cepat.

### Diubah

- Identitas merek kini memakai emblem pasar WaroengKu (`public/logo/waroengku-emblem.png`):
  kanopi bergaris, keranjang, nota centang, dan tulisan WaroengKu dalam satu gambar bundar.
  Logo kanopi + huruf W sebelumnya dihapus.
- Seluruh turunan aset merek dirender ulang dari emblem itu lewat `scripts/render-brand.mjs`:
  favicon (PNG), ikon PWA 192/512 (termasuk versi maskable), apple-touch-icon, gambar OG, dan
  lockup transparan untuk README.
- Komponen `Merek`, `AppLayout`, favicon halaman, nota, dan `site.webmanifest` diarahkan ke emblem
  dan berkas turunannya yang baru. Teks nama yang dobel di samping emblem dihapus.
- `scripts/render-brand.mjs` mencari Chromium yang benar-benar terpasang, bukan hanya versi yang
  diminta pustaka Playwright.
- Tanda pisah panjang (em dash) di README, dokumentasi, dan teks antarmuka diganti dengan titik
  dua, titik koma, atau koma sesuai konteks; rentang tanggal dan angka memakai tanda hubung biasa.
- Tangkapan layar dokumentasi diregenerasi dari aplikasi yang berjalan: emblem baru dan kartu
  kasir berfoto templat kini terlihat di seluruh gambar.
- `.gitignore` mengecualikan folder alat bantu lokal `.perch/`.

### Diperbaiki

- Konfigurasi Vitest tidak lagi memakai `poolOptions` yang dihapus sejak Vitest 4, sehingga
  peringatan deprecation hilang. Perilaku uji berurutan tetap sama lewat `fileParallelism: false`.
- Persyaratan Node di `engines`, README, dan dokumentasi disesuaikan dengan kebutuhan Astro 7
  (>=22.23.4); sebelumnya tertulis >=20.11.0 yang sudah tidak akurat dan membuat build gagal
  pada Node 22 lawas.

### Keamanan

- Kerentanan css-what dan domutils pada rantai svgo (optimasi SVG saat build) ditutup dengan
  `overrides` ke versi patch: css-what 8.1, css-select 7.0, domutils 4.1. `npm audit --omit=dev`
  kembali melaporkan 0 kerentanan; build produksi diverifikasi dengan versi tersebut.

## [0.1.0] - 2026-12-08

Versi pertama yang berjalan penuh: kasir, stok, piutang, utang, keuangan, dan laporan
sudah dapat dipakai dari awal sampai akhir.

### Ditambahkan

- Modul kasir: pencarian produk, pindai barcode, keranjang, tahan & lanjutkan transaksi,
  diskon, pajak, empat metode pembayaran (tunai, transfer, QRIS, tempo), hitung kembalian.
- Nota penjualan ukuran 58 mm, 80 mm, dan A4 dengan gaya cetak khusus serta opsi simpan PDF.
- Manajemen produk: kategori, satuan dasar dan satuan tambahan (dus/pack), riwayat harga,
  foto produk, impor dan ekspor CSV.
- Inventori: buku mutasi stok, penyesuaian dengan alasan wajib, stok opname massal,
  valuasi stok, dan pemeriksa konsistensi antara stok tercatat dan mutasi.
- Pembelian dan supplier: pembelian tunai/kredit, harga beli rata-rata bergerak,
  penerimaan stok otomatis, pembayaran utang supplier.
- Pelanggan dan piutang: limit kredit, umur piutang, penerimaan pembayaran sebagian
  dengan validasi agar tidak melebihi sisa.
- Keuangan: akun kas, pengeluaran berkategori, kas masuk, prive, transfer antar akun,
  sesi kas kasir (buka/tutup), dan laporan laba rugi sederhana tanpa penghitungan ganda.
- Laporan: penjualan, produk terlaris, laba rugi, arus kas, piutang, utang, pembelian,
  stok, dan kinerja kasir; seluruhnya dapat diekspor CSV.
- Manajemen pengguna dengan tiga peran (pemilik, admin, kasir) dan pemeriksaan izin di server.
- Log aktivitas untuk tindakan penting beserta penyaring pengguna dan jenis tindakan.
- Identitas merek: logo SVG, ikon aplikasi 192/512, apple-touch-icon, favicon, dan gambar OG.
- PWA: manifest, ikon, dan `start_url` sehingga aplikasi dapat dipasang di layar utama HP.
- Uji: 59 uji unit, 54 uji integrasi (MySQL sungguhan), dan 20 uji end-to-end Playwright.
- CI GitHub Actions: lint, uji unit/integrasi dengan layanan MySQL, build produksi,
  dan uji end-to-end.

### Catatan teknis

- Nominal uang disimpan sebagai bilangan bulat sen; kuantitas dalam mili.
- Seluruh penulisan transaksi memakai `db.transaction()` dengan penguncian baris
  (`SELECT ... FOR UPDATE`) pada produk yang stoknya berubah.
- Migrasi SQL di `drizzle/` dapat dijalankan ulang dari basis data kosong.
- Data demo (`npm run db:seed`) terpisah dari data produksi dan tidak dijalankan otomatis.
- Koneksi MySQL 8 didukung apa adanya: `allowPublicKeyRetrieval` dibuka hanya saat TLS
  tidak dipakai, dan TLS dapat diaktifkan lewat `DB_SSL=true`.

### Belum termasuk pada versi ini

- Aplikasi belum diterbitkan ke hosting mana pun. Prosedur lengkapnya ada di
  [docs/deployment.md](docs/deployment.md), tetapi belum dijalankan karena tidak ada
  kredensial server yang tersedia.
- Cetak langsung ke printer thermal, notifikasi stok menipis, dan mode luring masih
  berupa rencana di [docs/roadmap.md](docs/roadmap.md).

[0.2.0]: https://github.com/hairift/WaroengKu/releases/tag/v0.2.0
[0.1.0]: https://github.com/hairift/WaroengKu/releases/tag/v0.1.0
