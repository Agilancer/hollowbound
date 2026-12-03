// Grave Hand (poker/): the hand reader's answers, then whole runs on auto-play for every class.
//   node tools/check_poker.mjs [runs=40] [-v]
// Prints, per class: how far runs get, the share won, turns a fight, life lost a fight by kind of stop.
import fs from 'node:fs';
import { evalLine, rng, card, hollow } from '../poker/src/cards.js';
import { newBattle, autoTurn } from '../poker/src/battle.js';
import { setBestiary, CLASSES, CHAPTERS, ROWS, ITEM } from '../poker/src/data.js';
import * as RUN from '../poker/src/run.js';

const N = +process.argv[2] || 40, V = process.argv.includes('-v');
setBestiary(JSON.parse(fs.readFileSync(new URL('../assets/bestiary.json', import.meta.url))));

let bad = 0;
const T = (txt, want) => {
  const cs = txt.split(' ').map(t => t === '*' ? hollow() : card({ J: 11, Q: 12, K: 13, A: 14 }[t.slice(0, -1)] || +t.slice(0, -1), 'betg'.indexOf(t.slice(-1))));
  const got = evalLine(cs).id; if (got !== want) { bad++; console.log('FAIL', txt, 'read as', got, 'not', want); }
};
T('2b 5e 9t Jg Kb', 'none'); T('2b 2e 9t Jg Kb', 'pair'); T('2b 2e 9t 9g Kb', 'twopair'); T('2b 2e 2t 9g Kb', 'three');
T('Ab 2e 3t 4g 5b', 'straight'); T('10b Je Qt Kg Ab', 'straight'); T('Jb Qe Kt Ag 2b', 'none'); T('2b 5b 9b Jb Kb', 'flush');
T('2b 2e 2t 9g 9b', 'full'); T('2b 2e 2t 2g 9b', 'four'); T('5t 6t 7t 8t 9t', 'sflush'); T('10g Jg Qg Kg Ag', 'royal');
T('2b 5e 9t Jg *', 'pair'); T('2b 2e 9t Jg *', 'three'); T('2b 2e 2t 2g *', 'five'); T('5t 6t 7t 8t *', 'sflush'); T('10g Jg Qg * Ag', 'royal');
T('2b 2e 9t 9g *', 'full'); T('3b 4e 5t * *', 'straight'); T('3b 3e * * 9t', 'four'); T('2b 7b 9b * Kb', 'flush');
console.log(bad ? `hand reader: ${bad} wrong` : 'hand reader: ok');

function playRun(cls, seed) {
  const run = RUN.newRun(cls, '', seed), r = rng(seed ^ 0x5bd1e995), log = [];
  for (let guard = 0; guard < 200 && !run.done && !run.dead; guard++) {
    const opts = RUN.nextNodes(run), t = RUN.totals(run);
    let node = opts.find(n => n.type === 'boss') || opts.find(n => n.type === 'camp' && run.hp < t.max * 0.65) || opts.find(n => n.type === 'shop') || opts.find(n => n.type === 'shrine')
      || opts.find(n => n.type === 'elite' && run.hp > t.max * 0.7) || opts.find(n => n.type === 'fight') || opts[0];
    if (node.foe) {
      const { B } = newBattle(RUN.heroSide(run), node.foe, r), hp0 = run.hp;
      let turns = 0; while (B.over < 0 && turns++ < 400) autoTurn(B);
      log.push({ kind: node.foe.kind, ch: run.chapter, turns: B.sides[0].turns, lost: hp0 - B.sides[0].hp, max: t.max, win: B.over === 0 });
      if (B.over !== 0) { run.dead = true; break; }
      const sp = RUN.winFight(run, node, B.sides[0].hp, B.sides[0].potions);
      if (sp.picks && sp.picks.length) RUN.take(run, sp.picks[0], 0);
    } else if (node.type === 'camp') { if (run.hp < t.max * 0.75) RUN.rest(run); else RUN.hone(run); }
    else if (node.type === 'shrine') { const o = RUN.offers(run, r, 3, 0, ['charm']); if (o[0]) RUN.take(run, o[0], 0); }
    else if (node.type === 'shop') {
      const s = RUN.shopStock(run);
      for (const id of s.items.sort((a, b) => (ITEM[a].slot === 'charm') - (ITEM[b].slot === 'charm'))) if (run.gold >= RUN.price(ITEM[id]) && (ITEM[id].slot !== 'charm' || run.charms.length < 3)) { run.gold -= RUN.price(ITEM[id]); RUN.take(run, id); }
      if (run.hp < RUN.totals(run).max * 0.6 && run.gold >= s.mend) { run.gold -= s.mend; run.hp = Math.min(RUN.totals(run).max, run.hp + Math.round(RUN.totals(run).max * 0.5)); }
      while (run.gold >= s.potion && run.potions < 3) { run.gold -= s.potion; run.potions++; }
    }
    RUN.advance(run);
  }
  return { run, log };
}

for (const cls of Object.keys(CLASSES)) {
  const reach = Array(CHAPTERS.length + 1).fill(0), by = {}; let won = 0, lvl = 0;
  for (let i = 0; i < N; i++) {
    const { run, log } = playRun(cls, 1000 + i * 77);
    if (run.done) won++; reach[run.done ? CHAPTERS.length : run.chapter]++; lvl += run.lvl;
    for (const f of log) { const k = f.ch + ' ' + f.kind; const b = by[k] ||= { n: 0, turns: 0, lost: 0, died: 0 }; b.n++; b.turns += f.turns; b.lost += f.lost / f.max; if (!f.win) b.died++; }
  }
  console.log(`${cls.padEnd(12)} won ${(won / N * 100).toFixed(0).padStart(3)}%  ended in chapter [${reach.join(' ')}]  level ${(lvl / N).toFixed(1)}`);
  if (V) for (const k of Object.keys(by).sort()) { const b = by[k]; console.log(`   ch${k.padEnd(8)} n ${String(b.n).padStart(4)}  turns ${(b.turns / b.n).toFixed(1).padStart(5)}  life lost ${(b.lost / b.n * 100).toFixed(0).padStart(3)}%  deaths ${b.died}`); }
}
process.exit(bad ? 1 : 0);
