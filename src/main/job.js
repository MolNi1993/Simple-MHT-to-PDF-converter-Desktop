'use strict';
/**
 * The conversion job. Finished intermediate results live in <user data>/job-work until the job
 * completes, so a job that was canceled or ended with the computer can be resumed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { t, pdfName, duration, remaining, isGermanLogs, CanceledError } = require('../shared/core');
const { readJson, writeJson } = require('./settings');
const { isWritableFolder, exportFile } = require('./files');
const { repair } = require('./mhtfix');

const remove = (p) => fs.rmSync(p, { recursive: true, force: true, maxRetries: 3 });

class Job {
  /**
   * @param dependencies.createPrinter  returns an object with print(source, target, progress) and cancel()
   * @param dependencies.createWorker   returns an object with run(command, options, report) and kill()
   * @param dependencies.changed        called after every change of the state
   */
  constructor(directory, log, creator, { createPrinter, createWorker, changed = () => {} }) {
    this.work = path.join(directory, 'job-work');
    this.stateFile = path.join(directory, 'job-state.json');
    this.log = log; this.creator = creator;
    this.createPrinter = createPrinter; this.createWorker = createWorker; this.changed = changed;
    this.state = this.restore();
  }

  // ------------------------------------------------------------------ state

  static idle() { return { running: false, canceled: false, resumable: false, progress: 0, status: [['st_ready']], started: 0, elapsed: 0, total: 0, completed: 0, errors: 0, warnings: 0, outputs: [], logName: '' }; }
  hasResumable() { return fs.existsSync(path.join(this.work, 'job.json')); }
  restore() {
    const state = { ...Job.idle(), ...readJson(this.stateFile, {}) };
    if (state.running) {
      state.running = false;
      state.status = [[this.hasResumable() ? 'st_interrupted' : 'st_interrupted_new']];
      state.resumable = true;
      this.log.write('WARN', t('Vorheriger Auftrag wurde unterbrochen. Bereits gespeicherte PDFs bleiben erhalten.', 'The previous job was interrupted. PDFs already saved are kept.'));
    }
    state.resumable = state.resumable && this.hasResumable();
    state.canceled = false;
    return state;
  }
  save(force = true) {
    const now = Date.now();
    if (!force && now - (this.lastSave || 0) < 1000) return;
    this.lastSave = now;
    try { writeJson(this.stateFile, { ...this.state, elapsed: this.elapsed() }); } catch (e) { this.log.error(t('Auftragsstatus konnte nicht gesichert werden', 'Job state could not be saved'), e); }
  }
  elapsed() { return this.state.running ? Date.now() - this.state.started : this.state.elapsed; }
  remaining() { return remaining(this.elapsed(), this.state.progress); }
  set(progress, ...status) {
    this.state.progress = Math.max(this.state.progress, Math.min(0.99, progress));
    this.state.status = [status];
    this.save(false); this.changed();
  }
  end(complete, parts) {
    const s = this.state;
    s.elapsed = this.elapsed(); s.running = false; s.status = parts;
    if (complete) s.progress = 1;
  }
  reset() { if (this.state.running) return; remove(this.work); this.state = Job.idle(); this.save(); this.changed(); }
  discardResumable() {
    remove(this.work); this.state.resumable = false; this.save(); this.changed();
    this.log.write('INFO', t('Unterbrochener Auftrag verworfen', 'Interrupted job discarded'));
  }

  // ------------------------------------------------------------------ control

  cancel() {
    if (!this.state.running || this.state.canceled) return;
    this.state.canceled = true;
    this.log.write('WARN', t('Abbruch angefordert', 'Cancellation requested'));
    this.printer?.cancel(); this.worker?.kill();
  }
  check() { if (this.state.canceled) throw new CanceledError(); }

  /** options: {inputs, output, singles, merge, mergeName}. Without options the interrupted job is resumed. */
  async run(options) {
    if (this.state.running) return;
    const resume = !options;
    this.state = { ...Job.idle(), running: true, started: Date.now(), status: [['st_preparing']], total: options ? options.inputs.length : 0, logName: this.log.startRun() };
    this.changed();
    let temp = null, keep = false;
    try {
      temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mht-pdf-'));
      if (!resume) { remove(this.work); fs.mkdirSync(this.work, { recursive: true }); writeJson(path.join(this.work, 'job.json'), options); }
      const job = resume ? readJson(path.join(this.work, 'job.json'), null) : options;
      if (!job || !job.inputs || !job.inputs.length) throw new Error(t('Keine Eingabedateien', 'No input files'));
      keep = true;
      const done = new Set(resume ? readJson(path.join(this.work, 'done.json'), []) : []);
      const parts = await this.convert(job, done, resume, temp);
      keep = false;
      this.end(true, parts);
      const s = this.state;
      this.log.write('INFO', `${t('Fertig · PDFs: ', 'Done · PDFs: ')}${s.outputs.length} · MHT ${s.completed}/${s.total}${t(' · Fehler: ', ' · errors: ')}${s.errors}${t(' · Dauer ', ' · duration ')}${duration(s.elapsed)}`);
    } catch (e) {
      if (e instanceof CanceledError || this.state.canceled) {
        this.end(false, [['st_canceled']]);
        this.log.write('WARN', t('Auftrag abgebrochen', 'Job canceled'));
      } else {
        this.state.errors++;
        this.end(false, [['st_failed']]);
        this.log.error(t('Auftrag fehlgeschlagen', 'Job failed'), e);
      }
    } finally {
      this.worker?.kill(); this.worker = null; this.printer = null;
      if (temp) try { remove(temp); } catch { /* the system cleans its temporary folder */ }
      if (!keep) remove(this.work);
      this.state.resumable = keep && this.hasResumable();
      this.state.canceled = false;
      this.save(); this.log.finishRun(); this.changed();
    }
  }

  async pdf(command, options, report) {
    if (!this.worker) this.worker = this.createWorker();
    try { await this.worker.run(command, { ...options, german: isGermanLogs() }, report); }
    catch (e) { this.worker?.kill(); this.worker = null; this.check(); throw e; }
  }

  async convert(job, done, resume, temp) {
    const { inputs, singles, merge } = job;
    const s = this.state, n = inputs.length;
    s.total = n;
    if (!singles && !merge) throw new Error(t('Keine Ausgabeart gewählt', 'No output type selected'));
    const mergeTitle = String(job.mergeName || 'Merged').replace(/\.pdf$/i, '');
    if (resume) this.set(0, 'st_resumed', done.size, n);
    this.save();
    this.log.write('INFO', (resume ? `${t('Fortsetzung · bereits erledigt: ', 'Resuming · already done: ')}${done.size} · ` : '')
      + `${t('Dateien: ', 'Files: ')}${n}${t(' · Einzel-PDFs: ', ' · single PDFs: ')}${singles}${t(' · Zusammenführen: ', ' · merge: ')}${merge}`
      + `${t(' · Standardausgabe: ', ' · default output: ')}${job.output || t('jeweiliger Eingabeordner', 'each input folder')}`);
    const folderOf = (input) => job.output || path.dirname(input.path);
    for (const folder of new Set(singles ? inputs.map(folderOf) : [folderOf(inputs[0])])) {
      if (!isWritableFolder(folder)) throw new Error(t('Ordner ist nicht beschreibbar: ', 'Folder is not writable: ') + folder);
    }

    const units = n * 100 + (merge ? 40 + n * 20 : 0);
    const converted = [];
    for (let i = 0; i < n; i++) {
      this.check();
      const input = inputs[i], base = i * 100, position = `${i + 1}/${n}`;
      const ready = path.join(this.work, `ready-${i}.pdf`);
      if (done.has(i) && (!merge || fs.existsSync(ready))) {
        if (merge) converted.push({ file: ready, name: input.name });
        s.completed++;
        this.set((base + 100) / units, 'st_processed', i + 1, n);
        continue;
      }
      this.set(base / units, 'file', position, input.name);
      this.log.write('INFO', `${t('Konvertierung ', 'Converting ')}${position}: ${input.path}`);
      const mht = path.join(temp, `input-${i}.mht`), raw = path.join(temp, `raw-${i}.pdf`);
      try {
        const step = (p, phase) => this.set((base + p) / units, 'step', position, `§${phase}`, input.name);
        const warning = (m) => { s.warnings++; this.log.write('WARN', `${input.name}: ${m}`); };
        const original = await fs.promises.readFile(input.path);
        const repaired = repair(original);
        if (repaired !== original) this.log.write('INFO', `${input.name}: ${t('Archiv für Chromium angepasst (Zeilenenden oder lokale Adressen)', 'archive adapted for Chromium (line ends or local addresses)')}`);
        await fs.promises.writeFile(mht, repaired);
        this.check();
        this.printer = this.createPrinter(warning);
        await this.printer.print(mht, raw, step);
        this.printer = null;
        this.check();
        step(78, 'ph_check');
        await this.pdf('prepare', { input: raw, output: ready, meta: { title: input.name, creator: this.creator } }, {
          page: ([d, total]) => step(78 + 17 * d / Math.max(1, total), 'ph_check'), warning,
          info: (m) => this.log.write('INFO', `${input.name}: ${m}`)
        });
        if (merge) converted.push({ file: ready, name: input.name });
        s.completed++;
        let exported = true;
        if (singles) {
          try {
            const target = await exportFile(ready, folderOf(input), pdfName(input.name), () => s.canceled);
            s.outputs.push(target);
            this.log.write('INFO', t('PDF gespeichert: ', 'PDF saved: ') + target);
          } catch (e) {
            if (e instanceof CanceledError) throw e;
            exported = false; s.errors++;
            this.log.error(t('Einzel-PDF konnte nicht gespeichert werden: ', 'Single PDF could not be saved: ') + input.name, e);
          }
        }
        if (exported) { done.add(i); writeJson(path.join(this.work, 'done.json'), [...done]); }
        if (!merge) remove(ready);
      } catch (e) {
        if (e instanceof CanceledError || s.canceled) throw new CanceledError();
        s.errors++;
        this.log.error(t('Datei fehlgeschlagen: ', 'File failed: ') + input.name, e);
        remove(ready);
      } finally { this.printer = null; remove(mht); remove(raw); }
      this.set((base + 100) / units, 'st_processed', i + 1, n);
      this.save();
    }

    this.check();
    if (merge && converted.length) {
      this.set(n * 100 / units, 'st_merging');
      try {
        const merged = path.join(temp, 'merged.pdf');
        await this.pdf('merge', { sources: converted.map((c) => c.file), names: converted.map((c) => c.name), output: merged, meta: { title: mergeTitle, creator: this.creator } }, {
          page: ([d, total]) => this.set((n * 100 + (units - n * 100 - 5) * d / Math.max(1, total)) / units, 'st_merging'),
          warning: (m) => this.log.write('WARN', m), info: (m) => this.log.write('INFO', m)
        });
        const target = await exportFile(merged, folderOf(inputs[0]), pdfName(mergeTitle), () => s.canceled);
        s.outputs.push(target);
        this.log.write('INFO', `${t('PDF gespeichert: ', 'PDF saved: ')}${target} · ${t('Gliederung: ', 'Bookmarks: ')}${converted.length}`);
      } catch (e) {
        if (e instanceof CanceledError || s.canceled) throw new CanceledError();
        s.errors++;
        this.log.error(t('Zusammenführen fehlgeschlagen', 'Merging failed'), e);
      }
    }
    this.check();
    if (!s.outputs.length) return [['st_no_pdf', s.errors]];
    return [['st_done', s.outputs.length, s.completed, s.total], ...(s.errors ? [['st_errors', s.errors]] : []), ...(s.warnings ? [['st_hints']] : [])];
  }
}

module.exports = { Job };
