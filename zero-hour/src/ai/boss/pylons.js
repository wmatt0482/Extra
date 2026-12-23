// WARDEN PRIME: the three power pylons of stage 2. The sector builds the pylons; this module makes them part of the
// fight. Each one is registered with G.enemies so shots and the Nova pulse reach it, trips only to an overcharged
// shot or a Nova, shows its state on two field collars, and draws the power line to the machine while it is live.
// States: 'idle' (not in play), 'live' (feeding), 'tripped' (dark), 'reboot' (coming back, with progress 0..1).
import * as THREE from 'three';

const LIVE = new THREE.Color(0x7a6cff).multiplyScalar(2.6), IDLE = new THREE.Color(0x3a3578).multiplyScalar(0.7), DARK = new THREE.Color(0x2a0f0c), WARM = new THREE.Color(0xffa722).multiplyScalar(2);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4();

/**
 * @param {object} G game context
 * @param {{ positions: THREE.Vector3[], floor: number, radius?: number, height?: number, collars?: boolean,
 *   onTrip(i:number, left:number):void, onBlocked(i:number):void }} o positions: the foot of each pylon
 */
export function createPylons(G, o) {
  const R = o.radius ?? 0.75, H = o.height ?? 4.2, list = [];
  const group = new THREE.Group(); group.name = 'boss-pylons'; G.scene.add(group);
  const geo = new THREE.TorusGeometry(1, 0.05, 6, 40); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'zh_boss_collar' });
  const rings = new THREE.InstancedMesh(geo, mat, Math.max(1, o.positions.length * 2)); rings.frustumCulled = false; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rings.visible = false; group.add(rings);
  let t = 0, shown = false;

  o.positions.forEach((p, i) => {
    const pos = new THREE.Vector3(p.x, Math.abs(p.y - o.floor) < 1.6 ? p.y : o.floor, p.z);
    let blocked = false;                                                    // read once by the weapon right after a hit that bounced off
    const py = {
      i, pos, state: 'idle', charge: 0, head: new THREE.Vector3(pos.x, pos.y + H, pos.z), flash: 0,
      machine: {
        id: `pylon-${i + 1}`, unit: i + 1, type: 'pylon', pos, alive: true, hp: 100, maxHp: 100, friendly: false, radius: R, height: H, group: 'boss.pylons',
        get shielded() { const b = blocked; blocked = false; return b; },
        raycast(origin, dir, max) { const d = cylinder(origin, dir, pos.x, pos.z, R, pos.y, pos.y + H, max); if (d < 0) return null; ray.distance = d; return ray; },
        damage(amount, opts) {
          const over = opts?.weapon === 'nova' || !!G.abilities?.overcharged, ok = strike(py, over, opts?.point);
          if (!ok) blocked = true;
          return { dealt: ok ? 100 : 0, shielded: !ok, destroyed: false, crit: false };
        },
        stun() { return false; }, decrypt() { return false; },
      },
      clearBlocked() { blocked = false; },
    };
    const ray = { distance: 0, part: 'pylon', mult: 1 };
    list.push(py);
  });

  /** Someone hit pylon `py`. Returns true when it tripped. */
  function strike(py, over, point) {
    if (py.state !== 'live') return false;
    if (!over) { py.flash = 0.25; if (point) _b.copy(point); else _b.copy(py.head); o.onBlocked?.(py.i); return false; }
    py.state = 'tripped'; py.charge = 0; py.machine.hp = 0;
    G.vfx?.explosion?.(_a.copy(py.head).setY(py.pos.y + H * 0.6), 1.5, { color: 0x8478ff, scorch: false });
    for (let k = 0; k < 3; k++) G.vfx?.arc?.(_a.copy(py.head), _b.set(py.pos.x + (k - 1) * 0.7, py.pos.y + 0.1, py.pos.z + (k % 2 ? 0.7 : -0.5)), 0xc8c0ff, { life: 0.4, width: 0.05, jitter: 0.6 });
    G.audio?.play?.('power_off', { pos: py.head, volume: 1, pitch: 1.25 }); G.audio?.play?.('sparks', { pos: py.head, volume: 1 });
    G.bus.emit('boss:pylon', { index: py.i, state: 'tripped', pos: py.pos });
    o.onTrip?.(py.i, api.live);
    return true;
  }
  // a pylon thicker than the hit cylinder is struck through the world instead
  const off = G.bus.on('hit:world', (e) => {
    if (e?.source !== 'player' || !e.point) return;
    for (const py of list) if (Math.hypot(e.point.x - py.pos.x, e.point.z - py.pos.z) < R + 0.75 && e.point.y > py.pos.y - 0.1 && e.point.y < py.pos.y + H + 2.5) { strike(py, !!G.abilities?.overcharged, e.point); return; }
  });

  const api = {
    list,
    /** Pylons feeding the machine right now. */
    get live() { let n = 0; for (const p of list) if (p.state === 'live') n++; return n; },
    /** Bring pylons into the fight as targets (stage 2) or take them out. */
    show(on) {
      if (on === shown) return; shown = on; rings.visible = on && o.collars !== false;
      for (const p of list) { if (on) G.enemies?.register?.(p.machine); else { G.enemies?.unregister?.(p.machine); p.state = 'idle'; p.charge = 0; } }
    },
    /** Power up `n` pylons (all of them by default), picking the ones furthest from the player first. */
    power(n = list.length) {
      const P = G.player?.pos, order = [...list].sort((a, b) => (P ? b.pos.distanceToSquared(P) - a.pos.distanceToSquared(P) : a.i - b.i));
      order.forEach((p, k) => {
        p.state = k < n ? 'live' : 'tripped'; p.charge = k < n ? 1 : 0; p.machine.hp = k < n ? 100 : 0;
        if (k < n) { G.audio?.play?.('power_on', { pos: p.head, volume: 0.9, delay: k * 0.18 }); G.bus.emit('boss:pylon', { index: p.i, state: 'live', pos: p.pos }); }
      });
    },
    /** Show the dark pylons recharging, 0..1. */
    reboot(f) { for (const p of list) if (p.state !== 'live') { p.state = 'reboot'; p.charge = f; } },
    /** Everything dark (the stage is over). */
    kill() { for (const p of list) { p.state = 'tripped'; p.charge = 0; p.machine.hp = 0; } },
    /** @param {number} dt @param {THREE.Vector3[]} sinks where the power lines end on the machine */
    update(dt, sinks) {
      if (!shown) return;
      t += dt;
      for (const p of list) {
        p.clearBlocked(); p.flash = Math.max(0, p.flash - dt);
        const live = p.state === 'live', pulse = 0.75 + 0.25 * Math.sin(t * 7 + p.i * 2.1);
        for (let k = 0; k < 2; k++) {
          const bob = live ? Math.sin(t * 2.2 + k * 1.6 + p.i) * 0.12 : 0, y = p.pos.y + H * (k ? 0.72 : 0.45) + bob, s = R + 0.32 + (live ? 0.03 * Math.sin(t * 9 + k) : 0);
          rings.setMatrixAt(p.i * 2 + k, _m.makeScale(s, 1, s).setPosition(p.pos.x, y, p.pos.z));
          if (live) _c.copy(LIVE).multiplyScalar(pulse); else if (p.state === 'reboot') _c.copy(DARK).lerp(WARM, p.charge * p.charge * (Math.sin(t * (4 + p.charge * 16)) > -0.2 ? 1 : 0.35)); else _c.copy(p.state === 'idle' ? IDLE : DARK);
          if (p.flash > 0) _c.lerp(WARM, 0.8);
          rings.setColorAt(p.i * 2 + k, _c);
        }
        if (live && sinks?.length && dt > 0) {
          const sink = sinks[p.i % sinks.length], v = G.vfx;
          v?.streak?.(p.head, sink, 0x8478ff, 0.05 + 0.03 * pulse); v?.streak?.(p.head, sink, 0x4a3cc0, 0.2);
          v?.glow?.(p.head, 0x8478ff, 0.9 + 0.25 * pulse, 1.3);
          p.arcT = (p.arcT ?? 0) - dt; if (p.arcT <= 0) { p.arcT = 0.12 + 0.1 * ((p.i * 7 + ((t * 10) | 0)) % 3); v?.arc?.(p.head, sink, 0xc8c0ff, { life: 0.14, width: 0.03, jitter: 0.55 }); }
        }
      }
      rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    },
    dispose() { api.show(false); off?.(); group.removeFromParent(); geo.dispose(); mat.dispose(); rings.dispose(); },
  };
  return api;
}

/** Distance along a ray to a vertical cylinder, or -1. */
function cylinder(o, d, cx, cz, r, y0, y1, max) {
  const x = o.x - cx, z = o.z - cz, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - r * r;
  if (a < 1e-9) return -1;
  const q = b * b - a * c; if (q < 0) return -1;
  const t = (-b - Math.sqrt(q)) / a; if (t < 0 || t > max) return -1;
  const y = o.y + d.y * t; return y >= y0 && y <= y1 ? t : -1;
}
