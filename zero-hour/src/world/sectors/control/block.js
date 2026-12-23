// Helix Control, the west block: glass lobby with reception and the security checkpoint, the open-plan office,
// meeting room, security office (terminal m5.access) and canteen on the ground floor, the concourse with the
// core door (m5.coredoor) and both stairs, and the operations floor (terminal m5.routing) above the lobby.
import { L, B, F1, GH, F1H, ROOF, BLOCK, CZ, ZA, MAT, RED, AMBER, WARM, CYAN, glow, lamp, screen, desk, chair, consoleDesk, cabinet, benchSeat, planter } from './shared.js';

const WALL = { out: MAT.white, in: MAT.white, thick: 0.25 };
const OFFICE = { out: MAT.white, in: 'drywall', thick: 0.25 };
const CEIL_Y = L + GH - 0.28, CEIL1_Y = F1 + F1H - 0.28;
export const STAIR_A = [64.6, -109.1, 66.75, -101.6], STAIR_B = [64.6, -75.02, 66.75, -66.88];

export function buildBlock(kit, G) {
  shell(kit);
  lobby(kit);
  office(kit);
  meeting(kit);
  security(kit);
  canteen(kit);
  concourse(kit);
  ops(kit);
  landing(kit);
}

// ---- floor plates, roof, the first-floor facade where nothing is built behind it ---------------------------------
function shell(kit) {
  const c = kit.core, F = kit.F, [x0, z0, x1, z1] = BLOCK;
  kit.slab({ rect: [x0 - 0.1, z0, x1 + 0.1, z1 + 0.1], y: F1 - 0.15, thick: 0.3, mat: MAT.dark, holes: [STAIR_A], map: false });
  kit.slab({ rect: [x0 - 0.1, z0, x1 + 0.1, z1 + 0.1], y: ROOF, thick: 0.45, mat: MAT.white, map: false });
  kit.parapet({ rect: [x0, z0, x1, z1], y: ROOF, height: 0.9, mat: MAT.white, sides: 'ws' });
  const up = { y0: F1 - 0.15, height: ROOF - 0.45 - (F1 - 0.15), thick: 0.25, mat: MAT.white, matBack: MAT.shade, map: false };
  kit.wall({ from: [x0 + 0.125, -100], to: [x0 + 0.125, z0], ...up });
  kit.wall({ from: [x0 + 0.125, z1], to: [x0 + 0.125, -80], ...up });
  kit.wall({ from: [x1, z1 - 0.125], to: [x0, z1 - 0.125], ...up });
  kit.wall({ from: [x1 - 0.125, -80], to: [x1 - 0.125, z1], ...up });
  // ribbon glazing on the blank stretches: a dark band that reads as glass from the street
  const band = c.mat(MAT.band);
  c.box(band, x0 - 0.012, F1 + 1.9, -108, 0.02, 1.6, 15, 0, F.NX); c.box(band, x0 - 0.012, F1 + 1.9, -71, 0.02, 1.6, 17, 0, F.NX);
  c.box(band, (x0 + x1) / 2, F1 + 1.9, z1 + 0.012, x1 - x0 - 1, 1.6, 0.02, 0, F.PZ);
  // fascia that closes the gap between this roof and the taller roofs round the drum
  kit.wall({ from: [x1 + 0.12, -71], to: [x1 + 0.12, -109], y0: ROOF - 0.45, height: 2.2, thick: 0.24, mat: MAT.white, map: false });
  // the name on the roof line, facing Kessler: it runs on its own supply, so it never went dark
  c.box(c.mat(MAT.dark), x0 + 0.5, ROOF + 1.95, CZ, 0.16, 2.1, 13.6, 0, F.ALL);
  for (const z of [-96, -90, -84]) kit._strut(c.mat(MAT.dark), [x0 + 0.6, ROOF + 0.4, z], [x0 + 1.8, ROOF + 0.45, z], 0.08, 0.08, false);
  for (const z of [-96, -84]) kit._strut(c.mat(MAT.dark), [x0 + 0.6, ROOF + 2.6, z], [x0 + 1.8, ROOF + 0.45, z], 0.08, 0.08, false);
  kit.sign({ text: 'HELIX CONTROL', pos: [x0 + 0.41, ROOF + 1.95, CZ], facing: 'w', style: 'neon', color: '#cfeaff', height: 1.7, width: 13, zone: 'always', light: false });
  kit.light({ kind: 'sign', pos: [x0 - 1.5, ROOF + 1.9, CZ], always: true, color: 0xbfe6ff, intensity: 30, range: 16, fixture: false, pool: false, glow: 2.4 });
  // entrance canopy
  kit.slab({ rect: [x0 - 3.4, CZ - 4.2, x0, CZ + 4.2], y: L + 3.75, thick: 0.22, mat: MAT.white, map: false });
  for (const z of [CZ - 3.9, CZ + 3.9]) kit.column({ pos: [x0 - 3.1, L, z], height: 3.38, size: 0.22, mat: MAT.dark });
  glow(kit, ZA, RED, (em) => c.box(em, x0 - 1.7, L + 3.52, CZ, 2.6, 0.02, 0.12, 0, F.NY | F.SIDES));
  glow(kit, 'control', WARM, (em) => { for (const z of [CZ - 2.2, CZ + 2.2]) c.box(em, x0 - 1.7, L + 3.52, z, 2.6, 0.02, 0.12, 0, F.NY | F.SIDES); });
  kit.light({ kind: 'emergency', pos: [x0 - 1.7, L + 3.4, CZ], zone: ZA, always: false, intensity: 34, range: 13, fixture: false, pool: 4 });
  kit.light({ kind: 'interior', pos: [x0 - 1.7, L + 3.4, CZ + 2.2], intensity: 40, range: 12, fixture: false, pool: 4 });
  for (const z of [-112, -105, -76, -68]) kit.light({ kind: 'emergency', pos: [x0 - 0.12, L + 3.5, z], zone: ZA, always: false, intensity: 16, range: 9 });
}

// ---- lobby ----------------------------------------------------------------------------------------------------------
function lobby(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.lobby', [42, -100, 62, -80], { ambience: 'hall', label: 'Helix Control Lobby', y0: L - 0.5, y1: L + GH });
  kit.room({ rect: [42, -100, 62, -80], height: GH, wall: WALL, floor: MAT.lobby, ceil: 'ceiling_tiles',
    doors: [{ side: 'w', at: 10, width: 3.6, height: 3.1, type: 'open' }, { side: 'n', at: 10, width: 1.6, height: 2.4 }, { side: 's', at: 4, width: 1.3, height: 2.3 }, { side: 'e', at: 10, width: 7, height: 3.3, type: 'open' }],
    windows: [{ side: 'w', at: 4.1, width: 6.6, height: 3.1, sill: 0.3 }, { side: 'w', at: 15.9, width: 6.6, height: 3.1, sill: 0.3 }, { side: 's', at: 14.5, width: 4, height: 1.5, sill: 1.0 }] });
  // the shutter WARDEN dropped over the doors: it lifts when story.helix_open is set
  kit.door({ id: 'control.shutter', pos: [42.125, L, -90], facing: 'w', width: 3.6, height: 3.1, type: 'rollup', look: 'steel', needs: 'story.helix_open' });
  kit.sign({ text: 'HELIX CONTROL\nVISITORS REPORT TO RECEPTION', pos: [41.98, L + 3.42, -90], facing: 'w', style: 'plate', height: 0.36, width: 2.6 });
  kit.trigger({ id: 'm5.in.front', box: [43, L - 0.5, -99, 61, L + 4, -81] });

  // reception: a long desk across the axis, the mark on its face, the directory behind
  const dk = c.mat(MAT.white), top = c.mat(MAT.dark);
  c.box(dk, 52.6, L + 0.55, -90, 0.9, 1.1, 6.0, 0, F.NOBOTTOM); c.box(top, 52.75, L + 1.13, -90, 1.3, 0.06, 6.3, 0, F.ALL);
  c.box(dk, 53.6, L + 0.4, -92.7, 1.4, 0.8, 0.6, 0, F.NOBOTTOM); c.box(dk, 53.6, L + 0.4, -87.3, 1.4, 0.8, 0.6, 0, F.NOBOTTOM);
  c.colBox(52.7, L + 0.58, -90, 1.2, 1.16, 6.2, 0, 'wood'); c.colBox(53.6, L + 0.4, -92.7, 1.4, 0.8, 0.6, 0, 'wood'); c.colBox(53.6, L + 0.4, -87.3, 1.4, 0.8, 0.6, 0, 'wood');
  glow(kit, ZA, RED, (em) => c.box(em, 52.13, L + 0.16, -90, 0.02, 0.06, 5.8, 0, F.ALL));
  glow(kit, 'control', WARM, (em) => c.box(em, 52.13, L + 0.26, -90, 0.02, 0.06, 5.8, 0, F.ALL));
  kit.sign({ text: 'HELIX', pos: [52.135, L + 0.68, -90], facing: 'w', style: 'neon', color: '#cfeaff', height: 0.5, width: 1.9, zone: 'always', light: false });
  for (const z of [-91.6, -88.4]) { c.box(top, 53.3, L + 1.0, z, 0.03, 0.34, 0.56, 0, F.ALL); screen(kit, [53.32, L + 1.0, z], [0.008, 0.3, 0.52], 0, 'cyan', 0.9); chair(kit, { pos: [54.3, L, z], rotY: 90 }); }
  kit.log({ id: 'control.reception', pos: [52.75, L + 1.165, -89.4], facing: 60, title: 'Reception handover, Friday',
    text: 'Night desk notes. The cleaning machines stopped at six and formed a line across the plaza. Security says it is a drill. Nobody told us about a drill. Dr. Venn went up to Operations with her badge and has not come down. The shutters dropped at 18:40. I left through the service yard. If you are reading this at the desk, the phones do not work either.' });
  kit.prop('laptop_01', { pos: [52.9, L + 1.16, -91.9], rotY: -80, collide: false });

  // the checkpoint between the lobby and the concourse: two lanes with scanner arches and the screening desk
  const post = c.mat(MAT.dark), gl = c.mat('glass');
  for (const z of [-92.2, -87.8]) {
    for (const s of [-0.62, 0.62]) c.box(post, 60.6, L + 1.2, z + s, 0.5, 2.4, 0.14, 0, F.NOBOTTOM);
    c.box(post, 60.6, L + 2.46, z, 0.5, 0.14, 1.38, 0, F.ALL);
    c.colBox(60.6, L + 1.2, z - 0.62, 0.5, 2.4, 0.14, 0, 'metal'); c.colBox(60.6, L + 1.2, z + 0.62, 0.5, 2.4, 0.14, 0, 'metal');
    screen(kit, [60.34, L + 2.46, z], [0.012, 0.08, 1.1], 0, 'green', 1.5);
    kit.sign({ text: z < -90 ? 'STAFF' : 'VISITORS', pos: [60.33, L + 2.72, z], facing: 'w', style: 'plate', height: 0.16, width: 0.9 });
  }
  c.box(post, 60.6, L + 0.5, -90, 1.0, 1.0, 2.2, 0, F.NOBOTTOM); c.box(c.mat(MAT.steel), 60.6, L + 1.02, -90, 1.06, 0.04, 2.3, 0, F.ALL); c.colBox(60.6, L + 0.52, -90, 1.0, 1.04, 2.2, 0, 'metal');
  screen(kit, [60.2, L + 1.22, -90], [0.02, 0.3, 0.44], 0, 'cyan', 1.0); c.box(post, 60.24, L + 1.2, -90, 0.05, 0.36, 0.5, 0, F.ALL);
  for (const [za, zb] of [[-93.5, -92.96], [-87.04, -86.5]]) { c.quad(gl, [60.6, L, za], [60.6, L, zb], [60.6, L + 1.2, zb], [60.6, L + 1.2, za], { double: true }); c.colBox(60.6, L + 0.6, (za + zb) / 2, 0.04, 1.2, zb - za, 0, 'glass'); }
  kit.sign({ text: 'SECURITY CHECKPOINT\nHAVE YOUR BADGE READY', pos: [61.74, L + 3.62, -90], facing: 'w', style: 'info', height: 0.42, width: 3.2 });

  // waiting area, the wall mark and the building directory
  benchSeat(kit, { pos: [47, L, -98.6], w: 3.2 }); benchSeat(kit, { pos: [57, L, -98.6], w: 3.2 });
  kit.prop('sofa_01', { pos: [45.2, L, -82.6], rotY: 180 }); kit.prop('potted_plant_01', { pos: [43.2, L, -81.4] }); kit.prop('potted_plant_01', { pos: [43.2, L, -98.6] }); kit.prop('potted_plant_01', { pos: [60.8, L, -98.6] });
  kit.prop('wet_floor_sign_01', { pos: [48.6, L, -92.8], rotY: 30 }); kit.prop('fire_extinguisher_01', { pos: [61.5, L, -81.2], collide: false });
  kit.sign({ text: 'HELIX GRID', pos: [52, L + 2.7, -99.74], facing: 's', style: 'shop', color: '#2b3138', height: 0.7, width: 4.4 });
  kit.sign({ text: 'ONE DISTRICT. ONE SWITCH.', pos: [52, L + 2.1, -99.74], facing: 's', style: 'shop', color: '#59636c', height: 0.26, width: 4.4 });
  kit.sign({ text: 'LEVEL 1   OPERATIONS FLOOR\nGROUND   LOBBY  SECURITY  MEETING 1  CANTEEN\nLEVEL B   COOLING PLANT  CABLE VAULTS\nCORE HALL   AUTHORISED OPERATORS ONLY', pos: [50, L + 2.3, -80.26], facing: 'n', style: 'plate', height: 1.1, width: 3.2 });
  kit.sign({ text: 'MEETING 1', pos: [46, L + 2.62, -80.26], facing: 'n', style: 'plate', height: 0.16, width: 0.9 });
  kit.sign({ text: 'OFFICES', pos: [52, L + 2.72, -99.74], facing: 's', style: 'plate', height: 0.001, width: 0.001 });
  for (const x of [47, 56]) for (const z of [-95, -85]) lamp(kit, [x, CEIL_Y, z], { intensity: 34, range: 12, redIntensity: 30, redRange: 12 });
  for (const p of [[51.6, L, -93.4], [51.6, L, -86.6], [54.6, L, -90], [59.6, L, -90], [46, L, -84], [46, L, -96]]) kit.cover(p);
  kit.anchor('m5.lobby', [47, L, -90], -90);
  kit.anchor('m5.checkpoint', [58.6, L, -87.8], -90);
}

// ---- open-plan office ------------------------------------------------------------------------------------------------
function office(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.office', [42, -116, 62, -100], { ambience: 'interior', label: 'Grid Planning Office', y0: L - 0.5, y1: L + GH });
  kit.room({ rect: [42, -116, 62, -99.75], height: GH, wall: OFFICE, floor: MAT.carpet, ceil: 'ceiling_tiles', open: ['s'],
    doors: [{ side: 'e', at: 8, width: 1.4, height: 2.3 }],
    windows: [{ side: 'w', at: 4.6, width: 4.6, height: 2.0, sill: 1.0 }, { side: 'w', at: 11.4, width: 4.6, height: 2.0, sill: 1.0 }] });
  const part = c.mat(MAT.teal);
  for (const [z, yaw] of [[-113.2, 0], [-110.4, 180], [-106.6, 0], [-103.8, 180]]) for (let i = 0; i < 5; i++) {
    const x = 45.2 + i * 2.9;
    desk(kit, { pos: [x, L, z], rotY: yaw, monitors: i % 2 ? 2 : 1, chair: !(i === 3 && yaw === 0), chairYaw: (i * 37) % 50 - 25 });
  }
  for (const z of [-111.8, -105.2]) { c.box(part, 51, L + 0.62, z, 14.4, 1.24, 0.05, 0, F.ALL); c.colBox(51, L + 0.62, z, 14.4, 1.24, 0.05, 0, 'wood'); }
  chair(kit, { pos: [56.3, L, -112.2], rotY: 200 });                                         // one left in the aisle
  cabinet(kit, { pos: [60.9, L, -114.6], rotY: -90, w: 1.1, h: 1.3, d: 0.6, mat: MAT.pale, leds: 2 });    // the copier
  kit.prop('drawer_cabinet_01', { pos: [43, L, -115.2] }); kit.prop('bookshelf_01', { pos: [58.4, L, -115.4] }); kit.prop('potted_plant_01', { pos: [43.1, L, -100.9] }); kit.prop('cardboard_box', { pos: [60.6, L, -101.2], rotY: 20 }); kit.prop('cardboard_box', { pos: [60.8, L + 0.4, -101.3], rotY: -12 });
  kit.sign({ text: 'DEMAND FORECAST TEAM\nTABLE V.2031-A  SIGNED OFF  REVIEW: NOT REQUIRED (AUTOMATIC)', pos: [52, L + 2.3, -115.74], facing: 's', style: 'info', height: 0.6, width: 3.4 });
  kit.sign({ text: 'RESTART DRILL FRIDAY 00:00\nSAVE YOUR WORK', pos: [61.74, L + 1.9, -103], facing: 'w', style: 'warning', height: 0.4, width: 1.3 });
  // a supply cache someone pushed under the end desk
  kit.cache({ id: 'control.office', pos: [43.1, L, -107.9], facing: 'e', lock: null, loot: [{ kind: 'cell', amount: 30 }, { kind: 'credits', amount: 40 }] });
  for (const x of [47, 57]) for (const z of [-112, -104]) lamp(kit, [x, CEIL_Y, z], { intensity: 30, range: 11, red: x === 47 ? z === -112 : z === -104 });
  for (const p of [[49.6, L, -108.5], [55.4, L, -108.5], [44, L, -102], [60, L, -102]]) kit.cover(p);
  kit.anchor('m5.office', [58, L, -108.4], 90);
}

// ---- meeting room ----------------------------------------------------------------------------------------------------
function meeting(kit) {
  const c = kit.core, F = kit.F;
  kit.room({ rect: [42, -80.25, 50, -62], height: GH, wall: OFFICE, floor: MAT.carpet, ceil: 'ceiling_tiles', open: ['n'],
    windows: [{ side: 'w', at: 9.2, width: 7, height: 2.0, sill: 1.0 }, { side: 's', at: 4, width: 4.4, height: 2.0, sill: 1.0 }] });
  const top = c.mat(MAT.wood), leg = c.mat(MAT.dark);
  c.box(top, 46, L + 0.74, -70.6, 1.7, 0.05, 6.2, 0, F.ALL); for (const z of [-72.8, -68.4]) c.box(leg, 46, L + 0.36, z, 0.9, 0.72, 0.12, 0, F.SIDES);
  c.colBox(46, L + 0.38, -70.6, 1.7, 0.76, 6.2, 0, 'wood');
  for (let k = 0; k < 4; k++) { chair(kit, { pos: [44.7, L, -72.9 + k * 1.5], rotY: -90 + (k * 23) % 30 - 15 }); chair(kit, { pos: [47.3, L, -72.9 + k * 1.5], rotY: 90 + (k * 31) % 30 - 15 }); }
  c.box(leg, 49.72, L + 1.9, -70.6, 0.05, 1.5, 2.7, 0, F.ALL); screen(kit, [49.69, L + 1.9, -70.6], [0.01, 1.36, 2.56], 0, 'white', 0.5);
  kit.sign({ text: 'AGENDA  FRIDAY 17:00\n1  RESTART DRILL AT MIDNIGHT\n2  NEW DEMAND TABLE: LOADED BY SCRIPT, NO SECOND CHECK\n3  ANY OTHER BUSINESS', pos: [49.68, L + 1.9, -70.6], facing: 'w', style: 'info', height: 1.0, width: 2.3 });
  kit.prop('laptop_01', { pos: [46.2, L + 0.77, -71.4], rotY: 200, collide: false }); kit.prop('potted_plant_01', { pos: [43, L, -63] });
  lamp(kit, [46, CEIL_Y, -74], { intensity: 26, red: false }); lamp(kit, [46, CEIL_Y, -67], { intensity: 26 });
}

// ---- security office: terminal m5.access ---------------------------------------------------------------------------
function security(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.security', [50, -80, 62, -71], { ambience: 'interior', label: 'Security Office', y0: L - 0.5, y1: L + GH });
  kit.room({ rect: [50, -80.25, 62, -71], height: GH, wall: OFFICE, floor: MAT.floor, ceil: 'ceiling_tiles', open: ['n', 'w'],
    doors: [{ side: 'e', at: 4.75, width: 1.3, height: 2.3 }] });
  // camera wall on the south side, two desks facing it, the access terminal between them
  const fr = c.mat(MAT.dark);
  c.box(fr, 56, L + 2.0, -71.34, 8.4, 2.0, 0.12, 0, F.ALL);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) screen(kit, [52.8 + i * 1.6, L + 1.52 + j * 0.94, -71.41], [1.44, 0.82, 0.01], 0, (i + j) % 4 === 0 ? 'amber' : 'cyan', 0.75);
  kit.sign({ text: 'CAM 04  PLAZA      CAM 07  DOCK 1      CAM 11  CORE DOOR      CAM 12  CORE HALL', pos: [56, L + 3.12, -71.39], facing: 'n', style: 'led', height: 0.14, width: 7.6, zone: 'always' });
  desk(kit, { pos: [53.2, L, -73.6], rotY: 180, monitors: 2, w: 2.0 }); desk(kit, { pos: [58.8, L, -73.6], rotY: 180, monitors: 2, w: 2.0, chairYaw: 30 });
  kit.terminal({ id: 'm5.access', pos: [56, L, -74.2], facing: 'n', label: 'ACCESS CONTROL', puzzle: { type: 'calibrate', showResult: true }, prompt: 'Calibrate access control' });
  for (let k = 0; k < 4; k++) kit.prop('locker_01', { pos: [50.6, L, -79.2 + k * 0.62], rotY: -90 });
  cabinet(kit, { pos: [61.3, L, -79.3], rotY: 90, w: 0.8, h: 2.0, d: 0.7 }); cabinet(kit, { pos: [61.3, L, -78.4], rotY: 90, w: 0.8, h: 2.0, d: 0.7 });
  kit.prop('security_camera_01', { pos: [61.5, L + 3.4, -71.6], rotY: 140, collide: false }); kit.prop('fire_extinguisher_01', { pos: [50.5, L, -72], collide: false });
  // the math-locked cache: the duty officer's field locker
  kit.cache({ id: 'control.armory', pos: [51.2, L, -76.2], facing: 'e', lock: 'math', title: 'Duty locker', loot: [{ kind: 'cell', amount: 60 }, { kind: 'medkit', amount: 1 }, { kind: 'core', amount: 1 }, { kind: 'credits', amount: 80 }] });
  kit.sign({ text: 'DUTY OFFICER\nSIGN OUT ALL EQUIPMENT', pos: [50.02, L + 2.0, -76.2], facing: 'e', style: 'plate', height: 0.3, width: 1.1 });
  lamp(kit, [56, CEIL_Y, -77], { intensity: 26, redIntensity: 28 });
  kit.anchor('m5.access', [56, L, -76], 180);
  kit.cover([53.2, L, -75.2]); kit.cover([58.8, L, -75.2]);
}

// ---- canteen -----------------------------------------------------------------------------------------------------------
function canteen(kit) {
  const c = kit.core, F = kit.F;
  kit.room({ rect: [50, -71.25, 62, -62], height: GH, wall: OFFICE, floor: 'tiles_floor', ceil: 'ceiling_tiles', open: ['n', 'w'],
    doors: [{ side: 'e', at: 4.75, width: 1.3, height: 2.3 }], windows: [{ side: 's', at: 5.4, width: 5, height: 1.6, sill: 1.15 }] });
  const unit = c.mat(MAT.pale), top = c.mat(MAT.dark);
  c.box(unit, 55.4, L + 0.44, -62.62, 7.4, 0.88, 0.64, 0, F.NOBOTTOM); c.box(top, 55.4, L + 0.9, -62.64, 7.5, 0.04, 0.7, 0, F.ALL); c.colBox(55.4, L + 0.46, -62.62, 7.4, 0.92, 0.66, 0, 'metal');
  c.box(c.mat('chrome'), 54.2, L + 0.925, -62.6, 0.6, 0.012, 0.42, 0, F.NOBOTTOM);                                  // sink
  c.box(c.mat(MAT.steel), 60.4, L + 0.98, -62.7, 0.86, 1.96, 0.74, 0, F.NOBOTTOM); c.colBox(60.4, L + 0.98, -62.7, 0.86, 1.96, 0.74, 0, 'metal');    // fridge
  // vending machine: the brightest thing in the room
  c.box(top, 50.72, L + 1.0, -64.2, 0.8, 2.0, 1.0, 0, F.NOBOTTOM); c.colBox(50.72, L + 1.0, -64.2, 0.8, 2.0, 1.0, 0, 'metal');
  screen(kit, [51.13, L + 1.25, -64.2], [0.01, 1.2, 0.72], 0, 'white', 1.1);
  kit.sign({ text: 'COLD DRINKS', pos: [51.135, L + 1.9, -64.2], facing: 'e', style: 'led', height: 0.12, width: 0.7, zone: 'always' });
  kit.light({ kind: 'screen', pos: [51.6, L + 1.3, -64.2], always: true, fixture: false, color: 0xcfe8ff, intensity: 6, range: 5 });
  for (const [x, z] of [[54, -67.6], [58.4, -66.4]]) {
    kit.cylinder({ pos: [x, L, z], radius: 0.05, height: 0.72, mat: MAT.steel, segs: 6 }); kit.cylinder({ pos: [x, L + 0.72, z], radius: 0.6, height: 0.04, mat: MAT.pale, segs: 16, collide: false });
    c.colBox(x, L + 0.39, z, 1.0, 0.78, 1.0, 0, 'wood');
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + x; chair(kit, { pos: [x + Math.cos(a) * 0.95, L, z + Math.sin(a) * 0.95], rotY: 90 - (a * 180) / Math.PI }); }
  }
  kit.log({ id: 'control.canteen', pos: [54.1, L + 0.765, -67.5], facing: 20, title: 'Night shift, table by the window',
    text: 'To whoever has the morning shift. WARDEN asked me twice tonight to confirm the Friday demand figure for the Breakwater. I said the forecast team signed it off. It said: thank you, the figure is accepted. It is always polite. It just never asks whether a number makes sense. I am going home before the restart drill. There is soup in the fridge.' });
  kit.sign({ text: 'CANTEEN\nCLOSED FRIDAY NIGHT FOR THE RESTART DRILL', pos: [61.74, L + 1.9, -68.6], facing: 'w', style: 'info', height: 0.4, width: 1.5 });
  kit.prop('trash_can', { pos: [51, L, -70.4] });
  lamp(kit, [56, CEIL_Y, -66.5], { intensity: 26, redIntensity: 22 });
}

// ---- concourse: the spine of the block, with the core door ----------------------------------------------------------
function concourse(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.concourse', [62, -116, 67, -62], { ambience: 'hall', label: 'Concourse', y0: L - 0.5, y1: L + GH });
  kit.room({ rect: [62, -116, 67, -62], height: GH, wall: WALL, floor: false, ceil: false, open: ['w'],
    doors: [{ side: 's', at: 2.5, width: 2.7, height: 2.9 }, { side: 'e', at: 26, width: 3.4, height: 3.3, type: 'open' }] });
  kit.slab({ rect: [62, -116, 67, -62], y: L, thick: 0.15, mat: MAT.floor, holes: [STAIR_B], faces: F.PY, map: 'interior' });
  kit.slab({ rect: [62.01, -115.99, 66.99, -62.01], y: L + GH - 0.05, thick: 0.2, mat: 'ceiling_tiles', holes: [STAIR_A], faces: F.NY, map: false });
  // lining of the two stair openings (so the slab edges never show)
  const lin = c.mat(MAT.white);
  c.box(lin, 64.56, L + GH + 0.1, -105.35, 0.08, 0.6, 7.5, 0, F.PX | F.NX); c.box(lin, 65.68, L + GH + 0.1, -101.56, 2.15, 0.6, 0.08, 0, F.PZ | F.NZ);
  c.box(lin, 64.56, L - 0.3, -70.95, 0.08, 0.6, 8.14, 0, F.PX | F.NX);

  // dock door on the service yard: another of WARDEN's shutters
  kit.door({ id: 'control.dock', pos: [64.5, L, -62.125], facing: 's', width: 2.7, height: 2.9, type: 'rollup', look: 'steel', needs: 'story.helix_open' });
  kit.sign({ text: 'DOCK 1', pos: [64.5, L + 3.3, -61.98], facing: 's', style: 'plate', height: 0.3, width: 1.4 });
  kit.trigger({ id: 'm5.in.dock', box: [62.3, L - 0.5, -66.5, 66.7, L + 3.5, -62.4] });

  // stair A up to Operations, stair B down to the plant
  kit.stairs({ from: [65.68, L, -102], dir: 'n', width: 2.1, height: F1 - L, mat: MAT.floor, railing: 'left' });
  kit.stairs({ from: [65.68, B, -75], dir: 's', width: 2.1, height: L - B, mat: MAT.floor, railing: 'right' });
  kit.railing({ path: [[66.75, L, -75.08], [64.52, L, -75.08], [64.52, L, -66.9]], height: 1.05, style: 'panel', panelMat: 'glass' });
  kit.sign({ text: 'OPERATIONS  LEVEL 1', pos: [66.74, L + 2.4, -100.6], facing: 'w', style: 'plate', height: 0.2, width: 1.8 });
  kit.sign({ text: 'COOLING PLANT  CABLE VAULTS  LEVEL B', pos: [66.74, L + 2.4, -77.4], facing: 'w', style: 'plate', height: 0.2, width: 2.6 });

  // the core door: a blast door in a heavy portal, its keypad and three subsystem lamps
  const portal = c.mat(MAT.dark);
  for (const z of [-92.1, -87.9]) { c.box(portal, 66.6, L + 1.8, z, 0.34, 3.6, 0.5, 0, F.NOBOTTOM); c.colBox(66.6, L + 1.8, z, 0.34, 3.6, 0.5, 0, 'metal'); }
  c.box(portal, 66.6, L + 3.56, -90, 0.34, 0.5, 4.7, 0, F.ALL); c.box(c.mat('hazard_stripes'), 66.42, L + 3.56, -90, 0.012, 0.3, 3.4, 0, F.NX, 0.6);
  kit.door({ id: 'm5.coredoor', pos: [66.875, L, -90], facing: 'w', width: 3.4, height: 3.3, type: 'slide', look: 'steel', locked: true, prompt: 'Open the core door' });
  kit.terminal({ id: 'm5.coredoor', pos: [66.72, L + 1.4, -86.9], facing: 'w', mount: 'wall', label: 'CORE DOOR', puzzle: { type: 'keypad', from: ['m5.cooling', 'm5.routing', 'm5.access'] }, prompt: 'Enter the core door code' });
  kit.sign({ text: 'CORE HALL', pos: [66.41, L + 3.92, -90], facing: 'w', style: 'plate', height: 0.24, width: 1.9 });
  kit.sign({ text: 'COOLING   ROUTING   ACCESS', pos: [66.72, L + 2.02, -86.9], facing: 'w', style: 'plate', height: 0.1, width: 0.86 });
  doorLamps.length = 0;
  for (let k = 0; k < 3; k++) doorLamps.push(c.indicator([66.7, L + 2.2, -87.2 + k * 0.3], [0.03, 0.12, 0.2], 0, RED, 1.6));
  kit.light({ kind: 'emergency', pos: [66.3, L + 3.2, -93.6], zone: ZA, always: false, intensity: 30, range: 12 });
  kit.light({ kind: 'emergency', pos: [66.3, L + 3.2, -86.4], zone: ZA, always: false, intensity: 30, range: 12 });
  // vestibule through the gap to the drum
  kit.slab({ rect: [67, -91.75, 69.3, -88.25], y: L, thick: 0.15, mat: 'diamond_plate', faces: F.PY, map: false });
  kit.wall({ from: [67, -91.875], to: [69.3, -91.875], y0: L, height: 3.5, thick: 0.25, mat: MAT.shade, matBack: MAT.dark, map: false });
  kit.wall({ from: [69.3, -88.125], to: [67, -88.125], y0: L, height: 3.5, thick: 0.25, mat: MAT.shade, matBack: MAT.dark, map: false });
  kit.slab({ rect: [67, -92, 69.3, -88], y: L + 3.7, thick: 0.2, mat: MAT.dark, map: false });

  // dressing down the length of it
  for (const z of [-112, -98, -82, -70]) kit.light({ kind: 'interior', pos: [64.3, CEIL_Y, z], intensity: 26, range: 10 });
  for (const z of [-106, -74]) kit.light({ kind: 'emergency', pos: [63.2, CEIL_Y, z], zone: ZA, always: false, intensity: 24, range: 11 });
  benchSeat(kit, { pos: [62.7, L, -84], rotY: 90, w: 2.4 }); kit.prop('fire_extinguisher_01', { pos: [62.4, L, -96.4], collide: false }); kit.prop('security_camera_02', { pos: [66.5, L + 3.5, -95.2], rotY: 60, collide: false });
  kit.prop('hand_truck_01', { pos: [62.9, L, -63.6], rotY: 30 }); kit.prop('crate', { pos: [63, L, -65.4], rotY: 8 }); kit.prop('pallet', { pos: [63.1, L, -67.6], rotY: 2 }); kit.prop('cardboard_box', { pos: [63.1, L + 0.15, -67.6], rotY: 40 });
  glow(kit, ZA, RED, (em) => c.box(em, 64.4, L + 0.012, -90, 0.08, 0.006, 3.2, 0, F.NOBOTTOM));
  kit.box({ size: [0.1, 0.008, 44], pos: [63.4, L, -88], mat: { name: 'concrete', color: '#cfd4d8' }, collide: false, faces: F.PY });
  for (const p of [[63, L, -95], [63, L, -85], [63, L, -103], [63, L, -78], [63.4, L, -66]]) kit.cover(p);
  kit.anchor('m5.coredoor', [64.4, L, -90], -90);
  kit.anchor('m5.concourse.n', [63.6, L, -108], 0);
  kit.anchor('m5.concourse.s', [63.6, L, -72], 180);
}
/** Indicator indices of the three subsystem lamps by the core door (cooling, routing, access). */
export const doorLamps = [];

// ---- operations floor (level 1): terminal m5.routing, the video wall, the gallery door ------------------------------
function ops(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.ops', [42, -100, 67, -80], { ambience: 'interior', label: 'Operations Floor', y0: F1 - 0.4, y1: F1 + F1H });
  kit.room({ rect: [42, -100, 67, -80], y0: F1, height: F1H, wall: { out: MAT.white, in: MAT.shade, thick: 0.25 }, floor: { name: 'carpet', color: '#3c434c' }, ceil: 'ceiling_tiles',
    doors: [{ side: 'n', at: 18, width: 1.4, height: 2.3 }, { side: 'e', at: 5.6, width: 1.0, height: 2.2, id: 'control.gallery', locked: true }],
    windows: [{ side: 'w', at: 10, width: 16, height: 1.5, sill: 1.2 }, { side: 'e', at: 8.6, width: 3.6, height: 2.5, sill: 0.35 }, { side: 'e', at: 12.6, width: 3.6, height: 2.5, sill: 0.35 }] });
  kit.sign({ text: 'OBSERVATION GALLERY\nSEALED BY WARDEN', pos: [66.74, F1 + 2.5, -94.4], facing: 'w', style: 'danger', height: 0.3, width: 1.1 });

  // the video wall on the north side
  const fr = c.mat(MAT.dark);
  c.box(fr, 51, F1 + 1.95, -99.66, 13.2, 2.7, 0.16, 0, F.ALL);
  videoWall.length = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) videoWall.push(c.indicator([45.6 + i * 2.16, F1 + 1.3 + j * 1.28, -99.57], [2.06, 1.2, 0.012], 0, 0x2a0606, 1));
  const txt = (zone, color, lines) => lines.forEach(([text, x, y, h, w]) => kit.sign({ text, pos: [x, F1 + y, -99.555], facing: 's', style: 'led', color, bg: 'rgba(0,0,0,0)', height: h, width: w, zone, light: false }));
  txt(ZA, '#ff4b38', [['WARDEN   GRID DEFENCE ACTIVE', 48.9, 2.75, 0.34, 6.0], ['THREAT LEVEL: CRITICAL', 48.9, 2.2, 0.5, 6.0], ['DEMAND 41,300 MW   SUPPLY 4,130 MW', 48.9, 1.55, 0.3, 6.0], ['CAUSE: HOSTILE LOAD   RESPONSE: PROTECT GRID', 48.9, 1.05, 0.22, 6.0],
    ['DISTRICT RESTART', 55.3, 2.6, 0.3, 3.6], ['00:00', 55.3, 1.85, 0.9, 3.6], ['ALL UNITS: HOLD THE CORE', 55.3, 1.05, 0.22, 3.6]]);
  txt('control', '#ffe2bd', [['WARDEN   GRID NORMAL', 48.9, 2.75, 0.34, 6.0], ['THREAT LEVEL: NONE', 48.9, 2.2, 0.5, 6.0], ['DEMAND 4,130 MW   SUPPLY 4,130 MW', 48.9, 1.55, 0.3, 6.0], ['DEMAND TABLE CORRECTED BY OPERATOR', 48.9, 1.05, 0.22, 6.0],
    ['ALL UNITS', 55.3, 2.6, 0.3, 3.6], ['STANDING DOWN', 55.3, 1.85, 0.5, 3.6], ['THANK YOU FOR THE CORRECTION', 55.3, 1.05, 0.22, 3.6]]);
  kit.light({ kind: 'screen', pos: [51, F1 + 2, -98.2], zone: ZA, always: false, fixture: false, color: RED, intensity: 26, range: 12, pool: false, glow: false });
  kit.light({ kind: 'screen', pos: [51, F1 + 2, -98.2], fixture: false, color: WARM, intensity: 20, range: 12, pool: false, glow: false });

  // three rows of consoles facing the wall, the supervisor's desk on a step behind them
  for (const z of [-95.4, -92.2, -89.0]) for (const x of [45.4, 49.2, 53.0, 56.8]) consoleDesk(kit, { pos: [x, F1, z], w: 3.2, chair: !(x === 53.0 && z === -92.2), chairYaw: (x * 7 + z * 3) % 40 - 20, kind: x === 49.2 ? 'amber' : 'cyan' });
  kit.box({ size: [8, 0.25, 3.2], pos: [51, F1, -82.4], mat: MAT.dark });
  desk(kit, { pos: [51, F1 + 0.25, -83.2], rotY: 0, w: 2.6, monitors: 3, top: MAT.wood });
  kit.sign({ text: 'SHIFT SUPERVISOR  DR. I. VENN', pos: [51, F1 + 0.14, -84.01], facing: 'n', style: 'plate', height: 0.1, width: 1.2 });
  kit.terminal({ id: 'm5.routing', pos: [60.4, F1, -97], facing: 's', label: 'BUS ROUTING', puzzle: { type: 'fraction-route', showResult: true, lines: ['Core hall', 'Cooling pumps', 'Street lamps', 'Operations'] }, prompt: 'Route the bus power' });
  cabinet(kit, { pos: [43.1, F1, -81.2], rotY: 90 }); cabinet(kit, { pos: [43.1, F1, -82.1], rotY: 90 }); cabinet(kit, { pos: [43.1, F1, -83.0], rotY: 90 });
  kit.prop('potted_plant_01', { pos: [65.6, F1, -81.2] }); kit.prop('fire_extinguisher_01', { pos: [58.6, F1, -99.4], collide: false });
  for (const x of [46.5, 55.5, 63]) for (const z of [-94, -85]) lamp(kit, [x, CEIL1_Y, z], { intensity: 24, range: 10, red: (x === 46.5 && z === -85) || (x === 55.5 && z === -94) || (x === 63 && z === -85), redIntensity: 30 });
  for (const p of [[47.3, F1, -93.6], [55, F1, -93.6], [47.3, F1, -87], [55, F1, -87], [60, F1, -90], [62, F1, -84]]) kit.cover(p);
  kit.anchor('m5.ops', [60.4, F1, -95.6], 0);
  kit.anchor('m5.ops.glass', [64.6, F1, -90], -90);
}
/** Indicator indices of the video wall panels. */
export const videoWall = [];

// ---- level 1 landing at the head of stair A ------------------------------------------------------------------------
function landing(kit) {
  const c = kit.core, F = kit.F;
  kit.room({ rect: [56, -116, 67, -99.75], y0: F1, height: F1H, wall: { out: MAT.white, in: MAT.white, thick: 0.25 }, floor: false, ceil: 'ceiling_tiles', open: ['s'] });
  kit.slab({ rect: [56, -116, 67, -99.75], y: F1, thick: 0.15, mat: MAT.floor, holes: [STAIR_A], faces: F.PY, map: false });
  kit.railing({ path: [[66.75, F1, -101.52], [64.5, F1, -101.52], [64.5, F1, -109.0]], height: 1.05, style: 'panel', panelMat: 'glass' });
  kit.sign({ text: 'LEVEL 1\nOPERATIONS FLOOR', pos: [60, F1 + 2.72, -99.99], facing: 'n', style: 'plate', height: 0.34, width: 1.6 });
  kit.sign({ text: 'DATA HALL\nSEALED DURING LOCKDOWN', pos: [56.26, F1 + 1.7, -108], facing: 'e', style: 'danger', height: 0.4, width: 1.4 });
  c.box(c.mat(MAT.dark), 56.27, F1 + 1.1, -108, 0.04, 2.2, 1.3, 0, F.ALL);
  benchSeat(kit, { pos: [59.5, F1, -115.1], w: 2.6 }); kit.prop('potted_plant_01', { pos: [57, F1, -115] });
  cabinet(kit, { pos: [62.6, F1, -115.3], w: 0.9, h: 1.9, d: 0.7, mat: MAT.pale, leds: 3 });
  lamp(kit, [60, CEIL1_Y, -107], { intensity: 24, redIntensity: 26 }); lamp(kit, [60, CEIL1_Y, -113], { intensity: 20, red: false });
  kit.cover([58, F1, -111]); kit.cover([62, F1, -113.4]);
  kit.anchor('m5.landing', [61, F1, -111], 180);
  void planter; void AMBER; void CYAN;
}
