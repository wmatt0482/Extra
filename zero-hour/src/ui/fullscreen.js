// Fullscreen (stream UI). Settings and the menus call this; the state comes from the browser, never from a saved
// setting, because only a click or a key press may enter fullscreen.
const doc = document;
const element = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
/** Keys that belong to browser shortcuts when Ctrl is held. In fullscreen the page may keep them (Chrome, Edge). */
const HOLD = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyP', 'KeyT', 'Tab'];

export const fullscreen = {
  /** Can this browser do it at all? */
  get available() { return !!(doc.documentElement.requestFullscreen || doc.documentElement.webkitRequestFullscreen) && doc.fullscreenEnabled !== false; },
  get on() { return !!element(); },
  /** Enter or leave. Call from a click or key press. Resolves to the new state. */
  async set(want) {
    try {
      if (want && !element()) {
        const root = doc.documentElement;
        await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen());
        try { await navigator.keyboard?.lock?.(HOLD); } catch { /* optional */ }
      } else if (!want && element()) { navigator.keyboard?.unlock?.(); await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen()); }
    } catch { /* the browser said no: nothing changes */ }
    return !!element();
  },
  toggle() { return fullscreen.set(!element()); },
  /** Run fn(on) whenever the state changes, also when the player presses Esc or F11. Returns an unsubscribe. */
  watch(fn) {
    const h = () => fn(!!element());
    doc.addEventListener('fullscreenchange', h); doc.addEventListener('webkitfullscreenchange', h);
    return () => { doc.removeEventListener('fullscreenchange', h); doc.removeEventListener('webkitfullscreenchange', h); };
  },
};
