// Hard-surface modelling kit for the first-person models. Everything is built in "design space": +X along the
// barrel, +Y up, +Z to the shooter's right, metres. Shapes are extruded side profiles with bevels, turned
// (lathe) parts and rounded boxes; normals are area-weighted so every bevel shades like a machined edge.
// A Kit collects geometry per material and merges it, so a whole weapon is a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Area-weighted normals with a crease angle: big flat faces keep their own normal and the bevels between them
 * blend smoothly from one to the other. Returns a non-indexed geometry.
 * @param {THREE.BufferGeometry} geo @param {number} [creaseDeg]
 */
export function weightedNormals(geo, creaseDeg = 50) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position.array, nv = p.length / 3, nf = nv / 3;
  const fn = new Float32Array(nf * 3), fa = new Float32Array(nf), keys = new Array(nv), map = new Map();
  for (let f = 0; f < nf; f++) {
    const i = f * 9;
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, l = Math.hypot(cx, cy, cz);
    fa[f] = l * 0.5;
    if (l > 1e-12) { fn[f * 3] = cx / l; fn[f * 3 + 1] = cy / l; fn[f * 3 + 2] = cz / l; }
  }
  for (let v = 0; v < nv; v++) {
    const k = Math.round(p[v * 3] * 25000) + ',' + Math.round(p[v * 3 + 1] * 25000) + ',' + Math.round(p[v * 3 + 2] * 25000);
    keys[v] = k; let a = map.get(k); if (!a) map.set(k, a = []); a.push((v / 3) | 0);
  }
  const out = new Float32Array(nv * 3), cosC = Math.cos(creaseDeg * Math.PI / 180);
  for (let v = 0; v < nv; v++) {
    const f = (v / 3) | 0, list = map.get(keys[v]), nx = fn[f * 3], ny = fn[f * 3 + 1], nz = fn[f * 3 + 2];
    let sx = 0, sy = 0, sz = 0;
    for (let j = 0; j < list.length; j++) {
      const q = list[j], qx = fn[q * 3], qy = fn[q * 3 + 1], qz = fn[q * 3 + 2];
      if (q === f || nx * qx + ny * qy + nz * qz >= cosC) { sx += qx * fa[q]; sy += qy * fa[q]; sz += qz * fa[q]; }
    }
    const l = Math.hypot(sx, sy, sz);
    if (l > 1e-12) { out[v * 3] = sx / l; out[v * 3 + 1] = sy / l; out[v * 3 + 2] = sz / l; } else { out[v * 3] = nx; out[v * 3 + 1] = ny; out[v * 3 + 2] = nz; }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

/** Closed 2D outline from corner points [x, y, radius?]; a radius rounds that corner. */
export function outline(pts, Cls = THREE.Shape) {
  const s = new Cls(), n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    if (r > 0) {
      const la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y), ra = Math.min(r, la * 0.5), rb = Math.min(r, lb * 0.5);
      const ax = x + ((a[0] - x) / la) * ra, ay = y + ((a[1] - y) / la) * ra, bx = x + ((b[0] - x) / lb) * rb, by = y + ((b[1] - y) / lb) * rb;
      if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay);
      s.quadraticCurveTo(x, y, bx, by);
    } else if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
/** Slot outline (a rounded bar) centred at x, y: length, height, lean in radians. */
export function pill(x, y, len, h, lean = 0) {
  const c = Math.cos(lean), s = Math.sin(lean), hx = len / 2, hy = h / 2, r = hy * 0.98;
  return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c, r]);
}
/** n copies of an outline, stepped along x (and y). */
export const row = (n, dx, dy, make) => Array.from({ length: n }, (_, i) => make(i * dx, i * dy, i));

/**
 * A plate: side profile in XY, extruded from z0 to z1 with bevelled edges.
 * @param {number[][]} pts corners [x, y, r?] @param {number} z0 @param {number} z1
 * @param {{ bevel?:number, holes?:number[][][], curve?:number }} [o]
 */
export function plate(pts, z0, z1, o = {}) {
  const bevel = Math.min(o.bevel ?? 0.0012, (z1 - z0) * 0.45), shape = outline(pts);
  if (o.holes) for (const h of o.holes) shape.holes.push(outline(h, THREE.Path));
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: o.curve ?? 5 });
  g.translate(0, 0, z0 + bevel);
  return g;
}
/** The same plate on both sides of the centre line: z from a to b and from -b to -a. */
export const plates = (pts, a, b, o) => [plate(pts, a, b, o), plate(pts, -b, -a, o)];
/** A plate whose profile lies in ZY and runs along X (x0..x1), or in XZ and runs along Y (axis 'y'). */
export function prism(pts, a0, a1, axis = 'x', o) {
  const g = plate(pts, a0, a1, o);
  if (axis === 'x') g.rotateY(Math.PI / 2); else g.rotateX(-Math.PI / 2);
  return g;
}
/** Rounded box centred at (x, y, z). */
export function box(x, y, z, sx, sy, sz, r = 0.0015) {
  const g = new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(r, sx * 0.49, sy * 0.49, sz * 0.49));
  g.translate(x, y, z);
  return g;
}
/**
 * A turned part: profile [[x, radius], ...] revolved around the X axis through (y, z). `axis` 'y' or 'z' stands
 * it along that axis instead (profile x then runs along it).
 */
export function turn(profile, y = 0, z = 0, seg = 20, axis = 'x', x = 0) {
  const g = new THREE.LatheGeometry(profile.map(([h, r]) => new THREE.Vector2(Math.max(r, 0), h)), seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
/** Plain cylinder between x0 and x1 with chamfered ends. */
export const rod = (x0, x1, r, y = 0, z = 0, seg = 16, ch = 0.0008) => turn([[x0, 0], [x0, r - ch], [x0 + ch, r], [x1 - ch, r], [x1, r - ch], [x1, 0]], y, z, seg);
/** A tube along a list of points (cables, conduits). */
export function cable(points, r = 0.003, seg = 24) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
  return new THREE.TubeGeometry(curve, seg, r, 8, false);
}
/** A ring around the X axis. */
export function ring(x, r, tube, y = 0, z = 0, seg = 28) {
  const g = new THREE.TorusGeometry(r, tube, 8, seg); g.rotateY(Math.PI / 2); g.translate(x, y, z);
  return g;
}
/** Mirror a geometry across the XY plane (left-hand copies); fixes the winding. */
export function mirrorZ(geo) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone());
  const p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) {
    p[i + 2] = -p[i + 2]; p[i + 5] = -p[i + 5]; p[i + 8] = -p[i + 8];
    for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  }
  if (g.attributes.uv) { const u = g.attributes.uv.array; for (let i = 0; i < u.length; i += 6) for (let k = 0; k < 2; k++) { const t = u[i + 2 + k]; u[i + 2 + k] = u[i + 4 + k]; u[i + 4 + k] = t; } }
  g.attributes.position.needsUpdate = true;
  return g;
}

/** Collects geometry per material name and merges each bin into one mesh. */
export class Kit {
  constructor() { this.bins = {}; this.tris = 0; this.m = null; }
  /** Everything added from now on is moved by this matrix first (null clears it). Sub-assemblies at an angle. */
  at(matrix) { this.m = matrix; return this; }
  /** Turn the whole kit into its mirror image across XY (a left hand from a right hand). */
  mirror() {
    for (const key of Object.keys(this.bins)) this.bins[key] = this.bins[key].map((g) => { const col = g.attributes.color, f = weightedNormals(mirrorZ(g)); f.setAttribute('color', col); return f; });
    return this;
  }
  /**
   * @param {string} key material name @param {THREE.BufferGeometry|THREE.BufferGeometry[]} geo
   * @param {number} [shade] vertex colour multiplier: under 1 darkens recessed parts (cheap occlusion)
   * @param {number} [crease] normal crease angle in degrees
   */
  add(key, geo, shade = 1, crease = 50) {
    if (Array.isArray(geo)) { for (const g of geo) this.add(key, g, shade, crease); return this; }
    if (this.m) geo.applyMatrix4(this.m);
    const g = weightedNormals(geo, crease), n = g.attributes.position.count;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
    (this.bins[key] ||= []).push(g); this.tris += n / 3;
    return this;
  }
  /** A fastener head on a side face (axis 'z', dir +1 right / -1 left) or on top (axis 'y'). */
  screw(x, y, z, r = 0.0022, dir = 1, axis = 'z', key = 'steel') {
    const h = 0.0009, head = turn([[0, 0], [0, r], [h * 0.6, r], [h, r * 0.8], [h, 0]], 0, 0, 10, 'y'), hex = turn([[h - 0.0002, 0], [h - 0.0002, r * 0.5], [h + 0.00015, r * 0.5], [h + 0.00015, 0]], 0, 0, 6, 'y');
    for (const [g, k] of [[head, key], [hex, 'dark']]) {
      if (axis === 'z') g.rotateX(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      g.translate(x, y, z); this.add(k, g);
    }
    return this;
  }
  /** Accessory rail along X: a base strip and a row of chamfered teeth. */
  rail(x0, x1, y, w = 0.02, key = 'metal') {
    const hw = w / 2, base = 0.003, th = 0.0042, pitch = 0.0105, tooth = 0.0055;
    this.add(key, prism([[-hw * 0.8, y], [hw * 0.8, y], [hw * 0.8, y + base], [-hw * 0.8, y + base]], x0, x1, 'x', { bevel: 0.0005 }), 0.8);
    const prof = [[-hw, y + base], [hw, y + base], [hw, y + base + th * 0.45], [hw - th * 0.55, y + base + th], [-hw + th * 0.55, y + base + th], [-hw, y + base + th * 0.45]];
    const n = Math.floor((x1 - x0 - tooth) / pitch) + 1, start = x0 + ((x1 - x0) - ((n - 1) * pitch + tooth)) / 2;
    for (let i = 0; i < n; i++) this.add(key, prism(prof, start + i * pitch, start + i * pitch + tooth, 'x', { bevel: 0.0004 }));
    return this;
  }
  /**
   * A printed label from the label atlas, on a side face (side +1 right, -1 left: centre x, y on the face at z)
   * or on a top face (side 0: centre x, with `y` the position across and `z` the height of the face).
   * @param {string} name atlas cell @param {number} h height of the print in metres @param {number} [rot] turn in the plane
   */
  label(name, x, y, z, h, side = -1, rot = 0) {
    const c = LABELS[name]; if (!c) return this;
    const w = h * (c[2] / c[3]), g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv.array;
    for (let i = 0; i < 4; i++) { uv[i * 2] = (c[0] + uv[i * 2] * c[2]) / ATLAS_W; uv[i * 2 + 1] = 1 - (c[1] + (1 - uv[i * 2 + 1]) * c[3]) / ATLAS_H; }
    if (rot) g.rotateZ(rot);
    if (side === 0) g.rotateX(-Math.PI / 2); else if (side < 0) g.rotateY(Math.PI);
    if (side === 0) g.translate(x, z + 0.00025, y); else g.translate(x, y, z + side * 0.00025);
    if (this.m) g.applyMatrix4(this.m);
    const flat = g.toNonIndexed(); flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(18).fill(1), 3));
    (this.bins.label ||= []).push(flat);
    return this;
  }
  /** @param {Record<string, THREE.Material>} mats @returns {THREE.Group} one mesh per material used */
  build(mats, name = 'part') {
    const group = new THREE.Group(); group.name = name;
    for (const key of Object.keys(this.bins)) {
      const geo = mergeGeometries(this.bins[key], false), mat = mats[key];
      if (!geo || !mat) { console.warn('[viewmodel] missing', geo ? 'material' : 'geometry', key); continue; }
      for (const g of this.bins[key]) g.dispose();
      const m = new THREE.Mesh(geo, mat); m.name = name + '.' + key; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
      if (key === 'label') m.renderOrder = 2; else if (key === 'glass') m.renderOrder = 3;
      group.add(m);
    }
    this.bins = {};
    return group;
  }
}

// ---- label atlas ------------------------------------------------------------------------------------------
const ATLAS_W = 1024, ATLAS_H = 512;
/** name: [x, y, w, h] in atlas pixels. */
export const LABELS = {
  volt: [8, 8, 300, 84], pulse: [316, 8, 300, 84], arc: [624, 8, 200, 84], rail: [832, 8, 184, 84],
  cgr: [8, 100, 330, 64], cgrDark: [346, 100, 330, 64], hazard: [684, 100, 332, 40], warn: [8, 172, 250, 110], warnDark: [266, 172, 250, 110],
  serialA: [524, 150, 240, 34], serialB: [524, 190, 240, 34], serialC: [524, 230, 240, 34], serialD: [772, 150, 240, 34],
  arrowCell: [772, 190, 240, 44], emitter: [772, 240, 240, 44], link: [8, 290, 260, 70], bars: [276, 290, 240, 70], chevrons: [524, 290, 240, 60],
  safe: [772, 290, 120, 60], stripe: [8, 368, 500, 26], dots: [8, 402, 250, 40], cgrMark: [900, 290, 116, 116], class3: [524, 358, 360, 60],
};
function drawLabels() {
  const cv = document.createElement('canvas'); cv.width = ATLAS_W; cv.height = ATLAS_H;
  const c = cv.getContext('2d'), INK = '#15171a', PAPER = '#eceae2', ORANGE = '#f26a1b';
  const font = (px, w = 800) => { c.font = `${w} ${px}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; };
  const text = (s, x, y, px, col, w, sp = 0) => { font(px, w); c.fillStyle = col; c.textBaseline = 'middle'; try { c.letterSpacing = sp + 'px'; } catch { /* older canvas */ } c.fillText(s, x, y); };
  const cell = (n) => LABELS[n];
  const name = (n, s, col) => { const [x, y, w, h] = cell(n); text(s, x + 4, y + h * 0.54, h * 0.92, col, 900, 2); c.fillStyle = ORANGE; c.fillRect(x + 4, y + h - 7, w - 12, 5); };
  name('volt', 'VOLT-9', INK); name('pulse', 'PULSE', INK); name('arc', 'ARC', INK); name('rail', 'RAIL', INK);
  for (const [n, col] of [['cgr', INK], ['cgrDark', PAPER]]) {
    const [x, y, , h] = cell(n);
    c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(x + 5, y + 5, h - 10, h - 10); c.beginPath(); c.moveTo(x + 14, y + h - 16); c.lineTo(x + h * 0.5, y + 14); c.lineTo(x + h - 14, y + h - 16); c.stroke();
    text('CALDER GRID', x + h + 8, y + h * 0.32, h * 0.38, col, 800, 1); text('RESPONSE  ·  FIELD UNIT', x + h + 8, y + h * 0.74, h * 0.26, col, 600, 1);
  }
  { const [x, y, w, h] = cell('hazard'); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#f4b41a'; c.fillRect(x, y, w, h); c.fillStyle = INK; for (let i = -2; i < 16; i++) { c.beginPath(); c.moveTo(x + i * 28, y + h); c.lineTo(x + i * 28 + 14, y + h); c.lineTo(x + i * 28 + 14 + h, y); c.lineTo(x + i * 28 + h, y); c.fill(); } c.restore(); }
  for (const [n, col] of [['warn', INK], ['warnDark', PAPER]]) {
    const [x, y, w, h] = cell(n);
    c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(x + 3, y + 3, w - 6, h - 6);
    c.fillStyle = ORANGE; c.beginPath(); c.moveTo(x + 14, y + 44); c.lineTo(x + 34, y + 10); c.lineTo(x + 54, y + 44); c.fill(); text('!', x + 30, y + 31, 26, INK, 900);
    text('ENERGY CELL', x + 64, y + 20, 22, col, 800, 1); text('DISCHARGE BEFORE SERVICE', x + 64, y + 42, 13, col, 600);
    for (let i = 0; i < 4; i++) { c.fillStyle = col; c.globalAlpha = 0.75; c.fillRect(x + 14, y + 60 + i * 11, [220, 190, 206, 120][i], 4); c.globalAlpha = 1; }
  }
  [['serialA', 'CGR-V9 · 04417-A'], ['serialB', 'CGR-PC · 11902-C'], ['serialC', 'CGR-AS · 00731-F'], ['serialD', 'CGR-RL · 00058-B']].forEach(([n, s]) => { const [x, y, , h] = cell(n); text(s, x + 2, y + h * 0.55, h * 0.7, INK, 700, 1); });
  { const [x, y, , h] = cell('arrowCell'); text('CELL', x + 4, y + h * 0.55, h * 0.8, ORANGE, 900, 2); c.fillStyle = ORANGE; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + 110 + i * 34, y + 6); c.lineTo(x + 134 + i * 34, y + h / 2); c.lineTo(x + 110 + i * 34, y + h - 6); c.lineTo(x + 122 + i * 34, y + h / 2); c.fill(); } }
  { const [x, y, , h] = cell('emitter'); text('EMITTER', x + 4, y + h * 0.55, h * 0.72, PAPER, 800, 3); }
  { const [x, y, , h] = cell('link'); text('LINK', x + 4, y + h * 0.54, h * 0.95, PAPER, 900, 6); c.fillStyle = ORANGE; c.fillRect(x + 190, y + 14, 12, h - 28); c.fillRect(x + 210, y + 14, 12, h - 28); c.fillRect(x + 230, y + 14, 12, h - 28); }
  { const [x, y, w, h] = cell('bars'); c.fillStyle = PAPER; for (let i = 0; i < 12; i++) c.fillRect(x + 4 + i * 19, y + h - 8 - (i % 4 + 1) * 13, 12, (i % 4 + 1) * 13); c.fillRect(x + 4, y + h - 5, w - 14, 3); }
  { const [x, y, , h] = cell('chevrons'); c.fillStyle = ORANGE; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(x + 6 + i * 38, y + 6); c.lineTo(x + 22 + i * 38, y + 6); c.lineTo(x + 40 + i * 38, y + h / 2); c.lineTo(x + 22 + i * 38, y + h - 6); c.lineTo(x + 6 + i * 38, y + h - 6); c.lineTo(x + 24 + i * 38, y + h / 2); c.fill(); } }
  { const [x, y, w, h] = cell('safe'); c.fillStyle = ORANGE; c.beginPath(); c.arc(x + 22, y + h / 2, 14, 0, 7); c.fill(); text('ARM', x + 44, y + h * 0.55, 30, PAPER, 900, 1); c.strokeStyle = PAPER; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2); }
  { const [x, y, w, h] = cell('stripe'); c.fillStyle = ORANGE; c.fillRect(x, y, w, h); c.fillStyle = INK; c.fillRect(x + w * 0.62, y, 10, h); c.fillRect(x + w * 0.66, y, 4, h); }
  { const [x, y, , h] = cell('dots'); for (let i = 0; i < 6; i++) { c.fillStyle = i < 4 ? PAPER : ORANGE; c.beginPath(); c.arc(x + 20 + i * 40, y + h / 2, 11, 0, 7); c.fill(); } }
  { const [x, y, w] = cell('cgrMark'); c.strokeStyle = ORANGE; c.lineWidth = 10; c.beginPath(); c.arc(x + w / 2, y + w / 2, w / 2 - 10, 0.5, 5.8); c.stroke(); c.beginPath(); c.moveTo(x + 30, y + w - 34); c.lineTo(x + w / 2, y + 30); c.lineTo(x + w - 30, y + w - 34); c.stroke(); }
  { const [x, y, , h] = cell('class3'); text('CLASS 3 DIRECTED ENERGY TOOL', x + 2, y + h * 0.3, 21, INK, 800, 1); text('AUTHORISED GRID OPERATIVES ONLY', x + 2, y + h * 0.74, 17, INK, 600, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---- materials --------------------------------------------------------------------------------------------
function noiseTexture(n = 128) {
  const d = new Uint8Array(n * n * 4);
  let s = 1234567; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < d.length; i++) d[i] = (rnd() * 255) | 0;
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** Add object-space grain to a standard material: roughness breakup, faint colour variation, vertex-colour occlusion. */
function detail(mat, noise, rough, albedo, fine = 14, coarse = 1.7) {
  const u = { uZhNoise: { value: noise }, uZh: { value: new THREE.Vector4(rough, albedo, fine, coarse) } };
  mat.vertexColors = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZhP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZhP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZhP; uniform sampler2D uZhNoise; uniform vec4 uZh;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float zhFine = texture2D( uZhNoise, vZhP.xy * uZh.z ).r + texture2D( uZhNoise, vZhP.zx * uZh.z + 0.37 ).g - 1.0;
        float zhBlot = texture2D( uZhNoise, ( vZhP.xy + vZhP.z * 0.71 ) * uZh.w ).b * 2.0 - 1.0;
        diffuseColor.rgb *= 1.0 + uZh.y * ( zhBlot * 0.65 + zhFine * 0.35 );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + uZh.x * ( zhBlot * 0.55 + zhFine * 0.45 ), 0.045, 1.0 );');
  };
  mat.customProgramCacheKey = () => 'zh-detail';
  return mat;
}

let shared = null;
/** Shared materials of the first-person kit (created once). */
export function materials() {
  if (shared) return shared;
  const noise = noiseTexture(), std = (o) => new THREE.MeshStandardMaterial(o);
  shared = {
    noise,
    shell: detail(std({ color: 0xd4d1c6, roughness: 0.4, metalness: 0.05 }), noise, 0.1, 0.05),              // ceramic-coated housings
    frame: detail(std({ color: 0x24272c, roughness: 0.62, metalness: 0.05 }), noise, 0.14, 0.1, 30),          // graphite polymer
    rubber: detail(std({ color: 0x111214, roughness: 0.88, metalness: 0 }), noise, 0.1, 0.25, 60, 9),          // grips, pads
    metal: detail(std({ color: 0x565b62, roughness: 0.34, metalness: 1 }), noise, 0.16, 0.08, 22),             // gunmetal
    steel: detail(std({ color: 0xc3c8ce, roughness: 0.2, metalness: 1 }), noise, 0.12, 0.05, 26),              // machined, bright
    accent: detail(std({ color: 0xe2590f, roughness: 0.46, metalness: 0.05 }), noise, 0.1, 0.06),             // safety orange
    dark: std({ color: 0x050608, roughness: 0.9, metalness: 0 }),
    lens: std({ color: 0x0a1118, roughness: 0.04, metalness: 0.9 }),
    glass: std({ color: 0xbfe6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }),
    fabric: detail(std({ color: 0x23282f, roughness: 0.95, metalness: 0 }), noise, 0.05, 0.3, 90, 14),         // jacket sleeve
    glove: detail(std({ color: 0x3b4048, roughness: 0.78, metalness: 0 }), noise, 0.1, 0.22, 70, 11),
    plate: detail(std({ color: 0x6b727c, roughness: 0.5, metalness: 0.35 }), noise, 0.12, 0.1, 30),            // glove armour
    label: std({ map: drawLabels(), transparent: true, depthWrite: false, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexColors: true }),
  };
  for (const m of Object.values(shared)) if (m.isMaterial) m.name = 'vm';
  return shared;
}
/** An emissive material that feeds bloom. `strength` multiplies the colour (HDR). */
export function glow(hex, strength = 2.2) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, vertexColors: true });
  m.userData.base = new THREE.Color(hex); m.userData.strength = strength;
  m.color.copy(m.userData.base).multiplyScalar(strength);
  return m;
}
/** Set a glow material's level (1 = its normal strength) and optionally its colour. */
export function setGlow(m, level, hex) {
  if (hex !== undefined && m.userData.hex !== hex) { m.userData.hex = hex; m.userData.base.set(hex); }
  m.color.copy(m.userData.base).multiplyScalar(m.userData.strength * level);
}
