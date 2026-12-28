# Kredit foto contoh produk

Data demo (`npm run db:seed`) menyertakan 18 produk warung yang sudah punya foto
contoh di `public/gambar/produk/`. Foto ini hanya **contoh/templat** agar layar
kasir tidak kosong saat pertama kali dicoba. Produk yang dibuat pengguna sendiri
tidak memakai foto ini; bila belum diunggah, kartu produk menampilkan inisial
nama produk.

Semua foto diunduh dari halaman produk publik di internet, dipotong persegi
480 × 480 px, dan dikompresi ke WebP. Merek dagang dan hak cipta foto tetap milik
pemiliknya masing-masing. Bila Anda pemilik hak atas salah satu foto dan ingin
fotonya dihapus, buka *issue* di repositori ini.

Untuk pemakaian sungguhan, ganti foto contoh dengan foto barang Anda sendiri
lewat tombol **ganti foto** di kartu produk kasir atau lewat form produk.

| Berkas | Produk demo | Sumber |
| --- | --- | --- |
| `indomie-goreng.webp` | Indomie Goreng | [Lazada Indonesia](https://www.lazada.co.id/products/indomie-goreng-ecer-1-bungkus-indomie-i7994418388.html) |
| `indomie-kuah.webp` | Indomie Kuah Ayam Bawang | [Shopee Indonesia](https://shopee.co.id/Indomie-Kuah-Rasa-Ayam-Bawang-i.18262731.26976736662) |
| `beng-beng.webp` | Beng-Beng | [Tasty Snack Indonesia](https://tastysnack.id/products/beng-beng-wafer-chocolate-box-17x25gr-8-carton) |
| `chitato.webp` | Chitato Sapi Panggang 68g | [eBelanja.id](https://ebelanja.id/produk/chitato-sapi-panggang-68g) |
| `taro-net.webp` | Taro Net Seaweed | [Tokopoint](https://www.tokopoint.com/products/taro-seaweed-65g) |
| `aqua-600ml.webp` | Aqua 600ml | [Shopee Indonesia](https://shopee.co.id/AQUA-600-ML-1-DUS-ISI-24-BOTOL-i.736096608.18125621544) |
| `teh-botol-sosro.webp` | Teh Botol Sosro 350ml | [Shopee Indonesia](https://shopee.co.id/Teh-Botol-Sosro-350ml-Minuman-Teh-Original-i.37915719.42913106273) |
| `kopi-kapal-api.webp` | Kopi Kapal Api Sachet | [Shopee Indonesia](https://shopee.co.id/KOPI-kapal-api-sachet-6gr-i.350256315.29118940117) |
| `ultra-milk.webp` | Susu Ultra Milk 250ml | [Shopee Indonesia](https://shopee.co.id/Susu-Ultra-Milk-UHT-Rasa-Full-Cream-Kotak-250ml.-Per-Dus-isi-24-pcs.-i.1573246778.41759455504) |
| `beras-premium.webp` | Beras Premium 5kg | [Shopee Indonesia](https://shopee.co.id/BERAS-PREMIUM-5KG-MERK-FORTUNE-SANIA-i.324530282.15233419592) |
| `telur-ayam.webp` | Telur Ayam | [Shopee Indonesia](https://shopee.co.id/Telur-Ayam-1-kg-Negeri-Segar-Grosir-telor-fresh-KG-(kurang-lebih-15-17-butir)-Free-Bubble-Wrap-i.29160174.7862722166) |
| `gula-pasir.webp` | Gula Pasir | [Shopee Indonesia](https://shopee.co.id/Gula-Pasir-PSM-1-Kg-i.393831146.27465991959) |
| `minyak-goreng.webp` | Minyak Goreng 1L | [Shopee Indonesia](https://shopee.co.id/Minyak-Goreng-Hemart-1-Liter-(botol)-i.122813664.24680082679) |
| `lifebuoy.webp` | Sabun Lifebuoy Batang | [Shopee Indonesia](https://shopee.co.id/Lifebuoy-Sabun-Batang-75g-i.11836985.11563579352) |
| `sunsilk.webp` | Shampo Sachet Sunsilk | [Shopee Indonesia](https://shopee.co.id/SUNSILK-SHAMPO-SACHET-(1-HANGER-ISI-24-PCS)-i.22758358.23675504405) |
| `lpg-3kg.webp` | Gas LPG 3kg (isi ulang) | [Lazada Indonesia](https://www.lazada.co.id/products/tabung-gas-3kg-tabung-kosong-lpg-3kg-i7923408837.html) |
| `galon.webp` | Air Galon Isi Ulang | [Shopee Indonesia](https://shopee.co.id/Galon-Air-Isi-Ulang-Kapasitas-19-Liter-Baru-Galon-Air-Minum-i.1072020790.40261694185) |
| `paseo.webp` | Tissue Paseo 250 Sheet | [Shopee Indonesia](https://shopee.co.id/TISSUE-PASEO-KERING-ISI-250-SHEET-2PLY-i.182886827.17976929887) |

## Aturan penggantian

- Unggah foto sendiri lewat tombol kamera di kartu produk kasir, atau lewat
  form produk di menu **Produk**.
- Foto unggahan disimpan di `storage/uploads/` dan tidak pernah menimpa berkas
  contoh di `public/gambar/produk/`.
- Menghapus atau mengganti foto contoh cukup dilakukan dengan mengganti path
  `fotoPath` produk; berkas contoh tidak ikut terhapus otomatis.
