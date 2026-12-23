// ZERO HOUR - sector `substation` (designer SUBSTATION): Breakwater Substation, rect [56, -31, 112, 31].
//
// A walled 33 kV switchyard on gravel. North is -Z. Reading the plan from the Harbor gate (84, 31) northwards:
//   - the SPINE: a concrete road under the bus gantry (four lattice portals at z = -22, -8, 6, 20 carrying three
//     bus bars on insulator strings), ending at the cable sealing ends where Conduit 7's feeders surface;
//   - BAY 1 west of the spine (pad x 62..78, z -6..10), BAY 2 east (pad x 92..108, z -8..8), BAY 3 north-east
//     (pad x 92..108, z -28..-13, one large unit between two firewalls). Each bay has its transformers,
//     a disconnect stand, flood masts and a control kiosk with the bay terminal (m4.bay1/2/3);
//   - the CONTROL HUT in the south-east (./substation/hut.js) with the master breaker m4.master;
//   - capacitor banks and reactors in a fenced corner (north-west), the laydown yard (south-west), the gantry
//     landing from the garage roof with its stair tower on the west wall (deck y = 9.6, x 56..60, z 10..14);
//   - cable trenches under grates: a trunk along the spine with branches to Bay 1 and to the hut. Four hatches
//     are open: drop in, crouch, and cross the yard out of sight.
//
// Power. Besides the sector zone `substation` (yard floods, perimeter lamps, hut lighting) the yard has four
// zones of its own: `substation.bay1`, `.bay2`, `.bay3` (floods, beacons, status lamps, hum and arcing of one
// bay; switched on when its terminal is solved) and `substation.bus` (set when all three bays are in: bus
// marker lamps, the hut's standby lamps, and the supply to the master breaker terminal). They are ordinary
// power flags (`power.substation.bay1` ...), so saves and checkpoints carry them.
//
// Ids: doors sub.maingate (opens from the release box inside), sub.sidegate, sub.hut.w, sub.hut.n; caches
// sub.cache.yard, sub.cache.caps (math lock); logs sub.log.shift, sub.log.lineman; terminals m4.bay1..3, m4.master.
// Anchors: m4.start, m4.sidegate, m4.landing, m4.bay1..3, m4.master, m4.hut, m4.supply.a/b, m4.turret.n/s,
// m4.spawn.<nw|n|ne|e|se|s|sw>, m4.gate.release, m4.cine.*; spawn groups ambient.substation and m4.yard.
import * as THREE from 'three';
import { createParts } from './substation/equipment.js';
import { buildHut, HUT, HUT_H } from './substation/hut.js';

const X0 = 56, Z0 = -31, X1 = 112, Z1 = 31, L = 0.15, WALL_H = 3.4;
const PAD1 = [62, -6, 78, 10], PAD2 = [92, -8, 108, 8], PAD3 = [92, -28, 108, -13];
const ROAD = [82.5, -24, 88.5, 30.6], LANE = [57, -11, 82.5, -9];
const TRUNK = [80.4, -22, 81.9, 18], BR_A = [74, -0.75, 80.4, 0.75], BR_B = [81.9, 11.25, 96, 12.75], TRENCH = [TRUNK, BR_A, BR_B], TD = 1.45;
const HATCHES = [[80.4, -22, 81.9, -19.6], [80.4, 15.6, 81.9, 18], [74, -0.75, 76.4, 0.75], [93.6, 11.25, 96, 12.75]];
const BUS_X = [81.5, 84, 86.5], BUS_Y = 6.5, PORTAL_Z = [-22, -8, 6, 20], COL_X = [79, 89];
const BAY_ZONES = ['substation.bay1', 'substation.bay2', 'substation.bay3'], BUS_ZONE = 'substation.bus';
const BAY_TERMINALS = ['m4.bay1', 'm4.bay2', 'm4.bay3'];
const OWN_ZONES = [...BAY_ZONES, BUS_ZONE];
const arr = (v) => [v.x, v.y, v.z];
const aim = (from, to) => { const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };

/** Gravel with the pads, the spine road and the lane cut out of it, so nothing lies coplanar. */
function ground(kit) {
  kit.ground({ rect: [X0, Z0, X1, Z1], mat: 'gravel', holes: [PAD1, PAD2, PAD3, ROAD, LANE, HUT, ...TRENCH] });
  for (const r of [PAD1, PAD2, PAD3]) kit.slab({ rect: r, y: L, thick: 0.3, mat: 'concrete', holes: TRENCH });
  kit.slab({ rect: ROAD, y: L, thick: 0.3, mat: 'concrete_dirty', holes: TRENCH });
  kit.slab({ rect: LANE, y: L, thick: 0.3, mat: 'concrete_dirty', holes: TRENCH });
  // painted walkways and keep-clear boxes
  const y = L;
  for (const x of [ROAD[0] + 0.25, ROAD[2] - 0.25]) kit.roadLine({ from: [x, ROAD[1] + 0.3], to: [x, ROAD[3] - 0.4], color: 'yellow', width: 0.12, y });
  kit.roadLine({ from: [85.5, -23], to: [85.5, 29.5], color: 'white', width: 0.1, dash: [1.6, 2.4], y });
  for (const z of [LANE[1] + 0.2, LANE[3] - 0.2]) kit.roadLine({ from: [LANE[0] + 0.3, z], to: [LANE[2] - 0.2, z], color: 'yellow', width: 0.1, y });
  kit.roadBox({ rect: [66.6, -5.3, 71.4, 0.3], color: 'yellow', y }); kit.roadBox({ rect: [66.6, 2.7, 71.4, 8.3], color: 'yellow', y });
  kit.roadBox({ rect: [98.6, -7.3, 103.4, -1.7], color: 'yellow', y }); kit.roadBox({ rect: [98.6, 0.7, 103.4, 6.3], color: 'yellow', y });
  kit.roadBox({ rect: [97.6, -24.1, 104.8, -16.9], color: 'yellow', y });
  kit.sign({ text: 'BAY 1', pos: [76.4, L, -3.6], facing: 'w', style: 'stencil', flat: true, height: 1.0, width: 2.6, color: '#d8c24a' });
  kit.sign({ text: 'BAY 2', pos: [93.6, L, 5.2], facing: 'e', style: 'stencil', flat: true, height: 1.0, width: 2.6, color: '#d8c24a' });
  kit.sign({ text: 'BAY 3', pos: [93.6, L, -15.2], facing: 'e', style: 'stencil', flat: true, height: 1.0, width: 2.6, color: '#d8c24a' });
  kit.sign({ text: 'KEEP CLEAR', pos: [85.5, L, 27.4], facing: 'n', style: 'stencil', flat: true, height: 0.9, width: 4.2, color: '#d9d5c8' });
  kit.sign({ text: 'CONTROL', pos: [91.2, L, 16.6], facing: 'e', style: 'stencil', flat: true, height: 0.7, width: 2.8, color: '#d9d5c8' });
  // wear: oil under the transformers, stains, cracks, standing water from the afternoon's rain
  for (const [x, z, s] of [[69, -2.4, 3.4], [69.3, 5.6, 3.0], [101, -4.6, 3.2], [100.8, 3.4, 3.4], [101.2, -20.4, 4.4]]) kit.decal('oil', { pos: [x, L, z], size: s, rot: x * 31 });
  for (const [x, z, s] of [[85, 4, 4.5], [86.2, -14, 3.6], [84.2, 22, 4], [70, -10, 3], [95, 10, 2.6]]) kit.decal('stain', { pos: [x, L, z], size: s, rot: z * 17, opacity: 0.5 });
  for (const [x, z, s] of [[84.6, 15, 3.2], [87, -5, 2.8], [72, 8.4, 2.6], [104.5, -26, 3], [63.5, -10, 2.4]]) kit.decal('crack', { pos: [x, L, z], size: s, rot: x * 13 });
  kit.decal('tiremarks', { pos: [85.4, L, 24], size: [2.6, 6], rot: 4, opacity: 0.5 });
  kit.puddle({ pos: [86.6, L, 9.2], size: [2.6, 1.5] }); kit.puddle({ pos: [83.6, L, -12.4], size: [1.9, 1.2], rot: 30 }); kit.puddle({ pos: [75.2, L, 12.6], size: [2.4, 1.6], rot: 70 });
  kit.puddle({ pos: [94.6, L, -10.4], size: [2.2, 1.3], rot: 15 }); kit.puddle({ pos: [66, L, -13.2], size: [2.8, 1.4], rot: -20 });
  kit.prop('weeds', { pos: [57.2, L, 1.2] }); kit.prop('weeds', { pos: [110.9, L, -11.5] }); kit.prop('weeds', { pos: [78.6, L, -29.8] }); kit.prop('weeds', { pos: [57.3, L, 29.8] }); kit.prop('weeds', { pos: [110.8, L, 29.6] });
}

/** Concrete panel wall on three and a half sides, railings either side of the main gate, both gates, razor wire. */
function perimeter(kit, G, P) {
  const C = kit.core, F = kit.F, { GALV, STEEL, DARK, RED } = P.mats;
  const wall = (from, to) => kit.wall({ from, to, y0: L, height: WALL_H, thick: 0.4, mat: 'concrete_panel', matBack: 'concrete_panel', cap: { mat: 'concrete', over: 0.05, height: 0.1 }, base: { height: 0.45, mat: 'concrete_dirty', out: 0.04 } });
  wall([56.2, 30.6], [56.2, -8.5]); wall([56.2, -11.5], [56.2, -30.6]);        // west, with the side gate gap
  wall([56, -30.8], [112, -30.8]);                                             // north
  wall([111.8, -30.6], [111.8, 30.6]);                                         // east
  wall([112, 30.8], [92, 30.8]); wall([76, 30.8], [56, 30.8]);                 // south, either side of the railings
  kit.fence({ type: 'bars', path: [[92, 30.8], [87.35, 30.8]], height: 3.2 }); kit.fence({ type: 'bars', path: [[80.65, 30.8], [76, 30.8]], height: 3.2 });
  for (const x of [80.65, 87.35]) { kit.column({ pos: [x, L, 30.65], height: 3.9, size: 0.7, mat: 'concrete', capital: true }); kit.light({ kind: 'post', pos: [x, L + 4.12, 30.65], intensity: 70, range: 13 }); C.box(DARK, x, L + 4.0, 30.65, 0.3, 0.16, 0.3, 0, F.ALL); }
  // razor wire on brackets along the wall tops
  const top = L + WALL_H + 0.1;
  const wire = (a, b, nx, nz) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; kit._strut(GALV, [x, top, z], [x + nx * 0.22, top + 0.42, z + nz * 0.22], 0.035, 0.035, false); }
    C.flags({ shadow: false }, () => { for (const k of [0.45, 0.72, 1]) C.cyl(GALV, [a[0] + nx * 0.22 * k, top + 0.42 * k, a[1] + nz * 0.22 * k], [b[0] + nx * 0.22 * k, top + 0.42 * k, b[1] + nz * 0.22 * k], 0.009, 0.009, { segs: 3, caps: 0 }); });
  };
  wire([56.2, 30.6], [56.2, -30.6], -1, 0); wire([56.4, -30.8], [111.6, -30.8], 0, -1); wire([111.8, -30.6], [111.8, 30.6], 1, 0); wire([111.6, 30.8], [92.2, 30.8], 0, 1); wire([75.8, 30.8], [56.4, 30.8], 0, 1);

  // main gate on Harbor: locked from the street, released from the box on the west pillar inside
  kit.door({ id: 'sub.maingate', pos: [84, L, 30.2], facing: 's', type: 'gate', width: 6, height: 3.0, locked: true });
  C.box(DARK, 80.65, L + 1.3, 30.24, 0.34, 0.46, 0.12, 0, F.ALL); C.box(RED, 80.65, L + 1.36, 30.17, 0.1, 0.1, 0.04, 0, F.ALL);
  const led = C.indicator([80.65, L + 1.18, 30.175], [0.16, 0.035, 0.012], 0, 0xff3a2a, 1.6);
  kit.sign({ text: 'GATE RELEASE', pos: [80.65, L + 1.66, 30.288], facing: 'n', style: 'plate', height: 0.1, width: 0.42 });
  kit.anchor('m4.gate.release', [80.9, L, 29.3], 160);
  const gate = () => G.world?.door?.('sub.maingate');
  const syncLed = () => C.setIndicator(led, gate()?.locked ? 0xff3a2a : 0x39ff7a, 1.6);
  G.interact?.add({ id: 'sub.gate.release', pos: [80.65, L + 1.3, 30.12], radius: 2.4, size: 0.4,
    prompt: () => (gate()?.isOpen ? 'Close main gate' : 'Release main gate'),
    onUse: () => { const d = gate(); if (!d) return false; if (d.isOpen) { d.close(); return true; } d.unlock(); d.open(); syncLed(); return true; } });
  G.bus.on('flags:restored', syncLed); G.bus.on('session:start', syncLed);
  // street face: the site board, warning plates, Castellan's notice
  kit.sign({ text: 'BREAKWATER SUBSTATION\nCALDER GRID  33 kV', pos: [70, L + 2.2, 31.014], facing: 's', style: 'info', height: 0.9, width: 4.4 });
  kit.sign({ text: 'SECURED BY CASTELLAN', pos: [96.2, L + 2.3, 31.014], facing: 's', style: 'castellan', height: 0.34, width: 2.6 });
  kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [80.65, L + 2.0, 31.012], facing: 's', style: 'danger', height: 0.5, width: 0.62 });
  kit.sign({ text: 'NO ENTRY\nAUTHORISED STAFF', pos: [87.35, L + 2.0, 31.012], facing: 's', style: 'warning', height: 0.5, width: 0.62 });
  for (const x of [62, 100, 108]) kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [x, L + 1.9, 31.014], facing: 's', style: 'danger', height: 0.5, width: 0.9 });
  for (const x of [64, 78, 92, 106]) kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [x, L + 1.9, -31.014], facing: 'n', style: 'danger', height: 0.5, width: 0.9 });
  for (const z of [-22, -2, 20]) kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [112.014, L + 1.9, z], facing: 'e', style: 'danger', height: 0.5, width: 0.9 });
  for (const z of [-24, 4, 24]) kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [55.986, L + 1.9, z], facing: 'w', style: 'danger', height: 0.5, width: 0.9 });
  kit.decal('leak', { pos: [66, L + 1.9, 31.012], normal: [0, 0, 1], size: [1.2, 3] }); kit.decal('grime', { pos: [102, L + 1.2, 31.012], normal: [0, 0, 1], size: [3, 2.2] });
  kit.decal('leak', { pos: [55.988, L + 1.9, 14], normal: [-1, 0, 0], size: [1.2, 3] }); kit.decal('grime', { pos: [55.988, L + 1.2, -20], normal: [-1, 0, 0], size: [3, 2.2] });

  // side gate on Coil Alley: a chainlink leaf that slides along the inside of the wall
  kit.door({ id: 'sub.sidegate', pos: [56.52, L, -10], facing: 'w', type: 'gate', width: 3, height: 2.8, prompt: 'Open side gate' });
  kit.box({ size: [0.4, 0.5, 3.0], pos: [56.2, L + 2.9, -10], mat: { name: 'metal_painted', color: '#3a4046', roughness: 0.6 } });
  kit.sign({ text: 'SERVICE GATE 2', pos: [55.986, L + 3.15, -10], facing: 'w', style: 'plate', height: 0.2, width: 1.5 });
  kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [55.986, L + 1.9, -12.6], facing: 'w', style: 'danger', height: 0.5, width: 0.9 });
  kit.light({ kind: 'emergency', pos: [55.9, L + 3.2, -8.1] });
  kit.light({ kind: 'wall', pos: [56.46, L + 3.0, -12.2], facing: 'e', intensity: 20, range: 9 });
  kit.anchor('m4.sidegate', [54.6, L, -10], -90);
  // perimeter lamps on the inside faces
  for (const x of [64, 78, 92, 106]) kit.light({ kind: 'wall', pos: [x, L + 3.0, -30.54], facing: 's', intensity: 18, range: 9 });
  for (const z of [-20, 12]) kit.light({ kind: 'wall', pos: [111.54, L + 3.0, z], facing: 'w', intensity: 18, range: 9 });
  for (const z of [-22, 20, 27]) kit.light({ kind: 'wall', pos: [56.46, L + 3.0, z], facing: 'e', intensity: 18, range: 9 });
  for (const x of [62, 72, 104]) kit.light({ kind: 'wall', pos: [x, L + 3.0, 30.54], facing: 'n', intensity: 18, range: 9 });
  return { STEEL };
}

/** The spine: four portals, three bus bars on strings, cable sealing ends and arresters at the north end. */
function bus(kit, P) {
  const C = kit.core, F = kit.F, { ALU, GALV } = P.mats, strings = [];
  for (const z of PORTAL_Z) {
    for (const x of COL_X) {
      C.box(P.mats.CONC, x, L + 0.15, z, 1.5, 0.3, 1.5, 0, F.NOBOTTOM);
      P.lattice([x, L + 0.3, z], 9.0, 0.95, 0.62, { panels: 6 });
      C.cyl(GALV, [x, L + 9.3, z], [x, L + 10.9, z], 0.03, 0.01, { segs: 5, caps: 2 });
      kit.sign({ text: 'DANGER\n33 000 VOLTS', pos: [x + (x < 84 ? 0.5 : -0.5), L + 1.7, z], facing: x < 84 ? 'e' : 'w', style: 'danger', height: 0.42, width: 0.6, backing: true });
      P.glow(BUS_ZONE, 0x8fd8ff, x + (x < 84 ? 0.5 : -0.5), L + 2.3, z, 0.04, 0.1, 0.36);
    }
    P.truss([COL_X[0], L + 8.2, z], [COL_X[1], L + 8.2, z], 0.85, 0.7);
    for (const x of BUS_X) strings.push(P.string([x, L + 8.2, z], 1.6));
    kit.light({ kind: 'wall', pos: [COL_X[z === -8 || z === 20 ? 0 : 1] + (z === -8 || z === 20 ? 0.52 : -0.52), L + 4.4, z], facing: z === -8 || z === 20 ? 'e' : 'w', zone: BUS_ZONE, color: 0xa8d8ff, intensity: 16, range: 10 });
  }
  for (const x of BUS_X) C.cyl(ALU, [x, BUS_Y, PORTAL_Z[0] - 0.7], [x, BUS_Y, PORTAL_Z[3] + 0.7], 0.055, 0.055, { segs: 8 });
  const ends = BUS_X.map((x) => P.sealingEnd({ pos: [x, L, -25.6], arrester: -1.6 }));
  ends.forEach((e, i) => kit.cable({ from: e.top, to: [BUS_X[i], BUS_Y, PORTAL_Z[0] - 0.7], sag: 0.25, radius: 0.02 }));
  kit.sign({ text: 'CONDUIT 7 FEEDERS\nLIVE CABLE BELOW', pos: [84, L + 0.5, -24.7], facing: 's', style: 'warning', height: 0.46, width: 1.7, backing: true });
  C.box(GALV, 84, L + 0.25, -24.73, 0.06, 0.5, 0.04, 0, F.SIDES);
  return { strings, ends };
}

/** One transformer bay: units, firewall(s), disconnect stand(s), kiosk, flood masts, droppers. Returns arc point pairs. */
function bay(kit, P, n, o) {
  const C = kit.core, F = kit.F, zone = BAY_ZONES[n - 1], arcs = [], HAZ = P.mats.HAZ;
  const units = [];
  if (o.scale) kit.at({ pos: [o.units[0][0], L, o.units[0][1]], scale: o.scale }, () => units.push(P.transformer({ pos: [0, 0, 0], rotY: o.rotY, zone, name: `T${n}  132/33 kV` })));
  else o.units.forEach((u, i) => units.push(P.transformer({ pos: [u[0], L, u[1]], rotY: o.rotY, zone, name: `T${n}${'AB'[i]}  33/11 kV` })));
  for (const w of o.firewalls) {
    const [x0, z0, x1, z1] = w, h = o.wallH ?? 4.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, alongX = x1 - x0 > z1 - z0;
    kit.box({ size: [x1 - x0, h, z1 - z0], pos: [cx, L, cz], mat: 'concrete' });
    kit.box({ size: [x1 - x0 + 0.1, 0.12, z1 - z0 + 0.1], pos: [cx, L + h, cz], mat: 'concrete_dirty', collide: false });
    for (const e of [0, 1]) { const ex = alongX ? (e ? x1 + 0.006 : x0 - 0.006) : cx, ez = alongX ? cz : (e ? z1 + 0.006 : z0 - 0.006); C.box(HAZ, ex, L + 0.9, ez, alongX ? 0.012 : x1 - x0, 1.8, alongX ? z1 - z0 : 0.012, 0, F.ALL, 0.5); }
    const sx = alongX ? cx : (o.rotY > 0 ? x1 + 0.014 : x0 - 0.014), fz = alongX ? null : cz;
    if (alongX) { kit.sign({ text: 'BAY ' + n, pos: [cx, L + 3.2, z0 - 0.014], facing: 'n', style: 'stencil', height: 1.1, width: 3.2, color: '#2a2f33' }); kit.sign({ text: 'BAY ' + n, pos: [cx, L + 3.2, z1 + 0.014], facing: 's', style: 'stencil', height: 1.1, width: 3.2, color: '#2a2f33' }); }
    else kit.sign({ text: 'BAY ' + n, pos: [sx, L + 3.2, fz], facing: o.rotY > 0 ? 'e' : 'w', style: 'stencil', height: 1.1, width: 3.2, color: '#2a2f33' });
    kit.decal('leak', { pos: [cx, L + h * 0.55, z0 - 0.012], normal: [0, 0, -1], size: [1.0, h * 0.8] }); kit.decal('grime', { pos: [cx + 1.5, L + 1.0, z1 + 0.012], normal: [0, 0, 1], size: [2.4, 1.8] });
    kit.cover([alongX ? x1 + 0.7 : cx + 0.9, L, alongX ? cz + 0.9 : z1 + 0.7]); kit.cover([alongX ? x0 - 0.7 : cx - 0.9, L, alongX ? cz - 0.9 : z0 - 0.7]);
  }
  // disconnect stands between the bus and the units, with droppers bus -> stand -> bushing
  const west = o.rotY > 0, bars = west ? BUS_X : [...BUS_X].reverse();
  o.stands.forEach((s, i) => {
    const tops = P.switchStand({ pos: [s[0], L, s[1]], rotY: o.rotY, spacing: o.scale ? 1.5 : 1.1, height: o.scale ? 2.7 : 2.3 });
    const u = units[Math.min(i, units.length - 1)];
    tops.forEach((t, k) => {
      kit.cable({ from: [bars[k], BUS_Y, t.z], to: arr(t), sag: 0.5, radius: 0.016 });
      kit.cable({ from: arr(t), to: arr(u.hv[k]), sag: 0.28, radius: 0.016 });
      C.box(P.mats.GALV, bars[k], BUS_Y, t.z, 0.14, 0.14, 0.14, 0, F.ALL);
    });
    arcs.push([tops[0], tops[1]], [tops[1], tops[2]]);
  });
  for (const u of units) { for (let k = 0; k < 3; k++) arcs.push([u.hv[k], u.horn[k]]); arcs.push([u.hv[0], u.hv[1]]); }
  // kiosk with the bay terminal
  P.kiosk({ pos: [o.kiosk[0], L, o.kiosk[1]], facing: west ? 'e' : 'w', id: BAY_TERMINALS[n - 1], zone, n, label: `BAY ${n} CONTROL`, puzzle: o.puzzle, prompt: `Bring Bay ${n} online` });
  const stand = [o.kiosk[0] + (west ? 1.05 : -1.05), L, o.kiosk[1]];
  kit.anchor('m4.bay' + n, stand, west ? 90 : -90);
  kit.light({ kind: 'hazard', pos: [o.kiosk[0] + (west ? -0.5 : 0.5), L + 2.48, o.kiosk[1]], zone, always: false, glow: 0.7 });
  kit.cover([o.kiosk[0] + (west ? -0.5 : 0.5), L, o.kiosk[1] + 2.0]); kit.cover([o.kiosk[0] + (west ? -0.5 : 0.5), L, o.kiosk[1] - 2.0]);
  // flood masts on the spine side, throwing light back onto the equipment
  for (const m of o.masts) P.floodMast({ pos: [m[0], L, m[1]], H: 7.2, zone, yaw: Math.PI / 2, aims: [aim([m[0], 7.2, m[1]], [m[2], 1.6, m[3]]), aim([m[0], 7.2, m[1]], [m[4], 0.4, m[5]])], range: 26, intensity: 58, color: 0xffeed8, pool: 5.5 });
  // the sparking contact: particles and their sound only while the bay is live
  const sp = units[0].horn[1];
  kit.emitter({ kind: 'sparks', pos: [sp.x, sp.y, sp.z], zone, burst: [2.5, 8, 10], sound: null });
  return { arcs, units, hum: units.map((u) => u.pos), spark: sp, kiosk: stand };
}

/** Cable trenches: concrete lining, grates, four open hatches with a step, cable runs, red lamps. */
function trench(kit, P) {
  const C = kit.core, F = kit.F, fl = L - TD, W = 0.15, GRATE = kit.mat('metal_grate'), { DARK, STEEL } = P.mats, RUB = kit.mat({ name: 'rubber', color: '#141517' });
  for (const r of TRENCH) kit.slab({ rect: r, y: fl, thick: 0.2, mat: 'concrete_dirty', faces: F.PY, map: false });
  const wall = (x0, z0, x1, z1) => kit.box({ size: [x1 - x0, TD, z1 - z0], pos: [(x0 + x1) / 2, fl, (z0 + z1) / 2], mat: 'concrete_dirty' });
  const [tx0, tz0, tx1, tz1] = TRUNK, [ax0, az0, ax1, az1] = BR_A, [bx0, bz0, bx1, bz1] = BR_B;
  wall(tx0, tz0, tx0 + W, az0); wall(tx0, az1, tx0 + W, tz1);
  wall(tx1 - W, tz0, tx1, bz0); wall(tx1 - W, bz1, tx1, tz1);
  wall(tx0 + W, tz0, tx1 - W, tz0 + W); wall(tx0 + W, tz1 - W, tx1 - W, tz1);
  wall(ax0, az0, ax1, az0 + W); wall(ax0, az1 - W, ax1, az1); wall(ax0, az0 + W, ax0 + W, az1 - W);
  wall(bx0, bz0, bx1, bz0 + W); wall(bx0, bz1 - W, bx1, bz1); wall(bx1 - W, bz0 + W, bx1, bz1 - W);
  // grates everywhere except the hatches
  for (const r of TRENCH) for (const [x0, z0, x1, z1] of kit._cut(r, HATCHES)) {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) continue;
    C.flags({ shadow: false }, () => C.quad(GRATE, [x0, L + 0.004, z1], [x1, L + 0.004, z1], [x1, L + 0.004, z0], [x0, L + 0.004, z0], { double: true }));
    C.colBox((x0 + x1) / 2, L - 0.02, (z0 + z1) / 2, x1 - x0, 0.05, z1 - z0, 0, 'grate');
    const alongZ = z1 - z0 > x1 - x0, len = alongZ ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(len / 1.5));
    for (let i = 0; i <= n; i++) { const t = i / n; if (alongZ) C.box(STEEL, (x0 + x1) / 2, L - 0.04, z0 + len * t, x1 - x0, 0.07, 0.06, 0, F.ALL); else C.box(STEEL, x0 + len * t, L - 0.04, (z0 + z1) / 2, 0.06, 0.07, z1 - z0, 0, F.ALL); }
  }
  // hatches: concrete stairs you can simply walk down and up, a yellow border, the lifted grate lying beside it
  const hatch = (h, foot, dir, lay) => {
    const [x0, z0, x1, z1] = h;
    kit.stairs({ from: [foot[0], fl, foot[1]], dir, width: 1.2, height: TD, steps: 5, run: 0.34, mat: 'concrete_dirty' });
    kit.roadBox({ rect: [x0 - 0.18, z0 - 0.18, x1 + 0.18, z1 + 0.18], color: 'yellow', width: 0.12, y: L });
    C.flags({ shadow: false }, () => C.quad(GRATE, [lay[0], L + 0.05, lay[3]], [lay[2], L + 0.05, lay[3]], [lay[2], L + 0.05, lay[1]], [lay[0], L + 0.05, lay[1]], { double: true }));
    C.box(STEEL, (lay[0] + lay[2]) / 2, L + 0.025, (lay[1] + lay[3]) / 2, lay[2] - lay[0], 0.05, lay[3] - lay[1], 0, F.SIDES);
  };
  hatch(HATCHES[0], [81.15, -20.15], 'n', [78.6, -21.9, 80.0, -20.2]);
  hatch(HATCHES[1], [81.15, 16.15], 's', [78.7, 16.3, 80.1, 18.0]);
  hatch(HATCHES[2], [75.85, 0], 'w', [74.1, -2.6, 75.8, -1.2]);
  hatch(HATCHES[3], [94.15, 12], 'e', [94.2, 9.4, 95.9, 10.8]);
  kit.sign({ text: 'CABLE TRENCH', pos: [79.3, L, -19.2], facing: 'e', style: 'stencil', flat: true, height: 0.4, width: 2.0, color: '#d8c24a' });
  kit.sign({ text: 'CABLE TRENCH', pos: [79.4, L, 15.4], facing: 'e', style: 'stencil', flat: true, height: 0.4, width: 2.0, color: '#d8c24a' });
  kit.prop('cone', { pos: [79.9, L, -19.6] }); kit.prop('cone', { pos: [82.2, L, 18.5] }); kit.prop('cone', { pos: [76.7, L, 1.1] }); kit.prop('cone', { pos: [93.3, L, 13.1] });
  // cable runs on brackets down one side, and the red lamps that show through the grates
  C.flags({ shadow: false }, () => {
    for (let i = 0; i < 3; i++) {
      const y = fl + 0.34 + i * 0.2;
      C.cyl(RUB, [tx1 - W - 0.07, y, tz0 + 0.2], [tx1 - W - 0.07, y, tz1 - 0.2], 0.04, 0.04, { segs: 5, caps: 0 });
      C.cyl(RUB, [ax0 + 0.2, y, az0 + W + 0.07], [ax1, y, az0 + W + 0.07], 0.04, 0.04, { segs: 5, caps: 0 });
      C.cyl(RUB, [bx0, y, bz0 + W + 0.07], [bx1 - 0.2, y, bz0 + W + 0.07], 0.04, 0.04, { segs: 5, caps: 0 });
    }
    for (let z = tz0 + 1; z < tz1; z += 2.4) C.box(DARK, tx1 - W - 0.09, fl + 0.55, z, 0.18, 0.62, 0.04, 0, F.ALL);
  });
  for (const p of [[81.15, -15.5], [81.15, -5], [81.15, 6.5], [77.4, 0], [88, 12], [92.5, 12]]) kit.light({ kind: 'emergency', pos: [p[0], L - 0.36, p[1]], intensity: 8, range: 6, pool: 1.6 });
  kit.zone('substation.trench', TRUNK, { ambience: 'underground', label: 'Cable Trench', y0: fl - 0.2, y1: L - 0.15 });
  kit.zone('substation.trench.a', BR_A, { ambience: 'underground', label: 'Cable Trench', y0: fl - 0.2, y1: L - 0.15 });
  kit.zone('substation.trench.b', BR_B, { ambience: 'underground', label: 'Cable Trench', y0: fl - 0.2, y1: L - 0.15 });
}

/** Gantry landing from the garage roof (the join in LEVELS.md) and the stair tower down to the yard. */
function landing(kit, P) {
  const C = kit.core, F = kit.F, { STEEL, GALV } = P.mats, RUB = kit.mat({ name: 'rubber', color: '#141517' });
  const D = 9.6, P2 = L + 3.15, P1 = L + 6.3, plate = 'diamond_plate';
  kit.slab({ rect: [56, 10, 60, 14], y: D, thick: 0.1, mat: plate, map: false });
  kit.slab({ rect: [56.4, 3.2, 60, 4.96], y: P1, thick: 0.1, mat: plate, map: false });
  kit.slab({ rect: [56.4, 10, 60, 11.8], y: P2, thick: 0.1, mat: plate, map: false });
  kit.stairs({ from: [59.2, L, 4.96], dir: 's', width: 1.4, height: 3.15, open: true });
  kit.stairs({ from: [57.4, P2, 10.0], dir: 'n', width: 1.4, height: 3.15, open: true });
  kit.stairs({ from: [59.2, P1, 4.96], dir: 's', width: 1.4, height: D - P1, open: true });
  // railings: deck (open to the gantry on the west, to the stair on the north), platforms
  kit.railing({ path: [[56.03, D, 11.2], [56.03, D, 10.03], [58.45, D, 10.03]], kick: true });
  kit.railing({ path: [[59.97, D, 10.03], [59.97, D, 13.97], [56.03, D, 13.97], [56.03, D, 12.8]], kick: true });
  kit.railing({ path: [[60, P1, 4.9], [60, P1, 3.23], [56.43, P1, 3.23], [56.43, P1, 4.9]], kick: true });
  kit.railing({ path: [[60, P2, 10.05], [60, P2, 11.77], [56.43, P2, 11.77], [56.43, P2, 10.05]], kick: true });
  // frame: six legs, ties and bracing
  const leg = (x, z, h) => { C.box(STEEL, x, L + h / 2, z, 0.14, h, 0.14, 0, F.SIDES); C.box(P.mats.CONC, x, L + 0.08, z, 0.4, 0.16, 0.4, 0, F.NOBOTTOM); C.colBox(x, L + h / 2, z, 0.16, h, 0.16, 0, 'metal'); };
  leg(56.52, 3.3, 6.25); leg(60.06, 3.3, 6.25); leg(56.52, 10.0, 9.4); leg(60.06, 10.0, 9.4); leg(56.52, 13.94, 9.4); leg(60.06, 13.94, 9.4);
  for (const y of [P2 - 0.12, P1 - 0.12, D - 0.14]) { kit._strut(STEEL, [60.06, y, y > P1 ? 10 : 3.3], [60.06, y, y > P1 ? 13.94 : 10], 0.1, 0.16); kit._strut(STEEL, [56.52, y, y > P1 ? 10 : 3.3], [56.52, y, y > P1 ? 13.94 : 10], 0.1, 0.16); }
  for (const [a, b] of [[[60.06, P2, 10], [60.06, D - 0.2, 13.94]], [[60.06, D - 0.2, 10], [60.06, P2, 13.94]], [[60.06, L + 0.3, 10], [60.06, P2 - 0.2, 13.94]], [[60.06, P2 - 0.2, 10], [60.06, L + 0.3, 13.94]], [[56.52, D - 0.3, 13.94], [60.06, P2 + 2, 13.94]], [[60.06, D - 0.3, 13.94], [56.52, P2 + 2, 13.94]]]) kit._strut(STEEL, a, b, 0.05, 0.05, false);
  // the feeder cables that came across on the gantry drop down the tower into the ground
  C.flags({ shadow: false }, () => { for (let i = 0; i < 3; i++) { const z = 13.3 + i * 0.16; C.cyl(RUB, [56.5, D - 0.25, z], [56.62, L, z], 0.045, 0.045, { segs: 5, caps: 0 }); } });
  C.box(GALV, 56.62, L + 0.3, 13.46, 0.26, 0.6, 0.6, 0, F.NOBOTTOM);
  kit.sign({ text: 'GANTRY TO KESSLER PARKING', pos: [59.3, D + 1.35, 13.96], facing: 'n', style: 'plate', height: 0.16, width: 1.9, backing: true });
  kit.sign({ text: 'YARD ACCESS', pos: [60.14, L + 2.1, 4.2], facing: 'e', style: 'info', height: 0.24, width: 1.3, backing: true });
  kit.light({ kind: 'hazard', pos: [58, D + 1.12, 13.97] });
  kit.light({ kind: 'wall', pos: [58.3, D - 0.22, 12], facing: 'e', intensity: 20, range: 10 });
  kit.light({ kind: 'emergency', pos: [58.3, P1 - 0.2, 4.1] });
  kit.anchor('m4.landing', [58, D, 12], -90);
}

/** North-west corner: capacitor banks and reactors behind chainlink, with the math-locked cache. */
function capacitors(kit, P) {
  const C = kit.core, F = kit.F, zone = 'substation';
  kit.slab({ rect: [61, -29.4, 75, -18.2], y: L + 0.06, thick: 0.12, mat: 'concrete', map: false, faces: F.NOBOTTOM });
  P.capBank({ pos: [67.2, L + 0.06, -26.4], length: 7.4, zone, name: 'CAPACITOR BANK C1' });
  P.capBank({ pos: [67.2, L + 0.06, -21.4], length: 7.4, zone, name: 'CAPACITOR BANK C2' });
  for (const z of [-27.6, -24.4, -21.2]) {                                      // air-core reactors on posts
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) P.post([73.2 + dx, L + 0.06, z + dz], 0.8, 0.09, 5);
    C.cyl(P.mats.PORC_G, [73.2, L + 0.9, z], [73.2, L + 2.0, z], 0.78, 0.78, { segs: 16 }); C.cyl(P.mats.DARK, [73.2, L + 0.92, z], [73.2, L + 2.02, z], 0.5, 0.5, { segs: 12, caps: 2 });
    for (let k = 0; k < 4; k++) C.box(P.mats.GALV, 73.2, L + 2.03, z, 1.6, 0.05, 0.07, k * Math.PI / 4, F.ALL);
    C.colBox(73.2, L + 1.05, z, 1.5, 2.1, 1.5, 0, 'metal');
  }
  kit.fence({ type: 'chainlink', path: [[60.6, -17.4], [75.8, -17.4], [75.8, -30.5]], height: 2.6, barbed: true, gaps: [[6.4, 9.4]] });
  kit.sign({ text: 'DANGER\nSTORED CHARGE', pos: [64.6, L + 1.5, -17.36], facing: 's', style: 'danger', height: 0.5, width: 1.0, double: true });
  kit.sign({ text: 'DANGER\nSTORED CHARGE', pos: [75.84, L + 1.5, -23], facing: 'e', style: 'danger', height: 0.5, width: 1.0, double: true });
  kit.cache({ id: 'sub.cache.caps', pos: [61.6, L, -19.4], facing: 'e', lock: 'math', loot: [{ kind: 'cell', amount: 60 }, { kind: 'core', amount: 1 }, { kind: 'credits', amount: 60 }] });
  kit.light({ kind: 'wall', pos: [56.46, L + 3.0, -26], facing: 'e', intensity: 18, range: 9 });
  kit.decal('scorch', { pos: [70.2, L + 0.07, -23.9], size: 2.2 });
}

/** South-west corner: the laydown yard. Container, reels, pallets, a fleet pickup, the open cache, the lineman's log. */
function laydown(kit, P) {
  const C = kit.core, F = kit.F, { STEEL, DARK, KIOSK } = P.mats;
  kit.prop('container', { pos: [66, L, 27.6], rotY: 0, color: '#4d6a7a' });
  kit.prop('cable_reel', { pos: [72.6, L, 17.4], rotY: 20 }); kit.prop('cable_reel', { pos: [74.9, L, 18.6], rotY: 75 }); kit.prop('cable_reel', { pos: [73.4, L, 20.6], rotY: 140, scale: 0.8 });
  kit.prop('pallet', { pos: [63.4, L, 17.2], rotY: 8 }); kit.prop('crate', { pos: [63.4, L + 0.14, 17.2], rotY: 12 }); kit.prop('pallet', { pos: [65.4, L, 16.9], rotY: -5 }); kit.prop('crate', { pos: [61.6, L, 18.6], rotY: 40 }); kit.prop('crate', { pos: [61.5, L, 20.1], rotY: 3 });
  kit.prop('generator', { pos: [61.6, L, 25.4], rotY: 90 }); kit.prop('barrel', { pos: [70.4, L, 28.9] }); kit.prop('barrel', { pos: [71.3, L, 29.2] }); kit.prop('tire_stack', { pos: [76.4, L, 29.2] });
  kit.vehicle('pickup', { pos: [72.6, L, 25.6], rotY: 100, color: '#d6d0bd' });
  kit.prop('cone', { pos: [75.6, L, 23.4] }); kit.prop('cone', { pos: [69.6, L, 23.2] }); kit.prop('sandbags', { pos: [77.6, L, 21.4], rotY: 90 });
  // workbench under a lamp, with the lineman's log
  C.box(STEEL, 68.6, L + 0.86, 15.2, 2.0, 0.06, 0.8, 0, F.ALL); for (const dx of [-0.92, 0.92]) C.box(STEEL, 68.6 + dx, L + 0.42, 15.2, 0.06, 0.84, 0.74, 0, F.SIDES); C.box(DARK, 68.6, L + 0.3, 15.2, 1.8, 0.04, 0.7, 0, F.ALL);
  C.box(KIOSK, 68.0, L + 1.0, 15.05, 0.5, 0.22, 0.3, 0, F.ALL); C.colBox(68.6, L + 0.45, 15.2, 2.0, 0.9, 0.8, 0, 'metal');
  kit.log({ id: 'sub.log.lineman', pos: [69.1, L + 0.89, 15.25], facing: 200, title: 'Left on the workbench',
    text: 'Imre, line crew. We were pulling new feeder cable across the gantry from Kessler Parking when the Custodians walked in and stood on our drums. Polite as anything. "Work is suspended for your safety." Then the lights went, bay by bay. My truck is still in the yard and my daughter has the spare keys, so if you are reading this, the cells in the cache are yours. Get the lamps back on.' });
  kit.cache({ id: 'sub.cache.yard', pos: [70.6, L, 15.2], facing: 's', lock: null, loot: [{ kind: 'cell', amount: 40 }, { kind: 'medkit', amount: 1 }, { kind: 'credits', amount: 25 }] });
  kit.light({ kind: 'wall', pos: [68.6, L + 2.6, 14.6], facing: 's', intensity: 16, range: 8, fixture: false });
  kit.decal('oil', { pos: [72.4, L, 26.2], size: 2.6, rot: 40 }); kit.decal('stain', { pos: [64, L, 22], size: 3.4, opacity: 0.5 });
  kit.cover([64.2, L, 25.9]); kit.cover([70, L, 27.2]); kit.cover([75.4, L, 17.2]);
}

/** Things that stand in the open: lightning masts with the yard floods, barriers, sentry plates, resupply cases, small plant. */
function yard(kit, P) {
  const C = kit.core, F = kit.F, { DARK, KIOSK, HAZ, GALV, CONC } = P.mats;
  const M = (pos, targets) => P.mast({ pos, H: 21, floodY: 12.5, aims: targets.map((t) => aim([pos[0], 12.5, pos[2]], t)), zone: 'substation', color: 0xfff1dc });
  M([58.9, L, -28.8], [[70, 0, -12], [84, 0, -16]]); M([110.2, L, -29.4], [[100, 0, -14], [86, 0, -6]]);
  M([110.2, L, 11.2], [[95, 0, 4], [86, 0, 16]]); M([58.9, L, 28.9], [[70, 0, 16], [84, 0, 8]]);
  // jersey barriers stagger the spine into three stretches
  kit.fence({ type: 'jersey', path: [[85.2, 14.6], [88.3, 14.6]], stripe: true }); kit.fence({ type: 'jersey', path: [[82.7, -2.4], [85.8, -2.4]], stripe: true }); kit.fence({ type: 'jersey', path: [[85.2, -15.4], [88.3, -15.4]], stripe: true });
  kit.fence({ type: 'jersey', path: [[89.6, 9.2], [89.6, 12.6]], stripe: true }); kit.fence({ type: 'jersey', path: [[78.4, -13.2], [78.4, -16.2]], stripe: true });
  for (const p of [[86.7, 15.5], [84.2, -1.5], [86.7, -14.5], [90.4, 10.9], [77.6, -14.7]]) kit.cover([p[0], L, p[1]]);
  // Castellan sentry plates: where the turrets deploy
  for (const [name, z, yaw] of [['n', -19, 180], ['s', 25, 0]]) {
    C.box(DARK, 85.5, L + 0.03, z, 1.5, 0.06, 1.5, 0, F.NOBOTTOM); C.box(HAZ, 85.5, L + 0.062, z, 1.5, 0.004, 1.5, 0, F.PY, 0.5); C.cyl(GALV, [85.5, L + 0.06, z], [85.5, L + 0.09, z], 0.5, 0.5, { segs: 12, caps: 2 });
    C.colBox(85.5, L + 0.03, z, 1.5, 0.06, 1.5, 0, 'metal');
    kit.anchor('m4.turret.' + name, [85.5, L + 0.09, z], yaw);
  }
  kit.sign({ text: 'CASTELLAN SENTRY POST', pos: [85.5, L, -17.9], facing: 's', style: 'stencil', flat: true, height: 0.26, width: 1.9, color: '#c8361f' });
  kit.sign({ text: 'CASTELLAN SENTRY POST', pos: [85.5, L, 23.9], facing: 'n', style: 'stencil', flat: true, height: 0.26, width: 1.9, color: '#c8361f' });
  // field resupply cases (the mission fills them between waves)
  for (const [name, x, z, yaw] of [['a', 78.3, 13.0, 90], ['b', 94.3, 16.2, -90]]) kit.at({ pos: [x, L, z], rotY: yaw }, () => {
    C.box(KIOSK, 0, 0.3, 0, 1.3, 0.6, 0.7, 0, F.NOBOTTOM); C.box(DARK, 0, 0.3, -0.352, 1.1, 0.08, 0.01, 0, F.NZ); kit._strut(KIOSK, [0, 0.6, 0.35], [0, 1.1, 0.62], 1.3, 0.05);
    kit.sign({ text: 'CALDER GRID\nFIELD RESUPPLY', pos: [0, 0.42, -0.356], facing: 0, style: 'stencil', height: 0.24, width: 0.9, color: '#2a2f35' });
    P.glow('always', 0xffb02e, 0.5, 0.62, -0.25, 0.1, 0.05, 0.1);
    C.colBox(0, 0.3, 0, 1.3, 0.6, 0.7, 0, 'metal');
    kit.light({ kind: 'hazard', pos: [-0.5, 0.66, -0.25], glow: 0.5 });
    kit.anchor('m4.supply.' + name, [0, 0, -1.1], 180);
  });
  // auxiliary plant in the north strip: earthing transformer, marshalling boxes, a spare bushing crate
  kit.at({ pos: [89.6, L, -27.6], rotY: 180, scale: 0.6 }, () => P.transformer({ pos: [0, 0, 0], zone: BUS_ZONE, name: 'AUX  33/0.4 kV' }));
  C.box(CONC, 78.2, L + 0.1, -27.8, 2.6, 0.2, 1.2, 0, F.NOBOTTOM); for (const dx of [-0.7, 0.7]) { C.box(KIOSK, 78.2 + dx, L + 0.95, -27.8, 1.1, 1.5, 0.7, 0, F.NOBOTTOM); P.glow(BUS_ZONE, 0x39ff7a, 78.2 + dx - 0.3, L + 1.5, -27.445, 0.05, 0.05, 0.012); }
  C.colBox(78.2, L + 0.85, -27.8, 2.6, 1.7, 0.8, 0, 'metal');
  kit.prop('crate', { pos: [90.4, L, -14.6], rotY: 15 }); kit.prop('crate', { pos: [109.8, L, -2.2], rotY: 30 }); kit.prop('barrel', { pos: [110.4, L, 2.4] }); kit.prop('barrel', { pos: [109.6, L, 3.1] });
  kit.prop('utility_box', { pos: [57.4, L, -15.4], rotY: 90 }); kit.prop('utility_box', { pos: [110.6, L, 28.4], rotY: -90 }); kit.prop('pallet', { pos: [94.9, L, 25.2], rotY: 10 }); kit.prop('cable_reel', { pos: [91.4, L, 26.6], rotY: 30 });
  kit.prop('sandbags', { pos: [79.8, L, 26.4], rotY: 0 }); kit.prop('sandbags', { pos: [91.2, L, -8.6], rotY: 90 }); kit.prop('barrier', { pos: [60.4, L, -7.6], rotY: 80 }); kit.prop('barrier', { pos: [90.6, L, 20.2], rotY: 5 });
  kit.cover([80, L, 27.2]); kit.cover([92, L, -8.6]); kit.cover([91.8, L, 27.2]);
}

/** The spot the mission starts from, on the Harbor sidewalk: a fleet van on its hazards, cones, a field case. */
function arrival(kit, P) {
  const C = kit.core, F = kit.F;
  kit.vehicle('van', { pos: [91.2, 0, 35.75], rotY: 90, color: '#d6d0bd', lights: 'hazard' });
  kit.prop('cone', { pos: [87.6, 0, 35.2] }); kit.prop('cone', { pos: [94.6, 0, 35.3] }); kit.prop('cone', { pos: [81.4, L, 33.9] });
  kit.prop('barrier', { pos: [79.2, L, 32.3], rotY: 6 });
  C.box(P.mats.KIOSK, 86.3, L + 0.22, 32.1, 0.9, 0.44, 0.5, 0.2, F.NOBOTTOM); C.colBox(86.3, L + 0.22, 32.1, 0.9, 0.44, 0.5, 0.2, 'metal');
  kit.sign({ text: 'CALDER GRID', pos: [86.25, L + 0.26, 31.845], facing: 11.5, style: 'stencil', height: 0.14, width: 0.6, color: '#2a2f35' });
  kit.light({ kind: 'hazard', pos: [79.2, L + 1.0, 32.3] });
  kit.anchor('m4.start', [84, L, 33.2], 0);
}

/** Named points and spawn tables for the campaign. */
function gameplay(kit) {
  kit.zone('substation', [X0, Z0, X1, Z1], { ambience: 'industrial', label: 'Breakwater Substation' });
  for (const [name, x, z] of [['n', 85.5, -16.5], ['s', 85.5, 21.5], ['w', 64, -10], ['c', 85.5, -10], ['e', 109.6, -10.5], ['se', 91.5, 10], ['sw', 78.5, 23]]) kit.anchor('sub.p.' + name, [x, L, z], 0);
  for (const [name, x, z, yaw] of [['nw', 61.2, -13.4, -90], ['n', 85.5, -27.2, 180], ['ne', 110, -11, 90], ['e', 109.9, 8.8, 90], ['se', 91.6, 23.2, 0], ['s', 85.5, 28.2, 0], ['sw', 61.4, 15.6, -90]]) kit.anchor('m4.spawn.' + name, [x, L, z], yaw);
  // free roam, before the yard is retaken
  kit.spawn('ambient.substation', 'drone', [85, L, -4], { yawDeg: 180, patrol: ['sub.p.n', 'sub.p.s'] });
  kit.spawn('ambient.substation', 'trooper', [90, L, 17], { yawDeg: 90, patrol: ['sub.p.se', 'sub.p.sw'] });
  kit.spawn('ambient.substation', 'hound', [70, L, -13], { yawDeg: -90, patrol: ['sub.p.w', 'sub.p.c'] });
  kit.spawn('ambient.substation', 'drone', [100, L, -11], { yawDeg: 90, patrol: ['sub.p.e', 'sub.p.c'] });
  // Mission 4: the patrol that holds the dark yard
  kit.spawn('m4.yard', 'trooper', [85.5, L, 4], { yawDeg: 180, patrol: ['sub.p.n', 'sub.p.s'] });
  kit.spawn('m4.yard', 'drone', [72, L, -10], { yawDeg: -90, patrol: ['sub.p.w', 'sub.p.c'] });
  kit.spawn('m4.yard', 'drone', [100, L, 10.5], { yawDeg: 90, patrol: ['sub.p.se', 'sub.p.e'] });
  // cinematic camera marks for the master breaker sequence (position; the mission supplies the look targets)
  kit.anchor('m4.cine.yard', [104, 9.5, 24], 0); kit.anchor('m4.cine.high', [97, 17, 22], 0); kit.anchor('m4.cine.north', [88, 19, -6], 0);
}

/** Live behaviour: the yard's own power zones, hum and arcing of energised bays, gate and terminal rules. */
function runtime(kit, G, bays, busParts) {
  const rnd = kit.rng('substation.arcs'), DOWN = new THREE.Vector3(0, -1, 0), state = bays.map(() => ({ t: 1 + rnd() * 2, surge: 0 })), busState = { t: 2, surge: 0 };
  const flag = (k) => !!G.flags.get(k), bayIndex = (id) => BAY_TERMINALS.indexOf(id);
  const allBays = (plus) => BAY_TERMINALS.every((id) => id === plus || flag('terminal.' + id));
  const busPts = busParts.strings.map((s) => new THREE.Vector3(s[0], s[1], s[2])), busBar = busParts.strings.map((s) => new THREE.Vector3(s[0] + 0.35, BUS_Y, s[2] + 0.5));
  const sync = () => { for (const z of OWN_ZONES) kit.fx.setZone(z, flag('power.' + z), false); G.audio?.ambience?.syncPower?.(); };
  G.bus.on('flags:restored', sync); G.bus.on('session:start', sync);
  G.bus.on('terminal:solved', (e) => {
    const i = bayIndex(e?.id); if (i < 0) return;
    G.world?.setPower?.(BAY_ZONES[i], true);
    if (allBays(e.id)) G.world?.setPower?.(BUS_ZONE, true);
  });
  G.bus.on('power:changed', (e) => {
    const i = BAY_ZONES.indexOf(e?.zone);
    if (i >= 0 && e.on) { state[i].surge = 1.8; state[i].t = 0.15; G.vfx?.sparks?.(bays[i].spark, DOWN, 18); }
    if ((e?.zone === 'substation' || e?.zone === BUS_ZONE) && e.on) { busState.surge = e.zone === 'substation' ? 2.6 : 1.2; busState.t = 0.1; }
  });
  let patched = false;
  kit.onUpdate((dt) => {
    if (!patched) {
      patched = true; sync();
      // sound: each live unit hums, the live contact crackles
      const amb = G.audio?.ambience;
      if (amb?.addEmitter) bays.forEach((b, i) => { for (const p of b.hum) amb.addEmitter({ pos: p, kind: 'transformer', radius: 26, volume: 0.9, zone: BAY_ZONES[i] }); amb.addEmitter({ pos: b.spark, kind: 'sparks', radius: 16, volume: 0.5, zone: BAY_ZONES[i] }); });
      // rules on the kit's interactables: bay terminals answer only to Mission 4, the main gate names its release
      for (const id of BAY_TERMINALS) {
        const h = G.interact?.get('terminal:' + id); if (!h) continue;
        h.locked = () => {
          if (flag('terminal.' + id) || !G.missions) return '';
          if (G.missions.active?.id !== 'm4') return 'WARDEN lockout';
          return flag('story.m4.hold') ? 'Clear the yard first' : '';                 // Mission 4 holds the bays while a wave is running
        };
      }
      const mh = G.interact?.get('terminal:m4.master'), supply = mh?.locked;
      if (mh) mh.locked = (h) => (flag('story.m4.hold') && G.missions?.active?.id === 'm4' ? 'Clear the yard first' : typeof supply === 'function' ? supply(h) : supply || '');
      const gh = G.interact?.get('door:sub.maingate'), d = G.world?.door?.('sub.maingate');
      if (gh && d) gh.locked = () => (d.isOpen ? '' : d.locked ? 'Sealed. The release is inside the yard' : d.blocked());
    }
    const vfx = G.vfx, cam = G.camera?.position;
    if (!vfx?.arc || !cam || cam.x < -10 || cam.z > 100 || cam.z < -100) return;
    for (let i = 0; i < bays.length; i++) {
      if (!kit.fx.zoneOn(BAY_ZONES[i])) continue;
      const s = state[i]; s.t -= dt; if (s.surge > 0) s.surge -= dt;
      if (s.t > 0) continue;
      s.t = s.surge > 0 ? 0.07 + rnd() * 0.12 : 2.4 + rnd() * 5.5;
      const list = bays[i].arcs, pair = list[(rnd() * list.length) | 0];
      vfx.arc(pair[0], pair[1], 0x9fd8ff, { life: 0.14 + rnd() * 0.22, width: 0.02, jitter: 0.16 });
      if (rnd() < 0.45) vfx.sparks?.(pair[1], DOWN, 5);
    }
    if (busState.surge > 0) {
      busState.surge -= dt; busState.t -= dt;
      if (busState.t <= 0) { busState.t = 0.06 + rnd() * 0.1; const k = (rnd() * busPts.length) | 0; vfx.arc(busPts[k], busBar[k], 0xbfe6ff, { life: 0.12 + rnd() * 0.15, width: 0.024, jitter: 0.2 }); }
    }
  });
}

export default {
  id: 'substation',
  bounds: [X0, Z0, X1, 37],
  /** @param {object} kit G.kit @param {object} G */
  build(kit, G) {
    const P = createParts(kit);
    ground(kit);
    perimeter(kit, G, P);
    const busParts = bus(kit, P);
    const bays = [
      bay(kit, P, 1, { rotY: 90, units: [[69, -2.5], [69, 5.5]], firewalls: [[65.5, 1.3, 72.5, 1.7]], stands: [[74, -2.5], [74, 5.5]], kiosk: [77, 2.9], puzzle: { type: 'percent-load', bay: 'Bay 1' },
        masts: [[77.4, -5.4, 69, -2.5, 73, -3], [77.4, 9.4, 69, 5.5, 73, 6]] }),
      bay(kit, P, 2, { rotY: -90, units: [[101, -4.5], [101, 3.5]], firewalls: [[97.5, -0.7, 104.5, -0.3]], stands: [[96, -4.5], [96, 3.5]], kiosk: [93, -0.5], puzzle: { type: 'fraction-route', lines: ['Kessler Parking', 'Street lamps', 'Pier 9'] },
        masts: [[92.6, -7.4, 101, -4.5, 97, -5], [92.6, 7.4, 101, 3.5, 97, 4]] }),
      bay(kit, P, 3, { rotY: -90, scale: 1.35, units: [[101.4, -20.5]], firewalls: [[97, -25.2, 105.8, -24.8], [97, -16.2, 105.8, -15.8]], wallH: 5.2, stands: [[95.4, -20.5]], kiosk: [93.2, -17.0], puzzle: { type: 'flow-ratio', fluids: ['coolant', 'water'] },
        masts: [[92.6, -27.4, 101.4, -20.5, 97, -22], [92.6, -13.6, 101.4, -20.5, 97, -19]] }),
    ];
    trench(kit, P);
    landing(kit, P);
    buildHut(kit, G, P);
    capacitors(kit, P);
    laydown(kit, P);
    yard(kit, P);
    arrival(kit, P);
    gameplay(kit);
    runtime(kit, G, bays, busParts);
    void HUT_H;
  },
};
