/**
 * Skrip bantu (tidak dipakai di produksi): membuat foto templat produk.
 *
 * Templat ini gambar orisinal bergaya foto produk, bukan foto kemasan merek
 * pihak ketiga. Dipakai sebagai gambar bawaan kartu produk di kasir selama
 * produk belum punya foto sendiri, dan bisa diganti pemilik atau kasir kapan
 * saja lewat form produk atau tombol ganti foto di kasir.
 *
 * Jalankan: node scripts/render-foto-templat.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const AKAR = process.cwd();
const KELUAR = path.join(AKAR, 'public/gambar/templat');

const LATAR = '#FFF8ED';
const NAVY = '#172B4D';
const TIPIS = '#fffdf8';

/** Garis bergerigi untuk tepi kemasan (mie instan, bungkus snack). */
function gerigi(x, y, lebar, amp, jumlah) {
  const seg = lebar / jumlah;
  let d = `M${x} ${y}`;
  for (let i = 0; i < jumlah; i++) d += `l${seg / 2} ${-amp} l${seg / 2} ${amp}`;
  return d;
}

/* ----------------------------- siluet objek ---------------------------- */
/* Semua digambar pada kanvas 320x320 dengan titik tengah x=160. */

const bentuk = {
  /** Kemasan mie instan / bungkus snack: kantong dengan tepi bergerigi. */
  kantong: (utama, aksen) => [
    `<path d="${gerigi(78, 84, 164, 9, 8)} L242 246 Q242 258 230 258 L90 258 Q78 258 78 246 Z" fill="${utama}"/>`,
    `<rect x="78" y="140" width="164" height="46" fill="${aksen}"/>`,
    `<path d="${gerigi(78, 84, 164, 9, 8)}" fill="none" stroke="${NAVY}" stroke-opacity=".18" stroke-width="2"/>`,
    `<rect x="104" y="196" width="112" height="10" rx="5" fill="#ffffff" opacity=".55"/>`,
    `<rect x="104" y="216" width="72" height="10" rx="5" fill="#ffffff" opacity=".4"/>`,
  ],

  /** Botol minuman / kecap: mulut sempit, badan memanjang. */
  botol: (utama, aksen) => [
    `<rect x="141" y="58" width="38" height="30" rx="7" fill="${NAVY}"/>`,
    `<path d="M145 88h30l20 34h-70Z" fill="${utama}"/>`,
    `<rect x="118" y="112" width="84" height="146" rx="20" fill="${utama}"/>`,
    `<rect x="118" y="158" width="84" height="54" fill="${aksen}"/>`,
    `<rect x="132" y="172" width="56" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
    `<rect x="132" y="188" width="34" height="8" rx="4" fill="#ffffff" opacity=".45"/>`,
  ],

  /** Karton minuman UHT dengan sedotan. */
  karton: (utama, aksen) => [
    `<path d="M104 96 160 64l56 32Z" fill="${utama}" opacity=".85"/>`,
    `<rect x="104" y="96" width="112" height="160" rx="8" fill="${utama}"/>`,
    `<rect x="104" y="164" width="112" height="48" fill="${aksen}"/>`,
    `<rect x="124" y="178" width="72" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
    `<rect x="124" y="192" width="44" height="8" rx="4" fill="#ffffff" opacity=".45"/>`,
    `<path d="M198 74 238 46" fill="none" stroke="${aksen}" stroke-width="10" stroke-linecap="round"/>`,
  ],

  /** Sachet kecil: kopi, shampo. */
  sachet: (utama, aksen) => [
    `<rect x="96" y="94" width="128" height="146" rx="8" fill="${utama}"/>`,
    `<rect x="96" y="142" width="128" height="42" fill="${aksen}"/>`,
    `<path d="M96 94 112 110 96 110Z" fill="${LATAR}"/>`,
    `<path d="M224 94 208 110 224 110Z" fill="${LATAR}"/>`,
    `<ellipse cx="136" cy="216" rx="17" ry="23" fill="${aksen}" opacity=".55"/>`,
    `<ellipse cx="176" cy="216" rx="17" ry="23" fill="${aksen}" opacity=".55"/>`,
    `<path d="M144 208q8 14 0 22M164 208q8 14 0 22" fill="none" stroke="${NAVY}" stroke-opacity=".3" stroke-width="3"/>`,
  ],

  /** Karung beras / gula: leher diikat. */
  karung: (utama, aksen) => [
    `<path d="M112 112q48 20 96 0 14 34 14 76v70q0 12-12 12H110q-12 0-12-12v-70q0-42 14-76Z" fill="${utama}"/>`,
    `<rect x="134" y="88" width="52" height="24" rx="10" fill="${aksen}"/>`,
    `<rect x="120" y="162" width="80" height="46" rx="6" fill="${aksen}"/>`,
    `<rect x="134" y="176" width="52" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
    `<rect x="134" y="190" width="30" height="8" rx="4" fill="#ffffff" opacity=".45"/>`,
  ],

  /** Baki telur berisi enam butir. */
  telur: (utama, aksen) => [
    `<ellipse cx="124" cy="196" rx="25" ry="30" fill="${utama}"/>`,
    `<ellipse cx="160" cy="196" rx="25" ry="30" fill="${utama}"/>`,
    `<ellipse cx="196" cy="196" rx="25" ry="30" fill="${utama}"/>`,
    `<ellipse cx="142" cy="226" rx="25" ry="30" fill="${utama}"/>`,
    `<ellipse cx="178" cy="226" rx="25" ry="30" fill="${utama}"/>`,
    `<path d="M88 218h144l-12 34H100Z" fill="${aksen}"/>`,
  ],

  /** Botol minyak goreng berpegangan. */
  minyak: (utama, aksen) => [
    `<rect x="146" y="80" width="28" height="38" rx="7" fill="${NAVY}"/>`,
    `<path d="M202 168q20 6 20 26t-20 26" fill="none" stroke="${utama}" stroke-width="11" stroke-linecap="round"/>`,
    `<rect x="112" y="116" width="96" height="142" rx="22" fill="${utama}"/>`,
    `<rect x="112" y="166" width="96" height="46" fill="${aksen}"/>`,
    `<rect x="128" y="180" width="64" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
    `<rect x="128" y="194" width="38" height="8" rx="4" fill="#ffffff" opacity=".45"/>`,
  ],

  /** Sabun batang. */
  sabun: (utama, aksen) => [
    `<rect x="84" y="146" width="152" height="92" rx="34" fill="${utama}"/>`,
    `<rect x="84" y="174" width="152" height="40" fill="${aksen}" opacity=".9"/>`,
    `<ellipse cx="128" cy="166" rx="26" ry="8" fill="#ffffff" opacity=".45"/>`,
    `<circle cx="228" cy="112" r="15" fill="none" stroke="${aksen}" stroke-width="4" opacity=".6"/>`,
    `<circle cx="196" cy="88" r="10" fill="none" stroke="${aksen}" stroke-width="4" opacity=".45"/>`,
  ],

  /** Tabung gas LPG 3 kg. */
  tabung: (utama, aksen) => [
    `<ellipse cx="160" cy="92" rx="28" ry="11" fill="none" stroke="${NAVY}" stroke-width="7"/>`,
    `<rect x="148" y="94" width="24" height="26" rx="6" fill="${NAVY}"/>`,
    `<path d="M118 132a42 24 0 0 1 84 0v96q0 26-42 26t-42-26Z" fill="${utama}"/>`,
    `<rect x="118" y="176" width="84" height="40" fill="${aksen}"/>`,
    `<rect x="132" y="188" width="56" height="8" rx="4" fill="#ffffff" opacity=".65"/>`,
  ],

  /** Galon air isi ulang. */
  galon: (utama, aksen) => [
    `<ellipse cx="160" cy="82" rx="19" ry="9" fill="${NAVY}"/>`,
    `<rect x="149" y="86" width="22" height="24" rx="5" fill="${utama}" opacity=".9"/>`,
    `<rect x="124" y="108" width="72" height="152" rx="30" fill="${utama}"/>`,
    `<rect x="124" y="166" width="72" height="44" rx="6" fill="${aksen}"/>`,
    `<rect x="136" y="178" width="48" height="8" rx="4" fill="#ffffff" opacity=".65"/>`,
  ],

  /** Kotak tisu. */
  tissue: (utama, aksen) => [
    `<path d="M134 152q8-46 26-30 16-22 30 30Z" fill="${TIPIS}"/>`,
    `<path d="M134 152q8-46 26-30 16-22 30 30" fill="none" stroke="${NAVY}" stroke-opacity=".18" stroke-width="2"/>`,
    `<rect x="92" y="152" width="136" height="88" rx="12" fill="${utama}"/>`,
    `<rect x="92" y="192" width="136" height="34" fill="${aksen}"/>`,
    `<ellipse cx="160" cy="152" rx="68" ry="15" fill="${TIPIS}"/>`,
    `<rect x="120" y="204" width="80" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
  ],

  /** Kemasan tidak dikenal. */
  produk: (utama, aksen) => [
    `<rect x="96" y="96" width="128" height="152" rx="10" fill="${utama}"/>`,
    `<rect x="96" y="150" width="128" height="44" fill="${aksen}"/>`,
    `<rect x="120" y="164" width="80" height="8" rx="4" fill="#ffffff" opacity=".6"/>`,
    `<rect x="120" y="178" width="48" height="8" rx="4" fill="#ffffff" opacity=".45"/>`,
  ],
};

/** Daftar templat: berkas, bentuk, warna utama, warna aksen. */
const DAFTAR = [
  ['indomie-goreng', 'kantong', '#F5A44F', '#D9761A'],
  ['indomie-kuah', 'kantong', '#F28C28', '#B25C13'],
  ['beng-beng', 'kantong', '#7A4A2B', '#F2C230'],
  ['chitato', 'kantong', '#2F6B4F', '#F2C230'],
  ['taro', 'kantong', '#3758A5', '#7FB069'],
  ['aqua', 'botol', '#8FCBE8', '#1D3557'],
  ['teh-botol', 'botol', '#C98F3C', '#5A3312'],
  ['kopi-sachet', 'sachet', '#6B3E24', '#D9A05B'],
  ['ultra-milk', 'karton', '#88A9D6', '#1D3557'],
  ['beras', 'karung', '#D9CBAE', '#8A6A3A'],
  ['telur', 'telur', '#EBC8A0', '#C2936A'],
  ['gula', 'karung', '#EDE6D8', '#2F6B4F'],
  ['minyak-goreng', 'minyak', '#E8C55A', '#B25C13'],
  ['sabun', 'sabun', '#DCE4EF', '#2A6BB5'],
  ['shampo', 'sachet', '#6FA3D8', '#1D3557'],
  ['lpg', 'tabung', '#C6CED8', '#2A6BB5'],
  ['galon', 'galon', '#9FD0E6', '#1D3557'],
  ['tissue', 'tissue', '#E7DCC8', '#B25C13'],
  ['produk', 'produk', '#D8DEE8', '#4A6B9A'],
];

await mkdir(KELUAR, { recursive: true });

for (const [nama, jenis, utama, aksen] of DAFTAR) {
  const isi = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" role="img" aria-label="Foto produk">',
    `<rect width="320" height="320" rx="28" fill="${LATAR}"/>`,
    '<ellipse cx="160" cy="262" rx="92" ry="13" fill="#172B4D" opacity=".08"/>',
    ...bentuk[jenis](utama, aksen),
    '</svg>',
    '',
  ].join('\n');
  await writeFile(path.join(KELUAR, `${nama}.svg`), isi, 'utf8');
  console.log('  âœ“', path.posix.join('public/gambar/templat', `${nama}.svg`));
}

console.log('Selesai.');
