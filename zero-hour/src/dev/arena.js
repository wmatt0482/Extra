// Dev-only test arena (play.html?dev=1&arena=1): a 90 m yard with everything a movement, combat or AI
// test needs. Built with plain three + G.physics so it has no dependency on the kit or the asset pipeline.
// Grid squares are 1 m; bold lines every 5 m. Anchors: arena.spawn, arena.east, arena.west, arena.tower.
import * as THREE from 'three';

function grid(color = '#8a8f96', line = '#5b6067', bold = '#3c4046') {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i <= 5; i++) { x.fillStyle = i % 5 === 0 ? bold : line; const w = i % 5 === 0 ? 6 : 2; x.fillRect(i * 102.4 - w / 2, 0, w, 512); x.fillRect(0, i * 102.4 - w / 2, 512, w); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function build(G) {
  const scene = G.scene, phys = G.physics;
  const root = new THREE.Group(); root.name = 'arena'; scene.add(root);
  const anchors = (G.world ||= {}).anchors ||= {};
  G.world.anchor ||= (name) => anchors[name] || null;
  const mat = (hex, tex) => new THREE.MeshStandardMaterial({ color: hex, map: tex || null, roughness: 0.85, metalness: 0.05 });
  const gtex = grid();
  function box(w, h, d, x, y, z, hex = 0xb9bec6, surface = 'concrete', rotY = 0) {
    const tex = gtex.clone(); tex.repeat.set(Math.max(w, d) / 5, h / 5); tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex, tex));
    m.position.set(x, y + h / 2, z); m.rotation.y = rotY; m.castShadow = m.receiveShadow = true;
    root.add(m); phys.addStaticMesh(m, { surface }); return m;
  }
  // ground + perimeter walls
  const gt = gtex.clone(); gt.repeat.set(18, 18); gt.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat(0xffffff, gt));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground); phys.addStaticMesh(ground, { surface: 'asphalt' });
  for (const [w, d, x, z] of [[90, 1, 0, -45], [90, 1, 0, 45], [1, 90, -45, 0], [1, 90, 45, 0]]) box(w, 6, d, x, 0, z, 0x6d7480);
  // mantle course: ledges at 0.5, 1.0, 1.5, 2.0, 2.5 m (west side)
  [0.5, 1.0, 1.5, 2.0, 2.5].forEach((h, i) => box(3, h, 3, -30 + i * 4, 0, -30, 0xd0a45a, 'wood'));
  // stairs up to a 3 m platform, then a ramp back down
  for (let i = 0; i < 15; i++) box(3, 0.2 * (i + 1), 0.3, -30, 0, -18 + i * 0.3, 0x9aa3ad);
  box(8, 3, 6, -27.5, 0, -10.5, 0x9aa3ad);
  { const r = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 9.5), mat(0x8fa0b3)); r.position.set(-22, 1.45, -3.1); r.rotation.x = Math.atan2(3, 9); r.castShadow = r.receiveShadow = true; root.add(r); phys.addStaticMesh(r, { surface: 'metal' }); }
  // cover field (centre): low walls, pillars, a doorway wall
  for (let i = 0; i < 5; i++) { box(3, 1.1, 0.4, -8 + i * 5, 0, -6, 0x7b8794); box(0.8, 4, 0.8, -8 + i * 5, 0, 6, 0x5f6975); }
  box(6, 3.2, 0.4, -6, 0, 14, 0x7b8794); box(6, 3.2, 0.4, 2.2, 0, 14, 0x7b8794); box(2.2, 1.0, 0.4, -1.9, 2.2, 14, 0x7b8794); // doorway 2.2 m wide, 2.2 m tall
  box(2.2, 1.1, 0.4, 8, 1.2, 14, 0x7b8794);                                                                              // crawl gap 1.2 m tall next to it
  box(0.4, 1.2, 0.01, 8, 0, 14, 0x7b8794);
  // two-storey tower (east) with an interior and a roof ledge
  box(10, 0.3, 10, 30, 3.2, 20, 0x8e98a3); box(10, 0.3, 10, 30, 6.6, 20, 0x8e98a3);
  for (const [w, d, x, z] of [[10, 0.3, 30, 15.15], [10, 0.3, 30, 24.85], [0.3, 10, 34.85, 20]]) box(w, 7, d, x, 0, z, 0x6d7480, 'brick');
  box(0.3, 7, 3.5, 25.15, 0, 16.75, 0x6d7480, 'brick'); box(0.3, 7, 3.5, 25.15, 0, 23.25, 0x6d7480, 'brick'); box(0.3, 4.5, 3, 25.15, 2.5, 20, 0x6d7480, 'brick');
  for (let i = 0; i < 16; i++) box(1.4, 0.2125 * (i + 1), 0.3, 33.8, 0, 16 + i * 0.3, 0x9aa3ad, 'metal');
  // ladder marker (a climb volume is the player stream's business; this is the visual + the anchor)
  box(0.6, 6.9, 0.1, 30, 0, 14.9, 0xe0b040, 'metal'); anchors['arena.ladder'] = { pos: new THREE.Vector3(30, 0, 14.5), yaw: 0, height: 6.9 };
  // long sightline lane (north) and a pit (south-east)
  box(1, 2.2, 40, 20, 0, -25, 0x7b8794); box(1, 2.2, 40, 26, 0, -25, 0x7b8794);
  anchors['arena.spawn'] = { pos: new THREE.Vector3(0, 0, 30), yaw: 0 };
  anchors['arena.east'] = { pos: new THREE.Vector3(34, 0, -2), yaw: Math.PI / 2 };
  anchors['arena.west'] = { pos: new THREE.Vector3(-36, 0, 8), yaw: -Math.PI / 2 };
  anchors['arena.north'] = { pos: new THREE.Vector3(0, 0, -36), yaw: Math.PI };
  anchors['arena.lane'] = { pos: new THREE.Vector3(23, 0, -8), yaw: 0 };
  anchors['arena.tower'] = { pos: new THREE.Vector3(30, 3.5, 20), yaw: -Math.PI / 2 };
  phys.build();
  return root;
}
