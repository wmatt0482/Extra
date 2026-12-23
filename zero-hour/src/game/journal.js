// The journal (G.journal, also G.missions.journal): objectives of the running mission, the radio log and the
// data logs the player has found, with their text. The radio log and found logs live in the profile slice
// 'journal' and are never rewound by checkpoints.
const MAX_RADIO = 80;

export function createJournal(C) {
  const G = C.G;
  const defs = new Map();              // id -> { id, title, text, sector } for every data log in the world
  const slice = () => G.save.slice('journal', { radio: [], logs: {} });

  function pullWorldLogs() {           // the kit may publish its logs as G.world.logs (array or map)
    const src = G.world?.logs; if (!src) return;
    const each = Array.isArray(src) ? src : src instanceof Map ? Array.from(src.values()) : Object.keys(src).map((k) => ({ id: k, ...src[k] }));
    for (const l of each) if (l?.id && !defs.has(l.id)) defs.set(l.id, { id: l.id, title: l.title || l.id, text: l.text || '', sector: l.sector || null });
  }

  const api = {
    /**
     * Tell the journal about a data log that exists in the world (the kit calls this from kit.log()).
     * @param {{ id: string, title: string, text: string, sector?: string }} log
     */
    defineLog(log) { if (log?.id) defs.set(log.id, { id: log.id, title: log.title || log.id, text: log.text || '', sector: log.sector || null }); },
    /** Mark a data log as found (also happens by itself when flag `log.<id>` is set). Emits 'journal:log' the first time. */
    foundLog(id, extra = null) {
      const s = slice(); if (s.logs[id]) return false;
      pullWorldLogs();
      const d = defs.get(id) || extra || {};
      s.logs[id] = { id, title: extra?.title || d.title || id, text: extra?.text || d.text || '', at: Date.now(), order: Object.keys(s.logs).length };
      G.save.commit();
      G.bus.emit('journal:log', { id, title: s.logs[id].title });
      return true;
    },
    /** Found data logs, oldest first: [{ id, title, text, at }]. */
    dataLogs() { return Object.values(slice().logs).sort((a, b) => a.order - b.order); },
    /** { found, total } data logs. */
    logCount() { pullWorldLogs(); return { found: Object.keys(slice().logs).length, total: Math.max(defs.size, Object.keys(slice().logs).length) }; },
    /** Radio lines heard, oldest first: [{ who, text, mission, at }]. */
    radioLog() { return slice().radio; },
    /** @private called by the radio when a line goes on air */
    logRadio(line) {
      const s = slice(), r = s.radio;
      for (let i = r.length - 1; i >= 0 && i >= r.length - 12; i--) if (r[i].who === line.who && r[i].text === line.text) return;   // respawns repeat lines
      r.push({ who: line.who, text: line.text, mission: C.missions?._run()?.id || null, at: Date.now() });
      if (r.length > MAX_RADIO) r.splice(0, r.length - MAX_RADIO);
      G.save.commit();
    },
    /**
     * Objectives of the running mission for the journal screen:
     * { mission, title, brief, steps: [{ text, done, current }], optional: [{ text, done, failed }] } or null in free roam.
     */
    objectives() {
      const run = C.missions?._run(); if (!run) return null;
      const steps = [];
      for (let i = 0; i <= run.stepIndex && i < run.def.steps.length; i++) steps.push({ text: i === run.stepIndex ? run.objectiveText : run.def.steps[i].text, done: i < run.stepIndex, current: i === run.stepIndex });
      return { mission: run.id, title: run.def.title, brief: run.def.brief, steps, optional: run.opt.filter((o) => o.state !== 'idle' && o.state !== 'missed').map((o) => ({ text: o.text, done: o.state === 'done', failed: o.state === 'failed' })) };
    },
    /** Everything at once, for the journal screen. */
    entries() { return { objectives: api.objectives(), radio: api.radioLog(), logs: api.dataLogs(), logCount: api.logCount(), missions: C.missions?.list() || [] }; },
  };

  G.bus.on('flag', (e) => { if (e?.value && typeof e.key === 'string' && e.key.startsWith('log.')) api.foundLog(e.key.slice(4)); });
  G.bus.on('log:found', (e) => { if (e?.id) { if (e.title || e.text) api.defineLog(e); api.foundLog(e.id, e); } });
  return api;
}
