// Shared pooled projectile manager: energy bolts fired by the player (ARC scatter pellets) and by machines.
// Each bolt is swept against the world, the enemies (player-owned) or the player (enemy-owned) every frame,
// applies its damage, emits the canonical hit events and plays impact effects through G.vfx.
//   G.projectiles.spawn({ pos, vel, owner:'player'|'enemy', damage, radius, color, life, gravity, splash:{ radius, damage }, from })
import * as THREE from 'three';

const MAX = 128;

export default {
  name: 'projectiles', always: false,
  /** @param {object} G */
  init(G) {
    const pool = [];
    for (let i = 0; i < MAX; i++) pool.push({ active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), prev: new THREE.Vector3(), origin: new THREE.Vector3(), vis: new THREE.Vector3(), hasVis: false, owner: 'enemy', damage: 0, radius: 0.08, color: 0xff5533, life: 0, age: 0, gravity: 0, splash: null, splashR: 0, splashD: 0, from: null, weapon: null, trail: 1, mult: 1 });
    let live = 0, cursor = 0;
    const _dir = new THREE.Vector3(), _pt = new THREE.Vector3(), _n = new THREE.Vector3(), _tail = new THREE.Vector3(), _e = new THREE.Vector3();
    const worldEvt = { point: _pt, normal: _n, surface: 'concrete', source: 'enemy', weapon: null };
    const enemyEvt = { enemy: null, point: _pt, damage: 0, crit: false, shielded: false, destroyed: false, weapon: null };

    function splash(p, at) {
      const r = p.splashR, dmg = p.splashD;
      G.vfx?.explosion?.(at, r, { color: p.color });
      G.bus.emit('noise', { pos: at, radius: 30, kind: 'explosion' });
      if (p.owner === 'player') {
        const list = G.enemies?.inRadius?.(at, r) || [];
        for (const e of list) {
          const d = e.pos ? e.pos.distanceTo(at) : 0;
          G.enemies.damage(e, dmg * Math.max(0.25, 1 - d / r), { point: at, dir: _dir, weapon: p.weapon, crit: false });
        }
      } else if (G.player?.alive) {
        _e.copy(G.player.pos); _e.y += G.player.height * 0.5;
        const d = _e.distanceTo(at);
        if (d < r && (G.physics?.lineOfSight?.(at, _e) ?? true)) G.player.damage(dmg * Math.max(0.25, 1 - d / r), { from: at, kind: 'splash' });
      }
    }

    function hitEnemy(p, hit) {
      const e = hit.enemy, crit = (hit.mult || 1) > 1.01, before = e.hp;
      const dmg = p.damage * (hit.mult || 1) * p.mult;
      _pt.copy(hit.point);
      G.enemies.damage(e, dmg, { point: _pt, dir: _dir, weapon: p.weapon, crit });
      const dealt = typeof before === 'number' && typeof e.hp === 'number' ? Math.max(0, before - e.hp) : dmg;
      enemyEvt.enemy = e; enemyEvt.damage = dealt; enemyEvt.crit = crit; enemyEvt.shielded = !!e.shielded && dealt <= 0; enemyEvt.destroyed = e.alive === false; enemyEvt.weapon = p.weapon;
      G.bus.emit('hit:enemy', enemyEvt);
      G.weapons?.onProjectileHit?.(enemyEvt);
      _n.copy(_dir).negate();
      G.vfx?.impact?.(_pt, _n, enemyEvt.shielded ? 'shield' : 'robot', { color: p.color, scale: 0.8, decal: false });
    }

    const api = G.projectiles = {
      /** Live projectile count. */
      get count() { return live; },
      /**
       * Fire a bolt.
       * @param {{ pos:THREE.Vector3, vel:THREE.Vector3, owner?:'player'|'enemy', damage?:number, radius?:number, color?:number,
       *   life?:number, gravity?:number, splash?:{ radius:number, damage:number }|null, from?:object, weapon?:string, trail?:number, mult?:number,
       *   visFrom?:THREE.Vector3 }} o  `from`: the shooter (enemy or position) for damage direction. `visFrom`: where the bolt
       *   appears to leave from (a muzzle); the drawn bolt eases from there onto its true path.
       * @returns {object|null} the pooled projectile (do not keep it past its life)
       */
      spawn(o) {
        let p = null;
        for (let i = 0; i < MAX; i++) { const q = pool[(cursor + i) % MAX]; if (!q.active) { p = q; cursor = (cursor + i + 1) % MAX; break; } }
        if (!p) { p = pool[cursor]; cursor = (cursor + 1) % MAX; live--; }      // pool full: recycle the oldest slot
        p.active = true; live++;
        p.pos.copy(o.pos); p.prev.copy(o.pos); p.origin.copy(o.pos); p.vel.copy(o.vel);
        p.owner = o.owner === 'player' ? 'player' : 'enemy';
        p.damage = o.damage ?? 8; p.radius = o.radius ?? 0.08; p.color = o.color ?? (p.owner === 'player' ? 0x5fe0ff : 0xff5a36);
        p.life = o.life ?? 3; p.age = 0; p.gravity = o.gravity ?? 0;
        p.splash = o.splash || null; p.splashR = o.splash?.radius ?? 0; p.splashD = o.splash?.damage ?? 0;
        p.from = o.from || null; p.weapon = o.weapon || null; p.trail = o.trail ?? 1; p.mult = o.mult ?? 1;
        p.hasVis = !!o.visFrom; if (o.visFrom) p.vis.copy(o.visFrom).sub(o.pos);
        return p;
      },
      /** Remove every projectile (session end, respawn). */
      clear() { for (const p of pool) p.active = false; live = 0; },
      pool,
    };

    this.reset = () => api.clear();
    this.start = () => api.clear();
    this.update = (dt, G) => {
      if (!live || dt <= 0) return;
      const phys = G.physics, vfx = G.vfx;
      for (let i = 0; i < MAX; i++) {
        const p = pool[i];
        if (!p.active) continue;
        // the player's own bolts fly on the player's clock so focus does not slow them
        const h = p.owner === 'player' && G.player?.dt ? G.player.dt : dt;
        p.age += h;
        if (p.gravity) p.vel.y -= p.gravity * h;
        const speed = p.vel.length();
        if (speed < 1e-4 || p.age > p.life) { if (p.splash) splash(p, p.pos); p.active = false; live--; continue; }
        const dist = speed * h;
        _dir.copy(p.vel).multiplyScalar(1 / speed);
        p.prev.copy(p.pos);
        let best = dist + p.radius, kind = 0, enemyHit = null;
        const w = phys?.raycast?.(p.pos, _dir, best);
        if (w) { best = w.distance; kind = 1; _pt.copy(w.point); _n.copy(w.normal); worldEvt.surface = w.surface; }
        if (p.owner === 'player') {
          const eh = G.enemies?.raycast?.(p.pos, _dir, best);
          if (eh && eh.distance <= best) { best = eh.distance; kind = 2; enemyHit = eh; }
        } else if (G.player) {
          const d = G.player.hitTest(p.pos, _dir, best);
          if (d !== null && d <= best) { best = d; kind = 3; }
        }
        if (kind === 0) {
          p.pos.addScaledVector(_dir, dist);
        } else {
          p.pos.addScaledVector(_dir, Math.max(0, best - 0.01));
          if (kind === 1) {
            worldEvt.source = p.owner; worldEvt.weapon = p.weapon;
            G.bus.emit('hit:world', worldEvt);
            vfx?.impact?.(_pt, _n, worldEvt.surface, { color: p.color, scale: p.splash ? 1.4 : 0.8, decal: !w.dynamic });
          } else if (kind === 2) hitEnemy(p, enemyHit);
          else {
            const src = p.from?.pos || p.from || p.origin;
            G.player.damage(p.damage, { from: src, kind: 'energy' });
            _n.copy(_dir).negate(); vfx?.sparks?.(p.pos, _n, 6, p.color);
          }
          if (p.splash) splash(p, p.pos);
          p.active = false; live--;
        }
        if (vfx?.streak) {
          const len = Math.min(p.pos.distanceTo(p.origin), Math.max(0.35, speed * 0.022 * p.trail));
          _e.copy(p.pos);
          if (p.hasVis) { const k = 1 - p.age / 0.11; if (k > 0) _e.addScaledVector(p.vis, k); }
          _tail.copy(_e).addScaledVector(_dir, -len);
          vfx.streak(_tail, _e, p.color, p.radius * 2.2);
          vfx.glow?.(_e, p.color, p.radius * 7);
        }
      }
    };
  },
};
