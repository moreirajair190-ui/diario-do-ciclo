import { json, currentUser, clearCookie, sameOrigin, appleRevoke } from '../../lib/auth.js';
// Exclusão da conta e de todos os dados na nuvem (exigência da LGPD e das lojas).
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  // Exigência da App Store. Se a revogação falhar, os dados são apagados do mesmo jeito (LGPD) e o app
  // recebe appleRevoked: false para orientar a remoção manual em Ajustes > ID Apple > Iniciar sessão com a Apple.
  const appleRevoked = u.id.startsWith('apple:') ? await appleRevoke(env, u.id) : null;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM apple_tokens WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM user_data WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id),
  ]);
  return json({ ok: true, appleRevoked }, 200, { 'set-cookie': clearCookie });
}
