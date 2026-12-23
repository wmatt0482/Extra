// Conduit 7: the service tunnels under the Breakwater's streets (sector `underground`, docs/LEVELS.md).
// Floor at y = -5, a 3 m x 3 m section, only ever beneath the street rights-of-way. Three stairwells come
// down from the sidewalk openings the streets cut (U1 Marrow, U2 Harbor, U3 quay); the trunk under Kessler
// Avenue runs north to the junction vault and the gated link into Helix Control's basement (x = 9, z = -90).
//
//   underground/shell.js   walls, floors, ceilings, ribs, stair shafts
//   underground/dress.js   trays, pipes, lamps, cages, signs
//   underground/rooms.js   junction vault, maintenance bay and cable duct, valve gallery, overflow vault,
//                          switch room, pump sump, flooded gallery
//   underground/play.js    gate and terminal, logs, caches, pickups, spawns, anchors, zones, triggers
//
// The lines are offset where they meet (Marrow, the valve gallery, the switch room, the sump) so no straight
// run is longer than about 55 m: far enough to see a sensor bar coming, short enough to stay inside the
// sun's shadow map, which is what keeps the daylight out down here.
import { makeShell, FLOOR, H, T, LIN } from './underground/shell.js';
import { makeDress } from './underground/dress.js';
import { buildRooms } from './underground/rooms.js';
import { buildPlay } from './underground/play.js';

const HOLES = { U1: { rect: [-44, -34, -37, -31.5], open: 'e' }, U2: { rect: [70, 31.5, 77, 34], open: 'w' }, U3: { rect: [30, 97, 37, 99.5], open: 'w' } };

export default {
  id: 'underground',
  bounds: [-51, -96, 84, 104],
  build(kit, G) {
    const shell = makeShell(kit), dress = makeDress(kit, shell, G), SW = G.world?.stairwells || HOLES, C = {};
    const { tube, cell } = shell, open = true;

    // ---- stairwells -------------------------------------------------------------------------------------
    const well = (k, exit, lin) => shell.stairwell({ hole: (SW[k] || HOLES[k]).rect, dir: (SW[k] || HOLES[k]).open === 'w' ? 1 : -1, exit, lin });
    const U1 = well('U1', 'n', 'marrow'), U2 = well('U2', 's', 'harbor'), U3 = well('U3', 's', 'quay');
    const l1 = U1.lobby, l2 = U2.lobby, l3 = U3.lobby, mid = (r) => (r[0] + r[2]) / 2;

    // ---- the lines ---------------------------------------------------------------------------------------
    // Marrow line: U1 east to the Kessler trunk. The trunk north (A) leaves at x = 0, the trunk south (B) at x = 5.
    C.u1c = tube({ axis: 'z', a: -38.5, b: l1[1], c: mid(l1), lin: 'marrow', open: 'ns', ribs: false, haunch: false });
    C.M = tube({ axis: 'x', a: l1[0], b: 6.5, c: -40, lin: 'marrow', gutter: 's',
      gaps: { n: [{ a: -16, b: -9.5, open }, { a: -1.5, b: 1.5, open }], s: [{ a: l1[0], b: l1[2], open }, { a: 3.5, b: 6.5, open }] } });
    // Kessler trunk: A to the junction vault, B and C either side of the valve gallery, D1 and D2 either side of the sump
    C.A = tube({ axis: 'z', a: -84.75, b: -41.5, c: 0, lin: 'kessler', open: 'ns', gutter: 'e', gaps: { w: [{ a: -47.6, b: -46.4, h: 1.3 }] } });
    C.B = tube({ axis: 'z', a: -38.5, b: -2, c: 5, lin: 'kessler', open: 'ns', gutter: 'w' });
    C.C = tube({ axis: 'z', a: 3, b: 38.5, c: 0, lin: 'kessler', open: 'ns', gutter: 'e' });
    C.D1 = tube({ axis: 'z', a: 41.5, b: 68, c: -5, lin: 'kessler', open: 'ns', gutter: 'e', gaps: { w: [{ a: 43, b: 46, h: 3 }] } });
    C.D2 = tube({ axis: 'z', a: 74, b: 100, c: 0, lin: 'quay', open: 'ns', gutter: 'w', gaps: { w: [{ a: 96.5, b: 99.5, open }] } });
    // Harbor line: the overflow vault's wall at the west end, the switch room in the middle, U2 at the east end
    C.H1 = tube({ axis: 'x', a: -8, b: 40, c: 40, lin: 'harbor', open: 'we', gutter: 's', gaps: { n: [{ a: -1.5, b: 1.5, open }], s: [{ a: -6.5, b: -3.5, open }] } });
    C.H2 = tube({ axis: 'x', a: 48, b: l2[2], c: 44, lin: 'harbor', open: 'w', gutter: 's', gaps: { n: [{ a: l2[0], b: l2[2], open }] } });
    C.u2c = tube({ axis: 'z', a: l2[3], b: 42.5, c: mid(l2), lin: 'harbor', open: 'ns', ribs: false });
    // Quay line: from the trunk east to U3, right behind the quay wall
    C.Q = tube({ axis: 'x', a: -1.5, b: l3[2], c: 101.5, lin: 'quay', gutter: 's', gaps: { n: [{ a: -1.5, b: 1.5, open }, { a: l3[0], b: l3[2], open }] } });
    C.u3c = cell({ rect: [l3[0], l3[3], l3[2], 100], lin: 'quay', open: 'ns', band: false });
    // the link to Helix Control: sealed with a bulkhead when that sector is not on disk
    const control = !!G.world?.hasSector?.('control');
    C.E = tube({ axis: 'x', a: 3.75, b: 9, c: -90, lin: 'kessler', open: control ? 'we' : 'w', pitch: 2.6 });

    const ctx = { kit, G, shell, dress, C, U1, U2, U3, control };
    buildRooms(ctx);

    // ---- services: trays, pipes, gutters, lights ---------------------------------------------------------
    const service = (c, o) => {
      for (const s of [].concat(o.tray || [])) { dress.tray(c, s, { y: 2.42 }); dress.tray(c, s, { y: 2.02, w: 0.26, cables: 3 }); }
      if (o.pipe) { dress.pipeRun(c, o.pipe, { y: 0.55, r: 0.11, color: o.big || '#5d6d64', valves: o.valves }); dress.pipeRun(c, o.pipe, { y: 0.97, r: 0.055, color: o.small || '#8a5a2b', rank: 1, valves: o.valves2, wheel: '#c9a227' }); }
      dress.gutterGrates(c);
      dress.lights(c, o.lights || {});
    };
    service(C.M, { tray: 'n', pipe: 's', valves: [-33.2, -9], valves2: [-21] });
    service(C.A, { tray: 'w', pipe: 'e', valves: [-66], big: '#4f6e78', lights: { off: 0.6 } });
    service(C.B, { tray: 'e', pipe: 'w', valves: [-20], big: '#4f6e78', lights: { off: -0.6 } });
    service(C.C, { tray: 'w', pipe: 'e', valves: [20], big: '#4f6e78', lights: { off: 0.6 } });
    service(C.D1, { tray: 'w', pipe: 'e', valves: [55], big: '#4f6e78', lights: { off: 0.6 } });
    service(C.D2, { tray: 'e', pipe: 'w', valves: [84], big: '#6b5a4a', small: '#4a5a66', lights: { off: -0.6 } });
    service(C.H1, { tray: ['n', 's'], pipe: 's', valves: [22], big: '#6a6f52', lights: { off: 0 } });
    service(C.H2, { tray: ['n', 's'], pipe: 's', valves: [64], big: '#6a6f52', lights: { off: 0 } });
    service(C.Q, { tray: 'n', pipe: 's', valves: [14, 30], big: '#6b5a4a', small: '#4a5a66' });
    service(C.E, { tray: ['n', 's'], lights: { amber: 0, work: 5 } });
    for (const c of [C.u1c, C.u2c]) { dress.tray(c, 'w', { y: 2.42 }); dress.lamp(c, c.c, (c.a + c.b) / 2 + 0.6); }

    // ---- stair shafts: lights, cage doors, signs ---------------------------------------------------------
    const shaft = (U, name, street, cageAt, tunnelSide) => {
      const [lx0, lz0, lx1, lz1] = U.lobby, c = { rect: [Math.min(U.top[0], U.end), lz0, Math.max(U.top[0], U.end), lz1], y0: FLOOR, h: H, gaps: {}, open: '', lin: U.lin };
      const far = U.exit === 'n' ? 's' : 'n', endSide = U.dir > 0 ? 'e' : 'w', lob = { rect: U.lobby, y0: FLOOR, h: H, gaps: {}, open: '', lin: U.lin };
      // a lamp on the wall over the mid landing and one in the lobby: the way down is never a black hole
      const lw = dress.W(c, far);
      kit.light({ kind: 'wall', pos: lw.P(U.landing[0], U.yLand - FLOOR + 2.15, 0.06), facing: lw.facing, always: true, color: dress.AMBER, intensity: 13, range: 8, pool: 2.2, glow: 0.5 });
      dress.lamp(lob, mid(U.lobby), (lz0 + lz1) / 2, { intensity: 17 });
      dress.tubeLight(lob, mid(U.lobby) - U.dir * 0.9, (lz0 + lz1) / 2, false, { len: 1 });
      // what you read on the way down, and at the foot of the stairs
      dress.stencil(c, far, U.at(U.d1 + 0.7), U.yLand - FLOOR + 1.55, `CONDUIT 7\n${street} ACCESS ${name}`, { h: 0.2 });
      dress.stencil(lob, endSide, (lz0 + lz1) / 2, 1.95, 'CONDUIT 7', { h: 0.34 });
      dress.stencil(lob, endSide, (lz0 + lz1) / 2, 1.58, `${U.lin.code}-LINE · ACCESS ${name}`, { h: 0.17 });
      dress.plate(lob, endSide, (lz0 + lz1) / 2, 1.08, 'HELIX GRID · AUTHORISED CREWS ONLY\nCARRY A LAMP · WATCH FOR STANDING WATER', { h: 0.1, style: 'warning' });
      dress.jbox(lob, far, mid(U.lobby) + U.dir * 0.4, { label: false, top: 3 });
      kit.decal('leak', { pos: lw.P(U.at(U.d3 - 1.2), 2.6, 0), normal: far === 's' ? [0, 0, -1] : [0, 0, 1], size: [1.1, 2.6], opacity: 0.8 });
      kit.puddle({ pos: [mid(U.lobby) + U.dir * 0.7, FLOOR, (lz0 + lz1) / 2 + 0.3], size: [1.5, 1.0] });
      // the cage: bars across the way into the conduit, with a door that stands open until somebody shuts it
      const id = `ug.${name.toLowerCase()}.cage`;
      dress.cage({ axis: 'x', at: cageAt, from: lx0, to: lx1, door: { id, at: mid(U.lobby), width: 1.5, facing: tunnelSide } });
      kit.sign({ text: `EXIT ${name} ↑ ${street}`, pos: [mid(U.lobby), FLOOR + 2.6, cageAt + (tunnelSide === 'n' ? -0.06 : 0.06)], facing: tunnelSide, style: 'led', height: 0.22, color: '#5dff9b', zone: null, backing: true });
      return id;
    };
    const cages = [shaft(U1, 'U1', 'MARROW ST', l1[1] - 0.6, 'n'), shaft(U2, 'U2', 'HARBOR ST', l2[3] + 0.6, 's'), shaft(U3, 'U3', 'QUAY', 99.75, 's')];

    // ---- wayfinding: a lit board at every meeting of lines, stencils in between ---------------------------
    const S = dress.stencil, L = dress.led, Y = 1.76;
    const along = (c, side, us, lines) => { for (const u of us) S(c, side, c.slot(u), Y, lines, { h: 0.2 }); };
    // Marrow line
    S(C.M, 'n', C.M.slot(-44), 2.0 - 0.3, 'MARROW LINE', { h: 0.3 });
    L(C.M, 'n', mid(l1), Y, [['e', 'HELIX CONTROL'], ['e', 'HARBOR ST · QUAY']]);
    along(C.M, 's', [-38, -26, -14], [['w', 'EXIT U1 MARROW ST'], ['e', 'HELIX CONTROL']]);
    L(C.M, 's', 0, Y, [['w', 'EXIT U1 · MARROW ST 50 m'], ['e', 'HARBOR ST · QUAY']]);
    L(C.M, 'n', 5, Y, [['w', 'HELIX CONTROL'], ['w', 'EXIT U1 · MARROW ST']]);
    S(C.M, 'n', -2.7, Y, [['e', 'HELIX']], { h: 0.22 });
    S(C.M, 's', 2.5, Y, [['e', 'TRUNK SOUTH']], { h: 0.2 });
    // Kessler trunk
    along(C.A, 'e', [-72, -56], [['n', 'HELIX CONTROL'], ['s', 'EXIT U1 MARROW ST']]);
    S(C.A, 'w', C.A.slot(-64), 2.0 - 0.3, 'KESSLER TRUNK', { h: 0.3 });
    along(C.B, 'w', [-28, -12], [['n', 'HELIX · EXIT U1'], ['s', 'HARBOR ST · QUAY']]);
    along(C.C, 'e', [12, 28], [['n', 'HELIX · EXIT U1'], ['s', 'EXIT U2 HARBOR ST']]);
    along(C.D1, 'e', [50, 61], [['n', 'HELIX · EXIT U2'], ['s', 'EXIT U3 QUAY']]);
    S(C.D1, 'w', 47.3, Y, [['n', 'OVERFLOW VAULT']], { h: 0.2 });
    along(C.D2, 'e', [80, 90], [['s', 'EXIT U3 QUAY'], ['n', 'HELIX CONTROL']]);
    S(C.D2, 'w', 95.2, Y, [['s', 'GALLERY 7-Q']], { h: 0.2 }); S(C.D2, 'w', 95.2, Y - 0.26, 'NO THROUGH WAY', { h: 0.15 });
    // Harbor line
    S(C.H1, 'n', C.H1.slot(20), 2.0 - 0.3, 'HARBOR LINE', { h: 0.3 });
    L(C.H1, 's', 0, Y, [['e', 'EXIT U2 · HARBOR ST 90 m'], ['w', 'QUAY · EXIT U3']]);
    S(C.H1, 'n', -2.7, Y, [['e', 'HELIX']], { h: 0.22 });
    S(C.H1, 's', -2.5, Y, [['w', 'QUAY']], { h: 0.22 });
    along(C.H1, 'n', [12, 30], [['e', 'EXIT U2 HARBOR ST'], ['w', 'HELIX · QUAY']]);
    along(C.H2, 'n', [56, 68], [['e', 'EXIT U2 HARBOR ST'], ['w', 'HELIX CONTROL']]);
    L(C.H2, 's', mid(l2), Y, [['w', 'HELIX CONTROL'], ['w', 'QUAY · EXIT U3']]);
    // Quay line
    S(C.Q, 'n', C.Q.slot(20), 2.0 - 0.3, 'QUAY LINE', { h: 0.3 });
    L(C.Q, 's', 0, Y, [['e', 'EXIT U3 · QUAY 40 m']]);
    L(C.Q, 's', mid(l3), Y, [['w', 'HELIX CONTROL'], ['w', 'HARBOR ST · EXIT U2']]);
    along(C.Q, 'n', [10, 28], [['e', 'EXIT U3 QUAY'], ['w', 'HELIX · HARBOR ST']]);
    // the Helix link
    S(C.E, 'n', 6.4, 1.9, 'HELIX CONTROL', { h: 0.26 }); S(C.E, 'n', 6.4, 1.62, 'SERVICE LINK 7-A · BASEMENT', { h: 0.13 });
    if (!control) {
      const e = dress.W(C.E, 'e');
      dress.bx(C.E, 'e', -91.2, -88.8, 0.1, 2.7, 0, 0.1, dress.paintM('#59626a'));
      dress.bx(C.E, 'e', -91.2, -88.8, 1.2, 1.5, 0.1, 0.11, 'hazard_stripes', kit.F.NX, 0.5);
      kit.sign({ text: 'HELIX CONTROL\nBASEMENT ACCESS SEALED', pos: e.P(-90, 2.0, 0.112), facing: 'w', style: 'danger', height: 0.5 });
    }

    // ---- wear: leaks, stains, puddles, dripping joints, steam ----------------------------------------------
    const wear = (c, name, o = {}) => {
      const r = kit.rng('ug.wear.' + name), X = c.axis === 'x', len = c.b - c.a, n = Math.round(len / (o.every || 6));
      for (let i = 0; i < n; i++) {
        const u = c.a + 1 + r() * (len - 2), v = c.c + (r() - 0.5) * (c.w - 1.2), p = X ? [u, c.y0, v] : [v, c.y0, u], k = r();
        if (k < 0.34) kit.decal('stain', { pos: p, size: 1.4 + r() * 1.6, rot: r() * 360, opacity: 0.55 + r() * 0.4 });
        else if (k < 0.5 + (o.wet || 0)) kit.puddle({ pos: p, size: [1 + r() * 1.4, 0.7 + r() * 0.8], rot: r() * 180 });
        else if (k < 0.8) { const side = (X ? 'ns' : 'we')[r() < 0.5 ? 0 : 1], f = dress.W(c, side), w = f.P(c.slot(u), 0, 0), q = f.P(c.slot(u), 0, 1); kit.decal('leak', { pos: [w[0], c.y0 + 1.75 + r() * 0.4, w[2]], normal: [q[0] - w[0], 0, q[2] - w[2]], size: [0.8 + r() * 0.6, 2 + r()], opacity: 0.5 + r() * 0.5 }); }
        else kit.decal('grime', { pos: p, size: 1.6 + r() * 1.4, rot: r() * 360, opacity: 0.7 });
      }
    };
    wear(C.M, 'M'); wear(C.A, 'A', { every: 7 }); wear(C.B, 'B', { every: 7 }); wear(C.C, 'C', { every: 7 }); wear(C.D1, 'D1', { every: 7 });
    wear(C.H1, 'H1', { every: 7 }); wear(C.H2, 'H2', { every: 7 }); wear(C.D2, 'D2', { every: 4, wet: 0.2 }); wear(C.Q, 'Q', { every: 3.5, wet: 0.25 });
    for (const [c, x, z] of [[C.M, -30.5, -40.4], [C.M, -6, -39.3], [C.A, 0.5, -60], [C.B, 4.6, -24], [C.C, -0.4, 22], [C.D1, -5.3, 58], [C.D2, 0.4, 79], [C.D2, -0.5, 90], [C.Q, 6, 101], [C.Q, 17, 102.2], [C.Q, 26.5, 101.2], [C.Q, 35, 102], [C.H2, 60, 44.5]]) dress.drip(c, x, z);
    // steam from tired joints (the same lines that feed the street vents on Kessler and Harbor above)
    kit.emitter({ kind: 'steam', pos: [-33.2, FLOOR + 0.8, -38.8], vel: [0, 0.5, -0.5], rate: 5, life: 2.4 });
    kit.emitter({ kind: 'steam', pos: [-1.15, FLOOR + 0.8, -66], vel: [-0.45, 0.55, 0], rate: 4, life: 2.2 });
    kit.emitter({ kind: 'steam', pos: [46, FLOOR + 2.7, 41.2], vel: [0, -0.3, 0.2], rate: 4, life: 2.6 });
    kit.emitter({ kind: 'steam', pos: [14, FLOOR + 0.8, 102.7], vel: [0, 0.5, -0.45], rate: 5, life: 2.4 });

    buildPlay({ ...ctx, cages });
  },
};
