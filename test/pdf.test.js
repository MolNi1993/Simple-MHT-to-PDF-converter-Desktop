'use strict';
/** Font re-encoding, links, merging and bookmarks. The results are read back with pdf.js. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PDFDocument, PDFDict, PDFName, PDFStream, StandardFonts } = require('pdf-lib');
const { ok, equal, done } = require('./check');
const { prepare, merge, openWithPdfjs } = require('../src/pdf/pdftools');
const { MergeWriter } = require('../src/pdf/mergewriter');
const { N, get, nameOf, num, decode, pageContent } = require('../src/pdf/objects');
const { mapText } = require('../src/pdf/content');
const { winAnsi, glyphName, parseToUnicode } = require('../src/pdf/type3fix');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mht-pdf-test-'));
const fixture = (name) => path.join(__dirname, 'fixtures', name);
const out = (name) => path.join(temp, name);
const warnings = [], infos = [];
const report = { page() {}, warning: (m) => warnings.push(m), info: (m) => infos.push(m) };
const load = (file) => PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });

/** What a reader sees that ignores ToUnicode for Type 3 fonts and takes the raw codes as WinAnsi. */
function codesOnly(doc) {
  const decoder = new TextDecoder('windows-1252');
  let text = '';
  const scan = (bytes, resources) => {
    mapText(bytes, (name, str) => { if (nameOf(get(get(get(resources, 'Font'), name), 'Subtype')) === 'Type3') text += decoder.decode(str); return null; });
    text += ' ';
    const x = get(resources, 'XObject');
    if (x instanceof PDFDict) for (const [k] of x.entries()) { const f = x.lookup(k); if (f instanceof PDFStream && nameOf(get(f.dict, 'Subtype')) === 'Form') scan(decode(f), get(f.dict, 'Resources')); }
  };
  for (const page of doc.getPages()) scan(pageContent(page), page.node.Resources());
  return text.replace(/\s+/g, ' ');
}
async function textOf(file) {
  const { doc, close } = await openWithPdfjs(fs.readFileSync(file));
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => it.str + (it.hasEOL ? ' ' : '')).join(''));
  await close();
  return pages;
}

function scanner() {
  const run = (text, fn) => { const r = mapText(new Uint8Array(Buffer.from(text, 'latin1')), fn); return r && Buffer.from(r).toString('latin1'); };
  const up = (_f, b) => b.map((c) => c + 1);
  equal(run('BT /F1 12 Tf (AB) Tj ET', up), 'BT /F1 12 Tf <4243> Tj ET');
  equal(run('/F1 9 Tf [<41> -20.5 (B\\)\\101)] TJ % (kein Text) Tj\n', up), '/F1 9 Tf [<42> -20.5 <432A42>] TJ % (kein Text) Tj\n');
  const fonts = [];
  run('/A 1 Tf q /B 1 Tf (x) Tj Q (y) Tj 0 0 (z) " /P <</T (nein)>> BDC', (f, b) => { fonts.push(f + String.fromCharCode(...b)); return null; });
  equal(fonts, ['Bx', 'Ay', 'Az'], 'font follows q and Q; property lists are ignored');
  equal(run('BI /W 1 ID \u0000(A) Tj\u00ff EI /F 1 Tf (A) Tj', up), 'BI /W 1 ID \u0000(A) Tj\u00ff EI /F 1 Tf <42> Tj', 'inline image data is skipped');
  equal([winAnsi('ä'), winAnsi('€'), winAnsi('α'), winAnsi('\u0081'), winAnsi('ab')], [0xe4, 0x80, -1, -1, -1]);
  equal(['A', 'ä', 'fi', '\u4e2d', '\u{1f600}', '€'].map((u) => glyphName(u, null, 0)), ['A', 'adieresis', 'f_i', 'uni4E2D', 'u1F600', 'Euro']);
  const map = parseToUnicode(Buffer.from('2 beginbfchar\n<01> <0041>\n<02> <D83DDE00>\nendbfchar 2 beginbfrange <10> <12> <0061> <20> <21> [<0078> <0079007A>] endbfrange'));
  equal([map[1], map[2], map[0x11], map[0x12], map[0x20], map[0x21], map[3]], ['A', '\u{1f600}', 'b', 'c', 'x', 'yz', null]);
}

async function type3() {
  ok(!codesOnly(await load(fixture('type3_synthetic.pdf'))).includes('Aä'), 'fixture is really garbled for code-only readers');
  const ready = out('type3.pdf');
  await prepare(fixture('type3_synthetic.pdf'), ready, { title: 'Type3.mht', creator: 'Test' }, report);
  const doc = await load(ready), codes = codesOnly(doc);
  ok(codes.includes('Aä') && codes.includes('€') && codes.includes('BA'), 'real characters in the raw codes, also inside a form');
  const [text] = (await textOf(ready)).map((p) => p.replace(/\s+/g, ' '));
  for (const part of ['Aäα', '€fi', 'Helvetica ABC', 'BA']) ok(text.includes(part), `text contains ${part}`);
  const font = get(get(doc.getPage(0).node.Resources(), 'Font'), 'F1');
  const names = get(get(font, 'Encoding'), 'Differences').asArray().filter((o) => o instanceof PDFName).map(nameOf);
  for (const n of ['A', 'adieresis', 'alpha', 'A.alt1', 'space', 'Euro', 'f_i', 'B']) ok(names.includes(n), `glyph name ${n}`);
  const first = num(get(font, 'FirstChar')), width = (c) => num(get(font, 'Widths').lookup(c - first));
  equal([width(0x41), width(0xe4), width(0x80)], [500, 510, 560], 'widths move with their glyphs');
  ok(get(get(font, 'CharProcs'), 'adieresis') instanceof PDFStream, 'glyph drawing reachable under the new name');
  const twice = out('type3-twice.pdf');
  await prepare(ready, twice, { title: 'Type3.mht', creator: 'Test' }, report);
  equal(codesOnly(await load(twice)), codes, 're-encoding twice changes nothing');

  ok(!codesOnly(await load(fixture('webview_type3_sample.pdf'))).includes('Muster'), 'sample is garbled for code-only readers');
  const web = out('web.pdf');
  await prepare(fixture('webview_type3_sample.pdf'), web, { title: 'Beispiel', creator: 'Test' }, report);
  const webCodes = codesOnly(await load(web));
  for (const part of ['Dies ist ein Muster.', 'Welche Figur gehört hierher?', 'FIGUREN UND FARBEN · TEST 15', 'Rang 1 / 5']) ok(webCodes.includes(part), `raw codes contain ${part}`);
}

async function simple(name, texts, link) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of texts) { const p = doc.addPage([300, 400]); if (text) p.drawText(text, { x: 20, y: 350, size: 14, font }); }
  if (link) {                                                            // like Chromium: link by name, names in the catalog
    doc.catalog.set(N('Dests'), doc.context.obj({ ziel: [doc.getPage(texts.length - 1).ref, 'XYZ', 0, 400, 0] }));
    doc.getPage(0).node.set(N('Annots'), doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], Dest: 'ziel' }))]));
  }
  fs.writeFileSync(out(name), await doc.save({ useObjectStreams: false }));
  await prepare(out(name), out(`ready-${name}`), { title: name, creator: 'MHT → PDF' }, report);
  return out(`ready-${name}`);
}

async function merging() {
  warnings.length = 0;
  const sources = [await simple('a.pdf', ['Erste Größe', 'Zweite Seite'], true), await simple('b.pdf', ['Andere Datei', 'Ihr Ende'], true), out('type3.pdf'), out('web.pdf')];
  equal(warnings, [], 'no warnings for real text');
  const names = ['01_Überblick.mht', '02_Артикул 中文.mhtml', 'c.mht', 'd.mht'], merged = out('merged.pdf');
  equal(await merge(sources, names, merged, { title: 'Sammlung ü', creator: 'MHT → PDF' }, report), 6, 'page count');
  const { doc, close } = await openWithPdfjs(fs.readFileSync(merged));
  equal(doc.numPages, 6);
  const outline = await doc.getOutline();
  equal(outline.map((o) => o.title), names, 'one bookmark per file');
  const target = async (dest) => (await doc.getPageIndex(dest[0])) + 1;
  equal(await Promise.all(outline.map((o) => target(o.dest))), [1, 3, 5, 6], 'bookmarks lead to the first pages');
  const links = await Promise.all([1, 3].map(async (n) => target((await (await doc.getPage(n)).getAnnotations())[0].dest)));
  equal(links, [2, 4], 'links inside each document keep their own target');
  const { info } = await doc.getMetadata();
  equal([info.Title, info.Creator], ['Sammlung ü', 'MHT → PDF']);
  await close();
  const text = await textOf(merged);
  ok(text[0].includes('Erste Größe') && text[3].includes('Ihr Ende') && text[5].includes('Muster'), 'text of all sources');
  equal(MergeWriter.verify(merged), 6);
  const damaged = fs.readFileSync(merged); damaged.copyWithin(200, 230, 5000);
  fs.writeFileSync(out('damaged.pdf'), damaged); equal(MergeWriter.verify(out('damaged.pdf')), 0, 'damage is noticed');

  warnings.length = 0; await simple('empty.pdf', ['']);
  equal(warnings.length, 1, 'page without text is reported');
}

(async () => {
  scanner(); await type3(); await merging();
  fs.rmSync(temp, { recursive: true, force: true });
  done('PDF');
})().catch((e) => { console.error(e); process.exit(1); });
