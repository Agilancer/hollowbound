// VELSCOUR : GRAVE HAND — the deck and the reading of a line of five.
// Four suits of the Velscour deck: Blades, Embers, Tides, Graves. A Hollow card (`w`) is wild.
export const SUITS = [
  { id: 'blades', name: 'Blades', rune: 'Rend', col: '#39424f' },
  { id: 'embers', name: 'Embers', rune: 'Burn', col: '#c4410c' },
  { id: 'tides', name: 'Tides', rune: 'Chill', col: '#176aa6' },
  { id: 'graves', name: 'Graves', rune: 'Leech', col: '#6d2c9c' },
];
export const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const rankName = r => RANK[r] || String(r);

export const HANDS = [
  { id: 'none', name: 'Nothing', mult: 0 },
  { id: 'pair', name: 'Pair', mult: 1 },
  { id: 'twopair', name: 'Two Pair', mult: 2 },
  { id: 'three', name: 'Three of a Kind', mult: 3 },
  { id: 'straight', name: 'Straight', mult: 4 },
  { id: 'flush', name: 'Flush', mult: 5 },
  { id: 'full', name: 'Full House', mult: 6 },
  { id: 'four', name: 'Four of a Kind', mult: 8 },
  { id: 'sflush', name: 'Straight Flush', mult: 10 },
  { id: 'five', name: 'Five of a Kind', mult: 12 },
  { id: 'royal', name: 'Royal Flush', mult: 15 },
];
export const HAND = Object.fromEntries(HANDS.map((h, i) => [h.id, i]));

/** A small seeded generator (mulberry32) so a fight can be replayed. */
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = n => Math.floor(f() * n);
  f.pick = a => a[Math.floor(f() * a.length)];
  f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}

let uid = 1;
export const card = (r, s) => ({ id: uid++, r, s });
export const hollow = () => ({ id: uid++, r: 0, s: -1, w: true });
export function freshDeck(R) {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push(card(r, s));
  return R.shuffle(d);
}

function plain(rs, flush) {
  const cnt = new Map(); for (const r of rs) cnt.set(r, (cnt.get(r) || 0) + 1);
  const c = [...cnt.values()].sort((a, b) => b - a);
  let straight = false, hi = 0;
  if (c.length === 5) {
    const s = [...rs].sort((a, b) => a - b);
    if (s[4] - s[0] === 4) { straight = true; hi = s[4]; }
    else if (s[4] === 14 && s[0] === 2 && s[3] === 5) { straight = true; hi = 5; }
  }
  if (c[0] === 5) return HAND.five;
  if (straight && flush) return hi === 14 ? HAND.royal : HAND.sflush;
  if (c[0] === 4) return HAND.four;
  if (c[0] === 3 && c[1] === 2) return HAND.full;
  if (flush) return HAND.flush;
  if (straight) return HAND.straight;
  if (c[0] === 3) return HAND.three;
  if (c[0] === 2 && c[1] === 2) return HAND.twopair;
  if (c[0] === 2) return HAND.pair;
  return HAND.none;
}

/** Read five cards: { rank (index into HANDS), id, name, mult, suits: [n of each suit] }. Hollow cards take the best rank and the line's commonest suit. */
export function evalLine(cards) {
  const real = cards.filter(c => !c.w), nw = cards.length - real.length;
  const suits = [0, 0, 0, 0]; for (const c of real) suits[c.s]++;
  let top = 0; for (let s = 1; s < 4; s++) if (suits[s] > suits[top]) top = s;
  suits[top] += nw;
  const flush = suits[top] === 5, rs = real.map(c => c.r);
  let best = 0;
  if (!nw) best = plain(rs, flush);
  else {
    const opts = []; for (let r = 2; r <= 14; r++) opts.push(r);
    const go = (k, acc) => {
      if (k === nw) { const v = plain(acc, flush); if (v > best) best = v; return; }
      for (const r of opts) { acc.push(r); go(k + 1, acc); acc.pop(); }
    };
    go(0, rs.slice());
  }
  const h = HANDS[best];
  return { rank: best, id: h.id, name: h.name, mult: h.mult, suits };
}
