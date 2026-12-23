// Stream PUZZLES. G.puzzles (contract 5.11): full-screen HELIX terminals, one per repair in the district.
//   G.puzzles.open({ id, type, title?, level?, seed?, ...params }, { onSolved, onClose })
// Opening sets mode 'terminal' and input context 'terminal' and frees the pointer. Solving sets the flag
// terminal.<id> (and terminal.<id>.result, a single digit), emits terminal:solved and calls onSolved.
// Esc steps away with no penalty; the terminal keeps its numbers and progress for the rest of the session.
import { mathFor } from './mathlite.js';
import { Terminal } from './frame.js';
import { params } from '../core/util.js';
import keypad from './types/keypad.js';
import loadBalance from './types/load-balance.js';
import battery from './types/battery.js';
import flowRatio from './types/flow-ratio.js';
import fractionRoute from './types/fraction-route.js';
import sequence from './types/sequence.js';
import dishAngle from './types/dish-angle.js';
import cableMeasure from './types/cable-measure.js';
import percentLoad from './types/percent-load.js';
import calibrate from './types/calibrate.js';
import distribute from './types/distribute.js';
import decimalFix from './types/decimal-fix.js';

const DEFS = [keypad, loadBalance, battery, flowRatio, fractionRoute, sequence, dishAngle, cableMeasure, percentLoad, calibrate, distribute, decimalFix];
const TYPES = Object.fromEntries(DEFS.map((d) => [d.type, d]));

export default {
  name: 'puzzles', always: true,

  init(G) {
    const M = mathFor(G);
    const sessions = new Map();          // terminal id -> Terminal (kept while unsolved, so Esc loses nothing)
    let active = null, virtualLock = false, opener = null;

    if (!document.querySelector('link[data-zp]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.zp = '1';
      l.href = new URL('../../css/puzzle.css', import.meta.url).href; document.head.appendChild(l);
    }

    const hooks = {
      close: () => close(),
      solved(t) {
        const result = t.result;
        G.flags?.set(`terminal.${t.id}`, true);
        if (result != null) G.flags?.set(`terminal.${t.id}.result`, result);
        G.bus.emit('terminal:solved', { id: t.id, type: t.type, result });
        try { t.cbs.onSolved?.({ id: t.id, type: t.type, result }); } catch (e) { console.error('[puzzles] onSolved threw', e); }
      },
    };

    /**
     * Open a terminal.
     * @param {{ id: string, type: string, title?: string, level?: number, seed?: number, briefing?: string, who?: string, showResult?: boolean, replay?: boolean }} spec
     *   plus per-type parameters (see each file in types/). Without `level` the math engine's level for the type's skill is used.
     * @param {{ onSolved?: (r: { id: string, type: string, result: number|null }) => void, onClose?: (r: { id: string, solved: boolean }) => void }} [cbs]
     * @returns {boolean} false for an unknown type
     */
    function open(spec, cbs = {}) {
      const def = spec && TYPES[spec.type];
      if (!def) { console.warn('[puzzles] unknown terminal type', spec?.type); return false; }
      if (active) close();
      const id = String(spec.id ?? `${spec.type}.${spec.seed ?? 0}`);
      let t = sessions.get(id);
      if (t && (t.type !== def.type || (spec.level != null && Math.round(spec.level) !== t.level) || (spec.seed != null && (Number(spec.seed) >>> 0) !== t.seed) || t.solved)) { t.destroy(); sessions.delete(id); t = null; }
      if (!t) {
        try { t = new Terminal(G, M, def, { ...spec, id }, hooks); }
        catch (e) { console.error(`[puzzles] could not build terminal "${id}" (${spec.type})`, e); return false; }
        sessions.set(id, t);
      }
      t.cbs = cbs || {};
      active = t;
      opener = document.activeElement;
      virtualLock = !!G.input.locked && document.pointerLockElement !== G.canvas;
      G.setMode('terminal');
      G.input.setContext('terminal');
      G.input.unlock();
      (G.uiRoot || document.body).append(t.root);
      t.onShow();
      G.bus.emit('terminal:open', { id, type: def.type });
      G.bus.emit('ui:open', {});
      return true;
    }

    /** Close the open terminal (no penalty; an unsolved terminal keeps its state). */
    function close() {
      if (!active) return;
      const t = active; active = null;
      t.onHide();
      t.root.remove();
      if (G.state.mode === 'terminal') {
        G.setMode('play');
        G.input.setContext('game');
        if (virtualLock) G.input.setVirtualLock?.(true); else G.input.lock?.();
      }
      G.canvas?.focus?.({ preventScroll: true });
      G.bus.emit('terminal:closed', { id: t.id, type: t.type, solved: t.solved || t.already });
      G.bus.emit('ui:close', {});
      try { t.cbs.onClose?.({ id: t.id, solved: t.solved || t.already }); } catch (e) { console.error('[puzzles] onClose threw', e); }
      if (t.solved || t.already) { sessions.delete(t.id); t.destroy(); }
      opener = null;
    }

    // While a terminal is open it owns the keyboard: nothing typed here reaches the game's bindings
    // (Tab would open the inventory, Esc the pause menu).
    addEventListener('keydown', (e) => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
      e.stopPropagation();
      if (active.key(e)) e.preventDefault();
    }, true);
    addEventListener('keyup', (e) => { if (active && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); }, true);
    G.bus.on('game:mode', ({ mode }) => { if (active && mode !== 'terminal') close(); });

    G.puzzles = {
      /** The terminal type ids. */
      types: Object.keys(TYPES),
      /** Title, header label and skill candidates of a type. */
      info: (type) => { const d = TYPES[type]; return d ? { type: d.type, title: d.title, system: d.system, skills: d.skills } : null; },
      open, close,
      get isOpen() { return !!active; },
      /** The open Terminal (frame.js) or null. */
      get current() { return active; },
      /** Result digit of a solved terminal, or null. */
      result: (id) => G.flags?.get(`terminal.${id}.result`, null) ?? null,
      /** Forget in-progress terminals (session end). */
      clear() { close(); for (const t of sessions.values()) t.destroy(); sessions.clear(); },
    };
    this._tick = (dt) => { if (active) active.tick(dt); };
  },

  async ready(G) {
    if (['puzzle', 'puzzles', 'wrist', 'shop', 'puzzledev'].some((k) => params.has(k))) {
      try { (await import('../dev/puzzle-dev.js')).default(G); } catch (e) { console.error('[puzzles] dev helper failed', e); }
    }
  },
  reset(G) { G.puzzles?.clear(); },
  update(dt) { this._tick?.(dt); },
};
