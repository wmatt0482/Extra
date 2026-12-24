// Kit buildings: exterior shells with real window depth and lit panes that follow a power zone,
// storefronts, fire escapes, industrial sheds and skyline backdrops.
import { F, yawOf } from './core.js';
import { STOREY, LOT } from './solids.js';

const DEG = Math.PI / 180;
const DARK = { name: 'metal_painted', color: '#25282c', roughness: 0.5 };

/** Facade styles, keyed by the canonical facade material names (plain wall material names work too). */
export const FACADES = {
  facade_brick_apartments: { wall: 'brick_red', trim: 'concrete', bay: 2.9, win: [1.1, 1.7], sill: 0.85, row: 0, cornice: 0.2, quoins: true, ac: 0.14 },
  facade_brick_old: { wall: 'brick_dark', trim: 'concrete_dirty', bay: 3.2, win: [1.05, 1.85], sill: 0.8, row: 0, cornice: 0.28, quoins: true, ac: 0.08 },
  facade_office_glass: { wall: { name: 'metal_painted', color: '#8c959c', roughness: 0.5, metalness: 0.1 }, trim: { name: 'metal_painted', color: '#4c545b', roughness: 0.45, metalness: 0.2 }, bay: 1.8, win: [1.62, 2.5], sill: 0.45, row: 1, cornice: 0.05, depth: 0.05, lintel: false, sillTrim: false },
  facade_office_concrete: { wall: 'concrete_panel', trim: 'concrete', bay: 3.4, win: [2.5, 1.6], sill: 0.95, row: 1, cornice: 0.1, depth: 0.2 },
  facade_industrial: { wall: 'brick_dark', trim: 'concrete_dirty', bay: 4.2, win: [2.6, 2.0], sill: 1.0, row: 2, cornice: 0.1 },
  facade_stucco: { wall: 'plaster', trim: 'plaster_worn', bay: 3.3, win: [1.25, 1.5], sill: 0.95, row: 0, cornice: 0.12, ac: 0.1 },
};
const styleOf = (f) => (typeof f === 'object' && f && f.wall ? { ...FACADES.facade_brick_apartments, ...f } : FACADES[f] || { ...FACADES.facade_stucco, wall: f || 'brick_red' });

export function installBuildings(kit, core) {
  const M = (s) => core.mat(s);
  // In a wall frame (x along the wall, outside at -Z) emit an outward-facing quad with wall-continuous UVs.
  const face = (mr, xa, xb, ya, yb, z = 0, tile) => { if (xb - xa > 1e-3 && yb - ya > 1e-3) core.quad(mr, [xb, ya, z], [xa, ya, z], [xa, yb, z], [xb, yb, z], { uo: -xb, vo: ya, tile }); };
  /** Wall skin over [0, L] x [ya, yb] with rectangular holes [{ x0, x1, y0, y1 }] (sorted, not overlapping in x). */
  function skin(mr, x0, x1, ya, yb, holes) {
    let x = x0;
    for (const h of holes) { face(mr, x, h.x0, ya, yb); face(mr, h.x0, h.x1, ya, h.y0); face(mr, h.x0, h.x1, h.y1, yb); x = h.x1; }
    face(mr, x, x1, ya, yb);
  }
  /** Recess with reveals and an atlas pane at depth d. */
  function pane(mr, wallMr, h, d, uv) {
    core.quad(wallMr, [h.x1, h.y0, 0], [h.x0, h.y0, 0], [h.x0, h.y0, d], [h.x1, h.y0, d]); core.quad(wallMr, [h.x0, h.y1, 0], [h.x1, h.y1, 0], [h.x1, h.y1, d], [h.x0, h.y1, d]);
    core.quad(wallMr, [h.x0, h.y0, 0], [h.x0, h.y1, 0], [h.x0, h.y1, d], [h.x0, h.y0, d]); core.quad(wallMr, [h.x1, h.y1, 0], [h.x1, h.y0, 0], [h.x1, h.y0, d], [h.x1, h.y1, d]);
    core.quad(mr, [h.x1, h.y0, d], [h.x0, h.y0, d], [h.x0, h.y1, d], [h.x1, h.y1, d], { uv });
  }
  const winUV = (row, col) => [col / 8, 1 - (row + 1) / 4, (col + 1) / 8, 1 - row / 4];

  /** Shopfront in a wall frame over [xa, xb], ground storey height g. solid: atlas panes (shell) or real glass. */
  function shopfront(xa, xb, y0, g, o, rnd, zone, st) {
    const frame = M(o.frameMat || DARK), bulk = M(o.bulkhead || 'tiles_floor'), w = xb - xa, head = y0 + g - 0.95, sillY = y0 + 0.45, win = core.own.windows(zone);
    const door = o.door === false ? null : { width: 1.0, at: w / 2, ...(o.door || {}) }, d0 = door ? xa + door.at - door.width / 2 : 0, d1 = door ? d0 + door.width : 0;
    const solid = o.solid !== false, lit = o.lit ?? 0.5;
    // fascia with the shop name, pilasters, bulkhead
    core.box(frame, (xa + xb) / 2, head + 0.4, -0.04, w, 0.8, 0.08, 0, F.NZ | F.NY | F.PY | F.PX | F.NX);
    for (const px of [xa + 0.09, xb - 0.09]) core.box(frame, px, y0 + g / 2 - 0.2, -0.03, 0.18, g - 0.4, 0.06, 0, F.NZ | F.PX | F.NX);
    if (o.name) kit.sign({ text: o.name, pos: [(xa + xb) / 2, head + 0.4, -0.09], facing: 0, style: o.signStyle || 'shop', width: Math.min(w - 0.5, 0.5 * o.name.length + 0.6), height: 0.46, zone: o.neon ? zone : null, color: o.signColor });
    const panes = []; let x = xa + 0.18;
    const stop = (e) => { let a = x; while (e - a > 0.3) { const n = Math.max(1, Math.round((e - a) / 2.1)), pw = (e - a) / n; panes.push([a, a + pw]); a += pw; } };
    if (door) { stop(d0); x = d1; } stop(xb - 0.18);
    for (const [a, b] of panes) {
      face(bulk, a, b, y0, sillY, -0.02); core.box(frame, (a + b) / 2, sillY + 0.02, -0.03, b - a, 0.04, 0.1, 0, F.NZ | F.PY);
      const h = { x0: a, x1: b, y0: sillY, y1: head };
      if (solid) { const col = (rnd() < lit ? 4 : 0) + Math.floor(rnd() * 4); core.quad(win, [h.x1, h.y0, 0], [h.x0, h.y0, 0], [h.x0, h.y1, 0], [h.x1, h.y1, 0], { uv: winUV(3, col) }); }
      else { core.quad(M('glass'), [h.x1, h.y0, 0.02], [h.x0, h.y0, 0.02], [h.x0, h.y1, 0.02], [h.x1, h.y1, 0.02], { double: true }); core.colBox((a + b) / 2, (h.y0 + h.y1) / 2, 0.02, b - a, h.y1 - h.y0, 0.04, 0, 'glass'); core.colBox((a + b) / 2, (y0 + sillY) / 2, 0.02, b - a, sillY - y0, 0.2, 0, 'tile'); }
      core.box(frame, b, (sillY + head) / 2, -0.01, 0.05, head - sillY, 0.07, 0, F.NZ | F.PX | F.NX);
    }
    if (door) {
      const dh = Math.min(2.25, head - y0 - 0.25);
      core.box(frame, d0 + 0.03, y0 + (head - y0) / 2, 0.02, 0.06, head - y0, 0.12, 0, F.SIDES); core.box(frame, d1 - 0.03, y0 + (head - y0) / 2, 0.02, 0.06, head - y0, 0.12, 0, F.SIDES);
      core.box(frame, (d0 + d1) / 2, y0 + dh + 0.03, 0.02, door.width, 0.06, 0.12, 0, F.NZ | F.PZ | F.NY | F.PY);
      if (solid) {
        const col = Math.floor(rnd() * 4); core.quad(win, [d1 - 0.06, y0 + 0.12, 0.05], [d0 + 0.06, y0 + 0.12, 0.05], [d0 + 0.06, y0 + dh, 0.05], [d1 - 0.06, y0 + dh, 0.05], { uv: winUV(3, col) });
        core.quad(win, [d1 - 0.06, y0 + dh + 0.06, 0.05], [d0 + 0.06, y0 + dh + 0.06, 0.05], [d0 + 0.06, head, 0.05], [d1 - 0.06, head, 0.05], { uv: winUV(1, col) });
        core.box(frame, (d0 + d1) / 2, y0 + 0.06, 0.04, door.width - 0.12, 0.12, 0.04, 0, F.NZ); core.box(M('chrome'), d0 + 0.2, y0 + 1.05, 0.0, 0.03, 0.4, 0.03, 0, F.SIDES);
      } else {
        core.quad(M('glass'), [d1 - 0.06, y0 + dh + 0.06, 0.02], [d0 + 0.06, y0 + dh + 0.06, 0.02], [d0 + 0.06, head, 0.02], [d1 - 0.06, head, 0.02], { double: true });
        core.colBox((d0 + d1) / 2, (y0 + dh + head) / 2, 0.02, door.width, head - y0 - dh, 0.1, 0, 'glass');
        if (door.id) kit.door({ id: door.id, pos: [(d0 + d1) / 2, y0, 0.02], facing: 0, width: door.width - 0.12, height: dh, type: door.type || 'swing', locked: door.locked, zone: door.zone, look: 'glass', auto: door.auto });
      }
      core.box(M('steel_brushed'), (d0 + d1) / 2, y0 + 0.01, 0, door.width, 0.02, 0.3, 0, F.PY | F.NZ);
    }
    if (o.awning) {
      const am = M({ name: 'fabric', color: typeof o.awning === 'string' ? o.awning : '#6b2f2a' }), ya = head + 0.05, out = o.awningDepth ?? 1.2, yb = ya - 0.45;
      core.flags({ shadow: true }, () => { core.quad(am, [xb, yb, -out], [xa, yb, -out], [xa, ya, -0.08], [xb, ya, -0.08], { double: true }); core.quad(am, [xb, yb - 0.22, -out], [xa, yb - 0.22, -out], [xa, yb, -out], [xb, yb, -out], { double: true }); });
      for (const px of [xa + 0.05, xb - 0.05]) { core.tri(am, [px, ya, -0.08], [px, yb, -out], [px, yb, -0.08], { double: true }); kit._strut(frame, [px, yb, -0.08], [px, yb, -out], 0.025, 0.025, false); }
    }
    if (!solid) { core.colBox((xa + xb) / 2, head + 0.48, 0.0, w, 0.95, 0.25, 0, 'metal'); for (const px of [xa + 0.09, xb - 0.09]) core.colBox(px, y0 + g / 2, 0, 0.18, g, 0.25, 0, 'metal'); }
    if (st) st.push({ x0: xa, x1: xb });
  }

  /**
   * Stand-alone storefront wall from `from` to `to` (outside on the left, as kit.wall). Real glass and a real
   * door opening by default (for enterable shops); solid:true gives the closed, shell version.
   * door: { at, width, id, type, locked } or false. name, awning ('#colour' or true), neon, zone.
   */
  kit.storefront = (o) => {
    const [fx, fz] = o.from, [tx, tz] = o.to, L = Math.hypot(tx - fx, tz - fz), y0 = o.y0 ?? LOT, g = o.height ?? 3.8;
    core.push({ pos: [fx, 0, fz], rotY: Math.atan2(-(tz - fz), tx - fx) / DEG });
    shopfront(0, L, y0, g, { solid: false, ...o }, core.rng('sf' + fx + fz), o.zone ?? core.zoneDefault());
    core.box(M(o.frameMat || DARK), L / 2, y0 + g - 0.08, 0.02, L, 0.16, 0.2, 0, F.ALL);            // head beam up to the storey height
    core.pop(); core.mapLine('wall', o.from, o.to);
  };

  function facadeSide(L, y0, H, st, o) {
    const { rnd, zone, lit } = o, wall = M(st.wall), trim = M(st.trim || 'concrete'), win = core.own.windows(zone), depth = st.depth ?? 0.13;
    const g = o.groundH, upper = Math.max(0, Math.round((H - g) / STOREY)), sh = upper ? (H - g) / upper : 0;
    if (o.blank) { face(wall, 0, L, y0, y0 + H); if (rnd() < 0.7) kit.decal?.('leak', { pos: [L * (0.2 + rnd() * 0.6), y0 + H - 2, -0.02], normal: [0, 0, -1], size: [2 + rnd() * 2, 4] }); return; }
    const margin = Math.min(0.9, L * 0.12), n = Math.max(1, Math.floor((L - margin * 2) / st.bay)), bw = (L - margin * 2) / n, [ww, wh] = st.win;
    const ww2 = Math.min(ww, bw - 0.35);
    // ground storey: shopfronts and entrance doors first, ordinary windows in the bays they leave free
    const taken = [];
    for (const s of o.storefronts) { const xa = Math.max(0.15, s.at - s.width / 2), xb = Math.min(L - 0.15, s.at + s.width / 2); shopfront(xa, xb, y0, g, { ...s, solid: true }, rnd, zone, null); taken.push({ x0: xa, x1: xb, y0, y1: y0 + g - 0.25, done: true }); }
    for (const d of o.doors) { const dw = d.width ?? 1.1, xa = d.at - dw / 2, xb = d.at + dw / 2, dh = 2.3; taken.push({ x0: xa, x1: xb, y0, y1: y0 + dh + 0.5, door: d, dh }); }
    const gholes = taken.slice();
    for (let i = 0; i < n; i++) { const cx = margin + (i + 0.5) * bw, a = cx - ww2 / 2, b = cx + ww2 / 2; if (taken.some((t) => a < t.x1 + 0.3 && b > t.x0 - 0.3)) continue; const s0 = y0 + Math.max(st.sill, 1.0); gholes.push({ x0: a, x1: b, y0: s0, y1: Math.min(y0 + g - 0.45, s0 + wh), win: true }); }
    gholes.sort((a, b) => a.x0 - b.x0);
    skin(wall, 0, L, y0, y0 + g, gholes);
    for (const h of gholes) {
      if (h.done) continue;
      if (h.door) {     // recessed entrance: panelled door, transom light, step, canopy
        const dm = M({ name: 'metal_painted', color: h.door.color || ['#3a2f2a', '#26333a', '#4a1f1c', '#2b2b2e'][Math.floor(rnd() * 4)], roughness: 0.6 }), d = 0.22;
        core.quad(wall, [h.x0, h.y1, 0], [h.x1, h.y1, 0], [h.x1, h.y1, d], [h.x0, h.y1, d]); core.quad(wall, [h.x0, y0, 0], [h.x0, h.y1, 0], [h.x0, h.y1, d], [h.x0, y0, d]); core.quad(wall, [h.x1, h.y1, 0], [h.x1, y0, 0], [h.x1, y0, d], [h.x1, h.y1, d]);
        face(dm, h.x0, h.x1, y0, y0 + h.dh, d); core.box(trim, (h.x0 + h.x1) / 2, y0 + h.dh + 0.04, d - 0.02, h.x1 - h.x0, 0.08, 0.05, 0, F.NZ | F.NY | F.PY);
        core.quad(win, [h.x1, y0 + h.dh + 0.08, d], [h.x0, y0 + h.dh + 0.08, d], [h.x0, h.y1, d], [h.x1, h.y1, d], { uv: winUV(1, (rnd() < lit ? 4 : 0) + Math.floor(rnd() * 4)) });
        core.flags({ detail: true }, () => { for (const [py, ph] of [[0.25, 0.7], [1.15, 0.9]]) core.box(dm, (h.x0 + h.x1) / 2, y0 + py + ph / 2, d - 0.01, (h.x1 - h.x0) * 0.7, ph, 0.02, 0, F.NZ | F.PX | F.NX | F.PY | F.NY); core.box(M('chrome'), h.x1 - 0.14, y0 + 1.05, d - 0.03, 0.03, 0.14, 0.04, 0, F.ALL); });
        core.box(trim, (h.x0 + h.x1) / 2, y0 + 0.075 - 0.001, -0.14, h.x1 - h.x0 + 0.3, 0.15, 0.5, 0, F.NOBOTTOM); core.colBox((h.x0 + h.x1) / 2, y0 + 0.075, -0.14, h.x1 - h.x0 + 0.3, 0.15, 0.5, 0, 'concrete');
        if (h.door.canopy !== false) core.box(trim, (h.x0 + h.x1) / 2, h.y1 + 0.12, -0.3, h.x1 - h.x0 + 0.5, 0.12, 0.7, 0, F.ALL);
        if (h.door.light !== false) kit.light?.({ kind: 'wall', pos: [(h.x0 + h.x1) / 2, h.y1 - 0.02, -0.12], facing: 0, zone, intensity: 14, range: 7 });
        continue;
      }
      pane(win, wall, h, depth, winUV(st.row, (rnd() < lit * 0.6 ? 4 : 0) + Math.floor(rnd() * 4)));
      if (st.sillTrim !== false) core.box(trim, (h.x0 + h.x1) / 2, h.y0 - 0.03, -0.04, h.x1 - h.x0 + 0.16, 0.06, 0.1, 0, F.NOBOTTOM | F.NY);
      if (st.lintel !== false) core.box(trim, (h.x0 + h.x1) / 2, h.y1 + 0.1, -0.008, h.x1 - h.x0 + 0.22, 0.2, 0.016, 0, F.NZ | F.NY | F.PY | F.PX | F.NX);
    }
    // base course and belt course
    let bx = 0; for (const t of [...gholes.filter((h) => !h.win).sort((a, b) => a.x0 - b.x0), null]) { const xe = t ? t.x0 : L; if (xe - bx > 0.05) core.box(trim, (bx + xe) / 2, y0 + 0.3, -0.02, xe - bx, 0.6, 0.04, 0, F.NZ | F.PY | F.PX | F.NX); if (t) bx = t.x1; }
    if (upper) core.box(trim, L / 2, y0 + g, -0.035, L + 0.07, 0.16, 0.07, 0, F.NZ | F.PY | F.NY | F.PX | F.NX);
    // upper storeys
    for (let s = 0; s < upper; s++) {
      const ya = y0 + g + s * sh, holes = [];
      for (let i = 0; i < n; i++) { const cx = margin + (i + 0.5) * bw, hh = Math.min(wh, sh - st.sill - 0.35); holes.push({ x0: cx - ww2 / 2, x1: cx + ww2 / 2, y0: ya + st.sill, y1: ya + st.sill + hh }); }
      skin(wall, 0, L, ya, ya + sh, holes);
      for (const h of holes) {
        pane(win, wall, h, depth, winUV(st.row, (rnd() < lit ? 4 : 0) + Math.floor(rnd() * 4)));
        if (st.sillTrim !== false) core.box(trim, (h.x0 + h.x1) / 2, h.y0 - 0.03, -0.04, h.x1 - h.x0 + 0.16, 0.06, 0.1, 0, F.NOBOTTOM | F.NY);
        if (st.lintel !== false) core.box(trim, (h.x0 + h.x1) / 2, h.y1 + 0.1, -0.008, h.x1 - h.x0 + 0.22, 0.2, 0.016, 0, F.NZ | F.NY | F.PY | F.PX | F.NX);
        if (st.ac && rnd() < st.ac) core.flags({ detail: true }, () => { core.box(M({ name: 'metal_painted', color: '#b9b7ae', roughness: 0.7 }), (h.x0 + h.x1) / 2, h.y0 + 0.2, -0.16, 0.62, 0.4, 0.36, 0, F.ALL); core.box(M(DARK), (h.x0 + h.x1) / 2, h.y0 + 0.2, -0.345, 0.5, 0.3, 0.01, 0, F.NZ); });
        if (rnd() < 0.1) kit.decal?.('leak', { pos: [(h.x0 + h.x1) / 2, h.y0 - 0.9, -0.012], normal: [0, 0, -1], size: [1.0 + rnd() * 0.5, 1.7], opacity: 0.7 });
      }
    }
    // cornice, quoins, downpipe, grime at the foot
    if (st.cornice) { const c = st.cornice; core.box(trim, L / 2, y0 + H - 0.14, -c / 2, L + c * 2, 0.28, c, 0, F.NZ | F.PY | F.NY | F.PX | F.NX); core.box(trim, L / 2, y0 + H - 0.36, -c * 0.3, L + c, 0.16, c * 0.6, 0, F.NZ | F.NY | F.PX | F.NX); }
    if (st.quoins) for (const px of [0.2, L - 0.2]) core.box(trim, px, y0 + g + (H - g) / 2 - 0.2, -0.015, 0.4, H - g - 0.5, 0.03, 0, F.NZ | F.PX | F.NX);
    if (o.pipe) core.flags({ detail: true }, () => { const px = L - 0.55; core.cyl(M(DARK), [px, y0, -0.09], [px, y0 + H - 0.5, -0.09], 0.05, 0.05, { segs: 6, caps: 0 }); core.box(M(DARK), px, y0 + H - 0.4, -0.1, 0.2, 0.22, 0.16, 0, F.ALL); for (let yy = y0 + 1; yy < y0 + H - 1; yy += 2.6) core.box(M(DARK), px, yy, -0.07, 0.14, 0.04, 0.12, 0, F.ALL); });
    for (let gx = 1.5 + rnd() * 3; gx < L - 1.5; gx += 5 + rnd() * 6) kit.decal?.('grime', { pos: [gx, y0 + 0.55, -0.045], normal: [0, 0, -1], size: [3 + rnd() * 2, 1.1], opacity: 0.55 });
  }

  /**
   * Exterior building shell: facades with recessed, zone-lit windows, base course, belt course, cornice,
   * parapet, roof and rooftop clutter. Solid (not enterable): combine with kit.room for interiors.
   * @param {object} o
   * @param {number[]} o.rect footprint [x0, z0, x1, z1]
   * @param {number} [o.height] total height in metres (or `storeys`)
   * @param {string|object} [o.facade] style name (facade_brick_apartments, facade_brick_old, facade_office_glass,
   *   facade_office_concrete, facade_industrial, facade_stucco), a wall material name, or a style object
   * @param {string} [o.zone] power zone that lights the windows (default: the sector's)
   * @param {object} [o.ground] { height, storefronts:[{ side, at, width, name, awning, neon }], doors:[{ side, at, width }] }
   * @param {object} [o.sides] per side 'blank' (party wall, no windows) or false (not built), for example { w:false, n:'blank' }
   * @param {boolean|number} [o.parapet] parapet height (default 0.9; false for none)
   * @param {boolean} [o.rooftop] rooftop clutter (default true)
   * @param {number} [o.lit] fraction of windows lit when powered (default 0.4)
   * @returns {{ rect:number[], y0:number, roofY:number, height:number }}
   */
  kit.building = (o) => {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? LOT, st = styleOf(o.facade), ground = o.ground || {};
    const gH = ground.height ?? ((ground.storefronts || []).length ? 3.9 : STOREY);
    const H = o.height ?? gH + ((o.storeys ?? 3) - 1) * STOREY, zone = o.zone === undefined ? core.zoneDefault() : o.zone;
    const rnd = core.rng(o.seed ?? `b${x0},${z0}`), sides = o.sides || {}, lit = o.lit ?? 0.4;
    const S = { n: { from: [x0, z0], to: [x1, z0], conv: (a) => a }, e: { from: [x1, z0], to: [x1, z1], conv: (a) => a }, s: { from: [x1, z1], to: [x0, z1], conv: (a) => x1 - x0 - a }, w: { from: [x0, z1], to: [x0, z0], conv: (a) => z1 - z0 - a } };
    let first = true;
    for (const k of 'nesw') {
      if (sides[k] === false) continue;
      const s = S[k], L = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
      core.push({ pos: [s.from[0], 0, s.from[1]], rotY: Math.atan2(-(s.to[1] - s.from[1]), s.to[0] - s.from[0]) / DEG });
      facadeSide(L, y0, H, st, { rnd, zone, lit, groundH: gH, blank: sides[k] === 'blank', pipe: first || rnd() < 0.5,
        storefronts: (ground.storefronts || []).filter((f) => (f.side || 's') === k).map((f) => ({ ...f, at: s.conv(f.at ?? L / 2), width: f.width ?? Math.min(L - 1, 6) })),
        doors: (ground.doors || []).filter((f) => (f.side || 's') === k).map((f) => ({ ...f, at: s.conv(f.at ?? L / 2) })) });
      core.pop(); first = false;
    }
    if (o.collide !== false) core.colBox((x0 + x1) / 2, y0 + H / 2, (z0 + z1) / 2, x1 - x0, H, z1 - z0, 0, core.surfaceOf(st.wall));
    core.mapRect('building', x0, z0, x1, z1);
    // roof
    const ph = o.parapet === false ? 0 : typeof o.parapet === 'number' ? o.parapet : 0.9, roofMat = o.roof && o.roof !== 'flat' ? o.roof : 'roof_tar';
    core.flags({ shadow: true }, () => core.box(M(roofMat), (x0 + x1) / 2, y0 + H - 0.1, (z0 + z1) / 2, x1 - x0 - 0.02, 0.2, z1 - z0 - 0.02, 0, F.PY));
    if (ph) kit.parapet({ rect: [x0, z0, x1, z1], y: y0 + H, height: ph, mat: st.wall, sides: 'nesw'.split('').filter((k) => sides[k] !== false).join('') });
    if (o.rooftop !== false) rooftop([x0 + 1, z0 + 1, x1 - 1, z1 - 1], y0 + H, rnd, zone, H);
    return { rect: o.rect, y0, roofY: y0 + H, height: H };
  };

  /** Rooftop clutter: stair bulkhead, condensers, vents, a water tank on taller blocks, an antenna. */
  function rooftop(rect, y, rnd, zone, H) {
    const [x0, z0, x1, z1] = rect, w = x1 - x0, d = z1 - z0; if (w < 4 || d < 4) return;
    const px = () => x0 + 1 + rnd() * (w - 2), pz = () => z0 + 1 + rnd() * (d - 2), ac = M({ name: 'metal_painted', color: '#9da19f', roughness: 0.6 }), dark = M(DARK);
    if (w > 7 && d > 7) { const bx = x0 + 2 + rnd() * (w - 4), bz = z0 + 2 + rnd() * (d - 4); kit.box({ size: [3, 2.5, 3.4], pos: [bx, y, bz], mat: 'concrete_block' }); core.box(M('concrete'), bx, y + 2.56, bz, 3.3, 0.12, 3.7, 0, F.ALL); core.box(dark, bx, y + 1.05, bz + 1.71, 0.9, 2.1, 0.03, 0, F.PZ | F.PX | F.NX | F.PY); }
    const n = Math.min(5, Math.floor((w * d) / 40));
    for (let i = 0; i < n; i++) {
      const ax = px(), az = pz(), r = rnd();
      if (r < 0.5) { core.box(ac, ax, y + 0.55, az, 1.3, 0.9, 0.9, 0, F.NOBOTTOM); core.box(dark, ax, y + 1.005, az, 0.9, 0.01, 0.7, 0, F.PY); core.box(dark, ax, y + 0.05, az, 1.1, 0.1, 0.7, 0, F.SIDES); core.colBox(ax, y + 0.5, az, 1.3, 1, 0.9, 0, 'metal'); }
      else if (r < 0.8) { core.cyl(ac, [ax, y, az], [ax, y + 0.7, az], 0.16, 0.16, { segs: 8, caps: 0 }); core.cyl(ac, [ax, y + 0.7, az], [ax, y + 0.85, az], 0.3, 0.12, { segs: 8, caps: 2 }); }
      else { core.box(ac, ax, y + 0.25, az, 2.2, 0.5, 0.5, 0, F.NOBOTTOM); core.colBox(ax, y + 0.25, az, 2.2, 0.5, 0.5, 0, 'metal'); }
    }
    if (H > 15 && rnd() < 0.6) { const tx = px(), tz = pz(); for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) core.box(dark, tx + a, y + 1.1, tz + b, 0.12, 2.2, 0.12, 0, F.SIDES); kit.cylinder({ pos: [tx, y + 2.2, tz], radius: 1.4, height: 2.6, mat: 'wood_planks', segs: 14, collide: false }); core.cyl(M('metal_rust'), [tx, y + 4.8, tz], [tx, y + 5.6, tz], 1.5, 0.05, { segs: 14, caps: 0 }); core.colBox(tx, y + 2.4, tz, 2.4, 4.8, 2.4, 0, 'wood'); }
    if (rnd() < 0.5) { const ax = px(), az = pz(), ah = 3 + rnd() * 4; core.cyl(dark, [ax, y, az], [ax, y + ah, az], 0.03, 0.015, { segs: 5, caps: 0 }); for (let k = 0; k < 3; k++) core.box(dark, ax, y + ah - 0.4 - k * 0.5, az, 0.9 - k * 0.2, 0.02, 0.02, 0, F.ALL); if (H > 20) kit.light?.({ kind: 'beacon', pos: [ax, y + ah + 0.1, az], always: true, color: 0xff2a1a, pool: false, virtual: false }); }
  }

  /**
   * Fire escape on a wall. `pos` = point on the wall at ground level (centre of the escape), `facing` = the
   * wall's outward yaw. storeys = number of platforms. Walkable stairs between platforms, a drop ladder to the
   * ground and (roof:true) a ladder from the top platform to the roof.
   * @returns {{ platforms:number[][], top:number[] }} world positions of each platform centre
   */
  kit.fireEscape = (o) => {
    const n = o.storeys ?? 3, sh = o.storeyHeight ?? STOREY, y1 = o.first ?? sh, W = o.width ?? 5.6, D = 2.0, hw = W / 2, st = M(o.mat || { name: 'metal_painted', color: '#23272b', roughness: 0.6 }), deck = M('metal_grate');
    const sx0 = -hw + 0.75, sx1 = hw - 0.75, out = [];
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    const plate = (xa, xb, za, zb, y) => { core.quad(deck, [xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb], { double: true }); core.colBox((xa + xb) / 2, y - 0.04, (za + zb) / 2, xb - xa, 0.08, Math.abs(zb - za), 0, 'grate'); };
    for (let k = 0; k < n; k++) {
      const y = y1 + k * sh, last = k === n - 1;
      plate(-hw, hw, 0, -1.0, y); plate(-hw, sx0, -1.0, -D, y); plate(sx1, hw, -1.0, -D, y);
      if (k === 0) plate(sx0, sx1, -1.0, -D, y);           // nothing arrives from below: full deck
      for (const z of [0, -D]) kit._strut(st, [-hw, y - 0.08, z], [hw, y - 0.08, z], 0.05, 0.16);
      for (const x of [-hw, hw, sx0, sx1]) kit._strut(st, [x, y - 0.08, 0], [x, y - 0.08, -D], 0.05, 0.14, false);
      for (const x of [-hw + 0.1, hw - 0.1]) kit._strut(st, [x, y - 0.1, -D + 0.1], [x, y - 1.1, 0], 0.04, 0.04, false);   // wall brackets
      if (k === 0 && o.ladder !== false) { kit.railing({ path: [[-hw, y, 0], [-hw, y, -D], [hw - 0.85, y, -D]], height: 1.05, style: 'bars', mat: st }); kit.railing({ path: [[hw, y, -D], [hw, y, 0]], height: 1.05, style: 'bars', mat: st }); }
      else kit.railing({ path: [[-hw, y, 0], [-hw, y, -D], [hw, y, -D], [hw, y, 0]], height: 1.05, style: 'bars', mat: st });
      if (k > 0) kit.railing({ path: [[sx0 + 0.9, y, -1.0], [sx1, y, -1.0]], height: 1.05, mat: st });
      if (!last) kit.stairs({ from: [sx0, y, -1.5], dir: -90, width: 0.9, height: sh, run: (sx1 - sx0) / Math.round(sh / 0.2), steps: Math.round(sh / 0.2), open: true, railing: 'both', frameMat: st, railMat: st });
      out.push(core.P([0, y, -0.5]));
    }
    if (o.ladder !== false) kit.ladder({ pos: [hw - 0.4, o.groundY ?? 0, -D - 0.02], height: y1 - (o.groundY ?? 0), facing: 0, mat: st });
    let top = out[out.length - 1];
    if (o.roof) { const ry = typeof o.roof === 'number' ? o.roof : y1 + (n - 1) * sh + sh; kit.ladder({ pos: [-hw + 0.5, y1 + (n - 1) * sh, 0], height: ry - (y1 + (n - 1) * sh) + 0.9, facing: 0, mat: st }); top = core.P([-hw + 0.5, ry, 0.6]); }
    core.pop();
    return { platforms: out, top };
  };

  /**
   * Industrial shed you can enter: portal frames, clad walls on a block dado, gable roof, big doors, clerestory
   * windows that light with the zone, high-bay lamps.
   * @param {object} o { rect, height (eaves, default 7), roof:{ height, mat }, wall, bays, doors:[{ side, at, width, height, type, id, locked, zone }], zone, floor, lights }
   * @returns {{ inner:number[], y0:number, eaves:number }}
   */
  kit.shed = (o) => {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? LOT, H = o.height ?? 7, zone = o.zone === undefined ? core.zoneDefault() : o.zone, t = 0.2;
    const wall = o.wall || 'corrugated_steel', inner = o.wallIn || wall, alongX = x1 - x0 >= z1 - z0, L = alongX ? x1 - x0 : z1 - z0, Wd = alongX ? z1 - z0 : x1 - x0;
    const bays = o.bays ?? Math.max(2, Math.round(L / 6)), rise = o.roof?.height ?? Math.max(1.5, Wd * 0.14), steel = M({ name: 'metal_painted', color: '#3d4a52', roughness: 0.6 }), win = core.own.windows(zone), rnd = core.rng('shed' + x0 + z0);
    const sides = { n: [[x0, z0 + t / 2], [x1, z0 + t / 2], (a) => a], e: [[x1 - t / 2, z0 + t], [x1 - t / 2, z1 - t], (a) => a - t], s: [[x1, z1 - t / 2], [x0, z1 - t / 2], (a) => x1 - x0 - a], w: [[x0 + t / 2, z1 - t], [x0 + t / 2, z0 + t], (a) => z1 - z0 - t - a] };
    const yawS = { n: 0, e: -90, s: 180, w: 90 };
    for (const k of 'nesw') {
      const [from, to, conv] = sides[k], doors = (o.doors || []).filter((d) => d.side === k), wl = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const ops = doors.map((d) => ({ at: conv(d.at), width: d.width ?? 4, height: d.height ?? 4.2, sill: 0, type: 'open', lintel: false }));
      kit.wall({ from, to, y0, height: H, thick: t, mat: wall, matBack: inner, openings: ops, ends: false, top: false, base: { height: 1.1, mat: 'concrete_block', out: 0.04 } });
      core.push({ pos: [from[0], 0, from[1]], rotY: Math.atan2(-(to[1] - from[1]), to[0] - from[0]) / DEG });
      for (const p of ops) { const fm = M({ name: 'hazard_stripes' }); for (const sx of [p.at - p.width / 2 - 0.08, p.at + p.width / 2 + 0.08]) core.box(fm, sx, y0 + p.height / 2, 0, 0.16, p.height, t + 0.08, 0, F.SIDES, 0.5); core.box(steel, p.at, y0 + p.height + 0.15, 0, p.width + 0.32, 0.3, t + 0.1, 0, F.ALL); }
      // clerestory band: opaque lit panes outside and in
      const isLong = (k === 'n' || k === 's') === alongX;
      if (o.windows !== false && isLong && H > 5) { const nb = Math.max(1, Math.round(wl / 3.2)), bw = wl / nb; for (let i = 0; i < nb; i++) { if (rnd() < 0.15) continue; const a = i * bw + 0.5, b = (i + 1) * bw - 0.5, ya = y0 + H - 2.1, yb = y0 + H - 0.6, uv = winUV(2, (rnd() < 0.55 ? 4 : 0) + Math.floor(rnd() * 4)); core.quad(win, [b, ya, -t / 2 - 0.01], [a, ya, -t / 2 - 0.01], [a, yb, -t / 2 - 0.01], [b, yb, -t / 2 - 0.01], { uv }); core.quad(win, [a, ya, t / 2 + 0.01], [b, ya, t / 2 + 0.01], [b, yb, t / 2 + 0.01], [a, yb, t / 2 + 0.01], { uv }); } }
      for (let gx = 2; gx < wl - 2; gx += 6 + rnd() * 5) { kit.decal?.('leak', { pos: [gx, y0 + H - 1.6, -t / 2 - 0.015], normal: [0, 0, -1], size: [1.5 + rnd(), 3.2], opacity: 0.6 }); kit.decal?.('grime', { pos: [gx + 2, y0 + 0.6, -t / 2 - 0.06], normal: [0, 0, -1], size: [4, 1.2], opacity: 0.6 }); }
      core.pop();
      for (const d of doors) if (d.id) { const px = k === 'n' || k === 's' ? x0 + d.at : k === 'e' ? x1 - t / 2 : x0 + t / 2, pz = k === 'e' || k === 'w' ? z0 + d.at : k === 'n' ? z0 + t / 2 : z1 - t / 2; kit.door({ id: d.id, pos: [px, y0, pz], facing: yawS[k], width: d.width ?? 4, height: d.height ?? 4.2, type: d.type || 'rollup', locked: d.locked, zone: d.zone }); }
    }
    kit.slab({ rect: o.rect, y: y0, thick: 0.3, mat: o.floor || 'concrete_floor', map: 'interior' });
    kit.roof({ rect: o.rect, y: y0 + H, type: o.roof?.type || 'gable', height: rise, axis: alongX ? 'x' : 'z', mat: o.roof?.mat || 'corrugated_steel', gable: wall, overhang: 0.4, zone });
    // portal frames
    core.push({ pos: [(x0 + x1) / 2, y0, (z0 + z1) / 2], rotY: alongX ? 0 : 90 });
    const hl = L / 2 - t - 0.15, hwd = Wd / 2 - t - 0.14;
    for (let i = 0; i <= bays; i++) {
      const fx = -hl + (2 * hl * i) / bays;
      for (const sz of [-hwd, hwd]) { kit.beam({ from: [fx, 0, sz], to: [fx, H - 0.05, sz], size: [0.2, 0.26], profile: 'I', mat: steel }); core.colBox(fx, H / 2, sz, 0.22, H, 0.28, 0, 'metal'); kit.beam({ from: [fx, H - 0.2, sz], to: [fx, H + rise - 0.25, 0], size: [0.18, 0.3], profile: 'I', mat: steel }); }
      if (o.lights !== false && i < bays) kit.light?.({ kind: 'highbay', pos: [fx + hl / bays, H - 0.6, 0], zone });
    }
    for (const sz of [-hwd, hwd]) { kit._strut(steel, [-hl, H - 0.4, sz], [hl, H - 0.4, sz], 0.12, 0.16); for (const fx of [-hl, hl - (2 * hl) / bays]) { kit._strut(steel, [fx, 0.3, sz], [fx + (2 * hl) / bays, H - 0.6, sz], 0.05, 0.05, false); kit._strut(steel, [fx, H - 0.6, sz], [fx + (2 * hl) / bays, 0.3, sz], 0.05, 0.05, false); } }
    core.pop();
    return { inner: [x0 + t, z0 + t, x1 - t, z1 - t], y0, eaves: y0 + H };
  };

  /**
   * Distant skyline block: an unlit-side, window-speckled box that stays lit (the rest of the city has power).
   * @param {{rect:number[], height:number, y0?:number, variant?:number, collide?:boolean, beacon?:boolean}} o
   */
  kit.backdrop = (o) => {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? 0, H = o.height ?? 40, mr = core.own.skyline(o.variant ?? 0);
    core.flags({ shadow: false }, () => { core.box(mr, (x0 + x1) / 2, y0 + H / 2, (z0 + z1) / 2, x1 - x0, H, z1 - z0, 0, F.SIDES); core.box(M('roof_tar'), (x0 + x1) / 2, y0 + H - 0.05, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 0, F.PY); });
    if (o.collide) core.colBox((x0 + x1) / 2, y0 + H / 2, (z0 + z1) / 2, x1 - x0, H, z1 - z0, 0, 'concrete');
    if (o.beacon) kit.light?.({ kind: 'beacon', pos: [(x0 + x1) / 2, y0 + H + 1.5, (z0 + z1) / 2], always: true, color: 0xff2a1a, pool: false, virtual: false });
    core.mapRect('backdrop', x0, z0, x1, z1);
  };
}
