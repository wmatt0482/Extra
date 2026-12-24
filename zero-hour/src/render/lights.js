// Pooled dynamic lights.
// Everyone registers *virtual* lights with G.gfx.lights.add(). A fixed pool of real three.js lights (sized by the
// quality preset, never changing between presets so shaders are not recompiled mid-game) is handed to the
// virtual lights that matter most to the camera right now. Hand-over is cross-faded, so nothing pops.
// Lights that lose out report `fade = 0`; the kit draws their emissive mesh, glow sprite and ground pool instead.
import * as THREE from 'three';
import { clamp } from '../core/util.js';

const FADE_IN = 1 / 0.22, FADE_OUT = 1 / 0.3;
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i + seed * 17.3) * (1 - u) + hash(i + 1 + seed * 17.3) * u; };

/**
 * Flicker multiplier for a light at time t.
 * @param {number|boolean|string|{kind?:string, amount?:number, speed?:number}} f flicker spec
 */
export function flickerLevel(f, t, seed) {
  if (!f) return 1;
  let kind = 'buzz', amount = 0.5, speed = 1;
  if (typeof f === 'number') amount = f; else if (typeof f === 'string') kind = f; else if (typeof f === 'object') { kind = f.kind || kind; amount = f.amount ?? amount; speed = f.speed ?? 1; }
  t *= speed;
  switch (kind) {
    case 'fire': return 1 - amount * (0.5 * noise1(t * 7.3, seed) + 0.3 * noise1(t * 17.1, seed + 3) + 0.2 * noise1(t * 2.1, seed + 7));
    case 'pulse': return 1 - amount * (0.5 + 0.5 * Math.cos(t * Math.PI * 2));
    case 'strobe': return (t * 2 + seed) % 1 < 0.5 ? 1 : 1 - amount;
    case 'blink': return (t * 1.1 + hash(seed)) % 1 < 0.45 ? 1 : 0.02;
    case 'broken': {                                   // long dark gaps, stuttering restarts
      const slow = noise1(t * 0.7, seed), fast = noise1(t * 23, seed + 5);
      return slow > 0.55 ? (fast > 0.35 ? 1 : 1 - amount) : (fast > 0.93 ? 0.8 : 1 - amount);
    }
    default: {                                         // 'buzz': mostly on, with short random dips
      const a = noise1(t * 11, seed), b = noise1(t * 3.1, seed + 9);
      return 1 - amount * (a > 0.72 ? (a - 0.72) * 3.2 : 0) - amount * (b > 0.86 ? 0.6 : 0);
    }
  }
}

/**
 * @param {object} G @param {THREE.Scene} scene @param {THREE.Scene} viewScene @param {THREE.Camera} camera
 */
export function createLights(G, scene, viewScene, camera) {
  const WEAPON_AT = new THREE.Vector3(0.16, -0.16, -0.5), VIEW_MAX = 6;      // where the weapon is held in camera space; strongest lamp light on it
  const virtuals = [];
  const group = new THREE.Group(); group.name = 'zh.lightPool'; scene.add(group);
  let points = [], spots = [], shadowSpots = [], viewPts = [];
  let cfg = { points: 0, spots: 0, shadowSpots: 0, spotShadowMap: 1024, viewLights: 2, shadows: true };
  let seedCounter = 1, frame = 0, active = 0, snap = true;
  const lastCam = new THREE.Vector3(1e9, 0, 0), fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), camInv = new THREE.Matrix4();
  // muzzle flash: one dedicated light in each scene
  const muzzle = new THREE.PointLight(0xffffff, 0, 14, 2); muzzle.name = 'zh.muzzle'; scene.add(muzzle);
  const viewMuzzle = new THREE.PointLight(0xffffff, 0, 3, 2); viewMuzzle.name = 'zh.viewMuzzle'; viewMuzzle.position.set(0.14, -0.06, -0.75); viewScene.add(viewMuzzle);
  let muzzleI = 0;

  function clearPool() {
    for (const s of [...points, ...spots, ...shadowSpots]) { if (s.v) { s.v._slot = null; s.v.fade = 0; } group.remove(s.light); if (s.light.target) group.remove(s.light.target); s.light.shadow?.map?.dispose(); s.light.dispose(); }
    for (const l of viewPts) { viewScene.remove(l.light); l.light.dispose(); }
    points = []; spots = []; shadowSpots = []; viewPts = [];
  }
  /** Build the real pool. Changing these counts recompiles lit shaders, so only call on a quality change. */
  function configure(next) {
    cfg = { ...cfg, ...next };
    clearPool();
    for (let i = 0; i < cfg.points; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.name = 'zh.point' + i; group.add(l); points.push({ light: l, v: null, w: 0 }); }
    const mkSpot = (i, shadow) => {
      const l = new THREE.SpotLight(0xffffff, 0, 10, 0.6, 0.5, 2); l.name = (shadow ? 'zh.shadowSpot' : 'zh.spot') + i; group.add(l, l.target);
      if (shadow) { l.castShadow = true; l.shadow.mapSize.set(cfg.spotShadowMap, cfg.spotShadowMap); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.shadow.camera.near = 0.15; }
      return { light: l, v: null, w: 0, shadow, lastPos: new THREE.Vector3(), lastDir: new THREE.Vector3() };
    };
    for (let i = 0; i < cfg.spots; i++) spots.push(mkSpot(i, false));
    if (cfg.shadows) for (let i = 0; i < cfg.shadowSpots; i++) shadowSpots.push(mkSpot(i, true));
    else for (let i = 0; i < cfg.shadowSpots; i++) spots.push(mkSpot(cfg.spots + i, false));
    for (let i = 0; i < cfg.viewLights; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.name = 'zh.viewPoint' + i; viewScene.add(l); viewPts.push({ light: l, src: null, i: 0 }); }
    snap = true;
  }

  /**
   * Register a virtual light.
   * @param {{ type?:'point'|'spot', pos:THREE.Vector3|number[], dir?:THREE.Vector3|number[], angle?:number, penumbra?:number,
   *   color?:number|string|THREE.Color, intensity?:number, range?:number, priority?:number, flicker?:any, castShadow?:boolean }} desc
   * @returns handle { type, pos, dir, color, intensity, range, angle, penumbra, priority, flicker, castShadow, enabled, fade (0..1: share shown by a real light), level (flicker multiplier), remove() }
   */
  function add(desc = {}) {
    const vec = (v, d) => (v && v.isVector3 ? v.clone() : Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : d);
    const h = {
      type: desc.type === 'spot' ? 'spot' : 'point',
      pos: vec(desc.pos, new THREE.Vector3()), dir: vec(desc.dir, new THREE.Vector3(0, -1, 0)).normalize(),
      color: new THREE.Color(desc.color ?? 0xffffff), intensity: desc.intensity ?? 20, range: desc.range ?? 12,
      angle: desc.angle ?? 0.6, penumbra: desc.penumbra ?? 0.55, priority: desc.priority ?? 0, flicker: desc.flicker || 0,
      castShadow: !!desc.castShadow, enabled: desc.enabled !== false, fade: 0, level: 1,
      _slot: null, _score: 0, _want: false, _wasOn: false, _instant: false, _seed: seedCounter++,
      remove() { const i = virtuals.indexOf(h); if (i >= 0) virtuals.splice(i, 1); if (h._slot) { h._slot.v = null; h._slot.w = 0; h._slot.light.intensity = 0; h._slot = null; } h.fade = 0; },
    };
    virtuals.push(h);
    return h;
  }

  // fixed-size "top N" pickers (no allocation per frame)
  const pick = { p: [], s: [], ss: [] };
  function consider(list, n, v) {
    if (n <= 0) return;
    let i = list.length;
    if (i < n) list.push(v); else if (list[n - 1]._score >= v._score) return; else { i = n - 1; list[i] = v; }
    while (i > 0 && list[i - 1]._score < list[i]._score) { const t = list[i - 1]; list[i - 1] = list[i]; list[i] = t; i--; }
  }
  function assign(slots, wanted, dt) {
    for (let i = 0; i < wanted.length; i++) wanted[i]._want = true;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s.v) continue;
      if (s.v._want && s.v.enabled) s.w = Math.min(1, s.w + dt * FADE_IN);
      else { s.w -= dt * FADE_OUT; if (s.w <= 0 || snap) { s.w = 0; s.v._slot = null; s.v.fade = 0; s.v = null; } }
    }
    for (let i = 0; i < wanted.length; i++) {
      const v = wanted[i];
      if (v._slot) continue;
      let slot = null;
      for (let k = 0; k < slots.length; k++) if (!slots[k].v) { slot = slots[k]; break; }
      if (!slot && v._instant) {                                  // a flash cannot wait for a fade-out: take the weakest outgoing slot
        for (let k = 0; k < slots.length; k++) { const s = slots[k]; if (!s.v._want && (!slot || s.w < slot.w)) slot = s; }
        if (slot) { slot.v._slot = null; slot.v.fade = 0; }
      }
      if (slot) { slot.v = v; slot.w = snap || v._instant ? 1 : 0; v._slot = slot; }
    }
  }
  function drive(slots, time) {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i], l = s.light, v = s.v;
      if (!v) { if (l.intensity !== 0) l.intensity = 0; continue; }
      const w = s.w * s.w * (3 - 2 * s.w);
      v.fade = w;
      l.color.copy(v.color); l.intensity = v.intensity * v.level * w; l.distance = v.range; l.position.copy(v.pos);
      if (l.isSpotLight) {
        l.angle = v.angle; l.penumbra = v.penumbra;
        l.target.position.copy(v.pos).add(v.dir);
        if (s.shadow) {
          const moved = s.lastPos.distanceToSquared(v.pos) > 1e-4 || s.lastDir.distanceToSquared(v.dir) > 1e-5;
          if (moved || (frame + i) % 3 === 0) { l.shadow.needsUpdate = true; s.lastPos.copy(v.pos); s.lastDir.copy(v.dir); }
          l.shadow.camera.far = Math.max(1, v.range);
        }
      }
      active++;
    }
  }

  /** Per-frame update. `dt` real seconds, `time` gameplay seconds (drives flicker so it pauses with the game). */
  function update(dt, time) {
    frame++; active = 0;
    const cp = camera.position;
    if (lastCam.distanceToSquared(cp) > 400) snap = true;      // teleport or cut: no cross-fade
    lastCam.copy(cp);
    camera.getWorldDirection(fwd);
    pick.p.length = 0; pick.s.length = 0; pick.ss.length = 0;
    for (let i = 0; i < virtuals.length; i++) {
      const v = virtuals[i];
      v._want = false;
      v.level = v.flicker ? flickerLevel(v.flicker, time, v._seed) : 1;
      const on = v.enabled && v.intensity > 0;
      v._instant = on && !v._wasOn;                               // switched on this frame (a flash, a lamp getting power): no fade-in
      v._wasOn = on;
      if (!on) { v._score = 0; continue; }
      tmp.copy(v.pos).sub(cp);
      const d = tmp.length(), r = v.range;
      if (d > r + 140) { v._score = 0; continue; }
      const edge = Math.max(0, d - r * 0.6);                    // distance to the bright part of the light
      let score = (1 + v.priority * 1.5) * (r + 4) / (edge + 6);
      if (d > r && tmp.dot(fwd) < -r) score *= 0.35;           // wholly behind the camera
      if (v._slot) score *= 1.3;                                // keep what we have unless clearly beaten
      v._score = score;
      if (v.type === 'point') consider(pick.p, points.length, v);
      else if (v.castShadow && shadowSpots.length) consider(pick.ss, shadowSpots.length, v);
      else consider(pick.s, spots.length, v);
    }
    // shadow-casting spots that missed a shadow slot still compete for a plain one
    if (shadowSpots.length) for (let i = 0; i < virtuals.length; i++) { const v = virtuals[i]; if (v.type === 'spot' && v.castShadow && v._score > 0 && pick.ss.indexOf(v) < 0) consider(pick.s, spots.length, v); }
    assign(points, pick.p, dt); assign(spots, pick.s, dt); assign(shadowSpots, pick.ss, dt);
    snap = false;
    drive(points, time); drive(spots, time); drive(shadowSpots, time);
    // muzzle flash decay
    if (muzzleI > 0.001) {
      muzzleI *= Math.exp(-dt * 26);
      muzzle.intensity = muzzleI; viewMuzzle.intensity = muzzleI * 0.05;
      muzzle.position.copy(cp).addScaledVector(fwd, 0.9); muzzle.position.y -= 0.12;
    } else if (muzzle.intensity !== 0) { muzzleI = 0; muzzle.intensity = 0; viewMuzzle.intensity = 0; }
    // first-person layer: mirror the point lights that hit the camera hardest, in camera space
    if (viewPts.length) {
      camInv.copy(camera.matrixWorld).invert();
      for (let k = 0; k < viewPts.length; k++) { viewPts[k].src = null; viewPts[k].i = 0; }
      for (let i = 0; i < points.length; i++) {
        const s = points[i]; if (!s.v || s.w <= 0) continue;
        const d2 = s.light.position.distanceToSquared(cp), r = s.light.distance;
        if (d2 > r * r) continue;
        const irr = s.light.intensity / (d2 + 0.5);
        for (let k = 0; k < viewPts.length; k++) if (irr > viewPts[k].i) { for (let m = viewPts.length - 1; m > k; m--) { viewPts[m].src = viewPts[m - 1].src; viewPts[m].i = viewPts[m - 1].i; } viewPts[k].src = s.light; viewPts[k].i = irr; break; }
      }
      for (let k = 0; k < viewPts.length; k++) {
        const vp = viewPts[k], l = vp.light;
        if (!vp.src) { l.intensity *= Math.exp(-dt * 10); if (l.intensity < 1e-3) l.intensity = 0; continue; }
        // held at least 1.2 m from the weapon and dimmed to at most about twice the sun, so that no lamp burns it out;
        // a new lamp fades in at its own place (sliding over from the old one would pass right through the weapon)
        tmp.copy(vp.src.position).applyMatrix4(camInv).sub(WEAPON_AT);
        const d = Math.max(0.01, tmp.length()), far = Math.max(1.2, d), want = Math.min(vp.src.intensity, VIEW_MAX * far * far);
        l.position.copy(tmp).multiplyScalar(far / d).add(WEAPON_AT);
        if (vp.shown !== vp.src) { vp.shown = vp.src; l.intensity = 0; }
        l.color.copy(vp.src.color); l.intensity += (want - l.intensity) * clamp(dt * 9, 0, 1); l.distance = vp.src.distance + 1.2;
      }
    }
  }

  return {
    add, update, configure, virtuals,
    /** Fire the muzzle light (world and first-person layer). Decays in about 100 ms. */
    muzzleFlash(hex, intensity) { muzzle.color.set(hex); viewMuzzle.color.set(hex); muzzleI = Math.max(muzzleI, intensity); },
    /** Skip the cross-fade on the next update (after a teleport or a cut). */
    snap() { snap = true; },
    get active() { return active; },
    get count() { return virtuals.length; },
    get pool() { return points.length + spots.length + shadowSpots.length; },
    /** After a lost context: shadow maps must be redrawn. */
    rebuild() { for (const s of shadowSpots) { s.light.shadow.map?.dispose(); s.light.shadow.map = null; s.light.shadow.needsUpdate = true; } },
    dispose() { clearPool(); scene.remove(group, muzzle); viewScene.remove(viewMuzzle); },
  };
}
