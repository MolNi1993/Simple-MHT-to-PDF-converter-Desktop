'use strict';
/**
 * Prints one MHT file to PDF in a hidden, isolated Chromium window: no JavaScript, no network,
 * no navigation, a throw-away session.
 */
const fs = require('fs');
const { BrowserWindow, session } = require('electron');
const { t, CanceledError } = require('../shared/core');

const TIME_LIMIT_MS = 240000;
const MARGIN_INCH = 0.197;                                       // 5 mm, as in the Android app

let isolated = null;
function printSession() {
  if (isolated) return isolated;
  isolated = session.fromPartition('mht-print', { cache: false });  // in memory only
  isolated.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  isolated.setPermissionCheckHandler(() => false);
  isolated.on('will-download', (event) => event.preventDefault());
  isolated.webRequest.onBeforeRequest((details, callback) => {
    const allowed = /^(?:data|blob|cid|about|devtools|chrome-extension):/i.test(details.url)
      || (details.resourceType === 'mainFrame' && details.url.startsWith('file:'));
    if (!allowed) printSession.blocked?.(details.url);
    callback({ cancel: !allowed });
  });
  return isolated;
}

class WebPrinter {
  constructor({ warning = () => {} } = {}) { this.warning = warning; this.window = null; this.abort = null; }

  cancel() { this.abort?.(new CanceledError()); }

  async print(source, target, progress = () => {}) {
    let timer = null;
    const stopped = new Promise((_resolve, reject) => {
      this.abort = reject;
      timer = setTimeout(() => reject(new Error(t('Zeitlimit: MHT-Konvertierung nach 4 Minuten abgebrochen', 'Time limit: MHT conversion stopped after 4 minutes'))), TIME_LIMIT_MS);
    });
    stopped.catch(() => {});
    try { await Promise.race([this.run(source, target, progress), stopped]); }
    finally {
      clearTimeout(timer); this.abort = null; printSession.blocked = null;
      const w = this.window; this.window = null;
      if (w && !w.isDestroyed()) w.destroy();
    }
  }

  async run(source, target, progress) {
    const window = this.window = new BrowserWindow({
      show: false, width: 1240, height: 1754, skipTaskbar: true, focusable: false,
      webPreferences: {
        session: printSession(), javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false,
        webSecurity: true, webgl: false, plugins: false, spellcheck: false, backgroundThrottling: false, navigateOnDragDrop: false
      }
    });
    const wc = window.webContents;
    const missing = new Set();
    const note = (url) => { if (url && !missing.has(url)) { missing.add(url); this.warning(t('Eingebettete Ressource fehlt: ', 'Embedded resource missing: ') + String(url).slice(0, 300)); } };
    printSession.blocked = note;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (event) => event.preventDefault());
    wc.on('will-frame-navigate', (event) => event.preventDefault());
    let malformed = false;
    wc.on('console-message', (event) => {
      const message = event.message || '';
      if (message.startsWith('Malformed multipart archive')) malformed = true;
      const m = /^Not allowed to load local resource: (.*)$/.exec(message);
      if (m) note(m[1]);
    });
    wc.on('render-process-gone', (_event, details) => this.abort?.(new Error(t('Chromium-Renderer wurde beendet: ', 'Chromium renderer was terminated: ') + details.reason)));

    progress(15, 'ph_loading');
    try { await window.loadFile(source); }
    catch (e) { throw new Error(t('MHT konnte nicht geladen werden: ', 'MHT could not be loaded: ') + e.message, { cause: e }); }
    // Every embedded resource is loaded at this point; the pause lets late layout changes settle.
    progress(50, 'ph_loading');
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (this.window !== window || window.isDestroyed()) throw new CanceledError();
    if (malformed) throw new Error(t('Kein gültiges MHT-Archiv (beschädigt oder anderes Format)', 'Not a valid MHT archive (damaged or different format)'));
    progress(55, 'ph_layout');
    const pdf = await wc.printToPDF({
      pageSize: 'A4', landscape: false, printBackground: true, preferCSSPageSize: false,
      margins: { top: MARGIN_INCH, bottom: MARGIN_INCH, left: MARGIN_INCH, right: MARGIN_INCH },
      generateTaggedPDF: false, generateDocumentOutline: false
    });
    progress(68, 'ph_writing');
    if (!pdf || pdf.length < 10) throw new Error(t('Leere PDF-Ausgabe', 'Empty PDF output'));
    await fs.promises.writeFile(target, pdf);
  }
}

module.exports = { WebPrinter };
