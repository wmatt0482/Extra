// FOUNDATION PLACEHOLDER renderer: the GFX stream replaces this file and keeps the same G.gfx API
// (see docs/CONTRACTS.md, "GFX"). It exists so every other stream can render from day one.
import * as THREE from 'three';

export default {
  name: 'gfx', always: true,
  init(G) {
    const renderer = new THREE.WebGLRenderer({ canvas: G.canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x27303d); scene.fog = new THREE.FogExp2(0x27303d, 0.008);
    const camera = new THREE.PerspectiveCamera(G.settings.get('fov'), 1, 0.05, 900); camera.rotation.order = 'YXZ';
    const viewScene = new THREE.Scene();
    const viewCamera = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x3a3226, 1.1));
    viewScene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.6));
    const sun = new THREE.DirectionalLight(0xffe2c0, 2.2); sun.position.set(30, 50, 20); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 160 });
    scene.add(sun);
    const resizers = new Set();
    function resize() {
      const w = innerWidth, h = innerHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(w, h, false);
      camera.aspect = viewCamera.aspect = w / h; camera.updateProjectionMatrix(); viewCamera.updateProjectionMatrix();
      for (const fn of resizers) fn(w, h);
    }
    addEventListener('resize', resize); resize();
    let fps = 60;
    G.renderer = renderer; G.scene = scene; G.camera = camera;
    G.gfx = {
      renderer, scene, camera, viewScene, viewCamera, sun, quality: 'medium', timeOfDay: 'dusk', baseFov: G.settings.get('fov'),
      render(dt) {
        if (dt > 0) fps += (1 / dt - fps) * 0.05;
        renderer.autoClear = true; renderer.render(scene, camera);
        renderer.autoClear = false; renderer.clearDepth(); renderer.render(viewScene, viewCamera);
      },
      setQuality(q) { this.quality = q; }, setTimeOfDay(t) { this.timeOfDay = t; },
      setFov(f) { camera.fov = f; camera.updateProjectionMatrix(); },
      shake() {}, flash() {}, setVignette() {}, setDamageOverlay() {}, setSlowmoFx() {},
      lights: {
        add(desc) {
          const l = desc.type === 'spot' ? new THREE.SpotLight(desc.color, desc.intensity, desc.range, desc.angle || 0.6, 0.5) : new THREE.PointLight(desc.color, desc.intensity, desc.range);
          l.position.copy(desc.pos); scene.add(l);
          return { light: l, pos: l.position, set enabled(v) { l.visible = v; }, get enabled() { return l.visible; }, remove() { scene.remove(l); } };
        },
      },
      stats: () => ({ fps: Math.round(fps), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, quality: 'medium' }),
      onResize(fn) { resizers.add(fn); return () => resizers.delete(fn); },
    };
  },
};
