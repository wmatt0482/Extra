// Weapon tuning. One table drives firing (weapons.js), the first-person models (viewmodel.js) and the HUD.
// Angles are degrees, times seconds, distances metres.
export const WEAPON_ORDER = ['sidearm', 'carbine', 'scatter', 'lance'];

export const WEAPONS = {
  sidearm: {
    id: 'sidearm', name: 'VOLT-9', kind: 'Arc sidearm', slot: 1, mode: 'semi',
    damage: 22, magSize: 12, reserveMax: Infinity, startReserve: Infinity,
    interval: 0.13, reload: 1.15, draw: 0.26, holster: 0.16,
    spread: { hip: 0.45, ads: 0.06, move: 0.45, air: 1.5, perShot: 0.6, max: 2.4, recover: 8, crouch: 0.7 },
    recoil: { up: 1.15, side: 0.4, ads: 0.7, kick: 1 },
    range: 110, falloff: [28, 70, 0.6], adsZoom: 0.84, adsTime: 0.14, adsMove: 0.82,
    color: 0x4fe3ff, noise: 30, shake: 0.07, tracerWidth: 0.03, flash: 34,
  },
  carbine: {
    id: 'carbine', name: 'PULSE', kind: 'Pulse carbine', slot: 2, mode: 'auto',
    damage: 13, magSize: 30, reserveMax: 240, startReserve: 120,
    interval: 0.1, reload: 1.7, draw: 0.34, holster: 0.2,
    spread: { hip: 0.9, ads: 0.16, move: 0.6, air: 2, perShot: 0.2, max: 2.8, recover: 6.5, crouch: 0.7 },
    recoil: { up: 0.4, side: 0.2, ads: 0.6, kick: 0.6, pattern: [0, 0.1, -0.12, 0.2, 0.26, -0.05, -0.28, -0.2, 0.1, 0.3, 0.12, -0.24] },
    range: 130, falloff: [35, 90, 0.55], adsZoom: 0.7, adsTime: 0.18, adsMove: 0.74,
    color: 0x49ffb7, noise: 38, shake: 0.045, tracerWidth: 0.026, flash: 28, heatPerShot: 0.05, cool: 0.45,
  },
  scatter: {
    id: 'scatter', name: 'ARC', kind: 'Arc scattergun', slot: 3, mode: 'semi',
    damage: 9, pellets: 8, magSize: 6, reserveMax: 48, startReserve: 24,
    interval: 0.6, reload: 2.0, draw: 0.38, holster: 0.22,
    spread: { hip: 0.4, ads: 0.3, move: 0.3, air: 1, perShot: 0.8, max: 1.6, recover: 4, crouch: 0.85 },
    pelletSpread: 3.7, pelletSpreadAds: 2.7,
    projectile: { speed: 105, life: 0.4, radius: 0.045 },
    recoil: { up: 3.3, side: 0.9, ads: 0.8, kick: 1.9 },
    range: 42, adsZoom: 0.86, adsTime: 0.17, adsMove: 0.8,
    color: 0xffb347, noise: 46, shake: 0.2, tracerWidth: 0.04, flash: 70,
  },
  lance: {
    id: 'lance', name: 'RAIL', kind: 'Rail lance', slot: 4, mode: 'charge',
    damage: 120, minDamage: 48, magSize: 4, reserveMax: 20, startReserve: 8,
    interval: 0.75, reload: 2.3, draw: 0.44, holster: 0.26,
    chargeTime: 0.85, minCharge: 0.35, pierce: 3,
    spread: { hip: 1.1, ads: 0, move: 1.4, air: 3, perShot: 0, max: 3, recover: 6, crouch: 0.6 },
    recoil: { up: 4.4, side: 0.7, ads: 0.55, kick: 2.6 },
    range: 300, adsZoom: 0.27, adsTime: 0.22, adsMove: 0.55, scoped: true,
    color: 0xb48cff, noise: 60, shake: 0.32, tracerWidth: 0.11, flash: 90,
  },
};
