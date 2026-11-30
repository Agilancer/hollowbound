// The workbench: gems into sockets, scrolls, tempering, and what each slot looks like (data/bling.js, game/actions.js).
import { G } from '../state.js';
import { GEMS, GEM_IDS, GEM_TOP, gemName, gemValue, SCROLLS, SCROLL_IDS, SCROLL_TOP, ROMAN, PLUS_TOP, PLUS_LOOK, plusLook, RADIANCE, RADIANCE_NAME, radianceOf, blingScore } from '../data/bling.js';
import { SLOTS, SLOT_NAME, rarityColor, shownEquip, slotsFor, canEquip, wornIn } from '../game/items.js';
import { h, U, clear, esc, fmt, sfx, btn, toggle } from './dom.js';
import { defineWin } from './windows.js';
import { itemIcon, gemIcon, scrollIcon, metalIcon } from './icons.js';
import { itemTip, bonusLine } from './win_hero.js';

const st = { id: null, tab: 'gems', sock: -1 };
let el = {};
const items = () => { const c = G.char; return [...SLOTS.map((s) => c.equip[s]).filter(Boolean), ...c.bag.filter((x) => x.type === 'gear')]; };
const cur = () => items().find((x) => x.id === st.id) || null;
const slotOf = (it) => wornIn(G.char.equip, it) || slotsFor(it)[0];
const dis = (b, off) => { b.disabled = !!off; return b; };
const tip = (b, html) => { U.tip(b, () => `<div class="tt">${html}</div>`); return b; };
const short = (id) => SCROLLS[id].name.replace('Scroll of ', '');
const statsOf = (id, n) => Object.entries(SCROLLS[id].stats).map(([k, v]) => bonusLine(k, v * n)).join(', ');
const gemTip = (g, t) => `<div class="tt-name">${gemName(g, t)}</div><div class="tt-stats"><div>${bonusLine(GEMS[g].stat, GEMS[g].v[t])}</div></div><div class="tt-desc">In a socket: ${esc(GEMS[g].says)}.</div>`;
const scTip = (id) => `<div class="tt-name">${SCROLLS[id].name}</div><div class="tt-stats">${Object.entries(SCROLLS[id].stats).map(([k, v]) => `<div>${bonusLine(k, v)} a step</div>`).join('')}</div><div class="tt-desc">${esc(SCROLLS[id].says)} Read the same scroll again to deepen it, to III. A different one replaces it.</div>`;
/** What the slot shows now, in words. */
function lookText(slot) { const k = (G.char.skins || {})[slot]; return !k ? 'shows what you wear' : k.hide ? 'hidden' : `locked to ${k.name || 'a kept look'}`; }

defineWin('forge', {
  title: 'Gems & Upgrades', icon: 'staff', pos: [0.5, 0.4], on: ['bag', 'gotItem', 'started'],
  build(body) {
    el.list = h('div.fg-list'); el.head = h('div.fg-head'); el.tabs = h('div.tabs'); el.main = h('div.fg-main'); el.sum = h('div.fg-sum');
    body.put(h('div.forge', h('div.fg-l', el.sum, el.list), h('div.fg-r', el.head, el.tabs, el.main)));
  },
  open() { st.sock = -1; },
  refresh() {
    const c = G.char, all = items(); if (!all.some((x) => x.id === st.id)) st.id = all[0] ? all[0].id : null;
    const it = cur(), pick = (id) => { st.id = id; st.sock = -1; sfx('ui_click'); this.refresh(); };
    const score = Math.round(Object.values(shownEquip(c)).reduce((a, x) => a + blingScore(x), 0)), rk = radianceOf(score);
    clear(el.sum).put(h('div.fg-rad.r' + rk, h('small', 'Radiance'), h('b', RADIANCE_NAME[rk] || 'Plain'), h('div.gbar', h('i', { style: { '--w': (rk >= 5 ? 100 : Math.min(100, (score - RADIANCE[rk]) / (RADIANCE[rk + 1] - RADIANCE[rk]) * 100)) + '%' } }), h('span.bt', rk >= 5 ? `${score}` : `${score} / ${RADIANCE[rk + 1]} to ${RADIANCE_NAME[rk + 1]}`))));
    const stl = el.list.scrollTop, worn = new Set(Object.values(c.equip)); clear(el.list);
    for (const x of all) { const b = h('button.fg-it' + (x.id === st.id ? '.on' : ''), { type: 'button', onclick: () => pick(x.id) }, itemIcon(x), h('span', h('b', { style: { color: rarityColor(x.rarity) } }, x.name), h('small', (worn.has(x) ? 'Worn · ' : 'Bag · ') + SLOT_NAME[slotOf(x)]))); U.tip(b, () => itemTip(x, { compare: false })); el.list.put(b); }
    el.list.scrollTop = stl;
    clear(el.tabs); for (const [k, l] of [['gems', 'Gems'], ['scrolls', 'Scrolls'], ['temper', 'Temper'], ['look', 'Appearance']]) el.tabs.put(h('button.tab' + (st.tab === k ? '.on' : ''), { type: 'button', onclick: () => { st.tab = k; sfx('ui_click'); this.refresh(); } }, l));
    clear(el.head); const m = el.main.scrollTop; clear(el.main);
    if (!it) { el.main.put(h('p.note', 'You have no gear to work on.')); return; }
    el.head.put(itemIcon(it), h('div', h('b', { style: { color: rarityColor(it.rarity) } }, it.name + (it.plus ? ' +' + it.plus : '')), h('small', `${SLOT_NAME[slotOf(it)]} · item level ${it.ilvl}` + (it.ench ? ` · ${short(it.ench.id)} ${ROMAN[it.ench.lv]}` : '') + (it.plus >= 3 ? ` · ${plusLook(it.plus)}` : ''))));
    if (st.tab === 'gems') this.gems(it); else if (st.tab === 'scrolls') this.scrolls(it); else if (st.tab === 'temper') this.temper(it); else this.look(it);
    el.main.scrollTop = m;
  },
  gems(it) {
    const c = G.char, g = G.game, n = it.sock ? it.sock.length : 0, row = h('div.fg-socks');
    const set = (id, t) => { if (!n) return U.toast('This piece has no sockets.'); const at = st.sock >= 0 ? st.sock : undefined; st.sock = -1; g.socket(it.id, id, t, at); };
    for (let i = 0; i < n; i++) {
      const s = it.sock[i], b = h('button.sock' + (s ? '' : '.empty') + (st.sock === i ? '.on' : ''), { type: 'button', onclick: () => { U.hideTip(); if (s) g.unsocket(it.id, i); else { st.sock = st.sock === i ? -1 : i; this.refresh(); } } }, s ? gemIcon(s.g, s.t) : null);
      row.put(h('div.fg-sock', tip(b, s ? gemTip(s.g, s.t) + '<div class="tt-hint">Click: take it out (free)</div>' : '<div class="tt-name">Empty socket</div><div class="tt-hint">Set a gem from the pouch below</div>'), h('b', s ? gemName(s.g, s.t) : 'Empty'), h('small', s ? bonusLine(GEMS[s.g].stat, GEMS[s.g].v[s.t]) : st.sock === i ? 'next gem goes here' : 'pick a gem below'), s ? btn(st.sock === i ? 'Replacing' : 'Replace', () => { st.sock = st.sock === i ? -1 : i; this.refresh(); }, 'sm' + (st.sock === i ? ' primary' : '')) : null));
    }
    el.main.put(h('div.sec-h', n ? `Sockets ${it.sock.filter(Boolean).length} / ${n}` : 'No sockets'), n ? row : h('p.note', 'This piece has no sockets. Rarer gear has more.'), h('div.sec-h', 'Gem pouch', h('small', '  three alike combine into the next grade')));
    const full = n > 0 && !it.sock.includes(null), swap = st.sock >= 0 && it.sock && it.sock[st.sock];
    if (full && !swap) el.main.put(h('p.note', 'Every socket is filled: press Replace under one, then choose its gem. The old gem goes back to your pouch.'));
    if (swap) el.main.put(h('p.note', `Replacing ${gemName(swap.g, swap.t)} (${bonusLine(GEMS[swap.g].stat, GEMS[swap.g].v[swap.t])}). It goes back to your pouch.`));
    const list = h('div.fg-gems'); let any = false;
    for (const id of GEM_IDS) for (let t = GEM_TOP; t >= 0; t--) {
      const q = (c.gems || {})[id + ':' + t]; if (!q) continue; any = true;
      const icon = gemIcon(id, t); icon.put(h('span.plus', '×' + q));
      list.put(h('div.fg-gem', tip(icon, gemTip(id, t)),
        h('div', h('b', { style: { color: `rgb(${GEMS[id].c2.map((v) => Math.round(120 + v * 135)).join()})` } }, gemName(id, t)), h('small', bonusLine(GEMS[id].stat, GEMS[id].v[t]) + ' · ' + GEMS[id].says)),
        dis(btn(st.sock >= 0 && it.sock[st.sock] ? 'Swap in' : 'Set', () => set(id, t), 'sm primary'), !n || (full && st.sock < 0)), t < GEM_TOP ? dis(btn('3 → 1', () => g.combineGems(id, t), 'sm'), q < 3) : null, btn(`Sell ${fmt(gemValue(t))}`, () => g.sellGem(id, t), 'sm')));
    }
    el.main.put(any ? list : h('p.note', 'No gems yet. Monsters drop them (bosses and elites often), and the jewellers sell them.'));
  },
  scrolls(it) {
    const c = G.char, g = G.game, list = h('div.fg-gems'); let any = false;
    el.main.put(h('div.sec-h', 'On this piece'), it.ench ? h('div.fg-gem', scrollIcon(it.ench.id), h('div', h('b', `${short(it.ench.id)} ${ROMAN[it.ench.lv]}`), h('small', statsOf(it.ench.id, it.ench.lv) + ' · ' + SCROLLS[it.ench.id].says))) : h('p.note', 'No enchantment.'), h('div.sec-h', 'Scroll case'));
    for (const id of SCROLL_IDS) {
      const q = (c.scrolls || {})[id]; if (!q) continue; any = true;
      const same = it.ench && it.ench.id === id, top = same && it.ench.lv >= SCROLL_TOP;
      const read = () => { if (it.ench && !same) U.confirm({ title: 'Replace the enchantment?', text: `${short(it.ench.id)} ${ROMAN[it.ench.lv]} will be lost.`, yes: 'Replace' }, () => g.readScroll(it.id, id)); else g.readScroll(it.id, id); };
      list.put(h('div.fg-gem', tip(scrollIcon(id, q), scTip(id)), h('div', h('b', SCROLLS[id].name), h('small', (top ? 'Already at III' : same ? `${statsOf(id, it.ench.lv)} → ${statsOf(id, it.ench.lv + 1)}` : statsOf(id, 1) + (it.ench ? `. Replaces ${short(it.ench.id)} ${ROMAN[it.ench.lv]}, which is lost` : '')) + ' · ' + SCROLLS[id].says)), dis(btn(top ? 'Deepest' : same ? 'Deepen to ' + ROMAN[it.ench.lv + 1] : it.ench ? 'Replace' : 'Read', read, 'sm primary'), top)));
    }
    el.main.put(any ? list : h('p.note', 'No scrolls. Elites and bosses drop them, and enchanters sell them.'));
  },
  temper(it) {
    const c = G.char, g = G.game, p = it.plus || 0, max = p >= PLUS_TOP, cost = g.upgradeCost(it), metal = g.upgradeMetal(it), next = PLUS_LOOK.find(([m]) => m > p);
    el.main.put(h('div.fg-temper', h('div.fg-plus', '+' + p), h('div', h('div', max ? 'As far as steel will go.' : `Next: +${p + 1}, about 9% more damage or armour. It never fails.`), max ? null : h('small', `${fmt(cost)} gold` + (metal ? ` and ${metal} starmetal (you have ${c.metal || 0})` : ''))), h('span.grow'), dis(btn(max ? 'Max' : 'Temper', () => g.upgrade(it.id), 'primary'), max || c.gold < cost || (c.metal || 0) < metal)),
      h('div.sec-h', 'What tempering shows'), h('ul.q-steps', PLUS_LOOK.map(([n, t]) => h('li' + (p >= n ? '.done' : next && next[0] === n ? '.cur' : ''), `+${n}: ${t}`))),
      h('div.fg-gem', metalIcon(), h('div', h('b', 'Starmetal ×' + (c.metal || 0)), h('small', 'Needed from +10 on. Bosses drop it, smiths sell it.'))));
  },
  look(it) {
    const c = G.char, g = G.game, s = slotOf(it), k = (c.skins || {})[s], shown = shownEquip(c);
    el.main.put(h('div.sec-h', SLOT_NAME[s] + ': ' + lookText(s)),
      h('p.note', 'A locked slot keeps one piece\'s looks, effects included, whatever you wear there. Stats always come from what you wear.'),
      h('div.row.wrap', dis(btn(`Lock to ${it.name}`, () => g.lockLook(s, it), 'primary'), !canEquip(it, c.cls)), dis(btn('Unlock', () => g.lockLook(s, null)), !k), dis(btn('Hide this slot', () => g.lockLook(s, 'hide')), s === 'body' || (k && k.hide))),
      k && !k.hide ? toggle('Use the worn piece\'s own gems, scroll and tempering effects', () => !!k.live, (v) => g.lockLive(s, v)) : null,
      h('div.sec-h', 'Every slot'));
    const list = h('div.fg-looks');
    for (const q of SLOTS) { const x = shown[q]; list.put(h('div.fg-gem' + (q === s ? '.on' : ''), x ? itemIcon(x) : h('div.iticon.none'), h('div', h('b', SLOT_NAME[q]), h('small', lookText(q))), c.skins && c.skins[q] ? btn('Unlock', () => g.lockLook(q, null), 'sm') : dis(btn('Lock', () => g.lockLook(q, c.equip[q]), 'sm'), !c.equip[q]))); }
    el.main.put(list, h('div.row.wrap.end', btn('Unlock all', () => g.lockAll(false)), btn('Lock my whole look', () => g.lockAll(true), 'primary')));
  },
});
/** Open the bench on an item. */
U.openForge = (id, tab) => { if (id) { st.id = id; st.sock = -1; } if (tab) st.tab = tab; U.openWin('forge'); U.refreshWin('forge'); };
