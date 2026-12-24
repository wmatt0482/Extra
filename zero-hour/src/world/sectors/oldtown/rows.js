// Old Town: the walk-ups. Perimeter rows facing the four streets and the buildings around Lantern Court.
// All of these are solid shells (nobody goes in); the enterable places are in interiors.js.
import { L, AWN, ROOF3 } from './plan.js';

const OLD = 'facade_brick_old', APT = 'facade_brick_apartments', STU = 'facade_stucco';

/** One shell. `party` sides are skipped (false) or left as blank brick ('blank'). */
function shell(kit, id, rect, storeys, facade, o = {}) {
  return kit.building({ rect, storeys, facade, seed: 'ot.' + id, sides: o.sides, parapet: o.parapet, rooftop: o.rooftop, lit: o.lit ?? 0.45,
    ground: { height: 3.9, storefronts: o.shops || [], doors: o.doors || [] } });
}
const shop = (side, at, width, name, awning, neon) => ({ side, at, width, name, awning: awning || undefined, neon: !!neon });

export function buildRows(kit) {
  // ---- Harbor Street (south row), west of Lantern Alley -------------------------------------------------
  shell(kit, 'S1', [-112, 17, -98, 31], 4, OLD, { sides: { n: false, e: 'blank' },
    shops: [shop('s', 7.5, 9, 'DUNMORE HARDWARE', AWN.green), shop('w', 7, 7, 'KEYS CUT · LOCKS', null)], doors: [{ side: 's', at: 13 }] });
  shell(kit, 'S2', [-98, 17, -84, 31], 3, APT, { sides: { w: false, e: false },
    shops: [shop('s', 5.2, 8, 'HARBOR LIGHTS DINER', AWN.red, true)], doors: [{ side: 's', at: 11.6 }] });
  shell(kit, 'S3', [-84, 17, -72, 31], 5, OLD, { sides: { w: 'blank', e: 'blank' },
    shops: [shop('s', 7.6, 6, 'FINCH & DAUGHTER CLOCKS', AWN.navy)], doors: [{ side: 's', at: 2 }] });
  shell(kit, 'S4', [-72, 17, -62, 31], 4, APT, { sides: { w: false },
    shops: [shop('s', 4.6, 7, 'NIGHTJAR RECORDS', AWN.plum, true)] });
  // ---- Harbor Street, east of the alley ---------------------------------------------------------------
  shell(kit, 'S5', [-58, 17, -46, 31], 4, OLD, { sides: { e: 'blank' },
    shops: [shop('s', 6.5, 8, 'GOLDEN KOI NOODLES', AWN.ochre, true)], doors: [{ side: 'w', at: 3.4 }] });
  shell(kit, 'S6', [-46, 17, -32, 31], 3, STU, { sides: { w: false, e: false, n: false },
    shops: [shop('s', 4.6, 7, 'BREAKWATER PHARMACY', AWN.teal)], doors: [{ side: 's', at: 11 }] });
  shell(kit, 'S7', [-32, 17, -20, 31], 5, APT, { sides: { w: 'blank', e: 'blank' },
    shops: [shop('s', 4.2, 6, 'OSTRANDER TAILORING', AWN.cream)], doors: [{ side: 's', at: 9.6 }] });
  shell(kit, 'S8', [-20, 17, -9, 31], 4, OLD, { sides: { w: false, n: 'blank' },
    shops: [shop('s', 5.5, 8, 'KESSLER BOOKS', AWN.green), shop('e', 7, 8, 'KESSLER BOOKS', AWN.green)] });

  // ---- Marrow Street (north row) ---------------------------------------------------------------------
  shell(kit, 'N1', [-112, -31, -98, -17], 4, APT, { sides: { s: 'blank', e: false },
    shops: [shop('n', 7, 9, 'TANNER ROW GROCERS', AWN.green), shop('w', 7, 7, 'FRESH · LOCAL · LATE', null)] });
  shell(kit, 'N2', [-98, -31, -84, -17], 5, OLD, { sides: { w: 'blank', e: 'blank' },
    shops: [shop('n', 4.4, 6, "SAL'S BARBERSHOP", AWN.navy)], doors: [{ side: 'n', at: 10.5 }] });
  shell(kit, 'N3', [-84, -31, -72, -17], 3, STU, { sides: { w: false, e: false, s: false },
    shops: [shop('n', 6, 8, 'MARROW STREET BAKERY', AWN.ochre)] });
  shell(kit, 'N4', [-72, -31, -62, -17], 4, OLD, { sides: { w: 'blank' },
    shops: [shop('n', 5, 7, 'SUDS & SPIN LAUNDRY', AWN.teal, true)] });
  shell(kit, 'N5', [-58, -31, -44, -20], 4, APT, { sides: { e: 'blank' },
    shops: [shop('n', 6, 8, 'HALVORSEN FISH MARKET', AWN.navy)], doors: [{ side: 'n', at: 12 }] });
  shell(kit, 'N6', [-44, -31, -31, -17], 3, OLD, { sides: { w: false, e: false, s: false },
    shops: [shop('n', 7.6, 8, 'BLUE GULL CAFE', AWN.teal, true)] });
  shell(kit, 'N7', [-31, -31, -20, -17], 5, APT, { sides: { w: 'blank', e: 'blank' },
    shops: [shop('n', 3.6, 5, 'CALDER SAVINGS', null)], doors: [{ side: 'n', at: 8.6 }] });
  shell(kit, 'N8', [-20, -31, -9, -17], 4, OLD, { sides: { w: false, s: false },
    shops: [shop('n', 5.5, 8, 'ATLAS NEWSSTAND', AWN.red), shop('e', 7, 8, 'MAPS · PAPERS · SWEETS', AWN.red)] });

  // ---- Tanner Row (west) and Kessler Avenue (east) ----------------------------------------------------
  shell(kit, 'W1', [-112, -17, -98, -2], 3, OLD, { sides: { n: false },
    shops: [shop('w', 7, 8, 'VELA SHOE REPAIR', AWN.plum)], doors: [{ side: 's', at: 9 }] });
  shell(kit, 'W2', [-112, 2, -98, 17], 4, APT, { sides: { s: false },
    shops: [shop('w', 8, 8, 'TIDELINE ART SUPPLY', AWN.cream)], doors: [{ side: 'n', at: 5 }] });
  shell(kit, 'E1', [-23, -17, -9, -2], 4, STU, { sides: { n: false },
    shops: [shop('e', 7, 8, 'MERIDIAN TRAVEL', AWN.navy)], doors: [{ side: 's', at: 6 }] });
  shell(kit, 'E2', [-23, 2, -9, 17], 3, OLD, { sides: { s: false },
    shops: [shop('e', 8, 8, 'PAPER LANTERN TEA HOUSE', AWN.red, true)], doors: [{ side: 'n', at: 8 }] });

  // ---- around Lantern Court ---------------------------------------------------------------------------
  // West side. CW-N and CW-S carry the roof route: no parapet where the plank crosses the cross alley.
  const cwn = shell(kit, 'CWN', [-90, -17, -76, -2], 3, OLD, { sides: { n: false }, parapet: false, rooftop: false,
    shops: [shop('e', 11, 6, 'THE COPPER KETTLE', AWN.ochre)], doors: [{ side: 's', at: 4 }] });
  const cws = shell(kit, 'CWS', [-90, 2, -76, 17], 3, APT, { sides: { s: false }, parapet: false, rooftop: false,
    shops: [shop('e', 4, 6, "ZHAO'S DUMPLINGS", AWN.red, true)], doors: [{ side: 'n', at: 10 }] });
  // North side, west of the alley (east of it is Okafor Salvage & Supply, in interiors.js)
  shell(kit, 'CNW', [-72.8, -17, -62, -10], 3, APT, { sides: { n: false, w: false }, parapet: false, rooftop: false,
    shops: [shop('s', 5.2, 7, 'LANTERN LAUNDRETTE', AWN.teal)] });
  // South side, west of the alley
  shell(kit, 'CSW', [-76, 10, -62, 17], 3, OLD, { sides: { s: false, w: false },
    shops: [shop('n', 7, 9, 'RUIZ PRODUCE', AWN.green)] });
  // East side
  shell(kit, 'CEN', [-44, -17, -30, -2], 3, OLD, { sides: { n: false },
    shops: [shop('w', 11, 6, 'HOLLIS PAWN & LOAN', null)], doors: [{ side: 's', at: 9 }] });
  shell(kit, 'CES', [-44, 2, -30, 17], 4, APT, { sides: { s: false },
    shops: [shop('w', 4, 6, 'MOON RABBIT TEA', AWN.plum, true)], doors: [{ side: 'n', at: 5 }] });

  // parapets of the roof route, by hand: open where the stair tower lets out and where the plank lands
  const P = { y: ROOF3, height: 0.9, mat: 'brick_red' };
  kit.parapet({ ...P, rect: [-90, -17, -76, -2], sides: 'w' });
  kit.wall({ from: [-76.125, -10], to: [-76.125, -2], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });       // court edge
  kit.wall({ from: [-76, -2.125], to: [-81.2, -2.125], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });       // alley edge, east of the plank
  kit.wall({ from: [-83, -2.125], to: [-90, -2.125], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });
  kit.parapet({ ...P, rect: [-90, 2, -76, 17], sides: 'w' });
  for (const [a, b] of [[2, 2.9], [4.3, 10]]) kit.wall({ from: [-76.125, a], to: [-76.125, b], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });       // court edge, open at the fire-escape ladder
  kit.wall({ from: [-90, 2.125], to: [-83, 2.125], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });
  kit.wall({ from: [-81.2, 2.125], to: [-76, 2.125], y0: ROOF3, height: 0.9, thick: 0.25, mat: 'brick_red', cap: { mat: 'concrete', over: 0.04, height: 0.07 } });
  kit.parapet({ ...P, rect: [-72.8, -17, -62, -10], sides: 'es' });
  return { cwn, cws };
}

/** The four back yards behind the rows: walled off from the cross alley, a tree over each wall. */
export function buildYards(kit) {
  const wallMat = 'brick_dark', cap = { mat: 'concrete', over: 0.05, height: 0.08 };
  const yards = [
    { rect: [-98, -17, -90, -2], z: -2, dir: 1, tree: [-94, -9], prop: [['picnic_table_01', -94.2, -5.4, 10]] },
    { rect: [-98, 2, -90, 17], z: 2, dir: -1, tree: [-93.5, 10], prop: [['planter_wood_01', -96.6, 5.2, 0], ['chair_plastic_01', -92.6, 6.4, 200]] },
    { rect: [-30, -17, -23, -2], z: -2, dir: 1, tree: [-26.5, -10], prop: [] },
    { rect: [-30, 2, -23, 17], z: 2, dir: -1, tree: [-26.5, 9.5], prop: [['bench_01', -26.4, 5, 0]] },
  ];
  for (const y of yards) {
    const [x0, , x1] = y.rect, zf = y.z - y.dir * 0.125;
    // outside face towards the alley: walk east along the north wall of a south yard, west along the south wall of a north yard
    const from = y.dir > 0 ? [x1, zf] : [x0, zf], to = y.dir > 0 ? [x0, zf] : [x1, zf];
    kit.wall({ from, to, y0: L, height: 2.7, thick: 0.25, mat: wallMat, cap, openings: [{ at: (x1 - x0) / 2, width: 1.0, height: 2.1, type: 'door', frame: true }] });
    // a plank door that stays shut (somebody's garden)
    kit.box({ size: [1.0, 2.1, 0.06], pos: [(x0 + x1) / 2, L, zf], mat: { name: 'wood_planks', color: y.dir > 0 ? '#3f5a4a' : '#5a3d36' } });
    kit.prop('tree_street_01', { pos: [y.tree[0], L, y.tree[1]], rotY: (y.tree[0] * 37) % 360, collide: false });
    for (const [m, x, z, r] of y.prop) kit.prop(m, { pos: [x, L, z], rotY: r });
    kit.decal('leaves', { pos: [y.tree[0], L, y.tree[1]], size: 5 });
  }
}
