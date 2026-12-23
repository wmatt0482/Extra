// CA-W2 "Wasp": compact quadrotor scout. Guarded rotors, a stabilised chin sensor pod, an under-slung arc
// emitter, a striped tail boom. It flies because it has rotors: it pitches into its travel, banks into
// turns, bobs on its own wash, and falls out of trim when stunned.
// Root = centre of the airframe (not the ground). forward = -Z. bp.groundOffset = root height when landed.
import { Rig } from './rig.js';
import { Robot, clamp, damp, lerp, smooth, turnTo } from './base.js';
import { loft, revolve, lathe, cyl, rbox, ball, plate, tube, disc, quad, fillet } from './geo.js';
import { sensorBar, bolts, cable, flash, sparks, sub, TINT } from './parts.js';
import { REG } from './textures.js';

const HP = Math.PI / 2;
const MOTORS = [[0.25, 0.018, -0.185], [-0.25, 0.018, -0.185], [0.275, 0.018, 0.205], [-0.275, 0.018, 0.205]];   // FR, FL, RR, RL
const PROP_R = 0.118;

function build(lib) {
  const r = new Rig(lib);
  r.grime = { y0: -0.2, y1: 0.02, k: 0.86 };
  r.bone('body');
  // ---- fuselage: white upper shell over a dark belly, split by a real parting gap
  const top = (z, w, h, n = 3.4) => ({ z, w, h, n, lo: -0.006 });
  r.add('armor', 'body', loft([top(-0.2, 0.05, 0.03), top(-0.17, 0.092, 0.07), top(-0.08, 0.136, 0.1), top(0.02, 0.158, 0.116), top(0.1, 0.146, 0.098), top(0.165, 0.108, 0.066), top(0.2, 0.06, 0.03)], { seg: 24 }), { c: TINT.white });
  const bel = (z, w, h) => ({ z, w, h, n: 3, hi: -0.012 });
  r.add('dark', 'body', loft([bel(-0.19, 0.04, 0.04), bel(-0.15, 0.076, 0.08), bel(-0.05, 0.118, 0.104), bel(0.06, 0.126, 0.1), bel(0.15, 0.09, 0.07), bel(0.19, 0.045, 0.036)], { seg: 20 }), { c: 0xb9bbbf });
  // canopy: a darker sensor hump with a recessed vent behind it
  r.add('armor', 'body', loft([{ z: -0.03, w: 0.06, h: 0.02, n: 3 }, { z: 0.0, w: 0.084, h: 0.036, n: 3 }, { z: 0.07, w: 0.08, h: 0.034, n: 3 }, { z: 0.115, w: 0.05, h: 0.016, n: 3 }], { seg: 16 }), { p: [0, 0.05, 0], c: TINT.slate });
  r.decal('body', 'vent', 0.07, 0.05, { p: [0, 0.0515, 0.085], r: [-HP - 0.1, 0, 0] });
  r.add('joint', 'body', lathe([[0, 0.012], [0.014, 0.01], [0.02, 0.002], [0.022, 0], [0, 0]], 14), { p: [0, 0.066, -0.035], c: TINT.gun });   // GNSS puck
  // cheek armour plates with a bolt at each corner (layered over the shell)
  const cheek = plate(fillet([[-0.075, -0.016], [0.06, -0.02], [0.085, 0.0], [0.05, 0.022], [-0.06, 0.02]], 0.006), 0.006, { bevel: 0.002 });
  r.add('armor', 'body', cheek, { p: [0.0775, 0.014, 0.02], r: [0, -HP, 0], c: TINT.panel, mx: true });
  bolts(r, 'body', [[0.081, 0.026, 0.07], [0.081, 0.004, 0.08], [0.081, 0.026, -0.035], [0.081, 0.004, -0.05]], { axis: 'x', rad: 0.0035 });
  bolts(r, 'body', [[-0.081, 0.026, 0.07], [-0.081, 0.004, 0.08], [-0.081, 0.026, -0.035], [-0.081, 0.004, -0.05]], { axis: 'x', rad: 0.0035 });
  r.number('body', { p: [0.0812, 0.014, 0.012], r: [0, HP, 0], h: 0.028 });
  r.number('body', { p: [-0.0812, 0.014, 0.012], r: [0, -HP, 0], h: 0.028 });
  r.decal('body', 'mark', 0.034, 0.034, { p: [0, 0.0585, -0.105], r: [-HP + 0.22, 0, 0] });
  r.decal('body', 'scuff1', 0.09, 0.09, { p: [0.03, 0.0575, 0.13], r: [-HP - 0.12, 0, 0.6], alpha: 0.8 });
  // ---- tail boom: the "abdomen", real segments in hazard yellow and black
  const seg = (z0, z1, w0, w1) => loft([{ z: z0, w: w0 * 0.8, h: w0 * 0.74, n: 2.6 }, { z: z0 + 0.008, w: w0, h: w0 * 0.92, n: 2.6 }, { z: z1 - 0.008, w: w1, h: w1 * 0.92, n: 2.6 }, { z: z1, w: w1 * 0.8, h: w1 * 0.74, n: 2.6 }], { seg: 14, axis: 'z' });
  [[0.19, 0.245, 0.074, 0.066, 'dark', 0x55575b], [0.249, 0.296, 0.064, 0.055, 'armor', TINT.hazard], [0.3, 0.342, 0.053, 0.045, 'dark', 0x55575b], [0.346, 0.384, 0.043, 0.034, 'armor', TINT.hazard], [0.388, 0.42, 0.032, 0.018, 'dark', 0x55575b]]
    .forEach(([z0, z1, w0, w1, mat, c]) => r.add(mat, 'body', seg(z0, z1, w0, w1), { p: [0, 0.006, 0], c }));
  r.add('joint', 'body', cyl(0.012, 0.012, 0.24, 8), { p: [0, 0.006, 0.3], r: [HP, 0, 0], c: TINT.iron });                                   // boom spine through the segments
  r.add('armor', 'body', plate(fillet([[0, 0], [0.085, 0], [0.105, 0.075], [0.07, 0.085]], 0.006), 0.007, { bevel: 0.0025 }), { p: [0, 0.03, 0.29], r: [0, -HP, 0], c: TINT.white });   // fin
  r.decal('body', 'red', 0.05, 0.007, { p: [0.0042, 0.092, 0.372], r: [0, HP, -0.42] });
  r.decal('body', 'red', 0.05, 0.007, { p: [-0.0042, 0.092, 0.372], r: [0, -HP, 0.42] });
  r.add('sensor', 'body', rbox(0.014, 0.008, 0.006, 0.002, 1), { p: [0, 0.006, 0.422] });                                                    // tail lamp
  r.whip('whip', 'body', [0, 0.034, 0.36], { len: 0.2, lean: [0.5, 0] });
  // ---- arms, motor pods, guards, rotors
  const guard = revolve([[PROP_R + 0.006, -0.02], [PROP_R + 0.017, -0.016], [PROP_R + 0.019, 0.012], [PROP_R + 0.008, 0.019], [PROP_R + 0.004, 0.0]], { seg: 32 });
  const pod = lathe([[0, -0.034], [0.02, -0.034], [0.027, -0.027], [0.03, -0.012], [0.024, -0.01], [0.024, -0.006], [0.03, -0.004], [0.03, 0.002], [0.024, 0.004], [0.024, 0.008], [0.03, 0.01], [0.03, 0.018], [0.022, 0.026], [0, 0.026]], 12);
  const blade = plate(fillet([[0.012, -0.012], [0.07, -0.014], [PROP_R - 0.004, -0.008], [PROP_R, 0.002], [PROP_R - 0.012, 0.009], [0.05, 0.012], [0.012, 0.007]], 0.004, 2), 0.0028, { bevel: 0.001 });
  MOTORS.forEach((m, i) => {
    const sx = Math.sign(m[0]), front = m[2] < 0, a = [0.062, 0.004, front ? -0.075 : 0.085], dx = Math.abs(m[0]) - a[0], dy = m[1] - 0.03 - a[1], dz = m[2] - a[2];
    const len = Math.hypot(dx, dy, dz), yaw = Math.atan2(-dz, dx), tilt = Math.asin(dy / len);
    const arm = loft([{ z: 0, w: 0.05, h: 0.032, n: 3 }, { z: len * 0.45, w: 0.036, h: 0.024, n: 3 }, { z: len, w: 0.03, h: 0.02, n: 3 }], { seg: 12, axis: 'x' });
    r.add('dark', 'body', arm, { p: a, r: [0, yaw, tilt], side: sx, c: 0xd0d2d6 });
    const sleeve = loft([{ z: 0.0, w: 0.058, h: 0.04, n: 3.4 }, { z: len * 0.4, w: 0.045, h: 0.031, n: 3.4 }, { z: len * 0.46, w: 0.036, h: 0.024, n: 3.4 }], { seg: 14, axis: 'x' });
    r.add('armor', 'body', sleeve, { p: a, r: [0, yaw, tilt], side: sx, c: TINT.white });
    cable(r, 'body', [[a[0] + dx * 0.5, a[1] + dy * 0.5 - 0.014, a[2] + dz * 0.5], [a[0] + dx * 0.75, a[1] + dy * 0.75 - 0.02, a[2] + dz * 0.75], [Math.abs(m[0]) - 0.012, m[1] - 0.05, m[2]]], { rad: 0.004, side: sx });
    r.add('dark', 'body', pod, { p: [m[0], m[1] - 0.012, m[2]], c: 0xb4b6ba });
    r.add('joint', 'body', cyl(0.012, 0.016, 0.014, 10), { p: [m[0], m[1] + 0.02, m[2]], c: TINT.gun });
    r.add('armor', 'body', guard, { p: [m[0], m[1] + 0.024, m[2]], c: TINT.white });
    const out = Math.atan2(-m[2], m[0]);                                                                                                     // guard struts: one outboard, two flanking the arm
    for (let k = 0; k < 3; k++) {
      const an = out + (k * Math.PI * 2) / 3, sl = PROP_R + 0.008;
      r.add('dark', 'body', rbox(sl, 0.006, 0.011, 0.002, 1), { p: [m[0] + (Math.cos(an) * sl) / 2, m[1] + 0.007, m[2] - (Math.sin(an) * sl) / 2], r: [0, an, 0], c: 0x8f9297 });
    }
    if (!front) r.add('sensor', 'body', rbox(0.012, 0.008, 0.008, 0.002, 1), { p: [m[0] + Math.cos(out) * (PROP_R + 0.02), m[1] + 0.022, m[2] - Math.sin(out) * (PROP_R + 0.02)], r: [0, out + HP, 0] });   // nav lamp
    const rot = r.bone('rotor' + i, 'body', [m[0], m[1] + 0.034, m[2]]);
    r.add('joint', rot, lathe([[0, 0.016], [0.006, 0.014], [0.011, 0.004], [0.012, -0.004], [0, -0.004]], 10), { c: TINT.gun });
    r.add('dark', rot, blade, { r: [-HP + 0.2 * (i % 3 === 0 ? 1 : -1), 0, 0], c: 0x3b3c40 });
    r.add('dark', rot, blade, { r: [-HP + 0.2 * (i % 3 === 0 ? 1 : -1), Math.PI, 0], order: 'YXZ', c: 0x3b3c40 });
    const d = r.bone('disc' + i, 'body', [m[0], m[1] + 0.036, m[2]]);
    r.add('overlay', d, disc(REG.rotor, PROP_R), {});
    r.hit('body', 'rotor', 1, { r: 0.125 }, { p: [m[0], m[1] + 0.02, m[2]] });
  });
  // ---- landing skids
  for (const sx of [1, -1]) {
    r.add('dark', 'body', tube([[0.082, -0.15, -0.16], [0.084, -0.172, -0.12], [0.084, -0.176, 0.0], [0.084, -0.174, 0.12], [0.082, -0.16, 0.15]], 0.0065, { seg: 6 }), { side: sx, c: 0x55575b, crease: 80 });
    r.add('dark', 'body', tube([[0.05, -0.04, -0.08], [0.07, -0.1, -0.095], [0.084, -0.172, -0.1]], 0.005, { seg: 5, steps: 8 }), { side: sx, c: 0x77797e, crease: 80 });
    r.add('dark', 'body', tube([[0.05, -0.04, 0.1], [0.07, -0.1, 0.105], [0.084, -0.172, 0.1]], 0.005, { seg: 5, steps: 8 }), { side: sx, c: 0x77797e, crease: 80 });
    r.add('dark', 'body', rbox(0.02, 0.012, 0.05, 0.004, 1), { p: [sx * 0.084, -0.18, -0.06], c: TINT.rubber });
    r.add('dark', 'body', rbox(0.02, 0.012, 0.05, 0.004, 1), { p: [sx * 0.084, -0.18, 0.08], c: TINT.rubber });
  }
  // ---- chin gimbal: yaw ring, yoke, stabilised sensor ball
  const gim = r.bone('gimbal', 'body', [0, -0.046, -0.15]);
  r.add('joint', gim, cyl(0.03, 0.034, 0.012, 16), { p: [0, 0.006, 0], c: TINT.gun });
  r.add('dark', gim, rbox(0.104, 0.012, 0.03, 0.004, 1), { p: [0, -0.004, 0], c: 0x9a9da2 });
  r.add('dark', gim, plate(fillet([[-0.014, 0], [0.014, 0], [0.012, -0.05], [0, -0.058], [-0.012, -0.05]], 0.004), 0.007, { bevel: 0.002 }), { p: [0.049, -0.006, 0], r: [0, HP, 0], c: 0x9a9da2, mx: true });
  const podB = r.bone('pod', gim, [0, -0.05, 0]);
  r.add('armor', podB, sub(ball(0.04, 16, 10), { s: [1, 0.96, 1.06] }), { c: TINT.white });
  r.add('dark', podB, cyl(0.012, 0.012, 0.096, 10), { r: [0, 0, HP], c: 0x8a8d92 });
  r.add('dark', podB, sub(ball(0.0405, 14, 8), { s: [0.74, 0.7, 0.5], p: [0, -0.002, -0.027] }), { c: 0x47494d });                         // dark face plate
  sensorBar(r, podB, { w: 0.044, h: 0.009, d: 0.012, p: [0, 0.008, -0.042] });
  r.add('overlay', podB, quad(REG.lens, 0.022, 0.022), { p: [0.0, -0.013, -0.0468], r: [0.3, Math.PI, 0] });
  r.node('eye', podB, [0, 0.004, -0.046]);
  r.hit(podB, 'sensor', 2, { r: 0.062 }, {});
  // ---- under-slung arc emitter
  r.add('dark', 'body', rbox(0.03, 0.08, 0.05, 0.006, 1), { p: [0, -0.085, 0.06], c: 0x8a8d92 });                                              // pylon
  const em = r.bone('emitter', 'body', [0, -0.135, 0.06]);
  r.add('dark', em, rbox(0.05, 0.04, 0.1, 0.008, 2), { p: [0, -0.012, 0.0], c: 0xa6a8ad });
  r.add('armor', em, rbox(0.054, 0.012, 0.07, 0.004, 1), { p: [0, 0.006, 0.005], c: TINT.hazard });
  for (const sx of [1, -1]) {
    r.add('joint', em, cyl(0.0055, 0.0055, 0.1, 8), { p: [sx * 0.014, -0.014, -0.085], r: [HP, 0, 0], c: 0xe8e9ec });
    for (let k = 0; k < 4; k++) r.add('joint', em, cyl(0.0095, 0.0095, 0.006, 10), { p: [sx * 0.014, -0.014, -0.056 - k * 0.02], r: [HP, 0, 0], c: TINT.brass });
  }
  r.add('dark', em, rbox(0.044, 0.014, 0.012, 0.003, 1), { p: [0, -0.014, -0.128], c: 0x6a6d72 });
  r.add('sensor', em, rbox(0.012, 0.006, 0.02, 0.002, 1), { p: [0, -0.036, 0.02] });
  cable(r, 'body', [[0.02, -0.05, 0.11], [0.032, -0.1, 0.125], [0.022, -0.146, 0.1]], { rad: 0.0045, blend: { to: em, a: [0, -0.08, 0], b: [0, -0.14, 0] } });
  r.node('muzzle0', em, [0, -0.014, -0.138]);
  flash(r, em, 0, [0, -0.014, -0.14], 0.15);
  sparks(r, 'body', 0, [0.05, 0.05, 0.02], 0.3); sparks(r, 'body', 1, [-0.12, 0.03, -0.1], 0.26); sparks(r, 'body', 2, [0, 0.02, 0.26], 0.24);
  // ---- hitboxes and debris
  r.hit('body', 'body', 1, { r: 0.17 }, { p: [0, 0, 0] });
  r.hit('body', 'body', 1, { r: 0.08 }, { p: [0, 0.01, 0.3] });
  r.hit(em, 'weapon', 1, { half: [0.035, 0.035, 0.1] }, { p: [0, -0.012, -0.04] });
  r.debris('body', 'body'); r.debris('pod', 'gimbal', 'sensor'); r.debris('emitter', 'emitter', 'weapon');
  for (let i = 0; i < 4; i++) r.debris('rotor' + i, 'rotor' + i, 'rotor');
  return r.build({ height: 0.34, radius: 0.42, groundOffset: 0.186, glow: 0.34, unitBase: 4, unitStep: 17, shield: { radii: [0.62, 0.42, 0.66], center: [0, -0.02, 0.05] } });
}

class Wasp extends Robot {
  constructor(G, bp, lib, opts) {
    super('drone', G, bp, lib, opts);
    const b = this.bones;
    this.rotors = [b.rotor0, b.rotor1, b.rotor2, b.rotor3]; this.discs = [b.disc0, b.disc1, b.disc2, b.disc3];
    this.spin = 0; this.gy = 0; this.gp = -0.2; this.ep = 0; this.ey = 0; this.pitch = 0; this.roll = 0; this.sink = 0;
    this.bones.emitter.rotation.order = 'YXZ';
  }
  pose(dt) {
    const b = this.bones, t = this.t, pw = this.power, st = this.stun;
    // rotors: spool with power, stutter when stunned, work harder when climbing out of a bank
    const stutter = st > 0.05 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 23) * Math.sin(t * 7.1)) : 1;
    this.spin = damp(this.spin, pw * lerp(1, stutter, st) * (1 + Math.min(0.35, this.speed * 0.03)), pw > 0.5 ? 5 : 1.6, dt);
    const s = this.spin, blur = smooth(0.3, 0.75, s);
    for (let i = 0; i < 4; i++) {
      const dir = i === 0 || i === 3 ? 1 : -1;
      this.rotors[i].rotation.y += dir * s * (41 + i * 1.7) * dt;
      this.discs[i].scale.setScalar(Math.max(1e-4, blur)); this.discs[i].rotation.y += dir * 2.3 * dt;
    }
    // attitude: pitch into travel and acceleration, bank into turns and strafes
    const live = pw * (1 - st);
    const pt = clamp(-(this.vf * 0.034 + this.accel * 0.014), -0.5, 0.4) * live, rt = clamp(this.turn * Math.max(1.2, this.speed) * 0.06 - this.vx * 0.05, -0.55, 0.55) * live;
    this.pitch = damp(this.pitch, pt, 5, dt); this.roll = damp(this.roll, rt, 5, dt);
    const wob = st * (0.5 + 0.5 * Math.sin(t * 3.1));
    const px = this.pitch + Math.sin(t * 2.3) * 0.012 * live + Math.sin(t * 8.7) * 0.3 * wob + this.fl.z.x * 0.55 + this.kick.x * 0.03 - (1 - pw) * 0.06;
    const rz = this.roll + Math.sin(t * 1.7 + 1) * 0.014 * live + Math.sin(t * 10.3 + 2) * 0.38 * wob - this.fl.x.x * 0.55;
    this.sink = damp(this.sink, st * 0.22, 3, dt);
    b.body.rotation.set(px, this.fl.yaw.x * 0.25 + Math.sin(t * 6.1) * 0.2 * wob, rz);
    b.body.position.set(this.fl.x.x * 0.07, (Math.sin(t * 1.9) * 0.022 + Math.sin(t * 3.3 + 1) * 0.01) * live - this.sink, this.fl.z.x * 0.07 + this.kick.x * 0.012);
    // stabilised gimbal: track the aim point, or sweep when calm
    let gy, gp;
    if (this.hasAim) {
      const ax = this.aimL.x, ay = this.aimL.y + 0.1, az = this.aimL.z + 0.15;
      gy = Math.atan2(-ax, -az); gp = Math.atan2(ay, Math.hypot(ax, az));
    } else {
      const calm = 1 - this.alert * 0.6;
      gy = Math.sin(t * 0.83) * 1.0 * calm + Math.sin(t * 0.31 + 2) * 0.4; gp = -0.28 + Math.sin(t * 0.57) * 0.16;
    }
    gy = clamp(gy, -2.5, 2.5); gp = clamp(gp, -1.35, 0.3);
    const rate = (4 + this.alert * 6) * (pw > 0.5 ? 1 - st : 0);
    this.gy = turnTo(this.gy, gy, rate, 8, dt); this.gp = turnTo(this.gp, gp, rate, 8, dt);
    b.gimbal.rotation.y = this.gy + Math.sin(t * 31) * 0.05 * st;
    b.pod.rotation.x = lerp(-0.9, this.gp - px * Math.cos(this.gy), pw) + Math.sin(t * 27) * 0.06 * st;
    // emitter elevation follows the aim; it hangs slack when the power is off
    let ep = -0.05, ey = 0;
    if (this.hasAim) {
      const ax = this.aimL.x, ay = this.aimL.y + 0.15, az = this.aimL.z - 0.06, d = Math.hypot(ax, az);
      ey = clamp(Math.atan2(-ax, -az), -0.75, 0.75); ep = clamp(Math.atan2(ay, d) - px * Math.cos(ey) + rz * Math.sin(ey), -1.0, 0.22);
    }
    this.ep = turnTo(this.ep, ep, 5 * live, 8, dt); this.ey = turnTo(this.ey, ey, 5 * live, 8, dt);
    b.emitter.rotation.y = this.ey * pw;                                // the emitter slews 43 degrees either side on its pylon
    b.emitter.rotation.x = lerp(-0.35, this.ep, pw) + this.rc[0].x * 0.006;
    b.emitter.position.z = 0.06 + this.rc[0].x * 0.0016;
  }
}

/** Blueprint builder and class for createRobot(). */
export default { build, create: (G, bp, lib, opts) => new Wasp(G, bp, lib, opts) };
