'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (...a) => ipcRenderer.invoke(name, ...a);
contextBridge.exposeInMainWorld('draftcrew', {
  state: call('state'), save: call('save'), pickFolder: call('pickFolder'), files: call('files'), samples: call('samples'),
  start: call('start'), approve: call('approve'), stop: call('stop'), change: call('change'),
  open: call('open'), reveal: call('reveal'), keyPage: call('keyPage'), shape: call('shape'),
  on: (fn) => ipcRenderer.on('crew', (_e, x) => fn(x)),
});
