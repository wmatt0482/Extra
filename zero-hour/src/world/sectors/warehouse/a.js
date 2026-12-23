// Warehouse A: open bays on the yard side, tall pallet racking, forklifts, and at the east end a two-storey
// office block. Ground floor: the shipping office (side door on Kessler, keypad m3.side) and the break room.
// Upper floor: an open mezzanine deck under the open skylight, and the night crew's room with the supply
// dispensary (m3.supplies). Stairs: steel ones from the warehouse floor, and an inside flight from the break room.
import { C, SODIUM, shell, rack, load, forklift, wallAt, cartons, battery } from './parts.js';
import { buildCrew } from './crew.js';

export function buildA(kit, G, RECT) {
  const L = kit.LOT, F = kit.F, [x0, z0, x1, z1] = RECT, TOP = 8.4, rnd = kit.rng('pier9-a');
  const ix0 = x0 + 0.24, ix1 = x1 - 0.24, iz0 = z0 + 0.24, iz1 = z1 - 0.24;
  const OX = -19, DECK = 3.55, UZ = 70;          // office block: west face, deck level, north wall of the crew room

  shell(kit, {
    rect: RECT, top: TOP, zone: 'warehouse', wall: 'corrugated_steel', trussX: [-40, -34, -28, -22, -16],
    skylights: [
      { rect: [-38.2, 54.5, -35.8, 57.5] }, { rect: [-38.2, 65.5, -35.8, 68.5], shaft: true }, { rect: [-38.2, 76.5, -35.8, 79.5] },
      { rect: [-26.2, 54.5, -23.8, 57.5], shaft: true }, { rect: [-26.2, 65.5, -23.8, 68.5] }, { rect: [-26.2, 76.5, -23.8, 79.5], shaft: true },
      { rect: [-14.2, 54.5, -11.8, 57.5], shaft: true }, { rect: [-14.2, 65.5, -11.8, 68.5], open: true, shaft: true, floor: DECK }, { rect: [-14.2, 76.5, -11.8, 79.5], light: false },   // over the crew room's own roof
    ],
    openings: {
      w: [{ z: 58, width: 4, height: 4.4 }, { z: 66, width: 4, height: 4.4 }, { z: 74, width: 4, height: 4.4 }],
      s: [{ x: -41, width: 4, height: 4.4 }],
      e: [{ z: 72, width: 1.0, height: 2.1, type: 'door' }, { z: 79.6, width: 1.6, height: 1.1, sill: 1.05, type: 'window' },
        { z: 75.6, width: 2.2, height: 1.2, sill: DECK + 0.95 - L, type: 'window' }, { z: 82.2, width: 1.6, height: 1.2, sill: DECK + 0.95 - L, type: 'window' }],
    },
    clerestory: { n: [-40, -32, -24, -16], s: [-34], w: [54, 62, 70, 80] },
  });
  for (const x of [-40, -34, -28, -22]) for (const z of [56, 67, 78]) kit.light({ kind: 'highbay', pos: [x, 5.8, z], zone: 'warehouse' });
  kit.light({ kind: 'highbay', pos: [-16, 5.8, 56], zone: 'warehouse' });
  kit.zone('warehouse.a', RECT, { label: 'Warehouse A', ambience: 'hall', y0: 0, y1: TOP - 0.2 });
  kit.zone('warehouse.a.roof', RECT, { ambience: 'rooftop', y0: TOP - 0.1, y1: 20, mapLabel: false });
  kit.trigger({ id: 'm3.inside', box: [ix0, 0, iz0, ix1, TOP - 0.4, iz1] });

  // ---- doors: three dock bays on the yard, the quay shutter, the side office door ------------------------
  const jambs = (x, z, w, h, alongZ) => { for (const s of [-1, 1]) kit.box({ size: alongZ ? [0.36, h, 0.16] : [0.16, h, 0.36], pos: alongZ ? [x, L, z + s * (w / 2 + 0.08)] : [x + s * (w / 2 + 0.08), L, z], mat: 'hazard_stripes', collide: false, faces: F.SIDES, tile: 0.5 }); kit.box({ size: alongZ ? [0.4, 0.3, w + 0.32] : [w + 0.32, 0.3, 0.4], pos: [x, L + h, z], mat: C.steel, collide: false }); };
  [58, 66, 74].forEach((z, i) => {
    jambs(x0 + 0.12, z, 4, 4.4, true);
    kit.door({ id: 'warehouse.a.bay' + (i + 1), pos: [x0 + 0.12, L, z], facing: 'w', width: 4, height: 4.4, type: 'rollup' });
    kit.sign({ text: 'BAY ' + (i + 1), pos: [x0 - 0.02, L + 5.15, z], facing: 'w', style: 'stencil', height: 0.6, color: '#d9d5c8' });
    kit.light({ kind: 'wall', pos: [x0 - 0.08, L + 4.9, z + 2.6], facing: 'w', zone: 'warehouse', color: SODIUM, intensity: 26, range: 11 });
    kit.box({ size: [0.012, 0.012, 3.6], pos: [x0 - 1.6, L, z], mat: 'hazard_stripes', collide: false, faces: F.PY }); kit.box({ size: [3.2, 0.012, 0.3], pos: [x0 - 1.7, L, z - 2.1], mat: C.yellow, collide: false, faces: F.PY }); kit.box({ size: [3.2, 0.012, 0.3], pos: [x0 - 1.7, L, z + 2.1], mat: C.yellow, collide: false, faces: F.PY });
  });
  kit.box({ size: [1.6, 0.16, 28], pos: [x0 - 0.8, L + 5.6, 66], mat: C.steel, collide: false }); for (const z of [53, 62, 70, 79]) kit._strut(kit.mat(C.steel), [x0 - 1.55, L + 5.62, z], [x0, L + 6.6, z], 0.05, 0.05, false);   // dock canopy
  jambs(-41, z1 - 0.12, 4, 4.4, false);
  kit.door({ id: 'warehouse.a.quay', pos: [-41, L, z1 - 0.12], facing: 's', width: 4, height: 4.4, type: 'rollup', zone: 'warehouse' });
  kit.sign({ text: 'QUAY DOOR', pos: [-41, L + 5.1, z1 + 0.02], facing: 's', style: 'stencil', height: 0.5, color: '#d9d5c8' });
  kit.light({ kind: 'emergency', pos: [-41, L + 4.9, z1 + 0.1] });
  kit.sign({ text: 'PIER 9  ·  WAREHOUSE A', pos: [-28, L + 6.2, z0 - 0.02], facing: 'n', style: 'stencil', height: 1.3, color: '#d9d5c8' });
  for (const gx of [-41, -31, -20, -13]) { kit.decal('leak', { pos: [gx, L + 6.4, z0 - 0.015], normal: [0, 0, -1], size: [1.6, 3.4], opacity: 0.6 }); kit.decal('grime', { pos: [gx + 3, L + 0.7, z0 - 0.07], normal: [0, 0, -1], size: [4, 1.3], opacity: 0.6 }); }
  // Kessler side: the office door with its keypad, a canopy and a lamp
  kit.door({ id: 'warehouse.side', pos: [x1 - 0.12, L, 72], facing: 'e', width: 1.0, height: 2.1, type: 'swing', look: 'steel', needs: 'story.warehouse.side' });
  kit.terminal({ id: 'm3.side', pos: [x1 + 0.13, L + 1.32, 73.25], facing: 'e', mount: 'wall', puzzle: { type: 'sequence' }, label: 'SIDE DOOR' });
  kit.box({ size: [1.1, 0.08, 2.2], pos: [x1 + 0.5, L + 2.5, 72], mat: C.steel, collide: false }); kit.light({ kind: 'emergency', pos: [x1 + 0.3, L + 2.42, 72] });
  kit.sign({ text: 'SHIPPING OFFICE\nDRIVERS · DELIVERIES', pos: [x1 + 0.07, L + 1.75, 70.3], facing: 'e', style: 'info', height: 0.42 });
  kit.sign({ text: 'PIER 9 · A', pos: [x1 + 0.02, L + 6.3, 60], facing: 'e', style: 'stencil', height: 1.1, color: '#d9d5c8' });
  kit.anchor('m3.side', [x1 + 0.75, L, 72.6], 90);

  // ---- the floor: staging bays, racking, packing area -------------------------------------------------------
  for (const z of [51, 55.4, 56.6]) rack(kit, { pos: [-36, L, z], axis: 'x', bays: 5, seed: 'a-n' + z });
  rack(kit, { pos: [-36, L, 60.6], axis: 'x', bays: 4, seed: 'a-n4', fill: 0.7 });
  for (const z of [67, 71.4, 72.6, 77, 78.2, 82.9]) rack(kit, { pos: [-36, L, z], axis: 'x', bays: 3, bayLen: 3.0, seed: 'a-s' + z, fill: z > 80 ? 0.6 : 0.82 });
  kit.box({ size: [0.12, 0.01, 33], pos: [-37.1, L, 67], mat: C.yellow, collide: false, faces: F.PY }); kit.box({ size: [0.12, 0.01, 21], pos: [-25.4, L, 73.2], mat: C.yellow, collide: false, faces: F.PY });
  for (const [x, z] of [[-44.4, 51.4], [-43.0, 51.4], [-41.6, 51.5], [-44.4, 52.7], [-44.5, 62], [-43.2, 61.8], [-44.5, 70], [-44.4, 78.4], [-43.0, 78.6], [-44.4, 79.8], [-38.6, 62.6], [-39.6, 82.4]]) load(kit, [x, L, z], rnd, { collide: true });
  load(kit, [-44.5, L + 1.25, 51.4], rnd, { maxH: 0.9 });
  forklift(kit, { pos: [-40.6, L, 70.6], rotY: 150, pallet: true });
  kit.prop('hand_truck_01', { pos: [-38.2, L, 64.2], rotY: 40 }); kit.prop('wet_floor_sign_01', { pos: [-30.4, L, 64.4], rotY: 15 });
  for (const [t, x, z, s] of [['oil', -41, 66.5, 2.4], ['tiremarks', -41.5, 74, 5], ['stain', -30, 64, 3], ['crack', -24, 60.5, 3], ['tiremarks', -31, 69.2, 4.5], ['stain', -42, 56, 2.6]]) kit.decal(t, { pos: [x, L, z], size: s, rot: rnd() * 360, opacity: 0.7 });
  // packing and returns, north-east corner
  for (const [x, z, r] of [[-17.5, 53.2, 0], [-14.2, 53.2, 0], [-12.2, 58.4, 90]]) kit.prop('table_wood_01', { pos: [x, L, z], rotY: r });
  cartons(kit, [-20, 51, -11, 61], 10, 'a-pack', L);
  for (const [x, z] of [[-19.6, 57.6], [-18.2, 57.8], [-19.4, 59], [-11.4, 51.6]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.0, kind: 0.2 });
  for (const z of [60.2, 61.12]) kit.prop('locker_01', { pos: [ix1 - 0.3, L, z], rotY: 90 });
  kit.cover([-37.6, L, 62.6]); kit.cover([-43.4, L, 64]); kit.cover([-25.5, L, 64.8]); kit.cover([-37.5, L, 80.4]);
  kit.pickup('cell', { id: 'warehouse.cells.pack', pos: [-15.8, L + 0.82, 53.2], amount: 12 });
  kit.light({ kind: 'emergency', pos: [x0 + 0.3, L + 4.9, 62] }); kit.light({ kind: 'emergency', pos: [x0 + 0.3, L + 4.9, 70] }); kit.light({ kind: 'emergency', pos: [-28, L + 4.6, iz0 + 0.1] });
  battery(kit, [OX - 0.07, L + 2.9, 75.3], 'w'); battery(kit, [-30, L + 3.3, iz0 + 0.07], 's'); battery(kit, [ix0 + 0.07, L + 3.3, 62], 'e'); battery(kit, [-30, L + 3.3, iz1 - 0.07], 'n'); battery(kit, [ix1 - 0.07, DECK + 2.5, 65.4], 'w'); battery(kit, [-22.6, L + 3.0, iz0 + 0.07], 's');
  kit.anchor('m3.floor', [-41, L, 66]);

  // ---- office block: ground floor -------------------------------------------------------------------------
  const WI = { y0: L, height: DECK - 0.3 - L, thick: 0.2, mat: 'concrete_block', matBack: 'drywall', ends: true, top: false };
  wallAt(kit, [OX + 0.1, iz1], [OX + 0.1, 68], WI, [{ z: 73, width: 1.0, height: 2.1, type: 'door' }, { z: 70.4, width: 2.0, height: 1.2, sill: 1.0, type: 'window' }, { z: 79.4, width: 1.0, height: 2.1, type: 'door' }, { z: 77, width: 1.6, height: 1.2, sill: 1.0, type: 'window' }]);
  wallAt(kit, [OX, 68.1], [ix1, 68.1], WI);
  wallAt(kit, [ix1, 76], [OX + 0.2, 76], { ...WI, mat: 'drywall' }, [{ x: -14, width: 1.0, height: 2.1, type: 'door' }]);
  kit.slab({ shadow: false, rect: [OX + 0.2, 68.2, ix1, iz1], y: L + 0.012, thick: 0.012, mat: 'tiles_floor', faces: F.PY, collide: false, map: false, tile: 1 });
  kit.door({ id: 'warehouse.a.office', pos: [OX + 0.1, L, 73], facing: 'w', width: 1.0, height: 2.1, type: 'swing', look: 'steel' });
  kit.door({ id: 'warehouse.a.break', pos: [OX + 0.1, L, 79.4], facing: 'w', width: 1.0, height: 2.1, type: 'swing', look: 'wood' });
  kit.sign({ text: 'SHIPPING OFFICE', pos: [OX - 0.02, L + 2.4, 73], facing: 'w', style: 'plate', height: 0.2 }); kit.sign({ text: 'CREW ROOM  ↑', pos: [OX - 0.02, L + 2.4, 79.4], facing: 'w', style: 'plate', height: 0.2 });
  kit.zone('warehouse.a.office', [OX, 68, x1, z1], { label: 'Shipping Office', ambience: 'interior', y0: 0, y1: DECK - 0.2, mapLabel: false });
  kit.slab({ shadow: false, rect: [OX + 0.2, 68.2, ix1, iz1], y: DECK - 0.31, thick: 0.02, mat: 'ceiling_tiles', faces: F.NY, collide: false, map: false, holes: [[-17.7, 82.35, -12.2, iz1]] });
  // shipping office
  kit.prop('table_wood_01', { pos: [-12.2, L, 69.4], rotY: 0 }); kit.prop('table_wood_01', { pos: [-13.4, L, 69.4], rotY: 0 }); kit.prop('chair_plastic_01', { pos: [-12.8, L, 70.4], rotY: 10 });
  kit.box({ size: [0.52, 0.36, 0.06], pos: [-12.4, L + 0.8, 69.2], rotY: -8, mat: C.dark, collide: false });
  kit.log({ id: 'warehouse.shift', pos: [-13.5, L + 0.8, 69.5], title: 'Shift note, Warehouse A',
    text: 'Night crew, four of us on: me, Priya, Otto and Beck.\n\nThe lights went and the yard units kept moving. Otto waved at one, the way he always does. It turned and looked at him for a long time, and it did not wave back.\n\nWe have the crew room upstairs, the emergency stores and one lantern. The stores are locked to a fair-share count, Port Authority rules, and none of us can make the dispenser agree with our sums in the dark.\n\nIf someone comes: the couplers Dr. Venn keeps asking after are in B, in the cage.\n\nI. Hale, foreman' });
  for (const z of [74.3, 75.22]) kit.prop('locker_01', { pos: [-18.45, L, z], rotY: -90 });
  kit.box({ size: [1.6, 1.1, 0.05], pos: [-15.5, L + 1.1, 68.24], mat: 'plywood', collide: false }); kit.sign({ text: 'BAY 1  CALDER FREIGHT  21:40\nBAY 2  HELD\nBAY 3  HELD', pos: [-15.5, L + 1.65, 68.28], facing: 's', style: 'info', height: 0.5 });
  kit.light({ kind: 'interior', pos: [-14.6, DECK - 0.36, 72], zone: 'warehouse' }); kit.light({ kind: 'emergency', pos: [-11, L + 2.5, 72.9] });
  battery(kit, [-15, L + 2.6, 75.88], 'n', 0.3); battery(kit, [ix1 - 0.07, L + 2.6, 81.8], 'w', 0.3);
  // break room, with the inside stairs up to the crew room
  kit.prop('sofa_01', { pos: [-18.3, L, 81.6], rotY: -90 }); kit.prop('table_wood_01', { pos: [-15.2, L, 78.4], rotY: 90 }); kit.prop('hall_bench_01', { pos: [-14.1, L, 78.4], rotY: 90 }); kit.prop('hall_bench_01', { pos: [-16.3, L, 78.4], rotY: -90 });
  kit.prop('locker_01', { pos: [-10.9, L, 77.2], rotY: 90 }); kit.prop('locker_01', { pos: [-10.9, L, 78.12], rotY: 90 });
  kit.pickup('medkit', { id: 'warehouse.medkit.break', pos: [-15.2, L + 0.82, 78.4] });
  kit.light({ kind: 'interior', pos: [-14.6, DECK - 0.36, 79.5], zone: 'warehouse' });
  const st2 = kit.stairs({ from: [-17.6, L, 83.0], dir: 'e', height: DECK - L, width: 1.2, mat: 'concrete' });
  // charging bay under the open deck
  kit.column({ pos: [OX + 0.15, L, 64.1], height: DECK - 0.3 - L, size: 0.22, mat: C.steel }); kit.column({ pos: [-14.6, L, 64.1], height: DECK - 0.3 - L, size: 0.22, mat: C.steel });
  forklift(kit, { pos: [-12.6, L, 66], rotY: 90 });
  kit.box({ size: [0.5, 1.5, 0.9], pos: [-10.55, L, 65.2], mat: C.green, surface: 'metal' }); kit.box({ size: [0.5, 1.5, 0.9], pos: [-10.55, L, 66.5], mat: C.green, surface: 'metal' });
  kit.sign({ text: 'BATTERY CHARGING\nNO NAKED FLAME', pos: [-12.5, L + 2.6, 67.98], facing: 'n', style: 'warning', height: 0.5 });
  kit.box({ size: [8.6, 0.012, 0.3], pos: [-14.6, L, 64.1], mat: 'hazard_stripes', collide: false, faces: F.PY });

  // ---- office block: upper floor ----------------------------------------------------------------------------
  kit.slab({ rect: [OX, 62.6, ix1, iz1], y: DECK, thick: 0.3, mat: 'concrete', holes: [[-17.7, 82.35, -12.2, iz1]], map: false });
  kit.slab({ shadow: false, rect: [OX + 0.2, UZ + 0.2, ix1, iz1], y: DECK + 0.012, thick: 0.012, mat: 'carpet', faces: F.PY, collide: false, map: false, holes: [[-17.7, 82.35, -12.2, iz1]] });
  const st1 = kit.stairs({ from: [-24.42, L, 63.2], dir: 'e', height: DECK - L, width: 1.2, open: true, railing: 'both' });
  kit.railing({ path: [[OX + 0.04, DECK, 63.85], [OX + 0.04, DECK, UZ]] }); kit.railing({ path: [[OX, DECK, 62.64], [ix1, DECK, 62.64]] });
  kit.railing({ path: [[-17.75, DECK, iz1 - 0.02], [-17.75, DECK, 82.3], [-12.2, DECK, 82.3]] });
  const WU = { y0: DECK, height: 3.0, thick: 0.2, mat: 'drywall', matBack: 'drywall', ends: true, top: false };
  wallAt(kit, [OX, UZ + 0.1], [ix1, UZ + 0.1], WU, [{ x: -16.2, width: 1.0, height: 2.1, type: 'door' }, { x: -12.6, width: 2.2, height: 1.2, sill: 0.95, type: 'window' }]);
  wallAt(kit, [OX + 0.1, iz1], [OX + 0.1, UZ + 0.2], { ...WU, mat: 'concrete_block' }, [{ z: 74, width: 3.0, height: 1.3, sill: 0.9, type: 'window' }, { z: 79, width: 3.0, height: 1.3, sill: 0.9, type: 'window' }]);
  kit.slab({ rect: [OX, UZ, ix1, iz1], y: DECK + 3.2, thick: 0.2, mat: 'concrete', map: false });
  kit.slab({ shadow: false, rect: [OX + 0.2, UZ + 0.2, ix1, iz1], y: DECK + 2.99, thick: 0.02, mat: 'ceiling_tiles', faces: F.NY, collide: false, map: false });
  kit.door({ id: 'warehouse.a.crew', pos: [-16.2, DECK, UZ + 0.1], facing: 'n', width: 1.0, height: 2.1, type: 'swing', look: 'wood' });
  kit.sign({ text: 'CREW ROOM', pos: [-16.2, DECK + 2.4, UZ - 0.02], facing: 'n', style: 'plate', height: 0.2 });
  kit.zone('warehouse.a.crew', [OX, UZ, x1, z1], { label: 'Crew Room', ambience: 'interior', y0: DECK - 0.2, y1: DECK + 3.1, mapLabel: false });
  // the open deck: stores, the ladder to the open skylight
  kit.ladder({ pos: [-13, DECK, 68.42], facing: 'n', height: TOP - DECK });
  for (const [x, z] of [[-11.2, 63.6], [-12.5, 63.5], [-11.3, 64.9]]) load(kit, [x, DECK, z], rnd, { collide: true, maxH: 1.0 });
  cartons(kit, [-18.4, 64.4, -15.2, 69.4], 6, 'a-deck', DECK);
  kit.sign({ text: 'ROOF HATCH\nKEEP CLEAR', pos: [-12.6, DECK + 2.56, UZ - 0.02], facing: 'n', style: 'warning', height: 0.42 });
  kit.anchor('m3.deck', [-15.6, DECK, 66.6], 180); kit.anchor('m3.skylight', [-13, TOP + 0.35, 69.4]);
  // the crew room
  kit.terminal({ id: 'm3.supplies', pos: [ix1 - 0.13, DECK + 1.35, 78.8], facing: 'w', mount: 'wall', puzzle: { type: 'distribute', names: ['Hale', 'Priya', 'Otto', 'Beck'] }, label: 'EMERGENCY STORES' });
  for (const z of [77.3, 80.0]) kit.prop('locker_01', { pos: [ix1 - 0.32, DECK, z], rotY: 90 });
  kit.sign({ text: 'PORT AUTHORITY\nEMERGENCY STORES\nFAIR SHARES ONLY', pos: [ix1 - 0.02, DECK + 2.3, 78.8], facing: 'w', style: 'danger', height: 0.5 });
  kit.prop('hall_bench_01', { pos: [-18.3, DECK, 76.6], rotY: -90 }); kit.prop('hall_bench_01', { pos: [-13.2, DECK, 71.0], rotY: 180 }); kit.prop('table_wood_01', { pos: [-15.4, DECK, 76.4], rotY: 90 });
  kit.prop('crate', { standIn: true, pos: [-16.6, DECK, 79.6], size: 0.5, rotY: 12 }); kit.prop('crate', { standIn: true, pos: [-11.4, DECK, 73.4], size: 0.6, rotY: -8 });
  for (const [x, z, r] of [[-17.6, 72.2, 4], [-17.5, 73.4, -3]]) kit.box({ size: [0.75, 0.07, 1.9], pos: [x, DECK + 0.012, z], rotY: r + 90, mat: { name: 'fabric', color: '#4b5563' }, collide: false });
  kit.box({ size: [0.16, 0.26, 0.16], pos: [-15.4, DECK + 0.8, 76.4], mat: C.yellow, collide: false });                    // the lantern
  kit.light({ kind: 'post', pos: [-15.4, DECK + 1.2, 76.4], always: true, fixture: false, color: 0xffc98a, intensity: 26, range: 9, pool: false, flicker: 'buzz' });
  kit.light({ kind: 'interior', pos: [-14.6, DECK + 2.94, 74], zone: 'warehouse' }); kit.light({ kind: 'interior', pos: [-14.6, DECK + 2.94, 80], zone: 'warehouse' });
  kit.anchor('m3.supplies', [-11.9, DECK, 78.8], -90); kit.anchor('m3.crew', [-15, DECK, 74.6]);
  // the night crew: they wait here, and run for the safehouse when their flags are set (crew.js)
  const CREW = [
    { id: 'warehouse.hale', name: 'Foreman Hale', pos: [-17.9, DECK, 78.6], yawDeg: 80, pose: 'stand', vest: '#d8771a', hat: '#e7e3d6' },
    { id: 'warehouse.priya', name: 'Priya', pos: [-18.25, DECK + 0.02, 76.3], yawDeg: -90, pose: 'sit', vest: '#c9c21f', skin: '#7a5238' },
    { id: 'warehouse.otto', name: 'Otto', pos: [-13.2, DECK + 0.02, 71.25], yawDeg: 180, pose: 'sit', vest: '#d8771a', skin: '#b58863', hat: '#3f6fb0' },
    { id: 'warehouse.beck', name: 'Beck', pos: [-13.4, DECK, 80.6], yawDeg: 40, pose: 'stand', vest: '#c9c21f', skin: '#9a6f52' },
  ];
  buildCrew(kit, { crew: CREW, from: [-20.6, L, 79.4], to: [[-22.6, L, 66], [-44, L, 66], [-59, L, 53], [-61, 0.05, 40], [-60.4, L, 33.4], [-59.5, L, 13]], doors: ['warehouse.a.break', 'warehouse.a.bay2', 'warehouse.gate'] });

  // ---- the roof ------------------------------------------------------------------------------------------
  kit.prop('ac_unit', { standIn: true, pos: [-30, TOP, 61], rotY: 0 }); kit.prop('ac_unit', { standIn: true, pos: [-30, TOP, 72.5], rotY: 90 }); kit.prop('ac_unit', { standIn: true, pos: [-19.5, TOP, 60.6], rotY: 0 });
  kit.pipe({ path: [[-30, TOP + 0.3, 61.6], [-30, TOP + 0.3, 71.9]], radius: 0.08, mat: C.galv });
  for (const [x, z] of [[-42, 62], [-42, 73], [-21, 80.5]]) { kit.cylinder({ pos: [x, TOP, z], radius: 0.22, height: 0.7, mat: C.galv, segs: 8 }); kit.cylinder({ pos: [x, TOP + 0.7, z], radius: 0.34, height: 0.12, mat: C.galv, segs: 8, collide: false }); }
  kit.cache({ id: 'warehouse.roof', pos: [-19.6, TOP, 62.2], facing: 's', lock: 'math', loot: [{ kind: 'cell', amount: 20 }, { kind: 'credits', amount: 60 }, { kind: 'core', amount: 1 }] });
  kit.light({ kind: 'beacon', pos: [x0 + 0.4, TOP + 0.62, z0 + 0.4] }); kit.light({ kind: 'beacon', pos: [x1 - 0.4, TOP + 0.62, z1 - 0.4] });
  for (const [x, z] of [[-33, 70], [-17, 73.5], [-40, 57]]) kit.puddle({ pos: [x, TOP, z], size: [2.4, 1.5], rot: x * 7 });
  return { st1, st2 };
}
