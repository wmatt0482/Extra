// Kessler Parking: the dressing of the three covered decks and the paint on the roof. Bays, arrows, column bands,
// tubes, pipes, signs, cars and what people left behind. Each deck has its own idea: Level 1 is the jam at the
// exit, Level 2 the residents' charging deck where one car still has its headlights on, Level 3 is shut for repairs.
import { X0, X1, Z0, Z1, T, SLAB, F2F, Y, ROOF, COL_Z, LEVEL_NAME, GALV, STEEL, PAINT_WHITE, PAINT_YELLOW, arrow, hatch, tube, bulkhead, exitSign, paintPoly } from './layout.js';
import { trolley, trolleyRow, kerbStop, hung, charger, mirror, firePoint, columnBand, bucket, gasBottle, leaningLadder, sheetedCar, suitcase, toolChest, workLight } from './fittings.js';

const IN = [X0 + T, Z0 + T, X1 - T, Z1 - T], zBays = (n, z0 = -18.75) => Array.from({ length: n + 1 }, (_, i) => z0 + i * 2.5);
/** Bay lines (x) of the north row and, up to the lift shaft, of the south row: they follow the columns. */
const NX = [9.45, 13.75, 16.42, 19.08, 21.75, 24.1, 26.45, 29.15, 31.85, 34.55, 36.9, 39.25, 41.92, 44.58, 47.25, 51.55];

/** Paint for deck k: bay lines, kerb stops, hatched corners, arrows. `skip` holds bay keys such as 'w3' with no stop or line. */
function paintDeck(kit, k, { skip = [], stops = true } = {}) {
  const y = Y[k], w = 0.1, line = (from, to, c = PAINT_WHITE) => kit.roadLine({ from, to, width: w, color: c, y }), off = new Set(skip);
  const z = zBays(15), rows = [['w', IN[0], 14.5, 9.85], ['e', 46.5, IN[2], 51.15], ['mw', 21.5, 26.4, 26.0], ['me', 34.6, 39.5, 35.0]];
  for (const [id, xa, xb, xs] of rows) {
    if (id[0] === 'm' && k === 3) { /* the roof keeps its guard walls clear of stops but still has the bays */ }
    for (let i = 0; i <= 15; i++) if (!(off.has(id + i) && off.has(id + (i - 1)))) line([xa, z[i]], [xb, z[i]]);
    for (let i = 0; i < 15; i++) if (!off.has(id + i) && stops) kerbStop(kit, xs, z[i] + 1.25, y, 'z');
  }
  for (const [id, za, zb, zs] of [['n', IN[1], -25.5, -30.2], ['s', 25.5, IN[3], 30.2]]) {
    for (let i = 1; i < NX.length - 1; i++) { if (id === 's' && NX[i] > 41.8) break; if (!(off.has(id + i) && off.has(id + (i - 1)))) line([NX[i], za], [NX[i], zb]); }
    for (let i = 1; i < 14; i++) { if (id === 's' && NX[i + 1] > 42) break; if (!off.has(id + i) && stops) kerbStop(kit, (NX[i] + NX[i + 1]) / 2, zs, y, 'x'); }
  }
  // no-parking corners where the aisles turn
  hatch(kit, [IN[0] + 0.1, -30.6, 13.6, -25.6], y); hatch(kit, [47.4, -30.6, IN[2] - 0.1, -25.6], y); hatch(kit, [IN[0] + 0.1, 25.6, 13.6, 30.6], y);
  for (const zz of [[-25.4, -18.85], [18.85, 25.4]]) { hatch(kit, [IN[0] + 0.1, zz[0], 14.4, zz[1]], y, { step: 1.3 }); if (zz[0] < 0) hatch(kit, [46.6, zz[0], IN[2] - 0.1, zz[1]], y, { step: 1.3 }); }
  // traffic runs clockwise: north up the west aisle would meet the ramp traffic, so it circles the other way
  for (const zz of [-13, 6]) { arrow(kit, 18, zz, y, 180); arrow(kit, 43, zz, y, 0); }
  arrow(kit, 36, -22.1, y, 90); arrow(kit, 24.5, -22.1, y, 90); arrow(kit, 24.5, 22.1, y, -90); arrow(kit, 38.5, 22.1, y, -90);
  if (k < 3) { arrow(kit, 30.5, 14.6, y, 0, 3.4, PAINT_YELLOW); kit.sign({ text: 'UP', pos: [30.5, y + 0.002, 17.3], facing: 'n', flat: true, style: 'stencil', height: 0.9, width: 1.6, color: PAINT_YELLOW }); }
  if (k > 0) arrow(kit, 30.5, -13.6, y, 0, 3.0);
  // walkway to the stairs
  hatch(kit, [44.4, 25.7, 48.0, 26.9], y, { step: 0.55, color: PAINT_WHITE, width: 0.2, border: false });
}

/** Pipes, conduits, tubes and signs under the soffit above deck k (0 to 2). */
function ceiling(kit, k) {
  const C = kit.core, F = kit.F, top = Y[k] + F2F - SLAB, red = { name: 'metal_painted', color: '#7e211a', roughness: 0.55 }, m = kit.mat(red), yp = top - 0.18;
  // sprinkler mains run through sleeves in the beams; branches and heads hang off them
  C.flags({ shadow: false }, () => {
    const run = (a, b, r = 0.045, mr = m) => C.cyl(mr, a, b, r, r, { segs: 7, caps: 0 });
    run([14.9, yp, -24.4], [14.9, yp, 24.2], 0.055); run([46.0, yp, -24.4], [46.0, yp, 23.6], 0.055); run([14.9, yp, -24.4], [46.0, yp, -24.4], 0.055); run([14.9, yp, 24.2], [41.6, yp, 24.2], 0.055);
    for (const z of [-15, -7.5, 0, 7.5, 15]) for (const [a, b] of [[11.4, 20.6], [40.4, 49.6]]) { run([a, yp, z + 1.9], [b, yp, z + 1.9], 0.028); C.flags({ detail: true }, () => { for (const x of [a, b]) { run([x, yp, z + 1.9], [x, yp - 0.12, z + 1.9], 0.016); C.cyl(kit.mat('chrome'), [x, yp - 0.12, z + 1.9], [x, yp - 0.135, z + 1.9], 0.045, 0.045, { segs: 8, caps: 3 }); } }); }
    const g = kit.mat(GALV); for (const x of [20.95, 21.08, 21.21]) run([x, top - 0.06, -25], [x, top - 0.06, 25], 0.022, g); for (const x of [40.0, 40.13]) run([x, top - 0.06, -25], [x, top - 0.06, 23], 0.022, g);
    // cast-iron downpipes on the outer columns, with the stain that always goes with them
    const iron = kit.mat({ name: 'metal_painted', color: '#23262a', roughness: 0.7 });
    for (const [x, z] of [[14.1, -11.25], [14.1, 11.25], [46.9, -3.75], [46.9, 18.75]]) { C.cyl(iron, [x, Y[k], z], [x, top, z], 0.06, 0.06, { segs: 8, caps: 0 }); for (const y of [0.5, 1.7]) C.cyl(iron, [x, Y[k] + y, z], [x, Y[k] + y + 0.08, z], 0.08, 0.08, { segs: 8, caps: 3 }); kit.decal('stain', { pos: [x + 0.1, Y[k], z + 0.3], size: 1.3, rot: x * 30, opacity: 0.7 }); }
  });
  // fluorescent battens between the beams. Two are failing on every deck and a few never come back
  const dead = [['w3', 'n0'], ['e1', 'n2'], ['w0', 'e3', 's1', 'n1']][k], bad = [{ w1: 'flicker', e2: 'buzz' }, { w2: 'flicker', s0: 'buzz' }, { e2: 'flicker', w4: 'flicker' }][k];
  [-15, -7.5, 0, 7.5, 15].forEach((z, i) => { for (const [id, x] of [['w', 18], ['e', 43]]) { tube(kit, [x, top, z], 'x', { length: 1.5, dead: dead.includes(id + i), flicker: bad[id + i] }); } });
  [24, 30.5, 37].forEach((x, i) => { for (const [id, z] of [['n', -22.4], ['s', 22.4]]) tube(kit, [x, top, z], 'z', { length: 1.5, dead: dead.includes(id + i), flicker: bad[id + i] }); });
  // battery lamps: the way out reads in the dark
  bulkhead(kit, [30.5, Y[k] + 2.3, Z0 + T], 's', { kind: 'exit', intensity: 6, range: 9 }); bulkhead(kit, [14.0, Y[k] + 2.2, 0 + 3.75], 'e', { kind: 'exit' }); bulkhead(kit, [39.5, Y[k] + 2.2, 3.75], 'e', { kind: 'exit' });
  exitSign(kit, [42.6, Y[k] + 2.675, 18.75 - 0.205], 'n', '↑ EXIT', 0.8); exitSign(kit, [30.5, Y[k] + 2.675, 18.75 - 0.205], 'n', 'EXIT ←', 0.8); exitSign(kit, [30.5, Y[k] + 2.675, -18.75 + 0.205], 's', 'EXIT →', 0.8); exitSign(kit, [42.6, Y[k] + 2.675, -18.75 + 0.205], 's', 'EXIT ↑', 0.8); exitSign(kit, [18, Y[k] + 2.675, 18.75 - 0.205], 'n', 'EXIT ←', 0.8);
  // the city's glow through the open sides, so the decks still read with every tube out
  for (const [x, z] of [[11.6, -7.5], [11.6, 15], [49.4, -15], [49.4, 7.5], [30.5, -26], [30.5, 26]]) kit.light({ kind: 'interior', pos: [x, Y[k] + 1.6, z], always: true, fixture: false, color: 0x7f9cd2, intensity: 11, range: 16, glow: 0, pool: false, priority: 0.6, flicker: 'steady' });
  // direction signs
  hung(kit, k, 30.5, 17.6, 's', `↑  ${k === 2 ? 'ROOF PARKING' : LEVEL_NAME[k + 1]}`, { width: 2.6, back: 'WAY OUT  →' });
  hung(kit, k, 18, -20.6, 's', '←  WAY OUT', { width: 2.2, back: null }); hung(kit, k, 43, 20.4, 's', 'STAIRS  ·  LIFTS  →', { width: 2.6, bg: '#2a2d31', back: 'STAIRS  ·  LIFTS' });
}

/** Column bands with letters A to E by row. */
function bands(kit, k) {
  const row = 'ABCDEFGH';
  COL_Z.forEach((z, i) => { if (z > 24) return; columnBand(kit, k, 13.75, z, i % 2 ? `${k + 1}${row[i]}` : null, 'e'); columnBand(kit, k, 47.25, z, i % 2 ? null : `${k + 1}${row[i]}`, 'w'); if (Math.abs(z) > 12) { columnBand(kit, k, 21.75, z, `${k + 1}${row[i]}`, z < 0 ? 'nw' : 'sw'); columnBand(kit, k, 39.25, z, `${k + 1}${row[i]}`, z < 0 ? 'ne' : 'se'); } });
}

/** Cars by row: 'w' and 'e' outer rows, 'mw' and 'me' against the ramp, 'n' and 's'. back:true is reversed in. */
function park(kit, k, list) {
  const y = Y[k];
  for (const [row, i, kind, color, o = {}] of list) {
    const z = -17.5 + i * 2.5, xn = (NX[i] + NX[i + 1]) / 2, jog = ((i * 37) % 7 - 3) * 0.03, flip = o.back ? 180 : 0;
    const [pos, rot] = { w: [[12.0, y, z + jog], 90], e: [[49.0, y, z + jog], -90], mw: [[23.9, y, z + jog], -90], me: [[37.1, y, z + jog], 90], n: [[xn + jog, y, -28.0], 0], s: [[xn + jog, y, 28.0], 180] }[row];
    kit.vehicle(kind, { pos, rotY: rot + flip + ((i * 53) % 5 - 2) * 0.7, color, lights: o.lights });
  }
}

const wear = (kit, k, list) => { for (const [t, x, z, s, r = 0, o = 0.75] of list) kit.decal(t, { pos: [x, Y[k], z], size: s, rot: r, opacity: o }); };

/** Level 1: the queue for an exit that stopped working. */
function levelOne(kit) {
  const y = Y[0];
  park(kit, 0, [['w', 13, 'hatchback', '#6d7f8c'], ['w', 1, 'sedan', '#5a2320'], ['e', 0, 'suv', '#2c3238'], ['e', 6, 'sedan', '#8b8f91'], ['e', 9, 'pickup', '#7a5a28'], ['e', 13, 'hatchback', '#2f5d4c'],
    ['me', 5, 'sedan', '#38506b'], ['me', 12, 'hatchback', '#a39a86'], ['mw', 11, 'suv', '#4a3a52'], ['n', 5, 'sedan', '#b0aca0'], ['n', 10, 'suv', '#31493f'], ['s', 3, 'hatchback', '#8a3a22'], ['s', 7, 'sedan', '#27323f']]);
  // the queue: people left the cars where they stood
  kit.vehicle('sedan', { pos: [16.4, y, -2.0], rotY: 84, color: '#a7a39a' }); kit.vehicle('suv', { pos: [18.3, y, -8.2], rotY: 172, color: '#3d2f2b', lights: 'hazard' }); kit.vehicle('hatchback', { pos: [17.6, y, -14.3], rotY: 186, color: '#b98a2c' });
  wear(kit, 0, [['tiremarks', 13.2, -1.7, [2, 6], 90, 0.9], ['oil', 18.2, -3.6, 1.8, 40], ['oil', 43.2, -12, 2.2, 10], ['oil', 24, -8.7, 1.5, 70], ['oil', 11.8, 7.0, 1.4, 0], ['stain', 30, 21, 3, 20], ['stain', 44.5, 6, 2.8, 80], ['crack', 20, 13, 3.2, 30], ['crack', 41, -20, 3, 120], ['tiremarks', 30.5, 14.8, [2.2, 6], 2, 0.8], ['tiremarks', 41.8, -21.4, [2, 6], 40, 0.7], ['leaves', 9.8, -4.8, 1.8, 0], ['leaves', 51, -9, 1.6, 0], ['grime', 25, -29.5, [5, 1.8], 0], ['stain', 37, 9.6, 2.4, 0]]);
  for (const [x, z, s, r] of [[19.8, 16.2, [3.4, 2.0], 20], [44.6, -10.0, [3.8, 1.7], 0], [29.0, -21.0, [2.6, 1.8], 60], [12.6, 21.4, [2.8, 2.0], 0]]) kit.puddle({ pos: [x, y, z], size: s, rot: r });
  // trolley bay by the lift lobby
  kit.railing({ path: [[41.2, y, 26.0], [41.2, y, 30.2]], height: 0.95 }); kit.railing({ path: [[39.9, y, 26.0], [39.9, y, 30.2]], height: 0.95 }); trolleyRow(kit, [40.55, y, 29.8], 0, 9);
  kit.sign({ text: 'TROLLEYS', pos: [40.55, y + 1.9, 30.72], facing: 'n', style: 'info', height: 0.3, width: 1.1, backing: true });
  trolley(kit, [38.7, y, 23.8], 62); trolley(kit, [22.6, y, 20.2], 200); trolley(kit, [45.0, y, -6.4], 118, true);
  for (const p of [[44.7, -6.9], [44.2, -6.2], [45.5, -5.7]]) kit.prop('cardboard_box', { standIn: true, pos: [p[0], y, p[1]], rotY: p[0] * 91 });
  kit.prop('trash_can', { standIn: true, pos: [43.9, y, 26.6], rotY: 0 }); kit.prop('trash_bag', { standIn: true, pos: [43.2, y, 26.7] }); kit.prop('trash_bag', { standIn: true, pos: [42.7, y, 26.9] });
  firePoint(kit, [26.45, y, -11.5], 'n'); mirror(kit, [21.75, y + 2.3, -11.5], 'n'); mirror(kit, [39.25, y + 2.3, 11.5], 's');
  hung(kit, 0, 18, 0, 'e', '←  EXIT  ·  KESSLER ST', { width: 2.8, back: 'LEVELS 1 – 4  →' });
  kit.sign({ text: 'COIL ALLEY', pos: [51.74, y + 2.35, -10], facing: 'w', style: 'info', height: 0.26, width: 1.1, backing: true }); exitSign(kit, [51.7, y + 2.05, -10], 'w');
  for (const s of [-1, 1]) kit.box({ size: [0.3, 2.6, 0.14], pos: [51.875, y, -10 + s * 0.82], mat: 'hazard_stripes', tile: 0.5 });
}

/** Level 2: residents and charging. The headlights in the north row light the head of the ramp. */
function levelTwo(kit) {
  const y = Y[1];
  park(kit, 1, [['n', 7, 'sedan', '#7d2a20', { back: true, lights: 'on' }], ['n', 6, 'hatchback', '#4a5560'], ['n', 9, 'suv', '#22282c'], ['n', 2, 'sedan', '#5d6f62'], ['w', 2, 'suv', '#6a6f72'], ['w', 3, 'hatchback', '#29425c'], ['w', 8, 'sedan', '#96907e'], ['w', 12, 'pickup', '#3b4a34'],
    ['e', 4, 'hatchback', '#d2cfc4'], ['e', 8, 'sedan', '#2d6a78'], ['e', 12, 'suv', '#50382c'], ['mw', 3, 'sedan', '#262b33'], ['mw', 7, 'hatchback', '#a0602a'], ['me', 2, 'suv', '#7f8a90'], ['me', 9, 'sedan', '#3f2a2f'], ['s', 2, 'van', '#c8c4b6'], ['s', 5, 'sedan', '#54616d'], ['s', 8, 'hatchback', '#7a7446']]);
  // headlights: a real beam down the cross aisle, and the car's door light still on
  kit.light({ kind: 'flood', type: 'spot', pos: [30.5, y + 0.66, -25.5], dir: [0, -0.05, 1], always: true, fixture: false, color: 0xfff0d2, intensity: 95, range: 26, angle: 0.62, glow: 0, pool: false, priority: 2, flicker: 'steady' });
  for (const x of [29.92, 31.08]) kit.light({ kind: 'screen', pos: [x, y + 0.62, -25.6], always: true, fixture: false, color: 0xfff0d2, intensity: 0, glow: 1.1, pool: false, flicker: 'steady' });
  // charging row on the east side
  for (const i of [3, 5, 7, 9, 11]) { const z = -18.75 + i * 2.5; charger(kit, [51.3, y, z], 'w'); }
  for (const i of [3, 4, 5, 6, 7, 8, 9, 10]) kit.sign({ text: 'CHARGING\nRESIDENTS', pos: [47.6, y + 0.002, -17.5 + i * 2.5], facing: 'e', flat: true, style: 'stencil', height: 0.62, width: 1.5, color: '#7fc7c4' });
  hung(kit, 1, 43, 0, 's', 'RESIDENTS  ·  CHARGING', { width: 3.0, bg: '#1d555f' });
  wear(kit, 1, [['oil', 18, 3, 2.0, 15], ['oil', 43.4, 11, 1.7, 50], ['oil', 24, 9, 1.4, 0], ['stain', 22, -21, 3.2, 40], ['stain', 45, 2, 2.4, 10], ['crack', 17, -16.5, 3, 80], ['crack', 37, 21.2, 3.4, 10], ['tiremarks', 30.6, -14.6, [2.2, 6], 0, 0.85], ['tiremarks', 41, 20.6, [2, 5], 60, 0.7], ['grime', 40, 29.6, [5, 1.8], 0], ['oil', 12, -4.4, 1.6, 0]]);
  for (const [x, z, s, r] of [[16.6, 20.4, [3.2, 2.0], 30], [43.0, -17.0, [3.6, 2.2], 10], [36.0, -23.6, [2.4, 1.6], 0]]) kit.puddle({ pos: [x, y, z], size: s, rot: r });
  trolley(kit, [27.0, y, 23.4], 20); trolley(kit, [20.4, y, -6.0], 95);
  // someone packed in a hurry behind the open van bay
  for (const [x, z, r] of [[15.6, 26.6, 10], [16.3, 26.2, 60], [15.4, 27.5, 130]]) kit.prop('cardboard_box', { standIn: true, pos: [x, y, z], rotY: r });
  suitcase(kit, [16.9, y, 27.2], 25, '#5b2f2a'); suitcase(kit, [17.4, y, 26.5], -40, '#2f4257');
  kit.prop('trash_can', { standIn: true, pos: [44.2, y, 26.5], rotY: 0 }); firePoint(kit, [34.55, y, -11.5], 'n'); mirror(kit, [39.25, y + 2.3, -11.5], 'n'); mirror(kit, [21.75, y + 2.3, 11.5], 's');
  bucket(kit, 41.6, -4.4, y, Y[2] - SLAB - 0.05);
}

/** Level 3: closed for repairs. One battery work light is still running on the crew's patch of deck. */
function levelThree(kit) {
  const y = Y[2], top = ROOF - SLAB, C = kit.core, F = kit.F;
  park(kit, 2, [['w', 0, 'sedan', '#6e6a5c'], ['e', 13, 'van', '#d8d4c6'], ['me', 12, 'suv', '#3c4650'], ['s', 7, 'hatchback', '#5f2c26'], ['n', 12, 'pickup', '#8b8d8a'], ['w', 10, 'hatchback', '#3a5a63']]);
  for (const [x, z, r] of [[12.0, 12.5, 90], [49.0, -12.5, -90], [23.9, 0.0, 90]]) sheetedCar(kit, [x, y, z], r, x < 20 ? '#8a8f94' : x > 40 ? '#6f7a68' : '#7f7468');
  // works barriers narrow the ramp head; one has been pushed aside
  kit.prop('barrier', { pos: [28.2, y, -13.4], rotY: 4 }); kit.prop('barrier', { pos: [33.6, y, -14.6], rotY: 64 }); for (const [x, z] of [[27.0, -12.4], [30.0, -13.9], [31.6, -15.2], [34.0, -12.2]]) kit.prop('cone', { pos: [x, y, z] });
  kit.sign({ text: 'LEVEL 3\nCLOSED FOR REPAIRS', pos: [28.2, y + 1.3, -13.4], facing: 's', style: 'warning', height: 0.5, width: 1.3, double: true, backing: false }); for (const s of [-0.5, 0.5]) C.box(kit.mat(STEEL), 28.2 + s, y + 0.8, -13.38, 0.03, 1.0, 0.02, 0, F.ALL);
  // the repair bay: scaffold tower, broken-out soffit, mixer sacks, battery work light
  scaffold(kit, [44.7, y, -5.6]);
  C.flags({ shadow: false }, () => {
    const bar = kit.mat({ name: 'metal_painted', color: '#6b3a22', roughness: 0.8 }), ty = top - 0.03;
    C.box(kit.mat('concrete_dirty'), 44.7, top - 0.01, -5.4, 2.2, 0.02, 1.6, 0, F.NY);
    for (let i = 0; i < 7; i++) C.cyl(bar, [43.8 + i * 0.3, ty, -6.1], [43.8 + i * 0.3, ty, -4.7], 0.01, 0.01, { segs: 4, caps: 0 });
    for (let i = 0; i < 4; i++) C.cyl(bar, [43.7, ty - 0.015, -5.95 + i * 0.36], [45.7, ty - 0.015, -5.95 + i * 0.36], 0.01, 0.01, { segs: 4, caps: 0 });
  });
  kit.decal('damage', { pos: [44.7, top - 0.02, -5.4], normal: [0, -1, 0], size: 2.8 }); kit.decal('damage', { pos: [45.4, y, -4.0], size: 1.6 });
  kit.prop('pallet', { pos: [48.4, y, -7.6], rotY: 8 }); sacks(kit, [48.4, y + 0.14, -7.6]); kit.prop('pallet', { pos: [48.5, y, -5.9], rotY: -4 });
  toolChest(kit, [47.9, y, -3.4], 90);  leaningLadder(kit, [46.4, y, 3.75], -90);
  // the work light stands clear of the lane that stays open along the ramp wall (x 39.5 to 42.4)
  workLight(kit, [43.1, y, -1.8], -20);
  kit.light({ kind: 'flood', type: 'spot', pos: [43.2, y + 1.72, -2.0], dir: [0.42, -0.1, -0.9], always: true, fixture: false, color: 0xffe2b0, intensity: 80, range: 17, angle: 0.85, glow: 1.2, pool: false, priority: 2, flicker: 'buzz' });
  for (const [x, z] of [[42.5, -9.2], [42.6, -6.4], [42.5, -3.4], [46.6, -9.6]]) kit.prop('cone', { pos: [x, y, z] });
  // leaks: this is what they came to fix
  bucket(kit, 18.4, 1.8, y, top - 0.05); bucket(kit, 20.0, 3.4, y, top - 0.05); kit.puddle({ pos: [17.4, y, 4.6], size: [4.4, 3.0], rot: 15 }); kit.puddle({ pos: [42.6, y, 16.4], size: [3.6, 2.4], rot: 40 }); kit.emitter({ kind: 'drip', pos: [42.6, top - 0.05, 16.4] });
  wear(kit, 2, [['leak', 18, -14, 2.4, 0], ['stain', 18.5, 3, 4.2, 30], ['stain', 42.6, 15.6, 3.6, 70], ['crack', 20, -4.5, 3.4, 60], ['crack', 24.6, 21.6, 3.6, 10], ['crack', 44, 9, 3, 100], ['stain', 30, -21.6, 3.2, 0], ['oil', 12, 5, 1.7, 0], ['tiremarks', 30.4, 15, [2.2, 6], 0, 0.7], ['grime', 24, 29.6, [6, 1.8], 0], ['damage', 40.9, -20.6, 1.5, 20]]);
  // site stores along the closed mid row
  kit.fence({ type: 'chainlink', path: [[34.8, 5.1], [39.4, 5.1], [39.4, -1.0], [34.8, -1.0]], height: 2.1, y, gaps: [[6.4, 8.0]] });
  kit.sign({ text: 'SITE STORES\nHARD HATS BEYOND THIS POINT', pos: [39.43, y + 1.5, 3.6], facing: 'e', style: 'warning', height: 0.42, width: 1.5, double: true });
  kit.prop('barrel', { standIn: true, pos: [35.4, y, 4.5], color: '#6b6f73' }); kit.prop('barrel', { standIn: true, pos: [36.1, y, 4.55], color: '#8a6a1f' }); gasBottle(kit, [35.2, y, 3.4]); gasBottle(kit, [35.2, y, 3.1], '#7a2a22'); gasBottle(kit, [35.45, y, 3.26]);
  for (let i = 0; i < 5; i++) C.box(kit.mat({ name: 'wood_planks', color: '#8c7349' }), 36.9 + (i % 2) * 0.03, y + 0.03 + i * 0.052, 2.2, 0.24, 0.045, 3.0, 0, F.ALL);
  C.colBox(36.9, y + 0.14, 2.2, 0.3, 0.28, 3.0, 0, 'wood');
  mirror(kit, [21.75, y + 2.3, -11.5], 'n'); mirror(kit, [39.25, y + 2.3, 11.5], 's'); firePoint(kit, [26.45, y, 11.5], 's'); trolley(kit, [14.6, y, -21.6], 250, true);
}

/** Two-lift scaffold tower with boards, pos at its centre on the deck. */
function scaffold(kit, [x, y, z]) {
  const C = kit.core, g = kit.mat({ name: 'metal_painted', color: '#9aa1a6', roughness: 0.4, metalness: 0.5 }), wood = kit.mat({ name: 'wood_planks', color: '#8c7349' }), pole = (a, b, r = 0.024) => C.cyl(g, a, b, r, r, { segs: 6, caps: 0 }), H = 1.95;
  for (const sx of [-1, 1]) for (const sz of [-0.65, 0.65]) { pole([x + sx, y, z + sz], [x + sx, y + H, z + sz]); C.box(kit.mat(STEEL), x + sx, y + 0.01, z + sz, 0.16, 0.02, 0.16, 0, kit.F.NOBOTTOM); C.colBox(x + sx, y + H / 2, z + sz, 0.06, H, 0.06, 0, 'metal'); }
  for (const h of [0.35, 1.0, H - 0.12]) { for (const sz of [-0.65, 0.65]) pole([x - 1, y + h, z + sz], [x + 1, y + h, z + sz], 0.02); for (const sx of [-1, 1]) pole([x + sx, y + h, z - 0.65], [x + sx, y + h, z + 0.65], 0.02); }
  pole([x - 1, y + 0.35, z + 0.65], [x + 1, y + H - 0.12, z + 0.65], 0.016); pole([x + 1, y + 0.35, z - 0.65], [x - 1, y + H - 0.12, z - 0.65], 0.016);
  for (let i = 0; i < 5; i++) C.box(wood, x, y + 1.02 + 0.02, z - 0.5 + i * 0.25, 2.1, 0.04, 0.22, 0, kit.F.ALL); C.colBox(x, y + 1.02, z, 2.1, 0.06, 1.2, 0, 'wood');
  C.box(kit.mat({ name: 'plastic', color: '#22262b' }), x + 0.5, y + 1.2, z + 0.2, 0.32, 0.3, 0.32, 0.4, kit.F.NOBOTTOM);
}

/** Pallet load of mortar sacks. */
function sacks(kit, [x, y, z]) {
  const C = kit.core, m = kit.mat({ name: 'fabric', color: '#b3ae9f' }), r = kit.rng('sacks'); for (let l = 0; l < 4; l++) for (let i = 0; i < (l > 2 ? 3 : 6); i++) C.box(m, x - 0.38 + (i % 3) * 0.38, y + 0.07 + l * 0.13, z + (i > 2 ? 0.25 : -0.25), 0.36, 0.125, 0.46, (r() - 0.5) * 0.12, kit.F.NOBOTTOM); C.colBox(x, y + 0.27, z, 1.15, 0.55, 0.98, 0, 'wood');
}

export function buildDecks(kit) {
  paintDeck(kit, 0, { skip: ['w6', 'w7', 'w8', 'w9', 'w10', 'e3', 's8', 's9', 's10', 's11'] });
  paintDeck(kit, 1); paintDeck(kit, 2, { skip: ['e4', 'e5', 'e6', 'me7', 'me8'] });
  paintDeck(kit, 3, { skip: ['e12', 'e13', 's10', 's11'] });
  for (let k = 0; k < 3; k++) { ceiling(kit, k); bands(kit, k); }
  levelOne(kit); levelTwo(kit); levelThree(kit);
  paintPoly(kit, [[46.6, -11.1], [IN[2], -11.1], [IN[2], -8.9], [46.6, -8.9]], Y[0], '#8c8a80'); kit.sign({ text: 'KEEP CLEAR', pos: [48.8, Y[0] + 0.01, -10], facing: 'w', flat: true, style: 'stencil', height: 0.7, width: 2.6, color: '#3a3832' });
}
