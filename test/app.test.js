'use strict';
/**
 * Starts the real program and converts the sample archives. Needs a display; on a server use
 *   xvfb-run -a npm test
 * MHTPDF_EXECUTABLE=<file> checks an unpacked build instead of the sources.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { _electron } = require('playwright-core');
const { ok, equal, done } = require('./check');
const { openWithPdfjs } = require('../src/pdf/pdftools');

const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mht-pdf-test-'));
const data = path.join(temp, 'data'), input = path.join(temp, 'Eingabe ä #1'), output = path.join(temp, 'Ausgabe');
const list = (d) => fs.readdirSync(d).sort();
const read = async (file) => {
  const { doc, close } = await openWithPdfjs(fs.readFileSync(file));
  const pages = [];
  let images = 0;
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    pages.push((await page.getTextContent()).items.map((it) => it.str).join(''));
    images += (await page.getOperatorList()).fnArray.filter((f) => f === 85 || f === 86).length;       // paintImageXObject, paintInlineImageXObject
  }
  const outline = ((await doc.getOutline()) || []).map((o) => o.title), size = (await doc.getPage(1)).view;
  await close();
  return { pages, outline, images, size };
};

async function launch(...files) {
  const executable = process.env.MHTPDF_EXECUTABLE;
  const flags = process.platform === 'linux' && process.getuid() === 0 ? ['--no-sandbox'] : [];
  const program = await _electron.launch({ executablePath: executable || require('electron'), args: [...flags, ...(executable ? [] : [root]), ...files], env: { ...process.env, MHTPDF_DATA_DIR: data } });
  const window = await program.firstWindow();
  window.setDefaultTimeout(20000);
  window.on('pageerror', (e) => { console.error('window:', e); process.exitCode = 1; });
  await window.waitForSelector('.card');
  return { program, window };
}
const status = (w) => w.textContent('.status');
const finished = (w) => w.waitForFunction(() => /^Done|^No PDF|^Canceled|^Error/.test(document.querySelector('.status').textContent), null, { timeout: 60000, polling: 100 });
const answer = (program, paths) => program.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: !p.length, filePaths: p }); }, paths);
const click = (w, name) => w.getByRole('button', { name, exact: true }).click();

(async () => {
  fs.mkdirSync(path.join(input, 'Unter'), { recursive: true }); fs.mkdirSync(output);
  const fixture = (n) => path.join(__dirname, 'fixtures', n);
  fs.copyFileSync(fixture('001_Umlaute.mht'), path.join(input, '001_Umlaute.mht'));
  fs.copyFileSync(fixture('002_Tabelle.mhtml'), path.join(input, 'Unter', '002_Tabelle.mhtml'));
  fs.copyFileSync(fixture('003_Word.mht'), path.join(input, '003_Word 100%.mht'));
  fs.writeFileSync(path.join(input, 'kaputt.mht'), 'kein Archiv');

  let { program, window: w } = await launch();
  equal(await w.textContent('h2'), 'Choose your language', 'first start asks for the language in English');
  await w.getByText('Deutsch').click(); await w.waitForFunction(() => document.querySelector('h2').textContent === 'Wähle deine Sprache' || document.documentElement.lang === 'de');
  await w.getByText('العربية').click(); await w.waitForFunction(() => document.documentElement.dir === 'rtl');
  await w.getByText('English').click(); await w.waitForFunction(() => document.documentElement.dir === 'ltr');
  await click(w, 'Continue');
  equal(await status(w), 'Ready');
  ok(await w.getByRole('button', { name: 'Create PDFs' }).isDisabled(), 'nothing to convert yet');

  // Files, folder with subfolders, duplicates, order
  await answer(program, [path.join(input, '001_Umlaute.mht')]); await click(w, 'Add files');
  await w.waitForSelector('.item');
  await w.getByText('Include subfolders').click();
  await answer(program, [input]); await click(w, 'All MHT files in a folder');
  await w.waitForFunction(() => document.querySelectorAll('.item').length === 4);
  const names = () => w.$$eval('.item .name', (all) => all.map((e) => e.textContent));
  equal(await names(), ['001_Umlaute.mht', '002_Tabelle.mhtml', '003_Word 100%.mht', 'kaputt.mht'], 'folder added without the duplicate');
  await w.locator('.item').nth(2).click(); await click(w, 'Move up');
  await w.waitForFunction(() => document.querySelectorAll('.item .name')[1].textContent.startsWith('003'));
  equal(await w.$$eval('.item[aria-selected=true]', (all) => all.map((e) => e.id)), ['file-1'], 'selection moves along');

  // Conversion: single PDFs and a merged one
  await answer(program, [output]); await click(w, 'Set default output folder');
  await w.getByText('One merged PDF with bookmarks').click();
  await w.fill('input[type=text]', 'Sammlung');
  await click(w, 'Create PDFs'); await finished(w);
  equal(await status(w), 'Done · PDFs: 4 · MHT converted: 3/4 · Errors: 1');
  equal(await w.textContent('.percent'), '100%');
  equal(list(output), ['001_Umlaute.pdf', '002_Tabelle.pdf', '003_Word 100%.pdf', 'Sammlung.pdf']);
  equal(list(input), ['001_Umlaute.mht', '003_Word 100%.mht', 'Unter', 'kaputt.mht'], 'input folder unchanged');
  const first = await read(path.join(output, '001_Umlaute.pdf'));
  ok(first.pages[0].includes('Größe und Straße') && first.pages[0].includes('€') && first.pages[0].includes('→'), 'real text');
  equal(first.size.map(Math.round), [0, 0, 596, 843], 'A4');
  equal((await read(path.join(output, '003_Word 100%.pdf'))).images, 2, 'both images of the Word archive are visible');
  const merged = await read(path.join(output, 'Sammlung.pdf'));
  equal(merged.outline, ['001_Umlaute.mht', '003_Word 100%.mht', '002_Tabelle.mhtml'], 'bookmarks in the chosen order');
  equal(merged.pages.length, 3);

  // Same job again: new names, nothing overwritten
  await click(w, 'Create PDFs'); await w.waitForFunction(() => !document.querySelector('.status').textContent.startsWith('Done')); await finished(w);
  ok(list(output).includes('Sammlung (2).pdf') && list(output).length === 8, 'numbered names');

  // Cancel, restart the program, resume
  const many = path.join(temp, 'Viele'); fs.mkdirSync(many);
  for (let i = 1; i <= 24; i++) fs.copyFileSync(fixture('001_Umlaute.mht'), path.join(many, `${i}.mht`));
  await answer(program, [many]); await click(w, 'All MHT files in a folder');
  await w.waitForFunction(() => document.querySelectorAll('.item').length === 28);
  ok(await w.evaluate(() => { const a = document.querySelector('.scroll'), b = document.querySelector('.list'); return a.scrollHeight <= a.clientHeight && b.scrollHeight > b.clientHeight; }), 'a long list scrolls inside its frame');
  await click(w, 'Create PDFs');
  await w.waitForFunction(() => /[5-9]\/28/.test(document.querySelector('.status').textContent));
  await click(w, 'Cancel job'); await w.locator('dialog').getByRole('button', { name: 'Cancel job' }).click(); await finished(w);
  equal(await status(w), 'Canceled · PDFs already saved are kept');
  const saved = list(output).length;
  await program.close();
  fs.copyFileSync(fixture('001_Umlaute.mht'), path.join(temp, 'Zusatz.mht'));
  ({ program, window: w } = await launch(pathToFileURL(path.join(input, 'Unter', '002_Tabelle.mhtml')).href, path.join(temp, 'Zusatz.mht')));
  await w.waitForFunction(() => document.querySelectorAll('.item').length === 29);
  equal((await names()).at(-1), 'Zusatz.mht', 'list is restored; of the two files from the command line one was already in it');
  await click(w, 'Resume interrupted job'); await finished(w);
  ok(/MHT converted: 27\/28 · Errors: 1$/.test(await status(w)), 'job completed after the restart');
  equal(list(output).length, 8 + 27 + 1, 'every file exactly once, finished ones were skipped'); ok(saved < 8 + 27, 'the job really was interrupted');
  equal((await read(path.join(output, 'Sammlung (3).pdf'))).outline.length, 27, 'merged PDF of the resumed job is complete');

  // Markdown list
  await click(w, 'Reset'); await w.locator('dialog').getByRole('button', { name: 'Reset' }).click();
  await w.waitForSelector('.empty');
  await answer(program, [input]); await click(w, 'Add Markdown file list');
  await w.fill('textarea', '- [x] 001_Umlaute.mht\n- [ ] kaputt.mht\n- [Tabelle](Unter/002_Tabelle.mhtml)');
  await click(w, 'Choose the folder for relative paths'); await w.getByRole('button', { name: `Folder: ${input}` }).waitFor();
  await w.locator('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await w.waitForFunction(() => document.querySelectorAll('.item').length === 2);

  // A folder that cannot be written to is reported before the start
  await program.evaluate(({ dialog }) => { dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] }); });
  await answer(program, [path.join(temp, 'fehlt')]); await click(w, 'Set default output folder'); await click(w, 'Create PDFs');
  equal(await w.textContent('dialog h2'), 'Folder is not writable'); await w.locator('dialog').getByRole('button', { name: 'Back' }).click();
  await click(w, 'Use each input folder');

  // Closing during a job: continue in the background, the program ends by itself
  // One of the archives tries to load content, to run a script and to move on to another page
  const requests = [], server = http.createServer((q, r) => { requests.push(q.url); r.end(); }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const web = `http://127.0.0.1:${server.address().port}`;
  fs.writeFileSync(path.join(temp, 'netz.mht'), ['MIME-Version: 1.0', 'Content-Type: multipart/related; boundary="b1"', '', '--b1', 'Content-Type: text/html; charset=utf-8', 'Content-Location: https://example.org/', '',
    `<html><head><meta http-equiv="refresh" content="0;url=${web}/weiter"><link rel="stylesheet" href="${web}/a.css"></head><body><p>Nur Text</p><img src="${web}/x.png"><iframe src="${web}/frame"></iframe><script>document.body.append("SKRIPT")</script></body></html>`, '--b1--', ''].join('\r\n'));
  await answer(program, [path.join(temp, 'netz.mht')]); await click(w, 'Add files'); await w.waitForFunction(() => document.querySelectorAll('.item').length === 3);
  await answer(program, [many]); await click(w, 'All MHT files in a folder'); await w.waitForFunction(() => document.querySelectorAll('.item').length === 27);
  await click(w, 'Create PDFs'); await w.waitForFunction(() => /^Processed: 1\//.test(document.querySelector('.status').textContent) || /\/27/.test(document.querySelector('.status').textContent));
  await click(w, 'Exit app');
  await w.locator('dialog').getByRole('button', { name: 'Continue in background' }).click();
  const visible = () => program.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((b) => b.isVisible()));
  equal(await visible(), false, 'window hidden');
  await finished(w);
  ok(fs.existsSync(path.join(input, 'Unter', '002_Tabelle.pdf')) && fs.existsSync(path.join(input, '001_Umlaute.pdf')) && list(many).length === 48, 'job finished in the background, output next to the input files');
  const isolated = (await read(path.join(temp, 'netz.pdf'))).pages.join('');
  ok(isolated.includes('Nur Text') && !isolated.includes('SKRIPT'), 'scripts of the archive do not run'); equal(requests, [], 'nothing is loaded from the network'); server.close();

  // Settings, logs, about, all languages
  await program.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await click(w, 'Open menu'); await w.getByRole('menuitem', { name: 'Settings' }).click();
  await w.waitForFunction(() => document.querySelector('select').options.length > 10 && document.querySelector('.card strong').textContent.startsWith('Active until'));
  await w.getByText('Activate log now').click(); await w.waitForFunction(() => document.querySelector('.card strong').textContent === 'Permanently active');
  await w.selectOption('select', 'custom'); await w.fill('input[type=number]', '7'); await click(w, 'OK');
  await w.waitForFunction(() => document.querySelector('select').value === '7');
  await click(w, 'Show logs'); ok(await w.locator('dialog .entry').count() >= 4, 'session and job logs');
  await w.locator('dialog .entry').filter({ hasText: 'Job_' }).first().getByRole('button').click();
  ok(/Font re-encoding/.test(await w.textContent('dialog pre')), 'job log can be read'); await w.keyboard.press('Escape');
  await w.locator('.disclosure').click();
  for (const code of ['de', 'zh', 'hi', 'es', 'fr', 'ar', 'bn', 'pt', 'ru', 'ur', 'lb']) {
    await w.locator(`input[value=${code}]`).click();
    await w.waitForFunction((c) => document.documentElement.lang.startsWith(c), code);
    await w.waitForFunction(() => document.querySelector('.card strong').textContent);
    ok(!/%\d|undefined|§/.test(await w.textContent('#screen')), `${code}: no open placeholders`);
    equal(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.card')].every((c) => c.scrollWidth <= c.clientWidth)), true, `${code}: nothing is cut off`);
  }
  await program.close();
  fs.rmSync(temp, { recursive: true, force: true });
  done('Program');
  process.exit();
})().catch((e) => { console.error(e); process.exit(1); });
