// LIFE residents. During the blackout a few people stand in their doorways and step back inside when a machine or
// gunfire is near. Once a zone has power they come out: talking in pairs, sweeping, sitting, leaning, carrying boxes,
// walking from one door to another. Who stands where is worked out once from the real doors (fronts.js) with a fixed
// seed; whether they are out follows G.flags. Nobody can be hurt and nothing targets them: they have no colliders.
import * as THREE from 'three';
import { mulberry32, angleDelta } from '../core/util.js';
import { createWindows } from './windows.js';
import { createCivilians } from './civilians.js';

const CAP = 13, LIVE = 72, DROP = 84, FEAR = 20, CALM = 9;       // people shown at most; metres to appear / disappear; machine distance that sends them in; seconds of quiet before they return
const _c = new THREE.Vector3(), _eye = new THREE.Vector3();

/** @param {object} G @param {object} L */
export function createResidents(G, L) {
  const rnd = mulberry32(40417), list = [], doors = [], walkers = [], threats = []; let S = null, win = null, civ = null, seats = null, sortT = 0, order = [];
  const phys = () => G.physics;

  // ---- places ----------------------------------------------------------------------------------------------
  /** Point `d` metres out of a door's wall and `a` metres along it. */
  const at = (door, a, d, out = {}) => { out.x = door.pos[0] + door.nx * d - door.nz * a; out.z = door.pos[2] + door.nz * d + door.nx * a; out.y = door.pos[1]; return out; };
  /** Can somebody stand here? r = elbow room. Writes the ground height into p.y. */
  function free(p, r = 0.28) {
    const g = phys().groundAt(p.x, p.z, p.y + 0.45, 0.9); if (!g || Math.abs(g.y - p.y) > 0.2) return false;
    for (const h of [0.55, 1.35]) { _c.set(p.x, g.y + h, p.z); if (phys().overlapSphere(_c, r)) return false; }
    const R = L.traffic?.route; if (R) { const s = R.nearest(p.x, p.z), q = R.at(s, {}); if (Math.hypot(q.x - p.x, q.z - p.z) < 2.3) return false; }
    p.y = g.y; return true;
  }
  const clearWay = (a, b, r = 0.24) => { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.3); for (let i = 1; i < n; i++) { _c.set(a.x + ((b.x - a.x) * i) / n, a.y + 0.9, a.z + ((b.z - a.z) * i) / n); if (phys().overlapSphere(_c, r)) return false; } return true; };

  function add(o) { const r = { i: list.length, p: null, state: 'in', t: 0, path: null, k: 0, x: 0, y: 0, z: 0, yaw: 0, live: false, moving: false, scare: 0, waved: false, waveT: 0, sayT: 0, ox: 0, oz: 0, d2: 1e9, seen: 0, ...o }; list.push(r); return r; }

  function cast() {
    const by = {}; (L.fronts?.doors || []).forEach((d, i) => { d.index = i; const f = at(d, 0, 1.0); if (!free(f, 0.25)) return; d.front = f; doors.push(d); (by[d.zone] ||= []).push(d); });
    let seed = 11; const crates = [];
    for (const zone of Object.keys(by).sort()) {
      const D = by[zone].slice(); for (let i = D.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [D[i], D[j]] = [D[j], D[i]]; }
      const busy = [], apart = (d, m) => busy.every((b) => Math.hypot(b.x - d.front.x, b.z - d.front.z) > m), share = (n) => Math.max(1, Math.round((n * D.length) / 24));
      const take = (n, gap, test) => { const out = []; for (const d of D) { if (out.length >= n) break; if (!apart(d, gap)) continue; const v = test(d); if (v) { out.push([d, v]); busy.push(d.front); } } return out; };
      const side = (d, a, m, r = 0.28) => { for (const s of rnd() < 0.5 ? [1, -1] : [-1, 1]) { const p = at(d, a * s, m); if (free(p, r) && clearWay(d.front, p)) return { ...p, s }; } return null; };
      // people in doorways, blackout and after
      for (const [d] of take(share(5), 15, () => true)) { const p = at(d, 0, d.kind === 'door' ? 0.16 : 0.3); p.y += d.step || 0.02; add({ kind: 'door', zone, door: d, post: { ...p, yaw: d.yaw }, always: true, seed: seed++, act: 'idle', idle: ['crossed', 'mug', 'rest', 'phone', 'hips'][list.length % 5] }); }
      // and, once there is light: pairs talking,
      for (const [d, c] of take(share(4), 11, (d) => { const c = side(d, 1.9, 1.75, 0.3); if (!c) return null; const a = at(d, 1.9 * c.s - 0.52, 1.75), b = at(d, 1.9 * c.s + 0.52, 1.75); return free(a) && free(b) ? { a, b } : null; })) {
        const ya = Math.atan2(-(c.b.x - c.a.x), -(c.b.z - c.a.z)), one = add({ kind: 'pair', zone, door: d, post: { ...c.a, yaw: ya }, seed: seed++, act: 'talk' }), two = add({ kind: 'pair', zone, door: d, post: { ...c.b, yaw: ya + Math.PI }, seed: seed++, act: 'talk', lag: 1.1 }); one.mate = two; two.mate = one;
      }
      // somebody sweeping,
      for (const [d, p] of take(share(2), 11, (d) => side(d, 1.5, 1.35, 0.42))) add({ kind: 'sweep', zone, door: d, post: { ...p, yaw: d.yaw + p.s * 0.9 }, seed: seed++, role: 'sweeper', act: 'sweep' });
      // sitting on a crate by the door,
      for (const [d, p] of take(share(2), 9, (d) => { const c = side(d, 1.45, 0.62, 0.24); return c && free(at(d, 1.45 * c.s, 0.95), 0.2) ? c : null; })) { const q = at(d, 1.45 * p.s, 0.5); crates.push({ ...at(d, 1.45 * p.s, 0.29), y: p.y, yaw: d.yaw, n: crates.length }); add({ kind: 'sit', zone, door: d, post: { x: q.x, y: p.y, z: q.z, yaw: d.yaw }, seed: seed++, act: 'sit' }); }
      // leaning on the wall,
      for (const [d, p] of take(share(2), 9, (d) => side(d, 1.35, 0.42, 0.24))) { const q = at(d, 1.35 * p.s, 0.05); add({ kind: 'lean', zone, door: d, post: { x: q.x, y: p.y, z: q.z, yaw: d.yaw }, seed: seed++, act: 'lean' }); }
      // and people on their way somewhere, some with a box
      for (const [d] of take(share(5), 5, () => true)) add({ kind: 'walk', zone, door: d, at: d, seed: seed++, role: list.length % 3 === 0 ? 'porter' : undefined, pace: 1.12 + rnd() * 0.32 });
    }
    seats = furniture(crates);
  }

  /** Upturned crates to sit on: one batch for the district. */
  function furniture(crates) {
    if (!crates.length || !G.kit?.core?.capture) return null; const core = G.kit.core, F = G.kit.F, wood = [{ name: 'wood_planks', color: '#8a6a48' }, { name: 'metal_painted', color: '#2f5a74', roughness: 0.7 }, { name: 'metal_painted', color: '#8c3b2a', roughness: 0.7 }];
    const g = core.capture(() => { for (const c of crates) core.at({ pos: [c.x, c.y, c.z], rotY: (c.yaw * 180) / Math.PI }, () => {
      const m = core.mat(wood[c.n % 3]), dark = core.mat({ name: 'metal_painted', color: '#17191c', roughness: 0.8 });
      core.box(dark, 0, 0.225, 0, 0.40, 0.41, 0.34, 0, F.SIDES); for (const x of [-0.215, 0.215]) for (const z of [-0.185, 0.185]) core.box(m, x, 0.22, z, 0.045, 0.44, 0.045, 0, F.ALL);
      for (let k = 0; k < 4; k++) { const y = 0.055 + k * 0.11; for (const z of [-0.2, 0.2]) core.box(m, 0, y, z, 0.47, 0.07, 0.016, 0, F.ALL); for (const x of [-0.232, 0.232]) core.box(m, x, y, 0, 0.016, 0.07, 0.38, 0, F.ALL); } core.box(m, 0, 0.445, 0, 0.48, 0.03, 0.42, 0, F.ALL);
    }); });
    g.name = 'life:crates'; L.root.add(g); crates.forEach((c, i) => { _c.set(c.x, c.y + 0.23, c.z); G.physics.addDynamicBox?.('life.crate.' + i, new THREE.Box3().setFromCenterAndSize(_c, new THREE.Vector3(0.48, 0.46, 0.48)), { enabled: true, surface: 'wood' }); }); return g;
  }

  // ---- fear ------------------------------------------------------------------------------------------------
  const QUIET = { step: 1, land: 1, jump: 1 };
  function onNoise(e) {
    if (!e?.pos || QUIET[e.kind] || !(e.radius > 9)) return; const now = G.time.now, r = Math.min(e.radius, 44); let t = null;
    for (const q of threats) if (now - q.t > 8 || Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < 5) { t = q; break; } if (!t) { if (threats.length < 8) threats.push((t = {})); else t = threats[0]; }
    if (t.t > now - 0.4 && t.r >= r) return; t.x = e.pos.x; t.z = e.pos.z; t.r = r; t.t = now; win?.hush(t.x, t.z, r * 0.8, 9);
  }
  /** Is this place frightening right now? 2 = right here, 1 = near. */
  function danger(x, z, now) {
    let d = 0; for (const q of threats) if (now - q.t < 3) { const l = Math.hypot(q.x - x, q.z - z); if (l < q.r) d = Math.max(d, l < 13 ? 2 : 1); }
    const E = G.enemies?.list; if (E) for (const e of E) if (e.alive !== false && e.pos) { const l = Math.hypot(e.pos.x - x, e.pos.z - z); if (l < FEAR && Math.abs(e.pos.y) < 9) d = Math.max(d, l < 8 ? 2 : 1); } return d;
  }

  // ---- moving about ------------------------------------------------------------------------------------------
  const inside = (d) => { const p = at(d, 0, -0.75); p.y += d.step || 0.02; return p; }, sill = (d) => { const p = at(d, 0, 0.2); p.y += d.step || 0.02; return p; };
  function go(r, path, state) { r.path = path; r.k = 1; r.state = state; r.t = 0; r.moving = true; }
  const wayOut = (r) => [inside(r.door), sill(r.door), ...(r.kind === 'door' ? [r.post] : [r.door.front, r.post])];
  function wayIn(r) {
    const here = { x: r.x, y: r.y, z: r.z }; if (r.kind === 'walk') { if (r.noWay > 0) return null; let b = null, bd = 1e9; for (const d of doors) { if (d.zone !== r.zone) continue; const l = Math.hypot(d.front.x - r.x, d.front.z - r.z); if (l < bd) { bd = l; b = d; } } if (!b || bd > 40) return null; r.at = r.door = b; const f = b.front, p = bd > 2.5 && !clearWay(here, f) ? L.path(here, f, 4000) : 0; if (p === undefined || p === null) { r.noWay = p === null ? 1.5 : 0; return null; } return [here, ...(p ? p.slice(1) : []), f, sill(b), inside(b)]; }
    return r.kind === 'door' ? [here, sill(r.door), inside(r.door)] : [here, r.door.front, sill(r.door), inside(r.door)];
  }
  /** The doors and gates of the district that a way passes through: it can only be walked while they stand open. */
  const gatesOn = (path) => { const out = []; for (const g of G.world?.doors?.values?.() || []) for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], da = (a.x - g.pos.x) * g.normal.x + (a.z - g.pos.z) * g.normal.z, db = (b.x - g.pos.x) * g.normal.x + (b.z - g.pos.z) * g.normal.z; if (da * db > 0 || da === db) continue; const f = da / (da - db), x = a.x + (b.x - a.x) * f - g.pos.x, z = a.z + (b.z - a.z) * f - g.pos.z; if (Math.abs(x * g.axisX.x + z * g.axisX.z) < g.w / 2 + 0.3) { out.push(g); break; } } return out; };
  /** Work out, while loading, where people walk from each door: up to three doors nearby with a clear way on foot. */
  async function survey() {
    for (const d of doors) {
      d.trips = []; const near = doors.filter((o) => { if (o === d || o.zone !== d.zone) return false; const l = Math.hypot(o.front.x - d.front.x, o.front.z - d.front.z); return l > 9 && l < 58; });
      for (let k = 0; k < 5 && d.trips.length < 3 && near.length; k++) {
        const to = near.splice(Math.floor(rnd() * near.length), 1)[0], a = d.front, b = to.front, way = G.nav?.findPath?.(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z), { snap: 2, maxNodes: 9000 }); await L.breathe(); if (!way) continue;
        let road = 0, len = 0; for (let i = 1; i < way.length; i++) { const l = Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z); len += l; if (Math.min(way[i].y, way[i - 1].y) < 0.08) road += l; } if (road > 15 || len > 95) continue;
        const mid = [a]; for (const q of way) if (Math.hypot(q.x - mid[mid.length - 1].x, q.z - mid[mid.length - 1].z) > 0.35) mid.push({ x: q.x, y: q.y, z: q.z }); if (Math.hypot(b.x - mid[mid.length - 1].x, b.z - mid[mid.length - 1].z) > 0.05) mid.push(b);
        let ok = true; for (let i = 1; i < mid.length && ok; i++) ok = clearWay(mid[i - 1], mid[i], 0.14); if (ok) d.trips.push({ to, path: [inside(d), sill(d), ...mid, sill(to), inside(to)], gates: gatesOn(mid) });
      }
    }
  }
  /** A new errand from the door they are behind, along one of its routes. part: start that far along (nobody was looking). */
  function errand(r, part = 0) {
    const T = r.at.trips; if (!T?.length) { const open = doors.filter((d) => d.zone === r.zone && d.trips?.length); if (!open.length) return false; r.at = open[Math.floor(rnd() * open.length)]; return false; }
    const { to, path, gates } = T[Math.floor(rnd() * T.length)]; for (const g of gates) if (!g.isOpen || g.t < 0.9) return false; r.door = r.at; r.to = to; stand(r, path[0].x, path[0].y, path[0].z, r.at.yaw); go(r, path, 'trip');
    if (part) { const n = Math.min(path.length - 3, Math.max(2, Math.floor(path.length * part))), p = path[n - 1], q = path[n]; r.k = n; stand(r, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, Math.atan2(p.x - q.x, p.z - q.z)); } return true;
  }
  const stand = (r, x, y, z, yaw) => { r.x = x; r.y = y; r.z = z; r.yaw = yaw; };
  /** Walk along r.path. @returns {boolean} true on arrival */
  function follow(r, dt, speed) {
    const w = r.path[r.k]; if (!w) return true; const dx = w.x - r.x, dz = w.z - r.z, l = Math.hypot(dx, dz), P = G.player?.pos;
    // people give way: wait a moment when the player stands in front of them
    if (P && speed < 2) { const px = P.x - r.x, pz = P.z - r.z, d = Math.hypot(px, pz); if (d < 1.15 && Math.abs(P.y - r.y) < 1.5 && l > 0.01 && (px * dx + pz * dz) / (d * l || 1) > 0.5) { r.t += dt; r.stuck = (r.stuck || 0) + dt; if (r.stuck < 2.2) { r.moving = false; return false; } } else r.stuck = 0; }
    r.moving = true; const step = Math.min(l, speed * dt); if (l > 1e-4) { r.x += (dx / l) * step; r.z += (dz / l) * step; r.y += (w.y - r.y) * Math.min(1, step / l); const yaw = Math.atan2(-dx, -dz); r.yaw += angleDelta(r.yaw, yaw) * Math.min(1, dt * (speed > 2 ? 10 : 6.5)); }
    r.p?.walkBy(step, speed); if (l - step < (r.k === r.path.length - 1 ? 0.02 : 0.12)) return ++r.k >= r.path.length; return false;
  }

  const wanted = (r) => (r.always || S.on(r.zone));
  function dress(r) { if (!r.p) { r.p = L.people.build({ seed: r.seed, role: r.role }); L.root.add(r.p.group); r.p.visible = false; } return r.p; }

  function step(r, dt, now) {
    const p = r.p, want = wanted(r) && !(r.scare > 0); r.t += dt; if (r.noWay > 0) r.noWay -= dt;
    if ((r.look = (r.look ?? r.i * 0.017) - dt) <= 0) { r.look = 0.22; const d = danger(r.x, r.z, now); if (d) { if (!(r.scare > 0)) r.jolt = d === 2 ? 0.55 : 0; r.scare = CALM + (r.i % 5) * 1.3; } } if (r.scare > 0) r.scare -= dt;
    const P = G.player, pd = P?.pos ? Math.hypot(P.pos.x - r.x, P.pos.z - r.z) : 99;
    switch (r.state) {
      case 'in':
        r.moving = false; if (!want || r.t < (r.rest ?? 0.4 + (r.i % 7) * 0.5)) break;
        if (r.kind === 'walk') { if (!errand(r)) { r.t = 0; r.rest = 5; } } else { const w = wayOut(r); stand(r, w[0].x, w[0].y, w[0].z, r.door.yaw); go(r, w, 'out'); } break;
      case 'out': if (!want) { if (r.jolt > 0) { r.jolt -= dt; r.moving = false; p.setAnim('duck'); break; } r.path = wayIn(r); if (r.path) go(r, r.path, 'back'); break; } p.setAnim('idle'); if (follow(r, dt, r.pace || 1.15)) { r.state = 'post'; r.moving = false; r.t = 0; } break;
      case 'trip':
        if (!want) { if (r.jolt > 0) { r.jolt -= dt; r.moving = false; p.setAnim('duck'); break; } const w = wayIn(r); if (w) go(r, w, 'back'); else { r.moving = false; p.setAnim('duck'); } break; }
        p.setAnim(r.role === 'porter' ? 'carry' : 'idle'); if (follow(r, dt, r.pace)) { r.at = r.to; r.state = 'in'; r.moving = false; r.t = 0; r.rest = 5 + rnd() * 16; } break;
      case 'back': {
        const run = r.scare > 0; p.setAnim(r.role === 'porter' && r.kind === 'walk' && !run ? 'carry' : 'idle'); if (follow(r, dt, run ? 3.1 : 1.2)) { r.state = 'in'; r.moving = false; r.t = 0; r.rest = 1.5 + (r.i % 6) * 1.4; } break; }
      case 'post': {
        if (!want) { if (r.jolt > 0) { r.jolt -= dt; p.setAnim('duck'); break; } const w = wayIn(r); if (w) go(r, w, 'back'); break; }
        const o = r.post; r.x += (o.x - r.x) * Math.min(1, dt * 5); r.z += (o.z - r.z) * Math.min(1, dt * 5); r.y = o.y; let yaw = o.yaw;
        if (r.kind === 'door' && pd < 7 && P?.pos) { const a = Math.atan2(r.x - P.pos.x, r.z - P.pos.z); yaw = o.yaw + Math.max(-0.7, Math.min(0.7, angleDelta(o.yaw, a))); } r.yaw += angleDelta(r.yaw, yaw) * Math.min(1, dt * 4);
        // a wave for the player, once, when the lights are back
        if (!r.waved && pd < 11 && pd > 2.5 && S.on(r.zone) && (r.kind === 'door' || r.kind === 'lean') && r.t > 1) { r.waved = true; r.waveT = 2.4; }
        if (r.waveT > 0) { r.waveT -= dt; p.setAnim('wave'); } else if (r.kind === 'pair') { const talk = r.sayT > now ? true : r.mate.sayT > now ? false : Math.floor(now / 3.4 + r.mate.i * 0.5 + r.i * 0.5) % 2 === r.i % 2; if (r.mate.state === 'post') p.setAnim('talk', { speaking: talk }); else p.setAnim('idle', { idle: 'pockets' }); }
        else if (r.sayT > now && r.act === 'idle') p.setAnim('talk', { speaking: true }); else p.setAnim(r.act, { idle: r.idle || 'rest', speaking: r.sayT > now }); break; }
    }
    if (r.state !== 'in' && (r.state === 'post' ? r.kind === 'door' : r.k <= 2 || r.k >= r.path.length - 1)) win.open(r.state === 'trip' && r.k > 2 ? r.to : r.door);
    // side-step: nobody lets the player walk through them
    let sx = 0, sz = 0; if (P?.pos && pd < 0.62 && Math.abs(P.pos.y - r.y) < 1.4 && r.act !== 'sit') { const k = (0.62 - pd) / (pd || 1); sx = (r.x - P.pos.x) * k; sz = (r.z - P.pos.z) * k; _c.set(r.x + sx, r.y + 0.9, r.z + sz); if (phys().overlapSphere(_c, 0.2)) sx = sz = 0; } const e = Math.min(1, dt * 9); r.ox += (sx - r.ox) * e; r.oz += (sz - r.oz) * e;
    p.lookAt = pd < 6.5 && P?.pos && r.state !== 'back' ? _eye.copy(P.eye || P.pos) : r.kind === 'pair' && r.mate.p && r.state === 'post' ? r.mate.p.headPos((r.eyes ||= new THREE.Vector3())) : null; if (p.lookAt === _eye && !P.eye) _eye.y += 1.6;
    p.place(r.x + r.ox, r.y, r.z + r.oz, r.yaw); const show = r.state !== 'in'; if (p.visible !== show) p.visible = show; p.update(dt, now); if (show && r.d2 < 38 * 38) L.glow.shade(r.x + r.ox, r.y + 0.022, r.z + r.oz, 0.36, 0.34, 0, 0.55); if (show && r.kind === 'door' && r.state === 'post' && r.d2 < 60 * 60) { const c = S.on(r.zone) ? 1 : 0.55; L.glow.pool(r.x + r.door.nx * 0.75, r.door.pos[1] + 0.03, r.z + r.door.nz * 0.75, 1.25, 0.8, r.door.yaw, 0.30 * c, 0.17 * c, 0.07 * c); }
  }

  /** Where everybody is when nobody has been watching: at their posts, errands half done. */
  function settle(r) {
    r.scare = 0; r.jolt = 0; r.waveT = 0; if (!wanted(r) || danger(r.x || r.door.front.x, r.z || r.door.front.z, G.time.now)) { r.state = 'in'; r.t = 0; r.moving = false; stand(r, r.door.front.x, r.door.front.y, r.door.front.z, r.door.yaw); return; }
    if (r.kind === 'walk') { r.state = 'in'; r.moving = false; r.rest = 0; stand(r, r.at.front.x, r.at.front.y, r.at.front.z, r.at.yaw); r.fresh = true; } else { r.state = 'post'; r.moving = false; r.t = 0; stand(r, r.post.x, r.post.y, r.post.z, r.post.yaw); }
  }

  const api = {
    list, doors, walkers, tookOver: false, get windows() { return win; }, get civilians() { return civ; }, get threats() { return threats; },
    /** Everything expensive happens here, while the game loads: places, routes and the bodies of everybody. */
    async ready() {
      if (!L.people || !G.physics?.ready) return; S = L.story(); win = createWindows(G, L, {}); cast(); order = list.slice(); await survey();
      for (const r of list) { L.people.prebuild(r.role ? { seed: r.seed, role: r.role } : { seed: r.seed }); await L.breathe(); }
      civ = createCivilians(G, L); await civ.prebuild(); api.tookOver = civ.complete;
      const f = (e) => onNoise(e); G.bus.on('noise', f); L.offs.push(['noise', f]); api.resync();
    },
    resync() { if (!win) return; S = L.story(); win.resync((z) => S.on(z)); threats.length = 0; for (const r of list) settle(r); civ?.resync(S); sortT = 0; },
    reset() { api.resync(); },
    onFlag(key) { if (!win) return; if (key.startsWith('power.') || key.startsWith('mission.') || key.startsWith('story.')) { S = L.story(); if (key.startsWith('power.')) win.resync((z) => S.on(z)); for (const r of list) if (!r.live) settle(r); } civ?.onFlag(key, S); },
    /** People standing within r metres of a point, nearest first; only those who could be heard. out: array to fill. */
    near(x, z, r, out = []) { out.length = 0; for (const q of list) if (q.live && q.state === 'post' && !(q.scare > 0)) { const d = Math.hypot(q.x - x, q.z - z); if (d < r) { q.nd = d; out.push(q); } } return out.sort((a, b) => a.nd - b.nd); },
    /** Make somebody speak for `seconds`. */
    say(r, seconds) { r.sayT = G.time.now + seconds; },
    /** Tests and events: a fright at a point. */
    scare(x, z, radius = 30) { onNoise({ pos: { x, y: 0, z }, radius, kind: 'explosion' }); },
    update(dt, now) {
      if (!win) return; const cam = G.camera?.position; if (!cam) return; win.update(dt, now);
      if ((sortT -= dt) <= 0) {
        sortT = 0.4; for (const r of list) { const x = r.state === 'in' ? r.door.front.x : r.x, z = r.state === 'in' ? r.door.front.z : r.z; r.d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2 + (cam.y > 14 ? (cam.y - 14) ** 2 : 0); }
        order.sort((a, b) => a.d2 - b.d2); let n = 0, built = 0;
        for (const r of order) { const near = r.d2 < (r.live ? DROP * DROP : LIVE * LIVE) && n < CAP && cam.y > -1.5, on = near && (wanted(r) || r.state !== 'in'); if (on) n++; if (on && !r.live) { if (!r.p && built >= 2) continue; if (!r.p) built++; dress(r); settle(r); r.live = true; if (r.fresh && r.kind === 'walk' && now > 0) { r.fresh = false; if (r.state === 'in' && wanted(r)) errand(r, 0.35 + rnd() * 0.3); } } else if (!on && r.live) { r.live = false; r.p.visible = false; r.moving = false; settle(r); } }
      }
      walkers.length = 0; for (const r of order) if (r.live) { step(r, dt, now); if (r.moving && r.y < 0.1) walkers.push(r); }
      civ?.update(dt, now, S);
    },
    dispose() { win?.dispose(); civ?.dispose(); for (const r of list) r.p?.dispose(); if (seats) { seats.traverse((m) => m.isMesh && m.geometry.dispose()); seats.removeFromParent(); } },
  };
  return api;
}
