// Implementação do C-PASS (Carolina Premenstrual Assessment Scoring System)
// Eisenlohr-Moul TA et al. Am J Psychiatry. 2017;174(1):51–59.
// Planilha oficial: med.unc.edu/psych/wmd (C-PASS Worksheet).
//
// Fase pré-menstrual: dias −7 a −1 (dia −1 = véspera da menstruação)
// Fase pós-menstrual: dias 4 a 10 (dia 1 = início do fluxo)
// Para cada item do DRSP, em cada ciclo:
//   1. Gravidade absoluta: máximo pré-menstrual ≥ 4
//   2. Duração: ≥ 2 dias pré-menstruais com nota ≥ 4
//   3. Elevação relativa: (média pré − média pós) / (maior nota da paciente − 1) ≥ 30%
//   4. Remissão absoluta: máximo pós-menstrual ≤ 3
// Domínio DSM-5 cumpre se ao menos um item dele cumpre.
// Ciclo TDPM: ≥ 5 domínios incluindo ≥ 1 central. Ciclo MRMD: ≥ 1 central, < 5 domínios.
// Diagnóstico exige pelo menos 2 ciclos sintomáticos.

import { ITEMS, DOMAINS, SYMPTOM_IDS } from './data.js';

export const PRE_DAYS = [-7, -6, -5, -4, -3, -2, -1];
export const POST_DAYS = [4, 5, 6, 7, 8, 9, 10];
export const MIN_DAYS_PER_PHASE = 4; // dias avaliados mínimos em cada janela para analisar o ciclo
export const REL_THRESHOLD = 30;

// ---------- datas (sempre 'AAAA-MM-DD', aritmética em UTC) ----------
export function toISO(d) {
  return d.toISOString().slice(0, 10);
}
export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function addDays(s, n) {
  const d = parseISO(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}
export function diffDays(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}
export function todayISO(now = new Date()) {
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}
// dia do ciclo a partir do início do fluxo (dia 1); dias antes de um início são negativos (sem dia 0)
export function cycleDayFrom(onset, date) {
  const d = diffDays(onset, date);
  return d >= 0 ? d + 1 : d;
}
export function dateForCycleDay(onset, cd) {
  return addDays(onset, cd > 0 ? cd - 1 : cd);
}

// ---------- menstruação ----------
// Início de ciclo = dia com fluxo 'M' sem fluxo 'M' nos 2 dias anteriores
// e pelo menos 14 dias após o início anterior. Escape ('S') não inicia ciclo.
export function findOnsets(entries) {
  const dates = Object.keys(entries).filter((d) => entries[d]?.flow === 'M').sort();
  const onsets = [];
  for (const d of dates) {
    const p1 = entries[addDays(d, -1)]?.flow === 'M';
    const p2 = entries[addDays(d, -2)]?.flow === 'M';
    if (p1 || p2) continue;
    const last = onsets[onsets.length - 1];
    if (last && diffDays(last, d) < 14) continue;
    onsets.push(d);
  }
  return onsets;
}

export function cycleLengths(onsets) {
  const out = [];
  for (let i = 1; i < onsets.length; i++) {
    const len = diffDays(onsets[i - 1], onsets[i]);
    if (len >= 18 && len <= 60) out.push(len);
  }
  return out;
}

// Previsão do próximo início: média dos últimos 6 ciclos observados, senão a duração informada.
export function predictNextOnset(entries, settings, today) {
  const onsets = findOnsets(entries);
  let base = onsets[onsets.length - 1] || settings.lastPeriod || null;
  if (base && settings.lastPeriod && settings.lastPeriod > base) base = settings.lastPeriod;
  if (!base) return null;
  const lens = cycleLengths(onsets).slice(-6);
  const len = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : settings.cycleLen || 28;
  let next = addDays(base, len);
  // se a previsão já passou sem registro, projeta para frente
  let guard = 0;
  while (today && next < addDays(today, -3) && guard++ < 24) next = addDays(next, len);
  return { lastOnset: base, next, len, observed: lens.length };
}

// ---------- C-PASS ----------
function ratingsOf(entries, dates, id) {
  const out = [];
  for (const d of dates) {
    const v = entries[d]?.r?.[id];
    if (typeof v === 'number' && v >= 1 && v <= 6) out.push(v);
  }
  return out;
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

// "Amplitude da escala usada" = maior nota em TODAS as respostas do DRSP (itens 1–21) − 1
export function scaleRange(entries) {
  let max = 1;
  for (const d in entries) {
    const r = entries[d]?.r;
    if (!r) continue;
    for (const id of SYMPTOM_IDS) if (typeof r[id] === 'number' && r[id] > max) max = r[id];
  }
  return max - 1;
}

function daysRated(entries, dates) {
  return dates.filter((d) => {
    const r = entries[d]?.r;
    return r && SYMPTOM_IDS.some((id) => typeof r[id] === 'number');
  }).length;
}

export function analyzeItem(entries, preDates, postDates, id, range) {
  const pre = ratingsOf(entries, preDates, id);
  const post = ratingsOf(entries, postDates, id);
  const preMax = pre.length ? Math.max(...pre) : null;
  const postMax = post.length ? Math.max(...post) : null;
  const nSevere = pre.filter((v) => v >= 4).length;
  const preMean = mean(pre);
  const postMean = mean(post);
  const change = preMean != null && postMean != null ? preMean - postMean : null;
  const pct = change != null && range > 0 ? (change / range) * 100 : change != null ? 0 : null;
  const sev = preMax != null && preMax >= 4;
  const dur = nSevere >= 2;
  const rel = pct != null && pct >= REL_THRESHOLD;
  const clear = postMax != null && postMax <= 3;
  const meets = sev && dur && rel && clear;
  // Exacerbação pré-menstrual (PME): piora cíclica relevante, mas sem remissão pós-menstrual
  const pme = sev && dur && rel && postMax != null && !clear;
  return { id, n: { pre: pre.length, post: post.length }, preMax, postMax, nSevere, preMean, postMean, change, pct, sev, dur, rel, clear, meets, pme };
}

export function analyzeCycle(entries, onset, range) {
  const preDates = PRE_DAYS.map((cd) => dateForCycleDay(onset, cd));
  const postDates = POST_DAYS.map((cd) => dateForCycleDay(onset, cd));
  const coverage = { pre: daysRated(entries, preDates), post: daysRated(entries, postDates) };
  const sufficient = coverage.pre >= MIN_DAYS_PER_PHASE && coverage.post >= MIN_DAYS_PER_PHASE;
  const items = {};
  for (const it of ITEMS) items[it.id] = analyzeItem(entries, preDates, postDates, it.id, range);

  const domains = {};
  for (const dm of DOMAINS) {
    const its = ITEMS.filter((i) => i.domain === dm.key).map((i) => items[i.id]);
    domains[dm.key] = { meets: its.some((x) => x.meets), pme: its.some((x) => x.pme) && !its.some((x) => x.meets) };
  }
  const coreMeets = DOMAINS.some((d) => d.core && domains[d.key].meets);
  const corePME = DOMAINS.some((d) => d.core && domains[d.key].pme);
  const count = DOMAINS.filter((d) => domains[d.key].meets).length;
  const impairment = [22, 23, 24].some((id) => items[id].sev && items[id].rel);

  let diagnosis;
  if (!sufficient) diagnosis = 'insufficient';
  else if (coreMeets && count >= 5) diagnosis = 'PMDD';
  else if (coreMeets) diagnosis = 'MRMD';
  else if (count > 0) diagnosis = 'physical';
  else diagnosis = 'none';

  return { onset, preDates, postDates, coverage, sufficient, items, domains, coreMeets, corePME, count, impairment, diagnosis };
}

export function analyzeAll(entries, today) {
  const range = scaleRange(entries);
  const onsets = findOnsets(entries);
  const cycles = [];
  for (const onset of onsets) {
    // a janela pré-menstrual precisa ter algum registro; a pós-menstrual precisa já ter terminado ou ter dados
    const c = analyzeCycle(entries, onset, range);
    const postEnded = !today || dateForCycleDay(onset, 10) <= today;
    c.complete = postEnded;
    if (c.coverage.pre === 0 && c.coverage.post === 0) continue;
    // ciclo cuja janela pós (dias 4–10) ainda não terminou não entra na conclusão: o critério de remissão pode mudar
    if (!postEnded) { c.sufficient = false; c.diagnosis = 'in_progress'; }
    cycles.push(c);
  }
  const analyzable = cycles.filter((c) => c.sufficient);
  const nPMDD = analyzable.filter((c) => c.diagnosis === 'PMDD').length;
  const nMRMD = analyzable.filter((c) => c.diagnosis === 'MRMD' || c.diagnosis === 'PMDD').length;
  const nPhys = analyzable.filter((c) => c.diagnosis !== 'none').length;
  const nPME = analyzable.filter((c) => c.corePME).length;

  let status;
  if (analyzable.length < 2) status = 'insufficient';
  else if (nPMDD >= 2) status = 'PMDD';
  else if (nMRMD >= 2) status = 'MRMD';
  else if (nPME >= 2) status = 'PME';
  else if (nPhys >= 2) status = 'physical';
  else status = 'none';

  // Para "majority of cycles" (DSM-5): proporção de ciclos analisáveis que cumprem
  const majority = analyzable.length ? nPMDD / analyzable.length : 0;
  return { range, onsets, cycles, analyzable: analyzable.length, nPMDD, nMRMD, nPME, nPhys, majority, status, pmeFlag: nPME >= 2 };
}

export const STATUS_TEXT = {
  insufficient: {
    title: 'Ainda não há ciclos suficientes',
    body: 'O diagnóstico prospectivo exige registros diários de pelo menos 2 ciclos sintomáticos (DSM-5-TR, critério F). Continue registrando todos os dias — inclusive nos dias sem sintomas.',
    tone: 'neutral',
  },
  PMDD: {
    title: 'Padrão compatível com TDPM',
    body: 'Em pelo menos 2 ciclos, 5 ou mais domínios de sintomas (incluindo ao menos 1 emocional central) pioraram na semana pré-menstrual e remitiram na semana pós-menstrual, conforme o C-PASS. Leve este relatório a um(a) profissional de saúde para confirmação diagnóstica.',
    tone: 'strong',
  },
  MRMD: {
    title: 'Sintomas emocionais cíclicos (abaixo do limiar de TDPM)',
    body: 'Há pelo menos 1 sintoma emocional central com padrão pré-menstrual em 2 ou mais ciclos, mas menos de 5 domínios — quadro descrito como transtorno do humor relacionado à menstruação (MRMD) ou SPM com sintomas emocionais. Vale conversar com um(a) profissional.',
    tone: 'mid',
  },
  PME: {
    title: 'Possível exacerbação pré-menstrual',
    body: 'Sintomas emocionais pioram antes da menstruação, mas continuam presentes na semana pós-menstrual. Esse padrão pode indicar piora pré-menstrual de outra condição (por exemplo, depressão ou ansiedade) e merece avaliação profissional.',
    tone: 'mid',
  },
  physical: {
    title: 'Sintomas cíclicos sem componente emocional central',
    body: 'Alguns sintomas (por exemplo, físicos ou de sono/apetite) seguem o ciclo, sem cumprir critérios para os sintomas emocionais centrais do TDPM.',
    tone: 'soft',
  },
  none: {
    title: 'Sem padrão pré-menstrual consistente',
    body: 'Nos ciclos analisados, os sintomas não mostraram o padrão de piora pré-menstrual com remissão pós-menstrual exigido pelos critérios. Se você sofre com sintomas, converse com um(a) profissional mesmo assim.',
    tone: 'soft',
  },
};

export const CYCLE_DX_TEXT = {
  PMDD: 'Ciclo compatível com TDPM',
  MRMD: 'Sintoma emocional cíclico (< 5 domínios)',
  physical: 'Apenas sintomas não centrais cíclicos',
  none: 'Sem padrão pré-menstrual',
  insufficient: 'Dados insuficientes',
  in_progress: 'Em andamento',
};
