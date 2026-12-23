// WARDEN PRIME, the final boss (docs/LEVELS.md). Publishes G.boss; the fight itself is in src/ai/boss/fight.js,
// its numbers in src/ai/boss/tuning.js and the model in src/ai/models/warden.js.
//
//   const boss = G.boss.spawn({
//     center, radius,            // the arena: middle of the floor and metres to the wall
//     pylons: [v1, v2, v3],      // the foot of each power pylon (Vector3 or [x, y, z])
//     stage: ctx.vars.stage,     // optional, 1..3: resume at a checkpoint
//     onStage(stage, boss) {},   // at the start of every stage, stage 1 and resumed stages included
//     onDefeated(boss) {},       // once, after it has powered down and knelt (about 4 s after the last hit)
//     at, yaw, intro, collars    // optional: where it stands (default center), heading, the start-up scene
//   });                          // (default: only when starting at stage 1), glowing collars on the pylons (default on)
//   boss.restart(stage)          // begin a stage again in place      boss.remove()   take it out of the world
//   boss.hp, boss.maxHp, boss.stage, boss.phase ('intro' | 'fight' | 'change' | 'ending' | 'done'), boss.shielded, boss.pos
//   G.boss.active                // the live boss, or null: before a spawn, after boss:defeated, after remove()
//
// spawn() may be called again at any time: the old machine is removed first. When the player goes down it stops
// attacking; if the checkpoint restore spawns it again that one is used, otherwise the same stage starts over at
// player:respawn. It never attacks in a cutscene, and the whole system stands still in menus, terminals and pauses.
//
// Events: boss:stage { stage, name }, boss:defeated {}, and for sounds, radio lines and tests: boss:attack { kind,
// phase: 'windup' | 'strike', duration, pos }, boss:coupler { index, left, pos }, boss:pylon { index, state, pos }.
import { createFight, NAME } from './boss/fight.js';
import { createWarden, preloadWarden } from './models/warden.js';

let fight = null;

export default {
  name: 'boss', always: false,
  init(G) {
    const drop = () => { const f = fight; fight = null; f?.remove(); };
    G.boss = {
      name: NAME,
      /** Put WARDEN PRIME in the world and start the fight. See the top of this file. @returns {object} boss */
      spawn(o = {}) {
        if (!o.center) throw new Error('[boss] spawn needs { center, radius, pylons }');
        drop(); return (fight = createFight(G, o, (f) => { if (fight === f) fight = null; }));
      },
      /** Only the machine, already kneeling and dark, for a save made after the fight. { center, yaw }. @returns {{ remove() }} */
      rest(o) {
        drop(); const body = createWarden(G); let gone = false;
        body.root.position.set(...(Array.isArray(o.center) ? o.center : [o.center.x, o.center.y, o.center.z])); body.root.rotation.y = o.yaw ?? 0;
        body.sleep(); body.ember = 0; for (let i = 0; i < 3; i++) body.setBroken(i); G.scene.add(body.root); body.animate(0.016, { speed: 0, alert: 0 });
        const h = { root: body.root, update() {}, phase: 'done', remove() { if (gone) return; gone = true; if (fight === h) fight = null; body.dispose(); } };
        return (fight = h);
      },
      /** { name, hp, maxHp, stage, ... } while it is up, otherwise null. */
      get active() { return fight && fight.phase !== 'done' ? fight : null; },
      /** The machine even after it has knelt (null once removed). */
      get last() { return fight; },
      /** Build the geometry ahead of time (about a quarter of a second), for example behind a fade. */
      preload() { preloadWarden(G); },
      remove: drop,
    };
    G.bus.on('session:end', drop); G.bus.on('mission:abort', drop);
  },
  async ready(G) {
    if (G.params?.has?.('boss') && G.params.has('arena')) { try { const m = await import('../dev/boss-arena.js'); m.install(G); } catch (e) { console.error('[boss] arena helper failed', e); } }
  },
  start(G) { G.boss.remove(); },
  reset(G) { G.boss.remove(); },
  update(dt) { fight?.update(dt); },
};
