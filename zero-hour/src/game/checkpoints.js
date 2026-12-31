// G.checkpoints: saving and restoring. A save is one plain-JSON snapshot: player, weapons, inventory, credits,
// charge cores, the flag table, time of day, and the mission run (mission, step, vars, optional objectives, live
// enemy groups, mission pickups). Missions save on checkpoint steps; free roam autosaves when something changes.
// 'player:down' starts a short reboot, then the last checkpoint is restored and 'player:respawn' is emitted.
import * as THREE from 'three';
import { playerPos, arr3 } from './lib.js';

export const REBOOT_SECONDS = 2.4;      // player down -> respawn
const REWIND_SECONDS = 1.4;             // failed objective -> back to the checkpoint
const _p = new THREE.Vector3();
// Juno's lines after a reboot. One per respawn, in rotation.
const QUIPS = [
  'Suit reboot complete. You are back at the last safe point. Shake it off.',
  'Vitals are steady again. Let us take that one a little more carefully.',
  'Got you back online, Relay. Same plan, better luck.',
  'Reboot done. The machines have reset too, so try a different angle.',
  'Back on your feet. Use cover, and check your charge cores before you push.',
];

export function createCheckpoints(C) {
  const G = C.G;
  let reboot = null, autosave = 0, periodic = 45, quip = 0;
  const snapOf = (sys) => { try { return sys?.snapshot?.() ?? null; } catch (e) { console.error('[campaign] snapshot() threw', e); return null; } };

  /** Everything needed to come back to this moment, as plain JSON. */
  function capture(id) {
    const pp = playerPos(G, _p);
    return JSON.parse(JSON.stringify({
      v: 1, id, mission: C.missions._run()?.id || null, t: G.time.now, at: Date.now(), tod: C.tod,
      pos: arr3(pp), yaw: G.player?.yaw ?? 0,
      player: snapOf(G.player), weapons: snapOf(G.weapons), abilities: snapOf(G.abilities),
      cores: G.charge.cores, inv: C.inventory.snapshot(), flags: G.flags.all(),
      run: C.missions._capture(), pickups: C.pickups.capture('mission'),
    }));
  }
  function placePlayer(snap) {
    const p = G.player;
    if (!snap.pos) return;
    _p.set(snap.pos[0], snap.pos[1], snap.pos[2]);
    if (p?.teleport) { if (!p.pos || p.pos.distanceToSquared(_p) > 0.25) p.teleport(_p, snap.yaw || 0); }
    else G.cam?.(_p.x, _p.y + 1.65, _p.z, ((snap.yaw || 0) * 180) / Math.PI, 0);
  }
  function restorePlayer(snap, fullHealth) {
    const p = G.player;
    if (p?.restore && snap.player) { try { p.restore(snap.player); } catch (e) { console.error('[campaign] player.restore() threw', e); } }
    placePlayer(snap);
    if (p && fullHealth) { if (p.health < p.maxHealth) p.heal?.(p.maxHealth - p.health); if (p.shield < p.maxShield) p.addShield?.(p.maxShield - p.shield); }
  }

  /**
   * Put the game back into a snapshot.
   * @param {object} snap from capture()
   * @param {object} [o] { respawn: full health and shield, replayRadio: speak the step's lines again, fresh: zero the mission clock, silent }
   */
  function apply(snap, o = {}) {
    if (!snap) return false;
    const run = C.missions._run();
    const carry = run ? { downs: run.downs, elapsed: run.elapsed } : null;
    reboot = null;
    C.cinematic?.stop(true);
    C.missions._teardown();
    C.radio.clear();
    G.enemies?.clear?.();
    C.ambient?.grace(25);
    C.pickups.clear('drop'); C.pickups.clear('mission');
    G.flags.load(snap.flags || {});                 // the world and the persistent pickups resync from 'flags:restored'
    C.inventory.restore(snap.inv);
    G.charge.set(snap.cores || 0);
    restorePlayer(snap, !!o.respawn);
    if (snap.weapons && G.weapons?.restore) { try { G.weapons.restore(snap.weapons); } catch (e) { console.error('[campaign] weapons.restore() threw', e); } }
    if (snap.abilities && G.abilities?.restore) { try { G.abilities.restore(snap.abilities); } catch (e) { console.error('[campaign] abilities.restore() threw', e); } }
    if (snap.tod) C.setTimeOfDay(snap.tod, { fade: 0 });
    C.pickups.restore(snap.pickups, 'mission');
    C.missions._resume(snap.run, { carry, replayRadio: o.replayRadio, fresh: o.fresh, silent: o.silent });
    autosave = 0; periodic = 45;
    return true;
  }

  function canSaveRoam() { return G.session?.active && !C.missions._run() && !reboot && G.player?.alive !== false && C.combat !== 'combat'; }
  function startReboot(kind, text) {
    if (reboot || !G.session?.active) return;
    reboot = { t: 0, total: kind === 'down' ? REBOOT_SECONDS : REWIND_SECONDS, kind };
    C.missions._freeze(true);
    const run = C.missions._run();
    if (run && kind === 'down') { run.downs++; const a = C.slice().active; if (a) { a.downs = run.downs; a.elapsed = run.elapsed; } }
    C.cinematic?.stop(true);
    G.bus.emit('checkpoint:reboot', { seconds: reboot.total, kind, text: text || null });
    if (text && kind !== 'held') G.bus.emit('ui:toast', { text, kind: 'warn' });
  }
  function respawn() {
    const kind = reboot.kind; reboot = null;
    const s = C.slice(), run = C.missions._run();
    if (kind === 'held' && s.held) {                  // back to the mission that was set aside
      C.missions._freeze(false); C.missions.resumeHeld();
      G.bus.emit('player:respawn', { pos: playerPos(G, _p), kind });
      return;
    }
    if (run) {
      const snap = (s.checkpoint?.mission === run.id && s.checkpoint) || s.start;
      if (snap) apply(snap, { respawn: true }); else { C.missions._freeze(false); restorePlayer(capture('here'), true); }
    } else {                                          // free roam: nothing is lost, you wake up at the last safe spot
      G.enemies?.clear?.(); C.ambient?.grace(30); C.pickups.clear('drop');
      const snap = s.roam || capture('here');
      restorePlayer({ pos: snap.pos, yaw: snap.yaw, player: snap.player }, true);
      C.missions._freeze(false);
    }
    G.bus.emit('player:respawn', { pos: playerPos(G, _p), kind });
    if (kind === 'down') C.radio.say('JUNO', C.assist?.respawnLine() || QUIPS[quip++ % QUIPS.length], { priority: 1 });
  }

  const api = {
    /** Save a mission checkpoint now. `id` is '<mission>:<step>' by convention. Emits 'checkpoint' { id, mission }. */
    save(id) {
      const s = C.slice(), run = C.missions._run();
      s.checkpoint = capture(id || (run ? `${run.id}:${run.step?.id}` : 'manual'));
      if (run && s.active) { s.active.elapsed = run.elapsed; s.active.downs = run.downs; }
      if (!run) s.roam = s.checkpoint;
      G.save.commit();
      G.bus.emit('checkpoint', { id: s.checkpoint.id, mission: s.checkpoint.mission });
      return s.checkpoint.id;
    },
    /** Free-roam autosave (position, inventory, world). Quiet: emits 'autosave'. */
    saveRoam(reason = 'auto') {
      if (C.missions._run()) return false;
      C.slice().roam = capture('roam'); G.save.commit(); autosave = 0; periodic = 45;
      G.bus.emit('autosave', { reason });
      return true;
    },
    /** Continue: restore the mission checkpoint if a mission was in progress, else the free-roam save. False when there is nothing to load. */
    load() {
      const s = C.slice();
      if (s.active && s.checkpoint && s.checkpoint.mission === s.active.id && C.missions.def(s.active.id)?.ready) return apply(s.checkpoint, { replayRadio: true });
      if (s.active) { s.active = null; s.checkpoint = null; s.start = null; }
      if (s.held) return C.missions.resumeHeld();
      if (s.roam) return apply(s.roam, {});
      return false;
    },
    /** True when Continue has something to load. */
    hasSave() { const s = C.slice(); return !!(s.roam || s.held || (s.active && s.checkpoint)); },
    /** For the Continue button: { mission, title, step, text, at } of what load() would restore, or null. */
    summary() {
      const l = C.slice(), s = !l.active && l.held ? { ...l.held, roam: l.roam } : l;
      if (s.active && s.checkpoint) { const d = C.missions.def(s.active.id); return { mission: s.active.id, title: d?.title || s.active.id, step: s.checkpoint.run?.step ?? 0, text: d?.steps[s.checkpoint.run?.step ?? 0]?.text || '', at: s.checkpoint.at }; }
      if (s.roam) return { mission: null, title: 'Free roam', step: 0, text: '', at: s.roam.at };
      return null;
    },
    /** The last save written: { id, mission, at } or null. */
    get last() { const s = C.slice(), c = (s.active && s.checkpoint) || s.roam; return c ? { id: c.id, mission: c.mission, at: c.at, step: c.run?.step ?? null } : null; },
    /** True during the reboot sequence. */
    get rebooting() { return !!reboot; },
    /** 0..1 through the reboot sequence (HUD overlay). */
    get rebootProgress() { return reboot ? Math.min(1, reboot.t / reboot.total) : 0; },
    /** Fail the current objective: a short rewind, then the last checkpoint. */
    rewind(text) { startReboot('fail', text || 'Objective failed'); },
    /** Fade out and go back to the mission that was set aside ('checkpoint:reboot' with kind 'held'). */
    returnToHeld(title) { startReboot('held', `Back to ${title}, where you left it.`); },
    /** @private */ apply, /** @private */ capture,
    /** Ask for a free-roam autosave soon (events call this). */
    touch() { if (!autosave) autosave = 2; },
    /** `dt` in real seconds while simulating. */
    update(dt) {
      if (reboot) { reboot.t += dt; if (reboot.t >= reboot.total) respawn(); return; }
      if (C.missions._run()) return;
      if (autosave > 0) { autosave -= dt; if (autosave <= 0) { if (canSaveRoam()) api.saveRoam('change'); else autosave = 1; } }
      periodic -= dt; if (periodic <= 0) { periodic = 45; if (canSaveRoam()) api.saveRoam('timer'); }
    },
    reset() { reboot = null; autosave = 0; periodic = 45; },
  };

  G.bus.on('player:down', () => startReboot('down'));
  const touch = () => { if (G.session?.active && !C.missions._run()) api.touch(); };
  G.bus.on('pickup', touch); G.bus.on('terminal:solved', touch);
  G.bus.on('credits:changed', (e) => { if (e?.reason !== 'restore') touch(); });
  G.bus.on('inventory:changed', (e) => { if (e?.id) touch(); });
  G.bus.on('flag', (e) => { if (/^(log|cache|civ|power|door|terminal|story)\./.test(e?.key || '')) touch(); });
  return api;
}
