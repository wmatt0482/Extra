// Mission 4: "Gridlock" (sector `substation`, night 23:00). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
// The header below is final story data. `steps` is empty until this mission's designer scripts it:
// a mission without steps is listed as locked and cannot be started, so nothing half-built reaches a player.
export default {
  id: 'm4',
  title: 'Gridlock',
  brief: 'Bring the Breakwater Substation back bay by bay, then throw the master breaker and light the district.',
  order: 4,
  sector: 'substation',
  time: 'night',
  clock: '23:00',
  start: 'm4.start',
  reward: { credits: 700 },
  optional: [],
  steps: [],
};
