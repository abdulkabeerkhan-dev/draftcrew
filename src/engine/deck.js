'use strict';
// One layout engine, two outputs: the boxes below become the real .pptx and the preview in the app.
const { look, full, compact } = require('./looks');
const { chartData, chartSvg } = require('./charts');

const W = 13.333, H = 7.5, M = 0.75;
const LAYOUTS = ['cover', 'points', 'stats', 'chart', 'table', 'compare', 'timeline', 'statement', 'closing'];
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

/** Biggest font size, in points, that lets this text fit its box. */
function fit(text, w, h, max, min = 11, lead = 1.2, wide = 0.52) {
  for (let s = max; s > min; s -= 1) if (tall(text, w, s, lead, wide) <= h) return s;
  return min;
}
/** Roughly how tall this text is, in inches. */
function tall(text, w, size, lead = 1.2, wide = 0.52) {
  const perLine = Math.max(1, Math.floor((w * 72) / (size * wide)));
  let lines = 0;
  for (const para of String(text).split('\n')) {
    let len = 0; lines++;
    for (const word of para.split(/\s+/)) { if (len && len + word.length + 1 > perLine) { lines++; len = 0; } len += word.length + (len ? 1 : 0); }
  }
  return (lines * size * lead) / 72;
}
const oneLine = (text, w, max, min) => Math.max(min, Math.min(max, Math.floor((w * 72) / (Math.max(1, String(text).length) * 0.76))));

function layoutSlide(s, i, deck, tables) {
  const L = look(deck.look);
  const out = [];
  const box = (x, y, w, h, fill, o = {}) => out.push({ t: 'box', x, y, w, h, fill, ...o });
  const text = (x, y, w, h, str, o = {}) => { if (str) out.push({ t: 'text', x, y, w, h, text: String(str), size: o.fixed || fit(str, w, h, o.size || 18, o.min, o.lead, o.wide ?? (o.bold ? 0.56 : 0.5)), color: o.color || L.ink, font: o.head ? L.head : L.body, bold: !!o.bold, align: o.align || 'left', valign: o.valign || 'top', lead: o.lead || 1.2 }); };
  const points = (s.points || []).map((p) => (typeof p === 'string' ? { text: p } : p)).filter((p) => p && (p.head || p.text));
  const table = s.table ? tables.get(s.table) : null;

  if (s.layout === 'cover' || s.layout === 'closing') {
    box(0, 0, W, H, L.dark);
    // A row of overlapping discs along the edge: the painted border you see on truck panels.
    for (let k = 0; k < 9; k++) out.push({ t: 'disc', x: W - 0.62, y: -0.17 + k * 0.87, w: 0.87, h: 0.87, fill: L.series[(k % 2) + 1] });
    text(M, 1.6, 9.6, 2.5, s.title, { size: 56, min: 28, head: true, bold: true, color: L.onDark, valign: 'bottom', lead: 1.08 });
    box(M, 4.38, 1.5, 0.07, L.pop);
    text(M, 4.7, 9, 1.1, s.text, { size: 22, min: 14, color: L.onDark });
    if (points.length) text(M, 5.85, 10.5, 1.1, points.map((p) => [p.head, p.text].filter(Boolean).join(': ')).join('\n'), { size: 17, color: L.onDark });
    return out;
  }
  if (s.layout === 'statement') {
    box(0, 0, W, H, L.wash);
    box(0, 0, 0.28, H, L.main);
    text(1.3, 1.3, 10.6, 3.6, s.title, { size: 48, min: 26, head: true, bold: true, valign: 'middle', lead: 1.12 });
    text(1.3, 5.1, 9.6, 1.4, s.text, { size: 21, min: 14, color: L.soft });
    return out;
  }
  box(0, 0, W, H, L.page);
  text(M, 0.5, W - 2 * M, 1.05, s.title, { size: 32, min: 20, head: true, bold: true, valign: 'middle', lead: 1.1 });
  const top = 1.85, bottom = 6.85, h = bottom - top, w = W - 2 * M;
  text(W - M - 1, 7.0, 1, 0.3, i + 1, { fixed: 11, color: L.soft, align: 'right' });
  text(M, 7.0, 8, 0.3, cut(deck.title, 80), { fixed: 11, color: L.soft });

  if (s.layout === 'stats' && (s.stats || []).length) {
    const st = s.stats.slice(0, 4), each = w / st.length;
    const size = Math.min(...st.map((k) => oneLine(k.value, each - 0.55, 60, 18)));
    st.forEach((k, n) => {
      const x = M + each * n;
      if (n) box(x, top + 0.2, 0.02, 2.3, L.line);
      text(x + (n ? 0.35 : 0), top + 0.1, each - 0.5, 1.25, k.value, { fixed: size, head: true, bold: true, color: L.main, valign: 'bottom' });
      text(x + (n ? 0.35 : 0), top + 1.5, each - 0.6, 1.0, k.label, { size: 18, min: 12, color: L.soft });
    });
    const body = s.text || points.map((p) => [p.head, p.text].filter(Boolean).join(': ')).join('\n');
    if (body) { box(M, top + 3.05, w, 1.75, L.wash); text(M + 0.35, top + 3.2, w - 0.7, 1.45, body, { size: 20, min: 12, valign: 'middle' }); }
    return out;
  }
  if (s.layout === 'chart' && table) {
    const note = s.text || points.map((p) => [p.head, p.text].filter(Boolean).join(': ')).join('\n');
    const cw = note ? 8.1 : w;
    out.push({ t: 'chart', x: M, y: top, w: cw, h, type: s.chart || 'bar', data: chartData(table, s.columns) });
    if (note) { box(M + cw + 0.4, top + 0.1, 0.06, h - 0.2, L.pop); text(M + cw + 0.7, top, w - cw - 0.7, h, note, { size: 21, min: 12, valign: 'middle', lead: 1.3 }); }
    return out;
  }
  if (s.layout === 'table' && table) {
    const th = s.text ? h - 0.9 : h;
    out.push({ t: 'table', x: M, y: top, w, h: th, columns: table.columns.slice(0, 7), rows: table.rows.slice(0, 11).map((r) => r.slice(0, 7).map(full)) });
    text(M, bottom - 0.75, w, 0.75, s.text, { size: 17, min: 11, color: L.soft, valign: 'middle' });
    return out;
  }
  if (s.layout === 'compare' && points.length >= 2) {
    const n = Math.min(points.length, 3), g = 0.35, each = (w - g * (n - 1)) / n;
    const size = Math.min(...points.slice(0, n).map((p) => fit(p.text || '', each - 0.7, h - 1.6, 24, 11, 1.3, 0.5)));
    const ch = Math.min(h, 1.75 + Math.max(...points.slice(0, n).map((p) => tall(p.text || '', each - 0.7, size, 1.3, 0.5))));
    points.slice(0, n).forEach((p, k) => {
      const x = M + k * (each + g);
      box(x, top, each, ch, L.wash); box(x, top, each, 0.1, '' + L.series[k]);
      text(x + 0.35, top + 0.35, each - 0.7, 0.85, p.head, { size: 23, min: 14, head: true, bold: true, valign: 'middle' });
      text(x + 0.35, top + 1.35, each - 0.7, h - 1.6, p.text, { fixed: size, lead: 1.3 });
    });
    return out;
  }
  if (s.layout === 'timeline' && points.length >= 2) {
    const mid = top + 0.7, n = Math.min(points.length, 5), each = w / n;
    const size = Math.min(...points.slice(0, n).map((p) => fit(p.text || '', each - 0.35, 2.7, 23, 11, 1.25, 0.5)));
    box(M, mid + 1.32, w, 0.05, L.line);
    points.slice(0, n).forEach((p, k) => {
      const x = M + k * each;
      text(x, mid + 0.15, each - 0.3, 0.9, p.head, { size: 25, min: 13, head: true, bold: true, valign: 'bottom', color: L.main });
      out.push({ t: 'disc', x, y: mid + 1.21, w: 0.27, h: 0.27, fill: L.pop });
      text(x, mid + 1.75, each - 0.35, 2.8, p.text, { fixed: size, lead: 1.25 });
    });
    return out;
  }
  // points, and anything that didn't have what its layout needs
  let y = top;
  if (s.text) { text(M, y, w, 0.85, s.text, { size: 19, min: 12, color: L.soft, valign: 'middle' }); y += 1.0; }
  const list = (points.length ? points : (s.stats || []).map((k) => ({ head: k.value, text: k.label }))).slice(0, 6);
  if (list.length) {
    const each = Math.min(1.45, (bottom - y) / list.length), heads = list.some((p) => p.head);
    const tx = heads ? 3.9 : 0.45, tw = w - tx;
    const size = Math.min(...list.map((p) => fit(p.text || '', tw, each - 0.22, 23, 11, 1.2, 0.5)));
    const hs = Math.min(...list.map((p) => fit(p.head || '', 3.4, each - 0.22, 25, 12, 1.15, 0.56)));
    list.forEach((p, k) => {
      const yy = y + k * each;
      if (heads) { if (k) box(M, yy, w, 0.015, L.line); text(M, yy, 3.5, each, p.head, { fixed: hs, bold: true, head: true, color: L.main, valign: 'middle' }); } else out.push({ t: 'disc', x: M, y: yy + each / 2 - 0.08, w: 0.16, h: 0.16, fill: L.pop });
      text(M + tx, yy, tw, each, p.text, { fixed: size, valign: 'middle' });
    });
  }
  return out;
}

/** Slides as plain boxes, plus chart pictures, for the preview in the app. */
function previewSlide(s, i, deck, tables) {
  return layoutSlide(s, i, deck, tables).map((o) => (o.t === 'chart' ? { ...o, data: undefined, svg: chartSvg(o.data, o.type, look(deck.look), o.w * 90, o.h * 90) } : o));
}

async function writeDeck(deck, tables, file, only) {
  const Pptx = require('pptxgenjs');
  const L = look(deck.look);
  const p = new Pptx();
  p.defineLayout({ name: 'WIDE', width: W, height: H });
  p.layout = 'WIDE';
  p.title = deck.title; p.author = 'DraftCrew'; p.company = '';
  p.theme = { headFontFace: L.head, bodyFontFace: L.body };
  deck.slides.forEach((s, i) => {
    if (only && !only.includes(i)) return;
    const sl = p.addSlide();
    for (const o of layoutSlide(s, i, deck, tables)) {
      const at = { x: o.x, y: o.y, w: o.w, h: o.h };
      if (o.t === 'box') sl.addShape('rect', { ...at, fill: { color: o.fill }, line: { type: 'none' } });
      else if (o.t === 'disc') sl.addShape('ellipse', { ...at, fill: { color: o.fill }, line: { type: 'none' } });
      else if (o.t === 'text') sl.addText(o.text, { ...at, fontFace: o.font, fontSize: o.size, bold: o.bold, color: o.color, align: o.align, valign: o.valign, margin: 0, lineSpacingMultiple: o.lead / 1.2, fit: 'none' });
      else if (o.t === 'table') {
        const size = o.rows.length > 8 ? 13 : 16;
        const num = o.columns.map((_, c) => o.rows.every((r) => !r[c] || /^-?[\d,.]+$/.test(r[c])));
        const rh = Math.min(0.55, o.h / (o.rows.length + 1));
        sl.addTable([
          o.columns.map((c, k) => ({ text: String(c), options: { bold: true, color: L.onDark, fill: { color: L.dark }, align: k && num[k] ? 'right' : 'left' } })),
          ...o.rows.map((r, n) => r.map((c, k) => ({ text: c, options: { color: L.ink, fill: { color: n % 2 ? L.wash : L.page }, align: k && num[k] ? 'right' : 'left' } }))),
        ], { x: o.x, y: o.y, w: o.w, rowH: rh, fontFace: L.body, fontSize: size, valign: 'middle', border: { type: 'none' } });
      } else if (o.t === 'chart') {
        const d = o.data, flat = o.type !== 'line' && o.type !== 'pie' && d.series.length === 1 && (d.labels.some((l) => l.length > 10) || d.labels.length > 14);
        const cd = d.series.map((x) => ({ name: x.name, labels: d.labels, values: x.values }));
        const max = Math.max(...d.series.flatMap((x) => x.values.map(Math.abs)));
        const fmt = max >= 1e6 ? '#,##0.0,,"M"' : max >= 1e4 ? '#,##0,"K"' : '#,##0.##';
        const base = { ...at, chartColors: o.type === 'pie' ? L.series : L.series.slice(0, d.series.length), catAxisLabelFontFace: L.body, valAxisLabelFontFace: L.body, catAxisLabelFontSize: 13, valAxisLabelFontSize: 12, catAxisLabelColor: L.ink, valAxisLabelColor: L.soft, valAxisLabelFormatCode: fmt, dataLabelFormatCode: fmt, valGridLine: { color: L.line, size: 0.75 }, catGridLine: { style: 'none' }, valAxisLineShow: false, showLegend: d.series.length > 1, legendPos: 't', legendFontSize: 13, legendFontFace: L.body, legendColor: L.ink, dataLabelFontSize: 13, dataLabelFontFace: L.body, dataLabelColor: L.ink };
        if (o.type === 'pie') sl.addChart('doughnut', cd.slice(0, 1), { ...base, holeSize: 58, showLegend: true, legendPos: 'r', legendFontSize: 15, showPercent: true, showValue: false, dataLabelColor: 'FFFFFF', dataLabelFormatCode: '0%', dataBorder: { pt: 2, color: 'FFFFFF' } });
        else if (o.type === 'line') sl.addChart('line', cd, { ...base, lineSize: 3, lineDataSymbolSize: 8 });
        else sl.addChart('bar', cd, { ...base, barDir: flat ? 'bar' : 'col', barGapWidthPct: 45, catAxisOrientation: flat ? 'maxMin' : 'minMax', showValue: d.series.length === 1, valAxisHidden: flat, ...(flat ? { valGridLine: { style: 'none' } } : {}) });
      }
    }
    if (s.notes) sl.addNotes(String(s.notes));
  });
  require('fs').writeFileSync(file, Buffer.from(await p.write({ outputType: 'nodebuffer' })));
}

const slideText = (s) => [s.title, s.text, ...(s.points || []).flatMap((p) => (typeof p === 'string' ? [p] : [p && p.head, p && p.text])), ...(s.stats || []).flatMap((k) => [k.value, k.label]), s.notes].filter(Boolean).join('\n');

module.exports = { LAYOUTS, previewSlide, layoutSlide, writeDeck, slideText, W, H, compact };
