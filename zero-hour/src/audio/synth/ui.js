// Interface and feedback: menu clicks and transitions, the LINK wrist computer, pickups and credits,
// objective / checkpoint / mission stingers, and the radio (squelch, static, and a band-limited murmur
// per speaker that sits under the subtitles so a line feels spoken without any recorded speech).
import { L, click, thump, burst, crackle, whoosh, clank, tone, bell, finish, finishLoop } from './common.js';
import { mtof } from '../dsp.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };
const U = (name, vars, gen, extra = {}) => def(name, { cat: 'ui', vars, gen, ...extra });
const P = (name, vars, gen, extra = {}) => def(name, { cat: 'pickup', vars, gen, ...extra });
const S = (name, gen, extra = {}) => def(name, { cat: 'sting', vars: 1, gen, ...extra });
const W = (name, vars, gen, extra = {}) => def(name, { cat: 'wrist', vars, gen, ...extra });
/** Soft interface note: a sine with a little bell on top. Everything tonal in the UI shares it (and the key of D). */
const note = (k, midi, dur, bright = 1) => k.mix([tone(k, mtof(midi), dur, { atk: 0.004, rel: dur * 0.8 }), 0.7], [bell(k, mtof(midi), dur, { ratio: 2, index: bright, tau: dur * 0.25 }), 0.5]);

// --- menus ----------------------------------------------------------------------------------------------
U('ui_click', 2, (k) => finish(k, k.mix([L(k, click(k, { hp: 1800, lp: 7000 })), 0.6], [tone(k, k.vary(1175, 0.01), 0.05, { rel: 0.04 }), 0.5], [tone(k, 2350, 0.03, { rel: 0.02 }), 0.15]), { peak: 0.35 }));
U('ui_hover', 2, (k) => finish(k, k.mix([tone(k, k.vary(1760, 0.01), 0.03, { rel: 0.025 }), 0.5], [L(k, click(k, { hp: 3000, lp: 8000 })), 0.2]), { peak: 0.12 }));
U('ui_open', 1, (k) => finish(k, k.mix([L(k, whoosh(k, 0.22, 500, 2600, { peakAt: 0.7 })), 0.35], [note(k, 74, 0.16), 0.5, 0.04], [note(k, 81, 0.22), 0.5, 0.1]), { peak: 0.32 }));
U('ui_close', 1, (k) => finish(k, k.mix([L(k, whoosh(k, 0.2, 2400, 500, { peakAt: 0.3 })), 0.35], [note(k, 81, 0.14), 0.45], [note(k, 74, 0.2), 0.5, 0.06]), { peak: 0.3 }));
U('ui_back', 1, (k) => finish(k, k.mix([note(k, 78, 0.1), 0.5], [note(k, 74, 0.16), 0.5, 0.05]), { peak: 0.28 }));
U('ui_denied', 1, (k) => finish(k, k.lp(k.mix([tone(k, 196, 0.07, { type: 'square', rel: 0.02 }), 0.6], [tone(k, 185, 0.11, { type: 'square', rel: 0.03 }), 0.6, 0.1]), 1500), { peak: 0.32 }));
U('ui_toggle', 2, (k) => finish(k, k.mix([L(k, click(k, { hp: 2000, lp: 6000 })), 0.5], [tone(k, 880, 0.04, { f1: 1320, rel: 0.03 }), 0.4]), { peak: 0.3 }));
U('ui_slider', 2, (k) => finish(k, k.mix([L(k, click(k, { hp: 2500, lp: 7000 })), 0.5], [tone(k, k.vary(1480, 0.03), 0.02, { rel: 0.015 }), 0.3]), { peak: 0.16 }));
U('toast_info', 1, (k) => finish(k, note(k, 81, 0.22), { peak: 0.26 }));
U('toast_good', 1, (k) => finish(k, k.mix([note(k, 78, 0.14), 0.6], [note(k, 86, 0.3, 1.5), 0.6, 0.08]), { peak: 0.32 }));
U('toast_warn', 1, (k) => finish(k, k.mix([note(k, 75, 0.14, 2), 0.6], [note(k, 69, 0.28, 2), 0.6, 0.1]), { peak: 0.32 }));
U('pause_in', 1, (k) => finish(k, k.mix([L(k, whoosh(k, 0.3, 3000, 200, { peakAt: 0.15 })), 0.5], [L(k, thump(k, 110, 50, 0.2, 0.07)), 0.6], [note(k, 62, 0.3), 0.3, 0.02]), { peak: 0.38 }));
U('pause_out', 1, (k) => finish(k, k.mix([L(k, whoosh(k, 0.25, 250, 3200, { peakAt: 0.8 })), 0.5], [note(k, 69, 0.2), 0.3, 0.1]), { peak: 0.32 }));
// The logo sting: three seconds of a clock, then the hour lands.
U('boot_ready', 1, (k) => {
  const out = k.zeros(2.4);
  for (let i = 0; i < 3; i++) k.add(out, L(k, k.mix([click(k, { hp: 2200, lp: 7000 }), 1], [k.modal(0.08, [[2100, 0.012, 1], [3300, 0.008, 0.6]]), 0.6])), i * 0.3, 0.3 + i * 0.1);
  k.add(out, L(k, thump(k, 73.4, 36.7, 1.2, 0.4, 2)), 0.9, 0.9);
  [50, 57, 62, 65, 69].forEach((m) => k.add(out, tone(k, mtof(m), 1.4, { atk: 0.05, rel: 1.2, type: 'tri' }), 0.9, 0.16));
  k.add(out, L(k, k.reverse(burst(k, 0.6, { type: 'hp', f: 3000, tau: 0.2 }))), 0.3, 0.2);
  k.reverb(out, { decay: 1.4, wet: 0.3 });
  return finish(k, out, { peak: 0.5, fadeOut: 0.3 });
});
U('interact_use', 2, (k) => finish(k, k.mix([L(k, click(k, { hp: 1500, lp: 5000 })), 0.6], [L(k, thump(k, 200, 120, 0.05, 0.014)), 0.5], [tone(k, 990, 0.04, { rel: 0.03 }), 0.2, 0.01]), { peak: 0.3 }));

// --- LINK wrist computer --------------------------------------------------------------------------------
W('wrist_open', 1, (k) => finish(k, k.mix([L(k, whoosh(k, 0.22, 500, 1600, { peakAt: 0.5 })), 0.4], [note(k, 69, 0.09), 0.5, 0.1], [note(k, 74, 0.09), 0.5, 0.17], [note(k, 81, 0.2, 1.4), 0.55, 0.24]), { peak: 0.36 }));
W('wrist_close', 1, (k) => finish(k, k.mix([note(k, 81, 0.08), 0.5], [note(k, 74, 0.14), 0.5, 0.06], [L(k, whoosh(k, 0.2, 1500, 450, { peakAt: 0.4 })), 0.35, 0.06]), { peak: 0.3 }));
W('wrist_key', 5, (k, v) => finish(k, k.mix([L(k, click(k, { hp: 2200, lp: 8000 })), 0.6], [tone(k, mtof([86, 88, 90, 93, 81][v]), 0.035, { rel: 0.03 }), 0.45], [L(k, thump(k, 320, 200, 0.03, 0.008, 1)), 0.25]), { peak: 0.26 }));
W('wrist_ok', 1, (k) => {
  const out = k.zeros(1.0);
  [74, 78, 81, 86].forEach((m, i) => k.add(out, note(k, m, 0.5, 1.6), i * 0.06, 0.5));
  k.add(out, L(k, whoosh(k, 0.5, 1500, 7000, { peakAt: 0.3 })), 0.18, 0.1);
  k.reverb(out, { decay: 0.6, wet: 0.2 });
  return finish(k, out, { peak: 0.45 });
});
W('wrist_miss', 1, (k) => finish(k, k.mix([note(k, 65, 0.16, 0.6), 0.6], [note(k, 62, 0.3, 0.6), 0.6, 0.11], [k.lp(tone(k, 98, 0.25, { type: 'tri', rel: 0.2 }), 500), 0.3, 0.1]), { peak: 0.34 }));
W('wrist_hint', 1, (k) => finish(k, k.mix([note(k, 81, 0.1), 0.5], [note(k, 81, 0.2), 0.5, 0.13]), { peak: 0.26 }));
// A charge core fills: a ping that swells into a held hum of stored energy.
W('charge_gain', 1, (k) => {
  const out = k.zeros(0.9);
  k.add(out, L(k, bell(k, 1174.7, 0.6, { ratio: 1.414, index: 4, tau: 0.14 })), 0, 0.6);
  k.add(out, L(k, k.gain(k.fm(0.5, k.sweep(0.5, 147, 294, 'exp', 0.7), 2, 1.5), k.env(0.5, [[0, 0], [0.12, 1], [0.5, 0]]))), 0.02, 0.5);
  k.add(out, L(k, crackle(k, 0.4, { rate: 500, rateEnd: 40, f: 6000, tau: 0.12 })), 0, 0.2);
  k.reverb(out, { decay: 0.5, wet: 0.15 });
  return finish(k, out, { peak: 0.45 });
});

// --- pickups and economy --------------------------------------------------------------------------------
P('pickup_ammo', 2, (k) => finish(k, k.mix([L(k, clank(k, 1500, 0.02, { dur: 0.1, noise: 0.6 })), 0.7], [L(k, thump(k, 180, 100, 0.06, 0.016)), 0.5], [tone(k, 520, 0.12, { f1: 1560, type: 'tri', rel: 0.04 }), 0.35, 0.04]), { peak: 0.42 }));
P('pickup_health', 1, (k) => { const out = k.zeros(0.6); [69, 73, 76].forEach((m, i) => k.add(out, note(k, m, 0.35, 0.8), i * 0.07, 0.5)); return finish(k, out, { peak: 0.4 }); });
P('pickup_shield', 1, (k) => { const out = k.zeros(0.6); [62, 69, 74].forEach((m, i) => k.add(out, k.trem(note(k, m + 12, 0.4, 2), 11, 0.4), i * 0.06, 0.5)); k.add(out, L(k, whoosh(k, 0.3, 800, 3600, { peakAt: 0.6 })), 0, 0.12); return finish(k, out, { peak: 0.4 }); });
P('pickup_credits', 3, (k) => { const out = k.zeros(0.4), b = k.pick([86, 88, 90]); [0, 4, 7].forEach((iv, i) => k.add(out, bell(k, mtof(b + iv), 0.25, { ratio: 3.01, index: 2, tau: 0.05 }), i * 0.045, 0.5)); return finish(k, out, { peak: 0.34 }); });
P('pickup_core', 1, (k) => finish(k, k.mix([L(k, bell(k, 880, 0.6, { ratio: 1.414, index: 4, tau: 0.15 })), 0.6], [L(k, k.gain(k.fm(0.4, k.sweep(0.4, 110, 330), 2, 2), k.env(0.4, [[0, 0], [0.1, 1], [0.4, 0]]))), 0.5]), { peak: 0.45 }));
P('pickup_item', 2, (k) => finish(k, k.mix([L(k, click(k, { hp: 1500, lp: 6000 })), 0.4], [note(k, 74, 0.1), 0.5, 0.01], [note(k, 81, 0.22, 1.3), 0.55, 0.08]), { peak: 0.36 }));
P('pickup_key', 1, (k) => finish(k, k.mix([L(k, clank(k, 2600, 0.05, { dur: 0.25, partials: [1, 1.5, 2.4], noise: 0.2 })), 0.5], [L(k, clank(k, 3400, 0.05, { dur: 0.25, partials: [1, 1.5, 2.4], noise: 0.2 })), 0.4, 0.06], [note(k, 86, 0.25, 1.4), 0.5, 0.1]), { peak: 0.38 }));
P('pickup_weapon', 1, (k) => finish(k, k.mix([L(k, clank(k, 900, 0.04, { dur: 0.2, noise: 0.7 })), 0.8], [L(k, thump(k, 160, 70, 0.1, 0.03, 2)), 0.7], [tone(k, 330, 0.3, { f1: 1320, type: 'saw', atk: 0.02, rel: 0.05 }), 0.2, 0.06], [note(k, 86, 0.3, 2), 0.5, 0.34]), { peak: 0.5 }));
P('credits_spend', 1, (k) => { const out = k.zeros(0.5); k.add(out, L(k, clank(k, 2100, 0.02, { dur: 0.08, noise: 0.4 })), 0, 0.5); [93, 90, 86].forEach((m, i) => k.add(out, bell(k, mtof(m), 0.2, { ratio: 3.01, index: 2, tau: 0.045 }), 0.03 + i * 0.05, 0.45)); k.add(out, note(k, 74, 0.25), 0.2, 0.4); return finish(k, out, { peak: 0.36 }); });
P('cache_open', 2, (k) => finish(k, k.mix([L(k, clank(k, 700, 0.05, { dur: 0.25, noise: 0.7 })), 0.8], [L(k, thump(k, 140, 70, 0.1, 0.03, 2)), 0.6], [L(k, burst(k, 0.3, { type: 'hp', f: 3500, atk: 0.02, tau: 0.09 })), 0.25, 0.05], [note(k, 81, 0.25), 0.3, 0.2]), { peak: 0.5 }), { bus: 'sfx' });
P('log_found', 1, (k) => { const out = k.zeros(0.6); for (let i = 0; i < 6; i++) k.add(out, tone(k, k.pick([1175, 1397, 1568, 1760, 2093]), 0.03, { type: 'square', rel: 0.01 }), i * 0.04, 0.2); k.add(out, note(k, 74, 0.3), 0.26, 0.5); k.lp(out, 5000); return finish(k, out, { peak: 0.36 }); });

// --- stingers -------------------------------------------------------------------------------------------
S('objective_new', (k) => { const out = k.zeros(0.9); k.add(out, note(k, 81, 0.2, 1.3), 0, 0.55); k.add(out, note(k, 86, 0.5, 1.3), 0.13, 0.6); k.add(out, L(k, burst(k, 0.05, { f: 3000, q: 2, tau: 0.01 })), 0, 0.12); k.reverb(out, { decay: 0.6, wet: 0.2 }); return finish(k, out, { peak: 0.4 }); });
S('objective_done', (k) => { const out = k.zeros(1.2); [78, 81, 86].forEach((m, i) => k.add(out, note(k, m, 0.6, 1.6), i * 0.1, 0.55)); k.add(out, note(k, 62, 0.8, 0.5), 0.2, 0.35); k.reverb(out, { decay: 0.8, wet: 0.22 }); return finish(k, out, { peak: 0.45 }); });
S('checkpoint', (k) => {
  const out = k.zeros(1.4);
  k.add(out, L(k, thump(k, 110, 73, 0.4, 0.14, 1)), 0, 0.5);
  [[62, 0], [69, 0.12], [74, 0.24]].forEach(([m, t]) => k.add(out, tone(k, mtof(m), 0.8, { atk: 0.08, rel: 0.6, type: 'tri' }), t, 0.3));
  k.add(out, note(k, 86, 0.4, 1), 0.36, 0.3);
  k.reverb(out, { decay: 0.9, wet: 0.25 });
  return finish(k, out, { peak: 0.4 });
});
S('mission_start', (k) => {
  const out = k.zeros(3.0);
  k.add(out, L(k, k.reverse(burst(k, 1.1, { type: 'hp', f: 2000, tau: 0.35 }))), 0, 0.3);
  for (let i = 0; i < 3; i++) k.add(out, L(k, k.modal(0.08, [[2100, 0.012, 1], [3300, 0.008, 0.6]])), 0.2 + i * 0.3, 0.2);   // the clock
  k.add(out, L(k, thump(k, 73.4, 30, 1.6, 0.5, 3)), 1.1, 1);
  k.add(out, L(k, burst(k, 1.0, { type: 'lp', f: 2500, f1: 300, tau: 0.3, color: 'pink' })), 1.1, 0.4);
  [38, 50, 57, 62, 65].forEach((m) => k.add(out, k.lp(tone(k, mtof(m), 1.7, { type: 'saw', atk: 0.02, rel: 1.5 }), 1400), 1.1, 0.14));
  k.reverb(out, { decay: 1.6, wet: 0.3, damp: 2400 });
  return finish(k, out, { peak: 0.7, fadeOut: 0.3 });
});
S('mission_complete', (k) => {
  const out = k.zeros(2.2);
  [62, 66, 69, 74, 78, 81].forEach((m, i) => k.add(out, note(k, m + 12, 0.9, 1.8), i * 0.07, 0.4));
  [50, 57, 62, 66].forEach((m) => k.add(out, tone(k, mtof(m), 1.6, { type: 'tri', atk: 0.05, rel: 1.3 }), 0.4, 0.2));
  k.add(out, L(k, thump(k, 73.4, 36.7, 0.8, 0.25, 2)), 0.4, 0.6);
  k.reverb(out, { decay: 1.4, wet: 0.3 });
  return finish(k, out, { peak: 0.55, fadeOut: 0.3 });
});
S('achievement', (k) => { const out = k.zeros(1.3); [86, 90, 93, 98, 93, 98].forEach((m, i) => k.add(out, bell(k, mtof(m), 0.5, { ratio: 2, index: 2, tau: 0.1 }), i * 0.055, 0.4)); k.add(out, L(k, whoosh(k, 0.6, 2500, 9000, { peakAt: 0.4 })), 0.1, 0.1); k.reverb(out, { decay: 0.9, wet: 0.28 }); return finish(k, out, { peak: 0.42 }); });

// --- radio ----------------------------------------------------------------------------------------------
const Rd = (name, vars, gen, extra = {}) => def(name, { cat: 'radio', vars, gen, ...extra });
Rd('radio_in', 2, (k) => {
  const out = k.zeros(0.3);
  k.add(out, L(k, click(k, { hp: 1200, lp: 5000 })), 0, 0.7);
  k.add(out, L(k, k.gain(k.bp(k.noise(0.13), 2000, 0.7), k.env(0.13, [[0, 1], [0.1, 0.8], [0.13, 0]]))), 0.005, 0.6);
  k.add(out, tone(k, 1245, 0.07, { type: 'square', rel: 0.01 }), 0.15, 0.25);
  k.bp(out, 1700, 0.5); k.crush(out, 7, 2);
  return finish(k, out, { peak: 0.45 });
});
Rd('radio_out', 2, (k) => {
  const out = k.zeros(0.24);
  k.add(out, tone(k, 932, 0.05, { type: 'square', rel: 0.01 }), 0, 0.22);
  k.add(out, L(k, k.gain(k.bp(k.noise(0.1), 2200, 0.7), k.env(0.1, [[0, 1], [0.07, 0.7], [0.1, 0]]))), 0.06, 0.6);
  k.add(out, L(k, click(k, { hp: 1200, lp: 5000 })), 0.165, 0.8);
  k.bp(out, 1700, 0.5); k.crush(out, 7, 2);
  return finish(k, out, { peak: 0.42 });
});
// WARDEN speaks over the district PA instead: a three-note chime, calm and slightly wrong.
Rd('pa_chime', 1, (k) => {
  const out = k.zeros(1.8);
  [[74, 0], [70, 0.32], [67, 0.64]].forEach(([m, t]) => k.add(out, bell(k, mtof(m), 1.0, { ratio: 2, index: 1.4, tau: 0.3 }), t, 0.5));
  k.peak(out, 1200, 1.5, 6); k.delay(out, 0.17, 0.35, 0.4, 2500);
  return finish(k, out, { peak: 0.4, fadeOut: 0.2 });
});
Rd('radio_static', 1, (k) => {
  const d = 3.5, x = k.bp(k.noise(d), 1900, 0.5);
  k.gain(x, k.wander(d, 0.8, 0.2, 5));
  k.add(x, L(k, crackle(k, d, { rate: 12, rateEnd: 12, f: 2400, q: 2, tau: 100 })), 0, 0.5);
  return finishLoop(k, x, { peak: 0.35, xf: 0.4 });
}, { loop: true, sr: 22050, vol: 0.22 });
const VOWELS = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410], [440, 1020, 2240], [390, 1990, 2550]];
/**
 * Speech-shaped murmur: syllables with moving formants and a falling pitch line per phrase. Not words.
 * pitch Hz, rate syllables per second, lilt = how much the pitch moves, pa = WARDEN's public-address colour.
 */
function murmur(k, { pitch, rate, lilt, pa = false }) {
  const d = 6.5, n = k.n(d), f0 = new Float32Array(n), amp = new Float32Array(n), F = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  let t = 0.05, cur = k.pick(VOWELS), phrasePos = 0, phraseLen = k.rint(4, 9), base = pitch * k.rand(1.05, 1.2);
  F.forEach((a, j) => a.fill(cur[j]));
  f0.fill(pitch);
  const cons = k.zeros(d);
  while (t < d - 0.4) {
    const len = k.rand(0.75, 1.3) / rate, a = Math.floor(t * k.sr), b = Math.min(n, Math.floor((t + len) * k.sr)), next = k.pick(VOWELS);
    const accent = k.R() < 0.3 ? 1 + 0.12 * lilt : 1, p0 = base * accent * (1 - 0.18 * lilt * phrasePos / phraseLen);
    for (let i = a; i < b; i++) {
      const u = (i - a) / (b - a);
      f0[i] = p0 * (1 + 0.04 * lilt * Math.sin(u * Math.PI));
      amp[i] = Math.pow(Math.sin(u * Math.PI), 0.6) * (0.7 + 0.3 * accent);
      for (let j = 0; j < 3; j++) F[j][i] = cur[j] + (next[j] - cur[j]) * u * u;
    }
    if (k.R() < 0.45) k.add(cons, burst(k, 0.03, { type: 'hp', f: k.rand(2500, 4500), tau: 0.008 }), t - 0.01, 0.35);   // consonants
    cur = next; t += len * k.rand(0.92, 1.05);
    if (++phrasePos >= phraseLen) { phrasePos = 0; phraseLen = k.rint(4, 9); t += k.rand(0.18, 0.4) / (pa ? 0.7 : 1); base = pitch * k.rand(1.03, 1.2); }
    for (let i = b; i < Math.min(n, Math.floor(t * k.sr)); i++) { f0[i] = p0; for (let j = 0; j < 3; j++) F[j][i] = next[j]; }
  }
  const src = k.mix([k.osc(d, 'saw', f0), 1], [k.noise(d), 0.04]), out = k.zeros(d);
  [[F[0], 6, 1], [F[1], 8, 0.6], [F[2], 9, 0.25]].forEach(([fr, q, g]) => k.add(out, k.bp(new Float32Array(src), fr, q), 0, g));
  k.lp1(amp, 40); k.gain(out, amp); k.norm(out, 1); k.add(out, cons, 0, 1);
  if (pa) { k.ring(out, 31, 0.12); k.hp(out, 380); k.lp(out, 2900); k.peak(out, 1250, 1.4, 7); k.shape(out, 2.2); k.delay(out, 0.19, 0.3, 0.45, 2200); }
  else { k.hp(out, 320, 0.9); k.lp(out, 3300, 0.9); k.shape(out, 2.5, 'asym'); k.crush(out, 8, 2); k.add(out, k.bp(k.noise(d), 2000, 0.6), 0, 0.03); }
  return finishLoop(k, out, { peak: 0.5, xf: 0.3, hp: 200 });
}
const VOICES = { juno: { pitch: 205, rate: 5.4, lilt: 1.1 }, venn: { pitch: 172, rate: 4.2, lilt: 0.8 }, tess: { pitch: 188, rate: 4.6, lilt: 1.3 }, warden: { pitch: 104, rate: 3.3, lilt: 0.12, pa: true }, other: { pitch: 128, rate: 4.8, lilt: 0.9 } };
for (const [who, v] of Object.entries(VOICES)) Rd(`radio_voice_${who}`, 1, (k) => murmur(k, v), { loop: true, sr: 16000, vol: 0.3 });
