# Arsitektur

Dokumen ini menjelaskan bagaimana WaroengKu disusun dan mengapa keputusannya diambil
seperti itu. Tujuannya agar kontributor baru tidak perlu menebak.

## Gambaran besar

```
Browser
   │  HTML (dirender server) + sedikit JavaScript untuk kasir & grafik
   ▼
Astro SSR  ──────────────────────────────────────────────
   │  src/middleware.js   → baca sesi, pasang header keamanan, blokir rute privat
   │  src/pages/**.astro  → halaman: ambil data, render HTML
   │  src/pages/api/**    → endpoint JSON untuk kasir (checkout, cari produk, tahan)
   ▼
src/services/*.js  ──────────────────────────────────────
   │  validasi (Zod) → aturan bisnis → transaksi basis data → catat audit
   ▼
src/db/client.js → MySQL 8
```

Aturan yang tidak boleh dilanggar: **halaman tidak menulis ke basis data secara langsung.**
Halaman memanggil fungsi di `src/services/`. Di sanalah validasi, transaksi, penguncian baris,
dan pencatatan audit terjadi. Konsekuensinya, aturan bisnis tetap berlaku baik aksi datang dari
formulir HTML maupun dari endpoint JSON kasir.

## Lapisan

### 1. Rute (`src/pages`)

- Halaman `.astro` menangani dua hal: `GET` (ambil data lewat service, render) dan `POST`
  dari formulir HTML biasa (baca `formData`, panggil service, redirect dengan pesan).
- Endpoint `.js` di `src/pages/api/` dipakai untuk interaksi tanpa muat ulang halaman:
  pencarian produk kasir, checkout, dan tahan keranjang. Semuanya mengembalikan JSON
  dengan bentuk `{ sukses: true, data }` atau `{ sukses: false, pesan, kode }`.

Contoh alur `POST` pada halaman biasa (disederhanakan dari `src/pages/app/piutang.astro`):

```js
if (Astro.request.method === 'POST') {
  const data = formKeObjek(await Astro.request.formData());
  try {
    const hasil = await bayarPiutang(Number(data.id), { jumlah: data.jumlah, ... });
    return Astro.redirect(`/app/piutang?ok=${encodeURIComponent('Pembayaran dicatat.')}`);
  } catch (error) {
    galat = pesanAman(error);   // pesan ramah pengguna, bukan stack trace
  }
}
```

### 2. Service (`src/services`)

Satu berkas per domain: `sale`, `purchase`, `product`, `inventory`, `customer`,
`supplier`, `finance`, `report`, `dashboard`, `settings`, `user`, `activity`.

Pola umum sebuah operasi tulis:

```js
export async function buatSesuatu(input, pengguna, ip) {
  const data = periksaSkema(skemaSesuatu, input);   // 1. validasi → ValidationError
  return db.transaction(async (tx) => {              // 2. atomik
    const [baris] = await tx.select()...for('update'); // 3. kunci baris yang disentuh
    // 4. tulis perubahan, hitung ulang nilai di server
    await catatMutasi(tx, { ... });                  // 5. jejak stok
    await catatAktivitas(tx, { ... });               // 6. jejak audit
    return hasil;
  });
}
```

Bila salah satu langkah gagal, seluruh transaksi dibatalkan. Tidak ada penjualan tanpa
mutasi stok, dan tidak ada mutasi stok tanpa penjualan.

### 3. Basis data (`src/db`)

- `schema.js` — definisi tabel Drizzle, satu sumber kebenaran struktur data.
- `client.js` — connection pool MySQL. Setiap koneksi dipaksa `SET time_zone = '+00:00'`
  agar waktu yang dikirim JavaScript (UTC) tidak bergeser terhadap zona waktu server.
- `migrate.js` — penerap migrasi buatan `drizzle-kit generate`.
- `seed.js` — data demo. **Tidak** dijalankan otomatis di produksi.
- `reset.js` — mengosongkan tabel dengan urutan yang menghormati foreign key.

## Keputusan desain dan alasannya

**Uang sebagai bilangan bulat sen.**
`DECIMAL`/`FLOAT` untuk rupiah mudah menghasilkan selisih pembulatan saat dijumlahkan ribuan kali.
Semua nominal dikonversi ke sen (1 rupiah = 100 sen) di `src/lib/money.js` dan disimpan sebagai
`BIGINT`. Kuantitas memakai pola sama dengan satuan mili (1 pcs = 1000) agar 0,5 kg tetap presisi.

**Total dihitung ulang di server.**
Kasir mengirim `productId`, `productUnitId`, dan `qty` — bukan harga. Server membaca harga dari
basis data, menghitung subtotal, diskon, pajak, dan total. Manipulasi dari browser tidak dapat
mengubah nilai yang tersimpan.

**Buku mutasi stok, bukan sekadar kolom `stok`.**
Kolom `products.stok` adalah nilai cepat untuk ditampilkan. Kebenaran sesungguhnya ada di
`stock_movements`: setiap perubahan menyimpan jumlah sebelum, jumlah sesudah, jenis, referensi,
dan siapa pelakunya. Fungsi `periksaKonsistensiStok()` membandingkan keduanya; selisih berarti ada
bug atau data yang diubah di luar aplikasi.

**Harga beli rata-rata bergerak.**
Pembelian baru memperbarui `products.hargaBeli` sebagai rata-rata tertimbang stok lama dan
pembelian baru. Ini memberi perkiraan harga pokok yang wajar tanpa memaksa pencatatan per lapisan
(FIFO) yang terlalu rumit untuk pemilik warung.

**Sesi disimpan sebagai hash.**
Tabel `sessions` tidak menyimpan token asli, melainkan hash SHA-256-nya. Bila basis data bocor,
token yang ada di sana tidak bisa dipakai untuk membajak sesi.

**Izin diperiksa di server.**
`punyaIzin(peran, izin)` dipanggil pada setiap halaman (`jaga`) dan setiap aksi tulis
(`pastikanIzin`). Menyembunyikan menu di antarmuka hanya kenyamanan; keamanannya ada di server.

**Idempotensi pada checkout.**
Kasir mengirim `idempotencyKey` unik per keranjang. Bila tombol tertekan dua kali atau koneksi
terputus lalu diulang, transaksi kedua dikenali dan tidak menggandakan penjualan.

**Nomor dokumen dari tanggal lokal.**
Nomor nota (`INV-YYYYMMDD-NNNN`) dan pembelian (`PO-YYYYMMDD-NNNN`) memakai tanggal Asia/Jakarta
agar cocok dengan hari yang dirasakan pemilik warung, bukan UTC.

## Alur satu transaksi penjualan

```
Kasir menekan "Bayar"
  │
  ├─ POST /api/kasir/checkout  { items, diskon, metode, pelangganId, idempotencyKey }
  │
  ├─ middleware: sesi valid? punya izin KASIR_GUNAKAN?
  ├─ service buatPenjualan:
  │    1. validasi skema (Zod)
  │    2. cek idempotencyKey — sudah pernah diproses? kembalikan hasil lama
  │    3. mulai transaksi
  │    4. kunci baris produk (SELECT ... FOR UPDATE)
  │    5. hitung harga, diskon, pajak, total dari data server
  │    6. periksa stok; tolak bila kurang (kecuali izinkan stok minus)
  │    7. simpan sales → sale_items → sale_payments
  │    8. kurangi stok + catat stock_movements
  │    9. bila dibayar sebagian: buat receivables (status belum_bayar)
  │   10. catat cash_movements untuk uang yang benar-benar diterima
  │   11. catat activity_logs
  │   12. commit
  │
  └─ respons { id, nomor } → browser diarahkan ke /nota/{id}
```

Bila langkah mana pun gagal (stok kurang, pembayaran tidak mencukupi, pelanggan melewati limit
kredit), transaksi di-rollback dan pengguna menerima pesan yang menjelaskan penyebabnya.

## Antarmuka

- **Astro** untuk halaman: HTML dirender di server, JavaScript minimal.
- **Svelte 5** untuk bagian yang benar-benar interaktif: katalog kasir, keranjang, formulir
  pembelian, dan grafik. Komponen Svelte dipasang dengan direktif `client:load` atau
  `client:visible` — tanpa direktif, komponen tidak akan hidup di browser.
- **Tailwind CSS 4** dengan token di `src/styles/global.css`. Warna, radius, dan bayangan
  diambil dari token, bukan nilai lepas.

> Catatan kompatibilitas: pada Svelte 5 yang dipakai proyek ini, direktif `class:list`
> tidak dikompilasi dengan benar (menghasilkan atribut `list`). Gunakan `class={[...]}`
> untuk kelas dinamis di berkas `.svelte`. Di berkas `.astro`, `class:list` adalah sintaks
> Astro dan aman dipakai.

## Pengujian

| Lapisan | Alat | Cakupan |
| --- | --- | --- |
| Unit | Vitest | Uang, tanggal, izin, hash kata sandi, validasi |
| Integrasi | Vitest + MySQL | Penjualan, pembelian, inventori, keuangan (transaksi sungguhan) |
| End-to-end | Playwright | Login, produk, kasir, pembelian, keuangan, piutang, laporan |

Uji integrasi memakai basis data terpisah (`waroengku_test`) dan mengosongkan tabelnya di antara
berkas uji, sehingga tidak menyentuh data pengembangan.

## Batasan yang diketahui

Lihat [roadmap.md](roadmap.md) untuk daftar lengkap fitur yang belum ada beserta alasannya.
