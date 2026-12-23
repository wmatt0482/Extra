// WARDEN PRIME: every number of the fight. Behaviour is in fight.js and attacks.js.
// Distances in metres, times in seconds, angles in radians unless a name says otherwise.

/** Fractions of the health bar at which each stage begins (stage 1 at 1, stage 2 at 0.7, stage 3 at 0.4). */
export const STAGE_HP = [0, 1, 0.7, 0.4];
export const STAGE_NAME = ['', 'Lockdown', 'Feedback', 'Zero'];

/** Damage multipliers by hit part. A weak point only counts while its armour is open. */
export const MULT = { shell: 0.25, plate: 1.5, vent: 1.5, core: 1.7 };
/** Extra factor for an overcharged shot on an exposed weak point (on top of the weapon's own doubling). */
export const OVERCHARGE_BONUS = 1.5;

/**
 * Per difficulty. dmg scales every hit on the player; windup and rest stretch the telegraphs and the pauses;
 * settle is the share of a wind-up during which the aim still follows the player (the rest is locked, so stepping
 * aside works); exposed is how long a weak point stays open after a decrypt; reboot is how long tripped pylons
 * stay dark; back is how many of them come back; gates is how often stage 3 re-encrypts.
 */
export const DIFF = {
  story: {
    hp: 4200, dmg: 0.5, windup: 1.35, rest: 1.45, settle: 0.5, exposed: 20, reboot: 40, back: 1, gates: 1,
    walk: 1.15, advance: 1.35, turn: 0.75, volley: 4, lanes: [0, 1, 1, 1], lobs: [0, 1, 2, 2], sectorPasses: 1, sweepArc: 0.55, sweepTime: 2.1,
    drones: [0, 0, 2, 0], dronePairs: 1, mercy: 1.6,
  },
  standard: {
    hp: 9000, dmg: 1, windup: 1, rest: 1, settle: 0.6, exposed: 15, reboot: 28, back: 2, gates: 2,
    walk: 1.35, advance: 1.7, turn: 0.95, volley: 6, lanes: [0, 1, 1, 2], lobs: [0, 2, 3, 3], sectorPasses: 2, sweepArc: 0.7, sweepTime: 1.7,
    drones: [0, 0, 2, 2], dronePairs: 2, mercy: 1.35,
  },
  veteran: {
    hp: 13000, dmg: 1.35, windup: 0.8, rest: 0.68, settle: 0.72, exposed: 12, reboot: 20, back: 3, gates: 2,
    walk: 1.55, advance: 2.15, turn: 1.15, volley: 8, lanes: [0, 1, 2, 3], lobs: [0, 3, 4, 5], sectorPasses: 3, sweepArc: 0.7, sweepTime: 1.6,
    drones: [0, 0, 2, 2], dronePairs: 3, mercy: 1,
  },
};

/** No attack warns for less than this many seconds, whatever the difficulty. */
export const MIN_WINDUP = 1;

/** Attacks. windup is the readable warning at standard difficulty; dmg is per hit before the difficulty factor. */
export const ATTACK = {
  volley: { windup: 1.55, recover: 0.7, dmg: 10, speed: 20, gap: 0.14, radius: 0.16, width: 1.5, fan: 0.3, color: 0xff5a2e },
  lob: { windup: 1.0, recover: 0.6, dmg: 24, flight: 1.35, splash: 2.6, gap: 0.3, color: 0xffa02a },
  stomp: { windup: 1.1, recover: 0.9, dmg: 22, radius: 5.8, reach: 5.2, clear: 0.4, color: 0xffb020 },
  sectors: { windup: 2.3, hold: 0.9, recover: 0.7, dmg: 13, tick: 0.45, inner: 2.4, count: 8, color: 0x8478ff },
  sweep: { windup: 1.6, lock: 0.5, recover: 0.9, dmg: 26, width: 0.55, color: 0xff3a2a },
};

/** Which attacks each stage draws from (weights). The stomp is added whenever the player stands inside its reach. */
export const PLAYBOOK = [null,
  { volley: 3, lob: 2 },
  { sectors: 3, volley: 2, lob: 2 },
  { sweep: 3, volley: 2, lob: 1.5 },
];
/** Pause between attacks per stage. */
export const REST = [0, 1.35, 1.3, 0.95];
/** How close it wants to stand per stage: [too close, too far]. Stage 2 anchors in the middle of the hall. */
export const RANGE = [null, [7, 14], [0, 99], [3.0, 3.8]];
