import { json, verifyGoogleIdToken, createSession, sameOrigin, upsertUser } from '../../../lib/auth.js';
// Login Google com token enviado pelo próprio app (usado pelo app iOS com o plugin nativo do Google).
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'origem inválida' }, 403);
  if (!env.GOOGLE_CLIENT_ID) return json({ error: 'login não configurado' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'pedido inválido' }, 400); }
  let p;
  try { p = await verifyGoogleIdToken(body.credential, env.GOOGLE_CLIENT_ID, [env.GOOGLE_IOS_CLIENT_ID]); } catch (e) { return json({ error: `token inválido (${e.message})` }, 401); }
  await upsertUser(env, { id: p.sub, email: p.email, name: p.name, picture: p.picture });
  const cookie = await createSession(env, p.sub);
  return json({ user: { email: p.email, name: p.name || '', givenName: p.given_name || '', picture: p.picture || '' } }, 200, { 'set-cookie': cookie });
}
