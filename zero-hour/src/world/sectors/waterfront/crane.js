// Breakwater Works: Crane 2, the district's landmark. A harbour-board portal crane on quay rails with a fixed
// lattice boom that reaches 17 m out over the water. A caged ladder climbs the north-west leg to a landing, and
// a walkway runs the whole length of the boom to a lookout at the tip (the ARC scatter cache is out there).
// The crane stopped mid-lift at 17:52: a netted crate still hangs from the hook over the quay edge.
import { PAL, SODIUM, ring, lens } from './parts.js';

export const CRANE = {
  x: 60, xW: 54, xE: 66, zN: 74, zS: 93,          // portal legs: (xW|xE, zN|zS)
  tie: 6.2, top: 12.0,                            // portal tie beams (centre) and the underside of the top frame
  deck: 12.95,                                    // walkway and landing level
  z0: 67.5, z1: 121.5, zBreak: 97.5,              // boom: rear end, tip, where the top chord starts to taper
  trussX: [58.5, 61.5],
  cab: [63.05, 10.05, 87.75],                     // operator's cab, floor centre
};

/**
 * Build the crane. Registers the ladder 'waterfront.crane.ladder', the cache 'waterfront.crane' and the anchors
 * waterfront.crane.{base,landing,walk,tip,cab}.
 */
export function buildCrane(kit, G) {
  const C = CRANE, L = kit.LOT, F = kit.F, core = kit.core;
  const paint = kit.mat(PAL.crane), dark = kit.mat(PAL.craneDark), steel = kit.mat(PAL.steel), rust = kit.mat(PAL.rust);
  const S = (a, b, w = 0.16, h = 0.16, m = paint) => kit._strut(m, a, b, w, h);
  const topY = (z) => (z <= C.zBreak ? 15.0 : 15.0 - ((z - C.zBreak) / (C.z1 - C.zBreak)) * 1.15);
  const botY = 12.73;

  // ---- quay rails, buffers, bogies -------------------------------------------------------------------
  for (const z of [C.zN, C.zS]) {
    kit.box({ size: [32, 0.05, 0.13], pos: [C.x, L, z], mat: rust, collide: false });
    kit.box({ size: [32.4, 0.012, 0.9], pos: [C.x, L, z], mat: { name: 'concrete', color: '#6a6862' }, collide: false, faces: F.PY });
    for (const x of [44.2, 75.8]) { kit.box({ size: [0.5, 0.55, 0.5], pos: [x, L, z], mat: 'hazard_stripes' }); kit.box({ size: [0.14, 0.3, 0.3], pos: [x + (x < C.x ? 0.3 : -0.3), L + 0.2, z], mat: PAL.rubber, collide: false }); }
    for (const x of [C.xW, C.xE]) {
      kit.box({ size: [2.3, 0.72, 0.8], pos: [x, L + 0.14, z], mat: PAL.craneDark });
      kit.box({ size: [2.34, 0.2, 0.84], pos: [x, L + 0.5, z], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
      for (const dx of [-0.72, 0.72]) kit.cylinder({ pos: [x + dx, L + 0.02, z], radius: 0.3, height: 0.5, axis: 'z', mat: PAL.steel, segs: 10, collide: false });
    }
  }
  // ---- portal: four legs, tie beams, bracing, top frame --------------------------------------------
  for (const x of [C.xW, C.xE]) for (const z of [C.zN, C.zS]) {
    kit.box({ size: [0.8, C.top - L - 0.85, 0.8], pos: [x, L + 0.85, z], mat: PAL.crane });
    kit.box({ size: [0.84, 1.3, 0.84], pos: [x, L + 0.86, z], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
    kit.box({ size: [1.1, 0.16, 1.1], pos: [x, C.tie - 0.42, z], mat: PAL.craneDark, collide: false });
  }
  const beam = (a, b, w, h, coll = true) => { S(a, b, w, h); if (coll) kit.collider({ size: [Math.max(Math.abs(b[0] - a[0]), w), h, Math.max(Math.abs(b[2] - a[2]), w)], pos: [(a[0] + b[0]) / 2, a[1] - h / 2, (a[2] + b[2]) / 2], surface: 'metal' }); };
  for (const z of [C.zN, C.zS]) { beam([C.xW, C.tie, z], [C.xE, C.tie, z], 0.5, 0.6); beam([C.xW - 0.4, C.top + 0.3, z], [C.xE + 0.4, C.top + 0.3, z], 0.6, 0.6); }
  for (const x of [C.xW, C.xE]) { beam([x, C.tie, C.zN], [x, C.tie, C.zS], 0.5, 0.6); beam([x, C.top + 0.3, C.zN - 0.4], [x, C.top + 0.3, C.zS + 0.4], 0.6, 0.6); }
  const yb = C.tie + 0.3, yt = C.top;
  for (const z of [C.zN, C.zS]) { S([C.xW, yb, z], [C.xE, yt, z], 0.18, 0.18); S([C.xE, yb, z], [C.xW, yt, z], 0.18, 0.18); }
  for (const x of [C.xW, C.xE]) { const zm = (C.zN + C.zS) / 2; S([x, yb, C.zN], [x, yt, zm], 0.18, 0.18); S([x, yt, zm], [x, yb, C.zS], 0.18, 0.18); S([x, yb, zm], [x, yt, zm], 0.14, 0.14); }
  // knee braces under the ties: the portal shape that reads from across the district
  for (const x of [C.xW, C.xE]) for (const z of [C.zN, C.zS]) {
    const sx = x === C.xW ? 1 : -1, sz = z === C.zN ? 1 : -1;
    S([x, C.tie - 2.2, z], [x + sx * 2.0, C.tie - 0.3, z], 0.2, 0.2); S([x, C.tie - 2.2, z], [x, C.tie - 0.3, z + sz * 2.4], 0.2, 0.2);
  }

  // ---- boom: two lattice trusses, cross members, lateral bracing --------------------------------------
  const zs = []; for (let z = C.z0; z <= C.z1 + 0.01; z += 3) zs.push(z);
  for (const x of C.trussX) {
    S([x, botY, C.z0], [x, botY, C.z1], 0.22, 0.26);
    S([x, 15.0, C.z0], [x, 15.0, C.zBreak], 0.2, 0.22); S([x, 15.0, C.zBreak], [x, topY(C.z1), C.z1], 0.2, 0.22);
    kit.collider({ size: [0.22, 0.26, C.z1 - C.z0], pos: [x, botY - 0.13, (C.z0 + C.z1) / 2], surface: 'metal' });
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i]; S([x, botY, z], [x, topY(z), z], 0.12, 0.12);
      if (i === zs.length - 1) break;
      const zn = zs[i + 1];
      if (x === C.trussX[0] && z > 73 && z < 74) continue;                       // the landing walks through this panel
      if (i % 2 === 0) S([x, botY, z], [x, topY(zn), zn], 0.1, 0.1); else S([x, topY(z), z], [x, botY, zn], 0.1, 0.1);
    }
  }
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i], y = topY(z);
    S([C.trussX[0], botY - 0.02, z], [C.trussX[1], botY - 0.02, z], 0.14, 0.16);
    if (i % 2 === 0) S([C.trussX[0], y, z], [C.trussX[1], y, z], 0.12, 0.12);
    if (i % 2 === 0 && i + 2 < zs.length) { const z2 = zs[i + 2], y2 = topY(z2); S([C.trussX[0], y, z], [C.trussX[1], y2, z2], 0.07, 0.07); S([C.trussX[1], y, z], [C.trussX[0], y2, z2], 0.07, 0.07); }
  }

  // ---- A-frame mast and stays --------------------------------------------------------------------------
  const apex = [C.x, 22.6, 78.5];
  for (const x of C.trussX) {
    const ax = x < C.x ? C.x - 0.9 : C.x + 0.9;
    S([x, 15.1, 73.5], [ax, apex[1], apex[2]], 0.22, 0.22); S([x, 15.1, C.z0 + 0.2], [ax, apex[1], apex[2]], 0.18, 0.18);
    S([x, 15.1, 73.5], [x, 18.6, 73.0], 0.1, 0.1);
    for (const [zz, r] of [[C.zBreak, 0.05], [C.z1 - 0.3, 0.04]]) core.cyl(steel, [ax, apex[1], apex[2]], [x, topY(zz) + 0.1, zz], r, r, { segs: 5, caps: 0 });
  }
  S([C.x - 1.0, apex[1], apex[2]], [C.x + 1.0, apex[1], apex[2]], 0.3, 0.3);
  S([C.x - 0.9, 19.2, 76.0], [C.x + 0.9, 19.2, 76.0], 0.12, 0.12);
  core.cyl(steel, [C.x, apex[1] + 0.15, apex[2]], [C.x, apex[1] + 1.5, apex[2]], 0.035, 0.02, { segs: 5, caps: 2 });
  kit.light({ kind: 'beacon', pos: [C.x, apex[1] + 0.42, apex[2]], always: true });

  // ---- winch house and counterweight on the rear of the boom ----------------------------------------
  kit.box({ size: [4.1, 2.75, 4.5], pos: [C.x, C.deck, 69.95], mat: { name: 'corrugated_steel', color: '#7d7462', roughness: 0.8 } });
  kit.box({ size: [4.5, 0.12, 4.9], pos: [C.x, C.deck + 2.75, 69.95], mat: PAL.craneDark, collide: false });
  kit.box({ size: [0.9, 2.0, 0.06], pos: [C.x, C.deck, 72.22], mat: PAL.steel, collide: false });
  kit.box({ size: [0.06, 0.14, 0.05], pos: [C.x + 0.32, C.deck + 1.0, 72.27], mat: 'chrome', collide: false });
  kit.sign({ text: 'WINCH HOUSE', pos: [C.x, C.deck + 2.25, 72.215], facing: 's', style: 'plate', height: 0.16 });
  kit.sign({ text: 'HARBOUR BOARD  No. 2', pos: [C.x - 2.06, C.deck + 1.7, 69.95], facing: 'w', style: 'stencil', height: 0.5, width: 3.6, color: '#d8d2bf' });
  kit.sign({ text: 'HARBOUR BOARD  No. 2', pos: [C.x + 2.06, C.deck + 1.7, 69.95], facing: 'e', style: 'stencil', height: 0.5, width: 3.6, color: '#d8d2bf' });
  for (const x of [C.x - 1.2, C.x + 1.2]) for (let k = 0; k < 4; k++) kit.box({ size: [0.9, 0.03, 0.04], pos: [x, C.deck + 0.5 + k * 0.12, 67.68], mat: PAL.steel, collide: false });
  kit.box({ size: [4.0, 1.6, 3.0], pos: [C.x, 10.95, 69.2], mat: { name: 'concrete', color: '#5d5b55' } });
  for (const x of C.trussX) for (const z of [68.0, 70.4]) S([x, botY, z], [x, 12.5, z], 0.14, 0.14, dark);
  kit.light({ kind: 'beacon', pos: [C.x, C.deck + 2.95, 68.2], always: true });

  // ---- ladder, landing, walkway, tip lookout -----------------------------------------------------------
  kit.ladder({ id: 'waterfront.crane.ladder', pos: [C.xW, L, C.zN - 0.4], height: C.deck - L, facing: 'n', cage: true });
  kit.box({ size: [1.0, 0.03, 0.9], pos: [C.xW, L, C.zN - 0.95], mat: 'diamond_plate', collide: false });
  kit.sign({ text: 'CRANE 2\nAUTHORISED CLIMB ONLY', pos: [C.xW + 0.75, L + 1.7, C.zN - 0.415], facing: 'n', style: 'warning', height: 0.3, width: 0.62 });
  const lx0 = C.xW - 0.7, lx1 = C.x - 0.75, lz0 = C.zN - 0.4, lz1 = C.zN + 1.4, D = C.deck;
  kit.slab({ rect: [lx0, lz0, lx1, lz1], y: D, thick: 0.06, mat: 'metal_grate', surface: 'grate', faces: F.PY | F.NY, shadow: true });
  for (const z of [lz0 + 0.05, lz1 - 0.05]) S([lx0, D - 0.12, z], [lx1, D - 0.12, z], 0.06, 0.18, steel);
  for (const x of [lx0 + 0.05, (lx0 + lx1) / 2, lx1 - 0.05]) S([x, D - 0.14, lz0], [x, D - 0.14, lz1], 0.05, 0.14, steel);
  kit.railing({ path: [[C.xW + 0.5, D, lz0 + 0.03], [lx1, D, lz0 + 0.03]], kick: true });
  kit.railing({ path: [[C.xW - 0.5, D, lz0 + 0.03], [lx0 + 0.03, D, lz0 + 0.03], [lx0 + 0.03, D, lz1 - 0.03], [lx1, D, lz1 - 0.03]], kick: true });
  kit.catwalk({ path: [[C.x, D, 72.25], [C.x, D, lz0]], width: 1.5 });
  kit.catwalk({ path: [[C.x, D, lz0], [C.x, D, lz1]], width: 1.5, railing: 'right' });
  kit.catwalk({ path: [[C.x, D, lz1], [C.x, D, 118.6]], width: 1.5 });
  const tz0 = 118.6, tz1 = 121.3, tx0 = C.x - 1.3, tx1 = C.x + 1.3;
  kit.slab({ rect: [tx0, tz0, tx1, tz1], y: D, thick: 0.06, mat: 'metal_grate', surface: 'grate', faces: F.PY | F.NY, shadow: true });
  for (const x of [tx0 + 0.04, tx1 - 0.04]) S([x, D - 0.12, tz0], [x, D - 0.12, tz1], 0.06, 0.18, steel);
  kit.railing({ path: [[C.x - 0.75, D, tz0 + 0.03], [tx0 + 0.03, D, tz0 + 0.03], [tx0 + 0.03, D, tz1 - 0.03], [tx1 - 0.03, D, tz1 - 0.03], [tx1 - 0.03, D, tz0 + 0.03], [C.x + 0.75, D, tz0 + 0.03]], kick: true });
  kit.cache({ id: 'waterfront.crane', pos: [C.x + 0.55, D, tz1 - 0.42], facing: 'n', lock: 'math', title: 'Crane lookout cache', loot: [{ kind: 'weapon', weapon: 'scatter' }, { kind: 'cell', amount: 12 }] });
  kit.light({ kind: 'beacon', pos: [C.x, topY(C.z1) + 0.3, C.z1], always: true });
  kit.sign({ text: 'SWL 12 T', pos: [C.trussX[0] - 0.12, 13.9, 100.5], facing: 'w', style: 'stencil', height: 0.55, width: 2.6, color: '#d8d2bf' });
  kit.sign({ text: 'SWL 12 T', pos: [C.trussX[1] + 0.12, 13.9, 100.5], facing: 'e', style: 'stencil', height: 0.55, width: 2.6, color: '#d8d2bf' });

  // ---- Castellan docks clamped to the boom: where the Wasps nest ------------------------------------
  for (const [x, z] of [[C.trussX[0], 82.5], [C.trussX[1], 85.5], [C.trussX[0], 91.5], [C.trussX[1], 106.5]]) {
    kit.box({ size: [0.8, 0.24, 0.8], pos: [x, 15.12, z], mat: { name: 'metal_painted', color: '#d9d6cc', roughness: 0.5 }, collide: false });
    kit.box({ size: [0.5, 0.1, 0.5], pos: [x, 15.36, z], mat: PAL.steel, collide: false });
    lens(kit, 'always', 0xff3a24, [x, 15.24, z + 0.405], [0.5, 0.035, 0.012]);
  }

  // ---- operator's cab under the boom (Nell is sitting the night out in here) --------------------------
  const cb = C.cab, cw = 2.3, ch = 2.3, cd = 2.5;
  kit.box({ size: [cw, ch, cd], pos: cb, mat: PAL.crane });
  kit.box({ size: [cw + 0.16, 0.1, cd + 0.16], pos: [cb[0], cb[1] + ch, cb[2]], mat: PAL.craneDark, collide: false });
  for (const z of [cb[2] - 0.9, cb[2] + 0.9]) { S([C.trussX[1], botY - 0.1, z], [cb[0] + 1.25, botY - 0.1, z], 0.16, 0.2, dark); S([cb[0] + 1.0, botY - 0.1, z], [cb[0] + 1.0, cb[1] + ch, z], 0.1, 0.1, dark); S([cb[0] - 0.9, botY - 0.1, z], [cb[0] - 0.9, cb[1] + ch, z], 0.1, 0.1, dark); }
  const glow = 0x8a5a26, wy = cb[1] + 1.55, wh = 0.95;
  lens(kit, 'always', glow, [cb[0], wy, cb[2] + cd / 2 + 0.012], [cw - 0.36, wh, 0.012]);
  lens(kit, 'always', glow, [cb[0] + cw / 2 + 0.012, wy, cb[2]], [0.012, wh, cd - 0.4]);
  lens(kit, 'always', glow, [cb[0], wy, cb[2] - cd / 2 - 0.012], [cw - 0.9, wh, 0.012]);
  for (const dx of [-0.4, 0.4]) kit.box({ size: [0.05, wh + 0.1, 0.03], pos: [cb[0] + dx, wy - wh / 2 - 0.05, cb[2] + cd / 2 + 0.02], mat: PAL.craneDark, collide: false });
  kit.box({ size: [0.03, wh + 0.1, 0.05], pos: [cb[0] + cw / 2 + 0.02, wy - wh / 2 - 0.05, cb[2]], mat: PAL.craneDark, collide: false });
  kit.light({ kind: 'interior', pos: [cb[0], cb[1] + 0.9, cb[2] + cd / 2 + 0.5], always: true, color: 0xffb060, intensity: 5, range: 7, fixture: false, pool: false, glow: 0.5 });
  // side platform and hatch by the cab: the way down is bolted from inside
  kit.slab({ rect: [C.x + 0.75, 86.9, C.trussX[1] - 0.12, 88.6], y: D, thick: 0.05, mat: 'diamond_plate', surface: 'metal', shadow: true });
  kit.box({ size: [0.62, 0.05, 0.62], pos: [C.x + 1.05, D, 87.75], mat: 'hazard_stripes', collide: false });
  kit.sign({ text: 'CAB HATCH', pos: [C.x + 0.78, D + 0.62, 87.75], facing: 'w', style: 'plate', height: 0.12 });

  // ---- trolley, hoist and the load left hanging at 17:52 ----------------------------------------------
  const tz = 103;
  kit.box({ size: [3.5, 0.42, 2.0], pos: [C.x, 12.14, tz], mat: PAL.craneDark, collide: false });
  kit.box({ size: [3.54, 0.14, 2.04], pos: [C.x, 12.2, tz], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
  for (const x of C.trussX) for (const z of [tz - 0.7, tz + 0.7]) kit.cylinder({ pos: [x, 12.38, z], radius: 0.16, height: 0.3, axis: 'x', mat: PAL.steel, segs: 8, collide: false });
  kit.cylinder({ pos: [C.x, 12.0, tz], radius: 0.34, height: 1.3, axis: 'x', mat: PAL.steel, segs: 10, collide: false });
  const hookY = 6.3;
  for (const [dx, dz] of [[-0.22, -0.16], [0.22, -0.16], [0.22, 0.16], [-0.22, 0.16]]) core.cyl(steel, [C.x + dx, 12.1, tz + dz], [C.x + dx * 0.6, hookY + 0.5, tz + dz * 0.6], 0.014, 0.014, { segs: 4, caps: 0 });
  kit.box({ size: [0.5, 0.6, 0.34], pos: [C.x, hookY, tz], mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.6 }, collide: false });
  kit.box({ size: [0.52, 0.16, 0.36], pos: [C.x, hookY + 0.1, tz], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
  ring(kit, PAL.steel, [C.x, hookY - 0.2, tz], 0.17, 0.04, { plane: 'x', segs: 10, arc: 0.72, start: Math.PI * 0.75, tube: 5 });
  const ly = 3.7, ls = 0.8;
  kit.prop('crate', { pos: [C.x - 0.42, ly, tz - 0.4], rotY: 4, scale: 0.82, collide: false, standIn: true });
  kit.prop('crate', { pos: [C.x + 0.42, ly, tz - 0.38], rotY: -6, scale: 0.82, collide: false, standIn: true });
  kit.prop('crate', { pos: [C.x, ly, tz + 0.44], rotY: 12, scale: 0.82, collide: false, standIn: true });
  kit.prop('crate', { pos: [C.x + 0.05, ly + 0.82, tz], rotY: 30, scale: 0.7, collide: false, standIn: true });
  kit.box({ size: [1.9, 0.08, 1.9], pos: [C.x, ly - 0.08, tz], mat: PAL.timber, collide: false });
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) core.cyl(kit.mat(PAL.rope), [C.x + dx * ls * 1.15, ly - 0.05, tz + dz * ls * 1.15], [C.x, hookY - 0.3, tz], 0.02, 0.02, { segs: 4, caps: 0 });
  const net = kit.mat('chainlink');
  core.flags({ shadow: false }, () => { for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) core.quad(net, [C.x + a[0] * 0.98, ly - 0.04, tz + a[1] * 0.98], [C.x + b[0] * 0.98, ly - 0.04, tz + b[1] * 0.98], [C.x + b[0] * 0.5, ly + 1.75, tz + b[1] * 0.5], [C.x + a[0] * 0.5, ly + 1.75, tz + a[1] * 0.5], { double: true }); });

  // ---- lights: sodium floods under the portal and the boom (waterfront power) ------------------------
  kit.light({ kind: 'flood', pos: [C.x - 2.2, 11.75, C.zN + 0.5], dir: [0.1, -1, 0.35], color: SODIUM, intensity: 300, range: 30, angle: 0.95 });
  kit.light({ kind: 'flood', pos: [C.x + 2.2, 11.75, C.zS - 0.5], dir: [-0.1, -1, -0.3], color: SODIUM, intensity: 300, range: 30, angle: 0.95 });
  kit.light({ kind: 'flood', pos: [C.x, 12.3, tz - 2.5], dir: [0, -1, 0.12], color: SODIUM, intensity: 220, range: 26, angle: 0.8 });
  for (const z of [80, 92, 104, 114]) kit.light({ kind: 'wall', pos: [C.trussX[0] + 0.14, D + 1.9, z], facing: 'e', color: SODIUM, intensity: 9, range: 7, pool: false });

  // ---- anchors -------------------------------------------------------------------------------------------
  kit.anchor('waterfront.crane.base', [C.xW, L, C.zN - 1.6], 180);
  kit.anchor('waterfront.crane.landing', [C.xW + 1.6, D, C.zN + 0.5], -90);
  kit.anchor('waterfront.crane.walk', [C.x, D, 96], 180);
  kit.anchor('waterfront.crane.tip', [C.x, D, 119.6], 180);
  kit.anchor('waterfront.crane.cab', [C.x + 0.3, D, 87.75], -90);
  kit.zone('waterfront.crane', [C.x - 4, C.z0 - 1, C.x + 5, C.z1 + 1], { ambience: 'rooftop', label: 'Crane 2', power: 'waterfront', y0: 11.5, y1: 30, mapLabel: false });
}
