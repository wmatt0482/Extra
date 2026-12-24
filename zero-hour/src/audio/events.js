// The event map: every canonical bus event (docs/CONTRACTS.md section 4) and the sound it makes.
// The table at the top of audio.js is the human-readable version of this file; keep the two in step.
//
// Conventions: the player's own sounds (weapon, footsteps, damage) play flat, in the head; everything
// else plays at its world position. A sound on a moving robot follows it. Nothing here allocates per
// event beyond what the engine needs for a voice.
import { SILENT } from './engine.js';
import { DEFS } from './bank.js';

const STEP_SURF = { concrete: 1, asphalt: 1, metal: 1, wood: 1, dirt: 1, grass: 1, glass: 1, tile: 1, grate: 1, gravel: 1, water: 1, brick: 1, plastic: 1, carpet: 1 };
const HIT_ALIAS = { stone: 'concrete', road: 'asphalt', steel: 'metal', sand: 'dirt', mud: 'dirt', foliage: 'grass', vegetation: 'grass', rubber: 'plastic', fabric: 'carpet', ceramic: 'tile' };
const WEAPONS = { sidearm: 1, carbine: 1, scatter: 1, lance: 1 };
const ROBOTS = { drone: 1, hound: 1, trooper: 1, turret: 1, aegis: 1 };
const PICKUP = { cell: 'pickup_ammo', ammo: 'pickup_ammo', energy: 'pickup_ammo', medkit: 'pickup_health', health: 'pickup_health', shield: 'pickup_shield', credits: 'pickup_credits',
  salvage: 'pickup_credits', core: 'pickup_core', weapon: 'pickup_weapon', item: 'pickup_item', key: 'pickup_key', keycard: 'pickup_key', log: 'log_found', cache: 'cache_open', upgrade: 'pickup_weapon' };
const DOORS = { swing: 'swing', slide: 'slide', sliding: 'slide', rollup: 'rollup', roller: 'rollup', shutter: 'rollup', garage: 'rollup', gate: 'gate', fence: 'gate', blast: 'slide', hatch: 'swing' };
/** Close sounds are the travel plus the slam; pitch stretches them to the door's travel time, DOOR_TAIL is the slam alone. */
const DOOR_PITCH = { rollup: 0.87, gate: 0.7 }, DOOR_TAIL = { swing: 0.32, slide: 0.36, rollup: 0.5, gate: 0.45 };
const VOICES = { juno: 'juno', venn: 'venn', tess: 'tess', warden: 'warden' };
const SPEECH = { juno: [1.1, 1.05], venn: [0.9, 0.95], tess: [1.25, 1.08], warden: [0.45, 0.85], relay: [1, 1], link: [1.5, 1.1] };   // [pitch, rate] for spoken radio lines
const STING_RANK = { objective_new: 1, objective_done: 2, checkpoint: 3, achievement: 3, mission_start: 4, mission_complete: 5 };
const ENEMY_LOOPS = { drone: 'rob_drone_rotor', turret: 'rob_turret_idle' };

/**
 * Subscribe to the bus and wire every event to the engine.
 * @param {object} G game context
 * @param {{ engine: object, score: object, ambience: object }} A the audio internals (score is the music director from audio.js)
 * @returns {{ update(dt:number): void, reset(): void, off(): void }} per-frame housekeeping, session reset, unsubscribe
 */
export function bindEvents(G, A) {
  const { engine, score, ambience } = A, bus = G.bus, offs = [];
  const on = (type, fn) => offs.push(bus.on(type, fn));
  const o = { pos: null, follow: null, volume: 1, pitch: 1, delay: 0, max: 0, prio: undefined, bus: undefined, loop: false, offset: 0, ref: 0, force: false };
  const opt = (pos, volume = 1, pitch = 1, follow = null) => { o.pos = pos; o.follow = follow; o.volume = volume; o.pitch = pitch; o.delay = 0; o.max = 0; o.prio = undefined; o.bus = undefined; o.loop = false; o.offset = 0; o.ref = 0; o.force = false; return o; };
  /** Flat (non-positional) one-shot. */
  const flat = (name, volume = 1, pitch = 1) => engine.play(name, opt(null, volume, pitch));
  /** One-shot at a world position; `mover` (an object with .pos) makes it follow. */
  const at = (name, pos, volume = 1, pitch = 1, mover = null) => (pos || mover ? engine.play(name, opt(mover ? null : pos, volume, pitch, mover)) : engine.play(name, opt(null, volume, pitch)));
  const now = () => engine.ctx?.currentTime ?? 0;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v);

  // --- small state ------------------------------------------------------------------------------------------
  let lowHealth = null, charge = null, reload = null, voice = null, statics = null, voiceEnd = 0, inPerson = false, speaking = false, sawShieldEvt = false, prevShield = -1;
  let lastSting = -9, lastStingRank = 0, lastPickup = -9, lastAnswer = -9, lastDoor = -9, aegisAlert = 0, enemyScan = 0, focusOn = false;
  const lastBoom = { t: -9, x: 0, z: 0 };
  const enemyLoops = new Map();          // enemy object -> loop handle
  const doorClosing = new Map();         // door id -> when its closing sound started
  let sessionT = -9;
  const shieldLoops = new Map();

  /** Stingers queue up instead of piling on top of each other; a bigger one cancels a smaller one that has not sounded yet. */
  function sting(name, volume = 1) {
    const t = now(), rank = STING_RANK[name] || 1, since = t - lastSting;
    if (since < 0.9 && rank < lastStingRank) return;                     // something more important is still speaking
    const delay = since < 0.45 && rank >= lastStingRank ? 0.45 - since : 0;
    opt(null, volume); o.delay = delay; engine.play(name, o);
    lastSting = t + delay; lastStingRank = rank;
  }
  function stopLoop(h, fade) { if (h && h !== SILENT) h.stop(fade); return null; }

  // --- radio -----------------------------------------------------------------------------------------------
  function radioStop(tail) {
    voice = stopLoop(voice, 0.08); statics = stopLoop(statics, 0.1);
    if (speaking) { try { window.speechSynthesis.cancel(); } catch { /* not available */ } speaking = false; }
    if (tail && voiceEnd !== 0 && !inPerson) flat('radio_out', 0.7);
    voiceEnd = 0;
  }
  function radio(e) {
    if (!e) return;
    const id = String(e.id || e.who || '').toLowerCase().replace(/^dr\.?\s*/, ''), pa = id === 'warden', dur = Math.max(0.6, +e.duration || 2.5);
    voice = stopLoop(voice, 0.05); statics = stopLoop(statics, 0.05);
    inPerson = id === 'resident';                                  // somebody in the street, close enough to hear: no radio around the words
    if (!inPerson) { flat(pa ? 'pa_chime' : 'radio_in', pa ? 0.8 : 0.75); engine.duck(0.4, dur + 0.2); }
    voiceEnd = dur + 0.05;
    const lead = pa ? 0.55 : 0.14;
    let spoken = false;
    if (G.settings?.get('radioVoice') && typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance && e.text) {
      try {                                                             // "Spoken radio lines": the browser's own voice reads the line
        const u = new window.SpeechSynthesisUtterance(String(e.text)), sp = SPEECH[id] || SPEECH.relay;
        u.pitch = sp[0]; u.rate = sp[1]; u.volume = cl((engine.volumes.master) * (engine.volumes.voice), 0, 1);
        u.onend = u.onerror = () => { speaking = false; };
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); speaking = spoken = true;
      } catch { spoken = false; }
    }
    if (!spoken) voice = engine.play(`radio_voice_${VOICES[id] || 'other'}`, optLoop(lead, 0.62));
    if (!inPerson) statics = engine.play('radio_static', optLoop(0.05, pa ? 0.16 : 0.3));
  }
  function optLoop(delay, volume) { opt(null, volume); o.loop = true; o.delay = delay; o.offset = Math.random() * 4; return o; }

  // --- boot, mode, session, settings -------------------------------------------------------------------------
  on('boot:ready', () => { flat('boot_ready', 0.8); });
  on('game:mode', (e) => {
    const mode = e?.mode, prev = e?.prev;
    engine.setMode(mode);
    if (mode === 'paused' && (prev === 'play' || prev === 'cutscene')) flat('pause_in');
    else if (mode === 'play' && prev === 'paused') flat('pause_out');
    const hush = mode !== 'play' && mode !== 'cutscene';                 // a radio line holds its breath while the game is held
    if (speaking) { try { if (hush) window.speechSynthesis.pause(); else window.speechSynthesis.resume(); } catch { /* ignore */ } }
    if (voice && voice !== SILENT) voice.setVolume(hush ? 0 : 0.62, 0.05);
    if (statics && statics !== SILENT) statics.setVolume(hush ? 0 : 0.3, 0.05);
    score.mode(mode, prev);
    if (mode === 'title') ambience.setZone('silence', { fade: 1.2 });
  });
  on('session:start', () => { reset(); sessionT = now(); score.session(true); ambience.setZone(zoneKind(), { fade: 1.5 }); ambience.syncPower(); });
  on('session:end', () => { reset(); engine.stopWorld(); score.session(false); });
  on('settings:changed', (e) => A.setting(e?.key, e?.value));
  on('flag', (e) => {
    const k = e?.key;
    if (typeof k !== 'string') return;
    if (k.startsWith('power.')) { ambience.syncPower(); return; }
    if (!k.startsWith('door.') || !engine.worldOn || now() - sessionT < 0.6) return;   // door state lives in flags door.<id>.open / .unlocked
    const dot = k.lastIndexOf('.'), id = k.slice(5, dot), what = k.slice(dot + 1), d = G.world?.door?.(id);
    if (!d || !d.pos) return;
    if (what === 'unlocked' && e.value) at('door_unlock', d.pos);
    else if (what === 'open' && !e.value) {                              // the leaf starts to close now; 'door:closed' only arrives when it has shut
      const type = DOORS[d.type] || 'swing';
      at(`door_${type}_close`, d.pos, 1, DOOR_PITCH[type] || 1); doorClosing.set(id, now());
    }
  });
  on('flags:restored', () => ambience.syncPower());
  on('charge:changed', (e) => { if (e && e.delta > 0) flat('charge_gain', 0.9, 1 + 0.04 * cl((e.cores || 1) - 1, 0, 6)); });   // each core a little higher: the bar filling up

  // --- player ------------------------------------------------------------------------------------------------
  on('player:footstep', (e) => {
    if (!e) return;
    const surf = STEP_SURF[e.surface] ? e.surface : HIT_ALIAS[e.surface] || 'concrete', sp = e.speed || 0;
    const gait = e.crouched ? '_crouch' : sp > 6 ? '_sprint' : '';
    flat(`step_${surf}${gait}`, e.crouched ? 0.7 : cl(0.55 + sp * 0.07, 0.6, 1.1));
  });
  on('player:jump', () => flat('plr_jump', 0.8));
  on('player:land', (e) => {
    const sp = e?.speed || 4, hard = sp > 9.5;
    flat(hard ? 'plr_land_hard' : 'plr_land', cl(0.45 + sp * 0.06, 0.5, 1.1));
    if (!hard && e?.surface && STEP_SURF[e.surface]) flat(`step_${e.surface}_sprint`, 0.8, 0.9);
  });
  on('player:mantle', () => flat('plr_mantle'));
  on('player:slide', () => flat('plr_slide'));
  on('player:ladder', () => flat('plr_ladder'));
  on('player:fell', () => flat('plr_respawn', 0.5, 1.15));
  on('player:damage', (e) => {
    if (!e) return;
    const amt = e.amount || 5, shielded = (e.shield || 0) > 0;
    flat(shielded ? 'plr_hit_shield' : 'plr_hit', cl(0.5 + amt * 0.025, 0.55, 1.15));
    if (!sawShieldEvt && prevShield > 0 && (e.shield || 0) <= 0) flat('plr_shield_break');
    prevShield = e.shield || 0;
    if (amt >= 25) engine.duck(0.3, 0.5);
    health(e.health);
  });
  on('player:shield', (e) => {
    sawShieldEvt = true;
    if (e?.state === 'broken') flat('plr_shield_break'); else if (e?.state === 'recharging') flat('plr_shield_recharge', 0.8); else if (e?.state === 'full') flat('plr_shield_full', 0.7);
  });
  on('player:heal', (e) => {
    if (e?.kind === 'shield') { prevShield = Math.max(prevShield, 1); if (now() - lastPickup > 0.25) flat('pickup_shield', 0.7); } else flat('plr_heal', 0.85);
    health(G.player?.health);
  });
  on('player:down', () => { lowHealth = stopLoop(lowHealth, 0.3); charge = stopLoop(charge, 0.05); flat('plr_down'); engine.duck(0.7, 2.2); score.down(); });
  on('player:respawn', () => { flat('plr_respawn'); prevShield = -1; health(G.player?.health ?? 100); score.respawn(); });
  /** The heartbeat under a third of your health. */
  function health(h) {
    if (h == null) return;
    const frac = h / (G.player?.maxHealth || 100), want = h > 0 && frac < 0.32;
    if (want && !(lowHealth && lowHealth.playing)) lowHealth = engine.loop('plr_lowhealth', { volume: 0.8, bus: 'sfx' });
    else if (!want && lowHealth) lowHealth = stopLoop(lowHealth, 0.6);
    if (want && lowHealth && lowHealth !== SILENT) lowHealth.setVolume(cl(1.15 - frac * 1.6, 0.5, 1));
  }

  // --- weapons -----------------------------------------------------------------------------------------------
  on('weapon:fire', (e) => {
    if (!e || !WEAPONS[e.id]) { if (e) flat('wpn_sidearm_fire'); return; }
    charge = stopLoop(charge, 0.03);
    flat(`wpn_${e.id}_fire${e.overcharged ? '_oc' : ''}`, e.id === 'lance' && e.power != null ? 0.75 + 0.3 * cl(e.power, 0, 1) : 1);
    if (e.id === 'lance' || e.id === 'scatter') engine.duck(e.overcharged ? 0.3 : 0.18, 0.25);
  });
  on('weapon:reload', (e) => { reload = WEAPONS[e?.id] ? flat(`wpn_${e.id}_reload`) : flat('wpn_sidearm_reload'); });
  on('weapon:reloadcancel', () => { reload = stopLoop(reload, 0.04); });
  on('weapon:reloaded', (e) => { reload = null; flat(WEAPONS[e?.id] ? `wpn_${e.id}_reloaded` : 'wpn_sidearm_reloaded'); });
  on('weapon:switch', () => { reload = stopLoop(reload, 0.04); charge = stopLoop(charge, 0.04); flat('wpn_switch'); });
  on('weapon:empty', () => flat('wpn_empty'));
  on('weapon:shove', () => { reload = stopLoop(reload, 0.04); flat('plr_mantle', 0.75, 1.35); flat('wpn_ads_in', 0.9, 0.75); });
  on('weapon:ads', (e) => flat(e?.on === false ? 'wpn_ads_out' : 'wpn_ads_in', 0.7));
  on('weapon:charge', (e) => { charge = stopLoop(charge, 0.06); if (e?.on) charge = flat('wpn_lance_charge'); });
  on('hit:world', (e) => {
    if (!e || !e.point) return;
    const s = DEFS[`hit_${e.surface}`] ? e.surface : HIT_ALIAS[e.surface] || 'concrete', enemy = e.source && e.source !== 'player';
    at(enemy ? 'hit_enemy_shot' : `hit_${s}`, e.point, enemy ? 0.9 : 1);
    if (!enemy && (e.weapon === 'lance' || e.weapon === 'scatter') && s === 'metal') at('sparks', e.point, 0.6);
  });
  on('hit:enemy', (e) => {
    if (!e || !e.point) return;
    at(e.shielded ? 'hit_shield' : e.crit ? 'hit_robot_crit' : 'hit_robot', e.point, cl(0.6 + (e.damage || 10) * 0.01, 0.6, 1.1));
  });
  on('noise', (e) => { if (e?.kind === 'explosion' && e.pos) boom(e.pos, (e.radius || 0) >= 40, 1); });
  /** One explosion per blast: a robot going up announces itself twice (enemy:destroyed, then noise), which must sound once. */
  function boom(pos, big, volume) {
    const t = now();
    if (t - lastBoom.t < 0.12 && Math.abs(pos.x - lastBoom.x) < 2.5 && Math.abs(pos.z - lastBoom.z) < 2.5) return;
    lastBoom.t = t; lastBoom.x = pos.x; lastBoom.z = pos.z;
    at(big ? 'explosion_large' : 'explosion_small', pos, volume);
    const L = engine.listener, d = Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z);
    if (d < 14) engine.duck(big ? 0.6 : 0.4, big ? 1.1 : 0.6);
  }
  on('ability:used', (e) => {
    const id = e?.id;
    if (id === 'overcharge') flat('abl_overcharge'); else if (id === 'shield') flat('abl_shield');
    else if (id === 'focus') { flat('abl_focus_in'); focusOn = true; } else if (id === 'nova') { flat('abl_nova'); engine.duck(0.55, 0.9); }
  });
  on('ability:end', (e) => { if (e?.id === 'focus' && focusOn) { focusOn = false; flat('abl_focus_out'); } });
  on('ability:denied', () => flat('ui_denied', 0.8));

  // --- machines ----------------------------------------------------------------------------------------------
  const rob = (e, what, volume = 1, pitch = 1) => { if (e && ROBOTS[e.type]) at(`rob_${e.type}_${what}`, e.pos, volume, pitch, e.enemy && e.enemy.pos ? e.enemy : null); };
  on('enemy:spawn', (e) => { if (e) at('rob_spawn', e.pos, 0.8); });
  on('enemy:alert', (e) => { rob(e, 'alert'); if (e?.type === 'aegis') { aegisAlert++; score.boss(true); } });
  on('enemy:lost', (e) => rob(e, 'lost', 0.8));
  on('enemy:fire', (e) => { if (e && ROBOTS[e.type]) at(`rob_${e.type}_fire`, e.pos); });
  on('enemy:step', (e) => rob(e, 'step'));
  on('enemy:servo', (e) => rob(e, 'servo', 0.8));
  on('enemy:windup', (e) => {
    if (!e || !ROBOTS[e.type]) return;
    const d = DEFS[`rob_${e.type}_windup`], len = d ? (engine.buffers.get(d.name)?.[0]?.duration || 0.6) : 0.6;
    rob(e, 'windup', 1, e.duration > 0.15 ? cl(len / e.duration, 0.7, 1.5) : 1);      // stretch the whine so it peaks as the attack lands
  });
  on('enemy:leap', (e) => rob(e, 'servo', 1, 1.3));
  on('enemy:damaged', (e) => rob(e, 'hurt', 0.9));
  on('enemy:destroyed', (e) => {
    if (!e) return;
    rob(e, 'down');
    if (e.pos) boom(e.pos, e.type === 'aegis', e.type === 'aegis' ? 1 : e.type === 'hound' || e.type === 'trooper' ? 0.55 : 0.75);
    dropEnemy(e.enemy);
    if (e.type === 'aegis') { aegisAlert = Math.max(0, aegisAlert - 1); if (!aegisAlert) score.boss(false); }
  });
  on('enemy:shield', (e) => {
    if (!e) return;
    at(e.up ? 'rob_shield_up' : 'rob_shield_down', e.pos, 1, 1, e.enemy && e.enemy.pos ? e.enemy : null);
    const en = e.enemy;
    if (!en) return;
    if (e.up && !shieldLoops.has(en)) shieldLoops.set(en, engine.loop('rob_aegis_shield', { follow: en, volume: 0.9 }));
    else if (!e.up && shieldLoops.has(en)) { stopLoop(shieldLoops.get(en), 0.15); shieldLoops.delete(en); }
  });
  on('enemy:stunned', (e) => { if (e) at('rob_stun', e.pos); });
  on('enemy:hacked', (e) => { if (e && e.seconds !== 0) at('rob_hack', e.pos); });
  on('combat:state', (e) => score.combat(e?.state || 'calm', e?.hostiles || 0));
  function dropEnemy(en) {
    if (!en) return;
    if (enemyLoops.has(en)) { stopLoop(enemyLoops.get(en), 0.25); enemyLoops.delete(en); }
    if (shieldLoops.has(en)) { stopLoop(shieldLoops.get(en), 0.15); shieldLoops.delete(en); }
  }
  /** Rotor and idle loops follow the live roster (G.enemies.list), so restored saves and pooled robots are covered too. */
  function scanEnemies() {
    const list = G.enemies?.list;
    for (const [en, h] of enemyLoops) if (en.alive === false || en.active === false || (list && !list.includes(en))) { stopLoop(h, 0.25); enemyLoops.delete(en); }
    for (const [en, h] of shieldLoops) if (en.alive === false || (list && !list.includes(en))) { stopLoop(h, 0.15); shieldLoops.delete(en); }
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const en = list[i], name = ENEMY_LOOPS[en.type];
      if (!name || en.alive === false || !en.pos || enemyLoops.has(en)) continue;
      enemyLoops.set(en, engine.loop(name, { follow: en, volume: 1 }));
    }
  }

  // --- LINK wrist computer, terminals, maths -------------------------------------------------------------------
  function answered(correct, terminal) {
    const t = now(); if (t - lastAnswer < 0.2) return; lastAnswer = t;
    flat(terminal ? (correct ? 'term_ok' : 'term_error') : (correct ? 'wrist_ok' : 'wrist_miss'));
  }
  on('math:answered', (e) => answered(!!e?.correct, e?.context === 'terminal'));
  on('wrist:answer', (e) => answered(!!e?.correct, false));
  on('puzzle:answer', (e) => answered(!!e?.correct, true));
  on('wrist:open', () => flat('wrist_open'));
  on('wrist:close', () => flat('wrist_close'));
  on('wrist:key', (e) => flat('wrist_key', 1, e?.key === 'erase' ? 0.8 : 1));
  on('terminal:open', () => flat('term_open'));
  on('terminal:closed', () => flat('term_close'));
  on('terminal:solved', () => { flat('term_solved'); lastSting = now(); lastStingRank = 3; });
  on('puzzle:hint', () => flat('term_hint'));
  on('puzzle:sfx', (e) => { const n = e?.name; flat(n === 'toggle' ? 'term_toggle' : n === 'drop' ? 'term_drop' : n === 'dial' ? 'term_dial' : n === 'keypad' ? 'keypad_key' : 'term_key'); });

  // --- world -------------------------------------------------------------------------------------------------
  on('interact:used', () => flat('interact_use', 0.8));
  on('interact:denied', () => flat('ui_denied', 0.8));
  function door(e, what) {
    if (!e) return;
    const t = now(); if (t - lastDoor < 0.03) return; lastDoor = t;
    const type = DOORS[e.type || G.world?.door?.(e.id)?.type] || 'swing';
    if (what === 'locked') at('door_locked', e.pos || null);
    else if (what === 'unlock') at('door_unlock', e.pos || null);
    else if (what === 'open') at(`door_${type}_open`, e.pos || null, 1, type === 'gate' ? 0.8 : 1);
    else if (t - (doorClosing.get(e.id) ?? -99) > 5) {                   // nobody announced the start of the swing: play just the latch
      const name = `door_${type}_close`, len = engine.buffers.get(name)?.[0]?.duration || 0.5;
      opt(e.pos || null); o.offset = Math.max(0, len - DOOR_TAIL[type]); engine.play(name, o);
    }
  }
  on('door:opened', (e) => door(e, 'open'));
  on('door:closed', (e) => door(e, 'close'));
  on('door:locked', (e) => door(e, 'locked'));
  on('door:unlocked', (e) => door(e, 'unlock'));
  on('power:changed', (e) => {
    if (!e) return;
    ambience.syncPower();
    if (!engine.worldOn) return;                                         // restoring a save replays power flags: stay quiet
    if (e.pos) at(e.on ? 'power_on' : 'power_off', e.pos); else flat(e.on ? 'power_on' : 'power_off', 0.9);
    if (e.on) engine.duck(0.35, 1.2);
  });
  on('pickup', (e) => {
    if (!e) return;
    const name = (e.kind === 'item' && /key|card|pass/i.test(String(e.item || e.id || ''))) ? 'pickup_key' : PICKUP[e.kind] || 'pickup_item';
    lastPickup = now();
    flat(name, 1, e.kind === 'salvage' ? 0.84 : 1);
  });
  on('credits:changed', (e) => {
    if (!e || !e.delta || e.reason === 'restore') return;
    if (e.delta < 0) flat('credits_spend'); else if (now() - lastPickup > 0.3) flat('pickup_credits', 0.8);
  });
  on('journal:log', () => flat('log_found'));
  on('zone:enter', (e) => { if (e) ambience.setZone(e.ambience || zoneKind(e.zone), {}); });
  function zoneKind(z) { z = z || G.world?.zone; return (z && typeof z === 'object' ? z.ambience : null) || G.world?.zone?.ambience || 'street'; }

  // --- missions, radio, interface ----------------------------------------------------------------------------
  on('mission:start', (e) => { if (!e?.resumed) sting('mission_start'); score.script(null); });
  on('mission:step', () => score.step());
  on('mission:complete', () => { sting('mission_complete'); score.victory(); });
  on('mission:wave', (e) => { if (e?.cleared || e?.done) sting('objective_done', 0.9); });
  on('objective', (e) => { if (!e || e.failed) { if (e?.failed) flat('toast_warn'); return; } sting(e.done ? 'objective_done' : 'objective_new', e.optional && !e.done ? 0.75 : 1); });
  on('checkpoint', () => sting('checkpoint'));
  on('achievement', () => sting('achievement'));
  on('radio', radio);
  on('radio:end', () => radioStop(true));
  on('ui:toast', (e) => {
    const t = now();
    if (t - lastPickup < 0.3 || t - lastSting < 0.3) return;            // the pickup or stinger already said it
    flat(e?.kind === 'good' ? 'toast_good' : e?.kind === 'warn' || e?.kind === 'bad' || e?.kind === 'error' ? 'toast_warn' : 'toast_info', 0.8);
  });
  on('ui:click', () => flat('ui_click'));
  on('ui:hover', () => flat('ui_hover', 0.7));
  on('ui:open', () => flat('ui_open', 0.8));
  on('ui:close', () => flat('ui_close', 0.8));

  // --- housekeeping -------------------------------------------------------------------------------------------
  /** Per frame (real seconds): end radio lines on time, keep robot loops in step with the roster. */
  function update(dt) {
    if (voiceEnd > 0 && engine.worldOn && (voiceEnd -= dt) <= 0) {      // a line's time is up (radio time only runs while the game does)
      voice = stopLoop(voice, 0.08); statics = stopLoop(statics, 0.25); voiceEnd = -1;
    }
    enemyScan -= dt;
    if (enemyScan <= 0) { enemyScan = 0.35; scanEnemies(); }
  }
  /** Session boundary: drop every per-session loop and tracker. */
  function reset() {
    lowHealth = stopLoop(lowHealth, 0.1); charge = stopLoop(charge, 0.05); reload = null; radioStop(false);
    for (const h of enemyLoops.values()) stopLoop(h, 0.1); enemyLoops.clear();
    for (const h of shieldLoops.values()) stopLoop(h, 0.1); shieldLoops.clear();
    doorClosing.clear(); aegisAlert = 0; prevShield = -1; focusOn = false; lastSting = lastPickup = lastAnswer = -9; lastStingRank = 0;
  }
  return { update, reset, off() { for (const f of offs) f(); offs.length = 0; }, sting, get enemyLoops() { return enemyLoops.size; } };
}
