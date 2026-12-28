# Fitur dan aturan bisnis

Dokumen ini menjelaskan apa yang dilakukan setiap modul dan, yang lebih penting,
aturan yang dijaganya. Bila perilaku aplikasi berbeda dari yang tertulis di sini,
itu bug.

## Kasir

**Alur.** Cari produk (nama, SKU, atau barcode) → klik kartu untuk menambah → atur jumlah
dan satuan → pilih metode bayar → simpan → nota terbuka.

| Aturan | Perilaku |
| --- | --- |
| Harga | Server membaca harga dari basis data. Harga dari browser diabaikan. |
| Satuan | Klik kartu menambah **1 satuan dasar** (harga yang tampil di kartu). Satuan besar (dus/pack) dipilih di keranjang. |
| Stok | Bila stok tidak cukup, item ditolak dan pesan menyebut sisa stok sebenarnya. |
| Diskon | Tidak boleh melebihi subtotal. |
| Pajak | Mengikuti pengaturan warung (`pajak_aktif`, `pajak_persen`), dihitung dari subtotal setelah diskon. |
| Tunai | Uang diterima harus ≥ total; kembalian dihitung dan disimpan. |
| Transfer / QRIS | Dianggap lunas; dicatat ke akun kas sesuai jenisnya. |
| Tempo | Butuh pelanggan. Bila uang muka kurang dari total, sisanya menjadi piutang. |
| Limit kredit | Bila pelanggan punya limit, total utang setelah transaksi tidak boleh melebihinya. |
| Idempotensi | Satu keranjang punya kunci unik; klik ganda tidak membuat dua nota. |
| Tahan keranjang | Menyimpan keranjang ke server agar bisa dilanjutkan, misalnya saat pelanggan lupa membawa uang. |

**Nota.** Ukuran kertas mengikuti pengaturan (58 mm, 80 mm, A4). Tombol cetak membuka dialog
cetak browser; pilih "Simpan sebagai PDF" untuk mengarsipkan. Nota dapat dibuka ulang kapan saja
dari **Riwayat penjualan**; isinya tidak berubah walau harga produk berubah kemudian.

**Pembatalan.** Membatalkan nota mengembalikan stok (dicatat sebagai mutasi `retur`) dan
mengeluarkan kas sebesar yang pernah diterima. Pembatalan tidak dapat diulang.

## Produk

- **Satuan dasar wajib.** Tanpa satuan, stok dan nota menjadi ambigu, jadi formulir menolak
  produk tanpa satuan.
- **Satuan tambahan.** Satu produk bisa dijual per pcs dan per dus. Faktor konversi menentukan
  berapa satuan dasar dalam satu satuan tambahan. Harga per satuan tambahan diatur sendiri.
- **Riwayat harga.** Setiap perubahan harga beli atau harga jual dicatat, sehingga pemilik tahu
  kapan harga naik.
- **SKU otomatis.** Bila dikosongkan, SKU dibuat dari nama produk dan dijamin unik.
- **Impor CSV.** Kolom: `nama, sku, barcode, kategori, satuan, harga_beli, harga_jual, stok,
  stok_minimal`. Baris dengan satuan yang tidak dikenal ditolak dengan alasan yang jelas,
  bukan disimpan setengah jadi.
- **Ekspor CSV.** Menghasilkan seluruh katalog untuk diolah di spreadsheet.
- **Nonaktifkan, bukan hapus.** Produk yang tidak dijual lagi dinonaktifkan agar hilang dari
  kasir tetapi tetap muncul di nota lama.
- **Foto produk.** Produk yang belum punya foto menampilkan **inisial nama** di kartu kasir dan
  daftar produk, misalnya "Indomie Goreng" menjadi "IG". Tidak ada gambar templat otomatis:
  kartu tidak pernah meminjam foto produk lain.
- **Foto contoh produk demo.** Data awal menyertakan 18 foto contoh asli di
  `public/gambar/produk/` (WebP 480 × 480 px) yang terpasang sebagai `fotoPath` produk demo,
  sehingga layar kasir langsung terlihat hidup saat pertama dicoba. Sumber tiap foto dicatat
  di [kredit-foto.md](kredit-foto.md); foto ini hanya contoh dan bisa diganti kapan saja.
- **Satu pintu ubah foto.** Tombol kamera di kartu kasir memanggil `POST /api/kasir/foto`,
  yang lewat `ubahFotoProduk` hanya menyentuh kolom `foto_path` dan mencatat aktivitas
  `produk.foto`. Harga, stok, dan data lain tidak berubah. Foto unggahan disimpan di
  `storage/uploads/` dan tidak menimpa berkas contoh di `public/gambar/produk/`.
- **Produk baru tinggal tambah foto.** Form Produk punya kolom unggah foto; tanpa foto, produk
  baru otomatis memakai inisial nama sampai pemilik atau kasir mengunggah fotonya.

## Stok

| Jenis mutasi | Kapan terjadi |
| --- | --- |
| `awal` | Saat produk dibuat dengan stok awal |
| `penjualan` | Setiap nota tersimpan (mengurangi) |
| `pembelian` | Setiap pembelian diterima (menambah) |
| `penyesuaian` | Koreksi manual dengan alasan wajib |
| `opname` | Hasil hitung fisik massal |
| `retur` | Pembatalan nota atau retur barang |

- **Alasan wajib.** Penyesuaian tanpa alasan minimal 3 karakter ditolak. Alasannya masuk ke
  catatan mutasi agar bisa ditelusuri.
- **Stok opname.** Isi jumlah hasil hitung fisik untuk banyak produk sekaligus; yang tidak diisi
  atau tidak berubah dilewati, sehingga tidak menimbulkan mutasi palsu.
- **Stok minus.** Secara bawaan ditolak. Bila pemilik mengizinkan lewat pengaturan, penjualan
  tetap bisa dilakukan dan stok menjadi negatif; berguna untuk barang yang sudah diambil
  pelanggan tetapi belum dicatat pembeliannya.
- **Valuasi.** Nilai stok = jumlah stok × harga beli terakhir, dikelompokkan per kategori.
- **Pemeriksa konsistensi.** Membandingkan `products.stok` dengan jumlah mutasi. Selisih berarti
  ada data yang diubah di luar aplikasi atau ada bug.

## Pembelian dan supplier

- Pembelian tunai mencatat kas keluar sebesar total dan menambah stok.
- Pembelian kredit mencatat kas keluar hanya sebesar uang muka; sisanya menjadi utang di `payables`.
- **Harga beli rata-rata bergerak**: setelah pembelian, `harga_beli` menjadi
  `(nilai stok lama + nilai pembelian) / (stok lama + qty baru)`. Ini menjaga laba kotor tetap wajar
  saat harga kulakan berubah.
- Pembayaran utang tidak boleh melebihi sisa dan tidak boleh dilakukan pada utang yang sudah lunas.
- Supplier dinonaktifkan (bukan dihapus) agar riwayat pembelian tetap utuh.

## Pelanggan dan piutang

- Limit kredit `0` berarti pelanggan tidak boleh berutang.
- Umur piutang dihitung dari tanggal nota; piutang lewat jatuh tempo ditandai.
- Pembayaran bon dicatat sebagai penerimaan piutang, **bukan** penjualan baru, sehingga omzet
  tidak bertambah dua kali.
- Pembayaran tidak boleh melebihi sisa tagihan.
- Pembayaran sebagian mengubah status menjadi `sebagian`; pelunasan mengubahnya menjadi `lunas`.

## Utang supplier

Sama seperti piutang tetapi arah sebaliknya: pembayaran mengurangi sisa utang dan mencatat kas
keluar. Halaman **Utang supplier** menampilkan tab "belum lunas" dan "semua".

## Keuangan

| Aksi | Dampak |
| --- | --- |
| Pengeluaran | Kas keluar + baris di daftar pengeluaran berkategori |
| Kas masuk (modal) | Kas masuk dengan sumber `modal` |
| Prive | Kas keluar untuk keperluan pemilik; **tidak** dihitung sebagai biaya usaha |
| Transfer antar akun | Dua baris kas (keluar dari akun asal, masuk ke akun tujuan); bukan pengeluaran |
| Buka sesi kas | Mencatat modal awal kasir dan waktu mulai |
| Tutup sesi kas | Mencatat kas fisik hasil hitung dan selisih terhadap perhitungan sistem |

**Prinsip anti-penghitungan ganda.** Laba kotor = omzet − harga pokok penjualan. Laba bersih =
laba kotor − pengeluaran operasional. Prive dan transfer **tidak** mengurangi laba karena bukan
biaya usaha, hanya perpindahan uang.

## Laporan

Sembilan tab, semuanya dapat difilter per periode (hari ini, 7 hari, 30 hari, bulan ini,
bulan lalu, tahun ini, atau rentang khusus):

1. **Penjualan**: daftar nota beserta status pembayaran.
2. **Produk**: produk terlaris berdasarkan qty dan omzet.
3. **Laba rugi**: omzet, retur, harga pokok, laba kotor, pengeluaran per kategori, laba bersih.
4. **Kas**: mutasi per akun dan saldo akhir.
5. **Piutang**: tagihan belum lunas beserta umur.
6. **Utang**: utang supplier belum lunas.
7. **Pembelian**: riwayat pembelian dan status bayar.
8. **Stok**: nilai persediaan per kategori dan daftar stok menipis.
9. **Kasir**: jumlah transaksi dan omzet per pengguna.

Ekspor CSV tersedia untuk penjualan, item terjual, produk, dan laba rugi. Berkas memakai
pemisah koma dan encoding UTF-8.

## Pengguna dan izin

| Peran | Bisa melakukan |
| --- | --- |
| **Pemilik** | Semua, termasuk mengelola pengguna dan pengaturan warung |
| **Admin** | Seluruh operasional (produk, stok, pembelian, keuangan, laporan), kecuali mengelola pengguna dan pengaturan warung |
| **Kasir** | Kasir, melihat produk dan stok, menambah pelanggan, mengganti foto produk, melihat riwayat penjualan dan piutang |

Izin diperiksa di server pada setiap halaman dan setiap aksi. Menyembunyikan menu hanya
kenyamanan tampilan.

## Log aktivitas

Mencatat siapa melakukan apa dan kapan: transaksi, pembatalan, perubahan produk, penyesuaian stok,
pembayaran, perubahan pengguna, dan perubahan pengaturan. Dapat disaring berdasarkan pengguna dan
jenis tindakan.

## Pengaturan warung

Profil warung (nama, alamat, telepon, logo), pajak, ukuran kertas nota, stok minimal bawaan,
kebijakan stok minus, dan daftar akun kas.

## Yang belum ada

Lihat [roadmap.md](roadmap.md). Secara ringkas: multi-cabang, cetak langsung ke printer thermal
tanpa dialog browser, integrasi pembayaran QRIS otomatis, dan aplikasi mobile native.
