// ROBOTS geometry toolkit: the hard-surface vocabulary every Castellan machine is modelled with.
// Generators return RAW geometry (positions, sometimes an index and uv). Normals are always computed by
// crease() (area-weighted, split above a crease angle) when a piece is added to a rig, so bevels shade
// like machined edges instead of faceted primitives.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const creaseCache = new WeakMap();

/**
 * Weighted, creased normals. Faces meeting at less than `angleDeg` share a smooth normal (weighted by face
 * area, so large flats stay flat and bevels carry the gradient); sharper edges stay hard.
 * @param {THREE.BufferGeometry} geo raw geometry (indexed or not)
 * @param {number} [angleDeg=42]
 * @returns {THREE.BufferGeometry} non-indexed geometry with position, normal and (if present) uv. Cached per input.
 */
export function crease(geo, angleDeg = 42) {
  let per = creaseCache.get(geo);
  if (!per) creaseCache.set(geo, (per = new Map()));
  if (per.has(angleDeg)) return per.get(angleDeg);
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.attributes.position.array, tris = pos.length / 9;
  const fn = new Float32Array(tris * 3), fw = new Float32Array(tris), lists = new Array(tris * 3), map = new Map();
  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    _a.set(pos[o], pos[o + 1], pos[o + 2]); _b.set(pos[o + 3], pos[o + 4], pos[o + 5]); _c.set(pos[o + 6], pos[o + 7], pos[o + 8]);
    _n.subVectors(_b, _a).cross(_c.sub(_a));
    const len = _n.length();
    fw[t] = len;
    if (len > 1e-12) { fn[t * 3] = _n.x / len; fn[t * 3 + 1] = _n.y / len; fn[t * 3 + 2] = _n.z / len; }
    for (let k = 0; k < 3; k++) {
      const i = o + k * 3;
      const key = Math.round(pos[i] * 2e4) + '_' + Math.round(pos[i + 1] * 2e4) + '_' + Math.round(pos[i + 2] * 2e4);
      let arr = map.get(key);
      if (!arr) map.set(key, (arr = []));
      arr.push(t); lists[t * 3 + k] = arr;
    }
  }
  const out = new Float32Array(pos.length), cosA = Math.cos((angleDeg * Math.PI) / 180);
  for (let t = 0; t < tris; t++) {
    const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const arr = lists[t * 3 + k];
      let x = 0, y = 0, z = 0;
      for (let q = 0; q < arr.length; q++) {
        const u = arr[q], ux = fn[u * 3], uy = fn[u * 3 + 1], uz = fn[u * 3 + 2];
        if (ux * nx + uy * ny + uz * nz >= cosA) { const w = fw[u]; x += ux * w; y += uy * w; z += uz * w; }
      }
      const l = Math.hypot(x, y, z), i = t * 9 + k * 3;
      if (l > 1e-12) { out[i] = x / l; out[i + 1] = y / l; out[i + 2] = z / l; } else { out[i] = nx; out[i + 1] = ny; out[i + 2] = nz || 1; }
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  per.set(angleDeg, g);
  return g;
}

/** Flip every triangle if the (closed) mesh is inside out. Works on indexed and non-indexed raw geometry. */
export function orient(g) {
  const p = g.attributes.position, idx = g.index;
  const n = idx ? idx.count : p.count;
  let vol = 0;
  for (let i = 0; i < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    _a.fromBufferAttribute(p, a); _b.fromBufferAttribute(p, b); _c.fromBufferAttribute(p, c);
    vol += _a.dot(_b.cross(_c));
  }
  if (vol < 0) flip(g);
  return g;
}

/** Reverse triangle winding in place. */
export function flip(g) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
  else for (const name of Object.keys(g.attributes)) {
    const at = g.attributes[name], s = at.itemSize, a = at.array;
    for (let i = 0; i < at.count; i += 3) for (let k = 0; k < s; k++) { const x = (i + 1) * s + k, y = (i + 2) * s + k, t = a[x]; a[x] = a[y]; a[y] = t; }
  }
  return g;
}

function raw(positions, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (indices) g.setIndex(indices);
  return g;
}
const strip = (g) => { g.deleteAttribute('normal'); return g; };

/** Move every vertex through fn(v: Vector3) (mutate v). Normals are recomputed when the piece is added. */
export function warp(geo, fn) {
  const g = geo.clone(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { _a.fromBufferAttribute(p, i); fn(_a); p.setXYZ(i, _a.x, _a.y, _a.z); }
  g.deleteAttribute('normal');
  return g;
}

/**
 * Chamfered box (centred): flat faces, 45 degree edge chamfers, corner facets. 44 triangles. With a crease
 * angle above 45 the chamfers shade as rounded edges; below it they stay crisp like machined stock.
 */
export function cbox(w, h, d, c = 0.006) {
  const hx = w / 2, hy = h / 2, hz = d / 2; c = Math.min(c, hx * 0.9, hy * 0.9, hz * 0.9);
  const P = [], I = [], id = (sx, sy, sz, f) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + f;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    P.push(sx * hx, sy * (hy - c), sz * (hz - c), sx * (hx - c), sy * hy, sz * (hz - c), sx * (hx - c), sy * (hy - c), sz * hz);
  const poly = (ids) => {                                    // convex: wind every polygon away from the centre
    _a.fromArray(P, ids[0] * 3); _b.fromArray(P, ids[1] * 3); _c.fromArray(P, ids[2] * 3);
    _n.subVectors(_b, _a).cross(_c.clone().sub(_a));
    if (_n.dot(_a.add(_b).add(_c)) < 0) ids.reverse();
    for (let i = 1; i < ids.length - 1; i++) I.push(ids[0], ids[i], ids[i + 1]);
  };
  for (const s of [-1, 1]) {
    poly([id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0)]);
    poly([id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1)]);
    poly([id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2)]);
    for (const t of [-1, 1]) {
      poly([id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, 1, 1), id(s, t, -1, 1)]);      // edges along Z
      poly([id(s, -1, t, 0), id(s, 1, t, 0), id(s, 1, t, 2), id(s, -1, t, 2)]);      // edges along Y
      poly([id(-1, s, t, 1), id(1, s, t, 1), id(1, s, t, 2), id(-1, s, t, 2)]);      // edges along X
      for (const u of [-1, 1]) poly([id(s, t, u, 0), id(s, t, u, 1), id(s, t, u, 2)]);
    }
  }
  return raw(P, I);
}

/** Bevelled box (centred). seg <= 2: chamfered (cheap); seg > 2: properly rounded edges of radius r. */
export function rbox(w, h, d, r = 0.008, seg = 2) {
  if (seg <= 2) return cbox(w, h, d, r);
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return strip(new RoundedBoxGeometry(w, h, d, seg, r));
}

/** Cylinder along Y (centred). */
export function cyl(rTop, rBot, h, seg = 14, open = false) { return strip(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open)); }
/** Sphere. */
export function ball(r, w = 14, h = 10) { return strip(new THREE.SphereGeometry(r, w, h)); }
/** Torus in the XZ plane (axis Y). */
export function ring(R, r, seg = 20, tube = 8) { const g = new THREE.TorusGeometry(R, r, tube, seg); g.rotateX(Math.PI / 2); return strip(g); }

/**
 * Lathe around Y from an open profile [[radius, y], ...] (bottom to top or top to bottom). Start and end
 * at radius 0 for a closed solid. Repeat a point to force a hard edge is not needed: crease() handles it.
 */
export function lathe(profile, seg = 16) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(Math.max(p[0], 1e-5), p[1])), seg);
  return orient(strip(g));
}

/**
 * Revolve a CLOSED cross-section [[radius, y], ...] around Y between angles a0 and a1 (radians; angle 0
 * is +Z, growing toward +X). Partial revolves get flat end caps: armour wraps, guards, yokes, shrouds.
 */
export function revolve(section, { seg = 16, a0 = 0, a1 = Math.PI * 2 } = {}) {
  const m = section.length, full = a1 - a0 >= Math.PI * 2 - 1e-4, rings = full ? seg : seg + 1;
  const P = [], I = [];
  for (let i = 0; i < rings; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, s = Math.sin(a), c = Math.cos(a);
    for (let k = 0; k < m; k++) P.push(section[k][0] * s, section[k][1], section[k][0] * c);
  }
  for (let i = 0; i < seg; i++) {
    const i2 = full ? (i + 1) % seg : i + 1;
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m, a = i * m + k, b = i * m + k2, c = i2 * m + k, d = i2 * m + k2;
      I.push(a, d, b, a, c, d);
    }
  }
  if (!full) {
    const contour = section.map((p) => new THREE.Vector2(p[0], p[1]));
    const faces = THREE.ShapeUtils.triangulateShape(contour, []);
    const area2 = (f) => (contour[f[1]].x - contour[f[0]].x) * (contour[f[2]].y - contour[f[0]].y) - (contour[f[2]].x - contour[f[0]].x) * (contour[f[1]].y - contour[f[0]].y);
    const ccw = THREE.ShapeUtils.area(contour) > 0, last = seg * m;
    for (const f of faces) {
      const pos = area2(f) > 0;                     // triangle is counter-clockwise in (radius, y)
      const [x, y, z] = pos === ccw ? [f[0], f[1], f[2]] : [f[0], f[2], f[1]];
      I.push(x, y, z, last + x, last + z, last + y);
    }
  }
  return orient(raw(P, I));
}

/**
 * Loft a hull through superellipse cross-sections. Each station: { z, w, h, n?, x?, y?, top?, bot?, lo?, hi? }
 * (z = distance along the loft axis, w/h = section size, n = corner sharpness: 2 ellipse, 4+ rounded box,
 * top/bot = width scale at the top/bottom edge, lo/hi = clamp the section's vertical coordinate to flatten it).
 * axis: 'f' runs forward (-Z, section x = right, y = up), 'y' runs up (section x = right, y = forward),
 * 'x' runs right (section x = forward, y = up), 'z' is the canonical frame.
 */
export function loft(stations, { seg = 20, axis = 'f', caps = true } = {}) {
  const P = [], I = [], R = stations.length, sx = axis === 'f' ? -1 : 1;
  for (const s of stations) {
    const e = 2 / (s.n ?? 4), hw = s.w / 2, hh = s.h / 2, top = s.top ?? 1, bot = s.bot ?? 1;
    for (let j = 0; j < seg; j++) {
      const t = ((j + 0.5) / seg) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
      let px = Math.sign(c) * Math.abs(c) ** e * hw;
      const k = Math.sign(sn) * Math.abs(sn) ** e;
      let py = k * hh;
      px *= k > 0 ? 1 + (top - 1) * k : 1 + (bot - 1) * -k;
      if (s.lo !== undefined && py < s.lo) py = s.lo;
      if (s.hi !== undefined && py > s.hi) py = s.hi;
      P.push((px + (s.x || 0) * sx) , py + (s.y || 0), s.z);
    }
  }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) {
    const j2 = (j + 1) % seg, a = i * seg + j, b = i * seg + j2, c = (i + 1) * seg + j, d = (i + 1) * seg + j2;
    I.push(a, b, d, a, d, c);
  }
  if (caps) for (const end of [0, R - 1]) {
    const s = stations[end], ci = P.length / 3, o = end * seg;
    let cx = 0, cy = 0;
    for (let j = 0; j < seg; j++) { cx += P[(o + j) * 3]; cy += P[(o + j) * 3 + 1]; }
    P.push(cx / seg, cy / seg, s.z);
    for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; if (end === 0) I.push(ci, o + j2, o + j); else I.push(ci, o + j, o + j2); }
  }
  const g = orient(raw(P, I));
  if (axis === 'f') g.rotateY(Math.PI); else if (axis === 'y') g.rotateX(-Math.PI / 2); else if (axis === 'x') g.rotateY(Math.PI / 2);
  return g;
}

/** Round the corners of a 2D polygon [[x, y], ...]. r may be a number or one radius per corner. */
export function fillet(pts, r = 0.01, seg = 3) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], rr = Array.isArray(r) ? r[i] : r;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const d = Math.min(rr, la * 0.45, lb * 0.45);
    if (d < 1e-5) { out.push([p[0], p[1]]); continue; }
    const p0 = [p[0] + ((a[0] - p[0]) / la) * d, p[1] + ((a[1] - p[1]) / la) * d], p1 = [p[0] + ((b[0] - p[0]) / lb) * d, p[1] + ((b[1] - p[1]) / lb) * d];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p1[1]]);
    }
  }
  return out;
}

/**
 * Extrude a 2D outline [[x, y], ...] into a plate of total thickness `depth` (centred on Z) with a bevelled
 * rim. The outer silhouette stays on the outline. holes: optional array of outlines.
 */
export function plate(pts, depth, { bevel = 0.004, bevelSeg = 1, holes = null } = {}) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  if (holes) for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const b = Math.min(bevel, depth * 0.45);
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: bevelSeg, steps: 1, curveSegments: 6 });
  g.translate(0, 0, -depth / 2 + b);
  g.deleteAttribute('uv');
  return strip(g);
}

/** Cable or hose through points [[x, y, z], ...] (Catmull-Rom). */
export function tube(points, radius = 0.008, { seg = 6, steps = 0, tension = 0.5 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', tension);
  const g = new THREE.TubeGeometry(curve, steps || Math.max(6, points.length * 5), radius, seg, false);
  g.deleteAttribute('uv');
  return strip(g);
}

/** Regular polygon outline (for hex bolts, octagonal flanges). */
export function ngon(n, r, rot = 0) { const o = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; }

/** Rounded rectangle outline centred on the origin. */
export function rrect(w, h, r = 0.01, seg = 3) { return fillet([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, seg); }

/**
 * Flat quad in the XY plane facing +Z with atlas UVs: the overlay layer (decals, panel lines, FX cards).
 * @param {number[]} uv atlas rectangle [u0, v0, u1, v1]
 */
export function quad(uv, w, h, { flipU = false, repeat = 1 } = {}) {
  const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv;
  const u0 = flipU ? uv[2] : uv[0], u1 = flipU ? uv[0] : uv[2], span = (u1 - u0) * Math.min(repeat, 1);
  for (let i = 0; i < 4; i++) a.setXY(i, u0 + a.getX(i) * span, uv[1] + a.getY(i) * (uv[3] - uv[1]));
  return strip(g);
}

/** Decal wrapped on a cylinder of radius R around Y, centred on angle `mid` (0 = +Z), `arc` radians wide. */
export function arcQuad(uv, R, mid, arc, h, seg = 6) {
  const P = [], U = [], I = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = mid - arc / 2 + arc * t, x = Math.sin(a) * R, z = Math.cos(a) * R, u = uv[0] + (uv[2] - uv[0]) * t;
    P.push(x, -h / 2, z, x, h / 2, z); U.push(u, uv[1], u, uv[3]);
    if (i < seg) { const o = i * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const g = raw(P, I); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

/** Disc in the XZ plane facing +Y with atlas UVs (rotor blur, glow pools). */
export function disc(uv, r) { const g = quad(uv, r * 2, r * 2); g.rotateX(-Math.PI / 2); return g; }

/** Box-projected UVs in metres / tile, per triangle (expects non-indexed geometry with normals). */
export function boxUV(g, tile = 0.5) {
  const p = g.attributes.position.array, n = p.length / 3, uv = new Float32Array(n * 2), k = 1 / tile;
  for (let t = 0; t < n; t += 3) {
    const o = t * 3;
    _a.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]); _b.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]);
    _n.crossVectors(_a, _b);
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    for (let q = 0; q < 3; q++) {
      const i = o + q * 3, j = (t + q) * 2;
      if (ax >= ay && ax >= az) { uv[j] = p[i + 2] * k; uv[j + 1] = p[i + 1] * k; }
      else if (ay >= az) { uv[j] = p[i] * k; uv[j + 1] = p[i + 2] * k; }
      else { uv[j] = p[i] * k; uv[j + 1] = p[i + 1] * k; }
    }
  }
  return uv;
}
