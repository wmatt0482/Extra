// Declarative completion conditions for mission steps, tasks, optional objectives and failure checks.
// compileCondition(spec, env) -> node { test(), start(scope), progress(), markers(out), usesEnemies }.
// Full list with examples: docs/MISSIONS.md, "Conditions".
import * as THREE from 'three';
import { resolvePos, playerPos, safe } from './lib.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const list = (v) => (Array.isArray(v) ? v : [v]);

/** Condition keys, in the order they are recognised. Exactly one of them selects the type. */
export const CONDITION_TYPES = ['all', 'any', 'not', 'near', 'visited', 'event', 'flag', 'power', 'door', 'cleared', 'destroyed', 'waves',
  'interact', 'terminal', 'timer', 'item', 'pickup', 'trigger', 'zone', 'radio', 'cinematic'];
const OPTION_KEYS = new Set(['radius', 'height', 'latch', 'where', 'count', 'is', 'on', 'open', 'type', 'group', 'id', 'label']);

/** The type key of a condition object, or null. */
export function conditionType(spec) {
  if (!spec || typeof spec !== 'object') return null;
  for (const t of CONDITION_TYPES) if (t in spec) return t;
  return null;
}

/**
 * Check a condition spec without compiling it. Returns a list of human-readable problems (empty when fine).
 * @param {*} spec
 * @param {string} where label for messages ("m1 step 3 done")
 */
export function validateCondition(spec, where = 'condition') {
  const out = [];
  if (spec === true || spec === false || spec === 'manual' || typeof spec === 'function') return out;
  if (spec == null) return out;
  if (typeof spec !== 'object') { out.push(`${where}: expected an object or function, got ${typeof spec}`); return out; }
  const t = conditionType(spec);
  if (!t) { out.push(`${where}: no known condition key in {${Object.keys(spec).join(', ')}}. Known: ${CONDITION_TYPES.join(', ')}`); return out; }
  for (const k of Object.keys(spec)) if (k !== t && !OPTION_KEYS.has(k)) out.push(`${where}: unknown option "${k}" on a "${t}" condition`);
  if (t === 'all' || t === 'any') { if (!Array.isArray(spec[t]) || !spec[t].length) out.push(`${where}: "${t}" needs a non-empty array`); else spec[t].forEach((c, i) => out.push(...validateCondition(c, `${where}.${t}[${i}]`))); }
  if (t === 'not') out.push(...validateCondition(spec.not, `${where}.not`));
  if (t === 'timer' && !(spec.timer > 0)) out.push(`${where}: timer needs a positive number of seconds`);
  if (t === 'event' && typeof spec.event !== 'string') out.push(`${where}: event needs an event name`);
  return out;
}

/**
 * Compile a condition.
 * @param {*} spec see docs/MISSIONS.md
 * @param {object} env { G, ctx, now(): mission seconds, spawned(group): bool, total(group): n, wavesDone(id), radioDone(), cinematicDone() }
 * @returns {{ type, test(): boolean, start(scope): void, progress(): {n, total}|null, markers(out: any[]): void, usesEnemies: boolean }}
 */
export function compileCondition(spec, env) {
  const G = env.G;
  const node = { type: 'never', usesEnemies: false, ok: false, start() {}, test: () => false, progress: () => null, markers() {} };
  if (spec === true) { node.type = 'always'; node.test = () => true; return node; }
  if (spec == null || spec === false || spec === 'manual') return node;
  if (typeof spec === 'function') { node.type = 'function'; node.test = () => !!safe('condition function', spec, env.ctx); return node; }
  const t = conditionType(spec);
  if (!t) { console.error('[campaign] unknown condition', spec); return node; }
  node.type = t;
  const prog = { n: 0, total: 0 };

  if (t === 'all' || t === 'any') {
    const kids = spec[t].map((c) => compileCondition(c, env));
    node.kids = kids;
    node.usesEnemies = kids.some((k) => k.usesEnemies);
    node.start = (scope) => { for (const k of kids) k.start(scope); };
    node.test = () => {
      let n = 0;
      for (let i = 0; i < kids.length; i++) { kids[i].ok = kids[i].test(); if (kids[i].ok) n++; }   // no short-circuit: markers need every child's state
      prog.n = n; prog.total = kids.length;
      return t === 'all' ? n === kids.length : n > 0;
    };
    node.progress = () => (t === 'all' && kids.length > 1 ? prog : null);
    node.markers = (out) => { for (const k of kids) if (!k.ok) k.markers(out); };
    return node;
  }
  if (t === 'not') {
    const kid = compileCondition(spec.not, env);
    node.start = (scope) => kid.start(scope); node.test = () => !kid.test(); node.usesEnemies = kid.usesEnemies;
    return node;
  }
  if (t === 'near' || t === 'visited') {
    const ref = spec[t], r = spec.radius ?? 3, h = spec.height ?? 3, latch = t === 'visited' || !!spec.latch;
    let seen = false;
    node.test = () => {
      if (seen) return true;
      const p = resolvePos(G, ref, _a, env.ctx); if (!p) return false;
      playerPos(G, _b);
      const dx = _b.x - p.x, dz = _b.z - p.z;
      const inside = dx * dx + dz * dz <= r * r && Math.abs(_b.y - p.y) <= h;
      if (inside && latch) seen = true;
      return inside;
    };
    node.markers = (out) => { if (!seen) out.push(spec.label ? { pos: ref, label: spec.label } : ref); };
    return node;
  }
  if (t === 'event' || t === 'pickup' || t === 'destroyed' || t === 'trigger' || t === 'interact') {
    // counted, latched events
    let name = spec.event, need = spec.count ?? 1, match = null;
    const where = spec.where;
    if (t === 'event') match = typeof where === 'function' ? where : where ? (p) => { for (const k of Object.keys(where)) if (p?.[k] !== where[k]) return false; return true; } : null;
    else if (t === 'pickup') { name = 'pickup'; const kind = spec.pickup; const own = (id) => `${env.ctx?.mission?.id}.${id}`; match = (p) => (kind === true || p.kind === kind || p.id === kind || p.id === own(kind) || p.item === kind) && (!spec.id || p.id === spec.id || p.id === own(spec.id)); }
    else if (t === 'destroyed') { name = 'enemy:destroyed'; need = spec.destroyed === true ? 1 : spec.destroyed; node.usesEnemies = true; match = (p) => (!spec.type || p.type === spec.type) && (!spec.group || p.group === spec.group); }
    else if (t === 'trigger') { name = 'trigger:enter'; match = (p) => p.id === spec.trigger; }
    let n = 0, ids = null, got = null;
    if (t === 'interact') { name = 'interact:used'; ids = list(spec.interact); got = new Set(); need = ids.length; match = (p) => { if (ids.includes(p.id) && !got.has(p.id)) { got.add(p.id); return true; } return false; }; }
    node.start = (scope) => { scope.add(G.bus.on(name, (p) => { if (!match || safe('event filter', match, p || {})) n++; })); };
    node.test = () => n >= need;
    node.progress = () => { if (need <= 1) return null; prog.n = Math.min(n, need); prog.total = need; return prog; };
    if (t === 'interact') node.markers = (out) => { for (const id of ids) if (!got.has(id)) out.push({ interact: id }); };
    return node;
  }
  if (t === 'flag') {
    const keys = list(spec.flag), is = spec.is;
    node.test = () => { for (let i = 0; i < keys.length; i++) { const v = G.flags.get(keys[i]); if (is === undefined ? !v : v !== is) return false; } return true; };
    return node;
  }
  if (t === 'power') { const zones = list(spec.power), want = spec.on !== false; node.test = () => { for (let i = 0; i < zones.length; i++) if (!!G.flags.get('power.' + zones[i]) !== want) return false; return true; }; return node; }
  if (t === 'door') { const ids = list(spec.door), want = spec.open !== false; node.test = () => { for (let i = 0; i < ids.length; i++) if (!!G.flags.get(`door.${ids[i]}.open`) !== want) return false; return true; }; return node; }
  if (t === 'cleared') {
    const groups = list(spec.cleared);
    node.usesEnemies = true;
    node.test = () => {
      let total = 0, alive = 0, all = true;
      for (let i = 0; i < groups.length; i++) { if (!env.spawned(groups[i])) all = false; total += env.total(groups[i]); alive += G.enemies?.alive?.(groups[i]) || 0; }
      prog.total = total; prog.n = Math.max(0, total - alive);
      return all && alive === 0;
    };
    node.progress = () => (prog.total > 1 ? prog : null);
    return node;
  }
  if (t === 'waves') { node.usesEnemies = true; const id = spec.waves === true ? null : spec.waves; node.test = () => env.wavesDone(id); return node; }
  if (t === 'terminal') {
    const ids = list(spec.terminal), got = new Set();
    node.start = (scope) => { scope.add(G.bus.on('terminal:solved', (p) => { if (p && ids.includes(p.id)) got.add(p.id); })); };
    node.test = () => { let n = 0; for (let i = 0; i < ids.length; i++) if (got.has(ids[i]) || G.flags.get('terminal.' + ids[i])) n++; prog.n = n; prog.total = ids.length; return n === ids.length; };
    node.progress = () => (ids.length > 1 ? prog : null);
    node.markers = (out) => { for (const id of ids) if (!got.has(id) && !G.flags.get('terminal.' + id)) out.push({ terminal: id }); };
    return node;
  }
  if (t === 'timer') { let t0 = null; node.start = () => { t0 = env.now(); }; node.test = () => { if (t0 === null) t0 = env.now(); return env.now() - t0 >= spec.timer; }; return node; }
  if (t === 'item') {
    const need = spec.count ?? 1, id = spec.item;
    node.test = () => (G.inventory?.count?.(id) || 0) >= need;
    node.progress = () => { if (need <= 1) return null; prog.n = Math.min(need, G.inventory?.count?.(id) || 0); prog.total = need; return prog; };
    return node;
  }
  if (t === 'zone') {
    const want = spec.zone; let seen = false;
    node.start = (scope) => { scope.add(G.bus.on('zone:enter', (p) => { if (p && (p.zone === want || p.zone?.name === want || p.zone?.id === want)) seen = true; })); };
    node.test = () => { if (seen) return true; const z = G.world?.zoneAt?.(playerPos(G, _b)); if (z && (z === want || z.name === want || z.id === want)) seen = true; return seen; };
    return node;
  }
  if (t === 'radio') { node.test = () => env.radioDone(); return node; }
  if (t === 'cinematic') { node.test = () => env.cinematicDone(); return node; }
  return node;
}
