// Terminal: SENSOR CALIBRATION. First work out a reference value (order of operations). Then the sensor's
// reading follows a formula with an unknown trim x: set x on the knob and press TEST, and the meter needle
// shows the reading against the target. From level 4 a second, two-step formula follows.
// Spec params: none. Skills: order of operations, one-step and two-step equations.
import { h, s, svg, field, stepper, fill, math, polar, arcPath } from '../parts.js';
import { fmt, checkNum, resultDigit } from '../mathlite.js';

const neg = (n) => (n < 0 ? `(−${-n})` : String(n));
const num = (v) => fmt(v).replace('-', '−');
const sgn = (n) => (n < 0 ? `− ${-n}` : `+ ${n}`);

/** Reference expression per level: { text, value, hints, explain }. */
function expression(L, r) {
  if (L <= 1) { const a = r.int(5, 12), b = r.int(2, 8), c = r.int(1, Math.min(9, a + b - 1)); return { text: `${a} + ${b} − ${c}`, value: a + b - c, hints: ['Work from left to right.', `${a} + ${b} = ${a + b}. Now take away ${c}.`], explain: [`${a} + ${b} = ${a + b}`, `${a + b} − ${c} = ${a + b - c}`] }; }
  if (L === 2) { const a = r.int(12, 30), b = r.int(3, 9), c = r.int(5, 15); return { text: `${a} − ${b} + ${c}`, value: a - b + c, hints: ['Work from left to right: subtract first, then add.', `${a} − ${b} = ${a - b}. Now add ${c}.`], explain: [`${a} − ${b} = ${a - b}`, `${a - b} + ${c} = ${a - b + c}`] }; }
  if (L === 3) { const a = r.int(2, 5), b = r.int(2, 9), c = r.int(2, 9); return { text: `${a} × ${b} + ${c}`, value: a * b + c, hints: ['Do the multiplying first.', `${a} × ${b} = ${a * b}. Now add ${c}.`], explain: [`${a} × ${b} = ${a * b}`, `${a * b} + ${c} = ${a * b + c}`] }; }
  if (L === 4) { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9); return { text: `${a} + ${b} × ${c}`, value: a + b * c, hints: ['Multiply before you add, even though the adding comes first on the page.', `${b} × ${c} = ${b * c}. Now add ${a}.`], explain: [`${b} × ${c} = ${b * c}`, `${a} + ${b * c} = ${a + b * c}`], trap: (a + b) * c }; }
  if (L === 5) { const a = r.int(2, 8), b = r.int(2, 8), c = r.int(2, 6), d = r.int(1, 9); return { text: `(${a} + ${b}) × ${c} − ${d}`, value: (a + b) * c - d, hints: ['Brackets first.', `(${a} + ${b}) = ${a + b}. Then multiply by ${c}, then subtract ${d}.`], explain: [`${a} + ${b} = ${a + b}`, `${a + b} × ${c} = ${(a + b) * c}`, `${(a + b) * c} − ${d} = ${(a + b) * c - d}`] }; }
  if (L === 6) { const d = r.int(2, 4), k = r.int(2, 6), b = r.int(1, d * k - 1), c = d * k - b, a = r.int(2, 9), e = r.int(2, 9); return { text: `${a} × (${b} + ${c}) ÷ ${d} + ${e}`, value: (a * (b + c)) / d + e, hints: ['Brackets first, then multiply and divide from left to right, then add.', `(${b} + ${c}) = ${b + c}. Then ${a} × ${b + c} = ${a * (b + c)}.`, `${a * (b + c)} ÷ ${d} = ${(a * (b + c)) / d}. Now add ${e}.`], explain: [`${b} + ${c} = ${b + c}`, `${a} × ${b + c} = ${a * (b + c)}`, `${a * (b + c)} ÷ ${d} = ${(a * (b + c)) / d}`, `${(a * (b + c)) / d} + ${e} = ${(a * (b + c)) / d + e}`] }; }
  if (L === 7) { const a = r.int(2, 9), b = r.int(2, 6), c = r.int(2, 6); return { text: `−${a} + ${b} × (−${c})`, value: -a - b * c, hints: ['Multiply first. A positive times a negative is negative.', `${b} × (−${c}) = −${b * c}. Now −${a} + (−${b * c}).`], explain: [`${b} × (−${c}) = −${b * c}`, `−${a} + (−${b * c}) = −${a + b * c}`] }; }
  if (L === 8) { const a = r.int(2, 4), b = r.int(6, 9), c = r.int(2, b - 2), d = r.int(2, 4); return { text: `2^${a} + (${b} − ${c})^2 × ${d}`, value: 2 ** a + (b - c) ** 2 * d, hints: ['Brackets, then powers, then multiply, then add.', `(${b} − ${c}) = ${b - c}, and ${b - c}^2 = ${(b - c) ** 2}. Also 2^${a} = ${2 ** a}.`, `${2 ** a} + ${(b - c) ** 2} × ${d}: multiply before adding.`], explain: [`${b} − ${c} = ${b - c}, and ${b - c}^2 = ${(b - c) ** 2}`, `2^${a} = ${2 ** a}`, `${(b - c) ** 2} × ${d} = ${(b - c) ** 2 * d}`, `${2 ** a} + ${(b - c) ** 2 * d} = ${2 ** a + (b - c) ** 2 * d}`] }; }
  if (L === 9) { const a = r.int(3, 6), d = r.pick([2, 4, 5]), k = r.int(2, 6), b = d * k + ((d - ((a * a) % d)) % d) , c = r.int(6, 15); const top = a * a + b; return { text: `(${a}^2 + ${b}) ÷ ${d} − ${c}`, value: top / d - c, hints: ['Brackets first, and inside them the power comes first.', `${a}^2 = ${a * a}, so the bracket is ${top}.`, `${top} ÷ ${d} = ${top / d}. Now subtract ${c}.`], explain: [`${a}^2 + ${b} = ${a * a} + ${b} = ${top}`, `${top} ÷ ${d} = ${top / d}`, `${top / d} − ${c} = ${top / d - c}`] }; }
  const a = r.int(2, 9), b = r.int(2, 4), c = r.int(2, 5), d = r.int(2, 5);
  return { text: `${a} − ${b} × (${c} − ${c + d})^2`, value: a - b * d * d, hints: ['Brackets, then the power, then multiply, then subtract.', `(${c} − ${c + d}) = −${d}, and (−${d})^2 = ${d * d}.`, `${b} × ${d * d} = ${b * d * d}. Now ${a} − ${b * d * d}.`],
    explain: [`${c} − ${c + d} = −${d}, and (−${d})^2 = ${d * d}`, `${b} × ${d * d} = ${b * d * d}`, `${a} − ${b * d * d} = −${b * d * d - a}`] };
}

/** One-step formula: { text, f(x), x, target, lo, hi, hints, explain }. */
function oneStep(L, r) {
  if (L <= 1) { const x = r.int(2, 9), a = r.int(2, 9); return { text: `x + ${a}`, f: (v) => v + a, x, lo: 0, hi: 20, hints: [`What number plus ${a} makes ${x + a}?`, `Count up from ${a} to ${x + a}, or take ${a} away from ${x + a}.`], explain: [`x + ${a} = ${x + a}`, `x = ${x + a} − ${a} = ${x}`] }; }
  if (L === 2) { const x = r.int(8, 30), a = r.int(3, 9); return { text: `x − ${a}`, f: (v) => v - a, x, lo: 0, hi: 50, hints: [`Some number, take away ${a}, leaves ${x - a}.`, `Undo the subtraction: add ${a} back on to ${x - a}.`], explain: [`x − ${a} = ${x - a}`, `x = ${x - a} + ${a} = ${x}`] }; }
  if (L === 3) { const a = r.int(2, 5), x = r.int(2, 10); return { text: `${a} × x`, f: (v) => a * v, x, lo: 0, hi: 20, hints: [`${a} times what number makes ${a * x}?`, `Skip count by ${a} until you reach ${a * x}.`], explain: [`${a} × x = ${a * x}`, `x = ${a * x} ÷ ${a} = ${x}`] }; }
  if (L === 4) { const a = r.int(3, 9), x = r.int(3, 12); return { text: `${a} × x`, f: (v) => a * v, x, lo: 0, hi: 20, hints: ['Undo the multiplying by dividing.', `${a * x} ÷ ${a} = ?`], explain: [`${a} × x = ${a * x}`, `x = ${a * x} ÷ ${a} = ${x}`] }; }
  if (L === 5) { const a = r.int(2, 9), q = r.int(3, 12), x = a * q; return { text: `x ÷ ${a}`, f: (v) => v / a, x, lo: 0, hi: 120, hints: ['Undo the dividing by multiplying.', `${q} × ${a} = ?`], explain: [`x ÷ ${a} = ${q}`, `x = ${q} × ${a} = ${x}`] }; }
  if (L === 6) { const a = r.int(11, 40), x = r.int(15, 60); return r.bool() ? { text: `x − ${a}`, f: (v) => v - a, x, lo: 0, hi: 120, hints: ['Undo the subtraction on both sides.', `${x - a} + ${a} = ?`], explain: [`x − ${a} = ${x - a}`, `x = ${x - a} + ${a} = ${x}`] } : { text: `${a} + x`, f: (v) => a + v, x, lo: 0, hi: 120, hints: ['Undo the addition on both sides.', `${a + x} − ${a} = ?`], explain: [`${a} + x = ${a + x}`, `x = ${a + x} − ${a} = ${x}`] }; }
  if (L === 7) { const a = r.int(4, 15), x = -r.int(2, 12); return { text: `x + ${a}`, f: (v) => v + a, x, lo: -30, hi: 30, hints: ['Take the same amount from both sides. The answer can be below zero.', `${x + a} − ${a} = ?`], explain: [`x + ${a} = ${x + a}`, `x = ${x + a} − ${a} = ${num(x)}`] }; }
  if (L === 8) { const a = r.int(2, 9), x = r.int(2, 12) * (r.bool() ? 1 : -1); return { text: `−${a} × x`, f: (v) => -a * v, x, lo: -30, hi: 30, hints: ['Divide both sides by the number in front of x, sign included.', `${neg(-a * x)} ÷ (−${a}) = ?`], explain: [`−${a}x = ${num(-a * x)}`, `x = ${neg(-a * x)} ÷ (−${a}) = ${num(x)}`] }; }
  const a = r.int(2, 6), q = r.int(2, 9) * (L >= 10 ? -1 : 1), b = r.int(2, 12), x = a * q; return { text: `x ÷ ${a} + ${b}`, f: (v) => v / a + b, x, lo: -60, hi: 60, hints: [`Undo the + ${b} first, then undo the ÷ ${a}.`, `x ÷ ${a} = ${num(q + b)} − ${b}. Then multiply by ${a}.`], explain: [`x ÷ ${a} = ${num(q + b)} − ${b} = ${num(q)}`, `x = ${neg(q)} × ${a} = ${num(x)}`] };
}

/** Two-step formula for level 4 and up. */
function twoStep(L, r) {
  if (L <= 5) { const a = r.int(2, L === 4 ? 5 : 9), x = r.int(2, 10), b = r.int(1, 12); return { text: `${a} × x + ${b}`, f: (v) => a * v + b, x, lo: 0, hi: 20, hints: [`Undo the + ${b} first: take ${b} from both sides.`, `${a} × x = ${a * x}. Now divide by ${a}.`], explain: [`${a}x + ${b} = ${a * x + b}`, `${a}x = ${a * x + b} − ${b} = ${a * x}`, `x = ${a * x} ÷ ${a} = ${x}`] }; }
  if (L === 6) { const a = r.int(3, 9), x = r.int(3, 12), b = r.int(2, 15); return { text: `${a} × x − ${b}`, f: (v) => a * v - b, x, lo: 0, hi: 20, hints: [`Undo the − ${b} first: add ${b} to both sides.`, `${a} × x = ${a * x}. Now divide by ${a}.`], explain: [`${a}x − ${b} = ${a * x - b}`, `${a}x = ${a * x - b} + ${b} = ${a * x}`, `x = ${a * x} ÷ ${a} = ${x}`] }; }
  if (L === 7) { const a = r.int(2, 6), b = r.int(1, 9), x = r.int(-6, 9) || 4; return { text: `${a} × (x + ${b})`, f: (v) => a * (v + b), x, lo: -20, hi: 20, hints: [`Divide both sides by ${a} first.`, `x + ${b} = ${num(x + b)}. Now subtract ${b}.`], explain: [`${a}(x + ${b}) = ${num(a * (x + b))}`, `x + ${b} = ${neg(a * (x + b))} ÷ ${a} = ${num(x + b)}`, `x = ${num(x + b)} − ${b} = ${num(x)}`] }; }
  // levels 8+: x on both sides, written as "left side minus right side" so the meter target is a constant
  const c = r.int(2, 4), a = c + r.int(2, 4), x = r.int(-8, 9) || 3, b = r.int(1, 12), d = (a - c) * x + b;
  return { text: `${a} × x + ${b} − ${c} × x`, eq: `${a}x + ${b} = ${c}x ${sgn(d)}`, f: (v) => a * v + b - c * v, x, lo: -20, hi: 20, target: d, hints: [`Collect the x terms: ${a}x − ${c}x = ${a - c}x.`, `${a - c}x + ${b} = ${num(d)}. Now undo the + ${b}.`, `${a - c}x = ${num(d - b)}. One more step.`], explain: [`${a}x − ${c}x + ${b} = ${num(d)}`, `${a - c}x = ${num(d)} − ${b} = ${num(d - b)}`, `x = ${neg(d - b)} ÷ ${a - c} = ${num(x)}`] };
}

export default {
  type: 'calibrate',
  title: 'Sensor Calibration',
  system: 'CALIBRATION',
  skills: ['alg.onestep', 'ops.order', 'alg.twostep', /^alg/],

  generate({ rng: r, level: L }) {
    const ex = expression(L, r), one = oneStep(L, r), two = L >= 4 ? twoStep(L, r) : null;
    const eqs = [one, two].filter(Boolean).map((q) => ({ ...q, target: q.target ?? q.f(q.x) }));
    const steps = [{ label: 'Reference value', go: 'CONFIRM', answer: fmt(ex.value), answerType: Number.isInteger(ex.value) ? 'int' : 'decimal', skill: 'ops.order',
      prompt: `The reference signal is ${ex.text}. Work out its value.`, hints: ex.hints, explain: ex.explain }];
    eqs.forEach((q, i) => steps.push({ label: i === 0 ? 'Trim sensor A' : 'Trim sensor B', go: 'TEST', answer: String(q.x), answerType: 'int', skill: i === 0 ? 'alg.onestep' : 'alg.twostep',
      prompt: `Sensor ${'AB'[i]} reads ${q.text}. It must read exactly ${num(q.target)}. Set the trim x, then test.`, hints: q.hints, explain: q.explain }));
    return {
      briefing: 'The access sensors drifted while the grid was down. Each one follows a formula. Find the trim value x that brings the reading onto its target.',
      steps, ex, eqs,
      online: [`REFERENCE  ${num(ex.value)}`, ...eqs.map((q, i) => `SENSOR ${'AB'[i]}  X = ${num(q.x)}`), 'SENSORS IN TOLERANCE'], done: 'Sensors calibrated and back in tolerance.',
      result: resultDigit(eqs[eqs.length - 1].x),
    };
  },

  mount(host, m, api) {
    let step = 0, eq = null;
    const fRef = field({ id: 'ref', label: 'REFERENCE VALUE', kind: 'dec', neg: true, max: 6, width: 5, big: true });
    const knobs = m.eqs.map((q, i) => stepper({ id: 'x' + i, label: 'TRIM  x', aria: `trim x for sensor ${'AB'[i]}`, kind: 'int', neg: true, max: 4, width: 3.4, step: 1, lo: q.lo, hi: q.hi, start: Math.max(q.lo, 0), big: true, onInput: () => armed() }));
    const formula = h('div', { class: 'zp-cal-formula' });
    const tested = h('div', { class: 'zp-cal-tested' });
    // meter: a 240 degree arc from -120 to +120 degrees
    const A0 = -120, A1 = 120, needle = s('g', { class: 'zp-cal-needle' }, s('path', { class: 'ln cy thick', d: 'M160 170 V88' }));
    const mark = s('g', { class: 'zp-cal-target' }, s('path', { d: 'M160 34 L152 20 H168 Z' }));
    const scaleG = s('g');
    const read = s('text', { class: 'mid zp-cal-read', x: 160, y: 215 }, '');
    const meter = svg(320, 240, { 'aria-label': 'reading meter' }, s('path', { class: 'ln thick', d: arcPath(160, 170, 126, A0, A1) }), scaleG, mark, needle, s('circle', { class: 'zp-cal-hub', cx: 160, cy: 170, r: 9 }), read,
      s('text', { class: 'mid dim', x: 160, y: 236 }, 'READING'));
    let lo = 0, hi = 1;
    const angle = (v) => A0 + ((A1 - A0) * (Math.max(lo, Math.min(hi, v)) - lo)) / (hi - lo);
    function scaleFor(q) {
      const vals = [q.f(q.lo), q.f(q.hi)], span = Math.max(8, Math.min(Math.abs(vals[1] - vals[0]) / 2, Math.max(10, Math.abs(q.target) * 0.8)));
      const stepSize = [1, 2, 5, 10, 20, 25, 50, 100].find((t) => (2 * span) / t <= 8) || 200;
      lo = Math.floor((q.target - span) / stepSize) * stepSize; hi = Math.ceil((q.target + span) / stepSize) * stepSize;
      const kids = [];
      for (let v = lo; v <= hi + 1e-9; v += stepSize) { const a = angle(v), [x0, y0] = polar(160, 170, 126, a), [x1, y1] = polar(160, 170, 112, a), [tx, ty] = polar(160, 170, 96, a); kids.push(s('path', { class: 'ln tx', d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}` }), s('text', { class: 'mid dim', x: tx, y: ty + 4 }, num(v))); }
      fill(scaleG, kids);
      mark.setAttribute('transform', `rotate(${angle(q.target)} 160 170)`);
      needle.setAttribute('transform', `rotate(${A0} 160 170)`); needle.dataset.state = 'idle';
      read.textContent = '– –';
    }
    function blankScale() {
      const kids = [];
      for (let k = 0; k <= 8; k++) { const a = A0 + ((A1 - A0) * k) / 8, [x0, y0] = polar(160, 170, 126, a), [x1, y1] = polar(160, 170, 114, a); kids.push(s('path', { class: 'ln', d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}` })); }
      fill(scaleG, kids);
    }
    function armed() { if (!eq) return; needle.dataset.state = 'idle'; read.textContent = '– –'; read.setAttribute('class', 'mid zp-cal-read'); api.status('idle', ''); }
    const left = h('div', { class: 'zp-cal-left' }, h('div', { class: 'zp-card zp-cal-plate' }, h('div', { class: 'zp-cap' }, 'Signal'), formula), h('div', { class: 'zp-cal-inputs' }, fRef.el, knobs.map((k) => k.el)), tested);
    host.append(h('div', { class: 'zp-cal' }, left, h('div', { class: 'zp-cal-meter' }, meter)));

    return {
      enter(i) {
        step = i; eq = i === 0 ? null : m.eqs[i - 1];
        fRef.enable(i === 0);
        knobs.forEach((k, n) => { k.el.hidden = n !== i - 1; k.enable(n === i - 1); });
        if (i === 0) {
          fill(formula, h('span', { class: 'zp-cal-lhs' }, 'REFERENCE ='), h('span', { class: 'zp-cal-expr' }, math(m.ex.text)));
          lo = 0; hi = 1; blankScale(); mark.style.display = 'none'; needle.style.display = ''; needle.setAttribute('transform', `rotate(${A0} 160 170)`); needle.dataset.state = 'idle'; read.textContent = 'STANDBY';
          fill(tested);
        } else {
          fill(formula, h('span', { class: 'zp-cal-lhs' }, `SENSOR ${'AB'[i - 1]} READING =`), h('span', { class: 'zp-cal-expr' }, math(eq.text)), h('span', { class: 'zp-cal-tgt' }, 'TARGET ', h('b', null, num(eq.target))), eq.eq ? h('span', { class: 'zp-cal-eqn' }, 'same as  ', math(eq.eq)) : null);
          mark.style.display = ''; needle.style.display = ''; scaleFor(eq); fill(tested, h('span', { class: 'zp-cap' }, 'Test log'));
        }
      },
      primary: () => (step === 0 ? fRef : knobs[step - 1]),
      check(i) {
        if (i === 0) {
          if (fRef.empty) return { ok: false, empty: true, msg: 'Type the reference value first.' };
          const ok = checkNum(fRef.value, m.ex.value).ok;
          if (ok) { fRef.lock(); return { ok, msg: `${m.ex.text} = ${num(m.ex.value)}.` }; }
          fRef.bad();
          if (m.ex.trap != null && fRef.num() === m.ex.trap) return { ok, msg: 'You worked left to right. Multiplying comes before adding.' };
          return { ok, msg: `Not ${fRef.value}. Check the order: brackets, powers, × and ÷, then + and −.` };
        }
        const k = knobs[i - 1], q = m.eqs[i - 1];
        if (k.empty) return { ok: false, empty: true, msg: 'Set a trim value for x first.' };
        const x = k.num(), val = q.f(x), ok = x === q.x;
        needle.setAttribute('transform', `rotate(${angle(val)} 160 170)`); needle.dataset.state = ok ? 'ok' : 'bad';
        read.textContent = num(val) + (val < lo || val > hi ? '  OFF SCALE' : ''); read.setAttribute('class', 'mid zp-cal-read ' + (ok ? 'gr' : 'rd'));
        tested.append(h('span', { class: 'zp-cal-try ' + (ok ? 'ok' : '') }, `x = ${num(x)}  →  ${num(val)}`));
        while (tested.children.length > 5) tested.children[1].remove();
        if (ok) { k.lock(); return { ok, msg: `x = ${num(x)} reads ${num(val)}. On target.` }; }
        k.bad();
        const diff = val - q.target;
        return { ok, msg: `With x = ${num(x)} the sensor reads ${num(val)}: ${fmt(Math.abs(diff))} too ${diff > 0 ? 'high' : 'low'}. Work backwards from ${num(q.target)}.` };
      },
      solve(i) { return i === 0 ? [{ type: fRef.el, text: fmt(m.ex.value) }] : [{ type: knobs[i - 1].el, text: String(m.eqs[i - 1].x) }]; },
    };
  },
};
