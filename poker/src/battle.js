// VELSCOUR : GRAVE HAND — a fight on the Slab. Pure rules, no DOM: the UI and the node checks both drive this.
//
// The Slab is 5 x 5. Both fighters draw from one deck and lay cards on any empty stone. The moment a row,
// a column or a long diagonal holds five cards it is read as a poker hand and struck against the other
// fighter by whoever laid the fifth card; then those five cards burn away and the stones are free again.
// Suits carry runes when three or more share a struck line: Blades rend, Embers burn, Tides chill, Graves leech.
import { evalLine, freshDeck, hollow, HANDS } from './cards.js';

export const LINES = (() => {
  const L = [];
  for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map(c => r * 5 + c));
  for (let c = 0; c < 5; c++) L.push([0, 1, 2, 3, 4].map(r => r * 5 + c));
  L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return L;
})();
const LINES_OF = Array.from({ length: 25 }, (_, i) => LINES.map((l, k) => l.includes(i) ? k : -1).filter(k => k >= 0));
export const isDiag = k => k >= 10;
export const isCard = c => !!c && !c.seal;
export const RES_MAX = 10;

export const SKILLS = {
  heal: { name: 'Lay on Hands', cost: 6, text: 'Mend a quarter of your life.' },
  palm: { name: 'Palm', cost: 4, target: true, text: 'Lift any card off the Slab into your hand.' },
  immolate: { name: 'Immolate', cost: 5, target: true, text: 'Burn a card off the Slab. The foe takes your Attack and catches fire.' },
  bloodlust: { name: 'Bloodlust', cost: 5, text: 'Lay two more cards this turn.' },
  exhume: { name: 'Exhume', cost: 5, text: 'Draw a Hollow card: it stands for any card.' },
  mark: { name: 'Mark Prey', cost: 5, text: 'Your next struck line hits twice as hard.' },
};

function mkSide(d, isHero) {
  return {
    isHero, name: d.name, hp: Math.min(d.hp, d.max), max: d.max, atk: d.atk, armor: d.armor || 0, handSize: d.handSize || 4, plays: d.plays || 2,
    hand: [], res: d.res || 0, st: { burn: null, chill: 0, frozen: 0, mark: 0 }, perks: d.perks || {}, skill: d.skill || null,
    potions: d.potions || 0, cunning: d.cunning == null ? 1 : d.cunning, turns: 0,
  };
}

export function newBattle(hero, foe, R) {
  const B = { R, board: Array(25).fill(null), deck: freshDeck(R), burned: [], sides: [mkSide(hero, true), mkSide(foe, false)], turn: 0, left: 0, laid: 0, undo: null, over: -1, round: 0 };
  // seven cards lie on the Slab already; no line starts more than three deep
  const cells = R.shuffle([...Array(25).keys()]);
  let n = 0;
  for (const c of cells) {
    if (n >= 7) break;
    if (LINES_OF[c].some(k => LINES[k].filter(i => B.board[i]).length >= 3)) continue;
    B.board[c] = B.deck.pop(); n++;
  }
  for (const S of B.sides) { for (let i = 0; i < (S.perks.startWild || 0); i++) S.hand.push(hollow()); fill(B, S); if (S.perks.firstBlood) S.st.mark = 1; }
  if (B.sides[1].perks.quick) B.turn = 1;
  const ev = []; begin(B, ev);
  return { B, ev };
}

function draw(B) {
  if (!B.deck.length) { B.deck = B.R.shuffle(B.burned.filter(c => !c.w)); B.burned = []; }
  return B.deck.pop() || null;
}
function fill(B, S) { while (S.hand.length < S.handSize) { const c = draw(B); if (!c) break; S.hand.push(c); } }

function hurt(B, w, n, ev, why) {
  const S = B.sides[w]; n = Math.max(0, Math.round(n)); S.hp = Math.max(0, S.hp - n);
  ev.push({ t: 'hurt', w, n, why });
  if (S.hp <= 0 && B.over < 0) { B.over = 1 - w; ev.push({ t: 'over', win: 1 - w }); }
}
function mend(B, w, n, ev) {
  const S = B.sides[w]; n = Math.min(S.max - S.hp, Math.max(0, Math.round(n)));
  if (n > 0) { S.hp += n; ev.push({ t: 'heal', w, n }); }
}

/** What a struck line would do: worked out without touching anything (the foe's wits and the hints use it too). */
export function lineHit(B, w, e, k, combo, markLeft) {
  const A = B.sides[w], D = B.sides[1 - w], P = A.perks;
  let mult = e.mult; if (mult <= 0) return null;
  mult += (P.hand && P.hand[e.id]) || 0;
  let f = 1;
  if (combo > 1) f += 0.5;
  if (isDiag(k)) f += P.diag || 0;
  if (P.rage) f += Math.min(0.6, Math.floor((1 - A.hp / A.max) * 10) * 0.1);
  if (P.furious && A.hp * 2 < A.max) f += 0.35;
  const mark = markLeft == null ? A.st.mark : markLeft; if (mark) f += 1;
  const lv = [0, 0, 0, 0];
  for (let s = 0; s < 4; s++) {
    if (e.suits[s] < 2) continue;
    lv[s] = Math.max(0, Math.min(3, e.suits[s] - 2 + ((P.rune && P.rune[s]) || 0) + (P.runeAll || 0)));
    if (D.perks.ward === s) lv[s] = 0;
  }
  f += 0.25 * lv[0];
  const dmg = Math.max(1, Math.round(A.atk * mult * f) - D.armor);
  const out = { dmg, mult, lv, mark: !!mark, hand: e };
  if (lv[1]) out.burn = { d: Math.max(1, Math.ceil(A.atk * 0.4 * lv[1])), t: 3 };
  if (lv[2]) out.chill = lv[2];
  if (lv[3]) out.heal = Math.round(dmg * 0.25 * lv[3]);
  if (P.steal) out.heal = (out.heal || 0) + Math.round(dmg * P.steal);
  return out;
}

function begin(B, ev) {
  if (B.over >= 0) return;
  const w = B.turn, S = B.sides[w];
  S.turns++; if (w === 0) B.round++;
  ev.push({ t: 'turn', w });
  if (S.st.burn) { hurt(B, w, S.st.burn.d, ev, 'burn'); if (--S.st.burn.t <= 0) S.st.burn = null; if (B.over >= 0) return; }
  if (S.perks.regen) mend(B, w, S.perks.regen, ev);
  if (S.perks.seals && S.turns % 3 === 0) {
    const free = B.board.map((c, i) => c ? -1 : i).filter(i => i >= 0);
    B.R.shuffle(free);
    const cells = free.slice(0, Math.min(S.perks.seals, Math.max(0, free.length - 4)));
    for (const c of cells) B.board[c] = { seal: 3 };
    if (cells.length) ev.push({ t: 'seal', w, cells });
  }
  B.undo = null; B.laid = 0;
  if (S.st.frozen > 0) { S.st.frozen--; ev.push({ t: 'frozen', w }); B.left = 0; endTurn(B, ev); return; }
  B.left = Math.max(1, S.plays - (S.st.chill > 0 ? 1 : 0));
  if (S.st.chill > 0) { S.st.chill--; ev.push({ t: 'chilled', w }); }
}

export const canPlace = (B, cell) => B.over < 0 && B.left > 0 && B.board[cell] == null;

/** Lay a card from the hand of whoever's turn it is. Returns the events for the UI to play. */
export function place(B, cardId, cell) {
  const ev = [], w = B.turn, S = B.sides[w];
  const hi = S.hand.findIndex(c => c.id === cardId);
  if (hi < 0 || !canPlace(B, cell)) return ev;
  const c = S.hand.splice(hi, 1)[0];
  B.board[cell] = c; B.left--; B.laid++;
  S.res = Math.min(RES_MAX, S.res + 1);
  ev.push({ t: 'place', w, cell, card: c });
  const done = LINES_OF[cell].filter(k => LINES[k].every(i => isCard(B.board[i])));
  B.undo = done.length ? null : { cell, cardId: c.id };
  if (done.length) strike(B, w, done, ev);
  return ev;
}

function strike(B, w, done, ev) {
  const A = B.sides[w], D = B.sides[1 - w];
  const reads = done.map(k => ({ k, e: evalLine(LINES[k].map(i => B.board[i])) }));
  const scoring = reads.filter(x => x.e.mult > 0).length;
  let mark = A.st.mark;
  for (const { k, e } of reads) {
    const h = lineHit(B, w, e, k, scoring, mark);
    ev.push({ t: 'line', w, k, cells: LINES[k], hand: e, hit: h, combo: scoring > 1 });
    if (!h) continue;
    if (h.mark) { mark = 0; A.st.mark = 0; }
    A.res = Math.min(RES_MAX, A.res + 2 + (A.perks.resLine || 0));
    hurt(B, 1 - w, h.dmg, ev, 'line');
    if (h.heal) mend(B, w, h.heal, ev);
    if (h.burn) { const b = D.st.burn; D.st.burn = { d: Math.max(h.burn.d, b ? b.d : 0), t: 3 }; ev.push({ t: 'status', w: 1 - w, s: 'burn' }); }
    if (h.chill) {
      if (h.chill >= 3) { D.st.frozen = 1; ev.push({ t: 'status', w: 1 - w, s: 'frozen' }); }
      else { D.st.chill = Math.max(D.st.chill, h.chill); ev.push({ t: 'status', w: 1 - w, s: 'chill' }); }
    }
    if (D.perks.thorns && B.over < 0) hurt(B, w, D.perks.thorns, ev, 'thorns');
  }
  const gone = new Set(); for (const { k } of reads) for (const i of LINES[k]) gone.add(i);
  for (const i of gone) { B.burned.push(B.board[i]); B.board[i] = null; }
  ev.push({ t: 'burn', cells: [...gone] });
  for (let s = 0; s < 2; s++) if (B.sides[s].perks.tithe && B.over < 0) mend(B, s, B.sides[s].perks.tithe, ev);
}

/** Take back the card just laid, if it struck nothing. */
export function takeBack(B) {
  const u = B.undo; if (!u || B.over >= 0) return false;
  const S = B.sides[B.turn], c = B.board[u.cell];
  B.board[u.cell] = null; S.hand.push(c); B.left++; B.laid--; S.res = Math.max(0, S.res - 1); B.undo = null;
  return true;
}

export function endTurn(B, ev = []) {
  if (B.over >= 0) return ev;
  const S = B.sides[B.turn];
  fill(B, S);
  if (B.turn === 1) for (let i = 0; i < 25; i++) { const c = B.board[i]; if (c && c.seal && --c.seal <= 0) B.board[i] = null; }   // seals wear off as the foe's turns pass
  B.turn = 1 - B.turn;
  begin(B, ev);
  return ev;
}

/** Throw the whole hand away for a new one. Only before laying anything; it ends the turn. */
export function redraw(B) {
  const ev = []; if (B.over >= 0 || B.laid > 0) return ev;
  const S = B.sides[B.turn];
  B.burned.push(...S.hand); S.hand = [];
  ev.push({ t: 'redraw', w: B.turn });
  return endTurn(B, ev);
}

export function canSkill(B) {
  const S = B.sides[0], k = SKILLS[S.skill];
  return !!k && B.over < 0 && B.turn === 0 && S.res >= k.cost;
}
export function useSkill(B, cell) {
  const ev = [], S = B.sides[0], k = SKILLS[S.skill];
  if (!canSkill(B)) return ev;
  if (k.target && !isCard(B.board[cell])) return ev;
  S.res -= k.cost; B.undo = null;
  ev.push({ t: 'skill', id: S.skill, cell });
  if (S.skill === 'heal') mend(B, 0, S.max * 0.25, ev);
  else if (S.skill === 'palm') { S.hand.push(B.board[cell]); B.board[cell] = null; }
  else if (S.skill === 'immolate') {
    B.burned.push(B.board[cell]); B.board[cell] = null; ev.push({ t: 'burn', cells: [cell] });
    hurt(B, 1, S.atk, ev, 'skill');
    const D = B.sides[1], d = Math.max(1, Math.ceil(S.atk * 0.4)); D.st.burn = { d: Math.max(d, D.st.burn ? D.st.burn.d : 0), t: 3 }; ev.push({ t: 'status', w: 1, s: 'burn' });
  } else if (S.skill === 'bloodlust') B.left += 2;
  else if (S.skill === 'exhume') S.hand.push(hollow());
  else if (S.skill === 'mark') S.st.mark = 1;
  return ev;
}
export function usePotion(B) {
  const ev = [], S = B.sides[0];
  if (B.over >= 0 || B.turn !== 0 || S.potions <= 0 || S.hp >= S.max) return ev;
  S.potions--; ev.push({ t: 'potion' }); mend(B, 0, S.max * 0.35, ev);
  return ev;
}

// ------------------------------------------------------------------------------------------------ wits
/** What laying `card` on `cell` would complete, as things stand: [{ k, e, hit }] (nothing is changed). */
export function peek(B, card, cell, w = B.turn) {
  const was = B.board[cell]; B.board[cell] = card;
  const done = LINES_OF[cell].filter(k => LINES[k].every(i => isCard(B.board[i])));
  const reads = done.map(k => ({ k, e: evalLine(LINES[k].map(i => B.board[i])) }));
  const n = reads.filter(x => x.e.mult > 0).length;
  let mark = B.sides[w].st.mark;
  for (const x of reads) { x.hit = lineHit(B, w, x.e, x.k, n, mark); if (x.hit && x.hit.mark) mark = 0; }
  B.board[cell] = was;
  return reads;
}

// how good a part-built line looks to whoever gets to finish it (in multiples of Attack, roughly)
function promise(cs) {
  const n = cs.length; if (n < 3) return 0;
  const rc = {}, sc = [0, 0, 0, 0]; let wild = 0;
  for (const c of cs) { if (c.w) { wild++; continue; } rc[c.r] = (rc[c.r] || 0) + 1; sc[c.s]++; }
  const cnt = Object.values(rc).sort((a, b) => b - a), top = (cnt[0] || 0) + wild, two = cnt[1] || 0;
  let v = 0.6;
  if (top >= 4) v = 9; else if (top === 3) v = two === 2 ? 6 : 3.6; else if (top === 2) v = two === 2 ? 3 : 1.6;
  if (Math.max(...sc) + wild === n) v = Math.max(v, n === 4 ? 2.6 : 1.5);
  const rs = Object.keys(rc).map(Number);
  if (rs.length + wild === n && Math.max(...rs) - Math.min(...rs) <= 4) v = Math.max(v, n === 4 ? 1.8 : 1);
  return v * (n === 4 ? 1 : 0.55);
}
function threat(B) {
  let m = 0, sum = 0;
  for (const l of LINES) {
    if (l.some(i => B.board[i] && B.board[i].seal)) continue;
    const cs = l.map(i => B.board[i]).filter(Boolean);
    const p = promise(cs); sum += p; if (p > m) m = p;
  }
  return m + sum * 0.15;
}

/** The best cards to lay now for the side to move: [{ cardId, cell }] (possibly empty). `cunning` 0..1. */
export function think(B, cunning = B.sides[B.turn].cunning) {
  const w = B.turn, S = B.sides[w], D = B.sides[1 - w], R = B.R;
  const free = []; for (let i = 0; i < 25; i++) if (B.board[i] == null) free.push(i);
  if (!free.length || !S.hand.length || B.left <= 0) return [];
  if (R() > 0.35 + cunning * 0.65) return [{ cardId: R.pick(S.hand).id, cell: R.pick(free) }];
  const worth = (h) => h ? (h.dmg >= D.hp ? 1e4 : 0) + h.dmg + (h.heal || 0) * 0.6 + (h.burn ? h.burn.d * 2 : 0) + (h.chill ? S.atk * h.chill : 0) : 0;
  const lay = (c, cell) => {                                  // lay for real on the board array; returns [value, undo]
    const reads = peek(B, c, cell, w);
    let v = 0; for (const x of reads) v += worth(x.hit);
    B.board[cell] = c;
    const gone = [];
    if (reads.length) { const g = new Set(); for (const x of reads) for (const i of LINES[x.k]) g.add(i); for (const i of g) { gone.push([i, B.board[i]]); B.board[i] = null; } }
    return [v, () => { for (const [i, x] of gone) B.board[i] = x; B.board[cell] = null; }];
  };
  const tw = cunning * S.atk * 0.8 * (D.atk / Math.max(1, S.atk));
  let best = null, bv = -1e9;
  const seen = new Set();
  for (const a of S.hand) {
    const ka = a.w ? 'w' : a.r * 4 + a.s; if (seen.has(ka)) continue; seen.add(ka);
    for (const ca of free) {
      const [va, undoA] = lay(a, ca);
      let v = va - tw * threat(B) + R() * 0.2;
      if (v > bv) { bv = v; best = [{ cardId: a.id, cell: ca }]; }
      if (B.left >= 2) for (const b of S.hand) {
        if (b === a) continue;
        for (let cb = 0; cb < 25; cb++) {
          if (B.board[cb] != null) continue;
          const [vb, undoB] = lay(b, cb);
          v = va + vb - tw * threat(B) + R() * 0.2;
          undoB();
          if (v > bv) { bv = v; best = [{ cardId: a.id, cell: ca }, { cardId: b.id, cell: cb }]; }
        }
      }
      undoA();
    }
  }
  return best || [];
}

/** Play one whole turn for the side to move with `think` (the foe; and the hero in the headless checks). */
export function autoTurn(B, opts = {}) {
  const ev = [], w = B.turn, S = B.sides[w];
  if (S.isHero && opts.skills !== false) {
    const k = SKILLS[S.skill];
    if (S.potions > 0 && S.hp < S.max * 0.4) ev.push(...usePotion(B));
    if (k && !k.target && canSkill(B) && (S.skill !== 'heal' || S.hp < S.max * 0.6) && (S.skill !== 'mark' || !S.st.mark)) ev.push(...useSkill(B));
  }
  let guard = 8;
  while (B.over < 0 && B.turn === w && B.left > 0 && guard-- > 0) {
    const mv = think(B); if (!mv.length) break;
    for (const m of mv) { if (B.over >= 0 || B.left <= 0) break; if (!S.hand.some(c => c.id === m.cardId) || B.board[m.cell] != null) break; ev.push(...place(B, m.cardId, m.cell)); }
  }
  if (B.over < 0 && B.turn === w) endTurn(B, ev);
  return ev;
}
export { HANDS };
