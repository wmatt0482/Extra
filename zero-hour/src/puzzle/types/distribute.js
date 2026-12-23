// Terminal: SUPPLY DISTRIBUTION. Share supplies out fairly. Type how many each group gets and the dispenser
// deals them: the bins fill, and anything left on the table (or missing from it) shows at once. Later steps
// cover remainders, sharing the leftovers as fractions, and at higher levels decimal shares, rounding up
// and averages.
// Spec params: { groups?: 4, names?: ['Ana', 'Dov', 'Imani', 'Ruth'], item?: 'ration packs' }. Skills: division.
import { h, field, fill, list } from '../parts.js';
import { fmt, fracStr, gcd, checkNum, parseNum, same, resultDigit } from '../mathlite.js';

/** Columns for n bins: one row up to six, then two balanced rows. */
const cols = (n) => (n <= 6 ? Math.max(n, 2) : Math.min(Math.ceil(n / 2), 8));

const ITEMS = [['ration pack', 'ration packs'], ['water can', 'water cans'], ['power cell', 'power cells'], ['blanket', 'blankets'], ['med kit', 'med kits'], ['lamp', 'lamps']];
const CREW = ['Ana', 'Dov', 'Imani', 'Ruth', 'Sol', 'Kit', 'Mara', 'Pell', 'Juno', 'Osei', 'Lin', 'Tavi'];

export default {
  type: 'distribute',
  title: 'Supply Distribution',
  system: 'DISPENSARY',
  skills: ['div.remainders', 'div.facts', 'div.long', /^div/],

  generate({ rng: r, level: L, spec }) {
    const items = r.shuffle(ITEMS);
    const it0 = spec.item ? [String(spec.item).replace(/s$/, ''), String(spec.item)] : items[0], it1 = items[1], it2 = items[2];
    let G = Number(spec.groups) || (spec.names ? spec.names.length : 0) || (L <= 1 ? r.pick([2, 5]) : L === 2 ? r.pick([2, 3, 4, 5]) : L === 3 ? r.pick([3, 4, 6]) : L === 4 ? r.pick([3, 4, 6, 8]) : L === 5 ? r.pick([4, 6, 7, 8, 9]) : L === 6 ? r.pick([12, 15, 16]) : r.pick([4, 5, 8]));
    G = Math.max(2, Math.min(24, G));
    const names = (spec.names && spec.names.length >= G ? spec.names : r.shuffle(CREW)).slice(0, G);
    const who = G <= 12 && (spec.names || G <= 6) ? `the ${G} people sheltering here` : `${G} crates`;
    const asks = [];
    let q1 = L <= 1 ? r.int(2, 5) : L === 2 ? r.int(2, 6) : L === 3 ? r.int(3, 9) : L === 4 ? r.int(11, Math.floor(99 / G)) : L === 5 ? r.int(25, 60) : L === 6 ? r.int(12, 30) : L === 7 ? r.int(12, 60) / 10 : r.int(105, 480) / 100;
    if (L >= 4 && L <= 6 && q1 % 10 === 0) q1 += 1;
    const N = Math.round(q1 * G * 100) / 100, dec = L >= 7;
    asks.push({ kind: 'share', label: 'Share them out', unit: dec ? 'kg each' : 'each', answer: q1, total: N, item: dec ? ['kg of rice', 'kg of rice'] : it0, skill: dec ? 'dec.divide' : L >= 5 ? 'div.long' : 'div.facts',
      prompt: dec ? `There are ${fmt(N)} kg of rice to share equally between ${who}. How many kilograms does each get?` : `There are ${N} ${it0[1]} to share equally between ${who}. How many does each get?`,
      hints: dec ? ['Share it like whole numbers, then put the decimal point back in the same place.', `Without the point: ${fmt(N * (L === 7 ? 10 : 100))} ÷ ${G} = ${fmt(q1 * (L === 7 ? 10 : 100))}.`, `Now make it ${L === 7 ? 'tenths' : 'hundredths'} again.`]
        : L <= 3 ? [`Deal them out one at a time into ${G} piles until none are left.`, `Which number times ${G} makes ${N}?`, `${G} × ${q1 - 1} = ${G * (q1 - 1)}. One more each.`]
          : [`Split ${N} into friendly parts that ${G} divides.`, `${G} × ${Math.floor(q1 / 10) * 10} = ${G * Math.floor(q1 / 10) * 10}. That leaves ${N - G * Math.floor(q1 / 10) * 10} still to share.`, `${N - G * Math.floor(q1 / 10) * 10} ÷ ${G} = ${q1 % 10}. Add the two parts.`],
      explain: dec ? [`${fmt(N * (L === 7 ? 10 : 100))} ÷ ${G} = ${fmt(q1 * (L === 7 ? 10 : 100))}`, `So ${fmt(N)} ÷ ${G} = ${fmt(q1)} kg`] : L <= 3 ? [`${G} × ${q1} = ${N}`, `So ${N} ÷ ${G} = ${q1}`] : [`${G} × ${Math.floor(q1 / 10) * 10} = ${G * Math.floor(q1 / 10) * 10}`, `${G} × ${q1 % 10} = ${G * (q1 % 10)}`, `${Math.floor(q1 / 10) * 10} + ${q1 % 10} = ${q1} each`] });

    if (L <= 2) {
      const k = r.pick(L === 1 ? [2, 5] : [2, 3, 4, 5, 10]), kits = r.int(2, 6), M = k * kits;
      asks.push({ kind: 'group', label: 'Make up kits', unit: 'kits', answer: kits, total: M, size: k, item: it1, skill: 'div.facts',
        prompt: `Each repair kit needs ${k} ${it1[1]}. There are ${M} ${it1[1]}. How many full kits can you make?`,
        hints: [`Make groups of ${k} until the ${it1[1]} run out.`, `Skip count by ${k}: how many jumps to reach ${M}?`], explain: [`${kits} × ${k} = ${M}`, `So ${M} ÷ ${k} = ${kits} kits`] });
    } else if (L <= 6) {
      const q2 = L === 3 ? r.int(3, 9) : L === 4 ? r.int(5, 12) : L === 5 ? r.int(12, 30) : r.int(5, 15), rem = r.int(1, G - 1), M = G * q2 + rem;
      asks.push({ kind: 'rem', label: 'Share with leftovers', unit: 'each', answer: q2, rem, total: M, item: it1, skill: 'div.remainders', text: `${q2} r ${rem}`,
        prompt: `Now ${M} ${it1[1]} between the same ${G}. They cannot be cut up. How many does each get, and how many are left over?`,
        hints: [`Find the biggest multiple of ${G} that fits inside ${M}.`, `${G} × ${q2} = ${G * q2}. That is as close as you can get without going over.`, `${M} − ${G * q2} = ? left over.`],
        explain: [`${G} × ${q2} = ${G * q2}`, `${M} − ${G * q2} = ${rem} left over`, `${M} ÷ ${G} = ${q2} remainder ${rem}`] });
      if (L >= 4) {
        const g = gcd(rem, G);
        asks.push({ kind: 'frac', label: 'Share the leftovers', unit: 'of a bar', answer: fracStr(rem, G), n: rem / g, d: G / g, rem, item: ['ration bar', 'ration bars'], skill: 'frac.simplify',
          prompt: `${rem} ration ${rem === 1 ? 'bar is' : 'bars are'} left, and bars can be cut. Shared equally between the ${G}, what fraction of a bar does each get?`,
          hints: [`Cut every bar into ${G} equal pieces. Each piece is 1/${G} of a bar.`, `Everyone takes one piece from each of the ${rem} ${rem === 1 ? 'bar' : 'bars'}.`, `${rem} ÷ ${G} written as a fraction is ${rem}/${G}.${g > 1 ? ' It can be simplified.' : ''}`],
          explain: [`${rem} ÷ ${G} = ${rem}/${G}`, ...(g > 1 ? [`${rem}/${G} = ${fracStr(rem, G)}`] : [])] });
      }
    } else {
      const c = r.pick([6, 8, 12, 15, 24]), full = r.int(4, 12), extra = r.int(1, c - 1), M = c * full + extra;
      asks.push({ kind: 'up', label: 'Count the crates', unit: 'crates', answer: full + 1, total: M, size: c, item: it1, skill: 'div.remainders',
        prompt: `${M} ${it1[1]} have to move, and one crate holds ${c}. How many crates do you need so that nothing is left behind?`,
        hints: [`${M} ÷ ${c} does not come out evenly. Find how many full crates there are first.`, `${c} × ${full} = ${c * full}. That leaves ${extra} ${extra === 1 ? it1[0] : it1[1]} over.`, 'The leftovers still need a crate of their own.'],
        explain: [`${c} × ${full} = ${c * full}, with ${extra} left over`, `${full} full crates + 1 more for the rest = ${full + 1} crates`] });
      const n = r.pick([4, 5]), mean = L >= 8 ? r.int(21, 60) / 2 : r.int(9, 24);
      let vals;
      for (let t = 0; t < 30; t++) { vals = Array.from({ length: n - 1 }, () => Math.round(mean) + r.int(-6, 6)); const last = Math.round(mean * n - vals.reduce((a, b) => a + b, 0)); vals.push(last); if (last > 2 && new Set(vals).size >= n - 1) break; }
      const sum = vals.reduce((a, b) => a + b, 0);
      if (L >= 9) {
        const hid = vals[n - 1], known = vals.slice(0, n - 1), ks = known.reduce((a, b) => a + b, 0);
        asks.push({ kind: 'mean', label: 'Find the missing load', unit: it2[1], answer: hid, vals: [...known, null], mean, item: it2, skill: 'alg.twostep',
          prompt: `${n} crews should average ${fmt(mean)} ${it2[1]} each. ${n - 1} of them got ${list(known.map(String))}. How many must the last crew get to hit that average?`,
          hints: [`If the average is ${fmt(mean)} for ${n} crews, the total must be ${n} × ${fmt(mean)}.`, `Total needed: ${fmt(mean * n)}. The ${n - 1} known crews have ${ks} between them.`, `${fmt(mean * n)} − ${ks} = ?`],
          explain: [`Total needed: ${n} × ${fmt(mean)} = ${fmt(mean * n)}`, `Known crews: ${known.join(' + ')} = ${ks}`, `${fmt(mean * n)} − ${ks} = ${hid}`] });
      } else {
        asks.push({ kind: 'mean', label: 'Level the loads', unit: 'each', answer: sum / n, vals, mean: sum / n, item: it2, skill: 'div.long',
          prompt: `${n} crews were handed ${list(vals.map(String))} ${it2[1]}. To make it fair, pool them and share equally. How many does each crew get?`,
          hints: ['Add them all up first. That is the pool.', `The pool is ${sum}. Now share it between ${n}.`, `${sum} ÷ ${n} = ?`],
          explain: [`${vals.join(' + ')} = ${sum}`, `${sum} ÷ ${n} = ${fmt(sum / n)}`] });
      }
    }
    return {
      briefing: spec.names ? `${G} tired people and one stack of supplies. Share everything fairly. The dispenser deals out whatever you tell it, so you will see at once whether it works.`
        : 'The dispensary still works, but it only deals what it is told. Share everything fairly. You will see at once whether the numbers work.',
      steps: asks.map((a) => ({ label: a.label, go: a.kind === 'frac' || a.kind === 'mean' ? 'CONFIRM' : 'DEAL', answer: a.text || String(typeof a.answer === 'number' ? fmt(a.answer) : a.answer), answerType: a.kind === 'frac' ? 'fraction' : a.kind === 'rem' ? 'text' : Number.isInteger(a.answer) ? 'int' : 'decimal', skill: a.skill, prompt: a.prompt, hints: a.hints, explain: a.explain })),
      asks, G, names, named: !!spec.names || G <= 6,
      online: [`${fmt(N)} ${dec ? 'KG' : it0[1].toUpperCase()}  →  ${fmt(q1)} EACH`, ...asks.slice(1).map((a) => `${a.label.toUpperCase()}  ${a.text ? a.text.toUpperCase() : typeof a.answer === 'number' ? fmt(a.answer) : a.answer}`), 'EVERYONE SUPPLIED'], done: 'Everything shared out fairly.',
      result: resultDigit(Math.round(q1)),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const table = h('div', { class: 'zp-ds-table' });
    const bins = h('div', { class: 'zp-ds-bins', style: { '--g': cols(m.G) } });
    const ctl = h('div', { class: 'zp-ds-ctl' });
    const tableNote = h('div', { class: 'zp-ds-note' });
    host.append(h('div', { class: 'zp-ds' }, h('div', { class: 'zp-card zp-ds-left' }, h('div', { class: 'zp-cap' }, 'On the table'), table, tableNote), h('div', { class: 'zp-ds-right' }, bins, ctl)));
    const F = m.asks.map((a, i) => {
      const mk = (id, label, unit, kind = 'dec') => field({ id: id + i, label, unit, kind, max: 6, width: 4.6 });
      if (a.kind === 'rem') return [mk('q', 'EACH GETS', ''), mk('r', 'LEFT OVER', '')];
      if (a.kind === 'frac') return [mk('f', 'EACH GETS', 'of a bar', 'any')];
      return [mk('v', a.kind === 'group' ? 'FULL KITS' : a.kind === 'up' ? 'CRATES NEEDED' : a.kind === 'mean' && a.vals.includes(null) ? 'LAST CREW GETS' : 'EACH GETS', a.kind === 'share' && !Number.isInteger(a.answer) ? 'kg' : '')];
    });
    const dots = (n, cls = '') => { const k = Math.max(0, Math.min(n, 40)); return h('div', { class: 'zp-ds-dots ' + cls }, Array.from({ length: Math.floor(k) }, () => h('i')), n > 40 ? h('em', null, `+${fmt(n - 40)}`) : null); };
    const bin = (name, count, state, shown = true) => h('div', { class: 'zp-ds-bin', data: { state: state || '' } }, h('span', { class: 'zp-ds-binname' }, name), h('b', null, shown ? fmt(count) : '?'), shown && Number.isInteger(count) && count <= 12 && m.G <= 8 ? dots(count, 'sm') : null);

    // hundreds, tens and ones as base-ten blocks, so a big pile can be shared a place at a time
    const blocks = (n) => h('div', { class: 'zp-ds-blocks', 'aria-label': `${Math.floor(n / 100)} hundreds, ${Math.floor((n % 100) / 10)} tens, ${n % 10} ones` },
      Array.from({ length: Math.floor(n / 100) }, () => h('i', { class: 'flat' })), Array.from({ length: Math.floor((n % 100) / 10) }, () => h('i', { class: 'rod' })), Array.from({ length: n % 10 }, () => h('i', { class: 'unit' })),
      h('em', null, `${Math.floor(n / 100)} hundreds \u00b7 ${Math.floor((n % 100) / 10)} tens \u00b7 ${n % 10} ones`));
    function pile(a, left, state) {
      const whole = Number.isInteger(a.total);
      fill(table, h('div', { class: 'zp-ds-count', data: { state: state || '' } }, h('b', null, fmt(left)), h('span', null, whole ? (left === 1 ? a.item[0] : a.item[1]) : a.item[1])), whole && left > 0 && left <= 120 ? dots(left) : whole && left > 120 && left <= 999 ? blocks(left) : null);
    }
    function deal(a, each, groups, names, state) {
      fill(bins, Array.from({ length: groups }, (_, k) => bin(names ? names[k] : `${k + 1}`, each, state, each != null)));
      bins.style.setProperty('--g', String(cols(groups)));
    }
    function setup(i) {
      const a = m.asks[i];
      fill(ctl, F[i].map((f) => f.el)); tableNote.textContent = ''; tableNote.dataset.kind = '';
      if (a.kind === 'share' || a.kind === 'rem') { pile(a, a.total); deal(a, null, m.G, m.named ? m.names : null); }
      else if (a.kind === 'group' || a.kind === 'up') { pile(a, a.total); fill(bins, bin(a.kind === 'group' ? 'ONE KIT' : 'ONE CRATE', a.size, ''), h('div', { class: 'zp-ds-hint' }, a.kind === 'group' ? `Each kit takes ${a.size}. How many full kits can you make from ${a.total}?` : `Each crate holds ${a.size}. How many crates carry all ${a.total}?`)); bins.style.setProperty('--g', '4'); }
      else if (a.kind === 'frac') {
        fill(table, h('div', { class: 'zp-ds-count' }, h('b', null, String(a.rem)), h('span', null, a.rem === 1 ? 'ration bar' : 'ration bars')),
          h('div', { class: 'zp-ds-bars' }, Array.from({ length: a.rem }, () => h('div', { class: 'zp-ds-bar' }, Array.from({ length: m.G }, () => h('i'))))));
        tableNote.textContent = `Each bar is scored into ${m.G} equal pieces.`;
        deal(a, null, m.G, m.named ? m.names : null);
      } else if (a.kind === 'mean') {
        const missing = a.vals.includes(null);
        fill(table, h('div', { class: 'zp-ds-count' }, h('b', null, String(a.vals.length)), h('span', null, 'crews')),
          missing ? h('div', { class: 'zp-ds-count' }, h('b', null, fmt(a.mean)), h('span', null, 'average wanted')) : null);
        tableNote.textContent = missing ? 'An average is the total shared out equally.' : 'Pool everything, then share it equally.';
        fill(bins, a.vals.map((v, k) => bin(`CREW ${k + 1}`, v, '', v != null)));
        bins.style.setProperty('--g', String(cols(a.vals.length)));
      }
    }

    return {
      enter(i) { step = i; setup(i); },
      primary: () => F[step][0],
      check(i) {
        const a = m.asks[i], f = F[i][0];
        if (F[i].some((x) => x.empty)) return { ok: false, empty: true, msg: F[i].length > 1 ? 'Fill in both readouts first.' : 'Type a number first.' };
        const v = f.num();
        if (a.kind === 'share') {
          const ok = checkNum(f.value, a.answer).ok, left = Math.round((a.total - v * m.G) * 100) / 100;
          deal(a, v, m.G, m.named ? m.names : null, ok ? 'ok' : 'bad'); pile(a, Math.max(0, left), ok ? 'ok' : 'bad');
          tableNote.dataset.kind = ok ? 'ok' : 'bad';
          tableNote.textContent = ok ? 'Table cleared. Everyone has the same.' : left > 0 ? `${fmt(left)} still on the table.` : `Not enough: the dispenser ran out ${fmt(-left)} short.`;
          if (ok) { f.lock(); return { ok, msg: `${fmt(a.total)} ÷ ${m.G} = ${fmt(a.answer)}.` }; }
          f.bad();
          return { ok, msg: `${m.G} × ${fmt(v)} = ${fmt(v * m.G)}, but there are ${fmt(a.total)}. ${left > 0 ? 'Everyone can have more.' : 'That is too many each.'}` };
        }
        if (a.kind === 'group' || a.kind === 'up') {
          const ok = v === a.answer, used = v * a.size, left = a.total - used;
          fill(bins, Array.from({ length: Math.min(v, 16) }, (_, k) => bin(a.kind === 'group' ? `KIT ${k + 1}` : `CRATE ${k + 1}`, k === v - 1 && a.kind === 'up' && left < 0 ? a.size + left : a.size, ok ? 'ok' : left < 0 && a.kind === 'group' && k === v - 1 ? 'bad' : '')));
          bins.style.setProperty('--g', String(cols(v)));
          pile(a, Math.max(0, left), ok ? 'ok' : 'bad'); tableNote.dataset.kind = ok ? 'ok' : 'bad';
          if (ok) { f.lock(); tableNote.textContent = a.kind === 'group' ? 'Every kit is full.' : 'Nothing left behind.'; return { ok, msg: a.kind === 'group' ? `${a.total} ÷ ${a.size} = ${a.answer} kits.` : `${a.answer - 1} full crates, plus one more for the rest.` }; }
          f.bad();
          tableNote.textContent = left > 0 ? `${left} still on the table.` : left < 0 ? (a.kind === 'group' ? `The last kit is ${-left} short.` : `${Math.floor(-left / a.size)} ${Math.floor(-left / a.size) === 1 ? 'crate goes' : 'crates go'} empty.`) : '';
          if (a.kind === 'up' && v === a.answer - 1) return { ok, msg: `${v} crates hold ${used}. The last ${left} still need a crate.` };
          if (a.kind === 'up' && left < 0) return { ok, msg: `${v} crates is more than you need. Some would travel empty.` };
          return { ok, msg: `${v} × ${a.size} = ${used}, but there are ${a.total}.` };
        }
        if (a.kind === 'rem') {
          const rr = F[i][1].num(), ok = v === a.answer && rr === a.rem, left = a.total - v * m.G;
          deal(a, v, m.G, m.named ? m.names : null, ok ? 'ok' : 'bad'); pile(a, Math.max(0, left), ok ? 'ok' : 'bad'); tableNote.dataset.kind = ok ? 'ok' : 'bad';
          tableNote.textContent = left >= 0 ? `${left} left on the table.` : `The dispenser ran out ${-left} short.`;
          if (ok) { F[i].forEach((x) => x.lock()); return { ok, msg: `${a.total} ÷ ${m.G} = ${a.answer} remainder ${a.rem}.` }; }
          if (v === a.answer) { F[i][1].bad(); return { ok, msg: `${a.answer} each is right. Count what is left on the table again.` }; }
          F[i][0].bad();
          if (left >= m.G) return { ok, msg: `${left} are left on the table. That is enough to give everyone another one.` };
          if (left < 0) return { ok, msg: `${m.G} × ${v} = ${v * m.G}, which is more than ${a.total}.` };
          return { ok, msg: `${m.G} × ${v} = ${v * m.G}. Check the working.` };
        }
        if (a.kind === 'frac') {
          const p = parseNum(f.value);
          if (!p) return { ok: false, empty: true, msg: 'Type a fraction, for example 3/4.' };
          if (same(p, { value: a.n / a.d, n: a.n, d: a.d })) {
            const canon = fracStr(a.n, a.d), typed = f.value.replace(/\s+/g, '');
            f.lock(canon); deal(a, null, m.G, m.named ? m.names : null, 'ok');
            [...bins.querySelectorAll('b')].forEach((b) => { b.textContent = canon; });
            return { ok: true, msg: typed === canon ? `Each gets ${canon} of a bar.` : `${typed} is the same as ${canon} of a bar.` };
          }
          f.bad();
          if (same(p, { value: a.d / a.n, n: a.d, d: a.n })) return { ok: false, msg: `That is more than is on the table. ${a.rem} ${a.rem === 1 ? 'bar' : 'bars'} between ${m.G} people is less than one bar each.` };
          if (p.value >= 1) return { ok: false, msg: `There ${a.rem === 1 ? 'is' : 'are'} only ${a.rem} ${a.rem === 1 ? 'bar' : 'bars'} for ${m.G} people, so each share is less than one whole bar.` };
          return { ok: false, msg: `${m.G} shares of ${f.value} do not add up to ${a.rem} ${a.rem === 1 ? 'bar' : 'bars'}.` };
        }
        // mean
        const ok = checkNum(f.value, a.answer).ok, hidden = a.vals.includes(null);
        if (ok) { f.lock(); fill(bins, a.vals.map((x, k) => bin(`CREW ${k + 1}`, hidden ? (x ?? a.answer) : a.answer, 'ok'))); return { ok, msg: hidden ? `With ${fmt(a.answer)} the average is ${fmt(a.mean)}.` : `Pooled and shared: ${fmt(a.answer)} each.` }; }
        f.bad();
        if (!hidden) { const sum = a.vals.reduce((x, y) => x + y, 0); return { ok, msg: v === sum ? `${sum} is the whole pool. Share it between the ${a.vals.length} crews.` : `${a.vals.length} × ${fmt(v)} = ${fmt(v * a.vals.length)}, but the pool is ${sum}.` }; }
        const tot = a.vals.reduce((x, y) => x + (y ?? v), 0);
        return { ok, msg: `That makes ${fmt(tot)} in total, an average of ${fmt(tot / a.vals.length, 2)}. It has to be ${fmt(a.mean)}.` };
      },
      solve(i) {
        const a = m.asks[i];
        if (a.kind === 'rem') return [{ type: F[i][0].el, text: String(a.answer) }, { type: F[i][1].el, text: String(a.rem) }];
        return [{ type: F[i][0].el, text: typeof a.answer === 'number' ? fmt(a.answer) : a.answer }];
      },
    };
  },
};
