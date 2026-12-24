// ZERO HOUR - sector `streets` (KIT stream).
// Everything CONTRACTS section 7 gives to the streets: carriageways, kerbed sidewalks, lane paint, drains,
// signals, lamps, utility lines, street furniture, parked and abandoned vehicles, Breakwater Quay and the
// water, the three stairwell openings and the sealed ends. The city beyond the playable edge (edge blocks,
// Skyway, skyline) lives in ../kit/cityedge.js.
// Roads are at y = 0. Sidewalks, the quay and every lot are at 0.15 (kit.LOT).
import { buildCityEdge } from '../kit/cityedge.js';

const N = -128, E = 128, QUAY = 96, QS = 104, L = 0.15, R = 2;
const WIDE = 5.5, NARROW = 3.5;                       // half carriageway widths
const U_DEFAULT = { U1: { rect: [-44, -34, -37, -31.5], open: 'e' }, U2: { rect: [70, 31.5, 77, 34], open: 'w' }, U3: { rect: [30, 97, 37, 99.5], open: 'w' } };
// Agreed sector openings [x, z, width, edge direction]: kept clear of parked cars and furniture.
const OPENINGS = [[-60, -49, 8, 'h'], [-9, -90, 3, 'v'], [9, -90, 16, 'v'], [60, -49, 6, 'h'], [-60, -31, 4, 'h'], [-60, 31, 4, 'h'], [-112, 0, 4, 'v'], [-9, 0, 4, 'v'],
  [9, 0, 7, 'v'], [50, 31, 3, 'h'], [84, 31, 6, 'h'], [54, -31, 4, 'h'], [54, 31, 4, 'h'], [-60, 49, 8, 'h'], [-9, 72, 4, 'v'], [60, 49, 8, 'h'], [-40.5, -31, 9, 'h'], [73.5, 31, 9, 'h']];
const clearOf = (x, z, pad = 1.5) => OPENINGS.every(([ox, oz, w, d]) => (d === 'h' ? Math.abs(x - ox) > w / 2 + pad || Math.abs(z - oz) > 7 : Math.abs(z - oz) > w / 2 + pad || Math.abs(x - ox) > 7));
const KINDS = ['sedan', 'sedan', 'hatchback', 'suv', 'pickup', 'van', 'hatchback', 'sedan'];

/** Asphalt, the lots beyond the edge, sidewalk rings and Coil Alley. */
function ground(kit, U) {
  const holes = [U.U1.rect, U.U2.rect];
  for (const [a, b] of [[-9, 9], [-124, -112], [112, 124]]) kit.road({ rect: [a, N, b, QUAY] });
  for (const zc of [-40, 40]) {
    for (const [a, b] of [[-E, -124], [-112, -9], [9, 112], [124, E]]) kit.road({ rect: [a, zc - 9, b, zc + 9], holes });
    kit.road({ rect: [-236, zc - 9, -E, zc + 9], collide: false, map: false }); kit.road({ rect: [E, zc - 9, 236, zc + 9], collide: false, map: false });
  }
  const ring = (outer, inner, sides, extra) => kit.sidewalk({ outer, inner, sides, radius: R, ...extra });
  ring([-114.5, N, -5.5, -45.5], [-112, N, -9, -49], 'wse');                      // comms
  ring([5.5, N, 114.5, -45.5], [9, N, 112, -49], 'wse');                          // control
  ring([-114.5, -34.5, -5.5, 34.5], [-112, -31, -9, 31], 'nesw', { holes });      // oldtown
  ring([5.5, -34.5, 114.5, 34.5], [9, -31, 112, 31], 'nesw', { holes });          // garage, Coil Alley, substation
  ring([-114.5, 45.5, -5.5, QUAY], [-112, 49, -9, QUAY], 'wne');                  // warehouse
  ring([5.5, 45.5, 114.5, QUAY], [9, 49, 112, QUAY], 'wne');                      // waterfront
  for (const s of [-1, 1]) {                                                      // strips along the edge blocks
    const o = s < 0 ? -121.5 : 121.5, i = s < 0 ? -124 : 124, e = s < 0 ? -E : E, k = s < 0 ? 'e' : 'w';
    const r = (z0, z1, zi0, zi1, sides) => ring(s < 0 ? [e, z0, o, z1] : [o, z0, e, z1], s < 0 ? [e, zi0, i, zi1] : [i, zi0, e, zi1], sides);
    r(N, -45.5, N, -49, k + 's'); r(-34.5, 34.5, -31, 31, k + 'ns'); r(45.5, QUAY, 49, QUAY, k + 'n');
  }
  kit.ground({ rect: [52, -31, 56, 31], mat: 'cobble' });                         // Coil Alley
}

/** Centre lines, parking lanes, crosswalks and stop lines. */
function paint(kit) {
  const gapsNS = [[N + 1.5, -52.5], [-27.5, 27.5], [52.5, QUAY - 2.5]], gapsEW = [[-110.5, -12.5], [12.5, 110.5]];
  for (const [a, b] of gapsNS) {
    kit.roadLine({ from: [0, a], to: [0, b], color: 'yellow', double: true });
    for (const x of [-3.3, 3.3]) kit.roadLine({ from: [x, a], to: [x, b], width: 0.1 });
    for (const x of [-118, 118]) kit.roadLine({ from: [x, a], to: [x, b], color: 'yellow', dash: [3, 4.5] });
  }
  for (const zc of [-40, 40]) for (const [a, b] of gapsEW) {
    kit.roadLine({ from: [a, zc], to: [b, zc], color: 'yellow', double: true });
    for (const d of [-3.3, 3.3]) kit.roadLine({ from: [a, zc + d], to: [b, zc + d], width: 0.1 });
  }
  /** Crosswalk and stop line on each listed arm of a junction centred (cx, cz) with half widths a (north-south road) and b. */
  const junction = (cx, cz, a, b, arms) => {
    const d = R + 1.5;
    if (arms.includes('n')) { const z = cz - b - d; kit.crosswalk({ from: [cx - a, z], to: [cx + a, z] }); kit.roadLine({ from: [cx - a, z - 2.2], to: [cx, z - 2.2], width: 0.4 }); }
    if (arms.includes('s')) { const z = cz + b + d; kit.crosswalk({ from: [cx - a, z], to: [cx + a, z] }); kit.roadLine({ from: [cx, z + 2.2], to: [cx + a, z + 2.2], width: 0.4 }); }
    if (arms.includes('w')) { const x = cx - a - d; kit.crosswalk({ from: [x, cz - b], to: [x, cz + b] }); kit.roadLine({ from: [x - 2.2, cz], to: [x - 2.2, cz + b], width: 0.4 }); }
    if (arms.includes('e')) { const x = cx + a + d; kit.crosswalk({ from: [x, cz - b], to: [x, cz + b] }); kit.roadLine({ from: [x + 2.2, cz - b], to: [x + 2.2, cz], width: 0.4 }); }
  };
  for (const zc of [-40, 40]) { junction(0, zc, WIDE, WIDE, 'nesw'); junction(-118, zc, NARROW, WIDE, 'nse'); junction(118, zc, NARROW, WIDE, 'nsw'); }
  // loading bays and a bus bay
  kit.roadBox({ rect: [-66, -45.4, -54, -43.2], sides: 'esw', color: 'yellow' }); kit.sign({ text: 'KEEP CLEAR', pos: [-60, 0.012, -42.2], facing: 's', flat: true, style: 'stencil', width: 5 });
  kit.roadBox({ rect: [-38, 43.2, -22, 45.4], sides: 'new', color: 'yellow' }); kit.sign({ text: 'BUS', pos: [-30, 0.012, 42.3], facing: 'n', flat: true, style: 'stencil', width: 2.6 });
  kit.sign({ text: 'SLOW', pos: [-118, 0.012, 22], facing: 's', flat: true, style: 'stencil', width: 2.4 }); kit.sign({ text: 'SLOW', pos: [118, 0.012, -22], facing: 'n', flat: true, style: 'stencil', width: 2.4 });
}

/** Signals at the two Kessler junctions, stop signs on the side streets. */
function signals(kit) {
  for (const zc of [-40, 40]) {
    const k = zc < 0 ? 'm' : 'h', c = WIDE + 1.1;
    kit.trafficSignal({ id: `sig.${k}.nb`, pos: [c, L, zc - c], rotY: 's', group: 'a', plate: 'KESSLER AV' });
    kit.trafficSignal({ id: `sig.${k}.sb`, pos: [-c, L, zc + c], rotY: 'n', group: 'a', plate: 'KESSLER AV' });
    kit.trafficSignal({ id: `sig.${k}.eb`, pos: [c, L, zc + c], rotY: 'w', group: 'b', plate: zc < 0 ? 'MARROW ST' : 'HARBOR ST' });
    kit.trafficSignal({ id: `sig.${k}.wb`, pos: [-c, L, zc - c], rotY: 'e', group: 'b', plate: zc < 0 ? 'MARROW ST' : 'HARBOR ST' });
    for (const s of [-1, 1]) {                         // stop signs where Tanner Row and Foundry Lane meet the wide streets
      const x = s * 118;
      for (const [px, pz, f] of [[x + NARROW + 0.8, zc + WIDE + 4.4, 's'], [x - NARROW - 0.8, zc - WIDE - 4.4, 'n']]) {
        kit.cylinder({ pos: [px, L, pz], radius: 0.035, height: 2.5, mat: 'steel_brushed', segs: 6, collide: false });
        kit.sign({ text: 'STOP', pos: [px, 2.35, pz + (f === 's' ? 0.05 : -0.05)], facing: f, style: 'danger', width: 0.7, height: 0.7 });
      }
    }
  }
}

/** Street lamps, utility poles and their lines. Roughly one lamp in four has its own supply and still burns. */
function lighting(kit) {
  let n = 0;
  const lamp = (x, z, dir) => { const on = n++ % 4 === 1; kit.streetLamp({ pos: [x, L, z], rotY: dir, zone: 'streets', ...(on ? { always: true, flicker: n % 8 === 2 ? 'flicker' : 'buzz' } : {}) }); };
  const k = WIDE + 0.65;
  for (const x of [-100, -40, 20, 84]) lamp(x, -40 - k, 's'); for (const x of [-76, -22, 44, 100]) lamp(x, -40 + k, 'n');
  for (const x of [-100, -48, 20, 62, 100]) lamp(x, 40 - k, 's'); for (const x of [-76, -20, 40, 80]) lamp(x, 40 + k, 'n');
  for (const z of [-112, -62, 16, 84]) lamp(-k, z, 'e'); for (const z of [-76, -20, 60]) lamp(k, z, 'w');
  for (const s of [-1, 1]) {
    let prev = null, i = 0;
    for (const z of [-120, -92, -64, -24, 2, 26, 58, 88]) {
      const withLamp = i % 2 === 0, p = kit.utilityPole({ pos: [s * 123.3, L, z], rotY: 0, transformer: !withLamp && i % 4 === 1, lamp: withLamp ? (s < 0 ? 'right' : 'left') : null, zone: 'streets', always: i === 4, flicker: i === 4 ? 'buzz' : null });
      if (prev) kit.wires(prev, p, { sag: 0.9 }); prev = p; i++;
    }
  }
  // service drops across the side streets and a festoon over Coil Alley
  for (const [x, z] of [[-123.3, -92], [-123.3, 2], [123.3, -64], [123.3, 26]]) kit.cable({ from: [x, 7.3, z], to: [x + (x < 0 ? 11.3 : -11.3), 6.2, z + 3], sag: 0.6, radius: 0.02 });
  for (const z of [-20, 4, 22]) kit.cable({ from: [52.1, 5.2, z], to: [55.9, 5.0, z + 2], sag: 0.35, radius: 0.018 });
  kit.streetLamp({ pos: [52.6, L, -12], rotY: 'e', style: 'post', zone: 'streets', always: true, flicker: 'flicker' });
  kit.streetLamp({ pos: [55.4, L, 16], rotY: 'w', style: 'post', zone: 'streets' });
}

/** Drains, manholes, driveway aprons, puddles and weathering. */
function surface(kit) {
  const rnd = kit.rng('streets.surface');
  for (const zc of [-40, 40]) for (const x of [-96, -66, -34, 14, 36, 70, 104]) { kit.drain({ pos: [x, 0, zc - WIDE], facing: 's' }); kit.drain({ pos: [x + 9, 0, zc + WIDE], facing: 'n' }); }
  for (const z of [-116, -84, -58, -18, 20, 60, 84]) { kit.drain({ pos: [-WIDE, 0, z], facing: 'e' }); kit.drain({ pos: [WIDE, 0, z + 7], facing: 'w' }); }
  for (const s of [-1, 1]) for (const z of [-100, -66, -8, 18, 70]) kit.drain({ pos: [s * 118 - s * NARROW, 0, z], facing: s < 0 ? 'w' : 'e' });
  for (const [x, z] of [[-2.7, -70], [2.6, -8], [-2.5, 66], [-80, -37.4], [-30, -42.6], [52, -37.2], [90, -42.4], [-88, 42.5], [-12, 37.3], [46, 42.6], [98, 37.4], [-118, -80], [-118, 14], [118, -14], [118, 72]]) kit.manhole({ pos: [x, 0, z] });
  // driveway aprons at vehicle gates (a wedge in the gutter)
  for (const [x, kerbZ, w, sgn] of [[-60, -45.5, 8, 1], [60, -45.5, 6, 1], [84, 34.5, 6, 1], [-60, 45.5, 8, -1], [60, 45.5, 8, -1]]) kit.ramp({ from: [x, 0, kerbZ + sgn * 0.55], to: [x, L, kerbZ], width: w, solid: true, mat: 'concrete' });
  kit.ramp({ from: [WIDE - 0.55, 0, 0], to: [WIDE, L, 0], width: 7, solid: true, mat: 'concrete' });
  // standing water in the gutters and the low spots
  for (let i = 0; i < 46; i++) {
    const t = rnd(), along = -110 + rnd() * 220, side = rnd() < 0.5 ? -1 : 1, off = rnd() < 0.65 ? WIDE - 0.9 - rnd() * 0.8 : rnd() * 3.5, w = 1.2 + rnd() * 2.6, d = 0.7 + rnd() * 1.4;
    const p = t < 0.3 ? [along, 0, -40 + side * off] : t < 0.6 ? [along, 0, 40 + side * off] : t < 0.85 ? [side * off, 0, Math.min(93, along * 0.95 - 8)] : [(rnd() < 0.5 ? -118 : 118) + side * (NARROW - 0.9), 0, Math.min(93, along * 0.95 - 8)];
    const horiz = t < 0.6; kit.puddle({ pos: p, size: horiz ? [w, d] : [d, w], rot: (rnd() - 0.5) * 20 });
  }
  for (const [x, z, w, d] of [[-3.2, -33, 3.4, 2.2], [3.6, 47, 3, 2], [-116.2, 47.2, 2.6, 1.8], [-30, 44.2, 5, 1.4], [20, 101.5, 4.2, 2.6], [-70, 100.8, 5, 2.4], [54, -6, 2.4, 3.6], [54.3, 19, 1.8, 2.6], [88, 100.2, 3.6, 2.2]]) kit.puddle({ pos: [x, z > QUAY || x > 51 && x < 57 ? L : 0, z], size: [w, d] });
  const TYPES = ['crack', 'crack', 'stain', 'oil', 'tiremarks', 'grime', 'stain', 'leaves', 'crack'];
  for (let i = 0; i < 130; i++) {
    const type = TYPES[Math.floor(rnd() * TYPES.length)], t = rnd(), a = -122 + rnd() * 244, c = (rnd() - 0.5) * 2, onWalk = type === 'leaves' || (type !== 'tiremarks' && type !== 'oil' && rnd() < 0.35);
    const half = t < 0.75 ? WIDE : NARROW, off = onWalk ? (half + 0.5 + rnd() * 2.2) * Math.sign(c || 1) : c * (half - 0.6);
    const p = t < 0.3 ? [a, 0, -40 + off] : t < 0.6 ? [a, 0, 40 + off] : t < 0.75 ? [off, 0, a * 0.88 - 14] : [(rnd() < 0.5 ? -118 : 118) + off, 0, a * 0.88 - 14];
    if (onWalk && !clearOf(p[0], p[2], 0)) continue;
    p[1] = onWalk ? L : 0; const s = type === 'tiremarks' ? [1.6 + rnd(), 5 + rnd() * 5] : type === 'leaves' ? 1.2 + rnd() * 1.4 : 1 + rnd() * 2.4;
    kit.decal(type, { pos: p, size: s, rot: type === 'tiremarks' ? (t < 0.6 ? 90 : 0) + (rnd() - 0.5) * 30 : rnd() * 360 });
  }
  for (const [x, z] of [[0, -40], [0, 40], [-118, 40], [118, -40]]) for (let i = 0; i < 3; i++) kit.decal('tiremarks', { pos: [x + (rnd() - 0.5) * 6, 0, z + (rnd() - 0.5) * 6], size: [1.8, 8], rot: rnd() * 180 });
}

/** Parked cars along the kerbs, queues stopped at the dark signals, and the ones people left in a hurry. */
function vehicles(kit) {
  const rnd = kit.rng('streets.cars'), kind = () => KINDS[Math.floor(rnd() * KINDS.length)], pk = WIDE - 1.08;
  const park = (x, z, rot) => { if (!clearOf(x, z, 3.2)) return; kit.vehicle(kind(), { pos: [x + (rnd() - 0.5) * 0.16, 0, z + (rnd() - 0.5) * 0.16], rotY: rot + (rnd() - 0.5) * 5 }); if (rnd() < 0.3) kit.decal('oil', { pos: [x, 0, z], size: 1.2 + rnd(), rot: rnd() * 360 }); };
  for (const x of [-95, -88.6, -30, 28, 34.4, 95]) park(x, -40 - pk, 90); for (const x of [-100, -70, -24, 40, 78, 84.4]) park(x, -40 + pk, -90);
  for (const x of [-96, -75, -26, 62, 95]) park(x, 40 - pk, 90); for (const x of [-98, -44, 22, 28.4, 90]) park(x, 40 + pk, -90);
  for (const z of [-110, -103.6, -72, 12, 18.4, 64]) park(-pk, z, 180); for (const z of [-118, -64, -14, 20, 80]) park(pk, z, 0);
  for (const z of [-100, -70, 10, 16.4, 70]) park(-118 + NARROW - 1.05, z, 0); for (const z of [-96, -20, 14, 66]) park(118 - NARROW + 1.05, z, 180);
  const stop = (k, x, z, rot, o = {}) => { kit.vehicle(k, { pos: [x, 0, z], rotY: rot, ...o }); kit.cover([x + Math.cos(rot * Math.PI / 180) * 1.4, 0, z - Math.sin(rot * Math.PI / 180) * 1.4]); };
  stop('sedan', -2.8, -56.5, 180); stop('suv', -2.6, -63.4, 176, { lights: 'hazard' }); stop('hatchback', 2.7, -24.2, 0); stop('van', 2.9, -17.2, 4);
  stop('pickup', -17, -37.3, -90); stop('sedan', 18.5, -42.8, 96, { lights: 'hazard' });
  stop('bus', 24, 37.1, 84, { lights: 'hazard' }); stop('sedan', 2.8, 56.8, 0); stop('hatchback', -3.6, 26.5, 158); stop('truck', -0.6, 73, 62);
  stop('suv', -76, 38.2, 78); stop('sedan', 71, -41.6, 101); stop('van', -116.6, -58, 12, { lights: 'hazard' }); stop('pickup', 117.2, 36, 170);
}

/** Benches, bins, hydrants, meters, trees, the bus stop, a road-works site and the litter of a rushed evacuation. */
function furniture(kit) {
  const rnd = kit.rng('streets.furniture'), k = WIDE + 0.55, put = (m, x, z, rot, o) => { if (clearOf(x, z, 0.6)) kit.prop(m, { pos: [x, L, z], rotY: rot ?? rnd() * 360, ...o }); };
  for (const zc of [-40, 40]) {
    for (const x of [-104, -84, -52, -30, 30, 52, 92, 106]) { put('tree', x, zc - WIDE - 1.0, 0); const sx = zc > 0 && x === -30 ? -23 : zc > 0 && x === 30 ? 45 : x + 11; if (sx < 110) put('tree', sx, zc + WIDE + 1.0, 0); }      // two on Harbor Street stand clear of a lamp post and a shopfront
    for (const x of [-92, 14]) put('trash_can', x, zc - k - 0.1, 0);
    for (const x of [-12, 66]) put('trash_can', x, zc + k + 0.1, 0);
    put('hydrant', -46, zc - k, 0); put('hydrant', 48, zc + k, 0); put('mailbox', -11.5, zc - k - 0.2, zc < 0 ? 0 : 180); put('newsbox', 11.6, zc + k + 0.3, 180); put('newsbox', 12.4, zc + k + 0.3, 180);
    for (const x of [-98, -91.5, -85, 25, 31.5, 38, 92, 98.5]) put('parking_meter', x - 3.2, zc - WIDE - 0.45, 0);
    for (const x of [-103, -73, -27, 37, 75, 81.5]) put('parking_meter', x + 3.2, zc + WIDE + 0.45, 180);
    put('bench', -80, zc - 8.3, 0); put('bench', 34, zc + 8.3, 180); put('bike_rack', -18, zc + 8.1, 90); put('planter', 16, zc - 8.2, 0); put('planter', -15.5, zc + 8.2, 0);
  }
  for (const z of [-120, -100, -76, -56, 8, 24, 60, 90]) put('tree', -WIDE - 1.0, z, 0);
  for (const z of [-116, -104, -68, -56, -12, 12, 24, 70, 88]) put('tree', WIDE + 1.0, z, 0);
  for (const z of [-104, -60, 22, 68]) { if (z === -60 || z === 68) put('trash_can', -k - 0.1, z, 90); put('parking_meter', -WIDE - 0.45, z + 4, 90); put('parking_meter', WIDE + 0.45, z - 9, -90); }
  put('hydrant', k, -58, 0); put('hydrant', -k, 30, 0); put('hydrant', -118 - NARROW - 0.5, -76, 0); put('hydrant', 118 + NARROW + 0.5, 12, 0); put('bench', -8.3, 58, 90);
  for (const s of [-1, 1]) for (const z of [-78, 14]) { put('trash_can', s * 118 + s * (NARROW + 0.6), z, 0); if (rnd() < 0.6) put('trash_bag', s * 118 + s * (NARROW + 1.5), z + 1.2); }
  kit.busStop({ pos: [-30, L, 46.5], facing: 'n', name: 'HARBOR ST', advert: 'BREAKWATER FERRY', zone: 'streets' });
  // street name blades at the main corners
  for (const [x, z, a, b] of [[7.6, -47.6, 'KESSLER AV', 'MARROW ST'], [-7.6, 47.6, 'KESSLER AV', 'HARBOR ST'], [-112.9, 47.6, 'TANNER ROW', 'HARBOR ST'], [112.9, -47.6, 'FOUNDRY LN', 'MARROW ST'], [-112.9, -32.4, 'TANNER ROW', 'MARROW ST'], [112.9, 32.4, 'FOUNDRY LN', 'HARBOR ST']]) {
    kit.cylinder({ pos: [x, L, z], radius: 0.04, height: 3.1, mat: 'steel_brushed', segs: 6, collide: false });
    kit.sign({ text: a, pos: [x, 3.05, z], facing: 'e', style: 'street', double: true, height: 0.2 }); kit.sign({ text: b, pos: [x, 2.8, z], facing: 's', style: 'street', double: true, height: 0.2 });
  }
  // road works on Marrow Street: a fenced trench, cones, a generator and a steaming plate
  kit.fence({ path: [[64, -38.6], [74, -38.6], [74, -35.2], [64, -35.2]], type: 'jersey', stripe: true, closed: true, y: 0 });
  kit.box({ size: [8.6, 0.05, 2.4], pos: [69, 0.0, -36.9], mat: { name: 'dirt', color: '#5a5048' }, collide: false, faces: kit.F.PY });
  kit.box({ size: [2.4, 0.04, 1.6], pos: [66.5, 0.05, -36.9], mat: 'diamond_plate', collide: false }); kit.prop('generator', { pos: [71.6, 0, -36.9], rotY: 90 }); kit.prop('cable_reel', { pos: [68.6, 0, -36.8], rotY: 20 });
  for (const [x, z] of [[62.6, -39.4], [61.4, -37.2], [62.4, -34.8], [75.6, -39.4], [76.8, -37.2], [75.8, -34.9]]) kit.prop('cone', { pos: [x, 0, z] });
  kit.emitter({ kind: 'steam', pos: [66.5, 0.1, -36.9] }); kit.light({ kind: 'hazard', pos: [64, 1.05, -38.6], always: true, flicker: 'blink' }); kit.light({ kind: 'hazard', pos: [74, 1.05, -35.2], always: true, flicker: 'blink' });
  kit.sign({ text: 'ROAD WORK AHEAD', pos: [60.2, 1.0, -37.4], facing: 'w', style: 'warning', width: 1.5, height: 0.6, backing: true }); kit.emitter({ kind: 'steam', pos: [-2.7, 0.05, -70] }); kit.emitter({ kind: 'steam', pos: [46, 0.05, 42.6] });
  // what people dropped: boxes, bags and carts' worth of litter near doors, alley mouths and the bus stop
  for (const [x, z] of [[-58, -32.2], [-62.5, 32.4], [52.6, -32.6], [55.4, 32.8], [-26, 47.8], [-112.8, 3.4]]) {
    kit.scatter(['trash_bag', 'cardboard_box', 'cardboard_box'], { area: [x - 1.6, z - 1, x + 1.6, z + 1], count: 3, seed: `lit${x}${z}`, y: L, collide: false });
    kit.decal('grime', { pos: [x, L, z], size: 2.6, rot: rnd() * 360 });
  }
  kit.scatter(['pallet', 'crate', 'barrel', 'tire_stack'], { area: [52.3, -28, 55.7, 28], count: 9, seed: 'coil', y: L, avoid: [[52, -13, 56, -7], [52.9, -31, 55.1, 31]] }); kit.prop('dumpster', { pos: [55.0, L, 8], rotY: 90 }); kit.prop('dumpster', { pos: [53.0, L, -22], rotY: 90 });
  for (const [x, z] of [[-9.6, -30.6], [9.4, 30.4], [-111.6, 48.6], [111.5, -48.5], [56.4, 30.6], [-9.5, 95], [9.5, 49.6], [-123.6, -100], [123.6, 70]]) kit.prop('weeds', { pos: [x, L, z], collide: false });
}

/** Breakwater Quay: deck, wall, coping, moorings, railings, ladders, lamps, then the water. */
function quay(kit, U) {
  for (const [a, b, k] of [[-124, -121.5, ''], [-121.5, -114.5, 'n'], [-114.5, -5.5, ''], [-5.5, 5.5, 'n'], [5.5, 114.5, ''], [114.5, 121.5, 'n'], [121.5, 124, '']]) kit.sidewalk({ rect: [a, QUAY, b, QS], kerbs: k, mat: 'concrete_dirty', holes: [U.U3.rect] });
  kit.box({ size: [292, 3.04, 0.7], pos: [0, -2.9, QS - 0.35], mat: 'concrete_dirty' });                       // quay wall
  kit.box({ size: [248, 0.2, 0.45], pos: [0, L, QS - 0.225], mat: 'concrete' });                                // coping
  for (let x = -120; x <= 120; x += 6) kit.box({ size: [0.5, 1.5, 0.16], pos: [x, -1.6, QS + 0.08], mat: { name: 'rubber', color: '#1a1a1c' }, collide: false });   // fenders
  for (let x = -114; x <= 114; x += 12) kit.prop('mooring_bollard', { pos: [x, L, QS - 0.95] });
  for (const cx of [-118, 0, 118]) for (const d of [-2.4, -0.8, 0.8, 2.4]) kit.prop('bollard', { pos: [cx + d * (cx ? 0.8 : 1.25), L, QUAY + 0.7] });
  const ladders = [-100, -50, 22, 70, 108];
  for (const x of ladders) kit.ladder({ pos: [x, -2.75, QS + 0.02], height: 3.1, facing: 's' });
  // railing along the west half; the east half stays open for the waterfront piers
  let x0 = -123.6; for (const g of [-100, -50, -7]) { kit.railing({ path: [[x0, L + 0.2, QS - 0.2], [g - 0.7, L + 0.2, QS - 0.2]], style: 'pipe' }); x0 = g + 0.7; }
  let n = 0; for (let x = -117; x <= 117; x += 18) { const on = n++ % 3 === 1; kit.streetLamp({ pos: [x, L, QS - 1.5], rotY: 's', style: 'post', zone: 'waterfront', ...(on ? { always: true, flicker: 'buzz' } : {}) }); }
  for (const [x, r] of [[-86, 0], [-28, 0], [48, 0]]) kit.prop('bench', { pos: [x, L, QUAY + 1.1], rotY: r });
  for (const x of [-64, 14, 80]) kit.prop('trash_can', { pos: [x, L, QUAY + 0.8] });
  kit.scatter(['pallet', 'crate', 'barrel', 'cable_reel'], { area: [-112, QUAY + 1, -14, QS - 2.4], count: 10, seed: 'quayW', y: L, avoid: [[-104, 96, -96, 104], [-54, 96, -46, 104]] });
  kit.sign({ text: 'BREAKWATER QUAY', pos: [-7.2, 2.6, QUAY + 0.6], facing: 'n', style: 'info', width: 3, backing: true }); for (const x of [-8.5, -5.9]) kit.cylinder({ pos: [x, L, QUAY + 0.62], radius: 0.04, height: 2.9, mat: 'steel_brushed', segs: 6, collide: false });
  kit.sign({ text: 'DEEP WATER  NO SWIMMING', pos: [40, 1.1, QS - 0.5], facing: 'n', style: 'warning', width: 1.6, height: 0.5, backing: true });
  kit.water({ rect: [-460, QS, 460, 560], wade: [-132, QS, 132, 152] });
  kit.collider({ size: [270, 9, 1], pos: [0, -4, 151] }); for (const s of [-1, 1]) kit.collider({ size: [1, 9, 50], pos: [s * 126.5, -4, QS + 24] });
  for (let x = -120; x <= 120; x += 30) { kit.cylinder({ pos: [x, -1.75, 148], radius: 0.4, height: 0.9, mat: { name: 'plastic', color: '#c2401c' }, segs: 8, collide: false }); if (x % 60 === 0) kit.light({ kind: 'beacon', pos: [x, -0.6, 148], always: true, flicker: 'pulse', fixture: false, pool: false }); }
}

/** Holes through the pavement for Conduit 7. Lined, kerbed and railed; plated over while the tunnels are not built. */
function stairwells(kit, G, U) {
  const sealed = !(G.world?.hasSector?.('underground'));
  for (const id of ['U1', 'U2', 'U3']) {
    const { rect: [x0, z0, x1, z1], open } = U[id], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lining = { name: 'concrete_dirty' };
    for (const [w, d, x, z] of [[x1 - x0 + 0.24, 0.12, cx, z0 - 0.06], [x1 - x0 + 0.24, 0.12, cx, z1 + 0.06], [0.12, z1 - z0, x0 - 0.06, cz], [0.12, z1 - z0, x1 + 0.06, cz]]) kit.box({ size: [w, 0.62, d], pos: [x, L - 0.625, z], mat: lining, collide: false });
    const sides = 'nesw'.replace(open, ''), y = L + 0.12, c = { n: [[x0, z0], [x1, z0]], s: [[x0, z1], [x1, z1]], w: [[x0, z0], [x0, z1]], e: [[x1, z0], [x1, z1]] };
    for (const s of sides) { const [a, b] = c[s]; kit.box({ size: [Math.abs(b[0] - a[0]) + 0.16 || 0.16, 0.12, Math.abs(b[1] - a[1]) + 0.16 || 0.16], pos: [(a[0] + b[0]) / 2, L, (a[1] + b[1]) / 2], mat: 'concrete' }); }
    const order = { e: [[x1, z0], [x0, z0], [x0, z1], [x1, z1]], w: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] }[open];
    kit.railing({ path: order.map(([x, z]) => [x, y, z]), style: 'bars', height: 1.05 });
    const ox = open === 'e' ? x1 + 0.9 : x0 - 0.9;
    kit.sign({ text: 'CONDUIT 7', pos: [cx, y + 0.7, z0 - 0.04], facing: 'n', style: 'plate', width: 1.4, height: 0.3 }); kit.sign({ text: 'CONDUIT 7', pos: [cx, y + 0.7, z1 + 0.04], facing: 's', style: 'plate', width: 1.4, height: 0.3 });
    kit.light({ kind: 'emergency', pos: [open === 'e' ? x0 + 0.1 : x1 - 0.1, y + 1.15, cz], always: true, flicker: 'pulse', pool: 2.5 });
    kit.anchor(`stairwell.${id}`, [ox, L, cz], open === 'e' ? 90 : -90);
    if (sealed) {
      kit.box({ size: [x1 - x0, 0.05, z1 - z0], pos: [cx, L - 0.04, cz], mat: 'diamond_plate', surface: 'metal' });
      kit.sign({ text: 'ACCESS SEALED', pos: [cx, L + 0.02, cz], facing: 's', flat: true, style: 'stencil', width: 3 });
    }
  }
}

/** Barricades, fences and unseen walls where the district stops. */
function sealedEnds(kit) {
  // north: one fence line under the Skyway, with barriers and a parked rig across each street
  kit.fence({ path: [[-142, N - 0.8], [142, N - 0.8]], height: 3.2, type: 'chainlink', barbed: true, y: 0 });
  kit.collider({ size: [290, 16, 1.2], pos: [0, 0, N - 0.5] });            // reaches over the last 10 cm of road: behind it there is no ground
  for (const [cx, half] of [[0, WIDE], [-118, NARROW], [118, NARROW]]) {
    kit.fence({ path: [[cx - half - 0.2, N + 1.6], [cx + half + 0.2, N + 1.6]], type: 'jersey', stripe: true, y: 0 });
    kit.sign({ text: 'ROAD CLOSED', pos: [cx, 1.5, N + 1.2], facing: 's', style: 'danger', width: 2.2, height: 0.7, backing: true });
    for (const d of [-half + 0.4, half - 0.4]) kit.light({ kind: 'hazard', pos: [cx + d, 1.0, N + 1.6], always: true, flicker: 'blink' });
    kit.prop('cone', { pos: [cx - 1.4, 0, N + 3.2] }); kit.prop('cone', { pos: [cx + 1.8, 0, N + 3.6] });
  }
  kit.vehicle('truck', { pos: [1.5, 0, N - 6.5], rotY: 84 }); kit.vehicle('bus', { pos: [-119, 0, N - 8], rotY: 96 }); kit.vehicle('van', { pos: [116, 0, N - 6], rotY: -70 });
  // west and east: Marrow and Harbor run on past the barricades
  for (const s of [-1, 1]) for (const zc of [-40, 40]) {
    const x = s * (E - 1.6);
    kit.fence({ path: [[x, zc - WIDE - 0.2], [x, zc + WIDE + 0.2]], type: 'jersey', stripe: true, y: 0 });
    kit.fence({ path: [[s * (E + 0.6), zc - 9], [s * (E + 0.6), zc + 9]], height: 3, type: 'chainlink', y: 0 });
    kit.collider({ size: [0.6, 16, 18.4], pos: [s * (E + 0.9), 0, zc] });
    kit.sign({ text: 'DISTRICT SEALED', pos: [x - s * 0.4, 1.5, zc], facing: s < 0 ? 'e' : 'w', style: 'danger', width: 2.6, height: 0.7, backing: true });
    for (const d of [-5, 5]) kit.light({ kind: 'hazard', pos: [x, 1.0, zc + d], always: true, flicker: 'blink' });
    kit.vehicle(s < 0 ? 'van' : 'truck', { pos: [s * (E + 7), 0, zc + s * 2], rotY: 60 * s }); kit.vehicle('sedan', { pos: [s * (E + 16), 0, zc - 3], rotY: 90 * s, lights: zc > 0 ? 'hazard' : 'off' });
  }
}

/** Zones, anchors and the title-screen cameras. */
function meta(kit) {
  const z = (name, rect, label, ambience = 'street') => kit.zone(name, rect, { label, ambience, power: 'streets', labelKind: 'street', y0: -1.2, y1: 40 });
  kit.zone('streets', [-E, N, E, QS], { label: 'The Breakwater', ambience: 'street', power: 'streets', mapLabel: false, y0: -3, y1: 80 });
  z('streets.marrow', [-E, -49, E, -31], 'Marrow Street'); z('streets.harbor', [-E, 31, E, 49], 'Harbor Street'); z('streets.kessler', [-9, N, 9, QUAY], 'Kessler Avenue');
  z('streets.tanner', [-124, N, -112, QUAY], 'Tanner Row'); z('streets.foundry', [112, N, 124, QUAY], 'Foundry Lane'); z('streets.coil', [52, -31, 56, 31], 'Coil Alley');
  kit.zone('streets.quay', [-124, QUAY, 124, 152], { label: 'Breakwater Quay', ambience: 'waterfront', power: 'waterfront', labelKind: 'street', y0: -4, y1: 40 });
  kit.anchor('m1.start', [-116, 0, 44], 'e'); kit.anchor('streets.start', [-116, 0, 44], 'e');
  for (const [n, x, zz, yaw] of [['streets.kessler.marrow', 0, -40, 0], ['streets.kessler.harbor', 0, 40, 0], ['streets.tanner.marrow', -118, -40, -90], ['streets.tanner.harbor', -118, 40, -90], ['streets.foundry.marrow', 118, -40, 90],
    ['streets.foundry.harbor', 118, 40, 90], ['streets.kessler.north', 0, -120, 180], ['streets.quay.kessler', 0, 99, 0], ['streets.quay.west', -110, 100, -90], ['streets.quay.east', 110, 100, 90], ['streets.coil', 54, 0, 0]]) kit.anchor(n, [x, Math.abs(x) === 54 || zz > QUAY ? L : 0, zz], yaw);
  kit.anchor('title.cam.1', [-108, 5.5, 43.5], -84, { pitchDeg: -5 });       // down Harbor Street from the west end
  kit.anchor('title.cam.2', [-0.6, 2.0, -9], 5, { pitchDeg: 7 });           // Kessler at Marrow, under the dead signals
  kit.anchor('title.cam.3', [-52, 3.2, 102.2], -78, { pitchDeg: -2 });       // along the quay and the water
}

export default {
  id: 'streets',
  bounds: [-142, -152, 142, 152],
  /** @param {object} kit G.kit @param {object} G */
  build(kit, G) {
    const U = G.world?.stairwells || U_DEFAULT;
    ground(kit, U); paint(kit); signals(kit); lighting(kit); surface(kit); vehicles(kit); furniture(kit);
    quay(kit, U); stairwells(kit, G, U); sealedEnds(kit); meta(kit);
    buildCityEdge(kit, G);
  },
};
