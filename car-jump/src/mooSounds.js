// Spell Jump v4.3 "the Moo Era": every cow sound, synthesized in WebAudio (no files, no speech, no device voice).
//
// A moo is a formant voice: a sawtooth source (slow pitch glide + vibrato, optional growl tremolo) mixed with a little
// breath noise, run through three parallel bandpass "formant" filters whose centres sweep from a nasal "mmm" to an
// open "ooo". The odd ones (burp, yodel, sneeze, baby, opera, dizzy, rocket ...) are the same voice with different
// pitch curves, vowels, vibrato, pans and noise layers around it.
//
// API:  playMoo(ctx, bus, kind, opts) -> { kind, variation, duration }  (null for an unknown kind)
//   opts.variation  a variation name or index (default: random, never the same one twice in a row)
//   opts.pitch      pitch multiplier (default 1; a little random pitch is always added on top)
//   opts.vol        volume multiplier (default 1)
//   opts.at         seconds from now to start (default 0)
// MOO_KINDS lists every kind with its variation names. Every node is stopped and disconnected when its sound ends.

export const MOO_KINDS = {};

// vowel formants [F1, F2, F3] in Hz
const VOW = {
  M: [260, 1000, 2300],   // nasal "mmm"
  OO: [330, 780, 2400],
  OH: [470, 860, 2500],
  AH: [700, 1150, 2600],
  AW: [560, 900, 2500],
  UH: [520, 1200, 2500],
  EE: [300, 2200, 3000],
};
const FORMANT_MIX = [1, 0.55, 0.3];
const FORMANT_Q = [6, 8, 9];
const VOICE_NORM = 0.30;          // calibrated so a gain-1 voice peaks around the level of the existing effects
// per "kind.variation" trims (measured offline): bring every variation to a similar loudness
const TRIM = {
  'start.big-mooo': 0.84,
  'start.count-moo': 1.01,
  'start.ignite-moo': 0.79,
  'jump.mooOOP': 1.34,
  'jump.boing-moo': 1.15,
  'jump.mwoop': 0.68,
  'air.wobble-moo': 1.14,
  'air.yoo-hoo': 1.06,
  'air.whee-moo': 1.10,
  'land.mmf': 1.78,
  'land.oof-moo': 1.33,
  'land.thump-moo': 0.75,
  'bigLand.surprised-MOO': 1.14,
  'bigLand.oh-no-moo': 1.19,
  'bigLand.thunder-moo': 0.77,
  'flip.dizzy-spin': 1.42,
  'flip.wheee-moo': 0.99,
  'flip.loop-de-moo': 1.58,
  'boost.rocket-roar': 0.72,
  'boost.turbo-moo': 0.84,
  'boost.blast-off': 0.78,
  'coin.mini-moo': 1.52,
  'coin.squeak': 2.53,
  'coin.peep-moo': 2.72,
  'smash.snort-giggle': 2.33,
  'smash.snort-snort': 2.18,
  'smash.hee-haw-moo': 2.01,
  'splat.splash-moo?': 1.35,
  'splat.gloop-moo?': 1.19,
  'splat.soggy-mooo?': 1.10,
  'finish.up-up-up': 0.86,
  'finish.tada-moo': 0.75,
  'finish.down-and-up': 0.78,
  'idle.burp-moo': 2.50,
  'idle.yodel-moo': 0.82,
  'idle.sneeze-moo': 1.32,
  'idle.baby-moo': 0.66,
  'idle.opera-moo': 1.11,
  'idle.grumble-moo': 2.22,
  'idle.hiccup-moo': 1.57,
  'idle.echo-moo': 1.96,
  'select.hi-moo': 1.39,
  'select.moo-moo': 1.66,
  'select.hello-moo?': 1.42,
  'bell.ding': 0.82,
  'bell.ding-ding': 0.77,
  'bell.clonk-ding': 0.82,
};

const MOOM = [[0, 'M'], [0.2, 'M'], [0.38, 'OH'], [0.75, 'OO'], [1, 'M']];

const noiseBufs = new WeakMap();
function noiseBuffer(ctx) {
  let b = noiseBufs.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate | 0, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(ctx, b);
  }
  return b;
}

// ---- the per-sound player: owns its nodes, counts its sources, and tears everything down at the end ----
function makePlayer(ctx, bus, t0, pm, vol, ds) {
  const nodes = [];
  let live = 0, end = 0;
  const P = {
    ctx, bus, t0, pm, vol, ds,
    r: (a, b) => a + Math.random() * (b - a),
    n(node) { nodes.push(node); return node; },
    // start a source node and arrange for the whole sound to be disconnected when its last source ends
    go(src, from, to) {
      nodes.push(src); live++;
      src.onended = () => { if (--live <= 0) P.free(); };
      src.start(from); src.stop(to);
      return src;
    },
    free() {
      for (const n of nodes) { try { n.disconnect(); } catch (_) { /* already gone */ } }
      nodes.length = 0;
    },
    mark(t) { if (t > end) end = t; },
    get duration() { return end; },
  };
  return P;
}

function curve(param, keys, t, dur, mult, expo) {
  param.setValueAtTime(keys[0][1] * mult, t);
  for (let i = 1; i < keys.length; i++) {
    const v = keys[i][1] * mult, tt = t + keys[i][0] * dur;
    if (expo) param.exponentialRampToValueAtTime(v, tt); else param.linearRampToValueAtTime(v, tt);
  }
}
function makePan(P, s, out) {
  if ((s.pan === undefined && !s.panLfo) || typeof P.ctx.createStereoPanner !== 'function') return out;
  const pn = P.n(P.ctx.createStereoPanner());
  out.connect(pn);
  const t = P.t0 + s.at * P.ds;
  if (typeof s.pan === 'number') pn.pan.value = s.pan;
  else if (Array.isArray(s.pan)) curve(pn.pan, s.pan, t, s.dur * P.ds, 1, false);
  if (s.panLfo) {
    const l = P.n(P.ctx.createOscillator()), lg = P.n(P.ctx.createGain());
    l.frequency.value = s.panLfo[0]; lg.gain.value = s.panLfo[1];
    l.connect(lg).connect(pn.pan);
    P.go(l, t, t + s.dur * P.ds + 0.06);
  }
  return pn;
}

// one formant voice
function voice(P, s) {
  const ctx = P.ctx, t = P.t0 + s.at * P.ds, dur = s.dur * P.ds, end = t + dur;
  P.mark(s.at * P.ds + dur);
  const o = P.n(ctx.createOscillator());
  o.type = s.type || 'sawtooth';
  curve(o.frequency, s.pitch, t, dur, P.pm * (s.pm || 1), true);
  if (s.vib) {   // [rate Hz, depth cents, delay as fraction of the sound]
    const l = P.n(ctx.createOscillator()), lg = P.n(ctx.createGain());
    l.frequency.value = s.vib[0] * P.r(0.95, 1.05);
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(s.vib[1], t + Math.max(0.01, (s.vib[2] || 0.3) * dur));
    l.connect(lg).connect(o.detune);
    P.go(l, t, end + 0.06);
  }
  const pre = P.n(ctx.createGain());
  o.connect(pre);
  if (s.breath) {
    const ns = P.n(ctx.createBufferSource()); ns.buffer = noiseBuffer(ctx); ns.loop = true;
    const ng = P.n(ctx.createGain()); ng.gain.value = s.breath;
    ns.connect(ng).connect(pre);
    P.go(ns, t, end + 0.06);
  }
  const mix = P.n(ctx.createGain());
  const fs = s.fs || 1;
  for (let i = 0; i < 3; i++) {
    const bp = P.n(ctx.createBiquadFilter()); bp.type = 'bandpass'; bp.Q.value = FORMANT_Q[i];
    curve(bp.frequency, s.vow.map(([f, v]) => [f, (typeof v === 'string' ? VOW[v] : v)[i]]), t, dur, fs, false);
    const fg = P.n(ctx.createGain()); fg.gain.value = FORMANT_MIX[i];
    pre.connect(bp); bp.connect(fg).connect(mix);
  }
  const lp = P.n(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 4200 * (fs > 1 ? fs : 1);
  const g = P.n(ctx.createGain());
  const peak = Math.max(0.0002, (s.gain === undefined ? 1 : s.gain) * VOICE_NORM * P.vol);
  const att = Math.min((s.att || 0.05) * P.ds, dur * 0.6), rel = Math.min((s.rel || 0.14) * P.ds, dur * 0.5);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + att);
  g.gain.setValueAtTime(peak, Math.max(t + att, end - rel));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  mix.connect(lp);
  let tail = lp;
  if (s.growl) {   // amplitude tremolo for a rough, rumbly throat
    const am = P.n(ctx.createGain()); am.gain.value = 1 - s.growl / 2;
    const l = P.n(ctx.createOscillator()), lg = P.n(ctx.createGain());
    l.frequency.value = (s.growlRate || 30) * P.r(0.9, 1.1); lg.gain.value = s.growl / 2;
    l.connect(lg).connect(am.gain);
    P.go(l, t, end + 0.06);
    lp.connect(am); tail = am;
  }
  tail.connect(g);
  makePan(P, s, g).connect(P.bus);
  P.go(o, t, end + 0.06);
}

// a shaped noise burst: filter sweeps f[0] -> f[1]
function noiseFx(P, s) {
  const ctx = P.ctx, t = P.t0 + s.at * P.ds, dur = s.dur * P.ds, end = t + dur;
  P.mark(s.at * P.ds + dur);
  const ns = P.n(ctx.createBufferSource()); ns.buffer = noiseBuffer(ctx); ns.loop = true;
  ns.playbackRate.value = P.r(0.85, 1.15);
  const f = P.n(ctx.createBiquadFilter()); f.type = s.type || 'bandpass'; f.Q.value = s.q === undefined ? 1 : s.q;
  f.frequency.setValueAtTime(s.f[0] * P.pm, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, s.f[1] * P.pm), end);
  const g = P.n(ctx.createGain());
  const peak = Math.max(0.0002, s.gain * P.vol), att = Math.min((s.att === undefined ? 0.01 : s.att) * P.ds, dur * 0.9);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  ns.connect(f).connect(g).connect(P.bus);
  P.go(ns, t, end + 0.05);
}
// a plain oscillator note with a pitch glide f[0] -> f[1]
function pip(P, s) {
  const ctx = P.ctx, t = P.t0 + s.at * P.ds, dur = s.dur * P.ds, end = t + dur;
  P.mark(s.at * P.ds + dur);
  const m = s.fixed ? 1 : P.pm;
  const o = P.n(ctx.createOscillator()); o.type = s.type || 'sine';
  o.frequency.setValueAtTime(s.f[0] * m, t);
  if (s.f[1] !== s.f[0]) o.frequency.exponentialRampToValueAtTime(Math.max(20, s.f[1] * m), end);
  const g = P.n(ctx.createGain());
  const peak = Math.max(0.0002, s.gain * P.vol), att = Math.min((s.att === undefined ? 0.004 : s.att) * P.ds, dur * 0.8);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  o.connect(g).connect(P.bus);
  P.go(o, t, end + 0.05);
}
// cowbell: inharmonic partials with shorter ring on the high ones, plus a tiny clank
function ding(P, at, f, gain, decay = 0.4) {
  const ratios = [1, 1.504, 2.76, 5.4], amps = [1, 0.7, 0.35, 0.12], lens = [1, 0.8, 0.5, 0.25];
  ratios.forEach((r, i) => pip(P, { at, f: [f * r, f * r * 0.995], dur: decay * lens[i], gain: gain * amps[i] }));
  noiseFx(P, { at, dur: 0.03, type: 'bandpass', f: [3600, 2400], q: 4, gain: gain * 0.35 });
}
const snort = (P, at, g = 0.5, f = 700) => {
  noiseFx(P, { at, dur: 0.1, f: [f, f * 2], q: 3, gain: g, att: 0.012 });
  noiseFx(P, { at: at + 0.01, dur: 0.07, f: [1900, 1300], q: 5, gain: g * 0.6, att: 0.01 });
};
// a standard glidey moo: base Hz, pitch shape as multipliers spread evenly over the length
function moo(P, at, dur, base, o = {}) {
  const shape = o.shape || [1, 1.2, 0.9];
  const pitch = shape.map((m, i) => [shape.length === 1 ? 0 : i / (shape.length - 1), base * m]);
  voice(P, { at, dur, pitch, vow: o.vow || MOOM, vib: o.vib === undefined ? [5.5, 30, 0.4] : o.vib, breath: o.breath === undefined ? 0.1 : o.breath,
    gain: o.gain, fs: o.fs, att: o.att, rel: o.rel, growl: o.growl, growlRate: o.growlRate, pan: o.pan, panLfo: o.panLfo, pm: o.pm });
}
const splash = (P, at, g = 0.5) => {
  noiseFx(P, { at, dur: 0.26, type: 'bandpass', f: [1200, 4200], q: 1.2, gain: g, att: 0.01 });
  noiseFx(P, { at: at + 0.02, dur: 0.16, type: 'highpass', f: [3000, 5000], q: 0.6, gain: g * 0.4, att: 0.01 });
  for (let i = 0; i < 5; i++) { const a = at + 0.04 + P.r(0, 0.24), f0 = P.r(320, 700); pip(P, { at: a, f: [f0, f0 * P.r(1.5, 2.2)], dur: 0.07, gain: g * 0.22 }); }
};
// the odd little rocket: rising rumble + hiss
const rocket = (P, at, dur, g = 1) => {
  noiseFx(P, { at, dur, type: 'lowpass', f: [160, 1500], q: 0.8, gain: 0.55 * g, att: dur * 0.8 });
  noiseFx(P, { at: at + dur * 0.2, dur: dur * 0.8, type: 'highpass', f: [1500, 4500], q: 0.5, gain: 0.07 * g, att: dur * 0.6 });
  pip(P, { at, f: [48, 120], dur, gain: 0.3 * g, type: 'sine', att: dur * 0.7, fixed: true });
};

// ---- the variations ----
const VARS = {};
function def(kind, list) { MOO_KINDS[kind] = list.map(([name]) => name); VARS[kind] = list.map(([, fn]) => fn); }

def('start', [
  ['big-mooo', (P) => { moo(P, 0, 0.95, 150, { shape: [1, 1.3, 1.25, 0.95], gain: 1 }); rocket(P, 0.5, 0.7, 0.9); }],
  ['count-moo', (P) => { moo(P, 0, 0.2, 170, { gain: 0.7 }); moo(P, 0.26, 0.2, 190, { gain: 0.8 }); moo(P, 0.52, 0.8, 160, { shape: [1, 1.5, 1.2], gain: 1 }); rocket(P, 0.6, 0.6, 0.8); }],
  ['ignite-moo', (P) => { noiseFx(P, { at: 0, dur: 0.25, type: 'highpass', f: [4000, 2500], q: 0.7, gain: 0.25, att: 0.05 }); pip(P, { at: 0.05, f: [90, 60], dur: 0.2, gain: 0.25 });
    moo(P, 0.25, 0.9, 175, { shape: [0.8, 1.5, 1.4, 1.0], vib: [6.5, 45, 0.3] }); rocket(P, 0.3, 0.8, 0.9); }],
]);
def('jump', [
  ['mooOOP', (P) => voice(P, { at: 0, dur: 0.42, pitch: [[0, 150], [0.55, 230], [1, 330]], vow: [[0, 'M'], [0.2, 'OH'], [0.6, 'OO'], [1, 'AH']], breath: 0.08, att: 0.035, rel: 0.08 })],
  ['boing-moo', (P) => voice(P, { at: 0, dur: 0.46, pitch: [[0, 190], [0.25, 140], [0.7, 300], [1, 360]], vow: [[0, 'M'], [0.25, 'OO'], [0.7, 'OH'], [1, 'AH']], vib: [14, 40, 0.1], att: 0.03, rel: 0.08 })],
  ['mwoop', (P) => voice(P, { at: 0, dur: 0.34, pitch: [[0, 260], [1, 480]], vow: [[0, 'M'], [0.3, 'OO'], [1, 'EE']], fs: 1.12, att: 0.03, rel: 0.07, breath: 0.06 })],
]);
def('air', [
  ['wobble-moo', (P) => voice(P, { at: 0, dur: 1.4, pitch: [[0, 150], [0.3, 210], [0.7, 230], [1, 170]], vow: [[0, 'M'], [0.15, 'OH'], [0.5, 'OO'], [0.8, 'OH'], [1, 'OO']], vib: [6, 110, 0.25], breath: 0.1, att: 0.1 })],
  ['yoo-hoo', (P) => { moo(P, 0, 0.6, 230, { shape: [1, 1.15, 1.1], vow: [[0, 'M'], [0.3, 'OO'], [1, 'OO']], vib: [7, 70, 0.3] });
    moo(P, 0.62, 0.7, 175, { shape: [1.2, 1, 0.8], vow: [[0, 'OH'], [0.5, 'OO'], [1, 'M']], vib: [6, 90, 0.2] }); }],
  ['whee-moo', (P) => voice(P, { at: 0, dur: 1.2, pitch: [[0, 140], [0.5, 320], [0.75, 300], [1, 250]], vow: [[0, 'M'], [0.2, 'OH'], [0.6, 'AH'], [1, 'OO']], vib: [7.5, 120, 0.45], breath: 0.1, att: 0.08 })],
]);
def('land', [
  ['mmf', (P) => { voice(P, { at: 0, dur: 0.2, pitch: [[0, 120], [1, 85]], vow: [[0, 'M'], [1, 'UH']], breath: 0.25, att: 0.02, rel: 0.06, growl: 0.5 }); noiseFx(P, { at: 0.02, dur: 0.12, f: [500, 300], q: 1.5, gain: 0.15 }); }],
  ['oof-moo', (P) => voice(P, { at: 0, dur: 0.3, pitch: [[0, 160], [0.4, 140], [1, 95]], vow: [[0, 'OH'], [0.4, 'OO'], [1, 'M']], breath: 0.1, att: 0.02, rel: 0.1 })],
  ['thump-moo', (P) => { pip(P, { at: 0, f: [100, 45], dur: 0.16, gain: 0.35, fixed: true }); moo(P, 0.04, 0.26, 190, { shape: [1, 0.8], vow: [[0, 'M'], [0.5, 'OO'], [1, 'M']], gain: 0.7 }); }],
]);
def('bigLand', [
  ['surprised-MOO', (P) => { moo(P, 0, 0.7, 105, { shape: [1.5, 1.3, 0.8], vow: [[0, 'OH'], [0.2, 'AW'], [0.6, 'OO'], [1, 'M']], vib: [5, 25, 0.5], gain: 1.1, att: 0.03 }); ding(P, 0.06, 430, 0.12, 0.35); }],
  ['oh-no-moo', (P) => { moo(P, 0, 0.8, 115, { shape: [0.9, 1.7, 1.2, 0.75], vow: [[0, 'AH'], [0.3, 'AW'], [0.7, 'OO'], [1, 'M']], gain: 1.1, att: 0.03 }); ding(P, 0.04, 520, 0.11, 0.3); ding(P, 0.22, 470, 0.07, 0.3); }],
  ['thunder-moo', (P) => { pip(P, { at: 0, f: [110, 40], dur: 0.3, gain: 0.5, fixed: true }); moo(P, 0.03, 0.85, 88, { shape: [1.2, 1.1, 0.75], vow: MOOM, growl: 0.35, gain: 1.1, att: 0.04 }); ding(P, 0.1, 380, 0.12, 0.4); }],
]);
def('flip', [
  ['dizzy-spin', (P) => voice(P, { at: 0, dur: 1.0, pitch: [[0, 200], [0.5, 280], [1, 180]], vow: [[0, 'OO'], [0.3, 'OH'], [0.6, 'EE'], [1, 'OO']], vib: [7.5, 320, 0.1], panLfo: [2.3, 0.9], breath: 0.08, att: 0.08 })],
  ['wheee-moo', (P) => voice(P, { at: 0, dur: 0.9, pitch: [[0, 170], [0.4, 330], [0.7, 260], [1, 380]], vow: [[0, 'M'], [0.2, 'OH'], [0.55, 'EE'], [1, 'OO']], vib: [10, 180, 0.1], panLfo: [3.2, 0.85], att: 0.05 })],
  ['loop-de-moo', (P) => voice(P, { at: 0, dur: 1.05, pitch: [[0, 180], [0.25, 300], [0.5, 150], [0.75, 310], [1, 190]], vow: [[0, 'M'], [0.2, 'OO'], [0.5, 'AH'], [0.8, 'OO'], [1, 'M']], vib: [5.5, 120, 0.2], pan: [[0, -0.9], [0.5, 0.9], [1, -0.5]], att: 0.06 })],
]);
def('boost', [
  ['rocket-roar', (P) => { rocket(P, 0, 1.0, 1); voice(P, { at: 0.05, dur: 0.95, pitch: [[0, 120], [1, 260]], vow: [[0, 'M'], [0.3, 'OH'], [1, 'AH']], vib: [8, 40, 0.4], breath: 0.2, growl: 0.4, att: 0.2, gain: 0.9 }); }],
  ['turbo-moo', (P) => { noiseFx(P, { at: 0, dur: 0.9, type: 'bandpass', f: [400, 3000], q: 1.5, gain: 0.3, att: 0.5 }); pip(P, { at: 0, f: [70, 180], dur: 0.9, gain: 0.25, type: 'sawtooth', fixed: true, att: 0.5 });
    voice(P, { at: 0.1, dur: 0.8, pitch: [[0, 160], [1, 340]], vow: [[0, 'OO'], [0.6, 'OH'], [1, 'AH']], vib: [9, 60, 0.3], att: 0.15 }); }],
  ['blast-off', (P) => { rocket(P, 0, 0.8, 1.1); moo(P, 0.6, 0.55, 210, { shape: [1, 1.4, 1.5], vow: [[0, 'OH'], [0.4, 'AH'], [1, 'OO']], gain: 1, att: 0.03 }); }],
]);
def('coin', [
  ['mini-moo', (P) => voice(P, { at: 0, dur: 0.26, pitch: [[0, 560], [0.5, 700], [1, 640]], vow: [[0, 'M'], [0.3, 'OO'], [1, 'OH']], fs: 1.35, vib: [9, 25, 0.2], att: 0.02, rel: 0.06, breath: 0.05, gain: 0.8 })],
  ['squeak', (P) => voice(P, { at: 0, dur: 0.18, pitch: [[0, 700], [1, 1050]], vow: [[0, 'OO'], [1, 'EE']], fs: 1.4, att: 0.015, rel: 0.05, gain: 0.7 })],
  ['peep-moo', (P) => { voice(P, { at: 0, dur: 0.1, pitch: [[0, 620], [1, 700]], vow: [[0, 'M'], [1, 'OO']], fs: 1.35, att: 0.015, rel: 0.04, gain: 0.7 });
    voice(P, { at: 0.12, dur: 0.2, pitch: [[0, 760], [1, 900]], vow: [[0, 'OO'], [1, 'OH']], fs: 1.4, att: 0.015, rel: 0.06, gain: 0.8 }); }],
]);
def('smash', [
  ['snort-giggle', (P) => { snort(P, 0, 0.45); for (let i = 0; i < 4; i++) voice(P, { at: 0.14 + i * 0.085, dur: 0.07, pitch: [[0, 520 + (i % 2) * 90], [1, 480 + (i % 2) * 90]], vow: [[0, i % 2 ? 'EE' : 'AH'], [1, 'EE']], fs: 1.2, att: 0.01, rel: 0.025, gain: 0.55 }); }],
  ['snort-snort', (P) => { snort(P, 0, 0.5); snort(P, 0.16, 0.45, 800); snort(P, 0.3, 0.4, 900); moo(P, 0.42, 0.14, 300, { shape: [1, 0.8], gain: 0.5, vow: [[0, 'M'], [1, 'OO']] }); }],
  ['hee-haw-moo', (P) => { for (let i = 0; i < 5; i++) voice(P, { at: i * 0.09, dur: 0.08, pitch: [[0, i % 2 ? 420 : 300], [1, i % 2 ? 380 : 270]], vow: [[0, i % 2 ? 'EE' : 'AH'], [1, i % 2 ? 'EE' : 'AW']], fs: 1.1, att: 0.01, rel: 0.03, gain: 0.6 });
    snort(P, 0.5, 0.4); }],
]);
def('splat', [
  ['splash-moo?', (P) => { splash(P, 0, 0.5); voice(P, { at: 0.3, dur: 0.5, pitch: [[0, 170], [0.55, 165], [1, 285]], vow: [[0, 'M'], [0.3, 'OH'], [0.7, 'OO'], [1, 'OO']], vib: [5.5, 20, 0.5], breath: 0.1, att: 0.04 }); }],
  ['gloop-moo?', (P) => { splash(P, 0, 0.45); moo(P, 0.34, 0.2, 150, { shape: [1, 0.95], gain: 0.8 }); voice(P, { at: 0.58, dur: 0.38, pitch: [[0, 190], [1, 340]], vow: [[0, 'OO'], [1, 'OH']], vib: [6, 30, 0.4], att: 0.04 }); }],
  ['soggy-mooo?', (P) => { splash(P, 0, 0.55); voice(P, { at: 0.32, dur: 0.6, pitch: [[0, 220], [0.3, 200], [0.6, 210], [1, 380]], vow: [[0, 'M'], [0.4, 'OO'], [1, 'EE']], fs: 1.1, vib: [5, 30, 0.4], breath: 0.12, att: 0.05, gain: 0.9 }); }],
]);
function fanfare(P, notes, bellAt) {
  let at = 0;
  notes.forEach(([f, d], i) => {
    const last = i === notes.length - 1;
    moo(P, at, d, f, { shape: last ? [1, 1.03, 1.0] : [0.95, 1.1, 1], vib: last ? [5.8, 70, 0.4] : [6, 25, 0.4], gain: last ? 1.05 : 0.9, att: 0.03 });
    at += last ? 0 : d + 0.06;
  });
  if (bellAt !== undefined) ding(P, at + bellAt, 1180, 0.07, 0.9);
}
def('finish', [
  ['up-up-up', (P) => fanfare(P, [[196, 0.28], [247, 0.28], [294, 1.0]], 0.05)],
  ['tada-moo', (P) => fanfare(P, [[294, 0.2], [294, 0.2], [392, 1.1]], 0.05)],
  ['down-and-up', (P) => fanfare(P, [[330, 0.3], [262, 0.3], [392, 1.0]], 0.05)],
]);
def('idle', [
  ['burp-moo', (P) => { voice(P, { at: 0, dur: 0.38, pitch: [[0, 105], [0.5, 80], [1, 62]], vow: [[0, 'AH'], [1, 'UH']], breath: 0.35, growl: 0.9, growlRate: 32, att: 0.03, rel: 0.1, gain: 1 });
    moo(P, 0.5, 0.45, 200, { shape: [1, 1.2, 1], gain: 0.7 }); }],
  ['yodel-moo', (P) => voice(P, { at: 0, dur: 1.1, pitch: [[0, 170], [0.18, 170], [0.2, 340], [0.38, 340], [0.4, 185], [0.58, 185], [0.6, 380], [0.78, 380], [0.8, 200], [1, 200]],
    vow: [[0, 'M'], [0.15, 'OH'], [0.25, 'EE'], [0.45, 'OO'], [0.65, 'EE'], [0.85, 'OH'], [1, 'OO']], vib: [6, 25, 0.5], breath: 0.08, att: 0.06 })],
  ['sneeze-moo', (P) => { voice(P, { at: 0, dur: 0.4, pitch: [[0, 200], [1, 290]], vow: [[0, 'AH'], [1, 'AH']], breath: 0.15, att: 0.12, rel: 0.05, gain: 0.5 });
    voice(P, { at: 0.5, dur: 0.12, pitch: [[0, 320], [1, 340]], vow: [[0, 'AH'], [1, 'AH']], att: 0.04, rel: 0.04, gain: 0.5 });
    noiseFx(P, { at: 0.66, dur: 0.18, type: 'bandpass', f: [3000, 1500], q: 1.2, gain: 0.5, att: 0.01 });
    moo(P, 0.72, 0.5, 170, { shape: [1.3, 0.7], vow: [[0, 'OH'], [0.5, 'OO'], [1, 'M']], gain: 1, att: 0.02 }); }],
  ['baby-moo', (P) => voice(P, { at: 0, dur: 0.3, pitch: [[0, 430], [0.4, 540], [1, 450]], vow: [[0, 'M'], [0.3, 'OH'], [1, 'OO']], fs: 1.25, vib: [8, 30, 0.2], att: 0.03, rel: 0.08, breath: 0.07, gain: 0.85 })],
  ['opera-moo', (P) => voice(P, { at: 0, dur: 1.8, pitch: [[0, 190], [0.2, 280], [0.8, 285], [1, 260]], vow: [[0, 'M'], [0.12, 'OH'], [0.5, 'AH'], [0.85, 'OH'], [1, 'OO']], vib: [5.6, 90, 0.3], breath: 0.05, att: 0.25, rel: 0.3 })],
  ['grumble-moo', (P) => voice(P, { at: 0, dur: 0.9, pitch: [[0, 85], [0.5, 100], [1, 70]], vow: [[0, 'M'], [0.4, 'UH'], [1, 'M']], growl: 0.6, growlRate: 24, breath: 0.2, att: 0.1, gain: 1.1 })],
  ['hiccup-moo', (P) => { for (const a of [0, 0.2]) voice(P, { at: a, dur: 0.07, pitch: [[0, 260], [1, 330]], vow: [[0, 'UH'], [1, 'AH']], att: 0.01, rel: 0.03, gain: 0.5 });
    moo(P, 0.42, 0.55, 165, { shape: [1, 1.2, 0.9] }); }],
  ['echo-moo', (P) => { [[0, 1], [0.38, 0.45], [0.74, 0.2]].forEach(([a, g], i) => moo(P, a, 0.4, 175 * (1 - i * 0.04), { shape: [1, 1.25, 1], gain: g, fs: 1 - i * 0.05 })); }],
]);
def('select', [
  ['hi-moo', (P) => { moo(P, 0, 0.5, 185, { shape: [1, 1.25, 1.1] }); ding(P, 0.3, 700, 0.07, 0.35); }],
  ['moo-moo', (P) => { moo(P, 0, 0.22, 200, { shape: [1, 1.15], gain: 0.85 }); moo(P, 0.27, 0.3, 230, { shape: [1, 1.2, 1] }); }],
  ['hello-moo?', (P) => { voice(P, { at: 0, dur: 0.6, pitch: [[0, 165], [0.45, 170], [1, 270]], vow: [[0, 'M'], [0.3, 'OH'], [0.7, 'OO'], [1, 'OH']], vib: [5.5, 25, 0.4], breath: 0.1, att: 0.04 }); ding(P, 0.45, 760, 0.06, 0.3); }],
]);
def('bell', [
  ['ding', (P) => ding(P, 0, 690, 0.22, 0.45)],
  ['ding-ding', (P) => { ding(P, 0, 620, 0.2, 0.3); ding(P, 0.16, 740, 0.22, 0.5); }],
  ['clonk-ding', (P) => { ding(P, 0, 430, 0.22, 0.5); noiseFx(P, { at: 0, dur: 0.05, type: 'bandpass', f: [900, 500], q: 2, gain: 0.2 }); }],
]);

const lastPick = {};
export function playMoo(ctx, bus, kind, opts = {}) {
  const list = VARS[kind];
  if (!list || !ctx || !bus) return null;
  let i = opts.variation;
  if (typeof i === 'string') i = MOO_KINDS[kind].indexOf(i);
  if (!(i >= 0 && i < list.length)) {
    i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastPick[kind]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  }
  lastPick[kind] = i;
  const name = MOO_KINDS[kind][i];
  const t0 = ctx.currentTime + Math.max(0, opts.at || 0) + 0.01;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const vol = (opts.vol === undefined ? 1 : opts.vol) * (TRIM[kind + '.' + name] || 1);
  const P = makePlayer(ctx, bus, t0, (opts.pitch || 1) * rnd(0.94, 1.07), vol, rnd(0.92, 1.1));
  try { list[i](P); } catch (e) { P.free(); throw e; }
  return { kind, variation: name, duration: P.duration };
}
