// CA-A1 "Aegis": heavy line-breaker. A hunched armoured hull on bird-jointed legs, a shoulder cannon on its
// own yaw and pitch mount, two forearm field projectors that raise the encrypted shield, and an exposed
// reactor port on its back (the weak point). Slow, wide, loud. The shield shell is built with the unit.
// Root = ground between the feet, forward = -Z, right = +X.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { Robot, clamp, damp, lerp, smooth, turnTo, upd } from './base.js';
import { Walker, poseLeg, toParentSpace } from './gait.js';
import { loft, lathe, cyl, rbox, plate, fillet, ring, quad } from './geo.js';
import { drum, bolts, sensorBar, vent, cable, hazard, flash, sparks, TINT } from './parts.js';
import { REG } from './textures.js';

const HP = Math.PI / 2, _v = new THREE.Vector3();
const HIP_Y = 1.25, HULL_Y = 0.2;
const LEG = { hip: [0.37, -0.05, 0.03], l1: 0.5, l2: 0.55, bend: -1, au: 0.34, af: -0.2, heel: -0.2, toe: 0.24 };
const FOOT_X = 0.42, FOOT_Z = 0.0, CANNON = [0.37, 0.93, 0.1], ARM = [0.66, 0.5, -0.04], UARM = 0.4, FARM = 0.42;

function buildLeg(r, name, sx) {
  const S = { side: sx };
  const hip = r.bone('hip' + name, 'hips', [sx * LEG.hip[0], LEG.hip[1], LEG.hip[2]]);
  const thigh = r.bone('thigh' + name, hip), shin = r.bone('shin' + name, thigh, [0, -LEG.l1, 0]), foot = r.bone('foot' + name, shin, [0, -LEG.l2, 0]);
  drum(r, thigh, { rad: 0.13, w: 0.22, bolts: 8, ...S });
  // thigh: a slab of armour around a dark girder
  r.add('dark', thigh, loft([{ z: -LEG.l1, w: 0.15, h: 0.17, n: 3.4 }, { z: -0.25, w: 0.17, h: 0.21, n: 3.4 }, { z: 0, w: 0.17, h: 0.22, n: 3.4 }], { seg: 14, axis: 'y' }), { c: 0xcfd1d5, ...S });
  const guard = r.add('armor', thigh, loft([{ z: -0.5, w: 0.19, h: 0.2, n: 4.2, y: 0.03, x: 0.03 }, { z: -0.36, w: 0.25, h: 0.3, n: 4.2, y: 0.035, x: 0.04 }, { z: -0.14, w: 0.27, h: 0.33, n: 4.2, y: 0.03, x: 0.045 }, { z: -0.04, w: 0.22, h: 0.25, n: 4.2, y: 0.02, x: 0.045 }], { seg: 20, axis: 'y' }), { c: TINT.white, ...S });
  if (sx > 0) r.stick(guard, 'scuff1', 0.3, 0.3, [0.6, -0.25, -0.05], [-1, 0, 0.1], { alpha: 0.75 }); else r.stick(guard, 'scuff2', 0.28, 0.28, [-0.6, -0.3, 0.0], [1, 0, 0.1], { alpha: 0.75 });
  hazard(r, thigh, 0.26, 0.045, { p: [0.171, -0.4, 0.03], r: [0, HP, 0], side: sx });
  bolts(r, thigh, [[0.181, -0.12, -0.1], [0.181, -0.12, 0.05], [0.181, -0.31, -0.1], [0.181, -0.31, 0.05]], { axis: 'x', rad: 0.011, ...S });
  // knee and shin
  drum(r, shin, { rad: 0.1, w: 0.2, bolts: 6, ...S });
  r.add('dark', shin, loft([{ z: -LEG.l2, w: 0.11, h: 0.13, n: 3.4 }, { z: -0.28, w: 0.13, h: 0.17, n: 3.4 }, { z: 0, w: 0.14, h: 0.18, n: 3.4 }], { seg: 14, axis: 'y' }), { c: 0xcfd1d5, ...S });
  r.add('armor', shin, loft([{ z: -0.5, w: 0.15, h: 0.1, n: 4, y: -0.075 }, { z: -0.3, w: 0.2, h: 0.14, n: 4, y: -0.085 }, { z: -0.1, w: 0.19, h: 0.13, n: 4, y: -0.08 }], { seg: 16, axis: 'y' }), { c: TINT.white, ...S });   // calf guard (rear)
  r.add('armor', shin, loft([{ z: -0.09, w: 0.15, h: 0.07, n: 3.6 }, { z: 0.0, w: 0.19, h: 0.1, n: 3.6 }, { z: 0.09, w: 0.14, h: 0.06, n: 3.6 }], { seg: 14, axis: 'y' }), { p: [0, 0.0, -0.1], c: TINT.panel, ...S });   // knee cap
  r.piston('pk' + name, thigh, [0, -0.16, -0.13], shin, [0, -0.22, -0.1], { rc: 0.03 });
  cable(r, shin, [[0.05, -0.06, 0.07], [0.07, -0.28, 0.1], [0.05, -0.5, 0.06]], { rad: 0.014, ...S });
  // hock and foot: a long sloping metatarsus down to a three-toed pad
  drum(r, foot, { rad: 0.078, w: 0.19, bolts: 5, ...S });
  const fwd = -LEG.af, bot = -LEG.au + 0.09;
  r.add('dark', foot, loft([{ z: bot, w: 0.15, h: 0.17, n: 3.4, y: fwd * 0.9 }, { z: bot * 0.5, w: 0.12, h: 0.13, n: 3.4, y: fwd * 0.5 }, { z: 0.02, w: 0.13, h: 0.14, n: 3.4, y: 0 }], { seg: 14, axis: 'y' }), { c: 0xc8cace, ...S });
  r.add('armor', foot, plate(fillet([[-0.075, 0.0], [0.075, 0.0], [0.085, bot * 0.6], [0.06, bot - 0.01], [-0.06, bot - 0.01], [-0.085, bot * 0.6]], 0.02, 2), 0.03, { bevel: 0.009, bevelSeg: 2 }), { p: [0, -0.005, LEG.af * 0.5 - 0.09], r: [-Math.atan2(fwd * 0.9, -bot), 0, 0], c: TINT.white, ...S });
  r.piston('pf' + name, shin, [0, -0.2, 0.1], foot, [0, -0.1, 0.02], { rc: 0.024 });
  const py = -LEG.au, pz = LEG.af;
  r.add('dark', foot, rbox(0.26, 0.1, 0.32, 0.02), { p: [0, py + 0.085, pz + 0.04], c: 0xb8babe, ...S });
  for (const tx of [-0.085, 0.085]) {                                        // two front toes
    r.add('armor', foot, loft([{ z: 0.0, w: 0.14, h: 0.11, n: 3.8 }, { z: 0.18, w: 0.15, h: 0.1, n: 3.8, y: -0.006 }, { z: 0.31, w: 0.11, h: 0.06, n: 3.4, y: -0.022 }], { seg: 12 }), { p: [tx * 1.15, py + 0.085, pz - 0.02], r: [0, -tx * 1.7, 0], c: TINT.white, ...S });
    r.add('dark', foot, rbox(0.15, 0.03, 0.34, 0.01), { p: [tx * 1.5, py + 0.015, pz - 0.16], r: [0, -tx * 1.7, 0], c: TINT.rubber, ...S });
  }
  r.add('armor', foot, loft([{ z: 0.0, w: 0.11, h: 0.08, n: 3.8 }, { z: 0.14, w: 0.085, h: 0.05, n: 3.4, y: -0.014 }], { seg: 12 }), { p: [0, py + 0.07, pz + 0.16], r: [0, Math.PI, 0], c: TINT.panel, ...S });   // heel spur
  r.add('dark', foot, rbox(0.11, 0.03, 0.2, 0.01), { p: [0, py + 0.015, pz + 0.2], c: TINT.rubber, ...S });
  r.hit(thigh, 'leg', 0.6, { half: [0.14, 0.3, 0.17] }, { p: [sx * 0.03, -0.25, 0.02] });
  r.hit(shin, 'leg', 0.6, { half: [0.1, 0.3, 0.11] }, { p: [0, -0.28, -0.02] });
  r.hit(foot, 'leg', 0.6, { half: [0.15, 0.17, 0.24] }, { p: [0, -0.2, -0.16] });
  r.debris('leg' + name, hip, 'leg'); r.debris('shin' + name, shin, 'leg'); r.debris('foot' + name, foot, 'leg');
}

function buildArm(r, name, sx) {
  const S = { side: sx };
  const uarm = r.bone('uarm' + name, 'hull', [sx * ARM[0], ARM[1], ARM[2]]), farm = r.bone('farm' + name, uarm, [0, -UARM, 0]);
  drum(r, uarm, { rad: 0.1, w: 0.16, bolts: 6, ...S });
  r.add('dark', uarm, loft([{ z: -UARM, w: 0.12, h: 0.14, n: 3.4 }, { z: 0, w: 0.13, h: 0.16, n: 3.4 }], { seg: 12, axis: 'y' }), { c: 0xcfd1d5, ...S });
  r.add('armor', uarm, loft([{ z: -0.34, w: 0.15, h: 0.2, n: 4.2, x: 0.035 }, { z: -0.2, w: 0.18, h: 0.24, n: 4.2, x: 0.04 }, { z: -0.08, w: 0.16, h: 0.21, n: 4.2, x: 0.04 }], { seg: 16, axis: 'y' }), { c: TINT.white, ...S });
  drum(r, farm, { rad: 0.078, w: 0.17, bolts: 5, ...S });
  // forearm: the field projector. A tall emitter paddle with three vanes and a capacitor bank
  r.add('dark', farm, loft([{ z: -FARM, w: 0.12, h: 0.16, n: 3.6 }, { z: 0, w: 0.12, h: 0.16, n: 3.6 }], { seg: 12, axis: 'y' }), { c: 0xc6c8cc, ...S });
  r.add('armor', farm, loft([{ z: -0.5, w: 0.09, h: 0.3, n: 5 }, { z: -0.42, w: 0.12, h: 0.38, n: 5 }, { z: -0.14, w: 0.12, h: 0.38, n: 5 }, { z: -0.07, w: 0.09, h: 0.28, n: 5 }], { seg: 18, axis: 'y' }), { p: [0.075, 0, -0.02], c: TINT.white, ...S });
  for (let i = 0; i < 3; i++) r.add('joint', farm, rbox(0.02, 0.3, 0.035, 0.006), { p: [0.142, -0.28, -0.13 + i * 0.11], c: TINT.gun, ...S });
  r.add('dark', farm, rbox(0.07, 0.24, 0.1, 0.014), { p: [-0.07, -0.26, 0.04], c: 0x9da0a5, ...S });
  for (let i = 0; i < 3; i++) r.add('joint', farm, cyl(0.026, 0.026, 0.085, 10), { p: [-0.07, -0.18 - i * 0.075, 0.1], r: [HP, 0, 0], c: TINT.brass, ...S });
  hazard(r, farm, 0.34, 0.035, { p: [0.1365, -0.455, -0.02], r: [0, HP, 0], side: sx });
  const v = r.fx('vane' + name, farm, [sx * 0.158, -0.28, -0.02], [0, sx * HP, 0]);                // lit only while the field is up
  for (let i = 0; i < 3; i++) r.add('overlay', v, quad(REG.cyan, 0.03, 0.27), { p: [sx * (0.11 - i * 0.11), 0, 0] });
  r.add('overlay', v, quad(REG.glow, 0.5, 0.5), { p: [0, 0, 0.01], alpha: 0.55 });
  r.hit(uarm, 'arm', 0.6, { half: [0.1, 0.24, 0.12] }, { p: [sx * 0.03, -0.2, 0] });
  r.hit(farm, 'arm', 0.6, { half: [0.1, 0.25, 0.2] }, { p: [sx * 0.06, -0.28, -0.02] });
  r.debris('arm' + name, uarm, 'arm'); r.debris('projector' + name, farm, 'arm');
}

function build(lib) {
  const r = new Rig(lib);
  r.grime = { y0: 0, y1: 1.1, k: 0.72 };
  const hips = r.bone('hips', null, [0, HIP_Y, 0]), waist = r.bone('waist', hips, [0, 0.14, 0]), hull = r.bone('hull', waist, [0, HULL_Y, 0]);
  // ---- pelvis: transmission block between the hip drums, armoured skirt plates
  r.add('dark', hips, loft([{ z: -0.2, w: 0.3, h: 0.28, n: 3.6 }, { z: -0.06, w: 0.56, h: 0.36, n: 3.6 }, { z: 0.08, w: 0.56, h: 0.38, n: 3.6 }, { z: 0.14, w: 0.4, h: 0.3, n: 3.6 }], { seg: 18, axis: 'y' }), { c: 0xc4c6ca });
  r.add('armor', hips, plate(fillet([[-0.17, 0.09], [0.17, 0.09], [0.19, -0.06], [0.09, -0.26], [-0.09, -0.26], [-0.19, -0.06]], 0.03, 3), 0.05, { bevel: 0.014, bevelSeg: 2 }), { p: [0, 0, -0.2], r: [0.1, 0, 0], c: TINT.white });
  r.add('armor', hips, plate(fillet([[-0.2, 0.1], [0.2, 0.1], [0.2, -0.05], [0.1, -0.2], [-0.1, -0.2], [-0.2, -0.05]], 0.03, 3), 0.05, { bevel: 0.014, bevelSeg: 2 }), { p: [0, 0, 0.2], r: [-0.1, 0, 0], c: TINT.white });
  hazard(r, hips, 0.3, 0.05, { p: [0, 0.03, -0.2295], r: [0.1, Math.PI, 0] });
  r.decal(hips, 'lblA', 0.2, 0.05, { p: [0, -0.06, -0.2335], r: [0.1, Math.PI, 0] });
  // waist turntable
  r.add('dark', hips, lathe([[0.24, 0.1], [0.27, 0.115], [0.27, 0.16], [0.24, 0.175], [0, 0.175]], 24), { c: 0x9a9da2 });
  r.add('joint', hips, ring(0.26, 0.016, 24, 6), { p: [0, 0.178, 0], c: TINT.gun });
  r.add('dark', waist, cyl(0.2, 0.23, 0.2, 18), { p: [0, 0.13, 0], c: 0xb0b2b6 });
  for (let i = 0; i < 3; i++) r.add('dark', waist, lathe([[0.2, -0.016], [0.245, -0.006], [0.245, 0.006], [0.2, 0.016]], 20), { p: [0, 0.075 + i * 0.05, 0], c: i % 2 ? 0x8f9296 : 0xd4d6da });
  // ---- hull: one big faceted casting, hunched forward
  const hs = (z, w, h, y, top = 0.8, bot = 0.66) => ({ z, w, h, y, top, bot, n: 5 });
  const shell = r.add('armor', hull, loft([hs(-0.56, 0.62, 0.42, 0.52, 0.84, 0.8), hs(-0.48, 0.96, 0.7, 0.5), hs(-0.16, 1.14, 0.88, 0.48), hs(0.16, 1.08, 0.82, 0.44), hs(0.42, 0.86, 0.6, 0.38), hs(0.56, 0.56, 0.36, 0.34, 0.84, 0.8)], { seg: 32 }), { c: TINT.white });
  r.add('dark', hull, loft([{ z: -0.4, w: 0.5, h: 0.2, n: 3.6, y: 0.06 }, { z: 0.0, w: 0.56, h: 0.22, n: 3.6, y: 0.06 }, { z: 0.36, w: 0.44, h: 0.2, n: 3.6, y: 0.08 }], { seg: 16 }), { c: 0xb8babe });   // belly pan
  // prow: brow armour over the visor slit, cheek vents
  r.add('dark', hull, rbox(0.46, 0.1, 0.1, 0.02), { p: [0, 0.36, -0.535], c: 0x38393d });
  sensorBar(r, hull, { w: 0.34, h: 0.03, d: 0.03, p: [0, 0.36, -0.584] });
  r.add('armor', hull, plate(fillet([[-0.27, 0], [0.27, 0], [0.22, 0.14], [-0.22, 0.14]], 0.03, 3), 0.04, { bevel: 0.012, bevelSeg: 2 }), { p: [0, 0.44, -0.6], r: [-HP + 0.5, 0, 0], c: TINT.panel });
  r.add('armor', hull, plate(fillet([[-0.2, 0], [0.2, 0], [0.13, 0.13], [-0.13, 0.13]], 0.03, 3), 0.05, { bevel: 0.014, bevelSeg: 2 }), { p: [0, 0.29, -0.575], r: [HP + 0.75, 0, 0], c: TINT.white });
  vent(r, hull, { w: 0.14, h: 0.09, n: 4, p: [0.3, 0.33, -0.5], r: [0.1, -0.5, 0], order: 'YXZ' }); vent(r, hull, { w: 0.14, h: 0.09, n: 4, p: [-0.3, 0.33, -0.5], r: [0.1, 0.5, 0], order: 'YXZ' });
  r.node('eye', hull, [0, 0.36, -0.61]);
  // stencils: big unit numbers on both flanks, hazard band along the skirt, service marks
  r.number(hull, { on: shell, from: [0, 0.72, -2], dir: [0, 0, 1], h: 0.15 }); r.number(hull, { on: shell, from: [-0.3, 0.74, 2], dir: [0, 0, -1], h: 0.16 });
  // panel seams: the casting is really five plates
  r.stick(shell, 'seam', 1.0, 0.016, [0, 0.6, -2], [0, 0, 1], { nu: 24 }); r.stick(shell, 'seam', 1.0, 0.016, [0, 0.62, 2], [0, 0, -1], { nu: 24 });
  for (const sx of [1, -1]) { r.stick(shell, 'seam', 0.9, 0.016, [sx * 0.3, 2, 0.0], [0, -1, 0], { nu: 24, roll: HP }); r.stick(shell, 'seam2', 0.6, 0.016, [sx * 2, 0.5, 0.2], [-sx, 0, 0], { nu: 12, roll: HP }); }
  r.stick(shell, 'hazard', 0.62, 0.07, [2, 0.2, 0.0], [-1, 0.1, 0], { nu: 8 }); r.stick(shell, 'hazard', 0.62, 0.07, [-2, 0.2, 0.0], [1, 0.1, 0], { nu: 8 });
  r.stick(shell, 'logo', 0.4, 0.1, [0.9, 0.76, 0.3], [-0.55, -0.4, -0.2]); r.stick(shell, 'warn', 0.1, 0.1, [2, 0.56, -0.3], [-1, 0, 0]); r.stick(shell, 'warn', 0.1, 0.1, [-2, 0.56, -0.3], [1, 0, 0]);
  r.stick(shell, 'scuff1', 0.5, 0.5, [0.5, 0.6, -2], [-0.1, 0, 1], { alpha: 0.7, nu: 6, nv: 6 }); r.stick(shell, 'scuff2', 0.45, 0.45, [-2, 0.4, 0.3], [1, 0.05, -0.1], { alpha: 0.7, nu: 6, nv: 6 });
  r.stick(shell, 'drip', 0.16, 0.26, [2, 0.36, 0.3], [-1, 0, 0], { alpha: 0.7 }); r.stick(shell, 'drip', 0.16, 0.26, [-2, 0.38, -0.2], [1, 0, 0], { alpha: 0.7 }); r.stick(shell, 'chips', 0.16, 0.16, [0.3, 2, -0.2], [0, -1, 0], { alpha: 0.9 });
  // roof: louvred engine deck, exhaust stacks, lifting eyes, aerial
  r.add('dark', hull, rbox(0.42, 0.05, 0.4, 0.014), { p: [-0.16, 0.9, 0.12], c: 0xaeb0b4 });
  vent(r, hull, { w: 0.34, h: 0.3, n: 8, p: [-0.16, 0.928, 0.12], r: [HP, 0, 0] });
  for (const z of [0.36, 0.25]) { r.add('joint', hull, cyl(0.04, 0.046, 0.2, 12), { p: [-0.42, 0.9, z], r: [-0.2, 0, 0.2], c: TINT.gun }); r.add('dark', hull, cyl(0.032, 0.032, 0.204, 10), { p: [-0.42, 0.901, z], r: [-0.2, 0, 0.2], c: 0x242528 }); }
  r.whip('aerial', hull, [-0.44, 0.84, -0.1], { len: 0.75, lean: [0.1, 0.16], r0: 0.006 });
  // shoulders: housings for the arm drums
  const pauldron = loft([{ z: -0.14, w: 0.3, h: 0.2, n: 4.4, lo: -0.07 }, { z: -0.05, w: 0.4, h: 0.3, n: 4.4, lo: -0.07, y: 0.01 }, { z: 0.08, w: 0.4, h: 0.28, n: 4.4, lo: -0.07 }, { z: 0.16, w: 0.3, h: 0.16, n: 4.4, lo: -0.07, y: -0.015 }], { seg: 22, axis: 'x' });
  r.add('armor', hull, pauldron, { p: [0.67, 0.6, -0.04], r: [0, 0, -0.35], c: TINT.white, mx: true });
  r.add('dark', hull, cyl(0.1, 0.1, 0.16, 14), { p: [0.56, 0.5, -0.04], r: [0, 0, HP], c: 0xa6a8ac, mx: true });
  // ---- reactor port on the back: the weak point
  const core = [0, 0.5, 0.56];
  r.add('dark', hull, lathe([[0.2, 0], [0.24, 0.02], [0.24, 0.07], [0.2, 0.09], [0.17, 0.09], [0.16, 0.03], [0, 0.03]], 24), { p: core, r: [HP, 0, 0], c: 0x8e9196 });
  r.add('sensor', hull, lathe([[0, 0.0], [0.15, 0.0], [0.15, 0.018], [0.09, 0.04], [0, 0.046]], 20), { p: [core[0], core[1], core[2] + 0.03], r: [HP, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; r.add('joint', hull, rbox(0.03, 0.17, 0.02, 0.006), { p: [core[0] + Math.sin(a) * 0.11, core[1] + Math.cos(a) * 0.11, core[2] + 0.085], r: [0, 0, -a], c: TINT.gun }); }
  r.add('joint', hull, cyl(0.045, 0.045, 0.03, 12), { p: [core[0], core[1], core[2] + 0.09], r: [HP, 0, 0], c: TINT.iron });
  bolts(r, hull, Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [core[0] + Math.sin(a) * 0.22, core[1] + Math.cos(a) * 0.22, core[2] + 0.092]; }), { axis: 'z', rad: 0.012 });
  r.decal(hull, 'volt', 0.1, 0.1, { p: [0.32, 0.56, 0.5], r: [0, 0.45, 0] }); r.decal(hull, 'caution', 0.2, 0.05, { p: [-0.31, 0.58, 0.505], r: [0, -0.45, 0] });
  for (const sx of [1, -1]) cable(r, hull, [[sx * 0.2, 0.34, 0.5], [sx * 0.3, 0.2, 0.46], [sx * 0.22, 0.08, 0.34]], { rad: 0.022 });
  r.node('glow', hull, [0, 0.36, -0.6]);
  // ---- shoulder cannon: yaw ring, pitch trunnion, recoiling barrel
  const cyaw = r.bone('cyaw', hull, CANNON), cpit = r.bone('cpit', cyaw, [0, 0.17, 0]), cbar = r.bone('cbar', cpit, [0, 0, -0.3]);
  r.add('dark', hull, lathe([[0.17, -0.06], [0.19, -0.03], [0.19, 0.0], [0, 0.0]], 20), { p: CANNON, c: 0x9da0a5 });
  r.add('dark', cyaw, lathe([[0, 0], [0.16, 0], [0.17, 0.02], [0.15, 0.05], [0, 0.05]], 20), { c: 0xb6b8bc });
  for (const sx of [1, -1]) r.add('armor', cyaw, plate(fillet([[-0.12, 0], [0.12, 0], [0.09, 0.2], [0.05, 0.27], [-0.05, 0.27], [-0.09, 0.2]], 0.025, 3), 0.04, { bevel: 0.011, bevelSeg: 2 }), { p: [sx * 0.15, 0.03, 0], r: [0, HP, 0], c: TINT.white });
  drum(r, cpit, { rad: 0.07, w: 0.36, bolts: 5 });
  r.add('armor', cpit, loft([{ z: -0.4, w: 0.2, h: 0.2, n: 4.6 }, { z: -0.3, w: 0.25, h: 0.25, n: 5 }, { z: 0.22, w: 0.25, h: 0.25, n: 5 }, { z: 0.34, w: 0.19, h: 0.19, n: 4.6 }], { seg: 20 }), { c: TINT.white });
  r.add('dark', cpit, rbox(0.2, 0.2, 0.16, 0.02), { p: [0, 0, 0.44], c: 0xa6a8ac });
  vent(r, cpit, { w: 0.15, h: 0.13, n: 5, p: [0, 0, 0.522], r: [0, Math.PI, 0] });
  r.add('dark', cpit, cyl(0.1, 0.1, 0.2, 14), { p: [0.17, -0.02, 0.2], r: [0, 0, HP], c: 0x96999e });               // charge drum
  r.add('armor', cpit, cyl(0.104, 0.104, 0.06, 14), { p: [0.17, -0.02, 0.2], r: [0, 0, HP], c: TINT.hazard });
  hazard(r, cpit, 0.4, 0.04, { p: [-0.1265, 0.06, -0.04], r: [0, -HP, 0] }); r.decal(cpit, 'caution', 0.2, 0.05, { p: [-0.1265, -0.03, -0.04], r: [0, -HP, 0] });
  r.decal(cpit, 'red', 0.3, 0.014, { p: [0, 0.1265, -0.05], r: [-HP, 0, HP], order: 'YXZ' });
  r.add('dark', cbar, cyl(0.085, 0.085, 0.16, 14), { p: [0, 0, -0.14], r: [HP, 0, 0], c: 0xb0b2b6 });
  r.add('dark', cbar, cyl(0.058, 0.064, 0.8, 14), { p: [0, 0, -0.5], r: [HP, 0, 0], c: 0x8e9196 });
  for (let k = 0; k < 5; k++) r.add('joint', cbar, cyl(0.082, 0.082, 0.014, 14), { p: [0, 0, -0.27 - k * 0.045], r: [HP, 0, 0], c: TINT.iron });
  r.add('joint', cbar, lathe([[0.045, 0], [0.08, 0], [0.09, 0.02], [0.09, 0.13], [0.075, 0.15], [0.045, 0.15]], 14), { p: [0, 0, -0.84], r: [-HP, 0, 0], c: TINT.gun });
  for (const a of [0, 1, 2, 3]) r.add('dark', cbar, rbox(0.03, 0.012, 0.07, 0.003), { p: [Math.sin(a * HP) * 0.09, Math.cos(a * HP) * 0.09, -0.915], r: [0, 0, -a * HP], c: 0x2a2b2e });
  r.add('dark', cbar, cyl(0.018, 0.018, 0.5, 8), { p: [0, -0.085, -0.42], r: [HP, 0, 0], c: 0x7a7d82 });
  r.node('muzzle0', cbar, [0, 0, -1.0]); flash(r, cbar, 0, [0, 0, -1.02], 0.6);
  r.hit(cpit, 'weapon', 0.8, { half: [0.14, 0.14, 0.42] }, { p: [0, 0, 0.02] });
  r.hit(cbar, 'weapon', 0.8, { half: [0.09, 0.09, 0.4] }, { p: [0, 0, -0.6] });
  // ---- arms and legs
  buildArm(r, 'L', -1); buildArm(r, 'R', 1);
  buildLeg(r, 'L', -1); buildLeg(r, 'R', 1);
  r.piston('hL', hips, [-0.27, 0.08, 0.2], 'thighL', [0, -0.2, 0.13], { rc: 0.03 }); r.piston('hR', hips, [0.27, 0.08, 0.2], 'thighR', [0, -0.2, 0.13], { rc: 0.03 });
  sparks(r, hull, 0, [0.4, 0.6, -0.4], 0.7); sparks(r, hull, 1, [-0.3, 0.3, 0.5], 0.7); sparks(r, hips, 2, [0.2, 0.0, -0.2], 0.6); sparks(r, cpit, 3, [0, 0.1, 0.1], 0.5); sparks(r, hull, 4, [0, 0.5, 0.66], 0.6);
  // ---- hitboxes and debris
  r.hit(hull, 'core', 2.5, { r: 0.19 }, { p: [core[0], core[1], core[2] + 0.06] });
  r.hit(hull, 'head', 1.5, { half: [0.2, 0.05, 0.06] }, { p: [0, 0.36, -0.56] });
  r.hit(hull, 'body', 1, { half: [0.54, 0.4, 0.5] }, { p: [0, 0.47, 0] });
  r.hit(hips, 'body', 1, { half: [0.3, 0.2, 0.2] }, { p: [0, 0, 0] });
  r.debris('hips', hips, 'body'); r.debris('hull', hull, 'body'); r.debris('cannon', cyaw, 'weapon'); r.debris('barrel', cbar, 'weapon');
  return r.build({ height: 2.6, radius: 0.85, glow: 0.9, unitBase: 3, unitStep: 11, shield: { radii: [1.5, 1.7, 1.5], center: [0, 1.42, 0] } });
}

class Aegis extends Robot {
  constructor(G, bp, lib, opts) {
    super('aegis', G, bp, lib, opts);
    const b = this.bones;
    this.legs = [['L', -1], ['R', 1]].map(([n, sx]) => ({ hip: b['hip' + n], thigh: b['thigh' + n], shin: b['shin' + n], foot: b['foot' + n], hx: sx * LEG.hip[0], hy: LEG.hip[1], hz: LEG.hip[2], l1: LEG.l1, l2: LEG.l2, bend: LEG.bend, af: LEG.af, au: LEG.au, heel: LEG.heel, toe: LEG.toe, sx }));
    this.walker = new Walker([{ x: -FOOT_X, z: FOOT_Z, off: 0 }, { x: FOOT_X, z: FOOT_Z, off: 0.5 }]);
    this.drop = 0; this.wy = 0; this.cy = 0; this.cp = 0; this.up = 0; this.thud = { x: 0, v: 0 }; this.reach = 0;
    if (opts.shield !== false) this.setShield(true);
  }

  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun, sp = this.speed, w = this.walker, cv = this.cover;
    const mv = smooth(0.08, 0.7, sp), live = pw * (1 - st), slump = Math.max(st * 0.5, 1 - pw);
    const duty = 0.64, stride = 0.82 + 0.42 * sp;
    w.update(dt, this, { duty, stride, lift: 0.14 + 0.05 * mv, settle: 1.1, tol: 0.14, maxErr: 0.55 });
    const ph = (w.phi - duty * 0.5) * Math.PI * 2, s1 = Math.sin(ph), c2 = Math.cos(ph * 2);
    for (let i = 0; i < 2; i++) if (w.legs[i].landed) this.thud.v -= 0.9;                 // every footfall shakes the hull
    const thud = this.thud; thud.v += (-thud.x * 160 - thud.v * 14) * dt; thud.x += thud.v * dt;
    this.drop = damp(this.drop, slump * 0.3 + cv * 0.22 + mv * 0.03, 4, dt);
    const lean = mv * 0.05 + clamp(this.accel * 0.01, -0.05, 0.08) + slump * 0.12 + cv * 0.06;
    b.hips.position.set(-Math.cos(ph) * 0.05 * mv + this.fl.x.x * 0.03, HIP_Y - this.drop + c2 * 0.022 * mv + thud.x * 0.05 + st * Math.sin(t * 39) * 0.008, this.fl.z.x * 0.03 + this.kick.x * 0.012);
    b.hips.rotation.set(lean * 0.5 - this.fl.z.x * 0.08, s1 * 0.07 * mv + this.fl.yaw.x * 0.05, Math.cos(ph) * 0.035 * mv - this.fl.x.x * 0.1, 'YXZ');
    upd(b.hips);
    let reach = 0;
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], wl = w.legs[i];
      _v.copy(wl.local); toParentSpace(this, L.hip, _v);
      let fp;
      if (wl.swing) { const s = wl.s; fp = (-0.3 * (1 - smooth(0, 0.3, s)) + Math.sin(Math.PI * s) * lerp(-0.35, 0.3, s) + 0.12 * smooth(0.75, 1, s)) * mv; }
      else { const q = wl.p / duty; fp = (0.12 * (1 - smooth(0, 0.12, q)) - 0.3 * smooth(0.75, 1, q)) * mv * w.moving; }
      const ik = poseLeg(L, _v.x, _v.y, _v.z, fp - b.hips.rotation.x, wl.twist - b.hips.rotation.y); wl.reach = ik.reach; if (ik.reach > reach) reach = ik.reach;
    }
    this.reach = reach;
    // aim: the hull turns a little, the cannon mount does the rest
    let yawT = 0, pitT = 0.05;
    if (this.hasAim) { const ax = this.aimL.x - CANNON[0], ay = this.aimL.y - (HIP_Y - this.drop + 0.14 + HULL_Y + CANNON[1] + 0.17), az = this.aimL.z; yawT = Math.atan2(-ax, -az); pitT = Math.atan2(ay, Math.hypot(ax, az)); }
    else yawT = Math.sin(t * 0.33) * 0.5 * (1 - mv * 0.6) * (1 - this.alert * 0.5);
    const rate = (0.9 + this.alert * 1.1) * live;
    this.wy = turnTo(this.wy, clamp(yawT, -0.6, 0.6) * (this.hasAim ? 1 : 0.4), rate * 0.7, 4, dt);
    this.cy = turnTo(this.cy, clamp(yawT - this.wy, -1.5, 1.5), rate * 1.8, 6, dt);
    this.cp = turnTo(this.cp, clamp(pitT, -0.3, 0.95), rate * 1.5, 6, dt);
    if (live < 1) this.cp = damp(this.cp, lerp(this.cp, -0.32, 1 - live), 3, dt);
    const rc = this.rc[0].x, stj = st * Math.sin(t * 15) * 0.03;
    b.waist.rotation.set(0, this.wy - s1 * 0.05 * mv + stj, 0);
    b.hull.rotation.set(lean * 0.5 + slump * 0.14 - this.kick.x * 0.03 + thud.x * 0.02 + Math.sin(t * 0.9) * 0.006 * live, 0, st * Math.sin(t * 2.7) * 0.03 - Math.cos(ph) * 0.02 * mv);
    b.cyaw.rotation.y = this.cy + st * Math.sin(t * 4.1) * 0.08;
    b.cpit.rotation.x = this.cp + rc * 0.02 + st * Math.sin(t * 31) * 0.02;
    b.cbar.position.z = -0.3 + rc * 0.11;
    // projectors: raised and spread while the field is up, hanging otherwise
    this.up = damp(this.up, (this.shielded ? 1 : 0) * live, 3.5, dt);
    const u = this.up, sw = s1 * mv * 0.16, hum = Math.sin(t * 2.1) * 0.02 * u;
    b.uarmL.rotation.set(0.08 + u * 0.5 + sw + cv * 0.3, 0, -0.06 - u * 0.4, 'YXZ'); b.farmL.rotation.set(0.25 + u * 0.75 + hum + cv * 0.3 + slump * -0.15, 0, 0);
    b.uarmR.rotation.set(0.08 + u * 0.5 - sw + cv * 0.3, 0, 0.06 + u * 0.4, 'YXZ'); b.farmR.rotation.set(0.25 + u * 0.75 - hum + cv * 0.3 + slump * -0.15, 0, 0);
    const lit = this.shielded && live > 0.5 ? 0.85 + 0.15 * Math.sin(t * 23) + (this.rand() < 0.04 ? 0.3 : 0) : 1e-4;
    this.fx.vaneL.scale.setScalar(lit); this.fx.vaneR.scale.setScalar(lit);
  }
}

export default { build, create: (G, bp, lib, opts) => new Aegis(G, bp, lib, opts) };
