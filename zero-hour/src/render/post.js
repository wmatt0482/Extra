// Post pipeline for ZERO HOUR, built on EffectComposer.
//   ScenePass  world -> HDR target (MSAA on high/ultra), GTAO multiplied in, then the first-person layer
//              (viewScene / viewCamera) over the top with depth cleared so the weapon never clips into walls.
//   BloomPass  13-tap downsample pyramid with a Karis-weighted soft-knee prefilter, tent upsample. Restrained.
//   GradePass  one pass: bloom add, exposure, AgX (or ACES) tone map, grade, slow-motion look, damage overlay,
//              screen flash, vignette, sRGB encode, film grain, dither.
//   FXAA       optional last pass (low/medium, and on top of MSAA on ultra).
// Everything before the grade is linear HDR in half-float targets.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

function hdrTarget(w, h, opts = {}) {
  const rt = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: !!opts.depth, stencilBuffer: false, samples: opts.samples || 0, generateMipmaps: false,
  });
  rt.texture.name = opts.name || 'zh.hdr';
  if (opts.depthTexture) {
    rt.depthTexture = new THREE.DepthTexture(Math.max(1, w), Math.max(1, h));
    rt.depthTexture.type = THREE.UnsignedIntType; rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  }
  return rt;
}

/** World, ambient occlusion and the first-person layer, all into one HDR target. */
class ScenePass extends Pass {
  constructor(scene, camera, viewScene, viewCamera) {
    super();
    this.needsSwap = false;
    this.scene = scene; this.camera = camera; this.viewScene = viewScene; this.viewCamera = viewCamera;
    this.w = 2; this.h = 2; this.samples = 0; this.aoMode = 'off'; this.aoEnabled = true; this.aoSamples = 12;
    this.target = hdrTarget(2, 2, { depth: true, name: 'zh.scene' });
    this.gtao = null;
    this.aoBlend = new THREE.ShaderMaterial({
      name: 'zh.aoBlend', toneMapped: false, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { tAo: { value: null }, uIntensity: { value: 0.85 } },
      vertexShader: VERT,
      fragmentShader: /* glsl */`uniform sampler2D tAo; uniform float uIntensity; varying vec2 vUv;
        void main() { float ao = texture2D( tAo, vUv ).r; ao = mix( 1.0, ao, uIntensity ); gl_FragColor = vec4( vec3( ao ), 1.0 ); }`,
    });
    this.quad = new FullScreenQuad(this.aoBlend);
    this.viewActive = false;
  }

  /** (Re)build the target for a sample count and AO mode. Cheap when nothing changed. */
  configure({ samples, ao, aoSamples }) {
    const wantDepthTex = ao !== 'off';
    const hasDepthTex = !!this.target.depthTexture;
    if (samples !== this.samples || wantDepthTex !== hasDepthTex) {
      this.target.depthTexture?.dispose(); this.target.dispose();
      this.samples = samples;
      this.target = hdrTarget(this.w, this.h, { depth: true, samples, depthTexture: wantDepthTex, name: 'zh.scene' });
    }
    this.aoMode = ao; this.aoSamples = aoSamples || 12;
    if (ao !== 'off') {
      if (!this.gtao) {
        this.gtao = new GTAOPass(this.scene, this.camera, 2, 2);
        this.gtao.output = GTAOPass.OUTPUT.Off;
        // far away the depth buffer is too coarse for contact shadows: they would smear and crawl over the skyline
        const gm = this.gtao.gtaoMaterial; gm.fragmentShader = gm.fragmentShader.replace('ao = pow(ao, scale);', 'ao = pow(ao, scale); ao = mix(ao, 1.0, smoothstep(60.0, 120.0, -viewPos.z));');
      }
      this.gtao.setGBuffer(this.target.depthTexture);
      this.gtao.gtaoMaterial.needsUpdate = true; this.gtao.pdMaterial.needsUpdate = true;
      this.gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.6, thickness: 1.4, distanceFallOff: 1, scale: 1.15, samples: this.aoSamples, screenSpaceRadius: false });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2.5, normalPhi: 3, radius: ao === 'half' ? 5 : 9, radiusExponent: 1.5, rings: 2, samples: ao === 'half' ? 8 : 12 });
      this.aoBlend.uniforms.tAo.value = this.gtao.gtaoMap;
    } else if (this.gtao) { this.gtao.dispose(); this.gtao = null; }
    this.setSize(this.w, this.h);
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.target.setSize(w, h);
    if (this.gtao) {
      const s = this.aoMode === 'half' ? 0.5 : 1;
      this.gtao.setSize(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
    }
  }

  render(renderer) {
    const t = this.target;
    const ao = this.gtao && this.aoEnabled;
    t.resolveDepthBuffer = !!ao;
    renderer.setRenderTarget(t);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);
    if (ao) {
      this.gtao.render(renderer, null, t);
      this.quad.material = this.aoBlend;
      renderer.setRenderTarget(t);
      this.quad.render(renderer);
    }
    // first-person layer: only when something other than lights is parented there
    let any = false;
    const kids = this.viewScene.children;
    for (let i = 0; i < kids.length; i++) { const k = kids[i]; if (!k.isLight && k.visible && !k.userData.zhRig) { any = true; break; } }
    this.viewActive = any;
    if (any) {
      t.resolveDepthBuffer = false;
      renderer.setRenderTarget(t);
      renderer.clearDepth();
      renderer.render(this.viewScene, this.viewCamera);
    }
  }

  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.gtao?.dispose(); this.aoBlend.dispose(); }
}

const BLOOM_DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uExposure; uniform vec2 uKnee; varying vec2 vUv;
vec3 s( float x, float y ) { return min( max( texture2D( tSrc, vUv + vec2( x, y ) * uTexel ).rgb, 0.0 ), vec3( 48.0 ) ); }
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
void main() {
  vec3 a = s( -2.0, 2.0 ), b = s( 0.0, 2.0 ), c = s( 2.0, 2.0 );
  vec3 d = s( -2.0, 0.0 ), e = s( 0.0, 0.0 ), f = s( 2.0, 0.0 );
  vec3 g = s( -2.0, -2.0 ), h = s( 0.0, -2.0 ), i = s( 2.0, -2.0 );
  vec3 j = s( -1.0, 1.0 ), k = s( 1.0, 1.0 ), l = s( -1.0, -1.0 ), m = s( 1.0, -1.0 );
  #ifdef PREFILTER
    // Karis average: weight each 2x2 group by 1 / (1 + luma) so one hot pixel cannot flicker the whole pyramid
    vec3 g0 = ( a + b + d + e ) * 0.25, g1 = ( b + c + e + f ) * 0.25, g2 = ( d + e + g + h ) * 0.25, g3 = ( e + f + h + i ) * 0.25, g4 = ( j + k + l + m ) * 0.25;
    float w0 = 0.125 / ( 1.0 + lum( g0 ) * uExposure ), w1 = 0.125 / ( 1.0 + lum( g1 ) * uExposure ), w2 = 0.125 / ( 1.0 + lum( g2 ) * uExposure ), w3 = 0.125 / ( 1.0 + lum( g3 ) * uExposure ), w4 = 0.5 / ( 1.0 + lum( g4 ) * uExposure );
    vec3 col = ( g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4 ) / ( w0 + w1 + w2 + w3 + w4 );
    col *= uExposure;
    float br = max( col.r, max( col.g, col.b ) );
    float soft = clamp( br - uKnee.x + uKnee.y, 0.0, 2.0 * uKnee.y );
    soft = soft * soft / ( 4.0 * uKnee.y + 1e-4 );
    col *= max( soft, br - uKnee.x ) / max( br, 1e-4 );
  #else
    vec3 col = e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + k + l + m ) * 0.125;
  #endif
  gl_FragColor = vec4( col, 1.0 );
}`;
const BLOOM_UP = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uWeight; varying vec2 vUv;
vec3 s( float x, float y ) { return texture2D( tSrc, vUv + vec2( x, y ) * uTexel ).rgb; }
void main() {
  vec3 col = ( s( -1.0, 1.0 ) + s( 1.0, 1.0 ) + s( -1.0, -1.0 ) + s( 1.0, -1.0 ) ) * 0.0625
           + ( s( 0.0, 1.0 ) + s( 0.0, -1.0 ) + s( 1.0, 0.0 ) + s( -1.0, 0.0 ) ) * 0.125 + s( 0.0, 0.0 ) * 0.25;
  gl_FragColor = vec4( col * uWeight, 1.0 );
}`;

/** Dual-filter bloom. Reads `source.texture`, leaves the result in `texture` (half resolution). */
class BloomPass extends Pass {
  constructor(source) {
    super();
    this.needsSwap = false; this.source = source; this.levels = 5; this.mips = []; this.w = 2; this.h = 2;
    const mk = (frag, defines, blend) => new THREE.ShaderMaterial({
      name: 'zh.bloom', toneMapped: false, depthTest: false, depthWrite: false, defines, vertexShader: VERT, fragmentShader: frag,
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uKnee: { value: new THREE.Vector2(1.0, 0.5) }, uWeight: { value: 1 } },
      ...(blend ? { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NoBlending }),
    });
    this.pre = mk(BLOOM_DOWN, { PREFILTER: 1 }); this.down = mk(BLOOM_DOWN, {}); this.up = mk(BLOOM_UP, {}, true);
    this.quad = new FullScreenQuad(this.pre);
    this.spread = 0.8;       // how much each wider level contributes
    this.norm = 1;
  }
  configure(levels) { this.levels = levels; this.setSize(this.w, this.h); }
  setSize(w, h) {
    this.w = w; this.h = h;
    for (const m of this.mips) m.dispose();
    this.mips.length = 0;
    let mw = w, mh = h;
    for (let i = 0; i < this.levels; i++) {
      mw = Math.max(2, Math.floor(mw / 2)); mh = Math.max(2, Math.floor(mh / 2));
      const rt = hdrTarget(mw, mh, { name: 'zh.bloom' + i });
      rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
      this.mips.push(rt);
      if (mw <= 2 || mh <= 2) break;
    }
    let n = 0, k = 1; for (let i = 0; i < this.mips.length; i++) { n += k; k *= this.spread; }
    this.norm = 1 / n;
  }
  get texture() { return this.mips[0]?.texture || null; }
  render(renderer) {
    const mips = this.mips; if (!mips.length) return;
    let src = this.source.target.texture, sw = this.source.target.width, sh = this.source.target.height;
    for (let i = 0; i < mips.length; i++) {
      const mat = i === 0 ? this.pre : this.down;
      mat.uniforms.tSrc.value = src; mat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
      this.quad.material = mat;
      renderer.setRenderTarget(mips[i]); this.quad.render(renderer);
      src = mips[i].texture; sw = mips[i].width; sh = mips[i].height;
    }
    this.quad.material = this.up; this.up.uniforms.uWeight.value = this.spread;
    for (let i = mips.length - 1; i > 0; i--) {
      this.up.uniforms.tSrc.value = mips[i].texture; this.up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      renderer.setRenderTarget(mips[i - 1]); this.quad.render(renderer);
    }
  }
  dispose() { for (const m of this.mips) m.dispose(); this.pre.dispose(); this.down.dispose(); this.up.dispose(); }
}

const GRADE_FRAG = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float uExposure, uBloom, uContrast, uSaturation, uLift, uVignette, uDamage, uSlowmo, uGrain, uTime, uCa, uGrainScale;
uniform vec3 uTint, uShadowTint, uHighlightTint; uniform vec2 uLook; uniform vec4 uFlash; uniform float uAspect; uniform vec2 uMotion;
varying vec2 vUv;
float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
const mat3 R2020 = mat3( vec3( 0.6274, 0.0691, 0.0164 ), vec3( 0.3293, 0.9195, 0.0880 ), vec3( 0.0433, 0.0113, 0.8956 ) );
const mat3 R709 = mat3( vec3( 1.6605, -0.1246, -0.0182 ), vec3( -0.5876, 1.1329, -0.1006 ), vec3( -0.0728, -0.0083, 1.1187 ) );
vec3 agxContrast( vec3 x ) { vec3 x2 = x * x; vec3 x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 tonemapAgx( vec3 color ) {
  const mat3 inset = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 outset = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  color = inset * ( R2020 * color );
  color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
  color = agxContrast( color );
  // look: a little extra slope and saturation in the log domain ("punchy"), driven by uLook
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = pow( max( color, 0.0 ), vec3( uLook.x ) );
  l = pow( max( l, 0.0 ), uLook.x );
  color = l + uLook.y * ( color - l );
  color = outset * color;
  color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
  return clamp( R709 * color, 0.0, 1.0 );
}
vec3 rrtOdt( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 tonemapAces( vec3 color ) {
  const mat3 inM = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );
  const mat3 outM = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );
  return clamp( outM * rrtOdt( inM * ( color / 0.6 ) ), 0.0, 1.0 );
}
vec3 toSrgb( vec3 c ) { return mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
void main() {
  vec2 q = vUv - 0.5;
  vec2 qa = vec2( q.x * min( uAspect, 1.9 ) / 1.6, q.y );
  float r2 = dot( qa, qa );
  vec3 col;
  #ifdef USE_CA
    vec2 o = q * uCa * dot( q, q ) * 2.0;
    col = vec3( texture2D( tScene, vUv + o ).r, texture2D( tScene, vUv ).g, texture2D( tScene, vUv - o ).b );
  #else
    col = texture2D( tScene, vUv ).rgb;
  #endif
  // motion blur along the turn of the view; it leaves the weapon in the lower right of the frame sharp
  if ( abs( uMotion.x ) + abs( uMotion.y ) > 0.0004 ) {
    vec2 step1 = uMotion * smoothstep( 0.12, 0.5, length( ( vUv - vec2( 0.7, 0.08 ) ) * vec2( 1.0, 0.85 ) ) ) / 8.0;
    vec3 sum = col; float jit = hash12( gl_FragCoord.xy ) - 0.5;
    for ( int i = 1; i <= 4; i ++ ) { vec2 d = step1 * ( float( i ) + jit * 0.8 ); sum += min( texture2D( tScene, vUv + d ).rgb, vec3( 64.0 ) ) + min( texture2D( tScene, vUv - d ).rgb, vec3( 64.0 ) ); }
    col = sum / 9.0;
  }
  col = min( max( col, 0.0 ), vec3( 4096.0 ) );
  #ifdef USE_BLOOM
    col += texture2D( tBloom, vUv ).rgb * uBloom / max( uExposure, 1e-3 );
  #endif
  col *= uExposure * uTint;
  // vignette in scene-linear, before the curve, so it rolls off like a lens
  float vig = smoothstep( 0.0, 1.0, r2 * 1.9 );
  col *= 1.0 - uVignette * vig;
  #ifdef TONEMAP_ACES
    col = tonemapAces( col );
  #else
    col = tonemapAgx( col );
  #endif
  float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
  col = mix( vec3( l ), col, uSaturation * ( 1.0 - 0.6 * uSlowmo ) * ( 1.0 - 0.35 * uDamage ) );
  col = mix( col, col * vec3( 0.78, 0.96, 1.16 ) + vec3( 0.0, 0.004, 0.012 ), uSlowmo * 0.7 );
  col = toSrgb( col );
  // display-referred grade
  col = ( col - 0.42 ) * uContrast + 0.42;
  float ls = clamp( dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 );
  col += uShadowTint * ( 1.0 - ls ) * ( 1.0 - ls ) + uHighlightTint * ls * ls;
  col = col * ( 1.0 - uLift ) + uLift;
  // damage: red pressure from the edges of the frame
  float edge = smoothstep( 0.10, 0.62, r2 * ( 1.0 + 0.35 * uDamage ) );
  col = mix( col, vec3( 0.62, 0.03, 0.02 ) * ( 0.55 + 0.6 * ls ), clamp( uDamage * edge * 0.9, 0.0, 1.0 ) );
  col = mix( col, uFlash.rgb, uFlash.a );
  vec2 gp = floor( gl_FragCoord.xy * uGrainScale );
  float t = fract( uTime * 7.31 );
  float n = hash12( gp + t * vec2( 151.7, 97.3 ) ) + hash12( gp + 37.0 + t * vec2( 71.1, 193.9 ) ) - 1.0;
  col += n * uGrain * ( 1.0 - 0.55 * ls );
  float dn = hash12( gl_FragCoord.xy + t * 61.0 ) + hash12( gl_FragCoord.xy + 19.19 - t * 43.0 ) - 1.0;
  col += dn / 255.0;
  gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
}`;

/** The single final grade. Uniform values live in `uniforms`; gfx.js writes them each frame. */
class GradePass extends Pass {
  constructor(scenePass, bloomPass) {
    super();
    this.needsSwap = true; this.scenePass = scenePass; this.bloomPass = bloomPass;
    this.material = new THREE.ShaderMaterial({
      name: 'zh.grade', toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      defines: { USE_BLOOM: 1 }, vertexShader: VERT, fragmentShader: GRADE_FRAG,
      uniforms: {
        tScene: { value: null }, tBloom: { value: null },
        uExposure: { value: 1 }, uBloom: { value: 0.1 }, uContrast: { value: 1 }, uSaturation: { value: 1 }, uLift: { value: 0 },
        uVignette: { value: 0.25 }, uDamage: { value: 0 }, uSlowmo: { value: 0 }, uGrain: { value: 0.03 }, uTime: { value: 0 }, uCa: { value: 0 },
        uGrainScale: { value: 1 }, uAspect: { value: 1.78 }, uMotion: { value: new THREE.Vector2() },
        uTint: { value: new THREE.Vector3(1, 1, 1) }, uShadowTint: { value: new THREE.Vector3() }, uHighlightTint: { value: new THREE.Vector3() },
        uLook: { value: new THREE.Vector2(1.2, 1.2) }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
      },
    });
    this.uniforms = this.material.uniforms;
    this.quad = new FullScreenQuad(this.material);
    this.bloomOn = true; this.caOn = false;
  }
  /** Toggle shader features (recompiles only on change). */
  features({ bloom, ca, aces }) {
    const d = this.material.defines; let dirty = false;
    const set = (k, on) => { if (!!d[k] !== !!on) { if (on) d[k] = 1; else delete d[k]; dirty = true; } };
    set('USE_BLOOM', bloom); set('USE_CA', ca); set('TONEMAP_ACES', aces);
    if (dirty) this.material.needsUpdate = true;
    this.bloomOn = !!bloom;
  }
  render(renderer, writeBuffer) {
    this.uniforms.tScene.value = this.scenePass.target.texture;
    this.uniforms.tBloom.value = this.bloomOn ? this.bloomPass.texture : null;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); }
}

/**
 * Build the pipeline.
 * @returns {{ composer, scenePass, bloom, grade, fxaa, uniforms, configure(opts), setSize(w, h), render(dt), dispose(), size }}
 */
export function createPost(renderer, scene, camera, viewScene, viewCamera) {
  const ldr = new THREE.WebGLRenderTarget(2, 2, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  ldr.texture.name = 'zh.ldr';
  const composer = new EffectComposer(renderer, ldr);
  composer.renderToScreen = true;
  const scenePass = new ScenePass(scene, camera, viewScene, viewCamera);
  const bloom = new BloomPass(scenePass);
  const grade = new GradePass(scenePass, bloom);
  const fxaa = new ShaderPass(FXAAShader);
  fxaa.material.toneMapped = false; fxaa.material.depthTest = false; fxaa.material.depthWrite = false;
  composer.addPass(scenePass); composer.addPass(bloom); composer.addPass(grade); composer.addPass(fxaa);
  const size = { w: 2, h: 2 };

  return {
    composer, scenePass, bloom, grade, fxaa, uniforms: grade.uniforms, size,
    /** opts: { msaa, fxaa, ao:'off'|'half'|'full', aoSamples, aoOn, bloomOn, bloomMips, aces } */
    configure(o) {
      const max = renderer.capabilities.maxSamples || 0;
      scenePass.configure({ samples: Math.min(o.msaa || 0, max), ao: o.ao || 'off', aoSamples: o.aoSamples });
      scenePass.aoEnabled = o.aoOn !== false;
      bloom.enabled = o.bloomOn !== false;
      bloom.configure(o.bloomMips || 5);
      fxaa.enabled = !!o.fxaa;
      grade.features({ bloom: bloom.enabled, ca: grade.caOn, aces: !!o.aces });
    },
    /** Internal render size in pixels (already multiplied by pixel ratio and render scale). */
    setSize(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      size.w = w; size.h = h;
      composer.setPixelRatio(1); composer.setSize(w, h);     // resizes the LDR targets and calls setSize on every pass
      fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
      grade.uniforms.uAspect.value = w / h;
    },
    render(dt) { composer.render(dt); },
    dispose() { scenePass.dispose(); bloom.dispose(); grade.dispose(); fxaa.dispose(); composer.dispose(); },
  };
}
