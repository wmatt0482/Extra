// LIFE windows and doorways: people seen against the light. One instanced card per occupied window (a room glow, a
// curtain edge, a dark figure that shifts its weight) and one per open front door (a hall with a candle or a lamp in
// it). Two draw calls for the whole district. Lights go out when there is shooting nearby and come back later.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

const COLS = 4, ROWS = 3, CW = 256, CH = 384;

/** Red: how bright the room is. Green: the figure. Drawn once; cells 0..7 windows, 8..11 doorways. */
function atlas() {
  const cv = document.createElement('canvas'); cv.width = CW * COLS; cv.height = CH * ROWS; const c = cv.getContext('2d'), r = mulberry32(77); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
  const cell = (i, fn) => { c.save(); c.beginPath(); c.rect((i % COLS) * CW, Math.floor(i / COLS) * CH, CW, CH); c.clip(); c.translate((i % COLS) * CW, Math.floor(i / COLS) * CH); fn(); c.restore(); };
  const R = (v, a = 1) => `rgba(${Math.round(v * 255)},0,0,${a})`;
  const room = (lx, ly, lamp) => {                                 // back wall lit from (lx, ly), ceiling line, a picture, curtains
    c.fillStyle = R(0.16); c.fillRect(0, 0, CW, CH); const g = c.createRadialGradient(lx, ly, 6, lx, ly, 300); g.addColorStop(0, R(1)); g.addColorStop(0.16, R(0.72)); g.addColorStop(0.5, R(0.38)); g.addColorStop(1, R(0.1)); c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    c.fillStyle = R(0.12, 0.5); c.fillRect(0, 0, CW, 34); c.fillStyle = R(0.2, 0.55); c.fillRect(150 + r() * 40, 70, 46, 60); c.fillStyle = R(0.08, 0.7); c.fillRect(24, 250, 70, 140);
    if (lamp) { c.fillStyle = R(1); c.beginPath(); c.moveTo(lx - 22, ly + 14); c.lineTo(lx + 22, ly + 14); c.lineTo(lx + 13, ly - 20); c.lineTo(lx - 13, ly - 20); c.fill(); } else { c.fillStyle = R(1); c.beginPath(); c.ellipse(lx, ly, 5, 12, 0, 0, 7); c.fill(); }
    for (const s of [0, 1]) for (let k = 0; k < 6; k++) { const w = 7, x = s ? CW - (k + 1) * w : k * w; c.fillStyle = R(0.10 + 0.13 * ((k * 5) % 3) / 2 + 0.05 * k / 6, 0.92); c.fillRect(x, 0, w, CH); }
    c.fillStyle = R(0.05, 0.8); c.fillRect(CW / 2 - 3, 0, 6, CH); c.fillRect(0, CH * 0.5 - 3, CW, 6);                                  // glazing bars
  };
  // figures go to the green channel only
  const fig = (x, y, h, o = {}) => {                               // x, y of the feet line, h = height of a standing adult in pixels
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgb(0,255,0)'; c.strokeStyle = 'rgb(0,255,0)'; c.lineCap = 'round'; c.translate(x, y); const u = h / 100; c.scale(u * (o.flip ? -1 : 1), u); c.rotate(o.tilt || 0);
    c.beginPath(); c.ellipse(o.hx || 0, -92, 6.6, 8.6, 0, 0, 7); c.fill(); if (o.hair) { c.beginPath(); c.ellipse(o.hx || 0, -91, 8.8, 9.6, 0, 0, 7); c.fill(); c.fillRect(-8, -91, 16, 14); } if (o.bun) { c.beginPath(); c.arc((o.hx || 0) + 3, -102, 4, 0, 7); c.fill(); }
    c.fillRect(-3.2 + (o.hx || 0) * 0.6, -86, 6.4, 8); const w = o.w || 1; c.beginPath(); c.moveTo(-4, -81); c.bezierCurveTo(-15 * w, -79, -17 * w, -74, -17 * w, -64); c.lineTo(-14 * w, -30); c.lineTo(-14 * w, 10); c.lineTo(14 * w, 10); c.lineTo(14 * w, -30); c.lineTo(17 * w, -64); c.bezierCurveTo(17 * w, -74, 15 * w, -79, 4, -81); c.fill();
    c.lineWidth = 6.5; for (const a of o.arms || []) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[2], a[3]); c.lineTo(a[4], a[5]); c.stroke(); }
    c.restore();
  };
  const H = 320, F = CH + 70;
  cell(0, () => { room(196, 120, true); fig(118, F, H, { w: 0.95, arms: [[-16, -72, -20, -52, -13, -34], [16, -72, 20, -52, 13, -34]] }); });
  cell(1, () => { room(70, 150, false); fig(160, F, H * 0.96, { hair: true, w: 0.86, arms: [[14, -72, 24, -62, 30, -80], [-14, -72, -19, -52, -12, -36]] }); });       // holds the curtain back
  cell(2, () => { room(190, 96, true); fig(92, F, H, { w: 1.04, arms: [[16, -72, 22, -54, 12, -46]] }); fig(176, F + 6, H * 0.68, { w: 0.78 }); });                         // with a child
  cell(3, () => { room(128, 196, false); fig(104, F, H * 0.95, { bun: true, w: 0.88, arms: [[14, -72, 20, -56, 9, -60], [-14, -72, -19, -54, -8, -48]] }); });              // carries the candle
  cell(4, () => { room(64, 110, true); fig(150, F, H * 1.02, { w: 1.06, arms: [[-16, -70, -19, -53, 8, -56], [16, -70, 19, -53, -8, -51]] }); });                          // arms folded
  cell(5, () => { room(200, 170, false); fig(110, F + 14, H * 0.9, { hx: -5, w: 0.98, tilt: -0.05, arms: [[-15, -70, -22, -52, -16, -40]] }); });                          // elderly, leaning on the sill
  cell(6, () => { room(186, 130, true); fig(84, F, H * 0.98, { hair: true, w: 0.84 }); fig(150, F, H * 1.03, { w: 1.02, arms: [[-15, -70, -24, -58, -34, -62]] }); });      // two together
  cell(7, () => { room(80, 100, true); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgb(0,255,0)'; c.beginPath(); c.ellipse(168, CH - 22, 25, 36, 0, 0, 7); c.fill(); c.beginPath(); c.arc(166, CH - 64, 15, 0, 7); c.fill(); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(166 + s * 14, CH - 68); c.lineTo(166 + s * 12, CH - 88); c.lineTo(166 + s * 2, CH - 76); c.fill(); } c.restore(); });    // the cat waits too
  for (let i = 8; i < 12; i++) cell(i, () => {                      // a hallway: floor, far wall, stairs or coats, the open leaf at one side
    const left = i % 2, lamp = i > 9; c.fillStyle = R(0.13); c.fillRect(0, 0, CW, CH); const lx = left ? 150 : 104, ly = lamp ? 92 : 214, g = c.createRadialGradient(lx, ly, 4, lx, ly, 280); g.addColorStop(0, R(1)); g.addColorStop(0.14, R(0.66)); g.addColorStop(0.5, R(0.32)); g.addColorStop(1, R(0.08)); c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    c.fillStyle = R(0.07, 0.6); c.beginPath(); c.moveTo(0, CH); c.lineTo(66, 268); c.lineTo(190, 268); c.lineTo(CW, CH); c.fill(); c.strokeStyle = R(0.1, 0.8); c.lineWidth = 3; c.strokeRect(66, 44, 124, 224); c.beginPath(); c.moveTo(0, 0); c.lineTo(66, 44); c.moveTo(CW, 0); c.lineTo(190, 44); c.stroke();
    c.fillStyle = R(0.1, 0.75); for (let k = 0; k < 7; k++) c.fillRect(left ? 72 : 130, 262 - k * 17, 56, 8);                              // stairs going up
    for (const [x, w] of [[left ? 206 : 26, 16], [left ? 224 : 44, 13]]) { c.beginPath(); c.moveTo(x, 118); c.lineTo(x + w, 118); c.lineTo(x + w + 7, 206); c.lineTo(x - 7, 206); c.fill(); }     // coats on hooks
    c.fillStyle = R(0.05); c.beginPath(); if (left) { c.moveTo(0, 0); c.lineTo(30, 14); c.lineTo(30, CH - 40); c.lineTo(0, CH); } else { c.moveTo(CW, 0); c.lineTo(CW - 30, 14); c.lineTo(CW - 30, CH - 40); c.lineTo(CW, CH); } c.fill();
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

function material(map) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uTime: { value: 0 } }]), fog: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aInfo; attribute vec3 aTint; varying vec2 vUv; varying vec4 vInfo; varying vec3 vTint;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vInfo = aInfo; vTint = aTint; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    // aInfo: cell, phase, light 0..1, flicker 0..1
    fragmentShader: `uniform sampler2D map; uniform float uTime; varying vec2 vUv; varying vec4 vInfo; varying vec3 vTint;
      #include <fog_pars_fragment>
      vec2 at(vec2 u) { return (vec2(mod(vInfo.x, ${COLS}.0), ${ROWS - 1}.0 - floor(vInfo.x / ${COLS}.0)) + clamp(u, 0.006, 0.994)) / vec2(${COLS}.0, ${ROWS}.0); }
      void main() {
        float t = uTime + vInfo.y * 40.0; float sway = 0.022 * sin(t * 0.43) + 0.014 * sin(t * 1.07 + 2.0);
        float room = texture2D(map, at(vUv)).r, body = texture2D(map, at(vUv + vec2(sway * vUv.y, 0.0))).g;
        float fl = 1.0 - vInfo.w * (0.16 + 0.12 * sin(t * 9.1) * sin(t * 5.3) + 0.08 * sin(t * 17.0));
        vec3 dark = vec3(0.012, 0.014, 0.019), lit = vTint * room * fl;
        gl_FragColor = vec4(mix(dark * (0.6 + room), mix(lit, lit * 0.05 + dark, smoothstep(0.35, 0.65, body)), vInfo.z), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

const CANDLE = [0.85, 0.40, 0.13], LAMP = [0.56, 0.37, 0.20], _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** @param {object} L LIFE context (L.fronts, L.root) */
export function createWindows(G, L, { every = 6, doors = 10 } = {}) {
  const all = L.fronts?.windows || [], r = mulberry32(1903), pick = []; let lastB = -1, lastI = -9;
  all.forEach((w, i) => { const near = w.building === lastB && i - lastI < 3; if (!near && r() < 1.35 / every) { pick.push(w); lastB = w.building; lastI = i; } });
  const map = atlas(), quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0); quad.rotateY(Math.PI);             // faces -Z, stands on its lower edge
  const mk = (n, name) => { const g = quad.clone(), m = material(); m.uniforms.map.value = map; const info = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); info.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInfo', info); g.setAttribute('aTint', tint); const mesh = new THREE.InstancedMesh(g, m, Math.max(1, n)); mesh.count = n; mesh.frustumCulled = false; mesh.name = name; mesh.castShadow = false; mesh.raycast = () => {}; L.root.add(mesh); return { mesh, info, tint, m }; };
  const W = mk(pick.length, 'life:windows'), D = mk(doors, 'life:doorways'), set = (o, i, x, y, z, yaw, w, h) => { _q.setFromAxisAngle(UP, yaw); o.mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(w, h, 1))); };
  const st = pick.map((w, i) => ({ w, phase: r(), light: 0, dark: 0, rank: r(), i })), slots = Array.from({ length: doors }, () => ({ door: null, open: 0, want: 0 }));
  st.forEach((s, i) => { set(W, i, s.w.pos[0], s.w.pos[1], s.w.pos[2], s.w.yaw, s.w.w, s.w.h); W.info.setXYZW(i, Math.floor(r() * 8), s.phase, 0, 1); });
  let powered = () => false, turn = 0;
  const creak = (d, name) => { const c = G.camera?.position; if (!c || Math.hypot(c.x - d.pos[0], c.z - d.pos[2]) > 18) return; try { G.audio?.play?.(name, { pos: { x: d.pos[0], y: d.pos[1] + 1.1, z: d.pos[2] }, volume: 0.45 }); } catch { /* optional */ } };
  const colours = () => { st.forEach((s, i) => { const on = powered(s.w.zone), c = on ? LAMP : CANDLE, k = on ? 0.8 + s.rank * 0.5 : 0.55 + s.rank * 0.45; W.tint.setXYZ(i, c[0] * k, c[1] * k, c[2] * k); W.info.setW(i, on ? 0 : 1); }); W.tint.needsUpdate = W.info.needsUpdate = true; };
  const api = {
    count: pick.length, list: st, mesh: W.mesh, doorMesh: D.mesh,
    /** Story changed: candles or lamps. isOn(zone) says whether a zone has power. */
    resync(isOn) { powered = isOn; colours(); for (const s of st) s.dark = 0; },
    /** Lights out around a point for `seconds`. */
    hush(x, z, radius, seconds) { const r2 = radius * radius; for (const s of st) { const dx = s.w.pos[0] - x, dz = s.w.pos[2] - z; if (dx * dx + dz * dz < r2) s.dark = Math.max(s.dark, seconds + s.rank * 6); } },
    /** Ask for a door to stand open (call every frame while it should). @returns {boolean} false when all cards are in use */
    open(door) { let free = null; for (const k of slots) { if (k.door === door) { k.want = 1; return true; } if (!k.door) free = k; } if (!free) return false; creak(door, 'door_swing_open'); free.door = door; free.open = 0; free.want = 1; const i = slots.indexOf(free); D.info.setXYZW(i, 8 + (door.index % 2) + (powered(door.zone) ? 2 : 0), (door.index * 0.37) % 1, 1, powered(door.zone) ? 0 : 0.8); const c = powered(door.zone) ? LAMP : CANDLE; D.tint.setXYZ(i, c[0], c[1], c[2]); D.info.needsUpdate = D.tint.needsUpdate = true; return true; },
    update(dt, now) {
      W.m.uniforms.uTime.value = D.m.uniforms.uTime.value = now; let ch = false;
      for (let k = 0; k < 24 && st.length; k++) { const s = st[(turn = (turn + 1) % st.length)], step = Math.min(1, (dt * st.length) / 24); if (s.dark > 0) s.dark -= step; const on = powered(s.w.zone), want = s.dark > 0 ? 0 : on || s.rank < 0.62 ? 1 : 0; if (Math.abs(want - s.light) > 0.01) { s.light += Math.sign(want - s.light) * Math.min(Math.abs(want - s.light), step * (want ? 1.4 : 4)); W.info.setZ(s.i, s.light); ch = true; } }
      if (ch) W.info.needsUpdate = true;
      let moved = false; for (let i = 0; i < slots.length; i++) { const k = slots[i]; if (!k.door) { if (k.open !== -1) { set(D, i, 0, -60, 0, 0, 0.001, 0.001); k.open = -1; moved = true; } continue; }
        const o0 = k.open; k.open = Math.max(0, Math.min(1, k.open + (k.want ? 1 : -1) * dt * 2.6)); k.want = 0; if (k.open !== o0) { const d = k.door, w = d.width * Math.max(0.02, k.open), e = (d.width - w) / 2, off = -d.depth + 0.014; set(D, i, d.pos[0] + d.nx * off - d.nz * e, d.pos[1] + 0.02, d.pos[2] + d.nz * off + d.nx * e, d.yaw, w, d.height); moved = true; } if (k.open <= 0) { creak(k.door, 'door_swing_close'); k.door = null; } }
      if (moved) D.mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const o of [W, D]) { o.mesh.geometry.dispose(); o.m.dispose(); o.mesh.removeFromParent(); o.mesh.dispose(); } quad.dispose(); map.dispose(); },
  };
  return api;
}
