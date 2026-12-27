# Keamanan

Aplikasi ini menyimpan data keuangan usaha kecil. Dokumen ini menjelaskan ancaman yang
diperhitungkan, pengendalian yang dipakai, dan batasan yang masih ada, tanpa dibesar-besarkan.

## Model ancaman singkat

| Asumsi | Konsekuensi |
| --- | --- |
| Aplikasi dipasang di server milik sendiri atau VPS sewaan | Keamanan sistem operasi dan basis data adalah tanggung jawab pemasang |
| Diakses dari browser modern di jaringan warung atau HP pemilik | Tidak ada dukungan browser lama; TLS wajib di produksi |
| Pengguna adalah orang dalam (pemilik, admin, kasir) | Ancaman utama bukan penyerang luar, melainkan kesalahan dan penyalahgunaan wewenang |
| Data satu warung | Tidak ada isolasi multi-tenant; satu instalasi untuk satu warung |

Ancaman yang paling mungkin terjadi, berurutan: kata sandi lemah/dipakai ulang, kasir memakai
akun milik orang lain, perangkat warung ditinggal dalam keadaan login, dan data diubah langsung
di basis data tanpa jejak.

## Autentikasi

| Aspek | Implementasi |
| --- | --- |
| Hash kata sandi | scrypt, `N=16384, r=8, p=1`, kunci 64 byte, garam acak 16 byte per pengguna (`src/lib/auth/password.js`) |
| Format hash | `scrypt$N$r$p$salt$hash`; parameter tersimpan agar bisa ditingkatkan tanpa memutus hash lama |
| Perbandingan | `timingSafeEqual`, sehingga waktu respons tidak membocorkan informasi |
| Normalisasi | `NFKC` sebelum hashing agar karakter unicode yang tampak sama tetap cocok |
| Batas percobaan | 5 percobaan per (IP + email) dalam 15 menit; melebihi itu dikunci sementara |
| Pesan gagal | Selalu "Email atau kata sandi salah"; tidak membedakan email tidak ada vs sandi salah |

**Batasan:** pembatas login disimpan di memori proses. Bila aplikasi dijalankan di beberapa
instance, batasnya tidak berlaku global. Untuk satu warung dengan satu instance, ini memadai;
bila perlu, ganti penyimpanannya dengan Redis.

## Sesi

| Aspek | Implementasi |
| --- | --- |
| Token | 32 byte acak + id sesi; yang disimpan di basis data hanya hash SHA-256 token |
| Cookie | `wk_sesi`, `HttpOnly`, `SameSite=Lax`, `Secure` saat `NODE_ENV=production`, `Path=/` |
| Umur | 7 hari, diperpanjang otomatis bila dipakai |
| Pencabutan | Logout menghapus baris sesi; sesi kedaluwarsa dibersihkan saat login berikutnya |

Karena token asli tidak pernah disimpan di server, kebocoran basis data tidak langsung
memberi penyerang sesi yang bisa dipakai.

**Batasan:** `SameSite=Lax` melindungi dari sebagian besar CSRF, dan Astro dikonfigurasi dengan
`security.checkOrigin: true` untuk memeriksa origin permintaan POST. Tidak ada token CSRF
terpisah per formulir. Bila nanti ada permintaan lintas situs yang sah, mekanisme ini harus
ditinjau ulang.

## Otorisasi

- Izin diperiksa di **server** pada setiap halaman (`jaga`) dan setiap aksi tulis (`pastikanIzin`).
- Matriks izin ada di `src/lib/permissions.js`; tiga peran: pemilik, admin, kasir.
- Menyembunyikan menu di antarmuka hanya kenyamanan tampilan. Mengakses URL langsung tanpa izin
  menghasilkan halaman 403.
- Endpoint API memeriksa sesi lebih dulu dan mengembalikan `401` bila belum masuk.

## Validasi input

- Semua input melewati skema Zod (`periksaSkema`) sebelum menyentuh basis data.
- Kegagalan validasi menjadi `ValidationError` (HTTP 422) dengan pesan per kolom, bukan
  kesalahan server 500.
- Tipe data, panjang, rentang angka, dan format tanggal diperiksa; nilai di luar batas ditolak.
- Total transaksi **tidak pernah** diterima dari browser; server menghitung ulang dari harga di
  basis data.

## Injeksi SQL

- Seluruh query memakai Drizzle ORM dengan parameter terikat (prepared statement).
- Bagian SQL mentah (`sql.raw`) hanya dipakai untuk potongan yang tidak berasal dari pengguna,
  seperti nama tabel tetap dan ekspresi `CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00')`.
- Tidak ada penggabungan string input pengguna ke dalam SQL.

## XSS

- Astro meng-escape ekspresi di template secara default.
- Tidak ada penggunaan `set:html` pada data pengguna.
- Di Svelte, `{@html}` tidak dipakai untuk data pengguna; aturan ESLint `svelte/no-at-html-tags`
  diaktifkan sebagai pengingat.
- Content Security Policy dipasang di produksi: `default-src 'self'`, `object-src 'none'`,
  `frame-ancestors 'none'`.

## Header keamanan

Dipasang oleh `src/middleware.js` pada semua respons:

| Header | Nilai | Fungsi |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | Mencegah browser menebak tipe konten |
| `X-Frame-Options` | `DENY` | Mencegah aplikasi dibingkai (clickjacking) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Tidak membocorkan URL internal |
| `Permissions-Policy` | `geolocation=(), microphone=(), camera=()` | Menonaktifkan API perangkat yang tidak dipakai |
| `Cross-Origin-Opener-Policy` | `same-origin` | Mengisolasi konteks penjelajahan |
| `Content-Security-Policy` | lihat di atas | Hanya di produksi (server dev butuh inline script) |

**Batasan:** CSP masih memuat `script-src 'unsafe-inline'` karena Astro menyisipkan skrip
hidrasi secara inline. Menghapusnya memerlukan nonce per permintaan; belum dikerjakan.

## Unggahan berkas

- Hanya `image/jpeg`, `image/png`, dan `image/webp`.
- Ukuran dibatasi `MAX_UPLOAD_BYTES` (bawaan 2 MB).
- **Signature berkas diperiksa**, bukan hanya header `Content-Type` yang bisa dipalsukan.
- Nama berkas dibuat ulang dari 16 byte acak + ekstensi yang ditentukan server, sehingga nama asli
  dari pengguna tidak pernah dipakai di jalur berkas (mencegah path traversal).
- Berkas disimpan di luar direktori yang dapat dieksekusi, dan disajikan lewat rute
  `/api/media/[nama]` yang memvalidasi nama berkas.

## Integritas data

- Semua penulisan multi-tabel berada dalam `db.transaction()`.
- Baris produk yang stoknya berubah dikunci dengan `SELECT ... FOR UPDATE` untuk mencegah
  dua kasir menjual barang terakhir bersamaan.
- `sales.idempotency_key` unik mencegah nota ganda akibat klik berulang atau koneksi terputus.
- Pembayaran utang/piutang divalidasi agar tidak melebihi sisa tagihan.
- Setiap perubahan stok tercatat di `stock_movements`; setiap tindakan penting di `activity_logs`.

## Rahasia dan konfigurasi

- `.env` tidak pernah di-commit; hanya `.env.example` yang disertakan.
- `.gitignore` mengecualikan `.env`, `.env.*`, dan seluruh isi `storage/uploads/`.
- `SESSION_SECRET` wajib diganti; nilai contoh di `.env.example` sengaja dibuat jelas-jelas palsu.
- Akun demo dari seed hanya untuk pengembangan. Menjalankan seed di produksi berarti kata sandi
  pemilik diketahui publik.
- Koneksi basis data memakai TLS bila `DB_SSL=true`. Selama TLS tidak aktif, driver diizinkan
  mengambil kunci publik server (`allowPublicKeyRetrieval`) karena MySQL 8 memakai
  `caching_sha2_password`. Konsekuensinya, pada jaringan tanpa TLS pihak di tengah jalur bisa
  memalsukan kunci tersebut dan menangkap kata sandi basis data. Karena itu, untuk server yang
  diakses lewat jaringan publik, aktifkan `DB_SSL=true` agar izin itu otomatis ditutup.

## Yang belum dikerjakan

| Keterbatasan | Risiko | Rencana |
| --- | --- | --- |
| Tanpa 2FA | Akun pemilik bisa diambil alih bila kata sandinya bocor | Ditambahkan bila ada kebutuhan nyata |
| Tanpa token CSRF per formulir | Bergantung pada `SameSite=Lax` + pemeriksaan origin | Tinjau bila ada integrasi lintas situs |
| CSP masih `unsafe-inline` untuk script | Sedikit memperlemah pertahanan XSS | Perlu nonce per permintaan |
| Pembatas login in-memory | Tidak berlaku lintas instance | Pindah ke Redis bila multi-instance |
| Tanpa enkripsi kolom di tingkat basis data | Siapa pun dengan akses MySQL bisa membaca data | Andalkan kontrol akses basis data + enkripsi disk |
| Tanpa audit perubahan langsung di basis data | Perubahan manual tidak terdeteksi aplikasi | Pemeriksa konsistensi stok membantu mendeteksi |
| Koneksi basis data tanpa TLS secara bawaan | Kata sandi basis data bisa disadap di jaringan tidak tepercaya | Aktifkan `DB_SSL=true` bila basis data diakses lewat jaringan publik |
| 4 peringatan `npm audit` pada perkakas pengembangan | Hanya menyentuh `drizzle-kit` dan `esbuild` saat menjalankan migrasi; tidak ikut ke produksi | Menunggu rilis `drizzle-kit` yang melepas `@esbuild-kit/esm-loader` |

### Catatan tentang `npm audit`

`npm audit --omit=dev` (dependensi yang benar-benar dikirim ke produksi) melaporkan
**0 kerentanan**. Advisory css-what dan domutils pada rantai svgo (optimasi SVG saat
build, lewat Astro dan astro-icon) ditutup dengan `overrides` di `package.json`:
css-what 8.1, css-select 7.0, dan domutils 4.1. svgo hanya memakai API selector yang
stabil (`is`, `selectAll`, `selectOne`, `parse`, `isTraversal`), dan build produksi
diverifikasi dengan versi-versi tersebut. Sisa 4 peringatan tingkat *moderate* berasal
dari rantai `drizzle-kit` → `@esbuild-kit/esm-loader` → `esbuild`, yang hanya dipakai
saat menjalankan `npm run db:generate`/`db:migrate` di komputer pengembang. Versi
`drizzle-kit` terbaru (0.31.11) masih membawa paket tersebut, jadi belum ada
perbaikan yang bisa diterapkan tanpa menurunkan versi.

## Melaporkan masalah keamanan

Lihat [SECURITY.md](../SECURITY.md). Jangan membuka issue publik untuk kerentanan.
