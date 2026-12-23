// Tuning tables for the five Castellan machines and the three combat difficulties. Numbers only: behaviour
// lives in brain.js / tactics.js. Standard hp / damage follow contract 5.9.
//   size: nav class (0 fits low gaps, 1 standard, 2 needs wide clearance)
//   sight (m), fov (half angle, degrees), hear (multiplier on a noise radius)
//   weapon: speed (m/s), spread (degrees of aim error at standard), windup (s of readable telegraph before firing)

/** @typedef {{ hp:number, dmg:number, radius:number, height:number, eye:number, aimY:number, size:number, fly?:boolean, fixed?:boolean,
 *   walk:number, run:number, accel:number, turn:number, sight:number, fov:number, hear:number, react:number, weapon:object }} TypeCfg */
export const TYPES = {
  drone: {
    name: 'Wasp', hp: 40, dmg: 6, radius: 0.5, height: 0.6, eye: 0.1, aimY: 0.1, size: 1, fly: true,
    walk: 3.4, run: 7.5, accel: 14, turn: 5.5, sight: 42, fov: 70, hear: 1.0, react: 0.5,
    hover: 3.3, orbit: [8, 13],
    weapon: { kind: 'bolt', speed: 30, burst: 3, gap: 0.16, windup: 0.6, cooldown: [1.7, 2.7], spread: 2.6, range: 28, color: 0xff6a3c, radius: 0.07 },
  },
  hound: {
    name: 'Hound', hp: 80, dmg: 18, radius: 0.5, height: 1.0, eye: 0.8, aimY: 0.55, size: 0,
    walk: 2.3, run: 8.0, accel: 26, turn: 9, sight: 30, fov: 65, hear: 1.35, react: 0.4,
    leap: { range: [3.2, 8.5], windup: 0.55, speed: 13, recover: 1.0, cooldown: [2.2, 3.4], hitRadius: 1.15 },
    weapon: { kind: 'melee', range: 1.7, windup: 0.4, cooldown: [1.1, 1.5], dmgScale: 0.65 },
  },
  trooper: {
    name: 'Custodian', hp: 120, dmg: 8, radius: 0.45, height: 1.9, eye: 1.7, aimY: 1.1, size: 1,
    walk: 1.7, run: 4.4, accel: 16, turn: 6, sight: 40, fov: 58, hear: 1.0, react: 0.65,
    weapon: { kind: 'bolt', speed: 42, burst: 3, gap: 0.13, windup: 0.5, cooldown: [1.5, 2.4], spread: 2.0, range: 36, color: 0xff4a2e, radius: 0.07 },
  },
  turret: {
    name: 'Sentry', hp: 100, dmg: 7, radius: 0.5, height: 1.3, eye: 1.05, aimY: 0.9, size: 1, fixed: true,
    walk: 0, run: 0, accel: 0, turn: 1.9, sight: 34, fov: 32, hear: 0.8, react: 0.3,
    sweep: { arc: 1.15, speed: 0.55 }, lock: 0.95, fireTime: 2.2,
    weapon: { kind: 'bolt', speed: 46, burst: 1, gap: 0.2, windup: 0.95, cooldown: [1.3, 1.7], spread: 1.7, range: 34, color: 0xff3a2a, radius: 0.06 },
  },
  aegis: {
    name: 'Aegis', hp: 300, dmg: 25, radius: 0.95, height: 2.6, eye: 2.2, aimY: 1.4, size: 2,
    walk: 1.15, run: 1.85, accel: 6, turn: 2.2, sight: 44, fov: 55, hear: 0.9, react: 0.9,
    shield: 160, shieldDown: 5, stomp: { range: 4.2, radius: 5, windup: 0.9, dmgScale: 0.6, cooldown: 6 },
    weapon: { kind: 'orb', speed: 17, burst: 1, gap: 0, windup: 1.1, cooldown: [2.6, 3.4], spread: 1.2, range: 40, color: 0xffa02a, radius: 0.2, splash: 3.2, lobGravity: 12 },
  },
};

/**
 * Combat difficulty (profile slice 'prefs', key `combat`). dmg and hp are the contract's multipliers; the rest
 * shape fairness: detection speed, aim error, how well shots lead a moving target, reaction and telegraph
 * times, how many machines may attack at once, movement speed, and `settle`: how much of its tracking a
 * shooter keeps in the last third of a wind-up (low = the beam locks early, so stepping aside dodges the shot).
 */
export const DIFFICULTY = {
  story:    { dmg: 0.5, hp: 0.8,  detect: 0.7, aim: 1.75, lead: 0.3,  react: 1.35, windup: 1.3,  cooldown: 1.3,  tokens: 2, leapers: 1, speed: 0.88, search: 0.8, settle: 0.3 },
  standard: { dmg: 1,   hp: 1,    detect: 1,   aim: 1,    lead: 0.75, react: 1,    windup: 1,    cooldown: 1,    tokens: 3, leapers: 2, speed: 1,    search: 1,   settle: 0.6 },
  veteran:  { dmg: 1.5, hp: 1.25, detect: 1.3, aim: 0.65, lead: 0.95, react: 0.75, windup: 0.82, cooldown: 0.8,  tokens: 5, leapers: 3, speed: 1.08, search: 1.25, settle: 0.8 },
};

/** Damage multiplier by hit part when a robot model does not provide its own. */
export const PART_MULT = { head: 2, sensor: 2, core: 1.5, body: 1, torso: 1, leg: 0.8, arm: 0.8, rotor: 1.25, base: 0.7 };

/** Model state names sent to robot.setState(), by brain state. */
export const MODEL_STATE = {
  idle: 'idle', patrol: 'patrol', suspicious: 'alert', investigate: 'search', alert: 'alert', combat: 'combat',
  search: 'search', return: 'patrol', stunned: 'stunned', destroyed: 'offline',
};
