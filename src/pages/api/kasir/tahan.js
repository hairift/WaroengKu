import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../../db/client.js';
import { heldCarts } from '../../../db/schema.js';
import { bacaJson, responsSukses } from '../../../lib/http.js';
import { keResponsError, AppError, periksaSkema } from '../../../lib/errors.js';
import { pastikanIzin } from '../../../lib/auth/guard.js';
import { IZIN } from '../../../lib/permissions.js';

const skemaTahan = z.object({
  label: z.string().trim().min(1, 'Beri nama keranjang').max(120),
  customerId: z.coerce.number().int().positive().nullable().optional(),
  payload: z.object({
    items: z.array(z.unknown()),
    diskonTransaksi: z.string().optional().default('0'),
    catatan: z.string().max(255).optional().default(''),
  }),
});

/**
 * GET /api/kasir/tahan
 * Daftar keranjang yang ditahan oleh pengguna yang sedang login.
 */
export async function GET({ locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);
    const baris = await getDb()
      .select()
      .from(heldCarts)
      .where(eq(heldCarts.userId, locals.pengguna.id))
      .orderBy(desc(heldCarts.dibuatPada))
      .limit(20);
    return responsSukses({ daftar: baris });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }
}

/**
 * POST /api/kasir/tahan
 * Menyimpan keranjang agar bisa dilanjutkan nanti (misalnya pelanggan lupa membawa uang).
 */
export async function POST({ request, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);
    const data = periksaSkema(skemaTahan, await bacaJson(request));
    const [hasil] = await getDb()
      .insert(heldCarts)
      .values({
        userId: locals.pengguna.id,
        label: data.label,
        customerId: data.customerId ?? null,
        payload: data.payload,
      });
    return responsSukses({ id: hasil.insertId }, { status: 201 });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }
}

/**
 * DELETE /api/kasir/tahan?id=
 * Menghapus keranjang yang ditahan (setelah diambil atau dibatalkan).
 */
export async function DELETE({ request, locals }) {
  try {
    pastikanIzin(locals.pengguna, IZIN.KASIR_GUNAKAN);
    const id = Number(new URL(request.url).searchParams.get('id'));
    if (!Number.isInteger(id) || id <= 0) throw new AppError('ID keranjang tidak valid.');

    await getDb()
      .delete(heldCarts)
      .where(and(eq(heldCarts.id, id), eq(heldCarts.userId, locals.pengguna.id)));
    return responsSukses({ dihapus: true });
  } catch (error) {
    const { status, body } = keResponsError(error);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }
}
