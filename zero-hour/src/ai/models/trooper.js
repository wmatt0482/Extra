// CA-C7 "Custodian": bipedal security unit, a little over human height. Armoured torso on an exposed
// bellows waist, plantigrade legs with heel pistons, a visor head on a ball neck, a carbine built into the
// right forearm and a three-finger gripper on the left. Walks and runs on world-planted feet, twists at
// the waist to aim, crouches for cover. Root = ground between the feet, forward = -Z, right = +X.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { Robot, clamp, damp, lerp, smooth, turnTo, upd } from './base.js';
import { Walker, poseLeg, toParentSpace } from './gait.js';
import { loft, lathe, cyl, rbox, plate, fillet, ring } from './geo.js';
import { drum, ballJoint, bolts, sensorBar, vent, cable, hazard, flash, sparks, sole, TINT } from './parts.js';

const HP = Math.PI / 2, _v = new THREE.Vector3(), _miss = { yaw: 0, pitch: 0 };
const HIP_Y = 0.95, SHOULDER = [0.305, 0.36, 0], UARM = 0.3, FARM = 0.27;
const LEG = { hip: [0.135, -0.05, 0], l1: 0.42, l2: 0.42, bend: -1, au: 0.1, af: -0.035, heel: -0.11, toe: 0.16 };
const FOOT_X = 0.15, FOOT_Z = -0.02;

function buildLeg(r, name, sx) {
  const S = { side: sx };
  const hip = r.bone('hip' + name, 'hips', [sx * LEG.hip[0], LEG.hip[1], LEG.hip[2]]);
  const thigh = r.bone('thigh' + name, hip), shin = r.bone('shin' + name, thigh, [0, -LEG.l1, 0]), foot = r.bone('foot' + name, shin, [0, -LEG.l2, 0]);
  drum(r, thigh, { rad: 0.068, w: 0.13, p: [0.012, 0, 0], ...S });
  // thigh: dark structure, white armour over the front and outside
  r.add('dark', thigh, loft([{ z: -LEG.l1, w: 0.085, h: 0.1, n: 3 }, { z: -0.2, w: 0.1, h: 0.125, n: 3 }, { z: 0, w: 0.105, h: 0.13, n: 3 }], { seg: 14, axis: 'y' }), { c: 0xd2d4d8, ...S });
  r.add('armor', thigh, loft([{ z: -0.37, w: 0.1, h: 0.085, n: 3.2, y: 0.035, x: 0.012 }, { z: -0.24, w: 0.135, h: 0.125, n: 3.2, y: 0.036, x: 0.016 }, { z: -0.1, w: 0.15, h: 0.14, n: 3.2, y: 0.032, x: 0.018 }, { z: -0.045, w: 0.12, h: 0.11, n: 3.2, y: 0.03, x: 0.018 }], { seg: 18, axis: 'y' }), { c: TINT.white, ...S });
  r.add('armor', thigh, plate(fillet([[-0.045, -0.06], [0.045, -0.06], [0.05, -0.3], [0.03, -0.36], [-0.03, -0.36], [-0.05, -0.3]], 0.012, 2), 0.012, { bevel: 0.004 }), { p: [0.092, 0, 0.012], r: [0, HP, 0], c: TINT.panel, ...S });
  bolts(r, thigh, [[0.099, -0.09, 0.012], [0.099, -0.33, 0.012]], { axis: 'x', rad: 0.007, ...S });
  cable(r, thigh, [[-0.03, -0.06, 0.06], [-0.035, -0.2, 0.072], [-0.03, -0.38, 0.055]], { rad: 0.008, ...S });
  // knee: drum plus a cap that rides on the shin
  drum(r, shin, { rad: 0.054, w: 0.125, bolts: 4, ...S });
  r.add('armor', shin, loft([{ z: -0.07, w: 0.085, h: 0.05, n: 3 }, { z: 0.0, w: 0.105, h: 0.07, n: 3 }, { z: 0.06, w: 0.075, h: 0.045, n: 3 }], { seg: 12, axis: 'y' }), { p: [0, 0, -0.058], c: TINT.white, ...S });
  // shin: dark core inside a white greave
  r.add('dark', shin, loft([{ z: -LEG.l2, w: 0.07, h: 0.085, n: 3 }, { z: -0.2, w: 0.085, h: 0.1, n: 3 }, { z: 0, w: 0.09, h: 0.1, n: 3 }], { seg: 14, axis: 'y' }), { c: 0xd2d4d8, ...S });
  r.add('armor', shin, loft([{ z: -0.385, w: 0.09, h: 0.095, n: 3.2, y: 0.012 }, { z: -0.3, w: 0.115, h: 0.125, n: 3.2, y: 0.006 }, { z: -0.17, w: 0.128, h: 0.14, n: 3.2, y: 0.004 }, { z: -0.085, w: 0.105, h: 0.11, n: 3.2, y: 0.014 }], { seg: 18, axis: 'y' }), { c: TINT.white, ...S });
  r.decal(shin, 'red', 0.012, 0.11, { p: [0.0655, -0.22, 0], r: [0, HP, 0], side: sx });
  r.piston('pa' + name, shin, [sx * 0.0, -0.14, 0.078], foot, [0, -0.045, 0.085], { rc: 0.014 });
  // ankle and foot
  drum(r, foot, { rad: 0.04, w: 0.105, bolts: 0, ...S });
  r.add('dark', foot, loft([{ z: -0.105, w: 0.1, h: 0.05, n: 3, y: -0.012 }, { z: -0.02, w: 0.105, h: 0.085, n: 3, y: -0.006 }, { z: 0.06, w: 0.1, h: 0.075, n: 3, y: -0.012 }, { z: 0.125, w: 0.085, h: 0.045, n: 3, y: -0.02 }], { seg: 14 }), { p: [0, -0.04, -0.02], c: 0xc6c8cc, ...S });
  r.add('armor', foot, loft([{ z: 0.0, w: 0.112, h: 0.062, n: 3.2 }, { z: 0.07, w: 0.118, h: 0.066, n: 3.2 }, { z: 0.13, w: 0.1, h: 0.046, n: 3.2, y: -0.008 }], { seg: 14 }), { p: [0, -0.052, -0.07], c: TINT.white, ...S });
  sole(r, foot, 0.118, 0.275, 0.03, { p: [0, -LEG.au, LEG.af - 0.025], ...S });
  r.hit(thigh, 'leg', 0.7, { half: [0.075, 0.21, 0.085] }, { p: [0, -0.2, 0] });
  r.hit(shin, 'leg', 0.7, { half: [0.07, 0.24, 0.08] }, { p: [0, -0.24, 0] });
  r.debris('leg' + name, hip, 'leg'); r.debris('shin' + name, shin, 'leg');
}

function buildArm(r, name, sx) {
  const S = { side: sx };
  const uarm = r.bone('uarm' + name, 'chest', [sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]]), farm = r.bone('farm' + name, uarm, [0, -UARM, 0]);
  drum(r, uarm, { rad: 0.062, w: 0.1, ...S });
  r.add('dark', uarm, loft([{ z: -UARM, w: 0.07, h: 0.08, n: 3 }, { z: -0.12, w: 0.08, h: 0.095, n: 3 }, { z: 0, w: 0.085, h: 0.1, n: 3 }], { seg: 12, axis: 'y' }), { c: 0xd2d4d8, ...S });
  r.add('armor', uarm, loft([{ z: -0.25, w: 0.085, h: 0.1, n: 3.2, x: 0.016 }, { z: -0.15, w: 0.1, h: 0.122, n: 3.2, x: 0.02 }, { z: -0.07, w: 0.09, h: 0.108, n: 3.2, x: 0.02 }], { seg: 16, axis: 'y' }), { c: TINT.white, ...S });
  drum(r, farm, { rad: 0.046, w: 0.1, bolts: 4, ...S });
  r.hit(uarm, 'arm', 0.7, { half: [0.06, 0.17, 0.065] }, { p: [0, -0.15, 0] });
  return { uarm, farm };
}

function build(lib) {
  const r = new Rig(lib);
  r.grime = { y0: 0, y1: 0.8, k: 0.74 };
  const hips = r.bone('hips', null, [0, HIP_Y, 0]), waist = r.bone('waist', hips, [0, 0.12, 0]), chest = r.bone('chest', waist, [0, 0.1, 0]);
  // ---- pelvis: dark block with white belt armour
  r.add('dark', hips, loft([{ z: -0.15, w: 0.13, h: 0.13, n: 3 }, { z: -0.07, w: 0.25, h: 0.19, n: 3 }, { z: 0.05, w: 0.27, h: 0.2, n: 3 }, { z: 0.1, w: 0.2, h: 0.16, n: 3 }], { seg: 16, axis: 'y' }), { c: 0xcacccf });
  r.add('armor', hips, plate(fillet([[-0.075, 0.06], [0.075, 0.06], [0.085, -0.03], [0.04, -0.16], [-0.04, -0.16], [-0.085, -0.03]], 0.016, 3), 0.03, { bevel: 0.008, bevelSeg: 2 }), { p: [0, 0, -0.098], r: [0.06, 0, 0], c: TINT.white });
  r.add('armor', hips, plate(fillet([[-0.1, 0.07], [0.1, 0.07], [0.105, -0.03], [0.05, -0.12], [-0.05, -0.12], [-0.105, -0.03]], 0.016, 3), 0.026, { bevel: 0.007, bevelSeg: 2 }), { p: [0, 0, 0.1], r: [-0.06, 0, 0], c: TINT.white });
  r.add('armor', hips, loft([{ z: -0.07, w: 0.05, h: 0.16, n: 3 }, { z: 0, w: 0.075, h: 0.19, n: 3 }, { z: 0.07, w: 0.05, h: 0.16, n: 3 }], { seg: 12, axis: 'y' }), { p: [0.205, 0.035, 0], r: [0, 0, -0.16], c: TINT.white, mx: true });
  hazard(r, hips, 0.13, 0.03, { p: [0, 0.03, -0.1155], r: [0.06, Math.PI, 0] });
  r.decal(hips, 'lblC', 0.1, 0.025, { p: [0, -0.02, -0.1165], r: [0.06, Math.PI, 0] });
  // ---- waist: soft-skinned bellows and cabling between the pelvis and the chest
  const B = { to: chest, a: [0, 0.08, 0], b: [0, 0.24, 0] };
  r.add('dark', hips, cyl(0.075, 0.085, 0.2, 14), { p: [0, 0.16, 0], c: 0xa8aaae, blend: B });
  const rib = lathe([[0.082, -0.014], [0.105, -0.006], [0.105, 0.006], [0.082, 0.014]], 16);
  for (let i = 0; i < 4; i++) r.add('dark', hips, rib, { p: [0, 0.105 + i * 0.04, 0], s: [1.15, 1, 0.9], c: i % 2 ? 0x8f9296 : 0xd4d6da, blend: B });
  for (const sx of [1, -1]) cable(r, hips, [[sx * 0.11, 0.06, 0.05], [sx * 0.13, 0.16, 0.07], [sx * 0.115, 0.27, 0.06]], { rad: 0.009, blend: B });
  cable(r, hips, [[0.03, 0.06, -0.085], [0.045, 0.16, -0.1], [0.03, 0.27, -0.09]], { rad: 0.008, c: 0x8a5a2a, blend: B });
  r.piston('wL', hips, [0.1, 0.06, 0.085], chest, [0.11, 0.07, 0.1], { rc: 0.014 }); r.piston('wR', hips, [-0.1, 0.06, 0.085], chest, [-0.11, 0.07, 0.1], { rc: 0.014 });
  // ---- chest shell
  const cs = (z, w, h, y, top = 0.84) => ({ z, w, h, y, top, bot: 0.92, n: 4.4 });
  const shell = r.add('armor', chest, loft([cs(0.0, 0.25, 0.21, 0, 0.9), cs(0.04, 0.32, 0.27, 0.0), cs(0.16, 0.4, 0.33, 0.012), cs(0.3, 0.5, 0.37, 0.018), cs(0.39, 0.5, 0.35, 0.012), cs(0.445, 0.4, 0.27, 0.0), cs(0.47, 0.22, 0.17, -0.01)], { seg: 30, axis: 'y' }), { c: TINT.white });
  r.add('dark', chest, loft([{ z: -0.03, w: 0.2, h: 0.17, n: 3 }, { z: 0.03, w: 0.25, h: 0.2, n: 3 }], { seg: 14, axis: 'y' }), { c: 0xb4b6ba });
  // breastplate: raised panel with the hazard band, sternum vent and stencils
  r.add('armor', chest, plate(fillet([[-0.16, 0.0], [0.16, 0.0], [0.19, 0.1], [0.12, 0.2], [-0.12, 0.2], [-0.19, 0.1]], 0.02, 3), 0.03, { bevel: 0.009, bevelSeg: 2 }), { p: [0, 0.2, -0.186], r: [-0.07, Math.PI, 0], c: TINT.panel });
  vent(r, chest, { w: 0.11, h: 0.05, n: 4, p: [0, 0.15, -0.178], r: [0.25, 0, 0] });
  hazard(r, chest, 0.3, 0.036, { p: [0, 0.226, -0.2075], r: [-0.07, Math.PI, 0] });
  r.number(chest, { p: [-0.085, 0.325, -0.2145], r: [-0.07, Math.PI, 0], h: 0.07 });
  r.decal(chest, 'mark', 0.05, 0.05, { p: [0.1, 0.33, -0.2145], r: [-0.07, Math.PI, 0] });
  r.decal(chest, 'lblC', 0.1, 0.025, { p: [0.085, 0.275, -0.211], r: [-0.07, Math.PI, 0] });
  for (const sx of [1, -1]) r.stick(shell, 'seam', 0.4, 0.012, [sx * 2, 0.2, 0.02], [-sx, 0, 0], { roll: HP, nu: 12 });
  r.stick(shell, 'seam2', 0.36, 0.012, [0, 0.13, 2], [0, 0, -1], { nu: 10 });
  r.stick(shell, 'scuff1', 0.26, 0.26, [0.3, 0.2, -0.5], [-0.35, 0, 1], { alpha: 0.75 });
  r.stick(shell, 'scuff2', 0.22, 0.22, [-0.4, 0.1, -0.2], [1, 0.1, 0.3], { alpha: 0.7 });
  r.stick(shell, 'drip', 0.1, 0.16, [0.5, 0.24, 0.05], [-1, 0, 0], { alpha: 0.7 }); r.stick(shell, 'drip', 0.1, 0.16, [-0.5, 0.2, -0.03], [1, 0, 0], { alpha: 0.7 });
  // collar and shoulder housings
  r.add('dark', chest, ring(0.085, 0.028, 18, 8), { p: [0, 0.468, -0.01], c: 0x9c9fa4 });
  const pauldron = loft([{ z: -0.1, w: 0.17, h: 0.1, n: 4, lo: -0.035 }, { z: -0.04, w: 0.235, h: 0.16, n: 4, lo: -0.035, y: 0.008 }, { z: 0.05, w: 0.235, h: 0.15, n: 4, lo: -0.035, y: 0.004 }, { z: 0.105, w: 0.17, h: 0.09, n: 4, lo: -0.035, y: -0.006 }], { seg: 20, axis: 'x' });
  r.add('armor', chest, pauldron, { p: [0.33, 0.412, 0.0], r: [0, 0, -0.3], c: TINT.white, mx: true });
  r.add('dark', chest, cyl(0.055, 0.055, 0.1, 12), { p: [0.25, 0.36, 0], r: [0, 0, HP], c: 0xa6a8ac, mx: true });
  
  // backpack: power unit with vents, exhaust stubs, antenna
  r.add('dark', chest, rbox(0.33, 0.33, 0.15, 0.02), { p: [0, 0.25, 0.215], c: 0xbec0c4 });
  r.add('armor', chest, plate(fillet([[-0.13, -0.12], [0.13, -0.12], [0.15, 0.06], [0.1, 0.14], [-0.1, 0.14], [-0.15, 0.06]], 0.02, 3), 0.022, { bevel: 0.007, bevelSeg: 2 }), { p: [0, 0.25, 0.285], c: TINT.white });
  vent(r, chest, { w: 0.09, h: 0.1, n: 5, p: [0.172, 0.27, 0.215], r: [0, -HP, 0] }); vent(r, chest, { w: 0.09, h: 0.1, n: 5, p: [-0.172, 0.27, 0.215], r: [0, HP, 0] });
  for (const sx of [1, -1]) { r.add('joint', chest, cyl(0.022, 0.026, 0.07, 10), { p: [sx * 0.1, 0.44, 0.225], c: TINT.gun }); r.add('dark', chest, cyl(0.017, 0.017, 0.072, 8), { p: [sx * 0.1, 0.442, 0.225], c: 0x2a2b2e }); }
  r.number(chest, { p: [0, 0.285, 0.2975], h: 0.085 });
  r.decal(chest, 'logo', 0.2, 0.05, { p: [0, 0.195, 0.2975] });
  r.decal(chest, 'volt', 0.05, 0.05, { p: [-0.09, 0.345, 0.2975] });
  r.whip('aerial', chest, [-0.14, 0.41, 0.24], { len: 0.5, lean: [0.12, 0.1] });
  // ---- neck and head
  ballJoint(r, chest, { rad: 0.052, p: [0, 0.485, -0.01] });
  const neck = r.bone('neck', chest, [0, 0.485, -0.01]), head = r.bone('head', neck, [0, 0.075, 0]);
  r.add('dark', neck, cyl(0.04, 0.046, 0.09, 12), { p: [0, 0.045, 0], c: 0xb8babe });
  for (const sx of [1, -1]) cable(r, neck, [[sx * 0.045, 0.0, 0.03], [sx * 0.06, 0.05, 0.04], [sx * 0.05, 0.1, 0.03]], { rad: 0.006 });
  const hs = (z, w, h, y, top = 0.78) => ({ z, w, h, y, top, n: 4 });
  const skull = r.add('armor', head, loft([hs(-0.115, 0.1, 0.1, 0.1), hs(-0.085, 0.165, 0.16, 0.1), hs(-0.01, 0.19, 0.19, 0.102), hs(0.065, 0.18, 0.175, 0.1), hs(0.105, 0.15, 0.13, 0.102, 0.7), hs(0.122, 0.11, 0.08, 0.105, 0.7)], { seg: 24 }), { c: TINT.white });
  r.add('dark', head, loft([{ z: -0.07, w: 0.13, h: 0.07, n: 3, y: 0.012 }, { z: 0.03, w: 0.14, h: 0.075, n: 3, y: 0.01 }, { z: 0.1, w: 0.1, h: 0.06, n: 3, y: 0.02 }], { seg: 12 }), { c: 0xaeb0b4 });
  // face: a dark recessed band carrying the red sensor bar, under a brow ridge
  r.add('dark', head, rbox(0.176, 0.056, 0.05, 0.012), { p: [0, 0.098, -0.1], c: 0x3c3d41 });
  sensorBar(r, head, { w: 0.128, h: 0.018, d: 0.018, p: [0, 0.098, -0.124] });
  r.add('armor', head, plate(fillet([[-0.095, 0], [0.095, 0], [0.08, 0.05], [-0.08, 0.05]], 0.012, 2), 0.014, { bevel: 0.005 }), { p: [0, 0.134, -0.132], r: [-HP + 0.35, 0, 0], c: TINT.panel });
  r.add('armor', head, plate(fillet([[-0.07, 0], [0.07, 0], [0.05, 0.055], [-0.05, 0.055]], 0.012, 2), 0.02, { bevel: 0.006 }), { p: [0, 0.068, -0.118], r: [HP + 0.5, 0, 0], c: TINT.white });
  for (const sx of [1, -1]) {                                  // cheek sensor housings: slim dark slabs with a vent slot
    r.add('dark', head, rbox(0.022, 0.05, 0.1, 0.006), { p: [sx * 0.094, 0.085, -0.005], c: 0x9a9da2 });
    r.add('dark', head, rbox(0.006, 0.016, 0.06, 0.002), { p: [sx * 0.1055, 0.085, -0.005], c: 0x303135 });
  }
  r.add('armor', head, plate(fillet([[-0.09, 0.0], [0.07, 0.0], [0.04, 0.026], [-0.07, 0.03]], 0.008, 2), 0.022, { bevel: 0.006 }), { p: [0, 0.19, 0.0], r: [0, HP, 0], c: TINT.panel });
  r.add('joint', head, cyl(0.004, 0.006, 0.11, 6), { p: [0.085, 0.2, 0.03], r: [0.2, 0, 0], c: TINT.iron });
  r.stick(skull, 'code', 0.07, 0.0175, [0.3, 0.12, 0.01], [-1, 0, 0]); r.stick(skull, 'code', 0.07, 0.0175, [-0.3, 0.12, 0.01], [1, 0, 0]);
  r.stick(skull, 'chips', 0.09, 0.09, [0.1, 0.4, -0.02], [-0.2, -1, 0], { alpha: 0.8 });
  r.node('eye', head, [0, 0.098, -0.14]);
  // ---- arms
  const R = buildArm(r, 'R', 1), L = buildArm(r, 'L', -1);
  // right forearm: the carbine. gunR is a natural weapon frame: -Z along the barrel, +Y up when aiming
  r.add('dark', R.farm, cyl(0.04, 0.04, 0.1, 10), { p: [0, -0.06, 0], c: 0xb0b2b6 });
  const gun = r.bone('gunR', R.farm, [0, 0, 0], [-HP, 0, 0]);
  r.add('armor', gun, loft([{ z: 0.06, w: 0.09, h: 0.105, n: 4.5 }, { z: 0.11, w: 0.112, h: 0.14, n: 5 }, { z: 0.31, w: 0.112, h: 0.14, n: 5 }, { z: 0.365, w: 0.08, h: 0.095, n: 4.5 }], { seg: 16 }), { c: TINT.white });
  r.add('dark', gun, rbox(0.07, 0.05, 0.2, 0.008), { p: [0, -0.086, -0.2], c: 0xb6b8bc });                       // under-barrel power cell bay
  r.add('armor', gun, rbox(0.052, 0.07, 0.09, 0.008), { p: [0, -0.112, -0.2], r: [0.12, 0, 0], c: TINT.hazard });     // the cell itself
  r.add('dark', gun, rbox(0.03, 0.018, 0.2, 0.004), { p: [0, 0.078, -0.2], c: 0x8b8e93 });                         // top rail
  r.add('dark', gun, rbox(0.024, 0.03, 0.05, 0.005), { p: [0, 0.099, -0.26], c: 0x6b6e73 });                       // sight block
  r.add('sensor', gun, rbox(0.012, 0.012, 0.004, 0.002), { p: [0, 0.101, -0.2865] });
  r.add('dark', gun, cyl(0.034, 0.034, 0.07, 12), { p: [0, 0, -0.39], r: [HP, 0, 0], c: 0xa0a3a8 });
  r.add('dark', gun, cyl(0.021, 0.021, 0.26, 10), { p: [0, 0, -0.5], r: [HP, 0, 0], c: 0x8a8d92 });                 // barrel
  for (let i = 0; i < 4; i++) r.add('joint', gun, cyl(0.037, 0.037, 0.008, 12), { p: [0, 0, -0.45 - i * 0.026], r: [HP, 0, 0], c: TINT.iron });   // heat-sink fins
  r.add('joint', gun, lathe([[0.013, 0], [0.028, 0], [0.03, 0.012], [0.03, 0.05], [0.022, 0.058], [0.013, 0.058]], 12), { p: [0, 0, -0.575], r: [-HP, 0, 0], c: TINT.gun });   // muzzle shroud
  r.add('dark', gun, cyl(0.011, 0.011, 0.22, 6), { p: [0, -0.04, -0.47], r: [HP, 0, 0], c: 0x7a7d82 });            // capacitor rod under the barrel
  cable(r, gun, [[0.035, -0.05, -0.1], [0.06, -0.06, -0.02], [0.045, 0.0, 0.05]], { rad: 0.007 });
  hazard(r, gun, 0.1, 0.026, { p: [0.0568, 0.03, -0.25], r: [0, HP, 0] }); hazard(r, gun, 0.1, 0.026, { p: [-0.0568, 0.03, -0.25], r: [0, -HP, 0] });
  r.decal(gun, 'lblC', 0.09, 0.0225, { p: [0.0568, -0.012, -0.2], r: [0, HP, 0] }); r.decal(gun, 'arrow', 0.03, 0.03, { p: [-0.0568, -0.012, -0.17], r: [0, -HP, 0] });
  bolts(r, gun, [[0.057, 0.05, -0.13], [0.057, -0.05, -0.13], [0.057, 0.05, -0.3], [0.057, -0.05, -0.3]], { axis: 'x', rad: 0.005 });
  r.node('muzzle0', gun, [0, 0, -0.636]); flash(r, gun, 0, [0, 0, -0.645], 0.28);
  r.hit(gun, 'weapon', 0.5, { half: [0.055, 0.075, 0.16] }, { p: [0, -0.01, -0.21] });
  // left forearm and gripper
  r.add('dark', L.farm, loft([{ z: -FARM, w: 0.06, h: 0.065, n: 3 }, { z: -0.1, w: 0.075, h: 0.085, n: 3 }, { z: 0, w: 0.075, h: 0.085, n: 3 }], { seg: 12, axis: 'y' }), { c: 0xd2d4d8 });
  r.add('armor', L.farm, loft([{ z: -0.235, w: 0.085, h: 0.095, n: 3.4, x: 0.012 }, { z: -0.14, w: 0.105, h: 0.118, n: 3.4, x: 0.014 }, { z: -0.06, w: 0.095, h: 0.105, n: 3.4, x: 0.014 }], { seg: 16, axis: 'y' }), { c: TINT.white });
  hazard(r, L.farm, 0.11, 0.024, { p: [-0.0665, -0.15, 0], r: [0, -HP, HP], order: 'YXZ' });
  const hand = r.bone('handL', L.farm, [0, -FARM, 0]);
  r.add('joint', hand, cyl(0.03, 0.034, 0.03, 12), { p: [0, -0.012, 0], c: TINT.gun });
  r.add('dark', hand, rbox(0.075, 0.065, 0.05, 0.01), { p: [0, -0.055, 0], c: 0xb2b4b8 });
  for (const [x, z, a] of [[0.024, -0.016, 0.22], [-0.024, -0.016, 0.22], [0, 0.02, -0.3]]) {
    r.add('dark', hand, rbox(0.02, 0.065, 0.022, 0.005), { p: [x, -0.11, z - a * 0.03], r: [a, 0, 0], c: 0x9a9da2 });
    r.add('dark', hand, rbox(0.018, 0.05, 0.02, 0.005), { p: [x, -0.158, z + a * 0.02], r: [-a * 1.6, 0, 0], c: 0x6d7075 });
  }
  r.hit(L.farm, 'arm', 0.7, { half: [0.055, 0.2, 0.06] }, { p: [0, -0.17, 0] });
  // ---- legs
  buildLeg(r, 'L', -1); buildLeg(r, 'R', 1);
  r.piston('hL', hips, [-0.1, 0.03, 0.105], 'thighL', [0, -0.15, 0.07], { rc: 0.015 }); r.piston('hR', hips, [0.1, 0.03, 0.105], 'thighR', [0, -0.15, 0.07], { rc: 0.015 });
  sparks(r, chest, 0, [0.16, 0.3, -0.16], 0.42); sparks(r, chest, 1, [-0.12, 0.12, 0.2], 0.4); sparks(r, head, 2, [0.05, 0.12, -0.05], 0.3); sparks(r, hips, 3, [-0.12, 0.0, -0.08], 0.36);
  // ---- hitboxes and debris
  r.hit(head, 'head', 2, { r: 0.125 }, { p: [0, 0.095, 0] });
  r.hit(chest, 'body', 1, { half: [0.25, 0.24, 0.18] }, { p: [0, 0.23, 0.03] });
  r.hit(hips, 'body', 1, { half: [0.18, 0.13, 0.12] }, { p: [0, 0.0, 0] });
  r.debris('hips', hips, 'body'); r.debris('chest', chest, 'body'); r.debris('head', neck, 'head');
  r.debris('armR', R.uarm, 'arm'); r.debris('gun', R.farm, 'weapon'); r.debris('armL', L.uarm, 'arm'); r.debris('farmL', L.farm, 'arm');
  return r.build({ height: 1.95, radius: 0.42, glow: 0.5, unitBase: 5, unitStep: 13, shield: { radii: [0.8, 1.12, 0.8], center: [0, 1.0, 0] } });
}

class Custodian extends Robot {
  constructor(G, bp, lib, opts) {
    super('trooper', G, bp, lib, opts);
    const b = this.bones;
    this.legs = [['L', -1], ['R', 1]].map(([n, sx]) => ({ hip: b['hip' + n], thigh: b['thigh' + n], shin: b['shin' + n], foot: b['foot' + n], hx: sx * LEG.hip[0], hy: LEG.hip[1], hz: LEG.hip[2], l1: LEG.l1, l2: LEG.l2, bend: LEG.bend, af: LEG.af, au: LEG.au, heel: LEG.heel, toe: LEG.toe, sx }));
    this.walker = new Walker([{ x: -FOOT_X, z: FOOT_Z, off: 0 }, { x: FOOT_X, z: FOOT_Z, off: 0.5 }]);
    this.drop = 0; this.wy = 0; this.wp = 0; this.hy = 0; this.hp = 0; this.reach = 0; this.trimY = 0; this.trimP = 0;
  }

  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun, sp = this.speed, w = this.walker, cv = this.cover;
    const run = smooth(2.6, 4.2, sp), mv = smooth(0.1, 0.9, sp), live = pw * (1 - st), slump = Math.max(st * 0.6, 1 - pw);
    const duty = lerp(0.62, 0.36, run), stride = 0.48 + 0.34 * sp;
    w.update(dt, this, { duty, stride, lift: lerp(0.05 + 0.03 * mv, 0.2, run), settle: 1.7, tol: 0.09, maxErr: 0.4 });
    const ph = (w.phi - duty * 0.5) * Math.PI * 2, s1 = Math.sin(ph), c2 = Math.cos(ph * 2);
    // pelvis: drops for cover and when slumped, rides the gait (up over the stance leg when walking)
    this.drop = damp(this.drop, cv * 0.4 + slump * 0.13 + mv * 0.04 + run * 0.075 + this.engage * 0.02 * (1 - cv), 6, dt);
    const bob = c2 * 0.016 * mv * (1 - 2 * run), lean = mv * 0.035 + run * 0.2 + clamp(this.accel * 0.006, -0.1, 0.16) + cv * 0.16 + slump * 0.1;
    const twitch = st * Math.sin(t * 43) * 0.01;
    b.hips.position.set(-Math.cos(ph) * 0.022 * mv * (1 - run) + this.fl.x.x * 0.07, HIP_Y - this.drop + bob + twitch + Math.sin(t * 1.1) * 0.003 * live, cv * 0.1 + slump * 0.03 + this.fl.z.x * 0.07 + this.kick.x * 0.006);
    b.hips.rotation.set(lean * 0.45 - this.fl.z.x * 0.2, s1 * 0.09 * mv + this.fl.yaw.x * 0.15, Math.cos(ph) * 0.03 * mv - this.fl.x.x * 0.25 + clamp(this.turn * sp * 0.012, -0.12, 0.12), 'YXZ');
    upd(b.hips);
    // legs on world-planted targets, heel strike and toe-off from the stance phase
    let reach = 0;
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], wl = w.legs[i];
      _v.copy(wl.local); toParentSpace(this, L.hip, _v);
      let fp;
      if (wl.swing) { const s = wl.s; fp = (-0.4 * (1 - smooth(0, 0.35, s)) + Math.sin(Math.PI * s) * lerp(-0.5, 0.4, s) + 0.22 * smooth(0.7, 1, s)) * mv; }
      else { const q = wl.p / duty; fp = (0.22 * (1 - smooth(0, 0.14, q)) - 0.4 * smooth(0.72, 1, q)) * mv * w.moving; }
      const ik = poseLeg(L, _v.x, _v.y, _v.z, fp - b.hips.rotation.x, wl.twist - b.hips.rotation.y); wl.reach = ik.reach; if (ik.reach > reach) reach = ik.reach;
    }
    this.reach = reach;
    // aim: the waist twists up to 70 degrees, the head leads, the weapon arm does the rest
    let yawT = 0, pitT = 0;
    if (this.hasAim) { const ax = this.aimL.x, ay = this.aimL.y - (HIP_Y - this.drop + 0.58), az = this.aimL.z; yawT = Math.atan2(-ax, -az); pitT = clamp(Math.atan2(ay, Math.hypot(ax, az)), -0.9, 0.9); }
    const rate = (2.5 + this.alert * 4) * live, trk = this.track;
    this.wy = turnTo(this.wy, clamp(yawT, -1.22, 1.22) * (this.hasAim ? 1 : 0), rate, 7, dt);
    this.wp = turnTo(this.wp, this.hasAim ? pitT : 0, rate, 7, dt);
    const scan = this.hasAim ? 0 : Math.sin(t * 0.7) * 0.65 * (1 - this.alert * 0.4) * (1 - mv * 0.5) + this.turn * 0.2;
    this.hy = turnTo(this.hy, this.hasAim ? clamp(yawT - this.wy, -0.9, 0.9) + this.wy * 0.25 : scan, (4 + this.alert * 5) * live, 9, dt);
    this.hp = turnTo(this.hp, this.hasAim ? pitT * 0.6 : Math.sin(t * 0.45 + 2) * 0.08 - 0.04, (4 + this.alert * 5) * live, 9, dt);
    const stj = st * Math.sin(t * 17) * 0.05, hang = 1 - live;
    b.waist.rotation.set(lean * 0.35 + this.wp * 0.12 + slump * 0.2 + stj, this.wy * 0.75 - s1 * 0.15 * mv, st * Math.sin(t * 3.1) * 0.05, 'YXZ');
    b.chest.rotation.set(lean * 0.2 + this.wp * 0.1 + slump * 0.22 - this.kick.x * 0.02, this.wy * 0.25 - s1 * 0.06 * mv, 0, 'YXZ');
    const tilt = lean + this.wp * 0.22 + slump * 0.42;                 // how far the chest is pitched forward overall
    b.neck.rotation.set(this.hp * 0.5 - tilt * 0.6 + hang * 0.3 + cv * 0.1, this.hy * 0.5 + st * Math.sin(t * 21) * 0.07, 0, 'YXZ');
    b.head.rotation.set(this.hp * 0.5 + hang * 0.35, this.hy * 0.5, -this.hy * 0.06 + st * Math.sin(t * 27) * 0.08, 'YXZ');
    // weapon arm: low-ready when calm, levelled along the aim line when tracking, upright when hiding in cover
    const up = cv * (1 - trk), ready = Math.max(trk, this.engage * 0.55) * (1 - up) * live, sw = s1 * mv * (1 - run * 0.3);
    const elev = this.wp * 0.78 - tilt * 0.9;                           // what the arm still has to add to the torso pitch
    let A = lerp(0.1 - sw * 0.22, 0.42 + elev * 0.35, ready), Bf = lerp(0.42 + run * 0.7, HP + elev - (0.42 + elev * 0.35), ready);
    A = lerp(A, -0.25, up); Bf = lerp(Bf, 2.25, up);
    A = lerp(A, 0.06, hang); Bf = lerp(Bf, 0.12, hang);
    const rc = this.rc[0].x;
    // closed loop on the bore: whatever the joints above leave over is trimmed out at the shoulder and elbow
    if (this.hasAim && trk > 0.6 && up < 0.2) {
      this.aimMiss(this.muzzles[0], _miss);
      this.trimY = clamp(this.trimY + clamp(_miss.yaw, -0.3, 0.3) * Math.min(1, 9 * dt), -0.5, 0.5);
      this.trimP = clamp(this.trimP + clamp(_miss.pitch, -0.3, 0.3) * Math.min(1, 9 * dt), -0.5, 0.5);
    } else { this.trimY = damp(this.trimY, 0, 5, dt); this.trimP = damp(this.trimP, 0, 5, dt); }
    b.uarmR.rotation.set(A - rc * 0.035, (yawT - this.wy) * 0.6 * trk * (this.hasAim ? 1 : 0) + this.trimY, 0.1 + ready * 0.06 + hang * 0.04, 'YXZ');
    b.farmR.rotation.set(Bf + this.trimP + rc * 0.02, 0, 0);
    b.gunR.position.y = rc * 0.028;
    // off arm: swings against the legs, braces across the body when engaged
    const A2 = lerp(lerp(0.05 + sw * 0.45, 0.55, ready * 0.8), 0.05, hang), B2 = lerp(lerp(0.3 + run * 0.9 + Math.max(0, sw) * 0.3, 1.25, ready * 0.8), 0.1, hang);
    b.uarmL.rotation.set(A2 + cv * 0.25, 0, -0.1 - ready * 0.1, 'YXZ');
    b.farmL.rotation.set(B2 + cv * 0.5, 0, ready * 0.45);
    b.handL.rotation.set(0.15 + st * Math.sin(t * 31) * 0.2, 0, 0);
  }
}

export default { build, create: (G, bp, lib, opts) => new Custodian(G, bp, lib, opts) };
