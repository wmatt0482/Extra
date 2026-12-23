// System `life` (stream LIFE): the people and traffic of Port Calder. Signals, vehicles, residents, overheard
// talk and small street events. Everything is derived from G.flags, so a loaded save shows the same city.
// Publishes G.life. Each part lives in its own module and is optional: a part that fails to start is skipped.
import * as THREE from 'three';
import { params } from '../core/util.js';
import { createGlow } from './glow.js';
import { createSignals } from './signals.js';
import { createVehicles } from './vehicles.js';

const L = { G: null, root: null, glow: null, signals: null, vehicles: null, traffic: null, people: null, residents: null, talk: null, events: null, gallery: null, parts: [], offs: [] };

/** Story state from flags: which chapter of the night the city is in. */
function story(G) {
  const f = G.flags, on = (k) => !!f?.get('power.' + k), done = (k) => !!f?.get('mission.' + k + '.complete') || !!f?.get('mission.' + k + '.done') || f?.get('mission.' + k) === 'complete';
  const zones = ['streets', 'oldtown', 'port', 'warehouse', 'substation', 'tower'].filter(on);
  return { power: zones, streets: on('streets'), oldtown: on('oldtown'), port: on('port'), finale: !!f?.get('story.finale') || !!f?.get('story.complete') || done('m5'), any: zones.length > 0 };
}

async function part(name, path, make) {
  try { const mod = await import(path); L[name] = make(mod); L.parts.push(L[name]); }
  catch (e) { console.warn(`[life] ${name} not started:`, e?.message || e); }
}

export default {
  name: 'life',
  init(G) {
    L.G = G;
    L.vehicles = createVehicles(G);
    // Parked and abandoned cars: the kit's stand-ins are simple boxes. Unless ?lifecars=0, kit.vehicle builds LIFE's cars.
    if (params.get('lifecars') !== '0' && G.kit) L.vehicles.install(G.kit);
    G.life = {
      vehicles: L.vehicles,
      /** Story state derived from flags. */
      story: () => story(G),
      get signals() { return L.signals; }, get traffic() { return L.traffic; }, get residents() { return L.residents; }, get people() { return L.people; }, get talk() { return L.talk; }, get events() { return L.events; }, get gallery() { return L.gallery; },
      /** Draw calls and triangles of everything LIFE has in the scene right now (visible objects only). */
      cost() {
        let calls = 0, tris = 0;
        L.root?.traverseVisible((m) => { if (!m.isMesh) return; const g = m.geometry, n = g.index ? g.drawRange.count === Infinity ? g.index.count : Math.min(g.index.count, g.drawRange.count) : g.attributes.position.count; if (!n) return; calls++; tris += (n / 3) * (m.isInstancedMesh ? m.count : 1); });
        return { calls, tris: Math.round(tris) };
      },
    };
  },
  async ready(G) {
    const scene = G.scene || G.gfx?.scene; if (!scene || !G.world) return;
    L.root = new THREE.Group(); L.root.name = 'life'; scene.add(L.root);
    L.glow = createGlow(L.root);
    L.story = () => story(G);
    L.signals = createSignals(G, L); L.signals.ready(); L.parts.push(L.signals);
    await part('people', './people.js', (m) => m.createPeople(G, L));
    await part('traffic', './traffic.js', (m) => { const t = m.createTraffic(G, L); t.ready(); return t; });
    await part('residents', './residents.js', (m) => { const r = m.createResidents(G, L); r.ready(); return r; });
    await part('talk', './talk.js', (m) => { const t = m.createTalk(G, L); t.ready(); return t; });
    await part('events', './events.js', (m) => { const e = m.createEvents(G, L); e.ready(); return e; });
    if (params.has('lifegallery')) { try { L.gallery = (await import('../dev/life-gallery.js')).default(G, L); } catch (e) { console.warn('[life] gallery failed', e); } }
    const on = (ev, fn) => { G.bus.on(ev, fn); L.offs.push([ev, fn]); };
    on('flag', (e) => { if (e?.key === 'power.streets') L.signals.setPower(!!e.value); for (const p of L.parts) p.onFlag?.(e.key, e.value); });
    on('flags:restored', () => { for (const p of L.parts) p.resync?.(); });
  },
  start(G) { for (const p of L.parts) p.resync?.(); },
  reset(G) { for (const p of L.parts) p.reset?.(); },
  update(dt, G) {
    if (!L.root) return;
    const now = G.time.now;
    L.glow.begin();
    for (const p of L.parts) p.update?.(dt, now);
    L.gallery?.update(dt, now);
    L.glow.end();
  },
};
