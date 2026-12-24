'use strict';
// Makes a Windows folder with DraftCrew.exe in it. Works from Windows, Mac or Linux.
const fs = require('fs');
const path = require('path');
(async () => {
  const { packager } = await import('@electron/packager');
  const root = path.join(__dirname, '..');
  const out = await packager({ dir: root, out: path.join(root, 'dist'), name: 'DraftCrew', platform: 'win32', arch: 'x64', overwrite: true, prune: true, icon: path.join(root, 'src', 'ui', 'icon.ico'), asar: { unpack: '**/live.ps1' },
    ignore: [/^\/(dist|test|scripts|docs|\.github|\.git)($|\/)/, /^\/\.gitignore$/], win32metadata: { CompanyName: 'DraftCrew', FileDescription: 'DraftCrew', ProductName: 'DraftCrew' } });
  // The app is in English, so drop the other browser languages.
  const lang = path.join(out[0], 'locales');
  for (const f of fs.readdirSync(lang)) if (f !== 'en-US.pak') fs.rmSync(path.join(lang, f));
  console.log(out[0]);
})();
