// Collision world. Static level geometry is merged into one BVH (three-mesh-bvh); doors and other
// switchable blockers are dynamic boxes. Everything is in world space, metres, Y up.
//   physics.addStaticMesh(mesh, { surface })   during world build
//   physics.build()                            once after the world is assembled (and again after late additions)
//   physics.raycast / lineOfSight / resolveCapsule / groundAt / overlapSphere   at runtime
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SURFACES = ['concrete', 'asphalt', 'metal', 'wood', 'dirt', 'grass', 'glass', 'tile', 'grate', 'gravel', 'water', 'brick', 'plastic', 'carpet'];
const surfaceIndex = (s) => { const i = SURFACES.indexOf(s); return i < 0 ? 0 : i; };

export function createPhysics() {
  const pending = [];        // world-space, non-indexed geometries: position + surf
  let bvh = null, merged = null, dirty = false;
  const dyn = new Map();     // id -> { id, box: Box3, enabled, surface, data }

  const _ray = new THREE.Ray();
  const _box = new THREE.Box3();
  const _seg = new THREE.Line3();
  const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
  const _sphere = new THREE.Sphere();
  const _hit = { point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0, surface: 'concrete', dynamic: null };
  const _down = new THREE.Vector3(0, -1, 0), _o = new THREE.Vector3();

  function addStaticGeometry(geometry, matrixWorld, surface = 'concrete') {
    const src = geometry.index ? geometry.toNonIndexed() : geometry;
    const pos = src.getAttribute('position').clone();
    if (matrixWorld) pos.applyMatrix4(matrixWorld);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pos);
    g.setAttribute('surf', new THREE.BufferAttribute(new Uint8Array(pos.count).fill(surfaceIndex(surface)), 1));
    pending.push(g); dirty = true;
  }

  const api = {
    SURFACES,
    /** Register a mesh's geometry (with its world transform) as static collision. */
    addStaticMesh(mesh, opts = {}) { mesh.updateWorldMatrix(true, false); addStaticGeometry(mesh.geometry, mesh.matrixWorld, opts.surface); },
    addStaticGeometry,
    /** Axis-aligned box collider. min/max: Vector3-likes or [x,y,z]. */
    addStaticBox(min, max, opts = {}) {
      const a = Array.isArray(min) ? min : [min.x, min.y, min.z], b = Array.isArray(max) ? max : [max.x, max.y, max.z];
      const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      addStaticGeometry(g, null, opts.surface);
    },
    /** (Re)build the BVH from everything registered so far. Cheap enough to call after late additions. */
    build() {
      if (!pending.length) { bvh = null; merged = null; dirty = false; return; }
      merged = mergeGeometries(pending, false);
      bvh = new MeshBVH(merged, { maxLeafTris: 8 });
      dirty = false;
      return { triangles: merged.index ? merged.index.count / 3 : merged.attributes.position.count / 3 };
    },
    get ready() { return !!bvh && !dirty; },
    get bvh() { return bvh; },
    get geometry() { return merged; },
    clear() { pending.length = 0; bvh = null; merged = null; dyn.clear(); },

    // --- dynamic blockers (doors, shutters, force fields) --------------------
    addDynamicBox(id, box, opts = {}) { const d = { id, box: box.clone(), enabled: opts.enabled !== false, surface: opts.surface || 'metal', data: opts.data || null }; dyn.set(id, d); return d; },
    setDynamicEnabled(id, enabled) { const d = dyn.get(id); if (d) d.enabled = !!enabled; },
    setDynamicBox(id, box) { const d = dyn.get(id); if (d) d.box.copy(box); },
    removeDynamic(id) { dyn.delete(id); },
    /** Enabled dynamic boxes within `r` metres of a point, written into `out` (an array). Returns out. */
    dynamicsNear(pos, r, out = []) { out.length = 0; for (const d of dyn.values()) if (d.enabled && d.box.distanceToPoint(pos) <= r) out.push(d); return out; },

    /**
     * Closest hit along a ray, or null. `dir` must be normalised.
     * The returned object is reused between calls: copy what you keep.
     * -> { point, normal, distance, surface, dynamic }
     */
    raycast(origin, dir, maxDist = 500, opts = {}) {
      let best = maxDist, found = false;
      _ray.origin.copy(origin); _ray.direction.copy(dir);
      if (bvh) {
        const h = bvh.raycastFirst(_ray, THREE.DoubleSide, 0, maxDist);
        if (h) {
          found = true; best = h.distance;
          _hit.point.copy(h.point); _hit.distance = h.distance; _hit.dynamic = null;
          _hit.normal.copy(h.face.normal); if (_hit.normal.dot(dir) > 0) _hit.normal.negate();
          _hit.surface = SURFACES[merged.attributes.surf.getX(h.face.a)] || 'concrete';
        }
      }
      if (!opts.staticOnly) for (const d of dyn.values()) {
        if (!d.enabled) continue;
        const p = _ray.intersectBox(d.box, _p1);
        if (!p) continue;
        const dist = p.distanceTo(origin);
        if (dist >= best) continue;
        found = true; best = dist;
        _hit.point.copy(p); _hit.distance = dist; _hit.surface = d.surface; _hit.dynamic = d;
        d.box.getCenter(_c); d.box.getSize(_v);
        _n.copy(p).sub(_c); _n.set(_n.x / _v.x, _n.y / _v.y, _n.z / _v.z);
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        _hit.normal.set(ax >= ay && ax >= az ? Math.sign(_n.x) : 0, ay > ax && ay >= az ? Math.sign(_n.y) : 0, az > ax && az > ay ? Math.sign(_n.z) : 0);
      }
      return found ? _hit : null;
    },
    /** True when nothing solid lies between two points. */
    lineOfSight(a, b) {
      _v.copy(b).sub(a); const dist = _v.length(); if (dist < 1e-4) return true;
      _v.multiplyScalar(1 / dist);
      return !api.raycast(a, _v, dist - 0.02);
    },
    /** Ground under (x, z): casts down from yFrom. -> { y, surface, normal } | null (object reused). */
    groundAt(x, z, yFrom = 60, maxDrop = 200) {
      _o.set(x, yFrom, z);
      const h = api.raycast(_o, _down, maxDrop);
      return h ? { y: h.point.y, surface: h.surface, normal: h.normal } : null;
    },
    /**
     * Push a capsule (segment start..end, radius) out of everything it overlaps. Mutates start/end.
     * `out` receives the total displacement. Call after moving the capsule; use out.y > 0 with a small
     * horizontal component to detect standing on ground.
     */
    resolveCapsule(start, end, radius, out = new THREE.Vector3()) {
      _seg.start.copy(start); _seg.end.copy(end);
      if (bvh) {
        _box.makeEmpty(); _box.expandByPoint(start); _box.expandByPoint(end);
        _box.min.addScalar(-radius); _box.max.addScalar(radius);
        bvh.shapecast({
          intersectsBounds: (b) => b.intersectsBox(_box),
          intersectsTriangle: (tri) => {
            const d = tri.closestPointToSegment(_seg, _p1, _p2);
            if (d < radius) {
              const depth = radius - d;
              _n.copy(_p2).sub(_p1);
              if (_n.lengthSq() < 1e-10) tri.getNormal(_n); else _n.normalize();
              _seg.start.addScaledVector(_n, depth); _seg.end.addScaledVector(_n, depth);
            }
          },
        });
      }
      for (const d of dyn.values()) {
        if (!d.enabled) continue;
        d.box.getCenter(_c);
        _seg.closestPointToPoint(_c, true, _p2);        // capsule axis point nearest the box
        d.box.clampPoint(_p2, _p1);                     // box point nearest that
        _n.copy(_p2).sub(_p1);
        let dist = _n.length();
        if (dist < 1e-6) {                              // axis is inside the box: leave along the shallowest horizontal face
          const px = Math.min(_p2.x - d.box.min.x, d.box.max.x - _p2.x), pz = Math.min(_p2.z - d.box.min.z, d.box.max.z - _p2.z);
          if (px < pz) _n.set(_p2.x - d.box.min.x < d.box.max.x - _p2.x ? -1 : 1, 0, 0); else _n.set(0, 0, _p2.z - d.box.min.z < d.box.max.z - _p2.z ? -1 : 1);
          const depth = Math.min(px, pz) + radius;
          _seg.start.addScaledVector(_n, depth); _seg.end.addScaledVector(_n, depth);
        } else if (dist < radius) {
          _n.multiplyScalar(1 / dist);
          _seg.start.addScaledVector(_n, radius - dist); _seg.end.addScaledVector(_n, radius - dist);
        }
      }
      out.copy(_seg.start).sub(start);
      start.copy(_seg.start); end.copy(_seg.end);
      return out;
    },
    /** True when a sphere touches any collider. */
    overlapSphere(center, radius) {
      _sphere.center.copy(center); _sphere.radius = radius;
      if (bvh && bvh.intersectsSphere(_sphere)) return true;
      for (const d of dyn.values()) if (d.enabled && d.box.intersectsSphere(_sphere)) return true;
      return false;
    },
    /** Wireframe of the static collision mesh, for debugging. */
    debugMesh() { return merged ? new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ wireframe: true, color: 0x00ff88, transparent: true, opacity: 0.25 })) : null; },
  };
  return api;
}

export default { name: 'physics', init(G) { G.physics = createPhysics(); } };
