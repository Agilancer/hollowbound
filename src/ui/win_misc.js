// Bestiary and Settings.
import { G } from '../state.js';
import { audio } from '../core/audio.js';
import { ELEM } from '../data/velscour/elem.js';
import { BEST } from '../game/bestiary.js';
import { h, U, clear, sfx, btn, toggle, titleCase, loadImg } from './dom.js';
import { defineWin } from './windows.js';
import { tickerClear, tickHeadline } from './ticker.js';
import { rumble, keyLabels, rebind, resetKeys, anyRebound, isRebound, captureKey, keyName } from '../core/input.js';
import { tipsReset } from '../game/tips.js';

// ------------------------------------------------------------------ bestiary
const GROUP = { set1: 'Old Foes', set2: 'The Restless', set3: 'Horrors Abroad', va: 'Named & Notable', slimes: 'Slimes', castle: 'Thornwall', depths_edge: "Depth's Edge", dungeon_horrors: 'Dungeon Horrors', breach: 'The Breach', phobos: 'Phobos', sand: 'The Sands', sand2: 'Deep Sands', sea_of_sand: 'Sea of Sand', heavenly: 'The Heavens', air: 'Things of the Air', familiars: 'Familiars', minions: 'Minions' };
const PER = 40;
let be = { grp: null, page: 0, q: '' };
function thumb(d, dark) {
  const c = h('canvas', { width: 128, height: 128 });
  loadImg(d.url).then((img) => {
    if (!img || !c.isConnected) return; const g = c.getContext('2d');
    const [x, y, w, hh] = d.slime ? [0, 0, d.slime.cw, d.slime.ch] : [d.x, d.y, d.w, d.h];
    const k = Math.min(120 / w, 120 / hh, 4); g.imageSmoothingEnabled = k < 2; if (dark) g.filter = 'brightness(0) opacity(.55)'; g.drawImage(img, x, y, w, hh, (128 - w * k) / 2, 124 - hh * k, w * k, hh * k);
  });
  return c;
}
defineWin('bestiary', {
  title: 'Bestiary', icon: 'slot_skull', pos: [0.5, 0.42],
  build(body) {
    be.groups = h('div.be-groups.scroll'); be.grid = h('div.be-grid.scroll'); be.pager = h('div.be-pager');
    be.search = h('input.inp', { type: 'search', placeholder: 'Search the creatures you know…', maxLength: 30, oninput: () => { be.q = be.search.value.trim().toLowerCase(); be.page = 0; this.refresh(); } });
    body.put(h('div.bestiary', h('div.be-top', be.search, be.pager), be.groups, be.grid));
  },
  refresh() {
    const keys = Object.keys(BEST.groups).sort((a, b) => (Object.keys(GROUP).indexOf(a) + 99) % 99 - (Object.keys(GROUP).indexOf(b) + 99) % 99);
    const seen = (G.char && G.char.seen) || {}, nSeen = BEST.list.filter((d) => seen[d.id]).length;
    if (!be.grp || (be.grp !== 'slain' && !BEST.groups[be.grp])) be.grp = 'slain';
    clear(be.groups);
    be.groups.put(h('button.chip' + (be.grp === 'slain' && !be.q ? '.on' : ''), { type: 'button', onclick: () => { be.grp = 'slain'; be.page = 0; be.q = ''; be.search.value = ''; sfx('ui_click'); this.refresh(); } }, 'Slain', h('small', ' ' + nSeen)));
    for (const k of keys) be.groups.put(h('button.chip' + (k === be.grp && !be.q ? '.on' : ''), { type: 'button', onclick: () => { be.grp = k; be.page = 0; be.q = ''; be.search.value = ''; sfx('ui_click'); this.refresh(); } }, GROUP[k] || titleCase(k), h('small', String(BEST.groups[k].length))));
    const list = be.q ? BEST.list.filter((d) => seen[d.id] && d.name.toLowerCase().includes(be.q)) : be.grp === 'slain' ? BEST.list.filter((d) => seen[d.id]) : BEST.groups[be.grp] || [];
    const pages = Math.max(1, Math.ceil(list.length / PER)); be.page = Math.max(0, Math.min(pages - 1, be.page));
    const go = (d) => { be.page += d; sfx('ui_click'); this.refresh(); be.grid.scrollTop = 0; };
    const prev = btn('‹', () => go(-1), 'sm'), next = btn('›', () => go(1), 'sm'); prev.disabled = be.page <= 0; next.disabled = be.page >= pages - 1;
    clear(be.pager).put(prev, h('span', `${be.page + 1} / ${pages}`), next, h('small', `Discovered ${nSeen.toLocaleString('en-US')} of ${BEST.list.length.toLocaleString('en-US')}`));
    clear(be.grid);
    if (!list.length) be.grid.put(h('p.note', be.grp === 'slain' && !be.q ? 'Nothing slain yet. Every creature you bring down is written here.' : 'No creature you know answers to that name.'));
    for (const d of list.slice(be.page * PER, be.page * PER + PER)) {
      const E = ELEM[d.el] || ELEM.phys, tags = [d.boss && ['Boss', 'boss'], d.undead && ['Undead'], d.demon && ['Demon'], d.fly && ['Flying'], d.lone && ['Solitary'], d.arch && [titleCase(d.arch)]].filter(Boolean).slice(0, 3);
      if (!seen[d.id]) { be.grid.put(h('div.be-card.unknown', thumb(d, true), h('b', '???'), h('div.be-tags', h('span.tg', 'Not yet slain')))); continue; }
      be.grid.put(h('div.be-card' + (d.boss ? '.boss' : ''), thumb(d), h('b', d.name), h('div.be-tags', h('span.tg.kills', '× ' + seen[d.id]), h('span.tg', { style: { color: E.glow, borderColor: E.dark } }, E.name), tags.map(([t, c]) => h('span.tg' + (c ? '.' + c : ''), t)))));
    }
  },
});

// ------------------------------------------------------------------ settings
// [what it does, the actions on that row]: each is a button showing its keys; click it and press the key you want
const KEYS = [['Move', ['left', 'right']], ['Climb, enter gates', ['up']], ['Down (with Jump: drop through)', ['down']], ['Jump', ['jump']], ['Attack', ['attack']], ['Dodge roll', ['dodge']],
  ['Skills 1 – 4', ['s1', 's2', 's3', 's4']], ['Skills 5 – 8', ['s5', 's6', 's7', 's8']], ['Potions: life · mana', ['potion', 'mpotion']], ['Talk, use', ['interact']], ['Pick up loot', ['loot']], ['Auto-play', ['auto']], ['Madness · Smite · Hearthstone', ['madness', 'smite', 'hearth']], ['Chat', ['chat']],
  ['Bag · Hero · Skills', ['inv', 'char', 'skills']], ['Quests · Map · Party', ['quests', 'map', 'party']], ['Guild · Bestiary · Deeds', ['guild', 'bestiary', 'deeds']], ['Character outlines', ['outlines']]];
const FIXED = [['Zoom', 'Mouse wheel / pinch'], ['Close / Menu', 'Esc']];
/** Save text as a file the browser downloads. */
export function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
const PADKEYS = [['Move, climb', 'Left stick / D-pad'], ['Enter portals', 'Up'], ['Jump · Drop down', 'A · Down + A'], ['Attack', 'X'], ['Dodge roll', 'Right stick ← → (or L3)'], ['Talk, use, loot', 'Y'], ['Skills 1 – 4', 'B · RB · RT · LT'], ['Skills 5 – 8', 'hold LB + the same'],
  ['Potions', 'Right stick ↑ life · ↓ mana'], ['Pick up loot', 'R3 (or Y)'], ['Auto-play', 'Back / Select'], ['Menu', 'Start']];
const WINS = [['inv', 'Bag'], ['char', 'Hero'], ['skills', 'Skills'], ['quests', 'Quests'], ['map', 'Map'], ['party', 'Party'], ['guild', 'Guild'], ['bestiary', 'Bestiary'], ['deeds', 'Deeds']];
let se = {};
defineWin('menu', {
  title: 'Menu', icon: 'settings', pos: [0.5, 0.42], pause: true,
  build(body) { se.body = body; },
  close() { captureKey(null); },
  refresh() {
    // a key cap you can click: the next key pressed becomes that action's key (Esc leaves it be, Backspace gives the default back)
    const bind = (a) => { const b = h('button.kbind' + (isRebound(a) ? '.own' : ''), { type: 'button', title: 'Click, then press the key you want (Backspace: back to the default)' }, keyLabels(a) || '—');
      b.addEventListener('click', () => { for (const o of se.body.querySelectorAll('.kbind.wait')) o.classList.remove('wait'); b.classList.add('wait'); b.textContent = 'press a key'; sfx('ui_click');
        captureKey((code) => { if (code === 'Backspace' || code === 'Delete') resetKeys(a); else if (code !== 'Escape' && !rebind(a, code)) U.toast('That key is kept for the menu.'); else if (code !== 'Escape') U.toast(`${keyName(code)} it is.`); sfx('equip'); U.paintKeys && U.paintKeys(); this.refresh(); }); });
      return b; };
    const S = G.settings, g = G.game, keep = () => { if (G.char) G.char.settings = { ...S }; };
    const slider = (label, k) => { const out = h('output', Math.round(S[k] * 100) + '%'); return h('label.slider', h('span', label), h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(S[k] * 100), oninput: (e) => { S[k] = e.target.value / 100; out.textContent = e.target.value + '%'; try { audio.setVolume(k, S[k]); } catch {} keep(); }, onchange: () => { if (k === 'sfx') sfx('coin'); } }), out); };
    clear(se.body).put(h('div.settings',
      h('div.set-col',
        h('div.sec-h', 'Sound'), slider('Music', 'music'), slider('Effects', 'sfx'), slider('Ambience', 'amb'),
        h('div.sec-h', 'Display'),
        toggle('Show names over heads', () => S.names, (v) => { S.names = v; keep(); }),
        toggle('Damage numbers', () => S.dmgNumbers, (v) => { S.dmgNumbers = v; keep(); }),
        toggle('Character outlines (O): a dark ink line; a colour rim on you, your target and elites', () => S.outlines !== false, (v) => { S.outlines = v; keep(); }),
        toggle('Platform and wall lines: orange on platforms, walls and obstacles, blue on ropes and ladders, purple on portals', () => !!S.geoLines, (v) => { S.geoLines = v; keep(); }),
        toggle('Notice bar: messages, quests and WARNINGs crawl across the top', () => S.ticker !== false, (v) => { S.ticker = v; keep(); if (!v) tickerClear(); }),
        h('label.slider', h('span', 'Notice bar size'), h('input', { type: 'range', min: 70, max: 160, step: 5, value: Math.round((S.tickerSize || 1) * 100), oninput: (e) => { S.tickerSize = e.target.value / 100; e.target.nextSibling.textContent = e.target.value + '%'; keep(); }, onchange: () => tickHeadline('Notice bar', 'This is how big the bar reads now.', 'info') }), h('output', Math.round((S.tickerSize || 1) * 100) + '%')),
        toggle('Spell effects: the full looks of every skill and monster attack (off: the plain ones)', () => S.spellFx !== false, (v) => { S.spellFx = v; keep(); }),
        toggle('Reduce flashing: no bright screen flashes or pulse rings', () => !!S.reduceFlashing, (v) => { S.reduceFlashing = v; keep(); }),
        toggle('Hints: a card the first time something new comes up', () => S.hints !== false, (v) => { S.hints = v; keep(); }),
        h('label.slider', h('span', 'Touch button size'), h('input', { type: 'range', min: 80, max: 125, step: 5, value: Math.round((S.touchScale || 1) * 100), oninput: (e) => { S.touchScale = e.target.value / 100; e.target.nextSibling.textContent = e.target.value + '%'; keep(); } }), h('output', Math.round((S.touchScale || 1) * 100) + '%')),
        toggle('Controller rumble', () => S.rumble !== false, (v) => { S.rumble = v; keep(); if (v) rumble(0.4, 0.6, 200); }),
        toggle('Paper dolls: heroes and monsters are cards that swing round in 3D when they turn (off: they mirror at once)', () => S.paperDoll !== false, (v) => { S.paperDoll = v; keep(); }),
        toggle('High-resolution heroes: smooth painted heroes, armor and helmets (off: pixel art)', () => S.hiResHero !== false, (v) => { S.hiResHero = v; keep(); }),
        h('div.row', h('span', 'Gear effects'), h('div.seg', [['Full', 2], ['Subtle', 1], ['Off', 0]].map(([l, v]) => h('button.tab' + ((S.bling ?? 2) === v ? '.on' : ''), { type: 'button', onclick: () => { S.bling = v; keep(); sfx('ui_click'); this.refresh(); } }, l)))),
        h('div.row', h('span', 'Quality'), h('div.seg', [['High', 1], ['Low', 0]].map(([l, v]) => h('button.tab' + ((S.quality >= 1) === (v >= 1) ? '.on' : ''), { type: 'button', onclick: () => { S.quality = v; keep(); sfx('ui_click'); dispatchEvent(new Event('resize')); this.refresh(); } }, l)))),
        h('div.sec-h', 'Game'),
        h('div.col', btn('Resume', () => U.closeWin('menu'), 'primary wide'), btn('Save now', () => { g.save(); U.toast('Game saved.'); }, 'wide'),
          btn('Export this hero to a file', () => { const f = g.exportHero(); if (!f) return U.toast('Nothing to export yet.'); download(f.name, f.text); U.toast('Hero exported. Keep the file safe: Import a hero on the title screen reads it back.'); }, 'wide'),
          btn('Change hero', () => { g.save(); U.closeAll(); U.toTitle(false, true); }, 'wide'),
          btn('Return to title', () => { g.save(); U.closeAll(); U.toTitle(); }, 'wide'),
          btn('Delete this hero…', () => U.confirm({ title: 'Delete this hero?', text: `${G.char.name}, level ${G.char.lvl}, will be erased from this device for good. Your other heroes are kept.`, yes: 'Delete forever', danger: true }, () => { g.deleteSave(); U.closeAll(); U.toTitle(true); }), 'wide danger'))),
      h('div.set-col', h('div.sec-h', 'Windows'), h('div.win-jump', WINS.map(([id, label]) => btn(label, () => { U.closeWin('menu'); U.openWin(id); }, 'sm'))),
        h('div.sec-h', 'Controls', h('small', '  click a key to change it')),
        h('table.keys', KEYS.map(([a, acts]) => h('tr', h('td', a), h('td', h('span.kbinds', acts.map(bind))))), FIXED.map(([a, k]) => h('tr', h('td', a), h('td', k)))),
        h('div.row.wrap', anyRebound() ? btn('Default keys', () => { resetKeys(); U.paintKeys && U.paintKeys(); this.refresh(); }, 'sm') : null, btn('Show the hints again', () => { tipsReset(); S.hints = true; keep(); U.toast('The hints will come round again.'); this.refresh(); }, 'sm')),
        h('div.sec-h', 'Controller'), h('table.keys.padkeys', PADKEYS.map(([a, k]) => h('tr', h('td', a), h('td', k)))),
        h('p.note', 'In menus: the d-pad or stick moves between buttons, A presses, B goes back, Y shows an item\'s options, LB / RB switch tabs, the right stick scrolls. On a phone: put your thumb down anywhere on the left to move (push up to climb or enter); the right-hand ring holds attack, jump and your skills.'))));
  },
});
