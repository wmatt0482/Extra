// Stream PUZZLES. Generator audit: runs every terminal type's generate() at every level over many seeds in
// node (no browser) and checks the models: 2 to 4 steps, finite answers, hints and worked lines present,
// no "undefined" / "NaN" in any text, no banned words, and no hint that states the step's answer outright.
//   node tools/puzzle-audit.mjs [--seeds 200] [--type keypad] [--show keypad:5:3]
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : dflt; };
const SEEDS = Number(arg('seeds', 200)), ONLY = arg('type', null), SHOW = arg('show', null);
const { makeRng, gradeOf } = await import(pathToFileURL(path.join(root, 'src/puzzle/mathlite.js')));

const BANNED = /\b(kill|kills|killed|die|dies|died|dead|death|deaths)\b/i;
const BAD = /undefined|NaN|\[object|Infinity|null/;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
const mentions = (text, token) => new RegExp(`(?<![\\d./])${escRe(token)}(?![\\d/]|[.]\\d)`).test(String(text).replace(/(\d),(?=\d{3}(?!\d))/g, '$1'));

const files = readdirSync(path.join(root, 'src/puzzle/types')).filter((f) => f.endsWith('.js'));
let problems = 0, models = 0;
const note = (type, L, seed, msg) => { problems++; if (problems <= 60) console.log(`  ! ${type} L${L} seed ${seed}: ${msg}`); };
const fakeG = { flags: { get: () => null, has: () => false } };

for (const f of files) {
  const def = (await import(pathToFileURL(path.join(root, 'src/puzzle/types', f)))).default;
  if (ONLY && def.type !== ONLY) continue;
  const leaks = new Map(); let stepsMin = 9, stepsMax = 0;
  for (let L = 1; L <= 10; L++) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng((seed * 2654435761 ^ Math.imul(L, 0x9e3779b1)) >>> 0);
      let m;
      try { m = def.generate({ rng, level: L, grade: gradeOf(L), tier: L <= 3 ? 0 : L <= 6 ? 1 : 2, spec: { id: 'audit', type: def.type }, G: fakeG }); }
      catch (e) { note(def.type, L, seed, 'generate threw: ' + e.message); continue; }
      models++;
      const n = m.steps?.length || 0; stepsMin = Math.min(stepsMin, n); stepsMax = Math.max(stepsMax, n);
      if (n < 2 || n > 4) note(def.type, L, seed, `has ${n} steps`);
      const brief = typeof m.briefing === 'string' ? m.briefing : m.briefing?.text;
      const texts = [brief, m.done, ...(m.online || [])];
      if (!brief) note(def.type, L, seed, 'no briefing');
      if (!(m.online || []).length) note(def.type, L, seed, 'no online lines');
      if (m.result != null && !(Number.isInteger(m.result) && m.result >= 0 && m.result <= 9)) note(def.type, L, seed, `result ${m.result} is not a digit`);
      (m.steps || []).forEach((st, i) => {
        texts.push(st.label, st.prompt, ...(st.hints || []), ...(st.explain || []));
        if (st.answer == null || String(st.answer) === '' || BAD.test(String(st.answer))) note(def.type, L, seed, `step ${i + 1} answer "${st.answer}"`);
        if (!(st.hints || []).length) note(def.type, L, seed, `step ${i + 1} has no hints`);
        if (!(st.explain || []).length) note(def.type, L, seed, `step ${i + 1} has no worked example`);
        if ((st.prompt || '').length > 230) note(def.type, L, seed, `step ${i + 1} prompt is ${st.prompt.length} characters`);
        if (/^-?\d+(\.\d+)?$/.test(String(st.answer))) (st.hints || []).forEach((hint, k) => { if (mentions(hint.replace(/−/g, '-'), String(st.answer))) { const key = `L${L} step ${i + 1} hint ${k + 1}`; if (!leaks.has(key)) leaks.set(key, `${hint}  [answer ${st.answer}]`); } });
      });
      for (const t of texts) { if (t == null) continue; if (BAD.test(t)) note(def.type, L, seed, `text contains a bad token: "${t}"`); if (BANNED.test(t)) note(def.type, L, seed, `banned word in: "${t}"`); }
      if (SHOW === `${def.type}:${L}:${seed}`) console.log(JSON.stringify(m, (k, v) => (typeof v === 'function' ? undefined : v), 1));
    }
  }
  console.log(`${def.type.padEnd(15)} steps ${stepsMin}-${stepsMax}   hints that state the answer: ${leaks.size}`);
  for (const [k, v] of [...leaks].slice(0, arg('leaks', 4))) console.log(`    ${k}: ${v}`);
}
console.log(`\n${models} models checked, ${problems} problem(s).`);
process.exit(problems ? 1 : 0);
