// G.achievements: a catalogue with unlock conditions wired to bus events. Progress is stored per profile in the
// slice 'achievements' and is never rewound by checkpoints. Emits 'achievement' { id, title, desc } on unlock.

/** `goal` marks a counted achievement (progress n / goal). `hidden` ones are not listed until unlocked. */
export const ACHIEVEMENTS = [
  { id: 'first_light', title: 'First Light', desc: 'Restore power to a zone.' },
  { id: 'm1', title: 'Lights On', desc: 'Complete Blackout.' },
  { id: 'm2', title: 'Loud and Clear', desc: 'Complete Signal Lost.' },
  { id: 'm3', title: 'Special Delivery', desc: 'Complete The Supply Run.' },
  { id: 'm4', title: 'Unjammed', desc: 'Complete Gridlock.' },
  { id: 'm5', title: 'The Decimal Point', desc: 'Complete Zero Hour.' },
  { id: 'grid_restored', title: 'The Whole Breakwater', desc: 'Restore power to all eight zones.', goal: 8 },
  { id: 'scrap_10', title: 'Off Switch', desc: 'Shut down 10 machines.', goal: 10 },
  { id: 'scrap_100', title: 'Scrapyard', desc: 'Shut down 100 machines.', goal: 100 },
  { id: 'aegis', title: 'Shield Breaker', desc: 'Shut down an Aegis.' },
  { id: 'math_25', title: 'Quick Figures', desc: 'Answer 25 problems correctly.', goal: 25 },
  { id: 'math_200', title: 'Human Calculator', desc: 'Answer 200 problems correctly.', goal: 200 },
  { id: 'streak_10', title: 'On a Roll', desc: 'Answer 10 problems in a row correctly.', goal: 10 },
  { id: 'no_hints', title: 'Unassisted', desc: 'Answer 5 problems in a row without a hint.', goal: 5 },
  { id: 'terminals_10', title: 'Field Technician', desc: 'Repair 10 terminals.', goal: 10 },
  { id: 'logs_5', title: 'Paper Trail', desc: 'Find 5 data logs.', goal: 5 },
  { id: 'caches_5', title: 'Finders Keepers', desc: 'Open 5 equipment caches.', goal: 5 },
  { id: 'rescuer', title: 'Good Neighbour', desc: 'Get a stranded resident to safety.' },
  { id: 'spender', title: 'Valued Customer', desc: 'Spend 1,000 credits at Okafor Salvage & Supply.', goal: 1000 },
  { id: 'abilities', title: 'Full Kit', desc: 'Use all four LINK abilities.', goal: 4 },
  { id: 'untouchable', title: 'Not a Scratch', desc: 'Complete a mission without going down.' },
  { id: 'overachiever', title: 'Above and Beyond', desc: 'Complete every optional objective in a mission.' },
  { id: 'explorer', title: 'Local Knowledge', desc: 'Set foot in every part of the Breakwater.', goal: 8 },
  { id: 'drill', title: 'Systems Check', desc: 'Complete the field drill.', hidden: true },
];
const ZONES = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'];

export function createAchievements(G) {
  const byId = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
  const slice = () => G.save.slice('achievements', { unlocked: {}, n: {}, sets: {} });

  const api = {
    catalogue: ACHIEVEMENTS,
    has: (id) => !!slice().unlocked[id],
    /** Unlock by id. Returns true the first time. Emits 'achievement'. */
    unlock(id) {
      const a = byId.get(id), s = slice();
      if (!a || s.unlocked[id]) return false;
      s.unlocked[id] = Date.now(); G.save.commit();
      G.bus.emit('achievement', { id, title: a.title, desc: a.desc });
      return true;
    },
    /** Current count for a counted achievement. */
    progress(id) { const a = byId.get(id), s = slice(); if (!a) return 0; if (s.unlocked[id]) return a.goal || 1; return Math.min(a.goal || 1, s.n[id] || (s.sets[id] ? s.sets[id].length : 0)); },
    /** For the achievements screen: [{ id, title, desc, hidden, unlocked, at, progress, goal }]. Hidden ones appear once unlocked. */
    list() { const s = slice(); return ACHIEVEMENTS.filter((a) => !a.hidden || s.unlocked[a.id]).map((a) => ({ id: a.id, title: a.title, desc: a.desc, hidden: !!a.hidden, unlocked: !!s.unlocked[a.id], at: s.unlocked[a.id] || null, progress: api.progress(a.id), goal: a.goal || 1 })); },
    /** { unlocked, total } over the listed (non-hidden) achievements. */
    count() { const s = slice(); const vis = ACHIEVEMENTS.filter((a) => !a.hidden); return { unlocked: vis.filter((a) => s.unlocked[a.id]).length, total: vis.length }; },
  };

  // counted progress: add `by` to a counter, or a distinct member to a set, and unlock at the goal
  function bump(id, by = 1) { const s = slice(); if (s.unlocked[id]) return; s.n[id] = (s.n[id] || 0) + by; if (s.n[id] >= byId.get(id).goal) api.unlock(id); else G.save.commit(); }
  function setAdd(id, member) { const s = slice(); if (s.unlocked[id]) return; const set = (s.sets[id] ||= []); if (set.includes(member)) return; set.push(member); if (set.length >= byId.get(id).goal) api.unlock(id); else G.save.commit(); }
  function streak(id, ok) { const s = slice(); if (s.unlocked[id]) return; s.n[id] = ok ? (s.n[id] || 0) + 1 : 0; if (s.n[id] >= byId.get(id).goal) api.unlock(id); }
  const live = () => !!G.session?.active;

  function power(zone) { if (!live()) return; api.unlock('first_light'); if (ZONES.includes(zone)) setAdd('grid_restored', zone); }
  G.bus.on('power:changed', (e) => { if (e?.on) power(e.zone); });
  G.bus.on('flag', (e) => {
    if (!live() || !e?.value || typeof e.key !== 'string') return;
    if (e.key.startsWith('power.')) power(e.key.slice(6));
    else if (e.key.startsWith('log.')) setAdd('logs_5', e.key);
    else if (e.key.startsWith('cache.')) setAdd('caches_5', e.key);
    else if (e.key.startsWith('civ.')) api.unlock('rescuer');
  });
  G.bus.on('mission:complete', (e) => {
    if (!e) return;
    if (e.id === 'm0') { api.unlock('drill'); return; }
    if (byId.has(e.id)) api.unlock(e.id);
    if (e.dev) return;
    if (e.downs === 0 && !e.side) api.unlock('untouchable');
    if (e.optional?.total > 0 && e.optional.done === e.optional.total) api.unlock('overachiever');
  });
  G.bus.on('enemy:destroyed', (e) => {
    if (!live() || e?.enemy?.friendly) return;
    bump('scrap_10'); bump('scrap_100');
    if ((e?.type || e?.enemy?.type) === 'aegis') api.unlock('aegis');
  });
  G.bus.on('math:answered', (e) => {
    if (!e) return;
    if (e.correct && e.first !== false) { bump('math_25'); bump('math_200'); }
    streak('streak_10', !!e.correct); streak('no_hints', !!e.correct && !e.hints);
  });
  G.bus.on('terminal:solved', (e) => { if (live() && e?.id) setAdd('terminals_10', e.id); });
  G.bus.on('credits:changed', (e) => { if (live() && e?.delta < 0 && e.reason === 'purchase') bump('spender', -e.delta); });
  G.bus.on('ability:used', (e) => { if (live() && e?.id) setAdd('abilities', e.id); });
  G.bus.on('zone:enter', (e) => { const z = typeof e?.zone === 'string' ? e.zone : e?.zone?.name || e?.zone?.id; if (live() && ZONES.includes(z)) setAdd('explorer', z); });
  return api;
}
