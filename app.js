import { ITEMS, SECTIONS, SCALE, DOMAINS, ALL_IDS, itemById } from './data.js';
import {
  todayISO, addDays, diffDays, parseISO, cycleDayFrom, dateForCycleDay, findOnsets, cycleLengths,
  predictNextOnset, analyzeAll, STATUS_TEXT, CYCLE_DX_TEXT,
} from './cpass.js';
import { cpassPanel, signalFn, heatmap, cycleRing, fmtShort, CHART_LEGEND } from './charts.js';
import { LEARN_HTML } from './learn.js';
import { makeDemo } from './demo.js';

// ------------------------------------------------------------------ estado
const KEY = 'ciclo-tdpm.v1';
const DEFAULTS = { settings: { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, reminder: '21:00', onboarded: false, demo: false }, entries: {} };
let S = load();
const ui = { calMonth: null, signal: 'core', heatRange: 42, ob: 0 };
let installEvt = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.entries) return { settings: { ...DEFAULTS.settings, ...raw.settings }, entries: raw.entries };
  } catch (e) { /* dados corrompidos: recomeça */ }
  return structuredClone(DEFAULTS);
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(S));
}

const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TODAY = () => todayISO();
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
function fmtLong(iso) {
  const d = parseISO(iso);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
}
function fmtDate(iso) {
  const d = parseISO(iso);
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}
const fmtNum = (n, dig = 1) => (n == null ? '—' : n.toFixed(dig).replace('.', ','));

function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
}

// ------------------------------------------------------------------ ícones
const I = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-6 4 3 5-7"/></svg>',
  result: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  left: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
};
const LOGO = `<svg viewBox="0 0 120 120" class="hero" aria-hidden="true">
  <circle cx="60" cy="60" r="54" fill="var(--primary-soft)"/>
  <circle cx="60" cy="60" r="38" fill="none" stroke="var(--pre)" stroke-width="10" stroke-dasharray="60 300" transform="rotate(200 60 60)"/>
  <circle cx="60" cy="60" r="38" fill="none" stroke="var(--menses)" stroke-width="10" stroke-dasharray="36 300" transform="rotate(-90 60 60)"/>
  <circle cx="60" cy="60" r="38" fill="none" stroke="var(--primary)" stroke-width="3" opacity=".35"/>
  <path d="M60 44c-8 10-12 16-12 22a12 12 0 0 0 24 0c0-6-4-12-12-22z" fill="var(--menses)"/>
</svg>`;

// ------------------------------------------------------------------ ciclo atual
function cycleInfo(date) {
  const onsets = findOnsets(S.entries);
  const pred = predictNextOnset(S.entries, S.settings, TODAY());
  const len = pred?.len || S.settings.cycleLen || 28;
  let last = [...onsets].reverse().find((o) => o <= date) || null;
  if (S.settings.lastPeriod && S.settings.lastPeriod <= date && (!last || S.settings.lastPeriod > last)) last = S.settings.lastPeriod;
  const cd = last ? cycleDayFrom(last, date) : null;
  const nextActual = onsets.find((o) => o > date);
  let next = nextActual || null;
  if (!next && pred && pred.next > date) next = pred.next;
  const toNext = next ? diffDays(date, next) : null;
  let phase = { k: 'mid', t: 'Entre as fases avaliadas' };
  if (!last && !next) phase = { k: 'unknown', t: 'Marque o início da menstruação' };
  else if (toNext != null && toNext >= 1 && toNext <= 7) phase = { k: 'pre', t: nextActual ? 'Semana pré-menstrual' : 'Semana pré-menstrual (prevista)' };
  else if (cd != null && cd >= 1 && cd <= 3) phase = { k: 'menses', t: 'Início do ciclo' };
  else if (cd != null && cd >= 4 && cd <= 10) phase = { k: 'post', t: 'Semana pós-menstrual' };
  return { onsets, pred, len, last, cd, next, toNext, phase, predicted: !nextActual };
}

function answered(e) {
  return e?.r ? ALL_IDS.filter((id) => typeof e.r[id] === 'number').length : 0;
}

function getEntry(d) {
  if (!S.entries[d]) S.entries[d] = { flow: 'none', r: {}, note: '' };
  return S.entries[d];
}
function cleanupEntry(d) {
  const e = S.entries[d];
  if (e && e.flow === 'none' && !answered(e) && !e.note) delete S.entries[d];
}

// ------------------------------------------------------------------ roteamento
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'hoje';
  const [path, qs] = h.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path, params };
}

function render() {
  const { path, params } = route();
  if (!S.settings.onboarded) {
    $app.innerHTML = viewOnboarding();
    document.querySelector('.tabbar').classList.add('hidden');
    return;
  }
  document.querySelector('.tabbar').classList.remove('hidden');
  const views = { hoje: viewToday, calendario: viewCalendar, graficos: viewCharts, resultado: viewResult, mais: viewMore, saber: viewLearn, relatorio: viewReport, ajustes: viewSettings };
  const fn = views[path] || viewToday;
  $app.innerHTML = fn(params);
  const tab = { saber: 'mais', relatorio: 'mais', ajustes: 'mais' }[path] || path;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (views[path] ? tab : 'hoje')));
}

// ------------------------------------------------------------------ HOJE
function viewToday(params) {
  const today = TODAY();
  let date = params.d && /^\d{4}-\d{2}-\d{2}$/.test(params.d) ? params.d : today;
  if (date > today) date = today;
  const e = S.entries[date] || { flow: 'none', r: {}, note: '' };
  const ci = cycleInfo(date);
  const n = answered(e);
  const isToday = date === today;
  let h = '';

  if (S.settings.demo) {
    h += `<div class="banner">Você está vendo <strong>dados de exemplo</strong>. <a href="#/mais">Apagar e começar o seu diário</a></div>`;
  }
  // lembrete
  if (isToday && n < ALL_IDS.length) {
    const [hh, mm] = (S.settings.reminder || '21:00').split(':').map(Number);
    const now = new Date();
    if (now.getHours() * 60 + now.getMinutes() >= hh * 60 + mm) h += `<div class="banner">⏰ Está na hora do registro de hoje. Avalie como foi o seu dia como um todo.</div>`;
  }
  const yest = addDays(today, -1);
  if (isToday && !S.entries[yest] && Object.keys(S.entries).length > 0) {
    h += `<div class="banner">Você não registrou ontem. <a href="#/hoje?d=${yest}">Preencher ${fmtShort(yest)}</a></div>`;
  }

  // cartão do ciclo (apenas para hoje)
  if (isToday) {
    const res = analyzeAll(S.entries, today);
    const daysLogged = Object.values(S.entries).filter((x) => answered(x) > 0).length;
    h += `<div class="card"><div class="cycle-summary">${cycleRing(ci.cd > 0 ? ci.cd : null, ci.len)}
      <div><span class="chip ${ci.phase.k === 'pre' ? 'pre' : ci.phase.k === 'post' ? 'post' : ci.phase.k === 'menses' ? 'menses' : ''}">${esc(ci.phase.t)}</span>
      <p style="margin:8px 0 0">${ci.toNext != null ? (ci.toNext > 0 ? `Próxima menstruação ${ci.predicted ? 'prevista ' : ''}em <strong>${ci.toNext} dia${ci.toNext > 1 ? 's' : ''}</strong>` : 'Menstruação prevista para hoje') : 'Registre o primeiro dia da menstruação para acompanhar o ciclo.'}</p></div></div>
      <div class="kpis"><div class="kpi"><b>${daysLogged}</b><span>dias registrados</span></div>
      <div class="kpi"><b>${Math.min(res.analyzable, 2)}/2</b><span>ciclos analisáveis</span></div>
      <div class="kpi"><b>${ci.len}</b><span>dias de ciclo${ci.pred?.observed ? ' (média)' : ''}</span></div></div></div>`;
  }

  h += `<div class="card"><div class="date-nav">
      <a class="icon-btn" href="#/hoje?d=${addDays(date, -1)}" aria-label="Dia anterior">${I.left}</a>
      <div class="label"><strong>${isToday ? 'Hoje' : esc(fmtLong(date))}</strong><small>${isToday ? esc(fmtLong(date)) : ci.cd ? `dia ${ci.cd} do ciclo` : ''}</small></div>
      ${isToday ? '<span class="icon-btn" style="opacity:.3">' + I.right + '</span>' : `<a class="icon-btn" href="#/hoje?d=${addDays(date, 1)}" aria-label="Próximo dia">${I.right}</a>`}
    </div></div>`;

  h += `<div class="card"><h3>Sangramento hoje</h3>
    <div class="seg" role="radiogroup">
      <button data-act="flow" data-v="none" class="${e.flow === 'none' || !e.flow ? 'on' : ''}">Nenhum</button>
      <button data-act="flow" data-v="S" class="s ${e.flow === 'S' ? 'on s' : ''}">Escape</button>
      <button data-act="flow" data-v="M" class="m ${e.flow === 'M' ? 'on m' : ''}">Menstruação</button>
    </div><small style="display:block;margin-top:8px">Marque <b>Menstruação</b> em todos os dias de fluxo. O primeiro dia define o início do ciclo.</small></div>`;

  h += `<div class="card"><div class="row between"><h3 style="margin:0">Intensidade dos problemas</h3><small id="count">${n}/${ALL_IDS.length}</small></div>
    <div class="progress" style="margin:10px 0 6px"><div id="bar" style="width:${(n / ALL_IDS.length) * 100}%"></div></div>
    <small>Avalie à noite como foi o dia todo: <b>1</b> nenhuma · <b>2</b> mínima · <b>3</b> leve · <b>4</b> média · <b>5</b> forte · <b>6</b> extrema.</small>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="fill-none">Marcar os não respondidos como “Nenhuma”</button></div></div>`;

  h += `<div id="crisis">${crisisCard(e)}</div>`;

  for (const sec of SECTIONS) {
    h += `<div class="section-title">${esc(sec.title)}</div><div class="card">`;
    for (const id of sec.ids) {
      const it = itemById[id];
      const v = e.r?.[id];
      h += `<div class="item" data-item="${id}"><div class="q"><span class="code">${esc(it.code)}</span>${esc(it.text)}</div><div class="scale">`;
      for (const s of SCALE) h += `<button data-act="rate" data-id="${id}" data-v="${s.v}" class="${v === s.v ? 'on v' + s.v : ''}" aria-pressed="${v === s.v}"><b>${s.v}</b><span>${s.label}</span></button>`;
      h += '</div></div>';
    }
    h += '</div>';
  }
  h += `<div class="section-title">Anotações do dia</div><div class="card"><textarea id="note" placeholder="Algo que influenciou seu dia? (opcional — remédios, eventos, sono, estresse…)">${esc(e.note)}</textarea></div>`;
  h += `<p class="center muted" style="font-size:.8rem">As respostas são salvas automaticamente neste aparelho.</p>`;
  $app.dataset.date = date;
  return h;
}

function crisisCard(e) {
  if ((e.r?.[2] ?? 0) >= 5 || (e.r?.[3] ?? 0) >= 5 || (e.r?.[1] ?? 0) >= 6) {
    return `<div class="card crisis"><strong>Você marcou um sofrimento intenso hoje.</strong>
      <p style="margin:6px 0 0">Se surgirem pensamentos de se machucar ou de que não vale a pena viver, procure ajuda agora: <b>CVV 188</b> (gratuito, 24 h, ou cvv.org.br), <b>SAMU 192</b> ou um pronto-socorro. Você não precisa esperar a menstruação chegar para pedir ajuda.</p></div>`;
  }
  return '';
}

// ------------------------------------------------------------------ CALENDÁRIO
function viewCalendar() {
  const today = TODAY();
  if (!ui.calMonth) ui.calMonth = today.slice(0, 7);
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = `${ui.calMonth}-01`;
  const startDow = parseISO(first).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const onsets = findOnsets(S.entries);
  const pred = predictNextOnset(S.entries, S.settings, today);
  const preSet = new Set(), postSet = new Set(), predSet = new Set(), prePredSet = new Set();
  for (const o of onsets) {
    for (let cd = -7; cd <= -1; cd++) preSet.add(dateForCycleDay(o, cd));
    for (let cd = 4; cd <= 10; cd++) postSet.add(dateForCycleDay(o, cd));
  }
  if (pred) {
    for (let k = 0; k < (S.settings.periodLen || 5); k++) predSet.add(addDays(pred.next, k));
    for (let cd = -7; cd <= -1; cd++) prePredSet.add(dateForCycleDay(pred.next, cd));
  }
  let h = `<div class="topbar"><h1>Calendário</h1></div><div class="card">
    <div class="row between" style="margin-bottom:10px">
      <button class="icon-btn" data-act="cal-prev" aria-label="Mês anterior">${I.left}</button>
      <strong style="text-transform:capitalize">${MONTHS[m - 1]} ${y}</strong>
      <button class="icon-btn" data-act="cal-next" aria-label="Próximo mês">${I.right}</button>
    </div>
    <div class="cal-head">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => `<div>${d}</div>`).join('')}</div><div class="cal-grid">`;
  for (let i = 0; i < startDow; i++) h += '<div class="cal-cell out"></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const d = `${ui.calMonth}-${String(day).padStart(2, '0')}`;
    const e = S.entries[d];
    const cls = ['cal-cell'];
    if (e?.flow === 'M') cls.push('m');
    else if (e?.flow === 'S') cls.push('s');
    else if (preSet.has(d)) cls.push('pre');
    else if (postSet.has(d)) cls.push('post');
    else if (d > today && prePredSet.has(d)) cls.push('pre-pred');
    if (d > today && predSet.has(d) && e?.flow !== 'M') cls.push('pred');
    if (d > today) cls.push('future');
    if (d === today) cls.push('today');
    let dot = '';
    if (e?.r) {
      const v = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => e.r[i]).filter((x) => typeof x === 'number');
      if (v.length) dot = `<span class="dot s${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}" title="Média emocional"></span>`;
      else if (answered(e)) dot = '<span class="dot s2"></span>';
    }
    const tag = d > today ? 'div' : 'button';
    h += `<${tag} class="${cls.join(' ')}" ${d <= today ? `data-act="open-day" data-d="${d}"` : ''} aria-label="${d}">${day}${dot}</${tag}>`;
  }
  h += `</div><div class="legend">
    <span><i style="background:var(--menses)"></i>Menstruação</span>
    <span><i style="background:var(--menses-soft)"></i>Escape</span>
    <span><i style="box-shadow:inset 0 0 0 2px var(--menses)"></i>Menstruação prevista</span>
    <span><i style="background:var(--pre)"></i>Semana pré-menstrual (−7 a −1)</span>
    <span><i style="background:var(--post)"></i>Semana pós-menstrual (4 a 10)</span>
    <span><i class="s5"></i>Barra: intensidade emocional média</span>
  </div></div>`;

  // lista de ciclos
  const lens = [];
  for (let i = 0; i < onsets.length; i++) lens.push(i < onsets.length - 1 ? diffDays(onsets[i], onsets[i + 1]) : null);
  h += `<div class="section-title">Ciclos registrados</div><div class="card">`;
  if (!onsets.length) h += '<p class="muted">Nenhum início de menstruação registrado ainda. Na tela <b>Hoje</b>, marque “Menstruação” no primeiro dia do fluxo.</p>';
  else {
    h += '<table class="data"><thead><tr><th>Início</th><th class="num">Duração</th></tr></thead><tbody>';
    for (let i = onsets.length - 1; i >= 0; i--) h += `<tr><td>${fmtDate(onsets[i])}</td><td class="num">${lens[i] ? lens[i] + ' dias' : 'atual'}</td></tr>`;
    h += '</tbody></table>';
    if (pred) h += `<p style="margin-top:10px"><small>Próxima menstruação prevista: <b>${fmtDate(pred.next)}</b> (ciclo de ${pred.len} dias${pred.observed ? `, média de ${pred.observed} ciclo${pred.observed > 1 ? 's' : ''}` : ', valor informado'}).</small></p>`;
  }
  h += '</div>';
  return h;
}

// ------------------------------------------------------------------ GRÁFICOS
function signalOptions() {
  let o = `<option value="core" ${ui.signal === 'core' ? 'selected' : ''}>Média dos itens emocionais (1a–4b)</option><optgroup label="Domínios do DSM-5 (maior nota do dia)">`;
  for (const d of DOMAINS) o += `<option value="d:${d.key}" ${ui.signal === 'd:' + d.key ? 'selected' : ''}>${esc(d.name)}${d.core ? ' ★' : ''}</option>`;
  o += '</optgroup><optgroup label="Itens do DRSP">';
  for (const it of ITEMS) o += `<option value="i:${it.id}" ${ui.signal === 'i:' + it.id ? 'selected' : ''}>${esc(it.code)} — ${esc(it.short)}</option>`;
  return o + '</optgroup>';
}
function signalMet(c, signal) {
  if (!c.sufficient) return null;
  if (signal === 'core') return c.coreMeets;
  if (signal.startsWith('d:')) return c.domains[signal.slice(2)]?.meets ?? null;
  const id = Number(signal.slice(2));
  return id <= 21 ? c.items[id].meets : null;
}

function viewCharts() {
  const today = TODAY();
  const res = analyzeAll(S.entries, today);
  const fn = signalFn(S.entries, ui.signal);
  let h = `<div class="topbar"><h1>Gráficos</h1></div>
    <div class="card"><label class="field" style="margin:0"><span>Sintoma</span><select data-act="signal">${signalOptions()}</select></label></div>`;
  h += `<div class="section-title">Pré × pós-menstrual por ciclo</div>`;
  if (!res.cycles.length) {
    h += `<div class="card"><p class="muted">Os gráficos aparecem quando houver registros na semana antes e depois de um início de menstruação.</p></div>`;
  } else {
    h += `<div class="card">`;
    const cycles = [...res.cycles].reverse().slice(0, 6);
    cycles.forEach((c, idx) => {
      h += cpassPanel(S.entries, c.onset, fn, {
        title: `Ciclo iniciado em ${fmtShort(c.onset)}`,
        subtitle: `pré: ${c.coverage.pre}/7 dias · pós: ${c.coverage.post}/7 dias`,
        met: signalMet(c, ui.signal),
      });
      if (idx < cycles.length - 1) h += '<hr style="border:0;border-top:1px solid var(--line);margin:8px 0">';
    });
    h += CHART_LEGEND + '</div>';
  }
  // mapa diário
  const dates = Object.keys(S.entries).sort();
  h += `<div class="section-title">Mapa diário</div><div class="card">
    <div class="seg" style="margin-bottom:12px">
      ${[42, 90, 180].map((n) => `<button data-act="heat" data-v="${n}" class="${ui.heatRange === n ? 'on' : ''}">${n === 42 ? '6 semanas' : n === 90 ? '3 meses' : '6 meses'}</button>`).join('')}
    </div>`;
  if (!dates.length) h += '<p class="muted">Sem registros ainda.</p>';
  else {
    const from = [dates[0], addDays(today, -ui.heatRange + 1)].sort()[1];
    h += heatmap(S.entries, from, today, res.onsets);
    h += `<div class="legend"><span><i class="s1"></i>1</span><span><i class="s2"></i>2</span><span><i class="s3"></i>3</span><span><i class="s4"></i>4</span><span><i class="s5"></i>5</span><span><i class="s6"></i>6</span><span><i style="background:var(--menses)"></i>menstruação</span><span>número ao lado da data = dia do ciclo</span></div>`;
  }
  h += '</div>';
  return h;
}

// ------------------------------------------------------------------ RESULTADO
function domainRows(c) {
  let h = '<div class="domain-grid">';
  for (const d of DOMAINS) {
    const st = c.domains[d.key];
    const mk = st.meets ? '<span class="mark y" title="Cumpre critérios">✓</span>' : st.pme ? '<span class="mark p" title="Piora pré-menstrual sem remissão">~</span>' : '<span class="mark n">–</span>';
    h += `<span>${esc(d.name)}${d.core ? ' <small>★</small>' : ''}</span>${mk}`;
  }
  return h + '</div>';
}
function itemTable(c) {
  let h = '<table class="data"><thead><tr><th>Item</th><th class="num">Pré</th><th class="num">Pós</th><th class="num">Δ%</th><th class="num">Máx pré/pós</th><th></th></tr></thead><tbody>';
  for (const it of ITEMS) {
    const x = c.items[it.id];
    h += `<tr><td>${esc(it.code)} ${esc(it.short)}</td><td class="num">${fmtNum(x.preMean)}</td><td class="num">${fmtNum(x.postMean)}</td><td class="num">${x.pct == null ? '—' : Math.round(x.pct) + '%'}</td><td class="num">${x.preMax ?? '—'}/${x.postMax ?? '—'}</td><td>${it.id <= 21 && it.domain ? (x.meets ? '✓' : x.pme ? '~' : '') : '<small>n/a</small>'}</td></tr>`;
  }
  return h + '</tbody></table>';
}

function viewResult() {
  const today = TODAY();
  const res = analyzeAll(S.entries, today);
  const st = STATUS_TEXT[res.status];
  let h = `<div class="topbar"><h1>Resultado</h1></div>
    <div class="status ${st.tone}"><h2>${esc(st.title)}</h2><p style="margin:0">${esc(st.body)}</p></div>`;
  if (res.status !== 'insufficient' && res.pmeFlag && res.status !== 'PME') {
    h += `<div class="card crisis"><strong>Atenção:</strong> em ${res.nPME} ciclo(s), algum sintoma emocional piorou antes da menstruação mas não remitiu na semana seguinte (marcado com “~”). Isso pode indicar exacerbação pré-menstrual de outra condição.</div>`;
  }
  h += `<div class="card"><div class="kpis" style="margin:0">
    <div class="kpi"><b>${res.analyzable}</b><span>ciclos analisáveis</span></div>
    <div class="kpi"><b>${res.nPMDD}</b><span>ciclos compatíveis com TDPM</span></div>
    <div class="kpi"><b>${res.nMRMD}</b><span>com sintoma emocional cíclico</span></div></div>
    <p style="margin:12px 0 0"><small>Um ciclo é analisável quando há pelo menos 4 dias registrados na semana pré-menstrual (dias −7 a −1) e 4 na pós-menstrual (dias 4 a 10).</small></p></div>`;

  h += '<div class="section-title">Ciclo a ciclo</div>';
  if (!res.cycles.length) h += '<div class="card"><p class="muted">Ainda não há ciclos com registros ao redor da menstruação.</p></div>';
  for (const c of [...res.cycles].reverse()) {
    h += `<div class="card"><div class="row between wrap"><h3 style="margin:0">Menstruação em ${fmtDate(c.onset)}</h3><span class="chip ${c.diagnosis === 'PMDD' ? 'pre' : c.diagnosis === 'MRMD' ? 'warn' : ''}">${esc(CYCLE_DX_TEXT[c.diagnosis])}</span></div>
      <small>Registros: ${c.coverage.pre}/7 dias pré · ${c.coverage.post}/7 dias pós${c.sufficient ? ` · ${c.count} domínio(s) cumprem critérios` : ''}${c.sufficient && c.impairment ? ' · com prejuízo funcional pré-menstrual' : ''}</small>`;
    if (c.sufficient) {
      h += domainRows(c);
      h += `<details><summary>Detalhes por item</summary>${itemTable(c)}</details>`;
    }
    h += '</div>';
  }
  h += `<div class="card"><details><summary>Como o resultado é calculado</summary>
    <p style="margin-top:8px">Seguimos o C-PASS (Eisenlohr-Moul et al., 2017). Para cada item, em cada ciclo: nota máxima pré-menstrual ≥ 4; pelo menos 2 dias pré-menstruais ≥ 4; média pré-menstrual pelo menos 30% acima da pós-menstrual (em relação à faixa da escala que você usa, isto é, sua maior nota − 1); e nenhuma nota acima de 3 na semana pós-menstrual. Um domínio cumpre se ao menos um de seus itens cumpre. ★ = sintoma emocional central. “~” = piora pré-menstrual sem remissão pós-menstrual.</p>
    <p>Dor de cabeça e os itens de impacto não entram na contagem de domínios do DSM-5, mas aparecem nos detalhes.</p></details>
    <p style="margin:10px 0 0"><small><b>Importante:</b> este resultado organiza seus registros, mas não é um diagnóstico. O diagnóstico de TDPM exige avaliação clínica, que inclui descartar outras condições (critério E).</small></p></div>
    <a class="btn primary block" href="#/relatorio">${I.doc} Gerar relatório para o médico</a>`;
  return h;
}

// ------------------------------------------------------------------ MAIS
function viewMore() {
  return `<div class="topbar"><h1>Mais</h1></div>
  <div class="card list">
    <a href="#/relatorio"><span class="ico">${I.doc}</span><span>Relatório para o médico<small class="muted">Resumo, gráficos e tabela para imprimir ou salvar em PDF</small></span></a>
    <a href="#/saber"><span class="ico">${I.book}</span><span>Saber mais sobre TDPM<small class="muted">Critérios, por que registrar, tratamentos, quando buscar ajuda</small></span></a>
    <a href="#/ajustes"><span class="ico">${I.gear}</span><span>Ajustes<small class="muted">Ciclo, lembrete, nome</small></span></a>
    ${installEvt ? `<button data-act="install"><span class="ico">${I.phone}</span><span>Instalar na tela inicial<small class="muted">Use como um aplicativo, inclusive sem internet</small></span></button>` : `<div style="padding:14px 4px;border-top:1px solid var(--line)"><span class="row"><span class="ico">${I.phone}</span><span><b>Instalar no celular</b><small class="muted" style="display:block">iPhone: no Safari, toque em Compartilhar → “Adicionar à Tela de Início”. Android: no Chrome, menu ⋮ → “Instalar app”.</small></span></span></div>`}
  </div>
  <div class="section-title">Seus dados</div>
  <div class="card list">
    <button data-act="export-csv"><span class="ico">${I.table}</span><span>Exportar planilha (CSV)<small class="muted">Para análise ou para enviar ao profissional</small></span></button>
    <button data-act="export-json"><span class="ico">${I.save}</span><span>Fazer backup<small class="muted">Arquivo para restaurar em outro aparelho</small></span></button>
    <button data-act="import-json"><span class="ico">${I.upload}</span><span>Restaurar backup</span></button>
    <button data-act="load-demo"><span class="ico">${I.spark}</span><span>Ver com dados de exemplo<small class="muted">Substitui os registros atuais</small></span></button>
    <button data-act="wipe" style="color:var(--menses)"><span class="ico" style="background:var(--menses-soft);color:var(--menses)">${I.trash}</span><span>Apagar todos os dados</span></button>
  </div>
  <input type="file" id="import-file" accept="application/json,.json" class="hidden">
  <p class="center muted" style="font-size:.8rem;margin-top:16px">Seus registros ficam apenas neste aparelho — nada é enviado para servidores.<br>Instrumento: DRSP (Endicott, Nee & Harrison). Análise: C-PASS (Eisenlohr-Moul et al.).</p>`;
}

function viewLearn() {
  return `<div class="topbar"><a class="icon-btn" href="#/mais" aria-label="Voltar">${I.left}</a><h1 class="grow">Saber mais</h1></div>${LEARN_HTML}`;
}

function viewSettings() {
  const s = S.settings;
  return `<div class="topbar"><a class="icon-btn" href="#/mais" aria-label="Voltar">${I.left}</a><h1 class="grow">Ajustes</h1></div>
  <div class="card">
    <label class="field"><span>Nome (aparece só no relatório)</span><input type="text" data-set="name" value="${esc(s.name)}" placeholder="Opcional"></label>
    <label class="field"><span>Duração habitual do ciclo (dias)</span><input type="number" min="18" max="60" data-set="cycleLen" value="${s.cycleLen}"></label>
    <label class="field"><span>Duração habitual da menstruação (dias)</span><input type="number" min="1" max="10" data-set="periodLen" value="${s.periodLen}"></label>
    <label class="field"><span>Horário do lembrete diário</span><input type="time" data-set="reminder" value="${esc(s.reminder)}"></label>
    <small>A duração do ciclo é usada até haver ciclos registrados; depois, o app usa a média dos seus últimos ciclos. O lembrete aparece ao abrir o app após esse horário.</small>
  </div>`;
}

// ------------------------------------------------------------------ RELATÓRIO
function viewReport() {
  const today = TODAY();
  const res = analyzeAll(S.entries, today);
  const st = STATUS_TEXT[res.status];
  const dates = Object.keys(S.entries).sort();
  const lens = cycleLengths(res.onsets);
  let h = `<div class="topbar no-print"><a class="icon-btn" href="#/mais" aria-label="Voltar">${I.left}</a><h1 class="grow">Relatório</h1><button class="btn primary sm" data-act="print">Imprimir / PDF</button></div>
  <div class="report">
  <div class="card"><h1>Registro diário de sintomas pré-menstruais (DRSP)</h1>
    <p>${S.settings.name ? `<b>${esc(S.settings.name)}</b> · ` : ''}Gerado em ${fmtDate(today)}${dates.length ? ` · Período: ${fmtDate(dates[0])} a ${fmtDate(dates[dates.length - 1])}` : ''}</p>
    <p><small>${Object.values(S.entries).filter((x) => answered(x) > 0).length} dias com registro · ${res.onsets.length} início(s) de menstruação${lens.length ? ` · ciclo médio ${Math.round(lens.reduce((a, b) => a + b, 0) / lens.length)} dias (${Math.min(...lens)}–${Math.max(...lens)})` : ''}</small></p></div>
  <div class="status ${st.tone}"><h2>${esc(st.title)}</h2><p style="margin:0">${esc(st.body)}</p>
    <p style="margin:8px 0 0"><small>Ciclos analisáveis: ${res.analyzable} · compatíveis com TDPM: ${res.nPMDD} · com sintoma emocional central cíclico: ${res.nMRMD} · com piora sem remissão (PME): ${res.nPME}</small></p></div>`;

  const analyzable = res.cycles.filter((c) => c.sufficient);
  if (analyzable.length) {
    // tabela domínio × ciclo
    h += '<div class="card"><h2>Domínios do DSM-5 por ciclo (C-PASS)</h2><table class="data"><thead><tr><th>Domínio</th>';
    for (const c of analyzable) h += `<th class="num">${fmtShort(c.onset)}</th>`;
    h += '</tr></thead><tbody>';
    for (const d of DOMAINS) {
      h += `<tr><td>${esc(d.name)}${d.core ? ' ★' : ''}</td>`;
      for (const c of analyzable) h += `<td class="num">${c.domains[d.key].meets ? '✓' : c.domains[d.key].pme ? '~' : '–'}</td>`;
      h += '</tr>';
    }
    h += '<tr><td><b>Classificação do ciclo</b></td>';
    for (const c of analyzable) h += `<td class="num"><small>${c.diagnosis === 'PMDD' ? 'TDPM' : c.diagnosis === 'MRMD' ? 'MRMD' : c.diagnosis === 'physical' ? 'não central' : '—'}</small></td>`;
    h += '</tr></tbody></table><p style="margin-top:8px"><small>✓ cumpre critérios C-PASS · ~ piora pré-menstrual sem remissão pós-menstrual · ★ sintoma afetivo central</small></p></div>';

    // médias pré × pós por item (média entre ciclos analisáveis)
    h += '<div class="card"><h2>Médias por item (ciclos analisáveis)</h2><table class="data"><thead><tr><th>Item</th><th class="num">Pré (−7 a −1)</th><th class="num">Pós (4 a 10)</th><th class="num">Δ% escala</th><th class="num">Ciclos ✓</th></tr></thead><tbody>';
    for (const it of ITEMS) {
      const xs = analyzable.map((c) => c.items[it.id]);
      const avg = (k) => { const v = xs.map((x) => x[k]).filter((v) => v != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const pct = avg('pct');
      h += `<tr><td>${esc(it.code)} ${esc(it.short)}</td><td class="num">${fmtNum(avg('preMean'))}</td><td class="num">${fmtNum(avg('postMean'))}</td><td class="num">${pct == null ? '—' : Math.round(pct) + '%'}</td><td class="num">${it.domain && it.domain !== 'impair' ? xs.filter((x) => x.meets).length + '/' + xs.length : 'n/a'}</td></tr>`;
    }
    h += '</tbody></table></div>';

    // gráficos dos domínios centrais (último ciclo analisável)
    const last = analyzable[analyzable.length - 1];
    h += `<div class="card"><h2>Sintomas centrais — ciclo de ${fmtShort(last.onset)}</h2><div class="chart-grid">`;
    for (const d of DOMAINS.filter((x) => x.core)) {
      h += cpassPanel(S.entries, last.onset, signalFn(S.entries, 'd:' + d.key), { title: d.name, met: last.domains[d.key].meets });
    }
    h += `</div>${CHART_LEGEND}</div>`;
  }
  const from = dates.length ? [dates[0], addDays(today, -89)].sort()[1] : today;
  if (dates.length) h += `<div class="card"><h2>Mapa diário (últimos 90 dias)</h2>${heatmap(S.entries, from, today, res.onsets)}</div>`;

  const notes = dates.filter((d) => S.entries[d].note).slice(-20);
  if (notes.length) {
    h += '<div class="card"><h2>Anotações</h2><table class="data"><tbody>';
    for (const d of notes) h += `<tr><td style="white-space:nowrap">${fmtShort(d)}</td><td>${esc(S.entries[d].note)}</td></tr>`;
    h += '</tbody></table></div>';
  }
  h += `<div class="card"><p style="margin:0"><small>Instrumento: Daily Record of Severity of Problems (Endicott J, Nee J, Harrison W. Arch Womens Ment Health 2006;9:41–49), versão em português (Henz A et al. RBGO 2018;40:20–25). Pontuação: C-PASS (Eisenlohr-Moul TA et al. Am J Psychiatry 2017;174:51–59). Semana pré-menstrual = dias −7 a −1; pós-menstrual = dias 4 a 10. Ciclo analisável: ≥ 4 dias registrados em cada janela. Este relatório organiza o autorregistro e não substitui a avaliação clínica.</small></p></div></div>`;
  return h;
}

// ------------------------------------------------------------------ ONBOARDING
function viewOnboarding() {
  const step = ui.ob;
  const dots = `<div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  const nav = (next = 'Continuar') => `<div class="row" style="margin-top:8px">${step > 0 ? '<button class="btn ghost" data-act="ob-back">Voltar</button>' : ''}<button class="btn primary grow" data-act="ob-next">${next}</button></div>`;
  let body = '';
  if (step === 0) {
    body = `${LOGO}<h1 class="center">Diário do Ciclo</h1>
      <p class="center muted">Acompanhe seus sintomas emocionais e físicos ao longo do ciclo menstrual e descubra se eles seguem um padrão pré-menstrual.</p>${dots}${nav('Começar')}`;
  } else if (step === 1) {
    body = `<div class="card"><h2>Como funciona</h2>
      <p>📝 <b>Uma vez por dia</b>, de preferência à noite, avalie 24 itens de 1 (nenhuma) a 6 (extrema). Leva cerca de 1 minuto.</p>
      <p>🩸 <b>Marque os dias de menstruação.</b> O primeiro dia do fluxo define o início de cada ciclo.</p>
      <p>📈 Depois de <b>2 ciclos</b>, o app compara a semana antes da menstruação com a semana depois dela, como pedem os critérios do DSM-5-TR.</p>
      <p style="margin:0">📄 Gere um <b>relatório</b> para levar à consulta.</p></div>
      <p class="muted" style="font-size:.9rem">Registre também nos dias em que estiver bem — eles são tão importantes quanto os dias difíceis.</p>${dots}${nav()}`;
  } else if (step === 2) {
    body = `<div class="card"><h2>Antes de começar</h2>
      <p>Este aplicativo <b>organiza seus registros</b> com base em instrumentos científicos (DRSP e C-PASS), mas <b>não faz diagnóstico</b> e não substitui a avaliação de um(a) profissional de saúde.</p>
      <p>🔒 Seus dados ficam <b>somente neste aparelho</b>. Faça backups pelo menu “Mais”.</p></div>
      <div class="card crisis"><p style="margin:0">Se você tiver pensamentos de se machucar, procure ajuda imediatamente: <b>CVV 188</b> (24 h, gratuito) ou <b>SAMU 192</b>.</p></div>${dots}${nav('Entendi')}`;
  } else {
    body = `<div class="card"><h2>Seu ciclo</h2>
      <label class="field"><span>Primeiro dia da última menstruação</span><input type="date" id="ob-last" max="${TODAY()}" value="${S.settings.lastPeriod || ''}"></label>
      <label class="field"><span>Duração habitual do ciclo (dias)</span><input type="number" id="ob-len" min="18" max="60" value="${S.settings.cycleLen}"></label>
      <label class="field" style="margin:0"><span>Horário do lembrete</span><input type="time" id="ob-rem" value="${S.settings.reminder}"></label></div>
      ${dots}<div class="stack"><button class="btn primary block" data-act="ob-finish">Começar meu diário</button>
      <button class="btn block" data-act="ob-demo">Explorar com dados de exemplo</button>
      <button class="btn ghost block" data-act="ob-back">Voltar</button></div>`;
  }
  return `<div class="onboard">${body}</div>`;
}

// ------------------------------------------------------------------ ações
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function exportCSV() {
  const head = ['data', 'sangramento', ...ITEMS.map((i) => `${i.code} ${i.short}`), 'anotacao'];
  const rows = [head];
  for (const d of Object.keys(S.entries).sort()) {
    const e = S.entries[d];
    rows.push([d, e.flow === 'M' ? 'M' : e.flow === 'S' ? 'S' : '', ...ALL_IDS.map((id) => e.r?.[id] ?? ''), e.note || '']);
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  downloadFile(`diario-ciclo-${TODAY()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
}

function updateTodayDom(date) {
  const e = S.entries[date] || { r: {} };
  const n = answered(e);
  const c = document.getElementById('count');
  if (c) c.textContent = `${n}/${ALL_IDS.length}`;
  const b = document.getElementById('bar');
  if (b) b.style.width = `${(n / ALL_IDS.length) * 100}%`;
  const cr = document.getElementById('crisis');
  if (cr) cr.innerHTML = crisisCard(e);
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const date = $app.dataset.date;
  switch (act) {
    case 'rate': {
      const id = Number(el.dataset.id), v = Number(el.dataset.v);
      const e = getEntry(date);
      if (e.r[id] === v) delete e.r[id]; else e.r[id] = v;
      cleanupEntry(date);
      save();
      el.parentElement.querySelectorAll('button').forEach((b) => {
        const on = S.entries[date]?.r?.[id] === Number(b.dataset.v);
        b.className = on ? 'on v' + b.dataset.v : '';
        b.setAttribute('aria-pressed', on);
      });
      updateTodayDom(date);
      break;
    }
    case 'flow': {
      const e = getEntry(date);
      e.flow = el.dataset.v;
      cleanupEntry(date);
      save();
      render();
      break;
    }
    case 'fill-none': {
      const e = getEntry(date);
      let k = 0;
      for (const id of ALL_IDS) if (typeof e.r[id] !== 'number') { e.r[id] = 1; k++; }
      save();
      render();
      toast(k ? `${k} item(ns) marcados como “Nenhuma”` : 'Todos os itens já estavam respondidos');
      break;
    }
    case 'cal-prev': case 'cal-next': {
      const [y, m] = ui.calMonth.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + (act === 'cal-next' ? 1 : -1), 1));
      ui.calMonth = d.toISOString().slice(0, 7);
      render();
      break;
    }
    case 'open-day':
      location.hash = `#/hoje?d=${el.dataset.d}`;
      break;
    case 'heat':
      ui.heatRange = Number(el.dataset.v);
      render();
      break;
    case 'print':
      window.print();
      break;
    case 'install':
      installEvt?.prompt();
      installEvt = null;
      break;
    case 'export-csv':
      exportCSV();
      break;
    case 'export-json':
      downloadFile(`diario-ciclo-backup-${TODAY()}.json`, JSON.stringify({ app: 'diario-ciclo-tdpm', version: 1, ...S }, null, 1), 'application/json');
      break;
    case 'import-json':
      document.getElementById('import-file').click();
      break;
    case 'load-demo':
      if (Object.keys(S.entries).length && !S.settings.demo && !confirm('Isso vai substituir seus registros atuais por dados de exemplo. Continuar? (Faça um backup antes, se quiser.)')) return;
      S.entries = makeDemo(TODAY(), 'pmdd');
      S.settings.demo = true;
      save();
      location.hash = '#/resultado';
      render();
      break;
    case 'wipe':
      if (!confirm('Apagar todos os registros deste aparelho? Esta ação não pode ser desfeita.')) return;
      S = structuredClone(DEFAULTS);
      S.settings.onboarded = true;
      save();
      location.hash = '#/hoje';
      render();
      toast('Dados apagados');
      break;
    case 'ob-next':
      ui.ob = Math.min(3, ui.ob + 1);
      render();
      break;
    case 'ob-back':
      ui.ob = Math.max(0, ui.ob - 1);
      render();
      break;
    case 'ob-finish': case 'ob-demo': {
      const last = document.getElementById('ob-last')?.value;
      const len = Number(document.getElementById('ob-len')?.value) || 28;
      S.settings.cycleLen = Math.min(60, Math.max(18, len));
      S.settings.reminder = document.getElementById('ob-rem')?.value || '21:00';
      S.settings.onboarded = true;
      if (act === 'ob-demo') {
        S.entries = makeDemo(TODAY(), 'pmdd');
        S.settings.demo = true;
      } else if (last) {
        S.settings.lastPeriod = last;
        const e = getEntry(last);
        e.flow = 'M';
      }
      save();
      location.hash = act === 'ob-demo' ? '#/resultado' : '#/hoje';
      render();
      break;
    }
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.act === 'signal') { ui.signal = el.value; render(); }
  if (el.id === 'import-file' && el.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!data.entries || typeof data.entries !== 'object') throw new Error('formato');
        if (!confirm('Restaurar este backup? Os registros atuais serão substituídos.')) return;
        S = { settings: { ...DEFAULTS.settings, ...data.settings, onboarded: true }, entries: data.entries };
        save();
        toast('Backup restaurado');
        location.hash = '#/hoje';
        render();
      } catch (e) {
        alert('Arquivo de backup inválido.');
      }
    };
    r.readAsText(el.files[0]);
  }
  if (el.dataset.set) {
    const k = el.dataset.set;
    let v = el.value;
    if (k === 'cycleLen') v = Math.min(60, Math.max(18, Number(v) || 28));
    if (k === 'periodLen') v = Math.min(10, Math.max(1, Number(v) || 5));
    S.settings[k] = v;
    save();
    toast('Ajuste salvo');
  }
});

let noteTimer;
document.addEventListener('input', (ev) => {
  if (ev.target.id !== 'note') return;
  const date = $app.dataset.date;
  clearTimeout(noteTimer);
  const val = ev.target.value;
  noteTimer = setTimeout(() => {
    getEntry(date).note = val.slice(0, 1000);
    cleanupEntry(date);
    save();
  }, 400);
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

render();
