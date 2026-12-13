// Conta (Google ou Apple) e cópia dos dados na nuvem (Cloudflare Pages Functions + D1).
// No site e no Android (TWA) o login usa as páginas do Google/Apple; no app iOS (Capacitor) usa os plugins nativos.
// O app continua funcionando 100% offline; a nuvem é opcional e só é usada depois do login.

let config = null;
let gisPromise = null;

export async function cloudConfig() {
  if (config) return config;
  try {
    const r = await fetch('api/config', { cache: 'no-store' });
    config = r.ok ? await r.json() : { googleClientId: null };
  } catch (e) { config = { googleClientId: null }; }
  return config;
}
export const cloudAvailable = async () => { const c = await cloudConfig(); return !!(c.googleClientId || c.apple); };

function loadGIS() {
  if (window.google?.accounts?.id) return Promise.resolve();
  gisPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { gisPromise = null; reject(new Error('Não foi possível carregar o login do Google')); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

async function api(path, opts = {}) {
  const r = await fetch(`api/${path}`, { credentials: 'same-origin', cache: 'no-store', ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
  let body = null;
  try { body = await r.json(); } catch (e) { /* sem corpo */ }
  if (!r.ok) { const err = new Error(body?.error || `Erro ${r.status}`); err.status = r.status; throw err; }
  return body;
}

// App nativo (Capacitor, iOS): os plugins ficam em window.Capacitor.Plugins.
export const isNative = () => !!window.Capacitor?.isNativePlatform?.();
const plugin = (name) => window.Capacitor?.Plugins?.[name];
const reloadAsLoggedIn = () => { location.replace(location.pathname + '#/conta-ok'); location.reload(); };

const GOOGLE_G = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';

// App iOS: login nativo com o plugin @capgo/capacitor-social-login (o Google não permite login dentro de WebView).
let socialReady = null;
function social(cfg) {
  const S = plugin('SocialLogin');
  if (!S) return null;
  socialReady ||= S.initialize({
    ...(cfg.googleIosClientId ? { google: { iOSClientId: cfg.googleIosClientId, mode: 'online' } } : {}),
    ...(cfg.appleNative ? { apple: { clientId: 'lunea' } } : {}),
  }).then(() => S);
  return socialReady;
}
const cancelled = (e) => /cancel|1001/i.test(String(e?.message || e));

async function renderNativeGoogle(el, cfg) {
  if (!plugin('SocialLogin') || !cfg.googleIosClientId) return false;
  el.innerHTML = `<button type="button" class="btn block social-btn google">${GOOGLE_G}<span>Continuar com o Google</span></button>`;
  el.querySelector('button').addEventListener('click', async () => {
    try {
      const S = await social(cfg);
      const r = await S.login({ provider: 'google', options: { scopes: ['email', 'profile'] } });
      await signIn(r.result.idToken);
      reloadAsLoggedIn();
    } catch (e) { if (!cancelled(e)) alert(`Não foi possível entrar com o Google: ${e.message || e}`); }
  });
  return true;
}

// "Continuar com a Apple": no site redireciona para a Apple; no iOS usa o plugin nativo.
export async function appleAvailable() {
  const c = await cloudConfig();
  if (isNative()) return !!(c.appleNative && plugin('SocialLogin'));
  return !!c.apple;
}
export async function signInWithApple() {
  if (!isNative()) { location.href = new URL('api/auth/apple-start', location.href.split('#')[0]).href; return; }
  const start = await api('auth/apple-start?native=1');
  const S = await social(await cloudConfig());
  const r = await S.login({ provider: 'apple', options: { scopes: ['email', 'name'], nonce: start.nonce } });
  const x = r.result;
  await api('auth/apple', { method: 'POST', body: JSON.stringify({ identityToken: x.idToken, authorizationCode: x.authorizationCode, givenName: x.profile?.givenName, familyName: x.profile?.familyName, state: start.state }) });
  reloadAsLoggedIn();
}

// Desenha o botão oficial "Fazer login com o Google" dentro de `el`.
export async function renderGoogleButton(el, { dark = false } = {}) {
  const cfg = await cloudConfig();
  if (!el) return false;
  if (isNative()) return renderNativeGoogle(el, cfg);
  const { googleClientId } = cfg;
  if (!googleClientId) return false;
  await loadGIS();
  window.google.accounts.id.initialize({
    client_id: googleClientId,
    ux_mode: 'redirect',
    login_uri: new URL('api/auth/google-redirect', location.href.split('#')[0]).href,
    use_fedcm_for_prompt: true,
    context: 'signin',
  });
  el.innerHTML = '';
  window.google.accounts.id.renderButton(el, { type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'left', locale: 'pt-BR', width: Math.min(320, el.clientWidth || 300) });
  return true;
}

export const signIn = (credential) => api('auth/google', { method: 'POST', body: JSON.stringify({ credential }) });
export const me = () => api('me');
export async function signOut() {
  try { await api('logout', { method: 'POST' }); } finally { window.google?.accounts?.id?.disableAutoSelect?.(); if (isNative()) plugin('SocialLogin')?.logout?.({ provider: 'google' }).catch?.(() => {}); }
}
export const deleteAccount = () => api('account', { method: 'DELETE' });
export const pull = () => api('data');
export const push = (data) => api('data', { method: 'PUT', body: JSON.stringify({ data }) });

// Junta os dados deste aparelho com os da nuvem sem perder registros:
// dias que só existem de um lado entram; no conflito, fica o dia com mais itens respondidos (empate: o deste aparelho).
export function mergeData(local, remote) {
  if (!remote) return local;
  const count = (e) => (e?.r ? Object.keys(e.r).length : 0) + (e?.flow && e.flow !== 'none' ? 1 : 0) + (e?.note ? 1 : 0) + (e?.tags?.length ? 1 : 0);
  const entries = { ...remote.entries };
  for (const [d, e] of Object.entries(local.entries || {})) {
    const r = entries[d];
    entries[d] = !r || count(e) >= count(r) ? e : r;
  }
  const settings = { ...remote.settings, ...local.settings };
  settings.pin = local.settings?.pin || ''; // o PIN vale só para este aparelho
  if (!local.settings?.name && remote.settings?.name) settings.name = remote.settings.name;
  if (!local.settings?.lastPeriod && remote.settings?.lastPeriod) settings.lastPeriod = remote.settings.lastPeriod;
  const tr = new Map([...(remote.settings?.treatments || []), ...(local.settings?.treatments || [])].map((t) => [`${t.name}|${t.start}`, t]));
  settings.treatments = [...tr.values()];
  return { settings, entries };
}
