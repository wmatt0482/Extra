// Pier 9 building blocks shared by the warehouse sector files: pallet racking and its loads, parts shelving,
// a forklift, a semi trailer, shipping containers, the warehouse shell (walls, flat roof with skylights, roof
// trusses, hanging lamps). Everything here is plain kit geometry.
import * as THREE from 'three';

/** One shared painted-metal material: the colour is a vertex tint, so every paint below is a single draw call. */
export const PAINT = (color) => ({ name: 'metal_painted', color, roughness: 0.6 });
export const C = {
  steel: PAINT('#3d4a52'), dark: PAINT('#22272c'), blue: PAINT('#2c4c78'), orange: PAINT('#c8571b'), yellow: PAINT('#d6a312'),
  white: PAINT('#cfd2cf'), red: PAINT('#8f2f24'), green: PAINT('#3f5d46'), galv: PAINT('#8d949a'), cream: PAINT('#b9b29c'),
};
const WOOD = { name: 'wood_planks', color: '#9a7b52' };
const RUBBER = { name: 'rubber', color: '#141416' };
export const SODIUM = 0xff9a3c;
export const MOON = 0x8fb4ff;

let shaftMat = null;
/** Additive moonlight with soft sides that fades towards the floor (one material for every shaft). */
function shaftMaterial() {
  if (shaftMat) return shaftMat;
  const W = 64, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), im = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = Math.abs((i + 0.5) / W * 2 - 1), v = (j + 0.5) / H;                          // v 0 = top
    const side = Math.max(0, 1 - u * u) ** 2.2, fall = Math.min(1, v * 14) * (1 - v) ** 1.35, k = Math.round(255 * side * fall), o = (j * W + i) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = k; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  shaftMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0x7f97c8, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  shaftMat.name = 'warehouse:moonshaft';
  return shaftMat;
}
/** Light shafts as one mesh: crossed cards per skylight, wider and shifted at the floor the way slanting moonlight falls. */
function shafts(kit, list) {
  if (!list.length) return;
  const pos = [], uv = [], idx = [], N = 5;
  for (const s of list) for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI + 0.3, cx = Math.cos(a), cz = Math.sin(a), rt = s.r, rb = s.r * 1.35, b = pos.length / 3;
    pos.push(s.x - cx * rt, s.y1, s.z - cz * rt, s.x + cx * rt, s.y1, s.z + cz * rt, s.x + 0.7 + cx * rb, s.y0, s.z + 0.45 + cz * rb, s.x + 0.7 - cx * rb, s.y0, s.z + 0.45 - cz * rb);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0); idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, shaftMaterial()); m.name = 'warehouse:shafts'; m.renderOrder = 5; kit.core.dynamic.add(m);
  // the high-bay lamps drown them out
  let k = 1; kit.onUpdate((dt, G) => { const to = G.flags.get('power.warehouse') ? 0.3 : 1; if (k !== to) { k += Math.sign(to - k) * Math.min(Math.abs(to - k), dt); shaftMat.opacity = 0.075 * k; } });
}

// ---- goods ---------------------------------------------------------------------------------------------
const WRAP = ['#7c8a96', '#8a7a5c', '#5f6f62', '#6a6f78'], DRUM = ['#2f5d8a', '#8a2f25', '#4d5a3a', '#b08a1a'];
/**
 * A pallet with goods on it. pos = centre of the pallet's underside. Returns the height of the whole load.
 * opts { maxH, collide, kind: 0..1 (picked at random when omitted) }
 */
export function load(kit, pos, rnd, o = {}) {
  const [x, y, z] = pos, F = kit.F, maxH = o.maxH ?? 1.3, k = o.kind ?? rnd(), y1 = y + 0.13;
  kit.box({ size: [1.2, 0.13, 1.0], pos: [x, y, z], mat: WOOD, collide: false });
  let h = Math.min(maxH, 0.6 + rnd() * 0.75);
  if (k < 0.34) {                                   // strapped cartons
    kit.box({ size: [1.1, h, 0.92], pos: [x, y1, z], mat: 'cardboard', collide: false, faces: F.NOBOTTOM });
    kit.box({ size: [1.115, 0.04, 0.935], pos: [x, y1 + h * 0.5, z], mat: C.dark, collide: false, faces: F.SIDES });
  } else if (k < 0.56) {                            // crate
    h = Math.min(h, 1.0);
    kit.box({ size: [1.0, h, 0.88], pos: [x, y1, z], mat: 'wood_crate', collide: false, faces: F.NOBOTTOM, tile: 1 });
  } else if (k < 0.76) {                            // shrink-wrapped block
    kit.box({ size: [1.12, h, 0.94], pos: [x, y1, z], mat: { name: 'tarp', color: WRAP[Math.floor(rnd() * WRAP.length)] }, collide: false, faces: F.NOBOTTOM });
  } else if (k < 0.9) {                             // two tiers of cartons, the top one short of the edge
    const h1 = h * 0.55, h2 = h - h1;
    kit.box({ size: [1.1, h1, 0.92], pos: [x, y1, z], mat: 'cardboard', collide: false, faces: F.NOBOTTOM });
    kit.box({ size: [0.7, h2, 0.6], pos: [x - 0.18 + rnd() * 0.3, y1 + h1, z + (rnd() - 0.5) * 0.2], mat: 'cardboard', collide: false, faces: F.NOBOTTOM });
  } else {                                          // four drums
    h = 0.88; const col = PAINT(DRUM[Math.floor(rnd() * DRUM.length)]);
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.24, 0.24]) kit.cylinder({ pos: [x + dx, y1, z + dz], radius: 0.27, height: h, mat: col, collide: false, segs: 8 });
  }
  if (o.collide) kit.collider({ pos: [x, y, z], size: [1.2, h + 0.13, 1.0], surface: 'wood' });
  return h + 0.13;
}

/** Small goods for parts shelving: bins and cartons along one shelf. */
function bins(kit, x0, x1, y, depth, rnd) {
  const F = kit.F;
  for (let x = x0 + 0.08; x < x1 - 0.3;) {
    const w = 0.28 + rnd() * 0.34, h = 0.16 + rnd() * 0.3, k = rnd();
    if (k > 0.2 && x + w < x1 - 0.05) kit.box({ size: [w, h, depth * (0.55 + rnd() * 0.3)], pos: [x + w / 2, y, (rnd() - 0.5) * 0.08], mat: k < 0.55 ? 'cardboard' : k < 0.8 ? PAINT(DRUM[Math.floor(rnd() * 4)]) : C.galv, collide: false, faces: F.NOBOTTOM });
    x += w + 0.05 + rnd() * 0.2;
  }
}

/** Loose cartons on a floor: cheap stand-ins, no collision. area = [x0, z0, x1, z1]. */
export function cartons(kit, area, n, seed, y) {
  const r = kit.rng(seed);
  for (let i = 0; i < n; i++) kit.prop('cardboard_box', { standIn: true, pos: [area[0] + r() * (area[2] - area[0]), y, area[1] + r() * (area[3] - area[1])], rotY: r() * 360 });
}

// ---- racking -------------------------------------------------------------------------------------------
/**
 * Pallet racking (kind 'pallet', the default) or parts shelving (kind 'parts'). pos = one end on the floor,
 * axis 'x' runs east, 'z' runs south. opts { bays, bayLen, depth, beams:[y...], height, fill, seed, skip(bay, tier) }.
 * Collides as one block.
 */
export function rack(kit, o) {
  const parts = o.kind === 'parts', F = kit.F;
  const bays = o.bays ?? 4, bayLen = o.bayLen ?? (parts ? 2.0 : 2.8), d = o.depth ?? (parts ? 0.8 : 1.1), beams = o.beams ?? (parts ? [0.5, 1.05, 1.6, 2.15] : [1.75, 3.4, 5.05]), H = o.height ?? (parts ? 2.5 : 6.3);
  const len = bays * bayLen, rnd = kit.rng(o.seed ?? `rack${o.pos[0]},${o.pos[2]}`), fill = o.fill ?? 0.8, blue = kit.mat(parts ? C.galv : C.blue), post = parts ? C.galv : C.blue;
  kit.at({ pos: o.pos, rotY: o.axis === 'z' ? -90 : 0 }, () => {
    for (let i = 0; i <= bays; i++) {
      const x = i * bayLen;
      for (const s of [-1, 1]) kit.box({ size: [parts ? 0.05 : 0.09, H, parts ? 0.05 : 0.07], pos: [x, 0, s * (d / 2 - 0.035)], mat: post, collide: false, faces: F.NOBOTTOM });
      const step = parts ? 0.8 : 1.1;
      for (let y = 0.2, k = 0; y < H - step * 0.8; y += step, k++) kit._strut(blue, [x, y, (k % 2 ? 1 : -1) * (d / 2 - 0.07)], [x, y + step, (k % 2 ? -1 : 1) * (d / 2 - 0.07)], 0.03, 0.03, false);
    }
    for (let b = 0; b < bays; b++) for (const y of beams) {
      if (parts) kit.box({ size: [bayLen - 0.05, 0.035, d - 0.04], pos: [b * bayLen + bayLen / 2, y - 0.035, 0], mat: C.galv, collide: false });
      else for (const s of [-1, 1]) kit.box({ size: [bayLen - 0.09, 0.11, 0.05], pos: [b * bayLen + bayLen / 2, y - 0.11, s * (d / 2 - 0.03)], mat: C.orange, collide: false });
    }
    const tiers = parts ? beams : [0, ...beams];
    for (let b = 0; b < bays; b++) for (let t = 0; t < tiers.length; t++) {
      if (o.skip && o.skip(b, t)) continue;
      if (parts) { if (rnd() < fill) bins(kit, b * bayLen, (b + 1) * bayLen, tiers[t], d, rnd); continue; }
      const room = (t < tiers.length - 1 ? tiers[t + 1] - 0.11 : tiers[t] + 1.45) - tiers[t];
      for (const fx of [0.27, 0.73]) if (rnd() < fill) load(kit, [b * bayLen + bayLen * fx, tiers[t], 0], rnd, { maxH: Math.min(room - 0.24, 1.3) });
    }
    if (!parts) for (const x of [-0.12, len + 0.12]) kit.box({ size: [0.14, 0.42, d + 0.1], pos: [x, 0, 0], mat: C.yellow, collide: false, faces: F.NOBOTTOM });   // end guards
    if (o.collide !== false) kit.collider({ pos: [len / 2, 0, 0], size: [len + 0.1, H, d], surface: 'metal' });
  });
}

// ---- machines and vehicles -----------------------------------------------------------------------------
/** Counterbalance forklift. pos = floor point under its middle, rotY = the way the forks point. opts { pallet:true } */
export function forklift(kit, o) {
  const F = kit.F, dark = kit.mat(C.dark), rnd = kit.rng('fork' + o.pos[0] + o.pos[2]);
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    kit.box({ size: [1.1, 0.5, 1.9], pos: [0, 0.22, 0.1], mat: C.yellow, collide: false });
    kit.box({ size: [1.12, 0.78, 0.5], pos: [0, 0.22, 1.05], mat: C.dark, collide: false });                       // counterweight
    kit.box({ size: [0.92, 0.36, 0.85], pos: [0, 0.72, 0.5], mat: C.yellow, collide: false, faces: F.NOBOTTOM });  // engine cover
    kit.box({ size: [0.5, 0.1, 0.48], pos: [0, 1.08, 0.5], mat: RUBBER, collide: false }); kit.box({ size: [0.5, 0.5, 0.1], pos: [0, 1.16, 0.78], mat: RUBBER, collide: false });
    kit._strut(dark, [0, 0.72, -0.3], [0, 1.3, -0.12], 0.05, 0.05); kit.cylinder({ pos: [0, 1.14, -0.1], radius: 0.17, height: 0.03, axis: 'z', mat: C.dark, collide: false, segs: 10 });
    for (const sx of [-0.5, 0.5]) { kit._strut(dark, [sx, 0.72, -0.62], [sx, 2.12, -0.5], 0.05, 0.05); kit._strut(dark, [sx, 0.9, 0.98], [sx, 2.12, 0.86], 0.05, 0.05); kit._strut(dark, [sx, 2.12, -0.5], [sx, 2.12, 0.86], 0.05, 0.05); }
    for (let i = 0; i < 5; i++) kit._strut(dark, [-0.5, 2.13, -0.45 + i * 0.32], [0.5, 2.13, -0.45 + i * 0.32], 0.04, 0.03, false);
    for (const sx of [-0.36, 0.36]) kit.box({ size: [0.09, 2.5, 0.13], pos: [sx, 0.08, -0.97], mat: C.dark, collide: false });                // mast
    for (const y of [0.5, 1.5, 2.5]) kit.box({ size: [0.8, 0.07, 0.06], pos: [0, y, -0.97], mat: C.dark, collide: false });
    kit.box({ size: [0.98, 0.5, 0.05], pos: [0, 0.2, -1.07], mat: C.dark, collide: false });                                                  // carriage
    for (const sx of [-0.26, 0.26]) kit.box({ size: [0.1, 0.045, 1.15], pos: [sx, 0.15, -1.66], mat: C.galv, collide: false });               // forks
    for (const [x, z, r] of [[-0.5, -0.5, 0.3], [0.5, -0.5, 0.3], [-0.46, 0.85, 0.24], [0.46, 0.85, 0.24]]) kit.cylinder({ pos: [x, 0, z], radius: r, height: 0.24, axis: 'x', mat: RUBBER, collide: false, segs: 12 });
    kit.light({ kind: 'beacon', pos: [0.3, 2.22, 0.7], color: 0xff8a1a, intensity: 0 });
    if (o.pallet) load(kit, [0, 0.19, -1.7], rnd, { maxH: 0.9 });
    kit.collider({ pos: [0, 0, 0], size: [1.2, 2.15, 2.5], surface: 'metal' });
    kit.collider({ pos: [0, 0, -1.6], size: [1.2, o.pallet ? 1.2 : 0.3, 1.2], surface: 'metal' });
  });
}

/**
 * Semi trailer on its landing legs. pos = ground under the middle of the rear sill, rotY = the way the rear doors
 * face. opts { length, color, open:true (doors swung back, hollow, with a loading ramp) }.
 */
export function trailer(kit, o) {
  const F = kit.F, L = o.length ?? 9, body = PAINT(o.color || '#c5c8c6'), dark = kit.mat(C.dark), bed = 1.2, top = 3.85;
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    kit.box({ size: [2.5, 0.14, L], pos: [0, bed - 0.14, L / 2], mat: 'plywood', collide: true, surface: 'wood' });
    for (const sx of [-1, 1]) kit.box({ size: [0.06, top - bed, L], pos: [sx * 1.22, bed, L / 2], mat: body, collide: true });
    kit.box({ size: [2.5, 0.06, L], pos: [0, top, L / 2], mat: body, collide: true });
    kit.box({ size: [2.5, top - bed, 0.06], pos: [0, bed, L - 0.03], mat: body, collide: true });
    for (let z = 1.2; z < L - 0.3; z += 1.2) for (const sx of [-1, 1]) kit.box({ size: [0.03, top - bed - 0.1, 0.06], pos: [sx * 1.262, bed + 0.05, z], mat: C.galv, collide: false, faces: F.SIDES });   // side posts
    kit.box({ size: [2.54, 0.12, L], pos: [0, bed - 0.26, L / 2], mat: C.dark, collide: false, faces: F.SIDES });                       // side rail
    kit.box({ size: [2.5, 0.1, 0.02], pos: [0, bed - 0.38, 0.0], mat: 'hazard_stripes', collide: false, faces: F.NZ | F.PZ });           // rear marker board
    for (const sx of [-0.5, 0.5]) kit.box({ size: [0.14, 0.28, L - 0.4], pos: [sx, bed - 0.42, L / 2], mat: C.dark, collide: false });   // chassis rails
    for (const z of [1.5, 2.8]) { kit.cylinder({ pos: [0, 0.4, z], radius: 0.09, height: 2.2, axis: 'x', mat: C.dark, collide: false, segs: 6 }); for (const sx of [-0.98, 0.98]) kit.cylinder({ pos: [sx, 0, z], radius: 0.5, height: 0.56, axis: 'x', mat: RUBBER, collide: false, segs: 14 }); }
    kit.collider({ pos: [0, 0, 2.15], size: [2.5, 1.02, 2.4], surface: 'metal' });
    for (const sx of [-0.75, 0.75]) { kit.box({ size: [0.12, bed - 0.4, 0.12], pos: [sx, 0.0, L - 2.3], mat: C.dark, collide: true }); kit.box({ size: [0.34, 0.04, 0.34], pos: [sx, 0, L - 2.3], mat: C.dark, collide: false }); }
    kit._strut(dark, [-0.75, 0.45, L - 2.3], [0.75, 0.45, L - 2.3], 0.06, 0.06, false);
    kit.box({ size: [2.3, 0.1, 0.1], pos: [0, 0.5, 0.06], mat: C.dark, collide: false }); for (const sx of [-0.9, 0.9]) kit.box({ size: [0.08, 0.5, 0.08], pos: [sx, 0.5, 0.06], mat: C.dark, collide: false });   // underride bar
    if (o.open) {
      for (const sx of [-1, 1]) kit.box({ size: [0.05, top - bed - 0.05, 1.2], pos: [sx * 1.3, bed, 0.62], mat: body, collide: false });
      kit.ramp({ from: [0, 0, -2.9], to: [0, bed, 0], width: 1.7, thick: 0.06, mat: 'diamond_plate' });
      for (const sx of [-0.8, 0.8]) kit._strut(dark, [sx, 0.0, -2.9], [sx, bed - 0.03, 0], 0.05, 0.1, false);
      kit.light({ kind: 'emergency', pos: [0, top - 0.2, L - 0.4], color: 0xffb060, intensity: 7, range: 7, flicker: 'buzz' });
    } else {
      kit.box({ size: [2.5, top - bed, 0.05], pos: [0, bed, 0.03], mat: body, collide: true });
      for (const sx of [-0.62, 0.62]) for (const dx of [-0.3, 0.3]) kit.cylinder({ pos: [sx + dx, bed + 0.1, -0.03], radius: 0.018, height: top - bed - 0.2, mat: C.galv, collide: false, segs: 5 });
      kit.box({ size: [0.03, top - bed - 0.1, 0.02], pos: [0, bed + 0.05, -0.012], mat: C.dark, collide: false, faces: F.NZ | F.PX | F.NX });
    }
    if (o.label) kit.sign({ text: o.label, pos: [-1.262, bed + 1.55, L * 0.45], facing: 90, style: 'stencil', height: 0.5, color: '#3b4046' });
  });
}

const CONT = ['#c2543f', '#4a86ad', '#6f9a68', '#d3a43a', '#a3a9ae', '#b5794a'];
/** Shipping container at grid level `tier` (0 = on the ground). axis 'x' or 'z' is its long side. */
export function container(kit, x, z, tier = 0, axis = 'z', color = 0, length = 6.06) {
  kit.prop('container', { standIn: true, pos: [x, kit.LOT + tier * 2.59, z], rotY: axis === 'x' ? 90 : 0, color: typeof color === 'number' ? CONT[color % CONT.length] : color, length });
}
/** A timber crate used as a step (0.9 to 1.2 m). */
export function step(kit, x, y, z, size = 1.0, rotY = 0) { kit.prop('crate', { standIn: true, pos: [x, y, z], rotY, size }); }

// ---- the warehouse shell -------------------------------------------------------------------------------
/** kit.wall with openings given by world coordinate (`x` or `z`) instead of a distance along the wall. */
export function wallAt(kit, from, to, o, ops = []) {
  const alongX = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
  return kit.wall({ from, to, ...o, openings: ops.map((p) => ({ ...p, at: Math.abs(alongX ? p.x - from[0] : p.z - from[1]) })) });
}

/** Parallel-chord roof truss along z at `x`, top chord at yTop. */
function truss(kit, x, z0, z1, yTop, depth, steel) {
  const yb = yTop - depth, n = Math.max(4, Math.round((z1 - z0) / 2.8)), dz = (z1 - z0) / n;
  kit._strut(steel, [x, yTop, z0], [x, yTop, z1], 0.16, 0.14); kit._strut(steel, [x, yb, z0], [x, yb, z1], 0.16, 0.14);
  for (let i = 0; i <= n; i++) kit._strut(steel, [x, yb, z0 + i * dz], [x, yTop, z0 + i * dz], 0.08, 0.08, false);
  for (let i = 0; i < n; i++) { const up = i < n / 2; kit._strut(steel, [x, up ? yTop : yb, z0 + i * dz], [x, up ? yb : yTop, z0 + (i + 1) * dz], 0.07, 0.07, false); }
}

/**
 * Warehouse shell: clad walls on a block dado that run up into a parapet, a flat roof with skylights, steel
 * trusses on wall columns, purlins and hanging high-bay lamps.
 * o { rect, top (roof surface), wall, wallIn, dado, trussX:[x...], lampZ:[z...], skylights:[{ rect, open, shaft, floor, light }],
 *     openings:{ n:[], e:[], s:[], w:[] } (world x or z, see wallAt), clerestory:{ n:[x...], e:[z...], s:[], w:[] }, zone }
 */
export function shell(kit, o) {
  const [x0, z0, x1, z1] = o.rect, L = kit.LOT, F = kit.F, top = o.top ?? 8.4, t = 0.24, h = t / 2, par = o.parapet ?? 0.5, steel = kit.mat(C.steel);
  const wall = o.wall || 'corrugated_steel', wo = { y0: L, height: top + par - L, thick: t, mat: wall, matBack: o.wallIn || wall, ends: false, top: false, base: { height: o.dado ?? 1.2, mat: 'concrete_block', out: 0.05 }, cap: { mat: C.galv, over: 0.05, height: 0.06 }, frameMat: C.dark };
  const sides = { n: [[x0, z0 + h], [x1, z0 + h]], e: [[x1 - h, z0 + t], [x1 - h, z1 - t]], s: [[x1, z1 - h], [x0, z1 - h]], w: [[x0 + h, z1 - t], [x0 + h, z0 + t]] };
  for (const k of 'nesw') {
    const ops = (o.openings?.[k] || []).map((p) => ({ type: 'open', lintel: false, sill: 0, ...p }));
    for (const c of o.clerestory?.[k] || []) ops.push({ [k === 'n' || k === 's' ? 'x' : 'z']: c, width: 3.2, height: 1.1, sill: top - 2.6 - L, type: 'window', glass: 'glass_dirty', lintel: false, sillTrim: false });
    wallAt(kit, sides[k][0], sides[k][1], wo, ops);
  }
  kit.slab({ rect: o.rect, y: L, thick: 0.3, mat: o.floor || 'concrete_floor', map: 'interior' });
  kit.slab({ rect: [x0 + t, z0 + t, x1 - t, z1 - t], y: top, thick: 0.3, mat: 'roof_tar', holes: (o.skylights || []).map((s) => s.rect), map: false, shadow: true });
  // the underside: pale galvanised decking, so the roof reads against the dark
  kit.slab({ rect: [x0 + t, z0 + t, x1 - t, z1 - t], y: top - 0.3, thick: 0.02, mat: { name: 'corrugated_steel', color: '#aab4b8' }, holes: (o.skylights || []).map((s) => s.rect), faces: F.NY, collide: false, map: false });
  const beams = [];
  // skylights: a curb, wired glass, and one propped open
  for (const s of o.skylights || []) {
    const [a, b, c, d] = s.rect, cx = (a + c) / 2, cz = (b + d) / 2, w = c - a, dp = d - b, yc = top + 0.32;
    for (const [bx, bz, bw, bd] of [[cx, b - 0.06, w + 0.24, 0.12], [cx, d + 0.06, w + 0.24, 0.12], [a - 0.06, cz, 0.12, dp], [c + 0.06, cz, 0.12, dp]]) kit.box({ size: [bw, 0.32, bd], pos: [bx, top, bz], mat: C.galv, collide: true });
    if (!s.open) {
      kit.box({ size: [w, 0.04, dp], pos: [cx, yc - 0.06, cz], mat: 'glass_dirty', collide: true, surface: 'glass', faces: F.PY | F.NY });
      for (const k of [-1, 0, 1]) kit.box({ size: [0.05, 0.06, dp], pos: [cx + k * (w / 3), yc - 0.07, cz], mat: C.dark, collide: false });
    } else {                                        // hinged on the north curb, held up by a stay
      const a65 = 1.15, yh = yc, zf = b + Math.cos(a65) * dp, yf = yh + Math.sin(a65) * dp, P = [[a, yh, b], [c, yh, b], [c, yf, zf], [a, yf, zf]];
      for (let i = 0; i < 4; i++) kit._strut(steel, P[i], P[(i + 1) % 4], 0.06, 0.06);
      kit.core.flags({ shadow: false }, () => kit.core.quad(kit.mat('glass_dirty'), P[0], P[1], P[2], P[3], { double: true }));
      kit._strut(steel, [c + 0.02, yh, b + dp * 0.8], [c + 0.02, yh + Math.sin(a65) * dp * 0.62, b + Math.cos(a65) * dp * 0.62], 0.03, 0.03, false);
    }
    if (s.shaft) {
      const fl = s.floor ?? L, hgt = top - 0.3 - fl;
      beams.push({ x: cx, z: cz, y0: fl, y1: top - 0.1, r: Math.max(w, dp) * 0.62 });
      kit.emitter({ kind: 'dust', pos: [cx, fl + hgt * 0.45, cz], volume: 2.6, rate: 7, color: [0.5, 0.56, 0.7] });
    }
    // moonlight: enough to read the room by. The ones with a shaft are the bright ones.
    if (s.light !== false) kit.light({ kind: 'interior', pos: [cx + 0.4, (s.floor ?? L) + (s.floor ? 2.4 : 3.6), cz + 0.25], always: true, fixture: false, color: MOON, intensity: s.floor ? 12 : s.shaft ? 26 : 15, range: s.floor ? 8 : 14, pool: s.shaft ? Math.max(w, dp) * 0.8 : 0, glow: false, priority: 1 });
  }
  shafts(kit, beams);
  // steel: wall columns, trusses, purlins, lamps
  const yTop = top - 0.3 - 0.08, depth = o.trussDepth ?? 1.25, zone = o.zone;
  for (const x of o.trussX || []) {
    truss(kit, x, z0 + t + 0.1, z1 - t - 0.1, yTop, depth, steel);
    for (const z of [z0 + t + 0.14, z1 - t - 0.14]) kit.beam({ from: [x, L, z], to: [x, yTop - depth, z], size: [0.2, 0.26], profile: 'I', mat: C.steel, collide: true });
    for (const z of o.lampZ || []) kit.light({ kind: 'highbay', pos: [x, yTop - depth - 0.95, z], zone });
  }
  for (let z = z0 + 2.2; z < z1 - 1; z += 3.6) kit._strut(steel, [x0 + t, yTop + 0.04, z], [x1 - t, yTop + 0.04, z], 0.07, 0.1, false);
}

/** Battery-backed emergency light on a wall: dim, cold, always on. */
export function battery(kit, pos, facing, k = 1) {
  kit.light({ kind: 'wall', pos, facing, always: true, color: 0xd2deff, intensity: 26 * k, range: 15 * Math.sqrt(k), pool: 2.6 });
}
