// Testes do algoritmo C-PASS. Rodar com: node --test app/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAll, analyzeCycle, analyzeItem, findOnsets, addDays, diffDays, todayISO, cycleDayFrom, dateForCycleDay, scaleRange, predictNextOnset, cycleDxLabel, STATUS_TEXT, MIN_ITEM_RATINGS } from '../js/cpass.js';
import { makeDemo } from '../js/demo.js';
import { averageProfile, cycleMap, profileChart, signalFn } from '../js/charts.js';
import { CRISIS_HTML, ARTICLES } from '../js/learn.js';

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
  assert.equal(res.pmeFlag, true);
  assert.equal(res.nPMDD, 0);
  assert.equal(res.status, 'PME');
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

// ---------- construtor de ciclos sintéticos ----------
const PRE = [-7, -6, -5, -4, -3, -2, -1];
const POST = [4, 5, 6, 7, 8, 9, 10];
const ALL24 = Array.from({ length: 24 }, (_, i) => i + 1);
// preenche um ciclo: `hi` = itens com nota `pre` na semana pré; demais itens = 1; pós = `post`
function fillCycle(e, onset, hi, { pre = 5, post = 1, flowDays = 3, preDays = PRE, postDays = POST } = {}) {
  for (let i = 0; i < flowDays; i++) e[addDays(onset, i)] = { ...(e[addDays(onset, i)] || {}), flow: 'M' };
  const put = (cd, v) => {
    const d = dateForCycleDay(onset, cd);
    const r = {};
    for (const id of ALL24) r[id] = hi.includes(id) ? v : 1;
    e[d] = { ...(e[d] || {}), r };
  };
  preDays.forEach((cd) => put(cd, pre));
  postDays.forEach((cd) => put(cd, post));
  return e;
}
// itens que cobrem 5 domínios (dep, anx, lab, irr, int) + prejuízo (22)
const FIVE = [1, 4, 5, 7, 9];
const ONSETS3 = ['2026-08-10', '2026-09-07', '2026-10-05'];

test('prejuízo funcional é exigido para ciclo TDPM (critério D)', () => {
  const e = {};
  for (const o of ONSETS3) fillCycle(e, o, FIVE); // itens 22–24 sempre 1
  const res = analyzeAll(e, TODAY);
  assert.equal(res.analyzable, 3);
  for (const c of res.cycles) {
    assert.ok(c.count >= 5, 'domínios ' + c.count);
    assert.equal(c.impairment, false);
    assert.equal(c.noImpairment, true);
    assert.equal(c.diagnosis, 'MRMD');
    assert.equal(cycleDxLabel(c), 'Sintomas cíclicos em ≥ 5 domínios, sem prejuízo funcional registrado');
  }
  assert.equal(res.nPMDD, 0);
  assert.equal(res.nNoImpair, 3);
  assert.equal(res.status, 'MRMD');
  // com prejuízo (item 22 ≥ 4 em ≥ 2 dias pré) → TDPM
  const e2 = {};
  for (const o of ONSETS3) fillCycle(e2, o, [...FIVE, 22]);
  const res2 = analyzeAll(e2, TODAY);
  assert.equal(res2.status, 'PMDD');
  assert.ok(res2.cycles.every((c) => c.impairment && !c.noImpairment && c.diagnosis === 'PMDD'));
  assert.equal(cycleDxLabel(res2.cycles[0]), 'Ciclo compatível com TDPM');
  assert.match(STATUS_TEXT.PMDD.body, /prejuízo/);
});

test('prejuízo pede gravidade + duração, sem exigir remissão', () => {
  const o = '2026-10-05';
  // item 22 alto antes e depois (sem remissão nem elevação) ainda conta como prejuízo
  const e = fillCycle({}, o, FIVE);
  for (const cd of [...PRE, ...POST]) e[dateForCycleDay(o, cd)].r[22] = 5;
  assert.equal(analyzeCycle(e, o, scaleRange(e)).diagnosis, 'PMDD');
  // só 1 dia com nota ≥ 4 → falha a duração → sem prejuízo
  const e2 = fillCycle({}, o, FIVE);
  e2[dateForCycleDay(o, -1)].r[22] = 6;
  const c2 = analyzeCycle(e2, o, scaleRange(e2));
  assert.equal(c2.impairment, false);
  assert.equal(c2.diagnosis, 'MRMD');
});

test('dados de demonstração têm prejuízo e os 24 itens', () => {
  const res = analyzeAll(makeDemo(TODAY, 'pmdd'), TODAY);
  const done = res.cycles.filter((c) => c.sufficient);
  assert.ok(done.length >= 2);
  assert.ok(done.every((c) => c.diagnosis === 'PMDD' && c.impairment));
  assert.ok(res.majority > 0.5);
});

test('MRMD, apenas físicos e nenhum padrão', () => {
  const mk = (hi) => { const e = {}; for (const o of ONSETS3) fillCycle(e, o, hi); return analyzeAll(e, TODAY); };
  const mrmd = mk([1, 22]);
  assert.equal(mrmd.status, 'MRMD');
  assert.equal(mrmd.cycles[0].noImpairment, false);
  assert.equal(cycleDxLabel(mrmd.cycles[0]), 'Sintoma emocional cíclico (< 5 domínios)');
  const phys = mk([18, 19]); // itens físicos
  assert.equal(phys.status, 'physical');
  assert.equal(phys.cycles[0].diagnosis, 'physical');
  const none = mk([]);
  assert.equal(none.range, 0); // todas as notas 1 → amplitude 0
  assert.equal(none.cycles[0].items[1].pct, 0);
  assert.equal(none.status, 'none');
});

test('ciclo com menos de 4 dias avaliados em uma janela → insuficiente', () => {
  const o = '2026-10-05';
  const e = fillCycle({}, o, [...FIVE, 22], { preDays: [-3, -2, -1] });
  const c = analyzeCycle(e, o, scaleRange(e));
  assert.deepEqual(c.coverage, { pre: 3, post: 7 });
  assert.equal(c.sufficient, false);
  assert.equal(c.diagnosis, 'insufficient');
  assert.equal(c.noImpairment, false);
  assert.equal(cycleDxLabel(c), 'Dados insuficientes');
  assert.equal(cycleDxLabel({ sufficient: false, diagnosis: 'in_progress' }), 'Em andamento');
});

test('item com dados esparsos não cumpre critérios (mínimo por item)', () => {
  const o = '2026-11-10';
  const e = {};
  // só o item 4 é preenchido todos os dias; o item 1 tem 2 notas pré e 1 nota pós
  for (const cd of [...PRE, ...POST]) e[dateForCycleDay(o, cd)] = { r: { 4: cd < 0 ? 2 : 1 } };
  e[dateForCycleDay(o, -2)].r[1] = 6;
  e[dateForCycleDay(o, -1)].r[1] = 6;
  e[dateForCycleDay(o, 5)].r[1] = 1;
  e[o] = { flow: 'M' };
  const c = analyzeCycle(e, o, scaleRange(e));
  assert.equal(MIN_ITEM_RATINGS, 2);
  assert.deepEqual(c.items[1].n, { pre: 2, post: 1 });
  assert.equal(c.items[1].enough, false);
  assert.equal(c.items[1].meets, false);
  assert.equal(c.items[1].pme, false);
  assert.equal(c.diagnosis, 'none');
  // com a 2ª nota pós o item passa a ser avaliado
  e[dateForCycleDay(o, 6)].r[1] = 1;
  const c2 = analyzeCycle(e, o, scaleRange(e));
  assert.equal(c2.items[1].enough, true);
  assert.equal(c2.items[1].meets, true);
  assert.equal(c2.diagnosis, 'MRMD');
});

test('findOnsets: intervalo mínimo de 18 dias e M isolado no meio do ciclo', () => {
  const M = { flow: 'M' };
  // sangramento isolado no dia 16 não vira início nem apaga a menstruação seguinte
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-02': M, '2026-10-16': M, '2026-10-29': M, '2026-10-30': M }), ['2026-10-01', '2026-10-29']);
  // 17 dias depois: ignorado; 18 dias depois: novo início
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-02': M, '2026-10-18': M }), ['2026-10-01']);
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-02': M, '2026-10-19': M }), ['2026-10-01', '2026-10-19']);
  // desempate: 1º registro é um dia isolado, seguido (< 18 dias) de sangramento sustentado
  assert.deepEqual(findOnsets({ '2026-10-16': M, '2026-10-29': M, '2026-10-30': M }), ['2026-10-29']);
  // ...mas não quando o candidato ficaria a menos de 18 dias do início anterior ao isolado
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-02': M, '2026-10-20': M, '2026-10-29': M, '2026-10-30': M }).length, 2);
  // dias esquecidos dentro da mesma menstruação não deslocam o início
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-04': M, '2026-10-05': M }), ['2026-10-01']);
  // o 1º dia é reconhecido no próprio dia (ainda sem dia seguinte)
  assert.deepEqual(findOnsets({ '2026-10-01': M, '2026-10-02': M, '2026-10-29': M }), ['2026-10-01', '2026-10-29']);
  assert.deepEqual(findOnsets({ '2026-10-29': M }), ['2026-10-29']);
});

test('chaves que não são datas válidas são ignoradas em vez de lançar', () => {
  const M = { flow: 'M' };
  const bad = { abc: M, '2026-13-45': M, '2026-02-30': M, '2026-1-5': M, __proto__x: { r: { 1: 6 } }, '2026-10-01': M };
  assert.deepEqual(findOnsets(bad), ['2026-10-01']);
  assert.deepEqual(findOnsets({}), []);
  assert.deepEqual(findOnsets(null), []);
  // scaleRange ignora chaves inválidas e notas fora de 1..6
  assert.equal(scaleRange({ abc: { r: { 1: 6 } }, '2026-10-01': { r: { 1: 3, 2: 60 } } }), 2);
  const e = makeDemo(TODAY);
  const ref = analyzeAll(e, TODAY);
  const dirty = { ...e, lixo: { flow: 'M', r: { 1: 6 } }, '2026-99-99': { flow: 'M' } };
  const res = analyzeAll(dirty, TODAY);
  assert.equal(res.status, ref.status);
  assert.deepEqual(res.onsets, ref.onsets);
  assert.doesNotThrow(() => predictNextOnset(dirty, { lastPeriod: 'ontem', cycleLen: 'x' }, TODAY));
});

test('previsão: atraso, projeção por aritmética e duração inválida', () => {
  const e = { '2026-11-01': { flow: 'M' } };
  const s = { cycleLen: 28 };
  assert.deepEqual(predictNextOnset(e, s, '2026-11-10'), { lastOnset: '2026-11-01', next: '2026-11-29', len: 28, observed: 0, late: 0 });
  assert.equal(predictNextOnset(e, s, '2026-11-29').late, 0);
  // 3 dias de atraso: ainda a mesma data; 4 dias: projeta um ciclo e informa o atraso
  const p3 = predictNextOnset(e, s, '2026-12-02');
  assert.equal(p3.next, '2026-11-29');
  assert.equal(p3.late, 3);
  const p4 = predictNextOnset(e, s, '2026-12-03');
  assert.equal(p4.next, '2026-12-27');
  assert.equal(p4.late, 4);
  // último início muito antigo: a previsão nunca fica mais de 3 dias no passado
  const old = predictNextOnset({ '2024-01-01': { flow: 'M' } }, s, TODAY);
  assert.ok(old.next >= addDays(TODAY, -3), old.next);
  assert.ok(diffDays(TODAY, old.next) < 28);
  assert.equal(diffDays('2024-01-01', old.next) % 28, 0);
  assert.equal(old.late, diffDays('2024-01-29', TODAY));
  // sem "hoje": sem atraso
  assert.equal(predictNextOnset(e, s).late, 0);
  // duração como texto (backup/nuvem) é convertida; fora de 18–60 ou inválida → 28
  const str = predictNextOnset(e, { cycleLen: '30' }, '2026-11-10');
  assert.equal(str.len, 30);
  assert.equal(str.next, '2026-12-01');
  for (const bad of ['abc', 5, 400, null, undefined, NaN]) assert.equal(predictNextOnset(e, { cycleLen: bad }, '2026-11-10').len, 28);
  // sem inícios registrados: usa lastPeriod; sem nada: null
  assert.equal(predictNextOnset({}, { lastPeriod: '2026-11-20', cycleLen: 30 }, '2026-11-25').next, '2026-12-20');
  assert.equal(predictNextOnset({}, {}, TODAY), null);
  assert.equal(predictNextOnset({}, { lastPeriod: 'abc' }, TODAY), null);
});

test('datas: virada de ano, 29 de fevereiro e meia-noite local', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-11-01', '28'), '2026-11-29');
  assert.equal(diffDays('2026-12-25', '2027-01-05'), 11);
  assert.equal(todayISO(new Date(2026, 11, 31, 23, 30)), '2026-12-31');
  assert.equal(todayISO(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});

test('ciclo só é concluído no dia 10 depois que o dia 10 tem notas', () => {
  const e = makeDemo(TODAY);
  const last = findOnsets(e).at(-1);
  const d10 = dateForCycleDay(last, 10);
  const upTo = (d) => Object.fromEntries(Object.entries(e).filter(([k]) => k <= d));
  const without = upTo(addDays(d10, -1));
  assert.equal(analyzeAll(without, d10).cycles.at(-1).complete, false);
  assert.equal(analyzeAll(without, d10).cycles.at(-1).diagnosis, 'in_progress');
  assert.equal(analyzeAll({ ...without, [d10]: { flow: 'none', r: {} } }, d10).cycles.at(-1).complete, false);
  const withD10 = { ...without, [d10]: { flow: 'none', r: { 1: 1, 4: 1 } } };
  assert.equal(analyzeAll(withD10, d10).cycles.at(-1).complete, true);
  assert.equal(analyzeAll(without, addDays(d10, 1)).cycles.at(-1).complete, true);
});

test('conclusão TDPM exige 2 ciclos e a maioria dos ciclos analisáveis', () => {
  const build = (nP, nNone) => {
    const e = {};
    let o = '2026-01-05';
    for (let i = 0; i < nP + nNone; i++) { fillCycle(e, o, i < nP ? [...FIVE, 22] : []); o = addDays(o, 28); }
    return analyzeAll(e, TODAY);
  };
  const r28 = build(2, 6);
  assert.equal(r28.nPMDD, 2);
  assert.equal(r28.majority, 0.25);
  assert.equal(r28.pmddMinority, true);
  assert.notEqual(r28.status, 'PMDD');
  assert.equal(r28.status, 'MRMD');
  assert.equal(build(2, 2).status, 'MRMD'); // metade não é maioria
  const r21 = build(2, 1);
  assert.equal(r21.status, 'PMDD');
  assert.equal(r21.pmddMinority, false);
  assert.equal(build(2, 0).status, 'PMDD');
  assert.equal(build(1, 1).status, 'none'); // 1 ciclo só não conclui nada
});

test('gráficos: cada data pertence a um único ciclo (ciclos curtos)', () => {
  // dois ciclos de 24 dias: o dia 11 do 1º é o dia −14 do 2º
  const a = '2026-10-01', b = addDays(a, 24);
  const e = { [a]: { flow: 'M' }, [b]: { flow: 'M' } };
  const shared = dateForCycleDay(a, 11);
  assert.equal(shared, dateForCycleDay(b, -14));
  e[shared] = { r: { 1: 6 } };
  const border = dateForCycleDay(b, -7); // pertence só ao ciclo b (dia 18 de a fica fora da faixa)
  e[border] = { r: { 1: 4 } };
  const fn = signalFn(e, 'i:1');
  const prof = Object.fromEntries(averageProfile([a, b], fn).map((p) => [p.cd, p]));
  assert.equal(prof[11].n, 1);
  assert.equal(prof[-14].n, 0);
  assert.equal(prof[-7].n, 1);
  assert.equal(averageProfile([a, b], fn).reduce((s, p) => s + p.n, 0), 2);
  // subconjunto de ciclos: os vizinhos vêm do 3º argumento
  assert.equal(averageProfile([b], fn).find((p) => p.cd === -14).n, 1);
  assert.equal(averageProfile([b], fn, [a, b]).find((p) => p.cd === -14).n, 0);
  // ciclos de 20 dias no mapa (−10..12): dia 12 de a = dia −9 de b → só conta em a
  const b2 = addDays(a, 20);
  const e2 = { [a]: { flow: 'M' }, [b2]: { flow: 'M' }, [dateForCycleDay(a, 12)]: { r: { 1: 6 } } };
  const cell = (html, cd) => html.match(new RegExp(`aria-label="Humor deprimido, dia ${cd}: ([^"]*)"`))[1];
  const one = cycleMap(e2, [b2]); // só o 2º ciclo selecionado: os vizinhos vêm dos próprios registros
  assert.equal(cell(one, '−9'), 'sem registro');
  const both = cycleMap(e2, [a, b2]);
  assert.equal(cell(both, '12'), '6,0');
  assert.equal(cell(both, '−9'), 'sem registro');
});

test('acessibilidade: rótulos do mapa do ciclo e resumo dos gráficos', () => {
  const e = makeDemo(TODAY);
  const res = analyzeAll(e, TODAY);
  const map = cycleMap(e, res.onsets);
  const buttons = map.match(/<button[^>]*>/g);
  assert.equal(buttons.length, 11 * 22);
  assert.ok(buttons.every((b) => /aria-label="[^"]+, dia [−\d]+: [^"]+"/.test(b)), 'toda célula tem aria-label');
  assert.equal(buttons.filter((b) => b.includes('tabindex="0"')).length, 1); // foco itinerante
  assert.match(map, /role="group" aria-label="Mapa do ciclo/);
  const svg = profileChart(averageProfile(res.onsets, signalFn(e, 'core')));
  assert.match(svg, /aria-label="Intensidade média por dia do ciclo\. Média da semana pré-menstrual \(dias −7 a −1\): \d,\d; da semana pós-menstrual \(dias 4 a 10\): \d,\d; pico no dia/);
  assert.match(profileChart(averageProfile([], signalFn({}, 'core'))), /Sem registros\./);
});

test('conteúdo: cartão de crise com links e artigo do C-PASS coerente com o algoritmo', () => {
  assert.match(CRISIS_HTML, /href="tel:188"/);
  assert.match(CRISIS_HTML, /href="tel:192"/);
  assert.match(CRISIS_HTML, /href="https:\/\/cvv\.org\.br"/);
  const art = ARTICLES.find((x) => x.id === 'cpass').html;
  assert.doesNotMatch(art, /30% acima/);
  assert.match(art, /30% da faixa da escala/);
  assert.match(art, /prejuízo/);
  assert.match(art, /não substitui o diagnóstico/);
});
