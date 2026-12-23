// Old Town: Lantern Alley (south and north legs), the two halves of the cross alley, and the lockdown gates that
// seal Lantern Court until the power is back. Narrow, wet and layered: washing overhead, pipes, bins, posters.
import { L, AX0, AX1, AX, CZ0, CZ1, YARD } from './plan.js';
import { laundry, festoon, poster, drainpipe, meters, crate, pot, wallUnit } from './dressing.js';
import { bike, lantern } from './interiors.js';

const DARK = { name: 'metal_painted', color: '#23272b' };
const wallLamp = (kit, x, y, z, facing, o = {}) => kit.light({ kind: 'wall', pos: [x, L + y, z], facing, intensity: 18, range: 8, pool: 2.8, ...o });

/** South leg: Harbor Street to the court gate. The player walks this in the dark. */
function south(kit) {
  // washing and bulbs overhead, higher than a drone's lane of fire
  laundry(kit, [AX0 + 0.05, L + 6.4, 27.6], [AX1 - 0.05, L + 6.7, 27.0], 1); laundry(kit, [AX0 + 0.05, L + 8.6, 23.4], [AX1 - 0.05, L + 8.2, 24.1], 2, 0.9);
  laundry(kit, [AX0 + 0.05, L + 6.0, 18.9], [AX1 - 0.05, L + 6.3, 18.4], 3); laundry(kit, [AX0 + 0.05, L + 9.2, 15.2], [-52.1, L + 8.6, 15.6], 4, 0.65);
  festoon(kit, [AX0 + 0.05, L + 4.6, 29.4], [AX1 - 0.05, L + 4.8, 25.2]); festoon(kit, [AX1 - 0.05, L + 4.8, 25.2], [AX0 + 0.05, L + 4.6, 21.0]); festoon(kit, [AX0 + 0.05, L + 4.6, 21.0], [AX1 - 0.05, L + 4.8, 17.3]); festoon(kit, [AX1 - 0.05, L + 4.8, 17.3], [AX0 + 0.05, L + 4.5, 12.2]);
  for (const [z, s] of [[27.2, 1], [23.1, -1], [19.1, 1], [14.7, -1]]) kit.light({ kind: 'wall', pos: [AX + s * 0.4, L + 4.1, z], fixture: false, intensity: 18, range: 8, pool: 3, glow: 0.4, color: 0xffc27a });
  // west wall
  drainpipe(kit, AX0 + 0.08, 29.2, L, L + 12.5); drainpipe(kit, AX0 + 0.08, 17.4, L, L + 12.5, { color: '#4d443c' }); meters(kit, [AX0 + 0.02, L + 1.5, 25.6], 'e', 4);
  kit.prop('dumpster', { pos: [AX0 + 0.72, L, 22.2], rotY: 90, color: '#27503a' }); kit.prop('trash_bag_01', { pos: [AX0 + 0.5, L, 20.8], rotY: 40 }); kit.prop('trash_bag_01', { pos: [AX0 + 0.95, L, 20.55], rotY: 160, scale: 0.85 }); kit.prop('trash_can_02', { pos: [AX0 + 0.45, L, 23.9], rotY: 95 });
  wallUnit(kit, [AX0, L + 3.0, 19.6], 'e'); kit.prop('utility_box_01', { pos: [AX0 + 0.26, L, 13.1], rotY: -90 });
  poster(kit, 'LOST CAT\nMARMALADE\nCOMES TO\nTHE SOUND\nOF TUNA', [AX0 + 0.05, L + 1.62, 28.5], 'e', { width: 0.36, height: 0.5 });
  poster(kit, 'NIGHTJAR\nOPEN MIC\nFRIDAYS', [AX0 + 0.05, L + 1.66, 27.9], 'e', { bg: '#5a2f4a', color: '#f3dfb2', width: 0.42, height: 0.56 });
  poster(kit, 'CASTELLAN GRID SERVICES\nA CALM STREET\nIS A SAFE STREET', [AX0 + 0.05, L + 1.85, 15.4], 'e', { style: 'castellan', width: 1.0, height: 0.62 });
  // east wall
  drainpipe(kit, AX1 - 0.08, 21.6, L, L + 12.5); meters(kit, [AX1 - 0.02, L + 1.55, 19.4], 'w', 3);
  crate(kit, [AX1 - 0.42, L, 28.6], 84); crate(kit, [AX1 - 0.42, L + 0.254, 28.6], 96); crate(kit, [AX1 - 0.44, L, 28.0], 88);
  kit.prop('cardboard_box_01', { pos: [AX1 - 0.45, L, 24.5], rotY: 12 }); kit.prop('cardboard_box_01', { pos: [AX1 - 0.42, L, 23.8], rotY: 70 }); kit.prop('pallet_01', { pos: [AX1 - 0.3, L, 22.7], rotY: 90, collide: false });
  wallUnit(kit, [AX1, L + 3.1, 26.2], 'w'); kit.pipe({ path: [[AX1 - 0.07, L + 2.7, 30.4], [AX1 - 0.07, L + 2.7, 17.2]], radius: 0.05, collide: false });
  kit.sign({ text: 'GOLDEN KOI\nKITCHEN DOOR', style: 'plate', pos: [AX1 - 0.04, L + 2.45, 20.4], facing: 'w', height: 0.3, width: 0.75 });
  kit.box({ size: [0.05, 2.15, 1.0], pos: [AX1 - 0.03, L, 20.4], mat: { name: 'metal_painted', color: '#4a2622' } }); kit.box({ size: [0.5, 0.14, 1.3], pos: [AX1 - 0.25, L, 20.4], mat: 'concrete' });
  lantern(kit, [AX1 - 0.3, L + 0.14, 20.95], { intensity: 7, range: 5.5, pool: 1.7 });
  // lamps (out until the power is back) and the one red light that shows the way
  wallLamp(kit, AX0 + 0.07, 3.3, 28.0, 'e'); wallLamp(kit, AX1 - 0.07, 3.3, 22.0, 'w'); wallLamp(kit, AX0 + 0.07, 3.3, 16.4, 'e');
  kit.light({ kind: 'emergency', pos: [AX0 + 0.16, L + 2.75, 11.4], intensity: 13, range: 10 });
  kit.emitter({ kind: 'steam', pos: [AX1 - 0.4, L + 0.1, 16.9], rate: 3, alpha: 0.09, size: [0.18, 1.0] }); kit.emitter({ kind: 'drip', pos: [AX0 + 0.4, L + 3.0, 19.6] });
  // the service yard beside Pell's
  kit.prop('pallet_01', { pos: [-55.6, L, 11.2], rotY: 4 }); kit.prop('pallet_01', { pos: [-55.6, L + 0.134, 11.2], rotY: -3 }); kit.prop('barrel_03', { pos: [-56.9, L, 10.9] }); kit.prop('barrel_01', { pos: [-57.4, L, 11.6] });
  kit.prop('tyre_01', { pos: [-53.4, L, 11.0], rotY: 10 }); kit.prop('tyre_01', { pos: [-53.4, L + 0.165, 11.05], rotY: 60 }); bike(kit, [-54.2, L, 16.62], 88, '#7b2d26', 8); bike(kit, [-55.9, L, 16.6], 92, '#37546b', 9);
  kit.prop('weeds_01', { pos: [-57.3, L, 16.5], rotY: 30 }); kit.prop('shrub_dry_02', { pos: [-52.7, L, 10.8], rotY: 80, scale: 0.7 });
  wallLamp(kit, -52.07, 3.2, 11.5, 'w'); kit.light({ kind: 'emergency', pos: [-52.12, L + 3.05, 15.6], intensity: 8, range: 8 });
  // ground
  for (const [x, z, s, r] of [[-60.4, 28.4, [2.2, 1.3], 80], [-59.4, 24.6, [1.5, 2.8], 10], [-60.6, 18.0, [2.4, 1.5], 100], [-59.6, 13.2, [2.8, 1.6], 30], [-55.4, 14.0, [3.0, 1.9], 0]]) kit.puddle({ pos: [x, L, z], size: s, rot: r });
  for (const [t, x, z, s] of [['grime', -61.2, 24.6, 2.2], ['stain', -59.0, 21.4, 2.2], ['leaves', -58.8, 16.0, 2.0], ['oil', -54.4, 12.8, 1.6], ['crack', -60.2, 15.6, 2.2], ['stain', -60.4, 26.2, 2.4]]) kit.decal(t, { pos: [x, L + 0.003, z], size: s, rot: (x * 71 + z * 13) % 360 });
  kit.drain({ pos: [-60, L, 11.6], facing: 'n' });
  // cover the machines and the player can use
  kit.cover([-60.6, L, 23.9]); kit.cover([-60.6, L, 20.6]); kit.cover([-58.6, L, 25.4]); kit.cover([-56.6, L, 12.4]); kit.cover([-57.4, L, 17.0 - 0.6]);
}

/** North leg: the court to Marrow Street. The machines come this way. */
function north(kit) {
  laundry(kit, [AX0 + 0.05, L + 7.0, -13.6], [AX1 - 0.05, L + 6.5, -13.2], 11, 0.8); laundry(kit, [AX0 + 0.05, L + 8.4, -22.4], [AX1 - 0.05, L + 8.8, -21.8], 12, 0.7);
  festoon(kit, [AX0 + 0.05, L + 4.7, -11.0], [AX1 - 0.05, L + 4.9, -16.0]); festoon(kit, [AX1 - 0.05, L + 4.9, -16.0], [AX0 + 0.05, L + 4.7, -21.0]); festoon(kit, [AX0 + 0.05, L + 4.7, -21.0], [AX1 - 0.05, L + 4.9, -26.0]);
  for (const z of [-13.5, -23.5]) kit.light({ kind: 'wall', pos: [AX, L + 4.1, z], fixture: false, intensity: 18, range: 8, pool: 3, glow: 0.4, color: 0xffc27a });
  drainpipe(kit, AX0 + 0.08, -18.2, L, L + 11); drainpipe(kit, AX1 - 0.08, -22.8, L, L + 12); meters(kit, [AX0 + 0.02, L + 1.5, -15.0], 'e', 3);
  kit.prop('dumpster', { pos: [AX0 + 0.72, L, -24.6], rotY: 90, color: '#2c4460' }); kit.prop('trash_bag_01', { pos: [AX0 + 0.5, L, -23.1], rotY: 10 }); kit.prop('pallet_01', { pos: [AX1 - 0.62, L, -27.0], rotY: 88 }); kit.prop('cardboard_box_01', { pos: [AX1 - 0.6, L + 0.134, -27.0], rotY: 20 });
  kit.prop('barrel_02', { pos: [AX1 - 0.4, L, -24.0] }); wallUnit(kit, [AX0, L + 3.0, -20.6], 'e');
  poster(kit, 'WHO HAS HEAT?\nASK AT NO. 12', [AX1 - 0.05, L + 1.6, -20.6], 'w', { width: 0.6, height: 0.42 });
  wallLamp(kit, AX0 + 0.07, 3.3, -17.0, 'e'); wallLamp(kit, AX1 - 0.07, 3.3, -25.2, 'w');
  kit.emitter({ kind: 'steam', pos: [AX0 + 0.4, L + 0.15, -20.0], rate: 4, alpha: 0.11, size: [0.2, 1.2] });
  for (const [x, z, s, r] of [[-60.2, -15.4, [2.4, 1.4], 80], [-59.4, -23.2, [2.0, 2.6], 20]]) kit.puddle({ pos: [x, L, z], size: s, rot: r });
  kit.cover([-60.6, L, -22.9]); kit.cover([-59.4, L, -26.0]);
}

/** The cross alley, west to Tanner Row and east to Kessler Avenue. */
function cross(kit) {
  for (const s of [-1, 1]) {                       // s < 0 west leg, s > 0 east leg
    const X = (d) => (s < 0 ? -76 - d : -44 + d);
    laundry(kit, [X(5), L + 6.6, CZ0 + 0.05], [X(5.6), L + 6.9, CZ1 - 0.05], 20 + s, 0.8); laundry(kit, [X(11), L + 5.6, CZ0 + 0.05], [X(10.4), L + 5.9, CZ1 - 0.05], 24 + s, 0.7);
    festoon(kit, [X(0.5), L + 4.8, CZ0 + 0.05], [X(6), L + 4.6, CZ1 - 0.05]); festoon(kit, [X(6), L + 4.6, CZ1 - 0.05], [X(12), L + 4.8, CZ0 + 0.05]);
    for (const d of [3, 9.5]) kit.light({ kind: 'wall', pos: [X(d), L + 4.1, 0], fixture: false, intensity: 16, range: 8, pool: 2.8, glow: 0.4, color: 0xffc27a });
    wallLamp(kit, X(22), 3.0, CZ0 + 0.07, 's'); wallLamp(kit, X(29), 3.0, CZ1 - 0.07, 'n');
    for (const d of [34.6]) for (const z of [-1.2, 0, 1.2]) kit.prop('bollard', { pos: [X(d), L, z] });
    for (const [d, z, w, h, r] of [[2.4, 0.8, 2.2, 1.2, 10], [18, -0.8, 2.6, 1.3, 170], [27, 0.9, 2.0, 1.2, 20]]) kit.puddle({ pos: [X(d), L, z], size: [w, h], rot: r });
    kit.decal('leaves', { pos: [X(18), L + 0.003, 1.0], size: 3 }); kit.decal('stain', { pos: [X(8), L + 0.003, 0.2], size: 2.6 });
  }
  // west: the Copper Kettle's back step, bins, a planter somebody waters
  drainpipe(kit, -86.4, CZ0 + 0.08, L, L + 9.8); drainpipe(kit, -78.0, CZ1 - 0.08, L, L + 9.8, { color: '#4d443c' }); kit.prop('trash_can_01', { pos: [-85.0, L, 1.6], rotY: 170 }); kit.prop('trash_bag_01', { pos: [-85.7, L, 1.55] }); kit.prop('planter_wood_01', { pos: [-81.6, L, -1.7] });
  kit.prop('utility_box_01', { pos: [-103.0, L, -1.68], rotY: 180 }); kit.prop('trash_can_02', { pos: [-109.2, L, 1.6], rotY: 10 }); kit.prop('weeds_02', { pos: [-95.0, L, -1.75] }); kit.prop('weeds_01', { pos: [-92.2, L, 1.7], rotY: 90 });
  poster(kit, 'TANNER ROW\nSEED SWAP\nSATURDAY', [-100.4, L + 1.6, CZ0 + 0.05], 's', { bg: '#2f5d50', color: '#f3dfb2' });
  // east
  drainpipe(kit, -34.0, CZ0 + 0.08, L, L + 9.8); kit.prop('dumpster', { pos: [-36.6, L, 1.32], rotY: 180, color: '#5a3a2a' }); kit.prop('trash_bag_01', { pos: [-38.0, L, 1.5], rotY: 80 }); pot(kit, [-35.6, L, -1.65], 0);
  kit.prop('utility_box_01', { pos: [-20.0, L, -1.7], rotY: 180 }); kit.prop('trash_can_01', { pos: [-12.6, L, 1.6], rotY: 40 }); kit.prop('weeds_01', { pos: [-27.0, L, -1.7], rotY: 10 }); kit.prop('weeds_02', { pos: [-24.4, L, 1.7] });
  poster(kit, 'KESSLER BOOKS\nSTORY HOUR\nSUNDAYS AT TEN', [-19.0, L + 1.6, CZ1 - 0.05], 'n', { width: 0.6, height: 0.5 });
  kit.cover([-85.2, L, -0.6]); kit.cover([-38.6, L, -0.4]);
}

/**
 * Castellan's lockdown gates on the three other ways into the court. They need the Old Town supply, so they are
 * stuck shut in the blackout and roll back by themselves when it returns (and stay open afterwards).
 */
function lockdown(kit) {
  const GATES = [['oldtown.gate_w', [-88.6, L, 0], 'w'], ['oldtown.gate_e', [-31.4, L, 0], 'e'], ['oldtown.gate_n', [AX, L, -29.4], 'n']];
  for (const [id, pos, facing] of GATES) {
    kit.door({ id, pos, facing, type: 'gate', width: 3.9, height: 3.3, zone: 'oldtown', prompt: 'Roll the gate back' });
    kit.at({ pos, rotY: facing }, () => {
      kit.beam({ from: [-2, 3.62, 0], to: [2, 3.62, 0], size: [0.2, 0.34], profile: 'I', mat: DARK });
      kit.sign({ text: 'CASTELLAN LOCKDOWN\nTHIS WAY IS CLOSED FOR YOUR COMFORT', style: 'castellan', pos: [0, 3.02, -0.14], facing: 0, height: 0.52, width: 2.6, double: true, backing: DARK });
      kit.light({ kind: 'emergency', pos: [1.6, 3.32, -0.2], intensity: 9, range: 9 }); kit.light({ kind: 'emergency', pos: [-1.6, 3.32, 0.2], intensity: 9, range: 9 });
    });
  }
  kit.onUpdate((dt, G) => {
    if (!G.flags.get('power.oldtown') || G.flags.get('oldtown.gates')) return;
    G.flags.set('oldtown.gates', true);
    for (const [id] of GATES) G.flags.set(`door.${id}.open`, true);
  });
}

export function buildAlleys(kit) { south(kit); north(kit); cross(kit); lockdown(kit); }
export const ALLEY_YARD = YARD;
