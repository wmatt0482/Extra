// The player: footsteps for every surface (section 5.2) at walk, sprint and crouch, jump / land / mantle,
// damage, shield states, low-health pulse, down and reboot, and the four LINK abilities.
import { L, click, thump, burst, zap, crackle, whoosh, clank, tone, bell, finish, finishLoop } from './common.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };

// --- footsteps ------------------------------------------------------------------------------------------
// A step is heel (a low thump), an optional scuff, then toe (a brighter tap), coloured by what is underfoot:
// struck resonances for metal, wood, tile and plastic; scattered grains for gravel, dirt, grass and glass;
// a splash for water. `bright` is the overall low-pass, which is what makes carpet carpet.
const SURF = {
  concrete: { thF: 240, tap: [1700, 1.2, 0.012, 0.35], scuff: [2600, 0.8, 0.03, 0.12], bright: 5500 },
  asphalt: { thF: 210, tap: [1400, 1.1, 0.013, 0.3], scuff: [3200, 0.8, 0.035, 0.2], grains: [5, 3000, 6000, 0.004, 0.1, 0.12], wet: 0.1, bright: 6000 },
  brick: { thF: 280, tap: [1900, 1.5, 0.01, 0.4], scuff: [2200, 0.8, 0.03, 0.1], bright: 5000 },
  tile: { thF: 300, thG: 0.7, tap: [2900, 2.5, 0.009, 0.6], scuff: [4000, 0.9, 0.02, 0.06], modes: [[2350, 0.02, 0.15], [3900, 0.012, 0.1]], bright: 8000 },
  metal: { thF: 190, tap: [1200, 2, 0.012, 0.4], modes: [[310, 0.09, 0.35], [845, 0.07, 0.3], [1390, 0.05, 0.22], [2260, 0.03, 0.15], [3620, 0.02, 0.08]], bright: 7000 },
  grate: { thF: 170, thG: 0.6, tap: [2000, 1.6, 0.01, 0.4], modes: [[520, 0.06, 0.25], [1180, 0.05, 0.3], [2470, 0.04, 0.28], [4100, 0.03, 0.2], [5900, 0.02, 0.12]], rattle: 0.2, bright: 9000 },
  wood: { thF: 160, tap: [800, 3, 0.02, 0.5], modes: [[128, 0.05, 0.5], [262, 0.04, 0.4], [590, 0.025, 0.2]], creak: 0.08, bright: 4000 },
  dirt: { thF: 150, thTau: 0.035, tap: [600, 0.8, 0.025, 0.25], scuff: [1800, 0.6, 0.05, 0.2], grains: [6, 1500, 4000, 0.006, 0.12, 0.12], bright: 3500 },
  grass: { thF: 130, thG: 0.7, thTau: 0.04, scuff: [4200, 0.7, 0.06, 0.45, 0.02], grains: [8, 3000, 7000, 0.004, 0.14, 0.1], bright: 7500 },
  gravel: { thF: 170, thG: 0.6, scuff: [3000, 0.7, 0.06, 0.25], grains: [22, 1800, 6500, 0.006, 0.14, 0.45], bright: 8500 },
  glass: { thF: 220, thG: 0.5, tap: [3200, 3, 0.01, 0.4], pings: [10, 3000, 8000, 0.12, 0.3], bright: 10000 },
  water: { thF: 140, thG: 0.5, splash: 0.8, bright: 6000 },
  plastic: { thF: 260, thG: 0.6, tap: [950, 5, 0.018, 0.6], modes: [[410, 0.03, 0.4], [870, 0.02, 0.3]], bright: 5000 },
  carpet: { thF: 120, thTau: 0.04, thG: 0.9, tap: [500, 0.7, 0.03, 0.15], scuff: [1500, 0.6, 0.05, 0.12], bright: 1800 },
};
const GAIT = {
  walk: { gap: 0.075, heel: 1, toe: 0.7, scuff: 1, weight: 0.16, dur: 0.3, bright: 1, peak: 0.6 },
  sprint: { gap: 0.032, heel: 1.25, toe: 0.9, scuff: 1.5, weight: 0.3, dur: 0.27, bright: 1.1, peak: 0.78 },
  crouch: { gap: 0.11, heel: 0.55, toe: 0.5, scuff: 1.4, weight: 0.07, dur: 0.34, bright: 0.6, peak: 0.36 },
};
/** One footstep: surface name, gait name. Exported for the surface table in the measurement tool. */
export function footstep(k, surface, gait) {
  const S = SURF[surface], M = GAIT[gait], out = k.zeros(M.dur + (S.splash ? 0.25 : 0)), gap = M.gap * k.vary(1, 0.2);
  const strike = (t, g, hi) => {                                      // one contact: heel (hi = 0) or toe (hi = 1)
    const thF = k.vary(S.thF, 0.08) * (hi ? 1.25 : 1);
    k.add(out, L(k, burst(k, 0.09, { type: 'bp', f: thF * 1.1, q: 0.8, atk: 0.002, tau: (S.thTau || 0.022) * (hi ? 0.7 : 1), color: 'pink' })), t, g * (S.thG ?? 1) * (hi ? 0.6 : 1));
    if (S.tap) { const [f, q, tau, tg] = S.tap; k.add(out, L(k, burst(k, 0.06, { f: k.vary(f, 0.1) * (hi ? 1.15 : 0.9), q, tau })), t, g * tg * (hi ? 1 : 0.55)); }
    if (S.modes) k.add(out, L(k, k.modal(0.3, S.modes.map(([f, tau, mg]) => [k.vary(f, 0.05) * (hi ? 1.06 : 1), tau, mg]))), t, g * 0.5);
  };
  k.add(out, L(k, thump(k, k.vary(105, 0.1), 62, 0.09, 0.028, 1)), 0, M.weight * M.heel);   // body weight
  strike(0, M.heel, 0);
  strike(gap, M.toe, 1);
  if (S.scuff) { const [f, q, tau, g, atk = 0.008] = S.scuff; k.add(out, L(k, burst(k, 0.16, { f: k.vary(f, 0.12), q, atk, tau })), gap * 0.3, g * M.scuff); }
  if (S.grains) { const [n, lo, hi, tau, spread, g] = S.grains; k.scatter(out, Math.round(n * (gait === 'sprint' ? 1.3 : 1)), 0, gap + spread, () => L(k, burst(k, 0.02, { f: k.rand(lo, hi), q: 2.5, tau })), g * 0.3, g, 1.2); }
  if (S.pings) { const [n, lo, hi, spread, g] = S.pings; k.scatter(out, n, 0, gap + spread, () => L(k, k.modal(0.07, [[k.rand(lo, hi), k.rand(0.008, 0.03), 1]])), g * 0.3, g); k.add(out, L(k, burst(k, 0.1, { type: 'hp', f: 3500, tau: 0.03 })), gap * 0.5, 0.25); }
  if (S.rattle) k.add(out, L(k, crackle(k, 0.14, { rate: 700, rateEnd: 60, f: 3800, q: 2, tau: 0.05 })), 0.005, S.rattle);
  if (S.creak && k.R() < 0.5) k.add(out, L(k, k.bp(tone(k, k.rand(320, 520), 0.11, { type: 'saw', f1: k.rand(380, 640), atk: 0.03, rel: 0.05 }), 900, 2)), gap, S.creak);
  if (S.wet) k.add(out, L(k, burst(k, 0.07, { f: 4200, q: 1, atk: 0.004, tau: 0.02 })), gap * 0.6, S.wet * M.scuff);   // rain-wet street
  if (S.splash) {
    k.add(out, L(k, whoosh(k, 0.2, 700, 1900, { q: 1.1, peakAt: 0.2, color: 'white' })), 0, S.splash * M.heel);
    k.add(out, L(k, burst(k, 0.3, { type: 'lp', f: 520, atk: 0.01, tau: 0.11, color: 'pink' })), 0.02, 0.4);
    k.scatter(out, 4, 0.08, 0.36, () => L(k, tone(k, k.rand(300, 600), 0.04, { f1: k.rand(700, 1100), rel: 0.03 })), 0.1, 0.25);
  }
  k.lp(out, S.bright * M.bright, 0.7);
  return finish(k, out, { peak: M.peak, hp: 35 });
}
export const SURFACES = Object.keys(SURF);
for (const s of SURFACES) {
  def(`step_${s}`, { cat: 'step', vars: 4, gen: (k) => footstep(k, s, 'walk') });
  def(`step_${s}_sprint`, { cat: 'step', vars: 3, gen: (k) => footstep(k, s, 'sprint') });
  def(`step_${s}_crouch`, { cat: 'step', vars: 3, gen: (k) => footstep(k, s, 'crouch') });
}

// --- movement foley -------------------------------------------------------------------------------------
def('plr_jump', { cat: 'foley', vars: 3, gen: (k) => {
  const out = k.zeros(0.22);
  k.add(out, L(k, whoosh(k, 0.16, 800, 1900, { peakAt: 0.35 })), 0, 0.6);
  k.add(out, L(k, burst(k, 0.06, { f: k.vary(1500, 0.1), q: 0.9, tau: 0.018 })), 0, 0.6);
  k.add(out, L(k, thump(k, 100, 60, 0.07, 0.02, 1)), 0, 0.5);
  return finish(k, out, { peak: 0.4 });
} });
function land(k, hard) {
  const out = k.zeros(hard ? 0.5 : 0.34);
  k.add(out, L(k, thump(k, hard ? 95 : 85, 42, hard ? 0.22 : 0.14, hard ? 0.07 : 0.045, hard ? 2.5 : 1.5)), 0, 1);
  k.add(out, L(k, burst(k, 0.14, { type: 'lp', f: 230, tau: 0.035, color: 'pink' })), 0, 0.9);
  k.add(out, L(k, burst(k, 0.14, { f: 2300, q: 0.8, atk: 0.004, tau: 0.04 })), 0.004, hard ? 0.4 : 0.25);              // cloth and kit
  const n = hard ? 5 : 2;
  for (let i = 0; i < n; i++) k.add(out, L(k, clank(k, k.rand(2200, 4200), 0.012, { dur: 0.05, partials: [1, 1.5], noise: 0.3 })), k.rand(0.01, 0.12), 0.1);
  if (hard) k.add(out, L(k, burst(k, 0.2, { f: 700, q: 1, tau: 0.06 })), 0, 0.4);
  return finish(k, out, { peak: hard ? 0.7 : 0.55 });
}
def('plr_land', { cat: 'foley', vars: 3, gen: (k) => land(k, false) });
def('plr_land_hard', { cat: 'foley', vars: 2, gen: (k) => land(k, true) });
def('plr_slide', { cat: 'foley', vars: 3, gen: (k) => {
  const out = k.zeros(0.75);
  k.add(out, L(k, k.gain(k.bp(k.noise(0.7, 'pink'), k.sweep(0.7, 2600, 900, 'exp'), 0.9), k.env(0.7, [[0, 0], [0.04, 1], [0.3, 0.55], [0.7, 0, 'exp']]))), 0, 0.7);   // cloth and grit along the ground
  k.add(out, L(k, crackle(k, 0.5, { rate: 110, rateEnd: 30, f: 3800, q: 2, tau: 0.3 })), 0.03, 0.25);
  k.add(out, L(k, thump(k, 120, 60, 0.09, 0.03, 1)), 0, 0.5);                                                       // the drop onto the hip
  return finish(k, out, { peak: 0.42, hp: 90 });
} });
def('plr_ladder', { cat: 'foley', vars: 4, gen: (k) => {
  const out = k.zeros(0.3), f = k.rand(520, 640);
  k.add(out, L(k, k.modal(0.28, [[f, 0.05, 1], [f * 2.31, 0.035, 0.6], [f * 3.9, 0.02, 0.35], [f * 5.4, 0.012, 0.2]])), 0, 0.6);   // a hollow steel rung
  k.add(out, L(k, burst(k, 0.05, { f: 1700, q: 1, tau: 0.012 })), 0, 0.5);
  k.add(out, L(k, thump(k, 110, 70, 0.05, 0.016, 1)), 0.004, 0.35);
  return finish(k, out, { peak: 0.5 });
} });
def('plr_mantle', { cat: 'foley', vars: 3, gen: (k) => {
  const out = k.zeros(0.55);
  k.add(out, L(k, click(k, { hp: 1500, lp: 5000 })), 0, 0.5);
  k.add(out, L(k, burst(k, 0.07, { f: 1200, q: 1, tau: 0.015 })), 0, 0.7);                                             // hands on the ledge
  k.add(out, L(k, whoosh(k, 0.36, 600, 1500, { q: 1, peakAt: 0.5 })), 0.05, 0.6);                                      // the pull
  k.add(out, L(k, burst(k, 0.12, { f: 2500, q: 0.9, atk: 0.01, tau: 0.045 })), 0.27, 0.45);                            // boot scrape
  k.add(out, L(k, thump(k, 90, 55, 0.08, 0.025, 1)), 0.4, 0.5);
  return finish(k, out, { peak: 0.45 });
} });

// --- damage and shield ----------------------------------------------------------------------------------
def('plr_hit_shield', { cat: 'player', vars: 3, gen: (k) => {
  const out = k.zeros(0.34);
  k.add(out, L(k, zap(k, k.vary(2600, 0.08), 900, 0.035, { tau: 0.012 })), 0, 0.7);
  k.add(out, L(k, crackle(k, 0.16, { rate: 900, rateEnd: 60, f: 5200, tau: 0.045 })), 0, 0.5);
  k.add(out, L(k, thump(k, 300, 180, 0.09, 0.03, 1)), 0, 0.6);
  k.add(out, L(k, k.modal(0.3, [[k.vary(2100, 0.05), 0.07, 1], [k.vary(3170, 0.05), 0.05, 0.6]])), 0, 0.3);
  return finish(k, out, { peak: 0.6 });
} });
def('plr_hit', { cat: 'player', vars: 3, gen: (k) => {
  const out = k.zeros(0.55);
  k.add(out, L(k, thump(k, 125, 50, 0.2, 0.07, 3)), 0, 1);
  k.add(out, L(k, burst(k, 0.14, { f: 700, q: 1, tau: 0.04 })), 0, 0.7);
  k.add(out, L(k, k.gain(k.lp(k.osc(0.2, 'square', 90), 600), k.perc(0.2, 0.002, 0.06))), 0, 0.5);
  k.add(out, L(k, tone(k, k.vary(3400, 0.04), 0.5, { atk: 0.01, rel: 0.45 })), 0.01, 0.06);                            // a thin ring in the ears
  return finish(k, out, { peak: 0.75, drive: 1.4 });
} });
def('plr_shield_break', { cat: 'player', vars: 2, gen: (k) => {
  const out = k.zeros(1.0);
  k.add(out, L(k, burst(k, 0.3, { type: 'hp', f: 3000, tau: 0.08 })), 0, 0.8);
  k.add(out, L(k, k.modal(0.7, Array.from({ length: 9 }, () => [k.rand(1500, 7000), k.rand(0.08, 0.3), k.rand(0.4, 1)]))), 0, 0.6);
  k.add(out, L(k, k.lp(zap(k, 1800, 120, 0.4, { tau: 0.16, shape: 0.8 }), 3000)), 0, 0.6);
  k.add(out, L(k, thump(k, 160, 40, 0.4, 0.14, 2)), 0, 0.8);
  k.add(out, L(k, crackle(k, 0.7, { rate: 700, rateEnd: 15, f: 4800, tau: 0.22 })), 0.02, 0.4);
  k.reverb(out, { decay: 0.6, wet: 0.15 });
  return finish(k, out, { peak: 0.85, drive: 1.3 });
} });
def('plr_shield_recharge', { cat: 'player', vars: 1, gen: (k) => {
  const d = 1.3, f = k.sweep(d, 110, 330, 'exp', 1.3);
  const x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'sine', f.map((v) => v * 2)), 0.5], [k.osc(d, 'sine', f.map((v) => v * 3.01)), 0.25]);
  k.lp(x, k.sweep(d, 400, 2600), 1.5); k.trem(x, 13, 0.35);
  k.gain(x, k.env(d, [[0, 0], [0.25, 0.5], [d * 0.85, 1], [d, 0]]));
  return finish(k, x, { peak: 0.3 });
} });
def('plr_shield_full', { cat: 'player', vars: 1, gen: (k) => finish(k, k.mix([bell(k, 1320, 0.5, { ratio: 2, index: 1.2, tau: 0.12 }), 0.7], [bell(k, 1980, 0.5, { ratio: 2, index: 1, tau: 0.14 }), 0.6, 0.07]), { peak: 0.3 }) });
def('plr_heal', { cat: 'player', vars: 1, gen: (k) => {
  const out = k.zeros(0.9);
  [440, 554.4, 659.3].forEach((f, i) => k.add(out, tone(k, f, 0.6, { atk: 0.06, rel: 0.45, vib: 0.003 }), i * 0.09, 0.5));
  k.add(out, L(k, whoosh(k, 0.7, 1200, 4200, { peakAt: 0.6 })), 0, 0.1);
  k.reverb(out, { decay: 0.7, wet: 0.2 });
  return finish(k, out, { peak: 0.4 });
} });
// Low-health pulse: a slow lub-dub, felt more than heard. Loops.
def('plr_lowhealth', { cat: 'player', vars: 1, loop: true, vol: 0.5, gen: (k) => {
  const out = k.zeros(1.1);
  k.add(out, L(k, thump(k, 70, 42, 0.16, 0.05, 1.5)), 0.0, 1);
  k.add(out, L(k, thump(k, 62, 38, 0.16, 0.045, 1.5)), 0.24, 0.7);
  k.lp(out, 220);
  return k.norm(out, 0.6);
} });
def('plr_down', { cat: 'player', vars: 1, gen: (k) => {
  const d = 1.6, out = k.zeros(d);
  k.add(out, L(k, k.lp(zap(k, 220, 30, 1.2, { tau: 0.5, shape: 1.5 }), k.sweep(1.2, 1200, 150))), 0, 0.8);
  k.add(out, L(k, thump(k, 90, 28, 0.9, 0.3, 2.5)), 0, 0.9);
  k.add(out, L(k, crackle(k, 1.2, { rate: 300, rateEnd: 5, f: 3000, tau: 0.4 })), 0, 0.3);
  k.add(out, L(k, tone(k, 660, 1.2, { f1: 82, type: 'tri', atk: 0.01, rel: 1 })), 0.02, 0.25);
  k.reverb(out, { decay: 1.2, wet: 0.25, damp: 1800 });
  return finish(k, out, { peak: 0.8, fadeOut: 0.2 });
} });
def('plr_respawn', { cat: 'player', vars: 1, gen: (k) => {
  const out = k.zeros(1.5);
  k.add(out, L(k, whoosh(k, 0.7, 300, 3200, { peakAt: 0.85 })), 0, 0.35);
  [[0.1, 392], [0.24, 587.3], [0.38, 880]].forEach(([t, f]) => k.add(out, bell(k, f, 0.5, { ratio: 2, index: 1.5, tau: 0.12 }), t, 0.55));
  [293.7, 440, 659.3, 739.99].forEach((f) => k.add(out, tone(k, f, 0.9, { atk: 0.2, rel: 0.6 }), 0.5, 0.14));
  k.reverb(out, { decay: 0.9, wet: 0.25 });
  return finish(k, out, { peak: 0.5 });
} });

// --- abilities (section 5.7) ----------------------------------------------------------------------------
def('abl_overcharge', { cat: 'ability', vars: 1, gen: (k) => {
  const out = k.zeros(1.3), r = 0.42;
  const rise = k.gain(k.fm(r, k.sweep(r, 110, 880, 'exp', 1.3), 1.5, k.sweep(r, 1, 5, 'lin')), k.env(r, [[0, 0], [0.03, 0.5], [r * 0.95, 1], [r, 0.2]]));
  k.add(out, L(k, rise), 0, 0.7);
  k.add(out, L(k, crackle(k, 1.2, { rate: 300, rateEnd: 40, f: 5600, tau: 0.5, atk: 0.3 })), 0.05, 0.4);
  k.add(out, L(k, bell(k, 1760, 0.7, { ratio: 1.414, index: 5, tau: 0.16 })), r, 0.5);
  k.add(out, L(k, thump(k, 150, 50, 0.3, 0.09, 2)), r, 0.8);
  k.add(out, L(k, burst(k, 0.5, { type: 'hp', f: 4000, tau: 0.14 })), r, 0.3);
  k.reverb(out, { decay: 0.7, wet: 0.18 });
  return finish(k, out, { peak: 0.75, drive: 1.3 });
} });
def('abl_shield', { cat: 'ability', vars: 1, gen: (k) => {
  const out = k.zeros(1.1);
  k.add(out, L(k, k.gain(k.osc(0.3, 'sine', k.sweep(0.3, 90, 210, 'exp', 0.6), { phase: 0 }), k.env(0.3, [[0, 0], [0.03, 1], [0.3, 0, 1.5]]))), 0, 0.9);
  const sh = k.mix(...[1210, 1815, 2420, 3630].map((f) => [k.trem(tone(k, k.vary(f, 0.004), 0.9, { atk: 0.05, rel: 0.8 }), k.rand(5, 9), 0.5), 0.3]));
  k.add(out, L(k, sh), 0.04, 0.45);
  k.add(out, L(k, whoosh(k, 0.5, 500, 3500, { peakAt: 0.3 })), 0, 0.35);
  k.reverb(out, { decay: 0.8, wet: 0.2 });
  return finish(k, out, { peak: 0.65 });
} });
def('abl_focus_in', { cat: 'ability', vars: 1, gen: (k) => {
  const out = k.zeros(1.3);
  k.add(out, L(k, k.reverse(burst(k, 0.3, { type: 'hp', f: 2500, tau: 0.09 }))), 0, 0.4);                              // air sucked in
  k.add(out, L(k, thump(k, 110, 32, 0.8, 0.28, 2)), 0.3, 0.9);
  k.add(out, L(k, k.lp(zap(k, 660, 110, 0.9, { tau: 0.4, shape: 1.2, atk: 0.01 }), k.sweep(0.9, 3500, 300))), 0.3, 0.5);
  k.add(out, L(k, whoosh(k, 0.9, 4000, 250, { peakAt: 0.1 })), 0.3, 0.4);
  k.reverb(out, { decay: 1.0, wet: 0.25, damp: 2000 });
  return finish(k, out, { peak: 0.7 });
} });
def('abl_focus_out', { cat: 'ability', vars: 1, gen: (k) => {
  const out = k.zeros(0.7);
  k.add(out, L(k, whoosh(k, 0.5, 250, 4500, { peakAt: 0.85 })), 0, 0.6);
  k.add(out, L(k, tone(k, 110, 0.5, { f1: 520, type: 'tri', atk: 0.3, rel: 0.1 })), 0, 0.3);
  k.add(out, L(k, click(k, { hp: 2500 })), 0.46, 0.5);
  return finish(k, out, { peak: 0.5 });
} });
def('abl_nova', { cat: 'ability', vars: 1, gen: (k) => {
  const out = k.zeros(2.2), t0 = 0.2;
  k.add(out, L(k, k.reverse(burst(k, t0, { type: 'bp', f: 1800, q: 0.8, tau: 0.06 }))), 0, 0.5);                         // implosion
  k.add(out, L(k, click(k, { hp: 2200 })), t0, 1);
  k.add(out, L(k, thump(k, 180, 30, 1.0, 0.35, 4)), t0, 1.2);
  k.add(out, L(k, whoosh(k, 0.9, 400, 4200, { q: 0.9, peakAt: 0.12, color: 'white' })), t0, 0.8);                        // the ring going out
  k.add(out, L(k, k.gain(k.fm(1.2, k.sweep(1.2, 700, 380), 1.414, k.env(1.2, [[0, 8], [1.2, 0.5]])), k.perc(1.2, 0.002, 0.3))), t0, 0.35);
  k.add(out, L(k, crackle(k, 1.6, { rate: 900, rateEnd: 10, f: 5000, tau: 0.5 })), t0 + 0.02, 0.35);
  k.shape(out, 2.2);
  k.reverb(out, { decay: 1.6, wet: 0.28, damp: 2600, size: 1.5 });
  return finish(k, out, { peak: 0.95, fadeOut: 0.15 });
} });
