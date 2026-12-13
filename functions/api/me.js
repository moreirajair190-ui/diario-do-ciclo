import { json, currentUser, sha256 } from '../../lib/auth.js';
export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ user: null }, 401);
  const d = await env.DB.prepare('SELECT updated_at FROM user_data WHERE user_id = ?').bind(u.id).first();
  // uid: identificador opaco e estável da conta (o app usa para saber se a conta mudou), sem expor o id interno
  const uid = (await sha256(u.id)).slice(0, 16);
  return json({ user: { uid, email: u.email, name: u.name, picture: u.picture }, updatedAt: d?.updated_at || null });
}
