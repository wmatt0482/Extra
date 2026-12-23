// ROBOTS encrypted shield: a hex-celled shell (a Goldberg sphere) with scrolling cipher glyphs. One draw
// call. Every cell is its own little hexagon, so the shell can shatter cleanly into shards and knit itself
// back together from the ground up. Geometry is shared; each shield owns only its material (uniforms).
import * as THREE from 'three';
import { SHIELD } from './materials.js';

let shared = null;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _o = new THREE.Vector3(), _d = new THREE.Vector3();

/** Unit-sphere hex shell: per vertex aCell (cell centre), aSeed (4 randoms), aEdge (0 centre, 1 rim). */
function shellGeometry() {
  const ico = new THREE.IcosahedronGeometry(1, 5), p = ico.attributes.position, tris = p.count / 3;
  const ids = new Map(), verts = [], adj = [], key = (x, y, z) => Math.round(x * 1e4) + '_' + Math.round(y * 1e4) + '_' + Math.round(z * 1e4);
  const cent = [];
  for (let t = 0; t < tris; t++) {
    const c = new THREE.Vector3();
    for (let k = 0; k < 3; k++) {
      const i = t * 3 + k, x = p.getX(i), y = p.getY(i), z = p.getZ(i), kk = key(x, y, z);
      let id = ids.get(kk);
      if (id === undefined) { id = verts.length; ids.set(kk, id); verts.push(new THREE.Vector3(x, y, z).normalize()); adj.push([]); }
      adj[id].push(t); c.x += x; c.y += y; c.z += z;
    }
    cent.push(c.normalize());
  }
  ico.dispose();
  const P = [], C = [], S = [], E = [];
  let seed = 12345; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ref = new THREE.Vector3();
  for (let v = 0; v < verts.length; v++) {
    const n = verts[v], ring = adj[v];
    // sort the surrounding triangle centres around the cell normal
    a.set(0, 1, 0); if (Math.abs(n.y) > 0.9) a.set(1, 0, 0);
    ref.crossVectors(n, a).normalize(); b.crossVectors(n, ref);
    const pts = ring.map((t) => ({ c: cent[t], ang: Math.atan2(cent[t].dot(b), cent[t].dot(ref)) })).sort((x, y) => x.ang - y.ang);
    const s = [rnd(), rnd(), rnd(), rnd()];
    for (let k = 0; k < pts.length; k++) {
      const c0 = pts[k].c, c1 = pts[(k + 1) % pts.length].c;
      P.push(n.x, n.y, n.z, c0.x, c0.y, c0.z, c1.x, c1.y, c1.z);
      for (let q = 0; q < 3; q++) { C.push(n.x, n.y, n.z); S.push(s[0], s[1], s[2], s[3]); }
      E.push(0, 1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
  return g;
}

const VERT = /* glsl */`
uniform float uTime, uForm, uBreak;
attribute vec3 aCell; attribute vec4 aSeed; attribute float aEdge;
varying vec3 vLocal, vNormalV, vViewPos; varying float vEdge, vFade, vRand, vForm;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
vec3 spin(vec3 v, vec3 axis, float ang) { float s = sin(ang), c = cos(ang); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
void main() {
  float h = aCell.y * 0.5 + 0.5;
  float f = clamp((uForm - (h * 0.6 + aSeed.x * 0.15)) / 0.25, 0.0, 1.0);          // knit: bottom to top
  float fs = f * f * (3.0 - 2.0 * f);
  float bt = clamp((uBreak - aSeed.y * 0.18) / 0.82, 0.0, 1.0);                    // shatter
  vec3 off = position - aCell;
  vec3 axis = normalize(aSeed.yzw - 0.5 + vec3(0.001));
  off = spin(off, axis, bt * (3.0 + 9.0 * aSeed.z)) * (1.0 - bt * 0.55) * (0.15 + 0.85 * fs) * (1.0 - 0.06 * step(0.5, aEdge));
  vec3 centre = aCell * (1.0 + (1.0 - fs) * 0.22 + bt * (0.25 + 0.9 * aSeed.w) * (2.0 - bt));
  centre.y -= bt * bt * 0.35;
  vec3 p = centre + off;
  vLocal = position; vEdge = aEdge; vRand = aSeed.x; vForm = fs;
  vFade = fs * (1.0 - bt) * (1.0 - bt);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vNormalV = normalize(normalMatrix * aCell); vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  vec4 mvPosition = mv;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime, uBreak, uForm, uPower; uniform vec3 uColor, uCrack; uniform vec4 uHit; uniform sampler2D uGlyphs;
varying vec3 vLocal, vNormalV, vViewPos; varying float vEdge, vFade, vRand, vForm;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  #include <logdepthbuf_fragment>
  if (vFade < 0.004) discard;
  vec3 N = normalize(vNormalV), V = normalize(vViewPos);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  float rim = smoothstep(0.86, 0.985, vEdge);
  // cipher rain in cylindrical coordinates
  float ang = atan(vLocal.z, vLocal.x) / 6.2831853 + 0.5;
  vec2 g = vec2(ang * 44.0, vLocal.y * 11.0);
  float col = floor(g.x), sp = 0.6 + 1.6 * hash(vec2(col, 7.0));
  g.y += uTime * sp + hash(vec2(col, 3.0)) * 20.0;
  vec2 cell = floor(g), f = fract(g);
  float tick = floor(uTime * (1.5 + 3.0 * hash(cell)) + hash(cell.yx) * 9.0);
  float id = floor(hash(cell + tick * 0.37) * 64.0);
  vec2 guv = (vec2(mod(id, 8.0), floor(id / 8.0)) + vec2(f.x, 1.0 - f.y) * vec2(0.86, 0.9) + vec2(0.07, 0.05)) / 8.0;
  float glyph = texture2D(uGlyphs, guv).r;
  float head = fract(g.y * 0.09 - uTime * 0.11 * sp + hash(vec2(col, 11.0)));
  float lane = step(0.45, hash(vec2(col, 19.0)));
  float rain = glyph * lane * (0.12 + 0.88 * pow(head, 5.0)) * (1.0 - smoothstep(0.75, 1.0, abs(vLocal.y)));
  // slow sweep band and per-cell shimmer
  float sweep = smoothstep(0.12, 0.0, abs(fract(vLocal.y * 0.5 - uTime * 0.13) - 0.5) - 0.02);
  float cellFlick = step(0.985, hash(vec2(floor(vRand * 997.0), floor(uTime * 9.0))));
  // impact ripple (uHit.xyz on the unit shell, uHit.w = age in seconds)
  float hd = distance(normalize(vLocal), uHit.xyz), age = uHit.w;
  float ripple = age < 1.2 ? smoothstep(0.16, 0.0, abs(hd - age * 1.9)) * (1.0 - age / 1.2) + smoothstep(0.5, 0.0, hd) * max(0.0, 1.0 - age * 3.0) : 0.0;
  float fres3 = fres * fres;
  float a = 0.012 + fres3 * 0.5 + rim * (0.2 + 0.5 * fres) + rain * 0.6 + sweep * 0.05 + cellFlick * 0.22 + ripple * 1.3;
  a *= uPower * vFade * (gl_FrontFacing ? 1.0 : 0.3);
  float hot = clamp(uBreak * 2.2, 0.0, 1.0) + (1.0 - vForm) * 0.7 + ripple * 0.6 + rain * 0.25;
  vec3 c = mix(uColor, uCrack, clamp(hot, 0.0, 1.0) * 0.8) * (1.0 + rim * 0.6 + uBreak * 2.0);
  gl_FragColor = vec4(c * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * Create a shield shell.
 * @param {object} lib material library (for the glyph sheet)
 * @param {{ radii: number[], center: number[] }} o ellipsoid in the robot's root space
 * @returns {{ mesh, up, set(on), hit(worldPoint), update(dt), raycast(origin, dir, max) -> distance|-1, dispose() }}
 */
export function createShield(lib, o) {
  shared ||= shellGeometry();
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uForm: { value: 0 }, uBreak: { value: 0 }, uPower: { value: 1 }, uHit: { value: new THREE.Vector4(0, 1, 0, 9) },
      uColor: { value: SHIELD.color.clone() }, uCrack: { value: SHIELD.crack.clone() }, uGlyphs: { value: null },
    }]),
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  material.forceSinglePass = true; material.uniforms.uGlyphs.value = lib.glyphSheet(); material.name = 'zh_robot_shield';
  const mesh = new THREE.Mesh(shared, material);
  mesh.scale.set(o.radii[0], o.radii[1], o.radii[2]); mesh.position.set(o.center[0], o.center[1], o.center[2]);
  mesh.renderOrder = 5; mesh.visible = false; mesh.name = 'shield'; mesh.frustumCulled = true;
  const u = material.uniforms;
  let up = false, form = 0, brk = 0, breaking = false;
  return {
    mesh,
    get up() { return up; },
    /** Raise (re-form from the ground up) or drop (shatter) the shell. */
    set(on) {
      if (on === up) return;
      up = on;
      if (on) { breaking = false; brk = 0; form = Math.min(form, 0.0); mesh.visible = true; }
      else { breaking = true; brk = 0; }
    },
    /** Ripple from a world-space impact point. */
    hit(point) {
      mesh.updateWorldMatrix(true, false); _v.copy(point).applyMatrix4(_m.copy(mesh.matrixWorld).invert()).normalize();
      u.uHit.value.set(_v.x, _v.y, _v.z, 0);
    },
    update(dt) {
      if (!mesh.visible) return;
      u.uTime.value += dt; u.uHit.value.w += dt;
      if (breaking) { brk += dt / 0.75; form = 1; if (brk >= 1) { breaking = false; mesh.visible = false; form = 0; brk = 0; } }
      else if (form < 1) form = Math.min(1, form + dt / 0.9);
      u.uForm.value = form; u.uBreak.value = brk;
    },
    /** Distance along a world ray to the shell (from outside), or -1. */
    raycast(origin, dir, max) {
      mesh.updateWorldMatrix(true, false); _m.copy(mesh.matrixWorld).invert();
      _o.copy(origin).applyMatrix4(_m); _d.copy(dir).transformDirection(_m);          // unit sphere space (direction renormalised)
      const b = -_o.dot(_d), c = _o.lengthSq() - 1, disc = b * b - c;
      if (disc < 0 || c < 0) return -1;
      const t = b - Math.sqrt(disc); if (t < 0) return -1;
      _o.addScaledVector(_d, t).applyMatrix4(mesh.matrixWorld);
      const d = _o.distanceTo(origin);
      return d <= max ? d : -1;
    },
    dispose() { mesh.removeFromParent(); material.dispose(); },
  };
}
