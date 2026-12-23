// Helix Control: the Helix core itself, the moving light at the centre of the hall. A double helix turns inside a glass
// column, two collars counter-rotate round it, rings of charge run down to the emitter and a shaft of light falls on the
// dock. One colour drives everything: WARDEN's red, amber while the guardian is down, warm white once the table is right.
import * as THREE from 'three';
import { B, CX, CZ, MAT } from './shared.js';

const Y0 = 3.15, Y1 = 10.85, H = Y1 - Y0, RAD = 1.18, TURNS = 2.6;
/** Looks by building state: colour (linear, before gain), gain, pulse depth, pulse speed (Hz), spin (rad/s). */
export const LOOKS = {
  alarm: { color: [1.0, 0.13, 0.045], gain: 2.6, depth: 0.42, rate: 0.62, spin: 0.55, shaft: 0.5 },
  fight: { color: [1.0, 0.2, 0.05], gain: 3.3, depth: 0.5, rate: 1.1, spin: 1.3, shaft: 0.62 },
  down: { color: [1.0, 0.5, 0.14], gain: 1.5, depth: 0.2, rate: 0.3, spin: 0.2, shaft: 0.3 },
  calm: { color: [1.0, 0.8, 0.55], gain: 2.7, depth: 0.07, rate: 0.16, spin: 0.32, shaft: 0.5 },
};

const GLOW_VERT = 'varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';
const RIM_FRAG = 'uniform vec3 uColor; uniform float uK; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float e = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y); gl_FragColor = vec4(uColor * uK * (0.10 + 0.9 * pow(f, 2.6)) * e, 1.0); }';
const SHAFT_FRAG = 'uniform vec3 uColor; uniform float uK; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float band = 0.86 + 0.14 * sin(vUv.y * 34.0 + uT * 3.0) * sin(vUv.x * 50.0 + uT * 0.7); float fall = mix(0.18, 1.0, pow(vUv.y, 1.6)); gl_FragColor = vec4(uColor * uK * pow(f, 1.7) * fall * band, 1.0); }';
const DISC_FRAG = 'uniform vec3 uColor; uniform float uK; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.7); gl_FragColor = vec4(uColor * uK * a, 1.0); }';

/** Build the core. Returns { set(name, snap), update(dt), look } */
export function buildReactor(kit) {
  const root = new THREE.Group(); root.name = 'control:core'; root.position.set(CX, 0, CZ); kit.core.dynamic.add(root);
  const color = new THREE.Color(1, 0.13, 0.045), uColor = { value: color }, time = { value: 0 };
  const hot = new THREE.MeshBasicMaterial({ color: 0xffffff }), dim = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const add = (frag, k) => new THREE.ShaderMaterial({ uniforms: { uColor, uK: { value: k }, uT: time }, vertexShader: GLOW_VERT, fragmentShader: frag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

  // the helix: two strands, rungs and the nodes where they meet
  const helix = new THREE.Group(); root.add(helix);
  const pt = (t, ph, r = RAD) => new THREE.Vector3(Math.cos(t * TURNS * Math.PI * 2 + ph) * r, Y0 + 0.25 + t * (H - 0.5), Math.sin(t * TURNS * Math.PI * 2 + ph) * r);
  for (const ph of [0, Math.PI]) { const pts = []; for (let i = 0; i <= 60; i++) pts.push(pt(i / 60, ph)); helix.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.085, 7, false), hot)); }
  const N = 27, rung = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.026, 0.026, RAD * 2, 5), dim, N), node = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), hot, N * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, a = pt(t, 0), b = pt(t, Math.PI), d = b.clone().sub(a).normalize();
    rung.setMatrixAt(i, m.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, d), one));
    node.setMatrixAt(i * 2, m.compose(a, q.identity(), one)); node.setMatrixAt(i * 2 + 1, m.compose(b, q.identity(), one));
  }
  rung.frustumCulled = node.frustumCulled = false; helix.add(rung, node);

  // rings of charge falling through the column
  const P = 5, charge = new THREE.InstancedMesh(new THREE.TorusGeometry(1.62, 0.028, 6, 40), hot, P); charge.frustumCulled = false; root.add(charge);
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), v = new THREE.Vector3(), s3 = new THREE.Vector3();

  // glass, emitter, shaft, and the pool of light on the dock
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.86, 1.86, H, 40, 1, true), add(RIM_FRAG, 0.5)); tube.position.y = (Y0 + Y1) / 2; tube.renderOrder = 5; root.add(tube);
  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.45, 0.1, 32), hot); emitter.position.y = 3.02; root.add(emitter);
  const shaftH = 3.0 - B, shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 3.0, shaftH, 36, 1, true), add(SHAFT_FRAG, 0.5)); shaft.position.y = B + shaftH / 2; shaft.renderOrder = 6; root.add(shaft);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), add(DISC_FRAG, 0.3)); disc.rotation.x = -Math.PI / 2; disc.position.y = B + 0.03; disc.renderOrder = 4; root.add(disc);

  // two steel collars that turn against each other
  const collar = (r, y) => {
    const g = kit.dynamic(() => {
      const c = kit.core, F = kit.F, dark = c.mat(MAT.dark), steel = c.mat(MAT.steel);
      for (let i = 0; i < 24; i++) { if (i % 8 === 7) continue; const a = (i / 24) * Math.PI * 2; c.box(i % 8 === 3 ? steel : dark, Math.sin(a) * r, 0, Math.cos(a) * r, 0.86 * (r / 3.2), i % 8 === 3 ? 0.62 : 0.3, i % 8 === 3 ? 0.46 : 0.26, a, F.ALL); }
    });
    g.position.set(CX, y, CZ); g.name = 'control:collar';
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.1, 0.04), hot, 6); lamps.frustumCulled = false;
    for (let k = 0; k < 6; k++) { const a = ((k * 4 + 1.0) / 24) * Math.PI * 2; lamps.setMatrixAt(k, m.compose(v.set(Math.sin(a) * (r + 0.15), 0, Math.cos(a) * (r + 0.15)), q.setFromAxisAngle(up, a), one)); }
    g.add(lamps);
    return g;
  };
  const c1 = collar(3.0, 4.4), c2 = collar(3.35, 7.2);

  let look = LOOKS.alarm, name = 'alarm', t = 0, phase = 0, gain = look.gain, depth = look.depth, spin = look.spin, sh = look.shaft, burst = 0;
  const target = new THREE.Color().setRGB(...look.color), base = target.clone();
  const api = {
    get look() { return name; },
    /** Change the look. snap skips the cross-fade (after a load). */
    set(next, snap = false) { if (!LOOKS[next]) return; if (next !== name) { name = next; look = LOOKS[next]; target.setRGB(...look.color); } if (snap) { base.copy(target); gain = look.gain; depth = look.depth; spin = look.spin; sh = look.shaft; } },
    /** One bright beat (stage changes, the correction). */
    burst(k = 1) { burst = Math.max(burst, k); },
    update(dt) {
      if (!(dt > 0)) return;
      t += dt; time.value = t; const k = 1 - Math.exp(-dt * 1.3);
      base.lerp(target, k); gain += (look.gain - gain) * k; depth += (look.depth - depth) * k; spin += (look.spin - spin) * k; sh += (look.shaft - sh) * k; burst *= Math.exp(-dt * 1.6);
      phase += dt * look.rate * Math.PI * 2;
      const beat = Math.pow(0.5 + 0.5 * Math.sin(phase), 2), level = 1 - depth + depth * beat + burst * 1.4;
      color.copy(base).multiplyScalar(gain * level); hot.color.copy(color); dim.color.copy(base).multiplyScalar(gain * level * 0.45);
      tube.material.uniforms.uK.value = 0.34; shaft.material.uniforms.uK.value = sh * 0.17; disc.material.uniforms.uK.value = sh * 0.2;
      helix.rotation.y += dt * spin; c1.rotation.y += dt * spin * 0.42; c2.rotation.y -= dt * spin * 0.3;
      for (let i = 0; i < P; i++) { const f = 1 - ((t * (0.09 + spin * 0.11) + i / P) % 1); v.set(0, Y0 + f * H, 0); const r = 1 - 0.12 * Math.abs(f - 0.5); charge.setMatrixAt(i, m.compose(v, flatQ, s3.set(r, r, 1))); }
      charge.instanceMatrix.needsUpdate = true;
    },
  };
  api.update(0.001);
  return api;
}
