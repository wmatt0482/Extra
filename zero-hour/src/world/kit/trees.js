// Street trees, planter shrubs and pavement weeds. Every plant in the district is one THREE.BatchedMesh with one
// material: one draw call for the view and one for the sun shadow, culled plant by plant. Each shape has three
// levels of detail that swap by distance, so the count of plants on screen barely moves the triangle budget.
//   shapes   grown once from a seed: tapered trunk, scaffold limbs, side limbs, then leaf sprays set on the wood
//   variety  shape, height, girth, lean, turn and autumn tint come from the placement's own seed
//   shading  normals lean outward from the crown centre, the crown darkens inward, light passes through leaves
//   wind     vertex shader only: the crown rocks as a whole and each spray flutters
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';
import { leafAtlas, uvOf } from './leafatlas.js';

const TAU = Math.PI * 2, H0 = 7.5;            // shapes are grown 7.5 m tall and scaled to the height asked for
const RANGE = { low: [13, 34], medium: [19, 48], high: [24, 62], ultra: [34, 90] };   // metres: where levels 0 and 1 end
const GROUND_RANGE = 46;                      // grates and fallen leaves are drawn inside this
/** Autumn tints (sRGB hex, multiplied over pale leaves). */
const TINT = { amber: ['#d08a2c', '#c2701f', '#d9a03a', '#b8842a'], green: ['#77803a', '#8a8a3c', '#6a7434', '#9c9240'], rust: ['#a8542a', '#94482a', '#b4682e'], dry: ['#8a7046', '#7d6238'] };
/**
 * Shapes. fork: height of the first limbs; limbs: count; reach/rise: limb length and steepness; leader: central stem
 * carries on to the top; side: side limbs per limb; leaf: sprays per side limb; kinds: spray cells used.
 */
const SHAPES = [
  { fork: 2.55, limbs: 5, reach: 2.75, rise: 0.95, leader: 0.72, side: 4, leaf: 4, size: 1.28, kinds: ['sprayA', 'sprayB'], tints: ['amber', 'amber', 'rust'], weight: 4 },
  { fork: 2.7, limbs: 4, reach: 3.0, rise: 1.15, leader: 0.55, side: 4, leaf: 4, size: 1.32, kinds: ['sprayB', 'sprayA', 'sprayC'], tints: ['amber', 'green'], weight: 3 },
  { fork: 2.35, limbs: 8, reach: 1.75, rise: 0.8, leader: 1, side: 3, leaf: 3, size: 1.2, kinds: ['sprayA', 'sprayB'], tints: ['green', 'green', 'amber'], weight: 3 },
  { fork: 2.6, limbs: 5, reach: 2.7, rise: 1.0, leader: 0.7, side: 4, leaf: 3, size: 1.22, kinds: ['sprayC', 'twigs', 'sprayC'], tints: ['rust', 'amber', 'dry'], weight: 2 },
  { fork: 2.5, limbs: 5, reach: 2.6, rise: 1.15, leader: 0.75, side: 4, leaf: 3, size: 1.25, kinds: ['twigs'], tints: ['dry'], weight: 1, bare: true },
];

const SHRUB = SHAPES.length, WEEDS = SHRUB + 1, DRY = SHRUB + 2, GRATE = SHRUB + 3, LITTER = SHRUB + 4;     // batch sets after the tree shapes

const v3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0);
class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.i = []; this.c = 0; }
  vert(p, n, u, v, leaf, flex, ao, ph) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.a.push(leaf, flex, ao, ph); return this.c++; }
  /** Tapered tube through pts with radii rad; the bark strip wraps once round it. */
  tube(pts, rad, sides, flexAt, cap = false) {
    const [u0, , u1] = uvOf('bark'), t = v3(0, 0, 0), b = v3(0, 0, 0), c = v3(0, 0, 0), n = v3(0, 0, 0), q = v3(0, 0, 0); let len = 0, prev = 0;
    b.set(1, 0, 0);
    for (let k = 0; k < pts.length; k++) {
      t.copy(pts[Math.min(k + 1, pts.length - 1)]).sub(pts[Math.max(0, k - 1)]).normalize(); if (k) len += pts[k].distanceTo(pts[k - 1]);
      b.addScaledVector(t, -b.dot(t)); if (b.lengthSq() < 1e-4) b.set(0, 0, 1).addScaledVector(t, -t.z); b.normalize(); c.crossVectors(t, b);
      const slope = k ? (rad[k - 1] - rad[k]) / Math.max(0.01, pts[k].distanceTo(pts[k - 1])) : 0, row = this.c;
      for (let s = 0; s <= sides; s++) { const a = s / sides * TAU; n.copy(b).multiplyScalar(Math.cos(a)).addScaledVector(c, Math.sin(a)); q.copy(pts[k]).addScaledVector(n, rad[k]); n.addScaledVector(t, slope).normalize(); this.vert(q, n, u0 + (u1 - u0) * s / sides, len / 2.6, 0, flexAt(q), 0.62 + 0.38 * Math.min(1, q.y / 0.5), 0); }
      if (k) for (let s = 0; s < sides; s++) { const x = prev + s, y = row + s; this.i.push(x, x + 1, y, y, x + 1, y + 1); }
      prev = row;
    }
    if (cap) { const e = pts[pts.length - 1], k = this.vert(e, t, (u0 + u1) / 2, 0, 0, flexAt(e), 1, 0); for (let s = 0; s < sides; s++) this.i.push(prev + s, prev + s + 1, k); }
  }
  /** Card standing on `at`, growing along `dir`, turned `roll` about it. */
  card(at, dir, roll, size, kind, crown, flex, ph, wide = 0.96) {
    const [u0, vt, u1, vb] = uvOf(kind), side = v3(0, 0, 0).crossVectors(dir, Math.abs(dir.y) > 0.92 ? v3(1, 0, 0) : UP).normalize().applyAxisAngle(dir, roll), face = v3(0, 0, 0).crossVectors(side, dir).normalize(), P = v3(0, 0, 0), N = v3(0, 0, 0), first = this.c;
    for (const [s, h] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      P.copy(at).addScaledVector(side, s * size * wide).addScaledVector(dir, h * size);
      N.copy(P).sub(crown.c); const d = N.length() / crown.r; N.normalize().multiplyScalar(1.5).addScaledVector(face, face.dot(N) < 0 ? -0.5 : 0.5).addScaledVector(UP, 0.35).normalize();
      const ao = Math.min(1, 0.44 + 0.6 * Math.pow(Math.min(1.1, d), 1.4)) * (0.86 + 0.14 * Math.max(-1, Math.min(1, (P.y - crown.c.y) / crown.r)));
      this.vert(P, N, s < 0 ? u0 : u1, h ? vt : vb, 1, flex * (0.55 + 0.45 * h), ao, ph + h * 0.6);
    }
    this.i.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** Flat square on the ground. */
  flat(size, y, kind, leaf, turn = 0) {
    const [u0, vt, u1, vb] = uvOf(kind), f = this.c, h = size / 2;
    for (const [x, z, u, v] of [[-h, h, u0, vb], [h, h, u1, vb], [h, -h, u1, vt], [-h, -h, u0, vt]]) this.vert(v3(x * Math.cos(turn) - z * Math.sin(turn), y, x * Math.sin(turn) + z * Math.cos(turn)), UP, u, v, leaf, 0, 0.9, 0);
    this.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
  }
  done() {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['aTree', this.a, 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius += 0.12; return g;
  }
}

/** Points along a limb that starts at `at` heading `dir`, bending toward `bend` with a little wander. */
function limb(r, at, dir, len, bend, wander, n) {
  const p = [at.clone()], d = dir.clone(), q = at.clone();
  for (let i = 0; i < n; i++) { d.addScaledVector(bend, 1 / n); d.x += (r() - 0.5) * wander; d.y += (r() - 0.5) * wander * 0.6; d.z += (r() - 0.5) * wander; d.normalize(); q.addScaledVector(d, len / n); p.push(q.clone()); }
  p.dir = d.clone(); return p;
}
const along = (p, t) => { const f = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)); return p[i].clone().lerp(p[i + 1], f - i); };
const heading = (p, t) => { const i = Math.min(p.length - 2, Math.floor(t * (p.length - 1))); return p[i + 1].clone().sub(p[i]).normalize(); };

/** Grow one shape and return its three levels of detail. */
function growTree(s, seed) {
  const r = mulberry32(seed), limbs = [], sides = [], sprays = [], top = H0 * 0.93;
  const lean = v3((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12), trunk = limb(r, v3(0, -0.06, 0), v3(0, 1, 0), s.fork + 0.06, lean, 0.05, 4), fork = trunk[4];
  const tr = [0.235, 0.165, 0.145, 0.135, 0.13];
  trunk.splice(1, 0, trunk[0].clone().lerp(trunk[1], 0.32)); tr.splice(1, 0, 0.182);
  const lead = limb(r, fork, heading(trunk, 1), (top - s.fork) * s.leader, v3((r() - 0.5) * 0.4, 0.2, (r() - 0.5) * 0.4), 0.16, 5);
  limbs.push({ p: lead, r: 0.128, lv: 0, lead: true });
  const spin = r() * TAU;
  for (let i = 0; i < s.limbs; i++) {
    const a = spin + i * 2.39996 + (r() - 0.5) * 0.35, up = s.leader === 1 ? i / s.limbs : 0, at = up ? along(lead, up * 0.86) : fork.clone().addScaledVector(UP, -0.35 * r()), len = s.reach * (0.85 + r() * 0.3) * (1 - 0.52 * up);
    limbs.push({ p: limb(r, at, v3(Math.cos(a), s.rise * (0.75 + r() * 0.5), Math.sin(a)).normalize(), len, v3(0, 0.55, 0), 0.2, 4), r: 0.082 * (1 - 0.45 * up), lv: 0 });
  }
  for (const [li, l] of limbs.entries()) {
    const spread = li ? 1 : 0.85, n = s.side + (li ? 0 : 1);
    for (let i = 0; i < n; i++) {
      const t = 0.36 + 0.6 * (i + r() * 0.5) / n, h = heading(l.p, t), a = i * 2.39996 + r() * 0.8, out = v3(Math.cos(a), 0.15 + r() * 0.4, Math.sin(a)).addScaledVector(h, 0.7).normalize();
      sides.push({ p: limb(r, along(l.p, t), out, (1.45 - 0.55 * t) * spread * (0.8 + r() * 0.35), v3(0, 0.12, 0), 0.3, 3), r: 0.034, lv: 1 });
    }
    sprays.push({ p: l.p[l.p.length - 1], d: l.p.dir, k: 1 });
  }
  const crown = { c: v3(0, 0, 0), r: 0 }; for (const b of sides) crown.c.add(b.p[3]); crown.c.multiplyScalar(1 / sides.length); for (const b of sides) crown.r = Math.max(crown.r, b.p[3].distanceTo(crown.c)); crown.r += s.size * 0.55;
  for (const b of sides) for (let i = 0; i < s.leaf; i++) {
    const t = i === s.leaf - 1 ? 1 : 0.3 + 0.6 * (i + r() * 0.4) / s.leaf, h = heading(b.p, Math.min(0.99, t)), a = r() * TAU, d = t === 1 ? h : h.clone().multiplyScalar(0.55).add(v3(Math.cos(a), 0.1 + r() * 0.5, Math.sin(a)).multiplyScalar(0.85));
    d.addScaledVector(along(b.p, t).sub(crown.c).normalize(), 0.45); d.y -= s.bare ? 0 : 0.18; sprays.push({ p: along(b.p, t), d: d.normalize(), k: t === 1 ? 1 : 0.82 + r() * 0.2 });
  }
  for (let i = sprays.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sprays[i], sprays[j]] = [sprays[j], sprays[i]]; }
  const flexAt = (q) => { const k = Math.max(0, (q.y - 1.2) / (H0 - 1.2)), o = Math.hypot(q.x, q.z) / 3.2; return Math.min(1, k * k * 0.55 + o * o * 0.3); };
  const pick = (pts, idx) => idx.map((i) => pts[Math.min(i, pts.length - 1)]), taper = (r0, n, k = 1) => Array.from({ length: n }, (_, i) => r0 * (1 - 0.8 * Math.pow(i / (n - 1), k)));
  const levels = [0, 1, 2].map((lod) => {
    const b = new Builder(), q = mulberry32(seed + 77);
    if (lod === 0) b.tube(trunk, tr, 8, flexAt); else if (lod === 1) b.tube(pick(trunk, [0, 2, 5]), [0.21, 0.155, 0.13], 5, flexAt); else b.tube(pick(trunk, [0, 5]), [0.19, 0.13], 3, flexAt);
    for (const l of limbs) { const n = l.p.length; if (lod === 0) b.tube(l.p, taper(l.r, n, l.lead ? 0.75 : 1), l.lead ? 8 : 5, flexAt); else if (lod === 1) b.tube(pick(l.p, [0, 2, n - 1]), taper(l.r * 1.05, 3), l.lead ? 5 : 3, flexAt); else if (s.limbs < 7 || l === limbs[0]) b.tube([l.p[0], l.p[n - 1]], [l.r * 1.1, l.r * 0.35], 3, flexAt); }
    if (lod === 0 || (lod === 1 && s.bare)) for (const l of sides) { if (lod) b.tube([l.p[0], l.p[3]], [l.r, l.r * 0.4], 3, flexAt); else b.tube(pick(l.p, [0, 1, 3]), taper(l.r, 3), 3, flexAt); }
    const step = lod === 0 ? 1 : lod === 1 ? 2 : 3, grow = [1, 1.4, 1.8][lod], cards = lod === 0 ? 2 : 1;
    for (let i = 0; i < sprays.length; i += step) for (let c = 0; c < cards; c++) {
      const y = sprays[i], roll = q() * 0.9 + c * 1.57, size = s.size * y.k * grow * (0.88 + q() * 0.24), kind = s.kinds[Math.floor(q() * s.kinds.length)], at = y.p.clone().addScaledVector(y.d, -size * (lod ? 0.22 + lod * 0.07 : 0.03));
      b.card(at, y.d, roll, size, kind, crown, flexAt(y.p) + 0.12, q() * 6, kind === 'twigs' ? 0.8 : 0.96);
    }
    return b.done();
  });
  return levels;
}

/** A clipped, slightly ragged planter shrub: 1.15 m long, 0.6 m high. Two levels. */
function growShrub(seed) {
  const r = mulberry32(seed), sp = [], crown = { c: v3(0, 0.12, 0), r: 0.72 };
  for (let i = 0; i < 26; i++) { const x = -0.5 + r(), a = r() * TAU, o = 0.45 + r() * 0.5; sp.push({ p: v3(x * 0.92, -0.04, (r() - 0.5) * 0.36), d: v3(Math.cos(a) * o + x * 0.7, 0.9, Math.sin(a) * o * 0.75).normalize(), s: 0.44 + r() * 0.2 }); }
  return [1, 3].map((step) => { const b = new Builder(), q = mulberry32(seed + 5); for (let i = 0; i < sp.length; i += step) b.card(sp[i].p, sp[i].d, q() * 3, sp[i].s * (step > 1 ? 1.45 : 1), q() < 0.6 ? 'sprayA' : 'sprayB', crown, 0.05, q() * 6); return b.done(); });
}
function growWeeds(seed) {
  const r = mulberry32(seed), crown = { c: v3(0, -0.5, 0), r: 0.95 };
  return [6, 2].map((n) => { const b = new Builder(); for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), q = n > 2 ? 0.05 + 0.13 * r() : 0; b.card(v3(Math.cos(a) * q, -0.02, Math.sin(a) * q), v3(Math.cos(a) * q * 2.4, 1, Math.sin(a) * q * 2.4).normalize(), a * 1.3, (i ? 0.3 : 0.44) + r() * 0.16, 'weeds', crown, 0.06, r() * 6); } return b.done(); });
}
/** A dry, half-bare shrub about 1.2 m high. */
function growDry(seed) {
  const r = mulberry32(seed), crown = { c: v3(0, 0.35, 0), r: 0.95 }, sp = [];
  for (let i = 0; i < 15; i++) { const a = i * 2.39996 + r() * 0.5, o = 0.25 + r() * 0.75; sp.push([v3(Math.cos(a) * 0.09, -0.03, Math.sin(a) * 0.09), v3(Math.cos(a) * o, 1, Math.sin(a) * o).normalize(), a, 0.8 + r() * 0.45, i % 3 === 1 ? 'twigs' : 'sprayC', r() * 6]); }
  return [1, 3].map((step) => { const b = new Builder(); for (let i = 0; i < sp.length; i += step) { const [p, d, a, z, k, ph] = sp[i]; b.card(p, d, a, z * (step > 1 ? 1.12 : 1), k, crown, 0.08, ph); } return b.done(); });
}

const SWAY = /* glsl */`
{ mat4 zb = getBatchingMatrix( getIndirectIndex( gl_DrawID ) ); vec3 zo = zb[3].xyz; float zs = dot( zb[0].xyz, zb[0].xyz );
  float zp = zo.x * 0.21 + zo.z * 0.17, zg = 0.55 + 0.45 * sin( uZhTime * 0.31 + zp * 0.4 );          // gusts travel across the district
  vec3 zw = vec3( sin( uZhTime * 1.05 + zp ) + 0.5, 0.0, 0.55 * sin( uZhTime * 0.83 + zp * 1.7 ) ) * ( 0.09 * zg * aTree.y );
  zw += aTree.x * aTree.y * zg * 0.035 * vec3( sin( uZhTime * 3.7 + aTree.w * 3.0 ), 0.8 * sin( uZhTime * 4.3 + aTree.w * 5.0 ), sin( uZhTime * 3.1 + aTree.w * 4.0 ) );
  transformed += transpose( mat3( zb ) ) * zw / zs; }`;

/** Leaf-aware lighting: a share of the light that hits the far side of a leaf comes through it. */
const LEAF_LIGHT = /* glsl */`
varying float vZhLeaf;
void RE_Direct_ZhLeaf( const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight rl ) {
  RE_Direct_Physical( L, P, N, V, CN, m, rl );
  float thru = saturate( - dot( N, L.direction ) + 0.25 ) * 0.42 + pow( saturate( dot( V, - L.direction ) ), 6.0 ) * 0.7;
  rl.directDiffuse += vZhLeaf * thru * L.color * m.diffuseColor * vec3( 1.1, 0.95, 0.55 ) * RECIPROCAL_PI;
}
// skylight reaches the shaded side of a crown through the leaves
void RE_IndirectDiffuse_ZhLeaf( const in vec3 I, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight rl ) { RE_IndirectDiffuse_Physical( I * ( 1.0 + 0.55 * vZhLeaf ), P, N, V, CN, m, rl ); }
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_ZhLeaf
#undef RE_Direct
#define RE_Direct RE_Direct_ZhLeaf`;

const BANDS = 9, BAND = 1, SECTORS = 16;
/** How far a tree reaches from its trunk, by height band and compass sector: Float32Array(BANDS * SECTORS). */
function crownReach(g) {
  const p = g.attributes.position, R = new Float32Array(BANDS * SECTORS);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 2) continue; const x = p.getX(i), z = p.getZ(i), k = Math.min(BANDS - 1, Math.floor(y / BAND)) * SECTORS + (Math.floor((Math.atan2(-z, x) / TAU + 1) * SECTORS) % SECTORS); R[k] = Math.max(R[k], Math.hypot(x, z)); }
  return R;
}

/**
 * Plants for the kit. Each call records one plant in the current kit frame; the batch is built at finalize.
 * @param {object} core kit core
 * @returns {{ tree:(r:Function, o:object)=>number, shrub:(r:Function, y:number)=>void, weeds:(r:Function, k?:number)=>void, model:(key:string, r:Function, size:number[])=>boolean }}
 */
export function createTrees(core) {
  const G = core.G, plants = [], decor = []; let mesh = null, geo = null, reach = null;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), T = new THREE.Vector3(), HSL = {};
  const local = (x, y, z, rx, ry, rz, sx, sy = sx) => { E.set(rx, ry, rz, 'YXZ'); return core.matrix().multiply(M.compose(T.set(x, y, z), Q.setFromEuler(E), S.set(sx, sy, sx))); };
  const tint = (r, list) => { const c = new THREE.Color(list[Math.floor(r() * list.length)]); c.getHSL(HSL); return c.setHSL(HSL.h + (r() - 0.5) * 0.022, HSL.s * (0.86 + r() * 0.2), HSL.l * (0.86 + r() * 0.26)); };
  const add = (list, m, kind, color, hide) => { const x = m.elements; list.push({ m, kind, color, x: x[12], y: x[13], z: x[14], lod: -1, id: -1, hide, on: true }); if (list.length === 1 && plants.length + decor.length === 1) core.reg.late.push(build); };

  function material() {
    const { map, normalMap } = leafAtlas(), mat = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.9, -0.9), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.86, metalness: 0, envMapIntensity: 0.8 });
    mat.name = 'kit:trees'; const time = G.mats?.shared?.uZhTime || { value: 0 };
    const vert = (s) => { s.uniforms.uZhTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTree; uniform float uZhTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY); };
    mat.onBeforeCompile = (s) => {
      vert(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZhLeaf;').replace('#include <color_vertex>', 'vColor = mix( vec3( 1.0 ), getBatchingColor( getIndirectIndex( gl_DrawID ) ), aTree.x ) * aTree.z; vZhLeaf = aTree.x * aTree.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));   // both sides of a card take the crown's normal
    };
    mat.customProgramCacheKey = () => 'zh.trees';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide }); depth.onBeforeCompile = vert; depth.customProgramCacheKey = () => 'zh.trees.depth';
    return { mat, depth };
  }

  function build() {
    const shapes = SHAPES.map((s, i) => growTree(s, 4100 + i * 37)), shrub = growShrub(61), weeds = growWeeds(17), dry = growDry(23);
    const gb = new Builder(); gb.flat(1.36, 0.022, 'grate', 0); const lb = new Builder(); lb.flat(3.1, 0, 'litter', 1);
    const sets = [...shapes, [shrub[0], shrub[1], shrub[1]], [weeds[0], weeds[1], weeds[1]], [dry[0], dry[1], dry[1]], [gb.done()], [lb.done()]], uniq = [...new Set(sets.flat())];
    let nv = 0, ni = 0; for (const g of uniq) { nv += g.attributes.position.count; ni += g.index.count; }
    const { mat, depth } = material(), all = [...plants, ...decor];
    mesh = new THREE.BatchedMesh(all.length, nv, ni, mat); mesh.name = 'kit:trees'; mesh.customDepthMaterial = depth;
    const ids = new Map(uniq.map((g) => [g, mesh.addGeometry(g)])); geo = sets.map((l) => l.map((g) => ids.get(g)));
    reach = shapes.map((l) => crownReach(l[0]));
    for (const g of uniq) g.dispose();
    for (const p of all) { p.id = mesh.addInstance(geo[p.kind][0]); p.lod = 0; mesh.setMatrixAt(p.id, p.m); mesh.setColorAt(p.id, p.color); }
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; core.root.add(mesh);
    // the sun shadow uses one level coarser than the view: a crown's shadow is a soft blot
    const view = mesh.onBeforeShadow;
    mesh.onBeforeShadow = function (rn, ob, cam, scam, g, dm, grp) {
      for (const p of plants) if (p.on && p.lod < 2) mesh.setGeometryIdAt(p.id, geo[p.kind][p.lod + 1]);
      for (const p of decor) if (p.on) mesh.setVisibleAt(p.id, false);
      view.call(mesh, rn, ob, cam, scam, g, dm, grp);
      for (const p of plants) if (p.on && p.lod < 2) mesh.setGeometryIdAt(p.id, geo[p.kind][p.lod]);
      for (const p of decor) if (p.on) mesh.setVisibleAt(p.id, true);
    };
    core.reg.updaters.push(update);
    const prev = core.disposeMaterials; core.disposeMaterials = () => { prev(); mesh.dispose(); mat.dispose(); depth.dispose(); const a = leafAtlas(); a.map.dispose(); a.normalMap.dispose(); };
  }

  /**
   * Once, when the collision is ready: turn each street tree about its trunk to the heading at which its crown reaches
   * least into the walls around it, then slim the crown (to 72 % at most) if it still touches one.
   */
  function settle() {
    const o = new THREE.Vector3(), d = new THREE.Vector3(), wall = new Float32Array(BANDS * SECTORS), turn = new THREE.Matrix4(), opts = { staticOnly: true }, N = SECTORS, at = (b, k) => wall[b * N + ((k % N) + N) % N];
    for (const p of plants) {
      if (p.kind >= reach.length) continue;
      const e = p.m.elements, sy = e[5], sx = Math.hypot(e[0], e[1], e[2]), R = reach[p.kind], yaw = Math.atan2(e[8], e[10]) / TAU * N; let near = false;
      for (let b = 0; b < BANDS; b++) for (let a = 0; a < N; a++) {
        const t = (a + 0.5) / N * TAU; d.set(Math.cos(t), 0, -Math.sin(t)); o.set(p.x, p.y + (b + 0.5) * BAND * sy, p.z).addScaledVector(d, 0.4);   // from just outside its own trunk
        const h = G.physics.raycast(o, d, 6.6, opts); wall[b * N + a] = h ? h.distance + 0.4 : 99; if (h) near = true;
      }
      if (!near) continue;
      const over = (k) => { let c = 0; for (let b = 0; b < BANDS; b++) for (let a = 0; a < N; a++) { const q = R[b * N + a] * sx - at(b, a + k); if (q > 0) c += q; } return c; };
      const k0 = Math.round(yaw); let best = k0, c = over(k0); for (let j = 1; j < N; j++) { const v = over(k0 + j); if (v < c - 0.05) { c = v; best = k0 + j; } }
      let fit = 1; for (let b = 0; b < BANDS; b++) for (let a = 0; a < N; a++) { const q = R[b * N + a] * sx, k = a + best; if (q > 0.8 && Math.max(at(b, k - 1), at(b, k + 1)) < 90) fit = Math.min(fit, at(b, k) / q); }   // a wall, not a lone pole
      fit = Math.max(0.72, fit); turn.makeRotationY((best - yaw) / N * TAU); turn.scale(T.set(fit, 1, fit)); e[12] = e[13] = e[14] = 0; p.m.premultiply(turn).setPosition(p.x, p.y, p.z); mesh.setMatrixAt(p.id, p.m);
    }
    reach = null;
  }

  const cam = new THREE.Vector3();
  function update() {
    if (!G.camera) return; if (reach && G.physics?.ready) settle(); G.camera.getWorldPosition(cam); const rg = RANGE[G.gfx?.quality] || RANGE.high;
    for (let i = 0; i < plants.length; i++) {
      const p = plants[i], d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z), k = p.hide ? 0.45 : 1;
      let l = p.lod; if (d < rg[0] * k * (l > 0 ? 0.9 : 1)) l = 0; else if (d < rg[1] * k * (l > 1 ? 0.92 : 1)) l = 1; else l = 2;
      if (l !== p.lod) { p.lod = l; mesh.setGeometryIdAt(p.id, geo[p.kind][l]); }
      if (p.hide) { const on = d < p.hide; if (on !== p.on) { p.on = on; mesh.setVisibleAt(p.id, on); } }
    }
    for (let i = 0; i < decor.length; i++) { const p = decor[i], on = Math.hypot(p.x - cam.x, p.z - cam.z) < GROUND_RANGE; if (on !== p.on) { p.on = on; mesh.setVisibleAt(p.id, on); } }
  }

  const bag = SHAPES.flatMap((s, i) => (s.bare ? [] : Array(s.weight).fill(i))), GREY = new THREE.Color(1, 1, 1);
  const weeds = (r, k = 1) => add(plants, local(0, 0, 0, 0, r() * TAU, 0, k * (0.85 + r() * 0.3)), WEEDS, new THREE.Color(0.72 + r() * 0.16, 0.7 + r() * 0.1, 0.54), 60);
  return {
    /** Street tree. o: { height, leaves:false for bare, grate:false, litter:false }. Returns its height; `r` is read for the height first. */
    tree(r, o = {}) {
      const H = o.height || 6 + r() * 3, k = H / H0, kind = o.leaves === false ? 4 : r() < 0.1 ? 4 : bag[Math.floor(r() * bag.length)], s = SHAPES[kind], c = tint(r, TINT[s.tints[Math.floor(r() * s.tints.length)]]), girth = k * (0.92 + r() * 0.18);
      add(plants, local(0, 0, 0, (r() - 0.5) * 0.055, r() * TAU, (r() - 0.5) * 0.055, girth, k), kind, c, 0);
      if (o.grate !== false) add(decor, local(0, 0, 0, 0, 0, 0, 1), GRATE, GREY, 1);
      if (kind !== 4 && o.litter !== false) add(decor, local((r() - 0.5) * 1.1, 0.034, (r() - 0.5) * 1.1, 0, r() * TAU, 0, 0.8 + r() * 0.5), LITTER, c.clone().multiplyScalar(0.8), 1);
      return H;
    },
    /** Planter shrub rooted at local height y. */
    shrub(r, y) { add(plants, local(0, y, 0, 0, r() < 0.5 ? 0 : Math.PI, 0, 0.95 + r() * 0.12, 0.85 + r() * 0.3), SHRUB, tint(r, r() < 0.7 ? TINT.green : TINT.rust), 90); },
    weeds,
    /** Draw an asset-library plant with this batch instead of its own mesh (thousands of triangles each). True when taken. */
    model(key, r, size) {
      if (/^tree_/.test(key)) { this.tree(r, { height: size[1] * 0.92, grate: false, litter: false }); return true; }
      if (/^weeds_/.test(key)) { weeds(r, size[1] / 0.5); return true; }
      if (/^(shrub_dry|bush)_/.test(key)) { const k = size[1] / 1.3, dry = key[0] === 's'; add(plants, local(0, 0, 0, 0, r() * TAU, 0, k * (0.92 + r() * 0.16)), dry ? DRY : SHRUB, tint(r, dry ? TINT.dry : TINT.green), 80); return true; }
      return false;
    },
  };
}
