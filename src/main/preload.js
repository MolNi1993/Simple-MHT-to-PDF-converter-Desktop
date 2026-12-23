'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const REQUESTS = ['init', 'language', 'welcome-done', 'pick-files', 'pick-folder', 'add-paths', 'inputs-remove', 'inputs-sort', 'inputs-move', 'option',
  'output-choose', 'output-clear', 'markdown-root', 'markdown-load', 'markdown-add', 'start', 'resume', 'cancel', 'reset', 'exit', 'close-decision',
  'outputs', 'output-open', 'output-show', 'logs', 'log-read', 'log-save', 'log-show', 'logs-delete', 'log-view', 'log-manual', 'log-minutes', 'open-licenses', 'open-repository'];
const EVENTS = ['view', 'inputs', 'options', 'toast', 'message', 'ask-close'];

contextBridge.exposeInMainWorld('app', {
  call: (name, ...args) => (REQUESTS.includes(name) ? ipcRenderer.invoke(name, ...args) : Promise.reject(new Error(name))),
  on: (name, callback) => { if (EVENTS.includes(name)) ipcRenderer.on(name, (_event, value) => callback(value)); },
  pathOf: (file) => webUtils.getPathForFile(file)
});
