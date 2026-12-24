'use strict';
// A tiny calculator. The AI never does arithmetic itself: it asks for a sum and this code works it out.

function tokenize(src) {
  const out = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|\[([^\]]+)\]|([A-Za-z_][\w ]*?)(?=\s*(?:[-+*/()]|$))|([-+*/()]))/y;
  let i = 0;
  while (i < src.length) {
    if (!src.slice(i).trim()) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`I can't read this sum: ${src}`);
    if (m[1] !== undefined) out.push({ n: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ name: m[2].trim() });
    else if (m[3] !== undefined) out.push({ name: m[3].trim() });
    else out.push({ op: m[4] });
    i = re.lastIndex;
  }
  return out;
}

/** Works out + - * / and brackets. `lookup(name)` gives the value of a column name. */
function calculate(src, lookup) {
  const t = tokenize(String(src).replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/×/g, '*').replace(/÷/g, '/'));
  let p = 0;
  const peek = (o) => t[p] && t[p].op === o;
  function factor() {
    if (peek('-')) { p++; return -factor(); }
    if (peek('+')) { p++; return factor(); }
    if (peek('(')) {
      p++;
      const v = sum();
      if (!peek(')')) throw new Error(`A bracket is missing in: ${src}`);
      p++;
      return v;
    }
    const x = t[p++];
    if (!x || x.op) throw new Error(`Something is missing in: ${src}`);
    if (x.n !== undefined) return x.n;
    if (!lookup) throw new Error(`"${x.name}" isn't a number. Use plain numbers here.`);
    return lookup(x.name);
  }
  function product() {
    let v = factor();
    while (peek('*') || peek('/')) {
      const op = t[p++].op;
      const r = factor();
      if (op === '/' && r === 0) return NaN;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function sum() {
    let v = product();
    while (peek('+') || peek('-')) v = t[p++].op === '+' ? v + product() : v - product();
    return v;
  }
  const v = sum();
  if (p < t.length) throw new Error(`I can't read this sum: ${src}`);
  return v;
}

function toNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  const s = v.trim();
  if (!/^\(?-?\s*(?:[$£€₹]|rs\.?|pkr|usd|gbp|eur|aed)?\s*-?[\d,]*\.?\d+\s*%?\)?$/i.test(s)) return NaN;
  const n = Number(s.replace(/rs\.?/i, '').replace(/[^\d.]/g, ''));
  return /^\(.*\)$/.test(s) || /-/.test(s) ? -n : n;
}

const tidy = (n) => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : null);

module.exports = { calculate, toNumber, tidy };
