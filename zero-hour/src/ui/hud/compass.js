// HUD compass strip (stream UI): a band of ticks and cardinal letters that slides under a fixed needle, with
// pips for objective bearings. The band is static DOM moved by one transform, so turning costs no layout.
import { el } from '../../core/util.js';

const PPD = 28 / 120;                 // em per degree: the 28em strip shows 120 degrees
const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const MAX_PIPS = 6, EDGE = 54;        // pips stop this many degrees off centre

export function createCompass() {
  const band = el('div', { class: 'band' });
  for (let d = -360; d <= 720; d += 15) {
    // one holder per mark at the band's own font size, so `left` in em means the same for ticks and letters
    const major = d % 45 === 0, m = el('div', { class: 'm' }, el('i', major ? { class: 'maj' } : null));
    m.style.left = ((d + 360) * PPD).toFixed(3) + 'em';
    if (major) { const name = NAMES[(((d % 360) + 360) % 360) / 45]; m.append(el('span', name.length > 1 ? { class: 'minor' } : null, name)); }
    band.append(m);
  }
  const pips = [], seen = [];
  for (let i = 0; i < MAX_PIPS; i++) { const p = el('i', { class: 'pip', hidden: '' }); pips.push(p); seen.push({ x: 1e9, kind: '', on: false }); }
  const strip = el('div', { class: 'zh-hud-compass' }, band, ...pips);
  const root = el('div', { style: { position: 'relative' }, 'aria-hidden': 'true' }, strip, el('div', { class: 'zh-hud-needle' }));
  let last = 1e9;
  return {
    root, max: MAX_PIPS,
    /** Heading in degrees, 0 = north, 90 = east. */
    set(heading) {
      if (Math.abs(heading - last) < 0.04) return;
      last = heading;
      band.style.transform = `translate3d(${(14 - (heading + 360) * PPD).toFixed(3)}em,0,0)`;
    },
    /** Show pip i at a bearing relative to the view (degrees, negative = left). */
    pip(i, rel, kind) {
      const p = pips[i], s = seen[i]; if (!p) return;
      const x = Math.max(-EDGE, Math.min(EDGE, rel)) * PPD;
      if (!s.on) { s.on = true; p.hidden = false; }
      if (s.kind !== kind) { s.kind = kind; p.className = 'pip ' + kind; }
      if (Math.abs(x - s.x) > 0.02) { s.x = x; p.style.transform = `translateX(${x.toFixed(2)}em) rotate(45deg)`; }
    },
    /** Hide pips from index n on. */
    trim(n) { for (let i = n; i < MAX_PIPS; i++) if (seen[i].on) { seen[i].on = false; pips[i].hidden = true; } },
  };
}
