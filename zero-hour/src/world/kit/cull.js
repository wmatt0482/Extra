// What the renderer does not need to see. Frustum culling alone is not enough for a street with nine furnished
// buildings on it, so the district is also culled by distance, by room and prop by prop:
//   static meshes    inside a building: drawn near it only. Outside: up to a range that grows with their largest piece
//   dynamic objects  doors, gates, machinery: a range that grows with their size
//   placed models    one instanced draw per model part; the instances in view are packed to the front of the buffer
// Everything here works through layer masks (`layers.mask` 0 = on no layer), which the shadow pass respects too.
// `visible` stays free for sectors that hide things for their own reasons.
import * as THREE from 'three';

/** Range multiplier per quality preset. */
const SCALE = { low: 0.55, medium: 0.75, high: 1, ultra: 1.6 };
const INSIDE = 42;            // metres at which the inside of a building is dropped (its shell, doors and windows stay)
const BELOW = 18;             // the same for rooms below the pavement while the camera is above it
const PER_METRE = 42;         // range per metre of size: about 20 pixels tall at 1080p
const NEAR_SHADOW = 34;       // small moving things cast no sun shadow beyond this
const AROUND = 20;            // models this close stay in the list when they are behind the camera (their shadows show)

export function createCuller(core, G) {
  const statics = [], movers = [], groups = [];
  const cam = new THREE.Vector3(), dir = new THREE.Vector3(), last = new THREE.Vector3(1e6, 0, 0), lastDir = new THREE.Vector3(), v = new THREE.Vector3(), box = new THREE.Box3(), m4 = new THREE.Matrix4();
  let tick = 0, built = false, below = false, lastQ = '', rooms = [];
  const api = core.cull = { statics, movers, groups, stats: { shownStatic: 0, shownMovers: 0, shownInstances: 0, instances: 0 } };

  const boxDist = (b, p) => { const x = Math.max(b.min.x - p.x, 0, p.x - b.max.x), y = Math.max(b.min.y - p.y, 0, p.y - b.max.y), z = Math.max(b.min.z - p.z, 0, p.z - b.max.z); return Math.sqrt(x * x + y * y + z * z); };
  const inRoom = (p) => { for (const r of rooms) if (r.containsPoint(p)) return true; return false; };
  const mask = (o, on) => { const k = on ? 1 : 0; if (o.layers.mask !== k) o.layers.mask = k; };

  /** Collect everything once the district is assembled (matrices up to date, before the scene is shown). */
  api.build = () => {
    rooms = core.reg.zones.filter((z) => z.interior > 0).map((z) => z.box);
    for (const o of core.root.children.slice()) {
      if (!o.isMesh || !o.frustumCulled || o.isInstancedMesh || !o.geometry?.boundingBox) continue;
      const u = o.userData;
      statics.push({ o, box: o.geometry.boundingBox, range: u.caster ? 1e9 : Math.max(46, (u.edge ?? 50) * PER_METRE), inside: !!u.inside, casts: o.castShadow });
    }
    for (const g of core.dynamic.children) {
      if (/^(control:core|title)/.test(g.name)) continue;
      const list = []; box.makeEmpty();
      g.traverse((o) => { if (!o.isMesh || !o.geometry || !o.frustumCulled || o.isInstancedMesh || o.layers.mask !== 1) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); list.push(o); });
      if (!list.length || box.isEmpty()) continue;
      const c = box.getCenter(new THREE.Vector3()), size = box.getSize(v).length();
      movers.push({ g, list, off: c.clone().sub(new THREE.Vector3().setFromMatrixPosition(g.matrixWorld)), r: size / 2, range: Math.max(38, size * PER_METRE * 0.8), inside: inRoom(c), shadow: size < 6 ? null : false });
    }
    collectModels(); built = true;
  };

  /** Join the per-cell instanced meshes of one model part into a single draw and keep every matrix aside. */
  function collectModels() {
    const by = new Map();
    for (const o of core.root.children) {
      if (!o.isInstancedMesh || !o.name.startsWith('kit:model:')) continue;
      const k = o.geometry.uuid + '|' + o.material.uuid; let e = by.get(k); if (!e) by.set(k, (e = [])); e.push(o);
    }
    for (const list of by.values()) {
      let n = 0; for (const o of list) n += o.count;
      const src = list[0], im = new THREE.InstancedMesh(src.geometry, src.material, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = src.name; im.castShadow = src.castShadow; im.receiveShadow = src.receiveShadow;
      im.matrixAutoUpdate = false; im.frustumCulled = false; im.renderOrder = src.renderOrder; Object.assign(im.userData, src.userData, { detail: false });
      const mats = new Float32Array(n * 16), at = new Float32Array(n * 5); let i = 0;
      if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere(); const s = src.geometry.boundingSphere;
      for (const o of list) {
        mats.set(o.instanceMatrix.array.subarray(0, o.count * 16), i * 16);
        for (let k = 0; k < o.count; k++, i++) {
          m4.fromArray(mats, i * 16); v.copy(s.center).applyMatrix4(m4); const r = s.radius * m4.getMaxScaleOnAxis();
          at[i * 5] = v.x; at[i * 5 + 1] = v.y; at[i * 5 + 2] = v.z; at[i * 5 + 3] = r;
          at[i * 5 + 4] = inRoom(v) ? -INSIDE : Math.max(40, r * 2 * PER_METRE * 0.8);      // negative: inside a building
        }
        o.removeFromParent(); o.dispose();
      }
      core.root.add(im); groups.push({ im, n, mats, at, sum: -1 }); api.stats.instances += n;
    }
  }

  /** The camera is in the tunnels, with no line of sight to the surface: nothing above the pavement is drawn. */
  api.setBelow = (on) => { if (below !== !!on) { below = !!on; last.x = 1e6; } };

  function cullStatics(k) {
    const indoors = inRoom(cam); let shown = 0;
    for (const e of statics) {
      let on;
      if (below && e.box.min.y > -0.75) on = false;
      else {
        const d = boxDist(e.box, cam);
        on = e.inside ? d < (e.box.max.y < -0.6 && cam.y > 0.3 ? BELOW : INSIDE * Math.max(0.8, k)) : d < e.range * k;
        if (on && e.inside && e.casts) e.o.castShadow = indoors;            // furniture casts only while the camera is in a room with it
      }
      mask(e.o, on); if (on) shown++;
    }
    api.stats.shownStatic = shown; shown = 0;
    for (const e of movers) {
      v.setFromMatrixPosition(e.g.matrixWorld).add(e.off); const d = Math.max(0, v.distanceTo(cam) - e.r);
      const on = !(below && v.y - e.r > -0.75) && d < (e.inside ? INSIDE * Math.max(0.8, k) : e.range * k);
      for (const o of e.list) mask(o, on);
      if (on) shown++;
      if (e.shadow !== false) {
        const near = d < NEAR_SHADOW;
        if (!near && e.shadow === null) { e.shadow = e.list.filter((o) => o.castShadow); for (const o of e.shadow) o.castShadow = false; }
        else if (near && e.shadow) { for (const o of e.shadow) o.castShadow = true; e.shadow = null; }
      }
    }
    api.stats.shownMovers = shown;
  }

  function cullModels(k) {
    const c = G.camera, half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.hypot(1, c.aspect)) + 0.3, cosH = Math.cos(Math.min(half, 1.5)), sinH = Math.sin(Math.min(half, 1.5));
    let total = 0;
    for (const e of groups) {
      const { at, mats, im } = e, out = im.instanceMatrix.array; let w = 0, sum = 0;
      for (let i = 0, j = 0; i < e.n; i++, j += 5) {
        const y = at[j + 1]; if (below && y > -0.75) continue;
        const dx = at[j] - cam.x, dy = y - cam.y, dz = at[j + 2] - cam.z, r = at[j + 3], d = Math.sqrt(dx * dx + dy * dy + dz * dz), lim = at[j + 4];
        if (d - r > (lim < 0 ? (y < -0.6 && cam.y > 0.3 ? BELOW : INSIDE * Math.max(0.8, k)) : lim * k)) continue;
        if (d - r > AROUND) {                                                 // sphere against the view cone, 17 degrees wider than the picture
          const f = dx * dir.x + dy * dir.y + dz * dir.z, side = Math.sqrt(Math.max(0, d * d - f * f));
          if (side * cosH - f * sinH > r) continue;
        }
        sum = (sum * 31 + i + 1) | 0; const a = i * 16, b = w * 16; for (let q = 0; q < 16; q++) out[b + q] = mats[a + q]; w++;
      }
      total += w; mask(im, w > 0);
      if (sum !== e.sum || w !== im.count) { e.sum = sum; im.count = w; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, w * 16); im.instanceMatrix.needsUpdate = true; }
    }
    api.stats.shownInstances = total;
  }

  /** Once per frame: does its work only when the camera has moved about a metre or turned about five degrees. */
  api.update = (dt) => {
    if (!built || !G.camera) return;
    G.camera.getWorldPosition(cam); G.camera.getWorldDirection(dir); tick -= dt;
    const q = G.gfx?.quality || 'high', far = cam.distanceToSquared(last) > 1, turned = dir.dot(lastDir) < 0.996;
    if (!far && !turned && tick > 0 && q === lastQ) return;
    const k = SCALE[q] ?? 1; cullModels(k);
    if (far || tick <= 0 || q !== lastQ) cullStatics(k);
    last.copy(cam); lastDir.copy(dir); lastQ = q; tick = 0.3;
  };
  /** Forget the last position: the next update does everything again. */
  api.refresh = () => { last.x = 1e6; };
  return api;
}
