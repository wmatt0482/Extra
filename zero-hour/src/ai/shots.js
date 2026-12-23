// Ranged attacks: the wind-up / burst sequencer every shooting machine shares, the aim model, and a small
// projectile pool used when G.projectiles is not there (or the target is not the real player: a hacked unit
// shooting other machines, or the scripted test target).
//
// Fairness rules, all here:
//  - every attack starts with a wind-up (laser sight + glowing muzzle + an 'enemy:windup' event for audio);
//  - the aim point chases the target with lag and settles before the shot, so moving after the beam settles dodges it;
//  - aim always carries an angular error (scaled by difficulty and target speed) and leads only partly.
import * as THREE from 'three';

const _o = new THREE.Vector3(), _dir = new THREE.Vector3(), _vel = new THREE.Vector3(), _des = new THREE.Vector3(), _pt = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3();
const BALL = new THREE.SphereGeometry(1, 8, 6);
const RAD = Math.PI / 180;

/** @param {object} A shared AI context */
export function createShots(A) {
  const G = A.G;
  const pool = [];
  let live = 0;
  const gauss = () => (A.rnd() + A.rnd() + A.rnd() - 1.5) * 1.15;
  const worldEvt = { point: _pt, normal: _n, surface: 'concrete', source: 'enemy', weapon: null };

  /** World position of the muzzle the next shot leaves from. */
  function muzzle(e, out) {
    const ms = e.robot.muzzles;
    if (ms && ms.length) { A.syncRoot(e); const m = ms[e.shotN % ms.length]; m.updateWorldMatrix(true, false); return out.setFromMatrixPosition(m.matrixWorld); }
    const f = e.cfg.fixed ? e.aimYaw : e.yaw;
    return out.set(e.pos.x - Math.sin(f) * e.cfg.radius, e.pos.y + e.cfg.aimY, e.pos.z - Math.cos(f) * e.cfg.radius);
  }
  /** Where the unit wants its shot to go right now: target (or last known position), partial lead, plus its aim error. */
  function desiredAim(e, t, out) {
    const w = e.cfg.weapon, h = w.kind === 'orb' ? 0.2 : t.aimY;
    if (!t.isPlayer) A.bodyPoint(t, out);                                  // machine against machine: straight at the hull
    else if (e.sees || !e.hasLkp) out.set(t.pos.x, t.pos.y + h, t.pos.z); else out.set(e.lkp.x, e.lkp.y + h, e.lkp.z);
    const dx = out.x - e.pos.x, dz = out.z - e.pos.z, dist = Math.hypot(dx, dz) || 1;
    if (e.sees) {
      const lead = Math.min(1.2, dist / (e.atkKind === 'lob' ? 14 : w.speed)) * (t.isPlayer ? A.diff.lead : 1);   // fairness is for the player only
      out.x += t.vel.x * lead; out.z += t.vel.z * lead;
    }
    out.x += (-dz / dist) * e.errX * dist; out.z += (dx / dist) * e.errX * dist; out.y += e.errY * dist;
    return out;
  }
  function spawnLocal(e, t, pos, vel, dmg, w, gravity, splash) {
    let p = null;
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) { p = pool[i]; break; }
    if (!p) {
      if (pool.length >= 72) return;
      p = { active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), mesh: new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: 0xff5a36, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })) };
      p.mesh.renderOrder = 4; G.scene.add(p.mesh); pool.push(p);
    }
    p.active = true; live++;
    p.pos.copy(pos); p.vel.copy(vel); p.dmg = dmg; p.gravity = gravity; p.splashR = splash || 0; p.age = 0; p.life = w.range / Math.max(6, w.speed) + 1.2;
    p.shooter = e; p.target = t; p.radius = w.radius; p.weapon = e.type;
    p.mesh.material.color.setHex(e.friendly ? 0x45d4ff : w.color); p.mesh.visible = true; p.mesh.position.copy(pos);
  }
  function explode(p, at) {
    const r = p.splashR, t = p.target;
    G.vfx?.explosion?.(at, r, { color: p.mesh.material.color.getHex() });
    G.bus.emit('noise', { pos: at, radius: 30, kind: 'explosion', source: 'enemy' });
    const dmg = p.shooter.cfg.dmg;
    if (t.isPlayer) {
      if (!t.alive) return;
      _c.set(t.pos.x, t.pos.y + t.eyeY * 0.5, t.pos.z);
      const d = _c.distanceTo(at);
      if (d < r && G.physics.lineOfSight(at, _c)) t.ref.damage?.(dmg * A.diff.dmg * Math.max(0.25, 1 - d / r), { from: at, kind: 'splash' });
    } else {
      for (const o of A.list) if (o.alive && o.friendly !== p.shooter.friendly && o.pos.distanceTo(at) < r + o.cfg.radius) A.api.damage(o, dmg * 1.6 * Math.max(0.25, 1 - o.pos.distanceTo(at) / (r + o.cfg.radius)), { point: at, source: p.shooter, weapon: p.weapon });
    }
  }
  function fire(e, t, origin) {
    const w = e.cfg.weapon, cfg = e.cfg;
    _dir.copy(e.aimPoint).sub(origin);
    const dist = _dir.length() || 1;
    _dir.multiplyScalar(1 / dist);
    let gravity = 0;
    if (e.atkKind === 'lob') {
      gravity = w.lobGravity;
      const dxz = Math.hypot(e.aimPoint.x - origin.x, e.aimPoint.z - origin.z), T = Math.min(2.2, Math.max(0.8, dxz / 14));
      _vel.set((e.aimPoint.x - origin.x) / T, (e.aimPoint.y - origin.y + 0.5 * gravity * T * T) / T, (e.aimPoint.z - origin.z) / T);
    } else {
      const j = e.sigma * 0.3;
      _dir.x += gauss() * j; _dir.y += gauss() * j * 0.6; _dir.z += gauss() * j; _dir.normalize();
      _vel.copy(_dir).multiplyScalar(w.speed);
    }
    const dmg = w.splash ? 0 : cfg.dmg * (t.isPlayer ? A.diff.dmg : 1.6);
    if (t.isPlayer && t.ref === G.player && G.projectiles?.spawn && !e.friendly) {
      G.projectiles.spawn({ pos: origin, vel: _vel, owner: 'enemy', damage: dmg, radius: w.radius, color: w.color, life: w.range / Math.max(6, w.speed) + 1.2, gravity,
        splash: w.splash ? { radius: w.splash, damage: cfg.dmg * A.diff.dmg } : null, from: e, weapon: e.type });
    } else spawnLocal(e, t, origin, _vel, dmg, w, gravity, w.splash);
    e.shotN++; e.lastFireT = A.now;
    e.robot.recoil?.();
    A.emit('enemy:fire', e);
  }

  const shots = {
    muzzle, desiredAim,
    /** Live fallback projectiles. */
    get count() { return live; },
    /**
     * Start a telegraphed ranged attack. kind: 'burst' (trooper, drone), 'stream' (turret), 'orb' or 'lob' (aegis).
     * @param {{ windup?:number, sloppy?:number }} [opts] sloppy multiplies the aim error (firing on the move)
     */
    begin(e, kind, opts = {}) {
      const w = e.cfg.weapon, t = e.target;
      e.atk = 'windup'; e.atkKind = kind; e.blindT = 0;
      e.atkDur = e.atkT = (opts.windup ?? w.windup) * A.diff.windup;
      const ts = t ? Math.hypot(t.vel.x, t.vel.z) : 0;
      e.sigma = t && !t.isPlayer ? w.spread * RAD * 0.5 : w.spread * RAD * A.diff.aim * (1 + Math.min(1, ts / 6) * 0.6) * (opts.sloppy || 1) * (A.mercy ? 1.3 : 1);
      e.errX = gauss() * e.sigma; e.errY = gauss() * e.sigma * 0.5;
      if (Math.abs(e.errX) < e.sigma * 0.2) e.errX = (e.errX < 0 ? -1 : 1) * e.sigma * 0.2;          // never a perfect bead
      if (t) { desiredAim(e, t, _des); if (!e.aimInit || kind === 'lob') { e.aimPoint.copy(_des); e.aimInit = true; } }
      if (kind === 'lob' && t) { e.aimPoint.y -= 0.2; e.ring = A.fx.ring(e.aimPoint, w.splash, e.atkDur + 1.2, w.color); }
      e.robot.setState('aim');
      A.emit('enemy:servo', e);
      G.bus.emit('enemy:windup', { enemy: e, type: e.type, pos: e.pos, kind, duration: e.atkDur });
    },
    /** Abort an attack in progress (stagger, stun, target lost). */
    cancel(e, cooldown = 0.7) {
      if (!e.atk) return;
      e.atk = null; e.cooldown = Math.max(e.cooldown, cooldown);
      if (e.ring) { e.ring.cancel(); e.ring = null; }
      A.fx.hide(e); A.squads.release(e);
      if (e.alive) e.robot.setState(e.state === 'combat' ? 'combat' : 'idle');
    },
    /** Per-frame: advance one unit's wind-up or burst. */
    update(e, dt) {
      const t = e.target, w = e.cfg.weapon;
      if (!t || !t.alive || !e.alive) { shots.cancel(e); return; }
      if (e.atkKind !== 'lob') {
        if (!e.sees) { e.blindT += dt; if (e.blindT > 0.45 && e.atk === 'windup') { shots.cancel(e, 0.4); return; } } else e.blindT = 0;
        if (e.atk === 'burst' && e.atkKind === 'stream') { const k = Math.exp(-1.2 * dt); e.errX *= k; e.errY *= k; }   // a stream walks onto its target
        if (e.atk === 'windup' || e.atkKind === 'stream') {
          desiredAim(e, t, _des);
          const settle = t.isPlayer ? A.diff.settle : 1;
          const lam = e.atk === 'burst' ? 1.2 + 3 * settle : (4.5 + 5 * A.diff.lead) * (e.atkT < e.atkDur * 0.3 ? settle : 1);
          if (t.isPlayer) e.aimPoint.lerp(_des, 1 - Math.exp(-lam * dt)); else e.aimPoint.copy(_des);
        }
      }
      muzzle(e, _o);
      if (e.lod < 2) {
        const p = e.atk === 'windup' ? 1 - e.atkT / e.atkDur : 1;
        if (w.kind === 'bolt') A.fx.laser(e, _o, e.aimPoint, p, e.friendly ? 0x35d0ff : 0xff2a1a);
        A.fx.glow(e, _o, p, e.friendly ? 0x45d4ff : w.color, w.kind === 'orb' ? 0.55 : 0.16);
      }
      if (e.atk === 'windup') {
        e.atkT -= dt;
        if (e.atkT > 0) return;
        e.atk = 'burst'; e.shotT = 0;
        e.burstLeft = e.atkKind === 'stream' ? Math.round(e.cfg.fireTime / w.gap) : w.burst;
        e.robot.setState('attack');
      }
      e.shotT -= dt;
      while (e.shotT <= 0 && e.burstLeft > 0) { fire(e, t, _o); e.burstLeft--; e.shotT += Math.max(0.05, w.gap); }
      if (e.burstLeft <= 0) {
        e.atk = null; e.ring = null; e.bursts++;
        e.cooldown = A.rand(w.cooldown[0], w.cooldown[1]) * A.diff.cooldown;
        A.fx.hide(e); A.squads.release(e);
        e.robot.setState(e.state === 'combat' ? 'combat' : 'idle');
      }
    },
    /** Per-frame: move the fallback projectiles. */
    tick(dt) {
      if (!live) return;
      const phys = G.physics;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.gravity) p.vel.y -= p.gravity * dt;
        const speed = p.vel.length(), step = speed * dt;
        let done = p.age > p.life || speed < 1e-3, kind = 0, hitE = null;
        if (!done) {
          _dir.copy(p.vel).multiplyScalar(1 / speed);
          let best = step + p.radius;
          const w = phys?.raycast(p.pos, _dir, best);
          if (w) { best = w.distance; kind = 1; _pt.copy(w.point); _n.copy(w.normal); worldEvt.surface = w.surface; }
          const t = p.target;
          if (t.isPlayer) { const d = t.alive ? t.ref.hitTest?.(p.pos, _dir, best) : null; if (d != null && d <= best) { best = d; kind = 3; } }
          else {
            const h = A.rayEnemies(p.pos, _dir, best, p.shooter);
            if (h) { best = h.distance; kind = 2; hitE = h.enemy; _pt.copy(h.point); }
            else if (t.alive) {                                            // a near miss on the hull it was fired at still counts
              A.bodyPoint(t, _c).sub(p.pos);
              const along = _c.dot(_dir);
              if (along > 0 && along <= best && _c.lengthSq() - along * along < 0.1) { best = along; kind = 2; hitE = t; _pt.copy(p.pos).addScaledVector(_dir, along); }
            }
          }
          if (kind) {
            p.pos.addScaledVector(_dir, Math.max(0, best - 0.01));
            if (kind === 1) { worldEvt.weapon = p.weapon; G.bus.emit('hit:world', worldEvt); G.vfx?.impact?.(_pt, _n, worldEvt.surface, { color: p.mesh.material.color.getHex(), scale: 0.8 }); }
            else if (kind === 2) { if (p.dmg > 0) A.api.damage(hitE, p.dmg, { point: _pt, dir: _dir, source: p.shooter, weapon: p.weapon }); }
            else if (p.dmg > 0) t.ref.damage?.(p.dmg, { from: p.shooter, kind: 'energy' });
            done = true;
          } else p.pos.addScaledVector(_dir, step);
        }
        if (done) { if (p.splashR) explode(p, p.pos); p.active = false; p.mesh.visible = false; live--; continue; }
        p.mesh.position.copy(p.pos);
        p.mesh.scale.setScalar(p.radius * 1.7);
      }
    },
    /** Drop every fallback projectile (session end). */
    clear() { for (const p of pool) { p.active = false; p.mesh.visible = false; } live = 0; },
    dispose() { for (const p of pool) { G.scene.remove(p.mesh); p.mesh.material.dispose(); } pool.length = 0; live = 0; },
  };
  return shots;
}
