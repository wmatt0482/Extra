// Dev-only stand-ins for peers that have not landed yet (play.html?dev=1&standins=1). Loaded by the campaign
// system, never by main.js. Each one is installed only when the real system is missing, and implements just
// enough of docs/CONTRACTS.md (5.7, 5.9) for the campaign tests and for trying a mission by hand:
//   G.player   walks, jumps, takes damage, goes down, snapshot / restore
//   G.weapons  owned list, ammunition counts, hitscan fire against G.enemies
//   G.enemies  box-and-sphere dummies with hp, groups, raycast, damage, 'enemy:destroyed'
//   G.world.spawns('ambient.arena') in the arena, for the ambient patrol rules
// standins=2 makes the dummies approach and zap the player; standins=1 keeps them passive (tests).
import * as THREE from 'three';

const HP = { drone: 40, hound: 80, trooper: 120, turret: 100, aegis: 300 };

function installPlayer(G) {
  const look = { dx: 0, dy: 0 }, mv = { x: 0, y: 0 };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), out = new THREE.Vector3();
  const P = {
    standin: true, pos: new THREE.Vector3(0, 0, 30), vel: new THREE.Vector3(), yaw: 0, pitch: 0, eye: new THREE.Vector3(), forward: new THREE.Vector3(0, 0, -1),
    health: 100, maxHealth: 100, shield: 100, maxShield: 100, alive: true, grounded: true, crouched: false, sprinting: false, ads: 0, surface: 'concrete', control: true, stats: {},
    teleport(pos, yaw) { P.pos.copy(pos); if (yaw != null) P.yaw = yaw; P.vel.set(0, 0, 0); sync(); },
    damage(amount, o = {}) {
      if (!P.alive) return;
      const s = Math.min(P.shield, amount); P.shield -= s; P.health = Math.max(0, P.health - (amount - s));
      G.bus.emit('player:damage', { amount, from: o.from || null, kind: o.kind || 'hit', shield: P.shield, health: P.health });
      if (P.health <= 0) { P.alive = false; G.bus.emit('player:down', { pos: P.pos.clone() }); }
    },
    heal(n) { const h = P.health; P.health = Math.min(P.maxHealth, P.health + n); G.bus.emit('player:heal', { amount: P.health - h, kind: 'health' }); },
    addShield(n) { const s = P.shield; P.shield = Math.min(P.maxShield, P.shield + n); G.bus.emit('player:heal', { amount: P.shield - s, kind: 'shield' }); },
    setControl(v) { P.control = !!v; },
    hitTest() { return null; },
    snapshot() { return { pos: P.pos.toArray(), yaw: P.yaw, pitch: P.pitch, health: P.health, shield: P.shield }; },
    restore(o) { if (!o) return; P.pos.fromArray(o.pos); P.yaw = o.yaw || 0; P.pitch = o.pitch || 0; P.health = o.health > 0 ? o.health : P.maxHealth; P.shield = o.shield ?? P.maxShield; P.alive = true; P.vel.set(0, 0, 0); sync(); },
  };
  function sync() {
    P.eye.set(P.pos.x, P.pos.y + 1.65, P.pos.z);
    P.forward.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
    const cam = G.camera; if (cam && !G.params.has('fly')) { cam.position.copy(P.eye); cam.rotation.set(P.pitch, P.yaw, 0); }
  }
  G.player = P;
  G.loop.add({
    name: 'standin-player',
    start(G2, opts) {
      P.health = P.maxHealth; P.shield = P.maxShield; P.alive = true; P.control = true;
      const at = G.world?.anchor?.('arena.spawn') || G.world?.anchor?.('m1.start');
      if (at) P.teleport(at.pos, at.yaw || 0);
      if (opts?.spawn?.length >= 3) P.teleport(new THREE.Vector3(...opts.spawn), 0);
    },
    update(dt) {
      const inp = G.input; inp.look(look);
      if (!P.alive) { sync(); return; }
      if (P.control && inp.locked) { P.yaw -= look.dx * 0.0022; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - look.dy * 0.0022)); }
      if (P.control) inp.move(mv); else mv.x = mv.y = 0;
      P.sprinting = P.control && inp.down('sprint') && mv.y > 0;
      const sp = P.sprinting ? 7.4 : 4.6, len = Math.hypot(mv.x, mv.y) || 1;
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
      P.vel.x = ((fx * mv.y + rx * mv.x) / len) * sp; P.vel.z = ((fz * mv.y + rz * mv.x) / len) * sp;
      if (P.grounded && P.control && inp.pressed('jump')) { P.vel.y = 6.8; P.grounded = false; G.bus.emit('player:jump', { pos: P.pos }); }
      P.vel.y -= 20 * dt;
      P.pos.addScaledVector(P.vel, dt);
      const ph = G.physics;
      if (ph?.ready) {
        // sides: a capsule lifted by a step height, so stairs and kerbs do not block
        a.set(P.pos.x, P.pos.y + 0.9, P.pos.z); b.set(P.pos.x, P.pos.y + 1.45, P.pos.z);
        ph.resolveCapsule(a, b, 0.35, out); P.pos.x += out.x; P.pos.z += out.z;
        const g = ph.groundAt(P.pos.x, P.pos.z, P.pos.y + 0.6, 40);
        if (g && P.vel.y <= 0 && P.pos.y <= g.y + 0.02) { P.pos.y = g.y; P.vel.y = 0; P.grounded = true; P.surface = g.surface; }
        else if (g && P.grounded && P.pos.y - g.y < 0.4 && P.vel.y <= 0) { P.pos.y = g.y; P.vel.y = 0; }
        else P.grounded = false;
        if (P.pos.y < -30) { P.pos.set(0, 0.2, 30); P.vel.set(0, 0, 0); }
      } else if (P.pos.y <= 0) { P.pos.y = 0; P.vel.y = 0; P.grounded = true; }
      sync();
    },
  });
}

function installWeapons(G) {
  const defs = {
    sidearm: { id: 'sidearm', name: 'VOLT-9', magSize: 12, damage: 22, unlimited: true },
    carbine: { id: 'carbine', name: 'PULSE', magSize: 30, damage: 13 },
    scatter: { id: 'scatter', name: 'ARC', magSize: 6, damage: 72 },
    lance: { id: 'lance', name: 'RAIL', magSize: 4, damage: 120 },
  };
  let st = {}, cur = null;
  const W = {
    standin: true, defs, owned: [], spread: 0,
    get current() { if (!cur) return null; const d = defs[cur], s = st[cur]; return { id: cur, name: d.name, ammo: s.ammo, magSize: d.magSize, reserve: d.unlimited ? Infinity : s.reserve, reloading: false, heat: 0 }; },
    has: (id) => !!st[id],
    give(id) { if (!defs[id] || st[id]) return; st[id] = { ammo: defs[id].magSize, reserve: defs[id].unlimited ? 0 : defs[id].magSize }; W.owned.push(id); if (!cur) cur = id; G.bus.emit('weapon:switch', { id: cur }); },
    equip(id) { if (st[id]) { cur = id; G.bus.emit('weapon:switch', { id }); } },
    addAmmo(id, n) { if (st[id] && !defs[id].unlimited) st[id].reserve += n; },
    reserveOf: (id) => (st[id] ? (defs[id].unlimited ? Infinity : st[id].reserve) : 0),
    snapshot: () => ({ st: JSON.parse(JSON.stringify(st)), cur }),
    restore(o) { st = JSON.parse(JSON.stringify(o?.st || {})); cur = o?.cur || null; W.owned.length = 0; W.owned.push(...Object.keys(st)); },
  };
  G.weapons = W;
  G.loop.add({
    name: 'standin-weapons',
    start(G2, opts) { if (!opts?.continue && !G.params.has('continue')) { st = {}; cur = null; W.owned.length = 0; } },
    update() {
      const inp = G.input, p = G.player;
      if (!cur || !p || p.alive === false) return;
      for (let i = 0; i < 4; i++) if (inp.pressed('weapon' + (i + 1)) && W.owned[i]) W.equip(W.owned[i]);
      const s = st[cur], d = defs[cur];
      if (inp.pressed('reload') && s.ammo < d.magSize) { const need = d.magSize - s.ammo, take = d.unlimited ? need : Math.min(need, s.reserve); s.ammo += take; if (!d.unlimited) s.reserve -= take; G.bus.emit('weapon:reloaded', { id: cur }); }
      if (inp.pressed('fire')) {
        if (s.ammo <= 0) { G.bus.emit('weapon:empty', { id: cur }); return; }
        s.ammo--;
        G.bus.emit('weapon:fire', { id: cur, pos: p.eye, dir: p.forward, overcharged: false });
        const hit = G.enemies?.raycast?.(p.eye, p.forward, 90);
        if (hit) { G.enemies.damage(hit.enemy, d.damage, { point: hit.point, dir: p.forward, weapon: cur }); G.bus.emit('hit:enemy', { enemy: hit.enemy, point: hit.point, damage: d.damage, crit: false, shielded: false, destroyed: !hit.enemy.alive }); }
      }
    },
  });
}

function installEnemies(G, hostile) {
  const list = [], root = new THREE.Group(); root.name = 'standin-enemies';
  const body = new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.6, metalness: 0.3 }), eye = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const geo = { drone: new THREE.SphereGeometry(0.35, 12, 8), hound: new THREE.BoxGeometry(0.5, 0.7, 1.1), trooper: new THREE.BoxGeometry(0.6, 1.8, 0.5), turret: new THREE.CylinderGeometry(0.4, 0.5, 1.1, 10), aegis: new THREE.BoxGeometry(1.2, 2.4, 1.0) };
  const bar = new THREE.BoxGeometry(0.4, 0.06, 0.06);
  const height = { drone: 0, hound: 0.35, trooper: 0.9, turret: 0.55, aegis: 1.2 };
  const _c = new THREE.Vector3(), _hit = { enemy: null, point: new THREE.Vector3(), distance: 0, part: 'body', mult: 1 };
  let n = 1;
  function drop(e) { root.remove(e.mesh); const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); }
  const E = {
    standin: true, list, difficulty: 'standard',
    spawn(type, pos, o = {}) {
      if (!root.parent) G.scene?.add(root);
      const mesh = new THREE.Mesh(geo[type] || geo.trooper, body); const s = new THREE.Mesh(bar, eye); s.position.set(0, 0.1, -0.36); mesh.add(s); mesh.castShadow = true;
      const e = { id: n++, type, pos: Array.isArray(pos) ? new THREE.Vector3(pos[0], pos[1], pos[2]) : new THREE.Vector3().copy(pos), hp: HP[type] || 60, maxHp: HP[type] || 60, state: 'patrol', shielded: false, group: o.group || null, alive: true, friendly: !!o.friendly, mesh, cool: 1 + Math.random(), patrol: o.patrol || [] };
      mesh.position.copy(e.pos).setY(e.pos.y + (height[type] ?? 0.9)); mesh.rotation.y = o.yaw || 0; root.add(mesh);
      list.push(e);
      G.bus.emit('enemy:spawn', { enemy: e, type, pos: e.pos });
      return e;
    },
    alive(group) { let c = 0; for (const e of list) if (e.alive && (group == null || e.group === group)) c++; return c; },
    clear(group) { for (let i = list.length - 1; i >= 0; i--) if (group == null || list[i].group === group) { list[i].alive = false; drop(list[i]); } },
    raycast(origin, dir, maxDist = 100) {
      let best = null, bd = maxDist;
      for (const e of list) {
        if (!e.alive) continue;
        _c.copy(e.mesh.position).sub(origin);
        const t = _c.dot(dir); if (t < 0 || t > bd) continue;
        const d2 = _c.lengthSq() - t * t, r = e.type === 'aegis' ? 1.1 : e.type === 'drone' ? 0.5 : 0.8;
        if (d2 > r * r) continue;
        best = e; bd = t;
      }
      if (!best) return null;
      _hit.enemy = best; _hit.distance = bd; _hit.point.copy(origin).addScaledVector(dir, bd);
      return _hit;
    },
    inRadius(pos, r) { return list.filter((e) => e.alive && e.pos.distanceTo(pos) <= r); },
    damage(e, amount) {
      if (!e || !e.alive) return;
      e.hp -= amount;
      G.bus.emit('enemy:damaged', { enemy: e, type: e.type, pos: e.pos, group: e.group });
      if (e.hp <= 0) { e.alive = false; e.state = 'offline'; drop(e); G.bus.emit('enemy:destroyed', { enemy: e, type: e.type, pos: e.pos, group: e.group }); }
    },
    stun() {}, decrypt() {}, hack() {}, shieldedTarget: () => null,
  };
  G.enemies = E;
  G.loop.add({
    name: 'standin-enemies',
    reset() { E.clear(); },
    update(dt) {
      const p = G.player;
      for (const e of list) {
        e.mesh.rotation.y += dt * (e.type === 'drone' ? 2 : 0.4);
        if (!hostile || !p || p.alive === false || e.friendly) continue;
        const d = e.pos.distanceTo(p.pos);
        if (d < 26 && d > 6 && e.type !== 'turret') { _c.copy(p.pos).sub(e.pos).setY(0).normalize(); e.pos.addScaledVector(_c, dt * 1.6); e.mesh.position.x = e.pos.x; e.mesh.position.z = e.pos.z; }
        e.cool -= dt;
        if (d < 16 && e.cool <= 0) { e.cool = 1.4; p.damage(e.type === 'hound' ? 9 : 5, { from: e.pos, kind: 'shot' }); G.bus.emit('enemy:fire', { enemy: e, type: e.type, pos: e.pos }); }
      }
    },
  });
}

/** Install whichever stand-ins are needed. Called from the campaign system's init when the URL has `standins`. */
export function install(G, C) {
  const made = [];
  if (!G.player) { installPlayer(G); made.push('player'); }
  if (!G.weapons) { installWeapons(G); made.push('weapons'); }
  if (!G.enemies) { installEnemies(G, G.params.get('standins') === '2'); made.push('enemies'); }
  G.loop.add({
    name: 'standin-world',
    ready() {
      if (!G.state.arena || !G.world) return;
      // two hidden corners of the arena (behind the tower, inside the walled lane) for the ambient patrol rules
      const pts = { 'ambient.arena': [{ group: 'ambient.arena', type: 'drone', pos: new THREE.Vector3(40, 2, 20), yaw: 0, patrol: ['arena.east'] },
        { group: 'ambient.arena', type: 'hound', pos: new THREE.Vector3(23, 0, -30), yaw: 0, patrol: ['arena.lane', 'arena.north'] }, { group: 'ambient.arena', type: 'trooper', pos: new THREE.Vector3(23, 0, -38), yaw: 0, patrol: [] }] };
      const prev = G.world.spawns;
      G.world.spawns = (group) => pts[group] || prev?.(group) || [];
      C?.ambient?.refresh();
      console.info('[standins] arena spawn points for ambient.arena');
    },
  });
  console.info('[standins] installed:', made.join(', ') || 'none (real systems present)');
}
