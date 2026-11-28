// The Moo Era's state in a child's save (v4.3). Pure, no DOM; unit-tested in tools/spelling-tests.mjs.
//
// There is almost no state: the Moo Era is open to everyone (no gate, no road, no parent switch).
//   - the Rocket Cow is granted once to every player: owned + upgrade levels, never charged (grantMoo; normalize() calls it, so a save
//     that merged in from another device or came from an older app has it too). It is only equipped if the child picks it.
//   - the Moo tracks use the normal save fields: save.unlocked (moo-1 is always open), save.best, save.levels.
//   - save.sky.era may be 'moo' (the tab the child last looked at, src/meta/sky.js); save.seen.moo = the intro card has been shown once.
import { mooFirstTrackIds, mooFreeRideIds } from './mooData.js';
import { UPGRADES } from '../data/upgrades.js';

/** Give the player every free Moo ride (the Rocket Cow) once. Idempotent; returns true when something was added. */
export function grantMoo(save) {
  if (!save) return false;
  if (!Array.isArray(save.owned)) save.owned = ['beater'];
  if (!save.levels || typeof save.levels !== 'object') save.levels = {};
  let added = false;
  for (const id of mooFreeRideIds()) {
    if (!save.owned.includes(id)) { save.owned.push(id); added = true; }
    if (!save.levels[id] || typeof save.levels[id] !== 'object') {
      save.levels[id] = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    }
  }
  return added;
}

/** Moo tracks open from the start (moo-1). */
export const mooOpenIds = () => mooFirstTrackIds();

/** The one-time intro card is due (first visit to the Moo tab). */
export const mooIntroDue = (save) => !!save && !(save.seen && save.seen.moo === true);
export function markMooSeen(save) {
  if (!save) return save;
  if (!save.seen || typeof save.seen !== 'object') save.seen = {};
  save.seen.moo = true;
  return save;
}

/** "Moo Era · 2 / 4 tracks" for the Lab card (tracks open = the first, plus every one whose predecessor was beaten). */
export function mooTracksText(save, tracks) {
  const list = Array.isArray(tracks) ? tracks : [];
  const open = list.filter((t) => !t.unlockedBy || (save.unlocked || []).includes(t.id)).length;
  return `Moo Era · ${open} / ${list.length} tracks`;
}
