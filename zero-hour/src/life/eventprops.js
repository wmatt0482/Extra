// LIFE event props, built with the kit's materials: street kiosks with a grille you can see through, the delivery
// robot, and the supply crate with its canopy. Fronts face local -Z.
import * as THREE from 'three';

/** Painted metal; one roughness for all, so that parts of different colours share a draw call. */
const painted = (color) => ({ name: 'metal_painted', color, roughness: 0.55, metalness: 0.15 });

/** A street kiosk 2.2 m wide, 1.35 m deep. @returns {{ group, grille, lamp:[x,y,z] }} grille slides up into the roof box */
export function buildKiosk(kit, o) {
  const core = kit.core, F = kit.F, W = 2.2, H = 2.45, D = 1.35;
  const body = core.capture(() => {
    const m = core.mat(painted(o.color)), dark = core.mat(painted('#1b1e21')), trim = core.mat(painted('#d9d2bf')), wood = core.mat({ name: 'wood_planks', color: '#8b6a49' }), floor = core.mat({ name: 'metal_plate', color: '#4a4d50' });
    core.box(floor, 0, 0.03, 0, W, 0.06, D, 0, F.ALL);
    core.box(m, 0, H / 2, D / 2 - 0.03, W, H, 0.06, 0, F.ALL); for (const s of [-1, 1]) { core.box(m, s * (W / 2 - 0.03), H / 2, 0, 0.06, H, D, 0, F.ALL); core.box(trim, s * (W / 2 - 0.045), H / 2, -D / 2 + 0.03, 0.11, H, 0.09, 0, F.ALL); core.box(dark, s * (W / 2 - 0.13), 1.05, -D / 2 + 0.07, 0.05, 2.1, 0.06, 0, F.ALL); }
    core.box(m, 0, H + 0.05, -0.08, W + 0.3, 0.1, D + 0.42, 0, F.ALL); core.box(trim, 0, H + 0.115, -0.08, W + 0.22, 0.04, D + 0.34, 0, F.ALL);
    core.box(m, 0, H - 0.2, -D / 2 + 0.02, W - 0.12, 0.38, 0.2, 0, F.ALL);                               // box the grille rolls into
    // stock on shelves along the back and one side
    for (const y of [0.62, 1.12, 1.62]) { core.box(wood, 0, y, D / 2 - 0.17, W - 0.16, 0.03, 0.24, 0, F.ALL); for (let i = 0; i < 7; i++) { const w = 0.12 + ((i * 7 + y * 10) % 5) * 0.022, h = 0.14 + ((i * 5 + y * 20) % 4) * 0.05, c = o.stock[Math.floor(i + y * 7) % o.stock.length]; core.box(core.mat(painted(c)), -0.86 + i * 0.285, y + 0.015 + h / 2, D / 2 - 0.17, w, h, 0.15, 0, F.ALL); } }
    core.box(wood, -W / 2 + 0.2, 0.45, 0.05, 0.28, 0.9, 0.8, 0, F.ALL); core.box(core.mat(painted('#7a3b2b')), -W / 2 + 0.2, 0.95, 0.0, 0.2, 0.1, 0.34, 0, F.ALL);
    kit.sign?.({ text: o.name, pos: [0, H - 0.2, -D / 2 - 0.09], facing: 'n', style: 'shop', width: Math.min(1.9, 0.3 + o.name.length * 0.16), height: 0.28, light: false, zone: null });
  });
  const grille = core.capture(() => {
    const st = core.mat(painted('#8b9196')), n = 15, w = W - 0.24;
    for (let i = 0; i <= n; i++) core.box(st, -w / 2 + (w * i) / n, 1.02, 0, 0.014, 2.0, 0.014, 0, F.SIDES);
    for (let k = 0; k <= 9; k++) core.box(st, 0, 0.06 + k * 0.22, 0, w, 0.018, 0.022, 0, F.ALL); core.box(core.mat(painted('#4f555a')), 0, 0.07, 0, w, 0.1, 0.04, 0, F.ALL); core.box(core.mat({ name: 'hazard_stripes' }), 0, 0.16, -0.022, 0.5, 0.05, 0.01, 0, F.ALL);
  });
  const g = new THREE.Group(); g.name = 'life:kiosk'; grille.position.z = -D / 2 + 0.07; g.add(body, grille); g.position.set(o.pos.x, o.pos.y, o.pos.z); g.rotation.y = o.yaw; g.traverse((m) => { if (m.isMesh) m.castShadow = m.parent === body; });
  return { group: g, grille, W, H, D };
}

/** Six-wheeled delivery robot, 0.8 m long. @returns {{ group, wheels, lid }} */
export function buildCourier(kit) {
  const core = kit.core, F = kit.F, g = new THREE.Group(), wheels = [];
  const shell = core.capture(() => {
    const white = core.mat(painted('#e4e2da')), dark = core.mat(painted('#1d2125')), teal = core.mat(painted('#1f8a86')), paper = core.mat({ name: 'fabric', color: '#efe9d8' });
    core.box(dark, 0, 0.2, 0, 0.42, 0.1, 0.72, 0, F.ALL); core.box(white, 0, 0.385, 0, 0.5, 0.27, 0.76, 0, F.ALL); core.box(teal, 0, 0.28, 0, 0.512, 0.05, 0.772, 0, F.ALL);
    core.box(dark, 0, 0.42, -0.383, 0.4, 0.13, 0.012, 0, F.ALL); for (const s of [-1, 1]) { core.box(dark, s * 0.252, 0.42, 0.05, 0.01, 0.12, 0.46, 0, F.ALL); core.cyl(dark, [s * 0.18, 0.2, -0.25], [s * 0.27, 0.13, -0.25], 0.03, 0.03, { segs: 6 }); }
    core.box(paper, 0.0, 0.42, 0.386, 0.24, 0.13, 0.008, 0, F.ALL); core.cyl(dark, [0.19, 0.52, 0.3], [0.19, 1.05, 0.33], 0.009, 0.006, { segs: 5 });
    core.quad(core.mat({ name: 'fabric', color: '#d8641c' }), [0.19, 1.04, 0.33], [0.19, 1.02, 0.5], [0.19, 0.9, 0.5], [0.19, 0.9, 0.325], { double: true });
  });
  const lid = core.capture(() => { const white = core.mat(painted('#eceae2')), dark = core.mat(painted('#1d2125')); core.box(white, 0, 0.03, -0.35, 0.49, 0.06, 0.7, 0, F.ALL); core.box(dark, 0, 0.064, -0.35, 0.18, 0.01, 0.05, 0, F.ALL); }); lid.position.set(0, 0.52, 0.35);
  const axle = core.capture(() => { const t = core.mat(painted('#17181a')), h = core.mat(painted('#8d9498')); for (const x of [-0.27, 0.27]) { core.cyl(t, [x - 0.045, 0, 0], [x + 0.045, 0, 0], 0.105, 0.105, { segs: 14, caps: 3 }); core.cyl(h, [x - 0.05, 0, 0], [x + 0.05, 0, 0], 0.05, 0.05, { segs: 8, caps: 3 }); core.box(h, x + Math.sign(x) * 0.052, 0.03, 0, 0.006, 0.05, 0.02, 0, F.ALL); } });
  g.add(shell, lid); for (const z of [-0.26, 0, 0.26]) { const w = axle.clone(); w.position.set(0, 0.105, z); g.add(w); wheels.push(w); }
  g.name = 'life:courier'; g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return { group: g, wheels, lid };
}

/** Relief crate and the canopy it comes down under. @returns {{ group, crate, lid, chute }} */
export function buildDrop(kit) {
  const core = kit.core, F = kit.F, group = new THREE.Group();
  const crate = core.capture(() => {
    const a = core.mat(painted('#7d8f5c')), b = core.mat(painted('#22271d')), o = core.mat(painted('#d8641c')); core.box(a, 0, 0.36, 0, 1.2, 0.58, 0.8, 0, F.ALL); core.box(b, 0, 0.05, 0, 1.24, 0.1, 0.84, 0, F.ALL);
    for (const x of [-0.5, 0, 0.5]) core.box(b, x, 0.36, 0, 0.07, 0.6, 0.83, 0, F.ALL); core.box(o, 0, 0.5, -0.405, 1.0, 0.1, 0.012, 0, F.ALL); core.box(o, 0, 0.5, 0.405, 1.0, 0.1, 0.012, 0, F.ALL); for (const x of [-0.605, 0.605]) core.box(o, x, 0.5, 0, 0.012, 0.1, 0.7, 0, F.ALL); for (const x of [-0.25, 0.25]) core.box(b, x, 0.38, -0.42, 0.1, 0.12, 0.03, 0, F.ALL);
    kit.sign?.({ text: 'RELIEF', pos: [0, 0.27, -0.418], facing: 'n', style: 'stencil', width: 0.5, height: 0.16, light: false, zone: null });
  });
  const lid = core.capture(() => { const a = core.mat(painted('#8b9d68')); core.box(a, 0, 0.05, -0.4, 1.24, 0.1, 0.84, 0, F.ALL); }); lid.position.set(0, 0.65, 0.4);
  const chute = core.capture(() => {
    const c = [core.mat({ name: 'fabric', color: '#d8641c' }), core.mat({ name: 'fabric', color: '#e9e2d0' })], line = core.mat(painted('#cfcabc')), n = 12, ring = (k, a) => { const t = (k / 4) * 1.35, r = Math.sin(t) * 2.1, y = 3.6 + Math.cos(t) * 1.25; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; for (let k = 0; k < 4; k++) core.quad(c[i % 2], ring(k, a), ring(k, b), ring(k + 1, b), ring(k + 1, a), { double: true }); if (i % 2 === 0) { const e = ring(4, a); core.cyl(line, [Math.sign(e[0]) * 0.45, 0.8, Math.sign(e[2]) * 0.3], e, 0.008, 0.008, { segs: 3, caps: 0 }); } }
  });
  group.add(crate, lid, chute); group.name = 'life:drop'; group.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return { group, crate, lid, chute };
}
