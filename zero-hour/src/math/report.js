// ZERO HOUR math engine: everything the parent dashboard needs, built from the learner state. Pure logic.
import { SKILLS, SKILL, STRANDS } from './catalog.js';
import { mastery, recentAccuracy, trend, status, dayKey, dayStreak, effectiveGrade, startLevel, MASTERED } from './learner.js';
import { isDue } from './scheduler.js';

const pct = (v) => `${Math.round(v * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Build the dashboard data.
 * @param {object} S learner state (the 'math' slice)
 * @param {{ now: number, grade: number, auto: boolean, chosen: string[] }} o
 * @returns {object} see README.md, "report()"
 */
export function buildReport(S, o) {
  const now = o.now;
  const working = effectiveGrade(S, o.grade, o.auto, SKILLS);
  const strandName = new Map(STRANDS.map((s) => [s.id, s.name]));
  const dueBySkill = new Map();
  for (const it of S.queue) dueBySkill.set(it.skill, (dueBySkill.get(it.skill) || 0) + 1);

  const skills = SKILLS.map((s) => {
    const st = S.skills[s.id];
    const n = st?.n || 0;
    return {
      id: s.id, name: s.name, strand: strandName.get(s.strand), strandId: s.strand, grade: s.grade,
      attempts: n, correct: st?.c || 0, accuracy: n ? st.c / n : null, recent: recentAccuracy(st, 8),
      level: Math.round(st?.lvl ?? startLevel(s, o.grade)), mastery: Math.round(mastery(st) * 100) / 100, status: status(st), trend: trend(st),
      streak: Math.max(0, st?.streak || 0), bestStreak: st?.best || 0, avgMs: st?.avgMs || null, last: st?.last || null,
      fixed: st?.fixed || 0, assisted: st?.assisted || 0, reviews: dueBySkill.get(s.id) || 0, selected: (o.chosen || []).includes(s.id),
    };
  });
  const byId = new Map(skills.map((s) => [s.id, s]));

  const strands = STRANDS.map((sd) => {
    const mine = skills.filter((s) => s.strandId === sd.id), seen = mine.filter((s) => s.attempts > 0);
    const scope = mine.filter((s) => s.attempts > 0 || s.grade <= working);
    const attempts = seen.reduce((a, s) => a + s.attempts, 0), correct = seen.reduce((a, s) => a + s.correct, 0);
    const ups = seen.filter((s) => s.trend === 'up').length, downs = seen.filter((s) => s.trend === 'down').length;
    return {
      id: sd.id, name: sd.name, attempts, correct, accuracy: attempts ? correct / attempts : null,
      mastery: scope.length ? Math.round((scope.reduce((a, s) => a + s.mastery, 0) / scope.length) * 100) / 100 : 0,
      level: seen.length ? Math.round((seen.reduce((a, s) => a + s.level, 0) / seen.length) * 10) / 10 : null,
      trend: ups > downs ? 'up' : downs > ups ? 'down' : 'flat',
      skillsSeen: seen.length, skillsTotal: mine.length, mastered: mine.filter((s) => s.status === 'mastered').length,
    };
  });

  const days = Object.keys(S.days).sort().slice(-60).map((date) => { const d = S.days[date]; return { date, attempts: d.n, correct: d.c, missed: d.n - d.c, ms: d.ms, hints: d.h || 0 }; });
  const today = S.days[dayKey(now)];
  const attempts = S.count, correct = S.correct;
  const bestSkill = skills.filter((s) => s.streak >= 3).sort((a, b) => b.streak - a.streak)[0] || null;

  const missed = Object.values(S.missed).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 12)
    .map((m) => ({ prompt: m.prompt, answer: m.answer, unit: m.unit || '', skill: m.skill, skillName: SKILL.get(m.skill)?.name || m.skill, misses: m.n, wrong: m.wrong.slice(), last: m.last }));

  const due = S.queue.slice().sort((a, b) => (a.dueT || 0) - (b.dueT || 0) || a.dueN - b.dueN).map((it) => ({
    skill: it.skill, name: SKILL.get(it.skill)?.name || it.skill, prompt: it.prompt, answer: it.answer, unit: it.unit || '', stage: it.stage, stages: 5, misses: it.misses, wrong: it.wrong.slice(),
    when: isDue(S, it, now) ? 'now' : it.dueT ? dayKey(it.dueT) : 'soon', dueAt: it.dueT || null,
  }));
  const dueNow = due.filter((d) => d.when === 'now').length;

  // what to practise next, most useful first
  const next = [];
  const push = (s, reason) => { if (next.length < 5 && !next.some((n) => n.skill === s.id)) next.push({ skill: s.id, name: s.name, strand: s.strand, reason }); };
  for (const s of skills.filter((k) => k.status === 'practice').sort((a, b) => (a.recent ?? 1) - (b.recent ?? 1))) {
    const last = Math.min(8, s.attempts);
    push(s, `Right on ${Math.round((s.recent ?? 0) * last)} of the last ${last}. Working at level ${s.level} of 10${s.reviews ? `, with ${plural(s.reviews, 'missed problem')} coming back for another try` : ''}.`);
  }
  for (const m of missed.slice(0, 3)) { const s = byId.get(m.skill); if (s && s.status !== 'mastered' && m.misses >= 2) push(s, `"${m.prompt}" was missed ${m.misses} times.`); }
  for (const s of skills.filter((k) => k.status === 'learning' && k.trend === 'down')) push(s, `Slipping lately: level ${s.level} of 10 and ${pct(s.recent ?? s.accuracy ?? 0)} right recently.`);
  for (const s of skills.filter((k) => k.status === 'learning' && k.attempts >= 3 && k.grade <= working).sort((a, b) => a.mastery - b.mastery)) push(s, `Coming along: level ${s.level} of 10, ${pct(s.accuracy ?? 0)} right so far. More practice will lock it in.`);
  for (const s of skills.filter((k) => k.status === 'new' && k.grade === working)) { if (next.length >= 4) break; push(s, `Not started yet. It is part of grade ${working}.`); }

  const strengths = skills.filter((s) => s.attempts >= 5 && (s.status === 'mastered' || s.mastery >= 0.6)).sort((a, b) => b.mastery - a.mastery || b.grade - a.grade).slice(0, 4)
    .map((s) => ({ skill: s.id, name: s.name, strand: s.strand, reason: s.status === 'mastered' ? `Mastered: level ${s.level} of 10 and ${pct(s.accuracy)} right over ${plural(s.attempts, 'problem')}.` : `Strong: level ${s.level} of 10 and ${pct(s.accuracy)} right.` }));

  const contexts = {};
  for (const [k, v] of Object.entries(S.ctx)) contexts[k] = { attempts: v.n, correct: v.c, accuracy: v.n ? v.c / v.n : null };

  const totals = {
    attempts, correct, accuracy: attempts ? correct / attempts : null, timeMs: S.ms, hints: S.hints, fixed: S.fixed,
    mastered: skills.filter((s) => s.status === 'mastered').length, skillsSeen: skills.filter((s) => s.attempts > 0).length, skillsTotal: skills.length,
    days: days.filter((d) => d.attempts > 0).length, lastPlayed: S.last || null,
    today: { attempts: today?.n || 0, correct: today?.c || 0, ms: today?.ms || 0 },
    reviewsDue: dueNow, reviewsQueued: due.length, reviewsRetired: S.retired, otherAnswers: S.other.n,
  };
  const streaks = { current: S.streak, best: S.best, days: dayStreak(S, now), skill: bestSkill ? { skill: bestSkill.id, name: bestSkill.name, streak: bestSkill.streak } : null };

  return { generatedAt: now, grade: o.grade, workingGrade: working, auto: !!o.auto, selected: (o.chosen || []).filter((id) => SKILL.has(id)),
    totals, streaks, skills, strands, days, missed, due, next, strengths, contexts, summary: summarise({ totals, streaks, strands, strengths, next, working, grade: o.grade, auto: o.auto, dueNow }) };
}

/** Plain-language summary for a parent: where things stand, what is strong, what to practise next. */
function summarise({ totals, streaks, strands, strengths, next, working, grade, auto, dueNow }) {
  if (!totals.attempts) return 'No problems answered yet. This report fills in as the game is played: every problem on the wrist computer and every repair terminal counts.';
  const out = [];
  out.push(`${plural(totals.attempts, 'problem')} answered${totals.days > 1 ? ` over ${totals.days} days` : ''}, ${pct(totals.accuracy)} right on the first try, about ${plural(Math.max(1, Math.round(totals.timeMs / 60000)), 'minute')} of math in all.`);
  if (totals.attempts < 20) out.push('That is a small sample, so read the numbers as a first impression.');
  if (auto && working !== grade) out.push(working > grade ? `Grade ${grade} problems are going well, so the game now reaches into grade ${working}.` : `Grade ${grade} problems were a struggle, so the game has stepped back to grade ${working} to rebuild confidence.`);
  const ranked = strands.filter((s) => s.attempts >= 5).sort((a, b) => b.accuracy - a.accuracy);
  if (strengths.length) out.push(`Strongest: ${list(strengths.slice(0, 3).map((s) => lower(s.name)))}.`);
  else if (ranked.length >= 2 && ranked[0].accuracy - ranked[ranked.length - 1].accuracy >= 0.08) out.push(`Strongest area so far: ${lower(ranked[0].name)} (${pct(ranked[0].accuracy)} right).`);
  if (next.length) out.push(`Practise next: ${list(next.slice(0, 3).map((s) => lower(s.name)))}.`);
  if (totals.fixed) out.push(`${plural(totals.fixed, 'missed problem')} ${totals.fixed === 1 ? 'was' : 'were'} corrected on a second try.`);
  if (dueNow) out.push(`${plural(dueNow, 'missed problem')} ${dueNow === 1 ? 'is' : 'are'} lined up to be asked again.`);
  if (streaks.days >= 2) out.push(`Played ${streaks.days} days in a row.`);
  if (streaks.best >= 5) out.push(`Best run: ${streaks.best} right in a row.`);
  if (totals.mastered) out.push(`${plural(totals.mastered, 'skill')} mastered out of ${totals.skillsTotal}.`);
  return out.join(' ');
}

export { MASTERED };
