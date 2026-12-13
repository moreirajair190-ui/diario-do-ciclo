// Funções compartilhadas das Pages Functions: verificação dos tokens Google e Apple, sessões e respostas JSON.
const COOKIE = 'lunea_session';
const SESSION_DAYS = 60;
const enc = new TextEncoder();

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// Chaves públicas dos provedores (Google e Apple), guardadas por 1 hora.
const JWKS_URL = { google: 'https://www.googleapis.com/oauth2/v3/certs', apple: 'https://appleid.apple.com/auth/keys' };
const jwksCache = {};
async function providerKeys(provider, force = false) {
  const c = jwksCache[provider];
  if (!force && c && Date.now() - c.at < 3600e3) return c.keys;
  if (force && c && Date.now() - c.at < 60e3) return c.keys; // kid desconhecido não força uma busca a cada pedido
  const r = await fetch(JWKS_URL[provider]);
  if (!r.ok) throw new Error('jwks');
  const keys = (await r.json())?.keys;
  if (!Array.isArray(keys)) throw new Error('jwks'); // resposta malformada não fica em cache
  jwksCache[provider] = { keys, at: Date.now() };
  return keys;
}

// Confere assinatura (RS256), emissor, público (aud) e validade de um token de login.
async function verifyIdToken(provider, token, audiences, issuers) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('formato do token');
  const [h, p, sig] = parts;
  const header = JSON.parse(new TextDecoder().decode(b64u(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64u(p)));
  if (header?.alg !== 'RS256') throw new Error('algoritmo');
  if (typeof header.kid !== 'string' || !payload || typeof payload !== 'object') throw new Error('formato do token');
  let jwk = (await providerKeys(provider)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await providerKeys(provider, true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('chave desconhecida');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), enc.encode(`${h}.${p}`));
  if (!ok) throw new Error('assinatura');
  const aud = audiences.filter(Boolean);
  if (!aud.includes(payload.aud)) throw new Error('aud');
  if (!issuers.includes(payload.iss)) throw new Error('iss');
  // exp é obrigatório e numérico (sem isso, NaN passaria na comparação e o token nunca venceria)
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp * 1000 < Date.now() - 60e3) throw new Error('expirado');
  if (typeof payload.iat === 'number' && payload.iat * 1000 > Date.now() + 300e3) throw new Error('iat');
  return payload;
}

// Google: aceita o cliente web e, se configurado, o cliente iOS (app nativo).
export async function verifyGoogleIdToken(token, clientId, extraClientIds = []) {
  const payload = await verifyIdToken('google', token, [clientId, ...extraClientIds], ['accounts.google.com', 'https://accounts.google.com']);
  if (!payload.email_verified) throw new Error('e-mail não verificado');
  return payload;
}

// Apple: aceita o Services ID (site) e o Bundle ID (app iOS). O nonce impede reaproveitar um token.
export async function verifyAppleIdToken(token, audiences, nonce) {
  const payload = await verifyIdToken('apple', token, audiences, ['https://appleid.apple.com']);
  if (!nonce || payload.nonce !== nonce) throw new Error('nonce');
  return payload;
}

// ---------- Apple: troca do código e revogação (exigida pela App Store ao excluir a conta) ----------
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlStr = (s) => b64url(enc.encode(s));
export const appleCanRevoke = (env) => !!(env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);

// client_secret da Apple: JWT ES256 assinado com a chave .p8 (válido por 5 minutos).
async function appleClientSecret(env, clientId) {
  const pem = String(env.APPLE_PRIVATE_KEY).replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlStr(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID }));
  const body = b64urlStr(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: clientId }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

// Troca o código de autorização por um refresh token e guarda (só para poder revogar depois).
export async function appleStoreRefreshToken(env, userId, clientId, code, redirectUri) {
  if (!appleCanRevoke(env) || !code) return;
  try {
    const form = new URLSearchParams({ client_id: clientId, client_secret: await appleClientSecret(env, clientId), code, grant_type: 'authorization_code' });
    if (redirectUri) form.set('redirect_uri', redirectUri);
    const r = await fetch('https://appleid.apple.com/auth/token', { method: 'POST', body: form });
    if (!r.ok) return;
    const t = await r.json();
    if (!t.refresh_token) return;
    await env.DB.prepare(`INSERT INTO apple_tokens (user_id, client_id, refresh_token) VALUES (?1, ?2, ?3)
      ON CONFLICT(user_id) DO UPDATE SET client_id = ?2, refresh_token = ?3`).bind(userId, clientId, t.refresh_token).run();
  } catch (e) { /* o login continua funcionando mesmo se a troca falhar */ }
}

// Revoga o acesso do Lúnea na conta Apple da usuária (chamado ao excluir a conta).
// Devolve true (revogado), false (a Apple recusou ou houve erro) ou null (nada a revogar: sem credenciais ou sem token guardado).
export async function appleRevoke(env, userId) {
  if (!appleCanRevoke(env)) return null;
  try {
    const row = await env.DB.prepare('SELECT client_id, refresh_token FROM apple_tokens WHERE user_id = ?').bind(userId).first();
    if (!row) return null;
    const form = new URLSearchParams({ client_id: row.client_id, client_secret: await appleClientSecret(env, row.client_id), token: row.refresh_token, token_type_hint: 'refresh_token' });
    const r = await fetch('https://appleid.apple.com/auth/revoke', { method: 'POST', body: form });
    if (!r.ok) console.warn('apple revoke falhou', r.status); // sem dados pessoais no log
    return r.ok;
  } catch (e) { console.warn('apple revoke falhou', 'erro'); return false; } // segue com a exclusão local
}

// Cria ou atualiza a usuária (id do provedor) e devolve o cookie da sessão.
export async function upsertUser(env, { id, email, name, picture }) {
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO users (id, email, name, picture, created_at, last_login) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
    ON CONFLICT(id) DO UPDATE SET email = CASE WHEN ?2 <> '' THEN ?2 ELSE users.email END, name = CASE WHEN ?3 <> '' THEN ?3 ELSE users.name END,
    picture = CASE WHEN ?4 <> '' THEN ?4 ELSE users.picture END, last_login = ?5`).bind(id, email || '', name || '', picture || '', now).run();
}

export const randomHex = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));

export async function createSession(env, userId) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const token = hex(raw);
  const expires = Date.now() + SESSION_DAYS * 864e5;
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()).run(); // limpa sessões vencidas de todas as contas
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, expires).run();
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function readToken(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m ? m[1] : null;
}
export async function currentUser(request, env) {
  const token = readToken(request);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT u.id, u.email, u.name, u.picture, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(hash).first();
  if (!row || row.expires_at < Date.now()) return null;
  return { ...row, tokenHash: hash };
}

// Pedidos que mudam dados precisam vir do próprio site (proteção contra CSRF).
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return !!origin && origin === new URL(request.url).origin;
}
