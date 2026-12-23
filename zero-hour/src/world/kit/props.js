// Kit props: kit.prop (asset models, instanced), procedural stand-ins for the common street and yard
// props when a model is not in the manifest, kit.scatter, and kit.vehicle.
import * as THREE from 'three';
import { F, yawOf } from './core.js';
import { makeCanvas, makeTexture } from './textures.js';
import { mulberry32 } from '../../core/util.js';

const DEG = Math.PI / 180;
const P = (name, color, extra) => ({ name, color, ...extra });
const DARK = P('metal_painted', '#25282c', { roughness: 0.5 });
const ALIASES = {
  trash_can: ['trashcan', 'bin', 'trash_bin', 'garbage_can'], street_lamp: ['streetlight', 'street_light', 'lamp_post'], hydrant: ['fire_hydrant'],
  cone: ['traffic_cone'], barrier: ['road_barrier', 'barricade'], utility_box: ['electrical_box', 'junction_box', 'elec_box'], barrel: ['drum', 'oil_drum'],
  crate: ['wooden_crate', 'wood_crate', 'crate_wood'], pallet: ['wood_pallet'], bench: ['park_bench', 'bench_wood'], dumpster: ['skip'], trash_bag: ['garbage_bag', 'bin_bag'], cardboard_box: ['box_cardboard', 'carton'],
  ac_unit: ['aircon_unit'], planter: ['planter_box'], bush: [], weeds: [],
};
const NUMBERED = /_\d+$/;
const CAR_COLORS = ['#3b4654', '#6e1f1c', '#1e2a3a', '#8a8d90', '#c9c7c0', '#2c3a2e', '#151618', '#7a6a4f', '#3f5c7a', '#b06a22'];

export function installProps(kit, core) {
  const M = (s) => core.mat(s), G = core.G, warned = new Set();

  let foliage = null;
  /** Leaf-card material (alpha-tested clusters), generated once. */
  function foliageMat() {
    if (foliage) return foliage;
    const n = 256, c = makeCanvas(n), x = c.getContext('2d'), r = mulberry32(31);
    for (let i = 0; i < 420; i++) { x.save(); x.translate(n * (0.08 + r() * 0.84), n * (0.08 + r() * 0.84)); x.rotate(r() * 7); const v = r(); x.fillStyle = `rgb(${50 + v * 90},${62 + v * 40},${24 + v * 18})`; x.beginPath(); x.ellipse(0, 0, n * 0.035, n * 0.016, 0, 0, 7); x.fill(); x.restore(); }
    const mat = new THREE.MeshStandardMaterial({ map: makeTexture(c, { repeat: false }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }); mat.name = 'kit:foliage';
    return (foliage = core.mat(mat));
  }

  // ---- stand-ins: each builds at the local origin (base centre, front at -Z) and returns collision boxes [[cx, cy, cz, sx, sy, sz, surface]] ----
  const S = {
    barrel(r, o) {
      const m = M(P('metal_painted', o.color || ['#2f5d8a', '#8a2f25', '#4d5a3a', '#6b6f73'][Math.floor(r() * 4)], { roughness: 0.55, metalness: 0.5 }));
      core.cyl(m, [0, 0, 0], [0, 0.88, 0], 0.29, 0.29, { segs: 12, caps: 0 }); for (const y of [0.01, 0.3, 0.58, 0.86]) core.cyl(m, [0, y, 0], [0, y + 0.025, 0], 0.305, 0.305, { segs: 12, caps: 3 });
      core.cyl(M(DARK), [0, 0.84, 0], [0, 0.845, 0], 0.28, 0.28, { segs: 12, caps: 2 }); return [[0, 0.44, 0, 0.58, 0.88, 0.58, 'metal']];
    },
    crate(r, o) {
      const s = o.size || 1, m = M('wood_crate'), b = M(P('wood_planks', '#8a6a44'));
      core.box(m, 0, s / 2, 0, s, s, s, 0, F.NOBOTTOM, s);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) core.box(b, x * (s / 2 - 0.035), s / 2, z * (s / 2 - 0.035), 0.09, s + 0.02, 0.09, 0, F.NOBOTTOM);
      for (const y of [0.05, s - 0.05]) { core.box(b, 0, y, s / 2 + 0.005, s, 0.1, 0.02, 0, F.ALL); core.box(b, 0, y, -s / 2 - 0.005, s, 0.1, 0.02, 0, F.ALL); core.box(b, s / 2 + 0.005, y, 0, 0.02, 0.1, s, 0, F.ALL); core.box(b, -s / 2 - 0.005, y, 0, 0.02, 0.1, s, 0, F.ALL); }
      return [[0, s / 2, 0, s, s, s, 'wood']];
    },
    pallet() {
      const m = M(P('wood_planks', '#9a7b52'));
      for (const z of [-0.45, 0, 0.45]) core.box(m, 0, 0.06, z, 1.2, 0.09, 0.09, 0, F.ALL);
      for (let i = 0; i < 6; i++) core.box(m, -0.52 + i * 0.208, 0.117, 0, 0.14, 0.022, 1.0, 0, F.ALL);
      for (const x of [-0.5, 0, 0.5]) core.box(m, x, 0.011, 0, 0.14, 0.022, 1.0, 0, F.ALL);
      return [[0, 0.07, 0, 1.2, 0.14, 1.0, 'wood']];
    },
    cone() {
      const o = M(P('plastic', '#e2571a', { roughness: 0.6 })), w = M(P('plastic', '#e8e8e4'));
      core.box(M(P('rubber', '#18181a')), 0, 0.015, 0, 0.38, 0.03, 0.38, 0, F.NOBOTTOM); core.cyl(o, [0, 0.03, 0], [0, 0.3, 0], 0.135, 0.095, { segs: 10, caps: 0 });
      core.cyl(w, [0, 0.3, 0], [0, 0.46, 0], 0.095, 0.07, { segs: 10, caps: 0 }); core.cyl(o, [0, 0.46, 0], [0, 0.7, 0], 0.07, 0.03, { segs: 10, caps: 2 });
      return [];
    },
    barrier() {
      const leg = M(P('metal_painted', '#d8d6cc')), hz = M('hazard_stripes');
      for (const x of [-0.8, 0.8]) { kit._strut(leg, [x, 0, -0.32], [x, 1.0, 0], 0.05, 0.05); kit._strut(leg, [x, 0, 0.32], [x, 1.0, 0], 0.05, 0.05); }
      core.box(hz, 0, 0.9, 0, 1.9, 0.22, 0.03, 0, F.ALL, 0.5); core.box(hz, 0, 0.5, 0, 1.9, 0.16, 0.03, 0, F.ALL, 0.5);
      return [[0, 0.5, 0, 1.9, 1.0, 0.4, 'wood']];
    },
    trash_can() {
      const m = M(P('metal_painted', '#2e3b33', { roughness: 0.6 }));
      core.cyl(m, [0, 0, 0], [0, 0.85, 0], 0.26, 0.3, { segs: 12, caps: 1 }); core.cyl(m, [0, 0.85, 0], [0, 0.9, 0], 0.32, 0.32, { segs: 12, caps: 0 });
      core.cyl(M(DARK), [0, 0.9, 0], [0, 1.02, 0], 0.31, 0.12, { segs: 12, caps: 2 }); return [[0, 0.5, 0, 0.56, 1.0, 0.56, 'metal']];
    },
    hydrant(r, o) {
      const m = M(P('metal_painted', o.color || '#a3261c', { roughness: 0.5 }));
      core.cyl(m, [0, 0, 0], [0, 0.05, 0], 0.16, 0.16, { segs: 10, caps: 2 }); core.cyl(m, [0, 0.05, 0], [0, 0.55, 0], 0.105, 0.1, { segs: 10, caps: 0 });
      core.cyl(m, [0, 0.55, 0], [0, 0.6, 0], 0.13, 0.13, { segs: 10, caps: 3 }); core.cyl(m, [0, 0.6, 0], [0, 0.72, 0], 0.11, 0.04, { segs: 10, caps: 2 }); core.cyl(M(DARK), [0, 0.72, 0], [0, 0.77, 0], 0.03, 0.03, { segs: 5, caps: 2 });
      core.cyl(m, [-0.17, 0.4, 0], [0.17, 0.4, 0], 0.05, 0.05, { segs: 8, caps: 3 }); core.cyl(m, [0, 0.36, 0], [0, 0.36, -0.18], 0.065, 0.065, { segs: 8, caps: 3 });
      return [[0, 0.38, 0, 0.3, 0.76, 0.3, 'metal']];
    },
    bench() {
      const w = M(P('wood_planks', '#6d5236')), m = M(DARK);
      for (let i = 0; i < 4; i++) core.box(w, 0, 0.45, -0.17 + i * 0.115, 1.8, 0.035, 0.095, 0, F.ALL);
      for (let i = 0; i < 3; i++) core.box(w, 0, 0.6 + i * 0.12, 0.26 + i * 0.03, 1.8, 0.095, 0.03, 0, F.ALL);
      for (const x of [-0.78, 0.78]) { core.box(m, x, 0.22, 0, 0.05, 0.44, 0.44, 0, F.ALL); kit._strut(m, [x, 0.44, 0.22], [x, 0.9, 0.34], 0.05, 0.04); core.box(m, x, 0.62, -0.05, 0.05, 0.03, 0.42, 0, F.ALL); }
      return [[0, 0.3, 0, 1.8, 0.6, 0.5, 'wood'], [0, 0.72, 0.28, 1.8, 0.4, 0.1, 'wood']];
    },
    utility_box(r) {
      const m = M(P('metal_painted', ['#7d8a80', '#8b8f94', '#5f6f66'][Math.floor(r() * 3)], { roughness: 0.6 }));
      core.box(M('concrete'), 0, 0.05, 0, 1.0, 0.1, 0.55, 0, F.NOBOTTOM); core.box(m, 0, 0.75, 0, 0.9, 1.3, 0.45, 0, F.NOBOTTOM);
      core.box(m, 0, 1.42, 0, 0.96, 0.04, 0.51, 0, F.ALL); core.box(M(DARK), 0, 0.75, -0.228, 0.012, 1.2, 0.006, 0, F.NZ);
      for (let i = 0; i < 4; i++) core.box(M(DARK), -0.22, 1.15 - i * 0.05, -0.228, 0.3, 0.018, 0.006, 0, F.NZ);
      core.box(M('hazard_stripes'), 0.22, 1.1, -0.229, 0.2, 0.2, 0.004, 0, F.NZ, 0.3); core.box(M('chrome'), 0.06, 0.8, -0.235, 0.03, 0.12, 0.02, 0, F.ALL);
      return [[0, 0.72, 0, 0.96, 1.44, 0.5, 'metal']];
    },
    dumpster(r, o) {
      const m = M(P('metal_painted', o.color || ['#27503a', '#2c4460', '#5a3a2a'][Math.floor(r() * 3)], { roughness: 0.7 })), lid = M(P('plastic', '#1c1e21', { roughness: 0.7 }));
      core.box(m, 0, 0.7, 0, 1.9, 1.05, 1.15, 0, F.ALL); for (const x of [-0.955, 0.955]) for (const y of [0.45, 0.95]) core.box(m, x, y, 0, 0.03, 0.08, 1.2, 0, F.ALL);
      for (const z of [-0.58, 0.58]) core.box(m, 0, 1.18, z, 1.96, 0.06, 0.04, 0, F.ALL);
      kit._strut(lid, [0, 1.26, -0.6], [0, 1.4, 0.58], 1.94, 0.04); for (const [x, z] of [[-0.8, -0.45], [0.8, -0.45], [0.8, 0.45], [-0.8, 0.45]]) core.cyl(M(DARK), [x - 0.03, 0.09, z], [x + 0.03, 0.09, z], 0.09, 0.09, { segs: 8 });
      return [[0, 0.7, 0, 1.9, 1.4, 1.2, 'metal']];
    },
    trash_bag(r) {
      const g = new THREE.IcosahedronGeometry(0.32, 1), pa = g.getAttribute('position'), rr = mulberry32(Math.floor(r() * 1e6));
      for (let i = 0; i < pa.count; i++) { const k = 0.82 + rr() * 0.3; pa.setXYZ(i, pa.getX(i) * k * 1.1, Math.max(-0.2, pa.getY(i) * k * 0.8), pa.getZ(i) * k); }
      g.computeVertexNormals(); core.geometry(M(P('plastic', '#101113', { roughness: 0.35 })), g, new THREE.Matrix4().makeTranslation(0, 0.2, 0)); g.dispose(); return [];
    },
    cardboard_box(r) { const w = 0.4 + r() * 0.25, h = 0.3 + r() * 0.2; core.box(M('cardboard'), 0, h / 2, 0, w, h, w * 0.8, 0, F.NOBOTTOM); core.box(M(P('plastic', '#7a6a50')), 0, h + 0.001, 0, w, 0.002, 0.05, 0, F.PY); return []; },
    bollard() { const m = M(P('metal_painted', '#3a3d40')); core.cyl(m, [0, 0, 0], [0, 0.88, 0], 0.085, 0.085, { segs: 8, caps: 0 }); core.cyl(m, [0, 0.88, 0], [0, 0.94, 0], 0.095, 0.05, { segs: 8, caps: 2 }); core.cyl(M(P('plastic', '#d8d4c0')), [0, 0.7, 0], [0, 0.78, 0], 0.088, 0.088, { segs: 8, caps: 0 }); return [[0, 0.47, 0, 0.2, 0.94, 0.2, 'metal']]; },
    mooring_bollard() { const m = M(P('metal_painted', '#1d1f22', { roughness: 0.7 })); core.cyl(m, [0, 0, 0], [0, 0.08, 0], 0.32, 0.3, { segs: 12, caps: 2 }); core.cyl(m, [0, 0.08, 0], [0, 0.5, 0], 0.17, 0.15, { segs: 12, caps: 0 }); core.cyl(m, [0, 0.5, 0], [0, 0.62, 0], 0.27, 0.24, { segs: 12, caps: 3 }); return [[0, 0.31, 0, 0.5, 0.62, 0.5, 'metal']]; },
    mailbox() { const m = M(P('metal_painted', '#1f3d6b', { roughness: 0.5 })); for (const [x, z] of [[-0.2, -0.18], [0.2, -0.18], [0.2, 0.18], [-0.2, 0.18]]) core.box(M(DARK), x, 0.15, z, 0.04, 0.3, 0.04, 0, F.SIDES); core.box(m, 0, 0.75, 0, 0.5, 0.9, 0.46, 0, F.ALL); core.cyl(m, [-0.25, 1.2, 0], [0.25, 1.2, 0], 0.23, 0.23, { segs: 10 }); core.box(M(DARK), 0, 1.12, -0.232, 0.36, 0.05, 0.004, 0, F.NZ); return [[0, 0.7, 0, 0.5, 1.4, 0.46, 'metal']]; },
    newsbox(r) { const m = M(P('metal_painted', ['#a32b20', '#b8891c', '#2b5a8a'][Math.floor(r() * 3)])); core.box(M(DARK), 0, 0.3, 0, 0.08, 0.6, 0.08, 0, F.SIDES); core.box(m, 0, 0.9, 0, 0.45, 0.62, 0.4, 0, F.ALL); core.box(M('screen'), 0, 0.95, -0.203, 0.33, 0.38, 0.004, 0, F.NZ); return [[0, 0.6, 0, 0.45, 1.2, 0.4, 'metal']]; },
    planter(r) {
      core.box(M('concrete'), 0, 0.3, 0, 1.4, 0.6, 0.7, 0, F.NOBOTTOM); core.box(M('dirt'), 0, 0.56, 0, 1.24, 0.02, 0.54, 0, F.PY);
      const fm = foliageMat(); for (let i = 0; i < 7; i++) { const x = -0.45 + r() * 0.9, a = r() * 3.14, s = 0.35 + r() * 0.25, c = Math.cos(a) * s, sn = Math.sin(a) * s; core.quad(fm, [x - c, 0.55, -sn], [x + c, 0.55, sn], [x + c, 0.55 + s * 1.6, sn], [x - c, 0.55 + s * 1.6, -sn], { uv: [0, 0, 1, 1], double: true }); }
      return [[0, 0.3, 0, 1.4, 0.6, 0.7, 'concrete']];
    },
    tree(r, o) {
      const bark = M(P('wood_planks', '#3a3028', { roughness: 1 })), fm = foliageMat(), H = o.height || 6 + r() * 3;
      const branch = (p, dir, len, rad, depth) => {
        const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len]; core.cyl(bark, p, q, rad, rad * 0.65, { segs: depth > 1 ? 6 : 4, caps: 0 });
        if (depth <= 0) { if (o.leaves !== false) for (let i = 0; i < 2; i++) { const a = r() * 3.14, s = 0.7 + r() * 0.6, c = Math.cos(a) * s, sn = Math.sin(a) * s; core.flags({ shadow: false }, () => core.quad(fm, [q[0] - c, q[1] - s * 0.6, q[2] - sn], [q[0] + c, q[1] - s * 0.6, q[2] + sn], [q[0] + c, q[1] + s * 0.9, q[2] + sn], [q[0] - c, q[1] + s * 0.9, q[2] - sn], { uv: [0, 0, 1, 1], double: true })); } return; }
        const n = depth > 2 ? 3 : 2; for (let i = 0; i < n; i++) { const a = r() * 6.28, sp = 0.45 + r() * 0.35; let d = [dir[0] + Math.cos(a) * sp, dir[1] + 0.25, dir[2] + Math.sin(a) * sp]; const l = Math.hypot(...d); d = d.map((v) => v / l); branch(q, d, len * (0.62 + r() * 0.15), rad * 0.62, depth - 1); }
      };
      branch([0, 0, 0], [0, 1, 0], H * 0.38, 0.16 + H * 0.012, 3);
      if (o.grate !== false) { core.box(M(DARK), 0, 0.012, 0, 1.3, 0.024, 1.3, 0, F.NOBOTTOM); }
      return [[0, H * 0.19, 0, 0.36, H * 0.38, 0.36, 'wood']];
    },
    weeds(r) { const fm = foliageMat(); for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 0.8, z = (r() - 0.5) * 0.4, a = r() * 3.14, s = 0.22 + r() * 0.2, c = Math.cos(a) * s, sn = Math.sin(a) * s; core.flags({ shadow: false, detail: true }, () => core.quad(fm, [x - c, 0, z - sn], [x + c, 0, z + sn], [x + c, s * 1.5, z + sn], [x - c, s * 1.5, z - sn], { uv: [0, 0, 0.5, 0.5], double: true })); } return []; },
    container(r, o) {
      const m = M(P('corrugated_steel', o.color || ['#7a2e22', '#27506a', '#3d5a3a', '#8a6a1f', '#5a5e62'][Math.floor(r() * 5)], { roughness: 0.7, metalness: 0.3 })), fr = M(DARK), L = o.length || 6.06;
      core.box(m, 0, 1.295, 0, 2.44, 2.59, L, 0, F.ALL, 1.2); for (const [x, z] of [[-1.2, -L / 2 + 0.04], [1.2, -L / 2 + 0.04], [1.2, L / 2 - 0.04], [-1.2, L / 2 - 0.04]]) core.box(fr, x, 1.295, z, 0.1, 2.6, 0.1, 0, F.SIDES);
      for (const x of [-0.62, 0.62]) for (const dx of [-0.3, 0.3]) core.cyl(M('steel_brushed'), [x + dx, 0.2, -L / 2 - 0.03], [x + dx, 2.4, -L / 2 - 0.03], 0.02, 0.02, { segs: 5, caps: 0 });
      core.box(fr, 0, 1.295, -L / 2 - 0.008, 0.03, 2.5, 0.016, 0, F.NZ);
      return [[0, 1.295, 0, 2.44, 2.59, L, 'metal']];
    },
    cable_reel() { const w = M(P('wood_planks', '#8a6f4a')); for (const x of [-0.42, 0.42]) core.cyl(w, [x - 0.03, 0.75, 0], [x + 0.03, 0.75, 0], 0.75, 0.75, { segs: 16 }); core.cyl(M(P('rubber', '#15161a')), [-0.4, 0.75, 0], [0.4, 0.75, 0], 0.48, 0.48, { segs: 14, caps: 0 }); return [[0, 0.75, 0, 0.9, 1.5, 1.5, 'wood']]; },
    tire_stack(r) { const m = M(P('rubber', '#131315')); const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) core.cyl(m, [(r() - 0.5) * 0.06, i * 0.22, (r() - 0.5) * 0.06], [0, i * 0.22 + 0.2, 0], 0.33, 0.33, { segs: 12, caps: 2 }); return [[0, n * 0.11, 0, 0.66, n * 0.22, 0.66, 'plastic']]; },
    parking_meter() { core.cyl(M(DARK), [0, 0, 0], [0, 1.05, 0], 0.03, 0.03, { segs: 6, caps: 0 }); core.box(M(P('metal_painted', '#5d6266')), 0, 1.2, 0, 0.16, 0.3, 0.12, 0, F.ALL); core.box(M('screen'), 0, 1.25, -0.062, 0.1, 0.08, 0.004, 0, F.NZ); return [[0, 0.6, 0, 0.14, 1.3, 0.14, 'metal']]; },
    bike_rack() { const m = M(P('steel_brushed', '#9aa0a6')); for (let i = 0; i < 4; i++) { const x = -0.9 + i * 0.6; core.cyl(m, [x, 0, -0.25], [x, 0.8, -0.25], 0.022, 0.022, { segs: 5, caps: 0 }); core.cyl(m, [x, 0, 0.25], [x, 0.8, 0.25], 0.022, 0.022, { segs: 5, caps: 0 }); core.cyl(m, [x, 0.8, -0.25], [x, 0.8, 0.25], 0.022, 0.022, { segs: 5, caps: 0 }); } return [[0, 0.4, 0, 2.0, 0.8, 0.5, 'metal']]; },
    ac_unit() { const m = M(P('metal_painted', '#9da19f', { roughness: 0.6 })); core.box(m, 0, 0.5, 0, 1.2, 0.9, 0.8, 0, F.NOBOTTOM); core.box(M(DARK), 0, 0.955, 0, 0.8, 0.012, 0.6, 0, F.PY); core.box(M(DARK), 0, 0.03, 0, 1.0, 0.06, 0.6, 0, F.SIDES); return [[0, 0.48, 0, 1.2, 0.96, 0.8, 'metal']]; },
    generator() { const m = M(P('metal_painted', '#b89a22', { roughness: 0.6 })); core.box(M(DARK), 0, 0.12, 0, 2.2, 0.24, 1.0, 0, F.NOBOTTOM); core.box(m, 0, 0.85, 0, 2.0, 1.2, 0.9, 0, F.NOBOTTOM); for (let i = 0; i < 6; i++) core.box(M(DARK), -0.5, 0.6 + i * 0.1, -0.452, 0.7, 0.03, 0.006, 0, F.NZ); core.cyl(M(DARK), [0.7, 1.45, 0], [0.7, 1.9, 0], 0.05, 0.05, { segs: 6, caps: 2 }); return [[0, 0.75, 0, 2.2, 1.5, 1.0, 'metal']]; },
    sandbags(r) { const m = M(P('fabric', '#8a7c5e')); for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - (row > 1 ? 1 : 0); i++) core.box(m, -0.62 + i * 0.62 + (row % 2) * 0.3 + (r() - 0.5) * 0.04, 0.1 + row * 0.19, (r() - 0.5) * 0.05, 0.6, 0.19, 0.34, (r() - 0.5) * 0.1, F.NOBOTTOM); return [[0, 0.3, 0, 1.9, 0.58, 0.4, 'dirt']]; },
  };
  kit.standIns = Object.keys(S);

  /** Manifest model key for a logical prop name, or null. Unnumbered names pick among numbered variants. */
  function resolveModel(name, r) {
    const models = G.assets?.manifest?.models || {};
    if (models[name]) return name;
    const base = name.replace(/_\d+$/, ''), names = [base, ...(ALIASES[base] || [])];
    const alts = Object.keys(models).filter((k) => names.some((n) => k === n || (NUMBERED.test(k) && k.replace(NUMBERED, '') === n) || models[k].tags?.includes('kit:' + n)));
    return alts.length ? alts[Math.floor(r() * alts.length)] : null;
  }
  let propSeq = 0;
  /**
   * Place a prop. `model` is a manifest model key or a logical name (barrel, crate, pallet, cone, barrier,
   * trash_can, hydrant, bench, utility_box, dumpster, trash_bag, cardboard_box, bollard, mooring_bollard, mailbox,
   * newsbox, planter, tree, weeds, container, cable_reel, tire_stack, parking_meter, bike_rack, ac_unit, generator,
   * sandbags). Asset models are instanced; missing models use the built-in stand-in.
   * @param {string} model
   * @param {{pos:number[], rotY?:number, scale?:number, collide?:boolean, color?:string}} o
   */
  kit.prop = (model, o = {}) => {
    const pos = o.pos || [0, 0, 0], rotY = yawOf(o.rotY || 0), scale = o.scale ?? 1, r = core.rng(`p${model}${pos[0]},${pos[2]},${propSeq++}`);
    const key = o.standIn ? null : resolveModel(model, r), base = model.replace(/_\d+$/, '');
    core.push({ pos, rotY, scale });
    let boxes = [];
    if (key) {
      let list = core.reg.instances.get(key); if (!list) core.reg.instances.set(key, (list = []));
      list.push(core.matrix()); const def = G.assets.manifest.models[key], sz = def.size;
      if (sz && def.collide !== 'none' && def.collide !== false) boxes = [[0, sz[1] / 2, 0, sz[0], sz[1], sz[2], def.surface || 'metal']];
    } else if (S[base]) boxes = S[base](r, o) || [];
    else { if (!warned.has(model)) { warned.add(model); console.warn(`[kit] no model or stand-in for prop "${model}"`); } core.box(M('wood_crate'), 0, 0.3, 0, 0.6, 0.6, 0.6, 0, F.NOBOTTOM); boxes = [[0, 0.3, 0, 0.6, 0.6, 0.6, 'wood']]; }
    if (o.collide !== false) for (const b of boxes) core.colBox(b[0], b[1], b[2], b[3], b[4], b[5], 0, b[6]);
    core.pop();
  };
  /**
   * Scatter props over an area. models: name or array of names. opts: { area:[x0, z0, x1, z1], count, seed, y,
   * scale:[min, max], avoid:[[x0, z0, x1, z1], ...], collide, align (yaw degrees; default random) }.
   */
  kit.scatter = (models, o = {}) => {
    const list = Array.isArray(models) ? models : [models], [x0, z0, x1, z1] = o.area, r = core.rng(o.seed ?? `sc${x0},${z0},${list[0]}`), y = o.y ?? 0.15;
    let placed = 0, tries = 0;
    while (placed < (o.count ?? 6) && tries++ < (o.count ?? 6) * 8) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if ((o.avoid || []).some((a) => x > a[0] && x < a[2] && z > a[1] && z < a[3])) continue;
      const sc = o.scale ? o.scale[0] + r() * (o.scale[1] - o.scale[0]) : 1;
      kit.prop(list[Math.floor(r() * list.length)], { pos: [x, y, z], rotY: o.align != null ? o.align + (r() - 0.5) * (o.jitter ?? 20) : r() * 360, scale: sc, collide: o.collide }); placed++;
    }
  };

  // ---- vehicles -----------------------------------------------------------------------------------
  const V = {
    sedan: { L: 4.6, W: 1.8, H: 1.42, hood: 1.25, trunk: 1.0, belt: 0.84, wheel: 0.33, rakeF: 0.75, rakeR: 0.7 },
    hatchback: { L: 4.1, W: 1.75, H: 1.46, hood: 1.1, trunk: 0.18, belt: 0.86, wheel: 0.32, rakeF: 0.7, rakeR: 0.45 },
    suv: { L: 4.8, W: 1.92, H: 1.74, hood: 1.25, trunk: 0.12, belt: 1.02, wheel: 0.38, rakeF: 0.6, rakeR: 0.35 },
    pickup: { L: 5.4, W: 1.95, H: 1.78, hood: 1.35, trunk: 1.9, belt: 1.04, wheel: 0.4, rakeF: 0.55, rakeR: 0.12, bed: true },
    van: { L: 5.3, W: 2.0, H: 2.2, hood: 0.7, trunk: 0.0, belt: 1.2, wheel: 0.36, rakeF: 0.5, rakeR: 0.05, panel: true },
    truck: { L: 7.6, W: 2.3, H: 2.5, hood: 0.5, trunk: 5.2, belt: 1.35, wheel: 0.45, rakeF: 0.3, rakeR: 0.0, box: 2.7 },
    bus: { L: 11.6, W: 2.5, H: 3.05, hood: 0.0, trunk: 0.0, belt: 1.25, wheel: 0.48, rakeF: 0.12, rakeR: 0.0, bus: true },
  };
  /**
   * Parked or abandoned vehicle. kind: sedan | hatchback | suv | pickup | van | truck | bus. Front faces rotY
   * (0 = north). opts: { pos, rotY, color, lights:'off'|'hazard'|'on', zone }. Collides (hood and roof are climbable).
   */
  kit.vehicle = (kind, o = {}) => {
    const pos = o.pos || [0, 0, 0], r = core.rng(`v${kind}${pos[0]},${pos[2]}`), key = resolveModel(kind === 'sedan' ? 'car_sedan' : 'vehicle_' + kind, r) || resolveModel('car_' + kind, r);
    const v = V[kind] || V.sedan;
    core.push({ pos, rotY: yawOf(o.rotY || 0) });
    if (key) { let list = core.reg.instances.get(key); if (!list) core.reg.instances.set(key, (list = [])); list.push(core.matrix()); }
    else buildVehicle(v, o, r);
    const hz = v.L / 2, cab0 = -hz + v.hood, cab1 = hz - v.trunk;
    core.colBox(0, v.belt / 2 + 0.1, 0, v.W, v.belt - 0.2, v.L, 0, 'metal');
    if (v.box) core.colBox(0, v.box / 2 + 0.5, (cab1 + hz) / 2 + 0.05, v.W + 0.1, v.box, hz - cab1, 0, 'metal');
    core.colBox(0, (v.belt + v.H) / 2, (cab0 + cab1) / 2, v.W - 0.2, v.H - v.belt, Math.max(0.5, cab1 - cab0 - 0.4), 0, 'metal');
    if (o.lights === 'hazard') for (const sx of [-1, 1]) for (const z of [-hz - 0.02, hz + 0.02]) kit.light?.({ kind: 'hazard', pos: [sx * (v.W / 2 - 0.2), 0.72, z], always: true, color: 0xff8a1a, flicker: 'blink', pool: false, virtual: sx > 0 && z < 0, intensity: 6, range: 6 });
    core.pop();
  };
  function buildVehicle(v, o, r) {
    const body = M(P('metal_painted', o.color || (v.bus ? '#c9c7bd' : v.box ? '#d5d3cc' : CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]), { roughness: 0.32, metalness: 0.55 }));
    const glass = M('screen'), dark = M(P('plastic', '#141518', { roughness: 0.6 })), tyre = M(P('rubber', '#111113')), hub = M(P('steel_brushed', '#8d9196'));
    const hz = v.L / 2, hw = v.W / 2, c = 0.22, cab0 = -hz + v.hood, cab1 = hz - v.trunk, nose = v.hood > 0.4 ? 0.62 : v.belt;
    // lower body: side profile extruded across the width
    const sedanTail = v.trunk > 0.4 && !v.bed && !v.box, drop = sedanTail ? 0.06 : 0;
    const prof = [[-hz, c], [-hz, nose - 0.08], [-hz + 0.14, Math.min(nose + 0.04, v.belt)], [Math.max(cab0, -hz + 0.25), v.belt], [hz - 0.1, v.belt - drop], [hz, sedanTail ? nose + 0.05 : v.belt - 0.12], [hz, c]];
    for (let i = 0; i < prof.length; i++) { const [za, ya] = prof[i], [zb, yb] = prof[(i + 1) % prof.length]; if (Math.hypot(zb - za, yb - ya) < 1e-3) continue; core.quad(i === prof.length - 1 ? dark : body, [hw, ya, za], [-hw, ya, za], [-hw, yb, zb], [hw, yb, zb]); }
    core.poly(body, prof.map(([z, y]) => [hw, y, z])); core.poly(body, prof.map(([z, y]) => [-hw, y, z]).reverse());
    // cabin
    const t0 = cab0 + v.rakeF, t1 = cab1 - v.rakeR, tw = hw - (v.panel || v.bus || v.box ? 0.06 : 0.17), bw = hw - 0.03;
    if (v.bed) { for (const sx of [-hw + 0.04, hw - 0.04]) core.box(body, sx, v.belt + 0.2, (cab1 + hz) / 2 - 0.05, 0.08, 0.4, hz - cab1 - 0.1, 0, F.NOBOTTOM); core.box(body, 0, v.belt + 0.2, hz - 0.06, v.W - 0.1, 0.4, 0.08, 0, F.NOBOTTOM); }
    const cb1 = v.bed ? cab0 + 2.0 : cab1, ct1 = v.bed ? cb1 - 0.1 : t1;
    const B = [[-bw, v.belt, cab0], [bw, v.belt, cab0], [bw, v.belt, cb1], [-bw, v.belt, cb1]], T = [[-tw, v.H, t0], [tw, v.H, t0], [tw, v.H, ct1], [-tw, v.H, ct1]];
    const sideMat = v.panel || v.box ? body : glass;
    if (!v.bus) {
    core.quad(glass, B[1], B[0], T[0], T[1], { uv: [0, 0, 1, 1] }); core.quad(v.panel ? body : glass, B[3], B[2], T[2], T[3], { uv: [0, 0, 1, 1] });
    core.quad(sideMat, B[2], B[1], T[1], T[2], { uv: [0, 0, 1, 1] }); core.quad(sideMat, B[0], B[3], T[3], T[0], { uv: [0, 0, 1, 1] });
    core.quad(body, T[0], T[3], T[2], T[1]);
    for (const i of [0, 1, 2, 3]) kit._strut(body, B[i], T[i], 0.09, 0.09, false);
    if (!v.panel && !v.box) for (const sx of [0, 1]) { const zb = (cab0 + cb1) / 2 + 0.1; kit._strut(body, [sx ? bw : -bw, v.belt, zb], [sx ? tw : -tw, v.H, zb], 0.1, 0.05, false); }
    }
    if (v.panel || v.box) for (const sx of [-1, 1]) core.quad(glass, [sx * (bw + 0.006), v.belt + 0.1, sx > 0 ? cab0 + 1.2 : cab0 + 0.35], [sx * (bw + 0.006), v.belt + 0.1, sx > 0 ? cab0 + 0.35 : cab0 + 1.2], [sx * (tw + 0.02), v.H - 0.18, sx > 0 ? cab0 + 0.6 : cab0 + 1.2], [sx * (tw + 0.02), v.H - 0.18, sx > 0 ? cab0 + 1.2 : cab0 + 0.6], { uv: [0, 0, 1, 1] });
    if (v.box) { const bm = M(P('metal_painted', o.boxColor || '#d9d7d0', { roughness: 0.6 })); core.box(bm, 0, 0.5 + v.box / 2, (cab0 + 1.75 + hz) / 2, v.W + 0.1, v.box, hz - cab0 - 1.75, 0, F.ALL); core.box(dark, 0, 0.42, (cab0 + 1.75 + hz) / 2, v.W - 0.3, 0.16, hz - cab0 - 1.75, 0, F.ALL); }
    if (v.bus) { // window band, doors, destination board
      for (const sx of [-1, 1]) { core.quad(glass, [sx * (hw + 0.006), v.belt + 0.05, sx > 0 ? hz - 0.5 : -hz + 0.9], [sx * (hw + 0.006), v.belt + 0.05, sx > 0 ? -hz + 0.9 : hz - 0.5], [sx * (hw + 0.006), v.H - 0.5, sx > 0 ? -hz + 0.9 : hz - 0.5], [sx * (hw + 0.006), v.H - 0.5, sx > 0 ? hz - 0.5 : -hz + 0.9], { uv: [0, 0, 1, 1] }); for (let z = -hz + 2.2; z < hz - 0.6; z += 1.5) core.box(body, sx * (hw + 0.008), (v.belt + v.H) / 2 - 0.2, z, 0.012, v.H - v.belt - 0.5, 0.08, 0, F.ALL); }
      for (const z of [-hz + 1.5, 1.2]) core.box(dark, hw + 0.008, 1.3, z, 0.012, 2.1, 1.1, 0, F.PX);
      core.box(body, 0, (v.belt + v.H) / 2, 0, v.W, v.H - v.belt, v.L, 0, F.NOBOTTOM); core.box(M('screen'), 0, v.H - 0.3, -hz - 0.008, 1.6, 0.3, 0.012, 0, F.NZ);
      core.quad(glass, [hw - 0.15, v.belt + 0.1, -hz - 0.007], [-hw + 0.15, v.belt + 0.1, -hz - 0.007], [-hw + 0.15, v.H - 0.55, -hz - 0.007], [hw - 0.15, v.H - 0.55, -hz - 0.007], { uv: [0, 0, 1, 1] });
      if (o.sign !== false) kit.sign?.({ text: o.sign || '14 BREAKWATER', pos: [0, v.H - 0.3, -hz - 0.016], facing: 0, style: 'led', width: 1.5, height: 0.24, zone: o.zone ?? null });
    }
    // wheels and arches
    const axles = v.bus ? [-hz + 2.3, hz - 2.9] : v.box ? [-hz + 1.1, hz - 1.9] : [-hz + 0.86, hz - 0.92];
    for (const z of axles) for (const sx of [-1, 1]) {
      core.cyl(tyre, [sx * (hw - 0.21), v.wheel, z], [sx * (hw + 0.012), v.wheel, z], v.wheel, v.wheel, { segs: 14, caps: 2 }); core.cyl(hub, [sx * (hw + 0.012), v.wheel, z], [sx * (hw + 0.022), v.wheel, z], v.wheel * 0.58, v.wheel * 0.5, { segs: 10, caps: 2 });
      core.cyl(dark, [sx * (hw - 0.02), v.wheel, z], [sx * (hw + 0.004), v.wheel, z], v.wheel + 0.07, v.wheel + 0.07, { segs: 14, caps: 2 });
    }
    // lamps, grille, bumpers, plates, mirrors
    const lampOn = o.lights === 'on', head = lampOn ? core.own.emissive('always') : M(P('chrome', '#cfd3d6', { roughness: 0.2 })), tail = M(P('plastic', '#5a0d0b', { roughness: 0.3 }));
    core.colorRGB(1, 0.95, 0.85);
    for (const sx of [-1, 1]) { core.box(head, sx * (hw - 0.32), nose - 0.02, -hz - 0.006, 0.36, 0.13, 0.012, 0, F.NZ | F.PX | F.NX | F.PY); core.box(tail, sx * (hw - 0.28), nose + 0.02, hz + 0.006, 0.34, 0.12, 0.012, 0, F.PZ | F.PX | F.NX | F.PY); core.box(body, sx * (hw + 0.08), v.belt + 0.08, cab0 + 0.25, 0.16, 0.1, 0.07, 0, F.ALL); }
    core.color(null);
    core.box(dark, 0, nose - 0.08, -hz - 0.006, v.W * 0.42, 0.14, 0.012, 0, F.NZ); core.box(dark, 0, c + 0.13, -hz - 0.03, v.W - 0.04, 0.2, 0.08, 0, F.ALL); core.box(dark, 0, c + 0.13, hz + 0.03, v.W - 0.04, 0.2, 0.08, 0, F.ALL);
    core.box(M(P('plastic', '#d8d6cc')), 0, c + 0.16, hz + 0.072, 0.4, 0.12, 0.004, 0, F.PZ); core.box(M(P('plastic', '#d8d6cc')), 0, c + 0.16, -hz - 0.072, 0.4, 0.12, 0.004, 0, F.NZ);
    kit.decal?.('oil', { pos: [0, 0.012 - (o.pos ? 0 : 0), -hz + 1.2], normal: [0, 1, 0], size: [1.2 + r(), 1.2 + r()], rot: r() * 360, opacity: 0.55 });
  }

  /** Build InstancedMeshes for every asset model placed with kit.prop. Called by kit.finalize(). */
  core.finalizeInstances = async () => {
    let draws = 0;
    for (const [key, mats] of core.reg.instances) {
      let gltf; try { gltf = await G.assets.model(key); } catch (e) { console.warn('[kit] model failed', key, e.message); continue; }
      gltf.scene.updateMatrixWorld(true);
      const parts = []; gltf.scene.traverse((n) => { if (n.isMesh) parts.push(n); });
      const tris = parts.reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
      const groups = new Map();
      // 128 m cells: each cell is frustum-culled and hidden beyond the detail range (longer for bigger models)
      for (const m of mats) { const k = Math.floor(m.elements[12] / 128) + '|' + Math.floor(m.elements[14] / 128); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
      const sz = G.assets.manifest?.models?.[key]?.size, big = sz ? Math.max(sz[0], sz[1], sz[2]) : 2;
      for (const list of groups.values()) for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geometry, part.material, list.length), tmp = new THREE.Matrix4();
        for (let i = 0; i < list.length; i++) im.setMatrixAt(i, tmp.multiplyMatrices(list[i], part.matrixWorld));
        im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.computeBoundingBox(); im.name = 'kit:model:' + key; im.matrixAutoUpdate = false; im.userData.detail = true; im.userData.detailScale = Math.max(1, Math.min(3.5, big / 1.1));
        core.root.add(im); draws++;
      }
    }
    return draws;
  };
}
