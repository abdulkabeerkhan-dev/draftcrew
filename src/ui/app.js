'use strict';
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const call = async (name, ...a) => { const r = await window.draftcrew[name](...a); if (r && r.error) throw new Error(r.error); return r.ok; };
const LOOKS = { peacock: ['#0b3b3c', '#0e6b6b', '#f2a71b', '#edf3f1', 'Georgia, serif'], vermilion: ['#c8321e', '#c8321e', '#1f2a44', '#f7f0ee', 'Arial, sans-serif'], cobalt: ['#1b3fa8', '#1b3fa8', '#f25c7a', '#eff2fa', '"Segoe UI", sans-serif'] };
const COLORS = ['--gold', '--sky', '--pink', '--lime', '--red', '--sky', '--pink'];

let st = null, agents = new Map(), items = [], at = 0, kind = '', lookName = 'peacock', title = '', waitTimer = null, following = true, rehearsing = false;

// ---- Setup screen ----
async function refresh() {
  st = await call('state');
  const p = st.providers.find((x) => x.id === st.provider);
  $('status').textContent = p.hasKey ? `${p.label} ready` : `Add your ${p.label} key in Settings`;
}

function showFiles(r) {
  const list = $('fileList'); list.textContent = '';
  $('folderName').textContent = r ? r.folder : '';
  $('pick').textContent = r ? 'Change folder' : 'Pick a folder';
  if (!r) {
    const b = make('button', { type: 'button', className: 'link', textContent: 'try our sample files' });
    b.onclick = () => run(async () => { showFiles(await call('samples')); });
    $('folderNote').replaceChildren('Pick the folder with your files, or ', b, '.');
    return;
  }
  for (const f of r.files) {
    const ext = f.name.split('.').pop().toLowerCase();
    list.append(make('li', {}, make('label', {}, make('input', { type: 'checkbox', checked: !f.tooBig, disabled: f.tooBig, value: f.name }), make('span', { textContent: f.name + (f.tooBig ? ' (over 25 MB)' : '') }), make('b', { className: ext, textContent: ext.toUpperCase() }))));
  }
  $('folderNote').textContent = r.files.length ? 'We send what these files say to the AI you picked in Settings. Your files never change: every result is a new file, in a folder called "Made by DraftCrew".' : "There's nothing here we can read yet. We read Word, Excel, PowerPoint, PDF, CSV and text files.";
}

async function run(fn, where = 'askError') { $(where).textContent = ''; try { await fn(); } catch (e) { $(where).textContent = e.message; } }

document.querySelectorAll('[data-job]').forEach((b) => { b.onclick = () => { $('job').value = b.dataset.job; $('job').focus(); }; });
$('pick').onclick = () => run(async () => { const r = await call('pickFolder'); if (r) showFiles(r); });
const begin = (rehearse) => run(async () => {
  const chosen = [...document.querySelectorAll('#fileList input:checked')].map((i) => i.value);
  if (!rehearse && !st.providers.find((x) => x.id === st.provider).hasKey) { openSettings(); return; }
  if (rehearse) { const s = await call('samples'); showFiles(s); chosen.splice(0, chosen.length, ...s.samples); if (!$('job').value.trim()) $('job').value = document.querySelectorAll('[data-job]')[1].dataset.job; }
  await call('start', { job: $('job').value, chosen, rehearse });
  rehearsing = rehearse;
  agents = new Map(); items = []; at = 0; following = true; title = '';
  for (const id of ['agents', 'strip', 'canvas', 'traced', 'sheetTabs']) $(id).textContent = '';
  $('ask').hidden = true; $('work').hidden = false; $('stop').hidden = false;
  $('planCard').hidden = $('view').hidden = $('result').hidden = true;
  $('status').textContent = rehearse ? 'Practice run: no AI, prepared answers' : 'Working';
});
$('jobForm').onsubmit = (e) => { e.preventDefault(); begin(false); };
$('rehearse').onclick = () => begin(true);
$('home').onclick = () => { if (!$('stop').hidden && !$('work').hidden) return; $('work').hidden = true; $('ask').hidden = false; refresh(); call('files').then(showFiles); };
$('stop').onclick = () => { $('stop').disabled = true; call('stop'); };
$('tall').onclick = () => { const on = $('tall').getAttribute('aria-pressed') !== 'true'; $('tall').setAttribute('aria-pressed', on); $('tall').textContent = on ? 'Wide shape' : 'Phone shape'; call('shape', on); };

// ---- Settings ----
function fillProvider(id) {
  const p = st.providers.find((x) => x.id === id);
  $('models').replaceChildren(...p.models.map(([v, l]) => make('option', { value: v, label: l })));
  $('model').value = id === st.provider ? st.model : p.models[0]?.[0] || '';
  $('baseRow').hidden = id !== 'custom'; $('base').value = st.base;
  $('key').value = ''; $('key').placeholder = p.hasKey ? 'Saved. Paste a new one to change it.' : 'Paste it here';
  $('keyState').textContent = p.hasKey ? 'Your key is locked on this computer.' : 'Your key stays on this computer, locked.';
  $('keyPage').hidden = !p.keyPage;
}
function openSettings() {
  $('provider').replaceChildren(...st.providers.map((p) => make('option', { value: p.id, textContent: p.label })));
  $('provider').value = st.provider; fillProvider(st.provider);
  $('live').checked = st.live; $('liveRow').hidden = !st.windows;
  const have = [['excel', 'Excel'], ['word', 'Word'], ['powerpoint', 'PowerPoint']].filter(([k]) => st.office[k]).map((x) => x[1]);
  $('officeState').textContent = have.length ? `Found ${have.join(', ')}.` : "We can't find desktop Office here. Install it, then restart DraftCrew. Until then you watch it here.";
  $('setError').textContent = ''; $('settings').showModal();
}
$('openSettings').onclick = async () => { await refresh(); openSettings(); };
$('provider').onchange = () => fillProvider($('provider').value);
$('keyPage').onclick = () => call('keyPage', $('provider').value);
$('saveSettings').onclick = () => run(async () => { await call('save', { provider: $('provider').value, model: $('model').value, base: $('base').value, key: $('key').value, live: $('live').checked }); $('key').value = ''; await refresh(); $('settings').close(); }, 'setError');

// ---- The crew ----
function agent(who) {
  if (!agents.has(who)) {
    const el = make('article', { className: 'agent' }, make('h3', {}, make('span', { textContent: who, title: who }), make('span', { className: 'state' })), make('ol'));
    el.style.setProperty('--c', `var(${COLORS[agents.size % COLORS.length]})`);
    $('agents').append(el); agents.set(who, el);
  }
  return agents.get(who);
}
function setAgent({ who, state, note }) {
  const el = agent(who);
  el.className = `agent ${state}`;
  el.querySelector('.state').textContent = { working: 'Working', waiting: 'Waiting', done: 'Done' }[state];
  if (note) addStep({ who, text: note });
  if (state === 'working') el.scrollIntoView({ block: 'nearest' });
}
function addStep({ who, text, bad, table }) {
  const ol = agent(who).querySelector('ol');
  const li = make('li', { textContent: text, className: bad ? 'bad' : 'fresh' });
  if (table) li.append(make('table', {}, make('tr', {}, ...table.columns.slice(0, 3).map((c) => make('th', { textContent: c }))), ...table.rows.slice(0, 4).map((r) => make('tr', {}, ...r.slice(0, 3).map((c) => make('td', { textContent: c ?? '' }))))));
  ol.append(li);
  while (ol.children.length > 5) ol.firstChild.remove();
  ol.querySelectorAll('li:not(:last-child) table').forEach((t) => t.remove());
  li.scrollIntoView({ block: 'nearest' });
}
function countdown(ms, why) {
  clearInterval(waitTimer); const end = Date.now() + ms;
  const tick = () => { const s = Math.ceil((end - Date.now()) / 1000); if (s <= 0) { clearInterval(waitTimer); $('wait').hidden = true; return; } $('wait').hidden = false; $('wait').textContent = `Waiting ${s}s for ${why}`; };
  tick(); waitTimer = setInterval(tick, 250);
}

// ---- The plan ----
function showPlan(p) {
  title = p.title; lookName = p.look; kind = p.kind;
  const yes = make('button', { className: 'main', textContent: 'Start work' }), no = make('button', { className: 'line', textContent: 'Change the job' });
  $('planCard').replaceChildren(make('h2', { textContent: p.title }), make('p', { textContent: `A new ${p.app} file, saved in a folder called "Made by DraftCrew".` }),
    make('div', { className: 'cols' },
      make('div', {}, make('h3', { textContent: 'It must have' }), make('ul', {}, ...p.must_have.map((m) => make('li', { textContent: m })))),
      make('div', {}, make('h3', { textContent: { deck: 'Slides', report: 'Sections', sheet: 'Sheets' }[p.kind] }), make('ol', {}, ...p.outline.map((o) => make('li', { textContent: o }))))),
    make('div', { className: 'go' }, yes, no));
  $('planCard').hidden = false; $('planCard').classList.add('fresh'); yes.focus();
  yes.onclick = () => { $('planCard').hidden = true; $('view').hidden = false; $('viewTitle').textContent = title; $('canvas').replaceChildren(make('p', { textContent: 'The crew is reading your files. The first piece will show up here.' })); call('approve', true); };
  no.onclick = () => call('approve', false);
}

// ---- Previews ----
const IN = 13.333;
function slideEl(view) {
  const el = make('div', { className: 'slide' });
  const pt = (n) => `${(n / 960) * 100}cqw`;
  for (const o of view.boxes) {
    const b = make('div');
    Object.assign(b.style, { left: `${(o.x / IN) * 100}%`, top: `${(o.y / 7.5) * 100}%`, width: `${(o.w / IN) * 100}%`, height: `${(o.h / 7.5) * 100}%` });
    if (o.t === 'box' || o.t === 'disc') { b.style.background = '#' + o.fill; if (o.t === 'disc') b.style.borderRadius = '50%'; }
    if (o.t === 'text') { b.className = 't'; b.append(make('span', { textContent: o.text })); Object.assign(b.style, { fontSize: pt(o.size), color: '#' + o.color, fontFamily: `"${o.font}", sans-serif`, fontWeight: o.bold ? 700 : 400, lineHeight: o.lead, textAlign: o.align, alignItems: { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[o.valign] }); }
    if (o.t === 'chart') b.append(make('img', { alt: 'Chart', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg) }));
    if (o.t === 'table') {
      const [dark, , , wash] = LOOKS[lookName] || LOOKS.peacock;
      const t = make('table', {}, make('tr', {}, ...o.columns.map((c) => make('th', { textContent: c }))), ...o.rows.map((r) => make('tr', {}, ...r.map((c) => make('td', { textContent: c })))));
      Object.assign(t.style, { fontSize: pt(o.rows.length > 8 ? 13 : 16), color: '#14292a' });
      t.querySelectorAll('th').forEach((h, i) => Object.assign(h.style, { background: dark, color: '#fff', textAlign: i ? 'right' : 'left' }));
      t.querySelectorAll('tr').forEach((r, i) => { [...r.cells].forEach((c, k) => { if (c.tagName === 'TD') Object.assign(c.style, { textAlign: k ? 'right' : 'left', background: i % 2 ? '#fff' : wash }); }); });
      b.append(t);
    }
    el.append(b);
  }
  return el;
}
function sectionEl(v) {
  const s = make('section', {}, make('h2', { textContent: v.heading }));
  if (v.stats?.length) s.append(make('div', { className: 'stats' }, ...v.stats.map((k) => make('div', {}, make('b', { textContent: k.value }), k.label))));
  for (const p of v.paragraphs || []) s.append(make('p', { textContent: p }));
  if (v.svg) s.append(make('img', { alt: v.caption || 'Chart', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(v.svg) }));
  if (v.svg && v.caption) s.append(make('p', { className: 'cap', textContent: v.caption }));
  if (v.table) s.append(make('table', {}, make('tr', {}, ...v.table.columns.map((c) => make('th', { textContent: c }))), ...v.table.rows.map((r) => make('tr', {}, ...r.map((c) => make('td', { textContent: c }))))));
  if (v.bullets?.length) s.append(make('ul', {}, ...v.bullets.map((b) => make('li', { textContent: b }))));
  if (v.callout) s.append(make('p', { className: 'call', textContent: v.callout }));
  return s;
}
function gridEl(v) {
  const L = (i) => (i >= 26 ? L(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
  const row = (n, cells, cls) => make('tr', { className: cls || '' }, make('td', { textContent: n }), ...cells.map((c) => make('td', { textContent: c })));
  return make('div', { className: 'grid' }, make('table', {}, make('tr', {}, make('th'), ...v.columns.map((_, i) => make('th', { textContent: L(i) }))), row(1, v.columns, 'head'), ...v.rows.map((r, i) => row(i + 2, r, v.total && i === v.rows.length - 1 ? 'total' : ''))));
}
function theme(el) { const [d, m, p, w, h] = LOOKS[lookName] || LOOKS.peacock; for (const [k, v] of Object.entries({ '--dark': d, '--mainc': m, '--popc': p, '--wash': w, '--head': h })) el.style.setProperty(k, v); return el; }

function draw(fresh) {
  $('work').classList.toggle('deck', kind === 'deck');
  $('strip').hidden = kind !== 'deck'; $('sheetTabs').hidden = kind !== 'sheet';
  if (!items.length) return;
  if (kind === 'report') {
    let paper = $('canvas').querySelector('.paper');
    if (!paper || !fresh) { paper = theme(make('div', { className: 'paper', tabIndex: 0 }, make('h1', { textContent: title }), ...items.map((i) => sectionEl(i.view)))); $('canvas').replaceChildren(paper); } else { const s = sectionEl(items[items.length - 1].view); s.className = 'fresh'; paper.append(s); s.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    return;
  }
  const v = items[at].view, el = kind === 'deck' ? slideEl(v) : theme(gridEl(v));
  if (fresh) el.classList.add('fresh');
  $('canvas').replaceChildren(el);
  const pick = (i) => { at = i; following = i === items.length - 1; draw(); };
  if (kind === 'deck') {
    $('strip').replaceChildren(...items.map((x, i) => { const b = make('button', { ariaLabel: `Slide ${i + 1}: ${x.title}` }, slideEl(x.view)); b.setAttribute('aria-current', i === at); b.onclick = () => pick(i); return b; }));
    $('strip').children[at].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else $('sheetTabs').replaceChildren(...items.map((x, i) => { const b = make('button', { textContent: x.title }); b.setAttribute('aria-current', i === at); b.onclick = () => pick(i); return b; }));
}
document.addEventListener('keydown', (e) => { if (kind !== 'deck' || !items.length || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const n = at + (e.key === 'ArrowRight') - (e.key === 'ArrowLeft'); if (n !== at && items[n]) { at = n; following = false; draw(); } });

function ended() { clearInterval(waitTimer); $('wait').hidden = true; $('stop').hidden = true; $('stop').disabled = false; refresh(); }

function showDone(d) {
  ended();
  const r = $('result'); r.className = '';
  const open = make('button', { className: 'main', textContent: `Open in ${d.app}` }), where = make('button', { className: 'line', textContent: 'Show in folder' }), next = make('button', { className: 'line', textContent: 'New job' });
  open.onclick = () => call('open'); where.onclick = () => call('reveal'); next.onclick = () => $('home').click();
  const input = make('input', { placeholder: 'Want a change? Like: make slide 3 shorter', ariaLabel: 'Ask for a change' });
  const form = make('form', {}, input, make('button', { className: 'line', textContent: 'Change it' }));
  form.onsubmit = async (e) => { e.preventDefault(); if (!input.value.trim()) return; try { await call('change', input.value); r.hidden = true; $('stop').hidden = false; } catch (err) { input.value = ''; input.placeholder = err.message; } };
  const loose = d.traced.loose.length ? `Check these yourself, because I couldn't find them in your files: ${d.traced.loose.map((n) => `${n.number} (${n.where})`).join(', ')}.` : '';
  const unread = d.unread.length ? `I couldn't read ${d.unread.join(', ')}.` : '';
  r.replaceChildren(...[make('h2', { textContent: `${d.name} is ready` }), make('p', { textContent: d.summary }),
    d.must_have.length ? make('div', { className: 'must' }, ...d.must_have.map((m) => make('span', { className: m.done === false ? 'no' : '', textContent: `${m.done ? '✓' : m.done === false ? '✗ Missing:' : '?  Check:'} ${m.text}` }))) : null,
    loose || unread ? make('p', { className: 'small', textContent: [loose, unread].filter(Boolean).join(' ') }) : null,
    make('div', { className: 'go' }, open, where, next), rehearsing ? make('p', { className: 'small', textContent: 'This was a practice run with prepared answers and sample files. No AI took part.' }) : form].filter(Boolean));
  r.hidden = false; r.classList.add('fresh');
  if (kind === 'deck') { at = 0; following = false; draw(); }
}
function showFailed(message) {
  ended();
  const again = make('button', { className: 'main', textContent: 'Back to the job' }); again.onclick = () => $('home').click();
  $('planCard').hidden = true;
  $('result').className = 'bad'; $('result').replaceChildren(make('h2', { textContent: "That didn't finish" }), make('p', { textContent: message }), make('div', { className: 'go' }, again)); $('result').hidden = false;
}

window.draftcrew.on((e) => {
  if (e.type !== 'wait' && e.type !== 'used' && !$('wait').hidden && (e.type === 'step' || e.type === 'item')) { clearInterval(waitTimer); $('wait').hidden = true; }
  if (e.type === 'agent') setAgent(e);
  else if (e.type === 'step') addStep(e);
  else if (e.type === 'plan') showPlan(e);
  else if (e.type === 'item') { kind = e.kind; lookName = e.look; items.push({ view: e.view, title: e.title }); if (following) at = items.length - 1; draw(true); } else if (e.type === 'items') { kind = e.kind; items = e.views; at = Math.min(at, items.length - 1); draw(); } else if (e.type === 'traced') $('traced').textContent = e.total ? `${e.found} of ${e.total} numbers traced to your files` : '';
  else if (e.type === 'used' && e.in) $('status').textContent = `${e.calls} requests, ${(e.in + e.out).toLocaleString('en-US')} tokens`;
  else if (e.type === 'wait') countdown(e.ms, e.why);
  else if (e.type === 'office-note') addStep({ who: 'Builder', text: e.message, bad: true });
  else if (e.type === 'office') refresh();
  else if (e.type === 'done') showDone(e);
  else if (e.type === 'failed') showFailed(e.message);
  else if (e.type === 'stopped') { ended(); $('home').click(); }
});

refresh().then(() => call('files')).then(showFiles);
