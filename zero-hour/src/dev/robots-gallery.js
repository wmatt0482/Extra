// ROBOTS dev gallery: lines up every machine, drives each animation state and reports draw calls and
// triangles. Dev only. Load it from the console or a test:
//   const g = await (await import('./src/dev/robots-gallery.js')).start(__ZH, { origin: [0, 0, 22] });
// or open dev/robots.html (standalone, same import map). The API is also on window.__robots.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRobot, ROBOT_TYPES, robotInfo, stepDebris, clearDebris } from '../ai/models/index.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const SPEEDS = { drone: 6, hound: 3.2, trooper: 1.9, turret: 0, aegis: 1.1 };
const RUN = { drone: 11, hound: 8.5, trooper: 4.4, turret: 0, aegis: 1.9 };

/**
 * Start the gallery.
 * @param {object} G game context (scene, camera, renderer, loop)
 * @param {{ origin?: number[], spacing?: number, types?: string[], facing?: number, env?: boolean, treadmill?: boolean, copies?: number }} [o]
 * @returns {Promise<object>} the gallery API (also window.__robots)
 */
export async function start(G, o = {}) {
  const scene = G.scene || G.gfx.scene, renderer = G.renderer || G.gfx.renderer;
  if (!scene.environment && o.env !== false) {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = o.envIntensity ?? 0.45; pm.dispose();
  }
  const origin = new THREE.Vector3().fromArray(o.origin || [0, 0, 22]), spacing = o.spacing ?? 3.2, facing = o.facing ?? Math.PI;
  const types = o.types || ROBOT_TYPES, group = new THREE.Group(); group.name = 'robots-gallery'; scene.add(group);
  const entries = [], debris = [];
  const copies = o.copies || 1;
  for (let c = 0; c < copies; c++) types.forEach((type, i) => {
    const t0 = performance.now(), robot = createRobot(type, G, { treadmill: !!o.treadmill, ...(o.opts?.[type] || {}) });
    const home = new THREE.Vector3((i - (types.length - 1) / 2) * spacing, type === 'drone' ? 1.7 : type === 'turret_ceiling' ? 3.1 : 0, -c * 4).add(origin);
    robot.root.position.copy(home); robot.root.rotation.y = facing; group.add(robot.root);
    entries.push({ type, robot, home, home0: home.clone(), yaw: facing, heading: facing, input: { speed: 0, turn: 0, aim: null, alert: 0 }, mode: 'idle', aimAt: null, alert: 0, speed: 0, target: new THREE.Vector3(), leg: 0, ms: performance.now() - t0, fireT: 0, fire: 0 });
  });
  const pick = (type) => entries.filter((e) => !type || e.type === type);
  const api = {
    entries, group, debris,
    get robots() { return entries.map((e) => e.robot); },
    robot: (type) => entries.find((e) => e.type === type)?.robot,
    /** setState on every robot (or one type). */
    state(name, type) { for (const e of pick(type)) e.robot.setState(name); return api; },
    allegiance(a, type) { for (const e of pick(type)) e.robot.setAllegiance(a); return api; },
    shield(on, type) { for (const e of pick(type)) e.robot.setShield(on); return api; },
    /** alert 0..1. */
    alert(a, type) { for (const e of pick(type)) e.alert = a; return api; },
    /** aim: 'camera' | [x, y, z] | null. */
    aim(a, type) { for (const e of pick(type)) e.aimAt = a; return api; },
    /** Motion: 'idle' | 'walk' | 'run' | 'circle' | 'spin' (turn on the spot) | 'tread' (needs treadmill: true). */
    move(mode, type) { for (const e of pick(type)) { e.mode = mode; e.leg = 0; } return api; },
    /** Override the travel speed in m/s (null = per-type default). */
    pace(v, type) { for (const e of pick(type)) e.pace = v ?? undefined; return api; },
    /** Fire `n` shots per second (recoil + flash). */
    fire(rate, type) { for (const e of pick(type)) e.fire = rate; return api; },
    flinch(dir = [0, 0, -1], type) { _d.fromArray(dir); for (const e of pick(type)) e.robot.flinch(_d, 1); return api; },
    /** Show only one type, parked at the origin. */
    solo(type) { for (const e of entries) { e.robot.root.visible = !type || e.type === type; if (type && e.type === type) { e.home.set(origin.x, e.home.y, origin.z); e.robot.root.position.copy(e.home); } } return api; },
    /** Move a type to a spot; with no coordinates, put it (or everything) back on its starting mark. */
    place(type, x, y, z, yawDeg = 180) {
      for (const e of pick(type)) {
        if (x === undefined) { e.home.copy(e.home0); e.yaw = e.heading = facing; } else { e.home.set(x, y, z); e.yaw = e.heading = (yawDeg * Math.PI) / 180; }
        e.robot.root.position.copy(e.home); e.robot.root.rotation.y = e.yaw; e.leg = 0; e.speed = 0;
      }
      return api;
    },
    destroy(type) { for (const e of pick(type)) { const ps = e.robot.destroy({}); for (const p of ps) { group.add(p.mesh); debris.push(p); } } return api; },
    hitboxes(on = true) {
      for (const e of entries) for (const m of e.robot.muzzles) {         // muzzle markers: a dot at the node, a line along its -Z
        const old = m.getObjectByName('muzzle-marker'); if (old) m.remove(old);
        if (!on) continue;
        const g = new THREE.Group(); g.name = 'muzzle-marker';
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffee00, depthTest: false })));
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -0.6)]), new THREE.LineBasicMaterial({ color: 0xffee00, depthTest: false })));
        m.add(g);
      }
      for (const e of entries) for (const h of e.robot.hitboxes) {
        if (!on) { h.node.clear(); continue; }
        if (h.node.children.length) continue;
        const col = h.mult > 1 ? 0xff3355 : h.mult < 1 ? 0x3388ff : 0x33ff88;
        const g = h.shape === 'sphere' ? new THREE.SphereGeometry(h.radius, 12, 8) : new THREE.BoxGeometry(h.half.x * 2, h.half.y * 2, h.half.z * 2);
        h.node.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, wireframe: true, depthTest: false, transparent: true, opacity: 0.7 })));
      }
      return api;
    },
    update(dt) {
      if (!(dt > 0)) return;
      const cam = G.camera || G.gfx.camera;
      for (const e of entries) {
        const r = e.robot, root = r.root, max = e.pace ?? (e.mode === 'run' ? RUN[e.type] : SPEEDS[e.type]);
        let speed = 0, turn = 0;
        if ((e.mode === 'walk' || e.mode === 'run') && max > 0) {
          // patrol 9 m forward and back, turning with a limited yaw rate
          const dirYaw = e.yaw + (e.leg ? Math.PI : 0), span = e.mode === 'run' ? 16 : 9;
          e.target.set(e.home.x - Math.sin(e.yaw) * (e.leg ? 0 : span), root.position.y, e.home.z - Math.cos(e.yaw) * (e.leg ? 0 : span));
          _v.subVectors(e.target, root.position); _v.y = 0;
          const dist = _v.length(), want = dist > 0.3 ? Math.atan2(-_v.x, -_v.z) : dirYaw, dy = wrap(want - e.heading);
          const rate = e.type === 'aegis' ? 0.9 : e.type === 'drone' ? 2.6 : 2.4;
          turn = THREE.MathUtils.clamp(dy * 4, -rate, rate); e.heading += turn * dt;
          const target = max * THREE.MathUtils.clamp(1 - Math.abs(dy) / 1.2, 0.08, 1) * THREE.MathUtils.clamp(dist / 1.5, 0.25, 1);
          e.speed += (target - e.speed) * Math.min(1, dt * 3); speed = e.speed;
          root.position.x += -Math.sin(e.heading) * speed * dt; root.position.z += -Math.cos(e.heading) * speed * dt;
          if (dist < 0.6) e.leg = 1 - e.leg;
        } else if (e.mode === 'circle' && max > 0) {
          const R = e.type === 'drone' ? 3 : 2.2; speed = max; turn = speed / R; e.heading += turn * dt;
          root.position.x += -Math.sin(e.heading) * speed * dt; root.position.z += -Math.cos(e.heading) * speed * dt;
        } else if (e.mode === 'spin') { turn = 1.2; e.heading += turn * dt; }
        else if (e.mode === 'tread') { speed = max; }
        else { e.speed = 0; e.heading += wrap(e.yaw - e.heading) * Math.min(1, dt * 4); root.position.lerp(e.home, Math.min(1, dt * 3)); }
        root.rotation.y = e.heading;
        const inp = e.input;
        inp.speed = e.mode === 'tread' ? speed : undefined; inp.turn = e.mode === 'idle' ? 0 : turn; inp.alert = e.alert;
        inp.aim = e.aimAt === 'camera' ? _o.copy(cam.position) : Array.isArray(e.aimAt) ? _o.fromArray(e.aimAt) : null;
        if (e.fire > 0) { e.fireT -= dt; if (e.fireT <= 0) { e.fireT = 1 / e.fire; r.recoil(); } }
        r.animate(dt, inp);
      }
      if (debris.length) stepDebris(debris, dt, G, origin.y);
    },
    /** Per type: measured draw calls and triangles (robot rendered alone), plus static numbers. */
    report() {
      const out = {};
      for (const e of entries) { if (out[e.type]) continue; out[e.type] = { ...measure(renderer, e.robot), ...robotInfo(e.type, G), buildMs: Math.round(e.ms), hitboxes: e.robot.hitboxes.length, muzzles: e.robot.muzzles.length, unit: e.robot.unit }; }
      return out;
    },
    clearDebris() { clearDebris(debris); return api; },
    dispose() { for (const e of entries) e.robot.dispose(); clearDebris(debris); group.removeFromParent(); entries.length = 0; },
  };
  G.loop?.add({ name: 'robots-gallery', update: (dt) => api.update(dt) });
  if (typeof window !== 'undefined') window.__robots = api;
  api.update(1 / 60);
  return api;
}

/** Render one robot alone into a tiny target and read the renderer's counters. */
function measure(renderer, robot) {
  const parent = robot.root.parent, tmp = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const pos = robot.root.position.clone(), rot = robot.root.rotation.y;
  tmp.add(robot.root); robot.root.position.set(0, 0, 0); robot.root.rotation.y = 0;
  cam.position.set(0, 1.5, -8); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(32, 32), auto = renderer.info.autoReset, prev = renderer.getRenderTarget();
  renderer.info.autoReset = true; renderer.setRenderTarget(rt); renderer.render(tmp, cam);
  const res = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  renderer.setRenderTarget(prev); renderer.info.autoReset = auto; rt.dispose();
  robot.root.position.copy(pos); robot.root.rotation.y = rot; parent?.add(robot.root);
  return res;
}
