// Small deterministic noise helpers for the generated textures (decals, hazard stripes, water, dirt masks).
export const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));

/** Tileable value noise: returns f(u, v) in 0..1 with `period` lattice cells across the 0..1 square. */
export function valueNoise(seed, period) {
  const r = rng(seed), g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (u, v) => {
    const x = u * period, y = v * period, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (ix, iy) => g[(((iy % period) + period) % period) * period + (((ix % period) + period) % period)];
    return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
  };
}
/** Tileable fractal noise, 0..1. basePeriod cells at the first octave, doubling each octave. */
export function fbm(seed, basePeriod = 4, octaves = 5, gain = 0.5) {
  const layers = []; let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) { layers.push([valueNoise(seed + o * 101, basePeriod << o), amp]); total += amp; amp *= gain; }
  return (u, v) => { let s = 0; for (const [n, a] of layers) s += n(u, v) * a; return s / total; };
}
/** Height field (Float32Array, any range) -> tangent-space normal map (RGB bytes, OpenGL +Y). wrap = tileable. */
export function heightToNormal(h, w, hgt, strength, wrap = true) {
  const out = Buffer.alloc(w * hgt * 3);
  const at = (x, y) => (wrap ? h[((y + hgt) % hgt) * w + ((x + w) % w)] : h[clamp(y, 0, hgt - 1) * w + clamp(x, 0, w - 1)]);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), o = (y * w + x) * 3;
    out[o] = Math.round((-dx / l * 0.5 + 0.5) * 255); out[o + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); out[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
  }
  return out;
}
/** Separable box blur on a Float32Array (radius in pixels, `passes` passes approximate a gaussian). */
export function blur(src, w, h, radius, passes = 2, wrap = false) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  const idx = (v, n) => (wrap ? ((v % n) + n) % n : clamp(v, 0, n - 1));
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let k = -radius; k <= radius; k++) s += a[y * w + idx(k, w)]; for (let x = 0; x < w; x++) { b[y * w + x] = s / (2 * radius + 1); s += a[y * w + idx(x + radius + 1, w)] - a[y * w + idx(x - radius, w)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let k = -radius; k <= radius; k++) s += b[idx(k, h) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * radius + 1); s += b[idx(y + radius + 1, h) * w + x] - b[idx(y - radius, h) * w + x]; } }
  }
  return a;
}
