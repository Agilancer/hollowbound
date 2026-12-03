// The top-of-screen notice bar (ported from Velscour's src/ui/ticker.js, after bm/bsv's emergency ticker): a bar
// across the top that every message crawls along right to left. Five kinds, each with its own tag and colour:
// WARNING (red: boss calls, raid mechanics, ambushes), QUEST (gold: quests, rooms, dungeons), LOOT (moss: drops, gold,
// trading), AUTO (slate-teal: auto-play) and NOTICE (slate: everything else). The bar drops in while anything is
// crawling and goes back up when the last call has gone off the left edge; while it is down the HUD's top row
// (minimap, buffs, tracker, party, boss bar) slides down under it (--tkh, css/game.css).
//
// Feeds: hud.js routes 'toast', 'notice', 'roomCleared' and friends here. Other modules can call
//   emit('notice', { head, rest, kind })        kind: warn | quest | loot | auto | info (default: guessed from the text)
// Settings: G.settings.ticker (false: the old toasts) and G.settings.tickerSize (scale).
import { G } from '../state.js';

const SPEED = 11, GAP = 3.4, RUSH = 2.6, MAX_WAIT = 8;
export const KINDS = {
  warn: { tag: 'Warning', bar: 'linear-gradient(#b8160e,#840b07 42%,#560505)', ink: '#ffd23a', em: '#ffdca0' },
  quest: { tag: 'Quest', bar: 'linear-gradient(#6e4c10,#4a3106 50%,#2a1a02)', ink: '#f6cf6a', em: '#fff0c0' },
  loot: { tag: 'Loot', bar: 'linear-gradient(#2a3a1c,#1a2610 50%,#0e1508)', ink: '#c8f08a', em: '#e6ffc0' },
  auto: { tag: 'Auto', bar: 'linear-gradient(#24303a,#161e26 50%,#0c1116)', ink: '#9fd8e8', em: '#d6f2fa' },
  info: { tag: 'Notice', bar: 'linear-gradient(#2c2a36,#1b1922 50%,#0f0d14)', ink: '#cdbf9a', em: '#ece3cc' },
};
const RANK = { auto: 0, info: 0, loot: 0, quest: 1, warn: 2 };
const WARN_RE = /\b(beware|incoming|dodge|get (behind|out|away|clear|close)|stand (in|on|behind|near|still)|move (out|away)|run from|spread out|stack|soak|interrupt|ambush|charg(es|ing)|quake|enrag|frenzy|breath|gaze|beam|nova|slam|sealed|danger|collapse|break (its|the) shield|look away|great foe|stirs)/i;
const LOOT_RE = /\b(\d+ gold|picked up|loot|sold|bought|stash|bag is full|socket|gem|enchant|upgrade|equipped|rare find|you receive)/i;
const QUEST_RE = /\b(quest|bounty|bounties|trial|objective|complete|cleared|reward|dungeon|raid|level \d|unlocked|portal|victory|defeated|slain|has fallen|guild|chartered)\b/i;

export function tickerKind(text) {
  if (/^auto-play/i.test(text)) return 'auto';
  if (WARN_RE.test(text)) return 'warn';
  return QUEST_RE.test(text) ? 'quest' : LOOT_RE.test(text) ? 'loot' : 'info';
}
const plain = (html) => { const d = document.createElement('div'); d.innerHTML = String(html || ''); return d.textContent.replace(/\s+/g, ' ').trim(); };

const CSS = `
  #ticker { position: fixed; left: 0; right: 0; top: 0; padding-top: var(--st, 0px); z-index: 12; height: calc(2.05em + var(--st, 0px)); box-sizing: border-box;
    display: flex; align-items: stretch; overflow: hidden; pointer-events: none;
    font: 900 calc(15px * var(--tk-s, 1))/1 var(--head, Cinzel, Georgia, serif); letter-spacing: .07em; color: #fff; background: var(--tk-bar);
    box-shadow: inset 0 -1px 0 rgba(246,207,106,.28), inset 0 1px 0 rgba(255,255,255,.18), 0 2px 0 rgba(0,0,0,.85), 0 0 18px var(--tk-glow, transparent);
    transform: translateY(-115%); transition: transform .22s cubic-bezier(.2,.9,.3,1.15), background .3s; }
  #ticker.on { transform: none; }
  #ticker.warn { --tk-glow: rgba(255,36,14,.42); } #ticker.alert { animation: tkThrob 1.8s ease-in-out 2; }
  #ticker::before { content: ''; position: absolute; inset: 0 -2.2em 0 0; opacity: .1; background: repeating-linear-gradient(-45deg,#000 0 .5em,transparent .5em 1em); animation: tkGrain 1.1s linear infinite; }
  #ticker::after { content: ''; position: absolute; inset: 0; opacity: 0; background: linear-gradient(#fff3d8,#ff5a2a 60%,#ff2a10); mix-blend-mode: screen; }
  #ticker.flash::after { animation: tkFlash .95s ease-out; }
  #ticker .tk-tag { position: relative; z-index: 1; flex: none; display: flex; align-items: center; gap: .45em; padding: 0 1.25em 0 calc(.7em + var(--sl, 0px)); min-width: 6.2em;
    background: linear-gradient(#1a0f06,#060301); clip-path: polygon(0 0,calc(100% - .85em) 0,100% 50%,calc(100% - .85em) 100%,0 100%);
    font-size: .72em; letter-spacing: .22em; color: var(--tk-ink); text-transform: uppercase; }
  #ticker.alert .tk-tag span { animation: tkBlink 1.1s steps(1,end) 3; }
  #ticker .tk-tag svg { width: 1.5em; height: 1.4em; flex: none; }
  #ticker .tk-lane { position: relative; z-index: 1; flex: 1; min-width: 0; overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg,transparent 0,#000 1.2em,#000 calc(100% - 1.6em),transparent 100%); mask-image: linear-gradient(90deg,transparent 0,#000 1.2em,#000 calc(100% - 1.6em),transparent 100%); }
  #ticker .tk-call { position: absolute; left: 0; top: 0; bottom: 0; display: flex; align-items: center; white-space: nowrap; will-change: transform; text-shadow: 0 1px 0 #000, 0 2px 3px rgba(0,0,0,.75); }
  #ticker .tk-call i { flex: none; width: .5em; height: .5em; margin-right: .7em; transform: rotate(45deg); background: var(--c); box-shadow: 0 0 0 1.5px #000, 0 0 8px var(--c); }
  #ticker .tk-call b { color: var(--hc, #fff); } #ticker .tk-call em { font-style: normal; font-family: var(--body, sans-serif); font-weight: 700; letter-spacing: .02em; margin-left: .8em; color: var(--e); }
  #ticker .tk-call u { text-decoration: none; font-size: .7em; letter-spacing: .18em; margin-right: .7em; color: var(--c); }
  @keyframes tkFlash { 0% { opacity: .9; } 16% { opacity: .08; } 30% { opacity: .7; } 46% { opacity: .05; } 60% { opacity: .45; } 100% { opacity: 0; } }
  @keyframes tkThrob { 50% { box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 2px 0 rgba(0,0,0,.85), 0 0 32px rgba(255,46,16,.8); } }
  @keyframes tkGrain { to { transform: translateX(-1.4142em); } }
  @keyframes tkBlink { 50% { color: #ff4a2e; } }
  body.touch #ticker { font-size: calc(12.5px * var(--tk-s, 1)); }
  @media (prefers-reduced-motion: reduce) { #ticker::before, #ticker.alert { animation: none; } }
`;
const SIGN = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 1.6 23 20.4H1z" fill="currentColor" stroke="#1a0303" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 7.6v6.6" stroke="#1a0303" stroke-width="2.7" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.5" fill="#1a0303"/></svg>';

class Ticker {
  constructor(root) {
    const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    this.el = document.createElement('div'); this.el.id = 'ticker';
    this.el.innerHTML = `<div class="tk-tag">${SIGN}<span></span></div><div class="tk-lane"></div><div class="tk-said" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></div>`;
    this.lane = this.el.querySelector('.tk-lane'); this.tagText = this.el.querySelector('.tk-tag span'); this.said = this.el.querySelector('.tk-said');
    (root || document.body).appendChild(this.el);
    this.calls = []; this.seen = new Map(); this.flashAt = -1e9; this.raf = 0; this.last = 0; this.kind = null; this.shown = false;
    this.tick = (now) => this.step(now);
  }
  setKind(k) {
    if (this.kind === k) return;
    this.kind = k; const K = KINDS[k];
    this.el.classList.toggle('warn', k === 'warn');
    this.el.style.setProperty('--tk-bar', K.bar); this.el.style.setProperty('--tk-ink', K.ink);
    this.tagText.textContent = K.tag;
  }
  // the HUD's top row slides under the bar while it is down. On touch it never slides: the bar's lane is kept
  // free all the time (--tkh stays at the bar's height), because a row of buttons that jumps 26px whenever a notice
  // comes or goes is a row whose buttons a thumb keeps missing.
  show(on) {
    if (this.shown === on) return; this.shown = on;
    this.el.classList.toggle('on', on);
    this.lay();
    document.body.classList.toggle('tk-on', on);
  }
  lay() {
    const keep = document.body.classList.contains('touch');
    this.el.style.setProperty('--tk-s', G.settings.tickerSize || 1);
    const h = (this.shown || keep) ? Math.round(this.el.getBoundingClientRect().height - (parseFloat(getComputedStyle(this.el).paddingTop) || 0)) : 0;
    document.documentElement.style.setProperty('--tkh', h + 'px');
  }
  push(head, rest = '', kind = 'info', color = null) {
    head = String(head || '').trim(); if (kind !== 'info' && kind !== 'loot') head = head.toUpperCase(); rest = String(rest || '').trim();
    if (!head) return;
    // (catching up on time away replays a flood of stale lines: only quest news is worth reading afterwards)
    if (G.clock && G.clock.away > 2 && kind !== 'quest') return;
    this.el.style.setProperty('--tk-s', G.settings.tickerSize || 1);
    const key = `${head}|${rest}`;
    // (the same line again within a few seconds is not run twice)
    const now = performance.now(); if ((this.seen.get(key) || -1e9) > now - 6000) return; this.seen.set(key, now);
    if (this.seen.size > 80) for (const [k, t] of this.seen) if (t < now - 6000) this.seen.delete(k);
    // (a flood of notices never holds back a warning: the oldest waiting notices are dropped)
    const laneW0 = this.lane.clientWidth || innerWidth;
    const waiting = this.calls.filter((c) => c.x > laneW0);
    if (waiting.length >= MAX_WAIT) { const drop = waiting.find((c) => RANK[c.kind] === 0); if (!drop && RANK[kind] === 0) return; if (drop) this.drop(drop); }
    const K = KINDS[kind] || KINDS.info;
    const el = document.createElement('div'); el.className = 'tk-call';
    el.style.setProperty('--c', K.ink); el.style.setProperty('--e', K.em); if (color) el.style.setProperty('--hc', color);
    el.append(document.createElement('i'), Object.assign(document.createElement('u'), { textContent: K.tag }), Object.assign(document.createElement('b'), { textContent: head }));
    if (rest) el.append(Object.assign(document.createElement('em'), { textContent: rest }));
    this.lane.appendChild(el);
    this.show(true);
    if (kind === 'warn') this.flash();
    this.said.textContent = `${head} ${rest}`;
    const em = parseFloat(getComputedStyle(this.lane).fontSize) || 16, laneW = this.lane.clientWidth || innerWidth;
    const tail = this.calls.at(-1);
    // (a warning jumps the queue: it starts at the right edge right away, the waiting calls shuffle back behind it)
    let x = Math.max(laneW, tail ? tail.x + tail.w + GAP * em : -Infinity);
    const call = { key, kind, el, x, w: el.offsetWidth };
    if (kind === 'warn' && tail && tail.x + tail.w > laneW) {
      const first = this.calls.findIndex((c) => c.x >= laneW);
      if (first >= 0) { call.x = Math.max(laneW, first > 0 ? this.calls[first - 1].x + this.calls[first - 1].w + GAP * em : laneW); for (let j = first; j < this.calls.length; j++) this.calls[j].x += call.w + GAP * em; this.calls.splice(first, 0, call); }
      else this.calls.push(call);
    } else this.calls.push(call);
    el.style.transform = `translate3d(${call.x}px,0,0)`;
    this.recolor();
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  drop(c) {
    const i = this.calls.indexOf(c); if (i < 0) return;
    const em = parseFloat(getComputedStyle(this.lane).fontSize) || 16;
    this.calls.splice(i, 1); c.el.remove();
    for (let j = i; j < this.calls.length; j++) this.calls[j].x -= c.w + GAP * em;       // (close the gap)
  }
  recolor() {            // the bar takes the colour of the most urgent call on screen
    const laneW = this.lane.clientWidth || 1;
    let best = 'info';
    for (const c of this.calls) if (c.x < laneW && c.x + c.w > 0 && RANK[c.kind] > RANK[best]) best = c.kind;
    if (!this.calls.some((c) => c.x < laneW) && this.calls[0]) best = this.calls[0].kind;
    else if (best === 'info') { const vis = this.calls.find((c) => c.x < laneW && c.x + c.w > 0); if (vis) best = vis.kind; }
    this.setKind(best);
  }
  step(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const em = parseFloat(getComputedStyle(this.lane).fontSize) || 16, laneW = this.lane.clientWidth || 1;
    const wait = Math.max(0, (this.calls.at(-1)?.x ?? 0) - laneW);
    const v = SPEED * em * (1 + Math.min(1, wait / (0.5 * laneW)) * (RUSH - 1));
    for (const c of this.calls) { c.x -= v * dt; c.el.style.transform = `translate3d(${c.x.toFixed(1)}px,0,0)`; }
    while (this.calls.length && this.calls[0].x + this.calls[0].w < 0) this.calls.shift().el.remove();
    this.recolor();
    if (this.calls.length) this.raf = requestAnimationFrame(this.tick);
    else { this.raf = 0; this.el.classList.remove('flash', 'alert'); this.show(false); }
  }
  // (a new warning flashes the bar and blinks its tag a few times, at most once every 5 seconds; it never strobes)
  flash() {
    const now = performance.now(); if (now - this.flashAt < 5000) return; this.flashAt = now;
    this.el.classList.remove('alert', 'flash'); void this.el.offsetWidth; this.el.classList.add('alert');
    if (!G.settings.reduceFlashing) this.el.classList.add('flash');
  }
  clear() { for (const c of this.calls) c.el.remove(); this.calls = []; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.el.classList.remove('flash', 'alert'); this.show(false); }
}

let T = null, rootEl = null;
export function initTicker(root) { rootEl = root; }
export const tickerOn = () => G.settings.ticker !== false && typeof document !== 'undefined';
export function ticker() { return (T ||= new Ticker(rootEl)); }
/** A headline (title + optional rest). Returns false when the bar is off, so the caller shows it the old way. */
export function tickHeadline(head, rest, kind, color) {
  if (!tickerOn()) return false;
  head = plain(head); rest = plain(rest);
  kind = KINDS[kind] ? kind : tickerKind(`${head} ${rest}`);
  ticker().push(head, rest, kind, color);
  return true;
}
/** One line of text (split at the first ': ' or ' — ' into head and rest). */
export function tickLine(text, kind, color) {
  if (!tickerOn()) return false;
  const t = plain(text); if (!t) return true;
  kind = KINDS[kind] ? kind : tickerKind(t);
  const m = t.length > 34 ? t.match(/^(.{3,40}?)(?:: | — | - )(.+)$/) : null;
  ticker().push(m ? m[1] : t, m ? m[2] : '', kind, color);
  return true;
}
export function tickerClear() { if (T) T.clear(); }
/** Lay out the HUD's top row round the bar again (touch on or off, a new bar size, a turned screen): touch.js calls it
 *  whenever any of those changed. */
export function tickerLay() { if (tickerOn()) ticker().lay(); else if (typeof document !== 'undefined') document.documentElement.style.setProperty('--tkh', '0px'); }
