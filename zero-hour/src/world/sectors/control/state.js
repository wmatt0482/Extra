// Helix Control at runtime. Everything the building shows is derived from the flag table, so saves, checkpoints and
// replays need no code of their own:
//   story.helix_open         the three shutters lift (service gate, front doors, dock 1)
//   terminal.m5.cooling / .routing / .access   the lamps by the core door
//   story.m5.guardian        '1'..'3' while the guardian is awake, 'down' once it has knelt
//   story.m5.unsealed        the master console answers
//   power.control            the table is right: the red goes out, warm light comes up, every display calms down
import * as THREE from 'three';
import { ZA, LEVELS, B, F1, CX, CZ, RED, AMBER, CYAN, WARM, GREEN, screens } from './shared.js';
import { doorLamps } from './block.js';
import { hall } from './hall.js';

const CALM = { cyan: CYAN, amber: AMBER, green: GREEN, white: WARM };
const DOORS = ['control.gate', 'control.shutter', 'control.dock'], SUBS = ['m5.cooling', 'm5.routing', 'm5.access'];
const KEYS = /^(story\.|terminal\.m5\.|power\.control$|mission\.m5)/;

export function buildState(kit, G, { reactor, wall, monitors }) {
  const c = kit.core, st = { calm: null, solved: '', guardian: undefined, open: null };
  let dirty = true, snap = true, pulse = 0;

  // locks with a reason: the keypad wants its three values, the master console waits for the guardian
  const lockOf = (id, why) => { const d = kit.reg.interact.find((x) => x.id === id); if (d) d.locked = why; else console.warn('[control] no interactable', id); };
  lockOf('terminal:m5.coredoor', () => (SUBS.every((s) => G.flags.get('terminal.' + s)) ? '' : 'Needs cooling, routing and access'));
  lockOf('terminal:m5.decimal', () => (G.flags.get('story.m5.unsealed') ? '' : 'Sealed by the core guardian'));

  // lights by level: on where the camera is, or can look in from
  const near = { upper: null, ground: null, basement: null, hall: null };
  function gate(force, flicker = false) {
    const p = G.camera.position, inHall = Math.hypot(p.x - CX, p.z - CZ) < 17.6;
    const up = p.y > F1 - 0.4 && !inHall, onStairs = p.x > 56 && p.z < -99, door = !!G.flags.get('door.m5.coredoor.open');
    const now = {
      upper: up || (onStairs && !inHall && p.y > 0) || (p.x < 41.8 && p.y > 0),                 // from the plaza the operations floor shows through its long window
      ground: !inHall && p.y > -1.6 && (!up || onStairs),
      basement: !inHall && (p.y < -0.6 || (p.y < 3 && p.x > 60 && p.x < 68 && p.z > -82 && p.z < -60)),
      hall: inHall || (p.x > 56 && p.x < 72 && p.z > -106 && p.z < -74 && (up || (door && p.y > -1))),
    };
    for (const k in now) if (force || now[k] !== near[k]) { near[k] = now[k]; kit.fx.setZone(LEVELS[k][0], now[k] && !st.calm, false); kit.fx.setZone(LEVELS[k][1], now[k] && !!st.calm, flicker && now[k]); }
  }

  // Down in the pit and in the basement nothing above ground can be seen beyond this block, but the renderer would still
  // draw the streets behind the walls. Hide what stands wholly above ground outside the block while the camera is there.
  let far = null, hidden = false; const box = new THREE.Box3();
  function occlude() {
    const p = G.camera.position, inHall = Math.hypot(p.x - CX, p.z - CZ) < 17.2, stairs = p.x > 60 && p.x < 68 && p.z > -84 && p.z < -60;
    const want = p.y < -1.2 && p.y > B - 1 && (inHall || (p.x > 9.5 && p.x < 67.5 && p.z > -117 && p.z < -61 && !stairs));
    if (want === hidden) return;
    if (!far) {
      far = [];
      c.root.traverse((o) => {
        if (!o.isMesh || !o.frustumCulled || o.userData.detail || !o.geometry) return;
        for (let q = o.parent; q; q = q.parent) if (q === c.dynamic) return;
        if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); box.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
        box.applyMatrix4(o.matrixWorld);
        if (box.min.y > -0.4 && (box.max.x < 42 || box.min.x > 112 || box.max.z < -128 || box.min.z > -49)) far.push(o);
      });
    }
    hidden = want; for (const o of far) o.visible = !want;
  }

  function refresh() {
    const f = G.flags, calm = !!f.get('power.control'), open = !!f.get('story.helix_open'), guardian = f.get('story.m5.guardian') || '';
    if (open !== st.open || snap) { st.open = open; if (open) for (const id of DOORS) { const d = G.world?.door(id); if (d && !d.isOpen) d.open(); } }
    if (calm !== st.calm || snap) {
      st.calm = calm; kit.fx.setZone(ZA, !calm, false); gate(true, !snap);
      for (const s of screens) c.setIndicator(s.i, calm ? CALM[s.kind] || CYAN : RED, calm ? s.k : s.k * 0.8);
      wall?.set(calm ? 'calm' : 'alarm'); monitors?.set(calm);
    }
    const solved = SUBS.map((s) => (f.get('terminal.' + s) ? 1 : 0)).join('');
    if (solved !== st.solved || snap) { st.solved = solved; doorLamps.forEach((i, k) => c.setIndicator(i, solved[k] === '1' ? GREEN : RED, solved[k] === '1' ? 2.0 : 1.4)); }
    const key = calm ? 'calm' : guardian;
    if (key !== st.guardian || snap) {
      const was = st.guardian; st.guardian = key;
      reactor.set(calm ? 'calm' : guardian === 'down' ? 'down' : guardian ? 'fight' : 'alarm', snap); if (!snap && was !== undefined) reactor.burst(1);
      hall.board?.set(calm ? 'calm' : guardian === 'down' ? 'down' : 'sealed');
    }
    snap = false;
  }
  G.bus.on('flag', (e) => { if (typeof e?.key === 'string' && KEYS.test(e.key)) dirty = true; });
  G.bus.on('flags:restored', () => { dirty = snap = true; });
  G.bus.on('session:start', () => { dirty = snap = true; });

  // the pylon coils: a slow red idle, amber while they feed the guardian (stage 2), dark when tripped, warm in the end
  const tripped = [false, false, false];
  G.bus.on('boss:pylon', (e) => { const i = e?.index ?? e?.pylon; if (tripped[i] !== undefined) tripped[i] = (e.state ?? 'tripped') === 'tripped'; });
  G.bus.on('boss:stage', () => tripped.fill(false));
  kit.onUpdate((dt) => {
    if (dirty) { dirty = false; refresh(); }
    gate(false); occlude();
    reactor.update(dt); pulse += dt;
    const feeding = G.flags.get('story.m5.guardian') === '2';
    for (let p = 0; p < hall.pylons.length; p++) {
      const P = hall.pylons[p], off = tripped[p];
      for (let k = 0; k < P.ind.length; k++) {
        const wave = 0.5 + 0.5 * Math.sin(pulse * (feeding ? 7 : 1.7) - k * 1.1 + p * 2);
        const hex = st.calm ? WARM : feeding && !off ? AMBER : RED, lv = st.calm ? 0.9 : off && feeding ? 0.04 : feeding ? 0.9 + 1.5 * wave : 0.25 + 0.55 * wave;
        c.setIndicator(P.ind[k], hex, lv);
      }
    }
  });
  return { refresh: () => { dirty = true; } };
}
