// Conduit 7 shell: the walls, floors, ceilings, ribs and stair shafts every part of the sector is made of.
// Everything underground is seen from the inside only, so each wall draws its inner face (and a back face
// when a room shares it), yet still casts a shadow so the low sun cannot reach the tunnel floor.
export const FLOOR = -5, H = 3, CEIL = FLOOR + H, T = 0.25;

/**
 * Linings by district. wall / floor / ceil are kit materials, band is the wayfinding stripe painted along
 * the walls, rib picks the frame style, pitch its spacing in metres.
 */
export const LIN = {
  marrow: { wall: 'brick_dark', floor: 'concrete_dirty', ceil: 'brick_dark', band: '#b9772a', rib: 'stone', pitch: 4, code: 'M' },
  kessler: { wall: 'concrete_panel', floor: 'concrete_floor', ceil: 'concrete_panel', band: '#2c8f8b', rib: 'frame', pitch: 3, code: 'K' },
  harbor: { wall: 'concrete_block', floor: 'concrete_floor', ceil: 'concrete', band: '#c9a227', rib: 'steel', pitch: 3.5, code: 'H' },
  quay: { wall: 'concrete_dirty', floor: 'concrete_dirty', ceil: 'concrete_dirty', band: '#3d6f9c', rib: 'rust', pitch: 3, code: 'Q' },
};
const RIB = {
  stone: { mat: { name: 'concrete', color: '#a59c8e' }, w: 0.42, d: 0.12, beam: 0.16 },
  frame: { mat: { name: 'concrete', color: '#b4b9bb' }, w: 0.3, d: 0.1, beam: 0.14 },
  steel: { mat: { name: 'metal_painted', color: '#3b4148', roughness: 0.6, metalness: 0.5 }, w: 0.14, d: 0.16, beam: 0.2 },
  rust: { mat: 'metal_rust', w: 0.14, d: 0.16, beam: 0.2 },
};

export function makeShell(kit) {
  const core = kit.core, F = kit.F, M = (s) => kit.mat(s);
  const paint = (hex) => M({ name: 'concrete', color: hex });

  /**
   * One straight wall. axis 'x' runs along x at the plane z = at (axis 'z': along z at x = at). `face` is the
   * way the inner face points along the other axis (+1 or -1); the 0.25 m body lies behind it.
   * gaps: [{ a, b, h?, open? }] along the wall. open:true is a clean cut where a branch passes through;
   * otherwise the gap is a doorway with jambs, a lintel above `h` and a floor patch in the reveal.
   * back: material of the far face when a room shares the wall. band / bandBack: stripe colours.
   */
  function wallRun(o) {
    const { axis, at, from, to, y0 = FLOOR, h = H, face } = o, mr = M(o.mat), mb = o.back ? M(o.back) : null;
    const yb = y0 - 0.3, yt = y0 + h + 0.25, c = at - (face * T) / 2;
    const gs = (o.gaps || []).map((g) => ({ ...g, a: Math.max(from, Math.min(g.a, g.b)), b: Math.min(to, Math.max(g.a, g.b)) })).filter((g) => g.b - g.a > 1e-3).sort((p, q) => p.a - q.a);
    const X = axis === 'x', inner = X ? (face > 0 ? F.PZ : F.NZ) : (face > 0 ? F.PX : F.NX), outer = X ? (face > 0 ? F.NZ : F.PZ) : (face > 0 ? F.NX : F.PX);
    const endA = X ? F.NX : F.NZ, endB = X ? F.PX : F.PZ;
    const box = (m, a, b, ya, ye, faces) => { if (!faces) return; if (X) core.box(m, (a + b) / 2, (ya + ye) / 2, c, b - a, ye - ya, T, 0, faces); else core.box(m, c, (ya + ye) / 2, (a + b) / 2, T, ye - ya, b - a, 0, faces); };
    const col = (a, b, ya, ye) => { if (o.collide === false) return; if (X) core.colBox((a + b) / 2, (ya + ye) / 2, c, b - a, ye - ya, T, 0, mr.surface); else core.colBox(c, (ya + ye) / 2, (a + b) / 2, T, ye - ya, b - a, 0, mr.surface); };
    const stripe = (hex, a, b, side) => {
      if (!hex || b - a < 0.5) return;
      const m = paint(hex), p = at + side * face * 0.012 - (side < 0 ? face * T : 0), y1 = y0 + 1.36, y2 = y0 + 1.5, flip = (side * face > 0) === X;
      const P = (u, y) => (X ? [u, y, p] : [p, y, u]);
      core.flags({ shadow: false }, () => (flip ? core.quad(m, P(a, y1), P(b, y1), P(b, y2), P(a, y2)) : core.quad(m, P(b, y1), P(a, y1), P(a, y2), P(b, y2))));
    };
    // A second caster behind the inner face: shadow bias eats the first few centimetres at the corners, and one plane
    // alone lets a pale line of moonlight in along every wall foot and ceiling edge. Nobody ever sees this one.
    const shade = (a, b, ya, ye) => { const p = at - face * T * 0.9; if (X) core.box(mr, (a + b) / 2, (ya + ye) / 2, p - face * 0.01, b - a, ye - ya, 0.02, 0, inner); else core.box(mr, p - face * 0.01, (ya + ye) / 2, (a + b) / 2, 0.02, ye - ya, b - a, 0, inner); };
    const solid = (a, b, jambA, jambB) => {
      if (b - a < 1e-3) return;
      box(mr, a, b, yb, yt, inner | (jambA ? endA : 0) | (jambB ? endB : 0)); if (mb) box(mb, a, b, yb, yt, outer);
      shade(a, b, yb, yt); col(a, b, yb, yt); stripe(o.band, a, b, 1); if (mb) stripe(o.bandBack, a, b, -1);
    };
    let x = from;
    for (let i = 0; i <= gs.length; i++) {
      const g = gs[i], prev = gs[i - 1];
      solid(x, g ? g.a : to, !!prev && !prev.open, !!g && !g.open);
      if (!g) break;
      if (!g.open) {
        const gh = g.h ?? 2.2;
        if (y0 + gh < yt - 1e-3) { box(mr, g.a, g.b, y0 + gh, yt, inner | F.NY); if (mb) box(mb, g.a, g.b, y0 + gh, yt, outer); col(g.a, g.b, y0 + gh, yt); }
        // the reveal: a floor patch through the wall thickness (walkable)
        const fm = M(o.floor || 'concrete_floor');
        if (X) { core.box(fm, (g.a + g.b) / 2, y0 - 0.15, c, g.b - g.a, 0.3, T, 0, F.PY); core.colBox((g.a + g.b) / 2, y0 - 0.15, c, g.b - g.a, 0.3, T, 0, fm.surface); }
        else { core.box(fm, c, y0 - 0.15, (g.a + g.b) / 2, T, 0.3, g.b - g.a, 0, F.PY); core.colBox(c, y0 - 0.15, (g.a + g.b) / 2, T, 0.3, g.b - g.a, 0, fm.surface); }
      }
      x = g.b;
    }
  }

  /**
   * A box-shaped space: tunnel piece or room. rect = INNER footprint [x0, z0, x1, z1]; walls stand outside it.
   * open: sides with no wall ('nesw' letters); gaps: { n: [...], e, s, w } in world x (n, s) or z (e, w);
   * back / bandBack: { side: material / colour } for shared walls; lin: lining name or an object like LIN's.
   */
  function cell(o) {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? FLOOR, h = o.h ?? H, L = typeof o.lin === 'string' ? LIN[o.lin] : o.lin, open = o.open || '', gaps = o.gaps || {};
    const band = o.band === false ? null : (o.band || L.band);
    const side = (k, axis, at, from, to, face) => {
      if (open.includes(k)) return;
      wallRun({ axis, at, from, to, y0, h, face, mat: L.wall, floor: L.floor, gaps: gaps[k], band, back: o.back?.[k], bandBack: o.bandBack?.[k], collide: o.collide });
    };
    side('n', 'x', z0, x0, x1, 1); side('s', 'x', z1, x0, x1, -1); side('w', 'z', x0, z0, z1, 1); side('e', 'z', x1, z0, z1, -1);
    if (o.floor !== false) {
      kit.slab({ rect: o.rect, y: y0, thick: 0.3, mat: o.floorMat || L.floor, faces: F.PY, map: false, holes: o.floorHoles, collide: false });
      kit.slab({ rect: o.rect, y: y0, thick: 0.3, faces: 0, map: false, holes: o.pits, surface: kit.core.surfaceOf(o.floorMat || L.floor) });
    }
    if (o.ceil !== false) {
      // the ceiling reaches over the walls (so no light leaks at the corners) except where a branch cuts through
      const e = (k) => (open.includes(k) ? 0 : T), holes = [];
      for (const g of gaps.n || []) if (g.open) holes.push([g.a, z0 - T, g.b, z0]);
      for (const g of gaps.s || []) if (g.open) holes.push([g.a, z1, g.b, z1 + T]);
      for (const g of gaps.w || []) if (g.open) holes.push([x0 - T, g.a, x0, g.b]);
      for (const g of gaps.e || []) if (g.open) holes.push([x1, g.a, x1 + T, g.b]);
      kit.slab({ rect: [x0 - e('w'), z0 - e('n'), x1 + e('e'), z1 + e('s')], y: y0 + h + 0.25, thick: 0.25, mat: o.ceilMat || L.ceil, faces: F.NY, map: false, shadow: true, holes });
      kit.slab({ rect: [x0 - e('w'), z0 - e('n'), x1 + e('e'), z1 + e('s')], y: y0 + h + 0.27, thick: 0.03, mat: o.ceilMat || L.ceil, faces: F.NY, map: false, shadow: true, collide: false, holes });
    }
    return { rect: o.rect, y0, h, lin: L, gaps, open };
  }

  /** Frames along a tunnel piece: a pier on each wall and a beam under the ceiling, every `pitch` metres. */
  function ribs(c, axis, o = {}) {
    const [x0, z0, x1, z1] = c.rect, L = c.lin, R = RIB[o.style || L.rib], m = M(R.mat), pitch = o.pitch || L.pitch, X = axis === 'x';
    const a = X ? x0 : z0, b = X ? x1 : z1, lo = X ? z0 : x0, hi = X ? z1 : x1, y0 = c.y0, yt = y0 + c.h;
    const sideA = X ? 'n' : 'w', sideB = X ? 's' : 'e';
    const blocked = (k, p) => c.open.includes(k) || (c.gaps[k] || []).some((g) => p > Math.min(g.a, g.b) - R.w && p < Math.max(g.a, g.b) + R.w);
    const n = Math.max(1, Math.round((b - a) / pitch)), step = (b - a) / n;
    c.step = step; c.ribN = n;
    if (o.draw === false) return;
    core.flags({ shadow: false }, () => {
      for (let i = 0; i < n; i++) {
        const p = a + step * (i + 0.5);
        if (!blocked(sideA, p)) { if (X) core.box(m, p, (y0 + yt) / 2, lo + R.d / 2, R.w, c.h, R.d, 0, F.PZ | F.PX | F.NX); else core.box(m, lo + R.d / 2, (y0 + yt) / 2, p, R.d, c.h, R.w, 0, F.PX | F.PZ | F.NZ); }
        if (!blocked(sideB, p)) { if (X) core.box(m, p, (y0 + yt) / 2, hi - R.d / 2, R.w, c.h, R.d, 0, F.NZ | F.PX | F.NX); else core.box(m, hi - R.d / 2, (y0 + yt) / 2, p, R.d, c.h, R.w, 0, F.NX | F.PZ | F.NZ); }
        if (X) core.box(m, p, yt - R.beam / 2, (lo + hi) / 2, R.w, R.beam, hi - lo, 0, F.NY | F.PX | F.NX); else core.box(m, (lo + hi) / 2, yt - R.beam / 2, p, hi - lo, R.beam, R.w, 0, F.NY | F.PZ | F.NZ);
      }
    });
  }

  /** The old Marrow culvert profile: brick haunches that cut the upper corners of the section. */
  function haunch(c, axis, size = 0.5) {
    const [x0, z0, x1, z1] = c.rect, m = M(c.lin.wall), yt = c.y0 + c.h, X = axis === 'x', a = X ? x0 : z0, b = X ? x1 : z1;
    const spans = (k) => { const out = []; let p = a; for (const g of (c.gaps[k] || []).slice().sort((u, v) => u.a - v.a)) { if (g.h && g.h < c.h - size) continue; if (g.a > p) out.push([p, g.a]); p = Math.max(p, g.b); } if (b > p) out.push([p, b]); return out; };
    core.flags({ shadow: false }, () => {
      if (X) {
        if (!c.open.includes('n')) for (const [p, q] of spans('n')) core.quad(m, [p, yt - size, z0], [q, yt - size, z0], [q, yt, z0 + size], [p, yt, z0 + size]);
        if (!c.open.includes('s')) for (const [p, q] of spans('s')) core.quad(m, [q, yt - size, z1], [p, yt - size, z1], [p, yt, z1 - size], [q, yt, z1 - size]);
      } else {
        if (!c.open.includes('w')) for (const [p, q] of spans('w')) core.quad(m, [x0, yt - size, q], [x0, yt - size, p], [x0 + size, yt, p], [x0 + size, yt, q]);
        if (!c.open.includes('e')) for (const [p, q] of spans('e')) core.quad(m, [x1, yt - size, p], [x1, yt - size, q], [x1 - size, yt, q], [x1 - size, yt, p]);
      }
    });
  }

  /**
   * A tunnel piece along an axis: tube({ axis:'x', a, b, c, w, lin, open, gaps }) runs from a to b centred on c.
   * Returns the cell plus helpers that place things on its walls.
   */
  function tube(o) {
    const w = o.w ?? 3, X = o.axis === 'x', rect = X ? [o.a, o.c - w / 2, o.b, o.c + w / 2] : [o.c - w / 2, o.a, o.c + w / 2, o.b];
    let gut = null;
    if (o.gutter) {
      const g0 = 0.2, g1 = 0.55, [x0, z0, x1, z1] = rect;
      gut = o.gutter === 'n' ? [x0, z0 + g0, x1, z0 + g1] : o.gutter === 's' ? [x0, z1 - g1, x1, z1 - g0] : o.gutter === 'w' ? [x0 + g0, z0, x0 + g1, z1] : [x1 - g1, z0, x1 - g0, z1];
    }
    const c = cell({ ...o, rect, floorHoles: gut ? [...(o.floorHoles || []), gut] : o.floorHoles });
    if (gut) { pit(gut, c.y0, 0.17, { water: 0.07 }); c.gutter = gut; c.gutterSide = o.gutter; }
    ribs(c, o.axis, { pitch: o.pitch, draw: o.ribs !== false });
    if (c.lin.rib === 'stone' && o.haunch !== false) haunch(c, o.axis);
    c.axis = o.axis; c.a = o.a; c.b = o.b; c.c = o.c; c.w = w;
    /** Nearest point between two ribs to u (lamps and signs go there). */
    c.slot = (u) => o.a + c.step * Math.min(Math.max(c.ribN > 1 ? 1 : 0, Math.round((u - o.a) / c.step)), c.ribN > 1 ? c.ribN - 1 : c.ribN);
    return c;
  }

  /** A pit below the floor: four inner walls and either still water (water = depth of the surface below the rim) or a bottom. */
  function pit(rect, y0, depth, o = {}) {
    const [x0, z0, x1, z1] = rect, m = M(o.mat || { name: 'concrete', color: '#5a5853' }), yb = y0 - depth;
    core.flags({ shadow: false }, () => {
      core.quad(m, [x0, yb, z0], [x1, yb, z0], [x1, y0, z0], [x0, y0, z0]);
      core.quad(m, [x1, yb, z1], [x0, yb, z1], [x0, y0, z1], [x1, y0, z1]);
      core.quad(m, [x0, yb, z1], [x0, yb, z0], [x0, y0, z0], [x0, y0, z1]);
      core.quad(m, [x1, yb, z0], [x1, yb, z1], [x1, y0, z1], [x1, y0, z0]);
      const yw = o.water != null ? y0 - o.water : yb;
      core.quad(o.water != null ? M('water') : m, [x0, yw, z1], [x1, yw, z1], [x1, yw, z0], [x0, yw, z0]);
    });
  }

  /**
   * Point on a wall of a cell. side: n | e | s | w, along: world coordinate along that wall, y: height above the
   * floor, out: distance in from the wall face. Returns { pos, facing } (facing = the way the wall looks).
   */
  function onWall(c, side, along, y, out = 0) {
    const [x0, z0, x1, z1] = c.rect, yy = c.y0 + y;
    if (side === 'n') return { pos: [along, yy, z0 + out], facing: 's' };
    if (side === 's') return { pos: [along, yy, z1 - out], facing: 'n' };
    if (side === 'w') return { pos: [x0 + out, yy, along], facing: 'e' };
    return { pos: [x1 - out, yy, along], facing: 'w' };
  }

  /**
   * A stairwell: two flights with a mid landing from the sidewalk opening down to the conduit floor, the shaft
   * walls, the soffit under the pavement beyond the opening and a lobby at the bottom.
   * hole = [x0, z0, x1, z1] (the opening cut by the streets), dir = +1 when the stairs go down towards +x.
   * exit = 'n' | 's': the side of the lobby that opens to the conduit. Returns the lobby rect and useful points.
   */
  function stairwell({ hole, dir, exit, lin, top = kit.LOT, gate = 1.5 }) {
    const [hx0, hz0, hx1, hz1] = hole, L = LIN[lin], zc = (hz0 + hz1) / 2, wid = hz1 - hz0, steps = 29, rise = (top - FLOOR) / steps, run = 0.28, n1 = 14, n2 = steps - n1, land = 1.4, lobby = 3;
    const xTop = dir > 0 ? hx0 : hx1, at = (d) => xTop + dir * d;                     // d = metres of travel from the top edge
    const d1 = n1 * run, d2 = d1 + land, d3 = d2 + n2 * run, d4 = d3 + lobby, yLand = top - n1 * rise, up = dir > 0 ? 'w' : 'e';
    const st = { name: 'concrete', color: '#8f8d88' };
    kit.stairs({ from: [at(d1), yLand, zc], dir: up, width: wid, steps: n1, rise, run, mat: st, railing: 'both' });
    kit.stairs({ from: [at(d3), FLOOR, zc], dir: up, width: wid, steps: n2, rise, run, mat: st, railing: 'both' });
    // mid landing (a solid block down to the floor, so nothing can get under the upper flight)
    const lx0 = Math.min(at(d1), at(d2)), lx1 = Math.max(at(d1), at(d2));
    core.box(M(st), (lx0 + lx1) / 2, (FLOOR + yLand) / 2, zc, lx1 - lx0, yLand - FLOOR, wid, 0, F.PY);
    core.colBox((lx0 + lx1) / 2, (FLOOR + yLand) / 2, zc, lx1 - lx0, yLand - FLOOR, wid, 0, 'concrete');
    // hazard nosing on the landing and the top step
    const hz = M('hazard_stripes');
    core.flags({ shadow: false }, () => {
      core.box(hz, at(d1) - dir * 0.06, yLand + 0.004, zc, 0.12, 0.008, wid - 0.1, 0, F.PY, 0.5);
      core.box(hz, at(d2) - dir * 0.06, yLand + 0.004, zc, 0.12, 0.008, wid - 0.1, 0, F.PY, 0.5);
    });
    // shaft: side walls from the lobby to the top, from the floor up to the underside of the pavement
    const sx0 = Math.min(xTop, at(d4)), sx1 = Math.max(xTop, at(d4)), yTop = -0.475, lob = [Math.min(at(d3), at(d4)), hz0, Math.max(at(d3), at(d4)), hz1];
    const gap = [{ a: lob[0], b: lob[2], open: true }];
    wallRun({ axis: 'x', at: hz0, from: sx0, to: sx1, y0: FLOOR, h: yTop - FLOOR - 0.25, face: 1, mat: L.wall, band: null, gaps: exit === 'n' ? gap : [] });
    wallRun({ axis: 'x', at: hz1, from: sx0, to: sx1, y0: FLOOR, h: yTop - FLOOR - 0.25, face: -1, mat: L.wall, band: null, gaps: exit === 's' ? gap : [] });
    // end wall of the lobby, lobby floor
    wallRun({ axis: 'z', at: at(d4), from: hz0, to: hz1, y0: FLOOR, h: H, face: -dir, mat: L.wall, band: L.band });
    kit.slab({ rect: lob, y: FLOOR, thick: 0.3, mat: L.floor, faces: F.PY, map: false });
    // soffit beyond the far end of the opening, then the lower lobby ceiling behind a header
    const xFar = dir > 0 ? hx1 : hx0, sof = -0.6, cm = M(L.ceil);
    kit.slab({ rect: [Math.min(xFar, at(d3)), hz0 - T, Math.max(xFar, at(d3)), hz1 + T], y: sof + 0.14, thick: 0.14, mat: L.ceil, faces: F.NY, map: false, shadow: true });
    core.box(cm, xFar + dir * 0.06, (sof + yTop) / 2, zc, 0.12, yTop - sof, wid, 0, dir > 0 ? F.NX : F.PX);                      // lip under the far kerb
    core.box(cm, at(d3) + dir * 0.125, (CEIL + sof) / 2, zc, 0.25, sof - CEIL, wid, 0, (dir > 0 ? F.NX : F.PX) | F.NY);           // header over the foot of the stairs
    kit.slab({ rect: [lob[0] - (dir < 0 ? T : 0), hz0 - (exit === 'n' ? 0 : T), lob[2] + (dir > 0 ? T : 0), hz1 + (exit === 's' ? 0 : T)], y: CEIL + 0.25, thick: 0.25, mat: L.ceil, faces: F.NY, map: false, shadow: true });
    return { lobby: lob, zc, wid, at, d1, d2, d3, d4, yLand, top: [xTop, top, zc], foot: [at(d3), FLOOR, zc], landing: [at((d1 + d2) / 2), yLand, zc], end: at(d4), dir, exit, lin: L };
  }

  return { wallRun, cell, tube, ribs, haunch, pit, onWall, stairwell, paint };
}
