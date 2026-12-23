// Helix Control, outside: ground, perimeter, the plaza on Kessler (dry fountain, flagpoles, planters, the Helix
// sign), the lawn, the staff car park, the service yard on Marrow and the office blocks that wrap the core drum.
import { RECT, L, BLOCK, CX, CZ, R, DRUM_T, DRUM_TOP, NSEG, DA, ZA, MAT, RED, AMBER, WARM, ring, segStart, glow, planter, benchSeat } from './shared.js';

const TOP = 9.75;                                           // roof level of the three office blocks round the drum
const DRUM_SQ = [67, CZ - R - DRUM_T, CX + R + DRUM_T, CZ + R + DRUM_T];

export function buildSite(kit, G) {
  const c = kit.core, F = kit.F;
  const PLAZA = [9, -110, 42, -70], LAWN = [9, -128, 42, -110], PARK = [9, -70, 42, -49], YARD = [42, -62, 112, -49];

  // ---- ground: one slab per surface, cut round the block and the drum (their floors are their own) ----------
  kit.ground({ rect: RECT, mat: 'concrete', holes: [PLAZA, LAWN, PARK, YARD, BLOCK, DRUM_SQ] });
  kit.ground({ rect: PLAZA, mat: MAT.pave });
  kit.ground({ rect: LAWN, mat: 'grass' });
  kit.ground({ rect: PARK, mat: 'asphalt' });
  kit.ground({ rect: YARD, mat: 'asphalt' });

  // ---- perimeter ---------------------------------------------------------------------------------------------
  const fence = (path, gaps) => kit.fence({ type: 'bars', path, height: 2.6, gaps });
  fence([[9.15, -127.85], [9.15, -100.3]]); fence([[9.15, -79.7], [9.15, -49.15]]);
  fence([[9.15, -127.85], [42, -127.85]]);
  fence([[9.15, -49.15], [111.85, -49.15]], [[47.55, 54.15]]);
  fence([[111.85, -62], [111.85, -49.15]]);
  // gate pylons on Kessler: two slabs of pale concrete carrying the name
  for (const [z0, z1, s] of [[-100.3, -98, -1], [-82, -79.7, 1]]) {
    kit.box({ size: [1.0, 3.6, z1 - z0], pos: [9.6, L, (z0 + z1) / 2], mat: MAT.white });
    kit.box({ size: [1.08, 0.12, z1 - z0 + 0.08], pos: [9.6, L + 3.6, (z0 + z1) / 2], mat: MAT.dark, collide: false });
    glow(kit, 'always', 0xbfe6ff, (em) => c.box(em, 9.08, L + 0.5, (z0 + z1) / 2, 0.03, 0.05, z1 - z0 - 0.3, 0, F.ALL));
    kit.light({ kind: 'sign', pos: [8.6, L + 1.2, (z0 + z1) / 2], always: true, color: 0xbfe6ff, intensity: 8, range: 6, fixture: false, pool: 2.4 });
    kit.sign({ text: s < 0 ? 'HELIX' : 'CONTROL', pos: [9.085, L + 2.35, (z0 + z1) / 2], facing: 'w', style: 'neon', color: '#cfeaff', height: 0.62, width: 2.0, zone: 'always', light: false });
    kit.sign({ text: s < 0 ? 'PORT CALDER GRID AUTHORITY' : 'DISTRICT OPERATIONS CENTRE', pos: [9.085, L + 1.5, (z0 + z1) / 2], facing: 'w', style: 'plate', height: 0.16, width: 1.9 });
  }
  // bollards across the plaza mouth (people walk through, vehicles do not)
  for (let z = -96.5; z <= -83.4; z += 2.6) { if (Math.abs(z + 90) < 1.4) continue; kit.cylinder({ pos: [9.6, L, z], radius: 0.14, height: 0.9, mat: MAT.dark, segs: 8 }); glow(kit, 'always', AMBER, (em) => c.cyl(em, [9.6, L + 0.74, z], [9.6, L + 0.8, z], 0.146, 0.146, { segs: 8, caps: 0 })); }
  // service gate on Marrow
  for (const x of [56.7, 63.3]) kit.box({ size: [0.6, 3.0, 0.6], pos: [x, L, -49.3], mat: MAT.white });
  kit.door({ id: 'control.gate', pos: [60, L, -49.3], facing: 's', width: 6, height: 2.6, type: 'gate', look: 'bars', needs: 'story.helix_open' });
  kit.sign({ text: 'HELIX CONTROL\nSERVICE ENTRANCE', pos: [56.7, L + 2.2, -48.98], facing: 's', style: 'plate', height: 0.4, width: 0.56 });
  kit.sign({ text: 'DELIVERIES REPORT TO DOCK 1', pos: [63.3, L + 2.2, -48.98], facing: 's', style: 'plate', height: 0.2, width: 0.56 });
  kit.light({ kind: 'emergency', pos: [56.7, L + 3.1, -49.3], zone: ZA, always: false, intensity: 22, range: 10 });
  kit.light({ kind: 'emergency', pos: [63.3, L + 3.1, -49.3], zone: ZA, always: false, intensity: 22, range: 10 });

  plaza(kit, G);
  lawn(kit, G);
  yard(kit, G);
  blocks(kit, G);
}

// ---- the plaza ------------------------------------------------------------------------------------------------
function plaza(kit, G) {
  const c = kit.core, F = kit.F;
  // the axis from the street to the doors: a darker runner with a steel edge, and guide lights that run on batteries
  kit.box({ size: [31.6, 0.012, 4.4], pos: [25.8, L, -90], mat: MAT.paveDark, collide: false, faces: F.PY });
  for (const z of [-92.25, -87.75]) kit.box({ size: [31.6, 0.02, 0.08], pos: [25.8, L, z], mat: 'steel_brushed', collide: false, faces: F.NOBOTTOM });
  for (let x = 12.5; x < 41; x += 5.2) for (const z of [-92.6, -87.4]) {
    if (Math.abs(x - 24) < 5.5) continue;
    glow(kit, 'always', AMBER, (em) => c.box(em, x, L + 0.02, z, 0.5, 0.012, 0.1, 0, F.NOBOTTOM));
    kit.light({ kind: 'hazard', pos: [x, L + 0.25, z], always: true, flicker: null, intensity: 3, range: 4, fixture: false, glow: 0.25, pool: 1.2 });
  }

  // the dry fountain: a ring basin, a stained floor, and the double helix standing where the water used to rise
  const fx = 24, fz = -90, rim = c.mat(MAT.white);
  const N = 28;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, x = fx + Math.cos(a) * 4.3, z = fz + Math.sin(a) * 4.3;
    c.box(rim, x, L + 0.3, z, 0.5, 0.6, 1.0, -a, F.NOBOTTOM); c.colBox(x, L + 0.3, z, 0.5, 0.6, 1.0, -a, 'concrete');
  }
  kit.cylinder({ pos: [fx, L, fz], radius: 4.1, height: 0.1, mat: 'concrete_dirty', segs: 28, caps: 2 });
  kit.cylinder({ pos: [fx, L + 0.1, fz], radius: 1.5, height: 0.5, mat: MAT.white, segs: 20 });
  kit.cylinder({ pos: [fx, L + 0.6, fz], radius: 0.9, height: 0.35, mat: MAT.dark, segs: 16 });
  for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.3; kit.cylinder({ pos: [fx + Math.cos(a) * 2.8, L + 0.1, fz + Math.sin(a) * 2.8], radius: 0.09, height: 0.16, mat: 'steel_brushed', segs: 6, collide: false }); }
  for (const ph of [0, Math.PI]) {
    const path = []; for (let k = 0; k <= 26; k++) { const t = k / 26, a = ph + t * Math.PI * 2.5; path.push([fx + Math.cos(a) * 0.62, L + 0.95 + t * 4.6, fz + Math.sin(a) * 0.62]); }
    kit.pipe({ path, radius: 0.07, mat: 'chrome', flanges: false, collide: false, segs: 6 });
  }
  for (let k = 1; k < 13; k++) { const t = k / 13, a = t * Math.PI * 2.5, y = L + 0.95 + t * 4.6; kit.pipe({ path: [[fx + Math.cos(a) * 0.6, y, fz + Math.sin(a) * 0.6], [fx - Math.cos(a) * 0.6, y, fz - Math.sin(a) * 0.6]], radius: 0.025, mat: 'steel_brushed', flanges: false, collide: false, segs: 5 }); }
  c.colBox(fx, L + 3.3, fz, 1.3, 4.8, 1.3, 0, 'metal');
  kit.decal('stain', { pos: [fx - 1.6, L + 0.105, fz + 1.2], size: 3.4 }); kit.decal('leaves', { pos: [fx + 1.8, L + 0.105, fz - 1.4], size: 2.6 }); kit.decal('crack', { pos: [fx + 0.4, L + 0.105, fz + 2.6], size: 2.2 });
  kit.sign({ text: 'FOUNTAIN OFF\nWATER SERVICE SUSPENDED', pos: [fx - 4.86, L + 0.36, fz], facing: 'w', style: 'info', height: 0.3, width: 0.9 });
  kit.light({ kind: 'post', pos: [fx, L + 0.9, fz - 2.2], color: 0xcfe8ff, intensity: 60, range: 12, fixture: false, pool: 4 });
  kit.light({ kind: 'emergency', pos: [fx, L + 1.0, fz + 1.2], zone: ZA, always: false, intensity: 16, range: 9, fixture: false, pool: 3 });

  // flagpoles north of the axis; the flags hang still
  const flags = ['#e9eef2', '#2a5d8a', '#c8361f'];
  flags.forEach((col, i) => {
    const x = 13.2, z = -102 - i * 2.6;
    kit.cylinder({ pos: [x, L, z], radius: 0.16, height: 0.3, mat: MAT.white, segs: 10 });
    kit.cylinder({ pos: [x, L + 0.3, z], radius: 0.06, radiusTop: 0.04, height: 9.2, mat: 'steel_brushed', segs: 8 });
    kit.cylinder({ pos: [x, L + 9.5, z], radius: 0.09, height: 0.1, mat: 'chrome', segs: 8, collide: false });
    c.flags({ shadow: true }, () => { c.box(c.mat({ name: 'fabric', color: col }), x + 0.16, L + 8.0, z, 0.26, 2.6, 0.05, 0.25, F.ALL); c.box(c.mat({ name: 'fabric', color: col }), x + 0.34, L + 7.7, z + 0.04, 0.2, 2.1, 0.04, -0.3, F.ALL); });
  });
  kit.sign({ text: 'HELIX   PORT CALDER   CASTELLAN AUTOMATION', pos: [13.2, L + 0.02, -100.4], facing: 's', flat: true, style: 'stencil', height: 0.14, width: 3.4, color: '#3c4248' });

  // long planters and benches down both edges, and the lamps that come back with the power
  for (const z of [-107.6, -72.4]) {
    for (const x of [16.5, 26, 35.5]) planter(kit, { pos: [x, L, z], size: [6.4, 1.5], h: 0.6, plants: [[-2.0, 0, 'bush_01'], [0.2, 0.1, 'bush_02'], [2.2, -0.1, 'bush_01']] });
    for (const x of [21.2, 30.8]) benchSeat(kit, { pos: [x, L, z + (z < -90 ? 2.0 : -2.0)], w: 2.6, mat: MAT.wood });
  }
  for (const [x, z] of [[18, -103], [33, -103], [18, -77], [33, -77]]) kit.streetLamp({ pos: [x, L, z], style: 'post' });
  for (const [x, z] of [[39.5, -96.5], [39.5, -83.5]]) planter(kit, { pos: [x, L, z], size: [1.4, 1.4], h: 0.9, plants: [[0, 0, 'potted_plant_01']], mat: MAT.dark });
  kit.prop('trash_can', { pos: [15.4, L, -84.6] }); kit.prop('trash_can', { pos: [36.5, L, -95.6] });
  kit.decal('leaves', { pos: [31, L + 0.01, -99], size: 3 }); kit.decal('stain', { pos: [15, L + 0.01, -93], size: 2.4 }); kit.decal('crack', { pos: [36, L + 0.01, -80], size: 2.8 });
  // a barricade the security units threw up inside the gate (cover on the heavy route)
  kit.prop('barrier', { pos: [14.5, L, -93.6], rotY: 80 }); kit.prop('barrier', { pos: [14.8, L, -86.2], rotY: 96 }); kit.prop('barrier', { pos: [31.5, L, -94.5], rotY: 70 }); kit.prop('barrier', { pos: [31.2, L, -85.5], rotY: 110 });
  kit.sign({ text: 'CASTELLAN SECURITY\nAREA CLOSED BY ORDER OF WARDEN', pos: [14.52, L + 0.62, -93.9], facing: 'w', style: 'castellan', height: 0.4, width: 1.3 });
  for (const p of [[14.9, L, -93.2], [15.2, L, -86.6], [19.2, L, -95.2], [19.2, L, -84.8], [28.6, L, -94.6], [28.6, L, -85.4], [31.9, L, -94], [31.6, L, -86], [37.6, L, -96.5], [37.6, L, -83.5]]) kit.cover(p);

  kit.anchor('m5.start', [7.2, L, -86.5], -75);
  kit.anchor('m5.plaza', [16, L, -90], -90);
  kit.anchor('m5.fountain', [24, L, -84.5], -90);
  kit.anchor('m5.frontdoor', [40.4, L, -90], -90);
  // the mission start: Grid Response left a kit bag and a lantern on the Kessler sidewalk
  kit.prop('medical_box_01', { pos: [6.6, L, -84.9], rotY: 20 }); kit.prop('toolbox_01', { pos: [7.4, L, -84.6], rotY: -30 }); kit.prop('cone', { pos: [6.2, L, -88.6] }); kit.prop('cone', { pos: [6.3, L, -91.4] });
  kit.light({ kind: 'hazard', pos: [6.9, L + 0.45, -84.8], always: true, intensity: 7, range: 6, glow: 0.4 });
}

// ---- the lawn (north-west) ---------------------------------------------------------------------------------------
function lawn(kit, G) {
  const c = kit.core, F = kit.F;
  kit.box({ size: [33, 0.3, 0.3], pos: [25.5, L, -110], mat: MAT.white });               // kerb between paving and grass
  kit.box({ size: [1.8, 0.02, 16], pos: [27, L, -118.5], mat: MAT.pave, collide: false, faces: F.NOBOTTOM });
  for (const [x, z] of [[14, -114.5], [21, -122], [33, -114], [38, -123], [15.5, -124.5]]) kit.prop('tree', { pos: [x, L, z] });
  for (const [x, z] of [[24.2, -116], [29.8, -121]]) benchSeat(kit, { pos: [x, L, z], rotY: 90, w: 2.2, mat: MAT.wood });
  kit.prop('bush_02', { pos: [11.5, L, -119], collide: false }); kit.prop('bush_01', { pos: [36, L, -118.5], collide: false }); kit.prop('weeds', { pos: [19, L, -117], collide: false });
  // staff memorial stone: something to read off the beaten path
  kit.box({ size: [1.6, 1.1, 0.4], pos: [27, L, -125.4], mat: MAT.shade });
  kit.sign({ text: 'HELIX GRID\nONE DISTRICT. ONE SWITCH.\nCOMMISSIONED BY THE PORT CALDER GRID AUTHORITY', pos: [27, L + 0.62, -125.19], facing: 's', style: 'plate', height: 0.62, width: 1.3 });
  kit.streetLamp({ pos: [27.8, L, -112.2], style: 'post' });
  kit.light({ kind: 'emergency', pos: [41.7, L + 3.3, -113], zone: ZA, always: false, intensity: 20, range: 10 });
  kit.decal('leaves', { pos: [24, L + 0.01, -113], size: 3.2 });
  for (const p of [[14.6, L, -114.5], [33.6, L, -114], [26, L, -125]]) kit.cover(p);
}

// ---- staff car park and the service yard on Marrow ---------------------------------------------------------------
function yard(kit, G) {
  const c = kit.core, F = kit.F, paint = c.mat({ name: 'concrete', color: '#d8d8d0' });
  kit.box({ size: [33, 0.3, 0.3], pos: [25.5, L, -70], mat: MAT.white });               // kerb between plaza and car park
  for (let i = 0; i <= 6; i++) kit.box({ size: [0.1, 0.008, 5], pos: [13 + i * 2.7, L, -66.9], mat: paint, collide: false, faces: F.PY });
  kit.vehicle('sedan', { pos: [14.4, L, -66.8], rotY: 180, color: '#3c4a57' });
  kit.vehicle('hatchback', { pos: [19.8, L, -66.6], rotY: 178, color: '#8a2d24' });
  kit.vehicle('suv', { pos: [27.9, L, -66.9], rotY: 184, color: '#d6d9da' });
  kit.sign({ text: 'STAFF PARKING\nPERMIT HOLDERS ONLY', pos: [21, L + 1.9, -69.78], facing: 's', style: 'info', height: 0.45, width: 1.4, backing: true });
  kit.streetLamp({ pos: [22, L, -57], style: 'post' }); kit.streetLamp({ pos: [36, L, -52], style: 'post' });
  // the lane from the gate to dock 1
  for (const x of [57.2, 62.8]) kit.box({ size: [0.12, 0.008, 12.4], pos: [x, L, -55.6], mat: paint, collide: false, faces: F.PY });
  kit.sign({ text: 'DOCK 1', pos: [60, L + 0.012, -58], facing: 's', flat: true, style: 'stencil', height: 1.0, width: 3.6, color: '#cfcfc6' });
  kit.vehicle('truck', { pos: [72.5, L, -55.4], rotY: 90, color: '#c9cdd0' });
  kit.vehicle('van', { pos: [49.5, L, -57.8], rotY: 96, color: '#e3e5e6', lights: 'hazard' });
  kit.prop('dumpster', { pos: [86, L, -60.4], rotY: 0 }); kit.prop('dumpster', { pos: [89.4, L, -60.4], rotY: 0 });
  kit.prop('pallet', { pos: [67.6, L, -60.3], rotY: 14 }); kit.prop('crate', { pos: [67.6, L + 0.15, -60.3], rotY: 30 }); kit.prop('crate', { pos: [69.1, L, -60.6], rotY: 4 });
  kit.prop('cable_reel', { pos: [79, L, -60.2], rotY: 90 }); kit.prop('generator', { pos: [95, L, -60.2], rotY: 0 }); kit.prop('barrel', { pos: [97.2, L, -60.6] }); kit.prop('barrel', { pos: [98, L, -60.1] });
  kit.prop('barrier', { pos: [55.2, L, -52.4], rotY: 40 }); kit.prop('barrier', { pos: [65.4, L, -53.2], rotY: -30 }); kit.prop('cone', { pos: [58.4, L, -51.6] }); kit.prop('cone', { pos: [61.9, L, -51.9] });
  kit.prop('utility_box', { pos: [44, L, -61.3], rotY: 0 }); kit.prop('ac_unit', { pos: [47.5, L, -61.2], rotY: 0 });
  kit.decal('oil', { pos: [71, L + 0.01, -55.6], size: 2.4 }); kit.decal('tiremarks', { pos: [60, L + 0.01, -54], size: [3, 7] }); kit.decal('stain', { pos: [87.6, L + 0.01, -58.6], size: 3 }); kit.puddle({ pos: [52.5, L, -53.5], size: [2.6, 1.6] });
  kit.emitter({ kind: 'steam', pos: [101.5, L + 0.2, -60.8] });
  for (const x of [52, 78, 100]) kit.light({ kind: 'emergency', pos: [x, L + 3.4, -61.82], zone: ZA, always: false, intensity: 22, range: 11 });
  for (const x of [58, 90]) kit.light({ kind: 'wall', pos: [x, L + 3.2, -61.86], facing: 's', intensity: 30, range: 12 });
  for (const p of [[50, L, -59.2], [55.6, L, -52.8], [65, L, -53.6], [70, L, -57.4], [75, L, -57.4], [86, L, -59], [68, L, -59.4], [14.4, L, -64.6], [27.9, L, -64.6]]) kit.cover(p);
  kit.anchor('m5.gate', [60, L, -46.6], 0);
  kit.anchor('m5.yard', [60, L, -56], 0);
  kit.anchor('m5.dock', [64.5, L, -60.6], 0);
}

// ---- the office blocks round the drum, and the drum's outside ---------------------------------------------------
function blocks(kit, G) {
  const c = kit.core, F = kit.F;
  kit.building({ rect: [42, -128, 67, -116], storeys: 3, facade: 'facade_office_glass', seed: 'helix-n1', sides: { s: 'blank' } });
  kit.building({ rect: [67, -128, 112, CZ - R - DRUM_T - 1.4], storeys: 3, facade: 'facade_office_glass', seed: 'helix-n2', sides: { s: 'blank' } });
  kit.building({ rect: [CX + R + DRUM_T + 1.4, CZ - R - DRUM_T - 1.4, 112, CZ + R + DRUM_T + 1.4], storeys: 3, facade: 'facade_office_glass', seed: 'helix-e', sides: { w: 'blank', n: false, s: false } });
  kit.building({ rect: [67, CZ + R + DRUM_T + 1.4, 112, -62], storeys: 3, facade: 'facade_office_glass', seed: 'helix-s', sides: { n: 'blank' }, ground: { doors: [{ side: 's', at: 30 }] } });
  // roof over the pockets between the blocks and the drum, with a hole the drum rises through
  const q = [67, CZ - R - DRUM_T - 1.4, CX + R + DRUM_T + 1.4, CZ + R + DRUM_T + 1.4], ro = R + DRUM_T + 0.05, roof = c.mat('roof_tar');
  const corners = [[q[2], q[1]], [q[2], q[3]], [q[0], q[3]], [q[0], q[1]]];                 // NE, SE, SW, NW (clockwise from north-east)
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI / 2, pts = [[corners[k][0], TOP, corners[k][1]]];
    const mid = (a) => { const p = ring(a, ro, TOP); return p; };
    // edge midpoints: north (theta 0), east, south, west
    const e0 = [[CX, TOP, q[1]], [q[2], TOP, CZ], [CX, TOP, q[3]], [q[0], TOP, CZ]];
    const start = e0[k], end = e0[(k + 1) % 4];
    const arc = []; for (let i = 0; i <= 8; i++) arc.push(mid(a0 + (i / 8) * Math.PI / 2));
    // fan from the corner: corner, start edge point, arc..., end edge point (counter-clockwise seen from above)
    const poly = [pts[0], end, ...arc.slice().reverse(), start];
    for (let i = 1; i < poly.length - 1; i++) c.poly(roof, [poly[0], poly[i], poly[i + 1]]);
  }
  // the drum's outside above the roofs: pale panels, a dark band and a ring of light
  const out = R + DRUM_T, wall = c.mat(MAT.white), band = c.mat(MAT.band);
  for (let i = 0; i < NSEG; i++) {
    const a0 = segStart(i), a1 = a0 + DA, p0 = ring(a0, out + 0.04), p1 = ring(a1, out + 0.04);
    c.quad(band, [p0[0], DRUM_TOP - 2.2, p0[2]], [p1[0], DRUM_TOP - 2.2, p1[2]], [p1[0], DRUM_TOP - 1.5, p1[2]], [p0[0], DRUM_TOP - 1.5, p0[2]], { double: true });
    for (const [zone, hex, y] of [[ZA, RED, DRUM_TOP - 1.95], ['control', WARM, DRUM_TOP - 1.75]]) glow(kit, zone, hex, (em) => { const g0 = ring(a0, out + 0.07), g1 = ring(a1, out + 0.07); c.quad(em, [g0[0], y - 0.09, g0[2]], [g1[0], y - 0.09, g1[2]], [g1[0], y + 0.09, g1[2]], [g0[0], y + 0.09, g0[2]], { double: true }); });
  }
  // drum cap
  const cap = []; for (let i = 0; i < NSEG; i++) cap.push(ring(segStart(i), out + 0.1, DRUM_TOP + 0.02));
  for (let i = 1; i < NSEG - 1; i++) c.poly(roof, [cap[0], cap[i + 1], cap[i]]);
  for (const a of [0.4, 2.5, 4.6]) kit.light({ kind: 'beacon', pos: ring(a, out - 0.4, DRUM_TOP + 0.5) });
  kit.sign({ text: 'HELIX', pos: [CX - out - 0.12, DRUM_TOP - 3.6, CZ], facing: 'w', style: 'neon', color: '#cfeaff', height: 1.5, width: 3.1, zone: 'always', light: false });
  void wall; void G;
}
