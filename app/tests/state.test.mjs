// Testes do saneamento do estado (tudo que entra por aparelho, backup ou nuvem).
// Rodar com: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { isISODate, sanitizeState, mergeData } from '../js/state.js';

test('isISODate: só datas reais no formato AAAA-MM-DD', () => {
  for (const ok of ['2026-01-01', '2024-02-29', '2026-12-31']) assert.equal(isISODate(ok), true, ok);
  for (const bad of ['2026-13-45', '2026-02-30', '2025-02-29', '2026-1-1', 'abc', '', null, undefined, 20260101, '2026-01-01T00:00', '"><img src=x>']) assert.equal(isISODate(bad), false, String(bad));
});

test('sanitizeState: recusa o que não tem entries objeto', () => {
  for (const raw of [null, undefined, 'x', 5, [], {}, { entries: null }, { entries: [] }, { entries: 'a' }]) assert.equal(sanitizeState(raw), null);
  assert.deepEqual(sanitizeState({ entries: {} }).entries, {});
});

test('sanitizeState: entradas — chaves, fluxo, notas 1..6, anotação, fatores e carimbo', () => {
  const s = sanitizeState({ entries: {
    '2026-03-01': { flow: 'M', flowSet: true, r: { 1: 3, 2: 6, 3: 7, 4: 0, 5: '4', 6: 2.5, 25: 3, x: 2, 7: '"><img src=x onerror=1>' }, note: 'oi', tags: ['sono_ruim', 'inventada', 'sono_ruim', 5], u: 1700000000000, extra: 1 },
    '2026-03-02': { flow: 'X', r: null, note: 123, tags: 'sono_ruim', u: 'ontem' },
    '2026-03-03': null,
    '2026-03-04': [],
    '2026-13-45': { flow: 'M' },
    foo: { flow: 'M' },
    '"><img src=x onerror=alert(1)>': { flow: 'M' },
  } });
  assert.deepEqual(Object.keys(s.entries), ['2026-03-01', '2026-03-02']);
  assert.deepEqual(s.entries['2026-03-01'], { flow: 'M', r: { 1: 3, 2: 6, 5: 4 }, note: 'oi', tags: ['sono_ruim'], flowSet: true, u: 1700000000000 });
  assert.deepEqual(s.entries['2026-03-02'], { flow: 'none', r: {}, note: '', tags: [] });
  for (const v of Object.values(s.entries['2026-03-01'].r)) assert.equal(typeof v, 'number');
});

test('sanitizeState: anotação é cortada em 4000 caracteres', () => {
  const s = sanitizeState({ entries: { '2026-03-01': { note: 'a'.repeat(5000) } } });
  assert.equal(s.entries['2026-03-01'].note.length, 4000);
});

test('sanitizeState: ajustes válidos são preservados', () => {
  const pin = 'ab'.repeat(32);
  const settings = { name: 'Ana', cycleLen: 32, periodLen: 7, lastPeriod: '2026-03-01', reminder: '08:00', onboarded: true, demo: false, skipName: true, theme: 'dark', themeV: 2, pin,
    sosPlan: ['respirar', 'ligar para a Bia'], treatments: [{ id: 'm1abc-x', name: 'Sertralina', dose: '50 mg', start: '2026-01-10', end: '', u: 5 }], consent: { at: 1700000000000, v: '1' }, u: 1700000000001 };
  assert.deepEqual(sanitizeState({ entries: {}, settings }).settings, settings);
  assert.equal(sanitizeState({ entries: {}, settings: { reminder: '' } }).settings.reminder, '');
});

test('sanitizeState: ajustes inválidos caem no padrão ou são descartados', () => {
  const x = '<img src=x onerror=alert(1)>';
  const s = sanitizeState({ entries: {}, settings: { name: 'n'.repeat(80), cycleLen: x, periodLen: 99, lastPeriod: x, reminder: 2100, onboarded: 'sim', demo: 1, skipName: 'x', theme: x, themeV: 'a', pin: '1234',
    sosPlan: [x, 5, '', 'b'.repeat(300), ...Array(20).fill('item')], consent: { at: 'x', v: 1 }, u: -1, desconhecida: x, treatmentsDeleted: {} } }).settings;
  assert.equal(s.name.length, 40);
  assert.equal(s.cycleLen, 28);
  assert.equal(s.periodLen, 5);
  assert.equal(s.lastPeriod, null);
  assert.equal(s.onboarded, false);
  assert.equal(s.demo, false);
  assert.equal(s.pin, '');
  for (const k of ['reminder', 'theme', 'themeV', 'skipName', 'consent', 'u', 'desconhecida', 'treatmentsDeleted']) assert.equal(k in s, false, k);
  assert.equal(s.sosPlan.length, 12);
  assert.ok(s.sosPlan.every((p) => typeof p === 'string' && p.length <= 120));
  assert.deepEqual(s.treatments, []);
  // sem settings: só os padrões
  const d = sanitizeState({ entries: {} }).settings;
  assert.deepEqual(d, { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, onboarded: false, demo: false, pin: '', treatments: [] });
  // limites de ciclo e menstruação; número em texto é aceito, quebrado não
  assert.equal(sanitizeState({ entries: {}, settings: { cycleLen: 17 } }).settings.cycleLen, 28);
  assert.equal(sanitizeState({ entries: {}, settings: { cycleLen: '35' } }).settings.cycleLen, 35);
  assert.equal(sanitizeState({ entries: {}, settings: { cycleLen: 28.5 } }).settings.cycleLen, 28);
  assert.equal(sanitizeState({ entries: {}, settings: { periodLen: 0 } }).settings.periodLen, 5);
  for (const r of ['24:00', '8:00', '12:60', 'abc']) assert.equal('reminder' in sanitizeState({ entries: {}, settings: { reminder: r } }).settings, false, r);
});

test('sanitizeState: tratamentos — id saneado ou gerado, nome obrigatório, datas válidas', () => {
  const t = (list) => sanitizeState({ entries: {}, settings: { treatments: list } }).settings.treatments;
  const out = t([
    { id: '"><img src=x onerror=1>', name: ' Sertralina ', dose: 'd'.repeat(100), start: '2026-01-10', end: '2026-99-99' },
    { name: 'Sem id', start: '2026-02-01' },
    { id: 'ok-1', name: '', start: '2026-02-01' },
    { id: 'ok-2', name: 'Sem início', start: 'ontem' },
    null, 'x',
  ]);
  assert.equal(out.length, 2);
  for (const x of out) assert.match(x.id, /^[a-z0-9-]{1,40}$/);
  assert.equal(out[0].name, 'Sertralina');
  assert.equal(out[0].dose.length, 60);
  assert.equal(out[0].end, '');
  // sem id: o id gerado é estável (dois aparelhos chegam ao mesmo)
  assert.equal(out[1].id, t([{ name: 'Sem id', start: '2026-02-01' }])[0].id);
  assert.notEqual(out[1].id, t([{ name: 'Sem id', start: '2026-02-02' }])[0].id);
  // id repetido: fica um só (o de carimbo mais novo)
  const dup = t([{ id: 'a', name: 'Um', start: '2026-01-01', u: 1 }, { id: 'a', name: 'Dois', start: '2026-01-01', u: 2 }]);
  assert.deepEqual(dup.map((x) => x.name), ['Dois']);
  assert.deepEqual(t('nada'), []);
});

test('sanitizeState: marcas de exclusão', () => {
  assert.deepEqual(sanitizeState({ entries: {} }).deleted, { entries: {}, treatments: {} });
  assert.deepEqual(sanitizeState({ entries: {}, deleted: 'x' }).deleted, { entries: {}, treatments: {} });
  const d = sanitizeState({ entries: {}, deleted: { entries: { '2026-03-01': 10, '2026-02-30': 10, foo: 10, '2026-03-02': 'x', '2026-03-03': -1 }, treatments: { 'ab-1': 20, 'A B': 20, '<x>': 20, ok: null }, from: 30, lixo: 1 } }).deleted;
  assert.deepEqual(d, { entries: { '2026-03-01': 10 }, treatments: { 'ab-1': 20 }, from: 30 });
});

test('sanitizeState: é idempotente e não altera a entrada', () => {
  const raw = { entries: { '2026-03-01': { flow: 'S', r: { 1: 2 }, note: 'n', tags: ['sexo'], u: 9 } }, settings: { name: 'Ana', treatments: [{ name: 'X', start: '2026-01-01' }], theme: 'auto' }, deleted: { entries: { '2026-02-01': 5 } } };
  const copy = structuredClone(raw);
  const once = sanitizeState(raw);
  assert.deepEqual(raw, copy);
  assert.deepEqual(sanitizeState(once), once);
});

test('mergeData: ajustes mais novos com nome vazio não apagam nome e última menstruação do outro lado', () => {
  const local = { settings: { name: '', lastPeriod: null, cycleLen: 28, u: 9000 }, entries: {}, deleted: { entries: {}, treatments: {} } };
  const remote = { settings: { name: 'Bia', lastPeriod: '2026-11-20', cycleLen: 30, sosPlan: ['chá'], u: 5000 }, entries: {}, deleted: { entries: {}, treatments: {} } };
  const m = mergeData(local, remote);
  assert.equal(m.settings.name, 'Bia');
  assert.equal(m.settings.lastPeriod, '2026-11-20');
  assert.deepEqual(m.settings.sosPlan, ['chá']);
  assert.equal(m.settings.cycleLen, 28);
});
