// LIFE geometry helpers. Primitives come from the robots' toolkit (src/ai/models/geo.js, a frozen Phase 1
// module); this file adds what vehicles and people need on top: placed copies, a parts collector that feeds
// either the kit's static batches or a captured Group, and lofted shells with a material per cell.
import * as THREE from 'three';
import { crease, boxUV, rbox, cyl, ball, lathe, revolve, loft, plate, rrect, fillet, tube, warp, flip, ring } from '../ai/models/geo.js';

export { crease, boxUV, rbox, cyl, ball, lathe, revolve, loft, plate, rrect, fillet, tube, warp, flip, ring };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

/** Raw geometry from flat position and index arrays. */
export function raw(P, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (I) g.setIndex(I);
  return g;
}

/** Matrix from { p:[x,y,z], r:[rx,ry,rz], s:number|[x,y,z] } (rotation order XYZ unless o.order). */
export function xf(o = {}, out = new THREE.Matrix4()) {
  const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
  return out.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), _s.set(s[0], s[1], s[2]));
}

/** Transformed copy of a raw geometry. */
export function place(geo, o) { return geo.clone().applyMatrix4(xf(o)); }

/** Quad a, b, c, d (counter-clockwise from the front) as raw geometry. */
export function quadGeo(a, b, c, d) { return raw([...a, ...b, ...c, ...d], [0, 1, 2, 0, 2, 3]); }

/** Point on a polyline [[s, y], ...] (sorted by s): linear interpolation, clamped at the ends. */
export function evalLine(pts, s) {
  if (s <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (s <= pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (s - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; }
  return pts[pts.length - 1][1];
}

/** Round the inner corners of an open polyline [[s, y], ...] with quadratic fillets of radius r (seg pieces each). */
export function roundLine(pts, r = 0.05, seg = 3) {
  const out = [pts[0].slice()];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const rr = Array.isArray(r) ? r[i] ?? 0.05 : r, d = Math.min(rr, la * 0.45, lb * 0.45);
    if (d < 1e-4) { out.push(p.slice()); continue; }
    const p0 = [p[0] + ((a[0] - p[0]) / la) * d, p[1] + ((a[1] - p[1]) / la) * d], p1 = [p[0] + ((b[0] - p[0]) / lb) * d, p[1] + ((b[1] - p[1]) / lb) * d];
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p1[1]]); }
  }
  out.push(pts[pts.length - 1].slice());
  for (let i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][0] + 1e-4) out[i][0] = out[i - 1][0] + 1e-4;   // keep s strictly increasing
  return out;
}

/**
 * Shell through cross-section loops. rows[i] = [[x, y, z], ...] (the same count in every row); quads between
 * neighbouring rows and neighbouring points. keyOf(i, j) names the part a cell belongs to (cells with a falsy
 * key are skipped). capA / capB: part keys for fans closing the first / last loop (the loop is treated as closed).
 * Winding: with rows advancing along +Z and points running from the right side (+X) over the top to the left,
 * faces point outwards. @returns {Map<string, THREE.BufferGeometry>} raw indexed geometry per part key
 */
export function shell(rows, keyOf, { capA = null, capB = null } = {}) {
  const out = new Map(), n = rows[0].length;
  const part = (k) => { let p = out.get(k); if (!p) out.set(k, (p = { P: [], I: [], map: new Map() })); return p; };
  const vert = (p, i, j) => { const id = i * n + j; let v = p.map.get(id); if (v === undefined) { v = p.P.length / 3; const q = rows[i][j]; p.P.push(q[0], q[1], q[2]); p.map.set(id, v); } return v; };
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const k = keyOf(i, j); if (!k) continue;
    const p = part(k), a = vert(p, i, j), b = vert(p, i, j + 1), c = vert(p, i + 1, j), d = vert(p, i + 1, j + 1);
    p.I.push(a, b, d, a, d, c);
  }
  const cap = (i, k, front) => {
    const p = part(k), row = rows[i]; let cx = 0, cy = 0, cz = 0; for (const q of row) { cx += q[0]; cy += q[1]; cz += q[2]; }
    const c = p.P.length / 3; p.P.push(cx / n, cy / n, cz / n);
    for (let j = 0; j < n; j++) { const a = vert(p, i, j), b = vert(p, i, (j + 1) % n); if (front) p.I.push(c, b, a); else p.I.push(c, a, b); }
  };
  if (capA) cap(0, capA, true);
  if (capB) cap(rows.length - 1, capB, false);
  const res = new Map(); for (const [k, p] of out) res.set(k, raw(p.P, p.I));
  return res;
}

/**
 * Collects pieces per material spec and turns them into meshes. A spec is a kit material spec
 * ('glass' or { name, color, roughness, metalness }); pieces that share a spec become one geometry.
 */
export class Parts {
  constructor() { this.groups = new Map(); this.tris = 0; }
  /**
   * Add a raw geometry. o: { p, r, s } placement, crease (degrees, default 46), m (extra Matrix4 applied last).
   * @returns {Parts} this
   */
  add(spec, geo, o = null) {
    const key = typeof spec === 'string' ? spec : JSON.stringify(spec);
    let g = this.groups.get(key); if (!g) this.groups.set(key, (g = { spec, pos: [], nrm: [] }));
    const c = crease(geo, o?.crease ?? 46), src = c.attributes.position.array, sn = c.attributes.normal.array, n = src.length / 3;
    if (o && (o.p || o.r || o.s !== undefined || o.m)) {
      xf(o, _m); if (o.m) _m.premultiply(o.m);
      _m3.getNormalMatrix(_m); const flipW = _m.determinant() < 0;
      const base = g.pos.length;
      for (let i = 0; i < n; i++) {
        _v.fromArray(src, i * 3).applyMatrix4(_m); g.pos.push(_v.x, _v.y, _v.z);
        _n.fromArray(sn, i * 3).applyMatrix3(_m3).normalize(); g.nrm.push(_n.x, _n.y, _n.z);
      }
      if (flipW) for (let t = 0; t < n; t += 3) for (const arr of [g.pos, g.nrm]) { const a = base + (t + 1) * 3, b = base + (t + 2) * 3; for (let k = 0; k < 3; k++) { const tmp = arr[a + k]; arr[a + k] = arr[b + k]; arr[b + k] = tmp; } }
    } else { for (let i = 0; i < src.length; i++) { g.pos.push(src[i]); g.nrm.push(sn[i]); } }
    this.tris += n / 3;
    return this;
  }
  /** Add a piece and its mirror image across the local YZ plane (x -> -x). */
  addMirror(spec, geo, o = {}) { this.add(spec, geo, o); return this.add(spec, geo, { ...o, m: (o.m ? o.m.clone() : new THREE.Matrix4()).premultiply(MIRROR_X) }); }
  /** Finished geometry per spec: [{ spec, geometry (non-indexed: position, normal) }]. */
  list() {
    const out = [];
    for (const g of this.groups.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3));
      out.push({ spec: g.spec, geometry: geo });
    }
    return out;
  }
  /**
   * Write every piece into the kit's current frame (static batches, or the Group being captured by core.capture).
   * UVs are box-projected at each material's real texture scale.
   */
  emit(core) {
    for (const { spec, geometry } of this.list()) {
      const mr = core.mat(spec);
      geometry.setAttribute('uv', new THREE.BufferAttribute(boxUV(geometry, mr.tile || 1), 2));
      core.geometry(mr, geometry, null);
      geometry.dispose();
    }
  }
}
const MIRROR_X = new THREE.Matrix4().makeScale(-1, 1, 1);

/** Plain box (centred), 12 triangles: seams, trim strips, lamp lenses at low detail. */
export function boxGeo(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2;
  return raw([-x, -y, -z, x, -y, -z, x, y, -z, -x, y, -z, -x, -y, z, x, -y, z, x, y, z, -x, y, z],
    [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3]);
}

/**
 * Surface of revolution around Y from an open profile [[radius, y], ...]. Faces point to the RIGHT of the
 * direction the profile is drawn in (radius to the right, y up): draw a tyre tread bottom to top, a wheel
 * face from the rim in to the centre.
 */
export function spin(profile, seg = 14) {
  const P = [], I = [], m = profile.length;
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (const p of profile) P.push(p[0] * s, p[1], p[0] * c); }
  for (let i = 0; i < seg; i++) {
    const i2 = (i + 1) % seg;
    for (let k = 0; k < m - 1; k++) {
      const A = i * m + k, B = i * m + k + 1, C = i2 * m + k, D = i2 * m + k + 1;
      if (profile[k][0] > 1e-5) I.push(A, C, D); if (profile[k + 1][0] > 1e-5) I.push(A, D, B);
    }
  }
  return raw(P, I);
}

/** Inside of a wheel arch: a strip of an X-axis cylinder (radius r, from xa to xb, angles a0..a1 measured from +Z towards +Y) facing the axis. */
export function archLiner(r, xa, xb, a0 = -0.4, a1 = Math.PI + 0.4, seg = 8) {
  const P = [], I = [];
  for (let k = 0; k <= seg; k++) { const a = a0 + ((a1 - a0) * k) / seg, y = Math.sin(a) * r, z = Math.cos(a) * r; P.push(xa, y, z, xb, y, z); }
  for (let k = 0; k < seg; k++) { const A = k * 2, B = A + 1, C = A + 2, D = A + 3; if (xb > xa) I.push(A, D, B, A, C, D); else I.push(A, B, D, A, D, C); }
  return raw(P, I);
}
