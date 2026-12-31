// Old Town: everything the missions and the free-roam rules look up by name. Zones, anchors, spawn groups, patrol
// points, data logs, supplies, and the fused lock on the court gate (its visible state follows a flag).
import { L, RECT, COURT, AX, LOCK } from './plan.js';

/** The lockdown seal on the gate: whole and blinking, or split open once flag m1.lock_broken is set. */
function lock(kit) {
  const c = kit.core, F = kit.F, [x, y, z] = LOCK;
  const steel = () => kit.mat({ name: 'metal_painted', color: '#4a5157' }), dark = () => kit.mat({ name: 'metal_painted', color: '#1a1d20' });
  const whole = kit.dynamic(() => kit.at({ pos: [x, y, z] }, () => {
    c.box(steel(), 0, 0, 0, 0.34, 0.48, 0.32, 0, F.ALL); c.box(kit.mat('hazard_stripes'), 0, -0.17, 0.162, 0.34, 0.1, 0.008, 0, F.PZ, 0.3); c.box(dark(), 0, 0.06, 0.163, 0.24, 0.22, 0.01, 0, F.PZ);
    kit._strut(dark(), [0.1, 0.12, 0.06], [0.72, 0.12, 0.0], 0.07, 0.09); kit._strut(dark(), [0.1, -0.12, 0.06], [0.72, -0.12, 0.0], 0.07, 0.09);        // two bolts across the leaf
    c.box(kit.mat('metal_rust'), 0.02, 0.02, 0.17, 0.05, 0.42, 0.012, 0, F.PZ);                                                                                     // the fused seam
    const em = c.own.emissive('always'); c.flags({ shadow: false }, () => { c.colorRGB(1, 0.16, 0.08); c.box(em, 0, 0.07, 0.172, 0.14, 0.05, 0.01, 0, F.ALL); c.box(em, 0, 0.13, 0.172, 0.05, 0.03, 0.01, 0, F.ALL); c.color(null); });
  }));
  const split = kit.dynamic(() => kit.at({ pos: [x, y, z] }, () => {
    c.box(steel(), -0.09, 0.03, 0, 0.15, 0.42, 0.3, 0.08, F.ALL); c.box(dark(), -0.01, 0.02, 0.0, 0.02, 0.36, 0.26, 0.08, F.ALL);
    c.box(steel(), 0.22, -1.24, 0.42, 0.2, 0.15, 0.4, 0.7, F.ALL); kit._strut(dark(), [0.3, -1.3, 0.3], [0.8, -1.32, 0.6], 0.07, 0.07);                              // the other half on the ground
  }));
  kit.onUpdate((dt, G) => { const b = !!G.flags.get('m1.lock_broken') || !!G.flags.get('door.m1.court_gate.open'); whole.visible = !b; split.visible = b; });
  kit.anchor('m1.lock', LOCK, 'n');
}

function zones(kit) {
  kit.zone('oldtown', RECT, { ambience: 'street', label: 'Old Town' });
  kit.zone('oldtown.court', COURT, { ambience: 'street', label: 'Lantern Court', y1: 9 });
  kit.zone('oldtown.alley', [-62, 10, -52, 31], { ambience: 'street', label: 'Lantern Alley', y1: 9 });
  kit.zone('oldtown.roofs', [-90, -17, -76, 17], { ambience: 'rooftop', label: 'Lantern Roofs', y0: 9.5, y1: 40, mapLabel: false });
}

function places(kit) {
  kit.anchor('m1.alley_mid', [AX, L, 21.5], 'n'); kit.anchor('m1.alley_end', [AX, L, 15.5], 'n');
  kit.anchor('m1.gate', [AX, L, 12.8], 'n'); kit.anchor('m1.court_in', [AX, L, 7.6], 'n'); kit.anchor('m1.court', [AX, L, 3.2], 'n');
  kit.anchor('m1.terminal_front', [-64.3, L, -3.2], 'w'); kit.anchor('m1.hold', [-57.2, L, -4.4], 'n');
  kit.anchor('m1.side_door_mark', [-52.1, L + 1.3, 13.5], 'w'); kit.anchor('m1.supplies_gate', [-58.9, L, 14.6], 'n'); kit.anchor('m1.supplies_court', [-55.8, L, -8.6], 's'); kit.anchor('m1.supplies_court2', [-53.9, L, -8.9], 's');
  // machine patrol points
  for (const [n, x, z] of [['a1', -60, 14.6], ['a2', -55.6, 13.6], ['a3', -60.2, 18.4], ['c1', -67.4, 1.6], ['c2', -62.4, -7.4], ['c3', -51.4, -6.4], ['c4', -51.6, 7.4], ['c5', -69.6, 7.2]]) kit.anchor('m1.p.' + n, [x, L, z]);
  for (const [n, x, z] of [['w', -86, 0], ['court', -57.5, -4], ['e', -36, 0], ['n', -60, -24], ['s', -60, 19], ['nw', -73, 4.4]]) kit.anchor('oldtown.patrol.' + n, [x, L, z]);
}

function spawns(kit) {
  // Mission 1 (docs/LEVELS.md)
  kit.spawn('m1.alley', 'drone', [-55.4, L + 3.0, 13.6], { yawDeg: 90, patrol: ['m1.p.a2', 'm1.p.a1', 'm1.p.a3', 'm1.p.a1'] });
  kit.spawn('m1.hound', 'hound', [-48.2, L, 13.5], { yawDeg: 90 });
  kit.spawn('m1.court', 'drone', [-68.2, L + 3.2, 3.0], { yawDeg: 180, patrol: ['m1.p.c1', 'm1.p.c5'] });
  kit.spawn('m1.court', 'drone', [-51.4, L + 3.4, -6.2], { yawDeg: 180, patrol: ['m1.p.c3', 'm1.p.c4'] });
  kit.spawn('m1.court', 'hound', [-62.4, L, -7.4], { yawDeg: 180, patrol: ['m1.p.c2', 'm1.p.c1'] });
  // both waves start round the corners of Marrow Street, out of sight of the court
  kit.spawn('m1.wave1', 'drone', [-67.0, L + 4, -33], { yawDeg: -90 }); kit.spawn('m1.wave1', 'drone', [-53.0, L + 4, -33], { yawDeg: 90 }); kit.spawn('m1.wave1', 'hound', [-65.2, L, -33], { yawDeg: -90 });
  kit.spawn('m1.wave2', 'drone', [-70.0, L + 4.4, -33], { yawDeg: -90 }); kit.spawn('m1.wave2', 'drone', [-50.0, L + 4.4, -33], { yawDeg: 90 }); kit.spawn('m1.wave2', 'hound', [-54.6, L, -33], { yawDeg: 90 });
  // free roam
  kit.spawn('ambient.oldtown', 'drone', [-86, L + 3.4, 0], { patrol: ['oldtown.patrol.w', 'oldtown.patrol.nw', 'oldtown.patrol.court'] });
  kit.spawn('ambient.oldtown', 'hound', [-60, L, -24], { patrol: ['oldtown.patrol.n', 'oldtown.patrol.court', 'oldtown.patrol.e'] });
  kit.spawn('ambient.oldtown', 'drone', [-36, L + 3.4, 0], { patrol: ['oldtown.patrol.e', 'oldtown.patrol.court'] });
}

function logs(kit) {
  kit.log({ id: 'oldtown.alley', pos: [-58.42, L + 0.52, 28.6], title: 'Pell: about the shutter',
    text: 'To whoever keeps leaving crates under my shutter: thank you. When the power went at six it came down like a dropped piano and stopped on your eggs. The whole alley has been ducking under it since. I have counted 31 neighbors out so far, and one very offended cat. If you are the last one through, bring the lantern in. P. Pell, No. 3' });
  kit.log({ id: 'oldtown.pell', pos: [-45.1, L + 0.81, 15.2], facing: 'w', title: 'Workshop book, 6:04 PM',
    text: 'A machine from the Castellan depot rolled in at closing time and asked, very politely, to be charged. I said the power was off. It said it knew, and that it had been asked to switch it off, and that it was for everybody\'s safety. Then it sat down between the bicycles and pointed its light at the door. I have gone out the back. If you read this, do not argue with it. It is patient.' });
}

export function buildMeta(kit) { zones(kit); places(kit); spawns(kit); logs(kit); lock(kit); }
