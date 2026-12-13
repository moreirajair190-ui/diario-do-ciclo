import { verifyGoogleIdToken, createSession, upsertUser } from '../../../lib/auth.js';
// Login por redirecionamento: o Google envia um POST (formulário) com o token para esta rota.
// Proteção CSRF do Google: o cookie g_csrf_token precisa ser igual ao campo g_csrf_token do formulário.
const back = (hash, cookie) => new Response(null, { status: 303, headers: { location: `/#/${hash}`, ...(cookie ? { 'set-cookie': cookie } : {}) } });

export async function onRequestPost({ request, env }) {
  if (!env.GOOGLE_CLIENT_ID) return back('conta-erro');
  let form;
  try { form = await request.formData(); } catch { return back('conta-erro'); }
  const csrfCookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)g_csrf_token=([^;]+)/)?.[1];
  const csrfBody = form.get('g_csrf_token');
  if (!csrfCookie || !csrfBody || csrfCookie !== csrfBody) return back('conta-erro');
  let p;
  try { p = await verifyGoogleIdToken(form.get('credential'), env.GOOGLE_CLIENT_ID); } catch { return back('conta-erro'); }
  await upsertUser(env, { id: p.sub, email: p.email, name: p.name, picture: p.picture });
  return back('conta-ok', await createSession(env, p.sub));
}
