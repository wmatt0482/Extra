# ZERO HOUR: shared contracts

The single source of truth for every stream. If something you need is not here, build it behind your own
module and report it; do not change another stream's files. The integrator (lead session) owns this file,
`play.html`, `src/main.js`, `src/core/*`, `src/world/physics.js`, `css/base.css` and `tools/shot.cjs`.

## 1. What we are building

A premium browser first-person action game: one dense, believable coastal district at night, fought over by
rogue security machines, where mathematics powers the player's abilities and repairs the city.
Quality bar: every screenshot should look like a shipped game. Grounded realism, selective near-future tech.
Audience 9 to 14, deep enough for adults. Acceptance test: would a kid with a PlayStation choose to play this?

### Story bible (keep every line of text consistent with this)
- **Port Calder**, a coastal American city. The game is one district: **the Breakwater**.
- **The HELIX Grid**: an experimental city energy network run from **Helix Control**. At 17:52 a firmware
  update loaded a demand table with a misplaced decimal point. The grid's controller, **WARDEN**, read ten
  times the real load, concluded the district was under attack, cut the power and deployed its autonomous
  security machines (built by Castellan Automation) to "protect" the infrastructure from everyone.
- **Zero hour** is midnight: WARDEN's scheduled hard restart, which will surge and burn out every substation
  in the district unless the table is corrected first. The reveal lands in Mission 5: it was arithmetic, never an attack.
- **RELAY** (the player): a young field technician with Calder Grid Response. Carries the **VOLT** arc
  sidearm (built to shut machines down) and the **LINK** wrist computer.
- **JUNO** (Juno Reyes): dispatcher on the radio. Warm, quick, dry. Never talks down to the player.
- **DR. VENN** (Dr. Amara Venn): Helix lead engineer, trapped inside Helix Control, on the radio from Mission 2.
- **TESS** (Tess Okafor): runs Okafor Salvage & Supply in Old Town. The shop.
- **WARDEN**: calm PA-system voice. Polite, literal, wrong. It believes its numbers.
- Clock: M1 19:40 (dusk), M2 20:50, M3 22:00, M4 23:00, M5 23:40 to 00:00 (night). Epilogue and free roam: dawn.
- Tone: tense, hopeful, a little funny. Targets are machines only. No blood, no gore, nobody gets hurt on
  screen. Robots go "offline" or are "disabled" or "destroyed". The player is "down" and "reboots" at a
  checkpoint. Never use kill, die, dead or death in any player-facing string.
- No real brands, no real people. Do not recreate any existing game's characters, levels, UI or music.

## 2. Tech rules

- Static ES modules, **no build step**. `three` r170 and add-ons come from the import map in `play.html`:
  `import * as THREE from 'three'`, `'three/addons/...'`, `'three-mesh-bvh'`. No CDN at runtime. No new
  runtime dependency without vendoring it under `vendor/` with its licence.
- WebGL2 (`THREE.WebGLRenderer`). Units are metres, Y up. **+X is east, +Z is south, north is -Z.**
  Yaw 0 faces north (-Z); yaw grows counter-clockwise (same as `rotation.y`).
- Gameplay time is `G.time.now` / the `dt` handed to `update`. **Never** use `performance.now()`,
  `Date.now()`, `setTimeout` or `setInterval` for gameplay: tests fast-forward with `G.advance(seconds)`.
  (Real time is fine for UI animation and audio scheduling.)
- No per-frame allocations in hot paths (pool vectors, reuse hit objects). No `bus.emit` every frame.
- Peers may be missing while streams land: call other systems with optional chaining
  (`G.audio?.play(...)`) and prefer bus events. Your module must import and init cleanly when alone.
- Persist only through `G.save.slice(name, defaults)` + `G.save.commit()` (per profile) or `G.settings`
  (per device). Storage can be blocked: everything must still run.
- Everything stateful in the world derives from `G.flags` (see 5.1), so a save is the flag table.
- Clean up after yourself: dispose geometries, materials and textures you create and drop.
- JSDoc every public function. Keep files under about 800 lines; split by responsibility.
- Do not run `git` commands that write (add, commit, checkout, stash). The lead commits.
- Performance budget on High at 1080p: under 450 draw calls, under 1.6 M triangles in view, at most 8
  pooled dynamic lights plus the sun/moon. Merge static geometry, instance repeated props.

### Running and testing
A static server is already serving this folder: **http://localhost:8700/** (if it is down:
`python3 -m http.server 8700 --directory /home/user/Extra/zero-hour &`).

- `play.html?dev=1` skips the title and starts a session. Add `&arena=1` for the test arena
  (`src/dev/arena.js`: mantle ledges, stairs, ramp, cover, a two-storey tower, anchors `arena.*`),
  `&vlock=1` to fake pointer lock in headless, `&fly=1` for the free camera, `&only=a,b` / `&no=a,b`
  to load a subset of systems, `&spawn=x,y,z`, `&mission=m2`, `&q=low|medium|high|ultra`.
- `window.__ZH` is `G`. `G.advance(seconds)` runs the simulation synchronously without rendering.
  `G.input.setVirtual(action, bool)`, `G.input.tap(action)`, `G.input.addLook(dx, dy)` drive the player.
  `G.cam(x, y, z, yawDeg, pitchDeg)` places the fly camera.
- `node tools/shot.cjs --url "<url>" --out <png> [--cam ..] [--advance s] [--eval "js"] [--w --h]`
  takes a headless screenshot and prints console errors, the eval result and render stats. **Look at your
  screenshots** (Read the PNG) and iterate on what you see. The headless GPU is software (a few fps):
  keep shots at 1280x720 or smaller, do not wait in real time, and do not run more than one browser at once.
- Put scratch files in `/tmp/claude-0/s/395571569114/scratchpad/<stream>/`, not in the repo.
- Stream tests live in `tools/<stream>-*.cjs|mjs`; dev pages in `dev/<stream>.html`.

## 3. The game context `G` and system lifecycle

`G` (also `window.__ZH`) is created in `src/main.js`. Core members (always present):

| Member | What |
| --- | --- |
| `G.bus` | events: `on(type, fn) -> off`, `once`, `off`, `emit(type, payload)` |
| `G.time` | `now`, `dt`, `unscaledDt`, `real`, `scale`, `frame`, `setScale(key, v)`, `clearScale(key)` (min wins) |
| `G.state.mode` / `G.setMode(m)` | `boot`, `title`, `play`, `paused`, `menu`, `terminal`, `cutscene`. Only `play` and `cutscene` simulate |
| `G.session` | `start(opts)`, `end()`, `active`. opts: `{ newGame }`, `{ continue }`, `{ mission, checkpoint }`, `{ dev, spawn }` |
| `G.input` | `down(a)`, `pressed(a)`, `released(a)`, `move(out)`, `look(out)`, `lock()`, `unlock()`, `locked`, `setContext('game'|'wrist'|'terminal'|'ui')`, `onKey(fn)`, `label(a)`, `bindings()`, `rebind(a, codes)`, test layer |
| `G.settings` | `get(k)`, `set(k, v)` (emits `settings:changed`), `all()`, `reset()`, `defaults` (keys in `src/core/settings.js`) |
| `G.save` | profiles: `list()`, `active()`, `create(name)`, `select(id)`, `rename`, `remove`, `slice(name, defaults)`, `resetSlice`, `commit()`, `flush()` |
| `G.flags` | `get(k, d)`, `has(k)`, `set(k, v)` (emits `flag`), `all()`, `load(obj)` (emits `flags:restored`) |
| `G.charge` | charge cores: `cores`, `max`, `add(n)`, `spend(n) -> bool`, `set(n)` (emits `charge:changed`) |
| `G.assets` | `texture(key)`, `model(key) -> Promise<gltf>`, `modelSync(key)`, `hdr(key)`, `audioBuffer(key, ctx)`, `manifest`, `preload(group)` |
| `G.physics` | see 5.2 |
| `G.canvas`, `G.uiRoot` | the WebGL canvas and the DOM layer for all UI (`#ui`) |

A system is a default-exported object, listed in `SYSTEMS` in `main.js` (already listed for every stream):

```js
export default {
  name: 'player',
  always: false,          // true: update in every mode (gfx, audio, ui, hud). false: only while simulating
  async init(G) {},       // once, in list order, before the world exists. Publish your API on G here
  async ready(G) {},      // once, after the world is built and physics/nav are ready
  start(G, opts) {},      // every session start (new game, continue, mission select, dev)
  reset(G) {},            // session end, back to title
  fixedUpdate(h, G) {},   // 60 Hz while simulating
  update(dt, G) {},       // every frame (dt is scaled gameplay time while simulating, real time otherwise)
  lateUpdate(dt, G) {},
};
```

Input contexts: gameplay actions only register in context `game`. Open a UI: `G.input.setContext('ui')`,
`G.input.unlock()`, `G.setMode('menu'|'terminal'|'paused')`. Close it: back to `game`, `G.input.lock()`
(from a click or key handler), `G.setMode('play')`.

## 4. Events (canonical)

Emit these exactly; add your own under your stream's prefix. Positions are `THREE.Vector3` (do not keep the reference).

| Event | Payload | Emitted by |
| --- | --- | --- |
| `boot:progress` / `boot:ready` | `{ p, text }` / `{}` | main |
| `game:mode` | `{ mode, prev }` | main |
| `session:start` / `session:end` | opts / `{}` | main |
| `settings:changed` | `{ key, value }` | core |
| `profile:changed` | `{ profile }` | core |
| `flag` / `flags:restored` | `{ key, value }` / `{}` | core |
| `charge:changed` | `{ cores, max, delta }` | core |
| `input:lock` / `input:action` | `{ locked }` / `{ action }` | core |
| `player:footstep` | `{ pos, surface, speed, crouched }` | player |
| `player:jump` / `player:land` / `player:mantle` | `{ pos, speed? }` | player |
| `player:damage` | `{ amount, from, kind, shield, health }` | player |
| `player:down` / `player:respawn` | `{ pos }` | player / campaign |
| `player:heal` | `{ amount, kind:'health'|'shield' }` | player |
| `weapon:fire` | `{ id, pos, dir, overcharged }` | weapons |
| `weapon:reload` / `weapon:reloaded` / `weapon:switch` / `weapon:empty` / `weapon:ads` | `{ id, ... }` | weapons |
| `hit:world` | `{ point, normal, surface, source:'player'|'enemy', weapon }` | weapons / projectiles |
| `hit:enemy` | `{ enemy, point, damage, crit, shielded, destroyed }` | weapons / projectiles |
| `noise` | `{ pos, radius, kind:'shot'|'step'|'impact'|'explosion'|'voice' }` | anyone (AI listens) |
| `ability:used` | `{ id, pos }` | abilities |
| `enemy:spawn` / `enemy:alert` / `enemy:lost` | `{ enemy, type, pos }` | AI |
| `enemy:fire` / `enemy:step` / `enemy:servo` | `{ enemy, type, pos }` | AI |
| `enemy:damaged` / `enemy:destroyed` | `{ enemy, type, pos, group }` | AI |
| `enemy:shield` | `{ enemy, up, pos }` | AI |
| `combat:state` | `{ state:'calm'|'tension'|'combat', hostiles }` | AI (music, HUD) |
| `math:asked` / `math:answered` | `{ problem, context }` / `{ problem, correct, ms, hints, context }` | math |
| `wrist:open` / `wrist:close` | `{ context }` | wrist |
| `terminal:open` / `terminal:solved` / `terminal:closed` | `{ id, type }` | puzzles |
| `interact:target` / `interact:used` | `{ target|null }` / `{ id }` | interact |
| `door:opened` / `door:closed` / `door:locked` | `{ id, pos }` | kit |
| `power:changed` | `{ zone, on }` | world |
| `trigger:enter` / `trigger:exit` | `{ id }` | world |
| `pickup` | `{ kind, amount, pos }` | campaign |
| `credits:changed` / `inventory:changed` | `{ credits, delta, reason }` / `{ id, count }` | campaign |
| `mission:start` / `mission:step` / `mission:complete` | `{ id, step?, title? }` | campaign |
| `objective` | `{ text, optional?, done? }` | campaign |
| `checkpoint` | `{ id, mission }` | campaign |
| `radio` | `{ who, text, duration }` | campaign |
| `achievement` | `{ id, title }` | campaign |
| `ui:toast` | `{ text, kind:'info'|'good'|'warn', icon? }` | anyone (HUD shows) |
| `ui:click` / `ui:hover` / `ui:open` / `ui:close` | `{}` | UI (audio listens) |
| `zone:enter` | `{ zone, ambience }` | world |

## 5. System contracts

### 5.1 Flags (naming)
`power.<zone>` (true when restored), `door.<id>.open`, `door.<id>.unlocked`, `terminal.<id>` (solved),
`cache.<id>` (looted), `log.<id>` (data log found), `mission.<id>` (`'done'`), `civ.<id>` (rescued),
`story.<key>`. Power zones: `oldtown`, `streets`, `comms`, `warehouse`, `waterfront`, `garage`,
`substation`, `control`.

### 5.2 Physics (`G.physics`, core, `src/world/physics.js`)
`addStaticMesh(mesh, { surface })`, `addStaticGeometry(geometry, matrixWorld, surface)`,
`addStaticBox(min, max, { surface })`, `build()`, `ready`,
`raycast(origin, dir, maxDist, { staticOnly }) -> { point, normal, distance, surface, dynamic } | null` (object reused),
`lineOfSight(a, b)`, `groundAt(x, z, yFrom) -> { y, surface, normal } | null`,
`resolveCapsule(start, end, radius, out) -> displacement` (mutates start/end),
`overlapSphere(center, r)`, dynamic blockers: `addDynamicBox(id, box3, { enabled, surface })`,
`setDynamicEnabled(id, bool)`, `setDynamicBox`, `removeDynamic`.
Surfaces: concrete, asphalt, metal, wood, dirt, grass, glass, tile, grate, gravel, water, brick, plastic, carpet.
Enemies are not in the physics world: hit them through `G.enemies.raycast`.

### 5.3 GFX (`src/render/{gfx,post,sky,lights,quality}.js`), stream GFX
`G.gfx = { renderer, scene, camera, viewScene, viewCamera, sun, render(rawDt), quality, setQuality(q),
timeOfDay, setTimeOfDay(name, { fade }), baseFov, setFov(deg), shake(trauma0to1), flash(hex, strength, seconds),
setVignette(x), setDamageOverlay(x), setSlowmoFx(x), muzzleFlash(hex, intensity),
lights: { add({ type:'point'|'spot', pos, dir?, angle?, color, intensity, range, priority?, flicker?, castShadow? })
-> handle { pos, color, intensity, range, enabled, remove() } }, stats(), onResize(fn) }`. Also `G.scene`, `G.camera`, `G.renderer`.
- `viewScene` / `viewCamera`: the first-person layer (weapon, arms, wrist). Drawn after the world with depth
  cleared, FOV 55, lit to match the world. The player stream parents its viewmodel there, at the origin looking down -Z.
- `lights.add` registers a **virtual** light. A fixed pool of real lights is assigned to the nearest,
  highest-priority virtual lights each frame; the rest fall back to their emissive mesh, glow sprite and
  ground pool, which the kit draws. Nobody else adds real lights to the scene.
- The player writes `G.camera` position and rotation; GFX adds shake at render time and restores it.
- Time of day presets: `dusk`, `night`, `dawn` (sky, sun/moon, fog, exposure, environment lighting).
- Quality presets `low|medium|high|ultra` plus `auto` (start from a GPU guess, adapt on measured frame time,
  dynamic resolution first). Honour `settings`: `quality`, `resolutionScale`, `fov`, `shadows`, `bloom`, `ao`,
  `filmGrain`, `screenShake`, `reduceFlashes`. Survive `webglcontextlost` / `restored`.

### 5.4 Materials (`src/render/materials.js`), stream GFX, data from stream ASSETS
`G.mats = { get(name) -> Material (shared: never mutate), variant(name, { color, emissive, emissiveIntensity,
roughness, metalness, tile, opacity }) -> cached Material, tile(name) -> metres per texture repeat,
surface(name) -> surface type, zoned(name, zone) -> Material whose emissive follows power.<zone>, has(name), list() }`.
Unknown or not-yet-downloaded names fall back to a flat material of a sensible colour and warn once.
Canonical names (ASSETS maps real PBR texture sets to these in `assets/manifest.json`, section `materials`):
- Ground: `asphalt`, `asphalt_worn`, `sidewalk`, `concrete`, `concrete_dirty`, `concrete_floor`, `gravel`,
  `dirt`, `grass`, `cobble`, `roof_tar`, `roof_gravel`.
- Walls: `brick_red`, `brick_dark`, `brick_painted`, `plaster`, `plaster_worn`, `concrete_panel`,
  `concrete_block`, `corrugated_steel`, `corrugated_rust`, `metal_painted` (tint with `variant`),
  `metal_plate`, `metal_rust`, `diamond_plate`, `steel_brushed`, `wood_planks`, `wood_crate`, `plywood`,
  `tiles_white`, `tiles_floor`, `carpet`, `drywall`, `ceiling_tiles`.
- Facades (tiling building fronts with an emissive window map): `facade_brick_apartments`,
  `facade_brick_old`, `facade_office_glass`, `facade_office_concrete`, `facade_industrial`, `facade_stucco`.
- Special: `glass`, `glass_dirty`, `chainlink` (alpha-tested), `metal_grate` (alpha-tested), `water`,
  `rubber`, `plastic` (tint), `fabric` (tint), `cardboard`, `tarp`, `screen` (dark glossy),
  `chrome`, `copper`, `ceramic`, `hazard_stripes`, `emissive` (unlit glow; tint and intensity via `variant`),
  `robot_armor`, `robot_dark`, `robot_joint`, `gun_polymer`, `gun_metal`.
- Decals (alpha, used by `kit.decal`): `decal_crack`, `decal_stain`, `decal_leak`, `decal_oil`,
  `decal_manhole`, `decal_tiremarks`, `decal_damage`, `decal_grime`, `decal_leaves`, `decal_scorch`
  (each may have numbered variations `_1`, `_2`, ...; `get('decal_crack')` returns variation 1).

### 5.5 Assets (`assets/**`, `tools/assets/*`), stream ASSETS
Manifest schema (`assets/manifest.json`; other streams add `assets/manifest.d/<stream>.json`, same shape):
```json
{ "textures": { "asphalt.color": { "src": "textures/asphalt_color.webp", "srgb": true, "avg": "#3b3b3d", "group": "core" } },
  "materials": { "asphalt": { "color": "asphalt.color", "normal": "asphalt.normal", "arm": "asphalt.arm",
      "emissive": null, "alpha": null, "tile": 4, "roughness": 1, "metalness": 0, "normalScale": 1, "surface": "asphalt",
      "tint": "#ffffff", "transparent": false, "alphaTest": 0 } },
  "models": { "barrel_01": { "src": "models/barrel_01.glb", "group": "core", "size": [0.6, 0.9, 0.6], "collide": "box", "tags": ["industrial"] } },
  "hdri": { "dusk": { "src": "hdri/dusk_1k.hdr", "bg": "hdri/dusk_bg.webp", "group": "core" } },
  "audio": { "step_concrete_1": { "src": "audio/step_concrete_1.ogg" } }, "fonts": {} }
```
`arm` is a packed AO (R), roughness (G), metalness (B) map. Groups: `core` loads before the title, `late`
streams in afterwards. Every third-party file gets a row in `assets/attribution.json`
(`{ file, title, author, source, url, license }`); CC0 preferred, CC-BY allowed with attribution, nothing else.

### 5.6 World kit and district (`src/world/kit.js`, `src/world/kit/*`, `district.js`, `sectors/streets.js`), stream KIT
`G.kit` builds everything; `G.world` is the runtime view. A sector is
`export default { id, bounds: [x0, z0, x1, z1], build(kit, G) {} }` in `src/world/sectors/<id>.js`;
`district.js` lists them (missing files are skipped), runs them with progress, then merges, instances,
builds physics, power zones and the minimap. Required kit surface (positions are `[x, y, z]` arrays, metres):
- Solids: `box({ size, pos, rotY, mat, tile, collide, surface })`, `slab({ rect, y, thick, mat })`,
  `wall({ from:[x,z], to:[x,z], y0, height, thick, mat, matBack, openings:[{ at, width, height, sill }] })`,
  `room({ rect, y0, height, wall, floor, ceil, doors, windows })`, `stairs({ from, dir, width, rise, run, steps, mat })`,
  `ramp(...)`, `railing({ path, height })`, `fence({ path, height, type:'chainlink'|'bars'|'jersey'|'plank' })`,
  `ladder({ pos, height, facing })` (also registers a climb volume in `G.world.ladders`), `pipe({ path, radius, mat })`,
  `cylinder(...)`, `roof(...)`, `catwalk(...)`, `column(...)`, `beam(...)`.
- Buildings: `building({ rect, height, facade, roof, zone, ground:{ storefronts }, parapet, rooftop })` (exterior shell
  with lit windows that follow the zone's power), `shed({ rect, height, roof, bays, doors })`, `storefront(...)`, `backdrop(...)`.
- Detail: `prop(model, { pos, rotY, scale, collide })` (instanced automatically), `scatter(models, { area, count, seed })`,
  `decal(type, { pos, normal, size, rot, opacity })`, `puddle({ pos, size })`, `sign({ text, pos, facing, style })`,
  `light({ type, pos, color, intensity, range, zone, kind:'street'|'interior'|'emergency'|'fire'|'sign', flicker, always })`,
  `emitter({ kind:'steam'|'sparks'|'smoke'|'fire'|'drip'|'dust', pos, ... })`, `vehicle(kind, { pos, rotY, color })`.
- Gameplay: `door({ id, pos, facing, width, height, type:'swing'|'slide'|'rollup'|'gate', locked, zone })`,
  `terminal({ id, pos, facing, puzzle:{ type, ...params }, label })`, `cache({ id, pos, facing, lock, loot })`,
  `log({ id, pos, title, text })`, `anchor(name, pos, yawDeg)`, `trigger({ id, box })`, `zone(name, rect, { ambience, y0, y1 })`,
  `spawn(group, type, pos, { patrol:[anchorNames], yawDeg })`, `cover(pos)`, `breakable(kind, { pos, loot })`,
  `pickup(kind, { pos, amount })`, `civilian({ id, pos, yawDeg, pose })`, `shop({ id, pos, facing })`.
`G.world = { build(onProgress), anchor(name) -> { pos, yaw } | null, anchors, zoneAt(pos) -> zone | null, zones,
setPower(zone, on, { flicker }), powered(zone), door(id) -> { open(), close(), lock(), unlock(), isOpen, locked },
ladders, spawns(group) -> [...], map: { canvas, bounds, labels }, sectors }`.
The kit never builds on its own initiative outside `streets`: sectors own their rectangles (section 7).
KIT also writes `docs/KIT.md`: a usage guide with a worked example for the sector builders.

### 5.7 Player, weapons, abilities, projectiles, VFX (`src/player/*`, `src/render/vfx.js`), stream PLAYER
`G.player = { pos (feet), vel, yaw, pitch, eye, forward, health, maxHealth, shield, maxShield, alive, grounded,
crouched, sprinting, ads (0 to 1), surface, teleport(pos, yaw), damage(amount, { from, kind }), heal(n), addShield(n),
setControl(bool), hitTest(origin, dir, maxDist) -> distance | null, snapshot() / restore(obj), stats }`.
`G.weapons = { defs, owned, current -> { id, name, ammo, magSize, reserve, reloading, heat }, give(id), has(id),
equip(id), addAmmo(id, n), snapshot() / restore(obj), spread }`.
`G.abilities = { defs, use(id) -> bool, state(id) -> { active, remaining, cost, ready } }`.
`G.viewmodel = { root, setWristRaised(bool), wristRaised, setWristScreen(texture), flashlight }`.
`G.projectiles = { spawn({ pos, vel, owner:'player'|'enemy', damage, radius, color, life, gravity, splash:{ radius, damage }, from }) }`
(moves, collides with the world, enemies or the player, applies damage, plays impact VFX).
`G.vfx = { impact(point, normal, surface, opts), sparks(pos, dir, n), smoke(pos, opts), explosion(pos, radius, opts),
tracer(from, to, hex), shockwave(pos, radius, hex), arc(a, b, hex), debris(pos, n, mat), decal(point, normal, type),
textPop(pos, text, hex) }`.
Design numbers: capsule radius 0.35, height 1.8 (eye 1.65), crouch 1.1; walk 4.6 m/s, sprint 7.4, crouch 2.4;
jump apex 1.15 m; mantle ledges up to 2.1 m; ladders from `G.world.ladders`; health 100, shield 100
(recharges after 5 s without damage). Weapons: `sidearm` VOLT-9 (semi, 22, mag 12, unlimited reserve),
`carbine` PULSE (auto 10/s, 13, mag 30), `scatter` ARC (8 pellets x 9, mag 6), `lance` RAIL (charged, 120, mag 4, scoped).
Abilities and core costs: `overcharge` 1 (10 s double damage), `shield` 1 (+60 shield), `focus` 2 (6 s at 0.35x time),
`nova` 2 (9 m pulse: 80 damage, 3 s stun, drops encrypted shields 4 s). Keys in section 6.

### 5.8 Robots (`src/ai/models/*`), stream ROBOTS
`createRobot(type, G) -> { type, root: Group, height, radius, hitboxes: [{ node, shape:'sphere'|'box', radius|half, mult, part }],
muzzles: [Object3D], eye: Object3D, setState(name), animate(dt, { speed, turn, aim: Vector3|null, alert0to1 }),
recoil(), flinch(dir), setShield(on), setAllegiance('hostile'|'friendly'|'offline'), destroy() -> debris pieces, dispose() }`.
Types: `drone` (Wasp), `hound`, `trooper` (Custodian), `turret`, `aegis`. Procedural hard-surface models, PBR, articulated and
animated in code (gaits, head tracking, recoil, flinch, power-down). Castellan Automation livery: off-white
armour panels, dark exposed joints, hazard stripes, stencilled unit numbers, one red sensor bar. Grounded
machines: legs, wheels, rotors, mounts. Nothing just hovers without a reason.

### 5.9 Enemy AI and navigation (`src/ai/{enemies,brain,perception,nav,squad}.js`), stream AI
`G.nav = { build(), findPath(from, to) -> [Vector3] | null, nearest(pos), randomNear(pos, r), coverNear(pos, threat, r), reachable(a, b) }`
(layered grid sampled from the collision BVH so ramps, stairs and upper floors work).
`G.enemies = { spawn(type, pos, { group, patrol:[Vector3], yaw, alert, friendly }) -> enemy, list, alive(group) -> n,
clear(group?), raycast(origin, dir, maxDist) -> { enemy, point, distance, part, mult } | null, inRadius(pos, r) -> [enemy],
damage(enemy, amount, { point, dir, weapon, crit }), stun(enemy, seconds), decrypt(enemy, seconds), hack(enemy, seconds),
shieldedTarget() -> enemy | null, difficulty }`. Enemy: `{ id, type, pos, hp, maxHp, state, shielded, group, alive }`.
Behaviour: patrol, investigate noise and last-known position, alert the squad, chase, attack, reposition, use cover,
flinch, retreat when hurt. Enemy shots go through `G.projectiles` or `G.player.damage`. Standard numbers (hp / damage):
drone 40 / 6, hound 80 / 18 melee, trooper 120 / 8 burst, turret 100 / 7, aegis 300 / 25 splash with an encrypted shield.
Combat difficulty (`prefs.combat`): story (damage x0.5, hp x0.8), standard, veteran (x1.5, x1.25).

### 5.10 Math engine (`src/math/*`), stream MATH. Pure logic: no DOM, no three.
`G.math = { skills: [{ id, name, strand, grade }], next({ context, skill?, strand? }) -> Problem, generate(skillId, level, seed?) -> Problem,
check(problem, input) -> { correct, canonical, close? }, record(problem, { correct, ms, hints, context }), hint(problem, step) -> string | null,
levelFor(skillId) -> 1..10, prefs(), setPrefs({ grade, auto, skills }), report() -> dashboard data, reset() }`.
`Problem = { id, skill, level, prompt, answer, answerType:'int'|'decimal'|'fraction'|'text', unit?, hints:[...], explain, visual? }`.
Prompts are plain text with `×`, `÷`, `a/b` fractions and `^` powers. Content: grades 2 to 8 (add/subtract, times tables,
multiply/divide, multi-digit, fractions, decimals, percentages, geometry, measurement, order of operations, negatives,
intro algebra, ratios and proportions). Adaptive level per skill, mastery tracking, spaced re-ask of missed problems
(within the session and across days), parent-selected skills, accuracy tracked separately from combat. Slice: `math`.

### 5.11 Wrist computer, puzzles, shop (`src/puzzle/*`, `css/puzzle.css`), stream PUZZLES
`G.wrist = { open({ type:'overcharge'|'decrypt'|'cache'|'deal'|'travel'|'custom', enemy?, skill?, title?, credits?, onSolved, onCancel }), close(), isOpen }`.
Q opens it (decrypt when `G.enemies.shieldedTarget()` returns one, else overcharge). It draws on a canvas texture given to
`G.viewmodel.setWristScreen`, raises the wrist, sets `G.time.setScale('wrist', 0.2)` and context `wrist`, takes typed answers
(digits, `-`, `.`, `/`, Backspace, Enter). Correct overcharge answer: `G.charge.add(1)`. Misses show a hint and stay recoverable.
`G.pacer` (`src/game/pacer.js`, owned by the campaign) opens it with type `travel` for every `prefs.mathDistance` metres on foot
(0 = off), in quiet moments only. The answer pays one core and `credits`. `G.pacer.progress` is `{ m, every, due }` or null.
While a problem is up, H (or `?`) shows the next hint and the picture (`wrist-pictures.js` draws `problem.visual`), emits
`wrist:hint`, and keeps the reward; R reads the problem aloud (`src/core/speech.js`: `spoken(text)`, `say`, `hush`).
`G.assist` (`src/game/assist.js`, owned by the campaign) is extra help for younger players: `{ on, aim(setting), damage, reading,
downs, trail }`. On when `prefs.assist` is true, or `'auto'` with `prefs.mathGrade` 4 or below. Weapons read `aim`, the player
`damage`, the radio `reading`. `trail.state` is `'on' | 'part way' | 'no route' | 'near' | 'off'`.
`G.puzzles = { types, open(spec, { onSolved, onClose }), close(), isOpen }` with spec `{ id, type, title?, level?, seed?, ...params }`:
full-screen DOM terminal UI, mode `terminal`, solved sets `terminal.<id>` and emits `terminal:solved`. Types: `keypad`,
`load-balance`, `battery`, `flow-ratio`, `fraction-route`, `sequence`, `dish-angle`, `cable-measure`, `percent-load`,
`calibrate` (algebra / order of operations), `distribute`, `decimal-fix`. Each generates from the math engine's level for its
skill, has two to four steps, hints, and records every answer with `G.math.record`.
`G.shop = { open(vendorId), close(), catalog }`: buying with credits; an optional "check the deal" sum earns the discount.

### 5.12 Audio (`src/audio/*`, `assets/audio/*`), stream AUDIO
`G.audio = { unlock(), play(name, { pos, volume, pitch, bus }) -> handle, loop(name, opts) -> handle { stop(), pos },
music: { setState('title'|'explore'|'tension'|'combat'|'boss'|'victory'|'silence', { fade }) },
ambience: { setZone(kind), addEmitter({ pos, kind, radius, volume }) -> handle }, duck(amount, seconds), setVolume(bus, v), names }`.
Listens to the bus and plays the right sound for every canonical event (section 4), spatialised. Honours
`volMaster`, `volMusic`, `volSfx`, `volVoice`, `volAmbience`. Original synthesis plus CC0 samples only.

### 5.13 UI and HUD (`src/ui/*`, `css/{boot,ui,hud}.css`, `index.html`), stream UI
`G.ui = { showTitle(), open(screen, params), close(), current, toast(text, opts), confirm(text) -> Promise<bool> }`.
Screens: title, profiles, settings (graphics, audio, controls, accessibility, game), pause, missions, map, journal, inventory,
achievements, parents (learning dashboard from `G.math.report()`), credits. HUD (`src/ui/hud.js`): crosshair with spread and hit
marker, health and shield, weapon and ammo, charge cores and ability keys, objective and world marker, compass or minimap from
`G.world.map`, interact prompt, radio subtitles, damage direction, toasts, boss bar, checkpoint tick. Reads state by polling
`G.player`, `G.weapons`, `G.charge`, `G.abilities`, `G.missions`, `G.interact`; reacts to events for transient effects.
Also the landing page `index.html` (links to `play.html`).

### 5.14 Campaign framework (`src/game/*`), stream CAMPAIGN
`G.interact = { add({ id, pos, radius, prompt, hold, enabled, onUse, los }) -> handle { remove(), enabled, prompt }, target }`.
`G.missions = { register(def), list(), state(id), start(id, checkpoint?), active, objective, markers, journal, complete(), restart() }`,
`G.radio = { say(who, text, { duration, priority }), queue }`, `G.economy = { credits, add(n, reason), spend(n) -> bool }`,
`G.inventory = { count(id), add(id, n), remove(id, n), items }`, `G.pickups = { spawn({ kind, pos, amount }) }`,
`G.checkpoints = { save(id), load(), last }`, `G.achievements = { unlock(id), list() }`, `G.prefs` (`slice('prefs')`:
`{ combat:'standard', mathGrade: 5, mathAuto: true, mathDistance: 200, skills: [] }`). Mission definitions live in `src/game/missions/m<N>.js`
and use the DSL documented by CAMPAIGN in `docs/MISSIONS.md`.

## 6. Controls (defaults in `src/core/input.js`)
WASD move, mouse look, Space jump / mantle, Shift sprint, C crouch (Ctrl also bound, but browsers reserve Ctrl+W),
LMB fire, RMB aim, R reload, E interact, F flashlight, Q LINK wrist computer, 1 to 4 and wheel switch weapons,
Z overcharge, X shield, V focus, G nova, M map, J journal, Tab inventory, Esc pause.

## 7. The Breakwater (district map)

Ground is y = 0. Streets (centre line, full right-of-way including sidewalks):

| Street | Runs | Centre | Right-of-way |
| --- | --- | --- | --- |
| Marrow Street | east-west | z = -40 | z -49 to -31 (road 11 m, sidewalks 3.5 m) |
| Harbor Street | east-west | z = 40 | z 31 to 49 |
| Kessler Avenue | north-south | x = 0 | x -9 to 9, from z -128 to the quay |
| Tanner Row | north-south | x = -118 | x -124 to -112 (road 7 m) |
| Foundry Lane | north-south | x = 118 | x 112 to 124 |
| Breakwater Quay | east-west | z = 100 | z 96 to 104, then water (surface y = -1.4) |

Sector rectangles `[x0, z0, x1, z1]` and their agreed openings onto the streets:

| Sector | Rect | Contents | Openings |
| --- | --- | --- | --- |
| `comms` Meridian Relay Station | [-112, -128, -9, -49] | fenced compound, two-storey station, relay tower | main gate (-60, -49) on Marrow; side door (-9, -90) on Kessler |
| `control` Helix Control | [9, -128, 112, -49] | plaza, lobby, control floors, core hall, basement | plaza (9, -90) on Kessler; service gate (60, -49) on Marrow |
| `oldtown` Old Town | [-112, -31, -9, 31] | storefronts, apartments, alleys, courtyard transformer, shop | Lantern Alley x = -60 through from Marrow to Harbor; cross alley z = 0 from Tanner to Kessler |
| `garage` Kessler Parking | [9, -31, 52, 31] | three-level parking structure | vehicle entry (9, 0) on Kessler; stair tower (50, 31) on Harbor |
| `substation` Breakwater Substation | [56, -31, 112, 31] | switchyard, transformers, control hut | main gate (84, 31) on Harbor; side gate (56, -10) on Coil Alley (x 52 to 56) |
| `warehouse` Pier 9 Warehouses | [-112, 49, -9, 96] | two warehouses, yard, container stacks | yard gate (-60, 49) on Harbor; side gate (-9, 72) on Kessler; quay side open |
| `waterfront` Breakwater Works | [9, 49, 112, 96] plus piers to z = 140 | pump house, crane, pier | gate (60, 49) on Harbor; quay side open |
| `underground` Conduit 7 | under the streets and under `control`, floor y = -5 | service tunnels | stairwells through the sidewalk at U1 x -44..-37, z -34..-31.5; U2 x 70..77, z 31.5..34; U3 x 30..37, z 97..99.5 |

`streets` (KIT) builds the roads, sidewalks, quay, water, street furniture, traffic signals, the three
stairwell openings (holes only), the sealed street ends at x = ±128 and z = -128, the elevated Skyway along
the north edge (z -150 to -132) and the backdrop skyline. Sectors build everything inside their rectangle,
including their own ground. Player start: `m1.start` at (-116, 0, 44), facing east.

## 8. Streams and ownership

| Stream | Owns |
| --- | --- |
| GFX | `src/render/{gfx,post,sky,lights,quality,materials}.js` |
| ASSETS | `assets/{textures,models,hdri,fonts}/**`, `assets/manifest.json`, `assets/attribution.json`, `tools/assets/**` |
| KIT | `src/world/kit.js`, `src/world/kit/**`, `src/world/district.js`, `src/world/sectors/streets.js`, `docs/KIT.md` |
| PLAYER | `src/player/**`, `src/render/vfx.js` |
| ROBOTS | `src/ai/models/**` |
| AI | `src/ai/*.js` |
| MATH | `src/math/**`, `tools/math-*.mjs` |
| PUZZLES | `src/puzzle/**`, `css/puzzle.css` |
| AUDIO | `src/audio/**`, `assets/audio/**`, `assets/manifest.d/audio.json`, `assets/attribution.d/audio.json` |
| UI | `src/ui/**`, `css/{boot,ui,hud}.css`, `index.html`, `assets/ui/**`, `assets/manifest.d/ui.json` |
| CAMPAIGN | `src/game/**`, `docs/MISSIONS.md` |

Finish with a short report: what you built, how you tested it (with the evidence), what is not done, and
anything the integrator must wire or another stream must change.

Dev helpers: each stream may also create `src/dev/<stream>-*.js`, `dev/<stream>*.html` and `tools/<stream>-*`.
Load a dev helper from your own system behind a URL parameter (for example `?gallery=1`); never from `main.js`.

## 9. Additions made during integration

What the streams added beyond sections 3 to 5. The source file headers are the reference; this is the index.

**Levels.** Roads sit at y = 0. Sidewalks, the quay and every lot sit at `kit.LOT` (0.15).

**`G.enemies`** also has `register(machine)` / `unregister(machine)` (a machine that simulates itself, such as
the boss, takes hits, stuns and shield decryption through the normal API; see the doc comment in
`src/ai/enemies.js`), `spawnGroup(group)`, `detection`, `combatState`, `target`, `unhack`, `reseed`, `types`.
`damage(e, amount)` takes the final amount and returns `{ dealt, shielded, destroyed, crit }`. Machines hold
fire and stop while `G.state.mode === 'cutscene'`; projectiles in flight are cleared at the cut.
Combat difficulty follows `G.prefs.combat` and the events `prefs:changed` and `profile:changed`.

**`G.nav`** also has `warm(budgetMs)` and `info`. It reads `G.physics.bvh`, `geometry` and `SURFACES`.

**`G.boss`** (`src/ai/boss.js`): `spawn({ center, radius, pylons, onStage, onDefeated })`, `active`. See `docs/LEVELS.md`.

**`G.world`** also has `stairwells` and `signals.auto`. `G.kit` adds `road, sidewalk, roadLine, crosswalk, roadBox,
manhole, drain, trafficSignal, utilityPole, wires, cable, busStop, water, streetLamp, barrelFire, collider,
onUpdate, dynamic, at` (see `docs/KIT.md`).

**`G.gfx`** also has `setInterior`, `setExposure`, `whenReady()`, `sky.preload`, and `lights.pooled`.
`G.mats` adds `variant()` (use it in place of `.clone()`), `variations`, `power`, `setWetness`.

**`G.weapons`** also has `scoped`, `reserveOf(id)`, `state(id)`; `spread` is in degrees.

**`G.hud`**: `visible`, `card(...)`, `boss.show({ name, sub, value, shielded })`, `boss.set(value, {...})`, `boss.hide()`.

**`G.wrist.prompt`** tells the HUD what the wrist key would do now. Solved terminals set the flags
`terminal.<id>` and `terminal.<id>.result`.

**Events added.** `enemy:windup { enemy, type, pos, kind, duration }`, `enemy:leap`, `enemy:calm`, `enemy:stunned`,
`enemy:hacked`, `enemy:step`, `enemy:servo`, `nav:built`, `nav:changed`, `gfx:quality`, `gfx:timeofday`,
`gfx:contextlost`, `gfx:contextrestored`, `prefs:changed { prefs }`, `ambient:patrol { zone, size }`,
`boss:stage { stage }`, `boss:defeated {}`. `door:opened` and `door:closed` carry `{ id, pos }`.

**`math:answered`** carries `first, skill, level, mastery, streak`. `G.math.check(...).close` is a string that
means the value is right and the form is wrong; treat it as "try again", never as a miss.

**Free roam.** `src/world/patrols.js` registers the spawn group `ambient.streets`; `src/game/ambient.js` runs the patrols.
