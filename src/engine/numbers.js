'use strict';
// Traces every number in the finished file back to the source files or to a sum the app worked out.
const { toNumber } = require('./calc');
const SCALE = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, lakh: 1e5, lac: 1e5, crore: 1e7, cr: 1e7 };
const RE = /(?<![\p{L}\d.])(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s?(thousand|million|billion|lakh|lac|crore|bn|mn|cr|k|m|b)(?![\p{L}\d]))?(\s?%)?/giu;

function numbersIn(text) {
  const out = [];
  for (const m of String(text).matchAll(RE)) {
    const digits = m[1].replace(/,/g, '');
    const scale = m[2] ? SCALE[m[2].toLowerCase()] : 1;
    out.push({ text: m[0].trim(), value: Number(digits) * scale, step: scale * 10 ** -(digits.split('.')[1] || '').length, unit: Boolean(m[2] || m[3]) });
  }
  return out;
}

class Sources {
  constructor() { this.values = new Set(); this.sorted = null; }
  add(v) {
    const n = Math.abs(Number(v));
    if (Number.isFinite(n)) { this.values.add(n); this.sorted = null; }
  }
  addText(t) { for (const n of numbersIn(t)) this.add(n.value); }
  addTable(t) { for (const r of t.rows) for (const c of r) { if (typeof c === 'number') this.add(c); else if (typeof c === 'string') { const n = toNumber(c); if (Number.isFinite(n)) this.add(n); else this.addText(c); } } }
  has(n) {
    this.sorted ||= Float64Array.from(this.values).sort();
    // The written number may be rounded: 4.2M matches 4,183,220.
    const slack = n.step / 2 + Math.abs(n.value) * 1e-9;
    let lo = 0, hi = this.sorted.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.sorted[mid] < n.value - slack) lo = mid + 1; else hi = mid; }
    return lo < this.sorted.length && this.sorted[lo] <= n.value + slack;
  }
}

/** parts: [{ where, text }]. Small counts like "3 steps" and years aren't worth tracing. */
function trace(parts, sources) {
  let found = 0;
  const loose = [];
  for (const p of parts) {
    for (const n of numbersIn(p.text)) {
      if (!n.unit && Number.isInteger(n.value) && (n.value <= 12 || (n.value >= 1950 && n.value <= 2060))) continue;
      if (sources.has(n)) found++;
      else loose.push({ where: p.where, index: p.index, number: n.text });
    }
  }
  return { found, total: found + loose.length, loose };
}

module.exports = { Sources, trace, numbersIn };
