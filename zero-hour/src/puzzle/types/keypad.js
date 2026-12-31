// Terminal: ACCESS CONTROL. A door keypad whose code has to be worked out, one digit per clue, from the
// service note taped inside the panel. Each digit is checked as it is entered; right digits lock in.
// Spec params: { code?: '472' } fixed code (clues are generated to match it), { clues?: string[] } your own
// clue text per digit, { from?: ['m5.cooling', ...] } digits are the result values of other terminals.
// Skill: mixed arithmetic for the level (facts, tables, remainders, order of operations, equations).
import { h, math } from '../parts.js';
import { ord, resultDigit } from '../mathlite.js';

const an = (w) => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
const POLY = { 3: 'triangle', 4: 'rectangle', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' };

/** Clue makers per grade band. Each takes (digit, rng) and returns [clue, hint1, hint2, worked] or null when it cannot make that digit. */
const BANDS = [
  // grades 2 and 3
  [
    (d, r) => { if (d < 2) return null; const a = r.int(1, d - 1); return [`${a} + ${d - a}`, 'Count on from the bigger number.', `Start at ${Math.max(a, d - a)} and count on ${Math.min(a, d - a)}.`, `${a} + ${d - a} = ${d}`]; },
    (d, r) => { const b = r.int(2, 9); return [`${d + b} − ${b}`, `Count back ${b} from ${d + b}.`, `Or ask: ${b} plus what makes ${d + b}?`, `${d + b} − ${b} = ${d}`]; },
    (d) => (d >= 2 && d % 2 === 0 ? [`double ${d / 2}`, 'Double means add the number to itself.', `${d / 2} + ${d / 2} = ?`, `${d / 2} + ${d / 2} = ${d}`] : null),
    (d) => (d >= 1 ? [`half of ${2 * d}`, 'Half means split into two equal groups.', `What number doubled makes ${2 * d}?`, `${d} + ${d} = ${2 * d}, so half of ${2 * d} is ${d}`] : null),
    (d, r) => { if (d < 1) return null; const a = r.int(3, 9); return [`${a} + ? = ${a + d}`, `Count up from ${a} to ${a + d}.`, `Or take ${a} away from ${a + d}.`, `${a + d} − ${a} = ${d}`]; },
    (d, r) => { if (d < 1) return null; const o = r.int(0, 9); return [`the tens digit of ${d}${o}`, 'A two-digit number is made of tens and ones.', 'The tens digit is the one on the left. The ones digit is on the right.', `${d}${o} = ${d} tens + ${o} ones, so the digit is ${d}`]; },
  ],
  // grades 3 and 4
  [
    (d, r) => { if (d < 1) return null; const k = r.int(2, 9); return [`${d * k} ÷ ${k}`, `How many ${k}s make ${d * k}?`, `Skip count by ${k} until you reach ${d * k}.`, `${k} × ${d} = ${d * k}, so ${d * k} ÷ ${k} = ${d}`]; },
    (d, r) => { const pairs = []; for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) if ((a * b) % 10 === d && a * b >= 10) pairs.push([a, b]); if (!pairs.length) return null; const [a, b] = r.pick(pairs); return [`the ones digit of ${a} × ${b}`, `Work out ${a} × ${b} first.`, 'The ones digit is the last digit of the product.', `${a} × ${b} = ${a * b}, ones digit ${d}`]; },
    (d, r) => { const a = r.int(4, 9), b = r.int(3, 9), c = a + b - d; return c > 0 ? [`${a} + ${b} − ${c}`, 'Work from left to right.', `${a} + ${b} = ${a + b}. Now take away ${c}.`, `${a} + ${b} = ${a + b}, then ${a + b} − ${c} = ${d}`] : null; },
    (d, r) => { const pairs = []; for (let a = 3; a <= 9; a++) for (let b = a; b <= 9; b++) if (Math.floor((a * b) / 10) === d) pairs.push([a, b]); if (!pairs.length) return null; const [a, b] = r.pick(pairs); return [`the tens digit of ${a} × ${b}`, `Work out ${a} × ${b} first.`, 'The tens digit is the first digit of a two-digit product.', `${a} × ${b} = ${a * b}, tens digit ${d}`]; },
    (d) => (POLY[d] ? [`the number of sides on ${an(POLY[d])}`, `Picture ${an(POLY[d])} and count its edges.`, d === 4 ? 'A door is a rectangle.' : d === 8 ? 'A stop sign is an octagon.' : d === 6 ? 'A honeycomb cell is a hexagon.' : d === 5 ? 'Penta means five.' : 'Tri means three.', `A ${POLY[d]} has ${d} sides`] : null),
  ],
  // grades 4 and 5
  [
    (d, r) => { if (d < 1) return null; const k = r.int(6, 12); return [`${d * k} ÷ ${k}`, `How many ${k}s make ${d * k}?`, `${k} × ${d - 1 || 1} = ${k * (d - 1 || 1)}. Are you close?`, `${k} × ${d} = ${d * k}, so ${d * k} ÷ ${k} = ${d}`]; },
    (d, r) => { const k = r.int(Math.max(d + 1, 4), 12), q = r.int(3, 9); return [`the remainder of ${q * k + d} ÷ ${k}`, `Find the biggest multiple of ${k} that fits inside ${q * k + d}.`, `${k} × ${q} = ${q * k}. What is left over?`, `${q * k + d} = ${k} × ${q} + ${d}, remainder ${d}`]; },
    (d, r) => { const a = r.int(4, 9), b = r.int(4, 9), c = a * b - d; return [`${a} × ${b} − ${c}`, 'Multiply first, then subtract.', `${a} × ${b} = ${a * b}. Now take away ${c}.`, `${a} × ${b} = ${a * b}, then ${a * b} − ${c} = ${d}`]; },
    (d, r) => { const w = r.int(1, 9), hth = r.int(1, 9); return [`the tenths digit of ${w}.${d}${hth}`, 'Each place after the decimal point has a name.', 'The first digit after the point counts tenths. The second counts hundredths.', `${w}.${d}${hth}: ${w} ones, ${d} tenths, ${hth} hundredths`]; },
    (d, r) => { if (d < 1) return null; const up = r.bool(); const v = up ? `${d - 1}.${r.int(5, 9)}` : `${d}.${r.int(1, 4)}`; return [`${v} rounded to the nearest whole number`, 'Look at the tenths digit: 5 or more rounds up.', `${v} lies between ${up ? d - 1 : d} and ${up ? d : d + 1}. Which is nearer?`, `${v} rounds ${up ? 'up' : 'down'} to ${d}`]; },
    (d, r) => { if (d < 1) return null; const den = r.pick([3, 4, 5]); return [`1/${den} of ${den * d}`, `Split ${den * d} into ${den} equal parts.`, `${den * d} ÷ ${den} = ?`, `${den * d} ÷ ${den} = ${d}`]; },
    (d, r) => { const a = r.int(2, 5), b = r.int(2, 4), c = r.int(2, 9), t = a + b * c - d; return t > 0 ? [`${a} + ${b} × ${c} − ${t}`, 'Multiply before you add or subtract.', `${b} × ${c} = ${b * c}. Then ${a} + ${b * c} − ${t}.`, `${b} × ${c} = ${b * c}; ${a} + ${b * c} = ${a + b * c}; ${a + b * c} − ${t} = ${d}`] : null; },
  ],
  // grades 6 to 8
  [
    (d, r) => { const a = r.int(2, 9), b = r.int(1, 15); return [`x, where ${a}x + ${b} = ${a * d + b}`, `Undo the + ${b} first, on both sides.`, `${a}x = ${a * d}. Now divide by ${a}.`, `${a}x = ${a * d + b} − ${b} = ${a * d}, so x = ${d}`]; },
    (d, r) => { const k = r.int(3, 12); return [`−${k} + ${d + k}`, `Start at −${k} on the number line and move right.`, `${d + k} − ${k} = ?`, `−${k} + ${d + k} = ${d}`]; },
    (d, r) => { if (d < 1) return null; const p = r.pick([10, 20, 25, 50]); const n = (d * 100) / p; return [`${p}% of ${n}`, p === 10 ? 'Ten percent is one tenth.' : p === 50 ? 'Fifty percent is one half.' : p === 25 ? 'Twenty-five percent is one quarter.' : 'Twenty percent is one fifth.', `${n} ÷ ${100 / p} = ?`, `${p}% of ${n} = ${n} ÷ ${100 / p} = ${d}`]; },
    (d) => (d === 4 ? ['2^2', 'A power is repeated multiplication.', '2 × 2 = ?', '2^2 = 2 × 2 = 4'] : d === 8 ? ['2^3', 'A power is repeated multiplication.', '2 × 2 × 2 = ?', '2^3 = 2 × 2 × 2 = 8'] : d === 9 ? ['3^2', 'A power is repeated multiplication.', '3 × 3 = ?', '3^2 = 3 × 3 = 9'] : d === 1 ? ['5^0', 'Each step down in the power divides by 5.', '5^2 = 25, 5^1 = 5, so 5^0 = 5 ÷ 5.', '5^0 = 5 ÷ 5 = 1'] : null),
    (d) => (d >= 2 ? [`the square root of ${d * d}`, 'Which number times itself gives this?', `${d - 1} × ${d - 1} = ${(d - 1) * (d - 1)}. Try one bigger.`, `${d} × ${d} = ${d * d}, so the square root is ${d}`] : null),
    (d, r) => { if (d < 1) return null; const k = r.int(2, 9); return [`(−${d * k}) ÷ (−${k})`, 'A negative divided by a negative is positive.', `${d * k} ÷ ${k} = ?`, `(−${d * k}) ÷ (−${k}) = ${d}`]; },
    (d) => (d >= 2 ? [`the mean of ${d - 2}, ${d + 1} and ${d + 1}`, 'Mean: add them up, then divide by how many there are.', `${d - 2} + ${d + 1} + ${d + 1} = ${3 * d}. Divide by 3.`, `${3 * d} ÷ 3 = ${d}`] : null),
  ],
];

const bandFor = (level) => (level <= 2 ? [0] : level === 3 ? [0, 1] : level === 4 ? [1, 2] : level === 5 ? [2] : level <= 7 ? [2, 3] : [3]);

function clueFor(d, level, r, used) {
  const makers = r.shuffle(bandFor(level).flatMap((b) => BANDS[b].map((fn, i) => ({ fn, key: b * 10 + i }))));
  for (const pass of [true, false]) for (const mk of makers) {
    if (pass && used.has(mk.key)) continue;
    const c = mk.fn(d, r);
    if (c) { used.add(mk.key); return c; }
  }
  return [`${d} + 0`, 'Adding zero changes nothing.', `${d} + 0 = ?`, `${d} + 0 = ${d}`];
}

export default {
  type: 'keypad',
  title: 'Door Access Keypad',
  system: 'ACCESS CONTROL',
  skills: ['mul.mixed', 'div.facts', 'ops.order', 'add.facts', /^mul/],

  generate({ rng: r, level, spec }) {
    const from = Array.isArray(spec.from) && spec.from.length ? spec.from.slice(0, 4) : null;
    const n = from ? from.length : spec.code ? String(spec.code).length : level <= 3 ? 3 : 4;
    const code = from ? null : spec.code ? String(spec.code).replace(/\D/g, '').split('').map(Number) : Array.from({ length: n }, (_, i) => r.int(i === 0 ? 1 : 0, 9));
    const used = new Set();
    const digits = Array.from({ length: n }, (_, i) => {
      if (from) {
        const name = String(from[i]).split('.').pop().toUpperCase();
        return { d: null, from: from[i], clue: `the result value shown by ${name}`, hints: [`Bring the ${name} system online. Its screen shows a result value when it is done.`, 'LINK logs every result value. Solve that system and come back.'], explain: [`The ${name} terminal reports this digit when it comes online.`] };
      }
      const custom = spec.clues?.[i];
      const c = clueFor(code[i], level, r, used);
      return custom ? { d: code[i], clue: String(custom), hints: ['Read the clue again, slowly.', 'The answer is a single digit, 0 to 9.'], explain: [`The ${ord(i + 1)} digit is ${code[i]}.`] } : { d: code[i], clue: c[0], hints: [c[1], c[2]], explain: [c[3]] };
    });
    return {
      briefing: from ? 'The core door wants a code built from the three subsystems. Each one shows its result value when it comes online.'
        : 'The lock still has power, and whoever serviced it left the code as a set of sums. Work out one digit at a time.',
      steps: digits.map((g, i) => ({ label: `${ord(i + 1)} digit`, go: 'ENTER', answer: g.d == null ? '?' : String(g.d), answerType: 'int',
        prompt: `${ord(i + 1)} digit: ${g.clue}. Key it in.`, hints: g.hints, explain: g.explain })),
      digits, from,
      online: ['CODE ACCEPTED', 'BOLTS RETRACTED', 'DOOR UNLOCKED'], done: 'Code accepted. The door is open.',
      result: code ? resultDigit(code[code.length - 1] || code[0]) : null,
    };
  },

  mount(host, m, api) {
    let step = 0;
    const entry = m.digits.map(() => '');
    const slots = m.digits.map((_, i) => h('span', { class: 'zp-kp-slot', data: { state: 'todo' } }, h('b', null, ''), h('i', null, String(i + 1))));
    const rows = m.digits.map((g, i) => h('li', { data: { state: 'todo' } }, h('span', { class: 'zp-kp-ix' }, ord(i + 1)), h('span', { class: 'zp-kp-clue' }, math(g.clue)), h('b', { class: 'zp-kp-got' }, '')));
    const paint = () => {
      m.digits.forEach((_, i) => {
        const st = i < step ? 'done' : i === step ? 'now' : 'todo';
        slots[i].dataset.state = st; rows[i].dataset.state = st;
        slots[i].firstChild.textContent = entry[i] || (st === 'now' ? '' : '·');
        rows[i].lastChild.textContent = st === 'done' ? entry[i] : '';
      });
    };
    const pad = {
      el: null,
      focus() { pad.el.focus({ preventScroll: true }); },
      key(e) {
        const k = e.key;
        if (k >= '0' && k <= '9' && k.length === 1) { if (!e.repeat) { entry[step] = k; display.classList.remove('bad'); paint(); api.sfx('key'); } return true; }
        if (k === 'Backspace' || k === 'Delete') { entry[step] = ''; paint(); return true; }
        return false;
      },
    };
    const display = h('div', { class: 'zp-kp-display', tabindex: '0', role: 'textbox', 'aria-label': 'door code entry' }, slots);
    display.__zp = pad; pad.el = display;
    const keyBtn = (label, fn, cls = '') => h('button', { class: 'zp-kp-key ' + cls, type: 'button', tabindex: '-1', onclick: () => { fn(); pad.focus(); } }, label);
    const press = (d) => () => pad.key({ key: String(d) });
    const keys = h('div', { class: 'zp-kp-keys' },
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => keyBtn(String(d), press(d))),
      keyBtn('CLR', () => pad.key({ key: 'Delete' }), 'fn'), keyBtn('0', press(0)), keyBtn('ENT', () => api.submit(), 'fn go'));
    const device = h('div', { class: 'zp-kp-dev' }, h('div', { class: 'zp-kp-led' }, h('i'), h('span', null, 'LOCKED')), display, keys);
    const note = h('div', { class: 'zp-note zp-kp-note' },
      h('div', { class: 'zp-note-head' }, m.from ? 'CORE DOOR: CODE SOURCE' : 'DOOR CODE: WORK IT OUT'),
      h('ol', { class: 'zp-kp-clues' }, rows),
      h('div', { class: 'zp-note-foot' }, m.from ? 'One digit from each subsystem, in this order.' : 'New code every night. If you can do the sums, you are staff.  T.O.'));
    host.append(h('div', { class: 'zp-kp' }, device, note));
    paint();

    return {
      enter(i) { step = i; paint(); },
      primary: () => pad,
      check(i) {
        const g = m.digits[i];
        if (entry[i] === '') return { ok: false, empty: true, msg: 'Key in a digit first.' };
        let want = g.d;
        if (g.from) { want = api.G.flags?.get(`terminal.${g.from}.result`, null); if (want == null) return { ok: false, empty: true, msg: 'That system is still offline. Bring it online to read its result value.' }; }
        if (Number(entry[i]) === Number(want)) {
          if (i === m.digits.length - 1) { device.dataset.open = '1'; device.querySelector('.zp-kp-led span').textContent = 'OPEN'; }
          return { ok: true, msg: `${ord(i + 1)} digit is ${entry[i]}.` };
        }
        const was = entry[i]; entry[i] = ''; paint();
        display.classList.remove('bad'); void display.offsetWidth; display.classList.add('bad');
        return { ok: false, msg: `Not ${was}. Work the clue through again.` };
      },
      solve(i) { const g = m.digits[i]; const d = g.from ? api.G.flags?.get(`terminal.${g.from}.result`, 0) : g.d; return [{ type: display, text: String(d) }]; },
    };
  },
};
