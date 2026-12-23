// Mission 1: "Blackout" (sector `oldtown`, dusk 19:40). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
//
// The first twelve minutes of the game, and for many players the first shooter they have ever held. One new idea per
// step: climb, take something, crouch, flashlight, shoot, reload, a machine on the ground, the LINK, an ability, a
// room with three machines, a terminal, and then all of it at once while the lights stay on.
//
// Places (src/world/sectors/oldtown*): m1.start, m1.barrier across Harbor Street, m1.case by the van, m1.shutter at
// the mouth of Lantern Alley, m1.lock on the court gate (door m1.court_gate), m1.transformer (terminal), safehouse in
// Okafor Salvage & Supply. Enemy groups: m1.alley (one Wasp), m1.hound (out of Pell's, door m1.side_door), m1.court,
// m1.wave1 and m1.wave2 (from Marrow Street, down the north alley).
// Flags this mission writes: story.m1.armed (the VOLT is out of its case), m1.lock_broken, power.oldtown,
// story.met_tess.

const LOCK_REACH = 0.62;                  // metres round the lock that count as a hit: generous on purpose

// ---- the empty-handed opening -------------------------------------------------------------------------------------
// The weapon system always hands out the sidearm. Until the player opens the case, this mission puts it out of sight:
// nothing owned, nothing fires, no gun in view and no weapon panel on the HUD. `rearm` is a live handle, not state:
// setup() builds it again after every restore, and the mission scope undoes it if the mission is left.
let rearm = null;
function emptyHands(ctx) {
  const G = ctx.G, W = G.weapons, V = G.viewmodel;
  rearm = null;
  if (!W?.owned || ctx.flag('story.m1.armed')) return;
  if (G.missions.list().some((m) => m.id === 'm1' && m.completions > 0) || W.owned.some((id) => id !== 'sidearm')) return;     // a replay, or somebody who already owns more
  const current = Object.getOwnPropertyDescriptor(W, 'current');
  W.owned.length = 0; W.setEnabled?.(false);
  if (current?.configurable) Object.defineProperty(W, 'current', { configurable: true, enumerable: true, get: () => null });
  const pose = { gun: [0, -2, 0.4, 0, 0, 0], hands: false };
  if (V) V.debug = pose;
  const offs = [G.bus.on('wrist:open', () => { pose.hands = true; }), G.bus.on('wrist:close', () => { pose.hands = false; })];    // the LINK works from the first minute
  let done = false;
  const undo = (taken) => {
    if (done) return; done = true;
    for (const off of offs) off();
    if (current?.configurable) Object.defineProperty(W, 'current', current);
    if (V?.debug === pose) V.debug = null;
    W.setEnabled?.(true);
    if (!taken && !W.owned.length) W.owned.push('sidearm');
  };
  rearm = () => undo(true);
  ctx.onCleanup(() => undo(false), { scope: 'mission' });
}

const inAlley = (ctx, z = 30) => { const p = ctx.playerPos(); return p.x > -62 && p.x < -44 && p.z < z && p.z > -31; };
const gateOpen = (ctx) => !!ctx.flag('door.m1.court_gate.open');

/** The seal gives way: sparks, a jolt, and the gate swings. Everything that must last is a flag. */
function breakLock(ctx) {
  if (ctx.flag('m1.lock_broken')) return;
  const G = ctx.G, at = ctx.pos('m1.lock');
  ctx.flag('m1.lock_broken', true);
  G.vfx?.sparks?.(at, { x: 0.2, y: 0.5, z: 1 }, 26); G.vfx?.debris?.(at, 7, 'metal_rust'); G.gfx?.shake?.(0.35);
  G.bus.emit('noise', { pos: at, radius: 20, kind: 'impact' });
  ctx.openDoor('m1.court_gate');
}

export default {
  id: 'm1',
  title: 'Blackout',
  brief: 'The power is out across Old Town and the security machines have stopped taking orders. Reach Lantern Court and bring the neighbourhood transformer back.',
  order: 1,
  sector: 'oldtown',
  time: 'dusk',
  clock: '19:40',
  start: 'm1.start',
  music: 'explore',
  reward: { credits: 400, medkits: 1 },

  setup(ctx) { emptyHands(ctx); },

  optional: [
    { id: 'logs', text: 'Find both Old Town logs', done: { flag: ['log.oldtown.alley', 'log.oldtown.pell'] }, from: 'shutter', marker: null, reward: { credits: 40 } },
    { id: 'roof', text: 'Climb to the roof cache', done: { flag: 'cache.oldtown.roof' }, from: 'transformer', marker: 'oldtown.escape', reward: { credits: 60 } },
  ],

  steps: [
    {
      // 1. Move and climb. The barrier is waist high and runs from wall to wall.
      id: 'barrier',
      text: 'Climb over the road barrier',
      radio: [
        ['JUNO', 'Relay, this is Juno at dispatch. I have you at Harbor and Tanner. Welcome to a very long shift.'],
        ['JUNO', 'The whole of Old Town is dark. Your van is past that barrier. Walk up to it and press {jump}.', { at: 6.5 }],
        ['WARDEN', 'GOOD EVENING. THIS STREET IS CLOSED FOR YOUR COMFORT. PLEASE ENJOY THE QUIET.', { at: 17 }],
      ],
      marker: 'm1.barrier',
      markerLabel: 'Barrier',
      done: (ctx) => { const p = ctx.playerPos(); return p.x > -106.6 && p.z > 20 && p.z < 60; },
      hint: 'Walk forward with {moveF} until you touch the barrier, then press {jump} to climb over.',
      hintAfter: 25,
    },
    {
      // 2. Take the VOLT. The first thing in the game that is yours.
      id: 'case',
      text: 'Take the sidearm from the case',
      radio: [['JUNO', 'Up and over. Now the orange case behind the van. What is inside is yours.']],
      marker: 'm1.case',
      markerLabel: 'Equipment case',
      interact: [{ id: 'm1.case', at: 'm1.case', prompt: 'Take the VOLT sidearm', radius: 2.6, onUse(ctx) {
        rearm?.(); rearm = null;
        ctx.give({ weapon: 'sidearm', equip: true });
        ctx.flag('story.m1.armed', true);
      } }],
      done: { flag: 'story.m1.armed' },
      hint: 'Stand by the open orange case, look at it and press {interact}.',
      hintAfter: 25,
      at: 'm1.over',
      sets: { 'story.m1.armed': true },
      skip(ctx) { rearm?.(); rearm = null; ctx.give({ weapon: 'sidearm', equip: true, toast: false }); },
    },
    {
      // 3. A walk along Harbor Street, and the jammed shutter: crouch.
      id: 'shutter',
      text: 'Duck under the alley shutter',
      ensure: { weapons: ['sidearm'] },
      radio: [
        ['JUNO', 'That is a VOLT. It stuns circuits, and it never runs out of charge. People, it only tickles.'],
        ['JUNO', 'Castellan\'s security machines stopped taking orders at six. If one lights you up red, shoot first.', { at: 7 }],
        ['JUNO', 'Lantern Alley is up Harbor on your left. The shutter is stuck halfway: hold {crouch} and walk under.', { at: 15 }],
      ],
      marker: 'm1.shutter',
      markerLabel: 'Lantern Alley',
      done: (ctx) => inAlley(ctx, 30.2),
      hint: 'Follow Harbor Street east to the LANTERN ALLEY sign. Hold {crouch} and walk under the shutter.',
      hintAfter: 60,
      at: 'm1.case_front',
    },
    {
      // 4. Dark. Light it, or walk on bravely.
      id: 'dark',
      text: 'Switch on your flashlight',
      ensure: { weapons: ['sidearm'] },
      radio: [['JUNO', 'Dark in there, so bring your own sunshine. Press {flashlight} for your flashlight.']],
      marker: false,
      done: { any: [(ctx) => ctx.G.viewmodel?.flashlight === true, (ctx) => inAlley(ctx, 21)] },
      hint: 'Press {flashlight} to light the alley.',
      hintAfter: 15,
      at: 'm1.alley_in',
    },
    {
      // 5. First contact: one Wasp, alone, in the open end of the alley.
      id: 'wasp',
      text: 'Shut down the Wasp drone',
      checkpoint: true,
      music: 'tension',
      ensure: { weapons: ['sidearm'] },
      spawn: 'm1.alley',
      radio: [
        ['JUNO', 'Hold on. Something is humming up ahead. That is a Wasp: a flying camera with a bad temper.'],
        ['JUNO', 'Hold {ads} to aim, press {fire} to shoot. Its red light means it has seen you. Keep moving.', { at: 6 }],
      ],
      done: { cleared: 'm1.alley' },
      hint: 'The Wasp is by the yard at the end of the alley. Aim a little above its light and keep firing.',
      hintAfter: 40,
      at: 'm1.alley_in',
      onDone(ctx) { ctx.radio('JUNO', 'Got it! One less eye in the sky.', { keep: true }); },
    },
    {
      // 6. Reload, while nothing is happening.
      id: 'reload',
      text: 'Reload the VOLT',
      ensure: { weapons: ['sidearm'] },
      radio: [['JUNO', 'Now press {reload} to swap the cell. Do it whenever it is quiet.']],
      marker: false,
      done: { any: [{ event: 'weapon:reloaded' }, { timer: 14 }, (ctx) => { const a = ctx.G.weapons?.state?.('sidearm'); return ctx.stepTime > 2.5 && !!a && a.ammo >= a.magSize; }] },
      at: 'm1.alley_mid',
    },
    {
      // 7. The side door of Pell's Cycles goes up, and a Hound comes out of it.
      id: 'hound',
      text: 'Shut down the Hound',
      checkpoint: true,
      music: 'combat',
      ensure: { weapons: ['sidearm'] },
      marker: 'm1.side_door_mark',
      radio: [
        ['WARDEN', 'NOISE COMPLAINT RECEIVED FROM LANTERN ALLEY. A COURTESY UNIT IS ON ITS WAY.'],
        ['JUNO', 'That workshop shutter is moving. Hound! They crouch, then they pounce. Step sideways.', { priority: 2, at: 3.4 }],
      ],
      enter(ctx) {
        ctx.after(ctx.restored ? 1.5 : 4, () => { ctx.openDoor('m1.side_door'); ctx.spawn('m1.hound'); });
        ctx.after(ctx.restored ? 4 : 6.5, () => ctx.G.bus.emit('noise', { pos: ctx.playerPos(), radius: 30, kind: 'impact', source: 'mission' }));   // it comes to you
      },
      done: { cleared: 'm1.hound' },
      hint: 'Back up while you shoot. When the Hound crouches low, step to one side.',
      hintAfter: 45,
      at: 'm1.alley_mid',
      skip(ctx) { ctx.openDoor('m1.side_door'); },
      onDone(ctx) { ctx.music('explore'); ctx.radio('JUNO', 'And stay. Good work, Relay.', { keep: true }); },
    },
    {
      // 8. The LINK: one problem stores one charge core.
      id: 'link',
      text: 'Open LINK and store a core',
      checkpoint: true,
      ensure: { weapons: ['sidearm'] },
      radio: [
        ['JUNO', 'The court gate is sealed. Ordinary shots will not mark that lock, so we give your VOLT a push.'],
        ['JUNO', 'Press {wrist} to open LINK. Solve the problem and it stores a charge core. Time slows while you think.', { at: 7 }],
      ],
      marker: 'm1.gate',
      markerLabel: 'Court gate',
      done: { any: [(ctx) => ctx.G.charge.cores >= 1, { flag: 'm1.lock_broken' }] },
      hint: 'Press {wrist}, type the answer and press Enter. No rush: a wrong answer costs nothing.',
      hintAfter: 40,
      at: 'm1.gate',
      skip(ctx) { if (ctx.G.charge.cores < 1) ctx.give({ cores: 1 }); },
    },
    {
      // 9. Overcharge: spend the core, then one shot at the lock. Missing costs another problem, never the mission.
      id: 'lock',
      text: 'Overcharge, then shoot the lock',
      ensure: { weapons: ['sidearm'] },
      radio: [['JUNO', 'Core stored. Close LINK, press {abilityOvercharge} to overcharge the VOLT, then shoot that lock.']],
      marker: 'm1.lock',
      markerLabel: 'Fused lock',
      done: { any: [{ flag: 'm1.lock_broken' }, gateOpen] },
      sets: { 'm1.lock_broken': true },
      hint: 'Stand by the gate and press {abilityOvercharge}. While the VOLT glows, shoot the metal lock left of the gate.',
      hintAfter: 35,
      at: 'm1.gate',
      skip(ctx) { ctx.openDoor('m1.court_gate'); },
      enter(ctx) {
        const G = ctx.G; let said = -99, text = '';
        const show = (t) => { if (t !== text) { text = t; ctx.objective(t); } };
        ctx.on('hit:world', (e) => {
          if (e?.source !== 'player' || !e.point || ctx.pos('m1.lock').distanceTo(e.point) > LOCK_REACH) return;
          if (G.abilities?.overcharged || !G.abilities) { breakLock(ctx); return; }
          if (ctx.stepTime - said > 9) { said = ctx.stepTime; ctx.radio('JUNO', G.charge.cores > 0 ? 'Not even warm. Press {abilityOvercharge} first, then shoot it.' : 'That lock wants an overcharged shot. Open LINK with {wrist} for another core.'); }
        });
        // the objective always names the next thing to press
        ctx.every(0.4, () => {
          if (ctx.flag('m1.lock_broken')) return;
          if (G.abilities?.overcharged) show('Shoot the fused lock'); else if (G.charge.cores < 1) show('Open LINK for another core'); else show('Overcharge, then shoot the lock');
        });
      },
      onDone(ctx) { breakLock(ctx); ctx.openDoor('m1.court_gate'); ctx.radio('JUNO', 'Ha! Castellan charges four hundred a month for that lock.', { keep: true }); },
    },
    {
      // 10. The court: the first fight with more than one machine. The gate is a good place to shoot from.
      id: 'court',
      text: 'Clear Lantern Court',
      checkpoint: true,
      music: 'combat',
      ensure: { weapons: ['sidearm'], medkits: 1, health: 60 },
      spawn: 'm1.court',
      pickups: [{ kind: 'medkit', at: 'm1.supplies_gate' }],
      radio: [
        ['JUNO', 'Two Wasps and a Hound round the transformer. Use the stalls for cover, and take one at a time.'],
        ['JUNO', 'If you are hurt, get behind something and press {heal} for a medkit.', { at: 7 }],
      ],
      marker: 'm1.court',
      markerLabel: 'Lantern Court',
      done: { cleared: 'm1.court' },
      hint: 'Shoot from the gateway and step back behind the brick pier when they fire.',
      hintAfter: 60,
      at: 'm1.gate',
      onDone(ctx) { ctx.music('explore'); ctx.radio('JUNO', 'Quiet. Lovely, lovely quiet.', { keep: true }); },
    },
    {
      // 11. The transformer.
      id: 'transformer',
      text: 'Balance the transformer',
      checkpoint: true,
      ensure: { weapons: ['sidearm'] },
      radio: [
        ['JUNO', 'There she is: T-14. The panel is on the court side of the cage.'],
        ['JUNO', 'Share the load between the lines so no line carries too much. Take all the time you like.', { at: 5 }],
      ],
      done: { terminal: 'm1.transformer' },
      markerLabel: 'Transformer T-14',
      hint: 'The orange screen in front of the cage is the panel. Look at it and press {interact}.',
      hintAfter: 60,
      at: 'm1.court',
      sets: { 'terminal.m1.transformer': true },
    },
    {
      // 12. The lights come back. Eight seconds of doing nothing but looking.
      id: 'power',
      text: 'Watch the lights come back',
      checkpoint: true,
      ensure: { weapons: ['sidearm'] },
      marker: false,
      radio: [['JUNO', 'Load is balanced. Closing the breaker in three, two...']],
      enter(ctx) {
        if (ctx.restored) { ctx.setPower('oldtown', true); return; }
        ctx.after(1.6, () => ctx.setPower('oldtown', true));
        ctx.after(5.2, () => ctx.radio('JUNO', 'Oh, look at that. Look at the windows, Relay.', { keep: true, priority: 2 }));
        ctx.cinematic({ blend: 0.9, shots: [
          { pos: [-68.4, 2.7, 8.4], look: [-59.6, 4.1, -1.5], hold: 2.6 },
          { pos: [-63.2, 3.6, 7.6], look: [-52.6, 7.0, -10], time: 3.2, hold: 2.2 },
        ] });
      },
      done: { any: [{ all: [{ cinematic: true }, { power: 'oldtown' }] }, { timer: 11 }] },
      at: 'm1.terminal_front',
      onDone(ctx) { ctx.setPower('oldtown', true); },
      sets: { 'power.oldtown': true },
      skip(ctx) { ctx.setPower('oldtown', true); },
      pause: 0.4,
    },
    {
      // 13. WARDEN objects. Four Wasps and two Hounds, in two groups, down the north alley.
      id: 'hold',
      text: 'Hold Lantern Court',
      checkpoint: true,
      music: 'combat',
      ensure: { weapons: ['sidearm'], medkits: 2, health: 80 },
      pickups: [{ kind: 'medkit', at: 'm1.supplies_court' }, { kind: 'core', at: 'm1.supplies_court2' }],
      radio: [
        ['WARDEN', 'UNSCHEDULED ILLUMINATION IN OLD TOWN. MAINTENANCE UNITS WILL RESTORE THE CALM.', { priority: 3 }],
        ['JUNO', 'Machines on Marrow Street, coming down the north alley. Medkit and a core by the shop door!', { priority: 2 }],
      ],
      marker: 'm1.hold',
      markerLabel: 'Hold here',
      waves: {
        waves: ['m1.wave1', 'm1.wave2'], pause: 6, startDelay: 7, label: 'Group',
        radio: { 2: ['JUNO', 'Second group, same alley. Overcharge if you have a core!'] },
        onWave(n, ctx) {                                    // they come to the court: nobody has to go looking for them
          const call = () => ctx.G.bus.emit('noise', { pos: ctx.playerPos(), radius: 80, kind: 'impact', source: 'mission' });
          call(); ctx.every(5, () => { if (ctx.alive('m1.wave' + n) > 0) call(); }, { count: 12 });
        },
      },
      done: { waves: true },
      hint: 'Stand behind the stone steps of the lantern and watch the north alley.',
      hintAfter: 60,
      at: 'm1.hold',
      onDone(ctx) {
        ctx.music('explore');
        ctx.radioSeq([
          ['WARDEN', 'MAINTENANCE IS POSTPONED. PLEASE DO NOT TOUCH ANYTHING.', { keep: true }],
          ['JUNO', 'We are touching all of it. The court is yours, Relay.', { keep: true }],
        ]);
      },
    },
    {
      // 14. Tess. Short, warm and safe.
      id: 'tess',
      text: 'Meet Tess at Okafor Salvage',
      checkpoint: true,
      ensure: { weapons: ['sidearm'] },
      radio: [
        ['TESS', 'You with the glowing wrist! Tess Okafor. The door is open and the kettle is finally on.', { at: 6 }],
      ],
      marker: 'safehouse',
      markerLabel: 'Tess',
      done: { near: 'safehouse', radius: 2.6, height: 2 },
      hint: 'Okafor Salvage & Supply is on the north side of the court, under the big orange sign.',
      hintAfter: 60,
      at: 'm1.hold',
      enter(ctx) { ctx.openDoor('oldtown.okafor_front'); },
      sets: { 'story.met_tess': true },
    },
  ],

  onComplete(ctx) {
    const next = ctx.G.missions.def?.('m2');
    ctx.radioSeq([
      ['TESS', 'My freezer thanks you, the whole street thanks you. If it is on the shelf, I will sell it to you fair.'],
      ...(next?.ready ? [
        ['JUNO', 'One court lit. The rest of Calder is still dark, and our line to Helix Control has gone quiet.'],
        ['JUNO', `Meridian station on Marrow Street is next. It is on your map. Shop first if you like: press {interact} at the counter.`],
      ] : [
        ['JUNO', 'That is everything on the board for tonight, Relay. Old Town is yours: the shop, the roofs, all of it.'],
      ]),
    ], { priority: 2 });
    if (next?.ready) ctx.toast(`Mission 2 is ready: ${next.title}`, 'good');
    else ctx.toast('Mission 2 is not available yet. Old Town is open to explore.', 'info');
  },
};
