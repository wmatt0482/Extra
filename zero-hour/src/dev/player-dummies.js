// Dev-only target dummies (play.html?dev=1&arena=1&dummies=1). When the enemy AI system is not loaded they
// stand in for G.enemies with the same contract (spawn, list, raycast, damage, inRadius, stun, decrypt...),
// so movement and gunplay can be tested alone. Loaded by the player system, never by main.js.
import * as THREE from 'three';

const TYPES = {
  drone: { hp: 40, r: 0.35, h: 0.5, color: 0xd8d4c8, hover: 2.4, speed: 2.2 },
  hound: { hp: 80, r: 0.4, h: 0.9, color: 0xd8d4c8, speed: 3 },
  trooper: { hp: 120, r: 0.38, h: 1.85, color: 0xe2ded2, speed: 1.6, shoots: true },
  turret: { hp: 100, r: 0.4, h: 1.2, color: 0xbfc3c8, speed: 0, shoots: true },
  aegis: { hp: 300, r: 0.6, h: 2.3, color: 0xc9cdd3, speed: 0.8, shield: true },
};

/** Install the stand-in G.enemies and return its system object. @param {object} G */
export function install(G) {
  const list = [], root = new THREE.Group(); root.name = 'dummies'; G.scene.add(root);
  const bodyGeo = new THREE.CapsuleGeometry(1, 1, 6, 14), headGeo = new THREE.SphereGeometry(1, 16, 12), ringGeo = new THREE.TorusGeometry(1, 0.03, 8, 40);
  const hit = { enemy: null, point: new THREE.Vector3(), distance: 0, part: 'body', mult: 1 };
  const _o = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();
  let nextId = 1;

  function raySphere(o, d, c, r, max) {
    _o.subVectors(c, o); const t = _o.dot(d); if (t < 0) { if (_o.lengthSq() > r * r) return -1; }
    const d2 = _o.lengthSq() - t * t; if (d2 > r * r) return -1;
    const th = Math.sqrt(r * r - d2), t0 = t - th;
    return t0 >= 0 && t0 <= max ? t0 : (t + th >= 0 && t0 < 0 ? 0 : -1);
  }

  const api = {
    list, difficulty: 'standard', dummies: true,
    /** @returns enemy { id, type, pos, hp, maxHp, state, shielded, group, alive } */
    spawn(type, pos, o = {}) {
      const T = TYPES[type] || TYPES.trooper, g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: T.color, roughness: 0.55, metalness: 0.3 });
      const body = new THREE.Mesh(bodyGeo, mat); body.scale.set(T.r, (T.h - 0.45) / 3, T.r); body.position.y = (T.h - 0.45) / 2; body.castShadow = true;
      const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.4, emissive: 0xff3020, emissiveIntensity: 2 })); head.scale.setScalar(0.2); head.position.y = T.h - 0.22;
      g.add(body, head);
      let ring = null;
      if (T.shield) { ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x66d9ff })); ring.scale.setScalar(T.r + 0.35); ring.rotation.x = Math.PI / 2; ring.position.y = T.h * 0.5; g.add(ring); }
      const p = pos.isVector3 ? pos.clone() : new THREE.Vector3(pos[0], pos[1], pos[2]);
      if (T.hover) p.y += T.hover;
      g.position.copy(p); root.add(g);
      const e = { id: 'dummy' + nextId++, type, pos: p, hp: T.hp, maxHp: T.hp, state: 'patrol', shielded: !!T.shield, group: o.group || 'dummies', alive: true,
        _T: T, _g: g, _mat: mat, _ring: ring, _home: p.clone(), _axis: o.axis || 'x', _span: o.span ?? 2.5, _phase: Math.random() * 6, _stun: 0, _decrypt: 0, _flash: 0, _shot: 1 + Math.random() * 2, _respawn: o.respawn ?? 3, _dead: 0, _fire: o.fire !== false };
      list.push(e); G.bus.emit('enemy:spawn', { enemy: e, type, pos: p });
      return e;
    },
    alive(group) { let n = 0; for (const e of list) if (e.alive && (!group || e.group === group)) n++; return n; },
    clear(group) { for (let i = list.length - 1; i >= 0; i--) if (!group || list[i].group === group) { root.remove(list[i]._g); list.splice(i, 1); } },
    /** Nearest dummy along a ray. Head shots are weak points (x2). Object reused. */
    raycast(origin, dir, maxDist = 500) {
      let best = maxDist, found = null, part = 'body', mult = 1;
      for (const e of list) {
        if (!e.alive) continue;
        const T = e._T;
        _c.copy(e.pos); _c.y += T.h - 0.22;
        let t = raySphere(origin, dir, _c, 0.2, best);
        if (t >= 0 && t < best) { best = t; found = e; part = 'head'; mult = 2; }
        // body: a stack of spheres up the capsule
        const n = Math.max(1, Math.ceil((T.h - 0.45) / T.r));
        for (let i = 0; i < n; i++) {
          _c.copy(e.pos); _c.y += T.r + ((T.h - 0.45 - 2 * T.r) * i) / Math.max(1, n - 1);
          t = raySphere(origin, dir, _c, T.r, best);
          if (t >= 0 && t < best) { best = t; found = e; part = 'body'; mult = 1; }
        }
      }
      if (!found) return null;
      hit.enemy = found; hit.distance = best; hit.point.copy(origin).addScaledVector(dir, best); hit.part = part; hit.mult = mult;
      return hit;
    },
    inRadius(pos, r) { return list.filter((e) => e.alive && e.pos.distanceTo(pos) <= r + e._T.r); },
    damage(e, amount, o = {}) {
      if (!e || !e.alive) return;
      if (e.shielded) { e._flash = 0.1; return; }
      e.hp = Math.max(0, e.hp - amount); e._flash = 0.12;
      G.bus.emit('enemy:damaged', { enemy: e, type: e.type, pos: e.pos, group: e.group });
      if (e.hp <= 0) {
        e.alive = false; e.state = 'offline'; e._g.visible = false; e._dead = e._respawn;
        _v.copy(e.pos); _v.y += e._T.h * 0.5;
        G.vfx?.explosion?.(_v, 1.6, { color: 0xffa040 }); G.vfx?.debris?.(_v, 10, 'robot');
        G.bus.emit('enemy:destroyed', { enemy: e, type: e.type, pos: e.pos, group: e.group });
      }
    },
    stun(e, s) { if (e) e._stun = Math.max(e._stun, s); },
    decrypt(e, s) { if (e && e._T.shield) { e._decrypt = Math.max(e._decrypt, s); e.shielded = false; if (e._ring) e._ring.visible = false; G.bus.emit('enemy:shield', { enemy: e, up: false, pos: e.pos }); } },
    hack(e, s) { api.stun(e, s); },
    shieldedTarget() { for (const e of list) if (e.alive && e.shielded) return e; return null; },
  };
  G.enemies = api;

  const sys = {
    name: 'player-dummies', always: false,
    update(dt) {
      const P = G.player, t = G.time.now;
      for (const e of list) {
        if (!e.alive) { if (e._respawn > 0) { e._dead -= dt; if (e._dead <= 0) { e.alive = true; e.hp = e.maxHp; e.state = 'patrol'; e._g.visible = true; e.shielded = !!e._T.shield; if (e._ring) e._ring.visible = true; } } continue; }
        if (e._stun > 0) { e._stun -= dt; e.state = 'stunned'; } else {
          e.state = 'patrol';
          const s = Math.sin(e._phase + t * (e._T.speed / Math.max(0.5, e._span))) * e._span;
          if (e._axis === 'x') e.pos.x = e._home.x + s; else e.pos.z = e._home.z + s;
          if (e._T.hover) e.pos.y = e._home.y + Math.sin(t * 1.7 + e._phase) * 0.25;
        }
        if (e._decrypt > 0) { e._decrypt -= dt; if (e._decrypt <= 0) { e.shielded = true; if (e._ring) e._ring.visible = true; G.bus.emit('enemy:shield', { enemy: e, up: true, pos: e.pos }); } }
        e._g.position.copy(e.pos);
        if (e._flash > 0) { e._flash -= dt; e._mat.emissive.setHex(e._flash > 0 ? 0x66ccff : 0x000000); e._mat.emissiveIntensity = 1.5; }
        if (e._T.shoots && e._fire && P && P.alive && e._stun <= 0 && api.fire) {
          e._shot -= dt;
          if (e._shot <= 0) {
            e._shot = 1.6;
            _c.copy(e.pos); _c.y += e._T.h * 0.8; _d.copy(P.pos); _d.y += P.height * 0.6; _d.sub(_c);
            const dist = _d.length(); if (dist < 45 && G.physics.lineOfSight(_c, _v.copy(P.pos).setY(P.pos.y + P.height * 0.6))) {
              _d.multiplyScalar(1 / dist); _c.addScaledVector(_d, 0.6);
              G.vfx?.muzzle?.(_c, _d, 0xff5a36, 0.8);
              G.projectiles?.spawn({ pos: _c, vel: _v.copy(_d).multiplyScalar(26), owner: 'enemy', damage: 8, color: 0xff5a36, life: 3, from: e });
              G.bus.emit('enemy:fire', { enemy: e, type: e.type, pos: _c });
            }
          }
        }
      }
    },
    reset() { api.clear(); },
  };
  /** Dummies only shoot back when asked (tests turn it on): G.enemies.fire = true, or ?dummies=fire. */
  api.fire = G.params?.get('dummies') === 'fire';

  // a small range in front of the arena spawn
  if (G.state.arena) {
    api.spawn('trooper', [-4, 0, 21], { span: 1.5 }); api.spawn('trooper', [0, 0, 20], { span: 0 }); api.spawn('trooper', [4, 0, 21], { span: 1.5 });
    api.spawn('hound', [-9, 0, 24], { axis: 'z', span: 3 }); api.spawn('drone', [8, 0, 20], { span: 3 });
    api.spawn('aegis', [13, 0, 24], { span: 0 }); api.spawn('turret', [-14, 0, 18], { span: 0 });
    api.spawn('trooper', [23, 0, -30], { span: 1 }); api.spawn('trooper', [23, 0, -40], { span: 0 });
    for (let i = 0; i < 3; i++) api.spawn('trooper', [-2 + i * 2, 0, -20], { span: 0, group: 'row' });
  }
  return sys;
}
