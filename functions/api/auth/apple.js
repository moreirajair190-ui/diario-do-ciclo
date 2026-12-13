import { json, sameOrigin, verifyAppleIdToken, createSession, upsertUser, appleStoreRefreshToken } from '../../../lib/auth.js';
// "Entrar com a Apple" pelo app iOS: o plugin nativo entrega o identityToken, conferido aqui.
const CLEAR = 'lunea_apple=; Path=/api/auth; HttpOnly; Secure; SameSite=None; Max-Age=0';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  if (!env.APPLE_BUNDLE_ID) return json({ error: 'login com a Apple não configurado' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'pedido inválido' }, 400); }
  const saved = (request.headers.get('cookie') || '').match(/(?:^|;\s*)lunea_apple=([a-f0-9]{32})\.([a-f0-9]{32})/);
  if (!saved || body.state !== saved[1]) return json({ error: 'sessão de login expirada, tente de novo' }, 400);
  let p;
  try { p = await verifyAppleIdToken(body.identityToken, [env.APPLE_BUNDLE_ID], saved[2]); } catch (e) { return json({ error: `token inválido (${e.message})` }, 401); }
  const id = `apple:${p.sub}`;
  const name = [body.givenName, body.familyName].filter(Boolean).join(' ').slice(0, 80);
  await upsertUser(env, { id, email: p.email || '', name, picture: '' });
  await appleStoreRefreshToken(env, id, env.APPLE_BUNDLE_ID, body.authorizationCode, null);
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  h.append('set-cookie', CLEAR);
  h.append('set-cookie', await createSession(env, id));
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: h });
}
