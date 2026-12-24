'use strict';
const fs = require('fs');
const path = require('path');
const { look, full } = require('./looks');
const { chartData, chartSvg } = require('./charts');

let resvgReady;
async function toPng(svg, width) {
  const { Resvg, initWasm } = require('@resvg/resvg-wasm');
  resvgReady ||= initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  await resvgReady;
  const font = fs.readFileSync(path.join(__dirname, 'chart-font.ttf'));
  return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontBuffers: [font], defaultFontFamily: 'Hanken Grotesk' } }).render().asPng());
}

const sectionChart = (s, tables, L) => {
  const t = s.chart_table && tables.get(s.chart_table);
  return t ? chartSvg(chartData(t, s.columns), s.chart || 'bar', L, 900, 420, 'Hanken Grotesk') : null;
};

/** What the preview in the app needs. */
function previewSection(s, report, tables) {
  const t = s.table ? tables.get(s.table) : null;
  return { heading: s.heading, stats: s.stats, paragraphs: s.paragraphs, bullets: s.bullets, callout: s.callout, caption: s.caption,
    table: t ? { columns: t.columns.slice(0, 7), rows: t.rows.slice(0, 26).map((r) => r.slice(0, 7).map(full)) } : null, svg: sectionChart(s, tables, look(report.look)) };
}

async function writeReport(report, tables, file, only) {
  const D = require('docx');
  const L = look(report.look);
  const none = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const bare = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const run = (t, o = {}) => new D.TextRun({ text: String(t), ...o });
  const AUTO = { line: 300, lineRule: D.LineRuleType.AUTO };
  const para = (t, o = {}) => new D.Paragraph({ children: [run(t, o.run)], ...o, run: undefined, spacing: { ...AUTO, ...o.spacing } });
  const WIDTH = 9026;
  const cell = (children, width, o = {}) => new D.TableCell({ children, width: { size: width, type: D.WidthType.DXA }, margins: { top: 80, bottom: 80, left: 120, right: 120 }, verticalAlign: D.VerticalAlign.CENTER, ...o });
  const grid = (rows, widths, o = {}) => new D.Table({ rows, columnWidths: widths, width: { size: widths.reduce((a, b) => a + b, 0), type: D.WidthType.DXA }, layout: D.TableLayoutType.FIXED, ...o });
  const gap = (n = 120) => new D.Paragraph({ children: [], spacing: { after: 0, before: 0, line: n, lineRule: D.LineRuleType.EXACT } });

  const body = [];
  for (const [i, s] of report.sections.entries()) {
    if (only && !only.includes(i)) continue;
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [run(s.heading)], keepNext: true }));
    if (s.stats && s.stats.length) {
      const st = s.stats.slice(0, 4), w = Math.floor(WIDTH / st.length);
      body.push(grid([new D.TableRow({ cantSplit: true, children: st.map((k) => cell([
        para(k.value, { run: { font: L.head, bold: true, size: String(k.value).length > 9 ? 32 : 42, color: L.main } }), para(k.label, { run: { size: 19, color: L.soft } }),
      ], w, { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: L.wash } })) })], st.map(() => w), { borders: bare }), gap(240));
    }
    for (const p of s.paragraphs || []) body.push(para(p, { spacing: { after: 160 } }));
    const svg = sectionChart(s, tables, L);
    if (svg) {
      body.push(new D.Paragraph({ keepNext: !!s.caption, spacing: { before: 120, after: 60, line: 240, lineRule: D.LineRuleType.AUTO }, children: [new D.ImageRun({ type: 'png', data: await toPng(svg, 1800), transformation: { width: 600, height: 280 }, altText: { title: s.heading, description: s.caption || s.heading, name: 'chart' } })] }));
      if (s.caption) body.push(para(s.caption, { spacing: { after: 220 }, run: { italics: true, size: 19, color: L.soft } }));
    }
    const t = s.table && tables.get(s.table);
    if (t) {
      const cols = t.columns.slice(0, 7), rows = t.rows.slice(0, 26).map((r) => r.slice(0, 7).map(full));
      const first = Math.floor(WIDTH * (cols.length > 4 ? 0.24 : 0.34)), rest = Math.floor((WIDTH - first) / Math.max(1, cols.length - 1));
      const widths = cols.map((_, k) => (cols.length === 1 ? WIDTH : k ? rest : first));
      const num = cols.map((_, c) => c && rows.every((r) => !r[c] || /^-?[\d,.]+$/.test(r[c])));
      const line = (cells, head, n) => new D.TableRow({ tableHeader: head, cantSplit: true, children: cells.map((c, k) => cell([new D.Paragraph({ alignment: num[k] ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT, children: [run(c, { size: 20, bold: head || undefined, color: head ? L.onDark : L.ink })] })], widths[k], { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: head ? L.dark : n % 2 ? L.wash : 'FFFFFF' } })) });
      body.push(gap(100), grid([line(cols, true, 0), ...rows.map((r, n) => line(r, false, n))], widths, { borders: { ...bare, bottom: { style: D.BorderStyle.SINGLE, size: 6, color: L.line } } }), gap(240));
    }
    for (const b of s.bullets || []) body.push(new D.Paragraph({ children: [run(b)], numbering: { reference: 'dots', level: 0 }, spacing: { ...AUTO, after: 80 } }));
    if (s.callout) body.push(gap(160), new D.Paragraph({ children: [run(s.callout, { bold: true, color: L.ink })], shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: L.wash }, border: { left: { style: D.BorderStyle.SINGLE, size: 36, color: L.pop, space: 10 } }, indent: { left: 240, right: 120 }, spacing: { ...AUTO, before: 80, after: 200 } }));
  }
  const styles = {
    default: {
      document: { run: { font: L.body, size: 23, color: L.ink }, paragraph: { spacing: { line: 300, lineRule: D.LineRuleType.AUTO } } },
      heading1: { run: { font: L.head, size: 36, bold: true, color: L.main }, paragraph: { spacing: { before: 420, after: 160 } } },
      title: { run: { font: L.head, size: 76, bold: true, color: L.main }, paragraph: { spacing: { after: 240, line: 240, lineRule: D.LineRuleType.AUTO } } },
    },
  };
  const numbering = { config: [{ reference: 'dots', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 460, hanging: 280 } }, run: { color: L.pop } } }] }] };
  const page = { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1300, left: 1440, right: 1440 } };
  const sections = [];
  if (!only || only.includes(-1)) {
    const strip = grid([new D.TableRow({ height: { value: 200, rule: D.HeightRule.EXACT }, children: L.series.slice(0, 6).map((c) => cell([gap(120)], 1500, { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: c }, margins: { top: 0, bottom: 0, left: 0, right: 0 } })) })], L.series.slice(0, 6).map(() => 1500), { borders: bare });
    sections.push({ properties: { page }, children: [
      new D.Paragraph({ children: [], spacing: { before: 3400 } }), new D.Paragraph({ style: 'Title', children: [run(report.title)] }),
      para(report.subtitle || '', { spacing: { after: 500 }, run: { size: 30, color: L.soft } }), strip,
    ] });
  }
  if (body.length) {
    sections.push({ properties: { type: D.SectionType.NEXT_PAGE, page: { ...page, pageNumbers: { start: 1 } } }, children: body, ...(only ? {} : {
      headers: { default: new D.Header({ children: [para(report.title, { run: { size: 18, color: L.soft } })] }) },
      footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 18, color: L.soft })] })] }) },
    }) });
  }
  fs.writeFileSync(file, await D.Packer.toBuffer(new D.Document({ creator: 'DraftCrew', title: report.title, styles, numbering, sections })));
}

const sectionText = (s) => [s.heading, ...(s.stats || []).flatMap((k) => [k.value, k.label]), ...(s.paragraphs || []), ...(s.bullets || []), s.callout, s.caption].filter(Boolean).join('\n');

module.exports = { writeReport, previewSection, sectionText };
