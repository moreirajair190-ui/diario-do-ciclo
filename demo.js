// Gera dados fictícios para demonstração (4 ciclos; o perfil padrão é compatível com TDPM, com prejuízo funcional).
import { addDays, diffDays } from './cpass.js?v=5.3';
import { ALL_IDS } from './data.js?v=5.3';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// profile: 'pmdd' | 'pme' | 'none'
export function makeDemo(today, profile = 'pmdd', seed = 7) {
  const rand = rng(seed);
  const lens = [29, 27, 28, 28];
  // inícios de ciclo: o último fica ~14 dias antes de hoje
  const onsets = [];
  let d = addDays(today, -14);
  onsets.unshift(d);
  for (let i = 0; i < 3; i++) {
    d = addDays(d, -lens[i]);
    onsets.unshift(d);
  }
  const start = addDays(onsets[0], -10);
  const entries = {};
  const strong = [1, 2, 4, 5, 6, 7, 8, 10, 11, 13, 16, 19];
  for (let cur = start; cur <= today; cur = addDays(cur, 1)) {
    if (rand() < 0.04) continue; // alguns dias esquecidos, como na vida real
    // distância até o próximo início
    const next = onsets.find((o) => o > cur);
    const prev = [...onsets].reverse().find((o) => o <= cur);
    const toNext = next ? diffDays(cur, next) : 99; // 1 = véspera
    const sinceOnset = prev ? diffDays(prev, cur) + 1 : 99; // 1 = primeiro dia
    let flow = 'none';
    if (sinceOnset >= 1 && sinceOnset <= 5) flow = 'M';
    else if (toNext === 1 && rand() < 0.5) flow = 'S';

    let lvl; // intensidade base 0..1
    if (toNext >= 1 && toNext <= 7) lvl = 0.55 + (7 - toNext) * 0.06;
    else if (sinceOnset >= 1 && sinceOnset <= 3) lvl = 0.6 - sinceOnset * 0.18;
    else lvl = 0.04;
    if (profile === 'none') lvl = 0.15;

    const r = {};
    for (const id of ALL_IDS) {
      const weight = strong.includes(id) ? 1 : 0.45;
      // 'pme': todos os sintomas emocionais centrais (itens 1–8) persistem depois da menstruação (sem remissão)
      let base = profile === 'pme' && id <= 8 ? 0.5 : 0;
      let v = 1 + Math.round(5 * Math.min(1, base + lvl * weight) + (rand() - 0.5) * 1.2);
      if (id >= 22) v = 1 + Math.round(5 * Math.min(1, base + lvl * 0.9) + (rand() - 0.5));
      r[id] = Math.max(1, Math.min(6, v));
    }
    const tags = [];
    const hi = lvl > 0.4;
    if (rand() < (hi ? 0.6 : 0.12)) tags.push('sono_ruim');
    if (rand() < (hi ? 0.5 : 0.15)) tags.push('estresse');
    if (rand() < (hi ? 0.45 : 0.3)) tags.push('cafeina');
    if (rand() < (hi ? 0.1 : 0.35)) tags.push('exercicio');
    entries[cur] = { flow, r, note: '', tags };
  }
  return entries;
}
