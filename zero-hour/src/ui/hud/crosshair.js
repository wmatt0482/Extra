// HUD crosshair (stream UI): four ticks that open with G.weapons.spread, a hit marker with separate looks for
// a hit, a critical hit, a destroyed machine and a shot stopped by an encrypted shield, and the lance charge bar.
import { el } from '../../core/util.js';

const RAD = Math.PI / 180;

export function createCrosshair(G) {
  const hit = el('div', { class: 'hit' }, el('b'), el('b'), el('b'), el('b'));
  const chargeFill = el('i');
  const charge = el('div', { class: 'charge' }, chargeFill);
  const tag = el('div', { class: 'tag cap' }, 'Shield encrypted');
  const root = el('div', { class: 'zh-hud-cross', 'aria-hidden': 'true' }, el('i', { class: 'l' }), el('i', { class: 'r' }), el('i', { class: 't' }), el('i', { class: 'b' }), el('i', { class: 'dot' }), hit, charge, tag);
  let gap = -1, shown = 0, hostile = false, scoped = false, chargeOn = false, chargeV = -1, anim = null, tagAnim = null;

  function mark(kind) {
    hit.className = 'hit ' + kind;
    anim?.cancel();
    const big = kind === 'destroy' ? 1.5 : kind === 'crit' ? 1.25 : 1;
    anim = hit.animate([{ opacity: 1, transform: `scale(${big * 1.25})` }, { opacity: 1, transform: `scale(${big})`, offset: 0.25 }, { opacity: 0, transform: `scale(${big})` }], { duration: kind === 'destroy' ? 520 : 260, easing: 'ease-out' });
    if (kind === 'block') { tagAnim?.cancel(); tagAnim = tag.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1400 }); }
  }
  G.bus.on('hit:enemy', (e) => { if (e?.weapon === 'nova' && !e.destroyed) return; mark(e?.destroyed ? 'destroy' : e?.shielded ? 'block' : e?.crit ? 'crit' : 'plain'); });

  return {
    root,
    update(dt) {
      const w = G.weapons, cam = G.camera;
      // spread is the cone half-angle in degrees; turn it into pixels at the current field of view
      const h = innerHeight || 720;
      let target = 6;
      if (w && cam) target = Math.max(4, Math.tan((w.spread || 0) * RAD) / Math.tan((cam.fov || 75) * 0.5 * RAD) * (h * 0.5) + 3);
      shown += (target - shown) * Math.min(1, dt * 22);
      const g = Math.round(shown * 2) / 2;
      if (g !== gap) { gap = g; root.style.setProperty('--gap', g + 'px'); }
      const host = !!(w && w.target && w.target.alive !== false && !w.target.friendly);
      if (host !== hostile) { hostile = host; root.classList.toggle('hostile', host); }
      const sc = !!(w && w.scoped);
      if (sc !== scoped) { scoped = sc; root.classList.toggle('scoped', sc); }
      const c = w ? w.current : null, cv = c && c.charge > 0.01 ? c.charge : 0;
      if ((cv > 0) !== chargeOn) { chargeOn = cv > 0; charge.classList.toggle('on', chargeOn); }
      if (chargeOn && Math.abs(cv - chargeV) > 0.01) { chargeV = cv; chargeFill.style.transform = `scaleX(${cv.toFixed(2)})`; }
    },
  };
}
