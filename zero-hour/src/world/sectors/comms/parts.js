// Meridian Relay Station: shared building blocks for the comms sector (walls by world coordinate, dishes,
// server racks, office furniture). Everything goes through the kit so it batches, collides and lights with the rest.
import * as THREE from 'three';

/**
 * Palette. Every metal_painted tint below keeps the same roughness so they all share one material
 * (a colour is a vertex tint; a different roughness would be another draw call).
 */
const mp = (color) => ({ name: 'metal_painted', color, roughness: 0.6 });
const pl = (color) => ({ name: 'plastic', color, roughness: 0.6 });
export const C = {
  steel: mp('#3b4148'), dark: mp('#1b1e23'), rack: mp('#15171b'), rackDoor: mp('#24282e'), white: mp('#c5c9cb'), cream: mp('#b9b4a2'), grey: mp('#7d8287'),
  yellow: mp('#c79a1c'), red: mp('#8f2a20'), blue: mp('#2c4a6a'), green: mp('#3c5a48'), desk: mp('#8a8c88'), lattice: mp('#a3382a'), latticeW: mp('#c9c6bd'),
  black: pl('#141518'), seat: pl('#22303c'), pale: pl('#cfcdc4'), wood: { name: 'wood_planks', color: '#8a6a48' },
};
export const EXT = 'concrete_panel', INT = 'drywall', BLK = 'concrete_block';

/**
 * Axis-aligned wall between two [x, z] points. `left` / `right` are the materials on the left and right hand
 * as you walk from a to b. Openings are given by world coordinate along the wall (`c`), not by distance:
 * ops: [{ c, w, h, sill, type:'door'|'window'|'open', glass, frame, sillTrim, mullions, lintel }].
 * @param {object} kit  @param {number[]} a  @param {number[]} b
 * @param {{ y0?:number, h?:number, t?:number, left:any, right?:any, ops?:object[], ends?:boolean, top?:boolean, base?:any, cap?:any, lintel?:boolean }} o
 */
export function wall(kit, a, b, o = {}) {
  const alongX = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
  const openings = (o.ops || []).map((p) => {
    const sill = p.sill ?? 0;
    const q = { at: Math.abs(alongX ? p.c - a[0] : p.c - a[1]), width: p.w ?? 0.9, height: p.h ?? 2.1, sill, type: p.type || (sill > 0.05 ? 'window' : 'door'), lintel: p.lintel ?? o.lintel ?? false };
    for (const k of ['glass', 'frame', 'sillTrim', 'mullions']) if (p[k] !== undefined) q[k] = p[k];
    return q;
  });
  return kit.wall({ from: a, to: b, y0: o.y0 ?? kit.LOT, height: o.h ?? 3.2, thick: o.t ?? 0.25, mat: o.left, matBack: o.right ?? o.left, openings, ends: o.ends ?? false, top: o.top ?? false, base: o.base, cap: o.cap, map: o.map });
}

/** Ceiling finish: a thin slab seen from below only. `y` is its underside. */
export function ceiling(kit, rect, y, mat = 'ceiling_tiles') {
  kit.slab({ rect, y: y + 0.03, thick: 0.03, mat, faces: kit.F.NY, collide: false, map: false, shadow: false });
}

// ---- dishes ------------------------------------------------------------------------------------------------
const bowls = new Map();
/** Paraboloid shell (outside and inside surfaces) opening along +Y, vertex at the origin. */
function bowl(R, depth) {
  const key = R + '|' + depth; let b = bowls.get(key); if (b) return b;
  const pts = []; for (let i = 0; i <= 7; i++) { const r = Math.max(0.03, (R * i) / 7); pts.push(new THREE.Vector2(r, depth * (r / R) ** 2)); }
  const out = new THREE.LatheGeometry(pts, 20), inn = out.clone();
  const n = inn.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const ix = inn.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, t); }
  bowls.set(key, (b = { out, inn })); return b;
}
/** The dish head at the local origin: bowl looking along -Z, feed struts and horn, hub and yoke behind. */
function dishHead(kit, R, mat) {
  const core = kit.core, depth = R * 0.3, f = (R * R) / (4 * depth), white = kit.mat(mat || C.white), steel = kit.mat(C.steel);
  const { out, inn } = bowl(R, depth), m = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  core.geometry(white, out, m); core.geometry(white, inn, m);
  core.cyl(steel, [0, 0, -depth + 0.01], [0, 0, -depth - 0.035], R + 0.012, R + 0.012, { segs: 20, caps: 0 });                       // rim band
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI / 2; kit._strut(steel, [Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94, -depth * 0.9], [0, 0, -f * 0.96], 0.04, 0.04, false); }
  core.cyl(steel, [0, 0, -f * 0.84], [0, 0, -f - 0.1], 0.11, 0.07, { segs: 8, caps: 3 });                                             // feed horn
  core.cyl(steel, [0, 0, 0.02], [0, 0, 0.42], R * 0.22, R * 0.16, { segs: 10, caps: 2 });                                             // hub
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; kit._strut(steel, [Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7, -depth * 0.46], [Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18, 0.36], 0.05, 0.05, false); }
}
/**
 * Satellite / relay dish on a pedestal. pos = base centre, az = yaw the dish looks along (degrees, 0 north),
 * el = degrees above the horizon. dynamic:true returns a Group (for a dish that slews) instead of static geometry.
 * @returns {THREE.Group|null}
 */
export function dish(kit, o) {
  const R = o.radius ?? 1.6, mast = o.mast ?? R + 0.5, [x, y, z] = o.pos, az = o.az ?? 0, el = o.el ?? 30;
  // pedestal: plinth, column, king post with a diagonal brace
  kit.box({ size: [1.3, 0.16, 1.3], pos: [x, y, z], mat: 'concrete' });
  kit.cylinder({ pos: [x, y + 0.16, z], radius: 0.17, height: mast - 0.16, mat: C.steel, segs: 8, collide: o.collide });
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; kit._strut(kit.mat(C.steel), [x + Math.cos(a) * 0.55, y + 0.16, z + Math.sin(a) * 0.55], [x, y + mast * 0.55, z], 0.05, 0.05, false); }
  kit.box({ size: [0.5, 0.34, 0.5], pos: [x, y + mast - 0.17, z], mat: C.steel, collide: false });
  if (o.dynamic) {
    const g = kit.dynamic(() => dishHead(kit, R, o.mat));
    g.position.set(x, y + mast, z); g.rotation.order = 'YXZ'; g.rotation.set((el * Math.PI) / 180, (az * Math.PI) / 180, 0); g.name = 'comms:dish';
    return g;
  }
  kit.core.push({ pos: [x, y + mast, z], rot: [el, az, 0] }); dishHead(kit, R, o.mat); kit.core.pop();
  return null;
}

// ---- server racks ------------------------------------------------------------------------------------------
/**
 * A row of server cabinets running north to south, doors on both long sides. Returns the LED indicator
 * indices (for the blink loop). x = row centre, z0..z1 = extent, y = floor.
 */
export function rackRow(kit, x, z0, z1, y, label, leds) {
  const core = kit.core, n = Math.round((z1 - z0) / 0.6), w = (z1 - z0) / n, H = 2.15, D = 1.0, F = kit.F;
  kit.box({ size: [D, H, z1 - z0], pos: [x, y, (z0 + z1) / 2], mat: C.rack });
  kit.box({ size: [D + 0.04, 0.06, z1 - z0 + 0.04], pos: [x, y + H, (z0 + z1) / 2], mat: C.steel, collide: false });
  const door = kit.mat(C.rackDoor), trim = kit.mat(C.steel);
  for (let i = 0; i < n; i++) {
    const zc = z0 + (i + 0.5) * w;
    for (const s of [-1, 1]) {
      const fx = x + s * (D / 2 + 0.012);
      core.box(door, fx, y + H / 2 + 0.02, zc, 0.024, H - 0.14, w - 0.05, 0, (s < 0 ? F.NX : F.PX) | F.PZ | F.NZ | F.PY);
      core.box(trim, fx + s * 0.014, y + 1.05, zc + w * 0.36, 0.012, 0.16, 0.03, 0, s < 0 ? F.NX : F.PX);                 // handle
      for (let k = 0; k < 3; k++) leds.push(core.indicator([fx + s * 0.014, y + 1.86 - k * 0.07, zc - w * 0.3], [0.012, 0.022, 0.05], 0, 0x000000, 0));
    }
  }
  for (const zc of [z0 - 0.012, z1 + 0.012]) kit.sign({ text: label, pos: [x, y + 1.75, zc], facing: zc < z0 ? 'n' : 's', style: 'plate', height: 0.16, width: 0.42 });
  // overhead cable ladder on hangers
  const tray = y + 2.62;
  kit.box({ size: [0.5, 0.05, z1 - z0 + 1.2], pos: [x, tray, (z0 + z1) / 2], mat: 'metal_grate', collide: false });
  for (const sx of [-0.25, 0.25]) kit.box({ size: [0.03, 0.09, z1 - z0 + 1.2], pos: [x + sx, tray, (z0 + z1) / 2], mat: C.steel, collide: false });
  core.flags({ detail: true }, () => { for (let zc = z0 + 0.6; zc < z1; zc += 2.4) for (const sx of [-0.25, 0.25]) kit.box({ size: [0.02, 3.5, 0.02], pos: [x + sx, tray + 0.09, zc], mat: C.steel, collide: false }); });
}

// ---- furniture (local frame: the user sits on the +Z side and faces -Z) ---------------------------------------
/** Office desk with a pedestal, one or two monitors and a keyboard. rot: yaw the sitter faces (degrees). */
export function desk(kit, x, y, z, rot = 0, o = {}) {
  const w = o.w ?? 1.5, F = kit.F;
  kit.at({ pos: [x, y, z], rotY: rot }, () => {
    kit.box({ size: [w, 0.04, 0.72], pos: [0, 0.71, 0], mat: C.desk, collide: false });
    kit.box({ size: [0.04, 0.71, 0.66], pos: [-w / 2 + 0.03, 0, 0], mat: C.steel, collide: false }); kit.box({ size: [0.42, 0.6, 0.62], pos: [w / 2 - 0.23, 0.1, 0], mat: C.steel, collide: false });
    kit.box({ size: [w - 0.1, 0.42, 0.02], pos: [0, 0.26, -0.34], mat: C.steel, collide: false, faces: F.SIDES });
    kit.core.colBox(0, 0.375, 0, w, 0.75, 0.72, 0, 'metal');
    const mons = o.monitors ?? 1;
    for (let i = 0; i < mons; i++) monitor(kit, (i - (mons - 1) / 2) * 0.62, 0.75, -0.2, 0, o.lit);
    if (o.keyboard !== false) kit.box({ size: [0.42, 0.02, 0.14], pos: [0, 0.75, 0.12], mat: C.black, collide: false });
    if (o.chair !== false) chair(kit, o.chairX ?? 0.1, 0, 0.62, o.chairRot ?? 14);
  });
}
/** Flat screen on a stand. The screen faces +Z (towards whoever sits at the desk). lit: an indicator colour, or falsy for a dark panel. */
export function monitor(kit, x, y, z, rot = 0, lit = 0) {
  const core = kit.core;
  kit.at({ pos: [x, y, z], rotY: rot }, () => {
    kit.box({ size: [0.2, 0.015, 0.16], pos: [0, 0, 0], mat: C.black, collide: false }); kit.box({ size: [0.04, 0.16, 0.03], pos: [0, 0.01, -0.02], mat: C.black, collide: false });
    kit.box({ size: [0.56, 0.34, 0.03], pos: [0, 0.14, 0], mat: C.black, collide: false });
    if (lit) screens.push({ i: core.indicator([0, 0.31, 0.017], [0.52, 0.3, 0.004], 0, 0x000000, 0), hex: lit });
    else kit.box({ size: [0.52, 0.3, 0.004], pos: [0, 0.16, 0.016], mat: 'screen', collide: false, faces: kit.F.PZ });
  });
}
/** Screens registered by monitor() and videoWall(): [{ i, hex }]. The sector lights them with the power. */
export const screens = [];
/** Swivel chair. */
export function chair(kit, x, y, z, rot = 0) {
  kit.at({ pos: [x, y, z], rotY: rot }, () => {
    kit.cylinder({ pos: [0, 0.04, 0], radius: 0.26, height: 0.03, mat: C.black, segs: 5, collide: false });
    kit.cylinder({ pos: [0, 0.07, 0], radius: 0.03, height: 0.36, mat: C.steel, segs: 6, collide: false });
    kit.box({ size: [0.46, 0.07, 0.46], pos: [0, 0.43, 0], mat: C.seat, collide: false }); kit.box({ size: [0.42, 0.5, 0.06], pos: [0, 0.56, 0.22], mat: C.seat, collide: false });
  });
}
/** Filing cabinet or locker bank: `n` units side by side. `rot` is the yaw of the wall behind them (they face the other way). */
export function cabinets(kit, x, y, z, rot, n, o = {}) {
  const w = o.w ?? 0.5, h = o.h ?? 1.3, d = o.d ?? 0.55, F = kit.F, core = kit.core, body = kit.mat(o.mat || C.grey), dk = kit.mat(C.dark);
  kit.at({ pos: [x, y, z], rotY: rot + 180 }, () => {
    kit.box({ size: [n * w, h, d], pos: [0, 0, 0], mat: o.mat || C.grey });
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * w;
      core.box(dk, cx - w / 2, h / 2, -d / 2 - 0.002, 0.012, h - 0.04, 0.004, 0, F.NZ);
      if (o.drawers) for (let k = 1; k < o.drawers; k++) core.box(dk, cx, (h * k) / o.drawers, -d / 2 - 0.002, w - 0.03, 0.012, 0.004, 0, F.NZ);
      core.box(body, cx + w * 0.3, h * 0.62, -d / 2 - 0.012, 0.03, 0.1, 0.02, 0, F.NZ | F.PX | F.NX | F.PY);
      if (o.vents) for (let k = 0; k < 3; k++) core.box(dk, cx, h - 0.16 - k * 0.05, -d / 2 - 0.002, w * 0.5, 0.016, 0.004, 0, F.NZ);
    }
  });
}
/** Table with four legs. */
export function table(kit, x, y, z, rot, w = 1.6, d = 0.8, mat = C.pale) {
  kit.at({ pos: [x, y, z], rotY: rot }, () => {
    kit.box({ size: [w, 0.04, d], pos: [0, 0.72, 0], mat, collide: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box({ size: [0.05, 0.72, 0.05], pos: [sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08)], mat: C.steel, collide: false });
    kit.core.colBox(0, 0.38, 0, w, 0.76, d, 0, 'wood');
  });
}
/** Plain stool / canteen chair. */
export function stool(kit, x, y, z, rot = 0) {
  kit.at({ pos: [x, y, z], rotY: rot }, () => {
    kit.box({ size: [0.4, 0.04, 0.4], pos: [0, 0.44, 0], mat: C.red, collide: false }); kit.box({ size: [0.4, 0.4, 0.04], pos: [0, 0.5, 0.19], mat: C.red, collide: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box({ size: [0.03, 0.44, 0.03], pos: [sx * 0.17, 0, sz * 0.17], mat: C.steel, collide: false });
  });
}
