// ZERO HOUR renderer (stream GFX). Owns the WebGL renderer, both scenes and cameras, the post pipeline,
// sky and time of day, the pooled light manager and quality control. API: docs/CONTRACTS.md 5.3.
//   post.js     EffectComposer pipeline (world + first-person layer, GTAO, bloom, grade, AA)
//   sky.js      sky dome, image-based lighting, sun / moon + shadow, fog, stars, time-of-day fades
//   lights.js   virtual lights -> fixed pool of real lights
//   quality.js  presets and the adaptive 'auto' controller
// Dev URL parameters: q=low|medium|high|ultra, tod=dusk|night|dawn, gallery=1 (src/dev/gfx-gallery.js),
// nopost=1 (plain forward rendering), aces=1 (ACES instead of AgX).
import * as THREE from 'three';
import { params, clamp, damp } from '../core/util.js';
import { createPost } from './post.js';
import { createSky, TIMES } from './sky.js';
import { createLights } from './lights.js';
import { createQuality, guessQuality, PRESETS } from './quality.js';

const sn = (t, k) => Math.sin(t + k * 1.7) * 0.6 + Math.sin(t * 2.31 + k * 5.1) * 0.4;

export default {
  name: 'gfx', always: true,

  async init(G) {
    const canvas = G.canvas, S = G.settings;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 1);

    const scene = new THREE.Scene(); scene.name = 'world';
    const camera = new THREE.PerspectiveCamera(S.get('fov') || 80, 1, 0.05, 900); camera.rotation.order = 'YXZ'; camera.name = 'camera';
    const viewScene = new THREE.Scene(); viewScene.name = 'view';
    const viewCamera = new THREE.PerspectiveCamera(55, 1, 0.01, 10); viewCamera.name = 'viewCamera';

    const sky = createSky(G, { renderer, scene, viewScene, camera });
    const lights = createLights(G, scene, viewScene, camera);
    let post = null;
    const floatOk = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    if (floatOk && !params.has('nopost')) {
      try { post = createPost(renderer, scene, camera, viewScene, viewCamera); }
      catch (e) { console.warn('[gfx] post pipeline unavailable, falling back to forward rendering', e); post = null; }
    }
    if (!post) renderer.toneMapping = THREE.ACESFilmicToneMapping;

    // ---- state ------------------------------------------------------------------------------------------
    const resizers = new Set();
    const fx = { trauma: 0, damage: 0, damageT: 0, slowmo: 0, slowmoT: 0, vignette: 0, flashA: 0, flashT: 0, flashDur: 0.2, exposureMul: 1 };
    const flashCol = new THREE.Color(1, 1, 1), tmpCol = new THREE.Color(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
    const look = { y: 0, p: 0, on: false };      // where the camera looked last frame (motion blur)
    const saved = { p: new THREE.Vector3(), rx: 0, ry: 0, rz: 0 };
    const st = { fps: 60, ms: 16.7, calls: 0, tris: 0, meanCalls: 0, n: 0, c: [0, 0, 0, 0, 0, 0], t: [0, 0, 0, 0, 0, 0], frame: 0 };
    let lost = false, P = PRESETS.medium, dyn = 1, pixelRatio = 1, lastW = 0, lastH = 0, lastScale = 0, lastPR = 0, appliedName = '';
    const guess = guessQuality(renderer.getContext());

    function resize(force) {
      const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
      const pr = Math.min(window.devicePixelRatio || 1, P.maxPixelRatio);
      const scale = clamp(P.renderScale * clamp(S.get('resolutionScale') ?? 1, 0.5, 1) * dyn, 0.3, 1);
      if (!force && w === lastW && h === lastH && scale === lastScale && pr === lastPR) return;
      const sizeChanged = w !== lastW || h !== lastH || pr !== lastPR;
      lastW = w; lastH = h; lastScale = scale; lastPR = pr;
      if (sizeChanged || force) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); }
      pixelRatio = pr * scale;
      post?.setSize(w * pr * scale, h * pr * scale);
      if (post) post.uniforms.uGrainScale.value = 1 / Math.max(1, Math.round(pr));
      camera.aspect = viewCamera.aspect = w / h; camera.updateProjectionMatrix(); viewCamera.updateProjectionMatrix();
      sky.configure({ pixelRatio: pr * scale });
      if (sizeChanged) for (const fn of resizers) { try { fn(w, h); } catch (e) { console.error(e); } }
    }

    function applyQuality(name, preset, dynScale) {
      P = preset; dyn = dynScale;
      if (name !== appliedName) {
        appliedName = name; api.quality = name;
        configure();
        G.bus.emit('gfx:quality', { quality: name, auto: quality.state.auto });
      }
      resize();
    }
    /** Push the preset and the user's toggles into every subsystem. */
    function configure() {
      const shadows = S.get('shadows') !== false;
      renderer.shadowMap.type = P.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      lights.configure({ points: P.points, spots: P.spots, shadowSpots: P.shadowSpots, spotShadowMap: P.spotShadowMap, viewLights: P.viewLights, shadows });
      sky.setShadows({ enabled: shadows, map: P.shadowMap, dist: P.shadowDist, every: P.shadowEvery, soft: P.shadowSoft });
      sky.configure({ stars: P.stars, bgMax: P.skyBg, envSteps: P.envSteps });
      post?.configure({ msaa: P.msaa, fxaa: P.fxaa, ao: P.ao, aoSamples: P.aoSamples, aoOn: S.get('ao') !== false, bloomOn: S.get('bloom') !== false, bloomMips: P.bloomMips, aces: params.has('aces') });
      G.assets?.setTextureCap?.(P.texColor, P.texData);
      try { G.assets?.setMaxAnisotropy?.(Math.min(P.anisotropy, renderer.capabilities.getMaxAnisotropy())); } catch { /* optional */ }
      resize(true);
    }
    const quality = createQuality({ requested: 'auto', guess: guess.preset, apply: applyQuality });

    // ---- frame ------------------------------------------------------------------------------------------
    function render(rawDt) {
      if (lost) return;
      const dt = clamp(rawDt || 0.016, 0.0001, 0.1), real = G.time?.real || 0;
      st.frame++;
      st.ms += (dt * 1000 - st.ms) * 0.06; st.fps = 1000 / Math.max(st.ms, 0.01);
      quality.update(dt, !G.ready || G.state.mode === 'boot' || document.hidden);
      if (window.innerWidth !== lastW || window.innerHeight !== lastH) resize();

      sky.update(dt, real);
      lights.update(dt, G.time?.now || 0);

      // transient effects
      fx.damage = damp(fx.damage, fx.damageT, 18, dt); fx.slowmo = damp(fx.slowmo, fx.slowmoT, 9, dt);
      let flash = 0;
      if (fx.flashA > 0) { fx.flashT += dt; const k = 1 - fx.flashT / fx.flashDur; if (k <= 0) fx.flashA = 0; else flash = fx.flashA * k * k; }
      const c = sky.state;
      if (post) {
        const u = post.uniforms;
        const exposure = c.exposure * fx.exposureMul * (1 + 0.25 * sky.interior);
        u.uExposure.value = exposure; post.bloom.pre.uniforms.uExposure.value = exposure;
        u.uBloom.value = c.bloom * post.bloom.norm;
        u.uContrast.value = c.contrast; u.uSaturation.value = c.saturation; u.uLift.value = c.lift;
        u.uVignette.value = clamp(c.vignette + fx.vignette * 0.5 + fx.slowmo * 0.18, 0, 0.9);
        u.uTint.value.set(c.tint.r, c.tint.g, c.tint.b); u.uShadowTint.value.set(c.shadowTint.r, c.shadowTint.g, c.shadowTint.b); u.uHighlightTint.value.set(c.highlightTint.r, c.highlightTint.g, c.highlightTint.b);
        u.uLook.value.set(c.lookPower, c.lookSat);
        u.uDamage.value = fx.damage; u.uSlowmo.value = fx.slowmo;
        u.uGrain.value = S.get('filmGrain') !== false ? 0.032 : 0; u.uTime.value = real % 1000;
        u.uFlash.value.set(flashCol.r, flashCol.g, flashCol.b, flash);
        const ca = fx.damage * 0.012 + fx.slowmo * 0.007;
        if ((ca > 0.0005) !== post.grade.caOn) { post.grade.caOn = ca > 0.0005; post.grade.features({ bloom: post.bloom.enabled, ca: post.grade.caOn, aces: params.has('aces') }); }
        u.uCa.value = ca;
        // motion blur: how far the view turned per 60th of a second, as a part of the picture (a 180 degree shutter)
        camera.getWorldDirection(tmpV);
        const yw = Math.atan2(-tmpV.x, -tmpV.z), pt = Math.asin(clamp(tmpV.y, -1, 1));
        if (S.get('motionBlur') && look.on && dt > 0 && G.state.mode === 'play') {
          let dy = yw - look.y; if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
          const f = 0.5 / 60 / dt, vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
          if (Math.abs(dy) < 0.8) u.uMotion.value.set(clamp((dy * f) / hf, -0.045, 0.045), clamp((-(pt - look.p) * f) / vf, -0.045, 0.045)); else u.uMotion.value.set(0, 0);
        } else u.uMotion.value.set(0, 0);
        look.y = yw; look.p = pt; look.on = true;
      } else renderer.toneMappingExposure = c.exposure * 0.9;

      // camera shake: applied for the draw only, then put back exactly
      fx.trauma = Math.max(0, fx.trauma - dt * 1.5);
      const sh = fx.trauma * fx.trauma * clamp(S.get('screenShake') ?? 1, 0, 2);
      const shaking = sh > 0.0004;
      saved.p.copy(camera.position); saved.rx = camera.rotation.x; saved.ry = camera.rotation.y; saved.rz = camera.rotation.z;
      if (shaking) {
        const t = real * 34;
        tmpE.set(sh * 0.02 * sn(t, 1), sh * 0.022 * sn(t * 1.1, 2), sh * 0.032 * sn(t * 0.9, 3), 'YXZ');
        camera.quaternion.multiply(tmpQ.setFromEuler(tmpE));
        tmpV.set(sn(t * 1.2, 4), sn(t * 1.3, 5), 0).multiplyScalar(sh * 0.03).applyQuaternion(camera.quaternion); camera.position.add(tmpV);
      }
      // The city is built on whole metres. A camera on a whole metre at a right angle (every checkpoint) has polygon corners exactly in its
      // own plane, and such a triangle can smear across the picture. A millimetre off the grid rules that out.
      camera.position.x += 0.0011; camera.position.z += 0.0013; camera.updateMatrixWorld();
      renderer.info.reset();
      if (post) post.render(dt);
      else {
        renderer.setRenderTarget(null); renderer.clear(true, true, false); renderer.render(scene, camera);
        renderer.clearDepth(); renderer.render(viewScene, viewCamera);
      }
      // Shadows are drawn every second or third frame, so one frame says little: keep the heaviest and the mean of the last six.
      const k = st.n++ % 6; st.c[k] = renderer.info.render.calls; st.t[k] = renderer.info.render.triangles;
      st.calls = Math.max(...st.c); st.tris = Math.max(...st.t); st.meanCalls = st.c.reduce((x, y) => x + y, 0) / Math.min(6, st.n);
      camera.position.copy(saved.p); camera.rotation.set(saved.rx, saved.ry, saved.rz); camera.updateMatrixWorld();
    }

    // ---- public API -------------------------------------------------------------------------------------
    const api = {
      renderer, scene, camera, viewScene, viewCamera, sun: sky.sun, sky, post, lights: { add: lights.add, pooled: true, manager: lights },
      render, quality: 'medium', timeOfDay: 'dusk', baseFov: S.get('fov') || 80, gpu: guess.gpu,
      /** Set the quality preset: 'low' | 'medium' | 'high' | 'ultra' | 'auto'. Does not write to settings. */
      setQuality(q) { quality.set(PRESETS[q] ? q : 'auto'); },
      /** Change time of day: 'dusk' | 'night' | 'dawn'. opts.fade in seconds (0 or omitted cuts). Returns a promise that resolves when done. */
      setTimeOfDay(name, opts) { if (!TIMES[name]) return Promise.resolve(); api.timeOfDay = name; G.bus.emit('gfx:timeofday', { name }); return sky.setTimeOfDay(name, opts); },
      /** Set the world camera's vertical field of view in degrees (the player drives sprint and aim zoom through this). */
      setFov(deg) { if (camera.fov !== deg) { camera.fov = deg; camera.updateProjectionMatrix(); } },
      /** Add camera-shake trauma, 0 to 1. Decays by itself; scaled by the screenShake setting. */
      shake(trauma) { fx.trauma = Math.min(1, fx.trauma + Math.max(0, trauma || 0)); },
      /** Full-screen colour flash that fades over `seconds`. Toned down by the reduceFlashes setting. */
      flash(hex, strength = 0.5, seconds = 0.2) {
        let a = clamp(strength, 0, 1), d = Math.max(0.05, seconds);
        if (S.get('reduceFlashes')) { a = Math.min(a * 0.3, 0.2); d = Math.max(d, 0.35); }
        if (a < fx.flashA * (1 - fx.flashT / fx.flashDur) ** 2) return;
        tmpCol.set(hex).getRGB(flashCol, THREE.SRGBColorSpace);
        fx.flashA = a; fx.flashDur = d; fx.flashT = 0;
      },
      /** Extra vignette, 0 to 1, on top of the time-of-day base (aim down sights, low health). */
      setVignette(x) { fx.vignette = clamp(x || 0, 0, 1); },
      /** Red damage pressure at the frame edges, 0 to 1. */
      setDamageOverlay(x) { fx.damageT = clamp(x || 0, 0, 1); },
      /** Slow-motion look (desaturated, cool, fringed), 0 to 1. */
      setSlowmoFx(x) { fx.slowmoT = clamp(x || 0, 0, 1); },
      /** Light the world and the weapon for one shot. `intensity` in candela, e.g. 30 to 90. */
      muzzleFlash(hex = 0x9fd8ff, intensity = 40) { lights.muzzleFlash(hex, S.get('reduceFlashes') ? intensity * 0.4 : intensity); },
      /** 0 outdoors to 1 indoors / underground: dims sky light and fog. null returns to automatic (from world zones). */
      setInterior(x) { sky.setInterior(x); },
      /** Multiply scene exposure (cutscene fades, flashbang recovery). 1 is neutral. */
      setExposure(x) { fx.exposureMul = clamp(x ?? 1, 0, 4); },
      /** Frame statistics: { fps, ms, calls, tris, lights, virtualLights, quality, auto, pixelRatio, scale, width, height, timeOfDay, programs, textures, geometries, view }. */
      stats() {
        return {
          fps: Math.round(st.fps), ms: +st.ms.toFixed(2), calls: st.calls, meanCalls: Math.round(st.meanCalls), tris: st.tris, lights: lights.active, virtualLights: lights.count, pool: lights.pool,
          quality: api.quality, auto: quality.state.auto, pixelRatio: +pixelRatio.toFixed(3), scale: dyn, width: post?.size.w || lastW, height: post?.size.h || lastH,
          timeOfDay: api.timeOfDay, programs: renderer.info.programs?.length || 0, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
          view: !!post?.scenePass.viewActive, post: !!post, contextLost: lost,
        };
      },
      /** Subscribe to canvas size changes: fn(cssWidth, cssHeight). Returns an unsubscribe function. */
      onResize(fn) { resizers.add(fn); return () => resizers.delete(fn); },
      /** Resolves when the current sky (HDRI or fallback) is loaded and applied. */
      whenReady: () => readyPromise,
    };
    G.renderer = renderer; G.scene = scene; G.camera = camera; G.gfx = api;

    // ---- wiring -----------------------------------------------------------------------------------------
    window.addEventListener('resize', () => resize());
    G.bus.on('settings:changed', ({ key, value }) => {
      if (key === 'quality') { if (!params.get('q')) quality.set(PRESETS[value] ? value : 'auto'); }
      else if (key === 'resolutionScale') resize();
      else if (key === 'fov') { api.baseFov = value; api.setFov(value); }
      else if (key === 'shadows' || key === 'bloom' || key === 'ao') configure();
    });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; console.warn('[gfx] WebGL context lost'); G.bus.emit('gfx:contextlost', {}); }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      // three has already rebuilt its GL state; redo what lives only in render targets
      try { sky.rebuild(); lights.rebuild(); resize(true); } catch (e) { console.error('[gfx] restore failed', e); }
      lost = false; console.warn('[gfx] WebGL context restored'); G.bus.emit('gfx:contextrestored', {});
    }, false);
    G.bus.on('session:start', () => lights.snap());
    G.bus.on('player:respawn', () => lights.snap());

    const q = params.get('q');
    quality.set(PRESETS[q] ? q : (PRESETS[S.get('quality')] ? S.get('quality') : 'auto'));
    const tod = TIMES[params.get('tod')] ? params.get('tod') : 'dusk';
    api.timeOfDay = tod;
    const readyPromise = sky.setTimeOfDay(tod, { fade: 0 }).catch((e) => console.error('[gfx] sky failed', e));
    this._G = G;
  },

  async ready(G) {
    await G.gfx.whenReady();
    const next = { dusk: 'night', night: 'dawn' }[G.gfx.timeOfDay];       // the campaign runs dusk -> night -> dawn
    if (next) setTimeout(() => G.gfx.sky.preload(next), 6000);
    if (params.has('gallery')) { try { const m = await import('../dev/gfx-gallery.js'); await m.build(G); } catch (e) { console.error('[gfx] gallery failed', e); } }
  },
};
