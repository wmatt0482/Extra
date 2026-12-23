// Helix Control: the two large status displays (the operations video wall and the board over the master console).
// Each is one plane with a canvas texture that is redrawn when the building's state changes.
import * as THREE from 'three';

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif', MONO = '"Consolas", "Menlo", monospace';

/** A flat display. facing: kit yaw in degrees (0 faces north). draw(ctx, w, h, state). */
export function makeDisplay(kit, { pos, size, facing = 0, px = [1024, 256], draw }) {
  const canvas = document.createElement('canvas'); canvas.width = px[0]; canvas.height = px[1];
  const ctx = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
  mesh.position.set(pos[0], pos[1], pos[2]); mesh.rotation.y = (facing * Math.PI) / 180 + Math.PI; mesh.name = 'control:display';
  kit.core.dynamic.add(mesh);
  let state = null;
  return {
    mesh,
    set(next) { if (next === state) return; state = next; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px[0], px[1]); draw(ctx, px[0], px[1], next); tex.needsUpdate = true; },
  };
}

const text = (x, t, px, py, size, color, o = {}) => { x.font = `${o.weight || 700} ${size}px ${o.mono ? MONO : FONT}`; x.textAlign = o.align || 'left'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(t, px, py); };
const panel = (x, X, Y, W, H, line, fill) => { x.fillStyle = fill; x.fillRect(X, Y, W, H); x.strokeStyle = line; x.lineWidth = 3; x.strokeRect(X + 1.5, Y + 1.5, W - 3, H - 3); };

/** The demand table as WARDEN sees it. The Breakwater row carries the misplaced decimal until it is corrected. */
function table(x, X, Y, W, H, calm, ink, dim, bad) {
  const rows = [['OLD TOWN', '612.5', '608.0'], ['PIER 9', '884.0', '871.5'], ['THE BREAKWATER', calm ? '4,130.0' : '41,300.0', '4,118.0'], ['FOUNDRY LANE', '1,205.5', '1,190.0'], ['KESSLER', '790.0', '802.5']];
  const rh = H / (rows.length + 1.4), c1 = X + W * 0.04, c2 = X + W * 0.7, c3 = X + W * 0.96;
  text(x, 'ZONE', c1, Y + rh * 0.6, rh * 0.42, dim); text(x, 'FRIDAY MW', c2, Y + rh * 0.6, rh * 0.42, dim, { align: 'right' }); text(x, 'LAST WEEK', c3, Y + rh * 0.6, rh * 0.42, dim, { align: 'right' });
  rows.forEach((r, i) => {
    const y = Y + rh * (i + 1.55), hot = i === 2 && !calm;
    if (hot) { x.fillStyle = 'rgba(255,60,40,0.22)'; x.fillRect(X + W * 0.02, y - rh * 0.46, W * 0.96, rh * 0.92); }
    text(x, r[0], c1, y, rh * 0.52, hot ? bad : ink, { mono: true }); text(x, r[1], c2, y, rh * 0.56, hot ? bad : ink, { align: 'right', mono: true }); text(x, r[2], c3, y, rh * 0.5, dim, { align: 'right', mono: true });
  });
}

/** Operations video wall, 5 : 1. */
export function drawVideoWall(x, W, H, state) {
  const calm = state === 'calm';
  const bg = calm ? '#0b1114' : '#140404', line = calm ? '#3d5a5e' : '#7a1c12', ink = calm ? '#ffe9cf' : '#ff5a44', dim = calm ? '#8fa6a8' : '#a8392c', bad = '#ffd0c8';
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const pad = 14, w1 = W * 0.36, w2 = W * 0.3, w3 = W - w1 - w2 - pad * 4;
  // left: district status
  panel(x, pad, pad, w1, H - pad * 2, line, calm ? '#0f181b' : '#1c0606');
  text(x, 'WARDEN   GRID DEFENCE', pad * 3, pad + 44, 40, dim);
  text(x, calm ? 'THREAT LEVEL: NONE' : 'THREAT LEVEL: CRITICAL', pad * 3, pad + 128, 64, ink);
  text(x, calm ? 'ALL UNITS STANDING DOWN' : 'ALL UNITS: PROTECT THE GRID', pad * 3, pad + 212, 38, ink, { weight: 600 });
  text(x, calm ? 'CAUSE OF ALARM: ONE DECIMAL POINT. CORRECTED BY OPERATOR.' : 'CAUSE: DEMAND IS TEN TIMES SUPPLY. HOSTILE LOAD ASSUMED.', pad * 3, H - pad - 76, 25, dim, { weight: 600 });
  text(x, calm ? 'THANK YOU. I HAVE RECALCULATED.' : 'I AM SORRY FOR THE DISRUPTION. PLEASE REMAIN INDOORS.', pad * 3, H - pad - 36, 25, dim, { weight: 600 });
  // middle: the demand table
  const X2 = pad * 2 + w1; panel(x, X2, pad, w2, H - pad * 2, line, calm ? '#0f181b' : '#1c0606');
  text(x, 'DEMAND TABLE  V.2031-A', X2 + 24, pad + 34, 30, dim);
  table(x, X2 + 8, pad + 56, w2 - 16, H - pad * 2 - 70, calm, ink, dim, bad);
  // right: the restart clock and supply against demand
  const X3 = pad * 3 + w1 + w2; panel(x, X3, pad, w3, H - pad * 2, line, calm ? '#0f181b' : '#1c0606');
  text(x, calm ? 'DISTRICT RESTART' : 'DISTRICT RESTART AT', X3 + w3 / 2, pad + 40, 32, dim, { align: 'center' });
  text(x, calm ? 'COMPLETE' : '00:00', X3 + w3 / 2, pad + 122, calm ? 76 : 110, ink, { align: 'center', mono: !calm });
  const bx = X3 + 36, bw = w3 - 72, by = H - pad - 150;
  for (const [label, frac, y] of [['SUPPLY', calm ? 0.52 : 0.1, by], ['DEMAND', calm ? 0.5 : 1, by + 62]]) {
    text(x, label, bx, y, 24, dim); x.fillStyle = calm ? '#1d2c30' : '#2e0a08'; x.fillRect(bx, y + 16, bw, 22); x.fillStyle = ink; x.fillRect(bx, y + 16, bw * frac, 22);
  }
}

/** Board over the master console in the core hall, 6 : 1. */
export function drawCoreBoard(x, W, H, state) {
  const calm = state === 'calm', down = state === 'down';
  const bg = calm ? '#0b1114' : '#140404', ink = calm ? '#ffe9cf' : down ? '#ffb347' : '#ff5a44', dim = calm ? '#8fa6a8' : down ? '#a8762c' : '#a8392c';
  x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = dim; x.lineWidth = 4; x.strokeRect(4, 4, W - 8, H - 8);
  text(x, 'MASTER CONSOLE   DEMAND TABLE', W / 2, H * 0.3, H * 0.26, dim, { align: 'center' });
  text(x, calm ? 'TABLE CORRECTED   GRID NORMAL' : down ? 'GUARDIAN OFFLINE   CONSOLE UNLOCKED' : 'SEALED   CORE GUARDIAN ACTIVE', W / 2, H * 0.68, H * 0.34, ink, { align: 'center' });
}
