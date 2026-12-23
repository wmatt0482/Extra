// The sound bank: every synthesised sound in the game as a named definition, plus how it is played back.
// Pure data and DSP (no Web Audio), so it loads on the main thread, in the synthesis worker and in Node.
//
// A definition:  { cat, vars, gen(kit, variation, info) -> Float32Array, sr?, ch?, loop?, ...playback overrides }
// Playback fields (defaults come from the category, see CATS):
//   bus    'sfx' | 'ui' | 'voice' | 'ambience' | 'music'   which volume slider and pause rule it obeys
//   vol    base gain                 pv   random pitch spread (+- fraction)      vv   random level spread (+- dB)
//   ref    metres at which it plays at full level (PannerNode refDistance, inverse rolloff)
//   max    metres beyond which it is not started at all (distance culling)
//   prio   0..10, who wins when the voice pool is full       poly  simultaneous copies allowed
//   gap    seconds before the same sound may retrigger       send  reverb send 0..1
import { createKit, hashStr } from './dsp.js';
import { defs as weapons } from './synth/weapons.js';
import { defs as player } from './synth/player.js';
import { defs as robots } from './synth/robots.js';
import { defs as world } from './synth/world.js';
import { defs as ui } from './synth/ui.js';
import { defs as ambience } from './synth/ambience.js';
import { defs as music } from './synth/music.js';

/** Playback defaults per category. Listed in render order: what the player hears first is rendered first. */
export const CATS = {
  ui: { bus: 'ui', vol: 0.8, pv: 0, vv: 0, prio: 8, poly: 3, gap: 0.02, send: 0 },
  wrist: { bus: 'ui', vol: 0.85, pv: 0, vv: 0, prio: 8, poly: 3, gap: 0.015, send: 0 },
  music: { bus: 'music', vol: 1, pv: 0, vv: 0, prio: 10, poly: 16, gap: 0, send: 0 },
  handling: { bus: 'sfx', vol: 0.8, pv: 0.03, vv: 1.5, ref: 1.5, max: 25, prio: 5, poly: 2, gap: 0.03, send: 0.15 },
  weapon: { bus: 'sfx', vol: 1, pv: 0.02, vv: 1, ref: 6, max: 150, prio: 9, poly: 4, gap: 0.03, send: 0.5 },
  step: { bus: 'sfx', vol: 0.62, pv: 0.05, vv: 2, ref: 1.6, max: 30, prio: 3, poly: 3, gap: 0.05, send: 0.25 },
  foley: { bus: 'sfx', vol: 0.8, pv: 0.05, vv: 1.5, ref: 1.6, max: 30, prio: 4, poly: 2, gap: 0.05, send: 0.25 },
  player: { bus: 'sfx', vol: 0.9, pv: 0.03, vv: 1, ref: 2, max: 40, prio: 8, poly: 2, gap: 0.04, send: 0.1 },
  impact: { bus: 'sfx', vol: 0.85, pv: 0.06, vv: 2, ref: 3, max: 75, prio: 4, poly: 3, gap: 0.02, send: 0.4 },
  pickup: { bus: 'ui', vol: 0.8, pv: 0.01, vv: 0, ref: 2, max: 30, prio: 6, poly: 2, gap: 0.05, send: 0 },
  terminal: { bus: 'ui', vol: 0.8, pv: 0, vv: 0, prio: 7, poly: 3, gap: 0.015, send: 0 },
  radio: { bus: 'voice', vol: 0.8, pv: 0, vv: 0, prio: 9, poly: 2, gap: 0.05, send: 0 },
  sting: { bus: 'ui', vol: 0.9, pv: 0, vv: 0, prio: 9, poly: 1, gap: 0.2, send: 0 },
  ability: { bus: 'sfx', vol: 0.95, pv: 0.01, vv: 0, ref: 3, max: 80, prio: 9, poly: 2, gap: 0.05, send: 0.3 },
  robotfire: { bus: 'sfx', vol: 0.9, pv: 0.03, vv: 1.5, ref: 5, max: 120, prio: 7, poly: 4, gap: 0.04, send: 0.45 },
  robot: { bus: 'sfx', vol: 0.85, pv: 0.05, vv: 2, ref: 3.5, max: 75, prio: 5, poly: 4, gap: 0.04, send: 0.35 },
  robotloop: { bus: 'sfx', vol: 0.5, pv: 0.03, vv: 0, ref: 3, max: 60, prio: 4, poly: 8, gap: 0, send: 0.2, loop: true },
  door: { bus: 'sfx', vol: 0.85, pv: 0.04, vv: 1, ref: 3, max: 55, prio: 5, poly: 2, gap: 0.05, send: 0.4 },
  fx: { bus: 'sfx', vol: 0.75, pv: 0.08, vv: 2, ref: 2.5, max: 45, prio: 3, poly: 3, gap: 0.03, send: 0.3 },
  explosion: { bus: 'sfx', vol: 1, pv: 0.05, vv: 1, ref: 10, max: 260, prio: 10, poly: 3, gap: 0.04, send: 0.6 },
  power: { bus: 'sfx', vol: 0.95, pv: 0.02, vv: 0, ref: 14, max: 300, prio: 9, poly: 2, gap: 0.1, send: 0.5 },
  bed: { sr: 32000, bus: 'ambience', vol: 1, pv: 0, vv: 0, prio: 10, poly: 2, gap: 0, send: 0, loop: true },
  emitter: { sr: 32000, bus: 'ambience', vol: 0.8, pv: 0.02, vv: 0, ref: 2.5, max: 40, prio: 2, poly: 6, gap: 0, send: 0.25, loop: true },
  spot: { sr: 32000, bus: 'ambience', vol: 0.8, pv: 0.06, vv: 3, ref: 18, max: 400, prio: 1, poly: 2, gap: 0.5, send: 0.5 },
};
const ORDER = Object.keys(CATS);

/** name -> full definition (category defaults merged in). */
export const DEFS = {};
for (const group of [weapons, player, robots, world, ui, ambience, music]) {
  for (const [name, d] of Object.entries(group)) {
    const cat = CATS[d.cat];
    if (!cat) throw new Error(`[audio] sound "${name}" has unknown category "${d.cat}"`);
    DEFS[name] = { name, sr: 44100, ch: 1, vars: 1, loop: false, ...cat, ...d };
  }
}
/** Every sound name, in render order. */
export const NAMES = Object.keys(DEFS).sort((a, b) => ORDER.indexOf(DEFS[a].cat) - ORDER.indexOf(DEFS[b].cat));

/**
 * Render one variation of one sound.
 * @param {string} name sound name
 * @param {number} v variation index (0 .. vars - 1); each has its own seed, so the set never changes between runs
 * @returns {{ name:string, v:number, sr:number, channels:Float32Array[] }}
 */
export function renderSound(name, v = 0) {
  const d = DEFS[name];
  if (!d) throw new Error('[audio] unknown sound ' + name);
  const channels = [];
  for (let c = 0; c < d.ch; c++) channels.push(d.gen(createKit(d.sr, hashStr(name) + v * 7919 + c * 104729), v, { ch: c }));
  if (d.ch === 2 && channels[0].length !== channels[1].length) { const n = Math.min(channels[0].length, channels[1].length); channels[0] = channels[0].subarray(0, n); channels[1] = channels[1].subarray(0, n); }
  return { name, v, sr: d.sr, channels };
}

/** Total number of buffers the bank renders (every variation of every sound). */
export const TOTAL = NAMES.reduce((n, name) => n + DEFS[name].vars, 0);
