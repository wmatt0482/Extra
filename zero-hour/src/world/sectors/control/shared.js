// Helix Control (designer CONTROL): shared numbers, palette and small builders for the sector modules.
// Levels: basement B, ground L, first floor F1. The core hall is a round pit: floor at B, catwalk ring at L.

export const RECT = [9, -128, 112, -49];
export const L = 0.15, B = -5, F1 = 4.55, GH = 4.0, F1H = 3.6, ROOF = 8.6;
export const BLOCK = [42, -116, 67, -62];                  // the enterable west block
export const CX = 86, CZ = -90, R = 17, DRUM_T = 0.6, DRUM_TOP = 13, NSEG = 32, DA = (Math.PI * 2) / NSEG;
export const RING_IN = 13.4;                               // inner edge of the catwalk ring
export const ZA = 'control.alarm';                         // WARDEN's red emergency lighting (on until the table is corrected)
export const NORTH = 0, EAST = 8, SOUTH = 16, WEST = 24;   // drum segment index at each compass point
export const RED = 0xff3524, AMBER = 0xffa722, CYAN = 0x59d8ff, WARM = 0xffe2bd, GREEN = 0x38e07a, OFF = 0x05070a;

/** Point on a circle round the core. theta: radians clockwise from north (seen on the map). */
export const ring = (theta, r, y = 0) => [CX + Math.sin(theta) * r, y, CZ - Math.cos(theta) * r];
/** Start angle of drum segment i (segment i is centred on i * DA). */
export const segStart = (i) => (i - 0.5) * DA;
/** Kit yaw in degrees for "facing outward at theta". */
export const yawOut = (theta) => (-theta * 180) / Math.PI;

export const MAT = {
  white: { name: 'concrete_panel', color: '#d3d8da' },
  panel: { name: 'concrete_panel', color: '#aab1b5' },
  shade: { name: 'concrete_panel', color: '#6f777d' },
  dark: { name: 'metal_painted', color: '#1c2229' },
  steel: { name: 'metal_painted', color: '#78828a' },
  pale: { name: 'metal_painted', color: '#c9cfd3' },
  band: { name: 'metal_painted', color: '#0f141a' },
  red: { name: 'metal_painted', color: '#b3261c' },
  teal: { name: 'metal_painted', color: '#2f6f78' },
  pave: { name: 'tiles_floor', color: '#a4a9ad' },
  paveDark: { name: 'tiles_floor', color: '#6d7276' },
  lobby: 'tiles_white',
  carpet: { name: 'carpet', color: '#5b6672' },
  floor: 'concrete_floor',
  wood: { name: 'wood_planks', color: '#b89a74' },
};

/** Emit glowing geometry for a light zone: fn(emissiveMaterial). Colour is a hex number. */
export function glow(kit, zone, hex, fn) {
  const c = kit.core, em = c.own.emissive(zone);
  c.color(hex);
  try { c.flags({ shadow: false }, () => fn(em)); } finally { c.color(null); }
}

/** A light fitting pair: warm white on mains power, red on the alarm zone. Returns nothing. */
export function lamp(kit, pos, o = {}) {
  if (o.white !== false) kit.light({ kind: o.kind || 'interior', pos, intensity: o.intensity, range: o.range, pool: o.pool, color: o.color });
  if (o.red !== false) kit.light({ kind: 'emergency', pos: [pos[0] + (o.dx ?? 0.5), pos[1], pos[2] + (o.dz ?? 0)], zone: ZA, always: false, intensity: o.redIntensity ?? 26, range: o.redRange ?? 11, pool: o.redPool ?? 3.4, flicker: o.flicker ?? 'pulse', priority: o.priority ?? 1 });
}

/** State-driven screens: indicators that are red while WARDEN holds the building and calm afterwards. */
export const screens = [];
/** Register a screen face (an indicator box). kind picks the calm colour. */
export function screen(kit, c, size, yawDeg = 0, kind = 'cyan', k = 1.2) {
  const i = kit.core.indicator(c, size, yawDeg, RED, k);
  screens.push({ i, kind, k });
  return i;
}

// ---- furniture (procedural: a few boxes each, merged into the static batches) --------------------------------
/** Office desk with monitor and chair. Local frame: the user sits on the +Z side, facing -Z (north at rotY 0). */
export function desk(kit, o = {}) {
  const c = kit.core, F = kit.F, w = o.w ?? 1.6, top = c.mat(o.top || MAT.pale), leg = c.mat(MAT.dark);
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.box(top, 0, 0.73, 0, w, 0.04, 0.78, 0, F.ALL);
    for (const sx of [-1, 1]) c.box(leg, sx * (w / 2 - 0.05), 0.355, 0, 0.04, 0.71, 0.7, 0, F.SIDES);
    c.box(leg, 0, 0.45, -0.33, w - 0.14, 0.42, 0.02, 0, F.SIDES);
    c.colBox(0, 0.38, 0, w, 0.76, 0.78, 0, 'metal');
    if (o.monitor !== false) {
      const n = o.monitors ?? 1;
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 0.62;
        c.box(leg, x, 0.76, -0.2, 0.2, 0.02, 0.14, 0, F.NOBOTTOM); c.box(leg, x, 0.86, -0.22, 0.04, 0.2, 0.03, 0, F.SIDES);
        c.box(leg, x, 1.08, -0.21, 0.58, 0.36, 0.03, 0, F.ALL);
        screen(kit, [x, 1.08, -0.192], [0.54, 0.32, 0.008], 0, o.kind || 'cyan', o.bright ?? 0.9);
      }
      c.box(leg, 0, 0.757, 0.12, 0.44, 0.014, 0.14, 0, F.NOBOTTOM);
    }
    if (o.chair !== false) chair(kit, { pos: [o.chairX ?? 0, 0, 0.72], rotY: o.chairYaw ?? 8 });
  });
}

/** Task chair. Faces -Z at rotY 0. */
export function chair(kit, o = {}) {
  const c = kit.core, F = kit.F, seat = c.mat(o.mat || MAT.dark), frame = c.mat(MAT.steel);
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.cyl(frame, [0, 0.04, 0], [0, 0.44, 0], 0.03, 0.03, { segs: 6, caps: 0 });
    c.box(frame, 0, 0.03, 0, 0.5, 0.03, 0.06, 0, F.NOBOTTOM); c.box(frame, 0, 0.03, 0, 0.06, 0.03, 0.5, 0, F.NOBOTTOM);
    c.box(seat, 0, 0.47, 0, 0.46, 0.07, 0.46, 0, F.ALL); c.box(seat, 0, 0.8, 0.22, 0.42, 0.5, 0.05, 0, F.ALL);
    c.colBox(0, 0.3, 0, 0.46, 0.6, 0.46, 0, 'metal');
  });
}

/** Operator console: a sloped desk with two screens and a status strip. The operator stands on +Z, facing -Z. */
export function consoleDesk(kit, o = {}) {
  const c = kit.core, F = kit.F, w = o.w ?? 2.2, body = c.mat(MAT.dark), trim = c.mat(MAT.steel);
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.box(body, 0, 0.45, -0.1, w, 0.9, 0.7, 0, F.NOBOTTOM);
    c.box(trim, 0, 0.92, 0.12, w + 0.04, 0.04, 0.5, 0, F.ALL);
    c.box(body, 0, 1.25, -0.36, w, 0.66, 0.1, 0, F.ALL);
    const n = Math.max(1, Math.round(w / 0.75));
    for (let k = 0; k < n; k++) screen(kit, [(k - (n - 1) / 2) * (w / n), 1.27, -0.305], [w / n - 0.1, 0.48, 0.008], 0, o.kind || 'cyan', 1.0);
    screen(kit, [0, 0.945, 0.02], [w - 0.3, 0.006, 0.05], 0, 'amber', 1.3);
    c.colBox(0, 0.8, -0.14, w, 1.6, 0.8, 0, 'metal');
    if (o.chair) chair(kit, { pos: [0, 0, 0.85], rotY: o.chairYaw ?? -6 });
  });
}

/** Server / switchgear cabinet with a column of status lights. Front faces -Z. */
export function cabinet(kit, o = {}) {
  const c = kit.core, F = kit.F, w = o.w ?? 0.8, h = o.h ?? 2.1, d = o.d ?? 0.9, body = c.mat(o.mat || MAT.dark);
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.box(body, 0, h / 2, 0, w, h, d, 0, F.NOBOTTOM);
    c.box(c.mat(MAT.steel), 0, h / 2, -d / 2 - 0.006, w - 0.12, h - 0.3, 0.012, 0, F.NZ | F.PX | F.NX | F.PY | F.NY);
    for (let k = 0; k < (o.leds ?? 4); k++) screen(kit, [-w / 2 + 0.16, h - 0.42 - k * 0.3, -d / 2 - 0.016], [0.1, 0.035, 0.008], 0, k % 3 === 0 ? 'amber' : 'green', 1.5);
    c.colBox(0, h / 2, 0, w, h, d, 0, 'metal');
  });
}

/** Low bench seat for lobbies and halls. Long axis along X. */
export function benchSeat(kit, o = {}) {
  const c = kit.core, F = kit.F, w = o.w ?? 2.4;
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.box(c.mat(MAT.dark), 0, 0.2, 0, w - 0.3, 0.4, 0.5, 0, F.SIDES);
    c.box(c.mat(o.mat || MAT.teal), 0, 0.46, 0, w, 0.12, 0.62, 0, F.ALL);
    c.colBox(0, 0.26, 0, w, 0.52, 0.62, 0, 'wood');
  });
}

/** Planter box with a shrub (one asset model each: use sparingly). */
export function planter(kit, o = {}) {
  const c = kit.core, F = kit.F, [w, d] = o.size || [1.0, 1.0], h = o.h ?? 0.55;
  kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
    c.box(c.mat(o.mat || MAT.white), 0, h / 2, 0, w, h, d, 0, F.SIDES);
    c.box(c.mat(MAT.white), 0, h + 0.03, 0, w + 0.08, 0.06, d + 0.08, 0, F.ALL);
    c.box(c.mat('dirt'), 0, h + 0.062, 0, w - 0.12, 0.004, d - 0.12, 0, F.PY);
    c.colBox(0, h / 2, 0, w, h, d, 0, 'concrete');
    for (const [px, pz, m] of o.plants || [[0, 0, 'bush']]) kit.prop(m === 'bush' ? 'bush_01' : m, { pos: [px, h, pz], collide: false, scale: o.scale ?? 1 });
  });
}
