// Kit solids: boxes, slabs, walls with openings, rooms, stairs, ramps, railings, fences, ladders, pipes,
// cylinders, roofs, catwalks, columns and beams. Every function takes local-frame metres and writes
// batched render geometry plus simplified collision.
import * as THREE from 'three';
import { F, yawOf } from './core.js';

const DEG = Math.PI / 180;
export const STOREY = 3.2, DOOR_W = 0.9, DOOR_H = 2.1, KERB = 0.15, LOT = 0.15;
const DARK_STEEL = { name: 'metal_painted', color: '#2b2f33', roughness: 0.55 };
const GALV = { name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.7 };

export function installSolids(kit, core) {
  const M = (s) => core.mat(s);

  /** Box-section member between two points (w across, h tall). Used for rails, stringers, rafters, cables. */
  function strut(mr, a, b, w, h, caps = true) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const len = Math.hypot(dx, dy, dz); if (len < 1e-5) return;
    dx /= len; dy /= len; dz /= len;
    let sx, sy = 0, sz; const hl = Math.hypot(dx, dz);
    if (hl < 1e-3) { sx = 1; sz = 0; } else { sx = dz / hl; sz = -dx / hl; }
    const ux = dy * sz - dz * sy, uy = dz * sx - dx * sz, uz = dx * sy - dy * sx;
    const c = (p, i, j) => [p[0] + sx * w * i + ux * h * j, p[1] + sy * w * i + uy * h * j, p[2] + sz * w * i + uz * h * j];
    const A = [c(a, -0.5, -0.5), c(a, 0.5, -0.5), c(a, 0.5, 0.5), c(a, -0.5, 0.5)], B = [c(b, -0.5, -0.5), c(b, 0.5, -0.5), c(b, 0.5, 0.5), c(b, -0.5, 0.5)];
    core.quad(mr, A[3], B[3], B[2], A[2]); core.quad(mr, A[0], A[1], B[1], B[0]); core.quad(mr, A[1], A[2], B[2], B[1]); core.quad(mr, A[0], B[0], B[3], A[3]);
    if (caps) { core.quad(mr, A[0], A[3], A[2], A[1]); core.quad(mr, B[0], B[1], B[2], B[3]); }
  }
  kit._strut = strut;
  const p3 = (p, y = 0) => (p.length === 2 ? [p[0], y, p[1]] : p);
  const mapKind = (mr) => (mr.surface === 'asphalt' ? 'road' : mr.surface === 'water' ? 'water' : ['grass', 'dirt', 'gravel'].includes(mr.surface) ? 'ground' : 'pave');

  /**
   * Box. `pos` is the centre of the base (x, bottom y, z) unless center:true. rotY in degrees.
   * @param {{size:number[], pos:number[], rotY?:number, mat?:any, tile?:number, collide?:boolean, surface?:string, center?:boolean, faces?:number}} o
   */
  kit.box = (o) => {
    const [w, h, d] = o.size, [x, y, z] = o.pos, mr = M(o.mat || 'concrete'), cy = o.center ? y : y + h / 2, rot = yawOf(o.rotY || 0) * DEG;
    core.box(mr, x, cy, z, w, h, d, rot, o.faces ?? F.ALL, o.tile);
    if (o.collide !== false) core.colBox(x, cy, z, w, h, d, rot, o.surface || mr.surface);
  };

  /** Rectangles left after cutting holes out of a rect. */
  function cut(rect, holes) {
    let rs = [rect];
    for (const h of holes || []) {
      const next = [];
      for (const [x0, z0, x1, z1] of rs) {
        const hx0 = Math.max(x0, h[0]), hz0 = Math.max(z0, h[1]), hx1 = Math.min(x1, h[2]), hz1 = Math.min(z1, h[3]);
        if (hx0 >= hx1 || hz0 >= hz1) { next.push([x0, z0, x1, z1]); continue; }
        if (z0 < hz0) next.push([x0, z0, x1, hz0]); if (hz1 < z1) next.push([x0, hz1, x1, z1]);
        if (x0 < hx0) next.push([x0, hz0, hx0, hz1]); if (hx1 < x1) next.push([hx1, hz0, x1, hz1]);
      }
      rs = next;
    }
    return rs;
  }
  kit._cut = cut;
  /**
   * Horizontal slab. rect = [x0, z0, x1, z1], `y` is the top surface. holes: [[x0, z0, x1, z1], ...].
   * @param {{rect:number[], y?:number, thick?:number, mat?:any, holes?:number[][], collide?:boolean, surface?:string, faces?:number, map?:string|false, tile?:number}} o
   */
  kit.slab = (o) => {
    const y = o.y ?? 0, t = o.thick ?? 0.2, mr = M(o.mat || 'concrete');
    for (const [x0, z0, x1, z1] of cut(o.rect, o.holes)) {
      if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4) continue;
      core.flags({ shadow: o.shadow ?? y - t > 0.6 }, () => core.box(mr, (x0 + x1) / 2, y - t / 2, (z0 + z1) / 2, x1 - x0, t, z1 - z0, 0, o.faces ?? F.ALL, o.tile));
      if (o.collide !== false) core.colBox((x0 + x1) / 2, y - t / 2, (z0 + z1) / 2, x1 - x0, t, z1 - z0, 0, o.surface || mr.surface);
      if (o.map !== false && (o.map || Math.abs(y) < 0.6)) core.mapRect(o.map || mapKind(mr), x0, z0, x1, z1);
    }
  };
  /** Ground for a lot: a slab whose top is the lot level (0.15, flush with the sidewalks) unless y is given. */
  kit.ground = (o) => kit.slab({ y: LOT, thick: 0.5, mat: 'concrete', ...o });

  /**
   * Wall from `from` to `to` ([x, z] centre line). The outside face (`mat`) is on the LEFT as you walk from
   * `from` to `to`: trace footprints clockwise on the map (north up) and outsides face out. `matBack` is the inside.
   * openings: [{ at (m along the wall to the opening's centre), width, height, sill, type:'door'|'window'|'open', frame, glass, lintel }].
   * Windows get a frame, glass, sill and lintel; doors get a frame and threshold, unless trim:false.
   * @returns {{length:number, yaw:number}}
   */
  kit.wall = (o) => {
    const [fx, fz] = o.from, [tx, tz] = o.to, y0 = o.y0 ?? 0, H = o.height ?? STOREY, t = o.thick ?? 0.25;
    const mrF = M(o.mat || 'brick_red'), mrB = M(o.matBack || o.mat || 'brick_red'), L = Math.hypot(tx - fx, tz - fz);
    if (L < 1e-3) return { length: 0, yaw: 0 };
    const yaw = Math.atan2(-(tz - fz), tx - fx) / DEG, trim = o.trim !== false, coll = o.collide !== false;
    const ops = (o.openings || []).map((p) => ({ sill: 0, height: DOOR_H, width: DOOR_W, ...p })).map((p) => ({ ...p, x0: Math.max(0, p.at - p.width / 2), x1: Math.min(L, p.at + p.width / 2), y1: Math.min(H, p.sill + p.height), type: p.type || (p.sill > 0.05 ? 'window' : 'door') })).sort((a, b) => a.x0 - b.x0);
    const ends = o.ends ?? true, top = o.top ?? true;
    core.push({ pos: [fx, 0, fz], rotY: yaw });
    const piece = (x0, x1, ya, yb, faces) => {
      if (x1 - x0 < 1e-3 || yb - ya < 1e-3) return;
      const cx = (x0 + x1) / 2, cy = y0 + (ya + yb) / 2, w = x1 - x0, h = yb - ya;
      core.box(mrF, cx, cy, 0, w, h, t, 0, F.NZ); core.box(mrB, cx, cy, 0, w, h, t, 0, F.PZ);
      if (faces) core.box(mrF, cx, cy, 0, w, h, t, 0, faces);
      if (coll) core.colBox(cx, cy, 0, w, h, t, 0, mrF.surface);
    };
    let x = 0;
    for (let i = 0; i <= ops.length; i++) {
      const p = ops[i], xe = p ? p.x0 : L;
      const faces = (top ? F.PY : 0) | ((i > 0 || ends) ? F.NX : 0) | ((p || ends) ? F.PX : 0);
      piece(x, xe, 0, H, faces);
      if (!p) break;
      piece(p.x0, p.x1, 0, p.sill, F.PY); piece(p.x0, p.x1, p.y1, H, F.NY | (top ? F.PY : 0));
      x = p.x1;
    }
    if (trim) for (const p of ops) openingTrim(p, y0, t, o);
    if (o.base) {
      const b = { height: 0.5, mat: 'concrete', out: 0.03, ...(o.base === true ? {} : o.base) }, mrb = M(b.mat); let bx = 0;
      for (const p of [...ops.filter((q) => q.sill < b.height), null]) { const xe = p ? p.x0 : L; if (xe - bx > 0.02) core.box(mrb, (bx + xe) / 2, y0 + b.height / 2, -t / 2 - b.out / 2, xe - bx, b.height, b.out, 0, F.NZ | F.PY | F.PX | F.NX); if (p) bx = p.x1; }
    }
    if (o.cap) { const c = { mat: 'concrete', over: 0.04, height: 0.07, ...(o.cap === true ? {} : o.cap) }; core.box(M(c.mat), L / 2, y0 + H + c.height / 2, 0, L + c.over * 2, c.height, t + c.over * 2, 0, F.ALL); }
    core.pop();
    if (o.map !== false && y0 > -1 && y0 < 1.2) core.mapLine('wall', o.from, o.to);
    return { length: L, yaw };
  };
  function openingTrim(p, y0, t, o) {
    const w = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2, ya = y0 + p.sill, yb = y0 + p.y1, h = yb - ya;
    const frame = M(p.frameMat || o.frameMat || DARK_STEEL), stone = M(p.sillMat || o.sillMat || 'concrete');
    if (p.type === 'open') { if (p.lintel) core.box(stone, cx, yb + 0.09, -t / 2 - 0.008, w + 0.3, 0.18, 0.016, 0, F.NZ | F.PX | F.NX | F.PY | F.NY); return; }
    if (p.frame !== false) core.flags({ detail: true }, () => {
      const fw = p.type === 'door' ? 0.06 : 0.05, fd = p.type === 'door' ? t + 0.03 : 0.08, fz = p.type === 'door' ? 0 : -t / 2 + 0.09;
      core.box(frame, p.x0 + fw / 2, ya + h / 2, fz, fw, h, fd, 0, F.SIDES); core.box(frame, p.x1 - fw / 2, ya + h / 2, fz, fw, h, fd, 0, F.SIDES);
      core.box(frame, cx, yb - fw / 2, fz, w - fw * 2, fw, fd, 0, F.NZ | F.PZ | F.NY);
      if (p.type === 'window') {
        core.box(frame, cx, ya + fw / 2, fz, w - fw * 2, fw, fd, 0, F.NZ | F.PZ | F.PY);
        if (p.mullions !== false) { if (w > 1.0) core.box(frame, cx, ya + h / 2, fz, 0.035, h - fw * 2, 0.05, 0, F.SIDES); if (h > 1.0) core.box(frame, cx, ya + h * 0.55, fz, w - fw * 2, 0.035, 0.05, 0, F.NZ | F.PZ | F.PY | F.NY); }
      } else core.box(M(GALV), cx, y0 + 0.008, 0, w, 0.016, t + 0.04, 0, F.PY | F.NZ | F.PZ);
    });
    if (p.type === 'window') {
      if (p.glass !== false) {
        const g = M(p.glass && p.glass !== true ? p.glass : 'glass'), z = -t / 2 + 0.09;
        core.quad(g, [p.x0, ya, z], [p.x1, ya, z], [p.x1, yb, z], [p.x0, yb, z], { double: true });
        if (o.collide !== false) core.colBox(cx, ya + h / 2, z, w, h, 0.03, 0, 'glass');
      }
      if (p.sillTrim !== false) { core.box(stone, cx, ya - 0.03, -t / 2 - 0.035, w + 0.14, 0.06, 0.09, 0, F.NOBOTTOM | F.NY); core.box(M('wood_planks'), cx, ya - 0.015, t / 2 + 0.02, w + 0.06, 0.03, 0.06, 0, F.ALL); }
    }
    if (p.lintel !== false) core.box(stone, cx, yb + 0.09, -t / 2 - 0.008, w + 0.24, 0.18, 0.016, 0, F.NZ | F.PX | F.NX | F.PY | F.NY);
  }

  /**
   * Enterable room: four walls, floor, ceiling, baseboards, with door and window openings.
   * rect is the OUTER footprint; `at` on a door or window is metres from the rect's west edge (sides n, s)
   * or north edge (sides e, w). A door with an `id` also becomes a working kit.door.
   * wall: 'name' or { out, in, thick }. open: sides with no wall at all, for example ['s'].
   * @returns {{ inner:number[], y0:number, top:number, thick:number }}
   */
  kit.room = (o) => {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? LOT, H = o.height ?? STOREY;
    const w = typeof o.wall === 'object' && !o.wall?.isMaterial && (o.wall.out || o.wall.in) ? o.wall : { out: o.wall || 'drywall', in: o.wall || 'drywall' };
    const t = w.thick ?? 0.25, open = o.open || [], h = t / 2;
    const sides = {
      n: { from: [x0, z0 + h], to: [x1, z0 + h], conv: (at) => at, yaw: 0 },
      e: { from: [x1 - h, z0 + t], to: [x1 - h, z1 - t], conv: (at) => at - t, yaw: -90 },
      s: { from: [x1, z1 - h], to: [x0, z1 - h], conv: (at) => x1 - x0 - at, yaw: 180 },
      w: { from: [x0 + h, z1 - t], to: [x0 + h, z0 + t], conv: (at) => z1 - z0 - t - at, yaw: 90 },
    };
    for (const k of 'nesw') {
      if (open.includes(k)) continue;
      const s = sides[k], ops = [];
      for (const d of (o.doors || []).filter((d) => d.side === k)) ops.push({ at: s.conv(d.at), width: d.width ?? DOOR_W, height: d.height ?? DOOR_H, sill: 0, type: d.type === 'open' ? 'open' : 'door', frame: d.frame, lintel: d.lintel });
      for (const d of (o.windows || []).filter((d) => d.side === k)) ops.push({ at: s.conv(d.at), width: d.width ?? 1.2, height: d.height ?? 1.3, sill: d.sill ?? 0.9, type: 'window', glass: d.glass, mullions: d.mullions });
      kit.wall({ from: s.from, to: s.to, y0, height: H, thick: t, mat: w.out, matBack: w.in, openings: ops, ends: false, top: o.top ?? false, base: o.plinth, collide: o.collide });
      if (o.baseboard !== false) {
        const bm = M(o.baseboardMat || { name: 'metal_painted', color: '#3a3a3c', roughness: 0.7 }), L = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]); let bx = 0;
        core.push({ pos: [s.from[0], 0, s.from[1]], rotY: Math.atan2(-(s.to[1] - s.from[1]), s.to[0] - s.from[0]) / DEG });
        core.flags({ detail: true, shadow: false }, () => { for (const p of [...ops.filter((q) => q.sill < 0.1).sort((a, b) => a.at - b.at), null]) { const xe = p ? p.at - p.width / 2 : L; if (xe - bx > 0.02) core.box(bm, (bx + xe) / 2, y0 + 0.05, h + 0.008, xe - bx, 0.1, 0.016, 0, F.PZ | F.PY | F.PX | F.NX); if (p) bx = p.at + p.width / 2; } });
        core.pop();
      }
      for (const d of (o.doors || []).filter((d) => d.side === k && d.id)) {
        const along = d.at, px = k === 'n' || k === 's' ? x0 + along : (k === 'e' ? x1 - h : x0 + h), pz = k === 'e' || k === 'w' ? z0 + along : (k === 'n' ? z0 + h : z1 - h);
        kit.door?.({ id: d.id, pos: [px, y0, pz], facing: s.yaw, width: d.width ?? DOOR_W, height: d.height ?? DOOR_H, type: d.type || 'swing', locked: d.locked, zone: d.zone, mat: d.mat, auto: d.auto, prompt: d.prompt });
      }
    }
    if (o.floor !== false) kit.slab({ rect: [x0, z0, x1, z1], y: y0, thick: o.floorThick ?? 0.15, mat: o.floor || 'concrete_floor', faces: F.PY, map: Math.abs(y0 - LOT) < 0.6 ? 'interior' : false, collide: o.collide });
    if (o.ceil !== false) kit.slab({ rect: [x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01], y: y0 + H - 0.05, thick: 0.2, mat: o.ceil || 'ceiling_tiles', faces: F.NY, map: false, collide: o.collide, surface: 'concrete' });
    if (o.light) kit.light?.({ kind: 'interior', pos: [(x0 + x1) / 2, y0 + H - 0.28, (z0 + z1) / 2], zone: o.zone, ...(o.light === true ? {} : o.light) });
    return { inner: [x0 + t, z0 + t, x1 - t, z1 - t], y0, top: y0 + H, thick: t };
  };

  /**
   * Stairs climbing from `from` (bottom centre of the first riser) in direction `dir` (yaw degrees or n/e/s/w).
   * Give `steps` (and optionally rise, run per step) or `height`. Collision is a smooth ramp.
   * open:true builds steel treads on stringers; railing: 'both' | 'left' | 'right' | 'none'.
   * @returns {{ top:number[], height:number, length:number }} top = world point at the centre of the top edge
   */
  kit.stairs = (o) => {
    const width = o.width ?? 1.2, run = o.run ?? 0.28;
    let steps = o.steps, rise = o.rise ?? 0.178;
    if (o.height) { steps = steps || Math.max(1, Math.round(o.height / 0.178)); rise = o.height / steps; }
    steps = steps || 10;
    const Ht = steps * rise, Lt = steps * run, mr = M(o.mat || (o.open ? 'diamond_plate' : 'concrete')), hw = width / 2;
    core.push({ pos: o.from, rotY: yawOf(o.dir ?? 0) });
    if (o.open) {
      const st = M(o.frameMat || DARK_STEEL);
      for (let i = 0; i < steps; i++) core.box(mr, 0, (i + 1) * rise - 0.02, -(i + 0.5) * run, width - 0.08, 0.04, run * 0.92, 0, F.ALL);
      for (const sx of [-hw + 0.02, hw - 0.02]) strut(st, [sx, -0.05, run * 0.4], [sx, Ht - 0.05, -Lt + run * 0.4], 0.04, 0.22);
      core.colQuad([-hw, -0.04, run], [hw, -0.04, run], [hw, Ht - 0.04, -Lt + run], [-hw, Ht - 0.04, -Lt + run], 'metal');
      core.colQuad([-hw, 0, run], [hw, 0, run], [hw, Ht, -Lt + run], [-hw, Ht, -Lt + run], 'metal');
      core.colQuad([-hw, Ht, -Lt + run], [hw, Ht, -Lt + run], [hw, Ht, -Lt], [-hw, Ht, -Lt], 'metal');
    } else {
      for (let i = 0; i < steps; i++) { const h = (i + 1) * rise; core.box(mr, 0, h / 2, -(i + 0.5) * run, width, h, run, 0, F.PY | F.PZ | F.PX | F.NX | (i === steps - 1 ? F.NZ : 0)); }
      const s = mr.surface;
      core.colQuad([-hw, 0, run], [hw, 0, run], [hw, Ht, -Lt + run], [-hw, Ht, -Lt + run], s);
      core.colQuad([-hw, Ht, -Lt + run], [hw, Ht, -Lt + run], [hw, Ht, -Lt], [-hw, Ht, -Lt], s);
      for (const sx of [-hw, hw]) { core.colTri([sx, 0, run], [sx, 0, -Lt], [sx, Ht, -Lt + run], s); core.colTri([sx, 0, -Lt], [sx, Ht, -Lt], [sx, Ht, -Lt + run], s); }
      core.colQuad([-hw, 0, -Lt], [hw, 0, -Lt], [hw, Ht, -Lt], [-hw, Ht, -Lt], s);
    }
    const rail = o.railing ?? (o.open ? 'both' : 'none');
    for (const [side, sx] of [['left', -hw + 0.03], ['right', hw - 0.03]]) if (rail === 'both' || rail === side) kit.railing({ path: [[sx, 0, 0], [sx, Ht, -Lt]], height: 0.95, collide: !!o.open, mat: o.railMat });
    const topW = core.P([0, Ht, -Lt]);
    core.pop();
    return { top: topW, height: Ht, length: Lt };
  };

  /**
   * Sloped slab between two points (centres of its top edge ends). solid:true fills down to `from`'s level.
   * @param {{from:number[], to:number[], width?:number, thick?:number, mat?:any, surface?:string, solid?:boolean}} o
   */
  kit.ramp = (o) => {
    const a = o.from, b = o.to, w = o.width ?? 2, t = o.thick ?? 0.15, mr = M(o.mat || 'concrete'), s = o.surface || mr.surface;
    const dx = b[0] - a[0], dz = b[2] - a[2], hl = Math.hypot(dx, dz) || 1, sx = (dz / hl) * w / 2, sz = (-dx / hl) * w / 2;
    const A0 = [a[0] - sx, a[1], a[2] - sz], A1 = [a[0] + sx, a[1], a[2] + sz], B0 = [b[0] - sx, b[1], b[2] - sz], B1 = [b[0] + sx, b[1], b[2] + sz];
    if (o.solid) {
      const lo = Math.min(a[1], b[1]), D = (p) => [p[0], lo, p[2]];
      core.quad(mr, A0, B0, B1, A1); core.quad(mr, D(A0), A0, A1, D(A1)); core.quad(mr, D(B1), B1, B0, D(B0));
      const side = (pts) => { const u = pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 1e-6; }); if (u.length > 2) core.poly(mr, u); };
      side([D(A1), A1, B1, D(B1)]); side([D(B0), B0, A0, D(A0)]);
      core.colQuad(A0, B0, B1, A1, s); core.colQuad(D(A1), A1, B1, D(B1), s); core.colQuad(D(B0), B0, A0, D(A0), s); core.colQuad(D(B1), B1, B0, D(B0), s); core.colQuad(D(A0), A0, A1, D(A1), s);
    } else {
      strut(mr, [a[0], a[1] - t / 2, a[2]], [b[0], b[1] - t / 2, b[2]], w, t);
      core.colQuad(A0, B0, B1, A1, s); const d = (p) => [p[0], p[1] - t, p[2]]; core.colQuad(d(A0), d(A1), d(B1), d(B0), s);
    }
  };

  /**
   * Railing along a path of [x, y, z] points (y = the walking surface). Posts, top rail, mid rail.
   * style: 'pipe' (default) | 'bars' (balusters) | 'panel' (solid infill). collide defaults to true.
   */
  kit.railing = (o) => {
    const H = o.height ?? 1.05, mr = M(o.mat || DARK_STEEL), path = o.path.map((p) => p3(p, o.y ?? 0)), style = o.style || 'pipe';
    if (o.closed) path.push(path[0]);
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L < 0.05) continue;
      const n = Math.max(1, Math.ceil(L / (o.spacing || 1.6))), at = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      for (let k = i === 0 ? 0 : 1; k <= n; k++) { const p = at(k / n); core.box(mr, p[0], p[1] + H / 2, p[2], 0.045, H, 0.045, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), F.SIDES); }
      const up = (p, h) => [p[0], p[1] + h, p[2]];
      strut(mr, up(a, H), up(b, H), 0.06, 0.05);
      if (style === 'pipe') { strut(mr, up(a, H * 0.5), up(b, H * 0.5), 0.035, 0.035, false); if (o.kick) strut(mr, up(a, 0.06), up(b, 0.06), 0.02, 0.12, false); }
      else if (style === 'bars') { strut(mr, up(a, 0.1), up(b, 0.1), 0.035, 0.035, false); const nb = Math.floor(L / 0.13); core.flags({ detail: true }, () => { for (let k = 1; k < nb; k++) { const p = at(k / nb); core.box(mr, p[0], p[1] + 0.1 + (H - 0.12) / 2, p[2], 0.016, H - 0.12, 0.016, 0, F.SIDES); } }); }
      else if (style === 'panel') { const pm = M(o.panelMat || 'metal_plate'); core.quad(pm, up(a, 0.08), up(b, 0.08), up(b, H - 0.06), up(a, H - 0.06), { double: true }); }
      if (o.collide !== false) { core.colQuad(a, b, up(b, H), up(a, H), 'metal'); core.colQuad(b, a, up(a, H), up(b, H), 'metal'); }
    }
  };

  /**
   * Fence along a path of [x, z] (or [x, y, z]) points. type: 'chainlink' | 'bars' | 'jersey' | 'plank' | 'hoarding'.
   * gaps: [[from, to], ...] distances along the whole path left open (for gates).
   */
  kit.fence = (o) => {
    const type = o.type || 'chainlink', H = o.height ?? (type === 'jersey' ? 0.81 : type === 'chainlink' ? 2.4 : 2.0), y = o.y ?? LOT;
    const path = o.path.map((p) => p3(p, y)); if (o.closed) path.push(path[0]);
    let run = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 0.05) continue;
      const spans = [[0, L]];
      for (const [g0, g1] of o.gaps || []) { const s = g0 - run, e = g1 - run; for (let k = spans.length - 1; k >= 0; k--) { const [p, q] = spans[k]; if (e <= p || s >= q) continue; spans.splice(k, 1); if (s > p) spans.push([p, s]); if (e < q) spans.push([e, q]); } }
      const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]) / DEG;
      core.push({ pos: [a[0], a[1], a[2]], rotY: yaw });
      for (const [s, e] of spans) if (e - s > 0.1) fenceSpan(type, s, e, H, o);
      core.pop();
      core.mapLine('fence', [a[0], a[2]], [b[0], b[2]]);
      run += L;
    }
  };
  function fenceSpan(type, s, e, H, o) {
    const L = e - s, cx = (s + e) / 2, coll = o.collide !== false;
    if (type === 'chainlink') {
      const post = M(GALV), mesh = M('chainlink'), n = Math.max(1, Math.ceil(L / 3));
      for (let k = 0; k <= n; k++) core.cyl(post, [s + (L * k) / n, 0, 0], [s + (L * k) / n, H + 0.05, 0], 0.035, 0.035, { segs: 6, caps: 2 });
      core.cyl(post, [s, H, 0], [e, H, 0], 0.022, 0.022, { segs: 5, caps: 0 }); core.cyl(post, [s, 0.08, 0], [e, 0.08, 0], 0.015, 0.015, { segs: 4, caps: 0 });
      core.flags({ shadow: false }, () => core.quad(mesh, [s, 0.05, 0], [e, 0.05, 0], [e, H, 0], [s, H, 0], { double: true }));
      if (o.barbed) for (let k = 0; k < 3; k++) core.cyl(post, [s, H + 0.1 + k * 0.1, -0.05 - k * 0.07], [e, H + 0.1 + k * 0.1, -0.05 - k * 0.07], 0.006, 0.006, { segs: 3, caps: 0 });
      if (coll) core.colBox(cx, H / 2, 0, L, H, 0.06, 0, 'metal');
    } else if (type === 'bars') {
      const m = M(o.mat || DARK_STEEL), n = Math.max(1, Math.ceil(L / 2.4));
      for (let k = 0; k <= n; k++) core.box(m, s + (L * k) / n, (H + 0.1) / 2, 0, 0.07, H + 0.1, 0.07, 0, F.NOBOTTOM);
      core.box(m, cx, H - 0.15, 0, L, 0.04, 0.03, 0, F.ALL); core.box(m, cx, 0.18, 0, L, 0.04, 0.03, 0, F.ALL);
      const nb = Math.floor(L / 0.14); core.flags({ detail: true }, () => { for (let k = 1; k < nb; k++) core.box(m, s + (L * k) / nb, H / 2 + 0.03, 0, 0.018, H - 0.06, 0.018, 0, F.SIDES); });
      if (coll) core.colBox(cx, H / 2, 0, L, H, 0.06, 0, 'metal');
    } else if (type === 'jersey') {
      const m = M(o.mat || 'concrete'), n = Math.max(1, Math.round(L / 3)), seg = L / n;
      for (let k = 0; k < n; k++) {
        const x0 = s + k * seg + 0.03, x1 = s + (k + 1) * seg - 0.03, prof = [[0.3, 0], [0.3, 0.08], [0.14, 0.3], [0.1, H], [-0.1, H], [-0.14, 0.3], [-0.3, 0.08], [-0.3, 0]];
        for (let j = 0; j < prof.length - 1; j++) { const [za, ya] = prof[j], [zb, yb] = prof[j + 1]; core.quad(m, [x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]); }
        for (const pr of [prof.slice(0, 3).concat(prof.slice(5)), prof.slice(2, 6)]) { core.poly(m, pr.map(([z, yy]) => [x0, yy, z])); core.poly(m, pr.map(([z, yy]) => [x1, yy, z]).reverse()); }
        if (o.stripe) { const hz = M('hazard_stripes'); core.quad(hz, [x0 + 0.1, 0.42, 0.132], [x1 - 0.1, 0.42, 0.132], [x1 - 0.1, 0.72, 0.106], [x0 + 0.1, 0.72, 0.106]); core.quad(hz, [x1 - 0.1, 0.42, -0.132], [x0 + 0.1, 0.42, -0.132], [x0 + 0.1, 0.72, -0.106], [x1 - 0.1, 0.72, -0.106]); }
      }
      if (coll) core.colBox(cx, H / 2, 0, L, H, 0.44, 0, 'concrete');
    } else {  // plank | hoarding
      const hoard = type === 'hoarding', m = M(o.mat || (hoard ? 'plywood' : 'wood_planks')), post = M('wood_planks'), n = Math.max(1, Math.ceil(L / 2.4));
      for (let k = 0; k <= n; k++) core.box(post, s + (L * k) / n, (H + 0.05) / 2, 0.06, 0.09, H + 0.05, 0.09, 0, F.NOBOTTOM);
      core.box(m, cx, H / 2 + 0.03, 0, L, H - 0.06, 0.025, 0, F.ALL);
      core.box(post, cx, H * 0.8, 0.03, L, 0.09, 0.04, 0, F.ALL); core.box(post, cx, H * 0.25, 0.03, L, 0.09, 0.04, 0, F.ALL);
      if (hoard) { const hz = M('hazard_stripes'); core.box(hz, cx, H - 0.18, -0.016, L, 0.3, 0.006, 0, F.NZ, 0.6); }
      if (coll) core.colBox(cx, H / 2, 0, L, H, 0.1, 0, 'wood');
    }
  }

  /**
   * Ladder against a wall. `pos` is the base, `facing` the yaw (degrees or n/e/s/w) the ladder faces, away from
   * the wall. Registers a climb volume in G.world.ladders: { id, pos, top, height, yaw, normal, width, box }.
   */
  kit.ladder = (o) => {
    const H = o.height ?? 3, w = o.width ?? 0.45, m = M(o.mat || GALV), reg = core.reg.ladders;
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    // local: wall is behind at +Z, the climber stands at -Z looking +Z
    for (const sx of [-w / 2, w / 2]) { core.box(m, sx, H / 2 + 0.5, -0.16, 0.04, H + 1.0, 0.05, 0, F.ALL); for (let yb = 0.4; yb < H; yb += 1.8) core.box(m, sx, yb, -0.08, 0.03, 0.03, 0.16, 0, F.ALL); }
    core.flags({ detail: true }, () => { for (let yr = 0.3; yr <= H + 0.9; yr += 0.3) core.cyl(m, [-w / 2, yr, -0.16], [w / 2, yr, -0.16], 0.014, 0.014, { segs: 5, caps: 0 }); });
    if (o.cage && H > 4) for (let yc = 2.4; yc <= H + 0.9; yc += 0.9) for (let k = 0; k < 6; k++) { const a0 = Math.PI * (k / 6), a1 = Math.PI * ((k + 1) / 6); strut(m, [-Math.cos(a0) * 0.36, yc, -0.16 - Math.sin(a0) * 0.62], [-Math.cos(a1) * 0.36, yc, -0.16 - Math.sin(a1) * 0.62], 0.03, 0.006, false); }
    const base = core.V3([0, 0, -0.2]), top = core.V3([0, H, -0.2]), yaw = core.yaw(0) * DEG, normal = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const box = new THREE.Box3().setFromPoints([core.V3([-0.5, -0.1, -1.0]), core.V3([0.5, H + 0.4, -1.0]), core.V3([-0.5, -0.1, 0]), core.V3([0.5, H + 0.4, 0])]);
    const entry = { id: o.id || 'ladder.' + reg.length, pos: base, top, height: H, yaw, normal, width: w, box };
    reg.push(entry); core.pop();
    return entry;
  };

  /**
   * Pipe run through a path of [x, y, z] points, with flanges. Collides when radius >= 0.12 unless told otherwise.
   * @param {{path:number[][], radius?:number, mat?:any, flanges?:boolean, collide?:boolean, segs?:number}} o
   */
  kit.pipe = (o) => {
    const r = o.radius ?? 0.1, mr = M(o.mat || { name: 'metal_painted', color: '#6f7a70', roughness: 0.5, metalness: 0.5 }), segs = o.segs || (r < 0.06 ? 6 : r < 0.25 ? 8 : 12), coll = o.collide ?? r >= 0.12;
    for (let i = 0; i < o.path.length - 1; i++) {
      const a = o.path[i], b = o.path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L < 1e-3) continue;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], at = (k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
      core.cyl(mr, a, b, r, r, { segs, caps: (i === 0 ? 1 : 0) | (i === o.path.length - 2 ? 2 : 0) });
      if (o.flanges !== false && r >= 0.05) { const n = Math.max(1, Math.round(L / 3)); for (let k = 0; k <= n; k++) { const c = Math.min(L - 0.03, Math.max(0.03, (L * k) / n)); core.cyl(mr, at(c - 0.03), at(c + 0.03), r * 1.3, r * 1.3, { segs, caps: 3 }); } }
      if (i > 0) core.cyl(mr, at(-r * 0.9), at(r * 0.9), r * 1.12, r * 1.12, { segs, caps: 3 });
      if (coll) { const hx = Math.abs(d[0]) * L + 2 * r * (1 - Math.abs(d[0])), hy = Math.abs(d[1]) * L + 2 * r * (1 - Math.abs(d[1])), hz = Math.abs(d[2]) * L + 2 * r * (1 - Math.abs(d[2])); core.colBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, hx, hy, hz, 0, 'metal'); }
    }
  };

  /** Collision prism approximating an upright cylinder. */
  function colCyl(x, y0, y1, z, r, s, n = 8) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, p0 = [x + Math.cos(a0) * r, y0, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, y0, z + Math.sin(a1) * r];
      core.colQuad(p1, p0, [p0[0], y1, p0[2]], [p1[0], y1, p1[2]], s); core.colTri([x, y1, z], [p1[0], y1, p1[2]], [p0[0], y1, p0[2]], s);
    }
  }
  kit._colCyl = colCyl;
  /**
   * Upright (or lying) cylinder: tanks, silos, drums. pos = centre of the base. axis: 'y' | 'x' | 'z'.
   * @param {{pos:number[], radius:number, height:number, radiusTop?:number, mat?:any, segs?:number, axis?:string, collide?:boolean}} o
   */
  kit.cylinder = (o) => {
    const r = o.radius ?? 0.5, h = o.height ?? 1, mr = M(o.mat || 'metal_painted'), [x, y, z] = o.pos, ax = o.axis || 'y';
    const a = ax === 'y' ? [x, y, z] : ax === 'x' ? [x - h / 2, y + r, z] : [x, y + r, z - h / 2], b = ax === 'y' ? [x, y + h, z] : ax === 'x' ? [x + h / 2, y + r, z] : [x, y + r, z + h / 2];
    core.cyl(mr, a, b, r, o.radiusTop ?? r, { segs: o.segs || (r > 1.5 ? 24 : r > 0.4 ? 16 : 10), caps: o.caps ?? 3 });
    if (o.collide !== false) { if (ax === 'y') colCyl(x, y, y + h, z, r, o.surface || mr.surface, r > 1.5 ? 12 : 8); else core.colBox(x, y + r, z, ax === 'x' ? h : 2 * r, 2 * r, ax === 'z' ? h : 2 * r, 0, o.surface || mr.surface); }
  };

  /** Parapet around a rect at height y: low walls with a coping. sides: subset of 'nesw'. */
  kit.parapet = (o) => {
    const [x0, z0, x1, z1] = o.rect, y = o.y, H = o.height ?? 0.9, t = o.thick ?? 0.25, mat = o.mat || 'brick_red', sides = o.sides || 'nesw', h = t / 2;
    const W = { n: [[x0, z0 + h], [x1, z0 + h]], e: [[x1 - h, z0 + t], [x1 - h, z1 - t]], s: [[x1, z1 - h], [x0, z1 - h]], w: [[x0 + h, z1 - t], [x0 + h, z0 + t]] };
    for (const k of sides) kit.wall({ from: W[k][0], to: W[k][1], y0: y, height: H, thick: t, mat, matBack: o.matBack || mat, cap: o.cap ?? { mat: 'concrete', over: 0.04, height: 0.07 }, ends: true, top: false, map: false });
  };

  /**
   * Roof over a rect whose eaves sit at height y. type: 'flat' | 'gable' | 'shed' | 'sawtooth'.
   * gable/shed: `height` is the rise, `axis` the ridge direction ('x' or 'z'), `slope` the downhill side for sheds.
   * flat: parapet:true (or options) adds a parapet. Roofs collide so they can be walked.
   */
  kit.roof = (o) => {
    const [x0, z0, x1, z1] = o.rect, y = o.y, type = o.type || 'flat', mr = M(o.mat || (type === 'flat' ? 'roof_tar' : 'corrugated_steel')), ov = o.overhang ?? (type === 'flat' ? 0 : 0.35), th = o.thick ?? 0.1;
    const s = mr.surface, coll = o.collide !== false;
    if (type === 'flat') {
      kit.slab({ rect: [x0, z0, x1, z1], y, thick: o.thick ?? 0.3, mat: mr, map: false, collide: coll, shadow: true });
      if (o.parapet) kit.parapet({ rect: o.rect, y, ...(o.parapet === true ? {} : o.parapet) });
      return;
    }
    const rise = o.height ?? 2, axis = o.axis || (x1 - x0 >= z1 - z0 ? 'x' : 'z');
    // work in a frame where the ridge runs along local X
    const along = axis === 'x', L = along ? x1 - x0 : z1 - z0, Wd = along ? z1 - z0 : x1 - x0;
    core.push({ pos: [(x0 + x1) / 2, y, (z0 + z1) / 2], rotY: along ? 0 : 90 });
    const hl = L / 2 + ov, gm = o.gable ? M(o.gable) : null;
    const plane = (za, ya, zb, yb) => {              // sloped sheet from (za, ya) up/down to (zb, yb), spanning the ridge length
      const A0 = [-hl, ya, za], A1 = [hl, ya, za], B1 = [hl, yb, zb], B0 = [-hl, yb, zb], up = za > zb;
      if (up) { core.quad(mr, A0, A1, B1, B0); core.quad(mr, [A1[0], ya - th, za], [A0[0], ya - th, za], [B0[0], yb - th, zb], [B1[0], yb - th, zb]); }
      else { core.quad(mr, A1, A0, B0, B1); core.quad(mr, [A0[0], ya - th, za], [A1[0], ya - th, za], [B1[0], yb - th, zb], [B0[0], yb - th, zb]); }
      if (coll) core.colQuad(A0, A1, B1, B0, s);
    };
    if (type === 'gable') {
      const k = rise / (Wd / 2), e = Wd / 2 + ov;
      plane(e, -ov * k, 0, rise); plane(-e, -ov * k, 0, rise);
      core.box(mr, 0, rise + 0.02, 0, L + ov * 2, 0.06, 0.3, 0, F.NOBOTTOM);
      if (gm) for (const sx of [-L / 2, L / 2]) { const pts = [[sx, 0, Wd / 2], [sx, rise, 0], [sx, 0, -Wd / 2]]; core.poly(gm, pts); core.poly(gm, pts.slice().reverse()); if (coll) core.colTri(pts[0], pts[1], pts[2], gm.surface); }
      const gut = M(DARK_STEEL); for (const sz of [-e, e]) core.box(gut, 0, -ov * k - 0.06, sz, L + ov * 2, 0.1, 0.12, 0, F.ALL);
    } else if (type === 'shed') {
      const down = o.slope || (along ? 's' : 'e'), sgn = down === 's' || down === 'e' ? 1 : -1, e = Wd / 2 + ov, k = rise / Wd;
      plane(sgn * e, -ov * k, -sgn * e, rise + ov * k);
      if (gm) for (const sx of [-L / 2, L / 2]) { const pts = [[sx, 0, sgn * Wd / 2], [sx, rise, -sgn * Wd / 2], [sx, 0, -sgn * Wd / 2]]; core.poly(gm, pts); core.poly(gm, pts.slice().reverse()); if (coll) core.colTri(pts[0], pts[1], pts[2], gm.surface); }
      if (gm) { const zb = -sgn * Wd / 2; core.quad(gm, [sgn * L / 2, 0, zb], [-sgn * L / 2, 0, zb], [-sgn * L / 2, rise, zb], [sgn * L / 2, rise, zb]); if (coll) core.colBox(0, rise / 2, zb, L, rise, 0.1, 0, gm.surface); }
      core.box(M(DARK_STEEL), 0, -ov * k - 0.06, sgn * e, L + ov * 2, 0.1, 0.12, 0, F.ALL);
    } else {  // sawtooth: teeth across the width, glazed risers
      const n = o.teeth || Math.max(2, Math.round(Wd / 8)), tw = Wd / n, win = core.own.windows(o.zone ?? core.zoneDefault()), frame = M(DARK_STEEL), rnd = core.rng('saw' + x0 + z0);
      for (let i = 0; i < n; i++) {
        const za = -Wd / 2 + i * tw, zb = za + tw;
        plane(zb, 0, za, rise);
        const nb = Math.max(1, Math.round(L / 3)), bw = L / nb;
        for (let j = 0; j < nb; j++) { const xa = -L / 2 + j * bw, col = (rnd() < 0.5 ? 4 : 0) + Math.floor(rnd() * 4); core.quad(win, [xa + 0.05, 0.15, za], [xa + bw - 0.05, 0.15, za], [xa + bw - 0.05, rise - 0.1, za], [xa + 0.05, rise - 0.1, za], { uv: [col / 8, 0.25, (col + 1) / 8, 0.5], double: true }); }
        core.box(frame, 0, rise / 2, za, L, rise, 0.06, 0, F.PZ | F.NZ);
        if (coll) core.colBox(0, rise / 2, za, L, rise, 0.1, 0, 'glass');
        if (gm) for (const sx of [-L / 2, L / 2]) { const pts = [[sx, 0, zb], [sx, rise, za], [sx, 0, za]]; core.poly(gm, pts); core.poly(gm, pts.slice().reverse()); }
      }
    }
    core.pop();
  };

  /**
   * Steel catwalk along a path of [x, y, z] points (y = deck surface). Grate deck, stringers, railings,
   * optional legs down to `supports` (a y level, or true for y = 0.15).
   */
  kit.catwalk = (o) => {
    const w = o.width ?? 1.2, deck = M(o.mat || 'metal_grate'), st = M(o.frameMat || DARK_STEEL), rail = o.railing ?? 'both';
    for (let i = 0; i < o.path.length - 1; i++) {
      const a = o.path[i], b = o.path[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], hl = Math.hypot(dx, dz); if (hl < 0.05) continue;
      const sx = (dz / hl) * w / 2, sz = (-dx / hl) * w / 2, ex = (dx / hl), ez = (dz / hl), j0 = i > 0 ? w / 2 : 0, j1 = i < o.path.length - 2 ? w / 2 : 0;
      const A = [a[0] - ex * j0, a[1], a[2] - ez * j0], B = [b[0] + ex * j1, b[1], b[2] + ez * j1];
      const A0 = [A[0] - sx, A[1], A[2] - sz], A1 = [A[0] + sx, A[1], A[2] + sz], B0 = [B[0] - sx, B[1], B[2] - sz], B1 = [B[0] + sx, B[1], B[2] + sz];
      core.quad(deck, A0, B0, B1, A1, { double: true });
      for (const k of [-1, 1]) strut(st, [A[0] + sx * k, A[1] - 0.09, A[2] + sz * k], [B[0] + sx * k, B[1] - 0.09, B[2] + sz * k], 0.05, 0.18);
      const nc = Math.max(1, Math.round(hl / 1.5)); for (let k = 0; k <= nc; k++) { const f = k / nc, p = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f - 0.12, A[2] + (B[2] - A[2]) * f]; strut(st, [p[0] - sx, p[1], p[2] - sz], [p[0] + sx, p[1], p[2] + sz], 0.04, 0.06, false); }
      core.colQuad(A0, B0, B1, A1, 'grate'); const dn = (p) => [p[0], p[1] - 0.08, p[2]]; core.colQuad(dn(A0), dn(A1), dn(B1), dn(B0), 'grate');
      for (const [side, k] of [['left', -1], ['right', 1]]) if (rail === 'both' || rail === side) kit.railing({ path: [[a[0] + sx * k * 0.97, a[1], a[2] + sz * k * 0.97], [b[0] + sx * k * 0.97, b[1], b[2] + sz * k * 0.97]], height: 1.05, kick: true });
      if (o.supports != null && o.supports !== false) {
        const gy = o.supports === true ? LOT : o.supports, n = Math.max(1, Math.round(hl / 4));
        for (let k = 0; k <= n; k++) { if (k === 0 && i > 0) continue; const f = k / n, p = [a[0] + dx * f, a[1] + (b[1] - a[1]) * f, a[2] + dz * f]; for (const q of [-1, 1]) { const px = p[0] + sx * q * 0.9, pz = p[2] + sz * q * 0.9; core.box(st, px, (gy + p[1] - 0.18) / 2, pz, 0.1, p[1] - 0.18 - gy, 0.1, Math.atan2(-dz, dx), F.SIDES); core.colBox(px, (gy + p[1]) / 2, pz, 0.12, p[1] - gy, 0.12, 0, 'metal'); } }
      }
    }
  };

  /**
   * Column. pos = centre of the base. size: number or [w, d]; round:true for a cylinder.
   * @param {{pos:number[], height:number, size?:number|number[], round?:boolean, mat?:any, base?:boolean, capital?:boolean, collide?:boolean}} o
   */
  kit.column = (o) => {
    const [x, y, z] = o.pos, H = o.height ?? STOREY, mr = M(o.mat || 'concrete'), sz = Array.isArray(o.size) ? o.size : [o.size ?? 0.4, o.size ?? 0.4];
    if (o.round) { core.cyl(mr, [x, y, z], [x, y + H, z], sz[0] / 2, sz[0] / 2, { segs: 12, caps: 0 }); if (o.collide !== false) colCyl(x, y, y + H, z, sz[0] / 2, mr.surface); }
    else { core.box(mr, x, y + H / 2, z, sz[0], H, sz[1], yawOf(o.rotY || 0) * DEG, F.SIDES); if (o.collide !== false) core.colBox(x, y + H / 2, z, sz[0], H, sz[1], yawOf(o.rotY || 0) * DEG, mr.surface); }
    if (o.base !== false) core.box(mr, x, y + 0.1, z, sz[0] + 0.12, 0.2, sz[1] + 0.12, yawOf(o.rotY || 0) * DEG, F.NOBOTTOM);
    if (o.capital) core.box(mr, x, y + H - 0.12, z, sz[0] + 0.16, 0.24, sz[1] + 0.16, yawOf(o.rotY || 0) * DEG, F.NOTOP);
  };

  /**
   * Beam between two points. size = [width, depth]. profile: 'box' | 'I'.
   * @param {{from:number[], to:number[], size?:number[], mat?:any, profile?:string, collide?:boolean}} o
   */
  kit.beam = (o) => {
    const [w, h] = o.size || [0.2, 0.3], mr = M(o.mat || DARK_STEEL), a = o.from, b = o.to;
    if (o.profile === 'I') { const tf = Math.max(0.015, h * 0.08); strut(mr, [a[0], a[1] + h / 2 - tf / 2, a[2]], [b[0], b[1] + h / 2 - tf / 2, b[2]], w, tf); strut(mr, [a[0], a[1] - h / 2 + tf / 2, a[2]], [b[0], b[1] - h / 2 + tf / 2, b[2]], w, tf); strut(mr, a, b, Math.max(0.012, w * 0.1), h - tf * 2, false); }
    else strut(mr, a, b, w, h);
    if (o.collide) { const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]), dz = Math.abs(b[2] - a[2]); core.colBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.max(dx, w), Math.max(dy, h), Math.max(dz, w), 0, mr.surface); }
  };
}
