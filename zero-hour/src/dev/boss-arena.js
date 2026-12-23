// Dev helper: WARDEN PRIME in the test arena with three stand-in pylons.
//   play.html?dev=1&arena=1&vlock=1&boss=1            stage=2|3 starts later, diff=story|standard|veteran, passive=1 holds fire
// Loaded by src/ai/boss.js when the URL has both `boss` and `arena`. Everything is on window.__BOSS.
import * as THREE from 'three';

const CENTER = new THREE.Vector3(0, 0, -26), RADIUS = 16;

/** @param {object} G game context */
export function install(G) {
  const pylons = [0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + Math.PI; return new THREE.Vector3(CENTER.x + Math.sin(a) * 12, 0, CENTER.z + Math.cos(a) * 12); });
  const group = new THREE.Group(); group.name = 'boss-arena'; G.scene.add(group);
  const dark = new THREE.MeshStandardMaterial({ color: 0x50555c, roughness: 0.55, metalness: 0.6 }), pale = new THREE.MeshStandardMaterial({ color: 0xc9c4b6, roughness: 0.7 });
  const base = new THREE.CylinderGeometry(0.75, 0.9, 0.5, 20), post = new THREE.CylinderGeometry(0.4, 0.5, 3.4, 18), head = new THREE.CylinderGeometry(0.62, 0.42, 0.6, 18);
  for (const p of pylons) {
    for (const [g, m, y] of [[base, pale, 0.25], [post, dark, 2.1], [head, pale, 3.95]]) { const k = new THREE.Mesh(g, m); k.position.set(p.x, y, p.z); k.castShadow = k.receiveShadow = true; group.add(k); }
    G.physics?.addDynamicBox?.(`boss-pylon-${p.x.toFixed(1)}`, new THREE.Box3(new THREE.Vector3(p.x - 0.45, 0, p.z - 0.45), new THREE.Vector3(p.x + 0.45, 4.2, p.z + 0.45)), { surface: 'metal' });
  }
  const log = [], api = window.__BOSS = {
    G, CENTER, RADIUS, pylons, log,
    /** Spawn (again). opts are passed on to G.boss.spawn(). */
    spawn(opts = {}) {
      log.length = 0;
      return G.boss.spawn({ center: CENTER, radius: RADIUS, pylons, onStage: (s) => log.push(`stage${s}`), onDefeated: () => log.push('defeated'), ...opts });
    },
  };
  let armed = false;
  G.bus.on('session:start', () => { armed = true; });
  G.loop.add({ name: 'boss-arena', update() {
    if (!armed) return; armed = false;
    const q = G.params, d = q.get('diff'); if (d && G.enemies) G.enemies.difficulty = d;
    G.player?.teleport?.(new THREE.Vector3(CENTER.x, 0, CENTER.z + 13), 0);
    const b = api.spawn({ stage: +(q.get('stage') || 1) }); if (q.has('passive')) b.passive = true;
  } });
}
