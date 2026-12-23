// Mission 3: "The Supply Run" (sector `warehouse`, night 22:00). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
//
// The stealth-or-assault mission. Three ways into Pier 9 (the yard gate, the roof by the container stacks, the
// keypad door on Kessler), four dock workers to get out of Warehouse A, three phase couplers to bring out of the
// cage in Warehouse B, an ambush when the last one is lifted, and a walk home to Tess.
//
// Places (src/world/sectors/warehouse*.js): m3.start on the Harbor sidewalk, m3.gate / m3.roof / m3.side (the
// three routes), m3.crew and m3.supplies in the crew room on A's mezzanine, m3.b.door, m3.cage, m3.coupler.1..3,
// m3.b.cells and m3.b.medkit in Warehouse B. Enemy groups: m3.gate (a turret and two troopers), m3.yard1 and
// m3.yard2 (hounds and drones), m3.ambush (an Aegis and two troopers behind the service dock shutter).
// Flags this mission writes: civ.warehouse.hale / priya / otto / beck (the crew is out), story.warehouse.bkey
// (Warehouse B's doors answer), story.warehouse.side (the Kessler door answers; the keypad sets it too).
// The hand-off is the anchor `safehouse` in Old Town. When that sector is not loaded it falls back to
// `m3.handoff`, a marker by the Pier 9 gate, so the mission can always be finished.

const CREW = ['civ.warehouse.hale', 'civ.warehouse.priya', 'civ.warehouse.otto', 'civ.warehouse.beck'];
const COUPLER = { name: 'Phase coupler', desc: 'Grey case, orange stripe. Dr. Venn needs three to bridge the substation.', kind: 'quest', max: 3 };
const A_IN = [-45.7, 50.3, -10.3, 83.7], B_IN = [-110.7, 50.3, -78.3, 81.7];      // inside faces of the two warehouses
const inside = (r, y1) => (ctx) => { const p = ctx.playerPos(); return !!p && p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3] && p.y < y1; };
const YARD = ['m3.yard1', 'm3.yard2'], CALM = new Set(['idle', 'patrol', 'suspicious', 'investigate', 'return']);
/** Let the calm machines of some groups hear where the player is. Sound carries through walls for just over half its radius. */
function rouse(ctx, groups) {
  const at = ctx.playerPos(); let far = 0;
  for (const e of ctx.G.enemies.list) if (e.alive && !e.friendly && groups.includes(e.group) && CALM.has(e.state)) far = Math.max(far, e.pos.distanceTo(at));
  if (far) ctx.G.bus.emit('noise', { pos: at, radius: (far + 2) / 0.5, kind: 'impact', source: 'mission' });
}
// ctx.anchor() never returns null (a missing anchor resolves to the player), so ask the world itself.
const handoff = (ctx) => (ctx.G.world?.anchors?.safehouse ? 'safehouse' : 'm3.handoff');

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
  ensure: { weapons: ['sidearm'] },

  // The couplers exist for the whole mission (stable ids: a restore does not duplicate them, a collected one stays gone).
  setup(ctx) {
    for (const n of [1, 2, 3]) ctx.pickup({ id: 'coupler_' + n, kind: 'item', item: 'coupler', at: 'm3.coupler.' + n, label: 'Phase coupler', def: COUPLER });
  },

  optional: [
    { id: 'quiet', text: 'Get inside before the yard machines spot you', done: { all: [(ctx) => ctx.stepIndex < 2, { any: [{ trigger: 'm3.inside' }, inside(A_IN, 8)] }] },
      // settled by step 2 either way. No `until`: a resume past that step would turn a finished objective into a missed one.
      fail: { any: [{ event: 'combat:state', where: { state: 'combat' } }, (ctx) => ctx.stepIndex > 1] }, from: 'approach', marker: null, reward: { credits: 80 } },
    { id: 'logs', text: 'Find both Pier 9 logs', done: { flag: ['log.warehouse.gate', 'log.warehouse.shift'] }, marker: null, reward: { credits: 40 } },
    { id: 'roofcache', text: 'Open the cache on the roof of Warehouse A', done: { flag: 'cache.warehouse.roof' }, marker: null, reward: { credits: 40 } },
  ],

  steps: [
    {
      // 1. Get in by any route. The gate guard stays for the whole mission: whoever sneaks past it meets it again in the yard fight.
      id: 'approach',
      text: 'Find a way into Warehouse A',
      spawn: 'm3.gate',
      radio: [
        ['JUNO', 'Pier 9, Relay. The couplers are in Warehouse B. Four dock workers are stuck in Warehouse A.'],
        ['JUNO', 'Three ways in: the yard gate, the roof by the container stacks, or the side door on Kessler.'],
        ['VENN', 'The gate has a sentry turret. It only watches what is in front of it. I approved that bracket.', { at: 11 }],
        ['JUNO', 'Energy cells are thin on the ground tonight. Pick your shots, or skip the shooting.', { at: 19 }],
      ],
      marker: false,
      done: { any: [{ trigger: 'm3.inside' }, inside(A_IN, 8)] },
      hint: 'The side door on Kessler has a keypad. The container stack behind Warehouse A climbs to the roof.',
      hintAfter: 80,
      at: 'm3.start',
      enter(ctx) {
        ctx.addMarker('m3.gate', { label: 'Yard gate' });
        ctx.addMarker('m3.roof', { label: 'Roof climb' });
        ctx.addMarker('m3.side', { label: 'Side door' });
        ctx.on('terminal:solved', (p) => { if (p?.id === 'm3.side') ctx.radio('JUNO', 'Keypad accepted. Quietly now: the office is through that door.'); });
      },
    },
    {
      // 2. Inside. Checkpoint, then up to the crew room on the mezzanine.
      id: 'crew',
      text: 'Find the dock workers upstairs',
      checkpoint: true,
      radio: [
        ['JUNO', 'You are in. The crew is in the room over the office, the one with the lantern in the window.'],
        ['JUNO', 'Stairs are at the east end of the hall.', { at: 7 }],
      ],
      marker: 'm3.crew',
      markerLabel: 'Crew room',
      done: { near: 'm3.crew', radius: 3.2, height: 2 },
      hint: 'The steel stairs beside the office climb to the mezzanine. The crew room door is at the top.',
      hintAfter: 70,
      at: 'm3.floor',
    },
    {
      // 3. The first terminal: share the emergency stores between the four of them.
      id: 'supplies',
      text: 'Share out the emergency stores',
      checkpoint: true,
      radio: [
        ['FOREMAN HALE', 'Grid Response? About time. Hale, night foreman. Four of us, shut in here since six.'],
        ['PRIYA', 'We opened the emergency stores. Nobody can agree on who gets what.'],
        ['FOREMAN HALE', 'Split it fair at the stores panel, Relay. Nobody runs on an empty stomach.'],
      ],
      done: { terminal: 'm3.supplies' },
      markerLabel: 'Emergency stores',
      hint: 'The stores panel is on the east wall of the crew room. Every worker gets the same share.',
      hintAfter: 90,
      at: 'm3.crew',
      skip(ctx) { ctx.flag('terminal.m3.supplies', true); },
    },
    {
      // 4. The yard: two small waves, and whatever is left of the gate guard. Then the crew runs.
      id: 'yard',
      text: 'Clear the yard so the crew can run',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      radio: [
        ['FOREMAN HALE', 'Fair shares. Good. Now the yard: hounds come through every few minutes.'],
        ['JUNO', 'Two groups on my screen, Relay. Hounds on the ground, drones above. Clear them and the crew can go.', { priority: 2 }],
      ],
      waves: {
        waves: ['m3.yard1', 'm3.yard2'], pause: 5, startDelay: 3, label: 'Group',
        radio: { 2: ['JUNO', 'Second group, from the west stacks. Watch the drones up high.'] },
        onWave(n, ctx) { rouse(ctx, YARD); },               // they come looking: nobody has to hunt for a hound behind a container
        onDone(ctx) { if (ctx.alive('m3.gate') > 0) ctx.radio('JUNO', 'The gate guard is still running. The crew cannot get past that turret.', { priority: 2 }); },
      },
      // both waves, and nothing left of the gate guard (a function: `cleared` would never pass for a group that was not spawned)
      done: { all: [{ waves: true }, (ctx) => ctx.alive('m3.gate') === 0] },
      enter(ctx) { ctx.every(9, () => rouse(ctx, YARD)); }, // and a machine that lost the trail picks it up again
      hint: 'The containers and the trailers are good cover. Hounds charge in a straight line: step aside.',
      hintAfter: 100,
      at: 'm3.crew',
      sets: { ...Object.fromEntries(CREW.map((k) => [k, true])), 'story.warehouse.bkey': true, 'story.warehouse.side': true },
      onDone(ctx) {
        ctx.music('explore');
        ctx.toast('Dock workers are heading for the safehouse', 'good');
        ctx.radioSeq([
          ['OTTO', 'Is it quiet? It sounds quiet.', { keep: true }],
          ['FOREMAN HALE', 'Go, go. Out through Bay Two, across the lane, north to Okafor\'s. Stay together.', { keep: true }],
          ['FOREMAN HALE', 'Relay, the code for Warehouse B is on your LINK. Cage Two has what your doctor wants.', { keep: true }],
          ['BECK', 'Thanks, Relay. I owe you a coffee. A big one.', { keep: true }],
        ]);
      },
    },
    {
      // 5. Across the yard to Warehouse B. Its doors answer now.
      id: 'tob',
      text: 'Go into Warehouse B',
      radio: [
        ['JUNO', 'Four dock workers on the move. I will talk them in to Tess. Warehouse B is yours.', { at: 9 }],
        ['VENN', 'Phase couplers. Grey cases with an orange stripe. I need three to bridge the substation safely.', { at: 15 }],
      ],
      marker: 'm3.b.door',
      markerLabel: 'Warehouse B',
      done: { any: [{ trigger: 'm3.b.inside' }, inside(B_IN, 8)] },
      at: 'm3.yard',
    },
    {
      // 6. The second terminal: the cage's load limiter.
      id: 'cage',
      text: 'Unlock the parts cage',
      checkpoint: true,
      radio: [
        ['VENN', 'The cage has a load limiter. It opens when the shelf loads add up. Percentages, I am afraid.'],
        ['JUNO', 'She says that like it is bad news.'],
      ],
      done: { terminal: 'm3.cage' },
      markerLabel: 'Load limiter',
      hint: 'The limiter is the terminal by the cage gate, next to the work lamp.',
      hintAfter: 90,
      at: 'm3.b.entry',
      onDone(ctx) { ctx.openDoor('warehouse.b.cage'); ctx.toast('Cage 2 unlocked', 'good'); },
      skip(ctx) { ctx.flag('terminal.m3.cage', true); ctx.openDoor('warehouse.b.cage'); },
    },
    {
      // 7. Three physical pickups: two on the cage shelves, one on the mezzanine bench.
      id: 'couplers',
      text: 'Collect the phase couplers',
      counter: 'Couplers',
      radio: [['VENN', 'Two should be on the shelves. The third was booked out to the bench upstairs.']],
      marker: false,
      done: { item: 'coupler', count: 3 },
      hint: 'The stairs to the mezzanine start inside the cage, in the far corner.',
      hintAfter: 100,
      at: 'm3.cage.gate',
      skip(ctx) { ctx.giveItem('coupler', 3 - (ctx.G.inventory?.count?.('coupler') || 0), COUPLER); for (const n of [1, 2, 3]) ctx.flag('pickup.m3.coupler_' + n, true); },
      enter(ctx) {
        ctx.openDoor('warehouse.b.cage');
        const marks = {};
        for (const n of [1, 2, 3]) if (!ctx.flag('pickup.m3.coupler_' + n)) marks[n] = ctx.addMarker('m3.coupler.' + n, { label: 'Phase coupler' });
        ctx.on('pickup', (p) => {
          const n = /coupler_(\d)$/.exec(p?.id || '')?.[1]; if (!n) return;
          marks[n]?.remove(); delete marks[n];
          const left = Object.keys(marks).length;
          if (left === 2) ctx.radio('VENN', 'That is one. Mind the pins, they bend.');
          else if (left === 1) ctx.radio('JUNO', 'Two. One more and you are out of there.');
        });
      },
    },
    {
      // 8. The ambush. Checkpoint first; cells and a medkit by the door. The yard doors drop, the service dock opens.
      id: 'ambush',
      text: 'Shut down the Aegis and its escort',
      checkpoint: true,
      music: 'combat',
      ensure: { medkits: 1 },
      spawn: [{ group: 'm3.ambush', alert: true }],
      pickups: [{ kind: 'cell', at: 'm3.b.cells', amount: 30 }, { kind: 'medkit', at: 'm3.b.medkit' }],
      radio: [
        ['WARDEN', 'INVENTORY REMOVAL DETECTED. WAREHOUSE B IS NOW SEALED. THANK YOU FOR YOUR PATIENCE.', { priority: 3 }],
        ['JUNO', 'Shutters are down! Something big just woke up under that mezzanine.', { priority: 2 }],
        ['VENN', 'An Aegis. Its shield is encrypted: open LINK with {wrist}, solve it, and the shield drops.', { priority: 2 }],
        ['JUNO', 'Cells and a medkit by the yard door. Use the cage: it only has one way in.', { at: 14 }],
      ],
      done: { cleared: 'm3.ambush' },
      hint: 'Press {wrist} while the Aegis has its shield up. A solved problem switches the shield off for a few seconds.',
      hintAfter: 45,
      at: 'm3.cage.gate',
      enter(ctx) {
        ctx.flag('story.warehouse.bkey', false);                 // the yard doors stop answering until the fight is over
        ctx.door('warehouse.b.shutter').close(); ctx.door('warehouse.b.door').close();
        ctx.openDoor('warehouse.b.bay');
      },
      skip(ctx) { ctx.flag('story.warehouse.bkey', true); ctx.openDoor('warehouse.b.bay'); },
      onDone(ctx) {
        ctx.flag('story.warehouse.bkey', true);
        ctx.door('warehouse.b.shutter').open();
        ctx.music('explore');
        ctx.toast('Warehouse B unsealed', 'good');
      },
    },
    {
      // 9. Home. The safehouse in Old Town, or the marker by the gate when Old Town is not loaded.
      id: 'return',
      text: 'Bring the couplers to Tess',
      checkpoint: true,
      radio: [
        ['JUNO', 'All quiet in there. Three couplers and four dock workers. Not a bad night, Relay.'],
        ['VENN', 'Bring them to Tess. She has a bench, a soldering iron and strong opinions.', { at: 7 }],
        ['WARDEN', 'NOTICE. THREE COMPONENTS ARE MISSING FROM PIER 9. PLEASE RETURN THEM BEFORE MIDNIGHT.', { at: 16 }],
      ],
      marker: false,
      done: (ctx) => ctx.near(handoff(ctx), 3.5),
      at: 'm3.b.door',
      enter(ctx) { ctx.flag('story.warehouse.bkey', true); ctx.addMarker(handoff(ctx), { label: 'Tess' }); },
      onDone(ctx) { ctx.takeItem('coupler', 3); },
    },
  ],

  onComplete(ctx) {
    ctx.radioSeq([
      ['TESS', 'Three couplers, no dents. And four hungry dock workers drinking my tea. You have been busy.'],
      ['VENN', 'With those I can bridge the substation without cooking it. That is the next job, Relay.'],
      ['JUNO', 'Two hours to midnight. Catch your breath, then we go and turn the lights back on.'],
    ], { priority: 2 });
  },
};
