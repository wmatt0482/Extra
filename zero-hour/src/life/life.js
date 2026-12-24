// System `life` (stream LIFE): the people and traffic of Port Calder. Signals, vehicles, residents, overheard
// talk and small street events. Everything is derived from G.flags, so a loaded save shows the same city.
// Publishes G.life. Each part lives in its own module and is optional: a part that fails to start is skipped.
import * as THREE from 'three';
import { params } from '../core/util.js';
import { createGlow } from './glow.js';
import { createSignals } from './signals.js';
import { createVehicles } from './vehicles.js';
import { recordFronts } from './fronts.js';

const L = { G: null, root: null, glow: null, signals: null, vehicles: null, traffic: null, people: null, residents: null, talk: null, events: null, gallery: null, fronts: null, parts: [], offs: [] };

/** The eight power zones of the district (the tunnels have none of their own: they follow `control`). */
export const ZONES = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'];

/** Story state from flags: which chapter of the night the city is in. */
function story(G) {
  const f = G.flags, on = (z) => !!f?.get('power.' + z), done = (m) => f?.get('mission.' + m) === 'done';
  const power = ZONES.filter(on), dawn = !!f?.get('story.m5.dawn') || done('m5');
  return { power, on, done, streets: on('streets'), oldtown: on('oldtown'), any: power.length > 0, dawn, finale: dawn, missions: ['m1', 'm2', 'm3', 'm4', 'm5'].filter(done).length };
}

async function parts(G) {
  await part('traffic', './traffic.js', async (m) => { const t = m.createTraffic(G, L); await t.ready(); return t; });
  await part('residents', './residents.js', async (m) => { const r = m.createResidents(G, L); L.residents = r; await r.ready(); return r; });
  await part('talk', './talk.js', async (m) => { const t = m.createTalk(G, L); await t.ready(); return t; });
  await part('events', './events.js', async (m) => { const e = m.createEvents(G, L); await e.ready(); return e; });
}
async function part(name, path, make) {
  try { const mod = await import(path); L[name] = await make(mod); if (L[name].update || L[name].resync) L.parts.push(L[name]); }
  catch (e) { L[name] = null; console.warn(`[life] ${name} not started:`, e?.message || e); }
}

export default {
  name: 'life',
  init(G) {
    L.G = G;
    L.vehicles = createVehicles(G);
    // Parked and abandoned cars: the kit's stand-ins are simple boxes. Unless ?lifecars=0, kit.vehicle builds LIFE's cars.
    if (params.get('lifecars') !== '0' && G.kit) L.vehicles.install(G.kit);
    if (G.kit?.building) L.fronts = recordFronts(G.kit);          // where doors and windows are, noted while the world is built
    G.life = {
      vehicles: L.vehicles, get fronts() { return L.fronts; },
      /** Story state derived from flags. */
      story: () => story(G),
      get signals() { return L.signals; }, get traffic() { return L.traffic; }, get residents() { return L.residents; }, 
      /** People factory, published only once LIFE really draws G.world.civilians: sectors hide their stand-ins on sight of it. */
      get people() { return L.residents?.tookOver ? L.people : undefined; },
      /** The same factory without that promise (dev, tests). */
      get figures() { return L.people; }, get talk() { return L.talk; }, get events() { return L.events; }, get gallery() { return L.gallery; },
      /** Draw calls and triangles of everything LIFE has in the scene right now (visible objects only). */
      cost() {
        let calls = 0, tris = 0;
        L.root?.traverseVisible((m) => { if (!m.isMesh) return; const g = m.geometry, n = g.index ? g.drawRange.count === Infinity ? g.index.count : Math.min(g.index.count, g.drawRange.count) : g.attributes.position.count; if (!n) return; calls++; tris += (n / 3) * (m.isInstancedMesh ? m.count : 1); });
        return { calls, tris: Math.round(tris) };
      },
    };
  },
  async ready(G) {
    const scene = G.scene || G.gfx?.scene; if (!scene) return;
    L.root = new THREE.Group(); L.root.name = 'life'; scene.add(L.root);
    L.glow = createGlow(L.root);
    L.story = () => story(G);
    // path searches: one per tick for the whole of LIFE. undefined = ask again next tick, null = there is no way
    L.navUsed = false; L.path = (a, b, maxNodes = 6000) => { if (L.navUsed) return undefined; L.navUsed = true; return G.nav?.findPath?.(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z), { snap: 2, maxNodes }) || null; };
    let turn = performance.now(); L.breathe = () => { if (performance.now() - turn < 30) return null; return new Promise((r) => setTimeout(() => { turn = performance.now(); r(); }, 0)); };      // loading only: let the page draw
    L.signals = createSignals(G, L); L.signals.ready(); L.parts.push(L.signals);
    await part('people', './people.js', (m) => m.createPeople(G, L));
    if (G.world?.signals) await parts(G);
    if (params.has('lifegallery')) { try { L.gallery = (await import('../dev/life-gallery.js')).default(G, L); } catch (e) { console.warn('[life] gallery failed', e); } }
    const on = (ev, fn) => { G.bus.on(ev, fn); L.offs.push([ev, fn]); };
    on('flag', (e) => { if (e?.key === 'power.streets') L.signals.setPower(!!e.value); for (const p of L.parts) p.onFlag?.(e.key, e.value); });
    on('flags:restored', () => { for (const p of L.parts) p.resync?.(); });
  },
  start(G) { for (const p of L.parts) p.resync?.(); },
  reset(G) { for (const p of L.parts) p.reset?.(); },
  update(dt, G) {
    if (!L.root) return;
    const now = G.time.now; L.navUsed = false;
    L.glow.begin();
    for (const p of L.parts) p.update?.(dt, now);
    L.gallery?.update(dt, now);
    L.glow.end();
  },
};
