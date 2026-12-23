// CA-H4 "Hound": fast pursuit quadruped. Armoured chest and rump over an exposed, flexing spine; digitigrade
// hind legs; a wedge head with a red visor and a shock-prod jaw that snaps. Trots below ~4.5 m/s, gallops
// above it. Feet are planted in the world by the Walker, so they do not slide.
// Root = ground under the body centre, forward = -Z.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { Robot, clamp, damp, lerp, smooth, turnTo, upd } from './base.js';
import { Walker, poseLeg, toParentSpace } from './gait.js';
import { loft, lathe, cyl, rbox, plate, fillet, quad, revolve } from './geo.js';
import { drum, ballJoint, bolts, sensorBar, vent, cable, hazard, sparks, TINT } from './parts.js';
import { REG } from './textures.js';

const HP = Math.PI / 2, _v = new THREE.Vector3();
const BODY_Y = 0.64, OUT = 0.052;
// leg tables: hip position (right side, in the chest / pelvis frame), segment lengths, knee direction, foot geometry
const FRONT = { hip: [0.165, -0.03, -0.31], l1: 0.32, l2: 0.32, bend: 1, au: 0.085, af: -0.035, heel: -0.02, toe: 0.03, rear: false };
const REAR = { hip: [0.155, -0.02, 0.33], l1: 0.31, l2: 0.29, bend: -1, au: 0.17, af: -0.075, heel: -0.02, toe: 0.03, rear: true };
const LEGS = [['FL', FRONT, -1, 'chest'], ['FR', FRONT, 1, 'chest'], ['RL', REAR, -1, 'pelvis'], ['RR', REAR, 1, 'pelvis']];
const NEUTRAL = { FL: [-0.215, -0.39], FR: [0.215, -0.39], RL: [-0.205, 0.37], RR: [0.205, 0.37] };

function buildLeg(r, name, L, sx, parent) {
  const S = { side: sx }, off = 0, inb = -OUT;                            // the limb hangs outboard of the hip actuator
  const hip = r.bone('hip' + name, parent, [sx * (L.hip[0] + OUT), L.hip[1], L.hip[2]]);
  const thigh = r.bone('thigh' + name, hip), shin = r.bone('shin' + name, thigh, [0, -L.l1, 0]), foot = r.bone('foot' + name, shin, [0, -L.l2, 0]);
  // hip: abduction actuator along the body axis
  r.add('dark', hip, cyl(0.05, 0.05, 0.12, 14), { r: [HP, 0, 0], p: [inb, 0, 0], c: 0xd0d2d6, ...S });
  r.add('joint', hip, cyl(0.032, 0.032, 0.14, 10), { r: [HP, 0, 0], p: [inb, 0, 0], c: TINT.gun, ...S });
  drum(r, thigh, { rad: 0.058, w: 0.075, p: [off, 0, 0], ...S });
  // thigh: dark structural link with a white outer guard
  r.add('dark', thigh, loft([{ z: -L.l1, w: 0.05, h: 0.07, n: 3 }, { z: -L.l1 * 0.5, w: 0.055, h: 0.085, n: 3 }, { z: 0, w: 0.06, h: 0.1, n: 3 }], { seg: 12, axis: 'y' }), { p: [off, 0, 0], c: 0xd8dade, ...S });
  const k = L.rear ? 1 : -1;                                              // which way the guard sweeps
  const guard = plate(fillet([[-0.075, 0.07], [0.07, 0.075], [0.085, 0.0], [0.05, -L.l1 * 0.72], [0.0, -L.l1 - 0.02], [-0.045, -L.l1 * 0.8], [-0.085, -0.02]], 0.022, 3), 0.024, { bevel: 0.007, bevelSeg: 2 });
  r.add('armor', thigh, guard, { p: [off + 0.045, 0, 0], r: [0, -HP * k, 0], s: [1, 1, 1], c: TINT.white, ...S });
  r.add('armor', thigh, plate(fillet([[-0.04, 0.03], [0.04, 0.034], [0.046, -0.06], [0.012, -L.l1 * 0.6], [-0.03, -0.09]], 0.012, 2), 0.012, { bevel: 0.004 }), { p: [off + 0.062, -0.01, 0], r: [0, -HP * k, 0], c: TINT.panel, ...S });
  bolts(r, thigh, [[off + 0.07, 0.02, 0.025], [off + 0.07, 0.02, -0.025], [off + 0.07, -0.055, 0.03 * k]], { axis: 'x', rad: 0.006, ...S });
  // knee and shin
  drum(r, shin, { rad: 0.044, w: 0.07, p: [off, 0, 0], bolts: 4, ...S });
  r.add('dark', shin, loft([{ z: -L.l2, w: 0.046, h: 0.052, n: 3 }, { z: -L.l2 * 0.5, w: 0.05, h: 0.068, n: 3 }, { z: 0, w: 0.054, h: 0.078, n: 3 }], { seg: 12, axis: 'y' }), { p: [off, 0, 0], c: 0xd0d2d6, ...S });
  r.add('armor', shin, plate(fillet([[-0.03, -0.03], [0.03, -0.03], [0.034, -L.l2 * 0.55], [0.015, -L.l2 * 0.92], [-0.015, -L.l2 * 0.92], [-0.034, -L.l2 * 0.55]], 0.012, 2), 0.022, { bevel: 0.006, bevelSeg: 2 }), { p: [off, 0, -0.03], c: TINT.white, ...S });
  // piston across the inside of the knee
  const zi = -0.05 * L.bend;
  r.piston('pk' + name, thigh, [sx * off, -L.l1 * 0.3, zi], shin, [sx * off, -L.l2 * 0.34, zi * 0.9], { rc: 0.014 });
  cable(r, thigh, [[off - 0.02, -0.03, -zi * 0.8], [off - 0.028, -L.l1 * 0.5, -zi], [off - 0.02, -L.l1 + 0.02, -zi * 0.8]], { rad: 0.006, ...S });
  // ankle and foot: a solid pastern link from the ankle down to a rubber pad under the contact point
  drum(r, foot, { rad: 0.032, w: 0.066, p: [off, 0, 0], bolts: 0, ...S });
  const fwd = -L.af, bot = -L.au + 0.036;
  r.add('dark', foot, loft([{ z: bot, w: 0.058, h: 0.07, n: 3, y: fwd }, { z: bot * 0.5, w: 0.046, h: 0.05, n: 3, y: fwd * 0.6 }, { z: 0.012, w: 0.05, h: 0.056, n: 3, y: 0 }], { seg: 12, axis: 'y' }), { p: [off, 0, 0], c: 0xd0d2d6, ...S });
  r.add('armor', foot, plate(fillet([[-0.026, 0.0], [0.026, 0.0], [0.03, bot * 0.55], [0.022, bot - 0.004], [-0.022, bot - 0.004], [-0.03, bot * 0.55]], 0.008, 2), 0.012, { bevel: 0.004 }), { p: [off, 0.0, L.af * 0.5 - 0.034], r: [Math.atan2(fwd, -bot) * -1, 0, 0], c: TINT.white, ...S });
  r.add('joint', foot, cyl(0.04, 0.046, 0.014, 14), { p: [off, -L.au + 0.043, L.af], c: TINT.gun, ...S });
  r.add('dark', foot, lathe([[0, 0.0], [0.04, 0.0], [0.052, 0.012], [0.05, 0.03], [0.036, 0.04], [0, 0.04]], 14), { p: [off, -L.au, L.af], c: 0x74767a, ...S });
  r.hit(thigh, 'leg', 0.7, { half: [0.06, L.l1 / 2 + 0.03, 0.08] }, { p: [0, -L.l1 / 2, 0] });
  r.hit(shin, 'leg', 0.7, { half: [0.045, L.l2 / 2 + 0.06, 0.05] }, { p: [0, -L.l2 / 2 - 0.04, 0] });
  return { hip, thigh, shin, foot };
}

function build(lib) {
  const r = new Rig(lib);
  r.grime = { y0: 0, y1: 0.55, k: 0.74 };
  r.bone('body', null, [0, BODY_Y, 0]);
  const chest = r.bone('chest', 'body', [0, 0, -0.02]), pelvis = r.bone('pelvis', 'body', [0, 0, 0.06]);
  // ---- chest: deep armoured shell, dark underframe, shoulder housings
  const cs = (z, w, h, y, top = 0.8, n = 3.6) => ({ z, w, h, y, top, n, bot: 0.74 });
  r.add('armor', chest, loft([cs(-0.02, 0.2, 0.15, 0.035), cs(0.03, 0.27, 0.215, 0.035), cs(0.2, 0.33, 0.25, 0.03), cs(0.36, 0.3, 0.235, 0.025), cs(0.45, 0.2, 0.17, 0.03), cs(0.475, 0.13, 0.1, 0.035)], { seg: 26 }), { c: TINT.white });
  r.add('dark', chest, loft([{ z: -0.03, w: 0.15, h: 0.12, n: 3, y: -0.07 }, { z: 0.2, w: 0.2, h: 0.15, n: 3, y: -0.085 }, { z: 0.44, w: 0.13, h: 0.1, n: 3, y: -0.06 }], { seg: 14 }), { c: 0xc8cace });
  // spine cover plates along the back (layered, with gaps)
  for (const [z, w, l] of [[-0.39, 0.1, 0.07], [-0.3, 0.14, 0.09], [-0.19, 0.15, 0.1], [-0.075, 0.13, 0.1]])
    r.add('armor', chest, plate(fillet([[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2 + 0.012, l / 2 - 0.01], [-w / 2 - 0.012, l / 2 - 0.01]], 0.012, 2), 0.014, { bevel: 0.005, bevelSeg: 2 }), { p: [0, 0.156, z], r: [-HP - 0.03, 0, 0], c: TINT.panel });
  // shoulder housings over the front hips
  const pauldron = loft([{ z: -0.12, w: 0.07, h: 0.12, n: 2.8 }, { z: -0.06, w: 0.11, h: 0.19, n: 2.8 }, { z: 0.05, w: 0.115, h: 0.2, n: 2.8 }, { z: 0.12, w: 0.07, h: 0.13, n: 2.8 }], { seg: 16, axis: 'z' });
  r.add('armor', chest, pauldron, { p: [0.165, 0.03, -0.31], c: TINT.white, mx: true });
  hazard(r, chest, 0.2, 0.035, { p: [0.2255, 0.085, -0.3], r: [0, HP, 0.05] }); hazard(r, chest, 0.2, 0.035, { p: [-0.2255, 0.085, -0.3], r: [0, -HP, -0.05] });
  r.number(chest, { p: [0.1672, 0.045, -0.115], r: [0, HP, 0], h: 0.085 });
  r.number(chest, { p: [-0.1672, 0.045, -0.115], r: [0, -HP, 0], h: 0.085 });
  r.decal(chest, 'logo', 0.15, 0.0375, { p: [0.168, -0.03, -0.12], r: [0, HP, 0] }); r.decal(chest, 'logo', 0.15, 0.0375, { p: [-0.168, -0.03, -0.12], r: [0, -HP, 0] });
  // power pack saddle between the shoulders: dark block, vents, grab handle
  r.add('dark', chest, rbox(0.17, 0.05, 0.2, 0.012), { p: [0, 0.172, -0.2], c: 0xc0c2c6 });
  vent(r, chest, { w: 0.13, h: 0.07, n: 5, p: [0, 0.199, -0.2], r: [HP, 0, 0] });
  r.add('joint', chest, revolve([[0.045, -0.005], [0.055, -0.005], [0.055, 0.005], [0.045, 0.005]], { seg: 10, a0: -HP, a1: HP }), { p: [0, 0.2, -0.085], r: [0, 0, HP], order: 'ZYX', c: TINT.gun });
  r.decal(chest, 'volt', 0.07, 0.07, { p: [0.0865, 0.172, -0.2], r: [0, HP, 0] });
  r.decal(chest, 'scuff2', 0.2, 0.2, { p: [0.158, 0.03, -0.26], r: [0, HP, 0.4], alpha: 0.7 }); r.decal(chest, 'scuff1', 0.22, 0.22, { p: [-0.155, 0.0, -0.2], r: [0, -HP, 1.9], alpha: 0.8 });
  r.decal(chest, 'chips', 0.1, 0.1, { p: [0.12, 0.09, -0.455], r: [0.1, 2.6, 0], alpha: 0.9 });
  // ---- waist: exposed spine. Soft-skinned between chest and pelvis so it really bends
  const B = { to: pelvis, a: [0, 0, 0.0], b: [0, 0, 0.16] };
  const rib = lathe([[0.05, -0.012], [0.062, -0.006], [0.062, 0.006], [0.05, 0.012]], 14);
  r.add('dark', chest, cyl(0.045, 0.045, 0.22, 12), { p: [0, 0.03, 0.08], r: [HP, 0, 0], c: 0xb0b2b6, blend: B });
  for (let i = 0; i < 5; i++) r.add('dark', chest, rib, { p: [0, 0.03, 0.005 + i * 0.037], r: [HP, 0, 0], c: i % 2 ? 0x8a8c90 : 0xd6d8dc, blend: B });
  cable(r, chest, [[0.07, 0.09, -0.04], [0.085, 0.1, 0.07], [0.07, 0.085, 0.19]], { rad: 0.009, blend: B }); cable(r, chest, [[-0.07, 0.09, -0.04], [-0.085, 0.1, 0.07], [-0.07, 0.085, 0.19]], { rad: 0.009, blend: B });
  cable(r, chest, [[0.03, -0.05, -0.03], [0.0, -0.075, 0.07], [0.03, -0.05, 0.19]], { rad: 0.011, c: 0x8a5a2a, blend: B });
  r.piston('spL', chest, [0.1, 0.0, -0.05], pelvis, [0.095, 0.0, 0.13], { rc: 0.016 }); r.piston('spR', chest, [-0.1, 0.0, -0.05], pelvis, [-0.095, 0.0, 0.13], { rc: 0.016 });
  // ---- pelvis: rump shell with a hazard band
  r.add('armor', pelvis, loft([cs(-0.5, 0.11, 0.09, 0.02), cs(-0.47, 0.19, 0.15, 0.02), cs(-0.36, 0.27, 0.2, 0.02), cs(-0.2, 0.28, 0.2, 0.025), cs(-0.12, 0.22, 0.16, 0.03)], { seg: 24 }), { c: TINT.white });
  r.add('dark', pelvis, loft([{ z: -0.46, w: 0.12, h: 0.1, n: 3, y: -0.06 }, { z: -0.3, w: 0.17, h: 0.12, n: 3, y: -0.07 }, { z: -0.12, w: 0.13, h: 0.1, n: 3, y: -0.05 }], { seg: 14 }), { c: 0xc8cace });
  r.add('armor', pelvis, pauldron, { p: [0.155, 0.02, 0.33], s: [0.9, 0.88, 0.9], c: TINT.white, mx: true });
  r.add('armor', pelvis, plate(fillet([[-0.08, -0.07], [0.08, -0.07], [0.095, 0.06], [-0.095, 0.06]], 0.014, 2), 0.014, { bevel: 0.005, bevelSeg: 2 }), { p: [0, 0.126, 0.3], r: [-HP + 0.02, 0, 0], c: TINT.hazard });
  hazard(r, pelvis, 0.17, 0.11, { p: [0, 0.1345, 0.3], r: [-HP + 0.02, 0, 0] });
  r.decal(pelvis, 'lblH', 0.14, 0.035, { p: [0.1415, 0.045, 0.27], r: [0, HP, 0] }); r.decal(pelvis, 'lblH', 0.14, 0.035, { p: [-0.1415, 0.045, 0.27], r: [0, -HP, 0] });
  r.decal(pelvis, 'drip', 0.09, 0.12, { p: [0.142, 0.01, 0.4], r: [0, HP, 0], alpha: 0.8 }); r.decal(pelvis, 'drip', 0.09, 0.12, { p: [-0.142, 0.01, 0.2], r: [0, -HP, 0], alpha: 0.8 });
  r.add('sensor', pelvis, rbox(0.05, 0.012, 0.008, 0.003), { p: [0, 0.03, 0.506] });                       // tail lamp
  r.whip('tail', pelvis, [0, 0.11, 0.44], { len: 0.42, lean: [0.75, 0], r0: 0.0055 });
  // ---- neck and head
  ballJoint(r, chest, { rad: 0.05, p: [0, 0.075, -0.46] });
  const neck = r.bone('neck', chest, [0, 0.075, -0.46]);
  r.add('dark', neck, loft([{ z: 0.0, w: 0.085, h: 0.085, n: 2.6 }, { z: 0.16, w: 0.07, h: 0.075, n: 2.6 }], { seg: 12 }), { p: [0, 0.01, 0], r: [0.3, 0, 0], c: 0xc4c6ca });
  cable(r, neck, [[0.04, 0.0, 0.0], [0.05, 0.03, -0.08], [0.035, 0.06, -0.15]], { rad: 0.007 }); cable(r, neck, [[-0.04, 0.0, 0.0], [-0.05, 0.03, -0.08], [-0.035, 0.06, -0.15]], { rad: 0.007 });
  const head = r.bone('head', neck, [0, 0.055, -0.165]);
  drum(r, head, { rad: 0.034, w: 0.1, bolts: 0 });
  const hs = (z, w, h, y, top = 0.7) => ({ z, w, h, y, top, n: 3.4, lo: -0.012 });
  r.add('armor', head, loft([hs(-0.07, 0.11, 0.1, 0.012), hs(-0.03, 0.155, 0.14, 0.012), hs(0.07, 0.15, 0.13, 0.012), hs(0.17, 0.118, 0.094, 0.012, 0.62), hs(0.245, 0.085, 0.052, 0.012, 0.6), hs(0.262, 0.06, 0.03, 0.012)], { seg: 22 }), { c: TINT.white });
  r.add('dark', head, loft([{ z: -0.05, w: 0.11, h: 0.05, n: 3, y: -0.02 }, { z: 0.08, w: 0.12, h: 0.05, n: 3, y: -0.02 }, { z: 0.24, w: 0.07, h: 0.03, n: 3, y: -0.012 }], { seg: 12 }), { c: 0xb8babe });
  // brow visor: the single red sensor bar, recessed under an armoured brow
  r.add('armor', head, plate(fillet([[-0.085, 0], [0.085, 0], [0.07, 0.05], [-0.07, 0.05]], 0.012, 2), 0.012, { bevel: 0.004 }), { p: [0, 0.074, -0.118], r: [-HP + 0.5, 0, 0], c: TINT.panel });
  sensorBar(r, head, { w: 0.108, h: 0.014, d: 0.016, p: [0, 0.047, -0.171], r: [-0.42, 0, 0] });
  for (const sx of [1, -1]) {                                                                                // swept "ears": sensor fins
    r.add('armor', head, plate(fillet([[0, 0], [0.055, 0.0], [0.15, 0.05], [0.135, 0.066], [0.0, 0.032]], 0.008, 2), 0.012, { bevel: 0.004 }), { p: [0.064, 0.05, -0.005], r: [0, -HP + 0.2, 0.1], c: TINT.white, side: sx });
    r.add('joint', head, cyl(0.007, 0.01, 0.05, 6), { p: [0.064, -0.006, -0.225], r: [-HP - 0.12, 0, 0], c: TINT.brass, side: sx });       // upper electrodes
    r.add('dark', head, cyl(0.0125, 0.0125, 0.02, 8), { p: [0.064, -0.004, -0.2], r: [-HP - 0.12, 0, 0], c: 0x6a6d72, side: sx });
  }
  r.decal(head, 'red', 0.07, 0.008, { p: [0, 0.0825, -0.02], r: [-HP, 0, 0] });
  r.decal(head, 'warn', 0.035, 0.035, { p: [0.0768, 0.03, 0.01], r: [0, HP, 0] }); r.decal(head, 'warn', 0.035, 0.035, { p: [-0.0768, 0.03, 0.01], r: [0, -HP, 0] });
  // jaw: hinged at the back of the skull, carrying the lower electrodes
  const jaw = r.bone('jaw', head, [0, -0.02, 0.02]);
  r.add('dark', jaw, loft([{ z: -0.02, w: 0.1, h: 0.035, n: 3 }, { z: 0.1, w: 0.1, h: 0.04, n: 3 }, { z: 0.22, w: 0.07, h: 0.028, n: 3 }], { seg: 12 }), { p: [0, -0.022, 0], c: 0xc2c4c8 });
  r.add('armor', jaw, plate(fillet([[-0.04, -0.09], [0.04, -0.09], [0.05, 0.08], [-0.05, 0.08]], 0.012, 2), 0.01, { bevel: 0.003 }), { p: [0, -0.044, -0.11], r: [HP, 0, 0], c: TINT.panel });
  for (const sx of [1, -1]) r.add('joint', jaw, cyl(0.007, 0.01, 0.05, 6), { p: [sx * 0.04, -0.016, -0.235], r: [-HP + 0.12, 0, 0], c: TINT.brass });
  const arc = r.fx('arc', head, [0, -0.02, -0.25]);
  r.add('overlay', arc, quad(REG.arcA, 0.16, 0.1), {}); r.add('overlay', arc, quad(REG.arcB, 0.16, 0.1), { r: [HP, 0, 0] }); r.add('overlay', arc, quad(REG.spark, 0.12, 0.12), { r: [0, HP, 0] });
  r.node('eye', head, [0, 0.047, -0.185]); r.node('muzzle0', head, [0, -0.02, -0.27]);
  // ---- legs
  const legs = LEGS.map(([name, L, sx, parent]) => buildLeg(r, name, L, sx, parent));
  r.piston('phL', pelvis, [0.125, 0.085, 0.2], 'thighRL', [0, -0.13, 0.03], { rc: 0.015 }); r.piston('phR', pelvis, [-0.125, 0.085, 0.2], 'thighRR', [0, -0.13, 0.03], { rc: 0.015 });
  sparks(r, chest, 0, [0.12, 0.12, -0.2], 0.4); sparks(r, pelvis, 1, [-0.1, 0.1, 0.3], 0.36); sparks(r, head, 2, [0, 0.06, -0.05], 0.3); sparks(r, chest, 3, [0, -0.04, 0.1], 0.34);
  // ---- hitboxes and debris
  r.hit(chest, 'body', 1, { half: [0.17, 0.14, 0.26] }, { p: [0, 0.03, -0.21] });
  r.hit(pelvis, 'body', 1, { half: [0.15, 0.12, 0.2] }, { p: [0, 0.02, 0.3] });
  r.hit(chest, 'body', 1, { r: 0.09 }, { p: [0, 0.03, 0.09] });
  r.hit(head, 'head', 2, { r: 0.105 }, { p: [0, 0.02, -0.08] });
  r.debris('chest', chest, 'body'); r.debris('pelvis', pelvis, 'body'); r.debris('head', neck, 'head');
  for (const [name] of LEGS) { r.debris('leg' + name, 'hip' + name, 'leg'); r.debris('shin' + name, 'shin' + name, 'leg'); }
  return r.build({ height: 0.95, radius: 0.5, glow: 0.42, unitBase: 2, unitStep: 19, shield: { radii: [0.75, 0.72, 1.05], center: [0, 0.55, -0.05] } });
}

const TROT = { FL: 0, FR: 0.5, RL: 0.5, RR: 0 }, GALLOP = { RL: 0, RR: 0.12, FR: 0.52, FL: 0.66 };

class Hound extends Robot {
  constructor(G, bp, lib, opts) {
    super('hound', G, bp, lib, opts);
    const b = this.bones;
    this.legs = LEGS.map(([name, L, sx]) => ({ name, hip: b['hip' + name], thigh: b['thigh' + name], shin: b['shin' + name], foot: b['foot' + name], hx: sx * (L.hip[0] + OUT), hy: L.hip[1], hz: L.hip[2], l1: L.l1, l2: L.l2, bend: L.bend, af: L.af, au: L.au, heel: L.heel, toe: L.toe, rear: L.rear, sx }));
    this.walker = new Walker(LEGS.map(([name]) => ({ x: NEUTRAL[name][0], z: NEUTRAL[name][1], off: TROT[name] })));
    this.ny = 0; this.np = 0; this.drop = 0; this.snap = 0; this.jaw = 0.12; this.gal = 0; this.lean = 0; this.reach = 0;
  }
  /** The Hound has no gun: recoil() is its strike. The head lunges and the shock jaw snaps shut. */
  recoil() { this.snap = 0.34; this.kick.v += 4; return this.muzzles[0]; }

  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun, sp = this.speed, w = this.walker;
    const g = (this.gal = damp(this.gal, smooth(4.2, 5.8, sp), 6, dt)), mv = smooth(0.1, 1.2, sp);
    const duty = lerp(lerp(0.64, 0.44, smooth(0.3, 4.2, sp)), 0.2, g), stride = lerp(0.42 + 0.25 * Math.min(sp, 4.4), 0.95 + 0.125 * sp, g);
    for (let i = 0; i < 4; i++) w.legs[i].off = lerp(TROT[LEGS[i][0]], GALLOP[LEGS[i][0]], g);
    w.update(dt, this, { duty, stride, lift: lerp(0.06 + 0.022 * sp, 0.13, g), settle: 2.2, tol: 0.06, maxErr: lerp(0.3, 0.36, g), carry: lerp(1, 0.6, g) });
    const ph = w.phi * Math.PI * 2;
    // body: slump when stunned or off, lower when hunting, bob and pitch with the gait
    const slump = Math.max(st * 0.55, 1 - pw);
    this.drop = damp(this.drop, slump * 0.36 + this.engage * 0.035 * (1 - mv * 0.5) + g * 0.045 + smooth(1, 4, sp) * 0.04, 7, dt);
    const bob = (Math.cos(ph * 2) * -0.012 * (1 - g) + Math.sin(ph + 0.9) * 0.028 * g) * mv;
    const pitch = Math.sin(ph + 2.2) * 0.07 * g * mv - this.accel * 0.006 - this.engage * 0.03 + this.fl.z.x * 0.35 + slump * 0.08;
    this.lean = damp(this.lean, clamp(this.turn * sp * 0.035, -0.3, 0.3), 6, dt);
    const sway = Math.sin(ph) * 0.02 * (1 - g) * mv, twitch = st * Math.sin(t * 41) * 0.012;
    b.body.position.set(this.fl.x.x * 0.06 + sway * 0.5, BODY_Y - this.drop + bob + twitch + Math.sin(t * 1.3) * 0.004 * pw, this.fl.z.x * 0.06 - this.kick.x * 0.01);
    b.body.rotation.set(pitch, this.fl.yaw.x * 0.2 + Math.sin(ph) * 0.03 * (1 - g) * mv, this.lean - this.fl.x.x * 0.35 + sway + st * Math.sin(t * 3.7) * 0.06);
    const flex = Math.sin(ph + 0.55) * 0.12 * g * mv, bendY = clamp(this.turn * 0.09, -0.2, 0.2) * (1 - slump);
    b.chest.rotation.set(flex + slump * 0.06, bendY, 0); b.pelvis.rotation.set(-flex - slump * 0.05, -bendY, 0);
    upd(b.body); upd(b.chest); upd(b.pelvis);
    // legs: world-locked targets from the walker; the paws splay as the body slumps
    let reach = 0;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], wl = w.legs[i];
      _v.copy(wl.local); _v.x += L.sx * slump * 0.07; _v.z += (L.rear ? 1 : -1) * slump * 0.05;
      if (!L.rear) _v.y *= 1 + 0.9 * g;                                   // forelegs fold up under the chest at the gallop
      toParentSpace(this, L.hip, _v);
      const s = wl.swing ? wl.s : 0, fp = wl.swing ? Math.sin(Math.PI * s) * lerp(-0.6, 0.35, s) * (0.5 + 0.5 * g) : 0;
      // the body's own pitch is taken back out so the pads stay level with the ground
      const ik = poseLeg(L, _v.x, _v.y, _v.z, fp - b.body.rotation.x - (L.rear ? b.pelvis.rotation.x : b.chest.rotation.x));
      wl.reach = ik.reach; if (ik.reach > reach) reach = ik.reach;
    }
    this.reach = reach;
    // head: look where it is going, or at the target; hang when stunned or off
    const live = pw * (1 - st);
    let ny, np;
    if (this.hasAim) { const ax = this.aimL.x, ay = this.aimL.y - (BODY_Y + 0.12 - this.drop), az = this.aimL.z + 0.5; ny = Math.atan2(-ax, -az); np = Math.atan2(ay, Math.hypot(ax, az)); }
    else { const calm = 1 - this.alert * 0.5; ny = Math.sin(t * 0.9) * 0.55 * calm * (1 - mv * 0.6) + this.turn * 0.25; np = -0.18 + Math.sin(t * 0.6 + 1) * 0.12 * (1 - mv) - mv * 0.05; }
    const rate = (3.5 + this.alert * 5) * live;
    this.ny = turnTo(this.ny, clamp(ny, -1.15, 1.15), rate, 8, dt); this.np = turnTo(this.np, clamp(np, -0.75, 0.6), rate, 8, dt);
    const hang = (1 - live) * 0.7;
    // strike timeline: rear back with the jaw wide, lunge and snap, recover
    let lunge = 0, open = lerp(0.1, 0.3, this.alert) + Math.max(0, Math.sin(t * 5.3)) * 0.06 * this.alert;
    if (this.snap > 0) {
      this.snap -= dt; const u = 1 - this.snap / 0.34;
      if (u < 0.3) { lunge = -u / 0.3 * 0.5; open = lerp(open, 0.75, u / 0.3); } else if (u < 0.5) { const k = (u - 0.3) / 0.2; lunge = lerp(-0.5, 1, k * k); open = lerp(0.75, 0, k * k * k); } else { lunge = 1 - smooth(0.5, 1, u); open = lerp(0, open, smooth(0.6, 1, u)); }
      this.fx.arc.scale.setScalar(u > 0.42 && u < 0.72 ? 0.8 + this.rand() * 0.7 : 1e-4); this.fx.arc.rotation.z = this.rand() * 6.28;
    } else if (this.fx.arc.scale.x > 0.001) this.fx.arc.scale.setScalar(1e-4);
    if (this.alert > 0.75 && this.snap <= 0 && Math.sin(t * 9.1) * Math.sin(t * 2.3) > 0.82) { this.fx.arc.scale.setScalar(0.5 + this.rand() * 0.4); this.fx.arc.rotation.z = this.rand() * 6.28; }
    this.jaw = damp(this.jaw, open * live + (1 - pw) * 0.25, 26, dt);
    b.neck.rotation.set(this.np * 0.55 - pitch * 0.7 - flex - hang + lunge * 0.1, this.ny * 0.6 + st * Math.sin(t * 19) * 0.08, 0);
    b.neck.position.z = -0.46 - Math.max(0, lunge) * 0.07;
    b.head.rotation.set(this.np * 0.45 - hang * 0.5 - lunge * 0.12, this.ny * 0.4, -this.ny * 0.12 + st * Math.sin(t * 23) * 0.1);
    b.jaw.rotation.x = -this.jaw;
  }
}

export default { build, create: (G, bp, lib, opts) => new Hound(G, bp, lib, opts) };
