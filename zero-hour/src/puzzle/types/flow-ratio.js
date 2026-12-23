// Terminal: MIX CONTROL. Two inlet valves feed a mixing header. Set the flows so the mix matches a ratio:
// first with one valve fixed, then both valves from a total (or from a percentage at higher levels), then a
// follow-up reading (fill time, or the ratio in simplest form).
// Spec params: { fluids?: ['coolant', 'water'] }. Skill: ratios and proportions.
import { h, s, svg, field, stepper, fill } from '../parts.js';
import { fmt, checkNum, gcd, resultDigit } from '../mathlite.js';

const RATIOS = [
  [[1, 2], [1, 3], [2, 1]],
  [[1, 2], [1, 3], [1, 4], [2, 1], [3, 1]],
  [[1, 2], [1, 3], [1, 4], [1, 5], [3, 1], [4, 1]],
  [[2, 3], [3, 2], [3, 4], [2, 5], [1, 4]],
  [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 2]],
  [[3, 5], [4, 7], [5, 8], [2, 7], [5, 3], [7, 4]],
  [[3, 5], [4, 7], [5, 8], [2, 7], [5, 3], [7, 4], [5, 6]],
  [[4, 5], [3, 8], [5, 8], [6, 5], [2, 7]],
  [[4, 5], [3, 8], [5, 8], [7, 6], [5, 12]],
  [[4, 9], [7, 8], [5, 12], [9, 4], [8, 5]],
];
const simp = (a, b) => { const g = gcd(Math.round(a * 1000), Math.round(b * 1000)) || 1; return [Math.round(a * 1000) / g, Math.round(b * 1000) / g]; };

export default {
  type: 'flow-ratio',
  title: 'Coolant Mix Valves',
  system: 'MIX CONTROL',
  skills: ['ratio.equiv', 'ratio.scaling', 'ratio.unitrate', /^ratio/],

  generate({ rng: r, level: L, spec }) {
    const [fa, fb] = spec.fluids || ['coolant', 'water'];
    const A = fa.toUpperCase(), B = fb.toUpperCase();
    const set = RATIOS[L - 1];
    // step 1: one valve fixed
    const [a, b] = r.pick(set);
    const k = L <= 2 ? r.int(2, 5) : L <= 5 ? r.int(2, 9) : L <= 7 ? r.int(4, 12) : r.pick([1.5, 2.5, 3.5, 4.5]);
    const A1 = a * k, B1 = b * k;
    const part = a === 1 ? `1 part ${fa} to ${b} parts ${fb}` : b === 1 ? `${a} parts ${fa} to 1 part ${fb}` : `${a} parts ${fa} to ${b} parts ${fb}`;
    const steps = [{
      label: 'Match the ratio', skill: 'ratio.equiv', go: 'OPEN VALVES', answer: fmt(B1), answerType: Number.isInteger(B1) ? 'int' : 'decimal',
      prompt: `The mix must be ${a} : ${b} (${part}). Valve A is fixed at ${fmt(A1)} L/min. Set valve B.`,
      hints: [`${a} : ${b} means for every ${a} of ${fa} there ${b === 1 ? 'is' : 'are'} ${b} of ${fb}.`, a === 1 ? `Valve A shows ${fmt(A1)}, and that is exactly 1 part.` : `Valve A shows ${fmt(A1)}, and that is ${a} parts. One part is ${fmt(A1)} ÷ ${a}.`, b === 1 ? 'Valve B needs just 1 part.' : `Valve B needs ${b} parts: ${b} × one part.`],
      explain: [`One part = ${fmt(A1)} ÷ ${a} = ${fmt(k)} L/min`, `Valve B = ${b} parts = ${b} × ${fmt(k)} = ${fmt(B1)} L/min`],
    }];
    // step 2: both valves from a total, or from a percentage
    let a2, b2, T, A2, B2, pct = null;
    if (L >= 8) {
      pct = r.pick([20, 25, 30, 40, 60, 75]);
      T = r.pick(pct % 25 === 0 ? [40, 60, 80, 120] : [30, 50, 60, 80, 120]);
      A2 = (T * pct) / 100; B2 = T - A2; [a2, b2] = simp(A2, B2);
      steps.push({
        label: 'Set the mix', skill: 'pct.ofquantity', go: 'OPEN VALVES', answer: `${fmt(A2)}:${fmt(B2)}`, answerType: 'text',
        prompt: `New order: ${fa} must be ${pct}% of the mix, and the header needs ${T} L/min in total. Set both valves.`,
        hints: [`Valve A carries ${pct}% of ${T}. Valve B carries the rest.`, `10% of ${T} is ${fmt(T / 10)}.`, `Valve A = ${fmt(A2)}. Then B = ${T} − ${fmt(A2)}.`],
        explain: [`A = ${pct}% of ${T} = ${fmt(A2)} L/min`, `B = ${T} − ${fmt(A2)} = ${fmt(B2)} L/min`],
      });
    } else {
      const set2 = L <= 3 ? [[1, 1], [1, 2], [2, 1], [1, 3]] : set;
      do { [a2, b2] = r.pick(set2); } while (set2.length > 1 && a2 === a && b2 === b);
      const k2 = L <= 2 ? r.int(2, 6) : L <= 5 ? r.int(3, 10) : r.int(5, 15);
      T = (a2 + b2) * k2; A2 = a2 * k2; B2 = b2 * k2;
      steps.push({
        label: 'Split the total', skill: 'ratio.scaling', go: 'OPEN VALVES', answer: `${A2}:${B2}`, answerType: 'text',
        prompt: `New order: the header needs ${T} L/min in total, mixed ${a2} : ${b2}. Set both valves.`,
        hints: [`${a2} : ${b2} makes ${a2 + b2} equal parts altogether.`, `One part = ${T} ÷ ${a2 + b2}.`, `Valve A gets ${a2} ${a2 === 1 ? 'part' : 'parts'}, valve B gets ${b2}.`],
        explain: [`${a2} + ${b2} = ${a2 + b2} parts, so one part = ${T} ÷ ${a2 + b2} = ${k2}`, `A = ${a2} × ${k2} = ${A2} L/min`, `B = ${b2} × ${k2} = ${B2} L/min`],
      });
    }
    // step 3
    let third = null;
    if (L >= 6) {
      const [p, q] = r.pick(RATIOS[Math.min(9, L)]).slice();
      const g = r.int(4, 12), A3 = p * g, B3 = q * g;
      third = { kind: 'simplify', A3, B3, p, q };
      steps.push({
        label: 'Report the ratio', skill: 'ratio.equiv', go: 'SEND REPORT', answer: `${p}:${q}`, answerType: 'text',
        prompt: `Line 2 sensors read ${A3} L/min of ${fa} and ${B3} L/min of ${fb}. Report that ratio in its simplest form.`,
        hints: ['Divide both numbers by the same thing until nothing else divides both.', `Both ${A3} and ${B3} divide by ${g > 6 && g % 2 === 0 ? 2 : g}.`, `Their biggest common factor is ${g}.`],
        explain: [`${A3} ÷ ${g} = ${p} and ${B3} ÷ ${g} = ${q}`, `${A3} : ${B3} = ${p} : ${q}`],
      });
    } else if (L >= 4) {
      const mins = r.int(3, 12), V = T * mins;
      third = { kind: 'time', V, mins };
      steps.push({
        label: 'Time the fill', skill: 'ratio.unitrate', go: 'SET TIMER', answer: String(mins), answerType: 'int',
        prompt: `The header tank holds ${V} L. At ${T} L/min, how many minutes until it is full?`,
        hints: ['Minutes = litres ÷ litres per minute.', `${V} ÷ ${T} = ?`],
        explain: [`${V} L ÷ ${T} L/min = ${mins} min`],
      });
    }
    return {
      briefing: `The cooling loop wants its ${fa} and ${fb} mixed in an exact ratio. Set the valves, then open them. Nothing flows until you do.`,
      steps, fa, fb, A, B, a, b, A1, B1, a2, b2, T, A2, B2, pct, third, half: L >= 8,
      online: [`MIX  ${fmt(a2)} : ${fmt(b2)} AT ${T} L/MIN`, 'HEADER PRESSURE NOMINAL', 'LOOP CIRCULATING'], done: 'Mix confirmed. The loop is circulating.',
      result: resultDigit(B2),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const st = m.half ? 0.5 : 1;
    const vA = stepper({ id: 'A', label: `VALVE A · ${m.A}`, aria: 'valve A flow', unit: 'L/min', kind: 'dec', max: 5, width: 4.4, step: st, lo: 0, hi: 999, onInput: () => paint(false) });
    const vB = stepper({ id: 'B', label: `VALVE B · ${m.B}`, aria: 'valve B flow', unit: 'L/min', kind: 'dec', max: 5, width: 4.4, step: st, lo: 0, hi: 999, onInput: () => paint(false) });
    const fTime = field({ id: 'time', label: 'FILL TIMER', unit: 'min', kind: 'int', max: 4, width: 4 });
    const rP = field({ id: 'rp', label: 'RATIO', aria: 'ratio first number', kind: 'int', max: 3, width: 2.6 });
    const rQ = field({ id: 'rq', label: ' ', aria: 'ratio second number', kind: 'int', max: 3, width: 2.6 });
    const pipeA = s('path', { class: 'zp-flow a', d: 'M20 60 H330 Q380 60 400 100 L430 130' });
    const pipeB = s('path', { class: 'zp-flow b', d: 'M20 220 H330 Q380 220 400 180 L430 150' });
    const out = s('path', { class: 'zp-flow o', d: 'M520 140 H700' });
    const barA = h('i', { class: 'a' }), barB = h('i', { class: 'b' });
    const mixRead = h('b', null, 'VALVES SHUT');
    const tankFill = s('rect', { class: 'zp-fr-tankfill', x: 704, y: 222, width: 132, height: 0 });
    const valve = (x, y, cls) => s('g', { class: 'zp-valve ' + cls }, s('path', { class: 'box', d: `M${x - 22} ${y - 16} L${x + 22} ${y + 16} V${y - 16} L${x - 22} ${y + 16} Z` }), s('path', { class: 'ln', d: `M${x} ${y} V${y - 30} M${x - 16} ${y - 30} H${x + 16}` }));
    const dia = svg(880, 280, { 'aria-label': 'Two inlet pipes with valves joining at a mixing header that feeds a tank' },
      s('path', { class: 'zp-pipe', d: 'M20 60 H330 Q380 60 400 100 L430 130' }), s('path', { class: 'zp-pipe', d: 'M20 220 H330 Q380 220 400 180 L430 150' }), s('path', { class: 'zp-pipe', d: 'M520 140 H700' }),
      pipeA, pipeB, out,
      valve(200, 60, 'a'), valve(200, 220, 'b'),
      s('rect', { class: 'box', x: 426, y: 96, width: 98, height: 88, rx: 8 }), s('text', { class: 'mid dim', x: 475, y: 136 }, 'MIXING'), s('text', { class: 'mid dim', x: 475, y: 154 }, 'HEADER'),
      s('rect', { class: 'box', x: 700, y: 50, width: 140, height: 176, rx: 6 }), tankFill, s('text', { class: 'mid dim', x: 770, y: 250 }, 'HEADER TANK'),
      s('text', { class: 'cy', x: 22, y: 40 }, `A  ${m.A}`), s('text', { class: 'am', x: 22, y: 200 }, `B  ${m.B}`),
      s('text', { class: 'mid dim', x: 610, y: 124 }, 'TO LOOP'));
    const ratioBar = h('div', { class: 'zp-fr-bar' }, barA, barB);
    const extra = h('div', { class: 'zp-fr-extra' });
    host.append(h('div', { class: 'zp-fr' }, h('div', { class: 'zp-fr-dia' }, dia),
      h('div', { class: 'zp-fr-ctl' }, vA.el, vB.el,
        h('div', { class: 'zp-fr-mix' }, h('span', { class: 'zp-cap' }, 'Mix now (A : B)'), ratioBar, mixRead), extra)));

    function paint(open) {
      const a = vA.num() || 0, b = vB.num() || 0, t = a + b;
      barA.style.flex = String(a || 0.0001); barB.style.flex = String(b || 0.0001);
      ratioBar.dataset.empty = t ? '' : '1';
      const dur = (v) => (v > 0 ? Math.max(0.25, 14 / v).toFixed(2) + 's' : '0s');
      pipeA.style.animationDuration = dur(a); pipeB.style.animationDuration = dur(b); out.style.animationDuration = dur(t);
      const live = open ? '1' : '';
      pipeA.dataset.on = a > 0 ? live : ''; pipeB.dataset.on = b > 0 ? live : ''; out.dataset.on = t > 0 ? live : '';
      if (!open) mixRead.textContent = t ? `${fmt(a)} : ${fmt(b)}  ·  VALVES SHUT` : 'VALVES SHUT';
    }
    function valves(i) {
      const a = vA.num(), b = vB.num();
      if (b == null || a == null) return { ok: false, empty: true, msg: `Set ${a == null ? 'valve A' : 'valve B'} first.` };
      const wantA = i === 0 ? m.A1 : m.A2, wantB = i === 0 ? m.B1 : m.B2;
      const ok = Math.abs(a - wantA) < 1e-9 && Math.abs(b - wantB) < 1e-9;
      paint(true);
      const [p, q] = a > 0 && b > 0 ? simp(a, b) : [a, b];
      mixRead.textContent = `${fmt(a)} : ${fmt(b)}  ·  ${fmt(a + b)} L/MIN`;
      if (ok) { vA.lock(); vB.lock(); tankFill.setAttribute('y', 222 - 168 * ((i + 1) / 2)); tankFill.setAttribute('height', 168 * ((i + 1) / 2)); return { ok, msg: `${fmt(a)} : ${fmt(b)} is ${fmt(p)} : ${fmt(q)}. Mix is on ratio.` }; }
      (Math.abs(b - wantB) > 1e-9 ? vB : vA).bad();
      const ra = i === 0 ? m.a : m.a2, rb = i === 0 ? m.b : m.b2;
      if (i === 1 && Math.abs(a + b - m.T) > 1e-9) return { ok, msg: `The valves add up to ${fmt(a + b)} L/min. The header needs ${m.T}.` };
      if (i === 1 && m.pct != null) return { ok, msg: `${m.fa} is ${fmt((a / (a + b)) * 100, 1)}% of that mix. It has to be ${m.pct}%.` };
      return { ok, msg: `${fmt(a)} : ${fmt(b)} simplifies to ${fmt(p)} : ${fmt(q)}. The mix needs ${ra} : ${rb}.` };
    }

    return {
      enter(i) {
        step = i;
        if (i === 0) { vA.unlock().set(fmt(m.A1), true).lock(); vA.el.classList.remove('ok'); vA.el.classList.add('fixed'); vB.unlock().set('', true); }
        if (i === 1) { vA.el.classList.remove('fixed'); vA.unlock().set('', true); vB.unlock().set('', true); }
        if (i === 2) {
          vA.lock(); vB.lock();
          if (m.third.kind === 'time') fill(extra, fTime.el);
          else fill(extra, h('div', { class: 'zp-fr-ratio' }, rP.el, h('span', { class: 'zp-fr-colon' }, ':'), rQ.el));
        }
        paint(false);
      },
      primary: () => (step === 0 ? vB : step === 1 ? vA : m.third.kind === 'time' ? fTime : rP),
      check(i) {
        if (i < 2) return valves(i);
        if (m.third.kind === 'time') {
          if (fTime.empty) return { ok: false, empty: true, msg: 'Set the timer first.' };
          const ok = checkNum(fTime.value, m.third.mins).ok;
          if (ok) { fTime.lock(); return { ok, msg: `${m.third.V} ÷ ${m.T} = ${m.third.mins} minutes.` }; }
          fTime.bad();
          return { ok, msg: `In ${fTime.value} minutes the pumps move ${fmt(fTime.num() * m.T)} L. The tank holds ${m.third.V} L.` };
        }
        if (rP.empty || rQ.empty) return { ok: false, empty: true, msg: 'Fill in both sides of the ratio.' };
        const p = rP.num(), q = rQ.num();
        if (p === m.third.p && q === m.third.q) { rP.lock(); rQ.lock(); return { ok: true, msg: `${m.third.A3} : ${m.third.B3} = ${p} : ${q}.` }; }
        if (p * m.third.B3 === q * m.third.A3) return { ok: false, close: true, msg: `${p} : ${q} is the right ratio, but it still simplifies. Divide both sides again.` };
        rP.bad(); rQ.bad();
        return { ok: false, msg: `${p} : ${q} is not the same ratio as ${m.third.A3} : ${m.third.B3}. Divide both readings by the same number.` };
      },
      solve(i) {
        if (i === 0) return [{ type: vB.el, text: fmt(m.B1) }];
        if (i === 1) return [{ type: vA.el, text: fmt(m.A2) }, { type: vB.el, text: fmt(m.B2) }];
        if (m.third.kind === 'time') return [{ type: fTime.el, text: String(m.third.mins) }];
        return [{ type: rP.el, text: String(m.third.p) }, { type: rQ.el, text: String(m.third.q) }];
      },
    };
  },
};
