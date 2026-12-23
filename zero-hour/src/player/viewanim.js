// Animation data and small maths for the first-person rig: springs, keyframe tracks and the three reload
// choreographies (cell under the receiver, cell in an open top bay, break-open breech).

export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A damped spring toward zero. kick() adds velocity; step() integrates. */
export class Spring {
  constructor(k = 220, c = 22) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
  kick(v) { this.v += v; }
  step(dt) {
    let n = Math.max(1, Math.ceil(dt / 0.012)); const h = dt / n;
    while (n-- > 0) { this.v += (-this.k * this.x - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  reset() { this.x = this.v = 0; }
}

/**
 * Sample a numeric track: keys [[t, a, b, ...], ...] sorted by t, eased between neighbours.
 * @param {number[][]} keys @param {number} t @param {number[]} out
 */
export function track(keys, t, out) {
  const n = keys.length; let i = 0;
  while (i < n - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[Math.min(i + 1, n - 1)], span = b[0] - a[0], k = span > 0 ? smooth((t - a[0]) / span) : 1;
  for (let j = 1; j < a.length; j++) out[j - 1] = a[j] + (b[j] - a[j]) * k;
  return out;
}
/** Index of the key at or before t and the eased blend to the next one, for pose tracks. */
export function segment(keys, t, out) {
  const n = keys.length; let i = 0;
  while (i < n - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, n - 1)], span = b.t - a.t;
  out.a = a; out.b = b; out.k = span > 0 ? smooth((t - a.t) / span) : 1;
  return out;
}

/**
 * Reload choreographies, keyed by weapon `reloadStyle`. Times are fractions of the reload.
 *   gun:  [t, x, y, z, rx, ry, rz]   extra pose of the weapon in view space
 *   cell: [t, x, y, z, rz, show]     offset of the cell from its seat, in its parent's space
 *   hand: { t, at }                  left hand: 'grip', 'rest' (out of view) or 'cell' (holding the cell)
 *   part: [t, v]                     slide travel (top), hinge opening (break), 0 to 1
 */
export const RELOADS = {
  under: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.035, 0.035, 0.03, 0.3, 0.1, -0.42], [0.3, -0.04, 0.03, 0.03, 0.34, 0.12, -0.46], [0.62, -0.04, 0.036, 0.03, 0.32, 0.1, -0.44], [0.72, -0.04, 0.048, 0.03, 0.36, 0.1, -0.42], [0.8, -0.035, 0.03, 0.03, 0.28, 0.08, -0.36], [1, 0, 0, 0, 0, 0, 0]],
    cell: [[0, 0, 0, 0, 0, 1], [0.16, 0, 0, 0, 0, 1], [0.3, -0.012, -0.11, 0, 0.25, 1], [0.4, -0.05, -0.32, 0, 0.6, 1], [0.41, -0.05, -0.32, 0, 0.6, 0], [0.47, -0.03, -0.3, 0, 0.3, 1], [0.62, -0.006, -0.085, 0, 0.1, 1], [0.72, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    hand: [{ t: 0, at: 'grip' }, { t: 0.05, at: 'grip' }, { t: 0.17, at: 'cell' }, { t: 0.76, at: 'cell' }, { t: 0.92, at: 'grip' }, { t: 1, at: 'grip' }],
    part: [[0, 0], [1, 0]],
  },
  top: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.05, 0.05, 0.02, 0.2, 0.22, 0.5], [0.66, -0.05, 0.05, 0.02, 0.2, 0.22, 0.5], [0.71, -0.05, 0.038, 0.02, 0.14, 0.22, 0.5], [0.8, -0.045, 0.05, 0.02, 0.2, 0.2, 0.42], [1, 0, 0, 0, 0, 0, 0]],
    cell: [[0, 0, 0, 0, 0, 1], [0.12, 0, 0, 0, 0, 1], [0.2, -0.012, 0.03, 0, 0.5, 1], [0.34, -0.09, 0.05, -0.05, 2.2, 1], [0.36, -0.09, 0.05, -0.05, 2.2, 0], [0.4, 0.0, 0.12, -0.06, 0, 1], [0.58, 0, 0.045, 0, 0, 1], [0.68, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    hand: [{ t: 0, at: 'rest' }, { t: 0.26, at: 'rest' }, { t: 0.42, at: 'cell' }, { t: 0.72, at: 'cell' }, { t: 0.9, at: 'rest' }, { t: 1, at: 'rest' }],
    part: [[0, 0], [0.1, 0], [0.16, 1], [0.74, 1], [0.8, 0], [1, 0]],
  },
  break: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.1, -0.02, 0.03, 0.03, 0.16, 0.14, 0.3], [0.8, -0.02, 0.035, 0.03, 0.18, 0.14, 0.32], [0.87, -0.02, 0.05, 0.03, 0.26, 0.12, 0.26], [1, 0, 0, 0, 0, 0, 0]],
    cell: [[0, 0, 0, 0, 0, 1], [0.2, 0, 0, 0, 0, 1], [0.32, -0.1, 0.004, 0, 0, 1], [0.42, -0.2, 0.06, 0, 0.5, 1], [0.43, -0.2, 0.06, 0, 0.5, 0], [0.5, -0.2, 0.05, 0, 0, 1], [0.62, -0.1, 0.004, 0, 0, 1], [0.72, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    hand: [{ t: 0, at: 'grip' }, { t: 0.1, at: 'grip' }, { t: 0.22, at: 'cell' }, { t: 0.74, at: 'cell' }, { t: 0.84, at: 'grip' }, { t: 1, at: 'grip' }],
    part: [[0, 0], [0.06, 0], [0.16, 1], [0.78, 1], [0.86, 0], [1, 0]],
  },
};
