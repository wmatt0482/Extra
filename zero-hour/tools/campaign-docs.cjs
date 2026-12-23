#!/usr/bin/env node
// Campaign stream: keeps the worked example in docs/MISSIONS.md identical to the shipped drill mission.
//   node tools/campaign-docs.cjs           check (exit 1 when they differ)
//   node tools/campaign-docs.cjs --write   copy src/game/missions/m0_arena.js into the guide
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const DOC = path.join(root, 'docs/MISSIONS.md'), SRC = path.join(root, 'src/game/missions/m0_arena.js');
const BEGIN = '<!-- example:m0_arena.js -->', END = '<!-- /example -->';

/** The example block of the guide, or null when the markers are missing. */
function exampleOf(doc) {
  const a = doc.indexOf(BEGIN), b = doc.indexOf(END);
  if (a < 0 || b < a) return null;
  return doc.slice(a + BEGIN.length, b).replace(/^\s*```js\n/, '').replace(/```\s*$/, '');
}
/** True when the guide's example is the shipped file. */
function inSync() { return exampleOf(fs.readFileSync(DOC, 'utf8')) === fs.readFileSync(SRC, 'utf8'); }

if (require.main === module) {
  const doc = fs.readFileSync(DOC, 'utf8'), src = fs.readFileSync(SRC, 'utf8');
  if (process.argv.includes('--write')) {
    const a = doc.indexOf(BEGIN), b = doc.indexOf(END);
    if (a < 0 || b < a) { console.error('markers not found in docs/MISSIONS.md'); process.exit(2); }
    fs.writeFileSync(DOC, `${doc.slice(0, a + BEGIN.length)}\n\`\`\`js\n${src}\`\`\`\n${doc.slice(b)}`);
    console.log('docs/MISSIONS.md example updated');
  } else if (exampleOf(doc) === src) console.log('docs/MISSIONS.md example matches src/game/missions/m0_arena.js');
  else { console.error('docs/MISSIONS.md example differs from src/game/missions/m0_arena.js: run node tools/campaign-docs.cjs --write'); process.exit(1); }
}
module.exports = { inSync };
