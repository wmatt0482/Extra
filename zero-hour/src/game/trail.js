// The guide trail: arrow lights on the ground along the walking route to the current objective, a stretch at a time.
// The route comes from the machines' navigation grid. Where the grid cannot get all the way (a barrier to vault, a
// ladder) the trail runs as far as it can and the HUD marker does the rest. Arrows keep their place on the street
// while the player walks, because they are counted back from the goal.
import * as THREE from 'three';

export const TRAIL = {
  step: 1.9, from: 2.2, length: 26, max: 14, near: 5,       // metres between arrows, to the first one, to the last one; most arrows; no trail this close to the goal
  again: 0.4, stray: 2.6, old: 9, oldPart: 4,               // s between looks; metres off the route, or seconds of age (whole, partial), that call for a new search
  nodes: 16000, color: 0xffb224,
};
const DOWN = new THREE.Vector3(0, -1, 0), FWD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0);

function arrowGeometry() {
  // a flat chevron, half a metre wide, pointing along -Z
  const w = 0.3, d = 0.26, k = 0.17, y = 0;
  const p = [[-w, y, d * 0.5 + k * 0.5], [0, y, -d * 0.5 + k * 0.5 - 0.02], [0, y, -d * 0.5 - k * 0.5 - 0.02], [-w, y, d * 0.5 - k * 0.5], [w, y, d * 0.5 + k * 0.5], [w, y, d * 0.5 - k * 0.5]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]);
  return g;
}

export function createTrail(C) {
  const G = C.G;
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1.15, 1, 1.15), _c = new THREE.Color(), _from = new THREE.Vector3(), base = new THREE.Color(TRAIL.color);
  const goalWas = new THREE.Vector3(1e9, 0, 0);
  const spots = [];               // { pos, q, s, at }: arrows on the ground now, `at` metres before the end of the route
  let mesh = null, route = null, age = 0, timer = 0, shown = 0, clock = 0, state = 'off';
  const stats = { searches: 0, ms: 0, worst: 0, none: 0 };

  function ensure() {
    if (mesh || !G.scene) return mesh;
    mesh = new THREE.InstancedMesh(arrowGeometry(), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), TRAIL.max);
    mesh.name = 'guide.trail'; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.count = 0; mesh.visible = false;
    mesh.setColorAt(0, _c.set(0)); G.scene.add(mesh);
    return mesh;
  }

  /** The objective marker to lead to: the nearest place, kept until another one is clearly nearer. Null when there is none. */
  let led = null;
  function goal() {
    let best = null, held = null;
    for (const m of G.missions.markers) {
      if (!m.visible || m.kind !== 'objective' || m.ref?.enemy) continue;
      if (!best || m.distance < best.distance) best = m;
      if (led !== null && m.id === led) held = m;
    }
    if (held && held.distance < best.distance + 8) best = held;
    led = best?.id ?? null;
    return best;
  }

  /** Ask the navigation grid for the walking route to marker `m`. */
  function search(P, m) {
    const t0 = performance.now();
    let path = null;
    try { path = G.nav?.findPath?.(P.pos, m.pos, { snap: 4, partial: true, maxNodes: TRAIL.nodes, weight: 1.5 }); } catch { path = null; }
    const ms = performance.now() - t0; stats.searches++; stats.ms += ms; stats.worst = Math.max(stats.worst, ms);
    route = null; age = 0; goalWas.copy(m.pos); spots.length = 0;
    if (!path || path.length < 2 || (path.partial && path.at(-1).distanceTo(m.pos) > P.pos.distanceTo(m.pos) - 3)) { stats.none++; state = 'no route'; return; }    // none, or it would lead nowhere
    const at = [0]; for (let i = 1; i < path.length; i++) at.push(at[i - 1] + path[i].distanceTo(path[i - 1]));
    route = { path, at, total: at.at(-1), partial: !!path.partial }; state = route.partial ? 'part way' : 'on';
  }

  /** Where the player is along the route: metres walked in `along`, and how far off it they stand. */
  let along = 0;
  function follow(P) {
    let best = Infinity;
    for (let i = 1; i < route.path.length && route.at[i - 1] < along + 14; i++) {
      const a = route.path[i - 1], b = route.path[i], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const f = l2 > 1e-6 ? Math.min(1, Math.max(0, ((P.pos.x - a.x) * dx + (P.pos.z - a.z) * dz) / l2)) : 0, d = Math.hypot(a.x + dx * f - P.pos.x, a.z + dz * f - P.pos.z);
      if (d < best - 0.01) { best = d; along = route.at[i - 1] + (route.at[i] - route.at[i - 1]) * f; }
    }
    return best;
  }

  /** Put arrows on the ground for the next stretch, at every step counted back from the end of the route. */
  function lay() {
    const { path, at, total } = route; let i = 1;
    const keep = new Map(spots.map((q) => [q.at, q])); spots.length = 0;
    for (let k = Math.floor((total - along - TRAIL.from) / TRAIL.step); k >= 0 && spots.length < TRAIL.max; k--) {
      const s = total - k * TRAIL.step, id = k * TRAIL.step; if (s - along > TRAIL.length) break;
      if (keep.has(id)) { spots.push(keep.get(id)); continue; }
      while (i < path.length - 1 && at[i] < s) i++;
      const a = path[i - 1], b = path[i], l = at[i] - at[i - 1];
      _d.copy(b).sub(a).setY(0); if (_d.lengthSq() < 1e-6) continue; _d.normalize();
      _o.copy(a).lerp(b, l > 1e-4 ? Math.min(1, (s - at[i - 1]) / l) : 1);
      const hit = G.physics?.raycast?.(_from.copy(_o).setY(_o.y + 1.1), DOWN, 2.6), n = hit?.normal;
      _q.setFromUnitVectors(FWD, _d); if (Math.abs(_d.z - 1) < 1e-4) _q.setFromAxisAngle(UP, Math.PI);
      if (n && n.y > 0.5) _q.premultiply(_q2.setFromUnitVectors(UP, n));
      spots.push({ pos: new THREE.Vector3(_o.x, (hit ? hit.point.y : _o.y) + 0.05, _o.z), q: _q.clone(), s, at: id });
    }
  }

  const api = {
    stats, spots,
    /** 'off' | 'on' | 'part way' (the grid ends before the goal) | 'no route' | 'near' */
    get state() { return state; },
    /** Where the route ends (short of the goal when `state` is 'part way'), or null. */
    get end() { return route ? route.path.at(-1) : null; },
    /** Metres of walking left along the route. */
    get length() { return route ? route.total - along : 0; },
    clear() { spots.length = 0; route = null; along = 0; shown = 0; timer = 0; state = 'off'; if (mesh) { mesh.visible = false; mesh.count = 0; } },
    update(dt, wanted) {
      const P = G.player, m = wanted ? goal() : null, far = m && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) > TRAIL.near;
      timer -= dt; clock += dt; age += dt;
      if (far) {
        // the route stands until the goal moves, the player leaves it, or it is old (a door may have opened since)
        const off = route ? follow(P) : 0;
        if (goalWas.distanceToSquared(m.pos) > 1) timer = 0;
        if (timer <= 0) {
          timer = TRAIL.again;
          if (!route || off > TRAIL.stray || goalWas.distanceToSquared(m.pos) > 1 || age > (route.partial ? TRAIL.oldPart : TRAIL.old)) { along = 0; search(P, m); if (!route) timer = TRAIL.oldPart; }
          if (route) lay();
        }
      } else state = wanted ? 'near' : 'off';
      const want = far && spots.length ? 1 : 0;
      shown += (want - shown) * Math.min(1, dt * (want ? 4 : 7));
      if (shown < 0.02 && !want) { if (mesh?.visible) { mesh.visible = false; spots.length = 0; route = null; } return; }
      if (!spots.length || !ensure()) return;
      const n = Math.min(spots.length, TRAIL.max);
      for (let i = 0; i < n; i++) {
        const q = spots[i], ahead = q.s - along;
        const wave = 0.5 + 0.5 * Math.cos((q.at / 7 + clock * 0.9) * Math.PI * 2);      // light runs toward the goal
        const edge = Math.min(1, Math.max(0, (ahead - 0.6) / 1.8)) * Math.min(1, Math.max(0, (TRAIL.length - ahead) / 9 + 0.1));
        mesh.setMatrixAt(i, _m.compose(q.pos, q.q, _s));
        mesh.setColorAt(i, _c.copy(base).multiplyScalar(shown * edge * (0.45 + 1.5 * wave * wave)));
      }
      mesh.count = n; mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
  };
  return api;
}
