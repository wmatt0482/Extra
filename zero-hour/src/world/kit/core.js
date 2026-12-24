// Kit core: the geometry batcher every builder writes into, the transform stack, the collision
// accumulator and the build registries. Nothing here knows about doors, buildings or streets.
//
// Static geometry is written straight into per-material, per-chunk vertex streams (no intermediate
// BufferGeometry per box) and merged at finalize into as few meshes as culling allows.
import * as THREE from 'three';
import { mulberry32, hashStr } from '../../core/util.js';

export const CHUNK = 32;
const SMALL_GROUP = 5000;   // triangles: below this a material group is merged into a single mesh
/** Box face bits. */
export const F = { PX: 1, NX: 2, PY: 4, NY: 8, PZ: 16, NZ: 32, ALL: 63, SIDES: 51, NOBOTTOM: 55, NOTOP: 59, TOP: 4 };
const DEG = Math.PI / 180;
const MERGE_LIMIT = 26000;      // triangles: chunks below this merge upward into bigger cells

/** Yaw in degrees from a number or a compass letter ('n' 0, 'w' 90, 's' 180, 'e' -90). */
export function yawOf(v) {
  if (typeof v === 'number') return v;
  switch (v) { case 'n': return 0; case 'w': return 90; case 's': return 180; case 'e': return -90; default: return 0; }
}
/** Unit forward vector [x, z] for a yaw in degrees (0 faces north, -Z). */
export const fwd = (yawDeg) => [-Math.sin(yawDeg * DEG), -Math.cos(yawDeg * DEG)];

export function createCore(G) {
  const core = { G, CHUNK, F };
  core.root = new THREE.Group(); core.root.name = 'district';
  core.dynamic = new THREE.Group(); core.dynamic.name = 'district-dynamic';
  core.root.add(core.dynamic);

  // ---- transform stack ------------------------------------------------------------------------
  const stack = [];
  let M = null;                 // current local-to-world matrix (null = identity)
  let yawAcc = 0;               // accumulated yaw, degrees
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  /** Enter a local frame: everything built until pop() is placed relative to it. */
  core.push = ({ pos = [0, 0, 0], rotY = 0, rot = null, scale = 1 } = {}) => {
    stack.push({ M: M ? M.clone() : null, yawAcc });
    const y = yawOf(rotY);
    if (rot) _e.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'YXZ'); else _e.set(0, y * DEG, 0, 'YXZ');
    _m.compose(_v.set(pos[0], pos[1], pos[2]), _q.setFromEuler(_e), _s.setScalar(scale));
    M = M ? M.clone().multiply(_m) : _m.clone();
    yawAcc += rot ? rot[1] : y;
  };
  core.pop = () => { const s = stack.pop(); M = s.M; yawAcc = s.yawAcc; };
  /** Run fn inside a local frame. */
  core.at = (xf, fn) => { core.push(xf); try { return fn(); } finally { core.pop(); } };
  /** Local point -> world [x, y, z]. */
  core.P = (p) => { if (!M) return [p[0], p[1], p[2]]; _v.set(p[0], p[1], p[2]).applyMatrix4(M); return [_v.x, _v.y, _v.z]; };
  core.V3 = (p) => { const v = new THREE.Vector3(p[0], p[1], p[2]); return M ? v.applyMatrix4(M) : v; };
  /** Local yaw (degrees) -> world yaw (degrees). */
  core.yaw = (deg) => yawOf(deg) + yawAcc;
  core.matrix = () => (M ? M.clone() : new THREE.Matrix4());
  core.scale = () => (M ? Math.cbrt(Math.abs(M.determinant())) : 1);

  // ---- buckets --------------------------------------------------------------------------------
  const buckets = new Map();
  let cap = null;               // capture target: while set, geometry goes to a private bucket map (dynamic objects)
  let state = { shadow: true, detail: false, order: 0 };
  /** Temporarily change bucket flags: { shadow, detail, order }. */
  core.flags = (f, fn) => { const prev = state; state = { ...state, ...f }; try { return fn(); } finally { state = prev; } };
  function bucket(mr, x, z) {
    let wx = x, wz = z;
    if (M) { const e = M.elements; wx = e[0] * x + e[8] * z + e[12]; wz = e[2] * x + e[10] * z + e[14]; }
    const cx = Math.floor(wx / CHUNK), cz = Math.floor(wz / CHUNK);
    const fl = (state.shadow && !mr.noShadow ? 1 : 0) | (state.detail || mr.detail ? 2 : 0);
    const map = cap || buckets, key = cap ? mr.id + '|' + fl : mr.id + '|' + cx + '|' + cz + '|' + fl + '|' + state.order + '|' + core.sector;
    _tint = mr.tint || null; _rough = mr.rough ?? 1;
    let b = map.get(key);
    if (!b) { b = { mr, cx, cz, fl, order: state.order, sector: core.sector, pos: [], nor: [], uv: [], col: mr.vertexColors ? [] : null, idx: [], n: 0 }; map.set(key, b); }
    return b;
  }
  let _col = null;              // current vertex colour for vertex-coloured materials
  let _tint = null;             // tint of the material record being emitted (colour variants share one material)
  let _rough = 1;               // its roughness factor (the fourth colour component; see kit/materials.js)
  const WHITE = [1, 1, 1];
  function vtx(b, x, y, z, nx, ny, nz, u, v) {
    if (M) {
      const e = M.elements;
      const px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
      let qx = e[0] * nx + e[4] * ny + e[8] * nz, qy = e[1] * nx + e[5] * ny + e[9] * nz, qz = e[2] * nx + e[6] * ny + e[10] * nz;
      const l = Math.hypot(qx, qy, qz) || 1; qx /= l; qy /= l; qz /= l;
      b.pos.push(px, py, pz); b.nor.push(qx, qy, qz);
    } else { b.pos.push(x, y, z); b.nor.push(nx, ny, nz); }
    b.uv.push(u, v);
    if (b.col) { const c = _tint || _col || WHITE; b.col.push(c[0], c[1], c[2], _rough); }
    return b.n++;
  }
  /** Set the vertex colour used by vertex-coloured materials (paint, emissive) for the next primitives. */
  core.color = (hex) => { if (hex == null) { _col = null; return; } const c = new THREE.Color(hex); _col = [c.r, c.g, c.b]; };
  core.colorRGB = (r, g, b) => { _col = [r, g, b]; };

  /**
   * Quad a, b, c, d (counter-clockwise seen from the front). UVs: opts.uv = [u0, v0, u1, v1] explicit,
   * otherwise world-scale from the edge lengths and the material's tile (offsets opts.uo, opts.vo in metres).
   */
  core.quad = (mr, a, b, c, d, opts) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let u0, v0, u1, v1;
    if (opts && opts.uv) { [u0, v0, u1, v1] = opts.uv; } else {
      const t = (opts && opts.tile) || mr.tile; const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
      u0 = ((opts && opts.uo) || 0) / t; v0 = ((opts && opts.vo) || 0) / t; u1 = u0 + lu / t; v1 = v0 + lv / t;
    }
    const k = bucket(mr, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    const i = vtx(k, a[0], a[1], a[2], nx, ny, nz, u0, v0);
    vtx(k, b[0], b[1], b[2], nx, ny, nz, u1, v0); vtx(k, c[0], c[1], c[2], nx, ny, nz, u1, v1); vtx(k, d[0], d[1], d[2], nx, ny, nz, u0, v1);
    k.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (opts && opts.double) k.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  };
  /** Triangle with planar world-scale UVs. */
  core.tri = (mr, a, b, c, opts) => core.poly(mr, [a, b, c], opts);
  /** Convex planar polygon (counter-clockwise from the front), fan-triangulated, world-scale planar UVs. */
  core.poly = (mr, pts, opts) => {
    const a = pts[0], b = pts[1], c = pts[pts.length - 1];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // planar axes: horizontal polygons map (x, -z); others map (horizontal tangent, y)
    let tx, ty, tz, bx, by, bz;
    if (Math.abs(ny) > 0.9) { tx = 1; ty = 0; tz = 0; bx = 0; by = 0; bz = -1; }
    else { const l = Math.hypot(nz, nx) || 1; tx = nz / l; ty = 0; tz = -nx / l; bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx; }
    const t = (opts && opts.tile) || mr.tile;
    let sx = 0, sz = 0; for (const p of pts) { sx += p[0]; sz += p[2]; }
    const k = bucket(mr, sx / pts.length, sz / pts.length);
    const i0 = k.n;
    for (const p of pts) vtx(k, p[0], p[1], p[2], nx, ny, nz, (p[0] * tx + p[1] * ty + p[2] * tz) / t, (p[0] * bx + p[1] * by + p[2] * bz) / t);
    for (let i = 1; i < pts.length - 1; i++) k.idx.push(i0, i0 + i, i0 + i + 1);
  };
  /**
   * Oriented box, centre (cx, cy, cz), size (sx, sy, sz), yaw `rot` radians. World-scale UVs that continue
   * across neighbouring boxes. `faces` is a mask of F bits.
   */
  core.box = (mr, cx, cy, cz, sx, sy, sz, rot = 0, faces = 63, tile = 0) => {
    const t = tile || mr.tile, c = Math.cos(rot), s = Math.sin(rot);
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const ox = cx * c - cz * s, oz = cx * s + cz * c;
    const k = bucket(mr, cx, cz);
    const W = (lx, ly, lz, nx, ny, nz, u, v) => vtx(k, cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c, nx * c + nz * s, ny, -nx * s + nz * c, u, v);
    const quad = (i) => k.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    const y0 = (cy - hy) / t, y1 = (cy + hy) / t;
    if (faces & 16) { const u0 = (ox - hx) / t, u1 = (ox + hx) / t; quad(W(-hx, -hy, hz, 0, 0, 1, u0, y0)); W(hx, -hy, hz, 0, 0, 1, u1, y0); W(hx, hy, hz, 0, 0, 1, u1, y1); W(-hx, hy, hz, 0, 0, 1, u0, y1); }
    if (faces & 32) { const u0 = -(ox + hx) / t, u1 = -(ox - hx) / t; quad(W(hx, -hy, -hz, 0, 0, -1, u0, y0)); W(-hx, -hy, -hz, 0, 0, -1, u1, y0); W(-hx, hy, -hz, 0, 0, -1, u1, y1); W(hx, hy, -hz, 0, 0, -1, u0, y1); }
    if (faces & 1) { const u0 = -(oz + hz) / t, u1 = -(oz - hz) / t; quad(W(hx, -hy, hz, 1, 0, 0, u0, y0)); W(hx, -hy, -hz, 1, 0, 0, u1, y0); W(hx, hy, -hz, 1, 0, 0, u1, y1); W(hx, hy, hz, 1, 0, 0, u0, y1); }
    if (faces & 2) { const u0 = (oz - hz) / t, u1 = (oz + hz) / t; quad(W(-hx, -hy, -hz, -1, 0, 0, u0, y0)); W(-hx, -hy, hz, -1, 0, 0, u1, y0); W(-hx, hy, hz, -1, 0, 0, u1, y1); W(-hx, hy, -hz, -1, 0, 0, u0, y1); }
    if (faces & 4) { const u0 = (ox - hx) / t, u1 = (ox + hx) / t, v0 = -(oz + hz) / t, v1 = -(oz - hz) / t; quad(W(-hx, hy, hz, 0, 1, 0, u0, v0)); W(hx, hy, hz, 0, 1, 0, u1, v0); W(hx, hy, -hz, 0, 1, 0, u1, v1); W(-hx, hy, -hz, 0, 1, 0, u0, v1); }
    if (faces & 8) { const u0 = (ox - hx) / t, u1 = (ox + hx) / t, v0 = (oz - hz) / t, v1 = (oz + hz) / t; quad(W(-hx, -hy, -hz, 0, -1, 0, u0, v0)); W(hx, -hy, -hz, 0, -1, 0, u1, v0); W(hx, -hy, hz, 0, -1, 0, u1, v1); W(-hx, -hy, hz, 0, -1, 0, u0, v1); }
  };
  /**
   * Cylinder or cone frustum between two points. opts: { segs = 10, caps = 3 (bit 1 start, bit 2 end), arc = 1 }.
   * UVs wrap the circumference at world scale.
   */
  core.cyl = (mr, p0, p1, r0, r1 = r0, opts = {}) => {
    const segs = opts.segs || 10, caps = opts.caps ?? 3, t = opts.tile || mr.tile;
    let ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const len = Math.hypot(ax, ay, az) || 1e-6; ax /= len; ay /= len; az /= len;
    // perpendicular frame
    let bx, by, bz; if (Math.abs(ay) > 0.99) { bx = 1; by = 0; bz = 0; } else { const l = Math.hypot(az, ax); bx = az / l; by = 0; bz = -ax / l; }
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const k = bucket(mr, (p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2);
    const circ = Math.PI * (r0 + r1), slope = (r0 - r1) / len;
    const i0 = k.n;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const dx = bx * ca + cx * sa, dy = by * ca + cy * sa, dz = bz * ca + cz * sa;
      let nx = dx + ax * slope, ny = dy + ay * slope, nz = dz + az * slope; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const u = (i / segs) * Math.max(1, Math.round(circ / t));
      vtx(k, p0[0] + dx * r0, p0[1] + dy * r0, p0[2] + dz * r0, nx, ny, nz, u, 0);
      vtx(k, p1[0] + dx * r1, p1[1] + dy * r1, p1[2] + dz * r1, nx, ny, nz, u, len / t);
    }
    for (let i = 0; i < segs; i++) { const a = i0 + i * 2; k.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const cap = (p, r, sgn) => {
      if (r < 1e-4) return;
      const c0 = vtx(k, p[0], p[1], p[2], ax * sgn, ay * sgn, az * sgn, 0.5, 0.5);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        vtx(k, p[0] + (bx * ca + cx * sa) * r, p[1] + (by * ca + cy * sa) * r, p[2] + (bz * ca + cz * sa) * r, ax * sgn, ay * sgn, az * sgn, 0.5 + ca * r / t, 0.5 + sa * r / t);
      }
      for (let i = 0; i < segs; i++) { if (sgn > 0) k.idx.push(c0, c0 + 1 + i, c0 + 2 + i); else k.idx.push(c0, c0 + 2 + i, c0 + 1 + i); }
    };
    if (caps & 1) cap(p0, r0, -1);
    if (caps & 2) cap(p1, r1, 1);
  };
  /** Append any three.js BufferGeometry, transformed by `matrix` (then the current frame). uvScale = [su, sv]. */
  core.geometry = (mr, geom, matrix, uvScale) => {
    const g = geom, pa = g.getAttribute('position'), na = g.getAttribute('normal'), ua = g.getAttribute('uv');
    const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); if (matrix) c.applyMatrix4(matrix);
    const k = bucket(mr, c.x, c.z), i0 = k.n, su = uvScale ? uvScale[0] : 1, sv = uvScale ? uvScale[1] : 1;
    for (let i = 0; i < pa.count; i++) {
      p.fromBufferAttribute(pa, i); if (matrix) p.applyMatrix4(matrix);
      if (na) { n.fromBufferAttribute(na, i); if (nm) n.applyMatrix3(nm).normalize(); } else n.set(0, 1, 0);
      vtx(k, p.x, p.y, p.z, n.x, n.y, n.z, ua ? ua.getX(i) * su : 0, ua ? ua.getY(i) * sv : 0);
    }
    if (g.index) { const ia = g.index; for (let i = 0; i < ia.count; i++) k.idx.push(i0 + ia.getX(i)); }
    else for (let i = 0; i < pa.count; i++) k.idx.push(i0 + i);
  };

  // ---- collision ------------------------------------------------------------------------------
  const col = new Map();        // surface -> number[] triangle soup (world space)
  let colTris = 0;
  const cp = (arr, x, y, z) => { if (M) { const e = M.elements; arr.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); } else arr.push(x, y, z); };
  const carr = (surface) => { let a = col.get(surface); if (!a) col.set(surface, (a = [])); return a; };
  /** Collision triangle (local frame). */
  core.colTri = (a, b, c, surface = 'concrete') => { if (cap) return; const k = carr(surface); cp(k, a[0], a[1], a[2]); cp(k, b[0], b[1], b[2]); cp(k, c[0], c[1], c[2]); colTris++; };
  /** Collision quad. */
  core.colQuad = (a, b, c, d, surface = 'concrete') => { core.colTri(a, b, c, surface); core.colTri(a, c, d, surface); };
  /** Collision box: centre, size, yaw in radians. */
  core.colBox = (cx, cy, cz, sx, sy, sz, rot = 0, surface = 'concrete') => {
    if (cap) return;
    const c = Math.cos(rot), s = Math.sin(rot), hx = sx / 2, hy = sy / 2, hz = sz / 2, k = carr(surface);
    const P = []; for (const ly of [-hy, hy]) for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) P.push([cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c]);
    const q = (a, b, cc, d) => { for (const i of [a, b, cc, a, cc, d]) cp(k, P[i][0], P[i][1], P[i][2]); colTris += 2; };
    q(0, 1, 2, 3); q(4, 7, 6, 5); q(0, 4, 5, 1); q(1, 5, 6, 2); q(2, 6, 7, 3); q(3, 7, 4, 0);
  };
  /** Register all accumulated collision with G.physics (one geometry per surface). */
  core.flushCollision = () => {
    let n = 0;
    for (const [surface, arr] of col) {
      if (!arr.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
      G.physics?.addStaticGeometry(g, null, surface); n += arr.length / 9; arr.length = 0; g.dispose();
    }
    return n;
  };
  core.collisionTriangles = () => colTris;

  // ---- finalize: merge buckets into meshes ----------------------------------------------------
  function toMesh(list) {
    let nv = 0, ni = 0; for (const b of list) { nv += b.n; ni += b.idx.length; }
    if (!ni) return null;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const b0 = list[0], colr = b0.col ? new Float32Array(nv * 4) : null, idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const b of list) {
      pos.set(b.pos, vo * 3); nor.set(b.nor, vo * 3); uv.set(b.uv, vo * 2); if (colr) colr.set(b.col, vo * 4);
      const src = b.idx; for (let i = 0; i < src.length; i++) idx[io + i] = src[i] + vo;
      vo += b.n; io += src.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (colr) g.setAttribute('color', new THREE.BufferAttribute(colr, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, b0.mr.mat);
    mesh.castShadow = !!(b0.fl & 1); mesh.receiveShadow = !b0.mr.noReceive; mesh.renderOrder = b0.order || b0.mr.order || 0;
    mesh.matrixAutoUpdate = false; mesh.name = 'kit:' + b0.mr.name;
    if (b0.fl & 2) mesh.userData.detail = true;
    mesh.userData.tris = ni / 3; mesh.userData.edge = longestEdge(g); if (b0.inside) mesh.userData.inside = true;
    return mesh;
  }
  /** A mesh that exists for the shadow map only: many materials' positions in one draw, nothing in the picture itself. */
  function casterMesh({ side, list }) {
    let nv = 0, ni = 0, vo = 0, io = 0; for (const b of list) { nv += b.n; ni += b.idx.length; }
    const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    for (const b of list) { pos.set(b.pos, vo * 3); const s = b.idx; for (let i = 0; i < s.length; i++) idx[io + i] = s[i] + vo; vo += b.n; io += s.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    const mat = (casterMats[side] ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: side, name: 'kit:caster' }));
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'kit:caster'; mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.caster = true;
    // three.js skips a draw whose range is negative; the shadow pass opens the range, the picture closes it again
    mesh.onBeforeShadow = () => g.setDrawRange(0, Infinity); mesh.onBeforeRender = () => g.setDrawRange(1, -1);
    return mesh;
  }
  const casterMats = {};
  /** Indices of a bucket's triangles with an edge over 1.6 m. */
  function largeTriangles(b) {
    const p = b.pos, out = [], e = (i, j) => (p[i * 3] - p[j * 3]) ** 2 + (p[i * 3 + 1] - p[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[j * 3 + 2]) ** 2;
    for (let i = 0; i < b.idx.length; i += 3) { const a = b.idx[i], c = b.idx[i + 1], d = b.idx[i + 2]; if (Math.max(e(a, c), e(c, d), e(d, a)) > 2.56) out.push(a, c, d); }
    return out;
  }
  /** Longest triangle edge in a geometry, metres: how far away its largest piece can still be seen. */
  function longestEdge(g) {
    const p = g.attributes.position.array, ix = g.index.array; let m = 0;
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 2; k++) { const a = ix[i + k] * 3, b = ix[i + k + 1] * 3, d = (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2 + (p[a + 2] - p[b + 2]) ** 2; if (d > m) m = d; }
    return Math.sqrt(m);
  }
  /**
   * Split a bucket into what lies inside a building (a zone with interior > 0) and the rest, so that rooms can be
   * dropped at a distance while their shell stays. Whole primitives move: a triangle never splits.
   */
  function splitInside(b, rooms) {
    const x0 = b.cx * CHUNK - 40, x1 = x0 + CHUNK + 80, z0 = b.cz * CHUNK - 40, z1 = z0 + CHUNK + 80, near = rooms.filter((r) => r.x0 < x1 && r.x1 > x0 && r.z0 < z1 && r.z1 > z0);
    if (!near.length) return [b];
    const inside = (i) => { const x = (b.pos[b.idx[i] * 3] + b.pos[b.idx[i + 1] * 3] + b.pos[b.idx[i + 2] * 3]) / 3, y = (b.pos[b.idx[i] * 3 + 1] + b.pos[b.idx[i + 1] * 3 + 1] + b.pos[b.idx[i + 2] * 3 + 1]) / 3, z = (b.pos[b.idx[i] * 3 + 2] + b.pos[b.idx[i + 1] * 3 + 2] + b.pos[b.idx[i + 2] * 3 + 2]) / 3;
      for (const r of near) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y > r.y0 && y < r.y1) return true; return false; };
    const out = [null, null], map = [new Int32Array(b.n).fill(-1), new Int32Array(b.n).fill(-1)];
    for (let i = 0; i < b.idx.length; i += 3) {
      const k = inside(i) ? 1 : 0, o = (out[k] ||= { ...b, inside: !!k, pos: [], nor: [], uv: [], col: b.col ? [] : null, idx: [], n: 0 });
      for (let q = 0; q < 3; q++) {
        const s = b.idx[i + q]; let t = map[k][s];
        if (t < 0) { t = map[k][s] = o.n++; for (let c = 0; c < 3; c++) { o.pos.push(b.pos[s * 3 + c]); o.nor.push(b.nor[s * 3 + c]); } if (b.col) for (let c = 0; c < 4; c++) o.col.push(b.col[s * 4 + c]); o.uv.push(b.uv[s * 2], b.uv[s * 2 + 1]); }
        o.idx.push(t);
      }
    }
    return out.filter(Boolean);
  }
  /** Merge every bucket into meshes under core.root. Returns { meshes, triangles }. */
  core.finalizeMeshes = () => {
    const groups = new Map();   // material + flags (and, inside buildings, the sector) -> buckets
    const casters = new Map();  // shadow side + 64 m cell -> buckets: the sun's shadow map needs positions only, so one mesh does for every material
    const castInto = (b) => {
      const m = b.mr.mat; if (m.transparent || m.alphaTest > 0 || m.alphaMap || m.displacementMap) return;
      const side = m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide), k = side + '|' + (b.cx >> 1) + '|' + (b.cz >> 1);
      let c = casters.get(k); if (!c) casters.set(k, (c = { side, list: [] }));
      if (!b.inside) { c.list.push(b); b.cast = true; return; }
      const idx = largeTriangles(b); if (idx.length) c.list.push({ pos: b.pos, n: b.n, idx });      // indoors: walls, floors and ramps always; the culler lets furniture cast while the camera is in a room
    };
    const used = new Set(); for (const b of buckets.values()) used.add(b.mr.mat);
    const twin = (mr) => (mr.twin && used.has(mr.twin.mat) ? mr.twin : null);
    const rooms = core.reg.zones.filter((z) => z.interior > 0).map(({ box: r }) => ({ x0: r.min.x + 0.2, x1: r.max.x - 0.2, y0: r.min.y - 0.3, y1: r.max.y, z0: r.min.z + 0.2, z1: r.max.z - 0.2 }));
    for (const whole of buckets.values()) {
      if (!whole.idx.length) continue;
      for (const b of whole.mr.global || !rooms.length ? [whole] : splitInside(whole, rooms)) {
        const tw = !b.col && twin(b.mr); if (tw) { b.mr = tw; b.col = new Array(b.n * 4).fill(1); }      // a tinted version of this material exists: join it, in white
        if (b.fl & 1) castInto(b); const fl = b.cast ? b.fl & ~1 : b.fl;      // its shadow is drawn by a caster mesh: the picture need not keep it apart
        const k = b.mr.mat.uuid + '|' + (b.mr.noReceive ? 1 : 0) + '|' + fl + '|' + (b.order || b.mr.order || 0) + (!b.mr.global && b.inside ? '|' + b.sector : ''); let g = groups.get(k); if (!g) groups.set(k, (g = [])); g.push(b);
      }
    }
    let meshes = 0, tris = 0;
    for (const list of groups.values()) {
      // bottom-up quadtree merge: sibling cells whose total stays small become one mesh
      let nodes = list.map((b) => ({ cx: b.cx, cz: b.cz, list: [b], tris: b.idx.length / 3, done: false }));
      const detail = !!(list[0].fl & 2), cast = list.every((b) => b.cast || !(b.fl & 1));
      const limit = detail ? 5000 : MERGE_LIMIT;
      if (list[0].mr.global) nodes = [{ cx: 0, cz: 0, list, tris: 0, done: true }];
      for (let level = 1; level <= (detail ? 2 : 5); level++) {
        const parents = new Map();
        for (const n of nodes) { if (n.done) continue; const k = (n.cx >> 1) + '|' + (n.cz >> 1); let p = parents.get(k); if (!p) parents.set(k, (p = [])); p.push(n); }
        const next = nodes.filter((n) => n.done);
        for (const sibs of parents.values()) {
          const total = sibs.reduce((a, n) => a + n.tris, 0);
          if (total <= limit) next.push({ cx: sibs[0].cx >> 1, cz: sibs[0].cz >> 1, list: sibs.flatMap((n) => n.list), tris: total, done: false });
          else for (const n of sibs) { n.done = true; next.push(n); }
        }
        nodes = next;
      }
      // a material with very little geometry in its sector is one mesh (cheaper than four culled quadrants)
      const total = nodes.reduce((a, n) => a + (n.tris || n.list.reduce((t, b) => t + b.idx.length / 3, 0)), 0);
      if (total <= SMALL_GROUP && nodes.length > 1) nodes = [{ list: nodes.flatMap((n) => n.list), whole: true }];
      for (const n of nodes) { const m = toMesh(n.list); if (m) { if (n.whole) m.userData.detail = false; if (cast) m.castShadow = false; core.root.add(m); meshes++; tris += m.userData.tris; } }
    }
    for (const c of casters.values()) if (c.list.length) core.root.add(casterMesh(c));
    buckets.clear();
    return { meshes, triangles: tris, casters: casters.size };
  };

  /**
   * Build geometry for a moving object: everything emitted inside fn (in its own local space, no collision) is
   * returned as a Group of meshes, one per material, instead of going into the static batches.
   */
  core.capture = (fn) => {
    const pM = M, pYaw = yawAcc, pCap = cap, pStack = stack.splice(0); M = null; yawAcc = 0; cap = new Map();
    let mine; try { fn(); } finally { mine = cap; cap = pCap; M = pM; yawAcc = pYaw; stack.push(...pStack); }
    const group = new THREE.Group();
    for (const b of mine.values()) { const m = toMesh([b]); if (m) { m.userData.tris = undefined; group.add(m); } }
    return group;
  };

  // ---- registries -----------------------------------------------------------------------------
  core.reg = {
    anchors: {}, zones: [], triggers: [], spawns: [], covers: [], lights: [], emitters: [], doors: new Map(),
    terminals: new Map(), caches: new Map(), logs: new Map(), pickups: [], civilians: [], shops: [], breakables: [],
    ladders: [], signals: [], interact: [], instances: new Map(), models: new Set(), late: [], updaters: [], indicators: [],
    map: { polys: [], lines: [], labels: [] },
  };
  core.sector = 'streets';      // id of the sector being built (default power zone for lights and windows)
  /** Default power zone for the sector being built. */
  core.zoneDefault = () => (['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'].includes(core.sector) ? core.sector : 'streets');
  /** Seeded RNG: rnd() -> [0, 1). Same seed, same district. */
  core.rng = (seed) => mulberry32(typeof seed === 'number' ? seed : hashStr(String(seed)));
  /** Record a top-down map shape (world space after the current frame). kind picks the minimap colour. */
  core.mapRect = (kind, x0, z0, x1, z1) => { core.reg.map.polys.push({ kind, pts: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => { const p = core.P([x, 0, z]); return [p[0], p[2]]; }) }); };
  core.mapLine = (kind, a, b) => { const p = core.P([a[0], 0, a[1]]), q = core.P([b[0], 0, b[1]]); core.reg.map.lines.push({ kind, a: [p[0], p[2]], b: [q[0], q[2]] }); };
  return core;
}
