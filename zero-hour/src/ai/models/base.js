// ROBOTS runtime base: everything the five machines share. State and allegiance, measured motion, the
// alert-driven sensor, flinch and recoil springs, piston tracking, antenna whips, FX cards, hit testing,
// debris and disposal. Each type extends Robot and implements pose(dt, input).
import * as THREE from 'three';
import { instantiate, numberGeometry } from './rig.js';
import { SENSOR } from './materials.js';
import { createShield } from './shield.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _m3 = new THREE.Matrix3();
const _q = new THREE.Quaternion(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), EMPTY = {};
const OFF = new Set(['offline', 'disabled', 'destroyed', 'down', 'off', 'powerdown', 'shutdown']);
const STUN = new Set(['stunned', 'stun', 'emp', 'shocked']);
const COVER = new Set(['cover', 'crouch', 'hide', 'incover']);
const ENGAGE = new Set(['attack', 'aim', 'combat', 'fire', 'shoot', 'chase', 'alert', 'suppress', 'melee', 'engage', 'reposition', 'peek']);
let serial = 0;
const unitSeq = {};

/** Small maths shared by the type modules: clamp, lerp, frame-rate independent damp, smoothstep, wrap to +-PI. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
/** Move `a` toward `b` by at most `step`. */
export const approach = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
/** Rotate toward a target angle at a limited speed with a soft landing. */
export const turnTo = (a, b, maxSpeed, k, dt) => { const d = wrap(b - a), s = clamp(d * k, -maxSpeed, maxSpeed) * dt; return a + (Math.abs(s) > Math.abs(d) ? d : s); };
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Refresh one bone's world matrix from its parent (parents must already be current). */
export function upd(bone) { bone.updateMatrix(); bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix); }
/** Damped spring state: s.x position, s.v velocity. */
export function spring(s, target, k, c, dt) {
  const n = dt > 0.034 ? 2 : 1, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; }
  return s.x;
}

/**
 * Base of every machine: builds the instance from its blueprint and implements the contract 5.8 interface.
 * Type modules subclass it and override pose(dt, t) (and, for the hound, recoil()).
 */
export class Robot {
  /**
   * @param {string} type
   * @param {object} G game context
   * @param {object} bp blueprint from Rig.build()
   * @param {object} lib material library
   * @param {object} [opts] { unit: number, treadmill: bool (dev: walk on the spot from the speed input) }
   */
  constructor(type, G, bp, lib, opts = {}) {
    this.type = type; this.G = G; this.bp = bp; this.lib = lib; this.opts = opts; this.id = ++serial;
    unitSeq[type] = (unitSeq[type] || 0) + 1;
    /** Two-digit unit number stencilled on the shell. */
    this.unit = opts.unit ?? ((bp.unitBase || 7) + unitSeq[type] * (bp.unitStep || 13)) % 100;
    this.sensorMat = lib.sensor();
    const inst = instantiate(bp, lib, this.sensorMat);
    this.root = inst.root; this.bones = inst.bones; this.mesh = inst.mesh; this.overlay = inst.overlay; this.skeleton = inst.skeleton;
    this.nodes = inst.nodes; this.muzzles = inst.muzzles; this.hitboxes = inst.hitboxes; this.fx = inst.fx; this._pistons = inst.pistons;
    this.root.name = `robot:${type}:${this.unit}`; this.root.userData.robot = this;
    this.eye = inst.nodes.eye || inst.root;
    this.height = bp.height; this.radius = bp.radius; this.groundOffset = bp.groundOffset || 0;
    const ng = numberGeometry(bp, this.unit);
    if (ng) { this.numberMesh = new THREE.Mesh(ng, lib.overlay); this.numberMesh.renderOrder = 2; this.bones[bp.slots[0].bone].add(this.numberMesh); }
    this.glow = new THREE.Sprite(lib.glow.clone()); this.glow.scale.setScalar(bp.glow || 0.5); this.glow.position.set(0, 0, -0.03); this.glow.renderOrder = 3;
    (inst.nodes.glow || this.eye).add(this.glow);
    this._whips = bp.whips.map((w) => ({ tip: this.bones[w.name], base: this.bones[w.name + '_b'], len: w.len, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, last: new THREE.Vector3(), vel: new THREE.Vector3(), ok: false }));
    this._sparks = bp.fx.filter((n) => n.startsWith('spark'));
    this.rand = mulberry(this.id * 7919 + 13);
    this.state = 'idle'; this.mode = 'active'; this.allegiance = 'hostile'; this.shielded = false; this.shield = null; this.destroyed = false;
    this.t = this.rand() * 20; this.power = 1; this.stun = 0; this.alert = 0; this.cover = 0; this.engage = 0;
    this.speed = 0; this.turn = 0; this.vx = 0; this.vf = 0; this.accel = 0; this.mspeed = 0;
    this.wvel = new THREE.Vector3(); this._last = new THREE.Vector3(); this._lastYaw = 0; this._first = true; this.teleported = false;
    this.aimW = new THREE.Vector3(); this.aimL = new THREE.Vector3(); this.hasAim = false; this.track = 0;
    this.fl = { x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, yaw: { x: 0, v: 0 } };
    const nm = Math.max(1, this.muzzles.length);
    this.rc = Array.from({ length: nm }, () => ({ x: 0, v: 0 })); this.kick = { x: 0, v: 0 }; this._flash = new Float32Array(nm); this._next = 0;
    this._sparkT = 0; this._sparkOn = 0; this._sparkI = -1; this._vfxT = 0; this.sensorLevel = 1;
    /** Optional hook: (footIndex, worldPos: Vector3) => void, called on every real footfall. */
    this.onStep = null;
  }

  /**
   * Named behaviour state. Recognised: stunned | offline (also disabled, destroyed) | cover (also crouch) |
   * attack (also aim, combat, chase, alert, melee) | anything else is the normal active pose.
   */
  setState(name) {
    if (name === this.state) return;
    this.state = name;
    const n = String(name).toLowerCase();
    this.mode = OFF.has(n) ? 'offline' : STUN.has(n) ? 'stunned' : COVER.has(n) ? 'cover' : ENGAGE.has(n) ? 'engage' : 'active';
  }
  /** 'hostile' (red sensor), 'friendly' (hacked: amber) or 'offline' (dark, powered down). */
  setAllegiance(a) { this.allegiance = a; }
  /** Raise or drop the encrypted shield (the Aegis has one built in; other types get a fitted shell on demand). */
  setShield(on) {
    on = !!on;
    if (on && !this.shield) { this.shield = createShield(this.lib, this.bp.shield || { radii: [this.radius * 1.9, this.height * 0.62, this.radius * 1.9], center: [0, this.height * 0.5 - this.groundOffset, 0] }); this.root.add(this.shield.mesh); }
    this.shielded = on; this.shield?.set(on);
  }
  /** Ripple the shield at a world point (call when a shot is absorbed). */
  shieldHit(point) { this.shield?.hit(point); }

  /**
   * Fire feedback: kicks the weapon, shows the muzzle flash card. With no index, barrels alternate.
   * @returns {THREE.Object3D|null} the muzzle node that fired
   */
  recoil(i) {
    const n = this.rc.length;
    if (i === undefined) { i = this._next; this._next = (i + 1) % n; }
    i = clamp(i | 0, 0, n - 1);
    this.rc[i].v += 11; this.kick.v += 5; this._flash[i] = 0.07;
    return this.muzzles[i] || null;
  }
  /** Hit reaction. dir: world-space travel direction of the shot (optional). */
  flinch(dir, strength = 1) {
    if (dir) { _m.copy(this.root.matrixWorld).invert(); _v.copy(dir).transformDirection(_m); } else _v.set(0, 0, 1);
    this.fl.x.v += _v.x * 2.6 * strength; this.fl.z.v += _v.z * 2.6 * strength; this.fl.yaw.v += (this.rand() - 0.5) * 5 * strength;
  }

  /**
   * Advance the animation. Call once per frame after moving `root`.
   * @param {number} dt seconds of gameplay time
   * @param {{ speed?: number, turn?: number, aim?: THREE.Vector3|null, alert?: number }} p speed in m/s, turn in rad/s
   *        (positive = counter-clockwise), aim = world point to track, alert 0..1
   */
  animate(dt, p = EMPTY) {
    if (this.destroyed || !(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const off = this.mode === 'offline' || this.allegiance === 'offline';
    this.power = approach(this.power, off ? 0 : 1, dt * (off ? 1.5 : 0.8));
    this.stun = damp(this.stun, this.mode === 'stunned' && !off ? 1 : 0, 10, dt);
    this.cover = damp(this.cover, this.mode === 'cover' ? 1 : 0, 5, dt);
    this.engage = damp(this.engage, this.mode === 'engage' || this.mode === 'cover' ? 1 : 0, 6, dt);
    this.alert = damp(this.alert, clamp(p.alert ?? p.alert0to1 ?? 0, 0, 1), 6, dt);
    this._measure(dt, p);
    const live = this.power > 0.5 && this.stun < 0.5;
    this.hasAim = !!p.aim && live;
    if (p.aim) { this.aimW.copy(p.aim); _m.copy(this.root.matrixWorld).invert(); this.aimL.copy(p.aim).applyMatrix4(_m); }
    this.track = damp(this.track, this.hasAim ? 1 : 0, 7, dt);
    spring(this.fl.x, 0, 150, 15, dt); spring(this.fl.z, 0, 150, 15, dt); spring(this.fl.yaw, 0, 120, 13, dt); spring(this.kick, 0, 260, 22, dt);
    for (let i = 0; i < this.rc.length; i++) spring(this.rc[i], 0, 320, 30, dt);
    this.pose(dt, p);
    this.root.updateMatrixWorld(true);
    this._track(); this._whip(dt); this._fx(dt); this._sensor(dt);
    this.shield?.update(dt);
  }
  /** Type-specific posing. Overridden. */
  pose() {}

  _measure(dt, p) {
    const r = this.root; r.updateWorldMatrix(true, false);
    const e = r.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]);
    _v.setFromMatrixPosition(r.matrixWorld);
    if (this._first) { this._last.copy(_v); this._lastYaw = yaw; this._first = false; }
    _v2.subVectors(_v, this._last).multiplyScalar(1 / dt); _v2.y = 0;
    this.teleported = _v2.lengthSq() > 900;
    if (this.teleported) _v2.set(0, 0, 0);
    let myaw = wrap(yaw - this._lastYaw) / dt; if (Math.abs(myaw) > 20) myaw = 0;
    this._last.copy(_v); this._lastYaw = yaw;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    let mx = _v2.x * c - _v2.z * s, mf = -_v2.x * s - _v2.z * c;
    const ms = Math.hypot(mx, mf);
    this.mspeed = damp(this.mspeed, ms, 14, dt);
    let sp = p.speed ?? ms, dx = 0, df = 1;
    if (this.opts.treadmill) { _v2.set(-s * sp, 0, -c * sp); }                      // dev: the ground moves instead of the robot
    else if (ms > 0.12) { dx = mx / ms; df = mf / ms; if (p.speed === undefined) sp = ms; }
    if (this.power < 1) sp *= this.power;
    this.wvel.copy(_v2);
    const pf = this.vf;
    this.speed = damp(this.speed, sp, 12, dt); this.vx = damp(this.vx, dx * sp, 12, dt); this.vf = damp(this.vf, df * sp, 12, dt);
    this.accel = damp(this.accel, (this.vf - pf) / dt, 8, dt);
    this.turn = damp(this.turn, p.turn ?? myaw, 10, dt);
  }

  _track() {
    for (let i = 0; i < this._pistons.length; i++) {
      const { c, r } = this._pistons[i];
      _v.setFromMatrixPosition(c.matrixWorld); _v2.setFromMatrixPosition(r.matrixWorld);
      _v3.subVectors(_v2, _v).normalize();
      _m3.setFromMatrix4(c.parent.matrixWorld).transpose(); c.quaternion.setFromUnitVectors(UP, _v.copy(_v3).applyMatrix3(_m3).normalize());
      _m3.setFromMatrix4(r.parent.matrixWorld).transpose(); r.quaternion.setFromUnitVectors(UP, _v.copy(_v3).negate().applyMatrix3(_m3).normalize());
    }
  }

  _whip(dt) {
    for (let i = 0; i < this._whips.length; i++) {
      const w = this._whips[i];
      _v.setFromMatrixPosition(w.base.matrixWorld);
      if (!w.ok || this.teleported) { w.last.copy(_v); w.vel.set(0, 0, 0); w.ok = true; }
      _v2.subVectors(_v, w.last).multiplyScalar(1 / dt); w.last.copy(_v);
      _v3.subVectors(_v2, w.vel).multiplyScalar(1 / dt).clampLength(0, 60); w.vel.copy(_v2);
      _m3.setFromMatrix4(w.base.matrixWorld).transpose(); _v3.applyMatrix3(_m3);
      const k = 0.012 / Math.max(0.1, w.len), flut = 0.012 * this.power;
      spring(w.x, clamp(-_v3.z * k, -0.9, 0.9) + Math.sin(this.t * 7.3 + i) * flut, 90, 5, dt);
      spring(w.z, clamp(_v3.x * k, -0.9, 0.9) + Math.sin(this.t * 6.1 + i * 2) * flut, 90, 5, dt);
      w.tip.rotation.set(clamp(w.x.x, -1.2, 1.2), 0, clamp(w.z.x, -1.2, 1.2));
    }
  }

  _fx(dt) {
    for (let i = 0; i < this._flash.length; i++) {
      const f = this.fx['flash' + i]; if (!f) continue;
      if (this._flash[i] > 0) { this._flash[i] -= dt; f.scale.setScalar(0.75 + this.rand() * 0.6); f.rotation.z = this.rand() * 6.28; }
      else if (f.scale.x > 0.001) f.scale.setScalar(1e-4);
    }
    if (!this._sparks.length) return;
    const sparking = this.stun > 0.35 || (this.power < 0.9 && this.power > 0.25 && this.mode === 'offline');
    if (this._sparkOn > 0) { this._sparkOn -= dt; if (this._sparkOn <= 0 && this._sparkI >= 0) { this.fx[this._sparks[this._sparkI]].scale.setScalar(1e-4); this._sparkI = -1; } }
    if (!sparking) return;
    this._sparkT -= dt;
    if (this._sparkT <= 0 && this._sparkI < 0) {
      this._sparkT = 0.05 + this.rand() * 0.22; this._sparkOn = 0.04 + this.rand() * 0.06;
      this._sparkI = Math.floor(this.rand() * this._sparks.length);
      const f = this.fx[this._sparks[this._sparkI]];
      f.scale.setScalar(0.6 + this.rand() * 0.9); f.rotation.z = this.rand() * 6.28;
      this._vfxT -= 1;
      if (this._vfxT <= 0) { this._vfxT = 3 + Math.floor(this.rand() * 4); f.getWorldPosition(_v); this.G?.vfx?.sparks?.(_v, UP, 6); }
    }
  }

  _sensor(dt) {
    let level;
    const a = this.alert, t = this.t;
    if (this.allegiance === 'friendly') { _c.copy(SENSOR.friendly); level = 1.7 + 0.25 * Math.sin(t * 2.2); }
    else {
      if (a < 0.5) _c.copy(SENSOR.calm).lerp(SENSOR.search, a * 2); else _c.copy(SENSOR.search).lerp(SENSOR.hot, a * 2 - 2 + 1);
      const breathe = 0.72 + 0.28 * Math.sin(t * 1.7), blink = Math.sin(t * 15) > -0.2 ? 1.15 : 0.35, mid = smooth(0.15, 0.4, a) * (1 - smooth(0.7, 0.95, a));
      level = lerp(0.8, 3.1, a) * lerp(lerp(breathe, 1, a), blink, mid) * (1 + 0.07 * Math.sin(t * 31) * a);
    }
    if (this.stun > 0.05) { const f = Math.sin(t * 47) * Math.sin(t * 13.7) > 0.1 ? 1.6 : 0.06; _c.lerp(SENSOR.stunned, this.stun); level = lerp(level, f, this.stun); }
    // power: a short white boot flash on the way up, a flickering fade on the way down
    const pw = this.power;
    if (pw < 1) { const up = this.mode !== 'offline' && this.allegiance !== 'offline'; level *= up ? smooth(0.25, 1, pw) : pw * pw * (Math.sin(t * 60) > -0.3 ? 1 : 0.2); if (up && pw > 0.3 && pw < 0.75) { _c.lerp(SENSOR.boot, 0.7); level = Math.max(level, 2.2); } }
    this.sensorLevel = level;
    const m = this.sensorMat;
    if (m.isMeshBasicMaterial) m.color.copy(_c).multiplyScalar(level);
    else if (m.emissive) { m.emissive.copy(_c); m.emissiveIntensity = level; }
    // halo: faces the viewer only from the front half
    const g = this.glow, cam = this.G?.camera;
    let face = 1;
    if (cam) {
      const e = g.parent.matrixWorld.elements; _v.setFromMatrixPosition(g.parent.matrixWorld);
      _v2.copy(cam.position).sub(_v); const d = _v2.length() || 1;
      face = smooth(-0.15, 0.5, -(e[8] * _v2.x + e[9] * _v2.y + e[10] * _v2.z) / d);
    }
    g.material.color.copy(_c); g.material.opacity = clamp(level * 0.3 * face, 0, 0.95); g.visible = g.material.opacity > 0.01;
  }

  /**
   * Ray against this robot's hitboxes (and its shield while it is up).
   * @param {THREE.Vector3} origin
   * @param {THREE.Vector3} dir unit direction
   * @param {number} maxDist
   * @param {object} [out] reused result
   * @returns {{ distance, part, mult, point: THREE.Vector3, hitbox, shield: boolean }|null}
   */
  raycast(origin, dir, maxDist = Infinity, out = this._hit || (this._hit = { distance: 0, part: '', mult: 1, point: new THREE.Vector3(), hitbox: null, shield: false })) {
    let best = maxDist, hit = null;
    if (!out.point) out.point = new THREE.Vector3();
    for (let i = 0; i < this.hitboxes.length; i++) {
      const h = this.hitboxes[i]; let d = -1;
      if (h.shape === 'sphere') {
        _v.setFromMatrixPosition(h.node.matrixWorld).sub(origin);
        const b = _v.dot(dir), c = _v.lengthSq() - h.radius * h.radius, disc = b * b - c;
        if (disc >= 0) { const s = Math.sqrt(disc); d = b - s >= 0 ? b - s : c < 0 ? 0 : -1; }
      } else {
        _m.copy(h.node.matrixWorld).invert(); _v.copy(origin).applyMatrix4(_m); _v2.copy(dir).transformDirection(_m);
        let t0 = 0, t1 = best, ok = true;
        for (let k = 0; k < 3 && ok; k++) {
          const o = _v.getComponent(k), dd = _v2.getComponent(k), hh = h.half.getComponent(k);
          if (Math.abs(dd) < 1e-8) ok = Math.abs(o) <= hh;
          else { let a = (-hh - o) / dd, b = (hh - o) / dd; if (a > b) { const x = a; a = b; b = x; } if (a > t0) t0 = a; if (b < t1) t1 = b; ok = t0 <= t1; }
        }
        if (ok) d = t0;
      }
      if (d >= 0 && d < best) { best = d; hit = h; }
    }
    out.shield = false;
    if (this.shielded && this.shield) { const d = this.shield.raycast(origin, dir, best); if (d >= 0) { out.distance = d; out.part = 'shield'; out.mult = 0; out.hitbox = null; out.shield = true; out.point.copy(dir).multiplyScalar(d).add(origin); return out; } }
    if (!hit) return null;
    out.distance = best; out.part = hit.part; out.mult = hit.mult; out.hitbox = hit; out.point.copy(dir).multiplyScalar(best).add(origin);
    return out;
  }

  /**
   * How far a muzzle's bore (-Z) points away from the aim point, in the muzzle's own frame, from the matrices of
   * the last rendered frame. Types feed this back into their weapon joints so the barrel ends up on the target.
   * @param {THREE.Object3D} node muzzle
   * @param {{ yaw: number, pitch: number }} out yaw positive = target to the left, pitch positive = target above
   */
  aimMiss(node, out) {
    _m.copy(node.matrixWorld).invert(); _v.copy(this.aimW).applyMatrix4(_m);
    out.yaw = Math.atan2(-_v.x, -_v.z); out.pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
    return out;
  }

  /** World position and firing direction of a muzzle. */
  getMuzzle(i = 0, pos = new THREE.Vector3(), dir = new THREE.Vector3()) {
    const m = this.muzzles[i] || this.eye; m.updateWorldMatrix(true, false);
    pos.setFromMatrixPosition(m.matrixWorld); const e = m.matrixWorld.elements; dir.set(-e[8], -e[9], -e[10]).normalize();
    return pos;
  }

  /**
   * Break apart. Hides the robot and returns its pieces, already placed in world space:
   * [{ mesh, velocity, spin, radius, center, part, name }]. Add the meshes to the scene and step them with
   * stepDebris() (debris.js). Piece geometry and material are shared: remove the meshes, do not dispose them.
   * @param {{ impulse?: THREE.Vector3, power?: number }} [o] impulse: world velocity added to every piece
   */
  destroy(o = EMPTY) {
    if (this.destroyed) return [];
    this.root.updateMatrixWorld(true);
    const pieces = [], pw = o.power ?? 1;
    _v3.setFromMatrixPosition(this.root.matrixWorld); _v3.y += this.height * 0.45 - this.groundOffset;
    for (const d of this.bp.debris) {
      const bone = this.bones[d.bone], mesh = new THREE.Mesh(d.geometry, this.lib.wreck);
      mesh.castShadow = d.radius > 0.34; mesh.receiveShadow = true; mesh.name = `debris:${this.type}:${d.name}`;
      bone.matrixWorld.decompose(mesh.position, mesh.quaternion, _v2); mesh.scale.set(1, 1, 1);
      _v.copy(d.center).applyMatrix4(bone.matrixWorld).sub(_v3);
      _v.y *= 0.3; const len = _v.length() || 1; _v.multiplyScalar((1.1 + this.rand() * 2.1) * pw / len); _v.y += 1.0 + this.rand() * 1.9 * pw;
      if (o.impulse) _v.addScaledVector(o.impulse, 0.5 + this.rand() * 0.4);
      _v.x += this.wvel.x * 0.6; _v.z += this.wvel.z * 0.6;
      const spin = new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).normalize().multiplyScalar(2 + this.rand() * 8);
      const fixed = d.part === 'base';                                   // bolted-down parts stay where they are
      if (fixed) { _v.set(0, 0, 0); spin.set(0, 0, 0); }
      pieces.push({ mesh, velocity: _v.clone(), spin, radius: d.radius, center: d.center, part: d.part, name: d.name, rest: fixed, age: 0 });
    }
    this.destroyed = true; this.mesh.visible = false; if (this.overlay) this.overlay.visible = false; if (this.numberMesh) this.numberMesh.visible = false;
    this.glow.visible = false; if (this.shield) this.shield.mesh.visible = false;
    return pieces;
  }

  /**
   * Free this robot's own resources (skeleton texture, sensor and glow materials, shield). Shared geometry and
   * materials stay, and so does the stencilled number plate: it comes from a per-type cache of at most 100 tiny meshes.
   */
  dispose() {
    this.root.removeFromParent(); this.root.userData.robot = null;
    this.skeleton.dispose(); this.sensorMat.dispose(); this.glow.material.dispose(); this.shield?.dispose(); this.shield = null;
    this.destroyed = true; this.onStep = null;
  }
}
