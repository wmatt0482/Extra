// ZERO HOUR audio: offline DSP toolkit. Pure JavaScript on Float32Arrays: no Web Audio, no DOM, no three,
// so the same code runs on the main thread, in the synthesis worker and in Node (tools/audio-*.mjs).
// Every sound in the game is built from these primitives once at start-up and then played back as a buffer.
//
//   const k = createKit(sampleRate, seed);
//   const zap = k.gain(k.osc(0.2, 'saw', k.sweep(0.2, 2400, 300)), k.perc(0.2, 0.001, 0.05));
//
// Conventions: durations and times are seconds, frequencies Hz, a "signal" is a Float32Array. Filters and
// gain work IN PLACE and return their input so calls chain; generators and `mix` return new arrays.
const TAU = Math.PI * 2;

/** Deterministic RNG -> [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** FNV-1a string hash, for stable per-sound seeds. */
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** MIDI note number -> Hz. */
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
/** Decibels -> linear gain. */
export const db = (d) => Math.pow(10, d / 20);

function polyBlep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

/**
 * Create a synthesis kit bound to a sample rate and a seed.
 * @param {number} sr sample rate in Hz
 * @param {number} seed RNG seed (every variation of a sound gets its own)
 */
export function createKit(sr, seed = 1) {
  const R = mulberry32(seed);
  const N = (sec) => Math.max(1, Math.round(sec * sr));
  const at = (v, i) => (typeof v === 'number' ? v : v[i < v.length ? i : v.length - 1]);

  function coeffs(type, f, q, gainDb, c) {
    const w0 = TAU * Math.min(Math.max(f, 5), sr * 0.49) / sr, cs = Math.cos(w0), sn = Math.sin(w0);
    const alpha = sn / (2 * Math.max(q, 0.05));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
    else if (type === 'bp') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
    else if (type === 'notch') { b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
    else {
      const A = Math.pow(10, gainDb / 40);
      if (type === 'peak') { b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A; }
      else {
        const s2 = 2 * Math.sqrt(A) * alpha;
        if (type === 'lowshelf') {
          b0 = A * ((A + 1) - (A - 1) * cs + s2); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s2);
          a0 = (A + 1) + (A - 1) * cs + s2; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s2;
        } else {
          b0 = A * ((A + 1) + (A - 1) * cs + s2); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s2);
          a0 = (A + 1) - (A - 1) * cs + s2; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s2;
        }
      }
    }
    c[0] = b0 / a0; c[1] = b1 / a0; c[2] = b2 / a0; c[3] = a1 / a0; c[4] = a2 / a0;
  }
  const _c = new Float64Array(5);

  const K = {
    sr, R,
    /** Seconds -> samples. */
    n: N,
    /** Uniform random in [a, b) (or [0, a) with one argument). */
    rand(a = 1, b) { if (b === undefined) { b = a; a = 0; } return a + (b - a) * R(); },
    /** Random integer in [a, b]. */
    rint(a, b) { return a + Math.floor(R() * (b - a + 1)); },
    /** v scaled by a random factor within +-pct. */
    vary(v, pct = 0.05) { return v * (1 + (R() * 2 - 1) * pct); },
    pick(arr) { return arr[Math.floor(R() * arr.length)]; },
    zeros(sec) { return new Float32Array(N(sec)); },

    /**
     * Breakpoint envelope. pts = [[t, v], [t, v, curve], ...] with curve 'lin' (default), 'exp'
     * (exponential, both ends > 0) or a number (power curve applied to the segment position).
     */
    env(sec, pts) {
      const n = N(sec), out = new Float32Array(n);
      let seg = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        while (seg < pts.length - 1 && t >= pts[seg + 1][0]) seg++;
        const a = pts[seg], b = pts[seg + 1];
        if (!b || t < a[0]) { out[i] = t < pts[0][0] ? pts[0][1] : a[1]; continue; }
        let u = (t - a[0]) / Math.max(1e-9, b[0] - a[0]);
        const curve = b[2];
        if (curve === 'exp' && a[1] > 0 && b[1] > 0) out[i] = a[1] * Math.pow(b[1] / a[1], u);
        else { if (typeof curve === 'number') u = Math.pow(u, curve); out[i] = a[1] + (b[1] - a[1]) * u; }
      }
      return out;
    },
    /** Percussive envelope: linear attack over `atk`, then exp(-t / tau). `hold` keeps the peak for a moment. */
    perc(sec, atk = 0.001, tau = 0.1, hold = 0) {
      const n = N(sec), out = new Float32Array(n), na = Math.max(1, atk * sr), nh = hold * sr, k = 1 / (tau * sr);
      for (let i = 0; i < n; i++) out[i] = i < na ? i / na : i < na + nh ? 1 : Math.exp(-(i - na - nh) * k);
      return out;
    },
    /** Glide from a to b: 'exp' (default, for pitch), or 'lin'. `shape` > 1 lingers at a, < 1 rushes to b. */
    sweep(sec, a, b, kind = 'exp', shape = 1) {
      const n = N(sec), out = new Float32Array(n), ex = kind === 'exp' && a > 0 && b > 0, r = ex ? b / a : 0;
      for (let i = 0; i < n; i++) { let u = i / n; if (shape !== 1) u = Math.pow(u, shape); out[i] = ex ? a * Math.pow(r, u) : a + (b - a) * u; }
      return out;
    },
    /** Smooth random wander around `centre` (+- depth), changing roughly `rate` times a second. For gusts and drift. */
    wander(sec, centre, depth, rate) {
      const n = N(sec), out = new Float32Array(n), step = Math.max(1, Math.floor(sr / Math.max(0.01, rate)));
      let a = R() * 2 - 1, b = R() * 2 - 1, c = R() * 2 - 1, d = R() * 2 - 1;
      for (let i = 0; i < n; i++) {
        const j = i % step;
        if (j === 0 && i) { a = b; b = c; c = d; d = R() * 2 - 1; }
        const u = j / step, u2 = u * u, u3 = u2 * u;   // Catmull-Rom through b..c
        const v = 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
        out[i] = centre + depth * v;
      }
      return out;
    },

    /**
     * Band-limited oscillator. type: 'sine' | 'tri' | 'saw' | 'square'. f: Hz (number or per-sample signal).
     * opts: { phase (0..1), pm (per-sample phase offset in cycles), pw (pulse width 0..1 for square) }.
     */
    osc(sec, type, f, opts = {}) {
      const n = N(sec), out = new Float32Array(n), pm = opts.pm || null, pw = opts.pw ?? 0.5;
      let ph = opts.phase ?? R();
      for (let i = 0; i < n; i++) {
        const dt = Math.min(0.49, at(f, i) / sr);
        let p = ph; if (pm) { p += pm[i]; p -= Math.floor(p); }
        let v;
        if (type === 'sine') v = Math.sin(TAU * p);
        else if (type === 'tri') v = 1 - 4 * Math.abs(p - 0.5);
        else if (type === 'saw') v = 2 * p - 1 - polyBlep(p, dt);
        else { v = (p < pw ? 1 : -1) + polyBlep(p, dt) - polyBlep((p + 1 - pw) % 1, dt); }
        out[i] = v;
        ph += dt; if (ph >= 1) ph -= 1;
      }
      return out;
    },
    /** Two-operator FM: carrier fc, modulator fm = fc * ratio, modulation `index` (number or signal). */
    fm(sec, fc, ratio, index, opts = {}) {
      const n = N(sec), out = new Float32Array(n), fb = opts.feedback || 0;
      let pc = opts.phase ?? 0, pmod = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const f = at(fc, i), m = Math.sin(TAU * pmod + fb * last); last = m;
        out[i] = Math.sin(TAU * pc + at(index, i) * m);
        pc += f / sr; pc -= Math.floor(pc);
        pmod += (f * at(ratio, i)) / sr; pmod -= Math.floor(pmod);
      }
      return out;
    },
    /** Noise: 'white' | 'pink' | 'brown'. Roughly unit peak. */
    noise(sec, color = 'white') {
      const n = N(sec), out = new Float32Array(n);
      if (color === 'white') { for (let i = 0; i < n; i++) out[i] = R() * 2 - 1; return out; }
      if (color === 'brown') { let v = 0; for (let i = 0; i < n; i++) { v = (v + 0.02 * (R() * 2 - 1)) / 1.02; out[i] = v * 3.5; } return out; }
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;   // Paul Kellet's pink filter
      for (let i = 0; i < n; i++) {
        const w = R() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
      return out;
    },
    /** Random impulses: `rate` per second (number or signal), random sign and height. Feed into filters for crackle. */
    impulses(sec, rate, minAmp = 0.3) {
      const n = N(sec), out = new Float32Array(n);
      for (let i = 0; i < n; i++) if (R() < at(rate, i) / sr) out[i] = (R() < 0.5 ? -1 : 1) * (minAmp + (1 - minAmp) * R());
      return out;
    },
    /** Sum of exponentially decaying sines (modal ring): modes = [[freq, tau, gain], ...]. */
    modal(sec, modes, attack = 0.0005) {
      const n = N(sec), out = new Float32Array(n), na = Math.max(1, attack * sr);
      for (const [f, tau, g = 1] of modes) {
        if (f >= sr * 0.48) continue;
        const w = TAU * f / sr, k = Math.exp(-1 / (tau * sr)), ph = R() * TAU;
        let e = g;
        for (let i = 0; i < n; i++) { out[i] += Math.sin(w * i + ph) * e * (i < na ? i / na : 1); e *= k; if (e < 1e-5) break; }
      }
      return out;
    },

    /** Biquad filter in place. type: lp | hp | bp | notch | peak | lowshelf | highshelf. f may be a signal. */
    biquad(x, type, f, q = 0.707, gainDb = 0) {
      const c = _c; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      const varying = typeof f !== 'number' || typeof q !== 'number';
      if (!varying) coeffs(type, f, q, gainDb, c);
      for (let i = 0; i < x.length; i++) {
        if (varying && (i & 15) === 0) coeffs(type, at(f, i), at(q, i), gainDb, c);
        const xi = x[i], y = c[0] * xi + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
        x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
      }
      return x;
    },
    lp(x, f, q) { return K.biquad(x, 'lp', f, q); },
    hp(x, f, q) { return K.biquad(x, 'hp', f, q); },
    bp(x, f, q = 1) { return K.biquad(x, 'bp', f, q); },
    /** Bandpass normalised to unit gain at the centre scaled by q, i.e. a resonator: good for "ringing" noise. */
    reson(x, f, q = 8) { K.biquad(x, 'bp', f, q); const g = Math.sqrt(typeof q === 'number' ? q : 4); for (let i = 0; i < x.length; i++) x[i] *= g; return x; },
    peak(x, f, q, gainDb) { return K.biquad(x, 'peak', f, q, gainDb); },
    shelf(x, type, f, gainDb) { return K.biquad(x, type === 'low' ? 'lowshelf' : 'highshelf', f, 0.707, gainDb); },
    /** One-pole low-pass in place (6 dB/oct): cheap smoothing and damping. */
    lp1(x, f) { let y = 0; const fixed = typeof f === 'number'; let a = 1 - Math.exp(-TAU * (fixed ? f : f[0]) / sr); for (let i = 0; i < x.length; i++) { if (!fixed && (i & 15) === 0) a = 1 - Math.exp(-TAU * at(f, i) / sr); y += a * (x[i] - y); x[i] = y; } return x; },
    /** One-pole high-pass in place. */
    hp1(x, f) { let y = 0; const a = 1 - Math.exp(-TAU * f / sr); for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] -= y; } return x; },

    /** Multiply in place by a number or an envelope signal. */
    gain(x, g) { if (typeof g === 'number') { for (let i = 0; i < x.length; i++) x[i] *= g; } else { const m = Math.min(x.length, g.length); for (let i = 0; i < m; i++) x[i] *= g[i]; for (let i = m; i < x.length; i++) x[i] *= g[g.length - 1]; } return x; },
    /** Add `src` into `dst` starting at `atSec`, scaled by g. Clips to dst's length. Returns dst. */
    add(dst, src, atSec = 0, g = 1) { const o = Math.round(atSec * sr), m = Math.min(src.length, dst.length - o); for (let i = Math.max(0, -o); i < m; i++) dst[o + i] += src[i] * g; return dst; },
    /** Sum signals into a new array as long as the longest: mix([a, 0.5], [b, 1, atSec], c). */
    mix(...parts) {
      let len = 0;
      const items = parts.filter(Boolean).map((p) => (p instanceof Float32Array ? [p, 1, 0] : p));
      for (const [s, , t = 0] of items) len = Math.max(len, Math.round(t * sr) + s.length);
      const out = new Float32Array(len);
      for (const [s, g = 1, t = 0] of items) K.add(out, s, t, g);
      return out;
    },
    /** New array with `sec` of silence appended (room for a delay or reverb tail). */
    pad(x, sec) { const out = new Float32Array(x.length + N(sec)); out.set(x); return out; },
    /** Waveshaper in place. kind: 'tanh' (soft), 'clip' (hard), 'fold' (wavefolder), 'asym' (tube-like, adds even harmonics). */
    shape(x, drive = 2, kind = 'tanh') {
      const norm = kind === 'tanh' ? 1 / Math.tanh(drive) : 1;
      for (let i = 0; i < x.length; i++) {
        const v = x[i] * drive;
        if (kind === 'tanh') x[i] = Math.tanh(v) * norm;
        else if (kind === 'clip') x[i] = v > 1 ? 1 : v < -1 ? -1 : v;
        else if (kind === 'fold') x[i] = Math.sin(v * Math.PI * 0.5);
        else x[i] = v >= 0 ? Math.tanh(v) : Math.tanh(v * 0.6) / 0.6 * 0.8;
      }
      return x;
    },
    /** Feedback delay in place (the tail must already fit: use pad). `damp` low-passes the feedback path. */
    delay(x, time, fb = 0.4, wet = 0.5, damp = 4000) {
      const d = Math.max(1, Math.round(time * sr)), line = new Float32Array(d), a = 1 - Math.exp(-TAU * damp / sr);
      let w = 0, lpz = 0;
      for (let i = 0; i < x.length; i++) { const o = line[w]; lpz += a * (o - lpz); line[w] = x[i] + lpz * fb; x[i] += o * wet; if (++w >= d) w = 0; }
      return x;
    },
    /** Feedback comb in place: a pitched metallic resonance at f Hz. */
    comb(x, f, fb = 0.9, damp = 6000) {
      const d = Math.max(2, Math.round(sr / f)), line = new Float32Array(d), a = 1 - Math.exp(-TAU * damp / sr);
      let w = 0, lpz = 0;
      for (let i = 0; i < x.length; i++) { const o = line[w]; lpz += a * (o - lpz); const v = x[i] + lpz * fb; line[w] = v; x[i] = v; if (++w >= d) w = 0; }
      return x;
    },
    /**
     * Small algorithmic reverb in place (4 damped combs into 2 all-passes), for baked-in tails.
     * opts: { decay seconds, damp Hz, wet 0..1, pre seconds, size 0.5..2 }. Pad the signal first.
     */
    reverb(x, opts = {}) {
      const decay = opts.decay ?? 1.2, wet = opts.wet ?? 0.25, size = opts.size ?? 1, pre = Math.round((opts.pre ?? 0.012) * sr);
      const a = 1 - Math.exp(-TAU * (opts.damp ?? 3500) / sr);
      const lens = [0.0297, 0.0371, 0.0411, 0.0437].map((t) => Math.max(8, Math.round(t * size * sr * (1 + 0.04 * (R() - 0.5)))));
      const lines = lens.map((l) => new Float32Array(l)), idx = [0, 0, 0, 0], lpz = [0, 0, 0, 0];
      const fbs = lens.map((l) => Math.pow(10, (-3 * l) / (decay * sr)));
      const apl = [0.005, 0.0017].map((t) => Math.max(4, Math.round(t * size * sr))), aps = apl.map((l) => new Float32Array(l)), api = [0, 0];
      const dry = new Float32Array(x);
      for (let i = 0; i < x.length; i++) {
        const inp = i >= pre ? dry[i - pre] : 0;
        let s = 0;
        for (let c = 0; c < 4; c++) { const L = lines[c], j = idx[c], o = L[j]; lpz[c] += a * (o - lpz[c]); L[j] = inp + lpz[c] * fbs[c]; s += o; idx[c] = j + 1 >= L.length ? 0 : j + 1; }
        s *= 0.25;
        for (let c = 0; c < 2; c++) { const L = aps[c], j = api[c], o = L[j], v = s + o * 0.5; L[j] = v; s = o - v * 0.5; api[c] = j + 1 >= L.length ? 0 : j + 1; }
        x[i] = dry[i] * (1 - wet * 0.5) + s * wet * 2.2;
      }
      return x;
    },
    /** Direct convolution with a short kernel (a few hundred samples): body resonances, tiny rooms. New array. */
    convolve(x, ir) {
      const out = new Float32Array(x.length + ir.length - 1);
      for (let i = 0; i < x.length; i++) { const v = x[i]; if (v === 0) continue; for (let j = 0; j < ir.length; j++) out[i + j] += v * ir[j]; }
      return out;
    },
    /** Bit and sample-rate reduction in place: digital grit for radios and machine voices. */
    crush(x, bits = 8, hold = 1) { const q = Math.pow(2, bits - 1); let h = 0; for (let i = 0; i < x.length; i++) { if (i % hold === 0) h = Math.round(x[i] * q) / q; x[i] = h; } return x; },
    /** Ring modulation in place by a sine at f (number or signal). */
    ring(x, f, depth = 1) { let ph = 0; for (let i = 0; i < x.length; i++) { x[i] *= 1 - depth + depth * Math.sin(TAU * ph); ph += at(f, i) / sr; ph -= Math.floor(ph); } return x; },
    /** Tremolo in place: amplitude modulation by a sine LFO, depth 0..1. */
    trem(x, rate, depth = 0.5, phase = 0) { let ph = phase; for (let i = 0; i < x.length; i++) { x[i] *= 1 - depth * 0.5 * (1 + Math.sin(TAU * ph)); ph += at(rate, i) / sr; } return x; },
    /** Linear fade in and out, in place. */
    fade(x, inSec = 0.002, outSec = 0.01) {
      const a = Math.min(x.length, Math.round(inSec * sr)), b = Math.min(x.length, Math.round(outSec * sr));
      for (let i = 0; i < a; i++) x[i] *= i / a;
      for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
      return x;
    },
    /** Scale in place so the absolute peak is `peak`. Silent input is left alone. */
    norm(x, peak = 0.9) { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } if (m > 1e-9) { const g = peak / m; for (let i = 0; i < x.length; i++) x[i] *= g; } return x; },
    /** Reverse into a new array. */
    reverse(x) { const out = new Float32Array(x.length); for (let i = 0; i < x.length; i++) out[i] = x[x.length - 1 - i]; return out; },
    /** Resample by linear interpolation (rate 2 = an octave up, half as long). New array. */
    resample(x, rate) { const n = Math.max(1, Math.floor(x.length / rate)), out = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * rate, j = Math.floor(p), u = p - j; out[i] = x[j] * (1 - u) + (x[j + 1] ?? 0) * u; } return out; },
    /** Trim trailing near-silence (keeps a short fade). New array view. */
    trim(x, thresh = 0.0008) { let e = x.length - 1; while (e > 64 && Math.abs(x[e]) < thresh) e--; const out = x.slice(0, Math.min(x.length, e + Math.round(0.01 * sr))); return K.fade(out, 0, 0.008); },
    /**
     * Make a seamless loop: the last `xf` seconds are cross-faded (equal power) into the head and cut off.
     * The result is xf shorter than the input and loops without a click. Use `linear` when the tail repeats
     * the head (a rhythmic pattern rendered a little past its length): equal power would bump correlated material.
     */
    loopify(x, xf = 0.5, linear = false) {
      const m = Math.min(Math.round(xf * sr), Math.floor(x.length / 2)), n = x.length - m, out = new Float32Array(n);
      out.set(x.subarray(0, n));
      for (let i = 0; i < m; i++) { const u = i / m; out[i] = linear ? x[i] * u + x[n + i] * (1 - u) : x[i] * Math.sin(u * Math.PI / 2) + x[n + i] * Math.cos(u * Math.PI / 2); }
      return out;
    },
    /** Cut to `sec` and fold whatever rings on past it back onto the start: for loops made of decaying events. */
    wrap(x, sec) { const n = Math.min(x.length, N(sec)), out = x.slice(0, n); for (let i = n; i < x.length; i++) out[(i - n) % n] += x[i]; return out; },
    /** Scatter `count` short grains made by make(i) -> signal over [t0, t1] into dst. For debris, gravel, drips. */
    scatter(dst, count, t0, t1, make, gainLo = 0.3, gainHi = 1, bias = 1) {
      for (let i = 0; i < count; i++) { const u = Math.pow(R(), bias); K.add(dst, make(i), t0 + (t1 - t0) * u, gainLo + (gainHi - gainLo) * R()); }
      return dst;
    },
  };
  return K;
}

/**
 * Stereo impulse response for the engine's convolution reverb: exponentially decaying noise whose top end
 * dies faster than its body, with a few discrete early reflections. Returns [left, right].
 * opts: { decay (s, time to -60 dB), damp (Hz the tail darkens towards), bright (Hz at the start), pre (s),
 *         early: [[time, gain], ...], density (0..1), ring: [[freq, gain]] metallic modes, seed }
 */
export function makeImpulse(sr, opts = {}) {
  const decay = opts.decay ?? 1.5, len = Math.round((decay * 1.05 + (opts.pre || 0)) * sr), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const k = createKit(sr, (opts.seed || 7) * 31 + ch * 977), x = new Float32Array(len), pre = Math.round((opts.pre || 0) * sr);
    const tau = decay / 6.91, dens = opts.density ?? 1;
    let lpz = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr, e = Math.exp(-t / tau);
      const cut = (opts.damp ?? 2500) + ((opts.bright ?? 9000) - (opts.damp ?? 2500)) * Math.exp(-t / (decay * 0.25));
      const a = 1 - Math.exp(-TAU * cut / sr);
      const w = (dens >= 1 || k.R() < dens + (1 - dens) * Math.min(1, t * 12)) ? k.R() * 2 - 1 : 0;
      lpz += a * (w - lpz); x[i] = lpz * e * Math.min(1, t * 200 + 0.2);
    }
    for (const [t, g] of opts.early || []) { const i = Math.round((t * (1 + 0.07 * (ch ? 1 : -1) * k.R())) * sr) + pre; if (i < len) x[i] += g * (k.R() < 0.5 ? -1 : 1); }
    for (const [f, g] of opts.ring || []) k.add(x, k.modal(decay * 0.7, [[f * (1 + 0.004 * ch), decay * 0.12, g]]), opts.pre || 0);
    k.hp1(x, opts.lowcut ?? 90);
    let e = 0; for (let i = 0; i < len; i++) e += x[i] * x[i];
    const g = (opts.level ?? 1) / Math.sqrt(e + 1e-9);   // unit energy, so spaces of different lengths sit at similar loudness
    for (let i = 0; i < len; i++) x[i] *= g;
    out.push(k.fade(x, 0, 0.05));
  }
  return out;
}
