// Old Town: the roof route. Up the fire escape beside Zhao's Dumplings, across the garden roof, over the plank,
// and back down through the stairwell of 12 Lantern Court. A field cache waits at the far end of the garden.
import { L, ROOF3, AX0, AX1 } from './plan.js';
import { laundry, crate } from './dressing.js';

const DARK = { name: 'metal_painted', color: '#23272b' };

export function buildRoofs(kit) {
  const c = kit.core, F = kit.F, y = ROOF3;
  // ---- the way up: platforms at the first and second floors, a ladder to the roof -----------------------------
  kit.fireEscape({ pos: [-76, L, 5.9], facing: 'e', storeys: 2, first: 3.9, storeyHeight: 3.2, roof: 9.8 });
  kit.anchor('oldtown.escape', [-73.4, L, 8.3], 'w');
  kit.anchor('oldtown.escape_top', [-77.2, y, 3.6], 'w');
  // two more that are only there to be looked at, over the alley
  kit.fireEscape({ pos: [AX1, L, 25.4], facing: 'w', storeys: 3, first: 3.9, storeyHeight: 3.2, ladder: false, width: 4.6 });
  kit.fireEscape({ pos: [AX1, L, -25.6], facing: 'w', storeys: 3, first: 3.9, storeyHeight: 3.2, ladder: false, width: 4.6 });

  // ---- garden roof (CW-S) ------------------------------------------------------------------------------------
  const bed = (x, z, w, d) => { kit.box({ size: [w, 0.42, d], pos: [x, y, z], mat: { name: 'wood_planks', color: '#5d4630' } }); kit.slab({ rect: [x - w / 2 + 0.06, z - d / 2 + 0.06, x + w / 2 - 0.06, z + d / 2 - 0.06], y: y + 0.43, thick: 0.02, mat: 'dirt', collide: false, faces: F.PY, map: false }); };
  bed(-87.4, 5.4, 1.2, 3.4); bed(-84.6, 5.4, 1.2, 3.4);
  for (const [m, x, z, r] of [['weeds_01', -87.4, 4.4, 10], ['weeds_02', -87.3, 5.6, 80], ['weeds_02', -87.5, 6.5, 0], ['weeds_02', -84.6, 4.3, 50], ['weeds_01', -84.5, 5.5, 200], ['weeds_02', -84.7, 6.6, 120]]) kit.prop(m, { pos: [x, y + 0.42, z], rotY: r, collide: false });
  kit.prop('chair_plastic_01', { pos: [-79.4, y, 6.2], rotY: 200 }); kit.prop('chair_plastic_01', { pos: [-80.8, y, 6.0], rotY: 150 }); kit.prop('table_wood_01', { pos: [-80.1, y, 7.2], rotY: 6 });
  laundry(kit, [-83.2, y + 1.9, 9.6], [-78.0, y + 1.9, 9.6], 41, 0.9); for (const x of [-83.2, -78.0]) kit.box({ size: [0.07, 2.0, 0.07], pos: [x, y, 9.6], mat: 'wood_planks' });
  kit.prop('ac_unit', { pos: [-79.2, y, 14.4], rotY: 0 }); kit.prop('ac_unit', { pos: [-81.0, y, 14.4], rotY: 0 }); kit.cylinder({ pos: [-82.6, y, 12.4], radius: 0.16, height: 0.8, mat: { name: 'metal_painted', color: '#9da19f' }, segs: 8 });
  // the pigeon loft that hides the cache
  kit.box({ size: [2.4, 1.9, 1.6], pos: [-86.6, y, 13.0], mat: { name: 'wood_planks', color: '#4f6a5c' } }); kit.box({ size: [2.7, 0.08, 2.0], pos: [-86.6, y + 1.9, 13.0], mat: 'corrugated_steel' });
  kit.sign({ text: 'ZHAO RACING PIGEONS\nDO NOT WAKE', style: 'stencil', pos: [-85.39, y + 1.35, 13.0], facing: 'e', height: 0.3, width: 1.3, color: '#e8dfc6' });
  kit.cache({ id: 'oldtown.roof', pos: [-86.6, y, 15.2], facing: 's', lock: false, title: 'Roof cache', loot: [{ kind: 'credits', amount: 40 }, { kind: 'core', amount: 1 }, { kind: 'medkit', amount: 1 }] });
  kit.anchor('oldtown.roof_cache', [-86.6, y, 16.2], 'n');
  kit.light({ kind: 'fire', pos: [-85.2, y + 0.4, 15.4], always: true, fixture: false, color: 0xffa040, intensity: 8, range: 6, pool: 1.8, glow: 0.4 });
  c.flags({ shadow: false }, () => { const em = c.own.emissive('always'); c.colorRGB(1, 0.62, 0.24); c.box(em, -85.2, y + 0.16, 15.4, 0.09, 0.2, 0.09, 0, F.ALL); c.color(null); });
  kit.scatter(['weeds_02'], { area: [-89, 9, -84, 11], count: 2, y, collide: false });

  // ---- the plank over the cross alley, with a rope rail -------------------------------------------------------
  const wood = { name: 'wood_planks', color: '#7a6040' };
  for (const x of [-82.55, -82.1, -81.65]) kit.box({ size: [0.42, 0.07, 4.9], pos: [x, y, 0], mat: wood });
  kit.collider({ size: [1.5, 0.07, 4.9], pos: [-82.1, y, 0], surface: 'wood' });
  for (const x of [-82.86, -81.34]) { for (const z of [-2.3, 2.3]) kit.box({ size: [0.07, 1.05, 0.07], pos: [x, y, z], mat: wood, collide: false }); kit.cable({ from: [x, y + 1.0, -2.3], to: [x, y + 1.0, 2.3], sag: 0.12, radius: 0.018, mat: { name: 'fabric', color: '#b9a57a' } }); }
  kit.sign({ text: 'ONE AT A TIME\n(DANNY)', style: 'info', pos: [-81.3, y + 0.62, 2.36], facing: 's', height: 0.3, width: 0.62 });

  // ---- the plain roof (CW-N), up to the stairwell door ----------------------------------------------------------
  kit.prop('ac_unit', { pos: [-87.6, y, -6.0], rotY: 90 }); kit.prop('ac_unit', { pos: [-87.6, y, -8.0], rotY: 90 }); kit.cylinder({ pos: [-84.4, y, -12.6], radius: 1.15, height: 2.1, mat: 'wood_planks', segs: 14 }); kit.cylinder({ pos: [-84.4, y + 2.1, -12.6], radius: 1.25, radiusTop: 0.08, height: 0.8, mat: 'metal_rust', segs: 14, collide: false });
  kit.pipe({ path: [[-84.4, y + 0.2, -11.4], [-84.4, y + 0.2, -8.6], [-80.2, y + 0.2, -8.6], [-80.2, y + 0.2, -5.2]], radius: 0.07 });
  crate(kit, [-78.2, y, -5.0], 30); kit.prop('stool_metal_01', { pos: [-77.8, y, -6.0] });
  for (const [x, z, h] of [[-88.6, -14.4, 4.2], [-79.4, -13.2, 3.2], [-88.8, 3.4, 3.6]]) { c.cyl(kit.mat(DARK), [x, y, z], [x, y + h, z], 0.03, 0.016, { segs: 5, caps: 0 }); for (let k = 0; k < 3; k++) c.box(kit.mat(DARK), x, y + h - 0.35 - k * 0.45, z, 1.0 - k * 0.22, 0.02, 0.02, 0, F.ALL); }
  kit.light({ kind: 'wall', pos: [-76.07, y + 2.35, -11.0], facing: 'w' });
  kit.cable({ from: [-76.3, y + 1.6, -4.0], to: [AX0 - 12, y + 1.2, 6.0], sag: 0.5 });
  // a dish and a line of washing on the launderette roof, seen from the court
  laundry(kit, [-71.6, y + 1.7, -12.0], [-64.2, y + 1.7, -12.4], 47, 0.85); for (const [x, z] of [[-71.6, -12.0], [-64.2, -12.4]]) kit.box({ size: [0.07, 1.8, 0.07], pos: [x, y, z], mat: 'wood_planks', collide: false });
}
