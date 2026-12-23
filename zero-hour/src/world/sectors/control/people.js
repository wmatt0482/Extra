// Dr. Amara Venn behind the observation glass: a figure built from a few shapes until the life stream draws
// G.world.civilians itself. She is hidden once her flag says she has walked out.
import { L, F1, CZ } from './shared.js';

export const VENN = { id: 'control.venn', name: 'Dr. Amara Venn', pos: [68.4, F1, CZ + 2.25], yawDeg: -90 };

/** Where she stands the next morning: by the fountain, looking at the street lamps she got back. */
const DAWN = { pos: [18.9, L, -86.7], yawDeg: 62 };

export function buildVenn(kit) {
  kit.civilian({ id: VENN.id, pos: VENN.pos, yawDeg: VENN.yawDeg, pose: 'stand', name: VENN.name });
  const g = kit.dynamic(() => {
    const c = kit.core, F = kit.F, coat = c.mat({ name: 'fabric', color: '#dfe3e4' }), dark = c.mat({ name: 'fabric', color: '#27303a' }), skin = c.mat({ name: 'plastic', color: '#8a5a3c' }), hair = c.mat({ name: 'fabric', color: '#1d1512' }), teal = c.mat({ name: 'fabric', color: '#2f6f78' });
    for (const s of [-1, 1]) { c.cyl(dark, [s * 0.09, 0.06, 0], [s * 0.085, 0.84, 0], 0.062, 0.085, { segs: 8 }); c.box(hair, s * 0.09, 0.045, -0.04, 0.1, 0.09, 0.26, 0, F.ALL); }
    // the lab coat, open over a teal shirt
    c.cyl(coat, [0, 0.62, 0.01], [0, 1.1, 0.01], 0.215, 0.17, { segs: 12 }); c.cyl(coat, [0, 1.1, 0], [0, 1.4, 0], 0.17, 0.2, { segs: 12 }); c.cyl(coat, [0, 1.4, 0], [0, 1.47, 0], 0.2, 0.08, { segs: 12 });
    c.box(teal, 0, 1.2, -0.178, 0.12, 0.44, 0.04, 0, F.ALL); c.box(dark, 0.1, 1.24, -0.2, 0.06, 0.09, 0.01, 0, F.ALL);
    // arms: one hand on the glass, one holding a radio by her face
    c.cyl(coat, [-0.2, 1.38, 0], [-0.3, 1.14, -0.1], 0.058, 0.05, { segs: 8 }); c.cyl(coat, [-0.3, 1.14, -0.1], [-0.27, 1.34, -0.36], 0.05, 0.042, { segs: 8 }); c.box(skin, -0.27, 1.39, -0.4, 0.08, 0.15, 0.03, 0, F.ALL);
    c.cyl(coat, [0.2, 1.38, 0], [0.31, 1.16, -0.06], 0.058, 0.05, { segs: 8 }); c.cyl(coat, [0.31, 1.16, -0.06], [0.18, 1.42, -0.2], 0.05, 0.042, { segs: 8 }); c.box(skin, 0.17, 1.46, -0.22, 0.07, 0.09, 0.06, 0, F.ALL); c.box(dark, 0.16, 1.53, -0.25, 0.06, 0.15, 0.035, 0, F.ALL);
    // head, hair in a bun, glasses
    c.cyl(skin, [0, 1.45, 0], [0, 1.54, 0], 0.052, 0.052, { segs: 8, caps: 0 }); c.cyl(skin, [0, 1.52, -0.005], [0, 1.61, -0.01], 0.07, 0.098, { segs: 12 }); c.cyl(skin, [0, 1.61, -0.01], [0, 1.7, 0], 0.098, 0.08, { segs: 12 });
    c.cyl(hair, [0, 1.63, 0.022], [0, 1.74, 0.015], 0.106, 0.07, { segs: 12 }); c.cyl(hair, [0, 1.55, 0.05], [0, 1.64, 0.035], 0.08, 0.1, { segs: 10 }); c.cyl(hair, [0, 1.7, 0.08], [0, 1.78, 0.11], 0.05, 0.045, { segs: 8 });
    for (const s of [-1, 1]) c.box(dark, s * 0.04, 1.625, -0.108, 0.058, 0.038, 0.008, 0, F.ALL); c.box(dark, 0, 1.63, -0.108, 0.03, 0.008, 0.008, 0, F.ALL);
  });
  g.name = 'control:venn'; g.position.set(...VENN.pos); g.rotation.y = (VENN.yawDeg * Math.PI) / 180;
  kit.anchor('m5.venn', DAWN.pos, DAWN.yawDeg);
  let t = 0;
  kit.onUpdate((dt, G) => {
    const f = G.flags, out = !!f.get('story.m5.dawn'), at = out ? DAWN : VENN, show = !f.get('civ.' + VENN.id) && !(G.life?.people && !out);
    if (g.visible !== show) g.visible = show;
    if (!show) return;
    t += dt; g.position.set(at.pos[0], at.pos[1] + Math.sin(t * 1.5) * 0.004, at.pos[2]); g.rotation.y = (at.yawDeg * Math.PI) / 180 + Math.sin(t * 0.37) * 0.09;
  });
  return g;
}
