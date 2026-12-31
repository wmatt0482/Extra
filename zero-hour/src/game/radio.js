// G.radio: the dialogue queue. One line plays at a time; each line emits 'radio' { who, text, duration } for the
// HUD subtitles and the audio stream, and is written to the journal. Durations come from the text length and are
// counted in real seconds while the game simulates (so slow motion does not stretch subtitles and pausing holds them).
import { safe } from './lib.js';

/** Speakers from the story bible. `who` in say() is matched against the key, the name and the full name, case-insensitive. */
export const SPEAKERS = {
  juno: { id: 'juno', name: 'JUNO', full: 'Juno Reyes', role: 'Dispatch, Calder Grid Response', color: '#ffb224' },
  venn: { id: 'venn', name: 'DR. VENN', full: 'Dr. Amara Venn', role: 'Lead engineer, Helix Control', color: '#5fd4ff' },
  tess: { id: 'tess', name: 'TESS', full: 'Tess Okafor', role: 'Okafor Salvage & Supply', color: '#5be38a' },
  warden: { id: 'warden', name: 'WARDEN', full: 'WARDEN', role: 'HELIX Grid controller', color: '#ff4d3d' },
  relay: { id: 'relay', name: 'RELAY', full: 'Relay', role: 'Field technician', color: '#e6ebf0' },
  link: { id: 'link', name: 'LINK', full: 'LINK wrist computer', role: 'Wrist computer', color: '#8d99a6' },
};
const ALIAS = { 'dr. venn': 'venn', 'dr venn': 'venn', 'amara venn': 'venn', 'dr. amara venn': 'venn', 'juno reyes': 'juno', 'tess okafor': 'tess', 'player': 'relay' };

/** Priorities. A line interrupts the one playing only when it is at least `HIGH` and outranks it (or asks with `interrupt`). */
export const PRIORITY = { chatter: 0, normal: 1, high: 2, critical: 3 };
const GAP = 0.35;            // silence between lines, seconds
const MAX_QUEUE = 12;

/** Seconds a line stays up: a base plus reading time, clamped. */
export function lineDuration(text) {
  const words = String(text).trim().split(/\s+/).length;
  return Math.round(Math.max(1.8, Math.min(9, 1 + words * 0.3)) * 10) / 10;
}

export function speakerOf(who) {
  if (who && typeof who === 'object') return { id: who.id || 'custom', name: String(who.name || 'UNKNOWN').toUpperCase(), full: who.full || who.name || '', role: who.role || '', color: who.color || '#e6ebf0' };
  const key = String(who || 'juno').trim().toLowerCase();
  const id = SPEAKERS[key] ? key : ALIAS[key] || Object.keys(SPEAKERS).find((k) => SPEAKERS[k].name.toLowerCase() === key);
  if (id) return SPEAKERS[id];
  return { id: 'custom', name: String(who).toUpperCase(), full: String(who), role: '', color: '#e6ebf0' };   // bystanders: say('MR. ABARA', ...)
}

/**
 * @param {object} G game context
 * @param {{ onLine?: function }} hooks onLine(line) is called when a line starts (the journal logs it)
 */
export function createRadio(G, hooks = {}) {
  const queue = [];
  let current = null, left = 0, gap = 0, serial = 1, onAir = false;

  function begin(line) {
    current = line; left = line.duration; line.state = 'playing'; onAir = true;
    G.bus.emit('radio', { who: line.who, text: line.text, duration: line.duration, id: line.speaker.id, color: line.speaker.color, priority: line.priority, tag: line.tag });
    safe('radio.onLine', hooks.onLine, line);
    safe('radio line onStart', line.onStart, line);
  }
  function finish(line, state) {
    line.state = state;
    if (line === current) { current = null; gap = GAP; }
    safe('radio line onEnd', line.onEnd, line, state === 'done');
    if (onAir && !current && !queue.length) { onAir = false; G.bus.emit('radio:end', {}); }
  }

  const api = {
    speakers: SPEAKERS,
    PRIORITY,
    /** Pending lines, in play order (read-only use). */
    queue,
    /** The line on air: { who, text, duration, priority, speaker, tag } or null. */
    get current() { return current; },
    get busy() { return !!current || queue.length > 0; },
    /** Seconds left on the current line. */
    get remaining() { return current ? left : 0; },
    duration: lineDuration,
    /**
     * Queue a line.
     * @param {string|object} who 'JUNO' | 'VENN' | 'TESS' | 'WARDEN' | 'RELAY' | 'LINK', any other name for a bystander, or { name, color }
     * @param {string} text
     * @param {object} [o]
     * @param {number} [o.duration] seconds on screen (default: from the text length)
     * @param {number|string} [o.priority=1] 0 chatter (dropped when the radio is busy), 1 normal, 2 high (jumps the queue,
     *   cuts off chatter), 3 critical (cuts off anything lower and clears chatter)
     * @param {boolean} [o.interrupt] cut off whatever is playing regardless of priority
     * @param {string} [o.tag] group label; `clear({ tag })` drops every pending line with it (missions tag their lines)
     * @param {function} [o.onStart] (line) when it goes on air
     * @param {function} [o.onEnd] (line, completed) when it ends, is cut off or is dropped
     * @returns {{ state: 'queued'|'playing'|'done'|'cut'|'dropped', cancel() }} line handle
     */
    say(who, text, o = {}) {
      const speaker = speakerOf(who);
      const pr = typeof o.priority === 'string' ? PRIORITY[o.priority] ?? 1 : o.priority ?? 1;
      const line = { n: serial++, who: speaker.name, speaker, text: String(text), duration: o.duration || Math.round(lineDuration(text) * (G.assist?.reading ?? 1) * 10) / 10, priority: pr, tag: o.tag || null,
        onStart: o.onStart || null, onEnd: o.onEnd || null, state: 'queued',
        /** Drop this line if it has not finished. */
        cancel() { if (line.state === 'queued') { const i = queue.indexOf(line); if (i >= 0) queue.splice(i, 1); finish(line, 'dropped'); } else if (line.state === 'playing') finish(line, 'cut'); } };
      if (!line.text) { line.state = 'dropped'; return line; }
      if (pr <= PRIORITY.chatter && (current || queue.length)) { finish(line, 'dropped'); return line; }
      if (queue.length >= MAX_QUEUE) {                         // never build a backlog: drop the oldest lowest-priority line
        let k = 0; for (let i = 1; i < queue.length; i++) if (queue[i].priority < queue[k].priority) k = i;
        if (queue[k].priority > pr) { finish(line, 'dropped'); return line; }
        finish(queue.splice(k, 1)[0], 'dropped');
      }
      // insert after the last queued line of the same or higher priority
      let at = queue.length;
      while (at > 0 && queue[at - 1].priority < pr) at--;
      queue.splice(at, 0, line);
      if (pr >= PRIORITY.critical) for (let i = queue.length - 1; i >= 0; i--) if (queue[i].priority <= PRIORITY.chatter) finish(queue.splice(i, 1)[0], 'dropped');
      if (current && (o.interrupt || (pr >= PRIORITY.high && pr > current.priority))) { finish(current, 'cut'); gap = 0.12; }
      return line;
    },
    /**
     * Queue several lines in order: [[who, text, opts?], ...]. `opts` here are defaults for every line.
     * Returns the handle of the last line (hook `onEnd` there to continue a script).
     */
    seq(lines, o = {}) { let last = null; for (const l of lines || []) { last = Array.isArray(l) ? api.say(l[0], l[1], { ...o, ...(l[2] || {}) }) : api.say(l.who, l.text, { ...o, ...l }); } return last; },
    /** Skip the line on air. */
    skip() { if (current) finish(current, 'cut'); },
    /** Drop pending lines (all, or those with `tag`) and optionally the one on air. */
    clear({ tag = null, current: cut = true } = {}) {
      for (let i = queue.length - 1; i >= 0; i--) if (!tag || queue[i].tag === tag) finish(queue.splice(i, 1)[0], 'dropped');
      if (cut && current && (!tag || current.tag === tag)) finish(current, 'cut');
    },
    /** Advance the queue. `dt` is real seconds while the game simulates. */
    update(dt) {
      if (current) { left -= dt; if (left <= 0) finish(current, 'done'); return; }
      if (gap > 0) { gap -= dt; return; }
      if (queue.length) begin(queue.shift());
    },
  };
  return api;
}
