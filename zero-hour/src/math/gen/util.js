// ZERO HOUR math engine: shared helpers for the problem generators.
// A generator is gen(r, L, o): r is the seeded rng, L the level 1..10, o the options { quick, deep, kind }.
// It returns { prompt, answer, type?, unit?, hints, explain, visual?, simplest?, forms? }; catalog.js finishes the Problem.
export { gcd, lcm, simp, frac, fracS, mixedStr, dstr, dfix, grp, par } from '../num.js';

/** Integer that grows linearly from a (level 1) to b (level 10). */
export const ramp = (L, a, b) => Math.round(a + ((b - a) * (L - 1)) / 9);
/** Per-level table: at(L, [v1, v2, ...]); the last value repeats for higher levels. */
export const at = (L, arr) => arr[Math.min(arr.length, Math.max(1, L)) - 1];

/**
 * Pick the problem template ("kind") for this problem.
 * list entries are 'name' or [name, weight, steps]. steps > 1 marks a multi-step template: left out when
 * o.quick (combat), favoured when o.deep (terminals). o.kind forces a template (spaced re-ask of a variant).
 * Stores the choice on o._kind / o._steps for the catalogue wrapper.
 */
export function K(r, o, list) {
  let opts = list.map((e) => (typeof e === 'string' ? [e, 1, 1] : [e[0], e[1] ?? 1, e[2] ?? 1]));
  let chosen = o.kind ? opts.find((e) => e[0] === o.kind) : null;
  if (!chosen) {
    if (o.quick) { const q = opts.filter((e) => e[2] <= 1); if (q.length) opts = q; }
    else if (o.deep) opts = opts.map((e) => [e[0], e[1] * (e[2] > 1 ? 4 : 1), e[2]]);
    let total = 0;
    for (const e of opts) total += e[1];
    let x = r.next() * total;
    chosen = opts[opts.length - 1];
    for (const e of opts) { x -= e[1]; if (x < 0) { chosen = e; break; } }
  }
  o._kind = chosen[0]; o._steps = chosen[2];
  return chosen[0];
}

/**
 * Flavour a prompt for the fiction. With probability p one of the candidates [text, unit] replaces the bare
 * prompt, provided it still fits the wrist screen. Always consumes the same amount of randomness.
 * @returns {{ prompt: string, unit: string | undefined }}
 */
export function F(r, p, bare, cands, bareUnit) {
  const use = r.next() < p;
  const c = cands[r.int(0, cands.length - 1)];
  if (use && c && c[0].length <= 60) return { prompt: c[0], unit: c[1] };
  return { prompt: bare, unit: bareUnit };
}
