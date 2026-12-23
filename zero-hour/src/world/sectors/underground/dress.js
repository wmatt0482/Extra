// Conduit 7 dressing: cable trays, pipe runs with valves, lamps, junction boxes, gutters and grates, cages,
// stencils and lit signs. Every helper works on a cell from shell.js and a wall side (n | e | s | w).
import * as THREE from 'three';
import { FLOOR, T } from './shell.js';

const AMBER = 0xffa23a, WORK = 0xdce8ff;
const DARK = { name: 'metal_painted', color: '#25282c', roughness: 0.5 };
const paintM = (color) => ({ name: 'metal_painted', color, roughness: 0.5 });
const pipeM = (color) => ({ name: 'metal_painted', color, roughness: 0.5, metalness: 0.5 });
const GALV = pipeM('#8d949a');
const CABLES = ['#17181a', '#2b2e33', '#1c2a3b', '#a85a1c', '#1f1f21', '#3a3d42'];
const LEFT = { n: 'w', w: 's', s: 'e', e: 'n' }, BACK = { n: 's', s: 'n', e: 'w', w: 'e' };

export function makeDress(kit, shell, G) {
  const core = kit.core, F = kit.F, M = (s) => kit.mat(s);

  /** Wall frame of a cell side: P(u, y, d) = world point u along the wall, y above the floor, d out from the face. */
  function W(c, side) {
    const [x0, z0, x1, z1] = c.rect, y0 = c.y0;
    if (side === 'n') return { X: true, facing: 's', a: x0, b: x1, P: (u, y, d) => [u, y0 + y, z0 + d] };
    if (side === 's') return { X: true, facing: 'n', a: x0, b: x1, P: (u, y, d) => [u, y0 + y, z1 - d] };
    if (side === 'w') return { X: false, facing: 'e', a: z0, b: z1, P: (u, y, d) => [x0 + d, y0 + y, u] };
    return { X: false, facing: 'w', a: z0, b: z1, P: (u, y, d) => [x1 - d, y0 + y, u] };
  }
  /** Box given in wall coordinates: along [u0, u1], height [ya, yb], out from the wall [d0, d1]. */
  function bx(c, side, u0, u1, ya, yb, d0, d1, mat, faces = F.ALL, tile = 0) {
    const f = W(c, side), p = f.P(u0, ya, d0), q = f.P(u1, yb, d1);
    core.box(M(mat), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]), Math.abs(q[2] - p[2]), 0, faces, tile);
  }
  const range = (c, side, o) => { const f = W(c, side); return [o.from ?? f.a, o.to ?? f.b]; };
  const sideGaps = (c, side, a, b) => (c.gaps[side] || []).map((g) => ({ a: Math.min(g.a, g.b), b: Math.max(g.a, g.b), h: g.open ? c.h : g.h ?? 2.2 })).filter((g) => g.b > a && g.a < b).sort((p, q) => p.a - q.a);

  /** Ladder-type cable tray high on a wall, on brackets, with a bundle of cables lying in it. */
  function tray(c, side, o = {}) {
    const y = o.y ?? 2.42, w = o.w ?? 0.34, d0 = 0.05, [a0, b0] = range(c, side, o), f = W(c, side), n = o.cables ?? 4, rnd = kit.rng('tray' + a0 + y + side + c.rect[0]);
    // the tray crosses branch mouths overhead, but stops either side of a doorway it would hang into
    const cuts = sideGaps(c, side, a0, b0).filter((g) => (g.h < c.h ? y < g.h + 0.12 : o.cross === false)), spans = []; let p = a0;
    for (const g of cuts) { if (g.a - 0.12 > p) spans.push([p, g.a - 0.12]); p = Math.max(p, g.b + 0.12); }
    if (b0 > p) spans.push([p, b0]);
    for (const [a, b] of spans) {
      bx(c, side, a, b, y, y + 0.014, d0, d0 + w, GALV, F.PY | F.NY);
      bx(c, side, a, b, y, y + 0.075, d0 + w - 0.012, d0 + w, GALV);
      core.flags({ detail: true, shadow: false }, () => {
        for (let u = a + 0.35; u < b - 0.1; u += 1.5) { bx(c, side, u - 0.02, u + 0.02, y - 0.045, y, 0, d0 + w, DARK); bx(c, side, u - 0.02, u + 0.02, y - 0.3, y - 0.045, 0, 0.03, DARK); }
      });
      for (let i = 0; i < n; i++) {
        const r = [0.03, 0.022, 0.038, 0.026, 0.02][i % 5], d = d0 + 0.05 + (i * (w - 0.1)) / Math.max(1, n - 1);
        kit.pipe({ path: [f.P(a, y + 0.014 + r, d), f.P(b, y + 0.014 + r, d)], radius: r, mat: { name: 'rubber', color: CABLES[Math.floor(rnd() * CABLES.length)] }, flanges: false, collide: false, segs: 6 });
      }
    }
  }

  /** Handwheel valve on a pipe at world point p. X = the pipe runs along x. */
  function valve(p, X, r, color = '#b3261c') {
    const ax = X ? [1, 0, 0] : [0, 0, 1], body = M(pipeM('#5a636b')), k = r * 1.55;
    core.flags({ detail: true, shadow: false }, () => {
      core.cyl(body, [p[0] - ax[0] * 0.16, p[1], p[2] - ax[2] * 0.16], [p[0] + ax[0] * 0.16, p[1], p[2] + ax[2] * 0.16], k, k, { segs: 8 });
      core.cyl(body, [p[0], p[1] + k * 0.6, p[2]], [p[0], p[1] + k + 0.2, p[2]], r * 0.55, r * 0.4, { segs: 6, caps: 0 });
      core.cyl(M(paintM(color)), [p[0], p[1] + k + 0.2, p[2]], [p[0], p[1] + k + 0.225, p[2]], 0.14, 0.14, { segs: 10 });
      core.cyl(body, [p[0], p[1] + k + 0.19, p[2]], [p[0], p[1] + k + 0.25, p[2]], 0.03, 0.03, { segs: 6 });
    });
  }

  /**
   * Pipe along a wall. It climbs over doorways and branch mouths and turns up into the ceiling at open ends.
   * o: { y, r, color, from, to, valves:[u...], d, rank (0, 1: stacking order where pipes cross overhead) }
   */
  function pipeRun(c, side, o = {}) {
    const r = o.r ?? 0.07, y = o.y ?? 0.6, d = o.d ?? 0.2 + r, f = W(c, side), [a0, b0] = range(c, side, o), hi = c.h - 0.2 - r - (o.rank || 0) * 0.22;
    const openA = o.from === undefined && c.open.includes(f.X ? 'w' : 'n'), openB = o.to === undefined && c.open.includes(f.X ? 'e' : 's');
    const a = a0 + (openA ? 0.45 : 0), b = b0 - (openB ? 0.45 : 0), pts = [];
    pts.push(openA || o.riseA ? f.P(a, c.h, d) : null, f.P(a, y, d));
    for (const g of sideGaps(c, side, a, b)) {
      const u0 = g.a - 0.3 - r, u1 = g.b + 0.3 + r;
      if (u0 <= a + 0.3) { pts.length = 0; pts.push(f.P(Math.min(b, u1), c.h, d), f.P(Math.min(b, u1), y, d)); continue; }
      if (u1 >= b - 0.3) { pts.push(f.P(u0, y, d), f.P(u0, c.h, d)); pts.done = true; break; }
      pts.push(f.P(u0, y, d), f.P(u0, hi, d), f.P(u1, hi, d), f.P(u1, y, d));
    }
    if (!pts.done) { pts.push(f.P(b, y, d)); if (openB || o.riseB) pts.push(f.P(b, c.h, d)); }
    const path = pts.filter(Boolean);
    kit.pipe({ path, radius: r, mat: pipeM(o.color || '#6f7a70'), collide: false });
    core.flags({ detail: true, shadow: false }, () => {
      for (let i = 0; i < path.length - 1; i++) {
        const p = path[i], q = path[i + 1]; if (Math.abs(p[1] - q[1]) > 0.01 || p[1] - c.y0 > c.h - 0.6) continue;
        const u0 = f.X ? Math.min(p[0], q[0]) : Math.min(p[2], q[2]), u1 = f.X ? Math.max(p[0], q[0]) : Math.max(p[2], q[2]);
        for (let u = u0 + 0.6; u < u1 - 0.3; u += 2.4) bx(c, side, u - 0.025, u + 0.025, y - r - 0.03, y + r + 0.015, 0, d + r * 0.5, DARK);
      }
    });
    for (const u of o.valves || []) valve(f.P(u, y, d), f.X, r, o.wheel);
    return path;
  }

  /** Amber emergency lamp under the ceiling at world x, z (always on, needs no power). */
  function lamp(c, x, z, o = {}) {
    const y = c.y0 + c.h - (o.drop ?? 0.3);
    kit.light({ kind: 'emergency', pos: [x, y, z], color: o.color ?? AMBER, flicker: o.flicker ?? false, intensity: o.intensity ?? 9.5, range: o.range ?? 8.5, glow: o.glow ?? 0.34, pool: o.pool ?? 2.6, priority: o.priority ?? 1 });
    core.flags({ detail: true, shadow: false }, () => {
      const m = M(DARK); core.cyl(m, [x, y + 0.12, z], [x, c.y0 + c.h, z], 0.02, 0.02, { segs: 5, caps: 0 });
      for (const [dx, dz] of [[0.075, 0], [-0.075, 0], [0, 0.075], [0, -0.075]]) core.box(m, x + dx, y - 0.01, z + dz, 0.008, 0.17, 0.008, 0, F.SIDES);
      core.cyl(m, [x, y - 0.1, z], [x, y - 0.092, z], 0.08, 0.08, { segs: 8 });
    });
  }
  /** Linear work light under the ceiling: it follows a power zone (the conduit is fed from Helix Control). */
  function tubeLight(c, x, z, X, o = {}) {
    const zone = o.zone || 'control', y = c.y0 + c.h - (o.drop ?? 0.14), L = o.len ?? 1.2, sx = X ? L : 0.14, sz = X ? 0.14 : L, col = o.color ?? WORK;
    core.flags({ shadow: false }, () => {
      core.box(M(DARK), x, y + 0.03, z, sx, 0.06, sz, 0, F.SIDES | F.NY);
      const em = core.own.emissive(zone), cc = new THREE.Color(col); core.colorRGB(cc.r, cc.g, cc.b);
      core.box(em, x, y - 0.012, z, X ? L - 0.08 : 0.08, 0.024, X ? 0.08 : L - 0.08, 0, F.SIDES | F.NY); core.color(null);
    });
    kit.light({ kind: 'interior', pos: [x, y - 0.06, z], zone, fixture: false, color: col, intensity: o.intensity ?? 24, range: o.range ?? 10, glow: o.glow ?? 0.5, pool: o.pool ?? 3.2, flicker: o.flicker });
  }
  /** Emergency lamps and work lights spread along a tunnel piece (between the ribs). */
  function lights(c, o = {}) {
    const X = c.axis === 'x', len = c.b - c.a, na = o.amber === 0 ? 0 : Math.max(1, Math.round(len / (o.amber || 18))), nw = o.work === 0 ? 0 : Math.max(1, Math.round(len / (o.work || 9.5))), off = o.off ?? 0.55;
    for (let i = 0; i < na; i++) { const u = c.slot(c.a + (len * (i + 0.5)) / na); const p = { ...o, flicker: o.flicker ?? (i % 3 === 1 ? 'flicker' : undefined) }; if (X) lamp(c, u, c.c, p); else lamp(c, c.c, u, p); }
    for (let i = 0; i < nw; i++) { const u = c.slot(c.a + (len * (i + 0.5)) / nw + c.step); if (u > c.b - 0.6) continue; if (X) tubeLight(c, u, c.c + off, true, o); else tubeLight(c, c.c + off, u, false, o); }
  }

  /** Wall junction box with a conduit running up to the tray. */
  function jbox(c, side, u, o = {}) {
    const y = o.y ?? 1.05, w = o.w ?? 0.46, h = o.h ?? 0.58, f = W(c, side), col = o.color || '#5c6a63';
    bx(c, side, u - w / 2, u + w / 2, y, y + h, 0, 0.16, paintM(col));
    core.flags({ detail: true, shadow: false }, () => {
      bx(c, side, u - w / 2 + 0.03, u + w / 2 - 0.03, y + 0.03, y + h - 0.03, 0.16, 0.172, paintM('#4d5953'));
      bx(c, side, u + w / 2 - 0.09, u + w / 2 - 0.06, y + h / 2 - 0.05, y + h / 2 + 0.05, 0.172, 0.19, DARK);
      for (const k of [-0.1, 0.08]) kit.pipe({ path: [f.P(u + k, y + h, 0.07), f.P(u + k, o.top ?? 2.4, 0.07)], radius: 0.018, mat: GALV, flanges: false, collide: false, segs: 5 });
    });
    if (o.label !== false) kit.sign({ text: o.label || 'DANGER\n400 V', pos: f.P(u, y + h * 0.62, 0.173), facing: f.facing, style: 'warning', height: 0.16, width: 0.24 });
  }

  /** Floor grate over a gutter or pit: rect [x0, z0, x1, z1] at the floor of cell c. */
  function grate(c, rect) {
    const [x0, z0, x1, z1] = rect, y = c.y0 + 0.012, m = M('metal_grate'), fr = M(DARK);
    core.flags({ shadow: false }, () => {
      core.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { double: true });
      core.box(fr, (x0 + x1) / 2, y - 0.005, z0, x1 - x0, 0.03, 0.03, 0, F.PY | F.PZ | F.NZ); core.box(fr, (x0 + x1) / 2, y - 0.005, z1, x1 - x0, 0.03, 0.03, 0, F.PY | F.PZ | F.NZ);
      core.box(fr, x0, y - 0.005, (z0 + z1) / 2, 0.03, 0.03, z1 - z0, 0, F.PY | F.PX | F.NX); core.box(fr, x1, y - 0.005, (z0 + z1) / 2, 0.03, 0.03, z1 - z0, 0, F.PY | F.PX | F.NX);
    });
  }

  /**
   * Bars across an opening with a working cage door. axis 'x': the cage stands on the plane z = at between
   * `from` and `to` (axis 'z': plane x = at). door: { id, at (centre along the cage), width, facing, open }.
   */
  function cage({ axis, at, from, to, y0 = FLOOR, h = 3, door }) {
    const X = axis === 'x', m = M(DARK), dw = door.width ?? 1.5, dh = 2.2, da = door.at - dw / 2, db = door.at + dw / 2;
    const P = (u, y) => (X ? [u, y, at] : [at, y, u]);
    const bar = (u, ya, yb, w = 0.024) => core.box(m, P(u, 0)[0], (ya + yb) / 2, P(u, 0)[2], w, yb - ya, w, 0, F.SIDES);
    const rail = (u0, u1, y, t = 0.05) => { if (u1 - u0 < 0.02) return; const p = P((u0 + u1) / 2, y); core.box(m, p[0], y, p[2], X ? u1 - u0 : 0.045, t, X ? 0.045 : u1 - u0, 0, F.ALL); };
    const panel = (u0, u1, ya, yb) => {
      if (u1 - u0 < 0.05) return;
      rail(u0, u1, ya + 0.06); rail(u0, u1, yb - 0.04); if (yb - ya > 1.6) rail(u0, u1, (ya + yb) / 2);
      const n = Math.max(1, Math.round((u1 - u0) / 0.13)); for (let i = 1; i < n; i++) bar(u0 + ((u1 - u0) * i) / n, ya + 0.06, yb - 0.04);
      const p = P((u0 + u1) / 2, 0); core.colBox(p[0], (ya + yb) / 2, p[2], X ? u1 - u0 : 0.08, yb - ya, X ? 0.08 : u1 - u0, 0, 'metal');
    };
    panel(from, da, y0, y0 + h); panel(db, to, y0, y0 + h); panel(da, db, y0 + dh, y0 + h);
    for (const u of [from + 0.035, da - 0.035, db + 0.035, to - 0.035]) bar(u, y0, y0 + h, 0.07);
    const p = P(door.at, y0);
    return kit.door({ id: door.id, pos: [p[0], y0, p[2]], facing: door.facing, width: dw, height: dh, type: 'swing', look: 'bars', prompt: door.prompt });
  }

  /** Grates over a tunnel's gutter: one across every opening on that side and one every `every` metres. */
  function gutterGrates(c, every = 7.5) {
    if (!c.gutter) return;
    const [x0, z0, x1, z1] = c.gutter, X = c.axis === 'x', a = X ? x0 : z0, b = X ? x1 : z1, done = [];
    const put = (u0, u1) => { u0 = Math.max(a, u0); u1 = Math.min(b, u1); if (u1 - u0 < 0.3 || done.some(([p, q]) => u0 < q && u1 > p)) return; done.push([u0, u1]); grate(c, X ? [u0, z0 - 0.02, u1, z1 + 0.02] : [x0 - 0.02, u0, x1 + 0.02, u1]); };
    for (const g of sideGaps(c, c.gutterSide, a, b)) put(g.a - 0.15, g.b + 0.15);
    for (let u = a + every * 0.6; u < b - 1; u += every) put(u, u + 1.2);
  }

  // ---- signs -------------------------------------------------------------------------------------------
  const arrow = (facing, to) => { const v = BACK[facing]; return to === v ? '↑' : to === facing ? '↓' : to === LEFT[v] ? '←' : '→'; };
  /** One line of a direction sign: the arrow sits on the side the reader should turn to. */
  const dirLine = (facing, to, label) => { const a = arrow(facing, to); return a === '→' ? `${label} ${a}` : `${a} ${label}`; };
  /** Painted wall stencil. lines: string or [[compass direction of the target, label], ...]. */
  function stencil(c, side, u, y, lines, o = {}) {
    const f = W(c, side), text = typeof lines === 'string' ? lines : lines.map(([to, label]) => dirLine(f.facing, to, label)).join('\n'), n = text.split('\n').length;
    kit.sign({ text, pos: f.P(u, y, o.out ?? 0), facing: f.facing, style: 'stencil', height: (o.h ?? 0.24) * n, width: o.width, color: o.color });
  }
  /** Lit direction board (always on, so there is a way out in view even with the power down). */
  function led(c, side, u, y, lines, o = {}) {
    const f = W(c, side), text = typeof lines === 'string' ? lines : lines.map(([to, label]) => dirLine(f.facing, to, label)).join('\n'), n = text.split('\n').length;
    // a board that would cut through a rib stands clear of it instead
    const h = o.h ?? 0.2, hw = (h * 0.56 * Math.max(...text.split('\n').map((l) => l.length)) + h * n * 0.5) / 2 + 0.2, a = c.axis === 'x' ? c.rect[0] : c.rect[1];
    let out = o.out ?? 0.05; if (c.step && f.X === (c.axis === 'x')) for (let i = 0; i < c.ribN; i++) if (Math.abs(a + c.step * (i + 0.5) - u) < hw) out = Math.max(out, 0.2);
    kit.sign({ text, pos: f.P(u, y, out), facing: f.facing, style: 'led', height: h * n, width: o.width, color: o.color || '#5dff9b', zone: null, backing: true });
  }
  function plate(c, side, u, y, text, o = {}) {
    const f = W(c, side);
    kit.sign({ text, pos: f.P(u, y, o.out ?? 0), facing: f.facing, style: o.style || 'plate', height: (o.h ?? 0.16) * text.split('\n').length, width: o.width });
  }
  /** Dripping joint under the ceiling with its puddle on the floor. */
  function drip(c, x, z, size = 1.4) {
    drop([x, c.y0 + c.h - 0.06, z], 1.1);
    kit.puddle({ pos: [x, c.y0, z], size: [size, size * 0.75], rot: (x * 37 + z * 11) % 180 });
    kit.decal('leak', { pos: [x, c.y0 + c.h - 0.004, z], normal: [0, -1, 0], size: 1.1, opacity: 0.8 });
  }

  /** Falling drops alone (dimmed: particles are unlit). */
  function drop(pos, life = 1.1) { kit.emitter({ kind: 'drip', pos, life, color: [0.2, 0.24, 0.28], alpha: 0.5 }); }
  /** Steam from a tired joint. Particles are not lit, so down here they are thin and grey or they would glow in the dark. */
  function steam(pos, vel, o = {}) { kit.emitter({ kind: 'steam', pos, vel, rate: 6, life: 2.2, size: [0.12, 1.05], spread: 0.16, color: [0.2, 0.19, 0.18], alpha: 0.13, ...o }); }

  return { drop, steam, W, bx, tray, valve, pipeRun, lamp, tubeLight, lights, jbox, grate, gutterGrates, cage, stencil, led, plate, drip, AMBER, WORK, DARK, GALV, paintM, pipeM, T };
}
