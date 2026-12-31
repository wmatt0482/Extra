// Kessler Parking: the vehicle entry on Kessler Street (barriers, ticket island, height bar), the attendant's booth
// with its data log, and the signs on the street faces.
import { X0, X1, Z0, Z1, T, SLAB, F2F, Y, ROOF, BOOTH, PANEL, STEEL, GALV, PAINT_WHITE, PAINT_YELLOW, arrow, hatch } from './layout.js';
import { chair, desk, locker, machine } from './fittings.js';

const y = Y[0], CREAM = { name: 'metal_painted', color: '#d8d4c4', roughness: 0.6 };

/** Barrier post with the pivot at 0.98 m. side: +1 the arm crosses towards +z, -1 towards -z. */
function barrier(kit, x, side, broken) {
  const C = kit.core, F = kit.F, z0 = side * 0.12, yb = y + 0.12, arm = kit.mat({ name: 'plastic', color: '#e4e2da', roughness: 0.5 }), red = kit.mat({ name: 'plastic', color: '#a92a1d', roughness: 0.5 }), yp = yb + 0.9;
  C.box(kit.mat({ name: 'metal_painted', color: '#b8921f', roughness: 0.5 }), x, yb + 0.5, 0, 0.34, 1.0, 0.36, 0, F.NOBOTTOM); C.box(kit.mat(STEEL), x, yb + 1.02, 0, 0.38, 0.05, 0.4, 0, F.ALL); C.colBox(x, yb + 0.5, 0, 0.34, 1.05, 0.36, 0, 'metal');
  C.cyl(kit.mat('chrome'), [x - 0.21, yp, z0], [x + 0.21, yp, z0], 0.05, 0.05, { segs: 8 });
  // banded boom from a to b
  const boom = (a, b, n) => { for (let i = 0; i < n; i++) { const p = (t) => a.map((v, j) => v + (b[j] - v) * t); kit._strut(i % 2 ? red : arm, p(i / n), p((i + 1) / n), 0.05, 0.1, i === 0 || i === n - 1); } };
  if (broken) {
    boom([x, yp, z0], [x, yp - 0.03, z0 + side * 0.62], 2);
    boom([x - 0.9, y + 0.06, side * 1.2], [x + 0.5, y + 0.06, side * 2.7], 5); boom([x + 1.5, y + 0.06, side * 3.0], [x + 1.9, y + 0.06, side * 2.5], 2);
    for (const [dx, dz] of [[0.3, 0.9], [-0.2, 1.05], [0.7, 1.5], [0.2, 1.9]]) C.box(arm, x + dx, y + 0.012, side * dz, 0.09, 0.02, 0.05, dx * 9, F.NOBOTTOM);
  } else { boom([x, yp, z0], [x, yp + 1.42, z0 + side * 0.12], 4); boom([x, yp + 1.42, z0 + side * 0.12], [x, yp + 1.36, z0 + side * 1.55], 4); }
}

function island(kit) {
  const C = kit.core, F = kit.F;
  C.box(kit.mat('concrete'), 11.4, y + 0.06, 0, 4.2, 0.12, 0.62, 0, F.NOBOTTOM); C.colBox(11.4, y + 0.06, 0, 4.2, 0.12, 0.62, 0, 'concrete');
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) C.box(kit.mat({ name: 'metal_painted', color: i % 2 ? '#c9a227' : '#1c1d1f', roughness: 0.7 }), 9.6 + i * 0.6, y + 0.06, s * 0.311, 0.6, 0.12, 0.004, 0, s > 0 ? F.PZ : F.NZ);
  barrier(kit, 11.9, 1, false); barrier(kit, 10.9, -1, true);
  machine(kit, [10.3, y + 0.12, 0.05], 's', { tall: false, title: 'ENTRY' }); machine(kit, [12.8, y + 0.12, -0.05], 'n', { tall: false, title: 'EXIT' });
  kit.prop('bollard', { pos: [9.5, y + 0.12, 0] });
  // height bar on chains, guards on the gate columns
  for (const s of [-1, 1]) { const zz = s * 1.75; for (let i = 0; i < 6; i++) C.cyl(kit.mat({ name: 'plastic', color: i % 2 ? '#1c1d1f' : '#d3a91d', roughness: 0.5 }), [8.98, y + 2.32, zz - 1.35 + i * 0.45], [8.98, y + 2.32, zz - 0.9 + i * 0.45], 0.06, 0.06, { segs: 8, caps: i === 0 ? 1 : i === 5 ? 2 : 0 }); for (const e of [-1.1, 1.1]) C.box(kit.mat(STEEL), 8.98, y + 2.52, zz + e, 0.015, 0.34, 0.015, 0, F.SIDES); }
  kit.sign({ text: 'CLEARANCE 2.1 m', pos: [8.9, y + 2.32, 1.75], facing: 'w', style: 'warning', height: 0.2, width: 1.5 }); kit.sign({ text: 'NO ENTRY', pos: [8.9, y + 2.32, -1.75], facing: 'w', style: 'danger', height: 0.2, width: 1.1 });
  for (const s of [-1, 1]) C.box(kit.mat('hazard_stripes'), 9.5, y + 0.6, s * 3.75, 0.53, 1.2, 0.53, 0, F.SIDES, 0.5);
  arrow(kit, 15.6, 1.8, y, -90, 2.6, PAINT_YELLOW); kit.roadLine({ from: [13.8, 0], to: [20.6, 0], width: 0.12, color: PAINT_YELLOW, y, dash: [1, 0.7] });
  kit.sign({ text: 'STOP', pos: [14.6, y + 0.002, -1.8], facing: 'e', flat: true, style: 'stencil', height: 0.9, width: 2.2, color: PAINT_WHITE });
  machine(kit, [9.75, y, 9.9], 'e'); machine(kit, [9.75, y, 10.75], 'e'); hatch(kit, [9.3, 8.85, 14.4, 11.2], y, { step: 0.8, color: PAINT_WHITE });
  kit.sign({ text: 'PAY BEFORE\nYOU RETURN TO\nYOUR CAR', pos: [9.27, y + 0.98 + 1.5, 10.32], facing: 'e', style: 'info', height: 0.5, width: 1.2, backing: true });
  kit.light({ kind: 'wall', pos: [13.95, y + 2.5, 11.2], facing: 'n', zone: 'garage', fixture: false, color: 0xffc27a, intensity: 12, range: 7 });
}

function booth(kit) {
  const C = kit.core, F = kit.F, [x0, z0, x1, z1] = BOOTH, H = F2F - SLAB, t = 0.16, L = y, DARK = kit.mat({ name: 'plastic', color: '#17191c', roughness: 0.5 }), scr = kit.mat('screen');
  const W = { y0: L, height: H, ends: true, top: false, mat: CREAM, matBack: 'plaster_worn', thick: t };
  kit.wall({ ...W, thick: T, mat: PANEL, from: [x0 + T / 2, z1], to: [x0 + T / 2, z0], openings: [{ at: 2.2, width: 2.0, height: 1.15, sill: 1.0, type: 'window' }] });
  kit.wall({ ...W, from: [x0 + T, z0 + t / 2], to: [x1, z0 + t / 2], openings: [{ at: 1.85, width: 2.4, height: 1.15, sill: 1.0, type: 'window' }] });
  kit.wall({ ...W, from: [x1 - t / 2, z0 + t], to: [x1 - t / 2, z1 - t], openings: [{ at: 1.1, width: 1.2, height: 1.15, sill: 1.0, type: 'window' }, { at: 3.1, width: 0.9, height: 2.1, type: 'door' }] });
  kit.wall({ ...W, from: [x1, z1 - t / 2], to: [x0 + T, z1 - t / 2] });
  kit.slab({ rect: [x0 + T, z0 + t, x1 - t, z1 - t], y: L + 0.012, thick: 0.012, mat: 'tiles_floor', faces: F.PY, collide: false, map: false });
  kit.slab({ rect: [x0 + T, z0 + t, x1 - t, z1 - t], y: L + 2.6, thick: 0.05, mat: 'ceiling_tiles', faces: F.NY, collide: false, map: false });
  kit.door({ id: 'garage.booth', pos: [x1 - t / 2, L, z0 + t + 3.1], facing: 'e', width: 0.9, height: 2.1, type: 'swing', look: 'steel' });
  C.box(kit.mat({ name: 'metal_painted', color: '#b8651f', roughness: 0.6 }), x1 + 0.003, L + 0.55, z0 + 0.95, 0.006, 0.3, 1.9, 0, F.PX); C.box(kit.mat({ name: 'metal_painted', color: '#b8651f', roughness: 0.6 }), 11.35, L + 0.55, z0 - 0.003, 4.2, 0.3, 0.006, 0, F.NZ);
  kit.sign({ text: 'ATTENDANT', pos: [x1 + 0.01, L + 2.34, z0 + 3.26], facing: 'e', style: 'plate', height: 0.16 }); kit.sign({ text: 'ATTENDANT  ·  LOST TICKETS', pos: [11.1, L + 2.36, z0 - 0.01], facing: 'n', style: 'info', height: 0.24, width: 2.3 });
  // desk under the window: monitors, radio, logbook
  desk(kit, [10.95, L, 4.72], 0); chair(kit, [11.2, L, 5.6], 14, '#2b2e33'); const yd = L + 0.8;
  for (const [x, r] of [[10.35, 14], [11.02, 0]]) kit.at({ pos: [x, yd, 4.44], rotY: 180 + r }, () => { C.box(DARK, 0, 0.27, 0, 0.56, 0.36, 0.05, 0, F.ALL); C.box(scr, 0, 0.27, -0.027, 0.52, 0.32, 0.004, 0, F.NZ); C.box(DARK, 0, 0.05, 0.02, 0.06, 0.1, 0.05, 0, F.ALL); C.box(DARK, 0, 0.008, 0.02, 0.24, 0.016, 0.18, 0, F.ALL); });
  C.box(DARK, 10.7, yd + 0.012, 4.88, 0.44, 0.024, 0.15, 0.1, F.ALL); C.cyl(kit.mat({ name: 'plastic', color: '#c9c1aa' }), [11.62, yd, 4.62], [11.62, yd + 0.1, 4.62], 0.036, 0.042, { segs: 10, caps: 1 });
  kit.at({ pos: [11.72, yd, 4.98], rotY: 200 }, () => { C.box(kit.mat({ name: 'metal_painted', color: '#3a4a3c' }), 0, 0.09, 0, 0.26, 0.18, 0.12, 0, F.ALL); C.cyl(DARK, [0.1, 0.18, 0.02], [0.13, 0.48, 0.04], 0.006, 0.004, { segs: 4 }); C.color(0xff9a3c); C.box(C.own.emissive('always'), -0.05, 0.12, -0.061, 0.08, 0.03, 0.004, 0, F.NZ); C.color(null); });
  // camping lantern on the desk: the booth is the one warm window on Kessler while the block is dark
  C.cyl(DARK, [10.06, yd, 4.9], [10.06, yd + 0.05, 4.9], 0.075, 0.075, { segs: 10 }); C.color(0xffd49a); C.cyl(C.own.emissive('always'), [10.06, yd + 0.05, 4.9], [10.06, yd + 0.19, 4.9], 0.055, 0.055, { segs: 10, caps: 0 }); C.color(null); C.cyl(DARK, [10.06, yd + 0.19, 4.9], [10.06, yd + 0.23, 4.9], 0.07, 0.04, { segs: 10 });
  kit.light({ kind: 'interior', pos: [10.1, yd + 0.36, 5.0], always: true, fixture: false, color: 0xffc585, intensity: 15, range: 7, glow: 0.5, pool: false, flicker: 'steady', priority: 2 });
  kit.light({ kind: 'interior', pos: [11.3, L + 2.53, 6.4], zone: 'garage', color: 0xe8fff0, intensity: 16, range: 6 });
  kit.log({ id: 'garage.log.attendant', pos: [11.36, yd, 5.02], facing: 12, title: 'Attendant\'s log, Kessler Parking',
    text: '5:52 PM. All the lights out. The barriers froze half way, so I cranked the entry arm up by hand and told everybody to leave the cars and walk. Most of them did. One van did not, which is why the exit arm is in four pieces.\n\n18:35. A floor machine on Level 3 is polishing the same bay over and over. I asked it to stop. It thanked me for my patience.\n\n19:10. Somebody on Level 2 has left their headlights on. It is a silly thing to worry about tonight, but I went round every bench on Harbor Street asking whose it was.\n\n20:05. Walked the last family down the stairs. If your car is still here, there is no charge today. Nadia, booth.' });
  // back wall: key cabinet, board, clock stopped at the minute the grid went down
  locker(kit, [9.75, L, 8.06], 0); C.box(kit.mat({ name: 'metal_painted', color: '#6d7672', roughness: 0.6 }), 12.7, L + 0.42, 8.02, 0.8, 0.84, 0.55, 0, F.NOBOTTOM); for (const yy of [0.2, 0.47, 0.72]) { C.box(kit.mat(STEEL), 12.7, L + yy - 0.12, 7.742, 0.76, 0.012, 0.006, 0, F.NZ); C.box(kit.mat('chrome'), 12.7, L + yy, 7.735, 0.16, 0.02, 0.02, 0, F.ALL); } C.colBox(12.7, L + 0.42, 8.02, 0.8, 0.84, 0.55, 0, 'metal');
  C.box(kit.mat(STEEL), 11.1, L + 1.5, 8.3, 0.9, 0.7, 0.08, 0, F.ALL); C.flags({ detail: true }, () => { for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) if ((r * 7 + c) % 4) C.box(kit.mat('chrome'), 10.76 + c * 0.113, L + 1.71 - r * 0.21, 8.25, 0.025, 0.075, 0.012, 0, F.ALL); });
  kit.sign({ text: 'LEVEL 2\nLIGHTS LEFT ON\nWHOSE IS IT?', pos: [x1 - t - 0.004, L + 1.55, 6.35], facing: 'w', style: 'info', bg: '#ece9df', color: '#23405e', height: 0.42, width: 0.62 });
  kit.at({ pos: [12.2, L + 2.12, 8.33], rotY: 0 }, () => { C.cyl(DARK, [0, 0, 0], [0, 0, -0.05], 0.19, 0.19, { segs: 20 }); C.cyl(kit.mat({ name: 'plastic', color: '#e9e6da' }), [0, 0, -0.05], [0, 0, -0.054], 0.165, 0.165, { segs: 20, caps: 2 }); const hand = (a, l, w) => { const s = Math.sin(a), c = Math.cos(a); kit._strut(DARK, [0, 0, -0.058], [-s * l, c * l, -0.058], w, 0.004, true); }; hand(((17 + 52 / 60) / 12) * Math.PI * 2, 0.085, 0.014); hand((52 / 60) * Math.PI * 2, 0.135, 0.01); });
  kit.pickup('medkit', { id: 'garage.medkit.booth', pos: [12.7, L + 0.86, 7.95] });
  kit.zone('garage.booth', BOOTH, { label: 'Attendant\'s Booth', ambience: 'interior', y0: 0, y1: L + H, mapLabel: false });
}

/** Lettering and weather on the four street faces. */
function faces(kit) {
  const C = kit.core, F = kit.F;
  kit.sign({ text: 'KESSLER PARKING', pos: [X0 - 0.02, Y[1] + 0.32, 0], facing: 'w', style: 'neon', color: '#ffc05a', height: 1.15, width: 9.2, light: false });
  for (const zz of [-3, 3]) kit.light({ kind: 'sign', pos: [X0 - 0.9, Y[1] - 0.2, zz], zone: 'garage', color: 0xffb648, fixture: false, intensity: 26, range: 10, pool: 3 });
  kit.sign({ text: 'IN', pos: [X0 - 0.02, y + 2.86, 1.75], facing: 'w', style: 'plate', bg: '#1f5c3a', height: 0.34, width: 0.9 }); kit.sign({ text: 'OUT', pos: [X0 - 0.02, y + 2.86, -1.75], facing: 'w', style: 'plate', bg: '#8f1f18', height: 0.34, width: 0.9 });
  kit.sign({ text: 'SPACES  000', pos: [X0 - 0.03, y + 1.9, 9.6], facing: 'w', style: 'led', height: 0.42, width: 1.9, zone: 'garage', color: '#ff7a2a', backing: true }); for (const zz of [8.9, 10.3]) C.box(kit.mat(STEEL), X0 - 0.05, y + 1.4, zz, 0.05, 0.7, 0.05, 0, F.ALL);
  // blade sign over the entry
  C.box(kit.mat(STEEL), X0 - 0.62, Y[2] + 0.5, 6.0, 1.15, 2.3, 0.2, 0, F.ALL); for (const yy of [-0.4, 1.4]) C.box(kit.mat(STEEL), X0 - 0.02, Y[2] + yy, 6.0, 0.12, 0.1, 0.1, 0, F.ALL);
  for (const f of ['n', 's']) kit.sign({ text: 'P', pos: [X0 - 0.62, Y[2] + 0.62, 6.0 + (f === 's' ? 0.105 : -0.105)], facing: f, style: 'neon', color: '#7fd4ff', height: 1.7, width: 1.05, light: f === 'n' ? undefined : false });
  kit.sign({ text: 'KESSLER PARKING  ·  400 SPACES', pos: [24, Y[3] + 0.3, Z1 + 0.012], facing: 's', style: 'stencil', height: 0.9, color: '#cfc9b8' }); kit.sign({ text: 'KESSLER PARKING', pos: [31, Y[3] + 0.3, Z0 - 0.012], facing: 'n', style: 'stencil', height: 0.95, color: '#cfc9b8' });
  const r = kit.rng('garage-faces');
  for (let k = 1; k <= 3; k++) {
    const yy = Y[k] + 0.2; for (const x of [13, 22, 29, 38, 47]) { if (r() < 0.75) kit.decal('leak', { pos: [x + r() * 3, yy, Z0 - 0.002], normal: [0, 0, -1], size: [1.6 + r(), 1.5], opacity: 0.7 }); if (x < 40 && r() < 0.75) kit.decal('leak', { pos: [x + r() * 2, yy, Z1 + 0.002], normal: [0, 0, 1], size: [1.6 + r(), 1.5], opacity: 0.7 }); }
    for (const z of [-26, -14, 13, 23]) { if (r() < 0.8) kit.decal('leak', { pos: [X0 - 0.002, yy, z + r() * 2], normal: [-1, 0, 0], size: [1.5 + r(), 1.5], opacity: 0.7 }); if (r() < 0.8 && z < 20) kit.decal('leak', { pos: [X1 + 0.002, yy, z + r() * 2], normal: [1, 0, 0], size: [1.5 + r(), 1.5], opacity: 0.7 }); }
  }
  for (const z of [-24, -12, 14, 25]) kit.decal('grime', { pos: [X0 - 0.002, y + 0.5, z], normal: [-1, 0, 0], size: [4, 1.0], opacity: 0.6 }); for (const x of [14, 26, 37]) kit.decal('grime', { pos: [x, y + 0.5, Z1 + 0.002], normal: [0, 0, 1], size: [4, 1.0], opacity: 0.6 });
  // coping rail on the open sides of the upper decks: slim steel over the concrete
  for (let k = 1; k <= 3; k++) { const h = Y[k] + 1.1, g = kit.mat(GALV), rail = (a, b) => C.box(g, (a[0] + b[0]) / 2, h + 0.02, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) + 0.3, 0.04, Math.abs(b[1] - a[1]) + 0.3, 0, F.ALL); rail([X0 + T / 2, Z0 + T / 2], [X1 - T / 2, Z0 + T / 2]); rail([X0 + T / 2, Z0 + 0.5], [X0 + T / 2, Z1 - 0.5]); rail([X0 + T / 2, Z1 - T / 2], [41.8, Z1 - T / 2]); if (k < 3) rail([X1 - T / 2, Z0 + 0.5], [X1 - T / 2, 24.3]); else { rail([X1 - T / 2, Z0 + 0.5], [X1 - T / 2, 11.0]); rail([X1 - T / 2, 13.0], [X1 - T / 2, 24.3]); } }
}

export function buildEntry(kit) { island(kit); booth(kit); faces(kit); }
/** Height the roof lettering sits at, for tests. */
export const SIGN_Y = ROOF + 0.3;
