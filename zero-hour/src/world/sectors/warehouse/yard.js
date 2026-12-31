// Pier 9 yard: the perimeter and the gate on Harbor Street, the gatehouse, the sentry checkpoint, trailers at the
// docks, container stacks (the stack on Warehouse A's south wall is the way to the roof), the container maze on
// the south apron, sodium lamps, puddles, and the mission anchors, spawn points and cover outside the buildings.
import { C, SODIUM, container, step, trailer, load, forklift } from './parts.js';

export function buildYard(kit, G, { A, B, GATEHOUSE }) {
  const L = kit.LOT, F = kit.F, rnd = kit.rng('pier9-yard');
  const BLOCK = { y0: L, height: 3.2, thick: 0.3, mat: 'concrete_block', cap: true };

  // ---- perimeter ------------------------------------------------------------------------------------------
  kit.wall({ from: [B[2], 50.15], to: [-64.3, 50.15], ...BLOCK });
  kit.wall({ from: [-55.7, 50.15], to: [A[0], 50.15], ...BLOCK });
  for (const x of [-64.3, -55.7]) { kit.box({ size: [0.62, 3.7, 0.62], pos: [x, L, 50.15], mat: 'concrete' }); kit.light({ kind: 'hazard', pos: [x, L + 3.78, 50.15], color: 0xff8a1a }); }
  kit.door({ id: 'warehouse.gate', type: 'gate', pos: [-60, L, 50.58], facing: 'n', width: 7.9, height: 2.5 });
  kit.fence({ path: [[-111.7, B[3]], [-111.7, 95.8]], height: 2.6, barbed: true });
  kit.fence({ path: [[-9.7, A[3]], [-9.7, 95.8]], height: 2.6, barbed: true });
  kit.sign({ text: 'PIER 9', pos: [-71, L + 2.3, 49.99], facing: 'n', style: 'stencil', height: 0.9, color: '#d9d5c8' });
  kit.sign({ text: 'CALDER PORT AUTHORITY\nWAREHOUSES A · B', pos: [-71, L + 1.35, 49.99], facing: 'n', style: 'stencil', height: 0.62, color: '#b9b5a8' });
  kit.sign({ text: 'AUTHORIZED VEHICLES ONLY\nALL DRIVERS REPORT TO GATEHOUSE', pos: [-51.2, L + 1.9, 49.99], facing: 'n', style: 'warning', height: 0.62 });
  kit.sign({ text: 'SITE SECURED BY\nCASTELLAN AUTOMATION', pos: [-48.3, L + 1.0, 49.99], facing: 'n', style: 'castellan', height: 0.46 });
  kit.light({ kind: 'wall', pos: [-62.2, L + 3.0, 49.95], facing: 'n', zone: 'warehouse', color: SODIUM, intensity: 30, range: 12 });
  kit.light({ kind: 'emergency', pos: [-57.4, L + 3.05, 49.96] });
  // the pavement strip in front of the wall, and where the mission starts
  kit.prop('barrier', { standIn: true, pos: [-66.5, L, 49.45], rotY: 4 }); kit.prop('cone', { standIn: true, pos: [-65.1, L, 49.3] }); kit.prop('cone', { standIn: true, pos: [-54.8, L, 49.35] });
  kit.decal('grime', { pos: [-50.5, L + 0.7, 49.985], normal: [0, 0, -1], size: [5, 1.4], opacity: 0.6 }); kit.decal('leak', { pos: [-70, L + 2.2, 49.985], normal: [0, 0, -1], size: [1.4, 2.6], opacity: 0.6 });
  kit.anchor('m3.start', [-50, L, 46.5], 111);
  kit.anchor('m3.handoff', [-66.5, L, 47.6], 180);

  // ---- gatehouse ----------------------------------------------------------------------------------------
  const [gx0, gz0, gx1, gz1] = GATEHOUSE;
  kit.room({ rect: GATEHOUSE, y0: L, height: 2.7, wall: { out: 'concrete_block', in: 'drywall', thick: 0.2 }, floor: 'tiles_floor', zone: 'warehouse', light: true,
    doors: [{ side: 'w', at: 2.9, width: 0.9, id: 'warehouse.gatehouse' }, { side: 's', at: 2.6, width: 0.9, type: 'open' }],
    windows: [{ side: 'w', at: 1.25, width: 1.5 }, { side: 'n', at: 2, width: 2.4 }, { side: 'e', at: 2, width: 1.2 }] });
  kit.slab({ rect: [gx0 - 0.35, gz0 - 0.35, gx1 + 0.35, gz1 + 0.35], y: L + 2.9, thick: 0.2, mat: 'roof_tar', map: false });
  kit.zone('warehouse.gatehouse', GATEHOUSE, { label: 'Gatehouse', ambience: 'interior', y0: 0, y1: 3, mapLabel: false });
  kit.prop('table_wood_01', { pos: [gx0 + 0.75, L, gz0 + 1.3], rotY: 90 }); kit.prop('locker_01', { pos: [gx1 - 0.5, L, gz0 + 0.6], rotY: 180 }); kit.prop('locker_01', { pos: [gx1 - 0.5, L, gz0 + 1.55], rotY: 90 });
  kit.box({ size: [0.5, 0.34, 0.08], pos: [gx0 + 0.55, L + 0.8, gz0 + 1.1], rotY: 60, mat: C.dark, collide: false }); kit.light({ kind: 'screen', pos: [gx0 + 0.9, L + 1.05, gz0 + 1.2], always: true, fixture: false });
  kit.log({ id: 'warehouse.gate', pos: [gx0 + 0.75, L + 0.8, gz0 + 1.75], title: 'Gatehouse log, Pier 9',
    text: '6:20 PM. Power went at eight minutes to six. The Castellan units did not stop with it.\n\nThey walked the yard twice, then one of them set a sentry down in the lane like it was placing a cone. Nobody told them to. I rang the Port Authority and got the hold tone.\n\nHale has the night crew up in the office over Warehouse A. I am locking the book in the desk and joining them. If you are reading this, the staff door code for B is on the foreman, not in here.' });
  kit.light({ kind: 'emergency', pos: [gx0 + 2, L + 2.5, gz0 + 2] });
  kit.sign({ text: 'GATEHOUSE', pos: [gx0 - 0.005, L + 2.35, gz0 + 2.9], facing: 'w', style: 'plate', height: 0.2 });

  // ---- the lane and the sentry checkpoint ---------------------------------------------------------------
  for (const z of [52.2, 96]) kit.box({ size: [7.6, 0.012, 0.5], pos: [-60, L, z === 96 ? 95.4 : z], mat: 'hazard_stripes', collide: false, faces: F.PY });
  for (const x of [-64, -56]) for (let z = 56; z < 94; z += 6) kit.box({ size: [0.14, 0.01, 3], pos: [x, L, z + 1.5], mat: C.yellow, collide: false, faces: F.PY });
  kit.sign({ text: 'STOP', pos: [-60, L + 0.012, 54.6], facing: 's', flat: true, style: 'stencil', height: 1.3, color: '#cfc9b4' });
  kit.box({ size: [1.7, 0.22, 1.7], pos: [-60, L, 64], mat: C.dark, surface: 'metal' }); kit.box({ size: [1.72, 0.08, 1.72], pos: [-60, L + 0.03, 64], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
  kit.spawn('m3.gate', 'turret', [-60, L + 0.22, 64], { yawDeg: 0 });
  kit.fence({ type: 'jersey', path: [[-63.8, 58.5], [-60.8, 58.5]], stripe: true }); kit.fence({ type: 'jersey', path: [[-59.4, 61], [-56.4, 61]], stripe: true });
  kit.prop('sandbags', { standIn: true, pos: [-62.4, L, 66.2], rotY: 20 }); kit.prop('sandbags', { standIn: true, pos: [-57.6, L, 66.4], rotY: -15 });
  kit.anchor('m3.patrol.n', [-58, L, 55.5]); kit.anchor('m3.patrol.e', [-52.5, L, 66]); kit.anchor('m3.patrol.s', [-61, L, 82]); kit.anchor('m3.patrol.w', [-70, L, 66]);
  kit.spawn('m3.gate', 'trooper', [-57.5, L, 57.5], { yawDeg: 20, patrol: ['m3.patrol.n', 'm3.patrol.e'] });
  kit.spawn('m3.gate', 'trooper', [-66, L, 72], { yawDeg: 0, patrol: ['m3.patrol.w', 'm3.patrol.s'] });
  kit.anchor('m3.gate', [-60, L, 54]); kit.anchor('m3.yard', [-61, L, 72]);

  // ---- Warehouse A's docks (yard side) ------------------------------------------------------------------
  trailer(kit, { pos: [-47.3, L, 74], rotY: 'e', length: 9, color: '#c9ccc9', label: 'CALDER FREIGHT' });
  kit.vehicle('truck', { pos: [-51.6, L, 58.2], rotY: 'w', color: '#d5d3cc', lights: 'hazard' });
  container(kit, -49.2, 62, 0, 'x', 1); container(kit, -49.2, 62, 1, 'x', 4);
  container(kit, -49.3, 80.2, 0, 'x', 0);
  for (const [x, z] of [[-48.2, 69.6], [-49.6, 69.9], [-48.4, 71.0]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.1 });
  for (const z of [55.6, 60.4, 63.6, 68.4, 71.6, 76.4]) kit.prop('bollard', { standIn: true, pos: [-46.6, L, z] });
  forklift(kit, { pos: [-53.2, L, 68.6], rotY: -70, pallet: true });

  // ---- west side of the lane: stacks in front of Warehouse B ----------------------------------------------
  container(kit, -76.6, 54.1, 0, 'z', 2); container(kit, -76.6, 54.1, 1, 'z', 3); container(kit, -74.0, 54.1, 0, 'z', 5); container(kit, -71.2, 54.5, 0, 'z', 1);
  step(kit, -72.9, L, 58.3, 1.0, 8); step(kit, -74.0, L + 2.59, 56.2, 0.9, 20);
  container(kit, -73.3, 78, 0, 'z', 4); container(kit, -70.7, 78, 0, 'z', 0); container(kit, -70.7, 78, 1, 'z', 2);
  step(kit, -69.0, L, 80.2, 1.0, -12);
  kit.prop('tire_stack', { standIn: true, pos: [-67.4, L, 74.9] }); kit.prop('generator', { standIn: true, pos: [-76.6, L, 74.4], rotY: 90 });
  for (const [x, z] of [[-68.4, 60.2], [-69.8, 60.5], [-68.9, 61.5]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.2 });

  // ---- south apron: the open trailer, the roof stack, the container maze ---------------------------------
  trailer(kit, { pos: [-49.2, L, 90.2], rotY: 'w', length: 9, color: '#8a9aa3', open: true });
  kit.cache({ id: 'warehouse.trailer', pos: [-41.6, L + 1.2, 90.2], facing: 'w', lock: null, loot: [{ kind: 'cell', amount: 16 }, { kind: 'credits', amount: 40 }] });
  load(kit, [-43.8, L + 1.2, 89.75], rnd, { maxH: 1.0, collide: true, kind: 0.1 });
  // the way up: one, two, three containers high against A's south wall, a crate at every step
  const SZ = A[3] + 1.36;
  container(kit, -32.0, SZ, 0, 'x', 3); container(kit, -25.9, SZ, 0, 'x', 0); container(kit, -25.9, SZ, 1, 'x', 5); container(kit, -19.8, SZ, 0, 'x', 2); container(kit, -19.8, SZ, 1, 'x', 1); container(kit, -19.8, SZ, 2, 'x', 4);
  step(kit, -35.75, L, SZ + 0.3, 1.0, 5); step(kit, -29.65, L + 2.59, SZ - 0.2, 1.0, -6); step(kit, -23.55, L + 5.18, SZ + 0.1, 1.0, 9); step(kit, -18.4, L + 7.77, SZ - 0.72, 0.6, 0);
  kit.sign({ text: 'ROOF ACCESS\nAUTHORIZED STAFF', pos: [-33.8, L + 1.7, SZ + 1.24], facing: 's', style: 'warning', height: 0.5 });
  kit.anchor('m3.roof', [-37.4, L, SZ + 1.6]); kit.anchor('m3.rooftop', [-19.8, 8.4, A[3] - 2.2]);
  // maze south of Warehouse B: long rows with gaps, stacked one to three high
  const rows = [[B[3] + 3.6, [-104.6, -98.5, -88.4, -82.3]], [B[3] + 8.4, [-101.2, -95.1, -85.0, -78.9, -72.8]]];
  rows.forEach(([z, xs], r) => xs.forEach((x, i) => { const n = 1 + ((i * 2 + r * 3 + (x < -90 ? 1 : 0)) % 3); for (let t = 0; t < n; t++) container(kit, x, z, t, 'x', i + r * 2 + t); }));
  step(kit, -91.9, L, B[3] + 3.6, 1.0, 12); step(kit, -90.6, L, B[3] + 8.6, 1.1, -8); step(kit, -107.9, L, B[3] + 8.2, 1.0, 0);
  kit.barrelFire({ pos: [-92.2, L, B[3] + 6.1] });
  kit.prop('pallet', { standIn: true, pos: [-93.6, L, B[3] + 6.4], rotY: 30 }); kit.prop('tire_stack', { standIn: true, pos: [-90.9, L, B[3] + 5.7] });
  kit.scatter(['barrel', 'pallet', 'cardboard_box'], { area: [-110, B[3] + 1, -66, 95], count: 9, seed: 'pier9-apron', avoid: [[-108, B[3] + 2.2, -79, B[3] + 9.8]] });
  kit.cover([-66.5, L, 88]); kit.cover([-58, L, 86.5]); kit.cover([-67.5, L, 62]); kit.cover([-54.5, L, 62]); kit.cover([-75.2, L, 58.5]); kit.cover([-52.6, L, 79]); kit.cover([-61.5, L, 59.2]); kit.cover([-72, L, 82]);

  // the open middle: a battery light tower by the generator, reels, drops nobody came back for
  const TX = -75.2, TZ = 75.6;
  kit.box({ size: [0.9, 0.5, 0.9], pos: [TX, L, TZ], mat: C.yellow, surface: 'metal' }); kit._strut(kit.mat(C.dark), [TX, L + 0.5, TZ], [TX, L + 5.4, TZ], 0.09, 0.09, false);
  for (const s of [-1, 1]) kit._strut(kit.mat(C.dark), [TX + s * 0.9, L, TZ - s * 0.9], [TX, L + 0.6, TZ], 0.07, 0.07, false);
  kit.box({ size: [0.16, 0.42, 1.3], pos: [TX + 0.08, L + 5.2, TZ], mat: C.steel, collide: false });
  kit.light({ kind: 'flood', pos: [TX + 0.22, L + 5.3, TZ], dir: [0.82, -0.34, -0.12], always: true, color: 0xffe2b4, intensity: 150, range: 30, pool: 0 });
  for (const [x, z, r] of [[-67.4, 83.6, 20], [-66.0, 84.8, 75], [-51.6, 87.0, 40]]) kit.prop('cable_reel', { standIn: true, pos: [x, L, z], rotY: r });
  for (const [x, z] of [[-55.0, 71.8], [-54.2, 73.2], [-68.2, 66.2], [-84.6, 93.4], [-52.8, 92.8]]) load(kit, [x, L, z], rnd, { collide: true, maxH: 1.1 });
  kit.fence({ type: 'jersey', path: [[-66.4, 76.4], [-63.6, 76.4]], stripe: true });
  kit.prop('pallet', { standIn: true, pos: [-56.4, L, 81.4], rotY: 14 }); kit.prop('pallet', { standIn: true, pos: [-56.3, L + 0.14, 81.5], rotY: 32 }); kit.prop('cone', { standIn: true, pos: [-63.0, L, 77.4] }); kit.prop('cone', { standIn: true, pos: [-66.9, L, 77.2] });
  for (const [t, x, z, s] of [['tiremarks', -61.5, 88, 6], ['tiremarks', -56, 69, 5], ['stain', -65, 80, 3.6], ['crack', -58, 83, 4], ['grime', -61, 72, 4], ['stain', -70, 92, 3.4]]) kit.decal(t, { pos: [x, L, z], size: s, rot: rnd() * 360, opacity: 0.85 });

  // ---- light: sodium lamps on the warehouse power zone, a little that is always there ---------------------
  for (const [x, z, r] of [[-66.2, 68, 'e'], [-53.8, 84.5, 'w'], [-77.2, 90.5, 'e'], [-100, 93.6, 'n'], [-30, 93.2, 'n']]) kit.streetLamp({ pos: [x, L, z], rotY: r, style: 'cobra', zone: 'warehouse', color: SODIUM, height: 7.6 });
  kit.streetLamp({ pos: [-55.3, L, 56.6], rotY: 'w', style: 'cobra', zone: 'warehouse', color: SODIUM, height: 7.6, always: true, flicker: 'buzz', intensity: 110 });
  for (const [x, z] of [[-60.5, 70], [-66, 86], [-55, 92.5], [-72.5, 64], [-84, 93.5], [-50.5, 66.5], [-63, 55.5], [-40, 93.8], [-96, 88.8], [-58.2, 78]]) kit.puddle({ pos: [x, L, z], size: [2.2 + rnd() * 2.6, 1.3 + rnd() * 1.6], rot: rnd() * 180 });
  for (const [t, x, z, s] of [['oil', -52, 60.5, 2.2], ['oil', -50.5, 75.6, 2.6], ['tiremarks', -60, 76, 6], ['tiremarks', -58.5, 60, 5], ['crack', -66, 91, 4], ['crack', -74, 68, 3.5], ['stain', -86, 87.5, 3], ['stain', -62, 66, 3.4], ['grime', -70, 84, 4], ['oil', -45, 90, 2.4]]) kit.decal(t, { pos: [x, L, z], size: s, rot: rnd() * 360, opacity: 0.8 });
  kit.emitter({ kind: 'steam', pos: [-78.6, L + 0.1, 68.4], rate: 3, alpha: 0.12 });

  // ---- free roam: patrol anchors and ambient machines, and the yard waves of Mission 3 --------------------
  kit.anchor('warehouse.patrol.1', [-60, L, 60]); kit.anchor('warehouse.patrol.2', [-62, L, 90]); kit.anchor('warehouse.patrol.3', [-90, L, 93.4]); kit.anchor('warehouse.patrol.4', [-40, L, 93]);
  kit.spawn('ambient.warehouse', 'drone', [-62, L + 4, 76], { patrol: ['warehouse.patrol.1', 'warehouse.patrol.2', 'warehouse.patrol.4'] });
  kit.spawn('ambient.warehouse', 'hound', [-88, L, 93.4], { patrol: ['warehouse.patrol.3', 'warehouse.patrol.2'] });
  kit.spawn('ambient.warehouse', 'trooper', [-58, L, 88], { patrol: ['warehouse.patrol.2', 'warehouse.patrol.1'] });
  kit.spawn('m3.yard1', 'hound', [-66, L, 93], { yawDeg: 0 }); kit.spawn('m3.yard1', 'hound', [-57.5, L, 94], { yawDeg: 0 }); kit.spawn('m3.yard1', 'drone', [-71, L + 6, 88], { yawDeg: 0 });
  kit.spawn('m3.yard2', 'hound', [-74.6, L, 59.5], { yawDeg: -90 }); kit.spawn('m3.yard2', 'hound', [-79.5, L, 88], { yawDeg: -90 }); kit.spawn('m3.yard2', 'drone', [-80, L + 10.5, 70], { yawDeg: -90 }); kit.spawn('m3.yard2', 'drone', [-62, L + 9, 53], { yawDeg: 180 });
}
