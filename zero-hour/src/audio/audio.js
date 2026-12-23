// ZERO HOUR audio system (stream AUDIO, docs/CONTRACTS.md 5.12). Publishes G.audio and plays the right sound
// for every canonical bus event. Everything you hear is synthesised at start-up from the recipes in
// synth/*.js (rendered in a worker into AudioBuffers); CC0 recordings listed in assets/manifest.d/audio.json
// are layered in when present.
//
// G.audio
//   unlock()                          create / resume the AudioContext; call from a user gesture (also automatic on
//                                     the first pointerdown or keydown). Returns Promise<boolean>.
//   play(name, { pos, volume, pitch, bus, follow, delay }) -> handle { stop(fade), pos, playing, setVolume, setPitch, setFilter }
//                                     pos omitted = flat (in the head). follow: an object with .pos to track.
//   loop(name, opts) -> handle { stop(), pos, setVolume, setPitch }      a managed loop: survives pauses and distance
//   music.setState('title'|'explore'|'tension'|'combat'|'boss'|'victory'|'silence', { fade })
//                                     changes land on the next bar. 'explore' / 'tension' set the resting state the
//                                     music returns to after a fight; 'boss', 'title', 'silence' hold until you say
//                                     otherwise; 'victory' plays its cue once and returns. Combat follows
//                                     'combat:state' by itself, and an alerted Aegis brings in the boss arrangement.
//   ambience.setZone(kind, { fade })  street | interior | hall | underground | rooftop | waterfront | industrial | silence
//                                     (also picks the reverb space). 'zone:enter' { ambience } does this for you.
//   ambience.addEmitter({ pos, kind, radius, volume, zone, power }) -> handle { stop(), pos, setVolume, enabled }
//                                     kind: transformer machinery generator fire steam alarm radio sign vent drip water
//                                     server sparks pump (aliases: electric hum neon fan engine ...). zone: only sounds
//                                     while flag power.<zone> is on (power: 'off' inverts, e.g. an alarm that stops).
//   duck(amount 0..1, seconds)        pull music and the world down for a moment
//   setVolume(bus, v)                 master | music | sfx | voice | ambience (the settings sliders call this for you)
//   names                             every sound name          has(name)   true once that sound is rendered
//   loaded 0..1, whenLoaded()         bank render progress      debug()     live voice / state numbers for tests
//
// SOUND NAMES (variations are picked at random with small pitch and level changes)
//   weapons   wpn_<sidearm|carbine|scatter|lance>_<fire|fire_oc|reload|reloaded>  wpn_lance_charge  wpn_switch  wpn_empty
//             wpn_ads_in  wpn_ads_out
//   impacts   hit_<concrete|asphalt|metal|wood|dirt|grass|glass|tile|grate|gravel|water|brick|plastic|carpet>
//             hit_enemy_shot  hit_robot  hit_robot_crit  hit_shield  explosion_small  explosion_large  sparks  steam_burst
//   player    step_<surface>  step_<surface>_sprint  step_<surface>_crouch  plr_jump  plr_land  plr_land_hard  plr_mantle
//             plr_slide  plr_ladder  plr_hit  plr_hit_shield  plr_shield_break  plr_shield_recharge  plr_shield_full
//             plr_heal  plr_lowhealth(loop)  plr_down  plr_respawn  abl_overcharge  abl_shield  abl_focus_in  abl_focus_out  abl_nova
//   machines  rob_<drone|hound|trooper|turret|aegis>_<servo|step|alert|lost|fire|windup|hurt|down>  rob_drone_rotor(loop)
//             rob_turret_idle(loop)  rob_aegis_shield(loop)  rob_shield_up  rob_shield_down  rob_spawn  rob_stun  rob_hack
//   world     door_<swing|slide|rollup|gate>_<open|close>  door_locked  door_unlock  power_on  power_off
//   terminals term_open  term_close  term_key  keypad_key  term_toggle  term_drop  term_dial  term_ok  term_error  term_hint  term_solved
//   LINK      wrist_open  wrist_close  wrist_key  wrist_ok  wrist_miss  wrist_hint  charge_gain
//   pickups   pickup_<ammo|health|shield|credits|core|item|key|weapon>  credits_spend  cache_open  log_found
//   stingers  objective_new  objective_done  checkpoint  mission_start  mission_complete  achievement
//   radio     radio_in  radio_out  pa_chime  radio_static(loop)  radio_voice_<juno|venn|tess|warden|other>(loop)
//   interface ui_click  ui_hover  ui_open  ui_close  ui_back  ui_denied  ui_toggle  ui_slider  toast_info  toast_good
//             toast_warn  pause_in  pause_out  boot_ready  interact_use
//   ambience  bed_<wind|wind_high|city|rain|water|room|tunnel|industrial>(loops)  em_<kind>(loops, see addEmitter)
//             spot_<siren|car|thunder|horn|buoy|creak|knock|drip|clang|flap|rattle|mooring|alarm|gutter|hiss|boom>
//   score     mus_* are the instrument samples the score sequences (music.js); use music.setState, not play()
//
// EVENT MAP (events.js). "flat" = not positioned; everything else plays at the event's position.
//   boot:ready                 boot_ready                          game:mode        pause_in / pause_out; world sounds freeze
//   session:start / end        ambience and music reset            settings:changed volumes, quality (HRTF budget), radioVoice
//   flag power.* / flags:restored  zone-gated emitters on or off   charge:changed   charge_gain when a core is earned
//   player:footstep            step_<surface>[_sprint|_crouch] by speed and crouch (flat)
//   player:jump / land / mantle  plr_jump, plr_land or plr_land_hard (speed > 9.5 m/s), plr_mantle
//   player:slide / ladder / fell (optional)  plr_slide, plr_ladder, a soft plr_respawn
//   player:damage              plr_hit_shield or plr_hit, plr_shield_break, heartbeat loop under 32 % health
//   player:shield { state } (optional)  plr_shield_break / plr_shield_recharge / plr_shield_full
//   player:heal / down / respawn  plr_heal or pickup_shield, plr_down (music falls silent), plr_respawn
//   weapon:fire                wpn_<id>_fire or _fire_oc (flat)    weapon:reload / reloaded   wpn_<id>_reload / _reloaded
//   weapon:switch / empty / ads  wpn_switch, wpn_empty, wpn_ads_in / wpn_ads_out
//   weapon:charge { on } (optional)  wpn_lance_charge while held
//   hit:world                  hit_<surface> at the point (enemy shots: hit_enemy_shot)
//   hit:enemy                  hit_shield, hit_robot_crit or hit_robot at the point
//   noise { kind: 'explosion' }  explosion_small, or explosion_large when radius >= 40 (one per blast: a robot's own
//                              enemy:destroyed explosion and the noise event that follows it sound once)
//   ability:used / end / denied  abl_<id> (focus: abl_focus_in, then abl_focus_out), ui_denied
//   enemy:spawn / alert / lost / fire / step / servo / damaged / destroyed
//                              rob_spawn, rob_<type>_<alert|lost|fire|step|servo|hurt|down>; destroyed adds an explosion
//   enemy:windup { duration } (optional)  rob_<type>_windup pitched to peak as the attack lands
//   enemy:shield { up }        rob_shield_up / rob_shield_down and the rob_aegis_shield hum while it is up
//   enemy:stunned / hacked (optional)  rob_stun, rob_hack (not when hacked ends with seconds: 0); enemy:leap: a fast servo
//   (roster)                   drones carry rob_drone_rotor and turrets rob_turret_idle for as long as they are in G.enemies.list
//   combat:state               music: calm = resting state, tension, combat
//   math:answered              wrist_ok / wrist_miss, or term_ok / term_error when context is 'terminal'
//   wrist:open / close / key   wrist_open, wrist_close, wrist_key          terminal:open / solved / closed  term_open, term_solved, term_close
//   puzzle:sfx { name } (optional)  key = term_key, toggle = term_toggle, drop = term_drop, dial = term_dial, keypad = keypad_key
//   interact:used / denied     interact_use, ui_denied
//   door:opened / locked       door_<type>_open, door_locked. type comes from the payload's `type`, else G.world.door(id).type, else 'swing'
//   flag door.<id>.open false  door_<type>_close from the moment the leaf starts to move (door:closed arrives when it has shut and
//                              only adds the latch if nothing announced the start). flag door.<id>.unlocked true: door_unlock
//   power:changed              power_on / power_off (at payload pos if given, otherwise flat), emitters re-gated
//   pickup                     cell = pickup_ammo, medkit = pickup_health, credits and salvage = pickup_credits, core = pickup_core,
//                              weapon = pickup_weapon, item = pickup_item (pickup_key when the item id mentions key, card or pass)
//   credits:changed            credits_spend on a purchase, pickup_credits on a reward
//   mission:start / complete   mission_start; mission_complete and the victory cue
//   objective / checkpoint / achievement  objective_new or objective_done, checkpoint, achievement (stingers queue, never stack)
//   radio { who, text, duration }  radio_in (WARDEN: pa_chime), then the speaker's band-limited voice texture for the
//                              line's length over light static, or the browser's speech voice when setting radioVoice is on;
//                              radio:end closes the channel with radio_out. Music and world duck under every line.
//   ui:toast / click / hover / open / close  toast_<info|good|warn>, ui_click, ui_hover, ui_open, ui_close
//   zone:enter { ambience }    ambience bed and reverb space cross-fade
//   No sound by design: boot:progress, input:lock, trigger:enter / exit, interact:target, inventory:changed, math:asked.
import { createEngine, SILENT } from './engine.js';
import { createAmbience } from './ambience.js';
import { createDirector } from './director.js';
import { bindEvents } from './events.js';
import { DEFS, NAMES, TOTAL, renderSound } from './bank.js';

const VOLUME_KEYS = { volMaster: 'master', volMusic: 'music', volSfx: 'sfx', volVoice: 'voice', volAmbience: 'ambience' };
let engine = null, ambience = null, director = null, events = null, worker = null;
let done = 0, loadedResolve = null, lastSlider = 0;
const loadedPromise = new Promise((r) => { loadedResolve = r; });

/** Render the bank in a module worker; if workers are not available, in small slices on the main thread. */
function renderBank() {
  const finish = () => { loadedResolve(true); };
  const onMain = (names) => {
    const queue = names.slice();
    const slice = () => {
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < 7) {
        const name = queue.shift(), d = DEFS[name];
        for (let v = 0; v < d.vars; v++) { try { const r = renderSound(name, v); engine.addBuffer(r.name, r.v, r.sr, r.channels); } catch (e) { console.warn('[audio] render failed', name, e); } done++; }
      }
      if (queue.length) setTimeout(slice, 12); else finish();
    };
    slice();
  };
  try {
    worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.done) { worker.terminate(); worker = null; finish(); }
      else if (m.error) { console.warn('[audio] render failed', m.name, m.error); done++; }
      else { engine.addBuffer(m.name, m.v, m.sr, m.channels); done++; }
    };
    worker.onerror = (e) => {                                       // no module workers here: carry on with whatever is missing
      e.preventDefault?.(); worker?.terminate(); worker = null;
      onMain(NAMES.filter((n) => !engine.has(n)));
    };
    worker.postMessage({ cmd: 'render' });
  } catch { onMain(NAMES); }
}

/** Layer CC0 recordings from the asset manifest over the synthesised bank: key "<sound name>" or "<sound name>.<n>". */
function loadSamples(G) {
  const man = G.assets?.manifest?.audio;
  if (!man) return;
  const groups = new Map();
  for (const key of Object.keys(man)) { const name = key.replace(/\.\d+$/, ''); if (DEFS[name]) { if (!groups.has(name)) groups.set(name, []); groups.get(name).push(key); } }
  if (!groups.size) return;
  engine.whenReady(async (ctx) => {
    await loadedPromise;
    for (const [name, keys] of groups) {
      try {
        const bufs = await Promise.all(keys.map((k) => G.assets.audioBuffer(k, ctx)));
        const replace = keys.some((k) => man[k].replace);
        engine.setBuffers(name, replace ? bufs : [...(engine.buffers.get(name) || []), ...bufs]);
      } catch (e) { console.warn('[audio] sample failed', name, e?.message || e); }
    }
  });
}

function applySetting(key, value) {
  if (VOLUME_KEYS[key]) {
    engine.setVolume(VOLUME_KEYS[key], value);
    const t = performance.now();                                      // let the slider be heard while it moves
    if ((key === 'volSfx' || key === 'volMaster') && t - lastSlider > 90) { lastSlider = t; engine.play('ui_slider'); }
  } else if (key === 'quality') engine.setQuality(value);
}

export default {
  name: 'audio',
  always: true,

  /** Build the engine, publish G.audio, subscribe to the bus and start rendering the sound bank. */
  init(G) {
    engine = createEngine(G);
    ambience = createAmbience(engine, G);
    director = createDirector(G, engine);
    const s = G.settings;
    for (const key of Object.keys(VOLUME_KEYS)) { const v = s?.get(key); if (typeof v === 'number') engine.setVolume(VOLUME_KEYS[key], v); }
    engine.setQuality(s?.get('quality') || 'auto');
    engine.setMode(G.state?.mode || 'boot');

    G.audio = {
      /** Create / resume the AudioContext. Must run inside a user gesture the first time. @returns {Promise<boolean>} */
      unlock: () => engine.unlock(),
      /** Play a one-shot. @param {string} name @param {{pos?:object, volume?:number, pitch?:number, bus?:string, follow?:object, delay?:number}} [o] @returns handle */
      play: (name, o) => engine.play(name, o),
      /** Start a managed loop. Same options as play. @returns handle { stop(), pos, setVolume, setPitch } */
      loop: (name, o) => engine.loop(name, o),
      music: {
        /** @param {'title'|'explore'|'tension'|'combat'|'boss'|'victory'|'silence'} state @param {{fade?:number, immediate?:boolean}} [o] */
        setState: (state, o) => director.setState(state, o),
        /** The state sounding now, and the one the music is heading for (changes land on bar lines). */
        get state() { return director.state; }, get target() { return director.target; }, states: director.states,
      },
      ambience: {
        /** @param {string} kind zone kind @param {{fade?:number}} [o] */
        setZone: (kind, o) => ambience.setZone(kind, o),
        /** @param {{pos:object, kind:string, radius?:number, volume?:number, zone?:string, power?:'on'|'off'}} o @returns handle */
        addEmitter: (o) => ambience.addEmitter(o),
        /** Remove every emitter (before rebuilding the district). */
        clearEmitters: () => ambience.clearEmitters(),
        /** Re-check zone-gated emitters against the power flags (the bus events do this for you). */
        syncPower: () => ambience.syncPower(),
        /** Bed level 0..1 on top of the ambience slider. */
        setLevel: (v, fade) => ambience.setLevel(v, fade),
        get kind() { return ambience.kind; }, kinds: ambience.kinds, zones: ambience.zones,
      },
      /** Pull music and world down. @param {number} amount 0..1 @param {number} seconds hold time */
      duck: (amount, seconds) => engine.duck(amount, seconds),
      /** @param {'master'|'music'|'sfx'|'voice'|'ambience'} bus @param {number} v 0..1 */
      setVolume: (bus, v) => engine.setVolume(bus, v),
      names: NAMES,
      /** True once `name` has been rendered and can sound. */
      has: (name) => engine.has(name),
      /** Play a stinger through the queue that keeps them from stacking. */
      sting: (name, volume) => events?.sting(name, volume),
      /** Switch the reverb space by hand: street | interior | hall | underground | rooftop | waterfront. */
      setSpace: (name, fade) => engine.setSpace(name, fade),
      get unlocked() { return engine.running; },
      /** Bank render progress 0..1. */
      get loaded() { return Math.min(1, done / TOTAL); },
      /** Resolves when every sound is rendered. */
      whenLoaded: () => loadedPromise,
      /** Numbers for tests and the dev overlay. */
      debug: () => ({ ...engine.debug(), loaded: done, total: TOTAL, music: director.debug(), ambience: { kind: ambience.kind, emitters: ambience.emitters }, enemyLoops: events?.enemyLoops ?? 0 }),
      SILENT,
    };

    events = bindEvents(G, { engine, score: director, ambience, setting: applySetting });
    renderBank();

    // Browsers only start audio from a gesture: take the first one, whatever it is.
    const gesture = () => { engine.unlock().then((ok) => { if (ok) for (const t of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(t, gesture, true); }); };
    for (const t of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(t, gesture, true);
    document.addEventListener('visibilitychange', () => engine.suspend(document.hidden));
    engine.whenReady(() => { director.update(); if (G.state?.mode === 'play' || G.state?.mode === 'cutscene') ambience.setZone(G.world?.zone?.ambience || (ambience.kind === 'silence' ? 'street' : ambience.kind), { fade: 1 }); });

    const params = new URLSearchParams(location.search);
    if (params.has('audiodev')) import('../dev/audio-debug.js').then((m) => m.default(G, { engine, ambience, director })).catch((e) => console.warn('[audio] dev helper', e));
  },

  /** After the district is built: pick up recorded samples from the manifest. */
  ready(G) { loadSamples(G); },

  /** Session start: handled on 'session:start' (events.js). */
  start() {},

  /** Session end: stop everything that belongs to the session. */
  reset() { events?.reset(); engine?.stopWorld(); },

  /** Every frame, in every mode. Uses real time: audio does not slow down with the simulation. */
  update(dt, G) {
    const rdt = G.time?.unscaledDt ?? dt;
    engine.update(rdt);
    ambience.update(rdt);
    events.update(rdt);
    director.update();
  },
};
