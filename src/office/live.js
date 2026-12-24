'use strict';
// Runs live.ps1 and feeds it. If Office is missing or says no, the job carries on and the file still gets made.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { plain, letter } = require('../engine/sheet');
const { look } = require('../engine/looks');

const ascii = (s) => s.replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const NEEDS = { deck: 'powerpoint', report: 'word', sheet: 'excel' };

class Live {
  /** command is only changed in tests. */
  constructor({ script, onNote, command = 'powershell.exe', args } = {}) {
    this.script = script; this.onNote = onNote || (() => {});
    this.command = command; this.args = args || ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script];
    this.jobs = new Map(); this.n = 0; this.off = {}; this.has = {};
  }

  start() {
    if (this.child) return;
    this.child = spawn(this.command, this.args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const gone = () => { this.child = null; for (const j of this.jobs.values()) j({ ok: false, error: 'Office helper stopped' }); this.jobs.clear(); };
    this.child.on('error', gone); this.child.on('exit', gone);
    this.child.stdin.on('error', () => {});
    readline.createInterface({ input: this.child.stdout }).on('line', (l) => {
      let r; try { r = JSON.parse(l); } catch { return; }
      this.jobs.get(r.id)?.(r); this.jobs.delete(r.id);
    });
  }

  send(cmd, ms = 60e3) {
    this.start();
    const id = ++this.n;
    return new Promise((ok) => {
      const t = setTimeout(() => { this.jobs.delete(id); ok({ ok: false, error: 'Office took too long' }); }, ms);
      this.jobs.set(id, (r) => { clearTimeout(t); ok(r); });
      this.child?.stdin.write(ascii(JSON.stringify({ ...cmd, id })) + '\n');
    });
  }

  async check() { this.has = await this.send({ do: 'check' }, 20e3); return this.has; }

  /** Run a command for one app. After one failure that app sits out the rest of the job. */
  async tell(app, cmd) {
    if (!this.has[app] || this.off[app]) return;
    const r = await this.send(cmd);
    if (!r.ok) { this.off[app] = true; this.onNote(`${app[0].toUpperCase() + app.slice(1)} stopped answering, so watch it here instead. Your file is still being made.`, r.error); }
  }

  async source(file, sheet, cols) {
    if (!/\.(xlsx|csv)$/i.test(file)) return;
    const last = sheet.firstRow + sheet.rows.length;
    await this.tell('excel', { do: 'source', path: file, sheet: /\.csv$/i.test(file) ? '' : sheet.name, ranges: cols.slice(0, 8).map((c) => `${letter(c)}${sheet.firstRow}:${letter(c)}${last}`) });
  }

  async begin(kind) {
    this.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'draftcrew-'));
    await this.tell(NEEDS[kind], { do: 'begin', kind });
  }

  async add(crew, which) {
    const app = NEEDS[crew.doc.kind];
    if (!this.has[app] || this.off[app]) return;
    if (crew.doc.kind === 'sheet') {
      const p = plain(crew.items[which[0]], crew.tables);
      const c = look(crew.doc.look).dark, fill = parseInt(c.slice(4) + c.slice(2, 4) + c.slice(0, 2), 16);
      await this.tell(app, { do: 'sheet', index: which[0], name: p.name, fill, rows: [p.columns, ...p.rows.slice(0, 200)] });
      return;
    }
    const f = path.join(this.tmp, `${++this.n}.${crew.doc.kind === 'deck' ? 'pptx' : 'docx'}`);
    await crew.write(f, which);
    await this.tell(app, { do: crew.doc.kind === 'deck' ? 'slides' : 'section', path: f });
  }

  async end(kind, file) { await this.tell(NEEDS[kind], { do: 'end', kind, path: file }); this.reset(); }
  async undo() { if (this.child) await this.send({ do: 'undo' }, 15e3); this.reset(); }
  reset() { this.off = {}; if (this.tmp) { try { fs.rmSync(this.tmp, { recursive: true, force: true }); } catch { /* Office may still hold it */ } this.tmp = null; } }
  stop() { this.child?.stdin.end(); }
}

module.exports = { Live };
