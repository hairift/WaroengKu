# Instalasi

Panduan ini mengantar dari komputer kosong sampai WaroengKu berjalan di
<http://localhost:4321> dengan data demo.

## Prasyarat

| Perangkat | Versi minimal | Cara memeriksa |
| --- | --- | --- |
| Node.js | 22.23.4 | `node -v` |
| npm | 10 | `npm -v` |
| MySQL | 8.0 | `mysql --version` |

MySQL 5.7 **tidak didukung** karena skema memakai `CHECK` dan fungsi `CONVERT_TZ` dengan
zona waktu bernama.

## 1. Ambil kode

```bash
git clone https://github.com/hairift/WaroengKu.git
cd WaroengKu
```

## 2. Pasang dependensi

```bash
npm install
```

## 3. Siapkan basis data

### Opsi A: MySQL yang sudah terpasang

```sql
CREATE DATABASE waroengku_dev
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'waroengku'@'localhost' IDENTIFIED BY 'kata-sandi-kuat';
GRANT ALL PRIVILEGES ON waroengku_dev.* TO 'waroengku'@'localhost';
FLUSH PRIVILEGES;
```

### Opsi B: Docker (paling cepat)

```bash
docker run --name waroengku-mysql \
  -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=waroengku_dev \
  -e MYSQL_USER=waroengku \
  -e MYSQL_PASSWORD=kata-sandi-kuat \
  -p 3306:3306 \
  -d mysql:8.0
```

### Basis data untuk pengujian

Uji integrasi memakai basis data terpisah agar data pengembangan tidak terhapus:

```sql
CREATE DATABASE waroengku_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON waroengku_test.* TO 'waroengku'@'localhost';
```

## 4. Konfigurasi

```bash
cp .env.example .env
```

Isi `.env`:

```ini
NODE_ENV=development
APP_URL=http://localhost:4321
SESSION_SECRET=<hasil perintah di bawah>

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=waroengku
DB_PASSWORD=kata-sandi-kuat
DB_NAME=waroengku_dev

UPLOAD_DIR=./storage/uploads
MAX_UPLOAD_BYTES=2097152
```

Buat `SESSION_SECRET` acak:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

> Jangan memakai nilai contoh. `SESSION_SECRET` yang lemah memungkinkan pemalsuan cookie sesi.

## 5. Migrasi dan data demo

```bash
npm run db:migrate     # membuat seluruh tabel
npm run db:seed        # mengisi data contoh 7 hari terakhir
```

Seed menampilkan ringkasan:

```
[WaroengKu] Seed selesai dalam 5959 ms.
  Produk   : 18
  Penjualan: 16
```

## 6. Jalankan

```bash
npm run dev
```

Buka <http://localhost:4321>. Anda akan diarahkan ke halaman masuk.

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Pemilik | `owner@waroengku.local` | `Waroeng123!` |
| Admin | `admin@waroengku.local` | `Admin123!` |
| Kasir | `kasir@waroengku.local` | `Kasir123!` |

## 7. Verifikasi

```bash
npm run lint        # harus tanpa keluaran
npm test            # 120 uji unit + integrasi
npm run build       # menghasilkan dist/
```

Untuk uji end-to-end, pasang browser Playwright sekali saja:

```bash
npx playwright install chromium
npm run test:e2e
```

## Struktur berkas setelah instalasi

```
WaroengKu/
├── .env                  konfigurasi lokal (tidak di-commit)
├── dist/                 hasil build (dibuat oleh npm run build)
├── drizzle/              berkas migrasi SQL
├── storage/uploads/      foto produk yang diunggah (tidak di-commit)
└── src/
```

## Pemecahan masalah

**`ECONNREFUSED 127.0.0.1:3306`**
MySQL belum berjalan. Di Windows dengan Laragon/XAMPP, jalankan layanan MySQL-nya. Periksa juga
`DB_HOST`/`DB_PORT` di `.env`.

**`ER_ACCESS_DENIED_ERROR`**
Kredensial salah atau pengguna belum diberi hak atas basis data. Ulangi `GRANT ALL PRIVILEGES`.

**`PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`**
MySQL 8 mengautentikasi dengan `caching_sha2_password`. Bila koneksi tidak memakai TLS, driver
harus mengambil kunci publik server lebih dulu. Aplikasi sudah mengizinkannya secara otomatis
selama `DB_SSL` tidak diaktifkan, jadi galat ini biasanya muncul pada skrip atau alat lain yang
membuka koneksi sendiri. Untuk server yang mewajibkan enkripsi, setel `DB_SSL=true`.

**`Table 'waroengku_dev.users' doesn't exist`**
Migrasi belum dijalankan. Jalankan `npm run db:migrate`.

**`Kesalahan: satuan "tabung" belum terdaftar`** saat seed
Data satuan di `src/db/seed.js` tidak cocok dengan daftar produk. Ini memang dirancang gagal
keras agar produk tidak tersimpan tanpa satuan. Tambahkan satuannya ke daftar `units` di seed.

**Halaman kosong padahal server berjalan**
Komponen Svelte butuh direktif `client:load` atau `client:visible` di halaman Astro. Tanpa itu,
HTML terkirim tetapi JavaScript-nya tidak pernah dimuat.

**`Another astro dev server is already running`**
Hentikan server lama:

```bash
npx astro dev stop
```

**Grafik tidak muncul pada tangkapan layar otomatis**
ECharts menggambar setelah komponen aktif dan animasi masuknya selesai. Beri jeda sekitar 2 detik
sebelum memotret (lihat `scripts/screenshot.mjs`).

**Uji integrasi menghapus data pengembangan**
Uji integrasi memakai `waroengku_test`. Bila `DB_NAME` di `.env` tertimpa menjadi `waroengku_dev`
saat menjalankan uji, periksa `tests/setup.js`; di sanalah nama basis data uji dipaksa.

## Menghapus instalasi

```bash
# Hentikan server, lalu hapus data
mysql -u root -p -e "DROP DATABASE waroengku_dev;"
mysql -u root -p -e "DROP DATABASE waroengku_test;"
rm -rf node_modules dist storage/uploads .env
```
