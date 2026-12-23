// Kessler Parking: anchors, patrols, spawn groups, cover hints, the camp under the ramp with the open cache.
//
// Anchors: garage.entry, garage.booth, garage.ramp1.foot/.head (and 2, 3), garage.lobby.1..4, garage.side,
//   garage.gantry, garage.lookout, garage.roof, and the patrol points garage.p.<deck><letter>.
// Spawn groups: ambient.garage (free roam); for the Mission 4 scripter, none of them used unless a wave asks:
//   m4.garage.ground (in the way of the ramp), m4.garage.level2, m4.garage.level3, m4.garage.roof (drones and a
//   shield unit between the ramp head and the gantry), m4.garage.sniper (one trooper by the north plant).
import { Y, ROOF, RAMP, STEEL } from './layout.js';

/** Under the first ramp: a family waited out the evening here. */
function den(kit) {
  const y = Y[0], C = kit.core, F = kit.F;
  kit.cache({ id: 'garage.den', pos: [33.4, y, -5.6], facing: 'w', lock: null, loot: [{ kind: 'cell', amount: 30 }, { kind: 'medkit', amount: 1 }, { kind: 'credits', amount: 25 }] });
  // blankets, a crate table, a lantern that is almost out
  for (const [x, z, r, c] of [[28.2, -7.2, 0.2, '#6a3b34'], [29.4, -6.3, -0.15, '#38506b'], [28.4, -5.2, 0.08, '#6d6a4a']]) { C.box(kit.mat({ name: 'fabric', color: c }), x, y + 0.03, z, 1.9, 0.06, 0.8, r, F.NOBOTTOM); C.box(kit.mat({ name: 'fabric', color: '#b9b2a0' }), x - 0.78, y + 0.1, z, 0.36, 0.12, 0.56, r + 0.1, F.NOBOTTOM); }
  C.box(kit.mat({ name: 'wood_crate' }), 30.6, y + 0.2, -7.6, 0.6, 0.4, 0.6, 0.3, F.NOBOTTOM, 0.6); C.colBox(30.6, y + 0.2, -7.6, 0.6, 0.4, 0.6, 0.3, 'wood');
  C.color(0xffb870); C.cyl(C.own.emissive('always'), [30.6, y + 0.45, -7.6], [30.6, y + 0.58, -7.6], 0.05, 0.05, { segs: 8, caps: 0 }); C.color(null); C.cyl(kit.mat(STEEL), [30.6, y + 0.4, -7.6], [30.6, y + 0.45, -7.6], 0.07, 0.07, { segs: 8 }); C.cyl(kit.mat(STEEL), [30.6, y + 0.58, -7.6], [30.6, y + 0.62, -7.6], 0.065, 0.04, { segs: 8 });
  kit.light({ kind: 'interior', pos: [30.6, y + 0.75, -7.6], always: true, fixture: false, color: 0xff9f58, intensity: 10, range: 7.5, glow: 0.5, pool: 2, flicker: 'fire' });
  for (const [x, z] of [[31.5, -6.9], [27.4, -8.8]]) kit.prop('cardboard_box', { standIn: true, pos: [x, y, z], rotY: x * 40 }); kit.prop('crate', { standIn: true, pos: [31.7, y, -8.5], rotY: 20, size: 0.45 });
  // children's chalk on the ramp wall
  kit.sign({ text: 'WE WENT TO\nTHE WAREHOUSE\nDAD HAS THE CAT', pos: [RAMP.x0 + 0.004, y + 0.62, -8.6], facing: 'e', style: 'stencil', height: 0.7, width: 1.9, color: '#e8e2f0' });
}

export function buildGameplay(kit) {
  const y = Y, a = (n, p, yaw = 0) => kit.anchor('garage.' + n, p, yaw), xr = RAMP.xc;
  a('entry', [7.2, 0.15, 1.8], -90); a('booth', [14.4, y[0], 7.3], 90); a('side', [51.0, y[0], -10], 90); a('gantry', [50.6, ROOF, 12], -90); a('roof', [43, ROOF, 8], -90);
  for (let k = 0; k < 3; k++) { a(`ramp${k + 1}.foot`, [xr, y[k], 13.4], 0); a(`ramp${k + 1}.head`, [xr, y[k + 1], -13.2], 0); }
  for (let k = 0; k < 4; k++) {
    a(`lobby.${k + 1}`, [46.3, y[k], 26.0], 180);
    // four corners of the loop round the middle block
    a(`p.${k + 1}nw`, [18, y[k], -21.4], 0); a(`p.${k + 1}ne`, [43, y[k], -21.4], 0); a(`p.${k + 1}se`, [43, y[k], 21.4], 0); a(`p.${k + 1}sw`, [18, y[k], 21.4], 0);
  }
  const loop = (k, ...c) => c.map((q) => `garage.p.${k}${q}`);

  // ---- free roam ------------------------------------------------------------------------------------
  kit.spawn('ambient.garage', 'hound', [18, y[0], -21.4], { patrol: loop(1, 'nw', 'ne', 'se', 'sw') });
  kit.spawn('ambient.garage', 'trooper', [43, y[0], 20], { patrol: loop(1, 'se', 'sw', 'nw') });
  kit.spawn('ambient.garage', 'trooper', [43, y[1], -20], { patrol: loop(2, 'ne', 'nw', 'sw', 'se') });
  kit.spawn('ambient.garage', 'hound', [18, y[2], 20], { patrol: loop(3, 'sw', 'nw', 'ne') });
  kit.spawn('ambient.garage', 'drone', [18, ROOF + 3, -18], { patrol: loop(4, 'nw', 'ne', 'se', 'sw') });
  kit.spawn('ambient.garage', 'drone', [43, ROOF + 3, 16], { patrol: loop(4, 'se', 'sw') });

  // ---- groups for Mission 4 ---------------------------------------------------------------------------
  kit.spawn('m4.garage.ground', 'trooper', [18.4, y[0], 19.8], { yawDeg: 0, patrol: loop(1, 'sw', 'se') }); kit.spawn('m4.garage.ground', 'hound', [30.5, y[0], 20.6], { yawDeg: 90, patrol: loop(1, 'se', 'sw') });
  kit.spawn('m4.garage.level2', 'trooper', [20.2, y[1], -14], { yawDeg: 180, patrol: loop(2, 'nw', 'sw') }); kit.spawn('m4.garage.level2', 'hound', [42, y[1], -12], { yawDeg: 0, patrol: loop(2, 'ne', 'se') });
  kit.spawn('m4.garage.level3', 'trooper', [41.4, y[2], 6], { yawDeg: 0, patrol: loop(3, 'se', 'ne') }); kit.spawn('m4.garage.level3', 'trooper', [18, y[2], -8], { yawDeg: 180, patrol: loop(3, 'nw', 'sw') });
  kit.spawn('m4.garage.roof', 'drone', [40, ROOF + 3, 0], { yawDeg: 0 }); kit.spawn('m4.garage.roof', 'drone', [20, ROOF + 3, 6], { yawDeg: -90 }); kit.spawn('m4.garage.roof', 'trooper', [43, ROOF, 9], { yawDeg: 0, patrol: loop(4, 'se', 'ne') });
  kit.spawn('m4.garage.sniper', 'trooper', [40.4, ROOF, -26], { yawDeg: 180 });

  // ---- cover ------------------------------------------------------------------------------------------
  // beside the parked cars and columns the machines can use, on every deck
  for (const k of [0, 1, 2]) for (const p of [[14.9, -11.25], [14.9, 11.25], [22.4, -18.75], [22.4, 18.75], [38.6, -18.75], [38.6, 18.75], [46.4, -3.75], [46.4, 11.25]]) kit.cover([p[0], y[k], p[1]]);
  for (const p of [[41.0, -26.2], [33.8, -26.2], [24.6, 15.2], [37.0, -14.0], [47.2, 16.2], [21.0, -12.4], [40.2, 10.0], [14.8, 7.4]]) kit.cover([p[0], ROOF, p[1]]);

  // ---- supplies -----------------------------------------------------------------------------------------
  den(kit);
  kit.pickup('cell', { id: 'garage.cells.l2', pos: [20.4, y[1] + 0.1, 28.4], amount: 15 }); kit.pickup('cell', { id: 'garage.cells.l3', pos: [48.5, y[2] + 0.24, -5.9], amount: 20 }); kit.pickup('credits', { id: 'garage.credits.l3', pos: [36.0, y[2] + 0.1, 1.4], amount: 20 }); kit.pickup('medkit', { id: 'garage.medkit.roof', pos: [38.4, ROOF + 0.52, 29.4] });
  for (const [k, x, z, r] of [[1, 15.2, 25.0, 10], [2, 45.8, 21.8, 20], [2, 46.0, 20.6, 70], [0, 25.0, -29.4, 0]]) kit.breakable('crate', { pos: [x, y[k], z], rotY: r, loot: [{ kind: 'cell', amount: 6 }] });
}
