import { cariProdukKasir } from '../../../services/product.service.js';
import { responsSukses } from '../../../lib/http.js';
import { keResponsError } from '../../../lib/errors.js';
import { pastikanIzin } from '../../../lib/auth/guard.js';
import { IZIN } from '../../../lib/permissions.js';

/**
 * GET /api/kasir/produk?cari=&kategori=
 * Pencarian produk untuk halaman kasir.
 */
export async function GET({ url, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);
    const cari = (url.searchParams.get('cari') ?? '').slice(0, 80);
    const kategori = url.searchParams.get('kategori');
    const produk = await cariProdukKasir({
      cari,
      categoryId: kategori && kategori !== 'semua' ? Number(kategori) : null,
    });
    return responsSukses({ produk });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
