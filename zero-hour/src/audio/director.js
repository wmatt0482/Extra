// The music director: decides which state the score should be in from three inputs and keeps the score fed.
//   the script   G.audio.music.setState(...) from missions and menus
//   the fight    'combat:state' and whether an Aegis is awake
//   the session  title screen, player down, mission complete
// Rules: 'title', 'boss', 'victory' and 'silence' from the script hold until the script says otherwise.
// 'explore' and 'tension' from the script set the resting state that the fight returns to. 'combat' from the
// script holds until that fight ends (the next calm, mission step or mission start).
import { createScore, STATES } from './music.js';
import { DEFS, NAMES } from './bank.js';

const MUSIC_NAMES = NAMES.filter((n) => DEFS[n].cat === 'music');

/**
 * @param {object} G game context   @param {object} engine from createEngine
 */
export function createDirector(G, engine) {
  let score = null, timer = 0, hold = null, base = 'explore', forced = null, auto = 'calm', boss = false, downed = false, inSession = false, hostiles = 0;
  let sent = '', mode = 'boot', bufferCount = 0;
  const getBuffer = (name) => engine.buffers.get(name)?.[0] || null;

  function resolve() {
    if (hold) return hold;
    if (!inSession) return mode === 'title' ? 'title' : 'silence';
    if (downed) return 'silence';
    if (boss) return 'boss';
    if (auto === 'combat' || forced === 'combat') return 'combat';
    if (auto === 'tension') return 'tension';
    return base;
  }
  function apply(o) {
    const s = resolve();
    if (score) { score.setIntensity(Math.min(1, hostiles / 5)); if (s !== sent || o?.force) { sent = s; score.setState(s, o); } }
  }
  /** Build the score once audio is running and its samples are rendered; until then requests are remembered. */
  function ensure() {
    if (score || !engine.running) return;
    if (bufferCount < MUSIC_NAMES.length) { bufferCount = 0; for (const n of MUSIC_NAMES) if (engine.has(n)) bufferCount++; if (bufferCount < MUSIC_NAMES.length) return; }
    const ctx = engine.ctx;
    score = createScore(ctx, engine.nodes.music, getBuffer);
    score.onChange = (s, from) => { if (from === 'victory' && hold === 'victory') { hold = null; apply(); } };
    score.start();
    sent = ''; apply();
    // Audio scheduling runs on its own real-time clock so a slow frame never makes the band stumble.
    timer = setInterval(() => { if (engine.running) score.schedule(engine.ctx.currentTime + 0.35); }, 70);
  }

  const api = {
    /**
     * Scripted state change (this is G.audio.music.setState).
     * @param {'title'|'explore'|'tension'|'combat'|'boss'|'victory'|'silence'} s
     * @param {{ fade?: number, immediate?: boolean }} [o] fade: seconds (used when fading to silence)
     */
    setState(s, o = {}) {
      if (!STATES.includes(s)) { console.warn('[audio] unknown music state', s); return; }
      if (s === 'explore' || s === 'tension') { hold = null; base = s; forced = null; if (s === 'explore') boss = false; }
      else if (s === 'combat') { hold = null; forced = 'combat'; }
      else hold = s;
      apply(o);
    },
    /** The state the score is in right now (changes land on bar lines). */
    get state() { return score ? score.state : 'silence'; },
    /** The state it is heading for. */
    get target() { return resolve(); },
    states: STATES,
    // --- inputs from the event map ---
    mode(m) { mode = m; if (m === 'title') { inSession = false; hold = null; boss = false; forced = null; downed = false; } apply(); engine.setMusicFilter?.(m === 'paused' || m === 'menu' ? 1400 : 20000); },
    session(on) { inSession = on; hold = null; base = 'explore'; forced = null; auto = 'calm'; boss = false; downed = false; hostiles = 0; apply(); },
    combat(state, n) { const was = auto; auto = state; hostiles = n; if (state === 'calm') forced = null; apply({ linger: was === 'combat' && state !== 'combat' }); },
    boss(on) { boss = on; apply(); },
    down() { downed = true; apply({ fade: 1.5 }); },
    respawn() { downed = false; auto = 'calm'; apply(); },
    victory() { if (hold !== 'victory') { hold = 'victory'; boss = false; forced = null; apply(); } },
    step() { forced = null; apply(); },
    script() { forced = null; apply(); },
    /** Per frame. */
    update() { if (!score) ensure(); else if (engine.running) score.schedule(engine.ctx.currentTime + 0.35); },
    /** Debug snapshot. */
    debug() { return { state: api.state, target: resolve(), pending: score?.pending || null, bar: score?.bar ?? 0, hold, base, forced, auto, boss, downed, inSession, ready: !!score, samples: `${bufferCount}/${MUSIC_NAMES.length}` }; },
    dispose() { if (timer) clearInterval(timer); timer = 0; score?.stop(); },
  };
  return api;
}
