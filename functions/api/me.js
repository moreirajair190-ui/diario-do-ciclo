import { json, currentUser } from '../../lib/auth.js';
export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ user: null }, 401);
  const d = await env.DB.prepare('SELECT updated_at FROM user_data WHERE user_id = ?').bind(u.id).first();
  return json({ user: { email: u.email, name: u.name, picture: u.picture }, updatedAt: d?.updated_at || null });
}
