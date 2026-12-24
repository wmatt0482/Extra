// Stream PUZZLES. G.shop (contract 5.11): Tess's counter at Okafor Salvage & Supply.
//   G.shop.open(vendorId)   full-screen counter: mode 'menu', input context 'ui', pointer free
//   G.shop.close()          back to play
//   G.shop.catalog          [{ id, name, desc, price, group, kind, icon }]
// Buying spends G.economy credits (reason 'purchase') and grants through G.weapons, G.inventory, G.player and
// G.wrist. "Tess's deal" is optional: do the sum about the price on the counter and she rings up the better
// price. A wrong answer costs nothing; she gives a hint and the deal stays open. The till always shows the
// budget arithmetic: sticker, saving, to pay, credits now, credits after.
import { mathFor, checkNum, grp, clamp } from './mathlite.js';
import { h, fill, field, stepper } from './parts.js';
import { GROUPS, STOCK, LINES, makeDeal } from './shop-stock.js';

const BY_ID = Object.fromEntries(STOCK.map((x) => [x.id, x]));
const SKILL_SETS = { discount: ['pct.discount', 'pct.ofquantity', /^pct/], bundle: ['ratio.unitrate', 'div.facts', /^div/], change: ['sub.3digit', 'sub.2digit', /^sub/] };
const NOTE = { owned: 'OWNED', max: 'FULLY FITTED', full: 'NO ROOM', need: 'NEEDS THE WEAPON', later: 'NOT IN YET', gone: 'SOLD OUT', poor: 'NOT ENOUGH CREDITS', using: 'IN USE' };
const cr = (n) => `${grp(n)} cr`;

export default {
  name: 'shop', always: true,

  init(G) {
    const M = mathFor(G);
    // fallbacks, used only when the campaign systems are missing (dev bench)
    const mem = { credits: 900, items: {}, upgrades: {}, weapons: new Set(['sidearm']), slice: null };
    let ui = null, open = false, vendor = 'okafor', virtualLock = false, boughtThisVisit = 0;
    let group = 'weapons', selId = null, qty = 1, said = {}, devLevel = null;
    const deals = new Map();            // "<id>|<qty>" -> { deal, problem, t0, spent, misses, hints, done }

    if (!document.querySelector('link[data-zp]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.zp = '1';
      l.href = new URL('../../css/puzzle.css', import.meta.url).href; document.head.appendChild(l);
    }

    // ---- state behind the counter ------------------------------------------------------------------
    const DEFAULTS = { themes: ['amber'], theme: 'amber', stock: {}, count: {}, bought: 0, saved: 0, deals: 0 };
    function slice() {
      if (G.save?.active?.()) { try { const s = G.save.slice('shop', DEFAULTS); for (const k of Object.keys(DEFAULTS)) if (s[k] == null) s[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); return s; } catch { /* storage blocked: keep going in memory */ } }
      return (mem.slice ||= JSON.parse(JSON.stringify(DEFAULTS)));
    }
    const commit = () => { try { if (G.save?.active?.()) G.save.commit(); } catch { /* storage blocked */ } };
    const credits = () => (G.economy ? G.economy.credits : mem.credits);
    const spend = (n) => (G.economy ? G.economy.spend(n, 'purchase') : mem.credits >= n ? ((mem.credits -= n), true) : false);
    const refund = (n) => { if (G.economy) G.economy.add(n, 'refund'); else mem.credits += n; };
    /** Finished story missions: Tess's stock grows with them. */
    function chapter() {
      try { const l = G.missions?.list?.(); if (Array.isArray(l)) return l.filter((m) => m.state === 'done' && !m.side && !m.dev).length; } catch { /* campaign not ready */ }
      return G.missions ? 0 : 9;
    }
    const hasWeapon = (id) => (G.weapons ? !!G.weapons.has?.(id) : mem.weapons.has(id));
    const upLevel = (id) => (G.inventory?.upgradeLevel ? G.inventory.upgradeLevel(id) : mem.upgrades[id] || 0);
    const upDef = (it) => { const d = G.inventory?.upgradeDefs?.[it.upgrade]; return { max: d?.max ?? it.prices.length, cost: Array.isArray(d?.cost) ? d.cost : it.prices }; };
    const itemSpace = (id) => (G.inventory?.space ? G.inventory.space(id) : Math.max(0, 3 - (mem.items[id] || 0)));
    function ammoRoom(id) {
      if (!G.weapons) return 999;
      const max = G.weapons.defs?.[id]?.reserveMax, st = G.weapons.ammo?.(id);
      return Number.isFinite(max) && st ? Math.max(0, max - st.reserve) : 999;
    }
    const patchNeeded = () => { const p = G.player; return !p || p.health < p.maxHealth || p.shield < p.maxShield; };
    const stockKey = (it) => `${it.id}@${chapter()}`;

    /** Would this part of a pack do anything for the player right now? */
    const useful = (g) => (g.item ? itemSpace(g.item) > 0 : g.ammo ? hasWeapon(g.ammo) && ammoRoom(g.ammo) > 0 : patchNeeded());

    /** Why an item cannot be bought right now, or 'ok'. */
    function stateOf(it, n = 1) {
      if (it.kind === 'weapon' && hasWeapon(it.weapon)) return 'owned';
      if ((it.from || 0) > chapter()) return 'later';
      if (it.kind === 'weapon') return 'ok';
      if (it.kind === 'upgrade') return upLevel(it.upgrade) >= upDef(it).max ? 'max' : 'ok';
      if (it.kind === 'theme') return slice().theme === it.theme ? 'using' : slice().themes.includes(it.theme) ? 'owned' : 'ok';
      if (it.kind === 'ammo') return !hasWeapon(it.weapon) ? 'need' : ammoRoom(it.weapon) <= 0 ? 'full' : 'ok';
      if (it.kind === 'item') return itemSpace(it.item) < it.n * n ? 'full' : 'ok';
      if (it.kind === 'service') return patchNeeded() ? 'ok' : 'full';
      if (it.kind === 'pack') {
        if ((slice().stock[stockKey(it)] || 0) >= (it.stock || 1)) return 'gone';
        if (it.needsAny && !it.needsAny.some(hasWeapon)) return 'need';
        return it.gives.some((g) => (g.item || g.ammo) && useful(g)) ? 'ok' : 'full';
      }
      return 'ok';
    }
    const listPrice = (it, n = 1) => (it.kind === 'upgrade' ? upDef(it).cost[Math.min(upLevel(it.upgrade), upDef(it).cost.length - 1)] : it.price * n);
    const maxQty = (it) => (!it.qty ? 1 : clamp(it.kind === 'item' ? Math.floor(itemSpace(it.item) / it.n) : it.kind === 'ammo' ? Math.ceil(ammoRoom(it.weapon) / it.n) : 1, 1, 9));
    const dealKey = (it, n) => `${it.id}|${it.kind === 'upgrade' ? upLevel(it.upgrade) : n}`;

    /** The deal on an item at a quantity (made on first look, kept until bought). */
    function dealFor(it, n = 1) {
      if (!it.deal || it.price === 0) return null;
      const key = dealKey(it, n);
      let d = deals.get(key);
      if (!d) {
        const P = listPrice(it, n), L = devLevel ?? M.level(SKILL_SETS[it.deal], 4);
        const deal = makeDeal(it, P, L, (slice().count[it.id] || 0) + chapter() * 31, n);
        if (!deal || !(deal.better < P)) return null;
        const skill = M.skill([deal.skill, ...SKILL_SETS[it.deal]]);
        d = { key, deal, t0: 0, spent: 0, misses: 0, hints: 0, done: false, log: [],
          problem: { id: `shop:${key}:${slice().count[it.id] || 0}`, skill: skill || `shop.${it.deal}`, level: M.skillLevel(skill) ?? L, prompt: deal.prompt, answer: String(deal.answer), answerType: 'int', unit: deal.unit, hints: deal.hints, explain: deal.explain.join(' '), source: 'shop' } };
        deals.set(key, d);
      }
      return d;
    }

    /**
     * Price check for an item.
     * @param {string} id catalogue id @param {number} [n] quantity
     * @returns {{ id: string, state: string, list: number, pay: number, saving: number, deal: boolean, earned: boolean, credits: number, after: number } | null}
     */
    function quote(id, n = 1) {
      const it = BY_ID[id]; if (!it) return null;
      n = clamp(Math.round(n) || 1, 1, maxQty(it));
      const d = dealFor(it, n), list = it.was ? it.was * n : listPrice(it, n);
      const pay = it.was ? it.price * n : d?.done ? d.deal.better : listPrice(it, n);
      let state = stateOf(it, n);
      if (state === 'ok' && credits() < pay) state = 'poor';
      return { id, state, list, pay, saving: list - pay, deal: !!d && !d.done, earned: !!d?.done, credits: credits(), after: credits() - pay };
    }

    function grant(it, n) {
      const give = (g) => {
        if (g.item) return G.inventory?.add ? G.inventory.add(g.item, g.n) > 0 : ((mem.items[g.item] = (mem.items[g.item] || 0) + g.n), true);
        if (g.ammo) { if (hasWeapon(g.ammo)) G.weapons?.addAmmo?.(g.ammo, g.n); return true; }
        if (g.service === 'patch') { const p = G.player; p?.heal?.(p.maxHealth || 999); p?.addShield?.(p.maxShield || 999); return true; }
        return false;
      };
      if (it.kind === 'weapon') { if (G.weapons?.give) G.weapons.give(it.weapon, { equip: true }); else mem.weapons.add(it.weapon); return true; }
      if (it.kind === 'ammo') return give({ ammo: it.weapon, n: it.n * n });
      if (it.kind === 'item') return give({ item: it.item, n: it.n * n });
      if (it.kind === 'service') return give({ service: 'patch' });
      if (it.kind === 'upgrade') {
        if (G.inventory?.addUpgrade) return G.inventory.addUpgrade(it.upgrade);
        mem.upgrades[it.upgrade] = upLevel(it.upgrade) + 1;
        if (it.upgrade === 'core_rack' && G.charge) G.charge.max = 6 + mem.upgrades[it.upgrade];
        return true;
      }
      if (it.kind === 'theme') { const s = slice(); if (!s.themes.includes(it.theme)) s.themes.push(it.theme); s.theme = it.theme; G.wrist?.setTheme?.(it.theme); return true; }
      if (it.kind === 'pack') { let any = false; for (const g of it.gives) any = give(g) || any; slice().stock[stockKey(it)] = (slice().stock[stockKey(it)] || 0) + 1; return any; }
      return false;
    }

    /**
     * Buy an item (or switch to a LINK display you already own).
     * @param {string} id catalogue id @param {number} [n] quantity for supplies
     * @returns {{ ok: boolean, reason?: string, paid?: number, saved?: number }}
     */
    function buy(id, n = 1) {
      const it = BY_ID[id], q = quote(id, n);
      if (!it || !q) return { ok: false, reason: 'unknown' };
      n = clamp(Math.round(n) || 1, 1, maxQty(it));
      if (it.kind === 'theme' && q.state === 'owned') { slice().theme = it.theme; G.wrist?.setTheme?.(it.theme); commit(); G.bus.emit('shop:equip', { id, theme: it.theme }); return { ok: true, paid: 0, saved: 0 }; }
      if (q.state !== 'ok') return { ok: false, reason: q.state };
      if (!spend(q.pay)) return { ok: false, reason: 'poor' };
      let ok = false;
      try { ok = grant(it, n); } catch (e) { console.error('[shop] could not hand over', id, e); }
      if (!ok) { refund(q.pay); return { ok: false, reason: 'full' }; }
      const s = slice();
      s.count[it.id] = (s.count[it.id] || 0) + 1; s.bought++; s.saved += q.saving;
      deals.delete(dealKey(it, n));
      for (const k of [...deals.keys()]) if (k.startsWith(it.id + '|')) deals.delete(k);
      boughtThisVisit++;
      commit();
      G.bus.emit('shop:purchase', { id, name: it.name, kind: it.kind, qty: n, price: q.pay, list: q.list, saved: q.saving, vendor });
      return { ok: true, paid: q.pay, saved: q.saving };
    }

    // ---- the counter ---------------------------------------------------------------------------------
    const line = (kind) => { const a = LINES[kind] || ['']; said[kind] = ((said[kind] ?? -1) + 1) % a.length; return a[said[kind]]; };
    const visible = (g) => STOCK.filter((it) => it.group === g && !(it.kind === 'pack' && (it.from || 0) > chapter()));
    const sel = () => BY_ID[selId];

    function build() {
      const credEl = h('b', { class: 'zp-shop-cred' });
      const sayEl = h('span');
      const tabs = h('nav', { class: 'zp-shop-tabs', role: 'tablist', 'aria-label': 'Shelves' },
        GROUPS.map((g) => h('button', { class: 'zp-shop-tab', type: 'button', role: 'tab', data: { group: g.id }, onclick: () => { setGroup(g.id); focusRow(); } }, g.name, h('i'))));
      const blurb = h('p', { class: 'zp-shop-blurb' });
      const list = h('div', { class: 'zp-shop-list', role: 'listbox', 'aria-label': 'Stock' });
      const till = h('aside', { class: 'zp-shop-till', 'aria-live': 'polite' });
      const head = h('header', { class: 'zp-head zp-shop-head' },
        h('div', { class: 'zp-shop-sign' }, h('b', null, 'OKAFOR'), h('span', null, 'SALVAGE & SUPPLY')),
        h('h1', { class: 'zp-title' }, 'Tess\u2019s counter'),
        h('div', { class: 'zp-head-id' }, 'OLD TOWN \u00b7 LANTERN COURT'),
        h('div', { class: 'zp-shop-wallet' }, h('span', null, 'YOUR CREDITS'), credEl),
        h('button', { class: 'zp-x', type: 'button', onclick: () => close() }, h('kbd', null, 'ESC'), 'LEAVE'));
      const foot = h('footer', { class: 'zp-foot' },
        h('span', null, h('kbd', null, '\u2191\u2193'), 'browse', h('kbd', null, '\u2190\u2192'), 'shelf', h('kbd', null, '0\u20139'), 'answer a deal', h('kbd', null, 'H'), 'hint', h('kbd', null, 'B'), 'buy', h('kbd', null, 'ESC'), 'leave'),
        h('span', { class: 'zp-foot-r' }, 'DEALS ARE OPTIONAL \u00b7 NOTHING HERE IS TIMED'));
      const panel = h('div', { class: 'zp-term-panel zp-shop-panel' }, head,
        h('div', { class: 'zp-shop-body' }, h('div', { class: 'zp-shop-left' }, h('p', { class: 'zp-brief zp-shop-say' }, h('b', null, 'TESS'), sayEl), tabs, blurb, list), till), foot);
      const root = h('div', { class: 'zp-term zp-shop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Okafor Salvage and Supply. Tess\u2019s counter.' }, panel);
      ui = { root, panel, credEl, sayEl, tabs, blurb, list, till, f: null, qf: null, buyBtn: null, credShown: null };
    }

    function tess(text) { if (ui && text) { ui.sayEl.textContent = text; ui.sayEl.classList.remove('zp-shop-pop'); void ui.sayEl.offsetWidth; ui.sayEl.classList.add('zp-shop-pop'); } }

    function setGroup(g, keep) {
      group = g;
      const items = visible(g);
      if (!keep || !items.some((x) => x.id === selId)) { selId = (items.find((x) => stateOf(x) === 'ok') || items[0])?.id || null; qty = 1; }
      render();
    }
    function select(id) { if (id === selId) return; selId = id; qty = 1; render(); }
    function focusRow() { const r = ui?.list.querySelector('[aria-selected="true"]'); if (r) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); } }

    /** Item icon; LINK displays show a swatch in their own screen colours. */
    function ico(it, big) {
      const el = h('span', { class: 'zp-shop-ico' + (big ? ' big' : ''), 'aria-hidden': 'true' });
      const th = it.kind === 'theme' && G.wrist?.themes?.[it.theme];
      if (th) { el.style.setProperty('--sw', th.ink); el.style.setProperty('--swbg', th.glow); }
      return el;
    }

    function rowFor(it) {
      const q = quote(it.id, it.id === selId ? qty : 1), st = q.state;
      const lv = it.kind === 'upgrade' ? upLevel(it.upgrade) : 0, mx = it.kind === 'upgrade' ? upDef(it).max : 0;
      const sub = st !== 'ok' && st !== 'poor' ? NOTE[st]
        : it.kind === 'upgrade' ? `STAGE ${lv + 1} OF ${mx}`
        : it.kind === 'item' && G.inventory ? `CARRYING ${G.inventory.count(it.item)} OF ${G.inventory.max?.(it.item) ?? 3}`
        : it.kind === 'ammo' && G.weapons?.ammo?.(it.weapon) ? `RESERVE ${G.weapons.ammo(it.weapon).reserve}`
        : it.kind === 'pack' ? 'ONE ONLY' : '';
      const free = it.kind === 'theme' && (st === 'owned' || st === 'using' || it.price === 0);
      const price = free ? h('span', { class: 'zp-shop-price' }, st === 'using' ? 'IN USE' : 'YOURS')
        : st === 'owned' || st === 'max' || st === 'gone' ? h('span', { class: 'zp-shop-price' }, '\u2014')
        : h('span', { class: 'zp-shop-price' }, q.saving > 0 ? h('s', null, grp(q.list)) : null, h('b', null, grp(q.pay)), h('em', null, 'cr'));
      const d = st === 'ok' || st === 'poor' ? dealFor(it, it.id === selId ? qty : 1) : null;
      const tag = it.was && st !== 'gone' ? h('span', { class: 'zp-shop-tag special' }, 'SPECIAL') : d ? h('span', { class: 'zp-shop-tag' + (d.done ? ' won' : '') }, d.done ? 'DEAL WON' : 'DEAL') : h('span');
      return h('button', { class: 'zp-shop-row', type: 'button', role: 'option', 'aria-selected': it.id === selId ? 'true' : 'false', tabindex: it.id === selId ? '0' : '-1', data: { id: it.id, state: st, icon: it.icon || '' },
        onclick: () => select(it.id), onfocus: () => select(it.id), ondblclick: () => tryBuy() },
      ico(it), h('span', { class: 'zp-shop-name' }, h('b', null, it.name), h('small', null, sub)), tag, price);
    }

    function receipt(it, q, d) {
      const rows = [];
      const row = (label, value, cls) => rows.push(h('div', { class: 'zp-shop-r ' + (cls || '') }, h('span', null, label), h('b', null, value)));
      row(qty > 1 ? `${it.name} \u00d7 ${qty}  (${grp(it.price)} each)` : it.kind === 'upgrade' ? `${it.name}, stage ${upLevel(it.upgrade) + 1}` : it.name, grp(q.list));
      if (it.was) row('Tess\u2019s special', `\u2212 ${grp(q.saving)}`, 'save');
      else if (d?.done) row(`Tess\u2019s deal \u00b7 ${d.deal.tag.toLowerCase()}`, `\u2212 ${grp(q.saving)}`, 'save');
      else if (d) row('Tess\u2019s deal', 'do the sum', 'open');
      rows.push(h('div', { class: 'zp-shop-rule' }));
      row('TO PAY', cr(q.pay), 'total');
      row(`Left after:  ${grp(q.credits)} \u2212 ${grp(q.pay)}`, q.after >= 0 ? grp(q.after) : `short by ${grp(-q.after)}`, q.after >= 0 ? 'after' : 'after short');
      return h('div', { class: 'zp-shop-receipt', role: 'table', 'aria-label': 'Till receipt' }, h('div', { class: 'zp-cap' }, 'Till'), rows);
    }

    function dealCard(it, q, d) {
      if (!d || !(q.state === 'ok' || q.state === 'poor')) return null;
      const fb = h('div', { class: 'zp-shop-fb', role: 'status' });
      if (d.done) return h('div', { class: 'zp-shop-deal won' }, h('div', { class: 'zp-shop-dealhead' }, h('span', null, 'TESS\u2019S DEAL'), h('b', null, d.deal.tag)),
        h('p', { class: 'zp-shop-pitch' }, `Worked out: ${d.deal.explain[d.deal.explain.length - 2] || d.deal.explain[0]}. You save ${cr(q.saving)}.`));
      const f = field({ id: 'deal', label: d.deal.ask, aria: `${d.deal.ask} in credits`, kind: 'int', max: 6, width: 6.5, unit: d.deal.unit });
      ui.f = f;
      const hintBtn = h('button', { class: 'zp-btn zp-shop-hint', type: 'button', onclick: () => hintDeal() }, h('kbd', null, 'H'), 'HINT');
      for (const e of d.log) fb.append(h('p', { class: 'zp-shop-fbline ' + e.kind }, e.text));
      return h('div', { class: 'zp-shop-deal' }, h('div', { class: 'zp-shop-dealhead' }, h('span', null, 'TESS\u2019S DEAL \u00b7 OPTIONAL'), h('b', null, d.deal.tag)),
        h('p', { class: 'zp-shop-pitch' }, d.deal.pitch),
        h('div', { class: 'zp-shop-dealrow' }, f.el, h('button', { class: 'zp-btn zp-shop-check', type: 'button', onclick: () => checkDeal() }, h('kbd', null, 'ENTER'), 'CHECK'), hintBtn), fb);
    }

    function render() {
      if (!ui) return;
      const c = credits();
      ui.credEl.textContent = grp(c);
      if (ui.credShown != null && ui.credShown !== c) { ui.credEl.classList.remove('zp-shop-tick'); void ui.credEl.offsetWidth; ui.credEl.classList.add('zp-shop-tick'); }
      ui.credShown = c;
      for (const b of ui.tabs.children) {
        const on = b.dataset.group === group, items = visible(b.dataset.group);
        b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; b.hidden = !items.length;
        b.lastChild.textContent = b.dataset.group === 'offers' ? String(items.filter((x) => stateOf(x) === 'ok').length || '') : '';
      }
      ui.blurb.textContent = GROUPS.find((g) => g.id === group)?.blurb || '';
      const hadFocus = ui.list.contains(document.activeElement);
      fill(ui.list, visible(group).map(rowFor));
      if (hadFocus) focusRow();
      renderTill();
    }

    function renderTill() {
      const it = sel(); ui.f = null; ui.qf = null; ui.buyBtn = null;
      if (!it) { fill(ui.till, h('p', { class: 'zp-shop-empty' }, 'Nothing on this shelf today.')); return; }
      qty = clamp(qty, 1, maxQty(it));
      const q = quote(it.id, qty), d = q.state === 'ok' || q.state === 'poor' ? dealFor(it, qty) : null;
      if (d && !d.done && !d.t0) d.t0 = performance.now();
      const owned = it.kind === 'theme' && q.state === 'owned';
      let qRow = null;
      if (it.qty && maxQty(it) > 1 && (q.state === 'ok' || q.state === 'poor')) {
        ui.qf = stepper({ id: 'qty', label: 'HOW MANY', aria: 'how many', kind: 'int', max: 1, width: 2.2, lo: 1, hi: maxQty(it), value: String(qty),
          onInput: (f) => { const v = clamp(f.num() || 1, 1, maxQty(it)); if (String(v) !== f.value) f.set(String(v), true); if (v !== qty) { qty = v; const keep = document.activeElement === f.el; render(); if (keep) ui.qf?.focus(); } } });
        qRow = h('div', { class: 'zp-shop-qty' }, ui.qf.el, h('span', null, `${it.kind === 'ammo' ? `${it.n * qty} ${it.weapon === 'lance' ? 'slugs' : it.weapon === 'scatter' ? 'shells' : 'shots'}` : `${it.n * qty} to carry`}`));
      }
      const label = owned ? 'USE THIS DISPLAY' : q.state === 'ok' ? `BUY \u00b7 ${cr(q.pay)}` : NOTE[q.state] || 'UNAVAILABLE';
      ui.buyBtn = h('button', { class: 'zp-go zp-shop-buy', type: 'button', disabled: !(owned || q.state === 'ok'), onclick: () => tryBuy() }, owned || q.state === 'ok' ? h('kbd', null, 'B') : null, label);
      const showMoney = !owned && q.state !== 'owned' && q.state !== 'max' && q.state !== 'gone' && q.state !== 'using' && it.price !== 0;
      fill(ui.till,
        h('div', { class: 'zp-shop-item', data: { icon: it.icon || '' } }, ico(it, true), h('div', null, h('h2', null, it.name), h('p', null, it.desc))),
        it.gives ? h('ul', { class: 'zp-shop-gives' }, it.gives.map((g) => h('li', null, g.item ? `${g.n} ${g.item}${g.n > 1 ? 's' : ''}` : g.ammo ? `${g.n} ${g.ammo === 'lance' ? 'rail slugs' : g.ammo === 'scatter' ? 'arc shells' : 'pulse shots'}` : 'full patch-up'))) : null,
        qRow,
        showMoney ? receipt(it, q, d) : h('p', { class: 'zp-shop-empty' }, q.state === 'using' ? 'This display is on your wrist now.' : owned ? 'You own this display. Switching is free.' : q.state === 'max' ? 'Both stages are fitted.' : q.state === 'gone' ? 'That was the last one. More after your next job.' : 'You already have this one.'),
        showMoney ? dealCard(it, q, d) : null,
        h('div', { class: 'zp-shop-buyrow' }, ui.buyBtn));
    }

    function note(d, kind, text, fresh) { if (fresh) d.log.length = 0; d.log.push({ kind, text }); while (d.log.length > 2) d.log.shift(); }

    /** Check the typed answer for the deal on the counter. */
    function checkDeal() {
      const it = sel(), d = it && dealFor(it, qty), f = ui?.f;
      if (!d || d.done || !f) return;
      if (f.empty) { note(d, 'info', 'Type your answer, then press Enter.', true); renderTill(); ui.f?.focus(); return; }
      const typed = f.value, res = checkNum(typed, d.deal.answer);
      const ms = Math.round(d.spent + (performance.now() - d.t0));
      M.record(d.problem, { correct: res.ok, ms, hints: d.hints, context: 'shop', input: typed });
      G.bus.emit('puzzle:answer', { context: 'shop', correct: res.ok, id: it.id });
      if (res.ok) {
        d.done = true; d.log.length = 0; slice().deals++; commit();
        tess(line('right'));
        render(); ui.buyBtn?.focus({ preventScroll: true });
        return;
      }
      d.misses++;
      const P = listPrice(it, qty);
      const why = d.deal.kind !== 'bundle' && res.parsed?.value === P - d.deal.answer && d.deal.kind === 'discount' ? 'That is the saving. I asked what you pay after it comes off.'
        : d.deal.kind === 'change' && res.parsed?.value === P ? 'That is the price. I asked for the change from the chip.' : null;
      note(d, 'bad', `Not ${typed}. ${why || ''}`.trim(), true);
      if (d.misses >= 2) { note(d, 'work', `Worked through: ${d.deal.explain.join('. ').replace(/\.\./g, '.')}`); }
      else if (d.hints < d.deal.hints.length) { note(d, 'hint', d.deal.hints[d.hints]); d.hints++; G.bus.emit('puzzle:hint', { context: 'shop', step: d.hints }); }
      tess(line('wrong'));
      renderTill(); ui.f?.bad(); ui.f?.focus();
    }

    /** Show the next hint for the deal on the counter (free, like every hint). */
    function hintDeal() {
      const it = sel(), d = it && dealFor(it, qty);
      if (!d || d.done) return;
      const keep = ui.f?.value;
      if (d.hints < d.deal.hints.length) { note(d, 'hint', d.deal.hints[d.hints], true); d.hints++; }
      else note(d, 'work', `Worked through: ${d.deal.explain.join('. ').replace(/\.\./g, '.')}`, true);
      G.bus.emit('puzzle:hint', { context: 'shop', step: d.hints });
      renderTill(); if (keep) ui.f?.set(keep, true); ui.f?.focus();
    }

    function tryBuy() {
      const it = sel(); if (!it) return;
      const was = quote(it.id, qty), r = buy(it.id, qty);
      if (r.ok) {
        tess(it.kind === 'theme' ? line('theme') : r.saved > 0 ? `${line('bought')} You kept ${cr(r.saved)} in your pocket.` : line('bought'));
        G.bus.emit('ui:toast', { text: r.paid ? `${it.name} bought for ${cr(r.paid)}` : `${it.name} display on`, kind: 'good', icon: it.icon });
        qty = 1;
        const items = visible(group);
        if (!items.some((x) => x.id === selId)) selId = items[0]?.id || null;
        render();
        (ui.buyBtn && !ui.buyBtn.disabled ? ui.buyBtn : ui.list.querySelector('[aria-selected="true"]'))?.focus({ preventScroll: true });
      } else {
        tess(line(LINES[r.reason] ? r.reason : was.state === 'max' ? 'owned' : 'full'));
        ui.panel.classList.remove('zp-shake'); void ui.panel.offsetWidth; ui.panel.classList.add('zp-shake');
      }
    }

    /** Keyboard while the counter is open. Returns true when the key was used. */
    function key(e) {
      const k = e.key, a = document.activeElement;
      if (k === 'Escape') { close(); return true; }
      if (k === 'Tab') {                          // keep focus inside the counter
        const els = [...ui.root.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), [tabindex="0"]')].filter((x) => x.offsetParent !== null);
        if (!els.length) return true;
        const i = els.indexOf(a); els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus({ preventScroll: true });
        return true;
      }
      const fld = a && a.__zp;
      if (fld && fld === ui.f && k === 'Enter') { checkDeal(); return true; }
      if (fld && fld === ui.qf && /^\d$/.test(k)) { fld.set(k); return true; }
      if (fld && (/^[\d.]$/.test(k) || k === 'Backspace' || k === 'Delete' || ((k === 'ArrowUp' || k === 'ArrowDown') && fld === ui.qf))) return fld.key(e);
      if (/^\d$/.test(k) && ui.f) { ui.f.focus(); return ui.f.key(e); }
      if (k === 'h' || k === 'H' || k === '?') { hintDeal(); return true; }
      if (k === 'b' || k === 'B') { tryBuy(); return true; }
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        const items = visible(group), i = items.findIndex((x) => x.id === selId);
        if (items.length) { selId = items[clamp(i + (k === 'ArrowDown' ? 1 : -1), 0, items.length - 1)].id; qty = 1; render(); focusRow(); }
        return true;
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'PageUp' || k === 'PageDown') {
        const gs = GROUPS.filter((g) => visible(g.id).length), i = gs.findIndex((g) => g.id === group);
        setGroup(gs[(i + (k === 'ArrowRight' || k === 'PageDown' ? 1 : -1) + gs.length) % gs.length].id); focusRow();
        return true;
      }
      if (k === 'Enter' && a?.classList.contains('zp-shop-row')) { if (ui.f) ui.f.focus(); else ui.buyBtn?.focus({ preventScroll: true }); return true; }
      return k === ' ' || k === 'Enter' ? false : !e.ctrlKey && !e.metaKey && k.length === 1;
    }

    /**
     * Open the counter.
     * @param {string} [vendorId] which till was used (one shop in the district: 'okafor')
     * @param {{ group?: string, item?: string }} [o] shelf or item to show first
     * @returns {boolean}
     */
    function openShop(vendorId = 'okafor', o = {}) {
      if (open) return true;
      if (G.puzzles?.isOpen) G.puzzles.close();
      if (G.wrist?.isOpen) G.wrist.close();
      vendor = vendorId || 'okafor';
      if (!ui) build();
      open = true; boughtThisVisit = 0;
      virtualLock = !!G.input?.locked && document.pointerLockElement !== G.canvas;
      G.setMode?.('menu'); G.input?.setContext?.('ui'); G.input?.unlock?.(); G.weapons?.setEnabled?.(false);
      (G.uiRoot || document.body).append(ui.root);
      const first = o.item && BY_ID[o.item] ? BY_ID[o.item].group : o.group || (visible('offers').some((x) => stateOf(x) === 'ok') ? 'offers' : 'weapons');
      selId = o.item && BY_ID[o.item] ? o.item : null;
      setGroup(first, !!selId);
      tess(line('hello'));
      focusRow();
      G.bus.emit('shop:open', { vendor }); G.bus.emit('ui:open', { screen: 'shop' });
      return true;
    }

    /** Leave the counter. A free-roam save is taken when something was bought. */
    function close() {
      if (!open) return;
      open = false; ui.root.remove();
      for (const d of deals.values()) if (!d.done && d.t0) { d.spent += performance.now() - d.t0; d.t0 = 0; }
      G.weapons?.setEnabled?.(true);
      if (G.state?.mode === 'menu') { G.setMode('play'); G.input?.setContext?.('game'); if (virtualLock) G.input.setVirtualLock?.(true); else G.input?.lock?.(); }
      G.canvas?.focus?.({ preventScroll: true });
      if (boughtThisVisit) { try { G.checkpoints?.saveRoam?.('shop'); } catch (e) { console.warn('[shop] autosave failed', e); } }
      G.bus.emit('shop:closed', { vendor, bought: boughtThisVisit }); G.bus.emit('ui:close', { screen: 'shop' });
    }

    addEventListener('keydown', (e) => {
      if (!open || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
      e.stopPropagation();
      if (key(e)) e.preventDefault();
    }, true);
    G.bus.on('game:mode', ({ mode }) => { if (open && mode !== 'menu') close(); });
    G.bus.on('credits:changed', () => { if (open) render(); });

    G.shop = {
      open: openShop, close, quote, buy,
      /** Everything Tess stocks: [{ id, name, desc, price, group, kind, icon }]. */
      catalog: STOCK.map((it) => ({ id: it.id, name: it.name, desc: it.desc, price: it.price ?? it.prices?.[0] ?? 0, group: it.group, kind: it.kind, icon: it.icon })),
      groups: GROUPS,
      get isOpen() { return open; },
      /** Lifetime numbers for this profile: { bought, saved, deals }. */
      get stats() { const s = slice(); return { bought: s.bought, saved: s.saved, deals: s.deals }; },
      /** Dev and tests: the deal on an item, { prompt, answer, better, tag, done } or null. */
      deal(id, n = 1) { const it = BY_ID[id], d = it && dealFor(it, n); return d ? { prompt: d.deal.prompt, answer: d.deal.answer, better: d.deal.better, tag: d.deal.tag, kind: d.deal.kind, done: d.done } : null; },
      /** Dev and tests: put an item on the counter. */
      show(id) { const it = BY_ID[id]; if (!it || !open) return false; group = it.group; selId = id; qty = 1; render(); focusRow(); return true; },
      checkDeal, hintDeal,
      /** Dev and tests: force the level 1..10 of Tess's sums (null goes back to the player's own level). */
      setLevel(n) { devLevel = n == null ? null : clamp(Math.round(n), 1, 10); deals.clear(); if (open) render(); },
    };
    this._applyTheme = () => { const s = slice(); if (s.theme && G.wrist?.theme !== s.theme) G.wrist?.setTheme?.(s.theme); };
    this._reset = () => { if (open) close(); deals.clear(); said = {}; mem.slice = null; };
  },

  /** Put the saved LINK display back on the wrist when a session starts. */
  start() { this._applyTheme?.(); },
  reset() { this._reset?.(); },
};
