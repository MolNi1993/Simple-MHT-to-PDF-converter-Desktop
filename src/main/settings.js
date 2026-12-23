'use strict';
/** Settings and other small JSON files, always written completely or not at all. */
const fs = require('fs');
const path = require('path');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, value) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value));
  fs.renameSync(temp, file);
}

const DEFAULTS = {
  language: null, welcomeDone: false, firstInstall: 0,
  inputs: [], recursive: false, output: '', singles: true, merge: false, mergeName: null,
  markdownRoot: '', markdownDraft: '', logManual: false, logMinutes: 1, window: null
};

class Settings {
  constructor(directory) {
    this.file = path.join(directory, 'settings.json');
    this.values = { ...DEFAULTS, ...readJson(this.file, {}) };
    if (!this.values.firstInstall) this.set('firstInstall', Date.now());
  }
  get(key) { return this.values[key]; }
  set(key, value) { this.values[key] = value; this.save(); }
  save() { try { writeJson(this.file, this.values); } catch (e) { this.onError?.(e); } }
}

module.exports = { Settings, readJson, writeJson };
