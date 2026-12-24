// G.kit: the building kit every sector uses (docs/CONTRACTS.md 5.6; the sector builders' guide is docs/KIT.md).
// Builders write into per-material, per-chunk batches; kit.finalize() merges them into a few hundred meshes,
// instances the asset models, registers collision and starts the runtime side (lights, doors, particles).
import * as THREE from 'three';
import { createCore, F, CHUNK, yawOf, fwd } from './kit/core.js';
import { installMaterials, POWER_ZONES } from './kit/materials.js';
import { installSolids, STOREY, DOOR_W, DOOR_H, KERB, LOT } from './kit/solids.js';
import { installBuildings, FACADES } from './kit/buildings.js';
import { installProps } from './kit/props.js';
import { installDetail, LIGHT_KINDS, EMITTER_KINDS } from './kit/detail.js';
import { installGameplay } from './kit/gameplay.js';
import { installStreet, SIGNAL } from './kit/street.js';
import { createFx } from './kit/fx.js';
import { createCuller } from './kit/cull.js';

const DETAIL_RANGE = { low: 45, medium: 65, high: 90, ultra: 130 };
const _cam = new THREE.Vector3(), _fwd = new THREE.Vector3(), _to = new THREE.Vector3();

/** Build the kit API for a game context. */
export function createKit(G) {
  const core = createCore(G);
  installMaterials(core);
  const kit = {
    core, F, CHUNK, STOREY, DOOR_W, DOOR_H, KERB, LOT, FACADES, LIGHT_KINDS, EMITTER_KINDS, POWER_ZONES, SIGNAL, yawOf, fwd,
    /** Root group of everything the kit built (added to G.scene by finalize). */
    root: core.root, reg: core.reg, finalized: false,
  };
  installSolids(kit, core); installBuildings(kit, core); installProps(kit, core); installDetail(kit, core); installGameplay(kit, core); installStreet(kit, core);
  const fx = createFx(core); kit.fx = fx;
  const cull = kit.cull = createCuller(core, G);
  core.reg.powerZones = POWER_ZONES;

  // ---- frames and helpers for builders ---------------------------------------------------------------
  /** Enter a local frame { pos, rotY, scale }: everything built until pop() is placed relative to it. */
  kit.push = core.push;
  kit.pop = core.pop;
  /** Run fn inside a local frame: kit.at({ pos:[x, y, z], rotY:90 }, () => { ... }). */
  kit.at = core.at;
  /** Seeded random generator: const rnd = kit.rng('my-seed'); rnd() -> [0, 1). */
  kit.rng = core.rng;
  /** Resolve a material spec ('name' or { name, color, ... }) to the kit's record { mat, tile, surface }. */
  kit.mat = core.mat;
  /** Local point -> world [x, y, z] in the current frame. */
  kit.toWorld = core.P;
  /** Build a sector: sets the default power zone for its lights and windows while fn runs. */
  kit.sector = (id, fn) => { const prev = core.sector; core.sector = id; try { return fn(); } finally { core.sector = prev; } };
  /** Extra collision without visible geometry (blockers, simplified hulls). pos = centre of base. */
  kit.collider = (o) => { const [w, h, d] = o.size; core.colBox(o.pos[0], o.pos[1] + h / 2, o.pos[2], w, h, d, yawOf(o.rotY || 0) * Math.PI / 180, o.surface || 'concrete'); };
  /** Per-frame callback for a sector's own animated machinery: fn(dt, G). Keep it allocation-free. */
  kit.onUpdate = (fn) => { core.reg.updaters.push(fn); };
  /** A Group for moving objects built by hand (fans, cranes). Parented under the district root. */
  kit.dynamic = (fn) => { const g = core.capture(fn); core.dynamic.add(g); return g; };

  // ---- finalize ----------------------------------------------------------------------------------------
  let detailMeshes = [], detailT = 0, flagsDirty = false, usePoll = false, pollTarget = null, stats = { meshes: 0, triangles: 0, instancedDraws: 0, collisionTris: 0 };
  /**
   * Merge, instance, register collision, build physics and start the runtime side. Called once by G.world.build().
   * @param {(p:number, text?:string) => void} [onProgress]
   */
  kit.finalize = async (onProgress = () => {}) => {
    for (const fn of core.reg.late) fn();
    onProgress(0.1, 'Merging geometry');
    const merged = core.finalizeMeshes();
    onProgress(0.4, 'Placing props');
    const draws = await core.finalizeInstances();
    core.buildIndicators(); core.buildBreakables();
    onProgress(0.7, 'Building collision');
    const colTris = core.flushCollision();
    G.physics?.build();
    onProgress(0.85, 'Lighting the streets');
    fx.build();
    for (const def of core.reg.interact) { if (def.auto) continue; if (G.interact?.add) def.handle = G.interact.add(def); else usePoll = true; }
    core.root.updateMatrixWorld(true);
    if (!new URLSearchParams(location.search).has('nocull')) cull.build();      // dev: ?nocull draws everything in the frustum
    core.root.traverse((o) => { if (o.isMesh && o.userData.detail) detailMeshes.push(o); });
    (G.scene || G.gfx?.scene)?.add(core.root);
    core.syncFlags(true);
    stats = { meshes: merged.meshes, triangles: merged.triangles, instancedDraws: draws, collisionTris: colTris };
    kit.finalized = true;
    onProgress(1);
    return stats;
  };
  /** Build statistics: { meshes, triangles, instancedDraws, collisionTris, lights, glows, pools, particles }. */
  kit.stats = () => ({ ...stats, ...fx.stats(), detailMeshes: detailMeshes.length });

  // ---- runtime ---------------------------------------------------------------------------------------------
  G.bus.on('flag', ({ key }) => { if (typeof key === 'string' && /^(door|terminal|cache|log|power|broken)\./.test(key)) flagsDirty = true; });
  G.bus.on('flags:restored', () => { if (!kit.finalized) return; core.syncFlags(true); fx.resync(); });
  G.bus.on('interact:denied', ({ id }) => { if (typeof id === 'string' && id.startsWith('door:')) { const d = core.reg.doors.get(id.slice(5)); if (d && !d.isOpen) G.bus.emit('door:locked', { id: d.id, pos: d.pos }); } });
  G.bus.on('hit:world', (e) => { if (e?.point && core.reg.breakables.length) core.hitBreakables(e.point, e.damage ?? 1); });

  /** Per-frame work (called by the kit system). */
  kit.update = (dt) => {
    if (!kit.finalized) return;
    const cam = G.camera; if (cam) cam.getWorldPosition(_cam);
    const pp = G.player?.pos || (cam ? _cam : null);
    if (flagsDirty) { flagsDirty = false; core.syncFlags(false); }
    core.updateDoors(dt, pp); core.updateCaches(dt);
    fx.update(dt, cam ? _cam : null);
    for (const fn of core.reg.updaters) fn(dt, G);
    cull.update(dt);
    detailT -= dt;
    if (detailT <= 0 && cam) {
      detailT = 0.3; const range = DETAIL_RANGE[G.gfx?.quality] || DETAIL_RANGE.high;
      for (const m of detailMeshes) { const s = m.boundingSphere || m.geometry.boundingSphere; m.visible = s.center.distanceTo(_cam) - s.radius < range * (m.userData.detailScale || 1); }
    }
    if (usePoll && cam && G.input) {                // no G.interact system: a minimal look-and-press fallback for dev
      cam.getWorldDirection(_fwd); let best = null, bs = 0.86;
      for (const d of core.reg.interact) { if (d.auto || d.enabled === false) continue; _to.copy(d.pos).sub(_cam); const dist = _to.length(); if (dist > (d.radius || 2.4)) continue; const s = _to.multiplyScalar(1 / (dist || 1)).dot(_fwd); if (s > bs) { bs = s; best = d; } }
      pollTarget = best;
      if (best && G.input.pressed?.('interact')) { const lock = typeof best.locked === 'function' ? best.locked() : best.locked; if (lock) G.bus.emit('interact:denied', { id: best.id }); else best.onUse?.(best, G); }
    }
  };
  /** Dev fallback target when there is no G.interact system (null otherwise). */
  kit.pollTarget = () => pollTarget;
  kit.dispose = () => { core.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); core.root.removeFromParent(); core.disposeMaterials(); fx.dispose(); };
  return kit;
}

export default {
  name: 'kit',
  always: true,
  init(G) { G.kit = createKit(G); },
  update(dt, G) { G.kit.update(dt); },
};
