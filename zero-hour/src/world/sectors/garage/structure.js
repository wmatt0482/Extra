// Kessler Parking: the concrete frame. Ground slab, three suspended decks, spandrel and parapet bands with open
// sides, columns, downstand beams and the three stacked ramps with their cheek walls.
import { X0, X1, Z0, Z1, T, SLAB, CLEAR, Y, ROOF, PARAPET, SPANDREL, RAMP, COL_X, COL_Z, TOWER, LIFT, BOOTH, STRUCT, FLOOR, PANEL, prismX } from './layout.js';

/** Column positions of storey k (0 to 2) as [x, z] pairs. Shared with the dressing pass (level bands). */
export function columnsOf(k) {
  const out = [];
  for (const x of COL_X) {
    for (const z of COL_Z) { if (x > 45 && z > 24) continue; out.push([x, z]); }                 // the stair tower takes the south-east corner
    out.push([x, Z0 + 0.5]); if (x < LIFT[0]) out.push([x, Z1 - 0.5]);                           // engaged in the north and south walls
  }
  return out;
}

/** @param {object} kit */
export function buildStructure(kit) {
  const F = kit.F, rampHole = [RAMP.x0, RAMP.zn, RAMP.x1, RAMP.zs], inner = [X0 + T, Z0 + T, X1 - T, Z1 - T];

  // ---- slabs ----------------------------------------------------------------------------------
  kit.ground({ rect: [X0, Z0, X1, Z1], mat: FLOOR });
  for (let k = 1; k <= 3; k++) {
    // the structural slab shows its soffit and edges; the wearing surface is a second material on the same box
    kit.slab({ rect: inner, y: Y[k], thick: SLAB, mat: STRUCT, holes: [rampHole, TOWER], faces: F.NY | F.SIDES, map: false });
    kit.slab({ rect: inner, y: Y[k], thick: SLAB, mat: k === 3 ? 'concrete_dirty' : FLOOR, holes: [rampHole, TOWER], faces: F.PY, collide: false, map: false });
  }

  // ---- perimeter: a 1.1 m parapet on every deck and a spandrel under it, open in between -------
  const piece = (side, y0, y1, a0, a1) => {
    if (a1 - a0 < 0.02) return;
    if (side === 'w' || side === 'e') kit.box({ size: [T, y1 - y0, a1 - a0], pos: [side === 'w' ? X0 + T / 2 : X1 - T / 2, y0, (a0 + a1) / 2], mat: PANEL });
    else kit.box({ size: [a1 - a0, y1 - y0, T], pos: [(a0 + a1) / 2, y0, side === 'n' ? Z0 + T / 2 : Z1 - T / 2], mat: PANEL });
  };
  const band = (side, y0, y1, from, to, gaps = []) => { let a = from; for (const [g0, g1] of gaps) { piece(side, y0, y1, a, g0); a = g1; } piece(side, y0, y1, a, to); };
  const zA = Z0 + T, zB = Z1 - T;
  // ground: open at the vehicle entry (and the booth, which brings its own wall) and at the side door to Coil Alley
  band('w', Y[0], Y[0] + PARAPET, zA, zB, [[-3.5, 3.5], [BOOTH[1], BOOTH[3]]]);
  band('e', Y[0], Y[0] + PARAPET, zA, TOWER[1], [[-10.75, -9.25]]);
  band('n', Y[0], Y[0] + PARAPET, X0, X1); band('s', Y[0], Y[0] + PARAPET, X0, LIFT[0]);
  for (let k = 1; k <= 3; k++) {
    const y0 = Y[k] - SPANDREL, y1 = Y[k] + PARAPET;
    band('w', y0, y1, zA, zB); band('n', y0, y1, X0, X1); band('s', y0, y1, X0, LIFT[0]);
    if (k < 3) band('e', y0, y1, zA, TOWER[1]);
    else { band('e', y0, y1, zA, TOWER[1], [[11.2, 12.8]]); piece('e', y0, Y[k], 11.2, 12.8); }   // the roof parapet opens for the gantry
  }

  // ---- columns and beams ----------------------------------------------------------------------
  for (let k = 0; k < 3; k++) for (const [x, z] of columnsOf(k)) kit.column({ pos: [x, Y[k], z], height: CLEAR, size: 0.5, base: false, mat: STRUCT });
  for (let k = 1; k <= 3; k++) {
    const yb = Y[k] - SLAB - 0.35;
    for (const z of COL_Z) {
      const spans = Math.abs(z) < 11 ? [[X0 + T, RAMP.x0 - T], [RAMP.x1 + T, X1 - T]] : z > 24 ? [[X0 + T, TOWER[0]]] : [[X0 + T, X1 - T]];
      for (const [a, b] of spans) kit.box({ size: [b - a, 0.35, 0.4], pos: [(a + b) / 2, yb, z], mat: STRUCT, faces: F.NY | F.PZ | F.NZ | F.PX | F.NX });
    }
  }

  // ---- ramps ----------------------------------------------------------------------------------
  // Cheek wall of storey k on one side of the ramp block: a guard along the deck (A) and, above it, the band
  // that follows the ramp: its slab edge and a 1.1 m upstand. What stays open is a view over the upstand
  // onto the ramp (south half) and a view into the ramp coming up from below (north half).
  const sA = (PARAPET + SLAB) / RAMP.slope, sB = (CLEAR - PARAPET) / RAMP.slope;
  const cheek = (xa, xb, k) => {
    kit.box({ size: [T, PARAPET, RAMP.len], pos: [(xa + xb) / 2, Y[k], 0], mat: STRUCT });
    const y = Y[k];
    prismX(kit, STRUCT, xa, xb, [[RAMP.zs, y + PARAPET], [RAMP.zs - sA, y + PARAPET], [RAMP.zn, y + CLEAR], [RAMP.zs - sB, y + CLEAR]], [1, 3]);
  };
  for (let k = 0; k < 3; k++) {
    kit.ramp({ from: [RAMP.xc, Y[k], RAMP.zs], to: [RAMP.xc, Y[k + 1], RAMP.zn], width: RAMP.x1 - RAMP.x0, thick: SLAB, mat: FLOOR });
    cheek(RAMP.x0 - T, RAMP.x0, k); cheek(RAMP.x1, RAMP.x1 + T, k);
  }
  // the roof: guard walls round the hole on three sides (the north end is where you arrive)
  for (const x of [RAMP.x0 - T / 2, RAMP.x1 + T / 2]) kit.box({ size: [T, PARAPET, RAMP.len], pos: [x, ROOF, 0], mat: STRUCT });
  kit.box({ size: [RAMP.x1 - RAMP.x0 + T * 2, PARAPET, T], pos: [RAMP.xc, ROOF, RAMP.zs + T / 2], mat: STRUCT });
}
