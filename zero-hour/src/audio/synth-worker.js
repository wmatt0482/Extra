// Module worker: renders the sound bank off the main thread and posts each buffer back as it is done.
//   in:   { cmd: 'render', names?: string[] }      render these names (default: the whole bank, in bank order)
//         { cmd: 'first', names: string[] }        move these names to the front of what is left
//   out:  { name, v, sr, channels: Float32Array[], left }   one variation (channel data transferred, not copied)
//         { done: true, ms, count }                 the queue is empty
//         { error: string, name }                   one sound failed; the rest carry on
import { DEFS, NAMES, renderSound } from './bank.js';

let queue = [], running = false, count = 0, t0 = 0;

function pump() {
  if (!queue.length) { running = false; postMessage({ done: true, ms: Math.round(performance.now() - t0), count }); return; }
  const name = queue.shift(), d = DEFS[name];
  if (d) {
    for (let v = 0; v < d.vars; v++) {
      try {
        const r = renderSound(name, v);
        r.left = queue.length; count++;
        postMessage(r, r.channels.map((c) => c.buffer));
      } catch (e) { postMessage({ error: String(e && e.message || e), name }); }
    }
  }
  setTimeout(pump, 0);                          // yield so a 'first' message can reorder the queue
}

onmessage = (ev) => {
  const m = ev.data || {};
  if (m.cmd === 'render') {
    queue = (m.names || NAMES).slice();
    if (!running) { running = true; count = 0; t0 = performance.now(); pump(); }
  } else if (m.cmd === 'first' && Array.isArray(m.names)) {
    const want = new Set(m.names);
    queue = [...queue.filter((n) => want.has(n)), ...queue.filter((n) => !want.has(n))];
  }
};
