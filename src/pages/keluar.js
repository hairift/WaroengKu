import { hapusSesi } from '../lib/auth/session.js';

/** Menghapus sesi lalu kembali ke halaman masuk. */
export async function POST({ cookies, redirect }) {
  await hapusSesi(cookies);
  return redirect('/login');
}

/** Permintaan GET tidak mengubah apa pun. */
export async function GET({ redirect }) {
  return redirect('/login');
}
