'use strict';
/**
 * Decides when the debug log records.
 *
 * Rules: manual switch or the setting "permanent" → always. Otherwise the first 24 hours after the
 * first start, and after that only a configurable number of minutes (default 1) after each app
 * start. A job that begins while recording is active is recorded until it ends.
 */
const INSTALL_WINDOW_MS = 24 * 60 * 60 * 1000;
const PERMANENT = -1;
const DEFAULT_MINUTES = 1;
const MAX_MINUTES = 99999;
const PRESETS = [1, 2, 5, 10, 15, 30, 60, 120, 240, 480, 1440];

const sanitize = (m) => {
  const n = Math.trunc(Number(m));
  if (n === PERMANENT) return PERMANENT;
  return Number.isFinite(n) ? Math.max(1, Math.min(MAX_MINUTES, n)) : DEFAULT_MINUTES;
};

/** Returns {active, until, reason}; until is Infinity for open-ended recording and 0 without a fixed end. */
function evaluate({ now, firstInstall = 0, lastStart = 0, minutes = DEFAULT_MINUTES, manual = false, job = false }) {
  if (manual) return { active: true, until: Infinity, reason: 'manual' };
  const m = sanitize(minutes);
  if (m === PERMANENT) return { active: true, until: Infinity, reason: 'setting' };
  const installEnd = firstInstall > 0 ? firstInstall + INSTALL_WINDOW_MS : 0;
  const startEnd = lastStart > 0 ? lastStart + m * 60000 : 0;
  const inInstall = firstInstall > 0 && now < installEnd;
  const inStart = lastStart > 0 && now >= lastStart && now < startEnd;
  if (inInstall && (!inStart || installEnd >= startEnd)) return { active: true, until: installEnd, reason: 'install' };
  if (inStart) return { active: true, until: startEnd, reason: 'start' };
  if (job) return { active: true, until: 0, reason: 'job' };
  return { active: false, until: 0, reason: 'none' };
}

module.exports = { evaluate, sanitize, PERMANENT, DEFAULT_MINUTES, MAX_MINUTES, PRESETS, INSTALL_WINDOW_MS };
