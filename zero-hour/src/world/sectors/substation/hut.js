// ZERO HOUR - Breakwater Substation: the control hut (designer SUBSTATION).
// One finished control room: the mimic board with the master breaker `m4.master`, two operator desks, a row of
// relay cabinets, the battery rack, lockers and a first-aid shelf. Two doors (west to the spine, north towards
// Bay 2), two windows onto the yard, a walkable roof reached by a ladder on the north wall.
// The board is the story prop: its lamps are emissive materials of the power zones, so each bay, the bus and
// every district feeder lights on the board at the moment its zone comes back.

export const HUT = [96, 14, 110, 27];                    // outer footprint [x0, z0, x1, z1]
export const HUT_H = 3.4;

export function buildHut(kit, G, P) {
  const C = kit.core, F = kit.F, L = kit.LOT, M = (s) => kit.mat(s), [x0, z0, x1, z1] = HUT, top = L + HUT_H;
  const { STEEL, DARK, KIOSK, RED, GALV } = P.mats;
  const DESK = M({ name: 'metal_painted', color: '#7f8589', roughness: 0.6 }), CAB = M({ name: 'metal_painted', color: '#8d9588', roughness: 0.6 }), CAB2 = M({ name: 'metal_painted', color: '#73807a', roughness: 0.6 });
  const GRID = M({ name: 'metal_painted', color: '#6f736e', roughness: 0.8 });
  const BOARD = M({ name: 'metal_painted', color: '#26322f', roughness: 0.8 }), LINE = M({ name: 'metal_painted', color: '#4f5c58', roughness: 0.8 }), SCREEN = M('screen'), RUBBER = M({ name: 'rubber', color: '#17181a' });

  kit.zone('substation.hut', HUT, { ambience: 'interior', label: 'Substation Control Hut', y0: L - 0.2, y1: top });
  kit.room({ rect: HUT, height: HUT_H, wall: { out: 'concrete_block', in: 'plaster', thick: 0.25 }, floor: 'tiles_floor', ceil: { name: 'metal_painted', color: '#a6a9a2', roughness: 0.92, metalness: 0 }, plinth: { height: 0.4, mat: 'concrete' },
    doors: [{ side: 'w', at: 4, id: 'sub.hut.w', width: 1.0 }, { side: 'n', at: 9, id: 'sub.hut.n', width: 1.0 }],
    windows: [{ side: 'w', at: 8.6, width: 2.6, height: 1.3, sill: 0.95 }, { side: 'n', at: 4, width: 2.4, height: 1.3, sill: 0.95 }] });
  // blinds half drawn behind both windows: they glow with the room lights, so the hut reads as lit from the yard
  for (let i = 0; i < 6; i++) { P.glow('substation', 0xffd9a0, x0 + 0.262, L + 2.2 - i * 0.085, z0 + 8.6, 0.012, 0.05, 2.5); P.glow('substation', 0xffd9a0, x0 + 4, L + 2.2 - i * 0.085, z0 + 0.262, 2.3, 0.05, 0.012); }
  kit.roof({ rect: HUT, y: top + 0.25, thick: 0.3, mat: 'roof_gravel', parapet: { sides: 'esw', height: 0.6, mat: 'concrete_block' } });
  kit.railing({ path: [[x0 + 0.1, top + 0.25, z0 + 0.1], [x0 + 1.0, top + 0.25, z0 + 0.1]], height: 1.0 });
  kit.railing({ path: [[x0 + 2.2, top + 0.25, z0 + 0.1], [x1 - 0.1, top + 0.25, z0 + 0.1]], height: 1.0 });
  kit.ladder({ pos: [x0 + 1.6, L, z0 - 0.02], height: HUT_H + 0.25, facing: 'n' });
  // roof clutter: cooling unit, antenna, cable riser
  kit.prop('ac_unit', { pos: [x1 - 2.6, top + 0.25, z1 - 2.6], rotY: 90 });
  P.lattice([x1 - 1.4, top + 0.25, z0 + 1.6], 4.2, 0.36, 0.14, { panels: 5, leg: 0.04, brace: 0.025, collide: false });
  kit.light({ kind: 'hazard', pos: [x1 - 1.4, top + 4.55, z0 + 1.6] });
  C.cyl(GALV, [x1 - 1.4, top + 4.45, z0 + 1.6], [x1 - 1.4, top + 5.6, z0 + 1.6], 0.012, 0.012, { segs: 4, caps: 0 });

  // outside: door lamps, plates, a step at each door
  for (const [px, pz, f, nx, nz] of [[x0, z0 + 4, 'w', -1, 0], [x0 + 9, z0, 'n', 0, -1]]) {
    kit.light({ kind: 'wall', pos: [px + nx * 0.06, L + 2.5, pz + nz * 0.06], facing: f, intensity: 22, range: 9 });
    kit.sign({ text: 'CONTROL', pos: [px + nx * 0.02, L + 2.28, pz + nz * 0.02], facing: f, style: 'plate', height: 0.16, width: 0.8 });
    C.box(M('concrete'), px + nx * 0.6, L + 0.02, pz + nz * 0.6, nx ? 1.2 : 1.6, 0.04, nx ? 1.6 : 1.2, 0, F.NOBOTTOM);
  }
  kit.light({ kind: 'emergency', pos: [x0 - 0.12, L + 2.95, z0 + 4] });
  kit.sign({ text: 'BREAKWATER SUBSTATION\nCONTROL HUT', pos: [x0 - 0.02, L + 1.75, z0 + 6.2], facing: 'w', style: 'info', height: 0.5, width: 1.5 });
  kit.sign({ text: 'DANGER\nLIVE EQUIPMENT', pos: [x0 + 6.4, L + 1.75, z0 - 0.02], facing: 'n', style: 'danger', height: 0.5, width: 1.1 });
  kit.decal('leak', { pos: [x0 - 0.02, L + 2.0, z0 + 11], normal: [-1, 0, 0], size: [1.1, 2.8] }); kit.decal('grime', { pos: [x0 + 12, L + 1.2, z0 - 0.02], normal: [0, 0, -1], size: [2.6, 2.2] });

  // ---- mimic board on the east wall, with the master breaker ------------------------------------------------
  const bx = x1 - 0.31, face = bx - 0.06;                        // board centre plane and its front face (looking west)
  C.box(BOARD, bx, L + 1.65, 20.5, 0.12, 2.1, 10.4, 0, F.ALL);
  C.box(STEEL, bx, L + 2.74, 20.5, 0.16, 0.08, 10.5, 0, F.ALL); C.box(STEEL, bx, L + 0.56, 20.5, 0.16, 0.08, 10.5, 0, F.ALL);
  const lamp = (zone, hex, y, z, h, w) => P.glow(zone, hex, face - 0.008, y, z, 0.012, h, w);
  // board lettering is backlit from the bus: dull amber print until the bays hold it, then readable across the room
  const label = (text, y, z, h, w) => kit.sign({ text, pos: [face - 0.004, y, z], facing: 'w', style: 'led', bg: '#0d0f11', color: '#dfe9e2', height: h, width: w, zone: 'substation.bus' });
  const dim = (y, z, h, w) => C.box(LINE, face - 0.003, y, z, 0.006, h + 0.03, w + 0.03, 0, F.NX);
  // incoming feeder and the main bus (lit once the three bays hold the bus)
  dim(L + 2.38, 20.5, 0.05, 8.6); lamp('substation.bus', 0xffc24a, L + 2.38, 20.5, 0.05, 8.6);
  dim(L + 2.52, 16.6, 0.24, 0.05); lamp('substation.bus', 0xffc24a, L + 2.52, 16.6, 0.24, 0.05);
  label('CONDUIT 7 INCOMER', L + 2.55, 17.6, 0.13, 1.5);
  // the three bays hang off the bus
  [['BAY 1', 'substation.bay1', 17.4], ['BAY 2', 'substation.bay2', 18.7], ['BAY 3', 'substation.bay3', 20.0]].forEach(([name, zone, z]) => {
    dim(L + 2.16, z, 0.4, 0.05); lamp(zone, 0x39ff7a, L + 2.16, z, 0.4, 0.05);
    dim(L + 1.86, z, 0.2, 0.2); lamp(zone, 0x39ff7a, L + 1.86, z, 0.2, 0.2);
    label(name, L + 1.62, z, 0.15, 0.62);
  });
  // district feeders: each lamp belongs to that district's power zone
  [['YARD', 'substation', 21.9], ['KESSLER\nPARKING', 'garage', 22.8], ['STREET\nLIGHTING', 'streets', 23.7], ['PIER 9', 'warehouse', 24.6], ['BREAKWATER\nWORKS', 'waterfront', 25.2]].forEach(([name, zone, z], i) => {
    const y = i % 2 ? L + 1.5 : L + 1.86;
    dim((L + 2.36 + y) / 2, z, L + 2.36 - y, 0.05); lamp(zone, 0x39ff7a, (L + 2.36 + y) / 2, z, L + 2.36 - y, 0.05);
    dim(y - 0.08, z, 0.16, 0.16); lamp(zone, 0x39ff7a, y - 0.08, z, 0.16, 0.16);
    label(name, y - 0.33, z, name.includes('\n') ? 0.24 : 0.14, name.includes('\n') ? 0.8 : 0.5);
  });
  dim(L + 2.2, 16.0, 0.3, 0.05); P.glow('always', 0xff3a2a, face - 0.008, L + 1.98, 16.0, 0.012, 0.14, 0.14);
  kit.sign({ text: 'HELIX CONTROL\nWARDEN LOCKOUT', pos: [face - 0.004, L + 1.74, 16.0], facing: 'w', style: 'danger', height: 0.18, width: 0.62 });
  label('BREAKWATER 33 kV   SYSTEM MIMIC', L + 2.57, 22.3, 0.15, 3.0);
  // the master breaker: terminal, lever, striped surround
  C.box(M('hazard_stripes'), face - 0.004, L + 1.0, 20.5, 0.008, 0.1, 2.3, 0, F.NX, 0.4);
  kit.terminal({ id: 'm4.master', pos: [face - 0.12, L + 1.38, 20.5], facing: 'w', mount: 'wall', label: 'MASTER BREAKER', zone: 'substation.bus', puzzle: { type: 'sequence' }, prompt: 'Throw the master breaker' });
  C.box(DARK, face - 0.03, L + 1.38, 21.35, 0.06, 0.62, 0.34, 0, F.ALL); C.box(RED, face - 0.16, L + 1.56, 21.35, 0.22, 0.06, 0.07, 0, F.ALL); C.box(RED, face - 0.28, L + 1.56, 21.35, 0.05, 0.16, 0.22, 0, F.ALL);
  kit.sign({ text: 'OFF', pos: [face - 0.064, L + 1.2, 21.35], facing: 'w', style: 'danger', height: 0.09, width: 0.2 });
  C.box(DARK, face - 0.03, L + 1.38, 19.65, 0.06, 0.62, 0.34, 0, F.ALL);
  for (let i = 0; i < 3; i++) P.glow(['substation.bay1', 'substation.bay2', 'substation.bay3'][i], 0x39ff7a, face - 0.066, L + 1.56 - i * 0.16, 19.65, 0.012, 0.08, 0.2);
  kit.light({ kind: 'screen', pos: [face - 0.8, L + 2.0, 20.5], zone: 'substation.bus', color: 0xffc24a, intensity: 6, range: 6, fixture: false });

  // ---- operator desks facing the board ----------------------------------------------------------------------
  const desk = (cx, cz, lit) => {
    C.box(DESK, cx, L + 0.74, cz, 0.95, 0.05, 2.6, 0, F.ALL);
    for (const dz of [-1.25, 1.25]) C.box(DESK, cx, L + 0.36, cz + dz, 0.9, 0.72, 0.05, 0, F.SIDES);
    C.box(DESK, cx + 0.42, L + 0.4, cz, 0.04, 0.6, 2.5, 0, F.SIDES);
    kit._strut(DESK, [cx + 0.3, L + 0.77, cz], [cx + 0.46, L + 1.22, cz], 2.5, 0.05);                     // sloped console back
    for (const dz of [-0.8, 0, 0.8]) C.box(SCREEN, cx + 0.355, L + 1.0, cz + dz, 0.02, 0.34, 0.6, 0, F.ALL);
    for (const [dz, zone, hex] of lit) P.glow(zone, hex, cx + 0.338, L + 1.0, cz + dz, 0.012, 0.28, 0.5);
    C.box(DARK, cx - 0.05, L + 0.78, cz - 0.4, 0.2, 0.025, 0.46, 0, F.ALL); C.box(DARK, cx - 0.05, L + 0.78, cz + 0.5, 0.2, 0.025, 0.46, 0, F.ALL);
    C.colBox(cx + 0.05, L + 0.62, cz, 1.0, 1.24, 2.6, 0, 'metal');
    // chair
    C.box(RUBBER, cx - 0.85, L + 0.46, cz, 0.46, 0.07, 0.46, 0.3, F.ALL); C.box(RUBBER, cx - 1.06, L + 0.78, cz + 0.07, 0.06, 0.5, 0.44, 0.3, F.ALL);
    C.cyl(DARK, [cx - 0.85, L + 0.05, cz], [cx - 0.85, L + 0.43, cz], 0.03, 0.03, { segs: 6, caps: 0 }); C.cyl(DARK, [cx - 0.85, L, cz], [cx - 0.85, L + 0.05, cz], 0.26, 0.26, { segs: 8 });
  };
  desk(105.2, 18.4, [[-0.8, 'always', 0xffb02e], [0, 'substation', 0x66d9ff], [0.8, 'substation', 0x66d9ff]]);
  desk(105.2, 22.6, [[-0.8, 'substation', 0x66d9ff], [0, 'substation.bus', 0xffb02e], [0.8, 'substation', 0x66d9ff]]);
  kit.log({ id: 'sub.log.shift', pos: [105.0, L + 0.765, 19.55], facing: 100, title: 'Night shift, control hut',
    text: 'Okonkwo, yard operator. All three bays tripped inside one minute and the board says nobody asked them to. I rang Helix. A calm voice told me the district is "operating within plan". The Custodians at the gate would not let me back to my desk. I left the breaker keys in the usual place. Whoever reads this: bays first, then the master. Never the other way round.' });

  // ---- relay cabinets along the south wall, battery rack in the corner -------------------------------------
  for (let i = 0; i < 7; i++) {
    const cx = x0 + 1.05 + i * 0.92, m = i % 2 ? CAB : CAB2;
    C.box(m, cx, L + 1.05, z1 - 0.58, 0.9, 2.1, 0.62, 0, F.NOBOTTOM);
    C.box(SCREEN, cx, L + 1.52, z1 - 0.895, 0.56, 0.44, 0.012, 0, F.NZ); C.box(DARK, cx, L + 0.5, z1 - 0.893, 0.6, 0.5, 0.01, 0, F.NZ);
    for (let k = 0; k < 4; k++) P.glow(k === 0 && i % 3 === 0 ? 'always' : 'substation.bus', k === 0 ? 0xffb02e : 0x39ff7a, cx - 0.2 + k * 0.13, L + 1.86, z1 - 0.897, 0.05, 0.035, 0.012);
  }
  C.colBox(x0 + 3.8, L + 1.05, z1 - 0.58, 6.5, 2.1, 0.64, 0, 'metal');
  kit.sign({ text: 'PROTECTION RELAYS', pos: [x0 + 3.8, L + 2.32, z1 - 0.27], facing: 'n', style: 'plate', height: 0.12, width: 1.6 });
  for (let tier = 0; tier < 3; tier++) {
    C.box(STEEL, x1 - 3.3, L + 0.42 + tier * 0.62, z1 - 0.62, 5.2, 0.04, 0.6, 0, F.ALL);
    for (let i = 0; i < 9; i++) { C.box(RUBBER, x1 - 5.6 + i * 0.57, L + 0.61 + tier * 0.62, z1 - 0.62, 0.46, 0.34, 0.5, 0, F.NOBOTTOM); C.flags({ detail: true }, () => C.box(RED, x1 - 5.72 + i * 0.57, L + 0.8 + tier * 0.62, z1 - 0.72, 0.05, 0.04, 0.05, 0, F.ALL)); }
  }
  for (const x of [x1 - 5.9, x1 - 0.72]) C.box(STEEL, x, L + 1.0, z1 - 0.62, 0.05, 2.0, 0.6, 0, F.SIDES);
  C.colBox(x1 - 3.3, L + 1.0, z1 - 0.62, 5.3, 2.0, 0.64, 0, 'metal');
  kit.sign({ text: 'STATION BATTERY 110 V', pos: [x1 - 3.3, L + 2.32, z1 - 0.27], facing: 'n', style: 'warning', height: 0.14, width: 1.7 });

  // ---- lockers, first aid, whiteboard, bench, extinguisher --------------------------------------------------
  for (let i = 0; i < 3; i++) { C.box(i === 1 ? CAB : KIOSK, x0 + 0.78 + i * 0.5, L + 0.95, z0 + 0.56, 0.48, 1.9, 0.5, 0, F.NOBOTTOM); C.box(DARK, x0 + 0.78 + i * 0.5, L + 1.6, z0 + 0.815, 0.3, 0.1, 0.01, 0, F.PZ); }
  C.colBox(x0 + 1.28, L + 0.95, z0 + 0.56, 1.5, 1.9, 0.52, 0, 'metal');
  C.box(M({ name: 'metal_painted', color: '#e8e8e2', roughness: 0.6 }), x0 + 0.33, L + 1.5, z0 + 6.3, 0.16, 0.5, 0.6, 0, F.ALL);
  kit.sign({ text: '+', pos: [x0 + 0.415, L + 1.5, z0 + 6.3], facing: 'e', style: 'info', height: 0.3, width: 0.3, color: '#1f8a4c', bg: '#e8e8e2' });
  kit.pickup('medkit', { pos: [x0 + 0.7, L + 0.3, z0 + 6.3], id: 'sub.hut.medkit' });
  kit.sign({ text: 'B SHIFT   9:14 PM\nBAY 1   TRIPPED\nBAY 2   TRIPPED\nBAY 3   TRIPPED\nHELIX SAYS: NORMAL', pos: [x0 + 6.7, L + 1.65, z0 + 0.262], facing: 's', style: 'info', height: 1.1, width: 1.7 });
  C.box(DESK, x0 + 2.2, L + 0.45, z1 - 3.4, 1.6, 0.05, 0.45, 0, F.ALL); for (const dx of [-0.7, 0.7]) C.box(DARK, x0 + 2.2 + dx, L + 0.22, z1 - 3.4, 0.05, 0.44, 0.4, 0, F.SIDES);
  C.cyl(RED, [x0 + 0.42, L + 0.1, z0 + 2.6], [x0 + 0.42, L + 0.62, z0 + 2.6], 0.08, 0.08, { segs: 8 }); C.cyl(DARK, [x0 + 0.42, L + 0.62, z0 + 2.6], [x0 + 0.42, L + 0.72, z0 + 2.6], 0.03, 0.03, { segs: 6 });
  kit.prop('cardboard_box', { pos: [x1 - 1.0, L, z0 + 1.0], rotY: 20 }); kit.prop('cardboard_box', { pos: [x1 - 1.1, L, z0 + 1.8], rotY: -10 });

  // suspended ceiling: smooth panels in a thin grid (the lamps hang close under it, so a rough texture would glare)
  C.flags({ shadow: false }, () => {
    for (let x = x0 + 1.4; x < x1 - 0.4; x += 1.2) C.box(GRID, x, top - 0.055, (z0 + z1) / 2, 0.035, 0.012, z1 - z0 - 0.5, 0, F.NY | F.SIDES);
    for (let z = z0 + 1.3; z < z1 - 0.4; z += 1.2) C.box(GRID, (x0 + x1) / 2, top - 0.055, z, x1 - x0 - 0.5, 0.012, 0.035, 0, F.NY | F.SIDES);
  });

  // ---- light: full lighting with the yard supply, battery lamps and the board glow before that -------------
  // (the fitting hangs under the ceiling; its real light sits lower, so the ceiling catches some of it as well)
  for (const [lx, lz] of [[99.6, 17.4], [106.2, 17.4], [99.6, 23.2], [106.2, 23.2]]) {
    kit.light({ kind: 'interior', pos: [lx, top - 0.28, lz], intensity: 0, glow: 0.35, pool: 2.8 });
    kit.light({ kind: 'interior', pos: [lx, top - 1.15, lz], intensity: 17, range: 12, fixture: false, glow: false, pool: false });
  }
  kit.light({ kind: 'emergency', pos: [102.8, top - 0.2, 20.4] });
  kit.light({ kind: 'emergency', pos: [x1 - 3.3, top - 0.2, z1 - 1.6] });

  kit.anchor('m4.master', [face - 1.1, L, 20.5], -90);
  kit.anchor('m4.hut', [x0 - 1.6, L, z0 + 4], -90);
  kit.cover([103.9, L, 18.4]); kit.cover([103.9, L, 22.6]);
}
