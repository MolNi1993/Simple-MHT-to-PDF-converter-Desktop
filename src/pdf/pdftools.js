'use strict';
/** Finishes the PDFs printed by Chromium. Embedded fonts and text are preserved; pages are never rasterized. */
const fs = require('fs');
const { PDFDocument, PDFDict, PDFArray, PDFName, PDFString, PDFHexString } = require('pdf-lib');
const { N, get, nameOf, collectGarbage } = require('./objects');
const type3fix = require('./type3fix');
const { MergeWriter } = require('./mergewriter');
const { t } = require('../shared/core');

const PRODUCER = 'Chromium (Skia/PDF) / pdf-lib';
const LOAD = { updateMetadata: false, throwOnInvalidObject: false };

/**
 * Turns named destinations of links ("jump to section") into direct page references. Names would
 * clash as soon as several documents are merged.
 */
function resolveNamedDestinations(doc) {
  const catalog = doc.catalog;
  const dests = get(catalog, 'Dests');
  const target = (o) => {
    const name = o instanceof PDFName ? o : o instanceof PDFString || o instanceof PDFHexString ? N(o.decodeText()) : null;
    if (!name || !(dests instanceof PDFDict)) return null;
    let d = dests.lookup(name);
    if (d instanceof PDFDict) d = get(d, 'D');
    return d instanceof PDFArray ? d : null;
  };
  let resolved = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const a = annots.lookup(i);
      if (!(a instanceof PDFDict)) continue;
      const holders = [[a, 'Dest']];
      const action = get(a, 'A');
      if (action instanceof PDFDict && nameOf(get(action, 'S')) === 'GoTo') holders.push([action, 'D']);
      for (const [dict, key] of holders) {
        const array = target(get(dict, key));
        if (array) { dict.set(N(key), array.clone(doc.context)); resolved++; }
      }
    }
  }
  if (dests) catalog.delete(N('Dests'));
  return resolved;
}

/** Text check with pdf.js, an implementation that is independent of the one that wrote the file. */
let pdfjsPromise = null;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      // Text extraction does not draw anything; these classes only have to exist.
      for (const name of ['DOMMatrix', 'Path2D', 'ImageData']) if (!globalThis[name]) globalThis[name] = class {};
      globalThis.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
      return import('pdfjs-dist/legacy/build/pdf.mjs');
    })();
  }
  return pdfjsPromise;
}
async function openWithPdfjs(bytes) {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(bytes), verbosity: 0, isEvalSupported: false, useSystemFonts: false, disableFontFace: true });
  return { doc: await task.promise, close: () => task.destroy() };
}

async function prepare(input, output, { title, creator }, report) {
  const doc = await PDFDocument.load(fs.readFileSync(input), LOAD);
  if (doc.getPageCount() === 0) throw new Error(t('PDF hat keine Seiten', 'PDF has no pages'));
  // Reading modes (e.g. Xodo): re-encode Type 3 fonts to real character codes and standard glyph names.
  const fix = type3fix.apply(doc);
  report.info(t('Schrift-Neucodierung: ', 'Font re-encoding: ') + fix);
  for (const note of fix.notes) report.warning(note);
  resolveNamedDestinations(doc);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setCreator(creator);
  doc.setProducer(PRODUCER);
  if (!get(doc.catalog, 'Lang')) doc.setLanguage('und');
  collectGarbage(doc);
  const bytes = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });

  const check = await openWithPdfjs(bytes);
  try {
    const pages = check.doc.numPages;
    if (pages !== doc.getPageCount()) throw new Error(t('PDF-Prüfung fehlgeschlagen', 'PDF check failed'));
    for (let i = 1; i <= pages; i++) {
      const page = await check.doc.getPage(i);
      const { items } = await page.getTextContent();
      if (!items.some((it) => it.str && it.str.trim())) report.warning(t('Seite ', 'Page ') + i + t(': kein auslesbarer Text; für Lesemodi wäre OCR nötig.', ': no extractable text; reading modes would need OCR.'));
      page.cleanup();
      report.page(i, pages);
    }
  } finally { await check.close(); }
  fs.writeFileSync(output, bytes);
}

/**
 * Joins prepared PDFs and adds one bookmark per source. Only one source is held in memory at a
 * time; the result is written to disk continuously, so large collections stay manageable.
 */
async function merge(sources, names, output, { title, creator }, report) {
  if (!sources.length) throw new Error(t('Keine erfolgreich konvertierten PDFs zum Zusammenfügen', 'No successfully converted PDFs to merge'));
  const writer = new MergeWriter(output);
  try {
    let pages = 0;
    for (let i = 0; i < sources.length; i++) {
      const doc = await PDFDocument.load(fs.readFileSync(sources[i]), LOAD);
      pages += doc.getPageCount();
      writer.append(doc, names[i]);
      report.page(i + 1, sources.length + 1);
    }
    writer.finish({ title, creator, producer: PRODUCER });
    if (MergeWriter.verify(output) !== pages) throw new Error(t('PDF-Prüfung fehlgeschlagen', 'PDF check failed'));
    report.page(sources.length + 1, sources.length + 1);
    return pages;
  } finally { writer.close(); }
}

module.exports = { prepare, merge, openWithPdfjs, resolveNamedDestinations, PRODUCER };
