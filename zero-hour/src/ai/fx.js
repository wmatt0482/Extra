// Telegraph visuals the AI owns: laser sights, muzzle charge glows, ground warning rings, and a tiny debris
// scatter used when no VFX system takes a destroyed robot's pieces. Everything is unlit additive geometry so
// the wind-ups read at a glance (and bloom picks them up); nothing here adds real lights.
import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(1, 10, 8), RING = new THREE.RingGeometry(0.9, 1, 40);
RING.rotateX(-Math.PI / 2);
const _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color(), _c2 = new THREE.Color();
const glowMat = (hex, opacity = 0.9) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });

/** @param {object} A shared AI context */
export function createFx(A) {
  const G = A.G;
  const rings = [], debris = [], wrecks = [];

  const fx = {
    /**
     * Show a unit's aim line from `from` to `to`. `p` runs 0..1 through the wind-up: the beam goes from thin
     * amber to a solid red just before the shot. The line stops at the first wall.
     */
    laser(e, from, to, p, hex = 0xff2a1a) {
      let m = e.fxLaser;
      if (!m) { m = e.fxLaser = new THREE.Mesh(BOX, glowMat(hex, 0.6)); m.frustumCulled = false; m.renderOrder = 4; G.scene.add(m); }
      _d.copy(to).sub(from);
      let len = _d.length(); if (len < 0.05) { m.visible = false; return; }
      _d.multiplyScalar(1 / len);
      const hit = G.physics?.raycast(from, _d, Math.min(len + 25, 70));
      len = hit ? hit.distance : Math.min(len + 25, 70);
      m.visible = true;
      m.position.copy(from).addScaledVector(_d, len / 2);
      m.quaternion.copy(_q.setFromUnitVectors(_z, _d));
      const w = 0.012 + 0.03 * p;
      m.scale.set(w, w, len);
      m.material.color.copy(_c.setHex(0xffb020).lerp(_c2.setHex(hex), Math.min(1, p * 1.4)));
      m.material.opacity = 0.35 + 0.6 * p;
    },
    /** Charge-up ball at a muzzle; `p` 0..1. */
    glow(e, at, p, hex = 0xff5a2a, size = 0.22) {
      let m = e.fxGlow;
      if (!m) { m = e.fxGlow = new THREE.Mesh(BALL, glowMat(hex)); m.renderOrder = 4; G.scene.add(m); }
      m.visible = true; m.position.copy(at);
      m.material.color.setHex(hex);
      const s = size * (0.25 + 0.75 * p) * (1 + 0.12 * Math.sin(A.now * 40));
      m.scale.setScalar(s); m.material.opacity = 0.55 + 0.4 * p;
    },
    /** Hide a unit's laser and glow (attack ended, cancelled or the unit is gone). */
    hide(e) { if (e.fxLaser) e.fxLaser.visible = false; if (e.fxGlow) e.fxGlow.visible = false; },
    /** Free a unit's telegraph meshes. */
    release(e) {
      for (const k of ['fxLaser', 'fxGlow']) { const m = e[k]; if (m) { G.scene.remove(m); m.material.dispose(); e[k] = null; } }
    },
    /**
     * Ground warning ring: where a blast is about to land. Shrinks (or grows, with `grow`) over `dur` seconds.
     * @returns {object} handle with `.cancel()`
     */
    ring(pos, radius, dur, hex = 0xffa020, grow = false) {
      let r = null;
      for (let i = 0; i < rings.length; i++) if (!rings[i].live) { r = rings[i]; break; }
      if (!r) { r = { mesh: new THREE.Mesh(RING, glowMat(hex, 0.8)), live: false, t: 0, dur: 1, radius: 1, grow: false, cancel() { this.live = false; this.mesh.visible = false; } }; r.mesh.material.side = THREE.DoubleSide; r.mesh.renderOrder = 3; G.scene.add(r.mesh); rings.push(r); }
      r.live = true; r.t = 0; r.dur = dur; r.radius = radius; r.grow = grow;
      r.mesh.material.color.setHex(hex); r.mesh.position.set(pos.x, pos.y + 0.06, pos.z); r.mesh.visible = true;
      return r;
    },
    /** Scatter a destroyed robot's pieces (Object3D list) with simple ballistics, then remove them. */
    scatter(pieces, at) {
      if (!pieces || !pieces.length) return;
      const floor = G.physics?.groundAt(at.x, at.z, at.y + 1.5, 30)?.y ?? at.y;
      for (let i = 0; i < pieces.length && i < 14; i++) {
        const o = pieces[i]?.isObject3D ? pieces[i] : pieces[i]?.object || pieces[i]?.mesh;
        if (!o || !o.isObject3D) continue;
        G.scene.attach(o);
        const a = A.rnd() * 6.283, s = 1.5 + A.rnd() * 3.5;
        debris.push({ o, vx: Math.cos(a) * s, vy: 2.5 + A.rnd() * 3.5, vz: Math.sin(a) * s, sx: (A.rnd() - 0.5) * 9, sz: (A.rnd() - 0.5) * 9, t: 0, floor: floor + 0.08, rest: false, scale: o.scale.x });
      }
    },
    /**
     * Take over the pieces a real robot model returned from destroy() ({ mesh, velocity, spin, ... }, world space):
     * add them to the scene, step them with the model's own stepDebris, shrink and remove them after a while.
     */
    wreckage(pieces, at) {
      if (!pieces || !pieces.length) return;
      for (const p of pieces) G.scene.add(p.mesh);
      wrecks.push({ pieces, t: 0, floor: G.physics?.groundAt(at.x, at.z, at.y + 1.5, 30)?.y ?? at.y - 1 });
      if (wrecks.length > 8) fx.dropWreck(0);
    },
    dropWreck(i) { const w = wrecks[i]; for (const p of w.pieces) p.mesh.removeFromParent(); wrecks.splice(i, 1); },
    /** Per-frame update of rings and debris. */
    tick(dt) {
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i]; if (!r.live) continue;
        r.t += dt;
        const p = Math.min(1, r.t / r.dur);
        if (p >= 1) { r.cancel(); continue; }
        const s = r.grow ? r.radius * (0.15 + 0.85 * p) : r.radius * (1 - 0.25 * p);
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = (0.45 + 0.5 * p) * (0.75 + 0.25 * Math.sin(r.t * (10 + 24 * p)));
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i]; d.t += dt;
        if (!d.rest) {
          d.vy -= 16 * dt;
          d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt;
          d.o.rotation.x += d.sx * dt; d.o.rotation.z += d.sz * dt;
          if (d.o.position.y < d.floor) { d.o.position.y = d.floor; if (Math.abs(d.vy) < 2) d.rest = true; d.vy = -d.vy * 0.3; d.vx *= 0.5; d.vz *= 0.5; d.sx *= 0.4; d.sz *= 0.4; }
        }
        if (d.t > 4) d.o.scale.setScalar(Math.max(0.001, d.scale * (1 - (d.t - 4) / 1.2)));
        if (d.t > 5.2) { d.o.removeFromParent(); debris.splice(i, 1); }
      }
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const w = wrecks[i]; w.t += dt;
        if (w.t < 9) A.stepDebris?.(w.pieces, dt, G, w.floor);
        else if (w.t < 10.2) { const k = Math.max(0.001, 1 - (w.t - 9) / 1.2); for (let j = 0; j < w.pieces.length; j++) w.pieces[j].mesh.scale.setScalar(k); }
        else fx.dropWreck(i);
      }
    },
    /** Remove everything (session end). */
    clear() {
      for (const r of rings) r.cancel();
      for (const d of debris) d.o.removeFromParent();
      debris.length = 0;
      while (wrecks.length) fx.dropWreck(0);
    },
  };
  return fx;
}
