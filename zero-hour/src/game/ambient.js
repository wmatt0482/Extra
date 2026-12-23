// Ambient activity in free roam: light patrols in districts that are not secured yet, so the world stays alive
// between missions without swarming the player. Uses the kit's spawn points named `ambient.<zone>`
// (G.world.spawns). A zone counts as secured once its power is back (flag power.<zone>).
// Rules: nothing during missions or the reboot; one small patrol per unsecured zone; a hard cap across the district;
// spawn only far from the player and out of sight; a long pause after a patrol is cleared; never add to a fight.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';
import { playerPos, normalizeSpawn } from './lib.js';

const POWER_ZONES = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'];
const ZONES = [...POWER_ZONES, 'underground'];
/** The flag that says a zone is secured. The tunnels have no power zone of their own: they go quiet with Helix Control. */
const secureFlag = (zone) => 'power.' + (zone === 'underground' ? 'control' : zone);
export const AMBIENT = { cap: 5, minDist: 38, maxDist: 150, respawn: 80, spacing: 20, tick: 1.5 };
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export function createAmbient(C) {
  const G = C.G;
  let t = 0, graceT = 0, zi = 0, lastSpawn = -1e9, cache = {}, zones = null, rnd = mulberry32(4242);
  const cooldown = {}, had = {};

  function zoneList() {
    if (zones) return zones;
    zones = ZONES.slice();
    if (G.state.arena) zones.push('arena');
    return zones;
  }
  function entries(zone) {
    if (cache[zone]) return cache[zone];
    const out = [];
    for (const e of G.world?.spawns?.('ambient.' + zone) || []) { const n = normalizeSpawn(G, e); if (n) out.push(n); }
    return (cache[zone] = out);
  }
  function totalAlive() { let n = 0; for (const z of zoneList()) n += G.enemies.alive('ambient.' + z) || 0; return n; }
  function patrolSize(zone) {
    const d = G.prefs?.combat; let size = d === 'story' ? 1 : d === 'veteran' ? 3 : 2;
    if (zone === 'streets') {                                    // street patrols thin out as the district is secured
      let dark = 0; for (const z of POWER_ZONES) if (!G.flags.get(secureFlag(z))) dark++;
      size = Math.max(1, Math.round((size * dark) / POWER_ZONES.length));
    }
    return size;
  }

  const api = {
    rules: AMBIENT,
    /** Remove every ambient patrol (mission start). */
    clear() { if (!G.enemies?.clear) return; for (const z of zoneList()) { if (G.enemies.alive?.('ambient.' + z)) G.enemies.clear('ambient.' + z); had[z] = 0; } },
    /** No ambient spawns for `seconds` (after a respawn or a restore). */
    grace(seconds) { graceT = Math.max(graceT, seconds); },
    /** Forget cached spawn points (after the world is rebuilt). */
    refresh() { cache = {}; zones = null; },
    update(dt) {
      if (graceT > 0) graceT -= dt;
      t -= dt; if (t > 0) return; t = AMBIENT.tick;
      if (!G.session?.active || !G.enemies?.spawn || !G.world?.spawns || C.missions._run() || C.checkpoints.rebooting || G.player?.alive === false) return;
      const list = zoneList(), zone = list[zi++ % list.length], group = 'ambient.' + zone, now = G.time.now;
      const alive = G.enemies.alive(group) || 0;
      if (had[zone] > 0 && alive === 0) cooldown[zone] = now + AMBIENT.respawn;       // patrol cleared: leave the zone quiet for a while
      had[zone] = alive;
      const pp = playerPos(G, _p);
      if (G.flags.get(secureFlag(zone))) {                          // secured: stragglers leave when nobody is near
        if (alive) { let near = false; for (const e of G.enemies.list) if (e.group === group && e.alive !== false && e.pos.distanceToSquared(pp) < 45 * 45) near = true; if (!near) { G.enemies.clear(group); had[zone] = 0; } }
        return;
      }
      if (alive > 0 || graceT > 0 || C.combat === 'combat' || now - lastSpawn < AMBIENT.spacing || (cooldown[zone] || 0) > now) return;
      if (totalAlive() >= AMBIENT.cap) return;
      const src = entries(zone); if (!src.length) return;
      _a.copy(pp).setY(pp.y + 1.6);
      const ok = [];
      for (const e of src) {
        const d = e.pos.distanceTo(pp);
        if (d < AMBIENT.minDist || d > AMBIENT.maxDist) continue;
        _b.copy(e.pos).setY(e.pos.y + 1.2);
        if (G.physics?.ready && G.physics.lineOfSight(_a, _b)) continue;        // never pop in where the player can see
        ok.push(e);
      }
      if (!ok.length) return;
      const size = Math.min(patrolSize(zone), ok.length, AMBIENT.cap - totalAlive());
      for (let i = 0; i < size; i++) {
        const k = Math.floor(rnd() * ok.length), e = ok.splice(k, 1)[0];
        G.enemies.spawn(e.type, e.pos, { group, patrol: e.patrol, yaw: e.yaw, alert: false });
      }
      had[zone] = size; lastSpawn = now;
      G.bus.emit('ambient:patrol', { zone, size });
    },
    reset() { t = 0; graceT = 0; lastSpawn = -1e9; for (const k of Object.keys(cooldown)) delete cooldown[k]; for (const k of Object.keys(had)) delete had[k]; },
    /** Dev: state of every zone. */
    debug() { return zoneList().map((z) => ({ zone: z, secured: !!G.flags.get(secureFlag(z)), alive: G.enemies?.alive?.('ambient.' + z) || 0, points: entries(z).length, cooldown: Math.max(0, Math.round((cooldown[z] || 0) - G.time.now)) })); },
  };
  return api;
}
