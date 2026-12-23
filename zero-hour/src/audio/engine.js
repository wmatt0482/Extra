// ZERO HOUR audio engine: one AudioContext, the bus graph, pooled voices, spatialisation, occlusion,
// reverb spaces, ducking, pause and slow motion. It knows nothing about game events (see events.js).
//
//   voice:  source -> low-pass (occlusion) -> gain -> [PannerNode] -> bus          gain -> send -> reverb
//   buses:  sfx ----\
//           ambience -+-> duck -> world low-pass (slow-mo / terminal) -> world gate (pause) -\
//           reverb --/                                                                        +-> master -> limiter -> out
//           ui, voice, music (own duck) ----------------------------------------------------/
// "World" buses (sfx, ambience) stop when the game is not simulating and pitch down in slow motion;
// ui, voice and music never do.
import { DEFS, NAMES } from './bank.js';
import { makeImpulse } from './dsp.js';

const MAX_SPATIAL = 28, MAX_FLAT = 22;
const WORLD = { sfx: true, ambience: true };
/** Reverb spaces: generated impulse responses (see makeImpulse). `wet` is the return level. */
export const SPACES = {
  street: { decay: 1.3, damp: 2200, bright: 7000, pre: 0.012, density: 0.8, wet: 0.5, seed: 11, early: [[0.021, 0.5], [0.037, 0.35], [0.058, 0.3], [0.09, 0.2], [0.14, 0.12]] },
  interior: { decay: 0.55, damp: 3500, bright: 9000, pre: 0.004, wet: 0.6, seed: 12, early: [[0.007, 0.6], [0.012, 0.5], [0.019, 0.4], [0.027, 0.3]] },
  hall: { decay: 2.4, damp: 2600, bright: 8000, pre: 0.018, wet: 0.75, seed: 13, early: [[0.022, 0.4], [0.041, 0.35], [0.067, 0.3], [0.1, 0.2]] },
  underground: { decay: 3.2, damp: 1700, bright: 5000, pre: 0.01, wet: 0.85, seed: 14, early: [[0.015, 0.5], [0.031, 0.45], [0.052, 0.4], [0.085, 0.3], [0.13, 0.25]], ring: [[112, 0.02], [187, 0.015]] },
  rooftop: { decay: 0.7, damp: 2600, bright: 6000, pre: 0.03, density: 0.5, wet: 0.3, seed: 15, early: [[0.11, 0.25], [0.19, 0.18], [0.31, 0.1]] },
  waterfront: { decay: 1.0, damp: 2400, bright: 6500, pre: 0.02, density: 0.6, wet: 0.4, seed: 16, early: [[0.05, 0.3], [0.12, 0.2], [0.26, 0.16]] },
};
const HRTF_BUDGET = { low: 0, medium: 4, high: 8, ultra: 12, auto: 6 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const NOOP = () => {};
/** Returned when a sound cannot play (not unlocked, culled, not rendered yet): safe to call anything on. */
export const SILENT = Object.freeze({ stop: NOOP, playing: false, pos: Object.freeze({ x: 0, y: 0, z: 0 }), setVolume: NOOP, setPitch: NOOP, setFilter: NOOP });

/**
 * @param {object} G game context (uses G.camera, G.physics, G.time, G.settings; all optional)
 * @param {{ context?: BaseAudioContext }} [opts] context: build on this context at once (an OfflineAudioContext, for
 *   rendering the real bus graph in tests) instead of creating a live one on unlock()
 */
export function createEngine(G, opts = {}) {
  let ctx = null, unlocking = null, nodes = null, hrtfBudget = 6, hrtfInUse = 0;
  const offline = !!opts.context;
  const live = () => !!ctx && (offline || ctx.state === 'running');
  const buffers = new Map();            // name -> AudioBuffer[]
  const lastVar = new Map(), lastPlay = new Map(), active = new Map();   // per-name bookkeeping
  const voices = { spatial: [], flat: [] }, free = { spatial: [], flat: [] };
  const loops = [];                     // managed loops (array: iterated every frame without allocating)
  const listener = { x: 0, y: 1.65, z: 0, fx: 0, fy: 0, fz: -1 };
  const volumes = { master: 0.8, music: 0.55, sfx: 0.9, voice: 0.9, ambience: 0.8 };
  const stats = { started: 0, stolen: 0, culled: 0, dropped: 0, ended: 0, occluded: 0 };
  let worldOn = false, worldMode = 'boot', slow = 1, slowApplied = 1, frame = 0, occlCursor = 0, space = 'street', spaceSlot = 0;
  let duckAmt = 0, duckUntil = 0;
  const irCache = new Map(), warned = new Set(), ready = [], rawPending = [];
  const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };

  // --- context and graph ----------------------------------------------------------------------------------
  function build() {
    if (offline) ctx = opts.context;
    else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
    }
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const n = nodes = {
      master: g(volumes.master), limiter: ctx.createDynamicsCompressor(), clipIn: g(0.5), clip: ctx.createWaveShaper(),
      sfx: g(volumes.sfx), ambience: g(volumes.ambience), ui: g(volumes.sfx), voice: g(volumes.voice), music: g(volumes.music),
      duckWorld: g(), duckMusic: g(), worldLP: ctx.createBiquadFilter(), worldGate: g(0), musicLP: ctx.createBiquadFilter(),
      reverbIn: g(), conv: [ctx.createConvolver(), ctx.createConvolver()], wet: [g(0), g(0)],
    };
    n.limiter.threshold.value = -5; n.limiter.knee.value = 5; n.limiter.ratio.value = 14; n.limiter.attack.value = 0.002; n.limiter.release.value = 0.18;
    n.worldLP.type = 'lowpass'; n.worldLP.frequency.value = 20000; n.worldLP.Q.value = 0.5;
    n.sfx.connect(n.duckWorld); n.ambience.connect(n.duckWorld);
    n.duckWorld.connect(n.worldLP); n.worldLP.connect(n.worldGate); n.worldGate.connect(n.master);
    for (let i = 0; i < 2; i++) { n.conv[i].normalize = false; n.reverbIn.connect(n.conv[i]); n.conv[i].connect(n.wet[i]); n.wet[i].connect(n.duckWorld); }
    n.ui.connect(n.master); n.voice.connect(n.master);
    n.musicLP.type = 'lowpass'; n.musicLP.frequency.value = 20000; n.musicLP.Q.value = 0.5;
    n.music.connect(n.musicLP); n.musicLP.connect(n.duckMusic); n.duckMusic.connect(n.master);
    // The compressor catches the mix; the shaper after it is the guarantee: nothing leaves above -0.1 dBFS.
    const curve = new Float32Array(4097);
    for (let i = 0; i < 4097; i++) { const u = (i / 2048 - 1) * 2, a = Math.abs(u); curve[i] = a <= 0.8 ? u : Math.sign(u) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); }
    n.clip.curve = curve;
    n.master.connect(n.limiter); n.limiter.connect(n.clipIn); n.clipIn.connect(n.clip); n.clip.connect(ctx.destination);
    setSpace(space, 0);
    applyWorld(0);
    for (const r of rawPending.splice(0)) addBuffer(r.name, r.v, r.sr, r.channels);
    return ctx;
  }
  /**
   * Create (first call) and resume the AudioContext. Call from a user gesture; safe to call again.
   * @returns {Promise<boolean>} true when audio is running
   */
  function unlock() {
    if (live()) return Promise.resolve(true);
    if (unlocking) return unlocking;
    try { if (!ctx) build(); } catch (e) { console.warn('[audio] no AudioContext', e); return Promise.resolve(false); }
    if (!ctx) return Promise.resolve(false);
    unlocking = Promise.resolve(ctx.resume()).then(() => {
      unlocking = null;
      const ok = ctx.state === 'running';
      if (ok) { const fns = ready.splice(0); for (const fn of fns) { try { fn(ctx); } catch (e) { console.error('[audio]', e); } } G.bus?.emit('audio:unlocked', {}); }
      return ok;
    }).catch(() => { unlocking = null; return false; });
    return unlocking;
  }
  /** Run fn(ctx) once audio is running (immediately if it already is). */
  function whenReady(fn) { if (live()) fn(ctx); else ready.push(fn); }

  // --- buffers --------------------------------------------------------------------------------------------
  /** Store one rendered variation (from the bank worker). Works before the context exists. */
  function addBuffer(name, v, sr, channels) {
    let buf;
    try { buf = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: sr }); }
    catch { if (!ctx) { rawPending.push({ name, v, sr, channels }); return; } buf = ctx.createBuffer(channels.length, channels[0].length, sr); }   // old browsers: no context-free constructor
    for (let c = 0; c < channels.length; c++) buf.copyToChannel(channels[c], c);
    let list = buffers.get(name); if (!list) buffers.set(name, (list = []));
    list[v] = buf;
  }
  /** Use decoded sample buffers (CC0 recordings from the manifest) in place of or alongside a synthesised sound. */
  function setBuffers(name, list) { buffers.set(name, list); }
  const has = (name) => { const l = buffers.get(name); return !!l && l.length > 0 && !!l[0]; };

  // --- voices ---------------------------------------------------------------------------------------------
  function makeVoice(spatial) {
    const v = {
      spatial, filter: ctx.createBiquadFilter(), gain: ctx.createGain(), send: ctx.createGain(), panner: null, tail: null,
      src: null, def: null, name: '', bus: '', busy: false, world: false, loop: false, prio: 0, start: 0, gen: 0,
      pos: { x: 0, y: 0, z: 0 }, follow: null, rate: 1, vol: 1, occl: 1, occlOn: false, fade: 1, hrtf: false, frozen: false, max: 0, cut: 20000, sendBase: 0, ref: 1,
    };
    v.filter.type = 'lowpass'; v.filter.frequency.value = 20000; v.filter.Q.value = 0.3;
    v.filter.connect(v.gain); v.gain.connect(v.send); v.send.connect(nodes.reverbIn); v.send.gain.value = 0;
    if (spatial) {
      const p = v.panner = ctx.createPanner();
      p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.rolloffFactor = 1; p.coneInnerAngle = 360;
      v.gain.connect(p); v.tail = p;
    } else v.tail = v.gain;
    (spatial ? voices.spatial : voices.flat).push(v);
    return v;
  }
  function acquire(spatial, prio) {
    const kind = spatial ? 'spatial' : 'flat', pool = voices[kind], fl = free[kind];
    if (fl.length) return fl.pop();
    if (pool.length < (spatial ? MAX_SPATIAL : MAX_FLAT)) return makeVoice(spatial);
    let victim = null;
    for (const v of pool) if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.start < victim.start)) victim = v;
    if (!victim || victim.prio > prio) { stats.dropped++; return null; }
    kill(victim); stats.stolen++;
    return fl.pop() || null;
  }
  function release(v) {
    if (!v.busy) return;
    v.busy = false; v.gen++;
    if (v.src) { v.src.onended = null; try { v.src.disconnect(); } catch { /* already gone */ } v.src._zv = null; v.src = null; }
    if (v.hrtf) { v.hrtf = false; hrtfInUse--; }
    active.set(v.name, Math.max(0, (active.get(v.name) || 1) - 1));
    v.follow = null; v.def = null;
    free[v.spatial ? 'spatial' : 'flat'].push(v);
    stats.ended++;
  }
  function kill(v) { if (!v.busy) return; try { v.src.stop(); } catch { /* not started */ } release(v); }
  function onEnded(e) { const v = e.target._zv; if (v && v.src === e.target) release(v); }
  function stopVoice(v, fade = 0.05) {
    if (!v.busy || !v.src) return;
    const t = ctx.currentTime;
    if (v.frozen || fade <= 0) { kill(v); return; }
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, fade / 3);
    try { v.src.stop(t + fade); } catch { kill(v); }
  }
  function dist(p) { const dx = p.x - listener.x, dy = p.y - listener.y, dz = p.z - listener.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  function clearPath(p) {
    const phys = G.physics;
    if (!phys || !phys.ready || !phys.lineOfSight) return true;
    _a.x = listener.x; _a.y = listener.y; _a.z = listener.z; _b.x = p.x; _b.y = p.y + 0.3; _b.z = p.z;
    try { return phys.lineOfSight(_a, _b); } catch { return true; }
  }
  function placePanner(v) {
    const p = v.panner, o = v.pos;
    if (p.positionX) { p.positionX.value = o.x; p.positionY.value = o.y; p.positionZ.value = o.z; } else p.setPosition(o.x, o.y, o.z);
  }
  /** Occlusion and distance fade folded into the voice gain and low-pass. */
  function shapeVoice(v, t, tc) {
    const g = v.vol * v.fade * (v.occl < 1 ? 0.45 + 0.55 * v.occl : 1), cut = Math.min(v.cut, v.occl < 1 ? 700 + 19300 * v.occl * v.occl : 20000);
    if (tc > 0) { v.gain.gain.setTargetAtTime(g, t, tc); v.filter.frequency.setTargetAtTime(cut, t, tc); }
    else { v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(g, t); v.filter.frequency.cancelScheduledValues(t); v.filter.frequency.setValueAtTime(cut, t); }
  }
  const busVol = (bus) => (bus === 'ui' ? volumes.sfx : volumes[bus] ?? 1);
  /** The reverb send is taken before the panner, so it needs its own distance law (gentler than the direct sound's). */
  const sendFall = (v, d) => (v.spatial && d > v.ref ? Math.pow(v.ref / d, 0.75) : 1);

  class Handle {
    constructor(v) { this.v = v; this.gen = v.gen; }
    /** True while the sound is still sounding. */
    get playing() { return this.v.busy && this.v.gen === this.gen; }
    /** Position of a spatial sound. Mutate it (handle.pos.x = ...) or assign a Vector3-like to move the source. */
    get pos() { return this.v.pos; }
    set pos(p) { if (this.playing && p) { this.v.pos.x = p.x; this.v.pos.y = p.y; this.v.pos.z = p.z; } }
    /** Stop with a short fade (seconds). */
    stop(fade = 0.05) { if (this.playing) stopVoice(this.v, fade); }
    setVolume(vol, tc = 0.05) { if (this.playing) { this.v.vol = this.v.def.vol * vol; shapeVoice(this.v, ctx.currentTime, tc); } }
    setPitch(p, tc = 0.05) { if (this.playing) { this.v.rate = p; this.v.src.playbackRate.setTargetAtTime(p * (this.v.world ? slowApplied : 1), ctx.currentTime, tc); } }
    setFilter(hz, tc = 0.1) { if (this.playing) { this.v.cut = hz; shapeVoice(this.v, ctx.currentTime, tc); } }
  }

  /**
   * Play a sound once.
   * @param {string} name a name from the bank (G.audio.names)
   * @param {object} [o] { pos: Vector3-like (omit for a flat, in-the-head sound), follow: object with .pos or a
   *   live Vector3 to track, volume = 1, pitch = 1, bus, loop, delay (s), offset (s), prio, max (cull distance override),
   *   ref (reference distance override), force (play even while the world is paused) }
   * @returns {Handle} handle with stop(fade), pos, playing, setVolume, setPitch, setFilter. Never null.
   */
  function play(name, o) {
    const def = DEFS[name];
    if (!def) { if (!warned.has(name)) { warned.add(name); console.warn('[audio] unknown sound', name); } return SILENT; }
    if (!live()) return SILENT;
    const list = buffers.get(name);
    if (!list || !list[0]) return SILENT;
    const t = ctx.currentTime, bus = (o && o.bus) || def.bus, world = !!WORLD[bus];
    if (world && !worldOn && !(o && o.force)) return SILENT;
    const loop = !!(def.loop || (o && o.loop));
    const when = t + ((o && o.delay) || 0);
    if (def.gap && !loop && Math.abs(when - (lastPlay.get(name) ?? -9)) < def.gap) return SILENT;
    const src0 = o ? (o.follow ? (o.follow.pos || o.follow) : o.pos) : null, spatial = !!src0, max = (o && o.max) || def.max || 60;
    let d = 0;
    if (spatial) { d = dist(src0); if (d > max) { stats.culled++; return SILENT; } }
    const prio = (o && o.prio) ?? def.prio;
    if ((active.get(name) || 0) >= def.poly) {            // per-sound cap: the oldest copy gives way
      let old = null;
      for (const v of voices[spatial ? 'spatial' : 'flat']) if (v.busy && v.name === name && (!old || v.start < old.start)) old = v;
      if (old) { kill(old); stats.stolen++; }
    }
    const v = acquire(spatial, prio);
    if (!v) return SILENT;
    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === lastVar.get(name)) idx = (idx + 1) % list.length;
    if (!list[idx]) idx = 0;
    lastVar.set(name, idx); lastPlay.set(name, when);
    const src = ctx.createBufferSource();
    src.buffer = list[idx]; src.loop = loop;
    v.rate = ((o && o.pitch) || 1) * (1 + (Math.random() * 2 - 1) * def.pv);
    src.playbackRate.value = v.rate * (world ? slowApplied : 1);
    v.vol = def.vol * ((o && o.volume) ?? 1) * (def.vv ? Math.pow(10, (Math.random() * 2 - 1) * def.vv / 20) : 1);
    v.src = src; src._zv = v; src.onended = onEnded;
    v.def = def; v.name = name; v.busy = true; v.world = world; v.loop = loop; v.prio = prio; v.start = t; v.frozen = false; v.max = max; v.cut = 20000;
    v.follow = o && o.follow ? (o.follow.pos || o.follow) : null; v.occl = 1; v.fade = 1; v.occlOn = false;
    active.set(name, (active.get(name) || 0) + 1);
    if (v.bus !== bus) { try { v.tail.disconnect(); } catch { /* first use */ } v.tail.connect(nodes[bus] || nodes.sfx); v.bus = bus; }
    if (spatial) {
      v.pos.x = src0.x; v.pos.y = src0.y; v.pos.z = src0.z;
      const p = v.panner; p.refDistance = (o && o.ref) || def.ref || 2; p.maxDistance = max;
      const wantHrtf = hrtfInUse < hrtfBudget && prio >= 4 && d < 40;
      if (wantHrtf !== (p.panningModel === 'HRTF')) p.panningModel = wantHrtf ? 'HRTF' : 'equalpower';
      if (wantHrtf) { v.hrtf = true; hrtfInUse++; }
      placePanner(v);
      v.fade = d > max * 0.75 ? clamp(1 - (d - max * 0.75) / (max * 0.25), 0, 1) : 1;
      v.occlOn = world && d > 2.5;
      if (v.occlOn && !clearPath(v.pos)) { v.occl = 0; stats.occluded++; }
    }
    v.sendBase = world ? def.send * busVol(bus) : 0; v.ref = spatial ? v.panner.refDistance : 1;
    v.send.gain.cancelScheduledValues(t); v.send.gain.setValueAtTime(v.sendBase * sendFall(v, d), t);
    shapeVoice(v, t, 0);
    src.connect(v.filter);
    src.start(when, (o && o.offset) || 0);
    stats.started++;
    return new Handle(v);
  }

  // --- persistent loops -------------------------------------------------------------------------------------
  /** A loop that survives pauses, late buffers and distance: it starts its voice when it can be heard and drops it when not. */
  class Loop {
    constructor(name, o) {
      this.name = name; this.opts = { ...o }; this.h = null; this.alive = true; this.enabled = true; this.volume = o.volume ?? 1; this.cut = 20000;
      const p = o.follow ? null : o.pos;
      this._pos = p ? { x: p.x, y: p.y, z: p.z } : null; this.follow = o.follow || null;
      this.max = o.max || DEFS[name]?.max || 60; this.phase = Math.floor(Math.random() * 12); this.fadeIn = o.fadeIn ?? 0.25;
    }
    /** Position of the source (null for flat loops). Mutate or assign a Vector3-like. */
    get pos() { return this._pos || (this.follow ? (this.follow.pos || this.follow) : null); }
    set pos(p) { if (p && this._pos) { this._pos.x = p.x; this._pos.y = p.y; this._pos.z = p.z; } }
    get playing() { return !!(this.h && this.h.playing); }
    /** Stop for good and free the voice. */
    stop(fade = 0.15) { this.alive = false; if (this.h) this.h.stop(fade); this.h = null; const i = loops.indexOf(this); if (i >= 0) loops.splice(i, 1); }
    setVolume(v, tc = 0.2) { this.volume = v; if (this.playing) this.h.setVolume(v, tc); }
    setPitch(p, tc = 0.1) { this.opts.pitch = p; if (this.playing) this.h.setPitch(p, tc); }
    setFilter(hz, tc = 0.2) { this.cut = hz; if (this.playing) this.h.setFilter(hz, tc); }
    tick() {
      const p = this.pos, want = this.enabled && this.volume > 0.001 && (!p || dist(p) < this.max * (this.playing ? 1.08 : 0.98));
      if (want && !this.playing) {
        const o = this.opts; o.volume = this.volume; o.loop = true; o.max = this.max * 1.1;
        if (this._pos) o.pos = this._pos;
        const buf = buffers.get(this.name);
        if (buf && buf[0]) o.offset = Math.random() * buf[0].duration;
        const h = play(this.name, o);
        if (h !== SILENT) { this.h = h; if (this.cut < 20000) h.setFilter(this.cut, 0); if (this.fadeIn > 0) { h.setVolume(0, 0); h.setVolume(this.volume, this.fadeIn / 3); } }
      } else if (!want && this.playing) { this.h.stop(0.3); this.h = null; } else if (this.playing && this._pos) this.h.pos = this._pos;
    }
  }
  /**
   * Start a managed loop. Same options as play, plus fadeIn (seconds, default 0.25) used each time its voice starts.
   * Returns a handle { stop(), pos, playing, setVolume, setPitch, setFilter, enabled }.
   */
  function loop(name, o = {}) {
    if (!DEFS[name]) { if (!warned.has(name)) { warned.add(name); console.warn('[audio] unknown sound', name); } return SILENT; }
    const l = new Loop(name, o); loops.push(l); l.tick(); return l;
  }

  // --- world state: pause, slow motion ---------------------------------------------------------------------
  function applyWorld(tc = 0.06) {
    if (!ctx) return;
    const t = ctx.currentTime, gate = worldOn ? 1 : worldMode === 'terminal' ? 0.3 : 0;
    nodes.worldGate.gain.cancelScheduledValues(t);
    if (tc > 0) nodes.worldGate.gain.setTargetAtTime(gate, t, tc); else nodes.worldGate.gain.setValueAtTime(gate, t);
    setWorldLP(t, 0.12);
  }
  function setWorldLP(t, tc) {
    const s = clamp(slow, 0, 1);
    const cut = worldMode === 'terminal' ? 800 : s >= 0.995 ? 20000 : 700 + 15000 * s * s;
    nodes.worldLP.frequency.setTargetAtTime(cut, t, tc);
  }
  /**
   * Tell the engine the game mode. Gameplay sounds run only in 'play' and 'cutscene'; in 'terminal' the
   * ambience stays, muffled; otherwise the world is silent and one-shots freeze until play resumes.
   */
  function setMode(mode) {
    const on = mode === 'play' || mode === 'cutscene', was = worldOn;
    worldMode = mode; worldOn = on;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (was && !on) {
      for (const kind of ['spatial', 'flat']) for (const v of voices[kind]) if (v.busy && v.world && !v.loop && !v.frozen) { v.frozen = true; v.src.playbackRate.cancelScheduledValues(t); v.src.playbackRate.setTargetAtTime(0, t + 0.03, 0.01); }
    } else if (!was && on) {
      for (const kind of ['spatial', 'flat']) for (const v of voices[kind]) if (v.busy && v.frozen) { v.frozen = false; v.src.playbackRate.cancelScheduledValues(t); v.src.playbackRate.setTargetAtTime(v.rate * slowApplied, t, 0.01); }
    }
    applyWorld(on ? 0.04 : 0.02);
  }
  /** Stop every gameplay voice and managed loop (session end). UI, voice and music keep going. */
  function stopWorld() {
    if (!ctx) return;
    for (const kind of ['spatial', 'flat']) for (const v of voices[kind]) if (v.busy && v.world) kill(v);
  }

  // --- reverb ---------------------------------------------------------------------------------------------
  function impulse(name) {
    let b = irCache.get(name);
    if (b) return b;
    const [l, r] = makeImpulse(ctx.sampleRate, SPACES[name]);
    b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1);
    irCache.set(name, b);
    return b;
  }
  /** Cross-fade the reverb to another space: 'street' | 'interior' | 'hall' | 'underground' | 'rooftop' | 'waterfront'. */
  function setSpace(name, fade = 1.4) {
    if (!SPACES[name]) name = 'street';
    if (name === space && ctx && nodes.conv[spaceSlot].buffer) return;
    space = name;
    if (!ctx) return;
    const t = ctx.currentTime, next = nodes.conv[spaceSlot].buffer ? 1 - spaceSlot : spaceSlot;
    try { nodes.conv[next].buffer = impulse(name); } catch (e) { console.warn('[audio] reverb', e); return; }
    const tc = Math.max(0.01, fade / 3);
    nodes.wet[next].gain.setTargetAtTime(SPACES[name].wet, t, tc);
    if (next !== spaceSlot) nodes.wet[spaceSlot].gain.setTargetAtTime(0, t, tc);
    spaceSlot = next;
  }

  // --- mixing ---------------------------------------------------------------------------------------------
  /** Set a bus volume 0..1: 'master' | 'music' | 'sfx' | 'voice' | 'ambience'. Smoothly ramped. */
  function setVolume(bus, v) {
    if (!(bus in volumes)) return;
    volumes[bus] = clamp(+v || 0, 0, 1.5);
    if (!ctx) return;
    const t = ctx.currentTime;
    nodes[bus].gain.setTargetAtTime(volumes[bus], t, 0.04);
    if (bus === 'sfx') nodes.ui.gain.setTargetAtTime(volumes.sfx, t, 0.04);
    for (const kind of ['spatial', 'flat']) for (const vc of voices[kind]) if (vc.busy && vc.world && vc.def) { vc.sendBase = vc.def.send * busVol(vc.bus); vc.send.gain.setTargetAtTime(vc.sendBase * sendFall(vc, dist(vc.pos)), t, 0.05); }
  }
  /**
   * Duck music and the world under something important (a radio line, an explosion in your face).
   * @param {number} amount 0..1 how far down (0.5 = about -6 dB)   @param {number} seconds how long to hold before recovering
   */
  function duck(amount = 0.5, seconds = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    amount = clamp(amount, 0, 0.95);
    if (t < duckUntil && amount < duckAmt) { duckUntil = Math.max(duckUntil, t + seconds); amount = duckAmt; } else { duckAmt = amount; duckUntil = t + seconds; }
    for (const [p, depth] of [[nodes.duckMusic.gain, 1], [nodes.duckWorld.gain, 0.45]]) {
      p.cancelScheduledValues(t); p.setTargetAtTime(1 - amount * depth, t, 0.04); p.setTargetAtTime(1, duckUntil, 0.3);
    }
  }

  // --- per frame ------------------------------------------------------------------------------------------
  /** Follow the camera, track moving sources, sweep slow motion, re-check occlusion. Call every frame. */
  function update(dt) {
    frame++;
    const cam = G.camera;
    if (cam) {
      const p = cam.position, q = cam.quaternion;
      listener.x = p.x; listener.y = p.y; listener.z = p.z;
      listener.fx = -2 * (q.x * q.z + q.w * q.y); listener.fy = -2 * (q.y * q.z - q.w * q.x); listener.fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
      if (ctx) {
        const L = ctx.listener, ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x);
        if (L.positionX) {
          L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
          L.forwardX.value = listener.fx; L.forwardY.value = listener.fy; L.forwardZ.value = listener.fz;
          L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz;
        } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(listener.fx, listener.fy, listener.fz, ux, uy, uz); }
      }
    }
    if (!live()) return;
    const t = ctx.currentTime;
    // slow motion: gameplay pitch falls with the time scale and the world low-pass closes
    const target = worldOn ? clamp(G.time?.scale ?? 1, 0.05, 1) : 1;
    slow += (target - slow) * Math.min(1, dt * 9);
    const pitch = 0.45 + 0.55 * Math.pow(slow, 0.8);
    if (Math.abs(pitch - slowApplied) > 0.004 || (target === 1 && slowApplied !== 1 && pitch > 0.997)) {
      slowApplied = pitch > 0.997 ? 1 : pitch;
      for (const kind of ['spatial', 'flat']) for (const v of voices[kind]) if (v.busy && v.world && !v.frozen) v.src.playbackRate.setTargetAtTime(v.rate * slowApplied, t, 0.03);
      setWorldLP(t, 0.06);
    }
    // moving sources and distance fade
    const sp = voices.spatial;
    for (let i = 0; i < sp.length; i++) {
      const v = sp[i];
      if (!v.busy) continue;
      if (v.follow) { v.pos.x = v.follow.x; v.pos.y = v.follow.y; v.pos.z = v.follow.z; }
      if (v.follow || v.loop) placePanner(v);
    }
    // occlusion: one or two voices a frame, round-robin
    for (let n = 0; n < 2 && sp.length; n++) {
      occlCursor = (occlCursor + 1) % sp.length;
      const v = sp[occlCursor];
      if (!v.busy || !(v.world && (v.loop || v.follow || v.occlOn))) continue;
      const d = dist(v.pos), o = d < 2.5 || clearPath(v.pos) ? 1 : 0, f = d > v.max * 0.75 ? clamp(1 - (d - v.max * 0.75) / (v.max * 0.25), 0, 1) : 1;
      if (o !== v.occl || Math.abs(f - v.fade) > 0.02) { v.occl = o; v.fade = f; shapeVoice(v, t, 0.09); }
      if (v.follow || v.loop) v.send.gain.setTargetAtTime(v.sendBase * sendFall(v, d), t, 0.1);
    }
    // managed loops: a few each frame
    for (let i = loops.length - 1; i >= 0; i--) { const l = loops[i]; if ((i + frame) % 12 === 0 || (!l.playing && (frame + l.phase) % 12 === 0)) l.tick(); }
  }
  /** Low-pass the music bus (pause and menu screens pull it back a step). */
  function setMusicFilter(hz) { if (ctx) nodes.musicLP.frequency.setTargetAtTime(hz, ctx.currentTime, 0.12); }
  /** HRTF voice budget follows the graphics quality preset: low 0, medium 4, high 8, ultra 12. */
  function setQuality(q) { hrtfBudget = HRTF_BUDGET[q] ?? 6; }
  /** Live numbers for tests and the dev overlay. */
  function debug() {
    const count = (list) => list.reduce((n, v) => n + (v.busy ? 1 : 0), 0);
    let loopsPlaying = 0; for (const l of loops) if (l.playing) loopsPlaying++;
    const loopCount = loops.length;
    return {
      state: ctx ? ctx.state : 'none', sampleRate: ctx ? ctx.sampleRate : 0, time: ctx ? ctx.currentTime : 0,
      voices: { spatial: voices.spatial.length, spatialBusy: count(voices.spatial), spatialFree: free.spatial.length, flat: voices.flat.length, flatBusy: count(voices.flat), flatFree: free.flat.length },
      loops: loopCount, loopsPlaying, hrtfInUse, hrtfBudget, space, slow: +slowApplied.toFixed(3), worldOn, mode: worldMode,
      buffers: buffers.size, names: NAMES.length, volumes: { ...volumes }, ...stats,
    };
  }

  if (offline) build();
  return {
    unlock, whenReady, addBuffer, setBuffers, has, play, loop, setMode, stopWorld, setSpace, setVolume, setMusicFilter, duck, update, setQuality, debug,
    get ctx() { return ctx; }, get nodes() { return nodes; }, get running() { return live(); },
    get listener() { return listener; }, get space() { return space; }, get worldOn() { return worldOn; }, volumes, buffers,
    /** Suspend or resume the whole context (tab hidden). */
    suspend(on) { if (!ctx) return; if (on && ctx.state === 'running') ctx.suspend(); else if (!on && ctx.state === 'suspended' && !unlocking) ctx.resume().catch(NOOP); },
  };
}
