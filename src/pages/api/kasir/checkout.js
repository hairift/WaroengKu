import { buatPenjualan } from '../../../services/sale.service.js';
import { bacaJson, ipKlien, responsSukses } from '../../../lib/http.js';
import { keResponsError } from '../../../lib/errors.js';
import { pastikanIzin } from '../../../lib/auth/guard.js';
import { IZIN } from '../../../lib/permissions.js';

/**
 * POST /api/kasir/checkout
 *
 * Seluruh perhitungan total, harga, stok, dan piutang dilakukan ulang di server.
 * Body: { items, diskonTransaksi, pembayaran, customerId, catatan, idempotencyKey }
 */
export async function POST({ request, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);
    const data = await bacaJson(request);
    const hasil = await buatPenjualan(data, locals.pengguna, { ip: ipKlien(request) });
    return responsSukses(hasil, { status: 201 });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
