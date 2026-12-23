// ROBOTS debris helper: a small ballistic simulation for the pieces returned by robot.destroy().
// Optional: the AI or VFX stream can run its own. No allocations per step.
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * Step debris pieces: gravity, ground bounce (G.physics.groundAt when available, else y = floorY), spin,
 * rolling friction, sleep. Pieces at rest get piece.rest = true.
 * @param {Array} pieces from robot.destroy()
 * @param {number} dt
 * @param {object} [G] game context (physics is optional)
 * @param {number} [floorY=0] fallback ground height
 * @returns {number} how many pieces are still moving
 */
export function stepDebris(pieces, dt, G, floorY = 0) {
  let moving = 0;
  dt = Math.min(dt, 0.05);
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i]; if (p.rest) continue;
    const m = p.mesh, v = p.velocity; p.age += dt;
    v.y -= 9.81 * dt;
    m.position.addScaledVector(v, dt);
    const w = p.spin.length();
    if (w > 1e-3) { _q.setFromAxisAngle(_a.copy(p.spin).multiplyScalar(1 / w), w * dt); m.quaternion.premultiply(_q); }
    // world centre of the piece (its geometry is not centred on the mesh origin)
    _c.copy(p.center).applyQuaternion(m.quaternion).add(m.position);
    let gy = floorY;
    const g = G?.physics?.ready ? G.physics.groundAt?.(_c.x, _c.z, _c.y + 0.6) : null;
    if (g) gy = g.y;
    const r = Math.min(p.radius * 0.55, 0.22), pen = gy + r - _c.y;
    if (pen > 0) {
      m.position.y += pen;
      if (v.y < 0) v.y = -v.y * 0.32;
      v.x *= 0.72; v.z *= 0.72; p.spin.multiplyScalar(0.6);
      if (Math.abs(v.y) < 0.6 && v.x * v.x + v.z * v.z < 0.05) { p.rest = true; v.set(0, 0, 0); p.spin.set(0, 0, 0); continue; }
    }
    if (p.age > 8) { p.rest = true; continue; }
    moving++;
  }
  return moving;
}

/** Remove debris meshes from the scene (their geometry and material are shared: nothing to dispose). */
export function clearDebris(pieces) { for (const p of pieces) p.mesh.removeFromParent(); pieces.length = 0; }
