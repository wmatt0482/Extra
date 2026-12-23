// CA-S2 "Sentry": fixed twin-barrel emplacement. A bolted base and pedestal, a yaw stage carrying a yoke,
// and a pitch cradle with two recoiling barrels under a sensor block. Mounts on the ground or, with
// opts.mount = 'ceiling' (or setMount), hangs from a ceiling. Sweeps when calm, tracks when given an aim.
// Root = the mounting surface, forward = -Z.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { Robot, clamp, damp, lerp, turnTo, wrap } from './base.js';
import { loft, lathe, cyl, rbox, plate, fillet, ngon, ring } from './geo.js';
import { drum, bolts, sensorBar, vent, cable, hazard, flash, sparks, TINT } from './parts.js';

const HP = Math.PI / 2;
const YAW_Y = 0.8, PITCH_Y = 0.3, BARREL_X = 0.105, PITCH_MIN = -0.45, PITCH_MAX = 1.05;

function build(lib) {
  const r = new Rig(lib);
  r.grime = { y0: 0, y1: 0.5, k: 0.72 };
  const mount = r.bone('mount', null);
  // ---- base: bolted flange, hazard ring, service box, armoured pedestal
  r.add('dark', mount, plate(ngon(8, 0.36, Math.PI / 8), 0.035, { bevel: 0.008, bevelSeg: 1 }), { p: [0, 0.022, 0], r: [-HP, 0, 0], c: 0xb8babe });
  bolts(r, mount, Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [Math.sin(a) * 0.305, 0.046, Math.cos(a) * 0.305]; }), { rad: 0.014, c: TINT.gun });
  r.add('armor', mount, lathe([[0.25, 0.04], [0.27, 0.05], [0.27, 0.1], [0.24, 0.13], [0.2, 0.135]], 24), { c: TINT.hazard });
  r.add('dark', mount, lathe([[0.2, 0.13], [0.185, 0.16], [0.15, 0.5], [0.15, 0.7], [0.17, 0.73], [0.17, 0.765], [0, 0.765]], 18), { c: 0xc2c4c8 });
  for (let i = 0; i < 4; i++) {                                   // four armour staves around the column
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    r.add('armor', mount, plate(fillet([[-0.085, 0], [0.085, 0], [0.066, 0.5], [-0.066, 0.5]], 0.014, 2), 0.03, { bevel: 0.009, bevelSeg: 2 }), { p: [Math.sin(a) * 0.168, 0.17, Math.cos(a) * 0.168], r: [-0.085, a, 0], order: 'YXZ', c: TINT.white });
  }
  r.add('dark', mount, rbox(0.17, 0.2, 0.11, 0.012), { p: [0, 0.25, 0.235], c: 0xb0b2b6 });                       // service box at the back
  vent(r, mount, { w: 0.12, h: 0.07, n: 4, p: [0, 0.28, 0.2915], r: [0, Math.PI, 0] });
  r.decal(mount, 'volt', 0.055, 0.055, { p: [0, 0.195, 0.2915] });
  cable(r, mount, [[0.07, 0.33, 0.22], [0.12, 0.52, 0.17], [0.09, 0.7, 0.13]], { rad: 0.012 }); cable(r, mount, [[-0.07, 0.33, 0.22], [-0.12, 0.52, 0.17], [-0.09, 0.7, 0.13]], { rad: 0.012 });
  cable(r, mount, [[0.0, 0.16, 0.28], [0.03, 0.08, 0.33], [0.0, 0.045, 0.36]], { rad: 0.016, c: 0x55575b });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; hazard(r, mount, 0.2, 0.04, { p: [Math.sin(a) * 0.2715, 0.075, Math.cos(a) * 0.2715], r: [0, a, 0] }); }
  r.decal(mount, 'lblT', 0.12, 0.03, { p: [-0.1905, 0.56, -0.1905], r: [0, -Math.PI * 0.75, 0] });
  // ---- yaw stage: turntable and yoke
  const yaw = r.bone('yaw', mount, [0, YAW_Y, 0]);
  r.add('dark', yaw, lathe([[0, -0.03], [0.2, -0.03], [0.215, -0.015], [0.215, 0.02], [0.19, 0.045], [0, 0.045]], 24), { c: 0xb4b6ba });
  r.add('joint', yaw, ring(0.205, 0.012, 24, 6), { p: [0, -0.004, 0], c: TINT.gun });
  for (const sx of [1, -1]) {
    const arm = plate(fillet([[-0.12, 0.0], [0.12, 0.0], [0.1, 0.2], [0.065, 0.385], [-0.065, 0.385], [-0.1, 0.2]], 0.03, 3), 0.045, { bevel: 0.012, bevelSeg: 2 });
    r.add('armor', yaw, arm, { p: [sx * 0.215, 0.03, 0.01], r: [0, HP, 0], c: TINT.white });
    r.add('dark', yaw, rbox(0.03, 0.2, 0.13, 0.01), { p: [sx * 0.185, 0.14, 0.01], c: 0xa8aaae });
    r.decal(yaw, 'logo', 0.16, 0.04, { p: [sx * 0.2495, 0.1, 0.01], r: [0, sx * HP, 0] });
    bolts(r, yaw, [[sx * 0.25, 0.05, 0.085], [sx * 0.25, 0.05, -0.065], [sx * 0.25, 0.22, 0.07], [sx * 0.25, 0.22, -0.05]], { axis: 'x', rad: 0.008 });
  }
  r.number(yaw, { p: [0.2495, 0.185, 0.01], r: [0, HP, 0], h: 0.075 }); r.number(yaw, { p: [-0.2495, 0.185, 0.01], r: [0, -HP, 0], h: 0.075 });
  r.add('dark', yaw, rbox(0.3, 0.07, 0.16, 0.012), { p: [0, 0.07, 0.03], c: 0xa2a4a8 });                            // cross-member
  r.whip('aerial', yaw, [-0.2, 0.41, 0.09], { len: 0.42, lean: [0.2, 0.08] });
  // ---- pitch cradle: trunnions, receiver, sensor block, twin barrels
  const pitch = r.bone('pitch', yaw, [0, PITCH_Y, 0]);
  drum(r, pitch, { rad: 0.078, w: 0.52, bolts: 6 });
  const body = r.add('armor', pitch, loft([{ z: -0.3, w: 0.2, h: 0.15, n: 4.5 }, { z: -0.24, w: 0.31, h: 0.2, n: 5 }, { z: 0.1, w: 0.31, h: 0.2, n: 5 }, { z: 0.2, w: 0.27, h: 0.16, n: 4.5, y: -0.005 }, { z: 0.235, w: 0.2, h: 0.11, n: 4, y: -0.008 }], { seg: 24 }), { c: TINT.white });
  r.add('dark', pitch, rbox(0.25, 0.075, 0.38, 0.012), { p: [0, -0.105, 0.03], c: 0xb2b4b8 });                       // belly: feed and capacitor housing
  r.add('armor', pitch, rbox(0.11, 0.05, 0.16, 0.01), { p: [0, -0.142, 0.05], c: TINT.hazard });
  r.add('dark', pitch, rbox(0.24, 0.15, 0.08, 0.014), { p: [0, 0.0, 0.325], c: 0xaaacb0 });                          // rear counterweight
  vent(r, pitch, { w: 0.19, h: 0.1, n: 5, p: [0, 0.0, 0.367], r: [0, Math.PI, 0] });
  hazard(r, pitch, 0.3, 0.035, { p: [0.1565, -0.05, 0.0], r: [0, HP, 0] }); hazard(r, pitch, 0.3, 0.035, { p: [-0.1565, -0.05, 0.0], r: [0, -HP, 0] });
  r.decal(pitch, 'lblT', 0.14, 0.035, { p: [0.1565, 0.03, 0.06], r: [0, HP, 0] }); r.decal(pitch, 'lblT', 0.14, 0.035, { p: [-0.1565, 0.03, 0.06], r: [0, -HP, 0] });
  r.stick(body, 'scuff1', 0.26, 0.26, [0.05, 0.5, 0.0], [0, -1, 0], { alpha: 0.7 });
  r.stick(body, 'chips', 0.1, 0.1, [0.5, 0.05, -0.17], [-1, 0, 0.1], { alpha: 0.9 }); r.stick(body, 'chips', 0.1, 0.1, [-0.5, 0.0, 0.1], [1, 0, 0], { alpha: 0.9 });
  // sensor block: the weak point. Armoured hood over the red bar, range-finder lens beside it
  r.add('dark', pitch, rbox(0.2, 0.085, 0.17, 0.014), { p: [0, 0.135, -0.07], c: 0xa6a8ac });
  r.add('armor', pitch, plate(fillet([[-0.115, -0.1], [0.115, -0.1], [0.1, 0.1], [-0.1, 0.1]], 0.018, 3), 0.022, { bevel: 0.007, bevelSeg: 2 }), { p: [0, 0.186, -0.075], r: [-HP - 0.07, 0, 0], c: TINT.white });
  sensorBar(r, pitch, { w: 0.15, h: 0.024, d: 0.022, p: [0, 0.135, -0.162] });
  r.add('dark', pitch, cyl(0.018, 0.018, 0.03, 10), { p: [0.075, 0.083, -0.155], r: [HP, 0, 0], c: 0x5d6065 });
  r.decal(pitch, 'lens', 0.03, 0.03, { p: [0.075, 0.083, -0.1708], r: [0, Math.PI, 0] });
  r.decal(pitch, 'red', 0.16, 0.012, { p: [0, 0.199, -0.03], r: [-HP - 0.07, 0, 0] });
  r.node('eye', pitch, [0, 0.135, -0.18]);
  // barrels: each on its own slide bone so the recoil is real travel
  for (let i = 0; i < 2; i++) {
    const sx = i ? -1 : 1, bb = r.bone('barrel' + i, pitch, [sx * BARREL_X, -0.005, -0.24]);
    r.add('dark', bb, cyl(0.046, 0.046, 0.13, 12), { p: [0, 0, -0.045], r: [HP, 0, 0], c: 0xb0b2b6 });               // jacket
    r.add('dark', bb, cyl(0.026, 0.026, 0.5, 12), { p: [0, 0, -0.3], r: [HP, 0, 0], c: 0x8e9196 });                   // barrel
    for (let k = 0; k < 6; k++) r.add('joint', bb, cyl(0.041, 0.041, 0.009, 12), { p: [0, 0, -0.15 - k * 0.03], r: [HP, 0, 0], c: TINT.iron });
    r.add('joint', bb, lathe([[0.02, 0], [0.036, 0], [0.04, 0.014], [0.04, 0.075], [0.03, 0.085], [0.02, 0.085]], 12), { p: [0, 0, -0.5], r: [-HP, 0, 0], c: TINT.gun });
    r.add('dark', bb, cyl(0.011, 0.011, 0.3, 6), { p: [0, -0.046, -0.22], r: [HP, 0, 0], c: 0x7a7d82 });
    r.add('dark', bb, rbox(0.016, 0.03, 0.02, 0.003), { p: [0, -0.03, -0.36], c: 0x6a6d72 });
    r.node('muzzle' + i, bb, [0, 0, -0.59]); flash(r, bb, i, [0, 0, -0.6], 0.34);
  }
  sparks(r, pitch, 0, [0.1, 0.12, 0.0], 0.4); sparks(r, yaw, 1, [-0.2, 0.2, 0.05], 0.36); sparks(r, pitch, 2, [0, -0.05, -0.3], 0.34); sparks(r, mount, 3, [0.1, 0.6, 0.15], 0.34);
  // ---- hitboxes and debris
  r.hit(pitch, 'head', 2, { half: [0.105, 0.05, 0.09] }, { p: [0, 0.14, -0.07] });
  r.hit(pitch, 'body', 1, { half: [0.17, 0.11, 0.3] }, { p: [0, -0.01, 0.03] });
  r.hit(pitch, 'weapon', 1, { half: [0.16, 0.06, 0.25] }, { p: [0, -0.005, -0.56] });
  r.hit(yaw, 'body', 1, { half: [0.26, 0.2, 0.14] }, { p: [0, 0.18, 0.01] });
  r.hit(mount, 'base', 0.5, { half: [0.23, 0.37, 0.23] }, { p: [0, 0.4, 0] });
  r.debris('base', mount, 'base'); r.debris('yoke', yaw, 'body'); r.debris('cradle', pitch, 'body'); r.debris('barrel0', 'barrel0', 'weapon'); r.debris('barrel1', 'barrel1', 'weapon');
  return r.build({ height: 1.32, radius: 0.45, glow: 0.55, unitBase: 1, unitStep: 7, shield: { radii: [0.85, 0.95, 0.95], center: [0, 0.75, -0.1] } });
}

class Sentry extends Robot {
  constructor(G, bp, lib, opts) {
    super('turret', G, bp, lib, opts);
    this.yaw = 0; this.pit = 0; this.sweep = this.rand() * 6.28; this.ceiling = false;
    this.setMount(opts.mount || 'ground');
  }
  /** 'ground' (default) or 'ceiling': the root is then the point on the ceiling the unit hangs from. */
  setMount(m) {
    this.ceiling = m === 'ceiling';
    this.bones.mount.rotation.z = this.ceiling ? Math.PI : 0;
    this.height = this.bp.height; this.groundOffset = 0;
    return this;
  }

  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun, live = pw * (1 - st), flip = this.ceiling ? -1 : 1;
    let ty, tp;
    if (this.hasAim) {
      // aim in the mount's frame (a ceiling mount is rolled over, so x and y change sign)
      const ax = this.aimL.x * flip, ay = this.aimL.y * flip - (YAW_Y + PITCH_Y), az = this.aimL.z;
      ty = Math.atan2(-ax, -az); tp = Math.atan2(ay, Math.hypot(ax, az));
    } else {
      this.sweep += dt * lerp(0.45, 1.1, this.alert) * live;
      ty = Math.sin(this.sweep) * lerp(1.05, 1.5, this.alert); tp = (this.ceiling ? 0.32 : -0.04) + Math.sin(this.sweep * 2.3) * 0.05;
    }
    const rate = lerp(1.4, 4.2, Math.max(this.alert, this.track)) * live;
    this.yaw = turnTo(this.yaw, ty, rate, 6, dt);
    this.pit = turnTo(this.pit, clamp(tp, PITCH_MIN, PITCH_MAX), rate * 0.8, 6, dt);
    if (pw < 1 || st > 0.01) this.pit = damp(this.pit, lerp(this.pit, PITCH_MIN - 0.08, Math.max(1 - pw, st * 0.7)), 4, dt);   // barrels droop without power
    this.yaw = wrap(this.yaw);
    const jit = st * Math.sin(t * 37) * 0.03, k = this.kick.x;
    b.yaw.rotation.y = this.yaw + jit + this.fl.yaw.x * 0.06 + st * Math.sin(t * 5.3) * 0.1;
    b.pitch.rotation.x = this.pit + k * 0.012 + st * Math.sin(t * 29) * 0.03 - this.fl.z.x * 0.1;
    b.pitch.position.z = k * 0.004;
    b.barrel0.position.z = -0.24 + this.rc[0].x * 0.05; b.barrel1.position.z = -0.24 + this.rc[1].x * 0.05;
  }
}

export default { build, create: (G, bp, lib, opts) => new Sentry(G, bp, lib, opts) };
