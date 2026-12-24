// LIFE movement: every pose a resident can take, as functions of time, and the solver that turns a pose into
// bones. Feet are placed on the ground and the legs solved to reach them, so nobody skates; hands are placed
// the same way, so a broom, a box, a counter or a railing is really held.
//
// Pose vector (Float32Array of N). Metres in the 1.75 m base figure, radians; pitch + = forward, yaw + = left,
// roll + = towards the left. Hand x is measured outwards from the shoulder, so one number suits both sides.
import * as THREE from 'three';
import { B, JOINT, BONES } from './body.js';

export const HIP = 0, HROT = 3, SPINE = 6, CHEST = 9, HEAD = 12, FL = 15, FR = 20, HL = 25, HR = 36, PROP = 47, N = 55;
// foot block: x, y, z (ankle), pitch, yaw.  hand block: x, y, z, pole x, y, z, twist, bend, side, curl, root weight
// (root weight 1: x, y, z are root space and x is signed).  prop block: x, y, z, pitch, yaw, roll, scale, hand (1 = follows the right hand)
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
/** Slow wander in -1..1, different for every seed. */
const drift = (t, s) => 0.5 * S(t * 0.61 + s) + 0.3 * S(t * 0.37 + s * 2.3) + 0.2 * S(t * 1.13 + s * 4.1);

const hand = (p, h, x, y, z, px = 0.35, py = -0.25, pz = 1, twist = 0, curl = 0.35, bend = 0, side = 0, root = 0) => { p[h] = x; p[h + 1] = y; p[h + 2] = z; p[h + 3] = px; p[h + 4] = py; p[h + 5] = pz; p[h + 6] = twist; p[h + 7] = bend; p[h + 8] = side; p[h + 9] = curl; p[h + 10] = root; };
const foot = (p, f, x, y, z, pitch = 0, yaw = 0) => { p[f] = x; p[f + 1] = y; p[f + 2] = z; p[f + 3] = pitch; p[f + 4] = yaw; };
const prop = (p, x, y, z, pitch, yaw, roll, held = 0) => { const o = PROP; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = pitch; p[o + 4] = yaw; p[o + 5] = roll; p[o + 6] = 1; p[o + 7] = held; };

// ---- legs -------------------------------------------------------------------------------------------------------
/** Standing: weight drifts from one leg to the other; feet stay where they are. */
function stand(p, t, s) {
  const w = drift(t * 0.55, s), a = Math.tanh(w * 2.6);
  p[HIP] = a * 0.022; p[HIP + 1] = -0.012 - 0.006 * Math.abs(a); p[HIP + 2] = 0.006; p[HROT + 2] = -a * 0.035; p[HROT + 1] = drift(t * 0.3, s + 5) * 0.05; p[SPINE + 2] = a * 0.03; p[CHEST + 2] = a * 0.02;
  foot(p, FL, -0.098, 0.085, 0.012, 0, 0.16); foot(p, FR, 0.102, 0.085, 0.03 + 0.02 * S(s), 0, -0.2);
}
/** One foot of a stride. f: 0..1 through this foot's cycle (0 = heel strike). */
function stride(p, F, f, x, L, duty, run, yaw) {
  const zs = -L * (0.27 - run * 0.03), ze = zs + L * duty, kick = 0.78 + run * 0.35, land = -0.32 * (1 - run * 0.75); let z, pitch, lift = 0;
  if (f < duty) { const q = f / duty; z = zs + (ze - zs) * q; pitch = q < 0.16 ? land * (1 - q / 0.16) : q > 0.56 ? kick * Math.pow((q - 0.56) / 0.44, 1.6) : 0; }
  else { const q = (f - duty) / (1 - duty), e = q * q * (3 - 2 * q); z = lerp(ze, zs, lerp(q, e, 0.55)); pitch = q < 0.5 ? lerp(kick, 0.12 + run * 0.4, ss(0, 0.5, q)) : lerp(0.12 + run * 0.4, land, ss(0.5, 0.96, q)); lift = S(q * Math.PI) * (0.028 + run * 0.10) + run * 0.07 * S(Math.min(1, q * 1.5) * Math.PI); }
  // roll over the ball of the foot (toes down) or the heel (toes up)
  const c = C(pitch), n = S(pitch); let ay, az;
  if (pitch > 0) { ay = 0.015 + 0.07 * c + 0.115 * n; az = z - 0.115 + 0.115 * c - 0.07 * n; } else { ay = 0.085 * c - 0.05 * n; az = z + 0.05 - 0.05 * c - 0.085 * n; }
  foot(p, F, x, ay + lift, az, pitch, yaw);
}
/** Walking (run 0) to hurrying (run 1). ph: cycles, L: metres per cycle. Arms swing against the legs. */
function walk(p, ph, L, run) {
  const f = ((ph % 1) + 1) % 1, g = (f + 0.5) % 1, duty = lerp(0.61, 0.43, run), lean = 0.035 + run * 0.2;
  stride(p, FR, f, 0.074, L, duty, run, -0.09); stride(p, FL, g, -0.074, L, duty, run, 0.09);
  p[HIP] = 0.017 * S(f * TAU + 0.5) * (1 - run * 0.5); p[HIP + 1] = -0.036 - run * 0.03 + (0.015 + run * 0.022) * C(f * TAU * 2 - lerp(2.2, 0.2, run)); p[HIP + 2] = 0;
  p[HROT] = lean * 0.4; p[HROT + 1] = 0.1 * C(f * TAU); p[HROT + 2] = 0.04 * S(f * TAU + 0.4); p[SPINE] = lean * 0.4; p[SPINE + 1] = -0.09 * C(f * TAU); p[SPINE + 2] = -0.035 * S(f * TAU + 0.4);
  p[CHEST] = lean * 0.3; p[CHEST + 1] = -(0.11 + run * 0.08) * C(f * TAU); p[HEAD] = -lean * 0.6; p[HEAD + 1] = 0.1 * C(f * TAU);
  for (let i = 0; i < 2; i++) {
    const h = i ? HL : HR, sw = (i ? 1 : -1) * C(f * TAU - 0.12), th = 0.06 - run * 0.1 + sw * (0.36 + run * 0.42), el = 0.26 + 0.2 * Math.max(0, sw) + run * 1.25;
    hand(p, h, 0.045 - run * 0.07 * Math.max(0, sw), -(0.277 * C(th) + 0.253 * C(th + el)), -(0.277 * S(th) + 0.253 * S(th + el)), 0.4, -0.2, 1, 0.1, 0.55 + run * 0.7);
  }
}

// ---- upper bodies ------------------------------------------------------------------------------------------------
const rest = (p, h) => hand(p, h, 0.055, -0.515, -0.045, 0.55, -0.1, 1, 0.05, 0.5);
const breathe = (p, t, s) => { const b = S(t * 1.55 + s * 3); p[CHEST] += 0.012 * b; p[SPINE] += 0.006 * b; p[HL + 1] += 0.0035 * b; p[HR + 1] += 0.0035 * b; };
const IDLES = {
  rest(p) { rest(p, HL); rest(p, HR); p[HEAD] = 0.03; },
  pockets(p) { hand(p, HL, -0.045, -0.445, -0.125, 0.9, -0.1, 0.8, 0.5, 0.9, 0.1); hand(p, HR, -0.045, -0.445, -0.125, 0.9, -0.1, 0.8, 0.5, 0.9, 0.1); p[CHEST] = 0.05; p[HEAD] = -0.02; },
  crossed(p) { hand(p, HR, -0.275, -0.225, -0.185, 0.28, -1, 0.25, 0, 0.5, 0.25); hand(p, HL, -0.25, -0.175, -0.225, 0.28, -1, 0.25, 0, 0.6, 0.25); p[SPINE] = -0.03; p[CHEST] = 0.02; },
  hips(p) { hand(p, HL, 0.0, -0.43, -0.01, 1, 0.1, 0.55, 1.0, 1.1, 0.5); hand(p, HR, 0.0, -0.43, -0.01, 1, 0.1, 0.55, 1.0, 1.1, 0.5); p[SPINE] = -0.04; },
  phone(p, t, s) { rest(p, HL); hand(p, HR, -0.10, -0.215, -0.30, 0.3, -1, 0.3, 0.75, 0.95, 0.25); p[HEAD] = 0.42 + 0.03 * drift(t, s); p[HEAD + 1] = -0.1; p[CHEST] = 0.07; prop(p, 0.012, -0.085, -0.03, 0.5, 0, 0, 1); },
  mug(p, t, s) { const u = ss(0.86, 0.93, S(t * 0.42 + s)); hand(p, HL, -0.10, -0.31, -0.24, 0.4, -0.7, 0.6, 0.5, 0.9); hand(p, HR, lerp(-0.08, -0.13, u), lerp(-0.27, 0.045, u), lerp(-0.30, -0.235, u), 0.45, -0.9, 0.4, 0.1, 1.15, 0); p[HEAD] = 0.06 - 0.14 * u; prop(p, -0.05, -0.075, -0.02, -1.45 - 0.55 * u, 0, 0, 1); },
  clipboard(p, t, s) { hand(p, HL, -0.09, -0.33, -0.27, 0.35, -0.9, 0.4, 0.9, 0.8, 0.1); hand(p, HR, -0.11, -0.225 + 0.008 * S(t * 7) * ss(0.2, 0.5, S(t * 0.7 + s)), -0.30, 0.4, -0.9, 0.4, 0.2, 1.1); p[HEAD] = 0.4; p[CHEST] = 0.05; prop(p, -0.02, 1.13, -0.35, 0.95, 0, 0.06, 0); },
};
/** Gestures of someone telling a story; listeners nod and shift. */
function talk(p, t, s, speaking) {
  if (speaking) {
    const beat = S(t * 3.1 + s) * 0.5 + S(t * 1.7 + s * 2) * 0.5, big = ss(-0.2, 0.7, S(t * 0.83 + s * 3)), two = ss(0, 0.5, S(t * 0.47 + s));
    hand(p, HR, lerp(-0.02, 0.06, big), -0.30 + 0.07 * big + 0.045 * beat, -0.27 - 0.05 * big, 0.35, -0.8, 0.7, 0.65 + 0.35 * beat, 0.35 + 0.2 * beat, -0.1);
    hand(p, HL, lerp(0.05, 0.03, two), lerp(-0.50, -0.30 + 0.05 * S(t * 3.1 + s + 0.6), two), lerp(-0.06, -0.26, two), 0.35, -0.8, 0.7, 0.7 * two, 0.4);
    p[HEAD] = 0.02 + 0.05 * S(t * 3.1 + s + 0.4); p[HEAD + 1] = 0.07 * S(t * 1.1 + s); p[HEAD + 2] = 0.05 * S(t * 0.9 + s * 2); p[CHEST + 1] = 0.05 * beat; p[SPINE] = 0.03;
  } else {
    (S(s * 7) > 0.2 ? IDLES.crossed : S(s * 5) > 0 ? IDLES.pockets : IDLES.rest)(p, t, s);
    p[HEAD] += 0.07 * Math.max(0, S(t * 5.2)) * ss(0.55, 0.8, S(t * 0.71 + s)); p[HEAD + 2] = 0.06 * S(s * 3) + 0.03 * drift(t, s);
  }
}
const _p0 = [0, 0, 0], _p1 = [0, 0, 0];
const UPPER = {
  wave(p, t) { rest(p, HL); hand(p, HR, 0.20 + 0.075 * S(t * 7.5), 0.33, -0.14, 1, -0.9, 0.15, -1.35, 0.12, 0, 0.28 * S(t * 7.5 - 0.5)); p[HEAD] = -0.05; p[CHEST + 2] = 0.05; },
  /** A full box against the chest. */
  carry(p, t) { const b = 0.004 * S(t * 2); hand(p, HL, -0.185, 0.985 + b, -0.30, 0.8, -0.5, 0.7, 1.15, 0.5, 0, 0, 1); hand(p, HR, 0.185, 0.985 + b, -0.30, 0.8, -0.5, 0.7, 1.15, 0.5, 0, 0, 1); p[SPINE] = -0.07; p[CHEST] = -0.03; prop(p, 0, 1.075 + b, -0.345, 0, 0, 0); },
  sweep(p, t, s) {
    const q = t * 2.35 + s, k = S(q), fx = -0.05 + 0.30 * k, fz = -0.62 - 0.07 * C(q * 2), fy = 0.012 + 0.03 * Math.max(0, C(q)), tx = 0.10 + 0.07 * k, ty = 1.30, tz = -0.18; // floor end and top end of the handle
    const at = (u, o) => { o[0] = fx + (tx - fx) * u; o[1] = fy + (ty - fy) * u; o[2] = fz + (tz - fz) * u; return o; }, up = at(0.86, _p0), lo = at(0.60, _p1);
    hand(p, HR, up[0] + 0.02, up[1], up[2] + 0.02, 0.9, -0.3, 0.6, 0.2, 1.25, 0, 0, 1); hand(p, HL, lo[0] - 0.02, lo[1], lo[2] + 0.02, 0.8, -0.5, 0.5, 0.6, 1.25, 0, 0, 1);
    p[HIP + 1] -= 0.02; p[SPINE] = 0.14; p[CHEST] = 0.13; p[CHEST + 1] = -0.13 * k; p[SPINE + 1] = -0.08 * k; p[HEAD] = 0.24; p[HEAD + 1] = -0.1 * k;
    const dx = tx - fx, dy = ty - fy, dz = tz - fz, l = Math.hypot(dx, dy, dz); prop(p, fx, fy, fz, -Math.asin(clamp(dz / l, -1, 1)), 0.25 * k, -Math.atan2(dx, dy));
  },
  /** Behind a shop counter: both hands on the top. */
  counter(p, t, s) { const d = drift(t, s) * 0.02; hand(p, HL, -0.27 + d, 1.075, -0.375, 0.55, 0.1, 1, -0.15, 0.1, -1.25, 0, 1); hand(p, HR, 0.27 + d, 1.075, -0.375, 0.55, 0.1, 1, -0.15, 0.1, -1.25, 0, 1); p[SPINE] = 0.1; p[CHEST] = 0.09; p[HEAD] = -0.1; p[HIP + 2] = 0.02; },
  /** One hand flat on a window, the other holding a radio to the ear. */
  glass(p) { hand(p, HL, 0.05, 0.05, -0.40, 0.4, -1, 0.2, -0.1, 0.05, -1.3); hand(p, HR, -0.035, 0.15, -0.15, 0.55, -1, 0.1, 0.4, 1.1); p[HEAD] = 0.04; p[HEAD + 1] = -0.12; prop(p, 0, -0.08, -0.03, 0, 0, 0, 1); },
  /** Knocking on, then leaning into, a stuck shutter. */
  knock(p, t) { const k = Math.pow(Math.max(0, S(t * 9)), 3) * ss(-0.1, 0.2, S(t * 1.3)); hand(p, HR, -0.02, 0.05, -0.30 - 0.09 * k, 0.3, -1, 0.3, -0.1, 1.35, -0.3); hand(p, HL, 0.04, -0.02, -0.40, 0.4, -1, 0.3, -0.1, 0.1, -1.2); p[SPINE] = 0.05; p[HEAD] = 0.02; },
  /** Hands up and in: ducking from something overhead. */
  duck(p, t, s) { const k = S(t * 11 + s) * 0.012; hand(p, HL, -0.09, 0.27 + k, -0.06, 0.9, 0.1, -0.75, 0.9, 0.5, 0.5); hand(p, HR, -0.09, 0.30 - k, -0.03, 0.9, 0.1, -0.75, 0.9, 0.5, 0.5); p[HIP + 1] -= 0.07; p[SPINE] = 0.22; p[CHEST] = 0.2; p[HEAD] = 0.18; },
};
export const ACTIONS = ['idle', 'talk', 'walk', 'hurry', 'sit', 'lean', ...Object.keys(UPPER)], IDLE_NAMES = Object.keys(IDLES);

/**
 * Evaluate an action into p. a: { name, idle, speaking, phase, stride, run, moving, seed }, t: gameplay time.
 * moving 0..1 blends legs from standing to walking.
 */
export function pose(p, a, t) {
  p.fill(0); const s = a.seed, nm = a.name;
  if (nm === 'sit') {                                      // root = middle of the front edge of a 0.46 m seat
    p[HIP + 1] = -0.395; p[HIP + 2] = 0.13; p[HROT] = -0.08; p[SPINE] = 0.1; p[CHEST] = 0.13; p[HEAD] = -0.08 + 0.03 * drift(t, s); foot(p, FL, -0.13, 0.085, -0.30 + 0.03 * S(s), 0, 0.14); foot(p, FR, 0.13, 0.085, -0.25 - 0.05 * S(s * 2), 0, -0.14);
    if (a.speaking) { talk(p, t, s, true); p[SPINE] = 0.1; p[CHEST] = 0.12; } else if (a.idle === 'mug' || a.idle === 'phone') { IDLES[a.idle](p, t, s); p[SPINE] = 0.1; p[CHEST] = 0.16; }
    else { const k = S(s * 9) > 0 ? 1 : 0; hand(p, HL, -0.05, -0.375, -0.27 - 0.05 * k, 0.9, -0.3, 0.7, 0.35, 0.5); hand(p, HR, -0.03, -0.38, -0.29, 0.9, -0.3, 0.7, 0.35, 0.5); }
  } else if (nm === 'lean') {                              // root = foot of the wall, back against it
    p[HIP + 1] = -0.03; p[HIP + 2] = -0.175; p[HROT] = -0.10; p[SPINE] = -0.045; p[CHEST] = 0.03; p[HEAD] = 0.10; foot(p, FL, -0.10, 0.085, -0.37, 0, 0.2); foot(p, FR, 0.07, 0.085, -0.31, 0, -0.12);
    if (a.speaking) { const c = p[CHEST], q = p[SPINE]; talk(p, t, s, true); p[SPINE] = q; p[CHEST] = c; } else IDLES[a.idle && a.idle !== 'rest' ? a.idle : 'crossed'](p, t, s);
    p[HROT] = -0.10;
  } else {
    if (a.moving > 0.02) { walk(p, a.phase, a.stride, a.run); if (a.moving < 0.98) mix(p, standing(t, s), 1 - a.moving); } else { stand(p, t, s); rest(p, HL); rest(p, HR); }
    if (nm === 'talk') { if (a.moving < 0.5) talk(p, t, s, a.speaking !== false); }
    else if (nm === 'idle') { if (a.moving < 0.5) (IDLES[a.idle] || IDLES.rest)(p, t, s); }
    else if (UPPER[nm]) UPPER[nm](p, t, s);
  }
  p[HEAD + 1] += 0.1 * drift(t * 0.7, s + 9); breathe(p, t, s); return p;
}
const _st = new Float32Array(N);
function standing(t, s) { _st.fill(0); stand(_st, t, s); rest(_st, HL); rest(_st, HR); return _st; }

/** p = p * (1 - k) + q * k. Hands given in different spaces are brought to root space first (torso lean ignored). */
export function mix(p, q, k) {
  for (let n = 0; n < 2; n++) {
    const h = n ? HR : HL, sx = n ? 1 : -1, a = p[h + 10], b = q[h + 10];
    if (a !== b) {
      const px = a ? p[h] : sx * (0.176 + p[h]), py = a ? p[h + 1] : 1.418 + p[h + 1], pz = p[h + 2], qx = b ? q[h] : sx * (0.176 + q[h]), qy = b ? q[h + 1] : 1.418 + q[h + 1], qz = q[h + 2];
      p[h] = lerp(px, qx, k); p[h + 1] = lerp(py, qy, k); p[h + 2] = lerp(pz, qz, k); p[h + 10] = 1; for (let i = 3; i < 10; i++) p[h + i] = lerp(p[h + i], q[h + i], k);
    } else for (let i = 0; i < 10; i++) p[h + i] = lerp(p[h + i], q[h + i], k);
  }
  for (let i = 0; i < HL; i++) p[i] = lerp(p[i], q[i], k);
  const a = p[PROP + 6], b = q[PROP + 6];
  if (a && b) { for (let i = PROP; i < N - 1; i++) p[i] = lerp(p[i], q[i], k); } else { if (b) for (let i = PROP; i < N; i++) p[i] = q[i]; p[PROP + 6] = lerp(a, b, k); }
  return p;
}

// ---- solver ------------------------------------------------------------------------------------------------------
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _e = new THREE.Euler(), q1 = Q(), q2 = Q(), qH = Q(), qS = Q(), qC = Q(), qN = Q(), qD = Q(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), pH = V(), pS = V(), pC = V(), pN = V(), pD = V(), A = V(), T = V(), M = V(), U = V(), W = V(), Pole = V(), X = V(), Y = V(), Zv = V(), m1 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), sc = V();
const rot = (q, pitch, yaw, roll) => q.setFromEuler(_e.set(-pitch, yaw, roll, 'YXZ'));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Rotation taking the bind frame (segment d0, hinge h0) to the frame (segment d, hinge h). */
function frame(d, h, inv, out) { X.copy(h).addScaledVector(d, -h.dot(d)).normalize(); Y.copy(d).negate(); Zv.crossVectors(X, Y); m1.makeBasis(X, Y, Zv); return out.setFromRotationMatrix(m1).multiply(inv); }
function bindInv(a, b, h) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), x = new THREE.Vector3(h, 0, 0); x.addScaledVector(d, -x.dot(d)).normalize(); const y = d.clone().negate(), z = new THREE.Vector3().crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert(); }

/** Bones of one person: bind positions (with this person's shoulder width) and the solver. */
export class Rig {
  constructor(shoulder = 1) {
    const wide = (shoulder - 1) * 0.16;
    this.bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.bind = BONES.map((n) => { if (JOINT[n]) return JOINT[n].slice(); const k = JOINT[n.slice(0, -1)], arm = /^(arm|fore|hand|fing)/.test(n), side = n.endsWith('L') ? -1 : 1; return [side * (k[0] + (arm ? wide : 0)), k[1], k[2]]; });
    this.skeleton = new THREE.Skeleton(this.bones, this.bind.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])));
    const at = (n) => this.bind[B[n]];
    this.sides = [['L', -1], ['R', 1]].map(([s, k]) => ({
      k, arm: B['arm' + s], fore: B['fore' + s], hand: B['hand' + s], fing: B['fing' + s], leg: B['leg' + s], shin: B['shin' + s], foot: B['foot' + s],
      bA: bindInv(at('arm' + s), at('fore' + s), 1), bF: bindInv(at('fore' + s), at('hand' + s), 1), bT: bindInv(at('leg' + s), at('shin' + s), -1), bS: bindInv(at('shin' + s), at('foot' + s), -1),
      la: dist(at('arm' + s), at('fore' + s)), lf: dist(at('fore' + s), at('hand' + s)), lt: dist(at('leg' + s), at('shin' + s)), ls: dist(at('shin' + s), at('foot' + s)),
    }));
    /** Root-space positions other code may want: head and right hand. */
    this.head = V(); this.handR = V(); this.qHand = Q(); this.look = { yaw: 0, pitch: 0 }; this.blink = 0;
  }
  _set(i, p, q) { this.bones[i].matrixWorld.compose(p, q, ONE); }
  /** Where joint i sits when its parent j is at p with rotation q. */
  _rel(i, j, q, p, out) { const a = this.bind[i], b = this.bind[j]; return out.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(q).add(p); }
  /** Two-bone reach from A to T, middle joint pushed towards Pole: joint in M, directions in U and W, hinge in v4. Clamps T. */
  _reach(la, lb) {
    U.subVectors(T, A); let d = U.length(); const max = (la + lb) * 0.9995, min = Math.abs(la - lb) + 0.02; U.multiplyScalar(1 / (d || 1));
    if (d > max) { d = max; T.copy(A).addScaledVector(U, d); } else if (d < min) { d = min; T.copy(A).addScaledVector(U, d); }
    const ca = (la * la + d * d - lb * lb) / (2 * d), h = Math.sqrt(Math.max(0, la * la - ca * ca)); Pole.addScaledVector(U, -Pole.dot(U)); if (Pole.lengthSq() < 1e-8) Pole.set(0, 0, 1); Pole.normalize();
    v4.crossVectors(U, v3.copy(Pole).negate()).normalize(); M.copy(A).addScaledVector(U, ca).addScaledVector(Pole, h); U.subVectors(M, A).normalize(); W.subVectors(T, M).normalize();
  }
  /** Solve pose vector p into bone matrices (root space). */
  solve(p) {
    const b = this.bind, L = this.look;
    pH.set(b[0][0] + p[HIP], b[0][1] + p[HIP + 1], b[0][2] + p[HIP + 2]); rot(qH, p[HROT], p[HROT + 1], p[HROT + 2]); this._set(B.hips, pH, qH);
    this._rel(B.spine, B.hips, qH, pH, pS); qS.copy(qH).multiply(rot(q1, p[SPINE], p[SPINE + 1], p[SPINE + 2])); this._set(B.spine, pS, qS);
    this._rel(B.chest, B.spine, qS, pS, pC); qC.copy(qS).multiply(rot(q1, p[CHEST], p[CHEST + 1], p[CHEST + 2])); this._set(B.chest, pC, qC);
    const hp = p[HEAD] + L.pitch, hy = p[HEAD + 1] + L.yaw, hr = p[HEAD + 2];
    this._rel(B.neck, B.chest, qC, pC, pN); qN.copy(qC).multiply(rot(q1, hp * 0.4, hy * 0.42, hr * 0.4)); this._set(B.neck, pN, qN);
    this._rel(B.head, B.neck, qN, pN, pD); qD.copy(qN).multiply(rot(q1, hp * 0.6, hy * 0.58, hr * 0.6)); this._set(B.head, pD, qD); this.head.copy(pD);
    this._rel(B.lids, B.head, qD, pD, v1); this._set(B.lids, v1, q2.copy(qD).multiply(rot(q1, this.blink * 1.15, 0, 0)));
    for (let i = 0; i < 2; i++) {
      const s = this.sides[i], h = i ? HR : HL, f = i ? FR : FL;
      this._rel(s.arm, B.chest, qC, pC, A);
      if (p[h + 10] > 0.5) T.set(p[h], p[h + 1], p[h + 2]); else T.set(s.k * p[h], p[h + 1], p[h + 2]).applyQuaternion(qC).add(A);
      Pole.set(s.k * p[h + 3], p[h + 4], p[h + 5]).applyQuaternion(qC); this._reach(s.la, s.lf); v2.copy(T);
      frame(U, v4, s.bA, q1); this._set(s.arm, A, q1); frame(W, v4, s.bF, q1); this._set(s.fore, M, q1);
      q1.multiply(q2.setFromEuler(_e.set(-p[h + 7], -s.k * p[h + 6], s.k * p[h + 8], 'YXZ'))); this._set(s.hand, v2, q1); if (i) { this.handR.copy(v2); this.qHand.copy(q1); }
      this._rel(s.fing, s.hand, q1, v2, v1); this._set(s.fing, v1, q2.setFromEuler(_e.set(0, 0, -s.k * p[h + 9])).premultiply(q1));
      // leg
      this._rel(s.leg, B.hips, qH, pH, A); T.set(p[f], p[f + 1], p[f + 2]); const yw = p[f + 4]; Pole.set(-S(yw) + s.k * 0.06, 0.12, -C(yw)); this._reach(s.lt, s.ls); v2.copy(T);
      frame(U, v4, s.bT, q1); this._set(s.leg, A, q1); frame(W, v4, s.bS, q1); this._set(s.shin, M, q1); this._set(s.foot, v2, rot(q1, p[f + 3], yw, 0));
    }
    // prop: root space, or carried by the right hand
    const o = PROP, k = p[o + 6]; v1.set(p[o], p[o + 1], p[o + 2]); q2.setFromEuler(_e.set(-p[o + 3], p[o + 4], p[o + 5], 'YXZ'));
    if (p[o + 7] > 0.5) { v1.applyQuaternion(this.qHand).add(this.handR); q2.premultiply(this.qHand); }
    this.bones[B.prop].matrixWorld.compose(v1, q2, sc.setScalar(k < 0.02 ? 1e-5 : k));
  }
  dispose() { this.skeleton.dispose(); }
}
