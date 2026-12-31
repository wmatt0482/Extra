# ZERO HOUR

A first-person action game that runs in a browser. The player is RELAY, a young field technician in the
Breakwater district of Port Calder, where the HELIX power grid has shut the city down and put its security
machines on the streets. Mathematics is how the player's equipment works: solving on the LINK wrist computer
charges weapons, breaks machine shields and brings the district's infrastructure back.

Audience: ages 9 to 14, with depth for adults. Math content covers school grades 2 to 8 and adapts to the player.
Every opponent is a robot; combat is energy-based with no blood or gore.

Live build: https://zero-hour.photoframe-server.workers.dev/

## Quick start

The game is a static site: plain ES modules, no build step, no server code, no accounts.

```bash
cd zero-hour
python3 -m http.server 8700
```

Open http://localhost:8700/ for the landing page or http://localhost:8700/play.html for the game.
Any static file server works. Opening the files straight from disk does not, because browsers block module
imports from `file://`.

Requirements: a desktop browser with WebGL2 (current Chrome, Edge, Firefox or Safari), a keyboard and a mouse.
Progress is saved in the browser's local storage.

## Controls

| Action | Keys |
| --- | --- |
| Move | W A S D or the arrow keys |
| Look, fire, aim | Mouse, left button, right button |
| Jump, sprint, crouch | Space, Shift, C |
| Reload, interact | R, E |
| LINK wrist computer | Q |
| Abilities: overcharge, shield, focus, nova | Z, X, V, G |
| Weapons | 1 to 4 or the mouse wheel |
| Flashlight, medkit | F, H |
| Shove a machine back | T |
| Map, journal, inventory | M, J, Tab |
| Pause | Esc or P |

Every binding can be changed in Settings.

Without a mouse: New Game, Playing with, Laptop trackpad (or Settings, Controls: "Arrow keys look around" and "Fire by itself").
W A S D walk, the arrow keys turn the view, and the weapon fires whenever the crosshair is on a machine it can hurt.

On the LINK screen, H shows a hint and a picture before any answer is given, and R reads the problem aloud in the
browser's own voice. Neither costs anything.
Fullscreen is in Settings and in the pause menu.

LINK also asks a problem by itself for every 200 m travelled on foot (a position check). It waits for a quiet moment, and
Q puts it off for 60 m. Settings, Game, Position checks sets the distance to 100, 200 or 400 m, or turns it off.

## Playing in grades 2 to 4

New Game starts at grade 4. Picking grade 4 or below also picks Story combat and turns Extra help on; both can be changed
there or later in Settings, Game. Extra help (`src/game/assist.js`) does five things and leaves the missions, the math and the
rewards alone:

- a trail of lights on the ground leads to the current objective, outside fights;
- shots that pass near a machine bend onto it from further out;
- a medkit is used by itself when health runs low;
- each time the player goes down in the same place, machines there hit softer, until the next checkpoint;
- radio lines and their subtitles stay up a third longer.

Terminals that use a skill from a later grade (percent, ratio) start one level lower for each grade the player is short of it.

## Folder layout

| Path | Contents |
| --- | --- |
| `index.html`, `play.html` | Landing page and the game page |
| `src/core` | Loop, event bus, input, saves, settings, asset loading |
| `src/render` | Renderer, post-processing, sky, lights, materials, effects |
| `src/world` | Physics, the world kit, the district and its sectors (`src/world/sectors`) |
| `src/player` | Movement, camera, weapons, abilities, first-person models |
| `src/ai` | Robot models, behaviour, navigation, the boss |
| `src/math` | Problem generators, answer checking, the learner model and scheduler |
| `src/puzzle` | The LINK wrist computer, terminal puzzles, the shop |
| `src/game` | Campaign, missions (`src/game/missions`), checkpoints, inventory, radio |
| `src/life` | Traffic, residents, ambient events |
| `src/audio` | Synthesised sound effects, ambience and the adaptive score |
| `src/ui` | Menus, HUD, parent dashboard |
| `assets` | Textures, models, HDR skies, fonts, icons, with `manifest.json` |
| `vendor` | Three.js r170 and three-mesh-bvh, vendored |
| `tools` | Tests, screenshot tools, the build and the deploy script |
| `docs` | `CONTRACTS.md` (interfaces), `KIT.md` (world building), `MISSIONS.md` (mission scripting), `LEVELS.md` (level design) |

## Assets and licences

Every third-party asset is CC0 or OFL and is listed with its source in `assets/attribution.json`;
`assets/ATTRIBUTION.md` is the readable version. Textures, models and skies come from Poly Haven and ambientCG.
Fonts come from Fontsource under the SIL Open Font License. All audio is synthesised by the code in `src/audio`.
`node tools/assets/verify.mjs` checks that every file on disk has an attribution row and every row has a file.
It needs four packages outside the project; point `ZH_ASSET_TOOLS` at the folder that holds them:

```bash
npm install --prefix /tmp/zh-asset-tools @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
```

```bash
ZH_ASSET_TOOLS=/tmp/zh-asset-tools node tools/assets/verify.mjs
```

## Testing

Tests drive the real game in headless Chromium through Playwright. They step the simulation with
`G.advance(seconds)` and a virtual input layer, so they do not depend on frame rate. Start the static server
first (port 8700).

```bash
node tools/math-tests.mjs
```

```bash
node tools/smoke.cjs --url "http://localhost:8700/play.html?dev=1&vlock=1&sectors=streets"
```

```bash
node tools/flow.cjs --base http://localhost:8700 --out /tmp/flow
```

Test sessions (`?dev=1`) leave position checks out unless `&checks=1` is in the address. `ZH_CHECKS=1` in front of a
scripted playthrough plays it with the checks on and answers each one. They leave extra help out as well, unless `&assist=1` is
there; `ZH_ASSIST=1` in front of a playthrough turns it on and prints how the guide trail did at every step.

| Tool | What it checks |
| --- | --- |
| `tools/math-tests.mjs` | Every math skill: generated problems, answers, distractors, answer checking (no browser) |
| `tools/smoke.cjs` | All systems together: boot, rendering, movement, weapons, abilities, robots, math, puzzles, shop, campaign, saves, audio, HUD, menus |
| `tools/flow.cjs` | First run with real key and mouse events: landing page, title, New Game, play, pause, Continue |
| `tools/player-test.cjs`, `tools/ai-test.cjs`, `tools/puzzle-run.cjs`, `tools/campaign-*.cjs` | One system each, in depth |
| `tools/*-play.cjs` | Scripted playthroughs: `oldtown` (Mission 1), `comms` (2), `warehouse` (3), `substation` (4), `control` (5), `waterfront` (the side jobs) |
| `tools/campaign-links.cjs` | Every mission handing over to the next, the ending, and a save reloaded afterwards |
| `tools/assist-test.cjs` | Extra help, the guide trail, the LINK hint key, arrow-key turning, fire by itself |
| `tools/pacer-test.cjs` | Position checks: distance, quiet moments, answers, putting one off, the setting, reload |
| `tools/life-check.cjs` | Residents, traffic, signals and street events (`--part all`) |
| `tools/shot.cjs`, `tools/kit-shots.cjs` | Screenshots with draw-call and triangle counts |

### Development URL parameters

Add these to `play.html`. `dev=1` skips the title screen and exposes the game context as `window.__ZH`.

| Parameter | Effect |
| --- | --- |
| `dev=1` | Start in play immediately |
| `vlock=1` | Virtual pointer lock, for headless browsers |
| `arena=1` | Small test arena instead of the district |
| `sectors=streets,oldtown` | Build only the named sectors |
| `mission=m1`, `cp=<checkpoint>` | Start a mission, optionally at a checkpoint |
| `spawn=x,y,z` | Start position |
| `power=all` or `power=oldtown,streets` | Restore power zones |
| `tod=dusk`, `night`, `dawn` | Time of day |
| `q=low`, `medium`, `high`, `ultra` | Graphics quality (otherwise chosen automatically) |
| `fly=1` | Free camera |
| `only=a,b` or `no=a,b` | Load only, or skip, the named systems |

## Build

```bash
node tools/build.mjs --check
```

Writes `dist/`: the pages, styles, source, assets and only the vendor modules the game imports. `--check` fails
the build if an import or a manifest path points at a missing file. `dist/` is a complete static site.

## Deploy

**Any static host.** Upload the contents of `dist/` as they are (Cloudflare Pages, Netlify, GitHub Pages, S3
with static hosting, nginx). Serve `.js` as `text/javascript`, `.glb` as `model/gltf-binary` and `.webp` as
`image/webp`. No rewrites, headers or environment variables are needed.

**The live build** runs on a Cloudflare Worker that stores the site in a Durable Object
(`tools/deploy/worker.js`), because the account it was deployed from could publish Worker scripts but could
not use Pages or static-asset uploads. To publish there:

```bash
CLOUDFLARE_ACCOUNT_ID=<account id> CLOUDFLARE_API_TOKEN=<token with Workers Scripts: Edit> bash tools/deploy/deploy.sh
```

The script builds, deploys the Worker with a one-time upload key, uploads every file as a new version, switches
the live site to that version in one step, and compares ten files on the live site with the build byte for byte.
A failed upload leaves the previous version live.

## Known limits

- WebGL2 only. A WebGPU renderer was not built, because it could not be tested in the development environment.
- Textures ship as WebP and are reduced on the Low and Medium presets. GPU-compressed KTX2 textures would cut memory
  use further.
- Development and testing ran on a software renderer. Frame rate on real graphics hardware is unmeasured. The full
  district draws at most about 500 calls and 1.6 million triangles per frame on High.
- The sound was checked by measurement (levels, spectra, timing). Nobody has listened to it.
- Combat difficulty was tuned with scripted players of different skill, not with children.
- Vehicles and people are built in code, because no CC0 models of them were available from the reachable sources.
- No touch or gamepad controls.
