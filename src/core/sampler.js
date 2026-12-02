// The harpsichord (Velscour's instrument: assets/audio/inst/harpsichord, one small mono file a note, MIDI 36-96, in four
// touches). The Bard plays it, and so does the game itself: quests, levels and rare finds are answered in D on it.
//   sampler.init(ac)                    once the audio context exists
//   sampler.want(touch, lo, hi)         start fetching a range of notes
//   sampler.play(midi, when, o, dest)   o { touch = 'normal', vol = 1 }; returns the seconds it sounds, or 0 when the
//                                       note is not in yet (the caller plays its stand-in and the note is fetched)
import { asset } from './paths.js';

export const TOUCHES = ['held', 'normal', 'marcato', 'staccato'];   // rings 3 s / 0.75 s / an accent / a pluck
const LO = 36, HI = 96;
const GRID = { held: 3 };            // the long notes are kept every third semitone and tuned to the ones between
const bufs = {}, loading = {};
let ac = null;

const baseOf = (touch, midi) => { const g = GRID[touch] || 1; return Math.min(HI, LO + Math.round((midi - LO) / g) * g); };
function load(touch, base) {
  const key = touch + '/' + base;
  if (key in bufs || loading[key] || !ac) return;
  loading[key] = fetch(asset(`audio/inst/harpsichord/${key}.mp3`))
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((data) => new Promise((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); }))
    .then((b) => { bufs[key] = b; }).catch(() => { bufs[key] = null; }).then(() => { delete loading[key]; });
}
const fold = (midi) => { while (midi < LO) midi += 12; while (midi > HI) midi -= 12; return midi; };

export const sampler = {
  init(ctx) { ac = ctx; },
  want(touch, lo, hi) { if (!TOUCHES.includes(touch)) return; for (let m = lo; m <= hi; m++) load(touch, baseOf(touch, fold(m))); },
  play(midi, when, o, dest) {
    if (!ac) return 0;
    const touch = o && TOUCHES.includes(o.touch) ? o.touch : 'normal';
    midi = fold(midi);
    const base = baseOf(touch, midi), b = bufs[touch + '/' + base];
    if (b === undefined) load(touch, base);
    if (!b) return 0;
    const src = ac.createBufferSource(), g = ac.createGain(), rate = Math.pow(2, (midi - base) / 12);
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = (o && o.vol) ?? 1;
    src.connect(g); g.connect(dest); src.start(when);
    return b.duration / rate;
  },
  ready(touch, midi) { return !!bufs[touch + '/' + baseOf(touch, fold(midi))]; },
};
