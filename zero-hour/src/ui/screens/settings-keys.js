// Key binding list for Settings > Controls (stream UI). Two slots per action; click a slot, then press a key,
// a mouse button or roll the wheel. Esc cancels, Backspace or Delete clears. Conflicts are resolved by
// bindings.assign (a key serves one action; the other side swaps or is told it lost the key).
import { el } from '../../core/util.js';
import { keyName, fill } from '../dom.js';
import { BINDING_GROUPS, actionLabel, assign, isFixed, RESERVED } from '../bindings.js';

/**
 * @param {object} G game context
 * @param {object} ui G.ui
 * @param {(title: string, text: string) => void} showHelp writes to the settings side panel
 * @returns {{ root: HTMLElement, onKey(e: KeyboardEvent): boolean, cancel(): boolean, destroy(): void }}
 */
export function buildKeys(G, ui, showHelp) {
  const root = el('div', { class: 'zh-keys' });
  let listening = null;            // { action, slot, button }
  let offMouse = null;

  function stop() {
    if (!listening) return false;
    listening.button.classList.remove('listening');
    listening = null; offMouse?.(); offMouse = null;
    paint();
    return true;
  }
  function take(code) {
    const { action, slot } = listening;
    if (code && RESERVED.has(code)) { showHelp(actionLabel(action), `${keyName(code)} is reserved and cannot be assigned.`); return; }
    const note = assign(G, action, slot, code);
    stop();
    showHelp(actionLabel(action), note || (code ? `${actionLabel(action)} is now on ${keyName(code)}.` : 'Binding cleared.'));
    if (note) ui.toast(note, { kind: /no key now|reserved|always/.test(note) ? 'warn' : 'info' });
    root.querySelector(`[data-action="${action}"][data-slot="${slot}"]`)?.focus({ preventScroll: true });
  }
  function listen(action, slot, button) {
    stop();
    listening = { action, slot, button };
    button.classList.add('listening'); button.textContent = 'Press a key';
    showHelp(actionLabel(action), 'Press a key, click a mouse button or roll the wheel. Esc cancels. Backspace or Delete clears this slot.');
    const down = (e) => { if (!listening) return; e.preventDefault(); e.stopPropagation(); take('Mouse' + e.button); };
    const wheel = (e) => { if (!listening) return; e.preventDefault(); e.stopPropagation(); take(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); };
    const click = (e) => { e.preventDefault(); e.stopPropagation(); };
    // start listening for the mouse only after the click that opened this has finished
    const t = setTimeout(() => { addEventListener('mousedown', down, true); addEventListener('wheel', wheel, { capture: true, passive: false }); addEventListener('click', click, true); addEventListener('contextmenu', click, true); }, 0);
    offMouse = () => { clearTimeout(t); removeEventListener('mousedown', down, true); removeEventListener('wheel', wheel, { capture: true }); setTimeout(() => { removeEventListener('click', click, true); removeEventListener('contextmenu', click, true); }, 0); };
  }

  function paint() {
    const all = G.input.bindings();
    const seen = new Set();
    const rows = [];
    const line = (action, label) => {
      const codes = all[action] || [];
      const slot = (i) => {
        const fixed = isFixed(action, i);
        const b = el('button', { class: 'zh-bindkey' + (codes[i] ? '' : ' empty'), type: 'button', disabled: fixed, 'data-action': action, 'data-slot': i,
          'aria-label': `${label}, ${i ? 'second' : 'first'} key: ${codes[i] ? keyName(codes[i]) : 'none'}` }, codes[i] ? keyName(codes[i]) : '\u2014');
        b.addEventListener('click', () => listen(action, i, b));
        return b;
      };
      const r = el('div', { class: 'zh-bind', 'data-help': isFixed(action, 0) ? 'Esc always pauses, because the browser uses it to release the mouse. The second key is yours to choose.' : 'Select a slot, then press the key you want.', 'data-label': label },
        el('span', { class: 'zh-row-label' }, label), slot(0), slot(1));
      return r;
    };
    for (const [group, list] of BINDING_GROUPS) {
      const present = list.filter(([a]) => all[a]);
      if (!present.length) continue;
      rows.push(el('div', { class: 'zh-bind head' }, el('span', null, group), el('span', null, 'Key'), el('span', null, 'Second key')));
      for (const [a, label] of present) { seen.add(a); rows.push(line(a, label)); }
    }
    const rest = Object.keys(all).filter((a) => !seen.has(a));
    if (rest.length) { rows.push(el('div', { class: 'zh-bind head' }, el('span', null, 'Other'), el('span', null, 'Key'), el('span', null, 'Second key'))); for (const a of rest) rows.push(line(a, actionLabel(a))); }
    fill(root, rows);
  }
  const off = G.bus.on('input:rebound', () => { if (!listening) paint(); });
  paint();

  return {
    root,
    /** While a slot is listening, every key belongs to it. */
    onKey(e) {
      if (!listening) return false;
      if (e.repeat) return true;
      if (e.code === 'Escape') { stop(); return true; }
      if (e.code === 'Backspace' || e.code === 'Delete') { take(null); return true; }
      take(e.code);
      return true;
    },
    cancel: stop,
    destroy() { stop(); off(); },
  };
}
