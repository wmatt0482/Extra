// GFX dev gallery (play.html?dev=1&arena=1&fly=1&vlock=1&gallery=1): a mock street, a material board, emissive
// strips, pooled lights, water and a stand-in viewmodel, 300 m east of the arena. Loaded only by gfx.js.
// Useful cameras (G.cam): street east  (262, 1.7, 1.5, -90, 0)   street west (338, 1.7, -1.5, 90, 0)
//                         board        (300, 2.2, 49, 0, -8)      water       (352, 3, 0, -90, -12)
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

const OX = 300;

/** Box with UVs in metres / tile so textures keep their real-world scale. */
function boxGeo(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return g;
}

export async function build(G) {
  const M = G.mats, scene = G.scene, root = new THREE.Group(); root.name = 'gfx-gallery'; scene.add(root);
  if (!M) { console.warn('[gallery] G.mats missing'); return; }
  const rnd = mulberry32(7);
  const box = (name, w, h, d, x, y, z, opts = {}) => {
    const mat = opts.mat || (opts.variant ? M.variant(name, opts.variant) : opts.zone ? M.zoned(name, opts.zone, opts.zoned) : M.get(name));
    const m = new THREE.Mesh(boxGeo(w, h, d, opts.tile || M.tile(name)), mat);
    m.position.set(OX + x, y + h / 2, z); m.rotation.y = opts.rotY || 0; m.castShadow = opts.cast !== false; m.receiveShadow = true; root.add(m);
    if (opts.collide !== false) G.physics?.addStaticMesh?.(m, { surface: M.surface(name) });
    return m;
  };
  // ---- mock street (east-west, like Harbor Street): road 11 m, sidewalks 3.5 m, buildings at +-9 m ------------
  box('asphalt', 100, 0.4, 11, 0, -0.4, 0);
  box('sidewalk', 100, 0.55, 3.5, 0, -0.4, -7.25); box('sidewalk', 100, 0.55, 3.5, 0, -0.4, 7.25);
  box('asphalt_worn', 100, 0.4, 60, 0, -0.4, 39);          // yard south of the street for the material board
  box('concrete', 100, 0.4, 30, 0, -0.4, -24);
  const facades = ['facade_brick_apartments', 'facade_office_concrete', 'facade_brick_old', 'facade_stucco', 'facade_office_glass', 'facade_industrial'];
  for (let i = 0; i < 6; i++) {
    const w = 15, h = [16, 22, 13, 18, 26, 12][i], x = -42 + i * 16.5, fa = facades[i], fb = facades[(i + 3) % 6];
    const tile = M.tile(fa);
    box(fa, w, h, 12, x, 0.15, -15.2, { zone: i % 2 ? 'oldtown' : 'streets', tile });
    box(fb, w, [14, 19, 24, 12, 17, 21][i], 12, x + 3, 0.15, 15.2, { zone: i % 2 ? 'streets' : 'oldtown' });
  }
  // street furniture: lamp posts with pooled lights, crates, a car-sized glossy box, barrier, fence
  const lamp = (x, z, color, flicker) => {
    box('metal_painted', 0.16, 5.2, 0.16, x, 0.15, z, { variant: { color: '#2c3136' }, collide: false });
    box('metal_painted', 0.14, 0.12, 1.5, x, 5.3, z - Math.sign(z) * 0.7, { variant: { color: '#2c3136' }, collide: false });
    box('emissive', 0.3, 0.06, 0.6, x, 5.22, z - Math.sign(z) * 1.2, { variant: { color, emissiveIntensity: 6 }, cast: false, collide: false });
    return G.gfx.lights.add({ type: 'spot', pos: [OX + x, 5.15, z - Math.sign(z) * 1.2], dir: [0, -1, -Math.sign(z) * 0.12], angle: 1.05, penumbra: 0.7, color, intensity: 190, range: 17, flicker, castShadow: x === -10 });
  };
  const lamps = [lamp(-30, 6.6, '#ffc98a'), lamp(-10, -6.6, '#ffd9a8'), lamp(10, 6.6, '#ffc98a', 'broken'), lamp(30, -6.6, '#cfe4ff')];
  for (let i = 0; i < 5; i++) box('wood_crate', 1.1, 1.1, 1.1, -22 + i * 1.3 + rnd(), i === 2 ? 1.25 : 0.15, 6.2 + rnd() * 0.8, { rotY: rnd() });
  box('metal_painted', 4.4, 1.25, 1.85, -4, 0, 3.2, { variant: { color: '#7c1f1c', roughness: 0.45 } });       // "car" body
  box('glass', 2.3, 0.6, 1.7, -4.2, 1.25, 3.2, {});
  box('rubber', 0.7, 0.7, 0.3, -5.5, -0.02, 4.1, { collide: false }); box('rubber', 0.7, 0.7, 0.3, -2.6, -0.02, 4.1, { collide: false });
  box('concrete', 3.6, 0.85, 0.5, 14, 0, -2, { rotY: 0.25 }); box('hazard_stripes', 3.6, 0.25, 0.52, 14, 0.85, -2, { rotY: 0.25 });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.4), M.get('chainlink')); m.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 2.4 : 12) / M.tile('chainlink'); });
    m.position.set(OX + 22, 1.35, 5.4); m.castShadow = true; root.add(m); }
  box('metal_grate', 2, 0.05, 2, 6, 0.01, -3.4, { cast: false });
  // an emergency light, a fire-coloured flicker and a sign, all through the light pool
  box('emissive', 0.25, 0.25, 0.25, 2, 3.2, -9.1, { variant: { color: '#ff3b2a', emissiveIntensity: 9 }, cast: false, collide: false });
  G.gfx.lights.add({ type: 'point', pos: [OX + 2, 3.2, -8.6], color: '#ff3b2a', intensity: 60, range: 11, flicker: 'pulse', priority: 1 });
  G.gfx.lights.add({ type: 'point', pos: [OX - 20, 0.8, 5.2], color: '#ff8a3a', intensity: 45, range: 9, flicker: 'fire' });
  box('emissive', 4.2, 0.9, 0.08, 24, 3.4, -9.12, { variant: { color: '#36d6ff', emissiveIntensity: 3.2 }, cast: false, collide: false });
  G.gfx.lights.add({ type: 'point', pos: [OX + 24, 3.2, -8.2], color: '#36d6ff', intensity: 55, range: 12 });
  for (let i = 0; i < 9; i++) G.gfx.lights.add({ type: 'point', pos: [OX - 44 + i * 11, 2.5, (i % 2 ? 1 : -1) * 20], color: '#ffe2b8', intensity: 30, range: 9 });   // more than the pool holds
  // decals
  const decal = (name, x, z, s, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), M.get(name)); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(OX + x, 0.006, z); m.receiveShadow = true; root.add(m); };
  ['decal_crack', 'decal_stain', 'decal_oil', 'decal_manhole', 'decal_tiremarks', 'decal_leaves', 'decal_scorch', 'decal_grime', 'decal_leak', 'decal_damage'].forEach((n, i) => decal(n, -36 + i * 6, -2.5 + (i % 3) * 2, n === 'decal_manhole' ? 0.9 : 2.6, i));
  decal('puddle', -14, 1, 4.5);
  // ---- water beyond a quay edge at the east end -------------------------------------------------------------
  box('concrete_dirty', 6, 2.0, 60, 47, -2.0, 0);
  { const w = new THREE.Mesh(new THREE.PlaneGeometry(240, 300), M.get('water')); w.rotation.x = -Math.PI / 2; w.position.set(OX + 170, -1.4, 0); w.receiveShadow = true; root.add(w); }
  box('metal_rust', 0.5, 6, 0.5, 60, -3, -6); box('metal_rust', 0.5, 6, 0.5, 60, -3, 6); box('wood_planks', 26, 0.25, 4, 63, 0.0, 0);
  // ---- material board (south yard) --------------------------------------------------------------------------
  const names = M.list().filter((n) => !/^decal_|^facade_|^(water|emissive|puddle)$/.test(n));
  const sph = new THREE.SphereGeometry(0.55, 48, 32);
  { const uv = sph.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.4, uv.getY(i) * 1.7); }
  names.forEach((n, i) => {
    const col = i % 14, row = Math.floor(i / 14), x = -26 + col * 4, z = 30 + row * 4.2;
    const t = M.tile(n), k = Math.min(1, 1 / t);
    const s = new THREE.Mesh(sph, M.get(n)); s.position.set(OX + x, 1.75, z); s.castShadow = s.receiveShadow = true; root.add(s);
    s.userData.matName = n;
    const mat = M.get(n);
    if (mat.map || mat.normalMap) { const g = sph.clone(), uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * k, uv.getY(j) * k); s.geometry = g; }
    box(n, 2.6, 1.15, 1.6, x, 0, z, { collide: false });
  });
  // emissive strips: colour x intensity ladder, to tune bloom
  const cols = ['#ffffff', '#ffb224', '#5fd4ff', '#ff4d3d', '#5be38a'];
  cols.forEach((c, i) => [1, 2.5, 6, 14].forEach((k, j) => box('emissive', 1.6, 0.12, 0.12, -30 + i * 2.2, 0.5 + j * 0.45, 26.5, { variant: { color: c, emissiveIntensity: k }, cast: false, collide: false })));
  // powered facade panel next to a dark one
  box('facade_brick_apartments', 12.8, 12.8, 1, 20, 0, 24, { zone: 'gallery_on' }); box('facade_office_glass', 12.8, 12.8, 1, 34, 0, 24, { zone: 'gallery_off' });
  G.flags?.set('power.gallery_on', true); G.flags?.set('power.oldtown', true);
  // ---- first-person stand-in -------------------------------------------------------------------------------
  if (!G.viewmodel && !G.params.has('noview')) {
    const vm = new THREE.Group(); vm.name = 'gfx-gallery-viewmodel';
    const body = new THREE.Mesh(boxGeo(0.042, 0.062, 0.3, 0.5), M.get('gun_metal')); body.position.set(0.15, -0.135, -0.46);
    const grip = new THREE.Mesh(boxGeo(0.036, 0.11, 0.05, 0.4), M.get('gun_polymer')); grip.position.set(0.15, -0.2, -0.36); grip.rotation.x = 0.3;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.14), M.variant('emissive', { color: '#5fd4ff', emissiveIntensity: 5 })); glow.position.set(0.15, -0.112, -0.47);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 16), M.get('chrome')); ball.position.set(0.15, -0.085, -0.34);
    vm.rotation.set(0.02, 0.06, 0);
    vm.add(body, grip, glow, ball); G.gfx.viewScene.add(vm);
  }
  G.physics?.build?.();
  G.gallery = { root, lamps, origin: OX };
}
