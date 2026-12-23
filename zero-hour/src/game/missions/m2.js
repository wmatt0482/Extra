// Mission 2: "Signal Lost" (sector `comms`, night 20:50). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
// The header below is final story data. `steps` is empty until this mission's designer scripts it:
// a mission without steps is listed as locked and cannot be started, so nothing half-built reaches a player.
export default {
  id: 'm2',
  title: 'Signal Lost',
  brief: 'Dispatch has lost its uplink to Helix Control. Get into the Meridian Relay Station, restore its power and realign the dish.',
  order: 2,
  sector: 'comms',
  time: 'night',
  clock: '20:50',
  start: 'm2.start',
  reward: { credits: 500 },
  optional: [],
  steps: [],
};
