// Dev only: objective measurements of a rendered sound, shared by dev/audio.html and tools/audio-*.
// Nobody can listen in a headless build, so every sound is checked by numbers instead:
// duration, peak, loudness, spectral centroid, attack time, band energy, NaNs, DC and silence.

/** In-place radix-2 FFT of real/imag Float64Arrays (length a power of two). */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const dB = (v) => (v > 1e-10 ? 20 * Math.log10(v) : -200);

/**
 * Measure one mono signal.
 * @param {Float32Array} x samples
 * @param {number} sr sample rate
 * @returns {{dur:number, peak:number, peakDb:number, rmsDb:number, loudDb:number, centroid:number, attackMs:number,
 *   crestDb:number, low:number, high:number, nan:number, dc:number, silent:boolean, edge:number}}
 *   loudDb = loudest 100 ms window RMS; attackMs = time for the peak envelope to go from 10% to 50% of the
 *   overall peak; low / high = share of energy below 150 Hz / above 4 kHz;
 *   edge = larger of the first and last sample magnitudes (click risk for one-shots).
 */
export function measure(x, sr) {
  const n = x.length;
  let peak = 0, sum = 0, nan = 0, dc = 0, peakAt = 0;
  for (let i = 0; i < n; i++) { const v = x[i]; if (v !== v || !isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) { peak = a; peakAt = i; } sum += v * v; dc += v; }
  const rms = Math.sqrt(sum / Math.max(1, n));
  // loudest 100 ms window
  const win = Math.max(1, Math.min(n, Math.round(0.1 * sr)));
  let acc = 0, best = 0;
  for (let i = 0; i < n; i++) { acc += x[i] * x[i]; if (i >= win) acc -= x[i - win] * x[i - win]; if (i >= win - 1 && acc > best) best = acc; }
  if (n < win) best = sum;
  const loud = Math.sqrt(best / win);
  // attack: from the first 0.5 ms window whose peak passes 10% of the overall peak to the first that passes 50%
  const hop = Math.max(1, Math.round(sr * 0.0005));
  let i10 = -1, i50 = -1;
  for (let i = 0, w = 0; i < n && i50 < 0; i += hop, w++) {
    let p = 0; for (let j = i; j < Math.min(n, i + hop); j++) { const a = Math.abs(x[j]); if (a > p) p = a; }
    if (i10 < 0 && p >= 0.1 * peak) i10 = w;
    if (p >= 0.5 * peak) i50 = w;
  }
  const attackMs = i10 >= 0 && i50 >= 0 ? (i50 - i10) * hop / sr * 1000 : 0;
  // spectrum: energy-weighted average over 2048-point Hann frames
  const N = 2048, re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2);
  const frames = Math.max(1, Math.floor((n - N) / (N / 2)) + 1);
  for (let f = 0; f < frames; f++) {
    const o = f * (N / 2);
    for (let i = 0; i < N; i++) { const v = o + i < n ? x[o + i] : 0; re[i] = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1))); im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) mag[i] += re[i] * re[i] + im[i] * im[i];
  }
  let num = 0, den = 0, lo = 0, hi = 0;
  for (let i = 1; i < N / 2; i++) { const fq = i * sr / N, p = mag[i], a = Math.sqrt(p); num += fq * a; den += a; if (fq < 150) lo += p; if (fq > 4000) hi += p; }
  let tot = 0; for (let i = 1; i < N / 2; i++) tot += mag[i];
  return {
    dur: n / sr, peak, peakDb: dB(peak), rmsDb: dB(rms), loudDb: dB(loud), centroid: den > 0 ? num / den : 0,
    attackMs, crestDb: dB(peak) - dB(rms), low: tot > 0 ? lo / tot : 0, high: tot > 0 ? hi / tot : 0,
    nan, dc: dc / Math.max(1, n), silent: rms < 3e-4, edge: Math.max(Math.abs(x[0] || 0), Math.abs(x[n - 1] || 0)), peakAt: peakAt / sr,
  };
}

/** Largest sample-to-sample jump across the loop point relative to the signal's typical step (loops should be < ~4). */
export function loopSeam(x) {
  const n = x.length; let s = 0;
  for (let i = 1; i < n; i++) s += Math.abs(x[i] - x[i - 1]);
  const typical = s / Math.max(1, n - 1);
  return typical > 0 ? Math.abs(x[0] - x[n - 1]) / typical : 0;
}

/** Encode mono or stereo Float32Arrays as a 16-bit PCM WAV (Uint8Array). */
export function encodeWav(channels, sr) {
  const ch = channels.length, n = channels[0].length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
  out.setUint16(22, ch, true); out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, channels[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Uint8Array(out.buffer);
}

/**
 * Musical measurements of a longer mono render: how busy it is, whether it stays in key, whether it keeps time.
 * @param {Float32Array} x mono signal   @param {number} sr sample rate
 * @param {{ beat?: number, step?: number, origin?: number, scale?: number[] }} [o] beat: expected beat length in seconds; step: grid
 *   spacing in seconds (a 16th note) with origin = time of a grid line; scale: pitch classes (0 = C) counted as in key
 * @returns {{ onsetsPerSec:number, inKey:number, beatFit:number, beatLag:number, gridFit:number, gridN:number }} inKey: share of tonal
 *   energy on scale notes (0..1). gridFit: share of the gridN detected transients that sit on the grid (chance is about 0.23).
 *   beatFit: autocorrelation of the onset envelope at one beat, relative to the mean over all lags (> 1.5 = clear pulse).
 *   beatLag: the best-fitting period within 12 % of the expected beat, in seconds.
 */
export function musicStats(x, sr, o = {}) {
  const hop = 441 * Math.round(sr / 44100) || 441, n = Math.floor(x.length / hop), env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop, e = j + hop; j < e; j++) s += x[j] * x[j]; env[i] = Math.sqrt(s / hop); }
  // onsets: energy jumps well above the recent average, with a 50 ms refractory gap
  const flux = new Float32Array(n); let onsets = 0, last = -9;
  for (let i = 4; i < n; i++) {
    const avg = (env[i - 1] + env[i - 2] + env[i - 3] + env[i - 4]) / 4, d = env[i] - avg;
    flux[i] = d > 0 ? d : 0;
    if (env[i] > 0.004 && env[i] > avg * 1.6 && i - last > 5) { onsets++; last = i; }
  }
  // tempo: autocorrelation of the onset envelope
  const hopSec = hop / sr, ac = (lag) => { let s = 0; for (let i = lag; i < n; i++) s += flux[i] * flux[i - lag]; return s / (n - lag); };
  let beatFit = 0, beatLag = 0;
  if (o.beat) {
    let mean = 0, cnt = 0; for (let lag = 10; lag < Math.min(n - 1, 400); lag += 3) { mean += ac(lag); cnt++; } mean = mean / cnt || 1e-12;
    const lo = Math.floor(o.beat * 0.88 / hopSec), hi = Math.ceil(o.beat * 1.12 / hopSec); let best = -1;
    for (let lag = lo; lag <= hi; lag++) { const a = ac(lag); if (a > best) { best = a; beatLag = lag * hopSec; } }
    beatFit = best / mean;
  }
  // grid: share of transients that sit on the 16th-note grid. The detector works on the differenced signal
  // (attacks, not sustained notes), in 2.9 ms frames, against the average of the 58 ms before.
  let gridFit = 0, gridN = 0;
  if (o.step) {
    const h2 = 128, n2 = Math.floor(x.length / h2), e2 = new Float32Array(n2); let mx = 0, lastOn = -99, hit = 0;
    for (let i = 0; i < n2; i++) { let s = 0; for (let j = Math.max(1, i * h2), e = (i + 1) * h2; j < e; j++) { const d = x[j] - x[j - 1]; s += d * d; } e2[i] = Math.sqrt(s / h2); if (e2[i] > mx) mx = e2[i]; }
    for (let i = 22; i < n2; i++) {
      let avg = 0; for (let k = 2; k <= 21; k++) avg += e2[i - k]; avg /= 20;
      if (e2[i] > mx * 0.06 && e2[i] > avg * 2.5 && i - lastOn > 17) {
        lastOn = i; gridN++;
        const t = i * h2 / sr - (o.origin || 0), ph = ((t % o.step) + o.step) % o.step;
        if (ph < 0.025 || ph > o.step - 0.005) hit++;                    // swung 16ths sit 8 ms late; detection adds a frame or two
      }
    }
    gridFit = gridN ? hit / gridN : 0;
  }
  // key: Goertzel energy at every semitone from C2 to B6, folded to pitch classes
  const pc = new Float64Array(12), N = Math.min(x.length, sr * 30), step = 4096;
  for (let m = 36; m < 96; m++) {
    const f = 440 * Math.pow(2, (m - 69) / 12), w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w); let e = 0;
    for (let s0 = 0; s0 + step <= N; s0 += step) { let s1 = 0, s2 = 0; for (let i = s0; i < s0 + step; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; } e += s1 * s1 + s2 * s2 - c * s1 * s2; }
    pc[m % 12] += e;
  }
  const scale = o.scale || [2, 4, 5, 7, 9, 10, 0, 1];                 // D natural minor plus the leading tone C sharp
  let inS = 0, all = 0; for (let i = 0; i < 12; i++) { all += pc[i]; if (scale.includes(i)) inS += pc[i]; }
  return { onsetsPerSec: onsets / (x.length / sr), inKey: all > 0 ? inS / all : 0, beatFit, beatLag, gridFit, gridN };
}
