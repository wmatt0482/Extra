// G.interact: "look at it, press E". Loads early so the kit, puzzles and missions can all register interactables.
// Each frame in play it picks the best enabled interactable near the centre of the view, exposes it as
// G.interact.target (the HUD polls it), emits 'interact:target' when it changes and runs onUse on the
// interact action: a tap, or a hold with progress when `hold` > 0.
import * as THREE from 'three';

const _eye = new THREE.Vector3(), _fwd = new THREE.Vector3(), _to = new THREE.Vector3(), _tmp = new THREE.Vector3(), _end = new THREE.Vector3();
const DEFAULT_RADIUS = 2.4;       // metres from the eye
const MAX_LOS_TRIES = 3;
const byScore = (a, b) => a._score - b._score;

function readPos(item, out) {
  let p = item.pos;
  if (typeof p === 'function') { try { p = p(item); } catch (e) { console.error(`[interact] pos() of "${item.id}" threw`, e); item.pos = null; return null; } }
  if (!p) return null;
  if (Array.isArray(p)) return out.set(p[0], p[1], p[2]);
  if (p.pos) p = p.pos;
  return typeof p.x === 'number' ? out.set(p.x, p.y, p.z) : null;
}
const text = (v, item) => { if (typeof v === 'function') { try { return v(item) || ''; } catch { return ''; } } return v || ''; };

function createInteract(G) {
  const items = [];
  const cands = [];                 // reused scratch list
  let auto = 1, current = null, progress = 0, running = false, fired = false, cooldown = 0, suspended = 0;
  // The object the HUD polls. One instance, mutated in place.
  const target = { id: null, prompt: '', key: 'E', hold: 0, progress: 0, locked: false, pos: new THREE.Vector3(), distance: 0, handle: null };

  function setCurrent(item) {
    if (item === current) return;
    current = item; progress = 0; running = false; fired = false;
    target.progress = 0;
    if (item) { target.id = item.id; target.handle = item; refreshTarget(item); } else { target.id = null; target.handle = null; }
    G.bus.emit('interact:target', { target: item ? target : null });
  }
  function refreshTarget(item) {
    const lock = text(item.locked, item);
    target.locked = !!lock;
    target.prompt = lock || text(item.prompt, item) || 'Use';
    target.hold = lock ? 0 : item.hold || 0;
    target.key = G.input.label('interact') || 'E';
    target.pos.copy(item._pos); target.distance = item._dist;
  }
  function use(item) {
    cooldown = 0.25; progress = 0; running = false; target.progress = 0;
    if (text(item.locked, item)) { G.bus.emit('interact:denied', { id: item.id }); return false; }
    let r;
    try { r = item.onUse?.(item, G); } catch (e) { console.error(`[interact] onUse of "${item.id}" threw`, e); }
    if (r === false) { G.bus.emit('interact:denied', { id: item.id }); return false; }
    G.bus.emit('interact:used', { id: item.id });
    if (item.once) item.remove();
    return true;
  }

  function pick() {
    const cam = G.camera;
    if (!cam) return null;
    if (G.player?.eye) _eye.copy(G.player.eye); else cam.getWorldPosition(_eye);
    cam.getWorldDirection(_fwd);
    cands.length = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.enabled) continue;
      if (!readPos(it, it._pos)) continue;
      _to.copy(it._pos).sub(_eye);
      const d = _to.length();
      if (d > it.radius) continue;
      let ang = 0;
      if (d > 0.05) { ang = Math.acos(Math.max(-1, Math.min(1, _to.dot(_fwd) / d))); }
      // "roughly centred": the allowed angle grows as you get closer (a target half a metre across), within limits
      const allow = it.cone != null ? it.cone : Math.min(1.05, Math.max(0.3, Math.atan2(it.size, Math.max(d, 0.05))));
      if (ang > allow) continue;
      it._dist = d; it._score = ang + d * 0.12 - it.priority * 0.25;
      cands.push(it);
    }
    if (!cands.length) return null;
    if (cands.length > 1) cands.sort(byScore);
    const phys = G.physics;
    for (let i = 0; i < cands.length && i < MAX_LOS_TRIES; i++) {
      const it = cands[i];
      if (!it.los || !phys?.ready || it._dist < 0.5) return it;
      // stop a little short of the target so panels mounted on (or slightly inside) a wall still count as visible
      _tmp.copy(it._pos).sub(_eye).multiplyScalar(Math.max(0, 1 - 0.35 / it._dist));
      _end.copy(_eye).add(_tmp);
      if (phys.lineOfSight(_eye, _end)) return it;
    }
    return null;
  }

  const api = {
    /**
     * Register an interactable.
     * @param {object} o
     * @param {string} [o.id] unique id (emitted with 'interact:used'); one is generated when omitted
     * @param {THREE.Vector3|number[]|function} o.pos world position, or a function returning one (moving things)
     * @param {number} [o.radius=2.4] reach from the eye, metres
     * @param {string|function} [o.prompt='Use'] HUD text after the key: "Open door"
     * @param {number} [o.hold=0] seconds of hold needed (0 = tap)
     * @param {boolean} [o.enabled=true]
     * @param {function} [o.onUse] (handle, G) => void | false. Return false to refuse (emits 'interact:denied')
     * @param {boolean} [o.los=true] require line of sight through G.physics
     * @param {number} [o.priority=0] wins ties against overlapping interactables
     * @param {number} [o.size=0.5] rough radius of the thing, metres (how forgiving the aim is)
     * @param {number} [o.cone] fixed aim tolerance in radians (overrides size)
     * @param {string|function} [o.locked] when it returns text, that text is shown instead and use is refused
     * @param {boolean} [o.once=false] remove after the first successful use
     * @returns {{ id, remove(), enabled, prompt, pos, radius, hold, locked }} handle (mutable)
     */
    add(o = {}) {
      const item = {
        id: o.id || `interact.${auto++}`, pos: o.pos || null, radius: o.radius ?? DEFAULT_RADIUS, prompt: o.prompt ?? 'Use',
        hold: o.hold || 0, enabled: o.enabled !== false, onUse: o.onUse || null, los: o.los !== false, priority: o.priority || 0,
        size: o.size ?? 0.5, cone: o.cone ?? null, locked: o.locked ?? null, once: !!o.once, data: o.data ?? null,
        _pos: new THREE.Vector3(), _dist: 0, _score: 0, removed: false,
        /** Unregister this interactable. */
        remove() { if (item.removed) return; item.removed = true; const i = items.indexOf(item); if (i >= 0) items.splice(i, 1); if (current === item) setCurrent(null); },
      };
      const old = o.id ? items.find((x) => x.id === o.id) : null;
      if (old) old.remove();                      // same id registered twice: the newer one wins
      items.push(item);
      return item;
    },
    /** Remove by id. */
    remove(id) { items.find((x) => x.id === id)?.remove(); },
    /** Handle by id, or null. */
    get(id) { return items.find((x) => x.id === id) || null; },
    /** Every registered handle (read-only use). */
    get list() { return items; },
    /** The interactable in view right now: { id, prompt, key, hold, progress, locked, pos, distance, handle } or null. */
    get target() { return current ? target : null; },
    /** Use the current target as if the key was pressed (tests, gamepad layers). */
    use() { return current ? use(current) : false; },
    /** Stop targeting while something else owns the view (nested calls allowed). */
    suspend(on) { suspended = Math.max(0, suspended + (on ? 1 : -1)); if (suspended) setCurrent(null); },
    /** Called by the system once per simulated frame. */
    update(dt) {
      if (cooldown > 0) cooldown -= dt;
      if (suspended || G.state.mode !== 'play' || G.input.context !== 'game' || G.player?.alive === false) { if (current) setCurrent(null); return; }
      const best = pick();
      setCurrent(best);
      if (!best) return;
      refreshTarget(best);
      const inp = G.input;
      if (cooldown > 0) return;
      if (!target.hold) { if (inp.pressed('interact')) use(best); return; }
      if (G.settings.get('holdToInteract')) {
        // keep the key down until the bar fills; letting go drains it
        if (inp.down('interact') && !fired) { progress += dt / target.hold; if (progress >= 1) { fired = true; use(best); } }
        else { if (!inp.down('interact')) fired = false; progress = Math.max(0, progress - dt * 3); }
      } else {
        // one press starts the bar and it fills while you stay on target; a second press cancels
        if (inp.pressed('interact')) running = !running;
        if (running) { progress += dt / target.hold; if (progress >= 1) use(best); } else progress = Math.max(0, progress - dt * 3);
      }
      target.progress = Math.min(1, progress);
    },
  };
  return api;
}

export default {
  name: 'interact',
  init(G) { G.interact = createInteract(G); },
  update(dt, G) { G.interact.update(dt); },
  reset(G) { G.interact.suspend(true); G.interact.suspend(false); },
};
