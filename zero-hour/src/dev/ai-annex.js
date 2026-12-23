// Dev-only extra geometry for the AI tests (stream AI), added to the arena's empty south-west corner when the
// page is opened with ?aitest=1. The stock arena has no door and no reachable upper floor, so this adds both:
// a two-storey block (x -40..-30, z 26..36) with an open stairwell, a parapet upstairs, a permanent opening
// in the south wall and a switchable door in the east wall (dynamic blocker "ai.door", open by default).
// Anchors: ai.annex.in (ground floor), ai.annex.up (upper floor), ai.annex.door (outside the east door).
import * as THREE from 'three';

const DOOR = { id: 'ai.door', min: [-30.3, 0, 30.4], max: [-30, 2.2, 31.6] };

/** Build the annex and rebuild the collision BVH. @param {object} G game context */
export function build(G) {
  const phys = G.physics, root = new THREE.Group();
  root.name = 'ai-annex'; G.scene.add(root);
  const mats = {};
  const mat = (hex) => (mats[hex] ||= new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0.05 }));
  function box(x0, y0, z0, x1, y1, z1, hex = 0x6d7480, surface = 'concrete') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat(hex));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true;
    root.add(m); phys.addStaticBox([x0, y0, z0], [x1, y1, z1], { surface });
    return m;
  }
  const H = 3.0, T = 3.2, P = 4.2;                              // slab underside, slab top, parapet top
  // ground storey walls: north, west, south (with an opening x -38.6..-37.4), east (with the door z 30.4..31.6)
  box(-40, 0, 26, -30, H, 26.3); box(-40, 0, 26.3, -39.7, H, 36);
  box(-39.7, 0, 35.7, -38.6, H, 36); box(-37.4, 0, 35.7, -30, H, 36); box(-38.6, 2.2, 35.7, -37.4, H, 36);
  box(-30.3, 0, 26.3, -30, H, 30.4); box(-30.3, 0, 31.6, -30, H, 35.7); box(-30.3, 2.2, 30.4, -30, H, 31.6);
  // upper floor with a stairwell (x -37.7..-33.2, z 26.3..27.9)
  box(-40, H, 27.9, -30, T, 36, 0x8e98a3); box(-40, H, 26, -37.7, T, 27.9, 0x8e98a3); box(-33.2, H, 26, -30, T, 27.9, 0x8e98a3);
  box(-37.7, H, 26, -33.2, T, 26.3, 0x8e98a3);
  // stairs: 15 steps rising west, 0.3 m run
  for (let i = 0; i < 15; i++) box(-33.2 - 0.3 * (i + 1), 0, 26.3, -33.2 - 0.3 * i, (T / 15) * (i + 1), 27.7, 0x9aa3ad, 'metal');
  // parapet upstairs and a low wall for cover
  box(-40, T, 26, -30, P, 26.25); box(-40, T, 35.75, -30, P, 36); box(-40, T, 26.25, -39.75, P, 35.75); box(-30.25, T, 26.25, -30, P, 35.75);
  box(-36, T, 31, -33, T + 1.1, 31.4, 0x7b8794);
  // a couple of crates downstairs
  box(-36, 0, 32, -34.8, 1.1, 33.2, 0xd0a45a, 'wood'); box(-33.6, 0, 33.4, -32.6, 1.0, 34.4, 0xd0a45a, 'wood');

  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xe0b040, roughness: 0.5, metalness: 0.4 }));
  doorMesh.position.set(-30.15, 1.1, 31); doorMesh.visible = false; root.add(doorMesh);
  phys.addDynamicBox(DOOR.id, new THREE.Box3(new THREE.Vector3(...DOOR.min), new THREE.Vector3(...DOOR.max)), { enabled: false, surface: 'metal' });

  const anchors = (G.world ||= {}).anchors ||= {};
  anchors['ai.annex.in'] = { pos: new THREE.Vector3(-35, 0, 30), yaw: 0 };
  anchors['ai.annex.up'] = { pos: new THREE.Vector3(-35, T, 33), yaw: 0 };
  anchors['ai.annex.door'] = { pos: new THREE.Vector3(-27, 0, 31), yaw: 0 };
  const dev = (G.aiDev ||= {});
  /** Close or open the annex door the way the world kit will: flip the blocker, then announce it on the bus. */
  dev.setDoor = (closed) => {
    phys.setDynamicEnabled(DOOR.id, closed); doorMesh.visible = closed;
    G.bus.emit(closed ? 'door:closed' : 'door:opened', { id: DOOR.id, pos: new THREE.Vector3(-30.15, 0, 31) });
  };
  phys.build();
  return root;
}
