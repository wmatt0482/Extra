// Shared helpers for the campaign stream: position references, safe hook calls, scopes and gameplay-time timers.
// No game state lives here.
import * as THREE from 'three';

const warned = new Set();
/** console.warn once per key (missing anchors, peers that have not landed). */
export function warnOnce(key, ...msg) { if (warned.has(key)) return; warned.add(key); console.warn(...msg); }

/** Call a designer hook so that a throw never stops the frame loop. Returns the hook's value or undefined. */
export function safe(label, fn, ...args) {
  if (typeof fn !== 'function') return undefined;
  try { return fn(...args); } catch (e) { console.error(`[campaign] ${label} threw`, e); return undefined; }
}

/**
 * Player feet position into `out`. Falls back to the camera (minus eye height) when no player system is
 * loaded, so missions still run under the fly camera.
 */
export function playerPos(G, out) {
  const p = G.player?.pos;
  if (p) return out.copy(p);
  const c = G.camera;
  if (c) { out.copy(c.position); out.y -= 1.65; return out; }
  return out.set(0, 0, 0);
}

/**
 * Resolve a position reference into `out`. Returns `out`, or null when it cannot be resolved.
 * A reference is: an anchor name, `[x, y, z]`, a Vector3-like, anything with `.pos` (anchors, enemies,
 * interact handles), `{ anchor, offset: [dx, dy, dz] }`, the string 'player', or a function returning any of these.
 */
export function resolvePos(G, ref, out, arg) {
  if (ref == null) return null;
  if (typeof ref === 'function') { let r; try { r = ref(arg); } catch (e) { console.error('[campaign] position function threw', e); return null; } return resolvePos(G, r, out, arg); }
  if (typeof ref === 'string') {
    if (ref === 'player') return playerPos(G, out);
    const a = G.world?.anchor?.(ref) || G.world?.anchors?.[ref];
    if (!a) { warnOnce('anchor:' + ref, `[campaign] unknown anchor "${ref}"`); return null; }
    return resolvePos(G, a.pos || a, out, arg);
  }
  if (Array.isArray(ref)) return out.set(+ref[0] || 0, +ref[1] || 0, +ref[2] || 0);
  if (typeof ref === 'object') {
    if (ref.anchor) { const r = resolvePos(G, ref.anchor, out, arg); if (r && ref.offset) out.set(out.x + (ref.offset[0] || 0), out.y + (ref.offset[1] || 0), out.z + (ref.offset[2] || 0)); return r; }
    if (ref.pos != null) return resolvePos(G, ref.pos, out, arg);
    if (typeof ref.x === 'number' && typeof ref.z === 'number') return out.set(ref.x, ref.y || 0, ref.z);
  }
  return null;
}

/** Yaw (radians) of an anchor reference, or `fallback`. */
export function resolveYaw(G, ref, fallback = 0) {
  if (typeof ref === 'string') { const a = G.world?.anchor?.(ref) || G.world?.anchors?.[ref]; return a && typeof a.yaw === 'number' ? a.yaw : fallback; }
  if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
    if (typeof ref.yaw === 'number') return ref.yaw;
    if (typeof ref.yawDeg === 'number') return (ref.yawDeg * Math.PI) / 180;
    if (ref.anchor) return resolveYaw(G, ref.anchor, fallback);
  }
  return fallback;
}

/** `[x, y, z]` rounded to centimetres, for save data. */
export const arr3 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];

/** Replace `{action}` with the bound key label: "Press {interact}" -> "Press E". Unknown names are left alone. */
export function fmtKeys(G, text) {
  if (typeof text !== 'string' || text.indexOf('{') < 0) return text;
  const b = G.input?.bindings?.() || {};
  return text.replace(/\{(\w+)\}/g, (m, a) => (a in b ? G.input.label(a) || m : a === 'heal' ? 'H' : m));
}

/** A bag of disposers. Everything a step or a mission creates registers here and is undone in reverse order. */
export function createScope() {
  const fns = [];
  return {
    /** Register a disposer. Returns it. */
    add(fn) { if (typeof fn === 'function') fns.push(fn); return fn; },
    get size() { return fns.length; },
    /** Run and forget every disposer, newest first. Safe to call twice. */
    dispose() { while (fns.length) { const f = fns.pop(); try { f(); } catch (e) { console.error('[campaign] cleanup threw', e); } } },
  };
}

/**
 * Gameplay-time timers. They advance only when `update(dt)` is called (so they pause with the game and
 * fast-forward with G.advance) and are cancelled through their handle or by scope.
 */
export function createTimers() {
  let list = [];
  let ticking = false;
  function make(delay, fn, repeat, count, label) {
    const t = { left: Math.max(0, delay), every: repeat, count, fn, dead: false, label,
      /** Stop this timer. */ cancel() { t.dead = true; },
      get done() { return t.dead; }, get remaining() { return t.dead ? 0 : t.left; } };
    list.push(t);
    return t;
  }
  return {
    /** Run `fn` once after `seconds` of gameplay time. -> { cancel(), done, remaining } */
    after(seconds, fn, label = 'timer') { return make(seconds, fn, 0, 1, label); },
    /** Run `fn(n)` every `seconds` (n counts from 1). `count` limits the repeats (0 = forever). */
    every(seconds, fn, count = 0, label = 'timer') { return make(seconds, fn, Math.max(0.01, seconds), count, label); },
    update(dt) {
      if (!list.length || dt <= 0) return;
      ticking = true;
      const n = list.length;                       // timers added by callbacks wait for the next frame
      for (let i = 0; i < n; i++) {
        const t = list[i];
        if (t.dead) continue;
        t.left -= dt;
        let guard = 0;
        while (!t.dead && t.left <= 0 && guard++ < 8) {
          t.fired = (t.fired || 0) + 1;
          if (!t.every || (t.count && t.fired >= t.count)) t.dead = true; else t.left += t.every;
          safe(t.label, t.fn, t.fired);
        }
      }
      ticking = false;
      let live = 0;
      for (let i = 0; i < list.length; i++) if (!list[i].dead) list[live++] = list[i];
      list.length = live;
    },
    /** Cancel everything (session end). */
    clear() { for (const t of list) t.dead = true; if (!ticking) list = []; },
    get count() { let c = 0; for (const t of list) if (!t.dead) c++; return c; },
  };
}

/** Normalise a `G.world.spawns(group)` entry or an explicit mission entry into { type, pos: Vector3, yaw, patrol: [Vector3], alert, friendly }. */
export function normalizeSpawn(G, e, arg) {
  if (!e) return null;
  const pos = resolvePos(G, e.at ?? e.pos ?? e.anchor, new THREE.Vector3(), arg);
  if (!pos) return null;
  let yaw = 0;
  if (typeof e.yaw === 'number') yaw = e.yaw; else if (typeof e.yawDeg === 'number') yaw = (e.yawDeg * Math.PI) / 180;
  else if (typeof (e.at ?? e.anchor) === 'string') yaw = resolveYaw(G, e.at ?? e.anchor, 0);
  const patrol = [];
  for (const p of e.patrol || []) { const v = resolvePos(G, p, new THREE.Vector3(), arg); if (v) patrol.push(v); }
  return { type: e.type || 'drone', pos, yaw, patrol, alert: !!e.alert, friendly: !!e.friendly };
}

const WEAPON_ICONS = new Set(['sidearm', 'carbine', 'scatter', 'lance']);
/** Toast icon name (assets/ui/icons) for a weapon id. */
export const weaponIcon = (id) => (WEAPON_ICONS.has(id) ? 'weapon-' + id : 'target');
/** Toast icon name for an inventory item definition. */
export const itemIcon = (def) => (def?.kind === 'key' ? 'key' : def?.id === 'medkit' ? 'medkit' : 'pin');
