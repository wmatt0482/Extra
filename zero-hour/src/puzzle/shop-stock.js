// Stream PUZZLES. What Tess Okafor sells at Okafor Salvage & Supply, and the sums behind her deals.
// Prices are credits. A deal is an optional sum about the real price on the counter: get it right and Tess
// rings up the better price. Nothing is lost by skipping it or by getting it wrong.
import { clamp, grp, makeRng, hashStr } from './mathlite.js';

/** Catalogue sections, in tab order. */
export const GROUPS = [
  { id: 'offers', name: 'Tess\u2019s specials', blurb: 'One of each. When they are gone, they are gone.' },
  { id: 'weapons', name: 'Weapons', blurb: 'Salvaged, rebuilt and test-fired out the back.' },
  { id: 'supplies', name: 'Supplies', blurb: 'Cells, shells and patches. Cases cost less per pack.' },
  { id: 'upgrades', name: 'Gear', blurb: 'A helper drone and suit upgrades. Each one has two stages.' },
  { id: 'link', name: 'LINK displays', blurb: 'New colours for the wrist screen. Looks only.' },
];

/**
 * The catalogue. kind: weapon | ammo | item | service | upgrade | theme | pack.
 * `deal`: discount (a cut on the sticker), bundle (case price per pack), change (change from a chip).
 * `from`: number of finished story missions before Tess stocks it.
 */
export const STOCK = [
  { id: 'special.fieldkit', group: 'offers', kind: 'pack', name: 'Field kit', desc: 'Two medkits and a full patch-up, packed and ready.', price: 150, was: 200, stock: 1, icon: 'medkit',
    gives: [{ item: 'medkit', n: 2 }, { service: 'patch' }] },
  { id: 'special.loader', group: 'offers', kind: 'pack', name: 'Loader\u2019s crate', desc: '120 pulse cells and 24 arc shells for whatever you carry.', price: 140, was: 220, stock: 1, icon: 'ammo', from: 1,
    gives: [{ ammo: 'carbine', n: 120 }, { ammo: 'scatter', n: 24 }], needsAny: ['carbine', 'scatter'] },
  { id: 'special.rail', group: 'offers', kind: 'pack', name: 'Rail bundle', desc: '8 rail slugs and a medkit. Somebody ordered it and never came back.', price: 160, was: 260, stock: 1, icon: 'ammo', from: 3,
    gives: [{ ammo: 'lance', n: 8 }, { item: 'medkit', n: 1 }], needsAny: ['lance'] },

  { id: 'carbine', group: 'weapons', kind: 'weapon', weapon: 'carbine', name: 'PULSE carbine', desc: 'Automatic pulse carbine. Thirty shots a cell and steady at range.', price: 600, deal: 'discount', icon: 'ammo' },
  { id: 'scatter', group: 'weapons', kind: 'weapon', weapon: 'scatter', name: 'ARC scattergun', desc: 'Eight arc pellets a shot. Clears a doorway in one pull.', price: 760, deal: 'discount', icon: 'ammo', from: 1 },
  { id: 'lance', group: 'weapons', kind: 'weapon', weapon: 'lance', name: 'RAIL lance', desc: 'Charged rail shot that goes straight through three machines in a line.', price: 1200, deal: 'discount', icon: 'ammo', from: 2 },

  { id: 'medkit', group: 'supplies', kind: 'item', item: 'medkit', n: 1, name: 'Medkit', desc: 'Restores 60 health. Carry them for when it goes wrong.', price: 80, deal: 'change', qty: true, icon: 'medkit' },
  { id: 'medkit.case', group: 'supplies', kind: 'item', item: 'medkit', n: 3, name: 'Medkit case', desc: 'Three medkits in a carry case.', price: 240, unit: 80, packs: 3, per: 'medkit', deal: 'bundle', icon: 'medkit' },
  { id: 'patch', group: 'supplies', kind: 'service', name: 'Patch-up', desc: 'Tess patches the suit: health and shield back to full, right now.', price: 40, deal: 'change', icon: 'shield' },
  { id: 'cells.carbine', group: 'supplies', kind: 'ammo', weapon: 'carbine', n: 60, name: 'Pulse cells', desc: 'A pack of 60 shots for the PULSE carbine.', price: 50, deal: 'change', qty: true, icon: 'ammo' },
  { id: 'cells.carbine.case', group: 'supplies', kind: 'ammo', weapon: 'carbine', n: 180, name: 'Pulse cell case', desc: 'Three packs: 180 shots for the PULSE carbine.', price: 150, unit: 50, packs: 3, per: 'pack', deal: 'bundle', icon: 'ammo' },
  { id: 'cells.scatter', group: 'supplies', kind: 'ammo', weapon: 'scatter', n: 12, name: 'Arc shells', desc: 'A box of 12 shells for the ARC scattergun.', price: 60, deal: 'change', qty: true, icon: 'ammo' },
  { id: 'cells.scatter.case', group: 'supplies', kind: 'ammo', weapon: 'scatter', n: 36, name: 'Arc shell case', desc: 'Three boxes: 36 shells for the ARC scattergun.', price: 180, unit: 60, packs: 3, per: 'box', deal: 'bundle', icon: 'ammo' },
  { id: 'cells.lance', group: 'supplies', kind: 'ammo', weapon: 'lance', n: 4, name: 'Rail slugs', desc: 'Four slugs for the RAIL lance.', price: 90, deal: 'change', qty: true, icon: 'ammo' },

  { id: 'porter', group: 'upgrades', kind: 'upgrade', upgrade: 'porter', name: 'Porter drone', desc: 'A utility drone that flies at your shoulder and fetches what machines drop. Stage 2 flies further and brings supplies too.', prices: [280, 480], deal: 'discount', icon: 'drone' },
  { id: 'core_rack', group: 'upgrades', kind: 'upgrade', upgrade: 'core_rack', name: 'Core rack', desc: 'Carry one more charge core.', prices: [300, 550], deal: 'discount', icon: 'core' },
  { id: 'plating', group: 'upgrades', kind: 'upgrade', upgrade: 'plating', name: 'Suit plating', desc: '+20 maximum health.', prices: [350, 650], deal: 'discount', icon: 'shield' },
  { id: 'capacitor', group: 'upgrades', kind: 'upgrade', upgrade: 'capacitor', name: 'Shield capacitor', desc: '+20 maximum shield.', prices: [350, 650], deal: 'discount', icon: 'shield' },
  { id: 'medkit_pouch', group: 'upgrades', kind: 'upgrade', upgrade: 'medkit_pouch', name: 'Medkit pouch', desc: 'Carry one more medkit.', prices: [200, 400], deal: 'discount', icon: 'medkit' },
  { id: 'magnet', group: 'upgrades', kind: 'upgrade', upgrade: 'magnet', name: 'Salvage magnet', desc: 'Pickups fly to you from further away.', prices: [150, 300], deal: 'discount', icon: 'credits' },
  { id: 'scanner', group: 'upgrades', kind: 'upgrade', upgrade: 'scanner', name: 'Salvage scanner', desc: 'Machines drop 25% more credits.', prices: [250, 450], deal: 'discount', icon: 'credits' },

  { id: 'theme.amber', group: 'link', kind: 'theme', theme: 'amber', name: 'Calder Amber', desc: 'The standard issue LINK display.', price: 0, icon: 'screen' },
  { id: 'theme.tide', group: 'link', kind: 'theme', theme: 'tide', name: 'Tidewater', desc: 'LINK display in harbour green.', price: 120, deal: 'discount', icon: 'screen' },
  { id: 'theme.signal', group: 'link', kind: 'theme', theme: 'signal', name: 'Signal Red', desc: 'LINK display in warning-lamp red.', price: 120, deal: 'discount', icon: 'screen' },
  { id: 'theme.frost', group: 'link', kind: 'theme', theme: 'frost', name: 'Harbor Frost', desc: 'LINK display in cold dock-light blue.', price: 160, deal: 'discount', icon: 'screen' },
];

const CHIPS = [50, 100, 200, 500, 1000, 2000, 5000];
const cr = (n) => `${grp(n)} cr`;
const FRACTIONS = [[10, 'a tenth'], [5, 'a fifth'], [4, 'a quarter']];

/** Whole-number percentages that leave a whole-credit price, best first for the level. */
function percentFor(P, L, r) {
  const pool = L <= 5 ? [10, 20, 25] : L <= 7 ? [15, 20, 25, 30, 10] : [12, 15, 18, 22, 24, 35, 30];
  const ok = pool.filter((p) => Number.isInteger((P * p) / 100) && p <= 30);
  return ok.length ? r.pick(ok) : 10;
}

/**
 * Build the deal Tess offers on a price.
 * @param {{ id: string, name: string, deal: string, unit?: number, packs?: number, per?: string }} item catalogue entry
 * @param {number} P    list price of what is on the counter (quantity included)
 * @param {number} L    level 1..10 (see mathlite levelOfGrade)
 * @param {number} seed changes after every purchase, so a repeat buy gets a new sum
 * @param {number} [qty] packs on the counter (change deals)
 * @returns {{ kind: string, tag: string, pitch: string, ask: string, unit: string, answer: number, better: number, skill: string,
 *   hints: string[], explain: string[], prompt: string } | null}
 */
export function makeDeal(item, P, L, seed, qty = 1) {
  if (!item.deal || !(P > 0)) return null;
  L = clamp(Math.round(L || 4), 1, 10);
  const r = makeRng(hashStr(`${item.id}:${seed}:${L}:${qty}`));
  const nm = item.name;

  if (item.deal === 'discount') {
    if (L <= 3) {                                    // so many credits off: a subtraction
      const steps = (L <= 2 ? [0.1] : [0.1, 0.15, 0.2]).map((f) => Math.max(10, Math.round((P * f) / 10) * 10));
      const off = r.pick(steps), ans = P - off;
      return { kind: 'discount', tag: `${cr(off)} OFF`, answer: ans, better: ans, ask: 'YOU PAY', unit: 'cr', skill: P >= 100 ? 'sub.3digit' : 'sub.2digit',
        pitch: `Sticker on the ${nm} says ${cr(P)}. I will take ${cr(off)} off if you can tell me what that leaves.`,
        prompt: `${nm}: ${cr(P)} with ${cr(off)} off. What do you pay?`,
        hints: [`Take ${grp(off)} away from ${grp(P)}.`, `Count back in tens from ${grp(P)}: ${off / 10} tens.`],
        explain: [`${grp(P)} \u2212 ${grp(off)} = ${grp(ans)}`, `You pay ${cr(ans)}.`] };
    }
    if (L === 4) {                                   // a fraction off
      const ok = FRACTIONS.filter(([d]) => Number.isInteger(P / d)), [d, word] = ok.length ? r.pick(ok) : FRACTIONS[0];
      const off = P / d, ans = P - off;
      return { kind: 'discount', tag: `${word.toUpperCase()} OFF`, answer: ans, better: ans, ask: 'YOU PAY', unit: 'cr', skill: 'frac.ofquantity',
        pitch: `The ${nm} is ${cr(P)} on the sticker. Today it is ${word} off. Work out what you pay and that is the price.`,
        prompt: `${nm}: ${cr(P)} with ${word} off. What do you pay?`,
        hints: [`First find ${word} of ${grp(P)}: divide it by ${d}.`, `${grp(P)} \u00f7 ${d} is the saving. Take the saving away from ${grp(P)}.`],
        explain: [`${word[0].toUpperCase() + word.slice(1)} of ${grp(P)}: ${grp(P)} \u00f7 ${d} = ${grp(off)}`, `${grp(P)} \u2212 ${grp(off)} = ${grp(ans)}`, `You pay ${cr(ans)}.`] };
    }
    if (L >= 9 && Number.isInteger(P * 0.9 * 0.8) && r.bool(0.6)) {  // two cuts, one after the other
      const mid = P * 0.8, ans = mid * 0.9;
      return { kind: 'discount', tag: '20% THEN 10% OFF', answer: ans, better: ans, ask: 'YOU PAY', unit: 'cr', skill: 'pct.discount',
        pitch: `${nm}, ${cr(P)}. It is 20% off, and regulars get another 10% off the sale price. That is not the same as 30% off. What do you pay?`,
        prompt: `${nm}: ${cr(P)}, 20% off, then 10% off the sale price. What do you pay?`,
        hints: ['Do the cuts one at a time. 20% off leaves 80% of the price.', `80% of ${grp(P)} is the sale price. Then 10% off that leaves 90% of it.`],
        explain: [`80% of ${grp(P)} = ${grp(mid)}`, `90% of ${grp(mid)} = ${grp(ans)}`, `You pay ${cr(ans)}, which is 28% off, not 30%.`] };
    }
    const p = percentFor(P, L, r), off = (P * p) / 100, ans = P - off;
    const ten = P / 10, parts = p % 10 === 0 ? `${p / 10} lots of 10%` : p % 5 === 0 ? `${Math.floor(p / 10)} lots of 10% and one 5% (half of 10%)` : `${p} lots of 1%`;
    return { kind: 'discount', tag: `${p}% OFF`, answer: ans, better: ans, ask: 'YOU PAY', unit: 'cr', skill: 'pct.discount',
      pitch: `The ${nm} is ${cr(P)} on the sticker and ${p}% off today. Tell me the sale price and I will ring it up.`,
      prompt: `${nm}: ${cr(P)} with ${p}% off. What do you pay?`,
      hints: [p % 5 === 0 ? `10% of ${grp(P)} is ${grp(ten)}. Build ${p}% from that: ${parts}.` : `1% of ${grp(P)} is ${grp(P / 100)}. ${p}% is ${p} times that.`,
        `Find ${p}% of ${grp(P)}, then take it away from ${grp(P)}. Or go straight to ${100 - p}% of ${grp(P)}.`],
      explain: [`${p}% of ${grp(P)} = ${grp(off)}`, `${grp(P)} \u2212 ${grp(off)} = ${grp(ans)}`, `You pay ${cr(ans)}.`] };
  }

  if (item.deal === 'bundle') {
    const n = item.packs || 3, s = item.unit || P / n, per = item.per || 'pack';
    const u = L <= 4 ? s - 10 : Math.round(s * 0.86), B = u * n;
    if (L <= 2) {                                    // too early for division: build the case price
      return { kind: 'bundle', tag: `${cr(u)} EACH`, answer: B, better: B, ask: 'CASE PRICE', unit: 'cr', skill: 'mul.mixed',
        pitch: `Singles are ${cr(s)} each. In the case I count them at ${cr(u)} each, and there are ${n} in it. What is the case price?`,
        prompt: `${n} at ${cr(u)} each. What is the case price?`,
        hints: [`Add ${u} ${n} times: ${Array(n).fill(u).join(' + ')}.`, `${n} \u00d7 ${u / 10} tens.`],
        explain: [`${Array(n).fill(u).join(' + ')} = ${grp(B)}`, `The case is ${cr(B)}, not ${cr(s * n)}.`] };
    }
    if (L >= 7) {                                    // two steps: the unit price, then the saving on each
      return { kind: 'bundle', tag: `CASE ${cr(B)}`, answer: s - u, better: B, ask: `SAVED PER ${per.toUpperCase()}`, unit: 'cr', skill: 'ratio.unitrate',
        pitch: `Singles are ${cr(s)} each. I will do the case of ${n} for ${cr(B)}. How much does that save you on each ${per}?`,
        prompt: `Singles ${cr(s)} each; a case of ${n} for ${cr(B)}. How much is saved per ${per}?`,
        hints: [`Find the price of one ${per} in the case first: ${grp(B)} \u00f7 ${n}.`, `Then compare it with the single price: ${grp(s)} take away the case price for one.`],
        explain: [`${grp(B)} \u00f7 ${n} = ${grp(u)} per ${per} in the case`, `${grp(s)} \u2212 ${grp(u)} = ${grp(s - u)}`, `${cr(s - u)} saved on each ${per}.`] };
    }
    return { kind: 'bundle', tag: `CASE ${cr(B)}`, answer: u, better: B, ask: `PRICE PER ${per.toUpperCase()}`, unit: 'cr', skill: L >= 6 ? 'ratio.unitrate' : 'div.facts',
      pitch: `Singles are ${cr(s)} each, so ${n} would be ${cr(s * n)}. I will do the case for ${cr(B)}. What does each ${per} cost you then?`,
      prompt: `A case of ${n} for ${cr(B)}. What is the price per ${per}?`,
      hints: [`Share ${grp(B)} between the ${n}: ${grp(B)} \u00f7 ${n}.`,
        B % (n * 10) === 0 ? `${grp(B)} is ${B / 10} tens. Share the ${B / 10} tens between ${n}.` : `Split ${grp(B)} into easy pieces: ${grp(Math.floor(B / (n * 10)) * n * 10)} and ${grp(B % (n * 10))}. Divide each by ${n}.`],
      explain: [`${grp(B)} \u00f7 ${n} = ${grp(u)}`, `${cr(u)} per ${per}, down from ${cr(s)}.`] };
  }

  if (item.deal === 'change') {
    const each = qty > 1 ? P / qty : P;
    if (L >= 6) {                                    // regulars' percentage instead of a subtraction
      const p = L >= 8 ? [15, 12, 10].find((x) => Number.isInteger((P * x) / 100)) || 10 : 10, off = Math.round((P * p) / 100), ans = P - off;
      return { kind: 'change', tag: `${p}% OFF`, answer: ans, better: ans, ask: 'YOU PAY', unit: 'cr', skill: 'pct.discount',
        pitch: `${qty > 1 ? `${qty} at ${cr(each)} each` : `${nm}, ${cr(P)}`}. Regulars get ${p}% off supplies. Tell me what you pay and you are a regular.`,
        prompt: `${qty > 1 ? `${qty} at ${cr(each)} each` : cr(P)} with ${p}% off. What do you pay?`,
        hints: [qty > 1 ? `Find the total first: ${qty} \u00d7 ${grp(each)}. Then find ${p}% of it.` : `10% of ${grp(P)} is ${grp(P / 10)}.${p === 15 ? ' 5% is half of that.' : p === 12 ? ` 1% is ${grp(P / 100)}.` : ''}`,
          `Take the ${p}% away from ${grp(P)}. Or go straight to ${100 - p}% of ${grp(P)}.`],
        explain: [...(qty > 1 ? [`${qty} \u00d7 ${grp(each)} = ${grp(P)}`] : []), `${p}% of ${grp(P)} = ${grp(off)}`, `${grp(P)} \u2212 ${grp(off)} = ${grp(ans)}`, `You pay ${cr(ans)}.`] };
    }
    const chip = L >= 4 ? (P < 400 ? 500 : P < 900 ? 1000 : 2000) : CHIPS.find((c) => c > P) || P + 100, change = chip - P;
    const better = Math.max(1, Math.round(P * 0.9));
    const first = qty > 1 ? [`First the total: ${qty} \u00d7 ${grp(each)} = ${grp(P)}.`] : [];
    return { kind: 'change', tag: `PAY ${cr(better)}`, answer: change, better, ask: 'CHANGE DUE', unit: 'cr', skill: qty > 1 ? 'mul.mixed' : P >= 100 ? 'sub.3digit' : 'sub.2digit',
      pitch: qty > 1
        ? `${qty} at ${cr(each)} each. You hand me a ${cr(chip)} chip. What change do I owe you? Get it right and I will ring up ${cr(better)} instead.`
        : `${nm}, ${cr(P)}. You hand me a ${cr(chip)} chip. What change do I owe you? Get it right and I will ring up ${cr(better)} instead.`,
      prompt: `${qty > 1 ? `${qty} at ${cr(each)} each` : cr(P)}, paid with a ${cr(chip)} chip. How much change?`,
      hints: [qty > 1 ? `Find the total first: ${qty} \u00d7 ${grp(each)}. Then take it away from ${grp(chip)}.` : `Change is what is left: ${grp(chip)} take away ${grp(P)}.`,
        `Count up from ${grp(P)} to ${grp(chip)}: first to the next ten or hundred, then the rest.`],
      explain: [...first, `${grp(chip)} \u2212 ${grp(P)} = ${grp(change)}`, `${cr(change)} change.`] };
  }
  return null;
}

/** Things Tess says. `pick(kind, n)` cycles through a list so repeats are spaced out. */
export const LINES = {
  hello: ['Relay. Still in one piece, I see. Look around, and do the sums if you want my better prices.', 'Back again. Stock is on the shelves and the kettle is on.', 'You fix the grid, I keep you supplied. Fair trade.'],
  bought: ['Good choice. Mind how you go out there.', 'Done. That one will not let you down.', 'Rung up. Bring it back in one piece.', 'Sold. Juno says hello, by the way.'],
  right: ['That is the number. Deal.', 'Spot on. The better price is yours.', 'Sharp. I will ring that up.', 'Right first time, near enough. Deal.'],
  wrong: ['Not what my till says. Have another go, there is no rush.', 'Close the gap and try again. The deal is not going anywhere.', 'Not yet. Take it a step at a time.'],
  poor: ['You are a little short for that one. Salvage pays, and so does Juno.', 'Not enough credits yet. It will still be here.'],
  full: ['You cannot carry any more of those.', 'No room for that. Use some first.'],
  owned: ['You already have that one.'],
  need: ['No use to you without the weapon it fits.'],
  later: ['Not in yet. I am waiting on a delivery that has to get past the machines.'],
  theme: ['There. Looks good on you.'],
};
