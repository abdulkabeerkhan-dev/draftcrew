'use strict';
const { compact } = require('./looks');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

/** Picks the numbers out of a table so a chart can use them. */
function chartData(table, columns) {
  let cols = table.columns.map((c, i) => i).slice(1).filter((i) => table.rows.some((r) => typeof r[i] === 'number'));
  if (columns && columns.length) {
    const want = columns.map((c) => String(c).toLowerCase());
    const hit = cols.filter((i) => want.includes(String(table.columns[i]).toLowerCase()));
    if (hit.length) cols = hit;
  } else if (cols.length > 1) cols = cols.filter((i) => table.columns[i] !== 'Share %');
  // Don't draw rupees and percentages on one scale.
  const big = (i) => table.rows.reduce((a, r) => Math.max(a, Math.abs(r[i]) || 0), 0);
  if (cols.length > 1) cols = cols.filter((i) => big(i) * 25 >= big(cols[0]) && big(i) <= big(cols[0]) * 25);
  if (!cols.length) throw new Error('That table has no numbers to draw.');
  const rows = table.rows.filter((r) => !/^(grand )?total$/i.test(String(r[0]))).slice(0, 24);
  return { labels: rows.map((r) => String(r[0])), series: cols.slice(0, 4).map((i) => ({ name: String(table.columns[i]), values: rows.map((r) => (typeof r[i] === 'number' ? r[i] : 0)) })) };
}

function scale(series) {
  const all = series.flatMap((s) => s.values);
  const lo = Math.min(0, ...all), hi = Math.max(0, ...all) || 1;
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw);
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}

/** Draws a chart as SVG. type: bar, line or pie. */
function chartSvg(data, type, L, W = 900, H = 460, font = L.body) {
  const c = (i) => '#' + L.series[i % L.series.length];
  const t = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${font}, sans-serif" font-size="${o.size || 17}" fill="#${o.fill || L.soft}" text-anchor="${o.at || 'start'}"${o.bold ? ' font-weight="700"' : ''}>${esc(s)}</text>`;
  const { labels, series } = data;
  let out = '';
  if (type === 'pie' && series[0].values.every((v) => v >= 0)) {
    let pairs = labels.map((l, i) => [l, series[0].values[i]]).sort((a, b) => b[1] - a[1]);
    if (pairs.length > 6) pairs = [...pairs.slice(0, 5), ['Other', pairs.slice(5).reduce((a, p) => a + p[1], 0)]];
    const sum = pairs.reduce((a, p) => a + p[1], 0) || 1;
    const R = H * 0.42, r = R * 0.58, cx = R + 20, cy = H / 2;
    let a = -Math.PI / 2;
    pairs.forEach(([l, v], i) => {
      const b = a + Math.min(v / sum, 0.99999) * Math.PI * 2, big = b - a > Math.PI ? 1 : 0;
      const pt = (k, q) => `${(cx + Math.cos(q) * k).toFixed(2)} ${(cy + Math.sin(q) * k).toFixed(2)}`;
      out += `<path d="M${pt(R, a)}A${R} ${R} 0 ${big} 1 ${pt(R, b)}L${pt(r, b)}A${r} ${r} 0 ${big} 0 ${pt(r, a)}Z" fill="${c(i)}" stroke="#fff" stroke-width="3"/>`;
      const y = cy - (pairs.length - 1) * 23 + i * 46;
      out += `<rect x="${cx + R + 50}" y="${y - 13}" width="18" height="18" rx="3" fill="${c(i)}"/>` + t(cx + R + 80, y + 3, `${cut(l, 24)}  ${Math.round((v / sum) * 1000) / 10}%`, { size: 20, fill: L.ink });
      a = b;
    });
  } else {
    const top = series.length > 1 ? 52 : 26;
    if (series.length > 1) { let x = 8; series.forEach((s, i) => { out += `<rect x="${x}" y="10" width="16" height="16" rx="3" fill="${c(i)}"/>` + t(x + 24, 24, cut(s.name, 24), { fill: L.ink }); x += 52 + cut(s.name, 24).length * 9.5; }); }
    const S = scale(series);
    const sideways = type !== 'line' && series.length === 1 && (labels.some((l) => l.length > 10) || labels.length > 14) && S.lo >= 0;
    if (sideways) {
      const left = Math.min(260, 26 + Math.max(...labels.map((l) => Math.min(l.length, 26))) * 9.2);
      const h = (H - 16) / labels.length, w = W - left - 100;
      labels.forEach((l, i) => {
        const v = series[0].values[i], y = 8 + h * i, bw = Math.max(2, (v / S.hi) * w);
        out += t(left - 12, y + h / 2 + 6, cut(l, 26), { at: 'end', fill: L.ink, size: Math.min(18, h * 0.62) }) + `<rect x="${left}" y="${(y + h * 0.16).toFixed(1)}" width="${bw.toFixed(1)}" height="${(h * 0.68).toFixed(1)}" rx="3" fill="${c(0)}"/>` + t(left + bw + 10, y + h / 2 + 6, compact(v), { fill: L.ink, bold: true, size: Math.min(18, h * 0.62) });
      });
    } else {
      const left = 74, bottom = H - 42, w = W - left - 14, h = bottom - top;
      const Y = (v) => bottom - ((v - S.lo) / (S.hi - S.lo)) * h;
      for (let v = S.lo; v <= S.hi + S.step / 2; v += S.step) out += `<line x1="${left}" x2="${W - 14}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#${L.line}" stroke-width="${Math.abs(v) < S.step / 9 ? 2 : 1}"/>` + t(left - 12, Y(v) + 6, compact(v), { at: 'end' });
      const step = w / labels.length, every = Math.ceil((Math.max(...labels.map((l) => Math.min(l.length, 14))) * 9.6 + 8) / step);
      labels.forEach((l, i) => { if (i % every === 0) out += t(left + step * (i + 0.5), H - 14, cut(l, 14), { at: 'middle' }); });
      series.forEach((s, k) => {
        if (type === 'line') {
          const pts = s.values.map((v, i) => `${(left + step * (i + 0.5)).toFixed(1)},${Y(v).toFixed(1)}`);
          out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${c(k)}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` + pts.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="5" fill="${c(k)}"/>`).join('');
        } else {
          const bw = Math.min(90, (step * 0.72) / series.length), x0 = (step - bw * series.length) / 2;
          s.values.forEach((v, i) => {
            const x = left + step * i + x0 + bw * k, y = Math.min(Y(v), Y(0));
            out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${Math.max(1, Math.abs(Y(v) - Y(0))).toFixed(1)}" rx="2" fill="${c(k)}"/>`;
            if (series.length === 1 && bw > 34) out += t(x + bw / 2, y - 8, compact(v), { at: 'middle', fill: L.ink, bold: true, size: 16 });
          });
        }
      });
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${out}</svg>`;
}

module.exports = { chartData, chartSvg };
