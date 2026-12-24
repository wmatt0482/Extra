// Stream PUZZLES. One open terminal: the full-screen HELIX control frame around a puzzle type's equipment.
// The frame owns the step sequence, the confirm button, feedback, graded hints (LINK ASSIST), the worked
// example after a second miss, answer recording, and the system-online sequence. A type module only
// generates a model and mounts its diagram and controls (see types/*.js and the PuzzleType typedef below).
import { h, fill, math } from './parts.js';
import { makeRng, hashStr, gradeOf, clamp } from './mathlite.js';

/**
 * @typedef {object} PuzzleStep
 * @property {string} label    short name for the step list
 * @property {string} prompt   the instruction for this step (plain text; a/b and ^ are typeset)
 * @property {string} answer   canonical answer as text (for the learning record)
 * @property {'int'|'decimal'|'fraction'|'text'} [answerType]
 * @property {string} [go]     confirm button label (default CONFIRM)
 * @property {string[]} hints  graded hints, gentlest first
 * @property {string[]} explain worked example lines
 * @property {string} [skill]  math-engine skill id this step practises (default: the terminal's main skill)
 *
 * @typedef {object} PuzzleType
 * @property {string} type
 * @property {string} title    default title
 * @property {string} system   header label, for example 'FEEDER CONTROL'
 * @property {Array<string|RegExp>} skills candidate math-engine skill ids, best first
 * @property {(ctx: { rng: object, level: number, grade: number, tier: 0|1|2, spec: object, G: object }) => { briefing: string|{who:string,text:string}, steps: PuzzleStep[], online: string[], result?: number }} generate
 * @property {(host: HTMLElement, model: object, api: object) => { enter(i: number): void, check(i: number): { ok: boolean, msg?: string, empty?: boolean, close?: boolean }, solve?(i: number): object[], primary?(): object|null, tick?(dt: number): void, destroy?(): void }} mount
 */

const STEP_DELAY = 750;

export class Terminal {
  /**
   * @param {object} G game context
   * @param {object} M math adapter (mathlite.mathFor)
   * @param {PuzzleType} def
   * @param {object} spec { id, type, title?, level?, seed?, briefing?, ...params }
   * @param {{ close(): void, solved(t: Terminal): void }} hooks
   */
  constructor(G, M, def, spec, hooks) {
    this.G = G; this.M = M; this.def = def; this.spec = spec; this.hooks = hooks;
    this.id = String(spec.id); this.type = def.type;
    this.skill = spec.skill || M.skill(def.skills || []);
    this.level = clamp(Math.round(spec.level ?? M.level(this.skill || [], undefined)), 1, 10);
    this.seed = (spec.seed != null ? Number(spec.seed) : hashStr(`${def.type}:${this.id}`)) >>> 0;   // salted by type so sibling terminals do not echo each other
    const rng = makeRng((this.seed ^ Math.imul(this.level, 0x9e3779b1)) >>> 0);
    this.model = def.generate({ rng, level: this.level, grade: gradeOf(this.level), tier: this.level <= 3 ? 0 : this.level <= 6 ? 1 : 2, spec, G });
    this.step = 0; this.solved = false; this.busy = false; this.timer = 0;
    this.misses = this.model.steps.map(() => 0); this.hints = this.model.steps.map(() => 0); this.explained = this.model.steps.map(() => false);
    this.stepT0 = performance.now(); this.spent = 0; this.shown = false;
    this.already = !!G.flags?.has?.(`terminal.${this.id}`) && !spec.replay;
    this.cbs = {};
    this.build();
    if (this.already) this.showOnline(true); else this.enter(0);
  }

  build() {
    const { def, spec, model } = this;
    const title = spec.title || spec.label || def.title;
    this.lamp = h('div', { class: 'zp-lamp', data: { state: 'off' } }, h('i'), h('span', null, 'OFFLINE'));
    this.xBtn = h('button', { class: 'zp-x', type: 'button', 'aria-label': 'Step away from the terminal (Escape)', onclick: () => this.hooks.close() }, h('kbd', null, 'ESC'), 'STEP AWAY');
    const head = h('header', { class: 'zp-head' },
      h('div', { class: 'zp-brand' }, h('span', { class: 'zp-brand-mark', 'aria-hidden': 'true' }), 'HELIX GRID'),
      h('div', { class: 'zp-head-sys' }, def.system),
      h('h1', { class: 'zp-title' }, title),
      h('div', { class: 'zp-head-id' }, 'UNIT ' + String(this.id).replace(/^[a-z]+\d*\./i, '').replace(/[._-]+/g, ' ').toUpperCase().slice(0, 18)),
      this.lamp, this.xBtn);

    const b = typeof model.briefing === 'string' ? { who: 'JUNO', text: model.briefing } : model.briefing || { who: 'JUNO', text: '' };
    const who = spec.who || b.who, text = spec.briefing || b.text;
    this.work = h('div', { class: 'zp-work', data: { type: def.type } });
    this.promptN = h('span', { class: 'zp-prompt-n' });
    this.promptT = h('span', { class: 'zp-prompt-t' });
    this.status = h('div', { class: 'zp-status', data: { kind: 'idle' }, role: 'status', 'aria-live': 'polite' });
    this.goBtn = h('button', { class: 'zp-go', type: 'button', onclick: () => this.submit() }, 'CONFIRM');
    this.online = h('div', { class: 'zp-online', hidden: true });
    const main = h('main', { class: 'zp-main' },
      h('p', { class: 'zp-brief' }, h('b', null, who), h('span', null, text)),
      h('div', { class: 'zp-stage' }, this.work, this.online),
      h('div', { class: 'zp-bar' }, h('div', { class: 'zp-prompt' }, this.promptN, this.promptT, this.status), this.goBtn));

    this.stepList = h('ol', { class: 'zp-steplist' }, model.steps.map((st, i) => h('li', { data: { state: 'todo' } }, h('i', null, String(i + 1)), h('span', null, st.label))));
    this.log = h('div', { class: 'zp-assist-log' });
    this.hintBtn = h('button', { class: 'zp-hint', type: 'button', onclick: () => this.hint() }, 'HINT');
    const side = h('aside', { class: 'zp-side' },
      h('section', { class: 'zp-steps' }, h('h2', null, 'Sequence'), this.stepList),
      h('section', { class: 'zp-assist' }, h('h2', null, h('span', { class: 'zp-linktag' }, 'LINK'), 'Assist'), this.log, this.hintBtn));

    const foot = h('footer', { class: 'zp-foot' },
      h('span', null, h('kbd', null, 'TAB'), 'next control', h('kbd', null, 'ENTER'), 'confirm', h('kbd', null, 'H'), 'hint', h('kbd', null, 'ESC'), 'step away. Progress is kept.'),
      h('span', { class: 'zp-foot-r' }, this.G.dev ? `L${this.level} · seed ${this.seed} · ${this.skill || 'no skill'}` : 'HELIX GRID · PORT CALDER'));

    this.panel = h('div', { class: 'zp-term-panel' }, head, h('div', { class: 'zp-body' }, main, side), foot);
    this.root = h('div', { class: 'zp-term', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${title}. ${def.system} terminal.`, data: { type: def.type, level: this.level } }, this.panel);

    const api = {
      G: this.G, level: this.level, spec, terminal: this,
      /** Press the confirm button from inside the equipment. */
      submit: () => this.submit(),
      /** Show a status line: kind 'idle' | 'ok' | 'bad' | 'close' | 'info'. */
      status: (kind, msg) => this.setStatus(kind, msg),
      /** Sound cue for the audio stream: 'key' | 'toggle' | 'drop' | 'dial'. */
      sfx: (name) => this.G.bus?.emit('puzzle:sfx', { name }),
    };
    this.view = def.mount(this.work, model, api);
  }

  setStatus(kind, msg) { this.status.dataset.kind = kind; fill(this.status, msg ? math(msg) : ''); }

  problemFor(i) {
    const st = this.model.steps[i];
    const skill = (st.skill && this.M.skill([st.skill])) || this.skill;
    // `level` is the engine's level for that skill, so a missed step comes back later as a wrist review at the player's own level
    return { id: `terminal:${this.type}:${this.seed}:${this.level}:${i}`, skill: skill || `terminal.${this.type}`, level: this.M.skillLevel(skill) ?? this.level, prompt: st.prompt, answer: String(st.answer ?? ''), answerText: st.answerText || '', answerType: st.answerType || 'int', hints: st.hints || [], explain: (st.explain || []).join('. '), source: 'terminal', terminal: this.type };
  }

  enter(i) {
    const st = this.model.steps[i];
    this.step = i; this.stepT0 = performance.now(); this.spent = 0;
    [...this.stepList.children].forEach((li, k) => { li.dataset.state = k < i ? 'done' : k === i ? 'now' : 'todo'; if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    this.promptN.textContent = `STEP ${i + 1} OF ${this.model.steps.length}`;
    fill(this.promptT, math(st.prompt));
    this.goBtn.textContent = st.go || 'CONFIRM';
    this.setStatus('idle', '');
    fill(this.log, h('p', { class: 'zp-as-idle' }, 'Stuck? Ask LINK for a hint. Hints are free and nothing here is timed.'));
    this.refreshHintBtn();
    this.lamp.dataset.state = 'work'; this.lamp.lastChild.textContent = 'STANDBY';
    this.view.enter(i);
    if (this.shown) this.focusFirst();
    if (!this.M.live) this.G.bus?.emit('math:asked', { problem: this.problemFor(i), context: 'terminal' });
  }

  refreshHintBtn() {
    const st = this.model.steps[this.step], n = this.hints[this.step], total = (st.hints || []).length;
    this.hintBtn.disabled = n >= total;
    fill(this.hintBtn, n >= total ? (total ? 'ALL HINTS SHOWN' : 'NO HINTS HERE') : [h('kbd', null, 'H'), `HINT ${n + 1} OF ${total}`]);
  }

  /** Reveal the next graded hint for the current step. */
  hint() {
    if (this.solved || this.busy) return;
    const st = this.model.steps[this.step], n = this.hints[this.step];
    if (n >= (st.hints || []).length) return;
    if (n === 0 && !this.explained[this.step]) fill(this.log);
    this.hints[this.step] = n + 1;
    this.log.append(h('div', { class: 'zp-as zp-as-hint' }, h('b', null, `HINT ${n + 1}`), h('p', null, math(st.hints[n]))));
    this.log.scrollTop = this.log.scrollHeight;
    this.hintBtn.classList.remove('nudge');
    this.refreshHintBtn();
    this.G.bus?.emit('puzzle:hint', { id: this.id, type: this.type, step: this.step, n: n + 1 });
  }

  showExplain() {
    const i = this.step, st = this.model.steps[i];
    if (this.explained[i] || !(st.explain || []).length) return;
    this.explained[i] = true;
    if (this.hints[i] === 0) fill(this.log);
    this.log.append(h('div', { class: 'zp-as zp-as-work' }, h('b', null, 'WORKED EXAMPLE'), h('ol', null, st.explain.map((line) => h('li', null, math(line))))));
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** Check the current step. Called by the confirm button, Enter, or the equipment itself. */
  submit() {
    if (this.solved || this.busy || this.already) return;
    const i = this.step, st = this.model.steps[i];
    let res;
    try { res = this.view.check(i) || { ok: false }; } catch (e) { console.error('[puzzle] check failed', e); res = { ok: false, msg: 'The terminal glitched. Try that again.' , empty: true }; }
    if (res.empty) { this.setStatus('info', res.msg || 'Set a value first.'); return; }
    if (res.close) { this.setStatus('close', res.msg || 'Close. Check it once more.'); return; }
    const ms = Math.round(this.spent + (performance.now() - this.stepT0));
    const typed = res.input ?? this.view.primary?.()?.value;
    this.M.record(this.problemFor(i), { correct: !!res.ok, ms, hints: this.hints[i], context: 'terminal', input: typed == null || typed === '' ? undefined : String(typed) });
    this.G.bus?.emit('puzzle:answer', { id: this.id, type: this.type, step: i, correct: !!res.ok });
    if (!res.ok) {
      this.misses[i]++;
      this.setStatus('bad', res.msg || 'Not yet. Check the numbers and try again.');
      this.panel.classList.remove('zp-shake'); void this.panel.offsetWidth; this.panel.classList.add('zp-shake');
      if (this.misses[i] >= 2) this.showExplain(); else if (this.hints[i] === 0) this.hintBtn.classList.add('nudge');
      return;
    }
    this.setStatus('ok', res.msg || st.ok || 'Accepted.');
    this.stepList.children[i].dataset.state = 'done';
    this.busy = true; this.root.dataset.busy = '1';
    this.timer = setTimeout(() => {
      this.busy = false; delete this.root.dataset.busy;
      if (i + 1 < this.model.steps.length) this.enter(i + 1); else this.finish();
    }, STEP_DELAY);
  }

  finish() {
    this.solved = true;
    this.hooks.solved(this);
    this.showOnline(false);
  }

  /** The system-online sequence (or, when reopened after solving, the quiet already-online state). */
  showOnline(already) {
    const m = this.model;
    [...this.stepList.children].forEach((li) => { li.dataset.state = 'done'; });
    this.lamp.dataset.state = 'on'; this.lamp.lastChild.textContent = 'ONLINE';
    this.goBtn.disabled = true; this.hintBtn.disabled = true; this.hintBtn.classList.remove('nudge');
    fill(this.goBtn, 'COMPLETE'); fill(this.hintBtn, 'NO HINTS NEEDED');
    this.promptN.textContent = already ? 'NO ACTION NEEDED' : 'SEQUENCE COMPLETE';
    fill(this.promptT, already ? 'This system is already online.' : (m.done || 'All checks passed.'));
    this.setStatus('ok', '');
    fill(this.log, h('p', { class: 'zp-as-idle' }, already ? 'Nothing left to do here.' : 'Good work. LINK has logged the result.'));
    const lines = (m.online || []).slice(0, 5);
    const result = this.result;
    const cont = h('button', { class: 'zp-go zp-continue', type: 'button', onclick: () => this.hooks.close() }, h('kbd', null, 'ENTER'), 'CONTINUE');
    fill(this.online,
      h('div', { class: 'zp-online-sweep', 'aria-hidden': 'true' }),
      h('div', { class: 'zp-online-card' },
        h('div', { class: 'zp-online-kicker' }, this.def.system),
        h('div', { class: 'zp-online-title' }, already ? 'ONLINE' : 'SYSTEM ONLINE'),
        h('ul', { class: 'zp-online-lines' }, lines.map((t, k) => h('li', { style: { '--i': k } }, h('span', null, t), h('b', null, 'OK')))),
        result != null && h('div', { class: 'zp-online-result' + (this.spec.showResult ? ' big' : ''), style: { '--i': lines.length } }, h('span', null, 'RESULT VALUE'), h('b', null, String(result))),
        cont));
    this.online.hidden = false; this.online.classList.toggle('instant', !!already);
    this.root.dataset.solved = '1';
    this.continueBtn = cont;
    if (this.shown) cont.focus({ preventScroll: true });
  }

  /** A single digit this terminal reports when solved (Mission 5 builds a door code from three of them). */
  get result() { return this.spec.result ?? this.model.result ?? null; }

  focusables() {
    return [...this.root.querySelectorAll('button:not([disabled]), [tabindex="0"]')].filter((n) => n.offsetParent !== null && !n.closest('[hidden]'));
  }
  focusFirst() {
    if (this.solved || this.already) { this.continueBtn?.focus({ preventScroll: true }); return; }
    const p = this.view.primary?.();
    if (p?.focus) { p.focus(); return; }
    const first = this.work.querySelector('[tabindex="0"], button:not([disabled])');
    (first || this.goBtn).focus({ preventScroll: true });
  }
  moveFocus(dir) {
    const list = this.focusables(); if (!list.length) return;
    const at = list.indexOf(document.activeElement);
    list[(at + dir + list.length) % list.length].focus({ preventScroll: true });
  }

  /** Keyboard, routed here by puzzles.js while this terminal is open. Returns true when the key was used. */
  key(e) {
    const ae = this.root.contains(document.activeElement) ? document.activeElement : null;
    const k = e.key;
    if (k === 'Escape') { if (!e.repeat) this.hooks.close(); return true; }
    if (k === 'Tab') { this.moveFocus(e.shiftKey ? -1 : 1); return true; }
    if (this.solved || this.already) { if ((k === 'Enter' || k === ' ') && !e.repeat) this.hooks.close(); return true; }
    if (this.busy) return true;
    const w = ae?.__zp;
    if (w?.key?.(e)) return true;
    if (k === 'Enter') {
      if (e.repeat) return true;
      if (ae && ae.tagName === 'BUTTON' && ae !== this.goBtn) ae.click(); else this.submit();
      return true;
    }
    if (k === ' ') { if (!e.repeat && ae && ae.tagName === 'BUTTON') ae.click(); return true; }
    if ((k === 'h' || k === 'H' || k === '?') && !e.repeat) { this.hint(); return true; }
    if (this.view.key?.(e, ae)) return true;
    if (k === 'ArrowDown' || k === 'ArrowRight') { this.moveFocus(1); return true; }
    if (k === 'ArrowUp' || k === 'ArrowLeft') { this.moveFocus(-1); return true; }
    if (!w && k.length === 1 && /[\d.\-/]/.test(k)) {             // typing with nothing selected goes to the step's main readout
      const p = this.view.primary?.();
      if (p?.key) { p.focus(); p.key(e); return true; }
    }
    return false;
  }

  onShow() { this.shown = true; this.stepT0 = performance.now(); requestAnimationFrame(() => this.focusFirst()); }
  onHide() { this.shown = false; this.spent += performance.now() - this.stepT0; }
  tick(dt) { this.view.tick?.(dt); }
  destroy() { clearTimeout(this.timer); try { this.view.destroy?.(); } catch { /* nothing to clean */ } this.root.remove(); }
}
