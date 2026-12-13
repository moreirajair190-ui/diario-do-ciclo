// Saneamento e mesclagem do estado do app (modelo v2: { settings, entries, deleted }).
// Tudo que entra (aparelho, backup, nuvem) passa por sanitizeState. Funções puras, sem DOM: rodam também nos testes (node).

const TAGS = ['sono_ruim', 'sono_bom', 'exercicio', 'cafeina', 'alcool', 'estresse', 'conflito', 'remedio', 'sexo', 'doente'];
const FLOWS = ['none', 'S', 'M'];
const THEMES = ['light', 'dark', 'auto'];
const MAX_NOTE = 4000;
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const stamp = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const str = (v, max) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, max);
const int = (v, min, max, def) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return Number.isInteger(n) && n >= min && n <= max ? n : def; };

// 'AAAA-MM-DD' que existe no calendário (recusa 2026-13-45 e 2026-02-30).
export function isISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function cleanEntry(e) {
  if (!isObj(e)) return null;
  const r = {};
  if (isObj(e.r)) for (let id = 1; id <= 24; id++) { const v = int(e.r[id], 1, 6, 0); if (v) r[id] = v; }
  const out = { flow: FLOWS.includes(e.flow) ? e.flow : 'none', r, note: typeof e.note === 'string' ? e.note.slice(0, MAX_NOTE) : '', tags: Array.isArray(e.tags) ? TAGS.filter((t) => e.tags.includes(t)) : [] };
  if (typeof e.flowSet === 'boolean') out.flowSet = e.flowSet;
  if (stamp(e.u)) out.u = e.u;
  return out;
}

// id de tratamento: só [a-z0-9-]. Sem id (dado antigo), deriva um id estável de nome|início,
// para que dois aparelhos cheguem ao mesmo id sem combinar nada.
const cleanId = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) : '');
function legacyId(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `t-${(h >>> 0).toString(36)}`;
}
function cleanTreatments(list) {
  const out = new Map();
  for (const t of Array.isArray(list) ? list : []) {
    if (!isObj(t)) continue;
    const name = str(t.name, 60).trim();
    if (!name || !isISODate(t.start)) continue;
    const x = { id: cleanId(t.id) || legacyId(`${name}|${t.start}`), name, dose: str(t.dose, 60).trim(), start: t.start, end: isISODate(t.end) ? t.end : '' };
    if (stamp(t.u)) x.u = t.u;
    const prev = out.get(x.id);
    if (!prev || (x.u || 0) > (prev.u || 0)) out.set(x.id, x);
  }
  return [...out.values()];
}

function cleanSettings(raw) {
  const s = isObj(raw) ? raw : {};
  const out = {
    name: str(s.name, 40).trim(),
    cycleLen: int(s.cycleLen, 18, 60, 28),
    periodLen: int(s.periodLen, 1, 12, 5),
    lastPeriod: isISODate(s.lastPeriod) ? s.lastPeriod : null,
    onboarded: s.onboarded === true,
    demo: s.demo === true,
    pin: typeof s.pin === 'string' && /^[a-f0-9]{64}$/.test(s.pin) ? s.pin : '',
    treatments: cleanTreatments(s.treatments),
  };
  // opcionais: só entram quando válidos (o app completa o resto com os padrões)
  if (s.reminder === '' || (typeof s.reminder === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.reminder))) out.reminder = s.reminder;
  if (THEMES.includes(s.theme)) out.theme = s.theme;
  if (stamp(s.themeV)) out.themeV = s.themeV;
  if (typeof s.skipName === 'boolean') out.skipName = s.skipName;
  if (Array.isArray(s.sosPlan)) out.sosPlan = s.sosPlan.filter((x) => typeof x === 'string' && x.trim()).slice(0, 12).map((x) => x.slice(0, 120));
  if (isObj(s.consent) && stamp(s.consent.at) && typeof s.consent.v === 'string') out.consent = { at: s.consent.at, v: s.consent.v.slice(0, 20) };
  if (stamp(s.u)) out.u = s.u;
  return out;
}

function cleanDeleted(raw) {
  const d = isObj(raw) ? raw : {};
  const out = { entries: {}, treatments: {} };
  for (const [k, v] of Object.entries(isObj(d.entries) ? d.entries : {})) if (isISODate(k) && stamp(v)) out.entries[k] = v;
  for (const [k, v] of Object.entries(isObj(d.treatments) ? d.treatments : {})) if (/^[a-z0-9-]{1,40}$/.test(k) && stamp(v)) out.treatments[k] = v;
  // `from` (opcional): momento em que este aparelho passou a carimbar alterações; ver mergeData.
  if (stamp(d.from)) out.from = d.from;
  return out;
}

// Devolve { settings, entries, deleted } só com o que é válido; null se `raw` não tiver `entries` objeto.
export function sanitizeState(raw) {
  if (!isObj(raw) || !isObj(raw.entries)) return null;
  const entries = {};
  for (const [d, e] of Object.entries(raw.entries)) {
    if (!isISODate(d)) continue;
    const c = cleanEntry(e);
    if (c) entries[d] = c;
  }
  return { settings: cleanSettings(raw.settings), entries, deleted: cleanDeleted(raw.deleted) };
}

// ------------------------------------------------------------------ mesclagem aparelho + nuvem
// Regras (o relógio dos aparelhos decide; relógio muito errado pode inverter a ordem):
// 1. Dia ou tratamento dos dois lados: vence o `u` (ms da última alteração) maior; empate fica com este aparelho.
//    Se só um lado tem `u`, vence esse lado. Sem `u` nos dois (dados antigos): dia com mais itens respondidos.
// 2. Marca de exclusão (deleted.entries / deleted.treatments): apaga o registro quando é mais nova que o `u` dele.
//    Registro antigo, sem `u`, é apagado por qualquer marca — exceto marcas anteriores a `deleted.from`
//    (momento em que o aparelho migrou para esta versão): nesse caso não dá para saber quem é mais novo e o registro fica.
//    Registro que sobrevive remove a marca; as demais marcas são unidas ficando a mais nova.
// 3. Ajustes: vence o bloco com `settings.u` maior. Sem `u` nos dois lados, ficam os deste aparelho,
//    menos os campos que aqui estão vazios ou no padrão (esses vêm da nuvem). O PIN é sempre o deste aparelho.
const count = (e) => (e?.r ? Object.keys(e.r).length : 0) + (e?.flow && e.flow !== 'none' ? 1 : 0) + (e?.note ? 1 : 0) + (e?.tags?.length ? 1 : 0);
const LEGACY_DEFAULTS = { name: '', cycleLen: 28, periodLen: 5, lastPeriod: null, reminder: '21:00', theme: 'light' };

function pick(l, r, legacyLocalWins) {
  if (!l || !r) return l || r;
  const lu = l.u || 0, ru = r.u || 0;
  if (!lu && !ru) return legacyLocalWins(l, r) ? l : r;
  return lu >= ru ? l : r;
}
// Une dois mapas de registros aplicando as marcas de exclusão. Devolve [registros, marcas].
function mergeRecords(L, R, delL, delR, from, legacyLocalWins) {
  const out = {}, marks = {};
  for (const k of new Set([...Object.keys(delR), ...Object.keys(delL)])) marks[k] = Math.max(delL[k] || 0, delR[k] || 0);
  for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) {
    const rec = pick(L[k], R[k], legacyLocalWins);
    const ts = marks[k] || 0;
    if (ts > (rec.u || 0) && (rec.u || ts > from)) continue; // excluído depois da última alteração
    out[k] = rec;
    delete marks[k];
  }
  return [out, marks];
}

export function mergeData(local, remote) {
  if (!remote) return local;
  const ls = local?.settings || {}, rs = remote.settings || {};
  const ld = local?.deleted || {}, rd = remote.deleted || {};
  const from = Math.max(ld.from || 0, rd.from || 0);

  const [entries, delEntries] = mergeRecords(local?.entries || {}, remote.entries || {}, ld.entries || {}, rd.entries || {}, from, (l, r) => count(l) >= count(r));

  // tratamentos: por id; item antigo sem id usa nome|início
  const byId = (list) => Object.fromEntries((list || []).filter((t) => t && typeof t === 'object').map((t) => [t.id || `${t.name}|${t.start}`, t]));
  const [tr, delTr] = mergeRecords(byId(ls.treatments), byId(rs.treatments), ld.treatments || {}, rd.treatments || {}, from, () => true);

  const lu = ls.u || 0, ru = rs.u || 0;
  let settings;
  if (lu || ru) {
    settings = lu >= ru ? { ...rs, ...ls } : { ...ls, ...rs };
    settings.u = Math.max(lu, ru);
    // campo vazio no lado mais novo não apaga o que o outro lado tem preenchido (ex.: aparelho recém-instalado)
    const loser = lu >= ru ? rs : ls;
    for (const k of ['name', 'lastPeriod']) if (!settings[k] && loser[k]) settings[k] = loser[k];
    if (!settings.sosPlan?.length && loser.sosPlan?.length) settings.sosPlan = loser.sosPlan;
  } else {
    settings = { ...rs, ...ls };
    for (const [k, def] of Object.entries(LEGACY_DEFAULTS)) if ((ls[k] == null || ls[k] === def) && rs[k] != null) settings[k] = rs[k];
    if (!ls.sosPlan?.length && rs.sosPlan?.length) settings.sosPlan = rs.sosPlan;
  }
  // valem só para este aparelho
  settings.pin = ls.pin || '';
  settings.demo = !!ls.demo;
  settings.onboarded = !!(ls.onboarded || rs.onboarded);
  // item antigo sem id que repete nome|início de outro (com id) é o mesmo tratamento
  const named = new Set(Object.values(tr).filter((t) => t.id).map((t) => `${t.name}|${t.start}`));
  settings.treatments = Object.values(tr).filter((t) => t.id || !named.has(`${t.name}|${t.start}`));

  const deleted = { entries: delEntries, treatments: delTr };
  if (from) deleted.from = from;
  return { settings, entries, deleted };
}
