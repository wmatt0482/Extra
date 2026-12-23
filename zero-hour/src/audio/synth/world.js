// The district's hardware: doors of each kind, terminals and keypads, and the grid coming back to life.
import { L, click, thump, burst, crackle, whoosh, clank, servo, tone, bell, finish } from './common.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };
const D = (name, vars, gen, extra = {}) => def(name, { cat: 'door', vars, gen, ...extra });
const T = (name, vars, gen, extra = {}) => def(name, { cat: 'terminal', vars, gen, ...extra });

/** Dry hinge creak: a stick-slip saw whose pitch wobbles, through a narrow band. */
function creak(k, dur, f0, f1) {
  const f = k.sweep(dur, f0, f1), w = k.wander(dur, 1, 0.12, 30);
  for (let i = 0; i < f.length; i++) f[i] *= w[i];
  const x = k.osc(dur, 'saw', f);
  k.trem(x, k.vary(46, 0.2), 0.8); k.bp(x, k.sweep(dur, f0 * 4, f1 * 5), 3);
  return k.gain(x, k.env(dur, [[0, 0], [dur * 0.2, 1], [dur * 0.7, 0.7], [dur, 0]]));
}
/** Chain or mesh rattle: a stream of little metal ticks at `rate` per second. */
function rattle(k, dur, rate, lo, hi, tau = 0.4) {
  const out = k.zeros(dur);
  k.scatter(out, Math.round(dur * rate), 0, dur - 0.05, () => L(k, clank(k, k.rand(lo, hi), k.rand(0.008, 0.03), { dur: 0.08, partials: [1, 1.8, 2.9], noise: 0.4 })), 0.3, 1);
  return k.gain(out, k.perc(dur, 0.02, dur * tau));
}

// --- doors ----------------------------------------------------------------------------------------------
D('door_swing_open', 3, (k) => {
  const out = k.zeros(0.95);
  k.add(out, L(k, click(k, { hp: 1800, lp: 6000 })), 0, 0.6);
  k.add(out, L(k, clank(k, k.rand(1300, 1700), 0.02, { dur: 0.1, noise: 0.5 })), 0.02, 0.5);                           // latch
  k.add(out, L(k, creak(k, k.rand(0.4, 0.55), k.rand(170, 230), k.rand(230, 300))), 0.1, 0.3);
  k.add(out, L(k, whoosh(k, 0.5, 300, 900, { peakAt: 0.4 })), 0.08, 0.25);
  k.add(out, L(k, thump(k, 120, 70, 0.08, 0.02)), 0.68, 0.3);                                                          // stop
  return finish(k, out, { peak: 0.55 });
});
D('door_swing_close', 3, (k) => {
  const out = k.zeros(0.75);
  k.add(out, L(k, creak(k, 0.25, k.rand(250, 300), k.rand(170, 210))), 0, 0.2);
  k.add(out, L(k, whoosh(k, 0.28, 800, 300, { peakAt: 0.7 })), 0, 0.25);
  k.add(out, L(k, thump(k, 115, 48, 0.2, 0.06, 2.2)), 0.26, 1);
  k.add(out, L(k, burst(k, 0.16, { type: 'lp', f: 420, tau: 0.04, color: 'pink' })), 0.26, 0.9);
  k.add(out, L(k, clank(k, k.rand(1300, 1700), 0.02, { dur: 0.1, noise: 0.5 })), 0.275, 0.5);
  k.add(out, L(k, rattle(k, 0.2, 40, 900, 2000)), 0.28, 0.15);
  return finish(k, out, { peak: 0.75 });
});
D('door_slide_open', 2, (k) => {
  const out = k.zeros(1.0);
  k.add(out, L(k, burst(k, 0.3, { type: 'hp', f: 3200, atk: 0.01, tau: 0.09 })), 0, 0.5);                              // seal releases
  k.add(out, L(k, servo(k, 0.6, k.rand(290, 340), { rise: 0.15, fall: 0.2, bright: 2800 })), 0.06, 0.55);
  k.add(out, L(k, thump(k, 130, 60, 0.1, 0.03, 1.8)), 0.64, 0.8);
  k.add(out, L(k, clank(k, 900, 0.03, { dur: 0.15, noise: 0.5 })), 0.64, 0.4);
  return finish(k, out, { peak: 0.6 });
});
D('door_slide_close', 2, (k) => {
  const out = k.zeros(1.0);
  k.add(out, L(k, servo(k, 0.55, k.rand(310, 350), { rise: 0.15, fall: 0.25, start: 0.7, end: 0.4, bright: 2800 })), 0, 0.55);
  k.add(out, L(k, thump(k, 140, 55, 0.14, 0.04, 2)), 0.55, 0.9);
  k.add(out, L(k, clank(k, 800, 0.03, { dur: 0.15, noise: 0.5 })), 0.55, 0.45);
  k.add(out, L(k, burst(k, 0.3, { type: 'hp', f: 3600, atk: 0.02, tau: 0.08 })), 0.6, 0.35);                           // seal takes
  return finish(k, out, { peak: 0.65 });
});
function rollup(k, closing) {
  const d = 1.9, out = k.zeros(d + 0.5), hz = k.vary(9, 0.1);
  const motor = servo(k, d, 110, { rise: 0.1, fall: 0.08, bright: 1400, gear: 0.5, gearRate: 22 });
  const slats = k.trem(k.lp(k.noise(d, 'brown'), 320), hz, 0.9);
  const mid = k.trem(burst(k, d, { f: 1400, q: 0.8, atk: 0.1, tau: 3 }), hz, 0.85);
  k.gain(slats, k.env(d, [[0, 0], [0.15, 1], [d - 0.1, 1], [d, 0]]));
  k.add(out, L(k, motor), 0, 0.35); k.add(out, L(k, slats), 0, 0.9); k.add(out, L(k, mid), 0, 0.3);
  k.add(out, L(k, rattle(k, d, 24, 700, 2400, 3)), 0, 0.35);
  k.add(out, L(k, clank(k, 420, 0.09, { dur: 0.4, noise: 0.8, noiseF: 1500 })), 0, 0.4);
  k.add(out, L(k, thump(k, closing ? 95 : 130, 40, 0.3, closing ? 0.1 : 0.05, closing ? 3 : 1.5)), d, closing ? 1.1 : 0.5);
  k.add(out, L(k, clank(k, closing ? 300 : 520, 0.1, { dur: 0.4, noise: 0.8, noiseF: 1300 })), d, closing ? 0.7 : 0.4);
  k.reverb(out, { decay: 0.7, wet: 0.15, damp: 2400 });
  return finish(k, out, { peak: closing ? 0.62 : 0.7, drive: 1.2 });
}
D('door_rollup_open', 2, (k) => rollup(k, false), { ref: 4, max: 70 });
D('door_rollup_close', 2, (k) => rollup(k, true), { ref: 4, max: 70 });
D('door_gate_open', 2, (k) => {
  const out = k.zeros(1.5);
  k.add(out, L(k, clank(k, k.rand(600, 760), 0.07, { dur: 0.3, noise: 0.6 })), 0, 0.7);                                // latch lifts
  const sq = creak(k, 0.8, k.rand(520, 640), k.rand(700, 880)); k.add(out, L(k, sq), 0.15, 0.3);
  k.add(out, L(k, rattle(k, 1.1, 30, 1500, 4200, 0.7)), 0.1, 0.5);
  k.add(out, L(k, clank(k, 380, 0.12, { dur: 0.45, noise: 0.5 })), 1.0, 0.5);
  return finish(k, out, { peak: 0.65 });
});
D('door_gate_close', 2, (k) => {
  const out = k.zeros(1.4);
  k.add(out, L(k, creak(k, 0.5, k.rand(760, 880), k.rand(540, 620))), 0, 0.25);
  k.add(out, L(k, rattle(k, 0.6, 30, 1500, 4200, 3)), 0, 0.4);
  k.add(out, L(k, clank(k, k.rand(330, 400), 0.16, { dur: 0.6, noise: 0.8, noiseF: 1800 })), 0.55, 1);
  k.add(out, L(k, thump(k, 120, 55, 0.14, 0.04, 2)), 0.55, 0.6);
  k.add(out, L(k, rattle(k, 0.7, 45, 1500, 4500, 0.3)), 0.57, 0.5);                                                    // the mesh shivers
  return finish(k, out, { peak: 0.8 });
});
D('door_locked', 2, (k) => {
  const out = k.zeros(0.55);
  k.add(out, L(k, clank(k, k.rand(1100, 1400), 0.025, { dur: 0.12, noise: 0.6 })), 0, 0.7);
  k.add(out, L(k, thump(k, 130, 80, 0.07, 0.02)), 0.005, 0.5);
  k.add(out, L(k, clank(k, k.rand(1000, 1300), 0.025, { dur: 0.12, noise: 0.6 })), 0.13, 0.6);
  k.add(out, k.lp(tone(k, 185, 0.08, { type: 'square', rel: 0.02 }), 1400), 0.26, 0.3);
  k.add(out, k.lp(tone(k, 185, 0.12, { type: 'square', rel: 0.03 }), 1400), 0.38, 0.3);
  return finish(k, out, { peak: 0.55 });
});
D('door_unlock', 2, (k) => {
  const out = k.zeros(0.6);
  k.add(out, tone(k, 740, 0.07, { type: 'tri', rel: 0.03 }), 0, 0.4);
  k.add(out, tone(k, 1110, 0.12, { type: 'tri', rel: 0.06 }), 0.09, 0.45);
  k.add(out, L(k, thump(k, 160, 70, 0.1, 0.03, 2)), 0.22, 0.9);                                                        // the bolt throws
  k.add(out, L(k, clank(k, 950, 0.04, { dur: 0.2, noise: 0.6 })), 0.22, 0.6);
  return finish(k, out, { peak: 0.6 });
});

// --- terminals and keypads ------------------------------------------------------------------------------
T('term_open', 1, (k) => {
  const out = k.zeros(0.7);
  k.add(out, L(k, thump(k, 140, 70, 0.08, 0.02)), 0, 0.5);
  k.add(out, tone(k, 320, 0.22, { f1: 1180, type: 'tri', atk: 0.01, rel: 0.06 }), 0.02, 0.4);
  for (let i = 0; i < 4; i++) k.add(out, tone(k, k.pick([1175, 1568, 1976, 2349]), 0.035, { type: 'square', rel: 0.012 }), 0.27 + i * 0.055, 0.16);
  k.add(out, L(k, whoosh(k, 0.4, 600, 3000, { peakAt: 0.6 })), 0, 0.12);
  return finish(k, k.lp(out, 6000), { peak: 0.45 });
});
T('term_close', 1, (k) => finish(k, k.mix([tone(k, 1180, 0.18, { f1: 300, type: 'tri', rel: 0.08 }), 0.5], [L(k, click(k, { hp: 2000, lp: 6000 })), 0.4, 0.17]), { peak: 0.35 }));
T('term_key', 4, (k) => {
  const out = k.zeros(0.09);
  k.add(out, L(k, click(k, { hp: 1500, lp: 5000 })), 0, 0.8);
  k.add(out, L(k, k.reson(burst(k, 0.05, { type: 'lp', f: 3000, tau: 0.008 }), k.rand(820, 1040), 5)), 0, 0.7);
  k.add(out, tone(k, k.pick([1320, 1480, 1660]), 0.03, { rel: 0.02 }), 0.004, 0.12);
  return finish(k, out, { peak: 0.3 });
});
const ROW = [697, 770, 852, 941], COL = [1209, 1336, 1477];
T('keypad_key', 6, (k, v) => {
  const out = k.mix([tone(k, ROW[v % 4], 0.085, { rel: 0.02 }), 0.5], [tone(k, COL[v % 3], 0.085, { rel: 0.02 }), 0.5], [L(k, click(k, { hp: 1500, lp: 4500 })), 0.3]);
  return finish(k, out, { peak: 0.3 });
});
// Puzzle parts: a rocker switch, a block or cable dropped into a slot, one detent of a dial.
T('term_toggle', 3, (k) => {
  const out = k.zeros(0.13);
  k.add(out, L(k, click(k, { hp: 900, lp: 4200 })), 0, 0.9);
  k.add(out, L(k, k.reson(burst(k, 0.05, { type: 'lp', f: 2400, tau: 0.01 }), k.rand(420, 520), 6)), 0.002, 0.8);
  k.add(out, L(k, click(k, { hp: 2000, lp: 7000 })), 0.045, 0.35);                                                   // the spring settling
  return finish(k, out, { peak: 0.34 });
});
T('term_drop', 3, (k) => {
  const out = k.zeros(0.24);
  k.add(out, L(k, thump(k, 210, 120, 0.07, 0.02, 1)), 0, 0.8);
  k.add(out, L(k, burst(k, 0.06, { f: 1500, q: 1.2, tau: 0.014 })), 0, 0.6);
  k.add(out, tone(k, k.pick([523.3, 587.3, 659.3]), 0.1, { rel: 0.07 }), 0.012, 0.16);                               // it seats: a small confirming pip
  return finish(k, out, { peak: 0.36 });
});
T('term_dial', 4, (k) => {
  const out = k.zeros(0.06);
  k.add(out, L(k, click(k, { hp: 2200, lp: 8000 })), 0, 0.8);
  k.add(out, L(k, k.reson(burst(k, 0.03, { type: 'lp', f: 5000, tau: 0.004 }), k.rand(1900, 2300), 8)), 0, 0.6);
  return finish(k, out, { peak: 0.24 });
});
T('term_ok', 1, (k) => finish(k, k.mix([bell(k, 659.3, 0.3, { ratio: 2, index: 1.2, tau: 0.08 }), 0.6], [bell(k, 880, 0.45, { ratio: 2, index: 1.2, tau: 0.13 }), 0.7, 0.085]), { peak: 0.42 }));
T('term_error', 1, (k) => {
  const out = k.zeros(0.36), buzz = (d) => k.lp(k.mix([tone(k, 155, d, { type: 'square', rel: 0.02 }), 0.6], [tone(k, 233, d, { type: 'saw', rel: 0.02 }), 0.4]), 1300);
  k.add(out, buzz(0.1), 0, 0.8); k.add(out, buzz(0.15), 0.14, 0.8);
  return finish(k, out, { peak: 0.42 });
});
T('term_hint', 1, (k) => finish(k, bell(k, 987.8, 0.4, { ratio: 3, index: 0.8, tau: 0.12 }), { peak: 0.3 }));
T('term_solved', 1, (k) => {
  const out = k.zeros(1.6);
  [587.3, 740, 880, 1174.7].forEach((f, i) => k.add(out, bell(k, f, 0.9, { ratio: 2, index: 1.6, tau: 0.22 }), i * 0.085, 0.5));
  k.add(out, L(k, thump(k, 150, 60, 0.12, 0.035, 2)), 0.34, 0.6);                                                      // a relay closes somewhere
  k.add(out, L(k, clank(k, 820, 0.05, { dur: 0.2, noise: 0.5 })), 0.34, 0.35);
  k.add(out, L(k, servo(k, 0.7, 240, { rise: 0.9, fall: 0.05, start: 0.3, bright: 2400 })), 0.36, 0.22);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, out, { peak: 0.55 });
});

// --- power ----------------------------------------------------------------------------------------------
// A zone lights up: the contactor slams, the grid hum climbs to pitch, tubes tink awake, and it settles.
def('power_on', { cat: 'power', vars: 2, gen: (k) => {
  const d = 3.4, out = k.zeros(d), r = 1.3;
  k.add(out, L(k, click(k, { hp: 1500 })), 0, 0.8);
  k.add(out, L(k, thump(k, 130, 44, 0.3, 0.09, 3)), 0, 1);
  k.add(out, L(k, clank(k, k.rand(380, 460), 0.12, { dur: 0.5, noise: 0.8, noiseF: 1600 })), 0, 0.6);
  const f = k.env(d, [[0, 22], [r, 60, 0.5], [d, 60]]), hum = k.zeros(d);
  [[1, 0.5], [2, 0.5], [3, 0.3], [4, 0.2], [5, 0.14], [7, 0.08]].forEach(([h, g]) => k.add(hum, k.osc(d, 'sine', f.map((v) => v * h)), 0, g));
  k.shape(hum, 1.4);
  k.gain(hum, k.env(d, [[0, 0], [0.1, 0.3], [r, 1, 1.5], [r + 0.5, 0.75], [d - 0.6, 0.5], [d, 0]]));
  k.add(out, L(k, hum), 0.03, 0.8);
  const whir = k.gain(k.bp(k.noise(d, 'pink'), k.env(d, [[0, 300], [r, 2600, 0.6], [d, 1800]]), 1.2), k.env(d, [[0, 0], [r, 1, 2], [r + 0.8, 0.25], [d, 0]]));
  k.add(out, L(k, whir), 0.03, 0.3);
  k.scatter(out, 9, r - 0.3, r + 0.9, () => L(k, k.modal(0.15, [[k.rand(2800, 5200), 0.03, 1], [k.rand(5500, 8000), 0.015, 0.5]])), 0.05, 0.16);   // tubes strike
  k.add(out, L(k, clank(k, 560, 0.06, { dur: 0.3, noise: 0.6 })), r, 0.35);                                           // second relay
  k.add(out, L(k, whoosh(k, 0.9, 800, 5000, { peakAt: 0.4 })), r - 0.2, 0.14);
  k.reverb(out, { decay: 1.4, wet: 0.2, damp: 3000, size: 1.5 });
  return finish(k, out, { peak: 0.9, fadeOut: 0.3 });
} });
def('power_off', { cat: 'power', vars: 2, gen: (k) => {
  const d = 1.6, out = k.zeros(d);
  k.add(out, L(k, thump(k, 120, 40, 0.3, 0.09, 3)), 0, 1);
  k.add(out, L(k, clank(k, k.rand(330, 400), 0.1, { dur: 0.4, noise: 0.8, noiseF: 1400 })), 0, 0.6);
  const f = k.sweep(d, 60, 14, 'exp', 1.3), hum = k.zeros(d);
  [[1, 0.5], [2, 0.5], [3, 0.3], [5, 0.15]].forEach(([h, g]) => k.add(hum, k.osc(d, 'sine', f.map((v) => v * h)), 0, g));
  k.gain(hum, k.env(d, [[0, 1], [d, 0, 0.7]]));
  k.add(out, L(k, hum), 0.02, 0.7);
  k.add(out, L(k, crackle(k, 0.5, { rate: 300, rateEnd: 10, f: 3500, tau: 0.15 })), 0.02, 0.2);
  k.reverb(out, { decay: 1.0, wet: 0.2, damp: 2200 });
  return finish(k, out, { peak: 0.8, fadeOut: 0.2 });
} });
