// Stream PUZZLES. Small building blocks for the terminals and the shop: DOM and SVG builders, the typed
// readout field (not an <input>: the terminal owns the keyboard, and it should look like equipment),
// the stepper, and pointer dragging.
import { mathNodes } from './mathtext.js';
import { parseNum, fmt, clamp } from './mathlite.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function apply(node, attrs, svg) {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) node.style.setProperty(sk, String(sv)); else node.style[sk] = sv; } }
    else if (k === 'data' && typeof v === 'object') { for (const [dk, dv] of Object.entries(v)) if (dv != null) node.dataset[dk] = dv; }
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : svg && typeof v === 'number' ? String(Math.round(v * 100) / 100) : v);
  }
}
function kids(node, children) {
  for (const c of children.flat(3)) if (c != null && c !== false) node.append(c.nodeType ? c : document.createTextNode(String(c)));
  return node;
}
/** HTML element: h('div', { class, data: {}, style: {}, onclick, text }, ...children). */
export function h(tag, attrs, ...children) { const n = document.createElement(tag); apply(n, attrs, false); return kids(n, children); }
/** SVG element: s('rect', { x, y, width, height, class }). */
export function s(tag, attrs, ...children) { const n = document.createElementNS(SVGNS, tag); apply(n, attrs, true); return kids(n, children); }
/** An <svg> diagram with a viewBox that scales to its box. */
export const svg = (w, hh, attrs, ...children) => s('svg', { viewBox: `0 0 ${w} ${hh}`, class: 'zp-svg', role: 'img', preserveAspectRatio: 'xMidYMid meet', ...attrs }, ...children);
/** Text with stacked fractions and raised powers. */
export function math(str, cls) { const sp = h('span', { class: 'zp-math' + (cls ? ' ' + cls : '') }); sp.append(mathNodes(str)); return sp; }
/** Replace an element's children. */
export function fill(node, ...children) { node.replaceChildren(); return kids(node, children); }
/** Point on a circle, degrees clockwise from north (the way a compass or a dial reads). */
export const polar = (cx, cy, r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
/** SVG arc path from a0 to a1 (degrees clockwise from north). */
export function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) % 360 > 180 ? 1 : 0, sweep = a1 > a0 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const NUMPAD = { NumpadDivide: '/', NumpadSubtract: '-', NumpadDecimal: '.', NumpadAdd: '+' };

/**
 * A readout the player types into.
 * @param {{ id?: string, label?: string, aria?: string, unit?: string, prefix?: string, kind?: 'int'|'dec'|'frac'|'any', max?: number,
 *   neg?: boolean, width?: number, big?: boolean, value?: string|number, placeholder?: string, step?: number, lo?: number, hi?: number,
 *   onInput?: (f: object) => void }} o  kind: 'int' digits, 'dec' digits and a point, 'frac' digits and a slash, 'any' all of them.
 *   `step` turns on Arrow Up / Down (and the stepper buttons) between lo and hi.
 */
export function field(o = {}) {
  const kind = o.kind || 'dec', max = o.max || 7;
  const val = h('span', { class: 'zp-field-val' });
  const box = h('span', { class: 'zp-field-box' },
    o.prefix && h('span', { class: 'zp-field-unit pre' }, o.prefix), val, h('span', { class: 'zp-caret', 'aria-hidden': 'true' }),
    o.unit && h('span', { class: 'zp-field-unit' }, o.unit));
  const el = h('div', { class: 'zp-field' + (o.big ? ' big' : ''), tabindex: '0', role: 'textbox', 'aria-label': o.aria || o.label || 'value', data: { field: o.id || '' }, style: o.width ? { '--w': o.width + 'em' } : null },
    o.label && h('span', { class: 'zp-field-label' }, o.label), box);
  let v = '', locked = false, fresh = false;
  const render = () => { val.textContent = v.replace(/-/g, '−') || ''; el.classList.toggle('empty', v === ''); if (v === '' && o.placeholder) val.dataset.ph = o.placeholder; };
  const api = {
    el, box, id: o.id,
    get value() { return v; },
    get empty() { return v === '' || v === '-'; },
    get locked() { return locked; },
    /** Parsed value as a number, or null. */
    num() { const p = parseNum(v); return p ? p.value : null; },
    parsed: () => parseNum(v),
    set(x, silent) { v = x == null ? '' : String(x); fresh = false; el.classList.remove('sel'); render(); if (!silent) o.onInput?.(api); return api; },
    clear(silent) { return api.set('', silent); },
    focus() { if (!locked) el.focus({ preventScroll: true }); return api; },
    /** Mark as accepted: turns green and stops taking input. */
    lock(text) { locked = true; if (text != null) v = String(text); el.classList.remove('bad'); el.classList.add('ok'); el.tabIndex = -1; el.setAttribute('aria-readonly', 'true'); render(); return api; },
    unlock() { locked = false; el.classList.remove('ok', 'bad'); el.tabIndex = 0; el.removeAttribute('aria-readonly'); return api; },
    /** Keep the value on show but let the next digit typed replace it (a carried-over setting). */
    select() { fresh = v !== ''; el.classList.toggle('sel', fresh); return api; },
    /** Flash red; the next digit typed starts a new value. */
    bad() { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); fresh = true; return api; },
    enable(on) { el.classList.toggle('off', !on); el.tabIndex = on && !locked ? 0 : -1; return api; },
    get enabled() { return !locked && !el.classList.contains('off'); },
    bump(dir, mult = 1) {
      if (!o.step || !api.enabled) return;
      const cur = api.num() ?? (o.start ?? o.lo ?? 0);
      api.set(fmt(clamp(Math.round((cur + dir * o.step * mult) / o.step) * o.step, o.lo ?? -1e9, o.hi ?? 1e9)));
    },
    /** Handle a keydown. Returns true when the key was used. */
    key(e) {
      if (!api.enabled) return false;
      let k = NUMPAD[e.code] || e.key;
      if (k === ',') k = '.';
      if (k === 'Backspace') { if (v) api.set(fresh ? '' : v.slice(0, -1)); el.classList.remove('bad'); return true; }
      if (k === 'Delete') { api.set(''); el.classList.remove('bad'); return true; }
      if (o.step && (k === 'ArrowUp' || k === 'ArrowDown')) { api.bump(k === 'ArrowUp' ? 1 : -1, e.shiftKey ? 10 : 1); return true; }
      if (k.length !== 1 || !/[\d.\-/ ]/.test(k)) return false;
      if (k === ' ' && !(kind === 'frac' || kind === 'any')) return false;
      if (e.repeat) return true;
      let n = fresh ? '' : v;
      const seg = n.slice(Math.max(n.lastIndexOf('/'), n.lastIndexOf(' ')) + 1);
      if (k >= '0' && k <= '9') { if (n === '0' || n === '-0') n = n.slice(0, -1); if (n.length >= max) return true; n += k; }   // no leading zero: 0 then 5 reads 5
      else if (k === '.') { if (kind === 'int' || kind === 'frac' || seg.includes('.') || n.length >= max) return true; n += seg === '' || seg === '-' ? '0.' : '.'; }
      else if (k === '/') { if (!(kind === 'frac' || kind === 'any') || n.includes('/') || !/\d$/.test(n)) return true; n += '/'; }
      else if (k === '-') { if (!o.neg) return true; n = n.startsWith('-') ? n.slice(1) : '-' + n; }
      else if (k === ' ') { if (!/\d$/.test(n) || n.includes(' ') || n.includes('/')) return true; n += ' '; }
      el.classList.remove('bad');
      api.set(n);
      return true;
    },
  };
  el.__zp = api;
  el.addEventListener('pointerdown', (e) => { if (api.enabled) { e.preventDefault(); api.focus(); } });
  if (o.value != null) v = String(o.value);
  render();
  return api;
}

/** A field with minus / plus buttons. Arrow Up and Down do the same from the keyboard (Shift for ten steps). */
export function stepper(o = {}) {
  const f = field({ step: 1, ...o });
  const mk = (dir, label) => h('button', { class: 'zp-step', type: 'button', tabindex: '-1', 'aria-label': `${dir > 0 ? 'increase' : 'decrease'} ${o.aria || o.label || ''}`,
    onclick: (e) => { f.bump(dir, e.shiftKey ? 10 : 1); f.focus(); } }, label);
  const wrap = h('span', { class: 'zp-stepper' }, mk(-1, '−'), f.box, mk(1, '+'));
  f.el.append(wrap);
  return f;
}

/** A command button. */
export const button = (label, onclick, cls = '') => h('button', { class: 'zp-btn ' + cls, type: 'button', onclick }, label);

/**
 * Pointer dragging with a ghost that follows the cursor. Drop targets carry [data-drop].
 * @param {HTMLElement} el
 * @param {{ onDrop: (target: HTMLElement|null) => void, onTap?: () => void, enabled?: () => boolean }} o
 */
export function draggable(el, o) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button || (o.enabled && !o.enabled())) return;
    const x0 = e.clientX, y0 = e.clientY, r = el.getBoundingClientRect();
    let ghost = null, over = null;
    const target = (ev) => { const t = document.elementFromPoint(ev.clientX, ev.clientY); return t ? t.closest('[data-drop]') : null; };
    const move = (ev) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        ghost = el.cloneNode(true); ghost.classList.add('zp-ghost'); ghost.removeAttribute('tabindex');
        ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
        (el.closest('.zp-term') || document.body).append(ghost); el.classList.add('zp-dragging');
      }
      ghost.style.transform = `translate(${ev.clientX - (x0 - r.left)}px, ${ev.clientY - (y0 - r.top)}px)`;
      const t = target(ev);
      if (t !== over) { over?.classList.remove('zp-over'); over = t; over?.classList.add('zp-over'); }
    };
    const end = (ev) => {
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true);
      over?.classList.remove('zp-over'); el.classList.remove('zp-dragging');
      if (ghost) { ghost.remove(); if (ev.type === 'pointerup') o.onDrop(target(ev)); }
      else if (ev.type === 'pointerup') o.onTap?.();
    };
    addEventListener('pointermove', move, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  });
}

/** Join words for a sentence: list(['a','b','c']) -> "a, b and c". */
export const list = (arr) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]);
