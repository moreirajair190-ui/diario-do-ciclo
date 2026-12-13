import { json, currentUser, clearCookie, sameOrigin } from '../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  const u = await currentUser(request, env);
  if (u) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(u.tokenHash).run();
  return json({ ok: true }, 200, { 'set-cookie': clearCookie });
}
