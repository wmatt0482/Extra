// GPU batches behind G.vfx: one draw call each for additive particles, alpha particles, beams and decals.
// Particles are simulated on the CPU in flat typed arrays (no per-frame allocation) and drawn as instanced,
// camera-facing quads. The base `position` attribute is all zeros on purpose: if a post pass draws the scene
// with an override material, these meshes collapse to nothing instead of showing stray quads.
import * as THREE from 'three';

const FOG_VERT = `
#ifdef USE_FOG
  varying float vFogDepth;
#endif`;
const FOG_FRAG_PARS = `
#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  float fogAmount() {
    #ifdef FOG_EXP2
      return 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      return smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  }
#else
  float fogAmount() { return 0.0; }
#endif`;
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

function quadGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}
const inst = (g, name, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
function finish(mesh, order) { mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; mesh.userData.vfx = true; return mesh; }

// particle record layout
const S = 22, PX = 0, VX = 3, AGE = 6, LIFE = 7, S0 = 8, S1 = 9, ROT = 10, ROTV = 11, FRAME = 12, CR = 13, CA = 16, DRAG = 17, GRAV = 18, STRETCH = 19, FLOOR = 20, FADE = 21;

/** Pooled billboard particles. `additive` picks the blend mode. */
export class ParticleBatch {
  constructor(max, atlas, additive, extra = 96) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * S); this.additive = additive; this.cap = max + extra; this.im = 0;
    const g = this.geometry = quadGeometry();
    this.aPos = inst(g, 'iPos', this.cap, 3); this.aVel = inst(g, 'iVel', this.cap, 4); this.aParam = inst(g, 'iParam', this.cap, 3); this.aColor = inst(g, 'iColor', this.cap, 4);
    g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uAmbient: { value: new THREE.Color(1, 1, 1) } }]),
      vertexShader: `
        attribute vec2 corner; attribute vec3 iPos; attribute vec4 iVel; attribute vec3 iParam; attribute vec4 iColor;
        varying vec2 vUv; varying vec4 vColor; ${FOG_VERT}
        void main() {
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          vec2 offs;
          if (iVel.w > 0.0) {
            vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz; float l = length(vv.xy);
            vec2 d = l > 1e-4 ? vv.xy / l : vec2(1.0, 0.0);
            offs = d * corner.x * (iParam.x + l * iVel.w) + vec2(-d.y, d.x) * corner.y * iParam.x;
          } else {
            float c = cos(iParam.y), s = sin(iParam.y);
            offs = vec2(corner.x * c - corner.y * s, corner.x * s + corner.y * c) * iParam.x;
          }
          mv.xy += offs;
          gl_Position = projectionMatrix * mv;
          float f = floor(iParam.z + 0.5);
          vUv = (vec2(mod(f, 4.0), 3.0 - floor(f / 4.0)) + clamp(corner + 0.5, 0.012, 0.988)) * 0.25;
          vColor = iColor;
          #ifdef USE_FOG
            vFogDepth = -mv.z;
          #endif
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 uAmbient; varying vec2 vUv; varying vec4 vColor; ${FOG_FRAG_PARS}
        void main() {
          vec4 t = texture2D(map, vUv);
          float fog = fogAmount();
          ${additive
            ? 'gl_FragColor = vec4(t.rgb * vColor.rgb * (t.a * vColor.a * (1.0 - fog)), 1.0);'
            : `vec3 c = t.rgb * vColor.rgb * uAmbient;
          #ifdef USE_FOG
            c = mix(c, fogColor, fog);
          #endif
          gl_FragColor = vec4(c, t.a * vColor.a);`}
          ${OUT}
        }`,
      transparent: true, depthWrite: false, depthTest: true, fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.material.uniforms.map.value = atlas;
    this.mesh = finish(new THREE.Mesh(g, this.material), additive ? 22 : 20);
  }
  /**
   * Spawn one particle. Colour is linear RGB (values above 1 bloom on the additive batch).
   * floorY: bounce plane, or -1e9 for none. fade: alpha = a * (1 - t^fade).
   */
  emit(x, y, z, vx, vy, vz, life, s0, s1, frame, r, g, b, a, drag = 0, grav = 0, stretch = 0, rotV = 0, floorY = -1e9, fade = 1) {
    let i = this.n;
    if (i >= this.max) i = (Math.random() * this.max) | 0; else this.n++;
    const d = this.d, o = i * S;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + AGE] = 0; d[o + LIFE] = life; d[o + S0] = s0; d[o + S1] = s1; d[o + ROT] = Math.random() * 6.283; d[o + ROTV] = rotV; d[o + FRAME] = frame;
    d[o + CR] = r; d[o + CR + 1] = g; d[o + CR + 2] = b; d[o + CA] = a; d[o + DRAG] = drag; d[o + GRAV] = grav; d[o + STRETCH] = stretch; d[o + FLOOR] = floorY; d[o + FADE] = fade;
  }
  update(dt) {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const o = i * S;
      d[o + AGE] += dt;
      if (d[o + AGE] >= d[o + LIFE]) { this.n--; if (i < this.n) d.copyWithin(o, this.n * S, this.n * S + S); i--; continue; }
      const k = Math.max(0, 1 - d[o + DRAG] * dt);
      d[o + 3] *= k; d[o + 4] = d[o + 4] * k - d[o + GRAV] * dt; d[o + 5] *= k;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (d[o + 1] < d[o + FLOOR]) { d[o + 1] = d[o + FLOOR]; d[o + 4] *= -0.38; d[o + 3] *= 0.6; d[o + 5] *= 0.6; d[o + ROTV] *= 0.5; }
      d[o + ROT] += d[o + ROTV] * dt;
    }
  }
  /** One-frame particle (projectile glows). Call between update() and write(). */
  immediate(x, y, z, size, frame, r, g, b, a) {
    if (this.im >= this.cap - this.max) return;
    const j = this.max + this.im++, p = this.aPos.array, v = this.aVel.array, q = this.aParam.array, c = this.aColor.array;
    p[j * 3] = x; p[j * 3 + 1] = y; p[j * 3 + 2] = z; v[j * 4 + 3] = 0; q[j * 3] = size; q[j * 3 + 1] = 0; q[j * 3 + 2] = frame;
    c[j * 4] = r; c[j * 4 + 1] = g; c[j * 4 + 2] = b; c[j * 4 + 3] = a;
  }
  /** Fill the instance buffers. Returns the number of instances drawn. */
  write() {
    const d = this.d, p = this.aPos.array, v = this.aVel.array, q = this.aParam.array, c = this.aColor.array, n = this.n;
    for (let i = 0; i < n; i++) {
      const o = i * S, t = d[o + AGE] / d[o + LIFE], e = 1 - (1 - t) * (1 - t);
      p[i * 3] = d[o]; p[i * 3 + 1] = d[o + 1]; p[i * 3 + 2] = d[o + 2];
      v[i * 4] = d[o + 3]; v[i * 4 + 1] = d[o + 4]; v[i * 4 + 2] = d[o + 5]; v[i * 4 + 3] = d[o + STRETCH];
      q[i * 3] = d[o + S0] + (d[o + S1] - d[o + S0]) * e; q[i * 3 + 1] = d[o + ROT]; q[i * 3 + 2] = d[o + FRAME];
      const f = d[o + FADE];
      c[i * 4] = d[o + CR]; c[i * 4 + 1] = d[o + CR + 1]; c[i * 4 + 2] = d[o + CR + 2];
      c[i * 4 + 3] = d[o + CA] * (f === 1 ? 1 - t : 1 - Math.pow(t, f)) * Math.min(1, d[o + AGE] * 40 + 0.4);
    }
    // immediates were written after `max`; pack them behind the live particles
    if (this.im && n < this.max) {
      const m = this.max;
      p.copyWithin(n * 3, m * 3, (m + this.im) * 3); v.copyWithin(n * 4, m * 4, (m + this.im) * 4); q.copyWithin(n * 3, m * 3, (m + this.im) * 3); c.copyWithin(n * 4, m * 4, (m + this.im) * 4);
    }
    const count = n + this.im; this.im = 0;
    if (count || this.geometry.instanceCount) { this.aPos.needsUpdate = this.aVel.needsUpdate = this.aParam.needsUpdate = this.aColor.needsUpdate = true; }
    this.geometry.instanceCount = count; this.mesh.visible = count > 0;
    return count;
  }
  clear() { this.n = 0; this.im = 0; this.geometry.instanceCount = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

/** Camera-facing energy beams between two points (tracers, arcs, rails). Rebuilt every frame. */
export class BeamBatch {
  constructor(max) {
    this.max = max; this.n = 0;
    const g = this.geometry = quadGeometry();
    this.aA = inst(g, 'iA', max, 3); this.aB = inst(g, 'iB', max, 3); this.aColor = inst(g, 'iColor', max, 4); this.aWidth = inst(g, 'iWidth', max, 2);
    g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `
        attribute vec2 corner; attribute vec3 iA; attribute vec3 iB; attribute vec4 iColor; attribute vec2 iWidth;
        varying vec2 vUv; varying vec4 vColor; varying float vTaper; ${FOG_VERT}
        void main() {
          vec3 a = (viewMatrix * vec4(iA, 1.0)).xyz, b = (viewMatrix * vec4(iB, 1.0)).xyz;
          vec3 p = mix(a, b, corner.x + 0.5), dir = b - a;
          vec3 side = cross(dir, p); float l = length(side);
          side = l > 1e-6 ? side / l : vec3(0.0, 1.0, 0.0);
          // keep distant bolts at least about a pixel wide
          float w = max(iWidth.x, -p.z * 0.0011); vTaper = iWidth.y;
          p += side * corner.y * w;
          gl_Position = projectionMatrix * vec4(p, 1.0);
          vUv = corner + 0.5; vColor = iColor;
          #ifdef USE_FOG
            vFogDepth = -p.z;
          #endif
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec4 vColor; varying float vTaper; ${FOG_FRAG_PARS}
        void main() {
          float y = abs(vUv.y * 2.0 - 1.0);
          float halo = exp(-y * y * 7.0), core = exp(-y * y * 90.0);
          float ends = mix(1.0, smoothstep(0.0, 0.7, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x)), vTaper);
          vec3 c = vColor.rgb * halo * 0.9 + mix(vColor.rgb, vec3(1.0), 0.75) * core * 2.2;
          gl_FragColor = vec4(c * (ends * vColor.a * (1.0 - fogAmount())), 1.0);
          ${OUT}
        }`,
      transparent: true, depthWrite: false, fog: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = finish(new THREE.Mesh(g, this.material), 23);
  }
  begin() { this.n = 0; }
  /** taper 1 fades the tail (a) and rounds the head (b): flying bolts. 0 draws a solid segment. */
  push(ax, ay, az, bx, by, bz, r, g, b, a, width, taper = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, A = this.aA.array, B = this.aB.array, C = this.aColor.array;
    A[i * 3] = ax; A[i * 3 + 1] = ay; A[i * 3 + 2] = az; B[i * 3] = bx; B[i * 3 + 1] = by; B[i * 3 + 2] = bz;
    C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a; this.aWidth.array[i * 2] = width; this.aWidth.array[i * 2 + 1] = taper;
  }
  end() {
    if (this.n || this.geometry.instanceCount) { this.aA.needsUpdate = this.aB.needsUpdate = this.aColor.needsUpdate = this.aWidth.needsUpdate = true; }
    this.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

/** Surface-aligned marks in a ring buffer: scorches with a cooling glow, cracks, and expanding ground rings. */
export class DecalBatch {
  constructor(max, atlas) {
    this.max = max; this.next = 0; this.live = 0;
    // record: pos3 normal3 roll size frame heat alpha age life grow r g b cool
    this.S = 17; this.d = new Float32Array(max * this.S);
    const g = this.geometry = quadGeometry();
    this.aPos = inst(g, 'iPos', max, 3); this.aNormal = inst(g, 'iNormal', max, 4); this.aParam = inst(g, 'iParam', max, 4); this.aGlow = inst(g, 'iGlow', max, 3);
    g.instanceCount = max;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uAmbient: { value: new THREE.Color(1, 1, 1) } }]),
      vertexShader: `
        attribute vec2 corner; attribute vec3 iPos; attribute vec4 iNormal; attribute vec4 iParam; attribute vec3 iGlow;
        varying vec2 vUv; varying vec2 vLocal; varying vec3 vGlow; varying vec3 vParam; ${FOG_VERT}
        void main() {
          vec3 n = iNormal.xyz;
          vec3 t = normalize(abs(n.y) > 0.95 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(vec3(0.0, 1.0, 0.0), n)), b = cross(n, t);
          float c = cos(iNormal.w), s = sin(iNormal.w);
          vec3 wp = iPos + ((t * c + b * s) * corner.x + (b * c - t * s) * corner.y) * iParam.x + n * 0.014;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          float f = max(iParam.y, 0.0);
          vUv = (vec2(mod(f, 2.0), 1.0 - floor(f / 2.0)) + clamp(corner + 0.5, 0.01, 0.99)) * 0.5;
          vLocal = corner * 2.0; vGlow = iGlow; vParam = iParam.yzw;
          #ifdef USE_FOG
            vFogDepth = -mv.z;
          #endif
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 uAmbient; varying vec2 vUv; varying vec2 vLocal; varying vec3 vGlow; varying vec3 vParam; ${FOG_FRAG_PARS}
        void main() {
          float d = length(vLocal), heat = vParam.y, alpha = 0.0; vec3 col = vec3(0.0), glow;
          if (vParam.x < -0.5) {                         // expanding ring
            float ring = exp(-pow((d - 0.82) * 11.0, 2.0)) + 0.25 * exp(-pow((d - 0.6) * 4.0, 2.0)) * step(d, 0.82);
            glow = vGlow * ring * heat;
          } else {
            vec4 t = texture2D(map, vUv);
            alpha = t.a * vParam.z; col = t.rgb * uAmbient * alpha;
            glow = vGlow * heat * (exp(-d * d * 22.0) * 2.4 + exp(-pow((d - 0.3) * 7.0, 2.0)) * 0.55);
          }
          float k = 1.0 - fogAmount();
          gl_FragColor = vec4((col + glow) * k, alpha * k);
          ${OUT}
        }`,
      transparent: true, depthWrite: false, fog: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    this.material.uniforms.map.value = atlas;
    this.mesh = finish(new THREE.Mesh(g, this.material), 4);
    this.mesh.visible = false; this.dirty = false;
  }
  /** frame < 0 draws an expanding ring instead of an atlas mark. */
  add(x, y, z, nx, ny, nz, size, frame, heat, alpha, life, r, g, b, grow = 0) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    const d = this.d, o = i * this.S;
    if (d[o + 12] <= 0) this.live++;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz; d[o + 6] = Math.random() * 6.283;
    d[o + 7] = size; d[o + 8] = frame; d[o + 9] = heat; d[o + 10] = alpha; d[o + 11] = 0; d[o + 12] = life; d[o + 13] = grow; d[o + 14] = r; d[o + 15] = g; d[o + 16] = b;
    this.dirty = true;
    return i;
  }
  update(dt) {
    if (!this.live && !this.dirty) return;
    const d = this.d, S = this.S, P = this.aPos.array, N = this.aNormal.array, Q = this.aParam.array, C = this.aGlow.array;
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      const o = i * S;
      if (d[o + 12] <= 0) { Q[i * 4] = 0; continue; }
      d[o + 11] += dt;
      const t = d[o + 11] / d[o + 12];
      if (t >= 1) { d[o + 12] = 0; Q[i * 4] = 0; continue; }
      live++;
      const ring = d[o + 8] < 0;
      if (ring) d[o + 7] += d[o + 13] * dt * (1 - t * 0.6); else d[o + 9] *= Math.max(0, 1 - 2.4 * dt);
      P[i * 3] = d[o]; P[i * 3 + 1] = d[o + 1]; P[i * 3 + 2] = d[o + 2];
      N[i * 4] = d[o + 3]; N[i * 4 + 1] = d[o + 4]; N[i * 4 + 2] = d[o + 5]; N[i * 4 + 3] = d[o + 6];
      Q[i * 4] = d[o + 7]; Q[i * 4 + 1] = d[o + 8]; Q[i * 4 + 2] = ring ? d[o + 9] * (1 - t) * (1 - t) : d[o + 9]; Q[i * 4 + 3] = d[o + 10] * Math.min(1, (1 - t) * 5);
      C[i * 3] = d[o + 14]; C[i * 3 + 1] = d[o + 15]; C[i * 3 + 2] = d[o + 16];
    }
    this.live = live; this.dirty = false;
    this.aPos.needsUpdate = this.aNormal.needsUpdate = this.aParam.needsUpdate = this.aGlow.needsUpdate = true;
    this.mesh.visible = live > 0;
  }
  clear() { for (let i = 0; i < this.max; i++) this.d[i * this.S + 12] = 0; this.live = 0; this.dirty = true; this.update(0); }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
