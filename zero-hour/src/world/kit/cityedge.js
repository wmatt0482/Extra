// ZERO HOUR - the city beyond the playable edge (KIT stream), built by the `streets` sector:
// the blocks that wall in Tanner Row and Foundry Lane, the Skyway along the north edge, the lots outside
// the fences and the skyline that sells a larger city in the fog (skyline.js). Nothing here is reachable on foot.
import * as THREE from 'three';
import { FACADES as STYLES } from './buildings.js';
import { STOREY, LOT } from './solids.js';
import { createSkyline } from './skyline.js';

const N = -128, QS = 104, DEPTH = 16;
const FACADES = ['facade_brick_apartments', 'facade_brick_old', 'facade_stucco', 'facade_office_concrete', 'facade_industrial', 'facade_office_glass'];
const SHOPS = ['TANNER HARDWARE', 'ROW LAUNDRY', 'HALF MOON DINER', 'PIER PAWN', 'SALT AND RYE BAKERY', 'FOUNDRY TOOLS', 'BLUE HERON BOOKS', 'KITE NOODLES',
  'OTTO KEYS', 'BRINE COFFEE', 'ANCHOR BARBER', 'TIDE CYCLES', 'LOWLIGHT RECORDS', 'NINE PIER TACKLE'];
const CARS = ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'sedan'];

// Rooftop units of the 20 edge blocks, north to south, west row first: [stair head], [water tank], [condensers], [ducts],
// each a list of x, z pairs in centimetres from the street front and the north end of the block. They collide.
const ROOFS = [
  [[887, 606], [], [976, 941, 1197, 867], [762, 752]], [[744, 590], [], [473, 1852, 713, 864, 736, 754, 1021, 1989], []],
  [[772, 1140], [1342, 378], [658, 251, 897, 804], [824, 206]], [[562, 1797], [], [1095, 880, 1157, 1295, 1180, 1473], []],
  [[568, 1326], [669, 2168], [257, 1158, 1146, 1471], [245, 1738]], [[649, 1614], [], [457, 1632, 691, 1263, 809, 281], []],
  [[599, 423], [954, 1071], [612, 1357, 1038, 249], []], [[1204, 1077], [], [339, 1341, 935, 523, 972, 826, 978, 1117], [388, 1548]],
  [[519, 589], [], [380, 878, 417, 566, 1365, 1453], [519, 320]], [[360, 528], [], [460, 853, 753, 735, 942, 1457, 1072, 796], [1393, 1085]],
  [[690, 1380], [600, 1388], [688, 274, 1112, 845], []], [[1232, 1159], [524, 1115], [921, 401, 1074, 211], [1240, 657]],
  [[1266, 713], [], [370, 1809], [426, 1420]], [[832, 923], [], [538, 1113, 724, 705, 1378, 878], [274, 1310]],
  [[768, 1616], [], [476, 1597, 1029, 1196, 1076, 566], [1300, 245]], [[940, 1876], [720, 1040], [327, 1549, 382, 1187, 491, 1164, 588, 1430], []],
  [[954, 501], [], [253, 859], [749, 757]], [[604, 380], [], [651, 446, 780, 1000], [1341, 963]],
  [[1050, 1153], [], [861, 1023, 1377, 544], [619, 725]], [[396, 525], [], [509, 789, 713, 1198, 1010, 603], []],
];

/** Sill and head courses that run the length of a storey: they replace a sill and a lintel box on every window. */
function courses(kit, x, face, za, zb, storeys, ground, st) {
  if (st.sillTrim === false) return;
  const { core, F } = kit, trim = core.mat(st.trim), px = x + face * 0.045, sides = (face > 0 ? F.PX : F.NX) | F.PY | F.NY;
  for (let s = 0; s < storeys - 1; s++) {
    const y = LOT + ground + s * STOREY + st.sill, h = Math.min(st.win[1], STOREY - st.sill - 0.35);
    core.box(trim, px, y - 0.05, (za + zb) / 2, 0.09, 0.1, zb - za, 0, sides);
    if (st.lintel !== false) core.box(trim, x + face * 0.02, y + h + 0.1, (za + zb) / 2, 0.04, 0.2, zb - za, 0, sides);
  }
}

/** Solid blocks (x 124 to 140 on each side) with shopfronts onto the side streets. */
function edgeBlocks(kit) {
  const { core } = kit, rnd = kit.rng('cityedge.blocks'), hull = []; let shop = 0, n = 0;
  for (const s of [-1, 1]) {
    const xi = s * 124, xo = s * 140, street = s < 0 ? 'e' : 'w', back = s < 0 ? 'w' : 'e';
    for (const [za, zb, openN, openS] of [[N, -49, true, true], [-31, 31, true, true], [49, QS, true, false]]) {
      const row = []; let z = za;
      while (z < zb - 0.01) {
        let w = 15 + Math.floor(rnd() * 4) * 3; if (zb - z - w < 13) w = zb - z;
        const first = z === za, last = z + w >= zb - 0.01, storeys = 3 + Math.floor(rnd() * 4), facade = FACADES[Math.floor(rnd() * (storeys > 4 ? 6 : 5))];
        const shopOk = facade !== 'facade_industrial' && facade !== 'facade_office_glass' && rnd() < 0.72;
        const ground = shopOk ? { storefronts: [{ side: street, at: w / 2, width: Math.min(9, w - 5), name: SHOPS[shop++ % SHOPS.length], awning: rnd() < 0.6, neon: rnd() < 0.3 }] }
          : { doors: [{ side: street, at: 3 + rnd() * (w - 6), width: 1.1 }] };
        const gH = shopOk ? 3.9 : STOREY; row.push({ z, w, storeys, facade, ground, gH, top: LOT + gH + (storeys - 1) * STOREY, n: first && openN, s: last && openS });
        z += w;
      }
      row.forEach((b, i) => {
        // party walls are built only where they rise above the neighbour; nobody can see the back of the block
        const above = (o) => (o && o.top > b.top - 0.4 ? false : 'blank'), sides = { [back]: false }, st = STYLES[b.facade];
        if (!b.n) sides.n = above(row[i - 1]); if (!b.s) sides.s = above(row[i + 1]);
        core.flags({ shadow: false }, () => {
          kit.building({ rect: s < 0 ? [xo, b.z, xi, b.z + b.w] : [xi, b.z, xo, b.z + b.w], storeys: b.storeys, facade: { ...st, lintel: false, sillTrim: false }, zone: 'streets', seed: `edge${s}${b.z}`, sides, rooftop: false, ground: b.ground });
          courses(kit, xi, -s, b.z, b.z + b.w, b.storeys, b.gH, st);
          roofline(kit, xi, s, b, ROOFS[n++]);
        });
        // the parapets that are not drawn still collide
        const mid = s * (124 + DEPTH / 2), wall = core.surfaceOf(st.wall), py = b.top + 0.45;
        core.colBox(s * (124 + DEPTH - 0.125), py, b.z + b.w / 2, 0.25, 0.9, b.w - 0.5, 0, wall);
        if (sides.n === false) core.colBox(mid, py, b.z + 0.125, DEPTH, 0.9, 0.25, 0, wall);
        if (sides.s === false) core.colBox(mid, py, b.z + b.w - 0.125, DEPTH, 0.9, 0.25, 0, wall);
        hull.push([s * (124 + DEPTH / 2 + 0.15), (b.top + 0.9) / 2, b.z + b.w / 2, DEPTH - 0.3, b.top + 0.9, b.w]);
      });
    }
  }
  shadowHull(kit, hull);
}

/** Rooftop units, seen over the parapet from the street and from the garage roof. Only the faces that can be seen are drawn. */
function roofline(kit, xi, s, b, [stair, tank, cond, duct]) {
  const { core, F } = kit, y = b.top, vis = F.PY | F.PZ | F.NZ | (s < 0 ? F.PX : F.NX), dark = core.mat({ name: 'metal_painted', color: '#25282c', roughness: 0.6 }), grey = core.mat({ name: 'metal_painted', color: '#8d918f', roughness: 0.6 });
  const each = (list, fn) => { for (let i = 0; i < list.length; i += 2) fn(xi + s * list[i] / 100, b.z + list[i + 1] / 100); };
  each(stair, (x, z) => {
    core.box(core.mat('concrete'), x, y + 1.25, z, 3, 2.5, 3.4, 0, vis); core.box(core.mat('concrete'), x, y + 2.56, z, 3.3, 0.12, 3.7, 0, vis | F.NY);
    core.box(dark, x - s * 1.52, y + 1.05, z, 0.04, 2.1, 0.95, 0, s < 0 ? F.PX : F.NX); core.colBox(x, y + 1.25, z, 3, 2.5, 3.4, 0, 'concrete');
  });
  each(cond, (x, z) => { core.box(grey, x, y + 0.5, z, 1.3, 1, 0.9, 0, vis); core.colBox(x, y + 0.5, z, 1.3, 1, 0.9, 0, 'metal'); });
  each(duct, (x, z) => { core.box(grey, x, y + 0.25, z, 2.2, 0.5, 0.5, 0, vis); core.colBox(x, y + 0.25, z, 2.2, 0.5, 0.5, 0, 'metal'); });
  each(tank, (x, z) => {
    for (const dz of [-0.9, 0.9]) for (const dx of [-0.9, 0.9]) core.box(dark, x + dx, y + 1.1, z + dz, 0.14, 2.2, 0.14, 0, vis & ~F.PY);
    core.cyl(core.mat('wood_planks'), [x, y + 2.2, z], [x, y + 4.8, z], 1.4, 1.35, { segs: 12, caps: 0 }); core.cyl(core.mat({ name: 'metal_painted', color: '#4a4440', roughness: 0.6 }), [x, y + 4.8, z], [x, y + 5.6, z], 1.5, 0.05, { segs: 12, caps: 0 });
    core.colBox(x, y + 2.4, z, 2.4, 4.8, 2.4, 0, 'wood');
  });
}

/** One closed box per block, drawn only into the sun shadow map, so the facades' thousands of faces need not be. */
function shadowHull(kit, list) {
  const g = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), p = [], idx = []; mat.name = 'kit:edge-hull';
  const pa = g.attributes.position; list.forEach(([x, y, z, sx, sy, sz], k) => { for (let i = 0; i < pa.count; i++) p.push(x + pa.getX(i) * sx, y + pa.getY(i) * sy, z + pa.getZ(i) * sz); for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + k * pa.count); });
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); h.setIndex(idx); g.dispose();
  const mesh = new THREE.Mesh(h, mat); mesh.name = 'kit:edge-hull'; mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; kit.core.root.add(mesh);
}

/** Lots outside the fences, so nothing looks out onto empty space. */
function outskirts(kit) {
  const lot = { y: 0.15, thick: 0.3, mat: 'concrete_dirty', collide: false, map: false, faces: kit.F.PY };
  for (const s of [-1, 1]) for (const [za, zb] of [[N, -49], [-31, 31], [49, QS]]) kit.slab({ rect: s < 0 ? [-340, za, -140, zb] : [140, za, 340, zb], ...lot });
  kit.slab({ rect: [-340, -300, 340, -152], ...lot });
  kit.slab({ rect: [-340, -152, 340, N], y: 0, thick: 0.3, mat: 'asphalt_worn', collide: false, map: false, faces: kit.F.PY });
}

/** Elevated Skyway on piers along z -150 to -132, with parking beneath: girders, safety barrier, lamp standards. */
function skyway(kit) {
  const { core, F } = kit, z0 = -150, z1 = -132, top = 9.6, conc = 'concrete_dirty', rnd = kit.rng('cityedge.skyway'), steel = core.mat({ name: 'metal_painted', color: '#4b5257', roughness: 0.6 }), rail = core.mat({ name: 'metal_painted', color: '#7d8385', roughness: 0.6 }), par = core.mat('concrete'), S = F.PZ;
  for (let x = -320; x < 320; x += 64) kit.slab({ rect: [x, z0, x + 64, z1], y: top, thick: 0.5, mat: conc, collide: false, map: false, shadow: Math.abs(x + 32) < 160 });
  core.flags({ shadow: false }, () => {
    for (const z of [-133.2, -138.4, -143.6, -148.8]) for (let x = -320; x < 320; x += 64) core.box(steel, x + 32, top - 0.95, z, 64, 0.9, 0.35, 0, S | F.NY);        // plate girders under the deck
    for (let x = -160; x <= 160; x += 4) if (x % 32) core.box(steel, x, top - 0.95, -133.0, 0.08, 0.86, 0.12, 0, S | F.PX | F.NX);                              // web stiffeners on the girder the city sees
    // barrier: a concrete kerb with a battered face, two steel rails on posts
    core.box(par, 0, top + 0.02, z1 + 0.06, 640, 1.06, 0.12, 0, S | F.PY | F.NY); core.box(par, 0, top + 0.42, z1 - 0.18, 640, 0.84, 0.36, 0, F.PZ | F.PY); core.box(par, 0, top + 0.42, z0 + 0.18, 640, 0.84, 0.36, 0, F.PZ | F.PY);
    for (const y of [1.08, 1.36]) core.box(rail, 0, top + y, z1 - 0.2, 640, 0.1, 0.09, 0, S | F.PY | F.NY);
    for (let x = -160; x <= 160; x += 4) core.box(rail, x, top + 1.1, z1 - 0.26, 0.1, 0.56, 0.1, 0, S | F.PX | F.NX);
    for (let x = -288; x <= 288; x += 32) { core.box(steel, x, top - 0.1, z1 + 0.125, 0.12, 0.84, 0.012, 0, S); if (Math.abs(x) < 140) core.cyl(steel, [x + 0.95, 0, -134.9], [x + 0.95, top - 1.4, -134.9], 0.08, 0.08, { segs: 5, caps: 0 }); }   // joints and rain pipes
  });
  for (let x = -304; x <= 304; x += 32) {
    for (const z of [-146.4, -135.6]) kit.column({ pos: [x, 0, z], height: top - 2.4, size: 1.5, round: true, mat: conc, collide: false });
    kit.box({ size: [2.0, 1.0, 15.6], pos: [x, top - 2.4, -141], mat: conc, collide: false });
  }
  core.mapRect('backdrop', -142, z0, 142, z1);
  const pole = core.mat({ name: 'metal_painted', color: '#3b4046', roughness: 0.6 });
  for (let x = -300, i = 0; x <= 300; x += 40, i++) {                          // lamp standards: the Skyway still has power
    const z = i % 2 ? z0 + 0.5 : z1 - 0.5, d = i % 2 ? 1 : -1, y = top + 0.8;
    core.flags({ shadow: false }, () => {
      core.box(par, x, y - 0.1, z, 0.5, 0.5, 0.5, 0, F.NOBOTTOM); core.cyl(pole, [x, y, z], [x, y + 7.4, z], 0.13, 0.075, { segs: 6, caps: 0 });
      core.cyl(pole, [x, y + 7.4, z], [x, y + 8.15, z + d * 0.75], 0.075, 0.06, { segs: 5, caps: 0 }); core.cyl(pole, [x, y + 8.15, z + d * 0.75], [x, y + 8.3, z + d * 2.0], 0.06, 0.05, { segs: 5, caps: 0 });
      core.box(pole, x, y + 8.3, z + d * 2.35, 0.34, 0.14, 0.9, 0, F.ALL);
      core.colorRGB(1, 0.72, 0.4); core.box(core.own.emissive('always'), x, y + 8.215, z + d * 2.35, 0.26, 0.03, 0.72, 0, F.ALL); core.color(null);
    });
    kit.light({ kind: 'street', pos: [x, y + 8.1, z + d * 2.35], always: true, virtual: false, fixture: false, pool: false, glow: 2.2 });
  }
  kit.sign({ text: 'SKYWAY 9   HARBOR EXIT CLOSED', pos: [-46, top + 2.4, z1 + 0.25], facing: 's', style: 'info', width: 15, height: 2.2, backing: true, zone: 'always' });
  kit.sign({ text: 'CASTELLAN ENERGY', pos: [34, top + 4.4, z1 + 0.3], facing: 's', style: 'castellan', width: 13, height: 3.4, backing: true, zone: 'always' });
  for (const [xs, h] of [[[28.5, 39.5], 3.2], [[-52, -40], 1.4]]) for (const x of xs) kit.box({ size: [0.3, h, 0.3], pos: [x, top, z1 + 0.15], mat: { name: 'metal_painted', color: '#2a2d31' }, collide: false });
  for (let x = -100; x <= 100; x += 12.5) { if (Math.abs(x) < 14 || rnd() < 0.35) continue; kit.vehicle(CARS[Math.floor(rnd() * CARS.length)], { pos: [x, 0, -142 + rnd() * 2], rotY: rnd() < 0.5 ? 0 : 180 }); }
}

/** The dark city at 150 to 470 m. */
function skyline(kit) {
  const rnd = kit.rng('cityedge.skyline'), sky = createSkyline(kit);
  const block = (x, z, w, d, h, o = {}) => { rnd(); sky.block(x, z, w, d, h, o); };
  for (const s of [-1, 1]) {
    for (const z of [-138, -112, -86, -64, -16, 6, 24, 64, 86, 110]) block(s * (157 + rnd() * 8), z + (rnd() - 0.5) * 3, 28 + rnd() * 8, 19 + rnd() * 4, 24 + rnd() * 38);
    for (let i = 0; i < 16; i++) { const z = -250 + i * 25 + rnd() * 10; if (Math.abs(Math.abs(z) - 40) < 22) continue; block(s * (205 + rnd() * 120), z, 24 + rnd() * 22, 24 + rnd() * 20, 38 + rnd() * 80); }
    for (const zc of [-40, 40]) block(s * 268, zc + (rnd() - 0.5) * 6, 34, 40, 60 + rnd() * 50);       // closes the view down each sealed street
  }
  for (let i = 0; i < 27; i++) { const x = -330 + i * 25 + rnd() * 10; block(x, -178 - rnd() * 30, 20 + rnd() * 16, 22 + rnd() * 14, 30 + rnd() * 50); block(x + 9, -236 - rnd() * 60, 24 + rnd() * 20, 26 + rnd() * 20, 50 + rnd() * 90); }
  rnd(); sky.castellan(26, -214, 36, 168);                                                               // north up Kessler Avenue
  for (let i = 0; i < 18; i++) block(-430 + i * 50 + rnd() * 20, 420 + rnd() * 50, 40 + rnd() * 40, 30 + rnd() * 20, 12 + rnd() * 34, { y0: -1.4, shade: 0.3, face: i % 3 ? 'flats' : 'stone' });   // far shore
  sky.finish();
}

/**
 * Build everything outside the playable streets. Called once by sectors/streets.js.
 * @param {object} kit G.kit
 * @param {object} G
 */
export function buildCityEdge(kit, G) {
  edgeBlocks(kit); outskirts(kit); skyway(kit); skyline(kit);
}
