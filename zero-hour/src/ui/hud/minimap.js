// HUD minimap (stream UI): a heading-up window cut from G.world.map around the player, with objective diamonds,
// hostile blips while machines are alert, a north tick and the player arrow. Redrawn only when something moved.
import { el } from '../../core/util.js';
import { mapInfo, readMarker, markerCount, DISTRICT } from '../data.js';
import { schematicCanvas, palette } from '../mapdraw.js';

const RANGE = 48;                     // metres from the centre to the edge
const mk = { x: 0, y: 0, z: 0, label: '', kind: '', id: 0, distance: -1 };

export function createMinimap(G) {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const root = el('div', { class: 'zh-hud-mini' }, canvas);
  let size = 0, lastX = 1e9, lastZ = 1e9, lastYaw = 1e9, wait = 0, force = 0, fallback = null, pal = palette();
  G.bus.on('settings:changed', () => { pal = palette(); lastX = 1e9; });
  G.bus.on('power:changed', () => { lastX = 1e9; });

  function source() {
    const info = mapInfo(G);
    if (info) return info;
    if (G.state.arena) return null;                                  // the test arena has no district underneath
    if (!fallback) { const [x0, z0, x1, z1] = DISTRICT.bounds; fallback = { canvas: schematicCanvas(768), x0, z0, x1, z1 }; }
    return fallback;
  }
  function diamond(c, x, y, r, colour, fill) {
    c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath();
    c.fillStyle = fill; c.fill(); c.strokeStyle = colour; c.lineWidth = Math.max(1.5, size / 90); c.stroke();
  }
  function draw(pose, hostile) {
    const px = Math.round(root.clientWidth * Math.min(devicePixelRatio || 1, 2));
    if (!px) return;
    if (px !== size) { size = px; canvas.width = canvas.height = px; }
    const c = canvas.getContext('2d'), h = size / 2, s = h / RANGE, info = source();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size);
    c.save(); c.translate(h, h); c.rotate(pose.yaw);
    if (info) { c.globalAlpha = 0.92; c.imageSmoothingQuality = 'high'; c.drawImage(info.canvas, (info.x0 - pose.x) * s, (info.z0 - pose.z) * s, (info.x1 - info.x0) * s, (info.z1 - info.z0) * s); c.globalAlpha = 1; }
    else { c.strokeStyle = 'rgba(141,153,166,.22)'; c.lineWidth = 1; c.beginPath(); for (let g = -100; g <= 100; g += 10) { const ox = (Math.round(pose.x / 10) * 10 + g - pose.x) * s, oz = (Math.round(pose.z / 10) * 10 + g - pose.z) * s; c.moveTo(ox, -size); c.lineTo(ox, size); c.moveTo(-size, oz); c.lineTo(size, oz); } c.stroke(); }
    c.restore();
    // everything below is placed by hand so icons stay upright
    const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw), lim = h - size * 0.06;
    const place = (wx, wz, out) => { const dx = (wx - pose.x) * s, dz = (wz - pose.z) * s; let x = dx * cos - dz * sin, y = dx * sin + dz * cos; const l = Math.max(Math.abs(x), Math.abs(y)); out.far = l > lim; if (out.far) { x *= lim / l; y *= lim / l; } out.x = h + x; out.y = h + y; };
    const o = draw.o || (draw.o = { x: 0, y: 0, far: false });
    if (hostile) {
      const list = G.enemies?.list;
      if (list && list.length !== undefined) for (let i = 0; i < list.length; i++) {
        const e = list[i]; if (!e || e.alive === false || e.friendly || !e.pos) continue;
        place(e.pos.x, e.pos.z, o); if (o.far) continue;
        c.beginPath(); c.arc(o.x, o.y, Math.max(2, size / 62), 0, Math.PI * 2); c.fillStyle = pal.red; c.fill();
      }
    }
    const n = Math.min(8, markerCount(G));
    for (let i = 0; i < n; i++) {
      if (!readMarker(G, i, mk) || mk.kind === 'enemy') continue;
      place(mk.x, mk.z, o);
      const main = mk.kind === 'objective';
      diamond(c, o.x, o.y, size * (main ? 0.042 : 0.03), main ? pal.amber : mk.kind === 'mission' ? pal.green : pal.text, main ? (o.far ? pal.amber : 'rgba(10,13,17,.85)') : 'rgba(10,13,17,.85)');
    }
    // north tick on the rim
    const nx = h + sin * (h - size * 0.07), ny = h - cos * (h - size * 0.07);
    c.font = `600 ${Math.round(size * 0.085)}px ${pal.display}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = 'rgba(8,11,14,.9)'; c.strokeText('N', nx, ny); c.fillStyle = pal.text; c.fillText('N', nx, ny);
    // the player, always pointing up
    const a = size * 0.055;
    c.beginPath(); c.moveTo(h, h - a); c.lineTo(h + a * 0.72, h + a * 0.8); c.lineTo(h, h + a * 0.38); c.lineTo(h - a * 0.72, h + a * 0.8); c.closePath();
    c.fillStyle = pal.amber; c.fill(); c.lineWidth = Math.max(1, size / 140); c.strokeStyle = 'rgba(8,11,14,.9)'; c.stroke();
  }
  return {
    root,
    /** Ask for a redraw on the next update whatever the pose (markers or power changed). */
    invalidate() { lastX = 1e9; },
    update(dt, pose, hostile) {
      wait -= dt; force -= dt;
      if (wait > 0) return;
      const moved = Math.abs(pose.x - lastX) > 0.2 || Math.abs(pose.z - lastZ) > 0.2 || Math.abs(pose.yaw - lastYaw) > 0.008;
      if (!moved && force > 0) return;
      wait = 1 / 20; force = hostile ? 0.25 : 1; lastX = pose.x; lastZ = pose.z; lastYaw = pose.yaw;
      draw(pose, hostile);
    },
  };
}
