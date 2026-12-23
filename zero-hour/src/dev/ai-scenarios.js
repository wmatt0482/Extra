// Dev only (?aitest=1): deterministic combat-AI scenarios for the arena, driven by G.advance and the scripted
// target from ai-fakeplayer.js. tools/ai-test.cjs runs them headless and prints the assertions.
//   G.aiTest.list            scenario names
//   G.aiTest.run(name)       -> { name, pass, checks: [{ label, ok, known, detail }], notes, inv, seconds }
//   G.aiTest.runAll()        -> [results]
// Every scenario also checks the standing invariants on each step: ground units stay on the nav grid, nobody
// is stuck for more than 3 s while trying to move, no NaN positions, drones never inside geometry.
import * as THREE from 'three';

const _v = new THREE.Vector3();
const EVENTS = ['enemy:spawn', 'enemy:alert', 'enemy:lost', 'enemy:fire', 'enemy:servo', 'enemy:damaged', 'enemy:destroyed', 'enemy:shield',
  'enemy:windup', 'enemy:leap', 'enemy:calm', 'enemy:stunned', 'enemy:hacked', 'combat:state', 'player:damage'];
const f1 = (n) => Math.round(n * 10) / 10, f2 = (n) => Math.round(n * 100) / 100;

/** @param {object} G game context */
export function install(G) {
  const E = G.enemies, A = E._, fake = G.aiDev.fake, bus = G.bus;
  const evLog = [], ev = {};
  for (const type of EVENTS) bus.on(type, (p) => { ev[type] = (ev[type] || 0) + 1; evLog.push({ t: G.time.now, type, id: p.enemy?.id, kind: p.kind, state: p.state, up: p.up, dur: p.duration }); });
  let steps = 0; bus.on('enemy:step', () => { steps++; });
  const count = (type, pred) => { let n = 0; for (const e of evLog) if (e.type === type && (!pred || pred(e))) n++; return n; };
  const dist2 = (a, x, z) => Math.hypot(a.x - x, a.z - z);

  const viewer = G.camera.position.clone();

  function harness() {
    const checks = [], notes = [], track = new Map();
    const inv = { offNav: 0, maxOff: 0, stuck: 0, stuckWho: '', nan: 0, inSolid: 0, samples: 0 };
    const h = {
      checks, notes, inv, ev, evLog,
      /** Fresh arena: no machines, target reset and placed, random stream reseeded. */
      setup(o = {}) {
        E.clear(); E.reseed((o.seed ?? 20260) + (G.aiTest?.seed | 0) * 7919); E.difficulty = o.difficulty || 'standard';
        fake.reset(); fake.teleport(...(o.player || [0, 0, 30])); Object.assign(fake, o.fake || {});
        E._.viewer = o.viewer ? viewer.set(...o.viewer) : null;              // level-of-detail reference instead of the camera
        G.aiDev.setDoor?.(false);
        for (const k in ev) delete ev[k]; evLog.length = 0; track.clear();
        G.advance(1 / 60);
      },
      spawn(type, pos, opts) { const e = E.spawn(type, pos, opts); track.set(e, { seq: [e.state], subs: new Set(), refX: e.pos.x, refZ: e.pos.z, refT: G.time.now }); return e; },
      /** Step the simulation for `seconds` (or until onTick returns true). Returns the time that passed. */
      run(seconds, onTick) {
        const n = Math.round(seconds * 60);
        for (let i = 1; i <= n; i++) {
          G.advance(1 / 60);
          for (const [e, tr] of track) { if (tr.seq[tr.seq.length - 1] !== e.state) tr.seq.push(e.state); if (e.sub) tr.subs.add(e.sub); }
          if (i % 6 === 0) invariants();
          if (onTick && onTick(i / 60)) return i / 60;
        }
        return seconds;
      },
      /** Run until pred() is true; returns the seconds it took, or -1 after `max`. */
      until(pred, max, onTick) { let hit = false; const t = h.run(max, (s) => { if (onTick) onTick(s); return (hit = !!pred()); }); return hit ? t : -1; },
      check(label, ok, detail) { checks.push({ label, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); return !!ok; },
      /** A check that is reported but does not fail the run (something outside the AI's files). */
      known(label, ok, detail) { checks.push({ label, ok: !!ok, known: true, detail: detail === undefined ? '' : String(detail) }); },
      note(s) { notes.push(s); },
      seq: (e) => track.get(e).seq.join('>'),
      subs: (e) => [...track.get(e).subs],
      /** The standing invariants, as checks. */
      invariantChecks() {
        h.check('ground units never left the nav grid', inv.offNav === 0, `${inv.offNav} off-grid samples of ${inv.samples}, worst ${f2(inv.maxOff)} m ${inv.offWho || ''}`);
        h.check('nobody stuck for more than 3 s', inv.stuck <= 3, `longest stall ${f1(inv.stuck)} s ${inv.stuckWho}`);
        h.check('no NaN positions, no drone inside geometry', inv.nan === 0 && inv.inSolid === 0, `nan ${inv.nan}, inside ${inv.inSolid}`);
      },
    };
    function invariants() {
      const grid = G.nav.grid, now = G.time.now;
      for (const [e, tr] of track) {
        if (!e.alive) continue;
        inv.samples++;
        if (!Number.isFinite(e.pos.x + e.pos.y + e.pos.z + e.yaw)) { inv.nan++; continue; }
        const cfg = e.cfg;
        if (cfg.fly) { if (G.physics.overlapSphere(e.pos, 0.2)) inv.inSolid++; }
        else if (!cfg.fixed) {
          // the nearest walkable cell (found independently of the unit's own bookkeeping) must be the one it stands in
          const n = grid.nearest(e.pos.x, e.leaping ? e.leapTo.y : e.pos.y, e.pos.z, 0.8, 0);
          let off = n < 0 ? 9 : Math.max(Math.abs(grid.x(n) - e.pos.x), Math.abs(grid.z(n) - e.pos.z));
          if (off > 0.26 && e.node >= 0 && Math.abs(grid.y(e.node) - e.pos.y) < 0.9) off = Math.min(off, Math.max(Math.abs(grid.x(e.node) - e.pos.x), Math.abs(grid.z(e.node) - e.pos.z)));   // stair treads: the cell below can be nearer in 3D
          if (off > 0.26) { inv.offNav++; if (off > inv.maxOff) { inv.maxOff = off; inv.offWho = `${e.id} ${e.state}/${e.sub}${e.leaping ? ' leaping' : ''} at ${f2(e.pos.x)},${f2(e.pos.y)},${f2(e.pos.z)} node ${e.node >= 0 ? f2(grid.x(e.node)) + ',' + f2(grid.y(e.node)) + ',' + f2(grid.z(e.node)) : 'none'}`; } }
        }
        // stuck: wants to move, has not covered 0.4 m in a while
        const wants = !cfg.fixed && e.hasGoal && e.moveSpeed > 0.05 && e.stunT <= 0 && !e.leaping && (cfg.fly ? e.pos.distanceTo(e.goal) > 1.5 : dist2(e.pos, e.goal.x, e.goal.z) > 0.9) && !(e.unreachable && !e.path);
        if (!wants || dist2(e.pos, tr.refX, tr.refZ) > 0.4) { tr.refX = e.pos.x; tr.refZ = e.pos.z; tr.refT = now; }
        else if (now - tr.refT > inv.stuck) { inv.stuck = now - tr.refT; inv.stuckWho = `(${e.id} ${e.state}/${e.sub} at ${f1(e.pos.x)},${f1(e.pos.y)},${f1(e.pos.z)} -> ${f1(e.goal.x)},${f1(e.goal.z)}; path ${e.path ? e.path.length + '@' + e.pathI : 'none'}${e.unreachable ? ' unreachable' : ''}${e.pathPending ? ' pending' : ''}${e.atk ? ' ' + e.atk : ''} speed ${f1(e.speed)}/${f1(e.moveSpeed)})`; }
      }
    }
    return h;
  }

  const S = {};

  // 1. A patrol that never sees the player stays calm.
  S.calm_patrol = (h) => {
    h.setup({ player: [0, 0, 30], viewer: [0, 2, -10] });                     // watched from the middle, so footsteps are in earshot
    const tr = h.spawn('trooper', [-12, 0, -28], { group: 'p', patrol: [[-12, 0, -28], [12, 0, -28], [12, 0, -38], [-12, 0, -38]] });
    const ho = h.spawn('hound', [-38, 0, -38], { group: 'p', patrol: [[-38, 0, -38], [-38, 0, -20], [-14, 0, -20], [-14, 0, -38]] });
    const dr = h.spawn('drone', [32, 0, -38], { group: 'p', patrol: [[32, 0, -38], [40, 0, -20], [32, 0, -12]] });
    const tu = h.spawn('turret', [0, 0, -42], { group: 'p', yaw: Math.PI });
    const ae = h.spawn('aegis', [-25, 0, -40], { group: 'p', yaw: Math.PI });
    const all = [tr, ho, dr, tu, ae], visits = new Map(all.map((e) => [e, new Set()]));
    let maxAware = 0, yawMin = 9, yawMax = -9;
    h.run(60, () => {
      for (const e of all) { if (e.aware > maxAware) maxAware = e.aware; if (e.patrol.length && e.wait > 0) visits.get(e).add(e.patrolI); }
      yawMin = Math.min(yawMin, tu.aimYaw); yawMax = Math.max(yawMax, tu.aimYaw);
    });
    h.check('every unit stayed in idle / patrol for 60 s', all.every((e) => /^(idle|patrol)(>(idle|patrol))*$/.test(h.seq(e))), all.map((e) => `${e.type}:${h.seq(e)}`).join(' '));
    h.check('detection meters stayed at zero', maxAware === 0, `max ${f2(maxAware)}`);
    h.check('no alert, no shots, combat state stayed calm', !ev['enemy:alert'] && !ev['enemy:fire'] && !ev['combat:state'] && E.combatState === 'calm', `alerts ${ev['enemy:alert'] || 0}, fire ${ev['enemy:fire'] || 0}`);
    h.check('trooper, hound and drone each reached at least 2 patrol points', [tr, ho, dr].every((e) => visits.get(e).size >= 2), [tr, ho, dr].map((e) => `${e.type}:${visits.get(e).size}`).join(' '));
    h.check('turret swept its arc', yawMax - yawMin > 1.5, `swept ${f2(yawMax - yawMin)} rad`);
    h.check('target took no damage', fake.taken === 0);
    h.check('footstep events were emitted for the walkers', steps > 10, `${steps} steps`);
    h.invariantChecks();
  };

  // 2. A noise draws an investigator who gives up after a while.
  S.noise_investigate = (h) => {
    h.setup({ player: [-35, 0, 31], fake: { silent: true } });
    const tr = h.spawn('trooper', [0, 0, -30], { group: 'n', yaw: 0 });
    const ho = h.spawn('hound', [-20, 0, -36], { group: 'm', yaw: 0 });
    h.run(1);
    const noise = new THREE.Vector3(12, 0, -14);
    bus.emit('noise', { pos: noise, radius: 26, kind: 'impact' });
    const t1 = h.until(() => tr.state === 'investigate', 5);
    h.check('trooper turned toward the noise, then went to look', t1 > 0 && h.seq(tr) === 'idle>suspicious>investigate', `after ${f1(t1)} s: ${h.seq(tr)}`);
    const t2 = h.until(() => dist2(tr.pos, noise.x, noise.z) < 2, 20);
    h.check('trooper reached the noise', t2 > 0, `in ${f1(t2)} s`);
    const t3 = h.until(() => tr.state === 'return', 12);
    h.check('trooper looked around and gave up', t3 > 0 && count('enemy:calm') === 1, `after ${f1(t3)} s of looking`);
    const t4 = h.until(() => tr.state === 'idle' && dist2(tr.pos, 0, -30) < 1.5, 30);
    h.check('trooper walked back to its post', t4 > 0, `in ${f1(t4)} s; ${h.seq(tr)}`);
    h.check('never raised an alert', !ev['enemy:alert'] && !ev['enemy:fire']);
    h.check('the hound out of earshot stayed idle', h.seq(ho) === 'idle', h.seq(ho));
    h.run(3);
    const cs = evLog.filter((e) => e.type === 'combat:state').map((e) => e.state).join('>');
    h.check('combat state went tension, then calm', cs === 'tension>calm', cs);
    h.invariantChecks();
  };

  // 3. A trooper that sees the player alerts its squad, takes cover and trades fire.
  S.squad_fight = (h) => {
    h.setup({ player: [-0.5, 0, 9], fake: { invulnerable: true } });
    const a = h.spawn('trooper', [0, 0, -20], { group: 'alpha', yaw: Math.PI });
    const b = h.spawn('trooper', [-14, 0, -27], { group: 'alpha', yaw: Math.PI / 2 });
    const c = h.spawn('trooper', [14, 0, -27], { group: 'alpha', yaw: -Math.PI / 2 });
    const sq = [a, b, c];
    const t1 = h.until(() => a.state === 'alert' || a.state === 'combat', 8);
    h.check('trooper A noticed, then identified the player at 29 m', t1 > 0.8 && /suspicious/.test(h.seq(a)), `detected after ${f1(t1)} s: ${h.seq(a)}`);
    h.check('B and C were looking away and had not seen anything', b.aware < 0.35 && c.aware < 0.35 && b.state === 'idle', `aware ${f2(b.aware)} ${f2(c.aware)}`);
    const t2 = h.until(() => b.state === 'combat' && c.state === 'combat', 4);
    h.check('squad alert: B and C joined the fight', t2 > 0, `${f1(t2)} s after A`);
    h.check("'enemy:alert' emitted for all three", count('enemy:alert') === 3, count('enemy:alert'));
    fake.walk([[-6, 0, 9], [6, 0, 9]], 4.6, true);
    const roles = new Set(); let shootT = 0, dealt = 0, firingMax = 0;
    h.run(40, (t) => {
      for (const e of sq) if (e.alive && e.role) roles.add(e.role);
      firingMax = Math.max(firingMax, A.squads.firing);
      if (t - shootT >= 1.5) { shootT = t; const r = fake.shoot(14); if (r) dealt += r.dealt; }
    });
    const covered = sq.filter((e) => h.subs(e).includes('cover')).length, fires = count('enemy:fire'), winds = count('enemy:windup');
    h.check('at least two troopers took cover', covered >= 2, sq.map((e) => `${e.id}:${h.subs(e).join('/')}`).join(' '));
    h.check('troopers peeked or pushed out to fire', sq.some((e) => h.subs(e).includes('peek')), '');
    h.check('squad roles were dealt (push / flank / suppress)', roles.size >= 2, [...roles].join(','));
    h.check('they traded fire: bolts fired, target hit, troopers hit', fires >= 12 && fake.hits > 0 && dealt > 0, `${fires} bolts, ${fake.hits} hits on target (${f1(fake.taken)} dmg), ${f1(dealt)} dmg to troopers`);
    h.check('aim is never perfect: hit rate against a strafing target under 60%', fake.hits / fires < 0.6, `${Math.round((100 * fake.hits) / fires)}%`);
    h.check('every burst had a wind-up', winds * 3 >= fires && winds > 0, `${winds} wind-ups for ${fires} bolts`);
    let minTele = 9; const pending = {};
    for (const e of evLog) { if (e.type === 'enemy:windup') pending[e.id] = e.t; else if (e.type === 'enemy:fire' && pending[e.id] != null) { minTele = Math.min(minTele, e.t - pending[e.id]); pending[e.id] = null; } }
    h.check('shortest telegraph before a shot is at least 0.4 s', minTele >= 0.4, `${f2(minTele)} s`);
    h.check('attack tokens: never more than 3 units firing at once on standard', firingMax <= 3, `max ${firingMax}`);
    h.check("combat state is 'combat'", E.combatState === 'combat');
    h.invariantChecks();
  };

  // 4. A hound closes distance through the doorway, leaps with a telegraph, and can be side-stepped.
  S.hound_doorway = (h) => {
    h.setup({ player: [-1.9, 0, 24], fake: { invulnerable: true } });
    const ho = h.spawn('hound', [-1.9, 0, 0], { group: 'h', alert: true });
    let through = false, wallCross = false, lastZ = ho.pos.z;
    const watch = () => {
      if (Math.abs(ho.pos.z - 14) < 0.45) { if (ho.pos.x > -3 && ho.pos.x < -0.8) through = true; else if (ho.pos.x > -9 && ho.pos.x < 5.2) wallCross = true; }
      lastZ = ho.pos.z;
    };
    const t1 = h.until(() => count('enemy:leap') > 0, 9, watch);
    h.check('hound ran through the 2.2 m doorway', through && !wallCross && lastZ > 14, `at z ${f1(lastZ)}`);
    const wind = evLog.find((e) => e.type === 'enemy:windup' && e.kind === 'leap'), leap = evLog.find((e) => e.type === 'enemy:leap');
    h.check('leap came after a crouch telegraph', t1 > 0 && wind && leap && leap.t - wind.t >= 0.4, wind && leap ? `first leap after ${f1(t1)} s, telegraph ${f2(leap.t - wind.t)} s` : 'no leap');
    h.run(1.5, watch);
    h.check('a target that stands still gets hit', fake.log.some((l) => l.kind === 'melee'), `${fake.hits} hits, ${f1(fake.taken)} dmg`);
    // side-step every telegraph
    fake.reset(); fake.invulnerable = true; let seen = evLog.length, side = 1, attacks0 = count('enemy:leap');
    h.run(30, () => {
      watch();
      for (; seen < evLog.length; seen++) {
        const e = evLog[seen];
        if (e.type !== 'enemy:windup') continue;
        const dx = fake.pos.x - ho.pos.x, dz = fake.pos.z - ho.pos.z, d = Math.hypot(dx, dz) || 1;
        side = fake.pos.x > 12 ? -1 : fake.pos.x < -16 ? 1 : -side;
        const px = (-dz / d) * side, pz = (dx / d) * side;
        fake.walk([[fake.pos.x + px * 5, 0, Math.max(17, Math.min(40, fake.pos.z + pz * 5))]], 4.6);
      }
    });
    const leaps = count('enemy:leap') - attacks0, hits = fake.log.filter((l) => l.kind === 'melee').length;
    h.check('side-stepping on the telegraph dodges most leaps', leaps >= 3 && hits / leaps <= 0.4, `${leaps} leaps, ${hits} hits`);
    h.check('hound never crossed the wall anywhere but the doorway', !wallCross);
    h.invariantChecks();
  };

  // 5. A drone keeps altitude and avoids the tower.
  S.drone_tower = (h) => {
    h.setup({ player: [-35, 0, 31], fake: { silent: true } });
    const dr = h.spawn('drone', [19, 0, 20], { group: 'd', patrol: [[19, 0, 20], [41, 0, 20]] });
    let minGap = 99, altMin = 99, altMax = 0, east = 0, west = 0, leg = 0;
    const towerGap = () => { const dx = Math.max(25 - dr.pos.x, 0, dr.pos.x - 35), dy = Math.max(dr.pos.y - 7, 0), dz = Math.max(15 - dr.pos.z, 0, dr.pos.z - 25); return Math.hypot(dx, dy, dz); };
    const watch = () => {
      minGap = Math.min(minGap, towerGap()); altMin = Math.min(altMin, dr.pos.y); altMax = Math.max(altMax, dr.pos.y);
      if (leg === 0 && dist2(dr.pos, 41, 20) < 1.6) { east++; leg = 1; } else if (leg === 1 && dist2(dr.pos, 19, 20) < 1.6) { west++; leg = 0; }
    };
    h.run(70, watch);
    h.check('drone patrolled to the far side of the tower and back', east >= 1 && west >= 1, `east ${east}, back ${west}`);
    h.check('drone never touched the tower', minGap > 0.3, `closest ${f2(minGap)} m`);
    h.check('drone held its altitude band while patrolling', altMin > 1.8 && altMax < 10.5, `${f1(altMin)} .. ${f1(altMax)} m`);
    // combat: orbit and strafe an exposed target
    fake.reset(); fake.invulnerable = true; fake.teleport(12, 0, 31); fake.walk([[8, 0, 31], [16, 0, 31]], 4.6, true);
    const t1 = h.until(() => dr.state === 'combat', 25, watch);
    h.check('drone spotted the player and engaged', t1 > 0, `after ${f1(t1)} s`);
    let hMin = 99, hMax = 0, dMin = 99, dMax = 0, sweep = 0, lastB = null;
    h.run(6, watch);                                                          // let it close in from wherever it spotted the target
    h.run(30, () => {
      watch();
      if (dr.state !== 'combat') return;
      const rel = dr.pos.y - fake.pos.y, d = dist2(dr.pos, fake.pos.x, fake.pos.z), bearing = Math.atan2(dr.pos.x - fake.pos.x, dr.pos.z - fake.pos.z);
      hMin = Math.min(hMin, rel); hMax = Math.max(hMax, rel); dMin = Math.min(dMin, d); dMax = Math.max(dMax, d);
      if (lastB !== null) sweep += Math.abs(Math.atan2(Math.sin(bearing - lastB), Math.cos(bearing - lastB)));
      lastB = bearing;
    });
    const fires = count('enemy:fire');
    h.check('in combat it stayed 2 to 6 m above the target', hMin > 2 && hMax < 6, `${f1(hMin)} .. ${f1(hMax)} m`);
    h.check('it kept its distance and strafed around the target', dMin > 3.5 && dMax < 20 && sweep > 2.5, `range ${f1(dMin)} .. ${f1(dMax)} m, ${f1(sweep)} rad of orbit`);
    h.check('it fired bursts and missed a strafing target more often than not', fires >= 9 && fake.hits / fires < 0.6, `${fires} bolts, ${fake.hits} hits`);
    h.check('drone never touched the tower in combat either', minGap > 0.3, `closest ${f2(minGap)} m`);
    h.invariantChecks();
  };

  // 6. Nav paths climb stairs; units walk them; a shut door re-routes.
  S.nav_stairs = (h) => {
    h.setup({ player: [40, 0, 40], fake: { silent: true } });
    const nav = G.nav, from = new THREE.Vector3(0, 0, 30);
    const top = (p) => (p ? Math.max(...p.map((w) => w.y)) : -1);
    const p1 = nav.findPath(from, new THREE.Vector3(-27.5, 3, -10.5));
    h.check('path to the 3 m west platform climbs the stairs', p1 && top(p1) > 2.9 && p1.some((w) => w.x > -31.5 && w.x < -28.5 && w.z > -18.2 && w.z < -13.3 && w.y > 0.3), p1 ? `${p1.length} waypoints, ${f1(pathLen(p1))} m, top ${f1(top(p1))}` : 'no path');
    const p2 = nav.findPath(from, new THREE.Vector3(-35, 3.2, 33));
    h.check('path to the annex upper floor climbs its stairwell', p2 && Math.abs(p2[p2.length - 1].y - 3.2) < 0.2, p2 ? `${p2.length} waypoints, ${f1(pathLen(p2))} m` : 'no path');
    const p3 = nav.findPath(from, new THREE.Vector3(30, 3.5, 20));
    h.known("path to the arena tower's upper floor (30, 3.5, 20)", !!p3, p3 ? `${f1(pathLen(p3))} m` : 'unreachable: the 10 x 10 m floor slab in src/dev/arena.js has no opening over the staircase, so the steps end under a 3.2 m ceiling');
    h.check('roof (ladder only) is correctly unreachable on foot', !nav.reachable(from, new THREE.Vector3(30, 6.9, 20)));
    const tr = h.spawn('trooper', [-30, 0, -24], { group: 's1', patrol: [[-27.5, 3, -10.5], [-30, 0, -24]] });
    const ho = h.spawn('hound', [-27, 0, 31], { group: 's2', patrol: [[-35, 3.2, 33], [-27, 0, 31]] });
    const up1 = h.until(() => tr.pos.y > 2.95, 30), upH = h.until(() => ho.pos.y > 3.15, 40);
    h.check('a trooper walked up the west stairs', up1 >= 0, `on top after ${f1(up1)} s`);
    h.check('a hound walked up the annex stairwell to the upper floor', upH >= 0, `on top ${f1(up1 + upH)} s in`);
    const down = h.until(() => tr.pos.y < 0.05 && ho.pos.y < 0.05, 60);
    h.check('both came back down', down >= 0, `after ${f1(down)} s more`);
    // door
    const a = new THREE.Vector3(-27, 0, 31), b = new THREE.Vector3(-35, 0, 30);
    const open = pathLen(nav.findPath(a, b)); G.aiDev.setDoor(true); G.advance(0.1);
    const shut = pathLen(nav.findPath(a, b));
    h.check('shutting the annex door re-routes through the south opening', open > 0 && shut > open + 8, `${f1(open)} m open, ${f1(shut)} m shut`);
    const t2 = h.spawn('trooper', [-24, 0, 31], { group: 's3', patrol: [[-35, 0, 30]] });
    const arr = h.until(() => dist2(t2.pos, -35, 30) < 1, 45);
    h.check('a trooper sent inside with the door shut walked round', arr >= 0, `in ${f1(arr)} s`);
    G.aiDev.setDoor(false); G.advance(0.1);
    h.check('opening the door restores the short path', Math.abs(pathLen(nav.findPath(a, b)) - open) < 0.5);
    h.invariantChecks();
  };
  function pathLen(p) { if (!p) return 0; let d = 0; for (let i = 1; i < p.length; i++) d += p[i].distanceTo(p[i - 1]); return d; }

  // 7. Damage, stun, hack and decrypt.
  S.damage_stun_hack_decrypt = (h) => {
    h.setup({ player: [0, 0, 30] });
    const tr = h.spawn('trooper', [0, 0, -30], { group: 'g', yaw: 0 });
    h.run(0.2);
    const dir = new THREE.Vector3(0, 0, -1);
    const head = E.raycast(new THREE.Vector3(0, tr.cfg.height - 0.15, -25), dir, 50), headMult = head?.mult, headD = head?.distance, headE = head?.enemy;
    const body = E.raycast(new THREE.Vector3(0, 1.0, -25), dir, 50), bodyMult = body?.mult;
    h.check('raycast hits the hitboxes with part multipliers', headE === tr && headD > 4 && headD < 5 && headMult > 1 && bodyMult >= 0.8 && bodyMult <= 1.5, `head x${headMult} at ${f2(headD || 0)} m, body x${bodyMult}`);
    h.check('raycast misses beside the robot and stops short of it', !E.raycast(new THREE.Vector3(2, 1, -25), dir, 50) && !E.raycast(new THREE.Vector3(0, 1, -25), dir, 3));
    h.check('inRadius finds it', E.inRadius(new THREE.Vector3(1, 1, -30), 2).includes(tr) && !E.inRadius(new THREE.Vector3(9, 1, -30), 2).length);
    const r1 = E.damage(tr, 30, { point: new THREE.Vector3(0, 1, -29.6), dir, weapon: 'sidearm' });
    h.check('damage lowers hp and emits enemy:damaged', r1.dealt === 30 && tr.hp === 90 && count('enemy:damaged') === 1, `hp ${tr.hp}/${tr.maxHp}`);
    h.run(1.2);
    h.check('a unit that is shot turns on the shooter', tr.state === 'combat' || tr.state === 'alert', h.seq(tr));
    const r2 = E.damage(tr, 500, { weapon: 'lance' });
    h.check('lethal damage destroys it: event, list, alive()', r2.destroyed && !tr.alive && !E.list.includes(tr) && count('enemy:destroyed') === 1 && E.alive('g') === 0, `state ${tr.state}`);
    // stun
    h.setup({ player: [0, 0, 20], fake: { invulnerable: true } });
    const ho = h.spawn('hound', [0, 0, -15], { group: 'st', alert: true });
    h.run(0.8);
    const moving = ho.speed > 2;
    E.stun(ho, 3); const at = ho.pos.clone(), n0 = evLog.length;
    h.run(2.8);
    h.check('stunned unit freezes for the duration', moving && ho.state === 'stunned' && ho.pos.distanceTo(at) < 0.6 && !evLog.slice(n0).some((e) => e.type === 'enemy:fire' || e.type === 'enemy:leap'), `moved ${f2(ho.pos.distanceTo(at))} m`);
    h.run(1.2);
    h.check('and resumes the fight afterwards', ho.state === 'combat' && ho.pos.distanceTo(at) > 1, `${ho.state}, moved ${f1(ho.pos.distanceTo(at))} m`);
    // hack
    h.setup({ player: [-0.5, 0, 9], fake: { invulnerable: true } });
    const x = h.spawn('trooper', [-6, 0, -18], { group: 'hk', alert: true }), y = h.spawn('trooper', [6, 0, -18], { group: 'hk', alert: true });
    h.run(4);
    const hpY = y.hp, logN = fake.log.length;
    h.check('hack() accepted', E.hack(x, 12) === true && x.friendly && count('enemy:hacked') === 1);
    let xHitPlayer = false, yTargetsX = false;
    h.run(11.5, () => { if (y.alive && y.target === x) yTargetsX = true; });
    for (const l of fake.log.slice(logN)) if (l.id === x.id && l.t > evLog.find((e) => e.type === 'enemy:hacked').t + 1) xHitPlayer = true;
    h.check('hacked trooper fought for the player: its squadmate took damage', !y.alive || y.hp < hpY, y.alive ? `squadmate hp ${f1(hpY)} -> ${f1(y.hp)}` : 'squadmate destroyed');
    h.check('hacked trooper stopped shooting the player', !xHitPlayer);
    h.check('the other machine treats the traitor as a threat', yTargetsX || !y.alive);
    h.check('alive(group) does not change while a unit is hacked', E.alive('hk') === (x.alive ? 1 : 0) + (y.alive ? 1 : 0), E.alive('hk'));
    h.run(1.5);
    h.check('the hack wears off', !x.alive || (!x.friendly && x.target === E.target), x.alive ? `${x.state}` : 'destroyed during the hack');
    // decrypt
    h.setup({ player: [-0.5, 0, 9], fake: { invulnerable: true } });
    const ae = h.spawn('aegis', [0, 0, -24], { group: 'ae', yaw: Math.PI }), t2 = h.spawn('trooper', [20, 0, -40], { group: 'ae2' });
    const rA = E.damage(ae, 40, { point: ae.pos, weapon: 'carbine' });
    h.check('aegis shield soaks damage: hp unchanged, result.shielded', ae.shielded && rA.shielded && rA.dealt === 0 && ae.hp === ae.maxHp, `hp ${ae.hp}`);
    fake.yaw = 0; fake.sync();
    h.check('shieldedTarget() returns the aegis in front of the player', E.shieldedTarget() === ae);
    h.check('decrypt() drops the shield and emits enemy:shield', E.decrypt(ae, 4) === true && !ae.shielded && evLog.some((e) => e.type === 'enemy:shield' && e.up === false));
    h.check('decrypt() refuses machines without a shield', E.decrypt(t2, 4) === false);
    const rB = E.damage(ae, 40, { point: ae.pos, weapon: 'carbine' });
    h.check('with the shield down, damage reaches the hull', rB.dealt === 40 && ae.hp === ae.maxHp - 40, `hp ${ae.hp}/${ae.maxHp}`);
    h.run(4.4);
    h.check('the shield comes back after the decrypt window', ae.shielded && evLog.some((e) => e.type === 'enemy:shield' && e.up === true));
    for (let i = 0; i < 8; i++) E.damage(ae, 20, { point: ae.pos, weapon: 'carbine' });
    h.check('enough fire breaks the shield for a few seconds', !ae.shielded && ae.hp === ae.maxHp - 40, `shield pool ${ae.cfg.shield}`);
    h.run(5.4);
    h.check('and it recharges', ae.shielded);
    E.clear('ae'); const before = count('enemy:destroyed');
    h.check('clear(group) removes silently', !E.list.includes(ae) && E.alive('ae') === 0 && E.alive('ae2') === 1 && count('enemy:destroyed') === before);
    h.invariantChecks();
  };

  // 8. Losing the player: search, give up, go home.
  S.search_give_up = (h) => {
    h.setup({ player: [-0.5, 0, 9] });
    const tr = h.spawn('trooper', [0, 0, -20], { group: 'sg', yaw: Math.PI });
    const t1 = h.until(() => tr.state === 'combat', 10);
    h.check('trooper engaged', t1 > 0, `after ${f1(t1)} s`);
    h.run(2);
    fake.teleport(-35, 0, 31); fake.silent = true; fake.health = 100; fake.alive = true;
    const t2 = h.until(() => tr.state === 'search', 14);
    h.check('target gone: combat turns into a search', t2 > 0, `after ${f1(t2)} s without sight`);
    let spots = 0, lastN = -1; const far = { d: 0 };
    const t3 = h.until(() => tr.state === 'return', 30, () => { if (tr.searchN !== lastN) { lastN = tr.searchN; spots++; } far.d = Math.max(far.d, dist2(tr.pos, 0, -20)); });
    h.check("search ends with 'enemy:lost'", t3 > 0 && count('enemy:lost') === 1, `searched ${f1(t3)} s, ${spots} spots, up to ${f1(far.d)} m from its post`);
    h.check('it checked more than one place', spots >= 2, spots);
    const t4 = h.until(() => tr.state === 'idle' && dist2(tr.pos, 0, -20) < 1.5, 45);
    h.check('and walked back to its post', t4 > 0, `in ${f1(t4)} s; ${h.seq(tr)}`);
    h.run(3);
    const cs = evLog.filter((e) => e.type === 'combat:state').map((e) => e.state).join('>');
    h.check('combat state: tension > combat > tension > calm', /^(tension>)?combat>tension>calm$/.test(cs), cs);
    // a turret locks on, and gives up when the target leaves its view
    h.setup({ player: [0, 0, 30] });
    const tu = h.spawn('turret', [-20, 0, 34], { group: 'tu', yaw: -Math.PI / 2 });
    h.run(2);
    fake.teleport(-6, 0, 34);
    const lock = h.until(() => count('enemy:windup') > 0, 8), fire = h.until(() => count('enemy:fire') > 0, 3);
    h.check('turret locks on with a telegraph before it fires', lock > 0 && fire >= 0.7, `noticed in ${f1(lock)} s, lock-on ${f2(fire)} s`);
    h.run(2.5);
    h.check('a target standing in the beam gets hit', fake.hits > 0, `${fake.hits} hits of ${count('enemy:fire')} bolts`);
    fake.teleport(30, 0, 40); fake.health = 100; fake.alive = true;
    const calm = h.until(() => tu.state === 'idle', 12);
    h.check('turret gives up and resumes its sweep', calm > 0 && count('enemy:lost') === 1, `after ${f1(calm)} s`);
    h.invariantChecks();
  };

  // 9. Difficulty: fair on story, sharp on veteran.
  S.difficulty = (h) => {
    const res = {};
    for (const d of ['story', 'standard', 'veteran']) {
      h.setup({ difficulty: d, player: [-0.5, 0, 9] });
      const tr = h.spawn('trooper', [0, 0, -16], { group: 'df', yaw: Math.PI });
      fake.walk([[-5, 0, 9], [5, 0, 9]], 4.6, true);
      const detect = h.until(() => tr.state === 'alert' || tr.state === 'combat', 12);
      const hp = tr.maxHp;
      h.setup({ difficulty: d, player: [-0.5, 0, 9], fake: { invulnerable: true } });
      h.spawn('trooper', [-8, 0, -18], { group: 'df', alert: true }); h.spawn('trooper', [8, 0, -18], { group: 'df', alert: true }); h.spawn('trooper', [0, 0, -24], { group: 'df', alert: true });
      h.spawn('drone', [0, 0, -12], { group: 'df', alert: true }); h.spawn('drone', [10, 0, -10], { group: 'df', alert: true }); h.spawn('hound', [-12, 0, -24], { group: 'df', alert: true });
      fake.walk([[-6, 0, 9], [6, 0, 9]], 4.6, true);
      let firing = 0;
      h.run(45, () => { firing = Math.max(firing, A.squads.firing); });
      const fires = count('enemy:fire');
      res[d] = { detect, hp, dps: fake.taken / 45, rate: fake.hits / Math.max(1, fires), firing };
      h.note(`${d}: detect a walking target at 25 m in ${f1(detect)} s, trooper hp ${hp}, 6 machines dealt ${f1(fake.taken / 45)} hp/s to a strafing target, hit rate ${Math.round(100 * res[d].rate)}%, max ${firing} firing at once`);
    }
    const s = res.story, n = res.standard, v = res.veteran;
    h.check('hp scales 0.8 / 1 / 1.25', s.hp === 96 && n.hp === 120 && v.hp === 150, `${s.hp} / ${n.hp} / ${v.hp}`);
    h.check('detection is slower on story, faster on veteran', s.detect > n.detect && n.detect > v.detect, `${f1(s.detect)} / ${f1(n.detect)} / ${f1(v.detect)} s`);
    h.check('damage taken rises with difficulty', s.dps < n.dps && n.dps < v.dps, `${f1(s.dps)} / ${f1(n.dps)} / ${f1(v.dps)} hp/s`);
    h.check('story: six machines need over 40 s to get through 200 hp of a player who keeps moving', s.dps < 5, `${f1(s.dps)} hp/s`);
    h.check('veteran is at least twice as dangerous as story', v.dps > s.dps * 2, `x${f1(v.dps / Math.max(0.01, s.dps))}`);
    h.check('attack tokens cap simultaneous shooters (2 / 3 / 5)', s.firing <= 2 && n.firing <= 3 && v.firing <= 5, `${s.firing} / ${n.firing} / ${v.firing}`);
    h.invariantChecks();
  };

  // 10. Soak: a mixed force hunts a moving target for two minutes. Nothing leaves the grid, nothing sticks.
  S.soak = (h) => {
    h.setup({ difficulty: 'veteran', player: [0, 0, 9], fake: { invulnerable: true } });
    const units = [
      h.spawn('trooper', [-5, 0, -25], { group: 'k1', alert: true }), h.spawn('trooper', [5, 0, -25], { group: 'k1', alert: true }), h.spawn('trooper', [0, 0, -32], { group: 'k1', alert: true }),
      h.spawn('hound', [-30, 0, 5], { group: 'k2', alert: true }), h.spawn('hound', [-34, 0, 10], { group: 'k2', alert: true }),
      h.spawn('drone', [30, 0, -20], { group: 'k3', alert: true }), h.spawn('drone', [35, 0, -10], { group: 'k3', alert: true }),
      h.spawn('aegis', [0, 0, -38], { group: 'k4', alert: true }), h.spawn('turret', [-20, 0, 12], { group: 'k5', yaw: -Math.PI / 2 }),
    ];
    fake.walk([[0, 0, 9], [14, 0, 2], [16, 0, -12], [-12, 0, -12], [-14, 0, 0], [-11, 0, 20], [12, 0, 24], [12, 0, 9]], 4.6, true);
    const moved = new Map(units.map((e) => [e, 0])), last = new Map(units.map((e) => [e, e.pos.clone()]));
    const t0 = performance.now(); let worst = 0, n = 0;
    h.run(120, (t) => {
      if (++n % 30) return;
      for (const e of units) { moved.set(e, moved.get(e) + e.pos.distanceTo(last.get(e))); last.get(e).copy(e.pos); }
    });
    const ms = (performance.now() - t0) / (120 * 60);
    for (let i = 0; i < 300; i++) { const a = performance.now(); G.advance(1 / 60); worst = Math.max(worst, performance.now() - a); }
    h.note(`soak: ${units.length} machines, ${f2(ms)} ms per simulated frame on average (whole game step, headless), worst single frame of the last 300: ${f1(worst)} ms`);
    h.note('distance covered: ' + units.map((e) => `${e.type} ${Math.round(moved.get(e))} m`).join(', '));
    h.check('every mobile machine kept moving for the whole fight', units.every((e) => e.cfg.fixed || moved.get(e) > 60), '');
    h.check('the fight never stalled: bolts, orbs, leaps and stomps kept coming', count('enemy:fire') > 150 && count('enemy:leap') >= 6, `${count('enemy:fire')} shots, ${count('enemy:leap')} leaps, ${count('enemy:windup')} telegraphs`);
    h.check('every kind of attack landed at least once on a target that never stops walking', ['energy', 'melee', 'splash'].every((k) => fake.log.some((l) => l.kind === k) || fake.hits > 399), [...new Set(fake.log.map((l) => l.kind))].join(','));
    h.check('average AI cost under 2 ms per frame for 9 machines', ms < 2, `${f2(ms)} ms`);
    h.invariantChecks();
  };

  // 11. Far from the player machines run at a reduced rate: they must still patrol properly and stay on the grid.
  S.far_lod = (h) => {
    h.setup({ player: [400, 0, 400], viewer: [400, 2, 400], fake: { silent: true } });   // nobody within 90 m: every unit drops to the far rate
    const tr = h.spawn('trooper', [-12, 0, -28], { group: 'f', patrol: [[-12, 0, -28], [12, 0, -28], [12, 0, -38], [-12, 0, -38]] });
    const ho = h.spawn('hound', [-27, 0, 31], { group: 'f', patrol: [[-35, 3.2, 33], [-27, 0, 31]] });
    const dr = h.spawn('drone', [19, 0, 20], { group: 'f', patrol: [[19, 0, 20], [41, 0, 20]] });
    const visits = new Map([tr, ho, dr].map((e) => [e, new Set()])); let top = 0, lods = new Set();
    const t0 = performance.now();
    h.run(90, () => { for (const e of [tr, ho, dr]) { lods.add(e.lod); if (e.wait > 0) visits.get(e).add(e.patrolI); } top = Math.max(top, ho.pos.y); });
    const ms = (performance.now() - t0) / (90 * 60);
    h.check('all three ran at the far rate', lods.size === 1 && lods.has(2), [...lods].join(','));
    h.check('trooper, hound and drone still walked their routes', [tr, ho, dr].every((e) => visits.get(e).size >= 2), [tr, ho, dr].map((e) => `${e.type}:${visits.get(e).size}`).join(' '));
    h.check('the hound still climbed the annex stairs', top > 3.1, `top ${f1(top)} m`);
    h.check('nobody saw or heard anything', !ev['enemy:alert'] && E.combatState === 'calm');
    h.note(`far rate: ${f2(ms * 1000)} microseconds per frame for 3 machines`);
    h.invariantChecks();
  };

  // 12. A machine that simulates itself (the boss) joins hit detection through G.enemies.register().
  S.external_target = (h) => {
    h.setup({ player: [0, 0, 30], fake: { silent: true } });
    const root = new THREE.Group(), core = new THREE.Object3D(), plate = new THREE.Object3D();
    root.position.set(0, 0, 20); core.position.set(0, 2, 0); plate.position.set(0, 1, 0.6); root.add(core, plate); G.scene.add(root);
    const calls = [];
    const boss = E.register({
      id: 'warden-test-01', unit: 1, type: 'warden', pos: root.position, alive: true, hp: 500, maxHp: 500, shielded: true, radius: 1.5, height: 4, root,
      hitboxes: [{ node: core, shape: 'sphere', radius: 0.4, mult: 2.5, part: 'core' }, { node: plate, shape: 'box', half: new THREE.Vector3(1, 1, 0.1), mult: 1, part: 'body' }],
      damage(amount, o) { calls.push('damage ' + amount); this.hp -= amount; return { dealt: amount, shielded: false, destroyed: false, crit: !!o.crit }; },
      stun(sec) { calls.push('stun ' + sec); return true; },
      decrypt(sec) { calls.push('decrypt ' + sec); this.shielded = false; return true; },
    });
    const eye = new THREE.Vector3(0, 1, 30), dir = new THREE.Vector3(0, 0, -1);
    let hit = E.raycast(eye, dir, 60);
    h.check('raycast finds the registered machine: front plate first', !!hit && hit.enemy === boss && hit.part === 'body' && Math.abs(hit.distance - 9.3) < 0.05, hit ? `${hit.part} x${hit.mult} at ${f2(hit.distance)} m` : 'miss');
    hit = E.raycast(eye.set(0, 2.2, 30), dir, 60);
    h.check('a ray over the plate reaches the core with its own multiplier', !!hit && hit.enemy === boss && hit.part === 'core' && hit.mult === 2.5, hit ? `${hit.part} x${hit.mult}` : 'miss');
    h.check('it is not in list and alive() does not count it', !E.list.includes(boss) && E.alive() === 0);
    h.check('inRadius and shieldedTarget see it', E.inRadius(new THREE.Vector3(0, 1, 22), 3).includes(boss) && E.shieldedTarget() === boss);
    const r = E.damage(boss, 40, { crit: true });
    h.check('damage, stun and decrypt are handed to the machine itself', r.dealt === 40 && boss.hp === 460 && E.stun(boss, 2) && E.decrypt(boss, 6) && !boss.shielded && calls.join(',') === 'damage 40,stun 2,decrypt 6', calls.join(','));
    h.check('hack is refused', E.hack(boss, 5) === false);
    const tr = h.spawn('trooper', [3, 0, 20], { group: 'x' }); h.run(0.2);
    hit = E.raycast(eye.set(3, 1.3, 30), dir, 60);
    h.check('ordinary machines are still hit beside it', !!hit && hit.enemy === tr);
    E.unregister(boss); G.scene.remove(root);
    h.check('after unregister the ray passes through', E.raycast(eye.set(0, 1, 30), dir, 60) === null);
    // the other way in: the machine answers the ray itself
    const own = E.register({ id: 'warden-test-02', type: 'warden', pos: new THREE.Vector3(0, 0, 20), alive: true, hp: 10, maxHp: 10,
      raycast: (o, d, max) => (Math.abs(o.x) < 1 && d.z < 0 && o.z - 20 < max ? { distance: o.z - 20, part: 'core', mult: 3 } : null),
      damage(amount) { this.hp -= amount; if (this.hp <= 0) this.alive = false; return { dealt: amount, shielded: false, destroyed: !this.alive, crit: false }; } });
    hit = E.raycast(eye.set(0, 1, 30), dir, 60);
    h.check('a machine with its own raycast() is hit through G.enemies.raycast', !!hit && hit.enemy === own && hit.part === 'core' && hit.mult === 3 && Math.abs(hit.distance - 10) < 1e-6);
    h.check('and is skipped once it reports alive = false', E.damage(own, 10).destroyed === true && E.raycast(eye, dir, 60) === null);
    E.unregister(own);
  };

  // 13. Cutscenes: nobody fires or closes in while G.state.mode is 'cutscene'; calm patrols carry on; the fight resumes after.
  S.cutscene = (h) => {
    h.setup({ player: [-0.5, 0, 9], fake: { silent: true } });
    const units = [h.spawn('trooper', [-5, 0, -9], { group: 'c', alert: true }), h.spawn('trooper', [4, 0, -10], { group: 'c', alert: true }),
      h.spawn('drone', [6, 0, -2], { group: 'c', alert: true }), h.spawn('hound', [-9, 0, -3], { group: 'c', alert: true }), h.spawn('turret', [8, 0, 0], { group: 'c', yaw: -Math.PI / 2 })];
    const walker = h.spawn('trooper', [-12, 0, -30], { group: 'far', patrol: [[-12, 0, -30], [12, 0, -30]] });
    h.run(12, () => count('enemy:fire') > 6 && count('enemy:leap') > 0);
    const fire0 = count('enemy:fire'), wind0 = count('enemy:windup'), leap0 = count('enemy:leap'), hits0 = fake.hits, mode0 = G.state.mode;
    h.check('the fight is on before the cutscene', fire0 > 0 && units.some((e) => e.state === 'combat'), `${fire0} shots, ${fake.hits} hits`);
    G.setMode('cutscene');
    h.run(0.5);                                                            // anything already in the air has landed
    const at = units.map((e) => e.pos.clone()), wx = walker.pos.x, hitsA = fake.hits;
    let maxMove = 0, shots = 0;
    h.run(8, () => { for (let i = 0; i < units.length; i++) maxMove = Math.max(maxMove, Math.hypot(units[i].pos.x - at[i].x, units[i].pos.z - at[i].z)); shots = Math.max(shots, E._.shots.count); });
    h.check('no shot, wind-up or leap during the cutscene', count('enemy:fire') === fire0 && count('enemy:windup') === wind0 && count('enemy:leap') === leap0, `${count('enemy:fire') - fire0} shots, ${count('enemy:windup') - wind0} wind-ups`);
    h.check('nothing in the air and the target took no damage', shots === 0 && fake.hits === hitsA, `${shots} bolts in flight, ${fake.hits - hitsA} hits`);
    h.check('machines in the fight held their ground', maxMove < 1.2, `moved at most ${f2(maxMove)} m`);
    h.check('a calm patrol in the background kept walking and noticed nothing', Math.abs(walker.pos.x - wx) > 4 && walker.state === 'patrol' && walker.aware === 0, `walked ${f1(Math.abs(walker.pos.x - wx))} m`);
    G.bus.emit('noise', { pos: walker.pos.clone(), radius: 30, kind: 'shot' }); h.run(1);
    h.check('a shot fired during the cutscene draws no reaction', walker.state === 'patrol');
    G.setMode(mode0);
    const t0 = G.time.now; let first = -1;
    h.run(10, () => { if (first < 0 && count('enemy:fire') > fire0) first = G.time.now - t0; return first >= 0; });
    h.check('the fight resumes after the cutscene, with a beat first', first > 0.9, `first shot ${f1(first)} s after control returns`);
    h.invariantChecks();
  };

  // 14. Combat difficulty follows the settings screen.
  S.prefs_difficulty = (h) => {
    h.setup({ player: [0, 0, 30] });
    G.bus.emit('prefs:changed', { prefs: { combat: 'veteran' } });
    const v = E.difficulty, hpV = h.spawn('trooper', [0, 0, -30], { group: 'd' }).maxHp;
    G.bus.emit('prefs:changed', { prefs: { combat: 'story' } });
    const st = E.difficulty, hpS = h.spawn('trooper', [4, 0, -30], { group: 'd' }).maxHp;
    G.bus.emit('prefs:changed', { prefs: { combat: 'nonsense' } });
    h.check("'prefs:changed' switches the difficulty", v === 'veteran' && st === 'story', `${v}, ${st}`);
    h.check('new machines use it at once', hpV === 150 && hpS === 96, `${hpV} / ${hpS}`);
    h.check('an unknown name falls back to standard', E.difficulty === 'standard', E.difficulty);
    E.difficulty = 'standard';
  };

  const T = G.aiTest = {
    list: Object.keys(S), scenarios: S, events: evLog,
    /** Added to every scenario's random seed: run the suite again with another value to vary the fights. */
    seed: 0,
    /** Run one scenario. */
    run(name) {
      const h = harness(), t0 = G.time.now;
      let error = null;
      try { S[name](h); } catch (e) { error = e; h.check('scenario ran without throwing', false, e.stack || e.message); }
      const fails = h.checks.filter((c) => !c.ok && !c.known);
      E.clear(); E.difficulty = 'standard'; fake.reset();
      return { name, pass: !fails.length && !error, checks: h.checks, notes: h.notes, inv: h.inv, seconds: Math.round(G.time.now - t0) };
    },
    runAll() { return T.list.map((n) => T.run(n)); },
  };
  return T;
}
