// Kessler Parking: the core in the south-east corner. Stair tower on Harbor Street (two flights a storey round a
// spine wall, from the street to the roof), the lift lobby on every level (lift out of service) and the lookout on
// top of it all, reached by a ladder from the roof deck.
import { T, F2F, SLAB, Y, ROOF, TOWER, LOBBY, LIFT, STAIR, LEVEL_NAME, LEVEL_TINT, PANEL, STEEL, GALV, bulkhead, exitSign } from './layout.js';
import { bench, extinguisher } from './fittings.js';

/** Height of the head house above the roof deck, and the walking level of the lookout on top of it. */
export const HEAD = 2.8, LOOKOUT = ROOF + HEAD + 0.2;
const DOOR_Z = 29.62, DOOR_W = 1.3, DOOR_H = 2.2, LAND = 0.2;
const IN = [TOWER[0] + T, TOWER[1] + T, TOWER[2] - T, TOWER[3] - T];          // inside faces of the tower
const CX = (IN[0] + IN[2]) / 2;

/** One concrete flight climbing `STAIR.steps` risers from `from` towards `dir`: treads, risers, soffit, nosings, rails. */
function flight(kit, from, dir) {
  const C = kit.core, { rise, run, steps, width } = STAIR, hw = width / 2, H = steps * rise, len = steps * run, m = kit.mat('concrete'), nose = kit.mat({ name: 'metal_painted', color: '#b08a1e', roughness: 0.6 });
  kit.at({ pos: from, rotY: dir }, () => {
    for (let i = 0; i < steps; i++) {
      const y0 = i * rise, y1 = y0 + rise, za = -i * run, zb = za - run;
      C.quad(m, [-hw, y0, za], [hw, y0, za], [hw, y1, za], [-hw, y1, za]);
      C.quad(m, [-hw, y1, za], [hw, y1, za], [hw, y1, zb], [-hw, y1, zb]);
      C.flags({ detail: true, shadow: false }, () => C.box(nose, 0, y1 + 0.002, za - 0.028, width - 0.1, 0.008, 0.05, 0, kit.F.PY | kit.F.PZ));
    }
    const s = (z) => -z * (rise / run) - 0.125;                             // soffit line
    C.quad(m, [-hw, s(-len), -len], [hw, s(-len), -len], [hw, s(0), 0], [-hw, s(0), 0]);
    C.colQuad([-hw, 0, run], [hw, 0, run], [hw, H, -len + run], [-hw, H, -len + run], 'concrete');
    C.colQuad([-hw, H, -len + run], [hw, H, -len + run], [hw, H, -len], [-hw, H, -len], 'concrete');
    C.colQuad([-hw, s(-len), -len], [hw, s(-len), -len], [hw, s(0), 0], [-hw, s(0), 0], 'concrete');
    const g = kit.mat(GALV);
    for (const x of [-hw + 0.07, hw - 0.07]) {
      C.cyl(g, [x, 0.9 + rise, 0.1], [x, 0.9 + rise + H, -len + 0.1], 0.021, 0.021, { segs: 6 });
      C.flags({ detail: true }, () => { for (const t of [0.12, 0.5, 0.88]) C.box(g, x + Math.sign(x) * 0.035, 0.85 + rise + H * t, 0.1 - len * t, 0.07, 0.02, 0.02, 0, kit.F.ALL); });
    }
  });
}

/** Painted band with the level name on a wall. `pos` is the band's centre on the wall face. */
function levelBand(kit, k, pos, facing, w) {
  kit.at({ pos, rotY: facing }, () => {
    kit.core.flags({ shadow: false }, () => kit.core.box(kit.mat({ name: 'metal_painted', color: LEVEL_TINT[k], roughness: 0.6 }), 0, 0, -0.004, w, 0.56, 0.008, 0, kit.F.NZ | kit.F.PY | kit.F.NY));
    kit.sign({ text: LEVEL_NAME[k], pos: [0, 0, -0.012], facing: 0, style: 'stencil', height: 0.4, color: '#efeadb', lift: 0.004 });
  });
}

export function buildTower(kit) {
  const C = kit.core, F = kit.F, INNER = 'plaster_worn', [x0, z0, x1, z1] = TOWER;
  const wall = (from, to, y0, height, openings, extra) => kit.wall({ from, to, y0, height, thick: T, mat: PANEL, matBack: INNER, openings, ends: false, top: false, ...extra });

  // ---- shell, storey by storey ----------------------------------------------------------------------
  for (let k = 0; k <= 3; k++) {
    const y = Y[k], H = k === 3 ? HEAD : F2F, door = { width: DOOR_W, height: DOOR_H, type: 'door' }, win = { width: 1.5, height: 1.35, sill: 0.95, type: 'window', lintel: false };
    wall([x0, z0 + T / 2], [x1, z0 + T / 2], y, H, []);                                                       // north
    wall([x1 - T / 2, z0 + T], [x1 - T / 2, z1 - T], y, H, [{ ...win, at: DOOR_Z - z0 - T }]);                // east: over Coil Alley
    wall([x1, z1 - T / 2], [x0, z1 - T / 2], y, H, [k ? { ...win, width: 2.3, at: x1 - CX } : { type: 'open', at: x1 - CX, width: 2.0, height: 2.35, lintel: false }]);   // south: Harbor
    wall([x0 + T / 2, z1 - T], [x0 + T / 2, z0 + T], y, H, [{ ...door, at: z1 - T - DOOR_Z }]);      // west: to the lobby
    // lift lobby: south window, wide opening to the deck
    wall([LOBBY[2], z1 - T / 2], [LOBBY[0], z1 - T / 2], y, H, [{ ...win, width: 2.2, at: 1.75 }]);
    wall([LOBBY[0], LOBBY[1] + T / 2], [LOBBY[2], LOBBY[1] + T / 2], y, H, [{ type: 'open', at: 1.75, width: 2.7, height: 2.35, lintel: false }]);
    // lift shaft
    wall([LIFT[2], z1 - T / 2], [LIFT[0], z1 - T / 2], y, H, []);
    wall([LIFT[0] + T / 2, z1 - T], [LIFT[0] + T / 2, LIFT[1] + T], y, H, []);
    wall([LIFT[0], LIFT[1] + T / 2], [LIFT[2], LIFT[1] + T / 2], y, H, []);
    wall([LIFT[2] - T / 2, LIFT[1] + T], [LIFT[2] - T / 2, z1 - T], y, H, [], { mat: INNER });
  }

  // ---- landings, flights, spine -----------------------------------------------------------------------
  kit.slab({ rect: [IN[0], IN[1], IN[2], IN[3]], y: Y[0] + 0.006, thick: 0.006, mat: 'concrete_dirty', faces: F.PY, collide: false, map: false });
  for (let k = 1; k <= 3; k++) kit.slab({ rect: [IN[0], STAIR.zTop, IN[2], IN[3]], y: Y[k], thick: LAND, mat: 'concrete', map: false });
  for (let k = 1; k <= 3; k++) for (const z of [DOOR_Z]) kit.box({ size: [T, LAND, DOOR_W], pos: [x0 + T / 2, Y[k] - LAND, z], mat: 'concrete' });          // thresholds
  for (let k = 0; k < 3; k++) {
    const mid = Y[k] + STAIR.rise * STAIR.steps;
    kit.slab({ rect: [IN[0], IN[1], IN[2], STAIR.zMid], y: mid, thick: LAND, mat: 'concrete', map: false });
    flight(kit, [STAIR.xa, Y[k], STAIR.zTop], 'n');
    flight(kit, [STAIR.xb, mid, STAIR.zMid], 's');
  }
  const sx = (STAIR.xa + STAIR.xb) / 2, sw = STAIR.xa - STAIR.xb - STAIR.width;
  kit.box({ size: [sw, ROOF - Y[0] + 1.0, STAIR.zTop - STAIR.zMid], pos: [sx, Y[0], (STAIR.zTop + STAIR.zMid) / 2], mat: INNER });
  kit.railing({ path: [[sx + sw / 2, ROOF, STAIR.zTop + 0.04], [IN[2], ROOF, STAIR.zTop + 0.04]], style: 'bars' });
  // top slab over tower, lobby and shaft: ceiling inside, the lookout above
  const lid = [[LIFT[0], LIFT[1], x1, z1], [x0, z0, x1, LIFT[1]]];
  for (const r of lid) { kit.slab({ rect: r, y: LOOKOUT, thick: 0.2, mat: 'concrete', faces: F.NY | F.SIDES, map: false }); kit.slab({ rect: r, y: LOOKOUT, thick: 0.2, mat: 'roof_gravel', faces: F.PY, collide: false, map: false }); }

  // ---- fittings on every level --------------------------------------------------------------------------
  const steel = kit.mat(STEEL), dull = kit.mat({ name: 'steel_brushed', color: '#9aa0a4' });
  for (let k = 0; k <= 3; k++) {
    const y = Y[k];
    levelBand(kit, k, [IN[0], y + 1.62, 26.9], 'e', 2.4);
    levelBand(kit, k, [(LIFT[0] + LIFT[2]) / 2 + 0.06, y + 1.62, LIFT[1]], 'n', 2.4);
    exitSign(kit, [x0 - 0.05, y + DOOR_H + 0.24, DOOR_Z], 'w');
    bulkhead(kit, [CX, y + 2.45, IN[1]], 's', { intensity: k === 3 ? 12 : 22, range: k === 3 ? 6 : 9 });                                     // over the half landing side
    bulkhead(kit, [IN[2], y + 2.55, 28.75], 'w', { intensity: k === 3 ? 9 : 18, range: k === 3 ? 5 : 8, flicker: k === 2 ? 'flicker' : null });
    bulkhead(kit, [IN[0], y + 2.5, 28.2], 'e', { kind: 'exit', intensity: 2.6 });
    // fire door held back on its magnet inside the lobby
    kit.box({ size: [0.05, 2.12, 1.22], pos: [x0 - 0.05, y, 28.2], mat: { name: 'metal_painted', color: '#6b2a22', roughness: 0.6 } });
    kit.sign({ text: 'FIRE DOOR\nKEEP CLEAR', pos: [x0 - 0.08, y + 1.55, 28.2], facing: 'w', style: 'info', height: 0.2, width: 0.42 });
    // lift doors in the west wall of the lobby
    const lx = LIFT[2], gap = k === 1 ? 0.24 : 0.012;
    C.box(steel, lx + 0.02, y + 1.12, 29, 0.06, 2.3, 1.62, 0, F.PX | F.PY | F.PZ | F.NZ);
    C.box(kit.mat('screen'), lx + 0.052, y + 1.06, 29, 0.004, 2.1, gap + 0.02, 0, F.PX);
    for (const s of [-1, 1]) C.box(dull, lx + 0.06, y + 1.06, 29 + s * (gap / 2 + 0.35), 0.03, 2.1, 0.68, 0, F.PX | F.PY | F.PZ | F.NZ);
    C.box(steel, lx + 0.03, y + 1.15, 30.15, 0.03, 0.24, 0.12, 0, F.ALL);
    kit.sign({ text: '— —', pos: [lx + 0.06, y + 2.42, 29], facing: 'e', style: 'led', height: 0.16, width: 0.5, zone: 'garage', color: '#ff8a2a' });
    kit.box({ size: [0.005, 0.32, 0.46], pos: [lx + 0.08, y + 1.3, 29.36], mat: { name: 'plastic', color: '#e8e2cc' }, collide: false });
    kit.sign({ text: 'LIFT OUT OF\nSERVICE\nUSE STAIRS', pos: [lx + 0.086, y + 1.46, 29.36], facing: 'e', style: 'warning', height: 0.3, width: 0.42 });
    kit.light({ kind: 'interior', pos: [46.35, y + (k === 3 ? HEAD - 0.26 : F2F - SLAB - 0.09), 29], zone: 'garage', color: 0xe4ffee, intensity: k === 3 ? 11 : 20, range: k === 3 ? 5.5 : 8, flicker: k === 0 ? 'buzz' : null });
  }
  // ground lobby and landing: what people wait next to
  bench(kit, [47.0, Y[0], 30.35], 0);
  kit.prop('trash_can', { standIn: true, pos: [45.2, Y[0], 30.35], rotY: 180 });
  extinguisher(kit, [47.72, Y[1], 30.55], 90);
  kit.prop('cardboard_box', { standIn: true, pos: [45.8, Y[2], 30.4], rotY: 24 }); 

  // ---- street face on Harbor -------------------------------------------------------------------------------
  kit.box({ size: [3.0, 0.14, 1.1], pos: [CX, Y[0] + 2.62, z1 + 0.5], mat: STEEL });
  kit.sign({ text: 'KESSLER PARKING', pos: [CX, Y[0] + 3.42, z1 + 0.03], facing: 's', style: 'info', height: 0.36, width: 3.0 });
  kit.sign({ text: 'STAIRS TO ALL LEVELS', pos: [CX, Y[0] + 2.69, z1 + 1.06], facing: 's', style: 'plate', height: 0.11, width: 1.7 });
  kit.light({ kind: 'wall', pos: [CX, Y[0] + 2.56, z1 + 0.6], facing: 's', fixture: false, color: 0xe4ffee, intensity: 20, range: 9 });
  C.flags({ shadow: false }, () => { C.color(0xe4ffee); C.box(C.own.emissive('garage'), CX, Y[0] + 2.612, z1 + 0.6, 1.6, 0.02, 0.12, 0, F.NY | F.SIDES); C.color(null); });
  exitSign(kit, [CX, Y[0] + 2.46, z1 - T - 0.02], 'n');
  // blade sign on the corner of the tower: the silhouette from both ends of Harbor
  kit.box({ size: [0.24, 5.0, 1.1], pos: [x0 + 0.6, Y[1] + 0.8, z1 + 0.72], mat: STEEL, collide: false });
  for (const y of [Y[1] + 1.2, Y[1] + 5.2]) kit.box({ size: [0.08, 0.08, 0.3], pos: [x0 + 0.6, y, z1 + 0.1], mat: STEEL, collide: false });
  for (const s of [-1, 1]) {
    'PARKING'.split('').forEach((ch, i) => kit.sign({ text: ch, pos: [x0 + 0.6 + s * 0.125, Y[1] + 5.26 - i * 0.66, z1 + 0.72], facing: s < 0 ? 'w' : 'e', style: 'neon', color: '#ffb347', height: 0.62, width: 0.8, light: i === 3 && s < 0 ? undefined : false }));
  }

  // ---- lookout ------------------------------------------------------------------------------------------------
  const y = LOOKOUT, e = 0.06;
  kit.ladder({ id: 'garage.lookout', pos: [LIFT[0], ROOF, 29.4], facing: 'w', height: LOOKOUT - ROOF });
  kit.box({ size: [0.16, 0.34, 0.16], pos: [LIFT[0] + 0.1, y, 30.92], mat: STEEL, collide: false });
  kit.railing({ path: [[LIFT[0] + e, y, 29.95], [LIFT[0] + e, y, z1 - e], [x1 - e, y, z1 - e], [x1 - e, y, z0 + e], [x0 + e, y, z0 + e], [x0 + e, y, LIFT[1] + e], [LIFT[0] + e, y, LIFT[1] + e], [LIFT[0] + e, y, 28.85]], style: 'pipe', kick: true });
  kit.sign({ text: 'ROOF PLANT\nLADDER ACCESS', pos: [LIFT[0] - 0.012, ROOF + 1.7, 28.35], facing: 'w', style: 'warning', height: 0.34, width: 0.8 });
}
