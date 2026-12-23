// Helix Control, level B: the cooling plant (terminal m5.cooling), the cable vaults, the pump gallery that joins them
// and the service corridor out to Conduit 7 (the doorway on the plane x = 9, z = -90). Stair B comes down from the
// concourse into the stair hall on the east side.
import { B, MAT, ZA, RED, AMBER, glow, lamp, screen, cabinet } from './shared.js';
import { STAIR_B } from './block.js';

const H = 4.62, CEIL = B + H - 0.05;
const WALL = { out: MAT.shade, in: { name: 'concrete_panel', color: '#c3cbd0' }, thick: 0.25 };
const BLUE = { name: 'metal_painted', color: '#3f7286' }, ORANGE = { name: 'metal_painted', color: '#b0592a' }, GREY = { name: 'metal_painted', color: '#7d868c' };
const HALL = [61.75, -84.25, 67, -62], PLANT = [44, -84.25, 62, -62], GALLERY = [44, -96, 67, -84], VAULT = [44, -116, 67, -95.75], LINK = [9, -91.75, 44, -88.25];

export function buildBasement(kit, G) {
  stairHall(kit);
  gallery(kit);
  plant(kit);
  vaults(kit);
  link(kit, G);
}

// ---- stair hall ------------------------------------------------------------------------------------------------------
function stairHall(kit) {
  kit.zone('control.stairhall', HALL, { ambience: 'interior', label: 'Level B', y0: B - 0.5, y1: -0.3 });
  kit.room({ rect: HALL, y0: B, height: H, wall: WALL, floor: MAT.floor, ceil: false, open: ['n', 'w'] });
  kit.slab({ rect: [HALL[0] + 0.01, HALL[1] + 0.01, HALL[2] - 0.01, HALL[3] - 0.01], y: CEIL, thick: 0.2, mat: MAT.shade, holes: [STAIR_B], faces: kit.F.NY, map: false });
  kit.sign({ text: 'LEVEL B\nCOOLING PLANT  ←\nCABLE VAULTS  ↑\nCONDUIT 7  ↑', pos: [66.74, B + 2.0, -79], facing: 'w', style: 'info', height: 0.8, width: 1.7 });
  lamp(kit, [64.2, CEIL - 0.25, -79], { intensity: 34, redIntensity: 46, redRange: 13, standbyIntensity: 36 });
  kit.light({ kind: 'emergency', pos: [62.6, CEIL - 0.3, -68], zone: ZA, always: false, intensity: 40, range: 13, flicker: 'none' });
  cabinet(kit, { pos: [62.6, B, -63], rotY: 180, w: 1.2, h: 2.0, d: 0.7 });
  kit.prop('barrel', { pos: [63.0, B, -65.2] }); kit.prop('crate', { pos: [62.9, B, -66.6], rotY: 12 });
  kit.decal('stain', { pos: [64, B + 0.01, -81], size: 2.4 });
  kit.cover([62.8, B, -67.8]); kit.anchor('m5.stairhall', [64.2, B, -80], 180);
}

// ---- pump gallery: the cross hall everything opens off ------------------------------------------------------------------
function gallery(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.pumps', GALLERY, { ambience: 'interior', label: 'Pump Gallery', y0: B - 0.5, y1: -0.3 });
  kit.room({ rect: GALLERY, y0: B, height: H, wall: WALL, floor: MAT.floor, ceil: MAT.shade,
    doors: [{ side: 'w', at: 6, width: 3.0, height: 3.0, type: 'open' }, { side: 's', at: 9, width: 4.6, height: 3.4, type: 'open' }, { side: 's', at: 20.3, width: 3.4, height: 3.2, type: 'open' },
      { side: 'n', at: 4, width: 2.2, height: 2.6, type: 'open' }, { side: 'n', at: 19, width: 2.2, height: 2.6, type: 'open' }] });
  // the main headers run the length of the hall under the ceiling, colour coded
  for (const [z, y, r, m] of [[-94.7, B + 3.7, 0.28, BLUE], [-93.9, B + 3.75, 0.2, ORANGE], [-85.3, B + 3.7, 0.24, GREY]]) kit.pipe({ path: [[44.3, y, z], [66.7, y, z]], radius: r, mat: m, segs: 12, collide: false });
  for (let x = 46.5; x < 66; x += 4) c.box(c.mat(MAT.dark), x, B + 3.36, -94.3, 0.12, 0.1, 1.7, 0, F.ALL);
  // four pump sets in a row along the north wall
  for (const x of [51.4, 54.8, 58.2]) kit.at({ pos: [x, B, -93.9] }, () => {
    c.box(c.mat(MAT.dark), 0, 0.12, 0, 2.2, 0.24, 1.3, 0, F.NOBOTTOM); c.cyl(c.mat(GREY), [-0.9, 0.7, 0], [0.2, 0.7, 0], 0.36, 0.36, { segs: 14 }); c.cyl(c.mat(BLUE), [0.35, 0.7, 0], [0.8, 0.7, 0], 0.46, 0.46, { segs: 14 });
    c.cyl(c.mat(BLUE), [0.58, 0.95, 0], [0.58, 3.5, 0], 0.15, 0.15, { segs: 10, caps: 0 }); c.cyl(c.mat(BLUE), [0.58, 3.5, 0], [0.58, 3.6, -0.7], 0.15, 0.15, { segs: 10 }); c.cyl(c.mat(MAT.red), [0.58, 1.8, 0.2], [0.58, 1.8, 0.28], 0.2, 0.2, { segs: 12 });
    screen(kit, [-0.4, 1.12, 0.1], [0.3, 0.12, 0.1], 0, 'green', 1.2); c.colBox(0, 0.62, 0, 2.2, 1.24, 1.3, 0, 'metal');
  });
  kit.sign({ text: 'CABLE VAULTS', pos: [48, B + 2.95, -95.72], facing: 's', style: 'plate', height: 0.2, width: 1.5 }); kit.sign({ text: 'CABLE VAULTS', pos: [63, B + 2.95, -95.72], facing: 's', style: 'plate', height: 0.2, width: 1.5 });
  kit.sign({ text: 'COOLING PLANT', pos: [53, B + 3.75, -84.28], facing: 'n', style: 'plate', height: 0.26, width: 2.2 }); kit.sign({ text: 'STAIRS  LEVEL G', pos: [64.3, B + 3.5, -84.28], facing: 'n', style: 'info', height: 0.24, width: 1.8 });
  kit.sign({ text: 'CONDUIT 7\nSERVICE LINK 7-A', pos: [44.28, B + 3.35, -90], facing: 'e', style: 'plate', height: 0.36, width: 1.7 });
  // painted route on the floor: orange to the plant, white to the stairs
  glow(kit, ZA, RED, (em) => { for (const x of [47, 51, 55, 59]) c.box(em, x, B + 0.012, -89.9, 1.2, 0.006, 0.08, 0, F.NOBOTTOM); });
  kit.box({ size: [21, 0.008, 0.12], pos: [55, B, -87.2], mat: { name: 'concrete', color: '#b9682f' }, collide: false, faces: F.PY });
  for (const x of [49, 60]) lamp(kit, [x, CEIL - 0.25, -89.8], { intensity: 30, range: 12, redIntensity: 38, redRange: 12 });
  kit.puddle({ pos: [56, B, -91.6], size: [2.8, 1.6] }); kit.puddle({ pos: [47.4, B, -87.2], size: [1.8, 1.2] }); kit.decal('leak', { pos: [52, B + 2.4, -95.72], normal: [0, 0, 1], size: [1, 2.4], opacity: 0.8 });
  kit.emitter({ kind: 'drip', pos: [56, B + 3.6, -91.6] });
  kit.prop('crate', { pos: [45.2, B, -95], rotY: 6 }); kit.prop('barrel', { pos: [46.2, B, -95.1] });
  for (const p of [[49.8, B, -92.6], [53.1, B, -92.4], [56.5, B, -92.4], [60, B, -92.8], [46.2, B, -86.2]]) kit.cover(p);
  kit.anchor('m5.pumps', [47, B, -90], -90);
}

// ---- cooling plant: three chillers, the terminal between them and the tank wall -------------------------------------------
function plant(kit) {
  const c = kit.core, F = kit.F;
  kit.zone('control.plant', PLANT, { ambience: 'interior', label: 'Cooling Plant', y0: B - 0.5, y1: -0.3 });
  kit.room({ rect: PLANT, y0: B, height: H, wall: WALL, floor: MAT.floor, ceil: MAT.shade, open: ['n'], doors: [{ side: 'e', at: 11, width: 3.4, height: 3.2, type: 'open' }] });
  // chillers: big horizontal drums on saddles, blue in, orange out
  for (const [x, z] of [[48.2, -78.4], [48.2, -73.2], [48.2, -68]]) kit.at({ pos: [x, B, z] }, () => {
    const shell = c.mat(MAT.pale), dark = c.mat(MAT.dark), blue = c.mat(BLUE), orange = c.mat(ORANGE);
    c.cyl(shell, [-2.4, 1.35, 0], [2.1, 1.35, 0], 0.95, 0.95, { segs: 24 }); for (const px of [-2.42, -1.2, 0.8, 2.08]) c.cyl(dark, [px - 0.05, 1.35, 0], [px + 0.05, 1.35, 0], 1.02, 1.02, { segs: 24 });
    for (const px of [-1.6, 1.3]) c.box(dark, px, 0.25, 0, 0.4, 0.5, 1.5, 0, F.NOBOTTOM);
    c.cyl(dark, [2.12, 1.35, 0], [2.3, 1.35, 0], 0.7, 0.62, { segs: 18 }); c.cyl(blue, [-1.7, 2.2, 0], [-1.7, H - 0.9, 0], 0.17, 0.17, { segs: 10, caps: 0 }); c.cyl(orange, [0.3, 2.2, 0], [0.3, H - 0.6, 0], 0.17, 0.17, { segs: 10, caps: 0 });
    c.box(dark, 1.4, 2.45, 0, 1.0, 0.5, 0.7, 0, F.ALL); screen(kit, [1.4, 2.48, 0.36], [0.7, 0.26, 0.01], 0, 'cyan', 1.0); screen(kit, [2.33, 1.35, 0], [0.01, 0.3, 0.3], 0, 'green', 1.3);
    c.colBox(-0.1, 1.2, 0, 4.7, 2.4, 2.0, 0, 'metal');
  });
  kit.pipe({ path: [[46.5, B + H - 0.9, -62.6], [46.5, B + H - 0.9, -84.2]], radius: 0.22, mat: BLUE, segs: 12, collide: false }); kit.pipe({ path: [[48.5, B + H - 0.6, -62.6], [48.5, B + H - 0.6, -84.2]], radius: 0.22, mat: ORANGE, segs: 12, collide: false });
  // buffer tanks along the south wall
  for (const [x, m] of [[53.4, MAT.pale], [56.2, MAT.pale], [59, MAT.pale]]) { kit.cylinder({ pos: [x, B, -63.8], radius: 1.1, height: 3.3, mat: m, segs: 24 }); kit.cylinder({ pos: [x, B + 3.3, -63.8], radius: 1.1, radiusTop: 0.5, height: 0.3, mat: m, segs: 24, collide: false }); kit.cylinder({ pos: [x, B + 1.5, -63.8], radius: 1.115, height: 0.3, mat: m === MAT.pale ? BLUE : ORANGE, segs: 24, collide: false }); }
  kit.sign({ text: 'BUFFER TANKS\n4 °C  DO NOT DRAIN DURING RESTART', pos: [56.2, B + 2.4, -62.68], facing: 'n', style: 'warning', height: 0.4, width: 1.8 });
  // the control island: the terminal, a status panel behind it and floor grating all round
  c.box(c.mat('metal_grate'), 55.4, B + 0.014, -73.6, 5.6, 0.006, 6.4, 0, F.PY);
  c.box(c.mat(MAT.dark), 55.4, B + 1.25, -72.0, 4.2, 2.5, 0.4, 0, F.NOBOTTOM); c.colBox(55.4, B + 1.25, -72.0, 4.2, 2.5, 0.4, 0, 'metal');
  for (const x of [54.1, 55.4, 56.7]) screen(kit, [x, B + 1.85, -72.21], [1.14, 0.7, 0.01], 0, x === 55.4 ? 'amber' : 'cyan', 0.9);
  for (let k = 0; k < 6; k++) { const x = 53.9 + k * 0.6; c.cyl(c.mat(MAT.pale), [x, B + 2.72, -72.0], [x, B + 2.72, -72.25], 0.16, 0.16, { segs: 12 }); }
  kit.terminal({ id: 'm5.cooling', pos: [55.4, B, -73.4], facing: 'n', label: 'COOLANT MIX', puzzle: { type: 'flow-ratio', showResult: true }, prompt: 'Balance the coolant flow' });
  kit.sign({ text: 'KEEP THE RATIO. KEEP THE CORE.', pos: [55.4, B + 3.2, -72.3], facing: 'n', style: 'plate', height: 0.18, width: 2.2 });
  kit.box({ size: [4.2, 0.2, 0.4], pos: [55.4, B + 3.0, -72.0], mat: MAT.dark, collide: false }); for (const x of [53.5, 57.3]) kit.box({ size: [0.12, H - 2.5, 0.12], pos: [x, B + 2.5, -72.0], mat: MAT.dark, collide: false });
  kit.light({ kind: 'screen', pos: [55.4, B + 1.9, -74.4], always: true, fixture: false, color: AMBER, intensity: 9, range: 7, priority: 2 });
  cabinet(kit, { pos: [60.9, B, -82.2], rotY: 90 }); cabinet(kit, { pos: [60.9, B, -81.3], rotY: 90 }); cabinet(kit, { pos: [60.9, B, -80.4], rotY: 90 });
  kit.prop('barrel', { pos: [44.9, B, -63.2] }); kit.prop('barrel', { pos: [45.6, B, -63.6] });
  kit.puddle({ pos: [52.2, B, -79.4], size: [2.4, 2.0] }); kit.puddle({ pos: [51.8, B, -70.6], size: [1.6, 1.4] }); kit.decal('stain', { pos: [58, B + 0.01, -78], size: 2.6 });
  kit.emitter({ kind: 'drip', pos: [51.8, B + 3.7, -70.6] });
  lamp(kit, [54.5, CEIL - 0.25, -79], { intensity: 32, range: 12, redIntensity: 38, redRange: 13 }); lamp(kit, [54.5, CEIL - 0.25, -67.6], { intensity: 32, range: 12, redIntensity: 34, redRange: 12 });
  kit.pickup('cell', { id: 'control.plant.cells', pos: [60.8, B, -71.5], amount: 30 }); kit.pickup('medkit', { id: 'control.plant.medkit', pos: [46, B, -65.4], amount: 1 });
  for (const p of [[51.4, B, -78.4], [51.4, B, -73.2], [53, B, -71], [58, B, -71], [57.6, B, -65.6], [60, B, -82.6]]) kit.cover(p);
  kit.anchor('m5.cooling', [55.4, B, -75.2], 180); kit.anchor('m5.plant.in', [53, B, -83], 180);
}

// ---- cable vaults: racks and trays, narrow and dark, with two ways in -----------------------------------------------------
function vaults(kit) {
  const c = kit.core, F = kit.F, rack = c.mat(MAT.dark), steel = c.mat(MAT.steel);
  kit.zone('control.vaults', VAULT, { ambience: 'interior', label: 'Cable Vaults', y0: B - 0.5, y1: -0.3 });
  kit.room({ rect: VAULT, y0: B, height: H, wall: WALL, floor: { name: 'concrete_floor', color: '#8a8f92' }, ceil: MAT.shade, open: ['s'] });
  const cols = ['#23272b', '#8a3b24', '#2f5f6d', '#23272b', '#8f7a2c'];
  for (const x of [48.6, 52.6, 56.6, 60.6]) {
    const z0 = -113.4, z1 = -99.4, zm = (z0 + z1) / 2, len = z1 - z0;
    for (let z = z0; z <= z1 + 0.01; z += 2.8) for (const s of [-0.38, 0.38]) c.box(rack, x + s, B + 1.6, z, 0.07, 3.2, 0.07, 0, F.SIDES);
    for (const [k, y] of [0.5, 1.15, 1.8, 2.45, 3.05].entries()) {
      c.box(steel, x, B + y, zm, 0.8, 0.04, len, 0, F.ALL);
      for (const [j, dx] of [-0.25, -0.05, 0.16].entries()) c.box(c.mat({ name: 'metal_painted', color: cols[(k + j) % 5] }), x + dx, B + y + 0.07 + (j % 2) * 0.012, zm, 0.15, 0.1, len - 0.1, 0, F.PY | F.PX | F.NX);
    }
    c.colBox(x, B + 1.6, zm, 0.86, 3.2, len, 0, 'metal');
    screen(kit, [x, B + 2.1, z1 + 0.06], [0.3, 0.1, 0.03], 0, 'green', 1.4); kit.sign({ text: `BUS ${'ABCD'[(x - 48.6) / 4]}`, pos: [x, B + 2.5, z1 + 0.05], facing: 's', style: 'plate', height: 0.22, width: 0.6 });
  }
  for (const z of [-114.6, -98]) kit.pipe({ path: [[44.3, B + 3.8, z], [66.7, B + 3.8, z]], radius: 0.14, mat: GREY, segs: 8, collide: false });
  for (const [z, x] of [[-110, 66.2], [-107, 66.2], [-104, 66.2]]) cabinet(kit, { pos: [x, B, z], rotY: 90, w: 2.2, h: 2.4, d: 0.8, leds: 6 });
  // someone's camp behind the last rack: a sleeping mat, a lamp, a kit
  kit.box({ size: [0.75, 0.07, 1.9], pos: [45.2, B, -113.6], rotY: 4, mat: { name: 'fabric', color: '#47535f' }, collide: false }); kit.prop('cardboard_box', { standIn: true, pos: [45, B, -111.8], rotY: 14 });
  kit.light({ kind: 'post', pos: [46.2, B + 0.5, -113.6], always: true, fixture: false, color: 0xffc98a, intensity: 14, range: 7, pool: 2.0, flicker: 'buzz' });
  kit.pickup('medkit', { id: 'control.vault.medkit', pos: [46.1, B, -113], amount: 1 }); kit.pickup('cell', { id: 'control.vault.cells', pos: [64.4, B, -114.4], amount: 30 }); kit.pickup('core', { id: 'control.vault.core', pos: [54.6, B, -114.6], amount: 1 });
  lamp(kit, [50.6, CEIL - 0.25, -106.4], { intensity: 34, redIntensity: 40, standbyIntensity: 34 }); lamp(kit, [63.6, CEIL - 0.25, -101], { intensity: 34, redIntensity: 40, standbyIntensity: 34 }); lamp(kit, [58.6, CEIL - 0.25, -112], { intensity: 30, redIntensity: 34, standbyIntensity: 34 });
  kit.emitter({ kind: 'sparks', pos: [65.6, B + 2.6, -112.4] });
  for (const p of [[48.6, B, -98.4], [56.6, B, -98.4], [60.6, B, -114.4], [52.6, B, -114.4]]) kit.cover(p);
  kit.anchor('m5.vault', [54.6, B, -106], 0);
}

// ---- the link to Conduit 7 -----------------------------------------------------------------------------------------------------
function link(kit, G) {
  const c = kit.core, F = kit.F, [x0, z0, x1, z1] = LINK, h = 3.1;
  kit.zone('control.link', LINK, { ambience: 'underground', label: 'Service Link 7-A', y0: B - 0.5, y1: -1.0 });
  kit.slab({ rect: LINK, y: B, thick: 0.3, mat: MAT.floor, faces: F.PY, map: false }); kit.slab({ rect: LINK, y: B + h + 0.2, thick: 0.2, mat: MAT.shade, faces: F.NY, map: false });
  const w = { y0: B, height: h, thick: 0.25, mat: MAT.shade, matBack: WALL.in, map: false };
  kit.wall({ from: [x0, z0 + 0.125], to: [x1, z0 + 0.125], ...w }); kit.wall({ from: [x1, z1 - 0.125], to: [x0, z1 - 0.125], ...w });
  // cable trays and two pipes down the length of it, ribs every four metres
  for (const s of [-1, 1]) { c.box(c.mat(MAT.steel), 26.5, B + 2.5, -90 + s * 1.28, 35, 0.04, 0.4, 0, F.ALL); for (const [k, col] of ['#23272b', '#8a3b24', '#2f5f6d'].entries()) c.box(c.mat({ name: 'metal_painted', color: col }), 26.5, B + 2.57, -90 + s * (1.16 + k * 0.11), 35, 0.09, 0.09, 0, F.PY | F.PZ | F.NZ); }
  kit.pipe({ path: [[9.2, B + 0.6, -91.3], [43.8, B + 0.6, -91.3]], radius: 0.1, mat: BLUE, segs: 8, collide: false }); kit.pipe({ path: [[9.2, B + 0.9, -91.33], [43.8, B + 0.9, -91.33]], radius: 0.06, mat: ORANGE, segs: 8, collide: false });
  for (let x = 12; x < 44; x += 4) { for (const s of [-1, 1]) c.box(c.mat(MAT.dark), x, B + h / 2, -90 + s * 1.46, 0.16, h, 0.1, 0, F.SIDES); c.box(c.mat(MAT.dark), x, B + h - 0.03, -90, 0.16, 0.06, 3.0, 0, F.SIDES | F.NY); }
  for (const x of [14, 22, 30, 38]) kit.light({ kind: 'emergency', pos: [x, B + 2.86, -90], zone: ZA, always: false, intensity: 34, range: 12, pool: 2.4, flicker: 'none' });
  for (const x of [18, 26, 34]) kit.light({ kind: 'interior', pos: [x, B + 2.8, -90], zone: ZA, fixture: false, color: 0x9cc4e0, intensity: 10, range: 10, pool: 2, glow: false });
  for (const x of [14, 22, 30, 38]) { kit.light({ kind: 'interior', pos: [x + 1, B + 2.96, -90], intensity: 3, range: 2, pool: false }); kit.light({ kind: 'interior', pos: [x + 1, B + 1.9, -90], fixture: false, glow: false, color: 0xffecd2, intensity: 24, range: 12, pool: 2.4, priority: 1 }); }
  kit.sign({ text: 'HELIX CONTROL  LEVEL B  →', pos: [14, B + 1.7, -88.52], facing: 'n', style: 'stencil', height: 0.2, width: 2.8, color: '#d9d2bd' }); kit.sign({ text: '←  CONDUIT 7', pos: [38, B + 1.7, -88.52], facing: 'n', style: 'stencil', height: 0.2, width: 1.8, color: '#d9d2bd' });
  kit.puddle({ pos: [20.6, B, -90.4], size: [2.2, 1.2] }); kit.puddle({ pos: [33, B, -89.6], size: [1.6, 1.0] });
  // the doorway frame on x = 9; a bulkhead while the tunnels are not on disk
  for (const z of [-91.62, -88.38]) c.box(c.mat(MAT.dark), 9.16, B + 1.55, z, 0.32, 3.1, 0.24, 0, F.ALL); c.box(c.mat(MAT.dark), 9.16, B + 3.06, -90, 0.32, 0.14, 3.48, 0, F.ALL);
  if (!G.world?.hasSector?.('underground')) {
    kit.box({ size: [0.24, 3.1, 3.4], pos: [9.14, B, -90], mat: MAT.steel }); kit.box({ size: [0.04, 2.5, 2.2], pos: [9.3, B + 0.1, -90], mat: MAT.dark, collide: false });
    kit.sign({ text: 'CONDUIT 7\nSEALED FOR MAINTENANCE', pos: [9.34, B + 1.6, -90], facing: 'e', style: 'warning', height: 0.5, width: 1.7 });
  }
  kit.trigger({ id: 'm5.in.conduit', box: [12, B - 0.5, -91.6, 43, B + 3, -88.4] });
  kit.cover([25.4, B, -89]); kit.anchor('m5.link', [30, B, -90], -90);
}
