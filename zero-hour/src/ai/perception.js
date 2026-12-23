// What a machine knows: sight (cone + line of sight + a detection meter) and hearing ('noise' events).
//
// The meter `e.aware` runs 0..1. It fills while the player is in the cone with a clear line, faster when
// close, sprinting or carrying a lit flashlight, slower when crouched, still, in the dark or at the edge of
// the cone; it drains when the player is out of sight. At 1 the machine has seen the player (`e.sees`).
// Past 0.35 it becomes suspicious and will come and look. Brains read e.sees, e.vis, e.aware, e.lkp, e.heard*.
import * as THREE from 'three';

const _eye = new THREE.Vector3(), _p = new THREE.Vector3();
const RAD = Math.PI / 180;

/** @param {object} A shared AI context */
export function createPerception(A) {
  const G = A.G;
  let lightT = -1, light = 1, torch = false, shotT = -1;

  /** 0.55 (dark, unlit) .. 1 (lit): how well the player can be seen where they stand. Cached for a moment. */
  function ambient() {
    if (A.now - lightT < 0.4 && A.now >= lightT) return light;
    lightT = A.now;
    const tod = G.gfx?.timeOfDay;
    light = tod === 'night' ? 0.6 : tod === 'dusk' ? 0.85 : 1;
    const t = A.target;
    try {
      const z = G.world?.zoneAt?.(t.pos);
      const name = typeof z === 'string' ? z : z?.power ?? z?.zone ?? z?.id ?? z?.name;
      if (name && G.world?.powered?.(name)) light = Math.max(light, 0.95);
    } catch { /* world not ready */ }
    const f = t.isPlayer && t.ref === G.player ? G.viewmodel?.flashlight : t.ref?.flashlight;
    torch = !!(f && (f === true || f.on || f.enabled || f.visible || f.active));
    return light;
  }
  /** Clear line from a unit's sensor to the target's head or chest. */
  function lineTo(e, t) {
    _eye.set(e.pos.x, e.pos.y + e.cfg.eye, e.pos.z);
    _p.set(t.pos.x, t.pos.y + t.eyeY, t.pos.z);
    if (G.physics.lineOfSight(_eye, _p)) return true;
    _p.y = t.pos.y + t.aimY * 0.7;
    return G.physics.lineOfSight(_eye, _p);
  }

  function hearOne(e, pos, radius, kind, strong) {
    if (!e.alive || e.friendly || e.stunT > 0) return;
    const r = radius * e.cfg.hear, d2 = e.pos.distanceToSquared(pos);
    if (d2 > r * r) return;
    if (d2 > (r * 0.55) ** 2) {                       // the outer part of a noise does not carry through walls
      _eye.set(e.pos.x, e.pos.y + e.cfg.eye, e.pos.z); _p.set(pos.x, pos.y + 0.6, pos.z);
      if (!G.physics?.lineOfSight(_eye, _p)) return;
    }
    if (e.heardT > A.now - 0.3 && e.heardStrong && !strong) return;
    e.heardPos.copy(pos); e.heardT = A.now; e.heardKind = kind; e.heardStrong = strong; e.heardNew = true;
  }

  const perception = {
    lineTo,
    /** The light factor at the player (0.55..1) and whether their flashlight is on. */
    light: () => ({ light: ambient(), torch }),
    /**
     * Update one unit's view of its target. Called from the brain's think step.
     * Sets e.vis (raw: in cone with a clear line), e.sees (identified), e.aware, e.lkp / e.lkpVel / e.seenT.
     */
    tick(e, dt) {
      const t = e.target, cfg = e.cfg;
      if (!t || !t.alive || !G.physics || A.blind) { e.vis = e.sees = false; if (e.state !== 'combat') e.aware = Math.max(0, e.aware - 0.4 * dt); return; }
      const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, dy = t.pos.y + t.aimY - (e.pos.y + cfg.eye);
      const flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
      const engaged = e.state === 'combat' || e.state === 'search' || e.state === 'alert';
      const amb = t.isPlayer ? ambient() : 1, lit = t.isPlayer && torch;
      const range = cfg.sight * (lit ? Math.max(amb, 1) * 1.15 : 0.55 + 0.45 * amb) * (engaged ? 1.2 : 1);
      let vis = false, edge = 1;
      e.tdist = dist;
      if (dist <= range) {
        const look = e.lookYaw;
        let off = Math.atan2(-dx, -dz) - look; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
        const fov = (engaged ? Math.max(cfg.fov, 110) : cfg.fov) * RAD;
        const pitchOk = cfg.fly || cfg.fixed || engaged || Math.abs(Math.atan2(dy, flat)) < 1.05;
        const close = dist < (t.crouched ? 1.5 : 2.8);                         // close enough to sense without looking
        if ((off <= fov && pitchOk) || close || !t.isPlayer) { vis = lineTo(e, t); if (off > fov * 0.7 && !close) edge = 0.6; }   // machines sense each other all round
      }
      e.vis = vis;
      if (!t.isPlayer) {                                                       // machine against machine: no stealth
        e.sees = vis; if (vis) { e.aware = 1; e.seenT = A.now; e.lkp.copy(t.pos); e.lkpVel.copy(t.vel); e.hasLkp = true; }
        return;
      }
      if (vis) {
        e.visT = A.now;
        let rate = 1 / (0.22 + 2.4 * Math.pow(dist / range, 1.25));
        const speed = Math.hypot(t.vel.x, t.vel.z);
        rate *= t.sprinting ? 1.5 : speed < 0.4 ? 0.8 : 1;
        if (t.crouched) rate *= 0.5;
        rate *= lit ? 1.7 : 0.45 + 0.55 * amb;
        rate *= edge * A.diff.detect;
        if (engaged) rate *= 5;
        e.aware = Math.min(1, e.aware + rate * dt);
        e.glimpse.copy(t.pos); e.glimpseT = A.now;
        if (e.aware >= 1) { e.sees = true; e.seenT = A.now; e.lkp.copy(t.pos); e.lkpVel.copy(t.vel); e.hasLkp = true; }
        else e.sees = false;
      } else {
        e.sees = false;
        if (!engaged && A.now - e.visT > 1) e.aware = Math.max(0, e.aware - 0.22 * dt);
      }
    },
    /** A noise happened: every unit in earshot notes it. */
    hear(pos, radius, kind, source) {
      const strong = kind === 'shot' || kind === 'explosion' || kind === 'impact';
      if (kind === 'shot') shotT = A.now;
      if (A.blind) return;                                                  // a cutscene is playing: nobody reacts
      for (let i = 0; i < A.list.length; i++) {
        const e = A.list[i];
        if (source === 'enemy' && e.state === 'combat') continue;
        hearOne(e, pos, radius, kind, strong);
      }
    },
    /** Time of the last 'shot' noise (so a weapon:fire without its own noise event still gets heard once). */
    get lastShotT() { return shotT; },
  };
  return perception;
}
