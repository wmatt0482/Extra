// ZERO HOUR menus (stream UI). Owns G.ui: the screen stack, the title, pause and every menu screen, the
// mode and pointer-lock transitions around them, keyboard and mouse focus, and dialogs. One module per screen
// lives in src/ui/screens/. Contract: docs/CONTRACTS.md 5.13. Styles: css/ui.css.
import { el, loadCss, params } from '../core/util.js';
import { initA11y } from './a11y.js';
import { initToasts } from './toasts.js';
import { initBoot } from './boot.js';
import { createTitleCam } from './titlecam.js';
import { createFocus } from './focus.js';
import { initBindings } from './bindings.js';
import * as data from './data.js';
import * as dom from './dom.js';
import title from './screens/title.js';
import newgame from './screens/newgame.js';
import profiles from './screens/profiles.js';
import missions from './screens/missions.js';
import settings from './screens/settings.js';
import pause from './screens/pause.js';
import hub from './screens/hub.js';
import parents from './screens/parents.js';
import credits from './screens/credits.js';

const SCREENS = { title, newgame, profiles, missions, settings, pause, parents, credits, map: hub, journal: hub, inventory: hub, achievements: hub };
const HUB_KEYS = ['map', 'journal', 'inventory'];

export default {
  name: 'ui', always: true,

  async init(G) {
    loadCss('css/ui.css');
    initA11y(G);
    initBoot(G);
    initBindings(G);
    if (params.has('uifake')) { try { (await import('../dev/ui-fake.js')).install(G); } catch (e) { console.warn('[ui] dev fake not loaded', e); } }

    const fade = el('div', { class: 'zh-fade' });
    const dialogLayer = el('div', { class: 'zh-dialog-layer', hidden: true });
    const root = el('div', { class: 'zh-menu' }, fade, dialogLayer);
    G.uiRoot.append(root);
    initToasts(G);

    const stack = [];                 // [{ id, def, inst, params, lastFocus }]
    const titleCam = createTitleCam(G, fade);
    let dialog = null;                // { node, finish }
    let prevContext = 'game', wasLocked = false, lastUnlock = 0, resuming = false, starting = false, gateSeen = false;
    const top = () => stack[stack.length - 1] || null;
    const simulating = () => G.state.mode === 'play' || G.state.mode === 'cutscene';
    const isLocked = () => G.input.locked || document.pointerLockElement === G.canvas;
    const focus = createFocus(root, { layer: () => (dialog ? dialog.node : top()?.inst.root || null), onHover: () => G.bus.emit('ui:hover', {}) });

    // ---------- stack ----------------------------------------------------------------------------------
    function mount(entry) {
      const node = entry.inst.root;
      node.classList.add('zh-screen'); node.dataset.screen = entry.id;
      root.insertBefore(node, dialogLayer);
      void node.offsetWidth; node.classList.add('is-in');
      entry.inst.onShow?.();
      focus.enter(node, entry.lastFocus || entry.inst.focus?.());
    }
    function unmount(entry, instant) {
      const node = entry.inst.root;
      entry.inst.onHide?.(); entry.inst.destroy?.();
      if (instant) { node.remove(); return; }
      node.classList.add('is-out'); node.classList.remove('is-in');
      setTimeout(() => node.remove(), 170);
    }
    function cover(entry) { entry.lastFocus = root.contains(document.activeElement) ? document.activeElement : null; entry.inst.onHide?.(); entry.inst.root.hidden = true; }
    function uncover(entry) { entry.inst.root.hidden = false; entry.inst.onShow?.(); focus.enter(entry.inst.root, entry.lastFocus?.isConnected ? entry.lastFocus : entry.inst.focus?.()); }
    function clear(instant = true) { while (stack.length) unmount(stack.pop(), instant); closeDialog(null); }

    /** Leave gameplay for a menu: free the mouse, stop the simulation. */
    function enterMenu(mode) {
      prevContext = G.input.context === 'ui' ? 'game' : G.input.context;
      G.input.setContext('ui'); G.input.unlock(); G.setMode(mode);
    }
    /** Ask the browser for the mouse again. Resolves true once it is captured. Needs a click or key press (not Esc). */
    function acquireLock() {
      if (params.has('vlock')) G.input.setVirtualLock(true);
      return new Promise((resolve) => {
        if (isLocked()) { resolve(true); return; }
        let done = false, off = null, timer = 0;
        const finish = (v) => { if (done) return; done = true; off?.(); clearTimeout(timer); resolve(v); };
        off = G.bus.on('input:lock', ({ locked, error }) => { if (locked) finish(true); else if (error) finish(false); });
        // Chrome refuses a new lock for about a second after Esc released the last one; wait that out inside the gesture
        const wait = Math.max(0, 1250 - (performance.now() - lastUnlock));
        timer = setTimeout(() => finish(isLocked()), wait + 900);
        setTimeout(() => { Promise.resolve(G.input.lock()).then(() => { if (isLocked()) finish(true); }); }, wait);
      });
    }
    let gaveUp = false;                    // the last request for the mouse timed out; it may still be granted late
    /** Close every menu and return to gameplay, if the mouse can be captured; otherwise land on the pause screen. */
    async function resume() {
      if (resuming || !G.session.active) return false;
      resuming = true;
      top()?.inst.setHint?.('Capturing the mouse');
      const ok = await acquireLock();
      resuming = false; gaveUp = !ok;
      if (!G.session.active) return false;
      if (!ok) {
        if (top()?.id !== 'pause') { clear(); pushScreen('pause', { hint: true }); } else top().inst.setHint?.('Click Resume or press Enter to capture the mouse');
        return false;
      }
      clear(false);
      G.input.setContext(prevContext || 'game');
      G.setMode('play');
      G.bus.emit('ui:close', {});
      return true;
    }

    function pushScreen(id, p = {}) {
      const def = SCREENS[id];
      if (!def) { console.warn('[ui] unknown screen', id); return false; }
      if (def.available && !def.available(G, id)) return false;
      const cur = top();
      if (cur && cur.def === def && cur.inst.retarget) { cur.id = id; cur.inst.retarget(id, p); return true; }
      if (!stack.length && simulating()) enterMenu(def.playMode || 'menu');
      if (cur) cover(cur);
      const entry = { id, def, params: p, lastFocus: null, inst: null };
      entry.inst = def.build(ctx, { ...p, screen: id });
      stack.push(entry);
      mount(entry);
      G.bus.emit('ui:open', { screen: id });
      return true;
    }

    // ---------- dialogs --------------------------------------------------------------------------------
    function closeDialog(value) {
      if (!dialog) return;
      const d = dialog; dialog = null;
      dialogLayer.classList.remove('is-in'); dialogLayer.hidden = true; dialogLayer.replaceChildren();
      if (d.prevFocus?.isConnected) d.prevFocus.focus({ preventScroll: true });
      d.finish(value);
    }
    /**
     * Modal dialog. Resolves with true/false, or with the typed string (null on cancel) when `input` is given.
     * opts: { title, text, yes, no, danger, input: { value, maxLength, placeholder, label, numeric } }
     */
    function openDialog(opts) {
      closeDialog(null);
      return new Promise((finish) => {
        const field = opts.input ? el('input', { class: 'zh-input', type: 'text', maxlength: opts.input.maxLength || 20, placeholder: opts.input.placeholder || '', value: opts.input.value || '',
          inputmode: opts.input.numeric ? 'numeric' : null, 'aria-label': opts.input.label || opts.title, autocomplete: 'off', spellcheck: 'false' }) : null;
        const submit = () => closeDialog(field ? field.value.trim() : true);
        const node = el('div', { class: 'zh-dialog' + (opts.danger ? ' danger' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Confirm' },
          opts.title ? el('h2', { class: 'zh-h2' }, opts.title) : null,
          opts.text ? el('p', { class: 'zh-p' }, opts.text) : null,
          opts.body || null, field,
          el('div', { class: 'zh-actions' },
            opts.no === false ? null : dom.button(opts.no || 'Cancel', () => closeDialog(field ? null : false)),
            dom.button(opts.yes || 'Confirm', submit, opts.danger ? 'danger' : 'primary', { 'data-submit': '' })));
        dialog = { node, finish, prevFocus: document.activeElement };
        dialogLayer.replaceChildren(node); dialogLayer.hidden = false;
        void dialogLayer.offsetWidth; dialogLayer.classList.add('is-in');
        focus.enter(node, field || node.querySelector(opts.danger ? '.zh-btn:not([data-submit])' : '[data-submit]'));
        field?.select();
        G.bus.emit('ui:open', { screen: 'dialog' });
      });
    }

    // ---------- public API -----------------------------------------------------------------------------
    const ui = {
      /** Id of the screen on top, or null when no menu is open. */
      get current() { return top()?.inst.currentTab || top()?.id || null; },
      /** Show the title screen (ends nothing: call G.session.end() first when leaving a game). */
      showTitle({ gate } = {}) {
        clear();
        G.input.setContext('ui'); G.input.unlock();
        if (G.state.mode !== 'title' && G.state.mode !== 'boot') G.setMode('title');
        titleCam.start();
        pushScreen('title', { gate: gate ?? !gateSeen });
        gateSeen = true;
      },
      /** Open a screen: title, newgame, profiles, missions, settings, pause, map, journal, inventory, achievements, parents, credits. */
      open(screen, p) { return pushScreen(screen, p); },
      /** Close the top screen (back). The last screen of a running game resumes play. */
      close() {
        if (dialog) { closeDialog(dialog.node.querySelector('input') ? null : false); return; }
        const cur = top();
        if (!cur || cur.id === 'title') return;
        if (cur.inst.back?.()) return;                         // the screen consumed the back press (sub-view, gate)
        if (stack.length === 1 && G.session.active) { resume(); return; }
        stack.pop(); unmount(cur);
        G.bus.emit('ui:close', { screen: cur.id });
        const next = top();
        if (next) uncover(next); else if (!G.session.active) ui.showTitle({ gate: false });
      },
      /** Back to gameplay from any depth. */
      resume,
      /** Short message at the top of the screen. opts: { kind: 'info' | 'good' | 'warn', icon, title, ms }. */
      toast(text, opts = {}) { G.bus.emit('ui:toast', { text, kind: 'info', ...opts }); },
      /** Yes/no dialog. opts: { title, yes, no, danger }. */
      confirm(text, opts = {}) { return openDialog({ title: 'Confirm', ...opts, text }); },
      /** Text entry dialog: resolves with the string, or null when cancelled. opts: { title, text, value, maxLength, placeholder, yes }. */
      prompt(opts = {}) { return openDialog({ yes: 'Save', ...opts, input: { value: opts.value, maxLength: opts.maxLength, placeholder: opts.placeholder, label: opts.title, numeric: opts.numeric } }); },
      /** Start or continue a game from a menu click: captures the mouse, dips to black, hands over to G.session. */
      startSession(opts) {
        G.audio?.unlock?.();
        const locking = acquireLock();
        fade.style.transitionDuration = '.4s'; fade.classList.add('on');
        root.classList.add('leaving');
        starting = true;
        setTimeout(() => {
          clear(); titleCam.stop();
          if (G.session.active) G.session.end();
          G.input.setContext('game');
          G.session.start(opts);
          starting = false;
          root.classList.remove('leaving');
          requestAnimationFrame(() => { fade.classList.remove('on'); setTimeout(() => { fade.style.transitionDuration = ''; }, 500); });
          locking.then((ok) => { gaveUp = !ok; if (!ok && G.state.mode === 'play' && !G.dev) pushScreen('pause', { hint: true }); });
        }, 420);
      },
      /** Leave the game for the title screen. */
      quitToTitle() { clear(); G.save.flush?.(); G.session.end(); },
    };
    const ctx = { G, ui, data, dom, root };
    G.ui = ui;

    // ---------- events ---------------------------------------------------------------------------------
    G.bus.on('boot:ready', () => { if (!G.dev) ui.showTitle(); });
    G.bus.on('game:mode', ({ mode }) => {
      if (mode === 'title' && !starting && top()?.id !== 'title' && !stack.length) ui.showTitle();
      if (mode === 'play' && stack.length && !resuming) clear();        // somebody else resumed the game
    });
    G.bus.on('session:start', (opts) => { titleCam.stop(); if (top()?.id === 'title') clear(); if (opts?.newGame) data.radioLog.length = 0; });
    G.bus.on('radio', (p) => { if (p?.text && p.id !== 'resident') data.pushRadio(p.who, p.text, data.activeMission(G)?.clock); });
    G.bus.on('input:lock', ({ locked, error }) => {
      if (locked) {
        wasLocked = true;
        // the browser handed the mouse over after we had given up waiting: carry on instead of sitting on a menu without a pointer
        if (gaveUp && !resuming && !starting && !dialog && G.state.mode === 'paused' && top()?.id === 'pause') { gaveUp = false; ui.resume(); }
        return;
      }
      if (wasLocked) lastUnlock = performance.now();
      // Esc (or the browser) released the mouse mid-game: that is the pause key
      if (G.state.mode === 'play' && !stack.length && !resuming && (wasLocked || (error && !G.dev))) pushScreen('pause');
      wasLocked = false;
    });
    // closing the tab in the middle of play (Ctrl + W, a stray click) asks first; saves are written on the way out
    addEventListener('beforeunload', (e) => { if (G.session.active && !G.dev && !params.has('vlock')) { G.save.flush?.(); e.preventDefault(); e.returnValue = ''; } });
    // the graphics driver took the picture away (a crash, a laptop waking up): pause and say so instead of leaving a black screen
    G.bus.on('gfx:contextlost', () => {
      if (G.state.mode === 'play' && !stack.length) pushScreen('pause');
      G.bus.emit('ui:toast', { text: 'The graphics card dropped the picture. It should return in a moment. If it does not, reload the page: your progress is saved.', kind: 'warn', ms: 12000 });
    });
    G.bus.on('gfx:contextrestored', () => G.bus.emit('ui:toast', { text: 'The picture is back.', kind: 'good' }));
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.state.mode === 'play' && !stack.length && !G.dev) pushScreen('pause'); });
    G.bus.on('input:action', ({ action }) => {
      if (action === 'pause') {
        if (dialog || stack.length) ui.close();
        else if (G.state.mode === 'play' && G.input.context === 'game') pushScreen('pause');
        return;
      }
      if (!HUB_KEYS.includes(action) || dialog) return;
      const cur = top();
      if (!cur) { if (G.state.mode === 'play' && G.input.context === 'game' && G.session.active) pushScreen(action); return; }
      if (cur.def !== hub) return;
      if ((cur.inst.currentTab || cur.id) === action) ui.close(); else pushScreen(action);
    });

    // keyboard: screens get first refusal (key capture, tab hotkeys), then focus movement
    addEventListener('keydown', (e) => {
      const cur = top();
      if (!dialog && !cur) return;
      if (!dialog && cur.inst.onKey?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Enter' && dialog && document.activeElement?.tagName === 'INPUT') { e.preventDefault(); dialog.node.querySelector('[data-submit]')?.click(); return; }
      if (e.code === 'Tab' && cur?.def === hub && !dialog) return;       // Tab is the inventory key there
      if (focus.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    root.addEventListener('click', (e) => { if (e.target.closest?.('button, input, [role="tab"]')) G.bus.emit('ui:click', {}); });

    this.update = (dt) => {
      if (G.state.mode === 'title') titleCam.update(dt);
      top()?.inst.update?.(dt);
    };
    this.reset = () => { /* G.session.end() switches to mode 'title'; the game:mode handler shows the title */ };
  },
};
