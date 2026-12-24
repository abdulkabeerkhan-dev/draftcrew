'use strict';
const { calculate, toNumber, tidy } = require('./calc');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const isDateText = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}|^\d{1,2}[/ -](?:\d{1,2}|[A-Za-z]{3,9})[/ -]\d{2,4}$/.test(v);
function toDate(v) {
  if (v instanceof Date) return v;
  if (!isDateText(v)) return null;
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(v);
  // 05/04/2026 could be April or May. We read day first, unless that can't be a date.
  const d = m ? new Date(Date.UTC(+m[3] < 100 ? 2000 + +m[3] : +m[3], (+m[2] > 12 ? +m[1] : +m[2]) - 1, +m[2] > 12 ? +m[2] : +m[1]))
    : new Date(/^\d{4}-\d{2}-\d{2}/.test(v) ? v : v + ' UTC');
  return Number.isNaN(d.getTime()) ? null : d;
}

const show = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'number' ? tidy(v) : v);

function columnKind(sheet, i) {
  const vals = sheet.rows.map((r) => r[i]).filter((v) => v !== null);
  if (!vals.length) return 'empty';
  if (vals.filter((v) => typeof v === 'number').length > vals.length * 0.8) return 'number';
  if (vals.filter((v) => toDate(v)).length > vals.length * 0.8) return 'date';
  return 'words';
}

/** What a sheet holds, small enough to send to the AI. */
function describe(file, sheet) {
  const lines = [`${file} / sheet "${sheet.name}": ${sheet.rows.length} rows`];
  sheet.columns.slice(0, 24).forEach((c, i) => {
    const kind = columnKind(sheet, i);
    const vals = sheet.rows.map((r) => r[i]).filter((v) => v !== null);
    let info = '';
    if (kind === 'number') info = `from ${tidy(vals.reduce((a, b) => Math.min(a, +b || 0), Infinity))} to ${tidy(vals.reduce((a, b) => Math.max(a, +b || 0), -Infinity))}`;
    else if (kind === 'date') {
      const t = vals.map(toDate).filter(Boolean).map(Number);
      info = `${show(new Date(t.reduce((a, b) => Math.min(a, b))))} to ${show(new Date(t.reduce((a, b) => Math.max(a, b))))}`;
    } else {
      const u = [...new Set(vals.map(String))];
      info = `${u.length} different: ${u.slice(0, 8).map((s) => s.slice(0, 28)).join(', ')}${u.length > 8 ? '...' : ''}`;
    }
    lines.push(`- ${c} (${kind}) ${info}`);
  });
  if (sheet.columns.length > 24) lines.push(`- and ${sheet.columns.length - 24} more columns: ${sheet.columns.slice(24, 60).join(', ')}`);
  return lines.join('\n');
}

function findColumn(sheet, name) {
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let i = sheet.columns.indexOf(name);
  if (i < 0) i = sheet.columns.findIndex((c) => norm(c) === norm(name));
  if (i < 0) throw new Error(`There's no column "${name}". The columns are: ${sheet.columns.join(', ')}`);
  return i;
}

function bucket(v, unit) {
  const d = toDate(v);
  if (!d) return { key: String(v ?? '(blank)'), sort: String(v ?? '') };
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (unit === 'year') return { key: String(y), sort: y };
  if (unit === 'quarter') return { key: `Q${Math.floor(m / 3) + 1} ${y}`, sort: y * 4 + Math.floor(m / 3) };
  if (unit === 'day') return { key: show(d), sort: +d };
  return { key: `${MONTHS[m]} ${y}`, sort: y * 12 + m };
}

function passes(row, sheet, filters) {
  return (filters || []).every((f) => {
    const cell = row[findColumn(sheet, f.column)];
    const d = toDate(cell);
    const want = String(f.value ?? '');
    if (f.is === 'contains') return String(cell ?? '').toLowerCase().includes(want.toLowerCase());
    let a, b;
    if (d) {
      if (/^\d{4}$/.test(want) && (f.is === 'equals' || f.is === 'not')) return (String(d.getUTCFullYear()) === want) === (f.is === 'equals');
      a = +d; b = +(toDate(want.length === 4 ? `${want}-01-01` : want.length === 7 ? `${want}-01` : want) || NaN);
    } else if (typeof cell === 'number' && Number.isFinite(toNumber(want))) { a = cell; b = toNumber(want); } else { a = String(cell ?? '').toLowerCase(); b = want.toLowerCase(); }
    if (f.is === 'not') return a !== b;
    if (f.is === 'more') return a >= b;
    if (f.is === 'less') return a <= b;
    return a === b;
  });
}

/** Group a sheet and add it up. Returns { columns, rows, used }. */
function summarise(sheet, q) {
  const measures = (q.measures && q.measures.length ? q.measures : [{ do: 'count' }]).slice(0, 5);
  const gi = q.group_by ? findColumn(sheet, q.group_by) : -1;
  const gdate = gi >= 0 && columnKind(sheet, gi) === 'date';
  const used = new Set(gi >= 0 ? [gi] : []);
  const cell = (row, name) => {
    const i = findColumn(sheet, name);
    used.add(i);
    return typeof row[i] === 'number' ? row[i] : row[i] === null ? 0 : NaN;
  };
  const value = (row, col) => {
    let exact = sheet.columns.indexOf(col);
    if (exact < 0) { try { exact = findColumn(sheet, col); } catch { exact = -1; } }
    if (exact >= 0) { used.add(exact); return row[exact]; }
    return calculate(col, (n) => cell(row, n));
  };
  const groups = new Map();
  let kept = 0;
  for (const row of sheet.rows) {
    if (!passes(row, sheet, q.where)) continue;
    kept++;
    const b = gi < 0 ? { key: 'Total', sort: 0 } : gdate ? bucket(row[gi], q.date_unit || 'month') : { key: String(show(row[gi]) ?? '(blank)'), sort: null };
    if (!groups.has(b.key)) groups.set(b.key, { ...b, vals: measures.map(() => []) });
    const g = groups.get(b.key);
    measures.forEach((m, i) => g.vals[i].push(m.column ? value(row, m.column) : 1));
  }
  if (!kept) throw new Error('No rows match that. Check the filter.');
  const skipped = { n: 0 };
  const reduce = (vals, how) => {
    if (how === 'count') return vals.length;
    if (how === 'distinct') return new Set(vals.filter((v) => v !== null).map(String)).size;
    const n = vals.filter((v) => v !== null && v !== undefined).map(Number).filter((v) => { const ok = Number.isFinite(v); if (!ok) skipped.n++; return ok; });
    if (!n.length) return null;
    const sum = n.reduce((a, b) => a + b, 0);
    return tidy({ average: sum / n.length, max: n.reduce((a, b) => Math.max(a, b)), min: n.reduce((a, b) => Math.min(a, b)) }[how] ?? sum);
  };
  let rows = [...groups.values()].map((g) => ({ sort: g.sort, cells: [g.key, ...g.vals.map((v, i) => reduce(v, measures[i].do || 'sum'))] }));
  if (gdate) rows.sort((a, b) => (a.sort > b.sort ? 1 : -1));
  else rows.sort((a, b) => (b.cells[1] ?? -Infinity) - (a.cells[1] ?? -Infinity));
  const total = rows.length;
  rows = rows.slice(0, Math.min(Math.max(1, q.top || 24), 40)).map((r) => r.cells);
  const columns = [q.group_by ? (gdate ? (q.date_unit || 'month').replace(/^./, (c) => c.toUpperCase()) : sheet.columns[gi]) : 'All',
    ...measures.map((m) => m.name || (m.column ? `${m.column}` : 'Rows'))];
  if (q.share && rows.length && gi >= 0) {
    const all = [...groups.values()].reduce((a, g) => a + (reduce(g.vals[0], measures[0].do || 'sum') || 0), 0);
    columns.push('Share %');
    rows.forEach((r) => r.push(all ? Math.round((r[1] / all) * 1000) / 10 : null));
  }
  return { columns, rows, used: [...used], note: [total > rows.length ? `Showing ${rows.length} of ${total} groups.` : '', skipped.n ? `${skipped.n} cells weren't numbers, so I left them out.` : ''].filter(Boolean).join(' ') };
}

function flip(t) {
  return { columns: [t.columns[0], ...t.rows.map((r) => String(r[0]))], rows: t.columns.slice(1).map((c, i) => [c, ...t.rows.map((r) => r[i + 1])]) };
}

function asText(id, t) {
  return `${id} "${t.title}"\n${t.columns.join(' | ')}\n${t.rows.map((r) => r.map((c) => show(c) ?? '').join(' | ')).join('\n')}${t.note ? `\n(${t.note})` : ''}`;
}

module.exports = { describe, summarise, flip, asText, show, columnKind, findColumn };
