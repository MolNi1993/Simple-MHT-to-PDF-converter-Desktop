'use strict';
/** Naming, Markdown lists, log rules, archive repair, folders, job logic and translations. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ok, equal, done } = require('./check');
const core = require('../src/shared/core');
const policy = require('../src/shared/logpolicy');
const i18n = require('../src/main/i18n');
const files = require('../src/main/files');
const { repair, renameLocalParts } = require('../src/main/mhtfix');
const { Settings } = require('../src/main/settings');
const { DebugLog } = require('../src/main/debuglog');
const { Job } = require('../src/main/job');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mht-pdf-test-'));
const dir = (...names) => { const d = path.join(temp, ...names); fs.mkdirSync(d, { recursive: true }); return d; };

function naming() {
  ok(core.isMht('Béricht.MHT') && core.isMht('Artikel.mhtml') && !core.isMht('Artikel.mht.pdf') && !core.isMht(null), 'MHT names');
  equal(core.pdfName('01_Überblick.mhtml', 'linux'), '01_Überblick.pdf');
  equal(core.pdfName('a/b\\c.mht', 'linux'), 'a_b_c.pdf');
  equal(core.pdfName('Was? "A": 1<2|*.mht', 'win32'), 'Was_ _A__ 1_2__.pdf');
  equal(core.pdfName('Was?.mht', 'linux'), 'Was?.pdf');
  equal([core.pdfName('con.mht', 'win32'), core.pdfName('COM1.x.mht', 'win32'), core.pdfName('Contact.mht', 'win32')], ['_con.pdf', '_COM1.x.pdf', 'Contact.pdf']);
  equal(core.pdfName('.mht', 'win32'), 'Document.pdf');
  const taken = new Set(['01.pdf', '01 (2).pdf']);
  equal(core.uniqueName('01.pdf', (n) => taken.has(n)), '01 (3).pdf');
  equal([core.duration(3661000), core.duration(-5)], ['01:01:01', '00:00:00']);
  equal([core.remaining(10000, 0.5), core.remaining(1000, 0.5), core.remaining(10000, 0), core.remaining(10000, 1)], [10000, -1, -1, 0]);
  equal(['10.mht', '2.mht', 'a.mht', 'B.mht'].map((name) => ({ name, path: name })).sort(core.byName).map((f) => f.name), ['2.mht', '10.mht', 'a.mht', 'B.mht'], 'natural order');
}

function markdown() {
  const md = '# Auswahl\n- [x] Eins.mht\n- [ ] Ignorieren.mht\n- [Link](Unterordner/Überblick.mhtml)\n- [Link](<A+B%20C.mht>)\n`Zwei.mht`\n./Eins.mht\n../Fremd.mht\nhttps://example.com/datei.mht\nC:\\Fremd.mht\n';
  equal(core.markdownPaths(md), ['Eins.mht', 'Unterordner/Überblick.mhtml', 'A+B C.mht', 'Zwei.mht']);
  equal(core.markdownPaths('1. Eins.mht\n2) Zwei.mhtml').length, 2);
  equal(core.markdownPaths('- [Artikel](A%28B%29.mht)'), ['A(B).mht']);
  equal(core.markdownPaths('100% sicher.mht\r\nOrdner\\Datei.mht'), ['100% sicher.mht', 'Ordner/Datei.mht']);
}

function logRules() {
  const day = policy.INSTALL_WINDOW_MS, minute = 60000, now = 1e12;
  const at = (o) => policy.evaluate({ now, ...o });
  equal(at({ firstInstall: now - 1000, lastStart: now - 500 }), { active: true, until: now - 1000 + day, reason: 'install' });
  equal(at({ firstInstall: now - day - 1, lastStart: now - 30000 }), { active: true, until: now + 30000, reason: 'start' });
  equal(at({ firstInstall: now - day - 1, lastStart: now - minute }).active, false);
  equal(at({ firstInstall: now - day - 1, lastStart: now - 4 * minute, minutes: 5 }).reason, 'start');
  equal(at({ firstInstall: 1, lastStart: 1, minutes: policy.PERMANENT }), { active: true, until: Infinity, reason: 'setting' });
  equal(at({ manual: true }).reason, 'manual');
  equal(at({ firstInstall: 1, lastStart: 1, job: true }), { active: true, until: 0, reason: 'job' });
  equal([0, 1e9, -1, 'x', 7.9].map(policy.sanitize), [1, 99999, -1, 1, 7]);
}

function archives() {
  const read = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name));
  const plain = read('001_Umlaute.mht');
  ok(repair(plain) === plain, 'ordinary archive is not touched');
  const lf = Buffer.from(plain.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  ok(repair(lf).equals(plain), 'LF line ends become CR LF');
  const word = read('003_Word.mht');
  const fixed = repair(word).toString('latin1');
  ok(!/^Content-Location: file:/m.test(fixed), 'no local addresses left in the headers');
  ok(fixed.includes('Content-Location: https://mht.invalid/C:/Export/Bericht-Dateien/image001.png\r\n'), 'part renamed with intact line end');
  const html = Buffer.from(/Content-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/.exec(fixed)[1], 'base64').toString('latin1');
  ok(html.includes('src="https://mht.invalid/C:/Export/Bericht-Dateien/image001.png"'), 'absolute reference renamed');
  ok(html.includes('href="file:///C:/Export/Anderes.docx"'), 'links to other files stay as they are');
  ok(html.includes('Gr\u00f6\u00dfe'), 'windows-1252 bytes preserved');
  const spaces = repair(Buffer.from(['MIME-Version: 1.0', 'Content-Type: multipart/related; boundary=B', '', '--B', 'Content-Type: text/html', 'Content-Transfer-Encoding: quoted-printable', 'Content-Location: file:///C:/a.htm', '',
    '<p>mit =', 'Umlauten=20=  ', '=E4=F6=', '=FC</p><img src=3D"file:///C:/b.png">', '--B', 'Content-Type: image/png', 'Content-Location: file:///C:/b.png', '', 'x', '--B--', ''].join('\r\n'))).toString('latin1');
  equal(Buffer.from(/base64\r\n\r\n([\s\S]*?)\r\n--/.exec(spaces)[1], 'base64').toString('latin1').trimEnd(), '<p>mit Umlauten \u00e4\u00f6\u00fc</p><img src="https://mht.invalid/C:/b.png">', 'spaces before a soft line break are kept');
  ok(renameLocalParts(Buffer.from('Content-Location: file:///x\r\n\r\nkein Archiv')) === null, 'text without parts is ignored');
}

async function folders() {
  const root = dir('Ordner ä #1 %20'), sub = dir('Ordner ä #1 %20', 'Unter');
  for (const [d, n] of [[root, '10.mht'], [root, '2.MHTML'], [root, 'x.pdf'], [sub, '1.mht']]) fs.writeFileSync(path.join(d, n), 'x');
  if (process.platform !== 'win32') fs.symlinkSync(root, path.join(sub, 'zurueck'));
  equal((await files.scanFolder(root, false)).map((f) => f.name), ['2.MHTML', '10.mht']);
  equal((await files.scanFolder(root, true)).map((f) => f.name), ['1.mht', '2.MHTML', '10.mht'], 'subfolders, without running in circles');
  const { found, missing } = files.resolveList(root, ['Unter/1.mht', 'fehlt.mht']);
  equal([found.map((f) => f.name), missing], [['1.mht'], ['fehlt.mht']]);
  ok(files.isWritableFolder(root) && !files.isWritableFolder(path.join(root, 'gibt es nicht')), 'writable check');
  equal(fs.readdirSync(root).length, 4, 'the check leaves nothing behind');
  const source = path.join(root, 'x.pdf'), out = dir('aus');
  const names = [];
  for (let i = 0; i < 3; i++) names.push(path.basename(await files.exportFile(source, out, 'x.pdf')));
  equal(names, ['x.pdf', 'x (2).pdf', 'x (3).pdf'], 'existing files are never overwritten');
}

/** The job with a printer and a PDF step that only write marker files. */
async function jobs() {
  const data = dir('data'), out = dir('job-aus'), src = dir('job-ein');
  const settings = new Settings(data);
  const log = new DebugLog(path.join(data, 'logs'), settings, { name: 'Test', version: '0', language: () => 'en' });
  log.markStart();
  const inputs = ['a', 'b', 'c'].map((n) => { const p = path.join(src, `${n}.mht`); fs.writeFileSync(p, n); return { path: p, name: `${n}.mht` }; });
  let printed = [], stopAt = null, failAt = null, merged = null, job = null;
  const tools = {
    createPrinter: () => ({
      cancel() {}, async print(source, target) {
        const n = fs.readFileSync(source, 'utf8'); printed.push(n);
        if (n === stopAt) job.cancel();
        if (n === failAt) throw new Error('broken');
        fs.writeFileSync(target, `raw ${n}`);
      }
    }),
    createWorker: () => ({
      kill() {}, async run(command, o) {
        if (command === 'prepare') fs.writeFileSync(o.output, fs.readFileSync(o.input)); else { merged = { names: o.names, title: o.meta.title }; fs.writeFileSync(o.output, 'merged'); }
      }
    })
  };
  const create = () => new Job(data, log, 'Test', tools);
  job = create();
  const options = { inputs, output: out, singles: true, merge: true, mergeName: 'Sammlung.pdf' };
  await job.run(options);
  equal(job.state.status, [['st_done', 4, 3, 3]]); equal(job.state.progress, 1);
  equal(fs.readdirSync(out).sort(), ['Sammlung.pdf', 'a.pdf', 'b.pdf', 'c.pdf']);
  equal(merged, { names: ['a.mht', 'b.mht', 'c.mht'], title: 'Sammlung' });
  ok(!job.hasResumable(), 'nothing left after a complete job');

  printed = []; stopAt = 'b';
  await job.run(options);
  equal(job.state.status, [['st_canceled']]); ok(job.state.resumable && !job.state.running, 'canceled job can be resumed');
  stopAt = null; printed = [];
  job = create();                                                          // as after a restart
  ok(job.state.resumable, 'still resumable after a restart');
  await job.run(null);
  equal(printed, ['b', 'c'], 'finished files are skipped'); equal(merged.names.length, 3, 'merged PDF is complete');
  equal(job.state.status[0][0], 'st_done'); ok(!job.state.resumable, 'finished');

  failAt = 'b';
  await job.run({ ...options, merge: false, output: '' });
  equal(job.state.status, [['st_done', 2, 2, 3], ['st_errors', 1]]);
  ok(fs.existsSync(path.join(src, 'a.pdf')) && !fs.existsSync(path.join(src, 'b.pdf')), 'output next to the input files');

  // A job that ended with the computer: the state file says "running".
  fs.mkdirSync(path.join(data, 'job-work'), { recursive: true });
  fs.writeFileSync(path.join(data, 'job-work', 'job.json'), JSON.stringify(options));
  fs.writeFileSync(path.join(data, 'job-state.json'), JSON.stringify({ running: true, progress: 0.4 }));
  job = create();
  equal(job.state.status, [['st_interrupted']]); ok(job.state.resumable && !job.state.running, 'interrupted job is offered');
  job.reset(); ok(!job.hasResumable() && job.state.progress === 0, 'reset discards it');
  await job.run({ ...options, output: path.join(out, 'fehlt') });
  equal(job.state.status, [['st_failed']]);

  ok(log.files().some((f) => f.name.startsWith('Job_')), 'job log written');
  let refused = false; try { log.path('../settings.json'); } catch { refused = true; } ok(refused, 'only logs can be opened');
  log.deleteAll(); equal(log.files().length, 0);
}

function translations() {
  const base = i18n.strings('en');
  const placeholders = (s) => (s.match(/%\d+\$[sd]/g) || []).sort();
  const same = new Set(['ok', 'log_minutes', 'about_title', 'logs_title', 'menu_logs', 'log_custom_title']);
  for (const { code } of i18n.LANGUAGES) {
    const strings = i18n.strings(code);
    equal(Object.keys(strings).sort(), Object.keys(base).sort(), `${code}: all texts`);
    for (const [k, v] of Object.entries(strings)) {
      equal(placeholders(v), placeholders(base[k]), `${code}/${k}: placeholders`);
      ok(v.trim() && !/\\|Android|WebView/.test(v), `${code}/${k}: clean text`);
      if (!['en', 'de', 'fr', 'es', 'pt', 'lb'].includes(code) && !same.has(k)) ok(v !== base[k], `${code}/${k}: translated`);
    }
    ok(/^\d+\s?%$|^٪?\s?\d+|^%\d+/.test(i18n.percent(code, 0.426).replace(/[\u200e\u200f\u061c\u00a0\u202f]/g, '')), `${code}: percent with Latin digits`);
    ok(!/[%§]|undefined/.test(i18n.status(code, [['step', '1/2', '§ph_check', 'a.mht'], ['st_done', 1, 2, 3], ['st_errors', 4]])), `${code}: status line`);
  }
  // Every text that the program asks for exists, and every text is used.
  const source = ['main/main.js', 'main/job.js', 'main/webprinter.js', 'renderer/app.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
  for (const [, key] of source.matchAll(/\b(?:s|text|fail|UiError)\('([a-z]+_[a-z_]+)'/g)) ok(key in base || key.endsWith('_'), `text ${key} exists`);
  for (const key of Object.keys(base)) ok(source.includes(`'${key}'`) || source.includes(`§${key}`) || key.startsWith('log_reason_'), `text ${key} is used`);
}

(async () => {
  naming(); markdown(); logRules(); archives(); await folders(); await jobs(); translations();
  fs.rmSync(temp, { recursive: true, force: true });
  done('Unit');
})().catch((e) => { console.error(e); process.exit(1); });
