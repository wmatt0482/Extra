// Sky, atmosphere and time of day for ZERO HOUR.
//  - One sky dome shader cross-fades two equirect sources (the manifest's HDRI background images, the HDRIs
//    themselves, or a procedural bake when an HDRI is missing) and dissolves into the fog at the horizon.
//  - Image-based lighting is generated from the same dome (PMREM), so the environment always matches the sky,
//    including halfway through a fade.
//  - Sun / moon directional light with a shadow frustum that follows the camera in texel-sized steps.
//  - Distance + height fog with sun in-scatter, patched into three's fog chunks so every material gets it.
//  - Stars at night.
import * as THREE from 'three';
import { clamp, damp, mulberry32, params } from '../core/util.js';

const D2R = Math.PI / 180;
const C = (hex) => new THREE.Color(hex);

/**
 * Time-of-day presets. Azimuth is compass-style: 0 north (-Z), 90 east (+X), 180 south (+Z), 270 west.
 * The dusk sun sits almost due west so it rakes straight down the east-west streets of the Breakwater.
 * envTarget / bgTarget: mean sky luminance the HDRI is normalised to (any HDRI ASSETS picks lands in the same range).
 */
export const TIMES = {
  dusk: {
    hdri: 'dusk', sunAz: 263, sunEl: 12.5, sunColor: C('#ffa56b'), sunIntensity: 3.1,
    hemiSky: C('#7d8fc2'), hemiGround: C('#3b3230'), hemiIntensity: 0.22,
    envTarget: 0.4, bgTarget: 0.52, envIntensity: 1, bgBoost: 0.5, horizonOcc: 0.35,
    fogColor: C('#8e8499'), fogAuto: 0.6, fogDensity: 0.0052, fogHeight: 0.03, fogMax: 0.94, fogStart: 4,
    scatterColor: C('#ff9d62'), scatterStrength: 0.55, scatterExp: 5,
    exposure: 1.12, contrast: 1.05, saturation: 1.04, lift: 0.004, vignette: 0.26, bloom: 0.5,
    tint: C('#fff6ee'), shadowTint: C('#02060d'), highlightTint: C('#0c0600'), lookPower: 1.2, lookSat: 1.18,
    stars: 0.12, moon: 0, moonColor: C('#dfe8ff'),
    proc: { zenith: C('#27365f'), horizon: C('#e58a55'), glow: C('#ff7a3a'), ground: C('#2b2622'), cloudLit: C('#ffab7a'), cloudDark: C('#3a3550'), clouds: 0.52, sun: 6 },
  },
  night: {
    hdri: 'night', sunAz: 152, sunEl: 38.5, sunColor: C('#a8c2ff'), sunIntensity: 1.0,
    hemiSky: C('#31456f'), hemiGround: C('#1a1e29'), hemiIntensity: 0.95,
    envTarget: 0.115, bgTarget: 0.075, envIntensity: 1, bgBoost: 0.2, horizonOcc: 0.3,
    fogColor: C('#1d2940'), fogAuto: 0.35, fogDensity: 0.0066, fogHeight: 0.03, fogMax: 0.9, fogStart: 3,
    scatterColor: C('#5f7fc0'), scatterStrength: 0.25, scatterExp: 4,
    exposure: 1.5, contrast: 1.04, saturation: 0.98, lift: 0.015, vignette: 0.3, bloom: 0.62,
    tint: C('#f0f5ff'), shadowTint: C('#01050c'), highlightTint: C('#050300'), lookPower: 1.16, lookSat: 1.15,
    stars: 1, moon: 1, moonColor: C('#e9efff'),
    proc: { zenith: C('#060a16'), horizon: C('#1a2740'), glow: C('#22304f'), ground: C('#07090d'), cloudLit: C('#3a4a6c'), cloudDark: C('#0b1020'), clouds: 0.4, sun: 0 },
  },
  dawn: {
    hdri: 'dawn', sunAz: 97, sunEl: 13, sunColor: C('#ffbd8a'), sunIntensity: 4.0,
    hemiSky: C('#9fb4d8'), hemiGround: C('#4a4038'), hemiIntensity: 0.22,
    envTarget: 0.42, bgTarget: 0.6, envIntensity: 1, bgBoost: 0.5, horizonOcc: 0.35,
    fogColor: C('#b3a9ae'), fogAuto: 0.6, fogDensity: 0.0046, fogHeight: 0.034, fogMax: 0.94, fogStart: 5,
    scatterColor: C('#ffc08a'), scatterStrength: 0.6, scatterExp: 5,
    exposure: 1.0, contrast: 1.04, saturation: 1.05, lift: 0.004, vignette: 0.22, bloom: 0.45,
    tint: C('#fffaf2'), shadowTint: C('#03050a'), highlightTint: C('#0a0602'), lookPower: 1.18, lookSat: 1.16,
    stars: 0.04, moon: 0, moonColor: C('#dfe8ff'),
    proc: { zenith: C('#3e5d92'), horizon: C('#f0b48a'), glow: C('#ff9a5a'), ground: C('#3a3430'), cloudLit: C('#ffd0a8'), cloudDark: C('#5a5a74'), clouds: 0.42, sun: 7 },
  },
};
const NUM_KEYS = ['sunAz', 'sunEl', 'sunIntensity', 'hemiIntensity', 'envIntensity', 'horizonOcc', 'fogDensity', 'fogHeight', 'fogMax', 'fogStart',
  'scatterStrength', 'scatterExp', 'exposure', 'contrast', 'saturation', 'lift', 'vignette', 'bloom', 'lookPower', 'lookSat', 'stars', 'moon'];
const COL_KEYS = ['sunColor', 'hemiSky', 'hemiGround', 'fogColor', 'scatterColor', 'tint', 'shadowTint', 'highlightTint', 'moonColor'];

// ---------------------------------------------------------------------------------------------------------
// Fog: shared uniforms (typed arrays are cloned by reference in three's UniformsUtils, so every material sees
// the same values) and replacement shader chunks.
export const fogShared = {
  zhFogA: { value: new Float32Array([0, 0, 0, 0]) },   // height falloff (1/m), base height, 1 - max opacity, start distance
  zhFogB: { value: new Float32Array([0, 1, 0, 6]) },   // direction to the sun / moon, in-scatter exponent
  zhFogC: { value: new Float32Array([0, 0, 0, 0]) },   // in-scatter colour (already scaled by strength)
};
export const FOG_GLSL = /* glsl */`
uniform vec4 zhFogA; uniform vec4 zhFogB; uniform vec4 zhFogC;
float zhFogAmount( vec3 v, float camY, float density ) {
  float len = length( v );
  float l = max( len - zhFogA.w, 0.0 );
  float k = zhFogA.x * v.y * ( l / max( len, 1e-4 ) );
  float hf = abs( k ) > 1e-3 ? ( 1.0 - exp( - clamp( k, -12.0, 40.0 ) ) ) / k : 1.0 - 0.5 * k;
  float tau = density * exp( clamp( - zhFogA.x * ( camY - zhFogA.y ), -6.0, 3.0 ) ) * l * hf;
  tau = min( tau, 6.0 );
  return min( 1.0 - exp( - tau * tau ), 1.0 - zhFogA.z );
}
vec3 zhFogTint( vec3 base, vec3 v ) {
  float s = max( dot( normalize( v ), zhFogB.xyz ), 0.0 );
  return base + zhFogC.rgb * pow( s, max( zhFogB.w, 0.5 ) );
}`;
let fogInstalled = false;
/** Replace three's fog chunks (once). Must run before the first material compiles. */
export function installFog() {
  if (fogInstalled) return; fogInstalled = true;
  const SC = THREE.ShaderChunk;
  SC.fog_pars_vertex = /* glsl */`#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vZhFogV;
#endif`;
  SC.fog_vertex = /* glsl */`#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vZhFogV = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
  SC.fog_pars_fragment = /* glsl */`#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vZhFogV;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  ${FOG_GLSL}
#endif`;
  SC.fog_fragment = /* glsl */`#ifdef USE_FOG
  #ifdef FOG_EXP2
    float zhDensity = fogDensity;
  #else
    float zhDensity = 1.6 / max( fogFar, 1.0 );
  #endif
  float fogFactor = zhFogAmount( vZhFogV, cameraPosition.y, zhDensity );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, zhFogTint( fogColor, vZhFogV ), fogFactor );
#endif`;
  for (const lib of Object.values(THREE.ShaderLib)) if (lib.uniforms && lib.uniforms.fogColor) Object.assign(lib.uniforms, fogShared);
  Object.assign(THREE.UniformsLib.fog, fogShared);
}

// ---------------------------------------------------------------------------------------------------------
const DOME_VERT = /* glsl */`varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }`;
const DOME_FRAG = /* glsl */`
uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform vec4 uPA; uniform vec4 uPB;
uniform vec3 fogColor; uniform float fogDensity; uniform float uCamY; uniform float uSkyDist; uniform float uOcc;
uniform vec3 uGround; uniform vec4 uMoon; uniform vec3 uMoonColor; uniform float uClamp;
varying vec3 vDir;
${FOG_GLSL}
vec2 eq( vec3 d, float turn ) { return vec2( atan( d.z, d.x ) * 0.15915494309 + 0.5 + turn, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830988618 + 0.5 ); }
vec3 src( sampler2D t, vec3 d, vec4 p ) { vec3 c = texture2D( t, eq( d, p.x ) ).rgb; c = c / max( 1.0 - c * p.z, 0.12 ); return min( c * p.y, vec3( uClamp ) ); }
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
void main() {
  vec3 d = normalize( vDir );
  vec3 col = src( tA, d, uPA );
  if ( uMix > 0.001 ) col = mix( col, src( tB, d, uPB ), uMix );
  // moon: disc with soft mottling and a halo
  float md = dot( d, uMoon.xyz );
  if ( uMoon.w > 0.0 && md > 0.9 ) {
    float disc = smoothstep( 0.99988, 0.99992, md );
    vec3 up = abs( uMoon.y ) > 0.99 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 );
    vec3 mx = normalize( cross( up, uMoon.xyz ) ); vec3 my = cross( uMoon.xyz, mx );
    vec2 mp = vec2( dot( d, mx ), dot( d, my ) ) * 70.0;
    float mott = 0.78 + 0.22 * ( h21( floor( mp * 3.0 ) ) * 0.4 + sin( mp.x * 5.0 + sin( mp.y * 4.0 ) ) * 0.3 + 0.3 );
    col += uMoonColor * uMoon.w * ( disc * 1.6 * mott + pow( md, 900.0 ) * 0.22 + pow( md, 60.0 ) * 0.035 );
  }
  #ifdef ENV
    // lighting copy: dark ground below the horizon, and the skyline eats some of the low sky
    col *= 1.0 - uOcc * smoothstep( 0.32, 0.0, d.y );
    float hz = zhFogAmount( d * uSkyDist, uCamY, fogDensity ) * 0.6;
    col = mix( col, zhFogTint( fogColor, d ), hz * smoothstep( -0.05, 0.05, d.y ) );
    col = mix( uGround, col, smoothstep( -0.12, 0.02, d.y ) );
  #else
    float hz = max( zhFogAmount( d * uSkyDist, uCamY, fogDensity ), smoothstep( 0.012, -0.03, d.y ) );
    // below the horizon (only seen through gaps in the world) the haze sinks into a darker ground tone
    col = mix( col, zhFogTint( fogColor, d ) * mix( 1.0, 0.3, smoothstep( -0.02, -0.4, d.y ) ), hz );
  #endif
  gl_FragColor = vec4( col, 1.0 );
}`;
const BAKE_FRAG = /* glsl */`
uniform vec3 uZenith, uHorizon, uGlow, uGround, uCloudLit, uCloudDark, uSunDir, uSunColor; uniform float uClouds, uSun;
varying vec2 vUv;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 6; i++ ) { s += a * vn( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
void main() {
  float phi = ( vUv.x - 0.5 ) * 6.28318530718, th = ( vUv.y - 0.5 ) * 3.14159265359;
  vec3 d = vec3( cos( th ) * cos( phi ), sin( th ), cos( th ) * sin( phi ) );
  float h = max( d.y, 0.0 );
  vec3 sky = mix( uHorizon, uZenith, pow( h, 0.42 ) );
  vec2 sa = normalize( uSunDir.xz + 1e-5 ); float az = max( dot( normalize( d.xz + 1e-5 ), sa ), 0.0 );
  sky += uGlow * pow( az, 3.0 ) * exp( - h * 5.5 ) * 0.9;
  sky = mix( sky, mix( uHorizon, uZenith, 0.35 ) * 0.7, ( 1.0 - az ) * exp( - h * 3.0 ) * 0.35 );
  float sd = max( dot( d, uSunDir ), 0.0 );
  sky += uSunColor * uSun * ( smoothstep( 0.9996, 0.99985, sd ) * 6.0 + pow( sd, 220.0 ) * 0.9 + pow( sd, 18.0 ) * 0.12 );
  vec2 cp = d.xz / ( h + 0.16 );
  float cl = fbm( cp * 0.55 + 3.7 ); cl = smoothstep( 1.0 - uClouds, 1.0 - uClouds + 0.34, cl ) * smoothstep( 0.0, 0.12, d.y );
  float lit = pow( az, 2.0 ) * exp( - h * 2.5 );
  vec3 cc = mix( uCloudDark, uCloudLit, clamp( lit * 1.4 + fbm( cp * 1.7 ) * 0.25, 0.0, 1.0 ) );
  sky = mix( sky, cc, cl * 0.85 );
  gl_FragColor = vec4( mix( uGround, sky, smoothstep( -0.04, 0.0, d.y ) ), 1.0 );
}`;
const STAR_VERT = /* glsl */`
attribute vec2 aStar; uniform float uStars, uTime, uScale, fogDensity, uCamY, uSkyDist; varying float vA;
${FOG_GLSL}
void main() {
  vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww;
  float tw = 0.75 + 0.25 * sin( uTime * ( 1.3 + aStar.y * 3.0 ) + aStar.y * 40.0 );
  float hz = max( zhFogAmount( position * uSkyDist, uCamY, fogDensity ), smoothstep( 0.03, 0.0, position.y ) );
  vA = aStar.x * tw * uStars * ( 1.0 - hz ) * ( 1.0 - hz );
  gl_PointSize = ( 1.2 + aStar.x * 1.9 ) * uScale;
}`;
const STAR_FRAG = /* glsl */`uniform vec3 uColor; varying float vA;
void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep( 0.5, 0.08, length( q ) ) * vA; if ( a < 0.004 ) discard; gl_FragColor = vec4( uColor * a, 1.0 ); }`;

/** Direction towards a light from compass azimuth and elevation (degrees). */
export function sunDirection(azDeg, elDeg, out = new THREE.Vector3()) {
  const az = azDeg * D2R, el = elDeg * D2R;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/**
 * @param {object} G game context
 * @param {{ renderer, scene, viewScene, camera }} ctx
 */
export function createSky(G, { renderer, scene, viewScene, camera }) {
  installFog();
  const fog = scene.fog = new THREE.FogExp2(0x202838, 0.005);
  viewScene.fog = null;
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.name = 'zh.sun';
  sun.castShadow = true; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.3); hemi.name = 'zh.hemi'; scene.add(hemi);
  const viewSun = new THREE.DirectionalLight(0xffffff, 1); viewSun.name = 'zh.viewSun'; viewSun.target.userData.zhRig = true; viewScene.add(viewSun, viewSun.target);
  const viewHemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.3); viewHemi.name = 'zh.viewHemi'; viewScene.add(viewHemi);

  const cur = { name: 'dusk' };                         // the blended state in force
  for (const k of NUM_KEYS) cur[k] = TIMES.dusk[k];
  for (const k of COL_KEYS) cur[k] = TIMES.dusk[k].clone();
  const fromState = { ...cur }; for (const k of COL_KEYS) fromState[k] = cur[k].clone();
  const sunDir = sunDirection(cur.sunAz, cur.sunEl), fromDir = sunDir.clone(), toDir = sunDir.clone();
  const fogCol = cur.fogColor.clone(), fromFog = fogCol.clone(), toFog = fogCol.clone();

  // dome (visible) and its lighting twin (rendered into the PMREM only)
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const domeUniforms = () => ({
    tA: { value: black }, tB: { value: black }, uMix: { value: 0 }, uPA: { value: new THREE.Vector4(0, 1, 0, 0) }, uPB: { value: new THREE.Vector4(0, 1, 0, 0) },
    fogColor: { value: fog.color }, fogDensity: { value: 0.005 }, uCamY: { value: 1.7 }, uSkyDist: { value: 1400 }, uOcc: { value: 0 },
    uGround: { value: new THREE.Color(0x050608) }, uMoon: { value: new THREE.Vector4(0, 1, 0, 0) }, uMoonColor: { value: new THREE.Color(1, 1, 1) }, uClamp: { value: 64 },
    ...fogShared,
  });
  const domeGeo = new THREE.IcosahedronGeometry(1, 5);
  const domeMat = new THREE.ShaderMaterial({ name: 'zh.sky', uniforms: domeUniforms(), vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const dome = new THREE.Mesh(domeGeo, domeMat); dome.name = 'zh.sky'; dome.frustumCulled = false; dome.renderOrder = 1e6; dome.matrixAutoUpdate = false;
  dome.castShadow = dome.receiveShadow = false;
  scene.add(dome);
  const envMat = new THREE.ShaderMaterial({ name: 'zh.skyEnv', defines: { ENV: 1 }, uniforms: domeUniforms(), vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
  const envScene = new THREE.Scene(); const envDome = new THREE.Mesh(domeGeo, envMat); envDome.frustumCulled = false; envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  // stars
  let stars = null;
  const starMat = new THREE.ShaderMaterial({
    name: 'zh.stars', vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uStars: { value: 0 }, uTime: { value: 0 }, uScale: { value: 1 }, fogDensity: { value: 0.005 }, uCamY: { value: 1.7 }, uSkyDist: { value: 1400 }, uColor: { value: new THREE.Color(0.75, 0.82, 1.0) }, ...fogShared },
  });
  function buildStars(count) {
    if (stars) { scene.remove(stars); stars.geometry.dispose(); stars = null; }
    if (!count) return;
    const rnd = mulberry32(90210), pos = new Float32Array(count * 3), st = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const y = rnd() * 0.98 + 0.02, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r;
      st[i * 2] = Math.pow(rnd(), 3.2) * 0.9 + 0.1; st[i * 2 + 1] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(st, 2));
    stars = new THREE.Points(g, starMat); stars.name = 'zh.stars'; stars.frustumCulled = false; stars.renderOrder = -1e6; stars.matrixAutoUpdate = false;
    scene.add(stars);
  }

  // ---- sources ------------------------------------------------------------------------------------------
  const sources = {};      // name -> { bg, bgP:[turn, gain, boost], env, envP:[turn, gain], horizon: Color|null, real, promise }
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    name: 'zh.skyBake', depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: BAKE_FRAG,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    uniforms: { uZenith: { value: C(0) }, uHorizon: { value: C(0) }, uGlow: { value: C(0) }, uGround: { value: C(0) }, uCloudLit: { value: C(0) }, uCloudDark: { value: C(0) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: C(0) }, uClouds: { value: 0.4 }, uSun: { value: 1 } },
  }));
  bakeQuad.frustumCulled = false;
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Procedural stand-in for a missing HDRI: baked once into an equirect half-float target. */
  function bakeProcedural(name) {
    const T = TIMES[name], p = T.proc, u = bakeQuad.material.uniforms;
    const rt = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
    u.uZenith.value.copy(p.zenith); u.uHorizon.value.copy(p.horizon); u.uGlow.value.copy(p.glow); u.uGround.value.copy(p.ground);
    u.uCloudLit.value.copy(p.cloudLit); u.uCloudDark.value.copy(p.cloudDark); u.uClouds.value = p.clouds; u.uSun.value = p.sun;
    u.uSunColor.value.copy(T.sunColor); sunDirection(T.sunAz, Math.max(T.sunEl - 6, 2), u.uSunDir.value);
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear;
    renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.render(bakeQuad, bakeCam); renderer.setRenderTarget(prev); renderer.autoClear = ac;
    return { name, bg: rt.texture, bgP: [0, 1, 0], env: rt.texture, envP: [0, 1], horizon: null, real: false, rt };
  }
  /** Mean sky luminance, horizon colour and the brightest direction of an equirect HDR DataTexture. */
  function analyseHdr(tex) {
    const { data, width: W, height: H } = tex.image;
    const half = tex.type === THREE.HalfFloatType, get = half ? (i) => THREE.DataUtils.fromHalfFloat(data[i]) : (i) => data[i];
    const ch = data.length / (W * H), stepX = Math.max(1, W >> 8), stepY = Math.max(1, H >> 7);
    let sum = 0, wsum = 0, best = 0, bu = 0.5, bv = 0.75; const hz = [0, 0, 0]; let hn = 0;
    // RGBE data is stored top row first; with flipY the first row lands at v = 1 (the zenith).
    const flipped = tex.flipY === true;
    for (let y = 0; y < H; y += stepY) {
      const v = flipped ? 1 - (y + 0.5) / H : (y + 0.5) / H, el = (v - 0.5) * Math.PI;
      if (el < 0) continue;
      const w = Math.cos(el);
      for (let x = 0; x < W; x += stepX) {
        const i = (y * W + x) * ch, r = get(i), g = get(i + 1), b = get(i + 2), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sum += Math.min(l, 40) * w; wsum += w;
        if (l > best) { best = l; bu = (x + 0.5) / W; bv = v; }
        if (el < 0.14) { hz[0] += Math.min(r, 8); hz[1] += Math.min(g, 8); hz[2] += Math.min(b, 8); hn++; }
      }
    }
    const mean = wsum ? sum / wsum : 0.3;
    const phi = (bu - 0.5) * Math.PI * 2, th = (bv - 0.5) * Math.PI;
    return { mean, horizon: hn ? new THREE.Color(hz[0] / hn, hz[1] / hn, hz[2] / hn) : null, sunDir: new THREE.Vector3(Math.cos(th) * Math.cos(phi), Math.sin(th), Math.cos(th) * Math.sin(phi)), peak: best };
  }
  function loadImage(src) { return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error('sky image failed: ' + src)); im.src = src; }); }
  let bgMax = 4096;
  async function loadSource(name) {
    if (sources[name]) return sources[name].promise;
    const T = TIMES[name], def = params.has('procsky') ? null : G.assets?.manifest?.hdri?.[T.hdri];   // ?procsky=1 forces the fallback sky
    const s = sources[name] = { name, real: false, promise: null };
    s.promise = (async () => {
      if (def) {
        try {
          const hdr = await G.assets.hdr(T.hdri);
          hdr.wrapS = THREE.RepeatWrapping; hdr.minFilter = hdr.magFilter = THREE.LinearFilter; hdr.generateMipmaps = false; hdr.needsUpdate = true;
          const an = analyseHdr(hdr);
          // rotate the image so its brightest point (the sun, or the moon glow) sits at the preset's azimuth
          const want = sunDirection(T.sunAz, T.sunEl), sunLike = an.peak > an.mean * 6 && an.sunDir.y > 0.02 && def.align !== false;
          let turn = typeof def.rotate === 'number' ? def.rotate / 360 : 0;
          if (sunLike && typeof def.rotate !== 'number') turn = (Math.atan2(an.sunDir.z, an.sunDir.x) - Math.atan2(want.z, want.x)) / (Math.PI * 2);
          const gain = T.envTarget / Math.max(an.mean, 1e-4);
          Object.assign(s, { env: hdr, envP: [turn, gain], horizon: an.horizon ? an.horizon.multiplyScalar(gain) : null, real: true, bg: hdr, bgP: [turn, gain * (T.bgTarget / T.envTarget), 0] });
          if (def.bg) {
            try {
              const img = await loadImage(G.assets.url(def.bg));
              let source = img; const scale = Math.min(1, bgMax / img.width);
              const cv = document.createElement('canvas');
              if (scale < 1) { cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); source = cv; }
              // mean luminance of the upper half (after the highlight boost) for normalisation
              const sm = document.createElement('canvas'); sm.width = 128; sm.height = 64; const sx = sm.getContext('2d', { willReadFrequently: true });
              sx.drawImage(img, 0, 0, 128, 64); const px = sx.getImageData(0, 0, 128, 32).data; let m = 0, wn = 0;
              for (let y = 0; y < 32; y++) { const w = Math.cos(((31.5 - y) / 32) * Math.PI / 2); for (let x = 0; x < 128; x++) { const i = (y * 128 + x) * 4;
                let l = 0.2126 * srgb2lin(px[i] / 255) + 0.7152 * srgb2lin(px[i + 1] / 255) + 0.0722 * srgb2lin(px[i + 2] / 255); l = l / Math.max(1 - l * T.bgBoost, 0.12); m += l * w; wn += w; } }
              const tex = new THREE.Texture(source); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
              tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.name = 'zh.skybg.' + name;
              s.bg = tex; s.bgP = [turn, T.bgTarget / Math.max(m / wn, 1e-3), T.bgBoost]; s.ownsBg = true;
            } catch (e) { console.warn('[gfx] ' + e.message + ' (using the HDRI as the background)'); }
          }
          return s;
        } catch (e) { console.warn('[gfx] HDRI "' + T.hdri + '" failed to load, using the procedural sky', e?.message || e); }
      }
      Object.assign(s, bakeProcedural(name));
      return s;
    })();
    return s.promise;
  }

  // ---- state --------------------------------------------------------------------------------------------
  let A = null, B = null, fade = 0, mixT = 0, fadeDur = 0, fading = false, envStep = 0, envSteps = 2, pendingName = null, resolveFade = null;
  const visPos = new THREE.Vector3(1e6, 0, 0);
  let interior = 0, interiorTarget = 0, interiorAuto = true, sunVis = 1, sunVisTarget = 1, frame = 0, pixelRatio = 1;
  const shadowCfg = { enabled: true, map: 2048, dist: 50, every: 1, soft: true };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), centre = new THREE.Vector3();
  const viewDir = new THREE.Vector3(), tmpCol = new THREE.Color(), camQ = new THREE.Quaternion(), envEuler = new THREE.Euler();

  function setSlot(mat, slot, s, forEnv) {
    const u = mat.uniforms, tex = forEnv ? s.env : s.bg, p = forEnv ? s.envP : s.bgP;
    u['t' + slot].value = tex; u['uP' + slot].value.set(p[0], p[1], forEnv ? 0 : p[2], 0);
  }
  function targetFog(T, s, out) {
    out.copy(T.fogColor);
    if (s?.horizon && T.fogAuto > 0) { tmpCol.copy(s.horizon); const l = Math.max(tmpCol.r, tmpCol.g, tmpCol.b); if (l > 1.2) tmpCol.multiplyScalar(1.2 / l); out.lerp(tmpCol, T.fogAuto); }
    return out;
  }
  /** Share of the sky that comes from a photographed HDRI (which already has its own moon and stars). */
  const realShare = () => (!A ? 0 : B ? (A.real ? 1 - mixT : 0) + (B.real ? mixT : 0) : A.real ? 1 : 0);
  function rebuildEnv() {
    if (!A) return;
    const u = envMat.uniforms;
    setSlot(envMat, 'A', A, true); if (B) setSlot(envMat, 'B', B, true);
    u.uMix.value = B ? mixT : 0; u.fogDensity.value = cur.fogDensity; u.uCamY.value = 2; u.uOcc.value = cur.horizonOcc;
    u.uGround.value.copy(fogCol).multiplyScalar(0.16); u.uMoon.value.set(sunDir.x, sunDir.y, sunDir.z, cur.moon * 0.5 * (1 - realShare())); u.uMoonColor.value.copy(cur.moonColor);
    u.uClamp.value = Math.max(6, cur.sunIntensity * 10);
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 0.1, 10);
    scene.environment = envRT.texture; viewScene.environment = envRT.texture;
    old?.dispose();
  }
  function applyState() {
    sun.color.copy(cur.sunColor); sun.intensity = cur.sunIntensity;
    hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround);
    const amb = 1 - 0.85 * interior;
    hemi.intensity = cur.hemiIntensity * (1 - 0.6 * interior);
    scene.environmentIntensity = cur.envIntensity * amb;
    fog.color.copy(fogCol).multiplyScalar(1 - 0.75 * interior); fog.density = cur.fogDensity * (1 - 0.45 * interior);
    const a = fogShared.zhFogA.value, b = fogShared.zhFogB.value, c = fogShared.zhFogC.value;
    a[0] = cur.fogHeight; a[1] = 0; a[2] = 1 - cur.fogMax; a[3] = cur.fogStart;
    b[0] = sunDir.x; b[1] = sunDir.y; b[2] = sunDir.z; b[3] = cur.scatterExp;
    const sc = cur.scatterStrength * (1 - interior);
    c[0] = cur.scatterColor.r * sc; c[1] = cur.scatterColor.g * sc; c[2] = cur.scatterColor.b * sc;
    const u = domeMat.uniforms;
    u.fogDensity.value = fog.density; u.uMix.value = B ? mixT : 0;
    const real = realShare();
    u.uMoon.value.set(sunDir.x, sunDir.y, sunDir.z, cur.moon * (1 - real)); u.uMoonColor.value.copy(cur.moonColor);
    starMat.uniforms.uStars.value = cur.stars * (1 - 0.8 * real); starMat.uniforms.fogDensity.value = fog.density;
    viewSun.color.copy(cur.sunColor); viewHemi.color.copy(cur.hemiSky); viewHemi.groundColor.copy(cur.hemiGround);
    viewScene.environmentIntensity = cur.envIntensity * (1 - 0.7 * interior);
    viewHemi.intensity = hemi.intensity;
  }
  function blend(t) {
    const T = TIMES[cur.name];
    for (const k of NUM_KEYS) cur[k] = fromState[k] + (T[k] - fromState[k]) * t;
    for (const k of COL_KEYS) cur[k].copy(fromState[k]).lerp(T[k], t);
    sunDir.copy(fromDir).lerp(toDir, t).normalize();
    fogCol.copy(fromFog).lerp(toFog, t);
  }
  function begin(name, s, seconds) {
    for (const k of NUM_KEYS) fromState[k] = cur[k];
    for (const k of COL_KEYS) fromState[k].copy(cur[k]);
    fromDir.copy(sunDir); fromFog.copy(fogCol);
    cur.name = name; api.timeOfDay = name;
    sunDirection(TIMES[name].sunAz, TIMES[name].sunEl, toDir); targetFog(TIMES[name], s, toFog);
    if (!A || seconds <= 0) {
      A = s; B = null; fade = 0; mixT = 0; fading = false; blend(1);
      setSlot(domeMat, 'A', A, false); applyState(); rebuildEnv(); sun.shadow.needsUpdate = true;
      resolveFade?.(); resolveFade = null;
    } else {
      B = s; fade = 0; mixT = 0; fadeDur = seconds; fading = true; envStep = 0;
      setSlot(domeMat, 'B', B, false);
    }
  }

  const api = {
    sun, hemi, fog, dome, state: cur, sunDir, timeOfDay: 'dusk', times: TIMES, sources,
    /** Current fog colour and in-scatter are public so effects can match the atmosphere. */
    get fogColor() { return fog.color; },
    get interior() { return interior; },
    get fading() { return fading; },
    /**
     * Change time of day. Loads the preset's HDRI if needed, then cross-fades sky, light, fog, exposure and IBL.
     * @param {'dusk'|'night'|'dawn'} name @param {{ fade?: number }} [opts] seconds, 0 = cut
     * @returns {Promise<void>} resolves when the change (and fade) has finished
     */
    setTimeOfDay(name, opts = {}) {
      if (!TIMES[name]) { console.warn('[gfx] unknown time of day', name); return Promise.resolve(); }
      pendingName = name; api.timeOfDay = name;
      const seconds = opts.fade || 0;
      return loadSource(name).then((s) => new Promise((res) => {
        if (pendingName !== name) { res(); return; }
        if (fading) { A = B || A; B = null; fading = false; fade = 0; mixT = 0; setSlot(domeMat, 'A', A, false); }   // cut the running fade short
        resolveFade?.(); resolveFade = res;
        begin(name, s, seconds);
      }));
    },
    /** Preload another preset's sky in the background. */
    preload: (name) => (TIMES[name] ? loadSource(name) : Promise.resolve()),
    /** 0 outdoors .. 1 fully indoors or underground: dims sky light, IBL and fog. Pass null to return to automatic (world zones). */
    setInterior(x) { if (x == null) { interiorAuto = true; return; } interiorAuto = false; interiorTarget = clamp(x, 0, 1); },
    /** Sun / moon shadow settings from the quality preset. */
    setShadows({ enabled, map, dist, every, soft }) {
      Object.assign(shadowCfg, { enabled, map, dist, every, soft });
      sun.castShadow = !!enabled;
      if (sun.shadow.mapSize.x !== map) { sun.shadow.mapSize.set(map, map); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      const cam = sun.shadow.camera; cam.left = -dist; cam.right = dist; cam.top = dist; cam.bottom = -dist; cam.near = 1;
      const texel = (2 * dist) / map;
      sun.shadow.bias = -0.00022; sun.shadow.normalBias = texel * 1.4; sun.shadow.radius = soft ? 1.6 : 1;
      cam.updateProjectionMatrix(); sun.shadow.needsUpdate = true;
    },
    configure({ stars: n, bgMax: bm, envSteps: es, pixelRatio: pr }) {
      if (n !== undefined && (!stars || stars.geometry.attributes.position.count !== n)) buildStars(n);
      if (bm) bgMax = bm; if (es) envSteps = es; if (pr) { pixelRatio = pr; starMat.uniforms.uScale.value = Math.max(1, pr); }
    },
    /** Regenerate everything that lives in render targets (after a lost WebGL context). */
    rebuild() {
      for (const s of Object.values(sources)) if (s.rt) { const p = bakeProcedural(s.name); s.rt.dispose(); Object.assign(s, p); }
      if (A) { setSlot(domeMat, 'A', A, false); if (B) setSlot(domeMat, 'B', B, false); envRT?.dispose(); envRT = null; rebuildEnv(); }
      sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.needsUpdate = true;
    },
    /** Per-frame update. `dt` is real seconds. */
    update(dt, time) {
      frame++;
      if (fading) {
        fade = Math.min(1, fade + dt / fadeDur);
        mixT = fade * fade * (3 - 2 * fade);
        blend(mixT);
        if (fade >= 1) {
          A = B; B = null; fading = false; fade = 0; mixT = 0;
          setSlot(domeMat, 'A', A, false); rebuildEnv(); resolveFade?.(); resolveFade = null;
        } else { const step = Math.floor(fade * envSteps); if (step !== envStep) { envStep = step; rebuildEnv(); } }
      }
      // interior factor: explicit, or from the world's zones
      if (interiorAuto && frame % 12 === 0) {
        const z = G.world?.zoneAt?.(camera.position);
        interiorTarget = z ? (typeof z.interior === 'number' ? z.interior : (z.indoor || /interior|indoor|tunnel|underground|conduit|basement|garage/i.test(String(z.ambience || '')) ? (/garage/i.test(String(z.ambience)) ? 0.55 : 1) : 0)) : 0;
      }
      interior = damp(interior, interiorTarget, 2.2, dt);
      if (Math.abs(interior - interiorTarget) < 0.002) interior = interiorTarget;
      // is the camera in direct sun? (lights the first-person layer)
      const jumped = camera.position.distanceToSquared(visPos) > 16;      // a new place (respawn, cutscene cut): look at once and do not fade
      if ((jumped || frame % 9 === 0) && G.physics?.ready) {
        visPos.copy(camera.position);
        v1.copy(camera.position).addScaledVector(sunDir, 0.3);
        sunVisTarget = G.physics.raycast(v1, sunDir, 220, { staticOnly: true }) ? 0.12 : 1;
      }
      sunVis = jumped ? sunVisTarget : damp(sunVis, sunVisTarget, 6, dt);
      applyState();
      domeMat.uniforms.uCamY.value = camera.position.y;
      starMat.uniforms.uTime.value = time; starMat.uniforms.uCamY.value = camera.position.y;
      if (stars) stars.visible = cur.stars > 0.01;
      // first-person layer: world light directions expressed in camera space
      camera.getWorldQuaternion(camQ);
      envEuler.setFromQuaternion(camQ, 'XYZ'); viewScene.environmentRotation.set(-envEuler.x, -envEuler.y, -envEuler.z, 'XYZ');
      camQ.invert();
      v2.copy(sunDir).applyQuaternion(camQ);
      viewSun.position.copy(v2).multiplyScalar(10); viewSun.target.position.set(0, 0, 0); viewSun.target.updateMatrixWorld();
      viewSun.intensity = cur.sunIntensity * sunVis;
      v3.set(0, 1, 0).applyQuaternion(camQ); viewHemi.position.copy(v3);
      // shadow frustum follows the camera in whole texels; indoors only the light through the windows needs it
      if (sun.castShadow && frame % (interior > 0.95 ? shadowCfg.every + 2 : shadowCfg.every) === 0) {
        const S = shadowCfg.dist, texel = (2 * S) / shadowCfg.map;
        camera.getWorldDirection(viewDir); viewDir.y = 0; if (viewDir.lengthSq() < 1e-4) viewDir.set(0, 0, -1); viewDir.normalize();
        centre.copy(camera.position).addScaledVector(viewDir, S * 0.62);
        right.set(0, 1, 0).cross(sunDir).normalize(); up.copy(sunDir).cross(right);
        const x = Math.round(centre.dot(right) / texel) * texel, y = Math.round(centre.dot(up) / texel) * texel, z = centre.dot(sunDir);
        centre.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(sunDir, z);
        const D = clamp(48 / Math.tan(Math.max(Math.asin(clamp(sunDir.y, 0.05, 1)), 0.1)), 70, 210);
        sun.position.copy(centre).addScaledVector(sunDir, D); sun.target.position.copy(centre);
        sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
        const cam = sun.shadow.camera; const far = D + S * 1.4 + 30;
        if (Math.abs(cam.far - far) > 0.5) { cam.far = far; cam.updateProjectionMatrix(); }
        sun.shadow.needsUpdate = true;
      }
    },
    dispose() { envRT?.dispose(); pmrem.dispose(); domeGeo.dispose(); domeMat.dispose(); envMat.dispose(); starMat.dispose(); for (const s of Object.values(sources)) { s.rt?.dispose(); if (s.ownsBg) s.bg.dispose(); } },
  };
  // a valid state before any sky has loaded: lights and fog from the preset, no IBL yet
  targetFog(TIMES.dusk, null, fogCol); toFog.copy(fogCol); fromFog.copy(fogCol);
  applyState();
  return api;
}
