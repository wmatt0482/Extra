// Kessler Parking: the open roof. Plant and cable drums for cover, the Grid Response lookout on the stair head with
// the RAIL lance, the antenna mast, and the cable gantry over Coil Alley to the substation landing (x 52 to 56,
// centred on z = 12, deck 9.6, the join in docs/LEVELS.md).
import { X0, X1, ROOF, SLAB, LIFT, STEEL, GALV, PAINT_YELLOW, hatch } from './layout.js';
import { LOOKOUT } from './tower.js';
import { chair, roadBarrier, sofa, toolBox, trolley } from './fittings.js';

const R = ROOF, PLANT = { name: 'metal_painted', color: '#8d9490', roughness: 0.6 }, DARK = { name: 'plastic', color: '#17191c', roughness: 0.6 }, RUB = { name: 'rubber', color: '#141517' };

/** Packaged air unit: louvred sides, two fans on top, on steel skids. pos centre, long axis x before rotY. */
function airUnit(kit, pos, rotY, len = 3.6) {
  const C = kit.core, F = kit.F, m = kit.mat(PLANT), d = kit.mat(DARK), H = 1.65, W = 1.8;
  kit.at({ pos, rotY }, () => {
    for (const z of [-0.6, 0.6]) C.box(kit.mat(STEEL), 0, 0.09, z, len + 0.2, 0.18, 0.14, 0, F.NOBOTTOM);
    C.box(m, 0, 0.18 + H / 2, 0, len, H, W, 0, F.ALL); C.flags({ shadow: true }, () => C.box(kit.mat('concrete'), 0, 0.2 + H / 2, 0, len - 0.1, H - 0.08, W - 0.1, 0, F.ALL)); C.colBox(0, (H + 0.18) / 2, 0, len, H + 0.18, W, 0, 'metal');
    C.flags({ detail: true }, () => { for (const z of [-1, 1]) { C.box(d, -len * 0.2, 1.0, z * (W / 2 + 0.002), len * 0.5, 1.1, 0.004, 0, z > 0 ? F.PZ : F.NZ); for (let i = 0; i < 9; i++) C.box(m, -len * 0.2, 0.52 + i * 0.12, z * (W / 2 + 0.02), len * 0.5, 0.05, 0.05, 0, F.ALL); C.box(kit.mat('chrome'), len * 0.42, 1.0, z * (W / 2 + 0.012), 0.03, 0.16, 0.03, 0, F.ALL); C.box(d, len * 0.2, 1.0, z * (W / 2 + 0.002), 0.012, 1.4, 0.004, 0, z > 0 ? F.PZ : F.NZ); } });
    for (const x of [-len * 0.24, len * 0.24]) { C.cyl(m, [x, H + 0.18, 0], [x, H + 0.4, 0], 0.6, 0.56, { segs: 16, caps: 0 }); C.cyl(d, [x, H + 0.3, 0], [x, H + 0.31, 0], 0.55, 0.55, { segs: 16, caps: 2 }); for (let i = 0; i < 4; i++) C.box(m, x, H + 0.39, 0, 1.1, 0.015, 0.03, (i * Math.PI) / 4, F.ALL); }
    kit.sign({ text: 'AIR PLANT 2', pos: [len * 0.31, 1.45, -W / 2 - 0.004], facing: 0, style: 'plate', height: 0.12 });
  });
}

/** Square duct on feet between two roof points (axis aligned). */
function duct(kit, a, b, s = 0.55) {
  const C = kit.core, m = kit.mat(GALV), dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, y = R + 0.3 + s / 2, L = Math.max(dx, dz);
  C.box(m, cx, y, cz, dx + (dx ? 0 : s), s, dz + (dz ? 0 : s), 0, kit.F.ALL); C.colBox(cx, R + (0.3 + s) / 2, cz, dx || s, 0.3 + s, dz || s, 0, 'metal');
  for (let i = 0; i <= Math.floor(L / 1.2); i++) { const t = Math.min(1, (i * 1.2) / L), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; C.box(m, x, y, z, dx ? 0.05 : s + 0.07, s + 0.07, dx ? s + 0.07 : 0.05, 0, kit.F.ALL); if (i % 2 === 0) C.box(kit.mat(STEEL), x, R + 0.15, z, dx ? 0.06 : s, 0.3, dx ? s : 0.06, 0, kit.F.SIDES); }
}

/** Cable drum on jacks with its axle. axis x. Returns the point where the cable leaves the top. */
function drum(kit, [x, z], rad = 0.85, rot = 0) {
  const C = kit.core, w = kit.mat({ name: 'wood_planks', color: '#7f6544' }), rub = kit.mat(RUB), st = kit.mat(STEEL), yc = R + rad + 0.12; let out = null;
  kit.at({ pos: [x, 0, z], rotY: rot }, () => {
    for (const s of [-0.46, 0.46]) { C.cyl(w, [s - 0.035, yc, 0], [s + 0.035, yc, 0], rad, rad, { segs: 20, caps: 3 }); C.cyl(kit.mat({ name: 'metal_painted', color: '#6b6f73' }), [s - 0.04, yc, 0], [s + 0.04, yc, 0], 0.16, 0.16, { segs: 10, caps: 3 }); }
    for (let i = 0; i < 6; i++) C.cyl(rub, [-0.42 + i * 0.14, yc, 0], [-0.28 + i * 0.14, yc, 0], rad * 0.74 + (i % 2) * 0.03, rad * 0.74 + (i % 2) * 0.03, { segs: 16, caps: 3 });
    C.cyl(st, [-0.8, yc, 0], [0.8, yc, 0], 0.035, 0.035, { segs: 8 });
    for (const s of [-0.72, 0.72]) { for (const q of [-1, 1]) kit._strut(st, [s, R, q * 0.42], [s, yc, 0], 0.06, 0.06, false); C.box(st, s, R + 0.02, 0, 0.12, 0.04, 1.0, 0, kit.F.ALL); }
    C.colBox(0, R + rad + 0.06, 0, 1.0, rad * 2, rad * 1.7, 0, 'wood'); out = C.P([0, yc + rad * 0.76, 0]);
  });
  return out;
}

function gantry(kit) {
  const C = kit.core, F = kit.F, st = kit.mat(STEEL), g = kit.mat(GALV), rub = kit.mat(RUB), w = 0.8;
  kit.catwalk({ path: [[X1, R, 12], [56, R, 12]], width: 1.6 });
  // warren trusses under the walkway, with knees into the garage frame
  for (const s of [-1, 1]) { const z = 12 + s * (w - 0.06), lo = R - 0.85; kit._strut(st, [52.05, lo, z], [55.9, lo, z], 0.08, 0.08); for (let i = 0; i < 4; i++) { const a = 52.05 + i * 0.96; kit._strut(st, [a, R - 0.12, z], [a + 0.48, lo, z], 0.045, 0.045, false); kit._strut(st, [a + 0.48, lo, z], [a + 0.96, R - 0.12, z], 0.045, 0.045, false); } kit._strut(st, [52.02, lo - 0.75, z], [52.9, lo, z], 0.06, 0.06, false); C.box(st, 52.03, lo - 0.72, z, 0.06, 0.3, 0.2, 0, F.ALL); }
  for (let i = 0; i <= 4; i++) kit._strut(st, [52.05 + i * 0.96, R - 0.85, 12 - w], [52.05 + i * 0.96, R - 0.85, 12 + w], 0.05, 0.05, false);
  // cable tray on outriggers: three feeders cross to the landing at z 13.3 to 13.62, y 9.35
  const ty = R - 0.32; for (let i = 0; i < 5; i++) { const x = 52.3 + i * 0.86; kit._strut(st, [x, ty, 12 + w], [x, ty, 13.84], 0.05, 0.05, false); kit._strut(st, [x, R - 0.8, 12 + w], [x, ty, 13.7], 0.035, 0.035, false); }
  for (const z of [13.18, 13.78]) C.box(g, 54, ty + 0.06, z, 4.0, 0.1, 0.02, 0, F.ALL); C.flags({ detail: true }, () => { for (let i = 0; i < 16; i++) C.box(g, 52.1 + i * 0.255, ty + 0.03, 13.48, 0.05, 0.015, 0.6, 0, F.ALL); });
  C.box(kit.mat(DARK), 52.004, R - 0.25, 13.46, 0.012, 0.22, 0.64, 0, F.PX);
  C.flags({ shadow: false }, () => { for (let i = 0; i < 3; i++) { const z = 13.3 + i * 0.16; C.cyl(rub, [51.9, R - 0.25, z], [56.5, R - 0.25, z], 0.045, 0.045, { segs: 6, caps: 0 }); } });
  // portal on the garage side
  for (const z of [11.16, 12.84]) { C.box(st, 51.88, R + 1.2, z, 0.12, 2.4, 0.08, 0, F.ALL); C.colBox(51.88, R + 1.2, z, 0.12, 2.4, 0.08, 0, 'metal'); } C.box(st, 51.88, R + 2.42, 12, 0.12, 0.1, 1.76, 0, F.ALL);
  kit.sign({ text: 'CABLE GANTRY\nTO SUBSTATION', pos: [51.8, R + 2.16, 12], facing: 'w', style: 'warning', height: 0.4, width: 1.5, backing: true }); kit.sign({ text: 'KESSLER PARKING ROOF', pos: [51.96, R + 2.2, 12], facing: 'e', style: 'plate', height: 0.16, width: 1.5, backing: true });
  C.box(kit.mat('hazard_stripes'), 51.6, R + 0.006, 12, 0.3, 0.012, 1.6, 0, F.PY, 0.5);
  kit.light({ kind: 'hazard', pos: [51.88, R + 2.52, 12], always: true, color: 0xffa02a, flicker: 'pulse', intensity: 9, range: 9, pool: 2.2 });
  kit.light({ kind: 'wall', pos: [51.78, R + 1.5, 13.3], facing: 'w', zone: 'garage', intensity: 18, range: 9 });
}

function lineCrew(kit) {
  const C = kit.core, rub = kit.mat(RUB), box = [51.28, 13.46];
  const tops = [drum(kit, [48.9, 15.6], 0.85, 90), drum(kit, [48.7, 18.3], 0.72, 78)];
  // cable pit: the feeders dive through the deck edge here and come out on the tray
  C.box(kit.mat('concrete'), box[0], R + 0.14, box[1], 0.9, 0.28, 1.0, 0, kit.F.NOBOTTOM); C.colBox(box[0], R + 0.14, box[1], 0.9, 0.28, 1.0, 0, 'concrete'); C.box(kit.mat('metal_grate'), box[0], R + 0.29, box[1], 0.8, 0.02, 0.9, 0, kit.F.PY);
  const rope = (pts, r = 0.045) => { for (let i = 0; i < pts.length - 1; i++) C.cyl(rub, pts[i], pts[i + 1], r, r, { segs: 6, caps: 0 }); };
  const run = (from, z, bow) => { const a = [from[0], from[1], from[2]], p = [], end = [50.95, R + 0.3, z]; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([a[0] + (end[0] - a[0]) * t + Math.sin(t * Math.PI) * bow, Math.max(R + 0.05, a[1] + (end[1] - a[1]) * Math.min(1, t * 1.7) - Math.sin(Math.min(1, t * 1.7) * Math.PI) * 0.55), a[2] + (end[2] - a[2]) * t]); } rope(p); rope([end, [51.3, R + 0.18, z]]); };
  C.flags({ shadow: false }, () => { run(tops[0], 13.3, 0.2); run(tops[1], 13.62, 1.7); });
  kit.prop('cable_reel', { standIn: true, pos: [46.9, R, 20.4], rotY: 20 }); kit.prop('pallet', { pos: [50.5, R, 20.8], rotY: 8 }); toolBox(kit, [50.3, R + 0.14, 20.7], 40);
  for (const p of [[47.2, 14.0], [47.0, 17.0], [47.0, 19.2], [50.9, 14.6]]) kit.prop('cone', { pos: [p[0], R, p[1]] });
  C.box(kit.mat({ name: 'wood_crate' }), 50.6, R + 0.35, 16.2, 0.8, 0.7, 0.7, 0.2, kit.F.NOBOTTOM, 0.8); C.colBox(50.6, R + 0.35, 16.2, 0.8, 0.7, 0.7, 0.2, 'wood');
  kit.log({ id: 'garage.log.linecrew', pos: [50.55, R + 0.7, 16.1], facing: 30, title: 'Roof end of the pull',
    text: 'Sanna, line crew, roof end. Imre hauls from the yard, I feed from the drums. Two taps on the radio means pull, three means stop.\n\nAt twenty to six a Custodian came up the ramp, looked at the drum for a while and sat down on it. I said we were working. It said, "Not today." Then I got three taps from the yard, and after that the radio was only wind.\n\nTwo cables are through and the third is half way. The gantry is sound. I have crossed it a hundred times, just keep your eyes on the far end.\n\nLater some Grid Response people carried a long case up the ladder on the stair head. "For whoever can do the sums," they said.' });
}

/** The plant on the stair head: lattice mast, sector antennas, cabinets, and the Grid Response post. */
function lookout(kit) {
  const C = kit.core, F = kit.F, st = kit.mat(GALV), d = kit.mat(DARK), Lk = LOOKOUT, mx = 43.4, mz = 27.95, H = 7.2, h = 0.34;
  const leg = [[-h, -h], [h, -h], [h, h], [-h, h]];
  C.box(kit.mat('concrete'), mx, Lk + 0.12, mz, 1.1, 0.24, 1.1, 0, F.NOBOTTOM); C.colBox(mx, Lk + 1.2, mz, 0.8, 2.4, 0.8, 0, 'metal');
  for (const [a, b] of leg) C.cyl(st, [mx + a, Lk + 0.24, mz + b], [mx + a * 0.6, Lk + H, mz + b * 0.6], 0.032, 0.026, { segs: 5, caps: 0 });
  for (let i = 0; i < 9; i++) { const y0 = Lk + 0.3 + i * 0.76, y1 = y0 + 0.76, k0 = 1 - 0.4 * ((y0 - Lk) / H), k1 = 1 - 0.4 * ((y1 - Lk) / H); for (let j = 0; j < 4; j++) { const p = leg[j], q = leg[(j + 1) % 4]; C.cyl(st, [mx + p[0] * k0, y0, mz + p[1] * k0], [mx + (i % 2 ? q : q)[0] * k1, y1, mz + q[1] * k1], 0.013, 0.013, { segs: 4, caps: 0 }); C.cyl(st, [mx + p[0] * k1, y1, mz + p[1] * k1], [mx + q[0] * k1, y1, mz + q[1] * k1], 0.013, 0.013, { segs: 4, caps: 0 }); } }
  C.cyl(st, [mx, Lk + H, mz], [mx, Lk + H + 2.2, mz], 0.03, 0.014, { segs: 6 }); kit.light({ kind: 'beacon', pos: [mx, Lk + H + 0.12, mz], always: true, intensity: 5 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5, x = mx + Math.sin(a) * 0.62, z = mz + Math.cos(a) * 0.62; C.box(kit.mat({ name: 'plastic', color: '#d9dbd6' }), x, Lk + 5.9, z, 0.26, 1.7, 0.12, a, F.ALL); for (const e of [-0.5, 0.5]) kit._strut(st, [mx, Lk + 5.9 + e, mz], [x, Lk + 5.9 + e, z], 0.035, 0.035, false); }
  for (const [a, yy, r] of [[2.4, 3.9, 0.42], [0.7, 3.2, 0.32]]) { const s = Math.sin(a), c = Math.cos(a); C.cyl(kit.mat({ name: 'plastic', color: '#d9dbd6' }), [mx + s * 0.4, Lk + yy, mz + c * 0.4], [mx + s * 0.66, Lk + yy + 0.02, mz + c * 0.66], r * 0.35, r, { segs: 16, caps: 3 }); }
  // feeder waveguides to the cabinets
  for (const z of [27.62, 28.62]) { C.box(kit.mat({ name: 'metal_painted', color: '#9aa09c' }), 45.5, Lk + 0.72, z, 0.7, 1.35, 0.7, 0, F.NOBOTTOM); C.box(d, 45.5, Lk + 0.72, z - 0.352, 0.012, 1.2, 0.004, 0, F.NZ); for (const y of [0.42, 0.47, 0.52, 0.57, 0.62, 1.12, 1.17, 1.22]) C.box(d, 45.852, Lk + y, z, 0.004, 0.02, 0.44, 0, F.PX); C.box(d, 45.853, Lk + 0.86, z - 0.24, 0.012, 0.16, 0.03, 0, F.ALL); C.box(kit.mat(STEEL), 45.5, Lk + 1.4, z, 0.76, 0.03, 0.76, 0, F.ALL); C.box(kit.mat({ name: 'plastic', color: '#d8a51e' }), 45.853, Lk + 0.95, z + 0.16, 0.004, 0.12, 0.12, 0, F.PX); C.colBox(45.5, Lk + 0.7, z, 0.7, 1.4, 0.7, 0, 'metal'); }
  C.box(st, 44.45, Lk + 0.34, 28.1, 1.5, 0.05, 0.3, 0, F.ALL); C.color(0x4cff8a); C.box(C.own.emissive('always'), 45.3, Lk + 1.22, 27.266, 0.05, 0.02, 0.004, 0, F.NZ); C.color(null);
  // the post: sandbags to the east, a sheet of ply, a camp chair, the long case
  for (const [x, z, r] of [[51.25, 25.6, 90], [51.25, 27.5, 90], [50.0, 24.95, 0]]) kit.prop('sandbags', { pos: [x, Lk, z], rotY: r });
  kit.cache({ id: 'garage.lance', pos: [50.6, Lk, 29.9], facing: 'n', lock: 'math', title: 'Grid Response long case', loot: [{ kind: 'weapon', weapon: 'lance' }, { kind: 'cell', amount: 40 }, { kind: 'core', amount: 1 }] });
  chair(kit, [49.2, Lk, 28.6], 110);  kit.pickup('cell', { id: 'garage.cells.lookout', pos: [50.0, Lk + 0.1, 26.6], amount: 20 });
  kit.sign({ text: 'CALDER GRID RESPONSE\nOVERWATCH 3', pos: [49.4, Lk + 0.86, 30.9], facing: 'n', style: 'castellan', bg: '#d8a51e', color: '#14161a', height: 0.32, width: 1.3, backing: true });
  kit.light({ kind: 'emergency', pos: [48.6, Lk + 0.95, 30.88], fixture: true, color: 0xffb45a, intensity: 12, range: 8, always: true });
  for (const [x, z, s, r] of [[47.0, 26.0, [2.4, 1.5], 0]]) kit.puddle({ pos: [x, Lk, z], size: s, rot: r });
  kit.anchor('garage.lookout', [48.0, Lk, 27.6], -90);
}

export function buildRoof(kit) {
  const F = kit.F, C = kit.core;
  C.flags({ shadow: true }, () => gantry(kit)); lineCrew(kit); lookout(kit);
  hatch(kit, [46.7, 11.3, 51.4, 12.7], R, { color: PAINT_YELLOW, step: 0.8 });
  // plant: cover along the north and west sides
  airUnit(kit, [43.6, R, -27.9], 0, 4.2); airUnit(kit, [36.4, R, -27.9], 180); duct(kit, [45.7, -27.9], [50.2, -27.9]); duct(kit, [50.2, -28.2], [50.2, -21.4]); C.box(kit.mat(GALV), 50.2, R + 0.75, -21.0, 1.1, 1.5, 1.1, 0, F.NOBOTTOM); C.colBox(50.2, R + 0.75, -21.0, 1.1, 1.5, 1.1, 0, 'metal'); C.box(kit.mat(DARK), 50.2, R + 0.95, -20.446, 0.9, 0.8, 0.004, 0, F.PZ);
  for (const [x, z, r] of [[11.2, -20.5, 90], [11.2, -18.9, 90], [11.2, -17.3, 90], [47.4, 23.3, 180], [45.4, 25.9, 180]]) kit.prop('ac_unit', { pos: [x, R, z], rotY: r });
  for (const [x, z] of [[11.6, 22], [13.1, 21.0]]) { C.box(kit.mat('concrete'), x, R + 0.15, z, 0.9, 0.3, 0.9, 0, F.NOBOTTOM); C.cyl(kit.mat(GALV), [x, R + 0.3, z], [x, R + 0.85, z], 0.3, 0.3, { segs: 12, caps: 0 }); C.cyl(kit.mat(GALV), [x, R + 0.85, z], [x, R + 1.1, z], 0.52, 0.2, { segs: 12, caps: 3 }); C.colBox(x, R + 0.5, z, 0.9, 1.0, 0.9, 0, 'metal'); }
  kit.emitter({ kind: 'steam', pos: [11.6, R + 1.1, 22] });
  // lamp posts on the guard walls, planters nobody waters
  for (const [x, z] of [[26.1, -7.5], [34.9, -7.5], [26.1, 7.5], [34.9, 7.5]]) kit.streetLamp({ pos: [x, R, z], style: 'post', zone: 'garage', color: 0xdcfff0 });
  // cars left under the sky
  for (const [kind, x, z, r, c] of [['sedan', 12.0, -7.5, 91, '#4b5a66'], ['suv', 12.0, 7.4, 89, '#7c2f22'], ['hatchback', 49.0, 2.6, -90, '#b7b2a2'], ['pickup', 23.9, -12.4, -91, '#2f463c'], ['sedan', 37.1, 10.0, 90, '#8a7d4a'], ['van', 17.75, 28.0, 180, '#d4d1c6'], ['hatchback', 30.5, 28.0, 181, '#3f5574']]) kit.vehicle(kind, { pos: [x, R, z], rotY: r, color: c });
  for (const [t, x, z, s, r] of [['crack', 18, -10, 3.4, 30], ['crack', 43, 4, 3.6, 80], ['crack', 30, 21.5, 3.6, 10], ['stain', 20, 13, 4.4, 0], ['stain', 41, -15, 4, 60], ['oil', 43, 9, 2, 10], ['oil', 18, 18, 1.8, 0], ['tiremarks', 30.5, -14.5, [2.2, 6], 0], ['tiremarks', 41, -21, [2.2, 6], 50], ['leaves', 10.3, -13.6, 2.4, 0], ['leaves', 26, 12.2, 2.2, 0], ['leaves', 50.6, 6.6, 1.8, 40]]) kit.decal(t, { pos: [x, R, z], size: s, rot: r, opacity: 0.75 });
  for (const [x, z, s, r] of [[19.4, -3, [5.2, 3.2], 20], [43.6, -8.4, [4.6, 2.6], 80], [36.8, 21.6, [4.4, 2.6], 10], [14.2, 12.4, [3, 2], 0], [44.2, 13.4, [2.8, 1.8], 30], [27, -22, [4, 2.4], 0]]) kit.puddle({ pos: [x, R, z], size: s, rot: r });
  for (const x of [15.2, 45.6]) for (const z of [-21.6, 21.6]) if (!(x > 40 && z > 0)) kit.drain?.({ pos: [x, R, z], facing: 'n' });
  trolley(kit, [31.4, R, 13.6], 200); roadBarrier(kit, [24.6, R, 14.2], 14); roadBarrier(kit, [37.0, R, -15.0], -8);
  sofa(kit, [38.4, R, 30.1], 0); kit.prop('crate', { standIn: true, pos: [36.7, R, 29.4], rotY: 30, size: 0.6 });
  kit.sign({ text: 'ROOF PARKING\nCLOSES AT DUSK', pos: [30.5, R + 0.75, 11.52], facing: 's', style: 'info', height: 0.4, width: 1.4 });
  kit.box({ size: [2.4, SLAB, 0.2], pos: [LIFT[0] - 0.0, R - SLAB, 26.88], mat: 'concrete', collide: false, faces: F.NY });
}
export const ROOF_X = [X0, X1];
