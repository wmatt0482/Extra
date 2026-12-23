// Instrument samples for the score (src/audio/music.js). Percussion and struck or plucked voices are rendered
// here once; pads and the sub bass are live oscillators in the music engine so their filters can move.
// Pitched instruments are rendered at a few root notes (name suffix = MIDI number) and re-pitched by rate.
import { L, click, thump, burst, crackle, whoosh, clank, tone, bell, finish } from './common.js';
import { mtof } from '../dsp.js';

export const defs = {};
const M = (name, sr, gen, extra = {}) => { defs[name] = { cat: 'music', vars: 1, sr, gen, ...extra }; };

/** Root notes rendered per pitched instrument (the engine picks the nearest and re-pitches). */
export const ROOTS = {
  piano: [26, 33, 38, 45, 50, 57, 62, 69, 74, 81],
  pluck: [50, 62, 74],
  bass: [33, 38, 45],
  stab: [50, 57, 62],
  brass: [38, 45, 50, 57, 62],
  bell: [74, 81],
};

// --- percussion -----------------------------------------------------------------------------------------
M('mus_kick', 44100, (k) => finish(k, k.mix([L(k, thump(k, 150, 45, 0.4, 0.12, 2.2)), 1], [L(k, click(k, { hp: 1500, lp: 6000 })), 0.35], [L(k, burst(k, 0.05, { f: 2500, q: 1, tau: 0.008 })), 0.15]), { peak: 0.9 }));
M('mus_kick_big', 44100, (k) => {
  const out = k.zeros(1.6);
  k.add(out, L(k, thump(k, 110, 32, 0.9, 0.3, 3)), 0, 1); k.add(out, L(k, click(k, { hp: 1200, lp: 5000 })), 0, 0.4);
  k.add(out, L(k, burst(k, 0.4, { type: 'lp', f: 1500, f1: 200, tau: 0.1, color: 'pink' })), 0, 0.4);
  k.reverb(out, { decay: 1.2, wet: 0.25, damp: 1500, size: 1.6 });
  return finish(k, out, { peak: 0.95, fadeOut: 0.2 });
});
M('mus_snare', 44100, (k) => {
  const out = k.zeros(0.5);
  k.add(out, L(k, k.gain(k.osc(0.2, 'tri', k.sweep(0.2, 240, 180)), k.perc(0.2, 0.001, 0.05))), 0, 0.7);
  k.add(out, L(k, burst(k, 0.3, { f: 2200, q: 0.7, tau: 0.09 })), 0, 1);
  k.add(out, L(k, burst(k, 0.25, { type: 'hp', f: 6000, tau: 0.06 })), 0, 0.4);
  k.reverb(out, { decay: 0.4, wet: 0.15 });
  return finish(k, k.shape(out, 1.5), { peak: 0.85 });
});
M('mus_snare_big', 44100, (k) => {
  const out = k.zeros(2.0);
  k.add(out, L(k, k.gain(k.osc(0.3, 'tri', k.sweep(0.3, 210, 150)), k.perc(0.3, 0.001, 0.08))), 0, 0.8);
  for (const t of [0, 0.011, 0.023]) k.add(out, L(k, burst(k, 0.3, { f: 1500, q: 0.8, tau: 0.07 })), t, 0.7);          // clap spread
  k.add(out, L(k, burst(k, 0.5, { type: 'hp', f: 4500, tau: 0.12 })), 0, 0.4);
  k.reverb(out, { decay: 1.5, wet: 0.4, damp: 3500, size: 1.7 });
  return finish(k, k.shape(out, 1.6), { peak: 0.9, fadeOut: 0.2 });
});
const hat = (k, tau, dur) => { const x = k.mix(...[317, 461, 542, 683, 811, 1021].map((f) => [k.osc(dur, 'square', f * 8.3), 0.16])); k.add(x, k.noise(dur), 0, 0.5); k.hp(x, 7200); k.bp(x, 9800, 0.6); return k.gain(x, k.perc(dur, 0.0006, tau)); };
M('mus_hat', 44100, (k) => finish(k, hat(k, 0.018, 0.09), { peak: 0.5 }));
M('mus_hat_open', 44100, (k) => finish(k, hat(k, 0.11, 0.45), { peak: 0.5 }));
// The clock: the score's signature. A dry escapement tick and its lower tock.
const tick = (k, f) => k.mix([L(k, click(k, { hp: 2200, lp: 8000 })), 0.8], [L(k, k.modal(0.09, [[f, 0.014, 1], [f * 1.58, 0.009, 0.6], [f * 2.47, 0.006, 0.35]])), 0.7], [L(k, k.reson(burst(k, 0.04, { type: 'lp', f: 3000, tau: 0.006 }), f * 0.42, 5)), 0.5]);
M('mus_tick', 44100, (k) => finish(k, tick(k, 2150), { peak: 0.6 }));
M('mus_tock', 44100, (k) => finish(k, tick(k, 1610), { peak: 0.6 }));
M('mus_heart', 22050, (k) => finish(k, k.lp(thump(k, 64, 38, 0.32, 0.09, 1.6), 170), { peak: 0.9 }));
M('mus_tom', 44100, (k) => {
  const out = k.zeros(1.3);
  k.add(out, L(k, thump(k, 150, 68, 0.7, 0.22, 2.2, 0.25)), 0, 1);
  k.add(out, L(k, burst(k, 0.12, { f: 520, q: 1, tau: 0.03 })), 0, 0.5);
  k.add(out, L(k, click(k, { hp: 900, lp: 3500 })), 0, 0.4);
  k.reverb(out, { decay: 0.9, wet: 0.25, damp: 1800, size: 1.5 });
  return finish(k, out, { peak: 0.9, fadeOut: 0.15 });
});
M('mus_impact', 32000, (k) => {
  const out = k.zeros(3.6);
  k.add(out, L(k, thump(k, 62, 27, 2.2, 0.8, 3)), 0, 1);
  k.add(out, L(k, burst(k, 1.6, { type: 'lp', f: 2200, f1: 180, tau: 0.4, color: 'pink' })), 0, 0.5);
  k.add(out, L(k, click(k, { hp: 800, lp: 4000 })), 0, 0.3);
  k.reverb(out, { decay: 2.6, wet: 0.4, damp: 1600, size: 1.8 });
  return finish(k, out, { peak: 0.95, fadeOut: 0.5 });
});
M('mus_riser', 32000, (k) => {
  const d = 4.1, out = k.zeros(d);
  const nz = k.bp(k.noise(d, 'pink'), k.sweep(d, 350, 7500, 'exp', 1.4), 1.6);
  k.add(out, L(k, k.gain(nz, k.env(d, [[0, 0], [d * 0.98, 1, 2.4], [d, 0]]))), 0, 0.8);
  const sw = k.lp(k.osc(d, 'saw', k.sweep(d, 73.4, 293.7, 'exp', 1.6)), k.sweep(d, 300, 3000), 2);
  k.add(out, L(k, k.gain(k.trem(sw, k.sweep(d, 4, 22, 'lin'), 0.6), k.env(d, [[0, 0], [d * 0.98, 1, 2], [d, 0]]))), 0, 0.4);
  return finish(k, out, { peak: 0.7, trim: false, fadeOut: 0.01 });
});
M('mus_rev', 44100, (k) => { const d = 1.1, x = hat(k, 0.35, d); k.add(x, burst(k, d, { type: 'bp', f: 3000, q: 0.6, tau: 0.3 }), 0, 0.5); return finish(k, k.reverse(x), { peak: 0.5, trim: false, fadeIn: 0.05, fadeOut: 0.004 }); });
M('mus_crash', 44100, (k) => {
  const d = 2.4, x = k.mix(...[411, 587, 733, 947, 1213, 1499, 1871].map((f) => [k.osc(d, 'square', f * 6.1), 0.12]));
  k.add(x, k.noise(d), 0, 0.6); k.hp(x, 3500); k.gain(x, k.perc(d, 0.001, 0.55));
  k.reverb(x, { decay: 1.5, wet: 0.2 });
  return finish(k, x, { peak: 0.6, fadeOut: 0.3 });
});

// --- pitched --------------------------------------------------------------------------------------------
/** Felt piano: inharmonic partials with a two-stage decay, a soft hammer thunk, two strings a hair apart. */
function piano(k, m) {
  const f0 = mtof(m), d = m < 45 ? 4.5 : m < 62 ? 3.6 : 2.8, B = 0.00035 * (1 + Math.max(0, 50 - m) * 0.04), out = k.zeros(d);
  const bright = Math.min(1, 0.45 + (m - 26) / 90);
  for (const det of [-0.0005, 0.0006]) {
    const modes = [];
    for (let n = 1; n <= 14; n++) {
      const f = f0 * (1 + det) * n * Math.sqrt(1 + B * n * n);
      if (f > 7000) break;
      modes.push([f, (m < 45 ? 2.1 : 1.5) / (1 + 0.32 * n) * (1 - (m - 26) * 0.006), Math.pow(n, -1.35 + bright * 0.3) * (n === 1 && m < 40 ? 0.7 : 1)]);
    }
    k.add(out, k.modal(d, modes, 0.003), 0, 0.5);
  }
  k.norm(out, 1);
  k.add(out, L(k, burst(k, 0.05, { type: 'lp', f: 900 + m * 12, tau: 0.008, color: 'pink' })), 0, 0.22);              // hammer
  k.lp(out, 2200 + m * 45, 0.7);
  return finish(k, out, { peak: 0.8, fadeOut: 0.3, trim: false });
}
for (const m of ROOTS.piano) M(`mus_piano_${m}`, 32000, (k) => piano(k, m));
for (const m of ROOTS.pluck) M(`mus_pluck_${m}`, 32000, (k) => {
  const f = mtof(m), d = 0.7, x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'saw', f * 1.006), 0.4], [k.osc(d, 'square', f * 0.5, { pw: 0.4 }), 0.3]);
  k.lp(x, k.env(d, [[0, 4200], [0.05, 1500, 0.5], [d, 420]]), 2.2);
  return finish(k, k.gain(x, k.perc(d, 0.002, 0.16)), { peak: 0.7 });
});
for (const m of ROOTS.bass) M(`mus_bass_${m}`, 32000, (k) => {
  const f = mtof(m), d = 0.42, x = k.mix([k.osc(d, 'saw', f), 0.6], [k.osc(d, 'square', f, { pw: 0.35 }), 0.3], [k.osc(d, 'sine', f * 0.5), 0.5]);
  k.lp(x, k.env(d, [[0, 2400], [0.07, 600, 0.5], [d, 260]]), 3);
  k.shape(x, 2.4, 'asym');
  return finish(k, k.gain(x, k.env(d, [[0, 0], [0.003, 1], [0.16, 0.75], [d, 0, 1.5]])), { peak: 0.85 });
});
const saws = (k, d, f, n = 3, spread = 0.006) => k.mix(...Array.from({ length: n }, (_, i) => [k.osc(d, 'saw', f * (1 + spread * (i - (n - 1) / 2))), 1 / n]));
for (const m of ROOTS.stab) M(`mus_stab_${m}`, 32000, (k) => {
  const d = 0.6, x = saws(k, d, mtof(m), 4, 0.007);
  k.lp(x, k.env(d, [[0, 5200], [0.1, 1500, 0.5], [d, 600]]), 1.6);
  return finish(k, k.gain(x, k.env(d, [[0, 0], [0.004, 1], [0.12, 0.6], [d, 0, 1.4]])), { peak: 0.7 });
});
// Brass-like swell: the filter opens after the attack, the way a section leans into a note.
for (const m of ROOTS.brass) M(`mus_brass_${m}`, 32000, (k) => {
  const d = 2.6, f = mtof(m), x = k.mix([saws(k, d, f, 3, 0.005), 0.8], [k.osc(d, 'square', f * 0.5, { pw: 0.3 }), 0.2]);
  k.lp(x, k.env(d, [[0, 420], [0.18, 2600 + m * 14, 0.6], [1.6, 1700], [d, 500]]), 1.3);
  k.peak(x, 1100, 1.2, 4);
  k.gain(x, k.env(d, [[0, 0], [0.07, 0.8], [0.22, 1], [1.7, 0.85], [d, 0, 1.4]]));
  return finish(k, k.shape(x, 1.6), { peak: 0.7, trim: false, fadeOut: 0.05 });
});
for (const m of ROOTS.bell) M(`mus_bell_${m}`, 32000, (k) => finish(k, k.mix([bell(k, mtof(m), 2.2, { ratio: 3.5, index: 2.2, tau: 0.5 }), 0.7], [tone(k, mtof(m), 1.6, { atk: 0.002, rel: 1.5 }), 0.4]), { peak: 0.6, fadeOut: 0.3 }));
