// ROBOTS rig builder. A robot is authored as rigid pieces attached to named bones; build() bakes every
// piece into ONE skinned geometry with a draw group per surface class (armor, dark, joint, sensor) plus one
// overlay geometry (decals and FX cards), so an articulated machine costs a handful of draw calls.
// The result is a blueprint shared by every instance of the type; instantiate() makes the per-robot bones.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crease, boxUV, cyl, quad } from './geo.js';
import { REG } from './textures.js';

const MAIN = ['armor', 'dark', 'joint', 'sensor'];
const CREASE = { armor: 52, dark: 38, joint: 38, sensor: 38, overlay: 89 };
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1), ONE = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _m3 = new THREE.Matrix3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _c = new THREE.Color();

/** Compose a matrix from { p:[x,y,z], r:[rx,ry,rz], s:number|[x,y,z], side:-1 } (side -1 mirrors across local X). */
export function xform(o = {}, out = new THREE.Matrix4()) {
  const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
  out.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), _n.set(s[0], s[1], s[2]));
  if (o.side === -1) out.premultiply(MIRROR);
  return out;
}

/**
 * Blueprint builder: bones, rigid-skinned pieces, decals, hitboxes, muzzles, pistons, whips and debris groups
 * are declared once per type and baked into shared geometry; instantiate() then makes cheap instances.
 */
export class Rig {
  /** @param {object} lib material library (tiles and colours are read while baking) */
  constructor(lib) {
    this.lib = lib; this.bones = []; this.map = new Map(); this.pieces = []; this.hits = []; this.nodes = []; this.pistons = [];
    this.whips = []; this.debrisRoots = []; this.slots = []; this.fxNames = [];
    /** Darken armour toward the ground: { y0, y1, k } in bind space, or null. */
    this.grime = { y0: 0, y1: 0.5, k: 0.8 };
  }
  /** Bone record by name (throws on a typo, so a bad rig fails while it is being built). */
  b(name) { const b = this.map.get(name); if (!b) throw new Error(`[robots] unknown bone "${name}"`); return b; }
  /** Declare a bone. pos/rot are relative to the parent in the bind pose. Returns the name. */
  bone(name, parent = null, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const local = xform({ p: pos, r: rot });
    const bind = parent ? this.b(parent).bind.clone().multiply(local) : local.clone();
    const b = { name, parent, pos, rot, index: this.bones.length, bind };
    this.bones.push(b); this.map.set(name, b);
    return name;
  }
  /**
   * Attach a piece. mat: 'armor' | 'dark' | 'joint' | 'sensor' | 'overlay'.
   * o: { p, r, s, order, side, mx (also add the X mirror), c (tint hex), ao (0..1), alpha (overlay opacity), crease (deg),
   *      blend: { to: bone, a:[x,y,z], b:[x,y,z], pow } (soft skin toward a second bone along a to b, bone-local) }
   */
  add(mat, bone, geo, o = {}) {
    if (o.mx) { const first = this.add(mat, bone, geo, { ...o, mx: false }); this.add(mat, bone, geo, { ...o, mx: false, side: -(o.side || 1) }); return first; }
    const piece = { mat, bone: this.b(bone), geo, o };
    this.pieces.push(piece);
    return piece;
  }
  /** Triangle soup of a piece in its bone's space (for decal projection). */
  _soup(piece) {
    if (piece.soup) return piece.soup;
    const g = crease(piece.geo, piece.o.crease ?? CREASE[piece.mat]), src = g.attributes.position.array, M = xform(piece.o, new THREE.Matrix4()), out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 3) _v.fromArray(src, i).applyMatrix4(M).toArray(out, i);
    return (piece.soup = out);
  }
  /** Nearest hit of a bone-space ray on a piece: { t, p: Vector3, n: Vector3 (facing the ray) } or null. */
  _ray(piece, o, d, max = 10) {
    const P = this._soup(piece); let best = max, hit = null;
    for (let i = 0; i < P.length; i += 9) {
      const e1x = P[i + 3] - P[i], e1y = P[i + 4] - P[i + 1], e1z = P[i + 5] - P[i + 2], e2x = P[i + 6] - P[i], e2y = P[i + 7] - P[i + 1], e2z = P[i + 8] - P[i + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det, tx = o.x - P[i], ty = o.y - P[i + 1], tz = o.z - P[i + 2], u = (tx * px + ty * py + tz * pz) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-5 && t < best) { best = t; hit = hit || { t: 0, p: new THREE.Vector3(), n: new THREE.Vector3() }; hit.n.set(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x); }
    }
    if (!hit) return null;
    hit.t = best; hit.p.copy(d).multiplyScalar(best).add(o); hit.n.normalize(); if (hit.n.dot(d) > 0) hit.n.negate();
    return hit;
  }
  /** Grid of points wrapped onto a piece around the spot a ray hits: { P: number[], N: number[], nu, nv } or null. */
  _wrap(piece, w, h, from, dir, o = {}) {
    const O = new THREE.Vector3().fromArray(from), D = new THREE.Vector3().fromArray(dir).normalize(), hit = this._ray(piece, O, D);
    if (!hit) { console.warn('[robots] decal ray missed', from, dir); return null; }
    const n = hit.n.clone(), up = new THREE.Vector3().fromArray(o.up || (Math.abs(n.y) > 0.92 ? [0, 0, -1] : [0, 1, 0]));
    const x = new THREE.Vector3().crossVectors(up, n).normalize(), y = new THREE.Vector3().crossVectors(n, x);
    if (o.roll) { x.applyAxisAngle(n, o.roll); y.applyAxisAngle(n, o.roll); }
    const nu = o.nu ?? Math.max(2, Math.ceil(w / 0.03)), nv = o.nv ?? Math.max(1, Math.ceil(h / 0.03)), P = [], N = [], lift = o.lift ?? 0.0016;
    const s = new THREE.Vector3(), back = n.clone().negate();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      s.copy(hit.p).addScaledVector(x, (i / nu - 0.5) * w).addScaledVector(y, (j / nv - 0.5) * h).addScaledVector(n, 0.04);
      const q = this._ray(piece, s, back, 0.09);
      if (q) { s.copy(q.p).addScaledVector(q.n, lift); N.push(q.n.x, q.n.y, q.n.z); } else { s.addScaledVector(n, -0.04 + lift); N.push(n.x, n.y, n.z); }
      P.push(s.x, s.y, s.z);
    }
    return { P, N, nu, nv };
  }
  /**
   * Project a decal onto a piece (returned by add()) so it follows the surface. from / dir: a bone-space
   * ray that picks the spot. o: { roll, up:[x,y,z], nu, nv, alpha, flipU, lift }
   */
  stick(piece, region, w, h, from, dir, o = {}) {
    const g = this._wrap(piece, w, h, from, dir, o); if (!g) return this;
    const uv = REG[region], U = [], I = [], u0 = o.flipU ? uv[2] : uv[0], u1 = o.flipU ? uv[0] : uv[2];
    for (let j = 0; j <= g.nv; j++) for (let i = 0; i <= g.nu; i++) U.push(u0 + (u1 - u0) * (i / g.nu), uv[1] + (uv[3] - uv[1]) * (j / g.nv));
    for (let j = 0; j < g.nv; j++) for (let i = 0; i < g.nu; i++) { const a = j * (g.nu + 1) + i, b = a + 1, c = a + g.nu + 1, d = c + 1; I.push(a, b, d, a, d, c); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    this.pieces.push({ mat: 'overlay', bone: piece.bone, geo, o: { alpha: o.alpha } });
    return this;
  }
  /** Decal from the atlas: a w x h card whose +Z faces out of the surface. */
  decal(bone, region, w, h, o = {}) { this.add('overlay', bone, quad(REG[region], w, h, { flipU: o.flipU, repeat: o.repeat }), o); return this; }
  /** Hitbox: shape is { r } (sphere) or { half:[x,y,z] } (box); o: { p, r }. mult is the damage multiplier. */
  hit(bone, part, mult, shape, o = {}) { this.hits.push({ bone, part, mult, shape, o }); return this; }
  /** Named attachment point (muzzles, the eye, effect anchors). Local -Z is "forward". */
  node(name, bone, p = [0, 0, 0], r = [0, 0, 0]) { this.nodes.push({ name, bone, p, r }); return this; }
  /** FX card bone: hidden (scaled to nothing) until the robot shows it. Returns the bone name to add overlay quads to. */
  fx(name, bone, p = [0, 0, 0], r = [0, 0, 0]) { this.fxNames.push(name); return this.bone('fx_' + name, bone, p, r); }
  /**
   * Two-digit unit number slot (filled per instance). Flat: number(bone, { p, r, h, white }). Wrapped onto a
   * piece: number(bone, { on: piece, from, dir, h, white, roll, up }). All slots must be on the same bone.
   */
  number(bone, o) {
    const slot = { bone, ...o };
    if (o.on) { slot.grid = this._wrap(o.on, o.h * 0.66 * 1.96, o.h, o.from, o.dir, { ...o, nu: 4, nv: 2 }); slot.on = null; if (!slot.grid) return this; }
    this.slots.push(slot); return this;
  }
  /** Subtree that breaks off as one debris piece when the robot is destroyed. */
  debris(name, bone, part = name) { this.debrisRoots.push({ name, bone: this.b(bone), part }); return this; }

  /**
   * Hydraulic piston between point pa on boneA and point pb on boneB (bone-local). Both halves re-aim at
   * each other every frame, so the rod really slides as the joint moves.
   * o: { rc (barrel radius), rr (rod radius), lc, lr (lengths), c (barrel tint), mat }
   */
  piston(name, boneA, pa, boneB, pb, o = {}) {
    const A = _v.set(pa[0], pa[1], pa[2]).applyMatrix4(this.b(boneA).bind).clone(), B = _v.set(pb[0], pb[1], pb[2]).applyMatrix4(this.b(boneB).bind).clone();
    const d = A.distanceTo(B), rc = o.rc ?? 0.016, rr = o.rr ?? rc * 0.55, lc = o.lc ?? d * 0.56, lr = o.lr ?? d * 0.56;
    const c = this.bone(name + '_c', boneA, pa), r = this.bone(name + '_r', boneB, pb);
    this.add(o.mat || 'dark', c, cyl(rc, rc, lc, 10), { p: [0, lc / 2, 0], c: o.c ?? 0x9a9da3 });
    this.add('joint', c, cyl(rc * 1.22, rc * 1.22, rc * 1.1, 10), { p: [0, lc - rc * 0.55, 0], c: 0x8a8d92 });
    this.add('joint', c, cyl(rc * 0.9, rc * 0.9, rc * 2.9, 8), { r: [0, 0, Math.PI / 2], c: 0x6e7176 });
    this.add('joint', r, cyl(rr, rr, lr, 8), { p: [0, lr / 2, 0] });
    this.add('joint', r, cyl(rr * 1.9, rr * 1.9, rc * 2.6, 8), { r: [0, 0, Math.PI / 2], c: 0x6e7176 });
    this.pistons.push({ c, r });
    return this;
  }

  /**
   * Flexible antenna whip from point p on a bone. The whip bone springs at runtime; the rod is soft-skinned
   * so it bends along its length. o: { len, r0, r1, lean:[rx, rz], c }
   */
  whip(name, bone, p, o = {}) {
    const len = o.len ?? 0.3, r0 = o.r0 ?? 0.004, r1 = o.r1 ?? 0.0018, lean = o.lean || [0, 0];
    const base = this.bone(name + '_b', bone, p, [lean[0], 0, lean[1]]), tip = this.bone(name, base);
    const g = new THREE.CylinderGeometry(r1, r0, len, 5, 6); g.translate(0, len / 2, 0); g.deleteAttribute('normal');
    this.add('dark', base, g, { c: o.c ?? 0x55585d, blend: { to: tip, a: [0, 0, 0], b: [0, len, 0], pow: 1.6 } });
    this.add('dark', base, cyl(r0 * 2.6, r0 * 3, r0 * 5, 8), { p: [0, r0 * 2.5, 0], c: 0x8a8d92 });
    this.add('dark', tip, cyl(r1 * 2.2, r1 * 2.2, r1 * 5, 6), { p: [0, len, 0], c: 0x33353a });
    this.whips.push({ name, len });
    return name;
  }

  /** Bake everything. meta: { height, radius, groundOffset, ... } is copied onto the blueprint. */
  build(meta = {}) {
    const lib = this.lib, acc = {}, perBone = this.bones.map(() => []);
    for (const k of [...MAIN, 'overlay']) acc[k] = { pos: [], nrm: [], uv: [], col: [], si: [], sw: [], count: 0 };
    const baseCol = { armor: lib.colors.armor, dark: lib.colors.dark, joint: lib.colors.joint };
    for (const pc of this.pieces) {
      const { mat, bone, o } = pc, overlay = mat === 'overlay';
      const g = crease(pc.geo, o.crease ?? CREASE[mat]);
      const M = xform(o, _m), det = M.determinant();
      const src = g.attributes.position.array, sn = g.attributes.normal.array, n = src.length / 3;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      _m3.getNormalMatrix(M);
      for (let i = 0; i < n; i++) {
        _v.fromArray(src, i * 3).applyMatrix4(M).toArray(pos, i * 3);
        _n.fromArray(sn, i * 3).applyMatrix3(_m3).normalize().toArray(nrm, i * 3);
      }
      let uv;
      if (overlay) { if (!g.attributes.uv) throw new Error('[robots] overlay piece needs uv'); uv = new Float32Array(g.attributes.uv.array); }
      else uv = mat === 'sensor' ? new Float32Array(n * 2) : boxUV({ attributes: { position: { array: pos } } }, lib.tiles[mat]);
      if (det < 0) for (let t = 0; t < n; t += 3) { swap(pos, t + 1, t + 2, 3); swap(nrm, t + 1, t + 2, 3); swap(uv, t + 1, t + 2, 2); }
      // skin weights (in bone-local space, before the bind transform)
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), bl = o.blend, to = bl ? this.b(bl.to).index : 0;
      let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, inv = 0;
      if (bl) { [ax, ay, az] = bl.a; bx = bl.b[0] - ax; by = bl.b[1] - ay; bz = bl.b[2] - az; inv = 1 / (bx * bx + by * by + bz * bz); }
      for (let i = 0; i < n; i++) {
        let w = 0;
        if (bl) { const t = Math.max(0, Math.min(1, ((pos[i * 3] - ax) * bx + (pos[i * 3 + 1] - ay) * by + (pos[i * 3 + 2] - az) * bz) * inv)); w = bl.pow ? t ** bl.pow : t * t * (3 - 2 * t); }
        si[i * 4] = bone.index; si[i * 4 + 1] = to; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w;
      }
      // tint (linear), ambient occlusion, then into bind space
      _c.set(o.c ?? 0xffffff); const ao = o.ao ?? 1, alpha = Math.round((o.alpha ?? 1) * 255);
      const col = new Uint8Array(n * 4), bpos = new Float32Array(n * 3), bnrm = new Float32Array(n * 3);
      _m3.setFromMatrix4(bone.bind);
      for (let i = 0; i < n; i++) {
        _v.fromArray(pos, i * 3).applyMatrix4(bone.bind).toArray(bpos, i * 3);
        _n.fromArray(nrm, i * 3).applyMatrix3(_m3).toArray(bnrm, i * 3);
        let k = ao;
        if (this.grime && mat === 'armor') { const t = Math.max(0, Math.min(1, (_v.y - this.grime.y0) / (this.grime.y1 - this.grime.y0))); k *= this.grime.k + (1 - this.grime.k) * t * t * (3 - 2 * t); }
        if (mat !== 'overlay' && mat !== 'sensor') k *= 0.86 + 0.14 * Math.max(0, Math.min(1, _n.y * 0.5 + 0.7));   // faint sky occlusion on undersides
        col[i * 4] = Math.min(255, _c.r * k * 255); col[i * 4 + 1] = Math.min(255, _c.g * k * 255); col[i * 4 + 2] = Math.min(255, _c.b * k * 255); col[i * 4 + 3] = alpha;
      }
      const a = acc[mat];
      a.pos.push(bpos); a.nrm.push(bnrm); a.uv.push(uv); a.col.push(col); a.si.push(si); a.sw.push(sw); a.count += n;
      if (!overlay && mat !== 'sensor') perBone[bone.index].push({ pos, nrm, col, base: baseCol[mat] });
    }
    const geometry = assemble(MAIN.map((k) => acc[k]), true);
    const overlay = acc.overlay.count ? assemble([acc.overlay], false) : null;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox, sphere = new THREE.Sphere(box.getCenter(new THREE.Vector3()), box.getSize(_v).length() * 0.5 * 1.45);
    geometry.boundingSphere = sphere.clone();
    if (overlay) { overlay.boundingBox = box.clone(); overlay.boundingSphere = sphere.clone(); }
    const bp = {
      ...meta, geometry, overlay, sphere, box,
      bones: this.bones.map((b) => ({ name: b.name, parent: b.parent, pos: b.pos, rot: b.rot })),
      inverses: this.bones.map((b) => b.bind.clone().invert()),
      binds: this.bones.map((b) => b.bind.clone()),
      hits: this.hits, nodes: this.nodes, pistons: this.pistons, whips: this.whips, fx: this.fxNames, slots: this.slots,
      debris: this._debris(perBone), numbers: new Map(),
      triangles: (geometry.index.count + (overlay ? overlay.index.count : 0)) / 3, vertices: geometry.attributes.position.count + (overlay ? overlay.attributes.position.count : 0),
    };
    this.pieces = null;
    return bp;
  }

  _debris(perBone) {
    const owner = new Map();                                             // bone index -> debris root
    for (const d of this.debrisRoots) owner.set(d.bone.index, d);
    const find = (b) => { for (let x = b; x; x = x.parent ? this.b(x.parent) : null) if (owner.has(x.index)) return owner.get(x.index); return null; };
    const lists = new Map(this.debrisRoots.map((d) => [d, []]));
    for (const b of this.bones) { const d = find(b); if (d && perBone[b.index].length) lists.get(d).push(b); }
    const out = [];
    for (const [d, bones] of lists) {
      let n = 0; for (const b of bones) for (const p of perBone[b.index]) n += p.pos.length / 3;
      if (!n) continue;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Uint8Array(n * 4), inv = d.bone.bind.clone().invert();
      let o = 0;
      for (const b of bones) {
        _m.multiplyMatrices(inv, b.bind); _m3.setFromMatrix4(_m);
        for (const p of perBone[b.index]) for (let i = 0; i < p.pos.length / 3; i++, o++) {
          _v.fromArray(p.pos, i * 3).applyMatrix4(_m).toArray(pos, o * 3); _n.fromArray(p.nrm, i * 3).applyMatrix3(_m3).toArray(nrm, o * 3);
          col[o * 4] = p.col[i * 4] * p.base.r * 0.62; col[o * 4 + 1] = p.col[i * 4 + 1] * p.base.g * 0.6; col[o * 4 + 2] = p.col[i * 4 + 2] * p.base.b * 0.58; col[o * 4 + 3] = 255;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
      g.computeBoundingSphere();
      out.push({ name: d.name, part: d.part, bone: d.bone.name, geometry: g, center: g.boundingSphere.center.clone(), radius: g.boundingSphere.radius });
    }
    return out;
  }
}

function swap(a, i, j, s) { for (let k = 0; k < s; k++) { const t = a[i * s + k]; a[i * s + k] = a[j * s + k]; a[j * s + k] = t; } }

function assemble(groups, skinnedGroups) {
  let total = 0; for (const g of groups) total += g.count;
  const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Uint8Array(total * 4), si = new Uint16Array(total * 4), sw = new Float32Array(total * 4);
  const geo = new THREE.BufferGeometry();
  let o = 0;
  groups.forEach((g, gi) => {
    const start = o;
    for (let c = 0; c < g.pos.length; c++) {
      pos.set(g.pos[c], o * 3); nrm.set(g.nrm[c], o * 3); uv.set(g.uv[c], o * 2); col.set(g.col[c], o * 4); si.set(g.si[c], o * 4); sw.set(g.sw[c], o * 4);
      o += g.pos[c].length / 3;
    }
    if (skinnedGroups && o > start) geo.addGroup(start, o - start, gi);
  });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const merged = mergeVertices(geo, 1e-5);
  geo.dispose();
  return merged;
}

/**
 * Geometry for a unit number on a blueprint's slots (cached per number, shared by instances).
 * @returns {THREE.BufferGeometry|null}
 */
export function numberGeometry(bp, n) {
  if (!bp.slots.length) return null;
  n = ((n % 100) + 100) % 100;
  if (bp.numbers.has(n)) return bp.numbers.get(n);
  const P = [], N = [], U = [], I = [], digits = [Math.floor(n / 10), n % 10];
  for (const s of bp.slots) {
    if (s.grid) {                                             // wrapped slot: a 5 x 3 point grid, two columns per digit
      const G = s.grid;
      digits.forEach((dg, k) => {
        const r = REG[(s.white ? 'w' : 'd') + dg], o = P.length / 3;
        for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) { const q = (j * 5 + k * 2 + i) * 3; P.push(G.P[q], G.P[q + 1], G.P[q + 2]); N.push(G.N[q], G.N[q + 1], G.N[q + 2]); U.push(r[0] + (r[2] - r[0]) * (i / 2), r[1] + (r[3] - r[1]) * (j / 2)); }
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = o + j * 3 + i; I.push(a, a + 1, a + 4, a, a + 4, a + 3); }
      });
      continue;
    }
    const M = xform(s, new THREE.Matrix4()), h = s.h, w = h * 0.66;
    _m3.getNormalMatrix(M); _n.set(0, 0, 1).applyMatrix3(_m3).normalize();
    digits.forEach((dg, k) => {
      const r = REG[(s.white ? 'w' : 'd') + dg], x0 = (k - 1) * w * 0.98, o = P.length / 3;
      for (const [x, y, u, v] of [[x0, -h / 2, r[0], r[1]], [x0 + w, -h / 2, r[2], r[1]], [x0 + w, h / 2, r[2], r[3]], [x0, h / 2, r[0], r[3]]]) {
        _v.set(x, y, 0).applyMatrix4(M); P.push(_v.x, _v.y, _v.z); N.push(_n.x, _n.y, _n.z); U.push(u, v);
      }
      if (M.determinant() < 0) I.push(o, o + 2, o + 1, o, o + 3, o + 2); else I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  bp.numbers.set(n, g);
  return g;
}

/**
 * Make the per-robot objects for a blueprint: root group, bones, skeleton, the skinned meshes, hitbox and
 * attachment nodes. Geometry and the surface materials are shared; the skeleton and `sensor` are per instance.
 */
export function instantiate(bp, lib, sensor) {
  const root = new THREE.Group(), bones = {}, list = [];
  for (const d of bp.bones) {
    const b = new THREE.Bone(); b.name = d.name;
    b.position.set(d.pos[0], d.pos[1], d.pos[2]); b.rotation.set(d.rot[0], d.rot[1], d.rot[2]);
    (d.parent ? bones[d.parent] : root).add(b); bones[d.name] = b; list.push(b);
  }
  const skeleton = new THREE.Skeleton(list, bp.inverses);
  const mesh = new THREE.SkinnedMesh(bp.geometry, [lib.armor, lib.dark, lib.joint, sensor]);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.boundingSphere = bp.sphere.clone(); mesh.boundingBox = bp.box.clone();
  root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
  let overlay = null;
  if (bp.overlay) {
    overlay = new THREE.SkinnedMesh(bp.overlay, lib.overlay);
    overlay.castShadow = false; overlay.receiveShadow = true; overlay.boundingSphere = bp.sphere.clone(); overlay.boundingBox = bp.box.clone(); overlay.renderOrder = 2;
    root.add(overlay); overlay.bind(skeleton, new THREE.Matrix4());
  }
  const nodes = {}, muzzles = [];
  for (const n of bp.nodes) {
    const o = new THREE.Object3D(); o.name = n.name; o.position.set(n.p[0], n.p[1], n.p[2]); o.rotation.set(n.r[0], n.r[1], n.r[2]);
    bones[n.bone].add(o); nodes[n.name] = o;
    if (n.name.startsWith('muzzle')) muzzles.push(o);
  }
  const hitboxes = bp.hits.map((h) => {
    const o = new THREE.Object3D(), p = h.o.p || [0, 0, 0], r = h.o.r || [0, 0, 0];
    o.position.set(p[0], p[1], p[2]); o.rotation.set(r[0], r[1], r[2]); bones[h.bone].add(o);
    return h.shape.r !== undefined ? { node: o, shape: 'sphere', radius: h.shape.r, mult: h.mult, part: h.part }
      : { node: o, shape: 'box', half: new THREE.Vector3(h.shape.half[0], h.shape.half[1], h.shape.half[2]), mult: h.mult, part: h.part };
  });
  const fx = {};
  for (const name of bp.fx) { fx[name] = bones['fx_' + name]; fx[name].scale.setScalar(1e-4); }
  return { root, bones, list, skeleton, mesh, overlay, nodes, muzzles, hitboxes, fx, pistons: bp.pistons.map((p) => ({ c: bones[p.c], r: bones[p.r] })) };
}
