'use strict';
/**
 * Minimal scanner for PDF content streams. It finds text-showing operators and the font that is
 * active for them, and can replace the string operands in place. Everything else in the stream is
 * copied byte for byte, so drawings, positions and spacing stay exactly as they were.
 */
const WS = new Uint8Array(256); for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
const DELIM = new Uint8Array(256); for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;
const hexVal = (c) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);

function* tokens(b) {
  let i = 0;
  const n = b.length;
  while (i < n) {
    const c = b[i];
    if (WS[c]) { i++; continue; }
    if (c === 0x25) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; }   // comment
    const start = i;
    if (c === 0x28) {                                                                 // (literal string)
      const out = [];
      let depth = 1; i++;
      while (i < n && depth > 0) {
        const d = b[i++];
        if (d === 0x5c) {
          const e = b[i++];
          if (e === 0x6e) out.push(10); else if (e === 0x72) out.push(13); else if (e === 0x74) out.push(9);
          else if (e === 0x62) out.push(8); else if (e === 0x66) out.push(12);
          else if (e >= 48 && e <= 55) {
            let v = e - 48;
            for (let k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + b[i++] - 48;
            out.push(v & 255);
          } else if (e === 13) { if (b[i] === 10) i++; } else if (e !== 10 && e !== undefined) out.push(e);
        } else if (d === 0x28) { depth++; out.push(d); } else if (d === 0x29) { if (--depth > 0) out.push(d); }
        else if (d === 13) { if (b[i] === 10) i++; out.push(10); } else out.push(d);
      }
      yield { type: 'string', start, end: i, bytes: Uint8Array.from(out) };
    } else if (c === 0x3c && b[i + 1] !== 0x3c) {                                     // <hex string>
      const out = [];
      let hi = -1; i++;
      while (i < n && b[i] !== 0x3e) {
        const v = hexVal(b[i++]);
        if (v < 0) continue;
        if (hi < 0) hi = v; else { out.push(hi * 16 + v); hi = -1; }
      }
      i++;
      if (hi >= 0) out.push(hi * 16);
      yield { type: 'string', start, end: i, bytes: Uint8Array.from(out) };
    } else if (c === 0x2f) {                                                          // /Name
      i++;
      while (i < n && !WS[b[i]] && !DELIM[b[i]]) i++;
      yield { type: 'name', start, end: i, text: String.fromCharCode(...b.subarray(start + 1, i)) };
    } else if (DELIM[c]) {
      i += (c === 0x3c && b[i + 1] === 0x3c) || (c === 0x3e && b[i + 1] === 0x3e) ? 2 : 1;
      yield { type: 'delimiter', start, end: i };
    } else {
      while (i < n && !WS[b[i]] && !DELIM[b[i]]) i++;
      if (c < 0x3a && c !== 0x22 && c !== 0x27) continue;                              // number: starts with a digit, sign or point
      const text = String.fromCharCode(...b.subarray(start, i));
      if (text === 'ID') {                                                            // inline image: skip the binary data
        i++;
        while (i < n && !(b[i] === 0x45 && b[i + 1] === 0x49 && WS[b[i - 1]] && (i + 2 >= n || WS[b[i + 2]]))) i++;
      }
      yield { type: 'operator', start, end: i, text };
    }
  }
}

const SHOW = new Set(['Tj', 'TJ', "'", '"']);

/**
 * Calls visit(fontName, bytes) for every string that is shown. When visit returns bytes, they
 * replace the string. Returns the new stream, or null when nothing was replaced.
 */
function mapText(b, visit) {
  const stack = [];
  const parts = [];
  let font = null, strings = [], name = null, copied = 0;
  for (const tok of tokens(b)) {
    if (tok.type === 'string') strings.push(tok);
    else if (tok.type === 'name') name = tok.text;
    else if (tok.type === 'operator') {
      if (tok.text === 'q') stack.push(font);
      else if (tok.text === 'Q') { if (stack.length) font = stack.pop(); }
      else if (tok.text === 'Tf') font = name;
      else if (SHOW.has(tok.text) && font !== null) {
        for (const s of strings) {
          const out = visit(font, s.bytes);
          if (!out) continue;
          parts.push(b.subarray(copied, s.start), Buffer.from(`<${Buffer.from(out.buffer, out.byteOffset, out.length).toString('hex').toUpperCase()}>`, 'latin1'));
          copied = s.end;
        }
      }
      strings = []; name = null;
    }
  }
  if (!parts.length) return null;
  parts.push(b.subarray(copied));
  return new Uint8Array(Buffer.concat(parts));
}

module.exports = { tokens, mapText };
