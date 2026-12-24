# ZERO HOUR math engine (`G.math`)

Stream MATH, `docs/CONTRACTS.md` 5.10. Pure logic: no DOM, no three.js. Runs in the browser as the `math`
system and under node (`import { createMath } from './src/math/engine.js'`).

```js
const p = G.math.next({ context: 'overcharge' });      // one Problem, chosen for this child
const res = G.math.check(p, typed);                     // { correct, canonical, close?, near?, nudge? }
if (res.close) show(res.close);                         // right value, wrong form: let them retype, no miss
else G.math.record(p, { correct: res.correct, ms, hints, context: 'overcharge' });
```

## Files

| file | holds |
|---|---|
| `engine.js` | the system and `createMath()`; `next`, `check`, `record`, prefs, events |
| `catalog.js` | skill list, strands, `makeProblem`, problem ids, hint safety net |
| `gen/*.js` | the 76 generators (`arith`, `fractions`, `decimals`, `geometry`, `algebra`, `grade8`) |
| `check.js` | answer parsing and checking with exact rationals |
| `learner.js` | per-skill record, level staircase, mastery, working grade |
| `scheduler.js` | skill and level choice, spaced repetition |
| `report.js` | `report()` for the parent dashboard |
| `num.js`, `rng.js` | exact fractions, seeded random numbers |

Tests: `node tools/math-tests.mjs` (`--fast`, `--n=2000`, `--skill=frac`, `--only=spaced,selection`).

## API

| call | returns |
|---|---|
| `skills` | `[{ id, name, strand, strandId, grade }]`. `strand` is the display name ("Fractions"), `strandId` the short id (`fractions`) |
| `strands` | `[{ id, name }]` in teaching order |
| `next({ context, skill?, strand?, level?, review? })` | a Problem. `strand` takes the id or the display name. `review: false` never returns a re-ask |
| `generate(skillId, level?, seed?, opts?)` | a Problem; same seed, same problem. Does not touch the learner record. `opts`: `{ quick, deep, kind }` |
| `check(problem, input)` | see "Checking" |
| `record(problem, { correct, ms, hints, context, input? })` | `{ first, level, levelChange, mastery, streak, review }` |
| `hint(problem, step)` | hint text, or `null` past the last one. `step` is 0-based |
| `levelFor(skillId)` | 1..10 for the active profile |
| `prefs()` | `{ grade, auto, skills, workingGrade }` |
| `setPrefs({ grade?, auto?, skills? })` | writes the `prefs` slice (`mathGrade`, `mathAuto`, `skills`) and returns `prefs()` |
| `report()` | see "Report" |
| `reset()` | erases the active profile's learning record; preferences stay |
| `fromId(id)` | rebuilds a Problem from its id, or `null` |
| `newSession()` | forgets recent prompts and pending links; saved progress stays |

### Problem

```js
{ id: 'frac.addsub.unlike~5~16', skill: 'frac.addsub.unlike', level: 5,
  prompt: '2/3 - 4/7 = ?', answer: '2/21', answerType: 'fraction',   // 'int' | 'decimal' | 'fraction' | 'text'
  unit: undefined,                    // 'kW', 'm²', '%', 'π m³' ... shown after the input box
  hints: ['...', '...', '...'],       // two or three, each teaches a step, none shows the answer
  explain: '14/21 - 12/21 = 2/21',    // one line, shown after the answer
  visual: { type: 'fractionbar', ... } }                              // optional
```

Extra fields: `seed`, `kind` (template name), `steps` (1 or 2), `secs` (expected seconds for a child at that
level), `strand`, `strandId`, `grade`, `simplest` (fraction must be in lowest terms), `forms`
(`{ decimal, fraction, mixed }`, false = not accepted), `context`, and on a re-ask
`review: { stage, misses, key }`.

`answer` is always a string a child can type with digits, `-`, `.` and `/`. Prompts are at most 60 characters
of plain text using `×`, `÷`, `a/b`, `^`, `²`, `³`, `π`, `°`.

### Contexts

| context | behaviour |
|---|---|
| `overcharge`, `decrypt`, `travel` | quick: single-step templates only, level capped so the expected time stays under 18 s |
| `terminal` | deep: favours skills and templates with two steps; answer time does not move the level |
| `deal`, `shop` | leans toward percentages, decimals and ratios |
| `cache`, `custom`, anything else | plain adaptive choice |

### Checking

`check()` compares exact values, so `0.5`, `.50`, `1/2` and `2/4` are the same number. It accepts stray
spaces, leading zeros, trailing decimal zeros, a leading `+`, `1,250` and `1 250`, a decimal comma (`2,5`),
`x = 5`, a trailing unit, mixed numbers typed as `1 1/2`, `1_1/2`, `1+1/2` or `1-1/2` (the wrist has no space
key), and the Unicode minus.

| result | meaning | what to do |
|---|---|---|
| `correct: true` | right | `record(..., { correct: true })` |
| `close: '<sentence>'` | right value, wrong form (unsimplified fraction where `simplest`, a decimal where a fraction was asked, a percent typed as a decimal) | show the sentence, let them retype, do not record a miss |
| `near: 'sign' \| 'place' \| 'flipped'` with `nudge` | wrong, one slip away | record the miss, show `nudge` |
| `empty`, `invalid` | nothing usable typed | do not record |
| otherwise | wrong | record the miss |

`canonical` is the answer string to display.

### Recording

Call `record` for every submitted answer. The first answer to a problem counts toward accuracy and moves the
level. A later correct answer to the same problem is logged as "corrected on a second try". `ms` is the time
since the problem appeared (cumulative across tries), `hints` the number shown so far.

`record` also accepts Problem-shaped objects made by other streams (terminal puzzles). If `skill` names a
catalogue skill (or a known alias) the answer feeds that skill's accuracy; otherwise it is counted under
`totals.otherAnswers`.

Events: `math:asked { problem, context }` and
`math:answered { problem, correct, ms, hints, context, first, skill, level, mastery, streak }`.

## How it adapts

- Level: a staircase per skill aimed at 80% first-try success. Fast right answers move up about a fifth of a
  level, steady ones a seventh, a miss moves down about three quarters. The first four answers on a skill move
  faster (placement).
- New skills start at the level the child's other skills suggest, so a child who is behind does not meet a
  wall of misses on every new topic.
- Grade: with `mathAuto` on, the working grade moves up to two grades either way from `mathGrade`. With it off
  the grade stays put and only levels move.
- Choice: half the draw from the working grade, the rest from the grades below (review) and a little from the
  grade above (stretch); weighted toward skills that are neither mastered nor far too hard; the skill just asked
  is very unlikely to repeat and the strand just asked is down-weighted, so strands interleave. Parent-selected skills override all of this.
- Missed problems come back: a variant after 2 to 4 other problems, the same problem 8 to 12 problems later,
  a variant the next day. A problem missed twice also returns after 3 days and after a week. Each further miss
  asks one level easier; after four misses the item is dropped and the skill's level carries the signal.
  Reviews never take more than one question in three.

## Report

`report()` returns `{ generatedAt, grade, workingGrade, auto, selected, totals, streaks, skills, strands, days,
missed, due, next, strengths, contexts, summary }`.

- `totals`: `attempts`, `correct`, `accuracy` (first try), `timeMs`, `hints`, `fixed`, `mastered`, `skillsSeen`,
  `skillsTotal`, `days`, `lastPlayed`, `today { attempts, correct, ms }`, `reviewsDue`, `reviewsQueued`,
  `reviewsRetired`, `otherAnswers`.
- `streaks`: `current`, `best`, `days` (calendar days in a row), `skill`.
- `skills[]`: `id`, `name`, `strand`, `strandId`, `grade`, `attempts`, `correct`, `accuracy`, `recent` (last 8),
  `level`, `mastery` 0..1, `status` (`new` | `learning` | `practice` | `mastered`), `trend` (`up` | `flat` |
  `down`), `streak`, `bestStreak`, `avgMs`, `last`, `fixed`, `assisted`, `reviews`, `selected`.
- `strands[]`: `id`, `name`, `attempts`, `correct`, `accuracy`, `mastery`, `level`, `trend`, `skillsSeen`,
  `skillsTotal`, `mastered`.
- `days[]`: `date` (`YYYY-MM-DD`, local), `attempts`, `correct`, `missed`, `ms`, `hints`. Last 60 days.
- `missed[]`: `prompt`, `answer`, `unit`, `skill`, `skillName`, `misses`, `wrong[]` (what the child typed), `last`.
- `due[]`: `skill`, `name`, `prompt`, `answer`, `stage`, `stages`, `misses`, `wrong[]`, `when` (`now` | `soon` | date).
- `next[]` and `strengths[]`: `{ skill, name, strand, reason }` in plain language.
- `contexts`: `{ overcharge: { attempts, correct, accuracy }, ... }`.
- `summary`: a short paragraph for a parent.

Math accuracy is counted only from `record()` calls. Nothing here reads combat statistics.

## Visual descriptors

Optional drawing hints. Unknown types can be ignored.

| `type` | fields |
|---|---|
| `array` | `rows`, `cols`, `total?` |
| `area` | `rows: [10, 5]`, `cols: [30, 2]` (area model for multiplication) |
| `numberline` | `min`, `max`, `start?`, `hops?`, `target?`, `marks?`, `mid?`, `clock?` (the marks are times) |
| `placevalue` | `places[]`, `digits[]`, `highlight?` or `number` |
| `fractionbar` | `bars: [{ parts, filled }]` (`filled: null` = the unknown), `common?`, `remove?`, `pieces?`, `per?` |
| `percentbar` | `percent`, `whole`, `part` (any may be absent: the unknown) |
| `table` | `rows: [[3, 2], [6, '?']]` |
| `angles` | `layout: 'line' \| 'triangle' \| 'point'`, `angles: [50, null]` |
| `clock` | `hour`, `minute` |
| `graph` | `points: [[x, y], ...]` |
| `shape` | `shape`: `rect`, `triangle`, `right-triangle`, `polygon`, `lshape`, `cutout`, `house`, `circle`, `semicircle`, `quarter-circle`, `ring`, `box`, `prism`, `cylinder`, `cone`, `sphere`; plus the dimensions of that shape |

## Skills

Ids are stable. Grade is where the skill is first taught; every skill has ten levels.

| strand | skills |
|---|---|
| Addition and subtraction | `add.facts` `sub.facts` `add.2digit` `sub.2digit` `add.3digit` `sub.3digit` |
| Times tables | `mul.t2` ... `mul.t12` `mul.mixed` |
| Multiplication and division | `div.facts` `div.remainders` `mul.multidigit` `div.long` |
| Place value and rounding | `place.value` `place.round` |
| Fractions | `frac.equiv` `frac.compare` `frac.simplify` `frac.addsub.like` `frac.addsub.unlike` `frac.multiply` `frac.divide` `frac.ofquantity` `frac.mixed` |
| Decimals | `dec.place` `dec.compare` `dec.add` `dec.sub` `dec.multiply` `dec.divide` `dec.fraction` |
| Percentages | `pct.ofquantity` `pct.discount` `pct.change` `pct.partwhole` |
| Ratios and proportions | `ratio.equiv` `ratio.unitrate` `ratio.scaling` |
| Geometry | `geo.perimeter` `geo.area.rect` `geo.area.triangle` `geo.area.circle` `geo.volume` `geo.angles.line` `geo.angles.triangle` `geo.angles.point` `geo.pythagoras` `geo.cylinder` |
| Measurement | `meas.convert` `meas.time` `meas.speed` `meas.scale` |
| Order of operations | `ops.order` |
| Negative numbers | `neg.numberline` `neg.add` `neg.sub` `neg.mul` `neg.div` |
| Algebra | `alg.onestep` `alg.twostep` `alg.evaluate` `alg.sequences` `alg.linear` `alg.systems` |
| Powers and roots | `pow.squares` `pow.roots` `pow.scientific` |

`engine.js` keeps a small alias table for ids other streams guessed before this list existed (`mul.facts`,
`frac.addsub`, `pattern.seq`, `geo.angles` and so on). Prefer the real ids.

## Adding a skill

Add a `def(...)` to a file in `gen/`. A generator is `(r, L, o) => ({ prompt, answer, hints, explain, ... })`
where `r` is the seeded generator, `L` the level and `o` the options. Pick the template with
`K(r, o, [...])` so quick and deep contexts work. Then run `node tools/math-tests.mjs --skill=<id>`: it checks
answers, prompt length, hints, variety, determinism and that difficulty rises with level.
