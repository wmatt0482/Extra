// The frame loop. Systems are plain objects: { name, always?, init, ready, start, update, fixedUpdate, lateUpdate }.
// Gameplay time (G.time.now, dt) only advances in 'play' and 'cutscene' modes and is scaled by G.time.scale.
// Never use performance.now() or Date.now() for gameplay timing: tests drive time with loop.advance().
const H = 1 / 60;
const SIM_MODES = new Set(['play', 'cutscene']);

export function createLoop(G) {
  const systems = [];
  const scales = new Map();     // named time-scale requests; the smallest wins
  let running = false, last = 0, acc = 0, raf = 0;

  const time = G.time = {
    now: 0,            // gameplay seconds (scaled, stops when paused)
    real: 0,           // real seconds since boot (never stops)
    dt: 0,             // scaled gameplay delta for this frame (0 when not simulating)
    unscaledDt: 0,     // real delta for this frame
    scale: 1,          // effective time scale (read-only; use setScale/clearScale)
    frame: 0,
    /** Request a time scale under a key ('wrist', 'focus', 'hitstop'). The minimum of all requests applies. */
    setScale(key, value) { scales.set(key, value); recompute(); },
    clearScale(key) { scales.delete(key); recompute(); },
  };
  function recompute() { let s = 1; for (const v of scales.values()) if (v < s) s = v; time.scale = s; }

  function step(rawDt) {
    const sim = SIM_MODES.has(G.state.mode);
    time.unscaledDt = rawDt; time.real += rawDt; time.frame++;
    time.dt = sim ? rawDt * time.scale : 0;
    time.now += time.dt;
    if (sim) {
      acc += time.dt;
      let n = 0;
      while (acc >= H && n < 6) { for (const s of systems) if (s.fixedUpdate) s.fixedUpdate(H, G); acc -= H; n++; }
      if (n === 6) acc = 0;
    }
    for (const s of systems) if (s.update && (sim || s.always)) s.update(sim ? time.dt : rawDt, G);
    for (const s of systems) if (s.lateUpdate && (sim || s.always)) s.lateUpdate(sim ? time.dt : rawDt, G);
    G.input.endFrame();
  }
  function frame(ms) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const raw = Math.min((ms - last) / 1000, 0.1);
    last = ms;
    if (raw <= 0) return;
    try { step(raw); G.gfx?.render(raw); }
    catch (e) { console.error('[loop] frame failed', e); G.bus.emit('error', { error: e }); }
  }
  return {
    systems,
    add(sys) { systems.push(sys); },
    get(name) { return systems.find((s) => s.name === name); },
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    get running() { return running; },
    step,
    /** Run the simulation synchronously for `seconds` without rendering (tests, fast-forward). */
    advance(seconds, h = H) { const n = Math.round(seconds / h); for (let i = 0; i < n; i++) step(h); return time.now; },
  };
}
