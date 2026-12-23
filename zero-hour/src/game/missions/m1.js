// Mission 1: "Blackout" (sector `oldtown`, dusk 19:40). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
// The header below is final story data. `steps` is empty until this mission's designer scripts it:
// a mission without steps is listed as locked and cannot be started, so nothing half-built reaches a player.
export default {
  id: 'm1',
  title: 'Blackout',
  brief: 'The power is out across Old Town and the security machines have stopped taking orders. Reach Lantern Court and bring the neighbourhood transformer back.',
  order: 1,
  sector: 'oldtown',
  time: 'dusk',
  clock: '19:40',
  start: 'm1.start',
  reward: { credits: 400, medkits: 1 },
  optional: [],
  steps: [],
};
