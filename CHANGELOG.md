# Riwayat perubahan

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan
penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [0.3.0] - 2026-12-28

### Diubah

- **Fallback foto produk kembali ke inisial nama.** Produk yang belum punya foto kini
  menampilkan inisial nama (misalnya "Indomie Goreng" menjadi "IG") di kartu kasir, daftar
  produk, dan form produk — bukan ikon atau gambar templat. Helper bersama ada di
  `src/lib/inisial.js` dan dipakai oleh `KasirApp.svelte` serta `Photo.astro`.
- **Sistem templat SVG dihapus.** `src/lib/fotoTemplat.js`, `public/gambar/templat/*.svg`,
  `public/gambar/produk-placeholder.svg`, dan `scripts/render-foto-templat.mjs` dibuang karena
  tidak lagi dipakai. Kartu kasir tidak lagi menebak gambar dari nama produk.
- Kartu produk kasir memakai area foto yang lebih tinggi (80 px) dengan `object-contain` di
  atas latar putih, sehingga foto produk utuh tidak terpotong; produk tanpa foto memakai
  latar krem dengan inisial besar.

### Ditambahkan

- **18 foto contoh asli** untuk produk demo di `public/gambar/produk/` (WebP 480 × 480 px,
  total ± 0,3 MB), terpasang lewat kolom `foto_path` di data awal. Contohnya Beng-Beng,
  Indomie Goreng, Aqua 600ml, Teh Botol Sosro, Chitato, Taro Net, Kopi Kapal Api, Ultra Milk,
  beras, telur, gula, minyak goreng, Lifebuoy, Sunsilk, LPG 3 kg, galon, dan Paseo.
- [docs/kredit-foto.md](docs/kredit-foto.md): sumber tiap foto contoh, catatan merek dagang,
  dan aturan penggantian dengan foto sendiri.
- `tests/unit/inisial.test.js` (4 uji) dan `tests/unit/foto-produk.test.js` (3 uji yang
  memastikan tiap produk demo punya berkas foto persegi 480 px dan tidak ada berkas yatim).
- Uji end-to-end baru di `tests/e2e/kasir.spec.js`: produk demo menampilkan foto contoh dan
  produk baru tanpa foto menampilkan inisial "GU".
- Tombol ganti foto di kartu kasir tetap dipertahankan sehingga produk baru tinggal diberi
  foto; unggahan disimpan di `storage/uploads/` dan tidak menimpa foto contoh.

### Catatan

- Total uji: 66 uji unit, 54 uji integrasi (MySQL sungguhan), 21 uji end-to-end Playwright.
- Foto contoh berasal dari halaman produk publik dan hak ciptanya milik pemilik masing-masing;
  lihat [docs/kredit-foto.md](docs/kredit-foto.md).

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

[0.3.0]: https://github.com/hairift/WaroengKu/releases/tag/v0.3.0
[0.2.0]: https://github.com/hairift/WaroengKu/releases/tag/v0.2.0
[0.1.0]: https://github.com/hairift/WaroengKu/releases/tag/v0.1.0
