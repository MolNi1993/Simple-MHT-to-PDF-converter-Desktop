'use strict';
const { app, BrowserWindow, Menu, Notification, Tray, dialog, ipcMain, nativeImage, nativeTheme, powerSaveBlocker, screen, shell, utilityProcess } = require('electron');
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');
const core = require('../shared/core');
const policy = require('../shared/logpolicy');
const i18n = require('./i18n');
const files = require('./files');
const { Settings } = require('./settings');
const { DebugLog } = require('./debuglog');
const { Job } = require('./job');
const { WebPrinter } = require('./webprinter');

const { t } = core;
const APP_NAME = 'MHT → PDF';
const APP_ID = 'app.mhtpdf.desktop';
const VERSION = app.getVersion().replace(/(?:\.0)+$/, '');             // 5.1.0 → 5.1
const REPOSITORY = 'https://github.com/MolNi1993/Simple-MHT-to-PDF-converter-Desktop';
const RESOURCES = path.join(__dirname, '..', '..', 'resources');
const MARKDOWN_LIMIT = 2 * 1024 * 1024;
const QUIT_AFTER_BACKGROUND_JOB_MS = 30000;

app.setName(APP_NAME);
app.setPath('userData', process.env.MHTPDF_DATA_DIR || path.join(app.getPath('appData'), 'MHT-PDF'));
app.setAppUserModelId(APP_ID);
// The app never needs the network. Chromium's own background services (for example the download of
// spelling dictionaries) are switched off, and no host name can be resolved.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.on('session-created', (s) => { s.setSpellCheckerLanguages([]); s.setSpellCheckerEnabled(false); });
app.disableHardwareAcceleration();                                      // plain forms and printing need no GPU
nativeTheme.themeSource = 'light';
Menu.setApplicationMenu(null);

let window = null, tray = null, settings, log, job;
let busy = false, quitting = false, quitWhenDone = false, quitTimer = null, blocker = null, ticker = null;

const language = () => (i18n.isLanguage(settings.get('language')) ? settings.get('language') : i18n.DEFAULT_LANGUAGE);
const text = (key, ...args) => i18n.text(language(), key, ...args);
const send = (channel, value) => { if (window && !window.isDestroyed()) window.webContents.send(channel, value); };

// -------------------------------------------------------------------- PDF process

class PdfWorker {
  constructor() {
    this.pending = new Map(); this.id = 0;
    this.process = utilityProcess.fork(path.join(__dirname, '..', 'pdf', 'worker.js'), [], { serviceName: 'MHT-PDF', stdio: 'ignore' });
    this.process.on('message', ({ id, type, value }) => {
      const p = this.pending.get(id);
      if (!p) return;
      if (type === 'done') { this.pending.delete(id); p.resolve(); }
      else if (type === 'error') { this.pending.delete(id); p.reject(Object.assign(new Error(value.message), { stack: value.stack })); }
      else p.report[type]?.(value);
    });
    this.process.on('exit', (code) => this.fail(new Error(t('PDF-Prozess wurde beendet: ', 'PDF process ended: ') + code)));
  }
  fail(error) { for (const p of this.pending.values()) p.reject(error); this.pending.clear(); }
  run(command, options, report) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject, report });
      this.process.postMessage({ ...options, id, command });
    });
  }
  kill() { this.fail(new core.CanceledError()); this.process.kill(); }
}

// -------------------------------------------------------------------- state for the window

function view() {
  const s = job.state, code = language(), left = job.remaining();
  return {
    running: s.running, busy, canceling: s.running && s.canceled, canResume: !s.running && s.resumable, progress: s.progress, percent: i18n.percent(code, s.progress),
    elapsed: core.duration(job.elapsed()),
    remaining: s.running ? (left < 0 ? text('calculating') : core.duration(left)) : s.progress >= 1 ? '00:00:00' : '—',
    status: busy ? text('st_reading') : i18n.status(code, s.status), outputs: s.outputs.length
  };
}
function options() {
  const o = { recursive: settings.get('recursive'), singles: settings.get('singles'), merge: settings.get('merge'), output: settings.get('output'), markdownRoot: settings.get('markdownRoot'), markdownDraft: settings.get('markdownDraft') };
  return { ...o, mergeName: settings.get('mergeName') ?? text('merge_default') };
}
const inputsView = () => settings.get('inputs').map((f) => ({ name: f.name, folder: path.dirname(f.path) }));
const sendView = () => {
  send('view', view());
  if (window && !window.isDestroyed()) window.setProgressBar(job.state.running ? Math.max(0.01, job.state.progress) : -1);
  updateTray();
};
const sendInputs = () => send('inputs', inputsView());
const sendOptions = () => send('options', options());

function applyLanguage() {
  core.setGermanLogs(i18n.german(language()));
  app.setAboutPanelOptions?.({ applicationName: APP_NAME, applicationVersion: VERSION });
}
const languageData = () => ({ language: language(), rtl: i18n.LANGUAGES.find((l) => l.code === language()).rtl, locale: i18n.locale(language()), strings: i18n.strings(language()) });

// -------------------------------------------------------------------- inputs

function addInputs(additions) {
  const inputs = settings.get('inputs');
  const keys = new Set(inputs.map((f) => f.key));
  const fresh = additions.filter((f) => !keys.has(f.key) && keys.add(f.key));
  settings.set('inputs', [...inputs, ...fresh]);
  log.write('INFO', `${t('Ergänzt: ', 'Added: ')}${fresh.length}${t(' · insgesamt ', ' · total ')}${settings.get('inputs').length}`);
  sendInputs();
  send('toast', text('toast_added', fresh.length) + (additions.length > fresh.length ? ` · ${text('toast_duplicates')}` : ''));
}
/** Runs a selection step; errors are shown as a message in the window. */
async function select(work) {
  if (busy) return null;
  busy = true; sendView();
  try { return await work(); }
  catch (e) { fail('err_selection', e); return null; }
  finally { busy = false; sendView(); }
}
class UiError extends Error { constructor(key, ...args) { super(i18n.text(core.isGermanLogs() ? 'de' : 'en', key, ...args)); this.key = key; this.args = args; } }
function fail(key, e) {
  if (e) log.error(i18n.text(core.isGermanLogs() ? 'de' : 'en', key), e);
  send('message', { title: text('hint_title'), text: text(key) + (e ? `\n\n${e instanceof UiError ? text(e.key, ...e.args) : e.message}` : '') });
}
const skipped = (dir, e) => log.write('WARN', `${t('Ordner übersprungen: ', 'Folder skipped: ')}${dir} · ${e.message}`);

/** Files and folders that were dropped, given on the command line or opened with the app. */
async function addPaths(paths) {
  await select(async () => {
    const found = [];
    for (const p of paths) {
      let stat;
      try { stat = await fs.promises.stat(p); } catch { throw new UiError('ex_not_readable'); }
      if (stat.isDirectory()) {
        try { found.push(...await files.scanFolder(p, settings.get('recursive'), skipped)); }
        catch (e) { throw Object.assign(new UiError('ex_folder_access', p), { cause: e }); }
      }
      else if (core.isMht(p)) found.push(files.inputFile(p));
      else if (paths.length === 1) throw new UiError('ex_not_mht', path.basename(p));
    }
    addInputs(found);
  });
}
/** Accepts paths and file: addresses, which Linux desktops pass for "Open with". */
function commandLineFiles(argv, cwd) {
  return argv.slice(1).filter((a) => !a.startsWith('-')).map((a) => { try { return /^file:/i.test(a) ? fileURLToPath(a) : path.resolve(cwd, a); } catch { return ''; } })
    .filter((p) => core.isMht(p) && fs.existsSync(p));
}

const MHT_FILTERS = [{ name: 'MHT, MHTML', extensions: ['mht', 'mhtml', 'MHT', 'MHTML'] }, { name: '*', extensions: ['*'] }];
async function pick(properties, title, extra = {}) {
  const r = await dialog.showOpenDialog(window, { title, properties, ...extra });
  return r.canceled ? [] : r.filePaths;
}
const lastFolder = () => { const last = settings.get('inputs').at(-1); return last ? path.dirname(last.path) : app.getPath('documents'); };

// -------------------------------------------------------------------- job

/** Returns 'ok' or what the user has to decide first. */
function startJob({ discard = false } = {}) {
  if (job.state.running || busy) return { result: 'busy' };
  const o = options(), inputs = settings.get('inputs');
  if (!inputs.length) return { result: 'toast', text: text('toast_add_first') };
  if (!o.singles && !o.merge) return { result: 'toast', text: text('toast_output_type') };
  if (job.state.resumable && !discard) return { result: 'restart' };
  const folders = o.output ? [o.output] : o.singles ? [...new Set(inputs.map((f) => path.dirname(f.path)))] : [path.dirname(inputs[0].path)];
  const blocked = folders.find((f) => !files.isWritableFolder(f));
  if (blocked) return { result: 'folder', text: text('access_message', blocked) };
  if (discard) job.discardResumable();
  runJob({ inputs: inputs.map(({ path: p, name }) => ({ path: p, name })), output: o.output, singles: o.singles, merge: o.merge, mergeName: o.mergeName.trim() || text('merge_default') });
  return { result: 'ok' };
}
async function runJob(jobOptions) {
  blocker = powerSaveBlocker.start('prevent-app-suspension');
  ticker = setInterval(() => { job.save(false); sendView(); }, 500);
  await job.run(jobOptions);
  clearInterval(ticker); powerSaveBlocker.stop(blocker);
  sendView();
  if (quitWhenDone) { quit(); return; }
  const hidden = !window || window.isDestroyed() || !window.isVisible();
  if ((hidden || !window.isFocused()) && Notification.isSupported()) {
    const n = new Notification({ title: APP_NAME, body: i18n.status(language(), job.state.status), icon: path.join(RESOURCES, 'icon.png') });
    n.on('click', showWindow);
    n.show();
  }
  if (hidden) quitTimer = setTimeout(quit, QUIT_AFTER_BACKGROUND_JOB_MS);
  else if (!window.isFocused()) window.flashFrame(true);
}

function updateTray() {
  if (!tray) return;
  const v = view();
  tray.setToolTip(`${APP_NAME} · ${v.running ? text('notif_details', v.percent, v.elapsed, v.remaining) : v.status}`);
}
function enterBackground() {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(RESOURCES, process.platform === 'win32' ? 'icon.ico' : 'tray.png')));
    tray.on('click', showWindow);
  }
  tray.setContextMenu(Menu.buildFromTemplate([{ label: text('tray_show'), click: showWindow }, { label: text('btn_cancel'), click: () => job.cancel() }]));
  updateTray();
  window.hide();
  log.write('INFO', t('Fenster geschlossen · Auftrag läuft im Hintergrund weiter', 'Window closed · job continues in the background'));
}
function showWindow() {
  clearTimeout(quitTimer);
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show(); window.focus();
  tray?.destroy(); tray = null;
  sendView();
}
function quit() { quitting = true; tray?.destroy(); tray = null; app.quit(); }

// -------------------------------------------------------------------- window

function createWindow() {
  const saved = settings.get('window') || {};
  const area = screen.getPrimaryDisplay().workAreaSize;
  window = new BrowserWindow({
    width: Math.min(area.width, saved.width || 1060), height: Math.min(area.height, saved.height || 850), minWidth: 420, minHeight: 480, show: false,
    title: APP_NAME, backgroundColor: '#f4f5fa', icon: path.join(RESOURCES, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  if (saved.maximized) window.maximize();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('render-process-gone', (_e, details) => { log.write('ERROR', `Window: ${details.reason}`); if (!quitting && details.reason !== 'clean-exit') window.reload(); });
  window.on('page-title-updated', (event) => event.preventDefault());
  window.on('focus', () => window.flashFrame(false));
  window.on('close', (event) => {
    if (!window.isMinimized()) settings.set('window', { ...(window.isMaximized() ? { ...saved } : (({ width, height }) => ({ width, height }))(window.getBounds())), maximized: window.isMaximized() });
    if (quitting) return;
    if (job.state.running) { event.preventDefault(); send('ask-close'); return; }
    log.write('INFO', t('App geschlossen', 'App closed'));
    quitting = true;
  });
  window.once('ready-to-show', () => window.show());
  window.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

// -------------------------------------------------------------------- requests of the window

function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!window || event.sender !== window.webContents) throw new Error('unknown sender');
    return fn(...args);
  });
}
const OPTIONS = { recursive: Boolean, singles: Boolean, merge: Boolean, mergeName: (v) => String(v).slice(0, 200), markdownDraft: (v) => String(v).slice(0, MARKDOWN_LIMIT) };

function registerHandlers() {
  handle('init', () => ({
    ...languageData(), languages: i18n.LANGUAGES, name: APP_NAME, version: VERSION, welcome: !settings.get('welcomeDone'),
    options: options(), inputs: inputsView(), view: view(), presets: policy.PRESETS, permanent: policy.PERMANENT, maxMinutes: policy.MAX_MINUTES
  }));
  handle('language', (code) => {
    if (i18n.isLanguage(code)) {
      settings.set('language', code); applyLanguage();
      log.write('INFO', t('Sprache der Oberfläche: ', 'Interface language: ') + code);
    }
    sendOptions(); sendView();
    return languageData();
  });
  handle('welcome-done', () => { settings.set('language', language()); settings.set('welcomeDone', true); });

  handle('pick-files', async () => {
    const list = await pick(['openFile', 'multiSelections'], text('picker_multi'), { filters: MHT_FILTERS, defaultPath: lastFolder() });
    if (list.length) await addPaths(list);
  });
  handle('pick-folder', async () => {
    const [folder] = await pick(['openDirectory'], text('btn_folder'), { defaultPath: lastFolder() });
    if (folder) await addPaths([folder]);
  });
  handle('add-paths', (list) => (Array.isArray(list) && !job.state.running ? addPaths(list.filter((p) => typeof p === 'string' && p)) : null));
  handle('inputs-remove', (indices) => { const drop = new Set(indices); settings.set('inputs', settings.get('inputs').filter((_, i) => !drop.has(i))); sendInputs(); });
  handle('inputs-sort', () => { settings.set('inputs', [...settings.get('inputs')].sort(core.byName)); sendInputs(); });
  handle('inputs-move', (indices, delta) => {
    const list = [...settings.get('inputs')], chosen = new Set(indices), step = delta < 0 ? -1 : 1;
    const order = [...chosen].filter((i) => list[i]).sort((a, b) => (a - b) * -step);
    if (order.some((i) => i + step < 0 || i + step >= list.length)) return indices;
    for (const i of order) [list[i], list[i + step]] = [list[i + step], list[i]];
    settings.set('inputs', list); sendInputs();
    return indices.map((i) => i + step);
  });

  handle('option', (key, value) => { if (Object.hasOwn(OPTIONS, key)) settings.set(key, OPTIONS[key](value)); });
  handle('output-choose', async () => {
    const [folder] = await pick(['openDirectory', 'createDirectory'], text('btn_set_output'), { defaultPath: settings.get('output') || lastFolder() });
    if (!folder) return false;
    settings.set('output', folder); sendOptions();
    log.write('INFO', t('Standard-Ausgabeordner festgelegt: ', 'Default output folder set: ') + folder);
    return true;
  });
  handle('output-clear', () => { settings.set('output', ''); sendOptions(); log.write('INFO', t('Standard-Ausgabeordner aufgehoben', 'Default output folder cleared')); });

  handle('markdown-root', async () => {
    const [folder] = await pick(['openDirectory'], text('md_choose_root'), { defaultPath: settings.get('markdownRoot') || lastFolder() });
    if (folder) { settings.set('markdownRoot', folder); sendOptions(); }
  });
  handle('markdown-load', async () => {
    const [file] = await pick(['openFile'], text('md_load'), { filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }, { name: '*', extensions: ['*'] }] });
    if (!file) return null;
    return select(async () => {
      if ((await fs.promises.stat(file)).size > MARKDOWN_LIMIT) throw new UiError('ex_md_too_large');
      let content;
      try { content = await fs.promises.readFile(file, 'utf8'); } catch { throw new UiError('ex_md_unreadable'); }
      settings.set('markdownDraft', content);
      if (!settings.get('markdownRoot')) settings.set('markdownRoot', path.dirname(file));     // lists usually lie next to their files
      sendOptions();
      return content;
    });
  });
  handle('markdown-add', async (draft) => {
    settings.set('markdownDraft', OPTIONS.markdownDraft(draft)); sendOptions();
    const list = core.markdownPaths(draft), root = settings.get('markdownRoot');
    if (!list.length) return text('md_no_paths');
    if (!root) return text('md_need_root');
    await select(async () => {
      const { found, missing } = files.resolveList(root, list);
      if (missing.length) throw new UiError('ex_md_missing', missing.join('\n'));
      addInputs(found);
    });
    return null;
  });

  handle('start', (o) => startJob(o));
  handle('resume', () => { if (!job.state.running && !busy && job.state.resumable) runJob(null); });
  handle('cancel', () => { job.cancel(); sendView(); });
  handle('reset', () => {
    if (job.state.running) return;
    for (const [k, v] of Object.entries({ inputs: [], singles: true, merge: false, recursive: false, mergeName: null, markdownDraft: '' })) settings.set(k, v);
    job.reset();
    log.write('INFO', t('Eingaben zurückgesetzt; Standard-Ausgabeordner bleibt gespeichert', 'Inputs reset; the default output folder is kept'));
    sendInputs(); sendOptions(); sendView();
  });
  handle('exit', () => window.close());
  handle('close-decision', (decision) => {
    if (!job.state.running) { if (decision !== 'back') quit(); return; }
    if (decision === 'background') enterBackground();
    else if (decision === 'cancel') { quitWhenDone = true; window.hide(); job.cancel(); }
  });

  handle('outputs', () => job.state.outputs.map((p) => ({ name: path.basename(p), folder: path.dirname(p) })));
  handle('output-open', async (i) => {
    const file = job.state.outputs[i];
    const problem = file ? await shell.openPath(file) : 'missing';
    if (problem) fail('err_no_reader', new Error(problem));
  });
  handle('output-show', (i) => { const file = job.state.outputs[i]; if (file) shell.showItemInFolder(file); });

  handle('logs', () => log.files());
  handle('log-read', (name) => { try { return log.tail(name); } catch (e) { fail('err_log_open', e); return null; } });
  handle('log-save', async (name) => {
    try {
      const source = log.path(name);
      const r = await dialog.showSaveDialog(window, { title: text('log_save'), defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'TXT', extensions: ['txt'] }] });
      if (r.canceled || !r.filePath) return;
      await fs.promises.copyFile(source, r.filePath);
      send('toast', text('toast_log_saved'));
    } catch (e) { fail('err_log_open', e); }
  });
  handle('log-show', (name) => { try { shell.showItemInFolder(log.path(name)); } catch (e) { fail('err_log_open', e); } });
  handle('logs-delete', () => { log.deleteAll(); send('toast', text('logs_deleted')); });
  const logView = () => {
    const s = log.state();
    return {
      status: !s.active ? text('log_inactive') : s.until === Infinity ? text('log_active_permanent') : s.until === 0 ? text('log_active_job') : text('log_active_until', i18n.dateTime(language(), s.until)),
      reason: ['manual', 'setting', 'install', 'start'].includes(s.reason) ? text(`log_reason_${s.reason}`) : '',
      manual: settings.get('logManual'), minutes: policy.sanitize(settings.get('logMinutes')), files: log.files().length
    };
  };
  handle('log-view', logView);
  handle('log-manual', (on) => { log.setManual(!!on); return logView(); });
  handle('log-minutes', (m) => { log.setMinutes(m); return logView(); });

  handle('open-licenses', async () => {
    const folder = app.isPackaged ? path.join(process.resourcesPath, 'licenses') : path.join(__dirname, '..', '..', 'licenses');
    const problem = await shell.openPath(folder);
    if (problem) fail('hint_title', new Error(problem));
  });
  handle('open-repository', () => shell.openExternal(REPOSITORY));
}

// -------------------------------------------------------------------- start

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_event, argv, cwd) => {
    showWindow();
    const list = commandLineFiles(argv, cwd);
    if (list.length) addPaths(list);
  });
  app.on('window-all-closed', () => { if (!job || !job.state.running) app.quit(); });   // hidden print windows come and go
  app.whenReady().then(() => {
    const data = app.getPath('userData');
    fs.mkdirSync(data, { recursive: true });
    settings = new Settings(data);
    applyLanguage();
    log = new DebugLog(path.join(data, 'logs'), settings, { name: APP_NAME, version: VERSION, language });
    log.markStart();
    settings.onError = (e) => log.error(t('Einstellungen konnten nicht gespeichert werden', 'Settings could not be saved'), e);
    process.on('uncaughtException', (e) => { log.error(t('Unbehandelter Fehler', 'Unhandled error'), e); });
    process.on('unhandledRejection', (e) => { log.error(t('Unbehandelter Fehler', 'Unhandled error'), e); });
    log.write('INFO', `${t('App gestartet · Eingabedateien: ', 'App started · input files: ')}${settings.get('inputs').length}`);
    job = new Job(data, log, `${APP_NAME} ${VERSION}`, { createPrinter: (warning) => new WebPrinter({ warning }), createWorker: () => new PdfWorker(), changed: sendView });
    registerHandlers();
    createWindow();
    const list = commandLineFiles(process.argv, process.cwd());
    if (list.length) window.webContents.once('did-finish-load', () => addPaths(list));
  });
}
