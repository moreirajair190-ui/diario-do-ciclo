// Testes da verificação dos tokens de login (Apple e Google) com chaves geradas aqui.
// Rodar com: node --test app/tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
let fetches = 0;
globalThis.fetch = async (url) => { fetches++; return { ok: true, json: async () => ({ keys: [jwk] }), url }; };

const { verifyAppleIdToken, verifyGoogleIdToken } = await import('../../lib/auth.js');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function token(payload, { kid = 'k1', key = privateKey } = {}) {
  const h = b64({ alg: 'RS256', kid }), p = b64(payload);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${Buffer.from(sig).toString('base64url')}`;
}
const now = () => Math.floor(Date.now() / 1000);
const apple = (extra = {}) => ({ iss: 'https://appleid.apple.com', aud: 'app.lunea.tdpm.web', sub: '001.abc', email: 'x@privaterelay.appleid.com', nonce: 'n1', exp: now() + 600, ...extra });

test('Apple: token válido é aceito', async () => {
  const p = await verifyAppleIdToken(await token(apple()), ['app.lunea.tdpm.web', 'app.lunea.tdpm'], 'n1');
  assert.equal(p.sub, '001.abc');
});
test('Apple: aceita o Bundle ID do app iOS', async () => {
  const p = await verifyAppleIdToken(await token(apple({ aud: 'app.lunea.tdpm' })), ['app.lunea.tdpm'], 'n1');
  assert.equal(p.aud, 'app.lunea.tdpm');
});
test('Apple: recusa nonce diferente, público errado, emissor errado e token vencido', async () => {
  await assert.rejects(verifyAppleIdToken(await token(apple()), ['app.lunea.tdpm.web'], 'outro'), /nonce/);
  await assert.rejects(verifyAppleIdToken(await token(apple()), ['app.lunea.tdpm.web'], undefined), /nonce/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ aud: 'outro.app' })), ['app.lunea.tdpm.web'], 'n1'), /aud/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ iss: 'https://accounts.google.com' })), ['app.lunea.tdpm.web'], 'n1'), /iss/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ exp: now() - 3600 })), ['app.lunea.tdpm.web'], 'n1'), /expirado/);
});
test('Apple: recusa assinatura falsificada', async () => {
  const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign']);
  await assert.rejects(verifyAppleIdToken(await token(apple(), { key: other.privateKey }), ['app.lunea.tdpm.web'], 'n1'), /assinatura/);
  const t = await token(apple());
  const [h, , s] = t.split('.');
  await assert.rejects(verifyAppleIdToken(`${h}.${b64(apple({ sub: 'invasor' }))}.${s}`, ['app.lunea.tdpm.web'], 'n1'), /assinatura/);
});
test('Google: aceita cliente web e cliente iOS extra; exige e-mail verificado', async () => {
  const g = (extra) => ({ iss: 'https://accounts.google.com', aud: 'web-id', sub: '123', email: 'a@b.c', email_verified: true, exp: now() + 600, ...extra });
  assert.equal((await verifyGoogleIdToken(await token(g()), 'web-id')).sub, '123');
  assert.equal((await verifyGoogleIdToken(await token(g({ aud: 'ios-id' })), 'web-id', ['ios-id'])).sub, '123');
  await assert.rejects(verifyGoogleIdToken(await token(g({ aud: 'ios-id' })), 'web-id', [undefined]), /aud/);
  await assert.rejects(verifyGoogleIdToken(await token(g({ email_verified: false })), 'web-id'), /verificado/);
});

test('recusa token sem exp ou com exp não numérico, e iat no futuro', async () => {
  const semExp = apple(); delete semExp.exp;
  await assert.rejects(verifyAppleIdToken(await token(semExp), ['app.lunea.tdpm.web'], 'n1'), /expirado/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ exp: 'nunca' })), ['app.lunea.tdpm.web'], 'n1'), /expirado/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ exp: String(now() + 600) })), ['app.lunea.tdpm.web'], 'n1'), /expirado/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ exp: null })), ['app.lunea.tdpm.web'], 'n1'), /expirado/);
  await assert.rejects(verifyAppleIdToken(await token(apple({ iat: now() + 3600 })), ['app.lunea.tdpm.web'], 'n1'), /iat/);
  assert.equal((await verifyAppleIdToken(await token(apple({ iat: now() - 5 })), ['app.lunea.tdpm.web'], 'n1')).sub, '001.abc');
});
test('recusa alg none/HS256, token sem kid e kid desconhecido (sem buscar as chaves de novo a cada pedido)', async () => {
  const p = b64(apple());
  await assert.rejects(verifyAppleIdToken(`${b64({ alg: 'none', kid: 'k1' })}.${p}.`, ['app.lunea.tdpm.web'], 'n1'), /algoritmo/);
  await assert.rejects(verifyAppleIdToken(`${b64({ alg: 'HS256', kid: 'k1' })}.${p}.${b64('x')}`, ['app.lunea.tdpm.web'], 'n1'), /algoritmo/);
  await assert.rejects(verifyAppleIdToken(`${b64({ alg: 'RS256' })}.${p}.${b64('x')}`, ['app.lunea.tdpm.web'], 'n1'), /formato/);
  const before = fetches;
  await assert.rejects(verifyAppleIdToken(await token(apple(), { kid: 'outra' }), ['app.lunea.tdpm.web'], 'n1'), /chave desconhecida/);
  await assert.rejects(verifyAppleIdToken(await token(apple(), { kid: 'outra2' }), ['app.lunea.tdpm.web'], 'n1'), /chave desconhecida/);
  assert.equal(fetches, before);
});
