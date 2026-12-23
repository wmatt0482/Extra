// Coil Alley (x 52 to 56): dressing only, the cobbles belong to the streets sector. A drain channel down the middle,
// the feeder conduits on the garage wall that cross into the substation, a steam vent, wall lamps, posts for the
// festoon cables. The substation side gate at (56, -10) and the ground in front of it stay clear.
import { X1, Y, STEEL, GALV } from './layout.js';

const L = Y[0];

/** Slotted drain down the crown of the alley. */
function channel(kit) {
  const C = kit.core, F = kit.F, dark = kit.mat({ name: 'metal_painted', color: '#0c0d0e', roughness: 0.9 }), st = kit.mat({ name: 'concrete', color: '#8a8a84' });
  C.flags({ shadow: false }, () => {
    for (const [z0, z1] of [[-30.6, -0.4], [0.4, 30.6]]) {
      const zc = (z0 + z1) / 2, d = z1 - z0; for (const s of [-1, 1]) C.box(st, 54 + s * 0.2, L + 0.006, zc, 0.12, 0.012, d, 0, F.PY); C.box(dark, 54, L + 0.004, zc, 0.28, 0.008, d, 0, F.PY);
      C.flags({ detail: true }, () => C.quad(kit.mat('metal_grate'), [53.86, L + 0.013, z1], [54.14, L + 0.013, z1], [54.14, L + 0.013, z0], [53.86, L + 0.013, z0]));
    }
    C.box(dark, 54, L + 0.005, 0, 0.7, 0.01, 0.7, 0, F.PY); C.quad(kit.mat('metal_grate'), [53.65, L + 0.016, 0.35], [54.35, L + 0.016, 0.35], [54.35, L + 0.016, -0.35], [53.65, L + 0.016, -0.35]);
  });
}

/** Conduit bundle on the garage's spandrel, a marshalling box, and the overhead crossing to the substation wall. */
function conduits(kit) {
  const C = kit.core, F = kit.F, g = kit.mat(GALV), rub = kit.mat({ name: 'rubber', color: '#17181b' }), st = kit.mat(STEEL), xw = X1 + 0.09, rows = [2.92, 3.06, 3.2, 3.34];
  C.flags({ shadow: false }, () => {
    rows.forEach((y, i) => C.cyl(i % 2 ? rub : g, [xw, y, -29.6], [xw, y, 23.8], 0.045, 0.045, { segs: 6, caps: 3 }));
    for (let z = -28; z < 23; z += 3) C.box(st, X1 + 0.05, 3.13, z, 0.1, 0.62, 0.06, 0, F.ALL);
    // crossing: three conduits on a light truss at z -17.6, clear of the gate and above head height
    for (let i = 0; i < 3; i++) { const z = -17.72 + i * 0.12; C.cyl(g, [xw, 3.06, z], [xw, 4.1, z], 0.04, 0.04, { segs: 6, caps: 0 }); C.cyl(g, [xw, 4.1, z], [56.1, 4.1, z], 0.04, 0.04, { segs: 6, caps: 0 }); C.cyl(g, [56.1, 4.14, z], [56.1, 3.2, z], 0.04, 0.04, { segs: 6, caps: 0 }); }
    for (const z of [-17.86, -17.34]) { kit._strut(st, [X1, 3.98, z], [56.1, 3.98, z], 0.05, 0.08, false); kit._strut(st, [X1 + 0.02, 3.4, z], [52.7, 3.98, z], 0.04, 0.04, false); }
    for (let i = 0; i < 6; i++) C.box(st, 52.4 + i * 0.7, 3.99, -17.6, 0.04, 0.05, 0.52, 0, F.ALL);
  });
  // marshalling cabinet with its drop
  C.box(kit.mat({ name: 'metal_painted', color: '#7d8a80', roughness: 0.6 }), X1 + 0.2, L + 1.0, -21.2, 0.4, 1.7, 1.1, 0, F.ALL); C.colBox(X1 + 0.2, L + 1.0, -21.2, 0.4, 1.8, 1.1, 0, 'metal'); C.box(st, X1 + 0.402, L + 1.0, -21.2, 0.004, 1.6, 0.014, 0, F.PX);
  for (const dz of [-0.3, -0.1, 0.1, 0.3]) C.cyl(g, [X1 + 0.14, L + 1.85, -21.2 + dz], [X1 + 0.14, 2.92, -21.2 + dz], 0.035, 0.035, { segs: 6, caps: 0 });
  kit.sign({ text: 'FEEDER MARSHALLING\nCALDER GRID', pos: [X1 + 0.41, L + 1.45, -20.93], facing: 'e', style: 'warning', height: 0.24, width: 0.46 });
}

export function buildAlley(kit) {
  const C = kit.core, F = kit.F, st = kit.mat(STEEL);
  channel(kit); conduits(kit);
  // posts across the open bands that carry the festoon cables of the streets sector (52.1, 5.2, z)
  for (const z of [-20, 4, 22]) { C.box(st, X1 + 0.05, 5.15, z, 0.09, 1.95, 0.12, 0, F.ALL); C.cyl(kit.mat('chrome'), [X1 + 0.1, 5.2, z], [X1 + 0.17, 5.2, z], 0.03, 0.03, { segs: 6 }); }
  // vent with steam by the drain, and a low one from the pump sump
  C.box(st, 52.55, L + 0.1, 15.2, 0.9, 0.2, 0.9, 0, F.NOBOTTOM); C.quad(kit.mat('metal_grate'), [52.15, L + 0.205, 15.6], [52.95, L + 0.205, 15.6], [52.95, L + 0.205, 14.8], [52.15, L + 0.205, 14.8]); C.colBox(52.55, L + 0.1, 15.2, 0.9, 0.2, 0.9, 0, 'metal'); kit.emitter({ kind: 'steam', pos: [52.55, L + 0.25, 15.2] });
  // lamps on the spandrel: one on its own battery that cannot settle, the others on the garage circuit
  kit.light({ kind: 'wall', pos: [X1 + 0.12, 3.62, -7.6], facing: 'e', always: true, flicker: 'flicker', color: 0xffc98a, intensity: 20, range: 10 });
  for (const z of [-26, 9, 20]) kit.light({ kind: 'wall', pos: [X1 + 0.12, 3.62, z], facing: 'e', zone: 'garage', color: 0xffd9a4, intensity: 22, range: 11 });
  kit.sign({ text: 'KESSLER PARKING\nPEDESTRIANS', pos: [X1 + 0.02, L + 2.86, -10], facing: 'e', style: 'info', height: 0.34, width: 1.5, lift: 0.02 }); kit.sign({ text: 'NO STOPPING\nCABLE WORKS', pos: [X1 + 0.02, L + 0.72, 6.6], facing: 'e', style: 'warning', height: 0.42, width: 0.95 });
  kit.sign({ text: 'COIL ALLEY', pos: [X1 + 0.02, L + 2.9, 30.0 - 6.6], facing: 'e', style: 'street', height: 0.26, width: 1.3 });
  // what gathers in an alley
  kit.prop('dumpster', { pos: [52.72, L, -15.6], rotY: -90, color: '#2c4460' }); for (const [x, z] of [[52.6, -14.2], [52.9, -17.2], [52.5, 9.9], [55.4, 24.4]]) kit.prop('trash_bag', { standIn: true, pos: [x, L, z], rotY: z * 31 });
  kit.prop('cardboard_box', { standIn: true, pos: [53.0, L, 10.6], rotY: 24 }); kit.prop('cardboard_box', { standIn: true, pos: [52.7, L, -26.0], rotY: 70 }); kit.prop('bike_rack', { pos: [52.65, L, 27.6], rotY: 90 });
  kit.prop('cable_reel', { standIn: true, pos: [55.1, L, -22.6], rotY: 8 });
  for (const [t, x, z, s, r] of [['leak', 0, -4, [2.2, 1.9], 0], ['leak', 0, 12, [1.8, 1.9], 0]]) kit.decal(t, { pos: [X1 + 0.002, L + 0.9, z], normal: [1, 0, 0], size: s, rot: r });
  for (const [t, x, z, s, r] of [['oil', 54.4, -24, 1.6, 0], ['stain', 53.4, 12.6, 2.2, 40], ['leaves', 52.6, 2.2, 1.6, 0], ['leaves', 55.5, -4.4, 1.4, 60], ['tiremarks', 54.1, 25, [1.8, 6], 0]]) kit.decal(t, { pos: [x, L, z], size: s, rot: r, opacity: 0.7 });
  for (const [x, z, s, r] of [[54.2, -12.8, [1.6, 3.4], 6], [53.7, 8.6, [1.5, 3.2], -8]]) kit.puddle({ pos: [x, L, z], size: s, rot: r });
}
