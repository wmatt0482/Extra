// Meridian Relay Station (sector `comms`, Mission 2 "Signal Lost").
//
//   Tanner Row (west)                                                             Kessler Avenue (east)
//   +--------------------------------------------------------------------------------------------+ z -128
//   |   RELAY TOWER (ladder, 12 m platform, cache)                                                 |
//   |        o                +---------------------------------------+                             |
//   |                         | stairs |      SERVER HALL             |      ground dishes          |
//   |  [truck over            | UPS    |                              |        o   o                |
//   |   the fence]            |--------+------------------------------|  path   o        [side gate]| z -90
//   |    generator shed       | break | security | lobby | offices   |==========================   |
//   |    + sentry breaker     +---------------------------------------+                             |
//   |        vans                   sentry ^   yard, barriers                                       |
//   +------------------------------+   gate   +-booth-+------------------------------------------+ z -49
//                                   Marrow Street (south)          m2.start is on this sidewalk
//
// Ways in: the keypad gate (m2.gate), or over the service truck parked against the west fence on Tanner Row.
// The Kessler side gate opens from the inside and stays open. Power zone `comms`: everything cool and white
// (yard floods, station fluorescents, the LED sign, screens and rack lights) waits for the UPS; the red tower
// beacons, emergency lamps and amber hazards never go out.
import { C, INT, STANDBY, pickLamps, ceilingGlow, trim, wall, dish, chair, screens } from './comms/parts.js';
import { buildStation, S_UPS } from './comms/station.js';
import { buildTower } from './comms/tower.js';

export const RECT = [-112, -128, -9, -49];
const BOOTH = [-56, -53.5, -52.2, -49.6];
const COOL = 0xd6e8ff;

export default {
  id: 'comms',
  bounds: RECT,
  build(kit, G) {
    const L = kit.LOT, core = kit.core;
    const S = { leds: [], cool: [], lock: [], mainDish: null, dishFrom: [150, 8], dishTo: [-68, 24] };

    // ---- ground --------------------------------------------------------------------------------------------
    const gravel = { name: 'gravel', color: '#8d8a84' }, tarmac = 'asphalt_worn';
    kit.ground({ rect: [-92, -82, -34, -49], mat: tarmac, holes: [BOOTH] });
    kit.ground({ rect: [-92, -110, -82, -82], mat: tarmac });
    kit.ground({ rect: [-112, -128, -92, -49], mat: gravel, holes: [[-104, -80, -96, -72]] });
    kit.ground({ rect: [-92, -128, -34, -110], mat: gravel });
    kit.ground({ rect: [-38, -110, -34, -82], mat: 'concrete' });
    kit.ground({ rect: [-34, -128, -9, -49], mat: gravel, holes: [[-34, -92.6, -9, -88.4]] });
    kit.ground({ rect: [-34, -92.6, -9, -88.4], mat: 'concrete' });
    kit.zone('comms', RECT, { label: 'Meridian Relay Station', ambience: 'industrial' });

    buildPerimeter(kit, G, L);
    buildYard(kit, G, L);
    buildStation(kit, G, S);
    buildTower(kit, G);
    buildEncounters(kit, L);

    // ---- things that change with the story -----------------------------------------------------------------
    // Screens and rack lights follow the UPS; the roof dish slews to its bearing when m2.dish is solved; the gate
    // opens with its keypad; the Kessler side gate opens to anyone leaving from inside.
    const rnd = kit.rng('comms.blink'), LED = [0x35e08a, 0x35e08a, 0x35e08a, 0x4fc3ff, 0xffb347];
    let powered = null, tick = 0, gate = false, slew = 0, locked = null, cull = null;
    G.bus?.on?.('trigger:enter', (e) => { if (e?.id !== 'comms.side.inside') return; const d = G.world?.door?.('comms.side'); if (d && !d.isOpen) { d.unlock(); d.open(); G.bus.emit('ui:toast', { text: 'Side gate open: Kessler Avenue', kind: 'info' }); } });
    kit.onUpdate((dt, g) => {
      const on = !!g.flags.get('power.comms');
      if (kit.fx.zoneOn(STANDBY) === on) kit.fx.setZone(STANDBY, !on, false);          // battery lamps indoors rest while the mains are on
      const cam = g.camera?.position; if (cam) { pickLamps(cam); (cull ||= trim(kit, g, L + 6.4, [{ g: g.world?.caches?.get('comms.locker')?.lid, r: 14 }, { g: g.world?.caches?.get('comms.tower')?.lid, r: 30 }]))(cam); }
      ceilingGlow(kit.core.zoneLevel('comms'));
      S.wall?.set(kit.core.zoneLevel('comms'), !!g.flags.get('story.m2.uplink'));
      const lock = !!g.flags.get('terminal.m2.dish') && slew >= 1;
      if (lock !== locked) { locked = lock; for (const i of S.lock) core.setIndicator(i, lock ? 0x35e08a : 0xff3524, 2); }   // the dish's bearing lamp
      if (on !== powered) {
        powered = on;
        for (const s of screens) core.setIndicator(s.i, on ? s.hex : 0x05080a, on ? 1.5 : 1);
        for (const i of S.leds) core.setIndicator(i, on ? LED[Math.floor(rnd() * LED.length)] : 0x000000, on ? 1.6 : 0);
        for (const i of S.cool) core.setIndicator(i, on ? 0x35e08a : 0xff3524, 1.5);
        for (const i of S_UPS) core.setIndicator(i, on ? 0x35e08a : 0xffb347, 1.4);
        if (!on) for (let k = 0; k < S.leds.length; k += 9) core.setIndicator(S.leds[k], 0xff9a2e, 0.9);     // a few racks on standby power
      }
      tick -= dt;
      if (tick <= 0 && S.leds.length) {
        tick = 0.09;
        if (on) for (let k = 0; k < 14; k++) { const i = S.leds[Math.floor(rnd() * S.leds.length)]; core.setIndicator(i, rnd() < 0.25 ? 0x000000 : LED[Math.floor(rnd() * LED.length)], 1.6); }
        else { const i = S.leds[Math.floor(rnd() * (S.leds.length / 9)) * 9]; core.setIndicator(i, 0xff9a2e, rnd() < 0.5 ? 0.15 : 0.9); }
      }
      // edge-triggered from the flags, so a restore or a replay (flags rewound) arms it again
      const code = !!g.flags.get('terminal.m2.gate');
      if (code !== gate) { gate = code; if (code) { const d = g.world?.door?.('comms.gate'); d?.unlock(); d?.open(); } }
      if (on && !gate) { const d = g.world?.door?.('comms.gate'); if (d?.locked) d.unlock(); }
      if (S.mainDish) {
        const want = g.flags.get('terminal.m2.dish') ? 1 : 0;
        if (slew !== want) { slew = Math.max(0, Math.min(1, slew + Math.sign(want - slew) * dt / 5)); const k = slew * slew * (3 - 2 * slew), r = Math.PI / 180; S.mainDish.rotation.set((S.dishFrom[1] + (S.dishTo[1] - S.dishFrom[1]) * k) * r, (S.dishFrom[0] + (S.dishTo[0] - S.dishFrom[0]) * k) * r, 0); }
      }
    });
  },
};

function buildPerimeter(kit, G, L) {
  const core = kit.core, W = -111.7, Sz = -49.3, E = -9.3;
  // chainlink on the lot line; the stretch beside the parked truck has lost its barbed wire
  kit.fence({ path: [[W, -128.6], [W, -92]], height: 2.4, barbed: true });
  kit.fence({ path: [[W, -92], [W, -76]], height: 2.4 });
  kit.fence({ path: [[W, -76], [W, Sz], [-64, Sz], [-64, -53.5]], height: 2.4, barbed: true });
  kit.fence({ path: [[BOOTH[2], Sz], [E, Sz], [E, -88.45]], height: 2.4, barbed: true });
  kit.fence({ path: [[E, -91.55], [E, -128.6]], height: 2.4, barbed: true });
  // main gate: a sliding chainlink leaf across the throat, 4.2 m back from the sidewalk
  kit.door({ id: 'comms.gate', pos: [-60, L, -53.5], facing: 's', type: 'gate', width: 7.84, height: 2.5, locked: true });
  kit.light({ kind: 'hazard', pos: [-64.1, L + 2.75, -53.5] }); kit.light({ kind: 'hazard', pos: [-56.0, L + 2.95, -53.5] });
  kit.roadLine({ from: [-63.6, -53.0], to: [-56.4, -53.0], width: 0.3, color: 'white', y: L });
  kit.box({ size: [7.4, 0.012, 2.6], pos: [-60, L, -51.3], mat: 'hazard_stripes', collide: false });
  kit.sign({ text: 'MERIDIAN RELAY STATION\nHELIX GRID  ·  GATE 4\nAUTHORIZED VEHICLES ONLY', pos: [-69.2, L + 1.5, Sz + 0.06], facing: 's', style: 'billboard', height: 1.3, width: 4.6, backing: true });
  kit.sign({ text: 'GATE 4', pos: [-64.07, L + 1.7, -51.4], facing: 'e', style: 'street', height: 0.4, width: 1.3, backing: true });
  kit.sign({ text: 'CASTELLAN AUTOMATION\nSITE UNDER AUTOMATED GUARD', pos: [-76.5, L + 1.5, Sz + 0.06], facing: 's', style: 'castellan', height: 0.7, width: 2.6, backing: true });
  kit.sign({ text: 'DANGER\nHIGH POWER RADIO\nKEEP OUT', pos: [-40, L + 1.5, Sz + 0.06], facing: 's', style: 'danger', height: 0.8, width: 1.5, backing: true });
  kit.sign({ text: 'DANGER\nHIGH POWER RADIO\nKEEP OUT', pos: [W - 0.06, L + 1.5, -66], facing: 'w', style: 'danger', height: 0.8, width: 1.5, backing: true });

  // ---- guard booth: open to the sidewalk, glazed to the throat and the yard ---------------------------------------
  const [bx0, bz0, bx1, bz1] = BOOTH, t = 0.2, H = 2.7, bw = { name: 'concrete_panel', color: '#b3b6b4' };
  kit.slab({ rect: BOOTH, y: L, thick: 0.3, mat: 'tiles_floor' });
  wall(kit, [bx0 + 0.1, bz1], [bx0 + 0.1, bz0], { h: H, t, left: bw, right: INT, ends: true, ops: [{ c: -51.9, w: 1.7, h: 1.15, sill: 1.0, mullions: false }] });
  wall(kit, [bx0, bz0 + 0.1], [bx1, bz0 + 0.1], { h: H, t, left: bw, right: INT, ops: [{ c: -54.1, w: 2.4, h: 1.15, sill: 1.0 }] });
  wall(kit, [bx1 - 0.1, bz0], [bx1 - 0.1, bz1], { h: H, t, left: bw, right: INT, ends: true, ops: [{ c: -51.6, w: 1.5, h: 1.15, sill: 1.0 }] });
  wall(kit, [bx1, bz1 - 0.1], [bx0, bz1 - 0.1], { h: H, t, left: bw, right: INT, ops: [{ c: -53.3, w: 1.0, h: 2.1, type: 'door' }] });
  kit.slab({ rect: [bx0 - 0.45, bz0 - 0.3, bx1 + 0.3, bz1 + 0.7], y: L + H + 0.16, thick: 0.16, mat: { name: 'metal_painted', color: '#3b4148', roughness: 0.6 } });
  kit.box({ size: [1.5, 0.05, 0.5], pos: [-56.35, L + 0.98, -51.9], mat: C.steel, collide: false });                                     // shelf under the service window
  kit.box({ size: [0.6, 0.76, 2.6], pos: [-55.5, L, -51.6], mat: C.desk }); kit.box({ size: [0.34, 0.26, 0.3], pos: [-55.5, L + 0.76, -52.4], mat: C.dark, collide: false });
  chair(kit, -54.75, L, -51.7, 80);
  kit.box({ size: [0.5, 0.6, 0.3], pos: [-52.55, L + 1.2, -52.9], mat: C.grey, collide: false }); kit.box({ size: [0.36, 0.5, 0.3], pos: [-52.6, L, -50.3], mat: C.dark });
  kit.sign({ text: 'KEYS', pos: [-52.41, L + 1.9, -52.9], facing: 'w', style: 'plate', height: 0.14 });
  kit.sign({ text: 'GUARD POST', pos: [-54.1, L + 2.35, bz1 + 0.012], facing: 's', style: 'plate', height: 0.24, width: 1.6 });
  // the clue: a clipboard hung by the service window, and the keypad beside it
  kit.box({ size: [0.03, 0.98, 0.74], pos: [-56.02, L + 0.98, -50.5], mat: { name: 'wood_planks', color: '#6a4f36' }, collide: false }); kit.box({ size: [0.04, 0.07, 0.26], pos: [-56.04, L + 1.9, -50.5], mat: C.steel, collide: false });
  kit.sign({ text: 'NIGHT SHIFT\nGATE CODE REMINDER\n1st digit: our gate number\n2nd digit: 21 ÷ 3\n3rd digit: work it out\nat the keypad', pos: [-56.045, L + 1.45, -50.5], facing: 'w', style: 'info', height: 0.84, width: 0.66 });
  kit.terminal({ id: 'm2.gate', pos: [-56.75, L, -52.55], facing: 's', label: 'GATE 4 ACCESS', puzzle: { type: 'keypad', code: '478', clues: ['the gate number on the sign by the gate', 'the sum on the guard booth clipboard', null] } });
  kit.anchor('m2.gate', [-56.75, L + 1.2, -52.55], 0);
  kit.light({ kind: 'emergency', pos: [-54.1, L + 2.55, -51.5] }); kit.light({ kind: 'wall', pos: [-56.02, L + 2.3, -52.2], facing: 'w', color: COOL });
  kit.light({ kind: 'emergency', pos: [-56.25, L + 2.75, -49.8] });
  kit.log({ id: 'comms.gatelog', pos: [-55.5, L + 0.8, -50.9], facing: 'e', title: 'Gate log, Meridian Relay',
    text: 'Guard post log book, last page.\n\n"5:40 PM  Castellan service truck in. Two technicians, here to patch the yard sentry.\n17:52  Lights dipped across the whole street. Came back. Went again.\n17:58  The sentry in the yard has turned round. It is tracking the technicians.\n18:01  WARDEN on the loudspeaker: STAND CLEAR, LOAD EMERGENCY. Nothing here is overloaded, half the building is dark.\n18:04  Technicians ran for it and left their truck against the Tanner Row fence. I am locking the gate and going after them. The code is where it always is."' });

  // ---- Kessler side gate: opens from inside, stays open -------------------------------------------------------------
  kit.door({ id: 'comms.side', pos: [E, L, -90], facing: 'e', type: 'gate', width: 3.0, height: 2.4, locked: true, prompt: 'Open side gate' });
  kit.trigger({ id: 'comms.side.inside', box: [-15, L - 0.5, -92.4, -9.8, L + 3, -87.6] });
  kit.sign({ text: 'EXIT\nKESSLER AVENUE', pos: [-9.66, L + 2.65, -90], facing: 'w', style: 'street', height: 0.5, width: 1.9, backing: true });
  kit.sign({ text: 'MERIDIAN RELAY\nSIDE GATE', pos: [-9.54, L + 2.65, -90], facing: 'e', style: 'street', height: 0.5, width: 1.9, backing: true });
  kit.sign({ text: 'NO ENTRY\nOPENS FROM INSIDE', pos: [E + 0.06, L + 1.5, -87.2], facing: 'e', style: 'danger', height: 0.5, width: 1.5, backing: true });
  for (const z of [-91.6, -88.4]) kit.cylinder({ pos: [-9.6, L, z], radius: 0.06, height: 3.0, mat: C.steel, segs: 6 });
  kit.box({ size: [0.08, 0.08, 3.3], pos: [-9.6, L + 3.0, -90], mat: C.steel, collide: false });
  kit.light({ kind: 'emergency', pos: [-9.6, L + 2.4, -91.5] }); kit.anchor('m2.side', [-12, L, -90], -90);

  // ---- the street side: the response van at the kerb, cones, the truck on Tanner Row ---------------------------------
  kit.vehicle('van', { pos: [-49.2, 0, -44.45], rotY: 90, color: '#d9d6cc', lights: 'hazard' });
  kit.sign({ text: 'CALDER GRID RESPONSE', pos: [-49.2, 1.25, -45.47], facing: 'n', style: 'stencil', height: 0.26, width: 2.6, color: '#c8361f' });
  for (const [x, z] of [[-52.6, -44.2], [-45.8, -44.2], [-45.4, -43.2]]) kit.prop('cone', { pos: [x, 0, z] });
  kit.anchor('m2.start', [-57.6, L, -46.5], 14);
  kit.vehicle('truck', { pos: [-113.3, L, -84], rotY: 0, color: '#c9c6bd', boxColor: '#e7e4da', lights: 'hazard' });
  kit.sign({ text: 'CASTELLAN\nFIELD SERVICE', pos: [-114.52, L + 2.2, -82.8], facing: 'w', style: 'castellan', height: 0.8, width: 2.6 });
  kit.prop('crate', { pos: [-113.5, L, -88.75], rotY: 4 }); kit.prop('cone', { pos: [-114.2, L, -89.6] }); kit.prop('cone', { pos: [-114.1, L, -79.6] });
  kit.anchor('m2.truck', [-113.3, L, -90.2], 180); kit.anchor('m2.over', [-110.4, L, -84.6], -90);
  kit.decal('oil', { pos: [-113.3, L + 0.006, -86.5], size: [1.6, 1.2], opacity: 0.6 });
}

function buildYard(kit, G, L) {
  const core = kit.core;
  // ---- drive and parking ---------------------------------------------------------------------------------------
  kit.fence({ path: [[-63.6, -58.6], [-60.4, -58.6]], type: 'jersey' }); kit.fence({ path: [[-59.6, -63.2], [-56.4, -63.2]], type: 'jersey' });
  kit.fence({ path: [[-67.5, -70.5], [-64.6, -71.5]], type: 'jersey' }); kit.fence({ path: [[-52, -71.6], [-49.2, -70.6]], type: 'jersey' });
  for (const [x, z] of [[-64.5, -58.6], [-55.6, -63.2], [-60, -55.2]]) kit.prop('cone', { pos: [x, L, z] });
  for (let i = 0; i <= 5; i++) kit.roadLine({ from: [-90 + i * 3, -66.6], to: [-90 + i * 3, -61.6], width: 0.1, color: 'white', y: L });
  for (let i = 0; i <= 4; i++) kit.roadLine({ from: [-50 + i * 3, -80], to: [-50 + i * 3, -75.2], width: 0.1, color: 'white', y: L });
  kit.roadLine({ from: [-64, -54.5], to: [-64, -80], width: 0.12, color: 'yellow', y: L }); kit.roadLine({ from: [-56, -54.5], to: [-56, -74], width: 0.12, color: 'yellow', y: L });
  kit.sign({ text: 'VISITORS', pos: [-44, L + 0.012, -77.6], facing: 's', style: 'stencil', flat: true, height: 0.7, width: 3.4 });
  kit.vehicle('van', { pos: [-88.5, L, -64.1], rotY: 180, color: '#c9c6bd' }); kit.vehicle('van', { pos: [-82.5, L, -64.3], rotY: 176, color: '#c9c6bd' });
  kit.vehicle('truck', { pos: [-76.2, L, -73.2], rotY: 84, color: '#3f5c7a', boxColor: '#cfcdc4' });
  kit.vehicle('sedan', { pos: [-45.5, L, -77.4], rotY: 0 }); kit.vehicle('pickup', { pos: [-40.4, L, -62.5], rotY: 96, color: '#8a2f25' });
  kit.sign({ text: 'HELIX GRID', pos: [-87.48, L + 1.25, -64.1], facing: 'e', style: 'stencil', height: 0.26, width: 1.5, color: '#2c4a6a' });
  kit.decal('tiremarks', { pos: [-60, L + 0.006, -66], size: [3.2, 9], opacity: 0.5 }); kit.decal('oil', { pos: [-85.4, L + 0.006, -63.2], size: [1.4, 1.1], opacity: 0.6 }); kit.decal('crack', { pos: [-70, L + 0.006, -60], size: [5, 3], opacity: 0.6 });
  kit.decal('crack', { pos: [-46, L + 0.006, -66], size: [4, 3], rot: 40, opacity: 0.6 }); kit.decal('stain', { pos: [-52, L + 0.006, -58], size: [4, 3], opacity: 0.4 }); kit.puddle({ pos: [-71, L, -79.4], size: [3.4, 1.6], rot: 8 }); kit.puddle({ pos: [-48.4, L, -56], size: [2.6, 1.8], rot: -20 });
  kit.prop('dumpster', { pos: [-84.2, L, -84.5], rotY: 90 }); kit.prop('pallet', { pos: [-84.3, L, -88.6], rotY: 10 }); kit.prop('trash_bag', { pos: [-83.3, L, -86.9] }); kit.prop('bike_rack', { pos: [-69.5, L, -80.6] });
  kit.prop('utility_box_01', { pos: [-52.4, L, -81.4], rotY: 180 }); kit.prop('bollard', { pos: [-62.2, L, -78.2] }); kit.prop('bollard', { pos: [-57.8, L, -78.2] });
  // yard floods on poles: dark until the UPS carries the station again
  for (const [x, z, d] of [[-90, -54, [0.55, -0.75, -0.4]], [-36, -54, [-0.5, -0.75, -0.45]], [-66, -75.5, [0.1, -0.8, 0.6]], [-22, -80, [-0.2, -0.8, 0.55]]]) {
    kit.cylinder({ pos: [x, L, z], radius: 0.09, height: 7.2, mat: C.steel, segs: 8 }); kit.box({ size: [0.5, 0.5, 0.5], pos: [x, L, z], mat: 'concrete', collide: false });
    kit.light({ kind: 'flood', pos: [x, L + 7.25, z], dir: d, color: COOL, intensity: 230, range: 36 });
  }

  // ---- generator shed and the sentry breaker ----------------------------------------------------------------------
  kit.shed({ rect: [-104, -80, -96, -72], height: 3.6, roof: { height: 0.9 }, doors: [{ side: 'e', at: 4, width: 3, height: 2.9 }], lights: false, windows: false });
  kit.prop('generator', { pos: [-101.4, L, -77.6], rotY: 0 }); kit.prop('generator', { pos: [-101.4, L, -74.4], rotY: 0 }); kit.prop('barrel_03', { pos: [-103.2, L, -72.8] }); kit.prop('barrel_03', { pos: [-102.4, L, -72.7] }); kit.prop('barrel_03', { pos: [-103.3, L, -79.3] });
  kit.box({ size: [0.5, 1.6, 2.2], pos: [-96.5, L, -78.4], mat: C.grey }); kit.sign({ text: 'GENERATOR  G1  G2\nFUEL: EMPTY SINCE TUESDAY', pos: [-96.76, L + 1.2, -78.4], facing: 'w', style: 'info', height: 0.4, width: 1.5 });
  kit.light({ kind: 'emergency', pos: [-100, L + 3.3, -76] }); kit.light({ kind: 'hazard', pos: [-95.9, L + 3.4, -73.4] });
  kit.sign({ text: 'GENERATOR SHED', pos: [-95.94, L + 3.4, -76], facing: 'e', style: 'plate', height: 0.22, width: 2.2 });
  // breaker cabinet on the shed's yard wall, with a conduit that runs across the yard to the sentry mount
  kit.box({ size: [0.24, 0.95, 0.7], pos: [-95.86, L + 0.95, -73.25], mat: C.grey, collide: false }); kit.box({ size: [0.05, 0.28, 0.08], pos: [-95.72, L + 1.45, -73.25], mat: C.red, collide: false });
  kit.sign({ text: 'SENTRY CIRCUIT\nYARD UNIT 1', pos: [-95.73, L + 2.12, -73.25], facing: 'e', style: 'warning', height: 0.36, width: 0.9 });
  kit.anchor('m2.breaker', [-95.7, L + 1.4, -73.25], 90);
  kit.pipe({ path: [[-95.86, L + 0.95, -73.25], [-95.86, L + 0.07, -73.25], [-95.2, L + 0.07, -73.25], [-95.2, L + 0.07, -70.6], [-66.4, L + 0.07, -70.6], [-66.4, L + 0.07, -80.2], [-55.4, L + 0.07, -80.2]], radius: 0.045, mat: C.yellow, collide: false });
  kit.box({ size: [1.5, 0.3, 1.5], pos: [-55.4, L, -79.4], mat: 'concrete' }); kit.box({ size: [1.56, 0.012, 1.56], pos: [-55.4, L + 0.3, -79.4], mat: 'hazard_stripes', collide: false });
  kit.sign({ text: 'CASTELLAN SENTRY\nSTAND CLEAR OF THE BEAM', pos: [-54.0, L + 1.5, -81.98], facing: 's', style: 'castellan', height: 0.5, width: 1.6 });
  kit.prop('pallet', { pos: [-94.6, L, -68.4], rotY: 20 }); kit.prop('cable_reel', { pos: [-93.4, L, -78.6] }); kit.prop('tire_stack', { pos: [-105.2, L, -70.6] }); kit.prop('crate', { pos: [-94.9, L, -80.9], rotY: -8 });

  // ---- west and north yard: stores, the tower compound -------------------------------------------------------------
  kit.prop('container', { pos: [-106.5, L, -100], rotY: 0 }); kit.prop('container', { pos: [-88.6, L, -121.5], rotY: 90 });
  kit.prop('cable_reel', { pos: [-103, L, -93.6], scale: 1.1 }); kit.prop('pallet', { pos: [-88.5, L, -105.5], rotY: 30 }); kit.prop('crate', { pos: [-88.4, L, -104.6], rotY: 12 }); kit.prop('barrel_03', { pos: [-90.4, L, -112.4] });
  kit.prop('utility_box_01', { pos: [-91, L, -109.2], rotY: -90 }); kit.prop('sandbags', { pos: [-108.8, L, -92.6], rotY: 60 }); kit.prop('pallet', { pos: [-109.2, L, -88], rotY: 80 });
  kit.sign({ text: 'GENERATOR SHED  ➜\nSTAFF DOOR  ➜', pos: [-109.3, L + 1.5, -80.2], facing: 's', style: 'plate', height: 0.5, width: 1.9, double: true, backing: true }); kit.box({ size: [0.08, 1.8, 0.08], pos: [-109.3, L, -80.2], mat: C.steel, collide: false });
  kit.scatter(['weeds'], { area: [-111, -127, -93, -118], count: 12, seed: 'comms.w1', y: L }); kit.scatter(['weeds'], { area: [-111, -70, -106, -50.5], count: 9, seed: 'comms.w2', y: L }); kit.scatter(['weeds'], { area: [-33, -127, -10, -96], count: 14, seed: 'comms.w3', y: L });
  kit.decal('leaves', { pos: [-108, L + 0.006, -58], size: [5, 4], opacity: 0.6 }); kit.puddle({ pos: [-100, L, -88], size: [3.6, 2.2], rot: 30 }); kit.puddle({ pos: [-86.8, L, -97], size: [2.2, 3.8], rot: 0 });
  kit.light({ kind: 'emergency', pos: [-91, L + 1.4, -109.2] });

  // ---- east yard: the ground dish field ------------------------------------------------------------------------------
  for (const [x, z, r, az, el] of [[-27, -66, 2.7, -62, 38], [-18.5, -58.5, 2.0, -78, 46], [-17.5, -73.5, 2.0, -50, 30], [-27, -104, 2.3, -85, 40]]) {
    kit.box({ size: [r * 1.7, 0.14, r * 1.7], pos: [x, L, z], mat: 'concrete' });
    dish(kit, { pos: [x, L + 0.14, z], radius: r, mast: r + 0.9, az, el }); kit.light({ kind: 'beacon', pos: [x, L + r + 1.25, z], glow: 0.9 });
  }
  kit.fence({ path: [[-32, -79.4], [-32, -51.2]], type: 'bars', height: 1.1 });
  for (let x = -37; x < -20; x += 1.25) kit.box({ size: [1.2, 0.05, 0.6], pos: [x + 0.6, L, -84.4], mat: 'metal_plate', collide: false });
  for (let z = -84; z < -67; z += 1.25) kit.box({ size: [0.6, 0.05, 1.2], pos: [-21.6, L, z + 0.6], mat: 'metal_plate', collide: false });
  kit.sign({ text: 'DISH FIELD\nRADIATION HAZARD WHEN LIT', pos: [-32.06, L + 0.75, -66], facing: 'w', style: 'warning', height: 0.5, width: 2.2 });
  kit.prop('utility_box_01', { pos: [-22.6, L, -66.8], rotY: 90 }); kit.prop('utility_box_01', { pos: [-13, L, -61], rotY: -90 }); kit.prop('cable_reel', { pos: [-13.4, L, -80.6] }); kit.prop('crate', { pos: [-30.6, L, -86.9], rotY: 14 });
  kit.prop('container', { pos: [-15.5, L, -112], rotY: 0 }); kit.prop('tire_stack', { pos: [-12, L, -98.4] }); kit.prop('pallet', { pos: [-20, L, -96], rotY: 40 });
  kit.puddle({ pos: [-24, L, -90.4], size: [2.4, 1.4], rot: 5 }); kit.decal('stain', { pos: [-28, L + 0.006, -90.5], size: [4, 2.4], opacity: 0.4 });
  kit.light({ kind: 'emergency', pos: [-22.6, L + 1.5, -66.8] });
}

function buildEncounters(kit, L) {
  // Mission 2 groups. The sentry watches the drive from beside the front door; the mission itself places the two
  // custodians (they walk in from behind the building, out of the player's sight).
  kit.spawn('m2.turret', 'turret', [-55.4, L + 0.3, -79.4], { yawDeg: 180 });
  kit.anchor('m2.yard.a', [-72, L, -68], 0); kit.anchor('m2.yard.b', [-70, L, -58], 0); kit.anchor('m2.yard.c', [-46, L, -68], 0); kit.anchor('m2.yard.d', [-50, L, -59], 0);
  kit.spawn('m2.hall', 'aegis', [-54, L, -105.5], { yawDeg: 180 });
  for (const p of [[-62.2, -57.9], [-58, -62.5], [-66, -70.2], [-50.6, -70.3], [-88.5, -60.6], [-82.5, -60.8], [-76, -75.2], [-45.5, -74.4], [-62.9, -78.6], [-94.4, -75], [-40.4, -60.8]]) kit.cover([p[0], L, p[1]]);
  kit.anchor('m2.yard', [-60, L, -56.5], 0); kit.anchor('m2.lobby', [-60, L, -85.5], 0); kit.anchor('m2.corridor', [-66, L, -91.5], 90); kit.anchor('m2.hall', [-54, L, -94.6], 0);
  kit.anchor('m2.front', [-60, L, -80.9], 0); kit.anchor('m2.staff', [-83.2, L, -86], -90); kit.anchor('m2.halldoor', [-54, L, -91.6], 0); kit.anchor('m2.locker', [-71.3, L + 0.7, -82.9], 180);
  kit.anchor('m2.cells.gate', [-53.5, L, -51.8]); kit.anchor('m2.cells.yard', [-62.0, L, -57.5]); kit.anchor('m2.cells.hall', [-57.4, L, -91.9]); kit.anchor('m2.medkit.hall', [-50.6, L, -92.1]);
  kit.anchor('m2.cells.roof', [-68.4, L + 6.4, -103.6]); kit.anchor('m2.medkit.roof', [-66.9, L + 6.4, -103.4]);
  for (const [g, x, y, z, yaw] of [['m2.wasps1', -63, 10.5, -121, 180], ['m2.wasps1', -44, 10.5, -122, 180], ['m2.wasps2', -87, 12, -97, -90], ['m2.wasps2', -74, 12.5, -122, -150]]) kit.spawn(g, 'drone', [x, L + y, z], { yawDeg: yaw, alert: true });
  kit.anchor('m2.hallstairs', [-68.8, L, -106.55], 90); kit.anchor('m2.roof', [-67, L + 6.4, -106.5], -90); kit.anchor('m2.roofdoor', [-70, L + 7.6, -106.55], 0);
  // free roam: Castellan patrols drift back while the station is dark
  kit.spawn('ambient.comms', 'drone', [-30, L + 3.2, -70], {}); kit.spawn('ambient.comms', 'drone', [-97, L + 4, -100], {}); kit.spawn('ambient.comms', 'hound', [-100, L, -60], {}); kit.spawn('ambient.comms', 'trooper', [-72, L, -66], { patrol: ['m2.yard.a', 'm2.yard.b'] }); kit.spawn('ambient.comms', 'hound', [-24, L, -100], {});
}
