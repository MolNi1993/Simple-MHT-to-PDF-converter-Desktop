'use strict';
/** Small helpers around the object model of pdf-lib. */
const zlib = require('zlib');
const { PDFName, PDFDict, PDFArray, PDFRef, PDFStream, PDFRawStream, PDFNumber, decodePDFRawStream } = require('pdf-lib');

const N = (s) => PDFName.of(s);
const get = (dict, key) => (dict instanceof PDFDict ? dict.lookup(N(key)) : undefined);
const nameOf = (o) => (o instanceof PDFName ? o.decodeText() : null);
const num = (o) => (o instanceof PDFNumber ? o.asNumber() : 0);

function decode(stream) {
  if (stream instanceof PDFRawStream && nameOf(get(stream.dict, 'Filter')) === 'FlateDecode' && !stream.dict.has(N('DecodeParms'))) {
    try { return new Uint8Array(zlib.inflateSync(stream.contents)); } catch { /* let pdf-lib try, it tolerates damaged data */ }
  }
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  if (stream instanceof PDFStream) return stream.getContents();
  return new Uint8Array(0);
}

/** A compressed stream; entries of an earlier dictionary other than length and filter are kept. */
function flateStream(ctx, contents, dict) {
  const s = ctx.stream(new Uint8Array(zlib.deflateSync(contents)), { Filter: 'FlateDecode' });
  if (dict) for (const [k, v] of dict.entries()) if (!['/Length', '/Filter', '/DecodeParms'].includes(k.asString())) s.dict.set(k, v);
  return s;
}

/** All decoded content of a page; several streams are joined with a line break. */
function pageContent(page) {
  const c = page.node.lookup(N('Contents'));
  if (c instanceof PDFArray) {
    const list = [];
    for (let i = 0; i < c.size(); i++) { list.push(decode(c.lookup(i)), Uint8Array.of(10)); }
    return new Uint8Array(Buffer.concat(list));
  }
  return decode(c);
}

/** Removes objects that nothing refers to any more. */
function collectGarbage(doc) {
  const ctx = doc.context;
  const seen = new Set();
  const queue = [ctx.trailerInfo.Root, ctx.trailerInfo.Info].filter(Boolean);
  while (queue.length) {
    const o = queue.pop();
    if (o instanceof PDFRef) {
      if (seen.has(o)) continue;                          // PDFRef instances are unique per object number
      seen.add(o);
      const target = ctx.lookup(o);
      if (target) queue.push(target);
    } else if (o instanceof PDFArray) for (const v of o.asArray()) queue.push(v);
    else if (o instanceof PDFDict) for (const [, v] of o.entries()) queue.push(v);
    else if (o instanceof PDFStream) queue.push(o.dict);
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
}

module.exports = { N, get, nameOf, num, decode, flateStream, pageContent, collectGarbage };
