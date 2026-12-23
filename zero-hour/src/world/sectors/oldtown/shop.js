// Okafor Salvage & Supply, stocked: Tess behind the counter, shelves of things that ran once and can run again.
// Everything on the shelves is batched kit geometry in a few shared materials, so a full shop costs almost nothing.
import { L, OKAFOR, OKAFOR_H } from './plan.js';

export const TESS = { id: 'oldtown.tess', name: 'Tess Okafor', pos: [-50.35, L, -14.92], yawDeg: 180 };
const GOODS = ['#9c8240', '#74423a', '#3f6a5c', '#466580', '#c2bba6', '#8f979c', '#5b7f86', '#4b4f56', '#d6cfb8', '#6d6a5e'];

/** Shelving against a wall, stocked from a seed. `facing` is the way the stock looks; local x runs along the shelf. */
export function shelving(kit, pos, facing, { w = 2.4, h = 2.0, d = 0.4, levels = 4, seed = 'a', fill = 0.86 } = {}) {
  const c = kit.core, F = kit.F, r = kit.rng('okafor.shelf.' + seed), post = kit.mat({ name: 'metal_painted', color: '#3a4046' }), board = kit.mat({ name: 'wood_planks', color: '#7a6040' });
  kit.at({ pos, rotY: facing }, () => {
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) c.box(post, x, h / 2, z, 0.045, h, 0.045, 0, F.SIDES);
    for (let k = 0; k < levels; k++) {
      const y = 0.12 + k * ((h - 0.16) / (levels - 1)); c.box(board, 0, y, 0, w, 0.035, d, 0, F.ALL);
      if (k === levels - 1 && h > 1.9) { /* the top board carries only a few big things */ }
      const room = k === levels - 1 ? 0.36 : (h - 0.16) / (levels - 1) - 0.09;
      c.flags({ shadow: false }, () => {
        for (let x = -w / 2 + 0.1; x < w / 2 - 0.16;) {
          const kind = r(), bw = 0.12 + r() * 0.3, bh = Math.min(room, 0.1 + r() * 0.26), bd = Math.min(d - 0.06, 0.16 + r() * 0.2), col = GOODS[Math.floor(r() * GOODS.length)];
          if (x + bw > w / 2 - 0.06) break;
          const cx = x + bw / 2, z = -d / 2 + bd / 2 + 0.03 + r() * 0.04;
          if (r() < fill) {
            if (kind < 0.45) c.box(kit.mat({ name: 'cardboard', color: r() < 0.5 ? '#9a9184' : '#7d766b' }), cx, y + 0.02 + bh / 2, z, bw, bh, bd, (r() - 0.5) * 0.16, F.NOBOTTOM);
            else if (kind < 0.7) { c.box(kit.mat({ name: 'metal_painted', color: col }), cx, y + 0.02 + bh / 2, z, bw, bh, bd, 0, F.NOBOTTOM); c.box(kit.mat({ name: 'metal_painted', color: '#1c1f22' }), cx, y + 0.02 + bh * 0.62, z - bd / 2 - 0.004, bw * 0.66, bh * 0.3, 0.008, 0, F.NZ); }   // radios, testers, small engines
            else if (kind < 0.88) { const n = Math.max(1, Math.floor(bw / 0.11)); for (let i = 0; i < n; i++) c.cyl(kit.mat({ name: 'metal_painted', color: GOODS[Math.floor(r() * GOODS.length)] }), [x + 0.055 + i * 0.11, y + 0.02, z], [x + 0.055 + i * 0.11, y + 0.02 + Math.min(room, 0.15), z], 0.045, 0.045, { segs: 8, caps: 2 }); }  // tins
            else { const R = Math.min(0.13, room / 2); c.cyl(kit.mat({ name: 'metal_painted', color: '#a85a2a' }), [cx, y + 0.02 + R, z - 0.06], [cx, y + 0.02 + R, z + 0.06], R, R, { segs: 12, caps: 3 }); }                                             // a coil of copper
          }
          x += bw + 0.03 + r() * 0.05;
        }
      });
    }
  });
  kit.collider({ size: [w, h, d], pos, rotY: facing, surface: 'wood' });
}

/** Tool board: a painted panel with the outline of a tidy mind on it. Local x along the wall. */
function toolBoard(kit, pos, facing) {
  const c = kit.core, F = kit.F, board = kit.mat({ name: 'wood_planks', color: '#8f7a55' }), steel = kit.mat({ name: 'metal_painted', color: '#9aa1a6' }), grip = (h) => kit.mat({ name: 'metal_painted', color: h });
  kit.at({ pos, rotY: facing }, () => {
    c.box(board, 0, 0, 0.02, 2.6, 1.2, 0.03, 0, F.ALL);
    c.flags({ shadow: false }, () => {
      for (let i = 0; i < 7; i++) { const x = 1.12 - i * 0.16, l = 0.42 - i * 0.045; c.box(steel, x, 0.42 - l / 2, -0.012, 0.03, l, 0.014, 0, F.ALL); c.box(steel, x, 0.42, -0.012, 0.07, 0.06, 0.016, 0, F.ALL); }          // spanners by size
      for (let i = 0; i < 5; i++) { const x = -0.22 - i * 0.13; c.box(grip(['#a33a2a', '#c9a227', '#37546b', '#2f5d50', '#a33a2a'][i]), x, 0.4, -0.02, 0.034, 0.13, 0.034, 0, F.ALL); c.box(steel, x, 0.24, -0.02, 0.012, 0.2, 0.012, 0, F.ALL); }   // screwdrivers
      c.box(grip('#6b4a2a'), -1.05, 0.12, -0.02, 0.035, 0.42, 0.03, 0, F.ALL); c.box(steel, -1.05, 0.35, -0.03, 0.2, 0.08, 0.06, 0, F.ALL);                                                                                      // hammer
      c.box(steel, 0.55, -0.3, -0.012, 0.86, 0.13, 0.01, 0, F.ALL); c.box(grip('#6b4a2a'), 1.05, -0.3, -0.02, 0.16, 0.17, 0.03, 0, F.ALL);                                                                                         // saw
      for (let i = 0; i < 3; i++) { const x = -0.2 - i * 0.34; c.cyl(grip(['#c46b3a', '#1c1f22', '#37546b'][i]), [x, -0.3, 0], [x, -0.3, -0.05], 0.13, 0.13, { segs: 12, caps: 3 }); c.cyl(board, [x, -0.3, -0.045], [x, -0.3, -0.056], 0.07, 0.07, { segs: 10, caps: 2 }); }   // cable coils
    });
  });
}

/** Tess, from a few simple shapes, until the life stream draws G.world.civilians itself. */
function tess(kit) {
  kit.civilian({ id: TESS.id, pos: TESS.pos, yawDeg: TESS.yawDeg, pose: 'stand', name: TESS.name });
  const g = kit.dynamic(() => {
    const c = kit.core, F = kit.F, cloth = (h) => c.mat({ name: 'fabric', color: h }), skin = c.mat({ name: 'plastic', color: '#6e452c' }), denim = cloth('#2f4560'), shirt = cloth('#c9a227'), scarf = cloth('#a33a2a'), hair = cloth('#1d1715'), dark = cloth('#23262a');
    for (const s of [-1, 1]) { c.cyl(denim, [s * 0.095, 0.08, 0], [s * 0.09, 0.9, 0], 0.075, 0.1, { segs: 9 }); c.box(dark, s * 0.095, 0.05, -0.035, 0.11, 0.1, 0.28, 0, F.ALL); }
    // overalls over a mustard shirt, a tool pocket on the bib
    c.cyl(denim, [0, 0.84, 0], [0, 1.08, 0], 0.2, 0.185, { segs: 12 }); c.cyl(shirt, [0, 1.06, 0], [0, 1.4, 0], 0.18, 0.205, { segs: 12 }); c.cyl(shirt, [0, 1.4, 0], [0, 1.47, 0], 0.205, 0.075, { segs: 12 });
    c.box(denim, 0, 1.18, -0.178, 0.25, 0.27, 0.045, 0, F.ALL); c.box(dark, 0.04, 1.2, -0.204, 0.11, 0.09, 0.012, 0, F.ALL); for (const s of [-1, 1]) c.box(denim, s * 0.1, 1.39, -0.155, 0.04, 0.2, 0.05, 0, F.ALL);
    // sleeves rolled to the elbow, both hands on the counter
    for (const s of [-1, 1]) { c.cyl(shirt, [s * 0.21, 1.39, 0], [s * 0.3, 1.17, -0.04], 0.062, 0.056, { segs: 8 }); c.cyl(skin, [s * 0.3, 1.17, -0.04], [s * 0.25, 1.09, -0.32], 0.045, 0.036, { segs: 8 }); c.box(skin, s * 0.25, 1.075, -0.37, 0.085, 0.035, 0.11, 0, F.ALL); }
    // head, a red scarf tied over short curls
    c.cyl(skin, [0, 1.45, 0], [0, 1.54, 0], 0.052, 0.05, { segs: 8, caps: 0 }); c.cyl(skin, [0, 1.52, -0.005], [0, 1.61, -0.01], 0.068, 0.097, { segs: 12 }); c.cyl(skin, [0, 1.61, -0.01], [0, 1.7, 0], 0.097, 0.088, { segs: 12, caps: 0 });
    c.cyl(scarf, [0, 1.665, 0.004], [0, 1.735, 0.012], 0.106, 0.086, { segs: 12 }); c.cyl(hair, [0, 1.72, 0.02], [0, 1.8, 0.035], 0.092, 0.05, { segs: 10 }); c.cyl(hair, [0, 1.54, 0.05], [0, 1.66, 0.035], 0.075, 0.095, { segs: 10 }); c.box(scarf, 0.02, 1.7, 0.125, 0.12, 0.05, 0.05, 0.3, F.ALL);
    for (const s of [-1, 1]) c.box(hair, s * 0.036, 1.627, -0.106, 0.018, 0.018, 0.008, 0, F.ALL); for (const s of [-1, 1]) c.box(hair, s * 0.037, 1.655, -0.105, 0.036, 0.007, 0.008, 0, F.ALL);
  });
  g.name = 'oldtown:tess'; g.position.set(...TESS.pos); g.rotation.y = Math.PI;
  let t = 0, yaw = 0;
  kit.onUpdate((dt, G) => {
    const show = !G.flags.get('civ.' + TESS.id) && !G.life?.people; if (g.visible !== show) g.visible = show; if (!show || !G.player) return;
    const dx = G.player.pos.x - TESS.pos[0], dz = G.player.pos.z - TESS.pos[2], near = dx * dx + dz * dz < 90 && dz > 0.6;
    t += dt; const want = near ? Math.max(-0.55, Math.min(0.55, Math.atan2(dx, dz))) : 0; yaw += (want - yaw) * Math.min(1, dt * 3);      // she keeps an eye on the door
    g.position.y = TESS.pos[1] + Math.sin(t * 1.4) * 0.004; g.rotation.y = Math.PI + yaw + Math.sin(t * 0.4) * 0.04;
  });
}

export function buildShop(kit) {
  const c = kit.core, F = kit.F, [x0, z0, x1, z1] = OKAFOR, top = L + OKAFOR_H, zp = -16, y = L;
  // behind the counter: a full back bar, and the tool board above the side bench
  shelving(kit, [-52.95, y, zp + 0.36], 's', { w: 5.4, h: 2.05, levels: 5, seed: 'bar', d: 0.42 });
  // west wall and two low islands that leave the middle of the floor open
  shelving(kit, [x0 + 0.5, y, -14.0], 'e', { w: 3.4, h: 2.05, levels: 5, seed: 'west' });
  shelving(kit, [-55.3, y, -12.3], 'e', { w: 2.4, h: 1.25, levels: 3, seed: 'isle1' }); shelving(kit, [-54.86, y, -12.3], 'w', { w: 2.4, h: 1.25, levels: 3, seed: 'isle2' });
  shelving(kit, [x1 - 0.5, y, -13.3], 'w', { w: 2.6, h: 2.05, levels: 5, seed: 'east' });
  // the repair bench on the east side: lamp, half a radio, the tool board
  kit.box({ size: [0.7, 0.05, 1.7], pos: [-45.0, y + 0.86, -10.95], mat: { name: 'wood_planks', color: '#6b5138' } }); for (const dz of [-0.75, 0.75]) kit.box({ size: [0.6, 0.86, 0.06], pos: [-45.0, y, -10.95 + dz], mat: { name: 'metal_painted', color: '#3a4046' } });
  // counter top: a kettle, two mugs, a radio, the jar
  const steel = kit.mat({ name: 'metal_painted', color: '#9aa1a6' });
  c.flags({ shadow: false }, () => {
    c.cyl(steel, [-49.85, y + 1.03, -14.2], [-49.85, y + 1.19, -14.2], 0.1, 0.07, { segs: 12, caps: 2 }); kit._strut(steel, [-49.94, y + 1.2, -14.2], [-49.76, y + 1.2, -14.2], 0.02, 0.02, false); kit._strut(steel, [-49.76, y + 1.1, -14.2], [-49.68, y + 1.17, -14.2], 0.022, 0.022, false);
    for (const [x, z, h] of [[-50.05, -13.98, '#a33a2a'], [-50.2, -14.12, '#b9ae93']]) c.cyl(kit.mat({ name: 'metal_painted', color: h }), [x, y + 1.03, z], [x, y + 1.12, z], 0.038, 0.042, { segs: 10, caps: 1 });
  });
  kit.sign({ text: 'CASH, CREDIT\nOR A GOOD STORY', style: 'info', pos: [-50.5, y + 0.62, -13.79], facing: 's', height: 0.32, width: 0.92 });
  kit.sign({ text: 'CELLS ALWAYS FULL\nMEDKITS BY THE DOOR\nWE BUY COPPER, RADIOS, TOASTERS', style: 'info', pos: [x0 + 0.27, y + 2.62, -14.0], facing: 'e', height: 0.6, width: 2.2 });
  toolBoard(kit, [x1 - 0.27, y + 1.75, -10.95], 'w');
  // a worn rug on the way to the counter
  for (const [w, d, h, col] of [[2.5, 1.9, 0.012, '#5a2f2a'], [2.2, 1.6, 0.017, '#8a5a3a'], [1.9, 1.3, 0.021, '#3f4a55']]) kit.slab({ rect: [-50.6 - w / 2, -12.2 - d / 2, -50.6 + w / 2, -12.2 + d / 2], y: y + h, thick: 0.01, mat: { name: 'fabric', color: col }, collide: false, faces: F.PY, map: false });
  // three pendants over the counter: warm when the court is lit
  for (const x of [-51.6, -50.5, -49.4]) {
    kit.cable({ from: [x, top - 0.05, -14.05], to: [x, y + 2.52, -14.05], sag: 0, radius: 0.008 });
    c.cyl(kit.mat({ name: 'metal_painted', color: '#2f5d50' }), [x, y + 2.5, -14.05], [x, y + 2.36, -14.05], 0.04, 0.17, { segs: 12, caps: 1 });
    c.flags({ shadow: false }, () => { const em = c.own.emissive('oldtown'); c.colorRGB(1, 0.78, 0.46); c.box(em, x, y + 2.35, -14.05, 0.08, 0.08, 0.08, 0, F.ALL); c.color(null); });
  }
  kit.light({ kind: 'interior', pos: [-50.5, y + 2.3, -14.0], fixture: false, color: 0xffc27a, intensity: 26, range: 8, pool: 2.6, glow: 0.5 });
  // odds and ends by the window
  kit.prop('cable_spool_01', { pos: [-56.8, y, -10.95], rotY: 30 }); kit.prop('barrel_02', { pos: [-46.6, y, -10.6] });
  tess(kit);
}
