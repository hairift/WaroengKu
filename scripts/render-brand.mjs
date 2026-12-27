/**
 * Skrip bantu (tidak dipakai di produksi): merender aset merek WaroengKu
 * menjadi PNG nyata memakai Chromium, supaya ikon PWA, apple-touch-icon, dan
 * gambar OG benar-benar ada filenya (bukan placeholder).
 *
 * Jalankan: node scripts/render-brand.mjs
 */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const AKAR = process.cwd();
const IKON = await readFile(path.join(AKAR, 'public/logo/waroengku-icon.svg'), 'utf8');

/** Membungkus SVG dalam HTML dengan ukuran tetap. */
function halaman(isi, lebar, tinggi, latar = 'transparent') {
  return `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:${lebar}px;height:${tinggi}px;background:${latar};}
    svg{display:block;width:100%;height:100%;}
    .wrap{display:flex;align-items:center;justify-content:center;width:100%;height:100%;}
  </style></head><body><div class="wrap">${isi}</div></body></html>`;
}

/** Mengambil PNG dari sebuah halaman HTML. */
async function potret(browser, html, lebar, tinggi, keluar, latar = 'transparent') {
  const halamanBaru = await browser.newPage({ viewport: { width: lebar, height: tinggi }, deviceScaleFactor: 1 });
  await halamanBaru.setContent(html, { waitUntil: 'load' });
  await halamanBaru.waitForTimeout(120);
  await halamanBaru.screenshot({ path: keluar, omitBackground: latar === 'transparent' });
  await halamanBaru.close();
  console.log('  âœ“', path.relative(AKAR, keluar));
}

/**
 * Mencari Chromium yang benar-benar terpasang. Versi build di mesin pengembang bisa
 * berbeda dari yang diminta pustaka Playwright, jadi dicoba dari yang termuda.
 */
async function cariExecutable() {
  const kandidat = [process.env.CHROMIUM_PATH, process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH];
  if (process.platform === 'win32') {
    const akar = path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
    if (existsSync(akar)) {
      const { readdir } = await import('node:fs/promises');
      const folder = (await readdir(akar))
        .filter((n) => /^chromium-\d+$/.test(n))
        .sort()
        .reverse();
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
await mkdir(path.join(AKAR, 'public/icons'), { recursive: true });

/* Favicon: ikon yang sama di atas kotak krem membulat, agar tetap terbaca
   di tab browser bertema gelap maupun terang. */
{
  const isi = IKON.replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>[\s\S]*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '');
  const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="WaroengKu">
  <title>WaroengKu</title>
  <rect width="64" height="64" rx="15" fill="#FFF8ED" />
  <g transform="translate(4.5 4.5) scale(0.86)">
${isi.trim()}
  </g>
</svg>
`;
  await writeFile(path.join(AKAR, 'public/favicon.svg'), favicon, 'utf8');
  console.log('  âœ“ public\\favicon.svg');
}

/* Ikon aplikasi: ikon di atas latar krem dengan sudut membulat (maskable). */
for (const ukuran of [192, 512]) {
  const skala = ukuran * 0.72;
  const html = halaman(
    `<div style="width:${ukuran}px;height:${ukuran}px;background:#FFF8ED;display:flex;align-items:center;justify-content:center;border-radius:${ukuran * 0.22}px">
       <div style="width:${skala}px;height:${skala}px">${IKON}</div>
     </div>`,
    ukuran,
    ukuran,
    '#FFF8ED',
  );
  await potret(browser, html, ukuran, ukuran, path.join(AKAR, `public/icons/icon-${ukuran}.png`), '#FFF8ED');
}

/* Apple touch icon 180x180 tanpa transparansi (iOS menolak alpha). */
{
  const ukuran = 180;
  const html = halaman(
    `<div style="width:${ukuran}px;height:${ukuran}px;background:#FFF8ED;display:flex;align-items:center;justify-content:center">
       <div style="width:${ukuran * 0.74}px;height:${ukuran * 0.74}px">${IKON}</div>
     </div>`,
    ukuran,
    ukuran,
    '#FFF8ED',
  );
  await potret(browser, html, ukuran, ukuran, path.join(AKAR, 'public/icons/apple-touch-icon.png'), '#FFF8ED');
}

/* Kartu OG 1200x630 untuk pratinjau tautan. */
{
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:1200px;height:630px;background:#FFF8ED;
      font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;color:#172033;}
    .kanvas{position:relative;width:1200px;height:630px;overflow:hidden;
      background:radial-gradient(120% 120% at 12% 8%, #FFFDF8 0%, #FFF8ED 45%, #FCEBD5 100%);}
    .isi{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:56px;padding:0 96px 60px;}
    .ikon{width:250px;height:250px;flex:none;}
    .merek{font-size:94px;font-weight:800;letter-spacing:-2px;line-height:1;}
    .merek .navy{color:#172B4D}
    .merek .oranye{color:#F28C28}
    .tagline{margin-top:20px;display:flex;align-items:center;gap:16px;
      font-size:29px;font-weight:600;color:#172B4D;opacity:.85}
    .tagline i{display:block;width:46px;height:3px;border-radius:2px;background:#F28C28;opacity:.85}
    .poin{margin-top:32px;display:flex;gap:14px;flex-wrap:wrap}
    .poin span{font-size:20px;font-weight:600;color:#172B4D;background:#FFFFFF;
      border:1.5px solid #E4E7EC;border-radius:999px;padding:10px 20px;}
    .kaki{position:absolute;left:0;right:0;bottom:52px;text-align:center;font-size:20px;font-weight:600;color:#172B4D;opacity:.55}
  </style></head><body>
  <div class="kanvas"><div class="isi">
    <div class="ikon">${IKON}</div>
    <div>
      <div class="merek"><span class="navy">Waroeng</span><span class="oranye">Ku</span></div>
      <div class="tagline"><i></i>Kelola Warung, Lebih Mudah!<i></i></div>
      <div class="poin"><span>Kasir &amp; Stok</span><span>Utang-Piutang</span><span>Laporan</span></div>
    </div>
  </div><div class="kaki">github.com/hairift/WaroengKu</div></div></body></html>`;
  await potret(browser, html, 1200, 630, path.join(AKAR, 'public/og-waroengku.png'), '#FFF8ED');
}

/* Logo lockup transparan untuk README. */
{
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;padding:0;width:760px;height:230px;background:transparent;
      font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;}
    .isi{display:flex;align-items:center;gap:26px;padding:15px 18px;}
    .ikon{width:190px;height:190px;flex:none;}
    .merek{font-size:78px;font-weight:800;letter-spacing:-1.6px;line-height:1;color:#172B4D;}
    .merek .oranye{color:#F28C28}
    .tagline{margin-top:14px;display:flex;align-items:center;gap:12px;
      font-size:24px;font-weight:600;color:#172B4D;opacity:.8}
    .tagline i{display:block;width:30px;height:2.5px;border-radius:2px;background:#F28C28;opacity:.9}
  </style></head><body>
  <div class="isi">
    <div class="ikon">${IKON}</div>
    <div>
      <div class="merek">Waroeng<span class="oranye">Ku</span></div>
      <div class="tagline"><i></i>Kelola Warung, Lebih Mudah!<i></i></div>
    </div>
  </div></body></html>`;
  await potret(browser, html, 760, 230, path.join(AKAR, 'public/logo/waroengku-lockup.png'), 'transparent');
}

/* Lembar uji ketajaman ikon di ukuran kecil. */
{
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <style>
    html,body{margin:0;background:#FFFFFF;font-family:"Segoe UI",Arial,sans-serif;}
    .baris{display:flex;align-items:flex-end;gap:26px;padding:26px 30px;}
    .sel{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px;color:#697586}
  </style></head><body>
  <div class="baris">
    ${[24, 28, 32, 40, 48, 64, 96]
      .map(
        (u) =>
          `<div class="sel"><div style="width:${u}px;height:${u}px">${IKON}</div><span>${u}px</span></div>`,
      )
      .join('')}
  </div></body></html>`;
  await mkdir(path.join(AKAR, '.tmp'), { recursive: true });
  await potret(browser, html, 640, 150, path.join(AKAR, '.tmp/uji-ukuran.png'), '#FFFFFF');
}

await browser.close();
console.log('Selesai.');
