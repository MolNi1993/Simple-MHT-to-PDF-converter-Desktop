'use strict';
/**
 * Re-encodes the Type 3 fonts written by Chromium / Skia.
 *
 * Skia embeds variable fonts, OpenType/CFF fonts (for example most CJK fonts) and colour emoji as
 * Type 3 fonts. It stores glyph IDs as single-byte character codes ("M" becomes code 0x32 = "2")
 * and names the glyphs /g30, /g4A … Only the ToUnicode CMap knows the real characters. Several
 * readers, notably the reflow ("Reading Mode") of Xodo, ignore ToUnicode for Type 3 fonts and show
 * the raw codes, which looks like a shifted alphabet.
 *
 * This module rewrites every used Type 3 font so that
 *  1. the character code equals the Windows-1252 (WinAnsi) code of the real character wherever possible,
 *  2. every glyph carries its standard Adobe Glyph List name (A, adieresis, uni03B1 …),
 *  3. a fresh ToUnicode CMap describes the new codes,
 * and rewrites the text-showing operators in page, form, pattern, soft-mask and annotation streams
 * accordingly. Glyph drawings, widths and positions stay unchanged, so the visual result is identical.
 */
const { PDFName, PDFDict, PDFArray, PDFRef, PDFStream, PDFNumber } = require('pdf-lib');
const { N, get, nameOf, num, decode, flateStream, pageContent } = require('./objects');
const { mapText } = require('./content');
const { t } = require('../shared/core');
const GLYPH_NAMES = require('./glyphnames.json');

/** WinAnsi code → character, without the five undefined codes. */
const WIN_ANSI = new Map();
{
  const decoder = new TextDecoder('windows-1252');
  for (let c = 0x20; c < 256; c++) if (![0x81, 0x8d, 0x8f, 0x90, 0x9d].includes(c)) WIN_ANSI.set(decoder.decode(Uint8Array.of(c)), c);
}
const winAnsi = (u) => (u != null && WIN_ANSI.has(u) ? WIN_ANSI.get(u) : -1);

const hex = (v, digits) => v.toString(16).toUpperCase().padStart(digits, '0');

/** Adobe Glyph List name for the given text, e.g. "A", "adieresis", "uni03B1", "f_i". */
function glyphName(u, oldName, oldCode) {
  if (u == null) return oldName && /^glyph[0-9A-F]{2}(\.alt\d+)?$/.test(oldName) ? oldName.replace(/\.alt\d+$/, '') : `glyph${hex(oldCode, 2)}`;
  return [...u].map((ch) => {
    const cp = ch.codePointAt(0);
    return GLYPH_NAMES[hex(cp, 4)] || (cp <= 0xffff ? `uni${hex(cp, 4)}` : `u${hex(cp, 1)}`);
  }).join('_');
}

const utf16Hex = (s) => { let out = ''; for (let i = 0; i < s.length; i++) out += hex(s.charCodeAt(i), 4); return out; };
const fromUtf16Hex = (h) => { let out = ''; for (let i = 0; i + 4 <= h.length; i += 4) out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return out; };

/** Reads bfchar and bfrange sections of a ToUnicode CMap for single-byte codes. */
function parseToUnicode(bytes) {
  const text = Buffer.from(bytes).toString('latin1');
  const map = new Array(256).fill(null);
  const put = (c, u) => { if (c >= 0 && c < 256 && u) map[c] = u; };
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, c, u] of body.matchAll(/<\s*([0-9A-Fa-f]+)\s*>\s*<([0-9A-Fa-f\s]*)>/g)) put(parseInt(c, 16), fromUtf16Hex(u.replace(/\s/g, '')));
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of body.matchAll(/<\s*([0-9A-Fa-f]+)\s*>\s*<\s*([0-9A-Fa-f]+)\s*>\s*(?:<([0-9A-Fa-f\s]*)>|\[([^\]]*)\])/g)) {
      const from = parseInt(m[1], 16), to = Math.min(255, parseInt(m[2], 16));
      if (m[4] !== undefined) {
        [...m[4].matchAll(/<([0-9A-Fa-f\s]*)>/g)].forEach(([, u], i) => { if (from + i <= to) put(from + i, fromUtf16Hex(u.replace(/\s/g, ''))); });
      } else {
        const base = fromUtf16Hex(m[3].replace(/\s/g, ''));
        for (let c = from; c <= to && base; c++) put(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - from));
      }
    }
  }
  return map;
}

class Result {
  constructor() { this.fonts = this.glyphs = this.streams = this.nonWinAnsi = this.unmapped = 0; this.notes = []; }
  toString() {
    return `${this.fonts}${t(' Type-3-Schrift(en), ', ' Type 3 font(s), ')}${this.glyphs}${t(' Glyphen neu codiert, ', ' glyphs re-encoded, ')}${this.streams}${t(' Inhaltsströme umgeschrieben', ' content streams rewritten')}`
      + (this.nonWinAnsi ? `, ${this.nonWinAnsi}${t(' Zeichen außerhalb WinAnsi (Unicode-Glyphnamen)', ' characters outside WinAnsi (Unicode glyph names)')}` : '')
      + (this.unmapped ? `, ${this.unmapped}${t(' Glyphen ohne Unicode-Zuordnung', ' glyphs without Unicode mapping')}` : '');
  }
}

function apply(doc) {
  const result = new Result();
  const plans = new Map();                                 // font dictionary → plan
  walk(doc, (font, bytes) => {
    let plan = plans.get(font);
    if (!plan) plans.set(font, plan = { used: new Uint8Array(256), map: Uint8Array.from({ length: 256 }, (_, i) => i), active: false });
    for (const b of bytes) plan.used[b] = 1;
    return null;
  }, null);
  for (const [font, plan] of plans) build(doc, font, plan, result);
  if ([...plans.values()].some((p) => p.active)) {
    walk(doc, (font, bytes) => {
      const plan = plans.get(font);
      return plan && plan.active ? bytes.map((b) => plan.map[b]) : null;
    }, result);
  }
  return result;
}

/** Visits the Type 3 text of all content streams; with a result object, changed streams are written back. */
function walk(doc, visit, result) {
  const visited = new Set();
  const ctx = doc.context;
  const scan = (bytes, resources) => {
    const known = new Map();                                // font name → dictionary, or null for other font types
    const type3 = (name) => {
      if (!known.has(name)) { const f = get(get(resources, 'Font'), name); known.set(name, f instanceof PDFDict && nameOf(get(f, 'Subtype')) === 'Type3' ? f : null); }
      return known.get(name);
    };
    return mapText(bytes, (name, str) => { const font = type3(name); return font && visit(font, str); });
  };
  const write = (bytes, dict) => { result.streams++; return flateStream(ctx, bytes, dict); };
  /** Forms, tiling patterns and soft masks have content streams of their own. */
  const stream = (ref, fallback) => {
    const s = ctx.lookup(ref);
    if (!(s instanceof PDFStream) || visited.has(ref)) return;
    visited.add(ref);
    const own = get(s.dict, 'Resources');
    const resources = own instanceof PDFDict ? own : fallback;
    const changed = scan(decode(s), resources);
    if (changed && result && ref instanceof PDFRef) ctx.assign(ref, write(changed, s.dict));
    children(resources);
  };
  const seenResources = new Set();
  const children = (resources) => {
    if (!(resources instanceof PDFDict) || seenResources.has(resources)) return;
    seenResources.add(resources);
    const each = (key, fn) => { const d = get(resources, key); if (d instanceof PDFDict) for (const [, v] of d.entries()) fn(v, ctx.lookup(v)); };
    each('XObject', (ref, o) => { if (o instanceof PDFStream && nameOf(get(o.dict, 'Subtype')) === 'Form') stream(ref, resources); });
    each('Pattern', (ref, o) => { if (o instanceof PDFStream && num(get(o.dict, 'PatternType')) === 1) stream(ref, resources); });
    each('ExtGState', (ref, o) => { const mask = get(o, 'SMask'); if (mask instanceof PDFDict && mask.get(N('G'))) stream(mask.get(N('G')), resources); });
  };
  for (const page of doc.getPages()) {
    const resources = page.node.Resources();
    const changed = scan(pageContent(page), resources);
    if (changed && result) page.node.set(N('Contents'), ctx.register(write(changed)));
    children(resources);
    const annots = page.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const ap = get(annots.lookup(i), 'AP');
      if (!(ap instanceof PDFDict)) continue;
      for (const [, v] of ap.entries()) {
        const o = ctx.lookup(v);
        if (o instanceof PDFStream) stream(v, resources);
        else if (o instanceof PDFDict) for (const [, sub] of o.entries()) stream(sub, resources);
      }
    }
  }
}

function build(doc, font, plan, result) {
  const tu = get(font, 'ToUnicode');
  if (!(tu instanceof PDFStream)) { result.notes.push(t('Type-3-Schrift ohne ToUnicode bleibt unverändert', 'Type 3 font without ToUnicode left unchanged')); return; }
  const encoding = get(font, 'Encoding'), charProcs = get(font, 'CharProcs');
  if (!(encoding instanceof PDFDict) || !(charProcs instanceof PDFDict)) { result.notes.push(t('Type-3-Schrift ohne Encoding/CharProcs bleibt unverändert', 'Type 3 font without Encoding/CharProcs left unchanged')); return; }
  const unicode = parseToUnicode(decode(tu));

  const oldNames = new Array(256).fill(null);
  const diffs = get(encoding, 'Differences');
  if (diffs instanceof PDFArray) {
    let code = 0;
    for (let i = 0; i < diffs.size(); i++) {
      const d = diffs.lookup(i);
      if (d instanceof PDFNumber) code = d.asNumber();
      else if (d instanceof PDFName) { if (code >= 0 && code < 256) oldNames[code] = d; code++; }
    }
  }
  const oldWidths = new Array(256).fill(0);
  const first = num(get(font, 'FirstChar'));
  const w = get(font, 'Widths');
  if (w instanceof PDFArray) for (let i = 0; i < w.size(); i++) if (first + i >= 0 && first + i < 256) oldWidths[first + i] = num(w.lookup(i));

  const newCode = new Array(256).fill(-1), taken = new Array(256).fill(false), preferred = unicode.map(winAnsi);
  const count = (u) => { if (u == null) result.unmapped++; else result.nonWinAnsi++; };
  // Pass 1a: glyphs already on their WinAnsi code stay there (keeps the fix idempotent).
  for (let c = 0; c < 256; c++) if (plan.used[c] && preferred[c] === c) { newCode[c] = c; taken[c] = true; }
  // Pass 1b: other real characters go to their WinAnsi code.
  for (let c = 0; c < 256; c++) if (plan.used[c] && newCode[c] < 0 && preferred[c] >= 0 && !taken[preferred[c]]) { newCode[c] = preferred[c]; taken[preferred[c]] = true; }
  // Pass 2: everything else to a free code. Control codes first, so code-only readers ignore them.
  const pool = [];
  for (let c = 1; c < 32; c++) pool.push(c);
  pool.push(0x81, 0x8d, 0x8f, 0x90, 0x9d, 0x7f);
  const controls = new Set(pool);
  for (let c = 32; c < 256; c++) if (!controls.has(c)) pool.push(c);
  pool.push(0);
  let next = 0;
  for (let c = 0; c < 256; c++) {
    if (!plan.used[c] || newCode[c] >= 0) continue;
    if (controls.has(c) && preferred[c] < 0 && !taken[c]) { newCode[c] = c; taken[c] = true; count(unicode[c]); continue; }
    while (next < pool.length && taken[pool[next]]) next++;
    if (next >= pool.length) { result.notes.push(t('Zu viele Glyphen in einer Type-3-Schrift', 'Too many glyphs in one Type 3 font')); return; }
    newCode[c] = pool[next]; taken[pool[next++]] = true;
    count(unicode[c]);
  }

  const ctx = doc.context;
  const names = new Set(), newNames = new Array(256).fill(null), newWidths = new Array(256).fill(0), newUnicode = new Array(256).fill(null);
  const procs = ctx.obj({});
  let min = 255, max = 0, glyphs = 0;
  for (let c = 0; c < 256; c++) {
    if (!plan.used[c]) continue;
    const n = newCode[c];
    const base = glyphName(unicode[c], oldNames[c] && oldNames[c].decodeText(), c);
    let name = base;
    for (let k = 1; names.has(name); k++) name = `${base}.alt${k}`;
    names.add(name);
    newNames[n] = name; newWidths[n] = oldWidths[c]; newUnicode[n] = unicode[c];
    const proc = oldNames[c] && charProcs.get(oldNames[c]);
    if (proc) procs.set(N(name), proc);
    plan.map[c] = n;
    min = Math.min(min, n); max = Math.max(max, n); glyphs++;
  }
  if (!glyphs) return;

  const differences = [];
  for (let n = 0, expected = -2; n < 256; n++) {
    if (newNames[n] == null) continue;
    if (n !== expected) differences.push(n);
    differences.push(N(newNames[n]));
    expected = n + 1;
  }
  const lines = [];
  for (let n = 0; n < 256; n++) if (newUnicode[n] != null) lines.push(`<${hex(n, 2)}> <${utf16Hex(newUnicode[n])}>`);
  let cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n'
    + '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n'
    + '1 begincodespacerange\n<00> <FF>\nendcodespacerange\n';
  for (let i = 0; i < lines.length; i += 100) {
    const block = lines.slice(i, i + 100);
    cmap += `${block.length} beginbfchar\n${block.join('\n')}\nendbfchar\n`;
  }
  cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';

  font.set(N('Encoding'), ctx.obj({ Type: 'Encoding', Differences: differences }));
  font.set(N('CharProcs'), procs);
  font.set(N('FirstChar'), PDFNumber.of(min));
  font.set(N('LastChar'), PDFNumber.of(max));
  font.set(N('Widths'), ctx.obj(newWidths.slice(min, max + 1)));
  font.set(N('ToUnicode'), ctx.register(flateStream(ctx, cmap)));
  plan.active = true;
  result.fonts++;
  result.glyphs += glyphs;
}

module.exports = { apply, winAnsi, glyphName, parseToUnicode };
