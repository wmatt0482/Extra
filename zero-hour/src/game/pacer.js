// Position checks: with the grid down, LINK cannot find itself on the map, so every so many metres on foot it asks
// the player to confirm where they are. One quick problem, a charge core and a few credits for the answer.
// The distance is a per-profile option (prefs.mathDistance, metres; 0 turns the checks off).
// Rules: never before the LINK lesson in Mission 1; never in a fight, on a clock, in a scene, off the ground or in the
// middle of an action: a check that falls due then waits for a quiet moment. Lowering the wrist puts the check off, and
// the same problem comes back `retry` metres later. The first check ever comes `first` metres after the lesson, so that it
// is met, and explained, within Mission 1 (which has under 100 m of walking left by then).
export const PACER = { every: 200, first: 40, retry: 60, credits: 20, tick: 0.25, lead: 1.1, firstLead: 3.4, afterHurt: 5, afterMath: 15, settle: 6, radioWait: 20 };

export function createPacer(C) {
  const G = C.G;
  // Scripted test sessions walk long distances with nobody at the keyboard: ?dev leaves the checks out unless ?checks asks for them.
  let enabled = !G.dev || G.params.has('checks');
  let t = 0, last = null, hurtAt = -1e9, mathAt = -1e9, startAt = 0, dueAt = null, lead = null, waiting = null;
  const stats = { asked: 0, solved: 0, skipped: 0 };

  G.bus.on('player:damage', () => { hurtAt = G.time.now; });
  for (const ev of ['player:respawn', 'mission:start', 'mission:complete']) G.bus.on(ev, () => { startAt = G.time.now; });   // let the card be read first
  G.bus.on('terminal:solved', () => { mathAt = G.time.now; });
  G.bus.on('math:answered', (e) => { mathAt = G.time.now; if (e?.correct && e.context !== 'travel') { const p = state(); if (p) p.ready = true; } });

  /** Saved with the campaign: metres since the last check, whether the lesson is done, whether checks were explained. */
  function state() { const s = G.save.active() || G.dev ? C.slice() : null; return s ? (s.pace ||= { m: 0, ready: false, told: false }) : null; }
  const every = () => { const v = Number(G.prefs?.mathDistance ?? PACER.every); return Number.isFinite(v) && v > 0 ? Math.max(50, v) : 0; };
  const ready = (p) => p.ready || (p.ready = G.missions.state('m1') === 'done');

  /** Why a check cannot come up right now, or null when it can. */
  function blocked() {
    const P = G.player, I = G.input, E = G.enemies, now = G.time.now, o = G.missions.objective;
    if (G.state.mode !== 'play' || I.context !== 'game' || G.wrist?.isOpen) return 'busy';
    if (C.cinematic || C.checkpoints.rebooting || !P || P.alive === false) return 'scene';
    if (!P.grounded || P.climbing || P.mantling || P.sliding) return 'moving';
    if (P.ads > 0.1 || I.down('fire') || I.down('ads') || I.down('interact')) return 'hands';
    if (C.combat !== 'calm' || (E?.combatState || 'calm') !== 'calm' || (E?.detection || 0) > 0.05) return 'fight';
    if (o && (o.timer || o.counter?.next > 0)) return 'clock';
    if (now - hurtAt < PACER.afterHurt || now - startAt < PACER.settle || now - mathAt < PACER.afterMath) return 'breather';
    if (G.radio?.busy && G.time.real - (dueAt ?? G.time.real) < PACER.radioWait) return 'radio';
    return null;
  }

  function ask(p) {
    const opened = G.wrist?.open?.({
      type: 'travel', credits: PACER.credits,
      onSolved: () => { stats.solved++; },
      onCancel: () => { stats.skipped++; const n = every(); const q = state(); if (q && n) q.m = Math.max(0, n - PACER.retry); },
    });
    if (!opened) return;
    stats.asked++; p.m = 0; p.told = true; dueAt = null; lead = null;
  }

  return {
    rules: PACER, stats,
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; },
    /** Metres walked towards the next check and the distance between checks, or null while there are none. */
    get progress() { const n = enabled && G.session.active ? every() : 0, p = n ? state() : null; return p && ready(p) ? { m: Math.min(p.m, n), every: n, due: p.m >= n } : null; },
    /** What a due check is waiting for (tests, debug). */
    get waiting() { return waiting; },
    reset() { last = null; dueAt = null; lead = null; waiting = null; t = 0; startAt = G.time.now; hurtAt = mathAt = -1e9; },
    update(dt) {
      if ((t -= dt) > 0) return; t = PACER.tick;
      const d = G.player?.stats?.distance ?? 0, step = last == null ? 0 : Math.max(0, d - last); last = d;
      const n = enabled && G.session.active ? every() : 0, p = n ? state() : null;
      if (!p || !ready(p)) { dueAt = null; lead = null; return; }
      if (!p.told && !p.primed) { p.primed = true; p.m = Math.max(p.m, n - PACER.first); }
      p.m = Math.min(n, (Number(p.m) || 0) + step);
      if (p.m < n) { dueAt = null; lead = null; waiting = null; return; }
      if (dueAt == null) dueAt = G.time.real;
      waiting = blocked();
      if (waiting) { lead = null; return; }
      if (lead == null) {                                         // a moment's notice, so hands can leave the mouse
        lead = G.time.now + (p.told ? PACER.lead : PACER.firstLead);
        G.bus.emit('ui:toast', p.told ? { text: 'LINK needs a position check.', kind: 'info' }
          : { text: 'Positioning went down with the grid. LINK will ask you to confirm where you are as you travel. The line under the map shows how far to the next check.', kind: 'info', ms: 7000 });
      } else if (G.time.now >= lead) ask(p);
    },
  };
}
