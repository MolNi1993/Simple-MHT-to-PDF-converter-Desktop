'use strict';
/**
 * Two repairs for archives that Chromium would show incompletely or not at all.
 *
 * 1. Line ends: Chromium reports "Malformed multipart archive" when the lines end with LF instead
 *    of CR LF, which happens when an archive went through a text tool. LF becomes CR LF again.
 *
 * 2. Local addresses: archives saved by Word, or from a page on disk, identify their parts with file:
 *    addresses. Chromium refuses to load them ("Not allowed to load local resource") although they
 *    are inside the archive. Exactly these addresses are renamed to https://mht.invalid/…, a name
 *    that cannot exist on the network.
 *
 * All other archives are left alone.
 */
const HOST = 'https://mht.invalid/';

const EOL = /\r?\n/;
const unfold = (head) => head.replace(/\r?\n[ \t]+/g, ' ');
const header = (head, name) => (new RegExp(`^${name}:[ \\t]*(.*)$`, 'im').exec(unfold(head)) || [])[1]?.trim() ?? '';
const renamed = (url) => HOST + url.replace(/^file:\/*/i, '');

function split(text) {
  const m = /\r?\n\r?\n/.exec(text);
  return m ? { head: text.slice(0, m.index), gap: m[0], body: text.slice(m.index + m[0].length) } : { head: text, gap: '', body: '' };
}
function decodeBody(body, encoding) {
  if (encoding === 'base64') return Buffer.from(body, 'base64').toString('latin1');
  if (encoding === 'quoted-printable') return body.replace(/=[ \t]*\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return body;
}

/** Takes and returns the bytes of an MHT file; returns the same buffer when nothing has to be changed. */
function repair(buffer) {
  let fixed = buffer;
  const head = buffer.subarray(0, 4096).toString('latin1');
  if (head.includes('\n') && !head.includes('\r\n')) fixed = Buffer.from(buffer.toString('latin1').replace(/\r?\n/g, '\r\n'), 'latin1');
  return renameLocalParts(fixed) || fixed;
}

/** Returns null when the archive has no file: addresses. */
function renameLocalParts(buffer) {
  const text = buffer.toString('latin1');                       // one character per byte, so nothing gets lost
  if (!/^Content-Location:\s*file:/im.test(text)) return null;
  const top = split(text);
  const boundary = (/boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(unfold(top.head)) || []).slice(1).find(Boolean);
  if (!boundary) return null;
  const pieces = text.split(`--${boundary}`);
  if (pieces.length < 3) return null;
  const parts = pieces.slice(1).map((raw) => {
    if (raw.startsWith('--')) return { raw };                   // end marker
    const lead = (/^[ \t]*\r?\n/.exec(raw) || [''])[0];
    return { raw, lead, ...split(raw.slice(lead.length)) };
  });
  const locations = new Set(parts.filter((p) => p.head).map((p) => header(p.head, 'Content-Location')).filter((l) => /^file:/i.test(l)));
  if (!locations.size) return null;
  for (const p of parts) {
    if (!p.head) continue;
    let { head, body } = p;
    const location = header(head, 'Content-Location');
    if (locations.has(location)) head = head.replace(/^Content-Location:[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/im, () => `Content-Location: ${renamed(location)}`);
    if (/^text\/(?:html|css)|^application\/xhtml/i.test(header(head, 'Content-Type'))) {
      const content = decodeBody(body, header(head, 'Content-Transfer-Encoding').toLowerCase());
      const replaced = content.replace(/file:\/\/[^\s"'<>()]+/gi, (url) => {
        const [address, fragment] = url.split(/(?=#)/);
        return locations.has(address) || locations.has(address.replace(/&amp;/g, '&')) ? renamed(address) + (fragment || '') : url;
      });
      if (replaced !== content) {
        head = head.replace(/^Content-Transfer-Encoding:[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/im, '').split(EOL).filter(Boolean).join('\r\n') + '\r\nContent-Transfer-Encoding: base64';
        body = Buffer.from(replaced, 'latin1').toString('base64').replace(/.{76}/g, '$&\r\n') + '\r\n';
      }
    }
    p.raw = p.lead + head.replace(/\r?$/, '') + (p.gap || '\r\n\r\n') + body;
  }
  return Buffer.from([pieces[0], ...parts.map((p) => p.raw)].join(`--${boundary}`), 'latin1');
}

module.exports = { repair, renameLocalParts, HOST };
