// LIFE glow batch: every lamp that moves or changes colour (vehicle lights, beacons, signal lamps, the
// Skyway streams, the patrol boat) is drawn from three dynamic meshes that follow the kit's light conventions:
// additive billboard glows that grow slightly with distance, additive pools on the ground, and dark contact shadows.
// Immediate mode: systems call sprite() / pool() every frame between begin() and end(); nothing allocates.
import * as THREE from 'three';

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
    vertexShader: `attribute vec2 aCorner; attribute float aSize; attribute vec3 aColor; attribute vec3 aDir; varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); float dist = -mvPosition.z; float s = aSize * (1.0 + dist * 0.018);
        float k = 1.0;
        if (dot(aDir, aDir) > 0.01) {                        // directional lamp: fades as the viewer leaves its beam
          float f = dot(normalize(cameraPosition - position), normalize(aDir));
          k = smoothstep(0.02, 0.4, f) * (0.5 + 0.5 * f * f) * length(aDir);
        }
        mvPosition.xyz *= 1.0 - min(0.35, dist * 0.4) / max(dist, 0.05); mvPosition.xy += aCorner * s; gl_Position = projectionMatrix * mvPosition; vUv = aCorner; vColor = aColor * k;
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
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8,
    vertexShader: `attribute vec3 aColor; varying vec2 vUv; varying vec3 vColor;
      #include <fog_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; vUv = uv * 2.0 - 1.0; vColor = aColor;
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

/** Soft dark contact shadows under people and vehicles: ordinary blending, black with a falloff. */
function shadeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    vertexShader: `attribute vec3 aColor; varying vec2 vUv; varying float vA;
      #include <fog_pars_vertex>
      void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; vUv = uv * 2.0 - 1.0; vA = aColor.x;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vUv; varying float vA;
      #include <fog_pars_fragment>
      void main() { vec2 q = vUv * vUv; float d = pow(q.x * q.x + q.y * q.y, 0.25); gl_FragColor = vec4(0.0, 0.0, 0.0, vA * smoothstep(1.0, 0.35, d)); }`,
  });
}

/**
 * Create the batch. @param {THREE.Object3D} root parent for the two meshes
 * @param {{ glows?: number, pools?: number }} [cap] capacity (sprites / pools per frame; extra ones are dropped)
 */
export function createGlow(root, cap = {}) {
  const NG = cap.glows ?? 420, NP = cap.pools ?? 48, NS = cap.shades ?? 48, C = [-1, -1, 1, -1, 1, 1, -1, 1], U = [0, 0, 1, 0, 1, 1, 0, 1];
  const mk = (n) => { const g = new THREE.BufferGeometry(), idx = new Uint16Array(n * 6); for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g; };
  const dyn = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const gg = mk(NG), gPos = new Float32Array(NG * 12), gCol = new Float32Array(NG * 12), gDir = new Float32Array(NG * 12), gSize = new Float32Array(NG * 4), gCorner = new Float32Array(NG * 8);
  for (let i = 0; i < NG; i++) gCorner.set(C, i * 8);
  const aGPos = dyn(gPos, 3), aGCol = dyn(gCol, 3), aGDir = dyn(gDir, 3), aGSize = dyn(gSize, 1);
  gg.setAttribute('position', aGPos); gg.setAttribute('aColor', aGCol); gg.setAttribute('aDir', aGDir); gg.setAttribute('aSize', aGSize); gg.setAttribute('aCorner', new THREE.BufferAttribute(gCorner, 2));
  const pg = mk(NP), pPos = new Float32Array(NP * 12), pCol = new Float32Array(NP * 12), pUv = new Float32Array(NP * 8);
  for (let i = 0; i < NP; i++) pUv.set(U, i * 8);
  const aPPos = dyn(pPos, 3), aPCol = dyn(pCol, 3);
  pg.setAttribute('position', aPPos); pg.setAttribute('aColor', aPCol); pg.setAttribute('uv', new THREE.BufferAttribute(pUv, 2));
  const sg = mk(NS), sPos = new Float32Array(NS * 12), sCol = new Float32Array(NS * 12), sUv = new Float32Array(NS * 8); for (let i = 0; i < NS; i++) sUv.set(U, i * 8);
  const aSPos = dyn(sPos, 3), aSCol = dyn(sCol, 3); sg.setAttribute('position', aSPos); sg.setAttribute('aColor', aSCol); sg.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  const glow = new THREE.Mesh(gg, glowMaterial()), pool = new THREE.Mesh(pg, poolMaterial()), shade = new THREE.Mesh(sg, shadeMaterial());
  for (const m of [glow, pool, shade]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; root.add(m); }
  glow.renderOrder = 10; pool.renderOrder = 4; shade.renderOrder = 3; glow.name = 'life:glow'; pool.name = 'life:pools'; shade.name = 'life:contact';
  let ng = 0, np = 0, ns = 0;
  /** Corners of an ellipse's quad into a position array. */
  function quadAt(out, i, x, y, z, ra, rb, yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw), fx = -s * ra, fz = -c * ra, rx = c * rb, rz = -s * rb, o = i * 12;
    out[o] = x - rx - fx; out[o + 1] = y; out[o + 2] = z - rz - fz; out[o + 3] = x + rx - fx; out[o + 4] = y; out[o + 5] = z + rz - fz; out[o + 6] = x + rx + fx; out[o + 7] = y; out[o + 8] = z + rz + fz; out[o + 9] = x - rx + fx; out[o + 10] = y; out[o + 11] = z - rz + fz;
  }
  return {
    glow, pool, shadeMesh: shade,
    /** Start a frame. */
    begin() { ng = 0; np = 0; ns = 0; },
    /**
     * Billboard glow. size in metres (kit scale: street lamp 1.6, signal lamp 0.5). r, g, b linear and may exceed 1.
     * dx, dy, dz: optional beam direction (unit vector, scaled by a gain); zero = visible from everywhere.
     */
    sprite(x, y, z, size, r, g, b, dx = 0, dy = 0, dz = 0) {
      if (ng >= NG) return;
      for (let k = 0; k < 4; k++) { const o = (ng * 4 + k) * 3; gPos[o] = x; gPos[o + 1] = y; gPos[o + 2] = z; gCol[o] = r; gCol[o + 1] = g; gCol[o + 2] = b; gDir[o] = dx; gDir[o + 1] = dy; gDir[o + 2] = dz; gSize[ng * 4 + k] = size; }
      ng++;
    },
    /** Elliptical pool of light on the ground at height y: half sizes ra (along yaw's forward) and rb, yaw in radians. */
    pool(x, y, z, ra, rb, yaw, r, g, b) {
      if (np >= NP) return;
      quadAt(pPos, np, x, y, z, ra, rb, yaw); const o = np * 12;
      for (let k = 0; k < 4; k++) { pCol[o + k * 3] = r; pCol[o + k * 3 + 1] = g; pCol[o + k * 3 + 2] = b; }
      np++;
    },
    /** Contact shadow on the ground: half sizes ra (along yaw's forward) and rb, darkness a 0..1. */
    shade(x, y, z, ra, rb, yaw, a) { if (ns >= NS) return; quadAt(sPos, ns, x, y, z, ra, rb, yaw); for (let k = 0; k < 4; k++) sCol[ns * 12 + k * 3] = a; ns++; },
    /** Finish a frame: upload what was written. */
    end() {
      gg.setDrawRange(0, ng * 6); pg.setDrawRange(0, np * 6); sg.setDrawRange(0, ns * 6); shade.visible = ns > 0; glow.visible = ng > 0; pool.visible = np > 0;
      if (ng) { aGPos.needsUpdate = aGCol.needsUpdate = aGDir.needsUpdate = aGSize.needsUpdate = true; for (const a of [aGPos, aGCol, aGDir]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, ng * 12); } aGSize.clearUpdateRanges?.(); aGSize.addUpdateRange?.(0, ng * 4); }
      if (ns) { aSPos.needsUpdate = aSCol.needsUpdate = true; for (const a of [aSPos, aSCol]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, ns * 12); } }
      if (np) { aPPos.needsUpdate = aPCol.needsUpdate = true; for (const a of [aPPos, aPCol]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, np * 12); } }
    },
    get counts() { return { glows: ng, pools: np, shades: ns }; },
    dispose() { gg.dispose(); pg.dispose(); glow.material.dispose(); pool.material.dispose(); sg.dispose(); shade.material.dispose(); for (const m of [glow, pool, shade]) m.removeFromParent(); },
  };
}
