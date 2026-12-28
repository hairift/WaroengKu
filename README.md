<div align="center">

<img src="public/logo/waroengku-lockup.png" alt="WaroengKu" width="340" />

**Aplikasi kasir, stok, utang-piutang, dan keuangan sederhana untuk warung Indonesia.**

Dibuat untuk dipakai orang yang tidak pernah belajar akuntansi, bukan untuk akuntan.

[Fitur](#fitur) · [Pasang](#pasang-cepat) · [Tangkapan layar](#tangkapan-layar) · [Dokumentasi](docs/) · [Kontribusi](CONTRIBUTING.md)

</div>

---

## Kenapa WaroengKu

Warung kelontong biasanya mencatat di buku tulis: penjualan harian, bon pelanggan, utang ke supplier,
dan uang kas bercampur di satu halaman. Akibatnya pemilik tidak pernah tahu laba sesungguhnya.

WaroengKu menyatukan semuanya dalam satu aplikasi web yang:

- **Jujur soal uang.** Semua nominal disimpan sebagai bilangan bulat (sen), bukan pecahan mengambang.
  Tidak ada selisih satu rupiah karena pembulatan.
- **Tidak menghitung ganda.** Membayar bon pelanggan bukan penjualan baru; memindahkan uang ke bank
  bukan pengeluaran. Laporan dibuat agar angka tidak dobel.
- **Bisa diaudit.** Setiap perubahan stok meninggalkan jejak di buku mutasi; setiap tindakan penting
  tercatat di log aktivitas.
- **Berbahasa manusia.** Pesan galat menjelaskan apa yang salah dan apa yang harus dilakukan.

## Fitur

| Modul | Isi |
| --- | --- |
| **Kasir** | Cari produk / pindai barcode, kartu produk berfoto (produk demo memakai foto contoh, produk baru memakai inisial nama sampai fotonya diunggah) dengan tombol ganti foto, keranjang, tahan & lanjutkan transaksi, diskon, pajak, bayar tunai/transfer/QRIS/tempo, hitung kembalian, cetak nota 58 mm / 80 mm / A4 |
| **Produk** | Kategori, satuan dasar + satuan tambahan (dus, pack), harga beli & jual, riwayat harga, foto produk, impor & ekspor CSV |
| **Stok** | Buku mutasi (masuk, keluar, penyesuaian, retur), stok opname massal, valuasi stok, peringatan stok menipis, pemeriksa konsistensi |
| **Pembelian** | Pembelian tunai/kredit, harga beli rata-rata bergerak, penerimaan stok otomatis, pembayaran utang ke supplier |
| **Pelanggan & bon** | Limit kredit, riwayat transaksi, umur piutang (aging), penerimaan pembayaran sebagian |
| **Keuangan** | Akun kas (tunai/bank/QRIS), pengeluaran berkategori, kas masuk, prive, transfer antar akun, sesi kas kasir, laba rugi sederhana |
| **Laporan** | Penjualan, produk terlaris, laba rugi, arus kas, piutang, utang, pembelian, stok, kinerja kasir; semuanya bisa diekspor CSV |
| **Pengguna** | Peran pemilik / admin / kasir dengan pemeriksaan izin di sisi server |
| **Sistem** | Log aktivitas, pengaturan warung, nota, PWA (bisa dipasang di HP), mode gelap mengikuti sistem |

## Tangkapan layar

Semua gambar di bawah diambil dari aplikasi yang benar-benar berjalan dengan data demo,
bukan mockup.

| Dashboard | Kasir |
| --- | --- |
| ![Dashboard](docs/screenshots/02-dashboard.png) | ![Kasir](docs/screenshots/03-kasir.png) |

| Stok & mutasi | Bon pelanggan |
| --- | --- |
| ![Stok](docs/screenshots/06-stok.png) | ![Piutang](docs/screenshots/12-piutang.png) |

| Kas & pengeluaran | Laba rugi |
| --- | --- |
| ![Keuangan](docs/screenshots/13-keuangan.png) | ![Laba rugi](docs/screenshots/15-laporan-laba-rugi.png) |

<details>
<summary>Lihat semua tangkapan layar</summary>

| Halaman | Berkas |
| --- | --- |
| Masuk | `docs/screenshots/01-login.png` |
| Produk | `docs/screenshots/04-produk.png` |
| Detail produk | `docs/screenshots/05-produk-detail.png` |
| Pembelian | `docs/screenshots/07-pembelian.png` |
| Pembelian baru | `docs/screenshots/08-pembelian-baru.png` |
| Supplier | `docs/screenshots/09-supplier.png` |
| Utang supplier | `docs/screenshots/10-utang-supplier.png` |
| Pelanggan | `docs/screenshots/11-pelanggan.png` |
| Laporan penjualan | `docs/screenshots/14-laporan.png` |
| Pengguna | `docs/screenshots/16-pengguna.png` |
| Pengaturan | `docs/screenshots/17-pengaturan.png` |
| Log aktivitas | `docs/screenshots/18-audit.png` |
| Nota 58 mm | `docs/screenshots/19-nota.png` |
| Tampilan HP | `docs/screenshots/20-mobile-dashboard.png`, `21-mobile-kasir.png` |

</details>

## Teknologi

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Kerangka | [Astro](https://astro.build) 7 (SSR) | Halaman cepat, HTML dari server, sedikit JavaScript |
| Antarmuka | [Svelte](https://svelte.dev) 5 | Interaksi kasir yang responsif tanpa framework berat |
| Gaya | [Tailwind CSS](https://tailwindcss.com) 4 | Token warna konsisten, tanpa CSS tak terpakai |
| Basis data | MySQL 8 + [Drizzle ORM](https://orm.drizzle.team) | Transaksi ACID, migrasi SQL yang bisa dibaca manusia |
| Validasi | [Zod](https://zod.dev) | Satu sumber kebenaran untuk validasi input |
| Grafik | [Apache ECharts](https://echarts.apache.org) | Grafik penjualan yang ringan dan tajam |
| Uji | Vitest + Playwright | Unit, integrasi (MySQL sungguhan), dan end-to-end |

Tidak ada TypeScript di proyek ini; seluruh kode memakai JavaScript ES Module.

## Pasang cepat

Prasyarat: **Node.js 22.23.4+** (atau 24+), **MySQL 8+**, dan npm.

```bash
# 1. Ambil kode
git clone https://github.com/hairift/WaroengKu.git
cd WaroengKu

# 2. Pasang dependensi
npm install

# 3. Siapkan konfigurasi
cp .env.example .env
#    lalu isi DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, dan SESSION_SECRET

# 4. Buat basis data
mysql -u root -p -e "CREATE DATABASE waroengku_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p -e "CREATE USER 'waroengku'@'localhost' IDENTIFIED BY 'kata-sandi-kuat';"
mysql -u root -p -e "GRANT ALL PRIVILEGES ON waroengku_dev.* TO 'waroengku'@'localhost';"

# 5. Migrasi + data demo
npm run db:migrate
npm run db:seed

# 6. Jalankan
npm run dev
```

Buka <http://localhost:4321> dan masuk dengan akun demo:

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Pemilik | `owner@waroengku.local` | `Waroeng123!` |
| Admin | `admin@waroengku.local` | `Admin123!` |
| Kasir | `kasir@waroengku.local` | `Kasir123!` |

> **Penting:** akun demo hanya untuk pengembangan. Jalankan `npm run db:seed` di server publik
> berarti siapa pun tahu kata sandinya. Untuk produksi, buat pengguna sendiri lewat menu
> **Pengguna** setelah migrasi, tanpa menjalankan seed.

Panduan lengkap: [docs/installation.md](docs/installation.md).

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Server pengembangan di port 4321 |
| `npm run build` | Build produksi ke `dist/` |
| `npm start` | Jalankan hasil build |
| `npm run db:generate` | Buat berkas migrasi dari perubahan skema |
| `npm run db:migrate` | Terapkan migrasi |
| `npm run db:seed` | Isi data demo (butuh migrasi) |
| `npm run db:reset` | Kosongkan semua tabel lalu isi ulang data demo |
| `npm test` | Uji unit + integrasi |
| `npm run test:unit` | Uji unit saja (cepat, tanpa basis data) |
| `npm run test:integration` | Uji integrasi dengan MySQL |
| `npm run test:e2e` | Uji end-to-end Playwright |
| `npm run lint` | ESLint untuk Astro, Svelte, dan JavaScript |

## Struktur proyek

```
src/
├── components/      Komponen Astro dan Svelte (kasir, formulir, grafik)
├── db/              Skema Drizzle, migrator, seed, reset
├── layouts/         Kerangka halaman aplikasi dan autentikasi
├── lib/             Uang, tanggal, izin, sesi, validasi, unggahan
├── pages/           Rute Astro (halaman + API internal)
├── services/        Logika bisnis dan transaksi basis data
└── styles/          Token desain Tailwind
drizzle/             Berkas migrasi SQL
tests/               unit/, integration/, e2e/
docs/                Dokumentasi teknis dan tangkapan layar
```

Aturan penting: **halaman tidak berbicara langsung ke basis data.** Semua penulisan melewati
lapisan `services/`, tempat validasi, transaksi, dan pencatatan audit terjadi.

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [Arsitektur](docs/architecture.md) | Lapisan aplikasi, alur permintaan, keputusan desain |
| [Basis data](docs/database.md) | Tabel, relasi, indeks, konvensi penyimpanan uang |
| [Fitur](docs/features.md) | Perilaku tiap modul dan aturan bisnisnya |
| [Instalasi](docs/installation.md) | Dari nol sampai berjalan, termasuk pemecahan masalah |
| [Deployment](docs/deployment.md) | Pilihan hosting gratis, konfigurasi produksi |
| [Cadangan & pemulihan](docs/backup-restore.md) | Strategi backup dan uji pemulihan |
| [Keamanan](docs/security.md) | Model ancaman dan pengendalian yang dipakai |
| [Kredit foto](docs/kredit-foto.md) | Sumber dan status 18 foto contoh produk demo |
| [Panduan pengguna](docs/user-guide.md) | Petunjuk pemakaian harian untuk pemilik warung |
| [Rencana](docs/roadmap.md) | Yang sudah ada, yang belum, dan alasannya |

## Lisensi

[MIT](LICENSE): bebas dipakai, diubah, dan dijual kembali, dengan tetap menyertakan hak cipta.
