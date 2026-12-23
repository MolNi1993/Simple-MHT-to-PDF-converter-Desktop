'use strict';
/** Writes several pdf-lib documents into one PDF file, object by object. */
const fs = require('fs');
const { PDFDict, PDFArray, PDFRef, PDFStream, PDFHexString, PDFString, PDFPageLeaf } = require('pdf-lib');
const { N, get, nameOf } = require('./objects');

const FLUSH_AT = 4 * 1024 * 1024;
const INHERITED = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];

class MergeWriter {
  constructor(file) {
    this.fd = fs.openSync(file, 'w');
    this.position = 0;
    this.offsets = [];                  // byte offset per object number
    this.chunks = []; this.buffered = 0;
    this.pages = [];                    // object numbers of all pages
    this.bookmarks = [];                // {title, page}
    this.raw(Buffer.from('%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n', 'latin1'));
    this.catalog = this.reserve();
    this.pageTree = this.reserve();
  }
  reserve() { this.offsets.push(null); return this.offsets.length; }
  raw(buffer) {
    this.chunks.push(buffer); this.buffered += buffer.length; this.position += buffer.length;
    if (this.buffered >= FLUSH_AT) this.flush();
  }
  flush() {
    if (!this.buffered) return;
    const data = Buffer.concat(this.chunks);
    let done = 0;
    while (done < data.length) done += fs.writeSync(this.fd, data, done, data.length - done);
    this.chunks = []; this.buffered = 0;
  }
  object(number, body) {
    this.offsets[number - 1] = this.position;
    this.raw(Buffer.from(`${number} 0 obj\n`, 'latin1'));
    this.raw(typeof body === 'string' ? Buffer.from(body, 'latin1') : body);
    this.raw(Buffer.from('\nendobj\n', 'latin1'));
  }
  static bytes(object) { const b = Buffer.alloc(object.sizeInBytes()); object.copyBytesInto(b, 0); return b; }

  append(doc, bookmark) {
    const ctx = doc.context;
    const pageNodes = doc.getPages().map((p) => p.node);
    const pageRefs = doc.getPages().map((p) => p.ref);
    const skip = new Set([ctx.trailerInfo.Root, ctx.trailerInfo.Info].filter(Boolean));
    // The old page tree is replaced by one flat tree; attributes inherited from it move into the pages.
    for (const node of pageNodes) for (const key of INHERITED) {
      if (!node.get(N(key))) { const v = node.getInheritableAttribute(N(key)); if (v) node.set(N(key), v); }
    }
    const objects = ctx.enumerateIndirectObjects().filter(([ref, o]) => !skip.has(ref) && !(o instanceof PDFDict && nameOf(get(o, 'Type')) === 'Pages'));
    const numbers = new Map();
    for (const [ref] of objects) numbers.set(ref, this.reserve());
    const tree = PDFRef.of(this.pageTree);
    const map = (o) => {                                                      // renumbers references in place
      if (o instanceof PDFRef) { const n = numbers.get(o); return n ? PDFRef.of(n) : undefined; }
      if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = map(o.get(i)); o.set(i, v === undefined ? ctx.obj(null) : v); }
      else if (o instanceof PDFDict) for (const [k, v] of o.entries()) { const m = map(v); if (m === undefined) o.delete(k); else o.set(k, m); }
      else if (o instanceof PDFStream) map(o.dict);
      return o;
    };
    for (const [ref, o] of objects) {
      const isPage = o instanceof PDFPageLeaf;
      if (isPage) o.delete(N('Parent'));
      map(o);
      if (isPage) o.set(N('Parent'), tree);
      this.object(numbers.get(ref), MergeWriter.bytes(o));
    }
    this.bookmarks.push({ title: bookmark, page: numbers.get(pageRefs[0]) });
    for (const ref of pageRefs) this.pages.push(numbers.get(ref));
  }

  finish({ title, creator, producer }) {
    const text = (s) => PDFHexString.fromText(s).toString();
    const outline = this.reserve();
    const items = this.bookmarks.map(() => this.reserve());
    this.bookmarks.forEach((b, i) => this.object(items[i],
      `<< /Title ${text(b.title)} /Parent ${outline} 0 R${i ? ` /Prev ${items[i - 1]} 0 R` : ''}${i + 1 < items.length ? ` /Next ${items[i + 1]} 0 R` : ''} /Dest [ ${b.page} 0 R /Fit ] >>`));
    this.object(outline, `<< /Type /Outlines /First ${items[0]} 0 R /Last ${items.at(-1)} 0 R /Count ${items.length} >>`);
    this.object(this.pageTree, `<< /Type /Pages /Count ${this.pages.length} /Kids [ ${this.pages.map((n) => `${n} 0 R`).join(' ')} ] >>`);
    this.object(this.catalog, `<< /Type /Catalog /Pages ${this.pageTree} 0 R /Outlines ${outline} 0 R /PageMode /UseOutlines /Lang (und) /ViewerPreferences << /DisplayDocTitle true >> >>`);
    const info = this.reserve();
    const now = PDFString.fromDate(new Date()).toString();
    this.object(info, `<< /Title ${text(title)} /Creator ${text(creator)} /Producer ${text(producer)} /CreationDate ${now} /ModDate ${now} >>`);
    const start = this.position;
    const size = this.offsets.length + 1;
    let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
    for (const offset of this.offsets) xref += offset === null ? '0000000000 00000 f \n' : `${String(offset).padStart(10, '0')} 00000 n \n`;
    this.raw(Buffer.from(`${xref}trailer\n<< /Size ${size} /Root ${this.catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'latin1'));
    this.flush();
    fs.fsyncSync(this.fd);
  }
  close() { if (this.fd !== null) { fs.closeSync(this.fd); this.fd = null; } }

  /** Re-reads the file: every cross-reference entry must point to its object. Returns the page count. */
  static verify(file) {
    const fd = fs.openSync(file, 'r');
    try {
      const { size } = fs.fstatSync(fd);
      const read = (at, length) => { const b = Buffer.alloc(Math.max(0, Math.min(length, size - at))); fs.readSync(fd, b, 0, b.length, at); return b.toString('latin1'); };
      const start = Number((/startxref\s+(\d+)\s+%%EOF\s*$/.exec(read(Math.max(0, size - 64), 64)) || [])[1]);
      if (!start) return 0;
      const table = read(start, size - start);
      const count = Number((/^xref\n0 (\d+)\n/.exec(table) || [])[1]);
      const lines = table.split('\n').slice(3, 2 + count);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i][17] !== 'n') continue;
        const head = `${i + 1} 0 obj\n`;
        if (read(Number(lines[i].slice(0, 10)), head.length) !== head) return 0;
      }
      return Number((/\/Type \/Pages \/Count (\d+)/.exec(read(Number(lines[1].slice(0, 10)), 80)) || [])[1]) || 0;
    } finally { fs.closeSync(fd); }
  }
}

module.exports = { MergeWriter };
