# Kebijakan keamanan

WaroengKu menyimpan data keuangan usaha kecil: penjualan, utang, piutang, dan kas.
Kebocoran data semacam ini bisa merugikan pemilik warung secara langsung, jadi kami
menanggapi laporan keamanan dengan serius.

## Melaporkan kerentanan

**Jangan** membuka issue publik untuk masalah keamanan.

Laporkan lewat salah satu jalur berikut:

1. Tab **Security → Report a vulnerability** pada repositori GitHub (disarankan, bersifat privat).
2. Surel ke pemelihara: `hairift@gmail.com` dengan subjek `[WaroengKu] Laporan keamanan`.

Sertakan bila memungkinkan:

- Jenis kerentanan dan komponen yang terdampak (berkas, rute, atau fungsi).
- Langkah reproduksi yang paling singkat.
- Dampak yang mungkin terjadi.
- Saran perbaikan bila ada.

## Yang bisa diharapkan

| Tahap | Target waktu |
| --- | --- |
| Konfirmasi laporan diterima | 3 hari kerja |
| Penilaian awal dan rencana perbaikan | 10 hari kerja |
| Perbaikan untuk masalah kritis | 30 hari |

Kami akan memberi kabar bila ada penundaan. Anda akan disebut sebagai penemu pada catatan rilis
bila mengizinkan.

## Cakupan

Termasuk dalam cakupan:

- Aplikasi web di `src/` (autentikasi, otorisasi, validasi, unggahan berkas).
- Skema dan migrasi basis data di `src/db/`.
- Konfigurasi server dan adapter di `astro.config.mjs`.
- Alur CI di `.github/workflows/`.

Di luar cakupan:

- Lingkungan pengembangan lokal yang sudah dimodifikasi (misalnya `SESSION_SECRET` lemah
  atau kata sandi basis data `root`).
- Serangan yang memerlukan akses fisik ke perangkat pemilik warung.
- Layanan pihak ketiga (MySQL, hosting) — laporkan langsung ke penyedianya.
- Hasil pemindaian otomatis tanpa dampak yang bisa dijelaskan.

## Praktik keamanan yang sudah diterapkan

Ringkasan lengkap ada di [docs/security.md](docs/security.md). Secara singkat:

- Kata sandi di-hash dengan scrypt dan garam acak per pengguna.
- Sesi memakai token acak 256-bit; yang disimpan di basis data hanya hash SHA-256-nya.
- Cookie sesi `HttpOnly`, `SameSite=Lax`, dan `Secure` saat produksi.
- Setiap aksi diperiksa izinnya di server, bukan hanya disembunyikan di antarmuka.
- Semua input divalidasi dengan Zod sebelum menyentuh basis data.
- Query memakai prepared statement (Drizzle ORM), tidak ada penyusunan SQL dari string pengguna.
- Login dibatasi per alamat IP dan per akun untuk menahan percobaan tebakan kata sandi.
- Unggahan berkas dibatasi tipe MIME, ukuran, dan nama berkas yang dihasilkan server.
- Header keamanan (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP) dipasang
  lewat middleware.

## Versi yang didukung

Proyek ini masih pra-1.0. Perbaikan keamanan diberikan pada versi terbaru di cabang `main`.
Bila Anda memakai versi lama, perbarui ke rilis terakhir sebelum melaporkan masalah.
