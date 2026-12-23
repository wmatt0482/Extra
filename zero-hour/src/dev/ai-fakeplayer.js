// Dev only: a scripted stand-in for the player, for AI work and tests. The machines fight it exactly as they
// fight G.player (it is seen, heard, shot at and damaged) but it is never assigned to G.player.
// Loaded by src/ai/enemies.js when G.player is missing, or always with ?aifake=1. Reach it as G.aiDev.fake.
//
//   fake.teleport(x, y, z)                 stand somewhere (y snaps to the ground)
//   fake.walk([[x,y,z], ...], speed, loop) walk a route in straight lines (emits footstep noise like the player)
//   fake.crouched / sprinting / flashlight / invulnerable / silent     set directly
//   fake.shoot()                           fire a hitscan shot at the nearest visible machine (emits 'noise' kind 'shot')
//   fake.log                               [{ t, amount, kind, type }] every hit taken;  fake.taken = total
import * as THREE from 'three';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();

/** @param {object} G game context @returns {object} the scripted target */
export function create(G) {
  const marker = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.6, emissive: 0x0a2a55 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.1, 4, 10), mat); body.position.y = 0.9; body.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: 0x9fe4ff })); visor.position.set(0, 1.55, -0.28);
  marker.add(body, visor); marker.name = 'ai-fake-player';
  G.scene.add(marker);

  const fake = {
    isFake: true, pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), eye: new THREE.Vector3(0, 1.65, 0), forward: new THREE.Vector3(0, 0, -1),
    yaw: 0, alive: true, health: 100, maxHealth: 100, crouched: false, sprinting: false, flashlight: false, grounded: true,
    invulnerable: false, silent: false, taken: 0, hits: 0, log: [], marker,
    route: null, routeI: 0, speed: 4.6, loop: false, stepT: 0,
    /** Same signature as G.player.damage. */
    damage(amount, info = {}) {
      if (!fake.alive || !(amount > 0)) return;
      fake.taken += amount; fake.hits++;
      fake.log.push({ t: G.time.now, amount, kind: info.kind || 'energy', type: info.from?.type || null, id: info.from?.id || null });
      if (fake.log.length > 400) fake.log.shift();
      if (fake.invulnerable) return;
      fake.health = Math.max(0, fake.health - amount);
      G.bus.emit('player:damage', { amount, from: info.from?.pos || info.from || null, kind: info.kind || 'energy', shield: 0, health: fake.health, fake: true });
      if (fake.health <= 0) { fake.alive = false; fake.route = null; fake.vel.set(0, 0, 0); marker.rotation.x = -1.4; }
    },
    /** Ray against the body (three stacked spheres): distance or null. Same signature as G.player.hitTest. */
    hitTest(origin, dir, maxDist) {
      const h = fake.crouched ? 1.1 : 1.8, r = 0.38;
      let best = null;
      for (let i = 0; i < 3; i++) {
        const cy = fake.pos.y + r + (h - 2 * r) * (i / 2);
        const ox = origin.x - fake.pos.x, oy = origin.y - cy, oz = origin.z - fake.pos.z;
        const b = ox * dir.x + oy * dir.y + oz * dir.z, c = ox * ox + oy * oy + oz * oz - r * r;
        if (c > 0 && b > 0) continue;
        const disc = b * b - c; if (disc < 0) continue;
        const t = Math.max(0, -b - Math.sqrt(disc));
        if (t <= maxDist && (best === null || t < best)) best = t;
      }
      return best;
    },
    teleport(x, y, z) {
      fake.pos.set(x, y, z); fake.vel.set(0, 0, 0); fake.route = null;
      const g = G.physics?.groundAt?.(x, z, y + 1, 6); if (g) fake.pos.y = g.y;
      fake.sync();
    },
    /** Walk a list of points in order. */
    walk(points, speed = 4.6, loop = false) { fake.route = points.map((p) => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : p.clone())); fake.routeI = 0; fake.speed = speed; fake.loop = loop; },
    stop() { fake.route = null; fake.vel.set(0, 0, 0); },
    /** Back to full health, standing, quiet, at the origin of the log. */
    reset() {
      fake.alive = true; fake.health = 100; fake.crouched = fake.sprinting = fake.flashlight = fake.invulnerable = fake.silent = false;
      fake.taken = 0; fake.hits = 0; fake.log.length = 0; fake.route = null; fake.vel.set(0, 0, 0); marker.rotation.x = 0;
    },
    /** Hitscan shot at the nearest machine in view. Returns the damage result, or null when nothing was hit. */
    shoot(damage = 22) {
      if (!fake.alive || !G.enemies) return null;
      let best = null, bd = Infinity;
      for (const e of G.enemies.list) {
        if (e.friendly) continue;
        _v.set(e.pos.x, e.pos.y + e.cfg.aimY, e.pos.z);
        const d = _v.distanceTo(fake.eye);
        if (d < bd && d < 80 && G.physics.lineOfSight(fake.eye, _v)) { bd = d; best = e; }
      }
      G.bus.emit('noise', { pos: fake.pos, radius: 36, kind: 'shot', source: 'player' });
      if (!best) return null;
      _d.set(best.pos.x, best.pos.y + best.cfg.aimY, best.pos.z).sub(fake.eye).normalize();
      const hit = G.enemies.raycast(fake.eye, _d, 90);
      if (!hit) return null;
      const enemy = hit.enemy, res = G.enemies.damage(enemy, damage * hit.mult, { point: hit.point, dir: _d, weapon: 'sidearm', crit: hit.mult > 1.2 });
      return { enemy, ...res };
    },
    sync() {
      const h = fake.crouched ? 1.0 : 1.65;
      fake.eye.set(fake.pos.x, fake.pos.y + h, fake.pos.z);
      fake.forward.set(-Math.sin(fake.yaw), 0, -Math.cos(fake.yaw));
      marker.position.copy(fake.pos); marker.rotation.y = fake.yaw; marker.scale.y = fake.crouched ? 0.62 : 1;
    },
    /** Called by the enemy system every frame, before the machines think. */
    update(dt) {
      if (fake.alive && fake.route && fake.route.length) {
        const t = fake.route[fake.routeI];
        _e.set(t.x - fake.pos.x, 0, t.z - fake.pos.z);
        const d = _e.length(), sp = fake.speed * (fake.crouched ? 0.52 : fake.sprinting ? 1.6 : 1), stepLen = sp * dt;
        if (d <= stepLen) {
          fake.pos.x = t.x; fake.pos.z = t.z;
          if (++fake.routeI >= fake.route.length) { if (fake.loop) fake.routeI = 0; else { fake.route = null; fake.vel.set(0, 0, 0); } }
        } else {
          _e.multiplyScalar(1 / d);
          fake.vel.set(_e.x * sp, 0, _e.z * sp);
          fake.pos.x += _e.x * stepLen; fake.pos.z += _e.z * stepLen; fake.yaw = Math.atan2(-_e.x, -_e.z);
        }
        const g = G.physics?.groundAt?.(fake.pos.x, fake.pos.z, fake.pos.y + 0.7, 4); if (g) fake.pos.y = g.y;
        fake.stepT -= dt;
        if (fake.stepT <= 0 && !fake.crouched && !fake.silent) { fake.stepT = fake.sprinting ? 0.3 : 0.45; G.bus.emit('noise', { pos: fake.pos, radius: fake.sprinting ? 13 : 7, kind: 'step', source: 'player' }); }
      } else fake.vel.set(0, 0, 0);
      fake.sync();
    },
  };
  fake.sync();
  G.aiDev = G.aiDev || {};
  G.aiDev.fake = fake;
  return fake;
}
