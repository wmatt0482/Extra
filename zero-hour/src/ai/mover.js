// Movement for the machines. Ground units follow G.nav paths and are clamped to the nav grid every step, so
// they cannot leave walkable cells or walk through walls; neighbours push each other apart so squads do not
// stack. Drones fly freely and steer with a few raycast feelers, borrowing ground paths when there is no
// direct line. Brains only say where to go (moveTo / flyTo / stop) and what to face.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const turnTo = (yaw, want, max) => { let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return yaw + (d > max ? max : d < -max ? -max : d); };

/** @param {object} A shared AI context (see enemies.js) */
export function createMover(A) {
  const G = A.G;

  /** Make sure the unit knows which nav node it stands on (after spawn, teleport or a grid rebuild). */
  function ensureNode(e) {
    const nav = G.nav, grid = nav?.grid;
    if (!grid) return false;
    if (e.navVersion !== nav.version || e.node < 0) {
      let n = grid.nearest(e.pos.x, e.pos.y, e.pos.z, 4, e.size);
      if (n < 0 && e.size === 2) { e.size = 1; n = grid.nearest(e.pos.x, e.pos.y, e.pos.z, 4, 1); }   // a big unit placed in a tight spot still has to move
      e.navVersion = nav.version; e.node = n; e.path = null; e.pathPending = e.hasGoal;
      if (n >= 0 && (Math.abs(grid.x(n) - e.pos.x) > 0.26 || Math.abs(grid.z(n) - e.pos.z) > 0.26 || Math.abs(grid.y(n) - e.pos.y) > 0.7)) grid.pos(n, e.pos);
    }
    return e.node >= 0;
  }
  function plan(e) {
    const nav = G.nav;
    A.pathBudget--;
    e.pathPending = false; e.doorV = nav.doorVersion; e.pgx = e.goal.x; e.pgz = e.goal.z;
    const dist = Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z);
    const path = nav.findPath(e.pos, e.goal, { size: e.size, maxNodes: 24000, partial: true, weight: dist > 28 ? 1.6 : 1.12, snap: 3 });
    e.repathT = A.now + Math.min(2, Math.max(0.4, dist / 12));
    e.pathDone = false;
    if (!path) { e.path = null; e.unreachable = true; return false; }
    e.path = path; e.pathI = 1; e.unreachable = !!path.partial;
    return true;
  }

  const mover = {
    ensureNode,
    /**
     * Ask a ground unit to walk to a point (a drone flies there). Re-plans when the goal moves; searches are
     * throttled and budgeted per frame. Returns false when the goal cannot be reached at all.
     */
    moveTo(e, pos, speed) {
      e.moveSpeed = speed;
      if (e.cfg.fixed) return false;
      if (e.cfg.fly) return mover.flyTo(e, pos, speed);
      if (!ensureNode(e)) return false;
      // a walking unit ignores small goal changes (a drifting target); one at rest takes any real change
      const moved = !e.hasGoal || (e.goal.x - pos.x) ** 2 + (e.goal.z - pos.z) ** 2 + (e.goal.y - pos.y) ** 2 > (e.path ? 0.36 : 0.04);
      if (moved) { e.goal.copy(pos); e.hasGoal = true; e.pathDone = false; if (!e.path) e.unreachable = false; }
      if (e.pathDone && !e.path && (e.pos.x - pos.x) ** 2 + (e.pos.z - pos.z) ** 2 > 0.3) e.pathDone = false;   // shoved off the spot: walk back
      const stale = e.doorV !== G.nav.doorVersion;
      if (moved || stale || (!e.path && !e.pathDone && !e.unreachable)) {
        // a goal that jumped (new cover, new search spot) is planned at once; a drifting one (a walking target) is throttled
        const far = (e.pgx - pos.x) ** 2 + (e.pgz - pos.z) ** 2 > 6.25;
        if ((far || !e.path || A.now >= e.repathT) && A.pathBudget > 0) plan(e); else e.pathPending = true;
      }
      return !(e.unreachable && !e.path);
    },
    /** Drone version: fly to a point (world space, any height). */
    flyTo(e, pos, speed) {
      e.moveSpeed = speed;
      if ((e.goal.x - pos.x) ** 2 + (e.goal.z - pos.z) ** 2 > 9) e.pathPending = true;
      e.goal.copy(pos); e.hasGoal = true;
      return true;
    },
    /** Stand still (keeps facing whatever e.face points at). */
    stop(e) { e.hasGoal = false; e.path = null; e.pathPending = false; e.pathDone = false; e.moveSpeed = 0; e.unreachable = false; },
    /** True when the unit is at its goal (or has none), or went as far as the grid allows. */
    arrived(e, tol = 0.6) {
      if (!e.hasGoal) return true;
      const dx = e.goal.x - e.pos.x, dz = e.goal.z - e.pos.z, dy = e.goal.y - e.pos.y;
      if (e.cfg.fly) return dx * dx + dz * dz + dy * dy < tol * tol * 2.5;
      if (dx * dx + dz * dz < tol * tol && Math.abs(dy) < 1.6) return true;
      return (e.pathDone || e.unreachable) && !e.path && !e.pathPending;
    },

    /** One movement step for a ground unit. */
    stepGround(e, dt) {
      if (!ensureNode(e)) return;
      const grid = G.nav.grid, cfg = e.cfg;
      if (e.pathPending && e.hasGoal && A.pathBudget > 0 && A.now >= e.repathT) plan(e);
      let wx = 0, wz = 0;
      const sp = e.moveSpeed * (e.flinchT > 0 ? 0.35 : 1);
      if (e.hasGoal && e.path && sp > 0) {
        let wp = e.path[e.pathI];
        while (wp) {
          const last = e.pathI === e.path.length - 1, d2 = (wp.x - e.pos.x) ** 2 + (wp.z - e.pos.z) ** 2;
          if (d2 > (last ? 0.03 : 0.16)) break;
          wp = e.path[++e.pathI];
        }
        if (!wp) { e.path = null; e.pathDone = true; }
        else {
          const dx = wp.x - e.pos.x, dz = wp.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
          const v = e.pathI === e.path.length - 1 ? Math.min(sp, d * 6 + 0.4) : sp;
          wx = (dx / d) * v; wz = (dz / d) * v;
        }
      }
      // keep apart from other ground units (and from the player's feet)
      const list = A.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o === e || o.cfg.fly || Math.abs(o.pos.y - e.pos.y) > 1.5) continue;
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, min = cfg.radius + o.cfg.radius + 0.3, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        if (d2 < 1e-5) { const a = (e.uid * 2.399963) % 6.283; wx += Math.cos(a) * 2; wz += Math.sin(a) * 2; continue; }
        const d = Math.sqrt(d2), f = (min - d) / min, big = o.cfg.radius > cfg.radius + 0.05;
        const ro = o.cfg.radius * o.cfg.radius, re = cfg.radius * cfg.radius;
        const push = f * (o.cfg.fixed ? 5 : (3.4 * 2 * ro) / (re + ro));    // the bigger machine gives less ground
        wx += (dx / d) * push; wz += (dz / d) * push;
        const ow = big && o.path ? o.path[o.pathI] : null;
        if (ow) {                                                           // in the way of a bigger machine: step off its line
          let hx = ow.x - o.pos.x, hz = ow.z - o.pos.z; const hl = Math.hypot(hx, hz);
          if (hl > 0.05 && (hx * dx + hz * dz) / hl > 0) {
            hx /= hl; hz /= hl;
            let side = hx * dz - hz * dx;
            if (Math.abs(side) < 0.05) side = e.uid & 1 ? 1 : -1;
            const k = (side > 0 ? 4 : -4) * f;
            wx += -hz * k; wz += hx * k;
          }
        }
      }
      const t = A.target;
      if (t.alive && t.isPlayer && !e.leaping && Math.abs(t.pos.y - e.pos.y) < 1.5) {
        const dx = e.pos.x - t.pos.x, dz = e.pos.z - t.pos.z, min = cfg.radius + 0.55, d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-5) { const d = Math.sqrt(d2), push = ((min - d) / min) * 4; wx += (dx / d) * push; wz += (dz / d) * push; }
      }
      // accelerate toward the wanted velocity
      const ax = wx - e.vel.x, az = wz - e.vel.z, al = Math.hypot(ax, az);
      const k = al > 1e-4 ? Math.min(1, (cfg.accel * dt) / al) : 0;
      e.vel.x += ax * k; e.vel.z += az * k;
      // move, clamped to the nav grid
      const nx = e.pos.x + e.vel.x * dt, nz = e.pos.z + e.vel.z * dt;
      const w = grid.move(e.node, nx, nz, e.size);
      if ((w.x - nx) * e.vel.x < -1e-7) e.vel.x = 0;              // the grid pushed back: that part of the velocity is gone
      if ((w.z - nz) * e.vel.z < -1e-7) e.vel.z = 0;
      e.node = w.node; e.pos.x = w.x; e.pos.z = w.z;
      const ty = grid.heightAt(e.node, e.pos.x, e.pos.z);
      e.pos.y += (ty - e.pos.y) * Math.min(1, dt * 14);
      e.vel.y = 0;
      e.speed = Math.hypot(e.vel.x, e.vel.z);
      // facing
      let want = e.yaw;
      if (e.face) want = Math.atan2(-(e.face.x - e.pos.x), -(e.face.z - e.pos.z));
      else if (e.speed > 0.25) want = Math.atan2(-e.vel.x, -e.vel.z);
      const ny = turnTo(e.yaw, want, cfg.turn * dt);
      e.turn = dt > 0 ? Math.atan2(Math.sin(ny - e.yaw), Math.cos(ny - e.yaw)) / dt : 0;
      e.yaw = ny;
      // stuck / blocked detection
      if (e.hasGoal && e.path && sp > 0.5) {
        e.progT += dt;
        if (e.progT > 1.1) {
          const moved = Math.hypot(e.pos.x - e.progX, e.pos.z - e.progZ);
          e.progT = 0; e.progX = e.pos.x; e.progZ = e.pos.z;
          if (moved < 0.2) {
            e.stuckN++; e.stuckTime += 1.1;
            // a door may have shut in front of us
            const wp = e.path[e.pathI];
            if (wp) {
              _a.set(e.pos.x, e.pos.y + 0.7, e.pos.z); _d.set(wp.x - e.pos.x, 0, wp.z - e.pos.z);
              const len = _d.length();
              if (len > 0.05) { _d.multiplyScalar(1 / len); const h = G.physics.raycast(_a, _d, Math.min(len, 1.6)); if (h && h.dynamic) G.nav.blockAt(h.point); }
            }
            e.repathT = 0; e.pathPending = true; e.path = null;
            if (e.stuckN >= 3) { e.stuck = true; e.stuckN = 0; mover.stop(e); }
          } else { e.stuckN = 0; e.stuckTime = 0; }
        }
      } else { e.progT = 0; e.progX = e.pos.x; e.progZ = e.pos.z; e.stuckTime = 0; }
    },

    /** Coarse step for far-away ground units: slide along the path polyline, no steering. */
    stepFar(e, dt) {
      if (!ensureNode(e)) return;
      const grid = G.nav.grid;
      if (e.pathPending && e.hasGoal && A.pathBudget > 0 && A.now >= e.repathT) plan(e);
      let left = e.moveSpeed * dt;
      e.speed = 0;
      while (left > 0 && e.hasGoal && e.path) {
        const wp = e.path[e.pathI];
        if (!wp) { e.path = null; e.pathDone = true; break; }
        const dx = wp.x - e.pos.x, dz = wp.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d <= left) { e.pos.copy(wp); left -= d; e.pathI++; }
        else { e.pos.x += (dx / d) * left; e.pos.z += (dz / d) * left; e.pos.y += ((wp.y - e.pos.y) * left) / d; e.yaw = Math.atan2(-dx, -dz); left = 0; }
        e.speed = e.moveSpeed;
      }
      const n = grid.nearest(e.pos.x, e.pos.y, e.pos.z, 1.2, e.size);
      if (n >= 0) {                                                          // a pulled path may graze a cell corner: stay inside the cell
        e.node = n;
        const cx = grid.x(n), cz = grid.z(n);
        e.pos.x = Math.min(cx + 0.25, Math.max(cx - 0.25, e.pos.x)); e.pos.z = Math.min(cz + 0.25, Math.max(cz - 0.25, e.pos.z));
      }
      e.vel.set(0, 0, 0);
    },

    /** One flight step for a drone: seek the goal, hold altitude over the floor, steer off obstacles. */
    stepDrone(e, dt) {
      const phys = G.physics, cfg = e.cfg, pos = e.pos;
      if (!phys) return;
      const stun = e.stunT > 0;
      // floor and ceiling under/over the drone (alternating frames)
      e.feel = (e.feel + 1) % 3;
      if (e.feel === 0 || e.floorY === undefined) {
        _a.set(pos.x, pos.y + 0.1, pos.z);
        const h = phys.raycast(_a, DOWN, 40, { staticOnly: true });
        e.floorY = h ? h.point.y : pos.y - 3;
      } else if (e.feel === 1) {
        const h = phys.raycast(pos, UP, 8, { staticOnly: true });
        e.ceilY = h ? h.point.y : Infinity;
      } else {
        // the floor a little way ahead: a wall top, ramp or roof edge the drone is about to cross
        _a.set(pos.x + e.vel.x * 0.5, pos.y + 0.1, pos.z + e.vel.z * 0.5);
        const h = phys.raycast(_a, DOWN, 40, { staticOnly: true });
        e.floorAhead = h ? h.point.y : e.floorY;
      }
      // route: straight when the goal is visible, otherwise along the ground path lifted to hover height
      let gx = pos.x, gy = pos.y, gz = pos.z, sp = stun ? 0 : e.moveSpeed;
      if (e.hasGoal && !stun) {
        gx = e.goal.x; gy = e.goal.y; gz = e.goal.z;
        if (A.now >= e.repathT) {
          e.repathT = A.now + 0.5;
          e.direct = phys.lineOfSight(pos, e.goal);
          if (e.direct) e.path = null;
          else if ((e.pathPending || !e.path) && A.pathBudget > 0 && G.nav?.grid) {
            A.pathBudget--; e.pathPending = false;
            _a.set(pos.x, e.floorY, pos.z); _b.set(e.goal.x, e.goal.y - cfg.hover, e.goal.z);
            const gh = phys.groundAt(e.goal.x, e.goal.z, e.goal.y, 12); if (gh) _b.y = gh.y;
            // routes with room for the rotors first; tight ones only when there is nothing else
            e.path = G.nav.findPath(_a, _b, { size: 2, maxNodes: 16000, weight: 1.5, snap: 5 }) || G.nav.findPath(_a, _b, { size: 1, maxNodes: 16000, partial: true, weight: 1.5, snap: 5 });
            e.pathI = 1;
          }
        }
        if (!e.direct && e.path) {
          let wp = e.path[e.pathI];
          while (wp && (wp.x - pos.x) ** 2 + (wp.z - pos.z) ** 2 < 1.4) wp = e.path[++e.pathI];
          if (wp) { gx = wp.x; gz = wp.z; gy = wp.y + Math.min(cfg.hover, 2.6); }
        }
        else if (!e.direct && pos.y < e.floorY + 12) gy = pos.y + 2;      // no line and no route: try going over
      }
      let dx = gx - pos.x, dy = gy - pos.y, dz = gz - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      const v = dist > 1e-3 ? Math.min(sp, dist * 2.2) / dist : 0;
      let wx = dx * v, wy = dy * v, wz = dz * v;
      // altitude band
      const minY = (stun ? e.floorY + 0.45 : Math.max(e.floorY + 1.5, (e.floorAhead ?? e.floorY) + 1.2)), maxY = e.ceilY - 0.7;
      if (stun) wy = (minY - pos.y) * 3;
      else if (pos.y < minY) wy += (minY - pos.y) * 4;
      if (pos.y > maxY) wy -= (pos.y - maxY) * 5;
      // feelers: straight ahead, then one side per frame
      const hs = Math.hypot(wx, wz);
      if (hs > 0.3) {
        const look = 1.3 + hs * 0.55;
        for (let f = 0; f < 2; f++) {
          const ang = f === 0 ? 0 : e.feel === 0 ? 0.7 : e.feel === 1 ? -0.7 : 0;
          if (f === 1 && ang === 0) break;
          const c = Math.cos(ang), s = Math.sin(ang);
          _d.set((wx * c - wz * s) / hs, 0, (wx * s + wz * c) / hs);
          const h = phys.raycast(pos, _d, look);
          if (!h) continue;
          _n.copy(h.normal); _n.y = 0;
          const nl = _n.length(); if (nl < 0.2) continue;
          _n.multiplyScalar(1 / nl);
          const into = wx * _n.x + wz * _n.z, near = (look - h.distance) / look;
          if (into < 0) { wx -= _n.x * into * (f ? 0.5 : 1); wz -= _n.z * into * (f ? 0.5 : 1); }
          wx += _n.x * near * 3; wz += _n.z * near * 3;
          if (f === 0) {                                          // slide along the wall (a fixed side per drone) and climb if there is room
            const side = e.uid % 2 ? 1 : -1;
            wx += -_n.z * side * near * sp * 0.8; wz += _n.x * side * near * sp * 0.8;
            if (pos.y < maxY - 0.4) wy += near * 3.5;
          }
        }
      }
      // whiskers: four world-axis probes, one per step, each remembering how close its wall is
      const wh = e.wh || (e.wh = new Float32Array(4)), wi = (e.whI = ((e.whI | 0) + 1) & 3);
      _d.set(wi === 0 ? 1 : wi === 2 ? -1 : 0, 0, wi === 1 ? 1 : wi === 3 ? -1 : 0);
      const wall = phys.raycast(pos, _d, 1.2);
      wh[wi] = wall ? (1.2 - wall.distance) / 1.2 : 0;
      wx += (wh[2] - wh[0]) * 5; wz += (wh[3] - wh[1]) * 5;
      if (e.blockedT > 0.12 && pos.y < maxY - 0.3) wy += 3.5;            // something in the way that the probes missed: climb over it
      // drones keep apart too
      const list = A.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o === e || !o.cfg.fly) continue;
        const ox = pos.x - o.pos.x, oy = pos.y - o.pos.y, oz = pos.z - o.pos.z, d2 = ox * ox + oy * oy + oz * oz;
        if (d2 < 3.2 && d2 > 1e-4) { const d = Math.sqrt(d2), p = (1.8 - d) * 2.5; wx += (ox / d) * p; wy += (oy / d) * p * 0.5; wz += (oz / d) * p; }
      }
      const ax = wx - e.vel.x, ay = wy - e.vel.y, az = wz - e.vel.z, al = Math.hypot(ax, ay, az);
      const k = al > 1e-4 ? Math.min(1, (cfg.accel * dt) / al) : 0;
      e.vel.x += ax * k; e.vel.y += ay * k; e.vel.z += az * k;
      // move; never end a step inside geometry
      _a.set(pos.x + e.vel.x * dt, pos.y + e.vel.y * dt, pos.z + e.vel.z * dt);
      const body = cfg.radius * 0.7;                                     // the whiskers keep the rotors off the walls; this only stops the hull
      if (phys.overlapSphere(_a, body)) {
        const r = phys.overlapSphere(pos, body) ? body * 0.4 : body;     // already touching something: let it slide free, just not deeper
        _a.set(pos.x, pos.y + e.vel.y * dt, pos.z);
        if (phys.overlapSphere(_a, r)) { _a.copy(pos); e.vel.y = 0; }
        _b.set(pos.x + e.vel.x * dt, _a.y, pos.z + e.vel.z * dt);
        if (!phys.overlapSphere(_b, r)) _a.copy(_b);
        else if (!phys.overlapSphere(_b.set(pos.x + e.vel.x * dt, _a.y, pos.z), r)) { _a.copy(_b); e.vel.z *= -0.2; }   // slide along the free axis
        else if (!phys.overlapSphere(_b.set(pos.x, _a.y, pos.z + e.vel.z * dt), r)) { _a.copy(_b); e.vel.x *= -0.2; }
        else { e.vel.x *= -0.2; e.vel.z *= -0.2; }
        e.blockedT = Math.min(1.5, (e.blockedT || 0) + dt * 3);
      } else if (e.blockedT > 0) e.blockedT = Math.max(0, e.blockedT - dt);
      pos.copy(_a);
      e.speed = Math.hypot(e.vel.x, e.vel.z);
      let want = e.yaw;
      if (e.face) want = Math.atan2(-(e.face.x - pos.x), -(e.face.z - pos.z));
      else if (e.speed > 0.4) want = Math.atan2(-e.vel.x, -e.vel.z);
      const ny = turnTo(e.yaw, want, cfg.turn * dt);
      e.turn = dt > 0 ? Math.atan2(Math.sin(ny - e.yaw), Math.cos(ny - e.yaw)) / dt : 0;
      e.yaw = ny;
    },

    /** Turrets do not move: turn the head (e.aimYaw) toward e.face at the turret's turn rate. */
    stepFixed(e, dt) {
      if (e.stunT > 0) { e.turn = 0; return; }
      let want = e.aimYaw;
      if (e.face) want = Math.atan2(-(e.face.x - e.pos.x), -(e.face.z - e.pos.z));
      const ny = turnTo(e.aimYaw, want, e.cfg.turn * (e.turnScale || 1) * dt);
      e.turn = dt > 0 ? (ny - e.aimYaw) / dt : 0;
      e.aimYaw = ny; e.speed = 0;
    },
  };
  return mover;
}
