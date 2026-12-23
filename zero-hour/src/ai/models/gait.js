// ROBOTS legged locomotion: analytic leg IK and a stepping controller that locks planted feet to the
// world. The gait clock advances with distance actually travelled (and turned), swing feet land half a
// stance-length ahead of where the hip will be, and stance feet never move: no foot sliding by construction.
import * as THREE from 'three';
import { clamp } from './base.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const _ik = { a: 0, b: 0, reach: 0 };
const frac = (x) => x - Math.floor(x);
const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

/**
 * Planar two-bone IK. Segments hang down (-Y) in their rest pose and rotate about X.
 * (f, u) = target forward / up from the hip. bend -1: knee points forward, +1: knee points back.
 * out.a = hip angle (positive swings forward), out.b = knee angle relative to the thigh.
 */
export function ik2(l1, l2, f, u, bend, out = _ik) {
  const raw = Math.hypot(f, u), d = clamp(raw, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9992);
  const phi = Math.atan2(f, -u);
  const alpha = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), gamma = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  out.a = phi - bend * alpha; out.b = bend * (Math.PI - gamma); out.reach = raw / (l1 + l2);
  return out;
}

/**
 * Pose a leg: hip (abduction about Z), thigh and shin (flexion about X), foot (kept at `pitch` to the ground).
 * leg: { hip, thigh, shin, foot (bones), hx, hy, hz (hip joint in the hip parent's space), l1, l2, bend,
 *        af, au (ankle offset from the sole contact point with the foot flat: forward, up),
 *        heel, toe (forward offsets of the heel and toe pivots from the contact point) }
 * (tx, ty, tz): sole contact target in the hip parent's space. pitch: toes up positive. yaw: twist of the whole
 * leg about the vertical hip axis, so a planted foot can keep its heading while the body turns over it.
 */
export function poseLeg(leg, tx, ty, tz, pitch = 0, yaw = 0) {
  const piv = pitch < 0 ? leg.toe : leg.heel, s = Math.sin(pitch), c = Math.cos(pitch), rf = leg.af - piv;
  let dx = tx - leg.hx, dz = tz - leg.hz;
  if (yaw) { const cy = Math.cos(yaw), sy = Math.sin(yaw), x = dx * cy - dz * sy; dz = dx * sy + dz * cy; dx = x; }   // into the twisted hip frame
  const F = -dz + piv + c * rf - s * leg.au, U = ty - leg.hy + s * rf + c * leg.au, X = dx;
  const abd = clamp(Math.atan2(X, -U), -0.7, 0.7);
  ik2(leg.l1, leg.l2, F, -Math.hypot(X, U), leg.bend);
  if (leg.hip.rotation.order !== 'YXZ') leg.hip.rotation.order = 'YXZ';
  leg.hip.rotation.y = yaw; leg.hip.rotation.z = abd;
  leg.thigh.rotation.x = _ik.a; leg.shin.rotation.x = _ik.b;
  leg.foot.rotation.set(pitch - _ik.a - _ik.b, 0, -abd);
  return _ik;
}

/**
 * Stepping controller.
 * legs: [{ x, z (neutral sole position in root space), off (phase offset 0..1) }]
 */
export class Walker {
  constructor(legs) {
    this.legs = legs.map((l) => ({ nx: l.x, nz: l.z, off: l.off, pos: new THREE.Vector3(), local: new THREE.Vector3(), swing: false, s: 0, p: 0, lift: 0, landed: false, stepLen: 0, l0x: 0, l0z: 0, err: 0, yaw0: 0, twist: 0, tw0: 0, reach: 0, hop: 0, hopping: false }));
    this.phi = 0; this.ready = false; this.origin = new THREE.Vector3(); this.moving = 0;
    this.turnR = Math.max(0.15, legs.reduce((a, l) => a + Math.hypot(l.x, l.z), 0) / legs.length);
  }
  /** Forget the planted feet (they are re-planted under the body on the next update). */
  reset() { this.ready = false; }

  /**
   * @param {number} dt
   * @param {object} robot a Robot (root, speed, vx, vf, turn, wvel, teleported, opts, onStep)
   * @param {{ duty: number, stride: number, lift: number, settle?: number, tol?: number, maxErr?: number, carry?: number }} g
   *        duty = stance fraction, stride = metres travelled per full cycle, lift = swing height,
   *        carry = 0..1 how much of the ground speed the swing foot keeps at lift-off and touchdown
   */
  update(dt, robot, g) {
    const root = robot.root, M = root.matrixWorld, legs = this.legs, duty = g.duty, L = Math.max(0.05, g.stride);
    if (robot.opts.treadmill) this.origin.addScaledVector(robot.wvel, dt);
    // turning on the spot must step often enough that no foot is asked to twist more than ~40 degrees
    const sp = Math.hypot(robot.vx, robot.vf), turn = robot.turn, rate = sp + Math.abs(turn) * Math.max(this.turnR, L / (g.turnArc ?? 1.1));
    const moving = rate > 0.08;
    this.moving = moving ? 1 : 0;
    _m.copy(M).invert();
    const yawNow = Math.atan2(M.elements[8], M.elements[10]);
    if (!this.ready || robot.teleported) {
      for (const l of legs) { l.pos.set(l.nx, 0, l.nz).applyMatrix4(M).add(this.origin); l.swing = l.hopping = false; l.s = 0; l.lift = 0; l.yaw0 = yawNow; l.twist = 0; }
      this.ready = true;
    }
    // how far each planted foot has drifted from where it wants to be
    let worst = 0;
    for (const l of legs) { _v.set(l.nx, 0, l.nz).applyMatrix4(M).add(this.origin); l.err = Math.hypot(_v.x - l.pos.x, _v.z - l.pos.z); if (!l.swing && l.err > worst) worst = l.err; }
    if (worst > (g.maxErr ?? L) * 2.5 + 1) { this.ready = false; return this.update(dt, robot, g); }
    let dphi = (rate * dt) / L;
    if (!moving) { let need = false; const tol = g.tol ?? 0.07; for (const l of legs) if (l.swing ? l.stepLen > 0.02 : l.err > tol) need = true; dphi = need ? dt * (g.settle ?? 1.5) : 0; }
    const maxErr = g.maxErr ?? L * 0.75;
    if (worst > maxErr) dphi *= Math.min(3, 1 + 3 * (worst / maxErr - 1));
    this.phi = frac(this.phi + Math.min(dphi, 0.3));
    const lead = moving ? (duty * L * 0.5) / (rate + 1e-3) : 0, la = turn * lead, cs = Math.cos(la), sn = Math.sin(la);
    const T = moving ? ((1 - duty) * L) / rate : 0;           // swing duration in seconds
    const hard = maxErr * 1.3;
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i], p = frac(this.phi + l.off), want = p >= duty;
      l.p = p; l.landed = false;
      // emergency hop: a planted foot left too far behind by a violent start, stop or turn is re-planted
      // at once (90 ms), whatever the gait clock says, instead of dragging at full stretch
      if (!l.swing && !want && l.err > hard) { l.swing = l.hopping = true; l.hop = 0; _v.copy(l.pos).sub(this.origin).applyMatrix4(_m); l.l0x = _v.x; l.l0z = _v.z; l.tw0 = l.twist; }
      if (l.hopping) {
        l.hop += dt / 0.09;
        const s = Math.min(1, l.hop), e = s * s * (3 - 2 * s), tx = l.nx * cs + l.nz * sn + robot.vx * lead, tz = -l.nx * sn + l.nz * cs - robot.vf * lead;
        l.pos.set(l.l0x + (tx - l.l0x) * e, 0, l.l0z + (tz - l.l0z) * e).applyMatrix4(M).add(this.origin);
        l.s = s; l.lift = g.lift * 0.5 * Math.sin(Math.PI * s); l.twist = l.tw0 + (la - l.tw0) * e;
        if (s >= 1) { l.swing = l.hopping = false; l.s = 0; l.lift = 0; l.landed = true; l.yaw0 = yawNow + la; if (robot.onStep) robot.onStep(i, _v.copy(l.pos).sub(this.origin)); }
        l.local.copy(l.pos).sub(this.origin).applyMatrix4(_m); l.local.y = l.lift;
        continue;
      }
      if (!l.swing) l.twist = clamp(wrapPi(l.yaw0 - yawNow), -0.75, 0.75);       // a planted foot keeps its heading
      if (want && !l.swing) { l.swing = true; l.stepLen = 0; _v.copy(l.pos).sub(this.origin).applyMatrix4(_m); l.l0x = _v.x; l.l0z = _v.z; l.tw0 = l.twist; }
      if (l.swing) {
        // landing spot in root space: neutral, turned and pushed ahead by half the coming stance
        const tx = l.nx * cs + l.nz * sn + robot.vx * lead, tz = -l.nx * sn + l.nz * cs - robot.vf * lead;
        l.stepLen = Math.hypot(tx - l.l0x, tz - l.l0z) + rate * T;
        if (!want) {
          l.swing = false; l.pos.set(tx, 0, tz).applyMatrix4(M).add(this.origin); l.s = 0; l.lift = 0; l.landed = l.stepLen > 0.03; l.twist = la; l.yaw0 = yawNow + la;
          if (l.landed && robot.onStep) robot.onStep(i, _v.copy(l.pos).sub(this.origin));
        } else {
          // Hermite in root space whose end tangents match the ground's apparent velocity, so the foot
          // leaves and meets the ground without scrubbing, even when the body outruns a slow ease
          const s = (p - duty) / (1 - duty), s2 = s * s, s3 = s2 * s, h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = 3 * s2 - 2 * s3, h11 = s3 - s2;
          const Tc = T * (g.carry ?? 1), m0x = Tc * (-robot.vx - turn * l.l0z), m0z = Tc * (robot.vf + turn * l.l0x), m1x = Tc * (-robot.vx - turn * tz), m1z = Tc * (robot.vf + turn * tx);
          l.s = s; l.pos.set(h00 * l.l0x + h10 * m0x + h01 * tx + h11 * m1x, 0, h00 * l.l0z + h10 * m0z + h01 * tz + h11 * m1z).applyMatrix4(M).add(this.origin);
          l.lift = g.lift * Math.sin(Math.PI * s) ** 0.8 * clamp(l.stepLen / (0.3 * L) + (moving ? 0.06 : 0), 0, 1);
          l.twist = l.tw0 + (la - l.tw0) * h01;
        }
      }
      l.local.copy(l.pos).sub(this.origin).applyMatrix4(_m); l.local.y = l.lift;
    }
  }
}

/** Convert a root-space point into the local space of `bone`'s parent (matrices must be current). */
export function toParentSpace(robot, bone, v) { return bone.parent.worldToLocal(v.applyMatrix4(robot.root.matrixWorld)); }
