// G.pickups: physical pickups that rest on the ground with a readable glow and are collected by walking over them.
// Kinds: cell (ammunition), medkit, credits, salvage (credits dropped by machines), core (charge core), weapon, item.
// Rendering is fully instanced (one draw call per kind in use, plus one for the ground glows and one for the beacons).
// Robots drop salvage through 'enemy:destroyed'; the drop table leans towards what the player is short of.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/util.js';
import { playerPos, resolvePos, arr3, weaponIcon, itemIcon } from './lib.js';

/** Per-kind look and behaviour. `hover` kinds float and spin; the rest lie on the ground. `beacon` adds a light shaft. */
export const PICKUP_KINDS = {
  cell: { label: 'Energy cells', color: 0x5fd4ff, magnet: true, cap: 32, amount: 20 },
  medkit: { label: 'Medkit', color: 0x5be38a, magnet: false, cap: 16, amount: 1, beacon: true },
  credits: { label: 'Credits', color: 0xffb224, magnet: true, cap: 32, amount: 10 },
  salvage: { label: 'Salvage', color: 0xff9a3c, magnet: true, cap: 48, amount: 8 },
  core: { label: 'Charge core', color: 0xbfe9ff, magnet: false, cap: 12, amount: 1, hover: true, beacon: true },
  weapon: { label: 'Weapon', color: 0xffd27a, magnet: false, cap: 8, amount: 1, beacon: true },
  item: { label: 'Item', color: 0xffe9a8, magnet: false, cap: 16, amount: 1, hover: true, beacon: true },
};
/** What machines leave behind: credits range, and the chance of cells, a medkit, a core. */
export const DROPS = {
  drone: { credits: [4, 9], cell: 0.25, medkit: 0.04 },
  hound: { credits: [8, 14], cell: 0.3, medkit: 0.08 },
  trooper: { credits: [12, 20], cell: 0.5, medkit: 0.1 },
  turret: { credits: [10, 18], cell: 0.45, medkit: 0.05 },
  aegis: { credits: [40, 60], cell: 1, medkit: 0.5, core: 1 },
};
const MAX_LIVE = 96, MAX_DROPS = 40, COLLECT_R = 0.95, VIEW_R = 70;
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color(), _dir = new THREE.Vector3();

// ---- procedural models: vertex colour is the albedo, the `glow` attribute scales self-illumination ---------------
export function tint(geo, hex, glow = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, c = new THREE.Color(hex);
  const col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d, x, y, z, hex, glow) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, glow);
/** Vertex-coloured metal whose `glow` attribute lights itself. */
export function glowMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow;');
  };
  mat.customProgramCacheKey = () => 'zh-pickup';
  return mat;
}
function buildGeometry(kind) {
  const DARK = 0x23282e, STEEL = 0x6b737c, parts = [];
  if (kind === 'cell') {
    for (const x of [-0.075, 0.075]) { parts.push(box(0.12, 0.2, 0.12, x, 0.1, 0, DARK), box(0.126, 0.05, 0.126, x, 0.12, 0, 0x5fd4ff, 2.6), box(0.06, 0.02, 0.06, x, 0.21, 0, STEEL)); }
  } else if (kind === 'medkit') {
    parts.push(box(0.34, 0.2, 0.22, 0, 0.1, 0, 0xd9dee3), box(0.345, 0.03, 0.225, 0, 0.165, 0, DARK), box(0.12, 0.04, 0.03, 0, 0.225, 0, STEEL));
    parts.push(box(0.14, 0.045, 0.01, 0, 0.08, 0.112, 0x5be38a, 2.4), box(0.045, 0.14, 0.01, 0, 0.08, 0.112, 0x5be38a, 2.4));
    parts.push(box(0.14, 0.045, 0.01, 0, 0.08, -0.112, 0x5be38a, 2.4), box(0.045, 0.14, 0.01, 0, 0.08, -0.112, 0x5be38a, 2.4));
  } else if (kind === 'credits') {
    for (let i = 0; i < 3; i++) parts.push(tint(new THREE.CylinderGeometry(0.085, 0.085, 0.022, 6).translate(i * 0.05 - 0.05, 0.012 + i * 0.024, (i % 2) * 0.04), 0xffb224, 1.5));
  } else if (kind === 'salvage') {
    parts.push(tint(new THREE.TorusGeometry(0.085, 0.032, 5, 8).rotateX(Math.PI / 2).translate(0, 0.035, 0), STEEL));
    parts.push(tint(new THREE.IcosahedronGeometry(0.045, 0).translate(0, 0.05, 0), 0xff9a3c, 2.6));
    parts.push(box(0.16, 0.025, 0.04, 0.07, 0.02, 0.06, DARK));
  } else if (kind === 'core') {
    parts.push(tint(new THREE.IcosahedronGeometry(0.095, 1), 0xbfe9ff, 3));
    parts.push(tint(new THREE.TorusGeometry(0.15, 0.014, 5, 20).rotateX(1.1), STEEL), tint(new THREE.TorusGeometry(0.15, 0.014, 5, 20).rotateX(-0.9).rotateY(1.2), STEEL));
  } else if (kind === 'weapon') {
    parts.push(box(0.72, 0.14, 0.3, 0, 0.07, 0, DARK), box(0.725, 0.02, 0.305, 0, 0.1, 0, 0xffd27a, 2.2), box(0.2, 0.03, 0.04, 0, 0.155, 0, STEEL));
    parts.push(box(0.05, 0.06, 0.31, -0.28, 0.07, 0, STEEL), box(0.05, 0.06, 0.31, 0.28, 0.07, 0, STEEL));
  } else {
    parts.push(box(0.17, 0.11, 0.012, 0, 0, 0, 0xe8edf2), box(0.172, 0.022, 0.014, 0, 0.025, 0, 0xffe9a8, 2.6), box(0.05, 0.03, 0.014, -0.045, -0.025, 0, DARK));
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}
function glowTexture(vertical) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  let g;
  if (vertical) { g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.35, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.3, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  if (vertical) { const h = x.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = h; x.fillRect(0, 0, 64, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createPickups(G, deps) {
  const live = [];                     // every pickup in the world right now
  const worldDefs = new Map();         // id -> spec of persistent pickups (placed by the kit); collected state is flag pickup.<id>
  let rnd = mulberry32(90210), serial = 1, vis = null, time = 0, fullToast = 0;

  function ensureVisuals() {
    if (vis || !G.scene) return vis;
    const root = new THREE.Group(); root.name = 'pickups'; G.scene.add(root);
    const mat = glowMaterial();
    const bodies = {};
    for (const kind of Object.keys(PICKUP_KINDS)) {
      const im = new THREE.InstancedMesh(buildGeometry(kind), mat, PICKUP_KINDS[kind].cap);
      im.count = 0; im.frustumCulled = false; im.visible = false; im.name = 'pickup.' + kind; im.castShadow = true;
      root.add(im); bodies[kind] = im;
    }
    const discTex = glowTexture(false), beamTex = glowTexture(true);
    const add = (geo, tex) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), MAX_LIVE);
      im.count = 0; im.frustumCulled = false; im.visible = false; im.renderOrder = 5; root.add(im);
      im.setColorAt(0, _c.set(0xffffff));
      return im;
    };
    const disc = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), discTex);
    const beamGeo = mergeGeometries([new THREE.PlaneGeometry(0.42, 1.5).translate(0, 0.75, 0), new THREE.PlaneGeometry(0.42, 1.5).translate(0, 0.75, 0).rotateY(Math.PI / 2)], false);
    const beam = add(beamGeo, beamTex);
    vis = { root, mat, bodies, disc, beam, discTex, beamTex };
    return vis;
  }

  function ownedWeapons() {
    const o = G.weapons?.owned;
    if (!o) return [];
    if (Array.isArray(o)) return o.map((w) => (typeof w === 'string' ? w : w?.id)).filter(Boolean);
    if (o instanceof Set) return Array.from(o);
    if (o instanceof Map) return Array.from(o.keys());
    return Object.keys(o).filter((k) => o[k]);
  }
  const magOf = (id) => G.weapons?.defs?.[id]?.magSize || G.weapons?.defs?.[id]?.mag || 12;

  /** True when collecting would do something (full medkit pouch and full health, or full cores, leave it on the ground). */
  function wanted(p) {
    if (p.kind === 'medkit') return deps.inventory.space('medkit') > 0 || (G.player ? G.player.health < G.player.maxHealth : true);
    if (p.kind === 'core') return G.charge.cores < G.charge.max;
    if (p.kind === 'item') return deps.inventory.space(p.item) > 0;
    return true;
  }
  function collect(p) {
    const k = p.kind, K = PICKUP_KINDS[k];
    let label = p.label || K.label, amount = p.amount;
    if (k === 'cell') {
      const ids = p.weapon ? [p.weapon] : ownedWeapons();
      for (const id of ids) G.weapons?.addAmmo?.(id, p.weapon ? amount : Math.max(1, Math.round((amount * magOf(id)) / 30)));
    } else if (k === 'medkit') {
      const fit = deps.inventory.add('medkit', amount);
      if (fit < amount) G.player?.heal?.(deps.inventory.def('medkit').heal * (amount - fit));
    } else if (k === 'credits' || k === 'salvage') {
      if (k === 'salvage') amount = Math.round(amount * (1 + 0.25 * deps.inventory.upgradeLevel('scanner')));
      deps.economy.add(amount, k === 'salvage' ? 'salvage' : 'pickup');
      label = `+${amount} credits`;
    } else if (k === 'core') G.charge.add(amount);
    else if (k === 'weapon') {
      const name = G.weapons?.defs?.[p.weapon]?.name || p.label || p.weapon;
      if (G.weapons?.has?.(p.weapon)) { G.weapons.addAmmo?.(p.weapon, magOf(p.weapon)); label = `${name} cells`; }
      else { G.weapons?.give?.(p.weapon); label = name; G.bus.emit('ui:toast', { text: `${name} acquired`, kind: 'good', icon: weaponIcon(p.weapon) }); }
    } else if (k === 'item') {
      deps.inventory.add(p.item, amount, p.def || null);
      label = p.label || deps.inventory.def(p.item).name;
      G.bus.emit('ui:toast', { text: `Picked up: ${label}`, kind: 'good', icon: itemIcon(deps.inventory.def(p.item)) });
    }
    if (p.flag) G.flags.set(p.flag, true);
    G.bus.emit('pickup', { kind: k, amount, pos: _p.copy(p.pos), id: p.id, item: p.item || null, weapon: p.weapon || null, label, tag: p.tag });
    remove(p);
  }
  function remove(p) { const i = live.indexOf(p); if (i >= 0) live.splice(i, 1); p.gone = true; }

  const api = {
    kinds: PICKUP_KINDS,
    drops: DROPS,
    /** Every live pickup (read-only use). */
    get list() { return live; },
    /** Set false to stop machines dropping salvage (scripted sequences). */
    dropsEnabled: true,
    /**
     * Put a pickup in the world.
     * @param {object} o
     * @param {'cell'|'medkit'|'credits'|'salvage'|'core'|'weapon'|'item'} o.kind
     * @param {THREE.Vector3|number[]|string} o.pos position, `[x, y, z]` or an anchor name; it settles on the ground below
     * @param {number} [o.amount] rounds (cell: PULSE-equivalent rounds shared across owned weapons), credits, or a count
     * @param {string} [o.weapon] weapon id for kind 'weapon', or to make cells weapon-specific
     * @param {string} [o.item] inventory item id for kind 'item' (`def` defines it: { name, desc, kind, max })
     * @param {string} [o.id] stable id: a collected pickup sets flag `pickup.<id>` and does not come back
     * @param {string} [o.label] HUD name override
     * @param {boolean} [o.pop] toss it out with a small arc (machine drops)
     * @param {string} [o.tag] 'world' | 'mission' | 'drop' (bookkeeping; missions and the kit set it)
     * @returns {object|null} the live pickup, or null (unknown kind, already collected, bad position)
     */
    spawn(o = {}) {
      const K = PICKUP_KINDS[o.kind];
      if (!K) { console.warn(`[pickups] unknown kind "${o.kind}"`); return null; }
      if (!G.session?.active && !o.tag) return api.define(o);          // placed while the world is being built: remember it
      const flag = o.id ? 'pickup.' + o.id : null;
      if (flag && G.flags.get(flag)) return null;
      const pos = resolvePos(G, o.pos ?? o.at, new THREE.Vector3());
      if (!pos) return null;
      if (o.id) { const old = live.find((x) => x.id === o.id); if (old) remove(old); }
      const p = { n: serial++, id: o.id || null, kind: o.kind, amount: o.amount ?? K.amount, weapon: o.weapon || null, item: o.item || (o.kind === 'item' ? 'item' : null),
        def: o.def || null, label: o.label || null, flag, tag: o.tag || 'drop', pos, rest: pos.y, vel: null, age: 0, yaw: rnd() * 6.283, pull: 0, gone: false, spec: null };
      const g = G.physics?.ready ? G.physics.groundAt(pos.x, pos.z, pos.y + 0.6, 30) : null;
      p.rest = g ? g.y : pos.y;
      if (o.pop) {
        const a = rnd() * 6.283, r = 0.6 + rnd() * 0.9;
        _dir.set(Math.cos(a), 0, Math.sin(a)); _v.copy(pos); _v.y += 0.3;
        const hit = G.physics?.ready ? G.physics.raycast(_v, _dir, r + 0.3, { staticOnly: true }) : null;
        const reach = hit ? Math.max(0, hit.distance - 0.3) : r;
        p.vel = new THREE.Vector3(_dir.x * reach * 1.6, 3.2 + rnd() * 1.2, _dir.z * reach * 1.6);
        if (pos.y < p.rest + 0.2) pos.y = p.rest + 0.2;
      } else if (pos.y - p.rest > 0.02 && pos.y - p.rest < 3) pos.y = p.rest; else if (!g) p.rest = pos.y;
      if (p.tag === 'drop') { let drops = 0, oldest = null; for (const x of live) if (x.tag === 'drop') { drops++; if (!oldest) oldest = x; } if (drops >= MAX_DROPS && oldest) remove(oldest); }
      if (live.length >= MAX_LIVE) { const victim = live.find((x) => x.tag === 'drop') || live[0]; remove(victim); }
      p.spec = { id: p.id, kind: p.kind, pos: arr3(pos), amount: p.amount, weapon: p.weapon, item: o.item || null, def: p.def, label: p.label };
      live.push(p);
      ensureVisuals();
      return p;
    },
    /** Register a persistent world pickup (needs a stable place: its id defaults to kind and position). Respawns each session until collected. */
    define(o = {}) {
      const pos = resolvePos(G, o.pos ?? o.at, new THREE.Vector3());
      if (!pos || !PICKUP_KINDS[o.kind]) return null;
      const id = o.id || `${o.kind}@${Math.round(pos.x * 2) / 2},${Math.round(pos.y * 2) / 2},${Math.round(pos.z * 2) / 2}`;
      worldDefs.set(id, { ...o, id, pos: arr3(pos), tag: 'world' });
      if (G.session?.active) api.spawn(worldDefs.get(id));
      return worldDefs.get(id);
    },
    /** Remove live pickups (all, or one tag). Does not touch their flags. */
    clear(tag = null) { for (let i = live.length - 1; i >= 0; i--) if (!tag || live[i].tag === tag) { live[i].gone = true; live.splice(i, 1); } },
    /** Move live pickups from one tag to another (mission leftovers become ordinary drops). */
    retag(from, to) { for (const p of live) if (p.tag === from) { p.tag = to; p.flag = null; } },
    /** Specs of the live pickups with `tag`, for saves. */
    capture(tag = 'mission') { return live.filter((p) => p.tag === tag).map((p) => ({ ...p.spec, pos: arr3(p.vel ? _p.set(p.pos.x, p.rest, p.pos.z) : p.pos) })); },
    /** Respawn captured specs. */
    restore(list, tag = 'mission') { api.clear(tag); for (const s of list || []) api.spawn({ ...s, tag }); },
    /** Rebuild the persistent world pickups from the flag table (session start, after a restore). */
    syncWorld() { api.clear('world'); for (const d of worldDefs.values()) api.spawn(d); },
    /** Roll the drop table for a destroyed machine. */
    dropFor(type, pos) {
      const T = DROPS[type] || DROPS.drone;
      const [lo, hi] = T.credits;
      api.spawn({ kind: 'salvage', pos, amount: Math.round(lo + rnd() * (hi - lo)), pop: true, tag: 'drop' });
      const pl = G.player, w = G.weapons?.current;
      const hurt = pl ? pl.health / (pl.maxHealth || 100) < 0.4 : false;
      const dry = !!w && Number.isFinite(w.reserve) && w.reserve < (w.magSize || 12);
      const anyDry = dry || (ownedWeapons().length > 1 && rnd() < 0.15);
      if (rnd() < (anyDry ? Math.max(T.cell, 0.8) : T.cell)) api.spawn({ kind: 'cell', pos, pop: true, tag: 'drop' });
      const kits = deps.inventory.count('medkit');
      if (rnd() < (hurt && kits === 0 ? Math.max(T.medkit * 3, 0.3) : kits >= deps.inventory.max('medkit') ? 0 : T.medkit)) api.spawn({ kind: 'medkit', pos, pop: true, tag: 'drop' });
      if (T.core && rnd() < T.core) api.spawn({ kind: 'core', pos, pop: true, tag: 'drop' });
    },
    /** Seed the drop dice (tests, session start). */
    seed(n) { rnd = mulberry32(n >>> 0); },
    /** True when collecting `p` would do something for the player. */
    wanted,
    /** Collect `p` for the player from wherever it is (the Porter's delivery). */
    take: (p) => { if (live.includes(p)) collect(p); },
    update(dt) {
      time += dt; if (fullToast > 0) fullToast -= dt;
      if (!live.length) { if (vis) hideAll(); return; }
      const pp = playerPos(G, _p), alive = G.player?.alive !== false;
      const reach = 2.3 + 1.1 * deps.inventory.upgradeLevel('magnet');
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.age += dt; if (p.carried) continue;                    // hanging under the Porter
        if (p.vel) {                                             // tossed: fall to the ground, one soft bounce
          p.pos.addScaledVector(p.vel, dt); p.vel.y -= 15 * dt;
          if (p.pos.y <= p.rest) { p.pos.y = p.rest; if (p.vel.y < -2.5) { p.vel.y *= -0.3; p.vel.x *= 0.4; p.vel.z *= 0.4; } else p.vel = null; }
          continue;
        }
        if (!alive || p.age < 0.4) continue;
        const dx = pp.x - p.pos.x, dz = pp.z - p.pos.z, dy = pp.y + 0.9 - p.pos.y, d2 = dx * dx + dz * dz;
        if (d2 > reach * reach || Math.abs(dy) > 2.2) { p.pull = 0; continue; }
        if (!wanted(p)) { if (d2 < COLLECT_R * COLLECT_R && fullToast <= 0) { fullToast = 4; G.bus.emit('ui:toast', { text: p.kind === 'core' ? 'Charge cores are full' : p.kind === 'medkit' ? 'Medkit pouch is full' : 'You cannot carry more of those', kind: 'info' }); } continue; }
        if (d2 < COLLECT_R * COLLECT_R) { collect(p); continue; }
        if (PICKUP_KINDS[p.kind].magnet) {                       // fly to the player
          p.pull = Math.min(14, p.pull + 30 * dt);
          const d = Math.sqrt(d2 + dy * dy) || 1, step = Math.min(d, p.pull * dt);
          p.pos.x += (dx / d) * step; p.pos.y += (dy / d) * step; p.pos.z += (dz / d) * step;
        }
      }
      draw();
    },
    /** Remove everything live (session end). Definitions of world pickups stay. */
    reset() { api.clear(); if (vis) hideAll(); },
    dispose() { if (!vis) return; G.scene?.remove(vis.root); for (const k of Object.keys(vis.bodies)) vis.bodies[k].geometry.dispose(); vis.mat.dispose(); vis.disc.geometry.dispose(); vis.disc.material.dispose(); vis.beam.geometry.dispose(); vis.beam.material.dispose(); vis.discTex.dispose(); vis.beamTex.dispose(); vis = null; },
  };

  function hideAll() { for (const k of Object.keys(vis.bodies)) { vis.bodies[k].count = 0; vis.bodies[k].visible = false; } vis.disc.count = 0; vis.disc.visible = false; vis.beam.count = 0; vis.beam.visible = false; }
  function draw() {
    if (!ensureVisuals()) return;
    const cam = G.camera?.position;
    const counts = draw.counts || (draw.counts = {});
    for (const k of Object.keys(PICKUP_KINDS)) counts[k] = 0;
    let nd = 0, nb = 0;
    for (let i = 0; i < live.length; i++) {
      const p = live[i], K = PICKUP_KINDS[p.kind];
      if (cam && p.pos.distanceToSquared(cam) > VIEW_R * VIEW_R) continue;
      const body = vis.bodies[p.kind], n = counts[p.kind];
      if (n >= K.cap) continue;
      const grounded = !p.vel && p.pull === 0 && !p.carried;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + p.n * 1.7);
      if (K.hover && !p.carried) { _p.set(p.pos.x, p.pos.y + 0.55 + (grounded ? Math.sin(time * 2 + p.n) * 0.05 : 0), p.pos.z); _q.setFromEuler(_e.set(0, p.yaw + time * 1.6, 0)); }
      else { _p.copy(p.pos); if (p.vel) _q.setFromEuler(_e.set(p.age * 7, p.yaw, p.age * 5)); else _q.setFromEuler(_e.set(0, p.yaw, 0)); }
      const sc = Math.min(1, p.age * 5) * (p.kind === 'item' ? 1.5 : 1);
      body.setMatrixAt(n, _m.compose(_p, _q, _s.set(sc, sc, sc)));
      counts[p.kind] = n + 1;
      // ground glow at the resting height, and a beacon for the important kinds
      if (p.carried) continue;
      const r = (K.beacon ? 1.5 : 1.05) * (0.9 + pulse * 0.2);
      _p.set(p.pos.x, p.rest + 0.03, p.pos.z); _q.identity();
      vis.disc.setMatrixAt(nd, _m.compose(_p, _q, _s.set(r, 1, r))); vis.disc.setColorAt(nd, _c.set(K.color)); nd++;
      if (K.beacon && grounded) { vis.beam.setMatrixAt(nb, _m.compose(_p, _q, _s.set(1, 0.85 + pulse * 0.25, 1))); vis.beam.setColorAt(nb, _c.set(K.color)); nb++; }
    }
    for (const k of Object.keys(PICKUP_KINDS)) { const b = vis.bodies[k]; b.count = counts[k]; b.visible = counts[k] > 0; if (counts[k]) b.instanceMatrix.needsUpdate = true; }
    vis.disc.count = nd; vis.disc.visible = nd > 0; vis.beam.count = nb; vis.beam.visible = nb > 0;
    if (nd) { vis.disc.instanceMatrix.needsUpdate = true; vis.disc.instanceColor.needsUpdate = true; }
    if (nb) { vis.beam.instanceMatrix.needsUpdate = true; vis.beam.instanceColor.needsUpdate = true; }
  }

  G.bus.on('enemy:destroyed', (e) => {
    if (!api.dropsEnabled || !G.session?.active || !e?.pos || e.enemy?.friendly) return;
    api.dropFor(e.type || e.enemy?.type, e.pos);
  });
  G.bus.on('flags:restored', () => { if (G.session?.active) api.syncWorld(); });
  return api;
}
