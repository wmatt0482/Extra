// LIFE traffic signals. Takes G.world.signals over from the district's stand-in cycle (signals.auto = false):
// dark while power.streets is off, a short flashing-red start-up when the grid comes back, then a proper
// two-stage cycle per junction with pedestrian WALK / flashing / steady phases and a green-wave offset.
// Lamp glows go through the LIFE glow batch (kit glow shader, beam-shaped so a head seen from behind stays dark).
import * as THREE from 'three';

const GREEN = 12, AMBER = 3, CLEAR = 1.5, WALK = 7, STAGE = GREEN + AMBER + CLEAR, CYCLE = STAGE * 2, BOOT = 4.5, OFFSET = 9;
const RGB = { red: [1.0, 0.1, 0.05], amber: [1.0, 0.55, 0.06], green: [0.1, 1.0, 0.5], walk: [0.85, 0.95, 1.0], stop: [1.0, 0.12, 0.05] };
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

/**
 * @param {object} G game context
 * @param {object} L shared LIFE context ({ glow })
 */
export function createSignals(G, L) {
  const junctions = [];
  let powered = false, tOn = -1e9, lastKey = '';

  /** World position and facing of an indicator lamp. */
  function lampOf(i) {
    const r = G.kit?.reg?.indicators?.[i]; if (!r) return null;
    const e = r.m.elements, n = _v.set(-e[8], -e[9], -e[10]).normalize();
    return { x: e[12] + n.x * 0.03, y: e[13], z: e[14] + n.z * 0.03, nx: n.x, ny: n.y, nz: n.z };
  }

  function collect() {
    junctions.length = 0;
    const list = G.world?.signals; if (!list?.length) return;
    list.auto = false;                                   // the district stops driving them
    for (const s of list) {
      let j = junctions.find((q) => Math.hypot(q.x - s.pos.x, q.z - s.pos.z) < 24);
      if (!j) { const m = /^sig\.([^.]+)\./.exec(s.id || ''); junctions.push((j = { key: m ? m[1] : 'j' + junctions.length, x: s.pos.x, z: s.pos.z, sigs: [], n: 0, offset: junctions.length * OFFSET, a: 'off', b: 'off', walkA: 'off', walkB: 'off', shown: '' })); }
      j.n++; j.x += (s.pos.x - j.x) / j.n; j.z += (s.pos.z - j.z) / j.n;
      const rec = { sig: s, group: s.group === 'b' ? 'b' : 'a', heads: [], peds: [] };
      for (const h of s.heads || []) rec.heads.push({ red: lampOf(h.red), amber: lampOf(h.amber), green: lampOf(h.green) });
      for (const p of s.lamps || []) rec.peds.push({ stop: lampOf(p.stop), walk: lampOf(p.walk), iStop: p.stop, iWalk: p.walk });
      j.sigs.push(rec);
    }
  }

  /** Stage of a junction at cycle time t (seconds): vehicle state per group and pedestrian state per group. */
  function stage(j, t) {
    if (!powered) { j.a = j.b = 'off'; j.walkA = j.walkB = 'off'; return; }
    if (t < 0) { j.a = j.b = 'boot'; j.walkA = j.walkB = 'stop'; return; }
    const u = ((t + j.offset) % CYCLE + CYCLE) % CYCLE, first = u < STAGE, v = first ? u : u - STAGE;
    const veh = v < GREEN ? 'green' : v < GREEN + AMBER ? 'amber' : 'red', walk = v < WALK ? 'walk' : v < GREEN ? 'flash' : 'stop';
    if (first) { j.a = veh; j.b = 'red'; j.walkA = walk; j.walkB = 'stop'; } else { j.b = veh; j.a = 'red'; j.walkB = walk; j.walkA = 'stop'; }
  }

  function apply(j, blink) {
    const SIG = G.kit?.SIGNAL || { red: 0xff2a1c, walk: 0xe8f4ff, off: 0x08090a }, core = G.kit?.core;
    for (const r of j.sigs) {
      const veh = r.group === 'a' ? j.a : j.b, walk = r.group === 'a' ? j.walkA : j.walkB;
      if (veh === 'off') r.sig.set('off', true); else if (veh === 'boot') r.sig.set('red', blink); else r.sig.set(veh, true);
      r.sig.phase = veh; r.sig.walk = walk;
      if (!core) continue;
      for (const p of r.peds) {
        const stopOn = walk === 'stop' || (walk === 'flash' && blink), dark = walk === 'off' || (veh === 'boot' && !blink);
        core.setIndicator(p.iStop, stopOn && !dark ? SIG.red : SIG.off, 1.8); core.setIndicator(p.iWalk, walk === 'walk' ? SIG.walk : SIG.off, 1.5);
      }
    }
  }

  const api = {
    junctions,
    /** Called once the world exists. */
    ready() { collect(); powered = !!G.flags?.get('power.streets'); tOn = -1e9; lastKey = ''; api.update(0, 0, true); },
    /** A save was loaded or a new session started: no start-up sequence. */
    resync() { powered = !!G.flags?.get('power.streets'); tOn = -1e9; lastKey = ''; },
    /** power.streets changed during play. */
    setPower(on) { if (on === powered) return; powered = on; tOn = on ? (G.time?.now ?? 0) + 1.2 : -1e9; lastKey = ''; },
    get powered() { return powered; },
    /** Junction record nearest to a point (within r metres), or null. */
    near(x, z, r = 30) { let best = null, bd = r; for (const j of junctions) { const d = Math.hypot(j.x - x, j.z - z); if (d < bd) { bd = d; best = j; } } return best; },
    /** Vehicle signal for a group at a junction: green | amber | red | boot | off. */
    state(j, group) { return j ? (group === 'b' ? j.b : j.a) : 'off'; },
    /** Pedestrian signal walking parallel to a group's traffic: walk | flash | stop | off. */
    walk(j, group) { return j ? (group === 'b' ? j.walkB : j.walkA) : 'off'; },
    /** Seconds of the current cycle for tests. */
    cycle: CYCLE,
    update(dt, _now, force) {
      if (!junctions.length) return;
      if (G.world.signals.auto) G.world.signals.auto = false;
      const now = G.time?.now ?? 0, t = now - tOn - BOOT, blink = Math.floor(now * 2) % 2 === 0;
      const key = (powered ? 1 : 0) + ':' + Math.floor(Math.max(-99, t) * 2) + ':' + (blink ? 1 : 0);
      if (key !== lastKey || force) {
        lastKey = key;
        for (const j of junctions) { stage(j, tOn < -1e8 ? now : t); const shown = j.a + j.b + j.walkA + j.walkB + (blink ? 1 : 0); if (shown !== j.shown || force) { j.shown = shown; apply(j, blink); } }
      }
      if (!powered) return;
      // glows for the lit lamps near the camera
      const cam = G.camera?.position, glow = L.glow; if (!cam || !glow) return;
      for (const j of junctions) {
        if (Math.hypot(j.x - cam.x, j.z - cam.z) > 170) continue;
        for (const r of j.sigs) {
          const veh = r.group === 'a' ? j.a : j.b, walk = r.group === 'a' ? j.walkA : j.walkB;
          const name = veh === 'boot' ? (blink ? 'red' : null) : veh, c = name && RGB[name];
          if (c) for (const h of r.heads) { const p = h[name]; if (p) glow.sprite(p.x, p.y, p.z, 0.62, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, p.nx, p.ny, p.nz); }
          for (const p of r.peds) {
            const w = walk === 'walk' ? p.walk : (walk === 'stop' || (walk === 'flash' && blink)) && !(veh === 'boot' && !blink) ? p.stop : null;
            if (w) { const cc = walk === 'walk' ? RGB.walk : RGB.stop; glow.sprite(w.x, w.y, w.z, 0.3, cc[0] * 0.9, cc[1] * 0.9, cc[2] * 0.9, w.nx, w.ny, w.nz); }
          }
        }
      }
    },
  };
  return api;
}
