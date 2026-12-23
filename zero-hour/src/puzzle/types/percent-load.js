// Terminal: LOAD LIMITER. A transformer bay with a rating plate and a double scale (percent above, kilowatts
// below). Read a percentage as kilowatts, set the limiter's trip point by dragging it along the scale, then
// (from level 4) a third reading: what percent a load is, a load after a percentage change, or the original
// load before one.
// Spec params: { bay?: 'Bay 1' }. Skills: percent of a quantity, part of a whole, percent change.
import { h, s, svg, field, stepper } from '../parts.js';
import { fmt, checkNum, clamp, resultDigit } from '../mathlite.js';

// per level: [ratings, percentages for step 1, percentages for the limiter]
const TABLE = [
  [[100], [10, 20, 30, 40, 60, 70], [50]],
  [[20, 40, 60, 80, 200], [50, 10], [10, 50]],
  [[40, 80, 120, 200], [25, 50, 10], [10, 20, 50]],
  [[40, 60, 80, 120, 200], [20, 25, 75, 30], [10, 40, 75, 60]],
  [[60, 80, 120, 160, 240], [15, 35, 45, 65, 5], [30, 70, 85, 90]],
  [[80, 120, 180, 240, 360], [15, 35, 45, 55, 65], [85, 95, 5, 65]],
  [[90, 150, 250, 350, 450], [12, 24, 36, 48, 64], [70, 30, 90, 80]],
  [[64, 96, 160, 240, 480], [12.5, 37.5, 62.5, 87.5], [75, 35, 65, 85]],
  [[80, 120, 160, 240], [150, 125, 37.5, 62.5], [75, 45, 85]],
  [[72, 144, 216, 288], [112.5, 137.5, 87.5], [75, 62.5, 37.5]],
];
const pc = (p, R) => (p * R) / 100;

function third(L, r, R) {
  if (L <= 3) return null;
  if (L <= 5) {
    const p = r.pick(L === 4 ? [25, 50, 75, 10] : [20, 40, 60, 80, 30, 5]), x = pc(p, R);
    return { label: 'Read the load', unit: '%', answer: p, skill: 'pct.partwhole', kind: 'part',
      prompt: `The bay now draws ${fmt(x)} kW of its ${R} kW rating. What percent of the rating is that?`,
      hints: ['Percent means "out of 100". Compare the load with the full rating.', `10% of ${R} is ${fmt(R / 10)} kW. How many of those fit into ${fmt(x)}?`, `${fmt(x)} ÷ ${R} = ${fmt(x / R)}. As a percentage?`],
      explain: [`${fmt(x)} ÷ ${R} = ${fmt(x / R)}`, `${fmt(x / R)} × 100 = ${p}%`], wrong: (v) => (Math.abs(v - x) < 1e-9 ? 'That is the load in kilowatts. The question asks for the percent of the rating.' : Math.abs(v - (100 - p)) < 1e-9 ? 'That is the part that is free. The question asks for the part in use.' : null) };
  }
  if (L <= 7) {
    const up = r.bool(), p = r.pick([10, 20, 25, 30, 50]), base = r.pick([40, 60, 80, 120, 200]), ans = base * (1 + (up ? p : -p) / 100);
    return { label: up ? 'Plan for the surge' : 'Plan the cut', unit: 'kW', answer: ans, skill: 'pct.change', kind: 'change',
      prompt: `The load is ${base} kW and is about to ${up ? 'rise' : 'drop'} by ${p}%. What will the new load be?`,
      hints: [`Find ${p}% of ${base} first.`, `${p}% of ${base} = ${fmt(pc(p, base))}. Now ${up ? 'add it on' : 'take it off'}.`, `${base} ${up ? '+' : '−'} ${fmt(pc(p, base))} = ?`],
      explain: [`${p}% of ${base} = ${fmt(pc(p, base))} kW`, `${base} ${up ? '+' : '−'} ${fmt(pc(p, base))} = ${fmt(ans)} kW`], wrong: (v) => (Math.abs(v - pc(p, base)) < 1e-9 ? `${fmt(v)} kW is the size of the change. The question asks for the new load.` : Math.abs(v - base * (1 - (up ? p : -p) / 100)) < 1e-9 ? `The load ${up ? 'rises' : 'drops'}. You went the other way.` : null) };
  }
  if (L === 8) {
    const a = r.pick([40, 50, 80, 120, 160]), p = r.pick([15, 25, 35, 45, 60]), b = a * (1 + p / 100);
    return { label: 'Measure the surge', unit: '%', answer: p, skill: 'pct.change', kind: 'pchange',
      prompt: `The load jumped from ${a} kW to ${fmt(b)} kW. By what percent did it rise?`,
      hints: ['Percent change compares the change with the starting value.', `The change is ${fmt(b)} − ${a} = ${fmt(b - a)} kW.`, `${fmt(b - a)} ÷ ${a} = ${fmt((b - a) / a)}. As a percentage?`],
      explain: [`Change: ${fmt(b)} − ${a} = ${fmt(b - a)} kW`, `${fmt(b - a)} ÷ ${a} = ${fmt((b - a) / a)} = ${p}%`], wrong: (v) => (Math.abs(v - (b - a)) < 1e-9 ? 'That is the change in kilowatts. Compare it with the starting load.' : Math.abs(v - ((b - a) / b) * 100) < 0.6 ? 'Compare the change with the starting load, not the final one.' : null) };
  }
  const up = L === 10 || r.bool(), p = r.pick(up ? [20, 25, 50, 60] : [20, 25, 40, 50]), orig = r.pick([40, 60, 80, 120, 160, 200]), now = orig * (1 + (up ? p : -p) / 100);
  return { label: 'Find the old load', unit: 'kW', answer: orig, skill: 'pct.change', kind: 'reverse',
    prompt: `After a ${p}% ${up ? 'rise' : 'cut'}, the load is ${fmt(now)} kW. What was the load before the change?`,
    hints: [`The old load was 100%. After the ${up ? 'rise' : 'cut'} you are looking at ${100 + (up ? p : -p)}% of it.`, `${100 + (up ? p : -p)}% of the old load = ${fmt(now)}. Find 1% or 10% first.`, `${fmt(now)} ÷ ${fmt(1 + (up ? p : -p) / 100)} = ?`],
    explain: [`${fmt(now)} kW is ${100 + (up ? p : -p)}% of the old load`, `${fmt(now)} ÷ ${fmt(1 + (up ? p : -p) / 100)} = ${orig} kW`],
    wrong: (v) => (Math.abs(v - now * (1 + (up ? -p : p) / 100)) < 1e-9 ? `Taking ${p}% of ${fmt(now)} uses the wrong whole. The ${p}% was a share of the old load.` : null) };
}

export default {
  type: 'percent-load',
  title: 'Transformer Load Limiter',
  system: 'LOAD LIMITER',
  skills: ['pct.ofquantity', 'pct.partwhole', 'pct.change', /^pct/],

  generate({ rng: r, level: L, spec }) {
    const [Rs, ps, qs] = TABLE[L - 1];
    const bay = spec.bay || `Bay ${r.int(1, 6)}`;
    const R = r.pick(Rs), p = r.pick(ps);
    const q = r.pick(qs.filter((x) => x !== p)) ?? qs[0];
    const x = pc(p, R), lim = pc(q, R);
    const over = p > 100;
    const easy = (pp) => (pp > 100 ? `More than 100% means more than the full rating: all ${R} kW, plus another ${fmt(pp - 100)}%.` : pp === 50 ? 'Fifty percent is one half.' : pp === 25 ? 'Twenty-five percent is one quarter.' : pp === 75 ? 'Seventy-five percent is three quarters.' : pp === 10 ? 'Ten percent is one tenth.'
      : pp % 10 === 0 ? `Find 10% first, then take ${pp / 10} of them.` : pp % 5 === 0 ? 'Find 10% first, then halve it for 5%. Build the rest from those.' : pp % 12.5 === 0 ? '12.5% is one eighth. Build the rest from eighths.' : 'Find 1% first by dividing by 100.');
    /** Worked lines for pp% of R; the last line is always "expression = value". */
    const build = (pp) => (pp > 100 ? [...build(pp - 100).map((t) => `${fmt(pp - 100)}%: ${t}`), `${R} + ${fmt(pc(pp - 100, R))} = ${fmt(pc(pp, R))}`]
      : pp === 50 ? [`${R} ÷ 2 = ${fmt(R / 2)}`] : pp === 25 ? [`${R} ÷ 4 = ${fmt(R / 4)}`] : pp === 10 ? [`${R} ÷ 10 = ${fmt(R / 10)}`] : pp === 75 ? [`${R} ÷ 4 = ${fmt(R / 4)}`, `3 × ${fmt(R / 4)} = ${fmt(pc(75, R))}`]
      : pp % 10 === 0 ? [`${R} ÷ 10 = ${fmt(R / 10)}`, `${pp / 10} × ${fmt(R / 10)} = ${fmt(pc(pp, R))}`] : pp % 12.5 === 0 ? [`${R} ÷ 8 = ${fmt(R / 8)}`, `${pp / 12.5} × ${fmt(R / 8)} = ${fmt(pc(pp, R))}`]
      : pp % 5 === 0 ? [`${R} ÷ 10 = ${fmt(R / 10)}, and half of that is ${fmt(R / 20)}`, pp < 10 ? `5% of ${R} = ${fmt(R / 20)}` : `${Math.floor(pp / 10)} × ${fmt(R / 10)} + ${fmt(R / 20)} = ${fmt(pc(pp, R))}`] : [`${R} ÷ 100 = ${fmt(R / 100)}`, `${pp} × ${fmt(R / 100)} = ${fmt(pc(pp, R))}`]);
    const ask = (pp) => { const last = build(pp).pop(); return last.slice(0, last.lastIndexOf(' = ')) + ' = ?'; };
    const mid = (pp) => (pp === 10 || pp === 50 || pp === 25 || pp === 12.5 ? `The top scale is percent and the bottom scale is kilowatts: 100% lines up with ${R} kW.` : pp % 12.5 === 0 && pp % 5 !== 0 ? `One eighth of ${R} is ${fmt(R / 8)} kW.` : `10% of ${R} is ${fmt(R / 10)} kW.`);
    const steps = [
      { label: 'Read the gauge', go: 'CONFIRM', answer: fmt(x), answerType: Number.isInteger(x) ? 'int' : 'decimal', unit: 'kW', skill: 'pct.ofquantity',
        prompt: `${bay} is rated ${R} kW and the gauge shows ${fmt(p)}% of rating${over ? ' (overloaded)' : ''}. How many kilowatts is it carrying?`,
        hints: L <= 1 ? ['Percent means "out of 100", and this bay is rated exactly 100 kW.', `So ${p}% of it is ${p} out of the 100.`] : [easy(p), mid(p), `${fmt(p)}% of ${R}: ${ask(p)}`],
        explain: L <= 1 ? [`${p}% of 100 kW = ${p} kW`] : build(p).map((t, i, arr) => (i === arr.length - 1 ? t + ' kW' : t)) },
      { label: 'Set the limiter', go: 'ARM LIMITER', answer: fmt(lim), answerType: Number.isInteger(lim) ? 'int' : 'decimal', unit: 'kW', skill: 'pct.ofquantity',
        prompt: `The limiter must trip at ${fmt(q)}% of the ${R} kW rating. Drag the limiter along the scale, or type its trip point in kilowatts.`,
        hints: [easy(q), `The top scale is percent and the bottom scale is kilowatts: 100% lines up with ${R} kW.`, `${fmt(q)}% of ${R}: ${ask(q)}`],
        explain: build(q).map((t, i, arr) => (i === arr.length - 1 ? t + ' kW' : t)) },
    ];
    const t = third(L, r, R);
    if (t) steps.push({ label: t.label, go: 'CONFIRM', answer: fmt(t.answer), answerType: Number.isInteger(t.answer) ? 'int' : 'decimal', unit: t.unit, skill: t.skill, prompt: t.prompt, hints: t.hints, explain: t.explain });
    return {
      briefing: `${bay} keeps tripping because its limiter lost its settings. The rating plate is in kilowatts and the orders come in percent. You translate.`,
      steps, bay, R, p, q, x, lim, third: t, kstep: [R / 20, R / 40, R / 100, R / 200].find((k) => Math.abs(lim / k - Math.round(lim / k)) < 1e-9) || R / 200, max: over ? 1.5 : 1,
      online: [`${bay.toUpperCase()} RATING  ${R} KW`, `LIMITER ARMED AT ${fmt(lim)} KW (${fmt(q)}%)`, 'BAY ENERGIZED'], done: 'Limiter armed. The bay holds.',
      result: resultDigit(lim),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const X0 = 50, X1 = 610, Y = 96, BH = 46, span = m.max;                // scale geometry in the 660 x 230 viewBox
    const xOf = (kw) => X0 + ((X1 - X0) * kw) / (m.R * span);
    const fRead = field({ id: 'read', label: 'LOAD NOW', unit: 'kW', kind: 'dec', max: 6, width: 5 });
    const fLim = stepper({ id: 'limit', label: 'LIMITER TRIP POINT', aria: 'limiter trip point in kilowatts', unit: 'kW', kind: 'dec', max: 6, width: 4.6, step: m.kstep, lo: 0, hi: m.R * span, onInput: () => place() });
    const f3 = m.third ? field({ id: 'third', label: m.third.label.toUpperCase(), unit: m.third.unit, kind: 'dec', max: 6, width: 5 }) : null;
    const ticks = [];
    for (let p = 0; p <= 100 * span + 0.01; p += 10) {
      const x = xOf((p * m.R) / 100), major = p % 50 === 0;
      ticks.push(s('path', { class: 'ln ' + (major ? 'tx' : ''), d: `M${x} ${Y - (major ? 12 : 7)} V${Y}` }), s('path', { class: 'ln ' + (major ? 'tx' : ''), d: `M${x} ${Y + BH} V${Y + BH + (major ? 12 : 7)}` }));
      ticks.push(s('text', { class: 'mid ' + (major ? '' : 'dim'), x, y: Y - 18 }, p + '%'));
    }
    const kwLabel = (kw, cls = '') => s('text', { class: 'mid ' + cls, x: xOf(kw), y: Y + BH + 28 }, `${fmt(kw)} kW`);
    const load = s('rect', { class: 'zp-pl-load', x: X0, y: Y + 3, width: Math.max(0, xOf(m.x) - X0), height: BH - 6 });
    const loadTag = s('text', { class: 'mid zp-pl-loadtag', x: xOf(m.x), y: Y + BH / 2 + 5 }, `${fmt(m.p)}%`);
    const loadKw = s('text', { class: 'mid gr', x: xOf(m.x), y: Y + BH + 46 }, '');
    const lim = s('g', { class: 'zp-pl-lim', tabindex: '0', role: 'slider', 'aria-label': 'limiter trip point', 'aria-valuemin': '0', 'aria-valuemax': String(m.R * span) },
      s('path', { class: 'zp-pl-limline', d: `M0 ${Y - 30} V${Y + BH + 14}` }), s('path', { class: 'zp-pl-limhead', d: `M-19 ${Y - 54} H19 V${Y - 37} L0 ${Y - 24} L-19 ${Y - 37} Z` }), s('text', { class: 'mid zp-pl-limtag', x: 0, y: Y - 41 }, 'TRIP'));
    const limNote = s('text', { class: 'mid', x: 0, y: Y + BH + 46 }, '');
    const scale = svg(660, 190, { 'aria-label': `Load scale for ${m.bay}: percent of rating above, kilowatts below` },
      s('text', { class: 'dim', x: X0, y: 16 }, 'PERCENT OF RATING'), s('text', { class: 'dim', x: X0, y: Y + BH + 64 }, 'KILOWATTS'),
      s('rect', { class: 'zp-pl-bar', x: X0, y: Y, width: X1 - X0, height: BH, rx: 3 }),
      span > 1 ? s('rect', { class: 'zp-pl-red', x: xOf(m.R), y: Y, width: X1 - xOf(m.R), height: BH }) : null,
      load, ticks, kwLabel(0, 'dim'), kwLabel(m.R, ''), loadTag, loadKw, limNote, lim);
    const plate = h('div', { class: 'zp-card zp-pl-plate' }, h('div', { class: 'zp-cap' }, 'Rating plate'), h('b', null, `${m.R} kW`), h('span', null, `${m.bay.toUpperCase()} · 100% = ${m.R} kW`));
    host.append(h('div', { class: 'zp-pl' }, h('div', { class: 'zp-pl-top' }, plate, h('div', { class: 'zp-pl-scale' }, scale)),
      h('div', { class: 'zp-pl-ctl' }, fRead.el, fLim.el, f3 ? f3.el : null)));

    function place() {
      const v = clamp(fLim.num() ?? 0, 0, m.R * span);
      lim.setAttribute('transform', `translate(${xOf(v)} 0)`); lim.setAttribute('aria-valuenow', String(v));
      limNote.textContent = ''; lim.dataset.state = '';
    }
    const fromPointer = (e) => {
      const b = scale.getBoundingClientRect(), vbx = ((e.clientX - b.left) / b.width) * 660;
      const kw = clamp(((vbx - X0) / (X1 - X0)) * m.R * span, 0, m.R * span);
      fLim.set(fmt(Math.round(kw / m.kstep) * m.kstep));
    };
    lim.addEventListener('pointerdown', (e) => {
      if (step !== 1 || fLim.locked || e.button) return;
      e.preventDefault(); lim.focus({ preventScroll: true }); fromPointer(e);
      const move = (ev) => fromPointer(ev);
      const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); api.sfx('dial'); };
      addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    });
    lim.__zp = { key(e) {
      if (step !== 1 || fLim.locked) return false;
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (d) { fLim.bump(d, e.shiftKey ? 5 : 1); return true; }
      if (/^[\d.]$/.test(e.key) || e.key === 'Backspace') { fLim.focus(); return fLim.key(e); }
      return false;
    } };
    fLim.set('0', true); place();

    return {
      enter(i) {
        step = i; fRead.enable(i === 0); fLim.enable(i === 1); f3?.enable(i === 2);
        lim.style.display = i >= 1 ? '' : 'none'; lim.tabIndex = i === 1 ? 0 : -1;
        if (i === 1) fLim.set('', true);
      },
      primary: () => (step === 0 ? fRead : step === 1 ? fLim : f3),
      check(i) {
        if (i === 0) {
          if (fRead.empty) return { ok: false, empty: true, msg: 'Type the load in kilowatts first.' };
          const v = fRead.num(), ok = checkNum(fRead.value, m.x).ok;
          if (ok) { fRead.lock(); loadKw.textContent = `${fmt(m.x)} kW`; return { ok, msg: `${fmt(m.p)}% of ${m.R} kW is ${fmt(m.x)} kW.` }; }
          fRead.bad();
          if (Math.abs(v - m.p) < 1e-9 && m.R !== 100) return { ok, msg: `${fmt(m.p)} is the percentage. The rating is ${m.R} kW, not 100 kW.` };
          return { ok, msg: `${fRead.value} kW would be ${fmt((v / m.R) * 100, 1)}% of the rating. The gauge shows ${fmt(m.p)}%.` };
        }
        if (i === 1) {
          if (fLim.empty) return { ok: false, empty: true, msg: 'Set the trip point first.' };
          const v = fLim.num(), ok = Math.abs(v - m.lim) < 1e-9;
          const pct = fmt((v / m.R) * 100, 1);
          limNote.setAttribute('x', xOf(clamp(v, 0, m.R * span))); limNote.textContent = `${fmt(v)} kW = ${pct}%`; limNote.setAttribute('class', 'mid ' + (ok ? 'gr' : 'rd')); lim.dataset.state = ok ? 'ok' : 'bad';
          if (ok) { fLim.lock(); return { ok, msg: `${fmt(m.lim)} kW is ${fmt(m.q)}% of ${m.R} kW. Limiter armed.` }; }
          fLim.bad();
          return { ok, msg: `${fmt(v)} kW is ${pct}% of the rating. The order says ${fmt(m.q)}%.` };
        }
        const t = m.third;
        if (f3.empty) return { ok: false, empty: true, msg: 'Type a value first.' };
        const v = f3.num(), ok = checkNum(f3.value, t.answer).ok;
        if (ok) { f3.lock(); return { ok, msg: `${fmt(t.answer)} ${t.unit}. Logged.` }; }
        f3.bad();
        return { ok, msg: t.wrong?.(v) || `Not ${f3.value}${t.unit === '%' ? '%' : ' ' + t.unit}. Check the working.` };
      },
      solve(i) {
        if (i === 0) return [{ type: fRead.el, text: fmt(m.x) }];
        if (i === 1) { const b = scale.getBoundingClientRect(); return [{ type: fLim.el, text: '0' }, { drag: lim, to: { x: b.left + (xOf(m.lim) / 660) * b.width, y: b.top + b.height * 0.4 } }]; }
        return [{ type: f3.el, text: fmt(m.third.answer) }];
      },
    };
  },
};
