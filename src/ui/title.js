// Title screen, hero select (every hero saved on this device) and class select.
import { G } from '../state.js';
import { CLASSES, CLASS_IDS, CLASS_SKILLS, SKILLS, GRANTS, ROW_LEVELS, ELEM, describe } from '../data/game.js';
import { skillIcon } from './icons.js';
import { download } from './win_misc.js';
import { ATTRS } from '../data/velscour/classes.js';
import { h, U, A, portrait, clear, sfx, btn, fmt } from './dom.js';
import { titleFx } from './titlefx.js';
import { audio } from '../core/audio.js';
import { heroPicture } from '../gfx/sprites.js';

// how each calling plays, for someone choosing their first: [role, range, difficulty 1-3]
const ROLE = { paladin: ['Tank · Healer', 'Melee', 1], ranger: ['Damage', 'Ranged', 1], wizard: ['Damage', 'Ranged', 1], necromancer: ['Summoner', 'Ranged', 2], barbarian: ['Damage', 'Melee', 1],
  dragoon: ['Damage', 'Melee', 2], totem_master: ['Support · Summoner', 'Ranged', 2], death_knight: ['Tank · Damage', 'Melee', 2], arcane_sorcerer: ['Damage', 'Ranged', 2], carrion_witch: ['Summoner · Curses', 'Ranged', 3],
  bard: ['Support', 'Ranged', 3], slime_lord: ['Summoner', 'Melee', 3], boomerang_knight: ['Damage', 'Mid range', 2], lancer: ['Tank', 'Melee', 2], dragon_knight: ['Damage · Tank', 'Melee', 2],
  gunner: ['Damage', 'Ranged', 2], monk: ['Damage · Healer', 'Melee', 3], rogue: ['Damage', 'Melee', 3], ninja: ['Damage', 'Melee', 3] };
const FIRST = ['paladin', 'wizard', 'barbarian'];
let el = {}, fx = null, pick = CLASS_IDS[0], hsel = null, ready = false, busy = false, selBack = null, pTree = 0, pSkill = null;

export function initTitle(root) {
  const embers = h('div.embers'); for (let i = 0; i < 28; i++) embers.put(h('i', { style: { left: (Math.random() * 100).toFixed(1) + '%', animationDuration: (7 + Math.random() * 9).toFixed(1) + 's', animationDelay: (-Math.random() * 16).toFixed(1) + 's', '--dx': (Math.random() * 120 - 60).toFixed(0) + 'px', '--s': (0.5 + Math.random()).toFixed(2) } }));
  el.actions = h('div.title-actions', h('div.title-loading', h('span.spin'), 'Waking the Hollow…'));
  // the logo: rusted iron; the rust smoulders as a wave of light runs through it, its deepest seams ignite, a light sweep
  el.logo = h('div.title-logo-wrap.logo-wrap', { role: 'img', 'aria-label': 'Velscour: Hollowbound' },
    h('img.title-logo', { src: A('ui/title_hollowbound.webp'), alt: '', draggable: false }),
    h('i.logo-aura'),
    h('img.logo-veins', { src: A('ui/title/logo_veins.webp'), alt: '', draggable: false }),
    h('img.logo-cracks', { src: A('ui/title/logo_cracks.webp'), alt: '', draggable: false }),
    h('i.logo-shine'), h('i.logo-ring'));
  el.main = h('div.title-main', h('div.logo-par', el.logo), el.actions,
    h('p.title-foot', 'Keyboard, gamepad or touch  ·  your heroes are saved on this device  ·  ',
      h('button.title-link', { type: 'button', title: 'Bring a hero back from a file made with Menu > Export this hero', onclick: () => el.file.click() }, 'Import a hero')));
  // a hero carried over from another browser or kept as a file (game.exportHero / importHero)
  el.file = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: async () => {
    const f = el.file.files[0]; el.file.value = ''; if (!f) return;
    try { if (f.size > 4e6) throw new Error('That file is too big to be a hero.'); const i = G.game.importHero(await f.text()); sfx('quest_done'); hsel = i.slot; showHeroes(); U.toast(`${i.name}, level ${i.lvl}, ${i.replaced ? 'is restored from the file' : 'joins your heroes'}.`); }
    catch (e) { sfx('ui_error'); U.toast(e.message || 'That file could not be read.'); }
  } }); root.put(el.file);
  el.grid = h('div.cs-grid.scroll'); el.det = h('div.cs-det');
  el.select = h('div.title-select.hide', h('h2', 'Choose who wakes'), h('div.cs-main', el.grid, el.det));
  el.hgrid = h('div.cs-grid.hg.scroll'); el.hdet = h('div.cs-det.hd');
  el.heroes = h('div.title-select.hide', h('h2', 'Your heroes'), h('div.cs-main', el.hgrid, el.hdet));
  el.bg = h('div.title-bg', h('div.fog.f1'), h('div.fog.f2'), h('div.moon'), embers, h('div.vignette'));
  el.copy = h('p.title-copy', 'Copyright Jamie Herrington (Blastorama Gaming) 2026');
  el.root = h('div#title.intro', el.bg, el.main, el.heroes, el.select, el.copy);
  root.put(el.root);
  try { new ResizeObserver(fit).observe(el.root); document.fonts && document.fonts.ready.then(fit); } catch (e) { addEventListener('resize', fit); }
  // the logo wakes: it rises out of the dark, then its fissures ignite; any key or tap skips ahead
  setTimeout(() => el.root.classList.add('awake'), 1500);
  setTimeout(() => el.root.classList.remove('intro'), 3200);
  const skip = () => { if (!el.root.classList.contains('intro')) return; el.root.classList.add('awake'); el.root.classList.remove('intro'); };
  addEventListener('keydown', skip, { once: true }); el.root.addEventListener('pointerdown', skip, { once: true });
  addEventListener('pointermove', (e) => { if (G.mode !== 'title') return; el.root.style.setProperty('--px', (e.clientX / innerWidth - 0.5) * 2); el.root.style.setProperty('--py', (e.clientY / innerHeight - 0.5) * 2); }, { passive: true });
  try { fx = titleFx(el.bg, el.logo); fx.run(true); } catch (e) { console.warn('title fx', e); }
  audio.music('title');   // Bellmourn's "Frozen Hearts" (starts with the first click or key where the browser holds autoplay back)
  // toTitle(deleted, toHeroes): back from the game; toHeroes opens the hero select straight away
  U.toTitle = (deleted, toHeroes) => {
    if (deleted) G.char = null; G.mode = 'title'; G.paused = false; U.hudShow(false); U.chatShow(false); el.root.classList.remove('hide', 'out'); fx && fx.run(true); audio.music('title'); audio.ambience(null);
    showMain(); if (toHeroes && G.game.hasSave()) showHeroes();
  };
}
export function titleFatal(title, msg) {
  if (!el.root) return; el.root.classList.remove('hide');
  clear(el.actions).put(h('div.fatal', h('h3', title), h('p', msg)));
}
export function titleReady() {
  ready = true; showMain();
  // back from a reload after the GPU device was lost (main.js): the hero who was playing steps straight back in
  let slot = null; try { slot = sessionStorage.getItem('hb_resume'); sessionStorage.removeItem('hb_resume'); } catch (e) { /* no storage */ }
  if (slot && G.game.heroes().some(i => i.slot === slot)) play(slot);
}

const screen = (s) => { for (const k of ['main', 'heroes', 'select']) el[k].classList.toggle('hide', k !== s); el.copy.classList.toggle('hide', s !== 'main'); };

// ------------------------------------------------------------------ fitting (css: "hero select and class select")
// A name in a place that may be too small for it: fitNames() runs the ones that are to their end and back.
const mq = (sel, text, props) => h(sel + '.mq', props || {}, h('i', text));
function fitNames() {
  const all = [...el.root.querySelectorAll('.mq')].filter((m) => m.offsetParent);
  for (const m of all) m.classList.remove('run');
  const over = all.map((m) => m.firstChild.offsetWidth - m.clientWidth);
  all.forEach((m, k) => { const d = over[k]; if (d < 1) return; m.style.setProperty('--mqd', -(d + 14) + 'px'); m.style.setProperty('--mqt', (1.8 + d / 24).toFixed(1) + 's'); m.classList.add('run'); });
}
// The biggest cards that still show every one of them without scrolling; where there is no such size, the smallest
// that reads well, and the grid scrolls. (Held upright the cards are one strip: its size is the stylesheet's.)
const STRIP = '(max-width:760px) and (min-height:521px)', CARD = [86, 150];
function fitGrid(g) {
  if (!g.offsetParent) return; if (matchMedia(STRIP).matches) { g.style.removeProperty('--cw'); return; }
  const cs = getComputedStyle(g), gap = parseFloat(cs.columnGap) || 8, lh = parseFloat(cs.getPropertyValue('--lh')) || 28, n = g.children.length;
  const W = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let cw = CARD[0];
  for (let cols = 1; cols <= n; cols++) {
    const w = Math.min(CARD[1], Math.floor((W - (cols - 1) * gap) / cols)); if (w < CARD[0]) break;
    const rows = Math.ceil(n / cols); cw = w; if (rows * (Math.round(w * 1.2) + lh) + (rows - 1) * gap <= H) break;
  }
  g.style.setProperty('--cw', cw + 'px');
}
function fit() { if (!el.root || el.root.classList.contains('hide')) return; fitGrid(el.grid); fitGrid(el.hgrid); fitNames(); }
const show = (card) => card && card.scrollIntoView({ block: 'nearest', inline: 'nearest' });

const heroLine = (i) => `Level ${i.lvl} ${CLASSES[i.cls]?.name || ''}`;

function showMain() {
  if (!ready) return; screen('main'); clear(el.actions); busy = false;
  const g = G.game, list = g.heroes(), info = list[0];
  if (info) el.actions.put(h('button.tbtn.primary', { type: 'button', onclick: () => play(info.slot) }, h('b', 'Continue'), h('small', `${info.name}  ·  ${heroLine(info)}${info.map ? '  ·  ' + info.map : ''}`)));
  if (list.length > 1) el.actions.put(h('button.tbtn', { type: 'button', onclick: () => { sfx('ui_open'); showHeroes(); } }, h('b', 'Choose Hero'), h('small', `${list.length} heroes wait on this device`)));
  el.actions.put(h('button.tbtn' + (info ? '' : '.primary'), { type: 'button', onclick: () => { sfx('ui_open'); showSelect(showMain); } }, h('b', 'New Hero'), info ? h('small', 'Another calling; your others are kept') : h('small', 'Nineteen callings. One Hollow.')));
}
async function start(fn) {
  if (busy) return; busy = true; sfx('ui_click'); el.root.classList.add('out');
  try { await fn(); } catch (e) { console.error(e); busy = false; el.root.classList.remove('out'); U.toast && U.toast('That save could not be read.'); }
}
const play = (slot) => start(() => G.game.loadGame(slot));

// ------------------------------------------------------------------ hero select
function showHeroes() {
  const list = G.game.heroes(); if (!list.length) { showMain(); return; }
  screen('heroes'); clear(el.hgrid);
  if (!list.some((i) => i.slot === hsel)) hsel = list[0].slot;
  for (const i of list) {
    const C = CLASSES[i.cls] || {};
    el.hgrid.put(h('button.cs-card.hc' + (i.slot === hsel ? '.on' : ''), { type: 'button', data: { slot: i.slot }, style: { '--cc': C.color || '#888' },
      onclick: (e) => { if (hsel === i.slot) return; hsel = i.slot; sfx('ui_click'); for (const c of el.hgrid.children) c.classList.toggle('on', c.dataset.slot === hsel); heroDetail(list); show(e.currentTarget); },
      ondblclick: () => play(i.slot) },
    dressed(h('img', { src: portrait(i.cls), alt: '', draggable: false }), i), h('em.hc-lv', 'Lv ' + i.lvl), h('span.cs-lbl', mq('b', i.name), mq('small', C.name || i.cls))));
  }
  el.hgrid.put(h('button.cs-card.hc.hc-new', { type: 'button', onclick: () => { sfx('ui_open'); showSelect(showHeroes); } }, h('i', '+'), h('span.cs-lbl', mq('b', 'New hero'), mq('small', 'Choose a calling'))));
  heroDetail(list); fit(); show(el.hgrid.querySelector('.on'));
}
function heroDetail(list) {
  const i = list.find((x) => x.slot === hsel), C = CLASSES[i.cls] || {};
  const del = () => U.confirm({ title: `Delete ${i.name}?`, text: `${i.name}, ${heroLine(i).toLowerCase()}, will be erased from this device for good.`, yes: 'Delete forever', danger: true }, () => { G.game.deleteSave(i.slot); sfx('ui_close'); hsel = null; showHeroes(); });
  const row = (k, v) => v ? [h('dt', k), h('dd', v)] : null;
  el.hdet.style.setProperty('--cc', C.color || '#f6cf6a');
  clear(el.hdet).put(
    dressed(h('img.cs-art', { src: portrait(i.cls), alt: `${i.name}, ${C.name || i.cls}`, draggable: false }), i),
    h('div.cs-head', mq('h3', i.name), h('div.cs-prim', heroLine(i))),
    h('div.cs-body.scroll',
      h('dl.hc-stats', row('Resting at', i.map || '—'), row('Guild', i.guild ? `<${i.guild}>` : ''), row('Time played', playTime(i.playT)), row('Last played', ago(i.last)), row('Quests done', i.quests ? fmt(i.quests) : ''), row('Foes slain', i.kills ? fmt(i.kills) : ''))),
    h('div.cs-foot', h('div.cs-bar', btn('‹ Back', () => showMain(), 'sm'),
      btn('Export', () => { const f = G.game.exportHero(i.slot); if (f) { download(f.name, f.text); U.toast('Exported. Import a hero (title screen) reads the file back, on any browser.'); } }, 'sm'), btn('Delete…', del, 'sm danger'),
      btn('Play', () => play(i.slot), 'primary big'))));
  fitNames();
}
// the hero as they stand now (their shown gear), over the class portrait once it is composed
function dressed(img, i) {
  heroPicture(i.cls, i.equip).then((url) => { if (url) { img.src = url; img.classList.add('hero-look'); img.classList.toggle('px', G.settings.hiResHero === false); } });
  return img;
}
function playTime(s) { const m = Math.floor((s || 0) / 60); return m < 1 ? 'a few moments' : m < 60 ? m + 'm' : Math.floor(m / 60) + 'h ' + (m % 60) + 'm'; }
function ago(t) {
  if (!t) return ''; const d0 = new Date(), d = new Date(t), day = 864e5;
  const days = Math.round((new Date(d0.toDateString()) - new Date(d.toDateString())) / day);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 14 ? days + ' days ago' : d.toLocaleDateString();
}

// ------------------------------------------------------------------ class select (a new hero)
function showSelect(back) {
  selBack = back || showMain; screen('select'); clear(el.grid);
  const best = {}; for (const i of G.game.heroes()) best[i.cls] = Math.max(best[i.cls] || 0, i.lvl);
  for (const id of CLASS_IDS) { const C = CLASSES[id]; el.grid.put(h('button.cs-card' + (id === pick ? '.on' : ''), { type: 'button', data: { id }, style: { '--cc': C.color }, onclick: (e) => { if (pick !== id) { pTree = 0; pSkill = null; } pick = id; sfx('ui_click'); for (const c of el.grid.children) c.classList.toggle('on', c.dataset.id === id); detail(); show(e.currentTarget); } }, h('img', { src: portrait(id), alt: '', draggable: false, loading: 'lazy' }), FIRST.includes(id) && !best[id] ? h('em.cs-first', { title: 'A good first hero' }, '★ Starter') : null, best[id] ? h('em.hc-lv', { title: 'You already have a hero of this calling' }, 'Lv ' + best[id]) : null, h('span.cs-lbl', mq('b', C.name)))); }
  // the name is the player's to give: the box starts empty (and is emptied again once that hero has begun)
  if (!el.name) {
    el.name = h('input.inp.cs-name', { type: 'text', maxLength: 14, placeholder: 'Name your hero', 'aria-label': 'Your hero\'s name', spellcheck: false, autocomplete: 'off', autocapitalize: 'words', enterKeyHint: 'go' });
    el.warn = h('p.cs-warn', { role: 'alert' });
    el.name.oninput = () => warn('');
  }
  warn('');
  detail(); fit(); show(el.grid.querySelector('.on'));
}
function warn(msg) {
  el.warn.textContent = msg; el.warn.classList.toggle('show', !!msg); el.name.classList.remove('bad');
  if (msg) { void el.name.offsetWidth; el.name.classList.add('bad'); }     // (the reflow restarts the shake)
}
function detail() {
  const C = CLASSES[pick], g = G.game;
  // nobody wakes without a name: say so, and put the cursor where it goes
  const begin = () => {
    const name = el.name.value.trim().replace(/\s+/g, ' ').slice(0, 14);
    if (!name) { sfx('ui_error'); el.name.value = ''; warn('Your hero needs a name first. Type one to begin.'); el.name.focus(); return; }
    start(() => g.newGame({ name, cls: pick }));
  };
  el.name.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') begin(); };
  const go = h('button.btn.primary.big', { type: 'button', onclick: begin }, 'Begin');    // (not btn(): an empty name answers with the error sound, not a click)
  el.det.style.setProperty('--cc', C.color);
  clear(el.det).put(
    h('img.cs-art', { src: portrait(pick), alt: C.name, draggable: false }),
    h('div.cs-head', mq('h3', C.name)),
    // (only the name is fixed: on a small screen the rest of the sheet scrolls under it, down to the foot)
    h('div.cs-body.scroll',
      h('div.cs-prim', `Primary attribute: ${ATTRS[C.primary]?.name || C.primary}  ·  ${C.weapon ? C.weapon[0].toUpperCase() + C.weapon.slice(1) : ''}${C.offhand ? ' & ' + C.offhand : ''}`),
      h('div.cs-role', ROLE[pick] ? [h('span', ROLE[pick][0]), h('span', ROLE[pick][1]), h('span.cs-diff', { title: 'How hard it is to play well' }, 'Difficulty ', h('b', '◆'.repeat(ROLE[pick][2]) + '◇'.repeat(3 - ROLE[pick][2])))] : null),
      h('p', C.desc), skillPreview(pick)),
    h('div.cs-foot', el.warn, h('div.cs-bar', btn('‹ Back', () => selBack(), 'sm'), el.name, go)));
  fitNames();
}
// What the calling can do: its schools as tabs, the nine skills of each by the level they open at, and the one you
// point at (or tap) in its own words. The skills a new hero starts with are marked.
function skillPreview(cls) {
  const C = CLASSES[cls], all = CLASS_SKILLS[cls] || [], start = new Set(GRANTS.filter(([lv]) => lv <= 1).map(([, t, i]) => `${cls}.${t}.${i}`));
  if (cls === 'dragoon') start.add('dragoon.3.0'); if (cls === 'rogue') start.add('rogue.0.1');
  const list = all.filter((s) => s.tree === pTree); if (!pSkill || SKILLS[pSkill]?.classId !== cls || SKILLS[pSkill].tree !== pTree) pSkill = (list.find((s) => start.has(s.id)) || list[0] || {}).id;
  const out = h('div.cs-skills'), say = h('div.cs-say');
  const tell = (s) => { pSkill = s.id; for (const c of out.querySelectorAll('.cs-sk')) c.classList.toggle('on', c.dataset.id === s.id);
    let d = ''; try { d = describe(s, 1, null); } catch {}
    clear(say).put(h('b', s.name), h('small', `${(ELEM[s.el] || ELEM.phys).name} · level ${s.reqLevel}${start.has(s.id) ? ' · yours from the start' : ''}`), h('p', { html: d })); };
  out.put(h('div.cs-trees', C.trees.map((t, i) => h('button.tab' + (i === pTree ? '.on' : ''), { type: 'button', onclick: () => { pTree = i; pSkill = null; sfx('ui_click'); detail(); } }, t))));
  const rows = h('div.cs-rows');
  for (let r = 0; r < 3; r++) { const row = list.filter((s) => s.row === r); if (!row.length) continue;
    rows.put(h('div.cs-row', h('small', 'Lv ' + ROW_LEVELS[r]), row.map((s) => { const b = h('button.cs-sk' + (start.has(s.id) ? '.start' : '') + (s.id === pSkill ? '.on' : ''), { type: 'button', data: { id: s.id }, title: s.name, 'aria-label': s.name, onclick: () => { sfx('ui_click'); tell(s); } }, skillIcon(s)); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') tell(s); }); return b; }))); }
  out.put(h('div.cs-pre', rows, say)); if (SKILLS[pSkill]) tell(SKILLS[pSkill]);
  return out;
}
export function titleEvent(e) { if (e.type === 'started') { if (el.name) el.name.value = ''; el.root.classList.add('hide'); fx && fx.run(false); el.root.classList.remove('out'); busy = false; } }
