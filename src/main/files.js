'use strict';
/** Input selection and output folders. */
const fs = require('fs');
const path = require('path');
const { isMht, uniqueName, byName, CanceledError } = require('../shared/core');

/** Identity of a file, so that the same file is only added once. */
function fileKey(file) {
  let real = path.resolve(file);
  try { real = fs.realpathSync.native(real); } catch { /* keep the given path */ }
  return process.platform === 'win32' ? real.toLowerCase() : real;
}
const inputFile = (file) => ({ path: path.resolve(file), name: path.basename(file), key: fileKey(file) });

/** All MHT files of a folder in natural order. Unreadable subfolders are skipped and reported. */
async function scanFolder(folder, recursive, onSkip = () => {}) {
  const found = [];
  const visited = new Set();
  const visit = async (dir, top) => {
    let entries;
    try {
      const real = await fs.promises.realpath(dir);
      if (visited.has(real)) return;                               // links that lead back
      visited.add(real);
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (e) { if (top) throw e; onSkip(dir, e); return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      let isDir = entry.isDirectory(), isFile = entry.isFile();
      if (entry.isSymbolicLink()) { try { const s = await fs.promises.stat(full); isDir = s.isDirectory(); isFile = s.isFile(); } catch { continue; } }
      if (isDir) { if (recursive) await visit(full, false); }
      else if (isFile && isMht(entry.name)) found.push(inputFile(full));
    }
  };
  await visit(folder, true);
  return found.sort(byName);
}

/** Resolves the relative paths of a Markdown list; "/" and "\" both separate folders. */
function resolveList(root, paths) {
  const found = [], missing = [];
  for (const p of paths) {
    const full = path.join(root, ...p.split('/'));
    let ok = false;
    try { ok = fs.statSync(full).isFile(); } catch { /* missing */ }
    if (ok) found.push(inputFile(full)); else missing.push(p);
  }
  return { found, missing };
}

/** Whether PDFs can be created in a folder. Access flags are not reliable on Windows, so it is tried. */
function isWritableFolder(folder) {
  const probe = path.join(folder, `.mht-pdf-${process.pid}-${Date.now()}.tmp`);
  try { fs.closeSync(fs.openSync(probe, 'wx')); fs.rmSync(probe, { force: true }); return true; } catch { return false; }
}

/** Copies a finished PDF to its folder under a free name; an existing file is never overwritten. */
async function exportFile(source, folder, name, isCanceled = () => false) {
  const taken = new Set();
  const exists = (n) => taken.has(n) || fs.existsSync(path.join(folder, n));
  for (;;) {
    if (isCanceled()) throw new CanceledError();
    const target = path.join(folder, uniqueName(name, exists));
    try { await fs.promises.copyFile(source, target, fs.constants.COPYFILE_EXCL); return target; }
    catch (e) {
      if (e.code === 'EEXIST') { taken.add(path.basename(target)); continue; }
      await fs.promises.rm(target, { force: true }).catch(() => {});
      throw e;
    }
  }
}

module.exports = { fileKey, inputFile, scanFolder, resolveList, isWritableFolder, exportFile };
