// Old Town: small hand-built set pieces shared by the court and the alleys. Everything here is static
// batched geometry (a handful of materials, tinted), so a whole alley of it costs no extra draw calls.
const DEG = Math.PI / 180;
const CLOTH = ['#b9b2a2', '#8f3b34', '#3d5a80', '#c9a227', '#5b7a5e', '#d8d3c4', '#7a4b6a', '#2f3e46', '#c46b3a', '#9aa7b0'];

/** A point on a sagging line from a to b at t (0..1). */
const sagAt = (a, b, sag, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];

/**
 * Laundry line between two wall points with washing pegged along it: shirts, towels, sheets, trousers.
 * `density` 0..1 is how full the line is.
 */
export function laundry(kit, a, b, seed, density = 0.75) {
  const c = kit.core, r = kit.rng('laundry' + seed), L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = L * 0.045 + 0.05;
  kit.cable({ from: a, to: b, sag, radius: 0.008, mat: { name: 'plastic', color: '#c9c4b4' } });
  const ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L;
  let s = 0.35 + r() * 0.3;
  c.flags({ shadow: false }, () => {
    while (s < L - 0.5) {
      const kind = r(), w = kind < 0.3 ? 0.9 + r() * 0.5 : kind < 0.65 ? 0.5 + r() * 0.12 : 0.36 + r() * 0.1, h = kind < 0.3 ? 0.9 + r() * 0.5 : kind < 0.65 ? 0.62 + r() * 0.1 : 0.82 + r() * 0.12;
      if (s + w > L - 0.25) break;
      if (r() < density) {
        const m = kit.mat({ name: 'fabric', color: CLOTH[Math.floor(r() * CLOTH.length)] });
        const p0 = sagAt(a, b, sag, s / L), p1 = sagAt(a, b, sag, (s + w) / L), sw = (r() - 0.5) * 0.07, dn = (p, d, k = 0) => [p[0] - uz * sw * k, p[1] - d, p[2] + ux * sw * k];
        if (kind >= 0.65) {              // trousers: two legs from a waistband
          const mid = sagAt(a, b, sag, (s + w / 2) / L), g = 0.03;
          c.quad(m, dn(p0, h, 1), [mid[0] - ux * g, mid[1] - h, mid[2] - uz * g], [mid[0] - ux * g, mid[1] - 0.02, mid[2] - uz * g], dn(p0, 0.02), { double: true });
          c.quad(m, [mid[0] + ux * g, mid[1] - h, mid[2] + uz * g], dn(p1, h, 1), dn(p1, 0.02), [mid[0] + ux * g, mid[1] - 0.02, mid[2] + uz * g], { double: true });
          c.quad(m, dn(p0, 0.3), dn(p1, 0.3), dn(p1, 0.02), dn(p0, 0.02), { double: true });
        } else {
          c.quad(m, dn(p0, h, 1), dn(p1, h, 1), dn(p1, 0.02), dn(p0, 0.02), { double: true });
          if (kind >= 0.3) {             // shirt: sleeves hanging off the shoulders
            const sl = 0.2;
            c.quad(m, [p0[0] - ux * sl, p0[1] - 0.42, p0[2] - uz * sl], dn(p0, 0.34), dn(p0, 0.04), [p0[0] - ux * sl * 0.8, p0[1] - 0.16, p0[2] - uz * sl * 0.8], { double: true });
            c.quad(m, dn(p1, 0.34), [p1[0] + ux * sl, p1[1] - 0.42, p1[2] + uz * sl], [p1[0] + ux * sl * 0.8, p1[1] - 0.16, p1[2] + uz * sl * 0.8], dn(p1, 0.04), { double: true });
          }
        }
      }
      s += w + 0.12 + r() * 0.3;
    }
  });
}

const BULBS = [[1, 0.78, 0.42], [1, 0.78, 0.42], [1, 0.78, 0.42], [1, 0.62, 0.3], [1, 0.45, 0.35], [0.55, 0.9, 0.75], [1, 0.85, 0.55]];
/**
 * A string of festoon bulbs from a to b. The bulbs belong to the Old Town power zone: black glass in the
 * blackout, warm when the transformer comes back. Returns the bulb positions.
 */
export function festoon(kit, a, b, o = {}) {
  const c = kit.core, F = kit.F, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = o.sag ?? L * 0.06, n = Math.max(2, Math.round(L / (o.spacing ?? 0.85)));
  const r = kit.rng('festoon' + a[0] + a[2] + b[0] + b[2]), em = c.own.emissive(o.zone ?? 'oldtown'), sock = kit.mat({ name: 'plastic', color: '#17181a' }), out = [];
  kit.cable({ from: a, to: b, sag, radius: 0.011, segs: Math.max(6, Math.min(14, Math.round(L / 2))) });
  c.flags({ shadow: false, detail: true }, () => {
    for (let i = 1; i < n; i++) {
      const p = sagAt(a, b, sag, i / n), col = o.color || BULBS[Math.floor(r() * BULBS.length)];
      c.box(sock, p[0], p[1] - 0.035, p[2], 0.035, 0.05, 0.035, 0, F.SIDES);
      c.colorRGB(col[0], col[1], col[2]); c.box(em, p[0], p[1] - 0.105, p[2], 0.075, 0.095, 0.075, 0, F.ALL); c.color(null);
      out.push(p);
    }
  });
  return out;
}

/** Market stall shut for the night: timber frame, striped canvas roof, canvas drops laced down over the counter. */
export function stall(kit, pos, rotY, color, name) {
  const c = kit.core, F = kit.F, wood = kit.mat({ name: 'wood_planks', color: '#6b5138' }), can = kit.mat({ name: 'fabric', color }), pale = kit.mat({ name: 'fabric', color: '#cfc7b2' }), tarp = kit.mat({ name: 'tarp', color: '#8d9a86' });
  const W = 2.6, D = 1.7, hw = W / 2, hd = D / 2, H0 = 2.05, H1 = 2.55;
  kit.at({ pos, rotY }, () => {
    for (const [x, z, h] of [[-hw, -hd, H0], [hw, -hd, H0], [-hw, hd, H1 - 0.12], [hw, hd, H1 - 0.12]]) c.box(wood, x, h / 2, z, 0.07, h, 0.07, 0, F.SIDES);
    c.box(wood, 0, 0.86, -hd + 0.28, W, 0.05, 0.56, 0, F.ALL); c.box(wood, 0, 0.43, -hd + 0.05, W - 0.08, 0.82, 0.03, 0, F.NZ | F.PZ);          // counter and its front board
    c.box(wood, 0, 0.45, hd - 0.02, W - 0.08, 0.9, 0.03, 0, F.NZ | F.PZ);
    // roof: seven stripes sloping to the front, with a scalloped valance
    const n = 7, sw = (W + 0.5) / n;
    c.flags({ shadow: true }, () => {
      for (let i = 0; i < n; i++) {
        const x0 = -hw - 0.25 + i * sw, x1 = x0 + sw, m = i % 2 ? pale : can;
        c.quad(m, [x0, H0, -hd - 0.35], [x1, H0, -hd - 0.35], [x1, H1, hd + 0.1], [x0, H1, hd + 0.1], { double: true });
        c.quad(m, [x0, H0 - 0.2, -hd - 0.35], [x1, H0 - 0.2, -hd - 0.35], [x1, H0, -hd - 0.35], [x0, H0, -hd - 0.35], { double: true });
      }
    });
    // canvas drops: front laced to the counter, sides and back down to the ground
    c.quad(tarp, [hw - 0.04, 0.9, -hd - 0.02], [-hw + 0.04, 0.9, -hd - 0.02], [-hw + 0.04, H0 - 0.04, -hd - 0.06], [hw - 0.04, H0 - 0.04, -hd - 0.06], { double: true });
    for (const s of [-1, 1]) c.quad(tarp, [s * (hw + 0.02), 0.06, -hd + 0.6], [s * (hw + 0.02), 0.06, hd], [s * (hw + 0.02), H1 - 0.2, hd], [s * (hw + 0.02), H0 - 0.05, -hd + 0.6], { double: true });
    c.quad(tarp, [-hw, 0.06, hd + 0.03], [hw, 0.06, hd + 0.03], [hw, H1 - 0.16, hd + 0.03], [-hw, H1 - 0.16, hd + 0.03], { double: true });
    // the back and sides: battens lashed over the canvas, a shelf of crates and somebody's notices
    for (const y of [0.55, 1.35, 2.1]) c.box(wood, 0, y, hd + 0.05, W + 0.04, 0.07, 0.03, 0, F.ALL);
    for (const x of [-hw + 0.05, 0, hw - 0.05]) c.box(wood, x, 1.2, hd + 0.062, 0.06, 2.3, 0.03, 0, F.ALL);
    for (const s of [-1, 1]) for (const y of [0.55, 1.5]) c.box(wood, s * (hw + 0.035), y, 0.3, 0.03, 0.07, D - 0.62, 0, F.ALL);
    kit.box({ size: [0.62, 0.34, 0.4], pos: [-0.72, 0, hd + 0.32], rotY: 4, mat: { name: 'wood_planks', color: '#8a6f4a' } }); kit.box({ size: [0.56, 0.3, 0.38], pos: [-0.7, 0.34, hd + 0.31], rotY: -7, mat: { name: 'wood_planks', color: '#75603f' } });
    kit.sign({ text: 'BACK AT\nFIRST LIGHT', style: 'info', pos: [0.62, 1.68, hd + 0.085], facing: 180, height: 0.34, width: 0.5 });
    if (name) kit.sign({ text: name, style: 'shop', pos: [0, H0 + 0.36, -hd - 0.36], facing: 0, height: 0.3, width: W - 0.2, backing: { name: 'wood_planks', color: '#3b2c20' } });
  });
  kit.collider({ size: [W, 2.0, D], pos, rotY, surface: 'wood' });
}

/** A paper poster or notice pasted on a wall. `facing` is the wall's outward direction. */
export function poster(kit, text, pos, facing, o = {}) {
  kit.sign({ text, style: o.style || 'info', pos, facing, height: o.height ?? 0.6, width: o.width ?? 0.45, color: o.color, bg: o.bg, lift: 0.01 });
}

/** Vertical drainpipe on a wall, with a shoe at the bottom. */
export function drainpipe(kit, x, z, y0, y1, o = {}) {
  kit.pipe({ path: [[x, y0 + 0.1, z], [x, y1, z]], radius: 0.055, mat: { name: 'metal_painted', color: o.color || '#3d4247' }, collide: false, flanges: false, segs: 6 });
}

/** Wall-mounted electricity meters with conduit: a row of small boxes people stop noticing. */
export function meters(kit, pos, facing, n = 3) {
  const c = kit.core, F = kit.F, grey = kit.mat({ name: 'metal_painted', color: '#6f767c' }), dark = kit.mat({ name: 'plastic', color: '#1a1c1f' });
  kit.at({ pos, rotY: facing }, () => {
    c.flags({ shadow: false }, () => {
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.34; c.box(grey, x, 0, -0.07, 0.26, 0.36, 0.14, 0, F.ALL); c.box(dark, x, 0.05, -0.145, 0.13, 0.1, 0.01, 0, F.NZ); }
      c.box(grey, 0, 0.27, -0.03, n * 0.34 + 0.1, 0.05, 0.06, 0, F.ALL);
    });
    kit.pipe({ path: [[-(n * 0.17), 0.27, -0.03], [-(n * 0.17) - 0.2, 0.27, -0.03], [-(n * 0.17) - 0.2, 2.6, -0.03]], radius: 0.02, collide: false, flanges: false, segs: 5 });
  });
}

/** A resident at a lit window: head and shoulders cut out against the glow. Local frame: pane at z = 0, facing -Z. */
export function silhouette(c, mat, x, y, w, h, lean = 0) {
  const s = Math.min(w, h) * 0.9, hx = x + lean * s * 0.25;
  c.quad(mat, [x + s * 0.34, y, 0], [x - s * 0.34, y, 0], [x - s * 0.3, y + s * 0.5, 0], [x + s * 0.3, y + s * 0.5, 0]);                 // shoulders
  c.quad(mat, [x + s * 0.3, y + s * 0.5, 0], [x - s * 0.3, y + s * 0.5, 0], [hx - s * 0.1, y + s * 0.62, 0], [hx + s * 0.1, y + s * 0.62, 0]); // neck
  c.poly(mat, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; return [hx - Math.cos(a) * s * 0.17, y + s * 0.78 + Math.sin(a) * s * 0.2, 0]; }));
}

const STYLES = { apt: { bay: 2.9, win: [1.1, 1.7], sill: 0.85 }, old: { bay: 3.2, win: [1.05, 1.85], sill: 0.8 }, stu: { bay: 3.3, win: [1.25, 1.5], sill: 0.95 } };
/**
 * Where kit.building put a window: the same bay arithmetic as the facade code, so overlays line up with the
 * recess. storey 0 is the first floor above the shops; storey -1 is the ground storey of a shell with no shop.
 * @returns {{ pos:number[], facing:string, w:number, h:number }} pos = bottom centre of the opening on the wall plane
 */
export function windowAt(rect, side, style, bay, storey, o = {}) {
  const st = STYLES[style], [x0, z0, x1, z1] = rect, len = side === 'n' || side === 's' ? x1 - x0 : z1 - z0, y0 = o.y0 ?? 0.15, g = o.g ?? 3.9;
  const margin = Math.min(0.9, len * 0.12), n = Math.max(1, Math.floor((len - margin * 2) / st.bay)), bw = (len - margin * 2) / n, cx = margin + (bay + 0.5) * bw, w = Math.min(st.win[0], bw - 0.35);
  let y, h;
  if (storey < 0) { y = y0 + Math.max(st.sill, 1.0); h = Math.min(y0 + g - 0.45, y + st.win[1]) - y; }
  else { y = y0 + g + storey * 3.2 + st.sill; h = Math.min(st.win[1], 3.2 - st.sill - 0.35); }
  const pos = side === 'n' ? [x0 + cx, y, z0] : side === 'e' ? [x1, y, z0 + cx] : side === 's' ? [x1 - cx, y, z1] : [x0, y, z1 - cx];
  return { pos, facing: side, w, h };
}

export { DEG, sagAt };

// ---- small batched stand-ins for the densest models. All of them share the painted-metal and planks materials. -----

/** Slatted market crate, 0.6 x 0.4 m and 0.25 m high, with something in it now and then. */
export function crate(kit, pos, rotY = 0, o = {}) {
  const c = kit.core, F = kit.F, m = kit.mat({ name: 'plastic', color: o.color || '#a85a24' }), r = kit.rng('crate' + pos[0] + pos[1] + pos[2]), fill = r();
  kit.at({ pos, rotY }, () => {
    c.box(m, 0, 0.02, 0, 0.58, 0.03, 0.38, 0, F.ALL);
    for (const y of [0.075, 0.155, 0.228]) { for (const z of [-0.19, 0.19]) c.box(m, 0, y, z, 0.6, 0.044, 0.016, 0, F.ALL); for (const x of [-0.292, 0.292]) c.box(m, x, y, 0, 0.016, 0.044, 0.38, 0, F.ALL); }
    for (const x of [-0.285, 0.285]) for (const z of [-0.185, 0.185]) c.box(m, x, 0.125, z, 0.03, 0.25, 0.03, 0, F.SIDES);
    if (fill < 0.6) c.flags({ shadow: false }, () => { const f = kit.mat({ name: 'plastic', color: ['#8c2f22', '#b98a2a', '#4f6a35'][Math.floor(r() * 3)] }); for (let i = 0; i < 8; i++) c.cyl(f, [-0.21 + (i % 4) * 0.14, 0.1, -0.09 + Math.floor(i / 4) * 0.18], [-0.21 + (i % 4) * 0.14, 0.19, -0.09 + Math.floor(i / 4) * 0.18], 0.066, 0.045, { segs: 7, caps: 2 }); });
  });
  if (o.collide !== false) kit.collider({ size: [0.6, 0.25, 0.4], pos, rotY, surface: 'wood' });
}

/** Terracotta pot with something green in it that somebody waters. */
export function pot(kit, pos, rotY = 0, o = {}) {
  const c = kit.core, k = o.scale || 1, clay = kit.mat({ name: 'plastic', color: o.color || '#8a4a2e' });
  c.cyl(clay, pos, [pos[0], pos[1] + 0.36 * k, pos[2]], 0.15 * k, 0.22 * k, { segs: 12, caps: 0 }); c.cyl(clay, [pos[0], pos[1] + 0.34 * k, pos[2]], [pos[0], pos[1] + 0.4 * k, pos[2]], 0.24 * k, 0.24 * k, { segs: 12, caps: 0 });
  c.cyl(kit.mat({ name: 'dirt', color: '#3f342a' }), [pos[0], pos[1] + 0.3 * k, pos[2]], [pos[0], pos[1] + 0.35 * k, pos[2]], 0.215 * k, 0.215 * k, { segs: 12, caps: 2 });
  kit.prop('weeds_02', { pos: [pos[0], pos[1] + 0.33 * k, pos[2]], rotY, scale: 1.15 * k, collide: false });
  kit.collider({ size: [0.44 * k, 0.5 * k, 0.44 * k], pos });
}

/** Portable generator in a tube frame. */
export function genset(kit, pos, rotY = 0) {
  const c = kit.core, F = kit.F, tank = kit.mat({ name: 'metal_painted', color: '#b8861e' }), dark = kit.mat({ name: 'metal_painted', color: '#1f2326' }), grey = kit.mat({ name: 'metal_painted', color: '#6d7377' });
  kit.at({ pos, rotY }, () => {
    for (const z of [-0.26, 0.26]) { kit._strut(dark, [-0.36, 0.05, z], [0.36, 0.05, z], 0.035, 0.035); kit._strut(dark, [-0.36, 0.58, z], [0.36, 0.58, z], 0.035, 0.035); for (const x of [-0.36, 0.36]) kit._strut(dark, [x, 0.03, z], [x, 0.6, z], 0.035, 0.035); }
    for (const x of [-0.36, 0.36]) kit._strut(dark, [x, 0.58, -0.26], [x, 0.58, 0.26], 0.035, 0.035);
    c.box(tank, 0, 0.5, 0, 0.6, 0.15, 0.44, 0, F.ALL); c.cyl(dark, [0.1, 0.57, 0], [0.1, 0.62, 0], 0.05, 0.05, { segs: 10, caps: 2 });
    c.box(dark, -0.12, 0.24, 0, 0.36, 0.34, 0.36, 0, F.ALL); for (let i = 0; i < 5; i++) c.box(grey, -0.12, 0.12 + i * 0.06, 0, 0.4, 0.014, 0.4, 0, F.ALL);
    c.cyl(grey, [0.1, 0.24, 0], [0.33, 0.24, 0], 0.15, 0.15, { segs: 14, caps: 3 }); c.box(dark, 0.14, 0.27, -0.235, 0.34, 0.24, 0.03, 0, F.ALL); for (const x of [0.06, 0.15, 0.24]) c.box(tank, x, 0.27, -0.253, 0.05, 0.05, 0.01, 0, F.ALL);
  });
  kit.collider({ size: [0.8, 0.62, 0.58], pos, rotY, surface: 'metal' });
}

/** Window air conditioner on brackets. Origin at the wall side of its bottom edge, facing out along local -Z. */
export function wallUnit(kit, pos, facing) {
  const c = kit.core, F = kit.F, body = kit.mat({ name: 'metal_painted', color: '#9b9c96' }), dark = kit.mat({ name: 'metal_painted', color: '#2c3034' });
  kit.at({ pos, rotY: facing }, () => {
    c.box(body, 0, 0.28, -0.2, 0.82, 0.54, 0.34, 0, F.ALL); c.cyl(dark, [-0.12, 0.28, -0.372], [-0.12, 0.28, -0.378], 0.21, 0.21, { segs: 16, caps: 2 }); for (let i = 0; i < 4; i++) c.box(body, -0.12, 0.13 + i * 0.1, -0.384, 0.42, 0.014, 0.008, 0, F.ALL);
    for (let i = 0; i < 6; i++) c.box(dark, 0.27, 0.12 + i * 0.06, -0.373, 0.16, 0.02, 0.006, 0, F.NZ);
    for (const x of [-0.32, 0.32]) { kit._strut(dark, [x, 0, 0], [x, 0, -0.36], 0.035, 0.035); kit._strut(dark, [x, -0.26, 0], [x, 0, -0.32], 0.03, 0.03); }
    kit._strut(dark, [0.36, 0.2, -0.05], [0.44, -0.5, -0.02], 0.025, 0.025, false);
  });
}
