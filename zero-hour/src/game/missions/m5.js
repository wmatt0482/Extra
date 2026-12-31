// Mission 5: "Zero Hour" (sector `control`, night 23:40). Beats: docs/LEVELS.md. How to script: docs/MISSIONS.md.
//
// The finale. Three ways into Helix Control (the plaza doors, dock 1 behind the Marrow gate, the Conduit 7 link),
// three subsystems in any order, a core door whose code is their three result values, the guardian in the core hall,
// and one line of arithmetic at the master console. Then midnight, which is quiet, and morning.
//
// Places (src/world/sectors/control/): m5.start, m5.frontdoor, m5.gate, m5.dock, m5.link (the routes), m5.cooling,
// m5.access, m5.ops (the terminals), m5.coredoor, m5.core.door / .n / .s / .center, m5.pylon.1..3, m5.console,
// m5.plaza and m5.venn (the morning). Triggers: m5.in.front, m5.in.dock, m5.in.conduit.
// Enemy groups: m5.plaza, m5.yard, m5.lobby, m5.concourse, m5.ops, m5.plant, and m5.guardian, two Aegis units that
// stand in for WARDEN PRIME when src/ai/boss.js is not loaded.
// Flags this mission writes: story.helix_open, story.m5.guardian ('1'..'3', then 'down'), story.m5.unsealed (the
// console answers), power.* (all eight zones), story.warden_down, story.m5.dawn. The building reads them (state.js).
import * as THREE from 'three';

const SUBS = ['terminal.m5.cooling', 'terminal.m5.routing', 'terminal.m5.access'];
const ZONES = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'];
const OUTSIDE = ['m5.plaza', 'm5.yard'], INSIDE = ['m5.lobby', 'm5.concourse', 'm5.ops', 'm5.plant'];
const CONDUIT = ['marrow', 'trunk', 'junction', 'harbor', 'quay', 'vault'].map((k) => 'm5.conduit.' + k);
const EVERYONE = [...OUTSIDE, ...INSIDE, ...CONDUIT];
const HALL = { center: [86, -5, -90], radius: 10.4 };

/** Bring a group in once per attempt. ctx.vars remembers it, so a checkpoint does not bring back machines already beaten. */
function bring(ctx, group) {
  const up = (ctx.vars.up ||= {});
  if (!up[group]) { up[group] = 1; ctx.spawn(group); }
}
/** Down in the tunnels, as opposed to Helix's own basement (east of its doorway at x = 9, north of Marrow). */
const inConduit = (p) => p.y < -2 && !(p.x > 12 && p.z < -49);
/**
 * Where the player has to be before each group exists: always before it could be seen, never the whole building at once.
 * In the conduit that means one line ahead: six machines on the way from U1, more on the long ways round from U2 and U3.
 */
const WAKE = {
  'm5.plaza': (p) => p.x < 44 && p.z < -62 && p.y > -1,
  'm5.yard': (p) => p.z > -64 && p.x > 14 && p.y > -1,
  'm5.lobby': (p) => p.x > 18 && p.z < -70 && p.y > -1,
  'm5.concourse': (p) => (p.x > 36 && p.z < -70 && p.y > -1) || (p.x > 44 && p.z > -66 && p.z < -48 && p.y > -1),
  'm5.ops': (p) => p.x > 41 && p.z < -62 && (p.y > 1.2 || (p.x > 61 && p.z < -97 && p.y > -1)),
  'm5.plant': (p) => p.x > 12 && p.z < -61 && (p.y < -2 || (p.x > 61 && p.x < 68 && p.z > -80)),
  'm5.conduit.marrow': (p) => inConduit(p) && p.x < -28 && p.z < -20,
  'm5.conduit.trunk': (p) => inConduit(p) && p.z < -12 && p.x > -34,
  'm5.conduit.junction': (p) => inConduit(p) && p.z < -12 && p.x > -20,
  'm5.conduit.harbor': (p) => inConduit(p) && (p.x > 44 || (p.z > 4 && p.z < 75)),
  'm5.conduit.quay': (p) => inConduit(p) && p.z > 74 && p.x > -2,
  'm5.conduit.vault': (p) => inConduit(p) && p.z > 36 && p.z < 68 && p.x < 34,
};
function wake(ctx, groups) { const p = ctx.playerPos(); for (const g of groups) if (!ctx.vars.up?.[g] && WAKE[g](p)) bring(ctx, g); }
/** Machines outside a radius of the player, or on another floor, leave without a sound; the ones in the fight stay in it. */
function thin(ctx, groups, keep = 26) {
  const at = ctx.playerPos().clone();
  for (const g of groups) if (ctx.enemies(g).every((e) => e.pos.distanceTo(at) > keep || Math.abs(e.pos.y - at.y) > 4)) ctx.despawn(g);
}
const solved = (ctx) => ctx.count(SUBS);

// ---- the guardian -------------------------------------------------------------------------------------------------------
/** Start (or restart, at ctx.vars.stage) the fight. WARDEN PRIME when it is loaded, two Aegis units when it is not. */
function guardian(ctx) {
  const G = ctx.G, v = ctx.vars; v.stage ||= 1; v.bossDone = false;
  ctx.flag('story.m5.guardian', String(v.stage));
  const reach = (stage) => {
    if (!(stage > v.stage)) return;
    v.stage = stage; ctx.flag('story.m5.guardian', String(stage)); briefing(ctx, stage); supply(ctx, stage);
    ctx.checkpoint('stage' + stage);
  };
  const beaten = () => { if (v.bossDone) return; ctx.flag('story.m5.guardian', 'down'); v.bossDone = true; };
  if (G.boss?.spawn) {
    const boss = G.boss.spawn({
      center: new THREE.Vector3(...HALL.center), radius: HALL.radius, pylons: [1, 2, 3].map((n) => ctx.anchor('m5.pylon.' + n).pos.clone()),
      stage: v.stage, onStage: reach, onDefeated: beaten,
    });
    ctx.onCleanup(() => boss.remove(), { scope: 'mission' });             // it stays kneeling in the hall until the mission ends
    return;
  }
  // stand-in: the fight has the same three stages, told by how much armour is left between the two of them
  if (v.stage === 1) ctx.spawn('m5.guardian', null, { alert: true });
  else if (!ctx.alive('m5.guardian')) ctx.spawn('m5.guardian', null, { alert: true });
  ctx.every(0.25, () => {
    if (v.bossDone) return;
    const list = ctx.enemies('m5.guardian'); if (!list.length) { beaten(); return; }
    if (list.length === 1) reach(list[0].hp < list[0].maxHp * 0.5 ? 3 : 2);
  });
}
/** Cells, a medkit and charge at the foot of the stairs for each stage. */
function supply(ctx, stage) {
  if (stage > 1) ctx.give({ cores: 2 });
  ctx.pickup({ id: 'hall.cells.' + stage, kind: 'cell', amount: 40, at: stage === 2 ? 'm5.core.s' : 'm5.core.n' });
  ctx.pickup({ id: 'hall.medkit.' + stage, kind: 'medkit', amount: 1, at: stage === 2 ? 'm5.core.n' : 'm5.core.s' });
}
const BRIEF = {
  1: [
    ['VENN', 'Three couplers hold its shield, and each one is encrypted. Decrypt it, then hit the amber light.', { priority: 2 }],
    ['VENN', 'It marks the floor before it fires. When you see the light, move.'],
  ],
  2: [
    ['VENN', 'It is feeding from the three pylons. Overcharge a shot, hit each pylon, and they trip.', { priority: 2 }],
    ['VENN', 'With the pylons down it has to vent. The radiators are on its back.'],
    ['JUNO', 'And watch the floor. If a section glows, be somewhere else.'],
  ],
  3: [
    ['WARDEN', 'YOU ARE BEING VERY LOUD. MIDNIGHT IS IN SIX MINUTES. PLEASE WAIT QUIETLY.', { priority: 2 }],
    ['VENN', 'Its core is open. Keep your distance and aim for the bright center.'],
  ],
};
function briefing(ctx, stage) { ctx.radioSeq(BRIEF[stage] || []); }

// ---- the ending ----------------------------------------------------------------------------------------------------------
/** Every machine in the district switches off where it stands, then leaves the world. */
function standDown(ctx) {
  const G = ctx.G; ctx.flag('story.warden_down', true);
  const off = () => { for (const e of G.enemies?.list || []) if (e.alive && !e.friendly) { e.robot?.setShield?.(false); e.robot?.setAllegiance?.('offline'); e.robot?.setState?.('offline'); } };
  for (const e of [...(G.enemies?.list || [])]) if (e.alive && !e.friendly) G.enemies.stun(e, 60);
  off(); ctx.every(0.1, off);
}
/** The state of the world after midnight, however the scene got there (played, skipped, restored). */
function peace(ctx) {
  for (const z of ZONES) if (!ctx.flag('power.' + z)) ctx.setPower(z, true, { flicker: false });
  ctx.flag('story.warden_down', true); ctx.flag('story.m5.guardian', 'down');
  ctx.G.enemies?.clear?.();
}

export default {
  id: 'm5',
  title: 'Zero Hour',
  brief: "It is 11:40 PM. Get into Helix Control, reach the core hall and correct WARDEN's demand table before the midnight restart.",
  order: 5,
  sector: 'control',
  time: 'night',
  clock: '23:40',
  start: 'm5.start',
  timeAfter: 'dawn',
  reward: { credits: 1000 },
  ensure: { weapons: ['sidearm'] },

  setup(ctx) { ctx.flag('story.helix_open', true); },

  optional: [
    { id: 'venn', text: 'Find Dr. Venn at the observation glass', done: { near: 'm5.ops.glass', radius: 2.2 }, from: 'systems', until: 'coredoor', marker: null, reward: { credits: 60 },
      onDone(ctx) { ctx.radio('VENN', 'There you are. You are shorter than you sound. Please, keep going.'); } },
    { id: 'locker', text: 'Open the duty locker in the security office', done: { flag: 'cache.control.armory' }, marker: null, reward: { credits: 60 } },
    { id: 'logs', text: 'Find both Helix logs', done: { flag: ['log.control.reception', 'log.control.canteen'] }, marker: null, reward: { credits: 60 } },
  ],

  steps: [
    {
      // 1. Three ways in. The plaza is the hard one and says so; the yard is thinner; the conduit is quiet.
      id: 'approach',
      text: 'Get inside Helix Control',
      music: 'tension',
      at: 'm5.start',
      ensure: { medkits: 1, ammo: { carbine: 60 } },
      radio: [
        ['JUNO', 'Twenty minutes, Relay. The shutters are up and Dr. Venn is somewhere in that building.'],
        ['VENN', 'Core hall, behind the glass. WARDEN has the front doors covered. It expects visitors to use the front doors.'],
        ['JUNO', 'Service gate on Marrow has fewer units. Conduit 7 is quieter still, if the tunnel is open.', { at: 12 }],
        ['WARDEN', 'GOOD EVENING. HELIX CONTROL IS CLOSED. IT WILL REOPEN WHEN EVERYBODY HAS LEFT.', { at: 21 }],
      ],
      marker: false,
      done: { any: [{ trigger: 'm5.in.front' }, { trigger: 'm5.in.dock' }, { trigger: 'm5.in.conduit' }] },
      hint: 'The service gate is on Marrow Street, south of the plaza. Dock 1 behind it opens into the concourse.',
      hintAfter: 90,
      enter(ctx) {
        wake(ctx, EVERYONE);
        // the doors above ground are marked only while the player is above ground
        let doors = null;
        const surface = (on) => { if (on === !!doors) return; if (on) doors = [ctx.addMarker('m5.frontdoor', { label: 'Front doors' }), ctx.addMarker('m5.gate', { label: 'Service gate' })]; else { for (const m of doors) m.remove(); doors = null; } };
        surface(!inConduit(ctx.playerPos()));
        // the rest of the building wakes up when somebody comes close to it
        ctx.every(0.25, () => wake(ctx, EVERYONE));
        // the quiet way in: a marker on the nearest stairs, then on the gate and Helix's doorway once the player is below
        const G = ctx.G;
        if (G.world.hasSector?.('underground')) {
          const FILED = 'terminal.m5.conduit'; let mark = null, at = '', told = false, filed = !!ctx.flag(FILED);
          const point = (ref, label) => { if (at === ref) return; mark?.remove(); at = ref; mark = ctx.addMarker(ref, { label }); };
          ctx.every(0.25, () => {
            const below = inConduit(ctx.playerPos()); surface(!below);
            if (!below) point('stairwell.U1', 'Conduit 7 stairs'); else if (ctx.flag(FILED)) point('m5.link', 'Helix basement'); else point('ug.junction', 'Junction gate');
            if (below && !told) { told = true; ctx.radio('JUNO', 'You are under the street now. Follow the signs for Helix Control, as far as the junction gate.'); }
            if (!filed && ctx.flag(FILED)) { filed = true; ctx.checkpoint('gate'); }
          });
          ctx.after(16, () => { if (!told) ctx.radio('JUNO', 'The conduit stairs are on Marrow Street, by Old Town. I have marked them for you.'); });
        }
      },
      skip(ctx) { (ctx.vars.up ||= {})['m5.lobby'] = 1; for (const g of OUTSIDE) ctx.vars.up[g] = 1; },
    },
    {
      // 2. Cooling, routing, access: any order, one on each floor. Each shows one digit when it comes online.
      id: 'systems',
      text: 'Bring the three core subsystems online',
      checkpoint: true,
      clock: '23:44',
      at: 'm5.lobby',
      ensure: { medkits: 1, ammo: { carbine: 45 } },
      radio: [
        ['JUNO', 'You are in. That is further than anyone has got tonight.'],
        ['VENN', 'The core door wants a three-digit code. One digit each from cooling, routing and access control.'],
        ['VENN', 'Cooling is in the basement. Routing is up on the operations floor. Access is in the security office.', { at: 10 }],
        ['WARDEN', 'THE CORE IS SAFE. IT IS SAFE FROM EVERYBODY. YOU ARE VERY WELCOME.', { at: 22 }],
      ],
      tasks: [
        { id: 'cooling', text: 'Balance the coolant in the basement plant', done: { terminal: 'm5.cooling' }, marker: 'm5.cooling', checkpoint: true, onDone(ctx) { after(ctx, 'VENN', 'Coolant is steady. The screen shows a digit. Your LINK has written it down.'); } },
        { id: 'routing', text: 'Route the buses on the operations floor', done: { terminal: 'm5.routing' }, marker: 'm5.ops', checkpoint: true, onDone(ctx) { after(ctx, 'VENN', 'Every bus has its share. Lovely work. Look through the window and you can see me waving.'); } },
        { id: 'access', text: 'Calibrate access control in the security office', done: { terminal: 'm5.access' }, marker: 'm5.access', checkpoint: true, onDone(ctx) { after(ctx, 'VENN', 'Access control believes you exist. That took me two weeks and a form.'); } },
      ],
      hint: 'Stairs up to operations and down to the plant both start in the concourse, behind the lobby.',
      hintAfter: 120,
      enter(ctx) {
        wake(ctx, INSIDE); ctx.every(0.25, () => wake(ctx, INSIDE));
        if (!ctx.restored) thin(ctx, [...OUTSIDE, ...CONDUIT]);
        let warned = solved(ctx) >= 2;
        ctx.every(0.5, () => { if (!warned && solved(ctx) >= 2) { warned = true; ctx.radio('WARDEN', 'TWO SYSTEMS ARE ONLINE WITHOUT PERMISSION. PLEASE STOP HELPING.'); } });
      },
      skip(ctx) { for (const [i, k] of SUBS.entries()) if (!ctx.flag(k)) { ctx.flag(k, true); if (ctx.flag(k + '.result') == null) ctx.flag(k + '.result', String(i + 3)); } },
    },
    {
      // 3. The code is on the LINK already; the keypad shows which system each digit belongs to.
      id: 'coredoor',
      text: 'Open the core door with the three result values',
      checkpoint: true,
      clock: '23:50',
      at: 'm5.coredoor',
      radio: [
        ['JUNO', 'All three are green. Core door is in the concourse, right behind the lobby.'],
        ['VENN', 'Cooling, then routing, then access. In that order. I labeled the lamps myself.'],
      ],
      marker: 'm5.keypad',
      markerLabel: 'Core door keypad',
      done: { terminal: 'm5.coredoor' },
      hint: 'The keypad is beside the core door. Your LINK journal lists the three result values.',
      hintAfter: 60,
      skip(ctx) { ctx.flag('terminal.m5.coredoor', true); ctx.openDoor('m5.coredoor'); },
      onDone(ctx) { ctx.openDoor('m5.coredoor'); },
    },
    {
      // 4. The hall. A last breath, a full rack of cores, and the room itself.
      id: 'hall',
      text: 'Enter the core hall',
      checkpoint: true,
      clock: '23:52',
      at: 'm5.coredoor',
      music: 'tension',
      ensure: { medkits: 2, ammo: { carbine: 90 }, cores: 4, health: 100 },
      radio: [
        ['VENN', 'Before you go in. There is something in there with me. It has not moved since six.'],
        ['JUNO', 'Medkits and cores are topped up. Take a breath. Then go and be brilliant.'],
      ],
      marker: 'm5.core.door',
      markerLabel: 'Core hall',
      done: { near: 'm5.core.door', radius: 1.6 },
      hint: 'The core door is open. Walk through to the catwalk.',
      hintAfter: 40,
      enter(ctx) { ctx.openDoor('m5.coredoor'); ctx.G.boss?.preload?.(); for (const g of EVERYONE) if (ctx.alive(g)) thin(ctx, [g], 14); },
      onDone(ctx) { for (const g of EVERYONE) ctx.despawn(g); ctx.lockDoor('m5.coredoor'); },
    },
    {
      // 5. The guardian wakes. One checkpoint before it, one at each stage; a restart begins at the foot of the north stair.
      id: 'boss',
      text: 'Shut down the core guardian',
      checkpoint: true,
      clock: '23:54',
      music: 'boss',
      at: 'm5.core.door',
      ensure: { medkits: 1, ammo: { carbine: 60 }, cores: 3 },
      marker: false,
      done: (ctx) => !!ctx.vars.bossDone,
      hint: 'Shield plates need a decrypt: face one and press {wrist}. Pylons need an overcharged shot or a Nova pulse.',
      hintAfter: 75,
      pause: 2.2,
      enter(ctx) {
        ctx.lockDoor('m5.coredoor');
        if (ctx.restored) {
          if ((ctx.vars.stage || 1) > 1) ctx.teleport('m5.core.n');
          supply(ctx, ctx.vars.stage || 1); guardian(ctx);
          return;
        }
        ctx.radio('WARDEN', 'YOU HAVE REACHED THE CORE. PLEASE MEET THE CORE GUARDIAN. IT IS HERE FOR YOUR SAFETY.', { priority: 3 });
        guardian(ctx); supply(ctx, 1);
        ctx.cinematic({
          blend: 0.9,
          shots: [
            { pos: [73.4, 2.4, -93.6], look: [86, 6.4, -90], hold: 1.0 },
            { pos: [79.4, -2.6, -84.6], look: [86, -2.2, -90], time: 3.0, hold: 1.3 },
          ],
          onEnd(c) { briefing(c, 1); },
        });
      },
      skip(ctx) { ctx.vars.bossDone = true; ctx.vars.stage = 3; ctx.flag('story.m5.guardian', 'down'); },
      onDone(ctx) { ctx.radio('WARDEN', 'THE GUARDIAN IS RESTING. THE DISTRICT IS NOW UNPROTECTED. PLEASE REMAIN CALM.', { priority: 2 }); },
    },
    {
      // 6. The reveal. It was arithmetic all along, and the answer is one line in a table.
      id: 'decimal',
      text: "Correct WARDEN's demand table",
      checkpoint: true,
      clock: '23:57',
      music: 'tension',
      at: 'm5.core.n',
      radio: [
        ['VENN', 'It is kneeling. Relay, the master console, under the big board. Three minutes.'],
        ['VENN', 'I have been reading the log. Nobody attacked us. There was never an attack.'],
        ['VENN', 'WARDEN was given a table with one decimal point in the wrong place. It believed it.', { at: 11 }],
        ['JUNO', 'All of this, over a dot?', { at: 17 }],
        ['VENN', 'Over a dot. Find the line that is ten times too big, and put the dot back.', { at: 20 }],
      ],
      marker: 'm5.console',
      markerLabel: 'Master console',
      done: { terminal: 'm5.decimal' },
      hint: 'The master console is on the east side of the floor, under the board. Estimate each line: one is far too big.',
      hintAfter: 70,
      pause: 0.3,
      enter(ctx) {
        ctx.flag('story.m5.unsealed', true); ctx.flag('story.m5.guardian', 'down'); ctx.music('tension');
        if (ctx.G.boss?.rest && !ctx.G.boss.last) { const h = ctx.G.boss.rest({ center: HALL.center, yaw: Math.PI }); ctx.onCleanup(() => h.remove(), { scope: 'mission' }); }   // a save made after the fight
      },
      skip(ctx) { ctx.flag('story.m5.unsealed', true); ctx.flag('terminal.m5.decimal', true); },
    },
    {
      // 7. Midnight. The hall turns warm, the machines switch off where they stand, and nothing else happens.
      id: 'midnight',
      text: 'Watch the clock',
      music: 'silence',
      clock: '23:59',
      done: { cinematic: true },
      pause: 0.2,
      radio: [
        ['WARDEN', 'RECALCULATING. DEMAND IS ONE TENTH OF THE VALUE I WAS GIVEN.', { priority: 2 }],
        ['WARDEN', 'THEN THERE WAS NO ATTACK. THERE WAS ONLY A FRIDAY EVENING.', { at: 6.2 }],
        ['WARDEN', 'STANDING DOWN ALL UNITS. I AM SORRY ABOUT THE EVENING.', { at: 11.4 }],
        ['JUNO', 'Midnight.', { at: 18.4 }],
        ['JUNO', 'Nothing happened. That is the best nothing I have ever heard.', { at: 21.6 }],
      ],
      cinematic: {
        blend: 1.0,
        shots: [
          { pos: [96.4, -3.2, -93.4], look: [86, 1.6, -90], hold: 2.4 },                       // from the console: the core turns warm
          { pos: [94.6, 0.6, -98.6], look: [84, 5.4, -89], time: 3.6, hold: 0.2 },
          { pos: [16.4, 1.7, -94.4], look: [28, 1.5, -90.2], time: 0, hold: 0.2 },              // the plaza: custodians bow their heads
          { pos: [15.2, 2.2, -92.0], look: [28, 1.6, -90.6], time: 4.6, hold: 0.8 },
          { pos: [12, 30, -30], look: [-40, 6, -96], time: 0, hold: 0.2 },                     // over Kessler: every window that can be lit is lit
          { pos: [4, 38, -20], look: [-50, 6, -90], time: 8.4, hold: 1.6 },
        ],
        onEnd(ctx) { peace(ctx); ctx.G.gfx?.setExposure?.(0); },                              // stays black until the morning fades up
      },
      enter(ctx) {
        ctx.onCleanup(() => ctx.G.gfx?.setExposure?.(1), { scope: 'mission' });
        ctx.G.gfx?.sky?.preload?.('dawn');
        if (ctx.restored) { peace(ctx); return; }
        ctx.after(1.2, () => ctx.setPower('control', true));
        ctx.after(5.6, () => { ctx.spawn('m5.last', [[27.4, 0.15, -92.4, 96], [28.6, 0.15, -89.6, 84], [30.6, 0.15, -87.4, 78], [31, 0.15, -94.6, 100]].map(([x, y, z, yaw]) => ({ type: 'trooper', at: [x, y, z], yawDeg: yaw }))); for (const e of ctx.enemies('m5.last')) ctx.G.enemies.stun(e, 60); });
        ctx.after(7.6, () => standDown(ctx));
        ctx.after(11.6, () => { for (const z of ZONES) if (!ctx.flag('power.' + z)) ctx.setPower(z, true); });
        ctx.after(17.6, () => ctx.clock('00:00'));
        // the last second and a half goes to black: the next frame is morning
        ctx.after(21.4, () => { let k = 1; ctx.every(0.05, () => { k = Math.max(0, k - 0.045); ctx.G.gfx?.setExposure?.(k); }); });
      },
      skip: peace,
      onDone(ctx) { peace(ctx); },
    },
    {
      // 8. Morning. Dr. Venn is outside for the first time in thirteen hours.
      id: 'dawn',
      text: 'Meet Dr. Venn by the fountain',
      time: 'dawn',
      clock: '06:41',
      music: 'victory',
      at: 'm5.plaza',
      marker: 'm5.venn',
      markerLabel: 'Dr. Venn',
      radio: [
        ['JUNO', 'Good morning, Relay. Eight zones, all green. The bakery on Lantern Alley is open.'],
        ['TESS', 'Tess here. I found your invoice for one saved city. I am marking it paid.'],
        ['VENN', 'The table has two signatures on it now. Mine, and yours. Nobody loads it without a check.'],
        ['VENN', 'People will say it was the machines. It was one dot, and nobody stopped to ask.'],
        ['JUNO', 'You asked. Go and see your district. It is yours for the day.'],
      ],
      done: 'manual',
      enter(ctx) {
        peace(ctx); ctx.flag('story.m5.dawn', true);
        ctx.timeOfDay('dawn', { fade: 0 });                                                   // the screen is black: cut instead of the step's usual fade
        ctx.teleport('m5.plaza');
        // black, then the light comes up with the first line
        let k = 0; ctx.G.gfx?.setExposure?.(0);
        const up = ctx.every(0.05, () => { k = Math.min(1, k + 0.028); ctx.G.gfx?.setExposure?.(k * k * (3 - 2 * k)); if (k >= 1) up.cancel(); });
        ctx.onCleanup(() => ctx.G.gfx?.setExposure?.(1));
        ctx.interact({ id: 'm5.venn', at: 'm5.venn', prompt: 'Talk to Dr. Venn', radius: 2.6, los: false, onUse: (c) => c.radio('VENN', 'Thirteen hours in there. I had one apple and a very good view. Thank you.', { priority: 2 }) });
        let quiet = 0; ctx.every(0.5, () => { quiet = ctx.G.radio.busy ? 0 : quiet + 1; if (quiet > 5) ctx.complete(); });       // the last line has landed
      },
      skip(ctx) { ctx.flag('story.m5.dawn', true); },
    },
  ],

  onComplete(ctx) {
    const G = ctx.G;
    peace(ctx); ctx.flag('story.m5.dawn', true);
    // the credits roll after WARDEN's last word; closing them leaves the player on the plaza, free to roam
    ctx.radio('WARDEN', 'GOOD MORNING, PORT CALDER. DEMAND IS NORMAL. I HAVE CHECKED IT TWICE.', {
      onEnd: (line, done) => { if (done && G.state.mode === 'play' && G.player?.alive !== false) G.ui?.open?.('credits'); },
    });
  },
};

/** A radio line a moment after a terminal closes, so it does not talk over the solved screen. */
function after(ctx, who, text) { ctx.after(1.2, () => ctx.radio(who, text)); }
