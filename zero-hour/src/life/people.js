// LIFE people: builds and animates residents. One person = one skinned mesh (one draw call, plus one in the
// shadow pass when close) with two levels of detail, one shared material and the shared cloth atlas.
// Who somebody is comes from outfits.js, how they move from moves.js, the body itself from body.js.
import * as THREE from 'three';
import { clothAtlas } from './cloth.js';
import { Body } from './body.js';
import { makeDesign, dress } from './outfits.js';
import { pose, mix, Rig, N, ACTIONS } from './moves.js';
import { angleDelta, mulberry32 } from '../core/util.js';

const NEAR = 10, NEAR_OUT = 12, SHADOW = 20, FADE = 0.4;      // metres: detailed body, back to the light one, casts a shadow; seconds
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _a = new Float32Array(N), _b = new Float32Array(N), _v = new THREE.Vector3();
const newAct = (seed) => ({ name: 'idle', idle: 'rest', speaking: undefined, phase: 0, stride: 1.3, run: 0, moving: 0, seed });
const copyAct = (to, from) => { to.name = from.name; to.idle = from.idle; to.speaking = from.speaking; to.phase = from.phase; to.stride = from.stride; to.run = from.run; to.moving = from.moving; };

/**
 * @param {object} G @param {object} L LIFE context
 */
export function createPeople(G, L) {
  const atlas = clothAtlas(4), designs = new Map(), list = new Set();
  const material = new THREE.MeshStandardMaterial({ name: 'life:people', map: atlas.map, normalMap: atlas.normalMap, roughnessMap: atlas.roughnessMap, roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  material.normalScale.set(0.9, 0.9);
  /** Geometry of a design at a level of detail (built on first use, shared by everyone with the same key). */
  function geometry(key, d, lod) {
    let e = designs.get(key); if (!e) designs.set(key, (e = { near: null, far: null }));
    const k = lod ? 'far' : 'near';
    if (!e[k]) { const b = new Body(atlas, lod, d.shape); dress(b, d); e[k] = b.build(); }
    return e[k];
  }
  const api = {
    material, atlas, list, actions: ACTIONS,
    /**
     * A new person (not yet in the scene: add p.group). o: { seed, role, ...design overrides }.
     * @returns {Person}
     */
    build(o = {}) {
      const { seed = 1, role, ...extra } = o, d = makeDesign(seed, role, extra), key = seed + '|' + (role || '') + '|' + JSON.stringify(extra);
      const p = new Person(G, L, d, material, (lod) => geometry(key, d, lod)); list.add(p); p.onDispose = () => list.delete(p); return p;
    },
    /** Build the bodies of a design now (loading time) instead of when somebody first comes close. */
    prebuild(o = {}) { const { seed = 1, role, ...extra } = o, d = makeDesign(seed, role, extra), key = seed + '|' + (role || '') + '|' + JSON.stringify(extra); geometry(key, d, 1); geometry(key, d, 0); },
    /** Triangles of a design: { near, far } (builds both). */
    triangles(p) { return { near: p.geo(0).index.count / 3, far: p.geo(1).index.count / 3 }; },
    dispose() { for (const p of [...list]) p.dispose(); for (const e of designs.values()) { e.near?.dispose(); e.far?.dispose(); } designs.clear(); material.dispose(); atlas.dispose(); },
  };
  return api;
}

/** One resident. Pose it with place(), setAnim() and walkBy(); call update() every frame. */
export class Person {
  constructor(G, L, design, material, geo) {
    this.G = G; this.L = L; this.design = design; this.geo = geo; this.seed = (design.seed * 1.618) % 40; this.h = design.height;
    this.rig = new Rig(design.shape.shoulder); this.lod = 1;
    const m = this.mesh = new THREE.SkinnedMesh(geo(1), material); m.bindMode = THREE.DetachedBindMode; m.bind(this.rig.skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); m.boundingBox = new THREE.Box3(new THREE.Vector3(-0.9, 0, -0.9), new THREE.Vector3(0.9, 2.1, 0.9));
    m.castShadow = false; m.receiveShadow = true; m.name = 'life:person'; m.raycast = () => {};                       // nothing can be aimed at or hit here
    this.group = new THREE.Group(); this.group.name = 'life:' + (design.role || 'resident'); this.group.add(m); this.group.scale.setScalar(this.h);
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.speed = 0; this._want = 0;
    this.act = newAct(this.seed); this.old = newAct(this.seed); this.fade = 1; this.frame = design.seed % 7; this.dist = 1e9; this.skip = 0;
    /** World point to look at, or null. */
    this.lookAt = null; this._blink = 2 + this.seed % 3; this._t = 0; this._first = true; this._dart = 0; this._dy = 0; this._dp = 0; this._gaze = new THREE.Vector3();
    this.rnd = mulberry32(design.seed * 77 + 5);
    this.update(0, 0);
  }
  /** Stand at (x, y, z) facing yaw (radians, 0 = north, anticlockwise). */
  place(x, y, z, yaw = this.yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.group.position.set(x, y, z); this.group.rotation.y = yaw; }
  /** Say that this frame's place() moved the feet by d metres, at `speed` m/s: drives the stride. */
  walkBy(d, speed) { this._want = speed; const a = this.act; a.phase += d / (a.stride * this.h); }
  /**
   * Change what the person is doing: any of people.actions. o: { idle: rest | pockets | crossed | hips | phone | mug | clipboard, speaking }.
   */
  setAnim(name, o = {}) {
    const a = this.act, demo = name === 'walk' || name === 'hurry'; this.demo = demo ? name : null;
    if (demo) name = 'idle';
    const idle = o.idle ?? (name === a.name ? a.idle : 'rest'); if (name === a.name && idle === a.idle) { if ('speaking' in o) a.speaking = o.speaking; return this; }
    if (!this._first) { copyAct(this.old, a); this.fade = 0; }
    a.name = name; a.idle = idle; a.speaking = o.speaking; return this;
  }
  get anim() { return this.act.name; }
  /** Per frame. dt, now: gameplay time. */
  update(dt, now) {
    if (!this.group.visible && !this._first) return;
    const cam = this.G.camera?.position, d = cam ? Math.hypot(cam.x - this.x, cam.y - this.y - 1, cam.z - this.z) : 0; this.dist = d;
    const lod = this._first ? 1 : this.lod ? (d < NEAR ? 0 : 1) : d > NEAR_OUT ? 1 : 0; if (lod !== this.lod) { this.lod = lod; this.mesh.geometry = this.geo(lod); }
    const sh = d < SHADOW; if (this.mesh.castShadow !== sh) this.mesh.castShadow = sh;
    // distance decides how often the pose is worked out: every frame, every third, every tenth
    const every = d < 26 ? 1 : d < 60 ? 3 : 10; this._acc = (this._acc || 0) + dt; if (!this._first && ++this.frame % every) return; dt = this._acc; this._acc = 0;
    const a = this.act;
    if (this.demo) { const v = this.demo === 'walk' ? 1.25 : 3.2; this.walkBy(v * dt, v); }                             // walking on the spot (gallery)
    const k = 1 - Math.exp(-9 * dt); this.speed += (this._want - this.speed) * (this._first ? 1 : k); if (this.speed < 0.02) this.speed = 0; this._want = 0;
    const v = this.speed / this.h; a.moving = clamp(v / 0.55, 0, 1); a.run = clamp((v - 1.7) / 1.3, 0, 1); a.stride = clamp(0.62 + 0.56 * v, 0.7, 2.35) * (this.design.old ? 0.94 : 1);
    // look: towards a point, or wherever the pose is looking
    const L = this.rig.look; let ly = 0, lp = 0;
    if (this.lookAt) { const dx = this.lookAt.x - this.x, dz = this.lookAt.z - this.z, dy = this.lookAt.y - (this.y + 1.6 * this.h), l = Math.hypot(dx, dz); ly = clamp(angleDelta(this.yaw, Math.atan2(-dx, -dz)), -1.15, 1.15); lp = clamp(-Math.atan2(dy, l), -0.6, 0.5); if (Math.abs(angleDelta(this.yaw, Math.atan2(-dx, -dz))) > 2.1) ly = lp = 0; }
    // the eyes go first and the head follows
    const R = this.rig; R.gaze = null; if (this.lookAt && (ly || lp)) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw), dx = (this.lookAt.x - this.x) / this.h, dz = (this.lookAt.z - this.z) / this.h; R.gaze = this._gaze.set(dx * c - dz * n, (this.lookAt.y - this.y) / this.h, dx * n + dz * c); }
    if ((this._dart -= dt) <= 0) { const g = R.gaze ? 0.05 : 0.26; this._dart = R.gaze ? 0.5 + this.rnd() * 1.8 : 0.7 + this.rnd() * 2.6; this._dy = (this.rnd() - 0.5) * 2 * g; this._dp = (this.rnd() - 0.4) * g; } const kd = 1 - Math.exp(-28 * dt); R.dart.yaw += (this._dy - R.dart.yaw) * kd; R.dart.pitch += (this._dp - R.dart.pitch) * kd;
    const tt = now + this.seed; R.breath = Math.sin(tt * 1.55 + this.seed * 3); const words = a.speaking === true || (a.name === 'talk' && a.speaking !== false) ? clamp(Math.sin(tt * 0.9 + 1) * 2.4 + 1.5, 0, 1) : 0; const mouth = words * clamp(0.45 * Math.sin(tt * 14.3) + 0.35 * Math.sin(tt * 9.1 + 1.3) + 0.3 * Math.sin(tt * 21.7) + 0.25, 0, 1) * 0.13; R.jaw += (mouth - R.jaw) * (1 - Math.exp(-24 * dt));
    const kl = 1 - Math.exp(-3.4 * dt); L.yaw += (ly - L.yaw) * kl; L.pitch += (lp - L.pitch) * kl;
    this._blink -= dt; if (this._blink < -0.16) this._blink = 1.6 + this.rnd() * 4.2; this.rig.blink = this._blink < 0 ? Math.sin(clamp(-this._blink / 0.16, 0, 1) * Math.PI) : 0;
    pose(_a, a, now + this.seed);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / FADE); const o = this.old; o.moving = a.moving; o.run = a.run; o.stride = a.stride; o.phase = a.phase; pose(_b, o, now + this.seed); const e = this.fade * this.fade * (3 - 2 * this.fade); mix(_a, _b, 1 - e); }
    this.rig.solve(_a); this._first = false;
  }
  /** World position of the head (writes out). */
  headPos(out) { const h = this.rig.head; return out.copy(h).multiplyScalar(this.h).applyAxisAngle(UP, this.yaw).add(_v.set(this.x, this.y, this.z)); }
  set visible(v) { this.group.visible = v; }
  get visible() { return this.group.visible; }
  dispose() { this.group.removeFromParent(); this.rig.dispose(); this.onDispose?.(); }
}
const UP = new THREE.Vector3(0, 1, 0);
