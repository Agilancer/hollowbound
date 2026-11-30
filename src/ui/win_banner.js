// The War Banner Studio (Velscour's src/ui/bannercustomizer.js): a Lancer opens a Banner Kit and tailors the cloth,
// colours, pattern and crest of the banner on his back (gfx/bannergen.js paints it, gfx/lancerbanner.js flies it).
import { G } from '../state.js';
import { BANNER_SHAPES, BANNER_COLORS, BANNER_PATTERNS, PATTERN_COLORS, BANNER_EMBLEMS, EMBLEM_COLORS, DEFAULT_BANNER, createBannerCanvas } from '../gfx/bannergen.js';
import { BANNERS, BANNER_IX, BANNER_SHEET, BANNER_COLS } from '../data/banners.js';
import { h, U, A, sfx, btn } from './dom.js';

const PARTS = [
  ['shape', 'Cloth Silhouette', BANNER_SHAPES], ['color', 'Field Colour', BANNER_COLORS, true], ['pattern', 'Heraldic Pattern', BANNER_PATTERNS],
  ['patternColor', 'Pattern & Trim Colour', PATTERN_COLORS, true], ['emblem', 'Heraldic Crest', BANNER_EMBLEMS], ['emblemColor', 'Crest Colour', EMBLEM_COLORS, true]];

U.openBanner = function openBanner(kitId) {
  const c = G.char; if (!c || c.cls !== 'lancer') { U.toast('Only a Lancer can unfurl and customize the War Banner.'); return; }
  const cur = { ...(c.banner && !c.banner.skin ? c.banner : c.bannerOwn || DEFAULT_BANNER) }, own = {}; let unfurl = 1, close;
  const canvas = h('canvas.bn-live', { width: 144, height: 336 }), g = canvas.getContext('2d'), pct = h('span', '100%'), opts = h('div.bn-opts');
  const pole = new Image(); pole.onload = () => preview(); pole.src = A('fx/lancer/banner_pole.png');
  const slider = h('input', { type: 'range', min: 18, max: 100, value: 100, 'aria-label': 'Valor unfurl' });
  slider.oninput = () => { unfurl = slider.value / 100; pct.textContent = slider.value + '%'; preview(); };
  for (const [type, title, set, sw] of PARTS) {
    const name = h('small'), row = h('div.bn-row');
    own[type] = { name, set, sw, els: Object.values(set).map((o) => {
      const el = h(sw ? 'button.bn-sw' : 'button.tab', { type: 'button', title: sw ? o.name : o.desc || o.name, 'aria-label': o.name, onclick: () => { cur[type] = o.id; sfx('ui_click'); paint(); } }, sw ? null : o.name);
      if (sw) el.style.background = o.hex; el._id = o.id; row.put(el); return el;
    }) };
    opts.put(h('div.bn-sec', h('div.sec-h', title, h('span.grow'), name), row));
  }
  function paint() {
    for (const t in own) { const p = own[t]; for (const el of p.els) el.classList.toggle('on', el._id === cur[t]); p.name.textContent = p.sw ? p.set[cur[t]]?.name || '' : ''; }
    preview();
  }
  function preview() {
    const tex = createBannerCanvas(cur), H = Math.round(96 * unfurl), top = 44;
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height);
    if (pole.complete && pole.naturalWidth) g.drawImage(pole, 0, 0, 64, 112, 72 - 96, top - 24 * 3, 192, 336), g.drawImage(pole, 0, 60, 64, 16, 72 - 96, top + 88 * 3, 192, 48);
    g.drawImage(tex, 0, 0, 48, H, 0, top, 144, H * 3);
    if (unfurl < 0.98) { const y = top + H * 3; g.fillStyle = (BANNER_COLORS[cur.color] || BANNER_COLORS.azure).dark; g.fillRect(0, y - 4, 144, 9); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y - 3, 144, 2); }
  }
  const random = () => { for (const [type, , set] of PARTS) { const k = Object.keys(set); cur[type] = k[Math.floor(Math.random() * k.length)]; } sfx('ui_click'); paint(); };
  const box = h('div.panel.bn-studio', h('h3', 'War Banner Studio'),
    h('div.bn-wrap', h('div.bn-side', h('div.bn-frame', canvas), h('label.bn-unf', h('span', 'Valor unfurl: ', pct), slider)), opts),
    h('div.row.end.wrap.bn-acts', btn('Randomize', random), btn("The Order's V", () => { if (G.game.setBanner(null, kitId)) close(); else sfx('ui_error'); }), h('span.grow'), btn('Cancel', () => close()), btn('Apply Design', () => { if (G.game.setBanner(cur, kitId)) close(); else sfx('ui_error'); }, 'primary')));
  close = U.modal(box, { id: 'banner', backdropClose: false });
  paint();
  const end = () => box.classList.toggle('end', box.scrollTop + box.clientHeight >= box.scrollHeight - 6);      // (the phone's "more" cue goes at the bottom)
  box.addEventListener('scroll', end); end();
};

// ---- the Hero sheet's banner picker: the painted banners (data/banners.js), free to change at any time
const SKW = 48, SKH = 96, at = (i) => [(i % BANNER_COLS) * SKW, Math.floor(i / BANNER_COLS) * SKH];
/** A painted banner as a pixel-true thumbnail, k = scale. */
export function bannerThumb(i, k = 1) {
  const [x, y] = at(i), el = h('span.bn-th');
  Object.assign(el.style, { width: SKW * k + 'px', height: SKH * k + 'px', backgroundImage: `url("${A(BANNER_SHEET)}")`, backgroundSize: SKW * BANNER_COLS * k + 'px auto', backgroundPosition: `${-x * k}px ${-y * k}px` });
  return el;
}
export const bannerName = (c) => (!c.banner ? BANNERS[0].name : c.banner.skin ? BANNERS[BANNER_IX[c.banner.skin] ?? 0].name : 'Your own design');
U.openBannerPicker = function openBannerPicker() {
  const c = G.char; if (!c || c.cls !== 'lancer') return;
  const own = c.banner && !c.banner.skin ? c.banner : c.bannerOwn, ownC = own ? createBannerCanvas(own) : null;
  let sel = !c.banner ? 'order' : c.banner.skin || 'own', close, last, row;
  const canvas = h('canvas.bn-live', { width: 144, height: 336 }), g = canvas.getContext('2d'), name = h('b'), grp = h('small'), list = h('div.bn-list'), tiles = new Map();
  const sheet = new Image(), pole = new Image(); sheet.onload = pole.onload = () => preview(); sheet.src = A(BANNER_SHEET); pole.src = A('fx/lancer/banner_pole.png');
  function preview() {
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, 144, 336);
    if (pole.complete && pole.naturalWidth) g.drawImage(pole, 3, 0, 58, 135, 0, 0, 144, 336);
    const k = 144 / 58, X = 5 * k, Y = 24 * k, w = SKW * k, hh = SKH * k;      // (the skin hangs at x 8, y 24 of the pole's picture)
    if (sel === 'own') { if (ownC) g.drawImage(ownC, 0, 0, SKW, SKH, X, Y, w, hh); return; }
    const [x, y] = at(BANNER_IX[sel] ?? 0); if (sheet.complete && sheet.naturalWidth) g.drawImage(sheet, x, y, SKW, SKH, X, Y, w, hh);
  }
  const paint = () => { for (const [id, el] of tiles) el.classList.toggle('on', id === sel); const b = BANNERS[BANNER_IX[sel]]; name.textContent = b ? b.name : 'Your own design'; grp.textContent = b ? b.group : 'War Banner Studio'; preview(); };
  const pick = (id) => { sel = id; sfx('ui_click'); paint(); };
  const apply = () => { if (G.game.pickBanner(sel)) { U.toast(`You ride under ${name.textContent}.`); close(); } else sfx('ui_error'); };
  const tile = (id, label, art) => { const el = h('button.bn-tile', { type: 'button', title: label, 'aria-label': label, onclick: () => pick(id), ondblclick: () => apply() }, art); tiles.set(id, el); return el; };
  BANNERS.forEach((b, i) => {
    if (b.group !== last) { last = b.group; row = h('div.bn-tiles'); list.put(h('div.bn-sec', h('div.sec-h', b.group), row)); }
    row.put(tile(b.id, b.name, bannerThumb(i)));
    if (!i && ownC) { const t = h('canvas.bn-th', { width: SKW, height: SKH }); t.getContext('2d').drawImage(ownC, 0, 0); row.put(tile('own', 'Your own design', t)); }
  });
  const box = h('div.panel.bn-studio.bn-pick', h('h3', 'Choose Your War Banner'),
    h('div.bn-wrap', h('div.bn-side', h('div.bn-frame', canvas), h('div.bn-cap', name, grp)), list),
    h('div.row.end.wrap.bn-acts', btn('Random', () => { pick(BANNERS[Math.floor(Math.random() * BANNERS.length)].id); tiles.get(sel).scrollIntoView({ block: 'nearest' }); }), h('span.grow'), btn('Cancel', () => close()), btn('Fly this banner', apply, 'primary')));
  close = U.modal(box, { id: 'bannerpick' });
  paint(); tiles.get(sel)?.scrollIntoView({ block: 'nearest' });
};
