// Moo Era rides (v4.3): the Rocket Cow. Same shape as src/data/cars.js and skyRides.js plus `era: 'moo'` and `art: 'cow'`.
// Free (price 0) and granted once to every player (src/meta/moo.js grantMoo): never bought, never charged. A round spotted cow on
// two skis (the "wheels" are drawn as skis by src/game/mooArt.js) with a rocket booster on its back: NITRO is the rocket.
// Any car can drive Moo tracks and the Rocket Cow can drive Earth tracks. `tier` feeds the upgrade-cost formula (a mid car's upgrades).
export const MOO_RIDES = [
  {
    id: 'rocketcow',
    era: 'moo',
    art: 'cow',
    name: 'Rocket Cow',
    tagline: 'Skis, a bell and a rocket. Moo-ve over!',
    price: 0,
    tier: 3,
    color: '#f6f1e6',
    accent: '#ff7aa8',
    body: [[-1.7, -0.1], [-1.45, -0.4], [-0.8, -0.5], [0.8, -0.5], [1.45, -0.4], [1.7, -0.1], [1.7, 0.45], [1.45, 0.9], [0.7, 1.15], [-0.7, 1.15], [-1.45, 0.9], [-1.7, 0.45]],
    wheels: [{ x: -1.0, y: -0.5, r: 0.4 }, { x: 1.0, y: -0.5, r: 0.4 }],
    base: { power: 2.4, launchBoost: 2.4, nitroPower: 2.4, nitroCapacity: 2.2, suspension: 2.2, coinMult: 1.4, mass: 1.4, grip: 1.8 },
    boostMul: 1, ringMul: 1,
  },
];
export const MOO_RIDE_BY_ID = Object.fromEntries(MOO_RIDES.map((c) => [c.id, c]));
