// The chat log: bottom-left, translucent, fading when idle, with channel tabs and an
// input that takes the keyboard away from the game while it has focus.
import { G } from '../state.js';
import { guildOf } from '../game/social.js';
import { h, U, clear, sfx } from './dom.js';

const MAX = 60, TABS = [['all', 'All'], ['party', 'Party'], ['guild', 'Guild'], ['shout', 'World']];
let el = {}, lines = [], tab = 'all', idle = 0, stick = true;

export function initChat(root) {
  el.log = h('div.chat-log.scroll'); el.tabs = h('div.chat-tabs');
  el.input = h('input.chat-in', { type: 'text', maxLength: 120, placeholder: (document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches) ? 'Tap to chat…' : 'Press Enter to speak…', autocomplete: 'off', spellcheck: false, enterKeyHint: 'send' });
  for (const [k, l] of TABS) el.tabs.put(h('button' + (k === tab ? '.on' : ''), { type: 'button', data: { k }, onclick: () => { tab = k; for (const b of el.tabs.children) b.classList.toggle('on', b.dataset.k === k); rebuild(); wake(); sfx('ui_click'); } }, l));
  el.root = h('div#chat.hide', el.tabs, el.log, h('div.chat-row', el.input, h('button.chat-send', { type: 'button', 'aria-label': 'Send', onclick: send }, '➤')));
  root.put(el.root);
  el.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { send(); el.input.blur(); } else if (e.key === 'Escape') { el.input.value = ''; el.input.blur(); } });
  el.input.addEventListener('focus', () => { el.root.classList.add('open'); wake(); });
  el.input.addEventListener('blur', () => { el.root.classList.remove('open'); });
  el.log.addEventListener('scroll', () => { stick = el.log.scrollTop + el.log.clientHeight >= el.log.scrollHeight - 12; wake(); }, { passive: true });
  el.root.addEventListener('pointerenter', wake); el.root.addEventListener('pointerdown', wake);
  el.log.addEventListener('click', () => { if (document.body.classList.contains('touch')) el.input.focus(); });
  U.chatFocus = () => { el.input.focus(); };
  U.chatLine = (text, chan = 'sys') => push({ chan, text });
}
function send() { const t = el.input.value.trim(); el.input.value = ''; if (t && G.game) G.game.chatSend(t); }
function wake() { idle = 0; el.root.classList.remove('idle'); }
const shows = (l) => tab === 'all' || l.chan === tab;
function lineEl(l) {
  const d = h('div.cl.c-' + l.chan);
  if (l.from) { const tag = { shout: '[World] ', party: '[Party] ', guild: '[Guild] ' }[l.chan]; if (tag) d.put(h('span.ch', tag)); if (l.guild) d.put(h('span.g', { style: { color: guildOf(l.guild)?.color || '#7ae0a0' } }, `<${l.guild}> `)); d.put(h('b', l.from + ': ')); }
  d.put(l.text); return d;
}
function push(l) {
  lines.push(l); if (lines.length > MAX) lines.shift();
  if (shows(l)) { el.log.put(lineEl(l)); while (el.log.children.length > MAX) el.log.firstChild.remove(); if (stick) el.log.scrollTop = el.log.scrollHeight; }
  // strangers' small talk scrolls by quietly; the log wakes for what concerns you
  const me = G.char && G.char.name;
  if (/^(sys|party|guild|whisper|evil|loot)$/.test(l.chan) || (me && (l.from === me || (l.text && l.text.includes(me))))) wake();
}
function rebuild() { clear(el.log); for (const l of lines) if (shows(l)) el.log.put(lineEl(l)); el.log.scrollTop = el.log.scrollHeight; stick = true; }
export function chatEvent(e) {
  switch (e.type) {
    case 'started': lines = []; rebuild(); el.root.classList.remove('hide'); push({ chan: 'sys', text: document.body.classList.contains('touch') ? 'You wake in Velscour. Tap here to speak.' : 'You wake in Velscour. Press Enter to speak.' }); break;
    case 'chat': push({ chan: e.chan || 'say', from: e.from, text: e.text, guild: e.guild }); break;
    case 'gotItem': if (e.item) push({ chan: 'sys', text: 'You receive: ' + e.item.name + '.' }); break;
    case 'levelUp': push({ chan: 'sys', text: 'You have reached level ' + e.lvl + '.' }); break;
    case 'quest': if (e.q && (e.what === 'accept' || e.what === 'done')) push({ chan: 'sys', text: (e.what === 'done' ? 'Quest complete: ' : 'Quest accepted: ') + e.q.name }); break;
    case 'taunt': push({ chan: 'evil', from: 'Velscour', text: (e.lines || []).join(' ') }); break;
  }
}
// the log steps aside (fades) whenever your hero, or a boss you are fighting, is behind it
let underT = 0;
function underCheck(dt) {
  if ((underT -= dt) > 0) return; underT = 0.15;
  const P = G.player; if (!P || !G.game || G.mode !== 'play') return;
  const r = el.root.getBoundingClientRect();
  const behind = (a) => { const [x0, y0] = G.game.toScreen(a.x - 30, a.y - (a.h || 100)), [x1, y1] = G.game.toScreen(a.x + 30, a.y); return x1 > r.left && x0 < r.right && y1 > r.top && y0 < r.bottom; };
  let over = behind(P); if (!over && G.bossFight) for (const a of G.actors) if (a.boss && !a.dead && behind(a)) { over = true; break; }
  el.root.classList.toggle('under', document.activeElement !== el.input && over);
}
export function chatFrame(dt) { underCheck(dt); if (document.activeElement === el.input) { idle = 0; return; } idle += dt; if (idle > 6 && !el.root.classList.contains('idle')) el.root.classList.add('idle'); }
export const chatShow = (on) => el.root.classList.toggle('hide', !on);
