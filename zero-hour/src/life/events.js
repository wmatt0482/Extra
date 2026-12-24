// LIFE street events, free roam only, one at a time and well spaced: a Wasp following somebody home, a relief crate a
// patrol is also walking to, a kiosk grille stuck with its keeper inside, and a lost delivery robot. Each pays a
// little, none is needed for anything, and all of them pack up at once when a mission starts.
import * as THREE from 'three';
import { mulberry32, angleDelta } from '../core/util.js';
import { buildKiosk, buildCourier, buildDrop } from './eventprops.js';

const FIRST = 55, PAUSE = 120, GROUP = 'life.event', PAY = { drone: 30, drop: 35, first: 20, shutter: 25, courier: 30 };
/** The people these events are about. */
const LOOKS = { drone: [8101, 8104, 8106].map((seed) => ({ seed, hat: null })), shutter: [8201, 8202, 8203].map((seed) => ({ seed, role: 'sweeper', prop: null })), courier: [8301, 8303, 8305].map((seed) => ({ seed })) };
const V = (p) => new THREE.Vector3(p.x, p.y, p.z), _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** @param {object} G @param {object} L */
export function createEvents(G, L) {
  const rnd = mulberry32(9091), kiosks = [], stats = { started: {}, done: {}, failed: {} }; let S = null, cur = null, wait = FIRST, order = ['shutter', 'courier', 'drone', 'drop'], turn = 0, combat = 'calm', lastKiosk = -1, serial = 0, scout = null, plan = null; const props = { drop: null, courier: null };
  const P = () => G.player?.pos, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), doors = () => L.residents?.doors || [];
  const say = (who, text, priority = 0) => G.radio?.say?.(who, text, { priority, tag: 'life.event' }), voice = (name) => ({ id: 'resident', name, color: '#d5c7a8' }), toast = (text, kind = 'info') => G.bus.emit('ui:toast', { text, kind });
  const pay = (n) => G.economy?.add?.(n, 'street'), sound = (name, pos, o = {}) => { try { G.audio?.play?.(name, { pos: { x: pos.x, y: pos.y + 0.8, z: pos.z }, ...o }); } catch { /* sound is optional */ } };
  const open = () => !!G.player?.pos && G.session?.active && G.state?.mode === 'play' && !G.missions?.active && G.player?.alive !== false && !G.checkpoints?.rebooting;
  const hidden = (p) => { const c = G.camera?.position; if (!c || !G.physics?.ready) return true; return !G.physics.lineOfSight(_v.set(c.x, c.y, c.z), _w.set(p.x, p.y + 1.2, p.z)); };
  const clearEnemies = () => { if (G.enemies?.alive?.(GROUP)) G.enemies.clear(GROUP); };
  const enemiesNear = (p, r) => { let n = 0; for (const e of G.enemies?.list || []) if (e.alive !== false && e.pos && dist(e.pos, p) < r) n++; return n; };
  const way = (a, b) => L.path(a, b, 7000) || null, length = (w) => { let l = 0; for (let i = 1; i < w.length; i++) l += dist(w[i], w[i - 1]); return l; };

  /** Somebody who belongs to an event: a person that walks a list of points. */
  function actor(o) {
    const p = L.people.build(o); L.root.add(p.group); const a = { p, x: 0, y: 0, z: 0, yaw: 0, path: null, k: 0, speed: 1.3, anim: 'idle', opt: {}, gone: false,
      stand(q, yaw = a.yaw) { a.x = q.x; a.y = q.y; a.z = q.z; a.yaw = yaw; a.path = null; }, walk(path, speed) { a.path = path; a.k = 0; a.speed = speed; }, act(name, opt = {}) { a.anim = name; a.opt = opt; },
      update(dt, now) {
        if (a.path) { const w = a.path[a.k], dx = w.x - a.x, dz = w.z - a.z, l = Math.hypot(dx, dz), m = Math.min(l, a.speed * dt); if (l > 1e-4) { a.x += (dx / l) * m; a.z += (dz / l) * m; a.y += (w.y - a.y) * Math.min(1, m / l); a.yaw += angleDelta(a.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 8); } p.walkBy(m, a.speed); if (l - m < 0.08 && ++a.k >= a.path.length) a.path = null; }
        p.setAnim(a.path ? 'idle' : a.anim, a.path ? {} : a.opt); const q = P(); p.lookAt = q && dist(q, a) < 7 ? _w.set(q.x, q.y + 1.6, q.z) : null; p.place(a.x, a.y, a.z, a.yaw); p.visible = !a.gone; p.update(dt, now); if (!a.gone) L.glow.shade(a.x, a.y + 0.022, a.z, 0.36, 0.34, 0, 0.55);
      },
      face(q, dt) { a.yaw += angleDelta(a.yaw, Math.atan2(a.x - q.x, a.z - q.z)) * Math.min(1, dt * 4); }, dispose() { p.dispose(); } };
    return a;
  }
  const inside = (d) => ({ x: d.pos[0] - d.nx * 0.75, y: d.pos[1] + (d.step || 0.02), z: d.pos[2] - d.nz * 0.75 });
  const nearestDoor = (p, max = 45) => { let b = null, bd = max; for (const d of doors()) { const l = dist(d.front, p); if (l < bd) { bd = l; b = d; } } return b; };

  // ---- 1. a Wasp following somebody --------------------------------------------------------------------------
  function drone() {
    if (S.dawn || !G.enemies?.spawn) return null; const p = P(), from = doors().filter((d) => { const l = dist(d.front, p); return l > 18 && l < 46 && !enemiesNear(d.front, 26); }); if (!from.length) return null;
    const a = from[Math.floor(rnd() * from.length)], to = doors().filter((d) => d !== a && dist(d.front, a.front) > 14 && dist(d.front, a.front) < 48); if (!to.length) return null; const b = to[Math.floor(rnd() * to.length)], path = way(a.front, b.front); if (!path || length(path) > 80) return null;
    const who = actor(LOOKS.drone[serial % 3]); who.stand(a.front, a.yaw); who.walk(path.slice(1).map((q) => ({ x: q.x, y: q.y, z: q.z })), 1.7);
    const e = G.enemies.spawn('drone', new THREE.Vector3(a.front.x + a.nx * 2, a.front.y, a.front.z + a.nz * 2), { group: GROUP, patrol: [[a.front.x + 1, a.front.y, a.front.z], [a.front.x - 1, a.front.y, a.front.z]], alert: false }); if (!e) { who.dispose(); return null; }
    let t = 0, state = 'tail', told = false, home = null;
    return {
      id: 'drone', get at() { return who; }, enemy: e, who,
      update(dt, now) {
        t += dt; const q = P(), d = dist(q, who);
        if (state === 'tail') {
          if (e.patrol?.length > 1) { const s = Math.sin(now * 0.5) * 1.8, c = Math.cos(now * 0.5) * 1.8; e.patrol[0].set(who.x + c, who.y, who.z + s); e.patrol[1].set(who.x - c, who.y, who.z - s); if (e.home) e.home.set(who.x, who.y, who.z); }     // it keeps to whoever it is following
          if (!told && d < 34) { told = !!say('JUNO', 'There is a Wasp following somebody on your street. Could you change its mind?') && true; }
          if (!who.path) who.act('duck'); if (e.alive === false || e.hp <= 0) { state = 'safe'; t = 0; who.path = null; }
          else if (t > 100 && d > 30) { say(voice('Passer-by'), 'All right, all right. I am going in.'); return 'failed'; }
        } else {
          if (t < 1.2) who.act('duck'); else if (!home && t < 6.5) { if (d < 14) who.face(q, dt); who.act(t < 3.6 ? 'wave' : 'talk', { speaking: t < 6 }); if (!who.paid) { who.paid = true; pay(PAY.drone); toast(`Wasp driven off · +${PAY.drone} credits`, 'good'); say(voice('Passer-by'), d < 16 ? 'It has been behind me since the bakery. Thank you!' : 'Thank you, whoever you are!'); } }
          else if (!home) { home = nearestDoor(who) || b; const w = L.path(who, home.front); if (w === undefined) { home = null; who.update(dt, now); return null; } who.walk([...(w || [who, home.front]).slice(1).map((o) => ({ x: o.x, y: o.y, z: o.z })), inside(home)], 1.5); } else if (!who.path) return 'done'; else if (who.k >= who.path.length - 1) L.residents.windows.open(home); if (t > 70) return 'done';
        }
        who.update(dt, now); return null;
      },
      end() { who.dispose(); clearEnemies(); },
    };
  }

  // ---- 2. a relief crate ----------------------------------------------------------------------------------------
  function dropSite() {
    const p = P(); for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2, r = 26 + rnd() * 26, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, g = G.physics.groundAt(x, z, 1.2, 2.5); if (!g || g.y > 0.4 || g.y < -0.1) continue;
      _v.set(x, g.y + 1.1, z); if (G.physics.overlapSphere(_v, 0.95) || G.physics.raycast(_v, _w.set(0, 1, 0), 45)) continue; const R = L.traffic?.route; if (R) { const q = R.at(R.nearest(x, z), {}); if (Math.hypot(q.x - x, q.z - z) < 3.2) continue; }
      const w = way({ x: p.x, y: p.y, z: p.z }, { x, y: g.y, z }); return w && length(w) < r * 2.1 ? { x, y: g.y, z } : null;
    } return null;
  }
  function patrolStart(site) {
    const p = P(); for (let i = 0; i < 8; i++) { const a = rnd() * Math.PI * 2, r = 34 + rnd() * 18, q = { x: site.x + Math.cos(a) * r, y: site.y, z: site.z + Math.sin(a) * r }; if (dist(q, p) < 30) continue; const g = G.physics.groundAt(q.x, q.z, 1.2, 2.5); if (!g || g.y > 0.4 || g.y < -0.1) continue; q.y = g.y; if (!hidden(q)) continue; const w = way(q, site); return w && length(w) < 85 ? { q, w } : null; } return null;
  }
  function drop() {
    if (S.dawn || !G.enemies?.spawn || !G.interact?.add || !props.drop) return null; if (plan && (plan.tries++ > 12 || dist(plan.site, P()) > 60)) plan = null; if (!plan) { const at = dropSite(); if (at) plan = { site: at, tries: 0 }; return null; }
    const site = plan.site, start = patrolStart(site); if (!start) return null; plan = null;
    const m = props.drop, H = 46; m.group.visible = m.chute.visible = true; m.chute.scale.set(1, 1, 1); m.chute.position.set(0, 0, 0); m.lid.rotation.x = 0; m.fall = 0; m.paid = false; m.group.position.set(site.x, site.y + H, site.z); m.group.rotation.y = rnd() * 6; let t = 0, h = H, state = 'fall', reached = false, handle = null, openT = 0, guard = 0;
    say('JUNO', 'Relief crate coming down near you. Follow the green light. A patrol has seen it too.');
    const patrol = [[site.x + 1.8, site.y, site.z + 0.6], [site.x - 1.6, site.y, site.z - 1.2]];
    G.enemies.spawn('trooper', V(start.q), { group: GROUP, patrol, alert: false }); let second = S.power.length >= 2;
    return {
      id: 'drop', at: site, mesh: m,
      update(dt, now) {
        if (second && t > 0.5) { second = false; G.enemies.spawn('trooper', new THREE.Vector3(start.q.x + 1.4, start.q.y, start.q.z + 1.2), { group: GROUP, patrol: [patrol[1], patrol[0]], alert: false }); }
        t += dt; const q = P(), d = dist(q, site), blink = Math.floor(now * 1.6) % 2;
        if (state === 'fall') { h = Math.max(0, h - 5.2 * dt); m.group.position.y = site.y + h; m.group.rotation.z = Math.sin(now * 1.3) * 0.07 * Math.min(1, h / 6); m.chute.rotation.y += dt * 0.15; if (h <= 0) { state = 'down'; m.group.rotation.z = 0; m.fall = 1; sound('plr_land_hard', site, { volume: 0.8 }); handle = G.interact.add({ id: 'life.drop', pos: [site.x, site.y + 0.6, site.z], radius: 2.6, size: 0.8, hold: 0.7, prompt: 'Open the relief crate', once: true, los: false, onUse: () => { state = 'open'; openT = 0; } }); } }
        else if (m.fall > 0) { m.fall = Math.max(0, m.fall - dt * 0.8); m.chute.scale.set(1 + (1 - m.fall) * 0.25, Math.max(0.03, m.fall), 1 + (1 - m.fall) * 0.25); m.chute.position.set((1 - m.fall) * 1.5, 0.02, (1 - m.fall) * 0.8); if (m.fall === 0) m.chute.visible = false; }
        const y = site.y + h, k = state === 'open' ? 0 : 0.6 + 0.4 * blink; if (k) { L.glow.sprite(site.x, y + 0.95, site.z, 1.1, 0.15 * k, 1.3 * k, 0.45 * k); for (let i = 0; i < 4; i++) L.glow.sprite(site.x + Math.sin(now * 0.7 + i) * 0.25 * i, y + 1.6 + i * 1.5 + ((now * 0.6) % 1.5), site.z + Math.cos(now * 0.6 + i) * 0.2 * i, 2.2, 0.03, 0.17, 0.07); L.glow.pool(site.x, site.y + 0.03, site.z, 3, 3, 0, 0.03 * k, 0.26 * k, 0.1 * k); } L.glow.shade(site.x, site.y + 0.025, site.z, 1.1, 0.9, 0, 0.6 * (1 - Math.min(1, h / 20)));
        for (const e of G.enemies.list) if (e.group === GROUP && e.alive !== false && dist(e.pos, site) < 4) { reached = true; if (state === 'down') guard += dt; break; }
        if (state === 'open') { openT += dt; m.lid.rotation.x = Math.min(1.9, openT * 3.4); if (openT > 0.45 && !m.paid) { m.paid = true; const first = !reached; for (const [kind, x, z] of [['cell', 0.9, 0.2], ['cell', -0.9, 0.3], ['medkit', 0.1, 1.0]]) G.pickups?.spawn?.({ kind, pos: [site.x + x, site.y + 0.3, site.z + z], pop: true, tag: 'drop' }); pay(PAY.drop + (first ? PAY.first : 0)); toast(first ? `Relief crate, ahead of the patrol · +${PAY.drop + PAY.first} credits` : `Relief crate recovered · +${PAY.drop} credits`, 'good'); } if (openT > 14 && (d > 24 || openT > 60)) return 'done'; }
        if (state === 'down' && guard > 70 && d > 26 && hidden(site)) return 'failed'; if (t > 260 && d > 40) return 'failed'; return null;
      },
      end() { handle?.remove(); m.group.visible = false; clearEnemies(); },
    };
  }

  // ---- 3. a kiosk with its keeper inside -----------------------------------------------------------------------
  const KINDS = [{ name: 'FLOWERS', color: '#2f5b4a', stock: ['#c9563f', '#e4b13c', '#6c8f4a', '#d98a9a'] }, { name: 'REPAIRS', color: '#7a3a2a', stock: ['#6d7680', '#c89a3a', '#3e5a70', '#8d8d86'] }, { name: 'NEWS', color: '#27445e', stock: ['#d8d2c0', '#b2493a', '#4f6d8a', '#c7b27a'] }];
  /** Places on the sidewalk against a wall with room for a kiosk, away from doors, shop windows and mission marks. */
  function placeKiosks() {
    if (!G.kit?.core?.capture) return; const fronts = L.fronts || { shops: [] }, posts = (L.residents?.list || []).map((r) => r.post).filter(Boolean), marks = Object.values(G.world?.anchors || {}).map((a) => a.pos), W = 2.6, D = 1.75; let n = 0;
    for (const d of doors()) {
      if (n >= 3) break; if (kiosks.some((k) => dist(k.pos, d.front) < 55)) continue;
      for (const s of [1, -1]) { let ok = false; for (let a = 2.6; a < 9 && !ok; a += 0.5) {
        const onRoute = (q) => doors().some((o) => o.trips?.some((k) => k.path.some((e, i) => { if (!i) return false; const b = k.path[i - 1], ux = e.x - b.x, uz = e.z - b.z, l2 = ux * ux + uz * uz || 1, f = Math.max(0, Math.min(1, ((q.x - b.x) * ux + (q.z - b.z) * uz) / l2)); return Math.hypot(b.x + ux * f - q.x, b.z + uz * f - q.z) < 1.25; })));
        const c = { x: d.pos[0] + d.nx * 0.78 - d.nz * a * s, y: d.pos[1], z: d.pos[2] + d.nz * 0.78 + d.nx * a * s }; if (doors().some((o) => dist(o.front, c) < 2.4) || posts.some((o) => dist(o, c) < 2.2) || marks.some((m) => dist(m, c) < 4.5) || fronts.shops.some((f) => f.yaw === d.yaw && dist({ x: f.pos[0], z: f.pos[2] }, c) < f.width / 2 + 1.3)) continue;
        let free = !onRoute(c); for (let u = -W / 2; u <= W / 2 + 0.01 && free; u += 0.52) for (let v = 0.2; v <= D && free; v += 0.38) { const x = d.pos[0] + d.nx * v - d.nz * (a * s + u), z = d.pos[2] + d.nz * v + d.nx * (a * s + u); for (const h of [0.5, 1.4, 2.4]) if (G.physics.overlapSphere(_v.set(x, d.pos[1] + h, z), 0.17)) { free = false; break; } const g = G.physics.groundAt(x, z, d.pos[1] + 0.5, 1); if (!g || Math.abs(g.y - d.pos[1]) > 0.06) free = false; }
        // there has to be a wall behind it, and room to walk past in front
        if (free && G.physics.overlapSphere(_v.set(c.x - d.nx * 0.95, c.y + 1.2, c.z - d.nz * 0.95), 0.2) && !G.physics.overlapSphere(_v.set(c.x + d.nx * 1.35, c.y + 1, c.z + d.nz * 1.35), 0.4)) { ok = true; const K = KINDS[n % 3], m = buildKiosk(G.kit, { ...K, pos: c, yaw: d.yaw }), id = 'life.kiosk.' + n; L.root.add(m.group); kiosks.push({ n, pos: c, yaw: d.yaw, nx: d.nx, nz: d.nz, m, id, open: 0, want: 0, name: K.name, door: d }); n++; }
      } if (ok) break; }
    }
    for (const k of kiosks) { const { W: w, H: h, D: dp } = k.m, box = (key, a, b, sx, sz, on = true) => { const x = k.pos.x + k.nx * b - k.nz * a, z = k.pos.z + k.nz * b + k.nx * a, flip = Math.abs(k.nx) > 0.5; G.physics.addDynamicBox(k.id + key, new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, k.pos.y + h / 2, z), new THREE.Vector3(flip ? sz : sx, h, flip ? sx : sz)), { enabled: on, surface: 'metal' }); }; box('.back', 0, -dp / 2 + 0.05, w, 0.1); box('.l', -w / 2 + 0.05, 0, 0.1, dp); box('.r', w / 2 - 0.05, 0, 0.1, dp); box('.grille', 0, dp / 2 - 0.07, w, 0.08); }
  }
  function kioskStep(dt) { const c = G.camera?.position; for (const k of kiosks) { const near = c && dist(c, k.pos) < 85; if (k.m.group.visible !== near) k.m.group.visible = near; if (k.shut && cur?.kiosk !== k && (!P() || dist(P(), k.pos) > 24)) { k.shut = false; k.want = 0; k.lit = false; G.physics.setDynamicEnabled(k.id + '.grille', true); } if (k.open !== k.want) { k.open += Math.sign(k.want - k.open) * Math.min(Math.abs(k.want - k.open), dt * 0.75); k.m.grille.scale.y = 1 - k.open * 0.94; k.m.grille.position.y = k.open * 1.95; } if (k.lit && near) { const x = k.pos.x + k.nx * 0.1, z = k.pos.z + k.nz * 0.1; L.glow.sprite(x, k.pos.y + 2.02, z, 0.55, 1.1, 0.72, 0.36); L.glow.pool(k.pos.x + k.nx * 1.4, k.pos.y + 0.03, k.pos.z + k.nz * 1.4, 1.5, 1.4, k.yaw, 0.24, 0.15, 0.07); } } }
  function shutter() {
    if (!G.wrist?.open || !G.interact?.add) return null; const p = P(), k = kiosks.filter((o) => o.n !== lastKiosk || kiosks.length === 1).filter((o) => { const l = dist(o.pos, p); return l > 14 && l < 80 && o.open === 0 && !o.shut; }).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0]; if (!k) return null;
    lastKiosk = k.n; k.lit = true; const who = actor(LOOKS.shutter[k.n % 3]); const at = (b) => ({ x: k.pos.x + k.nx * b, y: k.pos.y + (b < 0.7 ? 0.06 : 0), z: k.pos.z + k.nz * b }); who.stand(at(0.2), k.yaw); who.act('knock'); let t = 0, state = 'stuck', knock = 0, called = 0, home = null;
    const solve = () => { if (state !== 'stuck') return; state = 'free'; t = 0; k.want = 1; G.physics.setDynamicEnabled(k.id + '.grille', false); sound('door_rollup_open', k.pos, { volume: 0.9 }); handle?.remove(); };
    const handle = G.interact.add({ id: 'life.shutter', pos: [k.pos.x + k.nx * 0.65, k.pos.y + 1.1, k.pos.z + k.nz * 0.65], radius: 2.8, size: 0.9, los: false, prompt: 'Free the shutter with your LINK', once: false, onUse: () => G.wrist.open({ type: 'custom', id: 'life.shutter', title: 'SHUTTER MOTOR', sub: 'SOLVE TO RAISE THE SHUTTER', count: 1, onSolved: solve }) });
    return {
      id: 'shutter', at: k.pos, kiosk: k, who, solve,
      update(dt, now) {
        t += dt; const q = P(), d = dist(q, k.pos);
        if (state === 'stuck') { if ((knock -= dt) <= 0 && d < 40) { knock = 3.2 + rnd() * 2; sound('spot_knock', k.pos, { volume: 0.9 }); } if (d < 26 && now - called > 26) { called = now; say(voice('Shopkeeper'), t < 30 ? 'Hello? The shutter came down when the power went, and I was on the wrong side of it!' : 'Still here! I have counted the stock four times!'); } who.act('knock'); if (d < 6) who.face(q, dt); if (t > 240 && d > 55) return 'failed'; }
        else if (state === 'free') { if (t > 1.3 && !who.out) { who.out = true; who.walk([at(1.7)], 1.2); } if (who.out && !who.path) { state = 'thanks'; t = 0; pay(PAY.shutter); toast(`Shopkeeper freed · +${PAY.shutter} credits`, 'good'); say(voice('Shopkeeper'), 'Fresh air! You are a marvel. Tell the shutter it is fired.'); } }
        else if (state === 'thanks') { if (d < 12) who.face(q, dt); who.act(t < 2.4 ? 'wave' : t < 7 ? 'talk' : 'idle', { speaking: true }); if (t > 9) { state = 'home'; home = nearestDoor(k.pos) || k.door; const w = L.path(who, home.front); if (w === undefined) { home = null; who.update(dt, now); return null; } who.walk([...(w || [who, home.front]).slice(1).map((o) => ({ x: o.x, y: o.y, z: o.z })), inside(home)], 1.35); } }
        else { if (who.path && who.k >= who.path.length - 1) L.residents.windows.open(home); if (!who.path || t > 80) return 'done'; }
        who.update(dt, now); return null;
      },
      end() { handle.remove(); who.dispose(); k.lit = k.open > 0; k.shut = true; },      // the grille comes down again once nobody is near
    };
  }

  // ---- 4. a lost delivery robot ----------------------------------------------------------------------------------
  function courier() {
    if (!G.interact?.add || !props.courier) return null; const p = P(), spots = doors().filter((d) => { const l = dist(d.front, p); return l > 12 && l < 48; }); if (!spots.length) return null; const s = spots[Math.floor(rnd() * spots.length)];
    const c = { x: s.front.x + s.nx * 1.3, y: s.front.y, z: s.front.z + s.nz * 1.3 }; if (G.physics.overlapSphere(_v.set(c.x, c.y + 0.6, c.z), 0.45)) return null;
    const to = doors().filter((d) => { const l = dist(d.front, c); return d !== s && l > 24 && l < 62; }); if (!to.length) return null; const dest = to[Math.floor(rnd() * to.length)], path = way(c, dest.front); if (!path || length(path) > 95) return null;
    const m = props.courier, r = { x: c.x, y: c.y, z: c.z, yaw: rnd() * 6, k: 1, v: 0 }; m.group.visible = true; m.lid.rotation.x = 0; let t = 0, state = 'lost', who = null, beep = 0, told = false, doneT = 0;
    const num = 3 + Math.floor(rnd() * 40), handle = G.interact.add({ id: 'life.courier', pos: () => [r.x, r.y + 0.5, r.z], radius: 2.8, size: 0.7, los: false, prompt: 'Read the address label', once: true, onUse: () => { state = 'go'; t = 0; say({ id: 'courier', name: 'Parcel robot', color: '#7fd6cf' }, `Number ${num}. Oh. Number ${num}! Please walk with me. It is dark and I am small.`, 1); sound('term_ok', r, { volume: 0.6 }); } });
    return {
      id: 'courier', at: r, dest, path, robot: r, handle,
      update(dt, now) {
        t += dt; const q = P(), d = dist(q, r); let want = 0, ty = r.yaw; const scared = enemiesNear(r, 13) > 0;
        if (state === 'lost') { want = 0.5; ty = r.yaw + 1.1 * dt * 4; if (d < 18 && !told) { told = true; say({ id: 'courier', name: 'Parcel robot', color: '#7fd6cf' }, `Delivery for number ${num}. This is not number ${num}. This is not number ${num} either.`); } if (t > 220 && d > 50) return 'failed'; }
        else if (state === 'go') { const w = path[r.k], dx = w.x - r.x, dz = w.z - r.z, l = Math.hypot(dx, dz); ty = Math.atan2(-dx, -dz); const ahead = (q.x - r.x) * -Math.sin(r.yaw) + (q.z - r.z) * -Math.cos(r.yaw) > 0.2 && d < 1.0; want = scared || d > 11 || ahead ? 0 : 1.9; if (Math.abs(angleDelta(r.yaw, ty)) > 0.7) want *= 0.25; if (l < 0.3 && ++r.k >= path.length) { state = 'door'; t = 0; sound('spot_knock', r); who = actor(LOOKS.courier[serial % 3]); who.stand(inside(dest), dest.yaw); who.walk([{ x: dest.pos[0] + dest.nx * 0.25, y: dest.pos[1] + (dest.step || 0.02), z: dest.pos[2] + dest.nz * 0.25 }], 1.1); } if (d > 90) return 'failed'; }
        else { L.residents.windows.open(dest); ty = dest.yaw + Math.PI; doneT += dt; m.lid.rotation.x = Math.min(1.5, Math.max(0, doneT - 1) * 2.4) * (doneT > 6 ? Math.max(0, 1 - (doneT - 6) * 2) : 1); if (!who.path) who.act(doneT > 6.5 ? 'wave' : 'talk', { speaking: doneT < 6 }); if (doneT > 2 && !who.paid) { who.paid = true; pay(PAY.courier); toast(`Parcel delivered · +${PAY.courier} credits`, 'good'); say(voice(`Number ${num}`), 'My batteries! Ordered on Tuesday. What perfect timing.'); } if (doneT > 9.5 && !who.home) { who.home = true; who.walk([inside(dest)], 1.1); } if (who.home && !who.path) { who.gone = true; if (d > 30 || doneT > 40) return 'done'; } who.update(dt, now); }
        r.v += (want - r.v) * Math.min(1, dt * 4); r.yaw += angleDelta(r.yaw, ty) * Math.min(1, dt * 4); r.x -= Math.sin(r.yaw) * r.v * dt; r.z -= Math.cos(r.yaw) * r.v * dt; const g = G.physics.groundAt(r.x, r.z, r.y + 0.5, 1.2); if (g) r.y += (g.y - r.y) * Math.min(1, dt * 9);
        m.group.position.set(r.x, r.y, r.z); m.group.rotation.set(0, r.yaw, 0); for (const w of m.wheels) w.rotation.x -= (r.v * dt) / 0.105;
        const e = Math.floor(now * 2) % 2, sy = Math.sin(r.yaw), cy = Math.cos(r.yaw); L.glow.sprite(r.x + cy * 0.19 + sy * 0.33, r.y + 1.06, r.z - sy * 0.19 + cy * 0.33, 0.35, scared ? 1.2 : 0.15, scared ? 0.3 : 0.9 * (e ? 1 : 0.35), scared ? 0.05 : 0.8 * (e ? 1 : 0.35)); for (const o of [-0.1, 0.1]) L.glow.sprite(r.x - sy * 0.4 + cy * o, r.y + 0.42, r.z - cy * 0.4 - sy * o, 0.16, 0.5, 1.0, 0.95); L.glow.shade(r.x, r.y + 0.022, r.z, 0.55, 0.42, r.yaw, 0.65);
        if ((beep -= dt) <= 0) { beep = 2.6 + rnd() * 3; if (d < 30) sound('keypad_key', r, { volume: 0.5, pitch: 1.5 + rnd() * 0.5 }); } return null;
      },
      end() { handle.remove(); who?.dispose(); m.group.visible = false; },
    };
  }

  const MAKE = { drone, drop, shutter, courier };
  function start(id) { let e = null; try { e = MAKE[id](); } catch (err) { console.warn(`[life] event ${id} could not start`, err); } if (!e) return null; cur = e; serial++; stats.started[id] = (stats.started[id] || 0) + 1; G.bus.emit('life:event', { id, state: 'start', pos: [e.at.x, e.at.y, e.at.z] }); return e; }
  function finish(how) { if (!cur) return; const { id } = cur; try { cur.end(); } catch (err) { console.warn('[life] event clean-up', err); } cur = null; if (how === 'done') stats.done[id] = (stats.done[id] || 0) + 1; else stats.failed[id] = (stats.failed[id] || 0) + 1; wait = how === 'done' ? PAUSE + rnd() * 60 : 60; G.bus.emit('life:event', { id, state: how }); }

  const api = {
    kiosks, stats, get current() { return cur; }, get wait() { return wait; },
    async ready() { S = L.story(); placeKiosks(); if (G.kit?.core?.capture) { props.drop = buildDrop(G.kit); props.courier = buildCourier(G.kit); for (const m of Object.values(props)) { m.group.visible = false; L.root.add(m.group); } } for (const l of Object.values(LOOKS)) for (const o of l) { L.people?.prebuild(o); await L.breathe(); } const f = (e) => { combat = e?.state || 'calm'; }; G.bus.on('combat:state', f); L.offs.push(['combat:state', f]); const m = () => finish('dropped'); G.bus.on('mission:start', m); L.offs.push(['mission:start', m]); },
    resync() { S = L.story(); finish('dropped'); wait = FIRST; }, reset() { api.resync(); }, onFlag(key) { if (/^(power|mission|story)\./.test(key)) S = L.story(); },
    /** Dev and tests: start an event now (skips the wait, keeps every other rule). */
    start(id) { if (cur) finish('dropped'); for (let i = 0; i < 60 && !cur; i++) { L.navUsed = false; start(id); } return cur; }, finish,
    update(dt, now) {
      if (!S) return; kioskStep(dt); if (cur) { if (!open()) { if (G.missions?.active || !G.session?.active) finish('dropped'); return; } const r = cur.update(dt, now); if (r) finish(r); return; }
      if (!open() || combat === 'combat' || !L.residents?.windows || !L.people || P().y < -1) return; wait -= dt; if (wait > 0) return;
      // looking for a place takes a few ticks, one try each; when nothing fits here the next kind gets its turn
      if (!scout) { scout = { id: order[turn++ % order.length], left: 90 }; plan = null; } if (start(scout.id)) scout = null; else if (--scout.left <= 0) { scout = null; wait = 6; }
    },
    dispose() { finish('dropped'); for (const m of Object.values(props)) if (m) { m.group.traverse((o) => o.isMesh && o.geometry.dispose()); m.group.removeFromParent(); } for (const k of kiosks) { k.m.group.traverse((o) => o.isMesh && o.geometry.dispose()); k.m.group.removeFromParent(); } },
  };
  return api;
}
