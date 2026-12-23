// G.mats: the material library (docs/CONTRACTS.md 5.4). Builds PBR materials from assets/manifest.json
// (colour, normal, packed AO/roughness/metalness, emissive, alpha) and falls back to a flat material of a
// sensible colour for every canonical name, so the world looks coherent before (or without) textures.
// Extras on top of the plain PBR set:
//   - wet-road response on the asphalt family: damp darkening, lower roughness and mirror puddles from a world-space mask
//   - animated water (two scrolling normal layers, world-space, fogs correctly because it is opaque)
//   - glass whose reflections stay solid while the pane stays transparent
//   - alpha-tested chainlink / grate, decals (polygon offset, no depth write), an unlit emissive that feeds bloom
//   - zoned(): emissive that follows power.<zone> (events 'flag', 'flags:restored', 'power:changed'), with a flickering switch-on
//   - facades: per-window variation of the emissive map so lit windows do not repeat with the texture
// Materials returned by get / variant / zoned are shared: never mutate them.
import * as THREE from 'three';
import { clamp, damp, mulberry32, params } from '../core/util.js';

const NONE = {};

// name: [colour, roughness, metalness, surface, tile (m), extra]
const F = {
  asphalt: ['#2d2e31', 0.9, 0, 'asphalt', 5, { wet: [1, 1] }], asphalt_worn: ['#37373a', 0.92, 0, 'asphalt', 4, { wet: [1, 1.25] }],
  sidewalk: ['#75736e', 0.88, 0, 'concrete', 5, { wet: [0.75, 0.3] }], concrete: ['#7b7a75', 0.9, 0, 'concrete', 3], concrete_dirty: ['#605e59', 0.92, 0, 'concrete', 3],
  concrete_floor: ['#6b6b69', 0.72, 0, 'concrete', 3], gravel: ['#6c675f', 1, 0, 'gravel', 2, { wet: [0.45, 0] }], dirt: ['#4b3e31', 1, 0, 'dirt', 3, { wet: [0.6, 0.5] }],
  grass: ['#3d5629', 1, 0, 'grass', 2], cobble: ['#56534f', 0.85, 0, 'concrete', 2, { wet: [0.9, 0.55] }], roof_tar: ['#27282b', 0.95, 0, 'asphalt', 4, { wet: [0.8, 0.8] }],
  roof_gravel: ['#5d5b56', 1, 0, 'gravel', 2, { wet: [0.4, 0] }],
  brick_red: ['#7b3d30', 0.92, 0, 'brick', 2], brick_dark: ['#463531', 0.9, 0, 'brick', 1.9], brick_painted: ['#c9c5ba', 0.8, 0, 'brick', 1.55],
  plaster: ['#c8c2b4', 0.85, 0, 'concrete', 2.5], plaster_worn: ['#a39c8e', 0.9, 0, 'concrete', 3], concrete_panel: ['#8a8984', 0.8, 0, 'concrete', 4],
  concrete_block: ['#807e79', 0.9, 0, 'concrete', 2.4], corrugated_steel: ['#8d9398', 0.45, 0.9, 'metal', 2], corrugated_rust: ['#6b4a36', 0.9, 0.2, 'metal', 2],
  metal_painted: ['#a7abae', 0.5, 0.1, 'metal', 1.5], metal_plate: ['#7d8287', 0.35, 1, 'metal', 2], metal_rust: ['#6a4630', 0.8, 0.6, 'metal', 1.5],
  diamond_plate: ['#8a8e93', 0.45, 1, 'metal', 1], steel_brushed: ['#9aa0a6', 0.4, 1, 'metal', 1], wood_planks: ['#7a5a3c', 0.75, 0, 'wood', 1.8],
  wood_crate: ['#8a6a45', 0.8, 0, 'wood', 1.2], plywood: ['#a88a5e', 0.8, 0, 'wood', 1.2], tiles_white: ['#dcdcd6', 0.15, 0, 'tile', 1.2], tiles_floor: ['#77736b', 0.5, 0, 'tile', 3],
  carpet: ['#4a4f58', 1, 0, 'carpet', 1.2], drywall: ['#cfcbc2', 0.85, 0, 'concrete', 2.5], ceiling_tiles: ['#c9c8c2', 0.8, 0, 'tile', 3.6],
  facade_brick_apartments: ['#6d4436', 0.9, 0, 'brick', 6.4, { facade: 1 }], facade_brick_old: ['#59382e', 0.92, 0, 'brick', 6.4, { facade: 1 }],
  facade_office_glass: ['#27343d', 0.25, 0.3, 'glass', 6.4, { facade: 1 }], facade_office_concrete: ['#7d7c78', 0.8, 0, 'concrete', 6.4, { facade: 1 }],
  facade_industrial: ['#59595a', 0.7, 0.3, 'metal', 6.4, { facade: 1 }], facade_stucco: ['#b9ac97', 0.85, 0, 'concrete', 6.4, { facade: 1 }],
  glass: ['#9fb7c2', 0.05, 0, 'glass', 1, { kind: 'glass', opacity: 0.28 }], glass_dirty: ['#8f9a94', 0.22, 0, 'glass', 2, { kind: 'glass', opacity: 0.5 }],
  chainlink: ['#8b9095', 0.5, 0.9, 'metal', 1.5, { kind: 'cutout', alphaTest: 0.4 }], metal_grate: ['#5a5e63', 0.45, 0.9, 'grate', 1, { kind: 'cutout', alphaTest: 0.5 }],
  water: ['#0b1a20', 0.09, 0, 'water', 8, { kind: 'water' }], rubber: ['#1b1b1c', 0.85, 0, 'plastic', 0.75], plastic: ['#d6d6d2', 0.45, 0, 'plastic', 1],
  fabric: ['#b4b4b0', 0.95, 0, 'carpet', 0.6], cardboard: ['#a5855c', 0.9, 0, 'wood', 1], tarp: ['#2f4a6b', 0.7, 0, 'plastic', 0.8, { side: 'double' }],
  screen: ['#05080b', 0.1, 0, 'glass', 1], chrome: ['#e6ebee', 0.07, 1, 'metal', 1], copper: ['#c27c4e', 0.32, 1, 'metal', 1], ceramic: ['#ebe9e2', 0.12, 0, 'tile', 1],
  hazard_stripes: ['#c9a227', 0.6, 0.1, 'metal', 1, { pattern: 'hazard' }], emissive: ['#ffffff', 1, 0, 'glass', 1, { kind: 'emissive' }],
  robot_armor: ['#d8d6cf', 0.45, 0.15, 'metal', 1], robot_dark: ['#2b2e33', 0.4, 0.9, 'metal', 1], robot_joint: ['#3b3f45', 0.4, 1, 'metal', 0.8],
  gun_polymer: ['#1f2226', 0.5, 0, 'plastic', 0.4], gun_metal: ['#3f4347', 0.28, 1, 'metal', 0.5],
  puddle: ['#0a0d10', 0.03, 0, 'water', 1, { kind: 'puddle' }],
};
const DECALS = { decal_crack: '#1a1a1a', decal_stain: '#231f1a', decal_leak: '#1c1a16', decal_oil: '#0b0b0d', decal_manhole: '#2e2f31', decal_tiremarks: '#101011',
  decal_damage: '#2a2623', decal_grime: '#221f1b', decal_leaves: '#5a4a25', decal_scorch: '#0a0908' };
for (const [k, c] of Object.entries(DECALS)) F[k] = [c, 0.9, 0, 'concrete', 1, { kind: 'decal' }];
const WETNESS = { dusk: 0.85, night: 0.9, dawn: 0.6 };

// ---- procedural textures (only what the manifest does not provide) ----------------------------------------
function dataTex(data, n, srgb) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** Seamless value-noise fbm in three decorrelated channels (puddle mask, generic breakup). */
function makeNoise(n = 256) {
  const data = new Uint8Array(n * n * 4);
  const lat = (seed, p) => { const r = mulberry32(seed), g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = r(); return g; };
  for (let c = 0; c < 3; c++) {
    const octs = [[4, 0.5], [8, 0.26], [16, 0.13], [32, 0.07], [64, 0.04]].map(([p, a], i) => ({ p, a, g: lat(1000 + c * 97 + i * 13, p) }));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0;
      for (const o of octs) {
        const fx = (x / n) * o.p, fy = (y / n) * o.p, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % o.p, y1 = (y0 + 1) % o.p;
        const a = o.g[y0 * o.p + x0], b = o.g[y0 * o.p + x1], d = o.g[y1 * o.p + x0], e = o.g[y1 * o.p + x1];
        v += o.a * (a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy);
      }
      data[(y * n + x) * 4 + c] = clamp(Math.round(v * 255), 0, 255);
    }
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return dataTex(data, n, false);
}
/** Tiling water normal map from a sum of periodic waves. */
function makeWaterNormal(n = 256) {
  const rnd = mulberry32(4242), waves = [];
  for (let i = 0; i < 22; i++) { const k = 1 + Math.floor(rnd() * (i < 8 ? 5 : 16)); const a = rnd() * Math.PI * 2; waves.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), rnd() * 6.28, 1 / (k + 1.5)]); }
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [kx, ky, ph, am] of waves) v += Math.sin(((x * kx + y * ky) / n) * Math.PI * 2 + ph) * am; h[y * n + x] = v; }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * 1.6, dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * 1.6;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    data[i] = (-dx / l * 0.5 + 0.5) * 255; data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; data[i + 2] = (1 / l * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  return dataTex(data, n, false);
}
function canvasTex(n, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const PATTERNS = {
  hazard: () => canvasTex(128, (x, n) => { x.fillStyle = '#d8a917'; x.fillRect(0, 0, n, n); x.fillStyle = '#17171a'; for (let i = -2; i < 4; i++) { x.beginPath(); x.moveTo(i * 64, n); x.lineTo(i * 64 + 32, n); x.lineTo(i * 64 + 32 + n, 0); x.lineTo(i * 64 + n, 0); x.fill(); } }),
  chainlink: () => canvasTex(256, (x, n) => { x.clearRect(0, 0, n, n); x.strokeStyle = '#a4a9ae'; x.lineWidth = 5; x.lineCap = 'round'; const s = n / 8;
    for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s + n, n); x.stroke(); x.beginPath(); x.moveTo(i * s, n); x.lineTo(i * s + n, 0); x.stroke(); } }),
  metal_grate: () => canvasTex(128, (x, n) => { x.fillStyle = '#6b7075'; x.fillRect(0, 0, n, n); const s = n / 8; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) x.clearRect(i * s + 3, j * s + 3, s - 6, s - 6); }),
  facade: (hex, lit) => canvasTex(256, (x, n) => {
    x.fillStyle = lit ? '#000' : hex; x.fillRect(0, 0, n, n); const r = mulberry32(77);
    for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) {
      const wx = b * 128 + 30, wy = f * 128 + 28;
      if (lit) { if (r() < 0.75) { x.fillStyle = r() < 0.6 ? '#ffd9a0' : '#cfe2ff'; x.fillRect(wx, wy, 68, 78); } }
      else { x.fillStyle = '#10161b'; x.fillRect(wx, wy, 68, 78); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(wx - 4, wy - 4, 76, 4); x.fillRect(wx - 4, wy + 78, 76, 6); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(wx + 32, wy, 4, 78); }
    }
  }),
  decal: (name) => canvasTex(256, (x, n) => {
    const r = mulberry32(name.length * 131 + name.charCodeAt(6) * 7), c = DECALS[name.replace(/_\d+$/, '')] || '#1a1a1a'; x.clearRect(0, 0, n, n);
    const blob = (cx, cy, rad, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, c + a); g.addColorStop(1, c + '00'); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); };
    if (/crack|damage/.test(name)) { x.strokeStyle = c; x.lineCap = 'round'; for (let k = 0; k < 5; k++) { let px = 128, py = 128, a = r() * 6.28; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 14; i++) { a += (r() - 0.5) * 1.1; px += Math.cos(a) * 9; py += Math.sin(a) * 9; x.lineTo(px, py); } x.stroke(); } }
    else if (/tire/.test(name)) { for (const ox of [88, 168]) for (let i = 0; i < 60; i++) blob(ox + (r() - 0.5) * 10, 16 + i * 3.8, 13, '55'); }
    else if (/manhole/.test(name)) { x.fillStyle = c; x.beginPath(); x.arc(128, 128, 118, 0, 6.3); x.fill(); x.strokeStyle = '#141516'; x.lineWidth = 7; for (const q of [112, 84, 52]) { x.beginPath(); x.arc(128, 128, q, 0, 6.3); x.stroke(); } }
    else if (/leaves/.test(name)) { for (let i = 0; i < 90; i++) { x.fillStyle = ['#6b5321', '#7a4a1c', '#4c4a22'][i % 3]; x.beginPath(); x.ellipse(128 + (r() - 0.5) * 200, 128 + (r() - 0.5) * 200, 6, 3, r() * 3, 0, 6.3); x.fill(); } }
    else if (/leak/.test(name)) { for (let i = 0; i < 26; i++) blob(128 + (r() - 0.5) * 60, 20 + i * 8.5, 26 - i * 0.6, '70'); }
    else for (let i = 0; i < 26; i++) blob(128 + (r() - 0.5) * 120, 128 + (r() - 0.5) * 120, 26 + r() * 46, '48');
  }, { repeat: false }),
  puddle: () => canvasTex(128, (x, n) => { const r = mulberry32(5); x.clearRect(0, 0, n, n); for (let i = 0; i < 12; i++) { const cx = 64 + (r() - 0.5) * 44, cy = 64 + (r() - 0.5) * 44, rad = 20 + r() * 22; const g = x.createRadialGradient(cx, cy, rad * 0.55, cx, cy, rad); g.addColorStop(0, '#ffffffff'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, n, n); } }, { repeat: false }),
};

// ---- shader patches ------------------------------------------------------------------------------------
const WORLD_VERT = /* glsl */`
  { vec4 zhWp = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
      zhWp = batchingMatrix * zhWp;
    #endif
    #ifdef USE_INSTANCING
      zhWp = instanceMatrix * zhWp;
    #endif
    vZhW = ( modelMatrix * zhWp ).xyz; }`;
const WET_FRAG = /* glsl */`
  { float zhUp = dot( viewMatrix[1].xyz, nonPerturbedNormal );
    float zhFlat = smoothstep( 0.8, 0.96, zhUp );
    vec2 zp = vZhW.xz;
    float n1 = texture2D( tZhNoise, zp * 0.037 ).r, n2 = texture2D( tZhNoise, zp * 0.119 + 0.37 ).g, n3 = texture2D( tZhNoise, zp * 0.83 ).b;
    float zhMask = n1 * 0.6 + n2 * 0.3 + n3 * 0.1;
    float zhDamp = uZhWet * uZhWetP.x * zhFlat;
    float zhEdge = 0.63 - 0.16 * uZhWetP.y * uZhWet;
    float zhPud = smoothstep( zhEdge, zhEdge + 0.035, zhMask ) * zhDamp * step( 0.01, uZhWetP.y );
    diffuseColor.rgb *= mix( 1.0, 0.6, zhDamp * ( 0.5 + 0.5 * n2 ) ) * mix( 1.0, 0.72, zhPud );
    roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.46 + 0.02, zhDamp * ( 0.45 + 0.55 * n2 ) );
    roughnessFactor = mix( roughnessFactor, 0.04, zhPud );
    normal = normalize( mix( normal, nonPerturbedNormal, zhPud * 0.95 + zhDamp * 0.25 ) ); }`;
const WATER_FRAG = /* glsl */`
  { vec2 wp = vZhW.xz; float zhD = length( vViewPosition );
    vec3 na = texture2D( tZhWaterN, wp * 0.083 + uZhTime * vec2( 0.011, 0.019 ) ).xyz * 2.0 - 1.0;
    vec3 nb = texture2D( tZhWaterN, wp * 0.23 - uZhTime * vec2( 0.026, 0.012 ) + 0.41 ).xyz * 2.0 - 1.0;
    vec3 nc = texture2D( tZhWaterN, wp * 0.019 + uZhTime * vec2( -0.004, 0.006 ) + 0.17 ).xyz * 2.0 - 1.0;
    vec3 nd = texture2D( tZhWaterN, wp * 0.71 + uZhTime * vec2( 0.04, -0.03 ) ).xyz * 2.0 - 1.0;
    vec2 nxy = ( na.xy * 0.42 + nb.xy * 0.34 + nc.xy * 0.3 + nd.xy * 0.22 * smoothstep( 45.0, 6.0, zhD ) ) * uZhWave / ( 1.0 + zhD * 0.012 );
    normal = normalize( ( viewMatrix * vec4( normalize( vec3( nxy.x, 1.0, nxy.y ) ), 0.0 ) ).xyz ); }`;
const FACADE_FRAG = /* glsl */`#ifdef USE_EMISSIVEMAP
    vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
    vec2 zhCell = floor( vEmissiveMapUv * uZhCells.xy + uZhPhase );
    float zhR = fract( sin( dot( zhCell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    emissiveColor.rgb *= step( zhR, uZhCells.z ) * mix( 0.4, 1.0, fract( zhR * 7.31 ) );
    totalEmissiveRadiance *= emissiveColor.rgb;
  #endif`;
// windows of these facade sheets sit on the cell boundaries (half a bay / floor out of phase); a manifest `windowPhase: [x, y]` overrides
const FACADE_PHASE = { facade_brick_apartments: [0.5, 0.5], facade_brick_old: [0.5, 0.5], facade_office_concrete: [0.5, 0.5] };
// Thin cut-outs (chainlink is 8 % wire) vanish under a plain alpha test once the mips blur them. Close up the test is
// sharp; further away the wire coverage is kept with a screen-space dither instead, so a fence fades to a veil.
const CUTOUT_FRAG = /* glsl */`#ifdef USE_ALPHATEST
  { float zhLod = max( 0.0, log2( max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * uZhTexSize ) );
    float zhK = clamp( ( zhLod - 2.6 ) * 0.625, 0.0, 1.0 );
    float zhD = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    if ( diffuseColor.a * mix( 1.0, 2.4, zhK ) < mix( alphaTest, 0.04 + zhD * 0.62, zhK ) ) discard;
    diffuseColor.a = 1.0; }
#endif`;
const ENV_LINE = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );';
const FACADE_GLOW = 0.55;      // lit windows keep their colour under the night exposure instead of clipping to white
const GLASS_FRAG = /* glsl */`float zhSpec = dot( reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3( 0.3333 ) );
  diffuseColor.a = clamp( diffuseColor.a + zhSpec * 1.6, 0.0, 1.0 );
  #include <opaque_fragment>`;

export default {
  name: 'mats', always: true,

  init(G) {
    const A = G.assets, bus = G.bus;
    const flat = params.has('flatmats');                         // ?flatmats=1: ignore the texture sets (fallback check)
    const manifest = () => (flat ? NONE : A?.manifest?.materials || NONE);
    const cache = new Map(), warned = new Set(), zones = new Map(), zonedMats = [];
    let noiseTex = null, waterTex = null;
    const shared = { uZhTime: { value: 0 }, uZhWet: { value: WETNESS.dusk }, tZhNoise: { value: null }, tZhWaterN: { value: null } };
    let wetTarget = WETNESS.dusk, wetAuto = true;
    const noise = () => (noiseTex ||= shared.tZhNoise.value = makeNoise());
    const proc = new Map();
    const procTex = (key, make) => { let t = proc.get(key); if (!t) proc.set(key, t = make()); return t; };

    /** Resolve a name to its manifest entry and fallback row (handles decal variation suffixes). */
    function resolve(name) {
      const m = manifest();
      let def = m[name], key = name;
      if (!def && m[name + '_1']) { def = m[name + '_1']; key = name + '_1'; }
      const base = name.replace(/_\d+$/, '');
      if (!def && base !== name && m[base]) { def = m[base]; key = base; }
      const fb = F[name] || F[base] || null;
      return { def: def || null, fb, key, base };
    }
    function guess(name) {
      const n = name.toLowerCase();
      if (/metal|steel|iron|alumin/.test(n)) return ['#7e8388', 0.45, 0.9, 'metal', 1];
      if (/wood|plank|timber/.test(n)) return ['#7a5a3c', 0.8, 0, 'wood', 1.5];
      if (/brick/.test(n)) return ['#6f4034', 0.9, 0, 'brick', 2];
      if (/glass|window/.test(n)) return ['#9fb7c2', 0.05, 0, 'glass', 1, { kind: 'glass', opacity: 0.3 }];
      if (/decal/.test(n)) return ['#1c1a18', 0.9, 0, 'concrete', 1, { kind: 'decal' }];
      return ['#7c7b78', 0.85, 0, 'concrete', 2];
    }
    /** A texture clone with its own repeat that survives the streaming image swap (see core/assets.js). */
    function texFor(key, rep) {
      const base = A.texture(key);
      if (!rep || rep === 1) return base;
      const t = base.clone(); t.repeat.set(rep, rep); t.needsUpdate = true;
      if (!base.userData.loaded) A.textureLoaded?.(key).then(() => { t.dispose(); t.needsUpdate = true; });
      return t;
    }
    const patch = (mat, key, fn) => { mat.onBeforeCompile = fn; mat.customProgramCacheKey = () => key; };
    const addWorld = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZhW;').replace('#include <fog_vertex>', '#include <fog_vertex>\n' + WORLD_VERT); };

    /** Build one material. `o` are variant overrides (already validated). */
    function build(name, o = {}) {
      let { def, fb, base } = resolve(name);
      if (!def && !fb) { fb = guess(name); if (!warned.has(name)) { warned.add(name); console.warn(`[mats] unknown material "${name}": using a flat stand-in`); } }
      else if (!def && !warned.has(name) && Object.keys(manifest()).length) { warned.add(name); if (G.dev) console.info(`[mats] "${name}" has no textures in the manifest yet: flat fallback`); }
      const x = (fb && fb[5]) || {};
      const kind = (def?.unlit ? 'emissive' : null) || x.kind || (/^decal_/.test(name) ? 'decal' : null) || (/^glass/.test(base) ? 'glass' : null) || 'pbr';
      const baseTile = def?.tile || fb?.[4] || 1, rep = o.tile ? baseTile / o.tile : 1;
      const tex = (k) => (k && A?.has?.('textures', k) ? texFor(k, rep) : null);
      const tint = new THREE.Color(def?.tint && def.tint !== '#ffffff' ? def.tint : (def?.color ? '#ffffff' : fb?.[0] || '#808080'));
      if (o.color != null) tint.multiply(new THREE.Color(o.color));
      const surface = def?.surface || fb?.[3] || 'concrete';
      let mat;

      if (kind === 'emissive') {
        const k = o.emissiveIntensity ?? def?.emissiveIntensity ?? 1;
        const c = new THREE.Color(o.emissive ?? o.color ?? def?.emissiveColor ?? '#ffffff');
        mat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), toneMapped: false });
        mat.userData.zhColor = c; mat.userData.zhIntensity = k;
        if (o.opacity != null && o.opacity < 1) { mat.transparent = true; mat.opacity = o.opacity; mat.depthWrite = false; }
      } else {
        const map = tex(def?.color), normalMap = tex(def?.normal), arm = tex(def?.arm), emissiveMap = tex(def?.emissive), alphaMap = tex(def?.alpha);
        // variant roughness / metalness: a multiplier on the packed map when there is one, the value itself otherwise
        const baseR = def ? def.roughness ?? 1 : fb[1], baseM = def ? def.metalness ?? 0 : fb[2];
        const p = { color: tint, roughness: o.roughness == null ? baseR : arm ? baseR * o.roughness : o.roughness, metalness: o.metalness == null ? baseM : arm ? baseM * o.metalness : o.metalness };
        p.roughness = clamp(p.roughness, 0.02, 1); p.metalness = clamp(p.metalness, 0, 1);
        if (map) p.map = map;
        if (normalMap) { p.normalMap = normalMap; const s = def.normalScale ?? 1; p.normalScale = new THREE.Vector2(s, s); }
        if (arm) { p.aoMap = arm; p.roughnessMap = arm; p.metalnessMap = arm; }
        if (alphaMap) p.alphaMap = alphaMap;
        mat = new THREE.MeshStandardMaterial(p);
        // procedural stand-ins where the manifest has no maps
        if (!map && x.pattern === 'hazard') mat.map = procTex('hazard', PATTERNS.hazard), mat.color.set('#ffffff');
        if (!map && PATTERNS[base] && kind === 'cutout') mat.map = procTex(base, PATTERNS[base]), mat.color.set('#ffffff');
        if (!map && x.facade) { mat.map = procTex('fac' + fb[0], () => PATTERNS.facade(fb[0], false)); mat.color.set('#ffffff'); }
        // emissive
        const em = emissiveMap || (x.facade && !def ? procTex('facLit', () => PATTERNS.facade('#000', true)) : null);
        if (em) { mat.emissiveMap = em; mat.emissive.set(o.emissive ?? def?.emissiveColor ?? '#ffffff'); mat.emissiveIntensity = o.emissiveIntensity ?? (def?.emissiveIntensity ?? 1.6) * (def?.floors || x.facade ? FACADE_GLOW : 1); }
        else if (o.emissive != null) { mat.emissive.set(o.emissive); mat.emissiveIntensity = o.emissiveIntensity ?? 1; }
        mat.userData.zhIntensity = mat.emissiveIntensity;
        const side = def?.side || x.side;
        if (side === 'double') mat.side = THREE.DoubleSide;

        if (kind === 'glass') {
          mat.transparent = true; mat.opacity = o.opacity ?? def?.opacity ?? x.opacity ?? 0.3; mat.depthWrite = false; mat.side = THREE.DoubleSide;
          if (!map) mat.color.multiplyScalar(0.16);        // glass has almost no diffuse: the pane darkens what is behind it and adds reflections
          patch(mat, 'zh.glass', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', GLASS_FRAG); });
        } else if (kind === 'cutout' || (def && def.alphaTest > 0)) {
          mat.alphaTest = def?.alphaTest || x.alphaTest || 0.5; mat.side = THREE.DoubleSide; mat.shadowSide = THREE.DoubleSide;
          if (mat.map) {
            const size = { value: def ? 1024 : 256 };
            patch(mat, 'zh.cutout', (s) => { s.uniforms.uZhTexSize = size; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uZhTexSize;').replace('#include <alphatest_fragment>', CUTOUT_FRAG); });
          }
        } else if (kind === 'decal' || kind === 'puddle') {
          if (!map) { mat.map = procTex(kind === 'puddle' ? 'puddle' : name, kind === 'puddle' ? PATTERNS.puddle : () => PATTERNS.decal(name)); if (kind === 'decal') mat.color.set('#ffffff'); }
          mat.transparent = true; mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = -3; mat.polygonOffsetUnits = -6;
          mat.opacity = o.opacity ?? def?.opacity ?? 1;
          if (kind === 'puddle') { mat.roughness = 0.03; mat.color.set(o.color ?? '#101418'); patch(mat, 'zh.glass', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', GLASS_FRAG); }); }
        } else if (kind === 'water') {
          mat.roughness = clamp((def?.roughness ?? fb?.[1] ?? 0.09) * (o.roughness ?? 1), 0.02, 1);
          const wn = def?.normal && A.has('textures', def.normal) ? A.texture(def.normal) : (waterTex ||= makeWaterNormal());
          mat.normalMap = null;
          const wave = { value: def?.normalScale ?? 1 };
          patch(mat, 'zh.water', (s) => {
            s.uniforms.uZhTime = shared.uZhTime; s.uniforms.tZhWaterN = { value: wn }; s.uniforms.uZhWave = wave; addWorld(s);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZhW; uniform float uZhTime, uZhWave; uniform sampler2D tZhWaterN;')
              .replace('#include <normal_fragment_maps>', WATER_FRAG)
              .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(ENV_LINE, ENV_LINE + ' reflectVec.y = abs( reflectVec.y ) + 0.015; reflectVec = normalize( reflectVec );'));
          });
        } else {
          if (def?.transparent || (o.opacity != null && o.opacity < 1) || (def?.opacity != null && def.opacity < 1)) { mat.transparent = true; mat.opacity = o.opacity ?? def?.opacity ?? 1; if (def?.depthWrite === false || mat.opacity < 1) mat.depthWrite = false; }
          const wet = x.wet || F[base]?.[5]?.wet;
          if (wet) {
            noise(); const wp = { value: new THREE.Vector2(wet[0], wet[1]) };
            patch(mat, 'zh.wet', (s) => {
              s.uniforms.uZhWet = shared.uZhWet; s.uniforms.tZhNoise = shared.tZhNoise; s.uniforms.uZhWetP = wp; addWorld(s);
              s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZhW; uniform float uZhWet; uniform vec2 uZhWetP; uniform sampler2D tZhNoise;')
                .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + WET_FRAG);
            });
          } else if (mat.emissiveMap && (def?.floors || x.facade)) {
            const cells = { value: new THREE.Vector3(def?.bays || 2, def?.floors || 2, def?.windowKeep ?? 0.7) };
            const ph = def?.windowPhase || (def ? FACADE_PHASE[base] : null) || [0, 0], phase = { value: new THREE.Vector2(ph[0], ph[1]) };
            patch(mat, 'zh.facade', (s) => { s.uniforms.uZhCells = cells; s.uniforms.uZhPhase = phase; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uZhCells; uniform vec2 uZhPhase;').replace('#include <emissivemap_fragment>', FACADE_FRAG); });
          }
        }
      }
      mat.name = name; mat.userData.zh = { name, surface, tile: o.tile || baseTile, kind };
      return mat;
    }

    // ---- zones ------------------------------------------------------------------------------------------
    function zone(z) {
      let s = zones.get(z);
      if (!s) { const on = !!G.flags?.get('power.' + z, false); zones.set(z, s = { name: z, target: on ? 1 : 0, level: on ? 1 : 0, t: 0, seed: z.length * 7.3 }); }
      return s;
    }
    function setPower(z, on) { const s = zone(z), t = on ? 1 : 0; if (s.target !== t) { s.target = t; s.t = 0; } }
    function applyZoned(e) {
      const lv = e.zone.level, m = e.mat;
      if (m.isMeshBasicMaterial) m.color.copy(m.userData.zhColor).multiplyScalar(m.userData.zhIntensity * (e.off + (1 - e.off) * lv));
      else m.emissiveIntensity = m.userData.zhIntensity * (e.off + (1 - e.off) * lv);
    }
    bus.on('flag', ({ key, value }) => { if (typeof key === 'string' && key.startsWith('power.')) setPower(key.slice(6), !!value); });
    bus.on('power:changed', ({ zone: z, on }) => { if (z) setPower(z, !!on); });
    bus.on('flags:restored', () => { for (const s of zones.values()) { const on = !!G.flags.get('power.' + s.name, false); s.target = s.level = on ? 1 : 0; s.t = 9; } for (const e of zonedMats) applyZoned(e); });
    bus.on('gfx:timeofday', ({ name }) => { if (wetAuto && WETNESS[name] != null) wetTarget = WETNESS[name]; });

    const keyOf = (o) => Object.keys(o).sort().map((k) => k + '=' + (o[k]?.isColor ? o[k].getHexString() : o[k])).join(',');
    const api = {
      /** Shared material by canonical name. Never mutate it: use variant(). */
      get(name) { let m = cache.get(name); if (!m) cache.set(name, m = build(name)); return m; },
      /**
       * Cached variation of a material. opts: { color, emissive, emissiveIntensity, roughness, metalness, tile, opacity }.
       * color multiplies the base colour, roughness / metalness multiply the maps, tile is metres per repeat
       * (applied as a texture repeat relative to the base tile, so UVs made with tile(name) stay valid).
       */
      variant(name, opts) {
        if (!opts || !Object.keys(opts).length) return api.get(name);
        const k = name + '|' + keyOf(opts);
        let m = cache.get(k); if (!m) cache.set(k, m = build(name, opts)); return m;
      },
      /** Material whose emissive follows power.<zone>. opts as in variant(), plus `off` (0..1 share that stays lit without power). */
      zoned(name, zoneName, opts = {}) {
        const k = name + '@' + zoneName + '|' + keyOf(opts);
        let m = cache.get(k);
        if (!m) { const { off = 0, ...rest } = opts; cache.set(k, m = build(name, rest)); const e = { mat: m, zone: zone(zoneName), off }; zonedMats.push(e); applyZoned(e); }
        return m;
      },
      /** Metres per texture repeat. */
      tile(name) { const { def, fb } = resolve(name); return def?.tile || fb?.[4] || 1; },
      /** Physics / audio surface type. */
      surface(name) { const { def, fb } = resolve(name); return def?.surface || fb?.[3] || 'concrete'; },
      /** Number of numbered variations (decals). */
      variations(name) { const m = manifest(); let n = m[name]?.variations || 0; if (!n) { while (m[name + '_' + (n + 1)]) n++; } return n || (F[name]?.[5]?.kind === 'decal' ? 2 : 1); },
      /** True for canonical names and manifest entries. Numbered variations (`decal_crack_3`) only count when they exist. */
      has(name) {
        const m = manifest();
        if (m[name] || F[name]) return true;
        const n = /^(.*)_(\d+)$/.exec(name);
        return !!n && !!F[n[1]] && !m[n[1] + '_1'] && +n[2] >= 1 && +n[2] <= 2;   // no real set: two procedural variations
      },
      list() { return [...new Set([...Object.keys(F), ...Object.keys(manifest())])]; },
      /** Animated 0..1 power level of a zone (what zoned materials show). */
      power(zoneName) { return zone(zoneName).level; },
      /** Rain-wetness of the streets, 0 dry .. 1 soaked. null returns to the time-of-day default. */
      setWetness(x) { if (x == null) { wetAuto = true; wetTarget = WETNESS[G.gfx?.timeOfDay] ?? 0.85; } else { wetAuto = false; wetTarget = clamp(x, 0, 1); } },
      get wetness() { return shared.uZhWet.value; },
      shared,
    };
    G.mats = api;
    if (G.gfx?.timeOfDay && WETNESS[G.gfx.timeOfDay] != null) shared.uZhWet.value = wetTarget = WETNESS[G.gfx.timeOfDay];

    this.update = (dt) => {
      shared.uZhTime.value = (G.time?.real || 0) % 3600;
      if (shared.uZhWet.value !== wetTarget) { shared.uZhWet.value = damp(shared.uZhWet.value, wetTarget, 0.5, dt); if (Math.abs(shared.uZhWet.value - wetTarget) < 0.002) shared.uZhWet.value = wetTarget; }
      let dirty = false;
      for (const s of zones.values()) {
        if (s.level === s.target) continue;
        s.t += dt; dirty = true;
        if (s.target === 1) {                       // switch-on: a few stutters, then steady
          const k = clamp(s.t / 1.1, 0, 1), st = Math.sin(s.t * 47 + s.seed) * Math.sin(s.t * 31 + s.seed * 2);
          s.level = k >= 1 ? 1 : clamp(k * 1.15 + (st > 0.25 ? 0.35 : -0.25) * (1 - k), 0, 1);
        } else s.level = Math.max(0, s.level - dt * 4);
        if (s.t > 1.2 || (s.target === 0 && s.level <= 0)) s.level = s.target;
      }
      if (dirty) for (const e of zonedMats) applyZoned(e);
    };
  },
};
