'use strict';
/**
 * UTF-8 .txt debug logs. Whether a line is written follows shared/logpolicy.js. One session file
 * per app start, one file per conversion job. Logs older than 30 days are removed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const policy = require('../shared/logpolicy');
const { t } = require('../shared/core');

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const pad = (v, n = 2) => String(v).padStart(n, '0');
const time = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
const stamp = () => time().replace(' ', '_').replace(/[:.]/g, '-');

class DebugLog {
  constructor(directory, settings, info) {
    this.directory = directory; this.settings = settings; this.info = info;
    this.lastStart = 0; this.session = null; this.run = null; this.job = false;
    fs.mkdirSync(directory, { recursive: true });
    const limit = Date.now() - RETENTION_MS;
    for (const f of this.files()) if (f.time < limit) fs.rmSync(path.join(directory, f.name), { force: true });
  }
  markStart() { this.lastStart = Date.now(); this.session = null; }
  state() {
    return policy.evaluate({
      now: Date.now(), firstInstall: this.settings.get('firstInstall'), lastStart: this.lastStart,
      minutes: this.settings.get('logMinutes'), manual: this.settings.get('logManual'), job: this.job
    });
  }
  setManual(on) {
    if (!on) this.write('INFO', t('Protokoll manuell ausgeschaltet', 'Log switched off manually'));
    this.settings.set('logManual', !!on);
    if (on) this.write('INFO', t('Protokoll manuell eingeschaltet', 'Log switched on manually'));
  }
  setMinutes(minutes) {
    const m = policy.sanitize(minutes);
    this.settings.set('logMinutes', m);
    this.write('INFO', t('Protokolldauer nach jedem Start: ', 'Log duration after each start: ') + (m === policy.PERMANENT ? t('dauerhaft', 'permanent') : `${m} min`));
  }
  /** Starts the log of a conversion job and returns its file name, or '' when recording is inactive. */
  startRun() {
    this.run = null;
    if (!this.state().active) return '';
    this.job = true;
    this.run = `${t('Auftrag_', 'Job_')}${stamp()}.txt`;
    this.append(this.run, this.header());
    this.write('INFO', t('Neuer Konvertierungsauftrag', 'New conversion job'));
    return this.run;
  }
  finishRun() { this.run = null; this.job = false; }
  write(level, message) {
    if (!this.state().active) return;
    const line = `${time()} [${level}] ${message}\n`;
    if (!this.session) { this.session = `${t('Sitzung_', 'Session_')}${stamp()}.txt`; this.append(this.session, this.header()); }
    this.append(this.session, line);
    if (this.run) this.append(this.run, line);
  }
  error(context, e) { this.write('ERROR', `${context}\n${e?.stack || e}${e?.cause ? `\n${e.cause.stack || e.cause}` : ''}`); }
  header() {
    return `${time()} [INFO] ${t('Debug-Protokoll', 'Debug log')} · ${this.info.name} ${this.info.version} · ${os.type()} ${os.release()} (${process.arch}) · Electron ${process.versions.electron || '-'} · Chromium ${process.versions.chrome || '-'}`
      + ` · ${t('Sprache', 'Language')}: ${this.info.language()} · ${t('Grund', 'Reason')}: ${this.state().reason}\n`
      + `${time()} [INFO] ${t('Hinweis: Das Protokoll kann Dateinamen und lokale Speicherorte enthalten.', 'Note: the log may contain file names and local storage locations.')}\n`;
  }
  append(name, text) { try { fs.appendFileSync(path.join(this.directory, name), text); } catch (e) { console.error('log not writable', e); } }

  files() {
    let names = [];
    try { names = fs.readdirSync(this.directory).filter((n) => n.endsWith('.txt')); } catch { /* no logs yet */ }
    return names.map((name) => { const s = fs.statSync(path.join(this.directory, name)); return { name, size: s.size, time: s.mtimeMs }; }).sort((a, b) => b.time - a.time);
  }
  /** Full path of a log; only plain names of existing logs are accepted. */
  path(name) {
    if (typeof name !== 'string' || path.basename(name) !== name || !name.endsWith('.txt')) throw new Error('log not found');
    const file = path.join(this.directory, name);
    if (!fs.statSync(file).isFile()) throw new Error('log not found');
    return file;
  }
  /** The end of a log, at most 200,000 bytes. */
  tail(name) {
    const fd = fs.openSync(this.path(name), 'r');
    try {
      const { size } = fs.fstatSync(fd), skip = Math.max(0, size - 200000), b = Buffer.alloc(size - skip);
      fs.readSync(fd, b, 0, b.length, skip);
      return { text: b.toString('utf8'), truncated: skip > 0 };
    } finally { fs.closeSync(fd); }
  }
  deleteAll() {
    for (const f of this.files()) fs.rmSync(path.join(this.directory, f.name), { force: true });
    this.session = null;
    if (this.run) this.append(this.run, this.header());
  }
}

module.exports = { DebugLog };
