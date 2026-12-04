// Gráficos em SVG (sem dependências externas)
import { PRE_DAYS, POST_DAYS, dateForCycleDay, addDays, cycleDayFrom, parseISO } from './cpass.js';
import { ITEMS, ALL_IDS, itemById } from './data.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtShort(iso) {
  const d = parseISO(iso);
  return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

// Funções de valor diário para um "sinal" selecionado
export function signalFn(entries, signal) {
  if (signal === 'core') {
    return (d) => {
      const r = entries[d]?.r;
      if (!r) return null;
      const v = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => r[i]).filter((x) => typeof x === 'number');
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
  }
  if (signal.startsWith('d:')) {
    const key = signal.slice(2);
    const ids = ITEMS.filter((i) => i.domain === key).map((i) => i.id);
    return (d) => {
      const r = entries[d]?.r;
      if (!r) return null;
      const v = ids.map((i) => r[i]).filter((x) => typeof x === 'number');
      return v.length ? Math.max(...v) : null;
    };
  }
  const id = Number(signal.slice(2));
  return (d) => {
    const v = entries[d]?.r?.[id];
    return typeof v === 'number' ? v : null;
  };
}

// Painel no estilo da figura do C-PASS (Eisenlohr-Moul et al., 2017, Fig. 1B)
export function cpassPanel(entries, onset, valueFn, { title = '', subtitle = '', met = null } = {}) {
  const W = 340, H = 190, L = 28, R = 8, T = title ? 34 : 12, B = 26;
  const slots = 15; // 7 pré + 1 separador + 7 pós
  const cw = (W - L - R) / slots;
  const y = (v) => T + (H - T - B) * (1 - (v - 1) / 5);
  const xSlot = (i) => L + cw * i + cw / 2;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
  if (title) {
    s += `<text class="title" x="${L}" y="14">${esc(title)}</text>`;
    if (subtitle) s += `<text x="${L}" y="28">${esc(subtitle)}</text>`;
    if (met != null) {
      const color = met ? 'var(--primary)' : 'var(--muted)';
      s += `<text x="${W - R}" y="14" text-anchor="end" style="fill:${color};font-weight:700">${met ? 'cumpre critérios' : 'não cumpre'}</text>`;
    }
  }
  // faixa de relevância clínica (≥ 4)
  s += `<rect x="${L}" y="${y(6)}" width="${W - L - R}" height="${y(4) - y(6)}" fill="var(--primary-soft)" opacity="0.8"/>`;
  for (let v = 1; v <= 6; v++) s += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${y(4)}" y2="${y(4)}" stroke="var(--primary)" stroke-dasharray="6 4" stroke-width="1.2"/>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${y(3)}" y2="${y(3)}" stroke="var(--post-ink)" stroke-dasharray="2 3" stroke-width="1.2"/>`;
  // separador (menstruação)
  const sx = L + cw * 7 + cw / 2;
  s += `<line x1="${sx}" x2="${sx}" y1="${T}" y2="${H - B}" stroke="var(--menses)" stroke-width="2"/>`;
  s += `<text x="${L + cw * 3.5}" y="${H - 2}" text-anchor="middle">pré-menstrual</text>`;
  s += `<text x="${L + cw * 11.5}" y="${H - 2}" text-anchor="middle">pós-menstrual</text>`;

  const series = [
    PRE_DAYS.map((cd, i) => ({ i, cd })),
    POST_DAYS.map((cd, i) => ({ i: i + 8, cd })),
  ];
  for (const seg of series) {
    let path = '';
    let pen = false; // false = próximo ponto começa novo trecho (após dia sem registro)
    let dots = '';
    for (const p of seg) {
      const v = valueFn(dateForCycleDay(onset, p.cd));
      s += `<text x="${xSlot(p.i)}" y="${H - B + 12}" text-anchor="middle" style="font-size:9px">${p.cd}</text>`;
      if (v == null) { pen = false; continue; }
      path += `${pen ? 'L' : 'M'}${xSlot(p.i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
      dots += `<circle cx="${xSlot(p.i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="var(--text)"/>`;
    }
    if (path) s += `<path d="${path.trim()}" fill="none" stroke="var(--text)" stroke-width="1.6"/>`;
    s += dots;
  }
  s += '</svg>';
  return s;
}

export const CHART_LEGEND = `<div class="legend">
  <span><i style="background:var(--primary-soft);border-top:2px dashed var(--primary)"></i>≥ 4: relevância clínica</span>
  <span><i style="border-top:2px dotted var(--post-ink)"></i>≤ 3: limiar de remissão</span>
  <span><i style="background:var(--menses)"></i>início da menstruação</span>
</div>`;

// Mapa diário (equivalente digital do diário em papel do DRSP — Fig. 1A do C-PASS)
export function heatmap(entries, from, to, onsets = []) {
  const onsetSet = new Set(onsets);
  let h = '<div class="heat-wrap"><table class="heat"><thead><tr><th></th><th class="vert">Menstruação</th>';
  for (const id of ALL_IDS) h += `<th class="vert" title="${esc(itemById[id].text)}">${esc(itemById[id].code)} ${esc(itemById[id].short)}</th>`;
  h += '</tr></thead><tbody>';
  const sortedOnsets = [...onsets].sort();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const e = entries[d];
    const next = sortedOnsets.find((o) => o > d);
    const prev = [...sortedOnsets].reverse().find((o) => o <= d);
    let cdLabel = '';
    if (next && cycleDayFrom(next, d) >= -7) cdLabel = String(cycleDayFrom(next, d));
    else if (prev) cdLabel = String(cycleDayFrom(prev, d));
    h += `<tr class="${onsetSet.has(d) ? 'onset' : ''}"><td class="lbl">${fmtShort(d)} <span style="opacity:.6">${cdLabel}</span></td>`;
    const f = e?.flow;
    h += `<td class="${f === 'M' ? 'fM' : f === 'S' ? 'fS' : 's1'}" title="${f === 'M' ? 'Menstruação' : f === 'S' ? 'Escape' : ''}"></td>`;
    for (const id of ALL_IDS) {
      const v = e?.r?.[id];
      h += `<td class="s${typeof v === 'number' ? v : 0}" title="${fmtShort(d)} · ${esc(itemById[id].short)}: ${v ?? '—'}"></td>`;
    }
    h += '</tr>';
  }
  h += '</tbody></table></div>';
  return h;
}

// Anel do ciclo para o cartão "Hoje"
export function cycleRing(cd, len) {
  const R = 36, C = 2 * Math.PI * R;
  const frac = cd && len ? Math.min(1, Math.max(0, (cd - 1) / len)) : 0;
  const preStart = len ? (len - 7) / len : 0;
  return `<svg class="ring" viewBox="0 0 84 84">
    <circle cx="42" cy="42" r="${R}" fill="none" stroke="var(--surface-2)" stroke-width="8"/>
    <circle cx="42" cy="42" r="${R}" fill="none" stroke="var(--pre)" stroke-width="8" stroke-dasharray="${C * (7 / (len || 28))} ${C}" stroke-dashoffset="${-C * preStart}" transform="rotate(-90 42 42)"/>
    <circle cx="42" cy="42" r="${R}" fill="none" stroke="var(--menses)" stroke-width="8" stroke-dasharray="${C * (5 / (len || 28))} ${C}" transform="rotate(-90 42 42)"/>
    <circle cx="${42 + R * Math.sin(2 * Math.PI * frac)}" cy="${42 - R * Math.cos(2 * Math.PI * frac)}" r="6" fill="var(--primary)" stroke="var(--surface)" stroke-width="2"/>
    <text x="42" y="40" text-anchor="middle" style="font-size:20px;font-weight:700;fill:var(--text)">${cd ?? '–'}</text>
    <text x="42" y="56" text-anchor="middle" style="font-size:9px;fill:var(--muted)">dia do ciclo</text>
  </svg>`;
}
