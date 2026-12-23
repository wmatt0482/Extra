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

// ---- the monitors: one instanced mesh, one 1024 x 512 picture atlas -------------------------------------------------
// Four columns by four rows. The left half of the atlas is what WARDEN shows, the right half is the calm set.
const ROW = { cyan: 0, amber: 1, green: 2, white: 3 };
function drawAtlas(x, W, H) {
  const cw = W / 4, ch = H / 4;
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
    const calm = col > 1, v = col % 2, X = col * cw, Y = row * ch;
    const ink = calm ? ['#8fe0f2', '#ffc46a', '#7fe6a4', '#ffe9cf'][row] : ['#ff6a52', '#ff8a5c', '#ff5a44', '#ffb09f'][row], dim = calm ? 'rgba(150,200,210,0.4)' : 'rgba(255,90,68,0.42)', bg = calm ? '#0c171c' : '#1a0504';
    x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip(); x.translate(X, Y);
    x.fillStyle = bg; x.fillRect(0, 0, cw, ch); x.fillStyle = dim; x.fillRect(8, 8, cw - 16, 14);
    x.fillStyle = ink; x.font = `700 12px ${MONO}`; x.textBaseline = 'middle'; x.fillText(calm ? ['BUS LOAD', 'COOLANT', 'ACCESS', 'HELIX'][row] : ['HOSTILE LOAD', 'LOCKDOWN', 'PERIMETER', 'WARDEN'][row], 12, 15.5);
    x.strokeStyle = ink; x.lineWidth = 2.4;
    if (row === 0) {                                       // load curves
      for (let g = 0; g < 4; g++) { x.fillStyle = dim; x.fillRect(10, 38 + g * 22, cw - 20, 1); }
      x.beginPath(); for (let i = 0; i <= 40; i++) { const f = i / 40, y = calm ? 74 - Math.sin(f * 9 + v * 2) * 12 - f * 6 : 104 - Math.pow(f, 2.2 + v) * 66 - Math.sin(f * 30) * 3; if (i) x.lineTo(10 + f * (cw - 20), y); else x.moveTo(10, y); } x.stroke();
    } else if (row === 1) {                                // bars
      for (let i = 0; i < 9; i++) { const h = calm ? 26 + ((i * 37 + v * 19) % 23) : 48 + ((i * 29 + v * 11) % 30); x.fillStyle = i % 4 === 3 ? ink : dim; x.fillRect(14 + i * ((cw - 28) / 9), 116 - h, (cw - 28) / 9 - 6, h); }
    } else if (row === 2) {                                // status list
      for (let i = 0; i < 6; i++) { x.fillStyle = dim; x.fillRect(30, 32 + i * 15, 60 + ((i * 53 + v * 31) % 110), 6); x.fillStyle = ink; x.fillRect(12, 31 + i * 15, 10, 8); }
    } else {                                               // plan view with a ring: the core
      x.beginPath(); x.arc(cw * 0.32, 74, 34, 0, 7); x.stroke(); x.lineWidth = 1.4; x.beginPath(); x.arc(cw * 0.32, 74, 22, 0, 7); x.stroke(); x.fillStyle = ink; x.beginPath(); x.arc(cw * 0.32, 74, 8, 0, 7); x.fill();
      x.font = `700 ${calm ? 24 : 21}px ${FONT}`; x.fillText(calm ? 'STABLE' : 'SEALED', cw * 0.52, 62); x.fillStyle = dim; x.fillRect(cw * 0.52, 82, 86, 6); x.fillRect(cw * 0.52, 94, 58, 6);
    }
    x.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < ch; y += 3) x.fillRect(0, y, cw, 1);
    x.restore();
  }
}
/** Build every registered monitor face as one draw. Returns { set(calm) }. */
export function buildScreens(kit, faces) {
  if (!faces.length) return { set() {} };
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512; drawAtlas(canvas.getContext('2d'), 1024, 512);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(1, 1), n = faces.length * 2, cell = new Float32Array(n * 2), uCalm = { value: 0 };
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uCalm = uCalm; s.vertexShader = 'attribute vec2 aCell; uniform float uCalm;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = ( aCell + vec2( uCalm * 2.0, 0.0 ) + mix( vec2( 0.02 ), vec2( 0.98 ), uv ) ) * 0.25;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, n), q = new THREE.Matrix4(), t = new THREE.Matrix4(), col = new THREE.Color();
  faces.forEach((f, i) => {
    for (const s of [0, 1]) {                               // both sides of the thin box; the inner one is hidden in the housing
      const side = s ? -1 : 1, rot = f.axis === 0 ? side * Math.PI / 2 : f.axis === 2 ? (s ? Math.PI : 0) : 0;
      if (f.axis === 1) q.makeRotationX(-side * Math.PI / 2); else q.makeRotationY(rot);
      q.setPosition(f.axis === 0 ? side * 0.5 : 0, f.axis === 1 ? side * 0.5 : 0, f.axis === 2 ? side * 0.5 : 0);
      mesh.setMatrixAt(i * 2 + s, t.multiplyMatrices(f.m, q)); mesh.setColorAt(i * 2 + s, col.setScalar(0.75 + 0.5 * Math.min(1.4, f.k)));
      cell[(i * 2 + s) * 2] = (i * 7) % 2; cell[(i * 2 + s) * 2 + 1] = 3 - (ROW[f.kind] ?? 0);
    }
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  mesh.frustumCulled = false; mesh.name = 'control:screens'; kit.core.dynamic.add(mesh);
  return { set(calm) { uCalm.value = calm ? 1 : 0; } };
}
