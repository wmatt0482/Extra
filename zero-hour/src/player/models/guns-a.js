// VOLT-9 arc sidearm and PULSE carbine. Design space: +X along the barrel, +Y up, +Z right; the origin is the
// top of the pistol grip where the web of the hand sits, so one right-hand pose fits every weapon.
import * as THREE from 'three';
import { Kit, plate, plates, prism, box, turn, rod, cable, ring, pill, row, materials, glow } from './parts.js';

/**
 * Pistol grip, trigger guard and trigger, shared by all four weapons.
 * @param {Kit} kit @param {number[][]} front outline points continuing the frame forward, top first
 */
export function gripFrame(kit, front, t = 0.0125) {
  const pts = [[-0.036, 0.004, 0.006], ...front, [0.074, -0.046, 0.009], [0.018, -0.051, 0.008], [0.006, -0.112, 0.006], [-0.05, -0.108, 0.008], [-0.04, -0.02, 0.012], [-0.047, -0.004, 0.004]];
  const guard = [[0.022, -0.016, 0.005], [0.064, -0.016, 0.005], [0.067, -0.04, 0.008], [0.024, -0.043, 0.008]];
  kit.add('frame', plate(pts, -t, t, { bevel: 0.0024, holes: [guard] }));
  kit.add('rubber', plates([[-0.036, -0.024, 0.006], [0.003, -0.03, 0.004], [-0.003, -0.101, 0.004], [-0.045, -0.098, 0.006]], t - 0.0005, t + 0.0022, { bevel: 0.0012, holes: row(5, -0.0016, -0.0125, (dx, dy) => pill(-0.02 + dx, -0.04 + dy, 0.026, 0.0036, 0.12)) }));
  kit.add('steel', plate([[0.037, -0.015], [0.0435, -0.015], [0.0425, -0.03, 0.003], [0.036, -0.0365, 0.002], [0.0335, -0.0335, 0.002], [0.038, -0.026, 0.003]], -0.003, 0.003, { bevel: 0.0008 }));
  kit.add('accent', box(-0.014, -0.0075, -t - 0.0012, 0.013, 0.0052, 0.003, 0.001));
  kit.add('steel', box(-0.022, -0.1108, 0, 0.046, 0.004, t * 1.5, 0.0015));
  for (const s of [-1, 1]) kit.screw(-0.028, -0.0125, s * t, 0.0023, s).screw(-0.006, -0.09, s * (t + 0.0022), 0.002, s).screw(0.008, -0.008, s * t, 0.0019, s);
}
/** A cylindrical energy cell lying along X, centred on the origin. */
export function tubeCell(kit, len, r, key = 'cellGlow') {
  const h = len / 2, cap = (x0, x1) => turn([[x0, 0], [x0, r + 0.0012], [x0 + 0.001, r + 0.002], [x1 - 0.001, r + 0.002], [x1, r + 0.0012], [x1, 0]], 0, 0, 16);
  kit.add(key, rod(-h + 0.004, h - 0.004, r * 0.8, 0, 0, 14, 0.0003));
  kit.add('steel', [cap(-h, -h + 0.007), cap(h - 0.007, h)]);
  kit.add('metal', [ring(-h * 0.36, r, 0.0008), ring(0, r, 0.0008), ring(h * 0.36, r, 0.0008)]);
  for (let i = 0; i < 3; i++) kit.add('metal', box(0, Math.cos(i * 2.094) * (r + 0.0003), Math.sin(i * 2.094) * (r + 0.0003), len - 0.012, 0.0014, 0.0014, 0.0004));
  kit.add('glass', rod(-h + 0.006, h - 0.006, r, 0, 0, 16, 0.0002));
  kit.add('accent', turn([[-h - 0.0025, 0], [-h - 0.0025, r * 0.55], [-h, r * 0.55], [-h, 0]], 0, 0, 10));
}
/** A block cell (magazine) hanging down from the origin: the origin is the centre of its top face. */
export function blockCell(kit, w, h, len, key = 'cellGlow') {
  const hl = len / 2, win = row(4, 0, -h * 0.17, (dx, dy) => pill(0, -h * 0.26 + dy, len * 0.62, h * 0.075));
  kit.add('frame', plates([[-hl, 0.012], [hl, 0.012], [hl, -h + 0.008, 0.004], [hl - 0.01, -h, 0.004], [-hl + 0.004, -h, 0.004], [-hl, -h + 0.006, 0.004]], w / 2 - 0.003, w / 2, { bevel: 0.0012, holes: win }));
  kit.add('metal', plate([[-hl + 0.001, 0.012], [hl - 0.001, 0.012], [hl - 0.001, -h + 0.007, 0.004], [hl - 0.011, -h + 0.001, 0.004], [-hl + 0.005, -h + 0.001, 0.004], [-hl + 0.001, -h + 0.007, 0.004]], -w / 2 + 0.003, w / 2 - 0.003, { bevel: 0.0008 }), 0.8);
  kit.add(key, box(0, -h * 0.52, 0, len * 0.68, h * 0.66, w - 0.004, 0.001));
  kit.add('accent', box(hl - 0.012, -h - 0.002, 0, 0.018, 0.005, w * 0.7, 0.0018));
  kit.add('steel', box(0, 0.0105, 0, len * 0.7, 0.004, w * 0.5, 0.001));
}
const done = (group, kits, mats) => { for (const [name, kit] of Object.entries(kits)) { const g = kit.build(mats, name); group.add(g); group.userData[name] = g; } };

/** VOLT-9: a compact sidearm with an open-top cell bay. */
export function buildVolt() {
  const M = materials(), group = new THREE.Group(); group.name = 'volt';
  const mats = { ...M, glow: glow(0x4fe3ff, 2.6), cellGlow: glow(0x4fe3ff, 2.4) };
  const k = new Kit(), s = new Kit(), c = new Kit();
  gripFrame(k, [[0.131, 0.004, 0.002], [0.131, -0.015, 0.004], [0.08, -0.019, 0.003]]);
  // under-barrel driver block with a lamp lens, the fixed barrel and its emitter
  k.add('metal', box(0.106, -0.0245, 0, 0.044, 0.013, 0.019, 0.0035));
  k.add('lens', turn([[0.1275, 0], [0.1275, 0.0046], [0.1292, 0.0046], [0.1292, 0]], -0.0245, 0, 12));
  k.add('accent', plates([[0.088, -0.021], [0.122, -0.021], [0.122, -0.0285], [0.088, -0.0285]], 0.0094, 0.0099, { bevel: 0.0002 }));
  k.add('metal', turn([[0.03, 0], [0.03, 0.0082], [0.145, 0.0082], [0.147, 0.0104], [0.152, 0.0104], [0.154, 0.0088], [0.159, 0.0088], [0.161, 0.0104], [0.168, 0.0104], [0.1705, 0.0092], [0.1705, 0.0064], [0.157, 0.0056], [0.157, 0]], 0.0245, 0, 20));
  k.add('glow', turn([[0.1575, 0], [0.1575, 0.0054], [0.1582, 0.0054], [0.1582, 0]], 0.0245, 0, 14));
  k.label('serialA', 0.104, -0.0045, -0.0125, 0.0038, -1).label('warnDark', -0.02, -0.068, 0.0147, 0.016, 1);
  // slide: two ceramic side plates over a gunmetal core, open on top where the cell sits
  const SP = [[-0.046, 0.007, 0.003], [0.136, 0.007, 0.002], [0.1395, 0.03, 0.004], [0.129, 0.0405, 0.005], [-0.04, 0.0405, 0.006]];
  const windowHole = [[-0.03, 0.0165, 0.003], [0.03, 0.0165, 0.003], [0.03, 0.0345, 0.003], [-0.03, 0.0345, 0.003]];
  s.add('shell', plates(SP, 0.0088, 0.0137, { bevel: 0.0015, holes: [windowHole, ...row(5, 0.0085, 0, (dx) => pill(0.054 + dx, 0.0305, 0.011, 0.0028, 1.1))] }));
  s.add('metal', plate([[-0.046, 0.007, 0.003], [0.136, 0.007, 0.002], [0.1395, 0.03, 0.004], [0.129, 0.0405, 0.005], [0.036, 0.0405, 0.002], [0.036, 0.0128], [-0.034, 0.0128], [-0.034, 0.0405, 0.002], [-0.04, 0.0405, 0.004]], -0.0088, 0.0088, { bevel: 0.0008 }), 0.8);
  s.add('accent', plates([[-0.04, 0.0082], [0.132, 0.0082], [0.132, 0.0102], [-0.04, 0.0102]], 0.0137, 0.0141, { bevel: 0.0002 }));
  s.add('metal', prism([[-0.009, 0.04], [0.009, 0.04], [0.009, 0.0478, 0.0012], [0.0034, 0.0478], [0.0034, 0.0432], [-0.0034, 0.0432], [-0.0034, 0.0478], [-0.009, 0.0478, 0.0012]], -0.043, -0.033, 'x', { bevel: 0.0005 }));
  s.add('metal', prism([[-0.002, 0.04], [0.002, 0.04], [0.0016, 0.0472], [-0.0016, 0.0472]], 0.117, 0.128, 'x', { bevel: 0.0004 }));
  s.add('glow', [box(-0.0432, 0.0456, 0.0061, 0.0006, 0.0022, 0.0022, 0.0002), box(-0.0432, 0.0456, -0.0061, 0.0006, 0.0022, 0.0022, 0.0002), box(0.1168, 0.0452, 0, 0.0006, 0.0022, 0.0022, 0.0002)]);
  s.add('dark', box(-0.0462, 0.023, 0, 0.0008, 0.011, 0.017, 0.0003));
  s.add('glow', box(-0.0468, 0.023, 0, 0.0006, 0.0034, 0.012, 0.0002));
  for (const z of [-1, 1]) s.screw(-0.0385, 0.012, z * 0.0137, 0.002, z).screw(0.128, 0.013, z * 0.0137, 0.002, z);
  for (const z of [-1, 1]) s.label('volt', 0.086, 0.0185, z * 0.0137, 0.0082, z).label('cgrMark', -0.0385, 0.027, z * 0.0137, 0.0105, z);
  s.label('hazard', 0.086, 0, 0.0405, 0.0046, 0);
  tubeCell(c, 0.058, 0.0072);
  done(group, { body: k, slide: s, cell: c }, mats);
  group.userData.cell.position.set(0.001, 0.0245, 0);
  return {
    id: 'sidearm', group, mats, slide: group.userData.slide, cell: group.userData.cell, cellHome: [0.001, 0.0245, 0],
    muzzle: [0.172, 0.0245, 0], sightY: 0.0476, adsZ: -0.3, hip: { pos: [0.09, -0.088, -0.3], rot: [0.03, 0.06, 0.03] }, gripL: null,
    cellHand: { pos: [0.004, 0.036, -0.058], x: [0.05, -0.1, 1], y: [0, 1, 0.1] }, flash: 0.75, reloadStyle: 'top',
  };
}

/** PULSE: a compact carbine with a vented shroud, reflex sight and a block cell ahead of the trigger. */
export function buildPulse() {
  const M = materials(), group = new THREE.Group(); group.name = 'pulse';
  const mats = { ...M, glow: glow(0x49ffb7, 2.4), cellGlow: glow(0x49ffb7, 2.2), dot: glow(0xff5a36, 3) };
  const k = new Kit(), c = new Kit();
  gripFrame(k, [[0.168, 0.004, 0.003], [0.168, -0.024, 0.004], [0.086, -0.026, 0.003]], 0.0135);
  // upper receiver: gunmetal core, ceramic side plates with a conduit window and slanted vents
  const UP = [[-0.074, 0.003, 0.004], [0.205, 0.003, 0.003], [0.218, 0.022, 0.004], [0.204, 0.05, 0.004], [-0.022, 0.05, 0.004], [-0.074, 0.038, 0.009]];
  k.add('metal', plate(UP, -0.0142, 0.0142, { bevel: 0.0012 }), 0.75);
  k.add('shell', plates([[-0.07, 0.006, 0.003], [0.2, 0.006, 0.003], [0.2125, 0.022, 0.004], [0.2, 0.0468, 0.004], [-0.02, 0.0468, 0.004], [-0.07, 0.035, 0.008]], 0.0142, 0.0178, { bevel: 0.0015, holes: [[[-0.03, 0.019, 0.003], [0.062, 0.019, 0.003], [0.062, 0.035, 0.003], [-0.03, 0.035, 0.003]], ...row(6, 0.014, 0, (dx) => pill(0.094 + dx, 0.027, 0.02, 0.0036, 1.05))] }));
  for (const z of [-1, 1]) { k.add('glow', rod(-0.026, 0.058, 0.0032, 0.027, z * 0.0128, 8)); k.add('steel', [ring(-0.012, 0.0042, 0.0009, 0.027, z * 0.0128, 12), ring(0.016, 0.0042, 0.0009, 0.027, z * 0.0128, 12), ring(0.044, 0.0042, 0.0009, 0.027, z * 0.0128, 12)]); }
  k.add('accent', plates([[-0.066, 0.0075], [0.196, 0.0075], [0.196, 0.0098], [-0.066, 0.0098]], 0.0178, 0.0182, { bevel: 0.0002 }));
  // charging handle and release paddle on the left, forward assist on the right
  k.add('steel', [rod(0.12, 0.146, 0.0042, 0.04, -0.021, 10), box(0.133, 0.04, -0.0185, 0.018, 0.006, 0.004, 0.001)]);
  k.add('frame', box(0.062, 0.0005, -0.0155, 0.022, 0.009, 0.004, 0.0015));
  k.add('steel', turn([[0, 0], [0, 0.005], [0.004, 0.005], [0.005, 0.004], [0.005, 0]], 0.012, 0, 12, 'z', -0.05).translate(0, 0, 0.0178));
  // shroud: two vented side plates joined by top and bottom bars; the barrel shows through
  const SH = [[0.2, 0.007, 0.003], [0.345, 0.007, 0.004], [0.352, 0.014, 0.003], [0.352, 0.04, 0.003], [0.345, 0.046, 0.004], [0.2, 0.046, 0.003]];
  k.add('frame', plates(SH, 0.011, 0.0152, { bevel: 0.0014, holes: row(5, 0.027, 0, (dx) => pill(0.224 + dx, 0.0265, 0.019, 0.0095)) }));
  k.add('frame', [prism([[-0.0152, 0.0395], [0.0152, 0.0395], [0.0152, 0.044, 0.002], [0.011, 0.047, 0.002], [-0.011, 0.047, 0.002], [-0.0152, 0.044, 0.002]], 0.2, 0.35, 'x', { bevel: 0.0008 }),
    prism([[-0.0152, 0.013], [0.0152, 0.013], [0.0152, 0.009, 0.002], [0.012, 0.006, 0.002], [-0.012, 0.006, 0.002], [-0.0152, 0.009, 0.002]], 0.2, 0.35, 'x', { bevel: 0.0008 })]);
  k.add('steel', turn([[0.19, 0], [0.19, 0.0078], [0.356, 0.0078], [0.358, 0.0098], [0.366, 0.0098], [0.368, 0.0082], [0.376, 0.0082], [0.378, 0.0112], [0.398, 0.0112], [0.4, 0.0098], [0.4, 0.0066], [0.384, 0.006], [0.384, 0]], 0.0265, 0, 20), 0.9);
  k.add('glow', turn([[0.3845, 0], [0.3845, 0.0058], [0.3852, 0.0058], [0.3852, 0]], 0.0265, 0, 14));
  for (let i = 0; i < 3; i++) k.add('metal', box(0.388, 0.0265 + Math.cos(i * 2.094) * 0.0122, Math.sin(i * 2.094) * 0.0122, 0.02, 0.0034, 0.0034, 0.001));
  k.add('rubber', box(0.275, 0.0035, 0, 0.11, 0.007, 0.027, 0.003));
  // top rail and reflex sight
  k.rail(-0.016, 0.34, 0.0468, 0.0205);
  k.add('metal', [box(0.052, 0.0585, 0, 0.05, 0.008, 0.026, 0.002), prism([[-0.0165, 0.0615, 0.004], [0.0165, 0.0615, 0.004], [0.0165, 0.092, 0.007], [-0.0165, 0.092, 0.007]], 0.058, 0.076, 'x', { bevel: 0.001, holes: [[[-0.0135, 0.0655, 0.003], [0.0135, 0.0655, 0.003], [0.0135, 0.0885, 0.005], [-0.0135, 0.0885, 0.005]]] })]);
  k.add('glass', box(0.067, 0.077, 0, 0.0006, 0.023, 0.027, 0.0001));
  k.add('dot', box(0.0672, 0.0772, 0, 0.0004, 0.0016, 0.0016, 0.0002));
  k.add('steel', turn([[0, 0], [0, 0.0045], [0.005, 0.0045], [0.0058, 0.0036], [0.0058, 0]], 0.0585, 0, 12, 'z', 0.04).translate(0, 0, 0.013));
  k.add('frame', box(0.03, 0.061, 0, 0.012, 0.012, 0.018, 0.003));
  // rear ammunition gauge facing the shooter, skeleton stock, butt pad
  k.add('dark', box(-0.0745, 0.022, 0, 0.001, 0.02, 0.022, 0.0004));
  k.add('frame', plate([[-0.07, 0.038, 0.004], [-0.07, 0.004, 0.004], [-0.12, -0.008, 0.008], [-0.222, -0.05, 0.008], [-0.236, -0.046, 0.004], [-0.236, 0.036, 0.006], [-0.2, 0.046, 0.008], [-0.11, 0.044, 0.004]], -0.011, 0.011, { bevel: 0.002, holes: [[[-0.13, 0.008, 0.008], [-0.205, -0.024, 0.008], [-0.205, 0.024, 0.008], [-0.13, 0.026, 0.006]]] }));
  k.add('rubber', [box(-0.238, -0.005, 0, 0.008, 0.094, 0.026, 0.0035), box(-0.16, 0.0475, 0, 0.08, 0.006, 0.024, 0.0028)]);
  k.add('rubber', cable([[0.19, 0.012, 0.0185], [0.2, 0.004, 0.021], [0.225, 0.001, 0.0195], [0.245, 0.005, 0.016]], 0.0026));
  for (const z of [-1, 1]) { k.screw(-0.055, 0.012, z * 0.0178, 0.0024, z).screw(0.185, 0.012, z * 0.0178, 0.0024, z).screw(0.185, 0.04, z * 0.0178, 0.002, z).screw(-0.03, 0.042, z * 0.0178, 0.002, z).screw(0.21, 0.04, z * 0.0152, 0.0019, z).screw(0.34, 0.04, z * 0.0152, 0.0019, z).screw(0.34, 0.013, z * 0.0152, 0.0019, z); }
  for (const z of [-1, 1]) k.label('pulse', 0.016, 0.0125, z * 0.0178, 0.0062, z).label('cgr', 0.13, 0.0395, z * 0.0178, 0.0058, z).label('serialB', 0.146, 0.0128, z * 0.0178, 0.0034, z).label('arrowCell', 0.118, -0.006, z * 0.0135, 0.0058, z).label('emitter', 0.3, 0.0105, z * 0.0152, 0.0034, z);
  k.label('hazard', -0.045, 0, 0.0468, 0.005, 0);
  blockCell(c, 0.0225, 0.078, 0.058);
  done(group, { body: k, cell: c }, mats);
  group.userData.cell.position.set(0.128, -0.036, 0); group.userData.cell.rotation.z = -0.1;
  // ammunition gauge: a bar that shortens as the cell empties
  const gauge = new THREE.Mesh(box(0, 0, 0, 0.0008, 0.0145, 0.0175, 0.0003), mats.glow); gauge.position.set(-0.0752, 0.022, 0); gauge.frustumCulled = false; group.add(gauge);
  return {
    id: 'carbine', group, mats, cell: group.userData.cell, cellHome: [0.128, -0.036, 0], cellRot: -0.1, gauge,
    muzzle: [0.403, 0.0265, 0], sightY: 0.0772, adsZ: -0.2, hip: { pos: [0.108, -0.142, -0.3], rot: [0.02, 0.06, 0] },
    gripL: { pos: [0.266, -0.016, -0.062], x: [0.25, 0.1, 0.96], y: [0.05, -1, 0.12] },
    cellHand: { pos: [-0.012, -0.1, -0.066], x: [0.2, 0.1, 0.97], y: [0, -1, 0] }, flash: 1, reloadStyle: 'under',
  };
}
