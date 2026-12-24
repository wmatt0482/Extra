// HUD world markers (stream UI): objective diamonds projected from G.missions.markers into the view, each with
// its distance, pinned to the screen edge with a chevron when the place is off screen or behind the player.
import { el } from '../../core/util.js';
import { readMarker, markerCount } from '../data.js';

const MAX = 8;
const mk = { x: 0, y: 0, z: 0, label: '', kind: '', id: 0, distance: -1 };

export function createMarkers(G) {
  const root = el('div', { class: 'zh-hud-marks', 'aria-hidden': 'true' });
  const pool = [];
  for (let i = 0; i < MAX; i++) {
    const dist = el('span', { class: 'dist' }), lab = el('span', { class: 'lab cap' }), ch = el('i', { class: 'ch' });
    const node = el('div', { class: 'zh-hud-mark', hidden: '' }, ch, el('i', { class: 'd' }), el('div', { class: 't' }, dist, lab));
    root.append(node);
    pool.push({ node, dist, lab, ch, on: false, x: -1, y: -1, d: -1, label: null, kind: '', edge: null, rot: 1e9 });
  }
  /** Relative bearings of the visible markers, filled each update for the compass: [rel degrees, kind] pairs. */
  const bearings = { n: 0, rel: new Float32Array(MAX), kind: new Array(MAX).fill('') };

  /**
   * @param {{ x, y, z, yaw }} pose the player's place and heading
   * @param {number[][]} [panels] screen boxes [x0, y0, x1, y1] of HUD panels that markers must not cover
   */
  function update(pose, panels = null) {
    const cam = G.camera, n = cam ? Math.min(MAX, markerCount(G)) : 0;
    const W = innerWidth, H = innerHeight;
    let used = 0;
    bearings.n = 0;
    if (n) { cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); }
    const v = n ? cam.matrixWorldInverse.elements : null, p = n ? cam.projectionMatrix.elements : null;
    const mx = Math.max(W * 0.05, 48), top = H * 0.1, bottom = H * 0.2;
    const heading = -pose.yaw * 180 / Math.PI;
    for (let i = 0; i < n; i++) {
      if (!readMarker(G, i, mk)) continue;
      const s = pool[used];
      const dx = mk.x - pose.x, dz = mk.z - pose.z, dy = mk.y - (pose.y + 1.6);
      const d = mk.distance >= 0 ? mk.distance : Math.sqrt(dx * dx + dy * dy + dz * dz);
      // compass bearing: north is -Z, east is +X
      let rel = Math.atan2(dx, -dz) * 180 / Math.PI - heading; rel = ((rel + 540) % 360) - 180;
      bearings.rel[bearings.n] = rel; bearings.kind[bearings.n] = mk.kind; bearings.n++;
      // camera space, then the perspective divide by hand (no allocation)
      const cx = v[0] * mk.x + v[4] * mk.y + v[8] * mk.z + v[12], cy = v[1] * mk.x + v[5] * mk.y + v[9] * mk.z + v[13], cz = v[2] * mk.x + v[6] * mk.y + v[10] * mk.z + v[14];
      let nx, ny, behind = cz > -0.05;
      if (behind) { const l = Math.hypot(cx, cy) || 1; nx = (cx / l) * 4; ny = (cy / l) * 4; if (Math.abs(nx) < 0.4) nx = nx < 0 ? -4 : 4; }
      else { nx = (p[0] * cx + p[8] * cz) / -cz; ny = (p[5] * cy + p[9] * cz) / -cz; }
      let x = (nx * 0.5 + 0.5) * W, y = (-ny * 0.5 + 0.5) * H;
      const edge = behind || x < mx || x > W - mx || y < top || y > H - bottom;
      let rot = 0;
      if (edge) {
        // slide along the line from the screen centre until it meets the safe frame
        const ox = x - W / 2, oy = y - H / 2, hx = W / 2 - mx, hyT = H / 2 - top, hyB = H / 2 - bottom;
        const k = Math.min(Math.abs(ox) > 1e-3 ? hx / Math.abs(ox) : 1e9, Math.abs(oy) > 1e-3 ? (oy < 0 ? hyT : hyB) / Math.abs(oy) : 1e9);
        x = W / 2 + ox * k; y = H / 2 + oy * k;
        rot = Math.atan2(ox, -oy) * 180 / Math.PI;
      }
      if (panels) for (let j = 0; j < panels.length; j++) {        // slide out of a panel by the shortest way that stays on screen
        const b = panels[j], x0 = b[0] - 34, y0 = b[1] - 30, x1 = b[2] + 34, y1 = b[3] + 22;
        if (x <= x0 || x >= x1 || y <= y0 || y >= y1) continue;
        const l = x0 > mx * 0.6 ? x - x0 : 1e9, r = x1 < W - mx * 0.6 ? x1 - x : 1e9, u = y0 > top * 0.8 ? y - y0 : 1e9, w = y1 < H - bottom * 0.5 ? y1 - y : 1e9, m = Math.min(l, r, u, w);
        if (m === l) x = x0; else if (m === r) x = x1; else if (m === u) y = y0; else y = y1;
      }
      if (!s.on) { s.on = true; s.node.hidden = false; }
      if (s.kind !== mk.kind) { s.kind = mk.kind; s.node.className = 'zh-hud-mark ' + mk.kind + (s.edge ? ' edge' : ''); }
      if (s.edge !== edge) { s.edge = edge; s.node.classList.toggle('edge', edge); }
      x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;
      if (x !== s.x || y !== s.y) { s.x = x; s.y = y; s.node.style.transform = `translate3d(${x}px,${y}px,0)`; }
      if (edge && Math.abs(rot - s.rot) > 1) { s.rot = rot; s.ch.style.transform = `rotate(${rot.toFixed(0)}deg)`; }
      const dr = d < 10 ? Math.round(d) : Math.round(d / 5) * 5 === Math.round(d) || d < 60 ? Math.round(d) : Math.round(d / 5) * 5;
      if (dr !== s.d) { s.d = dr; s.dist.textContent = dr + ' m'; s.node.classList.toggle('near', dr < 4); }
      if (mk.label !== s.label) { s.label = mk.label; s.lab.textContent = mk.label; }
      used++;
      if (used >= MAX) break;
    }
    for (let i = used; i < MAX; i++) if (pool[i].on) { pool[i].on = false; pool[i].node.hidden = true; }
  }
  return { root, update, bearings };
}
