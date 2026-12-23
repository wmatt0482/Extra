// LIFE vehicles: turns the designs in vehkinds.js into kit geometry. Two outputs:
//   emit(kit, kind, opts)   static: straight into the kit's batches, same signature, collision and hazard lamps
//                           as kit.vehicle, so the kit can use it for parked and abandoned cars
//   build(kind, opts)       dynamic: a Group (one mesh per material) with spinning, steering wheels and lamps
//                           that work (head, tail / brake, indicators, beacons) for traffic.js to drive
import * as THREE from 'three';
import { Parts, boxUV } from './geo.js';
import { design, addWheel, DIMS, CAR_COLORS } from './vehkinds.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const LAMP = {                                   // lit colour, unlit colour, glow size
  h: { on: [3.2, 2.9, 2.4], off: [0.3, 0.32, 0.33], size: 0.8, glow: [1.0, 0.92, 0.78] },
  t: { on: [1.1, 0.05, 0.03], hot: [3.4, 0.14, 0.07], off: [0.16, 0.012, 0.01], size: 0.34, glow: [1.0, 0.07, 0.04] },
  i: { on: [3.2, 1.35, 0.1], off: [0.22, 0.1, 0.02], size: 0.3, glow: [1.0, 0.45, 0.04] },
  b: { on: [3.4, 1.6, 0.12], off: [0.26, 0.12, 0.02], size: 0.62, glow: [1.0, 0.5, 0.05] },
};

/** Material spec per part role. merged = fewer distinct materials (moving vehicles: fewer draw calls). */
function specs(o, merged) {
  const paint = (color) => ({ name: 'metal_painted', color, roughness: 0.32, metalness: 0.55 }), matte = (color) => ({ name: 'rubber', color });
  const c = o.color || '#8a8d90', dark = merged ? matte('#17181b') : { name: 'plastic', color: '#141518', roughness: 0.6 };
  return {
    paint: paint(c), body: paint(o.bodyColor || c), skirt: paint(o.color2 || c), band: paint(o.bandColor || '#d8641c'), band2: paint('#18324d'), glass: 'screen', dark,
    lensW: merged ? paint('#dfe6ea') : { name: 'plastic', color: '#dfe6ea', roughness: 0.2 }, lensA: merged ? paint('#c96a12') : { name: 'plastic', color: '#c96a12', roughness: 0.2 }, lensR: merged ? paint('#7a1010') : { name: 'plastic', color: '#7a1010', roughness: 0.2 },
    tyre: matte('#111113'), rim: merged ? matte(o.rimColor || '#a9adb2') : { name: 'steel_brushed', color: o.rimColor || '#8d9196' }, rimDark: matte('#1c1d20'),
    chrome: merged ? paint('#cfd4d8') : 'chrome', hazard: 'hazard_stripes', ladder: paint('#b9bcc0'), cone: paint('#e2571c'), crate: merged ? matte('#8a6a45') : 'cardboard', tarp: merged ? matte('#2c4a6e') : 'tarp',
  };
}

/**
 * @param {object} G game context (needs G.kit for build(); emit() takes the kit it is given)
 */
export function createVehicles(G) {
  const cache = new Map();
  /** Finished geometry per role for a design (cached): { D, list: [{ role, geometry, uv: Map }] }. */
  function parts(kind, o, withWheels) {
    const detail = o.detail ?? 1, key = [kind, detail, withWheels ? 1 : 0, o.livery || '', o.cargo === false ? 0 : 1, o.dest || ''].join('|');
    let c = cache.get(key);
    if (!c) {
      const D = design(kind, { ...o, detail });
      if (withWheels) for (const w of D.wheels) { _m.compose(_v.set(w.x, w.y, w.z), _q.setFromEuler(_e.set(w.z * 1.7 + w.x, w.side < 0 ? Math.PI : 0, 0, 'YXZ')), _s); addWheel(D.P, w.R, w.w, _m, detail); }
      cache.set(key, (c = { D, list: D.P.list().map((p) => ({ role: p.spec, geometry: p.geometry, uv: new Map() })) }));
    }
    return c;
  }
  function emitParts(core, c, S) {
    for (const p of c.list) {
      const mr = core.mat(S[p.role] || S.dark), tile = mr.tile || 1;
      let uv = p.uv.get(tile); if (!uv) p.uv.set(tile, (uv = new THREE.BufferAttribute(boxUV(p.geometry, tile), 2)));
      p.geometry.setAttribute('uv', uv); core.geometry(mr, p.geometry, null);
    }
  }
  const defaults = (kind, o, r) => ({
    ...o,
    color: o.color || (kind === 'bus' || kind === 'shuttle' ? '#e4e2d8' : kind === 'truck' ? '#d5d3cc' : kind === 'utility' ? '#e6e3d8' : CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]),
    color2: o.color2 || (kind === 'bus' || kind === 'shuttle' ? '#1f6f78' : undefined), rimColor: o.rimColor || (kind === 'bus' || kind === 'shuttle' || kind === 'truck' || kind === 'utility' ? '#c9c7bf' : undefined),
  });

  const api = {
    DIMS, CAR_COLORS, kinds: Object.keys(DIMS),
    /**
     * Static vehicle in the kit's current frame: the drop-in for kit.vehicle(kind, opts).
     * opts: { pos, rotY, color, lights: 'off'|'hazard'|'on', detail: 0|1 (default 0), livery, collide: false to skip collision }
     */
    emit(kit, kind, o = {}) {
      const core = kit.core, pos = o.pos || [0, 0, 0], r = core.rng(`v${kind}${pos[0]},${pos[2]}`), k = DIMS[kind] ? kind : 'sedan';
      const oo = defaults(k, o, r), c = parts(k, { ...oo, detail: o.detail ?? 0 }, true), D = c.D, hz = D.dims.L / 2;
      core.push({ pos, rotY: o.rotY || 0 });
      emitParts(core, c, specs(oo, false));
      for (const s of D.signs) kit.sign?.({ ...s, light: false });
      if (o.collide !== false) for (const b of D.col) core.colBox(b[0], b[1], b[2], b[3], b[4], b[5], 0, 'metal');
      if (o.lights === 'hazard') for (const sx of [-1, 1]) for (const z of [-hz - 0.02, hz + 0.02]) kit.light?.({ kind: 'hazard', pos: [sx * (D.dims.W / 2 - 0.2), 0.72, z], always: true, color: 0xff8a1a, flicker: 'blink', pool: false, virtual: sx > 0 && z < 0, intensity: 6, range: 6 });
      if (o.lights === 'on') for (const l of D.lamps) if (l.id === 'h' || l.id === 't') kit.light?.({ kind: 'hazard', pos: [l.p[0], l.p[1], l.p[2] + l.n[2] * 0.06], always: true, color: l.id === 'h' ? 0xfff0d8 : 0xff2a1c, flicker: null, glow: l.id === 'h' ? 0.6 : 0.3, pool: false, virtual: false, intensity: 0 });
      core.pop();
      return D.dims;
    },
    /** Replace kit.vehicle with emit() for the kinds LIFE builds (other kinds fall through to the kit's stand-in). */
    install(kit) {
      if (!kit?.vehicle || kit.vehicle.life) return false;
      const standIn = kit.vehicle;
      kit.vehicle = (kind, o = {}) => (DIMS[kind] ? api.emit(kit, kind, o) : standIn(kind, o));
      kit.vehicle.life = true; kit.vehicle.standIn = standIn;
      return true;
    },
    /**
     * Moving vehicle. opts: { color, color2, livery, detail, dest }.
     * @returns {Vehicle}
     */
    build(kind, o = {}) {
      const kit = G.kit, core = kit.core, k = DIMS[kind] ? kind : 'sedan', oo = defaults(k, o, core.rng('life.' + kind + (o.seed || 0)));
      const c = parts(k, oo, false), D = c.D, S = specs(oo, true);
      const group = core.capture(() => { emitParts(core, c, S); for (const s of D.signs) kit.sign?.({ ...s, light: false }); });
      group.name = 'life:' + kind;
      for (const m of group.children) { m.castShadow = m.material === core.mat(S.paint).mat; m.frustumCulled = true; }
      // wheels: one geometry, one material (the kit's tinted rubber), one instanced mesh
      const w0 = D.wheels[0], WP = new Parts(); addWheel(WP, w0.R, w0.w, new THREE.Matrix4(), oo.detail ?? 1);
      const rub = core.mat(S.tyre), wg = mergeColoured(WP.list(), (role) => core.mat(S[role]).tint || [1, 1, 1], rub.tile || 1);
      const wheels = new THREE.InstancedMesh(wg, rub.mat, D.wheels.length); wheels.castShadow = false; wheels.receiveShadow = true; wheels.frustumCulled = false; wheels.name = 'life:wheels';
      group.add(wheels);
      // lamps: unlit quads just proud of the lenses; colours are rewritten when a lamp changes state
      const lg = new THREE.BufferGeometry(), n = D.lamps.length, pos = new Float32Array(n * 12), col = new Float32Array(n * 12), idx = [];
      D.lamps.forEach((l, i) => {
        const nx = l.n[0], ny = l.n[1], nz = l.n[2], up = ny > 0.9 ? [0, 0, -1] : [0, 1, 0], rx = up[1] * nz - up[2] * ny, ry = up[2] * nx - up[0] * nz, rz = up[0] * ny - up[1] * nx, rl = Math.hypot(rx, ry, rz) || 1;
        const R = [rx / rl * l.w / 2, ry / rl * l.w / 2, rz / rl * l.w / 2], U = [up[0] * l.h / 2, up[1] * l.h / 2, up[2] * l.h / 2], cx = l.p[0] + nx * 0.012, cy = l.p[1] + ny * 0.012, cz = l.p[2] + nz * 0.012;
        const Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let q = 0; q < 4; q++) { const a = Q[q][0], b = Q[q][1], o3 = (i * 4 + q) * 3; pos[o3] = cx + R[0] * a + U[0] * b; pos[o3 + 1] = cy + R[1] * a + U[1] * b; pos[o3 + 2] = cz + R[2] * a + U[2] * b; }
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3, i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
      });
      const colAttr = new THREE.BufferAttribute(col, 3); colAttr.setUsage(THREE.DynamicDrawUsage);
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('color', colAttr); lg.setIndex(idx);
      const lampMesh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })); lampMesh.name = 'life:lamps'; lampMesh.castShadow = false; group.add(lampMesh);
      return new Vehicle(G, kind, group, D, wheels, lampMesh);
    },
    dispose() { for (const c of cache.values()) for (const p of c.list) p.geometry.dispose(); cache.clear(); },
  };
  return api;
}

/** One BufferGeometry (position, normal, uv, color) from a Parts list. */
function mergeColoured(list, colourOf, tile) {
  let n = 0; for (const p of list) n += p.geometry.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3); let o = 0;
  for (const p of list) {
    const g = p.geometry, c = colourOf(p.spec), k = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(boxUV(g, tile), o * 2);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = c[0]; col[(o + i) * 3 + 1] = c[1]; col[(o + i) * 3 + 2] = c[2]; }
    o += k; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/** A moving vehicle built by createVehicles().build(). Pose it with place(); set .lights and call update() every frame. */
export class Vehicle {
  constructor(G, kind, group, D, wheels, lampMesh) {
    this.G = G; this.kind = kind; this.group = group; this.dims = D.dims; this.design = D; this.wheels = wheels; this.lampMesh = lampMesh;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.steer = 0; this.roll = 0; this.pitch = 0; this.spin = 0;
    /** Lamp switches: head, tail (side lights), brake (0..1), left, right, hazard, beacon. */
    this.lights = { head: false, tail: false, brake: 0, left: false, right: false, hazard: false, beacon: false };
    this.tris = 0; group.traverse((m) => { if (m.isMesh) this.tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); });
    this._key = ''; this._light = null; this._sin = 0; this._cos = 1;
    this.place(0, 0, 0, 0); this._wheels(); this._lamps(0, true);
  }
  /** Put the vehicle at (x, y, z) on the ground facing yaw (radians, 0 = north, counter-clockwise). */
  place(x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw; this._sin = Math.sin(yaw); this._cos = Math.cos(yaw);
    const g = this.group; g.position.set(x, y, z); g.rotation.set(this.pitch, yaw, this.roll, 'YXZ');
  }
  /** Roll the wheels by a travelled distance (metres, forward positive). */
  travel(d) { this.spin += d; }
  /** Local point -> world (writes out). */
  world(p, out) { out.x = this.x + p[0] * this._cos + p[2] * this._sin; out.y = this.y + p[1]; out.z = this.z - p[0] * this._sin + p[2] * this._cos; return out; }
  _wheels() {
    const W = this.design.wheels;
    for (let i = 0; i < W.length; i++) {
      const w = W[i];
      _e.set(w.side * (-this.spin / w.R), (w.front ? this.steer : 0) + (w.side < 0 ? Math.PI : 0), 0, 'YXZ');
      _m.compose(_v.set(w.x, w.y, w.z), _q.setFromEuler(_e), _s); this.wheels.setMatrixAt(i, _m);
    }
    this.wheels.instanceMatrix.needsUpdate = true;
  }
  _lamps(now, force) {
    const L = this.lights, blink = Math.floor(now * 2.6) % 2 === 0, flash = Math.floor(now * 5) % 4;
    const key = (L.head ? 1 : 0) + (L.tail ? 2 : 0) + (L.brake > 0.5 ? 4 : 0) + ((L.left || L.hazard) && blink ? 8 : 0) + ((L.right || L.hazard) && blink ? 16 : 0) + (L.beacon ? 32 + flash * 64 : 0);
    if (key === this._key && !force) return; this._key = key;
    const col = this.lampMesh.geometry.attributes.color, lamps = this.design.lamps;
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i], d = LAMP[l.id]; let c = d.off;
      if (l.id === 'h') { if (L.head) c = d.on; } else if (l.id === 't') { if (L.brake > 0.5) c = d.hot; else if (L.tail || L.head) c = d.on; }
      else if (l.id === 'i') { if (((l.side < 0 ? L.left : L.right) || L.hazard) && blink) c = d.on; }
      else if (l.id === 'b') { if (L.beacon && (flash === (l.side > 0 ? 0 : 2) || flash === (l.end > 0 ? 1 : 3))) c = d.on; }
      l.lit = c !== d.off; l.hot = c === d.hot;
      for (let q = 0; q < 4; q++) col.setXYZ(i * 4 + q, c[0], c[1], c[2]);
    }
    col.needsUpdate = true;
  }
  /**
   * Per frame: wheels, lamp states, glows and the headlamp light.
   * @param {object} glow LIFE glow batch (may be null) @param {number} now gameplay time @param {boolean} near draw glows / lights this frame
   */
  update(glow, now, near = true) {
    this._wheels(); this._lamps(now, false);
    const L = this.lights;
    if (glow && near) {
      const lamps = this.design.lamps, fx = -this._sin, fz = -this._cos;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i]; if (!l.lit) continue;
        const d = LAMP[l.id], p = this.world(l.p, _v), k = l.hot ? 2.2 : l.id === 'h' ? 1.7 : 1, dx = l.n[0] * this._cos + l.n[2] * this._sin, dz = -l.n[0] * this._sin + l.n[2] * this._cos;
        if (l.id === 'b') glow.sprite(p.x, p.y + 0.05, p.z, d.size, d.glow[0] * 1.6, d.glow[1] * 1.6, d.glow[2] * 1.6);
        else glow.sprite(p.x + dx * 0.05, p.y, p.z + dz * 0.05, d.size, d.glow[0] * k, d.glow[1] * k, d.glow[2] * k, dx * 1.5, l.n[1], dz * 1.5);
      }
      if (L.head) { const hz = this.dims.L / 2 + 5.2; glow.pool(this.x + fx * hz, this.y + 0.03, this.z + fz * hz, 5.6, 2.6, this.yaw, 0.42, 0.4, 0.33); }
      if (L.brake > 0.5) { const hz = this.dims.L / 2 + 1.0; glow.pool(this.x - fx * hz, this.y + 0.03, this.z - fz * hz, 1.6, 1.4, this.yaw, 0.3, 0.02, 0.01); }
    }
    // one pooled spot light for the headlamps (the graphics stream decides whether it becomes a real light)
    const add = this.G.gfx?.lights?.add;
    if (add) {
      const want = L.head && near;
      if (want && !this._light) this._light = add({ type: 'spot', pos: new THREE.Vector3(), dir: new THREE.Vector3(0, -0.2, -1), angle: 0.62, color: 0xfff0d8, intensity: 150, range: 30, priority: 1 });
      if (this._light) {
        this._light.enabled = want;
        if (want) { const hz = this.dims.L / 2; this._light.pos.set(this.x - this._sin * hz, this.y + 0.85, this.z - this._cos * hz); if (this._light.dir) this._light.dir.set(-this._sin, -0.16, -this._cos).normalize(); }
      }
    }
  }
  /** Remove from the scene and free what belongs to this vehicle alone. */
  dispose() { this._light?.remove?.(); this.group.removeFromParent(); this.group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); this.lampMesh.material.dispose(); }
}
