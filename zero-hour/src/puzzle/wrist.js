// Stream PUZZLES. The LINK wrist computer (G.wrist, contract 5.11).
// Q raises the wrist, the world slows, and the player types answers to earn charge cores (overcharge),
// drop an encrypted shield (decrypt), confirm where they are (travel, see game/pacer.js) or open a lock (cache, deal, custom). The display is a canvas handed
// to G.viewmodel.setWristScreen; without a viewmodel the same canvas is shown in a DOM panel, lower left.
import { mathFor, hashStr } from './mathlite.js';
import { createWristScreen, THEMES } from './wrist-screen.js';
import { params } from '../core/util.js';
import { pictureSpot, pictureUpFront } from './wrist-pictures.js';
import { spoken, canSpeak, say as speak, hush } from '../core/speech.js';

const BASE_SCALE = 0.2;      // time scale while the wrist is up (contract)
const DEEP_SCALE = 0.05;     // after a few seconds of thinking the dilation deepens, so slow thinkers are not punished
const DEEP_AFTER = 3, DEEP_RAMP = 3;
const DECRYPT_SECONDS = 12;
const STREAK_BONUS_EVERY = 3;
const HOLD_RIGHT = 0.6, HOLD_DONE = 0.85;
const OFFER_HELP_AFTER = 9;     // seconds of thinking before the display points out the hint key
const LABELS = { overcharge: 'OVERCHARGE', decrypt: 'DECRYPT', cache: 'CACHE LOCK', deal: 'DEAL CHECK', travel: 'POSITION CHECK', custom: 'LINK' };

/** "AEGIS-07" from an enemy record: its unit number if it has one, else digits from its id. */
function unitName(enemy) {
  if (!enemy) return 'UNIT';
  const type = String(enemy.type || 'unit').toUpperCase();
  let n = enemy.unit;
  if (n == null) { const m = /(\d+)\D*$/.exec(String(enemy.id ?? '')); n = m ? +m[1] % 100 : (hashStr(String(enemy.id ?? type)) % 89) + 10; }
  return `${type}-${String(n).padStart(2, '0')}`;
}

export default {
  name: 'wrist', always: true,

  init(G) {
    const M = mathFor(G);
    const css = getComputedStyle(document.documentElement);
    const fonts = { display: css.getPropertyValue('--zh-display').trim() || 'sans-serif', mono: css.getPropertyValue('--zh-mono').trim() || 'monospace' };
    const screen = createWristScreen(fonts);
    const draw = {};                 // state object reused for every redraw
    const pending = {};              // an unanswered problem per context survives closing the wrist
    let S = null;                    // the open session
    let texture = null, textureWanted = false, panel = null, live = null;
    let toCheck = null;              // metres to the next position check, in steps of 50 (idle display), or null
    let streak = 0, closedFrame = -9, dirty = true, caretOn = true, pop = null, lastPct = -1;

    if (!document.querySelector('link[data-zp]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.zp = '1';
      l.href = new URL('../../css/puzzle.css', import.meta.url).href; document.head.appendChild(l);
    }
    document.fonts?.ready?.then(() => { dirty = true; });

    const useDom = () => !G.viewmodel?.setWristScreen || params.has('wristdom') || G.settings?.get('largeText');
    function ensureOutput() {
      if (G.viewmodel?.setWristScreen && !texture && !textureWanted) {
        textureWanted = true;
        import('three').then((THREE) => {
          texture = new THREE.CanvasTexture(screen.canvas);
          texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.generateMipmaps = true;
          G.viewmodel.setWristScreen(texture); dirty = true;
        }).catch((e) => { console.warn('[wrist] could not create the screen texture', e); });
      }
      if (useDom() && !panel) {
        panel = document.createElement('div'); panel.className = 'zp-wristdom'; panel.setAttribute('aria-hidden', 'true');
        const bezel = document.createElement('div'); bezel.className = 'zp-wristdom-bezel';
        bezel.append(screen.canvas); panel.append(bezel);
        (G.uiRoot || document.body).append(panel);
      }
      if (!live) { live = document.createElement('div'); live.className = 'zp-sr'; live.setAttribute('aria-live', 'polite'); (G.uiRoot || document.body).append(live); }
    }
    const say = (text) => { if (live) live.textContent = text; };

    const elapsed = () => (S ? S.spent + (performance.now() - S.shownAt) : 0);

    function setHint(text, kind = 'hint') { if (!S) return; S.hint = text || null; S.hintKind = kind; S.hintAt = G.time.real; dirty = true; if (text) say(text); }

    // --- help the player can ask for: H is a hint (with a picture where there is one), R reads the problem aloud ---
    const lettersFree = () => S?.problem?.answerType !== 'text';       // a few problems are answered in letters: there H and R are typed
    const hintCount = (p) => (p.hints?.length || (p.local ? 1 : 0));
    function readAloud(text) { return speak(text, { volume: (G.settings?.get('volMaster') ?? 1) * (G.settings?.get('volVoice') ?? 1) }); }
    function giveHint() {
      const s = S, p = s.problem, n = s.hintN;
      s.hints++; s.helped = true; s.offered = true;
      if (n < hintCount(p)) { s.hintN++; setHint(M.hint(p, n) || 'Take it one step at a time.', 'hint'); }
      else if (p.explain) setHint(String(p.explain), 'explain');
      else setHint(M.hint(p, Math.max(0, n - 1)) || 'Take it one step at a time.', 'hint');
      G.bus.emit('wrist:hint', { context: s.type, n: s.hintN });
      if (G.settings?.get('readMath')) readAloud(spoken(s.hint));
    }

    function ask(problem, kept) {
      S.problem = problem; S.input = ''; S.phase = 'ask'; S.fb = null;
      S.misses = kept?.misses || 0; S.hints = kept?.hints || 0; S.spent = kept?.spent || 0; S.shownAt = performance.now();
      S.hint = kept?.hint || null; S.hintKind = kept?.hintKind || 'hint'; S.hintAt = -9;
      S.hintN = kept?.hintN || 0; S.helped = !!kept?.helped; S.offered = S.hints > 0;
      if (!kept) { if (!M.live || problem.local) G.bus.emit('math:asked', { problem, context: S.type }); }
      say(`${LABELS[S.type]}. ${problem.prompt}`);
      if (G.settings?.get('readMath')) readAloud(spoken(problem.prompt));
      dirty = true;
    }
    function nextProblem(given) {
      const kept = pending[S.key]; delete pending[S.key];
      if (kept) return ask(kept.problem, kept);
      ask(given || M.next({ context: S.type, skill: S.skill, strand: S.strand }));
    }

    function after(seconds, fn) { S.after = fn; S.afterAt = G.time.real + seconds; }

    function reward() {
      const s = S;
      if (s.type === 'overcharge') {
        const clean = s.misses === 0;
        streak = clean ? streak + 1 : 0;
        const before = G.charge.cores;
        let gained = G.charge.add(1);
        const bonus = clean && streak > 0 && streak % STREAK_BONUS_EVERY === 0;
        if (bonus) gained += G.charge.add(1);
        if (gained > 0) pop = { from: before, to: before + gained, at: G.time.real };
        const full = G.charge.cores >= G.charge.max;
        s.fb.text = gained === 0 ? 'CORES FULL' : bonus && gained > 1 ? '+2 CORES' : '+1 CORE';
        if (bonus && gained > 1) setHint(`Streak of ${streak}: bonus core stored.`, 'info');
        else if (full) setHint('All cores charged. Spend one, then come back for more.', 'info');
        else setHint(null);
        if (full) { s.finished = true; after(HOLD_DONE, () => close(false)); }
        else after(HOLD_RIGHT, () => nextProblem());
        return;
      }
      if (s.type === 'decrypt') {
        try { G.enemies?.decrypt?.(s.enemy, DECRYPT_SECONDS); } catch (e) { console.warn('[wrist] decrypt failed', e); }
        s.fb.text = 'SHIELD DOWN'; s.finished = true;
        setHint(`${unitName(s.enemy)} is exposed for ${DECRYPT_SECONDS} seconds. Fire.`, 'info');
        after(HOLD_DONE, () => { close(false); s.onSolved?.({ enemy: s.enemy }); });
        return;
      }
      if (s.type === 'travel') {
        const before = G.charge.cores, gained = G.charge.add(1);
        if (gained > 0) pop = { from: before, to: before + gained, at: G.time.real };
        if (s.credits) G.economy?.add?.(s.credits, 'position');
        s.fb.text = 'POSITION SET'; s.finished = true;
        setHint([gained > 0 && '1 charge core', s.credits && `${s.credits} credits`].filter(Boolean).join(' and ') + ' stored.', 'info');
        after(HOLD_DONE + 0.35, () => { close(false); s.onSolved?.({ misses: s.totalMisses }); });
        return;
      }
      s.done++;
      if (s.done >= s.count) {
        s.fb.text = s.type === 'cache' ? 'UNLOCKED' : s.type === 'deal' ? 'DEAL' : 'DONE'; s.finished = true; setHint(null);
        after(HOLD_DONE, () => { close(false); s.onSolved?.({ solved: s.done, misses: s.totalMisses }); });
      } else { s.fb.text = `${s.done} OF ${s.count}`; setHint(null); after(HOLD_RIGHT, () => nextProblem()); }
    }

    function submit() {
      const s = S, p = s.problem;
      if (!s.input || /^[-.]$/.test(s.input)) { setHint('Type an answer, then press Enter.', 'info'); return; }
      const res = M.check(p, s.input);
      const ms = Math.round(elapsed());
      if (res.empty || res.invalid) { s.fb = { kind: 'close', at: G.time.real }; setHint(res.nudge || 'Type a number, then press Enter.', 'info'); return; }
      if (res.correct) {
        M.record(p, { correct: true, ms, hints: s.hints, context: s.type, input: s.input });
        s.phase = 'right'; s.fb = { kind: 'right', at: G.time.real, text: 'CORRECT' };
        G.bus.emit('wrist:answer', { correct: true, context: s.type });
        reward(); dirty = true;
        return;
      }
      if (res.close) {                                           // right idea, wrong form: nudge, no miss
        s.fb = { kind: 'close', at: G.time.real };
        setHint(typeof res.close === 'string' ? res.close : 'Close. Check the form of your answer and send it again.', 'info');
        return;
      }
      M.record(p, { correct: false, ms, hints: s.hints, context: s.type, input: s.input });
      s.misses++; s.totalMisses++; s.hints++; s.helped = true; s.offered = true; if (s.type === 'overcharge') streak = 0;
      s.fb = { kind: 'wrong', at: G.time.real }; s.input = '';
      G.bus.emit('wrist:answer', { correct: false, context: s.type });
      if (s.misses >= 3) setHint(`${p.explain ? p.explain + '. ' : ''}The answer is ${res.canonical ?? p.answer}. Type it to carry on.`, 'explain');
      else if (s.misses === 2 && p.explain) setHint(String(p.explain), 'explain');
      else setHint([res.nudge, M.hint(p, s.hintN++)].filter(Boolean).join(' ') || 'Not quite. Check it once more.', 'hint');
      if (G.settings?.get('readMath')) readAloud(spoken(s.hint));
    }

    function type(ch) {
      const s = S; let v = s.input;
      const text = s.problem?.answerType === 'text';
      if (v.length >= (text ? 14 : 10)) return false;
      const seg = v.slice(Math.max(v.lastIndexOf('/'), v.lastIndexOf(' ')) + 1);       // the number being typed
      if (ch >= '0' && ch <= '9') v += ch;
      else if (ch === '-') { if (v === '') v = '-'; else if (v === '-') v = ''; else if (text) v += ch; else return false; }
      else if (ch === '.') { if (seg.includes('.')) return false; v += seg === '' || seg === '-' ? '0.' : '.'; }
      else if (ch === '/') { if (v.includes('/') || !/\d$/.test(v)) return false; v += '/'; }
      else if (ch === ' ') { if (!/\d$/.test(v) || (!text && (v.includes(' ') || v.includes('/')))) return false; v += ' '; }
      else if (text && /^[a-zA-Z:<>=]$/.test(ch)) v += ch;
      else return false;
      s.input = v; return true;
    }

    const NUMPAD = { NumpadDivide: '/', NumpadSubtract: '-', NumpadDecimal: '.', NumpadEnter: 'Enter' };
    function onKey(e) {
      if (!S || e.ctrlKey || e.metaKey || e.altKey) return;
      let k = NUMPAD[e.code] || e.key;
      if (k === ',') k = '.';
      const text = S.problem?.answerType === 'text';
      if (k === 'Escape') { e.preventDefault(); if (!e.repeat) close(true); return; }
      if (!text && !e.repeat && G.input.bindings().wrist?.includes(e.code)) { e.preventDefault(); close(true); return; }
      if (S.phase !== 'ask') return;
      if (k === 'Enter') { e.preventDefault(); if (!e.repeat) submit(); return; }
      if (k === 'Backspace') { e.preventDefault(); if (S.input) { S.input = S.input.slice(0, -1); dirty = true; G.bus.emit('wrist:key', { key: 'erase' }); } return; }
      if (k === 'Delete') { e.preventDefault(); S.input = ''; dirty = true; return; }
      if (e.repeat || k.length !== 1) return;
      if (k === '?' || (lettersFree() && (k === 'h' || k === 'H'))) { e.preventDefault(); giveHint(); return; }
      if (lettersFree() && (k === 'r' || k === 'R')) { e.preventDefault(); if (!readAloud(spoken(S.hint && S.hintKind !== 'info' ? `${S.problem.prompt} . ${S.hint}` : S.problem.prompt))) setHint('This browser has no voice to read with.', 'info'); return; }
      if (type(k)) { e.preventDefault(); dirty = true; caretOn = true; G.bus.emit('wrist:key', { key: k }); }
    }
    G.input.onKey(onKey);
    // Esc belongs to the wrist while it is up: keep it from also opening the pause menu.
    addEventListener('keydown', (e) => { if (S && e.key === 'Escape' && !e.repeat) { e.stopPropagation(); e.preventDefault(); close(true); } }, true);

    /**
     * Open the wrist computer.
     * @param {{ type?: 'overcharge'|'decrypt'|'cache'|'deal'|'travel'|'custom', enemy?: object, skill?: string, strand?: string, title?: string,
     *   sub?: string, count?: number, credits?: number, problem?: object, onSolved?: Function, onCancel?: Function }} opts
     *   `count` problems must be solved for cache / deal / custom (default 2 for cache, else 1); `problem` supplies the first one.
     * @returns {boolean} false when it cannot open (not in play)
     */
    function open(opts = {}) {
      if (G.state.mode !== 'play') return false;
      if (S) close(true);
      const type = LABELS[opts.type] ? opts.type : 'overcharge';
      S = {
        type, key: type + (opts.id ? ':' + opts.id : opts.title ? ':' + opts.title : ''), enemy: opts.enemy || null, title: opts.title || null, sub: opts.sub || null, credits: opts.credits || 0,
        skill: opts.skill, strand: opts.strand, count: type === 'overcharge' ? Infinity : type === 'decrypt' ? 1 : Math.max(1, opts.count ?? (type === 'cache' ? 2 : 1)),
        done: 0, totalMisses: 0, onSolved: opts.onSolved, onCancel: opts.onCancel, finished: false,
        problem: null, input: '', phase: 'ask', fb: null, after: null, afterAt: 0, scale: BASE_SCALE,
      };
      ensureOutput();
      G.input.setContext('wrist');
      G.time.setScale('wrist', BASE_SCALE);
      try { G.viewmodel?.setWristRaised?.(true); } catch { /* viewmodel is optional */ }
      panel?.classList.add('open');
      nextProblem(opts.problem);
      G.bus.emit('wrist:open', { context: type });
      return true;
    }

    /** Lower the wrist. An unanswered problem is kept for the next time this context opens. */
    function close(cancel = true) {
      if (!S) return;
      const s = S; S = null;
      if (!s.finished && s.phase === 'ask' && s.problem) pending[s.key] = { problem: s.problem, misses: s.misses, hints: s.hints, spent: s.spent + (performance.now() - s.shownAt), hint: s.hint, hintKind: s.hintKind, hintN: s.hintN, helped: s.helped };
      G.time.clearScale('wrist');
      try { G.viewmodel?.setWristRaised?.(false); } catch { /* optional */ }
      if (G.input.context === 'wrist') G.input.setContext('game');
      closedFrame = G.time.frame; dirty = true; lastPct = -1;
      hush();
      panel?.classList.remove('open');
      say('');
      G.bus.emit('wrist:close', { context: s.type });
      if (cancel && !s.finished) s.onCancel?.();
    }

    function openFromKey() {
      let target = null;
      try { target = G.enemies?.shieldedTarget?.() || null; } catch { target = null; }
      return target ? open({ type: 'decrypt', enemy: target }) : open({ type: 'overcharge' });
    }

    function redraw() {
      const d = draw, now = G.time.real;
      d.cores = G.charge.cores; d.max = G.charge.max;
      d.pop = pop ? { from: pop.from, to: pop.to, age: now - pop.at } : null;
      d.closeKey = G.input.label('wrist') || 'Q';
      if (S) {
        d.view = 'ask'; d.label = S.title ? String(S.title).toUpperCase() : LABELS[S.type];
        d.sub = S.sub ? String(S.sub).toUpperCase()
          : S.type === 'decrypt' ? `${unitName(S.enemy).replace('-', ' UNIT ')} · SHIELD ENCRYPTED`
          : S.type === 'travel' ? 'SOLVE TO CONFIRM WHERE YOU ARE'
          : S.type === 'overcharge' ? (G.charge.cores >= G.charge.max && S.phase === 'ask' ? 'CORES FULL · PRACTICE ROUND' : 'SOLVE TO STORE A CHARGE CORE')
          : S.count > 1 ? `${S.type === 'cache' ? 'TUMBLER' : 'CHECK'} ${Math.min(S.done + 1, S.count)} OF ${S.count}` : S.type === 'deal' ? 'WORK OUT THE PRICE' : 'SOLVE TO CONTINUE';
        d.prompt = S.problem?.prompt || ''; d.unit = S.problem?.unit || ''; d.visual = S.problem?.visual || null; d.helped = S.helped;
        d.footer = `ENTER SEND    ${lettersFree() ? 'H' : '?'} HINT    ${lettersFree() && canSpeak() ? 'R READ    ' : ''}${d.closeKey} CLOSE`;
        d.input = S.input; d.caret = caretOn && S.phase === 'ask';
        d.hint = S.hint; d.hintKind = S.hintKind; d.hintAge = now - S.hintAt;
        d.fb = S.fb ? { kind: S.fb.kind, age: now - S.fb.at, text: S.fb.text } : null;
        d.streak = S.type === 'overcharge' ? streak : 0; d.scale = S.scale;
      } else {
        d.view = 'idle'; d.label = 'LINK'; d.sub = 'FIELD COMPUTER'; d.fb = null;
        const full = G.charge.cores >= G.charge.max;
        d.idleTitle = full ? 'CHARGED' : 'READY';
        d.idleLine = `${d.closeKey}  ·  ${full ? 'CORES FULL' : 'OVERCHARGE'}`;
        d.idleSub = toCheck == null ? 'SOLVE TO STORE CHARGE CORES' : toCheck > 0 ? `POSITION CHECK IN ${toCheck} M` : 'POSITION CHECK DUE';
      }
      screen.draw(d);
      if (texture) texture.needsUpdate = true;
      dirty = false;
    }

    const hud = { action: 'overcharge', label: 'OVERCHARGE', key: 'Q', target: null, full: false, open: false };
    let hudFrame = -1;

    G.wrist = {
      open, close,
      /** True while the wrist is raised. */
      get isOpen() { return !!S; },
      /** The session in progress (type, problem, input, phase) or null. For the HUD and for tests. */
      get current() { return S; },
      /**
       * What the wrist key would do right now, for the HUD prompt. The same object is reused on every read.
       * @returns {{ action: 'overcharge'|'decrypt'|'close', label: string, key: string, target: object|null, full: boolean, open: boolean }}
       */
      get prompt() {
        if (hudFrame === G.time.frame) return hud;
        hudFrame = G.time.frame;
        hud.key = G.input.label('wrist') || 'Q'; hud.open = !!S; hud.full = G.charge.cores >= G.charge.max; hud.target = null;
        if (S) { hud.action = 'close'; hud.label = 'CLOSE LINK'; return hud; }
        let t = null; try { t = G.enemies?.shieldedTarget?.() || null; } catch { t = null; }
        if (t) { hud.action = 'decrypt'; hud.target = t; hud.label = `DECRYPT ${unitName(t)}`; }
        else { hud.action = 'overcharge'; hud.label = hud.full ? 'CORES FULL' : 'OVERCHARGE'; }
        return hud;
      },
      /** Display themes: { id: { name } }. */
      themes: THEMES,
      get theme() { return screen.theme; },
      /** Switch the display theme (a shop cosmetic). */
      setTheme(id) { screen.setTheme(id); if (panel) panel.dataset.theme = screen.theme; dirty = true; },
      /** The display canvas (1024 x 768). */
      canvas: screen.canvas,
      /** Current answer streak on overcharge problems. */
      get streak() { return streak; },
      unitName,
    };

    G.bus.on('charge:changed', () => { dirty = true; });
    G.bus.on('game:mode', ({ mode }) => { if (S && mode !== 'play') close(true); });
    G.bus.on('settings:changed', ({ key }) => { if (key === 'largeText') dirty = true; });

    this._tick = () => {
      const now = G.time.real;
      if (!S) {
        if (G.state.mode === 'play' && G.time.frame > closedFrame + 1 && G.input.pressed('wrist')) openFromKey();
        if (pop && now - pop.at > 0.7) { pop = null; dirty = true; }
        if (G.time.frame % 30 === 0) { const pc = G.pacer?.progress, left = pc ? Math.ceil((pc.every - pc.m) / 50) * 50 : null; if (left !== toCheck) { toCheck = left; dirty = true; } }
        if (!S) { if (dirty || pop) { ensureOutput(); redraw(); } return; }
      }
      if (G.input.context !== 'wrist') { close(true); return; }   // another screen took the keyboard
      if (S.after && now >= S.afterAt) { const fn = S.after; S.after = null; fn(); if (!S) { redraw(); return; } }
      if (S.type === 'decrypt' && S.phase === 'ask' && S.enemy && (S.enemy.alive === false || S.enemy.shielded === false)) {
        S.finished = true; S.phase = 'done'; setHint('Target shield is already down.', 'info'); after(0.5, () => close(false));
      }
      // time dilation: 20 % at first, deeper the longer the player thinks (unless the family turned time pressure on)
      let scale = BASE_SCALE;
      if (S.phase === 'ask' && !G.settings?.get('mathTimePressure')) {
        const think = (performance.now() - S.shownAt) / 1000;
        if (think > DEEP_AFTER) scale = BASE_SCALE + (DEEP_SCALE - BASE_SCALE) * Math.min(1, (think - DEEP_AFTER) / DEEP_RAMP);
      }
      if (S.phase === 'ask' && !S.offered && !S.hint && performance.now() - S.shownAt > OFFER_HELP_AFTER * 1000) {
        S.offered = true; const v = S.problem?.visual, pic = v && !pictureUpFront(v) && pictureSpot(v);
        setHint(`Stuck? Press ${lettersFree() ? 'H' : '?'} for a hint${pic ? ' and a picture' : ''}.`, 'info');
      }
      if (Math.abs(scale - S.scale) > 1e-4) { S.scale = scale; G.time.setScale('wrist', scale); const pct = Math.round(scale * 100); if (pct !== lastPct) { lastPct = pct; dirty = true; } }
      const blink = Math.floor(now * 2) % 2 === 0;
      if (blink !== caretOn) { caretOn = blink; dirty = true; }
      const animating = (S.fb && now - S.fb.at < 1.5) || now - S.hintAt < 0.6 || (pop && now - pop.at < 0.7);
      if (pop && now - pop.at > 0.7) pop = null;
      if (dirty || animating) redraw();
    };
    this._close = () => { close(true); for (const k of Object.keys(pending)) delete pending[k]; streak = 0; };
  },

  ready(G) { if (G.viewmodel?.setWristScreen) G.wrist.setTheme(G.wrist.theme); },
  start() { this._close?.(); },
  reset() { this._close?.(); },
  update() { this._tick?.(); },
};
