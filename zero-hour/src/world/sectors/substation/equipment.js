// ZERO HOUR - Breakwater Substation: switchyard equipment (designer SUBSTATION).
// Builders for the steel and porcelain of the yard: lattice columns and trusses, insulator strings, post
// insulators, power transformers, bay control kiosks, disconnect stands, flood masts, capacitor banks,
// lightning masts and cable sealing ends. Everything is static kit geometry: tints are vertex colours, so the
// whole yard stays inside a handful of materials. Local frames follow the kit: -Z is "front", +X is right.

export function createParts(kit) {
  const C = kit.core, F = kit.F;
  const M = (s) => kit.mat(s);
  const STEEL = M({ name: 'metal_painted', color: '#3a4046', roughness: 0.6, metalness: 0.5 });      // lattice and frames
  const GALV = M({ name: 'metal_painted', color: '#8b939a', roughness: 0.4, metalness: 0.5 });       // galvanised stands and poles
  const TANK = M({ name: 'metal_painted', color: '#6c7a74', roughness: 0.6 });                       // transformer grey-green
  const TANK_D = M({ name: 'metal_painted', color: '#515d59', roughness: 0.6 });
  const FIN = M({ name: 'metal_painted', color: '#7c8a84', roughness: 0.6 });
  const KIOSK = M({ name: 'metal_painted', color: '#a9aea2', roughness: 0.6 });
  const DARK = M({ name: 'metal_painted', color: '#1e2124', roughness: 0.6 });
  const RED = M({ name: 'metal_painted', color: '#a5281c', roughness: 0.6 });
  const PORC = M({ name: 'ceramic', color: '#70493a' });                                              // brown glazed porcelain
  const PORC_G = M({ name: 'ceramic', color: '#9aa3a0' });                                            // grey composite housings
  // bright metal shares the galvanised finish (colour only), so it all merges into one draw
  const COPPER = M({ name: 'metal_painted', color: '#b0683f', roughness: 0.4, metalness: 0.5 }), ALU = M({ name: 'metal_painted', color: '#c2c8cd', roughness: 0.4, metalness: 0.5 });
  const CONC = M('concrete'), HAZ = M('hazard_stripes');
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  /** Glowing box that follows a power zone. */
  const glow = (zone, hex, cx, cy, cz, sx, sy, sz, faces = F.ALL) => { C.color(hex); C.flags({ shadow: false }, () => C.box(C.own.emissive(zone), cx, cy, cz, sx, sy, sz, 0, faces)); C.color(null); };

  /**
   * Square lattice column from `base` up by H, tapering from width w0 to w1: four legs, a ring and one diagonal
   * per face per panel. Collides as one box unless collide:false.
   */
  function lattice(base, H, w0, w1 = w0, o = {}) {
    const [bx, by, bz] = base, leg = o.leg ?? 0.09, br = o.brace ?? 0.05, m = o.mat || STEEL, panels = o.panels || Math.max(2, Math.round(H / 1.6));
    const corner = (k, t) => { const w = (w0 + (w1 - w0) * t) / 2; return [bx + (k === 0 || k === 3 ? -w : w), by + H * t, bz + (k < 2 ? -w : w)]; };
    for (let k = 0; k < 4; k++) kit._strut(m, corner(k, 0), corner(k, 1), leg, leg, false);
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels, t1 = (i + 1) / panels;
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4, flip = (i + k) % 2 === 0;
        kit._strut(m, corner(k, t1), corner(k2, t1), br, br, false);
        kit._strut(m, corner(flip ? k : k2, t0), corner(flip ? k2 : k, t1), br, br, false);
      }
    }
    if (o.collide !== false) { const w = Math.max(w0, w1); C.colBox(bx, by + H / 2, bz, w, H, w, 0, 'metal'); }
  }

  /** Horizontal lattice girder from a to b (bottom centre line), `depth` tall and `width` across. */
  function truss(a, b, depth = 0.8, width = 0.8, o = {}) {
    const m = o.mat || STEEL, ch = o.chord ?? 0.08, br = o.brace ?? 0.045;
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz) || 1, px = (-dz / len) * width / 2, pz = (dx / len) * width / 2;
    const n = o.panels || Math.max(2, Math.round(len / (depth * 1.25)));
    const pt = (t, side, top) => [a[0] + dx * t + px * side, a[1] + (b[1] - a[1]) * t + (top ? depth : 0), a[2] + dz * t + pz * side];
    for (const side of [-1, 1]) for (const top of [0, 1]) kit._strut(m, pt(0, side, top), pt(1, side, top), ch, ch, true);
    for (let i = 0; i <= n; i++) { const t = i / n; kit._strut(m, pt(t, -1, 0), pt(t, 1, 0), br, br, false); kit._strut(m, pt(t, -1, 1), pt(t, 1, 1), br, br, false); }
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, up = i % 2 === 0;
      for (const side of [-1, 1]) kit._strut(m, pt(t0, side, up ? 0 : 1), pt(t1, side, up ? 1 : 0), br, br, false);
      kit._strut(m, pt(t0, up ? -1 : 1, 1), pt(t1, up ? 1 : -1, 1), br, br, false);
    }
  }

  /** Stack of porcelain sheds along the axis a -> b (a is the wide, lower end of each shed). */
  function sheds(a, b, n, rBig, rCore, m = PORC, segs = 8) {
    C.cyl(m, a, b, rCore, rCore, { segs: 6, caps: 0 });
    for (let i = 0; i < n; i++) C.cyl(m, lerp3(a, b, (i + 0.12) / n), lerp3(a, b, (i + 0.88) / n), rBig, rCore * 1.08, { segs, caps: 1 });
  }
  /** Suspension insulator string hanging from `top` down by `len`; returns the clamp point at its lower end. */
  function string(top, len = 1.4, n = 7) {
    const bot = [top[0], top[1] - len, top[2]];
    C.cyl(GALV, top, [top[0], top[1] - 0.12, top[2]], 0.02, 0.02, { segs: 5, caps: 0 });
    sheds([top[0], top[1] - 0.12, top[2]], [bot[0], bot[1] + 0.1, bot[2]], n, 0.14, 0.035, PORC, 8);
    C.box(GALV, bot[0], bot[1] + 0.04, bot[2], 0.1, 0.12, 0.16, 0, F.ALL);
    return bot;
  }
  /** Post insulator standing on `base`, `h` tall; returns its top terminal point. */
  function post(base, h = 1.0, r = 0.12, n = Math.max(3, Math.round(h / 0.17)), m = PORC) {
    const top = [base[0], base[1] + h, base[2]];
    C.cyl(GALV, base, [base[0], base[1] + 0.06, base[2]], r * 0.9, r * 0.9, { segs: 8, caps: 2 });
    sheds([base[0], base[1] + 0.06, base[2]], [top[0], top[1] - 0.07, top[2]], n, r, r * 0.42, m, 8);
    C.cyl(GALV, [top[0], top[1] - 0.07, top[2]], top, r * 0.5, r * 0.5, { segs: 6, caps: 2 });
    return top;
  }

  /**
   * Power transformer on a plinth. Local frame: tank long axis X, HV bushings lean towards +Z.
   * o: { pos, rotY, zone, name }. Returns { hv: [world points x3], lv: [...], top: world point, pos }.
   */
  function transformer(o) {
    const out = { hv: [], lv: [], horn: [] };
    kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
      const y0 = 0.4, TH = 2.15, TL = 3.3, TW = 1.9, lid = y0 + TH + 0.1;
      C.box(CONC, 0, 0.15, 0, 4.5, 0.3, 3.3, 0, F.NOBOTTOM);
      for (const z of [-0.6, 0.6]) C.box(STEEL, 0, 0.35, z, 3.6, 0.1, 0.14, 0, F.NOBOTTOM);
      C.box(TANK, 0, y0 + TH / 2, 0, TL, TH, TW, 0, F.ALL);
      C.box(TANK_D, 0, lid - 0.05, 0, TL + 0.16, 0.1, TW + 0.16, 0, F.ALL);
      C.box(TANK_D, 0, y0 + 0.07, 0, TL + 0.1, 0.14, TW + 0.1, 0, F.SIDES | F.PY);
      for (const sx of [-1, 1]) for (const z of [-0.82, 0.82]) C.box(TANK_D, sx * (TL / 2 + 0.03), y0 + TH / 2, z, 0.06, TH - 0.3, 0.08, 0, F.SIDES);
      // radiator banks down both long sides, with header pipes
      for (const sz of [-1, 1]) {
        const zc = sz * (TW / 2 + 0.36);
        for (let i = 0; i < 10; i++) C.box(FIN, -1.26 + i * 0.28, y0 + 1.12, zc, 0.045, 1.62, 0.5, 0, F.SIDES | F.PY);
        for (const y of [y0 + 0.36, y0 + 1.9]) { C.cyl(TANK_D, [-1.38, y, zc], [1.38, y, zc], 0.065, 0.065, { segs: 8 }); for (const x of [-0.9, 0.9]) C.cyl(TANK_D, [x, y, sz * (TW / 2 - 0.02)], [x, y, zc], 0.05, 0.05, { segs: 6, caps: 0 }); }
        C.box(DARK, 0, y0 + 0.2, zc, 2.5, 0.08, 0.46, 0, F.SIDES | F.NY);
      }
      // conservator on brackets, pipe down to the lid, gauge on its end
      const cy = lid + 1.02, cz = -0.5;
      C.cyl(TANK, [-1.25, cy, cz], [1.25, cy, cz], 0.36, 0.36, { segs: 14 });
      for (const x of [-0.85, 0.85]) { C.box(TANK_D, x, lid + 0.33, cz, 0.09, 0.66, 0.5, 0, F.SIDES); C.box(TANK_D, x, cy, cz, 0.06, 0.05, 0.78, 0, F.ALL); }
      C.cyl(TANK_D, [1.05, cy - 0.3, cz + 0.2], [1.05, lid, 0.05], 0.04, 0.04, { segs: 6, caps: 0 });
      C.cyl(ALU, [1.25, cy, cz], [1.29, cy, cz], 0.13, 0.13, { segs: 10 });
      C.cyl(TANK_D, [-1.0, cy - 0.36, cz], [-1.0, cy - 0.75, cz - 0.2], 0.03, 0.03, { segs: 5, caps: 0 }); C.cyl(M('glass_dirty'), [-1.0, cy - 0.98, cz - 0.2], [-1.0, cy - 0.75, cz - 0.2], 0.07, 0.07, { segs: 8 });
      // HV bushings: turret, porcelain, cap. The outer two fan out.
      for (const k of [-1, 0, 1]) {
        const a = [k * 1.0, lid, 0.42], b = [k * 1.28, lid + 1.62, 0.9];
        C.cyl(TANK_D, a, lerp3(a, b, 0.14), 0.19, 0.16, { segs: 10, caps: 0 });
        sheds(lerp3(a, b, 0.14), lerp3(a, b, 0.9), 8, 0.17, 0.07, PORC, 10);
        C.cyl(GALV, lerp3(a, b, 0.9), b, 0.05, 0.035, { segs: 6, caps: 2 });
        C.cyl(GALV, lerp3(a, b, 0.2), [a[0] + (b[0] - a[0]) * 0.2, a[1] + 0.5, a[2] + 0.42], 0.012, 0.012, { segs: 4, caps: 0 });   // arcing horn
        out.hv.push(C.V3(b)); out.horn.push(C.V3([a[0] + (b[0] - a[0]) * 0.2, a[1] + 0.5, a[2] + 0.42]));
      }
      for (const k of [-1, 0, 1]) { const a = [k * 0.55, lid, -0.2]; out.lv.push(C.V3(post(a, 0.62, 0.09, 4, PORC_G))); }
      // marshalling box and plates on the +X end, warning plates on both ends
      C.box(KIOSK, TL / 2 + 0.14, y0 + 1.15, 0.3, 0.26, 0.95, 0.7, 0, F.ALL); C.box(DARK, TL / 2 + 0.275, y0 + 1.15, 0.3, 0.01, 0.8, 0.02, 0, F.PX);
      glow(o.zone, 0x39ff7a, TL / 2 + 0.275, y0 + 1.5, 0.12, 0.012, 0.045, 0.045); glow(o.zone, 0xffb02e, TL / 2 + 0.275, y0 + 1.5, 0.22, 0.012, 0.045, 0.045);
      glow(o.zone, 0x8fd8ff, 0, lid + 0.02, 0, 2.2, 0.03, 0.05);
      kit.sign({ text: o.name || 'T1', pos: [TL / 2 + 0.035, y0 + 1.86, -0.45], facing: 'e', style: 'plate', height: 0.2, width: 0.62 });
      kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [TL / 2 + 0.035, y0 + 1.25, -0.45], facing: 'e', style: 'danger', height: 0.42, width: 0.62 });
      kit.sign({ text: 'DANGER\nHIGH VOLTAGE', pos: [-TL / 2 - 0.035, y0 + 1.3, 0], facing: 'w', style: 'danger', height: 0.5, width: 0.8 });
      kit.light({ kind: 'beacon', pos: [0, cy + 0.42, cz], zone: o.zone, always: false, glow: 1.0 });
      C.colBox(0, lid / 2, 0, TL + 0.2, lid, TW + 1.5, 0, 'metal'); C.colBox(0, cy, cz, 2.5, 0.72, 0.72, 0, 'metal');
      out.top = C.V3([0, cy + 0.4, cz]); out.pos = C.V3([0, 1.4, 0]);
    });
    return out;
  }

  /**
   * Bay control kiosk with its terminal under a canopy. Local front is -Z. o: { pos, facing, id, zone, label, puzzle, n }.
   */
  function kiosk(o) {
    let t = null;
    kit.at({ pos: o.pos, rotY: o.facing ?? 0 }, () => {
      C.box(CONC, 0, 0.06, 0.5, 2.8, 0.12, 1.4, 0, F.NOBOTTOM);
      C.box(KIOSK, 0, 1.17, 0.5, 2.4, 2.1, 1.0, 0, F.NOBOTTOM);
      for (const x of [-0.6, 0.6]) { C.box(DARK, x, 1.2, -0.004, 0.012, 1.9, 0.01, 0, F.NZ); C.box(DARK, x * 1.55, 1.85, -0.004, 0.36, 0.22, 0.01, 0, F.NZ); }
      C.box(HAZ, 0, 0.22, -0.006, 2.4, 0.2, 0.012, 0, F.NZ, 0.4);
      // canopy on two posts with a work lamp that follows the bay
      C.box(STEEL, 0, 2.36, -0.15, 2.9, 0.07, 2.4, 0, F.ALL);
      for (const x of [-1.38, 1.38]) C.box(STEEL, x, 1.16, -1.28, 0.07, 2.32, 0.07, 0, F.SIDES);
      kit.light({ kind: 'interior', pos: [0, 2.3, -0.6], zone: o.zone, intensity: 13, range: 7, priority: 4, color: 0xf2f0ea, pool: 1.8, glow: 0.4 });
      glow('always', 0xffb02e, 0, 2.02, -0.008, 0.9, 0.035, 0.012, F.ALL);
      glow(o.zone, 0x39ff7a, -0.95, 1.86, -0.012, 0.07, 0.07, 0.012); glow(o.zone, 0x39ff7a, -0.83, 1.86, -0.012, 0.07, 0.07, 0.012); glow('always', 0xff3a2a, 0.95, 1.86, -0.012, 0.07, 0.07, 0.012);
      kit.sign({ text: String(o.n ?? ''), pos: [-1.205, 1.3, 0.5], facing: 'w', style: 'stencil', height: 1.0, width: 0.6, color: '#20252a' });
      kit.sign({ text: String(o.n ?? ''), pos: [1.205, 1.3, 0.5], facing: 'e', style: 'stencil', height: 1.0, width: 0.6, color: '#20252a' });
      t = kit.terminal({ id: o.id, pos: [0, 1.38, -0.12], facing: 0, mount: 'wall', label: o.label, puzzle: o.puzzle, prompt: o.prompt });
      C.colBox(0, 1.1, 0.5, 2.4, 2.2, 1.0, 0, 'metal'); C.colBox(0, 2.36, -0.15, 2.9, 0.08, 2.4, 0, 'metal');
      for (const x of [-1.38, 1.38]) C.colBox(x, 1.16, -1.28, 0.1, 2.32, 0.1, 0, 'metal');
    });
    return t;
  }

  /** Three-phase disconnect stand: a galvanised frame carrying three post insulators and a blade. Row along local X. */
  function switchStand(o) {
    const tops = [];
    kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
      const s = o.spacing ?? 1.1, H = o.height ?? 2.3;
      for (const x of [-s - 0.35, s + 0.35]) { C.box(GALV, x, H / 2, 0, 0.14, H, 0.14, 0, F.SIDES); C.box(CONC, x, 0.1, 0, 0.5, 0.2, 0.5, 0, F.NOBOTTOM); C.colBox(x, H / 2, 0, 0.2, H, 0.2, 0, 'metal'); }
      C.box(GALV, 0, H + 0.07, 0, 2 * s + 1.0, 0.14, 0.2, 0, F.ALL);
      kit._strut(GALV, [-s - 0.35, 0.4, 0], [s + 0.35, H - 0.1, 0], 0.04, 0.04, false); kit._strut(GALV, [s + 0.35, 0.4, 0], [-s - 0.35, H - 0.1, 0], 0.04, 0.04, false);
      for (const k of [-1, 0, 1]) {
        const top = post([k * s, H + 0.14, 0], 0.95, 0.11, 5);
        C.box(ALU, k * s, top[1] + 0.03, -0.32, 0.04, 0.04, 0.72, 0, F.ALL);
        tops.push(C.V3(top));
      }
      C.box(DARK, s + 0.35, 1.15, -0.1, 0.2, 0.34, 0.12, 0, F.ALL); C.box(RED, s + 0.35, 1.42, -0.17, 0.03, 0.3, 0.03, 0, F.ALL);
      C.colBox(0, H + 0.07, 0, 2 * s + 1.0, 0.16, 0.22, 0, 'metal');
    });
    return tops;
  }

  /** Flood mast: a pole with a crossarm and one flood per aim vector. o: { pos, H, aims: [[dx, dy, dz]], zone, range }. */
  function floodMast(o) {
    const [x, y, z] = o.pos, H = o.H ?? 7;
    C.box(CONC, x, y + 0.12, z, 0.5, 0.24, 0.5, 0, F.NOBOTTOM);
    C.cyl(GALV, [x, y + 0.24, z], [x, y + H, z], 0.09, 0.06, { segs: 8, caps: 2 });
    C.box(GALV, x, y + H - 0.12, z, 1.1, 0.07, 0.07, o.yaw ?? 0, F.ALL);
    C.colBox(x, y + H / 2, z, 0.22, H, 0.22, 0, 'metal');
    (o.aims || [[0, -1, 0]]).forEach((d, i, list) => {
      const off = (i - (list.length - 1) / 2) * 0.62, c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0);
      kit.light({ kind: 'flood', pos: [x + off * c, y + H - 0.02, z - off * s], dir: d, zone: o.zone, range: o.range ?? 30, intensity: o.intensity ?? 120, color: o.color ?? 0xd4e4ff, pool: o.pool ?? 8 });
    });
  }

  /** Capacitor bank: three tiers of cans in a galvanised rack standing on post insulators. Local long axis X. */
  function capBank(o) {
    kit.at({ pos: o.pos, rotY: o.rotY || 0 }, () => {
      const LEN = o.length ?? 6;
      for (const x of [-LEN / 2 + 0.3, LEN / 2 - 0.3]) for (const z of [-0.45, 0.45]) { C.box(CONC, x, 0.12, z, 0.4, 0.24, 0.4, 0, F.NOBOTTOM); post([x, 0.24, z], 0.62, 0.1, 4, PORC); C.box(GALV, x, 2.2, z, 0.09, 2.7, 0.09, 0, F.SIDES); }
      const n = Math.floor((LEN - 0.5) / 0.44);
      for (let tier = 0; tier < 3; tier++) {
        const y = 0.95 + tier * 0.86;
        for (const z of [-0.5, 0.5]) C.box(GALV, 0, y, z, LEN, 0.07, 0.07, 0, F.ALL);
        for (let i = 0; i < n; i++) {
          const x = -LEN / 2 + 0.47 + i * 0.44;
          C.box(PORC_G, x, y + 0.34, 0, 0.3, 0.6, 0.72, 0, F.NOBOTTOM);
          C.flags({ detail: true }, () => { for (const z of [-0.2, 0.2]) C.cyl(PORC, [x, y + 0.64, z], [x, y + 0.78, z], 0.045, 0.025, { segs: 6, caps: 2 }); });
        }
        C.cyl(COPPER, [-LEN / 2 + 0.3, y + 0.8, 0.2], [LEN / 2 - 0.3, y + 0.8, 0.2], 0.018, 0.018, { segs: 5, caps: 0 });
      }
      C.box(GALV, 0, 3.58, 0, LEN, 0.07, 1.07, 0, F.ALL);
      glow(o.zone, 0x39ff7a, LEN / 2 - 0.3, 1.5, -0.51, 0.06, 0.06, 0.02);
      kit.sign({ text: o.name || 'C1', pos: [0, 0.6, -0.56], facing: 0, style: 'plate', height: 0.2, width: 0.9, backing: true });
      C.colBox(0, 1.85, 0, LEN, 3.6, 1.2, 0, 'metal');
    });
  }

  /** Lightning mast: tapered lattice with a rod, a red aircraft beacon and optional yard floods. */
  function mast(o) {
    const [x, y, z] = o.pos, H = o.H ?? 20;
    C.box(CONC, x, y + 0.2, z, 1.9, 0.4, 1.9, 0, F.NOBOTTOM);
    lattice([x, y + 0.4, z], H - 3.4, 1.3, 0.28, { panels: Math.round((H - 3.4) / 1.9), leg: 0.08, brace: 0.04 });
    C.cyl(GALV, [x, y + H - 3, z], [x, y + H, z], 0.035, 0.012, { segs: 5, caps: 2 });
    kit.light({ kind: 'beacon', pos: [x, y + H - 2.9, z], always: true, glow: 1.5 });
    if (o.aims) {
      const fy = o.floodY ?? 12;
      C.box(STEEL, x, y + fy - 0.1, z, 1.5, 0.08, 1.5, 0, F.ALL);
      for (const d of o.aims) { const l = Math.hypot(d[0], d[2]) || 1; kit.light({ kind: 'flood', pos: [x + (d[0] / l) * 0.7, y + fy, z + (d[2] / l) * 0.7], dir: d, zone: o.zone, range: o.range ?? 44, intensity: o.intensity ?? 130, color: o.color, pool: 8, priority: 3 }); }
    }
  }

  /** Cable sealing end with its surge arrester: where a feeder comes up out of the ground to the bus. */
  function sealingEnd(o) {
    const [x, y, z] = o.pos;
    C.box(CONC, x, y + 0.15, z, 0.7, 0.3, 0.7, 0, F.NOBOTTOM);
    C.box(GALV, x, y + 1.0, z, 0.16, 1.4, 0.16, 0, F.SIDES); C.box(GALV, x, y + 1.72, z, 0.5, 0.06, 0.5, 0, F.ALL);
    C.cyl(DARK, [x + 0.16, y, z], [x + 0.16, y + 1.7, z], 0.06, 0.06, { segs: 6, caps: 0 });
    const top = post([x, y + 1.75, z], 1.7, 0.15, 9);
    C.colBox(x, y + 1.7, z, 0.5, 3.4, 0.5, 0, 'metal');
    const az = z + (o.arrester ?? 1.5);
    C.box(CONC, x, y + 0.15, az, 0.6, 0.3, 0.6, 0, F.NOBOTTOM); C.box(GALV, x, y + 0.75, az, 0.12, 0.9, 0.12, 0, F.SIDES);
    const atop = post([x, y + 1.2, az], 1.25, 0.11, 7, PORC_G);
    C.cyl(ALU, [atop[0], atop[1], atop[2]], [atop[0], atop[1] + 0.05, atop[2]], 0.2, 0.2, { segs: 10 });
    C.colBox(x, y + 1.2, az, 0.4, 2.4, 0.4, 0, 'metal');
    return { top, arrester: atop };
  }

  return { lattice, truss, sheds, string, post, transformer, kiosk, switchStand, floodMast, capBank, mast, sealingEnd, glow,
    mats: { STEEL, GALV, TANK, TANK_D, KIOSK, DARK, RED, PORC, PORC_G, CONC, COPPER, ALU, HAZ } };
}
