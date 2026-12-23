// The context handed to every mission hook (`ctx`), plus the wave controller and the cinematic helper.
// Everything a hook creates through ctx is registered in the step's scope (or the mission's, with
// { scope: 'mission' }) and is undone automatically when the step ends, the mission restarts or a
// checkpoint is restored. Reference with examples: docs/MISSIONS.md, "The context".
import * as THREE from 'three';
import { weaponIcon, itemIcon, safe, warnOnce, resolvePos, resolveYaw, playerPos, fmtKeys, arr3, normalizeSpawn } from './lib.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Scripted camera: takes control from the player, moves the camera through `shots`, then gives control back.
 * @param {object} C campaign internals
 * @param {object} spec { shots: [{ pos, look, time=2.5, hold=0 }], blend=0 (seconds from the player's view into the first shot),
 *                        skippable=true, letterbox=true, onEnd(ctx, skipped) }
 */
export function createCinematic(C, spec, ctx) {
  const G = C.G, cam = G.camera;
  const shots = [];
  for (const s of spec.shots || []) {
    const pos = resolvePos(G, s.pos, new THREE.Vector3(), ctx), look = resolvePos(G, s.look ?? 'player', new THREE.Vector3(), ctx);
    if (pos && look) shots.push({ pos, look, time: s.time ?? 2.5, hold: s.hold ?? 0 });
  }
  const saved = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), mode: null, inv: false };
  const fromPos = new THREE.Vector3(), fromLook = new THREE.Vector3(), look = new THREE.Vector3();
  const h = { active: false, done: false, skipped: false, i: 0, t: 0, age: 0, holding: false,
    /** End now and hand control back. */
    stop(skipped = false) {
      if (h.done) return;
      h.done = true; h.skipped = skipped;
      if (h.active) {
        h.active = false;
        if (cam) { cam.position.copy(saved.pos); cam.quaternion.copy(saved.quat); }
        G.player?.setControl?.(true);
        if (G.player) G.player.invulnerable = saved.inv;
        G.interact?.suspend(false);
        if (G.state.mode === 'cutscene') G.setMode('play');
        G.bus.emit('cinematic:end', { skipped });
      }
      if (C.cinematic === h) C.cinematic = null;
      safe('cinematic onEnd', spec.onEnd, ctx, skipped);
    },
    /** Called from the campaign system's lateUpdate so it wins over the player's camera write. */
    update(dt) {
      if (!h.active || !cam) return;
      h.age += dt;
      if (spec.skippable !== false && h.age > 0.6 && (G.input.pressed('interact') || G.input.pressed('jump') || G.input.pressed('fire'))) { h.stop(true); return; }
      const s = shots[h.i];
      h.t += dt;
      if (h.holding) { if (h.t >= s.hold) { h.holding = false; h.t = 0; h.i++; if (h.i >= shots.length) { h.stop(false); return; } fromPos.copy(s.pos); fromLook.copy(s.look); } else { cam.position.copy(s.pos); cam.lookAt(s.look); return; } }
      const n = shots[h.i], k = n.time > 0 ? Math.min(1, h.t / n.time) : 1, e = smooth(k);
      cam.position.lerpVectors(fromPos, n.pos, e); look.lerpVectors(fromLook, n.look, e); cam.lookAt(look);
      if (k >= 1) { h.holding = true; h.t = 0; }
    },
  };
  if (!shots.length || !cam) { h.stop(false); return h; }
  C.cinematic?.stop(true);
  saved.pos.copy(cam.position); saved.quat.copy(cam.quaternion);
  cam.getWorldDirection(_p); fromLook.copy(cam.position).addScaledVector(_p, 6); fromPos.copy(cam.position);
  if (!(spec.blend > 0)) { fromPos.copy(shots[0].pos); fromLook.copy(shots[0].look); shots[0].time = 0; } else shots[0].time = spec.blend;
  h.active = true; C.cinematic = h;
  G.player?.setControl?.(false);
  if (G.player) { saved.inv = !!G.player.invulnerable; G.player.invulnerable = true; }   // nothing can hurt a player who cannot move
  G.interact?.suspend(true);
  if (G.state.mode === 'play') G.setMode('cutscene');
  G.bus.emit('cinematic:start', { letterbox: spec.letterbox !== false, skippable: spec.skippable !== false });
  return h;
}

/**
 * Enemy waves with a pause between them and a HUD counter.
 * @param {object} spec { id='waves', waves: [groupName | [{ type, at, yaw, patrol, alert }]], pause=4, startDelay=1, label='Wave',
 *                        radio: { [n]: [who, text] }, onWave(n, ctx), onClear(n, ctx), onDone(ctx) }
 */
export function createWaves(C, run, spec, ctx) {
  const G = C.G, defs = spec.waves || spec.groups || [];
  const id = spec.id || 'waves';
  const w = { id, wave: 0, total: defs.length, done: defs.length === 0, state: 'wait', t: spec.startDelay ?? 1, group: null, fight: 0, label: spec.label || 'Wave',
    get remaining() { return w.group ? ctx.alive(w.group) : 0; },
    update(dt) {
      if (w.done) return;
      if (w.state === 'wait') {
        w.t -= dt;
        if (run.counter && run.counterOwner === w) run.counter.next = Math.max(0, w.t);
        if (w.t <= 0) launch();
        return;
      }
      w.fight += dt;
      if (w.fight > 0.4 && ctx.alive(w.group) === 0) {
        safe('waves onClear', spec.onClear, w.wave, ctx);
        if (w.wave >= w.total) { w.done = true; G.bus.emit('mission:wave', { id: run.id, waves: id, wave: w.wave, total: w.total, done: true }); if (run.counterOwner === w) { run.counter = null; run.counterOwner = null; } safe('waves onDone', spec.onDone, ctx); }
        else { w.state = 'wait'; w.t = spec.pause ?? 4; G.bus.emit('mission:wave', { id: run.id, waves: id, wave: w.wave, total: w.total, cleared: true }); }
      }
    },
  };
  function launch() {
    w.wave++; w.state = 'fight'; w.fight = 0;
    const d = defs[w.wave - 1];
    if (typeof d === 'string') { w.group = d; ctx.spawn(d); } else { w.group = `${run.id}.${id}.w${w.wave}`; ctx.spawn(w.group, d); }
    run.counter = { n: w.wave, total: w.total, label: w.label, next: 0 }; run.counterOwner = w;
    G.bus.emit('mission:wave', { id: run.id, waves: id, wave: w.wave, total: w.total });
    const line = spec.radio?.[w.wave]; if (line) ctx.radio(line[0], line[1], line[2]);
    safe('waves onWave', spec.onWave, w.wave, ctx);
  }
  run.waves.set(id, w);
  return w;
}

/**
 * Build the hook context for a mission run.
 * @param {object} C campaign internals { G, timers, radio, economy, inventory, pickups, checkpoints, setTimeOfDay }
 * @param {object} run the live run (see missions.js)
 */
export function createContext(C, run) {
  const G = C.G;
  const scopeOf = (o) => (o?.scope === 'mission' || !run.stepScope ? run.missionScope : run.stepScope);
  const fmt = (t) => fmtKeys(G, t);

  const ctx = {
    G,
    /** The mission definition. */
    mission: run.def,
    /** The current step definition. */
    get step() { return run.step; },
    get stepIndex() { return run.stepIndex; },
    /** Gameplay seconds since this step began / since the mission began. */
    get stepTime() { return run.stepTime; },
    get time() { return run.elapsed; },
    /** True while the step is being re-entered after a restore (skip one-off flourishes). */
    get restored() { return run.restoring; },
    /** Plain JSON scratch state for the mission. Saved in checkpoints and rewound with them. */
    get vars() { return run.vars; },
    get player() { return G.player || null; },

    // ---- places ------------------------------------------------------------------------------------------
    /** Anchor by name -> { pos, yaw }. Never null: a missing anchor warns once and resolves to the player's position. */
    anchor(name) {
      const a = G.world?.anchor?.(name) || G.world?.anchors?.[name];
      if (a) return a;
      warnOnce('anchor:' + name, `[campaign] ${run.id}: unknown anchor "${name}"`);
      return { pos: playerPos(G, new THREE.Vector3()), yaw: G.player?.yaw || 0, missing: true };
    },
    /** Resolve any position reference (anchor name, [x,y,z], vector, { pos }, function) to a new Vector3, or null. */
    pos(ref) { return resolvePos(G, ref, new THREE.Vector3(), ctx); },
    /** The player's feet position (a shared scratch vector: copy it if you keep it). */
    playerPos() { return playerPos(G, _q); },
    /** Distance from the player to a reference (Infinity when it cannot be resolved). */
    distance(ref) { const p = resolvePos(G, ref, _p, ctx); return p ? p.distanceTo(playerPos(G, _q)) : Infinity; },
    /** True when the player is within `radius` metres (horizontal) of the reference. */
    near(ref, radius = 3) { const p = resolvePos(G, ref, _p, ctx); if (!p) return false; playerPos(G, _q); const dx = _q.x - p.x, dz = _q.z - p.z; return dx * dx + dz * dz <= radius * radius && Math.abs(_q.y - p.y) <= 3; },
    /** Move the player to a reference (yaw from the anchor unless given, radians). */
    teleport(ref, yaw) { const p = resolvePos(G, ref, new THREE.Vector3(), ctx); if (p) G.player?.teleport?.(p, yaw ?? resolveYaw(G, ref, G.player?.yaw || 0)); },

    // ---- enemies -----------------------------------------------------------------------------------------
    /**
     * Spawn a group. `spawn('m1.alley')` uses the kit's spawn points (G.world.spawns); `spawn('m1.extra', [{ type, at, yaw, patrol, alert }])`
     * spawns an explicit list (at: anchor name or [x,y,z]). Returns the enemies. Groups are remembered so a restore can bring them back.
     */
    spawn(group, entries, o = {}) {
      if (Array.isArray(group)) { const out = []; for (const g of group) out.push(...ctx.spawn(g, null, o)); return out; }
      if (run.restoring && run.resumed?.has(group)) return ctx.enemies(group);      // a mid-step checkpoint already brought this group back
      const src = entries || G.world?.spawns?.(group) || [];
      const norm = [];
      for (const e of src) { const n = normalizeSpawn(G, e, ctx); if (n) norm.push(n); }
      if (!norm.length) warnOnce('spawn:' + group, `[campaign] ${run.id}: spawn group "${group}" has no entries`);
      const out = [];
      if (!G.enemies?.spawn) warnOnce('noenemies', '[campaign] G.enemies is not loaded: spawns are skipped and "cleared" passes at once');
      else for (const n of norm) { const e = G.enemies.spawn(n.type, n.pos, { group, patrol: n.patrol, yaw: n.yaw, alert: n.alert || !!o.alert, friendly: n.friendly }); if (e) out.push(e); }
      const prev = run.groups.get(group);
      run.groups.set(group, { group, total: (prev?.total || 0) + norm.length, alert: !!o.alert,
        list: entries ? [...(prev?.list || []), ...norm.map((n) => ({ type: n.type, at: arr3(n.pos), yaw: n.yaw, patrol: n.patrol.map(arr3), alert: n.alert, friendly: n.friendly }))] : null });
      return out;
    },
    /** Live enemies of a group. */
    enemies(group) { const out = []; for (const e of G.enemies?.list || []) if (e.group === group && e.alive !== false) out.push(e); return out; },
    /** Machines of a group still running. */
    alive(group) { return G.enemies?.alive?.(group) || 0; },
    /** True when a group was spawned and none are left. */
    cleared(group) { return run.groups.has(group) && ctx.alive(group) === 0; },
    /** Remove a group without drops or events. */
    despawn(group) { G.enemies?.clear?.(group); run.groups.delete(group); },
    /** Start waves (see createWaves). Step-scoped: the remaining waves stop if the step ends. */
    waves(spec) { return createWaves(C, run, spec, ctx); },

    // ---- talking to the player ---------------------------------------------------------------------------
    /** Queue a radio line: radio('JUNO', 'Text', { priority, duration, onEnd }). `{action}` becomes the bound key. */
    radio(who, text, o = {}) { return C.radio.say(who, fmt(text), { tag: run.id, ...o }); },
    /** Queue several lines: radioSeq([['JUNO', '...'], ['VENN', '...']]). Returns the last line's handle. */
    radioSeq(lines, o = {}) { return C.radio.seq((lines || []).map((l) => (Array.isArray(l) ? [l[0], fmt(l[1]), l[2]] : { ...l, text: fmt(l.text) })), { tag: run.id, ...o }); },
    /** Replace the objective text for this step. */
    objective(text) { run.setObjective(fmt(text)); },
    /** Show "label n / total" under the objective; counter(null) hides it. */
    counter(n, total, label = '') { if (n == null) { run.counter = null; run.counterOwner = null; } else { run.counter = { n, total, label, next: 0 }; run.counterOwner = 'script'; } },
    /** Replace this step's world markers: a reference, an array of them, or null for none. */
    marker(ref, o = {}) { run.setMarkers(ref, o); },
    /** Add one more marker -> { remove() }. opts: { label, kind: 'objective'|'optional'|'enemy'|'info' }. */
    addMarker(ref, o = {}) { const m = run.addMarker(ref, o); scopeOf(o).add(() => m.remove()); return m; },
    /** HUD toast. kind: 'info' | 'good' | 'warn'. */
    toast(text, kind = 'info', icon) { G.bus.emit('ui:toast', { text: fmt(text), kind, icon }); },
    /** Music state: 'explore' | 'tension' | 'combat' | 'boss' | 'victory' | 'silence'. */
    music(state, o) { G.audio?.music?.setState?.(state, o); },
    /** Time of day preset: 'dusk' | 'night' | 'dawn'. Saved with checkpoints. */
    timeOfDay(name, o) { C.setTimeOfDay(name, o); },
    /** Story clock shown by the HUD, 'HH:MM'. */
    clock(text) { run.clock = text; },

    // ---- world -------------------------------------------------------------------------------------------
    /** Read or write a world flag: flag('story.met_tess') / flag('story.met_tess', true). */
    flag(key, value) { if (value === undefined) return G.flags.get(key); G.flags.set(key, value); return value; },
    /** How many of the given flags are set. */
    count(...keys) { let n = 0; for (const k of keys.flat()) if (G.flags.get(k)) n++; return n; },
    /** Restore (or cut) a power zone. Sets flag power.<zone>; the world lights up from it. */
    setPower(zone, on = true, o) {
      G.world?.setPower?.(zone, on, o);
      if (!!G.flags.get('power.' + zone) !== !!on) { G.flags.set('power.' + zone, !!on); if (!G.world?.setPower) G.bus.emit('power:changed', { zone, on: !!on }); }
    },
    /** Door by id -> { open(), close(), lock(), unlock(), isOpen, locked }. Works from flags when the door is not built yet. */
    door(id) {
      const d = G.world?.door?.(id);
      return {
        open() { if (d?.open) d.open(); else G.flags.set(`door.${id}.open`, true); },
        close() { if (d?.close) d.close(); else G.flags.set(`door.${id}.open`, false); },
        lock() { if (d?.lock) d.lock(); else G.flags.set(`door.${id}.unlocked`, false); },
        unlock() { if (d?.unlock) d.unlock(); else G.flags.set(`door.${id}.unlocked`, true); },
        get isOpen() { return d ? !!d.isOpen : !!G.flags.get(`door.${id}.open`); },
        get locked() { return d ? !!d.locked : !G.flags.get(`door.${id}.unlocked`); },
      };
    },
    openDoor(id) { ctx.door(id).unlock(); ctx.door(id).open(); },
    unlockDoor(id) { ctx.door(id).unlock(); },
    lockDoor(id) { ctx.door(id).close(); ctx.door(id).lock(); },
    /** Open a puzzle terminal: puzzle({ id, type, ...params }, { onSolved }). Without the puzzle stream it solves itself after a moment (dev). */
    puzzle(spec, o = {}) {
      if (G.puzzles?.open) return G.puzzles.open(spec, { onSolved: () => safe('puzzle onSolved', o.onSolved, ctx), onClose: () => safe('puzzle onClose', o.onClose, ctx) });
      warnOnce('nopuzzles', '[campaign] G.puzzles is not loaded: terminals solve themselves');
      ctx.after(0.5, () => { G.flags.set('terminal.' + spec.id, true); G.bus.emit('terminal:solved', { id: spec.id, type: spec.type }); safe('puzzle onSolved', o.onSolved, ctx); });
      return null;
    },

    // ---- giving things -----------------------------------------------------------------------------------
    /**
     * Hand something over directly (no pickup): give({ weapon: 'carbine', ammo: 60 }), give({ item: 'yard_key', def: { name: 'Yard key', kind: 'key' } }),
     * give({ credits: 50 }), give({ cores: 1 }), give({ medkits: 1 }). Several keys at once are fine.
     */
    give(g = {}) {
      if (g.weapon) for (const id of [].concat(g.weapon)) {
        const had = G.weapons?.has?.(id);
        G.weapons?.give?.(id);
        if (!had && g.toast !== false) G.bus.emit('ui:toast', { text: `${G.weapons?.defs?.[id]?.name || id} acquired`, kind: 'good', icon: weaponIcon(id) });
        if (typeof g.ammo === 'number') G.weapons?.addAmmo?.(id, g.ammo);
        if (g.equip) G.weapons?.equip?.(id);
      }
      if (g.ammo && typeof g.ammo === 'object') for (const id of Object.keys(g.ammo)) G.weapons?.addAmmo?.(id, g.ammo[id]);
      if (g.item) { C.inventory.add(g.item, g.count ?? 1, g.def || null); if (g.toast !== false) G.bus.emit('ui:toast', { text: `Received: ${C.inventory.def(g.item).name}`, kind: 'good', icon: itemIcon(C.inventory.def(g.item)) }); }
      if (g.credits) C.economy.add(g.credits, g.reason || 'mission');
      if (g.cores) G.charge.add(g.cores);
      if (g.medkits) C.inventory.add('medkit', g.medkits);
    },
    giveWeapon(id, ammo) { ctx.give({ weapon: id, ammo }); },
    giveItem(id, n = 1, def) { ctx.give({ item: id, count: n, def }); },
    takeItem(id, n = 1) { return C.inventory.remove(id, n); },
    hasItem(id, n = 1) { return C.inventory.has(id, n); },
    credits(n, reason = 'mission') { return n >= 0 ? C.economy.add(n, reason) : C.economy.spend(-n, reason); },
    /** Spawn a physical pickup: pickup({ kind, at, amount, item, weapon, def, label }). It stays for the mission and is saved in checkpoints. */
    pickup(o = {}) {
      // ids always start with the mission id: that is how a replay knows which pickups to put back
      const id = o.id ? (String(o.id).startsWith(run.id + '.') ? String(o.id) : `${run.id}.${o.id}`) : `${run.id}.${run.step?.id || 'setup'}.p${run.pickupSerial++}`;
      return C.pickups.spawn({ ...o, id, pos: resolvePos(G, o.at ?? o.pos, new THREE.Vector3(), ctx), tag: 'mission' });
    },

    // ---- time and events ---------------------------------------------------------------------------------
    /** Run fn(ctx) after `seconds` of gameplay time -> { cancel() }. Cancelled when the step ends (or the mission, with { scope: 'mission' }). */
    after(seconds, fn, o) { const t = C.timers.after(seconds, () => safe(`${run.id} after()`, fn, ctx), run.id); scopeOf(o).add(() => t.cancel()); return t; },
    /** Run fn(ctx, n) every `seconds` -> { cancel() }. opts.count limits the repeats. */
    every(seconds, fn, o) { const t = C.timers.every(seconds, (n) => safe(`${run.id} every()`, fn, ctx, n), o?.count || 0, run.id); scopeOf(o).add(() => t.cancel()); return t; },
    /** Listen to a bus event until the step ends -> unsubscribe function. */
    on(event, fn, o) { const off = G.bus.on(event, (p) => safe(`${run.id} on(${event})`, fn, p, ctx)); scopeOf(o).add(off); return off; },
    /** Register your own disposer with the step (or mission) scope. */
    onCleanup(fn, o) { scopeOf(o).add(fn); },
    /**
     * Add an interactable for this step: interact({ id, at, prompt, hold, onUse(ctx, handle), once = true, radius, los }).
     * Removed when the step ends.
     */
    interact(o = {}) {
      const at = o.at ?? o.pos;
      const pos = typeof at === 'function' ? () => resolvePos(G, at, _p, ctx) : resolvePos(G, at, new THREE.Vector3(), ctx);
      const h = G.interact.add({ ...o, pos, prompt: typeof o.prompt === 'string' ? fmt(o.prompt) : o.prompt, once: o.once !== false, onUse: (handle) => safe(`${run.id} interact ${o.id || ''}`, o.onUse, ctx, handle) });
      scopeOf(o).add(() => h.remove());
      return h;
    },
    /** Play a scripted camera move (see createCinematic). Ends by itself, on skip, or when the step is cleaned up. */
    cinematic(spec) { const h = createCinematic(C, spec, ctx); run.cinematic = h; scopeOf(null).add(() => h.stop(true)); return h; },

    // ---- flow ---------------------------------------------------------------------------------------------
    /** Save a checkpoint in the middle of a step. A restore re-enters this step from its `enter`, with flags and vars as they are now. */
    checkpoint(label) { C.checkpoints.save(`${run.id}:${run.step?.id || 's0'}${label ? ':' + label : ''}`); },
    /** Finish the current step now (for `done: 'manual'` steps and special cases). */
    complete() { run.forceDone = true; },
    /** Fail the step: a toast, then back to the last checkpoint. */
    fail(text) { run.failText = text || 'Objective failed'; },
    /** Jump to another step by id (rare; prefer linear steps). */
    goto(stepId) { run.jump = stepId; },
    log(...a) { if (G.dev) console.log(`[${run.id}]`, ...a); },
  };
  ctx.say = ctx.radio;
  return ctx;
}
