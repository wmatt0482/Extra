// Mission 4: "Gridlock" (sector `substation`, night 23:00). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
//
// The combat peak. Get into the switchyard, bring three transformer bays back in any order, hold the yard after
// each one, then throw the master breaker and watch the district light up.
//
// The waves escalate by how many bays are back, whichever ones they are: drones and hounds, then Custodians with
// two sentry turrets, then an Aegis from the street and an Aegis from the north, each with an escort.
//
// Places (src/world/sectors/substation.js): m4.start outside the main gate, m4.sidegate on Coil Alley, m4.landing
// (the gantry from the parking garage), m4.bay1..3, m4.supply.a / .b (resupply cases), m4.turret.n / .s (sentry
// plates), m4.spawn.* (where machines come in), m4.hut, m4.master. Enemy group m4.yard is the opening patrol.
// The gantry is only advertised when the garage sector is really built, so the mission never depends on it.
// Flags this mission writes: story.m4.hold (a wave is running: the sector keeps bays and breaker locked), the
// district's power zones, story.helix_open (Helix Control's shutters answer; Mission 5 needs it).

const BAYS = ['m4.bay1', 'm4.bay2', 'm4.bay3'];
const DISTRICT = ['substation', 'streets', 'garage', 'warehouse', 'waterfront'];
const HACK_SECONDS = 25;

const solved = (ctx) => ctx.count(BAYS.map((id) => 'terminal.' + id));
const hold = (ctx, on) => ctx.flag('story.m4.hold', on);

/** Dev jumps (&cp=): a bay comes back the way its terminal would have done it. */
function restoreBay(ctx, n) {
  ctx.flag('terminal.m4.bay' + n, true); ctx.setPower('substation.bay' + n, true);
  if (solved(ctx) === 3) ctx.setPower('substation.bus', true);
}
/** Everything the master breaker feeds. Also the safety net when the player skips the camera move. */
function lightDistrict(ctx) { for (const z of DISTRICT) ctx.setPower(z, true); ctx.flag('story.helix_open', true); }

/** The k-th best place for a machine to appear: far from the player and out of sight. */
function hidden(ctx, k) {
  const G = ctx.G, p = ctx.playerPos().clone(), eye = p.clone(); eye.y += 1.6;
  const spots = ['nw', 'n', 'ne', 'e', 'se', 'sw'].map((n) => ctx.pos('m4.spawn.' + n)).filter(Boolean).map((v) => {
    const head = v.clone(); head.y += 1.2;
    const d = v.distanceTo(p), seen = !!G.physics?.lineOfSight?.(eye, head);
    return { v, s: (d < 13 ? -60 : 0) + (seen ? -30 : 0) - Math.abs(d - 26) };
  }).sort((a, b) => b.s - a.s);
  return spots.length ? spots[k % spots.length].v : p;
}
const yard = (type, k) => ({ type, at: (ctx) => hidden(ctx, k), alert: true });   // steps out from behind the plant
const from = (type, x, y, z) => ({ type, at: [x, y, z], alert: true });           // comes in over the wall or through a gate

/** Shared by the three waves: bays locked, side gate open for the hounds, and nobody has to hunt for a straggler. */
function holdYard(ctx) {
  hold(ctx, true);
  ctx.openDoor('sub.sidegate');
  ctx.every(9, () => ctx.G.bus.emit('noise', { pos: ctx.playerPos(), radius: 80, kind: 'impact', source: 'mission' }));
}
function openMainGate(ctx) { ctx.openDoor('sub.maingate'); }
function yardClear(ctx) { hold(ctx, false); ctx.music('explore'); }

/**
 * Turning a sentry: stand next to it, press interact, solve one LINK problem and it fights for you. Its power cell
 * burns out when the time is up (or when nothing else is left to fight), so a turned sentry never comes back.
 */
function sentryLinks(ctx) {
  const G = ctx.G, live = (n) => G.enemies?.list?.find((e) => e.type === 'turret' && e.alive && !e.bornFriendly && Math.abs(e.pos.z - n) < 2) || null;
  const burn = (e) => { if (e.alive) G.enemies.damage(e, 1e5, { weapon: 'link' }); };
  for (const [name, z] of [['n', -19], ['s', 25]]) {
    ctx.interact({ id: 'm4.sentry.' + name, prompt: 'Turn the sentry with your LINK', radius: 3, size: 0.8, priority: 2, once: false, los: false,
      at: () => { const e = live(z); return e && !e.friendly ? [e.pos.x, e.pos.y + 0.95, e.pos.z] : null; },
      onUse: () => {
        const e = live(z); if (!e || e.friendly) return false;
        return G.wrist?.open?.({ type: 'custom', id: 'm4.sentry.' + name, title: 'SENTRY LINK', sub: 'SOLVE TO TURN THE SENTRY', count: 1,
          onSolved: () => { if (G.enemies.hack(e, HACK_SECONDS + 5)) { ctx.toast('Sentry turned: it fights for you', 'good'); ctx.after(HACK_SECONDS, () => burn(e)); } } });
      } });
  }
  ctx.every(0.5, () => {
    const turned = (G.enemies?.list || []).filter((e) => e.alive && e.friendly && !e.bornFriendly);
    if (turned.length && G.enemies.alive() === turned.length) for (const e of turned) if (e.hackT < HACK_SECONDS + 2) burn(e);
  });
}

/** Markers and the counter for "bring the next bay online". */
function bayMarkers(ctx) {
  hold(ctx, false);
  ctx.counter(solved(ctx), 3, 'Bays online');
  BAYS.forEach((id, i) => { if (!ctx.flag('terminal.' + id)) ctx.addMarker(id, { label: 'Bay ' + (i + 1) }); });
}
const BAY_LINE = {
  'm4.bay1': ['VENN', 'Bay One is holding. Listen to that hum. That is what I went to school for.'],
  'm4.bay2': ['VENN', 'Bay Two has its feeders back. Every fraction of it accounted for.'],
  'm4.bay3': ['VENN', 'Bay Three is cooling properly. That unit is older than I am. Be nice to it.'],
};
function bayDone(ctx) {
  const n = solved(ctx), id = ctx.vars.lastBay;
  ctx.toast(`${id ? 'Bay ' + id.slice(-1) : 'Bay'} online: ${n} of 3`, 'good');
  if (BAY_LINE[id]) ctx.radio(...BAY_LINE[id]);
}
const watchBays = (ctx) => ctx.on('terminal:solved', (p) => { if (BAYS.includes(p?.id)) ctx.vars.lastBay = p.id; });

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
  ensure: { weapons: ['sidearm'] },

  /** The release box inside may have been used in free roam: WARDEN has sealed the gate again by tonight. */
  onStart(ctx) { hold(ctx, false); ctx.G.world?.door?.('sub.maingate')?.lock?.(); },

  optional: [
    { id: 'sentry', text: 'Turn a sentry turret against the Custodians', done: { event: 'enemy:hacked', where: (p) => p.type === 'turret' && p.seconds > 0 },
      from: 'wave_2', until: 'wave_2', marker: null, reward: { credits: 100 } },
    { id: 'logs', text: 'Find both substation logs', done: { flag: ['log.sub.log.shift', 'log.sub.log.lineman'] }, marker: null, reward: { credits: 40 } },
    { id: 'caps', text: 'Open the cache behind the capacitor banks', done: { flag: 'cache.sub.cache.caps' }, marker: null, reward: { credits: 40 } },
  ],

  steps: [
    {
      // 1. Two ways in: the side gate on Coil Alley, or the cable gantry from the garage roof. The main gate opens from inside.
      id: 'approach',
      text: 'Find a way into the substation',
      spawn: 'm4.yard',
      radio: [
        ['JUNO', 'Breakwater Substation, Relay. One hour to midnight and the whole district hangs off this yard.'],
        ['VENN', 'WARDEN tripped all three transformer bays. Bring them back, then throw the master breaker.'],
        ['JUNO', 'The main gate is sealed. There is a service gate round the corner, on Coil Alley.', { at: 12 }],
      ],
      marker: false,
      done: { zone: 'substation' },
      hint: 'Go west along Harbor, turn right into Coil Alley and look for Service Gate 2 on your right.',
      hintAfter: 60,
      at: 'm4.start',
      enter(ctx) {
        ctx.addMarker('m4.sidegate', { label: 'Side gate' });
        if (ctx.G.world?.hasSector?.('garage')) {
          ctx.addMarker('m4.landing', { label: 'Roof gantry' });
          ctx.radio('JUNO', 'Or go high: a cable gantry crosses from the roof of Kessler Parking.');
        }
      },
    },
    {
      // 2. The patrol that holds the dark yard: a Custodian on the spine and two drones. Quiet or loud, both work.
      id: 'patrol',
      text: 'Clear the yard patrol',
      checkpoint: true,
      radio: [
        ['JUNO', 'You are in. One Custodian on the road and two drones above the bays.'],
        ['VENN', 'Mind the trenches. They are open at both ends, and deep enough to crawl the length of the yard.', { at: 8 }],
      ],
      done: { cleared: 'm4.yard' },
      hint: 'The Custodian walks the road under the gantry. The drones circle between the bays.',
      hintAfter: 60,
      at: 'sub.p.w',
      skip(ctx) { ctx.despawn('m4.yard'); },
      enter(ctx) { if (ctx.alive('m4.yard') === 0 && !ctx.cleared('m4.yard')) ctx.spawn('m4.yard'); },
    },
    {
      // 3. First bay, any of the three.
      id: 'bay_a',
      text: 'Bring a transformer bay online',
      checkpoint: true,
      clock: '23:04',
      radio: [
        ['VENN', 'Three bays, any order. One needs percentages, one fractions, one ratios. Each has a cabinet by the road.'],
        ['WARDEN', 'GOOD EVENING. THIS SUBSTATION IS CLOSED FOR YOUR COMFORT. PLEASE LEAVE BY ANY EXIT.'],
        ['JUNO', 'It will notice when a bay comes back. Pick your cover before you press anything.'],
      ],
      marker: false,
      done: (ctx) => solved(ctx) >= 1,
      hint: 'The bay cabinets face the road, each with an amber lamp. Any one will do.',
      hintAfter: 80,
      at: 'sub.p.c',
      enter(ctx) { bayMarkers(ctx); watchBays(ctx); },
      skip(ctx) { restoreBay(ctx, 1); },
      onDone: bayDone,
    },
    {
      // 4. Wave one: drones over the walls, hounds through the service gate.
      id: 'wave_1',
      text: 'Hold the yard',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1, cores: 1 },
      radio: [
        ['WARDEN', 'UNSCHEDULED CURRENT DETECTED. A RESPONSE TEAM IS ON ITS WAY TO HELP YOU STOP.', { priority: 2 }],
        ['JUNO', 'Drones over the north wall. Hounds behind them. Cores are for spending: {abilityOvercharge} doubles your damage.', { priority: 2 }],
      ],
      waves: {
        waves: [
          [from('drone', 74, 8, -36), from('drone', 98, 8, -36), from('drone', 118, 8, -4)],
          [from('hound', 53.6, 0, -15), from('hound', 53.2, 0, -5), from('drone', 52, 8, 4), from('drone', 70, 8, 38)],
        ],
        startDelay: 4, pause: 4, label: 'Group',
        radio: { 2: ['JUNO', 'Hounds at the service gate, on your west side. Let them jump, then step aside.', { priority: 2 }] },
      },
      hint: 'Keep a transformer or a firewall at your back. Drones drop fast when you hit the rotors.',
      hintAfter: 60,
      at: 'm4.bay1',
      enter: holdYard,
      onDone: yardClear,
    },
    {
      // 5. Second bay. The first resupply case is open by the south hatch.
      id: 'bay_b',
      text: 'Bring a second bay online',
      checkpoint: true,
      clock: '23:11',
      pickups: [{ kind: 'cell', at: { anchor: 'm4.supply.a', offset: [0, 0, -0.5] }, amount: 40 }, { kind: 'medkit', at: { anchor: 'm4.supply.a', offset: [0, 0, 0.5] } },
        { kind: 'core', at: { anchor: 'm4.supply.a', offset: [-0.7, 0, 0] } }],
      radio: [
        ['JUNO', 'Yard is quiet. I unlocked a resupply case by the south hatch: cells, a medkit and a core.'],
        ['VENN', 'One bay carries a third of the load. I would like all three thirds, please.', { at: 9 }],
      ],
      marker: false,
      done: (ctx) => solved(ctx) >= 2,
      hint: 'Two amber cabinets are left. The resupply case is on the west side of the road, near the hut.',
      hintAfter: 80,
      at: 'm4.supply.a',
      enter(ctx) { bayMarkers(ctx); watchBays(ctx); ctx.addMarker('m4.supply.a', { label: 'Resupply', kind: 'info' }); },
      skip(ctx) { restoreBay(ctx, 2); },
      onDone: bayDone,
    },
    {
      // 6. Wave two: sentries rise on both plates and Custodians walk in through the main gate.
      id: 'wave_2',
      text: 'Hold the yard against the Custodians',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1, cores: 1 },
      radio: [
        ['WARDEN', 'CUSTODIANS ARE ENTERING BY THE MAIN GATE. PLEASE REMAIN WHERE YOU ARE.', { priority: 2 }],
        ['VENN', 'Sentries, on both plates in the road. Get behind one and your LINK can turn it.', { priority: 2 }],
        ['JUNO', 'Troopers use cover, so use yours. {abilityShield} spends a core for sixty points of shield.', { at: 13 }],
      ],
      waves: {
        waves: [
          [{ type: 'turret', at: 'm4.turret.n' }, from('trooper', 82, 0, 37), from('trooper', 86, 0, 38), yard('trooper', 0)],
          [{ type: 'turret', at: 'm4.turret.s' }, from('trooper', 84, 0, 37), yard('trooper', 0), from('drone', 118, 8, -14), from('drone', 50, 8, 18)],
        ],
        startDelay: 4, pause: 5, label: 'Group',
        radio: { 2: ['JUNO', 'Second squad, and a sentry on the south plate. They really want that bay back.', { priority: 2 }] },
      },
      hint: 'A sentry only watches what is in front of it. Use the trench to come up behind.',
      hintAfter: 50,
      at: 'm4.bay2',
      enter(ctx) { holdYard(ctx); openMainGate(ctx); sentryLinks(ctx); },
      onDone: yardClear,
    },
    {
      // 7. Last bay. The second case is by the hut door.
      id: 'bay_c',
      text: 'Bring the last bay online',
      checkpoint: true,
      clock: '23:19',
      pickups: [{ kind: 'cell', at: { anchor: 'm4.supply.b', offset: [0, 0, -0.5] }, amount: 60 }, { kind: 'medkit', at: { anchor: 'm4.supply.b', offset: [0, 0, 0.5] } },
        { kind: 'core', at: { anchor: 'm4.supply.b', offset: [0.6, 0, -0.3] } }, { kind: 'core', at: { anchor: 'm4.supply.b', offset: [0.6, 0, 0.3] } }],
      radio: [
        ['JUNO', 'Two bays up. Second case is open, by the control hut. Take everything in it.'],
        ['VENN', 'WARDEN will send its heaviest units for the last one. Fill your cores first: {wrist}.', { at: 8 }],
        ['WARDEN', 'YOUR ENTHUSIASM HAS BEEN NOTED AND REPORTED.', { at: 17 }],
      ],
      marker: false,
      done: (ctx) => solved(ctx) >= 3,
      hint: 'One amber cabinet is left. Solve a few problems on your LINK first and go in with full cores.',
      hintAfter: 80,
      at: 'm4.supply.b',
      enter(ctx) { bayMarkers(ctx); watchBays(ctx); ctx.addMarker('m4.supply.b', { label: 'Resupply', kind: 'info' }); },
      skip(ctx) { restoreBay(ctx, 3); },
      onDone: bayDone,
    },
    {
      // 8. Wave three: an Aegis from the street with hounds, then an Aegis from the north with Custodians.
      id: 'wave_3',
      text: 'Shut down both Aegis units',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 2, cores: 2 },
      radio: [
        ['WARDEN', 'THREE BAYS ARE THREE TOO MANY. HEAVY UNITS WILL NOW ASSIST YOU TO THE EXIT.', { priority: 2 }],
        ['JUNO', 'Aegis at the main gate, with hounds. Face it and press {wrist}: solve it and the shield drops.', { priority: 2 }],
        ['VENN', 'Surrounded? {abilityNova} knocks out every shield within nine metres. {abilityFocus} buys you time to aim.', { at: 14 }],
      ],
      waves: {
        waves: [
          [from('aegis', 84, 0, 37), from('hound', 53.6, 0, -14), from('hound', 53.2, 0, -5)],
          [{ type: 'aegis', at: 'm4.spawn.n', alert: true }, yard('trooper', 0), yard('trooper', 1), from('drone', 118, 8, 6)],
        ],
        startDelay: 4, pause: 6, label: 'Unit',
        radio: { 2: ['JUNO', 'Second Aegis, from the north end, with Custodians. Last one, Relay. Everything you have.', { priority: 2 }] },
      },
      hint: 'Shield up: press {wrist} and solve. Shield down: aim for the bright core in its chest.',
      hintAfter: 45,
      at: 'm4.bay3',
      enter(ctx) { holdYard(ctx); openMainGate(ctx); },
      onDone(ctx) { yardClear(ctx); ctx.toast('Yard secured', 'good'); },
    },
    {
      // 9. The control hut and the master breaker.
      id: 'master',
      text: 'Throw the master breaker',
      checkpoint: true,
      clock: '23:27',
      radio: [
        ['JUNO', 'That was both of them. Nothing else is moving out there. Nicely done, Relay.'],
        ['VENN', 'All three bays are on the bus. The master breaker is in the control hut, on the big board.'],
        ['VENN', 'It checks the switching order. Work out the pattern and it will let you close it.', { at: 12 }],
      ],
      marker: 'm4.master',
      markerLabel: 'Master breaker',
      done: { terminal: 'm4.master' },
      hint: 'The control hut is the block building in the south-east corner. The breaker is on the far wall.',
      hintAfter: 70,
      at: 'm4.hut',
      pause: 0.2,
      enter(ctx) { hold(ctx, false); },
    },
    {
      // 10. The district lights up, feeder by feeder, while the camera climbs out of the yard.
      id: 'lights',
      text: 'Watch the district come back',
      music: 'victory',
      clock: '23:30',
      done: { cinematic: true },
      sets: { 'story.helix_open': true },
      pause: 0.4,
      cinematic: {
        blend: 0.8,
        shots: [
          { pos: [105.6, 1.95, 20.9], look: [109.6, 1.9, 21.1], hold: 1.9 },                    // the board: yard feeder closes
          { pos: [80.5, 3.4, 29.6], look: [87, 5.4, -4], time: 0, hold: 0.1 },                   // the yard floods strike
          { pos: [82.5, 5.2, 27.4], look: [88, 5, -6], time: 3.2, hold: 0.2 },
          { pos: [97, 17, 22], look: [70, 1, 46], time: 0, hold: 0.1 },                          // over the wall: Harbor lights lamp by lamp
          { pos: [93, 21, 18], look: [30, 2, 46], time: 4.6, hold: 0.4 },
          { pos: [88, 25, 8], look: [-30, 4, 60], time: 4.4, hold: 1.4 },                        // garage, Pier 9, the waterfront
        ],
        onEnd: lightDistrict,
      },
      radio: [['VENN', 'Breaker closed. Here it comes. Watch the board.', { priority: 2 }]],
      enter(ctx) {
        if (ctx.restored) { lightDistrict(ctx); return; }
        ctx.after(0.9, () => ctx.setPower('substation', true));
        ctx.after(6.7, () => ctx.setPower('streets', true));
        ctx.after(11.2, () => ctx.setPower('garage', true));
        ctx.after(12.6, () => ctx.setPower('warehouse', true));
        ctx.after(14.0, () => ctx.setPower('waterfront', true));
      },
      skip: lightDistrict,
      onDone: lightDistrict,
    },
    {
      // 11. A quiet minute: step outside and see it with your own eyes.
      id: 'outside',
      text: 'Step outside and see the lights',
      checkpoint: true,
      music: 'explore',
      radio: [
        ['JUNO', 'Street lamps on Harbor. Lamps on Kessler. Relay, I can see the whole district from my desk.'],
        ['WARDEN', 'THIS IS AN UNAPPROVED AMOUNT OF LIGHT.'],
      ],
      marker: { anchor: 'm4.hut', offset: [-3, 0, 0] },
      markerLabel: 'Outside',
      done: { near: { anchor: 'm4.hut', offset: [-3, 0, 0] }, radius: 4 },
      hint: 'The hut door on the west side opens onto the yard road.',
      hintAfter: 45,
      at: 'm4.master',
      pause: 1.6,
      enter: lightDistrict,
    },
  ],

  onComplete(ctx) {
    ctx.radioSeq([
      ['VENN', 'WARDEN lost its hold on the feeders, so my override works again. Helix Control is opening its shutters.'],
      ['JUNO', 'Half an hour to midnight. If that restart fires, everything you just lit burns out for good.'],
      ['VENN', 'Then we go in and correct the numbers ourselves. Meet me at Helix Control, Relay.'],
    ], { priority: 2 });
  },
};
