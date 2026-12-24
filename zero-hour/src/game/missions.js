// G.missions: the mission runtime. Missions are data with hooks (docs/MISSIONS.md). This file owns the registry,
// mission states (locked, available, active, done), the step machine, tasks, optional objectives, markers, rewards,
// free-roam mission triggers, and the capture / resume pair the checkpoint system saves and restores.
import * as THREE from 'three';
import { safe, warnOnce, createScope, resolvePos, resolveYaw, playerPos, fmtKeys } from './lib.js';
import { compileCondition } from './conditions.js';
import { normalizeMission, validateMission } from './mission-def.js';
import { createContext, createWaves } from './mission-ctx.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const KEEP_ON_REPLAY = /^(log|cache|pickup)\./;      // collectibles survive the flag rewind around a replay
const clone = (o) => JSON.parse(JSON.stringify(o ?? null));

export function createMissions(C) {
  const G = C.G;
  const registry = new Map();
  let run = null, frozen = false, markerT = 0, roamT = 0, markerSerial = 1;
  const armed = {};                    // free-roam triggers: armed once the player has been outside the radius
  const roamHandles = new Map();       // id -> interact handle for prompt-style briefing triggers

  // Objects the HUD polls. Stable identities, mutated in place.
  const objective = { text: '', done: false, optional: [], tasks: [], counter: null, timer: null, hint: null, mission: null, title: null, step: 0, steps: 0, roam: false };
  const active = { id: null, title: '', step: 0, stepId: '', steps: 0, text: '', replay: false, elapsed: 0, downs: 0 };
  const markers = [];
  const counterView = { n: 0, total: 0, label: '', next: 0 }, timerView = { remaining: 0, total: 0, label: '' };

  const reports = new Map();
  const rec = (id) => { const s = C.slice(); return (s.missions[id] ||= { completions: 0, best: null, optional: {}, base: null }); };
  const completions = (id) => C.slice().missions[id]?.completions || 0;

  // ---- conditions environment ----------------------------------------------------------------------------
  const env = {
    G, get ctx() { return run?.ctx; },
    now: () => (run ? run.elapsed : 0),
    spawned: (g) => !!run?.groups.has(g),
    total: (g) => run?.groups.get(g)?.total || 0,
    wavesDone(id) { if (!run || !run.waves.size) return false; if (id) return !!run.waves.get(id)?.done; for (const w of run.waves.values()) if (!w.done) return false; return true; },
    radioDone() { if (!run) return true; if (run.radioPending > 0) return false; for (const l of run.radioLines) if (l.state === 'queued' || l.state === 'playing') return false; return true; },
    cinematicDone: () => !run?.cinematic || run.cinematic.done,
  };

  // ---- markers -------------------------------------------------------------------------------------------
  function markerPos(ref, out) {
    if (ref && typeof ref === 'object' && !Array.isArray(ref)) {
      if (ref.enemy) { if (ref.enemy.alive === false) return null; return out.copy(ref.enemy.pos).setY(ref.enemy.pos.y + 1.2); }
      if (ref.interact) { const h = G.interact?.get(ref.interact); return h ? resolvePos(G, h.pos, out, h) : null; }
      if (ref.terminal) { const id = ref.terminal, h = G.interact?.get(id) || G.interact?.get('terminal:' + id) || G.interact?.get('terminal.' + id); if (h) return resolvePos(G, h.pos, out, h); const a = G.world?.anchor?.(id) || G.world?.anchors?.[id]; return a ? out.copy(a.pos) : null; }
    }
    return resolvePos(G, ref, out, run?.ctx);
  }
  function pushMarker(list, ref, o = {}) {
    if (ref == null) return;
    if (Array.isArray(ref) && (ref.length !== 3 || typeof ref[0] !== 'number')) { for (const r of ref) pushMarker(list, r, o); return; }
    const label = o.label ?? (ref && typeof ref === 'object' && !Array.isArray(ref) ? ref.label : null) ?? '';
    list.push({ ref, label, kind: o.kind || 'objective', id: o.id || null });
  }
  /** Rebuild the public marker list from the step, its condition, tasks, optional objectives and stragglers. */
  function rebuildMarkers() {
    const src = rebuildMarkers.src || (rebuildMarkers.src = []);
    src.length = 0;
    if (run && run.step && !run.pending) {
      if (run.markerOverride !== undefined) pushMarker(src, run.markerOverride, run.markerOpts);
      else if (run.step.marker !== undefined) pushMarker(src, run.step.marker, { label: run.step.markerLabel });
      else { const refs = rebuildMarkers.refs || (rebuildMarkers.refs = []); refs.length = 0; run.cond?.markers(refs); for (const r of refs) pushMarker(src, r, { label: run.step.markerLabel }); }
      for (const t of run.tasks) if (!t.done) { if (t.def.marker !== undefined) pushMarker(src, t.def.marker, { label: t.def.text }); else { const refs = []; t.node.markers(refs); for (const r of refs) pushMarker(src, r, { label: t.def.text }); } }
      for (const o of run.opt) if (o.state === 'active' && o.def.marker != null) pushMarker(src, o.def.marker, { kind: 'optional', label: o.def.text });
      for (const m of run.extraMarkers) pushMarker(src, m.ref, m);
      if (run.cond?.usesEnemies || run.waves.size) {             // never leave the player hunting for the last machine
        let n = 0; const es = G.enemies?.list || [];
        for (let i = 0; i < es.length; i++) if (es[i].alive !== false && run.groups.has(es[i].group) && !es[i].friendly) n++;
        if (n > 0 && (n <= 2 || (n <= 4 && run.stepTime > 45))) for (let i = 0; i < es.length; i++) if (es[i].alive !== false && run.groups.has(es[i].group) && !es[i].friendly) src.push({ ref: { enemy: es[i] }, label: '', kind: 'enemy', id: null });
      }
    } else if (!run && G.session?.active) {
      for (const def of registry.values()) if (def.trigger && !def.dev && api.state(def.id) === 'available') src.push({ ref: def.trigger.at, label: def.title, kind: 'mission', id: def.id });
      const ev = G.life?.events?.current, p = ev && (ev.enemy?.pos || ev.at?.pos || ev.at);      // something is going on in the street nearby
      if (p && playerPos(G, _q) && Math.hypot(p.x - _q.x, p.z - _q.z) < 70) src.push({ ref: { x: p.x, y: (p.y || 0) + 1.6, z: p.z }, label: '', kind: 'info', id: 'street.event' });
    }
    while (markers.length > src.length) markers.pop();
    for (let i = 0; i < src.length; i++) {
      const m = markers[i] || (markers[i] = { id: 0, pos: new THREE.Vector3(), label: '', kind: 'objective', distance: 0, visible: false, ref: null });
      m.ref = src[i].ref; m.label = src[i].label ? fmtKeys(G, src[i].label) : ''; m.kind = src[i].kind; m.id = src[i].id || `marker.${i}`;
    }
    updateMarkers();
  }
  function updateMarkers() {
    playerPos(G, _q);
    for (let i = 0; i < markers.length; i++) { const m = markers[i], p = markerPos(m.ref, _p); m.visible = !!p; if (p) { m.pos.copy(p); m.distance = p.distanceTo(_q); } }
  }

  // ---- objective view ------------------------------------------------------------------------------------
  function syncObjective() {
    if (!run) {
      const next = nextStory();
      objective.roam = true; objective.done = false; objective.mission = null; objective.title = null; objective.step = 0; objective.steps = 0;
      objective.optional.length = 0; objective.tasks.length = 0; objective.counter = null; objective.timer = null; objective.hint = null;
      objective.text = next && G.session?.active ? `Next: ${next.title}. Follow the marker to begin` : '';
      return;
    }
    objective.roam = false; objective.mission = run.id; objective.title = run.def.title; objective.step = run.stepIndex; objective.steps = run.def.steps.length;
    objective.text = run.objectiveText; objective.done = run.pending > 0;
    objective.hint = run.hintShown ? run.hintText : null;
    let k = 0;
    for (const o of run.opt) if (o.state === 'active' || o.state === 'done' || o.state === 'failed') { const v = objective.optional[k] || (objective.optional[k] = {}); v.id = o.def.id; v.text = o.text; v.done = o.state === 'done'; v.failed = o.state === 'failed'; k++; }
    objective.optional.length = k;
    k = 0;
    for (const t of run.tasks) { const v = objective.tasks[k] || (objective.tasks[k] = {}); v.id = t.def.id; v.text = t.text; v.done = t.done; k++; }
    objective.tasks.length = k;
    const c = run.counter || (run.pending ? null : run.cond?.progress());
    if (c && c.total > 0) { counterView.n = c.n; counterView.total = c.total; counterView.label = c.label ?? run.step?.counter ?? ''; counterView.next = c.next || 0; objective.counter = counterView; } else objective.counter = null;
    if (run.timeLeft != null) { timerView.remaining = Math.max(0, run.timeLeft); timerView.total = run.timeTotal; timerView.label = run.timeLabel; objective.timer = timerView; } else objective.timer = null;
    active.id = run.id; active.title = run.def.title; active.step = run.stepIndex; active.stepId = run.step?.id || ''; active.steps = run.def.steps.length;
    active.text = run.objectiveText; active.replay = run.replay; active.elapsed = run.elapsed; active.downs = run.downs;
  }

  // ---- run lifecycle -------------------------------------------------------------------------------------
  function newRun(def, o = {}) {
    const r = { def, id: def.id, replay: !!o.replay, stepIndex: -1, step: null, stepTime: 0, elapsed: 0, downs: 0, vars: {}, optState: {}, opt: [],
      groups: new Map(), waves: new Map(), counter: null, counterOwner: null, clock: def.clock || null, missionScope: createScope(), stepScope: null,
      cond: null, tasks: [], pending: 0, forceDone: false, failText: null, jump: null, cinematic: null, restoring: false, resumed: null,
      radioLines: [], radioPending: 0, extraMarkers: [], markerOverride: undefined, markerOpts: null, pickupSerial: 0,
      objectiveText: '', hintText: null, hintShown: false, timeLeft: null, timeTotal: 0, timeLabel: '', doneTasks: null, ctx: null,
      setObjective(text) { r.objectiveText = text; G.bus.emit('objective', { text }); },
      setMarkers(ref, opts) { r.markerOverride = ref ?? null; r.markerOpts = opts || null; markerT = 0; },
      addMarker(ref, opts = {}) { const m = { ref, label: opts.label || '', kind: opts.kind || 'objective', id: opts.id || `m${markerSerial++}`, remove() { const i = r.extraMarkers.indexOf(m); if (i >= 0) r.extraMarkers.splice(i, 1); markerT = 0; } }; r.extraMarkers.push(m); markerT = 0; return m; } };
    r.opt = def.optional.map((d) => ({ def: d, node: null, state: 'idle', text: fmtKeys(G, d.text) }));
    r.ctx = createContext(C, r);
    return r;
  }
  const stepIndexOf = (def, id) => def.steps.findIndex((s) => s.id === id);

  /** Top up to the guaranteed minimum so a checkpoint never leaves the player stranded. */
  function applyEnsure(e) {
    if (!e) return;
    for (const id of [].concat(e.weapons || [])) if (G.weapons && !G.weapons.has?.(id)) G.weapons.give?.(id);
    if (e.ammo) for (const id of Object.keys(e.ammo)) { const have = C.reserveOf(id); if (have == null) { if (run.restoring) G.weapons?.addAmmo?.(id, e.ammo[id]); } else if (have < e.ammo[id]) G.weapons?.addAmmo?.(id, e.ammo[id] - have); }
    if (e.medkits && C.inventory.count('medkit') < e.medkits) C.inventory.add('medkit', e.medkits - C.inventory.count('medkit'));
    if (e.cores && G.charge.cores < e.cores) G.charge.set(e.cores);
    if (e.health && G.player && G.player.health < e.health) G.player.heal?.(e.health - G.player.health);
  }

  function activateOptional(i) {
    for (const o of run.opt) {
      if (o.state !== 'idle') continue;
      const from = o.def.from ? stepIndexOf(run.def, o.def.from) : 0;
      if (i < from) continue;
      if (run.optState[o.def.id] === 'done' || run.optState[o.def.id] === 'failed') { o.state = run.optState[o.def.id]; continue; }   // first: a resumed run keeps what was finished
      if (o.def.until && i > stepIndexOf(run.def, o.def.until)) { o.state = 'missed'; continue; }
      o.state = 'active'; run.optState[o.def.id] = 'active';
      o.node = compileCondition(o.def.done, env); o.node.start(run.missionScope);
      o.failNode = o.def.fail ? compileCondition(o.def.fail, env) : null; o.failNode?.start(run.missionScope);
      if (!run.restoring) G.bus.emit('objective', { text: o.text, optional: true, id: o.def.id });
    }
  }

  function enterStep(i, o = {}) {
    const def = run.def, step = def.steps[i], ctx = run.ctx;
    run.stepIndex = i; run.step = step; run.stepTime = 0; run.pending = 0; run.forceDone = false; run.jump = null; run.failText = null;
    run.stepScope = createScope(); run.counter = null; run.counterOwner = null; run.waves.clear(); run.cinematic = null; run.tasks = [];
    run.radioLines = []; run.radioPending = 0; run.markerOverride = undefined; run.markerOpts = null; run.pickupSerial = 0;
    run.hintShown = false; run.hintText = null; run.timeLeft = null; run.restoring = !!o.restored;
    run.objectiveText = fmtKeys(G, step.text);
    if ((step.checkpoint || i === 0) && !o.restored) { C.checkpoints.save(`${run.id}:${step.id}`); if (i === 0 && !o.jumped) C.slice().start = clone(C.slice().checkpoint); }
    G.bus.emit('mission:step', { id: run.id, step: i, stepId: step.id, title: run.objectiveText, total: def.steps.length });
    G.bus.emit('objective', { text: run.objectiveText });
    if (step.time) C.setTimeOfDay(step.time, { fade: o.restored ? 0 : 4 });
    if (step.clock) run.clock = step.clock;
    if (step.music) ctx.music(step.music);
    applyEnsure(def.ensure); applyEnsure(step.ensure);
    activateOptional(i);
    for (const g of step.spawn) { if (typeof g === 'string') ctx.spawn(g); else if (g?.group) ctx.spawn(g.group, g.list || null, g); }
    for (const p of step.pickups) ctx.pickup(p);
    for (const it of step.interact) ctx.interact(it);
    if (step.waves) createWaves(C, run, step.waves, ctx);
    if (step.cinematic && !o.restored) ctx.cinematic(step.cinematic);
    if (step.radio.length && (!o.restored || o.replayRadio)) {
      // a line that has not started when its step ends is stale and is dropped, unless it says { keep: true }
      const speak = (l) => { const h = ctx.radio(l.who, l.text, l.opts); h.dropWithStep = !l.keep; run.radioLines.push(h); };
      for (const l of step.radio) {
        if (l.at > 0) { run.radioPending++; const t = C.timers.after(l.at, () => { run.radioPending--; speak(l); }, run.id); run.stepScope.add(() => t.cancel()); }
        else speak(l);
      }
    }
    if (step.timeLimit) {
      const tl = typeof step.timeLimit === 'number' ? { seconds: step.timeLimit } : step.timeLimit;
      run.timeTotal = run.timeLeft = tl.seconds * (G.prefs?.combat === 'story' ? 1.5 : 1); run.timeLabel = tl.text || '';
    }
    safe(`${run.id} step ${step.id} enter`, step.enter, ctx);
    // tasks: any-order sub-objectives; the step also needs its own `done` when one is given
    const doneBefore = o.restored ? run.doneTasks : null;
    for (const t of step.tasks) { const node = compileCondition(t.done, env); node.start(run.stepScope); run.tasks.push({ def: t, node, done: !!doneBefore?.includes(t.id), text: fmtKeys(G, t.text) }); }
    run.doneTasks = null;
    let spec = step.done;
    if (spec === undefined) spec = step.tasks.length ? true : step.waves ? { waves: true } : step.spawn.length ? { cleared: step.spawn.map((g) => (typeof g === 'string' ? g : g.group)) }
      : step.interact.length ? { interact: step.interact.map((x) => x.id).filter(Boolean) } : step.cinematic ? { cinematic: true } : step.radio.length ? { radio: true } : 'manual';
    run.cond = compileCondition(spec, env); run.cond.start(run.stepScope);
    run.failNode = step.fail ? compileCondition(step.fail, env) : null; run.failNode?.start(run.stepScope);
    run.restoring = false; run.resumed = null;
    markerT = 0; syncObjective();
  }

  function completeStep() {
    const step = run.step, ctx = run.ctx;
    G.bus.emit('objective', { text: run.objectiveText, done: true });
    if (step.sets) for (const k of Object.keys(step.sets)) G.flags.set(k, step.sets[k]);
    safe(`${run.id} step ${step.id} onDone`, step.onDone, ctx);
    leaveStep();
    if (!run) return;                                          // onDone ended the mission
    for (const o of run.opt) if (o.state === 'active' && o.def.until === step.id) { o.state = 'missed'; run.optState[o.def.id] = 'missed'; }
    run.pending = Math.max(0.0001, step.pause ?? 0.8);           // a beat with the objective ticked before the next one appears
    markerT = 0;
  }
  function leaveStep() {
    if (!run?.stepScope) return;
    const step = run.step;
    for (const l of run.radioLines) if (l.state === 'queued' && l.dropWithStep) l.cancel();
    safe(`${run.id} step ${step?.id} exit`, step?.exit, run.ctx);
    run.stepScope.dispose(); run.stepScope = null; run.waves.clear(); run.tasks = []; run.cond = null; run.failNode = null;
    run.counter = null; run.counterOwner = null; run.timeLeft = null; run.extraMarkers.length = 0;
  }
  function advance() {
    run.pending = 0;
    let next = run.stepIndex + 1;
    if (run.jump) { const j = stepIndexOf(run.def, run.jump); if (j >= 0) next = j; else console.warn(`[campaign] ${run.id}: goto unknown step "${run.jump}"`); run.jump = null; }
    if (next >= run.def.steps.length) finish(); else enterStep(next);
  }

  function pay(reward, reason) {
    const paid = {};
    if (!reward) return paid;
    if (reward.credits) { C.economy.add(reward.credits, reason); paid.credits = reward.credits; }
    if (reward.cores) { G.charge.add(reward.cores); paid.cores = reward.cores; }
    if (reward.medkits) { C.inventory.add('medkit', reward.medkits); paid.medkits = reward.medkits; }
    if (reward.items) for (const id of Object.keys(reward.items)) { const v = reward.items[id]; C.inventory.add(id, typeof v === 'number' ? v : v.count ?? 1, typeof v === 'object' ? v.def : null); (paid.items ||= {})[id] = typeof v === 'number' ? v : v.count ?? 1; }
    if (reward.weapon) for (const id of [].concat(reward.weapon)) { G.weapons?.give?.(id); (paid.weapons ||= []).push(id); }
    return paid;
  }

  /** Dispose everything the active mission created. The saved state is untouched. */
  function teardown(keepRadio = false) {
    if (!run) return;
    leaveStep();
    run.missionScope.dispose();
    if (!keepRadio) C.radio.clear({ tag: run.id });           // a completed mission lets its closing lines play out
    run = null; frozen = false;
    active.id = null; markerT = 0; syncObjective();
  }

  /** After a replay: return the items that were set aside when it started. */
  function giveBack(items) { if (items) for (const it of Object.keys(items)) { const n = items[it] - C.inventory.count(it); if (n > 0) C.inventory.add(it, n); } }
  // items a mission hands out (keys, quest items) are remembered, so a replay can start without them
  G.bus.on('inventory:changed', (e) => {
    if (!run || frozen || !e?.id || !(e.delta > 0) || e.id.startsWith('upgrade.') || C.inventory.def(e.id).kind === 'consumable') return;
    (rec(run.id).items ||= {})[e.id] = true;
  });

  function finish() {
    const def = run.def, ctx = run.ctx, s = C.slice(), r = rec(def.id);
    const before = new Map(); for (const d of registry.values()) before.set(d.id, api.state(d.id));
    safe(`${def.id} onComplete`, def.onComplete, ctx);
    const first = r.completions === 0;
    let optDone = 0; for (const o of run.opt) if (o.state === 'done') { optDone++; r.optional[o.def.id] = true; }
    r.completions++; r.state = 'done';
    r.best = r.best == null ? Math.round(run.elapsed) : Math.min(r.best, Math.round(run.elapsed));
    const paid = first ? pay(def.reward, 'mission') : pay({ credits: Math.round((def.reward.credits || 0) * 0.2) }, 'replay');
    const result = { id: def.id, title: def.title, first, replay: run.replay, reward: paid, time: Math.round(run.elapsed), downs: run.downs,
      optional: { done: optDone, total: run.opt.length }, dev: def.dev, side: def.side };
    const roamFlags = s.active?.roamFlags || null, roamTod = s.active?.roamTod || null;
    giveBack(s.active?.roamItems);
    C.pickups.retag?.('mission', 'drop');                       // leftovers stay on the ground
    teardown(true);
    if (roamFlags) {                                            // a replay: put the world back the way it was, keep what was collected
      const now = G.flags.all(), merged = { ...roamFlags };
      for (const k of Object.keys(now)) if (KEEP_ON_REPLAY.test(k) && now[k]) merged[k] = now[k];
      G.flags.load(merged);
      if (roamTod) C.setTimeOfDay(roamTod, { fade: 2 });
    } else { G.flags.set(`mission.${def.id}`, 'done'); if (def.timeAfter) C.setTimeOfDay(def.timeAfter, { fade: 6 }); }
    s.active = null; s.checkpoint = null; s.start = null;
    if (s.held) keepGains(s.held);
    G.bus.emit('mission:complete', result);
    for (const d of registry.values()) if (before.get(d.id) === 'locked' && api.state(d.id) === 'available') G.bus.emit('mission:unlocked', { id: d.id, title: d.title });
    // A build can ship before every mission is written. Say so once instead of leaving the player without a marker.
    if (first && !def.side && !def.dev) {
      const after = [...registry.values()].filter((d) => !d.side && !d.dev && d.order > def.order).sort((x, y) => x.order - y.order)[0];
      if (after && !after.ready) G.bus.emit('ui:toast', { text: `Mission ${after.order} is not available yet. The district is open to explore.`, kind: 'info' });
    }
    G.audio?.music?.setState?.('victory', { fade: 0.5 });
    C.timers.after(9, () => { if (!run) G.audio?.music?.setState?.('explore', { fade: 3 }); }, 'music');
    for (const k of Object.keys(armed)) armed[k] = false;
    C.checkpoints.saveRoam('mission');
    syncObjective();
    if (s.held) C.timers.after(9, () => { if (!run && s.held) C.checkpoints.returnToHeld(registry.get(s.held.active.id)?.title || 'your mission'); }, 'held');
    return result;
  }

  /** Carry what was found and earned in the meantime over to the saves of the mission that was set aside. */
  function keepGains(h) {
    const from = h.from; if (!from) return;
    const flags = G.flags.all(), inv = C.inventory.snapshot(), owned = G.weapons?.owned || [], changed = Object.keys(flags).filter((k) => flags[k] !== from.flags[k]);
    for (const snap of [h.checkpoint, h.start]) {
      if (!snap) continue;
      snap.flags ||= {}; for (const k of changed) snap.flags[k] = flags[k];
      const to = snap.inv; if (to) {
        const credits = inv.credits - from.inv.credits; to.credits = Math.max(0, to.credits + credits); if (credits > 0) to.earned += credits;
        for (const k of Object.keys(inv.upgrades)) to.upgrades[k] = Math.max(to.upgrades[k] || 0, inv.upgrades[k]);
        for (const k of Object.keys(inv.items)) { const n = inv.items[k] - (from.inv.items[k] || 0); if (n > 0) to.items[k] = Math.min(C.inventory.max(k), (to.items[k] || 0) + n); }
        to.defs = { ...inv.defs, ...to.defs };
      }
      if (snap.weapons?.owned) for (const w of owned) if (!from.owned.includes(w) && !snap.weapons.owned.includes(w)) snap.weapons.owned.push(w);
    }
    h.from = null;
  }

  const nextStory = () => { let best = null; for (const d of registry.values()) if (!d.dev && !d.side && d.ready && api.state(d.id) === 'available' && (!best || d.order < best.order)) best = d; return best; };

  function roamUpdate(dt) {
    roamT -= dt; if (roamT > 0) return; roamT = 0.25;
    if (!G.session?.active || C.checkpoints.rebooting) return;
    playerPos(G, _q);
    for (const def of registry.values()) {
      if (!def.trigger || def.dev || !def.ready) continue;
      const avail = api.state(def.id) === 'available';
      if (def.trigger.prompt) {                                // briefing point with a prompt
        let h = roamHandles.get(def.id);
        if (avail && !h) { const p = resolvePos(G, def.trigger.at, new THREE.Vector3()); if (p) { p.y += 1.1; h = G.interact.add({ id: 'mission.' + def.id, pos: p, radius: Math.max(2.4, def.trigger.radius), prompt: fmtKeys(G, def.trigger.prompt), hold: 0.5, los: false, cone: 1.2, onUse: () => { api.start(def.id, null, { teleport: false }); } }); roamHandles.set(def.id, h); } }
        else if (!avail && h) { h.remove(); roamHandles.delete(def.id); }
        continue;
      }
      if (!avail) continue;
      const p = resolvePos(G, def.trigger.at, _p); if (!p) continue;
      const dx = _q.x - p.x, dz = _q.z - p.z, d2 = dx * dx + dz * dz, r = def.trigger.radius;
      if (d2 > (r + 3) * (r + 3)) armed[def.id] = true;
      else if (armed[def.id] && d2 <= r * r && Math.abs(_q.y - p.y) < 3 && C.combat !== 'combat' && G.player?.alive !== false) { api.start(def.id, null, { teleport: false }); return; }
    }
  }

  /** Anchor names and spawn groups a mission refers to that the loaded world does not have. */
  function missingPlaces(def) {
    const out = new Set(), w = G.world;
    if (!w) return [];
    const has = (n) => !!(w.anchor?.(n) || w.anchors?.[n]);
    const see = (r) => {
      if (typeof r === 'string') { if (r !== 'player' && !has(r)) out.add(r); }
      else if (Array.isArray(r)) { if (typeof r[0] !== 'number') r.forEach(see); }
      else if (r && typeof r === 'object') { if (r.anchor) see(r.anchor); else if (r.pos != null) see(r.pos); }
    };
    const cond = (c) => { if (!c || typeof c !== 'object') return; see(c.near); see(c.visited); for (const k of ['all', 'any']) if (Array.isArray(c[k])) c[k].forEach(cond); cond(c.not); };
    const group = (g) => { if (typeof g === 'string' && w.spawns && !(w.spawns(g) || []).length) out.add(`spawn group ${g}`); };
    const entries = (list) => { for (const e of list || []) { see(e.at ?? e.pos); (e.patrol || []).forEach(see); } };
    see(def.start); if (def.trigger) see(def.trigger.at);
    for (const o of def.optional) { cond(o.done); cond(o.fail); see(o.marker); }
    for (const st of def.steps) {
      cond(st.done); cond(st.fail); see(st.marker); see(st.at);
      for (const t of st.tasks) { cond(t.done); see(t.marker); }
      for (const i of st.interact) see(i.at ?? i.pos);
      for (const p of st.pickups) see(p.at ?? p.pos);
      for (const g of st.spawn) { if (typeof g === 'string') group(g); else if (g?.list) entries(g.list); else group(g?.group); }
      for (const wv of (st.waves && (st.waves.waves || st.waves.groups)) || []) { if (Array.isArray(wv)) entries(wv); else group(wv); }
      for (const sh of st.cinematic?.shots || []) { see(sh.pos); see(sh.look); }
    }
    return Array.from(out);
  }

  const api = {
    /** Register a mission definition (docs/MISSIONS.md). Returns false when it has errors. */
    register(def) {
      if (!def || !def.id) { console.error('[campaign] mission without an id', def); return false; }
      const m = normalizeMission(def), v = validateMission(m, def);
      reports.set(m.id || def.id, v);
      if (G.dev) for (const w of v.warnings) console.warn('[campaign]', w);
      if (v.errors.length) { for (const e of v.errors) console.error('[campaign]', e); return false; }
      registry.set(m.id, m); markerT = 0;
      return true;
    },
    /** Normalised definition by id. */
    def(id) { return registry.get(id) || null; },
    /** Missions for the select screen, in story order: [{ id, title, brief, order, state, time, clock, sector, side, dev, ready, completions, best, reward, optional: [{ id, text, done }], canContinue, held }]. `held`: set aside while another mission is played. */
    list() {
      const s = C.slice();
      return Array.from(registry.values()).sort((a, b) => a.order - b.order).map((d) => ({ id: d.id, title: d.title, brief: d.brief, order: d.order, state: api.state(d.id), time: d.time, clock: d.clock || null,
        sector: d.sector || null, side: d.side, dev: d.dev, ready: d.ready, completions: completions(d.id), best: s.missions[d.id]?.best ?? null, reward: d.reward,
        optional: d.optional.map((o) => ({ id: o.id, text: o.text, done: !!s.missions[d.id]?.optional?.[o.id] })), canContinue: !!(s.checkpoint && s.active && s.checkpoint.mission === d.id && s.active.id === d.id), held: s.held?.active?.id === d.id }));
    },
    /** 'locked' | 'available' | 'active' | 'done'. */
    state(id) {
      if (run?.id === id) return 'active';
      const d = registry.get(id); if (!d) return 'locked';
      if (completions(id) > 0) return 'done';
      if (!d.ready) return 'locked';
      if (d.dev) return 'available';
      const req = d.requires;
      if (typeof req === 'function') return safe(`${id} requires`, req, G) ? 'available' : 'locked';
      if (req) return [].concat(req).every((r) => completions(r) > 0) ? 'available' : 'locked';
      if (d.side) return 'available';
      let prev = null; for (const o of registry.values()) if (!o.dev && !o.side && o.order < d.order && (!prev || o.order > prev.order)) prev = o;
      return !prev || completions(prev.id) > 0 ? 'available' : 'locked';
    },
    /**
     * Start a mission. `checkpoint`: true or 'last' resumes its saved checkpoint; a step id jumps straight to that step (dev).
     * opts.teleport = false leaves the player where they stand (briefing triggers); opts.force ignores a locked state.
     */
    start(id, checkpoint = null, o = {}) {
      const def = registry.get(id);
      if (!def) { console.warn(`[campaign] unknown mission "${id}"`); return false; }
      if (!def.ready) { console.warn(`[campaign] mission "${id}" has no steps yet`); return false; }
      if (api.state(id) === 'locked' && !o.force && !G.dev) return false;
      const s = C.slice();
      if ((checkpoint === true || checkpoint === 'last') && s.checkpoint?.mission === id && s.active?.id === id) return C.checkpoints.apply(s.checkpoint, { replayRadio: true });
      if (s.held?.active?.id === id) { if (run) api.abort({ silent: true }); return api.resumeHeld(); }
      // Another mission is under way: set it aside with its checkpoint. finish() brings the player back to it.
      const held = !o.force && !s.held && s.active && !s.active.replay && s.active.id !== id && s.checkpoint?.mission === s.active.id ? clone({ active: s.active, checkpoint: s.checkpoint, start: s.start }) : null;
      if (run) api.abort({ silent: true });
      if (held) { s.held = held; held.from = { flags: G.flags.all(), inv: C.inventory.snapshot(), owned: (G.weapons?.owned || []).slice() }; }
      if (G.dev) for (const m of missingPlaces(def)) console.warn(`[campaign] ${id}: the world has no "${m}"`);
      const r = rec(id), replay = r.completions > 0;
      let roamFlags = null, roamTod = null;
      let roamItems = null;
      if (replay) {
        // A replay runs in the world as it was before this mission was first played. Collectibles found since are
        // kept; the mission's own pickups and the items it handed out go back so its objectives can be earned again.
        roamFlags = G.flags.all(); roamTod = C.tod;
        const base = { ...(r.base || {}) }, own = `pickup.${id}.`;
        for (const k of Object.keys(roamFlags)) if (KEEP_ON_REPLAY.test(k) && !k.startsWith(own) && roamFlags[k]) base[k] = roamFlags[k];
        G.flags.load(base);
        roamItems = {};
        for (const it of Object.keys(r.items || {})) { const n = C.inventory.count(it); if (n > 0) { C.inventory.remove(it, n); roamItems[it] = n; } }
      } else if (!r.base) r.base = G.flags.all();
      C.ambient?.clear();
      C.radio.clear();
      run = newRun(def, { replay });
      C.setTimeOfDay(def.time, { fade: o.teleport === false ? 3 : 0 });
      if (o.teleport !== false && def.start != null) { const p = resolvePos(G, def.start, new THREE.Vector3()); if (p) G.player?.teleport?.(p, resolveYaw(G, def.start, G.player?.yaw || 0)); }
      s.active = { id, replay, downs: 0, elapsed: 0, roamFlags, roamTod, roamItems };
      syncObjective();                                          // `active` must name this mission before anyone hears about it
      G.bus.emit('mission:start', { id, title: def.title, brief: def.brief, replay });
      if (def.music) run.ctx.music(def.music);
      safe(`${id} setup`, def.setup, run.ctx);
      safe(`${id} onStart`, def.onStart, run.ctx);
      const jump = typeof checkpoint === 'string' && checkpoint !== 'last' ? stepIndexOf(def, checkpoint) : -1;
      if (jump > 0) {                                           // dev: fast-forward the declarative parts of the skipped steps
        for (let i = 0; i < jump; i++) { const st = def.steps[i]; if (st.sets) for (const k of Object.keys(st.sets)) G.flags.set(k, st.sets[k]); safe(`${id} step ${st.id} skip`, st.skip, run.ctx); }
        const prev = def.steps[jump - 1], at = def.steps[jump].at ?? prev.at ?? prev.marker ?? prev.done?.near ?? prev.interact?.at ?? null;   // where the last skipped step ended
        if (at) run.ctx.teleport(at);
        enterStep(jump, { jumped: true });
      } else enterStep(0);
      return true;
    },
    /** The running mission: { id, title, step, stepId, steps, text, replay, elapsed, downs } or null. */
    get active() { return run ? active : null; },
    /** What the HUD shows: { text, done, optional: [{ id, text, done, failed }], tasks: [{ id, text, done }], counter: { n, total, label, next } | null, timer: { remaining, total, label } | null, hint, mission, title, step, steps, roam } or null. */
    get objective() { return objective.text ? objective : null; },
    /** World markers: [{ id, pos, label, kind: 'objective'|'optional'|'enemy'|'mission'|'info', distance, visible }]. */
    markers,
    /** Story clock 'HH:MM' of the running mission, or null. */
    get clock() { return run?.clock || null; },
    get journal() { return C.journal; },
    /** Finish the active mission now and pay its reward (the last step does this by itself). */
    complete() { if (!run) return null; leaveStep(); return finish(); },
    /** Start the active mission over from its beginning (world, inventory and position as they were then). */
    restart() {
      const s = C.slice();
      if (!run || !s.start) return false;
      s.active.downs = 0; s.active.elapsed = 0; run.downs = 0; run.elapsed = 0;
      s.checkpoint = clone(s.start);
      return C.checkpoints.apply(s.start, { replayRadio: true, fresh: true });
    },
    /** Go back to the last checkpoint of the active mission. */
    restartCheckpoint() { const s = C.slice(); if (!run || !s.checkpoint) return false; return C.checkpoints.apply(s.checkpoint, { respawn: true }); },
    /** Leave the active mission: the world returns to how it was when the mission began. */
    abort(o = {}) {
      if (!run) return false;
      const s = C.slice(), def = run.def, start = s.start, roamFlags = s.active?.roamFlags, roamTod = s.active?.roamTod, roamItems = s.active?.roamItems;
      safe(`${def.id} onAbort`, def.onAbort, run.ctx);
      s.active = null; s.checkpoint = null; s.start = null;
      if (start) C.checkpoints.apply({ ...start, run: null }, { silent: true }); else teardown();
      if (roamFlags) { G.flags.load(roamFlags); if (roamTod) C.setTimeOfDay(roamTod, { fade: 0 }); }
      giveBack(roamItems);
      for (const k of Object.keys(armed)) armed[k] = false;
      if (!o.silent) { G.bus.emit('mission:abort', { id: def.id }); C.checkpoints.saveRoam('abort'); }
      return true;
    },
    /** Go back to the mission that was set aside when another one was started, at its last checkpoint. */
    resumeHeld() {
      const s = C.slice(), h = s.held; if (!h) return false;
      s.held = null; s.active = h.active; s.checkpoint = h.checkpoint; s.start = h.start;
      return C.checkpoints.apply(h.checkpoint, { replayRadio: true });
    },
    /** Dev: complete the current step. */
    skip() { if (run) run.forceDone = true; },
    /** Dev: jump to a step of the active mission by id. */
    goto(stepId) { if (run) { run.jump = stepId; run.forceDone = true; } },
    /** Problems in every registered mission: { id: { errors, warnings } }. */
    validate() { const out = {}; for (const [id, v] of reports) { const d = registry.get(id); out[id] = { ...v, missing: d && d.ready ? missingPlaces(d) : [] }; } return out; },
    /** Dev snapshot of the runtime. */
    debug() { return run ? { id: run.id, step: run.stepIndex, stepId: run.step?.id, stepTime: +run.stepTime.toFixed(2), cond: run.cond?.type, pending: run.pending, groups: Array.from(run.groups.keys()).map((g) => `${g}:${run.ctx.alive(g)}/${run.groups.get(g).total}`), waves: Array.from(run.waves.values()).map((w) => `${w.id}:${w.wave}/${w.total}:${w.state}`), optional: run.opt.map((o) => `${o.def.id}:${o.state}`), vars: run.vars, timers: C.timers.count } : { roam: true, next: nextStory()?.id || null };
    },

    // ---- used by the campaign system and the checkpoint system ---------------------------------------------
    /** @private */ _run: () => run,
    /** @private stop stepping while the player reboots */ _freeze(v) { frozen = !!v; },
    /** @private */ _teardown: teardown,
    /** @private what a checkpoint stores about the mission */
    _capture() {
      if (!run) return null;
      const groups = [];
      for (const g of run.groups.values()) groups.push({ group: g.group, total: g.total, alert: g.alert, list: g.list, alive: run.ctx.alive(g.group) });
      return { id: run.id, step: run.stepIndex, stepId: run.step?.id, vars: clone(run.vars) || {}, optional: { ...run.optState }, tasks: run.tasks.filter((t) => t.done).map((t) => t.def.id),
        elapsed: run.elapsed, downs: run.downs, replay: run.replay, groups, clock: run.clock };
    },
    /** @private rebuild the run from a checkpoint */
    _resume(saved, o = {}) {
      const def = saved && registry.get(saved.id);
      if (!def || !def.ready) { C.slice().active = null; syncObjective(); return false; }
      const s = C.slice();
      run = newRun(def, { replay: saved.replay });
      run.vars = clone(saved.vars) || {}; run.optState = { ...(saved.optional || {}) };
      for (const k of Object.keys(run.optState)) if (run.optState[k] === 'active') delete run.optState[k];
      run.elapsed = o.fresh ? 0 : Math.max(saved.elapsed || 0, o.carry?.elapsed || 0, s.active?.elapsed || 0);
      run.downs = o.fresh ? 0 : Math.max(saved.downs || 0, o.carry?.downs || 0, s.active?.downs || 0);
      run.clock = saved.clock || def.clock || null;
      run.restoring = true; run.resumed = new Set();
      safe(`${def.id} setup`, def.setup, run.ctx);
      for (const g of saved.groups || []) {
        run.resumed.add(g.group);
        run.groups.set(g.group, { group: g.group, total: g.total, alert: g.alert, list: g.list });
        if (g.alive > 0 && G.enemies?.spawn) {
          const total = g.total; run.restoring = false;
          run.ctx.spawn(g.group, g.list || null, { alert: g.alert });
          run.restoring = true; run.groups.get(g.group).total = total; if (g.list) run.groups.get(g.group).list = g.list;
        }
      }
      let i = stepIndexOf(def, saved.stepId); if (i < 0) i = Math.min(Math.max(0, saved.step || 0), def.steps.length - 1);
      run.doneTasks = saved.tasks || null;
      if (!s.active || s.active.id !== def.id) s.active = { id: def.id, replay: !!saved.replay, downs: run.downs, elapsed: run.elapsed, roamFlags: null, roamTod: null };
      if (!o.silent) G.bus.emit('mission:start', { id: def.id, title: def.title, brief: def.brief, replay: run.replay, resumed: true });
      enterStep(i, { restored: true, replayRadio: !!o.replayRadio });
      return true;
    },
    update(dt) {
      if (!run) { roamUpdate(dt); markerT -= dt; if (markerT <= 0) { markerT = 0.5; rebuildMarkers(); syncObjective(); } else updateMarkers(); return; }
      if (frozen) return;
      run.elapsed += dt; run.stepTime += dt;
      const ctx = run.ctx, step = run.step, id = run.id;
      for (const w of run.waves.values()) w.update(dt);
      if (!run || run.id !== id) return;
      for (const o of run.opt) {
        if (o.state !== 'active') continue;
        if (o.node.test()) {
          o.state = 'done'; run.optState[o.def.id] = 'done';
          const paid = rec(id).optional[o.def.id] ? {} : pay(o.def.reward, 'optional');   // paid the first time only
          G.bus.emit('objective', { text: o.text, optional: true, done: true, id: o.def.id, reward: paid });
          safe(`${id} optional ${o.def.id} onDone`, o.def.onDone, ctx); markerT = 0;
        } else if (o.failNode?.test()) { o.state = 'failed'; run.optState[o.def.id] = 'failed'; G.bus.emit('objective', { text: o.text, optional: true, failed: true, id: o.def.id }); markerT = 0; }
      }
      if (!run.pending) {
        let all = true;
        for (const t of run.tasks) {
          if (t.done) continue;
          if (t.node.test()) { t.done = true; G.bus.emit('objective', { text: t.text, task: true, done: true, id: t.def.id }); safe(`${id} task ${t.def.id} onDone`, t.def.onDone, ctx); if (t.def.checkpoint && run) ctx.checkpoint(t.def.id); markerT = 0; }
          else all = false;
          if (!run || run.id !== id) return;
        }
        if (run.timeLeft != null) { run.timeLeft -= dt; if (run.timeLeft <= 0) { run.timeLeft = null; const tl = step.timeLimit; if (typeof tl === 'object' && tl.onExpire) safe(`${id} onExpire`, tl.onExpire, ctx); else run.failText = (typeof tl === 'object' && tl.failText) || step.failText || 'Out of time'; } }
        if (run.failNode?.test()) run.failText = step.failText || 'Objective failed';
        if (run.failText) { const text = run.failText; run.failText = null; C.checkpoints.rewind(fmtKeys(G, text)); return; }
        if (step.hint && !run.hintShown && run.stepTime >= step.hintAfter) {
          run.hintShown = true;
          const h = Array.isArray(step.hint) ? step.hint : ['JUNO', step.hint];
          run.hintText = fmtKeys(G, h[1]); ctx.radio(h[0], h[1], { priority: 1 });
        }
        if (run.forceDone || run.jump || (all && run.cond.test())) completeStep();
      } else { run.pending -= dt; if (run.pending <= 0) advance(); }
      if (!run) return;
      markerT -= dt; if (markerT <= 0) { markerT = 0.25; rebuildMarkers(); } else updateMarkers();
      syncObjective();
    },
    /** Session end. */
    reset() { teardown(); for (const h of roamHandles.values()) h.remove(); roamHandles.clear(); for (const k of Object.keys(armed)) delete armed[k]; markers.length = 0; objective.text = ''; },
  };
  return api;
}
