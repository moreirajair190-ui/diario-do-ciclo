// Gráficos em SVG/HTML, sem dependências externas.
import { PRE_DAYS, POST_DAYS, dateForCycleDay, addDays, cycleDayFrom, parseISO } from './cpass.js?v=4';
import { ITEMS, ALL_IDS, itemById, DOMAINS } from './data.js?v=4';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function fmtShort(iso) {
  const d = parseISO(iso);
  return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
let uid = 0;
const nid = (p) => `${p}${++uid}`;

// ---------- sinais (o que plotar) ----------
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
    const ids = ITEMS.filter((i) => i.domain === signal.slice(2)).map((i) => i.id);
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

// Curva suave (Catmull-Rom → Bézier), quebrando nos dias sem registro
function smoothSegments(pts) {
  const segs = [];
  let cur = [];
  for (const p of pts) {
    if (p.y == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(p);
  }
  if (cur.length) segs.push(cur);
  return segs.map((s) => {
    if (s.length === 1) return { d: `M${s[0].x},${s[0].y}`, s };
    let d = `M${s[0].x.toFixed(1)},${s[0].y.toFixed(1)}`;
    for (let i = 0; i < s.length - 1; i++) {
      const p0 = s[i - 1] || s[i], p1 = s[i], p2 = s[i + 1], p3 = s[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
    }
    return { d, s };
  });
}

// ---------- painel C-PASS de um ciclo ----------
export function cpassPanel(entries, onset, valueFn, { title = '', subtitle = '', met = null, chips = '' } = {}) {
  const W = 340, H = 186, L = 26, R = 10, T = 12, B = 30;
  const slots = 15, cw = (W - L - R) / slots;
  const y = (v) => T + (H - T - B) * (1 - (v - 1) / 5);
  const x = (i) => L + cw * i + cw / 2;
  const g = nid('g');
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--tide)" stop-opacity=".35"/><stop offset="1" stop-color="var(--tide)" stop-opacity="0"/></linearGradient></defs>
    <rect x="${L}" y="${T}" width="${cw * 7}" height="${H - T - B}" rx="8" fill="var(--tide-soft)"/>
    <rect x="${L + cw * 8}" y="${T}" width="${cw * 7}" height="${H - T - B}" rx="8" fill="var(--foam-soft)"/>`;
  for (let v = 1; v <= 6; v++) s += `<text x="${L - 9}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${y(4)}" y2="${y(4)}" class="th-sev"/><line x1="${L}" x2="${W - R}" y1="${y(3)}" y2="${y(3)}" class="th-clear"/>`;
  s += `<line x1="${x(7)}" x2="${x(7)}" y1="${T + 4}" y2="${H - B - 4}" stroke="var(--coral)" stroke-width="2.5" stroke-linecap="round"/>`;
  s += `<circle cx="${x(7)}" cy="${T + 4}" r="4" fill="var(--coral)"/>`;
  const pre = PRE_DAYS.map((cd, i) => ({ x: x(i), y: (() => { const v = valueFn(dateForCycleDay(onset, cd)); return v == null ? null : y(v); })(), cd }));
  const post = POST_DAYS.map((cd, i) => ({ x: x(i + 8), y: (() => { const v = valueFn(dateForCycleDay(onset, cd)); return v == null ? null : y(v); })(), cd }));
  for (const [arr, color] of [[pre, 'var(--tide)'], [post, 'var(--foam)']]) {
    for (const seg of smoothSegments(arr)) {
      if (seg.s.length > 1) {
        const last = seg.s[seg.s.length - 1], first = seg.s[0];
        s += `<path d="${seg.d} L${last.x},${H - B} L${first.x},${H - B} Z" fill="url(#${g})" opacity="${color.includes('foam') ? 0.5 : 1}"/>`;
      }
      s += `<path d="${seg.d}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" class="draw" pathLength="1"/>`;
    }
    for (const p of arr) {
      s += `<text x="${p.x}" y="${H - B + 13}" text-anchor="middle" class="ax sm">${p.cd}</text>`;
      if (p.y != null) s += `<circle cx="${p.x}" cy="${p.y}" r="3.2" fill="var(--surface)" stroke="${color}" stroke-width="2" class="pop"/>`;
    }
  }
  s += `<text x="${L + cw * 3.5}" y="${H - 4}" text-anchor="middle" class="ax">semana pré</text><text x="${L + cw * 11.5}" y="${H - 4}" text-anchor="middle" class="ax">semana pós</text></svg>`;
  const badge = met == null ? '' : `<span class="badge ${met ? 'ok' : ''}">${met ? 'Cumpre critérios' : 'Não cumpre'}</span>`;
  return `<figure class="panel"><figcaption><div><b>${esc(title)}</b>${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</div>${badge}</figcaption>${chips}${s}</figure>`;
}

export const CHART_LEGEND = `<div class="legend">
  <span><i class="lg-line" style="--c:var(--tide)"></i>semana pré-menstrual</span>
  <span><i class="lg-line" style="--c:var(--foam)"></i>semana pós-menstrual</span>
  <span><i class="lg-dash"></i>4 = relevante</span>
  <span><i class="lg-dot"></i>3 = limite da remissão</span>
</div>`;

// ---------- perfil médio por dia do ciclo ----------
const PROFILE_DAYS = [];
for (let cd = -14; cd <= 12; cd++) if (cd !== 0) PROFILE_DAYS.push(cd);

export function averageProfile(onsets, valueFn) {
  return PROFILE_DAYS.map((cd) => {
    const vals = onsets.map((o) => valueFn(dateForCycleDay(o, cd))).filter((v) => v != null);
    return { cd, mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, n: vals.length };
  });
}

function profileFrame(W, H, L, R, T, B, xOf, y) {
  let s = '';
  const band = (a, b, fill) => { s += `<rect x="${xOf(a) - 5}" y="${T}" width="${xOf(b) - xOf(a) + 10}" height="${H - T - B}" rx="6" fill="${fill}"/>`; };
  band(-7, -1, 'var(--tide-soft)');
  band(1, 5, 'var(--coral-soft)');
  band(4, 10, 'var(--foam-soft)');
  for (let v = 1; v <= 6; v++) s += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${y(4)}" y2="${y(4)}" class="th-sev"/>`;
  for (const cd of [-14, -7, -1, 1, 4, 10]) s += `<text x="${xOf(cd)}" y="${H - B + 14}" text-anchor="middle" class="ax">${cd}</text>`;
  s += `<text x="${(xOf(-7) + xOf(-1)) / 2}" y="${T + 13}" text-anchor="middle" class="ax strong" style="fill:var(--tide-ink)">pré</text>`;
  s += `<text x="${(xOf(1) + xOf(3)) / 2}" y="${T + 13}" text-anchor="middle" class="ax strong" style="fill:var(--coral)">fluxo</text>`;
  s += `<text x="${(xOf(6) + xOf(10)) / 2}" y="${T + 13}" text-anchor="middle" class="ax strong" style="fill:var(--foam-ink)">pós</text>`;
  return s;
}

export function profileChart(profile) {
  const W = 340, H = 200, L = 24, R = 10, T = 8, B = 26;
  const idx = (cd) => PROFILE_DAYS.indexOf(cd);
  const xOf = (cd) => L + ((W - L - R) * idx(cd)) / (PROFILE_DAYS.length - 1);
  const y = (v) => T + 18 + (H - T - B - 18) * (1 - (v - 1) / 5);
  const g = nid('pg');
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Intensidade média por dia do ciclo">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".38"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs>`;
  s += profileFrame(W, H, L, R, T, B, xOf, y);
  const pts = profile.map((p) => ({ x: xOf(p.cd), y: p.mean == null ? null : y(p.mean) }));
  for (const seg of smoothSegments(pts)) {
    if (seg.s.length > 1) s += `<path d="${seg.d} L${seg.s[seg.s.length - 1].x},${H - B} L${seg.s[0].x},${H - B} Z" fill="url(#${g})" class="fade-in"/>`;
    s += `<path d="${seg.d}" fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round" class="draw" pathLength="1"/>`;
  }
  const peak = profile.filter((p) => p.mean != null).sort((a, b) => b.mean - a.mean)[0];
  if (peak) s += `<circle cx="${xOf(peak.cd)}" cy="${y(peak.mean)}" r="5" fill="var(--primary)" stroke="var(--surface)" stroke-width="2.5" class="pop"/>`;
  s += scrubLayer(profile.filter((p) => p.mean != null).map((p) => [xOf(p.cd), y(p.mean), `Dia ${p.cd > 0 ? p.cd : p.cd}`, p.mean]), T, H - B);
  return s.replace('<svg class="chart"', `<svg class="chart scrub"`) + '</svg>';
}

// Sobreposição de ciclos (cada ciclo uma linha; média em destaque)
export function overlayChart(onsets, valueFn) {
  const W = 340, H = 200, L = 24, R = 10, T = 8, B = 26;
  const idx = (cd) => PROFILE_DAYS.indexOf(cd);
  const xOf = (cd) => L + ((W - L - R) * idx(cd)) / (PROFILE_DAYS.length - 1);
  const y = (v) => T + 18 + (H - T - B - 18) * (1 - (v - 1) / 5);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ciclos sobrepostos">` + profileFrame(W, H, L, R, T, B, xOf, y);
  onsets.forEach((o, k) => {
    const pts = PROFILE_DAYS.map((cd) => { const v = valueFn(dateForCycleDay(o, cd)); return { x: xOf(cd), y: v == null ? null : y(v) }; });
    const op = 0.25 + (0.45 * (k + 1)) / onsets.length;
    for (const seg of smoothSegments(pts)) s += `<path d="${seg.d}" fill="none" stroke="var(--muted)" stroke-opacity="${op.toFixed(2)}" stroke-width="1.6" class="draw" pathLength="1"/>`;
  });
  const avg = averageProfile(onsets, valueFn).map((p) => ({ x: xOf(p.cd), y: p.mean == null ? null : y(p.mean) }));
  for (const seg of smoothSegments(avg)) s += `<path d="${seg.d}" fill="none" stroke="var(--tide)" stroke-width="3.2" stroke-linecap="round" class="draw slow" pathLength="1"/>`;
  const am = averageProfile(onsets, valueFn).filter((p) => p.mean != null);
  s += scrubLayer(am.map((p) => [xOf(p.cd), y(p.mean), `Dia ${p.cd} · média`, p.mean]), T, H - B);
  return s.replace('<svg class="chart"', `<svg class="chart scrub"`) + '</svg>';
}

// ---------- barras pré × pós por domínio ----------
export function domainBars(rows) {
  return `<div class="dbars">${rows.map((r, i) => {
    const w = (v) => (v == null ? 0 : ((v - 1) / 5) * 100);
    return `<div class="dbar" style="--i:${i}">
      <div class="dbar-head"><span>${esc(r.name)}${r.core ? ' <em>central</em>' : ''}</span>${r.met ? `<span class="badge ok sm">${r.met}</span>` : ''}</div>
      <div class="dbar-track"><i class="pre" style="--w:${w(r.pre).toFixed(1)}%"></i><b>${r.pre == null ? '—' : r.pre.toFixed(1).replace('.', ',')}</b></div>
      <div class="dbar-track"><i class="post" style="--w:${w(r.post).toFixed(1)}%"></i><b>${r.post == null ? '—' : r.post.toFixed(1).replace('.', ',')}</b></div>
    </div>`;
  }).join('')}</div>`;
}

// ---------- mapa diário (diário de papel digital) ----------
export function heatmap(entries, from, to, onsets = []) {
  const onsetSet = new Set(onsets);
  const sorted = [...onsets].sort();
  let h = '<div class="heat-wrap"><table class="heat"><thead><tr><th></th><th class="vert">Fluxo</th>';
  for (const id of ALL_IDS) h += `<th class="vert" title="${esc(itemById[id].text)}">${esc(itemById[id].short)}</th>`;
  h += '</tr></thead><tbody>';
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const e = entries[d];
    const next = sorted.find((o) => o > d);
    const prev = [...sorted].reverse().find((o) => o <= d);
    let cd = '';
    if (next && cycleDayFrom(next, d) >= -7) cd = cycleDayFrom(next, d);
    else if (prev) cd = cycleDayFrom(prev, d);
    h += `<tr class="${onsetSet.has(d) ? 'onset' : ''}"><td class="lbl">${fmtShort(d)}<span>${cd}</span></td>`;
    const f = e?.flow;
    h += `<td class="${f === 'M' ? 'fM' : f === 'S' ? 'fS' : 'f0'}"></td>`;
    for (const id of ALL_IDS) {
      const v = e?.r?.[id];
      h += `<td class="h${typeof v === 'number' ? v : 0}" title="${fmtShort(d)} · ${esc(itemById[id].short)}: ${v ?? '—'}"></td>`;
    }
    h += '</tr>';
  }
  return h + '</tbody></table></div>';
}

export const HEAT_LEGEND = `<div class="legend">${[1, 2, 3, 4, 5, 6].map((v) => `<span><i class="sw h${v}"></i>${v}</span>`).join('')}<span><i class="sw fM"></i>menstruação</span><span>nº ao lado da data = dia do ciclo</span></div>`;

// ---------- anel do ciclo ----------
export function cycleRing(cd, len, periodLen = 5) {
  const S = 260, C = S / 2, R = 104, SW = 18;
  const L = Math.max(len || 28, 18);
  const ang = (day) => (day / L) * 360 - 90; // dia 0 no topo
  const pt = (a, r = R) => [C + r * Math.cos((a * Math.PI) / 180), C + r * Math.sin((a * Math.PI) / 180)];
  const arc = (d0, d1, color, cls = '') => {
    const a0 = ang(d0) + 1.6, a1 = ang(d1) - 1.6;
    if (a1 <= a0) return '';
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${SW}" stroke-linecap="round" class="${cls}" pathLength="1"/>`;
  };
  let s = `<svg class="ring" viewBox="0 0 ${S} ${S}" aria-hidden="true">
    <circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="var(--surface-2)" stroke-width="${SW}"/>`;
  s += arc(0, Math.min(periodLen, L), 'var(--coral)', 'draw');
  s += arc(Math.min(periodLen, L), L - 7, 'var(--ring-mid)', 'draw');
  s += arc(L - 7, L, 'var(--tide)', 'draw');
  for (let k = 0; k < L; k++) {
    const [x, y] = pt(ang(k + 0.5), R - SW / 2 - 9);
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k + 1 === cd ? 0 : 1.3}" fill="var(--line)"/>`;
  }
  if (cd && cd > 0) {
    const [mx, my] = pt(ang(Math.min(cd, L) - 0.5));
    s += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="17" fill="var(--primary)" opacity=".18" class="pulse"/>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="12" fill="var(--surface)" stroke="var(--primary)" stroke-width="4" class="pop"/>`;
  }
  return s + '</svg>';
}

// Camada de "toque para ver o valor" (lida por app.js)
function scrubLayer(pts, top, bottom) {
  const data = esc(JSON.stringify(pts.map(([x, y, l, v]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, l, Math.round(v * 10) / 10])));
  return `<g class="scrub-g" data-pts="${data}" style="opacity:0"><line class="scrub-line" x1="0" x2="0" y1="${top}" y2="${bottom}"/><circle class="scrub-dot" r="5.5"/>
    <g class="scrub-tip"><rect rx="8" height="34" width="86" x="-43" y="-46"/><text class="t1" y="-32" text-anchor="middle"></text><text class="t2" y="-18" text-anchor="middle"></text></g></g>`;
}

// ---------- mapa do ciclo: grupos de sintomas × dia do ciclo ----------
const SHORT = { lab: 'Labilidade', irr: 'Irritação', dep: 'Tristeza', anx: 'Ansiedade', int: 'Interesse', conc: 'Concentração', leth: 'Energia', app: 'Apetite', sleep: 'Sono', over: 'Sobrecarga', phys: 'Físicos' };
const MAP_DAYS = [];
for (let cd = -10; cd <= 12; cd++) if (cd !== 0) MAP_DAYS.push(cd);
export function cycleMap(entries, onsets) {
  const fmt = (v) => v.toFixed(1).replace('.', ',');
  let h = `<div class="cmap" style="--cols:${MAP_DAYS.length}"><div class="cm-lbl"></div>`;
  h += MAP_DAYS.map((cd) => `<div class="cm-band ${cd < 0 ? 'pre' : cd <= 5 ? 'men' : cd <= 10 ? 'post' : ''}"></div>`).join('');
  DOMAINS.forEach((d, r) => {
    const fn = signalFn(entries, 'd:' + d.key);
    h += `<div class="cm-lbl">${SHORT[d.key]}${d.core ? '<i></i>' : ''}</div>`;
    MAP_DAYS.forEach((cd, c) => {
      const vals = onsets.map((o) => fn(dateForCycleDay(o, cd))).filter((v) => v != null);
      const m = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      const cls = m == null ? 'h0' : `h${Math.min(6, Math.max(1, Math.round(m)))}`;
      h += `<button class="cm-c ${cls}" style="--r:${r};--c:${c}" data-tip="${esc(SHORT[d.key])} · dia ${cd}: ${m == null ? 'sem registro' : fmt(m)}"></button>`;
    });
  });
  h += '<div class="cm-lbl"></div>' + MAP_DAYS.map((cd) => `<div class="cm-x">${[-10, -7, -1, 1, 4, 10].includes(cd) ? cd : ''}</div>`).join('');
  return h + '</div>';
}
export const CMAP_LEGEND = `<div class="legend"><span><i class="lg-box" style="background:var(--tide)"></i>semana pré</span><span><i class="lg-box" style="background:var(--coral)"></i>menstruação</span><span><i class="lg-box" style="background:var(--foam)"></i>semana pós</span></div>
<div class="legend scale-bar"><span>nenhuma</span>${[1, 2, 3, 4, 5, 6].map((v) => `<i class="sw h${v}"></i>`).join('')}<span>extrema</span></div>`;
