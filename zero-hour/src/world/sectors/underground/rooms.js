// Conduit 7 rooms: the junction vault, maintenance bay and cable duct, valve gallery, overflow vault, switch
// room, pump sump and the flooded gallery. Every rectangle stays under a street right-of-way, and every ceiling
// stays below the road slab (its underside is at y = -0.4), so a room can be 3.9 m high at most.
import { FLOOR, T, LIN } from './shell.js';

const RED = 0xff3524, GREEN = 0x38e07a, AMB = 0xffa722;

export function buildRooms(ctx) {
  const { kit, G, shell, dress, C } = ctx, core = kit.core, F = kit.F, M = (s) => kit.mat(s);
  const { cell, tube, pit } = shell, { W, bx, tray, pipeRun, valve, lamp, tubeLight, jbox, grate, stencil, led, plate, drip, DARK, GALV, paintM, pipeM } = dress;
  const Y = FLOOR, flat = { detail: true, shadow: false };

  // ---- shared furniture ----------------------------------------------------------------------------------
  /** Electrical cabinet standing against a wall: doors, vents, a row of lamps. */
  function cabinet(c, side, u, o = {}) {
    const w = o.w ?? 0.92, h = o.h ?? 2.1, d = o.d ?? 0.55, f = W(c, side), p = f.P(u, 0, d / 2), col = o.color || '#59666c', yaw = { s: 180, n: 0, e: -90, w: 90 }[f.facing];
    core.box(M(paintM(col)), p[0], Y + h / 2 + 0.05, p[2], f.X ? w : d, h - 0.1, f.X ? d : w, 0, F.NOBOTTOM);
    core.box(M(DARK), p[0], Y + 0.05, p[2], f.X ? w - 0.04 : d - 0.06, 0.1, f.X ? d - 0.06 : w - 0.04, 0, F.SIDES);
    core.colBox(p[0], Y + h / 2, p[2], f.X ? w : d, h, f.X ? d : w, 0, 'metal');
    core.flags(flat, () => {
      bx(c, side, u - 0.006, u + 0.006, 0.12, h - 0.06, d, d + 0.004, DARK);
      for (const s of [-1, 1]) {
        bx(c, side, u + s * 0.06 - 0.012, u + s * 0.06 + 0.012, 1.0, 1.2, d, d + 0.03, DARK);
        for (let i = 0; i < 4; i++) bx(c, side, u + s * w * 0.25 - 0.13, u + s * w * 0.25 + 0.13, 0.3 + i * 0.05, 0.32 + i * 0.05, d, d + 0.006, DARK);
      }
    });
    (o.leds || [RED, AMB, AMB]).forEach((hex, i) => core.indicator(f.P(u - w * 0.36 + i * 0.09, h - 0.22, d + 0.008), [0.045, 0.045, 0.012], yaw, hex, 1.7));
    if (o.label) kit.sign({ text: o.label, pos: f.P(u + w * 0.2, h - 0.22, d + 0.006), facing: f.facing, style: 'plate', height: 0.1 });
  }
  /** Round gauges on a board. */
  function gauges(c, side, u, y, n) {
    const f = W(c, side); bx(c, side, u - 0.12 - n * 0.14, u + 0.12 + n * 0.14, y - 0.2, y + 0.22, 0, 0.05, paintM('#3f4a52'));
    core.flags(flat, () => {
      for (let i = 0; i < n; i++) {
        const v = u + (i - (n - 1) / 2) * 0.28, a = f.P(v, y, 0.05), b = f.P(v, y, 0.085); core.cyl(M(DARK), a, b, 0.115, 0.115, { segs: 12, caps: 3 });
        const e = f.P(v, y, 0.09); core.cyl(M(paintM('#d9d4c2')), b, e, 0.098, 0.098, { segs: 12, caps: 3 });
        bx(c, side, v - 0.006, v + 0.05, y - 0.006, y + 0.012, 0.09, 0.096, paintM('#8c1f16'));
      }
    });
  }
  /** Pipe standing between floor and ceiling with a handwheel at working height. */
  function riser(x, z, r, h, color, o = {}) {
    kit.pipe({ path: [[x, Y, z], [x, Y + h, z]], radius: r, mat: pipeM(color), collide: true });
    core.flags(flat, () => {
      const y = Y + (o.y ?? 1.15), dx = o.dx ?? 0, dz = o.dz ?? 1, body = M(pipeM('#5a636b')), q = (k) => [x + dx * k, y, z + dz * k];
      core.cyl(body, [x, y - 0.2, z], [x, y + 0.2, z], r * 1.45, r * 1.45, { segs: 10 });
      core.cyl(body, q(r), q(r + 0.22), r * 0.5, r * 0.35, { segs: 6, caps: 0 });
      core.cyl(M(paintM(o.wheel || '#b3261c')), q(r + 0.22), q(r + 0.25), 0.19, 0.19, { segs: 12 });
      core.cyl(body, q(r + 0.21), q(r + 0.29), 0.04, 0.04, { segs: 6 });
    });
  }
  /** Sign on the wall band above a doorway. */
  const over = (c, side, u, text, color) => led(c, side, u, Array.isArray(text) && text.length > 1 ? 3.3 : 3.42, text, { h: 0.2, color });
  const crate = (x, z, id, loot, y = Y) => kit.breakable('crate', { id: 'ug.' + id, pos: [x, y, z], rotY: ((x * 13 + z * 7) % 30) - 15, loot });

  // ---- junction vault: the lines end here; the gate to Helix Control is in the east wall ---------------------
  {
    const J = (C.J = cell({ rect: [-8.5, -95.5, 3.5, -85], h: 3.9, lin: 'kessler', gaps: { s: [{ a: -1.5, b: 1.5, h: 3 }], e: [{ a: -91.5, b: -88.5, h: 3 }] } }));
    // the raised cable deck along the north wall, with two ways up
    const dy = Y + 0.9, dz = -93.6;
    core.box(M('diamond_plate'), -2.5, dy - 0.03, (-95.5 + dz) / 2, 12, 0.06, dz + 95.5, 0, F.PY | F.PZ);
    core.box(M(DARK), -2.5, (Y + dy - 0.06) / 2, dz - 0.03, 12, 0.84, 0.05, 0, F.PZ);
    core.colBox(-2.5, (Y + dy) / 2, (-95.5 + dz) / 2, 12, dy - Y, dz + 95.5, 0, 'metal');
    core.flags(flat, () => { for (let x = -8; x < 3.4; x += 1) core.box(M(paintM('#4d5a60')), x, (Y + dy) / 2 - 0.03, dz + 0.01, 0.07, 0.8, 0.04, 0, F.SIDES); core.box(M('hazard_stripes'), -2.5, dy - 0.05, dz + 0.012, 12, 0.1, 0.02, 0, F.PZ, 0.5); });
    for (const x of [-7.2, 1.6]) kit.stairs({ from: [x, Y, dz + 1.4], dir: 'n', width: 1.4, steps: 5, rise: 0.18, run: 0.28, mat: 'diamond_plate', open: true });
    kit.railing({ path: [[-6.45, dy, dz + 0.06], [0.85, dy, dz + 0.06]], height: 1.0 });
    kit.railing({ path: [[2.35, dy, dz + 0.06], [3.45, dy, dz + 0.06]], height: 1.0 });
    for (let i = 0; i < 5; i++) cabinetOn(-5.4 + i * 1.02, i);
    function cabinetOn(x, i) {
      core.box(M(paintM(i % 2 ? '#59666c' : '#4f5c62')), x, dy + 0.95, -95.2, 0.96, 1.9, 0.6, 0, F.NOBOTTOM); core.colBox(x, dy + 0.95, -95.2, 0.96, 1.9, 0.6, 0, 'metal');
      core.flags(flat, () => { core.box(M(DARK), x, dy + 0.95, -94.898, 0.012, 1.8, 0.006, 0, F.PZ); for (let k = 0; k < 4; k++) core.box(M(DARK), x + 0.24, dy + 0.3 + k * 0.05, -94.897, 0.28, 0.02, 0.008, 0, F.PZ); });
      for (let k = 0; k < 3; k++) core.indicator([x - 0.34 + k * 0.09, dy + 1.68, -94.89], [0.045, 0.045, 0.012], 0, [RED, AMB, k === 2 && i % 2 ? GREEN : RED][k], 1.7);
    }
    // columns, and the cable drums the measuring job at the terminal is about
    for (const [x, z] of [[-5, -87.8], [-5, -91.8]]) {
      kit.column({ pos: [x, Y, z], height: 3.9, size: 0.6, mat: { name: 'concrete', color: '#b4b9bb' } });
      core.flags(flat, () => core.box(M('hazard_stripes'), x, Y + 0.5, z, 0.62, 0.5, 0.62, 0, F.SIDES, 0.6));
    }
    kit.prop('cable_spool_01', { pos: [-2.6, Y, -90.6], rotY: 70 }); kit.prop('cable_spool_01', { pos: [-3.0, Y, -87.0], rotY: 12 });
    crate(2.6, -92.2, 'j1', [{ kind: 'cell', amount: 12 }]); crate(-7.6, -89.6, 'j2'); kit.prop('barrel', { pos: [-7.9, Y, -86.0] }); kit.prop('barrel', { pos: [-7.25, Y, -85.6] });
    // cable from the nearer drum to the terminal by the gate
    kit.pipe({ path: [[-2.4, Y + 0.03, -90.2], [-0.4, Y + 0.03, -89.2], [1.6, Y + 0.03, -87.2], [3.3, Y + 0.03, -86.9], [3.42, Y + 1.0, -86.9]], radius: 0.03, mat: { name: 'rubber', color: '#a85a1c' }, flanges: false, collide: false, segs: 6 });
    // west wall: the old water main and its valves
    for (let i = 0; i < 3; i++) riser(-8.05, -92.4 + i * 1.9, 0.17, 3.9, ['#4f6e78', '#4f6e78', '#8a5a2b'][i], { dx: 1, dz: 0, wheel: i === 1 ? '#c9a227' : '#b3261c' });
    kit.pipe({ path: [[-8.05, Y + 3.3, -95.4], [-8.05, Y + 3.3, -85.1]], radius: 0.2, mat: pipeM('#4f6e78'), collide: false });
    // trays cross under the ceiling and run out over the gate
    tray(J, 's', { y: 3.3, cables: 5, to: -2 }); tray(J, 'e', { y: 3.62, w: 0.3, cables: 4 });
    for (const x of [-5, -1, 3]) core.box(M({ name: 'concrete', color: '#b4b9bb' }), x, Y + 3.78, -90.25, 0.34, 0.24, 10.5, 0, F.NY | F.PX | F.NX);
    // the gate's frame and its markings
    core.flags({ shadow: false }, () => {
      bx(J, 'e', -91.78, -91.5, 0, 3.12, 0, 0.16, paintM('#3b4148')); bx(J, 'e', -88.5, -88.22, 0, 3.12, 0, 0.16, paintM('#3b4148')); bx(J, 'e', -91.78, -88.22, 3.0, 3.24, 0, 0.18, 'hazard_stripes', F.ALL, 0.5);
      for (const z of [-91.4, -88.6]) core.box(M('hazard_stripes'), 1.7, Y + 0.004, z, 3.2, 0.008, 0.12, 0, F.PY, 0.5);
    });
    kit.sign({ text: '7-A', pos: [1.5, Y + 0.01, -90], facing: 'e', style: 'stencil', flat: true, height: 0.9 });
    over(J, 'e', -90, 'HELIX CONTROL · LINK 7-A'); over(J, 's', 0, 'EXIT U1 · MARROW ST 55 m');
    stencil(J, 'w', -88.6, 2.55, 'JUNCTION VAULT 7', { h: 0.32, out: 0 }); plate(J, 's', -3.4, 1.75, 'GATE 7-A RELEASES WHEN\nTHE CABLE SURVEY IS FILED\nUSE THE TERMINAL BY THE GATE', { h: 0.12, style: 'info' });
    stencil(J, 's', -3.4, 2.35, [['e', 'HELIX CONTROL']], { h: 0.24 });
    lamp(J, 0.2, -87.4, { drop: 0.55, intensity: 18, range: 11 }); lamp(J, -6.7, -88.2, { drop: 0.55, intensity: 15, range: 9 }); lamp(J, -2.6, -92.8, { drop: 0.6, intensity: 15, range: 9, flicker: 'flicker' });
    tubeLight(J, -3, -89.4, true, { len: 1.6, drop: 0.32 }); tubeLight(J, 1.4, -91, true, { len: 1.6, drop: 0.32 });
    grate(J, [-7.4, -91.2, -6.2, -90.0]); drip(J, -6.6, -93.0, 1.2); drip(J, -1.4, -86.1);
    dress.steam([-7.8, Y + 1.2, -90.5], [0.45, 0.5, 0]);
    kit.decal('grime', { pos: [-1.6, Y, -89.4], size: 3 }); kit.decal('oil', { pos: [-3.4, Y, -89], size: 1.6 }); kit.decal('leak', { pos: [-8.5, Y + 2.4, -86.4], normal: [1, 0, 0], size: [1.4, 3] });
    for (const p of [[-5, Y, -87], [-5, Y, -91], [-1.7, Y, -90.6], [1.7, Y, -92.2], [-2.2, Y, -87]]) kit.cover(p);
  }

  // ---- maintenance bay (off the Marrow line) and the cable duct, a crawl to the Kessler trunk ------------------
  {
    const B = (C.bay = cell({ rect: [-16, -48.25, -9.5, -41.5], lin: 'marrow', open: 's', gaps: { e: [{ a: -47.6, b: -46.4, h: 1.3 }] } }));
    C.duct = cell({ rect: [-9.25, -47.6, -1.75, -46.4], h: 1.3, lin: { ...LIN.quay, wall: 'concrete_dirty' }, open: 'we', band: false });
    // workbench under a lit pegboard
    const n = W(B, 'n');
    core.box(M('wood_planks'), -13.9, Y + 0.9, -47.85, 2.6, 0.07, 0.75, 0, F.ALL); core.colBox(-13.9, Y + 0.47, -47.85, 2.6, 0.94, 0.75, 0, 'wood');
    for (const x of [-15.1, -13.9, -12.7]) core.box(M(DARK), x, Y + 0.43, -47.6, 0.07, 0.86, 0.07, 0, F.SIDES);
    core.box(M(DARK), -13.9, Y + 0.3, -47.85, 2.5, 0.04, 0.6, 0, F.ALL);
    bx(B, 'n', -15.1, -12.7, 1.25, 2.15, 0, 0.03, 'plywood');
    core.flags(flat, () => {
      // spanners, a saw, a coil of wire: painted shapes on the board
      for (const [u, h, k] of [[-14.9, 0.42, 0], [-14.72, 0.36, 0], [-14.56, 0.3, 0], [-14.4, 0.25, 0]]) { bx(B, 'n', u - 0.018, u + 0.018, 2.0 - h, 2.0, 0.03, 0.045, GALV); bx(B, 'n', u - 0.04, u + 0.04, 1.98, 2.04, 0.03, 0.05, GALV); void k; }
      bx(B, 'n', -14.1, -13.55, 1.72, 1.86, 0.03, 0.04, GALV); bx(B, 'n', -13.6, -13.42, 1.7, 1.9, 0.03, 0.06, paintM('#a8381c'));
      for (const [u, r] of [[-13.05, 0.16], [-13.05, 0.12]]) core.cyl(M({ name: 'rubber', color: '#c9a227' }), n.P(u, 1.75, 0.035), n.P(u, 1.75, 0.035 + r * 0.3), r, r, { segs: 14, caps: 3 });
      bx(B, 'n', -14.3, -13.5, 1.36, 1.42, 0.03, 0.05, 'hazard_stripes', F.ALL, 0.3);
      // vise and a mug
      core.box(M(paintM('#3d5a73')), -12.95, Y + 1.03, -47.62, 0.16, 0.18, 0.26, 0, F.ALL); core.cyl(M(GALV), [-12.95, Y + 1.02, -47.5], [-12.95, Y + 1.02, -47.3], 0.018, 0.018, { segs: 6 });
      core.cyl(M(paintM('#d9d4c2')), [-14.95, Y + 0.935, -47.7], [-14.95, Y + 1.04, -47.7], 0.042, 0.045, { segs: 10, caps: 0 });
    });
    kit.prop('toolbox_01', { pos: [-13.9, Y + 0.935, -47.9], rotY: 8, collide: false }); kit.prop('stool_metal_01', { pos: [-13.5, Y, -46.9], rotY: 30 });
    kit.prop('tool_chest_01', { pos: [-11.9, Y, -47.95], rotY: 180 }); kit.prop('shelves_steel_01', { pos: [-15.7, Y, -45.4], rotY: -90 }); kit.prop('shelves_steel_01', { pos: [-15.7, Y, -44.25], rotY: -90 });
    kit.prop('cardboard_box', { pos: [-15.7, Y + 0.02, -45.5], rotY: 80, collide: false });
    for (const z of [-45.2, -44.25]) kit.prop('locker_01', { pos: [-9.78, Y, z], rotY: 90 });
    kit.prop('crate_plastic_01', { pos: [-15.4, Y, -43.0], rotY: 14 }); kit.prop('crate_plastic_01', { pos: [-15.42, Y + 0.255, -43.02], rotY: -6, collide: false }); kit.prop('fire_extinguisher_01', { pos: [-9.8, Y, -43.2], rotY: 90 });
    // somebody has been sleeping here: a mat, a blanket, a lantern
    core.box(M({ name: 'fabric', color: '#47535f' }), -11.6, Y + 0.035, -43.0, 1.9, 0.07, 0.75, 0.12, F.NOBOTTOM); core.box(M({ name: 'fabric', color: '#8a4f36' }), -11.25, Y + 0.09, -43.0, 1.0, 0.06, 0.8, 0.2, F.NOBOTTOM);
    core.box(M({ name: 'fabric', color: '#c9c4b4' }), -12.35, Y + 0.12, -42.9, 0.34, 0.1, 0.5, 0.15, F.NOBOTTOM);
    core.flags(flat, () => { core.cyl(M(DARK), [-12.7, Y, -42.4], [-12.7, Y + 0.06, -42.4], 0.09, 0.09, { segs: 8 }); core.cyl(M(DARK), [-12.7, Y + 0.21, -42.4], [-12.7, Y + 0.25, -42.4], 0.08, 0.03, { segs: 8 }); });
    core.indicator([-12.7, Y + 0.135, -42.4], [0.09, 0.14, 0.09], 45, 0xffc070, 1.6);
    kit.light({ kind: 'screen', pos: [-12.7, Y + 0.5, -42.6], always: true, fixture: false, color: 0xffb35c, intensity: 9, range: 6.5, pool: 1.6, glow: 0.5 });
    // the lamp over the bench is on the emergency supply
    kit.light({ kind: 'wall', pos: n.P(-13.9, 2.38, 0.06), facing: 's', always: true, color: 0xffd9a0, intensity: 15, range: 7.5, pool: 2, glow: 0.45 });
    tubeLight(B, -12.6, -44.6, true, { len: 1.4 });
    jbox(B, 'w', -46.9); pipeRun(B, 'w', { y: 2.55, r: 0.07, color: '#8a5a2b' });
    stencil(B, 'n', -10.75, 2.35, 'MAINTENANCE BAY 3', { h: 0.2 }); plate(B, 'n', -10.75, 1.75, 'TOOLS BACK ON THE BOARD\nLAMPS BACK ON CHARGE', { h: 0.1, style: 'info' });
    stencil(B, 'e', -47, 1.62, 'CABLE DUCT 7-K', { h: 0.17 }); stencil(B, 'e', -46.95, 1.45, [['e', 'KESSLER TRUNK · CRAWL']], { h: 0.11 });
    core.flags({ shadow: false }, () => { for (const [a, b] of [[-47.72, -47.6], [-46.4, -46.28]]) { bx(B, 'e', a, b, 0, 1.42, 0, 0.03, 'hazard_stripes', F.ALL, 0.5); bx(C.A, 'w', a, b, 0, 1.42, 0, 0.03, 'hazard_stripes', F.ALL, 0.5); } });
    stencil(C.A, 'w', -47, 1.6, 'CABLE DUCT 7-K', { h: 0.15 });
    // inside the duct: cables along one side, one small lamp half way
    const D = C.duct;
    for (let i = 0; i < 4; i++) kit.pipe({ path: [[-9.4, Y + 0.05 + (i % 2) * 0.075, -47.5 + (i >> 1) * 0.075], [-1.6, Y + 0.05 + (i % 2) * 0.075, -47.5 + (i >> 1) * 0.075]], radius: 0.034, mat: { name: 'rubber', color: ['#17181a', '#a85a1c', '#2b2e33', '#1c2a3b'][i] }, flanges: false, collide: false, segs: 6 });
    kit.pipe({ path: [[-9.4, Y + 1.17, -46.52], [-1.6, Y + 1.17, -46.52]], radius: 0.05, mat: pipeM('#8a5a2b'), collide: false });
    core.indicator([-5.5, Y + 1.27, -47], [0.16, 0.04, 0.08], 0, 0xffa23a, 1.8);
    kit.light({ kind: 'emergency', pos: [-5.5, Y + 1.1, -47], fixture: false, always: true, color: 0xffa23a, flicker: 'flicker', intensity: 6, range: 5, pool: 0.8, glow: 0.25 });
    kit.decal('stain', { pos: [-3.6, Y, -47], size: 1.1 }); kit.puddle({ pos: [-6.6, Y, -46.9], size: [1.1, 0.7] }); void D;
    kit.decal('oil', { pos: [-13.2, Y, -45.4], size: 1.8 }); kit.decal('grime', { pos: [-11, Y, -45.8], size: 2 });
  }

  // ---- valve gallery: where the trunk steps sideways under the crossing -----------------------------------------
  {
    const V = (C.V = cell({ rect: [-4.75, -1.75, 8.5, 2.75], h: 3.7, lin: 'kessler', gaps: { n: [{ a: 3.5, b: 6.5, h: 3 }], s: [{ a: -1.5, b: 1.5, h: 3 }] } }));
    const zN = -1.32;
    for (let i = 0; i < 4; i++) riser(-4.1 + i * 0.95, zN, 0.15, 3.7, ['#4f6e78', '#6a6f52', '#4f6e78', '#8a5a2b'][i], { dz: 1, y: i % 2 ? 1.35 : 1.05, wheel: i === 3 ? '#c9a227' : '#b3261c' });
    kit.pipe({ path: [[-4.7, Y + 3.2, zN], [3.1, Y + 3.2, zN], [3.1, Y + 3.7, zN]], radius: 0.2, mat: pipeM('#4f6e78'), collide: false });
    kit.pipe({ path: [[8.05, Y + 0.6, -1.7], [8.05, Y + 0.6, 2.7]], radius: 0.24, mat: pipeM('#4f6e78'), collide: true }); valve([8.05, Y + 0.6, 0.5], false, 0.24);
    kit.pipe({ path: [[8.1, Y + 2.9, -1.7], [8.1, Y + 2.9, 2.35], [2.2, Y + 2.9, 2.35], [2.2, Y + 3.7, 2.35]], radius: 0.13, mat: pipeM('#8a5a2b'), collide: false });
    // surge tank in the west end
    core.cyl(M(paintM('#6b7a72')), [-3.7, Y + 0.25, 1.55], [-3.7, Y + 2.5, 1.55], 0.75, 0.75, { segs: 18 }); core.cyl(M(paintM('#6b7a72')), [-3.7, Y + 2.5, 1.55], [-3.7, Y + 2.75, 1.55], 0.75, 0.3, { segs: 18 });
    core.colBox(-3.7, Y + 1.3, 1.55, 1.3, 2.6, 1.3, 0, 'metal'); core.flags(flat, () => { for (const y of [0.55, 2.2]) core.cyl(M(DARK), [-3.7, Y + y, 1.55], [-3.7, Y + y + 0.07, 1.55], 0.77, 0.77, { segs: 18, caps: 3 }); });
    kit.sign({ text: 'SURGE TANK 2', pos: [-3.7, Y + 1.5, 0.785], facing: 'n', style: 'stencil', height: 0.18 });
    gauges(V, 's', 2.75, 1.55, 3); jbox(V, 's', 7.3); plate(V, 'n', 1.5, 2.1, 'VALVE GALLERY 7-V', { h: 0.2 });
    // two lit boards: one faces each way in
    led(V, 's', 5, 1.76, [['w', 'HARBOR ST · EXIT U2'], ['w', 'QUAY · EXIT U3']]); led(V, 'n', 1.5, 1.66, [['e', 'HELIX CONTROL'], ['e', 'MARROW ST · EXIT U1']]);
    lamp(V, 5, 0.6, { drop: 0.5, intensity: 16 }); lamp(V, -0.6, 0.9, { drop: 0.5, intensity: 15 }); tubeLight(V, 2.4, 0.4, true, { len: 1.4 });
    grate(V, [1.9, 0.0, 3.6, 0.7]); drip(V, 3.4, 1.6); kit.puddle({ pos: [-2.2, Y, 0.3], size: [2, 1.3], rot: 20 });
    dress.steam([-2.2, Y + 1.4, -1.0], [0.1, 0.45, 0.45]);
    kit.prop('barrel', { pos: [6.9, Y, -1.25] }); kit.cover([-3, Y, 0.6]); kit.cover([6.9, Y, -0.6]);
  }

  // ---- overflow vault: the big one. Two storm basins with a causeway between, columns, and a culvert ------------
  {
    const rect = [-24, 31.5, -8.25, 48.5], h = 3.9, x0 = -21, x1 = -11.4, A = [x0, 34.4, x1, 38.7], B = [x0, 41.3, x1, 45.6], deep = 0.35;
    const O = (C.O = cell({ rect, h, lin: 'harbor', floorHoles: [A, B], pits: [A, B], gaps: { e: [{ a: 38.5, b: 41.5, h: 3 }, { a: 43, b: 46, h: 3 }] } }));
    C.link = cell({ rect: [-8, 43, -6.75, 46], lin: 'harbor', open: 'we', band: false });
    for (const p of [A, B]) {
      pit(p, Y, deep, { water: 0.1 }); core.colBox((p[0] + p[2]) / 2, Y - deep - 0.15, (p[1] + p[3]) / 2, p[2] - p[0], 0.3, p[3] - p[1], 0, 'concrete');
      core.flags({ shadow: false }, () => {
        const hz = M('hazard_stripes'), y = Y + 0.004, cx = (p[0] + p[2]) / 2, cz = (p[1] + p[3]) / 2, w = p[2] - p[0], d = p[3] - p[1];
        core.box(hz, cx, y, p[1] - 0.09, w + 0.36, 0.008, 0.16, 0, F.PY, 0.5); core.box(hz, cx, y, p[3] + 0.09, w + 0.36, 0.008, 0.16, 0, F.PY, 0.5); core.box(hz, p[0] - 0.09, y, cz, 0.16, 0.008, d, 0, F.PY, 0.5); core.box(hz, p[2] + 0.09, y, cz, 0.16, 0.008, d, 0, F.PY, 0.5);
      });
    }
    // columns stand in the water, with arched beams from one to the next
    const cm = { name: 'concrete', color: '#a7a69e' };
    for (const z of [36.55, 43.45]) {
      for (const x of [-18.8, -13.6]) {
        kit.column({ pos: [x, Y - deep, z], height: h + deep, size: 0.8, mat: cm });
        core.flags(flat, () => { core.box(M({ name: 'concrete', color: '#4c5a45' }), x, Y + 0.12, z, 0.82, 0.3, 0.82, 0, F.SIDES); });
        kit.sign({ text: '1.5\n1.0\n0.5', pos: [x + 0.405, Y + 1.0, z], facing: 'e', style: 'stencil', height: 1.2, color: '#d8d2b8' });
        core.box(M(cm), x, Y + h - 0.2, 40, 0.5, 0.4, 17, 0, F.NY | F.PX | F.NX);
      }
      core.box(M(cm), -16.1, Y + h - 0.32, z, 15.7, 0.64, 0.5, 0, F.NY | F.PZ | F.NZ);
      for (const x of [-18.8, -13.6]) for (const s of [-1, 1]) kit._strut(M(cm), [x + s * 0.3, Y + h - 1.35, z], [x + s * 1.15, Y + h - 0.5, z], 0.44, 0.34);
    }
    // the storm culvert in the west wall, barred. Something looks back out of it (play.js drives the light).
    const cw = W(O, 'w'), R = 1.05, cy = 1.5;
    core.flags({ shadow: false }, () => {
      core.cyl(M(cm), cw.P(40, cy, 0), cw.P(40, cy, 0.34), R + 0.24, R + 0.24, { segs: 24, caps: 3 }); core.cyl(M({ name: 'metal_painted', color: '#050607', roughness: 1 }), cw.P(40, cy, 0.33), cw.P(40, cy, 0.345), R, R, { segs: 24, caps: 3 });
      for (let i = -3; i <= 3; i++) { const o = i * 0.27, q = Math.sqrt(R * R - o * o); bx(O, 'w', 40 + o - 0.018, 40 + o + 0.018, cy - q, cy + q, 0.37, 0.405, 'metal_rust'); }
      for (const o of [-0.45, 0.45]) { const q = Math.sqrt(R * R - o * o); bx(O, 'w', 40 - q, 40 + q, cy + o - 0.02, cy + o + 0.02, 0.36, 0.4, 'metal_rust'); }
    });
    core.colBox(-24 + 0.2, Y + cy, 40, 0.4, 2.6, 2.6, 0, 'concrete'); ctx.eye = core.indicator([-24 + 0.352, Y + 1.62, 40.1], [0.012, 0.045, 0.42], 0, 0, 0);
    kit.decal('leak', { pos: [-23.6, Y + 0.3, 40], normal: [1, 0, 0], size: [1.2, 0.6], opacity: 0.8 }); kit.puddle({ pos: [-22.4, Y, 40], size: [2.2, 1.5] });
    dress.drop([-23.5, Y + 0.7, 39.7], 0.5);
    // sluice gear on the south walk, stores on the north one
    for (const x of [-18.8, -16.2, -13.6]) riser(x, 47.95, 0.13, h, '#6a6f52', { dz: -1, wheel: '#b3261c' });
    kit.pipe({ path: [[-23.9, Y + 3.3, 48.05], [-8.35, Y + 3.3, 48.05]], radius: 0.2, mat: pipeM('#6a6f52'), collide: false }); gauges(O, 's', -11.2, 1.6, 2);
    crate(-22.9, 33, 'o1', [{ kind: 'cell', amount: 15 }]); crate(-21.9, 32.3, 'o2'); crate(-10.2, 33.2, 'o3', [{ kind: 'credits', amount: 12 }]); kit.prop('barrel', { pos: [-9.0, Y, 32.3] }); kit.prop('barrel', { pos: [-9.7, Y, 32.1] });
    kit.prop('barrier_concrete_02', { pos: [-10.2, Y, 36.7], rotY: 90 }); kit.prop('barrier_concrete_02', { pos: [-22.4, Y, 43.4], rotY: 90 }); crate(-22.8, 46.6, 'o4', [{ kind: 'cell', amount: 15 }]);
    kit.prop('pallet', { pos: [-16.1, Y, 32.5], rotY: 4 }); kit.prop('cement_bag_01', { pos: [-16.3, Y + 0.135, 32.5], rotY: 85 }); kit.prop('cement_bag_01', { pos: [-15.8, Y + 0.135, 32.5], rotY: 95 }); kit.prop('cement_bag_01', { pos: [-16.0, Y + 0.31, 32.52], rotY: 88, collide: false });
    tray(O, 'n', { y: 3.3, cables: 4 }); jbox(O, 'n', -12.4, { top: 3.3 }); jbox(O, 'n', -19.6, { top: 3.3 });
    over(O, 'e', 40, [['e', 'EXIT U2 · HARBOR ST'], ['e', 'HELIX CONTROL']]); over(O, 'e', 44.5, [['e', 'EXIT U3 · QUAY']]);
    stencil(O, 'n', -16.1, 2.4, 'OVERFLOW VAULT 2', { h: 0.4 }); plate(O, 'e', 36.4, 1.75, 'STORM BASINS\nWATER RISES WITHOUT NOTICE', { h: 0.13, style: 'warning' });
    lamp(O, -9.8, 40, { drop: 0.5, intensity: 18, range: 11 }); lamp(O, -16.2, 40, { drop: 0.6, intensity: 20, range: 12, pool: 3.4 }); lamp(O, -22.3, 33.6, { drop: 0.5, flicker: 'flicker' }); lamp(O, -16.2, 47.2, { drop: 0.5 });
    tubeLight(O, -10, 34.5, false, { len: 1.6, drop: 0.3 }); tubeLight(O, -16.2, 33.2, true, { len: 1.6, drop: 0.3 }); tubeLight(O, -22.4, 45.8, false, { len: 1.6, drop: 0.3 });
    drip(O, -10.2, 38.2); drip(O, -21.9, 37.3, 1.1); for (const p of [[-16, 36], [-15, 44], [-19.8, 42.6]]) dress.drop([p[0], Y + h - 0.06, p[1]], 1.2);
    for (const [x, z, s] of [[-9.6, 45.4, 2.2], [-23, 36, 2], [-14, 40, 2.4], [-19.4, 47.2, 2]]) kit.decal('stain', { pos: [x, Y, z], size: s, rot: x * 31 });
    for (const p of [[-19.5, Y, 40], [-12.8, Y, 40], [-9.6, Y, 36.7], [-23, Y, 43.4], [-22, Y, 33.6], [-10.2, Y, 34]]) kit.cover(p);
  }

  // ---- switch room: the Harbor line passes between the cabinets ----------------------------------------------------
  {
    const S = (C.S = cell({ rect: [40.25, 36.5, 47.75, 47.5], h: 3.6, lin: 'harbor', gaps: { w: [{ a: 38.5, b: 41.5, h: 3 }], e: [{ a: 42.5, b: 45.5, h: 3 }] } }));
    for (let i = 0; i < 7; i++) cabinet(S, 'n', 40.95 + i * 1.02, { color: i % 3 === 1 ? '#6a7266' : '#59666c', leds: [[RED, AMB, AMB], [RED, RED, AMB], [AMB, RED, GREEN]][i % 3], label: i % 2 ? null : 'H' + (i + 1) });
    for (let i = 0; i < 4; i++) cabinet(S, 's', 41.0 + i * 1.02, { color: '#59666c', leds: [RED, AMB, [AMB, GREEN][i % 2]] });
    // the feeder row in the middle: cabinets back to back, to walk around either way
    for (let i = 0; i < 3; i++) {
      const x = 42.95 + i * 1.02; core.box(M(paintM(i === 1 ? '#6a7266' : '#4f5c62')), x, Y + 1.05, 42.1, 1.0, 2.1, 0.95, 0, F.NOBOTTOM); core.colBox(x, Y + 1.05, 42.1, 1.0, 2.1, 0.95, 0, 'metal');
      core.flags(flat, () => { for (const s of [-1, 1]) { core.box(M(DARK), x, Y + 1.05, 42.1 + s * 0.478, 0.012, 1.9, 0.006, 0, F.PZ | F.NZ); core.box(M(DARK), x + 0.08, Y + 1.1, 42.1 + s * 0.49, 0.024, 0.2, 0.03, 0, F.ALL); core.box(M('screen'), x - 0.22, Y + 1.62, 42.1 + s * 0.478, 0.3, 0.22, 0.01, 0, F.PZ | F.NZ); } });
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) core.indicator([x - 0.34 + k * 0.09, Y + 1.9, 42.1 + s * 0.482], [0.045, 0.045, 0.012], 0, [RED, AMB, (i + k) % 3 ? AMB : GREEN][k], 1.7);
      for (const d of [-0.2, 0.2]) kit.pipe({ path: [[x + d, Y + 2.1, 42.1], [x + d, Y + 3.2, 42.1]], radius: 0.05, mat: GALV, flanges: false, collide: false, segs: 6 });
    }
    core.flags({ shadow: false }, () => { const m = M({ name: 'rubber', color: '#26282b' }); core.box(m, 44.0, Y + 0.008, 37.75, 7.2, 0.016, 0.9, 0, F.PY); core.box(m, 42.6, Y + 0.008, 46.3, 4.2, 0.016, 0.8, 0, F.PY); });
    tray(S, 'n', { y: 2.75, cables: 5 }); tray(S, 's', { y: 2.75, cables: 5 }); tray(S, 'w', { y: 2.75, w: 0.3, cables: 4, from: 41.8 });
    core.box(M(GALV), 44, Y + 3.2, 42.1, 7.4, 0.05, 0.5, 0, F.ALL);
    // desk with the shift book, a chair pushed back
    kit.prop('desk_metal_01', { pos: [46.2, Y, 46.75], rotY: 0 }); kit.prop('chair_school_01', { pos: [46.0, Y, 45.75], rotY: 24 });
    over(S, 'e', 44, [['e', 'EXIT U2 · HARBOR ST']]); over(S, 'w', 40, [['w', 'HELIX CONTROL'], ['w', 'QUAY · EXIT U3']]);
    stencil(S, 'w', 44.6, 2.3, 'SWITCH ROOM 7-S', { h: 0.26 }); plate(S, 'w', 44.6, 1.7, 'DANGER 11 000 V\nISOLATE · TEST · EARTH', { h: 0.17, style: 'danger' });
    lamp(S, 41.6, 40.2, { drop: 0.5, intensity: 16 }); lamp(S, 46.7, 44, { drop: 0.5, intensity: 16 }); lamp(S, 42, 45.2, { drop: 0.5, flicker: 'flicker' }); tubeLight(S, 44, 39.4, true, { len: 1.6 }); tubeLight(S, 44.5, 44.9, true, { len: 1.6 });
    kit.emitter({ kind: 'sparks', pos: [43.0, Y + 2.55, 37.4], rate: 1.2, life: 0.6 }); kit.decal('scorch', { pos: [43.05, Y + 1.7, 37.056], normal: [0, 0, 1], size: 0.9 });
    grate(S, [41.0, 40.9, 42.2, 41.9]); for (const p of [[42.2, Y, 42.1], [45.7, Y, 42.1], [44, Y, 38.6]]) kit.cover(p);
  }

  // ---- pump sump: two pumps, a railed pit and the way round it ---------------------------------------------------------
  {
    const P = (C.P = cell({ rect: [-8.5, 68.25, 6, 73.75], h: 3.9, lin: 'quay', floorHoles: [[2.3, 69.3, 5.5, 72.7]], gaps: { n: [{ a: -6.5, b: -3.5, h: 3 }], s: [{ a: -1.5, b: 1.5, h: 3 }] } }));
    const s = [2.3, 69.3, 5.5, 72.7]; pit(s, Y, 1.6, { water: 0.55, mat: { name: 'concrete', color: '#5a5f55' } });
    kit.railing({ path: [[s[0], Y, s[1]], [s[2], Y, s[1]], [s[2], Y, s[3]], [s[0], Y, s[3]]], closed: true, height: 1.05, mat: paintM('#b98a1e'), kick: true });
    for (const [x, col] of [[-1.7, '#3d6f6a'], [0.5, '#3d6f6a']]) {
      const z = 69.35, m = M(paintM(col)), d = M(DARK);
      core.box(M({ name: 'concrete', color: '#8f8d88' }), x, Y + 0.14, z, 1.6, 0.28, 0.9, 0, F.NOBOTTOM); core.colBox(x, Y + 0.6, z, 1.6, 1.2, 0.9, 0, 'metal');
      core.cyl(m, [x - 0.7, Y + 0.72, z], [x + 0.1, Y + 0.72, z], 0.33, 0.33, { segs: 16 }); core.cyl(d, [x + 0.1, Y + 0.72, z], [x + 0.3, Y + 0.72, z], 0.13, 0.13, { segs: 8 }); core.cyl(m, [x + 0.3, Y + 0.72, z], [x + 0.62, Y + 0.72, z], 0.42, 0.42, { segs: 16 });
      core.flags(flat, () => { for (let i = 0; i < 6; i++) core.cyl(d, [x - 0.62 + i * 0.12, Y + 0.72, z], [x - 0.6 + i * 0.12, Y + 0.72, z], 0.355, 0.355, { segs: 16, caps: 3 }); });
      kit.pipe({ path: [[x + 0.46, Y + 1.1, z], [x + 0.46, Y + 3.2, z], [x + 0.46, Y + 3.2, 68.4]], radius: 0.13, mat: pipeM('#6b5a4a'), collide: false }); core.indicator([x - 0.35, Y + 1.09, z + 0.1], [0.05, 0.04, 0.05], 0, x < 0 ? AMB : RED, 1.7);
    }
    kit.pipe({ path: [[1.4, Y + 0.72, 69.35], [2.9, Y + 0.72, 69.7], [2.9, Y - 0.9, 69.7]], radius: 0.13, mat: pipeM('#6b5a4a'), collide: false }); kit.pipe({ path: [[3.7, Y + 3.9, 70.2], [3.7, Y - 0.9, 70.2]], radius: 0.16, mat: pipeM('#4a5a66'), collide: false });
    cabinet(P, 'w', 70.2, { leds: [RED, AMB, GREEN] }); cabinet(P, 'w', 71.2, { color: '#6a7266', leds: [RED, RED, AMB] }); gauges(P, 's', -3.4, 1.6, 3); jbox(P, 's', -6.6, { top: 3.3 });
    pipeRun(P, 's', { y: 3.45, r: 0.11, color: '#6b5a4a', d: 0.24, from: 2.2, riseA: true }); tray(P, 'n', { y: 3.45, cables: 4, from: -3 });
    over(P, 'n', -5, [['n', 'HELIX · HARBOR ST']]); over(P, 's', 0, [['s', 'EXIT U3 · QUAY']]);
    led(P, 's', -5, 1.76, [['e', 'EXIT U3 · QUAY']]); stencil(P, 'n', 3.8, 2.3, 'PUMP SUMP 7-P', { h: 0.3 }); plate(P, 'e', 71, 1.7, 'DEEP WATER\nSTAY BEHIND THE RAIL', { h: 0.17, style: 'warning' });
    lamp(P, -4.6, 71.4, { drop: 0.5, intensity: 16 }); lamp(P, 0.4, 72.2, { drop: 0.5, intensity: 15 }); lamp(P, 4.6, 71.6, { drop: 0.5, flicker: 'flicker', intensity: 13 }); tubeLight(P, -1.8, 71.6, true, { len: 1.6, drop: 0.3 });
    drip(P, -2.4, 72.7); drip(P, 1.2, 71.2, 1.8); dress.drop([4.6, Y + 3.8, 71.9], 1.4); kit.puddle({ pos: [-6.6, Y, 72.4], size: [2.4, 1.6], rot: 30 });
    kit.prop('hand_truck_01', { pos: [-7.7, Y, 73.1], rotY: 35 }); kit.prop('jerrycan_01', { pos: [-7.1, Y, 73.35], rotY: 10 }); kit.cover([-1.7, Y, 70.3]); kit.cover([1.6, Y, 71]);
  }

  // ---- gallery 7-Q: flooded, no way through, and something left at the far end --------------------------------------------
  {
    const Q = (C.F = tube({ axis: 'x', a: -21, b: -1.5, c: 98, lin: 'quay', open: 'e', floor: false })), [x0, z0, x1, z1] = Q.rect, sill = -3.9;
    kit.slab({ rect: Q.rect, y: Y, thick: 0.3, mat: 'concrete_dirty', faces: F.PY, map: false, collide: false });
    kit.slab({ rect: [sill, z0, x1, z1], y: Y, thick: 0.3, faces: 0, map: false, surface: 'concrete' });
    kit.slab({ rect: [x0, z0, sill, z1], y: Y, thick: 0.3, faces: 0, map: false, surface: 'water' });
    // a low sill holds the water back; past it you wade
    core.box(M({ name: 'concrete', color: '#8f8d88' }), sill, Y + 0.1, 98, 0.3, 0.2, 3, 0, F.NOBOTTOM); core.colBox(sill, Y + 0.1, 98, 0.3, 0.2, 3, 0, 'concrete'); core.flags({ shadow: false }, () => { core.box(M('hazard_stripes'), sill, Y + 0.204, 98, 0.3, 0.008, 3, 0, F.PY, 0.5); });
    core.flags({ shadow: false }, () => core.quad(M('water'), [x0, Y + 0.15, z1], [sill - 0.15, Y + 0.15, z1], [sill - 0.15, Y + 0.15, z0], [x0, Y + 0.15, z0]));
    // planks somebody laid across the crates, a cart run aground, and the bulkhead at the end
    for (const [x, z, r] of [[-7.4, 97.3, 8], [-12.2, 98.8, -12], [-16.4, 97.2, 18]]) { kit.prop('crate_plastic_01', { pos: [x, Y, z], rotY: r }); }
    kit.prop('pallet', { pos: [-9.7, Y + 0.09, 98.7], rotY: 24, collide: false }); kit.prop('barrel', { pos: [-14.6, Y, 99.1] }); kit.prop('tyre_01', { pos: [-6.0, Y, 99.2], rotY: 20, collide: false });
    const e = W(Q, 'w'); bx(Q, 'w', 97.0, 99.0, 0.1, 2.5, 0, 0.1, paintM('#59626a')); bx(Q, 'w', 97.0, 99.0, 1.2, 1.44, 0.1, 0.108, 'hazard_stripes', F.PX, 0.5);
    core.flags(flat, () => { core.cyl(M(paintM('#b3261c')), e.P(98, 1.75, 0.14), e.P(98, 1.75, 0.17), 0.26, 0.26, { segs: 16 }); core.cyl(M(DARK), e.P(98, 1.75, 0.1), e.P(98, 1.75, 0.2), 0.05, 0.05, { segs: 8 }); });
    stencil(Q, 'w', 98, 2.25, 'BULKHEAD 7-Q · WELDED SHUT', { h: 0.13, out: 0.105 }); stencil(Q, 'n', Q.slot(-9), 1.7, 'GALLERY 7-Q', { h: 0.28 }); stencil(Q, 's', Q.slot(-15), 1.76, [['e', 'WAY OUT · QUAY']], { h: 0.2 });
    led(Q, 's', Q.slot(-5), 1.76, [['e', 'WAY OUT · EXIT U3']]);
    pipeRun(Q, 'n', { y: 2.3, r: 0.1, color: '#6b5a4a', to: -2 }); tray(Q, 's', { y: 2.42, to: -1.9 });
    lamp(Q, Q.slot(-6), 98, { flicker: 'flicker' }); lamp(Q, Q.slot(-18), 98, { intensity: 16 });
    for (const [x, z] of [[-8, 97.4], [-11.5, 98.6], [-15.2, 97.7]]) dress.drop([x, Y + 2.95, z], 1.1);
    kit.decal('leak', { pos: [-12.4, Y + 1.9, 96.5], normal: [0, 0, 1], size: [1.6, 2.6] }); kit.decal('leak', { pos: [-8.2, Y + 1.9, 99.5], normal: [0, 0, -1], size: [1.4, 2.4] });
    // the platform at the far end stands clear of the water: a cache and a crewman's log are on it (play.js)
    core.box(M('diamond_plate'), -19.9, Y + 0.28, 98, 1.6, 0.06, 2.4, 0, F.ALL); for (const [dx, dz] of [[-0.7, -1.1], [0.7, -1.1], [-0.7, 1.1], [0.7, 1.1]]) core.box(M(DARK), -19.9 + dx, Y + 0.13, 98 + dz, 0.08, 0.26, 0.08, 0, F.SIDES);
    core.colBox(-19.9, Y + 0.155, 98, 1.6, 0.31, 2.4, 0, 'metal'); void z0;
  }
  void G; void T;
}
