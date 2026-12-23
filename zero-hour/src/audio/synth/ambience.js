// Ambience: looping stereo beds (wind, distant city, rain, water on the quay, room tone, tunnel air,
// far machinery), positioned emitter loops (transformers, machinery, fire, steam, alarms, a radio left on,
// buzzing signs...) and one-shot "spots" that the ambience system scatters around the listener
// (a far siren, thunder, a creak, a ship's horn). Beds are rendered once per channel with different seeds,
// which is what makes them wide. Everything loops seamlessly (cross-faded tails).
import { L, click, thump, burst, crackle, whoosh, clank, servo, tone, bell, finish, finishLoop } from './common.js';
import { mtof } from '../dsp.js';

export const defs = {};
const def = (name, o) => { defs[name] = o; };
const bed = (name, sr, gen, extra = {}) => def(name, { cat: 'bed', vars: 1, ch: 2, sr, loop: true, gen, ...extra });
const em = (name, sr, gen, extra = {}) => def(name, { cat: 'emitter', vars: 1, sr, loop: true, gen, ...extra });
const spot = (name, vars, gen, extra = {}) => def(name, { cat: 'spot', vars, sr: 22050, gen, ...extra });

// --- beds -----------------------------------------------------------------------------------------------
function wind(k, d, { lo, hi, gust, whistle, buffet }) {
  const body = k.bp(k.noise(d, 'pink'), k.wander(d, (lo + hi) / 2, (hi - lo) / 2, 0.35), 0.8);
  k.gain(body, k.wander(d, 1 - gust * 0.5, gust * 0.5, 0.3));
  const out = k.mix([L(k, body), 1]);
  if (whistle) { const w = k.bp(k.noise(d), k.wander(d, 1700, 500, 0.5), 9); const g = k.wander(d, 0.2, 0.8, 0.22); for (let i = 0; i < g.length; i++) g[i] = Math.max(0, g[i]) ** 2; k.add(out, L(k, k.gain(w, g)), 0, whistle); }
  if (buffet) { const b = k.lp(k.noise(d, 'brown'), 110); k.gain(b, k.wander(d, 0.5, 0.5, 2.5)); k.add(out, L(k, b), 0, buffet); }
  return out;
}
bed('bed_wind', 22050, (k) => finishLoop(k, wind(k, 14, { lo: 260, hi: 720, gust: 0.7, whistle: 0.06, buffet: 0 }), { peak: 0.5, xf: 2 }));
bed('bed_wind_high', 22050, (k) => finishLoop(k, wind(k, 14, { lo: 300, hi: 1100, gust: 0.9, whistle: 0.14, buffet: 0.5 }), { peak: 0.6, xf: 2 }));
// The city beyond the cordon: a low rumble, a wash of far traffic, now and then something passing.
bed('bed_city', 16000, (k) => {
  const d = 16, out = k.zeros(d);
  k.add(out, L(k, k.gain(k.lp(k.noise(d, 'brown'), 150), k.wander(d, 0.8, 0.2, 0.4))), 0, 1);
  k.add(out, L(k, k.gain(k.bp(k.noise(d, 'pink'), k.wander(d, 430, 110, 0.2), 0.6), k.wander(d, 0.7, 0.3, 0.15))), 0, 0.5);
  for (let i = 0; i < 3; i++) { const t = k.rand(0.5, d - 6.5), len = k.rand(4, 6); k.add(out, L(k, k.lp(whoosh(k, len, k.rand(260, 340), k.rand(180, 240), { q: 1.1, peakAt: k.rand(0.4, 0.6), curve: 2.2 }), 700)), t, k.rand(0.2, 0.4)); }
  return finishLoop(k, out, { peak: 0.5, xf: 2 });
});
// After the rain: a thin hiss still coming down, drips off gutters and awnings, patter on sheet metal.
bed('bed_rain', 32000, (k) => {
  const d = 10, out = k.zeros(d);
  const hiss = k.hp(k.noise(d), 3800); k.bp(hiss, 7000, 0.5); k.gain(hiss, k.wander(d, 0.8, 0.2, 0.6));
  k.add(out, L(k, hiss), 0, 0.5);
  k.scatter(out, 110, 0, d - 0.2, () => { const f = k.rand(1400, 4200); return L(k, tone(k, f, k.rand(0.008, 0.022), { f1: f * k.rand(1.3, 1.9), atk: 0.001, rel: 0.012 })); }, 0.04, 0.4, 1);
  k.scatter(out, 22, 0, d - 0.3, () => L(k, clank(k, k.rand(1500, 3800), 0.02, { dur: 0.08, partials: [1, 1.7], noise: 0.5 })), 0.03, 0.14);
  return finishLoop(k, out, { peak: 0.45, xf: 1.2 });
});
// Water against the quay: slow swells that slap the wall and drain away with a gurgle.
bed('bed_water', 22050, (k) => {
  const d = 14, out = k.zeros(d);
  let t = k.rand(0, 0.8);
  while (t < d - 3.2) {
    const len = k.rand(1.8, 3.1), g = k.rand(0.5, 1);
    k.add(out, L(k, whoosh(k, len, k.rand(350, 500), k.rand(700, 1000), { q: 0.8, peakAt: 0.55, curve: 1.8 })), t, g);
    k.add(out, L(k, burst(k, 0.5, { type: 'hp', f: 2400, atk: 0.06, tau: 0.16 })), t + len * 0.5, g * 0.3);                       // the slap
    k.add(out, L(k, burst(k, 0.2, { type: 'lp', f: 300, tau: 0.06, color: 'pink' })), t + len * 0.52, g * 0.5);
    k.scatter(out, k.rint(2, 5), t + len * 0.6, t + len, () => L(k, tone(k, k.rand(220, 480), 0.05, { f1: k.rand(500, 800), rel: 0.03 })), 0.04, 0.16);
    t += len * k.rand(0.7, 0.95);
  }
  k.add(out, L(k, k.lp(k.noise(d, 'brown'), 200)), 0, 0.3);
  return finishLoop(k, out, { peak: 0.5, xf: 1.5 });
});
bed('bed_room', 16000, (k) => {
  const d = 9, out = k.zeros(d);
  k.add(out, L(k, k.lp(k.noise(d, 'pink'), 380)), 0, 0.8);
  k.add(out, L(k, k.hp(k.noise(d), 2500)), 0, 0.05);
  k.add(out, k.osc(d, 'sine', 60), 0, 0.07); k.add(out, k.osc(d, 'sine', 120.3), 0, 0.05);
  return finishLoop(k, k.gain(out, k.wander(d, 0.92, 0.08, 0.3)), { peak: 0.35, xf: 1.5 });
});
// Conduit 7: the air column of a long tunnel, humming with whatever is still switched on down here.
bed('bed_tunnel', 16000, (k) => {
  const d = 14, out = k.zeros(d);
  for (const f of [41.2, 55.4, 82.6]) k.add(out, k.gain(k.osc(d, 'sine', k.wander(d, f, f * 0.006, 0.3)), k.wander(d, 0.6, 0.4, 0.2)), 0, 0.3);
  const air = k.noise(d, 'brown');
  k.add(out, L(k, k.bp(new Float32Array(air), k.wander(d, 112, 10, 0.2), 9)), 0, 0.5);
  k.add(out, L(k, k.bp(new Float32Array(air), k.wander(d, 187, 18, 0.25), 8)), 0, 0.35);
  k.add(out, L(k, k.gain(k.lp(air, 90), k.wander(d, 0.5, 0.5, 0.18))), 0, 0.6);
  k.add(out, L(k, k.bp(k.noise(d, 'pink'), 900, 0.5)), 0, 0.05);
  return finishLoop(k, out, { peak: 0.5, xf: 2 });
});
bed('bed_industrial', 22050, (k) => {
  const d = 14, out = k.zeros(d);
  const thr = k.mix([k.osc(d, 'sine', 50), 0.6], [k.osc(d, 'sine', 100.4), 0.4], [k.osc(d, 'saw', 150.3), 0.12]);
  k.lp(thr, 420); k.trem(thr, 2.3, 0.5);
  k.add(out, L(k, thr), 0, 0.7);
  k.add(out, L(k, k.gain(k.bp(k.noise(d, 'pink'), 820, 1), k.wander(d, 0.7, 0.3, 0.4))), 0, 0.22);
  k.add(out, L(k, k.hp(k.noise(d), 3000)), 0, 0.03);
  for (let t = k.rand(0.5, 2); t < d - 1.2; t += k.rand(2.8, 4.2)) k.add(out, L(k, k.lp(clank(k, k.rand(240, 330), 0.25, { dur: 1, noise: 0.5, noiseF: 900 }), 1200)), t, k.rand(0.08, 0.2));
  return finishLoop(k, out, { peak: 0.5, xf: 2 });
});

// --- positioned emitter loops -----------------------------------------------------------------------------
em('em_transformer', 22050, (k) => {
  const d = 4, out = k.zeros(d);
  [[60, 0.35], [120, 0.6], [180, 0.22], [240, 0.3], [360, 0.14], [480, 0.07]].forEach(([f, g]) => k.add(out, k.gain(k.osc(d, 'sine', f), k.wander(d, 0.9, 0.1, 1.5)), 0, g));
  k.add(out, L(k, k.bp(k.osc(d, 'saw', 120), 2600, 1.2)), 0, 0.07);                                // lamination buzz
  k.add(out, L(k, crackle(k, d, { rate: 5, rateEnd: 5, f: 4200, tau: 100 })), 0, 0.03);
  return finishLoop(k, out, { peak: 0.6, xf: 0.5 });
}, { ref: 3.5, max: 45 });
em('em_machinery', 22050, (k) => {
  const d = 4.5, out = k.zeros(d);                                                               // 4 s of pattern plus half a second of the next bar to cross-fade
  for (let t = 0; t < d - 0.01; t += 0.5) {
    k.add(out, L(k, thump(k, 78, 44, 0.2, 0.06, 2)), t, 0.9);
    k.add(out, L(k, clank(k, k.vary(430, 0.02), 0.05, { dur: 0.2, noise: 0.6, noiseF: 1400 })), t + 0.22, 0.35);
    k.add(out, L(k, burst(k, 0.2, { type: 'hp', f: 3000, atk: 0.02, tau: 0.05 })), t + 0.3, 0.12);
  }
  const mot = k.lp(k.osc(d, 'saw', 87), 620); k.trem(mot, 2, 0.3); k.add(out, L(k, mot), 0, 0.4);
  k.add(out, L(k, k.trem(k.bp(k.noise(d), 2400, 6), 2, 0.9)), 0, 0.06);                            // belt squeal
  return finishLoop(k, out, { peak: 0.6, xf: 0.5, linear: true });
}, { ref: 4, max: 55 });
em('em_generator', 22050, (k) => {
  const d = 3, f = k.wander(d, 28, 0.5, 2), out = k.zeros(d);
  k.add(out, L(k, k.lp(k.osc(d, 'saw', f), 380)), 0, 0.8);
  const ex = k.lp(k.noise(d, 'pink'), 900); k.trem(ex, 28, 0.85); k.add(out, L(k, ex), 0, 0.45);
  k.add(out, L(k, k.trem(k.bp(k.noise(d), 3100, 3), 14, 0.9)), 0, 0.05);
  return finishLoop(k, k.shape(out, 1.5), { peak: 0.6, xf: 0.4 });
}, { ref: 4, max: 55 });
em('em_fire', 32000, (k) => {
  const d = 5, out = k.zeros(d);
  k.add(out, L(k, k.gain(k.lp(k.noise(d, 'brown'), 320), k.wander(d, 0.7, 0.3, 3))), 0, 0.8);
  k.add(out, L(k, k.gain(k.bp(k.noise(d, 'pink'), 900, 0.6), k.wander(d, 0.6, 0.4, 5))), 0, 0.25);
  const cr = k.impulses(d, k.wander(d, 45, 35, 2)); k.bp(cr, k.wander(d, 3200, 1200, 4), 1.5); k.add(out, L(k, cr), 0, 0.5);
  k.scatter(out, 9, 0, d - 0.2, () => L(k, burst(k, 0.05, { f: k.rand(900, 2200), q: 1.5, tau: 0.012 })), 0.15, 0.5);   // pops
  return finishLoop(k, out, { peak: 0.6, xf: 0.6 });
}, { ref: 3, max: 40 });
em('em_steam', 32000, (k) => { const d = 4, x = k.hp(k.noise(d), 2400); k.bp(x, k.wander(d, 5500, 700, 3), 0.5); k.gain(x, k.wander(d, 0.85, 0.15, 4)); return finishLoop(k, x, { peak: 0.5, xf: 0.5 }); }, { ref: 2.5, max: 35 });
em('em_alarm', 22050, (k) => {
  const d = 2, out = k.zeros(d + 0.5);
  for (let i = 0; i < 5; i++) k.add(out, tone(k, i % 2 ? 520 : 655, 0.46, { type: 'square', atk: 0.01, rel: 0.04 }), i * 0.5, 0.5);
  k.lp(out, 2600, 1.2); k.peak(out, 1300, 1.5, 6);
  return finishLoop(k, out, { peak: 0.5, xf: 0.5, linear: true });
}, { ref: 6, max: 80 });
// Somebody left a radio on. A small tune on a cheap speaker, drifting a little off station.
em('em_radio', 16000, (k) => {
  const beat = 0.375, chords = [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]], mel = [72, 0, 69, 72, 74, 0, 72, 69, 67, 0, 64, 67, 69, 0, 65, 0, 65, 69, 72, 0, 74, 72, 69, 0, 70, 0, 69, 65, 67, 0, 0, 0];
  const d = beat * 32, out = k.zeros(d + 0.6);
  const put = (step, sig, g) => { k.add(out, sig, step * beat, g); if (step < 2) k.add(out, sig, (step + 32) * beat, g); };   // the first two steps come round again for the cross-fade
  chords.forEach((c, i) => c.forEach((m, j) => { for (let s = 0; s < 4; s++) put(i * 8 + s * 2 + (j === 0 ? 0 : 1), tone(k, mtof(m), beat * 1.6, { type: 'tri', atk: 0.01, rel: beat }), j === 0 ? 0.3 : 0.16); }));
  mel.forEach((m, i) => { if (m) put(i, tone(k, mtof(m), beat * 0.9, { type: 'square', atk: 0.01, rel: beat * 0.5, vib: 0.004 }), 0.22); });
  const wow = k.wander(out.length / k.sr, 1, 0.004, 1.2), y = new Float32Array(out.length);
  let p = 0; for (let i = 0; i < y.length; i++) { const j = Math.floor(p), u = p - j; y[i] = (out[j] || 0) * (1 - u) + (out[j + 1] || 0) * u; p += wow[i]; }
  k.hp(y, 420); k.lp(y, 2800); k.peak(y, 1100, 1.2, 5); k.shape(y, 2, 'asym');
  k.gain(y, k.wander(y.length / k.sr, 0.85, 0.15, 0.6));
  k.add(y, k.bp(k.noise(y.length / k.sr), 2200, 0.6), 0, 0.05);
  return finishLoop(k, y, { peak: 0.45, xf: 0.6, hp: 300, linear: true });
}, { ref: 2, max: 28 });
em('em_sign', 22050, (k) => {
  const d = 4, out = k.zeros(d);
  const buzz = k.hp(k.osc(d, 'saw', 120), 700); k.lp(buzz, 5200);
  const gate = k.zeros(d); gate.fill(1);
  for (let i = 0; i < 5; i++) { const a = k.n(k.rand(0.1, d - 0.4)), len = k.n(k.rand(0.02, 0.14)); for (let j = a; j < Math.min(gate.length, a + len); j++) gate[j] = 0.15; }
  k.lp1(gate, 200); k.gain(buzz, gate);
  k.add(out, L(k, buzz), 0, 0.6); k.add(out, k.osc(d, 'sine', 60), 0, 0.15);
  k.add(out, L(k, crackle(k, d, { rate: 9, rateEnd: 9, f: 5200, q: 2, tau: 100 })), 0, 0.18);
  return finishLoop(k, out, { peak: 0.4, xf: 0.4 });
}, { ref: 1.6, max: 22 });
em('em_vent', 22050, (k) => { const d = 4, out = k.zeros(d); k.add(out, L(k, k.gain(k.lp(k.noise(d, 'pink'), 720), k.wander(d, 0.9, 0.1, 1))), 0, 0.8); k.add(out, k.osc(d, 'sine', 90), 0, 0.12); k.add(out, k.osc(d, 'sine', 181), 0, 0.06); k.add(out, L(k, k.trem(k.bp(k.noise(d), 1900, 5), 11, 0.8)), 0, 0.04); return finishLoop(k, out, { peak: 0.5, xf: 0.5 }); }, { ref: 2.5, max: 30 });
em('em_drip', 22050, (k) => {
  const d = 5, out = k.zeros(d + 0.5);
  k.scatter(out, 6, 0.1, d - 0.8, () => { const f = k.rand(700, 1500); return L(k, k.mix([tone(k, f, 0.03, { f1: f * 1.8, atk: 0.001, rel: 0.02 }), 1], [click(k, { hp: 2500 }), 0.3])); }, 0.4, 1);
  k.reverb(out, { decay: 1.4, wet: 0.35, damp: 3000, size: 1.5 });
  return k.norm(k.wrap(k.hp1(out, 40), d), 0.45);                                                  // the reverb tail folds back into the head
}, { ref: 2, max: 26 });
em('em_water', 22050, (k) => { const d = 4, out = k.zeros(d); k.add(out, L(k, k.bp(k.noise(d, 'pink'), k.wander(d, 950, 350, 9), 1.2)), 0, 0.8); k.add(out, L(k, k.gain(k.hp(k.noise(d), 3000), k.wander(d, 0.6, 0.4, 7))), 0, 0.2); k.scatter(out, 26, 0, d - 0.1, () => L(k, tone(k, k.rand(250, 600), 0.04, { f1: k.rand(600, 1000), rel: 0.03 })), 0.05, 0.25); return finishLoop(k, out, { peak: 0.5, xf: 0.5 }); }, { ref: 3, max: 40 });
em('em_server', 22050, (k) => { const d = 4, out = k.zeros(d); k.add(out, L(k, k.bp(k.noise(d, 'pink'), 1300, 0.7)), 0, 0.7); k.add(out, k.osc(d, 'sine', k.wander(d, 2390, 4, 1)), 0, 0.02); k.add(out, k.osc(d, 'saw', 148), 0, 0.03); k.scatter(out, 5, 0.1, d - 0.3, () => tone(k, k.pick([3136, 3520, 2794]), 0.03, { rel: 0.01 }), 0.01, 0.04); return finishLoop(k, k.lp(out, 6000), { peak: 0.4, xf: 0.5 }); }, { ref: 2, max: 24 });
em('em_sparks', 32000, (k) => {
  const d = 4.5, out = k.zeros(d);
  for (let b = 0; b < 3; b++) {
    const t0 = [0.3, 1.9, 3.2][b] + k.rand(-0.15, 0.15), n = k.rint(2, 5);
    for (let i = 0; i < n; i++) { const t = t0 + k.rand(0, 0.35); k.add(out, L(k, crackle(k, 0.12, { rate: 1600, rateEnd: 100, f: k.rand(4500, 7500), tau: 0.03 })), t, k.rand(0.4, 0.9)); k.add(out, L(k, burst(k, 0.03, { type: 'hp', f: 3500, tau: 0.008 })), t, 0.5); }
  }
  k.add(out, L(k, k.hp(k.osc(d, 'saw', 60), 500)), 0, 0.04);
  return finishLoop(k, out, { peak: 0.5, xf: 0.2 });
}, { ref: 2.5, max: 32 });
em('em_pump', 22050, (k) => { const d = 4, out = k.zeros(d); const th = k.mix([k.osc(d, 'sine', 48), 0.6], [k.osc(d, 'sine', 96.2), 0.4], [k.osc(d, 'saw', 144), 0.1]); k.lp(th, 400); k.trem(th, 6, 0.6); k.add(out, L(k, th), 0, 0.8); k.add(out, L(k, k.bp(k.noise(d, 'pink'), k.wander(d, 700, 150, 3), 0.9)), 0, 0.3); return finishLoop(k, out, { peak: 0.55, xf: 0.5 }); }, { ref: 4, max: 50 });

// --- spots ----------------------------------------------------------------------------------------------
const far = (k, x, { lp = 1400, decay = 1.6, wet = 0.4, peak = 0.5, tail = 1.2 } = {}) => { const y = k.pad(x, tail); k.lp(y, lp, 0.7); k.reverb(y, { decay, wet, damp: lp * 1.2, size: 1.7 }); return finish(k, y, { peak, fadeOut: 0.3 }); };
spot('spot_siren', 2, (k) => {
  const d = 7, per = k.rand(3, 4), f = new Float32Array(k.n(d));
  for (let i = 0; i < f.length; i++) { const u = (i / k.sr / per) % 1; f[i] = 640 + 620 * (u < 0.45 ? u / 0.45 : 1 - (u - 0.45) / 0.55) ** 1.2; }
  const x = k.mix([k.osc(d, 'saw', f), 0.6], [k.osc(d, 'square', f.map((v) => v * 1.004)), 0.3]);
  k.bp(x, 1100, 0.8); k.gain(x, k.env(d, [[0, 0], [2, 1], [d - 2.5, 0.8], [d, 0]]));
  return far(k, x, { lp: 1500, decay: 2.2, wet: 0.5, peak: 0.4 });
});
spot('spot_car', 3, (k) => {
  const d = k.rand(5, 7), x = whoosh(k, d, k.rand(320, 420), k.rand(200, 260), { q: 0.9, peakAt: 0.5, curve: 2.4 });
  const eng = k.gain(k.lp(k.osc(d, 'saw', k.sweep(d, k.rand(88, 104), k.rand(70, 80))), 300), k.env(d, [[0, 0], [d * 0.5, 1, 0.5], [d, 0, 2]]));
  return far(k, k.mix([L(k, x), 1], [L(k, eng), 0.35]), { lp: 900, decay: 1.2, wet: 0.3, peak: 0.4 });
});
spot('spot_thunder', 3, (k) => {
  const d = k.rand(4.5, 6.5), x = k.lp(k.noise(d, 'brown'), k.sweep(d, 220, 70), 0.8), g = k.wander(d, 0.5, 0.5, 3.5);
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, g[i]) ** 1.5;
  k.gain(x, g); k.gain(x, k.env(d, [[0, 0], [0.5, 1], [d * 0.5, 0.6], [d, 0, 1.5]]));
  return far(k, x, { lp: 260, decay: 2.5, wet: 0.45, peak: 0.6, tail: 2 });
});
spot('spot_horn', 2, (k) => {
  const d = k.rand(2.4, 3.2), f = k.vary(87.3, 0.03);
  const x = k.mix([k.osc(d, 'saw', f), 0.5], [k.osc(d, 'saw', f * 1.498), 0.35], [k.osc(d, 'sine', f * 0.5), 0.4]);
  k.lp(x, 640, 1.2); k.gain(x, k.env(d, [[0, 0], [0.25, 1], [d - 0.5, 0.9], [d, 0]]));
  return far(k, x, { lp: 800, decay: 3, wet: 0.5, peak: 0.55, tail: 2.5 });
});
spot('spot_buoy', 2, (k) => { const x = k.zeros(2.4); k.add(x, L(k, clank(k, k.rand(590, 660), 0.8, { dur: 2, partials: [1, 2.4, 3.6, 5.1], noise: 0.2 })), 0, 1); k.add(x, L(k, clank(k, k.rand(590, 660), 0.8, { dur: 1.4, partials: [1, 2.4, 3.6, 5.1], noise: 0.2 })), k.rand(0.7, 1.0), 0.6); return far(k, x, { lp: 2600, decay: 1.8, wet: 0.35, peak: 0.4 }); });
function groan(k, d, f0, f1, bp0, bp1) { const f = k.sweep(d, f0, f1), w = k.wander(d, 1, 0.1, 18); for (let i = 0; i < f.length; i++) f[i] *= w[i]; const x = k.osc(d, 'saw', f); k.trem(x, k.rand(20, 34), 0.85); k.bp(x, k.sweep(d, bp0, bp1), 3); return k.gain(x, k.env(d, [[0, 0], [d * 0.3, 1], [d * 0.75, 0.6], [d, 0]])); }
spot('spot_creak', 4, (k) => far(k, groan(k, k.rand(0.8, 1.6), k.rand(70, 110), k.rand(90, 150), k.rand(380, 600), k.rand(500, 900)), { lp: 2200, decay: 0.9, wet: 0.3, peak: 0.4, tail: 0.8 }));
spot('spot_knock', 3, (k) => {
  const x = k.zeros(1.2), n = k.rint(2, 4), f = k.rand(430, 600); let t = 0;
  for (let i = 0; i < n; i++) { k.add(x, L(k, k.mix([thump(k, 210, 120, 0.08, 0.02), 1], [k.modal(0.3, [[f, 0.06, 1], [f * 2.7, 0.03, 0.4]]), 0.7])), t, 1 - i * 0.15); t += k.rand(0.16, 0.32); }
  return far(k, x, { lp: 2400, decay: 1.2, wet: 0.35, peak: 0.4 });
});
spot('spot_drip', 4, (k) => { const f = k.rand(600, 1600), x = k.mix([tone(k, f, 0.035, { f1: f * 1.9, atk: 0.001, rel: 0.02 }), 1], [click(k, { hp: 2500 }), 0.3]); return far(k, x, { lp: 5000, decay: 1.8, wet: 0.45, peak: 0.35, tail: 1.6 }); });
spot('spot_clang', 3, (k) => far(k, L(k, clank(k, k.rand(240, 420), k.rand(0.3, 0.5), { dur: 1.6, noise: 0.7, noiseF: 1200 })), { lp: 2000, decay: 2.4, wet: 0.5, peak: 0.45, tail: 2 }));
spot('spot_flap', 3, (k) => { const x = k.zeros(1.6); let t = 0; for (let i = 0, n = k.rint(3, 6); i < n; i++) { k.add(x, L(k, burst(k, 0.16, { type: 'lp', f: k.rand(500, 900), atk: 0.01, tau: 0.04, color: 'pink' })), t, k.rand(0.5, 1)); k.add(x, L(k, click(k, { hp: 900, lp: 3000 })), t, 0.3); t += k.rand(0.12, 0.3); } return finish(k, x, { peak: 0.4 }); });
spot('spot_rattle', 3, (k) => { const d = k.rand(0.7, 1.2), x = k.zeros(d); k.scatter(x, Math.round(d * 22), 0, d - 0.1, () => L(k, clank(k, k.rand(600, 1900), k.rand(0.02, 0.06), { dur: 0.15, noise: 0.5 })), 0.2, 1); k.gain(x, k.env(d, [[0, 0.2], [d * 0.4, 1], [d, 0]])); return far(k, x, { lp: 3500, decay: 0.7, wet: 0.2, peak: 0.35, tail: 0.6 }); });
spot('spot_mooring', 3, (k) => { const d = k.rand(1.2, 2), x = k.mix([L(k, groan(k, d, k.rand(110, 150), k.rand(150, 210), 500, 900)), 1], [L(k, thump(k, 120, 60, 0.2, 0.06, 2)), 0.7, d * 0.8]); return far(k, x, { lp: 1800, decay: 0.8, wet: 0.2, peak: 0.4, tail: 0.6 }); });
spot('spot_alarm', 2, (k) => { const x = k.zeros(2.6); for (let i = 0; i < 6; i++) k.add(x, tone(k, i % 2 ? 1320 : 1760, 0.16, { type: 'square', rel: 0.03 }), i * 0.38, 0.5); return far(k, x, { lp: 1900, decay: 2, wet: 0.55, peak: 0.3 }); });
spot('spot_gutter', 3, (k) => { const d = k.rand(1, 1.8), x = k.zeros(d); k.scatter(x, Math.round(d * 14), 0, d - 0.1, () => { const f = k.rand(900, 2600); return L(k, tone(k, f, 0.02, { f1: f * 1.7, atk: 0.001, rel: 0.012 })); }, 0.2, 1); k.add(x, L(k, k.gain(k.bp(k.noise(d, 'pink'), 1800, 1), k.env(d, [[0, 0], [d * 0.3, 1], [d, 0]]))), 0, 0.2); return finish(k, x, { peak: 0.3 }); });
spot('spot_hiss', 3, (k) => { const d = k.rand(0.8, 1.6), x = k.hp(k.noise(d), 2600); k.bp(x, k.rand(4500, 6500), 0.6); k.gain(x, k.env(d, [[0, 0], [0.05, 1], [d * 0.5, 0.6], [d, 0, 1.5]])); return far(k, x, { lp: 7000, decay: 0.8, wet: 0.2, peak: 0.35, tail: 0.5 }); });
// Something heavy going off a few blocks away: the machines are busy elsewhere too.
spot('spot_boom', 3, (k) => { const x = k.mix([L(k, thump(k, k.rand(70, 95), 28, 0.9, 0.3, 3)), 1], [L(k, burst(k, 0.8, { type: 'lp', f: 700, f1: 150, tau: 0.25, color: 'pink' })), 0.6]); return far(k, x, { lp: 420, decay: 2.6, wet: 0.5, peak: 0.6, tail: 2.2 }); });
