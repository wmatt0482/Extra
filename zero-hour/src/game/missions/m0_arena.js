// Mission 0: "Field Drill". The worked example from docs/MISSIONS.md, and a real playable mission in the test
// arena (play.html?dev=1&arena=1&mission=m0). It is registered only when the arena is loaded (`dev: true`).
// It uses every part of the mission DSL once: movement objectives with markers, a pickup, an interactable,
// radio lines, a cinematic, waves, a checkpoint, an optional objective, a hint, flags, vars and a reward.
//
// Arena landmarks (src/dev/arena.js): the start pad is `arena.spawn` (0, 0, 30) facing north. A wall with a
// doorway crosses z = 14. Pillars stand along z = 6 and low cover walls along z = -6. A staircase in the
// north-west climbs to a 3 m platform.

const DOORWAY = [-1.9, 0, 11.5];        // just north of the doorway
const CELLS = [-1.9, 0, 8.5];
const BREAKER = [2, 1.3, 6.45];         // south face of the pillar at x = 2
const PLATFORM = [-27.5, 3, -10.5];

export default {
  id: 'm0',
  dev: true,                            // drill missions are registered only in the test arena
  title: 'Field Drill',
  brief: 'A systems check with dispatch before the real work: move, collect, interact, fight, report back.',
  order: 0,
  time: 'dusk',
  clock: '19:20',
  start: 'arena.spawn',                 // the player is placed here when the mission starts from a menu or the URL
  trigger: false,                       // no walk-in briefing point in free roam: this one starts from the URL only

  // The least the player may have at any step. Topped up on every step entry and after every reboot,
  // so a checkpoint can never leave anyone stranded without a weapon.
  ensure: { weapons: ['sidearm'] },

  reward: { credits: 100, cores: 1, medkits: 1 },

  // Runs at every (re)start of the mission, including after a restore. Build things here that must exist
  // for the whole mission. Give them stable ids so a restore does not duplicate them.
  setup(ctx) {
    ctx.pickup({ id: 'm0.token', kind: 'item', item: 'drill_token', at: PLATFORM, label: 'Calibration token',
      def: { name: 'Calibration token', desc: 'Proof that somebody climbed the stairs.', kind: 'quest', max: 1 } });
  },

  optional: [
    { id: 'token', text: 'Find the calibration token on the platform', done: { item: 'drill_token' }, marker: PLATFORM, reward: { credits: 40 } },
  ],

  steps: [
    {
      // 1. Movement. One idea per step: here, "follow the marker". The marker comes from the `near` condition.
      id: 'doorway',
      text: 'Go through the doorway',
      radio: [
        ['JUNO', 'Relay, this is Juno at dispatch. Quick systems check before we send you into the Breakwater.'],
        ['JUNO', 'Head through the doorway ahead. The marker shows the way.'],
      ],
      done: { near: DOORWAY, radius: 1.8 },
      hint: 'Use {moveF} to walk and the mouse to look. The doorway is straight ahead.',
      hintAfter: 30,
    },
    {
      // 2. A pickup. `pickups` are spawned when the step begins; walking over one collects it.
      id: 'cells',
      text: 'Pick up the energy cells',
      radio: [['JUNO', 'Energy cells, on the ground in front of you. Walk over a pickup to collect it.']],
      pickups: [{ kind: 'cell', at: CELLS, amount: 24 }],
      marker: CELLS,
      done: { pickup: 'cell' },
    },
    {
      // 3. An interactable with a hold. With no `done`, a step with `interact` completes when it is used.
      id: 'breaker',
      text: 'Reset the yard breaker',
      radio: [['JUNO', 'Now the breaker on that pillar. Look at it and press {interact}.']],
      interact: { id: 'm0.breaker', at: BREAKER, prompt: 'Reset breaker', hold: 1 },
      sets: { 'story.m0.breaker': true },               // flags written when the step completes (they survive saves)
      onDone(ctx) {
        ctx.setPower('arena', true);                    // sets flag power.arena; the world lights up from flags
        ctx.vars.breakerAt = Math.round(ctx.time);      // vars: your own save-safe scratch state
        ctx.toast('Yard power restored', 'good');
      },
    },
    {
      // 4. The fight. Checkpoint first, always. The camera shows what is coming, then two waves arrive.
      id: 'drones',
      text: 'Shut down the training machines',
      checkpoint: true,
      at: [2, 0, 8.3],                                  // dev only: where &cp=drones puts the player
      ensure: { medkits: 1 },                           // a medkit before the hard beat
      music: 'combat',
      radio: [['JUNO', 'Training machines inbound from the north. Use the low walls for cover.', { priority: 2 }]],
      cinematic: { shots: [{ pos: [0, 9, 6], look: [0, 2, -28], hold: 0.8 }, { pos: [0, 5, -6], look: [0, 2, -28], time: 2.4 }] },
      waves: {
        pause: 4,
        waves: [
          [{ type: 'drone', at: [-6, 2.2, -28] }, { type: 'drone', at: [6, 2.2, -28] }],
          [{ type: 'hound', at: 'arena.north' }, { type: 'drone', at: [0, 2.6, -32] }, { type: 'trooper', at: [12, 0, -30] }],
        ],
        radio: { 2: ['JUNO', 'Second group. A hound this time: keep moving.'] },
      },
      hint: 'Machines drop salvage and energy cells. Press {heal} to use a medkit.',
      hintAfter: 60,
      onDone(ctx) { ctx.music('explore'); },
    },
    {
      // 5. Back to the start. The mission ends when its last step completes; the reward is paid by the runtime.
      id: 'return',
      text: 'Return to the start pad',
      radio: [['JUNO', 'All machines offline. Nice work. Come back to the pad and we will get you out there.']],
      done: { near: 'arena.spawn', radius: 3 },
    },
  ],

  onComplete(ctx) {
    ctx.radio('JUNO', 'Drill complete. Everything checks out, Relay.', { priority: 2 });
  },
};
