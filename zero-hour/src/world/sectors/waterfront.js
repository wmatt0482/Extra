// Breakwater Works (sector `waterfront`): the harbour board's working yard east of Pier 9, and the place the
// district goes to look at the water. Optional ground for Mission 3 and home of the side jobs (missions/side.js).
//
//   Harbor Street (north)                          gate (60, 49), 8 m, notice board and watch call box
//   +----------------------------------------+ || +------------------------------------------------+
//   | PUMP HOUSE No. 2          (side.pumps) | || | harbour office      container stack            |
//   |   three pump sets, yard feeder breaker | || |                                                |
//   +----------------------------------------+ || |                         FUEL DOCK (bunded)     |
//   | LOW YARD  sunken slip, floods when the | || |                         two tanks, pipe run    |
//   |   pumps stop: hull on the stocks       |CRANE 2 (portal on rails, boom out over the water)   |
//   +----------------------------------------+ || | NET AND BUOY STORE (side.scale), net loft      |
//      cobbled quay                 slipway    || |   lobster pots       pier root      fuel berth |
//   ------------------------------ Breakwater Quay (streets) ------- z = 96..104 -------------------
//                                   skiff      boom tip   Petrel === WORKS PIER === to z = 140, radio dish
//
// Power zone `waterfront`: sodium yard lamps, crane floods, pier lanterns and the pump-house bays are dark
// until High Tide is done. Always lit: the red aircraft lamps on the crane, the cab where Nell is sitting the
// night out, the Petrel's riding lights, the office stove, the loft shutter, the channel marks.
import { PAL, SODIUM, NAV_RED, NAV_GREEN, face, ring, ball, ropeCoil, lifebuoy, lifebuoyPost, lobsterPot, potStack, potBuoy, mooringBuoy, netHeap, lantern, fishBoxes, gull, handwheel, gateValve, lens } from './waterfront/parts.js';
import { buildCrane } from './waterfront/crane.js';
import { buildPumpHouse, PUMP } from './waterfront/pumphouse.js';
import { buildLowYard, buildSlipway, buildPier, buildWorkboat, LOWYARD, PIER } from './waterfront/harbour.js';
import { yardGround, yardProps } from './waterfront/yard.js';
import { buildJobs } from './waterfront/jobs.js';

export const RECT = [9, 49, 112, 96];
export const OFFICE = [68, 52, 77, 58.5];
export const BUND = [92, 61, 109, 75];
export const STORE = [78, 79, 100, 86];
const WATER = -1.4;

function gate(kit) {
  const L = kit.LOT, z = 49.25, green = { name: 'metal_painted', color: '#20382f', roughness: 0.7 };
  kit.fence({ path: [[9.25, 96], [9.25, z], [111.75, z], [111.75, 96]], height: 2.6, type: 'chainlink', barbed: true, gaps: [[93.1, 101.9]] });
  for (const x of [55.55, 64.45]) {
    kit.box({ size: [0.75, 3.3, 0.75], pos: [x, L, z], mat: 'brick_dark' });
    kit.box({ size: [0.9, 0.12, 0.9], pos: [x, L + 3.3, z], mat: 'concrete', collide: false });
    kit.box({ size: [0.16, 2.3, 0.16], pos: [x, L + 3.42, z], mat: green, collide: false });
    kit.light({ kind: 'wall', pos: [x + (x < 60 ? 0.42 : -0.42), L + 2.75, z + 0.1], facing: x < 60 ? 'e' : 'w', color: SODIUM, intensity: 22, range: 10 });
  }
  // the name board over the road, readable from the street and from the yard
  kit.box({ size: [9.3, 1.05, 0.1], pos: [60, L + 4.55, z], mat: green, collide: false });
  for (const [f, dz] of [['n', -0.056], ['s', 0.056]]) {
    kit.sign({ text: 'BREAKWATER WORKS', pos: [60, L + 5.2, z + dz], facing: f, style: 'shop', height: 0.56, width: 8.2, color: '#e6dcc0', bg: '#20382f' });
    kit.sign({ text: 'PORT CALDER HARBOR BOARD   ·   PUMP HOUSE No. 2   ·   CRANE No. 2   ·   WORKS PIER', pos: [60, L + 4.74, z + dz], facing: f, style: 'shop', height: 0.2, width: 8.6, color: '#c9bf9f', bg: '#20382f' });
  }
  // two lamps on brackets over the name board (yard power)
  for (const x of [57.6, 62.4]) {
    kit._strut(kit.mat(PAL.steel), [x, L + 5.6, z - 0.05], [x, L + 5.95, z - 0.62], 0.04, 0.04, false);
    kit.box({ size: [0.34, 0.1, 0.2], pos: [x, L + 5.9, z - 0.68], mat: PAL.steel, collide: false });
    lens(kit, 'waterfront', 0xffd9a0, [x, L + 5.89, z - 0.68], [0.28, 0.02, 0.14]);
  }
  kit.light({ kind: 'flood', pos: [60, L + 6.1, z - 1.5], dir: [0, -0.62, 0.78], color: 0xffd0a0, intensity: 40, range: 7, angle: 1.1, fixture: false, pool: false, glow: false });
  // sliding gate, run back along the fence and left open at 17:52
  kit.fence({ path: [[46.9, z + 0.5], [55.1, z + 0.5]], height: 2.3, type: 'chainlink' });
  kit.box({ size: [17.6, 0.03, 0.08], pos: [55.6, L, z + 0.5], mat: PAL.rust, collide: false });
  for (const x of [47.4, 54.6]) kit.cylinder({ pos: [x, L + 0.02, z + 0.5], radius: 0.09, height: 0.07, axis: 'z', mat: PAL.steel, segs: 8, collide: false });
  kit.sign({ text: 'ALL VISITORS REPORT\nTO THE HARBOR OFFICE', pos: [51, L + 1.5, z + 0.44], facing: 'n', style: 'info', height: 0.5, width: 1.9 });
  kit.sign({ text: '5', pos: [57.2, L + 2.2, z - 0.4], facing: 'n', style: 'warning', height: 0.5, width: 0.5 });
  // notice board and the harbour watch call box, on the street side of the east pier
  kit.box({ size: [1.7, 1.25, 0.06], pos: [66.5, L + 0.95, z - 0.14], mat: { name: 'wood_planks', color: '#3a3128' }, collide: false });
  for (const x of [65.75, 67.25]) kit.box({ size: [0.08, 2.3, 0.08], pos: [x, L, z - 0.14], mat: PAL.tar, collide: false });
  kit.box({ size: [1.86, 0.05, 0.22], pos: [66.5, L + 2.22, z - 0.16], mat: PAL.tar, collide: false });
  kit.sign({ text: 'HARBOR BOARD NOTICE\nPUMPS OUT  ·  LOW YARD FLOODING\nHANDS WANTED: CALL THE WATCH', pos: [66.5, L + 1.78, z - 0.175], facing: 'n', style: 'info', height: 0.66, width: 1.56 });
  kit.sign({ text: 'MACHINES ON CRANE 2\nKEEP OFF THE QUAY', pos: [66.14, L + 1.2, z - 0.175], facing: 'n', style: 'danger', height: 0.36, width: 0.84 });
  kit.sign({ text: 'TIDE TONIGHT\nHW 11:40 PM  5.9 m', pos: [67.0, L + 1.2, z - 0.175], facing: 'n', style: 'plate', height: 0.3, width: 0.66 });
  kit.box({ size: [0.34, 0.46, 0.16], pos: [64.45, L + 1.0, z - 0.455], mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.6 }, collide: false });
  kit.box({ size: [0.07, 0.24, 0.06], pos: [64.36, L + 1.1, z - 0.56], mat: PAL.rubber, collide: false });
  kit.sign({ text: 'HARBOR WATCH', pos: [64.45, L + 1.58, z - 0.385], facing: 'n', style: 'plate', height: 0.1, width: 0.5 });
  lens(kit, 'always', 0x38e07a, [64.56, L + 1.36, z - 0.54], [0.035, 0.035, 0.012]);
  kit.light({ kind: 'wall', pos: [65.3, L + 2.38, z - 0.3], facing: 'n', always: true, color: 0xcfe2ff, intensity: 7, range: 5.5, flicker: 'buzz' });
  kit.anchor('waterfront.gate', [60, L, 52.5], 180);
  kit.anchor('waterfront.gate.street', [60, L, 47.6], 180);
  kit.anchor('waterfront.gate.call', [64.45, L + 0.1, 48.74], 180);
}

function office(kit) {
  const L = kit.LOT, [x0, z0, x1, z1] = OFFICE, H = 2.8, paint = { name: 'wood_planks', color: '#55706a' }, core = kit.core;
  kit.room({
    rect: OFFICE, height: H, wall: { out: paint, in: 'plywood', thick: 0.14 }, floor: 'wood_planks', ceil: 'plywood', baseboard: false,
    doors: [{ side: 's', at: 2.2, id: 'waterfront.office.door', width: 0.95, auto: true }, { side: 'w', at: 4.6, id: 'waterfront.office.west', width: 0.9 }],
    windows: [{ side: 's', at: 6.0, width: 1.9, height: 1.15, sill: 0.95 }, { side: 'n', at: 2.2, width: 1.2, height: 0.9, sill: 1.2 }, { side: 'e', at: 3.3, width: 1.5, height: 1.15, sill: 0.95 }],
  });
  kit.roof({ rect: OFFICE, y: L + H, type: 'gable', height: 1.15, axis: 'x', mat: 'corrugated_steel', gable: paint, overhang: 0.45 });
  kit.box({ size: [9.5, 0.16, 7.0], pos: [(x0 + x1) / 2, L - 0.02, (z0 + z1) / 2], mat: 'concrete', collide: false, faces: kit.F.SIDES });   // the slab it stands on
  // outside
  kit.sign({ text: 'HARBOR OFFICE', pos: [72.6, L + 2.31, z1 + 0.012], facing: 's', style: 'shop', height: 0.27, width: 2.6, color: '#e6dcc0', bg: '#2a3d39' });
  kit.light({ kind: 'wall', pos: [70.2, L + 2.42, z1 + 0.08], facing: 's', always: true, color: 0xffc98a, intensity: 16, range: 9 });
  kit.sign({ text: 'TIDES AT PORT CALDER\nHIGH WATER  11:40 PM   5.9 m\nLOW WATER   5:55 AM   0.8 m', pos: [75.9, L + 1.5, z1 + 0.012], facing: 's', style: 'info', height: 0.6, width: 1.5 });
  kit.prop('bench', { pos: [74, L, z1 + 0.5], rotY: 180 });
  lifebuoy(kit, [x0 - 0.1, L + 1.6, 54.1], 'x');
  kit.cylinder({ pos: [x1 - 0.5, L + H + 0.6, z0 + 0.7], radius: 0.09, height: 1.5, mat: PAL.galv, segs: 6, collide: false });          // stove flue
  core.cyl(kit.mat(PAL.galv), [x1 - 0.5, L + H + 2.1, z0 + 0.7], [x1 - 0.5, L + H + 2.2, z0 + 0.7], 0.17, 0.05, { segs: 6 });
  kit.emitter({ kind: 'smoke', pos: [x1 - 0.5, L + H + 2.3, z0 + 0.7], rate: 2, size: [0.2, 1.3], alpha: 0.2, color: [0.3, 0.3, 0.32] });
  core.cyl(kit.mat(PAL.cream), [x0 + 0.5, L + H + 0.2, z1 - 0.2], [x0 + 0.5, L + H + 4.6, z1 - 0.2], 0.045, 0.03, { segs: 6, caps: 2 });       // flagstaff
  face(kit, { name: 'tarp', color: '#8c2a22' }, [[x0 + 0.53, L + H + 4.5, z1 - 0.2], [x0 + 0.56, L + H + 3.75, z1 - 0.17], [x0 + 0.95, L + H + 3.5, z1 - 0.1], [x0 + 1.05, L + H + 4.2, z1 - 0.12]], [0, 0, 1], { double: true });
  gull(kit, [72.4, L + H + 1.2, (z0 + z1) / 2], 200); gull(kit, [74.9, L + H + 1.2, (z0 + z1) / 2], 160);
  // inside: the watch desk under the north window, the stove, the tide board
  const dz = z0 + 0.55;
  kit.box({ size: [2.6, 0.05, 0.8], pos: [71.6, L + 0.74, dz], mat: { name: 'wood_planks', color: '#5a4634' } });
  for (const x of [70.4, 72.8]) kit.box({ size: [0.06, 0.74, 0.74], pos: [x, L, dz], mat: { name: 'wood_planks', color: '#4a3a2c' }, collide: false });
  kit.box({ size: [0.46, 0.26, 0.3], pos: [72.3, L + 0.79, dz - 0.1], mat: { name: 'metal_painted', color: '#2f3336' }, collide: false });             // VHF set
  lens(kit, 'always', 0x38e07a, [72.3, L + 0.95, dz + 0.055], [0.2, 0.05, 0.01]); lens(kit, 'always', 0xff3524, [72.47, L + 0.87, dz + 0.055], [0.025, 0.025, 0.01]);
  kit.sign({ text: 'VHF 14', pos: [72.14, L + 0.86, dz + 0.056], facing: 's', style: 'plate', height: 0.06, width: 0.2 });
  kit.cylinder({ pos: [70.75, L + 0.79, dz + 0.1], radius: 0.045, height: 0.1, mat: 'ceramic', segs: 8, collide: false });
  kit.log({ id: 'waterfront.log.office', pos: [71.4, L + 0.79, dz + 0.08], facing: 180, title: 'Harbor watch log',
    text: 'Watch log, Works Pier. 5:52 PM shore power and the leading light both lost. 6:10 PM radio dish on the pier head is off its bearing, so the fleet cannot raise us: six boats standing off the breakwater with nowhere to come in. 6:25 PM Mattie off the Petrel left three crates of stores on the quay and went up to the net loft with Sol and the Lunds. 7:00 PM Nell says she is staying in the cab of Crane 2 and will not be told otherwise. Somebody steady those boats before the ebb.' });
  kit.pickup('cell', { id: 'waterfront.office.cell', pos: [70.9, L + 0.84, dz - 0.12], amount: 8 });
  kit.box({ size: [0.44, 0.44, 0.44], pos: [71.6, L, dz + 0.9], mat: { name: 'wood_planks', color: '#4a3a2c' }, collide: false });                  // chair
  kit.box({ size: [0.44, 0.5, 0.05], pos: [71.6, L + 0.44, dz + 1.1], mat: { name: 'wood_planks', color: '#4a3a2c' }, collide: false });
  kit.cylinder({ pos: [x1 - 0.5, L, z0 + 0.7], radius: 0.3, height: 0.85, mat: { name: 'metal_painted', color: '#1c1d1f', roughness: 0.6 }, segs: 10 });   // stove
  kit.cylinder({ pos: [x1 - 0.5, L + 0.85, z0 + 0.7], radius: 0.09, height: H - 0.85, mat: PAL.galv, segs: 6, collide: false });
  lens(kit, 'always', 0xb84a14, [x1 - 0.5, L + 0.42, z0 + 0.99], [0.16, 0.12, 0.012]);
  kit.light({ kind: 'fire', pos: [x1 - 0.55, L + 0.6, z0 + 1.25], intensity: 16, range: 7, fixture: false });
  kit.cylinder({ pos: [x1 - 0.5, L + 0.86, z0 + 0.62], radius: 0.1, height: 0.16, mat: PAL.galv, segs: 8, collide: false });                         // kettle
  kit.sign({ text: 'TIDES   PORT CALDER\nHW 11:40 PM   5.9 m\nLW 5:55 AM   0.8 m\nSPRINGS · WIND SW 4', pos: [x0 + 0.145, L + 1.6, 53.3], facing: 'e', style: 'info', height: 0.72, width: 1.3 });
  kit.box({ size: [0.5, 1.3, 0.6], pos: [x1 - 0.45, L, z1 - 0.6], mat: { name: 'metal_painted', color: '#59616a' } });                              // filing cabinet
  kit.box({ size: [0.05, 0.6, 0.9], pos: [x1 - 0.17, L + 1.05, 56.7], mat: { name: 'wood_planks', color: '#3a3128' }, collide: false });            // key board
  for (let i = 0; i < 5; i++) kit.box({ size: [0.02, 0.09, 0.03], pos: [x1 - 0.21, L + 1.25 + (i % 2) * 0.14, 56.36 + i * 0.17], mat: { name: 'copper', roughness: 0.4 }, collide: false });
  for (const [i, c] of ['#c9a21f', '#c9a21f', '#b4541f'].entries()) kit.box({ size: [0.42, 0.95, 0.12], pos: [73.9 + i * 0.5, L + 0.75, z1 - 0.22], mat: { name: 'fabric', color: c }, collide: false });   // oilskins
  kit.box({ size: [1.7, 0.03, 0.06], pos: [74.4, L + 1.72, z1 - 0.19], mat: PAL.tar, collide: false });
  kit.decal('grime', { pos: [72.5, L + 0.004, 56], size: 3 });
  kit.anchor('waterfront.office', [70.2, L, z1 + 1.6], 0);
  kit.anchor('waterfront.office.desk', [71.5, L, dz + 1.6], 0);
  kit.anchor('waterfront.office.vhf', [72.3, L - 0.18, dz + 0.02], 0);
  kit.zone('waterfront.office', OFFICE, { ambience: 'interior', label: 'Harbor Office', power: 'waterfront', y1: L + H, mapLabel: false });      // up to the eaves (see the pump house)
}

function containers(kit) {
  const L = kit.LOT;
  kit.prop('container', { pos: [84.6, L, 52.3], rotY: 90, color: '#7a3324' });
  kit.prop('container', { pos: [91.3, L, 52.3], rotY: 90, color: '#2c4a66' });
  kit.prop('container', { pos: [98.0, L, 52.35], rotY: 90, color: '#3d5c45' });
  kit.prop('container', { pos: [91.3, L + 2.59, 52.3], rotY: 90, color: '#8a7a2a' });
  kit.prop('container', { pos: [98.0, L + 2.59, 52.35], rotY: 90, color: '#7a3324' });
  kit.prop('container', { pos: [106.2, L, 55.4], rotY: 14, color: '#2c4a66' });
  kit.sign({ text: 'CASTELLAN\nAUTOMATION', pos: [91.3, L + 1.55, 53.54], facing: 's', style: 'castellan', height: 0.8, width: 2.2 });
  kit.sign({ text: 'CUSTODIAN UNITS  ·  CRANE SERVICE  ·  THIS WAY UP', pos: [91.3, L + 0.95, 53.54], facing: 's', style: 'stencil', height: 0.14, width: 2.6 });
  kit.prop('pallet', { pos: [87.4, L, 55.2], rotY: 12 }); kit.prop('crate', { pos: [87.4, L + 0.14, 55.2], rotY: 20 }); kit.prop('crate', { pos: [88.6, L, 55.6], rotY: -8 });
  kit.prop('barrel', { pos: [101.9, L, 54.6], color: '#4d5a3a' }); kit.prop('barrel', { pos: [102.7, L, 54.9], color: '#6b6f73' });
  kit.prop('cable_reel', { pos: [80.6, L, 54.6], rotY: 70 });
  kit.decal('oil', { pos: [95, L + 0.006, 56], size: 2.6 }); kit.decal('tiremarks', { pos: [90, L + 0.006, 58.5], size: [7, 2.4], rot: 8 });
  kit.cover([88.6, L, 56.6]); kit.cover([104, L, 58]);
}

function fuelDock(kit) {
  const L = kit.LOT, [x0, z0, x1, z1] = BUND, core = kit.core, t = 0.25, bh = 0.65, conc = { name: 'concrete', color: '#8b8981' };
  const tank = kit.mat({ name: 'metal_painted', color: '#b3b0a2', roughness: 0.6 }), band = kit.mat(PAL.rust), steel = kit.mat(PAL.steel);
  for (const [a, b, c, d] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) kit.box({ size: [c - a, bh, d - b], pos: [(a + c) / 2, L, (b + d) / 2], mat: conc });
  kit.box({ size: [x1 - x0 + 0.02, 0.1, 0.26], pos: [(x0 + x1) / 2, L + bh - 0.1, z1 - t / 2 + 0.006], mat: 'hazard_stripes', collide: false, faces: kit.F.PZ });
  kit.box({ size: [0.26, 0.1, z1 - z0 + 0.02], pos: [x0 + t / 2 - 0.006, L + bh - 0.1, (z0 + z1) / 2], mat: 'hazard_stripes', collide: false, faces: kit.F.NX });
  // stile over the west wall
  kit.stairs({ from: [x0 - 1.12, L, 68], dir: 'e', width: 1.1, height: bh, mat: 'diamond_plate', railing: 'none' });
  kit.stairs({ from: [x0 + t + 1.12, L, 68], dir: 'w', width: 1.1, height: bh, mat: 'diamond_plate', railing: 'none' });
  for (const z of [67.4, 68.6]) kit.railing({ path: [[x0 - 1.12, L, z], [x0, L + bh, z], [x0 + t, L + bh, z], [x0 + t + 1.12, L, z]], style: 'pipe', mat: { name: 'metal_painted', color: '#b89a1e', roughness: 0.7 } });
  // two horizontal tanks on saddles
  const R = 1.45, yc = L + 0.55 + R, xa = 95.2, xb = 105.4;
  [64.4, 71.3].forEach((z, i) => {
    kit.cylinder({ pos: [(xa + xb) / 2, L + 0.55, z], radius: R, height: xb - xa, axis: 'x', mat: { name: 'metal_painted', color: '#b3b0a2', roughness: 0.6 }, segs: 28, caps: 0 });
    core.cyl(tank, [xa, yc, z], [xa - 0.42, yc, z], R, R * 0.55, { segs: 28, caps: 2 }); core.cyl(tank, [xb, yc, z], [xb + 0.42, yc, z], R, R * 0.55, { segs: 28, caps: 2 });
    for (const x of [96.4, 100.3, 104.2]) { kit.box({ size: [0.5, 1.25, 2.5], pos: [x, L, z], mat: conc, collide: false }); core.cyl(band, [x - 0.05, yc, z], [x + 0.05, yc, z], R + 0.02, R + 0.02, { segs: 28, caps: 0 }); }
    core.cyl(tank, [99, yc + R - 0.05, z], [99, yc + R + 0.22, z], 0.34, 0.34, { segs: 10, caps: 2 });                                 // manway
    core.cyl(steel, [102.5, yc + R - 0.05, z], [102.5, yc + R + 0.9, z], 0.045, 0.045, { segs: 5, caps: 0 }); ring(kit, PAL.steel, [102.5, yc + R + 0.9, z + 0.1], 0.1, 0.045, { plane: 'x', segs: 6, arc: 0.5, tube: 5 });   // vent
    core.cyl(kit.mat('glass'), [xa - 0.42, yc - 0.75, z + 1.0], [xa - 0.42, yc + 0.75, z + 1.0], 0.025, 0.025, { segs: 5, caps: 0 });       // sight glass
    kit.sign({ text: i ? 'GAS OIL' : 'DIESEL', pos: [100.3, yc + 0.1, z + (i ? R + 0.02 : -R - 0.02)], facing: i ? 's' : 'n', style: 'stencil', height: 0.62, width: i ? 3.6 : 3.2, color: '#2b2f33' });
    kit.sign({ text: 'No. ' + (i + 1) + '\n40 000 L', pos: [xa - 0.44, yc + 0.1, z], facing: 'w', style: 'stencil', height: 0.62, width: 1.1, color: '#2b2f33' });
    kit.decal('leak', { pos: [98 + i * 4, yc - 0.3, z + (i ? R + 0.012 : -R - 0.012)], normal: [0, 0, i ? 1 : -1], size: [1.2, 2.2] });
    // outlet at the east end: valve, then down to the bund floor and along to the manifold
    kit.pipe({ path: [[xb + 0.42, yc - 0.9, z], [107.3, yc - 0.9, z], [107.3, L + 0.4, z], [107.3, L + 0.4, 73.6]], radius: 0.09, mat: i ? PAL.yellow : PAL.valve, collide: false });
    gateValve(kit, [106.6, yc - 0.9, z], 0.09, 'x');
  });
  kit.collider({ size: [0.3, 0.6, 9.6], pos: [107.3, L, 68.9], surface: 'metal' });
  // over the bund wall and along the east fence to the fuel berth
  const py = L + 0.4, ex = 110.6;
  kit.pipe({ path: [[107.3, py, 73.6], [107.3, L + bh + 0.3, 74.1], [107.3, L + bh + 0.3, 75.6], [107.3, py, 76.2], [ex, py, 77.4], [ex, py, 94.3], [108.4, py, 94.3]], radius: 0.09, mat: PAL.valve });
  kit.pipe({ path: [[ex + 0.3, py - 0.1, 77.6], [ex + 0.3, py - 0.1, 94.6], [108.4, py - 0.1, 94.6]], radius: 0.06, mat: PAL.yellow, collide: false, flanges: false });
  for (let z = 79; z < 94; z += 3.6) kit.box({ size: [0.8, 0.22, 0.3], pos: [ex + 0.12, L, z], mat: conc, collide: false });
  kit.puddle({ pos: [98, L, 67.9], size: [5, 2.2], rot: 5 }); kit.decal('oil', { pos: [104, L + 0.006, 68], size: 3 }); kit.decal('stain', { pos: [96, L + 0.006, 73], size: 3 });
  kit.sign({ text: 'DANGER\nHIGHLY FLAMMABLE\nNO NAKED LIGHTS', pos: [x0 - 0.012, L + 1.9, 64.5], facing: 'w', style: 'danger', height: 0.75, width: 1.5, backing: true });
  for (const z of [63.9, 65.1]) kit.box({ size: [0.07, 1.6, 0.07], pos: [x0 + 0.03, L + bh, z], mat: PAL.galv, collide: false });
  kit.sign({ text: 'FUEL DOCK\nAUTHORIZED HANDS ONLY', pos: [x0 - 0.5, L + 1.5, 69.5], facing: 'w', style: 'warning', height: 0.44, width: 1.5, backing: true });
  kit.box({ size: [0.07, 1.3, 0.07], pos: [x0 - 0.48, L, 69.5], mat: PAL.galv, collide: false });
  kit.box({ size: [0.5, 0.7, 0.36], pos: [x0 - 0.5, L, 66.6], mat: { name: 'metal_painted', color: '#a3231a' } });              // fire point: sand bucket box and extinguisher
  kit.sign({ text: 'FIRE POINT', pos: [x0 - 0.69, L + 0.5, 66.6], facing: 'w', style: 'danger', height: 0.12, width: 0.44 });
  kit.cylinder({ pos: [x0 - 0.5, L, 66.1], radius: 0.09, height: 0.55, mat: PAL.red, segs: 8, collide: false });
  // flood mast at the south-west corner: the one cold white light in the yard
  kit.cylinder({ pos: [x0 - 0.4, L, z1 + 0.6], radius: 0.09, height: 7.2, mat: PAL.galv, segs: 8 });
  kit.box({ size: [0.5, 0.3, 0.2], pos: [x0 - 0.25, L + 7.1, z1 + 0.45], mat: PAL.steel, collide: false });
  lens(kit, 'waterfront', 0xdfeaff, [x0 - 0.2, L + 7.2, z1 + 0.36], [0.4, 0.2, 0.04], -0.6);
  kit.light({ kind: 'flood', pos: [x0 - 0.2, L + 7.0, z1 + 0.3], dir: [0.55, -0.75, -0.45], intensity: 190, range: 26, fixture: false });
  kit.light({ kind: 'hazard', pos: [x1 - 0.12, L + bh + 0.25, z1 - 0.12] });
  // fuel berth on the quay: dispenser, hose reel, spill kit
  const fx = 107.7, fz = 94.4;
  kit.box({ size: [1.5, 0.08, 1.2], pos: [fx, L, fz], mat: conc });
  kit.box({ size: [0.9, 1.5, 0.5], pos: [fx, L + 0.08, fz + 0.1], mat: { name: 'metal_painted', color: '#c4bfae', roughness: 0.6 } });
  kit.box({ size: [0.92, 0.3, 0.52], pos: [fx, L + 1.28, fz + 0.1], mat: PAL.red, collide: false, faces: kit.F.SIDES });
  kit.sign({ text: 'FUEL BERTH\nENGINES OFF', pos: [fx, L + 1.42, fz - 0.162], facing: 'n', style: 'stencil', height: 0.24, width: 0.8, color: '#f0ead8' });
  lens(kit, 'always', 0xff3524, [fx + 0.3, L + 0.95, fz - 0.16], [0.07, 0.07, 0.02]); lens(kit, 'waterfront', 0xffb02e, [fx - 0.15, L + 0.95, fz - 0.16], [0.3, 0.12, 0.012]);
  ring(kit, PAL.rubber, [fx - 0.62, L + 0.9, fz + 0.1], 0.32, 0.05, { plane: 'x', segs: 12, tube: 5 }); ring(kit, PAL.rubber, [fx - 0.7, L + 0.9, fz + 0.1], 0.26, 0.05, { plane: 'x', segs: 12, tube: 5 });
  kit.cable({ from: [fx - 0.66, L + 0.6, fz + 0.1], to: [fx - 1.9, L + 0.06, fz + 1.2], sag: 0.1, radius: 0.03, mat: PAL.rubber });
  kit.box({ size: [0.6, 0.55, 0.45], pos: [fx + 1.2, L, fz + 0.2], mat: PAL.yellow });
  kit.sign({ text: 'SPILL KIT', pos: [fx + 1.2, L + 0.32, fz - 0.03], facing: 'n', style: 'stencil', height: 0.12, width: 0.5, color: '#1c1c1c' });
  kit.decal('oil', { pos: [fx - 1.2, L + 0.006, fz + 0.6], size: 1.8 });
  kit.anchor('waterfront.fuel', [x0 - 2.2, L, 68], -90);
  kit.anchor('waterfront.fuel.berth', [fx - 0.2, L, fz - 1.4], 180);
  kit.cover([x0 - 0.8, L, 72.5]); kit.cover([x0 - 0.8, L, 63]);
}

function netStore(kit) {
  const L = kit.LOT, [x0, z0, x1, z1] = STORE, core = kit.core, tarW = { name: 'wood_planks', color: '#3b352e' }, tar = kit.mat(PAL.tar), eave = L + 2.7, rise = 1.0;
  kit.wall({ from: [x0, z0 + 0.07], to: [x1, z0 + 0.07], y0: L, height: 2.7, thick: 0.14, mat: tarW, matBack: { name: 'wood_planks', color: '#6b5d4c' }, trim: false });
  for (const [x, a, b] of [[x0 + 0.07, z1 - 0.3, z0 + 0.14], [x1 - 0.07, z0 + 0.14, z1 - 0.3]]) kit.wall({ from: [x, a], to: [x, b], y0: L, height: 2.7, thick: 0.14, mat: tarW, matBack: { name: 'wood_planks', color: '#6b5d4c' }, trim: false });
  kit.roof({ rect: [x0, z0, x1, z1], y: eave, type: 'shed', height: rise, axis: 'x', slope: 'n', mat: 'corrugated_rust', gable: tarW, overhang: 0.5 });
  const posts = [x0 + 0.12, 82.5, 86.9, 91.3, 95.7, x1 - 0.12];
  for (const x of posts) { kit.box({ size: [0.2, eave + rise - L - 0.14, 0.2], pos: [x, L, z1 - 0.12], mat: PAL.tar }); if (x > x0 + 1 && x < x1 - 1) kit.box({ size: [0.16, 2.7, 0.16], pos: [x, L, z0 + 0.24], mat: PAL.tar, collide: false }); }
  kit._strut(tar, [x0, eave + rise - 0.2, z1 - 0.12], [x1, eave + rise - 0.2, z1 - 0.12], 0.16, 0.22);
  for (const x of posts.slice(1, -1)) { kit._strut(tar, [x, eave + rise - 0.26, z1 - 0.12], [x, eave - 0.1, z0 + 0.24], 0.12, 0.16); for (const s of [-1, 1]) kit._strut(tar, [x, eave + rise - 0.9, z1 - 0.12], [x + s * 0.7, eave + rise - 0.24, z1 - 0.12], 0.08, 0.08); }
  kit.sign({ text: 'NET & BUOY STORE', pos: [84.7, eave + rise - 0.62, z1 + 0.05], facing: 's', style: 'shop', height: 0.4, width: 3.8, color: '#e6dcc0', bg: '#2a2622', backing: PAL.tar });
  kit.slab({ rect: [x0 + 0.14, z0 + 0.14, x1 - 0.14, z1 + 0.2], y: L + 0.03, thick: 0.05, mat: { name: 'wood_planks', color: '#4d443a' }, surface: 'wood', faces: kit.F.PY | kit.F.SIDES, map: false });
  const fl = L + 0.03, back = z0 + 0.16;

  // bay 1: nets hung to dry on a pole, a heap on the floor
  kit._strut(tar, [x0 + 0.3, L + 2.45, z0 + 1.0], [82.3, L + 2.45, z0 + 1.0], 0.07, 0.07);
  core.flags({ shadow: false }, () => {
    for (const [a, b, lo, c] of [[78.5, 80.0, 0.5, '#2a4a43'], [80.1, 81.3, 0.3, '#34564c'], [81.35, 82.2, 0.9, '#273f3a']]) {
      face(kit, { name: 'tarp', color: c }, [[a, L + 2.45, z0 + 1.0], [b, L + 2.45, z0 + 1.0], [b - 0.05, L + lo, z0 + 0.78], [a + 0.06, L + lo + 0.1, z0 + 0.74]], [0, 0, 1], { double: true });
      face(kit, { name: 'tarp', color: c }, [[a, L + 2.45, z0 + 1.0], [b, L + 2.45, z0 + 1.0], [b - 0.1, L + lo + 0.5, z0 + 1.3], [a + 0.1, L + lo + 0.7, z0 + 1.34]], [0, 0, 1], { double: true });
    }
  });
  netHeap(kit, [79.6, fl, 82.6], { size: 1.7, floats: 7 }); netHeap(kit, [81.4, fl, 84.3], { size: 1.2 });
  for (let i = 0; i < 5; i++) ball(kit, i % 2 ? PAL.orange : PAL.white, [78.7 + i * 0.32, L + 2.2 - (i % 3) * 0.12, z0 + 0.5], 0.11, { segs: 10 });
  // bay 2: buoy racks and two harbour mooring buoys
  for (const y of [0.55, 1.2, 1.85]) { kit.box({ size: [4.0, 0.04, 0.5], pos: [84.7, fl + y, back + 0.3], mat: { name: 'wood_planks', color: '#6b5d4c' }, collide: false }); }
  for (const x of [82.8, 84.7, 86.6]) kit.box({ size: [0.07, 2.0, 0.5], pos: [x, fl, back + 0.3], mat: PAL.tar, collide: false });
  kit.collider({ size: [4.0, 2.0, 0.55], pos: [84.7, fl, back + 0.3], surface: 'wood' });
  const cols = [PAL.orange, PAL.yellow, PAL.white, PAL.red, PAL.blue, PAL.green], rr = kit.rng('buoys');
  for (const y of [0.59, 1.24, 1.89]) for (let i = 0; i < 9; i++) { if (rr() < 0.18) continue; const r = 0.13 + rr() * 0.06; ball(kit, cols[Math.floor(rr() * cols.length)], [83.0 + i * 0.42, fl + y + r, back + 0.3 + (rr() - 0.5) * 0.1], r, { segs: 12, fine: true }); }
  mooringBuoy(kit, [83.5, fl, 82.9], { r: 0.6 }); mooringBuoy(kit, [85.3, fl, 83.5], { r: 0.5, mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.8 } });
  potBuoy(kit, [86.3, fl, 82.4], { lean: 0.25 }); potBuoy(kit, [86.5, fl, 82.0], { mat: PAL.yellow, lean: -0.15 }); potBuoy(kit, [86.2, fl, 81.7], { mat: PAL.white, lean: 0.1 });
  // bay 3: the store scale and the HELIX console that prints the tally
  const sx = 88.2, sz = 82.2;
  kit.box({ size: [1.5, 0.1, 1.5], pos: [sx, fl, sz], mat: 'diamond_plate', surface: 'metal' });
  kit.box({ size: [1.56, 0.06, 1.56], pos: [sx, fl, sz], mat: PAL.steel, collide: false, faces: kit.F.SIDES });
  kit.box({ size: [0.2, 1.5, 0.16], pos: [sx, fl, sz - 0.86], mat: { name: 'metal_painted', color: '#2f4b46', roughness: 0.6 } });
  core.cyl(kit.mat({ name: 'metal_painted', color: '#2f4b46', roughness: 0.6 }), [sx, fl + 1.72, sz - 0.9], [sx, fl + 1.72, sz - 0.78], 0.34, 0.34, { segs: 14, caps: 0 });
  core.cyl(kit.mat({ name: 'ceramic', color: '#a39c88' }), [sx, fl + 1.72, sz - 0.8], [sx, fl + 1.72, sz - 0.775], 0.31, 0.31, { segs: 14, caps: 2 });
  for (let i = 0; i <= 10; i++) { const a = (-135 + i * 27) * Math.PI / 180, r0 = i % 5 ? 0.255 : 0.225, P = (r) => [sx + Math.sin(a) * r, fl + 1.72 + Math.cos(a) * r, sz - 0.768]; kit._strut(kit.mat(PAL.steel), P(r0), P(0.295), i % 5 ? 0.008 : 0.016, 0.006, false); }
  for (const [t, dx, dy] of [['0', -0.12, -0.115], ['250', 0, 0.16], ['500', 0.1, -0.115]]) kit.sign({ text: t, pos: [sx + dx, fl + 1.72 + dy, sz - 0.776], facing: 's', style: 'stencil', height: 0.07, width: 0.13, color: '#1b1d20' });
  kit.sign({ text: 'MAX 500 kg', pos: [sx, fl + 1.25, sz - 0.775], facing: 's', style: 'plate', height: 0.08, width: 0.36 });
  kit.terminal({ id: 'side.scale', pos: [89.9, fl, sz - 0.55], facing: 's', label: 'STORE SCALE', prompt: 'Use the store scale', puzzle: { type: 'distribute', title: 'Fair Shares', names: ['Bram', 'Ingrid', 'Sol', 'Mattie'], item: 'ration tins', briefing: 'Four people are sitting the night out in the net loft, and one haul of stores has to do for all of them. Share everything fairly. The scale prints whatever you tell it.' } });
  kit.box({ size: [1.9, 0.05, 0.8], pos: [89.3, fl + 0.8, back + 0.5], mat: { name: 'wood_planks', color: '#6b5d4c' } });
  for (const x of [88.45, 90.15]) kit.box({ size: [0.07, 0.8, 0.7], pos: [x, fl, back + 0.5], mat: PAL.tar, collide: false });
  kit.box({ size: [0.5, 0.2, 0.34], pos: [88.9, fl + 0.85, back + 0.45], mat: { name: 'wood_crate' }, collide: false });
  lantern(kit, [90.05, fl + 0.85, back + 0.55], { intensity: 14, range: 9 });
  // bay 4: rope
  for (const [x, y, R] of [[92.0, 1.75, 0.34], [92.9, 1.8, 0.4], [93.9, 1.7, 0.3], [94.8, 1.78, 0.36]]) { for (let k = 0; k < 3; k++) ring(kit, k === 1 ? PAL.ropeOld : PAL.rope, [x, fl + y, back + 0.07 + k * 0.07], R - k * 0.02, 0.035, { plane: 'z', segs: 18, tube: 6 }); kit.box({ size: [0.06, 0.06, 0.3], pos: [x, fl + y + R - 0.06, back + 0.12], mat: PAL.tar, collide: false }); }
  ropeCoil(kit, [92.4, fl, 81.2], { radius: 0.55, turns: 4, rope: 0.05, collide: true }); ropeCoil(kit, [93.9, fl, 80.7], { old: true, tail: 120 }); ropeCoil(kit, [94.9, fl, 82.0], { radius: 0.36, turns: 2 });
  kit.prop('cable_reel', { pos: [93.3, fl, 83.9], rotY: 10 });
  // the anchor leaning in the corner of bay 4
  kit.at({ pos: [95.2, fl, back + 0.2], rotY: 0 }, () => {
    const ir = kit.mat(PAL.rust);
    kit._strut(ir, [0, 0.1, 0.5], [0, 1.9, 0.02], 0.09, 0.09); kit._strut(ir, [-0.55, 1.72, 0.06], [0.55, 1.72, 0.06], 0.07, 0.07);
    kit._strut(ir, [0, 0.1, 0.5], [-0.6, 0.55, 0.36], 0.09, 0.07); kit._strut(ir, [0, 0.1, 0.5], [0.6, 0.55, 0.36], 0.09, 0.07);
    for (const s of [-1, 1]) kit._strut(ir, [s * 0.6, 0.55, 0.36], [s * 0.5, 0.78, 0.3], 0.2, 0.04);
    ring(kit, PAL.rust, [0, 2.0, 0.0], 0.1, 0.025, { plane: 'z', segs: 8, tube: 4 });
  });
  // bay 5: under the net loft. Fish boxes, a work bench, the loft ladder and its shuttered hatch with a light behind
  const lx0 = 95.7, ly = L + 2.15;
  kit.slab({ rect: [lx0, z0 + 0.14, x1 - 0.14, z1 - 0.9], y: ly, thick: 0.1, mat: { name: 'wood_planks', color: '#5d5142' }, surface: 'wood', map: false });
  kit.wall({ from: [lx0 + 0.05, z0 + 0.14], to: [lx0 + 0.05, z1 - 0.9], y0: ly, height: eave + 0.35 - ly, thick: 0.08, mat: tarW, trim: false, map: false, collide: false });
  face(kit, tarW, [[lx0, ly, z1 - 0.9], [x1 - 0.14, ly, z1 - 0.9], [x1 - 0.14, eave + rise - 0.25, z1 - 0.9], [lx0, eave + rise - 0.25, z1 - 0.9]], [0, 0, 1]);
  face(kit, tarW, [[lx0, ly, z1 - 0.9], [x1 - 0.14, ly, z1 - 0.9], [x1 - 0.14, eave + rise - 0.25, z1 - 0.9], [lx0, eave + rise - 0.25, z1 - 0.9]], [0, 0, -1]);
  lens(kit, 'always', 0xffc27a, [97.8, ly + 0.72, z1 - 0.885], [0.9, 0.05, 0.02]); lens(kit, 'always', 0xffc27a, [97.8, ly + 0.5, z1 - 0.885], [0.9, 0.035, 0.02]); lens(kit, 'always', 0xffc27a, [97.8, ly + 0.3, z1 - 0.885], [0.9, 0.035, 0.02]);
  kit.box({ size: [1.1, 0.75, 0.05], pos: [97.8, ly + 0.15, z1 - 0.87], mat: { name: 'wood_planks', color: '#4a4036' }, collide: false, faces: kit.F.SIDES });
  kit.light({ kind: 'wall', pos: [97.8, ly + 0.45, z1 - 0.6], facing: 's', always: true, color: 0xffc27a, intensity: 9, range: 7, fixture: false });
  for (const s of [-0.22, 0.22]) kit._strut(tar, [96.5 + s, fl, z1 - 1.5], [96.5 + s, ly + 0.6, z1 - 0.95], 0.06, 0.08);
  for (let k = 1; k < 8; k++) kit._strut(tar, [96.28, fl + k * 0.32, z1 - 1.5 + k * 0.073], [96.72, fl + k * 0.32, z1 - 1.5 + k * 0.073], 0.04, 0.04, false);
  kit.sign({ text: 'NET LOFT\nKNOCK', pos: [96.5, ly - 0.4, z1 - 0.895], facing: 's', style: 'plate', height: 0.24, width: 0.6 });
  fishBoxes(kit, [98.9, fl, back + 0.6], { n: 6, rotY: 4 }); fishBoxes(kit, [98.9, fl, back + 1.25], { n: 4, rotY: -3 }); fishBoxes(kit, [98.0, fl, back + 0.55], { n: 3, rotY: 92 });
  kit.pickup('medkit', { id: 'waterfront.store.medkit', pos: [89.6, fl + 0.9, back + 0.5] });
  kit.light({ kind: 'post', pos: [88.8, eave + 0.45, 83.4], color: SODIUM, intensity: 60, range: 12 });
  // out front on the cobbles
  lobsterPot(kit, [79.4, L, 87.2], 24); lobsterPot(kit, [80.6, L, 87.5], -12, { old: true });
  kit.prop('pallet', { pos: [100.9, L, 84.6], rotY: 4 }); kit.prop('barrel', { pos: [77.2, L, 80.4], color: '#2f5d8a' }); kit.prop('barrel', { pos: [77.25, L, 81.3], color: '#8a2f25' });
  kit.anchor('waterfront.store', [88.8, L, 88.2], 0);
  kit.anchor('waterfront.store.scale', [89.9, L, 83.4], 0);
  kit.anchor('waterfront.store.hatch', [96.9, L, 86.9], 0);
  kit.anchor('waterfront.store.knock', [96.5, ly - 1.4, z1 - 0.8], 0);
  kit.cover([87.2, L, 86.6]); kit.cover([95.7, L, 86.8]);
}

function quayClutter(kit) {
  const L = kit.LOT;
  // lobster pots stacked for the season, east of the store front
  potStack(kit, [101.6, L, 87.4], { cols: 4, rows: 2, high: 4, seed: 'potsA' });
  potStack(kit, [102.3, L, 89.4], { cols: 3, rows: 2, high: 3, seed: 'potsB' });
  potStack(kit, [91.2, L, 90.6], { cols: 4, rows: 2, high: 3, seed: 'potsC', rotY: 6 });
  potStack(kit, [96.4, L, 91.3], { cols: 3, rows: 1, high: 2, seed: 'potsD', rotY: -9 });
  lobsterPot(kit, [95.3, L, 93.6], 40); lobsterPot(kit, [100.1, L, 91.6], 80, { old: true }); lobsterPot(kit, [90.2, L, 93.2], -20, { old: true });
  potBuoy(kit, [94.6, L, 92.9], { lean: 0.3 }); potBuoy(kit, [100.6, L, 90.4], { mat: PAL.yellow, lean: -0.2 });
  // rope, boxes and lifebuoys along the quay strip
  ropeCoil(kit, [70.4, L, 94.2], { radius: 0.55, turns: 4, rope: 0.05, collide: true }); ropeCoil(kit, [82.3, L, 94.6], { old: true, tail: 160 }); ropeCoil(kit, [43.6, L, 93.8], { tail: 20 }); ropeCoil(kit, [24.5, L, 94.4], { old: true, radius: 0.5 });
  fishBoxes(kit, [73.2, L, 95.0], { n: 5, rotY: 8 }); fishBoxes(kit, [74.1, L, 95.1], { n: 3, rotY: -5 }); fishBoxes(kit, [38.2, L, 94.9], { n: 4, rotY: 85 });
  lifebuoyPost(kit, [76.6, L, 95.4], 180); lifebuoyPost(kit, [41.2, L, 95.4], 180); lifebuoyPost(kit, [104.9, L, 95.4], 180);
  netHeap(kit, [68.3, L, 91.6], { size: 1.5 }); netHeap(kit, [33.4, L, 92.6], { size: 1.8, floats: 8 });
  // timber and slip gear west of the road, beside the low yard
  for (let k = 0; k < 4; k++) kit.box({ size: [0.9 - (k % 2) * 0.1, 0.16, 5.2 - k * 0.3], pos: [44.2, L + k * 0.17, 79.5 + (k % 2) * 0.2], rotY: k * 1.5 - 2, mat: { name: 'wood_planks', color: k % 2 ? '#8a7355' : '#7a6548' }, collide: k === 3 });
  kit.collider({ size: [1.0, 0.68, 5.4], pos: [44.2, L, 79.5], surface: 'wood' });
  kit.prop('pallet', { pos: [47.4, L, 88.6], rotY: 12 }); kit.prop('crate', { pos: [47.4, L + 0.14, 88.6], rotY: 24 }); kit.prop('barrel', { pos: [45.6, L, 89.2], color: '#6b6f73' });
  kit.prop('tire_stack', { pos: [53.0, L, 90.6] }); kit.prop('cable_reel', { pos: [67.6, L, 78.6], rotY: 100 });
  mooringBuoy(kit, [29.6, L, 90.6], { r: 0.62 }); mooringBuoy(kit, [31.2, L, 91.4], { r: 0.5, mat: { name: 'metal_painted', color: '#2f5d5a', roughness: 0.8 } });
  // crates the Petrel's crew left where they stood (set dressing; the Fair Shares job spawns the ones that matter)
  kit.prop('crate', { pos: [79.6, L, 97.5 - 2.6], rotY: 30, scale: 0.8 });
  kit.decal('tiremarks', { pos: [60, L + 0.006, 58], size: [3, 9], rot: 4 }); kit.decal('tiremarks', { pos: [61, L + 0.006, 82], size: [3, 8], rot: -6 }); kit.decal('oil', { pos: [58.3, L + 0.006, 70], size: 2.2 });
  kit.decal('stain', { pos: [72, L + 0.006, 84], size: 4 }); kit.decal('grime', { pos: [25, L + 0.006, 88.5], size: 5 });
  kit.decal('stain', { pos: [100, L + 0.006, 80.5], size: 3 }); kit.decal('manhole', { pos: [60, L + 0.006, 67], size: 0.9 }); kit.decal('crack', { pos: [18, L + 0.006, 69.5], size: 3 });
  for (const [x, y, z, yaw] of [[54, L + 0.72, 103.05, 170], [78, L + 0.72, 103.05, 200], [30, L + 0.72, 103.05, 150], [44.2, L + 0.69, 74, 90], [75.8, L + 0.69, 93, 240]]) gull(kit, [x, y, z], yaw);
}

function lampsAndMarks(kit) {
  const L = kit.LOT, core = kit.core, tar = kit.mat(PAL.tar);
  // a few sodium roadway lamps (waterfront power)
  for (const [x, z, r] of [[55.2, 57.5, 'e'], [64.9, 68.5, 'w'], [42.4, 69.4, 'e'], [77.2, 76.4, 'e'], [45.2, 91.0, 'e'], [102.6, 78.2, 'w']]) kit.streetLamp({ pos: [x, L, z], rotY: r, style: 'cobra', color: SODIUM, height: 7 });
  // channel marks. Starboard-hand dolphin (green) east of the pier, port-hand can (red) off the crane.
  const dx = 101, dz = 128;
  for (const [a, b] of [[-0.5, -0.3], [0.5, -0.3], [0, 0.55]]) { core.cyl(tar, [dx + a * 1.5, -2.85, dz + b * 1.5], [dx + a * 0.35, 2.3, dz + b * 0.35], 0.2, 0.16, { segs: 8, caps: 2 }); }
  ring(kit, PAL.rust, [dx, 1.5, dz + 0.02], 0.36, 0.04, { segs: 8, tube: 4 });
  kit.box({ size: [0.5, 0.5, 0.06], pos: [dx, 2.5, dz], mat: PAL.green, collide: false }); kit.box({ size: [0.08, 0.6, 0.08], pos: [dx, 2.2, dz + 0.06], mat: PAL.galv, collide: false });
  kit.light({ kind: 'beacon', pos: [dx, 3.1, dz], always: true, color: NAV_GREEN });
  kit.collider({ size: [1.4, 5, 1.4], pos: [dx, -2.85, dz], surface: 'wood' });
  gull(kit, [dx + 0.18, 2.3, dz + 0.2], 30);
  const bx = 69, bz = 133;
  mooringBuoy(kit, [bx, WATER - 0.5, bz], { r: 0.7, mat: { name: 'metal_painted', color: '#a3231a', roughness: 0.7 } });
  core.cyl(kit.mat(PAL.galv), [bx, WATER + 0.55, bz], [bx, WATER + 1.7, bz], 0.03, 0.03, { segs: 5, caps: 0 });
  kit.light({ kind: 'beacon', pos: [bx, WATER + 1.8, bz], always: true });
  mooringBuoy(kit, [96, WATER - 0.42, 116], { r: 0.55, mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.8 } });
  mooringBuoy(kit, [73.5, WATER - 0.42, 113.5], { r: 0.5, mat: { name: 'metal_painted', color: '#b3461c', roughness: 0.8 } });
  for (const [x, z, m] of [[94, 109.5, PAL.orange], [98.5, 122, PAL.yellow], [106, 113, PAL.orange], [66, 111, PAL.white], [40, 112, PAL.orange], [35.5, 117.5, PAL.yellow]]) potBuoy(kit, [x, WATER - 0.1, z], { mat: m, lean: 0.12 });
  // sea fog drifting in over the pier and the slip (always there; it is the night, not the power)
  const fog = (x, y, z, o = {}) => kit.emitter({ kind: 'smoke', sound: null, pos: [x, y, z], rate: 0.45, life: 15, size: [4, 10], vel: [0.32, 0.02, -0.16], spread: 0.5, color: [0.36, 0.41, 0.46], alpha: 0.055, ...o });
  fog(70, WATER + 0.6, 128); fog(88, WATER + 0.8, 142, { vel: [0.1, 0.02, -0.3] }); fog(44, WATER + 0.5, 122, { vel: [0.36, 0.02, -0.08] }); fog(104, WATER + 0.6, 120, { vel: [-0.2, 0.02, -0.22] });
  fog(56, WATER + 0.9, 112, { rate: 0.3 }); fog(30, 0.6, 100, { rate: 0.25, size: [3, 8], alpha: 0.04 }); fog(84, 0.7, 99, { rate: 0.25, size: [3, 7], alpha: 0.04, vel: [0.05, 0.02, -0.2] });
}

function spawns(kit) {
  const L = kit.LOT;
  // free roam: Castellan units that drift back into the Works until its power returns
  kit.spawn('ambient.waterfront', 'drone', [98, 5, 78], { patrol: ['waterfront.fuel', 'waterfront.store', 'waterfront.office'] });
  kit.spawn('ambient.waterfront', 'drone', [44, 5, 88], { patrol: ['waterfront.lowyard.ramp', 'waterfront.slip', 'waterfront.crane.base'] });
  kit.spawn('ambient.waterfront', 'hound', [96, L, 58], { patrol: ['waterfront.office', 'waterfront.fuel', 'waterfront.store'] });
  kit.spawn('ambient.waterfront', 'hound', [24, L, 90], { patrol: ['waterfront.slip', 'waterfront.lowyard.ramp', 'waterfront.pump.door'] });
  kit.spawn('ambient.waterfront', 'trooper', [70, L, 86], { patrol: ['waterfront.store', 'waterfront.pier', 'waterfront.gate'] });
  kit.spawn('ambient.waterfront', 'drone', [86, 5, 126], { patrol: ['waterfront.pier.mid', 'waterfront.pier.head'] });
  // High Tide: the Wasps nesting on Crane 2, and the second flight that comes in off the water
  kit.spawn('side.hightide.nest', 'drone', [55.6, 16.4, 79.5], { yawDeg: 0 });
  kit.spawn('side.hightide.nest', 'drone', [64.6, 16.2, 84.5], { yawDeg: 0 });
  kit.spawn('side.hightide.nest', 'drone', [55.2, 17.0, 90], { yawDeg: 0 });
  kit.spawn('side.hightide.nest', 'drone', [64.9, 15.6, 97], { yawDeg: 0 });
  kit.spawn('side.hightide.flight', 'drone', [52, 9, 108], { yawDeg: 0, alert: true });
  kit.spawn('side.hightide.flight', 'drone', [68, 9, 110], { yawDeg: 0, alert: true });
  kit.spawn('side.hightide.flight', 'drone', [60, 11, 116], { yawDeg: 0, alert: true });
  // Fair Shares: custodians nosing at the stores the Petrel's crew left on the quay
  kit.spawn('side.shares.guard', 'hound', [50.5, L, 98.5], { yawDeg: 0 });
  kit.spawn('side.shares.guard', 'hound', [93.5, L, 95], { yawDeg: -90 });
  // Lights Home: units roosting on the pier head
  kit.spawn('side.lights.pier', 'hound', [86, PIER.deck, 131], { yawDeg: 0 });
  kit.spawn('side.lights.pier', 'drone', [83, 4.2, 137.5], { yawDeg: 0 });
  kit.spawn('side.lights.pier', 'drone', [89.5, 4.6, 134], { yawDeg: 0 });
  kit.anchor('waterfront.salvage.slip', [51.2, L, 101.4], 180);
  kit.anchor('waterfront.salvage.pots', [94.3, L, 95.1], 180);
  kit.anchor('waterfront.salvage.pier', [86.9, PIER.deck, 111.2], 180);
  kit.anchor('waterfront.yard', [60, L, 66], 180);
  kit.anchor('waterfront.quay', [60, L, 99], 180);
}

export default {
  id: 'waterfront',
  bounds: RECT,
  build(kit, G) {
    const L = kit.LOT;
    yardGround(kit, { office: OFFICE });
    kit.zone('waterfront', RECT, { label: 'Breakwater Works', ambience: 'waterfront' });
    gate(kit);
    buildPumpHouse(kit, G);
    buildLowYard(kit, G);
    office(kit);
    containers(kit);
    fuelDock(kit);
    netStore(kit);
    buildCrane(kit, G);
    buildSlipway(kit, G);
    buildPier(kit, G);
    buildWorkboat(kit, G);
    quayClutter(kit);
    yardProps(kit);
    lampsAndMarks(kit);
    spawns(kit);
    buildJobs(kit, G, { scale: [88.2, L + 0.03, 82.2] });
  },
};
