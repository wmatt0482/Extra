// G.vfx: pooled, instanced effects for energy combat. Four draw calls carry everything (additive particles,
// alpha particles, beams, decals) plus a few pooled lights and text sprites. Energy only: sparks, scorches,
// arcs and smoke. All timing is gameplay time, so slow motion slows the effects too.
//   G.vfx.impact(point, normal, surface, { color, scale, decal })   G.vfx.tracer(from, to, hex, { kind })
//   G.vfx.explosion(pos, radius, { color })                         G.vfx.textPop(pos, text, hex)
import * as THREE from 'three';
import { ParticleBatch, BeamBatch, DecalBatch } from '../player/fx/batches.js';
import { makeParticleAtlas, makeDecalAtlas, FRAME, DECAL } from '../player/fx/atlas.js';

const ENERGY = 0x5fe0ff;
// what a surface throws back when an energy bolt hits it: dust colour, chips, sparks, decal, puff size
const SURFACES = {
  concrete: { dust: [0.62, 0.6, 0.57], chips: 4, sparks: 4, decal: 'burn', puff: 1 },
  asphalt: { dust: [0.27, 0.27, 0.28], chips: 4, sparks: 4, decal: 'burn', puff: 0.9 },
  brick: { dust: [0.58, 0.32, 0.25], chips: 5, sparks: 3, decal: 'burn', puff: 1.1 },
  tile: { dust: [0.82, 0.82, 0.8], chips: 5, sparks: 4, decal: 'crack', puff: 0.7 },
  gravel: { dust: [0.5, 0.47, 0.42], chips: 7, sparks: 2, decal: null, puff: 1.2 },
  metal: { dust: [0.32, 0.32, 0.34], chips: 0, sparks: 14, decal: 'scorch', puff: 0.35 },
  grate: { dust: [0.3, 0.3, 0.32], chips: 0, sparks: 14, decal: null, puff: 0.3 },
  wood: { dust: [0.46, 0.34, 0.21], chips: 6, sparks: 2, decal: 'burn', puff: 0.9 },
  dirt: { dust: [0.37, 0.29, 0.2], chips: 6, sparks: 0, decal: null, puff: 1.5 },
  grass: { dust: [0.3, 0.33, 0.18], chips: 5, sparks: 0, decal: null, puff: 1.2 },
  glass: { dust: [0.85, 0.9, 0.95], chips: 8, sparks: 4, decal: 'crack', puff: 0.4, shards: true },
  plastic: { dust: [0.2, 0.2, 0.21], chips: 3, sparks: 3, decal: 'scorch', puff: 0.6 },
  carpet: { dust: [0.4, 0.36, 0.32], chips: 0, sparks: 0, decal: 'scorch', puff: 1 },
  robot: { dust: [0.16, 0.16, 0.17], chips: 2, sparks: 16, decal: null, puff: 0.3 },
  shield: { dust: [0, 0, 0], chips: 0, sparks: 0, decal: null, puff: 0 },
};
const MATS = { concrete: [0.6, 0.58, 0.55], metal: [0.25, 0.26, 0.28], wood: [0.45, 0.32, 0.2], glass: [0.8, 0.9, 0.95], robot: [0.75, 0.74, 0.7], brick: [0.55, 0.3, 0.24], dirt: [0.35, 0.27, 0.19], plastic: [0.18, 0.18, 0.2] };

const _c = new THREE.Color(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _dn = new THREE.Vector3(0, -1, 0);
const rnd = Math.random, rs = () => rnd() * 2 - 1;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** hex or [r,g,b] -> linear rgb written into out (array of 3) */
function rgb(c, out) { if (Array.isArray(c)) { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; } else { _c.setHex(c ?? ENERGY); out[0] = _c.r; out[1] = _c.g; out[2] = _c.b; } return out; }

export default {
  name: 'vfx', always: false,
  /** @param {object} G */
  init(G) {
    const scene = G.scene || G.gfx?.scene;
    const atlas = makeParticleAtlas(), decalAtlas = makeDecalAtlas();
    const add = new ParticleBatch(1500, atlas, true), alp = new ParticleBatch(700, atlas, false);
    const beams = new BeamBatch(260), decals = new DecalBatch(160, decalAtlas);
    const root = new THREE.Group(); root.name = 'vfx'; root.matrixAutoUpdate = false;
    root.add(decals.mesh, alp.mesh, add.mesh, beams.mesh);
    scene?.add(root);
    const k = [0, 0, 0], k2 = [0, 0, 0];
    let ambient = 0.6, flashScale = 1, lastTod = null;

    // --- tracers and arcs (rebuilt into the beam batch each frame) -----------------------------------
    const TR = 64, tr = []; for (let i = 0; i < TR; i++) tr.push({ on: false, a: new THREE.Vector3(), b: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, head: 0, speed: 0, seg: 0, life: 0, age: 0, r: 0, g: 0, b2: 0, w: 0.03, kind: 0 });
    const ARC = 16, SEG = 10, arcs = []; for (let i = 0; i < ARC; i++) arcs.push({ on: false, a: new THREE.Vector3(), b: new THREE.Vector3(), pts: new Float32Array((SEG + 1) * 3), life: 0, age: 0, tick: 0, r: 0, g: 0, b2: 0, w: 0.02, jit: 0.2 });
    const imm = new Float32Array(96 * 10); let immN = 0;

    function jitter(a) {
      const p = a.pts; _v.subVectors(a.b, a.a); const len = _v.length();
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG, e = Math.sin(t * Math.PI) * a.jit * Math.min(1, len * 0.4 + 0.2);
        p[i * 3] = a.a.x + _v.x * t + rs() * e; p[i * 3 + 1] = a.a.y + _v.y * t + rs() * e; p[i * 3 + 2] = a.a.z + _v.z * t + rs() * e;
      }
    }

    // --- lights -----------------------------------------------------------------------------------------
    const lights = [];
    function flashLight(pos, hex, intensity, range, dur) {
      if (!G.gfx?.lights?.add) return;
      let L = null;
      for (const l of lights) if (l.t >= l.dur) { L = l; break; }
      if (!L) {
        if (lights.length >= 4) { L = lights[0]; for (const l of lights) if (l.dur - l.t < L.dur - L.t) L = l; }
        else { L = { h: G.gfx.lights.add({ type: 'point', pos: pos.clone(), color: hex, intensity: 0, range, priority: 6 }), t: 1, dur: 1, peak: 0 }; lights.push(L); }
      }
      L.t = 0; L.dur = dur; L.peak = intensity * flashScale;
      const h = L.h; h.pos.copy(pos);
      if (h.color?.setHex) h.color.setHex(hex); else if ('color' in h) h.color = hex; else h.light?.color.setHex(hex);
      if ('range' in h) h.range = range; else if (h.light) h.light.distance = range;
      setLight(L, L.peak);
    }
    function setLight(L, v) { const h = L.h; if ('intensity' in h) h.intensity = v; else if (h.light) h.light.intensity = v; h.enabled = v > 0.001; }

    // --- text pops --------------------------------------------------------------------------------------
    const POPS = 14, pops = [];
    function makePop() {
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 64;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false });
      const sp = new THREE.Sprite(mat); sp.visible = false; sp.renderOrder = 40; sp.userData.vfx = true; root.add(sp);
      return { sp, cv, tex, ctx: cv.getContext('2d'), age: 1, life: 0, vx: 0, vy: 0, vz: 0, scale: 1, text: '' };
    }

    const vfx = G.vfx = {
      FRAME, root,
      /** Live counts, for tests and the perf overlay. */
      get counts() { return { additive: add.n, alpha: alp.n, beams: beams.n, decals: decals.live, tracers: tr.filter((t) => t.on).length, pops: pops.filter((p) => p.age < p.life).length }; },
      /**
       * A hit on a surface: flash, sparks, dust, chips and a scorch mark, chosen by surface type.
       * @param {THREE.Vector3} point @param {THREE.Vector3} normal
       * @param {string} surface a physics surface name, or 'robot' / 'shield' for machines
       * @param {{ color?:number, scale?:number, decal?:boolean }} [o]
       */
      impact(point, normal, surface = 'concrete', o = {}) {
        if (surface === 'water') return vfx.splash(point, o.scale ?? 1);
        const sf = SURFACES[surface] || SURFACES.concrete, sc = o.scale ?? 1, cam = G.camera;
        const dist = cam ? cam.position.distanceTo(point) : 10, lod = dist > 90 ? 0 : dist > 45 ? 0.5 : 1;
        rgb(o.color ?? ENERGY, k);
        const nx = normal.x, ny = normal.y, nz = normal.z, x = point.x + nx * 0.03, y = point.y + ny * 0.03, z = point.z + nz * 0.03;
        add.emit(x, y, z, 0, 0, 0, 0.1, 0.5 * sc, 0.25 * sc, FRAME.core, k[0] * 3, k[1] * 3, k[2] * 3, flashScale);
        add.emit(x, y, z, 0, 0, 0, 0.07, 0.75 * sc, 1.1 * sc, FRAME.star, k[0] * 2, k[1] * 2, k[2] * 2, 0.8 * flashScale);
        if (surface === 'shield') {
          add.emit(x, y, z, 0, 0, 0, 0.32, 0.5 * sc, 1.5 * sc, FRAME.hex, k[0] * 2.4, k[1] * 2.4, k[2] * 2.4, 1, 0, 0, 0, 0, -1e9, 2);
          add.emit(x, y, z, 0, 0, 0, 0.22, 0.3 * sc, 1.1 * sc, FRAME.ring, k[0] * 2, k[1] * 2, k[2] * 2, 0.8);
          return;
        }
        if (!lod) return;
        const ns = Math.round(sf.sparks * sc * lod);
        for (let i = 0; i < ns; i++) {
          const sp = 2 + rnd() * 6, warm = rnd() < 0.5;
          add.emit(x, y, z, nx * sp + rs() * 3, ny * sp + rs() * 3 + 1, nz * sp + rs() * 3, 0.22 + rnd() * 0.4, 0.035 * sc, 0.012, FRAME.streak,
            warm ? 3.2 : k[0] * 3 + 0.6, warm ? 1.7 : k[1] * 3 + 0.6, warm ? 0.5 : k[2] * 3 + 0.6, 1, 0.8, 11, 0.028, 0, -1e9, 2);
        }
        const floorY = ny > 0.6 ? point.y + 0.02 : -1e9;
        const nc = Math.round(sf.chips * sc * lod);
        for (let i = 0; i < nc; i++) {
          const sp = 1.5 + rnd() * 3.5, sh = 0.75 + rnd() * 0.5;
          if (sf.shards) add.emit(x, y, z, nx * sp + rs() * 2.5, ny * sp + rs() * 2.5 + 1.5, nz * sp + rs() * 2.5, 0.7 + rnd() * 0.5, 0.05 * sc, 0.04, FRAME.shard, 0.8, 0.95, 1, 0.9, 0.3, 12, 0, rs() * 18, floorY, 3);
          else alp.emit(x, y, z, nx * sp + rs() * 2.2, ny * sp + rs() * 2.2 + 1.5, nz * sp + rs() * 2.2, 0.8 + rnd() * 0.6, (0.035 + rnd() * 0.04) * sc, 0.03, FRAME.chunk, sf.dust[0] * sh, sf.dust[1] * sh, sf.dust[2] * sh, 1, 0.3, 13, 0, rs() * 16, floorY, 4);
        }
        if (sf.puff > 0) {
          const np = lod < 1 ? 1 : 3;
          for (let i = 0; i < np; i++) {
            const sp = 0.6 + rnd() * 1.6, s = sf.puff * sc;
            alp.emit(x, y, z, nx * sp + rs() * 0.5, ny * sp + rs() * 0.5 + 0.25, nz * sp + rs() * 0.5, 0.7 + rnd() * 0.7, 0.14 * s, (0.55 + rnd() * 0.4) * s, rnd() < 0.5 ? FRAME.smokeA : FRAME.smokeB,
              sf.dust[0], sf.dust[1], sf.dust[2], 0.34, 2.6, -0.25, 0, rs() * 0.8, -1e9, 1);
          }
        }
        if (o.decal !== false && sf.decal && dist < 70) vfx.decal(point, normal, sf.decal, { size: (surface === 'glass' ? 0.34 : 0.26) * sc * (0.85 + rnd() * 0.4), color: o.color ?? ENERGY, heat: 1 });
      },
      /** Water hit: a column of droplets and a ripple ring. */
      splash(point, scale = 1) {
        for (let i = 0; i < 12 * scale; i++) add.emit(point.x + rs() * 0.1, point.y, point.z + rs() * 0.1, rs() * 1.4, 2.5 + rnd() * 3.5, rs() * 1.4, 0.5 + rnd() * 0.3, 0.05, 0.03, FRAME.dot, 0.5 * ambient + 0.2, 0.6 * ambient + 0.25, 0.7 * ambient + 0.3, 0.7, 0.4, 12, 0.02, 0, -1e9, 2);
        decals.add(point.x, point.y, point.z, 0, 1, 0, 0.2, -1, 0.5, 0, 0.7, 0.5 * ambient + 0.2, 0.6 * ambient + 0.25, 0.7 * ambient + 0.3, 2.2 * scale);
        alp.emit(point.x, point.y + 0.1, point.z, 0, 1.2, 0, 0.5, 0.2, 0.7 * scale, FRAME.puff, 0.8, 0.85, 0.9, 0.3, 2, 0);
      },
      /**
       * A burst of sparks along a direction.
       * @param {THREE.Vector3} pos @param {THREE.Vector3} dir normalised @param {number} n @param {number} [hex] energy colour (default: hot orange)
       */
      sparks(pos, dir, n = 8, hex) {
        const warm = hex == null; if (!warm) rgb(hex, k);
        for (let i = 0; i < n; i++) {
          const sp = 2.5 + rnd() * 6;
          add.emit(pos.x, pos.y, pos.z, dir.x * sp + rs() * 2.6, dir.y * sp + rs() * 2.6 + 0.8, dir.z * sp + rs() * 2.6, 0.25 + rnd() * 0.45, 0.034, 0.012, FRAME.streak,
            warm ? 3.2 : k[0] * 3 + 0.5, warm ? 1.6 + rnd() * 0.6 : k[1] * 3 + 0.5, warm ? 0.45 : k[2] * 3 + 0.5, 1, 0.8, 11, 0.028, 0, -1e9, 2);
        }
        add.emit(pos.x, pos.y, pos.z, 0, 0, 0, 0.08, 0.3, 0.15, FRAME.core, warm ? 3 : k[0] * 3, warm ? 2 : k[1] * 3, warm ? 1 : k[2] * 3, flashScale);
      },
      /**
       * Rising smoke puffs.
       * @param {THREE.Vector3} pos
       * @param {{ count?:number, size?:number, color?:number|number[], life?:number, rise?:number, spread?:number, alpha?:number }} [o]
       */
      smoke(pos, o = {}) {
        const n = o.count ?? 4, size = o.size ?? 0.6, life = o.life ?? 2.2, rise = o.rise ?? 0.8, spread = o.spread ?? 0.35;
        rgb(o.color ?? [0.2, 0.2, 0.22], k2);
        for (let i = 0; i < n; i++) alp.emit(pos.x + rs() * spread * 0.5, pos.y + rs() * spread * 0.3, pos.z + rs() * spread * 0.5, rs() * spread, rise * (0.6 + rnd() * 0.7), rs() * spread,
          life * (0.7 + rnd() * 0.6), size * 0.35, size * (1 + rnd() * 0.8), rnd() < 0.5 ? FRAME.smokeA : FRAME.smokeB, k2[0], k2[1], k2[2], o.alpha ?? 0.42, 0.9, -0.15, 0, rs() * 0.6, -1e9, 1.4);
      },
      /**
       * An energy blast: flash, sparks, smoke, shock ring, scorch, a light flash and camera shake.
       * @param {THREE.Vector3} pos @param {number} radius metres
       * @param {{ color?:number, smoke?:boolean, light?:boolean, shake?:boolean, scorch?:boolean }} [o]
       */
      explosion(pos, radius = 3, o = {}) {
        const R = radius, hex = o.color ?? 0xffa040;
        rgb(hex, k);
        const x = pos.x, y = pos.y, z = pos.z;
        add.emit(x, y, z, 0, 0, 0, 0.14, R * 0.9, R * 1.9, FRAME.core, 3 + k[0] * 3, 3 + k[1] * 3, 3 + k[2] * 3, flashScale);
        add.emit(x, y, z, 0, 0, 0, 0.34, R * 1.2, R * 2.6, FRAME.glow, k[0] * 2.2, k[1] * 2.2, k[2] * 2.2, 0.9 * flashScale, 0, 0, 0, 0, -1e9, 0.7);
        add.emit(x, y, z, 0, 0, 0, 0.12, R * 1.4, R * 2.4, FRAME.burst, 2 + k[0] * 2, 2 + k[1] * 2, 2 + k[2] * 2, flashScale);
        add.emit(x, y, z, 0, 0, 0, 0.3, R * 0.4, R * 2.6, FRAME.ring, k[0] * 2, k[1] * 2, k[2] * 2, 0.8, 0, 0, 0, 0, -1e9, 0.8);
        const ns = Math.round(18 + R * 6);
        for (let i = 0; i < ns; i++) {
          _v.set(rs(), rs() * 0.8 + 0.35, rs()).normalize(); const sp = R * (2 + rnd() * 5);
          add.emit(x, y, z, _v.x * sp, _v.y * sp, _v.z * sp, 0.35 + rnd() * 0.7, 0.05, 0.014, FRAME.streak, i % 3 ? 3.2 : k[0] * 3 + 0.6, i % 3 ? 1.6 + rnd() : k[1] * 3 + 0.6, i % 3 ? 0.45 : k[2] * 3 + 0.6, 1, 0.9, 10, 0.03, 0, -1e9, 2);
        }
        for (let i = 0; i < 7; i++) { _v.set(rs(), rnd() * 0.9, rs()).normalize(); add.emit(x, y, z, _v.x * R * 1.6, _v.y * R * 1.6, _v.z * R * 1.6, 0.25 + rnd() * 0.2, R * 0.25, R * 0.7, FRAME.glow, k[0] * 2 + 1, k[1] * 2 + 0.6, k[2] * 2 + 0.3, 0.8, 3.5, 0); }
        if (o.smoke !== false) for (let i = 0; i < 9; i++) {
          _v.set(rs(), rnd() * 0.7, rs()).normalize(); const sp = R * (0.4 + rnd() * 0.9), g0 = 0.1 + rnd() * 0.1;
          alp.emit(x + _v.x * R * 0.2, y + _v.y * R * 0.2, z + _v.z * R * 0.2, _v.x * sp, _v.y * sp + 0.5, _v.z * sp, 1.5 + rnd() * 1.4, R * 0.3, R * (0.8 + rnd() * 0.6), rnd() < 0.5 ? FRAME.smokeA : FRAME.smokeB, g0, g0, g0 * 1.08, 0.55, 1.6, -0.4, 0, rs() * 0.7, -1e9, 1.4);
        }
        vfx.debris(pos, 8, 'concrete');
        if (o.scorch !== false) {
          const h = G.physics?.raycast?.(_t.set(x, y + 0.2, z), _dn, R + 0.4);
          if (h) { _b.copy(h.point); vfx.decal(_b, h.normal, 'scorch', { size: R * 0.9, color: hex, heat: 1.6, life: 40 }); decals.add(_b.x, _b.y, _b.z, h.normal.x, h.normal.y, h.normal.z, 0.3, -1, 1.5, 0, 0.45, k[0] * 2, k[1] * 2, k[2] * 2, R * 6); }
        }
        if (o.light !== false) flashLight(pos, hex, 60 + R * 40, R * 5 + 4, 0.35);
        if (o.shake !== false && G.player) { const d = G.player.pos.distanceTo(pos); G.gfx?.shake?.(clamp((R * 2.2) / (d + R) - 0.12, 0, 0.9)); }
      },
      /**
       * A shot's visible path. kind 'bolt' (default): a streak that flies the path. 'beam': a short-lived line.
       * 'rail': a thick lance beam that lingers with a particle wake.
       * @param {THREE.Vector3} from @param {THREE.Vector3} to @param {number} [hex] @param {{ kind?:string, width?:number, speed?:number, length?:number }} [o]
       */
      tracer(from, to, hex = ENERGY, o = {}) {
        let t = null; for (let i = 0; i < TR; i++) if (!tr[i].on) { t = tr[i]; break; }
        if (!t) t = tr[(rnd() * TR) | 0];
        rgb(hex, k);
        t.on = true; t.a.copy(from); t.b.copy(to); t.dir.subVectors(to, from); t.len = t.dir.length(); if (t.len < 0.01) { t.on = false; return; } t.dir.multiplyScalar(1 / t.len);
        t.age = 0; t.r = k[0]; t.g = k[1]; t.b2 = k[2];
        const kind = o.kind || 'bolt';
        if (kind === 'bolt') { t.kind = 0; t.speed = o.speed ?? 260; t.seg = Math.min(t.len, o.length ?? 7); t.head = Math.min(t.len, 1.2); t.w = o.width ?? 0.035; t.life = t.len / t.speed + 0.05; }
        else if (kind === 'beam') { t.kind = 1; t.life = 0.09; t.w = o.width ?? 0.03; }
        else {
          t.kind = 2; t.life = 0.42; t.w = o.width ?? 0.11;
          const n = Math.min(60, Math.floor(t.len / 0.55));
          for (let i = 0; i < n; i++) {
            const d = (i + rnd()) * (t.len / n), a = i * 0.9;
            _v.copy(from).addScaledVector(t.dir, d);
            add.emit(_v.x, _v.y, _v.z, Math.cos(a) * 0.5 + rs() * 0.2, Math.sin(a) * 0.5 + rs() * 0.2 + 0.15, rs() * 0.3, 0.35 + rnd() * 0.5, 0.1, 0.02, FRAME.glow, k[0] * 2.5, k[1] * 2.5, k[2] * 2.5, 0.9, 1.5, 0, 0, 0, -1e9, 1);
          }
        }
      },
      /**
       * An expanding shock ring on the ground plus a flash in the air.
       * @param {THREE.Vector3} pos @param {number} radius @param {number} [hex]
       */
      shockwave(pos, radius = 6, hex = ENERGY) {
        rgb(hex, k);
        const h = G.physics?.raycast?.(_t.set(pos.x, pos.y + 0.3, pos.z), _dn, 3);
        const y = h ? h.point.y : pos.y;
        decals.add(pos.x, y, pos.z, 0, 1, 0, 0.6, -1, 2.6, 0, 0.5, k[0] * 2.2, k[1] * 2.2, k[2] * 2.2, radius * 6.2);
        decals.add(pos.x, y, pos.z, 0, 1, 0, 0.3, -1, 1.4, 0, 0.7, k[0] * 2.2, k[1] * 2.2, k[2] * 2.2, radius * 3.6);
        add.emit(pos.x, pos.y + 0.9, pos.z, 0, 0, 0, 0.3, 0.6, radius * 2.3, FRAME.ring, k[0] * 2, k[1] * 2, k[2] * 2, 0.7, 0, 0, 0, 0, -1e9, 0.8);
        add.emit(pos.x, pos.y + 0.9, pos.z, 0, 0, 0, 0.22, radius * 0.5, radius * 1.4, FRAME.glow, k[0] * 2, k[1] * 2, k[2] * 2, 0.7 * flashScale);
        for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, sp = radius * (2.3 + rnd() * 0.8); add.emit(pos.x, y + 0.15, pos.z, Math.cos(a) * sp, 0.6 + rnd() * 1.5, Math.sin(a) * sp, 0.3 + rnd() * 0.25, 0.05, 0.02, FRAME.streak, k[0] * 3 + 0.5, k[1] * 3 + 0.5, k[2] * 3 + 0.5, 1, 1.4, 5, 0.03, 0, -1e9, 2); }
        flashLight(pos, hex, 40 + radius * 8, radius * 2 + 4, 0.3);
      },
      /**
       * A crackling electric arc between two points.
       * @param {THREE.Vector3} a @param {THREE.Vector3} b @param {number} [hex] @param {{ life?:number, width?:number, jitter?:number }} [o]
       */
      arc(a, b, hex = ENERGY, o = {}) {
        let A = null; for (let i = 0; i < ARC; i++) if (!arcs[i].on) { A = arcs[i]; break; }
        if (!A) A = arcs[(rnd() * ARC) | 0];
        rgb(hex, k);
        A.on = true; A.a.copy(a); A.b.copy(b); A.life = o.life ?? 0.2; A.age = 0; A.tick = 0; A.r = k[0]; A.g = k[1]; A.b2 = k[2]; A.w = o.width ?? 0.022; A.jit = o.jitter ?? 0.22;
        jitter(A);
        add.emit(b.x, b.y, b.z, 0, 0, 0, 0.12, 0.25, 0.12, FRAME.cross, k[0] * 3, k[1] * 3, k[2] * 3, 1);
      },
      /**
       * Tumbling chunks that bounce on the floor below.
       * @param {THREE.Vector3} pos @param {number} n @param {string|number} [mat] 'concrete' | 'metal' | 'wood' | 'glass' | 'robot' | 'brick' | hex colour
       */
      debris(pos, n = 8, mat = 'concrete') {
        const col = typeof mat === 'number' ? rgb(mat, k2) : (MATS[mat] || MATS.concrete);
        const h = G.physics?.raycast?.(_t.set(pos.x, pos.y + 0.1, pos.z), _dn, 6);
        const floorY = h ? h.point.y + 0.03 : -1e9, glass = mat === 'glass';
        for (let i = 0; i < n; i++) {
          const sh = 0.7 + rnd() * 0.6, s = 0.04 + rnd() * 0.07;
          if (glass) add.emit(pos.x, pos.y, pos.z, rs() * 3.5, 1.5 + rnd() * 4, rs() * 3.5, 1 + rnd() * 0.6, s, s * 0.8, FRAME.shard, 0.8, 0.95, 1, 0.9, 0.2, 13, 0, rs() * 16, floorY, 3);
          else alp.emit(pos.x + rs() * 0.15, pos.y + rs() * 0.15, pos.z + rs() * 0.15, rs() * 3.5, 2 + rnd() * 4.5, rs() * 3.5, 1.4 + rnd() * 1.2, s, s * 0.9, FRAME.chunk, col[0] * sh, col[1] * sh, col[2] * sh, 1, 0.2, 14, 0, rs() * 14, floorY, 5);
        }
      },
      /**
       * A mark on a surface.
       * @param {THREE.Vector3} point @param {THREE.Vector3} normal @param {'scorch'|'burn'|'crack'|'chip'} [type]
       * @param {{ size?:number, heat?:number, color?:number, life?:number, alpha?:number }} [o] heat > 0 adds a glow that cools
       */
      decal(point, normal, type = 'burn', o = {}) {
        rgb(o.color ?? 0xff7a30, k2);
        const heat = o.heat ?? 0;
        return decals.add(point.x, point.y, point.z, normal.x, normal.y, normal.z, o.size ?? 0.3, DECAL[type] ?? DECAL.burn, heat, o.alpha ?? 0.92, o.life ?? 28, k2[0] * 2 + 0.6 * heat, k2[1] * 2 + 0.3 * heat, k2[2] * 2 + 0.15 * heat);
      },
      /**
       * Floating text (damage numbers). Stays the same size on screen at any distance.
       * With `key`, a number that is still showing for the same key is updated in place (a running total on one
       * target) and no second one is stacked on top of it.
       * @param {THREE.Vector3} pos @param {string|number} text @param {number} [hex] @param {{ scale?:number, life?:number, key?:any }} [o]
       */
      textPop(pos, text, hex = 0xffffff, o = {}) {
        let p = null, live = false;
        if (o.key != null) for (const q of pops) if (q.key === o.key && q.age < q.life) { p = q; live = true; break; }
        if (!p) for (const q of pops) if (q.age >= q.life) { p = q; break; }
        if (!p) { if (pops.length < POPS) { p = makePop(); pops.push(p); } else { p = pops[0]; for (const q of pops) if (q.life - q.age < p.life - p.age) p = q; } }
        const s = String(text);
        if (p.text !== s) {
          const x = p.ctx; x.clearRect(0, 0, 192, 64); x.font = '800 44px "Segoe UI", system-ui, -apple-system, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = 'rgba(4,8,12,0.9)'; x.strokeText(s, 96, 34); x.fillStyle = '#fff'; x.fillText(s, 96, 34);
          p.tex.needsUpdate = true; p.text = s;
        }
        p.sp.material.color.setHex(hex); p.life = o.life ?? 0.8; p.scale = o.scale ?? 1; p.key = o.key ?? null; p.sp.visible = true;
        if (live) { p.age = Math.min(p.age, 0.045); p.vy = Math.max(p.vy, 0.7); return; }       // tick up where it is, with a small pulse
        p.sp.position.copy(pos); p.sp.position.x += rs() * 0.12; p.sp.position.y += 0.12 + rnd() * 0.1; p.sp.position.z += rs() * 0.12;
        p.age = 0; p.vx = rs() * 0.5; p.vy = 1.5 + rnd() * 0.4; p.vz = rs() * 0.5;
      },
      /**
       * World-space muzzle flash (machines' guns; the player's own flash lives on the viewmodel).
       * @param {THREE.Vector3} pos @param {THREE.Vector3} dir @param {number} [hex] @param {number} [scale]
       */
      muzzle(pos, dir, hex = 0xff5a36, scale = 1) {
        rgb(hex, k);
        add.emit(pos.x, pos.y, pos.z, dir.x * 2, dir.y * 2, dir.z * 2, 0.06, 0.55 * scale, 0.8 * scale, FRAME.burst, k[0] * 3 + 1, k[1] * 3 + 1, k[2] * 3 + 1, flashScale);
        add.emit(pos.x, pos.y, pos.z, 0, 0, 0, 0.09, 0.5 * scale, 0.3 * scale, FRAME.core, k[0] * 3, k[1] * 3, k[2] * 3, flashScale);
        for (let i = 0; i < 4; i++) add.emit(pos.x, pos.y, pos.z, dir.x * (6 + rnd() * 8) + rs() * 2, dir.y * (6 + rnd() * 8) + rs() * 2, dir.z * (6 + rnd() * 8) + rs() * 2, 0.12 + rnd() * 0.1, 0.03, 0.01, FRAME.streak, k[0] * 3 + 0.5, k[1] * 3 + 0.5, k[2] * 3 + 0.5, 1, 2, 0, 0.03);
      },
      /** One-frame beam (projectile trails). Call every frame while it should show. */
      streak(a, b, hex, width = 0.04) {
        if (immN >= 96) return; rgb(hex, k); const o = immN++ * 10;
        imm[o] = a.x; imm[o + 1] = a.y; imm[o + 2] = a.z; imm[o + 3] = b.x; imm[o + 4] = b.y; imm[o + 5] = b.z; imm[o + 6] = k[0]; imm[o + 7] = k[1]; imm[o + 8] = k[2]; imm[o + 9] = width;
      },
      /** One-frame glow sprite. Call every frame while it should show. */
      glow(pos, hex, size = 0.4, strength = 1.6) { rgb(hex, k); add.immediate(pos.x, pos.y, pos.z, size, FRAME.glow, k[0] * strength, k[1] * strength, k[2] * strength, 1); },
      /** Short light flash from the shared pool of four. */
      flashLight,
      /** Drop every live effect (session end, respawn). */
      clear() { add.clear(); alp.clear(); decals.clear(); for (const t of tr) t.on = false; for (const a of arcs) a.on = false; for (const p of pops) { p.age = p.life; p.sp.visible = false; } for (const l of lights) { l.t = l.dur; setLight(l, 0); } immN = 0; beams.begin(); beams.end(); },
    };

    this.reset = () => vfx.clear();
    this.update = (dt, G) => {
      // smoke and chips are unlit: follow the time of day so they do not glow at night
      const tod = G.gfx?.timeOfDay;
      if (tod !== lastTod) { lastTod = tod; ambient = tod === 'night' ? 0.34 : tod === 'dawn' ? 0.8 : tod === 'dusk' ? 0.6 : 0.7; alp.material.uniforms.uAmbient.value.setScalar(ambient); decals.material.uniforms.uAmbient.value.setScalar(ambient); }
      flashScale = G.settings.get('reduceFlashes') ? 0.35 : 1;
      add.update(dt); alp.update(dt); decals.update(dt);
      for (const l of lights) if (l.t < l.dur) { l.t += dt; const u = Math.max(0, 1 - l.t / l.dur); setLight(l, l.peak * u * u); }
      for (const p of pops) {
        if (p.age >= p.life) continue;
        p.age += dt;
        if (p.age >= p.life) { p.sp.visible = false; p.key = null; continue; }
        const t = p.age / p.life, sp = p.sp;
        sp.position.x += p.vx * dt; sp.position.y += p.vy * dt; sp.position.z += p.vz * dt; p.vy = Math.max(0.25, p.vy - 3.2 * dt);
        const pop = 1 + 0.7 * Math.max(0, 1 - p.age / 0.09), s = 0.052 * p.scale * pop;
        sp.scale.set(s * 3, s, 1); sp.material.opacity = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      }
    };
    this.lateUpdate = (dt) => {
      beams.begin();
      for (let i = 0; i < TR; i++) {
        const t = tr[i]; if (!t.on) continue;
        t.age += dt;
        if (t.age >= t.life) { t.on = false; continue; }
        if (t.kind === 0) {
          t.head = Math.min(t.len, t.head + t.speed * dt);
          const tail = Math.max(0, Math.min(t.head - 0.05, t.head - t.seg * Math.min(1, t.age * 30 + 0.3)));
          if (t.head >= t.len && tail >= t.len - 0.06) { t.on = false; continue; }
          beams.push(t.a.x + t.dir.x * tail, t.a.y + t.dir.y * tail, t.a.z + t.dir.z * tail, t.a.x + t.dir.x * t.head, t.a.y + t.dir.y * t.head, t.a.z + t.dir.z * t.head, t.r * 2.2, t.g * 2.2, t.b2 * 2.2, 1, t.w, 1);
        } else {
          const u = 1 - t.age / t.life, e = t.kind === 2 ? u * u : u;
          beams.push(t.a.x, t.a.y, t.a.z, t.b.x, t.b.y, t.b.z, t.r * 2.6, t.g * 2.6, t.b2 * 2.6, e, t.w * (t.kind === 2 ? 0.35 + 0.65 * u : 1));
          if (t.kind === 2) beams.push(t.a.x, t.a.y, t.a.z, t.b.x, t.b.y, t.b.z, t.r, t.g, t.b2, e * 0.6, t.w * 3.2 * (0.4 + 0.6 * u));
        }
      }
      for (let i = 0; i < ARC; i++) {
        const a = arcs[i]; if (!a.on) continue;
        a.age += dt; a.tick += dt;
        if (a.age >= a.life) { a.on = false; continue; }
        if (a.tick > 0.035) { a.tick = 0; jitter(a); }
        const p = a.pts, u = 1 - a.age / a.life;
        for (let s = 0; s < SEG; s++) beams.push(p[s * 3], p[s * 3 + 1], p[s * 3 + 2], p[s * 3 + 3], p[s * 3 + 4], p[s * 3 + 5], a.r * 2.4, a.g * 2.4, a.b2 * 2.4, 0.5 + 0.5 * u, a.w);
      }
      for (let i = 0; i < immN; i++) { const o = i * 10; beams.push(imm[o], imm[o + 1], imm[o + 2], imm[o + 3], imm[o + 4], imm[o + 5], imm[o + 6] * 2.2, imm[o + 7] * 2.2, imm[o + 8] * 2.2, 1, imm[o + 9], 1); }
      immN = 0;
      beams.end(); add.write(); alp.write();
    };
    this.dispose = () => { scene?.remove(root); add.dispose(); alp.dispose(); beams.dispose(); decals.dispose(); atlas.dispose(); decalAtlas.dispose(); for (const p of pops) { p.tex.dispose(); p.sp.material.dispose(); } for (const l of lights) l.h.remove?.(); };
  },
};
