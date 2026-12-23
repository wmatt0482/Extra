// Mission 3: "The Supply Run" (sector `warehouse`, night 22:00). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
// The header below is final story data. `steps` is empty until this mission's designer scripts it:
// a mission without steps is listed as locked and cannot be started, so nothing half-built reaches a player.
export default {
  id: 'm3',
  title: 'The Supply Run',
  brief: 'Dr. Venn needs three phase couplers from Pier 9, and dock workers are sheltering in Warehouse A. Get them out safely, then bring the couplers to Tess.',
  order: 3,
  sector: 'warehouse',
  time: 'night',
  clock: '22:00',
  start: 'm3.start',
  reward: { credits: 600 },
  optional: [],
  steps: [],
};
