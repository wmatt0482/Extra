// Stream PUZZLES. Pictures on the LINK display. The math engine describes a picture with many of its problems
// (problem.visual); this file draws it. Two kinds:
//   - pictures that belong to the question (a number line, a labelled shape, angles, a clock) are there from the start;
//   - pictures that show a way to the answer (dot arrays, fraction bars, place value, area boxes) come with the first hint.
// No picture prints the answer: what the problem asks for is left blank or marked with a question mark.

/** Where a picture goes: 'under' the problem (wide and low) or at its 'side'; null when there is nothing to draw. */
export function pictureSpot(v) {
  switch (v?.type) {
    case 'numberline': return v.max > v.min ? 'under' : null;
    case 'fractionbar': return v.bars?.length || v.pieces ? 'under' : null;
    case 'percentbar': return 'under';
    case 'table': return v.rows?.length === 2 && v.rows.every((r) => r.length === v.rows[0].length && r.length <= 7) ? 'under' : null;
    case 'placevalue': return v.number != null || v.places ? 'under' : null;
    case 'array': return v.rows > 0 && v.rows <= 12 && (v.cols || v.total / v.rows) <= 20 ? 'side' : null;
    case 'area': return v.rows?.length && v.cols?.length ? 'side' : null;
    case 'angles': return ANGLES[v.layout] ? 'side' : null;
    case 'shape': return SHAPES[v.shape] ? 'side' : null;
    case 'clock': return 'side';
    default: return null;
  }
}
/** True for pictures shown with the question; the others wait for the first hint. */
export const pictureUpFront = (v) => ['numberline', 'angles', 'shape', 'clock'].includes(v?.type);

const RAD = Math.PI / 180;
const clockText = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(Math.round(m % 60)).padStart(2, '0')}`;
const tidy = (n) => String(Math.round(n * 1000) / 1000);

/**
 * Draw a picture into a box.
 * @param {CanvasRenderingContext2D} c
 * @param {object} v problem.visual
 * @param {{ x: number, y: number, w: number, h: number }} b
 * @param {{ ink, hot, dim, faint, bg }} T display theme
 * @param {(px: number, weight?: number) => string} font
 * @param {boolean} help true once a hint was asked for: number lines then also show the jumps
 */
export function drawPicture(c, v, b, T, font, help = false) {
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round'; c.textBaseline = 'middle'; c.textAlign = 'center';
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const K = kit(c, T, font);
  (DRAW[v.type] || (() => {}))(K, v, b, help);
  c.restore();
}

function kit(c, T, font) {
  const K = {
    c, T, font,
    text(s, x, y, px = 26, color = T.hot, align = 'center') { c.font = font(px, 600); c.textAlign = align; c.fillStyle = color; c.fillText(String(s), x, y); },
    line(pts, color = T.ink, w = 4, close = false) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (close) c.closePath(); c.strokeStyle = color; c.lineWidth = w; c.stroke(); },
    fill(pts, color) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = color; c.fill(); },
    dot(x, y, r, color) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = color; c.fill(); },
    ring(x, y, r, color = T.ink, w = 4) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = color; c.lineWidth = w; c.stroke(); },
    box(x, y, w, h, fill, stroke = T.ink, lw = 3) { if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.strokeRect(x, y, w, h); } },
    dash(a, b, color = T.dim, w = 3) { c.setLineDash([8, 8]); K.line([a, b], color, w); c.setLineDash([]); },
  };
  return K;
}

const DRAW = {
  numberline(K, v, b, help) {
    const { c, T } = K, cy = b.y + b.h * (help && v.hops ? 0.62 : 0.5), span = v.max - v.min;
    const x0 = b.x + 40, w = b.w - 80, X = (n) => x0 + ((n - v.min) / span) * w;
    K.line([[x0, cy], [x0 + w, cy]], T.dim, 3);
    const step = v.clock ? (span <= 60 ? 5 : span <= 180 ? 15 : 60) : span <= 0.11 ? 0.01 : span <= 1.01 ? 0.1 : span <= 20 ? 1 : span <= 50 ? 5 : span <= 200 ? 10 : Math.ceil(span / 200) * 10;
    const count = Math.round(span / step), every = count <= 12 ? 1 : count <= 24 ? 2 : 5;
    const longest = String(tidy(v.max)).length > 4 && !v.clock;
    for (let i = 0; i <= count && i <= 80; i++) {
      const n = v.min + i * step, major = v.clock ? Math.round(n) % (span <= 60 ? 15 : 60) === 0 : (longest ? i % 5 === 0 : Math.round(n / step) % every === 0);
      K.line([[X(n), cy - (major ? 12 : 6)], [X(n), cy + (major ? 12 : 6)]], T.dim, 3);
      if (major) K.text(v.clock ? clockText(n) : tidy(n), X(n), cy + 30, 24, T.dim);
    }
    if (Number.isFinite(v.start)) K.dot(X(v.start), cy, 10, T.hot);
    if (Number.isFinite(v.target)) K.ring(X(v.target), cy, 13, T.hot);
    for (const m of v.marks || []) K.dot(X(m), cy, 10, T.hot);
    if (help && v.hops) {                                       // the jumps, with no number where the last one lands
      let at = v.start;
      for (const hop of v.hops) {
        const a = X(at), z = X(at + hop); at += hop;
        c.beginPath(); c.moveTo(a, cy - 12); c.quadraticCurveTo((a + z) / 2, cy - 66, z, cy - 12); c.strokeStyle = T.hot; c.lineWidth = 4; c.stroke();
        K.text((hop < 0 ? '−' : '+') + Math.abs(hop), (a + z) / 2, cy - 54, 26);
      }
    }
  },

  array(K, v, b) {
    const { T } = K, across = v.cols || Math.ceil(v.total / v.rows), turn = v.rows > 5 && v.rows > across && !(v.total % v.rows);   // tall arrays lie on their side, so the dots stay big
    const rows = turn ? across : v.rows, cols = turn ? v.rows : across, total = v.total ?? rows * cols;
    const top = 34, left = 40, p = Math.min((b.w - left) / cols, (b.h - top) / rows, 40);
    const x0 = b.x + left + (b.w - left - p * cols) / 2, y0 = b.y + top + (b.h - top - p * rows) / 2;
    for (let i = 0; i < total; i++) { const r = Math.floor(i / cols), q = i % cols; K.dot(x0 + (q + 0.5) * p, y0 + (r + 0.5) * p, p * 0.33, q < 5 || (q >= 10 && q < 15) ? T.ink : T.hot); }   // colors change every five, for counting
    K.text(v.total && !turn ? '?' : cols, x0 + (p * cols) / 2, y0 - 18, 28);
    K.text(v.total && turn ? '?' : rows, x0 - 22, y0 + (p * rows) / 2, 28);
  },

  area(K, v, b) {
    const { T } = K, sum = (a) => a.reduce((s, n) => s + n, 0);
    const x0 = b.x + 58, y0 = b.y + 36, W = b.w - 66, H = b.h - 42;
    const share = (list, size) => { const s = list.map((n) => Math.max(0.28, n / sum(list))), t = sum(s); return s.map((k) => (k / t) * size); };
    const ws = share(v.cols, W), hs = share(v.rows, H);
    let y = y0;
    v.rows.forEach((r, i) => {
      let x = x0;
      v.cols.forEach((q, j) => { K.box(x, y, ws[j], hs[i], (i + j) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.11)'); K.text(`${r} × ${q}`, x + ws[j] / 2, y + hs[i] / 2, Math.min(28, hs[i] * 0.6), T.hot); if (!i) K.text(q, x + ws[j] / 2, y0 - 18, 28); x += ws[j]; });
      K.text(r, x0 - 28, y + hs[i] / 2, 28); y += hs[i];
    });
  },

  fractionbar(K, v, b) {
    const { T } = K;
    if (v.pieces) {                                             // 7 thirds: whole bars of `per` pieces, the last one part full
      const bars = Math.ceil(v.pieces / v.per), gap = 18, w = Math.min(200, (b.w - gap * (bars - 1)) / bars), h = Math.min(56, b.h * 0.6), x0 = b.x + (b.w - bars * w - (bars - 1) * gap) / 2;
      for (let i = 0; i < bars; i++) for (let j = 0; j < v.per; j++) K.box(x0 + i * (w + gap) + (j * w) / v.per, b.y + b.h / 2 - h / 2, w / v.per, h, i * v.per + j < v.pieces ? T.ink : null, i * v.per + j < v.pieces ? T.bg : T.dim, 3);
      return;
    }
    const bars = v.bars, gap = 14, h = Math.min(54, (b.h - (v.label != null ? 34 : 0) - gap * (bars.length - 1)) / bars.length), w = b.w - 130;
    bars.forEach((bar, i) => {
      const y = b.y + i * (h + gap), x0 = b.x + 90, pw = w / bar.parts, over = bar.filled > bar.parts;
      K.text(bar.filled == null ? `?/${bar.parts}` : `${bar.filled}/${bar.parts}`, b.x + 38, y + h / 2, 30);
      for (let j = 0; j < bar.parts; j++) {
        const on = bar.filled != null && j < bar.filled, cut = v.remove && on && j >= bar.filled - v.remove;
        K.box(x0 + j * pw, y, pw, h, on && !cut ? T.ink : null, on && !cut ? T.bg : T.dim, 3);
        if (cut) K.line([[x0 + j * pw + 8, y + h - 8], [x0 + (j + 1) * pw - 8, y + 8]], T.hot, 3);
      }
      K.box(x0, y, w, h, null, T.dim, 3);
      if (over) K.text('+', x0 + w + 20, y + h / 2, 30);
    });
    if (v.label != null) {
      const y = b.y + bars.length * h + 14, x0 = b.x + 90;
      K.line([[x0, y], [x0, y + 10], [x0 + w, y + 10], [x0 + w, y]], T.dim, 3);
      K.text(`all ${bars[0].parts} parts = ${v.label}`, x0 + w / 2, y + 28, 26, T.hot);
    }
  },

  percentbar(K, v, b) {
    const { T } = K, x0 = b.x + 70, w = b.w - 160, h = 44, y = b.y + b.h / 2 - h / 2;
    const k = v.percent != null ? v.percent / 100 : v.part / v.whole;
    K.box(x0, y, w * Math.min(1, k), h, T.ink, null);
    for (let i = 0; i < 10; i++) K.box(x0 + (i * w) / 10, y, w / 10, h, null, T.dim, 2);
    K.text('0%', x0, y - 20, 24, T.dim); K.text('100%', x0 + w, y - 20, 24, T.dim); K.text('0', x0, y + h + 22, 24, T.dim); K.text(v.whole ?? '?', x0 + w, y + h + 22, 28);
    const at = x0 + w * Math.min(1, k), mid = at > x0 + 60 && at < x0 + w - 60;
    if (mid) { K.text(v.percent != null ? v.percent + '%' : '?%', at, y - 20, 28); K.text(v.part ?? '?', at, y + h + 22, 28); }
  },

  table(K, v, b) {
    const { T } = K, n = v.rows[0].length, seq = v.rows[0].every((q, i) => q === i + 1) && n > 2;
    if (seq) {                                                  // a number pattern: boxes in a row with a jump between each
      const xs = v.rows[1], w = Math.min(130, (b.w - 40 * (n - 1)) / n), gap = 40, x0 = b.x + (b.w - n * w - (n - 1) * gap) / 2, y = b.y + 38, h = 58;
      xs.forEach((q, i) => {
        const x = x0 + i * (w + gap);
        K.box(x, y, w, h, q === '?' ? null : 'rgba(255,255,255,0.07)', q === '?' ? T.hot : T.ink, 3); K.text(q, x + w / 2, y + h / 2 + 2, 36);
        if (i) { const a = x - gap - w / 2 + 12, z = x + w / 2 - 12, c = K.c; c.beginPath(); c.moveTo(a, y - 4); c.quadraticCurveTo((a + z) / 2, y - 44, z, y - 4); c.strokeStyle = T.dim; c.lineWidth = 3; c.stroke(); K.text('?', (a + z) / 2, y - 32, 22, T.dim); }
      });
      return;
    }
    const w = Math.min(120, b.w / n), h = Math.min(48, b.h / 2), x0 = b.x + (b.w - n * w) / 2;
    v.rows.forEach((r, i) => r.forEach((q, j) => { K.box(x0 + j * w, b.y + i * h, w, h, null, T.dim, 3); K.text(q, x0 + j * w + w / 2, b.y + i * h + h / 2 + 2, 32); }));
  },

  placevalue(K, v, b) {
    const { T } = K, WHOLE = ['ones', 'tens', 'hundreds', 'thousands', '10 thousands', '100 thousands', 'millions'], PART = ['tenths', 'hundredths', 'thousandths'];
    let heads, cells;
    if (v.places) { heads = v.places; cells = heads.map(() => ''); }
    else {
      const s = String(v.number).replace(/,/g, ''), [a, d = ''] = s.split('.');
      heads = [...a].map((_, i) => WHOLE[a.length - 1 - i] || '').concat([...d].map((_, i) => PART[i] || ''));
      const show = v.highlight != null, digits = [...a, ...d];     // the number is in the question only when a digit is picked out
      cells = digits.map((q, i) => (show ? { q, on: (i >= a.length ? i + 1 : i) === v.highlight } : ''));
      heads.point = d ? a.length : 0;
    }
    const n = heads.length, w = Math.min(150, b.w / n), x0 = b.x + (b.w - n * w) / 2, y = b.y + 34, h = Math.min(66, b.h - 36), px = Math.min(23, w / 6.6);
    heads.forEach((t, i) => {
      K.text(t, x0 + i * w + w / 2, b.y + 14, px, T.dim);
      const q = cells[i]; K.box(x0 + i * w, y, w, h, q?.on ? T.ink : null, T.dim, 3);
      if (q) K.text(q.q, x0 + i * w + w / 2, y + h / 2 + 2, 42, q.on ? T.bg : T.hot);
    });
    if (heads.point) K.dot(x0 + heads.point * w, y + h - 8, 8, T.hot);
  },

  clock(K, v, b) {
    const { T } = K, r = Math.min(b.w, b.h) / 2 - 8, x = b.x + b.w / 2, y = b.y + b.h / 2;
    K.ring(x, y, r, T.ink, 5);
    for (let i = 1; i <= 12; i++) K.text(i, x + Math.sin(i * 30 * RAD) * (r - 20), y - Math.cos(i * 30 * RAD) * (r - 20), 22, T.dim);
    const hand = (deg, len, w, col) => K.line([[x, y], [x + Math.sin(deg * RAD) * len, y - Math.cos(deg * RAD) * len]], col, w);
    hand((v.hour % 12) * 30 + v.minute / 2, r * 0.46, 8, T.hot); hand(v.minute * 6, r * 0.68, 5, T.hot); K.dot(x, y, 7, T.hot);
  },

  angles(K, v, b) { ANGLES[v.layout](K, v.angles, b); },
  shape(K, v, b) { SHAPES[v.shape](K, v, b); },
};

const deg = (a) => (a == null ? 'x' : `${a}°`);
/** Rays from a point with the angles between them labelled. `from` is where the first ray points, in degrees anticlockwise from east. */
function rays(K, list, total, x, y, r, from) {
  const { c, T } = K, known = list.reduce((s, a) => s + (a || 0), 0), gaps = list.filter((a) => a == null).length;
  let at = from;
  const ray = (a) => K.line([[x, y], [x + Math.cos(a * RAD) * r, y - Math.sin(a * RAD) * r]], T.ink, 5);
  list.forEach((a, i) => {
    const size = a == null ? (total - known) / gaps : a, mid = at + size / 2, rr = r * (0.24 + 0.05 * (i % 2)), far = size < 32 ? 0.8 : 0.56;
    c.beginPath(); c.arc(x, y, rr, -at * RAD, -(at + size) * RAD, true); c.strokeStyle = a == null ? T.hot : T.dim; c.lineWidth = 4; c.stroke();
    ray(at); K.text(deg(a), x + Math.cos(mid * RAD) * r * far, y - Math.sin(mid * RAD) * r * far, a == null ? 38 : 28, a == null ? T.hot : T.ink);
    at += size;
  });
  ray(at);
}
const ANGLES = {
  line: (K, a, b) => rays(K, a, 180, b.x + b.w / 2, b.y + b.h * 0.86, Math.min(b.w / 2 - 6, b.h * 0.82), 0),
  right: (K, a, b) => { const r = Math.min(b.w, b.h) * 0.86, x = b.x + b.w / 2 - r / 2, y = b.y + b.h - 10; K.box(x, y - 22, 22, 22, null, K.T.dim, 3); rays(K, a, 90, x, y, r, 0); },
  point: (K, a, b) => rays(K, a, 360, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2 - 4, 90),
  cross(K, a, b) {
    const x = b.x + b.w / 2, y = b.y + b.h / 2, r = Math.min(b.w / 2, b.h) * 0.92, A = a[0];
    const t = 0, ray = (d) => K.line([[x - Math.cos(d * RAD) * r, y + Math.sin(d * RAD) * r * 0.62], [x + Math.cos(d * RAD) * r, y - Math.sin(d * RAD) * r * 0.62]], K.T.ink, 5);
    ray(t); ray(t + A);
    const lab = (d, s, hot) => K.text(s, x + Math.cos(d * RAD) * r * 0.5, y - Math.sin(d * RAD) * r * 0.4, hot ? 38 : 28, hot ? K.T.hot : K.T.ink);
    lab(t + A / 2, deg(A)); lab(t + A + (180 - A) / 2, 'x', true);
  },
  triangle(K, a, b) {
    const known = a.reduce((s, q) => s + (q || 0), 0), gaps = a.filter((q) => q == null).length, all = a.map((q) => q ?? Math.max(8, (180 - known) / gaps));
    const [P, Q] = [Math.min(150, Math.max(12, all[0])), Math.min(150, Math.max(12, all[1]))], R = Math.max(8, 180 - P - Q);
    // corners from the law of sines, then scaled into the box
    const side = Math.sin(Q * RAD) / Math.sin(R * RAD), pts = [[0, 0], [1, 0], [Math.cos(P * RAD) * side, -Math.sin(P * RAD) * side]];
    const fit = place(pts, { x: b.x + 26, y: b.y + 14, w: b.w - 52, h: b.h - 28 });
    K.line(fit, K.T.ink, 5, true);
    const m = [0, 1].map((k) => fit.reduce((s, p) => s + p[k], 0) / 3);
    fit.forEach((p, i) => { const L = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1, d = Math.min(58, L * 0.5); K.text(deg(a[i]), p[0] + ((m[0] - p[0]) / L) * d, p[1] + ((m[1] - p[1]) / L) * d, a[i] == null ? 36 : 25, a[i] == null ? K.T.hot : K.T.ink); });
  },
};

function place(pts, b) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1;
  const k = Math.min(b.w / w, b.h / h);
  return pts.map((p) => [b.x + (b.w - w * k) / 2 + (p[0] - x0) * k, b.y + (b.h - h * k) / 2 + (p[1] - y0) * k]);
}
/** Fit a w by h block into the box with room for labels, never thinner than a third of its long side. */
function block(w, h, b, padX = 74, padY = 44) {
  let W = Number(w) || 1, H = Number(h) || 1; const long = Math.max(W, H); W = Math.max(W, long / 3); H = Math.max(H, long / 3);
  const k = Math.min((b.w - padX * 2) / W, (b.h - padY) / H); return { x: b.x + (b.w - W * k) / 2, y: b.y + (b.h - padY - H * k) / 2, w: W * k, h: H * k };
}
const m1 = (n) => `${n} m`;
const SHAPES = {
  rect(K, v, b) {
    const l = v.labels || { w: v.w, h: v.h }, r = block(v.w, v.h, b);
    K.box(r.x, r.y, r.w, r.h, 'rgba(255,255,255,0.07)', K.T.ink, 5);
    if (l.w != null) K.text(l.w, r.x + r.w / 2, r.y + r.h + 24, 30);
    if (l.h != null) K.text(l.h, r.x + r.w + 12, r.y + r.h / 2, 30, K.T.hot, 'left');
    if (l.area != null) K.text(l.area, r.x + r.w / 2, r.y + r.h / 2, 32);
    if (v.diagonal) K.line([[r.x, r.y + r.h], [r.x + r.w, r.y]], K.T.hot, 4);
  },
  triangle(K, v, b) {
    if (v.sides) {
      const [p, q, r] = v.sides, x = (p * p + q * q - r * r) / (2 * p), y = Math.sqrt(Math.max(0.02 * p * p, q * q - x * x));
      const f = place([[0, 0], [p, 0], [x, -y]], { x: b.x + 60, y: b.y + 8, w: b.w - 120, h: b.h - 52 }); K.line(f, K.T.ink, 5, true);
      K.text(m1(p), (f[0][0] + f[1][0]) / 2, f[0][1] + 26, 28); K.text(m1(q), (f[0][0] + f[2][0]) / 2 - 16, (f[0][1] + f[2][1]) / 2, 28, K.T.hot, 'right'); K.text(m1(r), (f[1][0] + f[2][0]) / 2 + 16, (f[1][1] + f[2][1]) / 2, 28, K.T.hot, 'left');
      return;
    }
    const r = block(v.base, v.height, b), l = v.labels || {}, ax = r.x + r.w * 0.36;
    K.line([[r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [ax, r.y]], K.T.ink, 5, true); K.dash([ax, r.y], [ax, r.y + r.h]);
    K.text(l.base ?? '', r.x + r.w / 2, r.y + r.h + 24, 30); K.text(l.height ?? '', ax + 12, r.y + r.h * 0.64, 28, K.T.hot, 'left');
  },
  'right-triangle'(K, v, b) {
    const r = block(v.a, v.b, b), l = v.labels || { a: m1(v.a), b: m1(v.b) };
    K.line([[r.x, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]], K.T.ink, 5, true); K.box(r.x, r.y + r.h - 18, 18, 18, null, K.T.dim, 3);
    K.text(l.a ?? '', r.x + r.w / 2, r.y + r.h + 24, 30); K.text(l.b ?? '', r.x - 12, r.y + r.h / 2, 30, K.T.hot, 'right'); if (l.c != null) K.text(l.c, r.x + r.w / 2 + 14, r.y + r.h / 2 - 16, 30, K.T.hot, 'left');
  },
  box(K, v, b) {                                                // unit cubes when they are few enough to count, else a plain labelled block
    const { T } = K, k = Math.min((b.w - 90) / (v.l + v.w * 0.5), (b.h - 34) / (v.h + v.w * 0.42)), dx = k * 0.5, dy = k * 0.42;
    const x0 = b.x + (b.w - (v.l * k + v.w * dx)) / 2, y0 = b.y + v.w * dy + 2, W = v.l * k, H = v.h * k, cubes = v.l * v.w * v.h <= 60;
    K.box(x0, y0, W, H, 'rgba(255,255,255,0.07)', T.ink, 4);
    K.line([[x0, y0], [x0 + v.w * dx, y0 - v.w * dy], [x0 + W + v.w * dx, y0 - v.w * dy], [x0 + W + v.w * dx, y0 - v.w * dy + H], [x0 + W, y0 + H]], T.ink, 4); K.line([[x0 + W, y0], [x0 + W + v.w * dx, y0 - v.w * dy]], T.ink, 4);
    if (cubes) {
      for (let i = 1; i < v.l; i++) K.line([[x0 + i * k, y0 + H], [x0 + i * k, y0], [x0 + i * k + v.w * dx, y0 - v.w * dy]], T.dim, 2);
      for (let i = 1; i < v.h; i++) K.line([[x0, y0 + i * k], [x0 + W, y0 + i * k], [x0 + W + v.w * dx, y0 + i * k - v.w * dy]], T.dim, 2);
      for (let i = 1; i < v.w; i++) K.line([[x0 + i * dx, y0 - i * dy], [x0 + W + i * dx, y0 - i * dy], [x0 + W + i * dx, y0 - i * dy + H]], T.dim, 2);
    }
    K.text(v.l, x0 + W / 2, y0 + H + 20, 28); K.text(v.h, x0 - 20, y0 + H / 2, 28); K.text(v.w, x0 + W + (v.w * dx) / 2 + 18, y0 + H - (v.w * dy) / 2 + 12, 28);
  },
  circle(K, v, b) {
    const { T } = K, r = Math.min(b.w, b.h) / 2 - 6, x = b.x + b.w / 2, y = b.y + b.h / 2; K.ring(x, y, r, T.ink, 5); K.dot(x, y, 6, T.hot);
    if (v.d != null) { K.line([[x - r, y], [x + r, y]], T.hot, 4); K.text(m1(v.d), x, y - 22, 28); } else K.line([[x, y], [x + r, y]], T.hot, 4);   // the radius is sometimes the question: no number on it
  },
  cutout(K, v, b) {
    const r = block(v.outer[0], v.outer[1], b), k = r.w / v.outer[0], w = Math.max(40, v.inner[0] * k), h = Math.max(30, v.inner[1] * (r.h / v.outer[1])), x = r.x + r.w * 0.5 - w / 2, y = r.y + r.h * 0.5 - h / 2;
    K.box(r.x, r.y, r.w, r.h, 'rgba(255,255,255,0.1)', K.T.ink, 5); K.box(x, y, w, h, K.T.bg, K.T.hot, 4);
    K.text(m1(v.outer[0]), r.x + r.w / 2, r.y + r.h + 24, 28); K.text(m1(v.outer[1]), r.x + r.w + 12, r.y + r.h / 2, 28, K.T.hot, 'left'); K.text(`${v.inner[0]}×${v.inner[1]}`, x + w / 2, y + h / 2, 22);
  },
  lshape(K, v, b) {
    const [[a, c], [d, e]] = v.parts, k = Math.min((b.w - 150) / Math.max(a, d), (b.h - 20) / (c + e)), x = b.x + 80, y = b.y + 6;
    K.box(x, y, d * k, e * k, 'rgba(255,255,255,0.06)', K.T.ink, 5); K.box(x, y + e * k, a * k, c * k, 'rgba(255,255,255,0.12)', K.T.ink, 5);
    K.text(`${d}×${e}`, x + (d * k) / 2, y + (e * k) / 2, 26); K.text(`${a}×${c}`, x + (a * k) / 2, y + e * k + (c * k) / 2, 26);
  },
  polygon(K, v, b) {
    const r = Math.min(b.w, b.h - 24) / 2 - 4, x = b.x + b.w / 2, y = b.y + r + 2, turn = 90 + 180 / v.n;
    const pts = Array.from({ length: v.n }, (_, i) => [x + Math.cos((turn + (i * 360) / v.n) * RAD) * r, y + Math.sin((turn + (i * 360) / v.n) * RAD) * r]);
    K.line(pts, K.T.ink, 5, true); K.text(m1(v.side), x, y + r + 14, 28);
  },
  house(K, v, b) {
    const r = block(v.w, v.wall + v.roof, b), wy = r.y + (r.h * v.roof) / (v.wall + v.roof);
    K.line([[r.x, wy], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [r.x + r.w, wy], [r.x + r.w / 2, r.y]], K.T.ink, 5, true); K.dash([r.x, wy], [r.x + r.w, wy]); K.dash([r.x + r.w / 2, r.y], [r.x + r.w / 2, wy]);
    K.text(m1(v.w), r.x + r.w / 2, r.y + r.h + 24, 28); K.text(m1(v.wall), r.x + r.w + 12, (wy + r.y + r.h) / 2, 28, K.T.hot, 'left'); K.text(m1(v.roof), r.x + r.w / 2 + 10, (wy + r.y) / 2 + 8, 24, K.T.hot, 'left');
  },
};
