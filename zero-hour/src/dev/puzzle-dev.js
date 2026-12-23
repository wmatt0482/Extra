// Dev helper for stream PUZZLES. puzzles.js loads it when the URL has ?puzzle=, ?wrist=, ?shop= or ?puzzledev.
//   play.html?dev=1&arena=1&vlock=1&puzzle=load-balance&level=4[&seed=7][&pid=m1.transformer]   open a terminal
//   ...&wrist=overcharge | decrypt | cache                                                       open the LINK wrist computer
//   ...&shop=1                                                                                   open Tess's counter
// It also adds G.puzzles.debug, which plays a terminal through its real event handlers (pointer and key
// events on the real elements), so tools/shot.cjs --eval and tools/puzzle-run.cjs can solve every type.
import { params } from '../core/util.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CODES = { ' ': 'Space', '.': 'Period', '-': 'Minus', '/': 'Slash', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Escape: 'Escape', Tab: 'Tab' };
const codeOf = (k) => CODES[k] || (/^\d$/.test(k) ? 'Digit' + k : /^[a-zA-Z]$/.test(k) ? 'Key' + k.toUpperCase() : k);

/** Send one key through the page the way the browser would: to the focused element, bubbling to window. */
export function pressKey(k, opts = {}) {
  const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
  const init = { key: k, code: codeOf(k), bubbles: true, cancelable: true, ...opts };
  target.dispatchEvent(new KeyboardEvent('keydown', init));
  target.dispatchEvent(new KeyboardEvent('keyup', init));
}
const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
function pointer(type, x, y, el) {
  const target = el || document.elementFromPoint(x, y) || document.body;
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
}
function click(el) { const p = mid(el); pointer('pointerdown', p.x, p.y, el); pointer('pointerup', p.x, p.y, el); el.click(); }
async function drag(el, to) {
  const a = mid(el), b = to.nodeType ? mid(to) : to;
  pointer('pointerdown', a.x, a.y, el);
  for (let i = 1; i <= 4; i++) pointer('pointermove', a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4);
  pointer('pointerup', b.x, b.y);
  await sleep(0);
}

export default function install(G) {
  const P = G.puzzles;

  /** The current step's solution as serialisable actions for an outside driver (Playwright). */
  function actions() {
    const t = P.current;
    if (!t || t.solved || t.already) return [];
    document.querySelectorAll('[data-zp-act]').forEach((e) => e.removeAttribute('data-zp-act'));
    let n = 0;
    const tag = (el) => { if (!el.dataset.zpAct) el.dataset.zpAct = 'a' + n++; return `[data-zp-act="${el.dataset.zpAct}"]`; };
    return (t.view.solve?.(t.step) || []).map((a) => {
      if (a.type) return { do: 'type', sel: tag(a.type), text: String(a.text), enter: !!a.enter };
      if (a.drag) return a.to.nodeType ? { do: 'drag', sel: tag(a.drag), to: tag(a.to) } : { do: 'dragpt', sel: tag(a.drag), x: a.to.x, y: a.to.y };
      if (a.click) return { do: 'click', sel: tag(a.click) };
      if (a.key) return { do: 'key', key: a.key, times: a.times || 1, sel: a.on ? tag(a.on) : null };
      return a;
    });
  }

  /** Play the current step with synthetic pointer and key events, then press the confirm button. */
  async function run({ confirm = true } = {}) {
    const t = P.current;
    if (!t || t.solved || t.already) return false;
    for (const a of t.view.solve?.(t.step) || []) {
      if (a.type) { click(a.type); pressKey('Delete'); for (const ch of String(a.text)) pressKey(ch); if (a.enter) pressKey('Enter'); }
      else if (a.drag) await drag(a.drag, a.to);
      else if (a.click) click(a.click);
      else if (a.key) { if (a.on) click(a.on); for (let i = 0; i < (a.times || 1); i++) pressKey(a.key, a.shift ? { shiftKey: true } : {}); }
      await sleep(0);
    }
    if (confirm) click(t.goBtn);
    return true;
  }

  /** Solve the open terminal step by step. Returns { type, level, steps, solved, statuses }. */
  async function solveAll() {
    const t = P.current;
    if (!t) return { solved: false, error: 'no terminal open' };
    const statuses = [];
    for (let guard = 0; guard < 12 && !t.solved; guard++) {
      const step = t.step;
      await run();
      statuses.push(`${step + 1}: ${t.status.dataset.kind} ${t.status.textContent}`);
      if (t.status.dataset.kind !== 'ok') break;
      for (let w = 0; w < 60 && t.busy; w++) await sleep(25);
    }
    return { type: t.type, level: t.level, steps: t.model.steps.length, solved: t.solved, statuses, flag: G.flags.get(`terminal.${t.id}`), result: t.result };
  }

  /** Submit a deliberately wrong answer on the current step (types 999 into the step's readout when it has one). */
  async function miss() {
    const t = P.current; if (!t) return null;
    const p = t.view.primary?.();
    if (p?.el) { click(p.el); pressKey('Delete'); for (const ch of '999') pressKey(ch); }
    click(t.goBtn);
    await sleep(0);
    return { kind: t.status.dataset.kind, text: t.status.textContent, misses: t.misses[t.step] };
  }

  /** Type an answer on the wrist through the real key path. `answer` defaults to the correct one. */
  async function wristAnswer(answer) {
    const s = G.wrist?.current; if (!s) return null;
    const text = String(answer ?? s.problem.answer);
    for (const ch of text) pressKey(ch);
    pressKey('Enter');
    return { typed: text, phase: G.wrist.current?.phase ?? 'closed', cores: G.charge.cores };
  }

  P.debug = { actions, run, solveAll, miss, pressKey, wristAnswer, sleep };

  // --- URL commands, once the session is running --------------------------------------------------
  const go = () => {
    if (params.has('puzzle')) {
      const type = params.get('puzzle');
      const level = params.has('level') ? Number(params.get('level')) : undefined;
      const seed = params.has('seed') ? Number(params.get('seed')) : undefined;
      const extra = {};
      for (const [k, v] of params) if (k.startsWith('p.')) extra[k.slice(2)] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
      P.open({ id: params.get('pid') || `dev.${type}`, type, level, seed, ...extra }, { onSolved: (r) => console.info('[puzzle-dev] solved', JSON.stringify(r)), onClose: (r) => console.info('[puzzle-dev] closed', JSON.stringify(r)) });
    } else if (params.has('wrist')) {
      const type = params.get('wrist') || 'overcharge';
      if (params.has('cores')) G.charge.set(Number(params.get('cores')));
      const fake = { id: 'aegis-07', type: 'aegis', shielded: true, alive: true };
      if (type === 'decrypt' && !G.enemies) G.wrist.open({ type, enemy: fake, onSolved: () => console.info('[puzzle-dev] decrypted') });
      else G.wrist.open({ type, title: type === 'cache' ? 'Cache lock' : undefined, onSolved: (r) => console.info('[puzzle-dev] wrist solved', JSON.stringify(r || {})) });
    } else if (params.has('shop')) {
      if (params.has('level')) G.shop?.setLevel?.(Number(params.get('level')));
      if (params.has('credits')) { const want = Number(params.get('credits')), have = G.economy?.credits ?? want; if (want > have) G.economy?.add?.(want - have, 'dev'); }
      G.shop?.open(params.get('shop') && params.get('shop') !== '1' ? params.get('shop') : 'okafor', { item: params.get('item') || undefined });
    }
  };
  if (G.session?.active) setTimeout(go, 0); else G.bus.once('session:start', () => setTimeout(go, 0));
}
