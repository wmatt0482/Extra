// Kessler Parking: small fittings the parts share. Shopping trolley, kerb stop, hanging sign, pay machine,
// charging post, convex mirror, fire point, column band, parked car row data.
import { SLAB, F2F, Y, STEEL, GALV, LEVEL_TINT, prismX } from './layout.js';

const RED = { name: 'metal_painted', color: '#8f1f18', roughness: 0.5 }, DARK = { name: 'plastic', color: '#17191c', roughness: 0.6 };

/** Wire shopping trolley. pos on the floor, pushed towards rotY; tipped:true lies on its side. */
export function trolley(kit, pos, rotY = 0, tipped = false) {
  const C = kit.core, g = kit.mat(GALV), mesh = kit.mat('chainlink'), hx = 0.27, seg = (a, b, r = 0.012) => C.cyl(g, a, b, r, r, { segs: 5, caps: 0 });
  // the basket tapers to the front (-z); tipped: x and y swap so it rests on its flank
  const T = tipped ? ([x, y, z]) => [y - 0.5, hx + x + 0.02, z] : (p) => p;
  kit.at({ pos, rotY }, () => C.flags({ detail: true }, () => {
    const b = [[-hx + 0.05, 0.5, 0.36], [hx - 0.05, 0.5, 0.36], [hx - 0.08, 0.56, -0.42], [-hx + 0.08, 0.56, -0.42]].map(T), t = [[-hx, 0.98, 0.42], [hx, 0.98, 0.42], [hx - 0.04, 0.9, -0.5], [-hx + 0.04, 0.9, -0.5]].map(T);
    C.quad(mesh, b[0], b[1], b[2], b[3], { double: true });
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; C.quad(mesh, b[i], b[j], t[j], t[i], { double: true }); seg(b[i], t[i]); seg(t[i], t[j], 0.014); seg(b[i], b[j]); }
    const w = [[-hx, 0.12, 0.42], [hx, 0.12, 0.42], [hx - 0.06, 0.12, -0.4], [-hx + 0.06, 0.12, -0.4]].map(T);
    for (const [i, j] of [[0, 3], [1, 2], [2, 3]]) seg(w[i], w[j], 0.015);
    seg(w[0], b[0], 0.015); seg(w[1], b[1], 0.015);
    C.cyl(kit.mat({ name: 'plastic', color: '#a3301f', roughness: 0.5 }), T([-hx - 0.01, 1.03, 0.5]), T([hx + 0.01, 1.03, 0.5]), 0.018, 0.018, { segs: 6 }); seg(t[0], T([-hx, 1.03, 0.5])); seg(t[1], T([hx, 1.03, 0.5]));
    for (const p of [[-hx, 0.06, 0.42], [hx, 0.06, 0.42], [hx - 0.06, 0.06, -0.4], [-hx + 0.06, 0.06, -0.4]]) C.cyl(kit.mat(DARK), T([p[0] - 0.014, p[1], p[2]]), T([p[0] + 0.014, p[1], p[2]]), 0.055, 0.055, { segs: 8 });
    if (!tipped) C.colBox(0, 0.5, 0, 0.56, 1.0, 0.95, 0, 'metal');
  }));
}

/** A run of nested trolleys, `n` long, pushed towards rotY. */
export function trolleyRow(kit, pos, rotY, n) { kit.at({ pos, rotY }, () => { for (let i = 0; i < n; i++) trolley(kit, [0, 0, -i * 0.24], 0); }); }

/** Precast kerb stop at the head of a bay. `along` is the way the block runs ('x' or 'z'). */
export function kerbStop(kit, x, z, y, along) {
  const C = kit.core, sx = along === 'x' ? 1.55 : 0.15, sz = along === 'x' ? 0.15 : 1.55;
  C.flags({ detail: true, shadow: false }, () => {
    C.box(kit.mat('concrete'), x, y + 0.05, z, sx, 0.1, sz, 0, kit.F.NOBOTTOM);
    const yl = kit.mat({ name: 'metal_painted', color: '#b8921f', roughness: 0.7 });
    for (const s of [-0.62, 0.62]) C.box(yl, x + (along === 'x' ? s : 0), y + 0.052, z + (along === 'x' ? 0 : s), along === 'x' ? 0.12 : 0.156, 0.106, along === 'x' ? 0.156 : 0.12, 0, kit.F.NOBOTTOM);
  });
}

/** Sign hung from the soffit on two rods, readable from both sides unless `back` names another text. */
export function hung(kit, k, x, z, facing, text, o = {}) {
  const C = kit.core, h = o.height ?? 0.4, w = o.width ?? 2.4, top = Y[k] + F2F - SLAB, y = top - (o.drop ?? 0.42) - h / 2 + 0.2, opposite = { n: 's', s: 'n', e: 'w', w: 'e' }[facing], alongX = facing === 'n' || facing === 's';
  const st = { style: 'plate', bg: o.bg ?? '#16343d', color: o.color ?? '#eef0ea', width: w, height: h };
  C.box(kit.mat(STEEL), x, y, z, alongX ? w + 0.06 : 0.05, h + 0.06, alongX ? 0.05 : w + 0.06, 0, kit.F.ALL);
  const off = (f) => [x + (f === 'e' ? 0.025 : f === 'w' ? -0.025 : 0), y, z + (f === 's' ? 0.025 : f === 'n' ? -0.025 : 0)];
  kit.sign({ ...st, text, pos: off(facing), facing }); if (o.back !== null) kit.sign({ ...st, text: o.back ?? text, pos: off(opposite), facing: opposite });
  for (const s of [-0.4, 0.4]) C.box(kit.mat(STEEL), x + (alongX ? w * s : 0), (y + h / 2 + top) / 2, z + (alongX ? 0 : w * s), 0.02, top - y - h / 2, 0.02, 0, kit.F.SIDES);
}

/** Pay machine or ticket column: `tall` for the pay station, short for the lane machine. */
export function machine(kit, pos, facing, { tall = true, title = 'PAY HERE' } = {}) {
  const C = kit.core, F = kit.F, H = tall ? 1.75 : 1.25, W = tall ? 0.66 : 0.4, D = 0.42;
  kit.at({ pos, rotY: facing }, () => {
    C.box(kit.mat({ name: 'metal_painted', color: tall ? '#2f4a52' : '#b8921f', roughness: 0.5 }), 0, H / 2, 0, W, H, D, 0, F.NOBOTTOM);
    C.box(kit.mat(STEEL), 0, H - 0.1, -D / 2 - 0.01, W - 0.04, 0.16, 0.03, 0, F.ALL); C.box(kit.mat(DARK), 0, H - 0.62, -D / 2 - 0.004, W - 0.1, 0.66, 0.012, 0, F.ALL);
    C.colBox(0, H / 2, 0, W, H, D, 0, 'metal');
    kit.sign({ text: title, pos: [0, H - 0.1, -D / 2 - 0.026], facing: 0, style: 'plate', height: 0.12, width: W - 0.08, bg: '#22262a' });
    kit.sign({ text: tall ? 'NO SERVICE\nPLEASE WAIT' : 'TICKET', pos: [-(tall ? 0.09 : 0), H - 0.42, -D / 2 - 0.011], facing: 0, style: 'led', height: tall ? 0.17 : 0.1, width: tall ? 0.36 : 0.26, zone: 'garage', color: '#ffb02e' });
    C.flags({ detail: true, shadow: false }, () => {
      const m = kit.mat('chrome'); C.box(m, tall ? 0.18 : 0, H - 0.72, -D / 2 - 0.016, 0.16, 0.03, 0.02, 0, F.ALL); if (tall) { C.box(m, 0.2, H - 0.42, -D / 2 - 0.016, 0.1, 0.12, 0.02, 0, F.ALL); C.box(kit.mat(DARK), 0, 0.42, -D / 2 - 0.02, 0.3, 0.12, 0.05, 0, F.ALL); }
      C.box(kit.mat('hazard_stripes'), 0, 0.06, -D / 2 - 0.004, W, 0.12, 0.006, 0, F.NZ, 0.4);
    });
  });
}

/** Car charging post with its lead coiled on the hook. */
export function charger(kit, pos, facing) {
  const C = kit.core, F = kit.F, body = kit.mat({ name: 'metal_painted', color: '#d7dad5', roughness: 0.4 }), rub = kit.mat({ name: 'rubber', color: '#141518' });
  kit.at({ pos, rotY: facing }, () => {
    C.box(body, 0, 0.72, 0, 0.32, 1.44, 0.22, 0, F.NOBOTTOM); C.box(kit.mat({ name: 'metal_painted', color: '#2b7c8c', roughness: 0.5 }), 0, 1.38, -0.004, 0.33, 0.14, 0.23, 0, F.SIDES); C.colBox(0, 0.72, 0, 0.32, 1.44, 0.22, 0, 'metal');
    C.color(0x59ffd0); C.box(C.own.emissive('garage'), 0, 1.27, -0.114, 0.24, 0.022, 0.01, 0, F.NZ); C.color(null); C.box(kit.mat('screen'), 0, 1.12, -0.113, 0.2, 0.16, 0.006, 0, F.NZ);
    C.flags({ detail: true }, () => { let p = null; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2, q = [0.2 + Math.cos(a) * 0.02, 0.72 + Math.cos(a) * 0.2, -0.02 + Math.sin(a) * 0.17]; if (p) C.cyl(rub, p, q, 0.016, 0.016, { segs: 5, caps: 0 }); p = q; } C.box(rub, 0.19, 0.98, -0.04, 0.06, 0.18, 0.08, 0, F.ALL); });
  });
}

/** Convex mirror on a bracket. pos is the wall point; the mirror looks towards `facing` and tilts down a little. */
export function mirror(kit, pos, facing) {
  const C = kit.core; kit.at({ pos, rotY: facing }, () => {
    C.cyl(kit.mat({ name: 'metal_painted', color: '#c2551c', roughness: 0.6 }), [0, 0, -0.24], [0, -0.02, -0.29], 0.34, 0.32, { segs: 18, caps: 3 }); C.cyl(kit.mat('chrome'), [0, -0.02, -0.288], [0, -0.03, -0.32], 0.29, 0.2, { segs: 18, caps: 2 });
    C.cyl(kit.mat(STEEL), [0, 0, 0], [0, 0, -0.25], 0.02, 0.02, { segs: 6 });
  });
}

/** Fire point: red board with an extinguisher and a break-glass box. */
export function firePoint(kit, pos, facing) {
  kit.at({ pos, rotY: facing }, () => {
    kit.core.box(kit.mat(RED), 0, 1.15, -0.015, 0.62, 1.2, 0.03, 0, kit.F.ALL); extinguisher(kit, [-0.12, 0.62, -0.12]);
    kit.sign({ text: 'FIRE POINT', pos: [0, 1.64, -0.032], facing: 0, style: 'plate', bg: '#8f1f18', height: 0.13, width: 0.54 }); kit.core.box(kit.mat('chrome'), 0.18, 1.3, -0.05, 0.14, 0.14, 0.05, 0, kit.F.ALL);
  });
}

/** Painted band round a column with the bay code on two faces. */
export function columnBand(kit, k, x, z, code, faces = 'ew') {
  const C = kit.core, y = Y[k];
  C.flags({ shadow: false }, () => C.box(kit.mat({ name: 'metal_painted', color: LEVEL_TINT[k], roughness: 0.7 }), x, y + 1.62, z, 0.508, 0.74, 0.508, 0, kit.F.SIDES));
  if (code) for (const f of faces) kit.sign({ text: code, pos: [x + (f === 'e' ? 0.254 : f === 'w' ? -0.254 : 0), y + 1.62, z + (f === 's' ? 0.254 : f === 'n' ? -0.254 : 0)], facing: f, style: 'stencil', height: 0.4, width: 0.46, color: '#efeadb', lift: 0.006 });
}

/** Hand extinguisher standing at pos, hose to the left. */
export function extinguisher(kit, pos, rotY = 0) {
  const C = kit.core, m = kit.mat({ name: 'metal_painted', color: '#a3231a', roughness: 0.3 }), d = kit.mat(DARK);
  kit.at({ pos, rotY }, () => C.flags({ detail: true }, () => {
    C.cyl(m, [0, 0.02, 0], [0, 0.42, 0], 0.075, 0.075, { segs: 12, caps: 1 }); C.cyl(m, [0, 0.42, 0], [0, 0.49, 0], 0.075, 0.03, { segs: 12, caps: 0 }); C.cyl(d, [0, 0, 0], [0, 0.03, 0], 0.08, 0.08, { segs: 12, caps: 0 });
    C.cyl(kit.mat('chrome'), [0, 0.49, 0], [0, 0.54, 0], 0.02, 0.02, { segs: 6 }); C.box(d, 0, 0.555, -0.03, 0.03, 0.03, 0.15, 0, kit.F.ALL); C.box(d, 0, 0.6, -0.04, 0.03, 0.02, 0.14, 0, kit.F.ALL);
    C.cyl(d, [-0.02, 0.52, 0], [-0.1, 0.46, -0.02], 0.011, 0.011, { segs: 5 }); C.cyl(d, [-0.1, 0.46, -0.02], [-0.095, 0.14, -0.03], 0.011, 0.016, { segs: 5 }); C.box(kit.mat({ name: 'plastic', color: '#e6e2d4' }), 0, 0.27, -0.0755, 0.075, 0.13, 0.004, 0, kit.F.NZ);
  }));
}

/** Tall gas bottle with its cap. */
export function gasBottle(kit, pos, color = '#5f6b3a') {
  const C = kit.core, [x, y, z] = pos, m = kit.mat({ name: 'metal_painted', color, roughness: 0.5 });
  C.cyl(m, [x, y, z], [x, y + 1.25, z], 0.115, 0.115, { segs: 12, caps: 0 }); C.cyl(m, [x, y + 1.25, z], [x, y + 1.38, z], 0.115, 0.045, { segs: 12, caps: 0 }); C.cyl(kit.mat(STEEL), [x, y + 1.38, z], [x, y + 1.52, z], 0.045, 0.04, { segs: 8, caps: 2 }); C.colBox(x, y + 0.75, z, 0.23, 1.5, 0.23, 0, 'metal');
}

/** Aluminium ladder leaning towards rotY. */
export function leaningLadder(kit, pos, rotY, H = 2.35, lean = 0.55) {
  const C = kit.core, g = kit.mat({ name: 'steel_brushed', color: '#a5aaad' }); kit.at({ pos, rotY }, () => C.flags({ detail: true }, () => { for (const s of [-0.21, 0.21]) kit._strut(g, [s, 0, 0], [s, H, -lean], 0.03, 0.07); for (let i = 1; i < 8; i++) { const t = i / 8; C.cyl(g, [-0.21, H * t, -lean * t], [0.21, H * t, -lean * t], 0.014, 0.014, { segs: 5, caps: 0 }); } }));
}

/** Car under a dust sheet: a soft hull with the sheet's skirt. Long axis along rotY. */
export function sheetedCar(kit, pos, rotY, color = '#7d8288') {
  const C = kit.core, m = kit.mat({ name: 'tarp', color }), rows = [[-2.22, 0.12, 0.62, 0.8], [-2.05, 0.1, 0.78, 0.9], [-1.0, 0.08, 0.98, 0.92], [-0.35, 0.08, 1.4, 0.9], [0.9, 0.08, 1.43, 0.9], [1.75, 0.09, 1.02, 0.92], [2.15, 0.12, 0.9, 0.84], [2.28, 0.14, 0.6, 0.78]], r = kit.rng('sheet' + pos[0]);
  // each row is a cross-section: skirt, shoulder, roof edge, roof
  const sec = ([z, y0, H, w]) => { const k = () => (r() - 0.5) * 0.05; return [[-w - 0.08 + k(), y0, z], [-w + k(), Math.min(0.72, H * 0.8), z], [-w * 0.72, H - 0.05 + k(), z], [0, H + 0.02, z], [w * 0.72, H - 0.05 + k(), z], [w + k(), Math.min(0.72, H * 0.8), z], [w + 0.08 + k(), y0, z]]; };
  kit.at({ pos, rotY }, () => {
    const S = rows.map(sec); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < 6; j++) C.quad(m, S[i][j], S[i + 1][j], S[i + 1][j + 1], S[i][j + 1], { double: true });
    for (const e of [0, S.length - 1]) for (let j = 0; j < 3; j++) C.quad(m, S[e][j], S[e][6 - j], S[e][5 - j], S[e][j + 1], { double: true });
    const wheel = kit.mat({ name: 'rubber', color: '#111113' }); for (const z of [-1.4, 1.35]) C.box(wheel, 0, 0.1, z, 1.6, 0.2, 0.5, 0, kit.F.SIDES);
    C.colBox(0, 0.45, 0, 1.85, 0.9, 4.5, 0, 'fabric'); C.colBox(0, 1.15, 0.3, 1.5, 0.55, 1.9, 0, 'fabric');
  });
}

/** Low plastic bucket catching a drip, with its puddle and the drops. */
export function bucket(kit, x, z, y, top) {
  const C = kit.core; C.cyl(kit.mat({ name: 'plastic', color: '#3a5a78', roughness: 0.5 }), [x, y, z], [x, y + 0.28, z], 0.12, 0.16, { segs: 10, caps: 1 }); C.cyl(kit.mat('screen'), [x, y + 0.2, z], [x, y + 0.205, z], 0.145, 0.145, { segs: 10, caps: 2 });
  kit.puddle({ pos: [x + 0.2, y, z - 0.1], size: [1.5, 1.1], rot: (x * 40) % 180 }); kit.emitter({ kind: 'drip', pos: [x, top, z] });
}

/** Suitcase standing on the floor. */
export function suitcase(kit, pos, rotY, color) {
  const C = kit.core, m = kit.mat({ name: 'fabric', color }), d = kit.mat(DARK); kit.at({ pos, rotY }, () => { C.box(m, 0, 0.36, 0, 0.46, 0.64, 0.24, 0, kit.F.ALL); C.box(d, 0, 0.36, -0.122, 0.36, 0.02, 0.01, 0, kit.F.ALL); for (const s of [-0.1, 0.1]) C.box(d, s, 0.86, 0.06, 0.014, 0.4, 0.014, 0, kit.F.SIDES); C.box(d, 0, 1.06, 0.06, 0.22, 0.025, 0.03, 0, kit.F.ALL); C.colBox(0, 0.36, 0, 0.46, 0.7, 0.26, 0, 'fabric'); });
}

/** Concrete road barrier, 3 m, long axis x before rotY. Hip-high cover. */
export function roadBarrier(kit, pos, rotY) {
  kit.at({ pos, rotY }, () => {
    prismX(kit, 'concrete', -1.5, 1.5, [[0.3, 0], [-0.3, 0], [-0.3, 0.09], [-0.15, 0.34], [-0.1, 0.84], [0.1, 0.84], [0.15, 0.34], [0.3, 0.09]], [1, 2, 3, 4, 5, 6, 7], false);
    kit.core.colBox(0, 0.42, 0, 3, 0.84, 0.4, 0, 'concrete');
    for (const s of [-0.75, 0.75]) kit.core.box(kit.mat(STEEL), s, 0.86, 0, 0.12, 0.04, 0.03, 0, kit.F.ALL);
  });
}

/** Slatted waiting bench, long axis x. */
export function bench(kit, pos, rotY, L = 1.5) {
  const C = kit.core, w = kit.mat({ name: 'wood_planks', color: '#8a6f4c' }), s = kit.mat(DARK);
  kit.at({ pos, rotY }, () => { for (let i = 0; i < 4; i++) C.box(w, 0, 0.44, -0.17 + i * 0.115, L, 0.035, 0.09, 0, kit.F.ALL); for (const x of [-L / 2 + 0.15, L / 2 - 0.15]) { C.box(s, x, 0.4, 0, 0.05, 0.04, 0.44, 0, kit.F.ALL); for (const z of [-0.18, 0.18]) C.box(s, x, 0.19, z, 0.05, 0.38, 0.05, 0, kit.F.SIDES); } C.colBox(0, 0.23, 0, L, 0.46, 0.46, 0, 'wood'); });
}

/** Two-door steel locker against a wall; front looks north before rotY. */
export function locker(kit, pos, rotY) {
  const C = kit.core, F = kit.F, m = kit.mat({ name: 'metal_painted', color: '#4d6670', roughness: 0.6 }), d = kit.mat(DARK);
  kit.at({ pos, rotY }, () => {
    C.box(m, 0, 0.95, 0, 0.7, 1.9, 0.46, 0, F.NOBOTTOM); C.colBox(0, 0.95, 0, 0.7, 1.9, 0.46, 0, 'metal'); C.box(d, 0, 0.97, -0.2315, 0.008, 1.78, 0.003, 0, F.NZ);
    for (const x of [-0.175, 0.175]) { C.box(d, x + (x < 0 ? 0.12 : -0.12), 1.0, -0.238, 0.02, 0.14, 0.016, 0, F.ALL); for (let i = 0; i < 5; i++) C.box(d, x, 1.62 + i * 0.035, -0.2315, 0.2, 0.012, 0.003, 0, F.NZ); }
  });
}

/** Work light: two square floods on a tripod, shining along rotY. The caller adds the light itself. */
export function workLight(kit, pos, rotY, H = 1.75) {
  const C = kit.core, F = kit.F, y = kit.mat({ name: 'metal_painted', color: '#d29a1c', roughness: 0.6 }), d = kit.mat(DARK);
  kit.at({ pos, rotY }, () => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); C.cyl(y, [0, 0.95, 0], [s * 0.55, 0.02, c * 0.55], 0.017, 0.017, { segs: 6 }); C.cyl(d, [0, 0.4, 0], [s * 0.32, 0.4, c * 0.32], 0.01, 0.01, { segs: 4, caps: 0 }); C.box(d, s * 0.55, 0.02, c * 0.55, 0.05, 0.04, 0.05, a, F.NOBOTTOM); }
    C.cyl(y, [0, 0.35, 0], [0, H, 0], 0.022, 0.018, { segs: 7 }); C.box(y, 0, H, 0, 0.72, 0.035, 0.035, 0, F.ALL); C.cyl(d, [0, 0.9, 0], [0, 1.0, 0], 0.036, 0.036, { segs: 8 });
    for (const x of [-0.23, 0.23]) { C.box(y, x, H + 0.13, 0, 0.3, 0.22, 0.09, 0, F.ALL); C.box(d, x, H + 0.13, 0.055, 0.24, 0.16, 0.03, 0, F.ALL); C.color(0xfff0d0); C.box(C.own.emissive('always'), x, H + 0.13, -0.047, 0.25, 0.17, 0.006, 0, F.NZ); C.color(null); C.box(d, x, H + 0.255, -0.03, 0.32, 0.015, 0.16, 0, F.ALL); }
    C.colBox(0, 0.9, 0, 0.3, 1.8, 0.3, 0, 'metal');
  });
}

/** Steel tool box with a handle, lid shut. */
export function toolBox(kit, pos, rotY, color = '#a8261c') {
  const C = kit.core, F = kit.F, m = kit.mat({ name: 'metal_painted', color, roughness: 0.6 }), s = kit.mat(STEEL);
  kit.at({ pos, rotY }, () => { C.box(m, 0, 0.1, 0, 0.5, 0.2, 0.22, 0, F.NOBOTTOM); C.box(m, 0, 0.225, 0, 0.51, 0.05, 0.16, 0, F.ALL); C.box(s, 0, 0.2, 0, 0.514, 0.012, 0.228, 0, F.SIDES); for (const x of [-0.1, 0.1]) C.box(s, x, 0.265, 0, 0.016, 0.04, 0.016, 0, F.SIDES); C.box(kit.mat(DARK), 0, 0.29, 0, 0.24, 0.022, 0.026, 0, F.ALL); for (const x of [-0.16, 0.16]) C.box(s, x, 0.18, -0.114, 0.035, 0.05, 0.01, 0, F.ALL); });
}

/** Roller cabinet of drawers, front north before rotY. */
export function toolChest(kit, pos, rotY) {
  const C = kit.core, F = kit.F, m = kit.mat({ name: 'metal_painted', color: '#a8261c', roughness: 0.6 }), d = kit.mat(DARK), s = kit.mat(STEEL);
  kit.at({ pos, rotY }, () => {
    C.box(m, 0, 0.53, 0, 0.76, 0.82, 0.46, 0, F.ALL); C.box(d, 0, 0.955, 0, 0.78, 0.03, 0.48, 0, F.ALL); C.colBox(0, 0.5, 0, 0.78, 1.0, 0.48, 0, 'metal');
    let y = 0.9; for (const h of [0.1, 0.1, 0.13, 0.13, 0.26]) { C.box(d, 0, y, -0.2315, 0.72, 0.008, 0.003, 0, F.NZ); C.box(s, 0, y - 0.03, -0.243, 0.66, 0.022, 0.024, 0, F.ALL); y -= h + 0.01; }
    for (const x of [-0.32, 0.32]) for (const z of [-0.17, 0.17]) C.cyl(d, [x - 0.02, 0.06, z], [x + 0.02, 0.06, z], 0.06, 0.06, { segs: 8 });
  });
}

/** Stacking chair on steel legs, seat facing north before rotY. */
export function chair(kit, pos, rotY, color = '#3f5b63') {
  const C = kit.core, F = kit.F, p = kit.mat({ name: 'plastic', color }), s = kit.mat(STEEL);
  kit.at({ pos, rotY }, () => {
    C.box(p, 0, 0.45, 0, 0.44, 0.03, 0.42, 0, F.ALL); kit._strut(p, [0, 0.56, 0.215], [0, 0.86, 0.27], 0.42, 0.025);
    for (const x of [-0.19, 0.19]) { kit._strut(s, [x, 0, -0.2], [x, 0.44, -0.17], 0.022, 0.022); kit._strut(s, [x, 0, 0.24], [x, 0.46, 0.18], 0.022, 0.022); kit._strut(s, [x, 0.44, 0.19], [x, 0.84, 0.265], 0.022, 0.022); }
    C.colBox(0, 0.23, 0, 0.44, 0.46, 0.44, 0, 'plastic');
  });
}

/** Old three-seat sofa, back to the south before rotY. */
export function sofa(kit, pos, rotY, color = '#5d4a3a') {
  const C = kit.core, F = kit.F, m = kit.mat({ name: 'fabric', color }), c = kit.mat({ name: 'fabric', color: '#6d5846' }), d = kit.mat(DARK);
  kit.at({ pos, rotY }, () => {
    C.box(m, 0, 0.24, 0, 2.0, 0.26, 0.82, 0, F.ALL); kit._strut(m, [0, 0.3, 0.34], [0, 0.84, 0.46], 2.0, 0.2); for (const x of [-0.95, 0.95]) C.box(m, x, 0.38, -0.02, 0.2, 0.5, 0.84, 0, F.ALL);
    for (const [x, t] of [[-0.57, 0.02], [0, -0.03], [0.57, 0.015]]) { C.box(c, x, 0.43, -0.08, 0.55, 0.14, 0.64, t, F.ALL); kit._strut(c, [x, 0.52, 0.2], [x, 0.82, 0.29], 0.54, 0.14); }
    for (const x of [-0.88, 0.88]) for (const z of [-0.34, 0.34]) C.box(d, x, 0.055, z, 0.06, 0.11, 0.06, 0, F.SIDES);
    C.colBox(0, 0.25, 0, 2.1, 0.5, 0.86, 0, 'fabric'); C.colBox(0, 0.65, 0.4, 2.1, 0.5, 0.22, 0, 'fabric');
  });
}

/** Steel office desk, drawers on the left, knee side south before rotY. Top at 0.8. */
export function desk(kit, pos, rotY, W = 1.95, D = 0.8) {
  const C = kit.core, F = kit.F, m = kit.mat({ name: 'metal_painted', color: '#6d7672', roughness: 0.6 }), top = kit.mat({ name: 'plastic', color: '#3b3f40' }), s = kit.mat(STEEL);
  kit.at({ pos, rotY }, () => {
    C.box(top, 0, 0.78, 0, W, 0.04, D, 0, F.ALL); C.box(m, -W / 2 + 0.24, 0.41, 0, 0.44, 0.7, D - 0.08, 0, F.ALL); C.box(m, W / 2 - 0.04, 0.38, 0, 0.04, 0.76, D - 0.08, 0, F.ALL); C.box(m, 0.18, 0.5, -D / 2 + 0.06, W - 0.52, 0.5, 0.02, 0, F.ALL);
    for (const [y, h] of [[0.66, 0.16], [0.47, 0.16], [0.24, 0.26]]) { C.box(top, -W / 2 + 0.24, y - h / 2 - 0.008, D / 2 - 0.038, 0.42, 0.01, 0.004, 0, F.PZ); C.box(s, -W / 2 + 0.24, y, D / 2 - 0.03, 0.14, 0.018, 0.02, 0, F.ALL); }
    C.colBox(0, 0.4, 0, W, 0.8, D, 0, 'metal');
  });
}
