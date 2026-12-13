import { json, currentUser, sameOrigin } from '../../lib/auth.js';
const MAX = 3 * 1024 * 1024;

export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  const row = await env.DB.prepare('SELECT data, updated_at FROM user_data WHERE user_id = ?').bind(u.id).first();
  return json({ data: row ? JSON.parse(row.data) : null, updatedAt: row?.updated_at || null });
}

export async function onRequestPut({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  const text = await request.text();
  if (text.length > MAX) return json({ error: 'dados grandes demais' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'JSON inválido' }, 400); }
  const data = body?.data;
  if (!data || typeof data !== 'object' || typeof data.entries !== 'object' || typeof data.settings !== 'object') return json({ error: 'formato inválido' }, 400);
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO user_data (user_id, data, updated_at) VALUES (?1, ?2, ?3)
    ON CONFLICT(user_id) DO UPDATE SET data = ?2, updated_at = ?3`).bind(u.id, JSON.stringify(data), now).run();
  return json({ ok: true, updatedAt: now });
}
