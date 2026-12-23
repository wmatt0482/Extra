// Accessibility state shared by the menus and the HUD (stream UI): mirrors the device settings onto classes and
// CSS variables of <html>, so every stylesheet (ours and the puzzle stream's) can react without JavaScript.
//   .zh-large (largeText)  .zh-contrast (highContrast)  .zh-cb-<mode> (colorblind)  .zh-noflash (reduceFlashes)
//   .zh-reduced (prefers-reduced-motion)  --zh-hud-scale (hudScale)
let wired = false;

/** Apply the current settings to <html> and keep them in sync. Safe to call from several systems. */
export function initA11y(G) {
  if (wired) return;
  wired = true;
  const root = document.documentElement;
  const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const apply = () => {
    const s = G.settings;
    root.classList.toggle('zh-large', !!s.get('largeText'));
    root.classList.toggle('zh-contrast', !!s.get('highContrast'));
    root.classList.toggle('zh-noflash', !!s.get('reduceFlashes'));
    root.classList.toggle('zh-reduced', !!motion?.matches);
    for (const m of ['protanopia', 'deuteranopia', 'tritanopia']) root.classList.toggle('zh-cb-' + m, s.get('colorblind') === m);
    root.style.setProperty('--zh-hud-scale', String(Math.max(0.6, Math.min(1.6, +s.get('hudScale') || 1))));
  };
  apply();
  G.bus.on('settings:changed', apply);
  motion?.addEventListener?.('change', apply);
}
/** True when motion should be kept to fades (OS preference). */
export const reducedMotion = () => document.documentElement.classList.contains('zh-reduced');
/** True when flashes and pulses must be suppressed (setting). */
export const noFlash = () => document.documentElement.classList.contains('zh-noflash');
