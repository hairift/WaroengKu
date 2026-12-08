# Cadangan dan pemulihan

Data warung tidak bisa dibuat ulang. Nota yang hilang berarti omzet yang tidak terbukti;
stok yang salah berarti keputusan pembelian yang salah. Karena itu cadangan bukan fitur
tambahan — ia bagian dari cara aplikasi ini seharusnya dijalankan.

## Apa yang perlu dicadangkan

| Data | Lokasi | Frekuensi | Cara |
| --- | --- | --- | --- |
| Basis data (penjualan, stok, utang, kas) | MySQL | Harian | `mysqldump` |
| Foto produk | `UPLOAD_DIR` (bawaan `storage/uploads`) | Saat berubah | `rsync` / object storage |
| Konfigurasi | `.env` | Saat berubah | Simpan di pengelola kata sandi, **bukan** di git |
| Kode aplikasi | Repositori GitHub | Setiap rilis | Git + tag versi |

Basis data adalah yang paling penting. Foto produk bisa diunggah ulang; nota tidak bisa.

## Mencadangkan basis data

### Perintah dasar

```bash
mysqldump \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --default-character-set=utf8mb4 \
  -u waroengku -p waroengku \
  | gzip > /var/backups/waroengku-$(date +%F-%H%M).sql.gz
```

Penjelasan pilihan:

- `--single-transaction` — konsisten untuk tabel InnoDB tanpa mengunci warung saat jam sibuk.
- `--quick` — tidak menahan seluruh tabel di memori.
- `--default-character-set=utf8mb4` — mencegah nama produk beraksen rusak.

### Skrip harian

`/usr/local/bin/waroengku-backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

TUJUAN=/var/backups/waroengku
SIMPAN_HARI=14
mkdir -p "$TUJUAN"

BERKAS="$TUJUAN/waroengku-$(date +%F-%H%M).sql.gz"
mysqldump --single-transaction --quick --routines --triggers \
  --default-character-set=utf8mb4 \
  -u waroengku -p"$DB_PASSWORD" waroengku | gzip > "$BERKAS"

# Periksa hasil tidak kosong (dump gagal kadang tetap menghasilkan berkas kecil)
if [ "$(stat -c%s "$BERKAS")" -lt 1024 ]; then
  echo "Cadangan terlalu kecil, kemungkinan gagal: $BERKAS" >&2
  exit 1
fi

# Hapus cadangan lebih tua dari N hari
find "$TUJUAN" -name 'waroengku-*.sql.gz' -mtime +$SIMPAN_HARI -delete

# Salin ke lokasi lain (disk berbeda / object storage)
# rclone copy "$BERKAS" remote:waroengku-backup/
```

Pasang di cron:

```cron
# Setiap hari pukul 02.00 WIB
0 2 * * * DB_PASSWORD='kata-sandi' /usr/local/bin/waroengku-backup.sh >> /var/log/waroengku-backup.log 2>&1
```

> Cadangan yang tersimpan di mesin yang sama bukan cadangan. Bila disk rusak atau server hilang,
> keduanya hilang bersamaan. Salin minimal ke satu lokasi berbeda (object storage, komputer lain,
> atau hard disk eksternal).

### Mencadangkan foto produk

```bash
rsync -av --delete /home/waroengku/app/storage/uploads/ /var/backups/waroengku/uploads/
```

`--delete` dipakai agar foto yang sudah dihapus juga hilang di cadangan; tanpa itu, cadangan
lambat laun membengkak.

## Memulihkan

### Ke basis data baru

```bash
# 1. Buat basis data kosong
mysql -u root -p -e "CREATE DATABASE waroengku_pulih CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 2. Pulihkan
gunzip -c /var/backups/waroengku-2026-12-08-0200.sql.gz | mysql -u waroengku -p waroengku_pulih

# 3. Arahkan aplikasi ke basis data hasil pemulihan
#    ubah DB_NAME di .env, lalu restart layanan
sudo systemctl restart waroengku
```

### Ke basis data yang sedang dipakai

```bash
sudo systemctl stop waroengku
mysql -u waroengku -p waroengku < <(gunzip -c /var/backups/waroengku-2026-12-08-0200.sql.gz)
sudo systemctl start waroengku
```

Hentikan aplikasi lebih dulu. Memulihkan saat aplikasi menulis dapat menghasilkan data setengah jadi.

### Memulihkan foto

```bash
rsync -av /var/backups/waroengku/uploads/ /home/waroengku/app/storage/uploads/
sudo chown -R waroengku:waroengku /home/waroengku/app/storage/uploads
```

## Menguji pemulihan

Cadangan yang belum pernah diuji belum bisa disebut cadangan. Lakukan ini minimal sekali
sebelum warung mulai memakainya, lalu ulangi setiap tiga bulan:

```bash
# 1. Pulihkan ke basis data uji
mysql -u root -p -e "DROP DATABASE IF EXISTS waroengku_uji; CREATE DATABASE waroengku_uji CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gunzip -c cadangan-terbaru.sql.gz | mysql -u waroengku -p waroengku_uji

# 2. Bandingkan angka penting dengan data asli
mysql -u waroengku -p waroengku_uji -e "
  SELECT 'penjualan' AS tabel, COUNT(*) AS jumlah, SUM(total) AS nilai FROM sales
  UNION ALL SELECT 'produk', COUNT(*), NULL FROM products
  UNION ALL SELECT 'mutasi_stok', COUNT(*), NULL FROM stock_movements
  UNION ALL SELECT 'piutang_belum_lunas', COUNT(*), SUM(sisa) FROM receivables WHERE status <> 'lunas';
"
```

Jalankan kueri yang sama pada basis data asli dan bandingkan. Selisih pada `mutasi_stok` atau
`piutang` berarti cadangan tidak lengkap.

Setelah cocok, jalankan aplikasi dengan `DB_NAME=waroengku_uji` di port berbeda dan periksa
beberapa halaman:

```bash
PORT=4322 DB_NAME=waroengku_uji node ./dist/server/entry.mjs
```

Bila dashboard menampilkan angka yang masuk akal dan nota lama bisa dibuka, pemulihan berhasil.

## Titik pemulihan (RPO) dan waktu pemulihan (RTO)

Dengan cadangan harian pukul 02.00:

- **RPO** (data yang mungkin hilang): hingga 24 jam transaksi.
- **RTO** (waktu kembali berjalan): sekitar 15–30 menit untuk basis data berukuran warung.

Bila transaksi harian penting, tambahkan dump siang hari (misalnya pukul 14.00) atau aktifkan
binary log MySQL untuk pemulihan per titik waktu.

## Sebelum melakukan perubahan besar

Selalu buat cadangan manual sebelum:

- Menjalankan migrasi yang mengubah atau menghapus kolom.
- Memperbarui aplikasi ke versi baru.
- Mengimpor katalog produk dalam jumlah besar.
- Menghapus atau menonaktifkan pengguna.

```bash
mysqldump --single-transaction -u waroengku -p waroengku | gzip > sebelum-migrasi-$(date +%F-%H%M).sql.gz
```

## Yang belum tersedia di aplikasi

Tidak ada tombol "unduh cadangan" di antarmuka. Alasannya: mengunduh seluruh basis data lewat
browser berisiko (berkas besar, sesi bisa kedaluwarsa di tengah unduhan, dan siapa pun yang
memegang tautannya bisa mengunduh data warung). Cadangan dilakukan di tingkat server oleh
pemilik atau admin sistem, sesuai prosedur di atas.
