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
// Um item só é avaliado (cumpre / PME) com pelo menos MIN_ITEM_RATINGS notas dele em cada janela.
// Domínio DSM-5 cumpre se ao menos um item dele cumpre.
// Prejuízo funcional (DSM-5 critério D): algum dos itens 22–24 com gravidade absoluta e duração
//   (nota ≥ 4 em ≥ 2 dias pré-menstruais); não se exige elevação relativa nem remissão.
// Ciclo TDPM: ≥ 5 domínios incluindo ≥ 1 central E prejuízo funcional.
// Ciclo MRMD: ≥ 1 central, sem cumprir o ciclo TDPM (< 5 domínios ou sem prejuízo registrado).
// Conclusão TDPM: pelo menos 2 ciclos TDPM (C-PASS) e mais da metade dos ciclos analisáveis
//   (DSM-5 critério A: "na maioria dos ciclos").

import { ITEMS, DOMAINS, SYMPTOM_IDS } from './data.js?v=5.3';

export const PRE_DAYS = [-7, -6, -5, -4, -3, -2, -1];
export const POST_DAYS = [4, 5, 6, 7, 8, 9, 10];
export const MIN_DAYS_PER_PHASE = 4; // dias avaliados mínimos em cada janela para analisar o ciclo
export const REL_THRESHOLD = 30;
// Notas mínimas do PRÓPRIO item em cada janela para ele poder cumprir critérios. 2 é o menor valor
// defensável: o critério de duração já pede 2 dias pré-menstruais, e a remissão absoluta deixa de
// ser aceita com um único dia pós-menstrual avaliado (check-in interrompido). O mínimo de dias do
// ciclo (MIN_DAYS_PER_PHASE) continua valendo à parte.
export const MIN_ITEM_RATINGS = 2;
export const MIN_CYCLE_LEN = 18; // intervalo mínimo entre inícios de ciclo (igual ao de cycleLengths)
export const MAX_CYCLE_LEN = 60;

// ---------- datas (sempre 'AAAA-MM-DD', aritmética em UTC) ----------
export function toISO(d) {
  return d.toISOString().slice(0, 10);
}
export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
// chave 'AAAA-MM-DD' que é uma data real (dados de backup/nuvem podem trazer chaves corrompidas)
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
function validISO(s) {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return false;
  const d = parseISO(s);
  return !Number.isNaN(d.getTime()) && toISO(d) === s;
}
export function addDays(s, n) {
  const d = parseISO(s);
  d.setUTCDate(d.getUTCDate() + Number(n));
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
// e pelo menos MIN_CYCLE_LEN (18) dias após o início anterior. Escape ('S') não inicia ciclo.
// Desempate: se o início anterior foi um único dia isolado de 'M' (sem 'M' nos 2 dias seguintes)
// e o candidato, mais de 7 e menos de 18 dias depois, tem sangramento sustentado, o candidato
// substitui o anterior (o dia isolado era sangramento intermenstrual). Um 'M' registrado hoje,
// sem início nos 18 dias anteriores, continua valendo como dia 1 no próprio dia.
// Chaves que não são datas válidas são ignoradas.
export function findOnsets(entries) {
  if (!entries || typeof entries !== 'object') return [];
  const isM = (d) => entries[d]?.flow === 'M';
  const sustained = (d) => isM(addDays(d, 1)) || isM(addDays(d, 2));
  const dates = Object.keys(entries).filter((d) => validISO(d) && isM(d)).sort();
  const onsets = [];
  for (const d of dates) {
    if (isM(addDays(d, -1)) || isM(addDays(d, -2))) continue;
    const last = onsets[onsets.length - 1];
    if (last && diffDays(last, d) < MIN_CYCLE_LEN) {
      const prev = onsets[onsets.length - 2];
      if (diffDays(last, d) > 7 && !sustained(last) && sustained(d) && (!prev || diffDays(prev, d) >= MIN_CYCLE_LEN)) onsets[onsets.length - 1] = d;
      continue;
    }
    onsets.push(d);
  }
  return onsets;
}

export function cycleLengths(onsets) {
  const out = [];
  for (let i = 1; i < onsets.length; i++) {
    const len = diffDays(onsets[i - 1], onsets[i]);
    if (len >= MIN_CYCLE_LEN && len <= MAX_CYCLE_LEN) out.push(len);
  }
  return out;
}

// Previsão do próximo início: média dos últimos 6 ciclos observados, senão a duração informada.
// `late` = dias de atraso em relação ao primeiro início esperado (lastOnset + len), 0 se não houver.
// `next` continua sendo a próxima data prevista: após mais de 3 dias de atraso é projetada para frente.
export function predictNextOnset(entries, settings, today) {
  const cfg = settings || {};
  const onsets = findOnsets(entries);
  const lastPeriod = validISO(cfg.lastPeriod) ? cfg.lastPeriod : null;
  let base = onsets[onsets.length - 1] || lastPeriod || null;
  if (base && lastPeriod && lastPeriod > base) base = lastPeriod;
  if (!base) return null;
  const lens = cycleLengths(onsets).slice(-6);
  // duração informada: aceita número ou texto numérico (backup/nuvem), só dentro de 18–60
  const cl = Number(cfg.cycleLen);
  const len = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : cl >= MIN_CYCLE_LEN && cl <= MAX_CYCLE_LEN ? Math.round(cl) : 28;
  let next = addDays(base, len);
  const now = validISO(today) ? today : null;
  const late = now ? Math.max(0, diffDays(next, now)) : 0;
  // se a previsão já passou (mais de 3 dias) sem registro, projeta para frente — por aritmética, sem laço
  if (now && late > 3) next = addDays(base, Math.max(1, Math.ceil((diffDays(base, now) - 3) / len)) * len);
  return { lastOnset: base, next, len, observed: lens.length, late };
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
    const r = validISO(d) ? entries[d]?.r : null;
    if (!r) continue;
    // só notas válidas (1–6), como em ratingsOf: um valor corrompido não pode inflar a amplitude
    for (const id of SYMPTOM_IDS) if (typeof r[id] === 'number' && r[id] <= 6 && r[id] > max) max = r[id];
  }
  return max - 1;
}

function daysRated(entries, dates) {
  return dates.filter((d) => {
    const r = entries[d]?.r;
    return r && SYMPTOM_IDS.some((id) => typeof r[id] === 'number' && r[id] >= 1 && r[id] <= 6);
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
  // mínimo de notas do próprio item em cada janela (ver MIN_ITEM_RATINGS)
  const enough = pre.length >= MIN_ITEM_RATINGS && post.length >= MIN_ITEM_RATINGS;
  const meets = enough && sev && dur && rel && clear;
  // Exacerbação pré-menstrual (PME): piora cíclica relevante, mas sem remissão pós-menstrual
  const pme = enough && sev && dur && rel && !clear;
  return { id, n: { pre: pre.length, post: post.length }, enough, preMax, postMax, nSevere, preMean, postMean, change, pct, sev, dur, rel, clear, meets, pme };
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
  // Prejuízo funcional: gravidade absoluta + duração em algum dos itens 22–24 (dur já implica ≥ 2 notas pré)
  const impairment = [22, 23, 24].some((id) => items[id].sev && items[id].dur);
  // 5+ domínios com central, mas sem prejuízo registrado: não é ciclo TDPM (cai para MRMD, com aviso)
  const noImpairment = sufficient && coreMeets && count >= 5 && !impairment;

  let diagnosis;
  if (!sufficient) diagnosis = 'insufficient';
  else if (coreMeets && count >= 5 && impairment) diagnosis = 'PMDD';
  else if (coreMeets) diagnosis = 'MRMD';
  else if (count > 0) diagnosis = 'physical';
  else diagnosis = 'none';

  return { onset, preDates, postDates, coverage, sufficient, items, domains, coreMeets, corePME, count, impairment, noImpairment, diagnosis };
}

export function analyzeAll(entries, today) {
  const range = scaleRange(entries);
  const onsets = findOnsets(entries);
  const cycles = [];
  for (const onset of onsets) {
    // a janela pré-menstrual precisa ter algum registro; a pós-menstrual precisa já ter terminado ou ter dados
    const c = analyzeCycle(entries, onset, range);
    // o dia 10 só conta como encerrado depois de passar, ou no próprio dia se já tiver notas
    const d10 = dateForCycleDay(onset, 10);
    const postEnded = !today || d10 < today || (d10 === today && SYMPTOM_IDS.some((id) => typeof entries[d10]?.r?.[id] === 'number'));
    c.complete = postEnded;
    if (c.coverage.pre === 0 && c.coverage.post === 0) continue;
    // ciclo cuja janela pós (dias 4–10) ainda não terminou não entra na conclusão: o critério de remissão pode mudar
    if (!postEnded) { c.sufficient = false; c.noImpairment = false; c.diagnosis = 'in_progress'; }
    cycles.push(c);
  }
  const analyzable = cycles.filter((c) => c.sufficient);
  const nPMDD = analyzable.filter((c) => c.diagnosis === 'PMDD').length;
  const nMRMD = analyzable.filter((c) => c.diagnosis === 'MRMD' || c.diagnosis === 'PMDD').length;
  const nPhys = analyzable.filter((c) => c.diagnosis !== 'none').length;
  const nPME = analyzable.filter((c) => c.corePME).length;

  const nNoImpair = analyzable.filter((c) => c.noImpairment).length;
  // "Na maioria dos ciclos" (DSM-5, critério A): proporção de ciclos analisáveis que cumprem TDPM
  const majority = analyzable.length ? nPMDD / analyzable.length : 0;
  // 2+ ciclos TDPM (C-PASS) que não chegam a mais da metade dos analisáveis: não conclui TDPM
  const pmddMinority = nPMDD >= 2 && majority <= 0.5;

  let status;
  if (analyzable.length < 2) status = 'insufficient';
  else if (nPMDD >= 2 && majority > 0.5) status = 'PMDD';
  else if (nMRMD >= 2) status = 'MRMD';
  else if (nPME >= 2) status = 'PME';
  else if (nPhys >= 2) status = 'physical';
  else status = 'none';

  return { range, onsets, cycles, analyzable: analyzable.length, nPMDD, nMRMD, nPME, nPhys, nNoImpair, majority, pmddMinority, status, pmeFlag: nPME >= 2 };
}

export const STATUS_TEXT = {
  insufficient: {
    title: 'Ainda não há ciclos suficientes',
    body: 'O diagnóstico prospectivo exige registros diários de pelo menos 2 ciclos sintomáticos (DSM-5-TR, critério F). Continue registrando todos os dias — inclusive nos dias sem sintomas.',
    tone: 'neutral',
  },
  PMDD: {
    title: 'Padrão compatível com TDPM',
    body: 'Em pelo menos 2 ciclos — e na maioria dos ciclos analisados —, 5 ou mais domínios de sintomas (incluindo ao menos 1 emocional central) pioraram na semana pré-menstrual e remitiram na semana pós-menstrual, com prejuízo no trabalho, nas atividades ou nos relacionamentos, conforme o C-PASS. Leve este relatório a um(a) profissional de saúde para confirmação diagnóstica.',
    tone: 'strong',
  },
  MRMD: {
    title: 'Sintomas emocionais cíclicos (abaixo do limiar de TDPM)',
    body: 'Há pelo menos 1 sintoma emocional central com padrão pré-menstrual em 2 ou mais ciclos, mas sem cumprir todos os critérios de TDPM na maioria dos ciclos analisados (menos de 5 domínios, sem prejuízo funcional registrado ou em poucos ciclos) — quadro descrito como transtorno do humor relacionado à menstruação (MRMD) ou SPM com sintomas emocionais. Vale conversar com um(a) profissional.',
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
  noImpairment: 'Sintomas cíclicos em ≥ 5 domínios, sem prejuízo funcional registrado',
  physical: 'Apenas sintomas não centrais cíclicos',
  none: 'Sem padrão pré-menstrual',
  insufficient: 'Dados insuficientes',
  in_progress: 'Em andamento',
};

// Texto curto da classificação de um ciclo (lista de ciclos, relatório, PDF)
export function cycleDxLabel(c) {
  if (!c) return CYCLE_DX_TEXT.insufficient;
  if (!c.sufficient) return c.diagnosis === 'in_progress' ? CYCLE_DX_TEXT.in_progress : CYCLE_DX_TEXT.insufficient;
  if (c.noImpairment) return CYCLE_DX_TEXT.noImpairment;
  return CYCLE_DX_TEXT[c.diagnosis] || CYCLE_DX_TEXT.none;
}
