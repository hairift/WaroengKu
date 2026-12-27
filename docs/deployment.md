# Deployment

WaroengKu adalah aplikasi Node.js yang membutuhkan **MySQL** dan **penyimpanan berkas yang
persisten** untuk foto produk. Dokumen ini menjelaskan cara memilih tempat menjalankannya
dan langkah konkret untuk beberapa pilihan.

> **Status:** repositori ini **belum** dideploy ke server publik. Tidak ada kredensial hosting
> yang tersedia saat proyek ini disusun, dan menaruh aplikasi kasir dengan data contoh di internet
> tanpa pengawasan justru berisiko. Langkah di bawah adalah prosedur yang dapat diulang; bagian
> [Yang perlu disiapkan sebelum publik](#yang-perlu-disiapkan-sebelum-publik) wajib dibaca lebih dulu.

## Kebutuhan runtime

| Kebutuhan | Keterangan |
| --- | --- |
| Node.js 22.23.4+ | Menjalankan `dist/server/entry.mjs` |
| MySQL 8 | Tidak bisa diganti SQLite; skema memakai fitur khusus MySQL |
| Penyimpanan persisten | `UPLOAD_DIR` untuk foto produk dan `storage/uploads` |
| Port HTTP | Adapter standalone mendengarkan `PORT` (bawaan 4321) |
| Variabel lingkungan | Lihat `.env.example` |

Aplikasi **tidak** menyimpan state di memori proses: sesi ada di basis data, jadi beberapa
instance bisa dijalankan di belakang load balancer selama semuanya menunjuk basis data yang sama
dan berbagi `UPLOAD_DIR`.

## Pilihan hosting

### Ringkasan

| Pilihan | Cocok untuk | Catatan penting |
| --- | --- | --- |
| **VPS kecil** (Hetzner, DigitalOcean, Contabo, IDCloudHost) | Produksi jangka panjang | Paling murah per sumber daya, tetapi Anda mengurus OS, MySQL, dan cadangan sendiri |
| **Railway / Render / Koyeb** | Uji coba dan warung tunggal | Bisa jalan gratis/berbayar murah; basis data terkelola berbayar atau pakai MySQL eksternal |
| **Aiven / TiDB Cloud (free tier)** | MySQL terkelola gratis | Kuota kecil, cocok untuk satu warung; tetap perlu host untuk aplikasi |
| **Shared hosting cPanel** | Tidak ada | **Tidak cocok**: umumnya hanya PHP, tidak bisa menjalankan Node |
| **Vercel / Netlify** | Tidak ada | **Tidak cocok**: serverless, tidak ada proses Node berjalan lama dan tidak ada disk persisten |

Harga dan kuota free tier berubah sering. Periksa kembali halaman penyedia sebelum memutuskan.

### Rekomendasi praktis

- **Satu warung, ingin gratis:** aplikasi di Render/Koyeb free tier + MySQL di Aiven free tier.
  Konsekuensinya: instance gratis biasanya tidur saat tidak dipakai (permintaan pertama lambat)
  dan penyimpanan berkas lokal hilang setiap redeploy; foto produk harus ditaruh di object storage.
- **Satu atau beberapa warung, ingin stabil:** VPS 1 vCPU / 2 GB RAM. MySQL, Node, dan Nginx
  berjalan di mesin yang sama. Biaya bulanan paling dapat diprediksi dan cadangan mudah diatur.
- **Banyak warung (multi-tenant):** satu instance per warung lebih aman daripada satu basis data
  bersama, karena kebocoran data antarpelanggan adalah risiko yang tidak sepadan.

## Prosedur di VPS (Ubuntu 24.04)

### 1. Siapkan sistem

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx mysql-server git curl

# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 2. Siapkan basis data

```bash
sudo mysql -e "CREATE DATABASE waroengku CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mysql -e "CREATE USER 'waroengku'@'localhost' IDENTIFIED BY 'KATA-SANDI-KUAT';"
sudo mysql -e "GRANT ALL PRIVILEGES ON waroengku.* TO 'waroengku'@'localhost';"
sudo mysql -e "FLUSH PRIVILEGES;"
```

### 3. Ambil kode dan build

```bash
sudo useradd -m -s /bin/bash waroengku
sudo -u waroengku git clone https://github.com/hairift/WaroengKu.git /home/waroengku/app
cd /home/waroengku/app
sudo -u waroengku npm ci
```

Buat `.env` produksi:

```ini
NODE_ENV=production
APP_URL=https://warung.contoh.id
SESSION_SECRET=<64 karakter acak>
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=waroengku
DB_PASSWORD=KATA-SANDI-KUAT
DB_NAME=waroengku
UPLOAD_DIR=/home/waroengku/app/storage/uploads
MAX_UPLOAD_BYTES=2097152
```

```bash
sudo -u waroengku npm run db:migrate
sudo -u waroengku npm run build
```

> **Jangan** menjalankan `npm run db:seed` di produksi. Seed membuat akun demo dengan kata sandi
> yang diketahui publik. Buat pengguna pertama lewat menu **Pengguna** setelah masuk, atau
> tambahkan satu pengguna pemilik secara manual melalui `src/db/seed.js` yang dimodifikasi.

### 4. Jalankan sebagai layanan

`/etc/systemd/system/waroengku.service`:

```ini
[Unit]
Description=WaroengKu
After=network.target mysql.service

[Service]
Type=simple
User=waroengku
WorkingDirectory=/home/waroengku/app
EnvironmentFile=/home/waroengku/app/.env
ExecStart=/usr/bin/node ./dist/server/entry.mjs
Restart=always
RestartSec=5
Environment=PORT=4321
Environment=HOST=127.0.0.1

# Pengerasan dasar
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/home/waroengku/app/storage

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now waroengku
sudo systemctl status waroengku
```

### 5. Nginx dan HTTPS

`/etc/nginx/sites-available/waroengku`:

```nginx
server {
    listen 80;
    server_name warung.contoh.id;

    client_max_body_size 3m;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/waroengku /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d warung.contoh.id
```

`X-Forwarded-Proto` penting agar cookie sesi memakai atribut `Secure` saat `APP_URL` memakai HTTPS.

### 6. Perbarui aplikasi

```bash
cd /home/waroengku/app
sudo -u waroengku git pull --ff-only
sudo -u waroengku npm ci
sudo -u waroengku npm run db:migrate    # selalu jalankan migrasi sebelum restart
sudo -u waroengku npm run build
sudo systemctl restart waroengku
```

### 7. Pemeriksaan setelah deploy

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://warung.contoh.id/login   # 200
curl -s -o /dev/null -w "%{http_code}\n" https://warung.contoh.id/app     # 302 ke /login
curl -sI https://warung.contoh.id/login | grep -i "x-frame-options"       # DENY
```

Masuk, buat satu transaksi percobaan, cetak nota, lalu batalkan. Bila semua berjalan, hapus
transaksi percobaan atau biarkan sebagai catatan pertama.

## Prosedur di Render + Aiven (jalur gratis)

1. Buat MySQL gratis di Aiven; catat host, port, pengguna, kata sandi, dan **CA certificate**.
2. Di Render, buat **Web Service** dari repositori GitHub:
   - Build command: `npm ci && npm run db:migrate && npm run build`
   - Start command: `node ./dist/server/entry.mjs`
   - Environment: semua variabel dari `.env.example`, `NODE_ENV=production`,
     `APP_URL=https://<nama>.onrender.com`
3. Karena instance gratis tidak punya disk persisten, **jangan** mengandalkan `UPLOAD_DIR` lokal.
   Pilih salah satu:
   - Gunakan object storage (S3/Cloudflare R2/Backblaze B2) dan ubah `src/lib/upload.js`
     agar menyimpan ke sana, atau
   - Nonaktifkan unggahan foto produk dan pakai inisial produk sebagai gambar.
4. Setelah deploy pertama, buat pengguna pemilik. Jangan menjalankan seed.

## Yang perlu disiapkan sebelum publik

Checklist ini bukan formalitas; melewatkannya adalah cara paling umum aplikasi kasir
dibobol atau kehilangan data.

- [ ] `SESSION_SECRET` acak 64 karakter, unik per instalasi.
- [ ] Kata sandi basis data kuat dan tidak dipakai ulang di tempat lain.
- [ ] `NODE_ENV=production` dan `APP_URL` memakai HTTPS (agar cookie `Secure` aktif).
- [ ] Tidak menjalankan `npm run db:seed`; akun demo dihapus atau kata sandinya diganti.
- [ ] HTTPS aktif dan pengalihan HTTP → HTTPS.
- [ ] Cadangan harian berjalan dan **sudah pernah diuji pemulihannya** (lihat [backup-restore.md](backup-restore.md)).
- [ ] Foto produk disimpan di penyimpanan persisten atau object storage.
- [ ] Log dipantau; `systemctl status` dan `journalctl -u waroengku -f`.
- [ ] Pemilik warung tahu cara memakai menu **Laporan** dan **Log aktivitas** untuk memeriksa kejanggalan.

## Yang tidak dilakukan proyek ini

- Tidak ada Docker Compose resmi. Alasannya: menambah lapisan yang harus dipelajari pemelihara
  warung tanpa manfaat langsung. Bila dibutuhkan, `Dockerfile` dua baris
  (`FROM node:22-alpine` + `npm ci && npm run build`) sudah cukup sebagai titik awal.
- Tidak ada dukungan serverless. Adapter `@astrojs/node` membutuhkan proses yang hidup terus.
- Tidak ada replikasi basis data. Untuk satu warung, satu MySQL dengan cadangan harian sudah memadai.
