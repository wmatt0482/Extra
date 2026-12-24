// LIFE traffic. Always: the Skyway evacuation and the patrol boat (skyway.js). Once the streets have power: a
// Calder Grid Response utility truck and an evacuation shuttle circle the east side of the district, keeping to
// their lane around the abandoned cars, stopping at red lights and stop signs, for the player, for machines and
// for each other. Vehicles are solid (dynamic boxes near the player) and never push anybody: they wait.
import * as THREE from 'three';
import { planLoop } from './route.js';
import { createSkyway } from './skyway.js';
import { angleDelta } from '../core/util.js';

const HALF = 1.2, ACC = 1.25, BRAKE = 2.3, SEG = 4, STOP_GAP = 2.4;
/** The loop, counter-clockwise on the map so that every turn is a left turn: Marrow west, Kessler south, Harbor east, Foundry north. */
const legs = (dx) => [
  { from: [118 + dx, -41.75], to: [-1.75, -41.75], r: 8 }, { from: [-1.75, -41.75], to: [-1.75, 41.75], r: 8 },
  { from: [-1.75, 41.75], to: [118 + dx, 41.75], r: 7.5 }, { from: [118 + dx, 41.75], to: [118 + dx, -41.75], r: 7.5 },
];
const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, _h = { l: 0, r: 0 }, _c = new THREE.Vector3(), _box = new THREE.Box3();

/** @param {object} G @param {object} L */
export function createTraffic(G, L) {
  const cars = []; let route = null, stops = [], sky = null, on = false, info = { ok: false };

  function plan() {
    const phys = G.physics; if (!phys?.ready) return;
    const bodies = ['utility', 'shuttle'].map((k) => { const D = L.vehicles.DIMS[k]; return { L: D.L, W: D.W, front: -D.ax[0], rear: D.ax[1] }; });
    const r = planLoop(phys, legs(1.5), bodies); info = { ok: !!r.route, half: r.half, clips: r.hits, tries: r.tries, length: r.route ? +r.route.length.toFixed(1) : 0 };
    if (!r.route) { info.blockedAt = [r.blocked.x, r.blocked.z]; console.warn('[life] street loop is blocked near', r.blocked.x.toFixed(1), r.blocked.z.toFixed(1)); return; }
    route = r.route;
    const S = (x, z) => route.nearest(x, z);
    stops = [                                                // where the nose waits: signals on Kessler, stop signs on Foundry
      { kind: 'signal', s: S(11.9, -41.75), at: [0, -40], group: 'b' }, { kind: 'signal', s: S(-1.75, 28.2), at: [0, 40], group: 'a' },
      { kind: 'sign', s: S(108.2, 41.75) }, { kind: 'sign', s: S(119.5, -28.2) },
    ];
  }

  function add(kind, o) {
    const v = L.vehicles.build(kind, o), D = v.design, ax = D.wheels.map((w) => w.z), front = -Math.min(...ax), rear = Math.max(...ax);
    const c = { kind, v, front, rear, nose: v.dims.L / 2, s: 0, speed: 0, wait: 0, stop: null, passed: -1, hold: 0, blocked: 0, boxes: [], placed: false, laps: 0, dist: 0, why: '', sound: null, y: 0, bay: o.bay ?? null, bayDone: false };
    for (let i = 0; i < SEG; i++) { const id = `life.${kind}.${i}`; G.physics?.addDynamicBox(id, new THREE.Box3(new THREE.Vector3(0, -50, 0), new THREE.Vector3(0.1, -49.9, 0.1)), { enabled: false, surface: 'metal' }); c.boxes.push(id); }
    v.group.visible = false; L.root.add(v.group); cars.push(c); return c;
  }

  /** Put the vehicle at distance s without any history. */
  function setAt(c, s) { c.s = route.wrap(s); c.speed = 0; c.stop = null; c.passed = -1; c.hold = 0; c.placed = true; pose(c, 0); }
  function pose(c, d) {
    route.at(c.s + c.front, _a); route.at(c.s - c.rear, _b); const dx = _a.x - _b.x, dz = _a.z - _b.z, l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx, -dz), k = c.rear / (c.front + c.rear);
    const x = _b.x + dx * k, z = _b.z + dz * k, v = c.v; route.at(c.s + c.front + 0.9, _b); const ty = Math.atan2(-(_b.x - _a.x), -(_b.z - _a.z)); v.steer = Math.max(-0.6, Math.min(0.6, angleDelta(yaw, ty))); void l;
    route.heights(c.s + c.front, _h); const fl = _h.l, fr = _h.r; route.heights(c.s - c.rear, _h); const wide = v.dims.W * 0.84, yF = (fl + fr) / 2, yR = (_h.l + _h.r) / 2;      // four wheels on the ground: a kerb tilts the body
    v.roll = Math.atan2((fr + _h.r - fl - _h.l) / 2, wide); v.pitch = Math.atan2(yF - yR, c.front + c.rear); c.y = yR + (yF - yR) * k; v.travel(d); v.place(x, c.y, z, yaw);
  }
  /** Somewhere on the loop nobody is looking at. */
  function quietSpot(avoid) {
    const cam = G.camera?.position, p = G.player?.pos || cam; let best = 0, bs = -1;
    for (let i = 0; i < 24; i++) { const s = (i / 24) * route.length; route.at(s, _a); let d = p ? Math.hypot(_a.x - p.x, _a.z - p.z) : 50; if (avoid !== null) { const q = Math.abs(route.wrap(s - avoid + route.length / 2) - route.length / 2); d = Math.min(d, q); } if (route.turning(s)) d *= 0.5; if (d > bs) { bs = d; best = s; } }
    return best;
  }

  /** Distance the nose may still travel, and why. */
  function clearance(c, now) {
    const range = 26, nose = c.s + c.nose; let free = Infinity; c.why = '';
    const test = (d, why) => { if (d < free) { free = d; c.why = why; } };
    // signals and signs
    for (const st of stops) {
      const d = route.wrap(st.s - nose); if (d > range && c.stop !== st) continue;
      if (st.kind === 'signal') { const sg = L.signals, j = sg?.near(st.at[0], st.at[1], 30), state = sg?.state(j, st.group) ?? 'off'; if (state === 'red' || state === 'boot' || (state === 'amber' && d > (c.speed * c.speed) / (2 * BRAKE) - 0.3)) test(d, 'signal'); }
      else if (c.passed !== st) { test(d, 'sign'); if (d < 0.9 && c.speed < 0.15) { c.hold += c.dt; if (c.hold > 1.3) { c.passed = st; c.hold = 0; } } }
    }
    if (c.passed !== -1 && route.wrap(c.passed.s - nose) < range * 2 && route.wrap(c.passed.s - nose) > range) c.passed = -1;
    // the shuttle pulls up once a lap to let people on
    if (c.bay !== null && !c.bayDone) { const d = route.wrap(c.bay - nose); if (d < range) { test(d, 'stop'); if (d < 0.9 && c.speed < 0.15) { c.wait += c.dt; if (c.wait > 7) { c.wait = 0; c.bayDone = true; } } } }
    if (c.bayDone && route.wrap(c.bay - nose) > 60 && route.wrap(c.bay - nose) < 90) c.bayDone = false;
    // the vehicle in front
    for (const o of cars) if (o !== c && o.placed) { const d = route.wrap(o.s - o.nose - nose); if (d < range) test(d - 3, 'traffic'); }
    // people and machines on the line, or standing at the wheels
    const body = (x, y, z, r, why) => { if (y > 3.4) return; const w = Math.hypot(x - c.v.x, z - c.v.z); if (w > range + 8) return; const d = route.ahead(c.s, range + c.nose, x, z, HALF + r); if (d < Infinity) test(d - c.nose - (why === 'player' ? STOP_GAP : STOP_GAP + 0.8), why); const lx = (x - c.v.x) * c.v._cos - (z - c.v.z) * c.v._sin, lz = (x - c.v.x) * c.v._sin + (z - c.v.z) * c.v._cos; if (Math.abs(lx) < HALF + r * 0.6 && Math.abs(lz) < c.nose + r) test(0, why); };
    const p = G.player?.pos; if (p && !G.state.arena) body(p.x, p.y, p.z, 0.75, 'player');
    const E = G.enemies?.list; if (E) for (const e of E) if (e.alive !== false && e.pos) body(e.pos.x, e.pos.y, e.pos.z, 1.0, 'machine');
    const W = L.residents?.walkers; if (W) for (const w of W) body(w.x, w.y, w.z, 0.5, 'resident');
    // anything a mission has put across the road: probed just past the bumper, own boxes switched off
    if (c.speed > 0.1 || c.blocked > 0) { boxesOn(c, false); for (const a of [2.0, 4.2]) { route.at(nose + a, _a); _c.set(_a.x, c.y + 1.1, _a.z); if (G.physics.overlapSphere(_c, 0.55)) { test(a - 2.2, 'barrier'); break; } } boxesOn(c, c.near); }
    void now; return free;
  }
  const boxesOn = (c, k) => { for (const id of c.boxes) G.physics.setDynamicEnabled(id, k); };
  function boxes(c) {
    const p = G.player?.pos; c.near = !!p && Math.hypot(p.x - c.v.x, p.z - c.v.z) < 16;
    if (c.near) { const D = c.v.dims, L2 = D.L / SEG, ex = (Math.abs(c.v._cos) * D.W + Math.abs(c.v._sin) * L2) / 2, ez = (Math.abs(c.v._sin) * D.W + Math.abs(c.v._cos) * L2) / 2; for (let i = 0; i < SEG; i++) { const q = -D.L / 2 + (i + 0.5) * L2, x = c.v.x + c.v._sin * q, z = c.v.z + c.v._cos * q; _box.min.set(x - ex, c.y, z - ez); _box.max.set(x + ex, c.y + D.H, z + ez); G.physics.setDynamicBox(c.boxes[i], _box); } }
    if (c.near !== c.wasNear) { boxesOn(c, c.near); c.wasNear = c.near; }
  }

  function drive(c, dt, now) {
    c.dt = dt; const free = clearance(c, now), lim = Math.min(route.limit(c.s + c.front), route.limit(c.s)), want = Math.min(lim, free === Infinity ? lim : Math.sqrt(Math.max(0, 2 * 1.5 * (free - 0.35))));
    const hard = free < (c.speed * c.speed) / (2 * BRAKE) + 0.3 ? 6 : BRAKE; c.speed = c.speed < want ? Math.min(want, c.speed + ACC * dt) : Math.max(want, c.speed - hard * dt); if (free < 0.35) c.speed = Math.max(0, c.speed - 7 * dt); if (c.speed < 0.02 && want < 0.05) c.speed = 0;
    const d = c.speed * dt, s0 = c.s; c.s = route.wrap(c.s + d); if (c.s < s0 - 10) c.laps++; c.dist += d; c.blocked = c.speed < 0.05 && c.why !== 'signal' && c.why !== 'sign' ? c.blocked + dt : 0;
    c.brakeT = want < c.speed - 0.05 || c.speed < 0.05 ? 1 : 0; pose(c, d);
    const li = c.v.lights; li.head = li.tail = true; li.brake = c.brakeT; li.beacon = c.kind === 'utility'; const bend = route.turning(c.s + c.front + 16) || route.turning(c.s + c.front) || route.turning(c.s); li.hazard = c.why === 'stop' && c.speed < 1 || c.blocked > 4; li.left = bend && !li.hazard;
    boxes(c);
  }

  const api = {
    cars, get route() { return route; }, get info() { return info; }, get skyway() { return sky; }, get running() { return on; },
    ready() {
      if (G.state?.arena) return;                    // the test arena has no streets
      try { sky = createSkyway(G, L); } catch (e) { console.warn('[life] skyway traffic failed', e); }
      plan(); if (!route) return;
      const t = add('utility', { seed: 3 }), b = add('shuttle', { seed: 5, dest: 'EVACUATION', bay: route.nearest(46, 41.75) }); void t; void b; api.resync();
    },
    /** Derive everything from flags: vehicles run while the streets have power. */
    resync() { on = !!G.flags?.get('power.streets') && !!route; for (const c of cars) { c.v.group.visible = on; if (!on) { boxesOn(c, false); c.wasNear = false; c.placed = false; } } if (on) spawnAll(); },
    reset() { api.resync(); },
    onFlag(key, value) { if (key === 'power.streets') { if (value && route) { on = true; spawnAll(); } else api.resync(); } },
    /** Dev and tests: put a vehicle at a distance along the loop. */
    put(i, s) { if (cars[i] && route) setAt(cars[i], s); },
    update(dt, now) {
      sky?.update(now);
      if (!on || !route) return; const cam = G.camera?.position;
      for (const c of cars) {
        drive(c, dt, now); const d = cam ? Math.hypot(c.v.x - cam.x, c.v.z - cam.z) : 0, show = d < 190 && cam.y > -1.5; if (c.v.group.visible !== show) c.v.group.visible = show;
        c.v.update(L.glow, now, show); if (show && d < 60) L.glow.shade?.(c.v.x, c.y + 0.025, c.v.z, c.v.dims.L * 0.56, c.v.dims.W * 0.72, c.v.yaw, 0.72);
        // engine note: pitch follows speed, only close by
        const A = G.audio; if (A?.loop && d < 42 && !c.sound) { try { c.sound = A.loop('em_generator', { pos: { x: c.v.x, y: 1, z: c.v.z }, volume: 0.32, pitch: 0.9 }); } catch { c.sound = null; } }
        if (c.sound) { if (d > 50) { c.sound.stop?.(); c.sound = null; } else { if (c.sound.pos) { c.sound.pos.x = c.v.x; c.sound.pos.y = c.y + 1; c.sound.pos.z = c.v.z; } c.sound.setPitch?.(0.85 + c.speed * 0.07); } }
      }
    },
  };
  function spawnAll() { let avoid = null; for (const c of cars) { const s = quietSpot(avoid); setAt(c, s); c.v.group.visible = true; avoid = s; } }
  return api;
}
