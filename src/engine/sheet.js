'use strict';
const { look, full } = require('./looks');
const { tidy } = require('./calc');

const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
// Text that starts like a formula stays text. Excel must never run something that came from a file.
const safe = (v) => (typeof v === 'number' ? tidy(v) : v === null || v === undefined ? null : String(v));

/** Turns a sheet the AI asked for into plain rows, with a total row when it wants one. */
function plain(s, tables) {
  const t = s.table ? tables.get(s.table) : null;
  const columns = (t ? t.columns : s.columns || []).map(String);
  const rows = (t ? t.rows : s.rows || []).map((r) => columns.map((_, i) => safe(r[i])));
  const sums = s.total ? columns.map((c, i) => i > 0 && !/%|average|margin|rate/i.test(c) && rows.some((r) => typeof r[i] === 'number') && rows.every((r) => r[i] === null || typeof r[i] === 'number')) : [];
  return { name: String(s.name || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Sheet', columns, rows, sums, note: s.note };
}

function previewSheet(s, tables) {
  const p = plain(s, tables);
  const rows = p.rows.slice(0, 60).map((r) => r.map(full));
  if (p.sums.some(Boolean)) rows.push(p.columns.map((_, i) => (i === 0 ? 'Total' : p.sums[i] ? full(p.rows.reduce((a, r) => a + (r[i] || 0), 0)) : '')));
  return { name: p.name, columns: p.columns, rows, total: p.sums.some(Boolean) };
}

async function writeBook(book, tables, file) {
  const write = require('write-excel-file/node').default;
  const L = look(book.look);
  const names = new Set();
  const sheets = book.sheets.map((s) => {
    const p = plain(s, tables);
    let name = p.name, k = 2;
    while (names.has(name.toLowerCase())) name = `${p.name.slice(0, 28)} ${k++}`;
    names.add(name.toLowerCase());
    const fmt = (i) => (p.rows.some((r) => typeof r[i] === 'number' && !Number.isInteger(r[i])) ? '#,##0.00' : '#,##0');
    const num = p.columns.map((c, i) => p.rows.some((r) => typeof r[i] === 'number') && !/^year$/i.test(c));
    const data = [
      p.columns.map((c, i) => ({ value: c, type: String, fontWeight: 'bold', textColor: '#' + L.onDark, backgroundColor: '#' + L.dark, align: num[i] ? 'right' : 'left', height: 24, alignVertical: 'center' })),
      ...p.rows.map((r, n) => r.map((v, i) => (v === null ? { value: '', type: String, ...(n % 2 ? { backgroundColor: '#' + L.wash } : {}) } : { value: v, type: typeof v === 'number' ? Number : String, ...(typeof v === 'number' && num[i] ? { format: fmt(i) } : {}), ...(n % 2 ? { backgroundColor: '#' + L.wash } : {}) }))),
    ];
    if (p.sums.some(Boolean)) {
      data.push(p.columns.map((_, i) => {
        const o = { fontWeight: 'bold', topBorderStyle: 'medium', topBorderColor: '#' + L.main };
        if (!p.sums[i]) return { value: i ? '' : 'Total', type: String, ...o };
        return { value: tidy(p.rows.reduce((a, r) => a + (r[i] || 0), 0)), formula: `SUM(${letter(i)}2:${letter(i)}${p.rows.length + 1})`, format: fmt(i), ...o };
      }));
    }
    return { sheet: name, data, stickyRowsCount: 1, columns: p.columns.map((c, i) => ({ width: Math.min(44, Math.max(10, String(c).length + 4, ...p.rows.slice(0, 200).map((r) => full(r[i]).length + 3))) })) };
  });
  await write(sheets, { fontFamily: L.body, fontSize: 11 }).toFile(file);
}

const sheetText = (s, tables) => (s.table ? '' : plain(s, tables).rows.map((r) => r.filter((c) => c !== null).join(' ')).join('\n'));

module.exports = { writeBook, previewSheet, sheetText, plain, letter };
