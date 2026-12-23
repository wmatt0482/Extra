// Warehouse B, the secured store. Block walls to three metres, no windows, one shutter and one staff door on the
// yard (both need the foreman's code, flag story.warehouse.bkey). Inside: the caged parts store behind the load
// limiter m3.cage, a mezzanine reached from inside the cage, and under the mezzanine a Castellan service dock
// whose shutter (warehouse.b.bay) stays down until the mission raises it.
import { C, SODIUM, shell, rack, load, cartons, battery } from './parts.js';

export function buildB(kit, G, RECT) {
  const L = kit.LOT, F = kit.F, [x0, z0, x1, z1] = RECT, TOP = 8.4, rnd = kit.rng('pier9-b');
  const ix0 = x0 + 0.24, ix1 = x1 - 0.24, iz0 = z0 + 0.24, iz1 = z1 - 0.24;
  const CX = -94, CZ = 69.86, DECK = 3.5, MX = -96, MZ = 70;     // cage fence lines; mezzanine level, east edge, north edge

  shell(kit, {
    rect: RECT, top: TOP, zone: 'warehouse', wall: { name: 'corrugated_steel', color: '#727a74' }, dado: 3.0, trussX: [-106, -100, -94, -88, -82],
    skylights: [{ rect: [-104.2, 57.5, -101.8, 60.5], shaft: true }, { rect: [-86.2, 55.5, -83.8, 58.5] }, { rect: [-86.2, 72.5, -83.8, 75.5], shaft: true }, { rect: [-104.2, 74.5, -101.8, 77.5], shaft: true, floor: DECK }],
    openings: { e: [{ z: 62, width: 4.4, height: 4.2 }, { z: 70, width: 1.0, height: 2.1, type: 'door' }] },
  });
  for (const [x, z] of [[-100, 58], [-88, 58], [-88, 74], [-100, 75.5], [-94, 66]]) kit.light({ kind: 'highbay', pos: [x, 5.8, z], zone: 'warehouse' });
  kit.zone('warehouse.b', RECT, { label: 'Warehouse B', ambience: 'hall', y0: 0, y1: TOP - 0.2 });
  kit.zone('warehouse.b.roof', RECT, { ambience: 'rooftop', y0: TOP - 0.1, y1: 20, mapLabel: false });
  kit.trigger({ id: 'm3.b.inside', box: [ix0, 0, iz0, ix1, TOP - 0.4, iz1] });

  // ---- the yard face ----------------------------------------------------------------------------------------
  for (const s of [-1, 1]) kit.box({ size: [0.36, 4.2, 0.16], pos: [x1 - 0.12, L, 62 + s * 2.28], mat: 'hazard_stripes', collide: false, faces: F.SIDES, tile: 0.5 });
  kit.box({ size: [0.4, 0.3, 4.72], pos: [x1 - 0.12, L + 4.2, 62], mat: C.steel, collide: false });
  kit.door({ id: 'warehouse.b.shutter', pos: [x1 - 0.12, L, 62], facing: 'e', width: 4.4, height: 4.2, type: 'rollup', needs: 'story.warehouse.bkey' });
  kit.door({ id: 'warehouse.b.door', pos: [x1 - 0.12, L, 70], facing: 'e', width: 1.0, height: 2.1, type: 'swing', look: 'steel', needs: 'story.warehouse.bkey' });
  kit.sign({ text: 'PIER 9  ·  B', pos: [x1 + 0.02, L + 6.2, 66], facing: 'e', style: 'stencil', height: 1.2, color: '#d9d5c8' });
  kit.sign({ text: 'SECURE STORE\nNO ENTRY WITHOUT THE FOREMAN', pos: [x1 + 0.06, L + 1.8, 67.6], facing: 'e', style: 'danger', height: 0.5 });
  kit.sign({ text: 'STAFF', pos: [x1 + 0.06, L + 2.4, 70], facing: 'e', style: 'plate', height: 0.2 });
  kit.light({ kind: 'wall', pos: [x1 + 0.08, L + 4.9, 64.9], facing: 'e', zone: 'warehouse', color: SODIUM, intensity: 26, range: 11 });
  kit.light({ kind: 'emergency', pos: [x1 + 0.12, L + 2.6, 70.9] });
  kit.sign({ text: 'PIER 9  ·  WAREHOUSE B', pos: [-94.5, L + 6.2, z0 - 0.02], facing: 'n', style: 'stencil', height: 1.3, color: '#d9d5c8' });
  for (const gx of [-106, -97, -88, -81]) kit.decal('leak', { pos: [gx, L + 5.6, z0 - 0.015], normal: [0, 0, -1], size: [1.6, 3.6], opacity: 0.6 });
  kit.anchor('m3.b.door', [x1 + 1.3, L, 70], -90); kit.anchor('m3.b.entry', [x1 - 2.4, L, 70], 90);

  // ---- receiving floor: racking by the north wall, loose loads for cover ---------------------------------
  rack(kit, { pos: [-92.6, L, 51], axis: 'x', bays: 5, seed: 'b-n1' });
  rack(kit, { pos: [-92.6, L, 55.8], axis: 'x', bays: 4, seed: 'b-n2', fill: 0.7 });
  for (const [x, z] of [[-90.2, 65.2], [-88.9, 65.4], [-83.6, 67.2], [-86.4, 77.4], [-85.1, 77.2], [-91.4, 79.6], [-80.2, 74.8], [-80.3, 76.1], [-89.5, 71.6]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.15 });
  cartons(kit, [-84, 78.5, -79, 81.3], 6, 'b-cartons', L);
  kit.box({ size: [0.12, 0.01, 20], pos: [-79.6, L, 66], mat: C.yellow, collide: false, faces: F.PY });
  for (const [t, x, z, s] of [['tiremarks', -84, 62.4, 5], ['oil', -87, 69, 2.2], ['stain', -90, 75, 3], ['crack', -82, 71, 3]]) kit.decal(t, { pos: [x, L, z], size: s, rot: rnd() * 360, opacity: 0.7 });
  kit.cover([-90.9, L, 66.4]); kit.cover([-86.6, L, 78.6]); kit.cover([-81.4, L, 75.4]); kit.cover([-84.6, L, 68]); kit.cover([-90.6, L, 72.6]);
  kit.light({ kind: 'emergency', pos: [ix1 - 0.1, L + 4.7, 62] }); kit.light({ kind: 'emergency', pos: [-86, L + 4.6, iz1 - 0.1] });
  battery(kit, [ix1 - 0.07, L + 3.3, 66.4], 'w'); battery(kit, [-87, L + 3.3, iz1 - 0.07], 'n'); battery(kit, [ix0 + 0.07, L + 3.3, 58.6], 'e'); battery(kit, [ix0 + 0.07, DECK + 2.5, 74.6], 'e'); battery(kit, [-86, L + 3.3, iz0 + 0.07], 's'); battery(kit, [-100.5, L + 3.6, CZ - 0.1], 'n');
  battery(kit, [-104, L + 3.6, iz0 + 0.07], 's'); battery(kit, [MX + 0.07, L + 2.75, 80.4], 'e'); battery(kit, [-101, DECK + 2.7, iz1 - 0.07], 'n'); battery(kit, [ix0 + 0.07, L + 3.3, 66.8], 'e');
  battery(kit, [-90, L + 3.6, z1 + 0.09], 's'); battery(kit, [-103, L + 3.6, z1 + 0.09], 's');                 // on the south wall, over the container rows
  kit.anchor('m3.b.cells', [-80.6, L, 79.4]); kit.anchor('m3.b.medkit', [-81.2, L, 65.6]); kit.anchor('m3.b.floor', [-86, L, 72]);

  // ---- the cage -----------------------------------------------------------------------------------------------
  kit.fence({ path: [[CX, iz0], [CX, CZ]], height: 4.4, gaps: [[57.4 - iz0, 60.6 - iz0]] });
  kit.fence({ path: [[CX, CZ], [-109.45, CZ]], height: 4.4 });
  kit.fence({ path: [[CX, L + 2.62, 57.4], [CX, L + 2.62, 60.6]], height: 1.78 });
  kit.door({ id: 'warehouse.b.cage', type: 'gate', pos: [CX + 0.1, L, 59], facing: 'e', width: 3.2, height: 2.6, needs: 'terminal.m3.cage', prompt: 'Open cage' });
  kit.terminal({ id: 'm3.cage', pos: [CX + 1.05, L, 62.4], facing: 'e', puzzle: { type: 'percent-load', bay: 'Cage 2' }, label: 'CAGE LOAD LIMITER' });
  kit.sign({ text: 'CAGE 2  ·  CONTROLLED PARTS\nGRID COMPONENTS', pos: [CX + 0.06, L + 3.3, 59], facing: 'e', style: 'warning', height: 0.5 });
  kit.light({ kind: 'emergency', pos: [CX + 0.3, L + 4.2, 61.2] });
  kit.box({ size: [0.5, 0.9, 0.36], pos: [CX + 1.05, L, 64.0], mat: C.yellow, surface: 'metal' });                 // battery work lamp beside the limiter
  kit.light({ kind: 'flood', pos: [CX + 1.05, L + 1.05, 64.0], dir: [0.25, -0.5, -0.8], always: true, color: 0xffd9a0, intensity: 60, range: 14, pool: 3 });
  kit.light({ kind: 'interior', pos: [CX - 3.4, L + 3.0, 59], always: true, fixture: false, color: 0xffdcae, intensity: 11, range: 10, pool: 0, glow: false, priority: 1 });   // its spill through the mesh
  kit.zone('warehouse.b.cage', [ix0, iz0, CX, CZ], { label: 'Cage 2', ambience: 'hall', y0: 0, y1: 4.6, mapLabel: false });
  kit.anchor('m3.cage', [CX + 2.0, L, 62.4], 90); kit.anchor('m3.cage.gate', [CX + 1.6, L, 59], 90);
  // parts shelving: three rows, an aisle by the gate, tall racking on the north wall
  rack(kit, { kind: 'parts', pos: [-109.6, L, 56.2], axis: 'x', bays: 5, seed: 'cage1', skip: (b, t) => b === 1 && t === 1 });
  rack(kit, { kind: 'parts', pos: [-109.6, L, 60.4], axis: 'x', bays: 5, seed: 'cage2' });
  rack(kit, { kind: 'parts', pos: [-108.4, L, 64.6], axis: 'x', bays: 4, seed: 'cage3', skip: (b, t) => b === 3 && t === 1 });
  rack(kit, { pos: [-109.4, L, 51], axis: 'x', bays: 5, seed: 'cage-n', fill: 0.75 });
  cartons(kit, [-98.6, 51, -95, 68], 7, 'cage-cartons', L);
  for (const [x, z] of [[-96.2, 52.4], [-96.2, 66.6]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.0, kind: 0.45 });
  kit.box({ size: [1.5, 0.9, 0.7], pos: [-97.6, L, 68.9], mat: C.steel, surface: 'metal' }); kit.box({ size: [1.56, 0.05, 0.76], pos: [-97.6, L + 0.9, 68.9], mat: 'plywood', collide: false });   // workbench
  kit.anchor('m3.coupler.1', [-106.6, L + 1.1, 56.52]); kit.anchor('m3.coupler.2', [-101.0, L + 1.1, 64.92]);

  // ---- the mezzanine and the service dock under it ----------------------------------------------------------
  kit.slab({ rect: [ix0, MZ, MX, iz1], y: DECK, thick: 0.3, mat: 'concrete', map: false });
  kit.slab({ shadow: false, rect: [ix0, MZ, MX, iz1], y: DECK + 0.012, thick: 0.012, mat: 'diamond_plate', faces: F.PY, collide: false, map: false });
  kit.stairs({ from: [-110.1, L, 64.55], dir: 's', height: DECK - L, width: 1.2, open: true, railing: 'left' });
  kit.railing({ path: [[MX - 0.04, DECK, MZ + 0.04], [MX - 0.04, DECK, iz1]] });
  const WM = { y0: L, height: DECK - 0.3 - L, thick: 0.24, mat: 'concrete_block', matBack: 'concrete_block', ends: true, top: false };
  kit.wall({ from: [ix0, MZ + 0.12], to: [MX, MZ + 0.12], ...WM });
  kit.wall({ from: [MX - 0.12, MZ + 0.24], to: [MX - 0.12, iz1], ...WM, openings: [{ at: 76 - MZ - 0.24, width: 4.6, height: 2.9, type: 'open', lintel: false }] });
  kit.door({ id: 'warehouse.b.bay', pos: [MX - 0.12, L, 76], facing: 'e', width: 4.6, height: 2.9, type: 'rollup', locked: true });
  kit.sign({ text: 'CASTELLAN AUTOMATION\nSERVICE DOCK 02', pos: [MX + 0.02, L + 2.62, 72.3], facing: 'e', style: 'castellan', height: 0.46 });
  for (const s of [-1, 1]) kit.box({ size: [0.3, 2.9, 0.14], pos: [MX - 0.12, L, 76 + s * 2.37], mat: 'hazard_stripes', collide: false, faces: F.SIDES, tile: 0.5 });
  kit.light({ kind: 'emergency', pos: [MX + 0.14, L + 3.05, 76] });
  // inside the dock: three charging cradles, red standby lamps
  for (const z of [72.6, 76, 79.4]) { kit.box({ size: [0.5, 2.6, 1.7], pos: [ix0 + 0.4, L, z], mat: C.dark, surface: 'metal' }); kit.box({ size: [1.3, 0.1, 1.7], pos: [ix0 + 1.3, L, z], mat: C.steel, collide: false }); kit.light({ kind: 'hazard', pos: [ix0 + 0.68, L + 2.1, z], color: 0xff3524, flicker: 'pulse' }); }
  kit.light({ kind: 'emergency', pos: [-103, DECK - 0.42, 76] });
  kit.spawn('m3.ambush', 'aegis', [-102.5, L, 76], { yawDeg: -90 }); kit.spawn('m3.ambush', 'trooper', [-99.5, L, 73.2], { yawDeg: -90 }); kit.spawn('m3.ambush', 'trooper', [-99.5, L, 78.8], { yawDeg: -90 });
  kit.anchor('m3.ambush', [MX + 2.5, L, 76], 90);
  // on the mezzanine: boxed spares, a bench, the third coupler
  for (const [x, z] of [[-109.4, 80.4], [-108.0, 80.5], [-109.5, 78.9], [-104.2, 80.6]]) load(kit, [x, DECK, z], rnd, { collide: true, maxH: 1.0 });
  rack(kit, { kind: 'parts', pos: [-108.6, DECK, 71.0], axis: 'x', bays: 3, seed: 'mezz' });
  cartons(kit, [-103, 78, -97.5, 81], 5, 'mezz-cartons', DECK);
  kit.box({ size: [1.6, 0.86, 0.7], pos: [-98.4, DECK, 80.9], mat: C.steel, surface: 'metal' });
  kit.anchor('m3.coupler.3', [-98.4, DECK + 1.0, 80.75]); kit.anchor('m3.mezz', [-102, DECK, 77]);
  kit.light({ kind: 'emergency', pos: [ix0 + 0.1, DECK + 2.6, 76] });
}
