// The night crew of Pier 9: Foreman Hale, Priya, Otto and Beck. They wait in the crew room, and when the yard is
// clear they come out of the break room, through Bay Two and the gate, and away north. These figures stand in until
// the life stream draws G.world.civilians itself (then nothing here is shown).
import * as THREE from 'three';

const CLOTH = (color) => ({ name: 'fabric', color });
const THIGH = 0.44, SHIN = 0.44, HIP = 0.9;

/** Torso, head, hard hat and arms, with the hip at the origin. arms: 'rest' | 'lap' | 'run'. */
function upper(c, F, s, arms) {
  const vest = c.mat(CLOTH(s.vest)), cloth = c.mat(CLOTH(s.cloth || '#2c3540')), skin = c.mat(CLOTH(s.skin || '#8a6248')), hat = c.mat(CLOTH(s.hat || '#d6b21a')), band = c.mat(CLOTH('#e4e8e2')), hair = c.mat(CLOTH(s.hair || '#1f1814'));
  c.cyl(cloth, [0, -0.04, 0], [0, 0.1, 0], 0.15, 0.158, { segs: 10 });
  c.cyl(vest, [0, 0.06, 0], [0, 0.36, 0], 0.168, 0.185, { segs: 12 }); c.cyl(vest, [0, 0.36, 0], [0, 0.5, 0], 0.185, 0.15, { segs: 12 }); c.cyl(cloth, [0, 0.49, 0], [0, 0.55, 0], 0.15, 0.07, { segs: 12 });
  c.cyl(band, [0, 0.17, 0], [0, 0.215, 0], 0.181, 0.184, { segs: 12, caps: 0 }); c.cyl(band, [0, 0.3, 0], [0, 0.345, 0], 0.188, 0.19, { segs: 12, caps: 0 });
  for (const k of [-1, 1]) c.box(band, k * 0.09, 0.42, -0.165, 0.035, 0.18, 0.03, 0, F.ALL);
  // head
  c.cyl(skin, [0, 0.52, 0], [0, 0.61, -0.005], 0.052, 0.05, { segs: 8, caps: 0 });
  c.cyl(skin, [0, 0.59, -0.01], [0, 0.67, -0.012], 0.062, 0.092, { segs: 12 }); c.cyl(skin, [0, 0.67, -0.012], [0, 0.78, 0], 0.092, 0.09, { segs: 12 }); c.box(skin, 0, 0.68, -0.108, 0.024, 0.04, 0.03, 0, F.ALL);
  c.cyl(hair, [0, 0.62, 0.03], [0, 0.76, 0.02], 0.084, 0.098, { segs: 10 });
  if (s.hat) { c.cyl(hat, [0, 0.755, 0], [0, 0.772, 0], 0.142, 0.132, { segs: 14 }); c.cyl(hat, [0, 0.772, 0], [0, 0.84, 0], 0.118, 0.098, { segs: 14 }); c.cyl(hat, [0, 0.84, 0], [0, 0.872, 0], 0.098, 0.04, { segs: 14 }); c.box(hat, 0, 0.762, -0.135, 0.17, 0.014, 0.08, 0, F.ALL); }
  else c.cyl(hair, [0, 0.755, 0.004], [0, 0.82, 0.01], 0.1, 0.06, { segs: 12 });
  // arms
  for (const k of [-1, 1]) {
    const sh = [k * 0.2, 0.46, 0], el = arms === 'run' ? [k * 0.25, 0.2, 0.07 * -k] : arms === 'lap' ? [k * 0.25, 0.19, -0.04] : [k * 0.255, 0.19, 0.02];
    const ha = arms === 'run' ? [k * 0.2, 0.24, -0.2 - 0.05 * k] : arms === 'lap' ? [k * 0.09, 0.1, -0.27] : [k * 0.25, -0.06, -0.05];
    c.cyl(cloth, sh, el, 0.058, 0.048, { segs: 8 }); c.cyl(cloth, el, ha, 0.047, 0.036, { segs: 8 }); c.box(skin, ha[0], ha[1] - 0.03, ha[2], 0.06, 0.09, 0.07, 0, F.ALL);
  }
}
/** A leg from the hip, a knee at `kn`, an ankle at `an` (all relative to the hip). */
function leg(c, F, s, x, kn, an) {
  const cloth = c.mat(CLOTH(s.trousers || '#28303a')), boot = c.mat(CLOTH('#15161a'));
  c.cyl(cloth, [x, 0, 0], [x, kn[0], kn[1]], 0.084, 0.064, { segs: 8 }); c.cyl(cloth, [x, kn[0], kn[1]], [x, an[0], an[1]], 0.063, 0.052, { segs: 8 });
  c.box(boot, x, an[0] - 0.015, an[1] - 0.045, 0.1, 0.1, 0.26, 0, F.ALL);
}
const V3 = (p) => new THREE.Vector3(...p);
const part = (kit, fn) => { const g = kit.dynamic(() => fn(kit.core, kit.F)); g.removeFromParent(); return g; };

/** One merged figure in a fixed pose. */
function posed(kit, s) {
  const sit = s.pose === 'sit', hip = sit ? 0.5 : HIP;
  const g = part(kit, (c, F) => c.at({ pos: [0, hip, 0] }, () => {
    upper(c, F, s, sit ? 'lap' : 'rest');
    for (const k of [-1, 1]) sit ? leg(c, F, s, k * 0.1, [0.0, -0.42], [-0.43, -0.46 + 0.04 * k]) : leg(c, F, s, k * 0.095, [-0.43, -0.01], [-0.84, 0.01]);
  }));
  const root = new THREE.Group(); root.add(g); root.position.set(...s.pos); root.rotation.y = s.yawDeg * Math.PI / 180; root.userData.sway = g;
  return root;
}
/** An articulated figure that runs: a rocking upper body, thighs and shins on their joints. */
function runner(kit, s) {
  const root = new THREE.Group(), body = new THREE.Group(); body.position.y = HIP; root.add(body); body.add(part(kit, (c, F) => upper(c, F, s, 'run')));
  const legs = [-1, 1].map((k) => {
    const th = new THREE.Group(), sh = new THREE.Group(); th.position.x = k * 0.095; sh.position.y = -THIGH; th.add(sh); body.add(th);
    th.add(part(kit, (c) => c.cyl(c.mat(CLOTH(s.trousers || '#28303a')), [0, 0.03, 0], [0, -THIGH, 0], 0.086, 0.064, { segs: 8 })));
    sh.add(part(kit, (c, F) => { c.cyl(c.mat(CLOTH(s.trousers || '#28303a')), [0, 0.02, 0], [0, -SHIN + 0.05, 0], 0.064, 0.05, { segs: 8 }); c.box(c.mat(CLOTH('#15161a')), 0, -SHIN + 0.03, -0.045, 0.1, 0.1, 0.26, 0, F.ALL); }));
    return { th, sh };
  });
  return { root, body, legs, i: 1, x: 0, z: 0, done: false };
}

/**
 * @param {object} o { crew: [{ id, name, pos, yawDeg, pose, vest, hat, skin }], from: [x,y,z] where they come out,
 *   to: [[x,y,z], ...] the places they run to in order (the last one, in Old Town, may be missing), doors: [ids to open for them] }
 */
export function buildCrew(kit, o) {
  for (const c of o.crew) kit.civilian({ id: c.id, pos: c.pos, yawDeg: c.yawDeg, pose: c.pose, name: c.name });
  const home = new THREE.Group(), away = new THREE.Group(); home.name = 'warehouse:crew'; away.name = 'warehouse:crew.run'; away.visible = false;
  const figures = o.crew.map((s) => { const f = posed(kit, s); home.add(f); return f; });
  const runners = o.crew.map((s) => { const r = runner(kit, s); away.add(r.root); return r; });
  for (const g of [home, away]) { g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); kit.core.dynamic.add(g); }
  const mid = V3(o.crew[0].pos);
  const flag = 'civ.' + o.crew[0].id, V = V3;
  let out = null, wait = -1, tries = 0, path = null, t = 0;

  /** The route on the navigation grid, or null while a door on it is still shut (the grid notices within two seconds). */
  const plan = (g) => {
    const pts = [V(o.from)];
    for (const to of o.to) { const leg = g.nav?.findPath(pts[pts.length - 1], V(to), { snap: 3 }); if (!leg) return to === o.to[o.to.length - 1] ? pts : null; pts.push(...leg.slice(1)); }
    return pts;
  };
  const stop = () => { away.visible = false; path = null; wait = -1; };

  kit.onUpdate((dt, g) => {
    const life = !!g.life?.people, gone = !!g.flags.get(flag), show = !life && !gone; t += dt;
    const seen = show && (!g.player || (g.player.pos.y < 7.5 && g.player.pos.distanceToSquared(mid) < 28 * 28));        // four draw calls behind the walls of the crew room
    if (home.visible !== seen) home.visible = seen;
    if (seen) figures.forEach((f, i) => { f.userData.sway.rotation.y = Math.sin(t * 0.5 + i * 2.1) * 0.12; f.userData.sway.scale.y = 1 + Math.sin(t * 1.7 + i) * 0.004; });
    // They run when the flag is set in play, not when a save already has it. A reboot puts them back.
    if (gone !== out) {
      const play = out === false && gone && !life && g.missions?.active && g.state?.mode === 'play' && !g.checkpoints?.rebooting;
      out = gone; stop();
      if (play) { wait = 2.6; tries = 14; for (const id of o.doors || []) g.world.door(id)?.open(); }
    }
    if (wait > 0 && (wait -= dt) <= 0) {
      path = plan(g); if (!path && --tries > 0) wait = 0.6;
      if (path) { away.visible = true; runners.forEach((r, i) => { r.i = 1; r.done = false; r.delay = i * 0.75; r.root.visible = false; r.root.position.copy(path[0]); r.side = (i % 2 ? 0.45 : -0.45); r.speed = 4.7 - i * 0.12; r.ph = i * 1.3; }); }
    }
    if (!path) return;
    let left = 0;
    for (const r of runners) {
      if (r.done) continue; left++;
      if ((r.delay -= dt) > 0) continue;
      const p = r.root.position, w = path[r.i]; r.root.visible = true;
      const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz), mv = Math.min(d, r.speed * dt);
      if (d > 1e-4) { p.x += (dx / d) * mv; p.z += (dz / d) * mv; p.y += (w.y - p.y) * Math.min(1, mv / d); }
      if (d < 0.35 && ++r.i >= path.length) { r.done = true; r.root.visible = false; continue; }
      const yaw = Math.atan2(-dx, -dz); let e = yaw - r.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); r.root.rotation.y += e * Math.min(1, dt * 9);
      r.ph += dt * 9.4;
      const a = Math.sin(r.ph); r.body.position.y = HIP - 0.03 + Math.abs(Math.cos(r.ph)) * 0.045; r.body.position.x = r.side; r.body.rotation.x = -0.14; r.body.rotation.y = a * 0.09;
      r.legs.forEach((l, k) => { const q = k ? -a : a, c = Math.cos(r.ph + (k ? Math.PI : 0)); l.th.rotation.x = 0.14 + q * 0.75; l.sh.rotation.x = -(0.25 + Math.max(0, c) * 1.15); });
    }
    if (!left) stop();
  });
  return { home, away };
}
