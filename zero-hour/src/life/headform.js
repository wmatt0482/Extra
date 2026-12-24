// LIFE head, hair and hands: the close-up parts of a resident. The head is a ring surface whose rows and columns sit
// where the features are, shaped by a handful of soft bumps (brow, sockets, cheekbones, nose, lips, chin). Eyes are
// real balls on their own bones behind almond-shaped lids; hair is a shell plus tapered locks that break its edge.
// Units are metres in the 1.75 m base figure (see body.js); far bodies keep a light version of the same shapes.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, gs = (x, s) => Math.exp(-(x * x) / (2 * s * s));

//                  y      rx     front  back   exponent (below the chin: neck and the space long hair hangs in)
export const HEAD = [[1.523, 0.0370, 0.0690, 0.040, 1.85], [1.531, 0.0445, 0.0795, 0.050, 1.85], [1.543, 0.0520, 0.0852, 0.058, 1.9], [1.562, 0.0598, 0.0866, 0.069, 1.95], [1.590, 0.0668, 0.0868, 0.083, 2.05], [1.615, 0.0714, 0.0876, 0.092, 2.1], [1.640, 0.0744, 0.0886, 0.0985, 2.15], [1.665, 0.0758, 0.0900, 0.1015, 2.2], [1.690, 0.0765, 0.0918, 0.1010, 2.2], [1.713, 0.0738, 0.0878, 0.0960, 2.15], [1.733, 0.0645, 0.0735, 0.0830, 2.1], [1.748, 0.0475, 0.0525, 0.0610, 2.05], [1.757, 0.0250, 0.0280, 0.0330, 2.0], [1.7595, 0.001, 0.001, 0.001, 2.0]];
/** Middle of an eyeball (right side) and its radius; heights of the mouth line and the base of the nose. */
export const EYE = [0.0315, 1.6555, -0.0672], EYE_R = 0.0122, MOUTH_Y = 1.5832, NOSE_Y = 1.606;
/** Hinge of the jaw. */
export const JAW = [0, 1.612, 0.004];

/** Turn (0..1, 0.5 = straight ahead) of the point at sideways distance x and height y on the front of the head. */
export function turnAt(x, y) {
  let i = 0; while (i < HEAD.length - 2 && y > HEAD[i + 1][0]) i++;
  const a = HEAD[i], b = HEAD[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), rx = a[1] + (b[1] - a[1]) * t, n = a[4] + (b[4] - a[4]) * t;
  return 0.5 - (Math.sign(x) * Math.asin(Math.min(1, Math.pow(Math.abs(x) / rx, n / 2)))) / TAU;
}
/** How far the face stands out from the plain ring at (x, y), metres forward. s: the person's shape. */
export function features(x, y, s) {
  const ax = Math.abs(x), nose = s.nose ?? 1, nw = s.noseW ?? 1, lips = s.lips ?? 1, brow = s.brow ?? 1, cheek = s.cheek ?? 1; let d = 0;
  // forehead, brow ridge, bridge of the nose
  d += 0.0042 * brow * gs(y - 1.6795, 0.0075) * (gs(ax - 0.025, 0.016) + 0.35 * gs(x, 0.012)); d -= 0.0036 * gs(x, 0.010) * gs(y - 1.667, 0.0065); d -= 0.0030 * gs(ax - 0.058, 0.010) * gs(y - 1.678, 0.014);
  // sockets: deep beside the nose, shallow outside
  d -= 0.0086 * gs(ax - 0.0315, 0.0125) * gs(y - 1.6555, 0.0098) + 0.0082 * gs(ax - 0.0185, 0.0062) * gs(y - 1.6545, 0.0095);
  // cheekbones and the hollow under them
  d += 0.0046 * cheek * gs(ax - 0.044, 0.0135) * gs(y - 1.6275, 0.0105); d -= 0.0030 * cheek * gs(ax - 0.047, 0.012) * gs(y - 1.590, 0.013);
  // nose: ridge, tip, wings
  const h = y > 1.6155 ? 1 - ss(1.612, 1.673, y) : ss(1.6035, 1.6125, y), w = (0.0050 + 0.0030 * ss(1.655, 1.616, y)) * nw;
  d += nose * 0.0232 * h * gs(x, w); d += nose * 0.0030 * gs(x, 0.007) * gs(y - 1.6165, 0.005); d += 0.0082 * gs(ax - 0.0122 * nw, 0.0044 * nw) * gs(y - 1.6118, 0.0052);
  // the curve of the teeth, lips, chin
  d += 0.0046 * gs(x, 0.025) * gs(y - 1.588, 0.017);
  const cx = 1 - 0.55 * ss(0.010, 0.026, ax); d += lips * 0.0046 * gs(x, 0.0165) * gs(y - 1.5888, 0.0031) * cx; d += lips * 0.0056 * gs(x, 0.0145) * gs(y - 1.5768, 0.0038); d -= 0.0030 * gs(x, 0.019) * gs(y - MOUTH_Y, 0.0015);
  d -= 0.0032 * gs(x, 0.018) * gs(y - 1.5665, 0.0045); d += 0.0062 * gs(x, 0.0135 + 0.006 * ((s.jaw ?? 1) - 0.9) * 5) * gs(y - 1.5475, 0.0095); d -= 0.0022 * gs(ax - 0.0265, 0.0045) * gs(y - 1.5825, 0.006);
  return d;
}
/** How much the bottom of the head lifts from the chin back to the corner of the jaw (a: radians from the front). */
export const jawRise = (a, y) => (0.052 * ss(0.38, 1.45, a) + 0.016 * ss(1.5, 2.5, a)) * ss(1.606, 1.523, y);

const deg = (l) => { const o = []; for (let i = l.length - 1; i > 0; i--) o.push(0.5 - l[i] / 360); for (const v of l) o.push(0.5 + v / 360); return o; };
const COLS = [deg([0, 3.4, 7, 11, 15.5, 20.5, 26, 32, 39, 47, 57, 69, 84, 102, 126, 152, 180]), deg([0, 4, 8.6, 14, 20.5, 28, 37, 48, 63, 86, 122, 180])];
const ROWS = [
  [1.523, 1.5265, 1.533, 1.541, 1.549, 1.557, 1.5635, 1.569, 1.5735, 1.5775, 1.5812, 1.5832, 1.5856, 1.5895, 1.594, 1.599, 1.6042, 1.6085, 1.6128, 1.618, 1.6245, 1.632, 1.6395, 1.6455, 1.651, 1.6565, 1.662, 1.668, 1.6745, 1.6815, 1.690, 1.702, 1.716, 1.730, 1.743, 1.7535, 1.7595],
  [1.523, 1.529, 1.540, 1.551, 1.561, 1.569, 1.5765, 1.5815, 1.5838, 1.589, 1.596, 1.6042, 1.611, 1.6175, 1.628, 1.638, 1.6465, 1.6555, 1.6645, 1.6735, 1.683, 1.699, 1.719, 1.739, 1.7535, 1.7595],
];

/** Head: skin, eyes, lids, ears. b: Body. */
export function buildHead(b, skin, cell, B, FACE_Y) {
  const far = b.lod, fine = b.fine ? 0 : 1, U = far ? null : COLS[fine], Y = far ? [1.523, 1.545, 1.572, 1.5832, 1.604, 1.6145, 1.640, 1.6555, 1.679, 1.72, 1.745, 1.7595] : ROWS[fine], under = far ? 0 : 1, nv = Y.length - 1 + under;
  const at = (u, y, o) => {
    b.skull(u, y, 0, o, true);
    const front = gs(Math.min(1, Math.abs(u - 0.5) * 6), 0.42); b._w(B.jaw, y < MOUTH_Y - 0.0008 ? front * ss(1.523, 1.532, y + 0.004) * (0.55 + 0.45 * ss(1.5832, 1.578, y)) + 0.001 : 0, B.head, y < MOUTH_Y - 0.0008 ? 1 - front * (0.55 + 0.45 * ss(1.5832, 1.578, y)) * ss(1.523, 1.532, y + 0.004) : 1);
    o.v = 1 - (y - FACE_Y[0]) / (FACE_Y[1] - FACE_Y[0]);
  };
  b.grid(far ? 16 : U.length - 1, nv, (u, v, o) => {
    const i = Math.round(v * nv), t = far ? b.warp(u) : U[Math.round(u * (U.length - 1))];
    if (under && i === 0) { at(t, Y[0], o); o.x *= 0.6; o.z = 0.004 + (o.z - 0.004) * 0.6; o.y += 0.012; o.k = 0.5; } else at(t, Y[i - under], o);
    o.u = b.unwarp(t);
  }, { cell, color: skin, closed: true });
  for (const side of [-1, 1]) {
    const ex = side * EYE[0], ey = EYE[1], ez = EYE[2], nu = far ? 4 : fine ? 6 : 8, eye = side > 0 ? B.eyeR : B.eyeL;
    // ball, looking along -Z
    b.grid(nu, far ? 3 : fine ? 5 : 6, (u, v, o) => { const a = -1.2 + 2.4 * u, e = -0.85 + 1.7 * v, c = Math.cos(e); o.x = ex - Math.sin(a) * c * EYE_R; o.y = ey + Math.sin(e) * EYE_R; o.z = ez - Math.cos(a) * c * EYE_R; o.u = 0.5 + Math.sin(a) * c * 0.52; o.v = 0.5 - Math.sin(e) * 0.52; b._w(eye, 1); o.k = 1 - 0.30 * ss(0.05, 0.6, e) - 0.2 * ss(0.7, 1.15, Math.abs(a)); }, { cell: 'eye' });
    // lids: t = -1 at the corner by the nose, 1 at the outer corner; the opening is an almond, a little higher outside
    const open = b.s.eye ?? 1, top = (t) => (0.03 + 0.285 * open * Math.pow(1 - Math.abs(t) ** 2.3, 0.8)) + 0.035 * t, low = (t) => (-0.03 - 0.285 * open * Math.pow(1 - Math.abs(t) ** 2.0, 0.9)) + 0.035 * t;
    const lid = (rows, upper) => b.grid(nu, rows.length - 1, (u, v, o) => {
      const [f, r, k] = rows[Math.round(v * (rows.length - 1))], t = (u * 2 - 1) * (side > 0 ? -1 : 1), a = -1.22 + 2.44 * u, e0 = upper ? top(t) : low(t), e = e0 + ((upper ? 1.42 : -1.38) - e0) * f, c = Math.cos(e), q = r * (1 - 0.05 * t * t * f);
      o.x = ex - Math.sin(a) * c * q; o.y = ey + Math.sin(e) * q; o.z = ez - Math.cos(a) * c * q; b._w(upper ? B.lids : B.head, 1); o.k = k;
    }, { cell: 'skin', color: skin, flip: !upper });
    if (far) { lid([[0, EYE_R * 1.06, 0.5], [1, EYE_R * 1.07, 0.84]], true); } else {
      lid([[0, EYE_R * 0.99, 0.16], [0.035, EYE_R * 1.10, 0.22], [0.17, EYE_R * 1.115, 0.86], [0.55, EYE_R * 1.10, 0.90], [1, EYE_R * 1.02, 0.80]], true); lid([[0, EYE_R * 0.99, 0.55], [0.06, EYE_R * 1.07, 0.74], [0.4, EYE_R * 1.08, 0.92], [1, EYE_R * 0.98, 0.9]], false);
    }
    ear(b, side, skin, B, far, fine);
  }
}
/** Ear: rim, fold and hollow as rings of one outline. */
function ear(b, side, skin, B, far, fine) {
  if (far) { b.grid(5, 3, (u, v, o) => { const a = u * TAU, e = (v - 0.5) * Math.PI, w = Math.cos(e); o.x = side * 0.0785 + Math.sin(a) * w * 0.0085; o.y = 1.640 + Math.sin(e) * 0.0305; o.z = 0.012 + Math.cos(a) * w * 0.0175; b._w(B.head, 1); }, { cell: 'skin', color: skin, closed: true }); return; }
  //             size  out(front, back)  shade
  const R = [[0.80, 0, 0, 0.8], [1.0, 0.004, 0.0135, 1], [1.0, 0.0065, 0.0165, 1.04], [0.80, 0.0055, 0.0145, 0.92], [0.60, 0.004, 0.0085, 0.62], [0.12, 0.0015, 0.003, 0.42]];
  b.grid(fine ? 8 : 12, fine ? 4 : 5, (u, v, o) => {
    const r = fine ? [R[0], R[1], R[2], R[4], R[5]][Math.round(v * 4)] : R[Math.round(v * 5)], a = u * TAU, sy = Math.sin(a), cz = Math.cos(a), rear = 0.5 + 0.5 * cz, h = sy > 0 ? 0.0315 : 0.031, w = 0.0172 * (1 - 0.30 * Math.max(0, -sy));
    const y = sy * h * r[0], z = cz * w * r[0] + y * 0.24; o.x = side * (0.0735 + r[1] + (r[2] - r[1]) * rear * (1 - 0.35 * Math.max(0, -sy))); o.y = 1.637 + y; o.z = 0.013 + z; b._w(B.head, 1); o.k = r[3];
  }, { cell: 'skin', color: skin, closed: true, flip: side > 0 });
}

/**
 * One lock of hair lying on the head: from turn u0 / height y0 to u1 / y1, w metres wide, standing off by h0 at the
 * root and h1 at its fullest, drawn in to a point.
 */
export function lock(b, u0, y0, u1, y1, w, h0, h1, { cell = 'hair', color, k = 1, seg = 3, tip = 0.002, bend = 0, drape = false } = {}) {
  const R = 0.085, dx = (u1 - u0) * TAU * R, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; b.drape = drape;
  b.grid(b.fine ? 2 : 1, seg, (u, v, o) => {
    const c = Math.sin(v * Math.PI) * bend, side = (u - 0.5) * w * Math.pow(1 - v, 0.55) * (0.7 + 0.3 * Math.sin(Math.min(1, v * 2.2) * Math.PI * 0.5)), uu = u0 + (u1 - u0) * v + ((nx * (side + c)) / (TAU * R)), yy = Math.min(1.7585, y0 + dy * v + ny * (side + c));
    const mid = b.fine && Math.abs(u - 0.5) < 0.1 ? w * 0.24 * (1 - v) : 0, h = h0 + (h1 - h0) * Math.sin(Math.min(1, v * 1.7) * Math.PI * 0.5) * (1 - ss(0.6, 1, v)) + tip * ss(0.6, 1, v) - (h0 - 0) * ss(0.6, 1, v);
    b.skull(uu, yy, Math.max(tip, h) + mid, o); o.k *= k * (0.74 + 0.26 * ss(0, 0.5, v)); o.u = 0.1 + 0.8 * u; o.v = v;
  }, { cell, color });
  b.drape = false;
}

/** Hand: palm, four fingers with two joints, thumb. Bind pose: hanging, palm towards the body, thumb forward. */
export function buildHand(b, side, x0, y0, z0, cell, color, k, B) {
  const hb = side > 0 ? B.handR : B.handL, fb = side > 0 ? B.fingR : B.fingL, tb = side > 0 ? B.tipR : B.tipL, fine = b.fine;
  // palm: [down, towards the body, forward offset, half thickness, half width]
  const M = [[-0.062, 0.0015, 0.001, 0.0262, 0.0285], [-0.018, 0, 0, 0.0200, 0.0265], [0.004, 0, 0, 0.0175, 0.0265], [0.026, 0.001, -0.002, 0.0150, 0.0335], [0.055, 0.002, -0.002, 0.0145, 0.0395], [0.080, 0.001, -0.001, 0.0125, 0.0405], [0.094, 0, 0, 0.0070, 0.0370]];
  b.grid(fine ? 10 : 8, M.length - 1, (u, v, o) => {
    const m = M[Math.round((1 - v) * (M.length - 1))], a = u * TAU, s = Math.sin(a), c = Math.cos(a), heel = c < 0 ? 0.0045 * gs(m[0] - 0.036, 0.018) : 0.003 * gs(m[0] - 0.04, 0.02);     // pads of the thumb and of the little finger
    o.x = x0 - side * m[1] + side * (Math.sign(s) * Math.pow(Math.abs(s), 0.8)) * (m[3] + (s < 0 ? heel : 0)) * k; o.y = y0 - m[0]; o.z = z0 + m[2] + Math.sign(c) * Math.pow(Math.abs(c), 0.85) * m[4] * (0.94 + 0.06 * k); b._w(hb, 1); o.k = s < 0 ? 0.93 : 1;
  }, { cell, color, closed: true, flip: side < 0 });
  const T = fine ? [[0, 1.02], [0.14, 1.04], [0.40, 0.95], [0.50, 1.02], [0.60, 0.93], [0.86, 0.86], [0.96, 0.62], [1, 0.16]] : [[0, 1.02], [0.44, 0.98], [0.56, 0.98], [0.88, 0.84], [1, 0.3]];
  /** digit along a bent line: base p, first direction d (unit), length L, radius r, bend towards the palm */
  const digit = (p, d, L, r, bend, w) => {
    const c = Math.cos(bend), s = Math.sin(bend), J = 0.5, e = [d[0] * c + side * d[1] * s, d[1] * c, d[2]];
    b.grid(fine ? 7 : 5, T.length - 1, (u, v, o) => {
      const [t, q] = T[Math.round((1 - v) * (T.length - 1))], a = u * TAU, m = Math.min(t, J), n = Math.max(0, t - J), rr = r * q * (1 - 0.14 * t) * k;
      o.x = p[0] + (d[0] * m + e[0] * n) * L + side * Math.sin(a) * rr * 0.92; o.y = p[1] + (d[1] * m + e[1] * n) * L; o.z = p[2] + (d[2] * m + e[2] * n) * L + Math.cos(a) * rr;
      o.k = Math.sin(a) < -0.3 ? 0.92 : 1 - 0.10 * gs(t - 0.5, 0.05); if (w) { const f = ss(0.0, 0.16, t), g = ss(0.42, 0.58, t); b._w(hb, 1 - f, fb, f * (1 - g), tb, f * g); } else b._w(hb, 1);
    }, { cell, color, closed: true, flip: side < 0 });
  };
  for (let f = 0; f < 4; f++) digit([x0, y0 - [0.083, 0.088, 0.085, 0.077][f], z0 + [-0.0298, -0.0102, 0.0094, 0.0282][f]], [-side * [0.02, 0.05, 0.09, 0.14][f], -0.995, [-0.05, -0.012, 0.022, 0.07][f]], [0.071, 0.079, 0.074, 0.057][f], [0.0092, 0.0095, 0.0090, 0.0078][f], [0.10, 0.14, 0.2, 0.28][f], 1);
  digit([x0 - side * 0.007, y0 - 0.022, z0 - 0.021], [-side * 0.24, -0.72, -0.65], 0.072, 0.0122, 0.05, 0);
}
