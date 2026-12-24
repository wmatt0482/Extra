// Terminal: SWITCHGEAR. A numbered breaker bank restarts in a pattern. The first few breakers are already
// closed: find the rule and close the next ones (click them, or type a breaker number and press Enter).
// Two patterns, then (from level 4) "which breaker is the nth?" typed.
// Spec params: none. Skill: number patterns and sequences, towards nth-term rules.
import { h, field, list } from '../parts.js';
import { checkNum, ord, resultDigit } from '../mathlite.js';

/** Build a pattern: { terms: number[] (shown + hidden), shown, rule, hints, explain }. */
function arithmetic(a, d, shown, next) {
  const terms = Array.from({ length: shown + next }, (_, i) => a + i * d);
  const word = d > 0 ? `add ${d}` : `subtract ${-d}`;
  return { terms, shown, a, d, rule: `${word} each time`,
    hints: ['Look at the gap between one breaker number and the next.', `Each jump is the same size: ${Math.abs(d)}.`, `The rule is "${word}". ${terms[shown - 1]} ${d > 0 ? '+' : '−'} ${Math.abs(d)} = ?`],
    explain: [`Each number is the one before ${d > 0 ? 'plus' : 'minus'} ${Math.abs(d)}`, `${terms.slice(shown - 1).join(' → ')}`] };
}
function custom(terms, shown, rule, hints) { return { terms, shown, rule, hints, explain: [`Rule: ${rule}`, terms.slice(Math.max(0, shown - 1)).join(' → ')] }; }
const grow = (a, g0, n) => { const t = [a]; for (let i = 0; i < n - 1; i++) t.push(t[i] + g0 + i); return t; };

function patternA(L, r) {
  if (L <= 1) return arithmetic(r.pick([1, 2]), 2, 4, 2);
  if (L === 2) { const d = r.pick([5, 3]); return arithmetic(d === 5 ? r.pick([5, 1, 2, 3]) : r.int(1, 6), d, 4, 2); }
  if (L === 3) return arithmetic(r.int(1, 6), r.pick([3, 4]), 4, 2);
  if (L <= 5) { const d = r.int(6, 9); return arithmetic(r.int(1, Math.min(9, 60 - 6 * d)), d, 4, 3); }
  if (L <= 7) { const d = r.int(4, 8); return arithmetic(r.int(2, Math.min(11, 60 - 6 * d)), d, 4, 3); }
  const d = -r.int(4, 8); return arithmetic(r.int(55, 60), d, 4, 3);
}
function patternB(L, r) {
  if (L <= 1) { const a = r.int(12, 20); return arithmetic(a, -1, 4, 2); }
  if (L === 2) return r.bool() ? arithmetic(30, -5, 3, 2) : arithmetic(r.int(20, 30), -2, 4, 2);
  if (L === 3) { const t = grow(r.int(1, 3), 1, 6); return custom(t, 4, 'the jump grows by 1 each time', ['The jumps are not all the same size here. Write down each jump.', `The jumps go ${t[1] - t[0]}, ${t[2] - t[1]}, ${t[3] - t[2]}. What comes next?`, `Next jump is ${t[4] - t[3]}: ${t[3]} + ${t[4] - t[3]} = ?`]); }
  if (L <= 5) {
    if (r.bool()) { const a = r.pick([1, 3]); const t = [a, a * 2, a * 4, a * 8, a * 16, a * 32].filter((x) => x <= 60); return custom(t, t.length - 2, 'double each time', ['Adding the same number does not work here. Try multiplying.', `${t[0]} → ${t[1]} → ${t[2]}: each one is twice the last.`, `${t[t.length - 3]} × 2 = ?`]); }
    const t = grow(r.int(1, 4), 2, 7); return custom(t, 4, 'the jump grows by 1 each time', ['The jumps are not all the same size. Write down each jump.', `The jumps go ${t[1] - t[0]}, ${t[2] - t[1]}, ${t[3] - t[2]}. What comes next?`, `Next jump is ${t[4] - t[3]}: ${t[3]} + ${t[4] - t[3]} = ?`]);
  }
  if (L <= 7) {
    if (r.bool()) { const t = [1, 4, 9, 16, 25, 36, 49]; return custom(t, 4, 'square numbers: 1×1, 2×2, 3×3 ...', ['Think about multiplying a number by itself.', '1 = 1×1, 4 = 2×2, 9 = 3×3, 16 = 4×4.', 'Next is 5×5.']); }
    const t = [1, 3, 6, 10, 15, 21, 28]; return custom(t, 4, 'triangle numbers: the jump grows by 1 each time', ['Write down each jump.', 'The jumps go 2, 3, 4. What comes next?', '10 + 5 = ?']);
  }
  const k = r.int(0, 2);
  if (k === 0) { const a = r.pick([1, 2]); const t = [a, a + 1]; while (t.length < 8) t.push(t[t.length - 1] + t[t.length - 2]); const u = t.filter((x) => x <= 60); return custom(u, u.length - 3, 'each number is the sum of the two before it', ['Adding the same number does not work here.', 'Try adding two neighbours together.', `${u[u.length - 5]} + ${u[u.length - 4]} = ?`]); }
  if (k === 1) { const t = [2, 5, 10, 17, 26, 37, 50]; return custom(t, 4, 'square the position, then add 1', ['Write down each jump: they grow by the same amount.', 'The jumps go 3, 5, 7. What comes next?', 'Or: 1×1 + 1, 2×2 + 1, 3×3 + 1 ...']); }
  const a = r.int(3, 6); const t = [a]; for (let i = 1; i < 8; i++) t.push(t[i - 1] + (i % 2 ? 5 : -2));
  return custom(t, 5, 'add 5, then subtract 2, and repeat', ['Two different moves take turns here.', `Up ${t[1] - t[0]}, down ${t[1] - t[2]}, up ${t[3] - t[2]} ...`, 'The next move is up 5.']);
}

export default {
  type: 'sequence',
  title: 'Breaker Restart Sequence',
  system: 'SWITCHGEAR',
  skills: ['alg.sequences', /^alg/],

  generate({ rng: r, level: L }) {
    const A = patternA(L, r), B = patternB(L, r);
    const size = L <= 3 ? 30 : 60;
    for (const p of [A, B]) p.terms = p.terms.filter((x) => x >= 1 && x <= size);
    const part = (p, name) => ({
      label: `Pattern ${name}`, go: 'CLOSE BREAKERS', answer: p.terms.slice(p.shown).join(','), answerText: p.terms.slice(p.shown).join(', '), answerType: 'text',
      prompt: `Bank ${name} closed breakers ${p.terms.slice(0, p.shown).join(', ')} in that order. Close the next ${p.terms.length - p.shown === 1 ? 'one' : p.terms.length - p.shown} in the pattern.`,
      hints: p.hints, explain: p.explain,
    });
    const steps = [part(A, 'A'), part(B, 'B')];
    let nth = null;
    if (L >= 4) {
      const n = L <= 5 ? 10 : L <= 7 ? 20 : 12;
      const val = A.a + (n - 1) * A.d;
      nth = { n, val };
      steps.push({
        label: `Find the ${ord(n)}`, go: 'CONFIRM', answer: String(val), answerType: 'int',
        prompt: `Back to pattern A (${A.terms.slice(0, 4).join(', ')} ...). If the bank were long enough, which number would be ${ord(n)} in the pattern?`,
        hints: [`From the 1st to the ${ord(n)} there are ${n - 1} jumps.`, `Each jump is ${A.d > 0 ? '+' : '−'}${Math.abs(A.d)}. So ${n - 1} jumps change the number by ${(n - 1) * Math.abs(A.d)}.`, `${A.a} ${A.d > 0 ? '+' : '−'} ${(n - 1) * Math.abs(A.d)} = ?`],
        explain: [`${n - 1} jumps of ${Math.abs(A.d)} = ${(n - 1) * Math.abs(A.d)}`, `${A.a} ${A.d > 0 ? '+' : '−'} ${(n - 1) * Math.abs(A.d)} = ${val}`, `Rule: number = ${A.a - A.d} ${A.d > 0 ? '+' : '−'} ${Math.abs(A.d)} × position`],
      });
    }
    return {
      briefing: 'The switchgear restarts its breakers in a fixed pattern, and it stalled part way. Work out the rule and close the next breakers yourself.',
      steps, A, B, size, nth,
      online: [`PATTERN A  ${A.rule.toUpperCase()}`, `PATTERN B  ${B.rule.toUpperCase().slice(0, 36)}`, 'BUS ENERGIZED'], done: 'Restart sequence complete.',
      result: resultDigit(A.terms[A.terms.length - 1]),
    };
  },

  mount(host, m, api) {
    let step = 0, pat = m.A, cursor = 1;
    const on = new Set();
    const cells = new Map();
    const strip = h('div', { class: 'zp-sq-strip' });
    const addr = field({ id: 'addr', label: 'BREAKER NO.', kind: 'int', max: 2, width: 3, placeholder: '··' });
    const fNth = field({ id: 'nth', label: m.nth ? `${ord(m.nth.n)} NUMBER` : '', kind: 'int', max: 4, width: 4, big: true, neg: true });
    const nthBox = h('div', { class: 'zp-sq-nth', hidden: true }, fNth.el);
    const baseKey = addr.key;
    addr.key = (e) => {
      if (e.key === 'Enter' && !addr.empty) { if (!e.repeat) { toggle(Number(addr.value)); addr.clear(true); } return true; }
      return baseKey(e);
    };
    const grid = h('div', { class: 'zp-sq-grid', style: { '--cols': 10 }, role: 'group', 'aria-label': 'breaker bank' });
    for (let n = 1; n <= m.size; n++) {
      const b = h('button', { class: 'zp-brk', type: 'button', tabindex: n === 1 ? '0' : '-1', data: { n, state: 'open' }, 'aria-pressed': 'false', 'aria-label': `breaker ${n}`, onclick: () => { toggle(n); focusCell(n); } }, h('i', { 'aria-hidden': 'true' }), h('b', null, String(n)), h('em'));
      b.__zp = { key(e) {
        const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 }[e.key];
        if (d) { const to = n + d; if (to >= 1 && to <= m.size) focusCell(to); return true; }
        if (e.key === ' ') { if (!e.repeat) toggle(n); return true; }
        if (e.key === 'Enter') { if (!e.repeat) api.submit(); return true; }
        if (/^\d$/.test(e.key)) { addr.focus(); return addr.key(e); }
        return false;
      } };
      cells.set(n, b); grid.append(b);
    }
    function focusCell(n) { cells.get(cursor).tabIndex = -1; cursor = n; const c = cells.get(n); c.tabIndex = 0; c.focus({ preventScroll: true }); }
    function setState(n, state, tag) { const c = cells.get(n); c.dataset.state = state; c.lastChild.textContent = tag || ''; c.setAttribute('aria-pressed', state === 'open' ? 'false' : 'true'); }
    function toggle(n) {
      if (step > 1 || !cells.has(n)) { if (step <= 1) api.status('info', `There is no breaker ${n} on this bank.`); return; }
      const st = cells.get(n).dataset.state;
      if (st === 'given' || st === 'ok') return;
      if (on.has(n)) { on.delete(n); setState(n, 'open'); } else { on.add(n); setState(n, 'on'); }
      api.sfx('toggle'); api.status('idle', ''); drawStrip();
    }
    function drawStrip() {
      const shown = pat.terms.slice(0, pat.shown), need = pat.terms.length - pat.shown;
      const got = [...cells.values()].filter((c) => c.dataset.state === 'ok').map((c) => +c.dataset.n);
      const mine = [...on].sort((a, b) => (pat.terms[1] > pat.terms[0] ? a - b : b - a));
      const all = [...got.sort((a, b) => pat.terms.indexOf(a) - pat.terms.indexOf(b)), ...mine];
      strip.replaceChildren(h('span', { class: 'zp-cap' }, step > 1 ? 'Pattern A' : `Pattern ${step === 0 ? 'A' : 'B'}`),
        ...shown.map((v) => h('b', { class: 'given' }, String(v))),
        ...Array.from({ length: Math.max(need, all.length) }, (_, i) => h('b', { class: all[i] == null ? 'blank' : got.includes(all[i]) ? 'ok' : 'mine' }, all[i] == null ? '?' : String(all[i]))));
    }
    function load(p) {
      pat = p; on.clear();
      for (let n = 1; n <= m.size; n++) setState(n, 'open');
      p.terms.slice(0, p.shown).forEach((v, i) => setState(v, 'given', ord(i + 1)));
      drawStrip();
    }
    host.append(h('div', { class: 'zp-sq' }, h('div', { class: 'zp-sq-top' }, strip, h('div', { class: 'zp-sq-side' }, addr.el, nthBox)), grid));
    load(m.A);

    return {
      enter(i) {
        step = i;
        if (i === 1) load(m.B);
        if (i === 2) { load(m.A); m.A.terms.slice(m.A.shown).forEach((v) => setState(v, 'ok')); drawStrip(); nthBox.hidden = false; addr.enable(false); for (const c of cells.values()) c.disabled = true; }
      },
      primary: () => (step === 2 ? fNth : addr),
      check(i) {
        if (i === 2) {
          if (fNth.empty) return { ok: false, empty: true, msg: 'Type the breaker number first.' };
          const ok = checkNum(fNth.value, m.nth.val).ok;
          if (ok) { fNth.lock(); return { ok, msg: `The ${ord(m.nth.n)} number is ${m.nth.val}.` }; }
          fNth.bad();
          if (fNth.num() === m.A.a + m.nth.n * m.A.d) return { ok, msg: `One jump too many. From the 1st to the ${ord(m.nth.n)} there are only ${m.nth.n - 1} jumps.` };
          return { ok, msg: `Not ${fNth.value}. Count the jumps from the 1st number, not the numbers.` };
        }
        if (!addr.empty) { toggle(Number(addr.value)); addr.clear(true); }
        if (!on.size) return { ok: false, empty: true, msg: 'Close at least one breaker first. Click it, or type its number and press Enter.' };
        const want = new Set(pat.terms.slice(pat.shown)), wrong = [...on].filter((n) => !want.has(n));
        for (const n of [...on]) { if (want.has(n)) setState(n, 'ok'); else { setState(n, 'trip'); const c = cells.get(n); setTimeout(() => { if (c.dataset.state === 'trip') setState(n, 'open'); }, 700); } on.delete(n); }
        const left = [...want].filter((n) => cells.get(n).dataset.state !== 'ok');
        drawStrip();
        if (wrong.length) return { ok: false, msg: `Breaker${wrong.length > 1 ? 's' : ''} ${list(wrong.map(String))} tripped straight back out: ${wrong.length > 1 ? 'they do' : 'it does'} not fit the pattern.` };
        if (left.length) return { ok: false, close: true, msg: `Right so far. ${left.length === 1 ? 'One more breaker' : left.length + ' more breakers'} to close.` };
        return { ok: true, msg: `Pattern holds: ${pat.rule}.` };
      },
      solve(i) {
        if (i === 2) return [{ type: fNth.el, text: String(m.nth.val) }];
        const todo = pat.terms.slice(pat.shown).filter((n) => cells.get(n).dataset.state !== 'ok' && !on.has(n));
        return todo.map((n, k) => (k % 2 ? { type: addr.el, text: String(n), enter: true } : { click: cells.get(n) }));
      },
    };
  },
};
