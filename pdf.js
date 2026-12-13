// Relatório para consulta em PDF (A4, no máximo 4 páginas), desenhado com jsPDF.
import { analyzeAll, STATUS_TEXT, cycleLengths, cycleDxLabel, diffDays, parseISO } from './cpass.js?v=5.3';
import { DOMAINS, ITEMS } from './data.js?v=5.3';
import { averageProfile, signalFn, ownDate } from './charts.js?v=5.3';

const C = {
  ink: [29, 27, 51], muted: [110, 107, 133], line: [228, 224, 238], soft: [247, 245, 251],
  primary: [75, 63, 181], primarySoft: [233, 230, 250], tide: [164, 99, 214], tideSoft: [243, 232, 251],
  coral: [232, 97, 92], coralSoft: [251, 227, 225], foam: [47, 165, 143], foamSoft: [220, 243, 238],
  sun: [196, 128, 30], sunSoft: [251, 239, 217], white: [255, 255, 255],
};
const SEV = [[238, 240, 244], [207, 232, 226], [185, 215, 234], [167, 181, 236], [155, 139, 224], [196, 111, 176], [226, 87, 95]];
const TONE = { strong: [C.coralSoft, C.coral], mid: [C.sunSoft, C.sun], soft: [C.foamSoft, C.foam], neutral: [C.primarySoft, C.primary] };
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SHORT = { lab: 'Labilidade', irr: 'Irritação / raiva', dep: 'Humor deprimido', anx: 'Ansiedade', int: 'Menor interesse', conc: 'Concentração', leth: 'Energia baixa', app: 'Apetite', sleep: 'Sono', over: 'Sobrecarga', phys: 'Físicos' };
const FACTOR_NAMES = { sono_ruim: 'Dormiu mal', sono_bom: 'Dormiu bem', exercicio: 'Exercício', cafeina: 'Cafeína', alcool: 'Álcool', estresse: 'Estresse alto', conflito: 'Conflito', remedio: 'Tomou o remédio', sexo: 'Relação sexual', doente: 'Doente' };

const clean = (s) => String(s ?? '')
  .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[−–—]/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=')
  .replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
const fmtFull = (iso) => { const d = parseISO(iso); return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
const fmtShort = (iso) => { const d = parseISO(iso); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const fmtD = (iso) => `${fmtShort(iso)}/${parseISO(iso).getUTCFullYear()}`;
const num = (v, d = 1) => (v == null || Number.isNaN(v) ? '-' : v.toFixed(d).replace('.', ','));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function loadJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/jspdf.umd.min.js', import.meta.url).href;
    // se a carga falhar (offline, resposta que não é o script), tira a tag para a próxima tentativa começar limpa
    const fail = () => { s.remove(); reject(new Error('Não foi possível carregar o gerador de PDF')); };
    s.onload = () => (window.jspdf?.jsPDF ? resolve(window.jspdf.jsPDF) : fail());
    s.onerror = fail;
    document.head.appendChild(s);
  });
}

export async function makeReportPDF({ entries, settings, today }) {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, H = 297, M = 16, CW = W - 2 * M, BOTTOM = H - 18;
  let y = M;

  const fill = (c) => doc.setFillColor(...c);
  const stroke = (c) => doc.setDrawColor(...c);
  const font = (size, style = 'normal', c = C.ink) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...c); };
  const text = (s, x, yy, opt) => doc.text(clean(s), x, yy, opt);
  const lineH = (size, lh = 1.35) => size * 0.3528 * lh;
  const wrap = (s, w) => doc.splitTextToSize(clean(s), w);
  const para = (s, x, yy, w, size = 9.5, style = 'normal', c = C.ink, lh = 1.35) => {
    font(size, style, c);
    const lines = wrap(s, w);
    doc.text(lines, x, yy, { lineHeightFactor: lh });
    return yy + lines.length * lineH(size, lh);
  };
  const h2 = (s, sub) => {
    font(12.5, 'bold');
    text(s, M, y);
    if (sub) { font(8.5, 'normal', C.muted); text(sub, W - M, y, { align: 'right' }); }
    y += 2.4;
    stroke(C.line); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
    y += 6;
  };
  // primeira linha que cabe na largura w (com "..." se cortar); usa a fonte já definida
  const fit = (s, w) => { const l = wrap(s, w); return l.length > 1 ? l[0].replace(/[\s.,;:]+$/, '') + '...' : (l[0] || ''); };
  const name = (settings.name || '').trim();
  const newPage = () => {
    doc.addPage();
    y = M;
    font(8.5, 'bold', C.primary); text('Lúnea', M, y);
    font(8.5, 'normal', C.muted); text(`${name ? name + ' · ' : ''}Relatório de sintomas pré-menstruais · ${fmtD(today)}`, W - M, y, { align: 'right' });
    y += 9;
  };

  // ---------- dados
  const res = analyzeAll(entries, today);
  const st = STATUS_TEXT[res.status];
  const dates = Object.keys(entries).sort();
  const recorded = Object.values(entries).filter((e) => e.r && Object.keys(e.r).length).length;
  const lens = cycleLengths(res.onsets);
  const analyzable = res.cycles.filter((c) => c.sufficient);
  const shown = analyzable.slice(-6);

  // ---------- página 1: identificação, resultado e perfil
  fill(C.primary); doc.rect(0, 0, W, 34, 'F');
  fill([95, 78, 200]); doc.circle(W - 22, 4, 26, 'F');
  fill(C.white); doc.circle(M + 7, 17, 7, 'F');
  fill(C.primary); doc.circle(M + 10, 14.5, 6, 'F');
  fill([255, 140, 120]); doc.circle(M + 13.5, 10.5, 1.2, 'F');
  font(17, 'bold', C.white); text('Lúnea', M + 18, 16);
  font(9.5, 'normal', [225, 222, 250]); text('Relatório de sintomas pré-menstruais · DRSP + C-PASS', M + 18, 22.5);
  font(8.5, 'normal', [225, 222, 250]); text(`Gerado em ${fmtFull(today)}`, W - M, 28.5, { align: 'right' });
  y = 46;

  font(15, 'bold'); text(name || 'Paciente: ______________________________', M, y);
  y += 6;
  const facts = [];
  if (dates.length) facts.push(`Período: ${fmtD(dates[0])} a ${fmtD(dates[dates.length - 1])}`);
  facts.push(`${recorded} dias com registro`);
  facts.push(`${res.onsets.length} início(s) de menstruação`);
  if (lens.length) facts.push(`ciclo médio de ${Math.round(mean(lens))} dias (${Math.min(...lens)} a ${Math.max(...lens)})`);
  y = para(facts.join('  ·  '), M, y, CW, 9.5, 'normal', C.muted) + 4;

  // caixa do resultado
  const [bg, accent] = TONE[st.tone] || TONE.neutral;
  font(13.5, 'bold');
  const tLines = wrap(st.title, CW - 16);
  font(9.5);
  const bLines = wrap(st.body, CW - 16);
  const boxH = 10 + tLines.length * lineH(13.5, 1.2) + bLines.length * lineH(9.5) + 6;
  fill(bg); doc.roundedRect(M, y, CW, boxH, 4, 4, 'F');
  fill(accent); doc.roundedRect(M, y, 2.4, boxH, 1.2, 1.2, 'F');
  font(7.5, 'bold', accent); text('RESULTADO DA ANÁLISE C-PASS', M + 8, y + 7);
  font(13.5, 'bold'); doc.text(tLines, M + 8, y + 13.5, { lineHeightFactor: 1.2 });
  font(9.5, 'normal', C.ink); doc.text(bLines, M + 8, y + 13.5 + tLines.length * lineH(13.5, 1.2) + 1, { lineHeightFactor: 1.35 });
  y += boxH + 6;

  // números-chave
  const tiles = [[res.analyzable, 'ciclos analisáveis', '(mínimo de 2)'], [res.nPMDD, 'ciclos compatíveis', 'com TDPM'], [res.nMRMD, 'com sintoma emocional', 'central cíclico'], [res.nPME, 'com piora sem', 'remissão (PME)']];
  const tw = (CW - 9) / 4;
  tiles.forEach(([v, a, b], i) => {
    const x = M + i * (tw + 3);
    fill(C.soft); doc.roundedRect(x, y, tw, 22, 3, 3, 'F');
    font(16, 'bold', C.primary); text(String(v), x + tw / 2, y + 9.5, { align: 'center' });
    font(7.5, 'normal', C.muted); text(a, x + tw / 2, y + 15, { align: 'center' }); text(b, x + tw / 2, y + 18.5, { align: 'center' });
  });
  y += 30;

  // gráfico do perfil médio
  h2('Perfil médio ao longo do ciclo', 'sintomas emocionais centrais (itens 1 a 8)');
  if (res.onsets.length) {
    const core = signalFn(entries, 'core');
    const prof = averageProfile(res.onsets, core);
    const days = prof.map((p) => p.cd);
    const gx = M + 8, gw = CW - 10, gy = y, gh = 58;
    const xOf = (cd) => gx + (days.indexOf(cd) / (days.length - 1)) * gw;
    const yOf = (v) => gy + gh - ((v - 1) / 5) * gh;
    const band = (a, b, c, label, lc) => {
      fill(c); doc.rect(xOf(a) - 1.5, gy, xOf(b) - xOf(a) + 3, gh, 'F');
      font(7, 'bold', lc); text(label, (xOf(a) + xOf(b)) / 2, gy + 4, { align: 'center' });
    };
    band(-7, -1, C.tideSoft, 'semana pré', C.tide);
    band(1, 3, C.coralSoft, 'fluxo', C.coral);
    band(4, 10, C.foamSoft, 'semana pós', C.foam);
    stroke(C.line); doc.setLineWidth(0.2);
    for (let v = 1; v <= 6; v++) { doc.line(gx, yOf(v), gx + gw, yOf(v)); font(7, 'normal', C.muted); text(String(v), gx - 3, yOf(v) + 1, { align: 'right' }); }
    stroke(C.muted); doc.setLineDashPattern([1, 1], 0); doc.setLineWidth(0.3); doc.line(gx, yOf(4), gx + gw, yOf(4)); doc.setLineDashPattern([], 0);
    // ciclos individuais
    stroke([200, 196, 215]); doc.setLineWidth(0.25);
    for (const o of res.onsets.slice(-6)) {
      let prev = null;
      for (const cd of days) {
        const od = ownDate(res.onsets, o, cd);
        const v = od ? core(od) : null;
        const pt = v == null ? null : [xOf(cd), yOf(v)];
        if (pt && prev) doc.line(prev[0], prev[1], pt[0], pt[1]);
        prev = pt;
      }
    }
    // média
    stroke(C.primary); doc.setLineWidth(0.9);
    let prev = null;
    for (const p of prof) {
      const pt = p.mean == null ? null : [xOf(p.cd), yOf(p.mean)];
      if (pt && prev) doc.line(prev[0], prev[1], pt[0], pt[1]);
      prev = pt;
    }
    for (const p of prof) if (p.mean != null) { fill(C.white); stroke(C.primary); doc.setLineWidth(0.5); doc.circle(xOf(p.cd), yOf(p.mean), 0.8, 'FD'); }
    font(7, 'normal', C.muted);
    for (const cd of [-14, -7, -1, 1, 4, 10, 12]) text(String(cd), xOf(cd), gy + gh + 4, { align: 'center' });
    y = gy + gh + 9;
    font(7.5, 'normal', C.muted);
    fill(C.primary); doc.rect(M, y - 1.6, 6, 1.2, 'F'); text(`média de ${res.onsets.length} ciclo(s)`, M + 8, y);
    fill([200, 196, 215]); doc.rect(M + 48, y - 1.4, 6, 0.8, 'F'); text('cada ciclo', M + 56, y);
    text('x: dias antes (-) e depois do 1º dia da menstruação · 1 nenhuma a 6 extrema · tracejado = 4', W - M, y, { align: 'right' });
    y += 9;
  } else {
    y = para('Ainda não há inícios de menstruação registrados para montar o perfil do ciclo.', M, y, CW, 9.5, 'normal', C.muted) + 6;
  }

  if (res.onsets.length && y < BOTTOM - 24) {
    h2('Ciclos registrados', 'mais recentes');
    const byOnset = Object.fromEntries(res.cycles.map((c) => [c.onset, c]));
    font(8, 'bold', C.muted);
    text('Início', M + 2, y); text('Duração', M + 34, y); text('Análise C-PASS', M + 62, y);
    y += 2.5;
    // duração direto dos inícios: cycleLengths() descarta intervalos fora de 18-60 dias e perderia o alinhamento
    const list = res.onsets.map((o, i) => ({ o, len: i < res.onsets.length - 1 ? diffDays(o, res.onsets[i + 1]) : null })).slice(-6).reverse();
    list.forEach((r, i) => {
      if (y > BOTTOM - 6) return;
      if (i % 2 === 0) { fill(C.soft); doc.rect(M, y, CW, 6, 'F'); }
      const c = byOnset[r.o];
      const pm = !!c && c.sufficient && c.diagnosis === 'PMDD';
      font(9); text(fmtD(r.o), M + 2, y + 4.2);
      text(r.len ? `${r.len} dias` : 'em curso', M + 34, y + 4.2);
      // fonte menor na coluna da análise para caber o texto mais longo (>= 5 domínios sem prejuízo funcional)
      font(8, pm ? 'bold' : 'normal', pm ? C.coral : C.ink); doc.text(fit(c ? cycleDxLabel(c) : '-', CW - 64), M + 62, y + 4.2);
      y += 6;
    });
  }

  // ---------- página 2: domínios
  newPage();
  h2('Domínios do DSM-5 por ciclo', shown.length ? `${shown.length} ciclo(s) analisável(is) mais recente(s)` : '');
  if (shown.length) {
    const lw = 64, cw = (CW - lw) / shown.length, rh = 7;
    font(8, 'bold', C.muted);
    text('Domínio', M, y);
    shown.forEach((c, i) => text(`ciclo ${fmtShort(c.onset)}`, M + lw + cw * i + cw / 2, y, { align: 'center' }));
    y += 3;
    DOMAINS.forEach((d, r) => {
      if (r % 2 === 0) { fill(C.soft); doc.rect(M, y, CW, rh, 'F'); }
      font(9, d.core ? 'bold' : 'normal'); text(`${d.name}${d.core ? ' *' : ''}`, M + 2, y + 4.8);
      shown.forEach((c, i) => {
        const cx = M + lw + cw * i + cw / 2;
        const dm = c.domains[d.key];
        if (dm.meets) { fill(C.tideSoft); doc.roundedRect(cx - 9, y + 1.1, 18, rh - 2.2, 2, 2, 'F'); font(8, 'bold', C.tide); text('cumpre', cx, y + 4.7, { align: 'center' }); }
        else if (dm.pme) { fill(C.sunSoft); doc.roundedRect(cx - 9, y + 1.1, 18, rh - 2.2, 2, 2, 'F'); font(8, 'bold', C.sun); text('PME', cx, y + 4.7, { align: 'center' }); }
        else { font(9, 'normal', C.muted); text('-', cx, y + 4.8, { align: 'center' }); }
      });
      y += rh;
    });
    stroke(C.ink); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
    font(9, 'bold'); text('Classificação do ciclo', M + 2, y + 5);
    shown.forEach((c, i) => {
      // rótulo curto (a coluna é estreita); o texto completo de cycleDxLabel(c) está na tabela da página 1
      const lbl = c.noImpairment ? 's/ prejuízo' : c.diagnosis === 'PMDD' ? 'TDPM' : c.diagnosis === 'MRMD' ? 'MRMD' : c.diagnosis === 'physical' ? 'não central' : '-';
      font(8.5, 'bold', c.diagnosis === 'PMDD' && !c.noImpairment ? C.coral : C.ink); text(lbl, M + lw + cw * i + cw / 2, y + 5, { align: 'center' });
    });
    y += 10;
    y = para('cumpre = intensidade >= 4 em 2+ dias da semana pré, elevação >= 30% em relação à semana pós e notas <= 3 na semana pós. PME = piora pré-menstrual sem remissão. * sintoma afetivo central. Ciclo TDPM: 5+ domínios com pelo menos 1 central e prejuízo funcional registrado (itens 22 a 24). s/ prejuízo = 5+ domínios com 1 central, mas sem prejuízo funcional registrado. MRMD = sintoma emocional central cíclico em menos de 5 domínios.', M, y, CW, 7.5, 'normal', C.muted) + 7;

    // barras pré × pós
    h2('Semana pré × semana pós', 'maior média do domínio, média dos ciclos analisáveis');
    const rows = DOMAINS.map((d) => {
      const ids = ITEMS.filter((i) => i.domain === d.key).map((i) => i.id);
      const pre = [], post = [];
      for (const c of analyzable) {
        const p = ids.map((id) => c.items[id].preMean).filter((v) => v != null);
        const q = ids.map((id) => c.items[id].postMean).filter((v) => v != null);
        if (p.length) pre.push(Math.max(...p));
        if (q.length) post.push(Math.max(...q));
      }
      return { d, pre: mean(pre), post: mean(post) };
    });
    const lw2 = 46, bw = CW - lw2 - 14;
    const bx = (v) => (v == null ? 0 : ((v - 1) / 5) * bw);
    for (const r of rows) {
      font(8.5, r.d.core ? 'bold' : 'normal'); text(SHORT[r.d.key], M, y + 3.2);
      fill(C.soft); doc.roundedRect(M + lw2, y, bw, 2.6, 1.3, 1.3, 'F'); doc.roundedRect(M + lw2, y + 3.4, bw, 2.6, 1.3, 1.3, 'F');
      if (r.pre != null) { fill(C.tide); doc.roundedRect(M + lw2, y, Math.max(2.6, bx(r.pre)), 2.6, 1.3, 1.3, 'F'); }
      if (r.post != null) { fill(C.foam); doc.roundedRect(M + lw2, y + 3.4, Math.max(2.6, bx(r.post)), 2.6, 1.3, 1.3, 'F'); }
      font(7.5, 'bold', C.tide); text(num(r.pre), W - M, y + 2.3, { align: 'right' });
      font(7.5, 'bold', C.foam); text(num(r.post), W - M, y + 5.7, { align: 'right' });
      y += 9.2;
    }
    font(7.5, 'normal', C.muted);
    fill(C.tide); doc.rect(M + lw2, y - 1.6, 6, 2, 'F'); text('semana pré (dias -7 a -1)', M + lw2 + 8, y);
    fill(C.foam); doc.rect(M + lw2 + 50, y - 1.6, 6, 2, 'F'); text('semana pós (dias 4 a 10)', M + lw2 + 58, y);
    text('escala 1 a 6', W - M, y, { align: 'right' });
  } else {
    y = para('Ainda não há ciclos analisáveis (são necessários pelo menos 4 dias registrados na semana antes e na semana depois da menstruação). Continue o registro diário por pelo menos 2 ciclos.', M, y, CW, 9.5, 'normal', C.muted);
  }

  // ---------- página 3: itens e mapa
  if (analyzable.length) {
    newPage();
    h2('Médias por item', 'ciclos analisáveis');
    const cols = [[M + 2, 'Item', 'left'], [M + 104, 'Pré', 'right'], [M + 124, 'Pós', 'right'], [M + 146, 'Elevação', 'right'], [W - M - 2, 'Ciclos que cumprem', 'right']];
    font(8, 'bold', C.muted);
    cols.forEach(([x, l, a]) => text(l, x, y, { align: a }));
    y += 2.5;
    const rh = 5.3;
    ITEMS.forEach((it, r) => {
      const xs = analyzable.map((c) => c.items[it.id]);
      const avg = (k) => mean(xs.map((x) => x[k]).filter((v) => v != null));
      const pct = avg('pct');
      if (r % 2 === 0) { fill(C.soft); doc.rect(M, y, CW, rh, 'F'); }
      const yy = y + 3.7;
      font(8.5); text(`${it.code}  ${it.short}`, M + 2, yy);
      font(8.5, 'bold', C.tide); text(num(avg('preMean')), M + 104, yy, { align: 'right' });
      font(8.5, 'bold', C.foam); text(num(avg('postMean')), M + 124, yy, { align: 'right' });
      font(8.5, pct != null && pct >= 30 ? 'bold' : 'normal', pct != null && pct >= 30 ? C.coral : C.muted);
      text(pct == null ? '-' : `${Math.round(pct)}%`, M + 146, yy, { align: 'right' });
      font(8.5, 'normal', C.ink);
      text(it.domain && it.domain !== 'impair' ? `${xs.filter((x) => x.meets).length} de ${xs.length}` : 'n/a', W - M - 2, yy, { align: 'right' });
      y += rh;
    });
    y += 2;
    y = para('Elevação = (média pré - média pós) / (maior nota da paciente - 1). Itens de prejuízo funcional (22 a 24) não contam como domínio.', M, y + 2, CW, 7.5, 'normal', C.muted) + 6;

    // mapa do ciclo
    h2('Mapa do ciclo', 'intensidade média por dia');
    const mapDays = [];
    for (let cd = -10; cd <= 12; cd++) if (cd !== 0) mapDays.push(cd);
    const lw = 34, cs = (CW - lw) / mapDays.length, ch = 5.2;
    const band = (cd) => (cd >= -7 && cd <= -1 ? C.tide : cd >= 1 && cd <= 3 ? C.coral : cd >= 4 && cd <= 10 ? C.foam : null);
    mapDays.forEach((cd, i) => { const b = band(cd); if (b) { fill(b); doc.rect(M + lw + i * cs + 0.3, y - 1.5, cs - 0.6, 1.2, 'F'); } });
    y += 1;
    for (const d of DOMAINS) {
      const ids = ITEMS.filter((i) => i.domain === d.key).map((i) => i.id);
      font(7.8, d.core ? 'bold' : 'normal'); text(SHORT[d.key], M, y + 3.8);
      mapDays.forEach((cd, i) => {
        const vals = [];
        for (const o of res.onsets) {
          const od = ownDate(res.onsets, o, cd);
          const r = od ? entries[od]?.r : null;
          if (!r) continue;
          const v = ids.map((id) => r[id]).filter((x) => typeof x === 'number');
          if (v.length) vals.push(Math.max(...v));
        }
        const m = mean(vals);
        fill(m == null ? C.white : SEV[Math.max(1, Math.min(6, Math.round(m)))]);
        if (m == null) { stroke(C.line); doc.setLineWidth(0.2); doc.roundedRect(M + lw + i * cs + 0.3, y + 0.3, cs - 0.6, ch - 0.6, 0.8, 0.8, 'D'); }
        else doc.roundedRect(M + lw + i * cs + 0.3, y + 0.3, cs - 0.6, ch - 0.6, 0.8, 0.8, 'F');
      });
      y += ch;
    }
    font(7, 'normal', C.muted);
    mapDays.forEach((cd, i) => { if ([-10, -7, -1, 1, 4, 10, 12].includes(cd)) text(String(cd), M + lw + i * cs + cs / 2, y + 3.5, { align: 'center' }); });
    y += 8;
    text('nenhuma', M + lw, y);
    for (let k = 1; k <= 6; k++) { fill(SEV[k]); doc.roundedRect(M + lw + 13 + (k - 1) * 7, y - 2.6, 6, 3.2, 0.8, 0.8, 'F'); }
    text('extrema', M + lw + 13 + 6 * 7 + 1, y);
    text('faixas: semana pré · fluxo · semana pós', W - M, y, { align: 'right' });
  }

  // ---------- página 4: tratamentos, fatores, anotações e método
  newPage();
  const tr = Array.isArray(settings.treatments) ? settings.treatments : [];
  if (tr.length) {
    h2('Tratamentos registrados', 'mais recentes primeiro');
    const trs = [...tr].sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))).slice(0, 4);
    for (const t of trs) {
      font(9.5, 'bold'); doc.text(fit(`${t.name || 'Tratamento'}${t.dose ? ` (${t.dose})` : ''}`, CW - 52), M, y);
      font(9.5, 'normal', C.muted); text(`${t.start ? fmtD(t.start) : '?'} a ${t.end ? fmtD(t.end) : 'em uso'}`, W - M, y, { align: 'right' });
      y += 5.5;
    }
    if (tr.length > trs.length) { font(7.5, 'normal', C.muted); text(`+ ${tr.length - trs.length} tratamento(s) anterior(es) não listado(s)`, M, y); y += 5; }
    y += 5;
  }
  const core = signalFn(entries, 'core');
  const fx = Object.keys(FACTOR_NAMES).map((k) => {
    const on = [], off = [];
    for (const [d, e] of Object.entries(entries)) {
      const v = core(d);
      if (v == null) continue;
      ((e.tags || []).includes(k) ? on : off).push(v);
    }
    return { k, n: on.length, d: on.length >= 3 && off.length ? mean(on) - mean(off) : null };
  }).filter((f) => f.d != null).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6);
  if (fx.length) {
    h2('Fatores do dia associados aos sintomas', 'associação, não causa');
    for (const f of fx) {
      font(9); text(`${FACTOR_NAMES[f.k]}  (${f.n} dias)`, M, y);
      font(9, 'bold', f.d >= 0.25 ? C.coral : f.d <= -0.25 ? C.foam : C.muted);
      text(`${f.d >= 0 ? '+' : '-'}${num(Math.abs(f.d))} nos sintomas centrais`, W - M, y, { align: 'right' });
      y += 5.6;
    }
    y += 4;
  }
  const notes = dates.filter((d) => entries[d].note).slice(-14);
  if (notes.length) {
    h2('Anotações da paciente', 'mais recentes');
    // da mais recente para a mais antiga; cada nota ocupa no máximo 6 linhas e nada passa de y = 200
    for (const d of notes.reverse()) {
      font(8.8);
      let lines = wrap(entries[d].note, CW - 22);
      if (lines.length > 6) { lines = lines.slice(0, 6); lines[5] += ' ...'; }
      if (y + lines.length * lineH(8.8) > 200) break;
      font(8.5, 'bold', C.muted); text(fmtD(d), M, y);
      font(8.8); doc.text(lines, M + 22, y, { lineHeightFactor: 1.35 });
      y += lines.length * lineH(8.8) + 1.6;
    }
    y += 4;
  }
  if (y < 205) {
    h2('Observações do profissional');
    stroke(C.line); doc.setLineWidth(0.3);
    const end = Math.min(BOTTOM - 48, y + 50);
    for (let ly = y + 4; ly < end; ly += 8) doc.line(M, ly, W - M, ly);
    y = end + 6;
  }
  if (y > BOTTOM - 40) newPage(); // salvaguarda: o Método e o aviso final nunca ficam sobre o rodapé nem fora da folha
  h2('Método');
  y = para('Registro diário prospectivo com o Daily Record of Severity of Problems (DRSP; 24 itens, escala 1 a 6), versão em português. Análise pelo Carolina Premenstrual Assessment Scoring System (C-PASS): semana pré-menstrual = dias -7 a -1; pós-menstrual = dias 4 a 10 (dia 1 = início do fluxo). Ciclo analisável: 4 ou mais dias registrados em cada janela. O resultado final exige o padrão em pelo menos 2 ciclos (DSM-5-TR, critério F).', M, y, CW, 8.2, 'normal', C.ink) + 2;
  y = para('Endicott J, Nee J, Harrison W. Arch Womens Ment Health 2006;9:41-49 · Henz A et al. Rev Bras Ginecol Obstet 2018;40:20-25 · Eisenlohr-Moul TA et al. Am J Psychiatry 2017;174:51-59 · American Psychiatric Association. DSM-5-TR, 2022.', M, y, CW, 7.5, 'normal', C.muted) + 3;
  para('Este relatório organiza o autorregistro da paciente e não substitui a avaliação clínica.', M, y, CW, 8, 'bold', C.ink);

  // rodapés
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    stroke(C.line); doc.setLineWidth(0.3); doc.line(M, H - 12, W - M, H - 12);
    font(7.5, 'normal', C.muted);
    text('Lúnea · registro DRSP com análise C-PASS · não substitui avaliação clínica', M, H - 7.5);
    text(`Página ${p} de ${n}`, W - M, H - 7.5, { align: 'right' });
  }
  return { blob: doc.output('blob'), name: `lunea-relatorio-${today}.pdf`, pages: n };
}
