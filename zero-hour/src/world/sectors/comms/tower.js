// Meridian Relay Station: the lattice relay tower. Four legs tapering from a 7 m base to a mast at 35 m, banded
// red and white, with a caged ladder up the middle to a grated platform at 12 m, antenna drums and panels above,
// and red aircraft beacons that burn whether the district has power or not.
import { C, dish } from './parts.js';

export const TOWER = [-97, -113];

export function buildTower(kit, G) {
  const L = kit.LOT, [TX, TZ] = TOWER, TOP = 30, PY = L + 12, core = kit.core;
  const hw = (h) => 3.5 - 2.9 * (h / TOP), corner = (i, h) => [TX + (i === 0 || i === 3 ? -1 : 1) * hw(h), L + h, TZ + (i < 2 ? -1 : 1) * hw(h)];   // 0 NW, 1 NE, 2 SE, 3 SW
  const steel = kit.mat(C.steel);
  // the paint carries a little light of its own, so the bands read against the lit skyline from three streets away
  const red = kit.mat({ ...C.lattice, emissive: '#ff4a2e', emissiveIntensity: 0.22 }), white = kit.mat({ ...C.latticeW, emissive: '#dfe6ea', emissiveIntensity: 0.2 });
  for (let k = 0; k < 10; k++) {
    const h0 = k * 3, h1 = h0 + 3, m = k % 2 ? white : red, lw = 0.24 - k * 0.012, bw = 0.1 - k * 0.004;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, a0 = corner(i, h0), a1 = corner(i, h1), b0 = corner(j, h0), b1 = corner(j, h1);
      kit._strut(m, a0, a1, lw, lw, false);                                   // leg
      kit._strut(m, a1, b1, bw, bw, false);                                   // ring
      const south = i === 2;                                                  // the SE -> SW face is the way in: no bracing in the first bay
      if (south && k === 0) continue;
      if (k < 5) { kit._strut(m, a0, b1, bw, bw, false); kit._strut(m, b0, a1, bw, bw, false); }
      else if ((k + i) % 2) kit._strut(m, a0, b1, bw, bw, false); else kit._strut(m, b0, a1, bw, bw, false);
    }
  }
  // mast, lightning rod and footings
  kit.cylinder({ pos: [TX, L + TOP, TZ], radius: 0.16, height: 4.4, mat: C.latticeW, segs: 8, collide: false }); kit.cylinder({ pos: [TX, L + TOP + 4.4, TZ], radius: 0.03, height: 1.6, mat: C.steel, segs: 5, collide: false });
  kit.box({ size: [1.6, 0.1, 1.6], pos: [TX, L + TOP, TZ], mat: C.steel, collide: false });
  for (let i = 0; i < 4; i++) { const c = corner(i, 0); kit.box({ size: [1.3, 0.5, 1.3], pos: [c[0], L, c[2]], mat: 'concrete' }); kit.box({ size: [0.5, 0.06, 0.5], pos: [c[0], L + 0.5, c[2]], mat: C.steel, collide: false }); }
  // colliders: legs up to the platform rail, and the braced faces of the first bay (the south face stays open)
  for (let i = 0; i < 4; i++) for (const [ha, hb] of [[0.5, 1.5], [1.5, 2.5], [2.5, 3.5], [11.8, 13.2]]) { const c = corner(i, (ha + hb) / 2); core.colBox(c[0], L + (ha + hb) / 2, c[2], 0.34, hb - ha, 0.34, 0, 'metal'); }
  core.colBox(TX - 3.36, L + 1.5, TZ, 0.2, 3, 6.4, 0, 'metal'); core.colBox(TX + 3.36, L + 1.5, TZ, 0.2, 3, 6.4, 0, 'metal'); core.colBox(TX, L + 1.5, TZ - 3.36, 6.4, 3, 0.2, 0, 'metal');
  // gravel pad and kerb
  kit.box({ size: [8.6, 0.06, 8.6], pos: [TX, L, TZ], mat: { name: 'concrete', color: '#8b8d8a' }, collide: false });

  // ---- ladder and platform -----------------------------------------------------------------------------------
  kit.box({ size: [0.5, 12.0, 0.14], pos: [TX, L, TZ - 0.09], mat: C.steel });                      // ladder spine
  for (let h = 3; h <= 9; h += 3) { kit._strut(steel, [TX, L + h, TZ - 0.1], [TX - hw(h), L + h, TZ - hw(h)], 0.07, 0.07, false); kit._strut(steel, [TX, L + h, TZ - 0.1], [TX + hw(h), L + h, TZ - hw(h)], 0.07, 0.07, false); }
  kit.ladder({ id: 'comms.tower', pos: [TX, L, TZ], height: 12, facing: 's', cage: true });
  kit.sign({ text: 'RELAY TOWER 1\nCLIMBING: TWO PERSONS,\nHARNESS AND HELMET', pos: [TX - 1.1, L + 1.6, TZ + 3.56], facing: 's', style: 'warning', height: 0.6, width: 1.5, double: true, backing: true });
  kit.box({ size: [0.08, 1.9, 0.08], pos: [TX - 1.1, L, TZ + 3.5], mat: C.steel, collide: false });
  const R = 3.3, deck = [TX - R, TZ - R, TX + R, TZ + R];
  kit.slab({ rect: deck, y: PY, thick: 0.07, mat: 'metal_grate', holes: [[TX - 0.52, TZ - 0.02, TX + 0.52, TZ + 1.05]], map: false });
  for (const s of [-1, 1]) { kit.beam({ from: [TX - R, PY - 0.2, TZ + s * (R - 0.1)], to: [TX + R, PY - 0.2, TZ + s * (R - 0.1)], size: [0.14, 0.26], profile: 'I', mat: C.steel }); kit.beam({ from: [TX + s * (R - 0.1), PY - 0.2, TZ - R], to: [TX + s * (R - 0.1), PY - 0.2, TZ + R], size: [0.14, 0.26], profile: 'I', mat: C.steel }); }
  for (const s of [-1.1, 1.1]) kit.beam({ from: [TX + s, PY - 0.2, TZ - R], to: [TX + s, PY - 0.2, TZ + R], size: [0.1, 0.2], profile: 'I', mat: C.steel });
  kit.railing({ path: [[TX - R + 0.05, PY, TZ - R + 0.05], [TX + R - 0.05, PY, TZ - R + 0.05], [TX + R - 0.05, PY, TZ + R - 0.05], [TX - R + 0.05, PY, TZ + R - 0.05]], closed: true, height: 1.1, collide: true, mat: C.yellow });
  kit.railing({ path: [[TX - 0.56, PY, TZ + 0.3], [TX - 0.56, PY, TZ + 1.1], [TX + 0.56, PY, TZ + 1.1], [TX + 0.56, PY, TZ + 0.3]], height: 1.0, collide: true, mat: C.yellow });
  kit.cache({ id: 'comms.tower', pos: [TX - 1.9, PY, TZ - 2.5], facing: 's', lock: false, title: 'Rigger\'s kit box', loot: [{ kind: 'core', amount: 1 }, { kind: 'credits', amount: 60 }, { kind: 'cell', amount: 30 }, { kind: 'medkit', amount: 1 }] });
  kit.box({ size: [0.6, 0.5, 0.4], pos: [TX + 2.2, PY, TZ - 2.6], mat: C.yellow }); kit.prop('cable_reel', { pos: [TX + 2.3, PY, TZ + 2.2], scale: 0.55 });
  kit.light({ kind: 'emergency', pos: [TX + 3.2, PY + 2.4, TZ - 3.2] }); kit.box({ size: [0.06, 2.5, 0.06], pos: [TX + 3.2, PY, TZ - 3.2], mat: C.steel, collide: false });
  kit.light({ kind: 'emergency', pos: [TX, L + 3.1, TZ - 0.3] });
  kit.anchor('m2.tower', [TX, L, TZ + 5], 0); kit.anchor('comms.platform', [TX - 1, PY, TZ - 1.6], 180);

  // ---- antennas ---------------------------------------------------------------------------------------------
  const drum = (h, i, r, az) => { const c = corner(i, h), dx = -Math.sin((az * Math.PI) / 180), dz = -Math.cos((az * Math.PI) / 180), p = [c[0] + dx * 0.5, c[1], c[2] + dz * 0.5];
    core.cyl(kit.mat(C.white), p, [p[0] + dx * 0.5, p[1], p[2] + dz * 0.5], r, r, { segs: 14, caps: 3 }); kit._strut(steel, c, p, 0.08, 0.08, false); };
  drum(16.5, 2, 0.75, -100); drum(19.5, 0, 0.6, 30); drum(22.5, 1, 0.7, -60); drum(25.5, 3, 0.55, 150); drum(18, 3, 0.5, 100);
  for (let i = 0; i < 4; i++) for (const h of [27.2, 29]) { const c = corner(i, h), s = i === 0 || i === 3 ? -1 : 1; kit.box({ size: [0.16, 1.5, 0.28], pos: [c[0] + s * 0.3, c[1] - 0.75, c[2]], mat: C.white, collide: false }); }
  dish(kit, { pos: [TX + 2.1, PY, TZ + 2.0], radius: 0.8, mast: 1.7, az: -70, el: 8, collide: false });
  // feeder cables down the north-east leg and across to the station roof
  for (const o of [-0.1, 0.1]) kit._strut(kit.mat(C.dark), [corner(1, 0.4)[0] - 0.2 + o, L + 0.4, corner(1, 0.4)[2] + 0.2], [corner(1, 26)[0] - 0.2 + o, L + 26, corner(1, 26)[2] + 0.2], 0.05, 0.05, false);
  kit.cable({ from: [TX + hw(9), L + 9, TZ + hw(9)], to: [-82.1, L + 8.6, -108.5], sag: 1.1, radius: 0.03 }); kit.cable({ from: [TX + hw(9.6), L + 9.6, TZ + hw(9.6)], to: [-82.1, L + 8.9, -107.4], sag: 1.3, radius: 0.03 });

  // ---- beacons: always on ---------------------------------------------------------------------------------------
  kit.light({ kind: 'beacon', pos: [TX, L + TOP + 4.5, TZ], glow: 3.2 }); kit.box({ size: [0.3, 0.3, 0.3], pos: [TX, L + TOP + 4.38, TZ], mat: C.red, collide: false });
  for (const i of [0, 2]) { const c = corner(i, 21); kit.light({ kind: 'beacon', pos: [c[0], c[1] + 0.2, c[2]], glow: 2.2 }); }
  for (const i of [1, 3]) { const c = corner(i, 12); kit.light({ kind: 'beacon', pos: [c[0], c[1] + 1.3, c[2]], glow: 1.6 }); }
}
