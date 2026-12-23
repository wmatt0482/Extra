// Mission 5: "Zero Hour" (sector `control`, night 23:40). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
// The header below is final story data. `steps` is empty until this mission's designer scripts it:
// a mission without steps is listed as locked and cannot be started, so nothing half-built reaches a player.
export default {
  id: 'm5',
  title: 'Zero Hour',
  brief: "It is 23:40. Get into Helix Control, reach the core hall and correct WARDEN's demand table before the midnight restart.",
  order: 5,
  sector: 'control',
  time: 'night',
  clock: '23:40',
  start: 'm5.start',
  timeAfter: 'dawn',
  reward: { credits: 1000 },
  optional: [],
  steps: [],
};
