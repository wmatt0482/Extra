// Castellan Automation security machines (section 5.8). Each type has a voice you can pick out in the dark:
//   drone   (Wasp)       high rotor whine, quick double chirps, light pips
//   hound                fast metal paws, a snarling FM growl, a snapping discharge
//   trooper (Custodian)  heavy servo-assisted steps, a level two-tone challenge, boxy bursts
//   turret               stepper buzz, a hard lock-on beep, a tight rattle of shots
//   aegis                ground-shaking steps, a horn, a long cannon wind-up, a humming shield
// Names: rob_<type>_<servo|step|alert|lost|fire|windup|hurt|down>, loops rob_drone_rotor / rob_aegis_shield /
// rob_turret_idle, shared rob_shield_up / rob_shield_down / rob_shield_hit / rob_spawn / rob_stun / rob_hack.
import { L, click, thump, burst, zap, crackle, whoosh, clank, servo, tone, formant, finish, finishLoop } from './common.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };
const R = (name, vars, gen, extra = {}) => def(name, { cat: 'robot', vars, gen, ...extra });

/** Synthetic machine "word": a formant sweep that reads as an utterance without being speech. */
function bark(k, dur, f0, f1, vowels, drive = 2) {
  const f = k.sweep(dur, f0, f1, 'exp');
  const fm = [0, 1, 2].map((i) => k.env(dur, vowels.map((v, j) => [dur * j / Math.max(1, vowels.length - 1), v[i]])));
  const src = k.osc(dur, 'saw', f), out = k.zeros(dur);
  [[fm[0], 5, 1], [fm[1], 7, 0.7], [fm[2], 8, 0.35]].forEach(([fr, q, g]) => k.add(out, k.bp(new Float32Array(src), fr, q), 0, g));
  k.shape(out, drive);
  return k.gain(out, k.env(dur, [[0, 0], [0.012, 1], [dur * 0.8, 0.8], [dur, 0]]));
}
/** Generic power-down: pitch and brightness fall away, a last relay tick. */
function powerDown(k, dur, f, heavy) {
  const out = k.zeros(dur + 0.1);
  k.add(out, L(k, k.lp(zap(k, f, f * 0.12, dur, { tau: dur * 0.45, shape: 1.4, atk: 0.005 }), k.sweep(dur, 2600, 200))), 0, 0.8);
  k.add(out, L(k, servo(k, dur * 0.8, f * 1.5, { rise: 0.02, fall: 0.9, end: 0.15, gear: 0.5 })), 0, 0.4);
  k.add(out, L(k, crackle(k, dur, { rate: 400, rateEnd: 6, f: 4200, tau: dur * 0.35 })), 0, 0.3);
  if (heavy) k.add(out, L(k, thump(k, 90, 30, 0.5, 0.18, 2.5)), dur * 0.75, 0.8);
  k.add(out, L(k, click(k, { hp: 1800 })), dur * 0.92, 0.5);
  return out;
}
/** Shared collapse: parts hitting the ground after the pop. */
const clatter = (k, out, n, t0, t1, lo, hi, g) => k.scatter(out, n, t0, t1, () => L(k, clank(k, k.rand(lo, hi), k.rand(0.02, 0.07), { dur: 0.2, noise: 0.6 })), g * 0.3, g, 1.3);
function pop(k, dur, f0, size) {
  const out = k.zeros(dur);
  k.add(out, L(k, click(k, { hp: 2000 })), 0, 1);
  k.add(out, L(k, thump(k, f0, f0 * 0.28, 0.4 * size, 0.13 * size, 3.5)), 0, 1.1);
  k.add(out, L(k, burst(k, 0.5 * size, { type: 'lp', f: 5000, f1: 400, tau: 0.12 * size, color: 'pink' })), 0, 0.9);
  k.add(out, L(k, crackle(k, 0.6, { rate: 1200, rateEnd: 15, f: 5000, tau: 0.18 })), 0.01, 0.4);
  return out;
}

// --- drone (Wasp) ---------------------------------------------------------------------------------------
def('rob_drone_rotor', { cat: 'robotloop', vars: 2, sr: 32000, gen: (k) => {
  const d = 2.5, bpf = k.vary(205, 0.04), out = k.zeros(d);
  for (let r = 0; r < 4; r++) {                                         // four rotors, never quite in tune: that is the beating
    const f = k.wander(d, bpf * (1 + (r - 1.5) * 0.013), bpf * 0.008, 3);
    k.add(out, k.osc(d, 'saw', f), 0, 0.22);
    k.add(out, k.osc(d, 'square', f.map((v) => v * 2.003), { pw: 0.2 }), 0, 0.1);
  }
  k.lp(out, 4200, 0.8); k.peak(out, bpf * 4, 2, 6);
  k.add(out, L(k, k.hp(k.noise(d, 'pink'), 2500)), 0, 0.12);            // air wash
  k.trem(out, bpf / 16, 0.15);
  return finishLoop(k, out, { peak: 0.6, xf: 0.4 });
} });
R('rob_drone_servo', 3, (k) => finish(k, servo(k, k.rand(0.12, 0.2), k.rand(1500, 2100), { bright: 6000, gear: 0.2 }), { peak: 0.25 }));
R('rob_drone_step', 2, (k) => finish(k, servo(k, 0.1, k.rand(900, 1200), { bright: 5000 }), { peak: 0.12 }));   // drones do not walk: a rotor trim blip
R('rob_drone_alert', 3, (k) => {
  const a = k.vary(2250, 0.05), out = k.zeros(0.32);
  k.add(out, tone(k, a, 0.09, { f1: a * 1.5, type: 'square', rel: 0.03 }), 0, 0.6);
  k.add(out, tone(k, a * 1.19, 0.11, { f1: a * 1.78, type: 'square', rel: 0.04 }), 0.12, 0.7);
  k.lp(out, 6500); k.ring(out, 61, 0.25);
  return finish(k, out, { peak: 0.5 });
});
R('rob_drone_lost', 2, (k) => finish(k, k.lp(tone(k, 2400, 0.28, { f1: 1300, type: 'square', rel: 0.1, vib: 0.02, vibRate: 22 }), 5000), { peak: 0.35 }));
def('rob_drone_fire', { cat: 'robotfire', vars: 4, gen: (k) => {
  const p = k.vary(1, 0.06), out = k.zeros(0.26);
  k.add(out, L(k, click(k, { hp: 4500 })), 0, 0.7);
  k.add(out, L(k, zap(k, 2600 * p, 760 * p, 0.07, { tau: 0.022, type: 'square' })), 0, 0.8);
  k.add(out, L(k, thump(k, 320, 150, 0.06, 0.016, 1.5)), 0, 0.4);
  k.add(out, L(k, burst(k, 0.2, { type: 'lp', f: 4500, f1: 1200, tau: 0.04 })), 0, 0.25);
  return finish(k, k.shape(out, 1.5), { peak: 0.75 });
} });
R('rob_drone_windup', 2, (k) => finish(k, k.lp(tone(k, 900, 0.22, { f1: 2600, type: 'saw', atk: 0.12, rel: 0.02 }), 5000), { peak: 0.3 }));
R('rob_drone_hurt', 3, (k) => {
  const out = k.zeros(0.3);
  k.add(out, L(k, clank(k, k.rand(1700, 2500), 0.03, { dur: 0.15, noise: 0.6 })), 0, 0.8);
  k.add(out, L(k, k.trem(servo(k, 0.25, 420, { rise: 0.05, fall: 0.5, start: 1.4, end: 0.8, bright: 4000 }), 38, 0.9)), 0.01, 0.5);   // rotor stutter
  return finish(k, out, { peak: 0.6 });
});
R('rob_drone_down', 2, (k) => {
  const out = pop(k, 1.5, 190, 0.7);
  k.add(out, L(k, k.trem(servo(k, 1.1, 820, { rise: 0.02, fall: 0.95, start: 1, end: 0.12, bright: 5000 }), 30, 0.6)), 0.02, 0.6);   // rotors spin down
  clatter(k, out, 5, 0.5, 1.2, 1500, 4000, 0.4);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, k.shape(out, 2), { peak: 0.72 });
}, { prio: 7 });

// --- hound ----------------------------------------------------------------------------------------------
R('rob_hound_step', 4, (k) => {
  const out = k.zeros(0.16), f = k.rand(1100, 1500);
  k.add(out, L(k, click(k, { hp: 2200, lp: 7000 })), 0, 0.8);
  k.add(out, L(k, clank(k, f, 0.018, { dur: 0.08, partials: [1, 2.2, 3.7], noise: 0.5 })), 0, 0.7);
  k.add(out, L(k, thump(k, 150, 75, 0.06, 0.018, 1.5)), 0, 0.6);
  return finish(k, out, { peak: 0.5 });
}, { poly: 5 });
R('rob_hound_servo', 3, (k) => finish(k, servo(k, k.rand(0.1, 0.16), k.rand(700, 950), { bright: 4500, gear: 0.5, rise: 0.3 }), { peak: 0.25 }));
R('rob_hound_alert', 3, (k) => {
  const d = 0.55, f = k.env(d, [[0, 70], [0.2, 105], [0.42, 95], [d, 180]]);
  const g = k.gain(k.fm(d, f, 0.5, k.env(d, [[0, 2], [0.3, 7], [d, 3]]), { feedback: 0.6 }), k.env(d, [[0, 0], [0.04, 0.8], [0.4, 1], [d, 0]]));
  k.trem(g, 34, 0.7); k.bp(g, k.sweep(d, 500, 1400), 0.8); k.shape(g, 3);
  const out = k.mix([L(k, g), 0.9], [k.lp(tone(k, 1500, 0.08, { f1: 2300, type: 'square', rel: 0.03 }), 5000), 0.4, 0.44]);
  return finish(k, out, { peak: 0.7 });
});
R('rob_hound_lost', 2, (k) => { const d = 0.4, g = k.gain(k.fm(d, k.sweep(d, 140, 75), 0.5, 4, { feedback: 0.5 }), k.env(d, [[0, 0], [0.05, 1], [d, 0]])); k.trem(g, 28, 0.6); k.bp(g, 700, 0.8); return finish(k, k.shape(g, 2), { peak: 0.4 }); });
def('rob_hound_fire', { cat: 'robotfire', vars: 3, gen: (k) => {                                   // the lunge: jaws and a contact discharge
  const out = k.zeros(0.5);
  k.add(out, L(k, whoosh(k, 0.14, 500, 2400, { peakAt: 0.7 })), 0, 0.5);
  k.add(out, L(k, clank(k, k.rand(700, 900), 0.05, { dur: 0.25, noise: 0.8 })), 0.12, 1);
  k.add(out, L(k, thump(k, 170, 60, 0.14, 0.04, 2.5)), 0.12, 0.9);
  k.add(out, L(k, zap(k, 3400, 500, 0.09, { tau: 0.03, jitter: 0.15 })), 0.125, 0.6);
  k.add(out, L(k, crackle(k, 0.3, { rate: 1000, rateEnd: 30, f: 5200, tau: 0.08 })), 0.13, 0.5);
  return finish(k, k.shape(out, 1.8), { peak: 0.85 });
} });
R('rob_hound_windup', 2, (k) => { const d = 0.3, g = k.gain(k.fm(d, k.sweep(d, 90, 240, 'exp', 1.5), 0.5, 6, { feedback: 0.6 }), k.env(d, [[0, 0], [d * 0.9, 1, 1.5], [d, 0]])); k.trem(g, 40, 0.7); k.bp(g, k.sweep(d, 500, 1800), 0.8); return finish(k, k.shape(g, 3), { peak: 0.5 }); });
R('rob_hound_hurt', 3, (k) => {
  const out = k.zeros(0.32);
  k.add(out, L(k, clank(k, k.rand(900, 1300), 0.05, { dur: 0.25, noise: 0.7 })), 0, 0.9);
  k.add(out, L(k, k.lp(tone(k, 1900, 0.13, { f1: 900, type: 'saw', rel: 0.08, vib: 0.05, vibRate: 40 }), 4500)), 0.01, 0.4);   // a yelp of feedback
  return finish(k, out, { peak: 0.6 });
});
R('rob_hound_down', 2, (k) => {
  const out = pop(k, 1.6, 150, 0.8);
  k.add(out, powerDown(k, 0.9, 420, false), 0.05, 0.5);
  clatter(k, out, 7, 0.25, 1.1, 800, 2600, 0.5);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, k.shape(out, 2), { peak: 0.74 });
}, { prio: 7 });

// --- trooper (Custodian) --------------------------------------------------------------------------------
R('rob_trooper_step', 4, (k) => {
  const out = k.zeros(0.4);
  k.add(out, L(k, thump(k, 110, 48, 0.16, 0.05, 2.5)), 0, 1);
  k.add(out, L(k, burst(k, 0.1, { type: 'lp', f: 300, tau: 0.03, color: 'pink' })), 0, 0.8);
  k.add(out, L(k, clank(k, k.rand(420, 560), 0.04, { dur: 0.2, noise: 0.6, noiseF: 1800 })), 0, 0.5);
  k.add(out, L(k, servo(k, 0.22, k.rand(520, 640), { rise: 0.3, fall: 0.5, bright: 2600, gear: 0.4 })), 0.08, 0.22);   // the actuator takes the weight
  return finish(k, out, { peak: 0.65, drive: 1.3 });
}, { poly: 5, ref: 4.5 });
R('rob_trooper_servo', 3, (k) => finish(k, servo(k, k.rand(0.22, 0.34), k.rand(430, 560), { bright: 3000, gear: 0.4 }), { peak: 0.3 }));
R('rob_trooper_alert', 3, (k) => {
  const p = k.vary(1, 0.03), w = bark(k, 0.5, 150 * p, 118 * p, [[450, 1200, 2500], [700, 1100, 2600], [320, 2100, 2900]]);
  const out = k.mix([tone(k, 880 * p, 0.09, { type: 'square', rel: 0.02 }), 0.35], [tone(k, 660 * p, 0.12, { type: 'square', rel: 0.03 }), 0.35, 0.11], [L(k, w), 0.9, 0.26]);
  k.lp(out, 4200); k.ring(out, 48, 0.18);
  return finish(k, out, { peak: 0.7 });
});
R('rob_trooper_lost', 2, (k) => { const w = bark(k, 0.4, 130, 98, [[600, 1000, 2400], [400, 1700, 2600]], 1.5); return finish(k, k.lp(w, 3500), { peak: 0.4 }); });
def('rob_trooper_fire', { cat: 'robotfire', vars: 4, gen: (k) => {
  const p = k.vary(1, 0.04), out = k.zeros(0.42);
  k.add(out, L(k, click(k, { hp: 3000 })), 0, 0.8);
  k.add(out, L(k, k.lp(zap(k, 640 * p, 180 * p, 0.1, { type: 'square', tau: 0.035, shape: 0.5 }), 2400)), 0, 0.9);
  k.add(out, L(k, thump(k, 140 * p, 62, 0.13, 0.04, 2.5)), 0, 0.9);
  k.add(out, L(k, burst(k, 0.08, { f: 1500, q: 1, tau: 0.02 })), 0, 0.6);
  k.add(out, L(k, burst(k, 0.36, { type: 'lp', f: 2200, f1: 500, tau: 0.08, color: 'pink' })), 0.004, 0.3);
  k.shape(out, 2); k.reverb(out, { decay: 0.4, wet: 0.12 });
  return finish(k, out, { peak: 0.88 });
} });
R('rob_trooper_windup', 2, (k) => finish(k, k.mix([servo(k, 0.3, 700, { rise: 0.9, fall: 0.05, start: 0.4, end: 1, bright: 3500 }), 0.7], [tone(k, 520, 0.28, { f1: 1050, type: 'tri', atk: 0.2, rel: 0.02 }), 0.4]), { peak: 0.4 }));
R('rob_trooper_hurt', 3, (k) => {
  const out = k.zeros(0.42);
  k.add(out, L(k, clank(k, k.rand(380, 560), 0.09, { dur: 0.4, partials: [1, 2.3, 3.9, 6.1], noise: 0.7, noiseF: 2200 })), 0, 1);
  k.add(out, L(k, thump(k, 150, 70, 0.1, 0.03, 2)), 0, 0.6);
  k.add(out, L(k, servo(k, 0.2, 480, { rise: 0.1, fall: 0.7, start: 1.3, end: 0.6, bright: 2600 })), 0.03, 0.25);
  return finish(k, out, { peak: 0.65 });
});
R('rob_trooper_down', 2, (k) => {
  const out = pop(k, 2.0, 130, 1);
  const w = bark(k, 0.8, 140, 42, [[600, 1100, 2400], [450, 900, 2200], [300, 700, 2000]], 2);   // a last word, running down
  k.add(out, L(k, w), 0.08, 0.5);
  k.add(out, powerDown(k, 1.1, 360, true), 0.1, 0.55);
  clatter(k, out, 9, 0.35, 1.5, 350, 1800, 0.55);
  k.reverb(out, { decay: 1.0, wet: 0.22 });
  return finish(k, k.shape(out, 2.2), { peak: 0.74 });
}, { prio: 7 });

// --- turret ---------------------------------------------------------------------------------------------
def('rob_turret_idle', { cat: 'robotloop', vars: 1, sr: 22050, vol: 0.3, ref: 2, max: 25, gen: (k) => {
  const d = 3, x = k.mix([k.osc(d, 'saw', 100), 0.3], [k.osc(d, 'sine', 200), 0.3], [k.osc(d, 'sine', 50), 0.4], [k.lp(k.noise(d, 'pink'), 1500), 0.12]);
  k.lp(x, 900); k.trem(x, 0.66, 0.2);
  return finishLoop(k, x, { peak: 0.4, xf: 0.4 });
} });
R('rob_turret_servo', 3, (k) => { const d = k.rand(0.25, 0.4), x = servo(k, d, k.rand(230, 300), { bright: 2600, gear: 0.7, gearRate: k.rand(55, 70), rise: 0.1, fall: 0.15 }); return finish(k, x, { peak: 0.3 }); });
R('rob_turret_step', 2, (k) => finish(k, clank(k, k.rand(900, 1200), 0.02, { dur: 0.08, noise: 0.5 }), { peak: 0.2 }));   // traverse stop
R('rob_turret_alert', 2, (k) => {
  const out = k.zeros(0.42), f = k.vary(1040, 0.02);
  k.add(out, tone(k, f, 0.07, { type: 'square', rel: 0.01 }), 0, 0.6);
  k.add(out, tone(k, f, 0.07, { type: 'square', rel: 0.01 }), 0.11, 0.6);
  k.add(out, tone(k, f * 1.5, 0.16, { type: 'square', rel: 0.03 }), 0.22, 0.7);
  return finish(k, k.lp(out, 5000), { peak: 0.4 });
});
R('rob_turret_lost', 2, (k) => finish(k, k.lp(k.mix([tone(k, 1040, 0.08, { type: 'square', rel: 0.02 }), 0.6], [tone(k, 780, 0.16, { type: 'square', rel: 0.05 }), 0.6, 0.12]), 4500), { peak: 0.35 }));
def('rob_turret_fire', { cat: 'robotfire', vars: 4, gap: 0.03, gen: (k) => {
  const p = k.vary(1, 0.03), out = k.zeros(0.22);
  k.add(out, L(k, click(k, { hp: 3500 })), 0, 0.9);
  k.add(out, L(k, burst(k, 0.05, { f: 1250 * p, q: 2, tau: 0.012 })), 0, 0.9);
  k.add(out, L(k, k.lp(zap(k, 900 * p, 260 * p, 0.05, { type: 'square', tau: 0.016 }), 3000)), 0, 0.6);
  k.add(out, L(k, thump(k, 190, 90, 0.07, 0.02, 2)), 0, 0.7);
  k.add(out, L(k, burst(k, 0.18, { type: 'lp', f: 3000, f1: 900, tau: 0.035 })), 0.003, 0.22);
  return finish(k, k.shape(out, 2), { peak: 0.82 });
} });
R('rob_turret_windup', 2, (k) => finish(k, servo(k, 0.45, 520, { rise: 0.95, fall: 0.02, start: 0.25, end: 1, bright: 4000, gear: 0.6, gearRate: 40 }), { peak: 0.4 }));
R('rob_turret_hurt', 3, (k) => { const out = k.zeros(0.3); k.add(out, L(k, clank(k, k.rand(600, 800), 0.07, { dur: 0.28, noise: 0.7 })), 0, 1); k.add(out, L(k, crackle(k, 0.2, { rate: 700, rateEnd: 40, f: 5000, tau: 0.06 })), 0, 0.4); return finish(k, out, { peak: 0.6 }); });
R('rob_turret_down', 2, (k) => {
  const out = pop(k, 1.6, 140, 0.9);
  k.add(out, powerDown(k, 1.0, 300, false), 0.05, 0.6);
  k.add(out, L(k, crackle(k, 1.2, { rate: 500, rateEnd: 8, f: 5500, tau: 0.4 })), 0.1, 0.4);
  clatter(k, out, 4, 0.3, 0.9, 600, 2000, 0.4);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, k.shape(out, 2), { peak: 0.74 });
}, { prio: 7 });

// --- aegis ----------------------------------------------------------------------------------------------
R('rob_aegis_step', 3, (k) => {
  const out = k.zeros(0.9);
  k.add(out, L(k, thump(k, 80, 30, 0.4, 0.13, 3.5)), 0, 1.1);
  k.add(out, L(k, burst(k, 0.25, { type: 'lp', f: 260, tau: 0.06, color: 'brown' })), 0, 0.9);
  k.add(out, L(k, clank(k, k.rand(210, 280), 0.1, { dur: 0.45, partials: [1, 2.4, 4.1, 6.6], noise: 0.6, noiseF: 1200 })), 0, 0.5);
  k.add(out, L(k, burst(k, 0.4, { type: 'hp', f: 3500, atk: 0.03, tau: 0.12 })), 0.12, 0.14);                           // hydraulics vent
  k.add(out, L(k, servo(k, 0.4, 210, { rise: 0.25, fall: 0.6, bright: 1500, gear: 0.5 })), 0.1, 0.25);
  k.reverb(out, { decay: 0.6, wet: 0.14, damp: 1500 });
  return finish(k, out, { peak: 0.7, drive: 1.3 });
}, { ref: 7, max: 110, prio: 6 });
R('rob_aegis_servo', 2, (k) => finish(k, k.mix([servo(k, 0.6, k.rand(150, 190), { bright: 1600, gear: 0.5, rise: 0.25, fall: 0.4 }), 0.8], [burst(k, 0.5, { type: 'hp', f: 3000, atk: 0.1, tau: 0.2 }), 0.06]), { peak: 0.4 }), { ref: 5 });
R('rob_aegis_alert', 2, (k) => {                                                                 // a horn you feel in your chest
  const d = 1.3, f = k.env(d, [[0, 62], [0.12, 73.4], [d, 72]]);
  const x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'saw', f.map((v) => v * 1.498)), 0.35], [k.osc(d, 'square', f.map((v) => v * 2.005), { pw: 0.35 }), 0.25]);
  k.lp(x, k.env(d, [[0, 300], [0.2, 1900], [d * 0.7, 1500], [d, 400]]), 1.4); k.peak(x, 620, 2, 7);
  k.gain(x, k.env(d, [[0, 0], [0.06, 1], [d * 0.75, 0.9], [d, 0]])); k.shape(x, 2.5);
  const out = k.pad(x, 0.5); k.reverb(out, { decay: 1.0, wet: 0.25, damp: 1800, size: 1.6 });
  return finish(k, out, { peak: 0.9 });
}, { ref: 9, max: 160, prio: 8 });
R('rob_aegis_lost', 1, (k) => { const d = 0.7, f = k.sweep(d, 73, 55); const x = k.mix([k.osc(d, 'saw', f), 0.6], [k.osc(d, 'saw', f.map((v) => v * 1.5)), 0.3]); k.lp(x, 900, 1.2); k.gain(x, k.env(d, [[0, 0], [0.05, 1], [d, 0]])); return finish(k, x, { peak: 0.5 }); }, { ref: 7 });
def('rob_aegis_fire', { cat: 'robotfire', vars: 3, ref: 9, max: 160, prio: 8, gen: (k) => {
  const out = k.zeros(1.3);
  k.add(out, L(k, click(k, { hp: 2200 })), 0, 0.9);
  k.add(out, L(k, thump(k, 150, 34, 0.7, 0.22, 4)), 0, 1.2);
  k.add(out, L(k, k.lp(zap(k, 1300, 90, 0.3, { tau: 0.1, type: 'saw', shape: 0.5, jitter: 0.1 }), 2600)), 0, 0.8);    // plasma tearing out
  k.add(out, L(k, burst(k, 0.6, { type: 'lp', f: 3600, f1: 300, tau: 0.16, color: 'pink' })), 0, 0.8);
  k.add(out, L(k, crackle(k, 0.8, { rate: 700, rateEnd: 10, f: 3600, tau: 0.25 })), 0.03, 0.3);
  k.shape(out, 2.6); k.reverb(out, { decay: 1.2, wet: 0.25, damp: 2200, size: 1.5 });
  return finish(k, out, { peak: 0.96 });
} });
R('rob_aegis_windup', 1, (k) => {
  const d = 0.95, f = k.sweep(d, 70, 420, 'exp', 1.7);
  const x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'sine', f.map((v) => v * 3.01)), 0.3], [burst(k, d, { type: 'bp', f: 1200, f1: 5000, q: 1, atk: d * 0.95, tau: 1 }), 0.25]);
  k.trem(x, k.sweep(d, 8, 42, 'lin'), 0.7); k.lp(x, k.sweep(d, 500, 5000), 1.3);
  k.gain(x, k.env(d, [[0, 0], [0.08, 0.3], [d * 0.96, 1, 1.5], [d, 0]]));
  return finish(k, k.shape(x, 1.6), { peak: 0.7 });
}, { ref: 8, max: 120, prio: 8 });
R('rob_aegis_hurt', 3, (k) => {
  const out = k.zeros(0.6);
  k.add(out, L(k, clank(k, k.rand(190, 260), 0.16, { dur: 0.55, partials: [1, 2.4, 4.1, 6.6, 9.3], noise: 0.7, noiseF: 1500 })), 0, 1);
  k.add(out, L(k, thump(k, 110, 45, 0.18, 0.05, 2.5)), 0, 0.8);
  return finish(k, out, { peak: 0.75, drive: 1.3 });
}, { ref: 6 });
R('rob_aegis_down', 1, (k) => {
  const out = pop(k, 3.4, 95, 1.6);
  k.add(out, L(k, thump(k, 70, 24, 1.2, 0.4, 4)), 0, 1);
  k.add(out, powerDown(k, 2.2, 240, true), 0.15, 0.6);
  const d = 1.8, f = k.sweep(d, 73, 24, 'exp', 1.4), horn = k.mix([k.osc(d, 'saw', f), 0.6], [k.osc(d, 'saw', f.map((v) => v * 1.498)), 0.4]);
  k.lp(horn, k.sweep(d, 1600, 200), 1.3); k.gain(horn, k.env(d, [[0, 0], [0.1, 1], [d, 0]]));
  k.add(out, L(k, horn), 0.2, 0.5);                                                               // the horn, dying
  clatter(k, out, 14, 0.4, 2.6, 200, 1500, 0.6);
  k.shape(out, 2.5); k.reverb(out, { decay: 2.0, wet: 0.3, damp: 2000, size: 1.7 });
  return finish(k, out, { peak: 0.9, fadeOut: 0.2 });
}, { ref: 12, max: 220, prio: 10 });
def('rob_aegis_shield', { cat: 'robotloop', vars: 1, sr: 32000, vol: 0.5, ref: 4, max: 45, gen: (k) => {
  const d = 3.2, out = k.zeros(d);
  for (const [f, g] of [[60, 0.5], [120, 0.4], [180, 0.2], [240, 0.12]]) k.add(out, k.osc(d, 'sine', f), 0, g);
  for (const f of [1210, 1820, 2433, 3645]) k.add(out, k.trem(k.osc(d, 'sine', k.wander(d, f, f * 0.004, 2)), k.rand(0.6, 2.2), 0.8, k.R()), 0, 0.06);
  k.add(out, L(k, k.bp(k.noise(d, 'pink'), k.wander(d, 2400, 900, 1.5), 3)), 0, 0.08);
  return finishLoop(k, out, { peak: 0.5, xf: 0.5 });
} });

// --- shared ---------------------------------------------------------------------------------------------
R('rob_shield_up', 2, (k) => {
  const out = k.zeros(0.9);
  k.add(out, L(k, whoosh(k, 0.5, 400, 4200, { peakAt: 0.8 })), 0, 0.5);
  [1210, 1820, 2433].forEach((f, i) => k.add(out, tone(k, f * 0.5, 0.7, { f1: f, atk: 0.3, rel: 0.3 }), i * 0.03, 0.25));
  k.add(out, L(k, thump(k, 80, 160, 0.3, 0.1, 1)), 0.3, 0.6);
  return finish(k, out, { peak: 0.6 });
});
R('rob_shield_down', 2, (k) => {
  const out = k.zeros(1.1);
  k.add(out, L(k, burst(k, 0.3, { type: 'hp', f: 2800, tau: 0.07 })), 0, 0.9);
  k.add(out, L(k, k.modal(0.8, Array.from({ length: 10 }, () => [k.rand(1200, 6500), k.rand(0.08, 0.35), k.rand(0.4, 1)]))), 0, 0.7);
  k.add(out, L(k, k.lp(zap(k, 2400, 110, 0.45, { tau: 0.18, shape: 0.8 }), 3500)), 0, 0.6);
  k.add(out, L(k, thump(k, 150, 40, 0.4, 0.13, 2.5)), 0, 0.9);
  k.add(out, L(k, crackle(k, 0.8, { rate: 900, rateEnd: 15, f: 5200, tau: 0.25 })), 0.01, 0.45);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, k.shape(out, 1.6), { peak: 0.78 });
}, { prio: 8, ref: 6, max: 100 });
R('rob_spawn', 2, (k) => {
  const out = k.zeros(0.7);
  k.add(out, L(k, servo(k, 0.5, 620, { rise: 0.8, fall: 0.1, start: 0.3, bright: 3200 })), 0, 0.6);
  k.add(out, tone(k, 660, 0.06, { type: 'square', rel: 0.02 }), 0.42, 0.25);
  k.add(out, tone(k, 990, 0.1, { type: 'square', rel: 0.04 }), 0.5, 0.3);
  return finish(k, k.lp(out, 4500), { peak: 0.45 });
});
R('rob_stun', 2, (k) => {
  const out = k.zeros(0.9);
  k.add(out, L(k, crackle(k, 0.8, { rate: 1400, rateEnd: 40, f: 4800, tau: 0.3 })), 0, 0.7);
  k.add(out, L(k, k.trem(k.lp(zap(k, 900, 140, 0.7, { tau: 0.3, shape: 1.2 }), 2500), 27, 0.9)), 0, 0.7);
  return finish(k, k.shape(out, 1.5), { peak: 0.6 });
});
R('rob_hack', 1, (k) => {
  const out = k.zeros(0.8), notes = [988, 784, 1175, 880, 1318, 1568];
  notes.forEach((f, i) => k.add(out, tone(k, f, 0.06, { type: 'square', rel: 0.02 }), i * 0.07, 0.4));
  k.add(out, tone(k, 1568, 0.3, { type: 'tri', atk: 0.01, rel: 0.25 }), 0.44, 0.4);
  k.lp(out, 5000); k.crush(out, 6, 3);
  return finish(k, out, { peak: 0.4 });
});
