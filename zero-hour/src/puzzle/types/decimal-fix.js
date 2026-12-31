// Terminal: DEMAND TABLE. A table of loads where every line is a small calculation and exactly one line has
// its decimal point in the wrong place. Find the line (estimate each one), type the corrected value, re-total
// the column, and from level 6 work out how far off the faulty table was.
// Spec params: { final?: true } turns it into the story's last console: the Helix demand table that WARDEN obeyed.
// Skills: multiplying decimals, place value, adding decimals. Levels 1 to 3 use whole numbers and factors of ten.
import { h, field, fill } from '../parts.js';
import { fmt, checkNum, resultDigit } from '../mathlite.js';

const GEAR = ['Street lamps', 'Pump motors', 'Signal relays', 'Cold stores', 'Tram chargers', 'Dock cranes', 'Clinic feeds', 'Tunnel fans', 'Lift motors', 'Flood gates'];
const ZONES = ['Old Town', 'Meridian Relay', 'Pier 9', 'Kessler substation', 'Helix Control', 'Conduit 7'];
const r2 = (v) => Math.round(v * 1e6) / 1e6;
/** Number for display: up to six decimals, thousands grouped. */
const grp = (v) => { const [i, d] = fmt(v, 6).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : ''); };
const digits = (v) => fmt(v, 6).replace('.', '').replace(/^0+/, '');

/** One table line per level: { a, op, b, total }. */
function line(L, r) {
  if (L <= 1) { const a = r.int(2, 9); return { a, op: '×', b: 10, total: a * 10 }; }
  if (L === 2) { const a = r.int(2, 9), b = r.pick([10, 10, 100]); return { a, op: '×', b, total: a * b }; }
  if (L === 3) { const a = r.int(2, 9), b = r.pick([20, 30, 40, 50]); return { a, op: '×', b, total: a * b }; }
  if (L === 4) { const a = r.int(2, 9), b = r.pick([0.5, 0.2, 0.4, 1.5, 0.3]); return { a, op: '×', b, total: r2(a * b) }; }
  if (L === 5) { const a = r.int(3, 12), b = r.int(3, 25) / 10; return { a, op: '×', b, total: r2(a * b) }; }
  if (L === 6) { const a = r.pick([0.5, 1.5, 2.5, 0.4, 1.2, 0.8]), b = r.int(2, 9) / 10; return { a, op: '×', b, total: r2(a * b) }; }
  if (L === 7) { const a = r.pick([12, 16, 20, 24, 32, 40]), b = r.pick([0.35, 0.75, 1.25, 0.45, 0.15]); return { a, op: '×', b, total: r2(a * b) }; }
  if (L === 8) { const a = r.int(12, 48) / 10, b = r.pick([0.35, 0.25, 0.15, 0.45, 0.05]); return { a, op: '×', b, total: r2(a * b) }; }
  if (r.bool()) { const q = r.int(2, 9) * (r.bool() ? 1 : 10), b = r.pick([0.2, 0.3, 0.4, 0.6, 0.8, 0.9, 0.05]); return { a: r2(q * b), op: '÷', b, total: q }; }
  const a = r.int(12, 96) / 10, b = r.int(11, 95) / 100; return { a, op: '×', b, total: r2(a * b) };
}
/** A sentence that models checking a line by estimating. */
function estimate(row, unit) {
  const { a, op, b, total } = row;
  if (op === '÷') return `${fmt(a)} ÷ ${fmt(b)} asks how many lots of ${fmt(b)} fit into ${fmt(a)}. ${fmt(total)} of them do, so that line is right.`;
  if (b === 10 || b === 100) return `${a} lots of ${b} is ${grp(total)}. That line is right.`;
  if (Number.isInteger(a) && Number.isInteger(b)) return `${a} × ${b / 10} tens is ${(a * b) / 10} tens, which is ${grp(total)}. That line is right.`;
  if (b === 0.5) return `${fmt(a)} halves make ${fmt(total)}. That line is right.`;
  const ra = Math.max(1, Math.round(a)), rb = b >= 1 ? Math.round(b) : b >= 0.4 ? 'a half' : 'a third or less';
  return typeof rb === 'number' ? `${fmt(a)} × ${fmt(b)} is roughly ${ra} × ${rb} = ${ra * rb}. ${fmt(total)} ${unit} fits, so that line is right.`
    : `${fmt(a)} × ${fmt(b)} is about ${rb} of ${fmt(a)}, so less than ${fmt(a)}. ${fmt(total)} ${unit} fits, so that line is right.`;
}

export default {
  type: 'decimal-fix',
  title: 'Demand Table Audit',
  system: 'DEMAND TABLE',
  skills: ['dec.multiply', 'dec.place', 'dec.add', /^dec/],

  generate({ rng: r, level: L, spec }) {
    const final = !!spec.final;
    const n = L <= 5 ? 4 : 5, whole = L <= 3;
    const unit = final ? 'MW' : whole ? 'W' : 'kW';
    const names = final ? r.shuffle(ZONES).slice(0, n) : r.shuffle(GEAR).slice(0, n);
    let rows;
    for (let t = 0; t < 40; t++) { rows = names.map((name) => ({ name, ...line(L, r) })); if (new Set(rows.map((x) => `${x.a}${x.op}${x.b}`)).size === n && rows.every((x) => x.total > 0)) break; }
    const bad = r.int(0, n - 1);
    const factor = final ? 10 : L >= 8 && r.bool() ? r.pick([100, 0.01]) : r.pick([10, 0.1]);
    rows.forEach((row, i) => { row.shown = i === bad ? r2(row.total * factor) : row.total; });
    const B = rows[bad], right = r2(rows.reduce((s, x) => s + x.total, 0)), wrong = r2(rows.reduce((s, x) => s + x.shown, 0));
    const expr = `${fmt(B.a)} ${B.op} ${fmt(B.b)}`;
    const big = factor > 1;
    const steps = [
      { label: 'Find the faulty line', go: 'FLAG LINE', answer: B.name, answerType: 'text', skill: whole ? 'place.value' : 'dec.multiply',
        prompt: whole ? 'One line of the table is out by a factor of ten. Estimate each line, then flag the one that cannot be right.' : 'One line has its decimal point in the wrong place. Estimate each line, then flag the one that cannot be right.',
        hints: ['You do not need exact answers yet. Round the numbers and ask: is this result about the right size?', whole ? 'Multiplying by 10 puts one zero on the end. Multiplying by 100 puts two.' : 'Multiplying by a number smaller than 1 makes the result smaller. Multiplying by a number bigger than 1 makes it bigger.', `Look closely at the ${B.name} line: ${expr}.`],
        explain: [`${expr} = ${grp(B.total)}, but the table says ${grp(B.shown)}`, `That is ${factor > 1 ? fmt(factor) + ' times too big' : fmt(1 / factor) + ' times too small'}`] },
      { label: 'Correct the value', go: 'WRITE VALUE', answer: fmt(B.total, 6), answerType: Number.isInteger(B.total) ? 'int' : 'decimal', unit, skill: whole ? 'mul.t10' : B.op === '÷' ? 'dec.divide' : 'dec.multiply',
        prompt: `The ${B.name} line reads ${grp(B.shown)} ${unit}. Work out ${expr} and type the value it should show.`,
        hints: whole ? [`Work out ${B.a} × ${B.b / (B.b % 100 === 0 ? 100 : 10)} first, then put the zero${B.b % 100 === 0 ? 's' : ''} back.`, `The digits are right. Only the size is wrong.`]
          : B.op === '÷' ? [`Make the divisor a whole number: multiply both numbers by ${B.b < 0.1 ? 100 : 10}.`, `${fmt(B.a * (B.b < 0.1 ? 100 : 10))} ÷ ${fmt(B.b * (B.b < 0.1 ? 100 : 10))} = ?`]
            : [`Ignore the decimal points and multiply: ${digits(B.a)} × ${digits(B.b)}.`, `Count the digits after the decimal points in ${fmt(B.a)} and ${fmt(B.b)} together. The answer needs that many.`, `The digits in the table are right. Move the point ${big ? 'left' : 'right'}.`],
        explain: [`${expr} = ${grp(B.total)} ${unit}`, `The table's ${grp(B.shown)} has the right digits with the ${whole ? 'wrong number of zeros' : 'point in the wrong place'}`] },
      { label: 'Re-total the table', go: 'WRITE TOTAL', answer: fmt(right, 6), answerType: Number.isInteger(right) ? 'int' : 'decimal', unit, skill: whole ? 'add.3digit' : 'dec.add',
        prompt: 'Now add up the corrected column. What is the true total demand?',
        hints: [whole ? 'Add the hundreds, tens and ones separately.' : 'Line up the decimal points before you add.', `Add them in pairs: ${rows.slice(0, 2).map((x) => grp(x.total)).join(' + ')} = ${grp(r2(rows[0].total + rows[1].total))}.`, `Then keep adding one line at a time.`],
        explain: [rows.map((x) => grp(x.total)).join(' + '), `= ${grp(right)} ${unit}`] },
    ];
    if (L >= 6) steps.push({ label: 'Size the error', go: 'CONFIRM', answer: fmt(Math.abs(r2(wrong - right)), 6), answerType: 'decimal', unit, skill: 'dec.sub',
      prompt: `The faulty table told the grid ${grp(wrong)} ${unit}. The true total is ${grp(right)} ${unit}. How many ${unit} ${wrong > right ? 'too much' : 'too little'} was that?`,
      hints: ['Find the difference between the two totals.', `${grp(Math.max(wrong, right))} − ${grp(Math.min(wrong, right))} = ?`], explain: [`${grp(Math.max(wrong, right))} − ${grp(Math.min(wrong, right))} = ${grp(Math.abs(r2(wrong - right)))} ${unit}`] });
    return {
      briefing: final ? { who: 'VENN', text: 'This is the table WARDEN has obeyed all night. It was never an attack. One line has its decimal point in the wrong place, and WARDEN believes the district is drawing ten times its real load. Find it and fix it. Take the time you need. It only has to be right once.' }
        : 'The demand table feeds the load forecast, and the forecast looks wrong. Every line is a small sum. One of them has slipped.',
      steps, rows, bad, unit, right, wrong, factor, final, whole,
      online: final ? ['DEMAND TABLE CORRECTED', `TRUE LOAD  ${grp(right)} MW`, 'WARDEN RECALCULATING', 'THREAT LEVEL: NONE', 'ALL UNITS STANDING DOWN'] : [`${B.name.toUpperCase()}  ${grp(B.total)} ${unit.toUpperCase()}`, `TOTAL DEMAND  ${grp(right)} ${unit.toUpperCase()}`, 'FORECAST REBUILT'],
      done: final ? 'The table is right. WARDEN is recalculating.' : 'Table corrected. The forecast makes sense again.',
      result: resultDigit(B.total),
    };
  },

  mount(host, m, api) {
    let step = 0, sel = -1;
    const fFix = field({ id: 'fix', aria: 'corrected value', unit: m.unit, kind: 'dec', max: 8, width: 5.2 });
    const fTot = field({ id: 'total', aria: 'true total demand', unit: m.unit, kind: 'dec', max: 9, width: 6 });
    const fErr = field({ id: 'err', label: m.wrong > m.right ? 'OVER-REQUEST' : 'SHORTFALL', unit: m.unit, kind: 'dec', max: 9, width: 6 });
    const valCells = [], rowEls = [];
    m.rows.forEach((row, i) => {
      const val = h('span', { class: 'zp-df-val' }, h('b', null, grp(row.shown)), h('em', null, m.unit)); valCells.push(val);
      const el = h('button', { class: 'zp-df-row', type: 'button', role: 'radio', 'aria-checked': 'false', data: { state: '' }, onclick: () => pick(i) },
        h('span', { class: 'zp-df-mark', 'aria-hidden': 'true' }), h('span', { class: 'zp-df-name' }, row.name),
        h('span', { class: 'zp-df-sum' }, h('b', null, fmt(row.a)), h('i', null, row.op), h('b', null, fmt(row.b)), h('i', null, '=')), val);
      el.__zp = { key(e) {
        if (step !== 0) return false;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const to = (i + (e.key === 'ArrowDown' ? 1 : -1) + rowEls.length) % rowEls.length; rowEls[to].focus({ preventScroll: true }); return true; }
        if (e.key === ' ') { if (!e.repeat) pick(i); return true; }
        if (e.key === 'Enter') { if (!e.repeat) { if (sel === i) api.submit(); else pick(i); } return true; }
        return false;
      } };
      rowEls.push(el);
    });
    const totalVal = h('span', { class: 'zp-df-val' }, h('b', null, grp(m.wrong)), h('em', null, m.unit));
    const totalRow = h('div', { class: 'zp-df-row zp-df-total', data: { state: 'suspect' } }, h('span', { class: 'zp-df-mark' }), h('span', { class: 'zp-df-name' }, 'TOTAL DEMAND'), h('span', { class: 'zp-df-sum' }, h('i', null, 'sum of lines =')), totalVal);
    const errBox = h('div', { class: 'zp-df-err', hidden: true }, fErr.el);
    const stamp = h('div', { class: 'zp-df-stamp' }, m.final ? 'HELIX CONTROL · FIRMWARE 5:52 PM · DEMAND TABLE' : 'LOAD FORECAST · DEMAND TABLE');
    host.append(h('div', { class: 'zp-df' + (m.final ? ' final' : '') }, stamp,
      h('div', { class: 'zp-df-head' }, h('span'), h('span', null, m.final ? 'ZONE' : 'LINE'), h('span', null, m.whole ? 'UNITS × WATTS EACH' : 'CALCULATION'), h('span', null, `TABLE SAYS (${m.unit})`)),
      h('div', { class: 'zp-df-rows', role: 'radiogroup', 'aria-label': 'table lines' }, rowEls), totalRow, errBox));

    function pick(i) {
      if (step !== 0) return;
      sel = i;
      rowEls.forEach((el, k) => { el.dataset.state = k === i ? 'sel' : el.dataset.state === 'cleared' ? 'cleared' : ''; el.setAttribute('aria-checked', k === i ? 'true' : 'false'); });
      rowEls[i].focus({ preventScroll: true }); api.status('idle', ''); api.sfx('toggle');
    }

    return {
      enter(i) {
        step = i;
        // once a line is flagged the rows stop being buttons: a readout cannot live inside a disabled button
        if (i > 0) rowEls.forEach((el, k) => { if (el.tagName !== 'BUTTON') return; const d = h('div', { class: 'zp-df-row', data: { state: el.dataset.state } }); d.append(...el.childNodes); el.replaceWith(d); rowEls[k] = d; });
        rowEls.forEach((el, k) => { if (i > 0) el.dataset.state = k === m.bad ? (i > 1 ? 'fixed' : 'flag') : 'cleared'; });
        if (i === 1) fill(valCells[m.bad], h('s', null, grp(m.rows[m.bad].shown)), fFix.el);
        if (i >= 2) fill(valCells[m.bad], h('b', null, grp(m.rows[m.bad].total)), h('em', null, m.unit));
        if (i === 2) { fill(totalVal, h('s', null, grp(m.wrong)), fTot.el); totalRow.dataset.state = 'flag'; }
        if (i === 3) { fill(totalVal, h('b', null, grp(m.right)), h('em', null, m.unit)); totalRow.dataset.state = 'fixed'; errBox.hidden = false; }
      },
      primary: () => (step === 0 ? { focus: () => rowEls[Math.max(0, sel)].focus({ preventScroll: true }) } : step === 1 ? fFix : step === 2 ? fTot : fErr),
      check(i) {
        if (i === 0) {
          if (sel < 0) return { ok: false, empty: true, msg: 'Pick a line first. Click it, or use the arrow keys and Space.' };
          const row = m.rows[sel];
          if (sel === m.bad) return { ok: true, msg: `${fmt(row.a)} ${row.op} ${fmt(row.b)} cannot be ${grp(row.shown)}. Line flagged.` };
          rowEls[sel].dataset.state = 'cleared'; rowEls[sel].setAttribute('aria-checked', 'false');
          const msg = estimate(row, m.unit); sel = -1;
          return { ok: false, msg };
        }
        const f = i === 1 ? fFix : i === 2 ? fTot : fErr, want = i === 1 ? m.rows[m.bad].total : i === 2 ? m.right : Math.abs(r2(m.wrong - m.right));
        if (f.empty) return { ok: false, empty: true, msg: 'Type a value first.' };
        const v = f.num(), ok = checkNum(f.value, want).ok;
        if (ok) { f.lock(); return { ok, msg: i === 1 ? `${grp(want)} ${m.unit}. The digits were right all along.` : i === 2 ? `True demand: ${grp(want)} ${m.unit}.` : `The table was out by ${grp(want)} ${m.unit}.` }; }
        f.bad();
        if (i === 1) {
          const row = m.rows[m.bad], ratio = v / row.total;
          if (Math.abs(v - row.shown) < 1e-9) return { ok, msg: 'That is the value already in the table. It is the wrong size.' };
          if ([10, 100, 0.1, 0.01].some((k) => Math.abs(ratio - k) < 1e-9)) return { ok, msg: `Right digits, wrong size: ${f.value} is ${ratio > 1 ? fmt(ratio) + ' times too big' : fmt(1 / ratio) + ' times too small'}.` };
          return { ok, msg: `Not ${f.value}. Estimate first: ${fmt(row.a)} ${row.op} ${fmt(row.b)} is roughly ${fmt(Number(row.total.toPrecision(1)))}.` };
        }
        if (i === 2) {
          if (Math.abs(v - m.wrong) < 1e-9) return { ok, msg: 'That total still includes the faulty line. Use the corrected value.' };
          return { ok, msg: `Not ${f.value}. ${m.whole ? 'Add one line at a time.' : 'Line up the decimal points and add one line at a time.'}` };
        }
        return { ok, msg: `Not ${f.value}. Subtract the smaller total from the bigger one.` };
      },
      solve(i) {
        if (i === 0) return [{ click: rowEls[m.bad] }];
        return [{ type: (i === 1 ? fFix : i === 2 ? fTot : fErr).el, text: fmt(i === 1 ? m.rows[m.bad].total : i === 2 ? m.right : Math.abs(r2(m.wrong - m.right)), 6) }];
      },
    };
  },
};
