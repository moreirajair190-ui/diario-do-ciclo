// Testes do algoritmo C-PASS. Rodar com: node --test app/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAll, analyzeItem, findOnsets, addDays, cycleDayFrom, dateForCycleDay, scaleRange, predictNextOnset } from '../js/cpass.js';
import { makeDemo } from '../js/demo.js';

const TODAY = '2026-12-04';

test('dia do ciclo não tem dia 0', () => {
  assert.equal(cycleDayFrom('2026-11-10', '2026-11-10'), 1);
  assert.equal(cycleDayFrom('2026-11-10', '2026-11-09'), -1);
  assert.equal(dateForCycleDay('2026-11-10', -7), '2026-11-03');
  assert.equal(dateForCycleDay('2026-11-10', 4), '2026-11-13');
  assert.equal(dateForCycleDay('2026-11-10', 10), '2026-11-19');
});

test('início de ciclo ignora escape e sangramento contínuo', () => {
  const e = {
    '2026-10-01': { flow: 'M' }, '2026-10-02': { flow: 'M' }, '2026-10-04': { flow: 'M' },
    '2026-10-27': { flow: 'S' }, '2026-10-28': { flow: 'M' },
  };
  assert.deepEqual(findOnsets(e), ['2026-10-01', '2026-10-28']);
});

test('critérios por item seguem a planilha C-PASS', () => {
  const onset = '2026-11-10';
  const e = {};
  const set = (cd, v) => { e[dateForCycleDay(onset, cd)] = { r: { 1: v, 4: 6 } }; };
  [-7, -6, -5, -4, -3, -2, -1].forEach((cd, i) => set(cd, [2, 2, 2, 4, 5, 5, 4][i]));
  [4, 5, 6, 7, 8, 9, 10].forEach((cd) => set(cd, 1));
  const range = scaleRange(e); // máx 6 → 5
  assert.equal(range, 5);
  const pre = [-7, -6, -5, -4, -3, -2, -1].map((cd) => dateForCycleDay(onset, cd));
  const post = [4, 5, 6, 7, 8, 9, 10].map((cd) => dateForCycleDay(onset, cd));
  const r = analyzeItem(e, pre, post, 1, range);
  assert.equal(r.preMax, 5);
  assert.equal(r.nSevere, 4);
  assert.ok(Math.abs(r.pct - ((24 / 7 - 1) / 5) * 100) < 1e-9);
  assert.ok(r.meets);
  // sem remissão: pós-menstrual com nota 4 → não cumpre, mas sinaliza PME
  e[dateForCycleDay(onset, 6)].r[1] = 4;
  const r2 = analyzeItem(e, pre, post, 1, range);
  assert.equal(r2.clear, false);
  assert.equal(r2.meets, false);
  assert.equal(r2.pme, true);
  // apenas 1 dia grave → falha duração
  const e3 = {};
  [-7, -6, -5, -4, -3, -2, -1].forEach((cd, i) => { e3[dateForCycleDay(onset, cd)] = { r: { 1: [1, 1, 1, 1, 1, 1, 6][i] } }; });
  [4, 5, 6, 7, 8, 9, 10].forEach((cd) => { e3[dateForCycleDay(onset, cd)] = { r: { 1: 1 } }; });
  assert.equal(analyzeItem(e3, pre, post, 1, scaleRange(e3)).dur, false);
});

test('dados de demonstração TDPM → padrão compatível com TDPM', () => {
  const e = makeDemo(TODAY, 'pmdd');
  const res = analyzeAll(e, TODAY);
  assert.ok(res.analyzable >= 2, 'analyzable ' + res.analyzable);
  assert.equal(res.status, 'PMDD');
});

test('dados sem sintomas cíclicos → sem padrão', () => {
  const e = makeDemo(TODAY, 'none');
  const res = analyzeAll(e, TODAY);
  assert.equal(res.status, 'none');
});

test('dados com sintomas persistentes → exacerbação pré-menstrual sinalizada', () => {
  const e = makeDemo(TODAY, 'pme', 3);
  const res = analyzeAll(e, TODAY);
  assert.ok(res.nPME >= 1, JSON.stringify(res.cycles.map((c) => c.diagnosis)));
});

test('menos de 2 ciclos → insuficiente', () => {
  const e = makeDemo(TODAY, 'pmdd');
  const keep = Object.fromEntries(Object.entries(e).filter(([d]) => d >= addDays(TODAY, -30)));
  assert.equal(analyzeAll(keep, TODAY).status, 'insufficient');
});

test('previsão usa a média dos ciclos observados', () => {
  const e = makeDemo(TODAY, 'pmdd');
  const p = predictNextOnset(e, { cycleLen: 30 }, TODAY);
  assert.equal(p.observed, 3);
  assert.equal(p.len, 28);
});

test('ciclo com janela pós-menstrual ainda em curso não entra na conclusão', () => {
  // dados de demonstração com 4 ciclos; "hoje" no dia 8 do último ciclo (pós ainda não terminou)
  const today = '2026-12-04';
  const e = makeDemo(today);
  const onsets = findOnsets(e);
  const last = onsets[onsets.length - 1];
  const day8 = dateForCycleDay(last, 8);
  const cut = Object.fromEntries(Object.entries(e).filter(([d]) => d <= day8));
  const res = analyzeAll(cut, day8);
  const c = res.cycles.find((x) => x.onset === last);
  assert.ok(c, 'ciclo atual aparece na lista');
  assert.equal(c.complete, false);
  assert.equal(c.sufficient, false);
  assert.equal(c.diagnosis, 'in_progress');
  // os ciclos anteriores (completos) continuam sendo analisados
  assert.equal(res.analyzable, res.cycles.filter((x) => x.complete && x.coverage.pre >= 4 && x.coverage.post >= 4).length);
});

test('ciclo concluído (dia 10 já passou) é analisado normalmente', () => {
  const today = '2026-12-04';
  const e = makeDemo(today);
  const res = analyzeAll(e, today);
  const last = res.cycles[res.cycles.length - 1];
  assert.equal(last.complete, true);
  assert.notEqual(last.diagnosis, 'in_progress');
  assert.equal(res.status, 'PMDD');
});
