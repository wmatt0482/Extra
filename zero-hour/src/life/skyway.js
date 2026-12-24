// LIFE far traffic: the evacuation on the elevated Skyway, all night, and the harbour patrol boat. Both are pure
// functions of gameplay time, so they need no state and look the same after a load. Two draw calls for the road
// (bodies and their lit windows are one instanced mesh; lamps go through the glow batch), three for the boat.
import * as THREE from 'three';
import { Parts, rbox, boxGeo, cyl, shell } from './geo.js';
import { mulberry32 } from '../core/util.js';

const DECK = 9.6, X0 = -316, X1 = 316, SPAN = X1 - X0, LANES = [{ z: -135.6, dir: 1 }, { z: -139.0, dir: 1 }, { z: -142.9, dir: -1 }, { z: -146.2, dir: -1 }];
// the two lanes nearest the district lead out of town and crawl nose to tail; the far ones are kept for the response crews
const FLOW = [{ v: 6.4, n: 30 }, { v: 8.6, n: 24 }, { v: 17.5, n: 6 }, { v: 21.0, n: 5 }];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** @param {object} G @param {object} L */
export function createSkyway(G, L) {
  const r = mulberry32(1752), cars = [];
  FLOW.forEach((f, lane) => {
    let x = 0; const gap = SPAN / f.n;
    for (let i = 0; i < f.n; i++) {
      const k = r(), big = lane < 2 ? k < 0.42 : k < 0.5, bus = big && r() < 0.55;       // cars, vans, coaches
      cars.push({ lane, x: x + r() * gap * 0.45, v: f.v, h: bus ? 3.15 : big ? 2.5 : 1.42 + r() * 0.22, l: bus ? 11 : big ? 6.4 : 4.4, w: big ? 2.4 : 1.8, bus, crew: lane >= 2 && r() < 0.75, ph: r() * 10, wave: r() * 6 }); x += gap;
    }
  });
  // a plain silhouette with a glazed band: enough above the barrier at a hundred metres
  const P = new Parts(); P.add('a', rbox(1, 0.62, 1, 0.06, 1), { p: [0, 0.31, 0] }); P.add('b', rbox(0.9, 0.36, 0.72, 0.07, 1), { p: [0, 0.76, 0.02] });
  const parts = P.list(), n = parts.reduce((a, p) => a + p.geometry.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const p of parts) { const g = p.geometry, c = g.attributes.position.count, k = p.spec === 'a' ? 0.5 : 0.09; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.fill(k, o * 3, (o + c) * 3); o += c; g.dispose(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3, name: 'life:skyway' }), mesh = new THREE.InstancedMesh(geo, mat, cars.length); mesh.frustumCulled = false; mesh.castShadow = false; mesh.name = 'life:skyway'; L.root.add(mesh);
  const tint = new THREE.Color(); cars.forEach((c, i) => mesh.setColorAt(i, tint.setHSL(r(), c.crew ? 0 : 0.25 * r(), c.crew || c.bus ? 0.75 : 0.2 + r() * 0.5)));
  const boat = createBoat(G, L);
  return {
    cars, mesh, boat,
    /** near: draw it this frame (the deck can be seen from most of the district). */
    update(now) {
      const g = L.glow, cam = G.camera?.position; if (!cam) return;
      boat.update(now, cam); const under = cam.y < -1.2; mesh.visible = !under; if (under) return;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i], ln = LANES[c.lane], crawl = c.lane < 2 ? 2.2 * Math.sin(now * 0.13 + c.wave) : 0, u = (((c.x + c.v * now + crawl) % SPAN) + SPAN) % SPAN, x = ln.dir > 0 ? X0 + u : X1 - u;
        _q.setFromAxisAngle(UP, ln.dir > 0 ? -Math.PI / 2 : Math.PI / 2); mesh.setMatrixAt(i, _m.compose(_p.set(x, DECK + 0.25, ln.z), _q, _s.set(c.w, c.h, c.l)));
        const dx = x - cam.x; if (dx * dx > 230 * 230) continue;
        // lamps sit at the top of the parapet: what reaches the street is the glare over it
        const hx = x + ln.dir * c.l * 0.5, tx = x - ln.dir * c.l * 0.5, y = DECK + (c.h > 2 ? 2.1 : 1.62), k = c.lane < 2 ? 0.85 : 1.05;
        if (dx * ln.dir < 6) g.sprite(hx, y, ln.z, 1.15, 1.0 * k, 0.9 * k, 0.74 * k, ln.dir * 1.2, 0, 0.25); else g.sprite(tx, y - 0.1, ln.z, 0.7, 0.8 + 0.5 * (Math.sin(now * 0.5 + c.wave) > 0.6 ? 1 : 0), 0.05, 0.03);
        if (c.bus) { g.sprite(hx, DECK + c.h + 0.2, ln.z, 0.35, 1.1, 0.55, 0.1); g.sprite(tx, DECK + c.h + 0.2, ln.z, 0.3, 0.9, 0.08, 0.04); }
        if (c.crew) { const f = Math.floor(now * 5 + c.ph) % 4; if (f === 0 || f === 2) g.sprite(x + (f ? 0.5 : -0.5), DECK + c.h + 0.45, ln.z, 1.5, 1.7, 0.75, 0.08); }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.removeFromParent(); mesh.dispose(); boat.dispose(); },
  };
}

/** Harbour patrol launch: crosses the bay, turns out of sight, comes back. */
function createBoat(G, L) {
  const core = G.kit.core, WATER = -1.4, Z = [138, 158], XE = 230, V = 5.6, LEG = (XE * 2) / V, REST = 26;
  const white = { name: 'metal_painted', color: '#d9dcda', roughness: 0.4, metalness: 0.2 }, navy = { name: 'metal_painted', color: '#1d3550', roughness: 0.4, metalness: 0.2 }, dark = { name: 'metal_painted', color: '#1a1c20', roughness: 0.4, metalness: 0.2 }, amber = { name: 'metal_painted', color: '#d8641c', roughness: 0.4, metalness: 0.2 };
  const group = core.capture(() => {
    const P = new Parts(), st = [[-5.6, 0.05, 1.55, 1.0], [-4.6, 0.75, 1.42, 0.45], [-3.0, 1.35, 1.25, 0.12], [-0.5, 1.72, 1.08, 0], [3.0, 1.75, 1.0, 0], [5.2, 1.62, 1.0, 0.02]];    // z, half beam, sheer, keel rise
    const rows = st.map(([z, b, h, k]) => [[b, h, z], [b * 0.97, h - 0.28, z], [b * 0.86, 0.1, z], [b * 0.4, -0.35 + k, z], [0, -0.5 + k * 1.2, z], [-b * 0.4, -0.35 + k, z], [-b * 0.86, 0.1, z], [-b * 0.97, h - 0.28, z], [-b, h, z]]);
    for (const [k, g] of shell(rows, (i, j) => (j === 0 || j === 7 ? 'band' : 'hull'), { capB: 'hull' })) P.add(k === 'band' ? navy : white, g, { crease: 50 });
    const deck = shell(st.map(([z, b, h]) => [[b, h - 0.12, z], [-b, h - 0.12, z]]), () => 'deck'); P.add(dark, deck.get('deck'));
    P.add(white, rbox(2.5, 1.5, 3.1, 0.12, 2), { p: [0, 1.75, 0.1] }); P.add(dark, rbox(2.54, 0.62, 2.7, 0.06, 1), { p: [0, 2.05, 0.08] }); P.add(white, rbox(2.7, 0.12, 3.6, 0.05, 1), { p: [0, 2.55, 0.15] }); P.add(amber, boxGeo(2.52, 0.12, 3.12), { p: [0, 1.52, 0.1] });
    P.add(white, cyl(0.05, 0.06, 1.7, 8), { p: [0, 3.4, 0.7] }); P.add(white, boxGeo(1.2, 0.05, 0.08), { p: [0, 3.7, 0.7] }); P.add(dark, rbox(1.5, 0.12, 0.28, 0.04, 1), { p: [0, 3.0, 0.7] });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -4.2 + i * 1.75, b = 0.92 * (z < -3 ? 1.0 : 1.62); P.add(white, cyl(0.02, 0.02, 0.7, 5), { p: [s * b, 1.45, z] }); } P.add(dark, rbox(1.9, 0.5, 0.7, 0.1, 1), { p: [0, 1.15, 4.6] });
    P.emit(core); G.kit.sign?.({ text: 'HARBOR PATROL', pos: [1.77, 0.72, 1.4], facing: 'e', style: 'stencil', width: 3.6, light: false }); G.kit.sign?.({ text: 'HARBOR PATROL', pos: [-1.77, 0.72, 1.4], facing: 'w', style: 'stencil', width: 3.6, light: false });
  });
  group.name = 'life:patrol boat'; group.traverse((m) => { if (m.isMesh) m.castShadow = false; }); L.root.add(group);
  const at = { x: 0, z: Z[0], yaw: 0, on: false };
  return {
    group, at,
    update(now, cam) {
      const T = (LEG + REST) * 2, t = ((now + 40) % T + T) % T, back = t > LEG + REST, q = back ? t - LEG - REST : t; at.on = q < LEG; const show = at.on && cam.z > -60; if (group.visible !== show) group.visible = show; if (!show) return;
      at.x = back ? XE - q * V : -XE + q * V; at.z = Z[back ? 1 : 0] + Math.sin(q * 0.05) * 3; at.yaw = back ? Math.PI / 2 : -Math.PI / 2;
      const bob = Math.sin(now * 0.9) * 0.07 + Math.sin(now * 1.7) * 0.03; group.position.set(at.x, WATER + 0.12 + bob, at.z); group.rotation.set(Math.sin(now * 0.8) * 0.012 + 0.03, at.yaw + Math.sin(q * 0.05 + 1) * 0.02, Math.sin(now * 0.63) * 0.03, 'YXZ');
      const g = L.glow, d = back ? -1 : 1, y = WATER + bob, f = Math.floor(now * 4) % 5;
      g.sprite(at.x + d * 0.7 * 0, y + 4.4, at.z, 0.7, 1.1, 1.05, 0.95); g.sprite(at.x + d * 3.6, y + 1.9, at.z + d * 1.4, 0.4, 0.1, 1.0, 0.4); g.sprite(at.x + d * 3.6, y + 1.9, at.z - d * 1.4, 0.4, 1.1, 0.08, 0.05);   // masthead, starboard, port
      if (f < 2) g.sprite(at.x, y + 3.25, at.z + (f ? 0.5 : -0.5), 1.3, 1.6, 0.7, 0.08);
      // searchlight working the quay wall, its pool on the water, and the wake
      const sw = Math.sin(now * 0.31) * 0.7, px = at.x + d * 16 + sw * 14, pz = at.z - 22; g.sprite(at.x + d * 1.4, y + 2.95, at.z - 0.3, 1.1, 1.3, 1.28, 1.15, (px - at.x) / 30, -0.1, -0.8); g.pool(px, WATER + 0.06, pz, 7, 3.4, 0.4 + sw, 0.2, 0.21, 0.22);
      g.pool(at.x - d * 9, WATER + 0.05, at.z, 8.5, 1.7, at.yaw, 0.10, 0.11, 0.115); g.pool(at.x - d * 19, WATER + 0.05, at.z, 9, 2.8, at.yaw, 0.045, 0.05, 0.055);
    },
    dispose() { group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); group.removeFromParent(); },
  };
}
