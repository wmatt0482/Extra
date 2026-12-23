// Combat behaviour per machine type. brain.js calls tactics[type](e, dt) about ten times a second while a
// unit is in the 'combat' state, and tactics.frame(e, dt) every frame for motions that cannot wait (a hound
// in mid-leap). Sub-states live in e.sub. All attacks go through shots.begin (ranged) or strike (melee) and
// are always preceded by a wind-up the player can read.
//
//   trooper  cover -> peek -> burst -> cover, pushes / flanks / suppresses by squad role, strafes in the open,
//            falls back to far cover when badly hurt
//   hound    runs you down (curving in from a side), circles while it waits its turn, crouches, leaps
//            in a straight committed line (side-step it), then needs a moment to recover
//   drone    orbits at height, slows to fire a three-shot burst, jinks when hit, backs off when damaged
//   turret   locks on (beam goes solid), then sprays while tracking slower than a strafe
//   aegis    walks you down behind its shield, fires a slow splash orb, lobs one at your cover, stomps up close
import * as THREE from 'three';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** @param {object} A shared AI context */
export function createTactics(A) {
  const G = A.G, M = A.mover, S = A.squads, shots = A.shots;
  const setSub = (e, sub) => { e.sub = sub; e.subT = 0; };
  const ready = (e) => e.cooldown <= 0 && !e.atk && e.flinchT <= 0;
  /** Start a ranged attack if allowed (cool-down over, target in view and range, a token is free). */
  function tryFire(e, kind, opts) {
    if (!ready(e) || !e.sees || e.tdist > e.cfg.weapon.range) return false;
    if (!e.cfg.fixed && e.type !== 'aegis' && !S.request(e, 'fire')) return false;
    shots.begin(e, kind, opts);
    return true;
  }
  /** Melee / shock damage from e to its target. */
  function strike(e, t, amount, kind) {
    if (t.isPlayer) t.ref.damage?.(amount * A.diff.dmg, { from: e, kind });
    else A.api.damage(t, amount * 1.6, { point: t.pos, source: e, weapon: e.type });
  }
  function telegraph(e, kind, duration) {
    e.robot.setState('aim');
    A.emit('enemy:servo', e);
    G.bus.emit('enemy:windup', { enemy: e, type: e.type, pos: e.pos, kind, duration });
  }
  const navPoint = (p, size) => G.nav?.nearest(p, { radius: 3, size });

  // ---- trooper ---------------------------------------------------------------
  function pickCover(e, role, tp) {
    const nav = G.nav;
    if (!nav?.grid) return null;
    const opts = { size: e.size, avoid: (n) => !S.coverFree(n, e), prefer: 16, minThreat: 6 };
    let c = null;
    if (role === 'push') { opts.prefer = 9; c = nav.coverNear(_v.lerpVectors(e.pos, tp, 0.45), tp, 11, opts); }
    else if (role === 'flank') {
      opts.prefer = 11; opts.bearing = Math.atan2(e.pos.x - tp.x, e.pos.z - tp.z) + e.side * 1.25;
      c = nav.coverNear(_v.set(tp.x + Math.sin(opts.bearing) * 11, tp.y, tp.z + Math.cos(opts.bearing) * 11), tp, 11, opts);
      opts.bearing = undefined;
    }
    return c || nav.coverNear(e.pos, tp, 13, opts);
  }
  function takeCover(e, c, tp) { e.cover = c; e.coverTX = tp.x; e.coverTZ = tp.z; e.exposedT = 0; e.cycles = 0; e.movedShot = false; S.reserve(e, c.node); }
  function trooper(e, dt) {
    // machines always know where other machines are; the player has to be seen
    const t = e.target, cfg = e.cfg, tp = e.sees || !t.isPlayer ? t.pos : e.lkp, d = flat(e.pos, tp), run = cfg.run * A.diff.speed;
    e.focus.copy(tp); e.face = e.lostT < 3 ? e.focus : null;
    switch (e.sub) {
      case 'engage': {
        if (!t.isPlayer) { e.openT = 8; setSub(e, e.sees ? 'open' : 'hunt'); break; }          // machine against machine: no hiding, walk it down
        if (e.hp < e.maxHp * 0.3 && !e.retreated) {
          e.retreated = true;
          const c = G.nav?.coverNear(e.pos, tp, 22, { size: e.size, prefer: 24, minThreat: 13, avoid: (n) => !S.coverFree(n, e) });
          if (c) { takeCover(e, c, tp); S.alert(e, tp, 42); A.emit('enemy:servo', e); setSub(e, 'retreat'); break; }
        }
        e.role = S.role(e);
        const c = pickCover(e, e.role, tp);
        if (c) { takeCover(e, c, tp); setSub(e, 'toCover'); } else { e.openT = A.rand(3, 5); setSub(e, 'open'); }
        break;
      }
      case 'toCover':
        M.moveTo(e, e.cover, run);
        if (!e.movedShot && e.subT > 0.5 && d < 28 && tryFire(e, 'burst', { sloppy: 1.7 })) e.movedShot = true;
        if (M.arrived(e, 0.5)) { e.hideT = A.rand(0.6, 1.4) * A.diff.cooldown; e.robot.setState('cover'); setSub(e, 'cover'); }
        else if (e.subT > 8 || e.stuck) { e.stuck = false; e.openT = A.rand(3, 5); setSub(e, 'open'); }
        break;
      case 'cover': {
        M.moveTo(e, e.cover, run);
        if (e.atk) break;
        if (e.vis && !e.cover.low) e.exposedT += dt; else e.exposedT = Math.max(0, e.exposedT - dt * 0.5);
        const moved = Math.hypot(tp.x - e.coverTX, tp.z - e.coverTZ);
        if (d < 5.5) { e.openT = A.rand(2.5, 4); setSub(e, 'open'); break; }
        if (!e.sees && e.lostT > 3.2) { setSub(e, 'hunt'); break; }
        if (e.exposedT > 1 || moved > 12 || e.cycles >= 3) { setSub(e, 'engage'); break; }
        e.hideT -= dt;
        if (e.hideT <= 0 && e.cooldown <= 0) {
          if (e.cover.low || e.cover.peek) { e.burst0 = e.bursts; e.robot.setState('combat'); setSub(e, 'peek'); }
          else setSub(e, 'engage');
        }
        break;
      }
      case 'peek': {
        const spot = e.cover.low ? e.cover : e.cover.peek;
        M.moveTo(e, spot, run * 0.8);
        if (e.atk) break;
        if (e.bursts > e.burst0 || e.subT > 3) { e.cycles++; e.hideT = A.rand(0.7, 1.6) * A.diff.cooldown; e.robot.setState('cover'); setSub(e, 'cover'); break; }
        if (M.arrived(e, 0.4) && !tryFire(e, 'burst') && !e.sees && e.subT > 1.2) { S.unreserve(e); e.openT = A.rand(2.5, 4); setSub(e, 'open'); }   // no shot from here: step out
        break;
      }
      case 'open': {
        if (e.subT > e.openT && !e.atk) { setSub(e, 'engage'); break; }
        if (!e.sees && e.lostT > 1.2 && !e.atk) { setSub(e, 'hunt'); break; }
        e.strafeT -= dt;
        if (!e.hasGoal || e.strafeT <= 0 || e.stuck || M.arrived(e, 0.5)) {
          e.stuck = false; e.side = -e.side; e.strafeT = A.rand(1.1, 2.1);
          const dx = (tp.x - e.pos.x) / (d || 1), dz = (tp.z - e.pos.z) / (d || 1);
          const along = d < 7 ? -4 : d > 22 ? 4 : 0, sideways = A.rand(2.5, 4.5) * e.side;
          const p = navPoint(_v.set(e.pos.x + dx * along - dz * sideways, e.pos.y, e.pos.z + dz * along + dx * sideways), e.size);
          if (p) M.moveTo(e, p, cfg.walk * 1.6);
        }
        tryFire(e, 'burst', { sloppy: 1.25 });
        break;
      }
      case 'hunt':
        M.moveTo(e, tp, run * 0.85);
        if (e.sees) setSub(e, 'engage');
        else if (M.arrived(e, 2.5) || e.stuck) { e.stuck = false; e.lostT = 1e3; }
        break;
      case 'retreat':
        M.moveTo(e, e.cover, run);
        if (M.arrived(e, 0.6) || e.subT > 9 || e.stuck) { e.stuck = false; e.hideT = 2.5; e.cycles = -2; e.robot.setState('cover'); setSub(e, 'cover'); }
        break;
      default: setSub(e, 'engage');
    }
  }

  // ---- hound -----------------------------------------------------------------
  /** True when every point of the straight run from `a` to `b` lies inside a walkable cell (so a leap cannot clip a corner). */
  function clearRun(grid, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, n = Math.ceil(Math.hypot(dx, dz) / 0.2);
    for (let i = 1; i < n; i++) {
      const k = i / n, x = a.x + dx * k, z = a.z + dz * k, m = grid.nearest(x, a.y + (b.y - a.y) * k, z, 0.4, 0);
      if (m < 0 || Math.abs(grid.x(m) - x) > 0.255 || Math.abs(grid.z(m) - z) > 0.255) return false;
    }
    return true;
  }
  function startLeap(e, t) {
    const grid = G.nav?.grid, L = e.cfg.leap;
    if (!grid || e.node < 0) return false;
    const lead = 0.2 * A.diff.lead;
    _v.set(t.pos.x + t.vel.x * lead - e.pos.x, 0, t.pos.z + t.vel.z * lead - e.pos.z);
    const d = _v.length(); if (d < 0.5) return false;
    _v.multiplyScalar(1 / d);
    for (const extra of [0.8, 0, -1.2]) {                                   // carry through the target, or land short if there is no room
      const reach = Math.min(L.range[1] + 1, d + extra);
      _w.set(e.pos.x + _v.x * reach, t.pos.y, e.pos.z + _v.z * reach);
      const n = grid.nearest(_w.x, _w.y, _w.z, 1.2, 0);
      if (n < 0 || !grid.line(e.node, n, 0, false)) continue;
      grid.pos(n, e.leapTo);
      if (!clearRun(grid, e.pos, e.leapTo)) continue;
      e.leapFrom.copy(e.pos); e.leapNode = n;
      e.leapT = 0; e.leapDur = Math.max(0.36, reach / L.speed); e.leapHit = false; e.leaping = true;
      e.yaw = Math.atan2(-_v.x, -_v.z); e.vel.set(_v.x * L.speed, 0, _v.z * L.speed);
      e.robot.setState('attack'); A.emit('enemy:fire', e);
      G.bus.emit('enemy:leap', { enemy: e, type: e.type, pos: e.pos });
      return true;
    }
    return false;
  }
  function hound(e, dt) {
    const t = e.target, cfg = e.cfg, L = cfg.leap, tp = e.sees ? t.pos : e.lkp, d = flat(e.pos, tp), run = cfg.run * A.diff.speed;
    if (e.leaping) return;
    const level = Math.abs(tp.y - e.pos.y) < 1.6;
    e.focus.copy(tp);
    switch (e.sub) {
      case 'engage': setSub(e, 'chase');   // falls through
      case 'chase': {
        if (e.hp < e.maxHp * 0.25 && !e.retreated) {
          e.retreated = true;
          const p = navPoint(_v.set(e.pos.x + ((e.pos.x - tp.x) / (d || 1)) * 12, e.pos.y, e.pos.z + ((e.pos.z - tp.z) / (d || 1)) * 12), 0);
          if (p) { e.fallback.copy(p); setSub(e, 'flee'); break; }
        }
        _v.copy(tp);
        if (d > 11 && e.sees) { const dx = (tp.x - e.pos.x) / d, dz = (tp.z - e.pos.z) / d; _v.x += -dz * e.side * 4; _v.z += dx * e.side * 4; }   // curve in from one side
        if (M.moveTo(e, _v, run) === false && d > 11) M.moveTo(e, tp, run);
        e.face = d < 9 && e.sees ? e.focus : null;
        if (!e.sees || !level || e.cooldown > 0 || e.flinchT > 0) { if (e.sees && d < 6 && e.cooldown > 0.4) setSub(e, 'circle'); break; }
        if (d < cfg.weapon.range) { M.stop(e); e.windT = cfg.weapon.windup * A.diff.windup; telegraph(e, 'bite', e.windT); setSub(e, 'bite'); break; }
        if (d >= L.range[0] && d <= L.range[1]) {
          if (S.request(e, 'leap')) { M.stop(e); e.windT = L.windup * A.diff.windup; telegraph(e, 'leap', e.windT); setSub(e, 'windup'); }
          else setSub(e, 'circle');
        }
        break;
      }
      case 'circle': {
        const a = Math.atan2(e.pos.x - tp.x, e.pos.z - tp.z) + e.side * 0.75;
        const p = navPoint(_v.set(tp.x + Math.sin(a) * 6.5, tp.y, tp.z + Math.cos(a) * 6.5), 0);
        if (p) M.moveTo(e, p, run * 0.7); else e.side = -e.side;
        e.face = e.focus;
        if ((e.subT > 1 && e.cooldown <= 0) || d > 12 || !e.sees) setSub(e, 'chase');
        break;
      }
      case 'windup':
        M.stop(e); e.face = e.focus;
        if (e.flinchT > 0.2 || (!e.sees && e.subT > 0.25)) { S.release(e); e.cooldown = 0.8; e.robot.setState('combat'); setSub(e, 'chase'); break; }
        if (e.subT >= e.windT) {
          if (startLeap(e, t)) setSub(e, 'leap');
          else { S.release(e); e.cooldown = 0.6; e.robot.setState('combat'); setSub(e, 'chase'); }
        }
        break;
      case 'leap': break;                                                    // tactics.frame drives it
      case 'recover':
        M.stop(e); e.face = e.focus;
        if (e.subT >= e.recoverT) { S.release(e); e.cooldown = A.rand(L.cooldown[0], L.cooldown[1]) * A.diff.cooldown; e.robot.setState('combat'); setSub(e, e.leapHit ? 'backoff' : 'chase'); }
        break;
      case 'backoff': {
        const p = navPoint(_v.set(e.pos.x + ((e.pos.x - tp.x) / (d || 1)) * 6, e.pos.y, e.pos.z + ((e.pos.z - tp.z) / (d || 1)) * 6), 0);
        if (p) M.moveTo(e, p, run * 0.8);
        e.face = e.focus;
        if (e.subT > 1.3 || d > 8) setSub(e, 'circle');
        break;
      }
      case 'bite':
        M.stop(e); e.face = e.focus;
        if (e.subT >= e.windT) {
          if (e.sees && d < cfg.weapon.range + 0.6 && level) strike(e, t, cfg.dmg * cfg.weapon.dmgScale, 'melee');
          A.emit('enemy:fire', e); e.robot.recoil?.();
          e.cooldown = A.rand(cfg.weapon.cooldown[0], cfg.weapon.cooldown[1]) * A.diff.cooldown;
          e.robot.setState('combat'); e.leapHit = true; setSub(e, 'backoff');
        }
        break;
      case 'flee':
        M.moveTo(e, e.fallback, run); e.face = null;
        if (e.subT > 4 || M.arrived(e, 1)) setSub(e, 'chase');
        break;
      default: setSub(e, 'chase');
    }
  }
  function leapFrame(e, dt) {
    const t = e.target, L = e.cfg.leap;
    e.leapT += dt;
    const s = Math.min(1, e.leapT / e.leapDur);
    e.pos.lerpVectors(e.leapFrom, e.leapTo, s);
    e.pos.y += Math.sin(Math.PI * s) * Math.min(1.1, 0.35 + e.leapDur);
    e.speed = L.speed;
    if (!e.leapHit && t && t.alive) {
      const dx = t.pos.x - e.pos.x, dy = t.pos.y + t.aimY - (e.pos.y + 0.5), dz = t.pos.z - e.pos.z;
      if (dx * dx + dy * dy + dz * dz < L.hitRadius * L.hitRadius) { e.leapHit = true; strike(e, t, e.cfg.dmg, 'melee'); }
    }
    if (s >= 1) {
      e.leaping = false; e.node = e.leapNode; e.pos.copy(e.leapTo); e.vel.set(0, 0, 0); e.speed = 0;
      e.recoverT = L.recover * A.diff.cooldown; e.sub = 'recover'; e.subT = 0;
      e.robot.setState('stunned'); A.emit('enemy:step', e);
    }
  }

  // ---- drone -----------------------------------------------------------------
  function drone(e, dt) {
    const t = e.target, cfg = e.cfg, tp = e.sees ? t.pos : e.lkp, d = flat(e.pos, tp), phys = G.physics;
    e.focus.set(tp.x, tp.y + t.aimY, tp.z); e.face = e.focus;
    switch (e.sub) {
      case 'engage':
        e.orbitA = Math.atan2(e.pos.x - tp.x, e.pos.z - tp.z); e.orbitR = A.rand(cfg.orbit[0], cfg.orbit[1]); e.checkT = 0;
        setSub(e, 'orbit');   // falls through
      case 'orbit': {
        if (e.hp < e.maxHp * 0.3 && !e.retreated) { e.retreated = true; shots.cancel(e, 1); setSub(e, 'retreat'); break; }
        const slow = e.atk ? 0.25 : 1;
        e.orbitA += e.side * (2.8 / e.orbitR) * dt * slow;
        _v.set(tp.x + Math.sin(e.orbitA) * e.orbitR, tp.y + cfg.hover + Math.sin(A.now * 0.8 + e.uid) * 0.4, tp.z + Math.cos(e.orbitA) * e.orbitR);
        if (e.subT >= e.checkT) {
          e.checkT = e.subT + 0.5;
          if (phys.overlapSphere(_v, 0.8) || !phys.lineOfSight(_v, e.focus)) { e.side = -e.side; e.orbitA += e.side * 0.5; e.orbitR = Math.max(5, e.orbitR - 1); }
          else if (A.rnd() < 0.1) e.side = -e.side;
          else if (e.orbitR < cfg.orbit[0]) e.orbitR += 0.5;
        }
        if (!e.sees && e.lostT > 1.2) _v.set(e.lkp.x, e.lkp.y + cfg.hover, e.lkp.z);     // go and look
        M.flyTo(e, _v, (e.sees ? cfg.run * 0.7 : cfg.run) * (e.atk ? 0.35 : 1) * A.diff.speed);
        if (d < 30) tryFire(e, 'burst');
        break;
      }
      case 'retreat': {
        const k = 20 / (d || 1);
        _v.set(tp.x + (e.pos.x - tp.x) * k, tp.y + cfg.hover + 2, tp.z + (e.pos.z - tp.z) * k);
        M.flyTo(e, _v, cfg.run);
        if (e.subT > 3.5) setSub(e, 'engage');
        break;
      }
      default: setSub(e, 'engage');
    }
  }

  // ---- turret ----------------------------------------------------------------
  function turret(e) {
    const t = e.target, tp = e.sees ? t.pos : e.lkp;
    e.focus.set(tp.x, tp.y + t.aimY, tp.z);
    e.face = e.atk ? e.aimPoint : e.focus;
    e.turnScale = e.atk === 'burst' ? 0.5 : 1;
    if (e.atk || e.cooldown > 0 || !e.sees || e.flinchT > 0) return;
    let off = Math.atan2(-(tp.x - e.pos.x), -(tp.z - e.pos.z)) - e.aimYaw; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
    if (off < 0.3 && e.tdist <= e.cfg.weapon.range) shots.begin(e, 'stream');
  }

  // ---- aegis -----------------------------------------------------------------
  function aegis(e, dt) {
    const t = e.target, cfg = e.cfg, w = cfg.weapon, st = cfg.stomp, tp = e.sees ? t.pos : e.lkp, d = flat(e.pos, tp);
    e.focus.copy(tp); e.face = e.focus;
    if (e.stompT > 0) e.stompT -= dt;
    if (e.sub === 'stomp') {
      M.stop(e);
      if (e.subT < e.windT) return;
      const hit = t.alive && flat(e.pos, t.pos) < st.radius && Math.abs(t.pos.y - e.pos.y) < 1.4 && t.ref?.grounded !== false;   // jump the shockwave
      if (hit) strike(e, t, cfg.dmg * st.dmgScale, 'shock');
      G.vfx?.shockwave?.(e.pos, st.radius, 0xffa040); G.gfx?.shake?.(Math.max(0, 0.5 - d * 0.04));
      A.emit('enemy:fire', e); G.bus.emit('noise', { pos: e.pos, radius: 24, kind: 'explosion', source: 'enemy' });
      e.stompT = st.cooldown * A.diff.cooldown; e.cooldown = Math.max(e.cooldown, 1); e.robot.setState('combat'); setSub(e, 'advance');
      return;
    }
    if (d > 8.5 || !e.sees) M.moveTo(e, tp, (e.atk ? cfg.walk * 0.45 : cfg.walk) * A.diff.speed); else M.stop(e);
    if (e.atk || e.flinchT > 0) return;
    if (e.sees && d < st.range && e.stompT <= 0 && Math.abs(tp.y - e.pos.y) < 1.4) {
      e.windT = st.windup * A.diff.windup; A.fx.ring(e.pos, st.radius, e.windT, 0xff7a2a, true); telegraph(e, 'stomp', e.windT); setSub(e, 'stomp');
      return;
    }
    if (e.cooldown > 0) return;
    if (e.sees && e.tdist <= w.range) shots.begin(e, 'orb');
    else if (!e.sees && e.hasLkp && e.lostT > 1 && e.lostT < 7 && d < 34 && d > 6) shots.begin(e, 'lob', { windup: 1.35 });
  }

  return {
    trooper, hound, drone, turret, aegis,
    /** Per-frame hook for motions that need every frame. */
    frame(e, dt) { if (e.leaping) leapFrame(e, dt); },
    /** A unit took a real hit: per-type reaction. */
    hit(e, amount) {
      if (e.type === 'drone') { e.side = -e.side; e.orbitR = Math.min(e.cfg.orbit[1] + 2, (e.orbitR || 9) + 1); }
      else if (e.type === 'trooper' && e.state === 'combat' && (e.sub === 'open' || e.sub === 'peek') && !e.atk && amount >= 10) { e.sub = 'engage'; e.subT = 0; }
    },
  };
}
