// CA-W0 "WARDEN PRIME": the machine at the centre of the Helix core hall. The largest thing Castellan ever built:
// a turtle-backed torso on two bird-jointed legs, a small armoured head with the red sensor bar, a quad cannon on
// the right arm, a beam lance on the left, a mortar pod and two radiator banks on its back. Three phase couplers sit
// behind hinged armour (both shoulders and the chest); the reactor behind the chest iris is the weak point of the
// last stage. Built with the ROBOTS rig, so it draws like any other machine, plus one skinned mesh for its lights
// and one for its lettering. Root = ground between the feet, forward = -Z, right = +X. About 4.5 m tall.
import * as THREE from 'three';
import { Rig, xform } from './rig.js';
import { Robot, approach, clamp, damp, lerp, smooth, spring, turnTo, upd } from './base.js';
import { Walker, poseLeg, toParentSpace } from './gait.js';
import { loft, lathe, cyl, rbox, plate, fillet, ring, rrect, crease } from './geo.js';
import { drum, bolts, sensorBar, vent, cable, hazard, flash, sparks, TINT } from './parts.js';
import { library } from './materials.js';

const GRAPH = 0x596069;                                                    // the second colour of the livery
const HP = Math.PI / 2, _v = new THREE.Vector3(), _c = new THREE.Color();
const HIP_Y = 2.08, WAIST_Y = 0.3, HULL_Y = 0.22;
const LEG = { hip: [0.62, -0.06, 0.05], l1: 0.94, l2: 0.98, bend: -1, au: 0.58, af: -0.34, heel: -0.34, toe: 0.44 };
const FOOT_X = 0.82, ARM = [1.34, 0.72, 0.0], UARM = 0.62, CHEST = [0, 0.42, -0.74];
/** Light channels: each is one colour the pose drives. */
const CH = { cupL: 0, cupR: 1, cupC: 2, core: 3, rad: 4, status: 5, beam: 6, quad: 7, pod: 8 }, NCH = 9;
const C = { calm: new THREE.Color(0xff3018), enc: new THREE.Color(0x35d6ff), field: new THREE.Color(0x7a6cff), weak: new THREE.Color(0xffb020), core: new THREE.Color(0xff7a22), hot: new THREE.Color(0xff4a22), dark: new THREE.Color(0x120403) };

// ---------------------------------------------------------------- geometry

function buildLeg(r, name, sx) {
  const S = { side: sx };
  const hip = r.bone('hip' + name, 'hips', [sx * LEG.hip[0], LEG.hip[1], LEG.hip[2]]);
  const thigh = r.bone('thigh' + name, hip), shin = r.bone('shin' + name, thigh, [0, -LEG.l1, 0]), foot = r.bone('foot' + name, shin, [0, -LEG.l2, 0]);
  // hip drum and thigh: a girder between two slabs of armour
  drum(r, thigh, { rad: 0.25, w: 0.44, bolts: 10, ...S });
  r.add('dark', thigh, loft([{ z: -LEG.l1, w: 0.27, h: 0.3, n: 3.6 }, { z: -0.5, w: 0.31, h: 0.38, n: 3.6 }, { z: 0, w: 0.33, h: 0.42, n: 3.6 }], { seg: 16, axis: 'y' }), { c: 0xb9bbc0, ...S });
  const guard = r.add('armor', thigh, loft([{ z: -0.92, w: 0.3, h: 0.3, n: 4.6, y: 0.06, x: 0.05 }, { z: -0.7, w: 0.42, h: 0.5, n: 4.8, y: 0.06, x: 0.07 }, { z: -0.24, w: 0.48, h: 0.58, n: 4.8, y: 0.05, x: 0.09 }, { z: -0.06, w: 0.38, h: 0.42, n: 4.6, y: 0.04, x: 0.09 }], { seg: 24, axis: 'y' }), { c: TINT.white, ...S });
  r.add('armor', thigh, plate(fillet([[-0.2, 0.28], [0.2, 0.28], [0.24, 0.05], [0.15, -0.3], [-0.15, -0.3], [-0.24, 0.05]], 0.04, 3), 0.07, { bevel: 0.018, bevelSeg: 2 }), { p: [0.09, -0.42, -0.36], r: [0.06, 0, 0], c: GRAPH, ...S });    // second skin on the front
  bolts(r, thigh, [[-0.06, -0.2, -0.402], [0.24, -0.2, -0.402], [-0.02, -0.64, -0.376], [0.2, -0.64, -0.376]], { axis: 'z', rad: 0.022, ...S });
  hazard(r, thigh, 0.44, 0.075, { p: [0.334, -0.62, -0.05], r: [0, HP, 0], side: sx });
  if (sx > 0) r.stick(guard, 'scuff1', 0.5, 0.5, [1.2, -0.42, 0.05], [-1, 0, 0], { alpha: 0.8, nu: 6, nv: 6 }); else r.stick(guard, 'scuff2', 0.5, 0.5, [-1.2, -0.42, 0], [1, 0, 0], { alpha: 0.8, nu: 6, nv: 6 });
  bolts(r, thigh, [[0.337, -0.26, -0.2], [0.337, -0.26, 0.12], [0.33, -0.5, -0.2], [0.33, -0.5, 0.12]], { axis: 'x', rad: 0.02, ...S });
  // knee, shin
  drum(r, shin, { rad: 0.19, w: 0.38, bolts: 8, ...S });
  r.add('dark', shin, loft([{ z: -LEG.l2, w: 0.2, h: 0.24, n: 3.6 }, { z: -0.5, w: 0.24, h: 0.31, n: 3.6 }, { z: 0, w: 0.26, h: 0.34, n: 3.6 }], { seg: 16, axis: 'y' }), { c: 0xb9bbc0, ...S });
  r.add('armor', shin, loft([{ z: -0.94, w: 0.3, h: 0.2, n: 4.6, y: -0.14 }, { z: -0.62, w: 0.48, h: 0.32, n: 4.8, y: -0.17 }, { z: -0.26, w: 0.46, h: 0.3, n: 4.8, y: -0.16 }, { z: -0.14, w: 0.36, h: 0.22, n: 4.6, y: -0.15 }], { seg: 20, axis: 'y' }), { c: TINT.white, ...S });
  r.add('armor', shin, plate(fillet([[-0.13, 0.32], [0.13, 0.32], [0.19, 0.1], [0.12, -0.34], [-0.12, -0.34], [-0.19, 0.1]], 0.035, 3), 0.08, { bevel: 0.022, bevelSeg: 2 }), { p: [0, -0.56, -0.2], r: [-0.05, 0, 0], c: GRAPH, ...S });              // shin blade
  r.add('armor', shin, loft([{ z: -0.26, w: 0.28, h: 0.14, n: 4 }, { z: -0.04, w: 0.42, h: 0.24, n: 4 }, { z: 0.2, w: 0.32, h: 0.15, n: 4 }], { seg: 18, axis: 'y' }), { p: [0, 0, -0.19], c: TINT.hazard, ...S });                 // knee cap
  vent(r, shin, { w: 0.2, h: 0.26, n: 6, p: [0, -0.58, 0.342], r: [0.04, Math.PI, 0], side: sx });
  r.piston('pk' + name, thigh, [sx * 0.02, -0.3, -0.24], shin, [sx * 0.02, -0.24, -0.19], { rc: 0.05 });
  r.piston('pc' + name, thigh, [sx * -0.13, -0.42, 0.22], shin, [sx * -0.13, -0.3, 0.2], { rc: 0.042 });
  for (const x of [-0.09, 0.02]) cable(r, shin, [[x, -0.06, 0.18], [x + 0.06, -0.45, 0.34], [x, -0.92, 0.14]], { rad: 0.024, ...S });
  // hock, metatarsus, foot
  drum(r, foot, { rad: 0.15, w: 0.34, bolts: 7, ...S });
  const fwd = -LEG.af, bot = -LEG.au + 0.17;
  r.add('dark', foot, loft([{ z: bot, w: 0.28, h: 0.32, n: 3.6, y: fwd * 0.9 }, { z: bot * 0.5, w: 0.22, h: 0.24, n: 3.6, y: fwd * 0.5 }, { z: 0.03, w: 0.24, h: 0.26, n: 3.6 }], { seg: 16, axis: 'y' }), { c: 0xb4b6ba, ...S });
  r.add('armor', foot, plate(fillet([[-0.17, 0.05], [0.17, 0.05], [0.22, bot * 0.6], [0.16, bot - 0.03], [-0.16, bot - 0.03], [-0.22, bot * 0.6]], 0.03, 3), 0.06, { bevel: 0.016, bevelSeg: 2 }), { p: [0, 0, LEG.af * 0.5 - 0.17], r: [-Math.atan2(fwd * 0.9, -bot), 0, 0], c: TINT.white, ...S });
  r.piston('pf' + name, shin, [0, -0.4, 0.19], foot, [0, -0.2, 0.03], { rc: 0.042 });
  const py = -LEG.au, pz = LEG.af;
  r.add('dark', foot, rbox(0.62, 0.2, 0.62, 0.035), { p: [0, py + 0.15, pz + 0.06], c: 0xa9abb0, ...S });
  r.add('joint', foot, cyl(0.13, 0.16, 0.12, 16), { p: [0, py + 0.29, pz + 0.02], c: TINT.iron, ...S });
  for (const tx of [-0.2, 0.2]) {
    r.add('armor', foot, loft([{ z: 0.0, w: 0.34, h: 0.24, n: 4.4 }, { z: 0.36, w: 0.37, h: 0.23, n: 4.4, y: -0.01 }, { z: 0.66, w: 0.26, h: 0.12, n: 3.8, y: -0.055 }], { seg: 16 }), { p: [tx * 1.08, py + 0.175, pz - 0.05], r: [0, -tx * 0.85, 0], c: TINT.white, ...S });
    r.add('dark', foot, rbox(0.37, 0.055, 0.72, 0.016), { p: [tx * 1.34, py + 0.0275, pz - 0.32], r: [0, -tx * 0.85, 0], c: TINT.rubber, ...S });
    hazard(r, foot, 0.24, 0.06, { p: [tx * 1.08, py + 0.293, pz - 0.2], r: [-HP, 0, 0], side: sx });
  }
  r.add('armor', foot, loft([{ z: 0, w: 0.22, h: 0.16, n: 4 }, { z: 0.27, w: 0.16, h: 0.1, n: 3.6, y: -0.03 }], { seg: 14 }), { p: [0, py + 0.135, pz + 0.3], r: [0, Math.PI, 0], c: TINT.panel, ...S });
  r.add('dark', foot, rbox(0.22, 0.055, 0.36, 0.016), { p: [0, py + 0.0275, pz + 0.38], c: TINT.rubber, ...S });
  r.hit(thigh, 'leg', 1, { half: [0.25, 0.5, 0.33] }, { p: [sx * 0.07, -0.45, -0.02] });
  r.hit(shin, 'leg', 1, { half: [0.19, 0.5, 0.22] }, { p: [0, -0.5, 0.03] });
  r.hit(foot, 'leg', 1, { half: [0.28, 0.3, 0.45] }, { p: [0, -0.36, -0.3] });
}

/** A phase coupler facing -Z at p: collar, three lit rings, contacts. Returns nothing; the rings go to channel ch. */
function coupler(r, L, bone, p, rad, ch, rot = 0) {
  r.add('dark', bone, lathe([[rad, 0], [rad * 1.22, 0.03], [rad * 1.22, 0.09], [rad * 1.04, 0.12], [rad * 0.94, 0.12], [rad * 0.88, 0.03], [0, 0.03]], 28), { p, r: [-HP, rot, 0], order: 'YXZ', c: 0x7f8287 });
  L.push({ bone, ch, geo: lathe([[0, 0.02], [rad * 0.84, 0.02], [rad * 0.84, 0.045], [rad * 0.6, 0.075], [0, 0.08]], 26), o: { p, r: [-HP, rot, 0], order: 'YXZ' }, gain: 0.55 });
  L.push({ bone, ch, geo: ring(rad * 0.72, rad * 0.075, 30, 8), o: { p: [p[0], p[1], p[2] - 0.085], r: [HP, 0, 0] }, gain: 1.5 });
  L.push({ bone, ch, geo: cyl(rad * 0.2, rad * 0.3, 0.06, 14), o: { p: [p[0], p[1], p[2] - 0.11], r: [-HP, 0, 0] }, gain: 2.2 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; r.add('joint', bone, rbox(rad * 0.14, rad * 0.34, 0.05, 0.008), { p: [p[0] + Math.sin(a) * rad * 0.56, p[1] + Math.cos(a) * rad * 0.56, p[2] - 0.1], r: [0, 0, -a], c: TINT.brass }); }
}

function buildArm(r, L, name, sx) {
  const S = { side: sx };
  // shoulder yoke on the hull with its coupler and hinged flap
  r.add('dark', 'hull', cyl(0.27, 0.27, 0.56, 24), { p: [1.02, ARM[1], 0], r: [0, 0, HP], c: 0x8f9297, ...S });
  for (const x of [0.86, 1.0]) r.add('joint', 'hull', ring(0.285, 0.022, 28, 8), { p: [x, ARM[1], 0], r: [0, 0, HP], c: TINT.gun, ...S });
  r.add('armor', 'hull', loft([{ z: -0.32, w: 0.72, h: 0.5, n: 5 }, { z: -0.24, w: 0.92, h: 0.66, n: 5 }, { z: 0.22, w: 0.92, h: 0.66, n: 5 }, { z: 0.32, w: 0.76, h: 0.5, n: 5 }], { seg: 28, axis: 'x' }), { p: [1.12, ARM[1] + 0.2, 0.06], r: [0, 0, -0.12], c: TINT.white, ...S });
  r.add('armor', 'hull', plate(fillet([[-0.4, 0], [0.42, 0], [0.34, 0.3], [-0.3, 0.3]], 0.05, 3), 0.07, { bevel: 0.02, bevelSeg: 2 }), { p: [1.44, ARM[1] + 0.12, 0.06], r: [0, HP, 0.0], c: TINT.panel, ...S });
  hazard(r, 'hull', 0.62, 0.08, { p: [1.4805, ARM[1] + 0.19, 0.05], r: [0, HP, 0], side: sx });
  bolts(r, 'hull', [[1.48, ARM[1] + 0.34, -0.2], [1.48, ARM[1] + 0.34, 0.02], [1.48, ARM[1] + 0.34, 0.24]], { axis: 'x', rad: 0.022, ...S });
  coupler(r, L, 'hull', [sx * 1.1, ARM[1] + 0.2, -0.42], 0.21, sx < 0 ? CH.cupL : CH.cupR);
  const flap = r.bone('flap' + name, 'hull', [sx * 1.1, ARM[1] + 0.5, -0.5]);
  r.add('armor', flap, plate(fillet([[-0.31, 0.03], [0.31, 0.03], [0.33, -0.36], [0.2, -0.6], [-0.2, -0.6], [-0.33, -0.36]], 0.05, 3), 0.09, { bevel: 0.026, bevelSeg: 2 }), { p: [0, 0, -0.09], c: TINT.white });
  r.add('armor', flap, plate(fillet([[-0.2, -0.06], [0.2, -0.06], [0.21, -0.33], [0.12, -0.48], [-0.12, -0.48], [-0.21, -0.33]], 0.04, 3), 0.04, { bevel: 0.012, bevelSeg: 2 }), { p: [0, 0, -0.145], c: GRAPH });
  r.add('dark', flap, rbox(0.5, 0.42, 0.05, 0.02), { p: [0, -0.26, -0.02], c: 0x55585d });                                  // its inside, seen when it lifts
  for (const x of [-0.22, 0.22]) r.add('joint', flap, cyl(0.045, 0.045, 0.14, 12), { p: [x, 0, 0], r: [0, 0, HP], c: TINT.gun });
  hazard(r, flap, 0.42, 0.06, { p: [0, -0.53, -0.137], r: [0, Math.PI, 0] });
  bolts(r, flap, [[-0.26, -0.03, -0.137], [0.26, -0.03, -0.137], [-0.275, -0.33, -0.137], [0.275, -0.33, -0.137]], { axis: 'z', rad: 0.02 });
  r.decal(flap, 'volt', 0.17, 0.17, { p: [0, -0.24, -0.167], r: [0, Math.PI, 0] });
  L.push({ bone: flap, ch: CH.status, geo: rbox(0.26, 0.028, 0.02, 0.006), o: { p: [0, -0.4, -0.166] }, gain: 1 });
  r.hit('hull', sx < 0 ? 'plate0' : 'plate1', 1, { half: [0.3, 0.32, 0.12] }, { p: [sx * 1.1, ARM[1] + 0.2, -0.5] });
  r.hit('hull', 'arm', 1, { half: [0.4, 0.36, 0.42] }, { p: [sx * 1.12, ARM[1] + 0.2, 0.08] });
  // upper arm
  const uarm = r.bone('uarm' + name, 'hull', [sx * ARM[0], ARM[1], ARM[2]]), farm = r.bone('farm' + name, uarm, [0, -UARM, 0]);
  r.add('dark', uarm, loft([{ z: -UARM, w: 0.24, h: 0.28, n: 3.6 }, { z: 0.05, w: 0.28, h: 0.36, n: 3.6 }], { seg: 16, axis: 'y' }), { c: 0xb4b6bb, ...S });
  r.add('armor', uarm, loft([{ z: -0.56, w: 0.3, h: 0.36, n: 4.6, x: 0.05 }, { z: -0.36, w: 0.36, h: 0.46, n: 4.6, x: 0.06 }, { z: -0.12, w: 0.3, h: 0.4, n: 4.6, x: 0.06 }], { seg: 20, axis: 'y' }), { c: TINT.white, ...S });
  r.piston('pa' + name, uarm, [sx * -0.1, -0.1, 0.2], farm, [sx * -0.1, 0.06, 0.34], { rc: 0.04 });
  drum(r, farm, { rad: 0.19, w: 0.46, bolts: 8, ...S });
  r.hit(uarm, 'arm', 1, { half: [0.2, 0.36, 0.25] }, { p: [sx * 0.05, -0.3, 0] });
  return farm;
}

/** Right arm: four barrels in a shroud, fed by a drum. */
function buildQuad(r, L) {
  const farm = buildArm(r, L, 'R', 1);
  r.add('armor', farm, loft([{ z: -0.42, w: 0.36, h: 0.36, n: 5 }, { z: -0.32, w: 0.5, h: 0.52, n: 5 }, { z: 0.3, w: 0.54, h: 0.56, n: 5 }, { z: 0.46, w: 0.44, h: 0.44, n: 5 }], { seg: 26 }), { p: [0, 0.02, -0.12], c: TINT.white });
  r.add('dark', farm, rbox(0.4, 0.42, 0.22, 0.03), { p: [0, 0.02, 0.36], c: 0x8a8d92 });
  vent(r, farm, { w: 0.3, h: 0.3, n: 6, p: [0, 0.02, 0.476], r: [0, Math.PI, 0] });
  r.add('dark', farm, cyl(0.24, 0.24, 0.26, 22), { p: [0.36, -0.04, 0.02], r: [0, 0, HP], c: 0x84878c });
  r.add('armor', farm, cyl(0.247, 0.247, 0.09, 22), { p: [0.36, -0.04, 0.02], r: [0, 0, HP], c: TINT.hazard });
  hazard(r, farm, 0.6, 0.08, { p: [-0.273, 0.16, -0.18], r: [0, -HP, 0] }); r.decal(farm, 'caution', 0.34, 0.085, { p: [-0.273, 0.0, -0.18], r: [0, -HP, 0] });
  r.add('dark', farm, rbox(0.46, 0.46, 0.09, 0.03), { p: [0, 0.02, -0.62], c: 0x6e7176 });
  const D = 0.115, pos = [[-D, D], [D, D], [D, -D], [-D, -D]];
  pos.forEach(([x, y], i) => {
    const b = r.bone('bar' + i, farm, [x, 0.02 + y, -0.55]);
    r.add('dark', b, cyl(0.062, 0.068, 0.92, 14), { p: [0, 0, -0.42], r: [HP, 0, 0], c: 0x7b7e83 });
    for (let k = 0; k < 3; k++) r.add('joint', b, cyl(0.084, 0.084, 0.02, 14), { p: [0, 0, -0.18 - k * 0.07], r: [HP, 0, 0], c: TINT.iron });
    r.add('joint', b, lathe([[0.046, 0], [0.084, 0], [0.094, 0.02], [0.094, 0.15], [0.078, 0.18], [0.046, 0.18]], 16), { p: [0, 0, -0.8], r: [-HP, 0, 0], c: TINT.gun });
    L.push({ bone: b, ch: CH.quad, geo: cyl(0.046, 0.046, 0.012, 12), o: { p: [0, 0, -0.95], r: [HP, 0, 0] }, gain: 1.4 });
    r.node('muzzle' + i, b, [0, 0, -1.02]); flash(r, b, i, [0, 0, -1.04], 0.62);
  });
  r.add('armor', farm, plate(rrect(0.56, 0.56, 0.1, 4), 0.09, { bevel: 0.02, bevelSeg: 2, holes: pos.map(([x, y]) => Array.from({ length: 14 }, (_, k) => [x + Math.cos((k / 14) * -6.2832) * 0.092, y + Math.sin((k / 14) * -6.2832) * 0.092])) }), { p: [0, 0.02, -1.02], c: GRAPH });
  for (const [x, y] of [[-0.25, 0], [0.25, 0], [0, 0.25], [0, -0.25]]) r.add('dark', farm, rbox(x ? 0.045 : 0.12, x ? 0.12 : 0.045, 0.42, 0.01), { p: [x, 0.02 + y, -0.81], c: 0x9a9da2 });
  r.node('quad', farm, [0, 0.02, -1.6]);
  r.hit(farm, 'arm', 1, { half: [0.3, 0.3, 0.75] }, { p: [0.04, 0.02, -0.35] });
}

/** Left arm: the beam lance. Three prongs around a lit emitter, capacitor rings along the barrel. */
function buildBeam(r, L) {
  const farm = buildArm(r, L, 'L', -1);
  r.add('armor', farm, loft([{ z: -0.42, w: 0.34, h: 0.34, n: 5 }, { z: -0.3, w: 0.48, h: 0.5, n: 5 }, { z: 0.24, w: 0.52, h: 0.54, n: 5 }, { z: 0.42, w: 0.4, h: 0.42, n: 5 }], { seg: 26 }), { p: [0, 0.02, -0.06], c: TINT.white });
  hazard(r, farm, 0.6, 0.08, { p: [0.262, 0.15, -0.1], r: [0, HP, 0] }); r.decal(farm, 'volt', 0.17, 0.17, { p: [-0.262, 0.05, -0.1], r: [0, -HP, 0] });
  for (let i = 0; i < 4; i++) r.add('joint', farm, cyl(0.055, 0.055, 0.26, 12), { p: [-0.18 + i * 0.12, 0.3, 0.02], r: [HP, 0, 0], c: TINT.brass });
  r.add('dark', farm, rbox(0.52, 0.06, 0.12, 0.014), { p: [0, 0.3, 0.02], c: 0x606368 });
  r.add('dark', farm, cyl(0.13, 0.17, 0.9, 20), { p: [0, 0.02, -0.86], r: [-HP, 0, 0], c: 0x6e7176 });
  for (let k = 0; k < 4; k++) {
    r.add('joint', farm, ring(0.19 - k * 0.012, 0.03, 26, 8), { p: [0, 0.02, -0.56 - k * 0.19], r: [HP, 0, 0], c: TINT.gun });
    L.push({ bone: farm, ch: CH.beam, geo: ring(0.168 - k * 0.012, 0.02, 24, 6), o: { p: [0, 0.02, -0.655 - k * 0.19], r: [HP, 0, 0] }, gain: 0.5 + k * 0.2 });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, x = Math.sin(a), y = Math.cos(a);
    r.add('armor', farm, loft([{ z: 0, w: 0.13, h: 0.1, n: 4.4 }, { z: 0.36, w: 0.15, h: 0.13, n: 4.4, y: 0.05 }, { z: 0.66, w: 0.07, h: 0.06, n: 4, y: -0.04 }], { seg: 14 }), { p: [x * 0.2, 0.02 + y * 0.2, -1.12], r: [0, 0, -a], c: GRAPH });
  }
  L.push({ bone: farm, ch: CH.beam, geo: lathe([[0, 0.05], [0.07, 0.045], [0.11, 0.0], [0, 0.0]], 18), o: { p: [0, 0.02, -1.32], r: [-HP, 0, 0] }, gain: 1.8 });
  r.node('muzzle6', farm, [0, 0.02, -1.78]);
  for (const x of [-0.12, 0.12]) cable(r, farm, [[x, -0.16, 0.2], [x * 1.5, -0.3, -0.2], [x, -0.12, -0.6]], { rad: 0.03 });
  r.hit(farm, 'arm', 1, { half: [0.27, 0.3, 0.8] }, { p: [0, 0.02, -0.5] });
}

function buildTorso(r, L) {
  const hs = (z, w, h, y, o) => ({ z, w, h, y, n: 5, ...o });
  // structure: a dark frame that shows between the armour plates
  r.add('dark', 'hull', loft([hs(-0.7, 0.8, 0.7, 0.44), hs(-0.55, 1.34, 0.96, 0.46), hs(0.1, 1.5, 1.0, 0.48), hs(0.66, 1.2, 0.86, 0.5), hs(0.78, 0.8, 0.6, 0.5)], { seg: 28 }), { c: 0x9fa2a7 });
  // turtle back: one big casting with a flat underside
  const top = r.add('armor', 'hull', loft([hs(-0.86, 1.0, 0.3, 0.94, { lo: -0.08 }), hs(-0.72, 1.46, 0.52, 0.94, { lo: -0.1 }), hs(-0.25, 1.78, 0.68, 0.95, { lo: -0.12 }), hs(0.32, 1.72, 0.66, 0.94, { lo: -0.14 }), hs(0.74, 1.36, 0.5, 0.9, { lo: -0.12 }), hs(0.9, 0.94, 0.3, 0.88, { lo: -0.08 })], { seg: 40 }), { c: TINT.white });
  r.stick(top, 'seam', 1.5, 0.026, [0.42, 3, -0.02], [0, -1, 0], { nu: 26, roll: HP }); r.stick(top, 'seam', 1.5, 0.026, [-0.42, 3, -0.02], [0, -1, 0], { nu: 26, roll: HP });
  r.stick(top, 'seam2', 1.5, 0.026, [0, 3, -0.36], [0, -1, 0], { nu: 26 });
  r.stick(top, 'chips', 0.3, 0.3, [0.6, 3, -0.45], [0, -1, 0], { alpha: 0.9 }); r.stick(top, 'scuff1', 0.8, 0.8, [-0.4, 3, -0.3], [0, -1, 0], { alpha: 0.7, nu: 8, nv: 8 });
  r.number('hull', { on: top, from: [0.3, 0.98, 3], dir: [0, 0, -1], h: 0.17 });
  // flanks: overlapping slabs, louvres between them
  for (const sx of [1, -1]) {
    const S = { side: sx };
    r.add('armor', 'hull', plate(fillet([[-0.52, 0.32], [0.46, 0.32], [0.56, 0.02], [0.36, -0.34], [-0.34, -0.34], [-0.6, -0.02]], 0.06, 3), 0.1, { bevel: 0.026, bevelSeg: 2 }), { p: [0.75, 0.3, 0.12], r: [0, HP, 0], c: GRAPH, ...S });
    r.add('armor', 'hull', plate(fillet([[-0.26, 0.34], [0.2, 0.34], [0.26, 0.06], [0.08, -0.4], [-0.2, -0.4], [-0.26, -0.1]], 0.05, 3), 0.09, { bevel: 0.024, bevelSeg: 2 }), { p: [0.64, 0.36, -0.63], r: [0, Math.PI - 0.55, 0], order: 'YXZ', c: TINT.white, ...S });       // cheek plates beside the chest
    for (let k = 0; k < 4; k++) r.add('joint', 'hull', rbox(0.24, 0.026, 0.05, 0.008), { p: [0.652, 0.14 + k * 0.055, -0.69], r: [0.5, -0.55, 0], order: 'YXZ', c: TINT.gun, ...S });
    r.decal('hull', 'warn', 0.17, 0.17, { p: [0.803, 0.42, 0.34], r: [0, HP, 0], side: sx });
    r.decal('hull', 'lblH', 0.34, 0.085, { p: [0.803, 0.2, 0.3], r: [0, HP, 0] });
    hazard(r, 'hull', 0.6, 0.08, { p: [0.803, 0.05, 0.1], r: [0, HP, 0], side: sx });
    bolts(r, 'hull', [[0.8, 0.54, -0.28], [0.8, 0.54, 0.5], [0.8, 0.08, -0.36], [0.8, 0.08, 0.42]], { axis: 'x', rad: 0.024, ...S });
    // looms from the hull down into the pelvis and out to the arms
    for (let k = 0; k < 3; k++) cable(r, 'hull', [[sx * (0.3 + k * 0.1), 0.1, 0.55], [sx * (0.44 + k * 0.09), -0.16, 0.5 - k * 0.04], [sx * (0.26 + k * 0.05), -0.36, 0.3]], { rad: 0.034, c: k === 1 ? 0x7a2a22 : 0x3a3b3e });
    cable(r, 'hull', [[sx * 0.66, 0.24, 0.5], [sx * 1.0, 0.28, 0.5], [sx * 1.2, 0.56, 0.3]], { rad: 0.036 }); cable(r, 'hull', [[sx * 0.66, 0.14, 0.44], [sx * 1.04, 0.16, 0.42], [sx * 1.26, 0.5, 0.2]], { rad: 0.028, c: 0x54575c });
    // status strips along the brow of the shell
    L.push({ bone: 'hull', ch: CH.status, geo: rbox(0.36, 0.034, 0.03, 0.008), o: { p: [sx * 0.42, 0.835, -0.815], r: [0, -sx * 0.18, 0] }, gain: 1 });
  }
  // back: reactor louvres, exhausts, service panel
  r.add('dark', 'hull', rbox(0.94, 0.56, 0.1, 0.03), { p: [0, 0.42, 0.78], c: 0x6a6d72 });
  vent(r, 'hull', { w: 0.8, h: 0.42, n: 9, p: [0, 0.42, 0.84], r: [0, Math.PI, 0] });
  for (const sx of [1, -1]) { r.add('joint', 'hull', cyl(0.085, 0.1, 0.44, 16), { p: [sx * 0.6, 0.98, 0.72], r: [0.5, 0, 0], c: TINT.gun }); r.add('dark', 'hull', cyl(0.066, 0.066, 0.446, 14), { p: [sx * 0.6, 0.984, 0.722], r: [0.5, 0, 0], c: 0x1f2022 }); }
  r.decal('hull', 'caution', 0.4, 0.1, { p: [0, 0.16, 0.836] });
  r.whip('aerialL', 'hull', [-0.72, 1.02, 0.5], { len: 1.0, lean: [0.12, 0.14], r0: 0.012, r1: 0.005 }); r.whip('aerialR', 'hull', [-0.6, 1.06, 0.62], { len: 0.7, lean: [0.2, 0.06], r0: 0.01, r1: 0.005 });
  r.hit('hull', 'shell', 1, { half: [0.8, 0.52, 0.72] }, { p: [0, 0.5, 0.06] });
  r.hit('hull', 'shell', 1, { half: [0.84, 0.2, 0.8] }, { p: [0, 1.04, 0.0] });
}

/** Chest: reactor well, iris, coupler ring and two doors that swing wide. */
function buildChest(r, L) {
  const [x, y, z] = CHEST;
  r.add('dark', 'hull', lathe([[0.44, -0.04], [0.52, 0.0], [0.52, 0.1], [0.46, 0.14], [0.42, 0.14], [0.4, 0.02], [0, 0.02]], 36), { p: [x, y, z], r: [-HP, 0, 0], c: 0x75787d });
  bolts(r, 'hull', Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [x + Math.sin(a) * 0.49, y + Math.cos(a) * 0.49, z - 0.125]; }), { axis: 'z', rad: 0.02 });
  L.push({ bone: 'hull', ch: CH.cupC, geo: ring(0.37, 0.03, 40, 8), o: { p: [x, y, z - 0.09], r: [HP, 0, 0] }, gain: 1.4 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; r.add('joint', 'hull', rbox(0.05, 0.1, 0.07, 0.01), { p: [x + Math.sin(a) * 0.37, y + Math.cos(a) * 0.37, z - 0.09], r: [0, 0, -a], c: TINT.brass }); }
  // the reactor: a lit dome behind a slow turbine
  L.push({ bone: 'hull', ch: CH.core, geo: lathe([[0, 0.12], [0.1, 0.115], [0.2, 0.08], [0.29, 0.02], [0, 0.02]], 30), o: { p: [x, y, z], r: [-HP, 0, 0] }, gain: 1.1 });
  L.push({ bone: 'hull', ch: CH.core, geo: lathe([[0, 0.03], [0.05, 0.028], [0.09, 0.0], [0, 0]], 18), o: { p: [x, y, z - 0.115], r: [-HP, 0, 0] }, gain: 3 });
  const spin = r.bone('spin', 'hull', [x, y, z - 0.13]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; r.add('joint', spin, rbox(0.045, 0.2, 0.03, 0.008), { p: [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0], r: [0, 0.5, -a], order: 'ZYX', c: TINT.gun }); }
  r.add('joint', spin, ring(0.3, 0.018, 32, 8), { r: [HP, 0, 0], c: TINT.gun }); r.add('joint', spin, ring(0.1, 0.014, 20, 6), { r: [HP, 0, 0], c: TINT.iron });
  // iris: two shutters that close over the reactor
  for (const [n, s] of [['irisU', 1], ['irisD', -1]]) {
    const b = r.bone(n, 'hull', [x, y, z - 0.17]);
    const half = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI; half.push([Math.cos(a) * 0.325, s * Math.sin(a) * 0.325 + s * 0.004]); } if (s < 0) half.reverse();
    r.add('dark', b, plate(half, 0.035, { bevel: 0.008, bevelSeg: 1 }), { c: 0x8a8d92 });
    for (const q of [-0.17, 0, 0.17]) r.add('joint', b, rbox(0.03, 0.2, 0.02, 0.006), { p: [q, s * 0.13, -0.024], c: TINT.iron });
    hazard(r, b, 0.52, 0.045, { p: [0, s * 0.032, -0.019], r: [0, Math.PI, 0] });
  }
  // doors
  for (const [n, sx] of [['doorL', -1], ['doorR', 1]]) {
    const b = r.bone(n, 'hull', [sx * 0.56, y, z - 0.18]), S = { side: sx };
    r.add('armor', b, plate(fillet([[0.03, 0.3], [-0.16, 0.5], [-0.55, 0.5], [-0.55, -0.5], [-0.2, -0.5], [0.03, -0.26]], 0.04, 3), 0.1, { bevel: 0.028, bevelSeg: 2 }), { p: [0, 0, -0.05], c: TINT.white, ...S });
    r.add('armor', b, plate(fillet([[-0.08, 0.2], [-0.2, 0.36], [-0.47, 0.36], [-0.47, -0.36], [-0.22, -0.36], [-0.08, -0.18]], 0.035, 3), 0.045, { bevel: 0.014, bevelSeg: 2 }), { p: [0, 0, -0.11], c: GRAPH, ...S });
    r.add('dark', b, rbox(0.42, 0.74, 0.05, 0.02), { p: [-0.29, 0, 0.02], c: 0x505358, ...S });
    for (const q of [-0.22, 0, 0.22]) r.add('dark', b, rbox(0.36, 0.05, 0.05, 0.012), { p: [-0.29, q, 0.055], c: 0x84878c, ...S });
    for (const q of [-0.2, 0.2]) r.add('joint', b, cyl(0.05, 0.05, 0.16, 14), { p: [0, q, 0], c: TINT.gun, ...S });
    hazard(r, b, 0.9, 0.055, { p: [-0.515, 0, -0.101], r: [0, Math.PI, HP], order: 'ZYX', side: sx });
    bolts(r, b, [[-0.17, 0.44, -0.1], [-0.44, 0.44, -0.1], [-0.2, -0.44, -0.1], [-0.44, -0.44, -0.1]], { axis: 'z', rad: 0.02, ...S });
    L.push({ bone: b, ch: CH.status, geo: rbox(0.03, 0.3, 0.02, 0.006), o: { p: [sx * -0.13, 0, -0.136] }, gain: 1 });
  }
  r.hit('hull', 'chest', 1, { half: [0.52, 0.5, 0.1] }, { p: [x, y, z - 0.24] });
}

function buildHead(r, L) {
  const neck = r.bone('neck', 'hull', [0, 1.0, -0.74]), head = r.bone('head', neck, [0, 0.16, -0.1]);
  r.add('dark', 'hull', lathe([[0.26, -0.1], [0.3, -0.04], [0.3, 0.04], [0.22, 0.09], [0, 0.09]], 26), { p: [0, 1.0, -0.7], c: 0x75787d });
  r.add('dark', neck, cyl(0.15, 0.19, 0.26, 18), { p: [0, 0.08, 0], c: 0x9fa2a7 });
  for (let i = 0; i < 3; i++) r.add('joint', neck, ring(0.175, 0.018, 22, 6), { p: [0, 0.03 + i * 0.05, 0], c: TINT.gun });
  // the head: a broad helmet with a deep visor. Two brow plates slope down to the middle, cheek guards frame the bar
  const cap = r.add('armor', head, loft([{ z: -0.32, w: 0.56, h: 0.24, n: 4.8, y: 0.1 }, { z: -0.16, w: 0.78, h: 0.36, n: 4.8, y: 0.08, top: 0.86 }, { z: 0.14, w: 0.82, h: 0.38, n: 4.8, y: 0.06, top: 0.76 }, { z: 0.34, w: 0.74, h: 0.32, n: 4.8, y: 0.03, top: 0.74 }, { z: 0.44, w: 0.6, h: 0.2, n: 4.6, y: 0.02, top: 0.8 }], { seg: 34 }), { c: TINT.white });
  r.add('dark', head, rbox(0.66, 0.24, 0.3, 0.03), { p: [0, -0.04, -0.3], c: 0x232427 });
  sensorBar(r, head, { w: 0.56, h: 0.05, d: 0.05, p: [0, 0.018, -0.455] });
  for (let i = 0; i < 4; i++) r.add('joint', head, rbox(0.46 - i * 0.05, 0.018, 0.03, 0.005), { p: [0, -0.05 - i * 0.034, -0.452], c: TINT.iron });                                                  // grille under the bar
  for (const sx of [1, -1]) {
    const S = { side: sx };
    r.add('armor', head, plate(fillet([[-0.01, -0.14], [0.44, -0.14], [0.43, 0.12], [-0.01, 0.19]], [0.005, 0.04, 0.05, 0.005], 3), 0.085, { bevel: 0.02, bevelSeg: 2 }), { p: [0, 0.112, -0.42], r: [-HP - 0.26, 0, 0.2], order: 'ZXY', c: GRAPH, ...S });
    r.add('armor', head, plate(fillet([[-0.32, -0.12], [0.06, -0.24], [0.4, -0.19], [0.46, -0.08], [0.3, -0.01], [0.24, 0.17], [-0.22, 0.2]], 0.035, 3), 0.075, { bevel: 0.02, bevelSeg: 2 }), { p: [0.415, 0.02, -0.03], r: [0, HP + 0.08, 0], c: TINT.white, ...S });
    r.add('armor', head, plate(fillet([[0, -0.2], [0.27, -0.13], [0.33, 0.0], [0, -0.055]], [0.005, 0.03, 0.03, 0.005], 3), 0.07, { bevel: 0.018, bevelSeg: 2 }), { p: [0, -0.1, -0.5], r: [0.18, -0.42, 0], c: GRAPH, ...S });              // chin, folded along the middle
    r.add('joint', head, cyl(0.085, 0.085, 0.05, 20), { p: [0.462, 0.04, 0.02], r: [0, 0, HP], c: TINT.gun, ...S });
    L.push({ bone: head, ch: CH.status, geo: ring(0.056, 0.012, 22, 6), o: { p: [sx * 0.49, 0.04, 0.02], r: [0, 0, HP] }, gain: 1.2 });
    r.add('armor', head, plate(fillet([[0.12, 0], [-0.16, 0], [-0.52, 0.25], [-0.42, 0.3]], 0.015, 2), 0.04, { bevel: 0.011 }), { p: [0.27, 0.2, 0.06], r: [0, HP, -0.2], c: GRAPH, ...S });                          // swept blades
    r.add('armor', head, plate(fillet([[-0.44, 0.205], [-0.54, 0.262], [-0.425, 0.31], [-0.33, 0.255]], 0.012, 2), 0.046, { bevel: 0.01 }), { p: [0.27, 0.2, 0.06], r: [0, HP, -0.2], c: TINT.red, ...S });
  }
  r.add('armor', head, loft([{ z: -0.3, w: 0.08, h: 0.06, n: 3.6, y: -0.03 }, { z: -0.1, w: 0.13, h: 0.12, n: 3.6 }, { z: 0.3, w: 0.13, h: 0.12, n: 3.6, y: -0.03 }, { z: 0.42, w: 0.08, h: 0.06, n: 3.6, y: -0.08 }], { seg: 14 }), { p: [0, 0.27, 0], c: TINT.red });          // crest
  r.stick(cap, 'chips', 0.16, 0.16, [-0.2, 2, -0.02], [0, -1, 0], { alpha: 0.9 });
  r.node('eye', head, [0, 0.018, -0.52]); r.node('glow', head, [0, 0.018, -0.5]);
  r.hit(head, 'head', 1, { half: [0.46, 0.28, 0.46] }, { p: [0, 0.03, -0.04] });
}

/** Back: mortar pod between two radiator banks that rise out of the shell when the field collapses. */
function buildBack(r, L) {
  const pod = r.bone('pod', 'hull', [0, 1.2, 0.34]);
  r.add('dark', 'hull', lathe([[0.3, -0.06], [0.34, 0], [0.34, 0.07], [0, 0.07]], 26), { p: [0, 1.17, 0.34], c: 0x75787d });
  for (const sx of [1, -1]) r.add('armor', 'hull', plate(fillet([[-0.2, 0], [0.2, 0], [0.12, 0.3], [-0.12, 0.3]], 0.04, 3), 0.06, { bevel: 0.016, bevelSeg: 2 }), { p: [sx * 0.3, 1.2, 0.34], r: [0, HP, 0], c: TINT.panel });
  drum(r, pod, { rad: 0.1, w: 0.62, bolts: 6, p: [0, 0.17, 0] });
  r.add('armor', pod, loft([{ z: -0.34, w: 0.5, h: 0.34, n: 5.4 }, { z: 0.28, w: 0.5, h: 0.34, n: 5.4 }, { z: 0.4, w: 0.38, h: 0.24, n: 5 }], { seg: 24, axis: 'f' }), { p: [0, 0.24, 0], r: [0, Math.PI, 0], c: TINT.white });
  hazard(r, pod, 0.5, 0.06, { p: [0.2515, 0.3, 0.04], r: [0, HP, 0] }); hazard(r, pod, 0.5, 0.06, { p: [-0.2515, 0.3, 0.04], r: [0, -HP, 0] });
  for (const [i, x] of [[4, -0.12], [5, 0.12]]) {
    r.add('dark', pod, cyl(0.1, 0.1, 0.16, 18), { p: [x, 0.24, -0.4], r: [HP, 0, 0], c: 0x6e7176 }); r.add('joint', pod, ring(0.1, 0.014, 20, 6), { p: [x, 0.24, -0.48], r: [HP, 0, 0], c: TINT.gun });
    r.add('dark', pod, cyl(0.082, 0.082, 0.01, 16), { p: [x, 0.24, -0.481], r: [HP, 0, 0], c: 0x111214 });
    L.push({ bone: pod, ch: CH.pod, geo: ring(0.068, 0.012, 20, 6), o: { p: [x, 0.24, -0.486], r: [HP, 0, 0] }, gain: 1.4 });
    r.node('muzzle' + i, pod, [x, 0.24, -0.56]); flash(r, pod, i, [x, 0.24, -0.58], 0.8);
  }
  for (const [n, sx] of [['radL', -1], ['radR', 1]]) {
    const b = r.bone(n, 'hull', [sx * 0.62, 0.52, 0.36]);
    r.add('dark', b, rbox(0.1, 0.72, 0.5, 0.02), { p: [0, 0.4, 0], c: 0x6e7176 });
    for (let k = 0; k < 7; k++) r.add('joint', b, rbox(0.2, 0.03, 0.54, 0.006), { p: [0, 0.1 + k * 0.1, 0], c: TINT.iron });
    for (let k = 0; k < 6; k++) L.push({ bone: b, ch: CH.rad, geo: rbox(0.13, 0.05, 0.51, 0.01), o: { p: [0, 0.15 + k * 0.1, 0] }, gain: 0.7 + k * 0.14 });
    r.add('armor', b, rbox(0.26, 0.07, 0.6, 0.02), { p: [0, 0.79, 0], c: TINT.white });
    r.hit(b, 'vent', 1, { half: [0.17, 0.4, 0.34] }, { p: [0, 0.42, 0] });
  }
}

function buildHips(r) {
  r.add('dark', 'hips', loft([{ z: -0.34, w: 0.5, h: 0.48, n: 3.8 }, { z: -0.1, w: 0.98, h: 0.66, n: 3.8 }, { z: 0.14, w: 1.0, h: 0.7, n: 3.8 }, { z: 0.26, w: 0.7, h: 0.54, n: 3.8 }], { seg: 22, axis: 'y' }), { c: 0xa6a8ad });
  for (const s of [-1, 1]) {
    r.add('armor', 'hips', plate(fillet([[-0.3, 0.18], [0.3, 0.18], [0.34, -0.1], [0.17, -0.5], [-0.17, -0.5], [-0.34, -0.1]], 0.05, 3), 0.09, { bevel: 0.026, bevelSeg: 2 }), { p: [0, 0, s * 0.39], r: [-s * 0.1, 0, 0], c: GRAPH });
    hazard(r, 'hips', 0.54, 0.08, { p: [0, 0.07, s * 0.443], r: [-s * 0.1, s < 0 ? Math.PI : 0, 0] });
  }
  r.add('dark', 'hips', lathe([[0.42, 0.2], [0.5, 0.225], [0.5, 0.3], [0.44, 0.33], [0, 0.33]], 32), { c: 0x84878c });
  r.add('joint', 'hips', ring(0.47, 0.026, 36, 8), { p: [0, 0.33, 0], c: TINT.gun });
  r.add('dark', 'waist', cyl(0.36, 0.42, 0.34, 26), { p: [0, 0.16, 0], c: 0x9a9da2 });
  for (let i = 0; i < 4; i++) r.add('dark', 'waist', lathe([[0.36, -0.024], [0.45, -0.008], [0.45, 0.008], [0.36, 0.024]], 28), { p: [0, 0.06 + i * 0.075, 0], c: i % 2 ? 0x75787d : 0xc4c6ca });
  r.hit('hips', 'leg', 1, { half: [0.5, 0.36, 0.38] }, { p: [0, 0.02, 0] });
}

// ---------------------------------------------------------------- the two extra skinned meshes

/** Merge rigid pieces into one skinned geometry. list: [{ bone, geo, o, gain?, ch?, uv? }] */
function bake(r, list) {
  const pos = [], nrm = [], uv = [], col = [], ch = [], si = [], sw = [], M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const q of list) {
    const bone = r.b(q.bone), g = q.uv ? q.geo.toNonIndexed() : crease(q.geo, 40);
    M.multiplyMatrices(bone.bind, xform(q.o || {}, new THREE.Matrix4())); N.getNormalMatrix(M);
    const P = g.attributes.position, A = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(A, i).applyMatrix3(N).normalize();
      pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); const k = q.gain ?? 1; col.push(k, k, k); ch.push(q.ch ?? 0); si.push(bone.index, 0, 0, 0); sw.push(1, 0, 0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, s] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uv, 2], ['color', col, 3], ['aCh', ch, 1], ['skinWeight', sw, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, s));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  return g;
}

/** Unlit skinned material whose colour comes from one uniform per channel. */
function lightMaterial() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, name: 'zh_warden_lights' }), u = { value: Array.from({ length: NCH }, () => new THREE.Color(0, 0, 0)) };
  m.userData.channels = u.value;
  m.onBeforeCompile = (s) => {
    s.uniforms.uCh = u;
    s.vertexShader = `attribute float aCh; varying float vCh;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCh = aCh;');
    s.fragmentShader = `uniform vec3 uCh[${NCH}]; varying float vCh;\n${s.fragmentShader}`.replace('#include <color_fragment>', `vec3 chc = vec3(0.0); int chi = int(vCh + 0.5); for (int i = 0; i < ${NCH}; i++) if (i == chi) chc = uCh[i];\n diffuseColor.rgb = chc * vColor + vec3(0.012, 0.012, 0.014);`);
  };
  m.customProgramCacheKey = () => 'zh_warden_lights';
  return m;
}

/** The machine's own lettering: a small canvas so the shared atlas stays as it is. */
function labelTexture() {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.clearRect(0, 0, W, H);
  const f = (px, w = 700) => { x.font = `${w} ${px}px Rajdhani, "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; };
  x.textBaseline = 'middle';
  // WARDEN PRIME, stencilled: solid letters with bridges cut through them
  x.fillStyle = 'rgba(28,30,34,.94)'; f(150, 700); x.textAlign = 'center'; x.save(); x.translate(512, 84); const w1 = x.measureText('WARDEN PRIME').width; x.scale(Math.min(1, 980 / w1), 1); x.fillText('WARDEN PRIME', 0, 6); x.restore();
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fillRect(0, 82, W, 7); x.globalCompositeOperation = 'source-over';
  // Helix: the double-strand mark and the name
  x.strokeStyle = 'rgba(20,92,128,.95)'; x.lineCap = 'round';
  for (const s of [1, -1]) { x.lineWidth = 13; x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, px = 74 + Math.sin(t * Math.PI * 2) * 42 * s, py = 186 + t * 132; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
  x.lineWidth = 7; for (const t of [0.12, 0.25, 0.38, 0.62, 0.75, 0.88]) { const a = Math.sin(t * Math.PI * 2) * 42, py = 186 + t * 132; x.beginPath(); x.moveTo(74 - a, py); x.lineTo(74 + a, py); x.stroke(); }
  x.fillStyle = 'rgba(20,92,128,.95)'; x.textAlign = 'left'; f(120, 700); x.fillText('HELIX', 150, 236); f(34, 600); x.fillText('CONTROL  ·  CORE HALL', 154, 304);
  // unit plate
  x.fillStyle = 'rgba(30,32,36,.95)'; x.fillRect(560, 178, 440, 146); x.fillStyle = '#e9e4d6'; f(88, 700); x.fillText('CA-W0', 584, 228); f(30, 600); x.fillText('CASTELLAN AUTOMATION', 586, 290);
  x.fillStyle = '#f2b21a'; x.fillRect(860, 196, 116, 60); x.fillStyle = '#1c1e22'; f(44, 700); x.textAlign = 'center'; x.fillText('4.8 t', 918, 229);
  // stand-clear warning
  x.fillStyle = 'rgba(242,178,26,.96)'; x.fillRect(16, 360, 640, 128); x.fillStyle = '#17181b'; x.beginPath(); x.moveTo(92, 378); x.lineTo(150, 472); x.lineTo(34, 472); x.closePath(); x.fill(); x.fillStyle = '#f2b21a'; f(66, 700); x.fillText('!', 92, 440);
  x.fillStyle = '#17181b'; x.textAlign = 'left'; f(60, 700); x.fillText('STAND CLEAR', 176, 406); f(33, 600); x.fillText('MACHINE TURNS WITHOUT WARNING', 178, 456);
  x.fillStyle = 'rgba(178,38,30,.95)'; x.fillRect(690, 360, 310, 128); x.fillStyle = '#f4efe2'; f(50, 700); x.fillText('PHASE', 712, 402); x.fillText('COUPLER', 712, 450);
  // light versions for the graphite panels
  x.fillStyle = 'rgba(236,230,214,.95)'; f(150, 700); x.textAlign = 'center'; x.save(); x.translate(512, 596); x.scale(Math.min(1, 980 / w1), 1); x.fillText('WARDEN PRIME', 0, 6); x.restore();
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fillRect(0, 594, W, 7); x.globalCompositeOperation = 'source-over';
  x.strokeStyle = x.fillStyle = 'rgba(120,214,240,.95)';
  for (const s of [1, -1]) { x.lineWidth = 13; x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, px = 74 + Math.sin(t * Math.PI * 2) * 42 * s, py = 706 + t * 132; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
  x.lineWidth = 7; for (const t of [0.12, 0.25, 0.38, 0.62, 0.75, 0.88]) { const a = Math.sin(t * Math.PI * 2) * 42, py = 706 + t * 132; x.beginPath(); x.moveTo(74 - a, py); x.lineTo(74 + a, py); x.stroke(); }
  x.textAlign = 'left'; f(120, 700); x.fillText('HELIX', 150, 756); f(34, 600); x.fillText('CONTROL  ·  CORE HALL', 154, 824);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const LBL = { name: [0, 0, 1024, 168], helix: [0, 172, 560, 156], plate: [560, 178, 440, 146], clear: [16, 360, 640, 128], phase: [690, 360, 310, 128], nameL: [0, 512, 1024, 168], helixL: [0, 692, 560, 156] };
function labelQuad(name, w) {
  const [x, y, pw, ph] = LBL[name], g = new THREE.PlaneGeometry(w, (w * ph) / pw), a = g.attributes.uv;
  for (let i = 0; i < 4; i++) a.setXY(i, (x + a.getX(i) * pw) / 1024, 1 - (y + (1 - a.getY(i)) * ph) / 1024);
  return g;
}
const LABELS = [
  { bone: 'doorR', name: 'phase', w: 0.2, p: [-0.31, 0.24, -0.134], r: [0, Math.PI, 0] }, { bone: 'doorR', name: 'plate', w: 0.33, p: [-0.3, -0.2, -0.134], r: [0, Math.PI, 0] },
  { bone: 'doorL', name: 'helixL', w: 0.35, p: [0.29, 0.2, -0.134], r: [0, Math.PI, 0] }, { bone: 'hips', name: 'nameL', w: 0.46, p: [0, -0.07, -0.4305], r: [0.1, Math.PI, 0] },
  { bone: 'hull', name: 'name', w: 0.62, p: [1.4825, ARM[1] + 0.285, 0.06], r: [0, HP, 0] }, { bone: 'hull', name: 'name', w: 0.62, p: [-1.4825, ARM[1] + 0.285, 0.06], r: [0, -HP, 0] },
  { bone: 'thighR', name: 'clear', w: 0.4, p: [0.345, -0.36, -0.03], r: [0, HP, 0] }, { bone: 'thighL', name: 'clear', w: 0.4, p: [-0.345, -0.36, -0.03], r: [0, -HP, 0] },
  { bone: 'farmR', name: 'plate', w: 0.36, p: [0.0, 0.303, -0.05], r: [-HP, 0, 0] }, { bone: 'farmL', name: 'helix', w: 0.4, p: [-0.262, -0.1, -0.1], r: [0, -HP, 0] },
  { bone: 'hull', name: 'helixL', w: 0.62, p: [0, 0.78, 0.845], r: [0, 0, 0] },
];

let shared = null;
function blueprint(G) {
  if (shared) return shared;
  const lib = library(G), r = new Rig(lib), L = [];
  r.grime = { y0: 0, y1: 1.9, k: 0.62 };
  r.bone('hips', null, [0, HIP_Y, 0]); r.bone('waist', 'hips', [0, WAIST_Y, 0]); r.bone('hull', 'waist', [0, HULL_Y, 0]);
  buildHips(r); buildTorso(r, L); buildChest(r, L); buildHead(r, L); buildBack(r, L); buildQuad(r, L); buildBeam(r, L); buildLeg(r, 'L', -1); buildLeg(r, 'R', 1);
  sparks(r, 'hull', 0, [0.7, 0.9, -0.6], 1.2); sparks(r, 'hull', 1, [-0.9, 0.7, -0.5], 1.2); sparks(r, 'hips', 2, [0.4, 0, -0.4], 1.0); sparks(r, 'head', 3, [0.2, 0.2, -0.2], 0.8); sparks(r, 'hull', 4, [0, 0.4, -1.1], 1.3);
  const lights = bake(r, L), labels = bake(r, LABELS.map((l) => ({ bone: l.bone, geo: labelQuad(l.name, l.w), o: { p: l.p, r: l.r }, uv: true })));
  const bp = r.build({ height: 4.5, radius: 1.35, glow: 0.85, unitBase: 0, unitStep: 1, shield: { radii: [2.35, 2.75, 2.25], center: [0, 2.15, 0] } });
  bp.type = 'warden'; bp.lights = lights; bp.labels = labels;
  bp.triangles += (lights.attributes.position.count + labels.attributes.position.count) / 3;
  const labelMat = new THREE.MeshStandardMaterial({ map: labelTexture(), transparent: true, depthWrite: false, roughness: 0.62, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, alphaTest: 0.02, name: 'zh_warden_labels' });
  shared = { bp, lib, labelMat };
  return shared;
}

// ---------------------------------------------------------------- the machine at run time

export class Warden extends Robot {
  constructor(G, S, opts) {
    super('warden', G, S.bp, S.lib, opts);
    const b = this.bones, B = S.bp;
    this.lightMat = lightMaterial(); this.ch = this.lightMat.userData.channels;
    for (const [geo, mat, order] of [[B.lights, this.lightMat, 0], [B.labels, S.labelMat, 2]]) {
      const m = new THREE.SkinnedMesh(geo, mat); m.boundingSphere = B.sphere.clone(); m.boundingBox = B.box.clone(); m.renderOrder = order; m.receiveShadow = order === 2; this.root.add(m); m.bind(this.skeleton, new THREE.Matrix4());
    }
    // muzzles in firing order: quad 0..3, mortar 4..5, beam 6
    this.muzzles.sort((p, q) => p.name.localeCompare(q.name));
    this.legs = [['L', -1], ['R', 1]].map(([n, sx]) => ({ hip: b['hip' + n], thigh: b['thigh' + n], shin: b['shin' + n], foot: b['foot' + n], hx: sx * LEG.hip[0], hy: LEG.hip[1], hz: LEG.hip[2], l1: LEG.l1, l2: LEG.l2, bend: LEG.bend, af: LEG.af, au: LEG.au, heel: LEG.heel, toe: LEG.toe, sx }));
    this.walker = new Walker([{ x: -FOOT_X, z: 0, off: 0 }, { x: FOOT_X, z: 0, off: 0.5 }]);
    this.thud = { x: 0, v: 0 }; this.jolt = { x: 0, v: 0 }; this.drop = 0; this.wy = 0; this.hp = 0; this.hy = 0; this.aR = { y: 0, p: 0 }; this.aL = { y: 0, p: 0 }; this.podP = 0;
    /** What the fight asks for. open: the three coupler covers; core: the chest iris; rads: the radiator banks. */
    this.want = { open: [0, 0, 0], core: 0, rads: 0, kneel: 0, field: 0 };
    this.is = { open: [{ x: 0, v: 0 }, { x: 0, v: 0 }, { x: 0, v: 0 }], core: 0, rads: { x: 0, v: 0 }, kneel: 0 };
    this.broken = [false, false, false]; this.action = null; this.prog = 0; this.phase = null; this.act = { volley: 0, lob: 0, stomp: 0, sectors: 0, sweep: 0 }; this.raise = 0; this.slam = 0; this.pulse = 0; this.level = 1;
    this.sinkV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }
  setAction(kind) { this.action = kind; if (kind === 'stomp') this.slam = 0; }
  setProgress(p, phase) { if (phase === 'strike' && this.phase !== 'strike' && this.action === 'stomp') this.slam = 1; this.prog = p; this.phase = phase; }
  /** Cover of coupler i (0 left shoulder, 1 right shoulder, 2 chest). A broken coupler stays dark. */
  setOpen(i, on) { this.want.open[i] = on ? 1 : 0; }
  setBroken(i, on = true) { this.broken[i] = on; }
  /** Heavy reaction: a coupler broke or a stage ended. */
  stagger(k = 1) { this.jolt.v += 7 * k; this.fl.yaw.v += (this.rand() - 0.5) * 10 * k; this.pulse = 1; }
  /** Set kneeling and dark at once (a machine that has not started yet). */
  sleep() { this.want.kneel = 1; this.is.kneel = 1; this.power = 0; this.setState('offline'); }
  /** World position of a weapon or effect point. */
  point(kind, out, i) {
    const n = kind === 'volley' ? (i === undefined ? this.nodes.quad : this.muzzles[i % 4]) : kind === 'lob' ? this.muzzles[4 + ((i ?? 0) % 2)] : kind === 'sweep' ? this.muzzles[6] : kind === 'stomp' ? this.bones.footR : kind === 'core' ? this.bones.spin : kind === 'plate0' ? this.bones.flapL : kind === 'plate1' ? this.bones.flapR : kind === 'plate2' ? this.bones.spin : this.eye;
    out.setFromMatrixPosition(n.matrixWorld);
    if (kind === 'plate0' || kind === 'plate1') out.y -= 0.3;
    if (kind === 'stomp') { const e = this.root.matrixWorld.elements; out.set(out.x - e[8] * 0.35, e[13], out.z - e[10] * 0.35); }
    return out;
  }
  /** Three points on its back where the pylon lines end. */
  sinks() { for (let i = 0; i < 3; i++) this.sinkV[i].setFromMatrixPosition((i === 0 ? this.bones.radL : i === 1 ? this.bones.radR : this.bones.pod).matrixWorld); this.sinkV[0].y += 0.6; this.sinkV[1].y += 0.6; return this.sinkV; }

  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun, sp = this.speed, w = this.walker, A = this.act, is = this.is, want = this.want;
    const mv = smooth(0.08, 0.8, sp), live = pw * (1 - st), wind = this.phase === 'wind' ? this.prog : this.phase === 'strike' ? 1 : this.prog * 0.6;
    for (const k in A) A[k] = damp(A[k], this.action === k ? wind : 0, this.phase === 'strike' ? 16 : 7, dt);
    for (let i = 0; i < 3; i++) spring(is.open[i], want.open[i], 70, 9, dt);
    spring(is.rads, want.rads, 60, 9, dt); is.core = approach(is.core, want.core, dt * 1.6);
    is.kneel = approach(is.kneel, want.kneel, dt / (want.kneel ? 2.6 : 2.2)); this.pulse = Math.max(0, this.pulse - dt * 1.4); this.slam = Math.max(0, this.slam - dt * 1.6);
    const kn = is.kneel * is.kneel * (3 - 2 * is.kneel), slump = Math.max(st * 0.55, (1 - pw) * (1 - kn));
    // stomp: the right foot goes up with the wind-up and comes down with the strike
    const upT = this.action === 'stomp' && this.phase === 'wind' ? smooth(0.05, 0.8, this.prog) : 0; this.raise = damp(this.raise, upT, upT ? 9 : 34, dt);
    const duty = 0.66, stride = 1.5 + 0.55 * sp;
    w.update(dt, this, { duty, stride, lift: 0.26 + 0.07 * mv, settle: 0.95, tol: 0.24, maxErr: 1.0 });
    const ph = (w.phi - duty * 0.5) * Math.PI * 2, s1 = Math.sin(ph), c1 = Math.cos(ph), c2 = Math.cos(ph * 2);
    for (let i = 0; i < 2; i++) if (w.legs[i].landed) this.thud.v -= 1.3;
    if (this.slam === 1 || (this.slam > 0.96 && this.raise > 0.2)) this.thud.v -= 1.6;
    spring(this.thud, 0, 130, 11, dt); spring(this.jolt, 0, 46, 7, dt);
    const th = this.thud.x, jo = this.jolt.x, breathe = Math.sin(t * 0.85) * live;
    this.drop = damp(this.drop, slump * 0.42 + mv * 0.05 + A.lob * 0.16 + A.sectors * 0.36 + A.volley * 0.07 + A.sweep * 0.12 + this.slam * 0.22, 5, dt);
    const lean = mv * 0.05 + clamp(this.accel * 0.02, -0.05, 0.07) + slump * 0.2 - A.lob * 0.12 + A.sectors * 0.24 + this.slam * 0.12 - this.raise * 0.1 - jo * 0.5;
    b.hips.position.set(-c1 * 0.09 * mv + this.fl.x.x * 0.03 - this.raise * 0.26, HIP_Y - this.drop - kn * 0.92 + c2 * 0.035 * mv + th * 0.07 + breathe * 0.012 + st * Math.sin(t * 37) * 0.01, this.fl.z.x * 0.03 + this.kick.x * 0.01 + jo * 0.3 + kn * 0.12);
    b.hips.rotation.set(-lean * 0.45 - kn * 0.1, s1 * 0.06 * mv + this.fl.yaw.x * 0.04, c1 * 0.03 * mv - this.fl.x.x * 0.05 + this.raise * 0.1, 'YXZ');
    upd(b.hips);
    for (let i = 0; i < 2; i++) {
      const Lg = this.legs[i], wl = w.legs[i];
      _v.copy(wl.local); let fp;
      if (wl.swing) { const s = wl.s; fp = (-0.26 * (1 - smooth(0, 0.3, s)) + Math.sin(Math.PI * s) * lerp(-0.3, 0.26, s) + 0.1 * smooth(0.75, 1, s)) * mv; }
      else { const q = wl.p / duty; fp = (0.1 * (1 - smooth(0, 0.12, q)) - 0.24 * smooth(0.78, 1, q)) * mv * w.moving; }
      if (i === 1 && this.raise > 0.001) { _v.y += this.raise * 0.86; _v.z -= this.raise * 0.3; fp += this.raise * 0.2; }
      if (kn > 0) { if (i === 0) { _v.z += kn * 0.78; fp -= kn * 0.62; } else _v.z -= kn * 0.42; }
      toParentSpace(this, Lg.hip, _v);
      poseLeg(Lg, _v.x, _v.y, _v.z, fp - b.hips.rotation.x, wl.twist - b.hips.rotation.y);
    }
    // ---- upper body: the waist turns the hull, each arm trims the rest
    const baseY = HIP_Y - this.drop + WAIST_Y + HULL_Y; let yawT = 0, dist = 12, ay = 1.2;
    if (this.hasAim) { yawT = Math.atan2(-this.aimL.x, -this.aimL.z); dist = Math.max(3, Math.hypot(this.aimL.x, this.aimL.z)); ay = this.aimL.y; }
    else yawT = Math.sin(t * 0.31) * 0.3 * (1 - mv * 0.7);
    const rate = (0.7 + this.alert * 0.9) * live;
    this.wy = turnTo(this.wy, clamp(yawT, -1.1, 1.1) * (1 - kn), rate * (A.sweep > 0.2 ? 2.4 : 1.2), 5, dt);
    b.waist.rotation.set(0, this.wy - s1 * 0.05 * mv + st * Math.sin(t * 13) * 0.02, 0);
    const hl = lean * 0.55 + slump * 0.16 + kn * 0.3 - this.kick.x * 0.02 + th * 0.03 + breathe * 0.008 + (A.volley + A.sweep) * 0.03;
    b.hull.rotation.set(-hl, 0, st * Math.sin(t * 2.3) * 0.03 - c1 * 0.02 * mv - this.raise * 0.08);
    const hullPitch = hl - b.hips.rotation.x;                                                                             // how far the hull is tipped forward
    const aimArm = (S, sx, k, restP, spread) => {
      const px = sx * ARM[0], yaw = clamp(Math.atan2(-(Math.sin(-(yawT - this.wy)) * dist - px), Math.cos(yawT - this.wy) * dist), -0.55, 0.55), pit = Math.atan2(ay - (baseY + ARM[1] - UARM * 0.8), dist);
      S.y = turnTo(S.y, this.hasAim ? yaw * k : -sx * spread, 2.4 * live + 0.1, 7, dt);
      S.p = turnTo(S.p, lerp(restP, this.hasAim ? clamp(pit, -0.7, 0.6) : restP, k), 2.6 * live + 0.5, 7, dt);
    };
    aimArm(this.aR, 1, this.hasAim ? Math.max(0.35, A.volley) : 0, -0.32, 0.06); aimArm(this.aL, -1, this.hasAim ? Math.max(0.35, A.sweep) : 0, -0.32, 0.06);
    const down = A.sectors * 1.0, hang = Math.max(slump, kn), sw = s1 * mv * 0.12;
    const uR = 0.18 + A.volley * -0.42 + sw + down * 0.55 - this.raise * 0.35 + hang * 0.1, uL = 0.18 + A.sweep * -0.5 - sw + down * 0.55 - this.raise * 0.35 + hang * 0.1;
    // the forearm carries its weapon along -Z, so its pitch is the aim angle minus everything above it
    const fR = this.aR.p + hullPitch - uR - down * 0.75 - hang * 0.75 + this.raise * 0.5, fL = this.aL.p + hullPitch - uL - down * 0.75 - hang * 0.75 + this.raise * 0.5;
    b.uarmR.rotation.set(uR, 0, 0.05 + this.raise * 0.35 + down * 0.14 + kn * 0.2, 'YXZ'); b.farmR.rotation.set(fR, this.aR.y, 0, 'YXZ');
    b.uarmL.rotation.set(uL, 0, -0.05 - this.raise * 0.35 - down * 0.14 - kn * 0.2, 'YXZ'); b.farmL.rotation.set(fL, this.aL.y, 0, 'YXZ');
    for (let i = 0; i < 4; i++) b['bar' + i].position.z = -0.55 + clamp(this.rc[i]?.x ?? 0, 0, 1.2) * 0.2 + A.volley * 0.03 * Math.sin(t * 40 + i * 1.6);
    // head: leads the turn, looks down at the player, sweeps when it has nothing to look at
    const hyT = this.hasAim ? clamp(yawT - this.wy, -0.8, 0.8) : Math.sin(t * 0.47) * 0.55 * live, hpT = this.hasAim ? clamp(Math.atan2(ay - (baseY + 1.2), dist) + hullPitch, -0.7, 0.4) : -0.1;
    this.hy = turnTo(this.hy, hyT * live, 2.2, 7, dt); this.hp = turnTo(this.hp, lerp(-0.62, hpT, live), 1.6, 6, dt);
    b.neck.rotation.set(this.hp * 0.4 + th * 0.05, this.hy * 0.4, 0, 'YXZ'); b.head.rotation.set(this.hp * 0.6 - kn * 0.26, this.hy * 0.6, st * Math.sin(t * 21) * 0.05, 'YXZ');
    // ---- moving armour
    const o0 = is.open[0].x, o1 = is.open[1].x, o2 = is.open[2].x;
    b.flapL.rotation.x = 1.9 * o0; b.flapR.rotation.x = 1.9 * o1; b.flapL.position.y = ARM[1] + 0.5 + o0 * 0.06; b.flapR.position.y = ARM[1] + 0.5 + o1 * 0.06;
    b.doorL.rotation.y = 2.05 * o2; b.doorR.rotation.y = -2.05 * o2;
    b.irisU.position.y = CHEST[1] + is.core * 0.3; b.irisD.position.y = CHEST[1] - is.core * 0.3; b.irisU.scale.y = b.irisD.scale.y = 1 - is.core * 0.72;
    b.spin.rotation.z = (b.spin.rotation.z - dt * (0.6 + 5 * is.core + 3 * A.sweep) * pw) % (Math.PI * 2);
    const rd = is.rads.x; b.radL.position.y = 0.52 + rd * 0.72; b.radR.position.y = 0.52 + rd * 0.72; b.radL.rotation.z = rd * 0.34; b.radR.rotation.z = -rd * 0.34;
    this.podP = damp(this.podP, A.lob * 0.95 - kn * 0.1, 7, dt); b.pod.rotation.x = this.podP;
    this._lights(t, live, pw, kn, A);
  }

  _lights(t, live, pw, kn, A) {
    const ch = this.ch, F = pw < 1 ? pw * pw * (Math.sin(t * 53) * Math.sin(t * 17) > -0.25 ? 1 : 0.25) : 1, set = (i, c, k) => ch[i].copy(c).multiplyScalar(Math.max(0, k) * F);
    const beat = this.urgent ? (Math.sin(t * 19) > 0 ? 1.15 : 0.3) : 0.72 + 0.28 * Math.sin(t * 6.5), cups = [CH.cupL, CH.cupR, CH.cupC];
    for (let i = 0; i < 3; i++) { const o = clamp(this.is.open[i].x, 0, 1); if (this.broken[i]) set(cups[i], C.dark, 1 + (this.rand() < 0.03 ? 14 : 0)); else set(cups[i], C.weak, 0.25 + 2.6 * o * beat); }
    const co = this.is.core; set(CH.core, C.core, (0.25 + 3.2 * co) * (co > 0.5 ? 0.86 + 0.14 * Math.sin(t * 11) : 1) + this.pulse * 2);
    set(CH.rad, C.weak, 0.02 + 2.4 * clamp(this.is.rads.x, 0, 1) * beat);
    _c.copy(this.shielded ? (this.want.field ? C.field : C.enc) : this.stun > 0.4 ? C.weak : C.calm);
    const wind = this.phase === 'wind' ? this.prog : 0; if (wind) _c.lerp(C.hot, 0.75);
    set(CH.status, _c, (wind ? 1.2 + 2.2 * wind * (Math.sin(t * (14 + 30 * wind)) > 0 ? 1 : 0.4) : 1.5 + 0.35 * Math.sin(t * 2)) * (this.stun > 0.4 ? (this.rand() < 0.5 ? 0.2 : 1) : 1));
    set(CH.beam, C.hot, 0.18 + 4.5 * A.sweep * A.sweep); set(CH.quad, C.hot, 0.08 + 3.5 * A.volley * A.volley); set(CH.pod, C.weak, 0.1 + 4 * A.lob);
    // the last light to go out is the reactor, long after the sensor bar
    if (kn > 0 && this.want.kneel) ch[CH.core].copy(C.core).multiplyScalar(this.ember * (0.6 + 0.4 * Math.sin(t * 1.6)));
  }
  /** The shell is cyan while it is encrypted and indigo while the pylons feed it. */
  setShield(on) { super.setShield(on); if (on) this.shield.mesh.material.uniforms.uColor.value.copy(this.want?.field ? C.field : C.enc); }
  /** Glow left in the reactor while it kneels, 0..1 (the fight fades it). */
  ember = 0;
  /** The open weak point is about to close: its light blinks fast. */
  urgent = false;

  dispose() { this.lightMat.dispose(); super.dispose(); }
}

/** Build WARDEN PRIME. The geometry is baked once and kept. @param {object} G game context */
export function createWarden(G, opts = {}) { return new Warden(G, blueprint(G), { unit: 0, ...opts }); }
/** Bake the geometry ahead of the first spawn. */
export function preloadWarden(G) { blueprint(G); }
/** { height, radius, triangles, vertices, bones } */
export function wardenInfo(G) { const { bp } = blueprint(G); return { height: bp.height, radius: bp.radius, triangles: Math.round(bp.triangles), vertices: bp.vertices, bones: bp.bones.length }; }
