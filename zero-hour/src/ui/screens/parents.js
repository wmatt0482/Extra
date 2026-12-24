// Parents' learning report (stream UI): what G.math.report() knows, in plain language. Accuracy and mastery by
// strand and skill, time on task, the problems missed most, and what to practise next. It sits behind a
// grown-up gate (a typed sum), and nothing in it leaves the device.
import { el } from '../../core/util.js';
import { frame, hints, caps, button, icon, fill, pct, duration, ago } from '../dom.js';
import { report, prefs } from '../data.js';
import { meter, columns } from '../charts.js';

let unlocked = false;          // stays open until the page is reloaded

const STATUS = { mastered: ['Mastered', 'check', 'good'], learning: ['Learning', 'chevron', ''], practice: ['Needs practice', 'warning', 'warn'], new: ['Not started', '', 'none'] };

/** The last `n` calendar days ending today, joined with whatever day rows the engine reported. */
function lastDays(days, n = 14) {
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const by = new Map();
  let parsed = 0;
  for (const d of days) {
    const t = typeof d.date === 'number' ? new Date(d.date) : /^\d{4}-\d\d-\d\d/.test(d.date) ? new Date(d.date.slice(0, 10) + 'T12:00:00') : null;
    if (t && !Number.isNaN(+t)) { by.set(key(t), d); parsed++; }
  }
  if (!parsed && days.length) return days.slice(-n).map((d, i) => ({ label: String(d.date || i + 1).slice(-2), long: String(d.date || 'Day ' + (i + 1)), a: d.correct, b: d.missed }));
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const d = by.get(key(t));
    out.push({ label: String(t.getDate()), long: i === 0 ? 'Today' : t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), a: d?.correct || 0, b: d?.missed || 0 });
  }
  return out;
}

/** One honest paragraph about how things are going. */
function headline(name, r) {
  const t = r.totals;
  if (!t.attempts) return `${name} has not answered any problems yet. The report fills in as they play: every problem on the LINK wrist computer and every repair terminal counts.`;
  const seen = r.strands.filter((s) => s.attempts >= 5 && s.accuracy != null).sort((a, b) => b.accuracy - a.accuracy);
  const parts = [`${name} has answered ${t.attempts} problem${t.attempts === 1 ? '' : 's'}${t.days > 1 ? ` across ${t.days} days` : ''} and got ${pct(t.accuracy)} right on the first try.`];
  if (seen.length >= 2 && seen[0].accuracy - seen[seen.length - 1].accuracy >= 0.08) parts.push(`Strongest area so far: ${seen[0].name.toLowerCase()} (${pct(seen[0].accuracy)}). Most room to grow: ${seen[seen.length - 1].name.toLowerCase()} (${pct(seen[seen.length - 1].accuracy)}).`);
  else if (seen.length) parts.push('Results are even across the areas tried so far.');
  if (t.attempts < 30) parts.push('That is still a small sample, so treat the percentages as a first impression.');
  return parts.join(' ');
}

function gate(onPass) {
  const a = 12 + Math.floor(Math.random() * 8), b = 6 + Math.floor(Math.random() * 4);
  const input = el('input', { class: 'zh-input', type: 'text', inputmode: 'numeric', maxlength: 4, 'aria-label': `What is ${a} times ${b}?`, autocomplete: 'off', style: { width: '7em', textAlign: 'center' }, 'data-autofocus': '' });
  const msg = el('div', { class: 'zh-caps', 'aria-live': 'polite', style: { minHeight: '1.2em' } });
  const check = () => { if (+input.value.trim() === a * b) onPass(); else { msg.textContent = 'Not quite. Check the sum and try again.'; msg.classList.add('amber'); input.select(); } };
  input.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); check(); } });
  return el('div', { class: 'zh-gate' },
    caps('For grown-ups', 'amber'),
    el('h2', { class: 'zh-h2' }, 'Learning report'),
    el('p', { class: 'zh-p' }, 'This area shows learning progress and lets you reset it. To open it, type the answer.'),
    el('div', { class: 'zh-gate-sum' }, el('span', { class: 'zh-num' }, `${a} \u00d7 ${b} =`), input, button('Open', check, 'primary')),
    msg);
}

function tile(label, value, sub) { return el('div', { class: 'zh-tile' }, el('div', { class: 'l' }, label), el('div', { class: 'v' }, value), sub ? el('div', { class: 's' }, sub) : null); }
function statusChip(s) { const [label, ic, cls] = STATUS[s] || STATUS.learning; return el('span', { class: 'zh-status ' + cls }, ic ? icon(ic) : el('i', { class: 'dash' }), label); }

/** The closing notes: how the numbers are counted, and where the data lives. */
function howTo() {
  return el('section', { class: 'zh-card2 plain' }, el('h3', null, 'How to read this'),
    el('p', { class: 'zh-p' }, 'Accuracy counts the first answer to each problem. A miss costs nothing in the game: the LINK shows a hint and the player tries again, and hints are free. Fighting well or badly never changes these numbers, and the combat difficulty setting does not change the math.'),
    el('p', { class: 'zh-p' }, 'Everything here is stored in this browser on this device. There are no accounts and nothing is sent anywhere. Clearing the browser\u2019s site data removes it.'));
}

function dashboard(r, name) {
  const t = r.totals;
  const out = [el('p', { class: 'zh-lede' }, headline(name, r))];
  if (!t.attempts) {
    // nothing answered yet: say where the game will start, and how to read the page once there is something on it
    const first = r.next.slice(0, 4);
    if (first.length) out.push(el('section', { class: 'zh-card2' }, el('h3', null, 'Where the game will start'), el('p', { class: 'sub' }, 'The first problems come from these skills. The level then moves by itself.'),
      el('ol', { class: 'zh-next' }, first.map((n, i) => el('li', null, el('span', { class: 'i' }, String(i + 1)), el('div', null, el('b', null, n.name), n.reason ? el('span', null, n.reason) : null))))));
    out.push(howTo());
    return out;
  }
  out.push(el('div', { class: 'zh-tiles' },
    tile('Problems answered', String(t.attempts), `${t.correct} right on the first try`),
    tile('First-try accuracy', pct(t.accuracy), t.hints ? `${t.hints} hint${t.hints === 1 ? '' : 's'} used` : 'Hints never count against it'),
    tile('Time on math', duration(t.timeMs), t.attempts ? `About ${duration(t.timeMs / t.attempts)} a problem` : ''),
    tile('Skills mastered', `${t.mastered} of ${t.skillsTotal}`, `${t.skillsSeen} tried so far`)));

  // accuracy by strand: one meter per strand, one hue, the figure at the end
  const strands = r.strands.filter((s) => s.attempts > 0).sort((a, b) => b.attempts - a.attempts);
  const strandCard = el('section', { class: 'zh-card2' }, el('h3', null, 'Accuracy by area'), el('p', { class: 'sub' }, 'Share of problems answered right on the first try.'),
    el('div', { class: 'zh-meterlist' }, strands.map((s) => { const m = s.skills.filter((k) => k.status === 'mastered').length; return el('div', { class: 'r' },
      el('div', { class: 'n' }, s.name, el('small', null, `${s.attempts} answered \u00b7 ${m} of ${s.skills.length} skill${s.skills.length === 1 ? '' : 's'} mastered`)),
      meter(s.accuracy, { label: `${s.name}: ${pct(s.accuracy)}` }), el('div', { class: 'f' }, pct(s.accuracy))); })));

  // activity: stacked columns with a table twin
  const days = lastDays(r.days);
  const names = ['Right first try', 'Needed another go'];
  const chart = columns(days, { names });
  const tableWrap = el('div', { class: 'zh-scroll', hidden: true, style: { maxHeight: '15em' } }, chart.table);
  const flip = el('button', { class: 'zh-link', type: 'button', 'aria-pressed': 'false' }, 'Show as table');
  flip.addEventListener('click', () => { const on = tableWrap.hidden; tableWrap.hidden = !on; chart.root.hidden = on; flip.textContent = on ? 'Show as chart' : 'Show as table'; flip.setAttribute('aria-pressed', on); });
  const dayCard = el('section', { class: 'zh-card2' }, el('div', { class: 'hd' }, el('h3', null, 'Practice in the last 14 days'), flip), el('p', { class: 'sub' }, 'Problems answered each day.'),
    days.some((d) => d.a + d.b > 0) ? [chart.root, tableWrap] : el('p', { class: 'zh-p' }, 'No problems answered in the last two weeks.'));
  out.push(el('div', { class: 'zh-two' }, strandCard, dayCard));

  // skills table
  const rows = [];
  for (const s of r.strands) {
    // skills with answers get a row each; the rest of the strand is one line, so 70 skills stay readable
    const tried = s.skills.filter((k) => k.attempts > 0).sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0)), rest = s.skills.length - tried.length;
    rows.push(el('tr', { class: 'grp' }, el('th', { colspan: 6, scope: 'colgroup' }, s.name)));
    for (const k of tried) rows.push(el('tr', null,
      el('td', null, k.name), el('td', { class: 'num' }, k.grade != null ? String(k.grade) : ''), el('td', { class: 'num' }, k.level != null ? `${Math.round(k.level)} / 10` : ''),
      el('td', null, el('div', { class: 'bar' }, meter(k.accuracy, { height: 6 }), el('span', null, pct(k.accuracy)))),
      el('td', { class: 'num' }, String(k.attempts)), el('td', null, statusChip(k.status))));
    if (rest) rows.push(el('tr', { class: 'more' }, el('td', { colspan: 6 }, tried.length ? `${rest} more ${rest === 1 ? 'skill' : 'skills'} not started yet` : `Not started yet (${rest} ${rest === 1 ? 'skill' : 'skills'})`)));
  }
  out.push(el('section', { class: 'zh-card2' }, el('h3', null, 'Every skill'), el('p', { class: 'sub' }, 'Level is where the game currently sets problems for that skill, from 1 (easiest) to 10. A skill counts as mastered after steady right answers at its target level.'),
    el('table', { class: 'zh-table skills' }, el('thead', null, el('tr', null, ['Skill', 'Grade', 'Level', 'First-try accuracy', 'Answered', 'Status'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', null, rows))));

  const missed = el('section', { class: 'zh-card2' }, el('h3', null, 'Missed most often'), el('p', { class: 'sub' }, 'The game brings these back later, in the same session and on later days.'),
    r.missed.length ? el('table', { class: 'zh-table' }, el('thead', null, el('tr', null, ['Problem', 'Answer', 'Missed'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', null, r.missed.slice(0, 8).map((m) => el('tr', null, el('td', null, m.prompt, m.skill ? el('small', null, m.skill) : null), el('td', { class: 'num' }, m.answer + (m.unit ? ' ' + m.unit : '')), el('td', { class: 'num' }, m.misses + '\u00d7')))))
      : el('p', { class: 'zh-p' }, 'Nothing has been missed more than once.'));
  const fallback = r.skills.filter((k) => k.status === 'practice').slice(0, 4).map((k) => ({ name: k.name, reason: `${pct(k.accuracy)} right over ${k.attempts} tries.` }));
  const nextList = r.next.length ? r.next : fallback;
  const next = el('section', { class: 'zh-card2' }, el('h3', null, 'What to practise next'), el('p', { class: 'sub' }, 'Ten quiet minutes on one of these will show up in the game.'),
    nextList.length ? el('ol', { class: 'zh-next' }, nextList.slice(0, 5).map((n, i) => el('li', null, el('span', { class: 'i' }, String(i + 1)), el('div', null, el('b', null, n.name), n.reason ? el('span', null, n.reason) : null))))
      : el('p', { class: 'zh-p' }, 'Nothing stands out yet. Keep playing and this list will fill in.'));
  out.push(el('div', { class: 'zh-two' }, missed, next));

  out.push(howTo());
  return out;
}

export default {
  id: 'parents',
  available: (G) => !!G.math?.report,
  build({ G, ui }) {
    const body = el('div', { class: 'zh-scroll zh-report', tabindex: '-1' });
    const actions = el('div', { class: 'zh-actions' });
    const sideInfo = el('div', { class: 'zh-head-side' });
    const f = frame({ crumb: 'Zero Hour \u00a0/\u00a0 Parents', title: 'Learning report', side: sideInfo, body, foot: hints([['Esc', 'Back', () => ui.close()], [['PgUp', 'PgDn'], 'Scroll']]) });
    f.foot.append(actions);

    function paint() {
      const profile = G.save.active();
      const name = profile?.name || 'This player';
      if (!unlocked) { fill(sideInfo); fill(actions); fill(body, gate(() => { unlocked = true; paint(); body.focus({ preventScroll: true }); })); return; }
      let r = null;
      try { r = report(G); } catch (e) { console.warn('[ui] learning report unavailable', e); }
      const pf = prefs(G);
      fill(sideInfo, caps(name, 'amber'), caps(`Grade ${pf.mathGrade}${pf.mathAuto ? ' \u00b7 adapts automatically' : ''}${r?.totals.lastPlayed ? ' \u00b7 last played ' + ago(r.totals.lastPlayed).toLowerCase() : ''}`));
      fill(body, r ? dashboard(r, name) : el('p', { class: 'zh-lede' }, 'The learning engine did not return a report.'));
      fill(actions,
        button('Math settings', () => ui.open('settings', { tab: 'game' }), 'small'),
        G.math?.reset && r?.totals.attempts ? button('Reset learning data', async () => {
          if (!(await ui.confirm(`This erases ${name}'s math history and levels on this device. The saved game is not touched.`, { title: 'Reset learning data?', yes: 'Erase', danger: true }))) return;
          G.math.reset(); G.save.commit?.(); paint(); ui.toast('Learning data erased');
        }, 'small danger') : null);
      body.scrollTop = 0;
    }
    paint();
    return { root: el('div', null, el('div', { class: 'zh-scrim' }), f.root), focus: () => body.querySelector('[data-autofocus]') || body, onShow: paint };
  },
};
