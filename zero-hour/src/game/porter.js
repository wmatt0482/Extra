// The Porter: a small utility drone from Tess's counter. It keeps off the player's left shoulder and fetches loose
// supplies, so nobody has to walk back across a square for salvage. Stage 1 brings what machines drop; stage 2 flies
// further and also brings supplies that lie around. It never touches story items or weapons, and machines ignore it.
// Two draw calls while it is out (the airframe and the rotor blur). Owned through G.inventory upgrade 'porter'.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, glowMaterial } from './pickups.js';

const RANGE = [0, 15, 28], SPEED = 13, HOLD = 3, REACH = 0.42;
const DROPPED = new Set(['salvage', 'credits', 'cell']), LOOSE = new Set(['salvage', 'credits', 'cell', 'medkit', 'core']);
const ROTORS = [[-0.17, -0.13], [0.17, -0.13], [-0.17, 0.13], [0.17, 0.13]];
const _eye = new THREE.Vector3(), _goal = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Airframe: nose towards -z, about 0.5 m across the ducts. */
function airframe() {
  const WHITE = 0xd9dcdc, DARK = 0x24292e, ORANGE = 0xe0641c, STEEL = 0x767e86, LAMP = 0x5be38a, p = [];
  const hull = new THREE.SphereGeometry(0.1, 14, 10).scale(0.92, 0.62, 1.5); p.push(tint(hull, WHITE));
  p.push(tint(new THREE.BoxGeometry(0.13, 0.03, 0.2).translate(0, -0.052, 0.01), DARK), tint(new THREE.BoxGeometry(0.03, 0.014, 0.2).translate(0, 0.058, 0.01), ORANGE));
  p.push(tint(new THREE.CylinderGeometry(0.036, 0.042, 0.05, 14).rotateX(Math.PI / 2).translate(0, -0.004, -0.142), DARK), tint(new THREE.SphereGeometry(0.026, 12, 8).translate(0, -0.004, -0.16), LAMP, 3));
  for (const [x, z] of ROTORS) {
    p.push(tint(new THREE.TorusGeometry(0.082, 0.011, 6, 20).rotateX(Math.PI / 2).translate(x, 0.03, z), DARK), tint(new THREE.CylinderGeometry(0.017, 0.021, 0.045, 10).translate(x, 0.022, z), STEEL));
    const arm = new THREE.BoxGeometry(Math.hypot(x, z) * 0.95, 0.018, 0.026).rotateY(-Math.atan2(z, x)).translate(x * 0.52, 0.018, z * 0.52); p.push(tint(arm, STEEL));
    p.push(tint(new THREE.BoxGeometry(0.02, 0.012, 0.012).translate(x * 1.48, 0.03, z), z < 0 ? LAMP : ORANGE, 2.4));
  }
  for (const x of [-0.045, 0.045]) p.push(tint(new THREE.BoxGeometry(0.012, 0.09, 0.02).rotateZ(x * 5).translate(x * 1.25, -0.1, 0), STEEL), tint(new THREE.BoxGeometry(0.03, 0.012, 0.03).translate(x * 0.95, -0.146, 0), ORANGE));
  const g = mergeGeometries(p, false); for (const q of p) q.dispose(); return g;
}

export function createPorter(G, deps) {
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), load = [];
  let root = null, body = null, blur = null, out = false, target = null, home = true, look = 0, late = 0, t = 0, yaw = 0;

  function build() {
    if (root || !G.scene) return !!root;
    root = new THREE.Group(); root.name = 'porter'; root.visible = false;
    body = new THREE.Mesh(airframe(), glowMaterial());
    const discs = ROTORS.map(([x, z]) => new THREE.CircleGeometry(0.074, 18).rotateX(-Math.PI / 2).translate(x, 0.034, z));
    blur = new THREE.Mesh(mergeGeometries(discs, false), new THREE.MeshBasicMaterial({ color: 0x9aa4ad, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    blur.renderOrder = 4; root.add(body, blur); G.scene.add(root); return true;
  }
  /** Where it waits: ahead and to the left of the eye, pulled in when a wall is in the way. */
  function station(out3) {
    const P = G.player, y = P.yaw, aim = (P.ads || 0) * 0.6;
    out3.set(-Math.sin(y) * 2.5 - Math.cos(y) * (2 + aim), 0.5 + aim * 0.4 + Math.sin(t * 1.7) * 0.05, -Math.cos(y) * 2.5 + Math.sin(y) * (2 + aim));
    const d = out3.length(); _w.copy(out3).multiplyScalar(1 / d);
    const hit = G.physics?.raycast?.(_eye, _w, d + 0.35); if (hit) out3.copy(_w).multiplyScalar(Math.max(0.2, hit.distance - 0.35));
    return out3.add(_eye);
  }
  const alive = (p) => p && !p.gone && deps.pickups.list.includes(p);
  function choose(level) {
    let best = null, score = 1e9; const near = load.length > 0, from = near ? pos : G.player.pos;
    for (const p of deps.pickups.list) {
      if (p.vel || p.carried || p.pull > 0 || p.age < 0.9) continue;
      if (!(p.tag === 'drop' ? DROPPED.has(p.kind) || level > 1 && LOOSE.has(p.kind) : level > 1 && LOOSE.has(p.kind) && !p.flag)) continue;
      const mine = p.pos.distanceTo(G.player.pos); if (mine > RANGE[level] || mine < 2.4) continue;
      const d = p.pos.distanceTo(from); if (d >= score || near && d > 7) continue;
      if (!deps.pickups.wanted(p)) continue;
      _w.copy(p.pos); _w.y += 0.45;
      if (!G.physics.lineOfSight(pos, _w) || !G.physics.lineOfSight(_eye, _w)) continue;
      best = p; score = d;
    }
    return best;
  }
  function letGo() { for (const p of load) if (alive(p)) { p.carried = false; p.pos.y = Math.max(p.rest, p.pos.y); p.vel = new THREE.Vector3(0, 0, 0); } load.length = 0; target = null; }
  function hide() { if (!out) return; out = false; letGo(); if (root) root.visible = false; }

  const api = {
    /** True while the drone is in the air. */
    get active() { return out; },
    /** Read-only state (tests, debug). */
    get state() { return { active: out, pos, load: load.length, fetching: !!target }; },
    update(dt, cinematic) {
      const level = deps.inventory.upgradeLevel('porter'), P = G.player;
      if (!level || !P || P.alive === false || cinematic || G.state.mode !== 'play') { hide(); return; }
      if (!build()) return;
      t += dt; _eye.copy(P.pos); _eye.y += Math.max(0.7, (P.height || 1.8) - 0.15);
      if (!out || pos.distanceToSquared(_eye) > (target || load.length ? 2500 : 324)) { out = true; letGo(); station(pos); vel.set(0, 0, 0); yaw = P.yaw; root.visible = true; }
      if (target && (!alive(target) || target.pull > 0)) target = null;
      if (!target && load.length < HOLD && (look -= dt) <= 0) { look = 0.25; target = choose(level); }
      home = !target && !load.length;
      if (target) { _goal.copy(target.pos); _goal.y += 0.3; } else if (load.length) { _goal.copy(_eye); _goal.y -= 0.35; } else station(_goal);
      // steer: fast when far, easing in; the frame leans into the move
      _v.copy(_goal).sub(pos); const d = _v.length(), want = Math.min(SPEED, d * (home ? 4.5 : 6) + (home ? 0 : 1.6));
      if (d > 1e-4) _v.multiplyScalar(want / d);
      vel.lerp(_v, 1 - Math.exp(-dt * (home ? 5 : 8))); pos.addScaledVector(vel, dt);
      if (home) {                                                                       // swinging round with the player: slide along walls, not through them
        _w.copy(pos).sub(_eye); const reach = _w.length();
        if (reach > 0.3) { _w.multiplyScalar(1 / reach); const hit = G.physics.raycast(_eye, _w, reach + 0.2); if (hit) pos.copy(_eye).addScaledVector(_w, Math.max(0.2, hit.distance - 0.25)); }
      }
      if (target && d < REACH) { target.carried = true; load.push(target); target = null; look = 0; late = 0; }
      if (load.length && !target) {
        late += dt;
        if (d < 1.15 || late > 5) {                                                     // delivered (or the player ran round a corner: hand over anyway)
          for (const p of load) { if (!alive(p)) continue; p.carried = false; if (deps.pickups.wanted(p)) deps.pickups.take(p); else { p.pos.copy(P.pos); p.pos.y = p.rest = P.pos.y; } }
          load.length = 0; late = 0; look = 0.15;
        }
      }
      load.forEach((p, i) => { p.pos.set(pos.x + (i - (load.length - 1) / 2) * 0.12, pos.y - 0.3, pos.z); });
      const speed = Math.hypot(vel.x, vel.z), face = speed > 1.6 ? Math.atan2(-vel.x, -vel.z) : P.yaw;
      yaw += Math.atan2(Math.sin(face - yaw), Math.cos(face - yaw)) * (1 - Math.exp(-dt * 6));
      root.position.copy(pos); root.rotation.set(-Math.min(0.42, speed * 0.035), yaw, Math.sin(t * 2.3) * 0.03, 'YXZ');
      blur.material.opacity = 0.17 + 0.05 * Math.sin(t * 61);
      const c = G.camera?.position; root.visible = !c || c.distanceToSquared(pos) > 0.3;       // never across the lens
    },
    reset() { hide(); },
  };
  return api;
}
