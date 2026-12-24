// G.nav: navigation for ground units (contract 5.9). The grid itself lives in nav-grid.js; this file owns
// the lifecycle (build, background fill, door updates) and the queries the rest of the game calls.
//
//   G.nav.findPath(from, to)        -> [Vector3] | null   smoothed, stays on walkable cells
//   G.nav.nearest(pos)              -> Vector3 | null
//   G.nav.randomNear(pos, r)        -> Vector3 | null     reachable on foot from pos
//   G.nav.coverNear(pos, threat, r) -> Vector3 | null     hidden from the threat, next to an obstacle
//   G.nav.reachable(a, b)           -> boolean
//
// Small worlds (the test arena) are built in full at ready(). The district is built lazily: any query builds
// the 8 m chunks it touches, and update() fills in the rest around the camera a few milliseconds per frame.
import * as THREE from 'three';
import { params, mulberry32 } from '../core/util.js';
import { createNavGrid, CELL, F_LOW, F_OPEN, DIRX, DIRZ } from './nav-grid.js';

const EAGER_AREA = 170 * 170;       // m²: below this the whole grid is built at ready()
const BG_BUDGET_MS = 2;             // background build slice per frame while playing
const BG_IDLE_MS = 9;               // ... and on the title screen, in menus and while paused
const WARM_MAX_MS = 6000;           // longest the loading screen waits for the grid
const DISTRICT = { x0: -136, z0: -158, x1: 136, z1: 148 };   // contract section 7, with the Skyway and the piers
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _eye = new THREE.Vector3();
const rtime = () => (typeof performance !== 'undefined' ? performance.now() : 0);   // build timing only

/** @param {object} G game context */
export function createNav(G) {
  let grid = null, bvhRef = null;
  const rnd = mulberry32(0x7a3f01);
  const sites = new Map();          // door id (or bump key) -> { x, y, z }
  let siteTimer = 0, siteIter = null, siteNext = null, bgRect = null, bgDone = false, bgRadius = 24, doorsShut = false;
  const cand = { n: new Int32Array(32), s: new Float32Array(32), len: 0 };

  const near = [], _nray = new THREE.Ray();          // the dynamic boxes around the site being re-tested
  function dynBlocked(ax, ay, az, bx, by, bz) {
    if (!near.length) return false;
    for (let k = 0; k < 2; k++) {
      const h = k ? 1.3 : 0.5;
      _a.set(ax, ay + h, az); _d.set(bx - ax, by - ay, bz - az);
      const len = _d.length(); _d.multiplyScalar(1 / len);
      _nray.origin.copy(_a); _nray.direction.copy(_d);
      let touch = false; for (const d of near) { const p = _nray.intersectBox(d.box, _b); if (p && p.distanceTo(_a) < len) { touch = true; break; } }
      if (!touch) continue;                          // the full raycast only decides whether a wall stands in front of the door
      const hit = G.physics.raycast(_a, _d, len);
      if (hit && hit.dynamic) return true;
    }
    return false;
  }
  function recheckSite(s) {
    if (grid) G.physics.dynamicsNear(_b.set(s.x, s.y, s.z), 6.5, near);
    const changed = grid ? grid.recheck(s.x, s.y, s.z, 3, dynBlocked) : 0;
    if (changed) doorsShut = grid.blockedLinks > 0;
    if (changed) { nav.doorVersion++; G.bus.emit('nav:changed', { pos: _b.set(s.x, s.y, s.z) }); }
    return changed;
  }
  function onDoor(p) {
    if (!p || !p.pos) return;
    const s = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    sites.set('door:' + (p.id ?? `${Math.round(s.x)},${Math.round(s.z)}`), s);
    recheckSite(s);
  }

  const nav = {
    /** True once build() has a grid. */
    ready: false,
    /** Bumped on every rebuild: node ids from an older version are invalid. */
    version: 0,
    /** Bumped whenever a door changes which links are open: paths should be re-planned. */
    doorVersion: 0,
    /** The low-level grid (see nav-grid.js). AI movement uses it directly. */
    grid: null,
    /** Last build report: { ms, nodes, chunks, chunksTotal, eager, area }. */
    info: null,
    CELL,

    /**
     * (Re)build from the current collision BVH. Call again after G.physics.build() changed the world
     * (update() also notices a new BVH on its own).
     * @returns {{ ms:number, nodes:number, chunks:number, chunksTotal:number, eager:boolean, area:number } | null}
     */
    build() {
      const phys = G.physics, bvh = phys?.bvh, geo = phys?.geometry;
      if (!bvh || !geo) { grid = nav.grid = null; nav.ready = false; bvhRef = null; return null; }
      const t0 = rtime();
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox, surf = geo.attributes.surf;
      const bounds = { x0: bb.min.x, z0: bb.min.z, x1: bb.max.x, z1: bb.max.z };
      const area = (bounds.x1 - bounds.x0) * (bounds.z1 - bounds.z0);
      grid = nav.grid = createNavGrid(bvh, {
        top: bb.max.y + 0.5, bottom: bb.min.y - 0.5, bounds,
        surfAt: surf ? (v) => surf.getX(v) : null, skipSurf: (phys.SURFACES || []).indexOf('water'),
      });
      bvhRef = bvh; sites.clear(); doorsShut = false;
      const eager = area <= EAGER_AREA || params.has('naveager');
      if (eager) grid.buildAll();
      bgDone = eager; bgRadius = 24;
      bgRect = { x0: Math.max(bounds.x0, DISTRICT.x0), z0: Math.max(bounds.z0, DISTRICT.z0), x1: Math.min(bounds.x1, DISTRICT.x1), z1: Math.min(bounds.z1, DISTRICT.z1) };
      nav.version++; nav.ready = true;
      nav.info = { ms: Math.round((rtime() - t0) * 10) / 10, ...grid.stats, eager, area: Math.round(area) };
      G.bus.emit('nav:built', nav.info);
      return nav.info;
    },

    /** Background work: finish the grid around the camera, then the district; re-test known doors. */
    tick(dt) {
      if (G.physics?.bvh !== bvhRef) { nav.build(); return; }
      if (!grid) return;
      if (!bgDone) nav.warm(G.state?.mode === 'play' || G.state?.mode === 'cutscene' ? BG_BUDGET_MS : BG_IDLE_MS);
      // one known door per tick, each about every two seconds
      if (sites.size && (siteTimer += dt) * sites.size > 2) { siteTimer = 0; if (!siteIter || (siteNext = siteIter.next()).done) { siteIter = sites.values(); siteNext = siteIter.next(); } if (!siteNext.done) recheckSite(siteNext.value); }
    },

    /**
     * Build as much of the unbuilt grid as fits in `budgetMs`: around the player first, then the rest of the district.
     * Paths work before this finishes (missing chunks are built on demand); this only removes the on-demand cost.
     * @returns {boolean} true when the district is fully built
     */
    warm(budgetMs = BG_BUDGET_MS) {
      if (!grid) return false;
      if (bgDone) return true;
      const c = G.player?.pos || G.camera?.position;
      if (c && bgRadius <= 96) { if (grid.prebuild(c.x, c.z, bgRadius, budgetMs)) bgRadius += 24; }
      else if (grid.buildRect(bgRect.x0, bgRect.z0, bgRect.x1, bgRect.z1, budgetMs)) { bgDone = true; nav.info = { ...nav.info, ...grid.stats, backgroundDone: true }; }
      return bgDone;
    },

    /** Node id nearest to a position, or -1. size: 0 small (hound), 1 standard, 2 large (aegis). */
    node(pos, radius = 3, size = 1) { return grid ? grid.nearest(pos.x, pos.y, pos.z, radius, size) : -1; },

    /**
     * Shortest walkable route. Waypoints are corner points only (string-pulled), first = `from`, last = `to`
     * snapped onto the grid. Returns null when either end is off the grid or there is no route.
     * @param {THREE.Vector3} from @param {THREE.Vector3} to
     * @param {{ size?:number, snap?:number, maxNodes?:number, partial?:boolean, weight?:number }} [opts] partial: when the
     *        search fails or its budget runs out, return the route to the closest point reached (array gets
     *        `.partial = true`); weight: heuristic weight (default 1.12; larger is greedier and cheaper)
     * @returns {THREE.Vector3[] | null}
     */
    findPath(from, to, opts = {}) {
      if (!grid) return null;
      const size = opts.size ?? 1, snap = opts.snap ?? 2.5;
      const a = grid.nearest(from.x, from.y, from.z, snap, size), b = grid.nearest(to.x, to.y, to.z, snap, size);
      if (a < 0 || b < 0) return null;
      if (!opts.partial && grid.complete && !doorsShut && !grid.sameIsland(a, b)) return null;      // different islands: no search needed
      const len = grid.search(a, b, size, opts.maxNodes ?? 60000, !!opts.partial, opts.weight ?? 1.12);
      if (!len) return null;
      const P = grid.path;
      const partial = P[len - 1] !== b;
      // corner nodes: where the grid direction changes
      const corners = [0];
      let prev = -1;
      for (let i = 1; i < len; i++) {
        const dir = (Math.round((grid.x(P[i]) - grid.x(P[i - 1])) / CELL) + 1) * 3 + Math.round((grid.z(P[i]) - grid.z(P[i - 1])) / CELL) + 1;
        if (i > 1 && dir !== prev) corners.push(i - 1);
        prev = dir;
      }
      if (len > 1) corners.push(len - 1);
      // string pulling: skip corners while a straight walk over open cells exists
      const out = [new THREE.Vector3(from.x, grid.y(a), from.z)];
      let k = 1, anchor = P[0];
      while (k < corners.length) {
        let far = k;
        const stop = Math.min(corners.length - 1, k + 48);
        while (far < stop && grid.line(anchor, P[corners[far + 1]], size, true)) far++;
        anchor = P[corners[far]];
        out.push(new THREE.Vector3(grid.x(anchor), grid.y(anchor), grid.z(anchor)));
        k = far + 1;
      }
      if (!partial && Math.abs(to.x - grid.x(b)) < CELL / 2 && Math.abs(to.z - grid.z(b)) < CELL / 2) { const l = out[out.length - 1]; if (out.length > 1 || a === b) { l.x = to.x; l.z = to.z; } }
      if (out.length === 1) out.push(out[0].clone());
      if (partial) out.partial = true;
      out.nodes = len;
      return out;
    },

    /** Nearest walkable point. @param {THREE.Vector3} pos @param {{ radius?:number, size?:number }} [opts] @returns {THREE.Vector3 | null} */
    nearest(pos, opts = {}) {
      const n = nav.node(pos, opts.radius ?? 3, opts.size ?? 1);
      return n < 0 ? null : new THREE.Vector3(grid.x(n), grid.y(n), grid.z(n));
    },

    /**
     * A random point that can be walked to from `pos`, within `r` metres (and at least `opts.min` away).
     * @param {THREE.Vector3} pos @param {number} r @param {{ min?:number, size?:number, rnd?:() => number }} [opts]
     * @returns {THREE.Vector3 | null}
     */
    randomNear(pos, r, opts = {}) {
      const size = opts.size ?? 1, start = nav.node(pos, 3, size);
      if (start < 0) return null;
      const random = opts.rnd || rnd, min2 = (opts.min ?? r * 0.35) ** 2, sx = grid.x(start), sz = grid.z(start);
      let pick = start, seen = 0;
      grid.flood(start, r, size, (n) => {
        if (!(grid.flags(n) & F_OPEN) || (grid.x(n) - sx) ** 2 + (grid.z(n) - sz) ** 2 < min2) return;
        if (random() * ++seen < 1) pick = n;
      });
      return new THREE.Vector3(grid.x(pick), grid.y(pick), grid.z(pick));
    },

    /**
     * A reachable spot next to an obstacle that hides a unit standing there from `threat`.
     * The returned vector also carries `low` (true: a standing unit can still fire over the cover) and
     * `peek` (a neighbouring spot with a clear shot, or null).
     * @param {THREE.Vector3} pos searcher's feet @param {THREE.Vector3} threat the threat's feet @param {number} r search radius
     * @param {{ size?:number, prefer?:number, minThreat?:number, bearing?:number, avoid?:(node:number) => boolean, eye?:number, from?:THREE.Vector3 }} [opts]
     *        prefer: ideal distance from the threat; bearing: wanted compass angle (radians, around the threat) for flanking
     * @returns {(THREE.Vector3 & { low:boolean, peek:THREE.Vector3|null, node:number }) | null}
     */
    coverNear(pos, threat, r = 14, opts = {}) {
      const size = opts.size ?? 1, start = nav.node(pos, 3, size);
      if (start < 0 || !G.physics) return null;
      const prefer = opts.prefer ?? 13, minT2 = (opts.minThreat ?? 5) ** 2, K = cand.n.length;
      cand.len = 0;
      grid.flood(start, r, size, (n) => {
        const f = grid.flags(n);
        if (f & F_OPEN || (f & F_LOW && size > 0)) return;
        const x = grid.x(n), z = grid.z(n), tx = threat.x - x, tz = threat.z - z, dT2 = tx * tx + tz * tz;
        if (dT2 < minT2 || Math.abs(grid.y(n) - threat.y) > 6) return;
        const dT = Math.sqrt(dT2);
        let facing = false;
        for (let d = 0; d < 4; d++) if (grid.step(n, d) < 0 && (DIRX[d] * tx + DIRZ[d] * tz) / dT > 0.3) { facing = true; break; }
        if (!facing || opts.avoid?.(n)) return;
        let score = Math.hypot(x - pos.x, z - pos.z) + Math.abs(dT - prefer) * 0.6;
        if (opts.bearing != null) { let da = Math.atan2(x - threat.x, z - threat.z) - opts.bearing; da = Math.atan2(Math.sin(da), Math.cos(da)); score += Math.abs(da) * 5; }
        // keep the K best, sorted
        let i;
        if (cand.len < K) i = cand.len++;
        else if (score >= cand.s[K - 1]) return;
        else i = K - 1;
        while (i > 0 && cand.s[i - 1] > score) { cand.s[i] = cand.s[i - 1]; cand.n[i] = cand.n[i - 1]; i--; }
        cand.s[i] = score; cand.n[i] = n;
      }, 5000);
      _eye.set(threat.x, threat.y + (opts.eye ?? 1.55), threat.z);
      const los = (n, h) => G.physics.lineOfSight(_eye, _a.set(grid.x(n), grid.y(n) + h, grid.z(n)));
      for (let i = 0; i < cand.len; i++) {
        const n = cand.n[i];
        if (los(n, 0.55) || los(n, 1.0)) continue;
        const low = los(n, 1.6);
        let peek = -1;
        if (!low) for (let d = 0; d < 4 && peek < 0; d++) { const m = grid.step(n, d); if (m >= 0 && grid.passable(m, size) && los(m, 1.4)) peek = m; }
        if (!low && peek < 0 && opts.needShot !== false) continue;
        const v = new THREE.Vector3(grid.x(n), grid.y(n), grid.z(n));
        v.low = low; v.node = n;
        v.peek = peek >= 0 ? new THREE.Vector3(grid.x(peek), grid.y(peek), grid.z(peek)) : null;
        return v;
      }
      return null;
    },

    /** True when a ground unit can walk from a to b. @param {THREE.Vector3} a @param {THREE.Vector3} b @param {{ size?:number, maxNodes?:number }} [opts] */
    reachable(a, b, opts = {}) {
      if (!grid) return false;
      const size = opts.size ?? 1, na = nav.node(a, 2.5, size), nb = nav.node(b, 2.5, size);
      if (na < 0 || nb < 0) return false;
      if (na === nb) return true;
      const same = grid.sameIsland(na, nb);
      if (!same && grid.complete) return false;
      if (same && !doorsShut) return true;
      return grid.search(na, nb, size, opts.maxNodes ?? 30000, false) > 0;
    },

    /** A unit walked into a dynamic blocker here: re-test the links around it and remember the spot. */
    blockAt(pos) {
      const s = { x: pos.x, y: pos.y, z: pos.z };
      sites.set(`bump:${Math.round(s.x / 2)},${Math.round(s.y / 3)},${Math.round(s.z / 2)}`, s);
      return recheckSite(s);
    },
    /** Re-test every known door site now. */
    refreshDoors() { let c = 0; for (const s of sites.values()) c += recheckSite(s); return c; },
  };

  G.bus.on('door:opened', onDoor);
  G.bus.on('door:closed', onDoor);
  return nav;
}

export default {
  name: 'nav', always: true,
  init(G) { G.nav = createNav(G); },
  async ready(G) {
    if (G.dev && params.has('aitest')) {
      try { (await import('../dev/ai-annex.js')).build(G); } catch (e) { console.warn('[nav] test annex not loaded', e); }
    }
    let info = G.nav.build();
    if (info && !info.eager && !params.has('navlazy')) {
      // a big world: fill the grid in slices while the loading screen is still up (real time: this is not gameplay)
      const t0 = rtime();
      while (!G.nav.warm(30) && rtime() - t0 < WARM_MAX_MS) await new Promise((r) => setTimeout(r, 0));
      info = G.nav.info = { ...G.nav.info, ...G.nav.grid.stats, warmMs: Math.round(rtime() - t0) };
    }
    if (G.dev && info) console.info(`[nav] ${info.eager ? 'built' : info.backgroundDone ? 'built in slices' : 'partly built, the rest follows in the background'} in ${info.warmMs ?? info.ms} ms: ${info.nodes} nodes, ${info.chunks}/${info.chunksTotal} chunks, ${info.area} m²`);
    if (G.dev && (params.has('navdebug') || params.has('aidebug'))) {
      try { (await import('../dev/ai-debug.js')).install(G); } catch (e) { console.warn('[nav] debug helper not loaded', e); }
    }
  },
  update(dt, G) { G.nav.tick(dt); },
};
