// ROBOTS public entry (contract 5.8): createRobot(type, G) builds one Castellan machine.
//
//   const robot = createRobot('trooper', G);          // 'drone' | 'hound' | 'trooper' | 'turret' | 'aegis'
//   scene.add(robot.root);                            // root: feet on the ground (drone: airframe centre), forward = -Z
//   robot.animate(dt, { speed, turn, aim, alert });   // every frame, after moving root
//
// Robot: { type, root, height, radius, groundOffset, unit, hitboxes: [{ node, shape, radius | half, mult, part }],
//          muzzles: [Object3D] (local -Z fires), eye: Object3D, setState(name), animate(dt, input), recoil(i?),
//          flinch(dir, strength?), setShield(on), shieldHit(point), setAllegiance(a), raycast(origin, dir, max),
//          getMuzzle(i, pos, dir), onStep, destroy(opts) -> pieces, dispose() }
// Geometry, textures and surface materials are built once per type and shared by every instance.
import { library } from './materials.js';
import drone from './drone.js';
import hound from './hound.js';
import trooper from './trooper.js';
import turret from './turret.js';
import aegis from './aegis.js';

const TYPES = { drone, hound, trooper, turret, aegis };
const ALIAS = { wasp: 'drone', custodian: 'trooper', sentry: 'turret', turret_ceiling: 'turret' };
const blueprints = new Map();

/** The five machine types. */
export const ROBOT_TYPES = ['drone', 'hound', 'trooper', 'turret', 'aegis'];
/** State names setState() understands (anything else is the normal active pose). */
export const ROBOT_STATES = ['idle', 'patrol', 'attack', 'cover', 'stunned', 'offline'];

function blueprint(type, G) {
  let bp = blueprints.get(type);
  if (!bp) {
    const def = TYPES[type];
    if (!def) throw new Error(`[robots] unknown robot type "${type}"`);
    bp = def.build(library(G)); bp.type = type; blueprints.set(type, bp);
  }
  return bp;
}

/**
 * Build a robot.
 * @param {'drone'|'hound'|'trooper'|'turret'|'aegis'} type
 * @param {object} G game context (G.mats, G.vfx and G.camera are used when present)
 * @param {{ unit?: number, mount?: 'ground'|'ceiling', treadmill?: boolean }} [opts] unit: stencilled number 0..99;
 *        mount: turret only; treadmill: dev galleries (walk on the spot from the speed input)
 */
export function createRobot(type, G, opts = {}) {
  const key = ALIAS[type] || type;
  if (type === 'turret_ceiling') opts = { ...opts, mount: 'ceiling' };
  const bp = blueprint(key, G);
  return TYPES[key].create(G, bp, library(G), opts);
}

/** Build the shared geometry for some types ahead of the first spawn (each takes a few tens of milliseconds). */
export function preloadRobots(G, types = ROBOT_TYPES) { for (const t of types) blueprint(ALIAS[t] || t, G); }

/** Static numbers for a type: { height, radius, groundOffset, triangles, vertices, bones }. */
export function robotInfo(type, G) {
  const bp = blueprint(ALIAS[type] || type, G);
  return { type: bp.type, height: bp.height, radius: bp.radius, groundOffset: bp.groundOffset || 0, triangles: bp.triangles, vertices: bp.vertices, bones: bp.bones.length };
}

/** Free everything shared (blueprint geometry, textures, materials). Only for tearing the game down. */
export function disposeRobots(G) {
  for (const bp of blueprints.values()) {
    bp.geometry.dispose(); bp.overlay?.dispose();
    for (const d of bp.debris) d.geometry.dispose();
    for (const g of bp.numbers.values()) g.dispose();
  }
  blueprints.clear(); library(G).dispose();
}

export { stepDebris, clearDebris } from './debris.js';
export { SENSOR, SHIELD } from './materials.js';
