// Breakwater Works: what the yard does for its three side jobs (src/game/missions/side.js). Everything here is
// drawn from flags, so a save, a checkpoint or a replay puts it back by itself:
//   terminal.side.pumps   the pumps are running (sound)          story.hightide.lit   Nell has come down to the quay
//   story.shares.weighed  three crates stand on the store scale  story.shares.done    and have gone up to the loft
//   story.lights.called   the fleet comes in from the breakwater
import { seenFromAfar, PAL, NAV_RED, NAV_GREEN, RIDING, face, facePoly, lens } from './parts.js';
import { CRANE } from './crane.js';
import { PUMP } from './pumphouse.js';

const WATER = -1.4, DEG = Math.PI / 180;
export const NELL = { pos: [62.6, 0.15, 101.9], yawDeg: 170 };

// ---- rules on the consoles ---------------------------------------------------------------------------------------
/** Which job and which of its steps a console answers to, and what it says before that. */
const RULES = {
  'side.pumps': { job: 'hightide', step: 'pumps', call: 'Call the harbour watch at the gate first', wait: 'Clear the crane first' },
  'side.scale': { job: 'shares', step: 'split', call: 'Knock on the net loft first', wait: 'Put the stores on the scale first' },
  'side.dish': { job: 'lights', step: 'dish', call: 'Answer the harbour office radio first', wait: 'Clear the pier head first' },
};
function lockConsoles(G) {
  for (const [id, r] of Object.entries(RULES)) {
    const h = G.interact?.get('terminal:' + id); if (!h) continue;
    h.locked = () => {
      if (G.flags.get('terminal.' + id) || !G.missions) return '';
      const a = G.missions.active;
      if (a?.id === r.job) return a.stepId === r.step ? '' : r.wait;
      return G.missions.state?.(r.job) === 'available' ? r.call : 'WARDEN lockout';
    };
  }
}

// ---- Nell --------------------------------------------------------------------------------------------------------
/** Nell in her oilskin on the edge of the quay, one hand on the rope, looking at the water. Local frame: facing -Z. */
function drawNell(kit) {
  const c = kit.core, F = kit.F, cloth = (color) => c.mat({ name: 'fabric', color });
  const oil = cloth('#c08a1a'), oilD = cloth('#94690f'), dark = cloth('#262b31'), skin = cloth('#a87458'), hair = cloth('#a9a59b'), boot = cloth('#17181a'), wool = cloth('#7a2a22');
  for (const s of [-1, 1]) {
    c.cyl(dark, [s * 0.1, 0.36, 0.01], [s * 0.09, 0.86, 0], 0.075, 0.09, { segs: 8 });
    c.cyl(boot, [s * 0.105, 0.05, 0.01], [s * 0.1, 0.4, 0.01], 0.07, 0.085, { segs: 8 }); c.box(boot, s * 0.105, 0.045, -0.05, 0.11, 0.09, 0.28, 0, F.ALL);
  }
  c.cyl(oil, [0, 0.66, 0.01], [0, 1.08, 0.01], 0.235, 0.185, { segs: 12, caps: 0 }); c.cyl(oil, [0, 1.08, 0.01], [0, 1.38, 0], 0.185, 0.205, { segs: 12 }); c.cyl(oil, [0, 1.38, 0], [0, 1.47, 0], 0.205, 0.09, { segs: 12 });
  c.cyl(oilD, [0, 0.66, 0.01], [0, 0.69, 0.01], 0.24, 0.236, { segs: 12, caps: 0 }); c.box(oilD, 0, 1.03, -0.2, 0.035, 0.66, 0.02, 0, F.ALL);
  c.cyl(wool, [0, 1.44, 0], [0, 1.52, 0], 0.085, 0.075, { segs: 10 });                                                     // scarf
  // arms: left on her hip, right hand holding a flask
  c.cyl(oil, [-0.2, 1.38, 0], [-0.35, 1.16, 0.04], 0.066, 0.056, { segs: 8 }); c.cyl(oil, [-0.35, 1.16, 0.04], [-0.2, 1.0, -0.06], 0.056, 0.046, { segs: 8 }); c.box(skin, -0.19, 0.98, -0.07, 0.07, 0.07, 0.07, 0, F.ALL);
  c.cyl(oil, [0.2, 1.38, 0], [0.29, 1.12, -0.04], 0.066, 0.056, { segs: 8 }); c.cyl(oil, [0.29, 1.12, -0.04], [0.17, 1.17, -0.27], 0.056, 0.046, { segs: 8 }); c.box(skin, 0.165, 1.18, -0.3, 0.07, 0.08, 0.07, 0, F.ALL);
  c.cyl(c.mat(PAL.steel), [0.165, 1.13, -0.32], [0.165, 1.3, -0.32], 0.034, 0.03, { segs: 8 });
  // head, grey hair cut short, a wool cap
  c.cyl(skin, [0, 1.5, 0], [0, 1.6, -0.01], 0.06, 0.092, { segs: 12 }); c.cyl(skin, [0, 1.6, -0.01], [0, 1.7, 0], 0.092, 0.09, { segs: 12 }); c.box(skin, 0, 1.6, -0.108, 0.022, 0.04, 0.03, 0, F.ALL);
  c.cyl(hair, [0, 1.53, 0.035], [0, 1.67, 0.022], 0.085, 0.1, { segs: 10 });
  c.cyl(dark, [0, 1.655, 0], [0, 1.7, 0], 0.108, 0.108, { segs: 12 }); c.cyl(dark, [0, 1.7, 0], [0, 1.77, 0.01], 0.102, 0.05, { segs: 12 });
}
/** Her outline against the lamp in the cab, seen from the gate (north window) and from the quay (south window). */
function drawSilhouette(kit) {
  const [cx, , cz] = CRANE.cab, y = CRANE.cab[1] + 1.09, ink = { name: 'fabric', color: '#0b0907' };
  for (const s of [-1, 1]) {
    const z = cz + s * 1.274, P = (dx, dy) => [cx - 0.18 + dx, y + dy, z];
    facePoly(kit, ink, [P(-0.27, 0), P(0.27, 0), P(0.25, 0.2), P(0.1, 0.3), P(-0.1, 0.3), P(-0.25, 0.2)], [0, 0, s]);
    facePoly(kit, ink, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return P(Math.cos(a) * 0.115, 0.42 + Math.sin(a) * 0.145); }), [0, 0, s]);
  }
}

// ---- the fleet ---------------------------------------------------------------------------------------------------
/** Dial needle: 0 kg is 135 degrees left of the top; the three crates weigh 150 kg. */
const NEEDLE = { rest: 135 * DEG, loaded: 54 * DEG };
/** Wedge bow with a raked stem, from the front of the hull box at z = zf. */
function bow(kit, m, zf) {
  const sb = [0, -0.2, zf - 1.3], st = [0, 1.95, zf - 2.6];
  for (const s of [-1.55, 1.55]) face(kit, m, [[s, -0.2, zf], sb, st, [s, 1.3, zf]], [s, 0, -0.6], { double: true });
  facePoly(kit, m, [[-1.55, 1.3, zf], st, [1.55, 1.3, zf]], [0, 1, 0]);
}
/** One fishing boat at a distance: a dark hull, a lit wheelhouse, a masthead light and both side lights. */
function drawBoat(kit, x, z, len, yaw) {
  const c = kit.core, F = kit.F, hull = c.mat({ name: 'metal_painted', color: '#14181b' }), house = c.mat({ name: 'metal_painted', color: '#30363a' });
  kit.at({ pos: [x, WATER, z], rotY: yaw }, () => {                                          // bow towards -Z: they come in facing the light
    c.box(hull, 0, 0.55, 0.6, 3.1, 1.5, len, 0, F.ALL); bow(kit, hull, 0.6 - len / 2);
    c.box(house, 0, 2.15, 0.6, 2.1, 1.7, 2.8, 0, F.ALL); c.cyl(house, [0, 3, 1.2], [0, 5.4, 1.2], 0.07, 0.04, { segs: 5, caps: 2 });
    c.cyl(house, [0, 1.3, len / 2 - 0.6], [0, 3.6, len / 2 - 1.2], 0.09, 0.07, { segs: 5, caps: 2 });
    lens(kit, 'always', 0xffc070, [0, 2.45, -0.82], [1.5, 0.5, 0.03]); for (const s of [-1, 1]) lens(kit, 'always', 0xffc070, [s * 1.06, 2.45, 0.4], [0.03, 0.45, 1.5]);
    lens(kit, 'always', RIDING, [0, 5.5, 1.2], [0.26, 0.26, 0.26]);
    lens(kit, 'always', NAV_RED, [-1.5, 1.75, -1.2], [0.24, 0.24, 0.24]); lens(kit, 'always', NAV_GREEN, [1.5, 1.75, -1.2], [0.24, 0.24, 0.24]);
  });
}
/** Two lines of three boats. Offsets are where each line starts from, far out in the fog. */
const LINES = [
  { boats: [[60, 172, 11, 6], [88, 180, 13, 0], [116, 170, 10, -8]], out: 70, time: 22, delay: 0.5 },
  { boats: [[40, 200, 12, 10], [76, 206, 10, 3], [128, 198, 12, -10]], out: 90, time: 26, delay: 3 },
];

/**
 * Build everything the side jobs need from the sector.
 * @param {object} o { scale: [x, y, z] floor point of the store scale }
 */
export function buildJobs(kit, G, o) {
  const [sx, sy, sz] = o.scale, core = kit.core;
  // Nell, in the cab and on the quay
  const inside = kit.dynamic(() => drawSilhouette(kit)), nell = kit.dynamic(() => drawNell(kit));
  inside.name = 'waterfront.nell.cab'; nell.name = 'waterfront.nell'; nell.visible = false;
  nell.position.set(...NELL.pos); nell.rotation.y = NELL.yawDeg * DEG;
  seenFromAfar(inside);                                                    // the lit cab with somebody in it is read from the gate
  nell.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  kit.anchor('waterfront.nell', NELL.pos, 180);
  // the crates on the plate, and the needle that answers them
  const crates = kit.dynamic(() => { const wood = core.mat('wood_crate'); core.box(wood, sx - 0.33, sy + 0.38, sz - 0.24, 0.56, 0.56, 0.56, 0.1, kit.F.ALL); core.box(wood, sx + 0.33, sy + 0.38, sz - 0.18, 0.56, 0.56, 0.56, -0.14, kit.F.ALL); core.box(wood, sx, sy + 0.94, sz - 0.2, 0.56, 0.56, 0.56, 0.4, kit.F.ALL); });
  crates.name = 'waterfront.scale.crates'; crates.visible = false;
  const needle = kit.dynamic(() => kit._strut(kit.mat(PAL.red), [0, 0, 0], [0, 0.25, 0], 0.022, 0.012, false));
  needle.position.set(sx, sy + 1.72, sz - 0.77); needle.name = 'waterfront.scale.needle';
  let needleAt = NEEDLE.rest;
  // the fleet
  const lines = LINES.map((l, i) => { const g = kit.dynamic(() => { for (const b of l.boats) drawBoat(kit, ...b); }); g.name = 'waterfront.fleet.' + i; g.visible = false; g.position.z = l.out; return { ...l, g, t: 0 }; });

  let ready = false, t = 0, called = null, pumps = null;
  kit.onUpdate((dt, g2) => {
    const f = (g2 || G).flags; t += dt;
    if (!ready) {
      ready = true; lockConsoles(G);
      const amb = G.audio?.ambience;
      if (amb?.addEmitter) pumps = PUMP.pumps.map((x) => amb.addEmitter({ pos: { x, y: 1.2, z: PUMP.pz }, kind: 'pump', radius: 30, volume: 0.9 }));
    }
    if (pumps) { const on = !!f.get('terminal.side.pumps'); for (const p of pumps) p.enabled = on; }
    const down = !!f.get('story.hightide.lit');
    inside.visible = !down; nell.visible = down;
    if (down) { nell.position.y = NELL.pos[1] + Math.sin(t * 1.4) * 0.003; nell.rotation.y = NELL.yawDeg * DEG + Math.sin(t * 0.31) * 0.1; }
    const on = !!f.get('story.shares.weighed') && !f.get('story.shares.done');
    crates.visible = on;
    const want = on ? NEEDLE.loaded : NEEDLE.rest; needleAt += (want - needleAt) * Math.min(1, dt * 3); needle.rotation.z = needleAt + (Math.abs(want - needleAt) > 0.05 ? Math.sin(t * 17) * 0.05 : 0);
    // the fleet: glides in after the call; a loaded save finds it already there
    const c = !!f.get('story.lights.called');
    if (c !== called) { const live = called !== null && c && G.missions?.active?.id === 'lights'; for (const l of lines) l.t = c && !live ? l.time + l.delay : 0; called = c; }
    for (const l of lines) {
      if (c) l.t += dt;
      const k = Math.min(1, Math.max(0, (l.t - l.delay) / l.time)), e = 1 - (1 - k) * (1 - k);
      l.g.visible = c && l.t > l.delay; l.g.position.z = l.out * (1 - e); l.g.position.y = Math.sin(t * 0.8 + l.delay) * 0.07;
    }
  });
  return { nell };
}
