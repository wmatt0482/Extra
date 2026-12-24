// Quality presets and the adaptive ('auto') controller for the GFX stream.
// A preset is a plain table of knobs that gfx.js hands to the post pipeline, the sky and the light pool.
// 'auto' starts from a guess based on the GPU name, then watches the measured frame time: it lowers the
// internal render resolution first (cheap, invisible at a glance) and only then steps a whole preset down.

/** @typedef {'low'|'medium'|'high'|'ultra'} QualityName */

export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];

/**
 * texColor/texData: largest tiling texture in pixels, colour maps and normal / roughness maps (applies to textures loaded later).
 * maxPixelRatio caps devicePixelRatio for the canvas; renderScale multiplies the internal (3D) resolution.
 * msaa: samples on the HDR scene target. fxaa: post anti-aliasing after the grade.
 * ao: GTAO ('off' | 'half' | 'full' resolution). bloomMips: levels of the bloom pyramid.
 * shadowMap/shadowDist/shadowEvery/shadowSoft: sun and moon shadow. points/spots/shadowSpots: the real light pool.
 */
export const PRESETS = {
  low: {
    maxPixelRatio: 1, renderScale: 0.75, msaa: 0, fxaa: true, ao: 'off', aoSamples: 8, bloomMips: 4,
    shadowMap: 1024, shadowDist: 34, shadowEvery: 3, shadowSoft: false,
    points: 2, spots: 1, shadowSpots: 0, spotShadowMap: 512, viewLights: 1,
    texColor: 512, texData: 256, anisotropy: 2, stars: 700, skyBg: 2048, envSteps: 1,
  },
  medium: {
    maxPixelRatio: 1, renderScale: 1, msaa: 0, fxaa: true, ao: 'off', aoSamples: 8, bloomMips: 5,
    shadowMap: 2048, shadowDist: 46, shadowEvery: 2, shadowSoft: true,
    points: 3, spots: 2, shadowSpots: 0, spotShadowMap: 512, viewLights: 2,
    texColor: 1024, texData: 512, anisotropy: 4, stars: 1200, skyBg: 4096, envSteps: 2,
  },
  high: {
    maxPixelRatio: 1.5, renderScale: 1, msaa: 4, fxaa: false, ao: 'half', aoSamples: 12, bloomMips: 6,
    shadowMap: 2048, shadowDist: 58, shadowEvery: 2, shadowSoft: true,
    points: 4, spots: 3, shadowSpots: 1, spotShadowMap: 1024, viewLights: 2,
    texColor: 2048, texData: 2048, anisotropy: 8, stars: 1800, skyBg: 4096, envSteps: 4,
  },
  ultra: {
    maxPixelRatio: 2, renderScale: 1, msaa: 4, fxaa: true, ao: 'full', aoSamples: 16, bloomMips: 6,
    shadowMap: 4096, shadowDist: 72, shadowEvery: 1, shadowSoft: true,
    points: 6, spots: 4, shadowSpots: 2, spotShadowMap: 1024, viewLights: 2,
    texColor: 4096, texData: 4096, anisotropy: 16, stars: 2600, skyBg: 8192, envSteps: 6,
  },
};

/**
 * Guess a starting preset from the WebGL renderer string. Errs low: adapting upwards is never automatic
 * beyond this guess, adapting downwards is.
 * @param {WebGL2RenderingContext} gl
 * @returns {{ preset: QualityName, gpu: string }}
 */
export function guessQuality(gl) {
  let gpu = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
  } catch { /* masked */ }
  const s = gpu.toLowerCase();
  const mobile = typeof navigator !== 'undefined' && (/android|iphone|ipad|mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /mac/i.test(navigator.platform || '')));
  let preset = 'medium';
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(s)) preset = 'low';
  else if (mobile || /mali|adreno|powervr|videocore|apple a\d/.test(s)) preset = 'low';
  else if (/rtx\s*(a\d{4}|[2-9]0[6-9]0)|rx\s*(6[7-9]|7[7-9]|9\d)\d0|radeon pro w[67]|arc\(tm\) a7|arc a7|apple m\d+ (max|ultra)/.test(s)) preset = 'ultra';
  else if (/rtx|gtx\s*(1[06][5-8]0|9[78]0|titan)|rx\s*(5[5-9]|6[4-6]|7[4-6])\d0|rx\s*(vega|5[78]0|590)|arc|apple m\d|quadro|radeon pro/.test(s)) preset = 'high';
  else if (/iris|xe graphics|radeon\(tm\) graphics|radeon graphics|vega|gtx|geforce|mx\d{3}|apple gpu/.test(s)) preset = 'medium';
  else if (/intel/.test(s)) preset = 'low';
  return { preset, gpu };
}

/**
 * The quality controller. `apply(presetName, preset, renderScaleFactor)` is called whenever something changes.
 * @param {{ requested: string, guess: QualityName, apply: (name: QualityName, preset: object, dyn: number) => void }} opts
 */
export function createQuality({ requested, guess, apply }) {
  const state = {
    requested,                 // 'auto' or a preset name
    name: 'medium',            // the preset in force
    dyn: 1,                    // dynamic resolution factor (auto only), 0.6 .. 1
    ceiling: guess,            // auto never climbs above this
    auto: false,
  };
  const MIN_DYN = 0.6, STEP = 0.1;
  let acc = 0, frames = 0, cool = 3, good = 0, sinceRaise = 1e9, raiseWait = 30, calm = 0;

  function set(req) {
    state.requested = req;
    state.auto = !PRESETS[req];
    state.name = state.auto ? guess : req;
    state.ceiling = guess;
    state.dyn = 1; cool = 3; good = 0; calm = 0; acc = 0; frames = 0;
    apply(state.name, PRESETS[state.name], state.dyn);
  }

  /** Feed one frame. `dt` is the real frame time in seconds; `busy` suppresses adaptation (loading, hidden tab, menus). */
  function update(dt, busy) {
    if (!state.auto) return;
    sinceRaise += dt;
    if (busy || dt <= 0 || dt > 0.25) { acc = 0; frames = 0; return; }
    if (cool > 0) { cool -= dt; acc = 0; frames = 0; return; }
    acc += dt; frames++;
    if (acc < 1) return;
    const avg = acc / frames; acc = 0; frames = 0;
    if (avg > 1 / 45) {                      // too slow: resolution first, then a preset
      good = 0; calm = 0;
      if (state.dyn > MIN_DYN + 1e-3) { state.dyn = Math.max(MIN_DYN, +(state.dyn - (avg > 1 / 30 ? 2 * STEP : STEP)).toFixed(2)); cool = 1.2; }
      else {
        const i = QUALITY_ORDER.indexOf(state.name);
        if (i <= 0) { cool = 4; return; }
        if (sinceRaise < 25) { state.ceiling = QUALITY_ORDER[i - 1]; raiseWait = 1e9; }   // the last raise did not hold
        state.name = QUALITY_ORDER[i - 1]; state.dyn = 0.9; cool = 5;
      }
      apply(state.name, PRESETS[state.name], state.dyn);
    } else if (avg < 1 / 56) {               // comfortable: give resolution back, then (rarely) a preset
      calm = 0;
      if (++good < 5) return;
      good = 0;
      if (state.dyn < 1) { state.dyn = Math.min(1, +(state.dyn + STEP).toFixed(2)); cool = 1.5; apply(state.name, PRESETS[state.name], state.dyn); return; }
      const i = QUALITY_ORDER.indexOf(state.name), top = QUALITY_ORDER.indexOf(state.ceiling);
      if (i < top && sinceRaise > raiseWait) {
        state.name = QUALITY_ORDER[i + 1]; state.dyn = 1; cool = 5; sinceRaise = 0; raiseWait *= 2;
        apply(state.name, PRESETS[state.name], state.dyn);
      }
    } else { good = 0; calm++; }
  }

  return { state, set, update, presets: PRESETS };
}
