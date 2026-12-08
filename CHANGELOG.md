# Riwayat perubahan

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan
penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Belum dirilis]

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
- Uji: 55 uji unit, 47 uji integrasi (MySQL sungguhan), dan 20 uji end-to-end Playwright.
- CI GitHub Actions: lint, uji unit/integrasi dengan layanan MySQL, build produksi,
  dan uji end-to-end.

### Catatan teknis

- Nominal uang disimpan sebagai bilangan bulat sen; kuantitas dalam mili.
- Seluruh penulisan transaksi memakai `db.transaction()` dengan penguncian baris
  (`SELECT ... FOR UPDATE`) pada produk yang stoknya berubah.
- Migrasi SQL di `drizzle/` dapat dijalankan ulang dari basis data kosong.
- Data demo (`npm run db:seed`) terpisah dari data produksi dan tidak dijalankan otomatis.

[Belum dirilis]: https://github.com/hairift/WaroengKu/commits/main
