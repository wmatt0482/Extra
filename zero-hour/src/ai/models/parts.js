// ROBOTS shared part kit: the catalogue components every Castellan machine is assembled from
// (joint drums, ball joints, bolt circles, sensor bars, vents, cable runs, soles, FX cards).
// Each helper takes a placement { p, r, side } in the bone's space; parts are authored in their own frame.
import { cyl, ball, rbox, ring, lathe, tube, quad, plate, rrect } from './geo.js';
import { xform } from './rig.js';
import { REG } from './textures.js';

const HP = Math.PI / 2;
/** Common tints (sRGB hex, multiplied with the material colour). */
export const TINT = {
  white: 0xffffff, panel: 0xe6e4df, grey: 0xb0b2b5, slate: 0x7d8187, hazard: 0xf2b21a, red: 0xc23a2e,
  black: 0x4a4c50, rubber: 0x2c2d30, lens: 0x16171a, gun: 0x8a8d92, iron: 0x6a6d72, brass: 0xd9b36a,
};
/** Transformed copy of a geometry (part-local placement before the part itself is placed). */
export function sub(geo, o) { return geo.clone().applyMatrix4(xform(o)); }
const at = (o) => ({ p: o.p, r: o.r, side: o.side, order: o.order });

/**
 * Rotary joint drum along the part's X axis: dark barrel, a raised centre band, bright bolted end caps.
 * o: { r, w, p, r(ot), side, c (cap tint), bolts }
 */
export function drum(rig, bone, o = {}) {
  const r = o.rad ?? 0.05, w = o.w ?? 0.1, T = at(o);
  rig.add('dark', bone, sub(cyl(r, r, w, 18), { r: [0, 0, HP] }), { ...T, c: 0xc4c6ca });
  rig.add('dark', bone, sub(cyl(r * 1.07, r * 1.07, w * 0.3, 18), { r: [0, 0, HP] }), { ...T, c: 0x8d9095 });
  const cap = lathe([[0, 0.02], [r * 0.42, 0.02], [r * 0.5, 0.014], [r * 0.86, 0.014], [r * 0.96, 0.006], [r * 0.96, 0], [0, 0]], 18);
  const n = o.bolts ?? 5, bolt = cyl(r * 0.09, r * 0.09, 0.007, 6);
  for (const s of [-1, 1]) {
    rig.add('joint', bone, sub(cap, { p: [s * w / 2, 0, 0], r: [0, 0, -s * HP] }), { ...T, c: o.c ?? 0xd8dadd });
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; rig.add('joint', bone, sub(bolt, { p: [s * (w / 2 + 0.016), Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68], r: [0, 0, HP] }), { ...T, c: 0x777a80 }); }
  }
}

/** Ball joint: polished ball in a dark collar. o: { rad, p } */
export function ballJoint(rig, bone, o = {}) {
  const r = o.rad ?? 0.04, p = o.p || [0, 0, 0];
  rig.add('joint', bone, ball(r, 16, 12), { p, c: o.c ?? 0xcfd2d6 });
  rig.add('dark', bone, ring(r * 0.9, r * 0.3, 18, 8), { p: [p[0], p[1] - r * 0.42, p[2]], c: 0x9a9da2 });
}

/** Hex bolt heads at points [[x,y,z], ...]; axis: 'x' | 'y' | 'z' (the direction the head faces). */
export function bolts(rig, bone, pts, o = {}) {
  const r = o.rad ?? 0.006, g = cyl(r, r, r * 0.9, 6), rot = o.axis === 'x' ? [0, 0, HP] : o.axis === 'z' ? [HP, 0, 0] : [0, 0, 0];
  for (const p of pts) rig.add('joint', bone, g, { p, r: rot, c: o.c ?? 0x8a8d92, side: o.side });
}

/** The red sensor bar: a recessed dark visor with the emissive strip set into it. Faces -Z. o: { w, h, d, p, r } */
export function sensorBar(rig, bone, o = {}) {
  const w = o.w ?? 0.14, h = o.h ?? 0.022, d = o.d ?? 0.02, T = at(o);
  rig.add('dark', bone, rbox(w + 0.03, h + 0.026, d, 0.006, 2), { ...T, c: 0x38393d });
  rig.add('sensor', bone, sub(rbox(w, h, d * 0.6, Math.min(h * 0.42, 0.01), 2), { p: [0, 0, -d * 0.36] }), T);
}

/** Louvre vent: real slats in a dark recess. Faces -Z. o: { w, h, n, p, r } */
export function vent(rig, bone, o = {}) {
  const w = o.w ?? 0.1, h = o.h ?? 0.06, n = o.n ?? 4, T = at(o);
  rig.add('dark', bone, rbox(w, h, 0.012, 0.003, 1), { ...T, c: 0x34363a });
  const slat = rbox(w * 0.9, (h / n) * 0.42, 0.013, 0.002, 1);
  for (let i = 0; i < n; i++) rig.add('dark', bone, sub(slat, { p: [0, ((i + 0.5) / n) * h - h / 2, -0.005], r: [0.55, 0, 0] }), { ...T, c: 0x9da0a5 });
}

/** Cable run (dark rubber) through bone-local points. o: { rad, blend, c } */
export function cable(rig, bone, pts, o = {}) { rig.add('dark', bone, tube(pts, o.rad ?? 0.007, { seg: 5 }), { c: o.c ?? 0x3a3b3e, blend: o.blend, crease: 80, side: o.side }); }

/** Hazard-striped band decal, w x h, keeping the stripes square. o: placement. */
export function hazard(rig, bone, w, h, o = {}) { return rig.add('overlay', bone, quad(REG.hazard, w, h, { repeat: Math.min(1, w / h / 16) }), o); }

/** Muzzle flash cards on an FX bone at a barrel tip (hidden until recoil()). The barrel points -Z. */
export function flash(rig, bone, i, p, size = 0.22) {
  const f = rig.fx('flash' + i, bone, p);
  rig.add('overlay', f, quad(REG.flash, size, size), { p: [0, 0, -size * 0.1] });
  rig.add('overlay', f, sub(quad(REG.flash, size * 1.7, size * 0.7), { r: [0, HP, 0] }), { p: [0, 0, -size * 0.55] });
  rig.add('overlay', f, sub(quad(REG.flash, size * 1.7, size * 0.7), { r: [0, HP, 0] }), { p: [0, 0, -size * 0.55], r: [0, 0, HP] });
  return f;
}

/** Electric arc cards for the stunned state (hidden until needed). */
export function sparks(rig, bone, i, p, size = 0.3) {
  const f = rig.fx('spark' + i, bone, p);
  rig.add('overlay', f, quad(REG[i % 2 ? 'arcB' : 'arcA'], size, size), {});
  rig.add('overlay', f, quad(REG[i % 2 ? 'arcA' : 'arcB'], size, size), { r: [0, HP, 0] });
  rig.add('overlay', f, quad(REG.spark, size * 0.6, size * 0.6), { r: [HP, 0, 0] });
  return f;
}

/** Rubber sole: a ribbed block. Sole at y = 0, centred on the placement, toes toward -Z. */
export function sole(rig, bone, w, l, t, o = {}) {
  const T = at(o), n = Math.max(2, Math.round(l / 0.05));
  rig.add('dark', bone, sub(rbox(w, t, l, Math.min(0.012, t * 0.4), 2), { p: [0, t / 2, 0] }), { ...T, c: TINT.rubber });
  for (let i = 0; i < n; i++) rig.add('dark', bone, sub(rbox(w * 1.03, t * 0.5, (l / n) * 0.45, 0.003, 1), { p: [0, t * 0.3, -l / 2 + (i + 0.5) * (l / n)] }), { ...T, c: 0x1f2022 });
}

/** Small bevelled plate (name plates, access covers). o: placement + { c, mat } */
export function tag(rig, bone, w, h, o = {}) { rig.add(o.mat || 'joint', bone, plate(rrect(w, h, 0.004), 0.003, { bevel: 0.001 }), { ...at(o), c: o.c ?? 0x9a9da2 }); }
