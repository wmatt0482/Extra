// G.world: the Breakwater district at runtime (docs/CONTRACTS.md 5.6 and 7).
// build() imports the sector modules, runs them against G.kit (a sector that is not on disk yet gets a tidy
// placeholder lot so the district is walkable), finalizes the kit and draws the minimap. After that G.world
// answers questions (anchors, zones, spawns, doors, ladders) and owns power zones, triggers and the signals.
import * as THREE from 'three';
import { params, nextFrame, DEV } from '../core/util.js';

/** Sector table from CONTRACTS section 7. openings: [x, z, width] on the rect edge; open: sides with no boundary. */
export const SECTORS = [
  { id: 'streets', name: 'The Breakwater' },
  { id: 'comms', name: 'Meridian Relay Station', rect: [-112, -128, -9, -49], openings: [[-60, -49, 8], [-9, -90, 3]], open: 'n', look: 'concrete' },
  { id: 'control', name: 'Helix Control', rect: [9, -128, 112, -49], openings: [[9, -90, 16], [60, -49, 6]], open: 'n', look: 'concrete' },
  { id: 'oldtown', name: 'Old Town', rect: [-112, -31, -9, 31], openings: [[-60, -31, 4], [-60, 31, 4], [-112, 0, 4], [-9, 0, 4]], look: 'cobble' },
  { id: 'garage', name: 'Kessler Parking', rect: [9, -31, 52, 31], openings: [[9, 0, 7], [50, 31, 3]], look: 'concrete_floor' },
  { id: 'substation', name: 'Breakwater Substation', rect: [56, -31, 112, 31], openings: [[84, 31, 6], [56, -10, 3]], look: 'gravel' },
  { id: 'warehouse', name: 'Pier 9 Warehouses', rect: [-112, 49, -9, 96], openings: [[-60, 49, 8], [-9, 72, 4]], open: 's', look: 'concrete_dirty' },
  { id: 'waterfront', name: 'Breakwater Works', rect: [9, 49, 112, 96], openings: [[60, 49, 8]], open: 's', look: 'concrete_dirty' },
  { id: 'underground', name: 'Conduit 7' },
];
/** Stairwell openings through the pavement, shared by `streets` (holes, rails) and `underground` (stairs). `open` is the end the stairs start from. */
export const STAIRWELLS = {
  U1: { rect: [-44, -34, -37, -31.5], open: 'e' }, U2: { rect: [70, 31.5, 77, 34], open: 'w' }, U3: { rect: [30, 97, 37, 99.5], open: 'w' },
};
const MAP = { bounds: [-140, -140, 140, 150], scale: 4 };
const MAP_COLORS = { bg: '#0c1016', water: '#11273a', ground: '#1b2128', road: '#2b3038', pave: '#3d434b', building: '#5a6470', backdrop: '#262c34', wall: '#8792a0', fence: '#55606c' };
const _p = new THREE.Vector3();

/** Stand-in for a sector whose module is not on disk yet: ground, a construction hoarding with the agreed gaps, a site board. */
function placeholderLot(kit, def) {
  const [x0, z0, x1, z1] = def.rect, open = def.open || '', L = kit.LOT;
  kit.ground({ rect: def.rect, mat: def.look || 'concrete' });
  kit.zone(def.id, def.rect, { label: def.name, ambience: 'street' });
  const sides = { n: [[x0, z0], [x1, z0]], e: [[x1, z0], [x1, z1]], s: [[x1, z1], [x0, z1]], w: [[x0, z1], [x0, z0]] };
  for (const [side, [a, b]] of Object.entries(sides)) {
    if (open.includes(side)) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, gaps = [];
    for (const [ox, oz, w] of def.openings || []) { const t = (ox - a[0]) * ux + (oz - a[1]) * uz, d = Math.abs((ox - a[0]) * uz - (oz - a[1]) * ux); if (d < 0.6 && t > 0 && t < len) gaps.push([t - w / 2, t + w / 2]); }
    const inset = 0.35, off = [-uz * inset, ux * inset];             // just inside the lot line
    kit.fence({ type: 'hoarding', height: 2.4, path: [[a[0] + off[0], a[1] + off[1]], [b[0] + off[0], b[1] + off[1]]], gaps });
  }
  const [gx, gz] = def.openings?.[0] || [(x0 + x1) / 2, z0], cx = Math.max(x0 + 6, Math.min(x1 - 6, gx + 7)), cz = Math.max(z0 + 5, Math.min(z1 - 5, gz + (gz < (z0 + z1) / 2 ? 6 : -6)));
  kit.box({ size: [6, 2.6, 2.4], pos: [cx, L, cz], mat: { name: 'metal_painted', color: '#b7b29f', roughness: 0.7 } });
  kit.sign({ text: def.name.toUpperCase() + '\nSITE CLOSED', pos: [cx, L + 1.6, cz - 1.22], facing: 0, style: 'warning', height: 0.7, width: 3.6 });
  kit.sign({ text: def.name.toUpperCase() + '\nSITE CLOSED', pos: [cx, L + 1.6, cz + 1.22], facing: 180, style: 'warning', height: 0.7, width: 3.6 });
  kit.scatter(['barrel', 'crate', 'pallet', 'cone', 'barrier'], { area: [x0 + 4, z0 + 4, x1 - 4, z1 - 4], count: 10, seed: 'ph' + def.id, y: L, avoid: [[cx - 4, cz - 3, cx + 4, cz + 3]] });
  kit.anchor(def.id + '.centre', [(x0 + x1) / 2, L, (z0 + z1) / 2], 0);
}

function drawMap(reg, sectors) {
  const [x0, z0, x1, z1] = MAP.bounds, s = MAP.scale, c = document.createElement('canvas'); c.width = Math.round((x1 - x0) * s); c.height = Math.round((z1 - z0) * s);
  const g = c.getContext('2d'), X = (x) => (x - x0) * s, Z = (z) => (z - z0) * s;
  g.fillStyle = MAP_COLORS.water; g.fillRect(0, 0, c.width, c.height);
  const order = ['water', 'ground', 'road', 'pave', 'backdrop', 'building'];
  for (const kind of order) {
    g.fillStyle = MAP_COLORS[kind] || MAP_COLORS.ground;
    for (const p of reg.map.polys) { if (p.kind !== kind) continue; g.beginPath(); p.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); if (kind === 'building') { g.strokeStyle = MAP_COLORS.wall; g.lineWidth = 1; g.stroke(); } }
  }
  for (const l of reg.map.lines) { g.strokeStyle = l.kind === 'wall' ? MAP_COLORS.wall : MAP_COLORS.fence; g.lineWidth = l.kind === 'wall' ? 2 : 1; g.beginPath(); g.moveTo(X(l.a[0]), Z(l.a[1])); g.lineTo(X(l.b[0]), Z(l.b[1])); g.stroke(); }
  return c;
}

export default {
  name: 'world',
  always: true,
  init(G) {
    const kit = G.kit; if (!kit) { console.warn('[world] no kit: the district cannot be built'); return; }
    const reg = kit.reg, loaded = new Map();
    let zoneT = 0, current = null, sigT = 0, sigPhase = -1, guard = false, zonesSorted = [];
    const world = G.world = Object.assign(G.world || {}, {
      /** Build the whole district. onProgress(p 0..1, text). */
      async build(onProgress = () => {}) {
        onProgress(0, 'Reading the district plan');
        // dev: ?sectors=streets,oldtown builds only those (no placeholder lots for the rest)
        const only = new URLSearchParams(location.search).get('sectors')?.split(',').filter(Boolean) || null;
        await Promise.all(SECTORS.map(async (def) => {
          if (only && !only.includes(def.id)) return;
          try { loaded.set(def.id, (await import(`./sectors/${def.id}.js`)).default); }
          catch (e) { if (!/Failed to fetch|404|error loading|Importing a module script failed/i.test(String(e?.message || e))) console.error(`[world] sector "${def.id}" failed to load`, e); }
        }));
        world.sectors = SECTORS.map((d) => ({ id: d.id, name: d.name, rect: d.rect || null, built: loaded.has(d.id), placeholder: !loaded.has(d.id) && !!d.rect }));
        for (let i = 0; i < SECTORS.length; i++) {
          const def = SECTORS[i], mod = loaded.get(def.id);
          onProgress(0.05 + 0.6 * (i / SECTORS.length), 'Building ' + def.name);
          const prev = kit.core.sector; kit.core.sector = def.id;
          try { if (mod?.build) await mod.build(kit, G); else if (def.rect && !only) placeholderLot(kit, def); }
          catch (e) { console.error(`[world] sector "${def.id}" failed while building`, e); }
          finally { kit.core.sector = prev; }
          await nextFrame();
        }
        if (params.has('kitgallery')) { try { const g = (await import('../dev/kit-gallery.js')).default; kit.sector('streets', () => g.build(kit, G)); } catch (e) { console.error('[world] kit gallery failed', e); } }
        const stats = await kit.finalize((p, t) => onProgress(0.68 + 0.27 * p, t || 'Assembling the district'));
        zonesSorted = reg.zones.slice().sort((a, b) => a.area - b.area);
        world.map = { canvas: drawMap(reg, world.sectors), bounds: MAP.bounds.slice(), labels: reg.map.labels };
        if (DEV && params.get('power')) for (const z of (params.get('power') === 'all' ? kit.POWER_ZONES : params.get('power').split(','))) G.flags.set('power.' + z, true);
        kit.fx.resync();
        onProgress(1, 'District ready');
        if (DEV) console.info('[world] built', stats, kit.fx.stats());
        return stats;
      },
      /** True when a sector module exists on disk (valid once build() has started). */
      hasSector: (id) => loaded.has(id),
      /** Named point -> { pos: Vector3, yaw (radians), pitch } | null. */
      anchor: (name) => reg.anchors[name] || null,
      anchors: Object.assign(reg.anchors, G.world?.anchors || {}),
      /** Smallest zone containing a position, or null. */
      zoneAt(pos) { for (const z of zonesSorted) if (z.box.containsPoint(pos)) return z; return null; },
      zones: reg.zones,
      /** Switch a power zone. Sets flag power.<zone>, lights the zone (with a stutter unless flicker:false), emits power:changed. */
      setPower(zone, on, o = {}) {
        on = !!on; guard = true; try { if (!!G.flags.get('power.' + zone) !== on) G.flags.set('power.' + zone, on); } finally { guard = false; }
        if (kit.fx.zoneOn(zone) === on) return;
        kit.fx.setZone(zone, on, o.flicker !== false);
        G.audio?.ambience?.syncPower?.();
        G.bus.emit('power:changed', { zone, on });
      },
      powered: (zone) => !!G.flags.get('power.' + zone),
      /** Door record by id: { open(), close(), toggle(), lock(), unlock(), isOpen, locked, pos }. */
      door: (id) => reg.doors.get(id) || null,
      doors: reg.doors,
      ladders: reg.ladders,
      /** Spawn points of a group (all of them without an argument). */
      spawns: (group) => (group ? reg.spawns.filter((s) => s.group === group) : reg.spawns),
      covers: reg.covers, triggers: reg.triggers, signals: Object.assign(reg.signals, { auto: true }),
      logs: reg.logs, terminals: reg.terminals, caches: reg.caches, civilians: reg.civilians, shops: reg.shops, pickups: reg.pickups,
      stairwells: STAIRWELLS, sectors: [], map: G.world?.map || null, killY: -30,
      /** Name of the zone the player is in right now ('' outside every zone). */
      get zone() { return current ? current.name : ''; },
    });
    G.bus.on('flag', ({ key, value }) => { if (!guard && kit.finalized && typeof key === 'string' && key.startsWith('power.')) world.setPower(key.slice(6), !!value); });

    this.update = (dt) => {
      if (!kit.finalized) return;
      const pp = G.player?.pos || G.camera?.getWorldPosition(_p); if (!pp) return;
      // triggers every frame (cheap box tests), zones four times a second
      for (const t of reg.triggers) {
        const inside = t.box.containsPoint(pp);
        if (inside !== t.inside) { t.inside = inside; if (inside && t.once && t.fired) continue; if (inside) t.fired = true; G.bus.emit(inside ? 'trigger:enter' : 'trigger:exit', { id: t.id, data: t.data }); }
      }
      zoneT -= dt;
      if (zoneT <= 0) { zoneT = 0.25; const z = world.zoneAt(pp); if (z !== current) { current = z; if (z) G.bus.emit('zone:enter', { zone: z.name, ambience: z.ambience, label: z.label }); } }
      // traffic signals: a plain two-phase cycle with power, flashing amber on battery without
      if (reg.signals.auto && reg.signals.length) {
        sigT += dt; let phase, on = true;
        if (!world.powered('streets')) { phase = 8 + (Math.floor(sigT * 1.6) % 2); on = phase === 8; }
        else { const t = sigT % 34; phase = t < 13 ? 0 : t < 16 ? 1 : t < 17 ? 2 : t < 30 ? 3 : t < 33 ? 4 : 5; }
        if (phase !== sigPhase) {
          sigPhase = phase;
          for (const s of reg.signals) {
            if (phase >= 8) s.set('flash', on);
            else { const mine = s.group === 'a' ? phase : (phase + 3) % 6; s.set(mine === 0 ? 'green' : mine === 1 ? 'amber' : 'red'); }
          }
        }
      }
    };
  },
  start(G) { if (G.kit?.finalized) G.kit.fx.resync(); },
};
