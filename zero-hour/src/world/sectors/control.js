// Helix Control (sector `control`, docs/LEVELS.md, "Mission 5: Zero Hour"). The district's control building: a cold,
// clean slab of an office block in front of the round core hall.
//
//   control/shared.js     levels, palette, furniture, state-driven screens
//   control/site.js       plaza on Kessler, lawn, staff car park, service yard on Marrow, the blocks round the drum
//   control/block.js      lobby, offices, security, canteen, concourse, operations floor
//   control/basement.js   stair hall, pump gallery, cooling plant, cable vaults, the link to Conduit 7
//   control/hall.js       the core hall (the finale)      control/reactor.js   the moving core
//   control/state.js      alarm and calm, shutters, lamps, displays: all derived from flags
//   control/spawns.js     machines                       control/people.js    Dr. Venn
//
// Levels: basement -5, ground 0.15, operations 4.55. The core hall floor is level with the basement and its ring
// catwalk with the ground floor. Three ways in: the front doors on the plaza, dock 1 in the yard, Conduit 7.
import { RECT, B, faces, screens, onLevel } from './control/shared.js';
import { buildScreens } from './control/displays.js';
import { buildSite } from './control/site.js';
import { buildBlock, videoWall } from './control/block.js';
import { buildBasement } from './control/basement.js';
import { buildHall } from './control/hall.js';
import { buildReactor } from './control/reactor.js';
import { buildVenn } from './control/people.js';
import { buildSpawns } from './control/spawns.js';
import { buildState } from './control/state.js';

export default {
  id: 'control',
  bounds: RECT,
  build(kit, G) {
    faces.length = screens.length = 0;
    kit.zone('control', RECT, { ambience: 'street', label: 'Helix Control', y0: B - 0.6 });
    buildSite(kit, G);
    buildBlock(kit, G);
    onLevel(kit, 'basement', () => buildBasement(kit, G));
    onLevel(kit, 'hall', () => buildHall(kit, G));
    const reactor = buildReactor(kit);
    buildVenn(kit);
    buildSpawns(kit);
    buildState(kit, G, { reactor, wall: videoWall.display, monitors: buildScreens(kit, faces) });
  },
};
