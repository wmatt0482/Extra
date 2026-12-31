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
  steel: mp('#3b4148'), dark: mp('#1b1e23'), rack: mp('#23272d'), rackDoor: mp('#3a4149'), white: mp('#c5c9cb'), cream: mp('#b9b4a2'), grey: mp('#7d8287'),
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
export function ceiling(kit, rect, y, mat = tileMat()) {
  kit.slab({ rect, y: y + 0.03, thick: 0.03, mat, faces: kit.F.NY, collide: false, map: false, shadow: false });
}
let tiles = null;
/** Lay-in ceiling tiles, flat enough to take light from a fitting right beside them. One shared material. */
function tileMat() {
  if (tiles) return tiles;
  const n = 192, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = '#c3c6c6'; g.fillRect(0, 0, n, n);
  let r = 7; for (let i = 0; i < 1500; i++) { r = (r * 16807) % 2147483647; const x = r % n; r = (r * 16807) % 2147483647; const y = r % n; g.fillStyle = r & 1 ? 'rgba(120,126,128,.35)' : 'rgba(255,255,255,.25)'; g.fillRect(x, y, 1, 1); }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.strokeStyle = '#8f9698'; g.lineWidth = 3; g.strokeRect(i * 64, j * 64, 64, 64); g.strokeStyle = 'rgba(70,76,80,.55)'; g.lineWidth = 1; g.strokeRect(i * 64 + 2.5, j * 64 + 2.5, 59, 59); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  return (tiles = new THREE.MeshStandardMaterial({ name: 'comms ceiling', map, roughness: 0.95, metalness: 0, emissive: 0xa9c4dc, emissiveMap: map, emissiveIntensity: 0 }));
}
/** Light bounced off the ceilings, 0..1 with the mains: rooms read as lit through the windows even when no real light reaches them. */
export const ceilingGlow = (k) => { tileMat().emissiveIntensity = 0.2 * k; };

/** Zone of the battery lamps indoors: on while the station has no mains, off once it does (comms.js switches it). */
export const STANDBY = 'comms.standby';
/** Red battery lamp inside the building. */
export const standby = (kit, pos) => kit.light({ kind: 'emergency', pos, always: false, zone: STANDBY });
// Rooms for the lamp picker: [x0, z0, x1, z1, y0, y1]. A camera on the first floor must not lose its lamps to the
// ones under the floor, because nothing but distance decides which lamps get a real light.
const F1Y = 3.0;
const ROOMS = {
  break: [-82, -90, -74, -82, 0, F1Y], sec: [-74, -90, -66, -82, 0, F1Y], lobby: [-66, -90, -54, -82, 0, F1Y], office: [-54, -90, -38, -82, 0, F1Y],
  corridor: [-82, -93, -38, -90, 0, F1Y], ups: [-82, -105.5, -70, -93, 0, F1Y], hall: [-70, -110, -38, -93, 0, 9], stairs: [-82, -110, -70, -105.5, 0, 10],
  landing: [-82, -105.5, -77, -93, F1Y, 6.5], upper: [-82, -93, -38, -90, F1Y, 6.5], control: [-72, -90, -50, -82, F1Y, 6.5],
};
const NEXT = {                                                      // rooms you can see into from a room
  break: ['corridor'], sec: ['corridor', 'lobby'], lobby: ['corridor', 'sec'], office: ['corridor'], corridor: ['lobby', 'ups', 'office', 'break', 'sec', 'hall'], ups: ['corridor'],
  hall: ['corridor', 'upper', 'stairs'], stairs: ['landing', 'hall'], landing: ['stairs', 'upper'], upper: ['control', 'hall', 'landing'], control: ['upper'],
};
const FRONT = new Set(['break', 'sec', 'lobby', 'office', 'control']);   // rooms with windows on the yard
const roomLamps = [];
/** Real light for a room (no fitting): only competes while the camera is in that room, a room beside it, or outdoors in front of it. */
export function roomLight(kit, room, pos, { intensity = 34, range = 12, color = 0xd6e8ff } = {}) {
  const rec = kit.light({ kind: 'interior', pos, color, intensity, range, fixture: false, glow: false, pool: false, priority: 2 });
  roomLamps.push({ rec, room });
}
/** Ceiling panel: the fitting sits in the ceiling and its light hangs a little under it, so the ceiling is lit too. */
export function lamp(kit, room, pos, o = {}) {
  kit.light({ kind: 'interior', pos, color: o.color ?? 0xd6e8ff, virtual: false });
  roomLight(kit, room, [pos[0], pos[1] - (o.drop ?? 0.4), pos[2]], o);
}
/** Give the real lights to the room the camera is in. `cam` world position. */
export function pickLamps(cam) {
  let here = null;
  for (const k in ROOMS) { const r = ROOMS[k]; if (cam.x > r[0] && cam.x < r[2] && cam.z > r[1] && cam.z < r[3] && cam.y > r[4] && cam.y < r[5]) { here = k; break; } }
  for (const { rec, room } of roomLamps) {
    const h = rec.handle; if (!h) continue;
    const near = here ? room === here || NEXT[here].includes(room) : FRONT.has(room);
    h.enabled = near && rec.v > 0.02; h.priority = room === here ? 4 : 1;
  }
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
      for (let k = 0; k < 3; k++) leds.push(core.indicator([fx + s * 0.014, y + [1.84, 1.74, 1.28][k], zc - w * [0.26, 0.26, 0.1][k]], [0.012, 0.03, [0.09, 0.09, 0.2][k]], 0, 0x000000, 0));
    }
  }
  // a status strip up each end of the row: the hall reads as alive from the door
  for (const zc of [z0 - 0.014, z1 + 0.014]) screens.push({ i: core.indicator([x - 0.4, y + 1.08, zc], [0.045, 1.7, 0.014], 0, 0, 0), hex: 0x3fb4e6 });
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

// ---- the control room video wall ------------------------------------------------------------------------------
/** Draw one state of the wall: 'lost' (no carrier) or 'live' (Helix Control on the line). */
function drawWall(state) {
  const W = 1536, H = 352, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), live = state === 'live';
  const ink = '#9fdcf5', dim = '#3d6f88', hot = live ? '#58e0a0' : '#ff6a4d', cw = W / 6;
  const g0 = g.createLinearGradient(0, 0, 0, H); g0.addColorStop(0, '#0c2230'); g0.addColorStop(1, '#081722'); g.fillStyle = g0; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90,160,190,.14)'; g.lineWidth = 1; for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  const text = (t, x, y, size, col = ink, align = 'left') => { g.fillStyle = col; g.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.textAlign = align; g.fillText(t, x, y); };
  // left: the district feeder map, half of it shed
  text('BREAKWATER FEEDERS', 22, 36, 24); const nodes = [[60, 90], [150, 70], [250, 110], [350, 80], [440, 130], [90, 190], [190, 170], [300, 200], [400, 210], [130, 270], [240, 280], [360, 290], [455, 260]];
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [1, 6], [2, 7], [4, 8], [5, 6], [6, 7], [7, 8], [5, 9], [6, 10], [7, 11], [8, 12], [9, 10], [10, 11], [11, 12]];
  links.forEach(([a, b], i) => { g.strokeStyle = i % 3 ? dim : '#a8483a'; g.lineWidth = 4; g.beginPath(); g.moveTo(...nodes[a]); g.lineTo(nodes[b][0], nodes[a][1]); g.lineTo(...nodes[b]); g.stroke(); });
  nodes.forEach(([x, y], i) => { g.fillStyle = [2, 7, 12].includes(i) ? '#58e0a0' : '#d8583f'; g.fillRect(x - 8, y - 8, 16, 16); });
  text('10 OF 13 SHED BY WARDEN', 22, 334, 20, '#ff8a6a');
  // middle: the carrier
  const mx = cw * 2 + 20, mw = cw * 2 - 40; text('HELIX CONTROL  112\u00b0', mx, 36, 24); g.strokeStyle = hot; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i <= mw; i += 2) { const u = i / mw, e = live ? Math.sin(u * Math.PI) * (0.35 + 0.65 * Math.abs(Math.sin(u * 17) * Math.sin(u * 5.3))) : 0.05, y = 170 + Math.sin(i * 0.42) * e * 88 + (live ? 0 : Math.sin(i * 1.7) * 4); if (i) g.lineTo(mx + i, y); else g.moveTo(mx, y); } g.stroke();
  text(live ? 'VOICE LINK OPEN' : 'NO CARRIER', mx + mw / 2, 322, 46, hot, 'center');
  // right: who is on the line, and the clock everyone is watching
  const rx = cw * 4 + 24; text(live ? 'ON THE LINE' : 'LAST CONTACT', rx, 36, 24); text(live ? 'DR. AMARA VENN' : '5:52 PM', rx, 98, 52, live ? '#e6f6ff' : ink); text(live ? 'LEAD ENGINEER, HELIX CONTROL' : 'FIRMWARE UPDATE RECEIVED', rx, 132, 22, dim);
  text('GRID RESTART', rx, 210, 24); text('00:00', rx, 288, 84, '#ffb224'); text('SCHEDULED BY WARDEN', rx, 322, 20, '#ffb224');
  g.fillStyle = '#05080b'; for (let i = 1; i < 6; i++) g.fillRect(i * cw - 3, 0, 6, H); g.fillRect(0, H / 2 - 3, W, 6);   // panel joints
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** One lit plane facing south. Returns { set(level 0..1, live) }. */
export function videoWall(kit, pos, w, h) {
  const tex = { lost: drawWall('lost'), live: drawWall('live') };
  const mat = new THREE.MeshBasicMaterial({ name: 'comms video wall', map: tex.lost, color: 0x000000 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); mesh.position.set(...pos); mesh.name = 'comms:videowall'; mesh.updateMatrixWorld(true); mesh.matrixAutoUpdate = false;
  kit.core.root.add(mesh);
  let lv = -1, on = null;
  return { set(level, live) { if (on !== live) { on = live; mat.map = live ? tex.live : tex.lost; } if (lv !== level) { lv = level; mat.color.setScalar(level * 1.5); mesh.visible = level > 0.01; } } };
}

// ---- what the camera never sees -------------------------------------------------------------------------------
const BLD = [-82, -110, -38, -80], FAR = 22;      // station footprint x0, z0, x1, z1, and how far outside the inner fittings stay drawn
const INNER = ['sec', 'ups', 'stairs', 'hall'], FLOORS = /^kit:(carpet|tiles_floor|comms ceiling)$/;
let cullNow = null;
/** Show and hide for this camera position (the sector calls it every frame; the shot tools call it for theirs). */
export function cullFor(cam) { cullNow?.(cam); }
/**
 * Draw call housekeeping, run once the sector is built. Door handles, kick plates and card readers cast no shadow and
 * are drawn only close by; indoor floors and inner doors are not drawn from well outside the building or from its roof.
 * @param {object} kit  @param {object} G  @param {number} RF roof level  @param {object[]} lids cache lids with the reach they are worth drawing at: [{ g, r }]
 */
export function trim(kit, G, RF, lids = []) {
  const inner = [], small = [], c = new THREE.Vector3(), roof = [], side = [];      // roof: out of sight from any room; side: seen from indoors only through the east door
  const door = (id) => G.world?.door?.(id) || null;
  const ball = (o) => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere; };
  for (const g of kit.core.dynamic.children) {
    if (!g.name.startsWith('door:comms.')) continue;
    if (g.name === 'door:comms.roof') roof.push(g); if (g.name === 'door:comms.side') side.push(g);
    const ind = INNER.includes(g.name.slice(11)), at = new THREE.Vector3(); if (ind) inner.push(g);
    g.updateWorldMatrix(true, true);
    g.traverse((o) => { if (!o.isMesh) return; const b = ball(o); if (ind || b.radius < 0.5) o.castShadow = false; if (!ind && b.radius < 0.5) { small.push({ o, at, r: 16 }); at.copy(b.center).applyMatrix4(o.matrixWorld); } });
  }
  for (const { g, r } of lids) if (g) { const at = g.getWorldPosition(new THREE.Vector3()); small.push({ o: g, at, r }); g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); }
  for (const o of kit.core.root.children) {
    if (!o.isMesh || !FLOORS.test(o.name)) continue;
    const b = ball(o), r = Math.min(b.radius, 6); c.copy(b.center).applyMatrix4(o.matrixWorld);
    if (c.x - r > BLD[0] - 8 && c.x + r < BLD[2] + 8 && c.z - r > BLD[1] - 14 && c.z + r < BLD[3] + 14) { o.castShadow = false; inner.push(o); }
  }
  for (const g of kit.core.dynamic.children) if (g.name === 'comms:dish') roof.push(g);
  let shown = true;
  cullNow = (cam) => {
    const dx = Math.max(BLD[0] - cam.x, 0, cam.x - BLD[2]), dz = Math.max(BLD[1] - cam.z, 0, cam.z - BLD[3]);
    const above = cam.y > RF + 0.9 && !(cam.x < -69.4 && cam.z < -104.6), show = !above && dx * dx + dz * dz < FAR * FAR;      // the stair head still looks down the well
    const indoors = dx === 0 && dz === 0 && cam.y < RF + 0.9, well = cam.x < -69.4 && cam.z < -104.6;
    for (const o of roof) o.visible = !indoors || well;
    for (const o of side) o.visible = !indoors || !!door('comms.east')?.isOpen;
    if (show !== shown) { shown = show; for (const o of inner) o.visible = show; }
    for (const s of small) s.o.visible = s.at.distanceToSquared(cam) < s.r * s.r;
  };
  return cullNow;
}
