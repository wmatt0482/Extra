# The kit: building sectors for the Breakwater

`G.kit` builds the district. A sector is one module that calls kit functions; the kit batches the geometry,
registers collision, lights, doors and interactables, and `G.world` (in `src/world/district.js`) runs them.
Read `docs/CONTRACTS.md` section 7 for the map and your rectangle before you start.

## 1. A sector module

```js
// src/world/sectors/oldtown.js
export default {
  id: 'oldtown',
  bounds: [-112, -31, -9, 31],
  build(kit, G) {            // may be async; called once while the loading screen is up
    kit.ground({ rect: [-112, -31, -9, 31], mat: 'cobble' });
    kit.zone('oldtown', [-112, -31, -9, 31], { ambience: 'street', label: 'Old Town' });
    // ...
  },
};
```

`district.js` imports every sector listed in CONTRACTS section 7. A sector whose file is missing gets a
fenced placeholder lot, and the browser console shows one 404 line for it. Your file replaces the lot the
moment it exists.

Dev URLs (all on `play.html?dev=1`):

| Parameter | Effect |
| --- | --- |
| `&sectors=streets,oldtown` | build only these sectors, no placeholder lots |
| `&power=all` or `&power=oldtown,streets` | start with those power zones on |
| `&kitgallery=1` | add the gallery sector (every kit function) east of the map at x 190 to 340 |
| `&fly=1&only=mats,interact,kit,world` | fly camera; `G.cam(x, y, z, yawDeg, pitchDeg)` only works without the player system |

`node tools/kit-shots.cjs --q "&sectors=streets&power=all" --dir /tmp/shots --shots "a:0,1.65,60,0,0;b:0,80,20,0,-60"`
loads the game once and saves one screenshot per camera, with draw calls and triangles for each and any
console errors. Add `--eval "return G.kit.stats()"` to print a value.

## 2. Conventions

- Metres, Y up, +X east, +Z south. North is -Z.
- Directions (`facing`, `rotY`, `dir`, anchor yaw) are degrees or a compass letter: `n` 0, `w` 90, `s` 180,
  `e` -90. Yaw grows counter-clockwise seen from above, the same as `rotation.y`.
- **Levels.** Road surfaces are at y = 0. Sidewalks, the quay and every lot are at `kit.LOT` = 0.15, so a
  player walks from the pavement onto your ground without a step. `kit.ground()` defaults to that level.
  Put floors, props and spawns at `kit.LOT`, not 0. (CONTRACTS section 7 says "ground is y = 0"; that is the
  road datum.)
- Sizes: `kit.STOREY` 3.2, `kit.DOOR_W` 0.9, `kit.DOOR_H` 2.1, `kit.KERB` 0.15.
- `kit.box` positions are the centre of the base. `kit.slab` `y` is the top surface.
- **Walls have a left-hand rule.** Walking from `from` to `to`, the outside face (`mat`) is on your left and
  the inside face (`matBack`) on your right. Trace a building footprint clockwise on the map (north up) and
  every outside face points outwards.
- Rect arguments are `[x0, z0, x1, z1]` with x0 < x1 and z0 < z1.
- Transforms: `kit.at({ pos, rotY }, () => { ... })` runs a block in a local frame. Everything, including
  collision, lights and anchors, follows it. `kit.push` / `kit.pop` do the same by hand.
- Materials are names from `G.mats` (`'brick_red'`) or a spec `{ name, color, roughness, metalness, tile }`.
  UVs are in metres, so textures keep their real scale on any size of wall. A colour on an opaque material is
  baked into the vertices: fifty colours of `metal_painted` are still one material. Roughness snaps to 0.2
  steps and metalness to 0.5.
- Power: lights, lit windows, neon and powered doors belong to a power zone, by default your sector id. They
  stay dark until `power.<zone>` is set (`G.world.setPower(zone, true)`, which plays a 2 s flicker-on). Pass
  `always: true` for a light with its own supply. Zones: `oldtown, streets, comms, warehouse, waterfront,
  garage, substation, control, underground`.
- State lives in flags: `door.<id>.open`, `door.<id>.unlocked`, `terminal.<id>`, `cache.<id>`, `log.<id>`,
  `broken.<id>`, `power.<zone>`. The kit re-reads them on `flags:restored`, so saves and checkpoints work
  without code in your sector.
- Player-facing text never uses kill, die, dead or death, and no real brand names.

## 3. API

Every function has JSDoc in `src/world/kit/*.js`. Options in brackets are optional.

### Structure (`kit/solids.js`)

| Function | Use |
| --- | --- |
| `kit.ground({ rect, mat, [holes] })` | lot ground at 0.15 |
| `kit.slab({ rect, y, thick, mat, [holes], [faces], [collide] })` | floors, decks, roofs; `holes` are rects cut through |
| `kit.box({ size:[w,h,d], pos, [rotY], mat, [collide], [faces] })` | plinths, steps, blocks |
| `kit.wall({ from, to, [y0], height, [thick], mat, [matBack], [openings], [base], [cap] })` | a wall with openings `{ at, width, height, sill, type:'door'|'window'|'open', [frame], [glass] }`; frames, sills and lintels are built in |
| `kit.room({ rect, [y0], height, wall, floor, [ceil], [doors], [windows], [open], [light] })` | four walls, floor and ceiling in one call; `doors: [{ side, at, width, id, type, locked }]`; returns `{ inner, y0, top }` |
| `kit.stairs({ from, dir, width, steps or height, [rise], [run], mat, [railing] })` | visible steps with a ramp collider; returns `{ top, height, length }` |
| `kit.ramp({ from, to, width, [solid], mat })` | slopes and kerb aprons |
| `kit.railing({ path, [height], [style:'pipe'|'bars'|'panel'] })` | path points are `[x, y, z]` on the walking surface |
| `kit.fence({ path, [height], type:'chainlink'|'bars'|'jersey'|'plank'|'hoarding', [gaps], [closed], [barbed], [stripe] })` | path points `[x, z]`; `gaps: [[from, to]]` in metres along the path |
| `kit.ladder({ pos, height, facing, [cage] })` | climbable; registered in `G.world.ladders` |
| `kit.pipe({ path, radius, mat })`, `kit.cylinder({ pos, radius, height, [axis] })` | pipe runs with flanges, tanks |
| `kit.column({ pos, height, size, [round] })`, `kit.beam({ from, to, size, [profile:'I'] })` | frames |
| `kit.catwalk({ path, width, [supports] })` | grated walkway with railings |
| `kit.roof({ rect, y, type:'flat'|'gable'|'shed'|'sawtooth', [height], [parapet] })`, `kit.parapet({ rect, y })` | roofs |
| `kit.collider({ size, pos, [rotY], [surface] })` | invisible collision box |

### Buildings (`kit/buildings.js`)

| Function | Use |
| --- | --- |
| `kit.building({ rect, storeys or height, facade, [zone], [ground], [sides], [parapet], [rooftop], [lit] })` | solid shell: windows that light with the zone, sills, lintels, cornice, drainpipes, AC units, parapet, rooftop clutter. `ground: { storefronts: [{ side, at, width, name, awning, neon }], doors: [{ side, at }] }`; `sides: { w: 'blank' }` for a party wall, `false` to skip a side. Returns `{ roofY }` |
| `kit.storefront({ from, to, y0, height, name, [awning], [door], [zone] })` | glazed shopfront with fascia sign; left-hand rule as for walls |
| `kit.shed({ rect, height, [roof], [wall], [bays], doors, [windows], [lights] })` | enterable steel-framed warehouse |
| `kit.fireEscape({ pos, facing, storeys, [first], [roof] })` | climbable balconies and stairs with a drop ladder; `pos` on the wall, `facing` away from it |
| `kit.backdrop({ rect, height, [variant], [beacon] })` | distant skyline block |

Facade styles: `facade_brick_apartments`, `facade_brick_old`, `facade_office_glass`,
`facade_office_concrete`, `facade_industrial`, `facade_stucco`, or any wall material name.

### Streets (`kit/street.js`)

`kit.road`, `kit.sidewalk({ rect, kerbs })` or `({ outer, inner, sides, radius })`, `kit.roadLine`,
`kit.crosswalk`, `kit.roadBox`, `kit.manhole`, `kit.drain`, `kit.trafficSignal`, `kit.utilityPole` +
`kit.wires`, `kit.cable`, `kit.busStop`, `kit.water`. The `streets` sector already covers the public roads;
use these for yards, car parks and piers. Roads are at y = 0, so cut a hole in your ground for them.

### Props (`kit/props.js`)

| Function | Use |
| --- | --- |
| `kit.prop(model, { pos, [rotY], [scale], [collide] })` | a manifest model key or a logical name. Asset models are instanced; a name with no asset draws a procedural stand-in |
| `kit.scatter(models, { area, count, seed, [y], [avoid], [collide] })` | seeded clutter |
| `kit.vehicle(kind, { pos, [rotY], [color], [lights:'hazard'|'on'] })` | sedan, hatchback, suv, pickup, van, truck, bus |

Logical names: barrel, crate, pallet, cone, barrier, trash_can, hydrant, bench, utility_box, dumpster,
trash_bag, cardboard_box, bollard, mooring_bollard, mailbox, newsbox, planter, tree, weeds, container,
cable_reel, tire_stack, parking_meter, bike_rack, ac_unit, generator, sandbags.

Trees, shrubs and weeds come from `kit/trees.js`: every plant in the district is one batched mesh with three
detail levels, and a crown that would reach into a wall turns or slims to clear it. Leaves and bark are drawn in
`kit/leafatlas.js`. The towers beyond the district are `kit/skyline.js`; their windows light as power zones return.

### Detail (`kit/detail.js`)

| Function | Use |
| --- | --- |
| `kit.light({ kind, pos, [zone], [always], [flicker], [color], [intensity], [range] })` | one call makes the fitting, a pooled dynamic light, a glow sprite and a pool on the floor. Kinds: street, post, interior, highbay, wall, emergency, fire, sign, hazard, beacon, flood, screen. Flicker: flicker, pulse, blink, fire, buzz |
| `kit.streetLamp({ pos, rotY, [style:'cobra'|'post'|'double'] })` | pole and lamp |
| `kit.decal(type, { pos, [normal], size, [rot] })` | crack, stain, leak, oil, manhole, tiremarks, damage, grime, leaves, scorch |
| `kit.puddle({ pos, size })` | mirror film on the ground |
| `kit.sign({ text, pos, facing, style, [width], [height], [zone] })` | street, shop, neon, warning, danger, info, plate, stencil, led, billboard, castellan; `flat: true` paints it on the ground |
| `kit.emitter({ kind, pos })` | steam, smoke, fire, sparks, drip, dust (with the matching ambient sound) |
| `kit.barrelFire({ pos })` | fire, light and smoke in a drum |

### Gameplay (`kit/gameplay.js`)

| Function | Use |
| --- | --- |
| `kit.door({ id, pos, facing, [width], [height], type:'swing'|'slide'|'rollup'|'gate', [look], [locked], [zone], [auto], [needs] })` | animated, blocks with a dynamic collider. `G.world.door(id)` gives `{ open(), close(), lock(), unlock(), isOpen, locked }`. Events `door:opened`, `door:closed`, `door:locked` |
| `kit.terminal({ id, pos, facing, [mount:'wall'], puzzle, [label], [zone] })` | hands `puzzle` to `G.puzzles.open`; sets flag `terminal.<id>` and emits `terminal:solved` |
| `kit.cache({ id, pos, facing, [lock:'math'], loot })` | supply cache; flag `cache.<id>`, event `cache:opened` |
| `kit.log({ id, pos, title, text })` | data log; flag `log.<id>`, event `log:found` |
| `kit.pickup(kind, { pos, [amount], [id] })` | handed to `G.pickups` |
| `kit.shop({ id, pos, facing })` | counter and till; opens `G.shop` |
| `kit.civilian({ id, pos, [yawDeg], [pose], [name] })` | registered in `G.world.civilians` for the campaign |
| `kit.breakable(kind, { pos, [loot], [id] })` | crate, barrel, cardboard, glass; flag `broken.<id>` |
| `kit.anchor(name, pos, yawDeg)` | named point: `G.world.anchor(name)` |
| `kit.zone(name, rect, { ambience, label, [power], [y0], [y1] })` | the smallest zone containing the player wins; emits `zone:enter` |
| `kit.trigger({ id, box:[x0,y0,z0,x1,y1,z1], [once] })` | emits `trigger:enter` / `trigger:exit` |
| `kit.spawn(group, type, pos, { [yawDeg], [patrol] })`, `kit.cover(pos)` | enemy spawns and cover hints: `G.world.spawns(group)` |

Also: `kit.rng(seed)` (seeded random), `kit.mat(spec)`, `kit.onUpdate(fn)` (per-frame callback, receives
`dt`), `kit.dynamic(fn)` (build a moving object as a Group), `kit.stats()`.

## 4. Worked example: a two-room shop with an alley

This is `exampleShop` in `src/dev/kit-gallery.js`; see it at `?kitgallery=1` near (194 to 210, -20 to -6).
A shop 11 m wide on a 16 x 14 m lot, street to the south, alley on the east.

```js
export function exampleShop(kit, G) {
  const L = kit.LOT, H = 3.8;                                   // lot level, shop storey height
  kit.ground({ rect: [0, 0, 16, 14], mat: 'concrete' });        // the lot: shop 11 m wide, alley 5 m wide on the east
  kit.zone('example.shop', [0, 2, 11, 14], { ambience: 'interior', label: "Dalva's Repairs", y1: L + H });

  // stock room at the back: walls, floor, ceiling, lamp, a door to the shop and a locked door to the alley
  kit.room({ rect: [0, 2, 11, 7], height: H, wall: { out: 'brick_red', in: 'concrete_block' }, floor: 'concrete_floor', light: true,
    doors: [{ side: 's', at: 8, id: 'ex.stock' }, { side: 'e', at: 2.5, id: 'ex.back', locked: true }] });
  // shop floor at the front: side walls by hand (outside on the left of from -> to), storefront on the street side
  kit.wall({ from: [0.125, 14], to: [0.125, 7], y0: L, height: H, thick: 0.25, mat: 'brick_red', matBack: 'plaster',
    openings: [{ at: 3.5, width: 1.6, height: 1.3, sill: 0.9, type: 'window' }] });
  kit.wall({ from: [10.875, 7], to: [10.875, 14], y0: L, height: H, thick: 0.25, mat: 'brick_red', matBack: 'plaster' });
  kit.storefront({ from: [11, 13.9], to: [0, 13.9], y0: L, height: H, name: "DALVA'S REPAIRS", awning: '#2f5d50', door: { at: 5.5, id: 'ex.front' } });
  kit.slab({ rect: [0, 7, 11, 14], y: L, thick: 0.15, mat: 'tiles_floor' });
  kit.slab({ rect: [0.25, 7, 10.75, 13.9], y: L + H - 0.05, thick: 0.2, mat: 'ceiling_tiles', faces: kit.F.NY });
  kit.light({ kind: 'interior', pos: [5.5, L + H - 0.28, 10.5] });
  // two storeys of flats above: a solid shell whose windows light with the zone
  kit.building({ rect: [0, 2, 11, 14], y0: L + H, storeys: 2, facade: 'facade_brick_old', ground: { height: 3.2 }, seed: 'example' });

  // inside: counter with a till, a terminal that opens the back door, a supply cache and a data log
  kit.shop({ id: 'example', pos: [3, L, 9.5], facing: 's' });
  kit.terminal({ id: 'ex.shop', pos: [10.72, L + 1.4, 11], facing: 'w', mount: 'wall', label: 'BACK DOOR', puzzle: { type: 'keypad' } });
  kit.cache({ id: 'ex.cache', pos: [2, L, 3], facing: 's', loot: [{ kind: 'cell', amount: 20 }, { kind: 'credits', amount: 15 }] });
  kit.log({ id: 'ex.note', pos: [3.4, L + 1.04, 9.5], title: 'Closing early', text: 'The lights went at six. Taking the van to Pier 9.' });
  kit.prop('crate', { pos: [8.5, L, 3.2], rotY: 12 }); kit.prop('cardboard_box', { pos: [9.6, L, 3.4] });
  G.bus.on('terminal:solved', ({ id }) => { if (id === 'ex.shop') G.world.door('ex.back')?.unlock(); });

  // the alley: fence at the far end, fire escape up to the roof, lamp over the back door, bins, wear
  kit.fence({ type: 'chainlink', path: [[11, 2], [16, 2]], height: 2.4 });
  kit.fireEscape({ pos: [11, L, 10], facing: 'e', storeys: 2, first: H, roof: true });
  kit.light({ kind: 'wall', pos: [11.06, L + 2.5, 4.5], facing: 'e' });
  kit.sign({ text: 'DELIVERIES', pos: [11.02, L + 2.15, 4.5], facing: 'e', style: 'plate', height: 0.18 });
  kit.prop('dumpster', { pos: [14.6, L, 6], rotY: 90 }); kit.prop('trash_bag', { pos: [13.6, L, 7.6] }); kit.prop('pallet', { pos: [14.5, L, 11], rotY: 20 });
  kit.puddle({ pos: [13, L, 9], size: [2.4, 1.5] }); kit.decal('stain', { pos: [12.5, L, 5], size: 2.2 }); kit.decal('leak', { pos: [11.02, L + 2.2, 7.5], normal: [1, 0, 0], size: [1.2, 3] });
  kit.emitter({ kind: 'steam', pos: [15.4, L + 0.1, 3] });
  kit.anchor('example.door', [5.5, L, 15.5], 0); kit.spawn('example.alley', 'drone', [13.5, L, 4], { yawDeg: 180 }); kit.cover([14.6, L, 7.4]);
}
```

What to take from it:

- The enterable ground floor is `kit.room` plus hand-placed walls and a storefront. The floors above are one
  `kit.building` call starting at `y0: L + H`: nobody goes in, so they cost a few hundred triangles.
- The side walls sit half a wall thickness inside the lot (`0.125`), so the outside face lands on the lot
  line.
- The storefront runs from east to west (`[11, 13.9]` to `[0, 13.9]`): walking that way, the street is on
  your left.
- The locked back door has no code of its own. The terminal sets a flag, the listener calls `unlock()`, and a
  saved game restores both.
- Lights carry no zone here, so they follow the sector's power zone and come on when the campaign restores
  it.

## 5. Performance

Budget on High at 1080p for the whole view: under 450 draw calls, 1.6 M triangles, 8 pooled dynamic lights.
Measured in the full district (High, all power on, shadow pass included, twelve street and quay views): 246 to 494
draw calls at the peak, 227 to 462 on average, 0.4 to 1.0 M triangles. The shadow map is redrawn every second frame,
so the peak is a frame with shadows and the average is what the machine carries. A sector should add about 60 to 120
calls in its busiest view.

What is drawn is decided in `kit/cull.js`, once the camera has moved a metre or turned five degrees:

- Static geometry inside a zone with `interior` above 0 is drawn within 42 m of the camera, and its furniture casts
  a sun shadow only while the camera is in a room. A room that is open to a long view should be a zone with
  `interior: 0`.
- Other static geometry is drawn up to 42 m per metre of its longest edge, doors and machinery up to 34 m per metre
  of their size.
- Placed models are culled one by one and share one instanced draw per part in the whole district.
- Static shadow casters are merged into meshes named `kit:caster` that hold positions only. Setting `castShadow` on a
  static kit mesh therefore has no effect.
- The culler writes `layers.mask`. Leave that to it, and use `visible` for hiding of your own. A mesh with
  `frustumCulled = false` is left alone. `?nocull` in the address turns the culler off.

Do:

- Build static things with kit functions. They merge by material into meshes of up to 14,000 triangles per
  map cell, and a material with under 2,500 triangles in the whole world becomes a single mesh.
- Reuse materials. A new material name is at least one more draw call everywhere it is visible; a new colour
  or roughness of an existing material costs nothing (both travel with the vertices).
- Use `kit.prop` for repeated objects and `kit.scatter` with a seed for clutter.
- Use `kit.light` for every lamp. You can place fifty; the graphics stream lights the eight nearest and the
  rest keep their glow and floor pool.
- Use `kit.building` for anything the player cannot enter, and `kit.backdrop` for anything beyond the fence.
- Check `G.kit.stats()` and `G.gfx.stats()` from two or three viewpoints before you hand in.

Do not:

- Add `THREE.Mesh` objects to the scene yourself for static geometry: no batching, no collision, no culling.
  For a moving object use `kit.dynamic(fn)` and animate the Group in `kit.onUpdate`.
- Scatter dozens of asset models in one spot. They are 2,600 to 5,000 triangles each; twenty trash cans are
  100 k triangles.
- Create `THREE.PointLight`s. Unpooled lights recompile every material.
- Use `Math.random()`, `Date.now()` or timers. `kit.rng(seed)` and `G.time` keep builds and saves repeatable.
- Leave coplanar faces (a slab on a slab at the same height): they flicker. Offset by a centimetre or cut a
  hole.

## 6. Checklist before you hand in a sector

1. Loads alone with `?dev=1&sectors=<id>` and with every other sector, with no console errors.
2. Ground everywhere inside your rect, at `kit.LOT`. `G.physics.groundAt(x, z, 5, 20)` returns 0.15 on it.
3. The agreed openings in CONTRACTS section 7 are open and meet the sidewalk without a step.
4. Every room the player enters has a floor, a ceiling, a light and two ways out.
5. Doors, terminals, caches and logs have unique ids prefixed with your sector id.
6. One `kit.zone` for the sector plus one per interior, with a `label`.
7. Walked at eye height (1.65 m) with the fly camera: no see-through walls, no floating props, door heads at
   2.1 m, stair risers under 0.2 m.
8. Looked at with power off and with `&power=<zone>`: readable when dark, lit windows and lamps when on.
9. Draw calls and triangles measured from the busiest viewpoint and written in your report.
