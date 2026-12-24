// Kit detail: decals, puddles, signs, lights (fixture + virtual light + glow + ground pool), emitters,
// street lamps and other small composites.
import * as THREE from 'three';
import { F, yawOf } from './core.js';

const DEG = Math.PI / 180;
const DARK = { name: 'metal_painted', color: '#25282c', roughness: 0.5 };
const FONT = '"Arial Narrow", "Helvetica Neue", "Liberation Sans Narrow", Arial, sans-serif';

/** Light presets by kind. Intensities are in the graphics stream's units (candela-like); tune here. */
export const LIGHT_KINDS = {
  street: { color: 0xffc78a, intensity: 240, range: 24, glow: 1.5, pool: 7.5, priority: 2 },
  post: { color: 0xffd6a0, intensity: 90, range: 14, glow: 1.0, pool: 5, priority: 2 },
  interior: { color: 0xffe9cc, intensity: 28, range: 10, glow: 0.55, pool: 3.2, priority: 1 },
  highbay: { color: 0xfff0d8, intensity: 80, range: 18, glow: 0.9, pool: 6, priority: 1 },
  wall: { color: 0xffd9a8, intensity: 14, range: 7, glow: 0.45, pool: 2.4, priority: 1 },
  emergency: { color: 0xff3524, intensity: 10, range: 8, glow: 0.6, pool: 2.6, flicker: 'pulse', always: true, priority: 1 },
  fire: { color: 0xff7a2a, intensity: 34, range: 10, glow: 1.1, pool: 3.5, flicker: 'fire', always: true, priority: 2 },
  sign: { color: 0xff4f9a, intensity: 12, range: 8, glow: 0.8, pool: 2.6, priority: 0 },
  hazard: { color: 0xff8a1a, intensity: 6, range: 6, glow: 0.35, pool: 0, flicker: 'blink', always: true, priority: 0 },
  beacon: { color: 0xff2a1a, intensity: 0, range: 0, glow: 1.2, pool: 0, flicker: 'pulse', always: true, virtual: false, priority: 0 },
  flood: { color: 0xeaf2ff, intensity: 260, range: 34, glow: 1.4, pool: 9, type: 'spot', angle: 0.8, priority: 2 },
  screen: { color: 0x66d9ff, intensity: 3, range: 3.5, glow: 0.3, pool: 0, priority: 0 },
};
/** Emitter presets by kind. */
export const EMITTER_KINDS = {
  steam: { rate: 7, life: 2.8, size: [0.25, 1.7], vel: [0, 0.95, 0], spread: 0.22, color: [0.5, 0.52, 0.55], alpha: 0.2, sound: 'steam' },
  smoke: { rate: 5, life: 4.6, size: [0.4, 2.6], vel: [0, 0.75, 0], spread: 0.2, color: [0.05, 0.05, 0.055], alpha: 0.42 },
  fire: { rate: 26, life: 0.62, size: [0.5, 0.08], vel: [0, 1.7, 0], spread: 0.25, color: [1.0, 0.42, 0.1], alpha: 0.9, add: true, sound: 'fire' },
  sparks: { burst: [1.2, 4.2, 14], life: 0.55, size: [0.05, 0.02], vel: [0, 1.2, 0], spread: 2.6, gravity: -9.8, color: [1.0, 0.82, 0.45], alpha: 1, add: true, sound: 'sparks' },
  drip: { rate: 1.1, life: 0.9, size: [0.035, 0.035], vel: [0, -0.2, 0], spread: 0.01, gravity: -9.8, color: [0.6, 0.7, 0.8], alpha: 0.7, sound: 'drip' },
  dust: { rate: 5, life: 5.5, size: [0.025, 0.025], vel: [0.05, 0.02, 0.03], spread: 0.12, volume: 2.2, color: [0.55, 0.5, 0.42], alpha: 0.35, add: true },
};

export function installDetail(kit, core) {
  const M = (s) => core.mat(s), G = core.G, variants = new Map();
  const decalName = (type, r) => {
    let n = variants.get(type);
    if (n === undefined) { n = 0; if (G.mats?.has) { while (G.mats.has(`decal_${type}_${n + 1}`)) n++; } else n = 3; variants.set(type, n); }
    return n > 0 ? `decal_${type}_${1 + Math.floor(r * n) % n}` : 'decal_' + type;
  };
  let seq = 0;
  /**
   * Weathering decal on any flat surface. type: crack | stain | leak | oil | manhole | tiremarks | damage | grime |
   * leaves | scorch. `pos` is the centre on the surface, `normal` the surface normal (default up), size metres
   * ([w, h] or one number), rot degrees about the normal, opacity 0..1.
   */
  kit.decal = (type, o = {}) => {
    // one texture variant per 128 m cell and two opacity levels, so a street's worth of decals stays a handful of draws
    const wp = core.P(o.pos), cell = Math.floor(wp[0] / 128) * 31 + Math.floor(wp[2] / 128) * 17 + type.length * 7, name = decalName(type, (((cell * 2654435761) >>> 0) % 1000) / 1000), op = o.opacity ?? 1;
    const mr = M(op < 0.6 ? { name, opacity: 0.5 } : name), n = o.normal || [0, 1, 0], [w, h] = Array.isArray(o.size) ? o.size : [o.size ?? 1.5, o.size ?? 1.5];
    const rot = (o.rot ?? 0) * DEG, p = o.pos, lift = o.lift ?? 0.014;
    let tx, ty, tz, bx, by, bz;
    if (Math.abs(n[1]) > 0.9) { tx = Math.cos(rot); ty = 0; tz = -Math.sin(rot); bx = -Math.sin(rot) * Math.sign(n[1]); by = 0; bz = -Math.cos(rot) * Math.sign(n[1]); }
    else { const l = Math.hypot(n[0], n[2]); const hx = n[2] / l, hz = -n[0] / l; tx = hx * Math.cos(rot); ty = Math.sin(rot); tz = hz * Math.cos(rot); bx = -hx * Math.sin(rot); by = Math.cos(rot); bz = -hz * Math.sin(rot); }
    const c = [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift], at = (i, j) => [c[0] + tx * w * i + bx * h * j, c[1] + ty * w * i + by * h * j, c[2] + tz * w * i + bz * h * j];
    core.flags({ detail: true, shadow: false }, () => core.quad(mr, at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5), { uv: [0, 0, 1, 1] }));
  };
  /** Puddle: a mirror-smooth film on the ground. pos = centre on the ground, size [w, d] metres. */
  kit.puddle = (o = {}) => {
    const [w, d] = Array.isArray(o.size) ? o.size : [o.size ?? 2, (o.size ?? 2) * 0.7], p = o.pos, a = (o.rot ?? 0) * DEG, c = Math.cos(a), s = Math.sin(a), y = p[1] + 0.006;
    const at = (i, j) => [p[0] + c * w * i + s * d * j, y, p[2] - s * w * i + c * d * j];
    core.flags({ shadow: false }, () => core.quad(core.own.puddle(seq++), at(-0.5, 0.5), at(0.5, 0.5), at(0.5, -0.5), at(-0.5, -0.5), { uv: [0, 0, 1, 1] }));
  };

  const STYLES = {
    street: { bg: '#1f5c3a', fg: '#f2f2ec', border: '#f2f2ec', pad: 0.12 }, shop: { fg: '#e9e4d4', pad: 0.04 }, neon: { fg: '#ff5fa8', glow: true, pad: 0.16, emissive: true },
    warning: { bg: '#e0ac16', fg: '#141414', border: '#141414', pad: 0.12 }, danger: { bg: '#b3261c', fg: '#f4f1ea', border: '#f4f1ea', pad: 0.12 }, info: { bg: '#e6e4dc', fg: '#1b1d20', border: '#1b1d20', pad: 0.12 },
    plate: { bg: '#3a3f45', fg: '#d9dde0', pad: 0.14 }, stencil: { fg: '#d9d5c8', pad: 0.04, worn: true, font: 'Impact, "Arial Black", sans-serif' }, led: { bg: '#0b0b0c', fg: '#ffb02e', pad: 0.14, emissive: true, mono: true },
    billboard: { bg: '#20262d', fg: '#f1ede2', border: '#0e1114', pad: 0.1 }, castellan: { bg: '#e7e4da', fg: '#15171a', border: '#c8361f', pad: 0.12 },
  };
  /**
   * Text sign. style: street | shop | neon | warning | danger | info | plate | stencil | led | billboard | castellan.
   * pos = centre, facing = yaw the sign faces (degrees or n/e/s/w); flat:true lays it on the ground reading towards `facing`.
   * width/height in metres (width is fitted to the text when omitted). neon and led glow and follow `zone`.
   */
  kit.sign = (o = {}) => {
    const st = { ...(STYLES[o.style] || STYLES.info), ...(o.color ? { fg: o.color } : {}), ...(o.bg ? { bg: o.bg } : {}) }, lines = String(o.text ?? '').split('\n');
    const h = o.height ?? 0.3 * lines.length, longest = lines.reduce((a, l) => Math.max(a, l.length), 1), w = o.width ?? Math.max(h, (h / lines.length) * 0.56 * longest + h * 0.5);
    const ph = Math.round(Math.min(320, Math.max(40, h * 300))), pw = Math.round(Math.min(1600, ph * (w / h)));
    const zone = st.emissive ? (o.zone === undefined ? core.zoneDefault() : o.zone) || 'always' : null;
    const rect = core.own.signRect(pw, ph, (x, X, Y, W, H) => {
      if (st.bg) { x.fillStyle = st.bg; x.fillRect(X, Y, W, H); } else x.clearRect(X, Y, W, H);
      if (st.border) { x.strokeStyle = st.border; x.lineWidth = Math.max(2, H * 0.05); x.strokeRect(X + x.lineWidth, Y + x.lineWidth, W - 2 * x.lineWidth, H - 2 * x.lineWidth); }
      const lh = (H * (1 - st.pad * 2)) / lines.length; let fs = lh * 0.86;
      x.font = `700 ${fs}px ${st.font || FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const maxW = Math.max(...lines.map((l) => x.measureText(l).width)); if (maxW > W * (1 - st.pad)) { fs *= (W * (1 - st.pad)) / maxW; x.font = `700 ${fs}px ${st.font || FONT}`; }
      lines.forEach((l, i) => {
        const cy = Y + H * st.pad + lh * (i + 0.5);
        if (st.glow) { x.shadowColor = st.fg; x.shadowBlur = H * 0.12; x.strokeStyle = st.fg; x.lineWidth = Math.max(2, fs * 0.09); x.strokeText(l, X + W / 2, cy); x.shadowBlur = 0; x.fillStyle = '#fff'; x.globalAlpha = 0.35; x.fillText(l, X + W / 2, cy); x.globalAlpha = 1; }
        else { x.fillStyle = st.fg; x.fillText(l, X + W / 2, cy); }
      });
      if (st.worn) { x.globalCompositeOperation = 'destination-out'; const r = core.rng('w' + o.text); for (let i = 0; i < W * H / 60; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.9})`; x.fillRect(X + r() * W, Y + r() * H, 1 + r() * 3, 1 + r() * 2); } x.globalCompositeOperation = 'source-over'; }
      if (st.mono) { x.fillStyle = 'rgba(0,0,0,0.45)'; for (let i = 0; i < H; i += 3) x.fillRect(X, Y + i, W, 1); for (let i = 0; i < W; i += 3) x.fillRect(X + i, Y, 1, H); }
    }, `${o.style}|${o.text}|${pw}x${ph}|${st.fg}|${st.bg}`);
    const mr = core.own.signMat(rect.page, zone), p = o.pos, yaw = yawOf(o.facing ?? 0) * DEG, lift = o.lift ?? 0.012;
    let n, rt, up;
    if (o.flat) { n = [0, 1, 0]; up = [-Math.sin(yaw), 0, -Math.cos(yaw)]; rt = [Math.cos(yaw), 0, -Math.sin(yaw)]; }
    else { n = [-Math.sin(yaw), 0, -Math.cos(yaw)]; rt = [-Math.cos(yaw), 0, Math.sin(yaw)]; up = [0, 1, 0]; }
    const at = (i, j, k = 1) => [p[0] + n[0] * lift * k + rt[0] * w * i * k + up[0] * h * j, p[1] + n[1] * lift * k + up[1] * h * j, p[2] + n[2] * lift * k + rt[2] * w * i * k + up[2] * h * j];
    core.flags({ shadow: false }, () => {
      core.quad(mr, at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5), { uv: rect.uv });
      if (o.double) core.quad(mr, at(-0.5, -0.5, -1), at(0.5, -0.5, -1), at(0.5, 0.5, -1), at(-0.5, 0.5, -1), { uv: rect.uv });
    });
    if (o.backing) { const b = M(o.backing === true ? DARK : o.backing); core.box(b, p[0] - n[0] * 0.02, p[1], p[2] - n[2] * 0.02, w + 0.06, h + 0.06, 0.04, yaw, F.ALL); }
    if (st.glow && o.light !== false) kit.light({ kind: 'sign', pos: [p[0] + n[0] * 0.4, p[1], p[2] + n[2] * 0.4], zone, color: st.fg, fixture: false, pool: 2.2 });
  };

  /**
   * Light: registers a virtual light with the graphics stream and draws the fixture's glowing bulb, a soft glow
   * sprite and a pool of light on the ground, so it still reads when it is not one of the pooled real lights.
   * kind: street | post | interior | highbay | wall | emergency | fire | sign | hazard | beacon | flood | screen.
   * Lights follow power.<zone> (default: the sector's zone) unless always:true. flicker: 'flicker' | 'pulse' |
   * 'blink' | 'fire' | 'buzz'. fixture:false skips the fitting; pool:false (or a radius) and glow (size) tune the fakes.
   * @returns {object} the light record (pos, zone, color, intensity, range ...)
   */
  kit.light = (o = {}) => {
    const k = LIGHT_KINDS[o.kind || 'street'] || LIGHT_KINDS.street, kind = o.kind || 'street';
    const always = o.always ?? k.always ?? false, zone = always ? 'always' : (o.zone === undefined || o.zone === null ? core.zoneDefault() : o.zone);
    const color = new THREE.Color(o.color ?? k.color), p = o.pos;
    const rec = {
      kind, type: o.type || k.type || 'point', pos: core.V3(p), color, intensity: o.intensity ?? k.intensity, range: o.range ?? k.range, zone, flicker: o.flicker ?? k.flicker ?? null,
      glow: o.glow === false ? 0 : (typeof o.glow === 'number' ? o.glow : k.glow), pool: o.pool === false ? 0 : (typeof o.pool === 'number' ? o.pool : k.pool), virtual: (o.virtual ?? k.virtual ?? true) && (o.intensity ?? k.intensity) > 0,
      priority: o.priority ?? k.priority ?? 1, castShadow: !!o.castShadow, angle: o.angle ?? k.angle ?? 0.7, dir: null, id: o.id || null,
    };
    if (rec.type === 'spot') { const d = o.dir || [0, -1, 0], a = core.V3([p[0] + d[0], p[1] + d[1], p[2] + d[2]]); rec.dir = a.sub(rec.pos).normalize(); }
    core.reg.lights.push(rec);
    if (o.fixture !== false) {
      const em = core.own.emissive(zone), fr = M(DARK);
      core.colorRGB(color.r, color.g, color.b);
      core.flags({ shadow: false }, () => {
        if (kind === 'interior') { core.box(fr, p[0], p[1] + 0.05, p[2], 0.66, 0.06, 0.66, 0, F.SIDES | F.NY); core.box(em, p[0], p[1] + 0.016, p[2], 0.56, 0.01, 0.56, 0, F.NY | F.SIDES); }
        else if (kind === 'highbay') { core.cyl(fr, [p[0], p[1] + 0.25, p[2]], [p[0], p[1] + 0.9, p[2]], 0.012, 0.012, { segs: 4, caps: 0 }); core.cyl(fr, [p[0], p[1], p[2]], [p[0], p[1] + 0.25, p[2]], 0.27, 0.07, { segs: 10, caps: 2 }); core.cyl(em, [p[0], p[1] - 0.012, p[2]], [p[0], p[1], p[2]], 0.24, 0.24, { segs: 10, caps: 1 }); }
        else if (kind === 'wall') { const yaw = yawOf(o.facing ?? 0) * DEG; core.box(fr, p[0], p[1], p[2], 0.26, 0.13, 0.1, yaw, F.ALL); core.box(em, p[0] - Math.sin(yaw) * 0.045, p[1] - 0.02, p[2] - Math.cos(yaw) * 0.045, 0.2, 0.08, 0.04, yaw, F.ALL); }
        else if (kind === 'emergency') { core.cyl(fr, [p[0], p[1] + 0.06, p[2]], [p[0], p[1] + 0.12, p[2]], 0.07, 0.07, { segs: 8 }); core.cyl(em, [p[0], p[1] - 0.06, p[2]], [p[0], p[1] + 0.06, p[2]], 0.05, 0.06, { segs: 8, caps: 1 }); }
        else if (kind === 'hazard' || kind === 'beacon') core.box(em, p[0], p[1], p[2], 0.09, 0.07, 0.05, 0, F.ALL);
        else if (kind === 'flood') { const d = o.dir || [0, -1, 0]; core.box(fr, p[0], p[1] + 0.06, p[2], 0.4, 0.3, 0.22, Math.atan2(-d[0], -d[2]), F.ALL); core.box(em, p[0] + d[0] * 0.1, p[1] + d[1] * 0.1 + 0.04, p[2] + d[2] * 0.1, 0.32, 0.2, 0.06, Math.atan2(-d[0], -d[2]), F.ALL); }
      });
      core.color(null);
    }
    return rec;
  };

  /**
   * Particle emitter. kind: steam | sparks | smoke | fire | drip | dust. opts override the preset:
   * { pos, rate, life, size:[start, end], vel:[x, y, z], spread, color:[r, g, b], alpha, zone (only while powered) }.
   */
  kit.emitter = (o = {}) => {
    const k = EMITTER_KINDS[o.kind || 'steam'] || EMITTER_KINDS.steam;
    const rec = { ...k, ...o, kind: o.kind || 'steam', pos: core.V3(o.pos), zone: o.zone || null, acc: core.rng('emitter' + core.reg.emitters.length)(), next: 0 };
    core.reg.emitters.push(rec); return rec;
  };

  /**
   * Street lamp: pole, arm, lamp head and its light. rotY = the way the arm reaches (0 = north).
   * style: 'cobra' (8 m roadway lamp) | 'post' (4.2 m promenade lantern) | 'double'. zone defaults to the sector's.
   */
  kit.streetLamp = (o = {}) => {
    const style = o.style || 'cobra', pm = M(o.mat || { name: 'metal_painted', color: '#3b4046', roughness: 0.55, metalness: 0.6 }), zone = o.always ? 'always' : (o.zone ?? core.zoneDefault());
    core.push({ pos: o.pos, rotY: yawOf(o.rotY || 0) });
    const em = core.own.emissive(zone), c = new THREE.Color(o.color ?? (style === 'post' ? LIGHT_KINDS.post.color : LIGHT_KINDS.street.color));
    if (style === 'post') {
      const H = o.height ?? 4.2;
      core.cyl(pm, [0, 0, 0], [0, 0.5, 0], 0.11, 0.08, { segs: 8, caps: 0 }); core.cyl(pm, [0, 0.5, 0], [0, H - 0.35, 0], 0.055, 0.045, { segs: 8, caps: 0 });
      core.cyl(pm, [0, H - 0.35, 0], [0, H - 0.3, 0], 0.16, 0.16, { segs: 8 }); core.cyl(pm, [0, H, 0], [0, H + 0.12, 0], 0.2, 0.03, { segs: 8, caps: 1 });
      core.colorRGB(c.r, c.g, c.b); core.cyl(em, [0, H - 0.3, 0], [0, H, 0], 0.1, 0.15, { segs: 8, caps: 0 }); core.color(null);
      kit.light({ kind: 'post', pos: [0, H - 0.15, 0], zone, always: o.always, color: o.color, fixture: false, flicker: o.flicker });
      core.colBox(0, H / 2, 0, 0.2, H, 0.2, 0, 'metal');
    } else {
      const H = o.height ?? 8.2, arm = o.arm ?? 2.4, heads = style === 'double' ? [-1, 1] : [-1];
      core.box(pm, 0, 0.3, 0, 0.34, 0.6, 0.34, 0, F.NOBOTTOM); core.cyl(pm, [0, 0.6, 0], [0, H, 0], 0.095, 0.06, { segs: 8, caps: 2 });
      for (const s of heads) {
        kit._strut(pm, [0, H - 0.5, 0], [0, H + 0.15, s * arm * 0.45], 0.07, 0.07, false); kit._strut(pm, [0, H + 0.15, s * arm * 0.45], [0, H + 0.2, s * arm], 0.06, 0.06, false);
        core.box(pm, 0, H + 0.17, s * (arm + 0.3), 0.3, 0.13, 0.8, 0, F.ALL);
        core.colorRGB(c.r, c.g, c.b); core.flags({ shadow: false }, () => core.box(em, 0, H + 0.1, s * (arm + 0.34), 0.22, 0.02, 0.56, 0, F.NY | F.SIDES)); core.color(null);
        kit.light({ kind: 'street', pos: [0, H, s * (arm + 0.34)], zone, always: o.always, color: o.color, fixture: false, flicker: o.flicker, intensity: o.intensity });
      }
      core.colBox(0, H / 2, 0, 0.3, H, 0.3, 0, 'metal');
    }
    core.pop();
  };

  /** Burning barrel: a drum with fire, smoke and a warm flickering light that needs no power. */
  kit.barrelFire = (o = {}) => {
    const p = o.pos; kit.prop('barrel', { pos: p, color: '#3a2f28', standIn: true });
    kit.emitter({ kind: 'fire', pos: [p[0], p[1] + 0.9, p[2]] }); kit.emitter({ kind: 'smoke', pos: [p[0], p[1] + 1.5, p[2]], rate: 2.5 });
    kit.light({ kind: 'fire', pos: [p[0], p[1] + 1.25, p[2]], fixture: false });
  };
}
