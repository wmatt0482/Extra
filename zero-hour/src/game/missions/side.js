// Side jobs (docs/LEVELS.md: "High Tide" and any others). How to script: docs/MISSIONS.md.
// Export an array of mission definitions with `side: true`. A side job has no place in the story order:
// it is available as soon as its `requires` list is complete (or at once, without one).
//
// Three jobs, all in Breakwater Works (sector `waterfront`), five minutes or less each:
//   hightide  High Tide     call the harbour watch at the gate. Wasps off Crane 2, pumps back on (ratios), yard feeder.
//   shares    Fair Shares   knock on the net loft. Three crates off the quay, shared between four people (division).
//   lights    Lights Home   answer the radio in the harbour office. Aim the pier dish (angles), bring six boats in.
//
// Places come from src/world/sectors/waterfront.js and its folder. What the sector does with these jobs is in
// src/world/sectors/waterfront/jobs.js: it locks the three consoles until their job reaches them, shows the crates
// on the scale (story.shares.weighed), Nell on the quay (story.hightide.lit) and the fleet (story.lights.called).

// ---- what the night looks like when the player gets round to it ------------------------------------------------
const CLOCK = [['m5', '06:10'], ['m4', '23:33'], ['m3', '22:40'], ['m2', '21:35'], ['m1', '20:25']];
const done = (ctx, id) => ctx.flag('mission.' + id) === 'done';
/** After Mission 5 the sun is up and WARDEN is off: the machines still out here never got the message. */
const morning = (ctx) => done(ctx, 'm5');
function hour(ctx) {
  const row = CLOCK.find(([id]) => done(ctx, id));
  ctx.clock(row ? row[1] : '20:25');
  if (morning(ctx)) ctx.timeOfDay('dawn', { fade: 0 });
}
const FEEDER = { anchor: 'waterfront.pump.breaker', offset: [0.36, 1.3, -0.62] };
const drain = (ctx) => ctx.flag('terminal.side.pumps', true);
/** Machines in these jobs come to the player: one that loses sight behind the crane or the pier must not sit out the fight up there. */
function drawIn(ctx) { ctx.every(8, () => ctx.G.bus.emit('noise', { pos: ctx.playerPos(), radius: 80, kind: 'impact', source: 'mission' })); }

// ---- 1. High Tide ----------------------------------------------------------------------------------------------
/**
 * The substation may already have sent power down here (Mission 4). The flood has tripped the yard feeder since, so there
 * is a job to do. Runs in the first step and not in onStart: the campaign copies the world for "leave the mission" between
 * the two, and a player who leaves must get the lights back.
 */
function tripFeeder(ctx) { if (ctx.flag('power.waterfront')) { ctx.vars.tripped = true; ctx.setPower('waterfront', false); } }

const highTide = {
  id: 'hightide',
  side: true,
  title: 'High Tide',
  brief: 'The pumps at Breakwater Works have stopped and the tide is coming up through the low yard. Clear Crane 2, restart the pumps and get the lights back on.',
  order: 101,
  requires: ['m1'],
  sector: 'waterfront',
  time: 'night',
  clock: '20:25',
  start: 'waterfront.gate.street',
  trigger: { at: 'waterfront.gate.call', radius: 2.4, prompt: 'Call the harbour watch' },
  reward: { credits: 250 },
  ensure: { weapons: ['sidearm'] },

  setup: hour,
  optional: [
    { id: 'logs', text: 'Find both harbour logs', done: { flag: ['log.waterfront.log.office', 'log.waterfront.log.pumps'] }, marker: null, reward: { credits: 40 } },
    { id: 'lookout', text: 'Climb Crane 2 and open the lookout cache', done: { flag: 'cache.waterfront.crane' }, marker: null, reward: { credits: 40 } },
  ],

  steps: [
    {
      // 1. Down the works road under the name board, with the crane ahead.
      id: 'gate',
      text: 'Walk down to Crane 2',
      done: { near: 'waterfront.yard', radius: 5 },
      markerLabel: 'Crane 2',
      hint: 'The gate is under the green name board on Harbor Street. The crane is straight ahead of it.',
      hintAfter: 45,
      skip: tripFeeder,
      enter(ctx) {
        tripFeeder(ctx);
        if (ctx.restored) return;
        ctx.radioSeq([
          ['NELL', 'Harbour watch, Nell speaking, up in the cab of Crane 2. Tell me you are a real person.'],
          ['JUNO', 'A real person, Nell. Relay is Grid Response. What have you got?'],
          ctx.vars.tripped
            ? ['NELL', 'The lights came back, then the flood got into the yard feeder and tripped it. The pumps are out too.']
            : ['NELL', 'Pumps stopped at eight minutes to six. The tide is coming up through the low yard.'],
        ]);
      },
    },
    {
      // 2. The Wasps come down off the boom. Portal legs, bogies and containers are the cover.
      id: 'nest',
      text: 'Clear the Wasps off the crane',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      spawn: 'side.hightide.nest',
      done: { cleared: 'side.hightide.nest' },
      radio: [
        ['NELL', 'Look up! Four Wasps, nesting on my boom. Please miss the windows. I am behind one.', { priority: 2 }],
        ['JUNO', 'They will come down to you, Relay. Keep a crane leg between you and the shooting.', { at: 7, priority: 2 }],
      ],
      hint: 'Look up. The Wasps circle the boom of the crane, over the yard and the quay.',
      hintAfter: 50,
      at: 'waterfront.yard',
      enter: drawIn,
      skip(ctx) { ctx.despawn('side.hightide.nest'); },
    },
    {
      // 3. The pump mix valves: three ratios.
      id: 'pumps',
      text: 'Restart the harbour pumps',
      checkpoint: true,
      music: 'explore',
      done: { terminal: 'side.pumps' },
      marker: { anchor: 'waterfront.pump.desk', offset: [1.1, 1.1, 0] },
      markerLabel: 'Pump control',
      radio: [
        ['NELL', 'All four! That is the best thing I have seen from this seat all year.'],
        ['NELL', 'Pump house next. Brick hall, west side of the road. The door faces the crane.'],
        ['VENN', 'Pumps cannot pull on air. Prime each set first: seawater and priming water, in the ratio it asks for.', { at: 11 }],
      ],
      hint: 'Pump control is in the corner of the pump house by the gauge board, to the right of the yard door.',
      hintAfter: 80,
      at: 'waterfront.pump.door',
      skip: drain,
    },
    {
      // 4. The pumps are loud. Three more machines come in off the water while the yard drains.
      id: 'flight',
      text: 'Shut down the second flight',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      spawn: 'side.hightide.flight',
      done: { cleared: 'side.hightide.flight' },
      radio: [
        ['NELL', 'They are running! The water is going down. I can see the stocks again.', { priority: 2 }],
        ['NELL', 'Heads up. Three more Wasps, low over the water, and they are coming to the noise.', { priority: 2 }],
        ['JUNO', 'Use the pump house doorway. Step out, fire, step back in.', { at: 11 }],
      ],
      hint: 'The Wasps are outside, over the low yard and the quay. The open doorway on the south side has a clear view.',
      hintAfter: 45,
      at: 'waterfront.pump.floor',
      enter: drawIn,
      skip(ctx) { ctx.despawn('side.hightide.flight'); },
    },
    {
      // 5. The breaker the pump keeper asked for in the night book.
      id: 'feeder',
      text: 'Throw the yard feeder',
      checkpoint: true,
      music: 'explore',
      interact: { id: 'hightide.feeder', at: FEEDER, prompt: 'Throw the yard feeder', hold: 1.2, radius: 2.4, los: false },
      markerLabel: 'Yard feeder',
      radio: [
        ['NELL', 'Clear sky, clear water. One job left, and it is my favourite.'],
        ['NELL', 'Yard feeder. Grey cabinet, stripes on top, street wall of the pump house. Give the handle a proper pull.'],
      ],
      hint: 'The yard feeder is the tall grey cabinet on the north wall of the pump house, near the pump controls.',
      hintAfter: 60,
      at: 'waterfront.pump.floor',
    },
    {
      // 6. The Works comes back on: crane floods, yard lamps, pier lanterns.
      id: 'lit',
      text: 'Watch the Works light up',
      music: 'victory',
      done: { cinematic: true },
      sets: { 'story.hightide.lit': true },
      pause: 0.4,
      cinematic: {
        blend: 0.7,
        shots: [
          { pos: [54.8, 2.1, 63.2], look: [60.2, 9.4, 88], hold: 1.6 },                     // the portal, dark, then lit; the buoys stay on the right
          { pos: [53.0, 3.2, 59.4], look: [59.4, 9.4, 86.5], time: 3.4, hold: 0.3 },        // Nell is at the cab window
          { pos: [67.5, 4.2, 98.5], look: [83.5, 1.4, 128], time: 0, hold: 0.1 },           // over the quay: the pier lanterns and the Petrel
          { pos: [71.5, 3.0, 100.6], look: [84.5, 1.6, 130], time: 4.2, hold: 1.2 },
        ],
        onEnd(ctx) { ctx.setPower('waterfront', true); },
      },
      enter(ctx) {
        if (ctx.restored) { ctx.setPower('waterfront', true); return; }
        ctx.after(1.5, () => ctx.setPower('waterfront', true));
        ctx.after(3.4, () => ctx.radio('NELL', 'Oh, look at her. Forty years on this crane and I still look up.', { priority: 2 }));
      },
      skip(ctx) { ctx.setPower('waterfront', true); },
      onDone(ctx) { ctx.setPower('waterfront', true); },
    },
    {
      // 7. A quiet minute on the quay. Nell has come down to look at the water.
      id: 'quay',
      text: 'Meet Nell on the quay',
      checkpoint: true,
      music: 'explore',
      done: { near: 'waterfront.nell', radius: 3.2 },
      marker: { anchor: 'waterfront.nell', offset: [0, 1.9, 0] },
      markerLabel: 'Nell',
      radio: [['NELL', 'I am coming down. Meet me on the quay, under the hook. You should see this from the edge.']],
      hint: 'Nell is at the edge of the quay, straight down the works road and past the crane.',
      hintAfter: 50,
      at: 'waterfront.yard',
      pause: 1.2,
      enter(ctx) { ctx.setPower('waterfront', true); },
    },
  ],

  onComplete(ctx) {
    ctx.radioSeq([
      ['NELL', 'There you are. Best view in Port Calder, and the harbour board pays you to stand in it.'],
      ['NELL', 'There are people up in the net loft who missed their supper. Give them a knock, will you?'],
    ]);
  },
};

// ---- 2. Fair Shares --------------------------------------------------------------------------------------------
const STORES = { name: 'Stores crate', desc: 'Off the Petrel: ration tins, water and tea. Four people are waiting for it.', kind: 'quest', max: 3 };
const CRATES = { 1: 'waterfront.salvage.slip', 2: 'waterfront.salvage.pots', 3: 'waterfront.salvage.pier' };
const crateMarker = (n) => (ctx) => (ctx.flag(`pickup.shares.crate_${n}`) ? null : CRATES[n]);

const fairShares = {
  id: 'shares',
  side: true,
  title: 'Fair Shares',
  brief: 'Four people are sitting the night out in the net loft, and their supper is still on the quay with two Hounds sniffing round it. Fetch it, weigh it and share it out evenly.',
  order: 102,
  requires: ['m1'],
  sector: 'waterfront',
  time: 'night',
  clock: '20:25',
  start: 'waterfront.store.hatch',
  trigger: { at: 'waterfront.store.knock', radius: 2.4, prompt: 'Knock on the net loft' },
  reward: { credits: 120, medkits: 1 },
  ensure: { weapons: ['sidearm'] },

  // The three crates exist for the whole job. Stable ids: a restore does not duplicate them, a collected one stays gone.
  setup(ctx) {
    hour(ctx);
    for (const n of [1, 2, 3]) ctx.pickup({ id: 'crate_' + n, kind: 'item', item: 'stores', at: CRATES[n], label: 'Stores crate', def: STORES });
  },

  optional: [
    { id: 'locker', text: 'Open the deck locker on the Petrel', done: { flag: 'cache.waterfront.boat' }, marker: null, reward: { credits: 30 } },
  ],

  steps: [
    {
      // 1. Two tasks in any order: three crates, two Hounds.
      id: 'haul',
      text: 'Bring in the stores from the quay',
      checkpoint: true,
      ensure: { medkits: 1 },
      spawn: 'side.shares.guard',
      marker: false,
      tasks: [
        { id: 'crates', text: 'Pick up the three stores crates', done: { item: 'stores', count: 3 }, marker: [crateMarker(1), crateMarker(2), crateMarker(3)] },
        { id: 'hounds', text: 'Shut down the two Hounds', done: { cleared: 'side.shares.guard' } },
      ],
      radio: [
        ['INGRID', 'Who is knocking? Machines do not knock, so you had better come in. Well, not in. We are full.'],
        ['MATTIE', 'Mattie, skipper of the Petrel. I left three crates of stores on the quay when it all kicked off.'],
        ['BRAM', 'By the slipway, by the lobster pots, and out along the pier. Two Hounds have been sniffing at them.', { at: 13 }],
      ],
      hint: 'One crate is by the slipway, one is by the lobster pots and one is on the pier, past the first lifebuoy.',
      hintAfter: 90,
      at: 'waterfront.store.hatch',
      skip(ctx) { ctx.despawn('side.shares.guard'); ctx.giveItem('stores', 3, STORES); for (const n of [1, 2, 3]) ctx.flag(`pickup.shares.crate_${n}`, true); },
    },
    {
      // 2. Onto the plate, where everyone can see the needle.
      id: 'weigh',
      text: 'Put the crates on the store scale',
      music: 'explore',
      interact: { id: 'shares.weigh', at: { anchor: 'waterfront.store.scale', offset: [-1.7, 0.7, -0.9] }, prompt: 'Set the crates down', hold: 0.8, radius: 2.8, los: false },
      markerLabel: 'Store scale',
      radio: [
        ['MATTIE', 'All three? You are a marvel. Bring them to the big scale, under the lamp.'],
        ['SOL', 'It prints what it is told, that scale. So somebody has to do the sharing first.', { at: 7 }],
      ],
      sets: { 'story.shares.weighed': true },
      hint: 'The scale is in the middle of the net store, with the round dial above it.',
      hintAfter: 50,
      at: 'waterfront.store',
      onDone(ctx) { ctx.takeItem('stores', 3); },
      skip(ctx) { ctx.takeItem('stores', 3); },
    },
    {
      // 3. The sum: equal shares, and what happens to the leftovers.
      id: 'split',
      text: 'Share the stores fairly',
      checkpoint: true,
      done: { terminal: 'side.scale' },
      marker: { anchor: 'waterfront.store.scale', offset: [0, 1.1, -1.7] },
      markerLabel: 'Scale console',
      radio: [
        ['BRAM', 'Four of us, one haul. Last time Sol did the sharing, and Sol got the last tin.'],
        ['SOL', 'That was a remainder, Bram. It had to go somewhere.'],
      ],
      hint: 'The console stands beside the scale. Everyone gets the same, and nothing is left over that could be shared.',
      hintAfter: 80,
      at: 'waterfront.store.scale',
      skip(ctx) { ctx.flag('terminal.side.scale', true); },
    },
    {
      // 4. Up through the hatch.
      id: 'hatch',
      text: 'Hand the shares up to the loft',
      interact: { id: 'shares.hatch', at: { anchor: 'waterfront.store.knock', offset: [0, 1.0, 0] }, prompt: 'Hand up the shares', hold: 0.6, radius: 3, los: false },
      markerLabel: 'Net loft',
      radio: [['INGRID', 'Four bags, all the same. Pass them up. Mind the third rung, it is only there for show.']],
      sets: { 'story.shares.done': true },
      hint: 'The net loft is over the east end of the store. Look for the light behind the shutter.',
      hintAfter: 50,
      at: 'waterfront.store.scale',
      pause: 1,
    },
  ],

  onComplete(ctx) {
    ctx.radioSeq([
      ['BRAM', 'Same for everyone, to the tin. I have nothing to complain about, and I looked.'],
      ['MATTIE', 'The Petrel is on the west side of the pier. Whatever is in the deck locker is yours.'],
    ]);
  },
};

// ---- 3. Lights Home --------------------------------------------------------------------------------------------
const lightsHome = {
  id: 'lights',
  side: true,
  title: 'Lights Home',
  brief: 'Six boats are standing off the breakwater with no light to steer by and nobody answering the radio. Turn the pier dish back onto its bearing and call them in.',
  order: 103,
  requires: ['hightide'],
  sector: 'waterfront',
  time: 'night',
  clock: '20:25',
  start: 'waterfront.office.desk',
  trigger: { at: 'waterfront.office.vhf', radius: 2.4, prompt: 'Answer the radio' },
  reward: { credits: 150, cores: 1 },
  ensure: { weapons: ['sidearm'] },
  setup: hour,

  optional: [
    { id: 'petrel', text: 'Go aboard the Petrel', done: { near: 'waterfront.boat.wheel', radius: 1.6, height: 1.5 }, marker: null, reward: { credits: 30 } },
  ],

  steps: [
    {
      // 1. A voice on VHF 14, then a walk out over the water.
      id: 'pier',
      text: 'Walk out along Works Pier',
      done: { near: 'waterfront.pier.mid', radius: 4 },
      markerLabel: 'Works Pier',
      radio: [
        ['KITTIWAKE', 'Any station... this is Kittiwake... six boats off the breakwater... is anybody there?'],
        ['NELL', 'That is the fleet! We can just hear them. They cannot hear us at all.'],
        ['NELL', 'The radio dish on the pier head got knocked off its bearing. That is your problem, right at the end.', { at: 11 }],
      ],
      hint: 'Works Pier starts on the quay, south of the net store. Follow it out over the water.',
      hintAfter: 60,
    },
    {
      // 2. Machines roosting round the light.
      id: 'roost',
      text: 'Clear the pier head',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      spawn: 'side.lights.pier',
      done: { cleared: 'side.lights.pier' },
      radio: [
        ['JUNO', 'Something is roosting on the end of that pier. One Hound, two Wasps.', { priority: 2 }],
        ['JUNO', 'It is narrow out there. Let the Hound come to you, then step aside.', { at: 7 }],
      ],
      hint: 'They are at the seaward end of the pier, around the light tower.',
      hintAfter: 45,
      at: 'waterfront.pier.mid',
      enter: drawIn,
      skip(ctx) { ctx.despawn('side.lights.pier'); },
    },
    {
      // 3. The dish: a missing angle in each diagram.
      id: 'dish',
      text: 'Aim the harbour dish',
      checkpoint: true,
      music: 'explore',
      done: { terminal: 'side.dish' },
      marker: { anchor: 'waterfront.pier.dish', offset: [0, 1.1, 1.1] },
      markerLabel: 'Dish control',
      radio: [
        ['NELL', 'Dish control is at the foot of the light. Every bearing is a missing angle.'],
        ['VENN', 'A straight line is one hundred and eighty degrees. So are the three corners of any triangle.', { at: 7 }],
      ],
      hint: 'The console stands beside the light tower on the pier head. Work out the angle marked with a question mark.',
      hintAfter: 80,
      at: 'waterfront.pier.head',
      skip(ctx) { ctx.flag('terminal.side.dish', true); },
    },
    {
      // 4. The handset on the tower. The one thing Relay says out loud.
      id: 'call',
      text: 'Call the fleet home',
      checkpoint: true,
      interact: { id: 'lights.call', at: { anchor: 'waterfront.pier.vhf', offset: [0, 1.25, 0.84] }, prompt: 'Call the fleet', hold: 1, radius: 2.6, los: false },
      markerLabel: 'Harbour radio',
      radio: [['NELL', 'Dish is on, and so is the light. Handset is in the yellow box on the tower. Channel fourteen.']],
      sets: { 'story.lights.called': true },
      hint: 'The harbour radio is in the yellow box on the light tower, on the side that faces the town.',
      hintAfter: 45,
      at: 'waterfront.pier.head',
    },
    {
      // 5. Nothing to do but look at it.
      id: 'home',
      text: 'Watch the boats come in',
      music: 'victory',
      done: { timer: 21 },
      marker: false,
      radio: [
        ['RELAY', 'Kittiwake, this is Works Pier. We have you. Steer for the light and come home.'],
        ['KITTIWAKE', 'Works Pier, Kittiwake. We see it. Oh, we see it. Six boats, coming in slow.', { at: 7 }],
        ['NELL', 'One, two, three, four, five, six. I am going to stand here and count them again.', { at: 14 }],
      ],
      at: 'waterfront.pier.vhf',
      pause: 1.2,
    },
  ],

  onComplete(ctx) {
    ctx.radioSeq([
      ['KITTIWAKE', 'Whoever you are out there, there is hot chowder on this boat with your name on it.'],
      ['JUNO', 'I had that on speaker. The whole desk just cheered. Nice work, Relay.'],
    ]);
  },
};

export default [highTide, fairShares, lightsHome];
