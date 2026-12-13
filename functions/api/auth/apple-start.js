import { json, randomHex } from '../../../lib/auth.js';
// Início do "Entrar com a Apple".
// Site: redireciona para a Apple; a resposta volta por POST em /api/auth/apple-redirect.
// App iOS (?native=1): só devolve o nonce/state que o plugin nativo vai usar.
// O cookie precisa de SameSite=None porque a Apple devolve a usuária com um POST vindo de appleid.apple.com.
const cookieFor = (state, nonce) => `lunea_apple=${state}.${nonce}; Path=/api/auth; HttpOnly; Secure; SameSite=None; Max-Age=600`;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const native = url.searchParams.get('native') === '1';
  const clientId = native ? env.APPLE_BUNDLE_ID : env.APPLE_CLIENT_ID;
  if (!clientId) return native ? json({ error: 'login com a Apple não configurado' }, 503) : Response.redirect(`${url.origin}/#/conta-erro`, 303);
  const state = randomHex(16), nonce = randomHex(16);
  if (native) return json({ state, nonce, clientId }, 200, { 'set-cookie': cookieFor(state, nonce) });
  const auth = new URL('https://appleid.apple.com/auth/authorize');
  auth.search = new URLSearchParams({
    client_id: clientId, redirect_uri: `${url.origin}/api/auth/apple-redirect`, response_type: 'code id_token',
    response_mode: 'form_post', scope: 'name email', state, nonce,
  }).toString();
  return new Response(null, { status: 302, headers: { location: auth.toString(), 'set-cookie': cookieFor(state, nonce), 'cache-control': 'no-store' } });
}
