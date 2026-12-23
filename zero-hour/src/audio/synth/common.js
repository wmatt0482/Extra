// Shared sound-design building blocks used by every recipe file in this folder. Each returns a new signal.
// A recipe layers a handful of these, glues them with saturation and a short baked reverb, then `finish`es.

/** Normalise a layer to a peak so mix gains mean what they say, whatever the filters did to the level. */
export const L = (k, x, peak = 1) => k.norm(x, peak);

/** Short broadband click: the leading edge of anything mechanical. */
export function click(k, { dur = 0.004, hp = 2500, lp = 0, tau = 0.0012 } = {}) {
  const x = k.noise(dur + 0.004);
  k.hp(x, hp); if (lp) k.lp(x, lp);
  return k.gain(x, k.perc(dur + 0.004, 0.0002, tau));
}

/** Pitched body thump: a sine dropping from f0 to f1 (a kick-drum shape) with optional saturation for weight. */
export function thump(k, f0, f1, dur, tau, drive = 1.5, shape = 0.35) {
  const x = k.osc(dur, 'sine', k.sweep(dur, f0, f1, 'exp', shape), { phase: 0 });
  k.gain(x, k.perc(dur, 0.0015, tau));
  return drive > 1 ? k.shape(x, drive) : x;
}

/** Filtered noise burst with a percussive envelope. `f1` sweeps the filter; type is any biquad type. */
export function burst(k, dur, { type = 'bp', f = 1500, f1 = 0, q = 1, atk = 0.001, tau = 0.05, color = 'white', hold = 0 } = {}) {
  const x = k.noise(dur, color);
  k.biquad(x, type, f1 ? k.sweep(dur, f, f1) : f, q);
  return k.gain(x, k.perc(dur, atk, tau, hold));
}

/** Energy zap: a band-limited saw or square sweeping down fast. The core of every arc weapon. */
export function zap(k, f0, f1, dur, { tau = dur * 0.4, type = 'saw', shape = 0.5, jitter = 0, atk = 0.0006 } = {}) {
  const f = k.sweep(dur, f0, f1, 'exp', shape);
  if (jitter) { const nz = k.lp1(k.noise(dur), 1200); for (let i = 0; i < f.length; i++) f[i] *= 1 + jitter * nz[i]; }
  return k.gain(k.osc(dur, type, f), k.perc(dur, atk, tau));
}

/** Electric crackle: sparse random impulses through a bright band-pass, thinning out over time. */
export function crackle(k, dur, { rate = 300, rateEnd = 20, f = 4500, q = 1.2, tau = dur * 0.4, atk = 0.001 } = {}) {
  const x = k.impulses(dur, k.sweep(dur, rate, Math.max(1, rateEnd)));
  k.bp(x, f, q);
  return k.gain(x, k.perc(dur, atk, tau));
}

/** Air movement: band-passed noise whose centre sweeps f0 -> f1 under a bell-shaped envelope. */
export function whoosh(k, dur, f0, f1, { q = 1.4, peakAt = 0.5, color = 'pink', curve = 1.5 } = {}) {
  const x = k.noise(dur, color);
  k.bp(x, k.sweep(dur, f0, f1), q);
  return k.gain(x, k.env(dur, [[0, 0], [dur * peakAt, 1, 1 / curve], [dur, 0, curve]]));
}

/** Struck metal: inharmonic bar partials over a click. `f` is the lowest partial, `tau` its ring time. */
export function clank(k, f, tau, { dur = tau * 5, partials = [1, 2.76, 5.4, 8.93, 13.3], tilt = 0.7, noise = 0.5, noiseF = 3000 } = {}) {
  const modes = partials.map((r, i) => [f * r * k.vary(1, 0.015), tau / (1 + i * 0.7), Math.pow(tilt, i)]);
  const x = k.modal(dur, modes);
  k.norm(x, 1);
  if (noise) k.add(x, L(k, burst(k, Math.min(dur, 0.06), { f: noiseF, q: 0.8, tau: 0.008 })), 0, noise);
  return x;
}

/** Motor whine: saw + detuned square that spins up, holds and spins down, with gear-mesh amplitude ripple. */
export function servo(k, dur, f, { rise = 0.2, fall = 0.25, start = 0.55, end = 0.5, bright = 3200, gear = 0.35, gearRate = 0, noise = 0.15 } = {}) {
  const fr = k.env(dur, [[0, f * start], [dur * rise, f, 0.6], [dur * (1 - fall), f * 1.02], [dur, f * end, 1.6]]);
  const f2 = new Float32Array(fr.length); for (let i = 0; i < fr.length; i++) f2[i] = fr[i] * 2.007;
  const x = k.mix([k.osc(dur, 'saw', fr), 0.6], [k.osc(dur, 'square', f2, { pw: 0.3 }), 0.3]);
  if (gear) k.trem(x, gearRate || f / 6, gear);
  if (noise) k.add(x, burst(k, dur, { type: 'bp', f: bright * 0.9, q: 0.7, tau: dur, atk: dur * rise }), 0, noise);
  k.lp(x, bright, 0.9);
  return k.gain(x, k.env(dur, [[0, 0], [Math.min(0.02, dur * 0.2), 1], [dur * (1 - fall * 0.6), 0.9], [dur, 0]]));
}

/** Plain synthetic tone with a soft envelope: UI blips, chimes, machine voices. type as in k.osc. */
export function tone(k, f, dur, { type = 'sine', atk = 0.004, rel = dur * 0.6, vib = 0, vibRate = 6, f1 = 0 } = {}) {
  let fr = f1 ? k.sweep(dur, f, f1) : f;
  if (vib) { const a = typeof fr === 'number' ? new Float32Array(k.n(dur)).fill(fr) : fr; for (let i = 0; i < a.length; i++) a[i] *= 1 + vib * Math.sin(2 * Math.PI * vibRate * i / k.sr); fr = a; }
  const x = k.osc(dur, type, fr, { phase: 0 });
  return k.gain(x, k.env(dur, [[0, 0], [atk, 1], [Math.max(atk, dur - rel), 1], [dur, 0, 1.8]]));
}

/** Bell / chime: FM pair with a decaying index. Bright strike that mellows as it rings. */
export function bell(k, f, dur, { ratio = 3.5, index = 4, tau = dur * 0.3, atk = 0.002 } = {}) {
  const x = k.fm(dur, f, ratio, k.env(dur, [[0, index], [dur * 0.5, index * 0.15, 0.5], [dur, 0]]));
  return k.gain(x, k.perc(dur, atk, tau));
}

/** A sequence of notes into one buffer: notes = [[time, freq, dur, gain]], make(freq, dur) -> signal. */
export function seq(k, total, notes, make) {
  const out = k.zeros(total);
  for (const [t, f, d, g = 1] of notes) k.add(out, make(f, d), t, g);
  return out;
}

/**
 * Synthetic voice: a pulse train through parallel formant resonators. Used for machine barks, the radio
 * murmur and WARDEN's PA texture. f0 may be a signal; formants = [[freq, q, gain], ...].
 */
export function formant(k, dur, f0, formants, { type = 'saw', breath = 0.05 } = {}) {
  const src = k.osc(dur, type, f0, { pw: 0.25 });
  if (breath) k.add(src, k.noise(dur), 0, breath);
  const out = k.zeros(dur);
  for (const [f, q, g] of formants) k.add(out, k.bp(new Float32Array(src), f, q), 0, g);
  return out;
}

/**
 * Final polish for a one-shot: DC block, optional soft clip, peak normalise, micro fades, trim silence.
 * opts: { peak = 0.9, drive = 0 (tanh drive, 0 = off), hp = 25, fadeIn, fadeOut, trim = true }
 */
export function finish(k, x, opts = {}) {
  k.hp1(x, opts.hp ?? 25);
  if (opts.drive) k.shape(x, opts.drive);
  k.norm(x, opts.peak ?? 0.9);
  k.fade(x, opts.fadeIn ?? 0.0004, opts.fadeOut ?? 0.02);
  return opts.trim === false ? x : k.trim(x);
}

/** Final polish for a loop: DC block, normalise, cross-fade the tail into the head so it repeats seamlessly. */
export function finishLoop(k, x, { peak = 0.7, xf = 0.5, hp = 20, linear = false } = {}) {
  k.hp1(x, hp);
  const y = k.loopify(x, xf, linear);
  return k.norm(y, peak);
}
