'use strict';
// node scripts/try.js "job" outFolder : runs a whole job without the window.
const fs = require('fs');
const { Crew } = require('../src/engine/crew');
const { practice } = require('../src/engine/practice');
(async () => {
  const [job, dir] = process.argv.slice(2);
  fs.cpSync('samples', dir, { recursive: true });
  const c = new Crew({ ai: practice({ pace: 0 }), folder: dir, chosen: fs.readdirSync('samples'), job, pace: 0, approve: async () => true,
    emit: (e) => { if (['step', 'done', 'traced'].includes(e.type)) console.log(e.type, e.who || '', e.text || JSON.stringify({ ...e, type: undefined }).slice(0, 700)); } });
  await c.run();
})().catch((e) => { console.error(e); process.exit(1); });
