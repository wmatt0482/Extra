// Kit street pieces: roads, kerbed sidewalks with rounded corners, road paint, drains, traffic signals,
// utility poles and cables, bus shelters, open water. Used by the streets sector; sectors can use them for
// yards, car parks and service roads.
import * as THREE from 'three';
import { F, yawOf } from './core.js';
import { KERB } from './solids.js';

const DEG = Math.PI / 180;
const DARK = { name: 'metal_painted', color: '#25282c', roughness: 0.5 };
const GALV = { name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.7 };
const PAINT = { white: '#d9d6cb', yellow: '#c8a030', red: '#a8352a', blue: '#3a6ea5' };
export const SIGNAL = { red: 0xff2a1c, amber: 0xffa51e, green: 0x2cff8a, walk: 0xe8f4ff, off: 0x08090a };

export function installStreet(kit, core) {
  const M = (s) => core.mat(s), reg = core.reg;
  const shoelace = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[2] - b[0] * a[2]; } return s; };
  /** Horizontal polygon facing up whatever its winding; also collides when `surface` is given. */
  const upPoly = (mr, pts, surface) => {
    const p = shoelace(pts) > 0 ? pts.slice().reverse() : pts; core.poly(mr, p);
    if (surface) for (let i = 1; i < p.length - 1; i++) core.colTri(p[0], p[i], p[i + 1], surface);
  };
  /** Vertical quad from a to b (bottom points) up to height y1, facing away from `inside` ([x, z]). */
  const outFace = (mr, a, b, y1, inside, surface) => {
    const nx = -(b[2] - a[2]), nz = b[0] - a[0], mx = (a[0] + b[0]) / 2 - inside[0], mz = (a[2] + b[2]) / 2 - inside[1];
    const [p, q] = nx * mx + nz * mz > 0 ? [a, b] : [b, a];
    core.quad(mr, p, q, [q[0], y1, q[2]], [p[0], y1, p[2]]); if (surface) core.colQuad(p, q, [q[0], y1, q[2]], [p[0], y1, p[2]], surface);
  };

  /**
   * Road surface: a slab whose top is the road level (y = 0 by default). rect = [x0, z0, x1, z1].
   * Lay rects edge to edge: overlapping road rects fight for the same pixels.
   */
  kit.road = (o) => kit.slab({ y: 0, thick: 0.4, mat: 'asphalt', faces: F.PY, shadow: false, map: 'road', ...o });

  /**
   * Kerbed pavement. Either a single rect with kerb stones on the listed sides:
   *   kit.sidewalk({ rect:[x0, z0, x1, z1], kerbs:'s' })
   * or the ring between a block's road edge (`outer`) and its lot line (`inner`), with rounded corners:
   *   kit.sidewalk({ outer, inner, sides:'nesw', radius:2 })
   * Top is y (default 0.15), the kerb face drops to `base` (default 0). holes: [[x0, z0, x1, z1]] cut through.
   */
  kit.sidewalk = (o) => {
    const y = o.y ?? KERB, base = o.base ?? 0, K = o.kerbWidth ?? 0.15, mr = M(o.mat || 'sidewalk'), km = M(o.kerbMat || 'concrete'), surf = o.surface || mr.surface, holes = o.holes || null;
    const band = (x0, z0, x1, z1, kerbs) => {
      if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
      const ix0 = x0 + (kerbs.includes('w') ? K : 0), ix1 = x1 - (kerbs.includes('e') ? K : 0), iz0 = z0 + (kerbs.includes('n') ? K : 0), iz1 = z1 - (kerbs.includes('s') ? K : 0);
      core.flags({ shadow: false }, () => {
        for (const [a, b, c, d] of kit._cut([ix0, iz0, ix1, iz1], holes)) core.box(mr, (a + c) / 2, y - 0.05, (b + d) / 2, c - a, 0.1, d - b, 0, F.PY);
        const h = y - base, cy = base + h / 2;
        if (kerbs.includes('w')) core.box(km, x0 + K / 2, cy, (z0 + z1) / 2, K, h, z1 - z0, 0, F.PY | F.NX);
        if (kerbs.includes('e')) core.box(km, x1 - K / 2, cy, (z0 + z1) / 2, K, h, z1 - z0, 0, F.PY | F.PX);
        if (kerbs.includes('n')) core.box(km, (ix0 + ix1) / 2, cy, z0 + K / 2, ix1 - ix0, h, K, 0, F.PY | F.NZ);
        if (kerbs.includes('s')) core.box(km, (ix0 + ix1) / 2, cy, z1 - K / 2, ix1 - ix0, h, K, 0, F.PY | F.PZ);
      });
      for (const [a, b, c, d] of kit._cut([x0, z0, x1, z1], holes)) core.colBox((a + c) / 2, y - 0.3, (b + d) / 2, c - a, 0.6, d - b, 0, surf);
      core.mapRect('pave', x0, z0, x1, z1);
    };
    if (o.rect) { band(o.rect[0], o.rect[1], o.rect[2], o.rect[3], o.kerbs || ''); return; }
    const [ox0, oz0, ox1, oz1] = o.outer, [ix0, iz0, ix1, iz1] = o.inner, S = o.sides || 'nesw', has = (c) => S.includes(c), R0 = o.radius ?? 2;
    if (has('w')) band(ox0, has('n') ? iz0 : oz0, ix0, has('s') ? iz1 : oz1, 'w');
    if (has('e')) band(ix1, has('n') ? iz0 : oz0, ox1, has('s') ? iz1 : oz1, 'e');
    if (has('n')) band(has('w') ? ix0 : ox0, oz0, has('e') ? ix1 : ox1, iz0, 'n');
    if (has('s')) band(has('w') ? ix0 : ox0, iz1, has('e') ? ix1 : ox1, oz1, 's');
    const corner = (cx, cz, sx, sz, wx, wz) => {
      const R = Math.min(R0, wx - 0.2, wz - 0.2), n = 6, A = [cx + sx * R, cz + sz * R], I = [cx + sx * wx, y, cz + sz * wz];
      const path = (k, yy) => {
        const pts = [[cx + sx * k, yy, cz + sz * wz]];
        for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI / 2, r = R - k; pts.push([A[0] - sx * Math.cos(t) * r, yy, A[1] - sz * Math.sin(t) * r]); }
        pts.push([cx + sx * wx, yy, cz + sz * k]); return pts;
      };
      const out = path(0, y), inn = path(K, y), foot = path(0, base);
      core.flags({ shadow: false }, () => {
        upPoly(mr, [I, ...inn]);
        for (let i = 0; i < out.length - 1; i++) { upPoly(km, [out[i], out[i + 1], inn[i + 1], inn[i]]); outFace(km, foot[i], foot[i + 1], y, [I[0], I[2]], surf); }
      });
      const top = [I, ...out]; const p = shoelace(top) > 0 ? top.slice().reverse() : top; for (let i = 1; i < p.length - 1; i++) core.colTri(p[0], p[i], p[i + 1], surf);
      core.mapRect('pave', Math.min(cx, cx + sx * wx), Math.min(cz, cz + sz * wz), Math.max(cx, cx + sx * wx), Math.max(cz, cz + sz * wz));
    };
    if (has('n') && has('w')) corner(ox0, oz0, 1, 1, ix0 - ox0, iz0 - oz0);
    if (has('n') && has('e')) corner(ox1, oz0, -1, 1, ox1 - ix1, iz0 - oz0);
    if (has('s') && has('w')) corner(ox0, oz1, 1, -1, ix0 - ox0, oz1 - iz1);
    if (has('s') && has('e')) corner(ox1, oz1, -1, -1, ox1 - ix1, oz1 - iz1);
  };

  // ---- road paint ------------------------------------------------------------------------------------
  const paintQuad = (a, b, half, y) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, px = (-dz / L) * half, pz = (dx / L) * half;
    upPoly(core.own.paint(), [[a[0] - px, y, a[1] - pz], [b[0] - px, y, b[1] - pz], [b[0] + px, y, b[1] + pz], [a[0] + px, y, a[1] + pz]]);
  };
  /**
   * Painted line on the road from [x, z] to [x, z]. width metres, color white | yellow | red | blue | '#hex',
   * dash:[on, off] for a broken line, double:true for a double line.
   */
  kit.roadLine = (o) => {
    const w = o.width ?? 0.12, y = (o.y ?? 0) + 0.008, [a, b] = [o.from, o.to], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    core.color(PAINT[o.color] || o.color || PAINT.white);
    core.flags({ shadow: false }, () => {
      for (const off of o.double ? [-w * 1.1, w * 1.1] : [0]) {
        const ox = -uz * off, oz = ux * off;
        if (o.dash) { for (let s = 0; s < L; s += o.dash[0] + o.dash[1]) { const e = Math.min(L, s + o.dash[0]); paintQuad([a[0] + ux * s + ox, a[1] + uz * s + oz], [a[0] + ux * e + ox, a[1] + uz * e + oz], w / 2, y); } }
        else paintQuad([a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], w / 2, y);
      }
    });
    core.color(null);
  };
  /** Zebra crossing from kerb [x, z] to kerb [x, z], `width` metres wide (default 3). */
  kit.crosswalk = (o) => {
    const [a, b] = [o.from, o.to], W = o.width ?? 3, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, y = (o.y ?? 0) + 0.008, n = Math.max(1, Math.round(L / 1.0)), step = L / n;
    core.color(PAINT[o.color] || PAINT.white);
    core.flags({ shadow: false }, () => { for (let i = 0; i < n; i++) { const c = (i + 0.5) * step; paintQuad([a[0] + ux * (c - step * 0.27), a[1] + uz * (c - step * 0.27)], [a[0] + ux * (c + step * 0.27), a[1] + uz * (c + step * 0.27)], W / 2, y); } });
    core.color(null);
  };
  /** Painted box outline (parking bay, loading zone). rect = [x0, z0, x1, z1]; sides default 'nesw'. */
  kit.roadBox = (o) => {
    const [x0, z0, x1, z1] = o.rect, s = o.sides || 'nesw', c = { width: o.width ?? 0.1, color: o.color, y: o.y };
    if (s.includes('n')) kit.roadLine({ from: [x0, z0], to: [x1, z0], ...c }); if (s.includes('s')) kit.roadLine({ from: [x0, z1], to: [x1, z1], ...c });
    if (s.includes('w')) kit.roadLine({ from: [x0, z0], to: [x0, z1], ...c }); if (s.includes('e')) kit.roadLine({ from: [x1, z0], to: [x1, z1], ...c });
  };
  /** Manhole cover in the road (a decal with a metal footstep surface). */
  kit.manhole = (o) => { kit.decal('manhole', { pos: o.pos, size: o.size ?? 0.95, rot: (o.pos[0] * 53 + o.pos[2] * 17) % 360 }); };
  /** Storm drain at a kerb: grate in the gutter and a dark inlet in the kerb face. pos = point on the kerb line at road level; facing = towards the road. */
  kit.drain = (o) => {
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    core.flags({ shadow: false, detail: true }, () => {
      core.box(M({ name: 'metal_painted', color: '#0c0d0e', roughness: 0.9 }), 0, 0.006, -0.28, 0.9, 0.012, 0.5, 0, F.PY); core.quad(M('metal_grate'), [-0.42, 0.016, -0.05], [0.42, 0.016, -0.05], [0.42, 0.016, -0.5], [-0.42, 0.016, -0.5]);
      core.box(M({ name: 'metal_painted', color: '#050505', roughness: 1 }), 0, 0.075, 0.004, 0.8, 0.09, 0.012, 0, F.NZ);
    });
    core.pop();
  };

  // ---- traffic signals ---------------------------------------------------------------------------------
  /**
   * Traffic signal on a mast arm. pos = pole base, rotY = the yaw the lamps face (towards oncoming traffic);
   * the arm reaches `arm` metres to the pole's left as seen by that traffic. Registered in G.world.signals as
   * { id, pos, yaw, group, set(state) } with state red | amber | green | flash | off.
   */
  kit.trafficSignal = (o = {}) => {
    const arm = o.arm ?? 6, H = o.height ?? 6.2, pm = M(o.mat || { name: 'metal_painted', color: '#3a3f44', roughness: 0.5, metalness: 0.6 }), dark = M({ name: 'metal_painted', color: '#17181a', roughness: 0.6 }), yel = M({ name: 'metal_painted', color: '#b88a1c', roughness: 0.55 });
    core.push({ pos: o.pos, rotY: yawOf(o.rotY || 0) });
    core.box(pm, 0, 0.25, 0, 0.42, 0.5, 0.42, 0, F.NOBOTTOM); core.cyl(pm, [0, 0.5, 0], [0, H + 0.4, 0], 0.11, 0.085, { segs: 8, caps: 2 });
    if (arm > 0) { core.cyl(pm, [0, H, 0], [arm, H + 0.25, 0], 0.075, 0.05, { segs: 6, caps: 2 }); kit._strut(pm, [0, H - 1.1, 0], [arm * 0.35, H + 0.08, 0], 0.05, 0.05, false); }
    const heads = [], lamps = [];
    const head = (x, y, ped) => {
      const h = ped ? 0.5 : 1.02;
      core.box(ped ? dark : yel, x, y, 0, 0.34, h, 0.26, 0, F.ALL); if (!ped) core.box(dark, x, y, 0.14, 0.62, 1.34, 0.02, 0, F.ALL);
      const rows = ped ? [['stop', 0.12], ['walk', -0.12]] : [['red', 0.33], ['amber', 0], ['green', -0.33]], rec = {};
      for (const [name, dy] of rows) {
        rec[name] = core.indicator([x, y + dy, -0.136], [0.2, 0.2, 0.012], 0, SIGNAL.off);
        core.flags({ detail: true, shadow: false }, () => { core.box(dark, x, y + dy + 0.115, -0.2, 0.24, 0.015, 0.16, 0, F.ALL); for (const s of [-1, 1]) core.box(dark, x + s * 0.115, y + dy + 0.04, -0.19, 0.012, 0.14, 0.13, 0, F.ALL); });
      }
      (ped ? lamps : heads).push(rec);
    };
    if (arm > 0) { head(arm - 0.5, H - 0.42, false); if (arm > 5) head(arm * 0.5, H - 0.47, false); for (const x of arm > 5 ? [arm - 0.5, arm * 0.5] : [arm - 0.5]) core.box(pm, x, H + 0.14, 0, 0.05, 0.16, 0.05, 0, F.SIDES); }
    else head(0, H - 0.6, false);
    head(0.0, 2.75, true); core.box(pm, 0, 2.75, 0.14, 0.1, 0.1, 0.12, 0, F.ALL);
    if (o.plate) kit.sign({ text: o.plate, pos: [arm * 0.75, H + 0.1, -0.06], facing: 0, style: 'street', height: 0.3, backing: true });
    core.colBox(0, H / 2, 0, 0.36, H, 0.36, 0, 'metal');
    const sig = { id: o.id || 'signal.' + reg.signals.length, pos: core.V3([0, 0, 0]), yaw: core.yaw(0) * DEG, group: o.group || 'a', state: 'off', heads, lamps,
      /** Show a state: red | amber | green | flash (amber, caller toggles with `on`) | off. */
      set(state, on = true) {
        if (sig.state === state + on) return; sig.state = state + on;
        for (const h of heads) { core.setIndicator(h.red, state === 'red' && on ? SIGNAL.red : SIGNAL.off, 2.4); core.setIndicator(h.amber, (state === 'amber' || state === 'flash') && on ? SIGNAL.amber : SIGNAL.off, 2.2); core.setIndicator(h.green, state === 'green' && on ? SIGNAL.green : SIGNAL.off, 1.9); }
        for (const l of lamps) { core.setIndicator(l.stop, (state === 'green' || state === 'off' || state === 'flash') ? SIGNAL.off : SIGNAL.red, state === 'amber' && !on ? 0 : 1.8); core.setIndicator(l.walk, state === 'green' ? SIGNAL.walk : SIGNAL.off, 1.5); }
      } };
    reg.signals.push(sig); core.pop(); return sig;
  };

  // ---- utility poles and cables -----------------------------------------------------------------------
  /** Sagging cable between two [x, y, z] points. sag in metres (default 3% of the span). */
  kit.cable = (o) => {
    const a = o.from, b = o.to, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = o.sag ?? L * 0.03, n = o.segs || Math.max(4, Math.min(10, Math.round(L / 4))), r = o.radius ?? 0.014, m = M(o.mat || { name: 'rubber', color: '#101113' });
    let prev = a;
    core.flags({ shadow: false }, () => { for (let i = 1; i <= n; i++) { const t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; kit._strut(m, prev, p, r * 2, r * 2, false); prev = p; } });
  };
  /**
   * Timber utility pole with a crossarm, insulators and optional transformer can and lamp. rotY = the direction
   * the line runs (0 = north-south); lamp:'left' reaches west of a north-running line, 'right' east. Returns { wires:[[x, y, z] x 3], low:[x, y, z] } attachment points in the current frame.
   */
  kit.utilityPole = (o = {}) => {
    const H = o.height ?? 9.5, wood = M({ name: 'wood_planks', color: '#4a3a2c', roughness: 0.95 }), dark = M(DARK), cer = M({ name: 'ceramic', color: '#7a5a48' }), p = o.pos, yaw = yawOf(o.rotY || 0);
    core.push({ pos: p, rotY: yaw });
    core.cyl(wood, [0, 0, 0], [0, H, 0], 0.16, 0.11, { segs: 8, caps: 2, tile: 1.2 });
    core.box(wood, 0, H - 0.6, 0, 2.4, 0.12, 0.1, 0, F.ALL); for (const s of [-1, 1]) kit._strut(dark, [s * 0.75, H - 0.62, 0.06], [0, H - 1.3, 0.1], 0.03, 0.01, false);
    const wires = [];
    for (const x of [-1.05, 0, 1.05]) { const y = x === 0 ? H + 0.14 : H - 0.42; core.cyl(cer, [x, y - 0.12, 0], [x, y, 0], 0.045, 0.03, { segs: 6, caps: 2 }); wires.push(core.P([x, y, 0])); }
    if (o.transformer) { core.cyl(M({ name: 'metal_painted', color: '#6d757b', roughness: 0.6 }), [0.38, H - 2.6, 0], [0.38, H - 1.55, 0], 0.26, 0.26, { segs: 10 }); core.box(dark, 0.2, H - 2.1, 0, 0.18, 0.5, 0.1, 0, F.ALL); for (const z of [-0.12, 0.12]) core.cyl(cer, [0.38, H - 1.55, z], [0.38, H - 1.36, z], 0.035, 0.02, { segs: 5, caps: 2 }); }
    core.box(dark, -0.1, 3.4, -0.16, 0.26, 0.34, 0.1, 0, F.ALL);
    const low = core.P([0, H - 2.2, 0]);
    if (o.lamp) { const s = o.lamp === 'left' ? -1 : 1; kit._strut(dark, [0, H - 2.6, 0], [s * 1.6, H - 2.3, 0], 0.05, 0.05, false); core.box(dark, s * 1.85, H - 2.3, 0, 0.6, 0.11, 0.26, 0, F.ALL);
      const em = core.own.emissive(o.always ? 'always' : (o.zone ?? core.zoneDefault())); core.colorRGB(1, 0.78, 0.54); core.flags({ shadow: false }, () => core.box(em, s * 1.88, H - 2.37, 0, 0.42, 0.02, 0.18, 0, F.NY | F.SIDES)); core.color(null);
      kit.light({ kind: 'street', pos: [s * 1.88, H - 2.45, 0], zone: o.zone, always: o.always, fixture: false, flicker: o.flicker, intensity: 170, range: 20, pool: 6 }); }
    core.colBox(0, H / 2, 0, 0.3, H, 0.3, 0, 'wood'); core.pop();
    return { wires, low };
  };
  /** String the three wires (and a low service cable) between two poles returned by kit.utilityPole. */
  kit.wires = (a, b, o = {}) => { for (let i = 0; i < 3; i++) kit.cable({ from: a.wires[i], to: b.wires[i], sag: o.sag }); if (o.low !== false) kit.cable({ from: a.low, to: b.low, sag: (o.sag ?? 1) * 1.4, radius: 0.022 }); };

  /** Bus shelter with a bench, a lit advert panel and a route flag. facing = the side the shelter opens to. */
  kit.busStop = (o = {}) => {
    const fr = M(DARK), W = 4.2, D = 1.5, H = 2.5, zone = o.zone ?? core.zoneDefault();
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    for (const x of [-W / 2, W / 2]) for (const z of [0.1, D]) core.box(fr, x, H / 2, z, 0.07, H, 0.07, 0, F.NOBOTTOM);
    core.box(fr, 0, H + 0.05, D / 2 - 0.1, W + 0.4, 0.1, D + 0.7, 0, F.ALL); core.flags({ shadow: false }, () => core.box(M('glass_dirty'), 0, H - 0.02, D / 2 - 0.1, W + 0.2, 0.02, D + 0.5, 0, F.NY));
    core.quad(M('glass_dirty'), [-W / 2, 0.25, D], [W / 2, 0.25, D], [W / 2, H - 0.2, D], [-W / 2, H - 0.2, D], { double: true }); core.box(fr, 0, 0.22, D, W, 0.06, 0.05, 0, F.ALL); core.box(fr, 0, H - 0.2, D, W, 0.06, 0.05, 0, F.ALL);
    // advert panel at one end
    core.box(fr, W / 2, 1.25, D / 2 + 0.1, 0.12, 1.9, 1.25, 0, F.ALL);
    kit.sign({ text: o.advert || 'PORT CALDER\nTRANSIT', pos: [W / 2 - 0.065, 1.3, D / 2 + 0.1], facing: 90, style: 'led', width: 1.1, height: 1.6, zone, color: '#7fd8ff', bg: '#071018' });
    kit.sign({ text: o.advert2 || 'HELIX\nPOWER\nFOR ALL', pos: [W / 2 + 0.065, 1.3, D / 2 + 0.1], facing: -90, style: 'led', width: 1.1, height: 1.6, zone, color: '#ffd27a', bg: '#141008' });
    // bench
    core.box(M('wood_planks'), -0.5, 0.46, D - 0.3, 2.4, 0.05, 0.38, 0, F.ALL); for (const x of [-1.5, 0.5]) core.box(fr, x, 0.22, D - 0.3, 0.05, 0.44, 0.3, 0, F.NOBOTTOM);
    // route flag
    core.cyl(M(GALV), [-W / 2 - 0.9, 0, 0.2], [-W / 2 - 0.9, 2.9, 0.2], 0.035, 0.035, { segs: 6, caps: 2 });
    kit.sign({ text: o.name || 'BUS', pos: [-W / 2 - 0.9, 2.6, 0.16], facing: 0, style: 'info', height: 0.5, width: 0.55, double: true, bg: '#1f4f8a', color: '#f2f2ec' });
    kit.light({ kind: 'interior', pos: [0, H - 0.08, D / 2], zone, fixture: false, intensity: 14, range: 7, pool: 2.6, glow: 0.4 });
    core.colBox(0, H / 2, D, W, H, 0.08, 0, 'glass'); core.colBox(W / 2, 1.25, D / 2 + 0.1, 0.14, 1.9, 1.25, 0, 'metal'); core.colBox(-0.5, 0.25, D - 0.3, 2.4, 0.5, 0.4, 0, 'wood'); core.colBox(0, H + 0.05, D / 2 - 0.1, W + 0.4, 0.1, D + 0.7, 0, 'metal');
    core.pop();
  };

  /**
   * Open water. rect = [x0, z0, x1, z1], y = surface (default -1.4). The bed (default 1.35 m below the
   * surface) collides with surface type 'water', so anyone who falls in can wade to a ladder.
   */
  kit.water = (o) => {
    const [x0, z0, x1, z1] = o.rect, y = o.y ?? -1.4, mr = M(o.mat || 'water'), bed = o.bed ?? y - 1.35;
    core.flags({ shadow: false }, () => { for (let x = x0; x < x1; x += 96) for (let z = z0; z < z1; z += 96) { const xb = Math.min(x1, x + 96), zb = Math.min(z1, z + 96); core.poly(mr, [[x, y, zb], [xb, y, zb], [xb, y, z], [x, y, z]]); } });
    if (o.collide !== false) { const c = o.wade || o.rect; core.colBox((c[0] + c[2]) / 2, bed - 0.5, (c[1] + c[3]) / 2, c[2] - c[0], 1, c[3] - c[1], 0, 'water'); }
    core.mapRect('water', x0, z0, x1, z1);
  };
}
