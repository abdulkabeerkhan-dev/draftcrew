'use strict';
const fs = require('fs');
const path = require('path');
const { unzipSync, strFromU8 } = require('fflate');

const KINDS = {
  '.xlsx': 'sheet', '.csv': 'sheet', '.tsv': 'sheet',
  '.docx': 'text', '.pdf': 'text', '.pptx': 'text', '.txt': 'text', '.md': 'text', '.json': 'text', '.html': 'text',
};
const OUT = 'Made by DraftCrew'; // results go here, so they never get mixed up with your own files
const MAX_BYTES = 25 * 1024 * 1024;

/** Files at the top of the chosen folder, and one level down, that we know how to read. */
function listFiles(folder) {
  const root = fs.realpathSync(folder);
  const found = [];
  const walk = (dir, depth) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name.startsWith('~$') || e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 1 && e.name !== 'node_modules' && e.name !== OUT) walk(full, depth + 1); continue; }
      const kind = KINDS[path.extname(e.name).toLowerCase()];
      if (!kind || !e.isFile()) continue;
      const size = fs.statSync(full).size;
      found.push({ name: path.relative(root, full).split(path.sep).join('/'), kind, size, tooBig: size > MAX_BYTES });
    }
  };
  walk(root, 0);
  return found.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60);
}

/** Turns a file name into a real path, and refuses anything outside the chosen folder. */
function inside(folder, name) {
  const root = fs.realpathSync(folder);
  const full = fs.realpathSync(path.resolve(root, name));
  const rel = path.relative(root, full);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error(`"${name}" is outside the folder you picked.`);
  }
  return full;
}

/** A name for a new file that never replaces an existing one. */
function freshPath(folder, wanted, ext) {
  const root = path.join(fs.realpathSync(folder), OUT);
  fs.mkdirSync(root, { recursive: true });
  let base = path.basename(String(wanted || 'Result')).replace(/\.[A-Za-z0-9]{2,5}$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80);
  if (!base || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = 'Result';
  for (let i = 1; ; i++) {
    const p = path.join(root, i === 1 ? base + ext : `${base} (${i})${ext}`);
    if (!fs.existsSync(p)) return p;
  }
}

const unescapeXml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e) => {
  const named = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()];
  if (named) return named;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});

function xmlText(xml, para, run) {
  return xml.split(new RegExp(`</${para}>`)).map((p) => {
    const re = new RegExp(`<${run}(?:\\s[^>]*)?>([^<]*)</${run}>|<w:tab/>|<w:br/>`, 'g');
    let s = '', m;
    while ((m = re.exec(p))) s += m[1] === undefined ? ' ' : unescapeXml(m[1]);
    const h = /<w:pStyle w:val="(?:Heading|Title)(\d?)/.exec(p);
    return h && s.trim() ? '#'.repeat(Number(h[1]) || 1) + ' ' + s : s;
  }).filter((s) => s.trim()).join('\n');
}

function unzipXml(buf, want) {
  let total = 0;
  return unzipSync(buf, {
    filter: (f) => {
      if (!want.test(f.name)) return false;
      total += f.originalSize;
      if (total > 80 * 1024 * 1024) throw new Error('This file unpacks to something huge, so I left it alone.');
      return true;
    },
  });
}

async function readText(full) {
  const ext = path.extname(full).toLowerCase();
  const buf = fs.readFileSync(full);
  if (buf.length > MAX_BYTES) throw new Error('This file is over 25 MB.');
  if (ext === '.docx') {
    const z = unzipXml(buf, /^word\/document\.xml$/);
    if (!z['word/document.xml']) throw new Error("This doesn't look like a real Word file.");
    return xmlText(strFromU8(z['word/document.xml']), 'w:p', 'w:t');
  }
  if (ext === '.pptx') {
    const z = unzipXml(buf, /^ppt\/slides\/slide\d+\.xml$/);
    return Object.keys(z).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0])
      .map((k, i) => `# Slide ${i + 1}\n` + xmlText(strFromU8(z[k]), 'a:p', 'a:t')).join('\n');
  }
  if (ext === '.pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(buf)), { mergePages: true });
    if (!String(text).trim()) throw new Error('This PDF has no text in it. It may be a scan.');
    return String(text);
  }
  let s = buf.toString('utf8').replace(/^\uFEFF/, '');
  if (ext === '.html') s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ');
  return s;
}

function parseCsv(text, sep) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Every sheet in a file as { name, columns, rows, firstRow }. firstRow is the Excel row of the headings. */
async function readSheets(full) {
  const ext = path.extname(full).toLowerCase();
  let raw;
  if (fs.statSync(full).size > MAX_BYTES) throw new Error('This file is over 25 MB.');
  if (ext === '.xlsx') {
    unzipXml(fs.readFileSync(full), /\.xml$/); // size check before the real parse
    const read = require('read-excel-file/node').default;
    raw = (await read(full)).map((s) => ({ name: s.sheet, data: s.data }));
  } else {
    const text = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
    const first = text.split('\n')[0];
    const sep = ext === '.tsv' ? '\t' : [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    raw = [{ name: 'Sheet1', data: parseCsv(text, sep) }];
  }
  const { toNumber } = require('./calc');
  const sheets = [];
  for (const { name, data } of raw) {
    const filled = (r) => r.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length;
    const widest = Math.max(0, ...data.slice(0, 30).map(filled));
    const h = data.findIndex((r) => filled(r) >= Math.max(1, Math.min(2, widest), widest * 0.6));
    if (h < 0) continue;
    const seen = {};
    const columns = data[h].map((c, i) => {
      let n = c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? '').trim() || `Column ${i + 1}`;
      seen[n] = (seen[n] || 0) + 1;
      if (seen[n] > 1) n += ` ${seen[n]}`;
      return n;
    });
    const rows = data.slice(h + 1).filter(filled).map((r) => columns.map((_, i) => {
      const v = r[i];
      if (v === null || v === undefined || v === '') return null;
      if (typeof v !== 'string') return v;
      const n = toNumber(v);
      if (Number.isFinite(n)) return n;
      return v.trim();
    }));
    if (rows.length) sheets.push({ name, columns, rows, firstRow: h + 1 });
  }
  if (!sheets.length) throw new Error('This sheet looks empty.');
  return sheets;
}

module.exports = { listFiles, inside, freshPath, readText, readSheets, KINDS };
