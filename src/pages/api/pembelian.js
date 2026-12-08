import { buatPembelian } from '../../services/purchase.service.js';
import { bacaJson, ipKlien, responsSukses } from '../../lib/http.js';
import { keResponsError } from '../../lib/errors.js';
import { pastikanIzin } from '../../lib/auth/guard.js';
import { IZIN } from '../../lib/permissions.js';

/**
 * POST /api/pembelian
 *
 * Mencatat pembelian barang dari supplier. Total, harga rata-rata, dan stok
 * dihitung ulang di server; data dari browser tidak dipercaya.
 *
 * Body: { supplierId, items[], diskon, biayaTambahan, metodePembayaran, dibayar, jatuhTempo, catatan }
 */
export async function POST({ request, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.PEMBELIAN_KELOLA);
    const data = await bacaJson(request);
    const hasil = await buatPembelian(data, locals.pengguna, { ip: ipKlien(request) });
    return responsSukses(hasil, { status: 201 });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
