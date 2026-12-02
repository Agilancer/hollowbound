// The Deeds window: the long goals (data/deeds.js, game/deeds.js), by chapter, with how far along each is, what it
// pays, and the titles the hero may wear under their name.
import { G } from '../state.js';
import { DEED_CATS } from '../data/deeds.js';
import { deedState, titleOf } from '../game/deeds.js';
import { h, U, clear, fmt, sfx, btn } from './dom.js';
import { defineWin } from './windows.js';

let dw = { cat: 'all' };
defineWin('deeds', {
  title: 'Deeds', icon: 'quest', pos: [0.5, 0.42], on: ['deeds', 'started'],
  build(body) {
    dw.sum = h('div.dd-sum'); dw.tabs = h('div.tabs.dd-tabs'); dw.list = h('div.dd-list.scroll'); dw.title = h('div.dd-title');
    body.put(h('div.deeds', dw.sum, dw.title, dw.tabs, dw.list));
  },
  tick() { if (!dw.hold) this.refresh(); },
  refresh() {
    const c = G.char, all = deedState(), done = all.filter((x) => x.done).length, top = dw.list.scrollTop;
    clear(dw.sum).put(h('div.dd-count', h('b', String(done)), h('span', ` of ${all.length} deeds done`)), h('div.gbar.dd-bar', h('i', { style: { '--w': (done / all.length * 100).toFixed(1) + '%' } })));
    // the title worn
    const titles = all.filter((x) => x.done && x.d.title), worn = titleOf(c);
    clear(dw.title).put(h('span.dd-tl', 'Title'), h('b.dd-tw', worn || 'None'),
      titles.length ? h('select.inp.dd-sel', { onfocus: () => { dw.hold = true; }, onblur: () => { dw.hold = false; }, onchange: (e) => { dw.hold = false; G.game.wearTitle(e.target.value || null); sfx('equip'); this.refresh(); } },
        h('option', { value: '', selected: !c.title }, 'No title'), titles.map((x) => h('option', { value: x.d.id, selected: c.title === x.d.id }, x.d.title))) : h('span.note', 'Some deeds come with a title to wear under your name.'));
    clear(dw.tabs);
    for (const [id, name] of [['all', 'All'], ...DEED_CATS, ['near', 'Nearly there']]) {
      const n = id === 'all' ? null : id === 'near' ? null : all.filter((x) => x.d.cat === id && x.done).length, of = id === 'all' || id === 'near' ? null : all.filter((x) => x.d.cat === id).length;
      dw.tabs.put(h('button.tab' + (dw.cat === id ? '.on' : ''), { type: 'button', onclick: () => { dw.cat = id; sfx('ui_click'); dw.list.scrollTop = 0; this.refresh(); } }, name, of != null ? h('small', ` ${n}/${of}`) : null));
    }
    let list = dw.cat === 'all' ? all : dw.cat === 'near' ? all.filter((x) => !x.done && x.have > 0).sort((a, b) => b.have / b.d.n - a.have / a.d.n).slice(0, 14) : all.filter((x) => x.d.cat === dw.cat);
    // of a ladder, show what is done and the next rung only: the far rungs wait their turn
    if (dw.cat !== 'near') { const next = new Set(); list = list.filter((x) => { if (x.done || x.d.tier == null) return true; const k = x.d.id.replace(/\d+$/, ''); if (next.has(k)) return false; next.add(k); return true; }); }
    // what is under way first (the nearest to done on top), then what has not begun, then what is done
    if (dw.cat !== 'near') { const rank = (x) => (x.done ? 2 : x.have > 0 ? 0 : 1); list = list.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || (rank(a[0]) === 0 ? b[0].have / b[0].d.n - a[0].have / a[0].d.n : 0) || a[1] - b[1]).map((p) => p[0]); }
    clear(dw.list);
    if (!list.length) dw.list.put(h('p.note', 'Nothing under way here yet.'));
    for (const x of list) {
      const d = x.d, pct = Math.min(100, x.have / d.n * 100), pay = [d.gold ? `${fmt(d.gold)} gold` : '', d.metal ? `${d.metal} starmetal` : ''].filter(Boolean).join(' · ');
      dw.list.put(h('div.dd' + (x.done ? '.done' : ''),
        h('span.dd-mark', x.done ? '✦' : '◇'),
        h('div.dd-b', h('div.dd-n', d.name, d.title ? h('em.dd-t', { title: 'Grants this title' }, '“' + d.title + '”') : null), h('div.dd-d', d.desc),
          x.done || d.n <= 1 ? null : h('div.gbar.dd-p', h('i', { style: { '--w': pct.toFixed(1) + '%' } }), h('span.bt', `${fmt(x.have)} / ${fmt(d.n)}`))),
        h('div.dd-r', pay ? h('span.dd-pay', pay) : null, x.done && d.title ? (c.title === d.id ? h('span.dd-worn', 'Worn') : btn('Wear', () => { G.game.wearTitle(d.id); sfx('equip'); this.refresh(); }, 'sm')) : null)));
    }
    dw.list.scrollTop = top;
  },
});
