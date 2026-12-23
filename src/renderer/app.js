'use strict';
/* global app */
const { call, on, pathOf } = app;
const screen = document.getElementById('screen');
let data = null, view = null, options = null, inputs = [];
let selected = new Set(), anchor = -1, ui = {}, current = 'main', settingsTimer = null, toastTimer = null;

const s = (key, ...args) => (data.strings[key] ?? key).replace(/%(\d+)\$[sd]/g, (_, n) => String(args[n - 1] ?? ''));

/** el('div.card', {onclick}, child, 'text') */
function el(tag, props, ...children) {
  if (props instanceof Node || Array.isArray(props) || typeof props !== 'object' || props === null) { children.unshift(props); props = {}; }
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name);
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'role') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
const button = (label, onclick, kind = '') => el(`button.button${kind ? `.${kind}` : ''}`, { type: 'button', onclick }, label);
const check = (label, checked, onchange) => { const input = el('input', { type: 'checkbox', checked, onchange: () => onchange(input.checked) }); return [el('label.check', input, label), input]; };

function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500);
}

/** Shows a dialog and resolves with the chosen value; Esc and closing give null. */
function dialogBox({ title, body, buttons, wide = false, focus }) {
  return new Promise((resolve) => {
    const d = el(`dialog${wide ? '.wide' : ''}`, el('h2', title), body ?? null);
    const close = (value) => { d.returnValue = ''; d.close(); d.remove(); resolve(value); };
    const row = el('div.buttons', buttons.map(([label, value, primary]) => {
      const b = button(label, () => { const v = typeof value === 'function' ? value(close) : value; if (v !== undefined) close(v); });
      if (primary) { b.style.color = '#fff'; b.style.background = 'var(--blue)'; b.autofocus = !focus; }
      return b;
    }));
    d.append(row);
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    document.body.append(d);
    d.showModal();
    focus?.focus();
  });
}
const message = (title, text) => dialogBox({ title, body: el('div.text', text), buttons: [[s('ok'), true, true]] });
const ask = (title, text, yes, no) => dialogBox({ title, body: text ? el('div.text', text) : null, buttons: [[no, false], [yes, true, true]] });

// -------------------------------------------------------------------- languages

function languageList(changed) {
  return el('div.languages', { role: 'radiogroup' }, data.languages.map(({ code, name }) => el('label.check', el('input', {
    type: 'radio', name: 'language', value: code, checked: code === data.language,
    onchange: async () => { await setLanguage(code); changed(); }
  }), el('span', { lang: code }, name))));
}
async function setLanguage(code) { Object.assign(data, await call('language', code)); applyLanguage(); }
function applyLanguage() { document.documentElement.lang = data.locale; document.documentElement.dir = data.rtl ? 'rtl' : 'ltr'; }

// -------------------------------------------------------------------- screens

const logo = () => el('img', { src: '../../resources/icon.png', alt: '' });
function show(name) { current = name; clearInterval(settingsTimer); screen.replaceChildren(...{ main: mainScreen, settings: settingsScreen, welcome: welcomeScreen }[name]()); if (name === 'main') refresh(); }

function welcomeScreen() {
  return [
    el('header', logo(), el('div.titles', el('h1', data.name))),
    el('div.scroll', el('div.narrow',
      el('section.card', el('h2', s('welcome_title')), el('p.muted', s('welcome_text')), languageList(() => { show('welcome'); document.querySelector('.languages input:checked').focus(); })),
      button(s('welcome_continue'), async () => { await call('welcome-done'); data.welcome = false; show('main'); }, 'primary')))
  ];
}

function mainScreen() {
  ui = {};
  const menuButton = el('button.button.plain', { type: 'button', title: s('menu_open'), 'aria-label': s('menu_open'), 'aria-haspopup': 'menu', onclick: () => toggleMenu(menuWrap, menuButton) }, '⋮');
  const menuWrap = el('div.menu-wrap', menuButton);

  const [recursiveLabel, recursive] = check(s('cb_subfolders'), options.recursive, (v) => { options.recursive = v; call('option', 'recursive', v); });
  ui.count = el('strong');
  ui.list = el('div.list', { role: 'listbox', tabIndex: 0, 'aria-multiselectable': 'true', 'aria-label': s('list_title'), onkeydown: listKey });
  ui.up = button(s('list_up'), () => move(-1), 'compact'); ui.down = button(s('list_down'), () => move(1), 'compact');
  ui.remove = button(s('list_remove'), removeSelected, 'compact'); ui.sort = button(s('list_sort'), () => { selected.clear(); call('inputs-sort'); }, 'compact');
  const add = [button(s('btn_files'), () => call('pick-files')), button(s('btn_folder'), () => call('pick-folder')), button(s('btn_markdown'), markdownDialog)];
  const filesCard = el('section.card.grow', el('h2', s('card_add_files')), el('p.muted', s('add_note')), el('div.gap'),
    el('div.pair', add[0], add[1], add[2], recursiveLabel), el('div.gap'), ui.count, ui.list, el('div.row.tools', ui.up, ui.down, ui.remove, ui.sort));

  ui.folder = el('p.muted', { style: 'overflow-wrap:anywhere' });
  const setOutput = button(s('btn_set_output'), () => call('output-choose')), clearOutput = button(s('btn_use_input'), () => call('output-clear'));
  const [singlesLabel, singles] = check(s('cb_singles'), options.singles, (v) => { options.singles = v; call('option', 'singles', v); });
  const [mergeLabel, merge] = check(s('cb_merge'), options.merge, (v) => { options.merge = v; call('option', 'merge', v); refreshOptions(); });
  ui.singles = singles; ui.merge = merge; ui.recursive = recursive;
  ui.mergeName = el('input', { type: 'text', placeholder: s('merge_hint'), 'aria-label': s('merge_hint'), maxLength: 200, value: options.mergeName, oninput: () => { options.mergeName = ui.mergeName.value; call('option', 'mergeName', ui.mergeName.value); } });
  const outputCard = el('section.card', el('h2', s('card_output')), ui.folder, el('div.gap'), el('div.pair', setOutput, clearOutput), el('p.muted.small.after', s('output_persistent')), el('div.gap'),
    singlesLabel, mergeLabel, ui.mergeName, el('p.muted.small', s('output_both')));

  ui.percent = el('div.percent'); ui.progress = el('progress', { max: 1, value: 0, 'aria-label': s('card_progress') });
  ui.elapsed = el('strong'); ui.remaining = el('strong'); ui.status = el('p.muted.status');
  const progressCard = el('section.card', el('h2', s('card_progress')), ui.percent, ui.progress,
    el('div.times', el('div', el('span.muted.small', s('elapsed_label')), ui.elapsed), el('div', el('span.muted.small', s('remaining_label')), ui.remaining)), ui.status);

  ui.start = button(s('btn_start'), () => start(), 'primary');
  ui.resume = button(s('btn_resume'), () => call('resume'));
  ui.cancel = button(s('btn_cancel'), async () => { if (await ask(s('cancel_title'), s('cancel_message'), s('cancel_confirm'), s('cancel_keep'))) call('cancel'); });
  ui.reset = button(s('btn_reset'), async () => { if (await ask(s('reset_title'), s('reset_message'), s('btn_reset'), s('back'))) { selected.clear(); call('reset'); } });
  const exit = button(s('btn_exit'), () => call('exit'));
  ui.editable = [...add, recursive, ui.sort, setOutput, clearOutput, singles, merge, ui.mergeName];
  return [
    el('header', logo(), el('div.titles', el('h1', data.name), el('p.muted.small', s('app_subtitle'))), menuWrap),
    el('div.scroll', el('div.columns', el('div.column', filesCard),
      el('div.column', outputCard, progressCard, el('div.stack', ui.start, ui.resume, el('div.row', ui.cancel, ui.reset, exit)), el('p.muted.small', s('footer_note')))))
  ];
}

function toggleMenu(wrap, opener) {
  const open = wrap.querySelector('.menu');
  if (open) { open.remove(); return; }
  const close = (e) => { if (!e || !wrap.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', close); } };
  const item = (label, action) => el('button', { type: 'button', role: 'menuitem', onclick: () => { close(); action(); } }, label);
  const menu = el('div.menu', { role: 'menu', onkeydown: (e) => {
    const items = [...menu.children], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { close(); opener.focus(); } else if (e.key === 'ArrowDown') items[(i + 1) % items.length].focus(); else if (e.key === 'ArrowUp') items[(i + items.length - 1) % items.length].focus();
  } }, item(s('menu_settings'), () => show('settings')), item(s('menu_logs'), logsDialog), item(s('menu_outputs'), outputsDialog), item(s('menu_about'), aboutDialog));
  wrap.append(menu); menu.firstChild.focus();
  document.addEventListener('pointerdown', close);
}

// -------------------------------------------------------------------- file list

function refreshInputs() {
  if (current !== 'main' || !ui.list) return;
  selected = new Set([...selected].filter((i) => i < inputs.length));
  ui.count.textContent = s('selection_count', inputs.length);
  const top = ui.list.scrollTop;
  ui.list.replaceChildren(...(inputs.length ? inputs.map((f, i) => el('div.item', {
    role: 'option', id: `file-${i}`, title: `${f.folder}`, onclick: (e) => pickRow(i, e)
  }, el('span.number', `${i + 1}.`), el('span.name', { dir: 'auto' }, f.name), el('span.folder', f.folder))) : [el('div.empty', el('p', s('selection_empty')), el('p', s('drop_hint')))]));
  ui.list.scrollTop = top;
  refreshSelection();
}
function refreshSelection() {
  const locked = view.running || view.busy, none = locked || !selected.size;
  [...ui.list.querySelectorAll('.item')].forEach((row, i) => row.setAttribute('aria-selected', selected.has(i)));
  if (selected.has(anchor)) ui.list.setAttribute('aria-activedescendant', `file-${anchor}`); else ui.list.removeAttribute('aria-activedescendant');
  ui.up.disabled = none || selected.has(0); ui.down.disabled = none || selected.has(inputs.length - 1); ui.remove.disabled = none;
  ui.sort.disabled = locked || inputs.length < 2;
}
function pickRow(i, e) {
  if (e.shiftKey && anchor >= 0) { const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)]; selected = new Set(Array.from({ length: b - a + 1 }, (_, k) => a + k)); }
  else if (e.ctrlKey || e.metaKey) { if (selected.has(i)) selected.delete(i); else selected.add(i); anchor = i; }
  else { selected = new Set([i]); anchor = i; }
  refreshSelection();
}
function listKey(e) {
  if (!inputs.length) return;
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (step && e.altKey) { move(step); e.preventDefault(); }
  else if (step || e.key === 'Home' || e.key === 'End') {
    const last = inputs.length - 1;
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.max(0, Math.min(last, (anchor < 0 ? (step > 0 ? -1 : last + 1) : anchor) + step));
    selected = new Set([i]); anchor = i; refreshSelection(); document.getElementById(`file-${i}`).scrollIntoView({ block: 'nearest' }); e.preventDefault();
  } else if (e.key === 'Delete') removeSelected();
  else if (e.key === 'a' && (e.ctrlKey || e.metaKey)) { selected = new Set(inputs.keys()); refreshSelection(); e.preventDefault(); }
}
async function move(delta) {
  if (view.running || view.busy || !selected.size) return;
  const before = [...selected], after = await call('inputs-move', before, delta);
  anchor = after[before.indexOf(anchor)] ?? after[0];
  selected = new Set(after); refreshSelection();
  document.getElementById(`file-${anchor}`)?.scrollIntoView({ block: 'nearest' });
}
function removeSelected() { if (view.running || view.busy || !selected.size) return; const list = [...selected]; selected.clear(); anchor = -1; call('inputs-remove', list); }

// -------------------------------------------------------------------- options and progress

function refreshOptions() {
  if (current !== 'main' || !ui.folder) return;
  ui.folder.textContent = options.output ? s('output_folder', options.output) : s('output_input_folder');
  ui.recursive.checked = options.recursive; ui.singles.checked = options.singles; ui.merge.checked = options.merge;
  if (document.activeElement !== ui.mergeName) ui.mergeName.value = options.mergeName;
  ui.mergeName.hidden = !options.merge;
}
function refreshView() {
  if (current !== 'main' || !ui.percent) return;
  const locked = view.running || view.busy;
  ui.percent.textContent = view.percent; ui.progress.value = view.progress;
  ui.elapsed.textContent = view.elapsed; ui.remaining.textContent = view.remaining; ui.status.textContent = view.status;
  for (const e of ui.editable) e.disabled = locked;
  ui.start.disabled = locked || !inputs.length; ui.resume.hidden = !view.canResume || view.busy;
  ui.cancel.disabled = !view.running || view.canceling; ui.reset.disabled = view.running;
  refreshSelection();
}
const refresh = () => { refreshInputs(); refreshOptions(); refreshView(); };

async function start(discard = false) {
  const r = await call('start', { discard });
  if (r.result === 'toast') toast(r.text);
  else if (r.result === 'restart') { if (await ask(s('restart_title'), s('restart_message'), s('restart_confirm'), s('back'))) start(true); }
  else if (r.result === 'folder') { if (await ask(s('access_title'), r.text, s('btn_set_output'), s('back')) && await call('output-choose')) start(discard); }
}

// -------------------------------------------------------------------- dialogs

async function markdownDialog() {
  const edit = el('textarea', { value: options.markdownDraft, spellcheck: false });
  const root = button('', async () => { await call('option', 'markdownDraft', edit.value); await call('markdown-root'); label(); });
  const label = () => { root.textContent = options.markdownRoot ? s('md_root', options.markdownRoot) : s('md_choose_root'); root.style.overflowWrap = 'anywhere'; };
  label();
  await dialogBox({
    title: s('md_title'), focus: edit, body: el('div.stack', el('p.muted', { style: 'white-space:pre-line' }, s('md_help')), edit, root),
    buttons: [
      [s('md_load'), () => { call('markdown-load').then((v) => { if (v !== null) edit.value = v; label(); }); }],
      [s('close'), () => { options.markdownDraft = edit.value; call('option', 'markdownDraft', edit.value); return null; }],
      [s('md_add'), (close) => { call('markdown-add', edit.value).then((problem) => { if (problem) toast(problem); else close(true); }); }, true]
    ]
  });
}

const entry = (title, detail, ...buttons) => el('div.entry', el('div.label', el('div', { dir: 'auto', title }, title), detail ? el('div.muted.small', { title: detail }, detail) : null), buttons);

async function outputsDialog() {
  const list = await call('outputs');
  if (!list.length) { toast(s('toast_no_outputs')); return; }
  dialogBox({ title: s('outputs_title'), wide: true, buttons: [[s('close'), null, true]], body: el('div.entries', list.map((o, i) => entry(o.name, o.folder,
    button(s('open'), () => call('output-open', i), 'compact'), button(s('show_in_folder'), () => call('output-show', i), 'compact')))) });
}

async function logsDialog() {
  const list = await call('logs');
  if (!list.length) { toast(s('logs_empty')); return; }
  const name = await dialogBox({ title: s('logs_title'), wide: true, buttons: [[s('logs_delete_all'), 'delete*'], [s('close'), null, true]],
    body: el('div.entries', list.map((f) => { const open = button(s('open'), () => { open.dataset.chosen = '1'; open.closest('dialog').dispatchEvent(new Event('cancel')); openLog(f.name); }, 'compact'); return entry(`${f.name} (${Math.max(1, Math.ceil(f.size / 1024))} KB)`, '', open); })) });
  if (name === 'delete*') deleteLogs();
}
async function deleteLogs() { if (await ask(s('logs_delete_title'), '', s('logs_delete_all'), s('back'))) await call('logs-delete'); }
async function openLog(name) {
  const r = await call('log-read', name);
  if (!r) return;
  const pre = el('pre', { tabIndex: 0 }, (r.truncated ? `${s('log_truncated')}\n\n` : '') + r.text);
  dialogBox({ title: name, wide: true, body: pre, buttons: [[s('show_in_folder'), () => { call('log-show', name); }], [s('log_save'), () => { call('log-save', name); }], [s('close'), null, true]] });
}

function aboutDialog() {
  dialogBox({ title: s('about_title', data.name, data.version), body: el('div.text', s('about_text')), buttons: [['GitHub', () => { call('open-repository'); }], [s('licenses'), () => { call('open-licenses'); }], [s('ok'), true, true]] });
}

// -------------------------------------------------------------------- settings

let expanded = false;
function settingsScreen() {
  const languages = languageList(() => show('settings'));
  const arrow = el('span', { 'aria-hidden': 'true' });
  const toggle = el('button.disclosure', { type: 'button', onclick: () => { expanded = !expanded; update(); } }, el('span', data.languages.find((l) => l.code === data.language).name), arrow);
  const update = () => { languages.hidden = !expanded; languages.style.display = expanded ? '' : 'none'; arrow.textContent = expanded ? '▲' : '▼'; toggle.setAttribute('aria-expanded', expanded); };
  update();

  const status = el('strong'), reason = el('p.muted'), files = el('p.muted.small');
  const [manualLabel, manual] = check(s('log_manual'), false, async (v) => apply(await call('log-manual', v)));
  const minutesText = (m) => (m === data.permanent ? s('log_permanent') : s('log_minutes', m));
  const choice = el('select', { 'aria-label': s('log_after_start'), onchange: async () => {
    if (choice.value === 'custom') { const m = await customMinutes(); apply(await (m ? call('log-minutes', m) : call('log-view'))); }
    else apply(await call('log-minutes', Number(choice.value)));
  } });
  let shown = null;
  const apply = (v) => {
    status.textContent = v.status; reason.textContent = v.reason; manual.checked = v.manual; files.textContent = s('log_files', v.files);
    if (shown === v.minutes && choice.value !== 'custom') return;
    shown = v.minutes;
    const values = data.presets.includes(v.minutes) || v.minutes === data.permanent ? data.presets : [...data.presets, v.minutes].sort((a, b) => a - b);
    choice.replaceChildren(...[...values, data.permanent].map((m) => el('option', { value: m }, minutesText(m))), el('option', { value: 'custom' }, s('log_custom')));
    choice.value = v.minutes;
  };
  const update2 = async () => { if (document.activeElement !== choice) apply(await call('log-view')); };
  call('log-view').then(apply);
  settingsTimer = setInterval(update2, 1000);

  return [
    el('header', el('button.button.plain', { type: 'button', title: s('back'), 'aria-label': s('back'), onclick: () => show('main') }, data.rtl ? '→' : '←'), el('div.titles', el('h1', s('settings_title')))),
    el('div.scroll', el('div.narrow',
      el('section.card', el('h2', s('settings_language')), toggle, languages, el('div.gap'), el('p.muted.small', s('settings_language_hint'))),
      el('section.card', el('h2', s('settings_log')), status, reason, el('div.gap'), manualLabel, el('div.gap'), el('p', s('log_after_start')), choice, el('div.gap'), el('p.muted.small', s('log_after_start_hint')), el('div.gap'), files, el('div.gap'),
        el('div.row', button(s('log_show'), logsDialog), button(s('logs_delete_all'), deleteLogs)))))
  ];
}
function customMinutes() {
  const input = el('input', { type: 'number', min: 1, max: data.maxMinutes, step: 1 });
  const accept = (close) => { const v = Number(input.value); if (!Number.isInteger(v) || v < 1 || v > data.maxMinutes) toast(s('log_custom_invalid')); else close(v); };
  return dialogBox({ title: s('log_custom_title'), body: input, focus: input, buttons: [[s('back'), null], [s('ok'), accept, true]] });
}

// -------------------------------------------------------------------- drag and drop

const dropZone = document.getElementById('drop');
let depth = 0;
const canDrop = (e) => e.dataTransfer?.types.includes('Files') && current === 'main' && !view.running && !view.busy && !document.querySelector('dialog');
addEventListener('dragenter', (e) => { e.preventDefault(); if (canDrop(e) && ++depth === 1) { dropZone.firstElementChild.textContent = s('btn_files'); dropZone.hidden = false; } });
addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = canDrop(e) ? 'copy' : 'none'; });
addEventListener('dragleave', () => { if (depth > 0 && --depth === 0) dropZone.hidden = true; });
addEventListener('drop', (e) => {
  e.preventDefault(); depth = 0; dropZone.hidden = true;
  if (canDrop(e)) call('add-paths', [...e.dataTransfer.files].map(pathOf));
});
addEventListener('keydown', (e) => { if (e.key === 'o' && (e.ctrlKey || e.metaKey) && current === 'main' && !view.running && !view.busy && !document.querySelector('dialog')) { e.preventDefault(); call('pick-files'); } });

// -------------------------------------------------------------------- start

on('view', (v) => { view = v; refreshView(); });
on('inputs', (v) => { inputs = v; refreshInputs(); refreshView(); });
on('options', (v) => { options = v; refreshOptions(); });
on('toast', toast);
on('message', (m) => message(m.title, m.text));
let asking = false;
on('ask-close', async () => {
  if (asking) return;
  asking = true;
  const answer = await dialogBox({ title: s('btn_exit'), body: el('div.text', s('exit_message')), buttons: [[s('back'), 'back'], [s('exit_cancel'), 'cancel'], [s('exit_background'), 'background', true]] });
  asking = false;
  call('close-decision', answer || 'back');
});

(async () => {
  data = await call('init');
  ({ view, options, inputs } = data);
  applyLanguage();
  show(data.welcome ? 'welcome' : 'main');
})();
