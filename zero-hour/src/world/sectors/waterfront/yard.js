// Breakwater Works: the ground of the yard and the gear laid out on it. Open ground is worn asphalt, which takes
// the wet-night response and carries the lamps; buildings stand on poured concrete aprons with joints; paint,
// slot drains and the quay strip tie the two together.
import { PAL, face, facePoly, ring, mooringBuoy, gull } from './parts.js';
import { PUMP } from './pumphouse.js';
import { LOWYARD } from './harbour.js';

const FADED = '#a9a69a', OCHRE = '#a8821c';

/** Solid dark joint between slabs, from [x, z] to [x, z] (road paint is worn through, a joint is not). */
function joint(kit, a, b, y, w = 0.035) {
  const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, lx = Math.max(w, Math.abs(b[0] - a[0])), lz = Math.max(w, Math.abs(b[1] - a[1]));
  kit.core.flags({ shadow: false, detail: true }, () => kit.core.box(kit.mat(PAL.rubber), cx, y + 0.003, cz, lx, 0.006, lz, 0, kit.F.PY));
}

/** Concrete apron poured in bays of about `bay` metres: each bay its own shade, dark joints between them. */
function apron(kit, rect, holes = [], bay = 4) {
  const L = kit.LOT, [x0, z0, x1, z1] = rect, nx = Math.max(1, Math.round((x1 - x0) / bay)), nz = Math.max(1, Math.round((z1 - z0) / bay)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, r = kit.rng(`apron${x0},${z0}`);
  const covered = (a, b, c, d) => holes.some((h) => a >= h[0] - 0.01 && b >= h[1] - 0.01 && c <= h[2] + 0.01 && d <= h[3] + 0.01);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + i * dx, b = z0 + j * dz, v = Math.round(88 + r() * 22), c = `rgb(${v},${v + 1},${v + 2})`;
    if (covered(a, b, a + dx, b + dz)) continue;
    kit.ground({ rect: [a, b, a + dx, b + dz], mat: { name: 'concrete', color: c }, holes, faces: kit.F.PY });
  }
  const line = (from, to) => joint(kit, from, to, L);
  const cut = (lo, hi, spans) => { let s = [[lo, hi]]; for (const [a, b] of spans) s = s.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, Math.max(p, a)], [Math.min(q, b), q]])).filter(([p, q]) => q - p > 0.05); return s; };
  for (let i = 0; i <= nx; i++) { const x = x0 + i * dx; for (const [p, q] of cut(z0, z1, holes.filter((h) => x > h[0] && x < h[2]).map((h) => [h[1], h[3]]))) line([x, p], [x, q]); }
  for (let j = 0; j <= nz; j++) { const z = z0 + j * dz; for (const [p, q] of cut(x0, x1, holes.filter((h) => z > h[1] && z < h[3]).map((h) => [h[0], h[2]]))) line([p, z], [q, z]); }
}

/** All the ground inside the fence. `o.office` is the office footprint (it has its own floor). */
export function yardGround(kit, o) {
  const L = kit.LOT, core = kit.core, y = L;
  kit.ground({ rect: [44, 49, 80, 86], mat: 'asphalt_worn', holes: [[64, 49, 80, 62], [76, 78.5, 80, 86]] });
  kit.ground({ rect: [80, 49, 112, 78.5], mat: 'asphalt_worn', holes: [[88, 58.5, 112, 78.5]] });
  kit.ground({ rect: [56, 86, 64, 96], mat: 'asphalt_worn' });
  kit.ground({ rect: [9, 86, 56, 96], mat: 'cobble' });
  kit.ground({ rect: [64, 86, 112, 96], mat: 'cobble' });
  apron(kit, [9, 49, 44, 86], [PUMP.rect, LOWYARD.rect]);
  apron(kit, [64, 49, 80, 62], [o.office]);
  apron(kit, [88, 58.5, 112, 78.5]);
  apron(kit, [76, 78.5, 112, 86], [], 3.75);

  // the works road: slot drains down both sides, a worn centre line, the crane's keep-clear box
  for (const x of [55.85, 64.15]) for (const [a, b] of [[50.4, 72.6], [94.2, 95.8]]) {
    core.flags({ shadow: false }, () => {
      core.box(kit.mat(PAL.steel), x, y + 0.004, (a + b) / 2, 0.42, 0.008, b - a, 0, kit.F.PY);
      core.quad(kit.mat('metal_grate'), [x - 0.15, y + 0.012, b], [x + 0.15, y + 0.012, b], [x + 0.15, y + 0.012, a], [x - 0.15, y + 0.012, a]);
    });
  }
  kit.roadLine({ from: [60, 50.5], to: [60, 71], width: 0.14, color: FADED, dash: [2, 2.4], y });
  kit.sign({ text: 'SLOW', pos: [58, y + 0.002, 53.4], facing: 's', flat: true, style: 'stencil', height: 1.5, width: 2.6, color: FADED });
  kit.roadBox({ rect: [55, 73.2, 65, 93.6], width: 0.16, color: OCHRE, y });
  for (let z = 75; z < 93; z += 3) { kit.roadLine({ from: [55, z], to: [57, z - 1.7], width: 0.16, color: OCHRE, y }); kit.roadLine({ from: [65, z], to: [63, z - 1.7], width: 0.16, color: OCHRE, y }); }
  kit.sign({ text: 'KEEP CLEAR\nCRANE 2', pos: [60, y + 0.002, 75.4], facing: 's', flat: true, style: 'stencil', height: 1.9, width: 4.2, color: OCHRE });

  // footways: gate to pump house, gate to office
  for (const z of [59.9, 62.1]) kit.roadLine({ from: [44.2, z], to: [55.2, z], width: 0.1, color: FADED, y });
  for (let x = 46.4; x < 55; x += 3.4) kit.sign({ text: '›', pos: [x, y + 0.002, 61], facing: 's', flat: true, style: 'stencil', height: 1.1, width: 0.9, color: FADED });
  // parking by the office and the laydown bay south of it
  for (let i = 0; i <= 4; i++) kit.roadLine({ from: [66.4 + i * 3, 62.3], to: [66.4 + i * 3, 67.3], width: 0.1, color: FADED, y });
  for (const [i, t] of ['WATCH', 'CREW', 'CREW', 'BOARD'].entries()) kit.sign({ text: t, pos: [67.9 + i * 3, y + 0.002, 66.7], facing: 'n', flat: true, style: 'stencil', height: 0.45, width: 1.9, color: FADED });
  kit.roadBox({ rect: [67.6, 69.6, 85.4, 76.6], width: 0.12, color: OCHRE, y });
  kit.sign({ text: 'LAYDOWN 2', pos: [83.2, y + 0.002, 75.9], facing: 's', flat: true, style: 'stencil', height: 0.6, width: 3.2, color: OCHRE });
  kit.roadBox({ rect: [45.6, 64.6, 53.6, 72.6], width: 0.12, color: OCHRE, y });
  kit.sign({ text: 'SEAMARKS', pos: [49.6, y + 0.002, 71.9], facing: 's', flat: true, style: 'stencil', height: 0.6, width: 3, color: OCHRE });

  // the quay strip in front of the Works: flagstones, a safety line along the edge, bay letters for the berths
  // (flagstones laid over the public quay's slab, which stays the walking surface 2 cm below)
  const q = L + 0.02;
  kit.ground({ rect: [9, 96, 112, 103.56], y: q, thick: 0.02, mat: 'sidewalk', holes: [[29, 96, 38, 100.5], [46.4, 101.4, 53.1, 103.56]], collide: false, map: false, shadow: false, faces: kit.F.PY });
  for (const z of [96.02, 103.54]) for (const [a, b] of z < 100 ? [[9, 29], [38, 112]] : [[9, 46.4], [53.1, 112]]) joint(kit, [a, z], [b, z], q, 0.05);
  for (const [a, b] of [[9, 46], [53.4, 84], [88, 112]]) kit.roadLine({ from: [a, 102.1], to: [b, 102.1], width: 0.12, color: OCHRE, y: q });
  for (const [t, x] of [['A', 15], ['B', 33], ['C', 66], ['D', 77], ['E', 105]]) kit.sign({ text: t, pos: [x, q + 0.002, 101.2], facing: 's', flat: true, style: 'stencil', height: 1.0, width: 0.8, color: OCHRE });
  for (const [t, x, z, s, r] of [['stain', 57, 98.6, 4, 0], ['oil', 70.5, 100.6, 2.4, 40], ['grime', 34, 99, 5, 80], ['stain', 91, 98.4, 4, 120], ['tiremarks', 60, 97.8, [3, 8], 88], ['grime', 77, 100, 5, 10], ['stain', 20, 100.4, 4, 30], ['grime', 48, 98.4, 4.4, 200], ['stain', 103.5, 100.6, 4.4, 70]]) kit.decal(t, { pos: [x, q + 0.002, z], size: s, rot: r });
}

/** Upturned dinghy on two trestles. pos = ground centre, bow towards local -Z. */
function dinghy(kit, pos, yaw, color, name) {
  const st = [[-1.9, 0.04, 0.3], [-1.45, 0.42, 0.42], [-0.6, 0.72, 0.5], [0.6, 0.76, 0.5], [1.7, 0.6, 0.46]], base = 0.62, paint = { name: 'wood_planks', color }, keel = { name: 'wood_planks', color: '#4a3d30' };
  kit.at({ pos, rotY: yaw }, () => {
    const rib = ([z, b, h]) => [[-b, base, z], [-b * 0.72, base + h * 0.72, z], [0, base + h, z], [b * 0.72, base + h * 0.72, z], [b, base, z]];
    for (let i = 0; i < st.length - 1; i++) {
      const p = rib(st[i]), q = rib(st[i + 1]);
      for (let k = 0; k < 4; k++) face(kit, paint, [p[k], p[k + 1], q[k + 1], q[k]], [k < 2 ? -0.6 : 0.6, k === 0 || k === 3 ? 0.3 : 1, 0], { double: true });
    }
    facePoly(kit, paint, rib(st[4]), [0, 0, 1]);
    for (let i = 0; i < st.length - 1; i++) kit._strut(kit.mat(keel), [0, base + st[i][2] + 0.02, st[i][0]], [0, base + st[i + 1][2] + 0.02, st[i + 1][0]], 0.05, 0.07);
    for (const s of [-1, 1]) for (let i = 0; i < st.length - 1; i++) kit._strut(kit.mat(keel), [s * st[i][1], base + 0.02, st[i][0]], [s * st[i + 1][1], base + 0.02, st[i + 1][0]], 0.05, 0.07);
    for (const z of [-1.0, 1.1]) { kit._strut(kit.mat(PAL.tar), [-0.85, base - 0.05, z], [0.85, base - 0.05, z], 0.09, 0.09); for (const s of [-1, 1]) for (const d of [-0.22, 0.22]) kit._strut(kit.mat(PAL.tar), [s * 0.72, base - 0.06, z], [s * 0.78, 0, z + d], 0.06, 0.06); }
    kit.sign({ text: name, pos: [0, base + 0.16, 1.71], facing: 's', style: 'stencil', height: 0.14, width: 0.7, color: '#e4decb' });
    kit.collider({ size: [1.5, base + 0.5, 3.7], pos: [0, 0, 0], surface: 'wood' });
  });
}

/** Pillar buoy ashore for painting: float drum, lattice tower, topmark and lamp cage. h = overall height. */
function pillarBuoy(kit, pos, color, top) {
  const [x, y, z] = pos, m = kit.mat({ name: 'metal_painted', color, roughness: 0.7 }), st = kit.mat(PAL.steel), core = kit.core, R = 0.95;
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) kit.box({ size: [0.3, 0.3, 0.3], pos: [x + dx, y, z + dz], mat: PAL.tar, collide: false });
  core.cyl(m, [x, y + 0.3, z], [x, y + 0.62, z], R * 0.7, R, { segs: 18, caps: 1 }); core.cyl(m, [x, y + 0.62, z], [x, y + 1.25, z], R, R, { segs: 18, caps: 0 }); core.cyl(m, [x, y + 1.25, z], [x, y + 1.5, z], R, R * 0.7, { segs: 18, caps: 2 });
  core.cyl(kit.mat(PAL.rust), [x, y + 0.6, z], [x, y + 0.7, z], R + 0.012, R + 0.012, { segs: 18, caps: 0 });
  const a = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = a[i], [bx, bz] = a[(i + 1) % 4], w0 = 0.42, w1 = 0.2;
    kit._strut(m, [x + ax * w0, y + 1.5, z + az * w0], [x + ax * w1, y + 3.5, z + az * w1], 0.06, 0.06);
    kit._strut(m, [x + ax * w0, y + 1.55, z + az * w0], [x + bx * 0.31, y + 2.5, z + bz * 0.31], 0.035, 0.035, false); kit._strut(m, [x + ax * 0.31, y + 2.5, z + az * 0.31], [x + bx * w1, y + 3.45, z + bz * w1], 0.035, 0.035, false);
    for (const [h, w] of [[2.5, 0.31], [3.5, 0.2]]) kit._strut(m, [x + ax * w, y + h, z + az * w], [x + bx * w, y + h, z + bz * w], 0.045, 0.045, false);
  }
  core.cyl(st, [x, y + 3.5, z], [x, y + 3.72, z], 0.13, 0.13, { segs: 10, caps: 2 }); core.cyl(kit.mat('glass_dirty'), [x, y + 3.72, z], [x, y + 3.95, z], 0.09, 0.09, { segs: 10, caps: 2 });
  core.cyl(st, [x, y + 3.9, z], [x, y + 4.3, z], 0.02, 0.02, { segs: 5, caps: 0 });
  if (top === 'cone') core.cyl(m, [x, y + 4.25, z], [x, y + 4.75, z], 0.26, 0.01, { segs: 12, caps: 1 }); else core.cyl(m, [x, y + 4.25, z], [x, y + 4.7, z], 0.2, 0.2, { segs: 12, caps: 3 });
  kit.collider({ size: [1.7, 1.5, 1.7], pos: [x, y, z], surface: 'metal' }); kit.collider({ size: [0.7, 2.3, 0.7], pos: [x, y + 1.5, z], surface: 'metal' });
}

/** Mooring sinker: a cast concrete block with a lifting eye. */
function sinker(kit, x, z, yaw, h = 0.7) {
  const L = kit.LOT; kit.box({ size: [1.15, h, 1.15], pos: [x, L, z], rotY: yaw, mat: { name: 'concrete', color: '#7d7b74' } });
  ring(kit, PAL.rust, [x, L + h + 0.06, z], 0.14, 0.03, { plane: 'z', segs: 10, tube: 5 });
}

/** Stud-link chain thrown down in a heap with one end running off across the ground. */
function chainHeap(kit, x, z, seed) {
  const L = kit.LOT, r = kit.rng(seed);
  kit.core.flags({ detail: true }, () => {
    for (let i = 0; i < 26; i++) { const a = i * 0.9, d = 0.62 * Math.sqrt(1 - i / 30); ring(kit, PAL.rust, [x + Math.cos(a) * d, L + 0.05 + i * 0.012, z + Math.sin(a) * d], 0.11, 0.03, { plane: ['y', 'y', 'x', 'z'][Math.floor(r() * 4)], segs: 8, tube: 4 }); }
    for (let i = 0; i < 9; i++) ring(kit, PAL.rust, [x + 0.7 + i * 0.17, L + 0.04, z + 0.2 + Math.sin(i * 0.5) * 0.22], 0.1, 0.028, { plane: i % 2 ? 'z' : 'y', segs: 8, tube: 4 });
  });
  kit.collider({ size: [1.0, 0.36, 1.0], pos: [x, L, z], surface: 'metal' });
}

/** The gear laid out in the yard. */
export function yardProps(kit) {
  const L = kit.LOT, core = kit.core;
  // seamarks ashore for the winter: one port-hand can, one starboard-hand cone, their sinkers and chain
  pillarBuoy(kit, [47.6, L, 66.7], '#9a2a1e', 'can'); pillarBuoy(kit, [51.4, L, 67.4], '#2c6a48', 'cone');
  sinker(kit, 47.0, 70.2, 4); sinker(kit, 48.6, 70.4, -3); sinker(kit, 47.7, 70.25, 0, 0.4); chainHeap(kit, 51.2, 70.4, 'chainW');
  mooringBuoy(kit, [52.6, L, 65.4], { r: 0.45, mat: { name: 'metal_painted', color: '#c9a21f', roughness: 0.8 } });
  gull(kit, [48.6, L + 0.7, 70.75], 215);
  // laydown bay: dinghies turned over for the night, a spare crane sheave, pipe on dunnage
  dinghy(kit, [69.8, L, 72.6], 6, '#3f5f6e', 'TERN 1'); dinghy(kit, [72.4, L, 72.9], -4, '#8f8672', 'TERN 2'); dinghy(kit, [75, L, 72.5], 3, '#6b2a22', 'TERN 3');
  for (const z of [71.2, 74.6]) kit.box({ size: [2.6, 0.12, 0.16], pos: [79, L, z], mat: PAL.tar, collide: false });
  for (const [dx, k] of [[-0.9, 0], [-0.45, 0], [0, 0], [0.45, 0], [0.9, 0], [-0.67, 1], [-0.22, 1], [0.22, 1], [0.67, 1]]) core.cyl(kit.mat(k ? PAL.pipe : PAL.galv), [79 + dx, L + 0.34 + k * 0.39, 70.2 + (k ? 0.3 : 0)], [79 + dx, L + 0.34 + k * 0.39, 75.6], 0.21, 0.21, { segs: 12, caps: 0 });
  for (const s of [-1.18, 1.18]) for (const z of [71.2, 74.6]) kit.box({ size: [0.1, 0.8, 0.12], pos: [79 + s, L, z], mat: PAL.steel, collide: false });
  kit.collider({ size: [2.4, 0.95, 5.6], pos: [79, L, 72.9], surface: 'metal' });
  // spare sheave leaning on its frame
  core.cyl(kit.mat(PAL.crane), [82.9, L + 0.78, 71.3], [82.9, L + 0.78, 71.52], 0.76, 0.76, { segs: 24, caps: 3 }); core.cyl(kit.mat(PAL.rust), [82.9, L + 0.78, 71.36], [82.9, L + 0.78, 71.46], 0.8, 0.8, { segs: 24, caps: 0 }); core.cyl(kit.mat(PAL.steel), [82.9, L + 0.78, 71.2], [82.9, L + 0.78, 71.62], 0.14, 0.14, { segs: 10, caps: 3 });
  for (const s of [-0.8, 0.8]) kit._strut(kit.mat(PAL.tar), [82.9 + s, L, 71.41], [82.9 + s * 0.4, L + 0.9, 71.41], 0.12, 0.3);
  kit.collider({ size: [1.6, 1.5, 0.4], pos: [82.9, L, 71.41], surface: 'metal' });
  chainHeap(kit, 82.6, 74.2, 'chainE');
  // vehicles: the watch pickup by the office, a crew van at the pump house
  kit.vehicle('pickup', { pos: [67.9, L, 64.7], rotY: 180, color: '#2f4d47' });
  kit.vehicle('van', { pos: [47.4, L, 55.2], rotY: 90, color: '#c6c1ae' });
  kit.sign({ text: 'PORT CALDER HARBOUR BOARD', pos: [48.5, L + 1.42, 56.26], facing: 's', style: 'stencil', height: 0.17, width: 2.0, color: '#20382f' });
  kit.prop('cone', { pos: [45.6, L, 57.4] }); kit.prop('cone', { pos: [49.8, L, 57.2] }); kit.prop('cone', { pos: [66.2, L, 68.6] });
  kit.cover([49.3, L, 68.8]); kit.cover([73.6, L, 75.1]); kit.cover([80.6, L, 72.8]); kit.cover([66.5, L, 64.4]);
}
