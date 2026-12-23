'use strict';
/** Interface language chosen inside the app, independent of the system language. */
const path = require('path');
const fs = require('fs');

const LANGUAGES = [
  ['en', 'English'], ['de', 'Deutsch'], ['zh', '中文（简体）'], ['hi', 'हिन्दी'], ['es', 'Español'], ['fr', 'Français'],
  ['ar', 'العربية'], ['bn', 'বাংলা'], ['pt', 'Português'], ['ru', 'Русский'], ['ur', 'اردو'], ['lb', 'Lëtzebuergesch']
].map(([code, name]) => ({ code, name, rtl: code === 'ar' || code === 'ur' }));
const DEFAULT_LANGUAGE = 'en';

const isLanguage = (code) => LANGUAGES.some((l) => l.code === code);
const german = (code) => code === 'de' || code === 'lb';
const locale = (code) => (code === 'zh' ? 'zh-CN' : code);

const cache = {};
function strings(code) {
  const c = isLanguage(code) ? code : DEFAULT_LANGUAGE;
  return cache[c] ??= JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'strings', `${c}.json`), 'utf8'));
}

/** Replaces %1$s and %1$d with the arguments. */
const format = (text, args) => text.replace(/%(\d+)\$[sd]/g, (_, n) => String(args[n - 1] ?? ''));
const text = (code, key, ...args) => format(strings(code)[key] ?? strings(DEFAULT_LANGUAGE)[key] ?? key, args);

/** Percent with Latin digits, matching the HH:MM:SS durations. */
function percent(code, fraction) {
  const value = Math.floor(Math.max(0, Math.min(1, fraction)) * 100) / 100;
  try { return new Intl.NumberFormat(`${locale(code)}-u-nu-latn`, { style: 'percent', maximumFractionDigits: 0 }).format(value); } catch { return `${Math.round(value * 100)}%`; }
}
function dateTime(code, millis) {
  try { return new Intl.DateTimeFormat(`${locale(code)}-u-nu-latn`, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(millis)); } catch { return new Date(millis).toISOString(); }
}

/**
 * Status texts are stored as parts [key, args…], so they follow the interface language. An
 * argument that starts with "§" names another text. Keys "file" and "step" join their arguments.
 */
function status(code, parts) {
  return parts.map(([key, ...args]) => {
    const a = args.map((v) => (typeof v === 'string' && v.startsWith('§') ? text(code, v.slice(1)) : v));
    if (key === 'file') return `${a[0]}: ${a[1]}`;
    if (key === 'step') return a.join(' · ');
    return text(code, key, ...a);
  }).filter(Boolean).join(' · ');
}

module.exports = { LANGUAGES, DEFAULT_LANGUAGE, isLanguage, german, locale, strings, text, format, percent, dateTime, status };
