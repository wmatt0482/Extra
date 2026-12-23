// Toast layer (stream UI): short messages from 'ui:toast' { text, kind: 'info' | 'good' | 'warn', icon?, title? }
// and 'achievement' { id, title }. One layer for the whole game, above the HUD and the menus. Styles: css/ui.css.
import { el, loadCss } from '../core/util.js';
import { icon } from './dom.js';

let layer = null;
const MAX = 4;
const ICONS = { info: 'link', good: 'check', warn: 'warning' };

function show(text, { kind = 'info', icon: ic, title, ms } = {}) {
  if (!layer || !text) return;
  // the same message twice in a row only restarts its timer
  const last = layer.lastElementChild;
  if (last && last.dataset.text === text && !last.classList.contains('out')) { clearTimeout(last.timer_); last.timer_ = setTimeout(() => dismiss(last), ms || 3200); return; }
  const node = el('div', { class: 'zh-toast ' + kind, role: 'status', 'data-text': text }, icon(ic || ICONS[kind] || 'link'), el('div', null, title ? el('small', null, title) : null, text));
  layer.append(node);
  while (layer.children.length > MAX) layer.firstElementChild.remove();
  node.timer_ = setTimeout(() => dismiss(node), ms || Math.min(6500, 2600 + text.length * 45));
}
function dismiss(node) { node.classList.add('out'); setTimeout(() => node.remove(), 320); }

/** Create the layer once and subscribe to the bus. Called by hud.js and menus.js; whichever loads first wins. */
export function initToasts(G) {
  if (layer) return;
  loadCss('css/ui.css');
  layer = el('div', { class: 'zh-toasts', 'aria-live': 'polite' });
  G.uiRoot.append(layer);
  G.bus.on('ui:toast', (p) => show(p?.text, p || {}));
  G.bus.on('achievement', (p) => show(p?.title || 'Achievement unlocked', { kind: 'good', icon: 'medal', title: 'Achievement', ms: 5200 }));
  // in menus the HUD is hidden, so toasts sit low and out of the way of the screen header
  G.bus.on('game:mode', ({ mode }) => layer.classList.toggle('in-menu', mode !== 'play' && mode !== 'cutscene'));
  layer.classList.toggle('in-menu', G.state.mode !== 'play' && G.state.mode !== 'cutscene');
}
