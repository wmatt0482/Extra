// Weapons (section 5.7), energy impacts per surface, explosions, sparks and steam.
// Each of the four weapons has its own character:
//   sidearm VOLT-9  tight electric snap, quick fizz               (semi-auto)
//   carbine PULSE   short boxy pulse with a bolt clack, no mud    (10 shots a second)
//   scatter ARC     wide blast, heavy sub, eight little arcs, a mechanical cycle afterwards
//   lance   RAIL    whip crack, a rail that rings, and a long thunder tail
// The overcharged variants are pitched down with an FM shimmer, more sub and a longer discharge.
import { L, click, thump, burst, zap, crackle, whoosh, clank, tone, finish } from './common.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };

function sidearm(k, oc) {
  const p = k.vary(1, 0.04) * (oc ? 0.84 : 1), dur = oc ? 1.0 : 0.62, out = k.zeros(dur);
  k.add(out, L(k, click(k, { dur: 0.003, hp: 3500 })), 0, 0.9);
  k.add(out, L(k, zap(k, 3100 * p, 420 * p, 0.11, { tau: 0.034, shape: 0.45, jitter: 0.05 })), 0, 0.72);
  k.add(out, L(k, k.lp(zap(k, 1500 * p, 210 * p, 0.14, { tau: 0.05, type: 'square' }), 2600)), 0.001, 0.5);
  k.add(out, L(k, thump(k, 300 * p, 105 * p, 0.16, 0.045, 2)), 0, 0.6);
  k.add(out, L(k, burst(k, 0.09, { f: 640 * p, q: 1.1, tau: 0.022 })), 0, 0.55);                              // mid punch
  k.add(out, L(k, crackle(k, 0.24, { rate: 900, rateEnd: 60, f: 5200, q: 0.9, tau: 0.06 })), 0.004, 0.32);
  k.add(out, L(k, burst(k, dur - 0.02, { type: 'lp', f: 3200, f1: 500, q: 0.7, tau: 0.11, color: 'pink' })), 0.006, 0.3);
  if (oc) {
    const sh = k.gain(k.fm(0.55, k.sweep(0.55, 1480 * p, 990 * p), 1.414, k.env(0.55, [[0, 6], [0.55, 0.5]])), k.perc(0.55, 0.002, 0.15));
    k.add(out, L(k, sh), 0.002, 0.3);
    k.add(out, L(k, thump(k, 150, 55, 0.36, 0.1, 2.5)), 0, 0.5);
    k.add(out, L(k, crackle(k, 0.65, { rate: 520, rateEnd: 20, f: 6500, q: 1.5, tau: 0.2 })), 0.02, 0.3);
  }
  k.shape(out, 1.6);
  k.reverb(out, { decay: oc ? 0.9 : 0.5, wet: 0.16, damp: 3800, size: 1.1 });
  return finish(k, out, { peak: 0.95 });
}

function carbine(k, oc) {
  const p = k.vary(1, 0.035) * (oc ? 0.87 : 1), dur = oc ? 0.55 : 0.36, out = k.zeros(dur);
  k.add(out, L(k, click(k, { dur: 0.002, hp: 4200 })), 0, 0.85);
  k.add(out, L(k, k.lp(zap(k, 1250 * p, 170 * p, 0.09, { type: 'square', tau: 0.028, shape: 0.4 }), 3800)), 0, 0.8);
  k.add(out, L(k, thump(k, 240 * p, 96 * p, 0.12, 0.032, 2.2)), 0, 0.6);
  k.add(out, L(k, burst(k, 0.08, { f: 520 * p, q: 1.2, tau: 0.02 })), 0, 0.55);                               // boxy mid body
  k.add(out, L(k, burst(k, 0.07, { f: 2400 * p, q: 0.8, tau: 0.018 })), 0, 0.5);
  k.add(out, L(k, clank(k, 2150 * p, 0.012, { dur: 0.06, partials: [1, 1.59, 2.37], noise: 0.3 })), 0.014, 0.24);   // bolt cycling
  k.add(out, L(k, burst(k, dur - 0.02, { type: 'lp', f: 2600, f1: 700, q: 0.7, tau: 0.06, color: 'pink' })), 0.004, 0.24);
  if (oc) {
    const sh = k.gain(k.fm(0.3, k.sweep(0.3, 1900 * p, 1300 * p), 1.414, k.env(0.3, [[0, 5], [0.3, 0.4]])), k.perc(0.3, 0.001, 0.07));
    k.add(out, L(k, sh), 0.001, 0.28);
    k.add(out, L(k, thump(k, 140, 58, 0.24, 0.07, 2.5)), 0, 0.45);
    k.add(out, L(k, crackle(k, 0.4, { rate: 500, rateEnd: 30, f: 6000, tau: 0.12 })), 0.01, 0.25);
  }
  k.shape(out, 1.8);
  k.reverb(out, { decay: oc ? 0.5 : 0.32, wet: 0.1, damp: 4200, size: 0.9 });
  return finish(k, out, { peak: 0.93 });
}

function scatter(k, oc) {
  const p = k.vary(1, 0.03) * (oc ? 0.86 : 1), dur = oc ? 1.5 : 1.15, out = k.zeros(dur);
  k.add(out, L(k, click(k, { dur: 0.004, hp: 2500 })), 0, 1);
  k.add(out, L(k, burst(k, 0.5, { type: 'lp', f: 5200 * p, f1: 700, q: 0.7, tau: 0.09, color: 'pink' })), 0, 1.3);
  k.add(out, L(k, thump(k, 190 * p, 58 * p, 0.45, 0.1, 3)), 0, 0.55);
  k.add(out, L(k, burst(k, 0.2, { f: 900 * p, q: 1.2, tau: 0.05 })), 0, 0.6);
  k.add(out, L(k, burst(k, 0.25, { f: 330 * p, q: 1, tau: 0.07 })), 0, 0.85);                                 // chest
  for (let i = 0; i < 8; i++) k.add(out, L(k, zap(k, k.rand(2200, 4200) * p, k.rand(300, 700) * p, 0.07, { tau: 0.022, jitter: 0.08 })), k.rand(0, 0.024), 0.26);
  k.add(out, L(k, crackle(k, 0.75, { rate: 700, rateEnd: 15, f: 4200, q: 1, tau: 0.22 })), 0.03, 0.3);
  k.add(out, L(k, burst(k, 0.5, { type: 'hp', f: 5000, tau: 0.15 })), 0.01, 0.1);
  const t = k.rand(0.26, 0.3);                                                                    // the action cycles
  k.add(out, L(k, clank(k, 1700, 0.02, { dur: 0.1, partials: [1, 1.7, 2.53], noise: 0.6 })), t, 0.2);
  k.add(out, L(k, clank(k, 1350, 0.025, { dur: 0.1, partials: [1, 1.7, 2.53], noise: 0.6 })), t + 0.09, 0.24);
  if (oc) {
    const sh = k.gain(k.fm(0.7, k.sweep(0.7, 1100, 700), 1.414, k.env(0.7, [[0, 7], [0.7, 0.5]])), k.perc(0.7, 0.002, 0.2));
    k.add(out, L(k, sh), 0.002, 0.3);
    k.add(out, L(k, thump(k, 110, 40, 0.6, 0.17, 3)), 0, 0.55);
    k.add(out, L(k, crackle(k, 1.1, { rate: 600, rateEnd: 12, f: 6200, tau: 0.35 })), 0.03, 0.3);
  }
  k.shape(out, 2.2);
  k.reverb(out, { decay: oc ? 1.3 : 1.0, wet: 0.2, damp: 3000, size: 1.3 });
  return finish(k, out, { peak: 0.97 });
}

function lance(k, oc) {
  const p = k.vary(1, 0.025) * (oc ? 0.88 : 1), dur = oc ? 3.0 : 2.5, out = k.zeros(dur);
  k.add(out, L(k, click(k, { dur: 0.002, hp: 5000 })), 0, 1);
  k.add(out, L(k, burst(k, 0.08, { type: 'hp', f: 3500, tau: 0.012 })), 0, 0.9);                    // the crack
  k.add(out, L(k, thump(k, 300 * p, 46 * p, 0.8, 0.17, 3.5)), 0, 0.75);                           // the slam
  k.add(out, L(k, burst(k, 0.3, { f: 420 * p, q: 0.9, tau: 0.08 })), 0, 0.6);
  const scream = zap(k, 5200 * p, 240 * p, 0.2, { tau: 0.06, shape: 0.35, jitter: 0.04 });
  k.add(out, L(k, k.bp(scream, k.sweep(0.2, 6000, 500), 0.8)), 0, 0.7);
  k.add(out, L(k, k.lp(zap(k, 2600 * p, 120 * p, 0.25, { type: 'square', tau: 0.08, shape: 0.4 }), 3000)), 0, 0.5);
  const ring = k.gain(k.fm(1.5, k.sweep(1.5, 540 * p, 470 * p), 2.76, k.env(1.5, [[0, 3], [1.5, 0.2, 0.5]])), k.perc(1.5, 0.002, 0.42));
  k.add(out, L(k, ring), 0.004, 0.3);                                                             // the rail rings on
  const roll = k.gain(k.lp(k.noise(dur - 0.05, 'brown'), k.sweep(dur - 0.05, 700, 180), 0.8), k.perc(dur - 0.05, 0.02, 0.7));
  k.gain(roll, k.wander(dur - 0.05, 0.8, 0.3, 7));
  k.add(out, L(k, roll), 0.02, 0.4);                                                              // thunder
  k.add(out, L(k, burst(k, 1.2, { type: 'lp', f: 2400, f1: 400, tau: 0.3, color: 'pink' })), 0.01, 0.26);
  k.add(out, L(k, crackle(k, 1.1, { rate: 600, rateEnd: 10, f: 3800, tau: 0.3 })), 0.03, 0.22);
  if (oc) {
    const sh = k.gain(k.fm(1.2, k.sweep(1.2, 880, 620), 1.414, k.env(1.2, [[0, 8], [1.2, 0.5]])), k.perc(1.2, 0.002, 0.35));
    k.add(out, L(k, sh), 0.002, 0.3);
    k.add(out, L(k, thump(k, 100, 34, 1.0, 0.3, 3)), 0, 0.55);
    k.add(out, L(k, crackle(k, 1.8, { rate: 700, rateEnd: 10, f: 6200, tau: 0.6 })), 0.03, 0.26);
  }
  k.shape(out, 2.4);
  k.reverb(out, { decay: 2.0, wet: 0.3, damp: 2600, size: 1.6 });
  return finish(k, out, { peak: 0.98, fadeOut: 0.2 });
}

const FIRE = { sidearm, carbine, scatter, lance };
const HEFT = { sidearm: 1.18, carbine: 1, scatter: 0.82, lance: 0.66 };   // pitch factor of the handling sounds
for (const id of Object.keys(FIRE)) {
  def(`wpn_${id}_fire`, { cat: 'weapon', vars: id === 'carbine' ? 5 : 3, gen: (k) => FIRE[id](k, false) });
  def(`wpn_${id}_fire_oc`, { cat: 'weapon', vars: id === 'carbine' ? 3 : 2, gen: (k) => FIRE[id](k, true) });
  // reload starts: latch, the spent cell slides out with a breath of coolant, and drops away
  def(`wpn_${id}_reload`, { cat: 'handling', vars: 2, gen: (k) => {
    const h = HEFT[id] * k.vary(1, 0.03), out = k.zeros(0.5);
    k.add(out, L(k, clank(k, 2400 * h, 0.012, { dur: 0.05, partials: [1, 1.5, 2.3] })), 0, 0.7);
    k.add(out, L(k, burst(k, 0.14, { f: 1300 * h, f1: 650 * h, q: 1.5, atk: 0.02, tau: 0.05 })), 0.05, 0.5);
    k.add(out, L(k, burst(k, 0.2, { type: 'hp', f: 5200, atk: 0.01, tau: 0.06 })), 0.06, 0.16);
    k.add(out, L(k, clank(k, 620 * h, 0.03, { dur: 0.12, partials: [1, 2.1, 3.3], noise: 0.4, noiseF: 1500 })), 0.24, 0.5);
    k.add(out, L(k, thump(k, 150 * h, 80 * h, 0.08, 0.02)), 0.24, 0.4);
    return finish(k, out, { peak: 0.6 });
  } });
  // reload ends: the fresh cell scrapes in, seats with a thunk and the weapon charges
  def(`wpn_${id}_reloaded`, { cat: 'handling', vars: 2, gen: (k) => {
    const h = HEFT[id] * k.vary(1, 0.03), cd = 0.16 / h, out = k.zeros(0.42 + cd);
    k.add(out, L(k, burst(k, 0.09, { f: 1700 * h, f1: 2600 * h, q: 1.4, atk: 0.03, tau: 0.03 })), 0, 0.4);
    k.add(out, L(k, thump(k, 170 * h, 75 * h, 0.1, 0.028, 2)), 0.09, 0.8);
    k.add(out, L(k, clank(k, 1500 * h, 0.018, { dur: 0.08, partials: [1, 1.66, 2.9], noise: 0.5 })), 0.09, 0.6);
    const chirp = k.gain(k.fm(cd, k.sweep(cd, 420 * h, 1500 * h, 'exp', 1.4), 2, 1.2), k.env(cd, [[0, 0], [cd * 0.3, 0.6], [cd * 0.9, 1], [cd, 0]]));
    k.add(out, L(k, chirp), 0.14, 0.3);
    k.add(out, L(k, click(k, { hp: 3000 })), 0.15 + cd, 0.35);
    if (id === 'scatter') k.add(out, L(k, clank(k, 1250, 0.025, { dur: 0.1, noise: 0.7 })), 0.2 + cd, 0.5);   // pump home
    return finish(k, out, { peak: 0.62 });
  } });
}
// The lance charges before it fires: a capacitor whine that climbs and trembles.
def('wpn_lance_charge', { cat: 'handling', vars: 1, gen: (k) => {
  const d = 0.9, f = k.sweep(d, 180, 1650, 'exp', 1.6), f2 = f.map((v) => v * 2.01);
  const x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'sine', f2), 0.4], [burst(k, d, { type: 'hp', f: 3000, f1: 7000, atk: d * 0.9, tau: 1 }), 0.15]);
  k.trem(x, 26, 0.45); k.lp(x, k.sweep(d, 900, 6000), 1.2);
  k.gain(x, k.env(d, [[0, 0], [0.05, 0.25], [d * 0.92, 1, 1.6], [d, 0]]));
  return finish(k, x, { peak: 0.5 });
} });
def('wpn_switch', { cat: 'handling', vars: 3, gen: (k) => {
  const out = k.zeros(0.34);
  k.add(out, L(k, whoosh(k, 0.2, 500, 1500, { q: 1.2, peakAt: 0.45 })), 0, 0.45);
  for (let i = 0; i < 3; i++) k.add(out, L(k, clank(k, k.rand(1800, 3200), 0.008, { dur: 0.04, partials: [1, 1.6], noise: 0.5 })), k.rand(0.03, 0.14), 0.2);
  k.add(out, L(k, thump(k, 190, 110, 0.06, 0.016)), 0.17, 0.5);
  k.add(out, L(k, clank(k, 1400, 0.014, { dur: 0.06, noise: 0.6 })), 0.17, 0.5);
  k.add(out, L(k, tone(k, 880, 0.05, { f1: 1320, type: 'tri' })), 0.21, 0.12);
  return finish(k, out, { peak: 0.5 });
} });
def('wpn_empty', { cat: 'handling', vars: 2, gen: (k) => {
  const out = k.zeros(0.16);
  k.add(out, L(k, click(k, { hp: 2000 })), 0, 0.9);
  k.add(out, L(k, clank(k, k.vary(2600, 0.05), 0.01, { dur: 0.05, partials: [1, 1.48], noise: 0.4 })), 0, 0.6);
  k.add(out, L(k, k.lp(tone(k, 140, 0.07, { type: 'square', rel: 0.04 }), 900)), 0.02, 0.35);
  return finish(k, out, { peak: 0.5 });
} });
def('wpn_ads_in', { cat: 'handling', vars: 2, gen: (k) => finish(k, k.mix([L(k, whoosh(k, 0.13, 700, 1900, { peakAt: 0.4 })), 0.7], [L(k, click(k, { hp: 2200, lp: 6000 })), 0.35, 0.1]), { peak: 0.2 }) });
def('wpn_ads_out', { cat: 'handling', vars: 2, gen: (k) => finish(k, k.mix([L(k, whoosh(k, 0.12, 1600, 600, { peakAt: 0.4 })), 0.7]), { peak: 0.16 }) });

// --- energy impacts, one recipe per surface (section 5.2) ------------------------------------------------
function splash(k, out, g = 0.5) {                      // what the bolt itself does when it lands
  k.add(out, L(k, burst(k, 0.06, { type: 'hp', f: 3000, tau: 0.015 })), 0, g);
  k.add(out, L(k, zap(k, k.rand(1500, 2300), k.rand(350, 600), 0.05, { tau: 0.016 })), 0, g * 0.6);
}
const debris = (k, out, n, lo, hi, t1, g) => k.scatter(out, n, 0.02, t1, () => L(k, burst(k, 0.012, { f: k.rand(lo, hi), q: 2, tau: 0.003 })), g * 0.4, g, 1.6);
function grit(k, { f, q = 0.9, tau = 0.05, thud = 200, n = 6, lo = 2500, hi = 6000, ring = null, dur = 0.38 }) {
  const out = k.zeros(dur); splash(k, out);
  k.add(out, L(k, burst(k, 0.2, { f: k.vary(f, 0.1), q, tau })), 0, 0.9);
  k.add(out, L(k, burst(k, 0.12, { type: 'lp', f: thud, tau: 0.03, color: 'pink' })), 0, 0.8);
  if (ring) k.add(out, L(k, k.modal(0.2, ring.map(([m, t, g]) => [k.vary(m, 0.06), t, g]))), 0, 0.35);
  debris(k, out, n, lo, hi, dur - 0.08, 0.3);
  return out;
}
const HIT = {
  concrete: (k) => grit(k, { f: 2200, thud: 220, n: 7 }),
  asphalt: (k) => grit(k, { f: 1800, thud: 180, n: 5, hi: 5000 }),
  brick: (k) => grit(k, { f: 1500, q: 1.2, thud: 260, n: 6, lo: 1800, hi: 4500 }),
  tile: (k) => grit(k, { f: 3400, thud: 300, n: 8, lo: 4000, hi: 8000, ring: [[2900, 0.04, 1], [4700, 0.03, 0.7], [6800, 0.02, 0.5]] }),
  metal: (k) => { const out = k.zeros(0.6); splash(k, out, 0.4); k.add(out, L(k, clank(k, k.rand(700, 1300), 0.2, { dur: 0.55, noise: 0.5 })), 0, 0.9); return out; },
  grate: (k) => {
    const out = k.zeros(0.45); splash(k, out, 0.4);
    k.add(out, L(k, clank(k, k.rand(1400, 2200), 0.09, { dur: 0.4, partials: [1, 1.37, 2.2, 3.1, 4.6, 6.2], tilt: 0.85 })), 0, 0.8);
    k.add(out, L(k, crackle(k, 0.2, { rate: 500, rateEnd: 40, f: 5000, q: 2, tau: 0.07 })), 0.01, 0.4);
    return out;
  },
  wood: (k) => {
    const out = k.zeros(0.34); splash(k, out, 0.35);
    k.add(out, L(k, k.reson(burst(k, 0.12, { type: 'lp', f: 2500, tau: 0.02 }), k.rand(340, 440), 6)), 0, 0.9);
    k.add(out, L(k, k.reson(burst(k, 0.1, { type: 'lp', f: 3000, tau: 0.015 }), k.rand(700, 860), 5)), 0, 0.5);
    k.add(out, L(k, thump(k, 170, 110, 0.07, 0.02)), 0, 0.5);
    debris(k, out, 4, 1500, 3500, 0.18, 0.35);
    return out;
  },
  dirt: (k) => { const out = k.zeros(0.3); splash(k, out, 0.3); k.add(out, L(k, burst(k, 0.16, { type: 'lp', f: 300, tau: 0.05, color: 'pink' })), 0, 1); k.add(out, L(k, burst(k, 0.2, { f: 1800, q: 0.7, atk: 0.006, tau: 0.06 })), 0, 0.5); debris(k, out, 5, 1500, 3500, 0.2, 0.18); return out; },
  grass: (k) => { const out = k.zeros(0.3); splash(k, out, 0.3); k.add(out, L(k, burst(k, 0.14, { type: 'lp', f: 250, tau: 0.04, color: 'pink' })), 0, 0.9); k.add(out, L(k, burst(k, 0.22, { type: 'hp', f: 3500, atk: 0.008, tau: 0.07 })), 0, 0.3); return out; },
  gravel: (k) => { const out = k.zeros(0.42); splash(k, out, 0.35); k.add(out, L(k, burst(k, 0.12, { type: 'lp', f: 320, tau: 0.035, color: 'pink' })), 0, 0.8); debris(k, out, 16, 2000, 6500, 0.3, 0.5); return out; },
  glass: (k) => {
    const out = k.zeros(0.6); splash(k, out, 0.3);
    k.add(out, L(k, click(k, { hp: 4000 })), 0, 0.8);
    k.add(out, L(k, k.modal(0.4, Array.from({ length: 7 }, () => [k.rand(2800, 9000), k.rand(0.03, 0.12), k.rand(0.4, 1)]))), 0, 0.7);
    k.scatter(out, 10, 0.03, 0.42, () => L(k, k.modal(0.08, [[k.rand(3500, 9500), k.rand(0.01, 0.03), 1]])), 0.08, 0.3, 1.4);
    return out;
  },
  water: (k) => {
    const out = k.zeros(0.6); splash(k, out, 0.25);
    k.add(out, L(k, whoosh(k, 0.22, 900, 2600, { q: 1, peakAt: 0.2, color: 'white' })), 0, 0.9);
    k.add(out, L(k, burst(k, 0.4, { type: 'hp', f: 5000, atk: 0.02, tau: 0.15 })), 0.01, 0.35);       // the bolt boils the surface
    k.scatter(out, 5, 0.05, 0.32, () => L(k, tone(k, k.rand(280, 520), 0.045, { f1: k.rand(600, 900), rel: 0.03 })), 0.2, 0.45);
    return out;
  },
  plastic: (k) => { const out = k.zeros(0.24); splash(k, out, 0.35); k.add(out, L(k, k.reson(burst(k, 0.1, { type: 'lp', f: 4000, tau: 0.02 }), k.rand(760, 900), 7)), 0, 0.9); k.add(out, L(k, k.reson(burst(k, 0.08, { type: 'lp', f: 4000, tau: 0.012 }), k.rand(1550, 1800), 6)), 0, 0.5); return out; },
  carpet: (k) => { const out = k.zeros(0.22); splash(k, out, 0.22); k.add(out, L(k, burst(k, 0.14, { type: 'lp', f: 220, tau: 0.04, color: 'pink' })), 0, 1); k.lp(out, 2600); return out; },
};
for (const s of Object.keys(HIT)) def(`hit_${s}`, { cat: 'impact', vars: 3, gen: (k) => finish(k, k.shape(HIT[s](k), 1.3), { peak: 0.8 }) });
// A heavier, duller version for enemy shots landing near the player.
def('hit_enemy_shot', { cat: 'impact', vars: 3, gen: (k) => { const out = grit(k, { f: 1300, thud: 160, n: 5, hi: 4000 }); k.add(out, L(k, thump(k, 150, 60, 0.1, 0.03, 2)), 0, 0.6); return finish(k, k.shape(out, 1.5), { peak: 0.8 }); } });
// Bolt striking a machine: armour clang with a fizz (the hit confirmation you hear at range).
def('hit_robot', { cat: 'impact', vars: 4, gen: (k) => {
  const out = k.zeros(0.4); splash(k, out, 0.5);
  k.add(out, L(k, clank(k, k.rand(520, 900), 0.11, { dur: 0.35, partials: [1, 2.3, 3.9, 6.1], noise: 0.6, noiseF: 2400 })), 0, 0.9);
  k.add(out, L(k, thump(k, 180, 90, 0.08, 0.02, 2)), 0, 0.5);
  return finish(k, k.shape(out, 1.4), { peak: 0.8 });
} });
def('hit_robot_crit', { cat: 'impact', vars: 3, gen: (k) => {
  const out = k.zeros(0.5); splash(k, out, 0.6);
  k.add(out, L(k, clank(k, k.rand(900, 1300), 0.14, { dur: 0.45, partials: [1, 2.76, 5.4, 8.9], noise: 0.5 })), 0, 0.9);
  k.add(out, L(k, crackle(k, 0.3, { rate: 800, rateEnd: 30, f: 6000, tau: 0.09 })), 0, 0.5);
  k.add(out, L(k, tone(k, 2100, 0.12, { f1: 2900, type: 'tri', rel: 0.1 })), 0, 0.22);              // a bright "that one counted" tick
  return finish(k, k.shape(out, 1.5), { peak: 0.85 });
} });
// Bolt stopped by an encrypted shield: glassy, hollow, no damage done.
def('hit_shield', { cat: 'impact', vars: 3, gen: (k) => {
  const out = k.zeros(0.45), f = k.rand(620, 780);
  k.add(out, L(k, k.gain(k.fm(0.4, f, 2.4, k.env(0.4, [[0, 5], [0.4, 0.3]])), k.perc(0.4, 0.001, 0.09))), 0, 0.8);
  k.add(out, L(k, whoosh(k, 0.25, 3000, 900, { peakAt: 0.1 })), 0, 0.4);
  k.add(out, L(k, thump(k, 240, 150, 0.1, 0.03)), 0, 0.5);
  return finish(k, out, { peak: 0.75 });
} });

// --- explosions, sparks, steam ---------------------------------------------------------------------------
function explosion(k, big) {
  const dur = big ? 2.4 : 1.1, out = k.zeros(dur);
  k.add(out, L(k, click(k, { dur: 0.004, hp: 2000 })), 0, 1);
  k.add(out, L(k, burst(k, 0.1, { type: 'hp', f: 2500, tau: 0.015 })), 0, 0.8);
  k.add(out, L(k, thump(k, big ? 110 : 150, big ? 32 : 44, big ? 1.1 : 0.5, big ? 0.36 : 0.15, 4)), 0, 0.8);
  k.add(out, L(k, burst(k, dur * 0.7, { type: 'lp', f: 5000, f1: 300, q: 0.7, tau: big ? 0.35 : 0.14, color: 'pink' })), 0, 1.3);
  k.add(out, L(k, burst(k, 0.5, { f: big ? 380 : 520, q: 0.8, tau: big ? 0.16 : 0.1 })), 0, 0.8);                         // the crunch in the middle
  const rum = k.gain(k.lp(k.noise(dur - 0.05, 'brown'), 180), k.perc(dur - 0.05, 0.03, big ? 0.8 : 0.3));
  k.add(out, L(k, k.gain(rum, k.wander(dur - 0.05, 0.75, 0.3, 9))), 0.02, 0.7);
  k.scatter(out, big ? 16 : 8, 0.12, dur * 0.6, () => L(k, clank(k, k.rand(1400, 5000), k.rand(0.01, 0.04), { dur: 0.12, partials: [1, 1.7, 2.9], noise: 0.5 })), 0.05, 0.22, 1.5);
  k.shape(out, 3);
  k.reverb(out, { decay: big ? 2.2 : 1.0, wet: 0.28, damp: 2400, size: big ? 1.7 : 1.2 });
  return finish(k, out, { peak: 0.98, fadeOut: 0.15 });
}
def('explosion_small', { cat: 'explosion', vars: 3, gen: (k) => explosion(k, false) });
def('explosion_large', { cat: 'explosion', vars: 3, gen: (k) => explosion(k, true) });
def('sparks', { cat: 'fx', vars: 4, gen: (k) => {
  const dur = k.rand(0.3, 0.5), out = k.zeros(dur), n = k.rint(2, 5);
  for (let i = 0; i < n; i++) {
    const t = k.rand(0, dur - 0.12);
    k.add(out, L(k, zap(k, k.rand(3000, 7000), k.rand(700, 1400), k.rand(0.02, 0.045), { tau: 0.012, jitter: 0.15 })), t, k.rand(0.4, 0.9));
    k.add(out, L(k, crackle(k, 0.1, { rate: 1500, rateEnd: 100, f: k.rand(4500, 7500), tau: 0.03 })), t, 0.6);
  }
  return finish(k, out, { peak: 0.6 });
} });
def('steam_burst', { cat: 'fx', vars: 3, gen: (k) => {
  const d = k.rand(0.9, 1.3), x = k.noise(d);
  k.hp(x, 2200); k.bp(x, k.wander(d, 5500, 900, 5), 0.6);
  k.gain(x, k.env(d, [[0, 0], [0.04, 1], [d * 0.45, 0.7], [d, 0, 1.6]]));
  return finish(k, x, { peak: 0.5 });
} });
