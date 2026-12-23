// ZERO HOUR adaptive score, generated in code. One key (D minor), one tempo (116 BPM), one 16-bar harmonic
// cycle shared by every state, so states can change on any bar line and still make musical sense:
//
//   title    the theme in full on felt piano over pads, a far pulse, the clock ticking into each repeat
//   explore  sparse: low piano tones, pads, fragments of the theme, distant pulses between phrases
//   tension  the clock (tick / tock on the beat), a heartbeat, a nervous high string, staccato bass
//   combat   driving 16th bass ostinato (3-3-3-3-2-2 accents), drums, stabs, arpeggio; the theme on brass
//   boss     its own progression with a Phrygian flat second, half-time big drums, brass theme in octaves
//   victory  a four-bar cadence, flat-VI flat-VII I, landing on D major, then back to explore
//   silence  everything rings out
//
// The engine is a look-ahead step sequencer over any BaseAudioContext, so the same code plays live and
// renders offline for measurement (dev/audio.html). Percussion and struck voices are samples from the
// bank (synth/music.js); pads and the sub are live oscillators so their filter can follow the state.
import { ROOTS } from './synth/music.js';
import { makeImpulse, mtof } from './dsp.js';

export const BPM = 116, BEAT = 60 / BPM, STEP = BEAT / 4, BAR = BEAT * 4;
export const STATES = ['title', 'explore', 'tension', 'combat', 'boss', 'victory', 'silence'];
const MIX_GAIN = 0.8, OUT_GAIN = 0.68;

const CH = {
  Dm: { root: 38, pad: [50, 57, 62, 65], add: 64 }, Bb: { root: 34, pad: [46, 53, 58, 62], add: 57 }, F: { root: 41, pad: [48, 53, 57, 60], add: 55 },
  C: { root: 36, pad: [48, 52, 55, 60], add: 62 }, Gm: { root: 31, pad: [46, 50, 55, 62], add: 57 }, As: { root: 33, pad: [45, 52, 57, 62], add: 64 },
  A: { root: 33, pad: [45, 52, 57, 61], add: 64 }, Eb: { root: 39, pad: [46, 51, 55, 58], add: 62 }, D: { root: 38, pad: [50, 57, 62, 66], add: 69 },
};
const PROG = {
  main: ['Dm', 'Dm', 'Bb', 'Bb', 'F', 'F', 'C', 'C', 'Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'As', 'A'],
  boss: ['Dm', 'Dm', 'Eb', 'Eb', 'Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'Eb', 'Eb', 'Gm', 'Gm', 'A', 'A'],
  victory: ['Bb', 'C', 'D', 'D', 'D', 'D', 'D', 'D'],
};
// The theme: [step in the 256-step cycle, MIDI note, length in steps]. Four 4-bar phrases; the last ends on
// the leading tone (C sharp) so the loop pulls back to D.
const THEME = [
  [0, 62, 6], [6, 69, 6], [12, 67, 4], [16, 65, 8], [24, 64, 4], [28, 65, 4], [32, 62, 12], [56, 60, 4], [60, 62, 4],
  [64, 65, 6], [70, 72, 6], [76, 70, 4], [80, 69, 8], [88, 67, 4], [92, 69, 4], [96, 67, 12], [120, 64, 4], [124, 67, 4],
  [128, 62, 6], [134, 69, 6], [140, 72, 4], [144, 70, 8], [152, 69, 4], [156, 67, 4], [160, 69, 12],
  [192, 70, 6], [198, 69, 6], [204, 67, 4], [208, 69, 8], [220, 62, 4], [224, 64, 12], [240, 61, 12],
];
const BOSS_THEME = [
  [0, 62, 8], [8, 69, 8], [16, 74, 12], [28, 72, 4], [32, 70, 8], [40, 67, 8], [48, 63, 16], [64, 62, 8], [72, 69, 8], [80, 77, 8], [88, 76, 4], [92, 74, 4], [96, 74, 16], [112, 73, 12], [124, 69, 4],
  [128, 74, 8], [136, 69, 8], [144, 77, 12], [156, 74, 4], [160, 75, 8], [168, 70, 8], [176, 67, 16], [192, 67, 8], [200, 70, 8], [208, 74, 16], [224, 76, 8], [232, 73, 8], [240, 69, 16],
];
const byStep = (list) => { const m = new Map(); for (const n of list) { if (!m.has(n[0])) m.set(n[0], []); m.get(n[0]).push(n); } return m; };
const THEME_AT = byStep(THEME), BOSS_AT = byStep(BOSS_THEME);
const ACC = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0];                 // 3-3-3-3-2-2
const BASS = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 10, 12, 0], BASS_BOSS = [0, 0, 0, 1, 0, 0, 12, 0, 0, 0, 1, 0, 12, 0, 10, 1];
const KICK = [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], KICK_B = [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0];
/** Per-state mix: pad level and brightness, sub level, loudness rank (transitions up are immediate at the bar; down wait). */
const MIX = {
  title: { prog: 'main', pad: 0.5, cut: 1100, sub: 0.13, rank: 1 }, explore: { prog: 'main', pad: 0.36, cut: 900, sub: 0.1, rank: 1 },
  tension: { prog: 'main', pad: 0.44, cut: 1250, sub: 0.12, rank: 2 }, combat: { prog: 'main', pad: 0.3, cut: 1900, sub: 0, rank: 3 },
  boss: { prog: 'boss', pad: 0.36, cut: 2500, sub: 0, rank: 4 }, victory: { prog: 'victory', pad: 0.5, cut: 2200, sub: 0.14, rank: 5 },
  silence: { prog: 'main', pad: 0, cut: 500, sub: 0, rank: 0 },
};

/**
 * Create the score on an audio context.
 * @param {BaseAudioContext} ctx live or offline context
 * @param {AudioNode} out where the mix goes (the music bus)
 * @param {(name: string) => AudioBuffer|null} getBuffer sample lookup (bank names, e.g. 'mus_kick')
 * @returns score controller: { setState, schedule, start, stop, state, pending, intensity, bar }
 */
export function createScore(ctx, out, getBuffer) {
  const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const mix = g(MIX_GAIN), glue = ctx.createDynamicsCompressor(), outGain = g(OUT_GAIN), rev = ctx.createConvolver(), revOut = g(0.55), padLP = ctx.createBiquadFilter(), pulseDelay = ctx.createDelay(1), pulseFb = g(0.42), pulseLP = ctx.createBiquadFilter();
  const L = { pad: g(1), piano: g(1), pulse: g(1), drums: g(1), bass: g(1), lead: g(1), fx: g(1) }, send = {};
  rev.normalize = false;
  { const [l, r] = makeImpulse(ctx.sampleRate, { decay: 2.8, damp: 2400, bright: 7000, pre: 0.02, seed: 21, early: [[0.023, 0.35], [0.043, 0.3], [0.071, 0.22]] }); const b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); rev.buffer = b; }
  padLP.type = 'lowpass'; padLP.frequency.value = 700; padLP.Q.value = 0.7; pulseLP.type = 'lowpass'; pulseLP.frequency.value = 1800;
  L.pad.connect(padLP); padLP.connect(mix);
  for (const k of ['piano', 'drums', 'bass', 'lead', 'fx']) L[k].connect(mix);
  L.pulse.connect(mix); L.pulse.connect(pulseDelay); pulseDelay.delayTime.value = STEP * 3; pulseDelay.connect(pulseLP); pulseLP.connect(pulseFb); pulseFb.connect(pulseDelay); pulseLP.connect(mix);
  const sends = { pad: [padLP, 0.35], piano: [L.piano, 0.4], pulse: [pulseLP, 0.5], drums: [L.drums, 0.1], lead: [L.lead, 0.35], fx: [L.fx, 0.3] };
  for (const [k, [node, amt]] of Object.entries(sends)) { send[k] = g(amt); node.connect(send[k]); send[k].connect(rev); }
  // The whole band goes through one gentle bus compressor: it glues the fight together and keeps kick, bass and
  // stabs landing on the same 16th from spiking far above everything else.
  glue.threshold.value = -13; glue.knee.value = 8; glue.ratio.value = 3; glue.attack.value = 0.004; glue.release.value = 0.16;
  rev.connect(revOut); revOut.connect(mix); mix.connect(glue); glue.connect(outGain); outGain.connect(out);

  let state = 'silence', pending = null, pendingBars = 0, running = false, nextT = 0, step = 0, cycle = 0, barsIn = 0, intensity = 0.5, after = null;
  let chordName = '', padVoices = [], onChange = null;

  // --- instruments ----------------------------------------------------------------------------------------
  function smp(name, t, gain, dest, rate = 1, offset = 0, dur = 0) {
    const buf = getBuffer(name);
    if (!buf || gain <= 0) return;
    const s = ctx.createBufferSource(), a = g(gain);
    s.buffer = buf; s.playbackRate.value = rate; s.connect(a); a.connect(dest);
    if (dur > 0) { a.gain.setValueAtTime(gain, t + dur); a.gain.setTargetAtTime(0, t + dur, 0.06); s.start(t, offset); s.stop(t + dur + 0.5); } else s.start(t, offset);
  }
  /** A pitched sample: the nearest rendered root, re-pitched. dur (seconds) releases the note early. */
  function note(inst, midi, t, gain, dest, dur = 0) {
    const roots = ROOTS[inst]; let best = roots[0];
    for (const r of roots) if (Math.abs(r - midi) < Math.abs(best - midi)) best = r;
    smp(`mus_${inst}_${best}`, t, gain, dest, Math.pow(2, (midi - best) / 12), 0, dur);
  }
  /** Pad chord on live oscillators: two detuned saws a note, slow attack, long release. */
  function pad(notes, t, level, attack = 1.2, tremolo = 0) {
    const a = g(0); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(level, t + attack); a.connect(L.pad);
    const oscs = [];
    notes.forEach((m, i) => {
      for (const det of [-5, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det + i; const og = g(0.11); o.connect(og); og.connect(a); o.start(t); oscs.push(o); }
    });
    let lfo = null;
    if (tremolo) { lfo = ctx.createOscillator(); lfo.frequency.value = tremolo; const lg = g(level * 0.45); lfo.connect(lg); lg.connect(a.gain); lfo.start(t); oscs.push(lfo); }
    return { a, oscs, level };
  }
  function releasePad(v, t, rel = 1.6) { v.a.gain.cancelScheduledValues(t); v.a.gain.setTargetAtTime(0, t, rel / 3); for (const o of v.oscs) o.stop(t + rel * 1.6); }
  function sub(midi, t, dur, level) {
    if (level <= 0) return;
    const o = ctx.createOscillator(), a = g(0); o.type = 'sine'; o.frequency.value = mtof(midi);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(level, t + 0.4); a.gain.setTargetAtTime(0, t + dur - 0.3, 0.3);
    o.connect(a); a.connect(L.bass); o.start(t); o.stop(t + dur + 1.2);
  }

  // --- the sequencer --------------------------------------------------------------------------------------
  function enter(s, t) {
    const from = state; state = s; barsIn = 0;
    const m = MIX[s];
    padLP.frequency.setTargetAtTime(m.cut, t, s === 'silence' ? 0.6 : 0.5);
    if (s === 'boss' || s === 'victory' || s === 'title' || from === 'silence' || from === 'victory' || from === 'boss') { cycle = 0; chordName = ''; }
    if (s === 'combat' && MIX[from].rank < 3) { smp('mus_crash', t, 0.5, L.fx); smp('mus_impact', t, 0.5, L.fx); }
    if (s === 'boss') { smp('mus_crash', t, 0.6, L.fx); smp('mus_impact', t, 0.8, L.fx); }
    if ((s === 'explore' || s === 'tension') && MIX[from].rank >= 3) smp('mus_impact', t, 0.35, L.fx);   // the fight is over: one low note and air
    if (s === 'silence') { for (const v of padVoices) releasePad(v, t, 2.5); padVoices = []; chordName = ''; }
    if (onChange) onChange(s, from, t);
  }
  function bar(t) {
    if (pending && --pendingBars <= 0) { const p = pending; pending = null; enter(p, t); }
    const m = MIX[state];
    if (state === 'silence') return;
    if (state === 'victory' && barsIn >= 7) { enter(after || 'explore', t); after = null; }
    const prog = PROG[m.prog], name = prog[cycle % prog.length], c = CH[name];
    if (name !== chordName) {                                   // the harmony moves: new pad, new sub
      chordName = name;
      for (const v of padVoices) releasePad(v, t, state === 'combat' || state === 'boss' ? 0.8 : 1.8);
      padVoices = [];
      const hot = state === 'combat' || state === 'boss';
      let len = 1; while (prog[(cycle + len) % prog.length] === name && len < 4) len++;
      padVoices.push(pad(state === 'boss' ? [...c.pad, c.pad[2] + 12, c.pad[3] + 12] : state === 'title' || state === 'victory' ? [...c.pad, c.add] : c.pad, t, m.pad, hot ? 0.25 : 1.2));
      if (state === 'tension') padVoices.push(pad([c.pad[1] + 24, c.add + 12], t, 0.1, 2, 6.5));   // the nervous string
      sub(c.root < 36 ? c.root + 12 : c.root, t, BAR * len, m.sub);
    }
  }
  function tick(t) {
    const s16 = step, b = cycle % 16, pos = b * 16 + s16, prog = PROG[MIX[state].prog], c = CH[prog[cycle % prog.length]], beat = s16 % 4 === 0;
    const bi = barsIn - 1;                                             // bars completed in this state (barsIn already counts this one)
    const root = c.root < 36 ? c.root + 12 : c.root;                   // bass register: C2 to B2, so it survives small speakers
    const sw = t + (s16 % 2 ? STEP * 0.06 : 0);                       // a hair of swing on the off 16ths keeps machines from sounding like machines
    if (state === 'title') {
      const notes = THEME_AT.get(pos);
      if (notes) for (const [, n, len] of notes) { note('piano', n, t, 0.5, L.piano); if (len >= 8) note('piano', n - 12, t, 0.22, L.piano); if (b >= 8 && len >= 6) note('bell', n + 12, t, 0.07, L.lead); }
      if (s16 === 0 && b % 2 === 0) { note('piano', root, t, 0.5, L.piano); note('piano', root + 12, t, 0.3, L.piano); }
      if (s16 % 2 === 0 && b % 8 >= 4) note('pluck', c.pad[1] + (s16 % 8 === 4 ? 12 : 0), t, 0.16 * Math.sin(((b % 4) * 16 + s16) / 64 * Math.PI), L.pulse);
      if (b >= 14 && beat) smp(s16 % 8 === 0 ? 'mus_tick' : 'mus_tock', t, 0.7 + 0.1 * (b - 14) * 4 + 0.03 * s16, L.drums);
      if (pos === 0) smp('mus_impact', t, 0.4, L.fx);
    } else if (state === 'explore') {
      const phrase = Math.floor(b / 4);
      if (phrase % 2 === 0) { const notes = THEME_AT.get(pos); if (notes) for (const [, n, len] of notes) if (len >= 6) note('piano', n - 12, t, 0.36, L.piano); }
      if (s16 === 0 && b % 2 === 0) { note('piano', root, t, 0.42, L.piano); note('piano', root + 12, t, 0.2, L.piano); }
      if (s16 === 8 && b % 4 === 3) note('piano', c.pad[1], t, 0.22, L.piano);
      if (phrase % 2 === 1 && s16 % 2 === 0) note('pluck', c.pad[1] + (s16 % 8 === 4 ? 12 : 0), t, 0.18 * Math.sin(((b % 4) * 16 + s16) / 64 * Math.PI), L.pulse);
      if (b % 8 === 7 && (s16 === 8 || s16 === 12)) smp(s16 === 8 ? 'mus_tick' : 'mus_tock', t, 0.55, L.drums);
    } else if (state === 'tension') {
      if (beat) smp(s16 % 8 === 0 ? 'mus_tick' : 'mus_tock', t, s16 === 0 ? 1.5 : 1.15, L.drums);
      if (s16 === 0 || s16 === 3) smp('mus_heart', t, s16 === 0 ? 0.4 : 0.28, L.drums);
      if (s16 % 2 === 0) note('bass', root, t, s16 % 8 === 0 ? 0.3 : 0.18, L.bass, STEP * 1.1);
      if (s16 === 0 && b % 2 === 0) { note('piano', root, t, 0.55, L.piano); note('piano', root + 12, t, 0.3, L.piano); }
      if (b % 4 === 1 && s16 === 10) note('piano', c.add + 12, t, 0.2, L.piano);
      if (b % 4 === 3 && s16 === 8) smp('mus_rev', t + BEAT * 2 - 1.1, 0.3, L.fx);
      if (b % 4 === 3 && s16 >= 12 && !beat) smp('mus_tick', t, 0.7 + 0.12 * (s16 - 12), L.drums);
    } else if (state === 'combat' || state === 'boss') {
      const boss = state === 'boss', acc = ACC[s16], hi = intensity >= 0.5 || boss, fill = b % 4 === 3 && s16 >= 12;
      // drums
      if (boss) { if (s16 === 0) smp('mus_kick_big', t, 0.7, L.drums); else if (KICK_B[s16]) smp('mus_kick', t, 0.52, L.drums); if (s16 === 8) smp('mus_snare_big', t, 0.8, L.drums); if (s16 === 4 || s16 === 12) smp('mus_snare', t, 0.28, L.drums); }
      else { if (KICK[s16] || (b % 2 === 1 && s16 === 14)) smp('mus_kick', t, s16 === 0 ? 0.62 : 0.5, L.drums); if (s16 === 4 || s16 === 12) smp('mus_snare', t, 0.7, L.drums); }
      if (!fill) smp(s16 % 4 === 2 ? 'mus_hat_open' : 'mus_hat', sw, (beat ? 1 : s16 % 2 ? 0.45 : 0.7) * (boss ? 1.1 : 1) * (bi < 1 && !boss ? 0.6 : 1), L.drums);
      if (fill || (boss && b % 2 === 1 && s16 >= 12)) smp('mus_tom', t, 0.42 + 0.05 * (s16 - 12), L.drums, [1.3, 1.12, 0.95, 0.8][s16 - 12]);
      if (s16 === 0 && b % 4 === 0 && bi > 0) smp('mus_crash', t, boss ? 0.4 : 0.3, L.fx);
      if (boss && pos % 128 === 0 && bi > 0) smp('mus_impact', t, 0.55, L.fx);
      // bass ostinato
      note('bass', root + (boss ? BASS_BOSS : BASS)[s16], sw, acc ? 0.4 : 0.25, L.bass, STEP * 0.95);
      // stabs on the accents
      if (acc && (boss || s16 === 0 || s16 === 6 || (b % 2 === 1 && s16 === 3) || s16 === 12)) for (let i = 1; i < 4; i++) note('stab', c.pad[i], t, boss ? 0.2 : 0.17, L.lead, STEP * 1.6);
      // arpeggio when the fight is big
      if (hi && bi >= (boss ? 0 : 2)) { const up = [0, 1, 2, 3, 2, 1][(b * 16 + s16) % 6]; note('pluck', c.pad[up] + 12, sw, acc ? 0.16 : 0.1, L.pulse); }
      // the theme on brass: second half of the cycle in combat, throughout the boss
      const th = boss ? BOSS_AT.get(pos) : (b >= 8 && bi >= 2 ? THEME_AT.get(pos) : null);
      if (th) for (const [, n, len] of th) { if (boss || len >= 6) { note('brass', n, t, boss ? 0.2 : 0.16, L.lead, len * STEP); if (boss) note('brass', n - 12, t, 0.17, L.lead, len * STEP); } }
    } else if (state === 'victory') {
      if (bi < 2) {
        if (s16 === 0) { for (const n of c.pad.slice(1)) note('brass', n, t, 0.17, L.lead, BAR * 0.95); note('piano', root, t, 0.5, L.piano); note('piano', root + 12, t, 0.4, L.piano); }
        if (s16 % 2 === 0) { const arp = [c.root + 12, c.pad[1], c.pad[2], c.pad[3], c.pad[2] + 12, c.pad[3] + 12, c.pad[2] + 12, c.pad[3]][s16 / 2]; note('piano', arp, t, 0.3 + 0.02 * s16, L.piano); }
        if (s16 >= 8) smp('mus_tom', t, (bi ? 0.3 : 0.16) + 0.03 * (s16 - 8), L.drums, bi ? 1.1 : 0.9);
        if (bi === 1 && s16 === 8) smp('mus_rev', t + BEAT * 2 - 1.1, 0.4, L.fx);
      } else if (bi === 2) {
        if (s16 === 0) { smp('mus_impact', t, 0.7, L.fx); smp('mus_crash', t, 0.5, L.fx); smp('mus_kick_big', t, 0.7, L.drums); for (const n of [50, 57, 62, 66, 69]) note('brass', n, t, 0.15, L.lead, BAR * 1.9); note('piano', 38, t, 0.6, L.piano); note('piano', 50, t, 0.45, L.piano); }
        if (s16 % 2 === 0) note('bell', [74, 78, 81, 86, 81, 78, 81, 86][s16 / 2], t, 0.16, L.lead);
      } else if (bi === 3) {
        const n = { 0: 74, 6: 81, 12: 78 }[s16]; if (n) { note('piano', n, t, 0.5, L.piano); note('bell', n + 12, t, 0.12, L.lead); }
      } else if (bi === 4 && s16 === 0) { for (const n of [38, 50, 57, 62, 66]) note('piano', n, t, 0.4, L.piano); note('bell', 86, t, 0.14, L.lead); }
    }
  }
  /**
   * Schedule everything that starts before `until` (context seconds). Live: call often with currentTime + look-ahead.
   * Offline: call once with the render length.
   */
  function schedule(until) {
    if (!running) return;
    const now = ctx.currentTime;
    if (nextT < now - 0.08 && ctx.state === 'running') {            // we stalled (a long frame): skip ahead instead of machine-gunning the backlog
      const skip = Math.ceil((now + 0.02 - nextT) / STEP);
      for (let i = 0; i < skip; i++) { if (step === 0) { bar(nextT); barsIn++; } if (++step >= 16) { step = 0; cycle++; } nextT += STEP; }
    }
    while (nextT < until) {
      if (step === 0) { bar(nextT); barsIn++; }
      if (state !== 'silence') tick(nextT);
      if (++step >= 16) { step = 0; cycle++; }
      nextT += STEP;
    }
  }
  /**
   * Change state. The change lands on the next bar line; a riser or reverse swell bridges the gap when the
   * music is stepping up. 'victory' and anything out of 'silence' start at once.
   * @param {string} s one of STATES
   * @param {{ fade?: number, linger?: boolean, immediate?: boolean, then?: string, at?: number }} [o]
   *   fade: seconds for the fade into 'silence'. linger: when stepping down from combat wait two more bars, so a
   *   lull in a fight does not drop the drums. then: state to enter after the 'victory' cue (default 'explore').
   *   at: context time of the request (offline rendering; defaults to currentTime).
   */
  function setState(s, o = {}) {
    if (!MIX[s]) { console.warn('[audio] unknown music state', s); return; }
    if (s === 'victory') after = o.then || 'explore';
    const cur = pending || state, fade = o.fade ?? 2;
    if (s === cur) { if (pending && !o.linger) pendingBars = Math.min(pendingBars, 1); return; }
    if (s === state && pending) { pending = null; return; }           // changed our mind before the bar line
    const down = MIX[s].rank < MIX[state].rank;
    pending = s; pendingBars = o.linger && down && state === 'combat' ? 3 : 1;
    if (!running) return;                                             // applied on the first bar once started
    const t = o.at ?? ctx.currentTime;
    if (s === 'silence') {                                            // fade the whole mix, then let it ring out
      pending = null; enter(s, t);
      mix.gain.cancelScheduledValues(t); mix.gain.setTargetAtTime(0, t, Math.max(0.05, fade / 3));
      return;
    }
    mix.gain.cancelScheduledValues(t); mix.gain.setTargetAtTime(MIX_GAIN, t, 0.08);
    if (state === 'silence' || o.immediate || s === 'victory') { step = 0; nextT = Math.max(t + 0.06, o.at ?? 0); pendingBars = 1; return; }   // nothing to wait for: the bar starts now
    const toBar = nextT + (step === 0 ? 0 : (16 - step) * STEP) - t;
    if (!down && MIX[s].rank >= 3 && toBar > 0.25) {                  // bridge into the fight: the tail of a riser timed to end on the bar line
      const rb = getBuffer('mus_riser');
      if (rb) smp('mus_riser', t + 0.01, 0.5, L.fx, 1, Math.max(0, rb.duration - toBar));
    } else if (!down && toBar > 1.15) smp('mus_rev', t + toBar - 1.1, 0.3, L.fx);
  }
  /** Begin sequencing at context time `at` (default: now + a breath). */
  function start(at) { if (running) return; running = true; step = 0; nextT = at ?? ctx.currentTime + 0.08; }
  /** Stop sequencing and let everything ring out. */
  function stop() { running = false; const t = ctx.currentTime; for (const v of padVoices) releasePad(v, t, 1); padVoices = []; chordName = ''; }
  /** 0..1: how big the fight is. Above 0.5 the arpeggio joins the combat arrangement. */
  function setIntensity(v) { intensity = Math.max(0, Math.min(1, v)); }

  return {
    setState, schedule, start, stop, setIntensity,
    get state() { return state; }, get pending() { return pending; }, get running() { return running; }, get bar() { return cycle; }, get nextBarTime() { return nextT + (step === 0 ? 0 : (16 - step) * STEP); },
    /** Called as fn(state, from, time) each time a state is entered (on its bar line). */
    set onChange(fn) { onChange = fn; },
  };
}
