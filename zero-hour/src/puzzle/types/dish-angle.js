// Terminal: DISH ALIGNMENT. Each step shows a geometry diagram with one unknown angle. Work it out, then turn
// the dish dial to that angle (drag the needle, use the arrow keys, or type the degrees) and lock it.
// Spec params: none. Skill: angles (turns, complementary and supplementary angles, triangles, parallel lines).
import { h, s, svg, stepper, fill, polar, arcPath } from '../parts.js';
import { fracStr, resultDigit } from '../mathlite.js';

// --- drawing helpers: angles in degrees, counter-clockwise from east, on a y-down canvas ------------
const rad = (d) => (d * Math.PI) / 180;
const pt = (cx, cy, r, d) => [cx + r * Math.cos(rad(d)), cy - r * Math.sin(rad(d))];
const line = (a, b, cls = 'ln tx') => s('path', { class: cls, d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}` });
function wedge(c, r, a0, a1, cls) {
  const p0 = pt(c[0], c[1], r, a0), p1 = pt(c[0], c[1], r, a1);
  return s('path', { class: cls, d: `M${c[0]} ${c[1]} L${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Z` });
}
/** Angle marker between directions a0 and a1 (a1 > a0) at vertex c, with a label. `ask` marks the unknown; `out` (-1 left, 1 right) sets the label beside the corner when the shape is too narrow to hold it. */
function mark(c, a0, a1, text, ask, r = 34, out = 0) {
  const mid = (a0 + a1) / 2, span = a1 - a0;
  const lr = r + (span < 35 ? 30 : 20), lp = out ? [c[0] + out * 34, c[1] - 12] : pt(c[0], c[1], lr, mid);
  return s('g', { class: ask ? 'zp-ang ask' : 'zp-ang' }, wedge(c, r, a0, a1, 'w'),
    s('text', { class: 'mid', x: lp[0], y: lp[1] + 5 }, text));
}
const dot = (p) => s('circle', { class: 'zp-vtx', cx: p[0], cy: p[1], r: 3.5 });
const note = (x, y, text, cls = 'dim') => s('text', { class: cls, x, y }, text);
/** Triangle with base angles A (left) and B (right); returns its corner points [left, right, apex]. */
function tri(A, B, w = 320, top = 40, base = 250) {
  const C = 180 - A - B;
  let c = w;
  const hgt = (len) => (len * Math.sin(rad(A)) * Math.sin(rad(B))) / Math.sin(rad(C));
  if (hgt(c) > base - top) c = ((base - top) * Math.sin(rad(C))) / (Math.sin(rad(A)) * Math.sin(rad(B)));
  const apexX = (hgt(c) / Math.tan(rad(A)));
  let x0 = 210 - c / 2;
  x0 = Math.max(24, Math.min(396 - c, x0)); if (x0 + apexX < 24) x0 = 24 - apexX; if (x0 + apexX > 396) x0 = 396 - apexX;
  return [[x0, base], [x0 + c, base], [x0 + apexX, base - hgt(c)]];
}
const poly = (pts, cls = 'ln tx') => s('path', { class: cls, d: 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z' });

// --- problem makers: each returns { prompt, answer, hints, explain, draw() -> svg children } ---------
const MAKE = {
  turn(r) {
    const [n, word] = r.pick([[1, 'a quarter'], [2, 'a half'], [3, 'three quarters']]);
    const ans = n * 90;
    return { answer: ans, prompt: `A full turn is 360°. Turn the dish ${word} turn clockwise from 0°.`,
      hints: ['A full turn is 360°. Cut it into four equal quarter turns.', 'One quarter turn is 360 ÷ 4.', n > 1 ? `${word} turn is ${n} quarter turns.` : 'A quarter turn makes a square corner, like the corner of a door.'],
      explain: ['360 ÷ 4 = 90° for a quarter turn', ...(n > 1 ? [`${n} × 90 = ${ans}°`] : [])],
      draw: () => [s('circle', { class: 'ln', cx: 210, cy: 150, r: 110 }), wedge([210, 150], 110, 90 - ans, 90, 'zp-sector'), line([210, 150], pt(210, 150, 110, 90)), line([210, 150], pt(210, 150, 110, 90 - ans), 'ln am'), dot([210, 150]),
        note(216, 34, '0°'), s('text', { class: 'mid am', x: pt(210, 150, 62, 90 - ans / 2)[0], y: pt(210, 150, 62, 90 - ans / 2)[1] + 5 }, '?°'), note(24, 284, `${word} turn, clockwise`)] };
  },
  fraction(r, L) {
    const [n, d] = r.pick(L <= 4 ? [[1, 8], [1, 6], [1, 3], [1, 12]] : L <= 6 ? [[3, 8], [2, 3], [5, 12], [1, 5], [5, 6]] : [[5, 8], [7, 12], [3, 10], [4, 9], [7, 18]]);
    const ans = (360 * n) / d;
    return { answer: ans, prompt: `Final trim: turn the dish ${n}/${d} of a full turn clockwise from 0°.`,
      hints: ['A full turn is 360°.', n > 1 ? `One part: 360 ÷ ${d} = ${360 / d}°.` : `Split the full turn into ${d} equal parts.`, n > 1 ? `You need ${n} of those parts.` : `360 ÷ ${d} = ?`],
      explain: [`360 ÷ ${d} = ${360 / d}°`, ...(n > 1 ? [`${n} × ${360 / d} = ${ans}°`] : [])],
      draw: () => [s('circle', { class: 'ln', cx: 210, cy: 150, r: 110 }), ...Array.from({ length: d }, (_, i) => line([210, 150], pt(210, 150, 110, 90 - (360 / d) * i), 'ln thin dash')),
        wedge([210, 150], 110, 90 - ans, 90, 'zp-sector'), line([210, 150], pt(210, 150, 110, 90)), line([210, 150], pt(210, 150, 110, 90 - ans), 'ln am'), dot([210, 150]), note(216, 34, '0°'), note(24, 284, `${fracStr(n, d)} of 360°, clockwise`)] };
  },
  add(r, L) {
    const g = L <= 2 ? 10 : 5, a = r.int(2, 8) * 10, b = r.int(L <= 2 ? 1 : 3, 7) * g + (L <= 2 ? 0 : 5 * r.int(0, 1));
    const ans = a + b, c = [210, 250];
    return { answer: ans, prompt: `The dish points ${a}° round from the rail. The relay is ${b}° further round. Dial the angle from the rail to the relay.`,
      hints: ['The two angles sit side by side, so add them.', `${a} + ${b} = ?`], explain: [`${a}° + ${b}° = ${ans}°`],
      draw: () => [line([30, 250], [390, 250], 'ln'), line(c, pt(c[0], c[1], 170, a)), line(c, pt(c[0], c[1], 170, ans), 'ln am'), mark(c, 0, a, `${a}°`, false, 44), mark(c, a, ans, `${b}°`, false, 70), dot(c),
        note(396, 244, 'RAIL', 'dim end'), s('text', { class: 'am mid', x: pt(c[0], c[1], 188, ans)[0], y: pt(c[0], c[1], 188, ans)[1] + 4 }, 'RELAY')] };
  },
  right(r, L) {
    const a = L <= 4 ? r.int(3, 15) * 5 : r.int(12, 78), ans = 90 - a, c = [110, 250];
    return { answer: ans, prompt: `The mast stands at a right angle to the roof. A stay cable takes up ${a}° of that corner. Dial the angle that is left.`,
      hints: ['A right angle is 90°.', `The two parts fill the corner together: ${a} + ? = 90.`, `90 − ${a} = ?`], explain: [`${a}° + ?° = 90°`, `90 − ${a} = ${ans}°`],
      draw: () => [line(c, [370, 250]), line(c, [110, 40]), s('path', { class: 'ln thin', d: 'M110 232 H128 V250' }), line(c, pt(c[0], c[1], 220, a), 'ln am'), mark(c, 0, a, `${a}°`, false, 54), mark(c, a, 90, '?', true, 54), dot(c), note(300, 270, 'ROOF'), note(64, 60, 'MAST')] };
  },
  straight(r, L) {
    const a = L <= 4 ? r.int(5, 31) * 5 : r.int(25, 155), ans = 180 - a, c = [210, 230];
    return { answer: ans, prompt: `The feed arm meets the straight rail at ${a}° on one side. Dial the angle on the other side.`,
      hints: ['Angles on a straight line add up to 180°.', `${a} + ? = 180.`, `180 − ${a} = ?`], explain: [`${a}° + ?° = 180°`, `180 − ${a} = ${ans}°`],
      draw: () => [line([30, 230], [390, 230]), line(c, pt(c[0], c[1], 170, a), 'ln am'), mark(c, 0, a, `${a}°`, false, 46), mark(c, a, 180, '?', true, 46), dot(c), note(30, 254, 'RAIL')] };
  },
  triangle(r, L) {
    let A, B; do { A = (L <= 5 ? r.int(6, 16) * 5 : r.int(28, 85)); B = (L <= 5 ? r.int(6, 16) * 5 : r.int(28, 85)); } while (A + B > 150 || A + B < 70);
    const ans = 180 - A - B;
    return { answer: ans, prompt: `Dish, tower and relay make a triangle. Two of its angles are ${A}° and ${B}°. Dial the third.`,
      hints: ['The three angles of any triangle add up to 180°.', `${A} + ${B} = ${A + B}.`, `180 − ${A + B} = ?`], explain: [`${A}° + ${B}° = ${A + B}°`, `180 − ${A + B} = ${ans}°`],
      draw: () => { const [p, q, t] = tri(A, B), o = q[0] - p[0] < 190 ? 1 : 0; return [poly([p, q, t]), mark(p, 0, A, `${A}°`, false, 34, -o), mark(q, 180 - B, 180, `${B}°`, false, 34, o), mark(t, 180 + A, 360 - B, '?', true), dot(p), dot(q), dot(t), note(p[0] - 4, p[1] + 22, 'DISH'), note(q[0] - 44, q[1] + 22, 'TOWER'), s('text', { class: 'dim mid', x: t[0], y: t[1] - 10 }, 'RELAY')]; } };
  },
  point(r) {
    let a, b, c; do { a = r.int(8, 28) * 5; b = r.int(8, 28) * 5; c = r.int(8, 28) * 5; } while (a + b + c > 320 || a + b + c < 200);
    const ans = 360 - a - b - c, o = [210, 150];
    return { answer: ans, prompt: `Four beams meet at the hub. Three of the gaps between them are ${a}°, ${b}° and ${c}°. Dial the fourth gap.`,
      hints: ['Angles all the way round a point add up to 360°.', `${a} + ${b} + ${c} = ${a + b + c}.`, `360 − ${a + b + c} = ?`], explain: [`${a}° + ${b}° + ${c}° = ${a + b + c}°`, `360 − ${a + b + c} = ${ans}°`],
      draw: () => { const cum = [0, a, a + b, a + b + c]; return [...cum.map((d) => line(o, pt(o[0], o[1], 125, d))), mark(o, 0, a, `${a}°`, false, 40), mark(o, a, a + b, `${b}°`, false, 40), mark(o, a + b, a + b + c, `${c}°`, false, 40), mark(o, a + b + c, 360, '?', true, 40), dot(o)]; } };
  },
  isosceles(r) {
    const apexGiven = r.bool(), base = r.int(20, 37) * 2, apex = 180 - 2 * base;
    const ans = apexGiven ? base : apex;
    return { answer: ans, prompt: apexGiven ? `The two struts are the same length, so the frame is an isosceles triangle. The angle between the struts is ${apex}°. Dial one of the two equal base angles.` : `The two struts are the same length, so the two base angles match. Each base angle is ${base}°. Dial the angle between the struts.`,
      hints: ['Equal sides mean equal base angles. All three angles still add up to 180°.', apexGiven ? `The two base angles share 180 − ${apex} = ${180 - apex}.` : `The two base angles use up ${base} + ${base} = ${2 * base}.`, apexGiven ? `${180 - apex} ÷ 2 = ?` : `180 − ${2 * base} = ?`],
      explain: apexGiven ? [`180 − ${apex} = ${180 - apex}° for the two equal angles`, `${180 - apex} ÷ 2 = ${base}°`] : [`${base} + ${base} = ${2 * base}°`, `180 − ${2 * base} = ${apex}°`],
      draw: () => { const [p, q, t] = tri(base, base, 300); const tick = (u, v) => { const mx = (u[0] + v[0]) / 2, my = (u[1] + v[1]) / 2, dx = v[0] - u[0], dy = v[1] - u[1], n = Math.hypot(dx, dy); return s('path', { class: 'ln am', d: `M${(mx - (dy / n) * 8).toFixed(1)} ${(my + (dx / n) * 8).toFixed(1)} L${(mx + (dy / n) * 8).toFixed(1)} ${(my - (dx / n) * 8).toFixed(1)}` }); };
        return [poly([p, q, t]), tick(p, t), tick(q, t), mark(p, 0, base, apexGiven ? '?' : `${base}°`, apexGiven, 34, q[0] - p[0] < 190 ? -1 : 0), mark(q, 180 - base, 180, apexGiven ? '?' : `${base}°`, apexGiven, 34, q[0] - p[0] < 190 ? 1 : 0), mark(t, 180 + base, 360 - base, apexGiven ? `${apex}°` : '?', !apexGiven), dot(p), dot(q), dot(t)]; } };
  },
  parallel(r) {
    const a = r.int(9, 26) * 5, kind = r.pick(['co', 'alt', 'cor']);
    const ans = kind === 'co' ? 180 - a : a;
    const p1 = [150 + 60 / Math.tan(rad(a)) * 0, 100]; const top = [240, 100], dx = 120 / Math.tan(rad(a)), bot = [240 - dx, 220];
    void p1;
    return { answer: ans, prompt: `Two feed rails run parallel and a brace crosses both. The brace makes ${a}° with the top rail. Dial the marked angle at the bottom rail.`,
      hints: kind === 'co' ? ['The two marked angles sit between the rails on the same side of the brace.', 'Angles like that (co-interior) add up to 180°.', `180 − ${a} = ?`] : kind === 'alt' ? ['The two marked angles sit between the rails on opposite sides of the brace, like a Z.', 'Alternate angles on parallel lines are equal.', 'So the marked angle matches the one you were given.'] : ['The two marked angles sit in the same position at each crossing, like an F.', 'Corresponding angles on parallel lines are equal.', 'So the marked angle matches the one you were given.'],
      explain: kind === 'co' ? ['Co-interior angles add up to 180°', `180 − ${a} = ${ans}°`] : [`${kind === 'alt' ? 'Alternate' : 'Corresponding'} angles on parallel lines are equal`, `The marked angle is ${ans}°`],
      draw: () => { const ext = (p, d, len) => pt(p[0], p[1], len, d);
        const marks = kind === 'co' ? [mark(top, 180 + a, 360, `${a}°`), mark(bot, 0, a, '?', true)] : kind === 'alt' ? [mark(top, 180, 180 + a, `${a}°`), mark(bot, 0, a, '?', true)] : [mark(top, 0, a, `${a}°`), mark(bot, 0, a, '?', true)];
        return [line([30, 100], [390, 100]), line([30, 220], [390, 220]), s('path', { class: 'ln am', d: 'M330 94 L342 100 L330 106 M330 214 L342 220 L330 226' }), line(ext(top, a, 70), ext(bot, 180 + a, 60), 'ln tx'), ...marks, dot(top), dot(bot), note(30, 84, 'TOP RAIL'), note(30, 244, 'BOTTOM RAIL')]; } };
  },
  exterior(r) {
    let A, B; do { A = r.int(30, 75); B = r.int(30, 75); } while (A + B > 140 || A + B < 80);
    const ans = A + B, C = 180 - ans;
    return { answer: ans, prompt: `The base of the frame is extended past one corner. The two far angles are ${A}° and ${B}°. Dial the outside angle.`,
      hints: ['Find the inside angle at that corner first: the three inside angles make 180°.', `Inside angle = 180 − ${A} − ${B} = ${C}°. It sits on a straight line with the outside angle.`, `180 − ${C} = ? (That is the same as ${A} + ${B}.)`],
      explain: [`Inside angle: 180 − ${A} − ${B} = ${C}°`, `Outside angle: 180 − ${C} = ${ans}°`, `Shortcut: outside angle = ${A} + ${B}`],
      draw: () => { const [p, q, t] = tri(A, C, 250); return [poly([p, q, t]), line(q, [Math.min(404, q[0] + 110), q[1]], 'ln dash'), mark(p, 0, A, `${A}°`), mark(t, 180 + A, 360 - C, `${B}°`), mark(q, 0, 180 - C, '?', true), dot(p), dot(q), dot(t)]; } };
  },
  algebra(r) {
    const x = r.int(4, 10) * 5, two = r.bool();
    const c = two ? 180 - 3 * x : 180 - 2 * x - 20;
    const labels = two ? ['x', '2x', `${c}°`] : ['x', 'x + 20°', `${c}°`];
    const A = x, B = two ? 2 * x : x + 20;
    return { answer: x, prompt: `The frame's angles are ${labels[0]}, ${labels[1].replace('°', '')}${two ? '' : '°'} and ${c}°. Dial the value of x.`,
      hints: ['The three angles add up to 180°. Write that as an equation.', two ? `x + 2x + ${c} = 180, so 3x = ${180 - c}.` : `x + x + 20 + ${c} = 180, so 2x = ${180 - c - 20}.`, two ? `${180 - c} ÷ 3 = ?` : `${180 - c - 20} ÷ 2 = ?`],
      explain: two ? [`x + 2x + ${c} = 180`, `3x = ${180 - c}`, `x = ${x}°`] : [`x + (x + 20) + ${c} = 180`, `2x = ${180 - c - 20}`, `x = ${x}°`],
      draw: () => { const [p, q, t] = tri(A, B); return [poly([p, q, t]), mark(p, 0, A, labels[0], true), mark(q, 180 - B, 180, labels[1], true), mark(t, 180 + A, 360 - B, labels[2]), dot(p), dot(q), dot(t)]; } };
  },
  rate(r) {
    const T = r.pick([12, 18, 20, 24, 30, 36, 40]), per = 360 / T;
    const t = r.int(2, Math.min(T - 2, 15)), ans = per * t;
    return { answer: ans, prompt: `Final trim: the dish sweeps a full 360° in ${T} seconds. How many degrees does it turn in ${t} seconds? Dial it.`,
      hints: ['Find how far it turns in one second first.', `360 ÷ ${T} = ${per}° each second.`, `${per} × ${t} = ?`], explain: [`360 ÷ ${T} = ${per}° per second`, `${per} × ${t} = ${ans}°`],
      draw: () => [s('circle', { class: 'ln', cx: 210, cy: 150, r: 110 }), wedge([210, 150], 110, 90 - ans, 90, 'zp-sector'), line([210, 150], pt(210, 150, 110, 90)), line([210, 150], pt(210, 150, 110, 90 - ans), 'ln am'), dot([210, 150]), note(216, 34, '0 s'), note(24, 284, `full turn: ${T} s    shaded: ${t} s`)] };
  },
};
const PLAN = [['turn', 'add'], ['turn', 'add'], ['add', 'right'], ['right', 'straight', 'fraction'], ['straight', 'triangle', 'fraction'], ['triangle', 'point', 'rate'], ['triangle', 'isosceles', 'point'], ['isosceles', 'parallel', 'exterior'], ['parallel', 'exterior', 'algebra'], ['exterior', 'algebra', 'rate']];
const LABELS = ['Find the bearing', 'Find the tilt', 'Final trim'];
const SKILL_OF = { turn: 'geo.angles.point', fraction: 'geo.angles.point', add: 'geo.angles.line', right: 'geo.angles.line', straight: 'geo.angles.line', triangle: 'geo.angles.triangle', point: 'geo.angles.point', isosceles: 'geo.angles.triangle', parallel: 'geo.angles.line', exterior: 'geo.angles.triangle', algebra: 'alg.twostep', rate: 'ratio.unitrate' };

export default {
  type: 'dish-angle',
  title: 'Relay Dish Alignment',
  system: 'DISH ALIGNMENT',
  skills: ['geo.angles.triangle', 'geo.angles.line', 'geo.angles.point', /^geo/],

  generate({ rng: r, level: L }) {
    const probs = PLAN[L - 1].map((k) => ({ kind: k, ...MAKE[k](r, L) }));
    return {
      briefing: 'The dish lost its pointing data when the power dropped. Each diagram gives you one angle to work out. Dial it in and lock it, and the signal bars will climb.',
      steps: probs.map((p, i) => ({ label: LABELS[i], go: 'LOCK ANGLE', answer: String(p.answer), answerType: 'int', unit: '°', skill: SKILL_OF[p.kind], prompt: p.prompt, hints: p.hints, explain: p.explain })),
      probs,
      online: probs.map((p, i) => `${LABELS[i].replace('Find the ', '').replace('Final ', '').toUpperCase()}  ${p.answer}°`).concat(['CARRIER LOCKED']), done: 'Dish aligned. The uplink is live.',
      result: resultDigit(probs[probs.length - 1].answer),
    };
  },

  mount(host, m, api) {
    let step = 0, angle = 0, locked = false;
    const needle = s('g', { class: 'zp-dial-needle' }, s('path', { class: 'ln am thick', d: 'M150 150 V52' }), s('path', { class: 'zp-dial-dish', d: 'M128 52 Q150 30 172 52' }), s('circle', { class: 'zp-dial-knob', cx: 150, cy: 52, r: 9 }));
    const ticks = [];
    for (let d = 0; d < 360; d += 10) { const major = d % 30 === 0, [x0, y0] = polar(150, 150, 118, d), [x1, y1] = polar(150, 150, major ? 104 : 110, d); ticks.push(s('path', { class: major ? 'ln tx' : 'ln', d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}` })); if (major) { const [tx, ty] = polar(150, 150, 134, d); ticks.push(s('text', { class: 'mid dim', x: tx, y: ty + 4.5 }, String(d))); } }
    const sweep = s('path', { class: 'zp-dial-sweep', d: '' });
    const dial = svg(300, 300, { class: 'zp-svg zp-dial', tabindex: '0', role: 'slider', 'aria-label': 'dish angle in degrees', 'aria-valuemin': '0', 'aria-valuemax': '359', 'aria-valuenow': '0' },
      s('circle', { class: 'zp-dial-face', cx: 150, cy: 150, r: 120 }), ticks, sweep, needle, s('circle', { class: 'zp-dial-hub', cx: 150, cy: 150, r: 12 }));
    const fAngle = stepper({ id: 'angle', label: 'DIAL SETTING', aria: 'dial setting in degrees', unit: '°', kind: 'int', max: 3, width: 3.4, value: '0', step: 1, lo: 0, hi: 359, big: true, onInput: (f) => setAngle(f.num() ?? 0, true) });
    const bars = h('div', { class: 'zp-dish-signal', 'aria-hidden': 'true' }, m.steps.map(() => h('i')), h('span', { class: 'zp-cap' }, 'SIGNAL'));
    const figure = svg(420, 300, { 'aria-label': 'angle diagram for this step' });
    host.append(h('div', { class: 'zp-dish' }, h('div', { class: 'zp-dish-fig zp-card' }, h('div', { class: 'zp-cap' }, 'Survey diagram (drawn to scale)'), figure),
      h('div', { class: 'zp-dish-ctl' }, h('div', { class: 'zp-dish-dialwrap' }, dial), h('div', { class: 'zp-dish-row' }, fAngle.el, bars))));

    function setAngle(v, fromField) {
      if (locked) return;
      angle = ((Math.round(v) % 360) + 360) % 360;
      needle.setAttribute('transform', `rotate(${angle} 150 150)`);
      sweep.setAttribute('d', angle > 0 ? arcPath(150, 150, 96, 0, angle === 360 ? 359.9 : angle) : '');
      dial.setAttribute('aria-valuenow', String(angle));
      if (!fromField) fAngle.set(String(angle), true);
      dial.dataset.state = ''; api.status('idle', '');
    }
    const fromPointer = (e) => { const b = dial.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2); if (Math.hypot(dx, dy) < 10) return; setAngle((Math.atan2(dx, -dy) * 180) / Math.PI); };
    dial.addEventListener('pointerdown', (e) => {
      if (locked || e.button) return;
      e.preventDefault(); dial.focus({ preventScroll: true }); fromPointer(e);
      const move = (ev) => fromPointer(ev);
      const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); api.sfx('dial'); };
      addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    });
    dial.__zp = { key(e) {
      if (locked) return false;
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (d) { setAngle(angle + d * (e.shiftKey ? 10 : 1)); return true; }
      if (/^\d$/.test(e.key) || e.key === 'Backspace') { fAngle.focus(); return fAngle.key(e); }
      return false;
    } };

    return {
      enter(i) {
        step = i; locked = false; fAngle.unlock(); fAngle.select();
        fill(figure, m.probs[i].draw());
        dial.dataset.state = '';
        [...bars.children].forEach((b, k) => { if (b.tagName === 'I') b.dataset.on = k < i ? '1' : ''; });
      },
      primary: () => fAngle,
      check(i) {
        const want = m.probs[i].answer, p = m.probs[i];
        if (fAngle.empty) return { ok: false, empty: true, msg: 'Set the dial first.' };
        if (angle === want) {
          locked = true; fAngle.lock(); dial.dataset.state = 'ok';
          [...bars.children].forEach((b, k) => { if (b.tagName === 'I') b.dataset.on = k <= i ? '1' : ''; });
          return { ok: true, msg: `${want}° locked. Signal is climbing.` };
        }
        dial.dataset.state = 'bad'; fAngle.bad();
        const off = Math.abs(angle - want);
        if (off <= 3) return { ok: false, close: true, msg: `Very close: only ${off}° out. Check the sum and nudge the dial.` };
        if (p.kind === 'straight' && angle === 90 - (180 - want)) return { ok: false, msg: 'A straight line is 180°, not 90°.' };
        if (p.kind === 'triangle' && angle === 360 - (180 - want)) return { ok: false, msg: 'A triangle\'s angles add up to 180°, not 360°.' };
        return { ok: false, msg: `No carrier at ${angle}°. ${angle > want ? 'Too far round' : 'Not far enough round'}: check the working.` };
      },
      solve(i) {
        if (i === 0) { const b = dial.getBoundingClientRect(), r = b.width * 0.3, a = rad(m.probs[0].answer); return [{ drag: dial, to: { x: b.left + b.width / 2 + r * Math.sin(a), y: b.top + b.height / 2 - r * Math.cos(a) } }]; }
        return [{ type: fAngle.el, text: String(m.probs[i].answer) }];
      },
    };
  },
};
