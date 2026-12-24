// Breakwater Works: small harbour props the kit has no model for, built from kit primitives so that they
// merge into the district's static batches. Everything here emits in the current kit frame (kit.at).
// Colours are tints of materials the district already uses, so none of this adds a draw call.

/** Paint palette for the works: one place, so the crane, the boat and the sheds agree. */
export const PAL = {
  crane: { name: 'metal_painted', color: '#9c7a26', roughness: 0.7, metalness: 0.5 },       // weathered harbour-board ochre
  craneDark: { name: 'metal_painted', color: '#3a3324', roughness: 0.7, metalness: 0.5 },
  steel: { name: 'metal_painted', color: '#2b2f33', roughness: 0.55 },
  galv: { name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.7 },
  rust: 'metal_rust',
  timber: { name: 'wood_planks', color: '#74685a' },                                         // salt-bleached deck timber
  tar: { name: 'wood_planks', color: '#3a2f27' },                                            // tarred piles and posts
  hull: { name: 'metal_painted', color: '#1f3a44', roughness: 0.7 },                         // workboat hull: deep petrol blue
  hullRed: { name: 'metal_painted', color: '#6a231c', roughness: 0.8 },                      // boot topping at the waterline
  cream: { name: 'metal_painted', color: '#cfc7b0', roughness: 0.6 },
  rope: { name: 'fabric', color: '#b3945c' },
  ropeOld: { name: 'fabric', color: '#7d6a48' },
  net: { name: 'fabric', color: '#27443c' },
  orange: { name: 'plastic', color: '#d4501a', roughness: 0.6 },
  white: { name: 'plastic', color: '#e4e2da', roughness: 0.6 },
  yellow: { name: 'plastic', color: '#d9a81c', roughness: 0.6 },
  red: { name: 'plastic', color: '#a8261c', roughness: 0.6 },
  blue: { name: 'plastic', color: '#2a5d86', roughness: 0.6 },
  green: { name: 'plastic', color: '#2f6b4a', roughness: 0.6 },
  rubber: { name: 'rubber', color: '#161617' },
  pump: { name: 'metal_painted', color: '#4d6a5c', roughness: 0.5, metalness: 0.5 },         // machinery green
  pipe: { name: 'metal_painted', color: '#5d6f78', roughness: 0.5, metalness: 0.5 },
  valve: { name: 'metal_painted', color: '#9a2b20', roughness: 0.5 },
};
export const SODIUM = 0xff9a33;      // low-pressure sodium: the colour of the yard at night
export const NAV_RED = 0xff2a1a, NAV_GREEN = 0x2bff7a, RIDING = 0xfff2d8;

/**
 * Quad given by four corners in order round the edge, wound so that it faces `out` (a rough outward direction).
 * Saves working out the winding of every hull and roof panel by hand.
 */
export function face(kit, mat, p, out, opts) {
  const mr = kit.mat(mat), [a, b, c, d] = p;
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const dot = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2];
  if (dot >= 0) kit.core.quad(mr, a, b, c, d, opts); else kit.core.quad(mr, a, d, c, b, opts);
}

/** Convex polygon wound to face `out`. */
export function facePoly(kit, mat, pts, out) {
  const mr = kit.mat(mat), a = pts[0], b = pts[1], c = pts[pts.length - 1];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const dot = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2];
  kit.core.poly(mr, dot >= 0 ? pts : pts.slice().reverse());
}

/**
 * Ring (a torus drawn as straight tube segments). plane: 'y' lies flat, 'z' stands up facing north/south,
 * 'x' stands up facing east/west. arc (0..1) draws part of it from `start` (radians).
 */
export function ring(kit, mat, c, R, r, o = {}) {
  const mr = kit.mat(mat), plane = o.plane || 'y', segs = o.segs || 12, tube = o.tube || 5, arc = o.arc ?? 1, start = o.start || 0;
  const pt = (a) => (plane === 'y' ? [c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R] : plane === 'z' ? [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2]] : [c[0], c[1] + Math.sin(a) * R, c[2] + Math.cos(a) * R]);
  const n = Math.max(1, Math.round(segs * arc)), step = (Math.PI * 2 * arc) / n, e = (r * 0.3) / R;
  for (let i = 0; i < n; i++) { const m = typeof o.alt === 'function' ? kit.mat(o.alt(i)) : mr; kit.core.cyl(m, pt(start + i * step - e), pt(start + (i + 1) * step + e), r, r, { segs: tube, caps: 0 }); }
}

/** Ball drawn as four frustum bands (buoys, floats, a gull's body). sy squashes or stretches it vertically. */
export function ball(kit, mat, c, r, o = {}) {
  const mr = kit.mat(mat), segs = o.segs || 8, sy = o.sy ?? 1, lat = o.fine ? [-90, -62, -32, 0, 32, 62, 90] : [-90, -48, 0, 48, 90];
  for (let i = 0; i < lat.length - 1; i++) {
    const a0 = (lat[i] * Math.PI) / 180, a1 = (lat[i + 1] * Math.PI) / 180;
    kit.core.cyl(mr, [c[0], c[1] + Math.sin(a0) * r * sy, c[2]], [c[0], c[1] + Math.sin(a1) * r * sy, c[2]], Math.max(0.001, Math.cos(a0) * r), Math.max(0.001, Math.cos(a1) * r), { segs, caps: 0 });
  }
}

/** Coil of mooring rope lying on the ground: a few stacked turns and a loose tail. pos = centre on the ground. */
export function ropeCoil(kit, pos, o = {}) {
  const R = o.radius ?? 0.42, r = o.rope ?? 0.04, turns = o.turns ?? 3, mat = o.old ? PAL.ropeOld : PAL.rope, [x, y, z] = pos;
  kit.core.flags({ detail: true }, () => {
    for (let i = 0; i < turns; i++) ring(kit, mat, [x, y + r + i * r * 1.7, z], R - i * 0.035, r, { segs: 10, tube: 5, start: i * 0.4 });
    ring(kit, mat, [x, y + r, z], R - 0.11, r, { segs: 10, tube: 5 });
    const a = (o.tail ?? 40) * Math.PI / 180;
    kit._strut(kit.mat(mat), [x + Math.cos(a) * R, y + r, z + Math.sin(a) * R], [x + Math.cos(a) * (R + 0.7), y + r * 0.8, z + Math.sin(a) * (R + 0.7) + 0.25], r * 1.7, r * 1.7, true);
  });
  if (o.collide) kit.collider({ size: [R * 1.8, turns * r * 1.8 + 0.04, R * 1.8], pos: [x, y, z], surface: 'wood' });
}

/** Lifebuoy ring, orange with four white bands. c = centre, plane as for ring(). */
export function lifebuoy(kit, c, plane = 'z') {
  ring(kit, PAL.orange, c, 0.3, 0.07, { plane, segs: 12, tube: 6, alt: (i) => (i % 3 === 0 ? PAL.white : PAL.orange) });
}

/** Lifebuoy station: a timber post with a red backboard, the ring and its throw line. Faces local -Z. */
export function lifebuoyPost(kit, pos, facing = 0) {
  kit.at({ pos, rotY: facing }, () => {
    kit.box({ size: [0.1, 1.75, 0.1], pos: [0, 0, 0], mat: PAL.tar, collide: false });
    kit.box({ size: [0.78, 0.78, 0.03], pos: [0, 0.98, -0.065], mat: { name: 'metal_painted', color: '#a3231a', roughness: 0.7 }, collide: false });
    lifebuoy(kit, [0, 1.37, -0.15]);
    ring(kit, PAL.rope, [0.2, 1.02, -0.1], 0.09, 0.018, { plane: 'z', segs: 8, tube: 4 });
    kit.sign({ text: 'LIFEBUOY', pos: [0, 1.82, -0.052], facing: 0, style: 'danger', height: 0.11, width: 0.6 });
    kit.collider({ size: [0.3, 1.75, 0.3], pos: [0, 0, 0], surface: 'wood' });
  });
}

/**
 * One lobster pot: slatted base, three bent hoops, laths and netting. Local frame: base centre at the origin,
 * long axis along X (0.95 m), 0.5 m deep, 0.42 m high.
 */
export function lobsterPot(kit, pos, rotY = 0, o = {}) {
  const wood = kit.mat(o.old ? { name: 'wood_planks', color: '#5c5348' } : { name: 'wood_planks', color: '#8a7355' }), net = kit.mat('chainlink'), core = kit.core;
  const L = 0.95, hd = 0.25, H = 0.42;
  kit.at({ pos, rotY }, () => {
    core.box(wood, 0, 0.02, 0, L, 0.035, hd * 2, 0, kit.F.ALL);
    core.flags({ detail: true }, () => {
      for (const x of [-L / 2 + 0.02, 0, L / 2 - 0.02]) ring(kit, wood, [x, 0.035, 0], hd, 0.016, { plane: 'x', segs: 12, arc: 0.5, tube: 4 });
      for (const a of [30, 90, 150]) { const r = (a * Math.PI) / 180; kit._strut(wood, [-L / 2, 0.035 + Math.sin(r) * hd * (H / hd) * 0.6, Math.cos(r) * hd], [L / 2, 0.035 + Math.sin(r) * hd * (H / hd) * 0.6, Math.cos(r) * hd], 0.03, 0.012, false); }
    });
    // netting: a half-barrel of three panels
    const pr = [[hd, 0.04], [hd * 0.62, H * 0.47], [0, H * 0.6], [-hd * 0.62, H * 0.47], [-hd, 0.04]];
    core.flags({ shadow: false, detail: !!o.detail }, () => { for (let i = 0; i < 4; i++) core.quad(net, [-L / 2, pr[i][1], pr[i][0]], [L / 2, pr[i][1], pr[i][0]], [L / 2, pr[i + 1][1], pr[i + 1][0]], [-L / 2, pr[i + 1][1], pr[i + 1][0]], { double: true }); });
  });
}

/**
 * Stack of lobster pots: `cols` along X, `rows` deep, `high` layers, the top layer thinned out. pos = corner
 * (min x, ground, min z) of the stack in the local frame. One collision box for the lot.
 */
export function potStack(kit, pos, o = {}) {
  const cols = o.cols ?? 4, rows = o.rows ?? 2, high = o.high ?? 3, r = kit.rng(o.seed ?? `pots${pos[0]},${pos[2]}`), [x0, y0, z0] = pos, dx = 1.0, dz = 0.56, dy = 0.3;
  kit.at({ pos: [x0, y0, z0], rotY: o.rotY || 0 }, () => {
    let top = 0;
    for (let k = 0; k < high; k++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols - (k % 2); i++) {
      if (k === high - 1 && k > 0 && r() < 0.35) continue;
      lobsterPot(kit, [i * dx + 0.5 + (k % 2) * 0.5, k * dy, j * dz + 0.28], (r() - 0.5) * 6, { old: r() < 0.4 });
      top = Math.max(top, k + 1);
    }
    kit.collider({ size: [cols * dx, top * dy + 0.12, rows * dz], pos: [cols * dx / 2, 0, rows * dz / 2], surface: 'wood' });
  });
}

/** Pot buoy with its stick and flag, lying or standing. */
export function potBuoy(kit, pos, o = {}) {
  const mat = o.mat || PAL.orange, r = o.r ?? 0.17, [x, y, z] = pos;
  ball(kit, mat, [x, y + r, z], r, { segs: 10 });
  if (o.stick !== false) { kit.core.cyl(kit.mat(PAL.tar), [x, y + r * 1.9, z], [x + (o.lean || 0), y + r * 1.9 + 0.8, z], 0.012, 0.012, { segs: 4, caps: 0 }); }
}

/** Big steel mooring buoy on the ground (store) or afloat: drum body, rounded shoulders, top ring. */
export function mooringBuoy(kit, pos, o = {}) {
  const r = o.r ?? 0.55, mat = o.mat || { name: 'metal_painted', color: '#b3461c', roughness: 0.8 }, [x, y, z] = pos, mr = kit.mat(mat);
  kit.core.cyl(mr, [x, y, z], [x, y + r * 0.35, z], r * 0.72, r, { segs: 12, caps: 1 });
  kit.core.cyl(mr, [x, y + r * 0.35, z], [x, y + r * 1.15, z], r, r, { segs: 12, caps: 0 });
  kit.core.cyl(mr, [x, y + r * 1.15, z], [x, y + r * 1.5, z], r, r * 0.55, { segs: 12, caps: 2 });
  kit.core.cyl(kit.mat(PAL.steel), [x, y + r * 1.5, z], [x, y + r * 1.62, z], 0.07, 0.07, { segs: 6 });
  ring(kit, PAL.steel, [x, y + r * 1.72, z], 0.1, 0.02, { plane: 'z', segs: 8, tube: 4 });
  if (o.collide !== false) kit.collider({ size: [r * 1.7, r * 1.5, r * 1.7], pos: [x, y, z], surface: 'metal' });
}

/** Heap of net on the ground with a few floats showing. */
export function netHeap(kit, pos, o = {}) {
  const [x, y, z] = pos, w = o.size ?? 1.4, r = kit.rng(`net${x},${z}`);
  ball(kit, PAL.net, [x, y + 0.02, z], w * 0.5, { sy: 0.42, segs: 9 });
  ball(kit, { name: 'fabric', color: '#1f3832' }, [x + w * 0.3, y + 0.02, z + w * 0.18], w * 0.32, { sy: 0.5, segs: 7 });
  for (let i = 0; i < (o.floats ?? 5); i++) { const a = r() * 6.28, d = r() * w * 0.38; ball(kit, r() < 0.5 ? PAL.orange : PAL.yellow, [x + Math.cos(a) * d, y + w * 0.2 * (1 - d / w) + 0.03, z + Math.sin(a) * d], 0.07, { segs: 9 }); }
  if (o.collide !== false) kit.collider({ size: [w * 0.8, w * 0.18, w * 0.8], pos: [x, y, z], surface: 'carpet' });
}

/** Stack of plastic fish boxes. pos = base centre. */
export function fishBoxes(kit, pos, o = {}) {
  const n = o.n ?? 4, r = kit.rng(`fb${pos[0]},${pos[2]}`), cols = [PAL.blue, PAL.yellow, PAL.white, PAL.blue, PAL.green];
  kit.at({ pos, rotY: o.rotY || 0 }, () => {
    for (let i = 0; i < n; i++) {
      const m = cols[Math.floor(r() * cols.length)], yaw = (r() - 0.5) * 8, y = i * 0.26;
      kit.box({ size: [0.78, 0.24, 0.48], pos: [0, y, 0], rotY: yaw, mat: m, collide: false, faces: kit.F.SIDES | kit.F.NY });
      kit.box({ size: [0.7, 0.02, 0.4], pos: [0, y + 0.03, 0], rotY: yaw, mat: { name: 'plastic', color: '#20262b' }, collide: false, faces: kit.F.PY });
      kit.box({ size: [0.82, 0.035, 0.52], pos: [0, y + 0.215, 0], rotY: yaw, mat: m, collide: false, faces: kit.F.SIDES | kit.F.PY | kit.F.NY });
    }
    kit.collider({ size: [0.8, n * 0.26, 0.5], pos: [0, 0, 0], surface: 'plastic' });
  });
}

/** A herring gull standing on something. pos = its feet. yaw in degrees (0 looks north). */
export function gull(kit, pos, yaw = 0) {
  kit.at({ pos, rotY: yaw }, () => {
    kit.core.flags({ detail: true }, () => {
      const w = { name: 'plastic', color: '#d9d8d2', roughness: 0.8 }, g = { name: 'plastic', color: '#8e949b', roughness: 0.8 };
      kit.core.cyl(kit.mat(w), [0, 0.19, 0.12], [0, 0.22, -0.02], 0.045, 0.085, { segs: 6, caps: 1 });       // tail to chest
      kit.core.cyl(kit.mat(g), [0, 0.225, 0.2], [0, 0.235, -0.0], 0.03, 0.09, { segs: 6, caps: 1 });         // folded wings
      kit.core.cyl(kit.mat(w), [0, 0.22, -0.02], [0, 0.25, -0.12], 0.085, 0.05, { segs: 6, caps: 0 });
      kit.core.cyl(kit.mat(w), [0, 0.25, -0.1], [0, 0.34, -0.13], 0.045, 0.042, { segs: 6, caps: 2 });       // neck and head
      kit.core.cyl(kit.mat(PAL.yellow), [0, 0.33, -0.16], [0, 0.315, -0.235], 0.016, 0.004, { segs: 4, caps: 0 });
      for (const s of [-0.03, 0.03]) kit.core.cyl(kit.mat(PAL.yellow), [s, 0, 0.01], [s, 0.16, 0.02], 0.006, 0.006, { segs: 3, caps: 0 });
    });
  });
}

/** Handwheel on a rising stem (a gate valve's wheel). c = wheel centre; plane as for ring(). */
export function handwheel(kit, c, R = 0.26, plane = 'y', mat = PAL.valve) {
  const mr = kit.mat(mat);
  ring(kit, mat, c, R, 0.022, { plane, segs: 12, tube: 5 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4, ca = Math.cos(a) * R, sa = Math.sin(a) * R;
    const p = plane === 'y' ? [c[0] + ca, c[1], c[2] + sa] : plane === 'z' ? [c[0] + ca, c[1] + sa, c[2]] : [c[0], c[1] + sa, c[2] + ca];
    kit._strut(mr, c, p, 0.03, 0.03, false);
  }
  const hub = plane === 'y' ? [[c[0], c[1] - 0.03, c[2]], [c[0], c[1] + 0.03, c[2]]] : plane === 'z' ? [[c[0], c[1], c[2] - 0.03], [c[0], c[1], c[2] + 0.03]] : [[c[0] - 0.03, c[1], c[2]], [c[0] + 0.03, c[1], c[2]]];
  kit.core.cyl(mr, hub[0], hub[1], 0.05, 0.05, { segs: 6 });
}

/** Gate valve in a horizontal pipe run along `axis` ('x' | 'z'): body, bonnet, stem and handwheel on top. c = pipe centre. */
export function gateValve(kit, c, r, axis = 'z') {
  const body = kit.mat(PAL.pipe), [x, y, z] = c, a = axis === 'x' ? [r * 1.6, 0, 0] : [0, 0, r * 1.6];
  kit.core.cyl(body, [x - a[0], y, z - a[2]], [x + a[0], y, z + a[2]], r * 1.35, r * 1.35, { segs: 10 });
  kit.core.cyl(body, [x, y + r, z], [x, y + r * 2.6, z], r * 0.8, r * 0.55, { segs: 8, caps: 2 });
  kit.core.cyl(kit.mat(PAL.galv), [x, y + r * 2.6, z], [x, y + r * 3.9, z], 0.022, 0.022, { segs: 5, caps: 0 });
  handwheel(kit, [x, y + r * 3.9, z], Math.max(0.2, r * 1.15));
}

/** Battery storm lantern somebody left burning: works with the yard power off. pos = its base. o: light options. */
export function lantern(kit, pos, o = {}) {
  const [x, y, z] = pos, st = kit.mat(PAL.steel), core = kit.core;
  core.cyl(st, [x, y, z], [x, y + 0.05, z], 0.085, 0.085, { segs: 10 }); core.cyl(st, [x, y + 0.23, z], [x, y + 0.3, z], 0.09, 0.03, { segs: 10 });
  lens(kit, 'always', 0xffb45e, [x, y + 0.14, z], [0.07, 0.17, 0.07]);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78, c = Math.cos(a) * 0.075, s = Math.sin(a) * 0.075; core.cyl(st, [x + c, y + 0.05, z + s], [x + c, y + 0.23, z + s], 0.006, 0.006, { segs: 3, caps: 0 }); }
  ring(kit, PAL.steel, [x, y + 0.31, z], 0.07, 0.007, { plane: 'x', segs: 8, tube: 3, arc: 0.5 });
  kit.light({ kind: 'interior', pos: [x, y + 0.42, z + 0.12], always: true, color: 0xffb45e, intensity: 12, range: 8, fixture: false, pool: false, glow: 0.35, ...o });
}

/** Old tyre hung as a fender. c = centre; plane 'x' hangs flat against a north-south side, 'z' against an east-west one. */
export function tyre(kit, c, plane = 'x', R = 0.3) { ring(kit, PAL.rubber, c, R, R * 0.36, { plane, segs: 10, tube: 6 }); }

/** Glowing lens: a small box of the zone's emissive material (or 'always'). */
export function lens(kit, zone, hex, c, size, yawRad = 0) {
  const em = kit.core.own.emissive(zone), col = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  kit.core.colorRGB(col[0], col[1], col[2]);
  kit.core.flags({ shadow: false }, () => kit.core.box(em, c[0], c[1], c[2], size[0], size[1], size[2], yawRad, kit.F.ALL));
  kit.core.color(null);
}

/** Small moving things are dropped at about 38 m (kit/cull.js). A landmark light or figure opts out here; use it sparingly. */
export function seenFromAfar(group) { group.traverse((m) => { if (m.isMesh) m.frustumCulled = false; }); }
