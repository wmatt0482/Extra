// LIFE civilians: the named people the sectors place with kit.civilian (G.world.civilians). Tess behind her counter,
// Dr. Venn behind the glass, and the four of the Pier 9 night crew, who wait in the crew room, run for it when their
// flags are set, and are found at the safehouse in Old Town afterwards. Everything follows the civ.* flags.
import * as THREE from 'three';
import { angleDelta } from '../core/util.js';

const D = Math.PI / 180;
/** Who they are. act: at their place; safe / dawn: where they are later in the story. */
const CAST = {
  'oldtown.tess': { seed: 7001, role: 'tess', act: 'counter', watch: 9.5, range: 46, voice: 'tess' },
  'control.venn': { seed: 7002, role: 'venn', act: 'glass', watch: 14, range: 60, voice: 'venn', dawn: { anchor: 'm5.venn', act: 'idle', idle: 'rest' } },
  'warehouse.hale': { seed: 7003, role: 'dock', design: { fine: true, vest: '#d8771a', hat: 'hard', hatColor: '#e7e3d6', old: true, face: 'face3', hair: '#a5a19c' }, act: 'idle', idle: 'clipboard', crew: 0, safe: { x: -52.7, z: -8.5, yaw: 118, act: 'idle', idle: 'clipboard' } },
  'warehouse.priya': { seed: 7004, role: 'dock', design: { fine: true, vest: '#c9c21f', hat: null, skin: '#7a5238', soft: true, style: 'tied', face: 'face2', hair: '#2f2825' }, act: 'sit', crew: 1, safe: { x: -45.86, z: -12.5, yaw: 90, act: 'sit', seat: true } },
  'warehouse.otto': { seed: 7005, role: 'dock', design: { fine: true, vest: '#d8771a', hat: 'hard', hatColor: '#3f6fb0', skin: '#b58863' }, act: 'sit', crew: 2, safe: { x: -45.86, z: -13.75, yaw: 90, act: 'sit', seat: true } },
  'warehouse.beck': { seed: 7006, role: 'dock', design: { fine: true, vest: '#c9c21f', hat: null, skin: '#9a6f52' }, act: 'idle', idle: 'crossed', crew: 3, safe: { x: -54.0, z: -9.93, yaw: 180, act: 'lean' } },
};
// the way out of Pier 9: crew room, yard, Bay Two, gate, up the alley into Old Town, and Okafor's door
const EXIT = { from: [-20.6, 0.15, 79.4], to: [[-22.6, 0.15, 66], [-44, 0.15, 66], [-59, 0.15, 53], [-61, 0.05, 40], [-60.4, 0.15, 33.4], [-59.5, 0.15, 13], [-55, 0.15, -6.5]], must: 5, doors: ['warehouse.a.break', 'warehouse.a.bay2', 'warehouse.gate', 'm1.court_gate'] };
const _e = new THREE.Vector3();

/** @param {object} G @param {object} L */
export function createCivilians(G, L) {
  const people = [], crew = []; let run = null, S = null, seats = null, home = false;
  for (const rec of G.world?.civilians || []) {
    const c = CAST[rec.id] || { seed: 7100 + people.length, act: rec.pose === 'sit' ? 'sit' : 'idle' };
    const q = { id: rec.id, c, rec, flag: 'civ.' + rec.id, p: null, x: rec.pos.x, y: rec.pos.y, z: rec.pos.z, yaw: rec.yaw, mode: 'place', face: 0 }; people.push(q); if (c.crew !== undefined) crew[c.crew] = q;
  }
  /** The safehouse exists only when Old Town is loaded. */
  const haven = () => !!G.world?.anchors?.safehouse;
  const visible = (q) => { const p = G.player?.pos || G.camera?.position; if (!p) return false; const dx = p.x - q.x, dz = p.z - q.z, r = q.c.range || (q.mode === 'run' ? 90 : 30); return dx * dx + dz * dz < r * r && Math.abs(p.y - q.y) < 12; };
  const spec = (q) => (q.c.role ? { seed: q.c.seed, role: q.c.role, ...(q.c.design || {}) } : { seed: q.c.seed });
  const body = (q) => { if (!q.p) { q.p = L.people.build(spec(q)); q.p.visible = false; L.root.add(q.p.group); } return q.p; };

  /** Two crates by the east wall of Okafor's, for the people who have been on their feet all night. */
  function furnish() {
    if (seats || !haven() || !G.kit?.core?.capture) return; const core = G.kit.core, F = G.kit.F;
    seats = core.capture(() => { for (const q of crew) if (q?.c.safe?.seat) core.at({ pos: [q.c.safe.x + 0.215, 0.17, q.c.safe.z], rotY: 90 }, () => { const m = core.mat({ name: 'wood_planks', color: '#7d6246' }); core.box(m, 0, 0.215, 0, 0.5, 0.43, 0.4, 0, F.ALL); for (const y of [0.1, 0.33]) core.box(core.mat({ name: 'wood_planks', color: '#a08260' }), 0, y, 0, 0.52, 0.07, 0.42, 0, F.ALL); core.box(core.mat({ name: 'fabric', color: '#5b2f33' }), 0, 0.445, 0, 0.44, 0.03, 0.36, 0, F.ALL); }); });
    seats.name = 'life:safehouse seats'; seats.visible = false; L.root.add(seats);
  }
  /** Where each of them belongs in this story state, without any walking. */
  function put(q) {
    const f = !!G.flags?.get(q.flag); q.face = 0;
    if (q.c.crew !== undefined && f) { const s = q.c.safe; if (!haven()) { q.mode = 'gone'; return; } q.mode = 'safe'; q.x = s.x; q.y = 0.15; q.z = s.z; q.yaw = s.yaw * D; const g = G.physics?.groundAt(s.x, s.z, 0.7, 0.8); if (g) q.y = g.y; return; }
    const D1 = q.c.dawn, A = D1 && S?.dawn && !f ? G.world?.anchors?.[D1.anchor] : null;                 // the morning after: out in the open
    if (A) { q.mode = 'dawn'; q.x = A.pos.x; q.y = A.pos.y; q.z = A.pos.z; q.yaw = A.yaw ?? 0; return; }
    q.mode = f ? 'gone' : 'place'; q.x = q.rec.pos.x; q.y = q.rec.pos.y; q.z = q.rec.pos.z; q.yaw = q.rec.yaw;
  }

  // ---- the run out of the warehouse ----------------------------------------------------------------------------
  function plan() {
    const pts = [new THREE.Vector3(...EXIT.from)]; let n = 0;
    for (const to of EXIT.to) { const leg = G.nav?.findPath(pts[pts.length - 1], new THREE.Vector3(...to), { snap: 3 }); if (!leg) return n >= EXIT.must ? pts : null; const from = pts[pts.length - 1]; let l = 0; for (let i = 1; i < leg.length; i++) l += leg[i].distanceTo(leg[i - 1]);
      if (run.tries > 2 && l > Math.hypot(to[0] - from.x, to[2] - from.z) * 1.8 + 5) return null;          // the long way round: a door is still moving, look again in a moment
      pts.push(...leg.slice(1)); n++; } home = true; return pts;
  }
  function startRun() { run = { wait: 2.6, tries: 14, path: null }; home = false; for (const q of crew) if (q) { q.mode = 'ready'; } for (const id of EXIT.doors) G.world?.door?.(id)?.open?.(); }
  function runStep(dt) {
    if (run.wait > 0) { if ((run.wait -= dt) > 0) return; run.path = plan(); if (!run.path) { if (--run.tries > 0) run.wait = 0.6; else { run = null; for (const q of crew) if (q) put(q); return; } } else crew.forEach((q, i) => { if (!q) return; q.mode = 'run'; q.k = 1; q.delay = i * 0.75; q.side = i % 2 ? 0.45 : -0.45; q.v = 4.5 - i * 0.12; q.x = run.path[0].x; q.y = run.path[0].y; q.z = run.path[0].z; q.off = 0; }); return; }
    let left = 0;
    for (const q of crew) {
      if (!q || q.mode !== 'run') continue; left++; if ((q.delay -= dt) > 0) continue;
      const w = run.path[q.k], dx = w.x - q.x, dz = w.z - q.z, d = Math.hypot(dx, dz), m = Math.min(d, q.v * dt); if (d > 1e-4) { q.x += (dx / d) * m; q.z += (dz / d) * m; q.y += (w.y - q.y) * Math.min(1, m / d); q.yaw += angleDelta(q.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 9); }
      q.off += (q.side - q.off) * Math.min(1, dt * 2); q.step = m; if (d < 0.35 && ++q.k >= run.path.length) { put(q); q.walked = home; left--; }
    }
    if (!left) run = null;
  }

  const api = {
    people, get running() { return !!run; }, get run() { return run; },
    /** Every civilian of the district is drawn here (sectors may hide their stand-ins). */
    complete: true,
    async prebuild() { for (const q of people) { L.people.prebuild(spec(q)); await L.breathe(); } },
    resync(s) { S = s || S || L.story(); run = null; furnish(); for (const q of people) { put(q); } if (seats) seats.visible = crew.some((q) => q?.mode === 'safe'); },
    onFlag(key, s) {
      S = s || S; const q = people.find((o) => o.flag === key); if (!q) { if (key.startsWith('story.')) for (const o of people) if (o.c.crew === undefined) put(o); return; }
      if (q.c.crew === undefined) { put(q); return; }
      if (!G.flags.get(key)) { run = null; for (const o of crew) if (o) put(o); return; }          // a reboot puts them back
      const play = G.missions?.active && G.state?.mode === 'play' && !G.checkpoints?.rebooting; if (run) return; if (play && !crew.every((o) => !o || o.mode === 'safe' || o.mode === 'gone')) startRun(); else put(q);
    },
    /** Dev and tests: the run, whatever the mission state. */
    startRun,
    update(dt, now, s) {
      S = s || S; if (run) runStep(dt); const line = G.radio?.current, P = G.player, talking = line ? String(line.who?.id || line.who?.name || line.who || line.speaker || '').toLowerCase() : '';
      for (const q of people) {
        const mode = q.mode, on = mode !== 'gone' && !(mode === 'run' && q.delay > 0) && visible(q); if (!on) { if (q.p?.visible) q.p.visible = false; continue; }
        const p = body(q), c = q.c, safe = mode === 'safe', spot = safe ? c.safe : mode === 'dawn' ? c.dawn : c, act = mode === 'run' || mode === 'ready' ? 'idle' : spot.act; if (!p.visible) p.visible = true; let yaw = q.yaw, ox = 0, oz = 0;
        const px = P?.pos ? P.pos.x - q.x : 99, pz = P?.pos ? P.pos.z - q.z : 99, d = Math.hypot(px, pz), a = Math.atan2(-px, -pz), rel = angleDelta(q.yaw, a), watch = d < (c.watch || 6.5) && Math.abs(rel) < 1.9;
        if (mode === 'run') { ox = Math.cos(q.yaw) * q.off; oz = -Math.sin(q.yaw) * q.off; if (q.step) { p.walkBy(q.step, q.v); q.step = 0; } }
        else { const turn = watch && act !== 'sit' && act !== 'lean' ? Math.max(-0.6, Math.min(0.6, rel)) * (act === 'counter' ? 0.4 : 0.8) : 0; q.face += (turn - q.face) * Math.min(1, dt * 3); yaw += q.face; }
        const speaking = !!c.voice && talking.includes(c.voice) && d < 14; p.setAnim(act === 'idle' && speaking ? 'talk' : act, { idle: spot.idle || 'rest', speaking });
        p.lookAt = watch && mode !== 'run' && P ? (P.eye ? _e.copy(P.eye) : _e.copy(P.pos).setY(P.pos.y + 1.6)) : null; p.place(q.x + ox, q.y, q.z + oz, yaw); p.update(dt, now); if (d < 30) L.glow.shade(q.x + ox, q.y + 0.022, q.z + oz, 0.36, 0.34, 0, 0.5);
      }
      if (seats) { const on = crew.some((q) => q?.mode === 'safe'); if (seats.visible !== on) seats.visible = on; }
    },
    dispose() { for (const q of people) q.p?.dispose(); if (seats) { seats.traverse((m) => m.isMesh && m.geometry.dispose()); seats.removeFromParent(); } },
  };
  return api;
}
