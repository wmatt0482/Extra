// Conduit 7 gameplay: the junction gate and its terminal, cage doors, logs, caches, pickups, machines, anchors,
// zones and triggers. All lasting state is flags (door.*, terminal.*, cache.*, log.*), so saves restore it.
//
// Anchors   ug.u1, ug.u2, ug.u3 (lobby at the foot of each stairwell), ug.junction, ug.control, plus ug.vault,
//           ug.bay, ug.sump, ug.switch, ug.gallery for missions and spawns.
// Triggers  ug.in.u1 / u2 / u3, ug.junction, ug.vault.
// Spawns    ambient.underground (free roam) and m5.conduit.marrow / harbor / quay / trunk / junction / vault.
import { FLOOR } from './shell.js';

const RED = 0xff3524, GREEN = 0x38e07a;

export function buildPlay(ctx) {
  const { kit, G, C, U1, U2, U3, cages, control } = ctx, core = kit.core, Y = FLOOR, mid = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];

  // ---- the junction gate ------------------------------------------------------------------------------------
  const GATE = 'm5.conduit.gate', TERM = 'm5.conduit';
  kit.door({ id: GATE, pos: [3.3, Y, -90], facing: 'w', width: 3.1, height: 2.96, type: 'gate', locked: true, prompt: 'Open junction gate' });
  kit.terminal({ id: TERM, pos: [3.42, Y + 1.42, -86.9], facing: 'w', mount: 'wall', label: 'GATE 7-A RELEASE', prompt: 'Start the cable survey', puzzle: { type: 'cable-measure', place: 'the junction vault' } });
  // a lamp either side of the gate: red while it is shut, green once it is released
  const lamps = [-91.95, -88.05].map((z) => core.indicator([3.4, Y + 2.62, z], [0.08, 0.16, 0.1], 0, RED, 2));
  kit.light({ kind: 'hazard', pos: [3.1, Y + 2.7, -90], fixture: false, always: true, color: RED, flicker: 'pulse', intensity: 7, range: 7, pool: 2.4, glow: 0.35 });
  const gate = () => {
    const open = !!G.flags.get('terminal.' + TERM);
    for (const i of lamps) core.setIndicator(i, open ? GREEN : RED, 2);
    if (!open) return;
    const d = G.world?.door?.(GATE); if (!d || d.isOpen) return;
    d.unlock(); d.open();
  };

  // ---- cage doors: they stand open until somebody shuts one ------------------------------------------------
  const openCages = () => { for (const id of cages) if (G.flags.get(`door.${id}.open`) === undefined) G.flags.set(`door.${id}.open`, true); };
  const sync = () => { openCages(); gate(); };
  G.bus.on('flag', (e) => { if (e.key === 'terminal.' + TERM) gate(); });
  G.bus.on('flags:restored', sync); G.bus.on('session:start', sync);
  openCages();

  // ---- two data logs, two caches, a few things to find -----------------------------------------------------
  kit.log({ id: 'ug.bay', pos: [-14.5, Y + 0.94, -47.72], facing: 'n', title: 'Crew 7, bay 3', text: 'Machines on the street, so we came down here. They do walk the lines, about every ten minutes, and you hear the feet long before you see the red bar. The big ones will not fit the cable duct behind the lockers. It comes out on the Kessler trunk. Duck, and mind your head on the pipe. Lantern is for whoever comes next. Leave it on. - Ines' });
  kit.log({ id: 'ug.gallery', pos: [-19.5, Y + 0.32, 98.8], facing: 'e', title: 'Gate 7-A, work order', text: 'WARDEN shut gate 7-A at 18:04 and it will not answer a badge any more. Good news: the gate only knows one trick. It is still waiting for the cable survey of the junction vault. How far round the walls, how much floor, that sort of thing. File the numbers at the terminal, it thinks the job is finished, and it lets go. Measure twice. I did not, and that is why I am down here pushing crates through a flood. - Teodor' });
  kit.cache({ id: 'ug.switch', pos: [45.3, Y, 37.45], facing: 's', lock: null, title: 'Switch room locker', loot: [{ kind: 'cell', amount: 24 }, { kind: 'medkit', amount: 1 }] });
  kit.cache({ id: 'ug.gallery', pos: [-20.2, Y + 0.31, 97.6], facing: 'e', lock: 'math', title: 'Gallery 7-Q locker', loot: [{ kind: 'core', amount: 1 }, { kind: 'credits', amount: 45 }, { kind: 'cell', amount: 24 }] });
  const pick = (id, kind, x, y, z, amount) => kit.pickup(kind, { id: 'ug.p.' + id, pos: [x, Y + y, z], amount });
  pick('u1', 'cell', -46.9, 0.3, -39.2, 12); pick('bench', 'cell', -12.9, 1.0, -48.0, 12); pick('duct', 'credits', -4.6, 0.25, -46.8, 15);
  pick('deck', 'medkit', -7.9, 1.15, -94.6, 1); pick('vault', 'medkit', -23.0, 0.3, 38.0, 1); pick('vault2', 'core', -16.2, 0.3, 48.0, 1);
  pick('sump', 'cell', 5.7, 0.3, 68.8, 12); pick('quay', 'credits', 20.4, 0.3, 100.5, 12); pick('valve', 'cell', 7.4, 0.3, 2.2, 12);

  // ---- anchors ----------------------------------------------------------------------------------------------
  const at = (r) => { const [x, z] = mid(r); return [x, Y, z]; };
  kit.anchor('ug.u1', at(U1.lobby), 0); kit.anchor('ug.u2', at(U2.lobby), 180); kit.anchor('ug.u3', at(U3.lobby), 180);
  kit.anchor('ug.junction', [0, Y, -88.6], -55); kit.anchor('ug.control', [7.6, Y, -90], -90);
  kit.anchor('ug.vault', [-10, Y, 40], 90); kit.anchor('ug.bay', [-12.75, Y, -44], 0); kit.anchor('ug.sump', [-3, Y, 71.6], 180);
  kit.anchor('ug.switch', [41.6, Y, 40], -90); kit.anchor('ug.gallery', [-3, Y, 98], 90);

  // ---- zones: everything below the pavement is indoors, dark and echoing -------------------------------------
  // y1 stays below the street zones (they start at -1.2), and each rectangle is one tunnel or room, so the
  // smallest-area rule never hands a tunnel to the street above it or the street to a tunnel.
  const zone = (id, r, label, y1 = -0.9, grow = 0.25) => kit.zone('ug.' + id, [r[0] - grow, r[1] - grow, r[2] + grow, r[3] + grow], { ambience: 'underground', label, y0: Y - 0.8, y1, interior: 1, mapLabel: false, power: 'control' });
  const line = 'Conduit 7';
  for (const [id, c, label] of [['marrow', C.M, line], ['trunk.a', C.A, line], ['trunk.b', C.B, line], ['trunk.c', C.C, line], ['trunk.d', C.D1, line], ['trunk.e', C.D2, line], ['harbor.w', C.H1, line], ['harbor.e', C.H2, line], ['quay', C.Q, line], ['link', C.E, 'Link 7-A'],
    ['u1.neck', C.u1c, line], ['u2.neck', C.u2c, line], ['duct', C.duct, 'Cable duct 7-K'], ['bay', C.bay, 'Maintenance bay 3'], ['junction', C.J, 'Junction vault'], ['valve', C.V, 'Valve gallery'], ['vault', C.O, 'Overflow vault'], ['vault.link', C.link, line],
    ['switch', C.S, 'Switch room'], ['sump', C.P, 'Pump sump'], ['gallery', C.F, 'Gallery 7-Q']]) if (c) zone(id, c.rect, label, id === 'link' ? -1.2 : -0.9, id === 'link' ? 0 : 0.25);
  const shaft = (U) => [Math.min(U.top[0], U.end), U.lobby[1], Math.max(U.top[0], U.end), U.lobby[3]];
  zone('u1', shaft(U1), 'Conduit 7 · Access U1', -1.3); zone('u2', shaft(U2), 'Conduit 7 · Access U2', -1.3); zone('u3', shaft(U3), 'Conduit 7 · Access U3', -1.3);

  // ---- triggers ---------------------------------------------------------------------------------------------
  const trig = (id, r, y1 = Y + 3) => kit.trigger({ id, box: [r[0], Y - 0.4, r[1], r[2], y1, r[3]] });
  trig('ug.in.u1', U1.lobby); trig('ug.in.u2', U2.lobby); trig('ug.in.u3', U3.lobby); trig('ug.junction', C.J.rect); trig('ug.vault', C.O.rect);

  // ---- machines -----------------------------------------------------------------------------------------------
  const s = (group, type, x, z, yawDeg, patrol, y = Y) => kit.spawn(group, type, [x, y, z], { yawDeg, ...(patrol ? { patrol: patrol.map(([a, b, c]) => [a, c ?? y, b]) } : {}) });
  const FLY = Y + 1.95, D = (group, x, z, yaw, patrol) => s(group, 'drone', x, z, yaw, patrol, FLY), H = (group, x, z, yaw, patrol) => s(group, 'hound', x, z, yaw, patrol);
  // Mission 5: the conduit is the quiet way in, so every line has one or two and only the vaults have more
  H('m5.conduit.marrow', -6, -40, 90, [[-26, -40], [-6, -40]]);
  H('m5.conduit.trunk', 0, -72, 180, [[0, -80], [0, -56]]); D('m5.conduit.trunk', 0.2, -62, 180, [[0.2, -48], [0.2, -76]]);
  H('m5.conduit.harbor', 24, 40, -90, [[12, 40], [34, 40]]); D('m5.conduit.harbor', 5, -20, 180, [[5, -8], [5, -32]]);
  D('m5.conduit.quay', 0, 86, 0, [[0, 78], [0, 94]]); H('m5.conduit.quay', -5, 56, 0, [[-5, 46], [-5, 65]]);
  s('m5.conduit.junction', 'trooper', -4, -94.4, 150, [[-6.6, -94.4], [2.4, -94.4]], Y + 0.9); H('m5.conduit.junction', -6.6, -90, 200, [[-6.8, -87], [-6.6, -92.4]]); D('m5.conduit.junction', 0.6, -92, 180);
  s('m5.conduit.vault', 'trooper', -22.4, 38.4, -90); H('m5.conduit.vault', -17, 40, -90, [[-20, 40], [-12.6, 40]]); H('m5.conduit.vault', -22, 47, 0, [[-22, 47], [-10.4, 47.2]]); D('m5.conduit.vault', -16, 33.4, 180, [[-22, 33.4], [-10, 33.4]]);
  // free roam: walkers on the lines, each on a beat long enough to be heard before it is seen
  const A = 'ambient.underground';
  H(A, -30, -40, 90, [[-42, -40], [-8, -40]]); H(A, 0, -64, 0, [[0, -80], [0, -46]]); D(A, 5, -22, 180, [[5, -34], [5, -6]]); H(A, 0, 24, 0, [[0, 6], [0, 36]]);
  H(A, 26, 40, -90, [[10, 40], [36, 40]]); D(A, 64, 44, 90, [[76, 44], [52, 44]]); H(A, -16, 40, -90, [[-21.8, 40], [-10, 40]]); D(A, 0, 86, 180, [[0, 78], [0, 95]]); H(A, 24, 101.4, 90, [[4, 101.4], [36, 101.4]]);
  s(A, 'trooper', -22.6, 34.6, -90, [[-22.6, 34.6], [-22.6, 46]]);
  for (const p of [[-33, -39], [-21, -41], [0.9, -66], [4.2, -20], [-0.9, 20], [22, 41], [64, 45], [14, 102.4]]) kit.cover([p[0], Y, p[1]]);

  // ---- the thing in the storm culvert: a red bar that watches, and goes dark when a light comes close -----------
  if (ctx.eye !== undefined) {
    let k = 0, shown = -1;
    kit.onUpdate((dt) => {
      const p = G.player?.pos; if (!p || p.y > -1 || p.x > -6 || p.z < 30 || p.z > 50) return;
      const d = Math.hypot(p.x + 23.6, p.z - 40), want = d > 10.5 ? 1 : 0;
      k += (want - k) * Math.min(1, dt * (want ? 0.6 : 7));
      const t = G.time.now % 7.3, v = k * (t > 7.05 ? 0 : 1) * 1.6;                 // it blinks
      if (Math.abs(v - shown) > 0.02) { shown = v; core.setIndicator(ctx.eye, RED, v); }
    });
  }

  // ---- what cannot be seen is not drawn ------------------------------------------------------------------------
  // Inside the tunnels (the stair shafts excepted) there is no line of sight to the surface, yet every building in the
  // view direction would still be submitted. Meshes wholly above the pavement go onto no camera layer until the
  // camera is back in a shaft; `visible` stays the kit's own business.
  let above = null, hidden = false; const shafts = new Set(['ug.u1', 'ug.u2', 'ug.u3']);
  const collect = () => {
    above = [];
    for (const m of core.root.children) {
      if (!m.isMesh) continue;
      if (m.isInstancedMesh ? !m.boundingBox : !m.geometry.boundingBox) (m.isInstancedMesh ? m : m.geometry).computeBoundingBox();
      if (m.name !== 'kit:indicators' && (m.isInstancedMesh ? m : m.geometry).boundingBox.min.y + m.position.y > -0.75) above.push([m, m.layers.mask]);
    }
  };
  kit.onUpdate(() => {
    const cam = G.camera.position, z = cam.y < -1.6 ? G.world.zoneAt(cam) : null, hide = !!z && z.name.startsWith('ug.') && !shafts.has(z.name);
    if (hide === hidden) return;
    if (!above) collect();
    hidden = hide; for (const [m, mask] of above) m.layers.mask = hide ? 0 : mask;
  });
  void control;
}
