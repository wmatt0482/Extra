// UI widgets for the menus (stream UI). Plain DOM, no framework: every control is a real button or input,
// so keyboard, mouse and assistive tech all work. Styles: css/ui.css.
import { el } from '../core/util.js';

export { el };

// absolute, because a url() inside a custom property is resolved against the stylesheet that uses it
const ICON_BASE = new URL('assets/ui/icons/', document.baseURI).href;
/** Inline icon from assets/ui/icons/<name>.svg, drawn as a mask so it takes the current text colour. */
export function icon(name, cls = '') {
  const i = el('i', { class: 'zh-ico ' + cls, 'aria-hidden': 'true' });
  i.style.setProperty('--ico', `url("${ICON_BASE}${name}.svg")`);
  return i;
}
/** Point an existing icon element at another glyph. */
export function setIcon(node, name) { node.style.setProperty('--ico', `url("${ICON_BASE}${name}.svg")`); }

/** Keycap: <kbd>E</kbd>. */
export const key = (label) => el('kbd', { class: 'zh-key' }, label);

/** Small tracked caps label. */
export const caps = (text, cls = '') => el('div', { class: 'zh-caps ' + cls }, text);

/** Standard button. kind: 'primary' | 'danger' | 'small' (space separated). */
export function button(label, onclick, kind = '', attrs = {}) {
  return el('button', { class: 'zh-btn ' + kind, type: 'button', onclick, ...attrs }, label);
}

/** One entry of a vertical menu (title, pause). */
export function navItem(label, onclick, { sub, primary, id } = {}) {
  return el('button', { class: 'zh-nav-item zh-follow' + (primary ? ' primary' : ''), type: 'button', onclick, 'data-id': id },
    el('span', null, label), sub ? el('span', { class: 'sub' }, sub) : null);
}

/** Footer key hints: hints([['Esc', 'Back', fn], [['Q', 'E'], 'Switch tab']]). A hint with a function is clickable. */
export function hints(list) {
  return el('div', { class: 'zh-hints' }, list.filter(Boolean).map(([k, label, fn]) =>
    el(fn ? 'button' : 'span', { class: 'zh-hint', type: fn ? 'button' : null, onclick: fn || null, 'data-nofocus': fn ? '' : null }, k ? [].concat(k).map(key) : null, label)));
}

/**
 * Screen frame: header (crumb + title), body, footer.
 * frame({ crumb, title, side, body, foot, actions }) -> { root, head, body, foot }
 */
export function frame({ crumb = 'Zero Hour', title, side, body, foot, actions }) {
  const head = el('header', { class: 'zh-head' },
    el('div', null, el('span', { class: 'zh-caps zh-crumb' }, el('b', null, crumb)), el('h1', { class: 'zh-h1' }, title)),
    side ? el('div', { class: 'zh-head-side' }, side) : null);
  const b = el('div', { class: 'zh-body' }, body);
  const f = el('footer', { class: 'zh-foot' }, foot || el('span'), actions ? el('div', { class: 'zh-actions' }, actions) : null);
  return { root: el('div', { class: 'zh-frame' }, head, b, f), head, body: b, foot: f };
}

/** A labelled row: label (+ small description) on the left, a control on the right. */
export function row(label, control, { desc, help, wide } = {}) {
  const r = el('div', { class: 'zh-row' + (wide ? ' wide' : '') },
    el('div', { class: 'zh-row-label' }, label, desc ? el('small', null, desc) : null),
    el('div', { class: 'zh-row-ctl' }, control));
  if (help) r.dataset.help = help;
  r.dataset.label = label;
  return r;
}

/** On/off switch. get() -> bool, set(bool). Returns the button; call .sync() after outside changes. */
export function toggle(get, set, label) {
  const state = el('span', { class: 'state' });
  const b = el('button', { class: 'zh-switch', type: 'button', role: 'switch', 'aria-label': label || null }, state, el('i'));
  b.sync = () => { const v = !!get(); b.setAttribute('aria-checked', v); state.textContent = v ? 'On' : 'Off'; };
  b.addEventListener('click', () => { set(!get()); b.sync(); });
  b.sync();
  return b;
}

/** Slider. fmt(value) -> text. Arrow left/right adjusts (native); up/down are left free for focus movement. */
export function slider({ min, max, step, get, set, fmt = (v) => String(v), label }) {
  const out = el('output');
  const input = el('input', { type: 'range', min, max, step, 'aria-label': label || null });
  const wrap = el('div', { class: 'zh-range' }, input, out);
  const paint = () => { const v = +input.value; input.style.setProperty('--p', ((v - min) / (max - min)) * 100 + '%'); out.textContent = fmt(v); input.setAttribute('aria-valuetext', fmt(v)); };
  wrap.sync = () => { input.value = get(); paint(); };
  input.addEventListener('input', () => { set(+input.value); paint(); });
  wrap.sync(); wrap.input = input;
  return wrap;
}

/** Segmented single choice. options: [[value, label], ...]. Left/right moves the selection. */
export function segmented({ options, get, set, numeric, label }) {
  const wrap = el('div', { class: 'zh-seg' + (numeric ? ' num' : ''), role: 'radiogroup', 'aria-label': label || null });
  const buttons = options.map(([value, text]) => {
    const b = el('button', { type: 'button', role: 'radio', 'data-seg': '' }, text);
    b.addEventListener('click', () => { set(value); wrap.sync(); b.focus({ preventScroll: true }); });
    b.value_ = value; wrap.append(b); return b;
  });
  wrap.sync = () => { const v = get(); for (const b of buttons) { const on = b.value_ === v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } if (!buttons.some((b) => b.tabIndex === 0) && buttons[0]) buttons[0].tabIndex = 0; };
  /** Step the selection by dir (-1 | 1); used by the arrow-key handler in menus.js. */
  wrap.step = (dir) => { const i = buttons.findIndex((b) => b.value_ === get()); const n = buttons[Math.max(0, Math.min(buttons.length - 1, (i < 0 ? 0 : i) + dir))]; if (n) n.click(); };
  wrap.sync();
  return wrap;
}

/** Choice cards (difficulty). options: [[value, title, text], ...]. */
export function cards({ options, get, set, label }) {
  const wrap = el('div', { class: 'zh-cards', role: 'radiogroup', 'aria-label': label || null });
  const buttons = options.map(([value, title, text]) => {
    const b = el('button', { class: 'zh-card', type: 'button', role: 'radio', 'data-seg': '' }, el('b', null, title), el('span', null, text));
    b.addEventListener('click', () => { set(value); wrap.sync(); b.focus({ preventScroll: true }); });
    b.value_ = value; wrap.append(b); return b;
  });
  wrap.sync = () => { const v = get(); for (const b of buttons) { const on = b.value_ === v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } };
  wrap.step = (dir) => { const i = buttons.findIndex((b) => b.value_ === get()); const n = buttons[Math.max(0, Math.min(buttons.length - 1, i + dir))]; if (n) n.click(); };
  wrap.sync();
  return wrap;
}

/**
 * Tab strip. items: [{ id, label }]. onChange(id). Returns { root, select(id), current }.
 * Left/right on a focused tab switches (handled in menus.js through [role=tab]).
 */
export function tabs(items, onChange, initial) {
  const root = el('div', { class: 'zh-tabs', role: 'tablist' });
  const api = { root, current: null, items };
  const buttons = items.map((it) => {
    const b = el('button', { class: 'zh-tab', type: 'button', role: 'tab', 'data-tab': it.id }, it.label);
    b.addEventListener('click', () => api.select(it.id));
    root.append(b); return b;
  });
  api.select = (id, silent) => {
    if (!items.some((it) => it.id === id)) id = items[0]?.id;
    const changed = api.current !== id; api.current = id;
    buttons.forEach((b, i) => { const on = items[i].id === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    if (changed && !silent) onChange(id);
  };
  api.step = (dir) => { const i = items.findIndex((it) => it.id === api.current); const n = items[(i + dir + items.length) % items.length]; api.select(n.id); buttons[items.indexOf(n)]?.focus({ preventScroll: true }); };
  root.step = api.step;
  api.select(initial ?? items[0]?.id, true);
  return api;
}

/** Empty-state block. */
export const empty = (title, text) => el('div', { class: 'zh-empty' }, el('b', null, title), text);

/** Replace the children of a node. */
export function fill(node, ...children) { node.replaceChildren(...children.flat().filter((c) => c != null && c !== false)); return node; }

// ---------- formatting ------------------------------------------------------------------------------------
export const pct = (v, digits = 0) => (v == null || Number.isNaN(v) ? 'n/a' : (v * 100).toFixed(digits) + '%');
/** Milliseconds as "1 h 05 min", "12 min", "40 s". */
export function duration(ms) {
  const s = Math.round((ms || 0) / 1000);
  if (s < 60) return s + ' s';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
}
/** A past timestamp as "Today", "Yesterday", "3 days ago" or a short date. */
export function ago(ts) {
  if (!ts) return 'Never';
  const d = new Date(ts), now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return days + ' days ago';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
/** Readable name for a key code: 'KeyE' -> 'E', 'Mouse0' -> 'LMB'. */
export function keyName(code) {
  if (!code) return '';
  const map = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Space: 'Space', Escape: 'Esc',
    ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', Enter: 'Enter', Tab: 'Tab', Backspace: 'Bksp' };
  if (map[code]) return map[code];
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
