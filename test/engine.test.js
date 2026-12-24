'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { calculate, toNumber } = require('../src/engine/calc');
const { summarise } = require('../src/engine/tables');
const { Sources, trace } = require('../src/engine/numbers');
const files = require('../src/engine/files');
const { connect, duration } = require('../src/engine/providers');
const { Crew } = require('../src/engine/crew');
const { practice } = require('../src/engine/practice');
const { writeBook } = require('../src/engine/sheet');

const SAMPLES = path.join(__dirname, '..', 'samples');
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'draftcrew-test-')); fs.cpSync(SAMPLES, d, { recursive: true }); return d; };

test('sums', () => {
  assert.equal(calculate('(120-100)/100*100'), 20);
  assert.equal(calculate('2 + 3 * 4'), 14);
  assert.equal(calculate('1,250,000 / 1000'), 1250);
  assert.throws(() => calculate('process.exit(1)'));
  assert.equal(toNumber('Rs. 1,200'), 1200);
  assert.equal(toNumber('(500)'), -500);
  assert.ok(Number.isNaN(toNumber('5 shops')));
});

test('grouping matches a sum done by hand', async () => {
  const [s] = await files.readSheets(path.join(SAMPLES, 'corner-cup-sales.xlsx'));
  const t = summarise(s, { group_by: 'Shop', measures: [{ column: 'Revenue USD', do: 'sum', name: 'Revenue' }], where: [{ column: 'Month', is: 'equals', value: '2026' }] });
  const chicago = s.rows.filter((r) => r[1] === 'Chicago' && r[0].getUTCFullYear() === 2026).reduce((a, r) => a + r[4], 0);
  assert.equal(t.rows.find((r) => r[0] === 'Chicago')[1], chicago);
  assert.throws(() => summarise(s, { group_by: 'Nope', measures: [] }), /no column/i);
});

test('number tracing allows rounding and catches invented numbers', () => {
  const s = new Sources(); s.add(203919020); s.add(29.73);
  const t = trace([{ where: 'slide 1', text: 'PKR 204M, up 29.7%, and 87% of people agree. Opened 2021.' }], s);
  assert.equal(t.found, 2); assert.deepEqual(t.loose.map((n) => n.number), ['87%']);
});

test('files stay inside the folder and nothing gets replaced', () => {
  const d = tmp();
  assert.throws(() => files.inside(d, '../x'));
  const other = tmp(); // a folder junction, because Windows only lets admins make file links
  fs.symlinkSync(other, path.join(d, 'link'), 'junction');
  assert.throws(() => files.inside(d, 'link/expansion-plan.md'), /outside/);
  const a = files.freshPath(d, '../../evil:name.pptx', '.pptx');
  assert.equal(path.dirname(a), path.join(fs.realpathSync(d), 'Made by DraftCrew'));
  fs.writeFileSync(a, 'x');
  assert.notEqual(files.freshPath(d, '../../evil:name.pptx', '.pptx'), a);
});

for (const [job, ext] of [['Make a pitch deck', 'pptx'], ['Make an annual report', 'docx'], ['Make a report from all of these files', 'docx'], ['Make an Excel workbook', 'xlsx']]) {
  test(`whole job: ${job}`, async () => {
    const d = tmp();
    const c = new Crew({ ai: practice({ pace: 0 }), folder: d, chosen: fs.readdirSync(SAMPLES), job, emit() {}, pace: 0, approve: async () => true });
    const r = await c.run();
    assert.ok(r.name.endsWith(ext)); assert.ok(fs.statSync(r.file).size > 3000);
    assert.equal(r.traced.found, r.traced.total); assert.deepEqual(r.unread, []);
  });
}

test('text that looks like a formula stays text in Excel', async () => {
  const f = path.join(tmp(), 'x.xlsx');
  await writeBook({ sheets: [{ name: 'A', columns: ['Name', 'N'], rows: [['=HYPERLINK("http://x","y")', 2], ['b', 3]], total: true }] }, new Map(), f);
  const [s] = await files.readSheets(f);
  assert.equal(s.rows[0][0], '=HYPERLINK("http://x","y")'); assert.equal(s.rows[2][1], 5);
});

// A stand-in for Groq: same web format, and it misbehaves on purpose.
function fakeGroq(script) {
  const seen = [];
  const srv = http.createServer((q, res) => { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => { const body = JSON.parse(b); seen.push({ body, auth: q.headers.authorization }); const r = script(body, seen.length); res.writeHead(r.status || 200, { 'content-type': 'application/json', ...r.headers }); res.end(JSON.stringify(r.json)); }); });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, seen, close: () => srv.close() })));
}
const toolReply = (name, args) => ({ json: { choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, reasoning: 'x', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }] } }], usage: { prompt_tokens: 5, completion_tokens: 5 } } });

test('waits for the per-minute limit, and explains the daily one and a bad key', async () => {
  const waits = [];
  const s = await fakeGroq((_b, n) => (n === 1 ? { status: 429, headers: { 'retry-after': '0.05' }, json: { error: { message: 'tokens per minute' } } } : toolReply('t', { a: 1 })));
  const ai = connect({ id: 'groq', key: 'k', model: 'm', base: s.url, onWait: (ms) => waits.push(ms) });
  const r = await ai.chat({ system: 's', messages: [{ role: 'user', text: 'hi' }], tools: [{ name: 't', description: 'd', schema: { type: 'object' } }] });
  assert.deepEqual(r.calls[0].args, { a: 1 }); assert.equal(waits.length, 1); assert.equal(r.raw.reasoning, undefined); assert.equal(s.seen[0].auth, 'Bearer k'); s.close();
  const day = await fakeGroq(() => ({ status: 429, headers: { 'retry-after': '3000' }, json: { error: { message: 'tokens per day (TPD)' } } }));
  await assert.rejects(connect({ id: 'groq', key: 'k', model: 'm', base: day.url }).chat({ system: '', messages: [] }), /today's Groq limit/); day.close();
  const bad = await fakeGroq(() => ({ status: 401, json: {} }));
  await assert.rejects(connect({ id: 'groq', key: 'k', model: 'm', base: bad.url }).chat({ system: '', messages: [] }), /didn't accept your key/); bad.close();
  assert.equal(duration('1m2.5s'), 62500); assert.equal(duration('830ms'), 830);
});

test('whole job over the Groq format stays under 8,000 tokens a request, and survives bad answers', async () => {
  const brain = practice({ pace: 0 });
  let biggest = 0, spoiled = 0;
  const s = await fakeGroq(() => ({}));
  s.close();
  const srv = http.createServer((q, res) => { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', async () => {
    const body = JSON.parse(b);
    biggest = Math.max(biggest, b.length / 4 + body.max_completion_tokens);
    const tools = (body.tools || []).map((t) => t.function);
    const messages = body.messages.slice(1).map((m) => (m.role === 'user' ? { role: 'user', text: m.content } : { role: 'tool', results: [{ text: m.content || '' }] }));
    // The small-plan route puts earlier tables in the question itself.
    const r = await brain.chat({ messages: messages.concat({ role: 'tool', results: messages.map((m) => ({ text: m.text || '' })) }), tools });
    let out = r.calls[0] ? toolReply(r.calls[0].name, r.calls[0].args) : { json: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: r.text } }], usage: {} } };
    if (tools[0]?.name === 'add_slides' && spoiled++ === 0) out = toolReply('add_slides', '{"slides":[{"layout":"cha');
    else if (tools[0]?.name === 'add_slides' && spoiled === 2) out = toolReply('add_slides', { slides: [{ layout: 'chart', title: 'x', table: 'T99' }] });
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out.json));
  }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const d = tmp();
  const ai = connect({ id: 'groq', key: 'k', model: 'm', base: `http://127.0.0.1:${srv.address().port}` });
  const c = new Crew({ ai, folder: d, chosen: fs.readdirSync(SAMPLES), job: 'Make a pitch deck', emit() {}, pace: 0, approve: async () => true });
  const r = await c.run(); srv.close(); srv.closeAllConnections();
  assert.equal(r.count, 10); assert.ok(spoiled > 2);
  assert.ok(biggest < 8000, `biggest request was ${Math.round(biggest)} tokens`);
  console.log('biggest request', Math.round(biggest), 'requests', r.used.calls);
});
