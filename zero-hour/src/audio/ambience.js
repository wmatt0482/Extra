// Ambience: the bed for the zone you are standing in, one-shot "spots" scattered around you, and positioned
// emitters registered by the world. Beds are stereo loops mixed per zone kind and cross-faded when the
// kind changes; the zone kind also picks the reverb space.
import { SILENT } from './engine.js';

/** Zone kind -> bed layer gains, optional layer low-pass (Hz), reverb space, and what goes bump in the distance. */
export const ZONES = {
  street: { space: 'street', layers: { bed_wind: 0.5, bed_city: 0.85, bed_rain: 0.5 }, every: [7, 16],
    spots: { spot_siren: 1, spot_car: 3, spot_thunder: 1.5, spot_creak: 2, spot_rattle: 2, spot_gutter: 3, spot_alarm: 1, spot_boom: 1.5, spot_flap: 1 } },
  interior: { space: 'interior', layers: { bed_room: 0.9, bed_city: 0.3, bed_rain: 0.12 }, cut: { bed_city: 350, bed_rain: 1800 }, every: [9, 20],
    spots: { spot_creak: 4, spot_knock: 2.5, spot_thunder: 1, spot_boom: 1, spot_drip: 1 } },
  hall: { space: 'hall', layers: { bed_room: 0.7, bed_industrial: 0.35, bed_city: 0.2 }, cut: { bed_city: 400 }, every: [8, 18],
    spots: { spot_creak: 3, spot_clang: 2.5, spot_knock: 2, spot_drip: 2, spot_hiss: 1.5 } },
  underground: { space: 'underground', layers: { bed_tunnel: 0.95, bed_room: 0.2 }, every: [5, 12],
    spots: { spot_drip: 6, spot_clang: 2, spot_knock: 2, spot_creak: 1.5, spot_hiss: 1, spot_boom: 1 } },
  rooftop: { space: 'rooftop', layers: { bed_wind_high: 0.9, bed_city: 0.95, bed_rain: 0.3 }, every: [7, 15],
    spots: { spot_flap: 3, spot_rattle: 3, spot_siren: 1.5, spot_thunder: 2, spot_car: 2, spot_boom: 1.5, spot_horn: 1 } },
  waterfront: { space: 'waterfront', layers: { bed_water: 0.9, bed_wind: 0.6, bed_city: 0.45, bed_rain: 0.35 }, every: [7, 15],
    spots: { spot_horn: 2, spot_buoy: 3, spot_mooring: 4, spot_rattle: 1.5, spot_thunder: 1.5, spot_flap: 1.5, spot_siren: 0.7 } },
  industrial: { space: 'hall', layers: { bed_industrial: 0.85, bed_room: 0.3, bed_city: 0.25, bed_wind: 0.2 }, cut: { bed_city: 600 }, every: [6, 14],
    spots: { spot_clang: 4, spot_hiss: 3, spot_creak: 2, spot_knock: 2, spot_rattle: 1.5, spot_boom: 1 } },
  silence: { space: 'street', layers: {}, every: [1e9, 1e9], spots: {} },
};
/** Emitter kind -> loop sound and default mix. Extra kinds beyond the contract's list are welcome. */
export const EMITTERS = {
  transformer: { loop: 'em_transformer', vol: 0.8 }, machinery: { loop: 'em_machinery', vol: 0.8 }, generator: { loop: 'em_generator', vol: 0.8 },
  fire: { loop: 'em_fire', vol: 0.9 }, steam: { loop: 'em_steam', vol: 0.6 }, alarm: { loop: 'em_alarm', vol: 0.45 }, radio: { loop: 'em_radio', vol: 0.6 },
  sign: { loop: 'em_sign', vol: 0.7 }, vent: { loop: 'em_vent', vol: 0.7 }, drip: { loop: 'em_drip', vol: 0.8 }, water: { loop: 'em_water', vol: 0.7 },
  server: { loop: 'em_server', vol: 0.6 }, sparks: { loop: 'em_sparks', vol: 0.8 }, pump: { loop: 'em_pump', vol: 0.8 },
  rotor: { loop: 'rob_drone_rotor', vol: 0.5 }, shield: { loop: 'rob_aegis_shield', vol: 0.5 },
};
const ALIAS = { electric: 'sparks', electrical: 'sparks', hum: 'transformer', machine: 'machinery', alarms: 'alarm', neon: 'sign', buzz: 'sign', smoke: 'steam', fan: 'vent', computer: 'server', servers: 'server', spark: 'sparks', dripping: 'drip', engine: 'generator' };
const BEDS = ['bed_wind', 'bed_wind_high', 'bed_city', 'bed_rain', 'bed_water', 'bed_room', 'bed_tunnel', 'bed_industrial'];

/**
 * @param {object} engine from createEngine   @param {object} G game context
 */
export function createAmbience(engine, G) {
  const beds = new Map();          // bed name -> managed loop
  const emitters = new Set();
  let kind = 'silence', nextSpot = 0, clock = 0, level = 1, fading = 0;
  const _p = { x: 0, y: 0, z: 0 }, warned = new Set();

  /**
   * Cross-fade to the bed for a zone kind: 'street' | 'interior' | 'hall' | 'underground' | 'rooftop' |
   * 'waterfront' | 'industrial' | 'silence'. Also switches the reverb space. Unknown kinds fall back to 'street'.
   * @param {string} k zone kind   @param {{ fade?: number }} [o] fade seconds (default 2.5)
   */
  function setZone(k, o = {}) {
    if (!ZONES[k]) { if (k && !warned.has(k)) { warned.add(k); console.warn('[audio] unknown ambience kind', k); } k = 'street'; }
    const fade = o.fade ?? 2.5;
    if (k !== kind) nextSpot = clock + 2 + Math.random() * 5;
    kind = k;
    const z = ZONES[k];
    engine.setSpace(z.space, Math.min(fade, 1.6));
    for (const name of BEDS) {
      const target = (z.layers[name] || 0) * level;
      let l = beds.get(name);
      if (target > 0 && !l) { l = engine.loop(name, { volume: 0, bus: 'ambience', fadeIn: Math.max(0.3, fade) }); if (l !== SILENT) beds.set(name, l); }
      if (!l || l === SILENT) continue;
      l.target = target; l.tc = Math.max(0.05, fade / 3); l.fadeIn = Math.max(0.3, fade);
      l.setVolume(Math.max(target, l.playing ? 0.0015 : target), l.tc);   // keep the voice alive while it fades; update() drops it afterwards
      l.fadeEnd = clock + fade * 1.5; if (target === 0) fading = Math.max(fading, l.fadeEnd);
      l.setFilter(z.cut?.[name] || 20000, l.tc);
    }
  }
  /**
   * Register a positioned ambient source.
   * @param {{ pos: {x,y,z}, kind: string, radius?: number, volume?: number, zone?: string, power?: 'on'|'off' }} o
   *   kind: transformer | machinery | generator | fire | steam | alarm | radio | sign | vent | drip | water | server | sparks | pump.
   *   radius: metres at which it has faded out (default per kind). zone + power: only sound while flag power.<zone> is on (default) or off.
   * @returns {{ stop(): void, remove(): void, pos: {x,y,z}, enabled: boolean, setVolume(v:number): void }}
   */
  function addEmitter(o) {
    const key = EMITTERS[o.kind] ? o.kind : ALIAS[o.kind];
    const e = EMITTERS[key];
    if (!e || !o.pos) { if (!warned.has(o.kind)) { warned.add(o.kind); console.warn('[audio] unknown emitter kind', o.kind); } return { stop() {}, remove() {}, pos: { x: 0, y: 0, z: 0 }, enabled: false, setVolume() {} }; }
    const l = engine.loop(e.loop, { pos: o.pos, volume: e.vol * (o.volume ?? 1), bus: 'ambience', max: o.radius || undefined, ref: o.radius ? Math.max(1, Math.min(8, o.radius * 0.22)) : undefined, prio: 2 });
    l.zone = o.zone || null; l.power = o.power || 'on'; l.base = e.vol * (o.volume ?? 1);
    if (l.zone) l.enabled = !!G.flags?.get('power.' + l.zone) === (l.power === 'on');
    l.remove = () => { emitters.delete(l); l.stop(); };
    const stop = l.stop.bind(l); l.stop = (f) => { emitters.delete(l); stop(f); };
    emitters.add(l);
    return l;
  }
  /** Re-evaluate zone-gated emitters (after a power flag changes or a save loads). */
  function syncPower() { for (const l of emitters) if (l.zone) l.enabled = !!G.flags?.get('power.' + l.zone) === (l.power === 'on'); }
  /** Overall ambience bed level 0..1 (cut scenes or a quiet beat can pull the beds down without touching the slider). */
  function setLevel(v, fade = 1.5) { level = Math.max(0, Math.min(1, v)); setZone(kind, { fade }); }

  function spot() {
    const z = ZONES[kind], names = Object.keys(z.spots);
    if (!names.length) return;
    let total = 0; for (const n of names) total += z.spots[n];
    let r = Math.random() * total, pick = names[0];
    for (const n of names) { r -= z.spots[n]; if (r <= 0) { pick = n; break; } }
    const L = engine.listener, a = Math.random() * Math.PI * 2, near = kind === 'interior' || kind === 'underground' || kind === 'hall' || kind === 'industrial';
    const d = near ? 9 + Math.random() * 22 : 28 + Math.random() * 45;
    _p.x = L.x + Math.cos(a) * d; _p.z = L.z + Math.sin(a) * d; _p.y = L.y + (near ? Math.random() * 3 - 0.5 : 2 + Math.random() * 14);
    engine.play(pick, { pos: _p, volume: 0.6 + Math.random() * 0.5, max: 500 });
  }
  /** Per frame: schedule spots and drop faded-out bed layers. dt is real seconds. */
  function update(dt) {
    clock += dt;
    if (!engine.worldOn || !engine.running) return;
    if (clock >= nextSpot) { const [a, b] = ZONES[kind].every; nextSpot = clock + a + Math.random() * (b - a); spot(); }
    if (fading && clock > fading) { fading = 0; for (const name of BEDS) { const l = beds.get(name); if (l && l.target === 0) { l.stop(0.2); beds.delete(name); } } }
  }
  /** Session end: beds fade away; registered emitters stay (the world still exists). */
  function reset() { setZone('silence', { fade: 1 }); }
  /** Drop every emitter (the district is being rebuilt). */
  function clearEmitters() { for (const l of Array.from(emitters)) l.remove(); }

  return { setZone, addEmitter, syncPower, setLevel, update, reset, clearEmitters, get kind() { return kind; }, get emitters() { return emitters.size; }, zones: Object.keys(ZONES), kinds: Object.keys(EMITTERS) };
}
