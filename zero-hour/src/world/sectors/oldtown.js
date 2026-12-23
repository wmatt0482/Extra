// ZERO HOUR - sector `oldtown` (docs/LEVELS.md). Brick walk-ups over shops, Lantern Alley, the cross alley,
// Lantern Court with its transformer, Okafor Salvage & Supply (Tess's counter, the safehouse), Pell's Cycles, the
// stairwell of 12 Lantern Court and the roof route. Mission 1 is played here: src/game/missions/m1.js.
//
// Shared numbers live in oldtown/plan.js. Flags this sector reads: power.oldtown (lights, bulbs, residents at the
// windows, the shutter, the lockdown gates), story.m1.armed (the VOLT is gone from its case), m1.lock_broken.
// Flags it writes: oldtown.gates (the lockdown gates have rolled back once), oldtown.residents.
import { L, RECT, OKAFOR, PELL, TOWER } from './oldtown/plan.js';
import { buildRows, buildYards } from './oldtown/rows.js';
import { buildInteriors } from './oldtown/interiors.js';
import { buildCourt } from './oldtown/court.js';
import { buildStart } from './oldtown/start.js';
import { buildAlleys } from './oldtown/alleys.js';
import { buildRoofs } from './oldtown/roofs.js';
import { buildMeta } from './oldtown/meta.js';

export default {
  id: 'oldtown',
  bounds: RECT,
  build(kit, G) {
    // wet cobbles everywhere outdoors; the three enterable buildings bring their own floors
    kit.ground({ rect: RECT, y: L, mat: { name: 'cobble', color: '#47474a' }, holes: [OKAFOR, PELL, TOWER] });
    buildMeta(kit);
    buildRows(kit);
    buildYards(kit);
    buildInteriors(kit);
    buildCourt(kit);
    buildAlleys(kit);
    buildRoofs(kit);
    buildStart(kit, G);
  },
};
