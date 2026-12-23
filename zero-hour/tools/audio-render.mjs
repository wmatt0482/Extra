#!/usr/bin/env node
// Fast offline check of the synthesis bank in Node (no browser): renders every variation of every sound
// with the same DSP code the game runs, measures it and prints a table. The browser-side check that goes
// through Web Audio (OfflineAudioContext, the bus graph, the music engine) is tools/audio-check.cjs.
//   node tools/audio-render.mjs [--filter regex] [--wav dir] [--all] [--json file]
//   --filter  only sounds whose name matches          --wav   write matching sounds as WAV files to dir
//   --all     print every variation, not just the first
import { writeFileSync, mkdirSync } from 'node:fs';
import { DEFS, NAMES, TOTAL, renderSound } from '../src/audio/bank.js';
import { measure, loopSeam, encodeWav } from '../src/dev/audio-measure.js';

const args = {}; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true; }
const re = args.filter ? new RegExp(args.filter) : null;
if (args.wav) mkdirSync(args.wav, { recursive: true });

const rows = [], t0 = performance.now(); let seconds = 0, bytes = 0, bad = 0;
const perCat = {};
for (const name of NAMES) {
  if (re && !re.test(name)) continue;
  const d = DEFS[name];
  for (let v = 0; v < d.vars; v++) {
    const t1 = performance.now(), r = renderSound(name, v), ms = performance.now() - t1;
    const m = measure(r.channels[0], r.sr);
    const seam = d.loop ? loopSeam(r.channels[0]) : 0;
    seconds += m.dur; bytes += r.channels.length * r.channels[0].length * 4;
    (perCat[d.cat] ||= { n: 0, s: 0, ms: 0 }).n++; perCat[d.cat].s += m.dur; perCat[d.cat].ms += ms;
    const flags = [];
    if (m.nan) flags.push('NaN');
    if (m.silent) flags.push('SILENT');
    if (m.peak > 0.999) flags.push('CLIP');
    if (Math.abs(m.dc) > 0.01) flags.push('DC');
    if (!d.loop && m.edge > 0.02) flags.push('EDGE');
    if (d.loop && seam > 6) flags.push('SEAM');
    if (flags.length) bad++;
    rows.push({ name, v, cat: d.cat, ...m, seam, ms, flags });
    if (args.wav) writeFileSync(`${args.wav}/${name}_${v}.wav`, encodeWav(r.channels, r.sr));
  }
}
const f = (x, n = 1) => x.toFixed(n).padStart(7);
console.log('name'.padEnd(26) + 'v cat        dur(s)  peak dB  rms dB loud dB centroid attack ms  low%  high%  ms');
for (const r of rows) {
  if (!args.all && r.v > 0 && !r.flags.length) continue;
  console.log(r.name.padEnd(26) + r.v + ' ' + r.cat.padEnd(10) + f(r.dur, 2) + f(r.peakDb) + f(r.rmsDb) + f(r.loudDb) + f(r.centroid, 0) + f(r.attackMs) + f(r.low * 100, 0) + f(r.high * 100, 0) + f(r.ms, 0) + (r.flags.length ? '  !! ' + r.flags.join(',') : ''));
}
console.log('\nper category: ' + Object.entries(perCat).map(([c, o]) => `${c} ${o.n} bufs ${o.s.toFixed(1)}s ${o.ms.toFixed(0)}ms`).join(' | '));
console.log(`${rows.length} of ${TOTAL} buffers, ${seconds.toFixed(1)} s of audio, ${(bytes / 1048576).toFixed(1)} MB in memory, rendered in ${((performance.now() - t0) / 1000).toFixed(2)} s, ${bad} flagged`);
if (args.json) writeFileSync(args.json, JSON.stringify(rows.map(({ flags, ...r }) => ({ ...r, flags: flags.join(',') })), null, 1));
process.exit(bad ? 1 : 0);
