// Keyboard + mouse with action bindings, pointer lock, input contexts and a virtual layer for automated tests.
// Gameplay reads actions only: input.down('sprint'), input.pressed('jump'), input.look() -> {dx, dy}.
export const DEFAULT_BINDINGS = {
  moveF: ['KeyW', 'ArrowUp'], moveB: ['KeyS', 'ArrowDown'], moveL: ['KeyA', 'ArrowLeft'], moveR: ['KeyD', 'ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'],                     // never Ctrl by default: Ctrl + W would close the tab
  fire: ['Mouse0'], ads: ['Mouse2'], reload: ['KeyR'], interact: ['KeyE'], flashlight: ['KeyF'], heal: ['KeyH'],
  wrist: ['KeyQ'], melee: ['KeyT', 'Mouse1'],
  weapon1: ['Digit1'], weapon2: ['Digit2'], weapon3: ['Digit3'], weapon4: ['Digit4'],
  weaponNext: ['WheelDown'], weaponPrev: ['WheelUp'],
  abilityOvercharge: ['KeyZ'], abilityShield: ['KeyX'], abilityFocus: ['KeyV'], abilityNova: ['KeyG'],
  map: ['KeyM'], journal: ['KeyJ'], inventory: ['Tab', 'KeyI'], pause: ['Escape', 'KeyP'],
};
// Actions that fire in every context (so menus can close themselves).
const GLOBAL = new Set(['pause', 'map', 'journal', 'inventory']);

export function createInput(canvas, bus, settings) {
  const held = new Set();          // physical codes currently down
  const virt = new Set();          // actions held by tests / UI buttons
  const pressedNow = new Set(), releasedNow = new Set();   // action edges this frame
  let bindings = structuredClone(DEFAULT_BINDINGS);
  let byCode = new Map();
  let context = 'ui';              // 'game' | 'wrist' | 'terminal' | 'ui'
  let dx = 0, dy = 0, locked = false, virtualLock = false;
  const rawKeyListeners = new Set();

  function rebuild() {
    byCode = new Map();
    for (const [action, codes] of Object.entries(bindings)) for (const c of codes) {
      if (!byCode.has(c)) byCode.set(c, []);
      byCode.get(c).push(action);
    }
  }
  rebuild();

  const active = (action) => context === 'game' || GLOBAL.has(action);
  /** With "Arrow keys look around" on, the arrow keys turn the view and no longer walk. */
  const turning = (code) => code.startsWith('Arrow') && !!settings?.get?.('arrowLook');
  function codeDown(code) {
    if (held.has(code)) return;
    held.add(code);
    for (const a of byCode.get(code) || []) if (active(a)) { pressedNow.add(a); bus.emit('input:action', { action: a }); }
  }
  function codeUp(code) {
    if (!held.delete(code)) return;
    for (const a of byCode.get(code) || []) releasedNow.add(a);
  }

  addEventListener('keydown', (e) => {
    if (e.repeat) { if (context === 'game') e.preventDefault(); for (const fn of rawKeyListeners) fn(e); return; }
    for (const fn of rawKeyListeners) fn(e);
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (typing && e.code !== 'Escape') return;
    if (context === 'game' && (byCode.has(e.code) || e.code === 'Tab' || e.code === 'Space')) e.preventDefault();
    if (e.code === 'Tab') e.preventDefault();
    codeDown(e.code);
  });
  addEventListener('keyup', (e) => codeUp(e.code));
  addEventListener('blur', () => { for (const c of Array.from(held)) codeUp(c); });
  canvas.addEventListener('mousedown', (e) => { codeDown('Mouse' + e.button); });
  addEventListener('mouseup', (e) => codeUp('Mouse' + e.button));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => { if (locked) { dx += e.movementX || 0; dy += e.movementY || 0; } });
  addEventListener('wheel', (e) => {
    if (context !== 'game') return;
    const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
    for (const a of byCode.get(code) || []) { pressedNow.add(a); bus.emit('input:action', { action: a }); }
  }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    bus.emit('input:lock', { locked });
  });
  let swallow = 0;                 // a refused request for raw input is not the end of it: lock() asks again without
  document.addEventListener('pointerlockerror', () => { if (swallow > 0) { swallow--; return; } bus.emit('input:lock', { locked: false, error: true }); });

  const api = {
    get context() { return context; },
    /** 'game' routes every action; other contexts only let GLOBAL actions through. */
    setContext(c) { if (c === context) return; context = c; if (c !== 'game') { for (const code of Array.from(held)) codeUp(code); } bus.emit('input:context', { context: c }); },
    down(action) {
      if (!active(action)) return false;
      if (virt.has(action)) return true;
      for (const c of bindings[action] || []) if (held.has(c) && !turning(c)) return true;
      return false;
    },
    pressed: (action) => pressedNow.has(action),
    released: (action) => releasedNow.has(action),
    /** Movement axes from the move actions: x = strafe (+right), y = forward (+forward). */
    move(out = { x: 0, y: 0 }) {
      out.x = (api.down('moveR') ? 1 : 0) - (api.down('moveL') ? 1 : 0);
      out.y = (api.down('moveF') ? 1 : 0) - (api.down('moveB') ? 1 : 0);
      return out;
    },
    /** Mouse delta accumulated since the last call (pixels). Zero unless the pointer is locked. */
    look(out = { dx: 0, dy: 0 }) { out.dx = dx; out.dy = dy; dx = 0; dy = 0; return out; },
    /** Turning with the arrow keys: x = right, y = down, each -1, 0 or 1. Zero unless the setting is on. */
    turn(out = { x: 0, y: 0 }) {
      const on = context === 'game' && !!settings?.get?.('arrowLook');
      out.x = on ? (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0) : 0;
      out.y = on ? (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0) : 0;
      return out;
    },
    get locked() { return locked || virtualLock; },
    /** Must be called from a user gesture. Resolves quietly if the browser refuses. */
    async lock() {
      if (virtualLock || locked) return true;
      try {
        swallow = 1;
        const p = canvas.requestPointerLock({ unadjustedMovement: true });
        if (!p?.then) { swallow = 0; return true; }              // older browsers answer with events only
        await p; swallow = 0; return true;
      } catch { /* no raw mouse input here (some Linux desktops, remote sessions): the ordinary kind will do */ }
      try { await canvas.requestPointerLock(); return true; } catch { swallow = 0; bus.emit('input:lock', { locked: false, error: true }); return false; }
    },
    unlock() { virtualLock = false; if (document.pointerLockElement) document.exitPointerLock(); },
    /** Raw key events for text entry (wrist computer, keypads). Returns an unsubscribe. */
    onKey(fn) { rawKeyListeners.add(fn); return () => rawKeyListeners.delete(fn); },
    bindings: () => structuredClone(bindings),
    rebind(action, codes) { if (bindings[action]) { bindings[action] = codes.slice(); rebuild(); bus.emit('input:rebound', { action, codes }); } },
    resetBindings() { bindings = structuredClone(DEFAULT_BINDINGS); rebuild(); },
    /** First key label for an action, for prompts: "E", "Shift", "LMB". */
    label(action) {
      const c = (bindings[action] || [])[0] || '';
      return c.replace(/^Key|^Digit/, '').replace('Mouse0', 'LMB').replace('Mouse2', 'RMB').replace('Mouse1', 'MMB')
        .replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('Escape', 'Esc').replace('WheelDown', 'Wheel').replace('WheelUp', 'Wheel');
    },
    // --- test / virtual layer -------------------------------------------------
    /** Hold or release an action from code (tests, on-screen buttons). */
    setVirtual(action, isDown) {
      if (isDown) { if (!virt.has(action)) { virt.add(action); if (active(action)) { pressedNow.add(action); bus.emit('input:action', { action }); } } }
      else if (virt.delete(action)) releasedNow.add(action);
    },
    /** One-frame tap of an action. */
    tap(action) { if (active(action)) { pressedNow.add(action); bus.emit('input:action', { action }); } },
    addLook(mx, my) { dx += mx; dy += my; },
    setVirtualLock(v) { virtualLock = !!v; bus.emit('input:lock', { locked: api.locked }); },
    /** Called by the loop after every frame. */
    endFrame() { pressedNow.clear(); releasedNow.clear(); },
  };
  return api;
}
