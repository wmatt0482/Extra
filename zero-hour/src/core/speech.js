// Reading aloud with the browser's own voice. `spoken()` turns a line of on-screen maths into words a voice says
// properly ("3/4 of 20 = ?" becomes "three fourths of 20 equals what?"); `say()` speaks a text, and is silent where
// the browser has no voice.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const PARTS = { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['fourth', 'fourths'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'], 7: ['seventh', 'sevenths'], 8: ['eighth', 'eighths'], 9: ['ninth', 'ninths'], 10: ['tenth', 'tenths'], 11: ['eleventh', 'elevenths'], 12: ['twelfth', 'twelfths'], 100: ['hundredth', 'hundredths'] };
/** Units, longest first: [symbol, one, many]. Read only straight after a number, a blank or a question mark. */
const UNITS = [
  ['km/h', 'kilometer an hour', 'kilometers an hour'], ['L/min', 'liter a minute', 'liters a minute'], ['kWh', 'kilowatt hour', 'kilowatt hours'], ['kW', 'kilowatt', 'kilowatts'], ['Ah', 'amp hour', 'amp hours'],
  ['cm²', 'square centimeter', 'square centimeters'], ['m²', 'square meter', 'square meters'], ['m³', 'cubic meter', 'cubic meters'], ['km', 'kilometer', 'kilometers'], ['cm', 'centimeter', 'centimeters'], ['mm', 'millimeter', 'millimeters'],
  ['kg', 'kilogram', 'kilograms'], ['mL', 'milliliter', 'milliliters'], ['min', 'minute', 'minutes'], ['°C', 'degree', 'degrees'], ['°', 'degree', 'degrees'], ['h', 'hour', 'hours'], ['m', 'meter', 'meters'], ['g', 'gram', 'grams'], ['L', 'liter', 'liters'], ['W', 'watt', 'watts'], ['A', 'amp', 'amps'],
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function fraction(n, d) {
  if (n === '?' || d === '?') return `${n === '?' ? 'blank' : n} over ${d === '?' ? 'blank' : d}`;
  const p = PARTS[d], N = +n;
  if (!p || N > 20) return `${n} over ${d}`;
  return `${ONES[N]} ${p[N === 1 ? 0 : 1]}`;
}

/** On-screen maths as words. */
export function spoken(text) {
  let s = ' ' + String(text ?? '') + ' ';
  s = s.replace(/−/g, '-').replace(/(\d),(?=\d{3})/g, '$1');
  s = s.replace(/\b1\/(\d+)s\b/g, (m, d) => PARTS[d]?.[1] || m).replace(/\b(\d+)s\b/g, (m, n) => (ONES[n] ? ONES[n].replace(/x$/, 'xe') + 's' : m));    // "how many 7s", "how many 1/6s"
  s = s.replace(/(\d+) (\d+)\/(\d+)/g, (m, w, n, d) => `${w} and ${fraction(n, d)}`);
  s = s.replace(/(\d+|\?)\/(\d+|\?)(?![\w/])/g, (m, n, d) => fraction(n, d));
  for (const [sym, one, many] of UNITS) s = s.replace(new RegExp(`(\\d|\\?) ?${esc(sym)}(?![\\w²³°/])`, 'g'), (m, n, at) => `${n} ${n === '1' && !/[\d.]/.test(s[at - 1] || '') ? one : many}`);
  s = s.replace(new RegExp(`(^|[\\s])(${UNITS.map((u) => esc(u[0])).join('|')})(?= each|[?.]| of | long| plus| \\+| - |, )`, 'g'), (m, a, sym) => a + UNITS.find((u) => u[0] === sym)[2]);    // units standing alone: "Total m?"
  s = s.replace(/(\d|\?) r (?=\d|\?)/g, '$1 remainder ');
  s = s.replace(/\^2\b/g, ' squared').replace(/\^3\b/g, ' cubed').replace(/\^(\d+)/g, ' to the power $1');
  s = s.replace(/%/g, ' percent').replace(/ ?× ?/g, ' times ').replace(/ ?÷ ?/g, ' divided by ').replace(/ ?\+ ?/g, ' plus ').replace(/(\w|\?|\)) - (?=[\w?(])/g, '$1 minus ').replace(/(^|[\s(])-(?=\d)/g, '$1minus ');
  s = s.replace(/ = \?(?=\s*$)/, ' equals what?').replace(/ ?= ?/g, ' equals ');
  s = s.replace(/, \?(?=\s*$)/, ', what comes next?').replace(/^ \? /, ' What number ').replace(/ \?(?=[ ,])/g, ' blank');
  return s.replace(/\s+/g, ' ').replace(/ ([,.?])/g, '$1').trim();
}

const engine = () => (typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null);
/** True when this browser can read aloud. */
export const canSpeak = () => !!engine();

/** Speak a text now, cutting off whatever is being read. @returns {boolean} false when there is no voice */
export function say(text, { rate = 0.95, pitch = 1, volume = 1, onend = null } = {}) {
  const e = engine(); if (!e || !text) return false;
  try {
    const u = new window.SpeechSynthesisUtterance(String(text));
    u.lang = 'en-US'; u.rate = rate; u.pitch = pitch; u.volume = Math.max(0, Math.min(1, volume)); if (onend) u.onend = u.onerror = onend;
    e.cancel(); e.speak(u); return true;
  } catch { return false; }
}
export function hush() { try { engine()?.cancel(); } catch { /* no voice here */ } }
