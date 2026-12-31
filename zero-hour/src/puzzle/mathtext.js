// Stream PUZZLES. Turns the math engine's plain-text prompts ("3/4 + 1/8", "2^3 × 5", "x/4 + 2 = 6")
// into runs that can be drawn with properly stacked fractions and raised powers, on a canvas (the LINK
// wrist screen) or as DOM nodes (terminals, shop).

/**
 * Split one whitespace-free word into parts.
 * @returns {Array<{ k: 't', s: string } | { k: 'f', n: string, d: string } | { k: 's', s: string }>}
 *   't' text, 'f' stacked fraction, 's' superscript
 */
export function splitWord(w) {
  const parts = [];
  const re = /\^(-?\d+|[A-Za-z]|\([^()]*\))|(\d*[a-z]|\d+)\/(\d*[a-z]|\d+)/g;
  let i = 0, m;
  const text = (s) => { if (s) parts.push({ k: 't', s }); };
  while ((m = re.exec(w))) {
    if (m[1] !== undefined) {                                   // power: everything before the caret is the base
      if (m.index === 0) continue;
      text(w.slice(i, m.index));
      parts.push({ k: 's', s: m[1].replace(/^\((.*)\)$/, '$1') });
      i = re.lastIndex;
      continue;
    }
    const before = w[m.index - 1], after = w[re.lastIndex], after2 = w[re.lastIndex + 1];
    const hasDigit = /\d/.test(m[2] + m[3]);
    if (!hasDigit || (before && /[\w./]/.test(before)) || (after && /[\w/]/.test(after)) || (after === '.' && /\d/.test(after2 || ''))) { re.lastIndex = m.index + 1; continue; }
    text(w.slice(i, m.index));
    parts.push({ k: 'f', n: m[2], d: m[3] });
    i = re.lastIndex;
  }
  text(w.slice(i));
  return parts;
}

// words that must not start a line: "= ?", and the unit after a number
const STICKS = /^(=|\?|(m|cm|mm|km|kg|g|L|mL|h|min|s|AM|PM|kW|A)[²³]?)[.,?:;]?$/;

/** Words of a prompt, each a list of parts. Line breaks in the text become `{ br: true }` entries; `stick` words stay with the word before. */
export function mathWords(str) {
  const out = [];
  const lines = String(str ?? '').split(/\n/);
  lines.forEach((line, li) => {
    if (li) out.push({ br: true });
    let prev = '';
    for (const w of line.split(/\s+/)) if (w) { out.push({ parts: splitWord(w), stick: !!prev && (prev === '=' || (STICKS.test(w) && (/^[=?]/.test(w) || /\d$/.test(prev)))) }); prev = w; }
  });
  return out;
}

// --- canvas ------------------------------------------------------------------------------------

const FR = 0.6;      // fraction digits relative to the body size
const SUP = 0.58;    // superscript size

function measureWord(ctx, word, px, font) {
  let w = 0; let tall = false;
  for (const p of word.parts) {
    if (p.k === 't') { ctx.font = font(px); p.w = ctx.measureText(p.s).width; }
    else if (p.k === 's') { ctx.font = font(px * SUP); p.w = ctx.measureText(p.s).width + px * 0.04; }
    else { ctx.font = font(px * FR); p.w = Math.max(ctx.measureText(p.n).width, ctx.measureText(p.d).width) + px * 0.22; tall = true; }
    w += p.w;
  }
  word.w = w; word.tall = tall;
  return word;
}

/**
 * Lay a prompt out into centred lines no wider than maxW.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} str
 * @param {number} px body size in canvas pixels
 * @param {number} maxW
 * @param {(px: number) => string} font CSS font string for a size
 * @returns {{ lines: Array<{ words: object[], w: number, h: number }>, w: number, h: number, px: number }}
 */
export function layoutMath(ctx, str, px, maxW, font) {
  const words = mathWords(str);
  ctx.font = font(px);
  const space = ctx.measureText(' ').width || px * 0.28;
  const lines = [];
  let cur = { words: [], w: 0, tall: false };
  const flush = () => { if (cur.words.length) lines.push(cur); cur = { words: [], w: 0, tall: false }; };
  for (const word of words) if (!word.br) measureWord(ctx, word, px, font);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word.br) { flush(); continue; }
    const add = (cur.words.length ? space : 0) + word.w;
    let group = word.w;                    // this word and the ones that stick to it: they move to the next line together
    if (!word.stick) for (let j = i + 1; words[j]?.stick; j++) group += space + words[j].w;
    if (cur.words.length && (cur.w + add > maxW || (group <= maxW && cur.w + space + group > maxW))) flush();
    word.gap = cur.words.length ? space : 0;
    cur.w += word.gap + word.w; cur.words.push(word); cur.tall = cur.tall || word.tall;
  }
  flush();
  let w = 0, h = 0;
  for (const l of lines) { l.h = px * (l.tall ? 1.72 : 1.22); w = Math.max(w, l.w); h += l.h; }
  return { lines, w, h, px };
}

/** Largest size from `sizes` whose layout fits maxW x maxH (falls back to the smallest). */
export function fitMath(ctx, str, sizes, maxW, maxH, font) {
  let lay = null;
  for (const px of sizes) { lay = layoutMath(ctx, str, px, maxW, font); if (lay.w <= maxW && lay.h <= maxH) return lay; }
  return lay;
}

/**
 * Draw a layout centred on (cx, cy).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof layoutMath>} lay
 * @param {(px: number) => string} font
 */
export function drawMath(ctx, lay, cx, cy, font, color) {
  const px = lay.px;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  let y = cy - lay.h / 2;
  for (const line of lay.lines) {
    const base = y + line.h / 2 + px * 0.34;                    // baseline that centres caps on the line box
    const axis = base - px * 0.33;                              // maths axis (the fraction bar sits here)
    let x = cx - line.w / 2;
    for (const word of line.words) {
      x += word.gap;
      for (const p of word.parts) {
        if (p.k === 't') { ctx.font = font(px); ctx.fillText(p.s, x, base); }
        else if (p.k === 's') { ctx.font = font(px * SUP); ctx.fillText(p.s, x + px * 0.04, base - px * 0.42); }
        else {
          const f = px * FR, mid = x + p.w / 2;
          ctx.font = font(f); ctx.textAlign = 'center';
          ctx.fillText(p.n, mid, axis - f * 0.24);
          ctx.fillText(p.d, mid, axis + f * 0.94);
          ctx.textAlign = 'left';
          ctx.lineWidth = Math.max(2, px * 0.055);
          ctx.beginPath(); ctx.moveTo(x + px * 0.05, axis); ctx.lineTo(x + p.w - px * 0.05, axis); ctx.stroke();
        }
        x += p.w;
      }
    }
    y += line.h;
  }
}

// --- DOM ---------------------------------------------------------------------------------------

/**
 * A prompt as DOM nodes: text, `<span class="zp-frac"><i>n</i><i>d</i></span>` and `<sup>`.
 * @returns {DocumentFragment}
 */
export function mathNodes(str) {
  const frag = document.createDocumentFragment();
  let first = true;
  for (const word of mathWords(str)) {
    if (word.br) { frag.append(document.createElement('br')); first = true; continue; }
    if (!first) frag.append(' ');
    first = false;
    // a word with a stacked fraction stays on one line, so punctuation never wraps away from it
    let host = frag;
    if (word.parts.length > 1 && word.parts.some((p) => p.k === 'f')) { host = document.createElement('span'); host.style.whiteSpace = 'nowrap'; frag.append(host); }
    for (const p of word.parts) {
      if (p.k === 't') host.append(p.s);
      else if (p.k === 's') { const s = document.createElement('sup'); s.textContent = p.s; host.append(s); }
      else {
        const f = document.createElement('span'); f.className = 'zp-frac'; f.setAttribute('aria-label', `${p.n} over ${p.d}`);
        const n = document.createElement('i'), d = document.createElement('i'); n.textContent = p.n; d.textContent = p.d;
        f.append(n, d); host.append(f);
      }
    }
  }
  return frag;
}
