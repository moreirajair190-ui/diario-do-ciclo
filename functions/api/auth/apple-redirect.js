import { verifyAppleIdToken, createSession, upsertUser, appleStoreRefreshToken } from '../../../lib/auth.js';
// Retorno do "Entrar com a Apple" no site (POST de formulário vindo de appleid.apple.com).
const CLEAR = 'lunea_apple=; Path=/api/auth; HttpOnly; Secure; SameSite=None; Max-Age=0';
const back = (origin, hash, cookies = []) => {
  const h = new Headers({ location: `${origin}/#/${hash}`, 'cache-control': 'no-store' });
  for (const c of [CLEAR, ...cookies]) h.append('set-cookie', c);
  return new Response(null, { status: 303, headers: h });
};
const appleName = (raw) => {
  try { const u = JSON.parse(raw || '{}'); return [u.name?.firstName, u.name?.lastName].filter(Boolean).join(' '); } catch { return ''; }
};

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  if (!env.APPLE_CLIENT_ID) return back(origin, 'conta-erro');
  let form;
  try { form = await request.formData(); } catch { return back(origin, 'conta-erro'); }
  if (form.get('error')) return back(origin, 'mais'); // a usuária cancelou
  const saved = (request.headers.get('cookie') || '').match(/(?:^|;\s*)lunea_apple=([a-f0-9]{32})\.([a-f0-9]{32})/);
  if (!saved || form.get('state') !== saved[1]) return back(origin, 'conta-erro');
  let p;
  try { p = await verifyAppleIdToken(form.get('id_token'), [env.APPLE_CLIENT_ID], saved[2]); } catch { return back(origin, 'conta-erro'); }
  const id = `apple:${p.sub}`;
  await upsertUser(env, { id, email: p.email || '', name: appleName(form.get('user')), picture: '' });
  await appleStoreRefreshToken(env, id, env.APPLE_CLIENT_ID, form.get('code'), `${origin}/api/auth/apple-redirect`);
  return back(origin, 'conta-ok', [await createSession(env, id)]);
}
