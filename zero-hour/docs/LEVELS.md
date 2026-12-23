# ZERO HOUR: level and mission design

Read `docs/CONTRACTS.md` first (story bible in section 1, the district map in section 7), then `docs/KIT.md`
(how to build) and `docs/MISSIONS.md` (how to script). This file says **what** each sector and mission must be.
One designer owns a sector and its mission together.

## Rules for every sector

- Build only inside your rectangle, including your own ground. You may **dress** the sidewalk and road that
  adjoin it (props, barricades, vehicles, decals, lights, triggers, spawns) but never replace street surfaces.
- Line your gates and doors up with the openings in CONTRACTS section 7. Fences and walls sit on the rectangle edge.
- Believable first: real proportions, a reason for every room, signage, wear, clutter with a story.
  Every interior the player can enter is finished: floor, walls, ceiling, lights, furniture, something to find.
- Light for the night: pools of light and darkness, one or two colour accents per space, a silhouette
  against the sky from every approach. Fixtures stay dark until their power zone is restored, except
  battery emergency lights (dim red or amber), fires, vehicle hazards and machine sensors (`always: true`).
- Name anchors `<mission>.<place>` (for example `m2.gate`), enemy groups `<mission>.<beat>`, terminals,
  doors, caches and logs `<mission>.<name>` or `<sector>.<name>`. Ambient patrols: `ambient.<sector>`.
- Each sector hides at least two equipment caches (one behind a math lock) and two data logs that tell a
  piece of the story bible from a bystander's point of view. Reward looking up, behind and under.
- Pacing for ages 9 to 14: teach one thing at a time, checkpoint before every fight and every terminal,
  leave ammunition and a medkit before each hard beat, and give at least two routes into every objective.
- Encounters are small and readable: three to six machines at once, introduced one type at a time.
  Machines only. Nobody is hurt on screen.
- After your mission the sector stays worth visiting: a secured, lit, lived-in place in free roam.
- Zone names for `kit.zone` and power: your sector id. Call `ctx.setPower(zone, true)` at the story beat.
- Performance: stay inside the budgets in CONTRACTS section 2. Instance props, reuse materials.

## Mission 1: Blackout (sector `oldtown`, dusk 19:40)

**Place.** Old Town: a block of brick walk-ups over storefronts, ringed by Marrow, Kessler, Harbor and Tanner.
Perimeter rows about 14 m deep face the streets. Lantern Alley (x = -60, 4 m wide) cuts north to south and a
cross alley (z = 0) runs west to east; where they meet is **Lantern Court**, a cobbled courtyard with the
neighbourhood transformer in a cage, a big tree, shuttered market stalls, laundry lines and strings of
bulbs that come alive when the power returns. Enterable: **Okafor Salvage & Supply** (Tess's shop and the
safehouse, on the court), one more small shop interior, an apartment stairwell that leads to the roofs, and
fire escapes. Awnings, hand-painted signs, bins, bikes, a mural.

**Start.** `m1.start` (-116, 0, 44): the Grid Response van at the Harbor and Tanner corner.

**Beats.**
1. Juno on the radio. Walk east; the road is blocked by barriers: mantle over (movement).
2. Equipment case by the van: take the VOLT sidearm (interact, collecting equipment).
3. Lantern Alley from Harbor Street: a roller shutter stuck half open: crouch under. Dark: flashlight prompt.
4. First contact: one Wasp drone scanning the alley (shooting, reloading). Then a Hound from a side door. Checkpoint first.
5. A fused lock on the court gate only breaks to an overcharged shot: open LINK (Q), solve, press Z, fire (the wrist computer and abilities).
6. Lantern Court: two drones and a hound around the transformer. Terminal `m1.transformer` (`load-balance`).
7. Power: Old Town and its street lamps flicker on, bulbs and signs light, residents appear at windows and doors.
   WARDEN notices: four drones and two hounds come down Marrow Street. Hold the court. Checkpoint first.
8. Meet Tess; the shop opens. Reward 400 credits and a medkit. Unlocks Mission 2.

**Optional.** Reach the roof cache by the fire escape (ladders). Find two data logs.

## Mission 2: Signal Lost (sector `comms`, night 20:50)

**Place.** Meridian Relay Station: a fenced compound with a guard booth and sliding gate on Marrow Street,
a yard of service trucks, ground-mount dishes and a generator shed, and a two-storey station: lobby,
offices and break room, a server hall, an upstairs control room with windows over the yard, a UPS room,
and a roof with a dish array. Behind it the lattice relay tower with a ladder to a platform at 12 m.
A side door opens onto Kessler Avenue from the inside and stays open as a shortcut.

**Beats.**
1. The gate keypad `m2.gate` (`keypad`; the clue is on the guard booth clipboard and a sign). Or climb in over a truck by the west fence.
2. Yard: the first turret (sweeping beam: avoid it, shoot it, or cut its breaker) and two Custodian troopers who use cover. Checkpoint first.
3. Inside on emergency lighting. UPS room: `m2.ups` (`battery`). The station's lights return (`comms` power).
4. Server hall: the first Aegis and its encrypted shield: aim, Q, solve to drop the shield for a few seconds. Checkpoint first.
5. Roof: align the dish, `m2.dish` (`dish-angle`), while drones harass.
6. Uplink: Dr. Venn's first transmission explains WARDEN, midnight, and the phase couplers stored at Pier 9. Reward 500 credits. Unlocks Mission 3.

**Optional.** The security locker (math-locked cache) holds the PULSE carbine. Three data logs. The tower platform cache.

## Mission 3: The Supply Run (sectors `warehouse` and `waterfront`, night 22:00)

**Place.** Pier 9: Warehouse A (open bays, pallet racking, a forklift, an office mezzanine) and Warehouse B
(secured, a caged store), a yard of container stacks you can climb, loading docks, skylights. Breakwater
Works next door: pump house, a gantry crane on rails, fuel dock, net and buoy stores, and a pier running
out to z = 140 with a moored workboat. The quay side is open; water laps under everything.

**Routes into Pier 9.** The yard gate on Harbor (a turret and troopers), the roof by way of the container
stacks and a skylight, or the side office door on Kessler with a keypad `m3.side` (`sequence`).

**Beats.**
1. Get in by any route. Checkpoint inside.
2. Four dock workers are sheltering in Warehouse A's office. Share out the supplies fairly: `m3.supplies` (`distribute`).
   Then clear the yard (hounds and drones in two small waves) so they can run for the safehouse (`civ.*` flags).
3. Warehouse B cage: `m3.cage` (`percent-load`). Collect three phase couplers from the racks and the mezzanine.
   Taking the last one drops the shutters: an Aegis and two troopers. Checkpoint first, cells and a medkit nearby.
4. Bring the couplers to Tess. Reward 600 credits. Unlocks Mission 4.

**Optional.** "High Tide" at the pump house: `side.pumps` (`flow-ratio`) restores `waterfront` power and pays 250.
Caches on the workboat and on a crane walkway. Two data logs. Ammunition is deliberately scarce here: place it sparingly but fairly.

## Mission 4: Gridlock (sectors `substation` and `garage`, night 23:00)

**Place.** Breakwater Substation: a walled switchyard on gravel with concrete pads: rows of transformers
with radiator fins and bushings, gantries carrying bus bars and insulator strings, capacitor banks, cable
trenches under grates, lightning masts, a control hut, hazard signage. Kessler Parking beside it: three
levels of ramps, columns and parked cars, a stair tower on Harbor, and a roof that overlooks the yard.
A cable gantry crosses Coil Alley from the garage roof to the substation wall.

**Beats.**
1. Get in: the side gate on Coil Alley, or over the gantry from the garage roof. The main gate opens from inside.
2. Bring three bays online, any order: `m4.bay1` (`percent-load`), `m4.bay2` (`fraction-route`), `m4.bay3` (`flow-ratio`).
   Each one wakes a wave: drones and hounds, then troopers with a turret, then two Aegis with support.
   Resupply crate between waves. Checkpoint before each bay.
3. Control hut: the master breaker `m4.master` (`sequence`). The whole district lights up
   (`substation`, `garage`, `streets`, `warehouse`, `waterfront`): stage it so the player sees it happen.
   Helix Control's shutters open. Reward 700 credits. Unlocks Mission 5.

**Optional.** A cache on the garage roof with a sightline over the yard. Two data logs. Turn a turret with the hack ability.

## Mission 5: Zero Hour (sectors `control` and `underground`, night 23:40)

**Place.** Helix Control: a plaza on Kessler with a dry fountain and flagpoles, a glass lobby with a
security checkpoint, office wings, an operations floor with a video wall overlooking the **core hall**
(a tall round chamber around the Helix core, ringed by catwalks: the boss arena), a basement cooling plant
and cable vaults. Conduit 7 runs beneath the streets from the three sidewalk stairwells into the basement:
cable trays, pipes, steam, standing water, emergency lamps, a gated junction.

**Routes in.** The plaza (heavy resistance), the service gate on Marrow (moderate), or Conduit 7
(quiet; the junction gate is `m5.conduit`, `cable-measure`).

**Beats.**
1. Infiltrate. Checkpoint inside.
2. Three subsystems, any order, each on its own floor: cooling `m5.cooling` (`flow-ratio`, basement), routing
   `m5.routing` (`fraction-route`, operations), access `m5.access` (`calibrate`, security office). Each shows a
   result value when solved. The core door `m5.coredoor` (`keypad`) wants a code built from the three results.
3. Core hall: Dr. Venn behind the operations glass. **WARDEN PRIME** (see below). Checkpoint before, and at each stage.
4. The last console: `m5.decimal` (`decimal-fix`): find the misplaced decimal in the demand table and correct it.
   WARDEN recalculates and stands every machine down. Midnight passes quietly. Cut to dawn (`dawn`), epilogue
   on the radio, credits, then free roam in a powered, peaceful district. Reward 1000 credits.

## WARDEN PRIME (stream BOSS, `src/ai/boss.js` and `src/ai/models/warden.js`)

`G.boss = { spawn({ center, radius, pylons: [Vector3 x3], onStage, onDefeated }) -> boss, active }`,
events `boss:stage` `{ stage }`, `boss:defeated` `{}`; publishes `{ name, hp, maxHp, stage }` for the HUD boss bar.
A heavy guardian machine built into the core hall, in the Castellan livery, about 4 m tall.
- Stage 1, "Lockdown": three encrypted shield plates. Each needs a decrypt on the LINK before it can be damaged. Slow, clearly telegraphed volleys.
- Stage 2, "Feedback": it draws power from three pylons. An overcharged shot (or the Nova pulse) trips each one. Floor sectors charge up with a visible warning before they arc; drones arrive in pairs.
- Stage 3, "Zero": the core is exposed and it advances. A weak point takes critical hits; Nova stuns it. On zero health it powers down and kneels: it does not explode.
Fair on Story difficulty for a nine-year-old; demanding on Veteran.

## City life (stream LIFE, `src/life/*`)

The district has to feel inhabited and to change with the story.
- Traffic lights from `G.world.signals`: dark without power, a proper cycle once `streets` is restored.
- Moving vehicles: evacuation and emergency traffic on the Skyway (headlights in the distance, always),
  a harbour patrol boat on the water, and once the streets are powered a utility truck and an evacuation
  shuttle driving the street loop, stopping for the player.
- Residents: silhouettes at windows during the blackout; after a zone is secured, people on stoops, at
  doors and in the safe interiors, walking short purposeful routes, heading indoors if a machine comes
  near, with short overheard exchanges shown as subtitles within earshot. The rescued dock workers
  (`civ.*`) turn up at the safehouse.
- Robot street patrols with routes and conversations of status chirps (through the campaign stream's
  ambient rules and `ambient.*` spawns), thinning as zones are secured.
- Small dynamic events in free roam: a drone tailing a resident (drive it off), a supply drop, a stuck
  shutter with someone behind it. Each pays a little and never blocks the story.

## Phase 2 ownership and the joins between designers

| Designer | Owns (plus `src/world/sectors/<id>/` and `src/game/missions/<id>/` helper folders, `tools/<id>-*`, `src/dev/<id>-*`) |
| --- | --- |
| OLDTOWN | `sectors/oldtown.js`, `missions/m1.js` |
| COMMS | `sectors/comms.js`, `missions/m2.js` |
| WAREHOUSE | `sectors/warehouse.js`, `missions/m3.js` |
| WATERFRONT | `sectors/waterfront.js`, `missions/side.js` (the side job "High Tide" and any other side jobs) |
| SUBSTATION | `sectors/substation.js`, `missions/m4.js` |
| GARAGE | `sectors/garage.js`, including Coil Alley (x 52 to 56, z -31 to 31): its ground, dressing and the gantry |
| CONTROL | `sectors/control.js`, `missions/m5.js` |
| UNDERGROUND | `sectors/underground.js` (Conduit 7) |
| LIFE | `src/life/**` |
| BOSS | `src/ai/boss.js`, `src/ai/boss/**`, `src/ai/models/warden.js` |

Nobody edits another designer's file or any Phase 1 file. If the kit or the mission framework lacks something,
work around it inside your own files and say so in your report.

Joins (build exactly to these so the pieces meet):
- **Gantry, garage to substation.** Deck at y = 9.6 (the garage roof level), centred on z = 12, 1.6 m wide with
  railings. GARAGE builds the span across Coil Alley from x = 52 to x = 56. SUBSTATION builds the landing
  inside its wall (x 56 to 60, z 10 to 14, deck y = 9.6) and a way down into the yard.
- **Conduit 7 to Helix Control.** A doorway on the plane x = 9, centred on z = -90, floor y = -5, 3 m wide and
  3 m high. UNDERGROUND builds the tunnel under Kessler Avenue up to x = 9; CONTROL builds its basement from
  x = 9 eastward. The junction gate (door `m5.conduit.gate`, locked until terminal `m5.conduit`, type
  `cable-measure`, is solved) is in the tunnel near x = 3 and belongs to UNDERGROUND.
- **Stairwells.** The three sidewalk openings (CONTRACTS section 7) are holes cut by `streets`. UNDERGROUND
  builds the stairs down from each and names anchors `ug.u1`, `ug.u2`, `ug.u3`, `ug.junction`, `ug.control`.
- **Mission starts.** Each mission's designer places `m<N>.start` (with a yaw) on the sidewalk outside their
  main gate, and dresses that spot. `m1.start` already exists at (-116, 0, 44).
- **Weapons.** VOLT sidearm: M1's equipment case. PULSE carbine: M2's security locker cache. ARC scatter:
  the waterfront crane-walkway cache. RAIL lance: the garage roof cache. Tess also sells them later.
- **Boss.** CONTROL scripts the fight through `G.boss.spawn(...)` as specified above and tests with a
  stand-in when `G.boss` is missing; BOSS builds it in parallel.
- **Tess and the safehouse.** OLDTOWN places `kit.shop({ id: 'tess', ... })` and the anchor `safehouse`.
