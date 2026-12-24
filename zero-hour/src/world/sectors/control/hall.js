// Helix Control, the core hall: a round pit 34 m across. A ring catwalk at street level looks into it, two curved
// stairs run down the inside of the ring to the floor, and the Helix core hangs from the roof over the docking plate
// where the guardian stands. Three pylons, six cover blocks, the master console under its board on the east side.
// Everything is laid out in polar frames: theta runs clockwise from north, local -Z points outward.
import * as THREE from 'three';
import { L, B, F1, CX, CZ, R, DRUM_T, DRUM_TOP, NSEG, DA, RING_IN, ZA, MAT, RED, AMBER, WARM, OFF, ring, segStart, yawOut, glow, consoleDesk, cabinet, screen } from './shared.js';
import { makeDisplay, drawCoreBoard } from './displays.js';

const DEG = Math.PI / 180, TOP_IN = DRUM_TOP - 0.3, K = 1 / Math.cos(DA / 2);
const RO = R * K;                                            // radius of the corners where the flat wall panels meet
const S_IN = 11.2, S_OUT = 13.3, S_MID = (S_IN + S_OUT) / 2, STEPS = 29, S_DA = 0.28 / S_MID;
/** The two stairs: angle of the top edge (degrees) and the direction they run down in. */
export const STAIRS = [{ top: 316, dir: 1 }, { top: 224, dir: -1 }];
const LAND = 8;                                              // width of a stair landing, degrees
export const PYLONS = [40, 140, 250], PYLON_R = 10.9, COVER = [0, 60, 120, 180, 240, 300], COVER_R = 7.4, CONSOLE_R = 11.9;
/** Runtime handles the state module drives. */
export const hall = { pylons: [], board: null, steps: [] };

const rad = (d) => d * DEG;
/** Build inside a frame at (theta, r) whose -Z points outward. y is the level of the local origin. */
const polar = (kit, theta, r, y, fn) => kit.at({ pos: ring(theta, r, y), rotY: yawOut(theta) }, fn);

export function buildHall(kit, G) {
  shell(kit);
  floor(kit);
  deck(kit);
  for (const s of STAIRS) stair(kit, rad(s.top), s.dir);
  ceiling(kit);
  gallery(kit);
  under(kit);
  hall.pylons.length = 0;
  for (const t of PYLONS) pylon(kit, rad(t));
  for (const t of COVER) coverBlock(kit, rad(t));
  masterConsole(kit);
  lights(kit);
  points(kit);
  kit.zone('control.core', [CX - R - 0.1, CZ - R - 0.1, CX + R + 0.1, CZ + R + 0.1], { ambience: 'hall', label: 'Core Hall', y0: B - 0.6, y1: DRUM_TOP });
  void G;
}

// ---- small polar builders ------------------------------------------------------------------------------------------
/** One segment of a flat ring between angles a0 and a1. up: which side is seen. */
function flat(c, mr, a0, a1, r0, r1, y, up = true, opts) {
  const A = ring(a0, r0, y), P = ring(a1, r0, y), C = ring(a1, r1, y), D = ring(a0, r1, y);
  if (r0 < 0.01) { c.poly(mr, up ? [A, C, D] : [A, D, C], opts); return; }
  if (up) c.poly(mr, [A, P, C, D], opts); else c.poly(mr, [D, C, P, A], opts);
}
/** One segment of an upright band at radius r. inward: seen from the core. */
function band(c, mr, a0, a1, r, y0, y1, inward = true, opts) {
  const A = ring(a0, r, y0), P = ring(a1, r, y0), C = ring(a1, r, y1), D = ring(a0, r, y1);
  if (inward) c.quad(mr, A, P, C, D, opts); else c.quad(mr, P, A, D, C, opts);
}
/** A closed line of light around the hall at radius r. */
const lightRing = (kit, zone, hex, r, y0, y1, skip) => glow(kit, zone, hex, (em) => { for (let i = 0; i < NSEG; i++) if (!skip || !skip(i)) band(kit.core, em, segStart(i), segStart(i + 1), r, y0, y1); });
const isWest = (i, n) => Math.abs(i - 24) <= n;

// ---- the drum --------------------------------------------------------------------------------------------------------
function shell(kit) {
  const c = kit.core, F = kit.F, low = c.mat(MAT.panel), high = c.mat(MAT.panel), shade = c.mat(MAT.shade), dark = c.mat(MAT.dark), out = c.mat(MAT.white);
  const w = 2 * (R + DRUM_T) * Math.tan(DA / 2), seg = (i, mr, y0, y1, faces = F.PZ) => polar(kit, i * DA, R + DRUM_T / 2, 0, () => { c.box(mr, 0, (y0 + y1) / 2, 0, w, y1 - y0, DRUM_T, 0, faces); c.colBox(0, (y0 + y1) / 2, 0, w, y1 - y0, DRUM_T, 0, 'concrete'); });
  const G0 = F1 + 0.3, G1 = F1 + 2.9, DOOR = L + 3.5;        // the observation glazing and the core door opening
  for (let i = 0; i < NSEG; i++) {
    seg(i, low, B, B + 1.1); seg(i, i % 4 === 2 ? shade : low, B + 1.1, L - 0.3);
    if (isWest(i, 1)) {
      if (i === 24) seg(i, high, DOOR, G0, F.PZ | F.NY); else seg(i, high, L - 0.3, G0, F.PZ | F.PY);
      if (i === 24) polar(kit, i * DA, R + DRUM_T / 2, 0, () => c.box(high, 0, G0 - 0.01, 0, w, 0.02, DRUM_T, 0, F.PY));
      seg(i, high, G1, TOP_IN, F.PZ | F.NY);
      polar(kit, i * DA, R + 0.18, 0, () => {
        const gl = c.mat({ name: 'glass', opacity: 0.1 }), h = w / 2 - 0.05;      // clear enough to see Dr. Venn from the floor of the hall
        c.quad(gl, [-h, G0, 0], [h, G0, 0], [h, G1, 0], [-h, G1, 0], { double: true }); c.colBox(0, (G0 + G1) / 2, 0, w, G1 - G0, 0.1, 0, 'glass');
        for (const x of [-h, h]) c.box(dark, x, (G0 + G1) / 2, 0, 0.12, G1 - G0, 0.2, 0, F.ALL);
        c.box(dark, 0, G0 + 0.04, 0, w, 0.08, 0.24, 0, F.ALL); c.box(dark, 0, G1 - 0.04, 0, w, 0.08, 0.24, 0, F.ALL);
      });
    } else seg(i, high, L - 0.3, TOP_IN);
    // the outside, where the drum stands above the roofs
    const a0 = segStart(i), a1 = a0 + DA; band(c, out, a0, a1, (R + DRUM_T) * K, 9.4, DRUM_TOP, false);
    // a dark skirting and a service rail at both levels
    band(c, dark, a0, a1, RO - 0.03, B, B + 0.22);
    if (!isWest(i, 0)) band(c, dark, a0, a1, RO - 0.03, L, L + 0.22);
    band(c, shade, a0, a1, RO - 0.04, 9.0, 9.7);
    // fins on every joint: the ribs that give the hall its height
    if (!(i === 23 || i === 24)) polar(kit, segStart(i + 1), RO - 0.3, 0, () => {
      c.box(shade, 0, (L + TOP_IN) / 2, 0, 0.2, TOP_IN - L, 0.6, 0, F.PZ | F.PX | F.NX); c.colBox(0, 2, 0.02, 0.2, 4, 0.6, 0, 'metal');
    }); else polar(kit, segStart(i + 1), RO - 0.3, 0, () => c.box(shade, 0, (8.0 + TOP_IN) / 2, 0, 0.2, TOP_IN - 8.0, 0.6, 0, F.PZ | F.PX | F.NX | F.NY));
  }
  // light in the fins: red while WARDEN holds the hall, warm white after
  for (const [zone, hex, dx] of [[ZA, RED, -0.045], ['control', WARM, 0.045]]) glow(kit, zone, hex, (em) => {
    for (let i = 0; i < NSEG; i++) { const y0 = i === 23 || i === 24 ? 8.3 : 0.75; polar(kit, segStart(i + 1), RO - 0.615, 0, () => c.box(em, dx, (y0 + 8.7) / 2, 0, 0.05, 8.7 - y0, 0.03, 0, F.PZ | F.PX | F.NX)); }
  });
  lightRing(kit, ZA, RED, RO - 0.06, 9.28, 9.36); lightRing(kit, 'control', WARM, RO - 0.06, 9.4, 9.48);
  // the name of the place, cut large into the north and south walls
  for (const i of [2, 14]) polar(kit, i * DA, R - 0.02, 0, () => { kit.sign({ text: 'HELIX', pos: [0, 5.6, 0], facing: 180, style: 'shop', color: '#2b3138', height: 1.1, width: 3.0 }); kit.sign({ text: 'CORE 01', pos: [0, 4.7, 0], facing: 180, style: 'shop', color: '#59636c', height: 0.42, width: 3.0 }); });
  for (const i of [5, 11, 18, 30]) polar(kit, i * DA, R - 0.02, 0, () => kit.sign({ text: 'AUTHORISED OPERATORS ONLY\nREADY THE TABLE BEFORE EVERY RESTART', pos: [0, 2.0, 0], facing: 180, style: 'info', height: 0.42, width: 1.8 }));
}

// ---- the floor of the pit ---------------------------------------------------------------------------------------------
function floor(kit) {
  const c = kit.core, F = kit.F, plate = c.mat({ name: 'metal_painted', color: '#4b545d' }), conc = c.mat({ name: 'concrete_floor', color: '#d5dbdf' }), dk = c.mat({ name: 'concrete_floor', color: '#8a939a' }), steel = c.mat(MAT.steel), line = c.mat(MAT.dark), hz = c.mat('hazard_stripes');
  for (let i = 0; i < NSEG; i++) {
    const a0 = segStart(i), a1 = a0 + DA;
    flat(c, plate, a0, a1, 0, 3.3, B); flat(c, hz, a0, a1, 3.3, 3.62, B); flat(c, conc, a0, a1, 3.62, 9.6, B); flat(c, steel, a0, a1, 9.6, 9.8, B); flat(c, dk, a0, a1, 9.8, RO, B);
    // seams that lead the eye to the core
    if (i % 2 === 0) polar(kit, segStart(i), 6.6, B, () => c.box(line, 0, 0.002, 0, 0.05, 0.004, 5.9, 0, F.PY));
  }
  for (const [zone, hex, r] of [[ZA, RED, 9.9], ['control', WARM, 10.02]]) glow(kit, zone, hex, (em) => { for (let i = 0; i < NSEG; i++) flat(c, em, segStart(i), segStart(i + 1), r, r + 0.07, B + 0.006); });
  for (const [zone, hex, r] of [[ZA, RED, 3.7], ['control', WARM, 3.82]]) glow(kit, zone, hex, (em) => { for (let i = 0; i < NSEG; i++) if (i % 4 !== 3) flat(c, em, segStart(i), segStart(i + 1), r, r + 0.06, B + 0.006); });
  c.colBox(CX, B - 0.25, CZ, 2 * R + 1.4, 0.5, 2 * R + 1.4, 0, 'concrete');
  // the docking plate: four clamp rails let into the floor
  for (let k = 0; k < 4; k++) polar(kit, k * Math.PI / 2 + Math.PI / 4, 1.9, B, () => { c.box(c.mat(MAT.dark), 0, 0.004, 0, 0.7, 0.008, 2.2, 0, F.PY); c.box(steel, -0.28, 0.01, 0, 0.06, 0.012, 2.1, 0, F.NOBOTTOM); c.box(steel, 0.28, 0.01, 0, 0.06, 0.012, 2.1, 0, F.NOBOTTOM); });
  kit.sign({ text: 'KEEP CLEAR OF THE DOCK', pos: [CX, B + 0.012, CZ + 4.7], facing: 's', flat: true, style: 'stencil', height: 0.34, width: 4.2, color: '#c9a227' });
  kit.sign({ text: 'KEEP CLEAR OF THE DOCK', pos: [CX, B + 0.012, CZ - 4.7], facing: 'n', flat: true, style: 'stencil', height: 0.34, width: 4.2, color: '#c9a227' });
  for (const [t, r, s, k] of [[40, 8.6, 2.4, 'stain'], [200, 6.2, 2.0, 'scorch'], [130, 9.2, 2.6, 'oil'], [285, 6.0, 1.8, 'scorch'], [330, 9.0, 2.2, 'stain']]) kit.decal(k, { pos: ring(rad(t), r, B + 0.004), size: s, opacity: 0.5 });
}

// ---- the ring catwalk ----------------------------------------------------------------------------------------------------
function deck(kit) {
  const c = kit.core, F = kit.F, top = c.mat({ name: 'concrete_floor', color: '#aeb6bb' }), rim = c.mat(MAT.dark), under = c.mat(MAT.shade), steel = c.mat(MAT.steel);
  for (let i = 0; i < NSEG; i++) {
    const a0 = segStart(i), a1 = a0 + DA, r1 = i === 24 ? 16.72 * K : RO;
    flat(c, top, a0, a1, RING_IN + 0.35, r1, L); flat(c, rim, a0, a1, RING_IN, RING_IN + 0.35, L);
    flat(c, under, a0, a1, RING_IN, RO, L - 0.3, false); band(c, rim, a0, a1, RING_IN, L - 0.42, L); band(c, rim, a0, a1, RING_IN + 0.12, L - 0.42, L - 0.3, false);
    polar(kit, i * DA, (RING_IN + R) / 2, 0, () => c.colBox(0, L - 0.15, 0, 2 * R * Math.tan(DA / 2), 0.3, R - RING_IN + 0.04, 0, 'metal'));
    // brackets, and a column under every second joint
    polar(kit, segStart(i), 15.3, 0, () => c.box(rim, 0, L - 0.44, 0, 0.14, 0.28, 3.4, 0, F.SIDES | F.NY));
    if (i % 2 === 0) polar(kit, segStart(i), 13.82, 0, () => { c.box(steel, 0, (B + L - 0.42) / 2, 0, 0.3, L - 0.42 - B, 0.3, 0, F.SIDES); c.box(rim, 0, B + 0.15, 0, 0.44, 0.3, 0.44, 0, F.NOBOTTOM); c.colBox(0, (B + L) / 2, 0, 0.32, L - B, 0.32, 0, 'metal'); });
  }
  lightRing(kit, ZA, RED, RING_IN - 0.012, L - 0.3, L - 0.23); lightRing(kit, 'control', WARM, RING_IN - 0.012, L - 0.19, L - 0.12);
  // the inner rail, open at the two landings
  const gap = STAIRS.map((s) => (s.dir > 0 ? [s.top - LAND, s.top] : [s.top, s.top + LAND])).sort((a, b) => a[0] - b[0]);
  const run = (d0, d1) => { const pts = [ring(rad(d0), RING_IN + 0.06, L)]; for (let i = 0; i < NSEG * 2; i++) { const d = (i - 0.5) * 11.25; if (d > d0 + 1 && d < d1 - 1) pts.push(ring(rad(d), RING_IN + 0.08, L)); } pts.push(ring(rad(d1), RING_IN + 0.06, L)); kit.railing({ path: pts, height: 1.05, style: 'pipe', kick: true, mat: MAT.steel, spacing: 1.4 }); };
  run(gap[0][1], gap[1][0]); run(gap[1][1], gap[0][0] + 360);
  // operator stations on the ring: something to read and something to stand behind
  for (const d of [48, 132]) polar(kit, rad(d), 15.9, L, () => consoleDesk(kit, { pos: [0, 0, 0], w: 2.6, kind: 'amber' }));
  for (const d of [8, 172]) polar(kit, rad(d), 16.35, L, () => { for (const x of [-0.5, 0.5]) cabinet(kit, { pos: [x, 0, 0], rotY: 180, w: 0.9, h: 2.0, d: 0.7 }); });
}

/** A flight that follows the ring down to the floor. a0: angle of the top edge, dir: +1 runs clockwise. */
function stair(kit, a0, dir) {
  const c = kit.core, F = kit.F, H = L - B, h = H / STEPS, end = STEPS * S_DA, tread = c.mat({ name: 'metal_painted', color: '#7b858d' }), side = c.mat(MAT.panel), dark = c.mat(MAT.dark), trim = c.mat(MAT.teal), w = S_OUT - S_IN;
  for (let k = 0; k < STEPS - 1; k++) polar(kit, a0 + dir * (k + 0.5) * S_DA, S_MID, 0, () => { const y = L - (k + 1) * h; c.box(tread, 0, y - 0.025, 0, 0.315, 0.05, w, 0, F.ALL); c.box(dark, 0, y - 0.025 - h / 2, 0, 0.27, h, w - 0.06, 0, F.PX | F.NX); });
  // landing: a solid block reaching out from the ring
  const aL = a0 - dir * rad(LAND), am = (a0 + aL) / 2, lo = Math.min(a0, aL), hi = Math.max(a0, aL), mid = (lo + hi) / 2;
  for (const [p, q] of [[lo, mid], [mid, hi]]) { flat(c, tread, p, q, S_IN, RING_IN + 0.02, L - 0.002); band(c, side, p, q, S_IN, B, L - 0.12); band(c, dark, p, q, S_IN - 0.01, L - 0.12, L); band(c, dark, p, q, S_IN - 0.014, B, B + 0.32); band(c, trim, p, q, S_IN - 0.012, B + 1.16, B + 1.28); }
  // joints between the cladding panels, a skirting and a service band, so the flanks read as built rather than cut
  const joint = (a, y1) => polar(kit, a, S_IN - 0.012, B, () => { if (y1 - B > 0.2) c.box(dark, 0, (y1 - B) / 2, 0, 0.035, y1 - B, 0.012, 0, F.ALL); });
  joint(a0, L - 0.12); joint(am, L - 0.12); joint(aL, L - 0.12);
  polar(kit, (a0 + am) / 2, S_IN - 0.03, B, () => kit.sign({ text: dir > 0 ? 'STAIR NORTH\nRING DECK' : 'STAIR SOUTH\nRING DECK', pos: [0, 2.5, 0], facing: 0, style: 'plate', height: 0.42, width: 1.0 }));
  polar(kit, am, (S_IN + RING_IN) / 2, 0, () => c.colBox(0, (B + L) / 2 - 0.001, 0, 2 * S_MID * Math.tan(rad(LAND) / 2) + 0.02, L - B, RING_IN - S_IN + 0.1, 0, 'metal'));
  const endFace = (a, y1, flip) => { const P = ring(a, S_IN, B), Q = ring(a, S_OUT + 0.1, B), q = ring(a, S_OUT + 0.1, y1), p = ring(a, S_IN, y1); if (flip) c.quad(side, P, Q, q, p); else c.quad(side, Q, P, p, q); };
  endFace(aL, L - 0.05, dir < 0);
  // the end of the landing: skirting, service band and a hatch to the void under the stair
  const plate = (m, r0, r1, y0, y1, o) => { const a = aL - dir * (o / S_MID), q = [ring(a, r1, y0), ring(a, r0, y0), ring(a, r0, y1), ring(a, r1, y1)]; if (dir < 0) q.reverse(); c.quad(m, ...q); };
  plate(dark, S_IN, S_OUT + 0.1, B, B + 0.32, 0.012); plate(trim, S_IN, S_OUT + 0.1, B + 2.5, B + 2.62, 0.012); plate(dark, S_IN, S_OUT + 0.1, L - 0.17, L - 0.05, 0.012); plate(dark, S_IN, S_IN + 0.08, B, L - 0.05, 0.013);
  plate(dark, 11.75, 12.85, B + 0.02, B + 2.2, 0.016); plate(c.mat(MAT.steel), 11.83, 12.77, B + 0.1, B + 2.12, 0.024); plate(c.mat('hazard_stripes'), 11.83, 12.77, B + 0.1, B + 0.3, 0.03); for (let k = 0; k < 5; k++) plate(dark, 12.0, 12.6, B + 1.5 + k * 0.09, B + 1.54 + k * 0.09, 0.03);
  plate(dark, 12.6, 12.68, B + 0.95, B + 1.15, 0.034);
  // the flight's mass and its collision ramp
  const n = 10, at = (k) => ({ a: a0 + dir * end * (k / n), y: L - H * (k / n) });
  for (let k = 0; k < n; k++) {
    const u = at(k), v = at(k + 1), P = (s, r, y) => ring(s.a, r, y), lowU = Math.max(B, u.y - 0.1), lowV = Math.max(B, v.y - 0.1);
    c.colQuad(P(u, S_IN, u.y), P(v, S_IN, v.y), P(v, S_OUT + 0.08, v.y), P(u, S_OUT + 0.08, u.y), 'metal');
    for (const r of [S_IN, S_OUT + 0.02]) {
      c.colQuad(P(u, r, B), P(v, r, B), P(v, r, v.y), P(u, r, u.y), 'metal');
      const inward = r === S_IN, flip = (dir > 0) !== inward, q = [P(u, r, B), P(v, r, B), P(v, r, lowV), P(u, r, lowU)];
      if (flip) q.reverse(); c.quad(side, ...q);
      const t = [P(u, r + (inward ? -0.012 : 0.012), lowU - 0.1), P(v, r + (inward ? -0.012 : 0.012), Math.max(B, lowV - 0.1)), P(v, r + (inward ? -0.012 : 0.012), v.y + 0.04), P(u, r + (inward ? -0.012 : 0.012), u.y + 0.04)];
      if (flip) t.reverse(); c.quad(dark, ...t);
      if (inward) for (const [y0, y1, m, o] of [[B, B + 0.32, dark, 0.014], [B + 1.16, B + 1.28, trim, 0.013]]) { if (lowV < y1 + 0.1) continue; const g = [P(u, r - o, y0), P(v, r - o, y0), P(v, r - o, y1), P(u, r - o, y1)]; if (flip) g.reverse(); c.quad(m, ...g); }
      if (inward && k % 2) joint(v.a, lowV);
    }
    for (const [zone, hex, o] of [[ZA, RED, 0.0], ['control', WARM, 0.06]]) glow(kit, zone, hex, (em) => { const q = [P(u, S_IN - 0.02, u.y - 0.08 + o), P(v, S_IN - 0.02, v.y - 0.08 + o), P(v, S_IN - 0.02, v.y - 0.04 + o), P(u, S_IN - 0.02, u.y - 0.04 + o)]; if (dir < 0) q.reverse(); c.quad(em, ...q); });
  }
  const inner = [ring(aL, RING_IN + 0.06, L), ring(aL, S_IN + 0.05, L), ring((aL + a0) / 2, S_IN + 0.05, L), ring(a0, S_IN + 0.05, L)], outer = [ring(a0, RING_IN + 0.06, L)];
  for (let k = 1; k <= n; k++) { const s = at(k); inner.push(ring(s.a, S_IN + 0.05, s.y)); outer.push(ring(s.a, S_OUT - 0.05, s.y)); }
  kit.railing({ path: inner, height: 1.0, mat: MAT.steel }); kit.railing({ path: outer, height: 1.0, mat: MAT.steel });
}

// ---- the roof of the drum, the core's mount and the conductors ------------------------------------------------------------
function ceiling(kit) {
  const c = kit.core, F = kit.F, sky = c.mat(MAT.shade), rib = c.mat(MAT.dark), steel = c.mat(MAT.steel), copper = c.mat({ name: 'metal_painted', color: '#a8693a' });
  for (let i = 0; i < NSEG; i++) { flat(c, sky, segStart(i), segStart(i + 1), 0, RO, TOP_IN, false); if (i % 2 === 0) polar(kit, segStart(i), 9.8, 0, () => { c.box(rib, 0, TOP_IN - 0.3, 0, 0.3, 0.6, 13.6, 0, F.PX | F.NX | F.NY); c.box(steel, 0, TOP_IN - 0.62, 0, 0.5, 0.05, 13.6, 0, F.SIDES | F.NY); }); }
  for (let i = 0; i < NSEG; i++) for (const r of [6.4, 11.6]) { band(c, rib, segStart(i), segStart(i + 1), r, TOP_IN - 0.55, TOP_IN - 0.1); band(c, rib, segStart(i), segStart(i + 1), r + 0.3, TOP_IN - 0.55, TOP_IN - 0.1, false); flat(c, rib, segStart(i), segStart(i + 1), r, r + 0.3, TOP_IN - 0.55, false); }
  for (const [zone, hex, r] of [[ZA, RED, 6.1], ['control', WARM, 5.96]]) glow(kit, zone, hex, (em) => { for (let i = 0; i < NSEG; i++) flat(c, em, segStart(i), segStart(i + 1), r, r + 0.1, TOP_IN - 0.02, false); });
  glow(kit, 'control', WARM, (em) => { for (let i = 0; i < NSEG; i++) flat(c, em, segStart(i), segStart(i + 1), 8.6, 9.4, TOP_IN - 0.02, false); });
  // the mount: a stepped cone of steel, eight conductors in, eight struts down
  const P = (y) => [CX, y, CZ];
  c.cyl(rib, P(TOP_IN), P(TOP_IN - 0.7), 3.6, 3.4, { segs: 32, caps: 2 }); c.cyl(steel, P(TOP_IN - 0.7), P(TOP_IN - 1.3), 3.0, 2.7, { segs: 32, caps: 2 }); c.cyl(rib, P(TOP_IN - 1.3), P(TOP_IN - 1.75), 2.5, 2.42, { segs: 32, caps: 2 });
  c.cyl(copper, P(TOP_IN - 0.98), P(TOP_IN - 1.12), 3.02, 3.02, { segs: 32, caps: 3 });
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8;
    kit.pipe({ path: [ring(a, 2.9, TOP_IN - 1.0), ring(a, 5.2, TOP_IN - 1.0), ring(a, 6.8, TOP_IN - 1.5), ring(a, R - 0.1, TOP_IN - 1.5)], radius: 0.13, mat: k % 2 ? { name: 'metal_painted', color: '#a8693a' } : MAT.steel, collide: false, segs: 8 });
  }
  // the containment cage: struts and collars the light shows through
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; c.cyl(rib, ring(a, 2.14, TOP_IN - 1.7), ring(a, 2.14, 2.95), 0.055, 0.055, { segs: 6, caps: 0 }); }
  for (const [y, r, hh] of [[2.95, 2.3, 0.34], [5.35, 2.2, 0.1], [8.1, 2.2, 0.1]]) for (let i = 0; i < NSEG; i++) {
    const a0 = segStart(i), a1 = a0 + DA, r0 = r - 0.3; band(c, rib, a0, a1, r, y, y + hh, false); band(c, steel, a0, a1, r0, y, y + hh); flat(c, steel, a0, a1, r0, r, y + hh); flat(c, rib, a0, a1, r0, r, y, false);
  }
  for (let k = 0; k < 6; k++) polar(kit, k * Math.PI / 3, 1.5, 0, () => c.box(steel, 0, 2.9, 0, 0.16, 0.12, 1.4, 0, F.ALL));
  // power runs from the ring to the pylon heads: clear of the line from the core door to the core
  for (const d of PYLONS) for (const s of [-1.4, 0, 1.4]) kit.cable({ from: ring(rad(d + s * 2.4), RING_IN - 0.02, L - 0.36), to: ring(rad(d) + s * 0.012, PYLON_R, B + 4.35), sag: 0.5, radius: 0.045, segs: 7 });
}

// ---- the observation gallery behind the glass: Dr. Venn is in here -----------------------------------------------------------
function gallery(kit) {
  const c = kit.core, F = kit.F, z0 = CZ - 5.05, z1 = CZ + 5.05, arc = [];
  for (let k = 0; k <= 8; k++) arc.push(ring(rad(270 + 17 - k * 4.25), R + 0.35, F1));       // from the north end to the south end
  const base = [[67.02, F1, z1], [67.02, F1, z0]];
  c.poly(c.mat(MAT.floor), [base[0], ...arc.slice().reverse(), base[1]]);
  c.colBox(68.2, F1 - 0.1, CZ, 2.6, 0.2, 10.4, 0, 'concrete');
  c.poly(c.mat('ceiling_tiles'), [[67.02, F1 + 3.1, z0], ...arc.map((p) => [p[0], F1 + 3.1, p[2]]), [67.02, F1 + 3.1, z1]]);
  for (const [a, b] of [[[67, z0 - 0.1], [69.9, z0 - 0.1]], [[69.9, z1 + 0.1], [67, z1 + 0.1]]]) kit.wall({ from: a, to: b, y0: F1, height: 3.2, thick: 0.2, mat: MAT.white, matBack: MAT.white, map: false });
  // where she has been working: a crate of printouts, a lamp, a laptop on the sill
  c.box(c.mat(MAT.wood), 67.45, F1 + 0.36, CZ + 3.6, 0.7, 0.72, 1.4, 0, F.NOBOTTOM); kit.prop('laptop_01', { pos: [67.45, F1 + 0.72, CZ + 3.4], rotY: -90, collide: false });
  c.box(c.mat({ name: 'paper', color: '#e7e2d6' }), 67.45, F1 + 0.735, CZ + 3.95, 0.3, 0.03, 0.22, 0.3, F.NOBOTTOM);
  kit.light({ kind: 'interior', pos: [67.9, F1 + 2.95, CZ + 1.9], always: true, color: 0xffd9a6, intensity: 26, range: 7, pool: 2.0, priority: 2 });
  kit.sign({ text: 'OBSERVATION GALLERY', pos: [67.03, F1 + 2.4, CZ], facing: 'e', style: 'plate', height: 0.18, width: 1.8 });
}

// ---- under the ring: services, lockers, dark corners ----------------------------------------------------------------------
function under(kit) {
  const c = kit.core, F = kit.F, pipeA = { name: 'metal_painted', color: '#5c7f8c' }, pipeB = { name: 'metal_painted', color: '#a8693a' };
  const run = (d0, d1, r, y, rr, mat) => { const pts = []; for (let d = d0; d <= d1 + 0.01; d += 11.25) pts.push(ring(rad(d), r, y)); kit.pipe({ path: pts, radius: rr, mat, collide: false, segs: 8 }); };
  run(281.25, 438.75, 16.6, B + 3.9, 0.13, pipeA); run(281.25, 438.75, 16.65, B + 3.5, 0.08, pipeB); run(101.25, 258.75, 16.6, B + 3.9, 0.13, pipeA); run(101.25, 258.75, 16.65, B + 3.5, 0.08, pipeB);
  // blind service doors at the four quarters
  for (const [d, t] of [[45, 'COOLANT RETURN'], [135, 'BUS CHAMBER 2'], [225, 'BUS CHAMBER 1'], [315, 'COOLANT FEED']]) polar(kit, rad(d), R - 0.03, B, () => {
    c.box(c.mat(MAT.dark), 0, 1.25, 0, 2.2, 2.5, 0.1, 0, F.ALL); c.box(c.mat(MAT.steel), 0, 1.2, 0.06, 1.9, 2.3, 0.04, 0, F.ALL); c.box(c.mat('hazard_stripes'), 0, 0.12, 0.09, 1.9, 0.2, 0.01, 0, F.PZ, 0.5); c.box(c.mat(MAT.dark), 0, 1.2, 0.09, 0.03, 2.3, 0.02, 0, F.ALL);
    kit.sign({ text: t, pos: [0, 2.8, 0.03], facing: 180, style: 'plate', height: 0.2, width: 1.8 }); screen(kit, [1.35, 1.35, 0.02], [0.2, 0.3, 0.04], 0, 'green', 1.2);
  });
  for (const d of [12, 22, 160, 170, 200, 340]) polar(kit, rad(d), 16.45, B, () => cabinet(kit, { pos: [0, 0, 0], rotY: 180, w: 1.6, h: 2.1, d: 0.8, leds: 5 }));
  for (const d of [62, 118, 243, 297]) polar(kit, rad(d), 16.0, B, () => { kit.prop('crate', { pos: [0.4, 0, 0], rotY: d }); kit.prop('barrel', { pos: [-0.6, 0, -0.2] }); });
  for (const d of [78, 102, 190, 350]) kit.cover(ring(rad(d), 14.6, B));
}

// ---- pylons ------------------------------------------------------------------------------------------------------------------
function pylon(kit, theta) {
  const c = kit.core, F = kit.F, p = ring(theta, PYLON_R, B), at = (y) => [p[0], B + y, p[2]], dark = c.mat(MAT.dark), steel = c.mat(MAT.steel), copper = c.mat({ name: 'metal_painted', color: '#a8693a' }), hz = c.mat('hazard_stripes');
  c.cyl(dark, at(0), at(0.34), 1.02, 0.94, { segs: 16, caps: 2 }); c.cyl(hz, at(0.1), at(0.24), 1.03, 0.99, { segs: 16, caps: 0, tile: 0.8 }); c.cyl(steel, at(0.34), at(0.5), 0.8, 0.72, { segs: 16, caps: 2 });
  c.cyl(dark, at(0.5), at(3.9), 0.34, 0.28, { segs: 12, caps: 2 });
  for (const y of [1.05, 1.75, 2.45, 3.15]) { c.cyl(copper, at(y), at(y + 0.2), 0.62, 0.62, { segs: 16, caps: 3 }); c.cyl(steel, at(y + 0.2), at(y + 0.26), 0.5, 0.5, { segs: 12, caps: 2 }); }
  c.cyl(steel, at(3.9), at(4.15), 0.5, 0.42, { segs: 12, caps: 3 }); c.cyl(copper, at(4.15), at(4.4), 0.2, 0.12, { segs: 8, caps: 2 });
  for (let k = 0; k < 4; k++) kit.at({ pos: at(0), rotY: k * 90 + 45 }, () => kit._strut(dark, [0, 0.4, 0.82], [0, 1.5, 0.36], 0.1, 0.1, false));
  kit._colCyl(p[0], B, B + 0.5, p[2], 0.95, 'metal'); kit._colCyl(p[0], B + 0.5, B + 4.3, p[2], 0.6, 'metal');
  const ind = []; for (const y of [1.5, 2.2, 2.9, 3.65]) ind.push(c.indicator(at(y), [0.78, 0.2, 0.78], yawOut(theta), RED, 0.9));
  polar(kit, theta, PYLON_R - 1.05, B, () => kit.sign({ text: `PYLON ${hall.pylons.length + 1}`, pos: [0, 0.18, 0.06], facing: 180, style: 'plate', height: 0.14, width: 0.6 }));
  hall.pylons.push({ pos: new THREE.Vector3(p[0], B, p[2]), theta, ind, r: 0.6, height: 4.3 });
  kit.anchor('m5.pylon.' + hall.pylons.length, ring(theta, PYLON_R, B), yawOut(theta));
  void F; void OFF;
}

/** Waist-high coolant housings: the cover the fight is fought from. */
function coverBlock(kit, theta) {
  const c = kit.core, F = kit.F, body = c.mat(MAT.panel), dark = c.mat(MAT.dark), steel = c.mat(MAT.steel);
  polar(kit, theta, COVER_R, B, () => {
    c.box(dark, 0, 0.09, 0, 2.9, 0.18, 1.15, 0, F.NOBOTTOM); c.box(body, 0, 0.7, 0, 2.7, 1.06, 0.95, 0, F.SIDES); c.box(dark, 0, 1.28, 0, 2.8, 0.12, 1.05, 0, F.ALL);
    for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) c.box(dark, 0, 0.45 + k * 0.16, s * 0.48, 1.5, 0.06, 0.03, 0, F.ALL); c.box(c.mat('hazard_stripes'), 1.12, 0.7, s * 0.479, 0.3, 0.9, 0.01, 0, s > 0 ? F.PZ : F.NZ, 0.5); c.box(steel, -1.1, 0.7, s * 0.485, 0.34, 0.5, 0.03, 0, F.ALL); screen(kit, [-1.1, 0.78, s * 0.505], [0.22, 0.1, 0.01], 0, 'green', 1.2); }
    for (const x of [-0.8, 0.8]) c.cyl(steel, [x, 1.34, 0], [x, 1.44, 0], 0.2, 0.17, { segs: 10, caps: 2 });
    c.colBox(0, 0.68, 0, 2.86, 1.36, 1.1, 0, 'metal');
  });
  for (const s of [-1.15, 1.15]) kit.cover(ring(theta, COVER_R + s, B));
}

// ---- the master console and the board over it -----------------------------------------------------------------------------------
function masterConsole(kit) {
  const c = kit.core, F = kit.F, east = Math.PI / 2;
  polar(kit, east, CONSOLE_R, B, () => {
    c.box(c.mat(MAT.dark), 0, 0.075, -0.2, 6.4, 0.15, 3.2, 0, F.NOBOTTOM); c.colBox(0, 0.075, -0.2, 6.4, 0.15, 3.2, 0, 'metal');
    c.box(c.mat('steel_brushed'), 0, 0.152, 1.36, 6.4, 0.006, 0.08, 0, F.PY);
    for (const [x, yaw] of [[-2.0, 24], [2.0, -24]]) consoleDesk(kit, { pos: [x, 0.15, -0.35], rotY: yaw, w: 2.4, kind: 'white' });
    c.box(c.mat(MAT.panel), 0, 1.2, -1.45, 5.6, 2.1, 0.4, 0, F.NOBOTTOM); c.box(c.mat(MAT.dark), 0, 2.3, -1.45, 5.8, 0.1, 0.5, 0, F.ALL); c.colBox(0, 1.2, -1.45, 5.6, 2.2, 0.42, 0, 'metal');
    for (const x of [-1.85, 0, 1.85]) screen(kit, [x, 1.72, -1.24], [1.6, 0.8, 0.01], 0, x ? 'cyan' : 'white', 0.8);
    kit.sign({ text: 'MASTER CONSOLE', pos: [0, 1.05, -1.245], facing: 180, style: 'plate', height: 0.2, width: 1.8 });
    kit.terminal({ id: 'm5.decimal', pos: [0, 0.15, 0], facing: 180, label: 'DEMAND TABLE', puzzle: { type: 'decimal-fix', final: 1 }, prompt: 'Open the demand table' });
  });
  for (const [zone, hex, x] of [[ZA, RED, -1.9], ['control', WARM, -1.82]]) glow(kit, zone, hex, (em) => polar(kit, east, CONSOLE_R, B, () => c.box(em, 0, 0.09, -x - 0.49, 6.3, 0.05, 0.02, 0, F.PZ)));
  // the board: read across the whole hall from the core door
  const bx = CX + R - 0.95, y = 2.15;
  c.box(c.mat(MAT.dark), bx + 0.12, y, CZ, 0.16, 1.9, 10.0, 0, F.ALL); for (const z of [-3.4, 3.4]) kit._strut(c.mat(MAT.dark), [bx + 0.15, y, CZ + z], [CX + R + 0.1, y, CZ + z], 0.2, 0.4, false);
  c.colBox(bx + 0.12, y, CZ, 0.2, 1.9, 10.0, 0, 'metal');
  hall.board = makeDisplay(kit, { pos: [bx + 0.02, y, CZ], size: [9.6, 1.6], facing: 90, px: [1536, 256], draw: drawCoreBoard });
}

// ---- lights ---------------------------------------------------------------------------------------------------------------------
function lights(kit) {
  const red = (pos, intensity, range, o = {}) => kit.light({ kind: 'emergency', pos, zone: ZA, always: false, intensity, range, ...o }), warm = (pos, intensity, range, o = {}) => kit.light({ kind: 'interior', pos, intensity, range, ...o });
  // the core itself lights the pit
  red([CX, 1.4, CZ], 380, 32, { fixture: false, color: 0xff5a32, pool: false, glow: false, flicker: 'none', priority: 6 });
  warm([CX, 1.4, CZ], 760, 36, { fixture: false, color: 0xffe6c6, pool: false, glow: false, priority: 6 });
  for (const d of [20, 70, 110, 160, 205, 250, 290, 335]) red(ring(rad(d), 15.9, 3.7), 70, 16, { priority: 1, pool: 3.2, flicker: 'none' });
  for (const d of [0, 90, 180, 270]) red(ring(rad(d + 14), 15.8, B + 3.7), 80, 15, { priority: 1, pool: 3, flicker: 'none' });
  // cool standby light: high on the walls and low under the ring, so the red has something to sit against
  for (const d of [45, 135, 225, 315]) kit.light({ kind: 'interior', pos: ring(rad(d), 13.6, 7.4), zone: ZA, fixture: false, color: 0x86b4d8, intensity: 95, range: 22, pool: false, glow: false, priority: 1 });
  for (const d of [30, 90, 150, 210, 330]) warm(ring(rad(d), 15.0, 8.6), 150, 20, { kind: 'highbay', priority: 2, pool: 4 });
  for (const d of [0, 45, 90, 135, 180, 225, 270, 315]) warm(ring(rad(d), 15.1, L - 0.66), 44, 13, { pool: 3 });
  kit.light({ kind: 'wall', pos: [CX - R + 0.05, L + 3.8, CZ], facing: 'e', zone: ZA, always: false, color: AMBER, intensity: 18, range: 9 });
}

// ---- anchors ---------------------------------------------------------------------------------------------------------------------
function points(kit) {
  kit.anchor('m5.core.door', [70.6, L, CZ], -90);
  kit.anchor('m5.core.center', [CX, B, CZ], 90);
  // foot of each flight, looking at the dock: a stage restart begins at the north one
  for (const [name, s] of [['m5.core.n', STAIRS[0]], ['m5.core.s', STAIRS[1]]]) { const a = rad(s.top) + s.dir * (STEPS * S_DA + 0.09); kit.anchor(name, ring(a, 12.2, B), yawOut(a) + 180); }
  kit.anchor('m5.console', ring(Math.PI / 2, CONSOLE_R - 1.25, B), -90);
  for (const s of STAIRS) kit.cover(ring(rad(s.top) - s.dir * 0.2, 12.4, L));
}
