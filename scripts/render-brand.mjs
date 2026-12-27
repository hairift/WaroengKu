/**
 * Skrip bantu (tidak dipakai di produksi): menurunkan seluruh aset merek WaroengKu
 * dari satu berkas sumber, public/logo/waroengku-emblem.png (emblem pasar: kanopi,
 * keranjang, nota centang, dan tulisan WaroengKu).
 *
 * Menghasilkan ikon PWA (192/512, termasuk versi maskable), apple-touch-icon,
 * favicon, gambar OG, dan lockup untuk README. Jalankan ulang setiap kali emblem
 * berubah supaya semua turunannya seragam:
 *
 *   node scripts/render-brand.mjs
 */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const AKAR = process.cwd();
const SUMBER = path.join(AKAR, 'public/logo/waroengku-emblem.png');
const KREM = '#FFF8ED';
const NAVY = '#172B4D';
const ORANYE = '#F28C28';

if (!existsSync(SUMBER)) {
  console.error(`[brand] Emblem tidak ditemukan: ${SUMBER}`);
  process.exit(1);
}

const EMBLEM = (await readFile(SUMBER)).toString('base64');
const DATA_URI = `data:image/png;base64,${EMBLEM}`;

/** Mencari Chromium yang benar-benar terpasang di mesin ini. */
async function cariExecutable() {
  const kandidat = [process.env.CHROMIUM_PATH, process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH];
  if (process.platform === 'win32') {
    const akar = path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
    if (existsSync(akar)) {
      const { readdir } = await import('node:fs/promises');
      const folder = (await readdir(akar)).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse();
      for (const f of folder) {
        const exe = path.join(akar, f, 'chrome-win64', 'chrome.exe');
        if (existsSync(exe)) kandidat.push(exe);
      }
    }
  }
  return kandidat.find((p) => p && existsSync(p)) ?? undefined;
}

const executablePath = await cariExecutable();
const browser = await chromium.launch(executablePath ? { executablePath } : {});

/** Halaman HTML dengan ukuran tetap, dipakai semua potret. */
function halaman(isi, lebar, tinggi, latar = 'transparent') {
  return `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:${lebar}px;height:${tinggi}px;background:${latar};}
    img{display:block;width:100%;height:100%;object-fit:contain;}
    .wrap{display:flex;align-items:center;justify-content:center;width:100%;height:100%;}
  </style></head><body><div class="wrap">${isi}</div></body></html>`;
}

async function potret(html, lebar, tinggi, keluar, latar = 'transparent') {
  const p = await browser.newPage({ viewport: { width: lebar, height: tinggi }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.waitForTimeout(140);
  await p.screenshot({ path: keluar, omitBackground: latar === 'transparent' });
  await p.close();
  console.log('  âœ“', path.relative(AKAR, keluar));
}

await mkdir(path.join(AKAR, 'public/icons'), { recursive: true });

/* Favicon: emblem di atas kotak krem membulat, terbaca di tab terang maupun gelap. */
{
  const html = halaman(
    `<div style="width:64px;height:64px;background:${KREM};border-radius:15px;display:flex;align-items:center;justify-content:center">
       <img src="${DATA_URI}" style="width:52px;height:52px">
     </div>`,
    64,
    64,
    KREM,
  );
  await potret(html, 64, 64, path.join(AKAR, 'public/favicon.png'), KREM);
}

/* Ikon PWA 192 & 512 (purpose any): emblem dengan napas di atas latar krem. */
for (const ukuran of [192, 512]) {
  const skala = ukuran * 0.86;
  const html = halaman(
    `<div style="width:${ukuran}px;height:${ukuran}px;background:${KREM};display:flex;align-items:center;justify-content:center;border-radius:${ukuran * 0.22}px">
       <img src="${DATA_URI}" style="width:${skala}px;height:${skala}px">
     </div>`,
    ukuran,
    ukuran,
    KREM,
  );
  await potret(html, ukuran, ukuran, path.join(AKAR, `public/icons/icon-${ukuran}.png`), KREM);
}

/* Ikon maskable: latar penuh oranye, emblem di dalam zona aman 80%. */
for (const ukuran of [192, 512]) {
  const skala = ukuran * 0.62;
  const html = halaman(
    `<div style="width:${ukuran}px;height:${ukuran}px;background:${ORANYE};display:flex;align-items:center;justify-content:center">
       <img src="${DATA_URI}" style="width:${skala}px;height:${skala}px">
     </div>`,
    ukuran,
    ukuran,
    ORANYE,
  );
  await potret(html, ukuran, ukuran, path.join(AKAR, `public/icons/icon-maskable-${ukuran}.png`), ORANYE);
}

/* Apple touch icon 180x180 tanpa transparansi (iOS menolak alpha). */
{
  const ukuran = 180;
  const html = halaman(
    `<div style="width:${ukuran}px;height:${ukuran}px;background:${KREM};display:flex;align-items:center;justify-content:center">
       <img src="${DATA_URI}" style="width:${ukuran * 0.86}px;height:${ukuran * 0.86}px">
     </div>`,
    ukuran,
    ukuran,
    KREM,
  );
  await potret(html, ukuran, ukuran, path.join(AKAR, 'public/icons/apple-touch-icon.png'), KREM);
}

/* Kartu OG 1200x630 untuk pratinjau tautan. */
{
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:1200px;height:630px;background:${KREM};
      font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;color:#172033;}
    .kanvas{position:relative;width:1200px;height:630px;overflow:hidden;
      background:radial-gradient(120% 120% at 12% 8%, #FFFDF8 0%, ${KREM} 45%, #FCEBD5 100%);}
    .isi{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:52px;padding:0 72px 56px;}
    .emblem{width:340px;height:340px;flex:none;}
    .emblem img{width:100%;height:100%;object-fit:contain}
    .tagline{margin-top:0;display:flex;align-items:center;gap:16px;
      font-size:42px;font-weight:800;letter-spacing:-.8px;color:${NAVY};line-height:1.15}
    .tagline i{display:block;width:46px;height:3px;border-radius:2px;background:${ORANYE};opacity:.85}
    .poin{margin-top:32px;display:flex;gap:14px;flex-wrap:wrap}
    .poin span{font-size:20px;font-weight:600;color:${NAVY};background:#FFFFFF;
      border:1.5px solid #E4E7EC;border-radius:999px;padding:10px 20px;}
    .kaki{position:absolute;left:0;right:0;bottom:44px;text-align:center;
      font-size:19px;font-weight:600;color:${NAVY};opacity:.55;}
  </style></head><body>
  <div class="kanvas"><div class="isi">
    <div class="emblem"><img src="${DATA_URI}" alt=""></div>
    <div>
      <div class="tagline">Kelola Warung,<br>Lebih Mudah!</div>
      <div class="poin"><span>Kasir &amp; Stok</span><span>Utang-Piutang</span><span>Laporan</span></div>
    </div>
  </div><div class="kaki">github.com/hairift/WaroengKu</div></div></body></html>`;
  await potret(html, 1200, 630, path.join(AKAR, 'public/og-waroengku.png'), KREM);
}

/* Lockup transparan untuk README: emblem + tagline. Nama sudah ada di dalam emblem. */
{
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:700px;height:280px;background:transparent;
      font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;}
    .isi{display:flex;align-items:center;gap:20px;height:280px;padding:0 12px;box-sizing:border-box}
    .emblem{width:264px;height:264px;flex:none}
    .emblem img{width:100%;height:100%;object-fit:contain}
    .tagline{display:flex;flex-direction:column;gap:12px;color:${NAVY}}
    .tagline b{display:block;font-size:38px;font-weight:800;letter-spacing:-.9px;line-height:1.05}
    .tagline span{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:600;opacity:.8}
    .tagline i{display:block;width:28px;height:2.5px;border-radius:2px;background:${ORANYE}}
  </style></head><body>
  <div class="isi">
    <div class="emblem"><img src="${DATA_URI}" alt=""></div>
    <div class="tagline">
      <b>Kelola Warung,</b>
      <b>Lebih Mudah!</b>
      <span><i></i>Kasir &middot; Stok &middot; Utang</span>
    </div>
  </div></body></html>`;
  await potret(html, 700, 280, path.join(AKAR, 'public/logo/waroengku-lockup.png'), 'transparent');
}

/* Lembar uji ketajaman ikon di ukuran kecil. */
{
  const ukuran = [24, 28, 32, 40, 48, 64, 96];
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;background:#FFFFFF;font-family:"Segoe UI",Arial,sans-serif}
    .baris{display:flex;align-items:flex-end;gap:26px;padding:26px 30px}
    .sel{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px;color:#697586}
  </style></head><body>
  <div class="baris">
    ${ukuran
      .map(
        (u) =>
          `<div class="sel"><div style="width:${u}px;height:${u}px"><img src="${DATA_URI}" style="width:100%;height:100%;object-fit:contain"></div><span>${u}px</span></div>`,
      )
      .join('')}
  </div></body></html>`;
  await mkdir(path.join(AKAR, '.tmp'), { recursive: true });
  await potret(html, 760, 170, path.join(AKAR, '.tmp/uji-ukuran.png'), '#FFFFFF');
}

await browser.close();
console.log('Selesai.');
