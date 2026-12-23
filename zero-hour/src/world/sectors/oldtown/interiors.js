// Old Town: the places you can walk into. Okafor Salvage & Supply (Tess's shop and the safehouse), Pell's
// Cycles (the workshop off Lantern Alley) and the stairwell of 12 Lantern Court, which climbs to the roofs.
import { L, AWN, OKAFOR, OKAFOR_H, PELL, PELL_H, TOWER, ROOF3 } from './plan.js';

/** A bicycle from a few struts and two thin wheels. `lean` tips it against a wall (degrees). About 260 triangles. */
export function bike(kit, pos, rotY = 0, color = '#a33a2a', lean = 0) {
  const c = kit.core, F = kit.F, frame = kit.mat({ name: 'metal_painted', color, roughness: 0.4 }), tyre = kit.mat({ name: 'rubber', color: '#111113' }), steel = kit.mat({ name: 'steel_brushed' });
  kit.at({ pos, rotY }, () => {
    const t = Math.sin((lean * Math.PI) / 180), X = (y) => y * t;           // lean: x offset grows with height
    const P = (z, y) => [X(y), y, z];
    c.flags({ shadow: false }, () => {
      for (const z of [-0.52, 0.52]) { c.cyl(tyre, [X(0.34) - 0.02, 0.34, z], [X(0.34) + 0.02, 0.34, z], 0.34, 0.34, { segs: 14, caps: 3 }); c.cyl(steel, [X(0.34) - 0.03, 0.34, z], [X(0.34) + 0.03, 0.34, z], 0.04, 0.04, { segs: 6, caps: 3 }); }
      const S = (a, b, w = 0.028) => kit._strut(frame, a, b, w, w, false);
      S(P(0.52, 0.34), P(0.1, 0.3)); S(P(0.1, 0.3), P(0.22, 0.86)); S(P(0.52, 0.34), P(0.22, 0.86), 0.02);      // rear triangle, seat tube
      S(P(0.1, 0.3), P(-0.36, 0.8)); S(P(0.22, 0.8), P(-0.38, 0.86));                                         // down tube, top tube
      S(P(-0.52, 0.34), P(-0.38, 0.98), 0.024);                                                                // fork and head tube
      c.box(tyre, X(0.9), 0.9, 0.24, 0.12, 0.04, 0.26, 0, F.ALL);                                             // saddle
      kit._strut(steel, [X(1.0) - 0.24, 1.0, -0.4], [X(1.0) + 0.24, 1.0, -0.4], 0.022, 0.022, false);            // handlebar
    });
  });
  kit.collider({ size: [0.3, 0.95, 1.7], pos: [pos[0], pos[1], pos[2]], rotY });
}

/** A storm lantern that burns through the blackout: small body, amber glass, its own light. */
export function lantern(kit, pos, o = {}) {
  const c = kit.core, F = kit.F, dark = kit.mat({ name: 'metal_painted', color: '#2a2622', roughness: 0.6 });
  kit.at({ pos }, () => {
    c.flags({ shadow: false }, () => {
      c.box(dark, 0, 0.02, 0, 0.13, 0.04, 0.13, 0, F.ALL); c.box(dark, 0, 0.25, 0, 0.11, 0.03, 0.11, 0, F.ALL);
      kit._strut(dark, [-0.06, 0.27, 0], [0, 0.36, 0], 0.012, 0.012, false); kit._strut(dark, [0.06, 0.27, 0], [0, 0.36, 0], 0.012, 0.012, false);
      const em = c.own.emissive('always'); c.colorRGB(1, 0.62, 0.24); c.box(em, 0, 0.14, 0, 0.085, 0.19, 0.085, 0, F.SIDES); c.color(null);
    });
  });
  kit.light({ kind: 'fire', pos: [pos[0], pos[1] + 0.2, pos[2]], always: true, fixture: false, color: 0xffa040, intensity: o.intensity ?? 12, range: o.range ?? 7, pool: o.pool ?? 2.2, glow: 0.5, flicker: 'fire' });
}

function okafor(kit) {
  const [x0, z0, x1, z1] = OKAFOR, H = OKAFOR_H, top = L + H, zp = -16;      // zp: the partition between shop floor and back room
  const brick = 'brick_red', inner = 'plaster_worn';
  kit.zone('oldtown.okafor', OKAFOR, { ambience: 'interior', label: 'Okafor Salvage & Supply', y1: top, labelKind: 'shop' });

  // back room: Tess's workshop, and the safehouse cot
  kit.room({ rect: [x0, z0, x1, zp], height: H, wall: { out: brick, in: inner }, floor: 'concrete_floor', ceil: 'plaster',
    doors: [{ side: 's', at: 9.5, width: 1.3, height: 2.2, type: 'open' }, { side: 'w', at: 2, id: 'oldtown.okafor_side' }],
    light: { pos: [-50.5, top - 0.28, -18] } });
  // shop floor: side walls by hand, storefront on the court
  kit.wall({ from: [x0 + 0.125, z1], to: [x0 + 0.125, zp], y0: L, height: H, thick: 0.25, mat: brick, matBack: inner,
    openings: [{ at: 3.2, width: 1.6, height: 1.3, sill: 1.0, type: 'window' }] });
  kit.wall({ from: [x1 - 0.125, zp], to: [x1 - 0.125, z1], y0: L, height: H, thick: 0.25, mat: brick, matBack: inner });
  kit.storefront({ from: [x1, z1 - 0.1], to: [x0, z1 - 0.1], y0: L, height: H, name: 'OKAFOR SALVAGE & SUPPLY', awning: AWN.ochre, door: { at: 7, id: 'oldtown.okafor_front' } });
  kit.slab({ rect: [x0, zp, x1, z1], y: L, thick: 0.15, mat: 'wood_planks' });
  kit.slab({ rect: [x0 + 0.25, zp, x1 - 0.25, z1 - 0.1], y: top - 0.05, thick: 0.2, mat: 'plaster', faces: kit.F.NY });
  kit.light({ kind: 'interior', pos: [-54.2, top - 0.28, -13] }); kit.light({ kind: 'interior', pos: [-47.4, top - 0.28, -13] });
  // one storey of flat above, and the sign on the roof that the whole court can see
  kit.building({ rect: OKAFOR, y0: top, storeys: 1, facade: 'facade_brick_old', ground: { height: 3.2 }, sides: { n: false, e: false }, seed: 'ot.okafor', lit: 0.7 });
  const ry = top + 3.2 + 0.9;
  for (const x of [-54.4, -51, -47.6]) kit._strut(kit.mat({ name: 'metal_painted', color: '#23272b', roughness: 0.6 }), [x, ry, z1 - 0.3], [x, ry + 1.75, z1 - 0.3], 0.07, 0.07, false);
  for (const x of [-54.4, -47.6]) kit._strut(kit.mat({ name: 'metal_painted', color: '#23272b', roughness: 0.6 }), [x, ry, z1 - 1.5], [x, ry + 1.3, z1 - 0.34], 0.05, 0.05, false);
  kit.sign({ text: 'OKAFOR', style: 'neon', pos: [-51, ry + 1.05, z1 - 0.22], facing: 's', height: 1.3, width: 7.4, color: '#ffb347' });
  kit.sign({ text: 'SALVAGE & SUPPLY', style: 'neon', pos: [-51, ry + 0.2, z1 - 0.22], facing: 's', height: 0.42, width: 6.2, color: '#6fe0d0' });

  // ---- shop floor ---------------------------------------------------------------------------------------
  kit.shop({ id: 'tess', pos: [-50.5, L, -14.1], facing: 's', prompt: 'Trade with Tess' });
  lantern(kit, [-51.15, L + 1.03, -14.1]);
  kit.sign({ text: 'FAIR PRICES\nNO HAGGLING BEFORE COFFEE', style: 'info', pos: [-52.6, L + 2.45, zp + 0.14], facing: 's', height: 0.6, width: 2.9 });
  kit.sign({ text: 'IF IT RAN ONCE\nIT CAN RUN AGAIN', style: 'stencil', pos: [-55.6, L + 2.5, zp + 0.14], facing: 's', height: 0.56, width: 2.4, color: '#d9c8a0' });
  kit.prop('shelves_steel_01', { pos: [-57.3, L, -15.1], rotY: -90 }); kit.prop('rack_metal_01', { pos: [-57.25, L, -11.2], rotY: -90 });
  kit.prop('shelves_steel_02', { pos: [-45.0, L, -12.9], rotY: 90 });
  kit.prop('tool_chest_01', { pos: [-45.2, L, -15.3], rotY: 90 }); kit.prop('cable_spool_01', { pos: [-56.2, L, -12.9], rotY: 30 });
  kit.prop('table_wood_01', { pos: [-54.2, L, -12.2], rotY: 4 }); kit.prop('toolbox_01', { pos: [-54.45, L + 0.8, -12.2], rotY: 20 }); kit.prop('jerrycan_01', { pos: [-53.2, L, -12.7], rotY: 70 });
  kit.prop('barrel_02', { pos: [-46.2, L, -10.9] }); kit.prop('crate_plastic_01', { pos: [-47.1, L, -10.8], rotY: 12 }); kit.prop('crate_plastic_01', { pos: [-47.1, L + 0.254, -10.82], rotY: -8 });
  kit.prop('fire_extinguisher_01', { pos: [-49.3, L, -15.75], rotY: 180 });
  kit.decal('stain', { pos: [-52.5, L + 0.005, -12.4], size: 2.4, opacity: 0.5 });

  // ---- back room ------------------------------------------------------------------------------------------
  kit.prop('sofa_01', { pos: [-45.6, L, -19.2], rotY: 0 }); kit.prop('locker_01', { pos: [-47.5, L, -19.45], rotY: 0 }); kit.prop('locker_01', { pos: [-48.42, L, -19.45], rotY: 0 });
  kit.prop('desk_metal_01', { pos: [-53.4, L, -19.2], rotY: 0 }); kit.prop('laptop_01', { pos: [-53.7, L + 0.79, -19.25], rotY: 0 }); kit.prop('stool_metal_01', { pos: [-53.3, L, -18.3] });
  kit.prop('generator_portable_01', { pos: [-56.7, L, -19.2], rotY: 90 }); kit.prop('jerrycan_01', { pos: [-56.0, L, -19.5], rotY: 20 });
  kit.prop('medical_box_01', { pos: [-51.2, L + 0.79, -19.3] === null ? [0, 0, 0] : [-52.5, L + 0.79, -19.35], rotY: 10 });
  kit.sign({ text: 'THE BREAKWATER\nWHO NEEDS WHAT · WHO HAS WHAT', style: 'info', pos: [-50.6, L + 2.2, z0 + 0.27], facing: 's', height: 0.9, width: 3.4 });
  lantern(kit, [-52.6, L + 0.79, -19.1], { intensity: 9, range: 6 });
  kit.anchor('safehouse', [-50.6, L, -12.3], 'n');
  kit.anchor('oldtown.okafor_door', [-51, L, -9.0], 'n');
}

function pell(kit) {
  const [x0, z0, x1, z1] = PELL, H = PELL_H, top = L + H;
  kit.zone('oldtown.pell', PELL, { ambience: 'interior', label: "Pell's Cycles", y1: top, labelKind: 'shop' });
  kit.room({ rect: PELL, height: H, wall: { out: 'brick_dark', in: 'plaster_worn' }, floor: 'concrete_floor', ceil: 'plaster', light: { pos: [-48, top - 0.28, 13.5] },
    doors: [{ side: 'w', at: 3.5, width: 2.6, height: 2.5, id: 'm1.side_door', type: 'rollup' }, { side: 'n', at: 6.3, id: 'oldtown.pell_court' }],
    windows: [{ side: 'n', at: 2.7, width: 2.2, height: 1.4, sill: 0.95 }] });
  kit.building({ rect: PELL, y0: top, storeys: 2, facade: 'facade_brick_old', ground: { height: 3.2 }, sides: { e: false, s: false }, seed: 'ot.pell' });
  kit.sign({ text: "PELL'S CYCLES", style: 'shop', pos: [x0 - 0.03, L + 3.0, 13.5], facing: 'w', height: 0.42, width: 3.0 });
  kit.sign({ text: "PELL'S CYCLES · REPAIRS WHILE YOU WAIT", style: 'shop', pos: [-49.2, L + 2.85, z0 - 0.03], facing: 'n', height: 0.3, width: 4.6 });
  // workshop
  kit.prop('table_wood_01', { pos: [-45.0, L, 15.6], rotY: 90 }); kit.prop('toolbox_01', { pos: [-45.0, L + 0.8, 15.9], rotY: 80 });
  kit.prop('tool_cart_01', { pos: [-46.6, L, 16.2], rotY: 180 }); kit.prop('rack_metal_01', { pos: [-44.75, L, 11.6], rotY: 90 });
  kit.prop('tyre_01', { pos: [-51.2, L, 16.3], rotY: 20 }); kit.prop('tyre_01', { pos: [-51.2, L + 0.17, 16.34], rotY: 50 }); kit.prop('tyre_01', { pos: [-50.3, L, 16.5], rotY: 80 });
  bike(kit, [-48.9, L + 0.45, 15.2], 96, '#2f6d8a');           // on the repair stand
  kit._strut(kit.mat({ name: 'steel_brushed' }), [-48.9, L, 15.2], [-48.9, L + 1.25, 15.2], 0.05, 0.05, false);
  bike(kit, [-49.6, L, 10.9], 92, '#c0a030', -9);
  kit.sign({ text: 'TUBES\nCHAINS\nBRAKES', style: 'info', pos: [x1 - 0.27, L + 2.1, 14.1], facing: 'w', height: 0.9, width: 1.3 });
  kit.decal('oil', { pos: [-48.6, L + 0.005, 14.6], size: 1.8 });
  kit.anchor('m1.pell', [-48.3, L, 13.4], 'w');
}

function tower(kit) {
  const [x0, z0, x1, z1] = TOWER, t = 0.25, h = t / 2, HT = 13.0, brick = 'brick_red', inner = 'plaster_worn';
  const levels = [0, 3.9, 7.1, 10.3];                           // court, first, second, roof
  kit.zone('oldtown.stairs', TOWER, { ambience: 'interior', label: '12 Lantern Court', y1: L + HT, mapLabel: false });
  kit.slab({ rect: TOWER, y: L, thick: 0.15, mat: 'tiles_floor' });
  kit.slab({ rect: TOWER, y: L + HT + 0.2, thick: 0.25, mat: 'roof_tar' });
  // walls: north and east plain, south with the street door and a window per landing, west with the roof door
  kit.wall({ from: [x0, z0 + h], to: [x1, z0 + h], y0: L, height: HT, thick: t, mat: brick, matBack: inner });
  kit.wall({ from: [x1 - h, z0 + t], to: [x1 - h, z1 - t], y0: L, height: HT, thick: t, mat: brick, matBack: inner });
  kit.wall({ from: [x1, z1 - h], to: [x0, z1 - h], y0: L, height: 3.9, thick: t, mat: brick, matBack: inner, openings: [{ at: 1.6, width: 0.9, height: 2.1, type: 'door' }] });
  for (const y of [3.9, 7.1, 10.3]) kit.wall({ from: [x1, z1 - h], to: [x0, z1 - h], y0: L + y, height: y === 10.3 ? HT - 10.3 : 3.2, thick: t, mat: brick, matBack: inner, openings: [{ at: 1.6, width: 1.1, height: 1.3, sill: 0.95, type: 'window' }] });
  kit.wall({ from: [x0 + h, z1 - t], to: [x0 + h, z0 + t], y0: L, height: 10.3, thick: t, mat: brick, matBack: inner });
  kit.wall({ from: [x0 + h, z1 - t], to: [x0 + h, z0 + t], y0: L + 10.3, height: HT - 10.3, thick: t, mat: brick, matBack: inner, openings: [{ at: 0.75, width: 0.9, height: 2.1, type: 'door' }] });
  kit.door({ id: 'oldtown.stairs_court', pos: [x1 - 1.6, L, z1 - h], facing: 's', look: 'wood' });
  kit.door({ id: 'oldtown.stairs_roof', pos: [x0 + h, L + 10.3, z1 - t - 0.75], facing: 'w' });
  // flights: east lane climbs north, west lane climbs back south, two flights a storey
  const xe = x1 - t - 0.65, xw = x0 + t + 0.65, zs = z1 - t - 1.5;       // lane centres; where the south landings end
  for (let i = 0; i < 3; i++) {
    const y = levels[i], rise = (levels[i + 1] - y) / 2, steps = Math.round(rise / 0.178), zn = zs - steps * 0.28;
    kit.stairs({ from: [xe, L + y, zs], dir: 'n', width: 1.2, height: rise, steps, open: true, railing: 'left' });
    kit.slab({ rect: [x0 + t, z0 + t, x1 - t, zn], y: L + y + rise, thick: 0.12, mat: 'concrete' });                 // north (half) landing
    kit.stairs({ from: [xw, L + y + rise, zn], dir: 's', width: 1.2, height: rise, steps, open: true, railing: 'left' });
    kit.slab({ rect: [x0 + t, zs, x1 - t, z1 - t], y: L + levels[i + 1], thick: 0.12, mat: 'concrete' });             // south landing
    kit.light({ kind: 'wall', pos: [x1 - t - 0.04, L + levels[i + 1] + 2.25, z1 - t - 0.75], facing: 'w' });
    kit.railing({ path: [[xe + 0.6 - 1.25, L + levels[i + 1], zs + 0.02], [x1 - t, L + levels[i + 1], zs + 0.02]], height: 1.0 });   // guard at the head of the east lane
  }
  kit.light({ kind: 'emergency', pos: [x1 - t - 0.06, L + 2.5, z1 - t - 0.5], facing: 'w', intensity: 6 });
  kit.light({ kind: 'emergency', pos: [x1 - t - 0.06, L + 10.3 + 2.3, z0 + t + 1.2], facing: 'w', intensity: 6 });
  kit.sign({ text: '12 LANTERN COURT\nFLATS 1 TO 6', style: 'plate', pos: [x1 - 0.65, L + 1.7, z1 + 0.02], facing: 's', height: 0.34, width: 0.95 });
  kit.sign({ text: 'ROOF', style: 'info', pos: [x0 + t + 0.02, L + 10.3 + 2.3, z1 - t - 0.75], facing: 'e', height: 0.2, width: 0.6 });
  kit.sign({ text: 'NO BIKES ON THE STAIRS\nTHIS MEANS YOU, DANNY', style: 'info', pos: [x0 + t + 0.02, L + 1.6, z1 - t - 0.9], facing: 'e', height: 0.36, width: 1.1 });
  // the nook under the stairs: a field cache somebody tucked out of sight (math lock)
  kit.cache({ id: 'oldtown.stairs', pos: [xw, L, zs - 1.5], facing: 's', title: 'Under the stairs', loot: [{ kind: 'credits', amount: 60 }, { kind: 'medkit', amount: 1 }, { kind: 'core', amount: 1 }] });
  kit.prop('cardboard_box_01', { pos: [xw - 0.2, L, zs - 2.4], rotY: 30 });
  kit.anchor('oldtown.stairs', [x1 - 1.6, L, z1 + 1.2], 'n'); kit.anchor('oldtown.roof_door', [x0 - 1.4, ROOF3, z1 - t - 0.75], 'w');
}

export function buildInteriors(kit) { okafor(kit); pell(kit); tower(kit); }
