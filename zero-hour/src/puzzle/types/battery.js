// Terminal: BACKUP POWER. Work out the amp-hours a site needs (current x hours), then assemble a cell bank of
// exactly that capacity in the rack, then answer a run-time question. At higher levels the bank has to be
// oversized because only part of each cell is usable.
// Spec params: { site?: 'the relay station' }. Skill: multiplication (decimals at 7+), division.
import { h, field, stepper, fill } from '../parts.js';
import { fmt, checkNum, resultDigit } from '../mathlite.js';

const SITES = ['the clinic', 'the relay station', 'the pump house', 'the shelter', 'the signal box'];
const divisors = (n) => { const out = []; for (let i = 1; i <= n; i++) if (n % i === 0) out.push(i); return out; };

/** Two cell sizes (big, small) that make `target` exactly with both sizes in use and at most 12 cells. */
function cellSizes(target, r) {
  const opts = [];
  for (const S of [10, 5, 4, 2, 1]) {
    if (target % S) continue;
    for (const mult of [10, 5, 4, 3]) {
      const B = S * mult;
      if (B >= target) continue;
      const nB = Math.floor(target / B), nS = (target - nB * B) / S;
      if (nS > 0 && nB + nS <= 11 && nB >= 1) opts.push([B, S, nB, nS]);
    }
    if (opts.length >= 3) break;
  }
  return opts.length ? r.pick(opts) : null;
}

export default {
  type: 'battery',
  title: 'Backup Battery Bank',
  system: 'BACKUP POWER',
  skills: ['mul.multidigit', 'mul.mixed', 'dec.multiply', /^mul/],

  generate({ rng: r, level: L, spec }) {
    const site = spec.site || r.pick(SITES);
    let I, H;
    if (L <= 1) { I = r.int(2, 4); H = r.int(2, 3); }
    else if (L === 2) { I = r.int(2, 5); H = r.int(2, 5); }
    else if (L === 3) { I = r.int(3, 9); H = r.int(2, 6); }
    else if (L === 4) { I = r.int(4, 12); H = r.int(3, 8); }
    else if (L === 5) { I = r.int(12, 19); H = r.int(3, 8); }
    else if (L === 6) { I = r.int(14, 28); H = r.int(4, 9); }
    else if (L === 7) { I = r.pick([2.5, 3.5, 4.5, 6.5, 7.5]); H = r.pick([4, 6, 8, 12]); }
    else if (L === 8) { I = r.pick([4.5, 7.5, 12.5, 2.5, 6.5]); H = r.pick([8, 12, 16]); }
    else { I = r.pick([12, 16, 18, 24, 32]); H = r.pick([1.5, 2.5, 4.5]); if ((I * H) % 3) I = 18; }
    const need = I * H;
    // usable share of each cell at higher levels: the bank must be bigger than the need
    const usable = L === 7 ? 50 : L === 8 ? 80 : L >= 9 ? 75 : 100;
    let need2 = need;
    if (usable === 80 && need % 4) { H = 8; need2 = I * H; }
    const N = usable === 100 ? need : need2;
    const bank = (N * 100) / usable;
    const steps = [];
    steps.push({
      label: 'Size the need', skill: Number.isInteger(I) && Number.isInteger(H) ? (L <= 3 ? 'mul.mixed' : 'mul.multidigit') : 'dec.multiply', answer: fmt(N), answerType: Number.isInteger(I) && Number.isInteger(H) ? 'int' : 'decimal',
      prompt: `Backup for ${site} must supply ${fmt(I)} A for ${fmt(H)} hours. How many amp-hours is that?`,
      hints: ['Amp-hours = amps × hours.', `${fmt(I)} × ${fmt(H)} = ?`, Number.isInteger(I) ? `Think of it as ${fmt(H)} lots of ${fmt(I)}.` : `Double it to make it easier: ${fmt(I * 2)} × ${fmt(H / 2)}.`],
      explain: [`Amp-hours = amps × hours`, `${fmt(I)} A × ${fmt(H)} h = ${fmt(N)} Ah`],
    });
    if (usable < 100) steps.push({
      label: 'Allow for reserve', skill: 'pct.ofquantity', answer: fmt(bank), answerType: 'int',
      prompt: `These cells may only be drained to ${100 - usable}%, so ${usable}% of the bank is usable. How big must the bank be to deliver ${fmt(N)} Ah?`,
      hints: [`${usable}% of the bank has to equal ${fmt(N)} Ah.`, usable === 50 ? 'Half the bank is usable, so the bank is double the need.' : usable === 80 ? `${fmt(N)} is four fifths of the bank. Find one fifth, then five of them.` : `${fmt(N)} is three quarters of the bank. Find one quarter, then four of them.`,
        `bank = ${fmt(N)} ÷ ${fmt(usable / 100)}`],
      explain: usable === 50 ? [`Half is usable, so bank = 2 × ${fmt(N)} = ${fmt(bank)} Ah`] : usable === 80 ? [`One fifth of the bank = ${fmt(N)} ÷ 4 = ${fmt(N / 4)}`, `Whole bank = 5 × ${fmt(N / 4)} = ${fmt(bank)} Ah`] : [`One quarter of the bank = ${fmt(N)} ÷ 3 = ${fmt(N / 3)}`, `Whole bank = 4 × ${fmt(N / 3)} = ${fmt(bank)} Ah`],
    });
    // cells
    let cells;
    if (L <= 3) {
      const ds = divisors(bank).filter((c) => c >= 2 && bank / c >= 2 && bank / c <= 10 && c !== I);
      const c = ds.length ? r.pick(ds) : I;
      cells = [{ size: c, count: bank / c }];
    } else {
      const two = cellSizes(bank, r);
      cells = two ? [{ size: two[0], count: two[2] }, { size: two[1], count: two[3] }] : [{ size: divisors(bank).filter((c) => bank / c <= 10)[0] || bank, count: 0 }];
      if (!two) cells[0].count = bank / cells[0].size;
    }
    const cellText = cells.map((c) => `${c.count} × ${c.size}`).join(' + ');
    steps.push({
      label: 'Build the bank', skill: 'div.facts', go: 'TEST BANK', answer: cells.map((c) => `${c.count}x${c.size}`).join(' '), answerText: cells.filter((c) => c.count).map((c) => `${c.count} \u00d7 ${c.size}`).join(' + '), answerType: 'text',
      prompt: `Rack up cells to make exactly ${fmt(bank)} Ah. ${cells.length > 1 ? `You have ${cells[0].size} Ah and ${cells[1].size} Ah cells.` : `Every cell holds ${cells[0].size} Ah.`}`,
      hints: cells.length > 1
        ? [`Use the big ${cells[0].size} Ah cells first, then top up with ${cells[1].size} Ah cells.`, `How many ${cells[0].size}s fit inside ${fmt(bank)} without going over?`, `${cells[0].count} × ${cells[0].size} = ${cells[0].count * cells[0].size}. The rest is ${fmt(bank - cells[0].count * cells[0].size)} Ah.`]
        : [`How many ${cells[0].size}s make ${fmt(bank)}?`, `Skip count by ${cells[0].size} until you reach ${fmt(bank)}.`, `${fmt(bank)} ÷ ${cells[0].size} = ?`],
      explain: [`${cellText} = ${fmt(bank)} Ah`],
    });
    if (L >= 4) {
      const ds = divisors(Math.round(N * 2)).map((x) => x / 2).filter((x) => x !== I && x >= 2 && N / x >= 2 && N / x <= 60 && (L >= 6 || (Number.isInteger(x) && Number.isInteger(N / x))) && Number.isInteger(x));
      const I2 = ds.length ? r.pick(ds) : 2;
      const hrs = N / I2;
      steps.push({
        label: 'Check the run time', skill: 'div.long', answer: fmt(hrs), answerType: Number.isInteger(hrs) ? 'int' : 'decimal',
        prompt: `Night mode draws only ${fmt(I2)} A. How many hours will ${fmt(N)} Ah${usable < 100 ? ' of usable charge' : ''} last?`,
        hints: ['Hours = amp-hours ÷ amps.', `${fmt(N)} ÷ ${fmt(I2)} = ?`],
        explain: [`Hours = amp-hours ÷ amps`, `${fmt(N)} Ah ÷ ${fmt(I2)} A = ${fmt(hrs)} h`],
      });
    }
    return {
      briefing: `The backup rack for ${site} is empty. Work out what it has to hold, then rack up the cells. The bank only goes live when you test it.`,
      steps, site, I, H, need: N, bank, usable, cells,
      online: [`LOAD  ${fmt(I)} A FOR ${fmt(H)} H`, `BANK  ${fmt(bank)} AH INSTALLED`, 'CHARGER ONLINE'], done: 'Bank installed. The site rides through on battery.',
      result: resultDigit(bank),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const iNeed = 0, iBank = m.usable < 100 ? 1 : -1, iBuild = m.usable < 100 ? 2 : 1, iRun = iBuild + 1;
    const fNeed = field({ id: 'need', label: 'NEED', unit: 'Ah', kind: 'dec', max: 6, width: 5.2 });
    const fBank = field({ id: 'bank', label: 'BANK SIZE', unit: 'Ah', kind: 'dec', max: 6, width: 5.2 });
    const fRun = field({ id: 'run', label: 'RUN TIME', unit: 'h', kind: 'dec', max: 6, width: 5.2 });
    const counts = m.cells.map((c, i) => stepper({ id: 'cells' + i, label: `${c.size} Ah CELLS`, aria: `number of ${c.size} amp-hour cells`, kind: 'int', max: 2, width: 2.6, value: '0', lo: 0, hi: 12, onInput: () => drawRack(false) }));
    const rack = h('div', { class: 'zp-bat-rack' });
    const rackRead = h('div', { class: 'zp-bat-read' }, h('span', { class: 'zp-cap' }, 'BANK OUTPUT'), h('b', null, 'NOT TESTED'));
    const plateRows = h('dl', { class: 'zp-bat-plate' });
    const row = (k, v, cls) => [h('dt', null, k), h('dd', { class: cls || '' }, v)];
    function drawPlate() {
      fill(plateRows, row('LOAD', `${fmt(m.I)} A`), row('MUST RUN', `${fmt(m.H)} h`),
        step > iNeed ? row('NEED', `${fmt(m.need)} Ah`, 'ok') : null,
        m.usable < 100 ? row('USABLE PART', `${m.usable}%`) : null,
        iBank >= 0 && step > iBank ? row('BANK', `${fmt(m.bank)} Ah`, 'ok') : null);
    }
    const total = () => m.cells.reduce((p, c, i) => p + c.size * (counts[i].num() || 0), 0);
    function drawRack(tested) {
      const kids = [];
      m.cells.forEach((c, i) => { for (let k = 0; k < Math.min(12, counts[i].num() || 0); k++) kids.push(h('span', { class: 'zp-bat-cell s' + i, style: { '--i': kids.length } }, h('b', null, String(c.size)), h('i', null, 'Ah'))); });
      const used = kids.length;
      for (let k = used; k < 12; k++) kids.push(h('span', { class: 'zp-bat-cell empty' }));
      fill(rack, kids.slice(0, 12));
      rack.dataset.state = tested || 'idle';
      if (!tested) { rackRead.lastChild.textContent = used ? 'NOT TESTED' : 'RACK EMPTY'; rackRead.dataset.state = 'idle'; }
    }
    const controls = h('div', { class: 'zp-bat-ctl' }, fNeed.el, iBank >= 0 ? fBank.el : null, h('div', { class: 'zp-bat-cells' }, counts.map((c) => c.el)), iRun < m.steps.length ? fRun.el : null);
    host.append(h('div', { class: 'zp-bat' },
      h('div', { class: 'zp-card zp-bat-info' }, h('div', { class: 'zp-cap' }, `Load plate: ${m.site}`), plateRows),
      h('div', { class: 'zp-bat-mid' }, h('div', { class: 'zp-bat-rackhead' }, h('span', { class: 'zp-cap' }, 'Cell rack, 12 bays'), rackRead), rack),
      controls));
    drawPlate(); drawRack(false);

    const fields = () => [fNeed, iBank >= 0 ? fBank : null, null, fRun];
    return {
      enter(i) {
        step = i; drawPlate();
        fNeed.enable(i === iNeed); fBank.enable(i === iBank); fRun.enable(i === iRun);
        counts.forEach((c) => c.enable(i === iBuild));
      },
      primary: () => (step === iNeed ? fNeed : step === iBank ? fBank : step === iBuild ? counts[0] : fRun),
      check(i) {
        if (i === iBuild) {
          const t = total(), n = counts.reduce((p, c) => p + (c.num() || 0), 0);
          if (!n) return { ok: false, empty: true, msg: 'The rack is empty. Add cells, then test the bank.' };
          if (n > 12) return { ok: false, empty: true, msg: 'The rack has 12 bays. Use bigger cells.' };
          const sums = m.cells.map((c, k) => `${counts[k].num() || 0} × ${c.size}`).join(' + ');
          const ok = Math.abs(t - m.bank) < 1e-9;
          drawRack(ok ? 'ok' : 'bad');
          rackRead.lastChild.textContent = `${fmt(t)} Ah`; rackRead.dataset.state = ok ? 'ok' : 'bad';
          if (ok) { counts.forEach((c) => c.lock()); return { ok, msg: `${sums} = ${fmt(t)} Ah. Bank is live.` }; }
          return { ok, msg: `${sums} = ${fmt(t)} Ah. That is ${fmt(Math.abs(t - m.bank))} Ah too ${t > m.bank ? 'much' : 'little'}.` };
        }
        const f = i === iNeed ? fNeed : i === iBank ? fBank : fRun;
        if (f.empty) return { ok: false, empty: true, msg: 'Type a value first.' };
        const ok = checkNum(f.value, m.steps[i].answer).ok;
        if (ok) { f.lock(); return { ok, msg: i === iNeed ? `${fmt(m.need)} Ah needed.` : i === iBank ? `A ${fmt(m.bank)} Ah bank delivers ${fmt(m.need)} Ah.` : 'Run time confirmed.' }; }
        f.bad();
        const v = f.num();
        if (i === iNeed && v === m.I + m.H) return { ok, msg: `${f.value} is ${fmt(m.I)} + ${fmt(m.H)}. Amp-hours need amps times hours.` };
        if (i === iBank && v != null && Math.abs(v - (m.need * m.usable) / 100) < 1e-9) return { ok, msg: `That is ${m.usable}% of the need. The bank has to be bigger than ${fmt(m.need)} Ah, not smaller.` };
        return { ok, msg: `Not ${f.value}. Check the working.` };
      },
      solve(i) {
        if (i === iBuild) return m.cells.map((c, k) => ({ type: counts[k].el, text: String(c.count) }));
        return [{ type: fields()[i === iNeed ? 0 : i === iBank ? 1 : 3].el, text: m.steps[i].answer }];
      },
    };
  },
};
