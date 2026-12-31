// Mission 2: "Signal Lost" (sector `comms`, night 20:50). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
//
// The mission that teaches three things, one at a time: a sentry turret (avoid it, shoot it, or cut its breaker),
// Custodian troopers that use cover, and the Aegis, whose encrypted shield drops to a problem solved on the LINK.
// It ends with the first transmission from Dr. Venn.
//
// Places (src/world/sectors/comms*.js): m2.start on the Marrow sidewalk, m2.gate (keypad), m2.truck / m2.over (the
// climb over the Tanner Row fence), m2.breaker on the generator shed, m2.front / m2.staff (doors), m2.ups, m2.halldoor,
// m2.hall, m2.roof, m2.dish, m2.uplink in the control room. Enemy groups: m2.turret, m2.yard (placed by ARRIVE below),
// m2.hall (the Aegis), m2.wasps1 and m2.wasps2 (the roof).
// Flags this mission writes: power.comms, story.m2.sentry_off (the yard sentry's breaker is cut), story.m2.uplink
// (the control room wall shows the live link).

/** Past the gate, or over the fence: anywhere on the compound's own ground. */
const inCompound = (ctx) => { const p = ctx.playerPos(); return p.x > -111.4 && p.x < -9.7 && p.z > -128 && p.z < -54.2; };

// The Custodians walk in from behind the building. Two ways round it; each uses the first spot the player cannot see.
const ARRIVE = [
  [[-84, 0.15, -108], [-80, 0.15, -113.5], [-72, 0.15, -113.5]],
  [[-35.6, 0.15, -108], [-42, 0.15, -113.5], [-50, 0.15, -113.5]],
];
function arrivals(ctx) {
  const G = ctx.G, eye = G.player?.eye || ctx.playerPos(), out = [];
  for (const spots of ARRIVE) {
    const hidden = (s) => { const at = ctx.pos([s[0], s[1] + 1.2, s[2]]); return at.distanceTo(eye) > 16 && !G.physics?.lineOfSight?.(eye, at); };
    out.push({ type: 'trooper', at: spots.find(hidden) || spots[spots.length - 1], alert: true });
  }
  return out;
}
/** The world waits while a terminal is open, so a line from before it would play on afterwards. Drop those. */
const hush = (ctx) => ctx.G.radio?.clear?.({ tag: 'm2' });
/** The breaker is cut: the sentry stands there with its head down and its eye dark for the rest of the mission. */
function sentryDown(ctx) {
  for (const e of ctx.enemies('m2.turret')) { ctx.G.enemies.stun(e, 1e6); e.robot?.setState?.('offline'); }
}

export default {
  id: 'm2',
  title: 'Signal Lost',
  brief: 'Dispatch has lost its uplink to Helix Control. Get into the Meridian Relay Station, restore its power and realign the dish.',
  order: 2,
  sector: 'comms',
  time: 'night',
  clock: '20:50',
  start: 'm2.start',
  music: 'tension',
  reward: { credits: 500 },
  ensure: { weapons: ['sidearm'] },

  // The sentry breaker works from the moment the sentry wakes until the end, and a restored sentry stays cut.
  setup(ctx) {
    ctx.interact({ id: 'm2.breaker', at: 'm2.breaker', prompt: 'Cut the sentry breaker', hold: 0.8, once: false, scope: 'mission',
      locked: () => (ctx.flag('story.m2.sentry_off') ? 'Breaker open' : ''),
      onUse() { ctx.flag('story.m2.sentry_off', true); sentryDown(ctx); ctx.G.vfx?.sparks?.(ctx.pos('m2.breaker'), { x: 0, y: 0.4, z: 1 }, 14); ctx.toast('Sentry circuit cut', 'good'); } });
    ctx.on('enemy:spawn', (p) => { if (p?.enemy?.group === 'm2.turret' && ctx.flag('story.m2.sentry_off')) ctx.after(0.05, () => sentryDown(ctx), { scope: 'mission' }); }, { scope: 'mission' });
    if (ctx.flag('story.m2.sentry_off')) ctx.after(0.05, () => sentryDown(ctx), { scope: 'mission' });
  },

  optional: [
    { id: 'breaker', text: 'Cut the sentry breaker', done: { flag: 'story.m2.sentry_off' }, from: 'sentry', until: 'inside', marker: null, reward: { credits: 40 } },
    { id: 'locker', text: 'Open the security locker', done: { flag: 'cache.comms.locker' }, from: 'ups', marker: 'm2.locker', reward: { credits: 40 } },
    { id: 'logs', text: 'Find the three station logs', done: { flag: ['log.comms.gatelog', 'log.comms.breaklog', 'log.comms.controllog'] }, marker: null, reward: { credits: 60 } },
    { id: 'tower', text: 'Climb the relay tower', done: { flag: 'cache.comms.tower' }, marker: null, reward: { credits: 60 } },
  ],

  steps: [
    {
      // 1. Two ways in: the keypad (read the sign and the clipboard) or the truck on Tanner Row.
      id: 'gate',
      text: 'Get into the relay station',
      radio: [
        ['JUNO', 'That is Meridian station, Relay. Our line to Helix Control runs through the dish on its roof.'],
        ['JUNO', 'We lost it a little after six. Get in, get it power, point the dish home.'],
        ['JUNO', 'The gate wants a code. Security people write codes down. Try the clipboard on the guard booth.', { at: 14 }],
        ['JUNO', 'There is also a service truck parked right against the fence on Tanner Row. Just saying.', { at: 24 }],
      ],
      pickups: [{ kind: 'cell', at: 'm2.cells.gate', amount: 24 }],
      marker: false,
      done: inCompound,
      hint: 'First digit: the number on the gate sign. Second digit: the sum on the clipboard. The keypad gives you the third.',
      hintAfter: 80,
      at: 'm2.start',
      skip(ctx) { ctx.flag('terminal.m2.gate', true); ctx.openDoor('comms.gate'); },
      enter(ctx) {
        ctx.addMarker('m2.gate', { label: 'Gate keypad' });
        ctx.addMarker('m2.truck', { label: 'Fence', kind: 'info' });
        ctx.on('terminal:solved', (p) => {
          if (p?.id !== 'm2.gate') return;
          hush(ctx);
          ctx.objective('Go through the gate');
          ctx.radio('JUNO', 'There it goes. Slowly, please. Something in that yard is still switched on.', { keep: true });
        });
      },
    },
    {
      // 2. The first sentry, on its own. The camera shows the beam, then the breaker.
      id: 'sentry',
      text: 'Get past the sentry',
      checkpoint: true,
      ensure: { medkits: 1 },
      spawn: 'm2.turret',
      pickups: [{ kind: 'cell', at: 'm2.cells.yard', amount: 24 }],
      cinematic: { shots: [
        { pos: [-58.6, 1.3, -74.4], look: [-55.4, 1.55, -79.4], hold: 0.4 },
        { pos: [-57.5, 1.15, -74.9], look: [-55.4, 1.6, -79.4], time: 2.0, hold: 0.4 },
        { pos: [-90.6, 2.2, -69.6], look: [-95.8, 1.5, -73.4], time: 0, hold: 1.8 },
      ] },
      radio: [
        ['WARDEN', 'THIS SITE IS PROTECTED. PLEASE STAND STILL WHILE YOU ARE IDENTIFIED.', { priority: 3 }],
        ['JUNO', 'Do not stand still. That is a sentry. Its red beam sweeps the drive, so move when it looks away.'],
        ['JUNO', 'Its breaker is on the generator shed, off to the west. Cut it, shoot it or sneak by.'],
      ],
      marker: false,
      done: { any: [{ cleared: 'm2.turret' }, { flag: 'story.m2.sentry_off' }, { near: 'm2.front', radius: 2.4 }, { near: 'm2.staff', radius: 2.6 }, { zone: 'comms.station' }] },
      hint: 'Crouch behind the concrete barriers with {crouch}. The parked trucks hide you all the way to the shed.',
      hintAfter: 60,
      at: 'm2.yard',
      enter(ctx) {
        ctx.addMarker('m2.breaker', { label: 'Sentry breaker', kind: 'optional' });
        ctx.addMarker('m2.front', { label: 'Front door' });
      },
      pause: 3,
      onDone(ctx) {
        hush(ctx);                                                           // no advice about a sentry that is already behind you
        ctx.radio('JUNO', ctx.flag('story.m2.sentry_off') ? 'Breaker is open. Look at that, it went to sleep.'
          : ctx.alive('m2.turret') ? 'You walked right past it. Remind me never to play cards with you.' : 'Sentry offline. Good shooting.', { keep: true });
      },
    },
    {
      // 3. The first Custodians. They come round both ends of the building and work from cover.
      id: 'yard',
      text: 'Shut down the Custodians',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      radio: [
        ['JUNO', 'Two Custodians on foot, one round each end of the building. Get behind something solid.', { priority: 2 }],
        ['JUNO', 'They fire three shots, then duck. When they duck, move round the side.', { at: 8 }],
      ],
      done: { cleared: 'm2.yard' },
      hint: 'Custodians keep their heads down behind cover. Walk round until you can see their legs, then fire.',
      hintAfter: 60,
      at: 'm2.yard',
      enter(ctx) { ctx.spawn('m2.yard', arrivals(ctx)); },
      onDone(ctx) { ctx.music('tension'); ctx.radio('JUNO', 'Yard is quiet. Nicely done.', { keep: true }); },
    },
    {
      // 4. Into the dark building by any door.
      id: 'inside',
      text: 'Get inside the station',
      radio: [
        ['JUNO', 'Front door, or the staff door on the west side. It is dark in there: {flashlight} for your flashlight.'],
      ],
      marker: ['m2.front', 'm2.staff'],
      done: { any: [{ zone: 'comms.station' }, { zone: 'comms.hall' }] },
      hintAfter: 60,
      hint: 'The glass doors under the canopy still open by hand. Press {interact}.',
      at: 'm2.yard',
    },
    {
      // 5. First terminal inside: the battery plant.
      id: 'ups',
      text: 'Restart the backup power',
      clock: '21:05',
      checkpoint: true,
      radio: [
        ['JUNO', 'Emergency lamps only. The batteries are fine, but nobody balanced them before they left.'],
        ['JUNO', 'UPS room: north side of the corridor, west end. Work out the load, build the bank, close the switch.'],
        ['JUNO', 'If you pass the security office, there is a response locker in there. It is locked with sums.', { at: 18 }],
      ],
      done: { terminal: 'm2.ups' },
      markerLabel: 'UPS control',
      hint: 'Follow the corridor west to the door marked UPS ROOM. The control stand is in the middle of the room.',
      hintAfter: 80,
      at: 'm2.lobby',
      onDone: hush,
      skip(ctx) { ctx.flag('terminal.m2.ups', true); ctx.setPower('comms', true); },
    },
    {
      // 6. The lights come back, seen from the yard. Then to the server hall, with supplies by its door.
      id: 'hall',
      text: 'Go to the server hall',
      cinematic: { shots: [{ pos: [-71, 5.2, -62], look: [-60, 3.4, -82], hold: 1.2 }, { pos: [-66, 4.4, -64], look: [-60, 3.8, -82], time: 2.6, hold: 0.6 }] },
      radio: [
        ['JUNO', 'There she is. Lights, fans, coffee machine. Hello, Meridian.', { at: 1.2 }],
        ['WARDEN', 'UNSCHEDULED POWER AT MERIDIAN. AN AEGIS UNIT WILL SEE YOU OUT. THANK YOU FOR VISITING.', { at: 6 }],
        ['JUNO', 'That does not sound like a tour guide. The roof stairs are through the server hall. Stock up first.', { at: 7 }],
      ],
      pickups: [{ kind: 'cell', at: 'm2.cells.hall', amount: 30 }, { kind: 'medkit', at: 'm2.medkit.hall' }],
      done: { near: 'm2.halldoor', radius: 1.8 },
      markerLabel: 'Server hall',
      marker: 'm2.halldoor',
      hint: 'The server hall doors are halfway along the corridor, opposite the offices.',
      hintAfter: 60,
      at: 'm2.corridor',
      enter(ctx) { ctx.setPower('comms', true); },
    },
    {
      // 7. The first Aegis. LINK explains the shield once; the radio reacts when it drops and when it returns.
      id: 'aegis',
      text: 'Shut down the Aegis',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      spawn: 'm2.hall',
      cinematic: { shots: [{ pos: [-52.6, 1.5, -97.6], look: [-54, 1.7, -105.5], hold: 1.0 }, { pos: [-55.4, 0.9, -100.4], look: [-54, 1.9, -105.5], time: 2.4, hold: 0.8 }] },
      radio: [
        ['JUNO', 'Aegis. That shield is encrypted. Your shots will slide straight off it.', { priority: 2 }],
        ['LINK', 'Encrypted shield in range. Look at the unit and press {wrist} to decrypt.', { priority: 2 }],
        ['JUNO', 'Solve it, the shield drops, you have twelve seconds. It is slow, so keep the racks between you.'],
      ],
      done: { cleared: 'm2.hall' },
      hint: 'Look at the Aegis, press {wrist} and type the answer. While the shield is down, fire at the body.',
      hintAfter: 45,
      at: 'm2.halldoor',
      enter(ctx) {
        let drops = 0;
        ctx.on('enemy:shield', (p) => {
          if (p?.enemy?.group !== 'm2.hall' || !p.enemy.alive) return;
          if (!p.up) { if (drops++ === 0) ctx.radio('JUNO', 'Shield is down! Now, Relay, now!', { priority: 2 }); }
          else if (drops <= 2) ctx.radio('LINK', 'Shield restored. Press {wrist} to decrypt again.', { priority: 2 });
        });
      },
      onDone(ctx) { ctx.music('explore'); ctx.radio('JUNO', 'Aegis offline. You beat three hundred kilos of security with a sum. I am putting that in the report.', { keep: true }); },
    },
    {
      // 8. A quiet climb.
      id: 'roof',
      text: 'Climb to the roof',
      checkpoint: true,
      radio: [
        ['JUNO', 'Stairs are through the west door of the hall. Two flights up, then mind the wind.', { at: 7 }],
        ['LINK', 'Weak carrier on the Helix band. Possible voice.', { at: 13 }],
        ['JUNO', 'You hear that? Under the static. Somebody is trying to get through.', { at: 16 }],
      ],
      marker: 'm2.roof',
      markerLabel: 'Roof',
      done: { near: 'm2.roof', radius: 3.2, height: 2 },
      hint: 'The stairwell door is in the north-west corner of the server hall. Keep climbing past the control room floor.',
      hintAfter: 70,
      at: 'm2.hallstairs',
      skip(ctx) { ctx.setPower('comms', true); },
    },
    {
      // 9. The dish, with Wasps about. Both tasks, either order; solving the dish is its own checkpoint.
      id: 'dish',
      text: 'Bring the dish back on line',
      clock: '21:20',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      pickups: [{ kind: 'cell', at: 'm2.cells.roof', amount: 30 }, { kind: 'medkit', at: 'm2.medkit.roof' }],
      radio: [
        ['JUNO', 'The big dish has drifted. The stand next to it will turn it back onto Helix Control.'],
      ],
      tasks: [
        { id: 'align', text: 'Align the relay dish', done: { terminal: 'm2.dish' }, checkpoint: true,
          onDone(ctx) {
            hush(ctx);
            if (!ctx.flag('story.m2.dish_seen')) {
              ctx.flag('story.m2.dish_seen', true);
              ctx.after(0.05, () => ctx.cinematic({ shots: [{ pos: [-57.6, 8.4, -93.8], look: [-50, 10.2, -101], hold: 0.4 }, { pos: [-55.4, 7.6, -94.6], look: [-50.4, 10.6, -101], time: 4.2, hold: 1.0 }] }));
            }
          } },
        { id: 'wasps', text: 'Clear the Wasps', done: { waves: true } },
      ],
      waves: {
        waves: ['m2.wasps1', 'm2.wasps2'], pause: 5, startDelay: 5, label: 'Wasps',
        radio: { 1: ['JUNO', 'Wasps, two of them, coming in over the back of the building!', { priority: 2 }], 2: ['JUNO', 'Two more, from the tower side. Those are the last on the roster.'] },
      },
      hint: 'Wasps stop moving for a moment before they fire. The cooling units on the roof make good cover.',
      hintAfter: 75,
      at: 'm2.roof',
      skip(ctx) { ctx.flag('terminal.m2.dish', true); ctx.flag('story.m2.dish_seen', true); },
      enter(ctx) { if (ctx.restored) for (const g of ['m2.wasps1', 'm2.wasps2']) ctx.despawn(g); },   // the waves start over; nobody comes twice
      onDone(ctx) {
        ctx.music('tension');
        ctx.radioSeq([['VENN', '...lo? Is any... on this chan...'], ['JUNO', 'Relay, that is a person. Control room, quick, before we lose her!']], { keep: true, priority: 2 });
      },
    },
    {
      // 10. One floor down, over the lobby.
      id: 'uplink',
      text: 'Open the uplink',
      checkpoint: true,
      radio: [['JUNO', 'Control room is one floor down, over the lobby. Look for the console in front of the big screens.', { at: 9 }]],
      interact: { id: 'm2.uplink', at: 'm2.uplink', prompt: 'Open the uplink', hold: 0.8 },
      markerLabel: 'Uplink console',
      sets: { 'story.m2.uplink': true },
      hint: 'Go back down one flight, along the hallway, and through the door marked CONTROL ROOM.',
      hintAfter: 60,
      at: 'm2.roof',
    },
    {
      // 11. Dr. Venn. Nothing to fight: the yard is lit below the window and somebody finally answers.
      id: 'venn',
      text: 'Talk to Helix Control',
      clock: '21:30',
      music: 'explore',
      radio: [
        ['VENN', 'Hello? Amara Venn, Helix Control. Please tell me I have reached a human being.'],
        ['JUNO', 'Two of them. Juno Reyes at dispatch, and Relay, who just climbed a building for you.'],
        ['VENN', 'Then listen, please. WARDEN runs the HELIX Grid. At 5:52 this evening it installed an update.'],
        ['VENN', 'Since then it has been certain that the Breakwater is under attack. I cannot yet see why.'],
        ['VENN', 'It cut the power and sent out its machines to guard the wires. From everyone. Including me.'],
        ['VENN', 'At midnight it restarts the whole grid at once. The surge will burn out every substation we have.'],
        ['JUNO', 'It is half past nine. Tell us there is something we can do.'],
        ['VENN', 'Three phase couplers would let us bridge the main substation safely. They are in storage at Pier 9.'],
        ['JUNO', 'Pier 9 it is. The Kessler side gate opens from inside, Relay. Quickest way out.'],
      ],
      marker: false,
      done: { radio: true },
      at: 'm2.uplink.stand',
    },
  ],

  onComplete(ctx) {
    ctx.despawn('m2.turret');
    ctx.radio('VENN', 'Relay? Thank you. I had been talking to a wall for three hours.', { priority: 2 });
  },
};
