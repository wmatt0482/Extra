// First-person camera feel: head bob, landing dip, strafe roll, damage flinch, recoil, sprint and aim FOV.
// The motor owns where the feet are; this owns how the view sits on top of them.
import * as THREE from 'three';
import { MOVE } from './motor.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RAD = Math.PI / 180;
/** Step length in metres at a given ground speed (drives bob phase and footsteps). */
export function stepLength(speed, crouched) {
  if (crouched) return 1.05;
  return 1.55 + 0.75 * clamp((speed - MOVE.walk) / (MOVE.sprint - MOVE.walk), -0.4, 1);
}

/** @param {object} G */
export function createCameraRig(G) {
  const rig = {
    bobPhase: 0, bobAmp: 0, bobX: 0, bobY: 0,
    dipY: 0, dipV: 0,                       // landing spring (metres)
    roll: 0, lean: 0,
    flinchP: 0, flinchR: 0, flinchPV: 0, flinchRV: 0,
    recoilP: 0, recoilY: 0, recoilTP: 0, recoilTY: 0,   // current and target view punch (radians)
    fov: 0, fovKick: 0, down: 0, recoilHold: 0,
    eye: new THREE.Vector3(), forward: new THREE.Vector3(0, 0, -1), pitchOut: 0, yawOut: 0,
    /** Landing or jump impulse: negative pushes the view down. */
    impulse(v) { rig.dipV += v; },
    /** View punch from damage. side: -1 left .. 1 right, strength 0..1. */
    flinch(side, strength) { rig.flinchRV += side * strength * 1.6; rig.flinchPV += (0.5 + Math.random() * 0.5) * strength * 1.4 * (Math.random() < 0.75 ? 1 : -1); },
    /** Weapon recoil: radians up and sideways. Recovers on its own. */
    addRecoil(up, side) { rig.recoilTP = clamp(rig.recoilTP + up, -0.02, 0.2); rig.recoilTY = clamp(rig.recoilTY + side, -0.09, 0.09); rig.recoilHold = 0.14; },
    reset() { rig.dipY = rig.dipV = rig.roll = rig.flinchP = rig.flinchR = rig.flinchPV = rig.flinchRV = rig.recoilP = rig.recoilY = rig.recoilTP = rig.recoilTY = rig.down = rig.bobAmp = 0; },
    update,
  };

  /**
   * @param {number} dt player time step
   * @param {{ m:object, yaw:number, pitch:number, ads:number, zoom:number, alive:boolean, lateral:number, speed:number }} c
   */
  function update(dt, c) {
    const m = c.m, cam = G.camera, set = G.settings;
    const bobScale = (set.get('headBob') ?? 1) * (1 - 0.75 * c.ads);
    // bob phase follows distance actually walked, so it never slides against the ground
    const moving = m.grounded && !m.sliding && m.mode === 'walk' && c.speed > 0.6;
    if (moving) rig.bobPhase += (m.moved / stepLength(c.speed, m.crouched)) * Math.PI;
    else if (m.mode === 'ladder') rig.bobPhase += (Math.abs(m.vel.y) * dt / 0.55) * Math.PI;
    rig.bobAmp = damp(rig.bobAmp, moving ? clamp(c.speed / MOVE.walk, 0.3, 1.7) : m.mode === 'ladder' && Math.abs(m.vel.y) > 0.3 ? 0.7 : 0, moving ? 9 : 7, dt);
    const sprintK = clamp((c.speed - MOVE.walk) / (MOVE.sprint - MOVE.walk), 0, 1);
    const ay = (0.026 + 0.026 * sprintK) * rig.bobAmp * bobScale, ax = (0.016 + 0.02 * sprintK) * rig.bobAmp * bobScale;
    rig.bobY = Math.sin(rig.bobPhase * 2) * ay; rig.bobX = Math.sin(rig.bobPhase) * ax;

    // landing spring
    rig.dipV += (-150 * rig.dipY - 19 * rig.dipV) * dt; rig.dipY += rig.dipV * dt;
    rig.dipY = clamp(rig.dipY, -0.42, 0.12);
    // flinch springs
    rig.flinchPV += (-190 * rig.flinchP - 16 * rig.flinchPV) * dt; rig.flinchP += rig.flinchPV * dt;
    rig.flinchRV += (-190 * rig.flinchR - 16 * rig.flinchRV) * dt; rig.flinchR += rig.flinchRV * dt;
    // recoil: the view chases the punch target, the target relaxes to zero
    rig.recoilP = damp(rig.recoilP, rig.recoilTP, 34, dt); rig.recoilY = damp(rig.recoilY, rig.recoilTY, 34, dt);
    rig.recoilHold -= dt;
    const relax = rig.recoilHold > 0 ? 1.6 : 8;        // sustained fire climbs; the view settles once the trigger rests
    rig.recoilTP = damp(rig.recoilTP, 0, relax, dt); rig.recoilTY = damp(rig.recoilTY, 0, relax, dt);
    // roll: lean into strafes, into slides and through a pull-up
    let rollT = -clamp(c.lateral / MOVE.sprint, -1, 1) * 1.5 * RAD * (1 - 0.6 * c.ads);
    if (m.sliding) rollT += 2.6 * RAD;
    if (m.mode === 'mantle') rollT += Math.sin(m.mantleT * Math.PI) * 2.2 * RAD;
    rig.roll = damp(rig.roll, rollT, 9, dt);
    rig.down = damp(rig.down, c.alive ? 0 : 1, c.alive ? 6 : 3.2, dt);

    const mantleDip = m.mode === 'mantle' ? Math.sin(m.mantleT * Math.PI) : 0;
    const eyeH = m.height - MOVE.eyeBelowTop;
    let y = m.pos.y + eyeH - m.stepLag + rig.dipY + rig.bobY - mantleDip * 0.1;
    y -= rig.down * (eyeH - 0.42);
    const pitch = c.pitch + rig.recoilP + rig.flinchP * 0.06 + Math.sin(rig.bobPhase * 2 + 0.7) * 0.0026 * rig.bobAmp * bobScale - mantleDip * 0.09 - rig.down * 0.25;
    const yaw = c.yaw + rig.recoilY;
    const roll = rig.roll + rig.flinchR * 0.05 + rig.bobX * 0.35 + rig.down * 0.9;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    rig.eye.set(m.pos.x + cy * rig.bobX, y, m.pos.z - sy * rig.bobX);
    rig.pitchOut = pitch; rig.yawOut = yaw;
    const cp = Math.cos(pitch);
    rig.forward.set(-sy * cp, Math.sin(pitch), -cy * cp);
    if (cam) {
      cam.rotation.order = 'YXZ';
      cam.position.copy(rig.eye);
      cam.rotation.set(pitch, yaw, roll);
    }

    // field of view: sprint kick out, aim zoom in
    const base = set.get('fov') ?? G.gfx?.baseFov ?? 80;   // settings are the source of truth: setFov may move gfx.baseFov
    const kickT = (m.sliding ? 7 : m.sprinting && c.speed > MOVE.walk ? 5.5 * sprintK : 0) * (1 - c.ads);
    rig.fovKick = damp(rig.fovKick, kickT, m.sliding ? 10 : 6.5, dt);
    const target = base * (1 + (c.zoom - 1) * c.ads) + rig.fovKick;
    if (!rig.fov) rig.fov = target;
    rig.fov = Math.abs(target - rig.fov) < 0.01 ? target : damp(rig.fov, target, 22, dt);
    if (G.gfx?.setFov && Math.abs((rig._sent ?? 0) - rig.fov) > 0.015) { rig._sent = rig.fov; G.gfx.setFov(rig.fov); }
  }
  return rig;
}
