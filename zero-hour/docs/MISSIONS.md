# ZERO HOUR: writing missions

This is the guide for level designers. A mission is one file in `src/game/missions/` that default-exports a plain
object: story data, a list of steps, and a few hooks. The runtime (`src/game/`, stream CAMPAIGN) does the rest:
objectives and markers for the HUD, radio, enemy groups and waves, checkpoints, going down and rebooting, saving,
rewards, replays and free roam.

You need this file and `docs/LEVELS.md` (beats, anchors, spawn groups). You do not need to read the runtime.

Contents: 1 Quick start · 2 The mission object · 3 Steps · 4 Conditions · 5 Places · 6 The hook context ·
7 Radio · 8 Enemies and waves · 9 Checkpoints, going down, saves · 10 Tasks, optional objectives, rewards ·
11 Free roam, unlocking, replays · 12 Pickups, items, credits · 13 Pacing for ages 9 to 14 ·
14 A complete example · 15 Checklist · 16 Reference for other streams

---

## 1. Quick start

1. Open your file: `src/game/missions/m1.js` … `m5.js` (side jobs go in `side.js`, which exports an array).
   The header (title, brief, time, clock, reward) is already filled in from `docs/LEVELS.md`. A mission with an
   empty `steps` list is listed as locked and cannot be started, so nothing half-built reaches a player.
2. Add steps. Run it:

   | URL | What it does |
   |---|---|
   | `play.html?dev=1&mission=m1&devhud=1` | Start the mission fresh at its start anchor |
   | `…&mission=m1&cp=<stepId>` | Start at a step. Earlier steps' `sets` flags are applied and their `skip` hooks run |
   | `…&dev=1&continue=1` | Continue from the dev save (the last checkpoint) |
   | `play.html?dev=1&arena=1&mission=m0&devhud=1` | The worked example from section 14, in the test arena |
   | `&standins=1` | Stand-ins for any of player, weapons, enemies that are not loaded. `standins=2` makes stand-in machines hostile |
   | `&no=enemies&standins=1` | Swap the real AI for passive stand-in machines (exact, repeatable test runs) |

   `devhud=1` adds a state line (step, condition, groups, waves) and two keys: **F9** completes the current step,
   **F10** reloads the last checkpoint. When the real HUD is not loaded it also draws the objective, markers,
   interact prompt and radio subtitles. Dev sessions save to their own slot (`campaign.dev`) and never
   touch a real playthrough.
3. In the console: `__ZH.missions.debug()` (live state), `__ZH.missions.validate()` (per mission: `errors`, `warnings`,
   and `missing`, the anchors and spawn groups the loaded level does not have),
   `__ZH.missions.skip()`, `__ZH.missions.goto('stepId')`, `__ZH.missions.restart()`.
4. Read the console. The validator reports unknown keys, broken conditions, banned words and pacing problems when the
   mission registers. **Errors stop the mission from registering.** Warnings are printed in dev.
5. Scripted tests: copy the pattern in `tools/campaign-mission.cjs` (drives the game with `G.advance` and virtual input).

The rules that keep a mission unbreakable are in section 9. Read that section before you write hooks.

---

## 2. The mission object

```js
export default {
  id: 'm2',                       // required, unique. The save key, flag prefix and URL name
  title: 'Signal Lost',
  brief: 'One or two sentences for mission select and the journal.',
  order: 2,                       // story order (default: the digits in the id)
  sector: 'comms',                // for the mission select screen
  time: 'night',                  // 'dusk' | 'night' | 'dawn': set when the mission starts
  clock: '20:50',                 // story clock the HUD shows
  timeAfter: 'dawn',              // optional: time of day once the mission is complete (M5)
  start: 'm2.start',              // where the player is placed when started from a menu (default '<id>.start')
  trigger: { at: 'm2.start', radius: 5 },   // free-roam briefing point (default: the start anchor, 5 m). false = none
  requires: ['m1'],               // optional: missions that must be done first (default: the previous story mission)
  side: false,                    // true = side job: outside the story order
  reward: { credits: 500 },       // paid once, on first completion (section 10)
  ensure: { weapons: ['sidearm'] },         // the least the player has at every step (section 9)
  music: 'tension',               // optional music state at mission start
  optional: [ /* optional objectives, section 10 */ ],
  steps: [ /* section 3 */ ],
  setup(ctx) {},                  // runs at every start AND after every restore. Build mission-long things here
  onStart(ctx) {},                // runs once, at a fresh start only
  onComplete(ctx) {},             // runs when the last step completes, before the reward is paid
  onAbort(ctx) {},                // runs when the player leaves the mission from the menu
};
```

`trigger` forms: an anchor name or position (walk in to start), `{ at, radius }`, or `{ at, radius, prompt: 'Talk to Tess' }`
(an interact prompt at that point instead of a walk-in). The trigger arms only after the player has been outside it,
so nobody is pulled into a mission the moment they finish or abort one.

`dev: true` marks a drill mission: registered only in the test arena, always available, no story achievements.

---

## 3. Steps

A mission is a list of steps, played in order. A step shows one objective, waits for one condition, then the next
step begins. Everything declarative in a step is created when it begins and removed when it ends.

```js
{
  id: 'breaker',                  // stable name: used by &cp=, goto, optional from/until and in checkpoint ids
  text: 'Reset the yard breaker', // the objective. '{interact}' style tokens become the bound key
  done: { near: 'm1.gate', radius: 4 },     // the completion condition (section 4)
  checkpoint: true,               // save here, before anything in this step is created (section 9)

  // talking
  radio: [['JUNO', 'Line one.'], ['VENN', 'Line two.', { at: 6 }]],   // section 7
  hint: 'The breaker is on the pillar by the door.',                   // Juno says this after hintAfter seconds
  hintAfter: 75,

  // things the step creates (all removed when it ends; all restored correctly after a reboot)
  spawn: 'm1.alley',              // enemy group(s) from the level's spawn points, or explicit lists (section 8)
  waves: { waves: ['m1.w1', 'm1.w2'], pause: 4 },
  interact: { id: 'm1.breaker', at: [2, 1.3, 6.4], prompt: 'Reset breaker', hold: 1, onUse(ctx) {} },
  pickups: [{ kind: 'cell', at: 'm1.crate', amount: 24 }],
  cinematic: { shots: [{ pos: [0, 9, 6], look: 'm1.gate', time: 2.5, hold: 0.5 }] },
  tasks: [ /* any-order sub-objectives, section 10 */ ],

  // markers. By default the marker comes from the condition (near, interact, terminal, tasks, last enemies)
  marker: 'm1.gate',              // or [refs], or false for none
  markerLabel: 'Substation gate',
  counter: 'Breakers',            // label for the automatic "n / total" counter

  // world state
  sets: { 'story.m1.gate_open': true },     // flags written when the step completes
  ensure: { medkits: 1, ammo: { carbine: 60 } },   // top-ups on entry (and after every reboot)
  time: 'night', clock: '20:10', music: 'combat',

  // failure
  timeLimit: 90,                  // or { seconds, text: 'Flood gate closes in', failText, onExpire(ctx) }
  fail: { flag: 'civ.dockhand.down' },      // a condition; when true the step fails
  failText: 'The relay was lost',           // the toast on failure. Then: back to the last checkpoint

  // hooks
  enter(ctx) {},                  // when the step begins AND when it is re-entered after a restore
  onDone(ctx) {},                 // once, when the condition is met
  exit(ctx) {},                   // when the step ends for any reason (completion, restore, abort)
  skip(ctx) {},                   // dev only: when &cp= jumps past this step (do what the step would have done)
  at: 'm1.gate',                  // dev only: where &cp=<this step> puts the player
  pause: 0.8,                     // seconds the ticked objective stays up before the next one
}
```

**What completes a step when there is no `done`** (first match): `tasks` → all tasks done; `waves` → every wave cleared;
`spawn` → those groups cleared; `interact` → every listed interactable used; `cinematic` → the camera move ends;
`radio` → the lines have been spoken; otherwise nothing does, and the validator warns: use `done: 'manual'` and call
`ctx.complete()` yourself.

Order on entry: checkpoint → `mission:step` event → time, clock, music → `ensure` → optional objectives → `spawn`,
`pickups`, `interact`, `waves`, `cinematic`, `radio` → `enter(ctx)` → conditions start listening.
On completion: `sets` → `onDone(ctx)` → `exit(ctx)` → everything the step made is removed → `pause` → next step.

Time limits are 1.5 times longer on the Story combat setting. Do not put a time limit on a puzzle
(`mathTimePressure` is a player's choice in settings, and the puzzle stream owns it).

---

## 4. Conditions

A condition is an object with exactly one type key. Use them for `done`, `fail`, tasks and optional objectives.

| Condition | True when | Notes |
|---|---|---|
| `{ near: ref, radius: 3, height: 3 }` | the player is within `radius` metres (horizontal) of a place | gives a marker; `latch: true` keeps it true |
| `{ visited: ref, radius: 3 }` | the player has been there during this step | latched `near` |
| `{ zone: 'substation' }` | the player has entered a named zone (sector id) | latched |
| `{ trigger: 'm3.dock_door' }` | the player entered a trigger volume the level placed | `trigger:enter` event |
| `{ flag: 'story.x' }` | the flag is truthy | `{ flag: 'x', is: 3 }` compares; an array needs all |
| `{ power: 'oldtown' }` | the zone has power | `on: false` for the opposite; array = all |
| `{ door: 'm1.gate' }` | the door is open | `open: false` for closed |
| `{ cleared: 'm1.alley' }` | the group was spawned and none are left | array = all; counter n / total |
| `{ waves: true }` | the step's waves are all cleared | or the `id` of one wave set |
| `{ destroyed: 5, type: 'drone', group: 'g' }` | that many machines were destroyed during this step | counter |
| `{ interact: 'm1.breaker' }` | the interactable was used | array = all of them; gives markers |
| `{ terminal: 'm1.sub' }` | the terminal's puzzle is solved (flag `terminal.<id>`) | array = all; counter; markers |
| `{ item: 'coupler', count: 3 }` | the player carries that many | counter |
| `{ pickup: 'cell' }` | a pickup was collected during this step: by kind, pickup id or item id | `count: n` |
| `{ event: 'door:opened', where: { id: 'x' }, count: 1 }` | a bus event fired during this step | `where` may be a function |
| `{ timer: 8 }` | that many seconds of gameplay passed in this step | |
| `{ radio: true }` | the step's radio lines have been spoken | |
| `{ cinematic: true }` | the step's camera move has ended | |
| `{ all: [c1, c2] }` | every child is true | counter n / total; markers for the unmet ones |
| `{ any: [c1, c2] }` | at least one child is true | "any route" objectives |
| `{ not: c }` | the child is false | |
| `(ctx) => boolean` | your function returns true | checked every frame: keep it cheap, no allocations |
| `true` / `'manual'` | at once / only by `ctx.complete()` | |

Counted conditions (`event`, `destroyed`, `pickup`, `interact`) count from the moment the step begins and start again
from zero when the step is re-entered after a reboot. If progress must survive a checkpoint inside the step, keep it in
flags or `ctx.vars` and test that instead (see the M4 pattern in section 9).

---

## 5. Places

Anywhere a place is expected (`at`, `near`, `marker`, `pos`, `look`, `start`) you may write:

- an anchor name from the level: `'m1.gate'` (also carries a facing direction)
- `[x, y, z]` in metres (Y up, +X east, +Z south)
- `{ anchor: 'm1.gate', offset: [0, 0, -3] }`
- `'player'`
- an object with a `pos`, or a function `(ctx) => place` for things that move

A missing anchor never crashes, but nothing can happen there: a `near` on it is never true, a spawn or pickup there
is skipped. The runtime warns in the console when a mission starts in dev (`m1: the world has no "m1.gaet"`), and
`__ZH.missions.validate().m1.missing` lists every anchor and spawn group the loaded level lacks. Prefer anchors to
numbers: when the level moves, the mission follows.

---

## 6. The hook context

Every hook receives `ctx`. The helpers are the supported way to do things: each one cleans up after itself when the
step ends and is recorded so that a checkpoint restore puts it back.

| Helper | What it does |
|---|---|
| **State** | |
| `ctx.vars` | your own scratch state (plain JSON). Saved in checkpoints, rewound with them |
| `ctx.flag(key)` / `ctx.flag(key, value)` | read / write a world flag (saved; drives doors, power, lights) |
| `ctx.count(...keys)` | how many of those flags are set |
| `ctx.restored` | true while a step is being re-entered after a restore |
| `ctx.step`, `ctx.stepIndex`, `ctx.stepTime`, `ctx.time`, `ctx.mission`, `ctx.player`, `ctx.G` | the obvious |
| **Places** | |
| `ctx.anchor(name)`, `ctx.pos(ref)`, `ctx.playerPos()`, `ctx.distance(ref)`, `ctx.near(ref, radius)` | queries |
| `ctx.teleport(ref, yaw)` | move the player (scripted moments only) |
| **Enemies** | |
| `ctx.spawn(group)` / `ctx.spawn(group, [{ type, at, yaw, patrol, alert }], { alert })` | spawn a group; returns the machines |
| `ctx.enemies(group)`, `ctx.alive(group)`, `ctx.cleared(group)`, `ctx.despawn(group)` | queries and quiet removal |
| `ctx.waves({ waves, pause, startDelay, label, radio, onWave, onClear, onDone })` | waves started from a hook |
| **Talking and HUD** | |
| `ctx.radio(who, text, opts)` (alias `ctx.say`), `ctx.radioSeq([[who, text], …])` | radio lines (section 7) |
| `ctx.objective(text)` | change the objective text of this step |
| `ctx.counter(n, total, label)` / `ctx.counter(null)` | your own "label n / total" under the objective |
| `ctx.marker(ref or [refs] or null, { label })` | replace this step's markers |
| `ctx.addMarker(ref, { label, kind })` → `{ remove() }` | one more marker. kind: `objective`, `optional`, `enemy`, `info` |
| `ctx.toast(text, kind)` | a short HUD message. kind: `info`, `good`, `warn` |
| `ctx.music(state)`, `ctx.timeOfDay(name)`, `ctx.clock('23:40')` | presentation |
| `ctx.cinematic({ shots: [{ pos, look, time, hold }], blend, skippable, onEnd })` | scripted camera; the player is frozen and safe |
| **World** | |
| `ctx.setPower(zone, on = true)` | restore or cut a power zone (flag `power.<zone>`) |
| `ctx.door(id)` → `{ open(), close(), lock(), unlock(), isOpen, locked }`; `ctx.openDoor(id)`, `ctx.unlockDoor(id)`, `ctx.lockDoor(id)` | doors |
| `ctx.puzzle({ id, type, level, … }, { onSolved, onClose })` | open a math terminal screen directly |
| `ctx.interact({ id, at, prompt, hold, radius, los, locked, once = true, onUse(ctx, handle) })` | an interactable for this step |
| **Giving and taking** | |
| `ctx.give({ weapon, ammo, item, count, def, credits, cores, medkits })` | hand things over without a pickup |
| `ctx.giveWeapon(id, ammo)`, `ctx.giveItem(id, n, def)`, `ctx.takeItem(id, n)`, `ctx.hasItem(id, n)`, `ctx.credits(n)` | shortcuts |
| `ctx.pickup({ kind, at, amount, item, weapon, def, label, id })` | a physical pickup for this mission |
| **Time and events** | |
| `ctx.after(seconds, fn)` / `ctx.every(seconds, fn, { count })` → `{ cancel() }` | gameplay-time timers. Never use `setTimeout` |
| `ctx.on(event, fn)` | listen to a bus event until the step ends |
| `ctx.onCleanup(fn)` | run `fn` when the step ends |
| **Flow** | |
| `ctx.complete()` | finish the step now |
| `ctx.fail(text)` | fail the step: toast, short reboot, back to the last checkpoint |
| `ctx.checkpoint(label)` | save in the middle of a step (section 9) |
| `ctx.goto(stepId)` | jump to another step (rare; prefer a straight line) |
| `ctx.log(...)` | console output in dev only |

`after`, `every`, `on`, `onCleanup`, `interact` and `addMarker` belong to the current step. Pass `{ scope: 'mission' }`
as the last options object to keep one for the whole mission (use that only inside `setup`).

Time in hooks is gameplay time: it stops in menus, in puzzles and during a reboot.

---

## 7. Radio

```js
radio: [
  ['JUNO', 'Relay, the gate is ahead. Press {interact} at the panel.'],
  ['VENN', 'That transformer is older than I am.', { at: 6 }],        // 6 s after the step begins
  ['WARDEN', 'DEMAND TABLE LOCKED.', { priority: 3 }],                 // cuts in
  ['JUNO', 'One for later.', { keep: true }],                          // still spoken if the step ends first
]
```

- Speakers: `JUNO`, `VENN`, `TESS`, `WARDEN`, `RELAY` (the player, rarely), `LINK` (the wrist computer). Any other
  name is a bystander: `['MR. ABARA', 'Thank you!']`.
- A line stays up for about 1 second plus 0.3 per word (1.8 to 9 seconds). Keep lines under 20 words. One idea per line.
- Lines queue. Lines that have not started when their step ends are dropped (no stale chatter), unless `keep: true`.
- Priorities: `0` chatter (dropped if anyone is talking), `1` normal, `2` high (jumps the queue), `3` critical
  (interrupts). Use 2 and 3 sparingly: a warning that matters now.
- Step radio is spoken again after a page reload or a menu restart, and stays quiet after an ordinary reboot.
- **Never use the words kill, die, dead or death** in any text. Machines go offline, are disabled or shut down. The
  player goes down and reboots. The validator rejects the mission otherwise.

---

## 8. Enemies and waves

Types: `drone`, `hound`, `trooper`, `turret`, `aegis`. Groups are named `<mission>.<place>`; the level registers
spawn points per group (`docs/LEVELS.md`), and `spawn: 'm1.alley'` uses them. For a small scripted group, list it:

```js
spawn: [{ group: 'm1.roof', list: [{ type: 'drone', at: 'm1.roof_a', patrol: ['m1.roof_a', 'm1.roof_b'] },
                                   { type: 'trooper', at: [12, 0, -30], alert: true }] }],
```

Waves spawn one group at a time, the next one `pause` seconds after the last machine of the previous goes offline:

```js
waves: {
  waves: ['m4.yard_1', 'm4.yard_2', [{ type: 'aegis', at: 'm4.yard_gate' }]],
  pause: 4, startDelay: 1, label: 'Wave',
  radio: { 2: ['JUNO', 'More of them, from the gate.'] },
  onWave(n, ctx) {}, onClear(n, ctx) {}, onDone(ctx) {},
},
```

The HUD shows `Wave 2 / 3`. When two or fewer machines remain in a fight, they get markers, so nobody hunts for the
last drone. Ambient patrols are removed when a mission starts and stay away while it runs.

Difficulty is the player's setting (`G.prefs.combat`: story, standard, veteran) and belongs to the AI stream. Do not
scale counts yourself.

---

## 9. Checkpoints, going down, saves

**How it works.** A step with `checkpoint: true` saves the game the moment it begins, before the step creates
anything. Step 0 always saves. The save holds: the player (position, health, shield), weapons and ammunition,
charge cores, inventory and credits, **all world flags**, the time of day, `ctx.vars`, which step is running, the
enemy groups that were alive and the mission's pickups.

When the player goes down, the screen shows a 2.4 second reboot and the game returns to that save with full health:
flags rewind, the step's machines and pickups come back, the step is entered again (`enter` runs with
`ctx.restored === true`), radio stays quiet. "Load checkpoint" in the pause menu, a failed step, and Continue after
closing the browser do exactly the same. There is no other save.

**Rules that keep a mission unbreakable**

1. **Checkpoint before every fight and every puzzle.** The validator warns about a fight without one.
2. **Flags are the world.** Anything that must still be true after a reboot or a reload (a door is open, a relay is
   on, a civilian is safe) must be a flag: `sets`, `ctx.flag`, `ctx.setPower`, `ctx.door`. Doors, lights and terminals
   redraw themselves from flags.
3. **`ctx.vars` is for your own bookkeeping**, and it is saved too. Module-level variables in your file are not:
   never keep state there.
4. **Use the helpers to create things.** `ctx.spawn`, `ctx.interact`, `ctx.pickup`, `ctx.after`, `ctx.on` clean up when
   the step ends and are rebuilt on restore. A raw `G.bus.on` or `G.enemies.spawn` in a hook leaks.
5. **`enter` runs again after a restore.** Write it so that running it twice is harmless: build from flags and vars.
   Guard one-off flourishes with `if (!ctx.restored)`.
6. **`setup` runs at every start and after every restore.** Give mission-long pickups and interactables a stable `id`:
   a collected pickup with an id does not come back.
7. **`ensure` is the safety net.** `ensure: { weapons, ammo: { carbine: 60 }, medkits: 1, cores: 1, health: 60 }` on the
   mission or a step is topped up on every entry and after every reboot, so a checkpoint taken with empty pockets can
   never trap anyone. Put a mission-level `ensure: { weapons: ['sidearm'] }` in every mission (the sidearm never runs dry).
8. **Never use real time.** No `setTimeout`, `Date.now()` or `performance.now()`: use `ctx.after`, `ctx.stepTime`, `{ timer }`.
9. **A step the player can leave unfinished must still be completable when they come back.** Do not close a door behind
   the player unless the objective is on their side of it.

**Checkpoints inside a long step** (M4's bays in any order, a boss with stages). Either give a task
`checkpoint: true`, or call `ctx.checkpoint('label')` from a hook. After a restore the step is entered again from
`enter` with flags and vars as they were at that moment, finished tasks stay finished, and groups that were alive
come back (the whole group, not only its survivors). Build the step from that state:

```js
{
  id: 'bays', text: 'Bring the three bays back online', checkpoint: true,
  tasks: [
    { id: 'a', text: 'Bay A', done: { terminal: 'm4.bay_a' }, checkpoint: true },
    { id: 'b', text: 'Bay B', done: { terminal: 'm4.bay_b' }, checkpoint: true },
    { id: 'c', text: 'Bay C', done: { terminal: 'm4.bay_c' }, checkpoint: true },
  ],
  enter(ctx) {
    // each bay's guards arrive when its terminal is restored. Groups alive at a checkpoint come back by themselves
    ctx.on('terminal:solved', (e) => { if (e.id.startsWith('m4.bay_')) ctx.spawn(e.id + '.guards'); });
  },
},
```

**Free roam.** Outside missions the game autosaves when something worth keeping happens (a pickup, a terminal, a
purchase, a flag) and every 45 seconds when no machines are alert. Going down in free roam costs nothing: the player
wakes at the last autosave point with everything they had, and nearby patrols are cleared.

---

## 10. Tasks, optional objectives, rewards

**Tasks** are sub-objectives of one step that can be done in any order. The step completes when every task is done
(and its own `done`, if it has one).

```js
tasks: [
  { id: 'east', text: 'Restore the east relay', done: { terminal: 'm2.relay_e' } },
  { id: 'west', text: 'Restore the west relay', done: { terminal: 'm2.relay_w' }, onDone(ctx) {}, checkpoint: true, marker: 'm2.relay_w' },
],
```

**Optional objectives** run alongside the steps and never block the mission.

```js
optional: [
  { id: 'quiet', text: 'Reach the roof without being seen', done: { trigger: 'm2.roof' }, fail: { event: 'combat:state', where: { state: 'combat' } },
    from: 'approach', until: 'roof', reward: { credits: 60 } },
  { id: 'logs', text: 'Find both maintenance logs', done: { flag: ['log.m2_a', 'log.m2_b'] }, marker: null, reward: { credits: 40 } },
],
```

`from` / `until` are step ids: the objective appears when `from` begins and is missed if `until` ends first. Without
them it lasts the whole mission. A step may also carry its own `optional: { … }`, which lives for that step only.
The optional reward is paid the first time it is ever earned.

**Rewards**: `reward: { credits, cores, medkits, items: { id: n | { count, def } }, weapon: 'carbine' | [ids] }`.
The mission reward is paid once, on first completion. A replay pays 20% of the credits and nothing else.
Rewards in `docs/LEVELS.md` are already in the mission headers.

---

## 11. Free roam, unlocking, replays

- States: `locked` → `available` → `active` → `done`. A story mission becomes available when the previous one is done
  (or when its `requires` list is). The runtime emits `mission:unlocked`. Side jobs with no `requires` are always available.
- In free roam the next available missions show a marker at their trigger. Walking in starts the mission where the
  player stands, with a fade of the time of day. From mission select the player is placed at `start`.
- Leaving a mission from the menu (abort) puts the world back exactly as it was when the mission began.
- A finished mission can be replayed from mission select. The replay runs in the world as it was before the mission
  was first played: its flags are rewound, its own pickups return, and the items it handed out are set aside. What
  the player owns (weapons, credits, upgrades) is kept. When the replay ends the world returns to its finished state
  and anything collected on the way is kept. You do not need to write anything for this to work, provided the mission
  follows rule 2 of section 9.
- Between missions `G.missions.active` is null and the district belongs to the ambient rules: each unsecured power
  zone gets at most one small patrol from the level's `ambient.<zone>` spawn group, placed out of sight and far from
  the player, and a zone whose power is restored stays clear.

---

## 12. Pickups, items, credits

```js
pickups: [{ kind: 'cell', at: 'm1.crate', amount: 24 }]                      // in a step
ctx.pickup({ id: 'coupler_1', kind: 'item', item: 'coupler', at: 'm3.shelf_a', label: 'Phase coupler',
             def: { name: 'Phase coupler', desc: 'Dr. Venn needs three.', kind: 'quest', max: 3 } });
```

Kinds: `cell` (energy cells: ammunition for every weapon the player owns), `medkit`, `credits`, `salvage`, `core`
(a charge core), `weapon` (`weapon: 'carbine'`), `item` (`item: id`, with `def` the first time). Pickups glow, lie on
the ground and are collected by walking over them; one that does not fit (full medkits, full cores) stays where it is.

- Items: `kind: 'quest'` (story objects), `'key'` (opens something: test it with `ctx.hasItem` or `{ item }`),
  `'consumable'`. Take a delivered item back with `ctx.takeItem`.
- Medkits heal 60 and the player carries three (more with the pouch upgrade). They are used with the heal key.
- Machines drop salvage (credits) and sometimes cells or a medkit. The table leans towards what the player is short
  of. `G.pickups.dropsEnabled = false` in a hook switches that off for a scripted sequence (switch it back in `exit`).
- Mission pickup ids are stored as `<mission>.<id>`; write the short id in conditions: `{ pickup: 'coupler_1' }`.

---

## 13. Pacing for ages 9 to 14

The player is nine to fourteen, owns a console, and did not come here for homework. Each mission should run
12 to 20 minutes and be finishable by a nine year old on the Story setting.

1. **Teach one thing at a time.** One new idea per step: a control, a machine type, a puzzle type. The first time a
   machine type appears, it appears alone, in the open, after a line that names it. Only then mix it with others.
2. **Checkpoint before every fight and every puzzle**, and after anything the player would hate to repeat (a long
   climb, a long conversation). Aim for a checkpoint every 2 to 3 minutes; never more than four steps apart.
3. **Never strand the player.** Mission-level `ensure: { weapons: ['sidearm'] }`. Before a hard fight,
   `ensure: { medkits: 1, ammo: { … } }`. Put cells before a fight, not after it.
4. **Objectives are one short sentence that starts with a verb**: "Reset the yard breaker". No more than about six
   words where possible. If you need "and", it is two steps or two tasks.
5. **Always show where to go.** Every step has a marker unless finding the thing is the point, and then a `hint` arrives
   after about a minute. Write the hint as what to do, never as what the player did wrong.
6. **Fights are short.** Two or three waves, 2 to 5 machines each, with a breath between. One Aegis is an event, not a
   crowd. After a fight, give 20 to 30 seconds of quiet: a line from Juno, a walk, a view.
7. **Alternate.** Move, fight, think, talk. Two puzzles in a row or two fights in a row need a reason.
8. **The math belongs to the place.** A terminal restores this relay; the numbers are this substation's numbers. Say
   why in one radio line before the terminal. Never stack a time limit on a puzzle.
9. **Failure is cheap and kind.** A reboot costs seconds. Fail conditions (protect, escort, timer) need a checkpoint
   right before them and a `failText` that says what happened in plain words.
10. **Talk less.** Two or three lines when a step begins, none over the middle of a fight, one when it ends. Lines
    under 20 words. Juno is warm and practical; Venn explains; Tess jokes; WARDEN is calm and wrong.
11. **Reward curiosity.** One optional objective per mission that asks for looking around (a log, a cache, a rooftop),
    never for perfection.
12. **End on a win.** The last step is short and safe: walk to a view, hear the line, see the lights come on.

Words: machines go offline, are disabled or shut down. People are safe, stranded, rescued. The player goes down and
reboots. No kill, die, dead or death, anywhere.

---

## 14. A complete example

`src/game/missions/m0_arena.js`: "Field Drill", playable at `play.html?dev=1&arena=1&mission=m0&devhud=1`.
It uses each part of the DSL once. This listing is the shipped file.

<!-- example:m0_arena.js -->
```js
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
```
<!-- /example -->

What to notice:

- Five steps, one idea each: move, collect, interact, fight, return. The fight is the fourth thing the player does.
- The checkpoint and the medkit come immediately before the fight. The camera shows where the machines will come from.
- Step 3 has no `done`: using the breaker completes it. Step 4 has no `done`: clearing the waves completes it.
- `sets` and `ctx.setPower` write flags, so the yard stays powered after a reboot or a reload.
- `setup` places the token with a stable id: collected once, it never comes back, however often `setup` runs.
- The optional objective asks the player to climb something they can see from the start pad.

---

## 15. Checklist before you hand a mission in

- [ ] `__ZH.missions.validate().<id>` shows no errors, no warnings and nothing `missing` (run it in the district, not the arena).
- [ ] Played start to finish on the Story setting without the dev keys.
- [ ] Went down in every fight on purpose: the reboot returns to a sensible place and the fight starts again.
- [ ] Reloaded the page at every checkpoint (`&dev=1&continue=1`): the mission continues and looks right.
- [ ] Used `&cp=<stepId>` for each checkpoint step: the world is in the right state (add `skip` hooks where it is not).
- [ ] Finished it, then replayed it from mission select: it can be completed a second time.
- [ ] Every step has a marker or a hint. Every fight and puzzle has a checkpoint before it.
- [ ] Mission-level `ensure: { weapons: ['sidearm'] }`; cells and a medkit before the hardest fight.
- [ ] No line over 20 words. No banned words. Each speaker sounds like themselves.
- [ ] The console is clean.

---

## 16. Reference for other streams

Everything below is published on `G` by the CAMPAIGN stream. Call it with optional chaining.

### G.missions

| Member | |
|---|---|
| `list()` | `[{ id, title, brief, order, state, time, clock, sector, side, dev, ready, completions, best, reward, optional: [{ id, text, done }], canContinue }]` in story order. `state`: `locked`, `available`, `active`, `done` |
| `state(id)`, `def(id)` | one mission's state / its normalised definition |
| `start(id, checkpoint?, { teleport })` | start or replay. `checkpoint`: `true` or `'last'` continues the saved run of that mission; a step id is the dev jump |
| `active` | `{ id, title, step, stepId, steps, text, replay, elapsed, downs }` or `null`. One reused object: read it, do not keep it |
| `objective` | `{ text, done, mission, title, step, steps, roam, hint, tasks: [{ id, text, done }], optional: [{ id, text, done, failed }], counter: { n, total, label, next } or null, timer: { remaining, total, label } or null }`, or `null` when there is nothing to show. In free roam `roam` is true and `text` names the next mission. Reused objects: poll every frame, allocate nothing |
| `markers` | `[{ id, pos (Vector3), label, kind, distance, visible }]`. `kind`: `objective`, `optional`, `enemy`, `mission` (a briefing point in free roam), `info`. Reused: poll it |
| `clock` | the story clock string, e.g. `'20:50'` |
| `restart()`, `restartCheckpoint()`, `abort()` | pause-menu actions |
| `register(def)`, `validate()`, `debug()`, `skip()`, `goto(stepId)`, `complete()` | registration and dev tools |

### G.interact

`add({ id, pos, radius = 2.4, prompt, hold = 0, enabled = true, los = true, locked, once, priority, size, cone, onUse(handle, G) })`
returns a handle `{ remove(), enabled, prompt, … }` whose fields may be changed at any time. `pos` is a Vector3,
`[x, y, z]`, an object with a `.pos`, or a function. `radius` is measured from the player's eye. `prompt` and `locked` may be strings or functions; when
`locked` yields text, that text is shown instead of the prompt and use is refused. `onUse` returning `false` also refuses.

`target` is `{ id, prompt, key, hold, progress (0..1), locked, pos, distance, handle }` or `null`: the HUD shows
`[key] prompt` and a bar while `hold > 0`. Also `remove(id)`, `get(id)`, `list`, `use()`, `suspend(bool)`.
With `settings.holdToInteract` off (the default) one press starts a hold and a second press cancels it; with it on,
the key must stay down.

### G.radio

`say(who, text, { priority, duration, interrupt, tag, onStart, onEnd })` → line handle `{ state, cancel() }`;
`seq([[who, text, opts], …])`; `current` (`{ who, text, duration, priority, speaker: { id, name, full, role, color } }` or null);
`busy`, `remaining`, `queue`, `skip()`, `clear({ tag, current })`, `speakers`, `duration(text)`.

### G.checkpoints

`save(id)`, `saveRoam(reason)`, `load()` (Continue), `hasSave()`, `summary()` (`{ mission, title, step, text, at }`
for the title screen), `last` (`{ id, mission, at, step }`), `rebooting`, `rebootProgress` (0..1).

### G.economy, G.inventory, G.pickups

- `G.economy`: `credits`, `earned`, `spent`, `add(n, reason)`, `canAfford(n)`, `spend(n, reason)` → boolean.
  The shop should spend with reason `'purchase'` (the "Valued Customer" achievement counts those).
- `G.inventory`: `count(id)`, `has(id, n)`, `add(id, n, def)`, `remove(id, n)`, `use('medkit')`, `list()` →
  `[{ id, name, desc, kind, count, max }]`, `def(id)`, `define(def)`, `max(id)`, `space(id)`, `upgradeDefs`
  (`{ id, name, desc, max, cost: [per level] }` for `core_rack`, `medkit_pouch`, `plating`, `capacitor`, `magnet`,
  `scanner`), `upgradeLevel(id)`, `addUpgrade(id)` (applies the effect; the shop takes the payment first).
- `G.pickups`: `spawn({ kind, pos, amount, weapon, item, def, id, label, pop, tag })` (called before a session starts
  it registers a persistent world pickup: flag `pickup.<id>` once collected), `define(spec)`, `clear(tag)`, `list`,
  `kinds`, `dropsEnabled`.

### G.journal, G.achievements, G.prefs

- `G.journal`: `radioLog()` → `[{ who, text, mission, at }]` (newest last, capped), `dataLogs()` →
  `[{ id, title, text, order, at }]` (found logs, oldest first), `logCount()` → `{ found, total }`,
  `defineLog({ id, title, text, sector })` (the level registers every log so the total is known), `objectives()`, `entries()`.
  A log is found by the flag `log.<id>` or the event `log:found { id, title, text }`.
- `G.achievements`: `list()` → `[{ id, title, desc, hidden, unlocked, at, progress, goal }]`, `has(id)`, `unlock(id)`,
  `progress(id)`, `count()` → `{ unlocked, total }`, `catalogue`.
- `G.prefs`: the active profile's `prefs` slice: `{ combat: 'story' | 'standard' | 'veteran', mathGrade, mathAuto, mathDistance, skills }`.

### Events emitted by this stream

| Event | Payload |
|---|---|
| `mission:start` | `{ id, title, brief, replay, resumed? }` |
| `mission:step` | `{ id, step, stepId, title, total }` |
| `mission:complete` | `{ id, title, first, replay, reward, time, downs, optional: { done, total }, dev, side }` |
| `mission:unlocked` / `mission:abort` | `{ id, title }` / `{ id }` |
| `mission:wave` | `{ id, waves, wave, total, cleared?, done? }` |
| `objective` | `{ text, done?, optional?, task?, failed?, id?, reward? }` |
| `radio` / `radio:end` | `{ who, text, duration, id, color, priority, tag }` / `{}` when the channel goes quiet |
| `checkpoint` / `autosave` | `{ id, mission }` / `{ reason }` |
| `checkpoint:reboot` | `{ seconds, kind: 'down' or 'fail', text }`: show the reboot screen for `seconds` |
| `player:respawn` | `{ pos, kind }` when the reboot ends |
| `interact:target` / `interact:used` / `interact:denied` | `{ target }` / `{ id }` / `{ id }` |
| `pickup` | `{ kind, amount, pos, id, item, weapon, label, tag }` |
| `credits:changed` / `inventory:changed` / `inventory:used` | `{ credits, delta, reason }` / `{ id, count, delta }` / `{ id }` |
| `achievement` / `journal:log` | `{ id, title, desc }` / `{ id, title }` |
| `cinematic:start` / `cinematic:end` | `{ letterbox, skippable }` / `{ skipped }` |
| `ambient:patrol` | `{ zone, size }` |

Events this stream listens to: `player:down`, `enemy:destroyed`, `combat:state`, `terminal:solved`, `trigger:enter`,
`zone:enter`, `log:found`, `power:changed`, `flag`, `flags:restored`, `math:answered`, `ability:used`.
