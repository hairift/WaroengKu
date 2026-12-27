import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '../../../db/client.js';
import { products } from '../../../db/schema.js';
import { simpanFotoProduk } from '../../../lib/upload.js';
import { ipKlien, responsSukses } from '../../../lib/http.js';
import { AppError, NotFoundError, keResponsError } from '../../../lib/errors.js';
import { pastikanIzin } from '../../../lib/auth/guard.js';
import { IZIN } from '../../../lib/permissions.js';
import { ubahFotoProduk } from '../../../services/product.service.js';

/**
 * POST /api/kasir/foto
 *
 * Mengganti foto satu produk dari layar kasir. Body: multipart/form-data
 * dengan field `productId` dan `foto`.
 *
 * Hanya menyentuh kolom foto; harga, stok, dan data lain tidak berubah.
 * Siapa pun yang boleh memakai kasir boleh memakainya (pemilik, admin, kasir).
 */
export async function POST({ request, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);

    const form = await request.formData();
    const productId = Number(form.get('productId'));
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError('Produk tidak dikenali.');
    }

    // Periksa produk ada lebih dulu supaya kegagalan tidak meninggalkan
    // berkas gambar yatim di folder unggahan.
    const [ada] = await getDb()
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), isNull(products.dihapusPada)))
      .limit(1);
    if (!ada) throw new NotFoundError('Produk tidak ditemukan.');

    const fotoPath = await simpanFotoProduk(form.get('foto'));
    await ubahFotoProduk(productId, fotoPath, locals.pengguna, ipKlien(request));

    return responsSukses({ id: productId, fotoPath });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
