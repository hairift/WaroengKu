# Panduan kontribusi

Terima kasih sudah tertarik membantu WaroengKu. Proyek ini dipakai oleh orang yang
menggantungkan penghidupan pada warungnya, jadi kerapian lebih penting daripada kecepatan.

## Sebelum mulai

- Baca [docs/architecture.md](docs/architecture.md) agar tahu di lapisan mana perubahan sebaiknya diletakkan.
- Untuk perubahan besar (skema basis data, alur transaksi, izin pengguna), buka *issue* lebih dulu
  supaya kita sepakat soal pendekatannya.
- Untuk perbaikan kecil (salah ketik, pesan galat kurang jelas, tata letak), langsung kirim *pull request*.

## Menyiapkan lingkungan

```bash
npm install
cp .env.example .env      # isi kredensial MySQL lokal
npm run db:migrate
npm run db:seed
npm run dev
```

## Standar kode

**Bahasa.** Nama variabel, nama fungsi, komentar, pesan galat, dan dokumentasi memakai bahasa
Indonesia. Nama bawaan pustaka (misalnya `useState`, `onclick`, `insert`) tetap apa adanya.

```js
// Benar
const totalSen = hitungTotalSen(keranjang);
function pastikanStokCukup(produk, jumlah) { ... }

// Hindari
const totalCents = calculateTotal(keranjang);
```

**Uang dan jumlah.**

- Nominal uang **selalu** bilangan bulat dalam sen. Jangan pernah menyimpan `12.5` untuk rupiah.
- Kuantitas disimpan dalam mili (1 pcs = 1000) agar 0,5 kg tetap presisi.
- Gunakan pembantu di `src/lib/money.js` (`keSen`, `dariSen`, `keMili`, `dariMili`, `kaliUang`).

**JavaScript.** ES Module, tanpa TypeScript. Gunakan `const` secara default, `let` bila perlu,
jangan `var`. Fungsi yang kompleks atau dipakai lintas modul diberi JSDoc singkat.

**Basis data.**

- Setiap perubahan skema lewat `npm run db:generate`; berkas SQL di `drizzle/` ikut di-commit.
- Jangan mengubah migrasi yang sudah ada — buat migrasi baru.
- Penulisan yang menyentuh lebih dari satu tabel harus berada dalam `db.transaction()`.

**Antarmuka.**

- Pakai token warna di `src/styles/global.css` (`navy-900`, `brand-500`, `cream`, `ink`, `muted`),
  bukan nilai heksadesimal lepas.
- Angka uang memakai kelas `angka` (tabular numerals) agar kolom tidak bergoyang.
- Setiap keadaan kosong, memuat, dan galat harus punya tampilan yang jelas.
- Label formulir selalu terhubung ke inputnya (`for`/`id`), dan tombol ikon wajib punya `aria-label`.

**Halaman Astro.** Gunakan ekspresi gaya JSX (`{kondisi && (<Komponen />)}`), bukan `{#if}`.
Di dalam berkas `.svelte`, gunakan sintaks Svelte biasa. Untuk kelas dinamis di Svelte,
pakai `class={[...]}` — jangan `class:list` (tidak dikompilasi benar pada versi Svelte yang dipakai).

## Sebelum mengirim pull request

```bash
npm run lint
npm test
npm run test:e2e     # perlu MySQL yang sudah dimigrasi + data seed
npm run build
```

Semua harus hijau. Bila menambah perilaku baru, tambahkan ujinya:

| Jenis perubahan | Uji yang diharapkan |
| --- | --- |
| Logika uang, diskon, pajak, konversi satuan | `tests/unit/` |
| Alur transaksi, stok, utang, kas | `tests/integration/` |
| Alur pengguna di browser | `tests/e2e/` |

## Gaya commit

Gunakan pesan yang menjelaskan *mengapa*, bukan hanya *apa*:

```
fix: cegah pembayaran bon melebihi sisa tagihan

Sebelumnya jumlah yang melebihi sisa tetap diterima dan membuat
saldo piutang menjadi negatif. Sekarang dibatasi dan pengguna
mendapat pesan yang menjelaskan sisa tagihan sebenarnya.
```

Awalan yang dipakai: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `perf:`.

## Melaporkan bug

Sertakan:

1. Langkah yang dilakukan sampai masalah muncul.
2. Yang diharapkan dan yang terjadi.
3. Versi Node, MySQL, dan sistem operasi.
4. Potongan log atau tangkapan layar bila ada — **jangan** sertakan kata sandi atau data pelanggan asli.

Masalah keamanan jangan dilaporkan lewat issue publik; ikuti [SECURITY.md](SECURITY.md).

## Kode etik

Dengan berkontribusi, Anda menyetujui [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
