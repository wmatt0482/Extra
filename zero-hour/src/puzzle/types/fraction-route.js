// Terminal: BUS ROUTING. Power on the bus is split across outgoing lines as fractions that must total one
// whole. Route the missing share, convert a share to kilowatts, and (from level 4) split a share between
// two or three legs. Equivalent fractions and decimals are accepted.
// Spec params: { lines?: ['Clinic', 'Pumps', 'Street lamps'] }. Skill: fractions (add, subtract, of an amount).
import { h, field, fill, math } from '../parts.js';
import { fmt, fracStr, gcd, lcm, parseNum, same, resultDigit } from '../mathlite.js';

const LINES = ['Clinic', 'Pump house', 'Street lamps', 'Relay mast', 'Cold store', 'Tram depot', 'Shelter', 'Harbor lights'];
// [given fractions as [n, d] ...] per level; the missing share is whatever is left
const SETS = [
  [[[1, 4], [2, 4]], [[1, 4], [1, 4]], [[2, 4], [1, 4]]],
  [[[1, 4], [2, 4]], [[1, 6], [2, 6]], [[3, 8], [2, 8]], [[1, 3], [1, 3]]],
  [[[3, 8], [1, 8]], [[2, 6], [3, 6]], [[1, 5], [2, 5]], [[5, 8], [2, 8]], [[3, 10], [4, 10]]],
  [[[3, 10], [5, 10]], [[5, 12], [4, 12]], [[3, 8], [3, 8]], [[1, 2], [1, 4]], [[2, 5], [2, 5]]],
  [[[1, 2], [1, 4]], [[1, 2], [1, 8]], [[1, 3], [1, 6]], [[1, 4], [3, 8]], [[1, 2], [3, 10]], [[2, 3], [1, 6]]],
  [[[1, 2], [1, 3]], [[1, 3], [1, 4]], [[1, 4], [1, 6]], [[2, 5], [1, 2]], [[1, 2], [1, 5]], [[3, 4], [1, 6]]],
  [[[1, 3], [1, 4]], [[3, 8], [1, 3]], [[2, 5], [1, 4]], [[1, 6], [3, 8]], [[2, 3], [1, 5]], [[3, 10], [1, 4]]],
  [[[1, 2], [1, 5], [1, 10]], [[1, 4], [1, 3], [1, 6]], [[3, 8], [1, 4], [1, 8]], [[2, 5], [1, 4], [1, 10]]],
  [[[1, 4], [1, 3], [1, 8]], [[2, 5], [1, 6], [1, 10]], [[3, 8], [1, 6], [1, 4]], [[1, 5], [1, 4], [3, 10]]],
  [[[1, 4], [2, 9], [1, 6]], [[3, 8], [1, 5], [1, 4]], [[5, 12], [1, 8], [1, 3]], [[3, 10], [1, 6], [2, 5]]],
];
const COLORS = ['c0', 'c1', 'c2', 'c3'];

export default {
  type: 'fraction-route',
  title: 'Bus Power Routing',
  system: 'BUS ROUTING',
  skills: ['frac.addsub.unlike', 'frac.addsub.like', 'frac.ofquantity', /^frac/],

  generate({ rng: r, level: L, spec }) {
    const given = r.pick(SETS[L - 1]).map(([n, d]) => ({ n, d }));
    const names = (spec.lines && spec.lines.length >= given.length + 1 ? spec.lines : r.shuffle(LINES)).slice(0, given.length + 1);
    const D = given.reduce((p, g) => lcm(p, g.d), 1);
    const used = given.reduce((p, g) => p + (g.n * D) / g.d, 0);
    const miss = { n: D - used, d: D };
    const mg = gcd(miss.n, miss.d); const mS = { n: miss.n / mg, d: miss.d / mg };
    // at higher levels one given share is written as a decimal or a percent
    const show = given.map((g) => fracStr(g.n, g.d));
    const raw = given.map((g) => `${g.n}/${g.d}`);
    if (L >= 8) { const i = given.findIndex((g) => [2, 4, 5, 10].includes(g.d)); if (i >= 0) { const v = given[i].n / given[i].d; show[i] = L >= 9 ? `${fmt(v * 100)}%` : fmt(v); raw[i] = show[i]; } }
    const display = L <= 4 ? raw : show;
    const lines = [...given.map((g, i) => ({ name: names[i], n: g.n, d: g.d, text: display[i], given: true })), { name: names[given.length], n: mS.n, d: mS.d, text: fracStr(mS.n, mS.d), given: false }];
    const sameDen = given.every((g) => g.d === given[0].d);
    const sumText = display.join(' + ');
    const steps = [{
      label: 'Route the rest', skill: sameDen ? 'frac.addsub.like' : 'frac.addsub.unlike', go: 'ROUTE', answer: fracStr(mS.n, mS.d), answerType: 'fraction',
      prompt: `The shares must add up to exactly one whole bus. ${given.map((g, i) => `${names[i]} takes ${display[i]}`).join(', ')}. What fraction goes to ${names[given.length]}?`,
      hints: sameDen
        ? [`One whole is ${D}/${D}.`, `Add the shares you know: ${sumText} = ${used}/${D}.`, `${D}/${D} − ${used}/${D} = ?`]
        : [`Rewrite every share with the same denominator first. ${D} works.`, `${given.map((g, i) => `${display[i]} = ${(g.n * D) / g.d}/${D}`).join(', ')}.`, `Together that is ${used}/${D}. What is left out of ${D}/${D}?`],
      explain: [sameDen ? `${sumText} = ${used}/${D}` : `${given.map((g) => `${(g.n * D) / g.d}/${D}`).join(' + ')} = ${used}/${D}`, `${D}/${D} − ${used}/${D} = ${miss.n}/${D}${mg > 1 ? ` = ${fracStr(mS.n, mS.d)}` : ''}`],
    }];
    // step 2: a share in kilowatts
    const ask = r.int(0, given.length - 1), g = given[ask];
    const unit = L <= 3 ? r.int(2, 6) : L <= 6 ? r.pick([5, 10, 12, 20]) : r.pick([12, 15, 20, 24, 30]);
    const P = D * unit, kw = (P * g.n) / g.d;
    steps.push({
      label: 'Read the line', skill: 'frac.ofquantity', go: 'CONFIRM', answer: fmt(kw), answerType: 'int',
      prompt: `The whole bus carries ${P} kW. How many kilowatts flow down the ${names[ask]} line (${display[ask]} of the bus)?`,
      hints: [`Find one part first: split ${P} into ${g.d} equal parts.`, g.n > 1 ? `${P} ÷ ${g.d} = ${fmt(P / g.d)}.` : `${P} ÷ ${g.d} = ?`, g.n > 1 ? `Then take ${g.n} of those parts.` : 'That one part is the whole answer.'],
      explain: [`${P} ÷ ${g.d} = ${fmt(P / g.d)} kW for each 1/${g.d}`, g.n > 1 ? `${g.n} × ${fmt(P / g.d)} = ${fmt(kw)} kW` : `So 1/${g.d} of ${P} kW is ${fmt(kw)} kW`],
    });
    // step 3: split the routed share into legs
    let legs = 0, leg = null;
    if (L >= 4) {
      legs = L >= 6 ? r.pick([2, 3]) : 2;
      leg = { n: mS.n, d: mS.d * legs }; const lg = gcd(leg.n, leg.d); leg = { n: leg.n / lg, d: leg.d / lg };
      steps.push({
        label: 'Split the feed', skill: 'frac.divide', go: 'ROUTE', answer: fracStr(leg.n, leg.d), answerType: 'fraction',
        prompt: `The ${names[given.length]} feed (${fracStr(mS.n, mS.d)} of the bus) splits evenly into ${legs} legs. What fraction of the whole bus does each leg carry?`,
        hints: [`Sharing a fraction between ${legs} makes each piece smaller.`, `Dividing by ${legs} is the same as multiplying the denominator by ${legs}.`, `${fracStr(mS.n, mS.d)} ÷ ${legs} = ${mS.n}/${mS.d * legs}. Can it be simplified?`],
        explain: [`${fracStr(mS.n, mS.d)} ÷ ${legs} = ${mS.n}/${mS.d} × 1/${legs} = ${mS.n}/${mS.d * legs}`, ...(lg > 1 ? [`${mS.n}/${mS.d * legs} = ${fracStr(leg.n, leg.d)}`] : [])],
      });
    }
    return {
      briefing: 'The routing table lost one of its entries. Every line takes a fraction of the bus, and the fractions have to add up to exactly one whole. No more, no less.',
      steps, lines, D, P, ask, kw, miss: mS, legs, leg,
      online: lines.map((l) => `${l.name.toUpperCase()}  ${fracStr(l.n, l.d)}  ·  ${fmt((P * l.n) / l.d)} KW`).slice(0, 4), done: 'Routing table complete. The bus is fully allocated.',
      result: resultDigit(kw),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const iMiss = m.lines.length - 1;
    const fShare = field({ id: 'share', aria: `${m.lines[iMiss].name} share of the bus`, kind: 'any', max: 6, width: 4.4, placeholder: '?', onInput: () => paint() });
    const fKw = field({ id: 'kw', aria: `${m.lines[m.ask].name} kilowatts`, unit: 'kW', kind: 'dec', max: 6, width: 4.6 });
    const fLeg = field({ id: 'leg', label: `EACH OF ${m.legs} LEGS`, kind: 'any', max: 6, width: 4.4, big: true });
    const bar = h('div', { class: 'zp-fb-bar' });
    const ticks = h('div', { class: 'zp-fb-ticks' }, Array.from({ length: m.D + 1 }, (_, i) => h('i', { style: { left: (i / m.D) * 100 + '%' } })));
    const barNote = h('span', { class: 'zp-fb-note' });
    const kwCells = [];
    const rows = m.lines.map((l, i) => {
      const kwCell = h('span', { class: 'zp-fb-kw' }, i === m.ask ? '' : ''); kwCells.push(kwCell);
      return h('div', { class: 'zp-fb-line ' + COLORS[i], data: { given: l.given ? '1' : '' } },
        h('span', { class: 'zp-fb-wire', 'aria-hidden': 'true' }), h('span', { class: 'zp-fb-name' }, l.name),
        h('span', { class: 'zp-fb-share' }, l.given ? math(l.text) : fShare.el), kwCell);
    });
    const legBox = h('div', { class: 'zp-fb-legs', hidden: true }, fLeg.el);
    host.append(h('div', { class: 'zp-fb' },
      h('div', { class: 'zp-fb-top' }, h('div', { class: 'zp-fb-caprow' }, h('span', { class: 'zp-cap' }, `Bus 1: one whole, marked in ${m.D === 1 ? 'one part' : m.D + ' equal parts'}`), barNote), h('div', { class: 'zp-fb-barwrap' }, bar, ticks)),
      h('div', { class: 'zp-fb-body' }, h('div', { class: 'zp-fb-lines' }, h('div', { class: 'zp-fb-head' }, h('span'), h('span', null, 'LINE'), h('span', null, 'SHARE OF BUS'), h('span', null, `LOAD AT ${m.P} KW`)), rows), legBox)));

    function paint() {
      const p = step > 0 ? { value: m.miss.n / m.miss.d } : fShare.parsed();
      const segs = []; let total = 0;
      m.lines.forEach((l, i) => {
        const v = l.given ? l.n / l.d : p && p.value > 0 ? p.value : 0;
        if (v <= 0) return;
        const room = Math.max(0, 1.12 - total);
        segs.push(h('i', { class: COLORS[i] + (total + v > 1 + 1e-9 ? ' over' : ''), style: { width: Math.min(v, room) * 100 + '%' } }, h('span', null, l.name)));
        total += v;
      });
      fill(bar, segs);
      const gap = 1 - total;
      barNote.dataset.kind = Math.abs(gap) < 1e-9 ? 'ok' : gap < 0 ? 'bad' : 'idle';
      barNote.textContent = Math.abs(gap) < 1e-9 ? 'BUS FULLY ROUTED' : gap < 0 ? 'OVER ONE WHOLE' : 'PART OF THE BUS IS UNROUTED';
    }
    paint();

    return {
      enter(i) {
        step = i;
        fShare.enable(i === 0); fKw.enable(i === 1); fLeg.enable(i === 2);
        if (i === 1) { fill(kwCells[m.ask], fKw.el); }
        if (i >= 1) m.lines.forEach((l, k) => { if (k !== m.ask || i > 1) fill(kwCells[k], i > 1 || false ? `${fmt((m.P * l.n) / l.d)} kW` : ''); });
        if (i === 2) { legBox.hidden = false; }
        paint();
      },
      primary: () => (step === 0 ? fShare : step === 1 ? fKw : fLeg),
      check(i) {
        if (i === 1) {
          if (fKw.empty) return { ok: false, empty: true, msg: 'Type the kilowatts first.' };
          const ok = same(fKw.parsed(), m.kw), l = m.lines[m.ask];
          if (ok) { fKw.lock(); return { ok, msg: `${l.text} of ${m.P} kW is ${fmt(m.kw)} kW.` }; }
          fKw.bad();
          if (same(fKw.parsed(), m.P / l.d) && l.n > 1) return { ok, msg: `${fKw.value} kW is only 1/${l.d} of the bus. This line takes ${l.n} of those parts.` };
          return { ok, msg: `Not ${fKw.value} kW. Split ${m.P} into ${l.d} equal parts first.` };
        }
        const f = i === 0 ? fShare : fLeg, want = i === 0 ? m.miss : m.leg;
        if (f.empty) return { ok: false, empty: true, msg: 'Type a fraction, for example 1/4.' };
        const p = f.parsed();
        if (!p) return { ok: false, empty: true, msg: 'That is not a number yet. Type a fraction such as 3/8.' };
        if (same(p, { value: want.n / want.d, n: want.n, d: want.d })) {
          const canon = fracStr(want.n, want.d), typed = f.value.replace(/\s+/g, '');
          f.lock(canon);
          return { ok: true, msg: typed === canon ? (i === 0 ? 'The shares add up to one whole.' : `Each leg carries ${canon} of the bus.`) : `${typed} is the same as ${canon}. Routed.` };
        }
        f.bad();
        if (i === 0) { const tot = m.lines.reduce((s, l) => s + (l.given ? l.n / l.d : 0), 0) + p.value; return { ok: false, msg: tot > 1 ? `That routes more than one whole bus. The breaker would trip.` : `That leaves part of the bus unrouted. The shares must reach exactly one whole.` }; }
        if (same(p, { value: (m.miss.n * m.legs) / m.miss.d })) return { ok: false, msg: `That is ${m.legs} times the feed. Splitting makes each leg smaller.` };
        return { ok: false, msg: `Not ${f.value}. ${m.legs} legs of that size would not add back up to ${fracStr(m.miss.n, m.miss.d)}.` };
      },
      solve(i) { return [{ type: (i === 0 ? fShare : i === 1 ? fKw : fLeg).el, text: m.steps[i].answer }]; },
    };
  },
};
