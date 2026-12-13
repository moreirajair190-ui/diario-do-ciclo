import { json, currentUser, clearCookie, sameOrigin, appleRevoke } from '../../lib/auth.js';
// Exclusão da conta e de todos os dados na nuvem (exigência da LGPD e das lojas).
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  if (u.id.startsWith('apple:')) await appleRevoke(env, u.id); // exigência da App Store
  await env.DB.batch([
    env.DB.prepare('DELETE FROM apple_tokens WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM user_data WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id),
  ]);
  return json({ ok: true }, 200, { 'set-cookie': clearCookie });
}
