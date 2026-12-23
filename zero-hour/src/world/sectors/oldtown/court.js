// Old Town: Lantern Court. The transformer in its cage, the lantern that names the place, the tree, the
// market stalls, the gate with the fused lock, the mural, and the strings of bulbs that come back with the power.
import { L, AX, LOCK, TERMINAL, AWN, ROOF3, OKAFOR, OKAFOR_H, PELL, PELL_H } from './plan.js';
import { festoon, stall, poster, silhouette, windowAt } from './dressing.js';
import { bike, lantern } from './interiors.js';

const DARK = { name: 'metal_painted', color: '#23272b', roughness: 0.6 };
const IRON = { name: 'metal_painted', color: '#1d2124', roughness: 0.5, metalness: 0.6 };

/** The pad-mount transformer, T-14, behind chain link on the west side of the court. */
function transformer(kit) {
  const c = kit.core, F = kit.F, X0 = -71.2, X1 = -66.2, Z0 = -5.4, Z1 = -1.0, py = L + 0.14, cx = -69.0, cz = -3.2;
  const green = kit.mat({ name: 'metal_painted', color: '#4a5a52', roughness: 0.55 }), dk = kit.mat(DARK), cer = kit.mat({ name: 'ceramic', color: '#7a4a38' }), cop = kit.mat('copper');
  kit.slab({ rect: [X0, Z0, X1, Z1], y: py, thick: 0.14, mat: 'concrete_dirty', map: false });
  kit.fence({ path: [[X0 + 0.12, Z0 + 0.12], [X1 - 0.12, Z0 + 0.12], [X1 - 0.12, Z1 - 0.12], [X0 + 0.12, Z1 - 0.12]], closed: true, y: py, height: 2.5, barbed: true });
  // tank on skids, radiator banks north and south, lid, bushings, conservator
  c.box(dk, cx, py + 0.09, cz - 0.5, 2.5, 0.18, 0.16, 0, F.ALL); c.box(dk, cx, py + 0.09, cz + 0.5, 2.5, 0.18, 0.16, 0, F.ALL);
  c.box(green, cx, py + 0.18 + 0.8, cz, 2.2, 1.6, 1.3, 0, F.ALL); c.box(green, cx, py + 1.82, cz, 2.34, 0.08, 1.44, 0, F.ALL);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) c.box(green, cx - 0.88 + i * 0.22, py + 1.0, cz + s * 0.86, 0.035, 1.25, 0.38, 0, F.ALL);
  for (const s of [-1, 1]) for (const y of [0.5, 1.55]) c.box(green, cx, py + y, cz + s * 0.86, 1.9, 0.07, 0.07, 0, F.ALL);
  for (let i = 0; i < 3; i++) {
    const bx = cx - 0.62 + i * 0.62;
    c.cyl(cer, [bx, py + 1.86, cz - 0.2], [bx, py + 2.42, cz - 0.2], 0.07, 0.045, { segs: 8, caps: 2 });
    for (let k = 0; k < 4; k++) c.cyl(cer, [bx, py + 1.95 + k * 0.11, cz - 0.2], [bx, py + 1.98 + k * 0.11, cz - 0.2], 0.12 - k * 0.012, 0.12 - k * 0.012, { segs: 8, caps: 3 });
    c.cyl(cop, [bx, py + 2.42, cz - 0.2], [bx, py + 2.5, cz - 0.2], 0.02, 0.02, { segs: 5, caps: 2 });
    kit.cable({ from: [bx, py + 2.5, cz - 0.2], to: [-71.9 + i * 0.1, L + 7.0, -6.1], sag: 0.35, radius: 0.012 });
  }
  c.cyl(green, [cx - 0.75, py + 2.25, cz + 0.42], [cx + 0.75, py + 2.25, cz + 0.42], 0.2, 0.2, { segs: 10, caps: 3 });
  for (const sx of [-0.55, 0.55]) c.box(dk, cx + sx, py + 1.96, cz + 0.42, 0.06, 0.22, 0.06, 0, F.SIDES);
  // switchgear cabinet on the east end, facing the terminal
  c.box(kit.mat({ name: 'metal_painted', color: '#8a9096', roughness: 0.5 }), cx + 1.72, py + 0.85, cz, 0.6, 1.7, 1.1, 0, F.ALL);
  c.box(kit.mat('hazard_stripes'), cx + 2.025, py + 0.2, cz, 0.008, 0.2, 1.1, 0, F.PX, 0.4);
  kit.sign({ text: 'T-14 ONLINE', style: 'led', pos: [cx + 2.03, py + 1.42, cz], facing: 'e', height: 0.2, width: 0.8, color: '#5dff8a' });
  kit.sign({ text: 'CALDER MUNICIPAL POWER\nLANTERN COURT T-14 · 11 kV', style: 'plate', pos: [cx + 2.03, py + 1.02, cz], facing: 'e', height: 0.3, width: 0.9 });
  kit.collider({ size: [2.4, 2.0, 2.2], pos: [cx, py, cz], surface: 'metal' }); kit.collider({ size: [0.6, 1.7, 1.1], pos: [cx + 1.72, py, cz], surface: 'metal' });
  // signs on the cage and the emergency lamp that keeps blinking through the blackout
  for (const [x, z, f] of [[X1 - 0.1, cz + 1.2, 'e'], [cx, Z1 - 0.1, 's'], [cx, Z0 + 0.1, 'n'], [X0 + 0.1, cz, 'w']]) kit.sign({ text: 'DANGER\nHIGH VOLTAGE', style: 'danger', pos: [x, py + 1.5, z], facing: f, height: 0.42, width: 0.62, double: true });
  kit.light({ kind: 'emergency', pos: [X1 - 0.12, py + 2.62, Z1 - 0.12], intensity: 14, range: 10 });
  kit.emitter({ kind: 'sparks', pos: [cx - 0.62, py + 2.45, cz - 0.2], burst: [2.5, 7, 10] });
  // the pole that feeds it, and the lines away over the roofs
  const pole = kit.utilityPole({ pos: [-71.9, L, -6.1], rotY: 90, height: 8.6 });
  for (let i = 0; i < 3; i++) { kit.cable({ from: pole.wires[i], to: [-76.2, ROOF3 + 1.6 + (i === 1 ? 0.5 : 0), -8.2 + i * 0.5], sag: 0.3 }); kit.cable({ from: pole.wires[i], to: [-63.0 - i * 0.5, ROOF3 + 1.1, -10.3], sag: 0.5 }); }
  kit.pipe({ path: [[-71.9, L + 0.1, -5.9], [-71.9, L + 0.1, -5.2], [-70.6, L + 0.25, -4.6]], radius: 0.06, collide: false, flanges: false });
  // the load-balance terminal: outside the cage, facing the court
  kit.terminal({ id: 'm1.transformer', pos: TERMINAL, facing: 'e', label: 'Transformer T-14', puzzle: { type: 'load-balance' } });
  kit.pipe({ path: [[TERMINAL[0] - 0.1, L + 0.06, TERMINAL[2]], [X1 - 0.3, L + 0.06, TERMINAL[2]]], radius: 0.04, collide: false, flanges: false });
  kit.decal('scorch', { pos: [cx + 0.4, py + 0.004, cz - 1.5], size: 1.6, opacity: 0.5 }); kit.decal('oil', { pos: [cx - 0.9, py + 0.004, cz + 1.3], size: 1.5 });
}

/** The lantern the court is named for: cast iron on a stone step, dark until the power is back. */
function theLantern(kit) {
  const c = kit.core, F = kit.F, iron = kit.mat(IRON), stone = 'concrete_dirty', x = AX, z = 0, y = L;
  kit.cylinder({ pos: [x, y, z], radius: 1.25, height: 0.24, mat: stone, segs: 8 }); kit.cylinder({ pos: [x, y + 0.24, z], radius: 0.8, height: 0.26, mat: stone, segs: 8 });
  c.cyl(iron, [x, y + 0.5, z], [x, y + 1.3, z], 0.17, 0.11, { segs: 8, caps: 0 }); c.cyl(iron, [x, y + 1.3, z], [x, y + 4.9, z], 0.085, 0.065, { segs: 8, caps: 0 });
  for (const h of [1.3, 2.9, 4.6]) c.cyl(iron, [x, y + h - 0.04, z], [x, y + h + 0.04, z], 0.125, 0.125, { segs: 8, caps: 3 });
  kit._strut(iron, [x - 0.75, y + 4.55, z], [x + 0.75, y + 4.55, z], 0.045, 0.045); kit._strut(iron, [x, y + 4.55, z - 0.75], [x, y + 4.55, z + 0.75], 0.045, 0.045);   // ladder rest and bulb-string ring
  c.cyl(iron, [x, y + 4.9, z], [x, y + 5.0, z], 0.3, 0.3, { segs: 6, caps: 3 });
  const em = c.own.emissive('oldtown');
  c.flags({ shadow: false }, () => {
    c.colorRGB(1, 0.74, 0.36); c.cyl(em, [x, y + 5.0, z], [x, y + 5.72, z], 0.22, 0.34, { segs: 6, caps: 0 }); c.color(null);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; kit._strut(iron, [x + Math.cos(a) * 0.225, y + 5.0, z + Math.sin(a) * 0.225], [x + Math.cos(a) * 0.345, y + 5.72, z + Math.sin(a) * 0.345], 0.03, 0.03, false); }
  });
  c.cyl(iron, [x, y + 5.72, z], [x, y + 6.1, z], 0.42, 0.06, { segs: 6, caps: 1 }); c.cyl(iron, [x, y + 6.1, z], [x, y + 6.4, z], 0.03, 0.01, { segs: 5, caps: 0 });
  kit.collider({ size: [0.3, 5, 0.3], pos: [x, y + 0.5, z], surface: 'metal' });
  kit.light({ kind: 'street', pos: [x, y + 5.3, z], color: 0xffc070, intensity: 230, range: 26, fixture: false, glow: 2.4, pool: 10, priority: 3 });
  kit.sign({ text: 'LANTERN COURT\nLIT BY ITS NEIGHBOURS SINCE 1911', style: 'plate', pos: [x, y + 1.0, z - 0.165], facing: 'n', height: 0.26, width: 0.3 });
  kit.cover([x, y, z + 1.6]); kit.cover([x, y, z - 1.6]);
  return [x, y + 4.55, z];
}

/** Bulb strings from the lantern out to the walls of the court, and the warm pools they throw. */
function bulbs(kit, hub) {
  const ends = [[-75.9, L + 5.3, -6.5], [-75.9, L + 5.6, 5.2], [-66.5, L + 5.3, -9.9], [-52.5, L + 5.6, -9.9], [-44.1, L + 5.3, -6.5], [-44.1, L + 5.4, 6.5], [-68.5, L + 5.4, 9.9], [-49.5, L + 5.3, 9.9]];
  for (const e of ends) {
    const d = Math.hypot(e[0] - hub[0], e[2] - hub[2]), k = 0.75 / d, from = [hub[0] + (e[0] - hub[0]) * k, hub[1], hub[2] + (e[2] - hub[2]) * k];
    const pts = festoon(kit, from, e, { sag: 0.5 + d * 0.035 }), mid = pts[Math.floor(pts.length * 0.55)];
    kit.light({ kind: 'wall', pos: [mid[0], mid[1] - 0.2, mid[2]], fixture: false, intensity: 20, range: 9, pool: 3.4, glow: 0.5, color: 0xffc27a });
    kit.box({ size: [0.12, 0.12, 0.06], pos: [e[0], e[1] - 0.06, e[2]], mat: DARK, collide: false });
  }
  // a second, lower run over the market stalls inside the gate
  festoon(kit, [-64.0, L + 3.3, 8.6], [-56.0, L + 3.3, 8.6], { sag: 0.35, spacing: 0.6 }); festoon(kit, [-64.0, L + 3.4, 2.0], [-56.0, L + 3.4, 3.4], { sag: 0.4, spacing: 0.6 });
}

/** The tree, its stone planter and the benches round it. */
function tree(kit) {
  const x = -49.2, z = 3.6;
  kit.box({ size: [3.2, 0.46, 3.2], pos: [x, L, z], mat: 'concrete_dirty' });
  kit.slab({ rect: [x - 1.4, z - 1.4, x + 1.4, z + 1.4], y: L + 0.47, thick: 0.02, mat: 'dirt', collide: false, faces: kit.F.PY, map: false });
  kit.prop('tree_street_01', { pos: [x, L + 0.44, z], rotY: 40, scale: 1.12, collide: false });
  kit.collider({ size: [0.5, 3.6, 0.5], pos: [x, L + 0.46, z], surface: 'wood' });
  kit.prop('weeds_01', { pos: [x + 0.9, L + 0.46, z - 0.8], rotY: 10 }); kit.prop('weeds_02', { pos: [x - 0.8, L + 0.46, z + 0.9], rotY: 200 });
  kit.prop('bench_01', { pos: [x - 2.15, L, z], rotY: 90 }); kit.prop('bench_01', { pos: [x, L, z - 2.15], rotY: 0 });
  kit.decal('leaves', { pos: [x - 2.2, L + 0.004, z - 2.4], size: 4.5 }); kit.decal('leaves', { pos: [x + 1.5, L + 0.004, z + 2.6], size: 3.2, rot: 70 });
  // a paper lantern or two in the branches, strung by the neighbours
  const c = kit.core, em = c.own.emissive('oldtown');
  c.flags({ shadow: false }, () => { for (const [dx, dy, dz, col] of [[-1.6, 3.5, 0.6, [1, 0.5, 0.3]], [1.1, 3.9, -1.3, [1, 0.8, 0.45]], [0.4, 3.3, 1.7, [0.6, 0.9, 0.7]]]) { c.colorRGB(col[0], col[1], col[2]); c.cyl(em, [x + dx, L + dy, z + dz], [x + dx, L + dy + 0.34, z + dz], 0.13, 0.13, { segs: 8, caps: 3 }); c.color(null); kit._strut(kit.mat(DARK), [x + dx, L + dy + 0.34, z + dz], [x + dx, L + dy + 0.9, z + dz], 0.008, 0.008, false); } });
  kit.cover([x - 2.9, L, z - 0.6]); kit.cover([x + 0.4, L, z - 2.9]);
}

/** The gate between Lantern Alley and the court, with the lock the lockdown welded shut. */
function gate(kit) {
  const c = kit.core, F = kit.F, iron = kit.mat(IRON);
  for (const x of [-61.75, -58.25]) {
    kit.box({ size: [0.5, 3.3, 0.5], pos: [x, L, 10], mat: 'brick_dark' }); kit.box({ size: [0.62, 0.12, 0.62], pos: [x, L + 3.3, 10], mat: 'concrete', collide: false });
    c.cyl(iron, [x, L + 3.42, 10], [x, L + 3.62, 10], 0.05, 0.05, { segs: 6, caps: 0 });
    const em = c.own.emissive('oldtown'); c.flags({ shadow: false }, () => { c.colorRGB(1, 0.76, 0.42); c.box(em, x, L + 3.78, 10, 0.24, 0.32, 0.24, 0, F.ALL); c.color(null); }); c.cyl(iron, [x, L + 3.94, 10], [x, L + 4.12, 10], 0.2, 0.02, { segs: 4, caps: 1 });
    kit.light({ kind: 'wall', pos: [x, L + 3.78, 10], fixture: false, intensity: 16, range: 8, pool: 2.6 });
  }
  // overthrow: two bars and the name, readable from both sides
  kit._strut(iron, [-61.5, L + 2.72, 10], [-58.5, L + 2.72, 10], 0.05, 0.06); kit._strut(iron, [-61.5, L + 3.22, 10], [-58.5, L + 3.22, 10], 0.05, 0.05);
  for (let x = -61.3; x < -58.6; x += 0.3) c.box(iron, x, L + 2.97, 10, 0.02, 0.5, 0.02, 0, F.SIDES);
  kit.sign({ text: 'LANTERN COURT', style: 'shop', pos: [-60, L + 2.97, 10], facing: 's', height: 0.3, width: 2.2, double: true, lift: 0.03, color: '#d8c9a0' });
  kit.door({ id: 'm1.court_gate', pos: [-60, L, 10], facing: 'n', width: 3.0, height: 2.62, type: 'swing', look: 'bars', prompt: 'Open the gate' });
  // lock housing on the west pier (the dynamic part, and what happens to it, is in meta.js)
  kit.collider({ size: [0.32, 0.46, 0.3], pos: [LOCK[0], LOCK[1] - 0.23, LOCK[2]], surface: 'metal' });
  kit.sign({ text: 'CASTELLAN\nLOCKDOWN SEAL', style: 'castellan', pos: [-61.75, L + 1.95, 10.256], facing: 's', height: 0.26, width: 0.42 });
  // the yard wall east of the gate carries the court's mural on its north face
  kit.wall({ from: [-58, 10.125], to: [-52, 10.125], y0: L, height: 3.3, thick: 0.25, mat: 'brick_painted', matBack: 'brick_dark', cap: { mat: 'concrete', over: 0.05, height: 0.08 } });
  mural(kit);
}

/** WE KEEP THE LIGHTS ON: painted by the block, on the yard wall facing the court. Viewer coordinates: u right, v up. */
function mural(kit) {
  const c = kit.core, W = 6, H = 3.3, x0 = -52, z = 10;
  const paint = (hex) => kit.mat({ name: 'brick_painted', color: hex });
  let layer = 0;
  const P = (pts, hex) => { const zz = z - 0.004 - layer * 0.0025; layer++; c.poly(paint(hex), pts.map(([u, v]) => [x0 - u, L + v, zz])); };
  const R = (u0, v0, u1, v1, hex) => P([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], hex);
  c.flags({ shadow: false, detail: true }, () => {
    R(0, 0, W, H, '#17404d');                                                      // night sky
    R(0, 0, W, 0.62, '#0f2b3a'); R(0, 0.62, W, 0.7, '#3f8fa0');                     // harbour water and its shine
    for (let i = 0; i < 6; i++) R(0.3 + i * 1.0, 0.24 + (i % 2) * 0.14, 0.9 + i * 1.0, 0.29 + (i % 2) * 0.14, '#3f8fa0');
    // rooftops in silhouette, with lit windows
    for (const [u0, u1, v] of [[0, 0.8, 1.5], [0.8, 1.5, 1.15], [1.5, 2.2, 1.7], [3.9, 4.6, 1.35], [4.6, 5.3, 1.8], [5.3, 6, 1.25]]) { R(u0, 0.7, u1, v, '#0d1f29'); for (let k = 0; k < 2; k++) R(u0 + 0.16 + k * 0.3, v - 0.42, u0 + 0.3 + k * 0.3, v - 0.2, k ? '#e9b44c' : '#c9762f'); }
    // rays, then the lantern
    for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI, a2 = a + 0.07; P([[3 + Math.cos(a) * 0.75, 1.75 + Math.sin(a) * 0.75], [3 + Math.cos(a) * 1.55, 1.75 + Math.sin(a) * 1.55], [3 + Math.cos(a2) * 1.55, 1.75 + Math.sin(a2) * 1.55], [3 + Math.cos(a2) * 0.75, 1.75 + Math.sin(a2) * 0.75]], '#e9b44c'); }
    P([[2.62, 1.18], [3.38, 1.18], [3.56, 2.1], [2.44, 2.1]], '#f0c35a'); P([[2.76, 1.3], [3.24, 1.3], [3.36, 2.0], [2.64, 2.0]], '#fff0b8');
    R(2.5, 1.05, 3.5, 1.18, '#0d1f29'); P([[2.36, 2.1], [3.64, 2.1], [3.0, 2.56]], '#0d1f29'); R(2.94, 0.7, 3.06, 1.05, '#0d1f29');
    // hand prints of the people who painted it
    const r = kit.rng('mural'); for (let k = 0; k < 14; k++) { const u = 0.3 + r() * 5.4, v = 2.75 + r() * 0.35, s = 0.07 + r() * 0.03; R(u, v, u + s, v + s * 1.2, ['#c9762f', '#e9b44c', '#8fb9a8', '#d9d2bd'][k % 4]); }
  });
  kit.sign({ text: 'WE KEEP THE LIGHTS ON', style: 'stencil', pos: [x0 - W / 2, L + 2.42, z - 0.045], facing: 'n', height: 0.36, width: 4.6, color: '#f3ead2' });
  kit.sign({ text: 'painted by the block, summer of the long outage', style: 'shop', pos: [x0 - 4.5, L + 0.16, z - 0.045], facing: 'n', height: 0.1, width: 2.4, color: '#b9c4c0' });
}

/** Residents at lit windows once the power is back: dark cut-outs over warm panes. Three groups arrive one by one. */
function residents(kit) {
  const c = kit.core, F = kit.F;
  const CWN = [-90, -17, -76, -2], CWS = [-90, 2, -76, 17], CNW = [-72.8, -17, -62, -10], CSW = [-76, 10, -62, 17], CEN = [-44, -17, -30, -2], CES = [-44, 2, -30, 17];
  const flat = { y0: L + OKAFOR_H, g: 3.2 }, over = { y0: L + PELL_H, g: 3.2 };
  // [window, which way the figure leans]
  const spots = [
    [[windowAt(CWN, 'e', 'old', 2, 0), 1], [windowAt(OKAFOR, 's', 'old', 1, -1, flat), -1], [windowAt(CES, 'w', 'apt', 2, 0), 0], [windowAt(CSW, 'n', 'old', 1, 1), 1]],
    [[windowAt(CWS, 'e', 'apt', 1, 1), -1], [windowAt(CNW, 's', 'apt', 1, 0), 1], [windowAt(CEN, 'w', 'old', 1, 0), 1], [windowAt(PELL, 'n', 'old', 0, -1, over), 0]],
    [[windowAt(CSW, 'n', 'old', 2, 0), -1], [windowAt(CES, 'w', 'apt', 3, 2), 0], [windowAt(CWN, 'e', 'old', 3, 1), 0], [windowAt(OKAFOR, 's', 'old', 2, -1, flat), 1], [windowAt(CNW, 's', 'apt', 0, 1), -1]],
  ];
  const groups = spots.map((list) => kit.dynamic(() => {
    const em = c.own.emissive('always'), blk = kit.mat({ name: 'plastic', color: '#07080a', roughness: 1 });
    for (const [wn, lean] of list) kit.at({ pos: wn.pos, rotY: wn.facing }, () => {
      const w = wn.w, h = wn.h;
      c.flags({ shadow: false }, () => {
        c.colorRGB(1, 0.72, 0.38); c.quad(em, [w / 2, 0, 0.11], [-w / 2, 0, 0.11], [-w / 2, h, 0.11], [w / 2, h, 0.11]); c.color(null);
        kit.at({ pos: [0, 0, 0.095] }, () => silhouette(c, blk, lean * 0.12, 0, w, h * 0.74, lean));
        for (const [bx, by, bw, bh] of [[0, h / 2, 0.05, h], [0, h * 0.58, w, 0.045]]) c.box(blk, bx, by, 0.085, bw, bh, 0.012, 0, F.NZ);     // glazing bars
      });
    });
  }));
  let t = -1;
  kit.onUpdate((dt, G) => {
    const on = !!G.flags.get('power.oldtown');
    if (!on) t = -1; else if (t < 0) t = G.flags.get('oldtown.residents') ? 99 : 0; else t += dt;
    if (on && t > 6 && t < 90 && !G.flags.get('oldtown.residents')) G.flags.set('oldtown.residents', true);
    groups.forEach((g, i) => { g.visible = on && t > 1.2 + i * 1.6; });
  });
}

export function buildCourt(kit) {
  transformer(kit);
  const hub = theLantern(kit);
  bulbs(kit, hub);
  tree(kit);
  gate(kit);
  residents(kit);

  // ---- market stalls just inside the gate -----------------------------------------------------------------
  stall(kit, [-64.6, L, 3.4], 'e', AWN.red, 'FRUIT · VEG · EGGS'); stall(kit, [-64.6, L, 6.7], 'e', AWN.green, 'KEYS · BATTERIES');
  stall(kit, [-55.3, L, 5.6], 'w', AWN.ochre, 'HOT CHESTNUTS');
  kit.prop('crate_plastic_01', { pos: [-63.4, L, 5.05], rotY: 14 }); kit.prop('crate_plastic_01', { pos: [-63.4, L + 0.254, 5.0], rotY: -6 }); kit.prop('pallet_01', { pos: [-56.6, L, 7.6], rotY: 8 });
  kit.prop('barrel_03', { pos: [-56.4, L, 3.9] }); kit.prop('cardboard_box_01', { pos: [-56.5, L + 0.134, 7.5], rotY: 30 });
  kit.cover([-63.0, L, 3.4]); kit.cover([-63.0, L, 6.7]); kit.cover([-56.9, L, 5.6]);

  // ---- the Copper Kettle's tables, by the transformer ---------------------------------------------------
  for (const [x, z, r] of [[-74.3, -6.6, 6], [-74.2, -3.7, -8]]) { kit.prop('table_wood_01', { pos: [x, L, z], rotY: r }); kit.prop('chair_plastic_01', { pos: [x + 0.15, L, z + 0.85], rotY: 190 + r }); kit.prop('chair_plastic_01', { pos: [x - 0.1, L, z - 0.85], rotY: 10 + r }); }
  kit.prop('chalkboard_sign_01', { pos: [-74.9, L, -1.9], rotY: -70 }); kit.prop('potted_plant_01', { pos: [-75.4, L, -9.3] }); kit.prop('potted_plant_01', { pos: [-75.4, L, -2.6], rotY: 80 });
  // ---- fire-escape corner: Zhao's and Ruiz Produce ---------------------------------------------------
  kit.prop('trash_can_01', { pos: [-75.3, L, 9.4], rotY: 20 }); kit.prop('crate_plastic_01', { pos: [-67.5, L, 9.5], rotY: 4 }); kit.prop('crate_plastic_01', { pos: [-66.9, L, 9.45], rotY: -12 }); kit.prop('crate_plastic_01', { pos: [-67.2, L + 0.254, 9.5], rotY: 40 });
  kit.prop('planter_wood_01', { pos: [-70.6, L, 9.6] }); kit.prop('planter_wood_01', { pos: [-72.0, L, 9.6] });
  bike(kit, [-75.55, L, 1.2], 4, '#7b2d26', 8);
  kit.streetLamp({ pos: [-73.2, L, 9.2], style: 'post' });
  // ---- east side: the tea house, the pawn shop, Pell's door ----------------------------------------------
  kit.prop('bench_01', { pos: [-44.7, L, 8.6], rotY: -90 }); kit.prop('potted_plant_01', { pos: [-44.7, L, 3.0], rotY: 30 }); kit.prop('trash_can_02', { pos: [-44.8, L, -2.6], rotY: 5 });
  kit.streetLamp({ pos: [-45.0, L, -9.2], style: 'post' }); kit.streetLamp({ pos: [-45.2, L, 9.3], style: 'post', flicker: 'buzz' });
  bike(kit, [-52.6, L, 9.55], 88, '#2d5a3f', -7); bike(kit, [-54.3, L, 9.6], 84, '#b8a03a', -9);
  poster(kit, 'BREAKWATER\nTENANTS\nUNION\n\nMEETING\nTHURSDAY 7PM\nRUIZ PRODUCE', [-58.25, L + 1.6, 9.744], 'n', { height: 0.62, width: 0.42 });
  // ---- Okafor's frontage -------------------------------------------------------------------------------
  kit.prop('cable_spool_01', { pos: [-45.6, L, -8.9], rotY: 90 }); kit.prop('barrel_01', { pos: [-46.9, L, -9.3] }); kit.prop('tyre_01', { pos: [-47.8, L, -9.2], rotY: 30 }); kit.prop('tyre_01', { pos: [-47.8, L + 0.165, -9.25], rotY: 80 });
  kit.prop('chalkboard_sign_01', { pos: [-53.4, L, -8.4], rotY: 170 }); kit.prop('pallet_01', { pos: [-56.6, L, -9.1], rotY: 3 }); kit.prop('container_plastic_02', { pos: [-56.6, L + 0.134, -9.1], rotY: 6 });
  lantern(kit, [-49.5, L, -9.3], { intensity: 8, range: 5, pool: 1.8 });
  kit.light({ kind: 'wall', pos: [-51, L + 2.95, -10.35], facing: 's' });
  // ---- the laundrette and the stairwell door ------------------------------------------------------------
  kit.prop('trash_can_01', { pos: [-62.7, L, -9.4], rotY: 200 }); kit.prop('trash_bag_01', { pos: [-63.5, L, -9.5] }); kit.light({ kind: 'wall', pos: [-74.4, L + 2.5, -9.95], facing: 's' });
  kit.streetLamp({ pos: [-66.4, L, -9.2], style: 'post' });
  // ---- ground: puddles in the low spots, drains, grime ----------------------------------------------------
  for (const [x, z, s, r] of [[-60.6, 6.4, [2.6, 1.5], 20], [-57.2, -2.6, [3.4, 2.0], 80], [-67.0, 1.2, [2.2, 1.4], 140], [-52.0, -6.2, [2.8, 1.7], 10], [-72.4, 4.6, [2.0, 1.2], 60], [-47.0, -1.6, [2.4, 1.5], 100], [-60.2, -6.8, [2.0, 1.3], 45]]) kit.puddle({ pos: [x, L, z], size: s, rot: r });
  kit.manhole({ pos: [-57.0, L, 0.9] }); 
  for (const [t, x, z, s] of [['stain', -65.5, 8.2, 3], ['grime', -70.0, -8.6, 3.4], ['stain', -50.5, -8.4, 2.8], ['crack', -58.6, 3.2, 2.6], ['tiremarks', -60.0, -4.5, 3.2], ['oil', -55.8, -8.6, 1.4], ['leaves', -46.6, 7.4, 3.0], ['crack', -69.0, 5.5, 2.2]]) kit.decal(t, { pos: [x, L + 0.003, z], size: s, rot: (x * 71 + z * 13) % 360 });
}
