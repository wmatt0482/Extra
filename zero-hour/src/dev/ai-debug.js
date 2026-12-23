// Dev-only AI debugging (stream AI). Loaded by src/ai/nav.js behind ?navdebug=1 or ?aidebug=1.
//   ?navdebug=1  draws the navigation grid: green = open cell, amber = next to an edge, blue = low head room
//                (hounds only), white ring = wide enough for an aegis, red = link shut by a door.
//   ?aidebug=1   floats a label over every enemy: state, sub-state, health, awareness.
// Console: __ZH.aiDev.showNav(true|false), __ZH.aiDev.showPath(path), __ZH.aiDev.labels(true|false).
import * as THREE from 'three';
import { params } from '../core/util.js';
import { F_LOW, F_WIDE, F_OPEN } from '../ai/nav-grid.js';

/** @param {object} G game context */
export function install(G) {
  const dev = (G.aiDev ||= {});
  if (dev.debugInstalled) return dev;
  dev.debugInstalled = true;
  let navPoints = null, navVersion = -1, pathLine = null;
  const labels = new Map();
  let labelsOn = params.has('aidebug'), labelTimer = 0;

  /** Show or hide the nav grid overlay (rebuilds it from whatever chunks exist right now). */
  dev.showNav = (on = true) => {
    if (navPoints) { G.scene.remove(navPoints); navPoints.geometry.dispose(); navPoints.material.dispose(); navPoints = null; }
    const grid = G.nav?.grid;
    if (!on || !grid) return 0;
    const n = grid.count, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = grid.flags(i);
      pos[i * 3] = grid.x(i); pos[i * 3 + 1] = grid.y(i) + 0.07; pos[i * 3 + 2] = grid.z(i);
      let r = 0.95, g = 0.62, b = 0.1;                                   // edge
      if (f & F_OPEN) { r = 0.1; g = 0.8; b = 0.35; }
      if (f & F_OPEN && f & F_WIDE) { r = 0.55; g = 1; b = 0.75; }
      if (f & F_LOW) { r = 0.2; g = 0.45; b = 1; }
      if (grid.blockedMask(i)) { r = 1; g = 0.1; b = 0.1; }
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    navPoints = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.34, vertexColors: true, sizeAttenuation: true, toneMapped: false, fog: false }));
    navPoints.frustumCulled = false; navPoints.renderOrder = 5;
    G.scene.add(navPoints); navVersion = G.nav.version;
    return n;
  };
  /** Draw a path (array of Vector3) as a bright line; null clears it. */
  dev.showPath = (path, hex = 0xff3df0) => {
    if (pathLine) { G.scene.remove(pathLine); pathLine.geometry.dispose(); pathLine.material.dispose(); pathLine = null; }
    if (!path || path.length < 2) return;
    const pts = path.map((p) => new THREE.Vector3(p.x, p.y + 0.25, p.z));
    pathLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: hex, toneMapped: false, fog: false, depthTest: false }));
    pathLine.frustumCulled = false; pathLine.renderOrder = 10;
    G.scene.add(pathLine);
  };
  dev.labels = (on = true) => { labelsOn = on; if (!on) { for (const l of labels.values()) { G.scene.remove(l.sprite); l.tex.dispose(); l.sprite.material.dispose(); } labels.clear(); } };

  function label(e) {
    let l = labels.get(e.id);
    if (!l) {
      const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false, fog: false }));
      sprite.scale.set(2.6, 0.65, 1); sprite.renderOrder = 20; G.scene.add(sprite);
      l = { canvas, tex, sprite, text: '' }; labels.set(e.id, l);
    }
    const text = `${e.type} ${e.state}${e.sub ? '/' + e.sub : ''}  ${Math.ceil(e.hp)}hp  ${Math.round((e.aware || 0) * 100)}%`;
    if (text !== l.text) {
      l.text = text;
      const c = l.canvas.getContext('2d');
      c.clearRect(0, 0, 256, 64); c.fillStyle = 'rgba(8,12,18,0.72)'; c.fillRect(0, 8, 256, 44);
      c.font = '600 19px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = e.friendly ? '#7fe3ff' : e.state === 'combat' ? '#ff7a5c' : e.aware > 0.3 ? '#ffd45c' : '#d8e2ee';
      c.fillText(text, 128, 30, 248);
      l.tex.needsUpdate = true;
    }
    l.sprite.position.set(e.pos.x, e.pos.y + (e.cfg?.height || 1.8) + 0.7, e.pos.z);
  }

  G.loop.add({
    name: 'ai-debug', always: true,
    update(dt) {
      if (navPoints && G.nav && (navVersion !== G.nav.version || navPoints.geometry.attributes.position.count !== G.nav.grid?.count)) dev.showNav(true);
      if (!labelsOn || !G.enemies) return;
      if ((labelTimer += dt) < 0.1) return;
      labelTimer = 0;
      const seen = new Set();
      for (const e of G.enemies.list) { label(e); seen.add(e.id); }
      for (const [id, l] of labels) if (!seen.has(id)) { G.scene.remove(l.sprite); l.tex.dispose(); l.sprite.material.dispose(); labels.delete(id); }
    },
  });
  if (params.has('navdebug')) dev.showNav(true);
  return dev;
}
