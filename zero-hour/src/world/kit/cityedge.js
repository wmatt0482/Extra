// ZERO HOUR - the city beyond the playable edge (KIT stream), built by the `streets` sector:
// the blocks that wall in Tanner Row and Foundry Lane, the Skyway along the north edge, the lots outside
// the fences and the skyline that sells a larger city in the fog. Nothing here is reachable on foot.

const N = -128, QS = 104;
const FACADES = ['facade_brick_apartments', 'facade_brick_old', 'facade_stucco', 'facade_office_concrete', 'facade_industrial', 'facade_office_glass'];
const SHOPS = ['TANNER HARDWARE', 'ROW LAUNDRY', 'HALF MOON DINER', 'PIER PAWN', 'SALT AND RYE BAKERY', 'FOUNDRY TOOLS', 'BLUE HERON BOOKS', 'KITE NOODLES',
  'OTTO KEYS', 'BRINE COFFEE', 'ANCHOR BARBER', 'TIDE CYCLES', 'LOWLIGHT RECORDS', 'NINE PIER TACKLE'];
const CARS = ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'sedan'];

/** Solid blocks (x 124 to 140 on each side) with shopfronts onto the side streets. */
function edgeBlocks(kit) {
  const rnd = kit.rng('cityedge.blocks'); let shop = 0;
  for (const s of [-1, 1]) {
    const xi = s * 124, xo = s * 140, street = s < 0 ? 'e' : 'w', back = s < 0 ? 'w' : 'e';
    for (const [za, zb, openN, openS] of [[N, -49, true, true], [-31, 31, true, true], [49, QS, true, false]]) {
      let z = za;
      while (z < zb - 0.01) {
        let w = 15 + Math.floor(rnd() * 4) * 3; if (zb - z - w < 13) w = zb - z;
        const first = z === za, last = z + w >= zb - 0.01, storeys = 3 + Math.floor(rnd() * 4), facade = FACADES[Math.floor(rnd() * (storeys > 4 ? 6 : 5))];
        const shopOk = facade !== 'facade_industrial' && facade !== 'facade_office_glass' && rnd() < 0.72;
        const sides = { [back]: 'blank' }; if (!(first && openN)) sides.n = 'blank'; if (!(last && openS)) sides.s = 'blank';
        kit.building({ rect: s < 0 ? [xo, z, xi, z + w] : [xi, z, xo, z + w], storeys, facade, zone: 'streets', seed: `edge${s}${z}`, sides,
          ground: shopOk ? { storefronts: [{ side: street, at: w / 2, width: Math.min(9, w - 5), name: SHOPS[shop++ % SHOPS.length], awning: rnd() < 0.6, neon: rnd() < 0.3 }] }
            : { doors: [{ side: street, at: 3 + rnd() * (w - 6), width: 1.1 }] } });
        z += w;
      }
    }
  }
}

/** Lots outside the fences, so nothing looks out onto empty space. */
function outskirts(kit) {
  const lot = { y: 0.15, thick: 0.3, mat: 'concrete_dirty', collide: false, map: false, faces: kit.F.NOBOTTOM };
  for (const s of [-1, 1]) for (const [za, zb] of [[N, -49], [-31, 31], [49, QS]]) kit.slab({ rect: s < 0 ? [-340, za, -140, zb] : [140, za, 340, zb], ...lot });
  kit.slab({ rect: [-340, -300, 340, -152], ...lot });
  kit.slab({ rect: [-340, -152, 340, N], y: 0, thick: 0.3, mat: 'asphalt_worn', collide: false, map: false, faces: kit.F.PY });
}

/** Elevated Skyway on piers along z -150 to -132, with parking beneath. */
function skyway(kit) {
  const z0 = -150, z1 = -132, top = 9.6, conc = 'concrete_dirty', rnd = kit.rng('cityedge.skyway');
  for (let x = -320; x < 320; x += 64) kit.slab({ rect: [x, z0, x + 64, z1], y: top, thick: 1.3, mat: conc, collide: false, map: false, shadow: Math.abs(x + 32) < 160 });
  for (const z of [z0 + 0.15, z1 - 0.15]) kit.box({ size: [640, 0.95, 0.3], pos: [0, top, z], mat: 'concrete', collide: false });
  for (let x = -304; x <= 304; x += 32) {
    for (const z of [-146.4, -135.6]) kit.column({ pos: [x, 0, z], height: top - 2.3, size: 1.5, round: true, mat: conc, collide: false });
    kit.box({ size: [2.0, 1.0, 15.6], pos: [x, top - 2.3, -141], mat: conc, collide: false });
  }
  kit.core.mapRect('backdrop', -142, z0, 142, z1);
  for (let x = -300, i = 0; x <= 300; x += 40, i++) {                          // roadway lamps: the Skyway still has power
    const z = i % 2 ? z0 + 0.5 : z1 - 0.5;
    kit.box({ size: [0.16, 7, 0.16], pos: [x, top + 0.9, z], mat: { name: 'metal_painted', color: '#3b4046' }, collide: false });
    kit.light({ kind: 'street', pos: [x, top + 7.9, z + (i % 2 ? 1.2 : -1.2)], always: true, virtual: false, fixture: false, pool: false, glow: 2.2 });
  }
  kit.sign({ text: 'SKYWAY 9   HARBOR EXIT CLOSED', pos: [-46, top + 2.4, z1 + 0.25], facing: 's', style: 'info', width: 15, height: 2.2, backing: true, zone: 'always' });
  kit.sign({ text: 'CASTELLAN ENERGY', pos: [34, top + 4.4, z1 + 0.3], facing: 's', style: 'castellan', width: 13, height: 3.4, backing: true, zone: 'always' });
  for (const x of [28.5, 39.5]) kit.box({ size: [0.3, 3.2, 0.3], pos: [x, top, z1 + 0.15], mat: { name: 'metal_painted', color: '#2a2d31' }, collide: false });
  for (let x = -100; x <= 100; x += 12.5) { if (Math.abs(x) < 14 || rnd() < 0.35) continue; kit.vehicle(CARS[Math.floor(rnd() * CARS.length)], { pos: [x, 0, -142 + rnd() * 2], rotY: rnd() < 0.5 ? 0 : 180 }); }
}

/** Window-speckled blocks at 150 to 470 m. They keep their lights: only the Breakwater lost power. */
function skyline(kit) {
  const rnd = kit.rng('cityedge.skyline');
  const block = (x, z, w, d, h, o = {}) => kit.backdrop({ rect: [x - w / 2, z - d / 2, x + w / 2, z + d / 2], height: h, variant: Math.floor(rnd() * 4), beacon: h > 96, ...o });
  for (const s of [-1, 1]) {
    for (const z of [-138, -112, -86, -64, -16, 6, 24, 64, 86, 110]) block(s * (157 + rnd() * 8), z + (rnd() - 0.5) * 3, 28 + rnd() * 8, 19 + rnd() * 4, 24 + rnd() * 38);
    for (let i = 0; i < 16; i++) { const z = -250 + i * 25 + rnd() * 10; if (Math.abs(Math.abs(z) - 40) < 22) continue; block(s * (205 + rnd() * 120), z, 24 + rnd() * 22, 24 + rnd() * 20, 38 + rnd() * 80); }
    for (const zc of [-40, 40]) block(s * 268, zc + (rnd() - 0.5) * 6, 34, 40, 60 + rnd() * 50);       // closes the view down each sealed street
  }
  for (let i = 0; i < 27; i++) { const x = -330 + i * 25 + rnd() * 10; block(x, -178 - rnd() * 30, 20 + rnd() * 16, 22 + rnd() * 14, 30 + rnd() * 50); block(x + 9, -236 - rnd() * 60, 24 + rnd() * 20, 26 + rnd() * 20, 50 + rnd() * 90); }
  block(26, -214, 36, 36, 168, { beacon: true, variant: 1 });                                          // Castellan tower, north up Kessler Avenue
  for (let i = 0; i < 18; i++) block(-430 + i * 50 + rnd() * 20, 420 + rnd() * 50, 40 + rnd() * 40, 30 + rnd() * 20, 12 + rnd() * 34, { y0: -1.4 });   // far shore
}

/**
 * Build everything outside the playable streets. Called once by sectors/streets.js.
 * @param {object} kit G.kit
 * @param {object} G
 */
export function buildCityEdge(kit, G) {
  edgeBlocks(kit); outskirts(kit); skyway(kit); skyline(kit);
}
