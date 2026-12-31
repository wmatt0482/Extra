// System 'campaign': wires up everything in docs/CONTRACTS.md section 5.14 except G.interact (interact.js loads earlier).
// G.missions, G.radio, G.checkpoints, G.economy, G.inventory, G.pickups, G.achievements, G.journal, G.prefs, plus the
// ambient patrol rules. Handles session start for { newGame }, { continue }, { mission, checkpoint } and { dev }.
// Mission scripters: docs/MISSIONS.md.
import * as THREE from 'three';
import { createTimers, resolvePos, resolveYaw } from './lib.js';
import { createRadio } from './radio.js';
import { createInventory } from './inventory.js';
import { createPickups } from './pickups.js';
import { createPorter } from './porter.js';
import { createPacer } from './pacer.js';
import { createAssist } from './assist.js';
import { createJournal } from './journal.js';
import { createAchievements } from './achievements.js';
import { createMissions } from './missions.js';
import { createCheckpoints } from './checkpoints.js';
import { createAmbient } from './ambient.js';

const CAMPAIGN_DEFAULTS = { v: 1, missions: {}, active: null, checkpoint: null, start: null, roam: null, held: null };
export const PREF_DEFAULTS = { combat: 'standard', mathGrade: 4, mathAuto: true, mathDistance: 200, assist: 'auto', skills: [] };
// One file per mission in ./missions/. Each default-exports a definition (or an array of them).
const MISSION_FILES = ['m0_arena', 'm1', 'm2', 'm3', 'm4', 'm5', 'side'];

let teachT = 0;
/** The first time a machine gets within arm's reach, say that it can be shoved back. Once per profile. */
function teachShove(dt, G) {
  if ((teachT -= dt) > 0) return;
  teachT = 0.4; const P = G.player, s = C.slice();
  if (s.shoveKnown || C.cinematic || G.state.mode !== 'play' || !P?.alive || G.wrist?.isOpen) return;
  for (const e of G.enemies?.list || []) {
    if (e.type === 'turret' || e.type === 'drone' || !(e.hp > 0) || !e.pos || e.pos.distanceToSquared(P.pos) > 6.8) continue;
    s.shoveKnown = true; G.bus.emit('ui:toast', { text: `Too close? Press ${G.input.label('melee') || 'T'} to shove a machine back.`, kind: 'info' }); return;
  }
}

/** Campaign internals shared by the modules of this stream. Not a public API: other streams use G.*. */
const C = { G: null, tod: 'dusk', combat: 'calm', cinematic: null, mods: [] };

function freshState(G) {
  G.flags.load({}); C.inventory.reset(); G.charge.set(0);
}
/** Profile state without a position: what mission select starts from. */
function loadProfileState(G) {
  const roam = C.slice().roam;
  if (!roam) { freshState(G); return false; }
  G.flags.load(roam.flags || {}); C.inventory.restore(roam.inv); G.charge.set(roam.cores || 0);
  if (roam.weapons && G.weapons?.restore) { try { G.weapons.restore(roam.weapons); } catch (e) { console.error('[campaign] weapons.restore() threw', e); } }
  if (roam.tod) C.setTimeOfDay(roam.tod, { fade: 0 });
  return true;
}
function firstStory() { let best = null; for (const m of C.missions.list()) if (!m.dev && !m.side && m.ready && (!best || m.order < best.order)) best = m; return best; }
function placeAt(G, ref) { const p = resolvePos(G, ref, new THREE.Vector3()); if (p) G.player?.teleport?.(p, resolveYaw(G, ref, 0)); return !!p; }

function newGame(G) {
  G.save.resetSlice(C.sliceName, CAMPAIGN_DEFAULTS);
  G.save.resetSlice('journal', { radio: [], logs: {} });
  freshState(G);
  const first = firstStory();
  C.setTimeOfDay(first?.time || 'dusk', { fade: 0 });
  if (first && C.missions.start(first.id, null, { force: true })) return;
  // no scripted story mission yet: free roam from the Grid Response van
  if (G.world?.anchor?.('m1.start')) placeAt(G, 'm1.start');
  C.checkpoints.saveRoam('new');
}

export default {
  name: 'campaign',
  async init(G) {
    C.G = G;
    // ?dev sessions keep their own save so test runs never overwrite a real playthrough on this device
    C.sliceName = G.dev ? 'campaign.dev' : 'campaign';
    C.slice = () => G.save.slice(C.sliceName, CAMPAIGN_DEFAULTS);
    C.timers = createTimers();
    const inv = createInventory(G);
    C.economy = inv.economy; C.inventory = inv.inventory;
    C.journal = createJournal(C);
    C.radio = createRadio(G, { onLine: (line) => C.journal.logRadio(line) });
    C.pickups = createPickups(G, { inventory: C.inventory, economy: C.economy });
    C.porter = createPorter(G, { inventory: C.inventory, pickups: C.pickups });
    C.achievements = createAchievements(G);
    C.missions = createMissions(C);
    C.checkpoints = createCheckpoints(C);
    C.ambient = createAmbient(C);
    C.pacer = createPacer(C);
    C.assist = createAssist(C);
    /** Time of day goes through here so saves know it. */
    C.setTimeOfDay = (name, o) => { if (!name) return; C.tod = name; G.gfx?.setTimeOfDay?.(name, o); };
    /** Spare ammunition for a weapon: a number, Infinity for a recharging cell, or null when the weapons system does not say. */
    C.reserveOf = (id) => {
      const w = G.weapons; if (!w) return null;
      if (typeof w.reserveOf === 'function') return w.reserveOf(id);
      const cur = w.current; if (cur && cur.id === id && typeof cur.reserve === 'number') return cur.reserve;
      let a = null; try { a = w.snapshot?.()?.ammo?.[id]; } catch { a = null; }      // PLAYER's save format: [inMagazine, reserve or -1 for unlimited]
      if (Array.isArray(a) && typeof a[1] === 'number') return a[1] < 0 ? Infinity : a[1];
      return null;
    };

    G.radio = C.radio; G.economy = C.economy; G.inventory = C.inventory; G.pickups = C.pickups; G.porter = C.porter; G.journal = C.journal;
    G.achievements = C.achievements; G.missions = C.missions; G.checkpoints = C.checkpoints; G.ambient = C.ambient; G.pacer = C.pacer; G.assist = C.assist;
    // per-profile options: always the active profile's slice
    Object.defineProperty(G, 'prefs', { configurable: true, get: () => G.save.slice('prefs', PREF_DEFAULTS) });

    G.bus.on('weapon:shove', () => { C.slice().shoveKnown = true; });
    G.bus.on('combat:state', (e) => { C.combat = e?.state || 'calm'; });
    // Medkits: the 'heal' action when the input map has one, H otherwise.
    C.healKey = false;
    G.input.onKey((e) => { if (e.code === 'KeyH' && !e.repeat && !('heal' in G.input.bindings())) C.healKey = true; });

    C.mods = await Promise.all(MISSION_FILES.map(async (f) => {
      try { return (await import(`./missions/${f}.js`)).default; } catch (e) { console.error(`[campaign] mission file "${f}.js" failed to load`, e); return null; }
    }));
    // dev helpers, each behind its own URL parameter
    if (G.params.has('standins')) (await import('../dev/campaign-standins.js')).install(G, C);
    if (G.params.has('devhud')) (await import('../dev/campaign-hud.js')).install(G, C);
  },

  ready(G) {
    for (const mod of C.mods) for (const def of [].concat(mod || [])) {
      if (!def) continue;
      if (def.dev && !G.state.arena) continue;                 // drill missions exist only in the test arena
      C.missions.register(def);
    }
    C.ambient.refresh();
  },

  start(G, opts = {}) {
    C.timers.clear(); C.radio.clear(); C.missions.reset(); C.pickups.reset(); C.checkpoints.reset(); C.ambient.reset(); C.pacer.reset(); C.assist.reset();
    C.combat = 'calm'; C.cinematic = null; C.healKey = false;
    C.pickups.seed(0x5eed + Object.keys(C.slice().missions).length);
    let mode = opts.newGame ? 'new' : opts.continue ? 'continue' : opts.mission ? 'mission' : 'roam';
    if (opts.dev) { if (G.params.has('continue')) mode = 'continue'; else if (G.params.has('newgame')) mode = 'new'; }
    if (mode === 'new') { newGame(G); if (opts.dev && opts.mission && C.missions.active?.id !== opts.mission) C.missions.start(opts.mission, opts.checkpoint || null, { force: true }); }
    else if (mode === 'continue') { if (!C.checkpoints.load()) newGame(G); }
    else if (mode === 'mission') {
      if (opts.dev) freshState(G); else loadProfileState(G);
      if (!C.missions.start(opts.mission, opts.checkpoint || null, { force: !!opts.dev })) { C.pickups.syncWorld(); C.checkpoints.saveRoam('start'); }
    } else {                                                    // plain or dev free roam
      if (opts.dev) freshState(G); else if (!C.checkpoints.load()) freshState(G);
      if (!C.slice().roam) C.checkpoints.saveRoam('start');
    }
    if (opts.spawn && opts.spawn.length >= 3) G.player?.teleport?.(new THREE.Vector3(opts.spawn[0], opts.spawn[1], opts.spawn[2]), G.player?.yaw || 0);
  },

  reset(G) {
    if (!C.missions._run() && G.player?.alive !== false && !C.checkpoints.rebooting && C.slice().roam) C.checkpoints.saveRoam('quit');
    C.cinematic?.stop(true);
    C.missions.reset(); C.porter.reset(); C.pickups.reset(); C.radio.clear(); C.timers.clear(); C.checkpoints.reset(); C.ambient.clear(); C.ambient.reset(); C.assist.trail.clear();
    G.save.flush();
  },

  update(dt, G) {
    const real = G.time.unscaledDt;
    C.timers.update(dt);
    C.radio.update(real);
    C.checkpoints.update(real);
    C.missions.update(dt);
    C.ambient.update(dt);
    C.pickups.update(dt);
    C.porter.update(dt, !!C.cinematic);
    teachShove(dt, G);
    C.pacer.update(dt);
    C.assist.update(dt);
    if (C.healKey || G.input.pressed('heal')) { C.healKey = false; if (G.state.mode === 'play' && G.input.context === 'game') C.inventory.use('medkit'); }
  },

  lateUpdate(dt, G) { C.cinematic?.update(G.time.unscaledDt); },
};
