import { json, currentUser, sameOrigin } from '../../lib/auth.js';
const MAX = 1_500_000; // bytes; abaixo do limite de 2 MB por linha do D1
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  const row = await env.DB.prepare('SELECT data, updated_at FROM user_data WHERE user_id = ?').bind(u.id).first();
  let data = null;
  try { data = row ? JSON.parse(row.data) : null; } catch { return json({ error: 'dados ilegíveis' }, 500); }
  return json({ data, updatedAt: row?.updated_at || null });
}

// Formato aceito: { settings, entries, deleted? } (modelo v2). Só confere a forma; o app saneia os valores ao ler.
function validData(d) {
  if (!isObj(d) || !isObj(d.entries) || !isObj(d.settings)) return false;
  for (const [k, e] of Object.entries(d.entries)) {
    if (!DATE.test(k) || !isObj(e) || (e.note != null && typeof e.note !== 'string')) return false;
  }
  if (d.deleted != null) {
    if (!isObj(d.deleted)) return false;
    for (const part of ['entries', 'treatments']) if (d.deleted[part] != null && !isObj(d.deleted[part])) return false;
  }
  return true;
}

export async function onRequestPut({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'não autenticado' }, 401);
  if (Number(request.headers.get('content-length') || 0) > MAX) return json({ error: 'dados grandes demais' }, 413);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX) return json({ error: 'dados grandes demais' }, 413);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(buf)); } catch { return json({ error: 'JSON inválido' }, 400); }
  const d = body?.data;
  if (!validData(d)) return json({ error: 'formato inválido' }, 400);
  // grava só as chaves conhecidas do modelo
  const text = JSON.stringify({ settings: d.settings, entries: d.entries, deleted: { entries: d.deleted?.entries || {}, treatments: d.deleted?.treatments || {}, ...(Number(d.deleted?.from) > 0 ? { from: Number(d.deleted.from) } : {}) } });
  // Concorrência otimista: o app manda o updatedAt da última versão que leu (baseUpdatedAt).
  // Uma única instrução: cria a linha se não existir (qualquer base) ou atualiza só se ninguém gravou depois da base.
  const base = Number.isSafeInteger(body.baseUpdatedAt) && body.baseUpdatedAt > 0 ? body.baseUpdatedAt : 0;
  let now = Date.now();
  if (now === base) now += 1;
  try {
    const res = await env.DB.prepare(`INSERT INTO user_data (user_id, data, updated_at) VALUES (?1, ?2, ?3)
      ON CONFLICT(user_id) DO UPDATE SET data = ?2, updated_at = ?3 WHERE user_data.updated_at = ?4`).bind(u.id, text, now, base).run();
    if (!res?.meta?.changes) {
      const cur = await env.DB.prepare('SELECT updated_at FROM user_data WHERE user_id = ?').bind(u.id).first();
      return json({ error: 'conflito', updatedAt: cur?.updated_at || null }, 409);
    }
  } catch (e) {
    const big = /too ?big|too large|SQLITE_TOOBIG/i.test(String(e?.message || e));
    return big ? json({ error: 'dados grandes demais' }, 413) : json({ error: 'não foi possível salvar agora' }, 500);
  }
  return json({ ok: true, updatedAt: now });
}
