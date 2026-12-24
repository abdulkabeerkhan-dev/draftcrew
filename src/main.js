'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { PROVIDERS, connect, FriendlyError } = require('./engine/providers');
const { Crew } = require('./engine/crew');
const { practice } = require('./engine/practice');
const { listFiles } = require('./engine/files');
const { Live } = require('./office/live');

let win, live, office = {}, crew = null, running = null, answer = null;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const SAMPLES = path.join(__dirname, '..', 'samples');

function load() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; }
}
let settings = {};
function store() {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
}

/** Keys are locked with Windows' own encryption, and never sent to the window. */
function keyFor(id) {
  const locked = settings.keys?.[id];
  if (locked) { try { return safeStorage.decryptString(Buffer.from(locked, 'base64')); } catch { /* saved by another Windows user */ } }
  return process.env[PROVIDERS[id].env] || '';
}

function state() {
  const id = PROVIDERS[settings.provider] ? settings.provider : 'groq';
  const providers = Object.entries(PROVIDERS).map(([k, p]) => ({ id: k, label: p.label, models: p.models, hasKey: !!keyFor(k), keyPage: !!p.keyUrl }));
  const folder = settings.folder && fs.existsSync(settings.folder) ? settings.folder : null;
  return { providers, provider: id, model: settings.models?.[id] || PROVIDERS[id].models[0]?.[0] || '', base: settings.base || '', folder, office, live: settings.live !== false, windows: process.platform === 'win32', busy: !!running };
}

const send = (x) => { if (win && !win.isDestroyed()) win.webContents.send('crew', x); };
const friendly = (e) => (e instanceof FriendlyError ? e.message : /EBUSY|EPERM|EACCES/.test(e.code) ? "I can't save there. Close the file if it's open, or pick another folder." : `Something went wrong. ${String(e.message).slice(0, 240)}`);

async function job(work) {
  if (running) throw new Error('Already working');
  running = new AbortController();
  try { await work(running.signal); } catch (e) {
    await live?.undo();
    if (running.signal.aborted || e.message === 'stopped') send({ type: 'stopped' });
    else { console.error(e); send({ type: 'failed', message: friendly(e) }); }
  } finally { running = null; answer = null; }
}

const handlers = {
  state,
  save(x) {
    if (PROVIDERS[x.provider]) settings.provider = x.provider;
    const id = settings.provider || 'groq';
    if (typeof x.model === 'string' && x.model.trim()) settings.models = { ...settings.models, [id]: x.model.trim() };
    if (typeof x.base === 'string') {
      const base = x.base.trim();
      if (base && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base)) throw new Error('The address must start with https://');
      settings.base = base;
    }
    if (typeof x.live === 'boolean') settings.live = x.live;
    if (typeof x.key === 'string' && x.key.trim()) {
      if (!safeStorage.isEncryptionAvailable()) throw new Error("This computer can't lock the key safely, so I didn't save it.");
      settings.keys = { ...settings.keys, [id]: safeStorage.encryptString(x.key.trim()).toString('base64') };
    }
    if (x.forget && settings.keys) delete settings.keys[id];
    store();
    return state();
  },
  async pickFolder() {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Pick the folder with your files', buttonLabel: 'Use this folder' });
    if (r.canceled) return null;
    settings.folder = r.filePaths[0]; store();
    return handlers.files();
  },
  files() { return settings.folder && fs.existsSync(settings.folder) ? { folder: settings.folder, files: listFiles(settings.folder) } : null; },
  samples() {
    const to = path.join(app.getPath('documents'), 'DraftCrew samples');
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(SAMPLES)) { const t = path.join(to, f); if (!fs.existsSync(t)) fs.writeFileSync(t, fs.readFileSync(path.join(SAMPLES, f))); }
    settings.folder = to; store();
    return { ...handlers.files(), samples: fs.readdirSync(SAMPLES) };
  },
  start({ job: words, chosen, rehearse }) {
    if (!settings.folder) throw new Error('Pick a folder first.');
    if (typeof words !== 'string' || !words.trim()) throw new Error('Tell me what to make.');
    const st = state();
    if (!rehearse && !keyFor(st.provider)) throw new Error(`Add your ${PROVIDERS[st.provider].label} key in Settings first.`);
    if (!rehearse && st.provider === 'custom' && !(st.base && st.model)) throw new Error('Add the address and model name in Settings first.');
    const onWait = (ms, why) => send({ type: 'wait', ms, why });
    const ai = rehearse ? practice() : connect({ id: st.provider, key: keyFor(st.provider), model: st.model, base: st.base, onWait });
    job(async (signal) => {
      const useLive = live && settings.live !== false && Object.values(office).some((v) => v === true);
      crew = new Crew({ ai, folder: settings.folder, chosen: (chosen || []).map(String), job: words.slice(0, 6000), emit: send, live: useLive ? live : null, signal,
        approve: () => new Promise((ok) => { answer = ok; signal.addEventListener('abort', () => ok(false), { once: true }); }) });
      await crew.run();
    });
    return true;
  },
  approve(ok) { answer?.(!!ok); return true; },
  stop() { running?.abort(); return true; },
  change(words) {
    if (!crew?.items.length) throw new Error('Make something first.');
    job((signal) => crew.change(String(words).slice(0, 2000), signal));
    return true;
  },
  open() { return crew?.file && fs.existsSync(crew.file) ? shell.openPath(crew.file) : ''; },
  reveal() { if (crew?.file && fs.existsSync(crew.file)) shell.showItemInFolder(crew.file); return true; },
  keyPage(id) { if (PROVIDERS[id]?.keyUrl) shell.openExternal(PROVIDERS[id].keyUrl); return true; },
  shape(tall) {
    win.unmaximize();
    win.setMinimumSize(420, 560);
    if (tall) win.setContentSize(540, 960); else win.setContentSize(1280, 800);
    win.center();
    return true;
  },
};

app.whenReady().then(async () => {
  settings = load();
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1280, height: 840, minWidth: 420, minHeight: 560, backgroundColor: '#0a3536', title: 'DraftCrew', icon: path.join(__dirname, 'ui', 'icon.png'), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false));
  for (const [name, fn] of Object.entries(handlers)) ipcMain.handle(name, async (e, ...a) => {
    if (e.senderFrame !== win.webContents.mainFrame) throw new Error('No');
    try { return { ok: await fn(...a) }; } catch (err) { return { error: err.message }; }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (process.platform === 'win32') {
    const script = path.join(__dirname, 'office', 'live.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
    live = new Live({ script, onNote: (message, detail) => { console.error('Office:', detail); send({ type: 'office-note', message }); } });
    office = await live.check();
    send({ type: 'office', office });
  }
});
app.on('window-all-closed', () => { running?.abort(); live?.stop(); app.quit(); });
