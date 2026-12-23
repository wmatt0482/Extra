// View-layer effects that belong to the weapon itself: the muzzle flash that sits on the emitter, and the
// lance scope (a full-screen mask with a reticle and a charge ring).
import * as THREE from 'three';

function flashTexture() {
  const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const c = cv.getContext('2d'), h = n / 2;
  let g = c.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, 'rgba(255,255,255,0.75)'); g.addColorStop(0.42, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, n, n);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3, len = h * (0.62 + (i % 3) * 0.16);
    c.save(); c.translate(h, h); c.rotate(a);
    g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, -3.5); c.lineTo(len, 0); c.lineTo(0, 3.5); c.fill(); c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Three crossed additive cards at the muzzle (design space, +X forward). fire() lights them for a few frames. */
export function createMuzzleFlash() {
  const group = new THREE.Group(); group.name = 'muzzleFlash'; group.visible = false;
  const mat = new THREE.MeshBasicMaterial({ map: flashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16).rotateY(Math.PI / 2), mat);
  const a = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.085).translate(0.085, 0, 0), mat), b = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.085).translate(0.085, 0, 0).rotateX(Math.PI / 2), mat);
  for (const m of [face, a, b]) { m.frustumCulled = false; m.renderOrder = 10; group.add(m); }
  const base = new THREE.Color(1, 1, 1); let t = 0, dur = 0.05, level = 1;
  return {
    group,
    setColor(hex) { base.set(hex); },
    /** @param {number} scale size multiplier @param {number} [hex] colour for this shot */
    fire(scale, hex) {
      if (hex !== undefined) base.set(hex);
      t = dur = 0.045 + Math.random() * 0.02; level = 2.4 + Math.random() * 0.9;
      group.visible = true; group.rotation.x = Math.random() * 6.28; group.scale.setScalar(scale * (0.8 + Math.random() * 0.45));
    },
    update(dt) {
      if (t <= 0) return;
      t -= dt;
      if (t <= 0) { group.visible = false; return; }
      const k = t / dur;
      mat.color.copy(base).lerp(WHITE, 0.35).multiplyScalar(level * k); mat.opacity = Math.min(1, k * 1.6);
    },
  };
}
const WHITE = new THREE.Color(1, 1, 1);

/** The lance scope: black surround, a fine reticle and a ring that fills as the shot charges. */
export function createScope() {
  const mat = new THREE.ShaderMaterial({
    name: 'zh.scope', transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uA: { value: 0 }, uAspect: { value: 16 / 9 }, uCharge: { value: 0 }, uColor: { value: new THREE.Color(0xb48cff) } },
    vertexShader: /* glsl */`varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`,
    fragmentShader: /* glsl */`
      uniform float uA, uAspect, uCharge; uniform vec3 uColor; varying vec2 vP;
      float line( float d, float w, float aa ) { return 1.0 - smoothstep( w, w + aa, abs( d ) ); }
      void main() {
        vec2 p = vec2( vP.x * uAspect, vP.y );
        float r = length( p ), aa = fwidth( p.y ) * 1.25, R = 0.9;
        float outside = smoothstep( R - 0.01, R + 0.006, r );
        float shade = smoothstep( R * 0.62, R, r ) * 0.42 + smoothstep( R - 0.05, R, r ) * 0.3;
        vec4 o = vec4( 0.0, 0.0, 0.0, max( outside, shade ) );
        float ax = abs( p.x ), ay = abs( p.y );
        float fine = max( line( p.y, 0.0009, aa ) * step( 0.035, ax ) * step( ax, 0.34 ), line( p.x, 0.0009, aa ) * step( 0.035, ay ) * step( ay, 0.34 ) );
        float post = max( line( p.y, 0.0052, aa ) * step( 0.34, ax ), line( p.x, 0.0052, aa ) * step( 0.34, ay ) * step( p.y, 0.0 ) );
        float ticks = 0.0;
        for ( int i = 1; i <= 4; i++ ) { float d = float( i ) * 0.075; ticks = max( ticks, line( ax - d, 0.0009, aa ) * step( ay, 0.012 ) ); ticks = max( ticks, line( p.y + d, 0.0009, aa ) * step( ax, 0.012 + 0.004 * float( i ) ) ); }
        float ret = max( max( fine, post ), ticks ) * ( 1.0 - outside );
        o = mix( o, vec4( 0.015, 0.015, 0.02, 1.0 ), ret * 0.92 );
        float ang = atan( p.x, p.y ) / 6.2831853; ang = ang < 0.0 ? ang + 1.0 : ang;
        float ringBase = line( r - 0.03, 0.0016, aa ) * ( 1.0 - outside );
        float lit = ringBase * step( ang, uCharge ) * step( 0.001, uCharge );
        o = mix( o, vec4( 0.02, 0.02, 0.03, 1.0 ), ringBase * 0.5 * ( 1.0 - lit ) );
        float dotc = 1.0 - smoothstep( 0.0028, 0.0028 + aa, r );
        float full = step( 0.999, uCharge );
        vec3 hot = uColor * ( 2.2 + 2.0 * full );
        o = mix( o, vec4( hot, 1.0 ), max( lit, dotc * ( 0.55 + 0.45 * full ) ) );
        o.a *= uA;
        gl_FragColor = o;
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.name = 'scope'; mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.visible = false;
  return {
    mesh,
    /** @param {number} a 0..1 @param {number} charge 0..1 @param {number} aspect @param {number} [hex] */
    set(a, charge, aspect, hex) { mesh.visible = a > 0.01; if (!mesh.visible) return; mat.uniforms.uA.value = a; mat.uniforms.uCharge.value = charge; mat.uniforms.uAspect.value = aspect; if (hex !== undefined) mat.uniforms.uColor.value.set(hex); },
  };
}
