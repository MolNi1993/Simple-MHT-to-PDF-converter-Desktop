'use strict';
/** Platform-independent naming, Markdown selection and progress calculations. */

let germanLogs = false;
/** Language of debug-log lines: German when the interface is German or Luxembourgish, otherwise English. */
const setGermanLogs = (on) => { germanLogs = !!on; };
const isGermanLogs = () => germanLogs;
const t = (german, english) => (germanLogs ? german : english);

const isMht = (name) => typeof name === 'string' && /\.mht(?:ml)?$/i.test(name);

const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i;

/** Output name for an input file or a chosen title, valid on the given platform. */
function pdfName(name, platform = process.platform) {
  let s = (name == null ? 'Document' : String(name)).replace(/\.mht(?:ml)?$/i, '');
  // eslint-disable-next-line no-control-regex
  s = s.replace(platform === 'win32' ? /[\u0000-\u001f\u007f-\u009f<>:"/\\|?*]/g : /[\u0000-\u001f\u007f-\u009f/\\]/g, '_').trim();
  if (platform === 'win32' && WINDOWS_RESERVED.test(s)) s = '_' + s;
  return (s || 'Document') + '.pdf';
}

/** First free name: "a.pdf", "a (2).pdf", "a (3).pdf" … */
function uniqueName(requested, exists) {
  if (!exists(requested)) return requested;
  const dot = requested.lastIndexOf('.');
  const stem = dot > 0 ? requested.slice(0, dot) : requested;
  const ext = dot > 0 ? requested.slice(dot) : '';
  let n = 2;
  while (exists(`${stem} (${n})${ext}`)) n++;
  return `${stem} (${n})${ext}`;
}

function duration(millis) {
  const sec = Math.max(0, Math.floor(millis / 1000));
  const two = (v) => String(v).padStart(2, '0');
  return `${two(Math.floor(sec / 3600))}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`;
}

/** Estimated remaining milliseconds, or -1 while there is too little data. */
function remaining(elapsed, progress) {
  if (progress < 0.02 || elapsed < 2000) return -1;
  return Math.max(0, Math.floor(elapsed * (1 - progress) / progress));
}

/** Supports checked Markdown tasks, links, bullet lists and plain relative paths. */
function markdownPaths(text) {
  const paths = new Set();
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('```')) continue;
    if (/^[-*+]\s+\[ \]/.test(line)) continue;
    let found = false;
    for (const m of line.matchAll(/\[[^\]]*\]\(\s*(<[^>]+>|[^)]+)\s*\)/g)) { addPath(paths, m[1]); found = true; }
    if (!found) {
      line = line.replace(/^(?:[-*+]\s+|[0-9]+[.)]\s+)/, '').replace(/^\[[xX]\]\s*/, '');
      addPath(paths, line);
    }
  }
  return [...paths];
}

function addPath(paths, raw) {
  let p = raw.trim();
  if (p.startsWith('<') && p.endsWith('>')) p = p.slice(1, -1);
  if (p.length > 1 && p.startsWith('`') && p.endsWith('`')) p = p.slice(1, -1);
  // Markdown link destinations may be percent-encoded.
  try { p = decodeURIComponent(p); } catch { /* keep the literal text */ }
  p = p.replace(/\\/g, '/');
  while (p.startsWith('./')) p = p.slice(2);
  if (p.startsWith('/') || /^[a-z]+:/i.test(p) || p.split('/').includes('..')) return;
  if (isMht(p)) paths.add(p);
}

/** Natural, case-insensitive order: "2.mht" comes before "10.mht". */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const byName = (a, b) => collator.compare(a.name, b.name) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

class CanceledError extends Error { constructor() { super(t('Abgebrochen', 'Canceled')); this.name = 'CanceledError'; } }

module.exports = { t, setGermanLogs, isGermanLogs, isMht, pdfName, uniqueName, duration, remaining, markdownPaths, byName, CanceledError };
