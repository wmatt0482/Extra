// WARDEN PRIME: the warnings painted on the floor. One shader draws circles, lanes, wedges and the hall's floor
// sectors as signed-distance shapes in metres: a bright rim, a hatch that fills as the attack comes in, and a hard
// flash at the moment it lands. Shape and fill carry the message, so it reads without colour.
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vP;
uniform vec2 uSize; uniform float uShape;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vP = uShape > 0.5 && uShape < 1.5 ? vec2(position.x * uSize.x, (0.5 - position.z) * uSize.y) : vec2(position.x, -position.z) * uSize;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform vec2 uSize; uniform float uShape, uProg, uAlpha, uTime, uFlash, uHalf, uInner, uDir, uSwept; uniform vec3 uColor; uniform float uSec[8];
varying vec2 vP;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
float band(float d, float w) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - a, w + a, abs(d)); }
void main() {
  #include <logdepthbuf_fragment>
  float a = 0.0, hot = 0.0, r = length(vP), R = uSize.x * 0.5, px = fwidth(vP.x) + fwidth(vP.y);
  if (uShape < 0.5) {                                               // circle: closing ring over a radial hatch
    if (r > R) discard;
    float edge = R - r, spin = atan(vP.y, vP.x);
    a = band(edge - 0.07, 0.07) * 0.95;
    a += band(r - R * uProg, 0.05) * 0.8;
    a += step(r, R * uProg) * (0.13 + 0.1 * step(0.5, fract(spin * 3.8197 + r * 0.55 - uTime * 0.7)));
    a += band(edge - 0.3, 0.035) * step(0.35, fract(spin * 5.7296)) * 0.7;
    hot = uProg;
  } else if (uShape < 1.5) {                                        // lane: side rails, chevrons running down it
    float hw = uSize.x * 0.5, ed = hw - abs(vP.x), L = uSize.y;
    float ends = smoothstep(0.0, 0.8, vP.y) * (1.0 - smoothstep(L - 1.4, L, vP.y));
    a = band(ed - 0.05, 0.05) * 0.95;
    float ch = fract((vP.y - abs(vP.x) * 0.9) * 0.62 - uTime * (0.8 + 2.4 * uProg));
    a += smoothstep(0.0, 0.05, ch) * (1.0 - smoothstep(0.32, 0.36, ch)) * (0.14 + 0.42 * uProg);
    a += 0.05 + 0.16 * step(vP.y, L * uProg);
    a *= ends; hot = uProg;
  } else if (uShape < 2.5) {                                        // wedge: opens along +Y, arrows run the way the beam will cross
    float an = abs(atan(vP.x, vP.y)), side = (uHalf - an) * r;
    if (r > R || an > uHalf || r < uInner) discard;
    a = band(side - 0.06, 0.06) * 0.95 + band(R - r - 0.08, 0.08) * 0.6 + band(r - uInner, 0.06) * 0.6;
    float u = 0.5 - atan(vP.x, vP.y) * uDir / (2.0 * uHalf);          // 0 at the edge the beam starts from, 1 where it ends
    float v = abs(fract(r / 3.2) - 0.5) * 2.0, ar = fract(u * 4.0 + v * 0.55 - uTime * (0.5 + 1.1 * uProg));
    a += smoothstep(0.0, 0.05, ar) * (1.0 - smoothstep(0.34, 0.4, ar)) * (0.16 + 0.4 * uProg) * (1.0 - smoothstep(0.82, 0.96, v));
    a += 0.06 + 0.7 * uProg * pow(1.0 - u, 5.0);
    a *= 1.0 - 0.85 * (1.0 - smoothstep(uSwept - 0.05, uSwept, u)) * step(0.001, uSwept);     // ground the beam has already crossed goes quiet
    hot = uProg * (0.55 + 0.45 * (1.0 - u));
  } else {                                                          // the hall floor: eight sectors, each with its own charge
    if (r > R || r < uInner) discard;
    float an = atan(vP.x, vP.y) / 6.2831853; an = fract(an + 1.0) * 8.0;
    int k = int(floor(an)); float c = 0.0; for (int i = 0; i < 8; i++) if (i == k) c = uSec[i];
    if (c <= 0.001) discard;
    float f = fract(an), side = min(f, 1.0 - f) * r * 0.7853982, live = step(1.0, c), p = min(c, 1.0);
    a = band(side - 0.1, 0.08) * (0.7 + 0.3 * live) + band(R - r - 0.1, 0.1) * 0.7 + band(r - uInner - 0.05, 0.06) * 0.7;
    vec2 g = abs(fract(vP * 0.5) - 0.5);                             // grating pattern that fills outward
    float grid = smoothstep(0.47 - px * 0.5, 0.5, max(g.x, g.y)), front = uInner + (R - uInner) * p;
    a += step(r, front) * (0.09 + 0.35 * grid * p) + band(r - front, 0.08) * 0.7 * (1.0 - live);
    float blink = p > 0.7 ? step(0.5, fract(uTime * 6.0)) : 0.0;
    a += blink * 0.14 * (1.0 - live);
    float tk = floor(uTime * 16.0); vec2 q = vP * 0.55 + vec2(sin(tk * 1.7) * 3.0, cos(tk * 2.3) * 3.0);      // branching arcs, redrawn sixteen times a second
    q += vec2(sin(q.y * 2.3 + tk) + 0.5 * sin(q.y * 6.1 - tk * 1.3), sin(q.x * 2.1 - tk * 0.7) + 0.5 * sin(q.x * 5.3 + tk)) * 0.45;
    float l1 = abs(sin(q.x * 1.9 + sin(q.y * 1.3))), l2 = abs(sin(q.y * 1.7 + sin(q.x * 1.6 + 2.0)));
    float arc = smoothstep(0.1, 0.0, l1) + smoothstep(0.09, 0.0, l2) + 0.35 * (smoothstep(0.35, 0.0, l1) + smoothstep(0.35, 0.0, l2));
    a += live * (0.26 + 0.85 * arc);
    hot = max(p * 0.6, live * 0.85) + (live > 0.5 ? min(1.0, arc) * 0.6 : 0.0);
  }
  a = clamp(a + uFlash * 0.7, 0.0, 1.25) * uAlpha;
  vec3 c = uColor * (0.75 + 0.9 * hot) + vec3(1.0) * (uFlash * 1.2 + max(0.0, hot - 0.85) * 1.2);
  gl_FragColor = vec4(c * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const SHAPE = { circle: 0, lane: 1, wedge: 2, sectors: 3 };

/** @param {object} G game context. @returns the marker set; every marker lives in one pool and is reused. */
export function createMarkers(G) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const group = new THREE.Group(); group.name = 'boss-markers'; G.scene.add(group);
  const pool = [];
  function make() {
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uSize: { value: new THREE.Vector2(1, 1) }, uShape: { value: 0 }, uProg: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uFlash: { value: 0 },
        uHalf: { value: 0.5 }, uInner: { value: 0 }, uDir: { value: 1 }, uSwept: { value: 0 }, uColor: { value: new THREE.Color() }, uSec: { value: new Array(8).fill(0) },
      }]),
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    mat.forceSinglePass = true; mat.name = 'zh_boss_marker';
    const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 3; mesh.frustumCulled = false; group.add(mesh);
    const m = {
      mesh, u: mat.uniforms, live: false, fade: 0, out: 0, kind: 'circle',
      /** Progress 0..1 through the warning. */
      prog(p) { m.u.uProg.value = p; return m; },
      at(x, y, z, yaw = 0) { mesh.position.set(x, y + 0.05, z); mesh.rotation.y = yaw; return m; },
      size(x, y = x) { m.u.uSize.value.set(x, y); mesh.scale.set(x, 1, y); return m; },
      /** The attack lands: flash, then fade away. */
      land(sec = 0.35) { m.u.uFlash.value = 1; m.u.uProg.value = 1; m.out = sec; m.fade = sec; },
      /** Fade without the flash (attack called off). */
      drop(sec = 0.2) { if (m.live && !m.out) { m.out = sec; m.fade = sec; } },
    };
    pool.push(m); return m;
  }
  function take(kind, hex) {
    let m = pool.find((q) => !q.live) || make();
    m.live = true; m.fade = m.out = 0; m.kind = kind; m.u.uShape.value = SHAPE[kind]; m.u.uColor.value.setHex(hex); m.u.uAlpha.value = 0; m.u.uFlash.value = 0; m.u.uProg.value = 0; m.u.uTime.value = 0; m.u.uInner.value = 0; m.u.uDir.value = 1; m.u.uSwept.value = 0;
    m.mesh.visible = true; m.mesh.rotation.y = 0; return m;
  }
  return {
    group,
    /** A blast circle on the ground. */
    circle(x, y, z, r, hex) { return take('circle', hex).size(r * 2).at(x, y, z); },
    /** A strip starting at (x, z) and running `len` metres along `yaw` (0 = -Z). */
    lane(x, y, z, yaw, width, len, hex) { const m = take('lane', hex).size(width, len); return m.at(x - Math.sin(yaw) * len * 0.5, y, z - Math.cos(yaw) * len * 0.5, yaw); },
    /** Re-aim a lane from the same start point. */
    aimLane(m, x, y, z, yaw, len) { m.size(m.u.uSize.value.x, len); m.at(x - Math.sin(yaw) * len * 0.5, y, z - Math.cos(yaw) * len * 0.5, yaw); },
    /** A wedge opening along `yaw` with half angle `half`. `dir` 1: the beam starts at its right edge, -1: at its left. `m.u.uSwept` 0..1: how much of it has been crossed. */
    wedge(x, y, z, yaw, half, r, inner, hex, dir = 1) { const m = take('wedge', hex).size(r * 2).at(x, y, z, yaw); m.u.uHalf.value = half; m.u.uInner.value = inner; m.u.uDir.value = dir; return m; },
    /** The hall floor in eight sectors. `m.u.uSec.value[i]`: 0 off, 0..1 charging, above 1 live. */
    sectors(x, y, z, yaw, r, inner, hex) { const m = take('sectors', hex).size(r * 2).at(x, y, z, yaw); m.u.uInner.value = inner; m.u.uSec.value.fill(0); return m; },
    update(dt) {
      for (const m of pool) {
        if (!m.live) continue;
        m.u.uTime.value += dt; m.u.uFlash.value = Math.max(0, m.u.uFlash.value - dt * 4.5);
        if (m.out) { m.fade -= dt; m.u.uAlpha.value = Math.min(m.u.uAlpha.value, Math.max(0, m.fade / m.out)); if (m.fade <= 0) { m.live = false; m.mesh.visible = false; } }
        else m.u.uAlpha.value = Math.min(1, m.u.uAlpha.value + dt * 7);
      }
    },
    /** Live markers, for tests. */
    get live() { return pool.filter((m) => m.live).length; },
    clear() { for (const m of pool) { m.live = false; m.mesh.visible = false; } },
    dispose() { group.removeFromParent(); for (const m of pool) m.mesh.material.dispose(); pool.length = 0; geo.dispose(); },
  };
}
