// Key bindings: labels, conflict rules and persistence (stream UI). The input core holds the live bindings and
// G.input.rebind changes them; this module remembers the player's changes in the profile slice 'controls'
// ({ bindings: { action: [codes] } }) and applies them at boot and whenever the profile changes.
import { keyName } from './dom.js';

/** Display groups for the controls screen. Actions missing from G.input.bindings() are skipped. */
export const BINDING_GROUPS = [
  ['Movement', [['moveF', 'Move forward'], ['moveB', 'Move back'], ['moveL', 'Strafe left'], ['moveR', 'Strafe right'], ['jump', 'Jump and climb'], ['sprint', 'Sprint'], ['crouch', 'Crouch']]],
  ['Combat', [['fire', 'Fire'], ['ads', 'Aim'], ['reload', 'Reload'], ['melee', 'Melee'], ['weapon1', 'Weapon 1'], ['weapon2', 'Weapon 2'], ['weapon3', 'Weapon 3'], ['weapon4', 'Weapon 4'], ['weaponNext', 'Next weapon'], ['weaponPrev', 'Previous weapon']]],
  ['LINK and abilities', [['wrist', 'LINK wrist computer'], ['abilityOvercharge', 'Overcharge'], ['abilityShield', 'Shield'], ['abilityFocus', 'Focus'], ['abilityNova', 'Nova'], ['interact', 'Interact'], ['flashlight', 'Flashlight'], ['heal', 'Use medkit']]],
  ['Interface', [['map', 'Map'], ['journal', 'Journal'], ['inventory', 'Inventory'], ['pause', 'Pause']]],
];
/** Codes that can never be assigned (Esc always pauses and cancels). */
export const RESERVED = new Set(['Escape', 'MetaLeft', 'MetaRight', 'ContextMenu', 'F5', 'F11', 'F12']);
const FIXED = { pause: 'Escape' };      // action -> code that must stay in slot 0

/** Human label for an action id. */
export function actionLabel(action) {
  for (const [, list] of BINDING_GROUPS) for (const [a, label] of list) if (a === action) return label;
  return action.replace(/([A-Z0-9])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}
export const isFixed = (action, slot) => FIXED[action] != null && slot === 0;

/**
 * Put `code` in `slot` (0 or 1) of `action`, resolving conflicts: a key serves one action, so the other action
 * gives it up and, when that would leave it empty, takes the key this slot held before (a swap).
 * Pass code null to clear the slot. Returns a sentence describing what else changed, or ''.
 */
export function assign(G, action, slot, code) {
  const all = G.input.bindings();
  const mine = (all[action] || []).slice();
  const prev = mine[slot] || null;
  let note = '';
  if (isFixed(action, slot) || (code && RESERVED.has(code))) return 'That key is reserved.';
  if (code == null) { mine.splice(slot, 1); G.input.rebind(action, mine); save(G); return ''; }
  if (mine.includes(code)) { const other = mine.indexOf(code); if (other !== slot) { mine[other] = prev; mine[slot] = code; G.input.rebind(action, mine.filter(Boolean)); save(G); } return ''; }
  for (const [other, codes] of Object.entries(all)) {
    if (other === action || !codes.includes(code)) continue;
    if (FIXED[other] === code) return `${keyName(code)} always belongs to ${actionLabel(other)}.`;
    let rest = codes.filter((c) => c !== code);
    if (!rest.length && prev) { rest = [prev]; note = `Swapped with ${actionLabel(other)}, which now uses ${keyName(prev)}.`; }
    else note = rest.length ? `${keyName(code)} no longer triggers ${actionLabel(other)}.` : `${actionLabel(other)} has no key now. Give it one.`;
    G.input.rebind(other, rest);
  }
  mine[slot > mine.length ? mine.length : slot] = code;
  G.input.rebind(action, mine.filter(Boolean));
  save(G);
  return note;
}

/** Remember the current bindings in the active profile (does nothing without one). */
export function save(G) {
  if (!G.save.active()) return;
  const s = G.save.slice('controls', { bindings: {} });
  s.bindings = G.input.bindings();
  G.save.commit();
}
/** Back to the defaults in src/core/input.js. */
export function resetBindings(G) {
  G.input.resetBindings?.();
  if (G.save.active() && G.save.hasSlice?.('controls')) { G.save.slice('controls', { bindings: {} }).bindings = {}; G.save.commit(); }
  G.bus.emit('input:rebound', { action: null, codes: [] });
}
function apply(G) {
  if (!G.save.active() || !G.save.hasSlice?.('controls')) return;
  const saved = G.save.slice('controls', { bindings: {} }).bindings || {};
  const live = G.input.bindings();
  for (const [action, codes] of Object.entries(saved)) {
    if (!live[action] || !Array.isArray(codes)) continue;                 // an action that no longer exists
    if (FIXED[action] && codes[0] !== FIXED[action]) continue;
    if (JSON.stringify(live[action]) !== JSON.stringify(codes)) G.input.rebind(action, codes);
  }
}
/** Apply the saved bindings now and on every profile change. */
export function initBindings(G) {
  apply(G);
  G.bus.on('profile:changed', () => { G.input.resetBindings?.(); apply(G); });
}
