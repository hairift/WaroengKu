import { defineMiddleware } from 'astro:middleware';
import { bacaSesi } from './lib/auth/session.js';

/** Rute yang boleh diakses tanpa login. */
const RUTE_PUBLIK = new Set(['/login', '/api/kesehatan', '/robots.txt']);

/** Header keamanan dasar yang dipasang pada semua respons. */
const HEADER_KEAMANAN = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/**
 * Content Security Policy hanya dipasang di production karena server dev Vite
 * membutuhkan inline script dan koneksi websocket untuk hot reload.
 */
const CSP_PRODUCTION = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function responsJson(status, isi) {
  return new Response(JSON.stringify(isi), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const onRequest = defineMiddleware(async (konteks, lanjut) => {
  const { url, cookies, locals, redirect } = konteks;
  const jalur = url.pathname;

  const pengguna = await bacaSesi(cookies);
  locals.pengguna = pengguna;

  const butuhLogin = jalur.startsWith('/app') || jalur.startsWith('/api/');
  if (butuhLogin && !pengguna) {
    if (jalur.startsWith('/api/')) {
      return responsJson(401, {
        sukses: false,
        pesan: 'Sesi Anda sudah berakhir. Silakan masuk kembali.',
        kode: 'belum_masuk',
      });
    }
    const tujuan = encodeURIComponent(jalur + url.search);
    return redirect(`/login?next=${tujuan}`);
  }

  if (jalur === '/login' && pengguna) {
    return redirect('/app');
  }

  if (jalur === '/' && pengguna) {
    return redirect('/app');
  }

  const respons = await lanjut();

  for (const [nama, nilai] of Object.entries(HEADER_KEAMANAN)) {
    respons.headers.set(nama, nilai);
  }
  if (process.env.NODE_ENV === 'production') {
    respons.headers.set('Content-Security-Policy', CSP_PRODUCTION);
    if (url.protocol === 'https:') {
      respons.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  }
  if (jalur.startsWith('/api/') || jalur.startsWith('/app')) {
    respons.headers.set('Cache-Control', 'no-store');
  }

  return respons;
});

export { RUTE_PUBLIK };
