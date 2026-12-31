// Extra help for younger players, one switch per profile (prefs.assist: 'auto' | true | false; auto means on for school
// grades 2 to 4). It leaves the missions, the maths and the rewards as they are and changes how much slack there is:
//   - a trail of lights on the ground leads to the objective (trail.js), outside fights;
//   - shots that pass near a machine bend onto it from further out (weapons.js reads `aim`);
//   - a medkit is used by itself when health runs low;
//   - after each time the player goes down at the same place, machines hit softer there;
//   - radio lines and their subtitles stay up longer (radio.js reads `reading`).
import { createTrail } from './trail.js';

export const ASSIST = {
  grades: 4,                      // 'auto' covers this grade and below
  aim: 0.8,                       // aim assist is at least this
  reading: 1.35,                  // how much longer a radio line stays up
  medkitAt: 34, medkitEvery: 3,   // health points; seconds between two automatic medkits
  soften: 0.75, softest: 0.4,     // damage multiplier per time down since the last checkpoint, and its floor
};
/** Is extra help on for these preferences? */
export const assistFor = (prefs) => (typeof prefs?.assist === 'boolean' ? prefs.assist : (prefs?.mathGrade ?? 4) <= ASSIST.grades);

const EASED = [
  'Back on your feet. I am jamming their aim now, so their shots will sting less.',
  'You are up again. I turned their power down another notch. Take it slowly and use cover.',
  'I have got you. Their weapons are running weak now. You can do this one.',
];

export function createAssist(C) {
  const G = C.G, trail = createTrail(C);
  // ?dev sessions are scripted tests written for the plain game: they get the help only when they ask for it (&assist=1)
  const forced = G.params.has('assist') ? G.params.get('assist') !== '0' : G.dev ? false : null;
  let downs = 0, medkitT = 0, on = false, t = 0;

  G.bus.on('player:down', () => { downs++; });
  G.bus.on('checkpoint', () => { if (!C.checkpoints?.rebooting) downs = 0; });
  G.bus.on('mission:start', () => { downs = 0; });

  const api = {
    rules: ASSIST, trail,
    get on() { return on; },
    /** Aim assist strength to use, given the player's own setting. */
    aim: (setting) => (on ? Math.max(setting, ASSIST.aim) : setting),
    /** Multiplier on damage from machines. */
    get damage() { return on ? Math.max(ASSIST.softest, ASSIST.soften ** downs) : 1; },
    /** Multiplier on how long a radio line stays up. */
    get reading() { return on ? ASSIST.reading : 1; },
    /** Times the player went down since the last checkpoint. */
    get downs() { return downs; },
    /** What Juno says after a reboot when the help kicked in, or null. */
    respawnLine: () => (on && downs > 0 ? EASED[Math.min(downs, EASED.length) - 1] : null),
    reset() { downs = 0; medkitT = 0; t = 0; on = forced ?? assistFor(G.prefs); trail.clear(); },
    update(dt) {
      if ((t -= dt) <= 0) { t = 0.5; on = forced ?? assistFor(G.prefs); }
      medkitT -= dt;
      const P = G.player, play = G.state.mode === 'play' && !C.cinematic;
      if (on && play && P?.alive && medkitT <= 0 && P.health <= ASSIST.medkitAt && C.inventory.count('medkit') > 0) {
        medkitT = ASSIST.medkitEvery;
        if (C.inventory.use('medkit')) G.bus.emit('ui:toast', { text: 'Medkit used', kind: 'info' });
      }
      trail.update(dt, on && play && !!P?.alive && C.combat !== 'combat' && !C.checkpoints.rebooting);
    },
  };
  return api;
}
