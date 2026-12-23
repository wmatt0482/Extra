// Kessler Parking: shared dimensions and small builders used by every part of the sector.
// Plan (north up, +X east, +Z south). The structure fills the whole lot, x 9 to 52, z -31 to 31:
//
//   x:  9 |W stalls| 14.5 |W aisle| 21.5 |mid stalls| 26.75 |ramp| 34.25 |mid stalls| 39.5 |E aisle| 46.5 |E stalls| 52
//   z: -31 |N stalls| -25.5 |N cross aisle| -18.75 |mid block and ramp| 18.75 |S cross aisle| 25.5 |S stalls| 31
//
// Three stacked straight ramps sit in the middle block (z 11.25 up to z -11.25). Each one climbs north by one
// storey, so you leave a ramp at its north end, walk round the block and take the next one from the south.
// The stair tower, lift lobby and lift shaft fill the south-east corner (x 42 to 52, z 24.5 to 31).

export const X0 = 9, X1 = 52, Z0 = -31, Z1 = 31;
/** Wall and parapet thickness. */
export const T = 0.25;
/** Floor to floor, structural slab thickness, clear height under a slab. */
export const F2F = 3.15, SLAB = 0.3, CLEAR = F2F - SLAB;
/** Deck levels: ground (the lot level), level 2, level 3, roof. */
export const Y = [0.15, 0.15 + F2F, 0.15 + F2F * 2, 0.15 + F2F * 3];
export const ROOF = Y[3];
/** Parapet height above a deck, and how far the spandrel hangs below it. */
export const PARAPET = 1.1, SPANDREL = 0.55;
/** Ramp block: clear roadway between the side walls, south (low) end and north (high) end. */
export const RAMP = { x0: 26.75, x1: 34.25, xc: 30.5, zs: 11.25, zn: -11.25, len: 22.5, slope: F2F / 22.5 };
export const AISLE = { w: [14.5, 21.5], e: [39.5, 46.5], n: [-25.5, -18.75], s: [18.75, 25.5] };
/** Column grid. The two inner x lines are the pilasters on the ramp walls. */
export const COL_X = [9.5, 13.75, 21.75, 26.45, 34.55, 39.25, 47.25, 51.5];
export const COL_Z = [-26.25, -18.75, -11.25, -3.75, 3.75, 11.25, 18.75, 26.25];
/** South-east core: stair tower, lift lobby and lift shaft (outer rects). */
export const TOWER = [48.1, 24.5, 52, 31], LOBBY = [44.6, 27, 48.1, 31], LIFT = [42, 27, 44.6, 31];
/** Stair geometry: two flights of nine risers per storey round a spine wall. */
export const STAIR = { rise: F2F / 18, run: 0.28, steps: 9, zTop: 28.5, zMid: 28.5 - 9 * 0.28, xa: 50.95, xb: 49.15, width: 1.6 };
/** Security booth by the vehicle entry (outer rect). */
export const BOOTH = [9, 4.0, 13.5, 8.5];
/** Names and accent colours of the four decks. */
export const LEVEL_NAME = ['LEVEL 1', 'LEVEL 2', 'LEVEL 3', 'ROOF'];
export const LEVEL_TINT = ['#b8651f', '#2b7c8c', '#5f8a35', '#a8922a'];
/** Cold green-white of the fluorescent tubes. */
export const TUBE = 0xd2ffe4;

export const STRUCT = 'concrete', FLOOR = 'concrete_floor', PANEL = 'concrete_panel';
export const STEEL = { name: 'metal_painted', color: '#2b2f33', roughness: 0.55 };
export const GALV = { name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.5 };
export const PAINT_WHITE = '#cfcbbd', PAINT_YELLOW = '#c9a227';

/** Surface height of ramp `k` (0 to 2) at world z. */
export const rampY = (k, z) => Y[k] + RAMP.slope * (RAMP.zs - Math.min(RAMP.zs, Math.max(RAMP.zn, z)));

/**
 * Painted polygon on a deck (worn road paint). pts = [[x, z], ...] in any winding.
 * @param {object} kit @param {number[][]} pts @param {number} y deck level @param {string} [color]
 */
export function paintPoly(kit, pts, y, color = PAINT_WHITE) {
  const core = kit.core;
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const p = (area > 0 ? pts.slice().reverse() : pts).map(([x, z]) => [x, y + 0.008, z]);
  core.color(color); core.flags({ shadow: false }, () => core.poly(core.own.paint(), p)); core.color(null);
}

/**
 * Painted direction arrow on a deck. The arrow points along yawDeg (0 = north) and is `len` metres long.
 * @param {object} kit @param {number} x @param {number} z @param {number} y deck level @param {number|string} yawDeg
 */
export function arrow(kit, x, z, y, yawDeg, len = 3.0, color = PAINT_WHITE) {
  const a = yawOf(yawDeg) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), h = len / 2;
  const W = ([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c];
  paintPoly(kit, [[-0.14, h], [0.14, h], [0.14, -h + 1.0], [-0.14, -h + 1.0]].map(W), y, color);
  paintPoly(kit, [[-0.52, -h + 1.0], [0.52, -h + 1.0], [0, -h]].map(W), y, color);
}
/** Yaw in degrees from a number or a compass letter. */
export const yawOf = (v) => (typeof v === 'number' ? v : { n: 0, w: 90, s: 180, e: -90 }[v] ?? 0);

/**
 * Diagonal hatching inside a rect (no-parking zones, walkways).
 * @param {object} kit @param {number[]} rect [x0, z0, x1, z1] @param {number} y deck level
 */
export function hatch(kit, rect, y, { step = 0.9, color = PAINT_YELLOW, width = 0.12, border = true } = {}) {
  const [x0, z0, x1, z1] = rect, w = x1 - x0, d = z1 - z0;
  for (let c = step; c < w + d; c += step) {
    // the line x - x0 + z - z0 = c clipped to the rect
    const ax = Math.min(c, w), az = c - ax, bz = Math.min(c, d), bx = c - bz;
    if (Math.hypot(ax - bx, az - bz) > 0.2) kit.roadLine({ from: [x0 + ax, z0 + az], to: [x0 + bx, z0 + bz], width, color, y });
  }
  if (border) kit.roadBox({ rect, width, color, y });
}

/**
 * Convex polygon in the z-y plane extruded along x (ramp cheek walls). pts = [[z, y], ...] in order round
 * the outline; `edges` lists the indices i whose edge pts[i] -> pts[i + 1] gets a face.
 */
export function prismX(kit, mat, xa, xb, pts, edges = [], collide = true) {
  const core = kit.core, mr = kit.mat(mat);
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  // seen from +x (looking west) the z axis runs to the left, so a positive (z, y) area is clockwise there
  const ccwFromPlusX = area > 0 ? pts.slice().reverse() : pts;
  core.poly(mr, ccwFromPlusX.map(([z, y]) => [xb, y, z]));
  core.poly(mr, ccwFromPlusX.slice().reverse().map(([z, y]) => [xa, y, z]));
  const cz = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  for (const i of edges) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    // outward normal of the edge in the z-y plane
    let nz = b[1] - a[1], ny = -(b[0] - a[0]); if (nz * ((a[0] + b[0]) / 2 - cz) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nz = -nz; ny = -ny; }
    const q = [[xa, a[1], a[0]], [xb, a[1], a[0]], [xb, b[1], b[0]], [xa, b[1], b[0]]];
    // core.quad's normal is (b - a) x (d - a): flip the winding when it points inwards
    const ux = q[1][0] - q[0][0], vy = q[3][1] - q[0][1], vz = q[3][2] - q[0][2], qy = -ux * vz, qz = ux * vy;
    if (qy * ny + qz * nz < 0) core.quad(mr, q[1], q[0], q[3], q[2]); else core.quad(mr, q[0], q[1], q[2], q[3]);
    if (collide) core.colQuad(q[0], q[1], q[2], q[3], mr.surface);
  }
  if (collide && pts.length === 4) for (const x of [xa, xb]) core.colQuad(...pts.map(([z, y]) => [x, y, z]), mr.surface);
}

/**
 * Fluorescent batten on a soffit: housing, tube and a light of the garage power zone. `pos` is the point on
 * the soffit; axis 'x' or 'z' is the way the tube runs. dead:true is a tube that never lights.
 * @returns {object|null} the light record
 */
export function tube(kit, pos, axis = 'z', o = {}) {
  const core = kit.core, [x, y, z] = pos, L = o.length ?? 1.25, sx = axis === 'x' ? L : 0.15, sz = axis === 'x' ? 0.15 : L;
  core.flags({ shadow: false, detail: true }, () => {
    core.box(kit.mat({ name: 'metal_painted', color: '#b9beb6', roughness: 0.6 }), x, y - 0.025, z, sx, 0.05, sz, 0, kit.F.SIDES | kit.F.NY);
    for (const e of [-1, 1]) core.box(kit.mat(STEEL), x + (axis === 'x' ? e * (L / 2 - 0.03) : 0), y - 0.07, z + (axis === 'x' ? 0 : e * (L / 2 - 0.03)), axis === 'x' ? 0.04 : 0.07, 0.05, axis === 'x' ? 0.07 : 0.04, 0, kit.F.SIDES | kit.F.NY);
    if (o.dead) core.box(kit.mat({ name: 'plastic', color: '#8f948c', roughness: 0.4 }), x, y - 0.072, z, axis === 'x' ? L - 0.1 : 0.05, 0.04, axis === 'x' ? 0.05 : L - 0.1, 0, kit.F.SIDES | kit.F.NY);
    else { core.color(TUBE); core.box(core.own.emissive('garage'), x, y - 0.072, z, axis === 'x' ? L - 0.1 : 0.05, 0.04, axis === 'x' ? 0.05 : L - 0.1, 0, kit.F.SIDES | kit.F.NY); core.color(null); }
  });
  if (o.dead) return null;
  const steady = !o.flicker; if (steady) kit.light({ kind: 'interior', pos: [x, y - 0.12, z], zone: 'garage', fixture: false, color: TUBE, virtual: false, pool: false, glow: o.glow ?? 0.5 });
  return kit.light({ kind: 'interior', pos: [x, y - (steady ? 0.42 : 0.14), z], zone: 'garage', fixture: false, color: TUBE, intensity: o.intensity ?? 36, range: o.range ?? 11.5,
    glow: steady ? 0 : o.glow ?? 0.5, pool: o.pool ?? 3.4, flicker: o.flicker });
}

/**
 * Bulkhead fitting on a wall with its light. `pos` is on the wall face, `facing` the way the wall looks.
 * kind 'exit' is the red emergency lamp that runs off its own battery; 'white' follows the garage zone.
 */
export function bulkhead(kit, pos, facing, o = {}) {
  const core = kit.core, red = (o.kind ?? 'white') === 'exit', color = o.color ?? (red ? 0xff3524 : TUBE), zone = red || o.always ? 'always' : 'garage';
  kit.at({ pos, rotY: facing }, () => {
    core.flags({ shadow: false, detail: true }, () => {
      core.box(kit.mat(STEEL), 0, 0, -0.035, 0.3, 0.16, 0.07, 0, kit.F.ALL);
      core.color(color); core.box(core.own.emissive(zone), 0, 0, -0.085, 0.24, 0.1, 0.03, 0, kit.F.ALL); core.color(null);
    });
    const steady = !o.flicker || o.flicker === 'steady', glow = o.glow ?? (red ? 0.5 : 0.45);
    if (steady) kit.light({ kind: red ? 'emergency' : 'wall', pos: [0, 0, -0.12], zone: 'garage', always: red || !!o.always, fixture: false, color, flicker: 'steady', virtual: false, pool: false, glow });
    kit.light({ kind: red ? 'emergency' : 'wall', pos: steady ? [0, -0.08, -0.5] : [0, -0.05, -0.3], zone: 'garage', always: red || !!o.always, fixture: false, color, flicker: o.flicker ?? 'steady',
      intensity: o.intensity ?? (red ? 5.5 : 16), range: o.range ?? (red ? 7.5 : 8), pool: o.pool ?? (red ? 2.2 : 2.4), glow: steady ? 0 : glow });
  });
}

/** Red battery-backed EXIT sign (lit with the power off). */
export function exitSign(kit, pos, facing, text = 'EXIT', width = 0.62) {
  kit.sign({ text, pos, facing, style: 'led', color: '#ff4234', zone: null, width, height: 0.22, backing: true });
}
