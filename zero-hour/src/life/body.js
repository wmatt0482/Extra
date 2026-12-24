// LIFE body builder. A resident is one skinned geometry: parametric body surfaces (torso, arms, legs, head) and
// garments made as offset layers over them, so clothes always fit and always follow the bones.
// Base figure: 1.75 m, feet on y = 0, facing -Z, right hand at +X, arms hanging down (bind pose).
// Around any limb, u = 0 is the back (+Z), 0.25 the right side (+X), 0.5 the front (-Z).
import * as THREE from 'three';
import { warpU, FACE_Y } from './cloth.js';

const TAU = Math.PI * 2;
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'lids', 'armL', 'foreL', 'handL', 'fingL', 'armR', 'foreR', 'handR', 'fingR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'prop'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
/** Joint positions in the bind pose (right side; mirror x for the left). */
export const JOINT = { hips: [0, 0.95, 0], spine: [0, 1.08, 0.01], chest: [0, 1.25, 0.012], neck: [0, 1.47, 0.012], head: [0, 1.545, 0.004], lids: [0, 1.657, -0.0735], arm: [0.176, 1.418, 0.008], fore: [0.200, 1.142, 0.014], hand: [0.216, 0.892, 0.002], fing: [0.219, 0.805, -0.002], leg: [0.088, 0.905, 0.01], shin: [0.085, 0.49, -0.004], foot: [0.085, 0.085, 0.02], prop: [0, 0, 0] };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, gs = (x, s) => Math.exp(-(x * x) / (2 * s * s));
/** Row of a table [[key, a, b, ...]] (keys ascending) at key k, Catmull-Rom between rows. */
function row(T, k, out) {
  const n = T.length; let i = 0; if (k <= T[0][0]) { for (let c = 1; c < T[0].length; c++) out[c - 1] = T[0][c]; return out; } if (k >= T[n - 1][0]) { for (let c = 1; c < T[0].length; c++) out[c - 1] = T[n - 1][c]; return out; }
  while (k > T[i + 1][0]) i++;
  const p1 = T[i], p2 = T[i + 1], p0 = T[i - 1] || p1, p3 = T[i + 2] || p2, h = p2[0] - p1[0], t = (k - p1[0]) / h, t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < p1.length; c++) { const m1 = p2[0] - p0[0] > 1e-6 ? ((p2[c] - p0[c]) / (p2[0] - p0[0])) * h : 0, m2 = p3[0] - p1[0] > 1e-6 ? ((p3[c] - p1[c]) / (p3[0] - p1[0])) * h : 0; out[c - 1] = (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * m2; }
  return out;
}
//            y      rx     front  back   exponent
const TORSO = [[0.48, 0.196, 0.142, 0.150, 2.1], [0.70, 0.180, 0.124, 0.140, 2.15], [0.86, 0.163, 0.104, 0.124, 2.3], [0.95, 0.162, 0.102, 0.120, 2.35], [1.03, 0.152, 0.102, 0.102, 2.4], [1.10, 0.147, 0.102, 0.090, 2.4], [1.18, 0.154, 0.107, 0.091, 2.45], [1.27, 0.168, 0.117, 0.101, 2.5], [1.34, 0.176, 0.113, 0.107, 2.5], [1.395, 0.172, 0.098, 0.102, 2.45], [1.432, 0.146, 0.078, 0.092, 2.3], [1.462, 0.104, 0.060, 0.079, 2.15], [1.488, 0.074, 0.055, 0.066, 2.0], [1.515, 0.064, 0.056, 0.060, 2.0], [1.56, 0.060, 0.057, 0.058, 2.0]];
//            s      radius (distance down the arm from the shoulder joint)
const ARM = [[-0.036, 0.004], [-0.031, 0.024], [-0.018, 0.043], [0.004, 0.055], [0.05, 0.058], [0.12, 0.053], [0.20, 0.047], [0.27, 0.044], [0.32, 0.0455], [0.39, 0.042], [0.47, 0.034], [0.53, 0.029]];
//            y     cx     cz      rx     rz
const LEG = [[0.05, 0.085, 0.022, 0.034, 0.040], [0.12, 0.085, 0.020, 0.036, 0.041], [0.22, 0.085, 0.018, 0.044, 0.049], [0.32, 0.085, 0.014, 0.053, 0.059], [0.40, 0.085, 0.006, 0.054, 0.058], [0.47, 0.085, -0.004, 0.053, 0.056], [0.54, 0.085, -0.008, 0.056, 0.060], [0.64, 0.086, -0.002, 0.065, 0.070], [0.76, 0.087, 0.004, 0.075, 0.083], [0.86, 0.086, 0.010, 0.082, 0.093], [0.95, 0.080, 0.012, 0.084, 0.098]];
//             y      rx     front  back   exponent (below the chin: neck and the space long hair hangs in)
const HEAD = [[1.523, 0.040, 0.050, 0.040, 2.0], [1.531, 0.049, 0.074, 0.050, 2.0], [1.543, 0.055, 0.0885, 0.058, 2.0], [1.562, 0.0615, 0.0925, 0.069, 2.05], [1.590, 0.0675, 0.0915, 0.083, 2.1], [1.615, 0.0715, 0.0900, 0.092, 2.15], [1.640, 0.0745, 0.0885, 0.0985, 2.2], [1.665, 0.0760, 0.0890, 0.1015, 2.2], [1.690, 0.0765, 0.0920, 0.1010, 2.2], [1.713, 0.0735, 0.0875, 0.0960, 2.15], [1.733, 0.0640, 0.0730, 0.0830, 2.1], [1.748, 0.0470, 0.0520, 0.0610, 2.05], [1.757, 0.0250, 0.0280, 0.0330, 2.0], [1.7595, 0.001, 0.001, 0.001, 2.0]];
const DRAPE = [[1.36, 0.125, 0.06, 0.128, 2.2], [1.42, 0.112, 0.06, 0.116, 2.2], [1.48, 0.088, 0.066, 0.096, 2.1], [1.53, 0.0755, 0.075, 0.084, 2.1], [1.57, 0.0720, 0.09, 0.084, 2.1], [1.62, 0.0735, 0.09, 0.093, 2.15]];
const SHOE = [[0, 0.006, 0.026, 0.080], [0.04, 0.025, 0.050, 0.075], [0.13, 0.0335, 0.076, 0.052], [0.27, 0.036, 0.088, 0.018], [0.43, 0.037, 0.073, -0.026], [0.58, 0.041, 0.055, -0.068], [0.74, 0.0455, 0.044, -0.112], [0.88, 0.041, 0.036, -0.152], [0.965, 0.026, 0.026, -0.177], [1, 0.005, 0.012, -0.186]];

const T5 = [0, 0, 0, 0, 0], T4 = [0, 0, 0, 0], T1 = [0], _uv = [0, 0];
const se = (c, n) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);

/** Collects one person's geometry. o: { atlas, lod (0 near, 1 far), shape } */
export class Body {
  constructor(atlas, lod, shape) {
    this.atlas = atlas; this.lod = lod; this.s = { shoulder: 1, chest: 1, waist: 1, hip: 1, belly: 0, bust: 0, limb: 1, jaw: 1, nose: 1, ...shape };
    this.P = []; this.U = []; this.C = []; this.J = []; this.W = []; this.I = []; this.N = [];
    this.o = { x: 0, y: 0, z: 0, u: null, v: null, k: 1, b: [0, 0, 0, 0], w: [1, 0, 0, 0] };
    this._col = new THREE.Color();
  }
  /** Segment count for a near-detail value at the current level of detail. */
  n(near, far) { return this.lod ? far ?? Math.max(3, Math.round(near * 0.5)) : near; }
  _w(a, wa, b = 0, wb = 0, c = 0, wc = 0) { const o = this.o; o.b[0] = a; o.w[0] = wa; o.b[1] = b; o.w[1] = wb; o.b[2] = c; o.w[2] = wc; o.b[3] = 0; o.w[3] = 0; }
  /**
   * Surface patch: fn(u, v, out) for u, v in 0..1 (seen from outside, u to the right, v up). out.x/y/z, optional
   * out.u/v cell coordinates, out.k shade, out.b/w bones. opt: { cell, color, closed (u wraps), flip }
   */
  grid(nu, nv, fn, { cell = 'plain', color = 0xffffff, closed = false, flip = false } = {}) {
    const base = this.P.length / 3, o = this.o, c = this._col.set(color), r0 = c.r, g0 = c.g, b0 = c.b, w = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      o.u = o.v = null; o.k = 1; fn(i / nu, j / nv, o);
      this.P.push(o.x, o.y, o.z); this.atlas.uv(cell, o.u ?? i / nu, o.v ?? 1 - j / nv, _uv); this.U.push(_uv[0], _uv[1]);
      this.C.push(r0 * o.k, g0 * o.k, b0 * o.k); this.J.push(o.b[0], o.b[1], o.b[2], o.b[3]);
      const t = o.w[0] + o.w[1] + o.w[2] + o.w[3] || 1; this.W.push(o.w[0] / t, o.w[1] / t, o.w[2] / t, o.w[3] / t); this.N.push(0, 0, 0);
    }
    const P = this.P, N = this.N;
    const tri = (a, b, d) => {
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], e1x = P[b * 3] - ax, e1y = P[b * 3 + 1] - ay, e1z = P[b * 3 + 2] - az, e2x = P[d * 3] - ax, e2y = P[d * 3 + 1] - ay, e2z = P[d * 3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; if (nx * nx + ny * ny + nz * nz < 1e-18) return;
      this.I.push(a, b, d); for (const q of [a, b, d]) { N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz; }
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * w + i, b = a + 1, d = a + w, e = d + 1; if (flip) { tri(a, e, b); tri(a, d, e); } else { tri(a, b, e); tri(a, e, d); } }
    if (closed) for (let j = 0; j <= nv; j++) { const a = (base + j * w) * 3, b = a + nu * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
    for (let i = base * 3; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return this;
  }

  // ---- body surfaces (each writes position, bones and a soft occlusion shade into out) -----------------------
  /** Torso, skirt space and neck base at turn u and height y, pushed out by off metres. */
  torso(u, y, off, out) {
    const s = this.s, r = row(TORSO, y, T5), a = u * TAU, sn = Math.sin(a), cs = Math.cos(a), f = Math.max(0, -cs);
    let rx = r[0], zf = r[1], zb = r[2];
    rx *= 1 + (s.waist - 1) * gs(y - 1.09, 0.09) + (s.hip - 1) * gs(y - 0.88, 0.13) + (s.chest - 1) * gs(y - 1.28, 0.1) * 0.7 + (s.shoulder - 1) * gs(y - 1.38, 0.06);
    zf *= 1 + (s.chest - 1) * gs(y - 1.28, 0.12) + (s.waist - 1) * 0.6 * gs(y - 1.09, 0.1); zb *= 1 + (s.chest - 1) * gs(y - 1.3, 0.12) + (s.hip - 1) * gs(y - 0.9, 0.09);
    zf += s.belly * gs(y - 1.07, 0.085) * (0.35 + 0.65 * f) + s.bust * gs(y - 1.285, 0.05) * Math.pow(f, 1.5); rx += s.belly * 0.5 * gs(y - 1.07, 0.1);
    const n = r[3], kx = se(sn, n), kz = se(cs, n);
    out.x = kx * (rx + off); out.z = 0.012 + (cs < 0 ? kz * (zf + off) : kz * (zb + off)); out.y = y;
    const sx = out.x, side = sx >= 0;
    if (y < 0.93) { const w = 0.62 * ss(0.94, 0.62, y), k = 0.5 + 0.5 * clamp(sx / 0.09, -1, 1); this._w(B.hips, 1 - w, B.legR, w * k, B.legL, w * (1 - k)); }
    else if (y < 1.0) this._w(B.hips, 1);
    else if (y < 1.13) { const w = ss(1.0, 1.13, y); this._w(B.hips, 1 - w, B.spine, w); }
    else if (y < 1.29) { const w = ss(1.13, 1.29, y); this._w(B.spine, 1 - w, B.chest, w); }
    else { const w = ss(1.455, 1.55, y), q = 0.32 * ss(0.10, 0.17, Math.abs(sx)) * ss(1.24, 1.36, y) * (1 - w); this._w(B.chest, 1 - w - q, B.neck, w, side ? B.armR : B.armL, q); }
    out.k = 1 - 0.34 * gs(Math.abs(sx) - 0.17, 0.03) * gs(y - 1.28, 0.08) - 0.16 * ss(1.44, 1.52, y);
  }
  /** Arm at side (+1 right, -1 left), turn u and distance s below the shoulder. */
  arm(side, u, s, off, out) {
    const a = u * TAU, r = row(ARM, s, T1)[0] * (0.45 + 0.55 * this.s.limb) + off * ss(-0.05, 0.03, s), t = clamp(s, -1, 0.53);
    const A = JOINT.arm, E = JOINT.fore, H = JOINT.hand, k = t < 0.277 ? t / 0.277 : 1, m = t < 0.277 ? 0 : (t - 0.277) / 0.253, wide = (this.s.shoulder - 1) * 0.16;
    const cx = m ? E[0] + (H[0] - E[0]) * m : A[0] + (E[0] - A[0]) * Math.max(-0.1, k), cz = m ? E[2] + (H[2] - E[2]) * m : A[2] + (E[2] - A[2]) * k;
    out.x = side * (cx + wide - (s < 0.05 ? (0.05 - s) * (0.05 - s) * 4.6 : 0) + side * Math.sin(a) * r * 0.94); out.z = cz + Math.cos(a) * r * 1.06; out.y = A[1] - s;
    const [bA, bF, bH] = side > 0 ? [B.armR, B.foreR, B.handR] : [B.armL, B.foreL, B.handL];
    if (s < 0.06) { const w = 0.35 + 0.65 * ss(-0.03, 0.06, s); this._w(bA, w, B.chest, 1 - w); } else if (s < 0.35) { const w = ss(0.215, 0.335, s); this._w(bA, 1 - w, bF, w); } else { const w = 0.5 * ss(0.49, 0.54, s); this._w(bF, 1 - w, bH, w); }
    const inner = Math.max(0, -Math.sin(a) * side); out.k = 1 - 0.36 * inner * ss(0.32, 0.02, s) * ss(-0.05, 0.02, s) - 0.1 * inner;
  }
  /** Leg at side, turn u and height y. */
  leg(side, u, y, off, out) {
    const r = row(LEG, y, T4), a = u * TAU, l = 0.5 + 0.5 * this.s.limb, hip = 1 + (this.s.hip - 1) * ss(0.6, 0.9, y);
    out.x = side * (r[0] * hip) + Math.sin(a) * (r[2] * l * hip + off); out.z = r[1] + Math.cos(a) * (r[3] * l * hip + off); out.y = y;
    const [bT, bS, bF] = side > 0 ? [B.legR, B.shinR, B.footR] : [B.legL, B.shinL, B.footL];
    if (y > 0.82) { const w = ss(0.985, 0.85, y); this._w(bT, w, B.hips, 1 - w); } else if (y > 0.57) this._w(bT, 1); else if (y > 0.41) { const w = ss(0.57, 0.42, y); this._w(bT, 1 - w, bS, w); } else { const w = 0.4 * ss(0.12, 0.05, y); this._w(bS, 1 - w, bF, w); }
    out.k = 1 - 0.4 * Math.max(0, -Math.sin(a) * side) * ss(0.62, 0.88, y);
  }
  /** Head surface at turn u and height y, offset off along the ring. Features only when face is true. */
  skull(u, y, off, out, face = false) {
    const s = this.s, r = this.drape && y < 1.62 && !face ? row(DRAPE, y, T5) : row(HEAD, y, T5), a = u * TAU, sn = Math.sin(a), cs = Math.cos(a), n = r[3], jaw = 1 + (s.jaw - 1) * ss(1.63, 1.55, y);
    let rx = r[0] * jaw + off, zf = r[1] + off, zb = r[2] + off; const top = ss(1.70, 1.76, y);
    out.x = se(sn, n) * rx; out.z = cs < 0 ? se(cs, n) * zf : se(cs, n) * zb; out.y = y + off * top * 0.9; out.k = 1;
    if (face && cs < 0) {
      const x = out.x, ax = Math.abs(x); let d = 0;
      const nose = ss(1.6105, 1.6245, y) * (1 - ss(1.6235, 1.679, y)); d += s.nose * 0.0215 * nose * gs(x, 0.0062 + 0.0045 * ss(1.65, 1.62, y)); d += s.nose * 0.0062 * gs(ax - 0.0105, 0.0042) * gs(y - 1.6185, 0.0055);   // nose, wings
      d -= 0.0082 * gs(ax - 0.031, 0.0125) * gs(y - 1.657, 0.0095); d += 0.0034 * gs(ax - 0.028, 0.017) * gs(y - 1.6785, 0.006); d += 0.0024 * gs(ax - 0.04, 0.013) * gs(y - 1.632, 0.012);        // sockets, brow, cheekbones
      d += 0.0044 * gs(x, 0.0155) * (gs(y - 1.5965, 0.0036) + 0.95 * gs(y - 1.5845, 0.0042)); d -= 0.0024 * gs(x, 0.013) * gs(y - 1.5735, 0.0045); d += 0.0056 * gs(x, 0.0145) * gs(y - 1.5535, 0.009);   // lips, chin
      out.z -= d;
    }
    const low = ss(1.55, 1.40, y); if (y < 1.55 && !face) this._w(B.head, 1 - low, B.neck, low * 0.4, B.chest, low * 0.6); else this._w(B.head, 1);
    out.k *= 1 - 0.3 * ss(1.56, 1.525, y);
  }

  // ---- pieces ------------------------------------------------------------------------------------------------
  /** Garment over the torso from height y0 up to y1. opt: { cell, color, off, u0, u1, drape (hem flare), rows, nu, shade } */
  wrap(y0, y1, opt) {
    const { off = 0.012, u0 = 0, u1 = 1, drape = 0, cell, color, seed = 0, wob = 0.0035, tuck = 0, v0 = 0, v1 = 1, inner = 0 } = opt, closed = u1 - u0 > 0.999, nu = opt.nu ?? this.n(Math.max(4, Math.round(22 * (u1 - u0))), Math.max(3, Math.round(10 * (u1 - u0)))), nv = opt.rows ?? this.n(Math.max(2, Math.round((y1 - y0) * 26)), Math.max(2, Math.round((y1 - y0) * 12)));
    const fn = (u, v, o) => {
      const uu = u0 + (u1 - u0) * u, y = y0 + (y1 - y0) * v, e = closed ? 1 : Math.min(1, Math.min(u, 1 - u) * 8);
      let q = off + drape * Math.pow(1 - v, 2) + wob * (Math.sin(uu * TAU * 3 + seed + y * 21) * 0.6 + Math.sin(uu * TAU * 5 - seed * 2 + y * 37) * 0.4) * ss(1.44, 1.3, y);
      if (tuck) q -= tuck * ss(0.12, 0, v);
      this.torso(uu, y, q * (0.55 + 0.45 * e), o); if (opt.lift) o.y += opt.lift(uu, v); o.u = opt.uvAbs ? uu : u; o.v = v0 + (1 - v) * (v1 - v0); o.k *= (opt.shade ?? 1);
    };
    this.grid(nu, nv, fn, { cell, color, closed });
    if (inner && !this.lod) this.grid(nu, 1, (u, v, o) => { const uu = u0 + (u1 - u0) * u, y = y0 + 0.004 + v * 0.05; this.torso(uu, y, off + drape * (1 - v) - 0.006, o); o.k = 0.32; }, { cell: 'plain', color, closed, flip: true });
    return this;
  }
  /** Sleeve from the shoulder cap to distance s1. */
  sleeve(side, s1, { cell = 'sleeve', color, off = 0.012, cuff = 0, seed = 0, bunch = 0.004, s0 = -0.036 } = {}) {
    const nv = this.n(Math.max(5, Math.round((s1 - s0) * 28)), Math.max(4, Math.round((s1 - s0) * 11)));
    this.grid(this.n(12, 6), nv, (u, v, o) => {
      const s = s1 + (s0 - s1) * v, f = Math.sin(s * 95 + seed + Math.sin(u * TAU) * 1.7) * bunch * (ss(0.17, 0.27, s) * (1 - ss(0.3, 0.4, s)) + ss(s1 - 0.12, s1 - 0.02, s)) + cuff * ss(s1 - 0.03, s1, s);
      this.arm(side, side > 0 ? u : 1 - u, s, off * (1 + 0.25 * ss(0.1, 0.4, s)) + f, o); o.u = u; o.v = clamp((s + 0.06) / 0.59, 0, 1);
    }, { cell, color, closed: true, flip: side < 0 });
    if (!this.lod) this.grid(10, 1, (u, v, o) => { this.arm(side, side > 0 ? u : 1 - u, s1 - 0.012 * v, off * 0.9 + cuff - 0.03 * (1 - v) * 0.6, o); o.k = 0.35; }, { cell: 'plain', color, closed: true, flip: side < 0 });   // inside of the cuff
    return this;
  }
  /** Bare forearm (rolled sleeves) or whole arm. */
  skinArm(side, s0, color) { return this.grid(this.n(10, 5), this.n(6, 3), (u, v, o) => { const s = 0.535 + (s0 - 0.535) * v; this.arm(side, side > 0 ? u : 1 - u, s, 0.0005, o); }, { cell: 'skin', color, closed: true, flip: side < 0 }); }
  /** Trousers. fit: extra radius at the thigh and the hem. y0: hem height */
  trousers({ cell = 'jeans', color, thigh = 0.008, hem = 0.018, y0 = 0.055, seed = 0, stack = 0.006, top = 1.02 } = {}) {
    for (const side of [-1, 1]) {
      this.grid(this.n(14, 7), this.n(17, 7), (u, v, o) => {
        const y = y0 + (0.955 - y0) * v, low = ss(0.5, 0.1, y), f = stack * (Math.sin(y * 150 + seed + side + Math.sin(u * TAU + seed) * 1.6) * ss(0.24, 0.1, y) + 0.7 * Math.sin(y * 105 + seed * 2 + Math.cos(u * TAU) * 2) * gs(y - 0.5, 0.055));
        this.leg(side, u, y, thigh + (hem - thigh) * low + f, o); o.v = (1.02 - y) / (1.02 - y0); if (side < 0) o.u = 1 - u;
      }, { cell, color, closed: true });
      if (!this.lod) this.grid(12, 1, (u, v, o) => { this.leg(side, u, y0 + 0.012 * v, hem - 0.016 * (1 - v), o); o.k = 0.3; }, { cell: 'plain', color, closed: true });
    }
    // seat: closes the two legs under the jacket
    this.grid(this.n(18, 9), this.n(7, 4), (u, v, o) => { const y = 0.835 + (top - 0.835) * v, q = Math.sqrt(clamp(v / 0.42, 0, 1)); this.torso(u, Math.max(0.87, y), 0.006, o); o.y = y; o.x *= 0.25 + 0.75 * q; o.z = 0.012 + (o.z - 0.012) * (0.3 + 0.7 * q); this._w(B.hips, 1); o.v = (1 - v) * 0.17; o.k = 0.72 + 0.28 * q; }, { cell, color, closed: true });
    return this;
  }
  /** Bare or stockinged legs under a skirt or shorts. */
  legs(color, y0 = 0.06, cell = 'skin') { for (const side of [-1, 1]) this.grid(this.n(11, 6), this.n(12, 6), (u, v, o) => this.leg(side, u, y0 + (0.92 - y0) * v, 0.001, o), { cell, color, closed: true }); return this; }
  shoes(color, sole = '#d9d5cc', { boot = 0, cell = 'shoe' } = {}) {
    for (const side of [-1, 1]) {
      const bone = side > 0 ? B.footR : B.footL;
      this.grid(this.n(14, 7), this.n(11, 5), (u, v, o) => {
        const r = row(SHOE, v, T4), a = u * TAU, up = -Math.cos(a), h = r[1] * (1 + boot * 0.5 * ss(0.4, 0.15, v));
        o.x = side * (0.085 + 0.004 * v) + Math.sin(a) * r[0] * (1 + 0.1 * Math.max(0, -up)); o.y = 0.018 + (up > 0 ? Math.pow(up, 0.75) * h : up * 0.006); o.z = r[2]; o.v = v; o.k = up < 0.1 ? 0.6 : 1; this._w(bone, 1);
      }, { cell, color, closed: true, flip: true });
      const ns = this.n(9, 5); this.grid(ns * 2, 1, (u, v, o) => {
        const q = u * 2, back = q > 1, t = back ? 2 - q : q, r = row(SHOE, 0.02 + t * 0.965, T4), w = Math.max(0.01, r[0]) * 1.09 + 0.002; o.x = side * (0.085 + 0.004 * t) + (back ? -w : w); o.z = r[2] * 1.02; o.y = 0.026 * v + 0.0006; this._w(bone, 1); o.k = 0.7 + 0.3 * v;
      }, { cell: 'plain', color: sole, closed: false });
    }
    return this;
  }
  /** Both hands. grip shapes come from the finger bones. */
  hands(color, glove = 0) {
    for (const side of [-1, 1]) {
      const W0 = JOINT.hand, hb = side > 0 ? B.handR : B.handL, fb = side > 0 ? B.fingR : B.fingL, x0 = side * (W0[0] + (this.s.shoulder - 1) * 0.16), y0 = W0[1], z0 = W0[2], cell = glove ? 'leather' : 'skin', k = 1 + glove * 0.12;
      const cap = (n, m, P0, P1, r0, r1, flat, w, q = 1) => this.grid(n, m, (u, v, o) => { const t = 1 - v, a = u * TAU, r = (r0 + (r1 - r0) * t) * (t > 0.8 ? Math.sqrt(1 - Math.pow((t - 0.8) / 0.2, 2) * 0.96) : 1) * k; o.x = P0[0] + (P1[0] - P0[0]) * t + side * Math.sin(a) * r * flat; o.y = P0[1] + (P1[1] - P0[1]) * t; o.z = P0[2] + (P1[2] - P0[2]) * t + Math.cos(a) * r; o.k = q; if (w === 2) { const e = ss(0.35, 0.05, t); this._w(fb, 1 - e, hb, e); } else this._w(hb, 1); }, { cell, color, closed: true, flip: side < 0 });
      cap(this.n(9, 5), this.n(5, 3), [x0, y0 + 0.012, z0], [x0 + side * 0.004, y0 - 0.098, z0 - 0.005], 0.0285, 0.0405, 0.42, 1);                                                  // palm
      cap(this.n(7, 4), this.n(4, 2), [x0 - side * 0.002, y0 - 0.018, z0 - 0.022], [x0 - side * 0.016, y0 - 0.082, z0 - 0.056], 0.0125, 0.0088, 0.95, 1);                              // thumb
      if (this.lod) cap(5, 2, [x0 + side * 0.004, y0 - 0.075, z0 - 0.005], [x0 - side * 0.006, y0 - 0.172, z0 - 0.003], 0.037, 0.026, 0.32, 2, 0.92);
      else for (let f = 0; f < 4; f++) { const zf = z0 - 0.0335 + f * 0.0188, L = [0.07, 0.079, 0.075, 0.058][f]; cap(6, 3, [x0 + side * 0.004, y0 - 0.082, zf], [x0 - side * 0.008, y0 - 0.092 - L, zf + (f - 1.5) * 0.0015], 0.0094, 0.0073, 0.94, 2, 0.94); }
    }
    return this;
  }
  neck(color) { return this.grid(this.n(12, 6), this.n(3, 2), (u, v, o) => { this.torso(u, 1.45 + 0.115 * v, 0, o); const w = ss(0.35, 1, v); if (v > 0.35) this._w(B.neck, 1 - w, B.head, w); o.k = 1 - 0.38 * v; }, { cell: 'skin', color, closed: true }); }
  /** Head with face, eyes, lids and ears. */
  head(skin, faceCell = 'face0') {
    const ys = this.lod ? [1.523, 1.545, 1.575, 1.592, 1.612, 1.622, 1.645, 1.665, 1.69, 1.72, 1.745, 1.7595] : [1.523, 1.53, 1.54, 1.5505, 1.561, 1.5715, 1.5795, 1.5855, 1.5905, 1.5965, 1.603, 1.6095, 1.6155, 1.6215, 1.6285, 1.637, 1.6455, 1.6535, 1.661, 1.6685, 1.6765, 1.686, 1.7, 1.717, 1.734, 1.748, 1.7565, 1.7595], nv = ys.length - 1;
    this.grid(this.n(34, 16), nv, (u, v, o) => { const y = ys[Math.round(v * nv)]; this.skull(warpU(u), y, 0, o, true); o.v = 1 - (y - FACE_Y[0]) / (FACE_Y[1] - FACE_Y[0]); }, { cell: faceCell, color: skin, closed: true });
    for (const side of [-1, 1]) {
      const ex = side * 0.031, ey = 1.657, ez = JOINT.lids[2], R = 0.0128;
      const patch = (nu, nv2, r, a0, a1, b0, b1, bone, opt) => this.grid(nu, nv2, (u, v, o) => { const a = a0 + (a1 - a0) * u, b = b0 + (b1 - b0) * v; o.x = ex - Math.sin(a) * Math.cos(b) * r; o.y = ey + Math.sin(b) * r; o.z = ez - Math.cos(a) * Math.cos(b) * r * 0.92; o.u = 0.5 + Math.sin(a) * Math.cos(b) * 0.62; o.v = 0.5 - Math.sin(b) * 0.62; this._w(bone, 1); o.k = opt.k ?? 1; }, opt);
      patch(this.n(8, 4), this.n(6, 3), R, -1.15, 1.15, -0.95, 0.95, B.head, { cell: 'eye' });
      patch(this.n(8, 4), this.n(4, 2), R * 1.09, -1.3, 1.3, 0.34, 1.5, B.lids, { cell: 'skin', color: skin, k: 0.8 });
      if (!this.lod) patch(8, 2, R * 1.05, -1.25, 1.25, -1.3, -0.52, B.head, { cell: 'skin', color: skin, k: 0.86 });
      // ear: a tilted flat shell with a dark hollow
      this.grid(this.n(8, 5), this.n(6, 3), (u, v, o) => { const a = u * TAU, b = (v - 0.5) * Math.PI, w = Math.cos(b); const lx = Math.sin(a) * w * 0.0085, lz = Math.cos(a) * w * 0.0175, ly = Math.sin(b) * 0.0305 * (1 - 0.12 * Math.sin(b)); o.x = side * 0.0775 + lx + side * 0.004 * (lz > 0 ? lz / 0.0175 : 0); o.y = 1.641 + ly; o.z = 0.012 + lz + ly * 0.22; this._w(B.head, 1); o.k = lx * side > 0.0045 && w > 0.75 ? 0.62 : 0.95; }, { cell: 'skin', color: skin, closed: true });
    }
    return this;
  }
  /**
   * Hair or a hat: a shell over the skull from a lower edge up to the crown.
   * edge(deg) -> lower height at |angle from the face|, thick(deg, y) -> metres. opt: { cell, color, noise, seed, brim }
   */
  shell(edge, thick, { cell = 'hair', color, seed = 0, noise = 0, nu, nv, rootIn = 0.004, top = 1.7595, repeat = 1, drape = false, rise = 0.12, ragged = 0 } = {}) {
    this.drape = drape;                                  // long hair hangs clear of the neck instead of following it
    this.grid(nu ?? this.n(26, 13), nv ?? this.n(11, 6), (u, v, o) => {
      const d = Math.abs(u - 0.5) * 360, y0 = edge(d) + ragged * (Math.sin(u * TAU * 21 + seed) + 0.7 * Math.sin(u * TAU * 13 + seed * 2.2)), t = 1 - Math.pow(1 - v, 1.25), y = y0 + (top - y0) * t; let k = thick(d, y) * ss(-0.02, rise, v);
      if (noise) k += noise * (Math.sin(u * TAU * 9 + seed + v * 7) * Math.sin(v * 17 + seed * 1.7 + u * 11) * 0.6 + 0.4 * Math.sin(u * TAU * 17 + v * 29 + seed)) * ss(0, 0.2, v) * ss(1, 0.85, v);
      this.skull(u, y, k - (v === 0 ? rootIn : 0), o); o.k *= 0.72 + 0.28 * ss(0, 0.3, v); o.u = (u * repeat) % 1.0001; o.v = 1 - v;
    }, { cell, color, closed: true });
    this.drape = false; return this;
  }
  /** Superellipsoid lump. p centre, r half sizes, e squareness (2 = ellipsoid, 6 = soft box). */
  lump(p, r, { e = 2, cell = 'plain', color, bone = B.head, w = null, k = 1, nu, nv, rot = 0, noise = 0 } = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return this.grid(nu ?? this.n(12, 7), nv ?? this.n(8, 4), (u, v, o) => { const a = u * TAU, b = (v - 0.5) * Math.PI, c = se(Math.cos(b), e), n = 1 + noise * Math.sin(u * TAU * 5 + v * 13) * Math.cos(b); const x = se(Math.sin(a), e) * c * r[0] * n, y = se(Math.sin(b), e) * r[1], z = se(Math.cos(a), e) * c * r[2] * n; o.x = p[0] + x; o.y = p[1] + y * cr - z * sr; o.z = p[2] + y * sr + z * cr; if (w) this._w(...w); else this._w(bone, 1); o.k = k; }, { cell, color, closed: true });
  }
  /** Round bar from a to b. */
  bar(a, b, r0, r1, { cell = 'plain', color, bone = B.prop, seg, w = null } = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize(); const s = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(d, s).normalize(), Z = new THREE.Vector3().crossVectors(X, d);
    return this.grid(seg ?? this.n(7, 4), 1, (u, v, o) => { const an = u * TAU, r = r0 + (r1 - r0) * v, sx = Math.sin(an) * r, cz = Math.cos(an) * r; o.x = a[0] + d.x * L * v + X.x * sx + Z.x * cz; o.y = a[1] + d.y * L * v + X.y * sx + Z.y * cz; o.z = a[2] + d.z * L * v + X.z * sx + Z.z * cz; if (w) this._w(...w); else this._w(bone, 1); }, { cell, color, closed: true });
  }
  /** Strap lying on the torso along a path of [u, y] points. */
  strap(path, width, { off = 0.016, cell = 'plain', color, n } = {}) {
    const m = path.length - 1, at = (t, o) => { const q = Math.min(m - 1e-6, t * m), i = q | 0, f = q - i, a = path[i], b = path[i + 1]; o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; return o; }, A = [0, 0], D = [0, 0], q1 = { b: this.o.b, w: this.o.w }, q2 = { b: this.o.b, w: this.o.w };
    return this.grid(1, n ?? this.n(m * 3, m), (u, v, o) => { at(v, A); at(Math.min(1, v + 0.02), D); this.torso(A[0], A[1], off, q1); this.torso(D[0], D[1] + (v >= 0.98 ? 0.01 : 0), off, q2); const dx = q2.x - q1.x, dy = q2.y - q1.y, dz = q2.z - q1.z, nx = q1.x, nz = q1.z - 0.012, ny = 0.05; let sx = dy * nz - dz * ny, sy = dz * nx - dx * nz, sz = dx * ny - dy * nx; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l; this.torso(A[0], A[1], off, o); const h = (u - 0.5) * width; o.x += sx * h; o.y += sy * h; o.z += sz * h; }, { cell, color });
  }
  /** Fold of cloth around the neck: collar stand, hood, scarf. r(d) ring radius by angle from the front, 0 = none. */
  roll(y, R, thick, { cell = 'knit', color, gap = 0, lift = 0, chest = 0.7, back = 0 } = {}) {
    return this.grid(this.n(18, 9), this.n(6, 4), (u, v, o) => {
      const uu = 0.5 + gap + (1 - 2 * gap) * u, a = uu * TAU, b = v * TAU, rear = 0.5 + 0.5 * Math.cos(a), r = thick * (0.5 + 0.5 * (1 - rear) * (gap ? 0.6 : 1) + rear * 0.5 * (1 + back)), e = gap ? Math.min(1, Math.min(u, 1 - u) * 6) : 1, cy = y + lift * rear;
      const rad = Math.cos(b) * r * (0.4 + 0.6 * e), up = Math.sin(b) * r * (0.4 + 0.6 * e); o.x = Math.sin(a) * (R[0] + rad); o.z = 0.012 + Math.cos(a) * ((Math.cos(a) < 0 ? R[1] : R[2]) + rad); o.y = cy + up; this._w(B.chest, chest, B.neck, 1 - chest); o.k = up < 0 ? 0.75 : 1;
    }, { cell, color, closed: gap === 0 });
  }
  /** Finished geometry. */
  build() {
    const g = new THREE.BufferGeometry(), n = this.P.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.J), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.W, 4)); g.setIndex(n > 65535 ? this.I : new THREE.BufferAttribute(new Uint16Array(this.I), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.9, 0, -0.9), new THREE.Vector3(0.9, 2.1, 0.9));
    return g;
  }
}
