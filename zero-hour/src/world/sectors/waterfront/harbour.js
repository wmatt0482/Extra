// Breakwater Works: everything that touches the water. The low yard (a sunken repair slip that floods when the
// pumps stop), the slipway with a skiff hauled out on it, the timber Works Pier out to z = 140, the moored
// workboat Petrel (boardable, a cache on deck), and the leading light on the pier head.
import { PAL, SODIUM, NAV_RED, NAV_GREEN, RIDING, face, facePoly, ring, ball, ropeCoil, lifebuoyPost, lobsterPot, fishBoxes, netHeap, tyre, lens, gull, handwheel, potBuoy } from './parts.js';

export const LOWYARD = { rect: [13.5, 71, 40.5, 85], drop: 0.7, flood: 0.5 };
export const PIER = { x0: 84, x1: 88, z0: 104, z1: 136, hx0: 80, hx1: 92, hz1: 140, deck: 0.35 };
export const SLIP = { x: 49.75, w: 6.5, z0: 104, z1: 121 };
export const BOAT = { x: 81.65, z: 119.5, keel: -2.0, len: 14, beam: 4.3, chine: 0.7, deck: 1.75, gun: 2.4 };
const WATER = -1.4, BED = -2.75;

/** Collision quad wound to face `out` (see parts.face). */
function colFace(kit, p, out, surface = 'metal', both = false) {
  const [a, b, c, d] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const dot = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2];
  if (dot >= 0 || both) kit.core.colQuad(a, b, c, d, surface);
  if (dot < 0 || both) kit.core.colQuad(a, d, c, b, surface);
}

/**
 * Boat hull in the local frame: bow towards -Z, keel bottom at y = 0, hard chine, flat deck, bulwarks with a
 * rising sheer. o: { len, beam, chine, deck, gun, sheer, mats: { hull, bottom, inner, deck, rail }, gate: { side, z0, z1 },
 * stations: [[t, gunwale half-beam factor, chine half-beam factor]] with t = 0 at the stern and 1 at the stem }.
 */
export function hull(kit, o) {
  const { len, beam } = o, hb = beam / 2, bw = o.bulwark ?? 0.07, m = o.mats, surf = o.surface || 'metal';
  let st = (o.stations || [[0, 0.88, 0.72], [0.08, 0.98, 0.82], [0.2, 1, 0.85], [0.62, 1, 0.85], [0.76, 0.88, 0.68], [0.88, 0.6, 0.38], [0.96, 0.28, 0.12], [1, 0.035, 0.012]]).map(([t, g, c]) => ({ t, g, c }));
  const zOf = (t) => len / 2 - t * len, tOf = (z) => (len / 2 - z) / len;
  const mix = (t) => { for (let i = 0; i < st.length - 1; i++) if (t >= st[i].t && t <= st[i + 1].t) { const k = (t - st[i].t) / (st[i + 1].t - st[i].t); return { t, g: st[i].g + (st[i + 1].g - st[i].g) * k, c: st[i].c + (st[i + 1].c - st[i].c) * k }; } return st[st.length - 1]; };
  if (o.gate) { for (const z of [o.gate.z0, o.gate.z1]) { const t = tOf(z); if (!st.some((s) => Math.abs(s.t - t) < 1e-3)) st.push(mix(t)); } st.sort((a, b) => a.t - b.t); }
  const gunY = (t) => o.gun + (o.sheer || 0) * t * t * t, chY = (t) => o.chine + (o.chineRise || 0) * t * t * t;
  const xAt = (s, y) => hb * (s.c + (s.g - s.c) * Math.min(1, Math.max(0, (y - chY(s.t)) / (gunY(s.t) - chY(s.t)))));
  const K = (s) => [0, (o.rake || 0) * s.t ** 4, zOf(s.t)], Ch = (s, sd) => [sd * hb * s.c, chY(s.t), zOf(s.t)], Dk = (s, sd) => [sd * xAt(s, o.deck), o.deck, zOf(s.t)], Gn = (s, sd) => [sd * hb * s.g, gunY(s.t), zOf(s.t)];
  const Gi = (s, sd) => [sd * Math.max(0.012, hb * s.g - bw), gunY(s.t), zOf(s.t)], Di = (s, sd) => [sd * Math.max(0.012, xAt(s, o.deck) - bw), o.deck, zOf(s.t)];
  const gated = (a, b, sd) => o.gate && sd === o.gate.side && zOf(a.t) <= o.gate.z1 + 1e-3 && zOf(b.t) >= o.gate.z0 - 1e-3;
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    for (const sd of [-1, 1]) {
      face(kit, m.bottom || m.hull, [K(a), K(b), Ch(b, sd), Ch(a, sd)], [sd * 0.3, -1, 0]);
      face(kit, m.hull, [Ch(a, sd), Ch(b, sd), Dk(b, sd), Dk(a, sd)], [sd, 0.1, 0]);
      colFace(kit, [Ch(a, sd), Ch(b, sd), Dk(b, sd), Dk(a, sd)], [sd, 0, 0], surf, true);
      if (o.collideBottom) colFace(kit, [K(a), K(b), Ch(b, sd), Ch(a, sd)], [sd * 0.3, -1, 0], surf, true);
      if (gated(a, b, sd)) continue;
      face(kit, m.hull, [Dk(a, sd), Dk(b, sd), Gn(b, sd), Gn(a, sd)], [sd, 0.1, 0]);
      face(kit, m.inner || m.hull, [Di(a, sd), Di(b, sd), Gi(b, sd), Gi(a, sd)], [-sd, 0, 0]);
      face(kit, m.rail || m.hull, [Gn(a, sd), Gn(b, sd), Gi(b, sd), Gi(a, sd)], [0, 1, 0]);
      colFace(kit, [Di(a, sd), Di(b, sd), Gi(b, sd), Gi(a, sd)], [sd, 0, 0], surf, true);
    }
    face(kit, m.deck, [Di(a, -1), Di(b, -1), Di(b, 1), Di(a, 1)], [0, 1, 0]);
    if (o.collide !== false) colFace(kit, [Di(a, -1), Di(b, -1), Di(b, 1), Di(a, 1)], [0, 1, 0], o.deckSurface || 'wood');
  }
  const s0 = st[0];
  facePoly(kit, m.hull, [Ch(s0, -1), Ch(s0, 1), Gn(s0, 1), Gn(s0, -1)], [0, 0, 1]);
  facePoly(kit, m.bottom || m.hull, [K(s0), Ch(s0, 1), Ch(s0, -1)], [0, 0, 1]);
  const ti = (p) => [p[0], p[1], p[2] - bw];
  face(kit, m.inner || m.hull, [ti(Di(s0, -1)), ti(Di(s0, 1)), ti(Gi(s0, 1)), ti(Gi(s0, -1))], [0, 0, -1]);
  face(kit, m.rail || m.hull, [Gn(s0, -1), Gn(s0, 1), ti(Gi(s0, 1)), ti(Gi(s0, -1))], [0, 1, 0]);
  colFace(kit, [Dk(s0, -1), Dk(s0, 1), Gn(s0, 1), Gn(s0, -1)], [0, 0, 1], surf, true);
  colFace(kit, [Ch(s0, -1), Ch(s0, 1), Dk(s0, 1), Dk(s0, -1)], [0, 0, 1], surf, true);
  return { hb, gunY, zOf, xAtGun: (z) => hb * mix(tOf(z)).g };
}

// ------------------------------------------------------------------------------------------------------
/**
 * The low yard: a sunken repair slip south of the pump house. Its floor is 0.7 m below the lot. While the
 * pumps are stopped the tide comes up through the old culvert; when `terminal.side.pumps` is solved the water
 * drains over a quarter of a minute. Returns nothing; registers anchors waterfront.lowyard.*.
 */
export function buildLowYard(kit, G) {
  const L = kit.LOT, [x0, z0, x1, z1] = LOWYARD.rect, fy = L - LOWYARD.drop, lin = { name: 'concrete_dirty', color: '#8f8c84' }, t = 0.25, core = kit.core;
  kit.slab({ rect: [x0, z0, x1, z1], y: fy, thick: 0.3, mat: 'concrete_dirty', map: 'pave' });
  const liner = (xa, za, xb, zb) => kit.box({ size: [xb - xa, LOWYARD.drop, zb - za], pos: [(xa + xb) / 2, fy, (za + zb) / 2], mat: lin, faces: kit.F.SIDES | kit.F.PY });
  liner(x0, z0, x1, z0 + t); liner(x0, z1 - t, x1, z1); liner(x0, z0 + t, x0 + t, z1 - t);
  liner(x1 - t, z0 + t, x1, 75.5); liner(x1 - t, 80.5, x1, z1 - t);
  kit.ramp({ from: [x1 - 5.5, fy, 78], to: [x1, L, 78], width: 5, solid: true, mat: 'concrete_dirty' });
  kit.stairs({ from: [21.5, fy, z0 + t + 1.12], dir: 'n', width: 2.0, height: LOWYARD.drop, mat: 'concrete' });
  for (const [a, b] of [[[x0, z0 - 0.12], [20.3, z0 - 0.12]], [[22.7, z0 - 0.12], [x1, z0 - 0.12]]]) kit.railing({ path: [[a[0], L, a[1]], [b[0], L, b[1]]], style: 'pipe', mat: { name: 'metal_painted', color: '#b89a1e', roughness: 0.7 } });
  kit.railing({ path: [[x0 - 0.12, L, z0], [x0 - 0.12, L, z1]], style: 'pipe', mat: { name: 'metal_painted', color: '#b89a1e', roughness: 0.7 } });
  for (const [xa, xb, z] of [[x0, x1, z0 - 0.34], [x0, x1, z1 + 0.34]]) core.box(kit.mat('hazard_stripes'), (xa + xb) / 2, L + 0.004, z, xb - xa, 0.008, 0.2, 0, kit.F.PY, 0.8);
  core.box(kit.mat('hazard_stripes'), x1 + 0.34, L + 0.004, 73.2, 0.2, 0.008, 4.4, 0, kit.F.PY, 0.8); core.box(kit.mat('hazard_stripes'), x1 + 0.34, L + 0.004, 82.8, 0.2, 0.008, 4.4, 0, kit.F.PY, 0.8);
  kit.sign({ text: 'LOW YARD\nFLOODS WHEN PUMPS STOP', pos: [x1 + 0.6, L + 1.5, 76.0], facing: 'e', style: 'warning', height: 0.5, width: 1.5, backing: true, double: true });
  kit.box({ size: [0.07, 1.3, 0.07], pos: [x1 + 0.62, L, 76.0], mat: PAL.galv, collide: false });
  // depth board on the west liner: a painted gauge the water climbs
  kit.sign({ text: '7\n5\n3\n1', pos: [x0 + t + 0.012, fy + 0.36, 76], facing: 'e', style: 'info', height: 0.68, width: 0.2 });

  // a hull on the stocks, half planked, under a tarpaulin
  const hx = 25.5, hz = 78.2;
  for (const dz of [-3, -1, 1, 3]) { kit.box({ size: [0.5, 0.4, 0.5], pos: [hx, fy, hz + dz], mat: PAL.tar }); kit.box({ size: [3.0, 0.16, 0.2], pos: [hx, fy + 0.38, hz + dz], mat: PAL.tar, collide: false }); }
  kit.at({ pos: [hx, fy + 0.55, hz], rotY: 4 }, () => {
    hull(kit, { len: 8.6, beam: 2.9, chine: 0.5, deck: 1.3, gun: 1.6, sheer: 0.4, rake: 0.5, chineRise: 0.4, mats: { hull: { name: 'wood_planks', color: '#a39a86' }, bottom: PAL.hullRed, inner: PAL.timber, deck: PAL.timber, rail: PAL.tar }, surface: 'wood', collideBottom: true });
    for (const z of [-2.2, 0.4, 2.8]) for (const s of [-1, 1]) kit._strut(kit.mat(PAL.tar), [s * 2.3, -0.5, z], [s * 1.2, 0.62, z], 0.14, 0.14);
    face(kit, 'tarp', [[-1.55, 1.68, 0.5], [1.55, 1.68, 0.5], [1.5, 1.7, 4.4], [-1.5, 1.7, 4.4]], [0, 1, 0], { double: true });
    face(kit, 'tarp', [[1.55, 1.68, 0.5], [1.5, 1.7, 4.4], [1.62, 0.8, 4.3], [1.7, 0.9, 0.6]], [1, 0.2, 0], { double: true });
    face(kit, 'tarp', [[-1.5, 1.7, 4.4], [1.5, 1.7, 4.4], [1.45, 0.9, 4.5], [-1.45, 1.05, 4.5]], [0, 0.2, 1], { double: true });
  });
  kit.box({ size: [1.3, 0.05, 2.6], pos: [29.3, fy + 0.75, 77.4], mat: PAL.timber, surface: 'wood' });                    // staging plank on trestles
  for (const z of [76.4, 78.4]) for (const sx of [-0.5, 0.5]) kit._strut(kit.mat(PAL.tar), [29.3 + sx, fy, z - 0.3 * Math.sign(sx)], [29.3 + sx * 0.6, fy + 0.74, z], 0.08, 0.08);
  kit.prop('barrel', { pos: [18.2, fy, 82.6], color: '#8a2f25' }); kit.prop('barrel', { pos: [19.0, fy, 83.2], color: '#6b6f73' });
  kit.prop('pallet', { pos: [33.4, fy, 83.2], rotY: 20 }); kit.prop('crate', { pos: [33.3, fy + 0.14, 83.2], rotY: 30 });
  kit.prop('cable_reel', { pos: [36.8, fy, 72.8], rotY: 30 }); kit.prop('tire_stack', { pos: [16.0, fy, 75.4] });
  kit.puddle({ pos: [22, fy, 82], size: [4.2, 2.4], rot: 15 }); kit.puddle({ pos: [32.5, fy, 74.5], size: [3.4, 2.2], rot: -20 }); kit.puddle({ pos: [18.5, fy, 78], size: [2.6, 3.6], rot: 80 });
  kit.decal('stain', { pos: [28, fy + 0.005, 80], size: 5 }); kit.decal('grime', { pos: [20, fy + 0.005, 74], size: 4 }); kit.decal('grime', { pos: [36, fy + 0.005, 82], size: 3.5 });
  // the old culvert the tide comes through (south liner) and its flap
  kit.cylinder({ pos: [30, fy + 0.02, z1 - 0.22], radius: 0.3, height: 0.24, axis: 'z', mat: { name: 'concrete', color: '#2a2c2e' }, segs: 12, collide: false });
  ring(kit, PAL.rust, [30, fy + 0.32, z1 - 0.36], 0.3, 0.035, { plane: 'z', segs: 12, tube: 5 });

  // flood water: a sheet that sinks when the pumps run. Dynamic so it can move; the puddles stay behind.
  const top = L - 0.2, low = fy - 0.06;
  const sheet = kit.dynamic(() => core.flags({ shadow: false }, () => core.poly(kit.mat('water'), [[x0 + t, 0, z1 - t], [x1 - t, 0, z1 - t], [x1 - t, 0, z0 + t], [x0 + t, 0, z0 + t]])));
  sheet.position.y = top; sheet.name = 'waterfront.lowyard.water';
  let level = null;
  kit.onUpdate((dt, G2) => {
    const dry = !!(G2 || G).flags.get('terminal.side.pumps');
    if (level === null) level = dry ? low : top;                           // a loaded save starts where it left off
    const want = dry ? low : top;
    if (level !== want) level = want > level ? Math.min(want, level + dt * 0.05) : Math.max(want, level - dt * 0.036);
    sheet.position.y = level; sheet.visible = level > low + 0.01;
  });
  kit.emitter({ kind: 'drip', pos: [30, fy + 0.5, z1 - 0.5], rate: 3, vel: [0, -0.3, -0.5] });

  kit.anchor('waterfront.lowyard', [27, L, z0 - 1.6], 180);
  kit.anchor('waterfront.lowyard.floor', [34, fy, 80], 90);
  kit.anchor('waterfront.lowyard.ramp', [x1 + 1.5, L, 78], 90);
}

// ------------------------------------------------------------------------------------------------------
/** The slipway west of the crane: a concrete ramp from the quay edge into the water, a skiff hauled out on it, a hand winch at its head. */
export function buildSlipway(kit, G) {
  const L = kit.LOT, { x, w, z0, z1 } = SLIP, core = kit.core, top = 0.35, slope = (top - BED) / (z1 - z0), yAt = (z) => top - (z - z0) * slope;
  kit.ramp({ from: [x, top, z0], to: [x, BED, z1], width: w, solid: true, mat: 'concrete_dirty' });
  kit.ramp({ from: [x, L, 102.75], to: [x, top, 103.58], width: w, solid: true, mat: 'diamond_plate', surface: 'metal' });       // plate over the coping
  for (const sx of [-1, 1]) {                                                                                                   // kerbs down both sides
    const kx = x + sx * (w / 2 - 0.12);
    kit._strut(kit.mat({ name: 'concrete', color: '#77756f' }), [kx, top + 0.09, z0 + 0.3], [kx, yAt(z1 - 1) + 0.09, z1 - 1], 0.24, 0.18);
    for (let z = 106; z < 118; z += 3.5) kit._strut(kit.mat('hazard_stripes'), [kx, yAt(z) + 0.185, z], [kx, yAt(z + 0.8) + 0.185, z + 0.8], 0.24, 0.012, false);
  }
  for (let z = 105.2; z < 112; z += 1.1) kit._strut(kit.mat({ name: 'concrete', color: '#55534e' }), [x - w / 2 + 0.5, yAt(z) + 0.012, z], [x + w / 2 - 0.5, yAt(z) + 0.012, z], 0.12, 0.024, false);   // grip ribs
  kit.decal('grime', { pos: [x - 0.6, yAt(110.2) + 0.02, 110.2], normal: [0, 1, slope], size: [w - 0.6, 3.2] });
  // hand winch at the head of the slip, wire down to the skiff's stem
  const wz = 95.2;
  kit.box({ size: [0.9, 0.12, 0.9], pos: [x, L, wz], mat: 'concrete' });
  for (const sx of [-0.3, 0.3]) kit.box({ size: [0.06, 0.8, 0.5], pos: [x + sx, L + 0.12, wz], mat: PAL.steel, collide: false });
  kit.cylinder({ pos: [x, L + 0.42, wz], radius: 0.2, height: 0.54, axis: 'x', mat: PAL.rust, segs: 10, collide: false });
  handwheel(kit, [x + 0.42, L + 0.62, wz], 0.3, 'x', PAL.steel);
  kit.collider({ size: [0.9, 0.95, 0.7], pos: [x, L, wz], surface: 'metal' });
  kit.cable({ from: [x, L + 0.62, wz + 0.2], to: [x + 0.3, yAt(106.2) + 0.72, 106.3], sag: 0.25, radius: 0.012, mat: PAL.steel });
  // the skiff, pitched to the slope on two rollers
  const sz = 108.6, pitch = (Math.atan(slope) * 180) / Math.PI;
  for (const dz of [-1.2, 1.3]) kit.cylinder({ pos: [x + 0.3, yAt(sz + dz) - 0.02, sz + dz], radius: 0.11, height: 1.5, axis: 'x', mat: PAL.tar, segs: 8, collide: false });
  kit.at({ pos: [x + 0.3, yAt(sz) + 0.2, sz], rot: [-pitch, 0, 0] }, () => {
    hull(kit, { len: 4.4, beam: 1.6, chine: 0.2, deck: 0.26, gun: 0.66, sheer: 0.16, rake: 0.2, chineRise: 0.18, bulwark: 0.035, mats: { hull: { name: 'wood_planks', color: '#2f5a6a' }, bottom: { name: 'wood_planks', color: '#5c2a22' }, inner: { name: 'wood_planks', color: '#b9b3a2' }, deck: PAL.timber, rail: PAL.tar }, surface: 'wood', collide: false });
    for (const z of [-0.6, 0.75]) kit.box({ size: [1.34, 0.04, 0.26], pos: [0, 0.48, z], mat: PAL.timber, collide: false });
    kit._strut(kit.mat(PAL.timber), [0.5, 0.52, -1.2], [0.62, 0.6, 1.9], 0.05, 0.035);          // an oar shipped along the thwarts
    kit.box({ size: [0.16, 0.02, 0.5], pos: [0.64, 0.6, 2.1], mat: PAL.timber, collide: false });
    ropeCoil(kit, [-0.25, 0.27, 1.4], { radius: 0.24, rope: 0.022, turns: 2 });
    potBuoy(kit, [0.2, 0.27, -1.3], { r: 0.13, stick: false });
  });
  kit.collider({ size: [1.5, 0.9, 4.4], pos: [x + 0.3, yAt(sz) - 0.1, sz], surface: 'wood' });
  kit.sign({ text: 'SLIPWAY\nKEEP CLEAR', pos: [x - w / 2 - 0.5, L + 1.55, 95.6], facing: 'n', style: 'warning', height: 0.44, width: 1.1, backing: true, double: true });
  kit.box({ size: [0.07, 1.35, 0.07], pos: [x - w / 2 - 0.5, L, 95.62], mat: PAL.galv, collide: false });
  kit.anchor('waterfront.slip', [x, L, 100.5], 180);
  kit.anchor('waterfront.slip.foot', [x - 1.6, yAt(112), 112], 180);
}

// ------------------------------------------------------------------------------------------------------
/** Works Pier: timber deck on tarred piles from the quay edge to a T-head at z = 140, lamps, rope rail, a ladder each side and the leading light. */
export function buildPier(kit, G) {
  const P = PIER, L = kit.LOT, core = kit.core, D = P.deck, tar = kit.mat(PAL.tar), xc = (P.x0 + P.x1) / 2;
  kit.slab({ rect: [P.x0, P.z0 - 0.02, P.x1, P.z1], y: D, thick: 0.12, mat: PAL.timber, surface: 'wood', shadow: true, map: 'pave' });
  kit.slab({ rect: [P.hx0, P.z1, P.hx1, P.hz1], y: D, thick: 0.12, mat: PAL.timber, surface: 'wood', shadow: true, map: 'pave' });
  kit.ramp({ from: [xc, L, 102.75], to: [xc, D, 103.58], width: P.x1 - P.x0, solid: true, mat: 'diamond_plate', surface: 'metal' });
  for (const x of [P.x0 + 0.3, xc, P.x1 - 0.3]) kit._strut(tar, [x, D - 0.27, P.z0 + 0.1], [x, D - 0.27, P.z1], 0.2, 0.3);
  for (const x of [P.hx0 + 0.3, P.hx1 - 0.3]) kit._strut(tar, [x, D - 0.27, P.z1 + 0.2], [x, D - 0.27, P.hz1 - 0.2], 0.2, 0.3);
  for (const z of [P.z1 + 0.3, P.hz1 - 0.3]) kit._strut(tar, [P.hx0, D - 0.27, z], [P.hx1, D - 0.27, z], 0.2, 0.3);
  const pile = (x, z, up) => {
    core.cyl(tar, [x, BED - 0.1, z], [x, D - 0.12 + (up ? 1.25 : 0), z], 0.19, 0.16, { segs: 8, caps: up ? 2 : 0 });
    if (up) { core.cyl(kit.mat(PAL.galv), [x, D + 1.13, z], [x, D + 1.16, z], 0.175, 0.175, { segs: 8 }); kit.collider({ size: [0.34, 1.15, 0.34], pos: [x, D, z], surface: 'wood' }); }
    kit.collider({ size: [0.34, D - BED, 0.34], pos: [x, BED, z], surface: 'wood' });
  };
  const posts = [];
  for (let z = 106; z <= 134; z += 4) {
    const up = (z - 106) % 8 === 0;
    pile(P.x0 + 0.16, z, up && (z < 112 || z > 128)); pile(P.x1 - 0.16, z, up);
    if (up) posts.push(z);
    kit._strut(tar, [P.x0 - 0.1, D - 0.5, z], [P.x1 + 0.1, D - 0.5, z], 0.24, 0.24);
    kit._strut(tar, [P.x0 + 0.16, D - 0.6, z], [P.x1 - 0.16, WATER - 0.3, z], 0.1, 0.1, false); kit._strut(tar, [P.x1 - 0.16, D - 0.6, z], [P.x0 + 0.16, WATER - 0.3, z], 0.1, 0.1, false);
  }
  for (const [x, z] of [[P.hx0 + 0.18, P.z1 + 0.2], [P.hx1 - 0.18, P.z1 + 0.2], [P.hx0 + 0.18, P.hz1 - 0.18], [xc, P.hz1 - 0.18], [P.hx1 - 0.18, P.hz1 - 0.18]]) pile(x, z, true);
  // kerb timbers and the rope rail on the east side
  for (const x of [P.x0 + 0.08, P.x1 - 0.08]) kit._strut(kit.mat(PAL.tar), [x, D + 0.07, P.z0 + 0.5], [x, D + 0.07, P.z1], 0.14, 0.14);
  for (let i = 0; i < posts.length - 1; i++) for (const h of [1.05, 0.6]) kit.cable({ from: [P.x1 - 0.16, D + h, posts[i]], to: [P.x1 - 0.16, D + h, posts[i + 1]], sag: 0.16, radius: 0.022, mat: PAL.rope });
  kit.cable({ from: [P.x1 - 0.16, D + 1.05, posts[posts.length - 1]], to: [P.hx1 - 0.18, D + 1.05, P.z1 + 0.2], sag: 0.12, radius: 0.022, mat: PAL.rope });
  for (const [a, b] of [[[P.hx1 - 0.18, P.z1 + 0.2], [P.hx1 - 0.18, P.hz1 - 0.18]], [[P.hx0 + 0.18, P.z1 + 0.2], [P.hx0 + 0.18, P.hz1 - 0.18]], [[P.hx0 + 0.18, P.hz1 - 0.18], [xc, P.hz1 - 0.18]]]) for (const h of [1.05, 0.6]) kit.cable({ from: [a[0], D + h, a[1]], to: [b[0], D + h, b[1]], sag: 0.1, radius: 0.022, mat: PAL.rope });
  kit.collider({ size: [0.12, 1.1, posts[posts.length - 1] - posts[0]], pos: [P.x1 - 0.16, D, (posts[0] + posts[posts.length - 1]) / 2], surface: 'wood' });
  kit.collider({ size: [0.12, 1.1, P.hz1 - P.z1 - 0.4], pos: [P.hx1 - 0.18, D, (P.z1 + P.hz1) / 2], surface: 'wood' }); kit.collider({ size: [0.12, 1.1, P.hz1 - P.z1 - 0.4], pos: [P.hx0 + 0.18, D, (P.z1 + P.hz1) / 2], surface: 'wood' });
  kit.collider({ size: [xc - P.hx0 - 0.2, 1.1, 0.12], pos: [(P.hx0 + xc) / 2, D, P.hz1 - 0.18], surface: 'wood' });
  // ladders out of the water: east face mid-pier, south face of the head
  kit.ladder({ id: 'waterfront.pier.ladder.e', pos: [P.x1 + 0.02, BED, 120], height: D - BED, facing: 'e' });
  kit.ladder({ id: 'waterfront.pier.ladder.s', pos: [P.hx1 - 2.2, BED, P.hz1 + 0.02], height: D - BED, facing: 's' });
  // lamps: two sodium lanterns on the stem (waterfront power)
  for (const z of [114, 130]) {
    kit.box({ size: [0.14, 3.6, 0.14], pos: [P.x1 - 0.16, D + 1.1, z], mat: PAL.tar, collide: false });
    kit._strut(tar, [P.x1 - 0.16, D + 4.55, z], [P.x1 - 1.0, D + 4.7, z], 0.08, 0.08);
    kit.box({ size: [0.34, 0.16, 0.3], pos: [P.x1 - 1.0, D + 4.5, z], mat: PAL.steel, collide: false });
    lens(kit, 'waterfront', SODIUM, [P.x1 - 1.0, D + 4.48, z], [0.24, 0.05, 0.2]);
    kit.light({ kind: 'post', pos: [P.x1 - 1.0, D + 4.35, z], color: SODIUM, intensity: 110, range: 16, fixture: false });
  }
  // pier furniture
  for (const [x, z] of [[P.x0 + 0.5, 115.5], [P.x0 + 0.5, 124.5], [P.hx0 + 1.2, P.z1 + 0.9], [P.hx1 - 1.2, P.hz1 - 0.9]]) kit.prop('mooring_bollard', { pos: [x, D, z] });
  kit.prop('bench', { pos: [xc + 1.2, D, P.hz1 - 0.75], rotY: 180 });
  lifebuoyPost(kit, [P.x1 - 0.45, D, 109], 90); lifebuoyPost(kit, [P.hx0 + 0.55, D, P.z1 + 2.2], -90);
  ropeCoil(kit, [P.x0 + 0.9, D, 127.6], { tail: 200 }); ropeCoil(kit, [P.hx1 - 1.5, D, P.z1 + 1.1], { old: true, radius: 0.5, turns: 4 });
  fishBoxes(kit, [P.x1 - 0.8, D, 121.6], { n: 3, rotY: 86 }); fishBoxes(kit, [P.x1 - 0.85, D, 122.5], { n: 5, rotY: 92 });
  lobsterPot(kit, [P.hx0 + 1.0, D, P.hz1 - 0.8], 20); lobsterPot(kit, [P.hx0 + 2.1, D, P.hz1 - 0.75], -8, { old: true }); lobsterPot(kit, [P.hx0 + 1.5, D + 0.3, P.hz1 - 0.78], 6);
  kit.collider({ size: [2.2, 0.62, 0.6], pos: [P.hx0 + 1.55, D, P.hz1 - 0.78], surface: 'wood' });
  netHeap(kit, [P.x0 + 0.95, D, 132.6], { size: 1.3 });
  gull(kit, [P.x1 - 0.16, D + 1.16, 122], 200); gull(kit, [P.hx0 + 0.18, D + 1.13, P.hz1 - 0.18], 150); gull(kit, [P.x0 + 0.16, D + 1.16, 130], 80);
  kit.decal('stain', { pos: [xc, D + 0.006, 118], size: 3 }); kit.decal('grime', { pos: [xc - 0.6, D + 0.006, 128], size: 2.6 });
  kit.sign({ text: 'WORKS PIER\nNO BERTHING WITHOUT A CHIT', pos: [P.x1 + 0.9, L + 1.9, 103.2], facing: 'n', style: 'info', height: 0.5, width: 1.9, backing: true });
  for (const dx of [-0.8, 0.8]) kit.box({ size: [0.07, 1.65, 0.07], pos: [P.x1 + 0.9 + dx, L, 103.22], mat: PAL.galv, collide: false });

  // ---- the leading light on the head: a lattice tower with the lantern gallery and the harbour radio dish, HELIX console `side.dish` at its foot ----
  const lx = P.hx1 - 1.3, lz = P.hz1 - 1.3, lh = 5.2, st = kit.mat(PAL.cream);
  for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) kit._strut(st, [lx + dx, D, lz + dz], [lx + dx * 0.45, D + lh, lz + dz * 0.45], 0.08, 0.08);
  for (let k = 0; k < 4; k++) { const y0 = D + 0.3 + k * 1.2, y1 = y0 + 1.2, f0 = 1 - 0.55 * ((y0 - D) / lh), f1 = 1 - 0.55 * ((y1 - D) / lh); for (const [a, b] of [[[-0.4, -0.4], [0.4, -0.4]], [[0.4, -0.4], [0.4, 0.4]], [[0.4, 0.4], [-0.4, 0.4]], [[-0.4, 0.4], [-0.4, -0.4]]]) { kit._strut(st, [lx + a[0] * f0, y0, lz + a[1] * f0], [lx + b[0] * f1, y1, lz + b[1] * f1], 0.04, 0.04, false); kit._strut(st, [lx + a[0] * f0, y0, lz + a[1] * f0], [lx + b[0] * f0, y0, lz + b[1] * f0], 0.04, 0.04, false); } }
  kit.cylinder({ pos: [lx, D + lh, lz], radius: 0.62, height: 0.07, mat: PAL.cream, segs: 10, collide: false });
  ring(kit, PAL.cream, [lx, D + lh + 0.75, lz], 0.6, 0.02, { segs: 10, tube: 4 });
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; core.cyl(st, [lx + Math.cos(a) * 0.6, D + lh + 0.07, lz + Math.sin(a) * 0.6], [lx + Math.cos(a) * 0.6, D + lh + 0.75, lz + Math.sin(a) * 0.6], 0.015, 0.015, { segs: 4, caps: 0 }); }
  kit.cylinder({ pos: [lx, D + lh + 0.07, lz], radius: 0.24, height: 0.22, mat: PAL.steel, segs: 10, collide: false });
  kit.cylinder({ pos: [lx, D + lh + 0.29, lz], radius: 0.26, height: 0.56, mat: 'glass', segs: 10, collide: false, caps: 0 });
  core.cyl(kit.mat({ name: 'metal_painted', color: '#7a211a', roughness: 0.6 }), [lx, D + lh + 0.85, lz], [lx, D + lh + 1.2, lz], 0.34, 0.05, { segs: 10, caps: 1 });
  kit.light({ kind: 'beacon', pos: [lx, D + lh + 1.3, lz], always: true });
  kit.collider({ size: [0.9, lh, 0.9], pos: [lx, D, lz], surface: 'metal' });
  kit.sign({ text: 'CALDER LEADING LIGHT  REAR', pos: [lx, D + 1.7, lz - 0.42], facing: 'n', style: 'plate', height: 0.1, width: 0.72 });
  // the harbour radio link: a drum antenna on the tower, pointing down the channel, and its HELIX console
  const dA = [lx - 0.2, D + 3.55, lz + 0.34], dB = [lx - 0.36, D + 3.6, lz + 0.72];
  core.cyl(kit.mat(PAL.steel), [lx - 0.08, D + 3.5, lz + 0.1], dA, 0.07, 0.07, { segs: 6, caps: 0 });
  core.cyl(kit.mat(PAL.galv), dA, dB, 0.56, 0.6, { segs: 14, caps: 1 });
  core.cyl(kit.mat({ name: 'plastic', color: '#d8d6cc', roughness: 0.8 }), dB, [lx - 0.375, D + 3.605, lz + 0.755], 0.6, 0.52, { segs: 14, caps: 2 });
  lens(kit, 'always', 0xff3524, [lx - 0.05, D + 3.2, lz + 0.28], [0.04, 0.04, 0.04]);
  kit.terminal({ id: 'side.dish', pos: [lx - 1.7, D, lz + 0.35], facing: 'n', label: 'HARBOUR RADIO', prompt: 'Use dish control',
    puzzle: { type: 'dish-angle', title: 'Harbour Radio Dish', briefing: 'The harbour dish was knocked off its bearing, so the boats outside hear nothing. Each diagram gives you one angle to work out. Dial it in and lock it.' } });
  kit.box({ size: [0.24, 0.34, 0.12], pos: [lx - 0.5, D + 1.1, lz - 0.46], mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.6 }, collide: false });      // harbour VHF handset box
  lens(kit, 'always', 0x38e07a, [lx - 0.5, D + 1.38, lz - 0.525], [0.03, 0.03, 0.01]);
  kit.sign({ text: 'VHF 14', pos: [lx - 0.5, D + 1.52, lz - 0.52], facing: 'n', style: 'plate', height: 0.08 });
  // the lantern itself and the fleet it calls home: only once `terminal.side.dish` is solved
  const lit = kit.dynamic(() => {
    lens(kit, 'always', 0xfff1c8, [lx, D + lh + 0.57, lz], [0.34, 0.44, 0.34]);
    const rr = kit.rng('fleet');
    for (let i = 0; i < 6; i++) {
      const bx = 20 + i * 26 + rr() * 12, bz = 176 + rr() * 46, len = 9 + rr() * 5;
      core.box(kit.mat({ name: 'metal_painted', color: '#14181b' }), bx, WATER + 0.6, bz, 3.2, 1.4, len, 0.3 + rr(), kit.F.ALL);
      core.box(kit.mat({ name: 'metal_painted', color: '#23282c' }), bx, WATER + 2.0, bz + 1, 2.2, 1.6, 3, 0.3, kit.F.ALL);
      lens(kit, 'always', RIDING, [bx, WATER + 4.6, bz], [0.3, 0.3, 0.3]); lens(kit, 'always', NAV_RED, [bx - 1.5, WATER + 2.6, bz], [0.24, 0.24, 0.24]); lens(kit, 'always', NAV_GREEN, [bx + 1.5, WATER + 2.6, bz], [0.24, 0.24, 0.24]);
      lens(kit, 'always', 0xffc070, [bx + 0.4, WATER + 2.3, bz + 1.2], [0.8, 0.35, 0.05]);
    }
  });
  lit.name = 'waterfront.fleet'; lit.visible = false;
  kit.onUpdate((dt, G2) => { lit.visible = !!(G2 || G).flags.get('terminal.side.dish'); });

  kit.anchor('waterfront.pier', [xc, L, 101.4], 180);
  kit.anchor('waterfront.pier.mid', [xc, D, 120], 180);
  kit.anchor('waterfront.pier.head', [xc + 1.0, D, P.z1 + 1.6], 180);
  kit.anchor('waterfront.pier.vhf', [lx - 0.5, D, lz - 1.3], 180);
  kit.anchor('waterfront.pier.dish', [lx - 1.7, D, lz - 0.75], 180);
  kit.zone('waterfront.pier', [P.hx0 - 6, P.z0, P.hx1 + 2, P.hz1 + 1], { ambience: 'waterfront', label: 'Works Pier', power: 'waterfront', y0: -4, y1: 12 });
}

// ------------------------------------------------------------------------------------------------------
/** The workboat Petrel, moored bow to seaward on the west side of the pier. Boardable by a gangplank; a cache on the aft deck. */
export function buildWorkboat(kit, G) {
  const B = BOAT, P = PIER, core = kit.core, dk = B.deck, gy = B.gun;
  kit.at({ pos: [B.x, B.keel, B.z], rotY: 180 }, () => {                         // local: bow at -Z (world south), +X is world west (starboard)
    const h = hull(kit, { len: B.len, beam: B.beam, chine: B.chine, deck: dk, gun: gy, sheer: 0.55, chineRise: 0.5, rake: 0.6, mats: { hull: PAL.hull, bottom: PAL.hullRed, inner: PAL.cream, deck: { name: 'wood_planks', color: '#6b5f50' }, rail: { name: 'metal_painted', color: '#15191c' } }, gate: { side: -1, z0: 1.75, z1: 2.85 }, deckSurface: 'wood' });
    core.box(kit.mat(PAL.hullRed), 0, B.chine + 0.08, 0.4, B.beam * 0.985 + 0.02, 0.16, B.len * 0.4, 0, kit.F.PX | kit.F.NX);            // boot topping band amidships
    // wheelhouse forward of amidships
    const wx = 1.3, wz0 = -3.9, wz1 = -0.7, wh = 2.15, cream = PAL.cream, tk = 0.08;
    const wall = (from, to, openings) => kit.wall({ from, to, y0: dk, height: wh, thick: tk, mat: cream, matBack: { name: 'wood_planks', color: '#8c7a5e' }, openings, trim: false, map: false });
    wall([-wx, wz0], [wx, wz0], [{ at: wx, width: 2.0, height: 0.72, sill: 1.12, type: 'window' }]);
    wall([wx, wz0], [wx, wz1], [{ at: 1.5, width: 2.0, height: 0.72, sill: 1.12, type: 'window' }]);
    wall([-wx, wz1], [-wx, wz0], [{ at: 1.7, width: 2.0, height: 0.72, sill: 1.12, type: 'window' }]);
    wall([wx, wz1], [-wx, wz1], [{ at: 0.75, width: 0.85, height: 1.9, sill: 0, type: 'open' }, { at: 1.95, width: 0.8, height: 0.6, sill: 1.2, type: 'window' }]);
    const g = kit.mat('glass_dirty');
    core.flags({ shadow: false }, () => {
      core.quad(g, [-1, dk + 1.12, wz0], [1, dk + 1.12, wz0], [1, dk + 1.84, wz0], [-1, dk + 1.84, wz0], { double: true });
      for (const s of [-1, 1]) core.quad(g, [s * wx, dk + 1.12, wz0 + 0.5], [s * wx, dk + 1.12, wz0 + 2.7], [s * wx, dk + 1.84, wz0 + 2.7], [s * wx, dk + 1.84, wz0 + 0.5], { double: true });
    });
    kit.box({ size: [wx * 2 + 0.5, 0.07, wz1 - wz0 + 0.7], pos: [0, dk + wh, (wz0 + wz1) / 2 + 0.1], mat: { name: 'metal_painted', color: '#22282c' } });
    kit.box({ size: [wx * 2 + 0.14, 0.1, 0.1], pos: [0, dk + wh - 0.1, wz1 + 0.04], mat: { name: 'metal_painted', color: '#22282c' }, collide: false });
    // inside: console, wheel, a dim plotter, the skipper's flask
    kit.box({ size: [2.2, 0.95, 0.55], pos: [0, dk, wz0 + 0.38], mat: { name: 'wood_planks', color: '#4b3a2a' } });
    handwheel(kit, [0.35, dk + 1.12, wz0 + 0.72], 0.26, 'z', { name: 'wood_planks', color: '#8a6a44' });
    core.cyl(kit.mat(PAL.steel), [0.35, dk + 1.12, wz0 + 0.72], [0.35, dk + 1.0, wz0 + 0.5], 0.03, 0.03, { segs: 5, caps: 0 });
    lens(kit, 'always', 0x1f8a55, [-0.55, dk + 1.02, wz0 + 0.5], [0.4, 0.26, 0.02]);
    kit.box({ size: [0.46, 0.32, 0.06], pos: [-0.55, dk + 0.86, wz0 + 0.53], mat: PAL.steel, collide: false });
    kit.cylinder({ pos: [0.9, dk + 0.95, wz0 + 0.4], radius: 0.045, height: 0.24, mat: PAL.red, segs: 6, collide: false });
    kit.light({ kind: 'screen', pos: [0, dk + 1.5, wz0 + 1.2], always: true, color: 0x39d98a, fixture: false });
    kit.sign({ text: 'PETREL', pos: [wx + 0.045, dk + 0.72, -2.3], facing: 'w', style: 'stencil', height: 0.3, width: 1.3, color: '#1f3a44' });
    kit.sign({ text: 'PETREL', pos: [-wx - 0.045, dk + 0.72, -2.3], facing: 'e', style: 'stencil', height: 0.3, width: 1.3, color: '#1f3a44' });
    kit.sign({ text: 'PETREL   PORT CALDER', pos: [0, gy - 0.34, B.len / 2 + 0.02], facing: 's', style: 'stencil', height: 0.26, width: 2.6, color: '#e4decb' });
    // mast, crosstree, lights (self-powered: the boat has its own batteries)
    const mz = wz1 - 0.5, my = dk + wh + 0.07;
    core.cyl(kit.mat(cream), [0, my, mz], [0, my + 3.2, mz], 0.06, 0.035, { segs: 6, caps: 2 });
    kit._strut(kit.mat(cream), [-1.0, my + 1.9, mz], [1.0, my + 1.9, mz], 0.05, 0.05);
    kit._strut(kit.mat(PAL.steel), [-0.6, my + 0.5, mz - 1.2], [0.6, my + 0.5, mz - 1.2], 0.9, 0.08);
    core.cyl(kit.mat(PAL.steel), [0, my, mz - 1.2], [0, my + 0.46, mz - 1.2], 0.05, 0.05, { segs: 5, caps: 0 });
    for (const s of [-1, 1]) kit.cable({ from: [0, my + 3.1, mz], to: [s * (h.hb - 0.1), gy + 0.02, mz + 0.9], sag: 0.02, radius: 0.008 });
    kit.cable({ from: [0, my + 3.15, mz], to: [0, h.gunY(1) + 0.05, -B.len / 2 + 0.35], sag: 0.05, radius: 0.008 });
    kit.light({ kind: 'beacon', pos: [0, my + 3.3, mz], always: true, color: RIDING, flicker: 'buzz' });
    kit.light({ kind: 'beacon', pos: [-wx - 0.12, dk + wh + 0.16, wz0 + 0.5], always: true, color: NAV_RED, flicker: 'buzz' });
    kit.light({ kind: 'beacon', pos: [wx + 0.12, dk + wh + 0.16, wz0 + 0.5], always: true, color: NAV_GREEN, flicker: 'buzz' });
    kit.light({ kind: 'wall', pos: [0, dk + wh - 0.2, wz1 + 0.1], facing: 'n', always: true, color: 0xffc98a, intensity: 10, range: 7 });        // deck lamp over the door
    // working deck aft: hatch, winch, samson post, gear
    kit.box({ size: [1.5, 0.28, 1.3], pos: [0.15, dk, 1.7], mat: { name: 'wood_planks', color: '#55493a' } });
    kit.box({ size: [1.56, 0.04, 1.36], pos: [0.15, dk + 0.28, 1.7], mat: 'tarp', collide: false });
    kit.cylinder({ pos: [0.9, dk + 0.12, 4.3], radius: 0.27, height: 0.9, axis: 'x', mat: PAL.rust, segs: 10 });
    for (const s of [-0.5, 0.5]) kit.box({ size: [0.07, 0.72, 0.6], pos: [0.9 + s, dk, 4.3], mat: PAL.steel, collide: false });
    kit.box({ size: [0.18, 0.95, 0.18], pos: [0, dk, 5.9], mat: PAL.tar }); kit._strut(kit.mat(PAL.tar), [-0.3, dk + 0.7, 5.9], [0.3, dk + 0.7, 5.9], 0.08, 0.08);
    kit.box({ size: [0.2, 0.7, 0.2], pos: [0, dk, -5.6], mat: PAL.tar, collide: false });
    kit.cache({ id: 'waterfront.boat', pos: [1.25, dk, 0.2], facing: 'e', lock: null, title: 'Petrel deck locker', loot: [{ kind: 'cell', amount: 16 }, { kind: 'credits', amount: 45 }] });
    ropeCoil(kit, [-1.2, dk, 5.2], { tail: 250 }); ropeCoil(kit, [0.5, dk, -5.0], { radius: 0.3, turns: 2, old: true });
    fishBoxes(kit, [-1.35, dk, 3.6], { n: 3, rotY: 90 }); fishBoxes(kit, [-1.3, dk, 4.35], { n: 2, rotY: 84 });
    lobsterPot(kit, [1.3, dk, 5.7], 80); lobsterPot(kit, [1.32, dk + 0.3, 5.75], 86, { old: true }); lobsterPot(kit, [0.9, dk, 6.45], 4);
    netHeap(kit, [-0.9, dk, 6.2], { size: 1.1, collide: false });
    potBuoy(kit, [1.7, dk, 3.2], { lean: 0.2 }); potBuoy(kit, [1.75, dk, 2.85], { mat: PAL.yellow, lean: -0.1 });
    lifebuoyRing(kit, [wx + 0.1, dk + 1.0, wz1 - 0.35]);
    for (const z of [-2.5, 0.2, 4.4]) { tyre(kit, [-(h.xAtGun(z) + 0.1), gy - 0.42, z], 'x'); core.cyl(kit.mat(PAL.ropeOld), [-(h.xAtGun(z) + 0.1), gy - 0.14, z], [-(h.xAtGun(z) - 0.05), gy + 0.03, z], 0.014, 0.014, { segs: 4, caps: 0 }); }
    gull(kit, [0.7, dk + wh + 0.07, wz0 + 0.8], 40);
  });
  // gangplank from the pier through the bulwark gate (world frame)
  const gz = B.z - 2.3, deckY = B.keel + dk;
  kit.ramp({ from: [P.x0 + 0.35, P.deck + 0.03, gz], to: [B.x + B.beam / 2 - 1.2, deckY + 0.03, gz], width: 0.95, thick: 0.06, mat: PAL.timber, surface: 'wood' });
  for (let k = 1; k < 6; k++) { const f = k / 6, x = P.x0 + 0.35 + (B.x + B.beam / 2 - 1.2 - P.x0 - 0.35) * f, y = P.deck + 0.03 + (deckY - P.deck) * f; kit.box({ size: [0.04, 0.025, 0.9], pos: [x, y, gz], mat: PAL.tar, collide: false }); }
  // mooring lines to the pier bollards
  const gunW = B.keel + gy;
  kit.cable({ from: [B.x + 0.9, gunW + 0.5, B.z + B.len / 2 - 0.9], to: [P.x0 + 0.5, P.deck + 0.5, 124.5], sag: 0.35, radius: 0.03, mat: PAL.rope });
  kit.cable({ from: [B.x + 1.7, gunW + 0.05, B.z - 5.4], to: [P.x0 + 0.5, P.deck + 0.5, 115.5], sag: 0.3, radius: 0.03, mat: PAL.rope });
  kit.cable({ from: [B.x + 1.9, gunW + 0.05, B.z - 6.6], to: [P.x0 + 0.16, P.deck + 0.9, 110], sag: 0.3, radius: 0.03, mat: PAL.rope });
  kit.anchor('waterfront.boat', [B.x - 0.6, deckY, B.z - 3.4], 180);
  kit.anchor('waterfront.boat.plank', [P.x0 + 1.2, P.deck, gz], 90);
  kit.anchor('waterfront.boat.wheel', [B.x, deckY, B.z + 2.6], 180);
}

/** Lifebuoy hung flat on a bulkhead that faces local +X. */
function lifebuoyRing(kit, c) { ring(kit, PAL.orange, c, 0.3, 0.07, { plane: 'x', segs: 12, tube: 6, alt: (i) => (i % 3 === 0 ? PAL.white : PAL.orange) }); }
