// Lúnea — app principal (PWA, sem build)
import { SCALE, DOMAINS, ITEMS, SECTIONS, ALL_IDS, itemById } from './data.js?v=5.3';
import { parseISO, addDays, diffDays, todayISO, cycleDayFrom, findOnsets, cycleLengths, predictNextOnset, analyzeAll, STATUS_TEXT, cycleDxLabel } from './cpass.js?v=5.3';
import { esc, fmtShort, signalFn, cpassPanel, CHART_LEGEND, averageProfile, profileChart, overlayChart, domainBars, heatmap, HEAT_LEGEND, cycleRing, cycleMap, CMAP_LEGEND } from './charts.js?v=5.3';
import { ARTICLES, CRISIS_HTML } from './learn.js?v=5.3';
import { makeDemo } from './demo.js?v=5.3';
import { makeReportPDF } from './pdf.js?v=5.3';
import * as cloud from './cloud.js?v=5.3';
import { sanitizeState, isISODate } from './state.js?v=5.3';

const VERSION = '5.3';
const KEY = 'ciclo-tdpm.v1';
const DEFAULTS = {
  settings: { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, reminder: '21:00', onboarded: false, demo: false, theme: 'light', themeV: 2, treatments: [] },
  entries: {},
  deleted: { entries: {}, treatments: {} },
};
// Todo dado que entra (aparelho, backup ou nuvem) passa por sanitizeState: só datas, notas e ajustes válidos seguem adiante.
function normalize(raw) {
  const clean = sanitizeState(raw);
  if (!clean) return null;
  return { settings: { ...DEFAULTS.settings, ...clean.settings }, entries: clean.entries, deleted: { entries: {}, treatments: {}, ...clean.deleted } };
}
let S = load();
const ui = { mapCycle: '', route: null, calMonth: null, calAnim: '', ptab: 'geral', signal: 'core', heat: 42, ob: 0, obDir: '', ci: null, ciReturn: 'hoje' };
let installEvt = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    const st = normalize(raw);
    if (st) {
      if (!raw.settings?.themeV) { st.settings.theme = 'light'; st.settings.themeV = 2; }
      if (!raw.deleted) st.deleted.from = Date.now(); // dados da 5.2: marcas de exclusão anteriores a este momento não apagam dias antigos
      return st;
    }
  } catch (e) { /* dados corrompidos: recomeça */ }
  return structuredClone(DEFAULTS);
}
const CLOUD_KEY = 'lunea-cloud';
let cloudUser = (() => { try { return JSON.parse(localStorage.getItem(CLOUD_KEY)); } catch (e) { return null; } })();
const setCloudUser = (u) => { cloudUser = u; try { if (u) localStorage.setItem(CLOUD_KEY, JSON.stringify(u)); else localStorage.removeItem(CLOUD_KEY); } catch (e) { /* armazenamento indisponível */ } };
// Conta à qual os registros deste aparelho já foram ligados (para não misturar diários de contas diferentes).
const OWNER_KEY = 'lunea-owner';
let pushTimer = null;
let syncError = false;
function schedulePush(delay = 2500) {
  if (!cloudUser || S.settings.demo) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, delay);
}
const paintSync = () => document.querySelectorAll('[data-sync-label]').forEach((el) => { el.textContent = syncLabel(); });
// Envia a cópia para a nuvem. O servidor só aceita se ninguém gravou depois da nossa última leitura;
// em conflito (409) baixa, junta os dois lados e tenta de novo. Devolve true quando a nuvem ficou em dia.
async function pushNow(retry = 1) {
  if (!cloudUser || S.settings.demo) return false; // dados de demonstração nunca vão para a nuvem
  if (!navigator.onLine) { syncError = true; paintSync(); return false; }
  try {
    const r = await cloud.push({ settings: { ...S.settings, pin: '' }, entries: S.entries, deleted: S.deleted }, cloudUser.lastSync || null);
    setCloudUser({ ...cloudUser, lastSync: r.updatedAt });
    syncError = false;
    paintSync();
    return true;
  } catch (e) {
    if (e.status === 401) { setCloudUser(null); toast('Sua sessão expirou. Entre de novo para sincronizar.'); return false; }
    if (e.status === 409 && retry > 0) {
      try {
        const remote = await cloud.pull();
        adoptRemote(remote);
        softRefresh();
        return await pushNow(retry - 1);
      } catch (e2) { /* cai no erro abaixo */ }
    }
    syncError = true;
    paintSync();
    return false;
  }
}
// Junta o que veio da nuvem com o que está no aparelho e passa a considerar aquela versão como lida.
// Redesenha depois de receber dados da nuvem; com bloqueio, folha ou check-in abertos, fica para quando fecharem.
let needsRefresh = false;
function softRefresh() {
  if (parseHash().name === 'checkin' || document.querySelector('.scrim, .lock')) { needsRefresh = true; return; }
  needsRefresh = false;
  refresh();
}
const flushRefresh = () => { if (needsRefresh) setTimeout(softRefresh, 420); };
function adoptRemote(remote) {
  const clean = remote?.data ? normalize(remote.data) : null;
  if (clean) {
    const m = normalize(cloud.mergeData(S, clean)) || S;
    m.settings.pin = S.settings.pin || '';
    S = m;
    persist();
  }
  if (cloudUser) setCloudUser({ ...cloudUser, lastSync: remote?.updatedAt || null });
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) {
    toast('Sem espaço para salvar neste aparelho. Faça um backup e libere espaço.');
    return false;
  }
}
const save = () => { persist(); schedulePush(); };
const saveSettings = () => { S.settings.u = Date.now(); save(); };

const $app = document.getElementById('app');
const TODAY = () => todayISO();
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const WD1 = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WD3 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const fmtLong = (iso) => { const d = parseISO(iso); return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`; };
const fmtDate = (iso) => { const d = parseISO(iso); return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
const fmtFull = (iso) => `${fmtShort(iso)}/${iso.slice(0, 4)}`;
const fmtNum = (n, dig = 1) => (n == null ? '—' : n.toFixed(dig).replace('.', ','));
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  const ms = Math.min(8000, Math.max(2600, msg.length * 70));
  t.style.animationDuration = `${ms}ms`;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms + 100);
  // leitores de tela: a mensagem é anunciada pela região viva #live
  const live = document.getElementById('live');
  if (live) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = msg; }); }
}
function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch (e) { /* sem suporte */ } }

// ------------------------------------------------------------------ ÍCONES
const ic = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const sized = (svg, s, extra = '') => svg.replace('<svg', `<svg width="${s}" height="${s}" ${extra}`);
const I = {
  left: ic('<path d="m15 18-6-6 6-6"/>'),
  right: ic('<path d="m9 18 6-6-6-6"/>'),
  close: ic('<path d="M18 6 6 18M6 6l12 12"/>'),
  check: ic('<path d="M20 6 9 17l-5-5"/>'),
  drop: ic('<path d="M12 2.7s6 6.6 6 11.3a6 6 0 0 1-12 0c0-4.7 6-11.3 6-11.3Z"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  cal: ic('<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  chart: ic('<path d="M3 3v18h18"/><path d="m7 15 4-6 4 3 5-7"/>'),
  bell: ic('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
  book: ic('<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>'),
  pill: ic('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>'),
  file: ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  down: ic('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>'),
  up: ic('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>'),
  trash: ic('<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'),
  sparkle: ic('<path d="M12 3l1.9 5.6L19.5 10.5 13.9 12.4 12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 3v4M17 5h4"/>'),
  heart: ic('<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'),
  shield: ic('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>'),
  phone: ic('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>'),
  edit: ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  lock: ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  life: ic('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.6 3.6M14.8 14.8l3.6 3.6M14.8 9.2l3.6-3.6M5.6 18.4l3.6-3.6"/>'),
  moon: ic('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
  info: ic('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
  flame: ic('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
  sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  smile: ic('<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>'),
  cloud: ic('<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'),
  minus: ic('<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'),
  mobile: ic('<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>'),
  db: ic('<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>'),
};
const chev = sized(I.right, 18, 'class="chev"');

function logoSVG(anim = false) {
  return `<svg viewBox="0 0 512 512" class="${anim ? 'logo-anim' : ''}" aria-hidden="true"><defs><linearGradient id="lgbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2a7a"/><stop offset=".6" stop-color="#5b46c4"/><stop offset="1" stop-color="#9a6fe0"/></linearGradient><mask id="lgcut"><rect width="512" height="512" fill="#fff"/><circle class="shadow" cx="312" cy="214" r="112" fill="#000"/></mask></defs>
  <rect width="512" height="512" fill="url(#lgbg)"/>
  <circle class="orbit" cx="256" cy="256" r="178" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="10" stroke-dasharray="2 22" stroke-linecap="round"/>
  <g mask="url(#lgcut)"><circle cx="248" cy="262" r="128" fill="#fff"/></g>
  <g class="sat"><circle cx="382" cy="150" r="26" fill="#ff8f86" stroke="#fff" stroke-width="10"/></g>
  <circle class="star s1" cx="160" cy="146" r="7" fill="#fff"/><circle class="star s2" cx="122" cy="214" r="4.5" fill="#fff"/><circle class="star s3" cx="400" cy="380" r="5" fill="#fff"/></svg>`;
}

// ------------------------------------------------------------------ DADOS DERIVADOS
const answered = (e) => (e?.r ? ALL_IDS.filter((id) => typeof e.r[id] === 'number').length : 0);
const firstUnanswered = (e) => ALL_IDS.findIndex((id) => typeof e?.r?.[id] !== 'number');
function getEntry(d) {
  if (!S.entries[d]) S.entries[d] = { flow: 'none', r: {}, note: '' };
  if (!S.entries[d].r) S.entries[d].r = {};
  return S.entries[d];
}
// Carimba o dia como alterado agora: na sincronização vence a versão mais recente de cada dia.
function touch(d) {
  const e = getEntry(d);
  e.u = Date.now();
  delete S.deleted.entries[d];
  return e;
}
function cleanupEntry(d) {
  const e = S.entries[d];
  if (e && (!e.flow || e.flow === 'none') && !answered(e) && !e.note && !(e.tags || []).length) { delete S.entries[d]; S.deleted.entries[d] = Date.now(); }
}

function cycleInfo(date = TODAY()) {
  const onsets = findOnsets(S.entries);
  let last = [...onsets].reverse().find((o) => o <= date) || null;
  const lp = S.settings.lastPeriod;
  if (lp && lp <= date && (!last || lp > last)) last = lp;
  if (!last) return null;
  const pred = predictNextOnset(S.entries, S.settings, date);
  const len = pred?.len || S.settings.cycleLen || 28;
  const cd = cycleDayFrom(last, date);
  const next = addDays(last, len);
  const daysTo = diffDays(date, next);
  const flow = S.entries[date]?.flow;
  let phase;
  if (flow === 'M' || cd <= (S.settings.periodLen || 5)) phase = { key: 'menses', name: 'Menstruação' };
  else if (daysTo >= 1 && daysTo <= 7) phase = { key: 'pre', name: 'Semana pré-menstrual' };
  else if (daysTo < 1) phase = { key: 'pre', name: 'Menstruação a qualquer momento' };
  else if (cd >= 4 && cd <= 10) phase = { key: 'post', name: 'Semana pós-menstrual' };
  else phase = { key: 'mid', name: 'Fase intermediária' };
  return { last, cd, len, next, daysTo, phase };
}
function predictedSet(from, to) {
  const set = new Set();
  const starts = [];
  const pred = predictNextOnset(S.entries, S.settings, TODAY());
  if (!pred) return { set, starts };
  let n = pred.next;
  for (let k = 0; k < 4; k++) {
    if (n > TODAY()) starts.push(n);
    for (let i = 0; i < (S.settings.periodLen || 5); i++) {
      const d = addDays(n, i);
      if (d > TODAY() && d >= from && d <= to) set.add(d);
    }
    n = addDays(n, pred.len);
  }
  return { set, starts };
}
function streak() {
  let n = 0;
  let d = TODAY();
  if (!answered(S.entries[d])) d = addDays(d, -1);
  while (answered(S.entries[d]) > 0) { n++; d = addDays(d, -1); }
  return n;
}
const topSymptoms = (e, min = 2) => ITEMS.filter((it) => (e?.r?.[it.id] ?? 0) >= min).sort((a, b) => e.r[b.id] - e.r[a.id]);
const needsCrisis = (e) => (e?.r?.[2] ?? 0) >= 5 || (e?.r?.[3] ?? 0) >= 5;
const activeTreatments = (date) => (S.settings.treatments || []).filter((t) => t.start && t.start <= date && (!t.end || t.end >= date));
const crisisCard = (title = 'Você não está sozinha') => `<div class="card crisis"><h3>${title}</h3>${CRISIS_HTML}</div>`;

// ------------------------------------------------------------------ ROTAS E TRANSIÇÕES
const TABS = ['hoje', 'calendario', 'padroes', 'mais'];
const PARENT = { sos: 'hoje', relatorio: 'padroes', ajustes: 'mais', aprender: 'mais', tratamentos: 'mais', checkin: 'hoje' };
const ALIAS = { graficos: 'padroes', resultado: 'padroes', saber: 'aprender' };
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { name: ALIAS[path] || path || 'hoje', params: Object.fromEntries(new URLSearchParams(qs || '')) };
}
function go(hash) { location.hash = `#/${hash}`; }
function direction(from, to) {
  if (!from || from === to) return 'fade';
  if (to === 'checkin' || from === 'onboarding') return 'up';
  if (from === 'checkin') return 'fade';
  const fi = TABS.indexOf(from), ti = TABS.indexOf(to);
  if (fi >= 0 && ti >= 0) return ti > fi ? 'fwd' : 'back';
  if (ti < 0) return 'fwd';
  return 'back';
}
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function transition(fn, dir) {
  if (document.startViewTransition && !reduceMotion() && dir) {
    document.documentElement.dataset.dir = dir;
    document.startViewTransition(fn);
  } else {
    document.documentElement.classList.add('no-vt');
    fn();
  }
}
function onRoute() {
  closeSheet(true);
  clearTimeout(breathT); breathT = null;
  const r = parseHash();
  if (r.name === 'sos' && ui.route !== 'sos') ui.sosFrom = TABS.includes(ui.route) ? ui.route : 'hoje';
  if (!S.settings.onboarded) { draw(); return; }
  const dir = direction(ui.route, r.name);
  if (r.name === 'checkin' && ui.route !== 'checkin') {
    ui.ciReturn = ui.route && !['checkin', 'onboarding'].includes(ui.route) ? ui.route : 'hoje';
    startCheckin(r.params.d || TODAY());
  }
  ui.route = r.name;
  transition(() => { draw(); window.scrollTo(0, 0); focusTitle(); }, dir);
}
const TITLES = { hoje: 'Hoje', calendario: 'Calendário', padroes: 'Padrões', mais: 'Mais', checkin: 'Check-in', sos: 'Caixa SOS', relatorio: 'Relatório', ajustes: 'Ciclo e perfil', tratamentos: 'Tratamentos', aprender: 'Aprender', onboarding: 'Boas-vindas' };
// Leitores de tela: ao trocar de tela o foco vai para o título (sem contorno visível para quem usa toque).
function focusTitle() {
  const h = $app.querySelector('h1');
  if (!h) return;
  h.setAttribute('tabindex', '-1');
  h.focus({ preventScroll: true });
}
const VIEWS = {};
function draw() {
  const r = parseHash();
  const name = S.settings.onboarded ? (Object.hasOwn(VIEWS, r.name) && r.name !== 'onboarding' ? r.name : 'hoje') : 'onboarding';
  document.body.classList.toggle('hide-tabs', name === 'checkin' || name === 'onboarding');
  document.title = `${TITLES[name] || 'Lúnea'} — Lúnea`;
  const tab = TABS.includes(name) ? name : PARENT[name];
  document.querySelectorAll('.tabbar a[data-tab]').forEach((a) => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $app.innerHTML = VIEWS[name](r.params);
  afterDraw();
}
// Mostra os botões de login que estiverem configurados (Google e/ou Apple); sem nenhum, some com o cartão.
async function setupLoginButtons(gb) {
  const box = gb.closest('.cloud-card, .ob-cloud');
  const ab = document.getElementById('abtn');
  const [g, a] = await Promise.all([
    cloud.renderGoogleButton(gb, { dark: isDark() }).catch(() => false),
    cloud.appleAvailable().catch(() => false),
  ]);
  if (!g) gb.remove();
  if (ab) { if (a) ab.hidden = false; else ab.remove(); }
  if (!g && !a) box?.remove();
}
function refresh() {
  const y = window.scrollY;
  if (breathT) breathStop(); // a tela será redesenhada: o exercício recomeça do botão
  draw();
  window.scrollTo(0, y);
}
function afterDraw() {
  const gb = document.getElementById('gbtn');
  if (gb) setupLoginButtons(gb);
  document.querySelectorAll('.login-btns').forEach((b) => { b.inert = b.classList.contains('locked'); });
  // estado selecionado também para leitores de tela (não só pela cor)
  $app.querySelectorAll('.seg button, button.chip, .opt').forEach((b) => b.setAttribute('aria-pressed', b.classList.contains('on') || b.classList.contains('sel') ? 'true' : 'false'));
  $app.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion() || !Number.isFinite(target) || target === 0) return;
    const t0 = performance.now(), dur = 700;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  $app.querySelectorAll('svg.scrub').forEach(attachScrub);
  $app.querySelectorAll('[data-w]').forEach((el) => requestAnimationFrame(() => requestAnimationFrame(() => { el.style.width = el.dataset.w; })));
}

function attachScrub(svg) {
  const g = svg.querySelector('.scrub-g');
  if (!g) return;
  const pts = JSON.parse(g.dataset.pts || '[]');
  if (!pts.length) return;
  const line = g.querySelector('.scrub-line'), dot = g.querySelector('.scrub-dot'), tip = g.querySelector('.scrub-tip');
  const vb = svg.viewBox.baseVal;
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * vb.width;
    let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
    g.style.opacity = 1;
    line.setAttribute('x1', best[0]); line.setAttribute('x2', best[0]);
    dot.setAttribute('cx', best[0]); dot.setAttribute('cy', best[1]);
    const tx = Math.min(vb.width - 45, Math.max(45, best[0]));
    tip.setAttribute('transform', `translate(${tx},${Math.max(52, best[1])})`);
    tip.querySelector('.t1').textContent = best[2];
    tip.querySelector('.t2').textContent = `${String(best[3]).replace('.', ',')} — ${SCALE[Math.min(5, Math.max(0, Math.round(best[3]) - 1))].label}`;
  };
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', () => { g.style.opacity = 0; });
}
let tipEl = null;
function showTip(el) {
  tipEl?.remove();
  tipEl = document.createElement('div');
  tipEl.className = 'tipbubble';
  tipEl.textContent = el.dataset.tip;
  document.body.appendChild(tipEl);
  const r = el.getBoundingClientRect();
  const w = tipEl.offsetWidth;
  tipEl.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2))}px`;
  tipEl.style.top = `${r.top + scrollY - tipEl.offsetHeight - 8}px`;
  $app.querySelectorAll('.cm-c.sel').forEach((c) => c.classList.remove('sel'));
  el.classList.add('sel');
  clearTimeout(showTip.t);
  showTip.t = setTimeout(() => { tipEl?.remove(); el.classList.remove('sel'); }, 2200);
}

// ------------------------------------------------------------------ FOLHAS E DIÁLOGOS
let sheetClose = null;
function openSheet(html, onClose) {
  closeSheet(true);
  const opener = document.activeElement;
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><div class="grab"></div><button class="sheet-x" type="button" aria-label="Fechar">${I.close}</button>${html}</div>`;
  document.body.appendChild(scrim);
  scrim.addEventListener('click', (e) => { if (e.target === scrim || e.target.closest('.sheet-x')) closeSheet(); });
  const sh = scrim.querySelector('.sheet');
  const h = sh.querySelector('h2');
  if (h) { h.id = 'sheet-title'; sh.setAttribute('aria-labelledby', 'sheet-title'); }
  sh.focus({ preventScroll: true });
  // mantém o Tab dentro da folha enquanto ela está aberta
  sh.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...sh.querySelectorAll('button, a[href], input, select, textarea')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sh)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  let startY = null;
  sh.addEventListener('touchstart', (e) => { if (sh.scrollTop <= 0) startY = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', (e) => { if (startY != null) sh.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - startY)}px)`; }, { passive: true });
  sh.addEventListener('touchend', (e) => {
    if (startY == null) return;
    const dy = e.changedTouches[0].clientY - startY;
    startY = null;
    if (dy > 90) closeSheet(); else sh.style.transform = '';
  });
  sheetClose = () => {
    scrim.classList.add('closing');
    setTimeout(() => scrim.remove(), 220);
    onClose?.();
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
  };
  return scrim;
}
function closeSheet(instant = false) {
  if (!sheetClose) return;
  const f = sheetClose;
  sheetClose = null;
  if (instant) document.querySelectorAll('.scrim').forEach((s) => s.remove());
  else f();
  flushRefresh();
}
function confirmSheet({ title, body, ok = 'Confirmar', danger = false, overLock = false }) {
  return new Promise((resolve) => {
    let result = false;
    const scrim = openSheet(`<div class="dialog"><h2>${esc(title)}</h2><p class="sub" style="margin-top:8px">${body}</p>
      <div class="row"><button class="btn" data-dlg="0">Cancelar</button><button class="btn ${danger ? 'coral' : 'primary'}" data-dlg="1">${esc(ok)}</button></div></div>`, () => resolve(result));
    if (overLock) scrim.classList.add('over-lock');
    scrim.querySelectorAll('[data-dlg]').forEach((b) => b.addEventListener('click', () => { result = b.dataset.dlg === '1'; closeSheet(); }));
  });
}

// ------------------------------------------------------------------ HOJE
function greeting() {
  const h = new Date().getHours();
  const g = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const n = (S.settings.name || '').trim().split(' ')[0];
  return n ? `${g}, ${esc(n)}` : g;
}
function avatarInner(size = 20) {
  const n = (S.settings.name || '').trim();
  return n ? esc(n[0].toUpperCase()) : sized(I.heart, size);
}

const PHASE_TIPS = {
  menses: ['Descanso também conta', 'Calor local, hidratação e movimento leve costumam aliviar as cólicas. Se o humor está melhorando, registre: isso faz parte do seu padrão.'],
  post: ['Sua janela de energia', 'Muita gente se sente melhor nesta semana. Bom momento para adiantar tarefas difíceis e planejar uma semana pré-menstrual mais leve.'],
  mid: ['Entre as fases', 'Os dias sem sintomas também contam: são eles que mostram a diferença entre antes e depois da menstruação.'],
  pre: ['Seja gentil com você', 'É quando os sintomas costumam aparecer. Se puder, alivie a agenda, avise pessoas próximas e deixe a Caixa SOS à mão.'],
};
function symptomOnset() {
  const onsets = findOnsets(S.entries);
  if (onsets.length < 2) return null;
  const prof = averageProfile(onsets, signalFn(S.entries, 'core')).filter((p) => p.cd < 0 && p.mean != null && p.n >= 2);
  let start = null;
  for (let i = prof.length - 1; i >= 0; i--) { if (prof[i].mean >= 3) start = prof[i].cd; else if (start != null) break; }
  return start;
}
function predictionRange(info) {
  const lens = cycleLengths(findOnsets(S.entries)).slice(-6);
  if (lens.length < 2 || Math.min(...lens) === Math.max(...lens)) return null;
  return [addDays(info.last, Math.min(...lens)), addDays(info.last, Math.max(...lens))];
}
function phaseCard(info) {
  const k = info.phase.key;
  const [title, tip] = PHASE_TIPS[k];
  const lines = [];
  const so = symptomOnset();
  if (so != null) {
    const until = info.daysTo + so;
    lines.push([I.sparkle, `Seus sintomas emocionais costumam começar por volta do <b>dia −${-so}</b>${until > 0 && until <= 21 ? ` — daqui a <b>~${plural(until, 'dia', 'dias')}</b>` : until <= 0 && info.daysTo > 0 ? ' — você está nessa janela agora' : ''}.`]);
  }
  const ov = addDays(info.next, -14);
  const ovd = diffDays(TODAY(), ov);
  if (k !== 'menses' && ovd >= 0 && ovd <= 10) lines.push([I.moon, ovd ? `Ovulação estimada em <b>${fmtShort(ov)}</b> (em ${plural(ovd, 'dia', 'dias')}).` : 'Ovulação estimada para <b>hoje</b>.']);
  else if (k === 'mid' || k === 'pre') lines.push([I.moon, 'Fase lútea: depois da ovulação. Em quem tem TDPM, é aqui que o cérebro reage mais às oscilações hormonais.']);
  const rg = predictionRange(info);
  if (rg && info.daysTo > 0) lines.push([I.drop, `Próxima menstruação provável entre <b>${fmtShort(rg[0])}</b> e <b>${fmtShort(rg[1])}</b>.`]);
  return `<div class="card phase-card ${k}"><span class="pc-orb"></span><span class="tag">Hoje no seu ciclo</span><h3>${title}</h3><p>${tip}</p>
    ${lines.length ? `<ul class="pc-list">${lines.map(([ic, l], i) => `<li style="--i:${i}">${sized(ic, 16)}<span>${l}</span></li>`).join('')}</ul>` : ''}
    ${k === 'pre' ? '<a class="btn sm" href="#/sos">Abrir Caixa SOS</a>' : ''}</div>`;
}

VIEWS.hoje = function viewToday() {
  const today = TODAY();
  const info = cycleInfo(today);
  const e = S.entries[today];
  const n = answered(e);
  let h = `<div class="view stagger">
    <div class="head"><div class="grow"><div class="eyebrow">${fmtLong(today)}</div><h1>${greeting()}</h1></div><button class="icon-btn theme-tg" data-act="theme-toggle" aria-label="Alternar tema claro/escuro">${isDark() ? I.sun : I.moon}</button><a class="avatar" href="#/mais" aria-label="Perfil">${avatarInner()}</a></div>`;
  if (!(S.settings.name || '').trim() && !S.settings.skipName) h += `<div class="card name-card"><b>Como podemos te chamar?</b><div class="row" style="margin-top:10px"><input type="text" id="hoje-name" maxlength="40" placeholder="Seu nome" class="grow"><button class="btn primary sm" data-act="save-name">Salvar</button></div><button class="link-btn" data-act="skip-name">Agora não</button></div>`;

  if (info) {
    let sub;
    if (info.phase.key === 'menses') sub = info.daysTo > 0 ? `Próximo ciclo em ~${info.daysTo} dias` : 'Bom descanso';
    else if (info.daysTo > 1) sub = `Menstruação em <b>${info.daysTo} dias</b>`;
    else if (info.daysTo === 1) sub = 'Menstruação prevista para <b>amanhã</b>';
    else if (info.daysTo === 0) sub = 'Menstruação prevista para <b>hoje</b>';
    else sub = `${plural(-info.daysTo, 'dia', 'dias')} além da previsão`;
    h += `<div class="hero">${cycleRing(info.cd, info.len, S.settings.periodLen)}
      <div class="hero-center"><span class="label">Dia do ciclo</span><span class="big" data-count="${info.cd}">${info.cd}</span>
      <span class="phase ${info.phase.key}">${info.phase.name}</span><span class="sub">${sub}</span></div></div>`;
  } else {
    h += `<div class="card empty"><div class="art">${logoSVG(true)}</div><h2>Vamos conhecer seu ciclo</h2>
      <p>Marque o dia em que sua última menstruação começou para ver o anel do ciclo e as previsões.</p>
      <button class="btn primary" data-act="day" data-d="${today}">${I.drop} Registrar menstruação</button></div>`;
  }

  h += `<div class="quick">
    <button data-act="day" data-d="${today}"><i class="qi-coral">${I.drop}</i>Fluxo</button>
    <a href="#/checkin"><i class="qi-tide">${I.smile}</i>Sintomas</a>
    <a href="#/padroes"><i class="qi-foam">${I.chart}</i>Padrões</a>
    <a href="#/sos" class="sos"><i class="qi-sos">${I.life}</i>SOS</a></div>`;
  if (info) h += phaseCard(info);

  const { set: predSet } = predictedSet(addDays(today, -3), addDays(today, 3));
  h += '<div class="week">';
  for (let k = -3; k <= 3; k++) {
    const d = addDays(today, k);
    const de = S.entries[d];
    const cls = [d === today ? 'today' : '', de?.flow === 'M' ? 'menses' : de?.flow === 'S' ? 'spot' : predSet.has(d) ? 'pred' : ''].join(' ');
    h += `<button class="${cls}" data-act="day" data-d="${d}"><span>${WD3[parseISO(d).getUTCDay()]}</span><b>${parseISO(d).getUTCDate()}</b><i class="dot ${answered(de) ? 'on' : ''}"></i></button>`;
  }
  h += '</div>';

  if (n === 0) {
    h += `<a class="checkin-cta" href="#/checkin"><div class="txt"><b>Como você está hoje?</b><span>Check-in rápido · menos de 1 minuto</span></div><span class="go">${I.right}</span></a>`;
  } else if (n < ALL_IDS.length) {
    h += `<a class="checkin-cta" href="#/checkin"><div class="txt"><b>Continuar check-in</b><span>${n} de ${ALL_IDS.length} respondidas</span></div><span class="go">${I.right}</span></a>`;
  } else {
    const top = topSymptoms(e).slice(0, 5);
    h += `<div class="card"><div class="done-card"><span class="check-ic">${I.check}</span><div class="grow"><h3>Check-in de hoje feito</h3>
      <small>${top.length ? 'Destaques do dia:' : 'Nenhum sintoma relevante hoje.'}</small></div><a class="btn sm" href="#/checkin">Editar</a></div>
      ${top.length ? `<div class="chips" style="margin-top:12px">${top.map((it) => `<span class="chip"><i style="background:var(--s${e.r[it.id]})"></i>${esc(it.short)}</span>`).join('')}</div>` : ''}</div>`;
  }
  if (needsCrisis(e)) h += crisisCard();

  const res = analyzeAll(S.entries, today);
  const st = streak();
  const pct = Math.min(1, res.analyzable / 2);
  h += `<div class="card journey"><div class="meter"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15" fill="none" stroke-width="4"/>
      ${pct > 0 ? `<circle class="val" cx="18" cy="18" r="15" fill="none" stroke-width="4" stroke-linecap="round" pathLength="1" style="stroke-dasharray:${pct} 1"/>` : ''}</svg><b>${Math.min(res.analyzable, 2)}/2</b></div>
    <div class="grow"><h3>${res.analyzable >= 2 ? 'Sua análise está pronta' : 'Rumo à sua análise'}</h3>
    <small>${res.analyzable >= 2 ? 'Já há ciclos suficientes para o C-PASS. Veja em Padrões.' : `São necessários 2 ciclos completos registrados. Você tem ${plural(res.analyzable, 'ciclo analisável', 'ciclos analisáveis')}.`}</small>
    ${st > 1 ? `<div class="streak" style="margin-top:4px">${sized(I.flame, 16)} ${st} dias seguidos</div>` : ''}</div></div>`;

  h += `<div class="section-title">Para você</div><div class="insights">${ARTICLES.map((a, i) => `<a class="insight c${i % 6}" href="#/aprender?a=${a.id}"><span class="tag">${esc(a.tag)}</span><b>${esc(a.title)}</b><span>${esc(a.lead)}</span></a>`).join('')}</div>`;
  if (S.settings.demo) h += '<div class="card flat"><small>Você está vendo <b>dados de exemplo</b>. Apague em Mais → Seus dados quando quiser começar.</small></div>';
  return h + '</div>';
};

function openDay(d) {
  if (!isISODate(d)) return;
  const today = TODAY();
  const e = S.entries[d] || { flow: 'none', r: {} };
  const info = cycleInfo(d);
  const n = answered(e);
  const future = d > today;
  const top = topSymptoms(e).slice(0, 8);
  const flowSeg = future ? '' : `<div class="section-title" style="margin-top:6px">Sangramento</div>
    <div class="seg coral">${[['none', 'Nenhum'], ['S', 'Escape'], ['M', 'Menstruação']].map(([v, l]) => `<button class="${(e.flow || 'none') === v ? 'on' : ''}" aria-pressed="${(e.flow || 'none') === v}" data-flow="${v}">${l}</button>`).join('')}</div>`;
  let body;
  if (future) body = '<p class="muted">Dia futuro. Os registros ficam disponíveis no próprio dia.</p>';
  else if (n) body = `<div class="section-title">Sintomas (${n}/${ALL_IDS.length})</div>${top.length ? `<div class="chips">${top.map((it) => `<span class="chip"><i style="background:var(--s${e.r[it.id]})"></i>${esc(it.short)} · ${e.r[it.id]}</span>`).join('')}</div>` : '<p class="muted">Sem sintomas relevantes neste dia.</p>'}`;
  else body = '<p class="muted" style="margin-top:6px">Nenhum sintoma registrado neste dia.</p>';
  const note = e.note ? `<div class="section-title">Anotação</div><p>${esc(e.note)}</p>` : '';
  const scrim = openSheet(`<h2>${d === today ? 'Hoje' : fmtLong(d)}</h2><div class="sub">${info ? `Dia ${info.cd} do ciclo · ${info.phase.name}` : 'Marque a menstruação para definir o ciclo'}</div>
    ${flowSeg}${body}${note}
    ${future ? '' : `<button class="btn primary block" style="margin-top:18px" data-sheet-go="${d}">${n ? `${I.edit} Editar registro` : `${I.plus} Registrar sintomas`}</button>`}`, () => refresh());
  scrim.querySelectorAll('[data-flow]').forEach((b) => b.addEventListener('click', () => {
    const en = touch(d);
    en.flow = b.dataset.flow;
    en.flowSet = true;
    cleanupEntry(d);
    save();
    haptic();
    scrim.querySelectorAll('[data-flow]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    toast(b.dataset.flow === 'M' ? 'Menstruação registrada' : b.dataset.flow === 'S' ? 'Escape registrado' : 'Sem sangramento');
  }));
  scrim.querySelector('[data-sheet-go]')?.addEventListener('click', () => { closeSheet(true); go(`checkin?d=${d}`); });
}

// ------------------------------------------------------------------ CHECK-IN GUIADO (por seções)
const FACTORS = [['sono_ruim', 'Dormi mal'], ['sono_bom', 'Dormi bem'], ['exercicio', 'Exercício'], ['cafeina', 'Cafeína'], ['alcool', 'Álcool'], ['estresse', 'Estresse alto'], ['conflito', 'Conflito'], ['remedio', 'Tomei o remédio'], ['sexo', 'Relação sexual'], ['doente', 'Doente']];
const sectionIndexOf = (id) => SECTIONS.findIndex((s) => s.ids.includes(id));
function firstStep(d) {
  const e = S.entries[d];
  if (!e) return 'flow';
  const n = answered(e);
  if (n === 0) return e.flowSet ? 'mode' : 'flow';
  if (n >= ALL_IDS.length) return 'done';
  return sectionIndexOf(ALL_IDS[firstUnanswered(e)]);
}
function startCheckin(d) {
  if (!isISODate(d) || d > TODAY()) d = TODAY();
  ui.ci = { d, step: firstStep(d), dir: '', p: 0, celebrate: false };
}
function ciGo(step, dir = 'fwd') {
  if (step === 'done' && typeof ui.ci.step === 'number') ui.ci.celebrate = true;
  ui.ci.step = step;
  ui.ci.dir = dir;
  draw();
  window.scrollTo(0, 0);
}
function nextAfterFlow() {
  const e = S.entries[ui.ci.d];
  const n = answered(e);
  if (n >= ALL_IDS.length) return 'done';
  if (n === 0) return 'mode';
  return sectionIndexOf(ALL_IDS[firstUnanswered(e)]);
}
function scaleRow(id, cur) {
  const it = itemById[id];
  return `<div class="srow ${cur ? 'done' : ''}" data-row="${id}"><div class="srow-t"><b>${esc(it.short)}</b><span class="lbl">${cur ? SCALE[cur - 1].label : 'toque para avaliar'}</span></div>
    <small>${esc(it.text)}</small>
    <div class="dots6" role="radiogroup" aria-label="${esc(it.short)}">${SCALE.map((s) => `<button class="d6 v${s.v} ${cur === s.v ? 'on' : ''}" role="radio" aria-checked="${cur === s.v}" aria-label="${s.v} ${s.label}" data-act="ci-set" data-id="${id}" data-v="${s.v}">${s.v}</button>`).join('')}</div></div>`;
}

VIEWS.checkin = function viewCheckin() {
  if (!ui.ci) startCheckin(parseHash().params.d || TODAY());
  const { d, step, dir } = ui.ci;
  const e = S.entries[d] || { r: {} };
  const isToday = d === TODAY();
  const total = SECTIONS.length + 2;
  const pos = step === 'flow' ? 0 : step === 'mode' ? 1 : step === 'done' ? total : step + 2;
  const p = `${((pos / total) * 100).toFixed(1)}%`;
  const prevP = ui.ci.p || '0%';
  ui.ci.p = p;
  const top = `<div class="ci-top"><button class="icon-btn" data-act="ci-close" aria-label="Fechar">${I.close}</button>
    <div class="grow">${isToday ? 'Check-in de hoje' : fmtLong(d)}</div><span class="ci-count">${answered(e)}/${ALL_IDS.length}</span></div>
    <div class="pbar"><i style="width:${prevP}" data-w="${p}"></i></div>`;
  let body = '';
  let foot = '';
  if (step === 'flow') {
    const known = e.flowSet || answered(e) > 0;
    const opts = [['none', 'Não', 'Sem sangramento', I.minus, 'fl0'], ['S', 'Escape', 'Só manchas ou sangramento leve', I.drop, 'flS'], ['M', 'Menstruação', 'Fluxo menstrual', I.drop, 'flM']];
    body = `<div class="ci-kicker">Sangramento</div><div class="ci-q">${isToday ? 'Você teve sangramento hoje?' : 'Teve sangramento neste dia?'}</div>
      <div class="ci-help">Marque “Menstruação” já no 1º dia do fluxo — é ele que marca o início de cada ciclo.</div>
      <div class="opts">${opts.map(([v, l, s, icon, c]) => `<button class="opt big ${known && (e.flow || 'none') === v ? 'sel' : ''}" data-act="ci-flow" data-v="${v}"><span class="n ${c}">${icon}</span><span class="l">${l}<small class="muted">${s}</small></span></button>`).join('')}</div>`;
    if (answered(e)) foot = `<button class="btn primary" data-act="ci-go" data-s="0">Ver sintomas ${I.right}</button>`;
  } else if (step === 'mode') {
    body = `<div class="ci-kicker">Seu dia</div><div class="ci-q">Como foi o seu dia?</div>
      <div class="ci-help">Registrar os dias tranquilos é tão importante quanto os difíceis: é a comparação entre as fases que revela o padrão.</div>
      <div class="opts"><button class="opt big" data-act="ci-calm"><span class="n calm">${I.sun}</span><span class="l">Dia tranquilo<small class="muted">Nenhum sintoma — marca tudo como “Nenhuma” (dá para ajustar depois)</small></span></button>
      <button class="opt big" data-act="ci-go" data-s="0"><span class="n sym">${I.cloud}</span><span class="l">Tive sintomas<small class="muted">5 telas rápidas, um toque por item</small></span></button></div>`;
    foot = `<button class="btn ghost" data-act="ci-back">${I.left} Voltar</button>`;
  } else if (step === 'done') {
    const tops = topSymptoms(e);
    const n = answered(e);
    const tags = e.tags || [];
    body = `<div class="ci-done"><div class="badge-ok">${ui.ci.celebrate ? '<div class="confetti">' + Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 25.7}deg;--d:${(i % 3) * 60}ms;--c:var(--${['coral', 'tide', 'foam', 'sun', 'primary'][i % 5]})"></i>`).join('') + '</div>' : ''}<svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>
      <div class="ci-q">${n >= ALL_IDS.length ? 'Check-in salvo!' : 'Quase lá!'}</div><div class="ci-help">${n >= ALL_IDS.length ? 'Cada dia registrado deixa sua análise mais precisa.' : `Faltam ${ALL_IDS.length - n} itens para completar o dia.`}</div></div>
      ${n < ALL_IDS.length ? `<button class="btn primary block" data-act="ci-resume">Completar os ${ALL_IDS.length - n} itens</button>` : ''}
      ${tops.length ? `<div class="section-title">Destaques do dia · toque para ajustar</div><div class="sum-list">${tops.slice(0, 6).map((it) => `<button class="sum-item" data-act="ci-go" data-s="${sectionIndexOf(it.id)}" data-dir="back"><span class="n v${e.r[it.id]}">${e.r[it.id]}</span><span>${esc(it.short)}</span><small>${SCALE[e.r[it.id] - 1].label}</small></button>`).join('')}</div>` : n ? '<p class="muted" style="text-align:center">Nenhum sintoma relevante hoje. Que bom!</p>' : ''}
      ${needsCrisis(e) ? crisisCard() : ''}
      <div class="section-title">O que mais aconteceu? <small style="text-transform:none;letter-spacing:0;font-weight:600">(opcional)</small></div>
      <div class="chips factors">${FACTORS.map(([k, l]) => `<button class="chip ${tags.includes(k) ? 'on' : ''}" data-act="ci-tag" data-k="${k}">${l}</button>`).join('')}</div>
      <label class="field" style="margin-top:16px"><span>Anotação (opcional)</span><textarea data-note="${d}" maxlength="4000" placeholder="Algo marcante? Remédios, eventos, sono…">${esc(e.note || '')}</textarea></label>`;
    foot = `<button class="btn" data-act="ci-go" data-s="0" data-dir="back">${I.edit} Editar respostas</button><button class="btn primary" data-act="ci-close">Concluir</button>`;
  } else {
    const sec = SECTIONS[step];
    const last = step === SECTIONS.length - 1;
    body = `<div class="ci-kicker">Etapa ${step + 1} de ${SECTIONS.length}</div><div class="ci-q">${esc(sec.title)}</div>
      <div class="ci-help">${step === SECTIONS.length - 1 ? 'Quanto os problemas acima atrapalharam seu dia?' : 'Avalie como foi o dia todo.'} <span class="scale-legend">1 nenhuma · 2 mínima · 3 leve · 4 média · 5 forte · 6 extrema</span></div>
      <div class="srows">${sec.ids.map((id) => scaleRow(id, e.r?.[id])).join('')}</div>
      <button class="btn ghost block" data-act="ci-none" style="margin-top:6px">${I.check} Nada disso ${isToday ? 'hoje' : 'neste dia'}</button>`;
    foot = `<button class="btn ghost" data-act="ci-back">${I.left}</button><button class="btn primary grow" data-act="ci-next" id="ci-next">${last ? 'Concluir' : 'Próximo'} ${I.right}</button>`;
  }
  return `<div class="ci">${top}<div class="ci-body ${dir}">${body}</div>${foot ? `<div class="ci-foot">${foot}</div>` : ''}</div>`;
};

// ------------------------------------------------------------------ CALENDÁRIO
VIEWS.calendario = function viewCalendar() {
  const today = TODAY();
  if (!ui.calMonth) ui.calMonth = today.slice(0, 7);
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = `${ui.calMonth}-01`;
  const gridStart = addDays(first, -parseISO(first).getUTCDay());
  const gridEnd = addDays(gridStart, 41);
  const onsets = findOnsets(S.entries);
  const { set: predSet, starts: predStarts } = predictedSet(gridStart, gridEnd);
  const allStarts = [...onsets, ...predStarts].sort();
  const ovSet = new Set(allStarts.slice(1).map((o) => addDays(o, -14)));

  let grid = WD1.map((w) => `<div class="cal-wd">${w}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = addDays(gridStart, i);
    if (i === 35 && d.slice(0, 7) !== ui.calMonth) break;
    const e = S.entries[d];
    const cls = ['cal-d'];
    if (d.slice(0, 7) !== ui.calMonth) cls.push('out');
    if (d === today) cls.push('today');
    if (d > today) cls.push('future');
    if (e?.flow === 'M') cls.push('menses');
    else {
      if (e?.flow === 'S') cls.push('spot');
      if (predSet.has(d)) cls.push('pred');
      if (ovSet.has(d)) cls.push('ov');
      const nx = allStarts.find((o) => o > d);
      const pv = [...onsets].reverse().find((o) => o <= d);
      if (nx && diffDays(d, nx) <= 7) cls.push('pre');
      else if (pv) { const cd = cycleDayFrom(pv, d); if (cd >= 4 && cd <= 10) cls.push('post'); }
    }
    const emo = e?.r ? Math.max(0, ...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => e.r[id] || 0)) : 0;
    grid += `<button class="${cls.join(' ')}" data-act="day" data-d="${d}">${parseISO(d).getUTCDate()}${emo >= 2 ? `<i class="bar v${emo}"></i>` : ''}</button>`;
  }
  const anim = ui.calAnim ? `anim-${ui.calAnim}` : '';
  ui.calAnim = '';

  const lens = cycleLengths(onsets);
  const periodLens = onsets.map((o) => { let k = 0; while (['M', 'S'].includes(S.entries[addDays(o, k)]?.flow)) k++; return Math.max(k, 1); });
  const info = cycleInfo(today);
  const rows = onsets.map((o, i) => ({ o, len: i < onsets.length - 1 ? diffDays(o, onsets[i + 1]) : null, pl: periodLens[i] }));
  const scale = Math.max(35, ...rows.map((r) => r.len || 0), info?.cd || 0);
  const w = (x) => `${((Math.max(0, x) / scale) * 100).toFixed(1)}%`;
  let cyc = '';
  for (const r of rows.slice(-6).reverse()) {
    const L = r.len ?? diffDays(r.o, today) + 1;
    cyc += `<div class="cyc"><b>${fmtShort(r.o)}</b><div class="cyc-bar"><i style="left:0;width:${w(L)};background:var(--ring-mid)"></i>
      <i class="m" style="left:0;width:${w(Math.min(r.pl, L))}"></i>${r.len ? `<i class="p" style="left:${w(r.len - 7)};width:${w(7)}"></i>` : ''}</div>
      <span class="len">${r.len ? `${r.len} dias` : 'atual'}</span></div>`;
  }
  const avgLen = lens.length ? Math.round(mean(lens)) : null;
  const avgPer = periodLens.length ? Math.round(mean(periodLens)) : null;

  return `<div class="view stagger">
    <div class="head"><div class="grow"><h1>Calendário</h1></div><button class="icon-btn" data-act="cal-today" aria-label="Ir para hoje">${I.cal}</button></div>
    <div class="card">
      <div class="cal-head"><button class="icon-btn" data-act="cal-prev" aria-label="Mês anterior">${I.left}</button><h2>${MONTHS[m - 1]} ${y}</h2><button class="icon-btn" data-act="cal-next" aria-label="Próximo mês">${I.right}</button></div>
      <div class="cal-grid ${anim}">${grid}</div>
      <div class="legend"><span><i class="lg-box" style="background:var(--coral)"></i>menstruação</span><span><i class="lg-box" style="outline:2px dashed var(--coral);outline-offset:-2px"></i>prevista</span>
      <span><i class="lg-box" style="background:var(--tide-soft)"></i>semana pré</span><span><i class="lg-box" style="background:var(--foam-soft)"></i>semana pós</span><span><i class="lg-ov"></i>ovulação estimada</span>
      <span><i class="lg-line" style="--c:var(--s5)"></i>intensidade emocional</span></div>
    </div>
    <div class="card"><div class="card-head"><h2>Seus ciclos</h2></div>
      <div class="stats" style="margin:0 0 16px"><div><b data-count="${avgLen || 0}">${avgLen ?? '—'}</b><span>ciclo médio (dias)</span></div><div><b data-count="${avgPer || 0}">${avgPer ?? '—'}</b><span>menstruação (dias)</span></div><div><b data-count="${onsets.length}">${onsets.length}</b><span>ciclos registrados</span></div></div>
      ${cyc ? `<div class="cycles">${cyc}</div><div class="legend"><span><i class="lg-box" style="background:var(--coral)"></i>sangramento</span><span><i class="lg-box" style="background:var(--tide)"></i>7 dias antes da menstruação</span></div>` : '<p class="muted" style="margin:0">Marque o primeiro dia da menstruação para começar o histórico.</p>'}
    </div></div>`;
};

// ------------------------------------------------------------------ PADRÕES
const TONE = { neutral: 'info', strong: 'alert', mid: 'warn', soft: 'ok' };
// Explica por que ciclos com muitos sintomas não entraram como TDPM (maioria dos ciclos e prejuízo funcional).
function dxNotes(res) {
  const n = [];
  if (res.analyzable >= 2 && res.nPMDD) n.push(`${res.nPMDD} de ${plural(res.analyzable, 'ciclo analisado cumpre', 'ciclos analisados cumprem')} todos os critérios.`);
  if (res.pmddMinority) n.push('O DSM-5 pede o padrão na maioria dos ciclos; continue registrando.');
  if (res.nNoImpair > 0) n.push(`${plural(res.nNoImpair, 'ciclo teve', 'ciclos tiveram')} 5 ou mais grupos de sintomas cíclicos, mas sem prejuízo no trabalho, nas atividades ou nas relações (últimas perguntas do check-in).`);
  return n.length ? `<p style="margin-top:8px"><small>${n.join(' ')}</small></p>` : '';
}
function signalOptions() {
  const o = [['core', 'Emocionais centrais']];
  for (const d of DOMAINS) o.push(['d:' + d.key, d.name]);
  for (const it of ITEMS.filter((i) => i.id <= 21)) o.push(['i:' + it.id, it.short]);
  return o;
}
const signalLabel = (sig) => signalOptions().find(([k]) => k === sig)?.[1] || '';
const signalChips = () => `<div class="chip-scroll">${signalOptions().map(([k, l]) => `<button class="chip ${ui.signal === k ? 'on' : ''}" data-act="signal" data-s="${k}">${esc(l)}</button>`).join('')}</div>`;
function signalMet(c, sig) {
  if (sig === 'core') return DOMAINS.filter((d) => d.core).some((d) => c.domains[d.key].meets);
  if (sig.startsWith('d:')) return c.domains[sig.slice(2)].meets;
  return c.items[Number(sig.slice(2))].meets;
}
function domainRowsFor(cycles) {
  return DOMAINS.map((d) => {
    const ids = ITEMS.filter((i) => i.domain === d.key).map((i) => i.id);
    const pre = [], post = [];
    let met = 0;
    for (const c of cycles) {
      const p = ids.map((id) => c.items[id].preMean).filter((v) => v != null);
      const q = ids.map((id) => c.items[id].postMean).filter((v) => v != null);
      if (p.length) pre.push(Math.max(...p));
      if (q.length) post.push(Math.max(...q));
      if (c.domains[d.key].meets) met++;
    }
    return { name: d.name, core: d.core, pre: mean(pre), post: mean(post), met: met ? `${met}/${cycles.length} ciclos` : '' };
  });
}

VIEWS.padroes = function viewPatterns(params) {
  if (['geral', 'ciclos', 'sintomas', 'mapa'].includes(params.t)) ui.ptab = params.t;
  const today = TODAY();
  const res = analyzeAll(S.entries, today);
  const st = STATUS_TEXT[res.status];
  const days = Object.values(S.entries).filter((x) => answered(x) > 0).length;
  let h = `<div class="view stagger">
    <div class="head"><div class="grow"><h1>Padrões</h1></div><a class="icon-btn" href="#/relatorio" aria-label="Relatório">${I.file}</a></div>
    <div class="status-hero ${TONE[st.tone] || 'info'}"><span class="tag">Análise C-PASS · DSM-5-TR</span><h2>${esc(st.title)}</h2><p>${esc(st.body)}</p>${dxNotes(res)}
      <div class="stats"><div><b data-count="${res.analyzable}">${res.analyzable}</b><span>ciclos analisáveis (mín. 2)</span></div><div><b data-count="${res.nPMDD}">${res.nPMDD}</b><span>compatíveis com TDPM</span></div><div><b data-count="${days}">${days}</b><span>dias registrados</span></div></div></div>`;
  if (!res.onsets.length || days < 3) {
    return h + `<div class="card empty"><div class="art">${logoSVG(true)}</div><h2>Seus gráficos aparecem aqui</h2><p>Faça o check-in diário e marque a menstruação. Com alguns dias registrados você já vê as primeiras curvas.</p><a class="btn primary" href="#/checkin">${I.plus} Fazer check-in</a></div></div>`;
  }
  const tabs = [['geral', 'Resumo'], ['ciclos', 'Ciclos'], ['sintomas', 'Sintomas'], ['mapa', 'Mapa']];
  h += `<div class="seg">${tabs.map(([k, l]) => `<button class="${ui.ptab === k ? 'on' : ''}" data-act="ptab" data-t="${k}">${l}</button>`).join('')}</div><div class="tab-pane">`;
  const analyzable = res.cycles.filter((c) => c.sufficient);
  const withData = res.cycles.filter((c) => c.coverage.pre + c.coverage.post > 0);
  const fn = signalFn(S.entries, ui.signal);

  if (ui.ptab === 'geral') {
    const prof = averageProfile(res.onsets, fn);
    const preV = mean(prof.filter((p) => p.cd >= -7 && p.cd <= -1 && p.mean != null).map((p) => p.mean));
    const postV = mean(prof.filter((p) => p.cd >= 4 && p.cd <= 10 && p.mean != null).map((p) => p.mean));
    let insight = '';
    if (preV != null && postV != null) {
      const diff = preV - postV;
      insight = diff >= 0.5 ? `Na semana pré-menstrual, a intensidade média fica <b>${fmtNum(diff)} ponto(s) acima</b> da semana pós-menstrual.`
        : diff <= -0.5 ? 'Aqui os sintomas ficam <b>mais intensos depois</b> da menstruação do que antes.' : 'Não há grande diferença entre a semana pré e a pós-menstrual.';
    }
    h += signalChips();
    h += `<div class="card"><div class="card-head"><div><h2>Seu ciclo em média</h2><small>${esc(signalLabel(ui.signal))} · ${plural(res.onsets.length, 'ciclo', 'ciclos')}</small></div></div>
      ${profileChart(prof)}<p style="margin:10px 0 0;font-size:14px">${insight}</p>
      <div class="legend"><span>dias antes (−) e depois do 1º dia da menstruação</span><span><i class="lg-dash"></i>4 = intensidade média</span></div></div>`;
    const base = analyzable.length ? analyzable : withData;
    h += `<div class="card"><div class="card-head"><div><h2>Antes × depois</h2><small>Grupos de sintomas do DSM-5 · ${analyzable.length ? plural(analyzable.length, 'ciclo analisável', 'ciclos analisáveis') : 'dados parciais'}</small></div></div>
      ${domainBars(domainRowsFor(base))}
      <div class="legend"><span><i class="lg-line" style="--c:var(--tide)"></i>semana pré (−7 a −1)</span><span><i class="lg-line" style="--c:var(--foam)"></i>semana pós (4 a 10)</span></div></div>`;
  } else if (ui.ptab === 'ciclos') {
    h += signalChips();
    const list = [...withData].reverse();
    if (!list.length) h += '<div class="card"><p class="muted" style="margin:0">Ainda não há ciclos com registros nas semanas pré e pós-menstrual.</p></div>';
    for (const c of list) {
      const tr = activeTreatments(c.onset);
      const chips = tr.length ? `<div style="margin:-2px 0 8px">${tr.map((t) => `<span class="treat-band">${esc(t.name)}</span>`).join('')}</div>` : '';
      const sub = c.sufficient ? cycleDxLabel(c) || 'Sem padrão pré-menstrual' : c.diagnosis === 'in_progress' ? 'Em andamento — entra na análise depois do dia 10' : `Dados insuficientes (pré ${c.coverage.pre}/7 · pós ${c.coverage.post}/7 dias)`;
      h += cpassPanel(S.entries, c.onset, fn, { title: `Ciclo de ${fmtShort(c.onset)}`, subtitle: sub, met: c.sufficient ? signalMet(c, ui.signal) : null, chips });
      if (c.sufficient) {
        h += `<details class="article" style="margin-top:-6px"><summary><div class="t"><b style="font-size:14px">Grupos de sintomas neste ciclo</b><small class="muted">${c.count} de 11 cumprem os critérios</small></div>${sized(I.right, 20, 'class="chev"')}</summary>
          <div class="body"><div class="dx-grid">${DOMAINS.map((d) => `<div class="dx ${c.domains[d.key].meets ? 'met' : c.domains[d.key].pme ? 'pme' : ''}"><i>${c.domains[d.key].meets ? '✓' : c.domains[d.key].pme ? '~' : ''}</i>${esc(d.name)}</div>`).join('')}</div>
          <p class="ref" style="margin:10px 0 0">✓ cumpre o C-PASS · ~ piora antes, sem melhora depois</p></div></details>`;
      }
    }
    h += CHART_LEGEND;
  } else if (ui.ptab === 'sintomas') {
    h += signalChips();
    h += `<div class="card"><div class="card-head"><div><h2>${esc(signalLabel(ui.signal))}</h2><small>Todos os ciclos sobrepostos</small></div></div>${overlayChart(res.onsets, fn)}
      <div class="legend"><span><i class="lg-line" style="--c:var(--muted)"></i>cada ciclo</span><span><i class="lg-line" style="--c:var(--tide)"></i>média</span><span><i class="lg-dash"></i>4 = média</span></div></div>`;
    const base = analyzable.length ? analyzable : withData;
    const rank = ITEMS.filter((i) => i.id <= 21).map((it) => {
      const xs = base.map((c) => c.items[it.id]);
      const pre = mean(xs.map((x) => x.preMean).filter((v) => v != null));
      const post = mean(xs.map((x) => x.postMean).filter((v) => v != null));
      return { it, pre, post, d: pre != null && post != null ? pre - post : null };
    }).filter((x) => x.d != null).sort((a, b) => b.d - a.d).slice(0, 6);
    if (rank.length) {
      const wv = (v) => `${(((v - 1) / 5) * 100).toFixed(1)}%`;
      h += `<div class="card"><h2>O que mais muda antes da menstruação</h2><p class="muted" style="font-size:13px">Diferença média entre a semana pré e a pós. Toque para ver o gráfico.</p>
        <div class="dbars">${rank.map((r, i) => `<button class="dbar" style="--i:${i};text-align:left;width:100%" data-act="signal" data-s="i:${r.it.id}"><div class="dbar-head"><span>${esc(r.it.short)}</span><span class="badge ${r.d >= 1 ? 'ok' : ''} sm">${r.d >= 0 ? '+' : ''}${fmtNum(r.d)}</span></div>
        <div class="dbar-track"><i class="pre" style="--w:${wv(r.pre)}"></i><b>${fmtNum(r.pre)}</b></div><div class="dbar-track"><i class="post" style="--w:${wv(r.post)}"></i><b>${fmtNum(r.post)}</b></div></button>`).join('')}</div></div>`;
    }
    h += factorCard();
  } else {
    const sel = ui.mapCycle && res.onsets.includes(ui.mapCycle) ? [ui.mapCycle] : res.onsets;
    h += `<div class="chip-scroll"><button class="chip ${sel.length > 1 || res.onsets.length === 1 && !ui.mapCycle ? 'on' : ''}" data-act="mapc" data-o="">Média dos ciclos</button>${[...res.onsets].reverse().map((o) => `<button class="chip ${ui.mapCycle === o ? 'on' : ''}" data-act="mapc" data-o="${o}">Ciclo de ${fmtShort(o)}</button>`).join('')}</div>
      <div class="card"><h2>Mapa do ciclo</h2><p class="muted" style="font-size:13px">Cada linha é um grupo de sintomas; cada quadrado, um dia do ciclo. Quanto mais forte a cor, mais intenso. Toque num quadrado para ver o valor.</p>${cycleMap(S.entries, sel)}${CMAP_LEGEND}</div>
      <a class="card flat row" href="#/relatorio" style="text-decoration:none;color:inherit">${sized(I.file, 22)}<span class="grow"><b>Diário completo, dia a dia</b><br><small class="muted">Está no relatório para consulta</small></span>${chev}</a>`;
  }
  return h + '</div></div>';
};

function factorCard() {
  const core = signalFn(S.entries, 'core');
  const rows = FACTORS.map(([k, l]) => {
    const on = [], off = [];
    for (const [d, e] of Object.entries(S.entries)) {
      const v = core(d);
      if (v == null) continue;
      ((e.tags || []).includes(k) ? on : off).push(v);
    }
    return { k, l, n: on.length, on: mean(on), off: mean(off) };
  }).filter((f) => f.n >= 3 && f.off != null).map((f) => ({ ...f, d: f.on - f.off })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6);
  if (!rows.length) return `<div class="card"><h2>O que influencia seus sintomas</h2><p class="muted" style="margin:0">Marque os <b>fatores do dia</b> no fim do check-in (sono, cafeína, estresse, exercício…). Com 3 dias ou mais de cada, mostramos aqui o que costuma piorar ou aliviar seus sintomas emocionais.</p></div>`;
  const max = Math.max(0.5, ...rows.map((r) => Math.abs(r.d)));
  return `<div class="card"><h2>O que influencia seus sintomas</h2><p class="muted" style="font-size:13px">Média dos sintomas emocionais centrais nos dias <b>com</b> cada fator, comparada aos dias sem ele.</p>
    <div class="fx">${rows.map((r, i) => `<div class="fx-row" style="--i:${i}"><span class="fx-l">${esc(r.l)}<small>${r.n} dias</small></span>
      <div class="fx-track"><i class="${r.d >= 0 ? 'up' : 'down'}" style="--w:${((Math.abs(r.d) / max) * 50).toFixed(1)}%"></i></div>
      <b class="${r.d >= 0.25 ? 'worse' : r.d <= -0.25 ? 'better' : ''}">${r.d >= 0 ? '+' : '−'}${fmtNum(Math.abs(r.d))}</b></div>`).join('')}</div>
    <div class="legend"><span><i class="lg-box" style="background:var(--coral)"></i>dias piores</span><span><i class="lg-box" style="background:var(--foam)"></i>dias melhores</span><span>associação, não causa</span></div></div>`;
}

// ------------------------------------------------------------------ CAIXA SOS
const DEFAULT_PLAN = ['Beber um copo de água', 'Caminhar 10 minutos ao ar livre', 'Tomar um banho morno', 'Mandar mensagem para alguém de confiança', 'Comer algo nutritivo', 'Deitar e ouvir uma música calma'];
const GROUND = [[5, 'coisas que você consegue ver'], [4, 'coisas que você pode tocar'], [3, 'sons que você ouve agora'], [2, 'cheiros que você sente'], [1, 'coisa boa sobre você']];
const BREATH = [['Inspire', 4, 'in'], ['Segure', 4, 'hold'], ['Expire', 6, 'out']];
let breathT = null;
function groundStep(i) {
  if (i >= GROUND.length) return `<div class="g-step" style="--i:0"><div class="g-done">${I.check}</div><p><b>Muito bem.</b> Respire fundo mais uma vez e note como está agora.</p><button class="btn block" data-act="ground" data-i="0">Recomeçar</button></div>`;
  const [n, t] = GROUND[i];
  return `<div class="g-step"><div class="g-dots">${GROUND.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="g-num">${n}</div><p>Encontre <b>${n} ${t}</b>. Diga mentalmente o nome de cada uma.</p>
    <button class="btn primary block" data-act="ground" data-i="${i + 1}">${i === GROUND.length - 1 ? 'Concluir' : 'Próximo'}</button></div>`;
}
VIEWS.sos = function viewSOS() {
  const plan = S.settings.sosPlan?.length ? S.settings.sosPlan : DEFAULT_PLAN;
  return `<div class="view stagger">${subHead('Caixa SOS', ui.sosFrom || 'hoje')}
    <p class="muted" style="margin:-4px 0 14px">Ferramentas rápidas para quando tudo pesar. Elas ajudam a atravessar o momento — não substituem acompanhamento profissional.</p>
    <div class="card breath-card"><h2>Respiração guiada</h2><p class="muted" style="font-size:13px;margin:0">Inspire 4 s · segure 4 s · expire 6 s. Repita por 1 a 2 minutos.</p>
      <div class="breath" id="breath"><span class="b-wave"></span><span class="b-wave w2"></span><div class="b-core"><b id="b-txt">Pronta?</b><small id="b-sub"></small></div></div>
      <button class="btn primary block" data-act="breath" id="b-btn">Começar</button></div>
    <div class="card"><h2>Aterramento 5-4-3-2-1</h2><p class="muted" style="font-size:13px">Traz a atenção de volta ao presente pelos sentidos.</p><div id="ground">${groundStep(0)}</div></div>
    <div class="card"><div class="row" style="margin-bottom:6px"><h2 class="grow" style="margin:0">Meu plano de autocuidado</h2><button class="btn sm" data-act="plan-edit">Editar</button></div>
      <p class="muted" style="font-size:13px">Toque para marcar o que já fez.</p>
      <ul class="plan">${plan.map((p, i) => `<li style="--i:${i}"><button data-act="plan-tick"><i>${I.check}</i><span>${esc(p)}</span></button></li>`).join('')}</ul></div>
    ${crisisCard('Se for uma crise')}</div>`;
};
function breathStop() {
  clearTimeout(breathT);
  breathT = null;
  const b = document.getElementById('breath');
  if (!b) return;
  b.dataset.ph = '';
  b.style.setProperty('--d', '.8s');
  document.getElementById('b-txt').textContent = 'Pronta?';
  document.getElementById('b-sub').textContent = '';
  document.getElementById('b-btn').textContent = 'Começar';
}
function breathRun(i = 0) {
  const b = document.getElementById('breath');
  if (!b) { breathT = null; return; }
  const [t, sec, ph] = BREATH[i];
  b.style.setProperty('--d', `${sec}s`);
  b.dataset.ph = ph;
  document.getElementById('b-txt').textContent = t;
  const sub = document.getElementById('b-sub');
  let left = sec;
  sub.textContent = left;
  const tick = () => {
    left -= 1;
    if (!document.getElementById('breath')) return;
    if (left > 0) { sub.textContent = left; breathT = setTimeout(tick, 1000); } else { haptic(12); breathRun((i + 1) % BREATH.length); }
  };
  breathT = setTimeout(tick, 1000);
}

// ------------------------------------------------------------------ PIN
const UNLOCK = 'lunea-unlocked';
async function sha(v) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lunea:${v}`));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
// Enquanto o bloqueio está na tela, o conteúdo por baixo fica inerte (sem foco por teclado nem leitor de tela).
const setInert = (on) => [$app, document.querySelector('.tabbar')].forEach((n) => { if (n) n.inert = on; });
function closeLock(el) { setInert(false); el.classList.add('out'); setTimeout(() => el.remove(), 380); flushRefresh(); }
function pinPad(title, sub, onDone, extra = '') {
  document.querySelector('.lock')?.remove();
  const el = document.createElement('div');
  el.className = 'lock';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', title);
  el.tabIndex = -1;
  el.innerHTML = `<div class="lock-in"><div class="lock-logo">${logoSVG(true)}</div><h2>${title}</h2><p>${sub}</p><div class="pin-dots">${'<i></i>'.repeat(4)}</div>
    <div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) => (k ? `<button data-k="${k}" aria-label="${k === 'del' ? 'Apagar' : k}">${k === 'del' ? I.left : k}</button>` : '<span></span>')).join('')}</div>
    <div class="lock-extra">${extra}</div></div>`;
  let v = '';
  let busy = false;
  const dotsBox = el.querySelector('.pin-dots');
  const paint = () => dotsBox.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < v.length));
  // teclado físico: dígitos e Backspace
  el.addEventListener('keydown', (ev) => {
    if (document.querySelector('.scrim')) return;
    const k = /^[0-9]$/.test(ev.key) ? ev.key : ev.key === 'Backspace' ? 'del' : null;
    if (k) { ev.preventDefault(); el.querySelector(`[data-k="${k}"]`)?.click(); }
  });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-k]');
    if (!b || busy) return;
    haptic();
    if (b.dataset.k === 'del') v = v.slice(0, -1); else if (v.length < 4) v += b.dataset.k;
    paint();
    if (v.length < 4) return;
    busy = true;
    const r = await onDone(v, el);
    if (r === false) {
      dotsBox.classList.remove('shake'); void dotsBox.offsetWidth; dotsBox.classList.add('shake');
      haptic(60);
    }
    if (r !== true) setTimeout(() => { v = ''; paint(); busy = false; }, r === false ? 420 : 150);
  });
  document.body.appendChild(el);
  setInert(true);
  el.focus({ preventScroll: true });
  return el;
}
function lockScreen() {
  if (!S.settings.pin || sessionStorage.getItem(UNLOCK) || document.querySelector('.lock')) return;
  closeSheet(true); // nenhuma folha aberta (ex.: anotação do dia) pode ficar por cima do bloqueio
  const el = pinPad('Lúnea está bloqueado', 'Digite seu PIN de 4 dígitos', async (v, box) => {
    if (await sha(v) !== S.settings.pin) return false;
    sessionStorage.setItem(UNLOCK, '1');
    closeLock(box);
    return true;
  }, '<button class="btn ghost sm" data-forgot>Esqueci o PIN</button>');
  el.querySelector('[data-forgot]').addEventListener('click', async () => {
    const ok = await confirmSheet({ title: 'Esqueceu o PIN?', body: `Por segurança, a única saída é <b>apagar todos os dados</b> deste aparelho${cloudUser ? ' e <b>sair da sua conta</b>. A cópia na nuvem continua guardada: para recuperá-la será preciso entrar de novo com a senha da conta' : ''}. Se tiver um arquivo de backup, você poderá restaurá-lo depois.`, ok: 'Apagar e recomeçar', danger: true, overLock: true });
    if (!ok) return;
    clearTimeout(pushTimer);
    if (cloudUser) { try { await cloud.signOut(); } catch (e) { /* offline: a sessão local é apagada abaixo */ } }
    localStorage.removeItem(KEY);
    localStorage.removeItem(CLOUD_KEY);
    localStorage.removeItem(OWNER_KEY);
    sessionStorage.removeItem(UNLOCK);
    location.reload();
  });
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else {
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    if (S.settings.pin && away > 60000) { sessionStorage.removeItem(UNLOCK); lockScreen(); }
    if (away > 30000) cloudStartup(); // voltou ao app: busca o que outro aparelho possa ter gravado
  }
});
// Outra aba ou o app instalado alterou os dados: recarrega em vez de regravar uma cópia antiga por cima.
window.addEventListener('storage', (ev) => {
  if (ev.key === KEY && ev.newValue == null) { location.reload(); return; } // apagaram tudo na outra aba
  if (ev.key !== KEY) return;
  try { const st = normalize(JSON.parse(ev.newValue)); if (st) { S = st; if (parseHash().name !== 'checkin') refresh(); } } catch (e) { /* ignora */ }
});

// ------------------------------------------------------------------ CONTA E NUVEM
function syncLabel() {
  if (syncError) return navigator.onLine ? 'Não foi possível sincronizar — tentaremos de novo' : 'Sem internet — sincroniza quando a conexão voltar';
  if (!cloudUser?.lastSync) return 'Ainda não sincronizado';
  const min = Math.round((Date.now() - cloudUser.lastSync) / 60000);
  return min < 1 ? 'Sincronizado agora' : min < 60 ? `Sincronizado há ${min} min` : `Sincronizado em ${new Date(cloudUser.lastSync).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
}
function accountCard() {
  if (cloudUser) {
    const pic = cloudUser.picture ? `<img src="${esc(cloudUser.picture)}" alt="" referrerpolicy="no-referrer">` : avatarInner(24);
    return `<div class="card cloud-card on"><div class="row"><span class="avatar">${pic}</span><div class="grow"><b>${esc(cloudUser.name || 'Sua conta')}</b><br><small class="muted">${esc(cloudUser.email || 'Conta Apple')}</small></div><span class="badge ok sm">${sized(I.check, 14)} nuvem</span></div>
      <p class="muted" style="font-size:13px;margin:10px 0"><span data-sync-label>${syncLabel()}</span>. Seus registros ficam neste aparelho e uma cópia protegida fica na sua conta.</p>
      <div class="row wrap"><button class="btn sm" data-act="sync-now">${sized(I.up, 16)} Sincronizar agora</button><button class="btn sm ghost" data-act="sign-out">Sair</button></div>
      <button class="link-btn" data-act="delete-account">Excluir conta e dados da nuvem</button></div>`;
  }
  return `<div class="card cloud-card"><div class="row" style="align-items:flex-start"><i class="ic qi-primary" style="width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none">${I.shield}</i>
    <div class="grow"><b>Guarde seus registros na nuvem</b><p class="muted" style="font-size:13px;margin:4px 0 12px">Entre com sua conta Google ou Apple para não perder nada se trocar ou perder o celular e para usar em outros aparelhos. É opcional.</p></div></div>
    ${consentBox()}<div class="login-btns ${pendingConsent ? '' : 'locked'}"><div class="gbtn" id="gbtn"></div><button type="button" class="btn block social-btn apple" id="abtn" data-act="apple-login" hidden><svg width="17" height="20" viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM11.5 3c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z"/></svg><span>Continuar com a Apple</span></button></div><p class="ref" style="margin:10px 0 0">A conta é opcional: sem ela, nada sai deste aparelho.</p></div>`;
}
async function finishGoogleLogin() {
  try {
    toast('Entrando…');
    const { user } = await cloud.me();
    const given = (user.name || '').split(' ')[0];
    setCloudUser({ uid: user.uid || '', email: user.email, name: user.name, picture: user.picture, lastSync: null });
    const remote = await cloud.pull();
    const remoteData = remote.data ? normalize(remote.data) : null;
    const local = S;
    let hasLocal = Object.keys(local.entries).length > 0 && !local.settings.demo;
    let switched = false;
    // Registros que já foram ligados a OUTRA conta não entram nesta sem a pessoa decidir.
    const owner = localStorage.getItem(OWNER_KEY);
    if (hasLocal && owner && user.uid && owner !== user.uid) {
      const join = await confirmSheet({ title: 'Juntar os registros deste aparelho?', body: 'Este aparelho tem registros que foram sincronizados com <b>outra conta</b>. Quer copiá-los também para a conta em que você acabou de entrar? Se escolher “Cancelar”, eles saem deste aparelho e ficam só na conta anterior.', ok: 'Juntar' });
      if (!join) { hasLocal = false; switched = true; }
    }
    // sem registros a levar: só as preferências do aparelho seguem; ao recusar a junção, nada pessoal da outra conta vai junto
    const ownSettings = switched
      ? { ...DEFAULTS.settings, theme: local.settings.theme, reminder: local.settings.reminder, onboarded: local.settings.onboarded, pin: local.settings.pin, treatments: [], u: 0 }
      : { ...local.settings, u: 0 };
    const base = hasLocal ? local : { settings: ownSettings, entries: {}, deleted: { entries: {}, treatments: {} } };
    let merged = remoteData ? cloud.mergeData(base, remoteData) : base;
    if (local.settings.demo) merged = remoteData ? { ...remoteData, settings: { ...remoteData.settings, demo: false } } : { ...base, settings: { ...local.settings, demo: false } };
    merged = normalize(merged) || base;
    merged.settings.pin = local.settings.pin || '';
    merged.settings.demo = false;
    if (!merged.settings.name && given) merged.settings.name = given.slice(0, 40);
    merged.settings.onboarded = local.settings.onboarded || merged.settings.onboarded;
    if (pendingConsent) { merged.settings.consent = pendingConsent; merged.settings.u = Date.now(); }
    else if (!merged.settings.consent) {
      // entrou sem marcar a caixa (ex.: pelo teclado): nada sobe para a nuvem sem autorização registrada
      const yes = await confirmSheet({ title: 'Guardar na nuvem?', body: 'Tenho 18 anos ou mais e autorizo o Lúnea a guardar na nuvem (servidores da Cloudflare, que podem ficar fora do Brasil) uma cópia dos meus <b>registros de saúde</b>, ligada à minha conta, conforme a Política de privacidade e os Termos de uso.', ok: 'Autorizo' });
      if (!yes) { try { await cloud.signOut(); } catch (e2) { /* a sessão local é apagada abaixo */ } setCloudUser(null); history.replaceState(null, '', '#/mais'); toast('Sem autorização, nada foi enviado. Você saiu da conta.'); refresh(); return; }
      merged.settings.consent = { at: Date.now(), v: CONSENT_V }; merged.settings.u = Date.now();
    }
    S = merged;
    persist();
    if (user.uid) localStorage.setItem(OWNER_KEY, user.uid);
    setCloudUser({ ...cloudUser, lastSync: remote.updatedAt || null });
    await pushNow();
    applyTheme();
    toast(remoteData ? 'Dados sincronizados com sua conta' : 'Conta conectada. Seus dados agora têm cópia na nuvem');
    history.replaceState(null, '', '#/mais');
    if (!S.settings.onboarded) { finishOnboarding(); return; }
    ui.route = 'mais';
    draw();
  } catch (e) {
    console.error(e);
    toast(`Não foi possível entrar: ${e.message}`);
  }
}
// Consentimento específico para guardar dados de saúde na nuvem (LGPD, art. 11, I): marcado antes de entrar.
const CONSENT_V = '2026-12';
const CONSENT_KEY = 'lunea-consent';
let pendingConsent = (() => { try { return JSON.parse(sessionStorage.getItem(CONSENT_KEY)); } catch (e) { return null; } })();
function consentBox() {
  return `<label class="consent"><input type="checkbox" data-consent ${pendingConsent ? 'checked' : ''}><span>Tenho 18 anos ou mais e autorizo o Lúnea a guardar na nuvem (servidores da Cloudflare, que podem ficar fora do Brasil) uma cópia dos meus <b>registros de saúde</b> — sintomas, ciclo, anotações e tratamentos —, ligada à minha conta, conforme a <a href="privacidade.html" target="_blank" rel="noopener">Política de privacidade</a> e os <a href="termos.html" target="_blank" rel="noopener">Termos de uso</a>. Posso excluir tudo quando quiser.</span></label>`;
}
// Busca na nuvem o que outro aparelho gravou, junta e reenvia. Devolve true quando terminou em dia.
let syncing = null;
function cloudStartup() {
  if (!cloudUser || S.settings.demo) return Promise.resolve(false); // não mistura dados de exemplo com os da conta
  syncing ||= (async () => {
    try {
      const { user } = await cloud.me();
      if (user?.uid && cloudUser.uid !== user.uid) setCloudUser({ ...cloudUser, uid: user.uid });
      if (user?.uid && !localStorage.getItem(OWNER_KEY)) localStorage.setItem(OWNER_KEY, user.uid);
      const remote = await cloud.pull();
      if (remote.data && remote.updatedAt !== cloudUser.lastSync) {
        adoptRemote(remote);
        softRefresh();
      }
      return await pushNow();
    } catch (e) {
      if (e.status === 401) { setCloudUser(null); toast('Entre de novo na sua conta para continuar sincronizando'); refresh(); return false; }
      syncError = true;
      paintSync();
      return false;
    } finally { syncing = null; }
  })();
  return syncing;
}

// ------------------------------------------------------------------ MAIS
function li(href, icon, cls, title, sub = '', act = '') {
  const inner = `<i class="ic ${cls}">${icon}</i><span class="t">${title}${sub ? `<small class="muted">${sub}</small>` : ''}</span>${chev}`;
  return href ? `<a href="${href}">${inner}</a>` : `<button ${act}>${inner}</button>`;
}
VIEWS.mais = function viewMore() {
  const dates = Object.keys(S.entries).sort();
  const days = Object.values(S.entries).filter((x) => answered(x) > 0).length;
  const name = (S.settings.name || '').trim();
  const tr = (S.settings.treatments || []).length;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `<div class="view stagger">
    <div class="head"><div class="grow"><h1>Mais</h1></div></div>
    <a class="card profile" href="#/ajustes" style="text-decoration:none;color:inherit"><span class="avatar">${avatarInner(24)}</span>
      <div class="grow"><h3>${name ? esc(name) : 'Seu perfil'}</h3><small>${days ? `${plural(days, 'dia registrado', 'dias registrados')} · desde ${fmtFull(dates[0])}` : 'Toque para ajustar seu ciclo'}</small></div>${chev}</a>
    ${accountCard()}
    <div class="section-title">Acompanhamento</div>
    <div class="list">
      ${li('#/relatorio', I.file, 'qi-primary', 'Relatório para consulta', 'Resumo para levar ao médico (PDF)')}
      ${li('#/tratamentos', I.pill, 'qi-sun', 'Tratamentos', tr ? plural(tr, 'tratamento registrado', 'tratamentos registrados') : 'Compare ciclos antes e depois')}
      ${li('#/sos', I.life, 'qi-sos', 'Caixa SOS', 'Respiração, aterramento e plano de autocuidado')}
      ${li('#/aprender', I.book, 'qi-tide', 'Aprender', 'TDPM, critérios e tratamentos')}
    </div>
    <div class="section-title">Preferências</div>
    <div class="list">
      ${li('#/ajustes', I.gear, 'qi-primary', 'Ciclo e perfil', `Ciclo de ${S.settings.cycleLen} dias · menstruação de ${S.settings.periodLen}`)}
      <label><i class="ic qi-tide">${I.bell}</i><span class="t">Lembrete diário<small class="muted">Aviso ao abrir o app depois deste horário</small></span><input type="time" value="${esc(S.settings.reminder || '')}" data-set="reminder"></label>
      ${li('', I.lock, 'qi-sun', 'Bloqueio com PIN', S.settings.pin ? 'Ativado · toque para desativar' : 'Peça um código ao abrir o app', 'data-act="pin"')}
      <label><i class="ic qi-foam">${I.moon}</i><span class="t">Aparência</span><select data-set="theme">${[['light', 'Clara'], ['dark', 'Escura'], ['auto', 'Igual ao celular']].map(([v, l]) => `<option value="${v}" ${S.settings.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${standalone ? '' : installEvt ? li('', I.mobile, 'qi-coral', 'Instalar o app', 'Adicionar à tela inicial', 'data-act="install"') : li('', I.mobile, 'qi-coral', 'Instalar o app', isIOS ? 'Safari: Compartilhar → Adicionar à Tela de Início' : 'Use offline, como um app', 'data-act="install-help"')}
    </div>
    <div class="section-title">Seus dados</div>
    <div class="list">
      ${li('', I.down, 'qi-primary', 'Exportar planilha (CSV)', 'Abre no Excel ou Planilhas', 'data-act="csv"')}
      ${li('', I.db, 'qi-foam', 'Fazer backup', 'Arquivo .json com tudo', 'data-act="backup"')}
      ${li('', I.up, 'qi-tide', 'Restaurar backup', 'Substitui os dados atuais', 'data-act="restore"')}
      ${!days || S.settings.demo ? li('', I.sparkle, 'qi-sun', 'Carregar dados de exemplo', '4 ciclos fictícios para explorar', 'data-act="demo"') : ''}
      ${li('', I.trash, 'qi-coral', 'Apagar todos os dados', 'Não pode ser desfeito', 'data-act="wipe"')}
    </div>
    <input type="file" id="restore-file" accept="application/json,.json" hidden>
    <div class="section-title">Ajuda</div>
    ${crisisCard('Precisa de ajuda agora?')}
    <div class="card flat"><div class="row" style="align-items:flex-start"><div style="width:44px;height:44px;border-radius:14px;overflow:hidden;flex:none">${logoSVG()}</div>
      <div><b>Lúnea</b> <small>versão ${VERSION}</small><p style="font-size:13px;margin:4px 0 0" class="muted">${cloudUser ? 'Seus dados ficam neste aparelho e numa cópia protegida na sua conta.' : 'Seus dados ficam só neste aparelho.'} O app organiza o autorregistro (DRSP + C-PASS) e <b>não substitui</b> a avaliação de um profissional de saúde.</p></div></div></div>
  </div>`;
};

const subHead = (title, back, extra = '') => `<div class="head"><a class="icon-btn" href="#/${back}" aria-label="Voltar">${I.left}</a><div class="grow"><h1>${title}</h1></div>${extra}</div>`;

VIEWS.ajustes = function viewSettings() {
  const s = S.settings;
  return `<div class="view stagger">${subHead('Ciclo e perfil', 'mais')}
    <div class="card"><label class="field"><span>Como quer ser chamada? (opcional)</span><input type="text" id="set-name" value="${esc(s.name)}" maxlength="40" placeholder="Seu nome"></label>
    <div class="grid2"><label class="field"><span>Ciclo (dias)</span><input type="number" id="set-cycle" min="18" max="60" value="${s.cycleLen}"></label>
    <label class="field"><span>Menstruação (dias)</span><input type="number" id="set-period" min="1" max="12" value="${s.periodLen}"></label></div>
    <label class="field"><span>Início da última menstruação</span><input type="date" id="set-last" value="${s.lastPeriod || ''}" max="${TODAY()}"></label>
    <p class="muted" style="font-size:13px">Depois de alguns ciclos registrados, as previsões passam a usar a média dos seus ciclos reais.</p>
    <button class="btn primary block" data-act="save-settings">Salvar</button></div></div>`;
};

VIEWS.tratamentos = function viewTreatments() {
  const list = [...(S.settings.treatments || [])].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  return `<div class="view stagger">${subHead('Tratamentos', 'mais', `<button class="icon-btn" data-act="tr-add" aria-label="Adicionar">${I.plus}</button>`)}
    <div class="card flat"><p style="margin:0;font-size:14px">Registre remédios, anticoncepcionais ou terapia para ver, em <b>Padrões → Ciclos</b>, quais ciclos aconteceram durante cada tratamento. Converse com seu médico antes de iniciar ou parar qualquer tratamento.</p></div>
    ${list.length ? `<div class="list">${list.map((t) => `<div class="li"><i class="ic qi-sun">${I.pill}</i><span class="t">${esc(t.name)}${t.dose ? ` · ${esc(t.dose)}` : ''}<small class="muted">${t.start ? `desde ${fmtFull(t.start)}` : ''}${t.end ? ` até ${fmtFull(t.end)}` : ' · em uso'}</small></span><button class="icon-btn" style="box-shadow:none;background:var(--surface-2)" data-act="tr-del" data-id="${esc(t.id)}" aria-label="Remover">${sized(I.trash, 18)}</button></div>`).join('')}</div>`
      : `<div class="card empty"><div class="art" style="background:var(--sun-soft);display:grid;place-items:center;color:var(--sun)">${sized(I.pill, 48)}</div><h2>Nenhum tratamento</h2><p>Adicione o primeiro para comparar seus ciclos.</p><button class="btn primary" data-act="tr-add">${I.plus} Adicionar tratamento</button></div>`}
  </div>`;
};
function openTreatmentSheet() {
  const scrim = openSheet(`<h2>Novo tratamento</h2><div class="sub">Ex.: sertralina, anticoncepcional, terapia</div>
    <label class="field"><span>Nome</span><input type="text" id="tr-name" maxlength="60" placeholder="Nome do tratamento"></label>
    <label class="field"><span>Dose / esquema (opcional)</span><input type="text" id="tr-dose" maxlength="60" placeholder="Ex.: 50 mg, só na fase lútea"></label>
    <div class="grid2"><label class="field"><span>Início</span><input type="date" id="tr-start" value="${TODAY()}"></label><label class="field"><span>Fim (opcional)</span><input type="date" id="tr-end"></label></div>
    <button class="btn primary block" id="tr-save">Salvar</button>`);
  scrim.querySelector('#tr-save').addEventListener('click', () => {
    const name = scrim.querySelector('#tr-name').value.trim();
    if (!name) { toast('Dê um nome ao tratamento'); return; }
    const start = scrim.querySelector('#tr-start').value, end = scrim.querySelector('#tr-end').value;
    if (end && start && end < start) { toast('O fim não pode ser antes do início'); return; }
    S.settings.treatments = [...(S.settings.treatments || []), { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, dose: scrim.querySelector('#tr-dose').value.trim(), start: isISODate(start) ? start : TODAY(), end: isISODate(end) ? end : '', u: Date.now() }];
    saveSettings();
    closeSheet();
    toast('Tratamento adicionado');
    refresh();
  });
}

VIEWS.aprender = function viewLearn(params) {
  return `<div class="view stagger">${subHead('Aprender', 'mais')}
    ${ARTICLES.map((a) => `<details class="article" ${params.a === a.id ? 'open' : ''}><summary><div class="t"><span class="tag">${esc(a.tag)}</span><b>${esc(a.title)}</b><small class="muted">${esc(a.lead)}</small></div>${sized(I.right, 20, 'class="chev"')}</summary><div class="body">${a.html}</div></details>`).join('')}
    ${crisisCard('Precisa de ajuda agora?')}</div>`;
};

// ------------------------------------------------------------------ RELATÓRIO
VIEWS.relatorio = function viewReport() {
  const today = TODAY();
  const res = analyzeAll(S.entries, today);
  const st = STATUS_TEXT[res.status];
  const dates = Object.keys(S.entries).sort();
  const lens = cycleLengths(res.onsets);
  const analyzable = res.cycles.filter((c) => c.sufficient);
  let h = `<div class="view">${subHead('Relatório', 'padroes', `<button class="btn primary sm no-print" data-act="pdf">${sized(I.down, 18)} Gerar PDF</button>`)}<div class="report">
  <div class="card"><div class="row" style="margin-bottom:10px"><div style="width:40px;height:40px;border-radius:12px;overflow:hidden;flex:none">${logoSVG()}</div><div><b>Lúnea</b><br><small>Registro diário de sintomas pré-menstruais (DRSP)</small></div></div>
    <p>${S.settings.name ? `<b>${esc(S.settings.name)}</b> · ` : ''}Gerado em ${fmtDate(today)}${dates.length ? ` · Período: ${fmtFull(dates[0])} a ${fmtFull(dates[dates.length - 1])}` : ''}</p>
    <p style="margin:0"><small>${Object.values(S.entries).filter((x) => answered(x) > 0).length} dias com registro · ${res.onsets.length} início(s) de menstruação${lens.length ? ` · ciclo médio ${Math.round(mean(lens))} dias (${Math.min(...lens)}–${Math.max(...lens)})` : ''}</small></p></div>
  <div class="status-hero ${TONE[st.tone] || 'info'}"><span class="tag">Resultado C-PASS</span><h2>${esc(st.title)}</h2><p>${esc(st.body)}</p>
    <p style="margin-top:8px"><small>Ciclos analisáveis: ${res.analyzable} · compatíveis com TDPM: ${res.nPMDD} · sintoma emocional central cíclico: ${res.nMRMD} · piora sem remissão (PME): ${res.nPME}</small></p>${dxNotes(res)}</div>`;
  const tr = S.settings.treatments || [];
  if (tr.length) h += `<div class="card"><h2>Tratamentos registrados</h2><table class="data"><tbody>${tr.map((t) => `<tr><td>${esc(t.name)}${t.dose ? ` (${esc(t.dose)})` : ''}</td><td>${t.start ? fmtFull(t.start) : ''} – ${t.end ? fmtFull(t.end) : 'em uso'}</td></tr>`).join('')}</tbody></table></div>`;
  if (res.onsets.length) h += `<div class="card"><h2>Perfil médio — sintomas emocionais centrais</h2>${profileChart(averageProfile(res.onsets, signalFn(S.entries, 'core')))}<p class="ref" style="margin:6px 0 0">Média dos itens 1–8 por dia do ciclo (dia 1 = início do fluxo), ${plural(res.onsets.length, 'ciclo', 'ciclos')}.</p></div>`;
  if (analyzable.length) {
    h += '<div class="card"><h2>Domínios do DSM-5 por ciclo (C-PASS)</h2><table class="data"><thead><tr><th>Domínio</th>';
    for (const c of analyzable) h += `<th class="num">${fmtShort(c.onset)}</th>`;
    h += '</tr></thead><tbody>';
    for (const d of DOMAINS) {
      h += `<tr><td>${esc(d.name)}${d.core ? ' ★' : ''}</td>`;
      for (const c of analyzable) h += `<td class="num">${c.domains[d.key].meets ? '✓' : c.domains[d.key].pme ? '~' : '–'}</td>`;
      h += '</tr>';
    }
    h += '<tr><td><b>Classificação do ciclo</b></td>';
    for (const c of analyzable) h += `<td class="num"><small>${c.diagnosis === 'PMDD' ? 'TDPM' : c.noImpairment ? 'sem prejuízo' : c.diagnosis === 'MRMD' ? 'MRMD' : c.diagnosis === 'physical' ? 'não central' : '—'}</small></td>`;
    h += '</tr></tbody></table><p class="ref" style="margin:8px 0 0">✓ cumpre critérios C-PASS · ~ piora pré-menstrual sem remissão pós-menstrual · ★ sintoma afetivo central · “sem prejuízo”: 5 ou mais domínios cíclicos, mas sem prejuízo funcional registrado (itens 22–24)</p></div>';
    h += `<div class="card"><h2>Pré × pós por domínio</h2>${domainBars(domainRowsFor(analyzable))}<div class="legend"><span><i class="lg-line" style="--c:var(--tide)"></i>pré (−7 a −1)</span><span><i class="lg-line" style="--c:var(--foam)"></i>pós (4 a 10)</span></div></div>`;
    h += '<div class="card"><h2>Médias por item (ciclos analisáveis)</h2><table class="data"><thead><tr><th>Item</th><th class="num">Pré</th><th class="num">Pós</th><th class="num">Δ%</th><th class="num">Ciclos ✓</th></tr></thead><tbody>';
    for (const it of ITEMS) {
      const xs = analyzable.map((c) => c.items[it.id]);
      const avg = (k) => mean(xs.map((x) => x[k]).filter((v) => v != null));
      const pct = avg('pct');
      h += `<tr><td>${esc(it.code)} ${esc(it.short)}</td><td class="num">${fmtNum(avg('preMean'))}</td><td class="num">${fmtNum(avg('postMean'))}</td><td class="num">${pct == null ? '—' : Math.round(pct) + '%'}</td><td class="num">${it.domain && it.domain !== 'impair' ? xs.filter((x) => x.meets).length + '/' + xs.length : 'n/a'}</td></tr>`;
    }
    h += '</tbody></table></div>';
    const last = analyzable[analyzable.length - 1];
    h += `<div class="card"><h2>Sintomas centrais — ciclo de ${fmtShort(last.onset)}</h2><div class="chart-grid">`;
    for (const d of DOMAINS.filter((x) => x.core)) h += cpassPanel(S.entries, last.onset, signalFn(S.entries, 'd:' + d.key), { title: d.name, met: last.domains[d.key].meets });
    h += `</div>${CHART_LEGEND}</div>`;
  }
  const from = dates.length ? [dates[0], addDays(today, -89)].sort()[1] : today;
  if (dates.length) h += `<div class="card"><h2>Mapa diário (últimos 90 dias)</h2>${heatmap(S.entries, from, today, res.onsets)}${HEAT_LEGEND}</div>`;
  const notes = dates.filter((d) => S.entries[d].note).slice(-20);
  if (notes.length) h += `<div class="card"><h2>Anotações</h2><table class="data"><tbody>${notes.map((d) => `<tr><td style="white-space:nowrap">${fmtShort(d)}</td><td>${esc(S.entries[d].note)}</td></tr>`).join('')}</tbody></table></div>`;
  h += `<div class="card"><p class="ref" style="margin:0">Instrumento: Daily Record of Severity of Problems (Endicott J, Nee J, Harrison W. Arch Womens Ment Health 2006;9:41–49), versão em português (Henz A et al. RBGO 2018;40:20–25). Pontuação: C-PASS (Eisenlohr-Moul TA et al. Am J Psychiatry 2017;174:51–59). Semana pré-menstrual = dias −7 a −1; pós-menstrual = dias 4 a 10. Ciclo analisável: ≥ 4 dias registrados em cada janela. Este relatório organiza o autorregistro e não substitui a avaliação clínica.</p></div></div></div>`;
  return h;
};

// ------------------------------------------------------------------ ONBOARDING
VIEWS.onboarding = function viewOnboarding() {
  const step = ui.ob;
  const dots = `<div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  const back = step > 0 ? `<button class="btn ghost" data-act="ob-back" aria-label="Voltar">${I.left}</button>` : '';
  let body = '', foot = '';
  if (step === 0) {
    body = `<div class="ob-logo">${logoSVG(true)}</div><h1>Lúnea</h1>
      <p class="lead">Entenda como seu humor e seu corpo mudam ao longo do ciclo menstrual — e descubra se existe um padrão pré-menstrual.</p>`;
    foot = '<button class="btn primary grow" data-act="ob-next">Começar</button>';
  } else if (step === 1) {
    body = `<h1 style="text-align:left;font-size:28px;margin-bottom:22px">Como funciona</h1>
      <div class="feat"><i class="qi-tide">${I.smile}</i><div><b>Check-in de 1 minuto</b><span>Todo dia, inclusive nos dias bons, com as perguntas do DRSP — o diário usado em pesquisas.</span></div></div>
      <div class="feat"><i class="qi-coral">${I.drop}</i><div><b>Marque a menstruação</b><span>O 1º dia do fluxo define cada ciclo e as previsões.</span></div></div>
      <div class="feat"><i class="qi-foam">${I.chart}</i><div><b>Veja seus padrões</b><span>Gráficos comparam a semana antes e a semana depois da menstruação (método C-PASS).</span></div></div>
      <div class="feat"><i class="qi-primary">${I.file}</i><div><b>Leve à consulta</b><span>Relatório pronto para mostrar ao seu médico.</span></div></div>`;
    foot = `${back}<button class="btn primary grow" data-act="ob-next">Continuar</button>`;
  } else if (step === 2) {
    body = `<h1 style="text-align:left;font-size:28px;margin-bottom:22px">Antes de começar</h1>
      <div class="feat"><i class="qi-foam">${I.shield}</i><div><b>Privado por padrão</b><span>Seus registros ficam neste aparelho. Se quiser, entre com Google ou Apple para guardar uma cópia protegida na nuvem — é opcional.</span></div></div>
      <div class="feat"><i class="qi-sun">${I.info}</i><div><b>Não é um diagnóstico</b><span>O app organiza seus registros. A avaliação é sempre de um profissional de saúde.</span></div></div>
      <div class="feat"><i class="qi-coral">${I.phone}</i><div><b>Em crise, peça ajuda</b><span><a href="tel:188">CVV 188</a> (24 h, gratuito) · <a href="tel:192">SAMU 192</a>.</span></div></div>`;
    foot = `${back}<button class="btn primary grow" data-act="ob-next">Entendi</button>`;
  } else {
    body = `<h1 style="text-align:left;font-size:28px;margin-bottom:6px">Seu ciclo</h1><p class="muted" style="margin-bottom:20px">Tudo pode ser ajustado depois.</p>
      <label class="field"><span>Como quer ser chamada? (opcional)</span><input type="text" id="ob-name" maxlength="40" placeholder="Seu nome" value="${esc(S.settings.name)}"></label>
      <label class="field"><span>Quando começou sua última menstruação?</span><input type="date" id="ob-last" max="${TODAY()}" value="${S.settings.lastPeriod || ''}"></label>
      <label class="field"><span>Duração média do ciclo (dias)</span><input type="number" id="ob-cycle" min="18" max="60" value="${S.settings.cycleLen}"></label>`;
    foot = `${back}<button class="btn primary grow" data-act="ob-finish">Começar a registrar</button>`;
  }
  const extra = step === 3 ? `<div class="ob-cloud"><div class="or"><span>ou</span></div>${consentBox()}<div class="login-btns ${pendingConsent ? '' : 'locked'}"><div class="gbtn" id="gbtn"></div><button type="button" class="btn block social-btn apple" id="abtn" data-act="apple-login" hidden><svg width="17" height="20" viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM11.5 3c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z"/></svg><span>Continuar com a Apple</span></button></div><small class="muted">Já usa o Lúnea? Entre com sua conta para recuperar seus registros.</small></div><button class="btn ghost block" data-act="ob-demo" style="margin-top:8px">Explorar com dados de exemplo</button>` : '';
  return `<div class="ob"><div class="ob-body ${ui.obDir}">${body}</div>${dots}<div class="row">${foot}</div>${extra}</div>`;
};

// ------------------------------------------------------------------ ARQUIVOS E TEMA
function downloadFile(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  if (cloud.isNative()) {
    const file = new File([blob], name, { type });
    if (navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportCSV() {
  const rows = [['data', 'sangramento', ...ITEMS.map((i) => `${i.code} ${i.short}`), 'anotacao']];
  for (const d of Object.keys(S.entries).sort()) {
    const e = S.entries[d];
    rows.push([d, e.flow === 'M' ? 'M' : e.flow === 'S' ? 'S' : '', ...ALL_IDS.map((id) => e.r?.[id] ?? ''), e.note || '']);
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  downloadFile(`lunea-${TODAY()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
}
function isDark() {
  const t = S.settings.theme;
  return t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
}
function applyTheme() {
  const t = S.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f0e1d' : '#f7f5fb');
}
function finishOnboarding() {
  S.settings.onboarded = true;
  save();
  ui.route = 'onboarding';
  if (parseHash().name === 'hoje' && location.hash) onRoute(); else location.hash = '#/hoje';
}

// ------------------------------------------------------------------ AÇÕES
const actions = {
  day: (el) => openDay(el.dataset.d),
  'ci-close': () => { const r = ui.ciReturn || 'hoje'; ui.ci = null; go(r); },
  'ci-flow': (el) => {
    const e = touch(ui.ci.d);
    e.flow = el.dataset.v;
    e.flowSet = true;
    save();
    haptic();
    el.parentElement.querySelectorAll('.opt').forEach((o) => o.classList.toggle('sel', o === el));
    setTimeout(() => { if (ui.ci && parseHash().name === 'checkin') ciGo(nextAfterFlow()); }, 240);
  },
  'ci-calm': () => {
    const e = touch(ui.ci.d);
    for (const id of ALL_IDS) if (typeof e.r[id] !== 'number') e.r[id] = 1;
    save();
    haptic(15);
    ui.ci.celebrate = true;
    ciGo('done');
  },
  'ci-go': (el) => { ui.ci.fix = false; ciGo(Number(el.dataset.s), el.dataset.dir || 'fwd'); },
  'ci-set': (el) => {
    const id = Number(el.dataset.id), v = Number(el.dataset.v);
    const e = touch(ui.ci.d);
    e.r[id] = v;
    save();
    haptic();
    const row = el.closest('.srow');
    row.classList.add('done');
    row.querySelectorAll('.d6').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    row.querySelector('.lbl').textContent = SCALE[v - 1].label;
    const c = document.querySelector('.ci-count');
    if (c) c.textContent = `${answered(e)}/${ALL_IDS.length}`;
    const sec = SECTIONS[ui.ci.step];
    if (sec && sec.ids.every((x) => typeof e.r[x] === 'number')) document.getElementById('ci-next')?.classList.add('ready');
  },
  'ci-none': () => {
    const e = touch(ui.ci.d);
    for (const id of SECTIONS[ui.ci.step].ids) if (typeof e.r[id] !== 'number') e.r[id] = 1;
    save();
    haptic();
    actions['ci-next']();
  },
  'ci-next': () => {
    const s = ui.ci.step;
    if (ui.ci.fix) {
      const e = S.entries[ui.ci.d];
      const miss = SECTIONS.findIndex((sec) => sec.ids.some((x) => typeof e?.r?.[x] !== 'number'));
      ciGo(miss >= 0 ? miss : 'done');
      return;
    }
    ciGo(s < SECTIONS.length - 1 ? s + 1 : 'done');
  },
  'ci-back': () => {
    const s = ui.ci.step;
    if (s === 'mode') ciGo('flow', 'back');
    else if (s === 0) ciGo(answered(S.entries[ui.ci.d]) > 0 && S.entries[ui.ci.d].flowSet ? 'flow' : 'mode', 'back');
    else if (typeof s === 'number') ciGo(s - 1, 'back');
  },
  'ci-resume': () => { ui.ci.fix = true; ciGo(sectionIndexOf(ALL_IDS[firstUnanswered(S.entries[ui.ci.d])])); },
  'ci-tag': (el) => {
    const e = touch(ui.ci.d);
    const k = el.dataset.k;
    e.tags = (e.tags || []).includes(k) ? e.tags.filter((x) => x !== k) : [...(e.tags || []), k];
    save();
    haptic();
    el.setAttribute('aria-pressed', String(el.classList.toggle('on')));
  },
  'cal-prev': () => { const [y, m] = ui.calMonth.split('-').map(Number); ui.calMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); ui.calAnim = 'prev'; refresh(); },
  'cal-next': () => { const [y, m] = ui.calMonth.split('-').map(Number); ui.calMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); ui.calAnim = 'next'; refresh(); },
  'cal-today': () => { const t = TODAY().slice(0, 7); if (t !== ui.calMonth) { ui.calAnim = t > ui.calMonth ? 'next' : 'prev'; ui.calMonth = t; refresh(); } },
  ptab: (el) => { ui.ptab = el.dataset.t; history.replaceState(null, '', `#/padroes?t=${ui.ptab}`); refresh(); },
  signal: (el) => { ui.signal = el.dataset.s; refresh(); },
  heat: (el) => { ui.heat = Number(el.dataset.v); refresh(); },
  breath: () => { if (breathT) breathStop(); else { document.getElementById('b-btn').textContent = 'Parar'; breathRun(0); } },
  ground: (el) => { const g = document.getElementById('ground'); g.innerHTML = groundStep(Number(el.dataset.i)); haptic(); },
  'plan-tick': (el) => { el.parentElement.classList.toggle('done'); haptic(); },
  'plan-edit': () => {
    const plan = S.settings.sosPlan?.length ? S.settings.sosPlan : DEFAULT_PLAN;
    const sc = openSheet(`<h2>Meu plano de autocuidado</h2><p class="sub">Uma ação por linha. Pense no que costuma ajudar você nos dias difíceis.</p>
      <textarea id="plan-txt" rows="8" style="width:100%;margin:12px 0">${esc(plan.join('\n'))}</textarea><button class="btn primary block" id="plan-save">Salvar</button>`);
    sc.querySelector('#plan-save').addEventListener('click', () => {
      S.settings.sosPlan = sc.querySelector('#plan-txt').value.split('\n').map((x) => x.trim().slice(0, 120)).filter(Boolean).slice(0, 12);
      saveSettings(); closeSheet(); toast('Plano salvo'); refresh();
    });
  },
  pin: async () => {
    if (S.settings.pin) {
      if (await confirmSheet({ title: 'Desativar o PIN?', body: 'O app voltará a abrir sem pedir código.', ok: 'Desativar' })) { S.settings.pin = ''; save(); toast('PIN desativado'); refresh(); }
      return;
    }
    let first = null;
    const el = pinPad('Crie um PIN', 'Escolha 4 dígitos. O PIN esconde o app de quem pegar seu celular; não é criptografia.', async (v, box) => {
      if (!first) { first = v; box.querySelector('h2').textContent = 'Confirme o PIN'; box.querySelector('p').textContent = 'Digite os mesmos 4 dígitos.'; return 'next'; }
      if (v !== first) { first = null; box.querySelector('h2').textContent = 'Não conferiu — crie de novo'; box.querySelector('p').textContent = 'Escolha 4 dígitos.'; return false; }
      S.settings.pin = await sha(v);
      save();
      sessionStorage.setItem(UNLOCK, '1');
      closeLock(box);
      toast('PIN ativado');
      refresh();
      return true;
    }, '<button class="btn ghost sm" data-cancel>Cancelar</button>');
    el.querySelector('[data-cancel]').addEventListener('click', () => closeLock(el));
  },
  'theme-toggle': () => {
    S.settings.theme = isDark() ? 'light' : 'dark';
    saveSettings();
    const run = () => { applyTheme(); refresh(); };
    if (document.startViewTransition && !reduceMotion()) { document.documentElement.dataset.dir = 'fade'; document.startViewTransition(run); } else run();
  },
  'save-name': () => {
    const v = document.getElementById('hoje-name').value.trim();
    if (!v) { toast('Digite um nome'); return; }
    S.settings.name = v.slice(0, 40); saveSettings(); toast(`Prazer, ${v.split(' ')[0]}!`); refresh();
  },
  'skip-name': () => { S.settings.skipName = true; saveSettings(); refresh(); },
  'sync-now': async () => {
    if (S.settings.demo) { toast('Os dados de exemplo não são enviados para a nuvem'); return; }
    toast('Sincronizando…');
    const ok = await cloudStartup();
    toast(ok ? 'Tudo sincronizado' : navigator.onLine ? 'Não foi possível sincronizar. Tente de novo em instantes.' : 'Sem internet. Sincronizamos quando a conexão voltar.');
    refresh();
  },
  'apple-login': async (el) => {
    if (!pendingConsent) { toast('Marque a autorização acima para continuar'); return; }
    el.disabled = true;
    try { await cloud.signInWithApple(); } catch (e) { if (!/cancel|1001/i.test(String(e?.message || e))) toast(`Não foi possível entrar com a Apple: ${e.message || e}`); } finally { el.disabled = false; }
  },
  'sign-out': async () => {
    const ok = await confirmSheet({ title: 'Sair da conta?', body: 'Os registros continuam neste aparelho e na nuvem. Novos registros deixam de ser sincronizados até você entrar de novo.', ok: 'Sair' });
    if (!ok) return;
    clearTimeout(pushTimer);
    const sent = await pushNow();
    if (!sent && !S.settings.demo && !(await confirmSheet({ title: 'Sair mesmo assim?', body: 'Não foi possível enviar as últimas alterações para a nuvem. Elas continuam neste aparelho, mas não estarão na sua conta.', ok: 'Sair assim mesmo' }))) return;
    try { await cloud.signOut(); } catch (e) { /* offline */ }
    setCloudUser(null);
    syncError = false;
    toast('Você saiu da conta');
    refresh();
  },
  'delete-account': async () => {
    const ok = await confirmSheet({ title: 'Excluir conta?', body: 'Isso apaga <b>permanentemente</b> sua conta e a cópia dos seus dados na nuvem. Os registros deste aparelho continuam aqui. Não pode ser desfeito.', ok: 'Excluir da nuvem', danger: true });
    if (!ok) return;
    try { clearTimeout(pushTimer); const r = await cloud.deleteAccount(); setCloudUser(null); localStorage.removeItem(OWNER_KEY); delete S.settings.consent; persist(); toast(r?.appleRevoked === false ? 'Conta excluída. Para concluir na Apple: Ajustes › ID Apple › Iniciar sessão com a Apple › Lúnea › Parar de usar' : 'Conta e dados da nuvem excluídos'); refresh(); } catch (e) { toast(`Não foi possível excluir: ${e.message}`); }
  },
  mapc: (el) => { ui.mapCycle = el.dataset.o; refresh(); },
  print: () => window.print(),
  pdf: async (el) => {
    if (el.disabled) return;
    el.disabled = true;
    const label = el.innerHTML;
    el.innerHTML = '<span class="spin"></span> Gerando…';
    try {
      const { blob, name } = await makeReportPDF({ entries: S.entries, settings: S.settings, today: TODAY() });
      const file = new File([blob], name, { type: 'application/pdf' });
      let shared = false;
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Relatório Lúnea' }); shared = true; } catch (e) { shared = e.name === 'AbortError'; }
      }
      if (!shared) downloadFile(name, blob, 'application/pdf');
      toast('PDF pronto');
    } catch (e) {
      console.error(e);
      toast('Não foi possível gerar o PDF');
    } finally { el.disabled = false; el.innerHTML = label; }
  },
  csv: () => { exportCSV(); toast('Planilha exportada'); },
  backup: () => { downloadFile(`lunea-backup-${TODAY()}.json`, JSON.stringify({ app: 'lunea', version: 2, settings: { ...S.settings, pin: '' }, entries: S.entries, deleted: S.deleted }, null, 2), 'application/json'); toast('Backup salvo'); },
  restore: () => document.getElementById('restore-file')?.click(),
  demo: async () => {
    if (Object.keys(S.entries).length && !S.settings.demo) {
      const ok = await confirmSheet({ title: 'Carregar exemplo?', body: 'Seus registros atuais serão substituídos por dados fictícios.', ok: 'Carregar', danger: true });
      if (!ok) return;
    }
    clearTimeout(pushTimer);
    S.entries = makeDemo(TODAY());
    S.settings.demo = true;
    persist(); // dados de exemplo ficam só no aparelho
    toast('Dados de exemplo carregados');
    if (parseHash().name === 'hoje') refresh(); else go('hoje');
  },
  wipe: async () => {
    const n = Object.keys(S.entries).length;
    const ok = await confirmSheet({ title: 'Apagar tudo?', body: `Isso apaga permanentemente ${plural(n, 'dia registrado', 'dias registrados')}, tratamentos e ajustes deste aparelho. Não pode ser desfeito — faça um backup antes, se quiser.${cloudUser ? ' A cópia na nuvem não é apagada (use “Excluir conta” para isso) e você sairá da conta.' : ''}`, ok: 'Apagar tudo', danger: true });
    if (!ok) return;
    clearTimeout(pushTimer);
    if (cloudUser) { try { await cloud.signOut(); } catch (e) { /* offline */ } setCloudUser(null); }
    localStorage.removeItem(KEY);
    localStorage.removeItem(OWNER_KEY);
    S = structuredClone(DEFAULTS);
    ui.ob = 0;
    applyTheme();
    toast('Dados apagados');
    location.hash = '#/hoje';
    draw();
  },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; refresh(); },
  'install-help': () => openSheet(`<h2>Instalar o Lúnea</h2><div class="sub">Funciona offline, direto da tela inicial.</div>
    <div class="feat"><i class="qi-primary">${I.mobile}</i><div><b>iPhone (Safari)</b><span>Toque em Compartilhar e depois em “Adicionar à Tela de Início”.</span></div></div>
    <div class="feat"><i class="qi-foam">${I.mobile}</i><div><b>Android (Chrome)</b><span>Toque no menu ⋮ e em “Instalar app” ou “Adicionar à tela inicial”.</span></div></div>`),
  'save-settings': () => {
    const s = S.settings;
    s.name = document.getElementById('set-name').value.trim();
    s.cycleLen = Math.min(60, Math.max(18, Number(document.getElementById('set-cycle').value) || 28));
    s.periodLen = Math.min(12, Math.max(1, Number(document.getElementById('set-period').value) || 5));
    const lp = document.getElementById('set-last').value;
    s.lastPeriod = isISODate(lp) && lp <= TODAY() ? lp : null;
    saveSettings();
    toast('Ajustes salvos');
    go('mais');
  },
  'tr-add': () => openTreatmentSheet(),
  'tr-del': async (el) => {
    const t = (S.settings.treatments || []).find((x) => x.id === el.dataset.id);
    if (!t) return;
    const ok = await confirmSheet({ title: 'Remover tratamento?', body: `“${esc(t.name)}” será removido da lista.`, ok: 'Remover', danger: true });
    if (!ok) return;
    S.settings.treatments = S.settings.treatments.filter((x) => x.id !== t.id);
    S.deleted.treatments[t.id] = Date.now();
    saveSettings();
    refresh();
  },
  'ob-next': () => { ui.ob = Math.min(3, ui.ob + 1); ui.obDir = ''; draw(); },
  'ob-back': () => { ui.ob = Math.max(0, ui.ob - 1); ui.obDir = 'back'; draw(); },
  'ob-finish': () => {
    const s = S.settings;
    s.name = document.getElementById('ob-name').value.trim();
    s.cycleLen = Math.min(60, Math.max(18, Number(document.getElementById('ob-cycle').value) || 28));
    const last = document.getElementById('ob-last').value;
    if (last && last <= TODAY()) {
      s.lastPeriod = last;
      for (let i = 0; i < s.periodLen; i++) {
        const d = addDays(last, i);
        if (d > TODAY()) break;
        const e = touch(d);
        e.flow = 'M';
        e.flowSet = true;
      }
    }
    s.u = Date.now();
    finishOnboarding();
  },
  'ob-demo': () => {
    S.entries = makeDemo(TODAY());
    S.settings.demo = true;
    S.settings.name = document.getElementById('ob-name').value.trim();
    finishOnboarding();
  },
};

document.addEventListener('click', (ev) => {
  const tip = ev.target.closest('[data-tip]');
  if (tip) { showTip(tip); return; }
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) { ev.preventDefault(); fn(el); }
});
let noteTimer;
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.note) {
    clearTimeout(noteTimer);
    const d = t.dataset.note;
    if (!isISODate(d)) return;
    noteTimer = setTimeout(() => { const e = touch(d); e.note = t.value.slice(0, 4000); cleanupEntry(d); save(); }, 300);
  }
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.matches?.('[data-consent]')) {
    pendingConsent = t.checked ? { at: Date.now(), v: CONSENT_V } : null;
    try { if (pendingConsent) sessionStorage.setItem(CONSENT_KEY, JSON.stringify(pendingConsent)); else sessionStorage.removeItem(CONSENT_KEY); } catch (e) { /* sem sessionStorage */ }
    document.querySelectorAll('.login-btns').forEach((b) => { b.classList.toggle('locked', !pendingConsent); b.inert = !pendingConsent; });
    return;
  }
  if (t.dataset.set) {
    if (!['reminder', 'theme'].includes(t.dataset.set)) return;
    S.settings[t.dataset.set] = t.value;
    saveSettings();
    if (t.dataset.set === 'theme') applyTheme();
    toast('Preferência salva');
  }
  if (t.id === 'restore-file' && t.files?.[0]) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = normalize(JSON.parse(reader.result));
        if (!data) throw new Error('formato');
        const ok = await confirmSheet({ title: 'Restaurar backup?', body: `O arquivo tem ${plural(Object.keys(data.entries).length, 'dia', 'dias')}. Os dados atuais serão substituídos.`, ok: 'Restaurar' });
        if (!ok) return;
        // o backup substitui tudo: os dias voltam com carimbo de agora para prevalecerem na sincronização
        const now = Date.now();
        for (const e of Object.values(data.entries)) e.u = now;
        for (const d of Object.keys(S.entries)) if (!data.entries[d]) data.deleted.entries[d] = now;
        data.settings.treatments = (data.settings.treatments || []).map((t) => ({ ...t, u: now }));
        for (const t of data.settings.treatments) delete data.deleted.treatments[t.id];
        for (const t of S.settings.treatments || []) if (t.id && !data.settings.treatments.some((x) => x.id === t.id)) data.deleted.treatments[t.id] = now;
        if (S.settings.consent) data.settings.consent = S.settings.consent;
        S = { settings: { ...data.settings, onboarded: true, demo: false, pin: S.settings.pin || '', u: now }, entries: data.entries, deleted: data.deleted };
        save();
        applyTheme();
        toast('Backup restaurado');
        refresh();
      } catch (e) { toast('Arquivo inválido'); }
    };
    reader.readAsText(t.files[0]);
    t.value = '';
  }
});
document.addEventListener('pointerdown', (ev) => {
  const b = ev.target.closest('.btn, .quick a, .quick button, .list a, .list button, .plan button, .checkin-cta');
  if (!b || reduceMotion()) return;
  const r = b.getBoundingClientRect();
  const size = Math.max(r.width, r.height) * 2;
  const sp = document.createElement('span');
  sp.className = 'rpl';
  sp.style.cssText = `width:${size}px;height:${size}px;left:${ev.clientX - r.left - size / 2}px;top:${ev.clientY - r.top - size / 2}px`;
  b.appendChild(sp);
  setTimeout(() => sp.remove(), 600);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') closeSheet();
  // mapa do ciclo: as setas andam pelas células e mostram o valor
  const c = ev.target.closest?.('.cm-c');
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[ev.key];
  if (!c || !step) return;
  const to = c.closest('.cmap')?.querySelector(`.cm-c[data-r="${Number(c.dataset.r) + step[0]}"][data-c="${Number(c.dataset.c) + step[1]}"]`);
  if (!to) return;
  ev.preventDefault();
  c.tabIndex = -1; to.tabIndex = 0; to.focus();
  if (to.dataset.tip) showTip(to);
});
window.addEventListener('hashchange', onRoute);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// ------------------------------------------------------------------ INÍCIO
applyTheme();
{
  const r = parseHash();
  ui.route = S.settings.onboarded ? r.name : 'onboarding';
  if (S.settings.onboarded && r.name === 'checkin') startCheckin(r.params.d || TODAY());
  draw();
  lockScreen();
  if (location.hash.startsWith('#/conta-ok')) finishGoogleLogin();
  else if (location.hash.startsWith('#/conta-erro')) { history.replaceState(null, '', '#/mais'); toast('Não foi possível entrar. Tente de novo.'); }
  else cloudStartup();
}
window.addEventListener('online', () => schedulePush(500));
if (S.settings.onboarded && S.settings.reminder) {
  const [hh, mm] = S.settings.reminder.split(':').map(Number);
  const now = new Date();
  if (now.getHours() * 60 + now.getMinutes() >= hh * 60 + mm && !answered(S.entries[TODAY()])) setTimeout(() => toast('Ainda dá tempo do check-in de hoje'), 1200);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
