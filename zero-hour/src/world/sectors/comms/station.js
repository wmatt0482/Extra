// Meridian Relay Station: the two-storey station building. Shell, floors, stairs, every interior, the roof.
//
//   z -110 +-----------+--------------------------------------------+
//          | stairwell |                                            |
//   -105.5 +-----------+   SERVER HALL (double height)              |
//          | UPS ROOM  |   eight rack rows, central aisle           |
//          | m2.ups    |                                            |
//    -93   +----[]-----+------------[ comms.hall ]------------------+
//          |  corridor                                       [east] |
//    -90   +--------+---------+-------------+-----------------------+
//          | BREAK  | SECURITY|   LOBBY     |  OFFICES              |
//   [staff]| ROOM   | locker  |             |                       |
//    -82   +--------+---------+----[front]--+-----------------------+
//        x -82     -74       -66           -54                     -38
//   Upper floor: hallway over the UPS room's west side, corridor with windows into the hall, CONTROL ROOM over
//   the security office and lobby (x -72..-50) with a window band over the yard. The rest upstairs is closed.
import { C, EXT, INT, BLK, wall, ceiling, dish, rackRow, desk, monitor, chair, cabinets, table, stool, screens, videoWall, lamp, roomLight, standby } from './parts.js';

export const B = [-82, -110, -38, -82];
export const HALL = [-70, -110, -38, -93];
const COOL = 0xd6e8ff;

export function buildStation(kit, G, S) {
  const L = kit.LOT, F1 = L + 3.2, RF = L + 6.4, core = kit.core, F = kit.F;
  const lobbyWall = { name: 'plaster', color: '#b9c0c2' }, hallWall = { name: 'concrete_block', color: '#aab0b3' }, tile = { name: 'tiles_floor', color: '#b4b8ba' }, hallFloor = { name: 'tiles_floor', color: '#8d969d' };

  // ---- floors ----------------------------------------------------------------------------------------------
  const floor = (rect, mat, y = L, thick = 0.3) => kit.slab({ rect, y, thick, mat });
  floor([-82, -90, -74, -82], tile); floor([-74, -90, -66, -82], 'carpet'); floor([-66, -90, -54, -82], { name: 'tiles_floor', color: '#c9c6bd' }); floor([-54, -90, -38, -82], { name: 'carpet', color: '#7f8a92' });
  floor([-82, -93, -38, -90], tile); floor([-82, -105.5, -70, -93], 'concrete_floor'); floor([-82, -110, -70, -105.5], 'concrete_floor'); floor(HALL, hallFloor);
  // first floor
  floor([-72, -90, -50, -82], { name: 'carpet', color: '#5f6b78' }, F1, 0.25); floor([-82, -93.1, -38, -90], tile, F1, 0.25); floor([-82, -90, -72, -82], 'concrete', F1, 0.25); floor([-50, -90, -38, -82], 'concrete', F1, 0.25);
  floor([-82, -105.5, -70, -93.1], 'concrete_floor', F1, 0.25); floor([-82, -110, -77.44, -105.5], 'concrete_floor', F1, 0.25);
  // roof deck, with the stairwell left open under the bulkhead
  kit.slab({ rect: B, y: RF, thick: 0.3, mat: 'roof_gravel', holes: [[-82, -110, -70.1, -105.6]] });
  floor([-72.4, -107.45, -70, -105.5], 'concrete_floor', RF, 0.25);
  // ceilings
  ceiling(kit, [-82, -93, -38, -82], L + 2.93); ceiling(kit, [-82, -93, -50, -82], RF - 0.32); ceiling(kit, [-82, -105.5, -77, -93], RF - 0.32);
  ceiling(kit, HALL, RF - 0.32, { name: 'metal_painted', color: '#6b7278' });

  // ---- exterior shell ----------------------------------------------------------------------------------------
  const xw = -81.85, xe = -38.15, zn = -109.85, zs = -82.15, T = 0.3, base = { height: 0.55, mat: 'concrete', out: 0.04 }, cap = { mat: 'concrete', over: 0.05, height: 0.08 };
  const win = (c, w = 2.4) => ({ c, w, h: 1.5, sill: 0.9 });
  wall(kit, [-38, zs], [-82, zs], { h: 3.2, t: T, left: EXT, right: INT, base, ops: [win(-78), { c: -70, w: 1.4, h: 1.0, sill: 1.3 }, { c: -63.6, w: 2.6, h: 2.3, sill: 0.25, mullions: false }, { c: -60, w: 1.9, h: 2.3, type: 'door' }, { c: -56.4, w: 2.6, h: 2.3, sill: 0.25, mullions: false }, win(-50), win(-46), win(-42)] });
  wall(kit, [-38, zs], [-82, zs], { y0: F1, h: 4.1, t: T, left: EXT, right: INT, cap, top: true, ops: [-69.2, -65.1, -61, -56.9, -52.8].map((c) => ({ c, w: 3.5, h: 1.7, sill: 0.85 })) });
  wall(kit, [xe, -110], [xe, -82], { h: 7.3, t: T, left: EXT, right: INT, base, cap, top: true, ops: [{ c: -91.5, w: 1.0, h: 2.1, type: 'door' }, win(-86, 2.0)] });
  wall(kit, [-82, zn], [-70, zn], { h: 9.1, t: T, left: EXT, right: BLK, base, top: true });
  wall(kit, [-70, zn], [-38, zn], { h: 7.3, t: T, left: EXT, right: hallWall, base, cap, top: true });
  wall(kit, [xw, -105.5], [xw, -110], { h: 9.1, t: T, left: EXT, right: BLK, base, top: true, ops: [{ c: -107.7, w: 1.2, h: 1.2, sill: 4.4 }] });
  wall(kit, [xw, -82], [xw, -105.5], { h: 3.2, t: T, left: EXT, right: INT, base, ops: [{ c: -86, w: 1.0, h: 2.1, type: 'door' }] });
  wall(kit, [xw, -82], [xw, -105.5], { y0: F1, h: 4.1, t: T, left: EXT, right: INT, cap, top: true, ops: [{ c: -99.2, w: 3.0, h: 1.7, sill: 0.85 }] });
  // facade relief: pilasters, a string course and the coping line make the box read as a building at night
  const pil = { name: 'concrete', color: '#9a9d9c' };
  for (const x of [-82, -74, -66, -54, -46, -38]) kit.box({ size: [0.5, 7.3, 0.12], pos: [x + (x === -82 ? 0.25 : x === -38 ? -0.25 : 0), L, -81.94], mat: pil, collide: false });
  for (const x of [-82, -70, -59.33, -48.67, -38]) kit.box({ size: [0.5, 7.3, 0.12], pos: [x + (x === -82 ? 0.25 : x === -38 ? -0.25 : 0), L, -110.06], mat: pil, collide: false });
  for (const z of [-110, -100.7, -91.3, -82]) for (const x of [-82.06, -37.94]) kit.box({ size: [0.12, 7.3, 0.5], pos: [x, L, z + (z === -110 ? 0.25 : z === -82 ? -0.25 : 0)], mat: pil, collide: false });
  kit.box({ size: [44.2, 0.22, 0.1], pos: [-60, F1 - 0.2, -81.95], mat: pil, collide: false });
  // louvres on the UPS room and hall walls
  const louvre = (x, y, z, w, h, face) => { const m = kit.mat(C.dark), n = Math.round(h / 0.09), ax = face === 'w' || face === 'e'; kit.box({ size: ax ? [0.05, h + 0.1, w + 0.1] : [w + 0.1, h + 0.1, 0.05], pos: [x, y - 0.05, z], mat: C.steel, collide: false }); for (let i = 0; i < n; i++) core.box(m, x + (face === 'w' ? -0.035 : face === 'e' ? 0.035 : 0), y + (i + 0.5) * (h / n), z + (face === 'n' ? -0.035 : face === 's' ? 0.035 : 0), ax ? 0.02 : w, 0.05, ax ? w : 0.02, 0, F.ALL); };
  louvre(-82.03, L + 1.6, -97, 2.2, 1.0, 'w'); louvre(-82.03, L + 1.6, -102, 2.2, 1.0, 'w');
  for (const x of [-64, -54, -44]) louvre(x, L + 4.3, -110.03, 3.0, 1.2, 'n');
  louvre(-37.97, L + 4.3, -101, 3.0, 1.2, 'e');

  // ---- ground floor partitions --------------------------------------------------------------------------------
  const HG = 2.95, t = 0.2;
  wall(kit, [-82, -90], [-38, -90], { h: HG, t, left: INT, right: INT, ops: [{ c: -78, w: 1.1, type: 'door' }, { c: -70, w: 1.0, type: 'door' }, { c: -60, w: 3.4, h: 2.5, type: 'open' }, { c: -50.5, w: 1.1, type: 'door' }, { c: -41.5, w: 1.1, type: 'door' }] });
  wall(kit, [-82, -93], [-70, -93], { h: HG, t, left: BLK, right: INT, ops: [{ c: -76, w: 1.0, type: 'door' }] });
  wall(kit, [-70, -93], [-38, -93], { h: HG, t, left: hallWall, right: INT, ops: [{ c: -54, w: 1.9, h: 2.3, type: 'door' }, { c: -45.5, w: 3.2, h: 1.2, sill: 1.05, sillTrim: false }, { c: -63, w: 3.2, h: 1.2, sill: 1.05, sillTrim: false }] });
  wall(kit, [-74, -90], [-74, -82.3], { h: HG, t, left: INT, right: INT });
  wall(kit, [-66, -90], [-66, -82.3], { h: HG, t, left: lobbyWall, right: INT, ops: [{ c: -86, w: 2.2, h: 1.1, sill: 1.05, mullions: false, sillTrim: false }] });
  wall(kit, [-54, -90], [-54, -82.3], { h: HG, t, left: INT, right: lobbyWall });
  wall(kit, [-70, -110], [-70, -93], { h: 6.1, t, left: hallWall, right: BLK, ops: [{ c: -106.55, w: 1.0, type: 'door' }] });
  wall(kit, [-82, -105.5], [-70, -105.5], { h: 6.1, t, left: BLK, right: BLK, ops: [{ c: -79.6, w: 1.1, h: 2.15, sill: 3.2, type: 'open' }] });
  // ---- first floor partitions ---------------------------------------------------------------------------------
  const HU = 2.9;
  wall(kit, [-77, -93], [-38, -93], { y0: F1, h: HU, t, left: hallWall, right: INT, ops: [-66.5, -61, -55.5].map((c) => ({ c, w: 4.4, h: 1.5, sill: 0.9, sillTrim: false })) });
  wall(kit, [-77, -105.5], [-77, -93], { y0: F1, h: HU, t, left: BLK, right: INT });
  wall(kit, [-82, -90], [-50, -90], { y0: F1, h: HU, t, left: INT, right: INT, ops: [{ c: -61, w: 1.7, h: 2.2, type: 'door' }] });
  wall(kit, [-72, -90], [-72, -82.3], { y0: F1, h: HU, t, left: INT, right: BLK });
  wall(kit, [-50, -93], [-50, -82.3], { y0: F1, h: HU, t, left: BLK, right: INT });
  // bulkhead over the stairwell
  wall(kit, [-70, -110], [-70, -105.5], { y0: RF, h: 2.7, t, left: EXT, right: BLK, top: true, ops: [{ c: -106.55, w: 1.0, type: 'door' }] });
  wall(kit, [-70, -105.5], [-82, -105.5], { y0: RF, h: 2.7, t, left: EXT, right: BLK, top: true });
  kit.slab({ rect: [-82.15, -110.15, -69.8, -105.3], y: RF + 2.9, thick: 0.2, mat: 'roof_tar' });
  // parapet returns where the bulkhead meets the roof edge are already there (the shell walls run up 0.9 m)

  // ---- doors -----------------------------------------------------------------------------------------------
  kit.door({ id: 'comms.front', pos: [-60, L, zs], facing: 's', width: 1.9, height: 2.3, type: 'slide', look: 'glass' });
  kit.door({ id: 'comms.staff', pos: [xw, L, -86], facing: 'w', width: 1.0, type: 'swing', look: 'steel' });
  kit.door({ id: 'comms.east', pos: [xe, L, -91.5], facing: 'e', width: 1.0, type: 'swing', look: 'steel' });
  kit.door({ id: 'comms.sec', pos: [-70, L, -90], facing: 'n', width: 1.0, type: 'swing', look: 'wood' });
  kit.door({ id: 'comms.ups', pos: [-76, L, -93], facing: 's', width: 1.0, type: 'swing', look: 'steel' });
  kit.door({ id: 'comms.hall', pos: [-54, L, -93], facing: 's', width: 1.9, height: 2.3, type: 'slide', look: 'steel', zone: 'comms' });
  kit.door({ id: 'comms.stairs', pos: [-70, L, -106.55], facing: 'e', width: 1.0, type: 'swing', look: 'steel' });
  kit.door({ id: 'comms.roof', pos: [-70, RF, -106.55], facing: 'e', width: 1.0, type: 'swing', look: 'steel' });

  // ---- stairs ------------------------------------------------------------------------------------------------
  kit.stairs({ from: [-72.4, L, -108.75], dir: 'w', width: 1.6, height: 3.2, mat: 'concrete', railing: 'left' });
  kit.stairs({ from: [-77.44, F1, -106.55], dir: 'e', width: 1.6, height: 3.2, open: true });
  kit.railing({ path: [[-77.44, F1, -107.95], [-77.44, F1, -107.35]], height: 1.0, collide: true });
  kit.railing({ path: [[-72.4, RF, -107.5], [-70.15, RF, -107.5]], height: 1.05, collide: true });
  kit.sign({ text: 'ROOF ACCESS  ▲', pos: [-70.11, L + 2.45, -108.3], facing: 'w', style: 'plate', height: 0.22 });
  kit.sign({ text: '1  CONTROL ROOM', pos: [-80.5, F1 + 2.3, -105.61], facing: 'n', style: 'plate', height: 0.22 });
  standby(kit, [-76, L + 2.7, -109.6]); standby(kit, [-81.6, F1 + 2.5, -107.6]); standby(kit, [-71.2, RF + 2.4, -105.7]);
  kit.light({ kind: 'wall', pos: [-75, L + 5.6, -109.66], facing: 's', color: COOL, virtual: false }); kit.light({ kind: 'wall', pos: [-80.4, L + 2.5, -109.66], facing: 's', color: COOL, virtual: false });
  roomLight(kit, 'stairs', [-75, L + 5.4, -108.6], { intensity: 40 }); roomLight(kit, 'stairs', [-79.6, L + 2.3, -108.6], { intensity: 14, range: 8 });
  kit.prop('crate', { pos: [-80.6, L, -109], rotY: 8 }); kit.prop('cardboard_box', { pos: [-79.4, L, -109.2], rotY: 30 }); kit.prop('cardboard_box', { pos: [-80.7, L, -107.6], rotY: -12 }); kit.prop('barrel_03', { pos: [-80.9, L, -106.3] });

  buildLobby(kit, L, lobbyWall); buildBreak(kit, L); buildSecurity(kit, L); buildOffices(kit, L); buildCorridor(kit, L);
  buildUps(kit, L); buildHall(kit, L, RF, S); buildUpper(kit, F1, RF, S); buildRoof(kit, G, RF, S);

  // ---- outside: canopy, facade lights, signs -------------------------------------------------------------------
  kit.box({ size: [6.4, 0.18, 2.6], pos: [-60, L + 2.75, -80.7], mat: C.steel, collide: false }); kit.box({ size: [6.5, 0.3, 0.08], pos: [-60, L + 2.66, -79.38], mat: C.dark, collide: false });
  for (const x of [-62.9, -57.1]) kit.cylinder({ pos: [x, L, -79.6], radius: 0.07, height: 2.75, mat: C.steel, segs: 8 });
  kit.sign({ text: 'MERIDIAN RELAY STATION', pos: [-60, L + 3.02, -79.34], facing: 's', style: 'led', height: 0.42, width: 5.6, color: '#8fd8ff' });
  // the station's name in lit letters on a dark fascia: off with the mains, the first thing to come back
  kit.box({ size: [7.0, 1.7, 0.08], pos: [-44.3, F1 + 1.05, -81.94], mat: C.dark, collide: false });
  kit.sign({ text: 'HELIX GRID\nCOMMUNICATIONS', pos: [-44.3, F1 + 1.9, -81.89], facing: 's', style: 'led', color: '#a9d8f2', bg: '#1b1e23', height: 1.4, width: 6.4, light: false });
  kit.light({ kind: 'interior', pos: [-60, L + 2.74, -80.7], color: COOL, intensity: 22, range: 9 });
  for (const [x, z, f] of [[-78, -81.9, 's'], [-46, -81.9, 's'], [-82.1, -94, 'w'], [-37.9, -96, 'e'], [-37.9, -86.5, 'e']]) kit.light({ kind: 'wall', pos: [x, L + 3.0, z], facing: f, color: COOL });
  kit.light({ kind: 'emergency', pos: [-82.12, L + 2.55, -86], pool: false }); kit.light({ kind: 'emergency', pos: [-37.88, L + 2.55, -91.5], pool: false }); kit.light({ kind: 'emergency', pos: [-57.6, L + 2.55, -81.9], pool: false });
  kit.sign({ text: 'STAFF ONLY', pos: [-82.01, L + 1.6, -84.9], facing: 'w', style: 'plate', height: 0.2 });
  kit.sign({ text: 'EXIT TO KESSLER AVE  ➜', pos: [-37.99, L + 1.6, -90.2], facing: 'e', style: 'plate', height: 0.2 });
  for (const [x, z] of [[-76.5, -81.6], [-49, -81.6], [-43, -81.6]]) kit.prop('planter', { pos: [x, L, z], scale: 0.9 });
  kit.decal('grime', { pos: [-70, L + 1.0, -81.97], normal: [0, 0, 1], size: [3, 2.2], opacity: 0.5 }); kit.decal('leak', { pos: [-47.5, L + 4.2, -81.97], normal: [0, 0, 1], size: [1.4, 3.6], opacity: 0.55 }); kit.decal('leak', { pos: [-82.02, L + 3.6, -92], normal: [-1, 0, 0], size: [1.4, 4], opacity: 0.5 });

  // ---- zones and anchors -------------------------------------------------------------------------------------
  kit.zone('comms.station', B, { ambience: 'interior', y0: -0.5, y1: RF - 0.1, mapLabel: false });
  kit.zone('comms.hall', HALL, { ambience: 'hall', y0: -0.5, y1: RF - 0.1, label: 'Server Hall', mapLabel: false });
  kit.zone('comms.roof', B, { ambience: 'rooftop', y0: RF - 0.1, y1: RF + 12, mapLabel: false });
}

function buildLobby(kit, L, lobbyWall) {
  // reception counter in front of the security window
  kit.box({ size: [0.7, 1.05, 4.2], pos: [-65.35, L, -86], mat: { name: 'wood_planks', color: '#6d5a48' } }); kit.box({ size: [0.9, 0.05, 4.4], pos: [-65.3, L + 1.05, -86], mat: C.pale, collide: false });
  monitor(kit, -65.45, L + 1.1, -87.2, 90, 0x7fd4ff); kit.box({ size: [0.3, 0.02, 0.42], pos: [-65.2, L + 1.1, -85.1], mat: C.pale, collide: false });
  kit.sign({ text: 'RECEPTION', pos: [-65.89, L + 2.45, -86], facing: 'e', style: 'plate', height: 0.24 });
  kit.sign({ text: 'ALL VISITORS\nMUST SIGN IN', pos: [-64.99, L + 0.62, -86], facing: 'e', style: 'info', height: 0.5, width: 1.3 });
  kit.sign({ text: 'MERIDIAN RELAY STATION\nHelix Grid Communications', pos: [-54.11, L + 2.0, -86], facing: 'w', style: 'shop', height: 0.9, width: 5 });
  kit.sign({ text: '◀  SERVER HALL  ·  UPS ROOM\n▲  CONTROL ROOM  ·  ROOF', pos: [-54.11, L + 1.1, -88.4], facing: 'w', style: 'plate', height: 0.5, width: 2.3 });
  kit.prop('bench', { pos: [-54.75, L, -84.8], rotY: 90 }); kit.prop('planter', { pos: [-54.8, L, -82.9], scale: 0.8 }); kit.prop('planter', { pos: [-65.2, L, -82.9], scale: 0.8 });
  kit.box({ size: [2.4, 0.015, 1.5], pos: [-60, L, -83.3], mat: { name: 'rubber', color: '#1c1d1f' }, collide: false });
  lamp(kit, 'lobby', [-60, L + 2.9, -86.4], { intensity: 38 }); kit.light({ kind: 'interior', pos: [-60, L + 2.9, -83.4], color: COOL, virtual: false });
  standby(kit, [-62.2, L + 2.6, -89.86]);
  kit.decal('stain', { pos: [-58, L + 0.005, -87.5], size: [2.2, 1.6], opacity: 0.35 });
}

function buildBreak(kit, L) {
  // counter with sink and cupboards along the south wall, fridge and vending machine on the east wall
  kit.box({ size: [4.6, 0.9, 0.62], pos: [-78.4, L, -82.62], mat: C.cream }); kit.box({ size: [4.7, 0.04, 0.68], pos: [-78.4, L + 0.9, -82.65], mat: C.steel, collide: false });
  kit.box({ size: [0.7, 0.02, 0.44], pos: [-79.6, L + 0.925, -82.66], mat: C.dark, collide: false }); kit.cylinder({ pos: [-79.6, L + 0.94, -82.42], radius: 0.02, height: 0.24, mat: C.steel, segs: 6, collide: false });
  kit.box({ size: [0.34, 0.3, 0.3], pos: [-77.2, L + 0.94, -82.6], mat: C.dark, collide: false }); kit.box({ size: [0.5, 0.3, 0.36], pos: [-76.5, L + 0.94, -82.6], mat: C.white, collide: false });
  kit.box({ size: [0.75, 1.85, 0.7], pos: [-74.6, L, -84.4], mat: C.white }); kit.box({ size: [0.02, 0.7, 0.04], pos: [-75.0, L + 0.9, -84.1], mat: C.steel, collide: false });
  kit.box({ size: [0.8, 1.9, 0.95], pos: [-74.62, L, -86.6], mat: C.blue }); screens.push({ i: kit.core.indicator([-75.03, L + 1.2, -86.6], [0.012, 1.1, 0.62], 0, 0, 0), hex: 0x8fd8ff });
  table(kit, -78.6, L, -86.6, 0, 1.8, 0.9); for (const [x, z, r] of [[-79.1, -87.4, 180], [-78.0, -87.4, 160], [-79.2, -85.8, 10], [-78.1, -85.75, -20]]) stool(kit, x, L, z, r);
  kit.box({ size: [0.09, 0.11, 0.09], pos: [-78.3, L + 0.76, -86.5], mat: C.white, collide: false }); kit.box({ size: [0.3, 0.012, 0.22], pos: [-79.0, L + 0.76, -86.75], mat: C.pale, rotY: 20, collide: false });
  kit.sign({ text: 'SHIFT ROTA\nDAY  06 - 14\nSWING  14 - 22\nNIGHT  22 - 06', pos: [-81.69, L + 1.6, -88.6], facing: 'e', style: 'info', height: 0.9, width: 0.9 });
  kit.sign({ text: 'YOUR MUG\nIS NOT\nSELF CLEANING', pos: [-76, L + 1.7, -82.31], facing: 'n', style: 'info', height: 0.5, width: 0.6 });
  kit.prop('trash_can', { pos: [-81.3, L, -83.1], scale: 0.8 });
  lamp(kit, 'break', [-78, L + 2.9, -86]); standby(kit, [-74.14, L + 2.6, -88.6]);
  kit.log({ id: 'comms.breaklog', pos: [-78.9, L + 0.8, -86.3], facing: 's', title: 'Night shift handover',
    text: 'Dev left this for the night crew at 6:10 PM.\n\n"Uplink to Helix Control dropped a little after six. The roof dish has drifted off its bearing and I cannot hold a carrier.\n\nWARDEN keeps announcing an overload on the public address. Our meters read normal. Nobody upstairs can explain it.\n\nThe security machines just walked out of their charging bays on their own. I am taking the stairs, not the yard. If you read this: the UPS will carry the hall for hours, but somebody has to balance the battery strings first."' });
}

function buildSecurity(kit, L) {
  desk(kit, -67.6, L, -86, -90, { monitors: 2, lit: 0x58c8ff, w: 1.8 });
  cabinets(kit, -73.6, L, -86.6, 90, 5, { w: 0.42, h: 1.85, d: 0.5, vents: true, mat: C.blue });
  // CCTV wall on the corridor side
  kit.box({ size: [2.9, 1.2, 0.08], pos: [-71.9, L + 1.25, -89.82], mat: C.black, collide: false });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) screens.push({ i: kit.core.indicator([-72.95 + i * 0.7, L + 1.57 + j * 0.56, -89.775], [0.62, 0.48, 0.012], 0, 0, 0), hex: [0x3f6f8f, 0x55809a, 0x2f5a78, 0x6a8fa8][(i + j) % 4] });
  kit.sign({ text: 'SECURITY', pos: [-70, L + 2.45, -89.89], facing: 'n', style: 'plate', height: 0.22 });
  kit.sign({ text: 'CASTELLAN AUTOMATION\nUNIT ROSTER\nSENTRY  1   YARD\nCUSTODIAN  2   YARD\nAEGIS  1   SERVER HALL\nWASP  4   ROOF', pos: [-73.89, L + 1.7, -83.6], facing: 'e', style: 'castellan', height: 1.0, width: 1.3 });
  kit.box({ size: [1.3, 0.75, 0.5], pos: [-68.2, L, -82.6], mat: C.grey }); kit.box({ size: [0.5, 0.3, 0.36], pos: [-68.2, L + 0.75, -82.6], mat: C.dark, collide: false });
  kit.cache({ id: 'comms.locker', pos: [-71.3, L, -82.62], facing: 'n', lock: 'math', title: 'Security locker', loot: [{ kind: 'weapon', weapon: 'carbine' }, { kind: 'cell', amount: 40 }] });
  kit.sign({ text: 'RESPONSE LOCKER', pos: [-71.3, L + 1.25, -82.31], facing: 'n', style: 'warning', height: 0.2 });
  lamp(kit, 'sec', [-70, L + 2.9, -86]); standby(kit, [-66.14, L + 2.6, -83.4]);
}

function buildOffices(kit, L) {
  // open-plan office: two pairs of facing desks, a meeting corner, cabinets along the lobby wall
  desk(kit, -50, L, -84.2, 0, { monitors: 2 }); desk(kit, -50, L, -85.7, 180, { monitors: 1, chairRot: -20 }); desk(kit, -45.4, L, -84.2, 0, { monitors: 1 }); desk(kit, -45.4, L, -85.7, 180, { monitors: 2, chairX: -0.2 });
  kit.box({ size: [1.7, 1.15, 0.05], pos: [-50, L, -84.95], mat: C.blue, collide: false }); kit.box({ size: [1.7, 1.15, 0.05], pos: [-45.4, L, -84.95], mat: C.blue, collide: false });
  table(kit, -40.6, L, -87.6, 90, 2.0, 1.0, C.wood); for (const [x, z, r] of [[-41.5, -87, 80], [-41.5, -88.2, 100], [-39.7, -87.2, -95], [-39.7, -88.3, -80]]) chair(kit, x, L, z, r);
  cabinets(kit, -53.6, L, -86.4, 90, 6, { drawers: 4 }); cabinets(kit, -38.75, L, -84.2, -90, 3, { drawers: 3, h: 1.0, mat: C.cream });
  kit.sign({ text: 'RELAY SCHEDULE   WEEK 41\nMON  tower climb, beacon lamps\nTUE  dish bearing check\nWED  UPS battery test\nTHU  firmware window  5:30 PM\nFRI  —', pos: [-46, L + 1.65, -89.89], facing: 's', style: 'info', height: 1.0, width: 2.4 });
  kit.prop('planter', { pos: [-52.6, L, -89.2], scale: 0.7 }); kit.prop('trash_can', { pos: [-47.7, L, -86.9], scale: 0.6 }); kit.prop('cardboard_box', { pos: [-39, L, -89.3], rotY: 20 }); kit.prop('cardboard_box', { pos: [-39.1, L + 0.5, -89.25], rotY: -10, scale: 0.8 });
  kit.box({ size: [0.5, 1.1, 0.5], pos: [-43.4, L, -89.55], mat: C.white }); kit.cylinder({ pos: [-43.4, L + 1.1, -89.55], radius: 0.14, height: 0.4, mat: { name: 'plastic', color: '#7fb6d9', roughness: 0.6 }, segs: 10, collide: false });
  lamp(kit, 'office', [-50, L + 2.9, -86], { intensity: 38 }); lamp(kit, 'office', [-42.5, L + 2.9, -86], { intensity: 38 }); standby(kit, [-46, L + 2.6, -89.86]);
  kit.decal('stain', { pos: [-47.5, L + 0.005, -88], size: [1.8, 1.4], opacity: 0.3 });
}

function buildCorridor(kit, L) {
  for (const [text, x] of [['BREAK ROOM', -78], ['OFFICES', -50.5]]) kit.sign({ text, pos: [x, L + 2.5, -90.11], facing: 'n', style: 'plate', height: 0.2 });
  kit.sign({ text: 'LOBBY', pos: [-60, L + 2.66, -90.13], facing: 'n', style: 'plate', height: 0.2, backing: true });
  kit.sign({ text: 'UPS ROOM', pos: [-76, L + 2.45, -92.89], facing: 's', style: 'plate', height: 0.22 });
  kit.sign({ text: 'DANGER\nBATTERY ROOM\nAUTHORIZED STAFF ONLY', pos: [-74.4, L + 1.55, -92.89], facing: 's', style: 'danger', height: 0.55, width: 1.0 });
  kit.sign({ text: 'SERVER HALL', pos: [-54, L + 2.62, -92.89], facing: 's', style: 'plate', height: 0.24 });
  kit.sign({ text: 'DOOR HELD BY UPS POWER', pos: [-51.8, L + 1.5, -92.89], facing: 's', style: 'warning', height: 0.18 });
  kit.sign({ text: 'EXIT  ➜', pos: [-39.6, L + 2.5, -92.89], facing: 's', style: 'street', height: 0.22 });
  for (const x of [-76, -66, -54, -43]) lamp(kit, 'corridor', [x, L + 2.9, -91.5], { intensity: 17, range: 13, drop: 0.35 });
  standby(kit, [-80, L + 2.6, -92.86]); standby(kit, [-66, L + 2.6, -92.86]); standby(kit, [-49, L + 2.6, -90.14]);
  kit.box({ size: [0.36, 1.05, 0.36], pos: [-67.3, L, -92.6], mat: C.white }); kit.cylinder({ pos: [-67.3, L + 1.05, -92.6], radius: 0.13, height: 0.36, mat: { name: 'plastic', color: '#7fb6d9', roughness: 0.6 }, segs: 10, collide: false });
  kit.box({ size: [0.3, 0.5, 0.16], pos: [-57.2, L + 1.1, -92.82], mat: C.red, collide: false }); kit.box({ size: [0.3, 0.5, 0.16], pos: [-81.2, L + 1.1, -90.2], mat: C.red, collide: false });
  kit.prop('cardboard_box', { pos: [-40, L, -92.5], rotY: 15 }); kit.prop('trash_can', { pos: [-81.3, L, -92.4], scale: 0.7 });
  kit.decal('stain', { pos: [-63, L + 0.005, -91.4], size: [2.4, 1.2], opacity: 0.3 }); kit.decal('grime', { pos: [-46, L + 0.006, -91.6], size: [3, 1.4], opacity: 0.3 });
}

function buildUps(kit, L) {
  const core = kit.core;
  // battery strings along the west and north walls, switchgear on the east wall, the UPS console in the middle
  cabinets(kit, -81.35, L, -99.2, 90, 10, { w: 0.8, h: 2.0, d: 0.7, vents: true, mat: C.cream }); cabinets(kit, -76.4, L, -105.0, 0, 7, { w: 0.8, h: 2.0, d: 0.7, vents: true, mat: C.cream });
  cabinets(kit, -70.5, L, -98.4, -90, 5, { w: 0.9, h: 2.1, d: 0.6, mat: C.grey });
  for (let i = 0; i < 10; i++) S_UPS.push(core.indicator([-80.99, L + 1.72, -102.8 + i * 0.8 + 0.25], [0.012, 0.05, 0.16], 0, 0, 0));
  for (let i = 0; i < 7; i++) S_UPS.push(core.indicator([-78.8 + i * 0.8 + 0.25, L + 1.72, -104.64], [0.16, 0.05, 0.012], 0, 0, 0));
  kit.box({ size: [0.5, 0.06, 11], pos: [-80.6, L + 2.5, -99.5], mat: 'metal_grate', collide: false }); kit.box({ size: [9.5, 0.06, 0.5], pos: [-75.6, L + 2.5, -104.3], mat: 'metal_grate', collide: false });
  kit.pipe({ path: [[-70.6, L + 2.6, -96], [-70.6, L + 2.6, -104.6], [-80.4, L + 2.6, -104.6]], radius: 0.06, mat: C.yellow });
  kit.box({ size: [3.4, 0.01, 0.12], pos: [-76, L + 0.004, -100.3], mat: 'hazard_stripes', collide: false }); kit.box({ size: [0.12, 0.01, 2.6], pos: [-77.7, L + 0.004, -101.6], mat: 'hazard_stripes', collide: false }); kit.box({ size: [0.12, 0.01, 2.6], pos: [-74.3, L + 0.004, -101.6], mat: 'hazard_stripes', collide: false });
  kit.terminal({ id: 'm2.ups', pos: [-76, L, -101.8], facing: 's', puzzle: { type: 'battery', site: 'the relay station' }, label: 'UPS CONTROL' });
  kit.anchor('m2.ups', [-76, L + 1.2, -101.8], 0);
  kit.sign({ text: 'UPS A  ·  STRING 1 - 10', pos: [-80.99, L + 2.2, -99.2], facing: 'e', style: 'plate', height: 0.2 }); kit.sign({ text: 'UPS B  ·  STRING 11 - 17', pos: [-76.4, L + 2.2, -104.64], facing: 's', style: 'plate', height: 0.2 });
  kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [-70.11, L + 1.6, -102.4], facing: 'w', style: 'danger', height: 0.5, width: 0.9 });
  kit.sign({ text: 'BALANCE THE STRINGS\nBEFORE CLOSING THE BUS', pos: [-74.0, L + 1.6, -93.11], facing: 'n', style: 'warning', height: 0.42, width: 1.6 });
  standby(kit, [-76, L + 2.75, -97]); standby(kit, [-72, L + 2.6, -105.36]);
  lamp(kit, 'ups', [-76, L + 2.93, -99.5], { intensity: 52, range: 14, drop: 0.6 });
  kit.prop('cable_reel', { pos: [-72.2, L, -94.6], scale: 0.7 }); kit.prop('crate', { pos: [-80.9, L, -94.1], rotY: 5 }); kit.prop('cone', { pos: [-73.5, L, -100.4] });
  kit.decal('oil', { pos: [-78.6, L + 0.005, -97], size: [1.6, 1.2], opacity: 0.5 }); kit.decal('scorch', { pos: [-70.12, L + 1.2, -99.5], normal: [-1, 0, 0], size: [1.2, 1.2], opacity: 0.5 });
}
/** Battery-string status LEDs in the UPS room (amber on batteries, green once the bus is closed). */
export const S_UPS = [];

function buildHall(kit, L, RF, S) {
  const xs = [-67.5, -64, -60.5, -57, -51, -47.5, -44, -40.5];
  xs.forEach((x, i) => rackRow(kit, x, -107.5, -97.1, L, 'ROW ' + 'ABCDEFGH'[i], S.leds));
  // roof steel and high bays
  for (const z of [-106, -101.5, -97]) kit.beam({ from: [-69.9, RF - 0.62, z], to: [-38.3, RF - 0.62, z], size: [0.22, 0.5], profile: 'I', mat: C.steel });
  for (const x of [-54, -62.2, -45.8]) for (const z of [-97.5, -104]) { kit.light({ kind: 'highbay', pos: [x, RF - 1.5, z], color: COOL, virtual: false }); roomLight(kit, 'hall', [x, RF - 1.75, z], { intensity: 150, range: 22 }); }
  for (const [x, z] of [[-69.86, -100], [-38.34, -100], [-54, -109.66], [-60, -93.14], [-46, -93.14]]) standby(kit, [x, L + 3.4, z]);
  // cooling units on the north wall, floor grilles down the central aisle
  for (const x of [-66, -58.5, -49.5, -42]) { kit.box({ size: [2.2, 2.3, 0.9], pos: [x, L, -109.2], mat: C.white }); kit.box({ size: [1.8, 0.6, 0.02], pos: [x, L + 1.5, -108.74], mat: C.dark, collide: false }); S.cool.push(kit.core.indicator([x + 0.8, L + 0.95, -108.74], [0.12, 0.06, 0.012], 0, 0, 0)); }
  for (const z of [-105.5, -102.5, -99.5]) kit.box({ size: [1.2, 0.012, 1.2], pos: [-54, L, z], mat: 'metal_grate', collide: false });
  kit.box({ size: [0.1, 0.01, 12], pos: [-56.4, L + 0.003, -102], mat: { name: 'plastic', color: '#c79a1c', roughness: 0.6 }, collide: false }); kit.box({ size: [0.1, 0.01, 12], pos: [-51.6, L + 0.003, -102], mat: { name: 'plastic', color: '#c79a1c', roughness: 0.6 }, collide: false });
  // cover and dressing in the south cross aisle
  kit.box({ size: [1.5, 1.0, 0.8], pos: [-60.6, L, -94.6], mat: C.grey }); kit.box({ size: [1.5, 1.0, 0.8], pos: [-47.2, L, -94.8], mat: C.grey }); kit.prop('crate', { pos: [-66.8, L, -94.4], rotY: 12 }); kit.prop('crate', { pos: [-41, L, -94.3], rotY: -8 });
  kit.box({ size: [0.7, 0.95, 0.5], pos: [-57.6, L, -95.2], mat: C.steel, rotY: 20 }); monitor(kit, -57.6, L + 0.96, -95.2, 200, 0x58c8ff);
  kit.sign({ text: 'SERVER HALL\nMERIDIAN CORE RELAY', pos: [-54, L + 4.3, -109.69], facing: 's', style: 'stencil', height: 1.0, width: 6 });
  kit.sign({ text: 'CASTELLAN AEGIS\nASSET GUARD ON DUTY', pos: [-50.6, L + 1.6, -93.11], facing: 'n', style: 'castellan', height: 0.5, width: 1.5 });
  kit.sign({ text: 'STAIRS  ·  ROOF', pos: [-69.89, L + 2.45, -106.55], facing: 'e', style: 'plate', height: 0.22 });
  kit.decal('stain', { pos: [-54, L + 0.004, -95.2], size: [3, 2], opacity: 0.3 });
  for (const p of [[-62.2, -95.2], [-45.8, -95.2], [-54, -96.2], [-69, -95.4], [-39, -95.4], [-54, -108.6]]) kit.cover([p[0], L, p[1]]);
}

function buildUpper(kit, F1, RF, S) {
  // hallway over the UPS room: the window looks straight at the tower
  kit.prop('bench', { pos: [-77.55, F1, -99], rotY: -90 }); kit.prop('planter', { pos: [-81.2, F1, -94.2], scale: 0.7 });
  kit.sign({ text: 'CONTROL ROOM  ➜', pos: [-77.11, F1 + 1.7, -95.2], facing: 'w', style: 'plate', height: 0.22 });
  lamp(kit, 'landing', [-79.5, RF - 0.33, -99]); standby(kit, [-77.14, F1 + 2.5, -103.5]);
  for (const x of [-70, -58]) lamp(kit, 'upper', [x, RF - 0.33, -91.5], { intensity: 17, range: 13, drop: 0.3 });
  standby(kit, [-72, F1 + 2.5, -90.14]); standby(kit, [-52, F1 + 2.5, -92.86]);
  kit.sign({ text: 'CONTROL ROOM', pos: [-61, F1 + 2.5, -90.11], facing: 'n', style: 'plate', height: 0.24 });
  kit.prop('cardboard_box', { pos: [-51, F1, -92.4], rotY: 25 }); kit.prop('trash_can', { pos: [-81.3, F1, -90.6], scale: 0.7 });
  // control room: operator desks under the window band, the video wall behind them, the uplink console in the middle
  for (const [x, lit] of [[-69.3, 0x58c8ff], [-65.2, 0x7fe0b0], [-56.8, 0x58c8ff], [-52.7, 0xffb347]]) desk(kit, x, F1, -83.1, 180, { monitors: 2, lit, w: 2.6, chairRot: x * 7 });
  kit.box({ size: [8.7, 2.1, 0.1], pos: [-66.6, F1 + 0.62, -89.84], mat: C.black, collide: false });
  S.wall = videoWall(kit, [-66.6, F1 + 1.67, -89.775], 8.52, 1.94);
  kit.sign({ text: 'HELIX CONTROL UPLINK', pos: [-66.6, F1 + 2.79, -89.88], facing: 's', style: 'plate', height: 0.16 });
  // the uplink console: a wide sloped desk, its operator facing the video wall
  const ux = -66.6, uz = -87.4;
  kit.box({ size: [2.6, 0.9, 0.8], pos: [ux, F1, uz], mat: C.grey }); kit.box({ size: [2.7, 0.04, 0.9], pos: [ux, F1 + 0.88, uz], mat: C.dark, collide: false });
  kit._strut(kit.mat(C.steel), [ux, F1 + 0.92, uz + 0.4], [ux, F1 + 1.2, uz - 0.35], 2.6, 0.05);
  for (let i = 0; i < 3; i++) { kit.core.push({ pos: [ux - 0.8 + i * 0.8, F1 + 1.095, uz + 0.025], rot: [20.5, 0, 0] }); screens.push({ i: kit.core.indicator([0, 0, 0], [0.7, 0.012, 0.5], 0, 0, 0), hex: [0x1d5a78, 0x2a7355, 0x1d5a78][i] }); kit.core.pop(); }
  kit.sign({ text: 'UPLINK', pos: [ux, F1 + 0.5, uz + 0.41], facing: 's', style: 'warning', height: 0.2 });
  chair(kit, ux - 1.9, F1, uz + 0.9, 215);
  kit.anchor('m2.uplink', [ux, F1 + 1.15, uz + 0.1], 0); kit.anchor('m2.uplink.stand', [ux, F1, uz + 1.2], 0);
  cabinets(kit, -50.45, F1, -86, -90, 6, { w: 0.6, h: 2.0, d: 0.6, vents: true, mat: C.dark }); cabinets(kit, -71.5, F1, -86.4, 90, 4, { drawers: 4 });
  kit.sign({ text: 'RELAY BEARINGS\nHELIX CONTROL   112°\nPIER 9 REPEATER   164°\nDISPATCH   248°', pos: [-71.89, F1 + 1.7, -83.6], facing: 'e', style: 'info', height: 0.8, width: 1.4 });
  lamp(kit, 'control', [-66, RF - 0.33, -86], { intensity: 38, range: 13 }); lamp(kit, 'control', [-56, RF - 0.33, -86], { intensity: 38, range: 13 });
  standby(kit, [-61, F1 + 2.5, -89.86]);
  kit.log({ id: 'comms.controllog', pos: [-56.2, F1 + 0.8, -83.3], facing: 'n', title: 'Control room console note',
    text: 'Typed into the duty log by the relay supervisor, 6:02 PM.\n\n"Helix pushed a firmware update at 5:52 PM. Two minutes later WARDEN declared the whole Breakwater an overload zone and started shedding feeders.\n\nI rang Dr. Venn at Helix Control. She said the numbers WARDEN is quoting are impossible, far too big for this district, and then the line dropped.\n\nThe Castellan units took the building at 6:00 PM. They are not hurting anyone. They are just very sure we should not be here. We are leaving by the Kessler door."' });
}

function buildRoof(kit, G, RF, S) {
  // the main relay dish slews when m2.dish is solved; two fixed dishes, plant, a whip mast and cable trays
  S.mainDish = dish(kit, { pos: [-50, RF, -101], radius: 2.5, mast: 3.2, az: S.dishFrom[0], el: S.dishFrom[1], dynamic: true });
  kit.box({ size: [3.4, 0.3, 3.4], pos: [-50, RF, -101], mat: 'concrete' });
  dish(kit, { pos: [-62, RF, -104.5], radius: 1.5, az: -100, el: 28 }); dish(kit, { pos: [-43.5, RF, -86.5], radius: 1.3, az: 160, el: 34 }); dish(kit, { pos: [-66, RF, -86], radius: 1.0, mast: 1.8, az: 205, el: 20 });
  kit.terminal({ id: 'm2.dish', pos: [-55.2, RF, -100.2], facing: 'w', puzzle: { type: 'dish-angle' }, label: 'DISH ALIGNMENT' });
  kit.anchor('m2.dish', [-55.2, RF + 1.2, -100.2], -90);
  kit.box({ size: [1.6, 0.012, 1.6], pos: [-56.2, RF + 0.002, -100.2], mat: 'hazard_stripes', collide: false });
  kit.pipe({ path: [[-55.2, RF + 0.08, -100.6], [-55.2, RF + 0.08, -101.6], [-51.6, RF + 0.08, -101.6]], radius: 0.05, mat: C.dark });
  for (const [x, z, r] of [[-76, -88, 0], [-76, -98, 0], [-40.5, -97, 90], [-58, -86, 90]]) kit.prop('ac_unit', { pos: [x, RF, z], rotY: r });
  kit.box({ size: [3.2, 1.5, 2.2], pos: [-45, RF, -106.5], mat: C.grey }); kit.box({ size: [3.0, 0.6, 0.04], pos: [-45, RF + 0.6, -105.38], mat: C.dark, collide: false }); kit.cylinder({ pos: [-45, RF + 1.5, -106.5], radius: 0.7, height: 0.25, mat: C.dark, segs: 14, collide: false });
  kit.box({ size: [0.4, 0.14, 26], pos: [-72.6, RF + 0.1, -94], mat: 'metal_grate', collide: false }); kit.box({ size: [20, 0.14, 0.4], pos: [-62.6, RF + 0.1, -92.6], mat: 'metal_grate', collide: false });
  // whip mast with a beacon on the south-east corner, small masts along the front
  kit.cylinder({ pos: [-40, RF, -84], radius: 0.09, height: 7.5, mat: C.steel, segs: 6 }); for (const h of [3, 5, 6.6]) kit.box({ size: [1.4, 0.05, 0.05], pos: [-40, RF + h, -84], mat: C.steel, collide: false });
  kit.light({ kind: 'beacon', pos: [-40, RF + 7.6, -84] }); kit.light({ kind: 'beacon', pos: [-76, RF + 2.95, -107.7] });
  for (const [x, z] of [[-69.5, -104.9], [-55.2, -98.6], [-39, -109]]) kit.light({ kind: 'emergency', pos: [x, RF + (x === -69.5 ? 2.2 : 0.35), z] });
  for (const [x, z] of [[-64, -96], [-48, -94]]) { kit.cylinder({ pos: [x, RF, z], radius: 0.05, height: 2.6, mat: C.steel, segs: 6 }); kit.light({ kind: 'flood', pos: [x, RF + 2.6, z], dir: x < -55 ? [0.5, -0.8, -0.3] : [-0.2, -0.8, -0.55], color: COOL, intensity: 120, range: 20 }); }
  kit.sign({ text: 'DISH 1  ·  HELIX CONTROL', pos: [-50, RF + 0.15, -99.285], facing: 's', style: 'plate', height: 0.2 });
  // bearing lamp: red while the dish has drifted, green once it holds Helix Control
  kit.cylinder({ pos: [-51.9, RF, -99.1], radius: 0.035, height: 1.7, mat: C.steel, segs: 6, collide: false }); S.lock.push(kit.core.indicator([-51.9, RF + 1.78, -99.1], [0.16, 0.2, 0.16], 0, 0, 0));
  kit.sign({ text: 'FALL HAZARD\nKEEP BACK FROM EDGE', pos: [-69.89, RF + 1.6, -108.6], facing: 'e', style: 'warning', height: 0.4, width: 1.2 });
  kit.decal('stain', { pos: [-60, RF + 0.005, -90], size: [4, 3], opacity: 0.35 }); kit.decal('leak', { pos: [-46, RF + 0.005, -100], size: [3, 2], opacity: 0.3 }); kit.puddle({ pos: [-66, RF + 0.004, -98], size: [2.6, 1.6], rot: 20 });
  for (const p of [[-66, -100], [-58, -96], [-45, -104.6], [-47, -90]]) kit.cover([p[0], RF, p[1]]);
}
