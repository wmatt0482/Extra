// Kit runtime effects: the glow-sprite and ground-pool batches for every kit.light, the virtual-light
// hand-off to the graphics stream, flicker, the power-on sequence per zone, and the particle emitters.
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';

const FOG_FADE = `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb *= (1.0 - fogFactor * FOGK);
  #endif`;
const TAIL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aCorner; attribute float aSize; attribute float aOn; attribute vec3 aColor; varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); float dist = -mvPosition.z; float s = aSize * (1.0 + dist * 0.018);
        mvPosition.xy += aCorner * s; mvPosition.z += min(0.35, dist * 0.4); gl_Position = projectionMatrix * mvPosition; vUv = aCorner; vColor = aColor * aOn;
        #include <fog_vertex>
      }`,
    fragmentShader: `#define FOGK 0.72
      varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() { float d = length(vUv); float a = pow(max(0.0, 1.0 - d), 3.0) * 0.55 + pow(max(0.0, 1.0 - d * 4.0), 2.0) * 1.6;
        gl_FragColor = vec4(vColor * a, 1.0);
        ${FOG_FADE}
        ${TAIL} }`,
  });
}
function poolMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8,
    vertexShader: `attribute float aOn; attribute vec3 aColor; varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; vUv = uv * 2.0 - 1.0; vColor = aColor * aOn;
        #include <fog_vertex>
      }`,
    fragmentShader: `#define FOGK 1.0
      varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() { float d = length(vUv); float a = pow(max(0.0, 1.0 - d), 2.2);
        gl_FragColor = vec4(vColor * a, 1.0);
        ${FOG_FADE}
        ${TAIL} }`,
  });
}
function particleMaterial(additive) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec2 aCorner; attribute float aSize; attribute vec4 aColor; varying vec2 vUv; varying vec4 vColor;
      #include <fog_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); mvPosition.xy += aCorner * aSize; gl_Position = projectionMatrix * mvPosition; vUv = aCorner; vColor = aColor;
        #include <fog_vertex>
      }`,
    fragmentShader: `#define FOGK 0.8
      varying vec2 vUv; varying vec4 vColor;
      #include <fog_pars_fragment>
      void main() { float d = length(vUv); float a = smoothstep(1.0, 0.15, d) * vColor.a; if (a < 0.004) discard;
        ${additive ? 'gl_FragColor = vec4(vColor.rgb * a, 1.0);' + FOG_FADE : 'gl_FragColor = vec4(vColor.rgb, a);\n#include <fog_fragment>'}
        ${TAIL} }`,
  });
}

function particlePool(n, additive, root) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), corner = new Float32Array(n * 8), size = new Float32Array(n * 4), col = new Float32Array(n * 16), idx = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) { corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); }
  const aPos = new THREE.BufferAttribute(pos, 3), aSize = new THREE.BufferAttribute(size, 1), aCol = new THREE.BufferAttribute(col, 4);
  for (const a of [aPos, aSize, aCol]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos); g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2)); g.setAttribute('aSize', aSize); g.setAttribute('aColor', aCol); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(g, particleMaterial(additive)); mesh.frustumCulled = false; mesh.renderOrder = additive ? 12 : 11; mesh.name = 'kit:particles'; root.add(mesh);
  const P = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n), age: new Float32Array(n), life: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n), a: new Float32Array(n), grav: new Float32Array(n) };
  let count = 0;
  return {
    mesh,
    spawn(x, y, z, vx, vy, vz, life, s0, s1, r, gg, b, a, grav) { if (count >= n) return; const i = count++; P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.age[i] = 0; P.life[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.r[i] = r; P.g[i] = gg; P.b[i] = b; P.a[i] = a; P.grav[i] = grav; },
    update(dt) {
      let w = 0;
      for (let i = 0; i < count; i++) {
        const age = P.age[i] + dt; if (age >= P.life[i]) continue;
        const vy = P.vy[i] + P.grav[i] * dt, x = P.x[i] + P.vx[i] * dt, y = P.y[i] + vy * dt, z = P.z[i] + P.vz[i] * dt;
        if (w !== i) { P.vx[w] = P.vx[i]; P.vz[w] = P.vz[i]; P.life[w] = P.life[i]; P.s0[w] = P.s0[i]; P.s1[w] = P.s1[i]; P.r[w] = P.r[i]; P.g[w] = P.g[i]; P.b[w] = P.b[i]; P.a[w] = P.a[i]; P.grav[w] = P.grav[i]; }
        P.x[w] = x; P.y[w] = y; P.z[w] = z; P.vy[w] = vy; P.age[w] = age;
        const t = age / P.life[w], s = P.s0[w] + (P.s1[w] - P.s0[w]) * t, fade = Math.min(1, t * 6) * (1 - t) * P.a[w];
        for (let k = 0; k < 4; k++) { const o = (w * 4 + k); pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; size[o] = s; col[o * 4] = P.r[w]; col[o * 4 + 1] = P.g[w]; col[o * 4 + 2] = P.b[w]; col[o * 4 + 3] = fade; }
        w++;
      }
      count = w; g.setDrawRange(0, count * 6); mesh.visible = count > 0;
      if (count) { aPos.needsUpdate = true; aSize.needsUpdate = true; aCol.needsUpdate = true; }
    },
    get count() { return count; },
    dispose() { g.dispose(); mesh.material.dispose(); },
  };
}

export function createFx(core) {
  const G = core.G, lights = core.reg.lights, zones = new Map(), rnd = mulberry32(8181);
  let glow = null, pool = null, time = 0, naive = null, flickers = [], addPool = null, alphaPool = null, built = false;
  const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const zoneOf = (z) => { let s = zones.get(z); if (!s) zones.set(z, (s = { on: z === 'always', level: z === 'always' ? 1 : 0, anim: null, lights: [] })); return s; };

  function setLight(L, v) {
    if (L.v === v) return; L.v = v;
    if (L.gi >= 0) { const a = glow.geometry.attributes.aOn; for (let k = 0; k < 4; k++) a.array[L.gi * 4 + k] = v; a.needsUpdate = true; }
    if (L.pi >= 0) { const a = pool.geometry.attributes.aOn; for (let k = 0; k < 4; k++) a.array[L.pi * 4 + k] = v; a.needsUpdate = true; }
    if (L.handle) { L.handle.enabled = v > 0.02; L.handle.intensity = L.intensity * v; }
  }
  function flick(L) {
    switch (L.flicker) {
      case 'pulse': return 0.5 + 0.5 * Math.sin(time * 3.2 + L.seed * 6.28);
      case 'blink': return (time * 1.35 + L.seed) % 1 < 0.5 ? 1 : 0;
      case 'fire': return 0.7 + 0.3 * hash(Math.floor(time * 13) + L.seed * 91) * (0.6 + 0.4 * Math.sin(time * 7 + L.seed));
      case 'buzz': return 0.9 + 0.1 * Math.sin(time * 48 + L.seed * 9);
      case 'flicker': { const h = hash(Math.floor(time * 11) + L.seed * 57), slow = hash(Math.floor(time * 0.7) + L.seed * 13); return slow < 0.25 ? (h < 0.5 ? 0.08 : 0.9) : h < 0.1 ? 0.25 : 1; }
      default: return 1;
    }
  }

  const fx = {
    /** Build the glow and pool batches and hand virtual lights to the graphics stream. Call after physics is built. */
    build() {
      const ng = lights.filter((l) => l.glow > 0).length, np = lights.filter((l) => l.pool > 0).length;
      const mk = (n, withCorner) => {
        const g = new THREE.BufferGeometry(), idx = new Uint32Array(n * 6);
        for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
        const on = new THREE.BufferAttribute(new Float32Array(n * 4), 1); on.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aOn', on);
        if (withCorner) { g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array(n * 8), 2)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n * 4), 1)); } else g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 8), 2));
        g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
      };
      glow = new THREE.Mesh(mk(Math.max(1, ng), true), glowMaterial()); pool = new THREE.Mesh(mk(Math.max(1, np), false), poolMaterial());
      for (const m of [glow, pool]) { m.frustumCulled = false; m.matrixAutoUpdate = false; core.root.add(m); }
      glow.renderOrder = 10; pool.renderOrder = 4; glow.name = 'kit:glow'; pool.name = 'kit:pools';
      let gi = 0, pi = 0; const C = [-1, -1, 1, -1, 1, 1, -1, 1];
      const add = G.gfx?.lights?.add;
      for (const L of lights) {
        L.seed = rnd(); L.delay = rnd() * 1.3; L.v = -1; L.gi = -1; L.pi = -1; L.handle = null;
        zoneOf(L.zone).lights.push(L);
        if (L.glow > 0) {
          const a = glow.geometry.attributes; L.gi = gi;
          for (let k = 0; k < 4; k++) { a.position.setXYZ(gi * 4 + k, L.pos.x, L.pos.y, L.pos.z); a.aCorner.setXY(gi * 4 + k, C[k * 2], C[k * 2 + 1]); a.aSize.setX(gi * 4 + k, L.glow); a.aColor.setXYZ(gi * 4 + k, L.color.r, L.color.g, L.color.b); }
          gi++;
        }
        if (L.pool > 0) {
          const hit = G.physics?.groundAt?.(L.pos.x, L.pos.z, L.pos.y - 0.25, 16);
          if (hit) {
            let low = hit.y;                                     // over a doorstep the pool belongs on the pavement around it, not at step height over people's shoes
            for (let k = 0; k < 4; k++) { const g = G.physics.groundAt(L.pos.x + C[k * 2] * L.pool * 0.5, L.pos.z + C[k * 2 + 1] * L.pool * 0.5, L.pos.y - 0.25, 16); if (g && g.y < low && hit.y - g.y < 0.45) low = g.y; }
            const a = pool.geometry.attributes, y = low + 0.035, r = L.pool, k0 = 0.42; L.pi = pi;
            const P = [[-r, r], [r, r], [r, -r], [-r, -r]], U = [0, 0, 1, 0, 1, 1, 0, 1];
            for (let k = 0; k < 4; k++) { a.position.setXYZ(pi * 4 + k, L.pos.x + P[k][0], y, L.pos.z + P[k][1]); a.uv.setXY(pi * 4 + k, U[k * 2], U[k * 2 + 1]); a.aColor.setXYZ(pi * 4 + k, L.color.r * k0, L.color.g * k0, L.color.b * k0); }
            pi++;
          }
        }
        if (L.flicker) flickers.push(L);
      }
      glow.geometry.setDrawRange(0, gi * 6); pool.geometry.setDrawRange(0, pi * 6);
      // virtual lights: a pooled implementation takes them all; the foundation placeholder makes one real light per add,
      // so there the kit runs a tiny pool of its own (six real lights that follow the camera)
      if (add) {
        const virt = lights.filter((l) => l.virtual);
        const desc = (L) => ({ type: L.type, pos: L.pos.clone(), dir: L.dir || undefined, angle: L.angle, color: L.color.getHex(), intensity: L.intensity, range: L.range, priority: L.priority, castShadow: L.castShadow });
        if (virt.length) {
          const first = G.gfx.lights.add(desc(virt[0]));
          if (first?.light?.isLight && !G.gfx.lights.pooled) { naive = { handles: [first], virt, t: 0 }; for (let i = 1; i < 6; i++) naive.handles.push(G.gfx.lights.add(desc(virt[0]))); for (const h of naive.handles) h.light.intensity = 0; }
          else { virt[0].handle = first; for (let i = 1; i < virt.length; i++) virt[i].handle = G.gfx.lights.add(desc(virt[i])); }
        }
      }
      addPool = particlePool(320, true, core.root); alphaPool = particlePool(420, false, core.root);
      for (const e of core.reg.emitters) { e.next = rnd() * 2; const snd = e.sound; if (snd) e.audio = G.audio?.ambience?.addEmitter?.({ pos: e.pos, kind: snd, radius: e.kind === 'fire' ? 9 : 12, volume: 0.6 }) || null; }
      built = true; fx.resync();
    },
    /** Snap every zone to its flag state (no animation). */
    resync() { for (const z of core.reg.powerZones || []) fx.setZone(z, !!G.flags.get('power.' + z), false); fx.setZone('always', true, false); for (const [z, s] of zones) if (z !== 'always' && !(core.reg.powerZones || []).includes(z)) fx.setZone(z, s.on, false); },
    /** Turn a zone's lights and windows on or off; flicker plays the stutter-on sequence. */
    setZone(zone, on, flicker) {
      const s = zoneOf(zone); s.on = !!on;
      if (flicker && on && built) { s.anim = { t0: time }; return; }
      s.anim = null; s.level = on ? 1 : 0; core.setZoneLevel(zone, s.level);
      for (const L of s.lights) setLight(L, on ? (L.flicker ? flick(L) : 1) : 0);
    },
    zoneOn: (zone) => zoneOf(zone).on,
    /** Per frame. cam = camera world position. */
    update(dt, cam) {
      if (!built) return; time += dt;
      for (const [zone, s] of zones) {
        if (!s.anim) continue;
        const t = time - s.anim.t0;
        const zl = t < 0.15 ? 0 : t < 1.0 ? (hash(Math.floor(t * 17) + 3.3) > 0.42 ? 0.85 : 0.08) : 1; if (zl !== s.level) { s.level = zl; core.setZoneLevel(zone, zl); }
        for (const L of s.lights) { const lt = t - L.delay; setLight(L, lt < 0 ? 0 : lt < 0.55 ? (hash(Math.floor(lt * 21) + L.seed * 77) > 0.5 ? 1 : 0.1) : (L.flicker ? flick(L) : 1)); }
        if (t > 2.0) { s.anim = null; s.level = 1; core.setZoneLevel(zone, 1); }
      }
      for (const L of flickers) { const s = zoneOf(L.zone); if (s.on && !s.anim) setLight(L, flick(L)); }
      if (naive && cam) {
        naive.t -= dt;
        if (naive.t <= 0) {
          naive.t = 0.2; const best = naive.virt.filter((L) => L.v > 0.02).map((L) => ({ L, d: L.pos.distanceToSquared(cam) / (1 + L.priority) })).sort((a, b) => a.d - b.d);
          naive.handles.forEach((h, i) => { const L = best[i]?.L; if (L) { h.light.position.copy(L.pos); h.light.color.copy(L.color); h.light.intensity = L.intensity * L.v; h.light.distance = L.range; } else h.light.intensity = 0; });
        }
      }
      // emitters
      if (cam) for (const e of core.reg.emitters) {
        if (e.zone && !zoneOf(e.zone).on) continue;
        const d2 = e.pos.distanceToSquared(cam); if (d2 > 55 * 55) continue;
        let n = 0;
        if (e.burst) { e.next -= dt; if (e.next <= 0) { e.next = e.burst[0] + rnd() * (e.burst[1] - e.burst[0]); n = e.burst[2]; } }
        else { e.acc += e.rate * dt; n = Math.floor(e.acc); e.acc -= n; }
        const P = e.add ? addPool : alphaPool, vol = e.volume || 0;
        for (let i = 0; i < n; i++) P.spawn(e.pos.x + (rnd() - 0.5) * (vol || 0.12), e.pos.y + (rnd() - 0.5) * vol, e.pos.z + (rnd() - 0.5) * (vol || 0.12),
          e.vel[0] + (rnd() - 0.5) * e.spread, e.vel[1] + (rnd() - 0.5) * e.spread * (e.burst ? 1 : 0.4), e.vel[2] + (rnd() - 0.5) * e.spread, e.life * (0.7 + rnd() * 0.6), e.size[0], e.size[1], e.color[0], e.color[1], e.color[2], e.alpha, e.gravity || 0);
      }
      addPool.update(dt); alphaPool.update(dt);
    },
    stats: () => ({ lights: lights.length, glows: glow ? glow.geometry.drawRange.count / 6 : 0, pools: pool ? pool.geometry.drawRange.count / 6 : 0, particles: (addPool?.count || 0) + (alphaPool?.count || 0), naive: !!naive }),
    dispose() { for (const m of [glow, pool]) { m?.geometry.dispose(); m?.material.dispose(); } addPool?.dispose(); alphaPool?.dispose(); },
  };
  return fx;
}
