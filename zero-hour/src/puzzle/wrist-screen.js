// Stream PUZZLES. The LINK wrist computer's display: a 1024 x 768 canvas drawn from a plain state object.
// wrist.js owns the state and decides when to redraw; this file only knows how the device looks.
import { fitMath, drawMath } from './mathtext.js';

export const SCREEN_W = 1024, SCREEN_H = 768;

/** Display themes (the shop sells the alternatives as LINK skins). */
export const THEMES = {
  amber: { name: 'Calder Amber', bg: '#0a0704', glow: '#1c1206', ink: '#ffb224', hot: '#ffdc96', dim: '#a8782a', faint: '#4b3513', good: '#5be38a', bad: '#ff5d4a' },
  tide: { name: 'Tidewater', bg: '#041013', glow: '#06242b', ink: '#3fe0d0', hot: '#c2fff6', dim: '#2a9088', faint: '#12403f', good: '#8cf06a', bad: '#ff6a5a' },
  signal: { name: 'Signal Red', bg: '#0d0505', glow: '#2a0b0a', ink: '#ff6a4d', hot: '#ffd0c2', dim: '#a8452f', faint: '#4a1c14', good: '#6fe6a0', bad: '#ffd23f' },
  frost: { name: 'Harbor Frost', bg: '#060a10', glow: '#0e1c2e', ink: '#9cc9ff', hot: '#eef6ff', dim: '#5f80a8', faint: '#22344c', good: '#5be38a', bad: '#ff6a5a' },
};

const ease = (t) => 1 - (1 - t) ** 3;
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function wrap(ctx, text, maxW) {
  const out = []; let cur = '';
  for (const w of String(text).split(/\s+/)) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Create the wrist display.
 * @param {{ display: string, mono: string }} fonts CSS font-family lists
 * @returns {{ canvas: HTMLCanvasElement, draw(state: object): void, setTheme(id: string): void, theme: string }}
 */
export function createWristScreen(fonts) {
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_W; canvas.height = SCREEN_H;
  const ctx = canvas.getContext('2d');
  let T = THEMES.amber, themeId = 'amber';
  const disp = (px, weight = 600) => `${weight} ${Math.round(px)}px ${fonts.display}`;
  const mono = (px, weight = 500) => `${weight} ${Math.round(px)}px ${fonts.mono}`;
  const big = (px) => disp(px, 600);
  const space = (v) => { if ('letterSpacing' in ctx) ctx.letterSpacing = v + 'px'; };

  // scanlines and vignette are drawn once and stamped on every frame
  const overlay = document.createElement('canvas'); overlay.width = SCREEN_W; overlay.height = SCREEN_H;
  {
    const o = overlay.getContext('2d');
    o.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < SCREEN_H; y += 4) o.fillRect(0, y, SCREEN_W, 1);
    const g = o.createRadialGradient(SCREEN_W / 2, SCREEN_H / 2, SCREEN_H * 0.35, SCREEN_W / 2, SCREEN_H / 2, SCREEN_H * 0.82);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
    o.fillStyle = g; o.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }

  function background() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; space(0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const g = ctx.createRadialGradient(SCREEN_W / 2, 330, 40, SCREEN_W / 2, 330, 620);
    g.addColorStop(0, T.glow); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    ctx.strokeStyle = T.faint; ctx.lineWidth = 2; rr(ctx, 16, 16, SCREEN_W - 32, SCREEN_H - 32, 26); ctx.stroke();
  }

  const pipsWidth = (s) => { const n = Math.max(1, s.max | 0), w = n > 8 ? 26 : 38, gap = n > 8 ? 8 : 12; return n * w + (n - 1) * gap; };
  function pips(s, right, cy) {
    const n = Math.max(1, s.max | 0), w = n > 8 ? 26 : 38, h = 54, gap = n > 8 ? 8 : 12;
    let x = right - (n * w + (n - 1) * gap);
    for (let i = 0; i < n; i++, x += w + gap) {
      const full = i < s.cores;
      const pop = s.pop && s.pop.from <= i && i < s.pop.to ? clamp01(s.pop.age / 0.5) : 1;
      const k = full && pop < 1 ? 1 + 0.35 * (1 - ease(pop)) : 1;
      ctx.save(); ctx.translate(x + w / 2, cy); ctx.scale(k, k);
      rr(ctx, -w / 2, -h / 2, w, h, 9);
      if (full) {
        ctx.fillStyle = pop < 1 ? T.hot : T.ink; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, 8, 4); ctx.fill();
      } else { ctx.strokeStyle = T.faint; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.restore();
      if (full && pop < 1) { ctx.strokeStyle = T.hot; ctx.globalAlpha = 1 - pop; ctx.lineWidth = 3; rr(ctx, x - 14 * pop, cy - h / 2 - 14 * pop, w + 28 * pop, h + 28 * pop, 12); ctx.stroke(); ctx.globalAlpha = 1; }
    }
  }

  function header(s) {
    // brand plate
    ctx.fillStyle = T.ink; rr(ctx, 56, 46, 104, 38, 6); ctx.fill();
    ctx.fillStyle = T.bg; ctx.font = disp(28, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; space(5);
    ctx.fillText('LINK', 56 + 52 + 2, 66);
    ctx.textAlign = 'left'; ctx.fillStyle = T.dim; ctx.font = mono(21); space(3);
    ctx.fillText(s.brand || 'CALDER GRID RESPONSE', 178, 66);
    // context label and sub line
    // the label shrinks to fit the space left of the core pips, and is only cut short as a last resort
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = T.hot; space(3);
    let label = s.label || 'LINK', px = 78;
    const room = 968 - pipsWidth(s) - 30 - 54;
    ctx.font = disp(px, 700);
    while (px > 46 && ctx.measureText(label).width > room) { px -= 4; ctx.font = disp(px, 700); }
    while (ctx.measureText(label).width > room && label.length > 4) label = label.slice(0, -1);
    ctx.fillText(label, 54, 158);
    ctx.fillStyle = T.ink; ctx.font = mono(24); space(2.5);
    ctx.fillText((s.sub || '').slice(0, 44), 56, 196);
    // cores
    ctx.textAlign = 'right'; ctx.fillStyle = T.dim; ctx.font = mono(21); space(3);
    ctx.fillText(`CORES ${s.cores}/${s.max}`, 966, 66);
    space(0);
    pips(s, 968, 128);
    ctx.textAlign = 'left';
    ctx.strokeStyle = T.faint; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(56, 220); ctx.lineTo(968, 220); ctx.stroke();
    ctx.fillStyle = T.ink; ctx.fillRect(56, 218, 64, 5);
  }

  function numberline(v, cx, cy, w) {
    if (!v || !Number.isFinite(v.min) || !Number.isFinite(v.max) || v.max <= v.min) return false;
    const x0 = cx - w / 2, X = (n) => x0 + ((n - v.min) / (v.max - v.min)) * w;
    ctx.strokeStyle = T.dim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + w, cy); ctx.stroke();
    const span = v.max - v.min, step = span <= 20 ? 1 : span <= 50 ? 5 : span <= 200 ? 10 : Math.ceil(span / 20 / 10) * 10;
    ctx.font = mono(20); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = T.dim;
    for (let n = Math.ceil(v.min / step) * step, i = 0; n <= v.max + 1e-9 && i < 60; n += step, i++) {
      const major = Math.round(n / step) % (step === 1 ? 5 : 2) === 0 || span <= 12;
      ctx.beginPath(); ctx.moveTo(X(n), cy - (major ? 11 : 6)); ctx.lineTo(X(n), cy + (major ? 11 : 6)); ctx.stroke();
      if (major) ctx.fillText(String(n), X(n), cy + 15);
    }
    const dot = (n, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X(n), cy, 9, 0, Math.PI * 2); ctx.fill(); };
    if (Number.isFinite(v.start)) dot(v.start, T.hot);
    if (Number.isFinite(v.target)) { ctx.strokeStyle = T.hot; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(v.target), cy, 12, 0, Math.PI * 2); ctx.stroke(); }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    return true;
  }

  function ask(s) {
    const fb = s.fb, right = fb?.kind === 'right', wrong = fb?.kind === 'wrong', close = fb?.kind === 'close';
    // problem
    const hasLine = s.visual?.type === 'numberline';
    const areaH = hasLine ? 150 : 216, areaCy = hasLine ? 306 : 340;
    const lay = fitMath(ctx, s.prompt || '', [136, 116, 100, 86, 74, 64, 56, 48, 42, 36], 872, areaH, big);
    drawMath(ctx, lay, 512, areaCy, big, right ? T.good : T.hot);
    if (hasLine) numberline(s.visual, 512, 412, 780);

    // answer line
    const shake = wrong ? Math.sin(fb.age * 46) * 16 * Math.max(0, 1 - fb.age / 0.42) : 0;
    const bx = 56 + shake, by = 466, bw = 912, bh = 112;
    const edge = right ? T.good : wrong && fb.age < 0.9 ? T.bad : close && fb.age < 0.9 ? T.hot : T.ink;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, bx, by, bw, bh, 14); ctx.fill();
    ctx.strokeStyle = edge; ctx.lineWidth = 4; rr(ctx, bx, by, bw, bh, 14); ctx.stroke();
    if (right) {                                              // one bright sweep across the box
      const p = clamp01(fb.age / 0.45);
      ctx.save(); rr(ctx, bx, by, bw, bh, 14); ctx.clip();
      const sx = bx - 200 + (bw + 400) * ease(p);
      const g = ctx.createLinearGradient(sx - 160, 0, sx + 160, 0);
      g.addColorStop(0, 'rgba(91,227,138,0)'); g.addColorStop(0.5, `rgba(91,227,138,${0.42 * (1 - p)})`); g.addColorStop(1, 'rgba(91,227,138,0)');
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh); ctx.restore();
    }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = edge; ctx.font = disp(70, 700); ctx.fillText('›', bx + 26, by + bh / 2 - 4);
    const shown = (s.input || '').replace(/-/g, '−');
    ctx.font = disp(82, 700); ctx.fillStyle = right ? T.good : T.hot; space(2);
    const tx = bx + 78; ctx.fillText(shown, tx, by + bh / 2 + 2);
    let cx = tx + ctx.measureText(shown).width + (shown ? 10 : 0); space(0);
    if (!right && s.caret) { ctx.fillStyle = T.ink; ctx.fillRect(cx, by + 26, 30, bh - 52); }
    cx += 46;
    if (s.unit) { ctx.fillStyle = T.dim; ctx.font = disp(50, 500); ctx.fillText(s.unit, cx, by + bh / 2 + 6); }
    ctx.textAlign = 'right';
    if (right) { ctx.fillStyle = T.good; ctx.font = disp(40, 700); space(3); ctx.fillText(fb.text || 'CORRECT', bx + bw - 28, by + bh / 2 + 2); space(0); }
    else if (wrong && fb.age < 1.4) { ctx.fillStyle = T.bad; ctx.font = disp(34, 700); space(3); ctx.fillText('NOT YET', bx + bw - 28, by + bh / 2 + 2); space(0); }
    else if (!shown) { ctx.fillStyle = T.faint; ctx.font = mono(24); space(3); ctx.fillText('TYPE THE ANSWER', bx + bw - 28, by + bh / 2 + 2); space(0); }
    else { ctx.fillStyle = T.dim; ctx.font = mono(24); space(3); ctx.fillText('ENTER', bx + bw - 28, by + bh / 2 + 2); space(0); }
    ctx.textAlign = 'left';

    // hint line
    if (s.hint) {
      const tag = s.hintKind === 'explain' ? 'WORKED' : s.hintKind === 'info' ? 'LINK' : 'HINT';
      ctx.font = mono(20, 700); space(3);
      const tw = ctx.measureText(tag).width + 26;
      ctx.fillStyle = s.hintKind === 'info' ? T.dim : T.ink; rr(ctx, 56, 602, tw, 32, 5); ctx.fill();
      ctx.fillStyle = T.bg; ctx.textBaseline = 'middle'; ctx.fillText(tag, 56 + 13, 619); space(0);
      ctx.fillStyle = T.hot; ctx.textBaseline = 'alphabetic';
      const x0 = 56 + tw + 18, maxW = 968 - x0;
      let lines = [], px = 31;
      for (const size of [31, 27, 24, 21]) { px = size; ctx.font = disp(size, 500); lines = wrap(ctx, s.hint, maxW); if (lines.length <= (size > 24 ? 2 : 3)) break; }
      lines = lines.slice(0, 3);
      const age = s.hintAge ?? 9, total = lines.join(' ').length;
      let budget = Math.floor(clamp01(age / 0.5) * total) + 1;
      lines.forEach((ln, i) => { const part = ln.slice(0, Math.max(0, budget)); budget -= ln.length + 1; if (part) ctx.fillText(part, x0, 628 + i * (px + 6)); });
    }

    // footer
    ctx.textBaseline = 'alphabetic'; ctx.font = mono(20); space(2.5); ctx.fillStyle = T.dim;
    ctx.fillText(`ENTER SEND    BKSP ERASE    ${s.closeKey || 'Q'} CLOSE`, 56, 728);
    ctx.textAlign = 'right';
    const bits = [];
    if (s.streak >= 2) bits.push(`STREAK ${s.streak}`);
    if (s.scale != null) bits.push(`TIME ${Math.round(s.scale * 100)}%`);
    ctx.fillText(bits.join('    '), 968, 728);
    ctx.textAlign = 'left'; space(0);
  }

  function idle(s) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.dim; ctx.font = mono(24); space(6); ctx.fillText('STANDBY', 512 + 3, 330);
    ctx.fillStyle = T.hot; ctx.font = disp(120, 700); space(10);
    ctx.fillText(s.idleTitle || 'READY', 512 + 5, 452);
    space(3); ctx.font = mono(26); ctx.fillStyle = T.ink;
    if (s.idleLine) ctx.fillText(s.idleLine, 512, 520);
    ctx.fillStyle = T.dim; ctx.font = mono(21);
    if (s.idleSub) ctx.fillText(s.idleSub, 512, 566);
    ctx.textAlign = 'left'; space(0);
  }

  return {
    canvas,
    get theme() { return themeId; },
    /** Switch the display theme ('amber' | 'tide' | 'signal' | 'frost'). */
    setTheme(id) { if (THEMES[id]) { T = THEMES[id]; themeId = id; } },
    /**
     * Redraw from state: { view: 'ask'|'idle', label, sub, brand, cores, max, pop, prompt, unit, visual, input, caret,
     * hint, hintKind, hintAge, fb: { kind, age, text }, streak, scale, closeKey, idleTitle, idleLine, idleSub }.
     */
    draw(s) {
      background();
      header(s);
      if (s.view === 'ask') ask(s); else idle(s);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.drawImage(overlay, 0, 0);
    },
  };
}
