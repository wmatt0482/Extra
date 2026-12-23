// Kit gallery (stream KIT dev helper). Loaded by district.js only with ?kitgallery=1.
// A yard east of the district (x 190..340, z -70..70) with one of everything the kit can build, for visual QA:
//   play.html?dev=1&fly=1&vlock=1&kitgallery=1&power=all     then G.cam(200, 12, 20, -90, -20)
// exampleShop() is the worked example from docs/KIT.md, kept here so it is exercised on every gallery run.

/** The worked example of docs/KIT.md: a two-room corner shop with a storefront, an alley, a fire escape and a locked door. */
export function exampleShop(kit, G) {
  const L = kit.LOT, H = 3.8;                                   // lot level, shop storey height
  kit.ground({ rect: [0, 0, 16, 14], mat: 'concrete' });        // the lot: shop 11 m wide, alley 5 m wide on the east
  kit.zone('example.shop', [0, 2, 11, 14], { ambience: 'interior', label: "Dalva's Repairs", y1: L + H });

  // stock room at the back: walls, floor, ceiling, lamp, a door to the shop and a locked door to the alley
  kit.room({ rect: [0, 2, 11, 7], height: H, wall: { out: 'brick_red', in: 'concrete_block' }, floor: 'concrete_floor', light: true,
    doors: [{ side: 's', at: 8, id: 'ex.stock' }, { side: 'e', at: 2.5, id: 'ex.back', locked: true }] });
  // shop floor at the front: side walls by hand (outside on the left of from -> to), storefront on the street side
  kit.wall({ from: [0.125, 14], to: [0.125, 7], y0: L, height: H, thick: 0.25, mat: 'brick_red', matBack: 'plaster',
    openings: [{ at: 3.5, width: 1.6, height: 1.3, sill: 0.9, type: 'window' }] });
  kit.wall({ from: [10.875, 7], to: [10.875, 14], y0: L, height: H, thick: 0.25, mat: 'brick_red', matBack: 'plaster' });
  kit.storefront({ from: [11, 13.9], to: [0, 13.9], y0: L, height: H, name: "DALVA'S REPAIRS", awning: '#2f5d50', door: { at: 5.5, id: 'ex.front' } });
  kit.slab({ rect: [0, 7, 11, 14], y: L, thick: 0.15, mat: 'tiles_floor' });
  kit.slab({ rect: [0.25, 7, 10.75, 13.9], y: L + H - 0.05, thick: 0.2, mat: 'ceiling_tiles', faces: kit.F.NY });
  kit.light({ kind: 'interior', pos: [5.5, L + H - 0.28, 10.5] });
  // two storeys of flats above: a solid shell whose windows light with the zone
  kit.building({ rect: [0, 2, 11, 14], y0: L + H, storeys: 2, facade: 'facade_brick_old', ground: { height: 3.2 }, seed: 'example' });

  // inside: counter with a till, a terminal that opens the back door, a supply cache and a data log
  kit.shop({ id: 'example', pos: [3, L, 9.5], facing: 's' });
  kit.terminal({ id: 'ex.shop', pos: [10.72, L + 1.4, 11], facing: 'w', mount: 'wall', label: 'BACK DOOR', puzzle: { type: 'keypad' } });
  kit.cache({ id: 'ex.cache', pos: [2, L, 3], facing: 's', loot: [{ kind: 'cell', amount: 20 }, { kind: 'credits', amount: 15 }] });
  kit.log({ id: 'ex.note', pos: [3.4, L + 1.04, 9.5], title: 'Closing early', text: 'The lights went at six. Taking the van to Pier 9.' });
  kit.prop('crate', { pos: [8.5, L, 3.2], rotY: 12 }); kit.prop('cardboard_box', { pos: [9.6, L, 3.4] });
  G.bus.on('terminal:solved', ({ id }) => { if (id === 'ex.shop') G.world.door('ex.back')?.unlock(); });

  // the alley: fence at the far end, fire escape up to the roof, lamp over the back door, bins, wear
  kit.fence({ type: 'chainlink', path: [[11, 2], [16, 2]], height: 2.4 });
  kit.fireEscape({ pos: [11, L, 10], facing: 'e', storeys: 2, first: H, roof: true });
  kit.light({ kind: 'wall', pos: [11.06, L + 2.5, 4.5], facing: 'e' });
  kit.sign({ text: 'DELIVERIES', pos: [11.02, L + 2.15, 4.5], facing: 'e', style: 'plate', height: 0.18 });
  kit.prop('dumpster', { pos: [14.6, L, 6], rotY: 90 }); kit.prop('trash_bag', { pos: [13.6, L, 7.6] }); kit.prop('pallet', { pos: [14.5, L, 11], rotY: 20 });
  kit.puddle({ pos: [13, L, 9], size: [2.4, 1.5] }); kit.decal('stain', { pos: [12.5, L, 5], size: 2.2 }); kit.decal('leak', { pos: [11.02, L + 2.2, 7.5], normal: [1, 0, 0], size: [1.2, 3] });
  kit.emitter({ kind: 'steam', pos: [15.4, L + 0.1, 3] });
  kit.anchor('example.door', [5.5, L, 15.5], 0); kit.spawn('example.alley', 'drone', [13.5, L, 4], { yawDeg: 180 }); kit.cover([14.6, L, 7.4]);
}

export default {
  id: 'kit-gallery',
  bounds: [190, -70, 340, 70],
  build(kit, G) {
    const L = kit.LOT, OX = 190, OZ = -70;
    kit.push({ pos: [OX, 0, OZ] });
    kit.ground({ rect: [0, 0, 150, 140], mat: 'concrete', holes: [[0, 64, 60, 78.5], [0, 116.5, 60, 140], [66, 116, 110, 140]] });
    kit.zone('gallery', [0, 0, 150, 140], { label: 'Kit gallery' });
    kit.anchor('gallery.view', [10, 12, 90], -90, { pitchDeg: -20 });
    const label = (text, x, z) => kit.sign({ text, pos: [x, L + 0.01, z], facing: 0, flat: true, style: 'stencil', height: 0.6 });

    // ---- row 1 (z 6..22): solids -----------------------------------------------------------------------
    label('SOLIDS', 6, 4);
    kit.box({ size: [2, 1.5, 2], pos: [5, L, 10], mat: 'brick_red' }); kit.box({ size: [1.2, 1.2, 1.2], pos: [5, L + 1.5, 10], rotY: 30, mat: { name: 'metal_painted', color: '#356a8a' } });
    kit.slab({ rect: [9, 7, 15, 13], y: L + 2.6, thick: 0.25, mat: 'concrete', holes: [[11, 9, 13, 11]] }); for (const [x, z] of [[9.2, 7.2], [14.8, 7.2], [9.2, 12.8], [14.8, 12.8]]) kit.column({ pos: [x, L, z], height: 2.35, size: 0.3 });
    kit.wall({ from: [18, 12], to: [28, 12], y0: L, height: 3.2, mat: 'brick_dark', matBack: 'plaster', openings: [{ at: 2, width: 0.9, height: 2.1, type: 'door' }, { at: 5, width: 1.4, height: 1.3, sill: 0.9, type: 'window' }, { at: 8.2, width: 1.6, height: 2.4, type: 'open' }] });
    kit.room({ rect: [31, 7, 38, 13], wall: { out: 'concrete_block', in: 'drywall' }, floor: 'carpet', light: true, doors: [{ side: 's', at: 2, id: 'gal.room' }], windows: [{ side: 's', at: 5 }, { side: 'e', at: 3 }, { side: 'n', at: 3.5, width: 2 }] });
    kit.stairs({ from: [43, L, 13], dir: 'n', width: 1.4, steps: 12, mat: 'concrete' }); kit.stairs({ from: [47, L, 13], dir: 'n', width: 1.0, height: 3.2, open: true });
    kit.ramp({ from: [51, L, 13], to: [51, L + 1.5, 7], width: 2, mat: 'concrete', solid: true });
    kit.railing({ path: [[55, L, 13], [55, L, 8], [58, L, 8]] }); kit.railing({ path: [[59, L, 13], [59, L, 8], [62, L, 8]], style: 'bars' }); kit.railing({ path: [[63, L, 13], [63, L, 8], [66, L, 8]], style: 'panel' });
    ['chainlink', 'bars', 'jersey', 'plank', 'hoarding'].forEach((type, i) => kit.fence({ type, path: [[70 + i * 7, 12], [76 + i * 7, 12]], gaps: i === 0 ? [[2, 3.2]] : [], stripe: true, barbed: true }));
    kit.box({ size: [3, 5, 0.3], pos: [108, L, 9], mat: 'concrete_panel' }); kit.ladder({ pos: [108, L, 9.15], height: 5, facing: 's', cage: true });
    kit.pipe({ path: [[112, L + 0.4, 13], [112, L + 0.4, 8], [112, L + 2.5, 8], [117, L + 2.5, 8]], radius: 0.15, mat: 'metal_rust' }); kit.pipe({ path: [[113, L + 0.2, 13], [118, L + 0.2, 13]], radius: 0.06, mat: 'copper' });
    kit.cylinder({ pos: [122, L, 10], radius: 1.6, height: 4, mat: 'metal_painted' }); kit.cylinder({ pos: [127, L + 1.2, 10], radius: 1.1, height: 4, axis: 'z', mat: 'metal_rust' });
    ['flat', 'gable', 'shed', 'sawtooth'].forEach((type, i) => { const x = 4 + i * 9; kit.room({ rect: [x, 17, x + 7, 22], wall: 'corrugated_steel', ceil: false, open: ['s'] }); kit.roof({ rect: [x, 17, x + 7, 22], y: L + 3.2, type, height: 1.4, parapet: type === 'flat', mat: type === 'flat' ? 'roof_gravel' : 'corrugated_rust' }); });
    kit.catwalk({ path: [[42, L + 3, 20], [52, L + 3, 20], [52, L + 3, 16]], width: 1.2, supports: true }); kit.stairs({ from: [42, L, 23.6], dir: 'n', width: 1.0, height: 3, open: true });
    kit.column({ pos: [57, L, 19], height: 4, size: [0.5, 0.5], capital: true, base: true }); kit.column({ pos: [60, L, 19], height: 4, size: 0.5, round: true }); kit.beam({ from: [57, L + 4.2, 19], to: [66, L + 4.2, 19], size: [0.25, 0.4], profile: 'I' }); kit.column({ pos: [66, L, 19], height: 4, size: 0.4 });
    kit.parapet({ rect: [70, 16, 78, 22], y: L, height: 0.9, mat: 'brick_red' });

    // ---- row 2 (z 30..62): buildings -----------------------------------------------------------------------
    label('BUILDINGS', 6, 28);
    kit.building({ rect: [4, 32, 22, 46], storeys: 4, facade: 'facade_brick_apartments', ground: { storefronts: [{ side: 's', at: 5, width: 7, name: 'LANTERN NOODLE', awning: '#7a2a22', neon: true }, { side: 's', at: 13.5, width: 6, name: 'KESSLER PHARMACY' }], doors: [{ side: 'e', at: 7 }] } });
    kit.fireEscape({ pos: [4, L, 39], facing: 'w', storeys: 3, first: 3.9, roof: true });
    kit.building({ rect: [26, 32, 44, 46], height: 26, facade: 'facade_office_glass', ground: { doors: [{ side: 's', at: 9, width: 2 }] } });
    kit.building({ rect: [48, 34, 62, 46], storeys: 3, facade: 'facade_brick_old', sides: { n: 'blank' }, ground: { storefronts: [{ side: 's', name: 'PAWN & LOAN' }] } });
    kit.building({ rect: [66, 34, 80, 46], storeys: 5, facade: 'facade_office_concrete' }); kit.building({ rect: [84, 34, 98, 46], storeys: 2, facade: 'facade_industrial' }); kit.building({ rect: [102, 34, 114, 46], storeys: 3, facade: 'facade_stucco', ground: { doors: [{ side: 's', at: 6 }] } });
    kit.shed({ rect: [118, 30, 146, 48], height: 7, doors: [{ side: 's', at: 8, width: 5, id: 'gal.shed', type: 'rollup' }, { side: 'w', at: 9, width: 3, height: 3 }] });
    kit.backdrop({ rect: [10, 150, 40, 175], height: 60, beacon: true }); kit.backdrop({ rect: [50, 155, 70, 175], height: 38, variant: 1 }); kit.backdrop({ rect: [85, 150, 120, 180], height: 85, variant: 2, beacon: true });
    kit.push({ pos: [4, 0, 50] }); exampleShop(kit, G); kit.pop();
    kit.road({ rect: [0, 64, 60, 75] }); kit.sidewalk({ rect: [0, 75, 60, 78.5], kerbs: 'n' });

    // ---- row 3 (z 66..92): detail -----------------------------------------------------------------------
    label('PROPS, DECALS, SIGNS, LIGHTS', 66, 62);
    kit.standIns.forEach((name, i) => { kit.prop(name, { pos: [66 + (i % 14) * 5.5, L, 66 + Math.floor(i / 14) * 6], standIn: true }); kit.prop(name, { pos: [66 + (i % 14) * 5.5, L, 69 + Math.floor(i / 14) * 6] }); });
    kit.scatter(['barrel', 'crate', 'trash_bag', 'cardboard_box', 'cone'], { area: [66, 78, 90, 84], count: 16, seed: 7, y: L });
    ['crack', 'stain', 'leak', 'oil', 'manhole', 'tiremarks', 'damage', 'grime', 'leaves', 'scorch'].forEach((t, i) => kit.decal(t, { pos: [94 + i * 3, L, 80], size: 2.4 }));
    kit.puddle({ pos: [96, L, 84], size: [4, 2.5] }); kit.puddle({ pos: [103, L, 84], size: [3, 3] }); kit.puddle({ pos: [109, L, 84], size: [5, 2] });
    kit.wall({ from: [66, 88], to: [146, 88], y0: L, height: 4, mat: 'concrete_panel' });
    ['street', 'shop', 'neon', 'warning', 'danger', 'info', 'plate', 'stencil', 'led', 'billboard', 'castellan'].forEach((style, i) => kit.sign({ text: style === 'street' ? 'MARROW ST' : style.toUpperCase() + '\nSIGN', pos: [70 + i * 5.5, L + 2.4, 87.8], facing: 'n', style, height: 0.9, width: 4 }));
    Object.keys(kit.LIGHT_KINDS).forEach((kind, i) => kit.light({ kind, pos: [70 + i * 6, L + (kind === 'street' || kind === 'flood' ? 6 : 3), 93], facing: 'n', dir: [0, -1, 0.3] }));
    Object.keys(kit.EMITTER_KINDS).forEach((kind, i) => kit.emitter({ kind, pos: [70 + i * 6, L + (kind === 'drip' ? 3 : 0.2), 97] }));
    kit.barrelFire({ pos: [110, L, 97] });
    kit.streetLamp({ pos: [118, L, 95], rotY: 0 }); kit.streetLamp({ pos: [124, L, 95], style: 'post' }); kit.streetLamp({ pos: [130, L, 95], style: 'double', rotY: 90 }); kit.streetLamp({ pos: [136, L, 95], always: true, flicker: 'flicker' });
    ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'truck', 'bus'].forEach((kind, i) => kit.vehicle(kind, { pos: [4 + i * 8, 0, 69.5], rotY: i % 2 ? 180 : 0, lights: i === 0 ? 'hazard' : i === 2 ? 'on' : 'off' }));

    // ---- row 4 (z 104..120): gameplay ----------------------------------------------------------------------
    label('GAMEPLAY', 6, 102);
    kit.wall({ from: [4, 110], to: [40, 110], y0: L, height: 5, mat: 'concrete_block', openings: [{ at: 3, width: 0.9, height: 2.1, type: 'door' }, { at: 8, width: 0.9, height: 2.1, type: 'door' }, { at: 13, width: 1.8, height: 2.2, type: 'door' }, { at: 20, width: 3.2, height: 3, type: 'open' }, { at: 29, width: 1.2, height: 2.3, type: 'door' }] });
    kit.door({ id: 'gal.swing', pos: [7, L, 110] }); kit.door({ id: 'gal.locked', pos: [12, L, 110], locked: true, look: 'wood' }); kit.door({ id: 'gal.slide', pos: [17, L, 110], type: 'slide', width: 1.8, height: 2.2, zone: 'streets' });
    kit.door({ id: 'gal.rollup', pos: [24, L, 110], type: 'rollup', width: 3.2, height: 3 }); kit.door({ id: 'gal.glass', pos: [33, L, 110], width: 1.2, height: 2.3, look: 'glass', auto: true });
    kit.door({ id: 'gal.gate', pos: [46, L, 110], type: 'gate', width: 5 }); kit.fence({ type: 'chainlink', path: [[40, 110], [43.4, 110]] });
    kit.terminal({ id: 'gal.term', pos: [54, L, 108], facing: 'n', label: 'GALLERY', puzzle: { type: 'keypad' } }); kit.terminal({ id: 'gal.wall', pos: [38, L + 1.4, 109.84], facing: 'n', mount: 'wall', label: 'RELAY' });
    kit.cache({ id: 'gal.cache', pos: [58, L, 108], facing: 'n' }); kit.cache({ id: 'gal.free', pos: [60.5, L, 108], facing: 'n', lock: null }); kit.log({ id: 'gal.log', pos: [63, L, 108], title: 'Gallery note', text: 'Everything here is a test.' }); kit.shop({ id: 'gallery', pos: [67, L, 108], facing: 'n' });
    ['crate', 'barrel', 'cardboard', 'glass'].forEach((k, i) => kit.breakable(k, { pos: [72 + i * 2, L, 108], loot: [{ kind: 'cell', amount: 5 }] }));
    kit.pickup('cell', { pos: [82, L + 0.4, 108], amount: 10 }); kit.pickup('medkit', { pos: [84, L + 0.4, 108] }); kit.civilian({ id: 'gal.civ', pos: [86, L, 108], yawDeg: 0, pose: 'sit' });
    kit.trigger({ id: 'gal.trigger', box: [88, 0, 104, 92, 3, 110] }); kit.spawn('gallery', 'drone', [90, L, 107], { yawDeg: 90, patrol: ['gallery.view'] }); kit.cover([92, L, 107]);

    // ---- row 5 (z 118..140): street pieces --------------------------------------------------------------------
    label('STREET', 6, 116);
    kit.road({ rect: [0, 120, 60, 131] }); kit.road({ rect: [24, 131, 35, 140] });
    kit.sidewalk({ outer: [0, 131, 24, 140], inner: [0, 134.5, 20.5, 140], sides: 'ne' }); kit.sidewalk({ outer: [35, 131, 60, 140], inner: [38.5, 134.5, 60, 140], sides: 'nw' }); kit.sidewalk({ rect: [0, 116.5, 60, 120], kerbs: 's' });
    kit.roadLine({ from: [0, 125.5], to: [60, 125.5], color: 'yellow', double: true }); kit.roadLine({ from: [0, 122.2], to: [60, 122.2], dash: [3, 4] }); kit.crosswalk({ from: [24, 133], to: [35, 133] }); kit.roadBox({ rect: [40, 128.8, 46, 131], sides: 'nwe' });
    kit.drain({ pos: [12, 0, 131], facing: 'n' }); kit.manhole({ pos: [18, 0, 125] });
    kit.trafficSignal({ pos: [23, L, 132.5], rotY: 'w', arm: 7, plate: 'KESSLER AV' }); kit.trafficSignal({ pos: [36, L, 119], rotY: 'e', arm: 7, group: 'b' });
    const p1 = kit.utilityPole({ pos: [4, L, 118], rotY: 90, lamp: 'left', transformer: true }), p2 = kit.utilityPole({ pos: [30, L, 118], rotY: 90 }), p3 = kit.utilityPole({ pos: [56, L, 118], rotY: 90, lamp: 'left' }); kit.wires(p1, p2); kit.wires(p2, p3);
    kit.busStop({ pos: [46, L, 118.4], facing: 's', name: 'HARBOR ST\n7 QUAY LOOP' });
    kit.water({ rect: [70, 118, 110, 140], y: L - 1.5 }); kit.slab({ rect: [66, 116, 70, 140], y: L, thick: 3, mat: 'concrete_dirty' });
    kit.pop();
  },
};
