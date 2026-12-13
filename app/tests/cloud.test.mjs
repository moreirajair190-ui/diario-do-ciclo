// Testes da mesclagem aparelho + nuvem (mergeData) e do envio com controle de versão (push).
// Rodar com: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeData, push, cloudConfig } from '../js/cloud.js';
import { sanitizeState } from '../js/state.js';

const st = ({ entries = {}, settings = {}, deleted = {} } = {}) => ({ settings: { treatments: [], ...settings }, entries, deleted: { entries: {}, treatments: {}, ...deleted } });
const day = (extra = {}) => ({ flow: 'none', r: {}, note: '', tags: [], ...extra });
const D = '2026-03-01';

test('mergeData: sem nuvem devolve o local; dias que só existem de um lado entram', () => {
  const local = st({ entries: { [D]: day({ flow: 'M' }) } });
  assert.equal(mergeData(local, null), local);
  const m = mergeData(local, st({ entries: { '2026-03-02': day({ note: 'x' }) } }));
  assert.deepEqual(Object.keys(m.entries).sort(), [D, '2026-03-02']);
  assert.deepEqual(m.deleted, { entries: {}, treatments: {} });
  // nuvem antiga, sem `deleted` nem tratamentos
  assert.deepEqual(Object.keys(mergeData(local, { settings: {}, entries: {} }).entries), [D]);
});

test('mergeData: no mesmo dia vence o carimbo `u` mais recente, mesmo com menos itens', () => {
  const antigo = day({ flow: 'M', r: { 1: 5, 2: 5 }, note: 'antes', u: 100 });
  const corrigido = day({ flow: 'none', r: { 1: 2 }, u: 200 });
  assert.deepEqual(mergeData(st({ entries: { [D]: antigo } }), st({ entries: { [D]: corrigido } })).entries[D], corrigido);
  assert.deepEqual(mergeData(st({ entries: { [D]: corrigido } }), st({ entries: { [D]: antigo } })).entries[D], corrigido);
  // empate de carimbo: fica o deste aparelho
  const a = day({ note: 'a', u: 5 }), b = day({ note: 'b', u: 5 });
  assert.equal(mergeData(st({ entries: { [D]: a } }), st({ entries: { [D]: b } })).entries[D].note, 'a');
  // só um lado tem carimbo: vence quem tem
  const legado = day({ flow: 'M', r: { 1: 5, 2: 5, 3: 5 } }), novo = day({ r: { 1: 1 }, u: 7 });
  assert.deepEqual(mergeData(st({ entries: { [D]: legado } }), st({ entries: { [D]: novo } })).entries[D], novo);
  assert.deepEqual(mergeData(st({ entries: { [D]: novo } }), st({ entries: { [D]: legado } })).entries[D], novo);
});

test('mergeData: dados antigos sem `u` nos dois lados mantêm a regra de contagem', () => {
  const mais = day({ flow: 'M', r: { 1: 3, 2: 4 } }), menos = day({ r: { 1: 3 } });
  assert.deepEqual(mergeData(st({ entries: { [D]: menos } }), st({ entries: { [D]: mais } })).entries[D], mais);
  assert.deepEqual(mergeData(st({ entries: { [D]: mais } }), st({ entries: { [D]: menos } })).entries[D], mais);
  const l = day({ note: 'local' }), r = day({ note: 'nuvem' });
  assert.equal(mergeData(st({ entries: { [D]: l } }), st({ entries: { [D]: r } })).entries[D].note, 'local');
});

test('mergeData: dia excluído em um aparelho não volta do outro', () => {
  // A apagou o dia (marca 300); B ainda tem a versão de carimbo 100
  const a = st({ deleted: { entries: { [D]: 300 } } });
  const b = st({ entries: { [D]: day({ flow: 'M', u: 100 }) } });
  for (const m of [mergeData(a, b), mergeData(b, a)]) {
    assert.equal(D in m.entries, false);
    assert.equal(m.deleted.entries[D], 300);
  }
  // registro antigo, sem carimbo, também é apagado pela marca
  const legado = st({ entries: { [D]: day({ flow: 'M', r: { 1: 4 } }) } });
  for (const m of [mergeData(a, legado), mergeData(legado, a)]) assert.equal(D in m.entries, false);
});

test('mergeData: dia recriado depois da exclusão vence a marca, e a marca some', () => {
  const a = st({ deleted: { entries: { [D]: 300 } } });
  const b = st({ entries: { [D]: day({ note: 'de novo', u: 400 }) } });
  for (const m of [mergeData(a, b), mergeData(b, a)]) {
    assert.equal(m.entries[D].note, 'de novo');
    assert.equal(D in m.deleted.entries, false);
  }
});

test('mergeData: registro sem `u` não é apagado por marca anterior à migração do aparelho (deleted.from)', () => {
  // B migrou em 500 e tem um dia antigo sem carimbo; a marca de A (300) é anterior: não dá para saber quem é mais novo, o dia fica
  const a = st({ deleted: { entries: { [D]: 300 } } });
  const b = st({ entries: { [D]: day({ flow: 'M' }) }, deleted: { from: 500 } });
  for (const m of [mergeData(a, b), mergeData(b, a)]) {
    assert.equal(m.entries[D].flow, 'M');
    assert.equal(D in m.deleted.entries, false);
    assert.equal(m.deleted.from, 500);
  }
  // marca feita depois da migração (600) apaga o dia antigo
  const a2 = st({ deleted: { entries: { [D]: 600 } } });
  for (const m of [mergeData(a2, b), mergeData(b, a2)]) assert.equal(D in m.entries, false);
  // registro COM carimbo segue a regra normal, com ou sem `from`
  const b2 = st({ entries: { [D]: day({ flow: 'M', u: 100 }) }, deleted: { from: 500 } });
  assert.equal(D in mergeData(a, b2).entries, false);
});

test('mergeData: marcas de exclusão são unidas ficando a mais nova', () => {
  const m = mergeData(st({ deleted: { entries: { [D]: 10, '2026-03-02': 50 }, treatments: { x: 5 } } }), st({ deleted: { entries: { [D]: 30, '2026-03-03': 7 }, treatments: { x: 9, y: 1 } } }));
  assert.deepEqual(m.deleted, { entries: { [D]: 30, '2026-03-02': 50, '2026-03-03': 7 }, treatments: { x: 9, y: 1 } });
});

test('mergeData: tratamentos são unidos por id, com carimbo e marca de exclusão', () => {
  const t = (id, name, extra = {}) => ({ id, name, dose: '', start: '2026-01-01', end: '', ...extra });
  // mesmo id, edição mais nova vence (sem duplicar)
  let m = mergeData(st({ settings: { treatments: [t('a', 'Sertralina', { end: '', u: 1 })] } }), st({ settings: { treatments: [t('a', 'Sertralina', { end: '2026-02-01', u: 2 })] } }));
  assert.equal(m.settings.treatments.length, 1);
  assert.equal(m.settings.treatments[0].end, '2026-02-01');
  // ids diferentes: os dois ficam
  m = mergeData(st({ settings: { treatments: [t('a', 'Um')] } }), st({ settings: { treatments: [t('b', 'Dois')] } }));
  assert.deepEqual(m.settings.treatments.map((x) => x.id).sort(), ['a', 'b']);
  // removido em um aparelho não reaparece vindo do outro
  const removed = st({ deleted: { treatments: { a: 300 } } });
  const stale = st({ settings: { treatments: [t('a', 'Um', { u: 100 }), t('b', 'Dois')] } });
  for (const r of [mergeData(removed, stale), mergeData(stale, removed)]) {
    assert.deepEqual(r.settings.treatments.map((x) => x.id), ['b']);
    assert.equal(r.deleted.treatments.a, 300);
  }
  // itens antigos sem id: dedupe por nome|início
  const old = { name: 'Um', dose: '', start: '2026-01-01', end: '' };
  assert.equal(mergeData(st({ settings: { treatments: [old] } }), st({ settings: { treatments: [{ ...old }] } })).settings.treatments.length, 1);
  assert.equal(mergeData(st({ settings: { treatments: [old] } }), st({ settings: { treatments: [t('a', 'Um')] } })).settings.treatments.length, 1);
  // depois do saneamento, o mesmo item antigo ganha o mesmo id nos dois aparelhos
  const s1 = sanitizeState({ entries: {}, settings: { treatments: [old] } }), s2 = sanitizeState({ entries: {}, settings: { treatments: [{ ...old }] } });
  assert.equal(mergeData(s1, s2).settings.treatments.length, 1);
});

test('mergeData: ajustes — vence o bloco com `u` maior; o PIN é sempre o deste aparelho', () => {
  const pinL = 'aa'.repeat(32), pinR = 'bb'.repeat(32);
  const novo = { cycleLen: 32, periodLen: 7, theme: 'dark', reminder: '08:00', name: 'Ana', u: 200, pin: pinR, onboarded: true };
  const velho = { cycleLen: 28, periodLen: 5, theme: 'light', reminder: '21:00', name: 'Aninha', u: 100, pin: pinL, sosPlan: ['respirar'] };
  let m = mergeData(st({ settings: velho }), st({ settings: novo }));
  assert.equal(m.settings.cycleLen, 32);
  assert.equal(m.settings.theme, 'dark');
  assert.equal(m.settings.name, 'Ana');
  assert.equal(m.settings.u, 200);
  assert.equal(m.settings.pin, pinL);
  assert.deepEqual(m.settings.sosPlan, ['respirar']); // o que o bloco vencedor não tem vem do outro
  m = mergeData(st({ settings: novo }), st({ settings: velho }));
  assert.equal(m.settings.cycleLen, 32);
  assert.equal(m.settings.pin, pinR);
  // aparelho novo (sem `u`, nos padrões) entrando numa conta que já tem ajustes carimbados
  m = mergeData(st({ settings: { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, reminder: '21:00', theme: 'light', onboarded: false } }), st({ settings: novo }));
  assert.equal(m.settings.cycleLen, 32);
  assert.equal(m.settings.reminder, '08:00');
  assert.equal(m.settings.pin, '');
  assert.equal(m.settings.onboarded, true);
});

test('mergeData: ajustes sem `u` nos dois lados — fica o local, menos o que está vazio ou no padrão', () => {
  const padrao = { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, reminder: '21:00', theme: 'light', onboarded: false, demo: false };
  const nuvem = { name: 'Ana', cycleLen: 32, periodLen: 7, lastPeriod: '2026-02-10', reminder: '08:00', theme: 'dark', onboarded: true, sosPlan: ['respirar'], pin: 'cc'.repeat(32) };
  let m = mergeData(st({ settings: padrao }), st({ settings: nuvem }));
  for (const k of ['name', 'cycleLen', 'periodLen', 'lastPeriod', 'reminder', 'theme']) assert.equal(m.settings[k], nuvem[k], k);
  assert.deepEqual(m.settings.sosPlan, ['respirar']);
  assert.equal(m.settings.pin, '');
  assert.equal('u' in m.settings, false);
  // o que foi ajustado neste aparelho continua
  m = mergeData(st({ settings: { ...padrao, name: 'Bia', cycleLen: 30, reminder: '' } }), st({ settings: nuvem }));
  assert.equal(m.settings.name, 'Bia');
  assert.equal(m.settings.cycleLen, 30);
  assert.equal(m.settings.reminder, '');
  assert.equal(m.settings.periodLen, 7);
});

test('mergeData: o resultado passa intacto pelo saneamento', () => {
  const a = sanitizeState({ entries: { [D]: day({ flow: 'M', u: 5 }) }, settings: { name: 'Ana', u: 9, treatments: [{ id: 'a', name: 'Um', start: '2026-01-01' }] }, deleted: { entries: { '2026-02-01': 3 } } });
  const b = sanitizeState({ entries: { '2026-03-02': day({ note: 'x', u: 6 }) }, settings: { cycleLen: 30, u: 4 }, deleted: { treatments: { z: 2 } } });
  const m = mergeData(a, b);
  assert.deepEqual(sanitizeState(m), m);
});

// ------------------------------------------------------------------ push / cloudConfig (fetch simulado)
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('push: envia { data, baseUpdatedAt } e devolve o novo updatedAt', async () => {
  let sent;
  globalThis.fetch = async (url, opts) => { sent = { url, opts }; return reply(200, { ok: true, updatedAt: 222 }); };
  const r = await push({ settings: {}, entries: {}, deleted: {} }, 111);
  assert.equal(r.updatedAt, 222);
  assert.equal(sent.url, 'api/data');
  assert.equal(sent.opts.method, 'PUT');
  assert.deepEqual(JSON.parse(sent.opts.body), { data: { settings: {}, entries: {}, deleted: {} }, baseUpdatedAt: 111 });
  await push({ entries: {} }, null);
  assert.equal(JSON.parse(sent.opts.body).baseUpdatedAt, 0);
});

test('push: conflito vira erro com status 409 e o updatedAt da nuvem', async () => {
  globalThis.fetch = async () => reply(409, { error: 'conflito', updatedAt: 333 });
  await assert.rejects(push({ entries: {} }, 111), (e) => e.status === 409 && e.updatedAt === 333 && e.message === 'conflito');
  globalThis.fetch = async () => reply(401, { error: 'não autenticado' });
  await assert.rejects(push({ entries: {} }, 111), (e) => e.status === 401 && !('updatedAt' in e));
});

test('cloudConfig: falha não fica em cache; resposta boa fica', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('offline'); };
  assert.deepEqual(await cloudConfig(), { googleClientId: null });
  globalThis.fetch = async () => { calls++; return reply(503, {}); };
  assert.deepEqual(await cloudConfig(), { googleClientId: null });
  globalThis.fetch = async () => { calls++; return reply(200, { googleClientId: 'abc', apple: true }); };
  assert.equal((await cloudConfig()).googleClientId, 'abc');
  assert.equal((await cloudConfig()).googleClientId, 'abc');
  assert.equal(calls, 3);
});
