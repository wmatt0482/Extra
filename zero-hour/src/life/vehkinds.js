// LIFE vehicle designs: sedan, hatchback, suv, pickup, van, the Calder Grid Response utility truck (and its plain
// box-truck sibling) and the Port Calder Transit shuttle bus. Each design is plain data plus geometry in the
// vehicle frame (front -Z, right +X, origin on the ground): a Parts bag keyed by material role, wheel
// placements, lamp records, text markings and collision boxes. vehicles.js turns a design into kit geometry.
import * as THREE from 'three';
import { Parts, roundLine, rbox, cyl, boxGeo, spin, archLiner, tube } from './geo.js';
import { bodyShell } from './carbody.js';

export const CAR_COLORS = ['#3b4654', '#6e1f1c', '#1e2a3a', '#8a8d90', '#c9c7c0', '#2c3a2e', '#151618', '#7a6a4f', '#3f5c7a', '#b06a22'];
const AXIS_X = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);      // lathe axis (Y) -> wheel axle (X), outer face +X
const FLIP_X = new THREE.Matrix4().makeRotationY(Math.PI);           // right wheel -> left wheel

/** Overall sizes (the kit's stand-in table, so collision and parking spots stay valid) plus LIFE's own kinds. */
export const DIMS = {
  sedan: { L: 4.6, W: 1.8, H: 1.42, R: 0.33, tw: 0.2, ax: [-1.4, 1.32], clear: 0.2 },
  hatchback: { L: 4.1, W: 1.75, H: 1.46, R: 0.32, tw: 0.2, ax: [-1.24, 1.3], clear: 0.2 },
  suv: { L: 4.8, W: 1.92, H: 1.74, R: 0.38, tw: 0.24, ax: [-1.48, 1.42], clear: 0.3 },
  pickup: { L: 5.4, W: 1.95, H: 1.78, R: 0.4, tw: 0.25, ax: [-1.78, 1.62], clear: 0.33 },
  van: { L: 5.3, W: 2.0, H: 2.2, R: 0.36, tw: 0.24, ax: [-1.75, 1.55], clear: 0.28 },
  truck: { L: 7.6, W: 2.3, H: 2.9, R: 0.45, tw: 0.3, ax: [-2.75, 2.0], clear: 0.42 },
  utility: { L: 7.6, W: 2.3, H: 2.9, R: 0.45, tw: 0.3, ax: [-2.75, 2.0], clear: 0.42 },
  bus: { L: 11.6, W: 2.5, H: 3.05, R: 0.48, tw: 0.3, ax: [-3.5, 2.6], clear: 0.34 },
  shuttle: { L: 8.2, W: 2.4, H: 2.95, R: 0.46, tw: 0.3, ax: [-2.2, 1.9], clear: 0.34 },
};

/**
 * One wheel into a Parts bag. M places the wheel centre; the outer face looks along M's +X.
 * roles: tyre, rim, rimDark.
 */
export function addWheel(P, R, w, M, detail = 1) {
  const rimR = R * 0.64, seg = detail ? 18 : 12, m = M.clone().multiply(AXIS_X), h = w / 2;
  P.add('tyre', spin([[rimR, -h + 0.012], [R - 0.05, -h], [R - 0.012, -h + 0.025], [R, -h + 0.06], [R, h - 0.06], [R - 0.012, h - 0.025], [R - 0.05, h], [rimR, h - 0.012]], seg), { m, crease: 50 });
  P.add('rim', spin([[rimR + 0.004, h - 0.014], [rimR - 0.012, h - 0.002], [rimR - 0.03, h - 0.014], [rimR - 0.04, h - 0.075]], seg), { m, crease: 60 });
  P.add('rimDark', spin([[rimR - 0.04, h - 0.075], [rimR * 0.4, h - 0.09]], seg), { m });
  P.add('rim', spin([[rimR * 0.4, h - 0.09], [rimR * 0.3, h - 0.04], [0, h - 0.034]], seg), { m, crease: 60 });
  P.add('tyre', spin([[0, -h + 0.02], [rimR, -h + 0.012]], seg), { m });
  if (detail) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; P.add('rim', boxGeo(0.06, 0.022, rimR * 0.66), { p: [Math.sin(a) * rimR * 0.62, h - 0.05, Math.cos(a) * rimR * 0.62], r: [0, a, 0], m }); }
}

const pair = (fn) => { fn(1); fn(-1); };

/** Shared fittings of the car-shaped kinds: fascia, lamps, bumpers, mirrors, door seams, sills, underbody. */
function carFittings(D, S, k, detail) {
  const { P, lamps, signs } = D, { z0, z1, W, clear } = k, hw = W / 2, lens = (w, h, d) => (detail ? rbox(w, h, d, 0.014) : boxGeo(w, h, d));
  const fy = S.topAt(z0 + 0.34) - 0.15, fx = S.halfW(z0 + 0.1) - 0.13, ry = k.tailY ?? S.topAt(z1 - 0.12) - 0.16, rx = S.halfW(z1 - 0.08) - 0.12;
  // front: bumper, grille, lamps that wrap the corner
  P.add('dark', rbox(S.halfW(z0) * 2 + 0.16, 0.17, 0.12, 0.03), { p: [0, S.botAt(z0) + 0.11, z0 + 0.035] });
  P.add('dark', boxGeo(S.halfW(z0) * 1.25, k.grille ?? 0.11, 0.03), { p: [0, fy - 0.01, z0 - 0.004] });
  pair((s) => {
    P.add('lensW', lens(0.36, 0.13, 0.07), { p: [s * fx, fy, z0 + 0.075], r: [0, s * -0.5, 0] }); lamps.push({ id: 'h', side: s, p: [s * (fx - 0.04), fy, z0 + 0.03], n: [0, 0, -1], w: 0.22, h: 0.1 });
    P.add('lensA', boxGeo(0.07, 0.11, 0.06), { p: [s * (fx + 0.15), fy, z0 + 0.17], r: [0, s * -1.1, 0] }); lamps.push({ id: 'i', side: s, end: -1, p: [s * (fx + 0.17), fy, z0 + 0.15], n: [s * 0.7, 0, -0.7], w: 0.07, h: 0.09 });
    if (!k.noRear) {
      P.add('lensR', lens(0.3, 0.14, 0.07), { p: [s * rx, ry, z1 - 0.07], r: [0, s * 0.45, 0] }); lamps.push({ id: 't', side: s, p: [s * (rx - 0.03), ry, z1 - 0.02], n: [0, 0, 1], w: 0.2, h: 0.11 });
      lamps.push({ id: 'i', side: s, end: 1, p: [s * (rx + 0.1), ry, z1 - 0.1], n: [s * 0.7, 0, 0.7], w: 0.07, h: 0.1 });
    }
    // mirror on a short stalk at the base of the screen pillar
    const mz = k.cowl[0] + (k.roofF - k.cowl[0]) * 0.5, my = S.beltAt(mz) + 0.1;
    P.add('paint', rbox(0.17, 0.12, 0.08, 0.03), { p: [s * (S.halfW(mz) + 0.1), my, mz], r: [0, s * 0.25, 0] }); P.add('dark', boxGeo(0.1, 0.03, 0.05), { p: [s * (S.halfW(mz) + 0.02), my - 0.03, mz] });
  });
  if (!k.noRear) {
    P.add('dark', rbox(S.halfW(z1) * 2 + 0.14, 0.18, 0.12, 0.03), { p: [0, S.botAt(z1) + 0.12, z1 - 0.035] });
    signs.push({ text: k.plate || 'PC 4127', style: 'plate', pos: [0, S.botAt(z1) + 0.34, z1 + 0.004], facing: 180, height: 0.11, width: 0.42 });
  }
  signs.push({ text: k.plate || 'PC 4127', style: 'plate', pos: [0, S.botAt(z0) + 0.13, z0 - 0.03], facing: 0, height: 0.1, width: 0.4 });
  // door seams, handles and sill trim on both sides
  const y0 = clear + 0.06;
  pair((s) => {
    for (const z of k.seams || []) { const y1 = S.beltAt(z) - 0.03, x = S.halfW(z) + 0.004; P.add('dark', boxGeo(0.012, y1 - y0, 0.012), { p: [s * x, (y0 + y1) / 2, z] }); }
    for (const z of k.handles || []) P.add('dark', boxGeo(0.02, 0.028, 0.15), { p: [s * (S.halfW(z) + 0.01), S.beltAt(z) - 0.1, z] });
    const za = k.ax[0] + k.arch + 0.02, zb = k.ax[1] - k.arch - 0.02; if (zb > za) P.add('dark', boxGeo(0.03, 0.075, zb - za), { p: [s * (hw - 0.012), clear + 0.03, (za + zb) / 2] });
  });
  underbody(D, k, S);
}

/** Dark floor pan, arch liners and the four wheels. */
function underbody(D, k, S, arches = k.liners || k.ax) {
  const { P } = D, hw = k.W / 2, top = Math.min(S.beltAt(0) - 0.1, k.clear + 0.6);
  P.add('dark', boxGeo(k.W - 0.6, top - k.clear + 0.03, k.z1 - k.z0 - 0.5), { p: [0, (top + k.clear) / 2 - 0.015, (k.z0 + k.z1) / 2] });
  for (const z of arches) pair((s) => P.add('dark', archLiner(k.arch - 0.012, s * (hw - 0.31), s * (hw - 0.02)), { p: [0, k.R, z] }));
}
function wheels(D, k, detail, axles = k.ax) {
  for (const z of axles) pair((s) => { D.wheels.push({ x: s * (k.W / 2 - k.tw / 2 - 0.035), y: k.R, z, R: k.R, w: k.tw, side: s, front: z < 0 }); });
}

function car(kind, o, detail) {
  const d = DIMS[kind], z0 = -d.L / 2, z1 = d.L / 2, crown = 0.03, Ht = d.H - crown, D = blank(kind, d);
  const T = {
    sedan: { belt: [0.86, 0.9], nose: 0.6, hoodF: 0.74, cowl: [-1.0, 0.9], roofF: -0.18, roofR: 0.95, deck: [1.72, 0.99], tailH: 0.92, tumble: 0.3 },
    hatchback: { belt: [0.88, 0.94], nose: 0.6, hoodF: 0.77, cowl: [-0.95, 0.93], roofF: -0.18, roofR: 1.28, deck: [1.92, 1.02], tailH: 0.95, tumble: 0.28 },
    suv: { belt: [1.04, 1.1], nose: 0.84, hoodF: 1.01, cowl: [-1.12, 1.13], roofF: -0.45, roofR: 1.82, deck: [2.3, 1.22], tailH: 1.1, tumble: 0.2, grille: 0.2 },
    pickup: { belt: [1.07, 1.07], nose: 0.9, hoodF: 1.07, cowl: [-1.42, 1.18], roofF: -0.82, roofR: 0.42, bed: [0.6, 1.14], tumble: 0.22, grille: 0.22 },
    van: { belt: [1.2, 1.2], nose: 0.74, hoodF: 1.0, cowl: [-1.98, 1.13], roofF: -1.22, roofR: 2.4, tumble: 0.08, grille: 0.16 },
  }[kind];
  const k = { ...d, ...T, z0, z1, arch: d.R + 0.075 };
  let top, band, topz, radii;
  const zA = T.cowl[0] + (T.roofF - T.cowl[0]) * 0.46, zB = T.roofF + (T.roofR - T.roofF) * (kind === 'pickup' ? 0.6 : kind === 'van' ? 0.3 : 0.42), wind = [T.cowl[0] + 0.06, T.roofF - 0.05, 'glass'];
  const front = [[z0, T.nose], [z0 + 0.08, T.hoodF - 0.04], [z0 + 0.36, T.hoodF], T.cowl, [T.roofF, Ht]];
  if (kind === 'pickup') {
    top = [...front, [T.roofR, Ht - 0.01], T.bed, [z1 - 0.04, T.bed[1]], [z1, T.bed[1] - 0.03]]; radii = [0, 0.03, 0.12, 0.07, 0.2, 0.14, 0.03, 0.02, 0];
    band = [[zA, zB - 0.04, 'glass'], [zB - 0.04, zB + 0.04, 'dark'], [zB + 0.04, T.roofR - 0.1, 'glass']];
    topz = [wind, [T.roofR + 0.03, T.bed[0] - 0.03, 'glass'], [T.bed[0] + 0.1, z1 - 0.1, 'open']];
    k.seams = [T.cowl[0] + 0.2, zB, T.roofR + 0.12]; k.handles = [zB - 0.14, T.roofR - 0.02]; k.tailY = 0.95;
  } else if (kind === 'van') {
    top = [...front, [z1 - 0.3, Ht - 0.01], [z1 - 0.06, Ht - 0.1], [z1, Ht - 0.32]]; radii = [0, 0.03, 0.12, 0.07, 0.22, 0.2, 0.06, 0];
    band = [[zA, zB, 'glass']]; topz = [wind];
    k.seams = [T.cowl[0] + 0.12, zB + 0.06, zB + 1.3]; k.handles = [zB - 0.08, zB + 1.2]; k.tailY = 1.3;
  } else {
    const short = T.deck[0] > z1 - 0.25, zC = kind === 'sedan' ? T.roofR + (T.deck[0] - T.roofR) * 0.33 : T.roofR + (T.deck[0] - T.roofR) * 0.22, zP = kind === 'sedan' ? null : T.roofR - 0.42;
    top = [...front, [T.roofR, Ht - 0.012], T.deck, ...(short ? [] : [[z1 - 0.1, T.tailH]]), [z1, T.tailH - (short ? 0.05 : 0.09)]]; radii = [0, 0.03, 0.12, 0.07, 0.2, 0.22, 0.1, 0.05, 0];
    band = [[zA, zB - 0.04, 'glass'], [zB - 0.04, zB + 0.04, 'dark'], ...(zP ? [[zB + 0.04, zP - 0.035, 'glass'], [zP - 0.035, zP + 0.035, 'dark'], [zP + 0.035, zC, 'glass']] : [[zB + 0.04, zC, 'glass']])];
    topz = [wind, [T.roofR + 0.06, T.deck[0] - 0.07, 'glass']];
    k.seams = [T.cowl[0] + 0.2, zB, d.ax[1] - k.arch + 0.08]; k.handles = [zB - 0.14, d.ax[1] - k.arch - 0.06];
  }
  top = roundLine(top, radii, 4);
  const S = bodyShell({ z0, z1, W: d.W, top, belt: [[z0, T.belt[0]], [z1, T.belt[1]]], clear: d.clear, arches: d.ax.map((z) => ({ z, r: k.arch, y: d.R })), tumble: T.tumble, crown,
    bulge: kind === 'van' ? 0.004 : 0.012, bandHi: kind === 'van' ? 0.8 : 0.86, nose: kind === 'van' ? [0.2, 0.05, 0.7] : [0.22, 0.09, 0.95], tail: kind === 'van' || kind === 'pickup' ? [0.08, 0.01, 0.4] : [0.16, 0.06, 0.6],
    lift: [0.1, kind === 'pickup' ? 0.02 : 0.1], band, topz, archSeg: detail ? 8 : 6, step: detail ? 0.36 : 0.6 });
  for (const [key, geo] of S.parts) D.P.add(key, geo, { crease: 40 });
  carFittings(D, S, k, detail);
  if (kind === 'pickup') {                              // open load bed: floor, inner walls, a tailgate line and a few things left in it
    const za = T.bed[0] + 0.1, zb = z1 - 0.1, x = S.roofX((za + zb) / 2), yf = 0.78, yt = T.bed[1] - 0.005;
    D.P.add('dark', boxGeo(x * 2, 0.02, zb - za), { p: [0, yf, (za + zb) / 2] });
    for (const s of [1, -1]) D.P.add('dark', boxGeo(0.02, yt - yf, zb - za), { p: [s * (x + 0.006), (yf + yt) / 2, (za + zb) / 2] });
    for (const z of [za - 0.006, zb + 0.006]) D.P.add('dark', boxGeo(x * 2, yt - yf, 0.02), { p: [0, (yf + yt) / 2, z] });
    D.P.add('dark', boxGeo(d.W - 0.3, 0.012, 0.012), { p: [0, 0.74, z1 + 0.004] });
    if (o.cargo !== false) { D.P.add('crate', boxGeo(0.7, 0.42, 0.55), { p: [-0.35, yf + 0.22, za + 0.45], r: [0, 0.2, 0] }); D.P.add('tarp', rbox(0.9, 0.3, 1.0, 0.08), { p: [0.3, yf + 0.16, zb - 0.75], r: [0, -0.1, 0] }); }
  }
  if (kind === 'van') {                                 // twin rear doors with small windows
    D.P.add('glass', boxGeo(0.62, 0.5, 0.012), { p: [-0.42, 1.62, z1 + 0.001] }); D.P.add('glass', boxGeo(0.62, 0.5, 0.012), { p: [0.42, 1.62, z1 + 0.001] });
    D.P.add('dark', boxGeo(0.012, 1.5, 0.012), { p: [0, 1.25, z1 + 0.002] });
    if (o.livery) { for (const s of [1, -1]) D.signs.push({ text: o.livery, style: 'shop', color: o.liveryColor || '#1d2b3a', pos: [s * (d.W / 2 + 0.006), 1.5, 0.75], facing: s > 0 ? -90 : 90, height: 0.3 }); }
  }
  D.col = [[0, T.belt[0] / 2 + 0.1, 0, d.W, T.belt[0] - 0.2, d.L], [0, (T.belt[0] + d.H) / 2, (T.cowl[0] + (kind === 'pickup' ? T.roofR : T.deck ? T.deck[0] : z1)) / 2 + 0.2, d.W - 0.2, d.H - T.belt[0], Math.max(0.5, (kind === 'pickup' ? T.roofR : T.deck ? T.deck[0] : z1) - T.cowl[0] - 0.4)]];
  wheels(D, k, detail);
  return D;
}

/** Forward-control cab with a walk-in service body. o.livery 'grid' paints the Calder Grid Response scheme. */
function truck(kind, o, detail) {
  const d = DIMS[kind], z0 = -d.L / 2, z1 = d.L / 2, zc = -1.42, zb = -1.34, D = blank(kind, d), grid = (o.livery ?? (kind === 'utility' ? 'grid' : null)) === 'grid';
  const k = { ...d, z0, z1: zc, arch: d.R + 0.09, cowl: [-3.08, 1.42], roofF: -2.5, grille: 0.26, plate: grid ? 'CGR 012' : 'PC 7310', seams: [-2.98, -1.72], handles: [-1.86] };
  const cabTop = roundLine([[z0, 0.95], [z0 + 0.07, 1.2], [z0 + 0.3, 1.31], [-3.08, 1.42], [-2.5, 2.42], [zc, 2.42]], [0, 0.03, 0.1, 0.07, 0.2, 0], 4);
  const S = bodyShell({ z0, z1: zc, W: d.W - 0.1, top: cabTop, belt: 1.42, clear: d.clear, arches: [{ z: d.ax[0], r: k.arch, y: d.R }], tumble: 0.09, crown: 0.03, bulge: 0.004, bandHi: 0.8,
    nose: [0.2, 0.04, 0.6], tail: [0.03, 0, 0.2], lift: [0.1, 0], band: [[-2.74, -1.78, 'glass']], topz: [[-3.02, -2.55, 'glass']], archSeg: detail ? 8 : 6, step: detail ? 0.36 : 0.6 });
  for (const [key, geo] of S.parts) D.P.add(key, geo, { crease: 40 });
  carFittings(D, S, { ...k, W: d.W - 0.1, noRear: true, ax: [d.ax[0], zc + k.arch + 0.02], liners: [d.ax[0]] }, detail);
  // service body
  const hw = d.W / 2, yb = 0.62, yt = d.H - 0.03, B = bodyShell({ z0: zb, z1, W: d.W, top: [[zb, yt], [z1, yt]], belt: yt - 0.07, clear: yb, arches: [{ z: d.ax[1], r: k.arch + 0.02, y: d.R }], tumble: 0, crown: 0.025, bulge: 0,
    nose: [0.05, 0, 0.1], tail: [0.05, 0, 0.1], lift: [0, 0], low: grid ? [] : [], archSeg: detail ? 8 : 6, step: 0.9 });
  for (const [key, geo] of B.parts) D.P.add(key === 'paint' ? 'body' : key, geo, { crease: 40 });
  D.P.add('dark', boxGeo(0.9, 0.3, z1 - z0 - 1.2), { p: [0, 0.58, 0.3] });                         // chassis rails
  D.P.add('dark', boxGeo(d.W - 0.7, 0.5, 1.4), { p: [0, 0.55, d.ax[1]] });                          // axle shadow
  for (const s of [1, -1]) {
    D.P.add('dark', archLiner(k.arch + 0.008, s * (hw - 0.36), s * (hw - 0.02)), { p: [0, d.R, d.ax[1]] });
    D.P.add('dark', boxGeo(0.5, 0.36, 0.9), { p: [s * (hw - 0.3), 0.6, -0.4] });                    // tank / battery box under the body
    D.P.add('dark', boxGeo(0.02, 0.4, 0.5), { p: [s * (hw - 0.3), 0.36, d.ax[1] + k.arch + 0.12] });   // mud flap
    // compartment doors along the lower body, a grab rail, and the livery band
    const doors = [zb + 0.12, zb + 1.2, zb + 2.25, d.ax[1] + k.arch + 0.14, z1 - 0.12], x = hw + 0.003, fy0 = 0.72, fy1 = 1.62;
    for (let i = 0; i < doors.length; i++) { const z = doors[i]; if (Math.abs(z - d.ax[1]) < k.arch + 0.05) continue; D.P.add('dark', boxGeo(0.01, fy1 - fy0, 0.014), { p: [s * x, (fy0 + fy1) / 2, z] }); }
    D.P.add('dark', boxGeo(0.01, 0.014, doors[2] - doors[0]), { p: [s * x, fy1, (doors[0] + doors[2]) / 2] }); D.P.add('dark', boxGeo(0.01, 0.014, doors[2] - doors[0]), { p: [s * x, fy0, (doors[0] + doors[2]) / 2] });
    for (const z of [zb + 0.66, zb + 1.72]) D.P.add('chrome', boxGeo(0.02, 0.03, 0.16), { p: [s * (x + 0.008), 1.2, z] });
    if (grid) {
      D.P.add('band', boxGeo(0.008, 0.26, z1 - zb - 0.1), { p: [s * x, 1.86, (zb + z1) / 2] }); D.P.add('band2', boxGeo(0.009, 0.06, z1 - zb - 0.1), { p: [s * x, 2.03, (zb + z1) / 2] });
      D.signs.push({ text: 'CALDER GRID RESPONSE', style: 'shop', color: '#18324d', pos: [s * (hw + 0.006), 2.4, (zb + z1) / 2 + 0.05], facing: s > 0 ? -90 : 90, height: 0.36 });
      D.signs.push({ text: 'LINE CREW   UNIT 12', style: 'shop', color: '#f4f1e6', pos: [s * (hw + 0.012), 1.86, (zb + z1) / 2 + 0.6], facing: s > 0 ? -90 : 90, height: 0.17 });
      D.signs.push({ text: '12', style: 'shop', color: '#18324d', pos: [s * (S.halfW(-2.3) + 0.012), 1.08, -2.3], facing: s > 0 ? -90 : 90, height: 0.3, width: 0.42 });
    } else if (o.livery) D.signs.push({ text: o.livery, style: 'shop', color: o.liveryColor || '#27313b', pos: [s * (hw + 0.006), 2.0, (zb + z1) / 2], facing: s > 0 ? -90 : 90, height: 0.4 });
    // rear lamp stacks
    D.P.add('lensR', boxGeo(0.12, 0.3, 0.04), { p: [s * (hw - 0.14), 1.18, z1 + 0.012] }); D.lamps.push({ id: 't', side: s, p: [s * (hw - 0.14), 1.22, z1 + 0.035], n: [0, 0, 1], w: 0.1, h: 0.16 });
    D.P.add('lensA', boxGeo(0.12, 0.12, 0.04), { p: [s * (hw - 0.14), 1.42, z1 + 0.012] }); D.lamps.push({ id: 'i', side: s, end: 1, p: [s * (hw - 0.14), 1.42, z1 + 0.035], n: [0, 0, 1], w: 0.1, h: 0.1 });
    D.P.add('lensA', boxGeo(0.14, 0.09, 0.14), { p: [s * (hw - 0.2), d.H + 0.035, z1 - 0.2] }); D.lamps.push({ id: 'b', side: s, end: 1, p: [s * (hw - 0.2), d.H + 0.06, z1 - 0.2], n: [0, 1, 0], w: 0.12, h: 0.12 });
  }
  // rear: roll-up door, chevrons, step bumper
  for (let i = 0; i < 7; i++) D.P.add('dark', boxGeo(d.W - 0.5, 0.01, 0.01), { p: [0, 1.08 + i * 0.24, z1 + 0.003] });
  for (const s of [1, -1]) D.P.add('dark', boxGeo(0.012, 1.74, 0.012), { p: [s * (hw - 0.25), 1.86, z1 + 0.003] });
  D.P.add(grid ? 'hazard' : 'dark', boxGeo(d.W - 0.04, 0.3, 0.012), { p: [0, 0.82, z1 + 0.004] });
  D.P.add('dark', rbox(d.W, 0.12, 0.3, 0.03), { p: [0, 0.52, z1 + 0.1] });
  D.signs.push({ text: k.plate, style: 'plate', pos: [0, 0.97, z1 + 0.012], facing: 180, height: 0.11, width: 0.42 });
  if (grid) D.signs.push({ text: 'CALDER GRID RESPONSE', style: 'shop', color: '#18324d', pos: [0, 2.72, z1 + 0.008], facing: 180, height: 0.15 });
  // cab roof light bar, body roof ladder rack
  D.P.add('dark', boxGeo(1.3, 0.05, 0.26), { p: [0, 2.475, -2.0] });
  for (const s of [1, -1]) { D.P.add('lensA', rbox(0.5, 0.1, 0.22, 0.03), { p: [s * 0.36, 2.55, -2.0] }); D.lamps.push({ id: 'b', side: s, end: -1, p: [s * 0.36, 2.6, -2.0], n: [0, 1, 0], w: 0.4, h: 0.16 }); }
  if (detail && grid) {
    const ry = d.H + 0.16;
    for (const z of [zb + 0.5, zb + 2.3, z1 - 0.9]) { D.P.add('dark', boxGeo(1.5, 0.035, 0.035), { p: [-0.3, ry, z] }); for (const x of [-1.03, 0.43]) D.P.add('dark', boxGeo(0.035, 0.16, 0.035), { p: [x, ry - 0.08, z] }); }
    for (const x of [-0.75, -0.33]) D.P.add('ladder', boxGeo(0.04, 0.07, 4.2), { p: [x, ry + 0.055, zb + 2.5] });
    for (let i = 0; i < 12; i++) D.P.add('ladder', boxGeo(0.4, 0.028, 0.035), { p: [-0.54, ry + 0.055, zb + 0.6 + i * 0.35] });
    D.P.add('cone', cyl(0.035, 0.13, 0.5, 8), { p: [0.6, d.H + 0.25, z1 - 0.5] }); D.P.add('cone', boxGeo(0.34, 0.03, 0.34), { p: [0.6, d.H + 0.015, z1 - 0.5] });
  }
  D.col = [[0, 0.8, (z0 + zc) / 2, d.W - 0.1, 1.3, zc - z0], [0, 1.95, (-3.0 + zc) / 2, d.W - 0.3, 1.0, zc + 3.0], [0, (yb + d.H) / 2 - 0.05, (zb + z1) / 2, d.W, d.H - yb + 0.1, z1 - zb]];
  wheels(D, { ...d }, detail);
  D.dims.steerAxle = d.ax[0];
  return D;
}

/** City bus body: the Port Calder Transit evacuation shuttle (8.2 m) and the full-length bus the kit parks (11.6 m). */
function bus(kind, o, detail) {
  const d = DIMS[kind], z0 = -d.L / 2, z1 = d.L / 2, D = blank(kind, d), crown = 0.04, Ht = d.H - crown, hw = d.W / 2, belt = 1.22, k = { ...d, z0, z1, arch: d.R + 0.09 };
  const top = roundLine([[z0, 2.45], [z0 + 0.1, 2.84], [z0 + 0.5, Ht], [z1 - 0.34, Ht], [z1 - 0.07, 2.9], [z1, 2.62]], [0, 0.05, 0.2, 0.16, 0.05, 0], 4);
  const band = [], wa = z0 + 0.62, wb = z1 - 0.7, n = Math.max(3, Math.round((wb - wa) / 1.45)), bay = (wb - wa) / n;
  for (let i = 0; i < n; i++) { const a = wa + i * bay; band.push([a + 0.05, a + bay - 0.05, 'glass']); band.push([a + bay - 0.05, a + bay + 0.05, 'dark']); }
  band.push([wa - 0.07, wa + 0.05, 'dark']);
  const S = bodyShell({ z0, z1, W: d.W, top, belt, clear: d.clear, arches: d.ax.map((z) => ({ z, r: k.arch, y: d.R })), tumble: 0.035, crown, bulge: 0, bandLo: 0.03, bandHi: 0.56,
    nose: [0.3, 0, 0.5], tail: [0.2, 0, 0.5], lift: [0.06, 0.06], band, low: [[z0, z1, 'skirt']], capA: 'dark', archSeg: detail ? 8 : 6, step: 0.8 });
  for (const [key, geo] of S.parts) D.P.add(key, geo, { crease: 40 });
  underbody(D, k, S);
  // front mask: screen, painted lower panel, bumper, lamps, destination display
  const fw = S.halfW(z0);
  D.P.add('glass', rbox(fw * 2 - 0.1, 1.22, 0.03, 0.01), { p: [0, 1.88, z0 - 0.004] });
  D.P.add('skirt', rbox(fw * 2 + 0.02, 0.72, 0.03, 0.01), { p: [0, 0.86, z0 - 0.006] });
  D.P.add('dark', rbox(fw * 2 + 0.3, 0.2, 0.16, 0.04), { p: [0, 0.44, z0 + 0.03] });
  D.signs.push({ text: o.dest || 'EVACUATION SHUTTLE', style: 'led', pos: [0, 2.66, z0 - 0.024], facing: 0, height: 0.24, width: Math.min(1.9, fw * 2 - 0.2), zone: null });
  D.signs.push({ text: o.plate || 'PCT 208', style: 'plate', pos: [0, 0.62, z0 - 0.024], facing: 0, height: 0.11, width: 0.42 });
  D.signs.push({ text: o.plate || 'PCT 208', style: 'plate', pos: [0, 0.72, z1 + 0.006], facing: 180, height: 0.11, width: 0.42 });
  pair((s) => {
    D.P.add('lensW', rbox(0.3, 0.14, 0.05, 0.02), { p: [s * (fw - 0.2), 0.86, z0 - 0.022] }); D.lamps.push({ id: 'h', side: s, p: [s * (fw - 0.2), 0.86, z0 - 0.05], n: [0, 0, -1], w: 0.24, h: 0.1 });
    D.P.add('lensA', boxGeo(0.1, 0.1, 0.05), { p: [s * (fw + 0.02), 0.86, z0 + 0.02], r: [0, s * -0.6, 0] }); D.lamps.push({ id: 'i', side: s, end: -1, p: [s * (fw + 0.05), 0.86, z0 + 0.0], n: [s * 0.6, 0, -0.8], w: 0.08, h: 0.08 });
    D.P.add('lensR', boxGeo(0.14, 0.34, 0.04), { p: [s * (hw - 0.3), 1.3, z1 + 0.006] }); D.lamps.push({ id: 't', side: s, p: [s * (hw - 0.3), 1.34, z1 + 0.03], n: [0, 0, 1], w: 0.12, h: 0.18 });
    D.P.add('lensA', boxGeo(0.14, 0.12, 0.04), { p: [s * (hw - 0.3), 1.58, z1 + 0.006] }); D.lamps.push({ id: 'i', side: s, end: 1, p: [s * (hw - 0.3), 1.58, z1 + 0.03], n: [0, 0, 1], w: 0.12, h: 0.1 });
    D.P.add('dark', boxGeo(0.05, 0.3, 0.14), { p: [s * (fw + 0.2), 2.2, z0 + 0.16] }); D.P.add('dark', boxGeo(0.2, 0.03, 0.03), { p: [s * (fw + 0.1), 2.33, z0 + 0.16] });    // mirrors on arms
    D.signs.push({ text: 'PORT CALDER TRANSIT', style: 'shop', color: '#f2efe4', pos: [s * (hw + 0.006), 0.92, 0.25], facing: s > 0 ? -90 : 90, height: 0.2 });
    D.signs.push({ text: o.route || 'EVAC', style: 'led', pos: [s * (hw - 0.05), 2.42, z0 + 1.6 + (s < 0 ? 0.6 : 1.4)], facing: s > 0 ? -90 : 90, height: 0.2, width: 0.8, zone: null });
  });
  // doors on the kerb side (right), rear window and engine grille, roof pods
  const door = (za) => { D.P.add('glass', boxGeo(0.02, 1.86, 1.06), { p: [hw + 0.004, 1.36, za + 0.55] }); for (const z of [za, za + 0.55, za + 1.1]) D.P.add('dark', boxGeo(0.026, 1.9, 0.05), { p: [hw + 0.006, 1.36, z] }); D.P.add('dark', boxGeo(0.026, 0.05, 1.14), { p: [hw + 0.006, 0.42, za + 0.55] }); };
  door(z0 + 0.72); if (d.L > 10) door(-0.4);
  D.P.add('glass', rbox(d.W - 0.7, 0.8, 0.02, 0.01), { p: [0, 2.12, z1 + 0.002] });
  for (let i = 0; i < 5; i++) D.P.add('dark', boxGeo(1.3, 0.035, 0.012), { p: [0, 0.98 + i * 0.07, z1 + 0.004] });
  D.P.add('dark', rbox(d.W + 0.04, 0.2, 0.14, 0.04), { p: [0, 0.44, z1 - 0.03] });
  D.P.add('paint', rbox(1.5, 0.2, 1.9, 0.05), { p: [0, d.H + 0.07, z1 - 1.6] }); D.P.add('paint', rbox(1.1, 0.14, 1.0, 0.04), { p: [0, d.H + 0.04, z0 + 1.6] });
  D.col = [[0, 1.6, 0, d.W, 2.9, d.L]];
  wheels(D, k, detail);
  return D;
}

function blank(kind, d) { return { kind, P: new Parts(), wheels: [], lamps: [], signs: [], col: [], dims: { L: d.L, W: d.W, H: d.H, R: d.R, axles: d.ax.slice(), wheelbase: d.ax[1] - d.ax[0] } }; }

/**
 * Design a vehicle. @param {string} kind sedan | hatchback | suv | pickup | van | truck | utility | bus | shuttle
 * @param {{ detail?: 0|1, livery?: string, cargo?: boolean, dest?: string }} [o]
 * @returns {{ kind, P: Parts, wheels: object[], lamps: object[], signs: object[], col: number[][], dims: object }}
 */
export function design(kind, o = {}) {
  const detail = o.detail ?? 1;
  if (kind === 'truck' || kind === 'utility') return truck(kind, o, detail);
  if (kind === 'bus' || kind === 'shuttle') return bus(kind, o, detail);
  return car(DIMS[kind] ? kind : 'sedan', o, detail);
}
