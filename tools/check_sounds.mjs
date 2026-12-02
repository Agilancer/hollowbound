// Renders every made sound (src/core/foley.js) and measures it: length, peak, loudness, where its energy sits.
//   node tools/check_sounds.mjs [OUT]     with OUT: a WAV of every take and of the three rooms
// Fails on silence, clipping, a NaN, a click at the end, or a take that is slow to make.
import { render, FOLEY, impulse, SR } from '../src/core/foley.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2]; if (OUT) mkdirSync(OUT, { recursive: true });
function wav(path, chans) {
  const n = chans[0].length, c = chans.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chans[k][i])) * 32767), 44 + (i * c + k) * 2);
  writeFileSync(path, b);
}
// spectral centroid by zero crossings of the signal and of its difference would be crude: do a plain DFT on a few bands instead
function bands(x) {
  const fs = [80, 200, 500, 1200, 3000, 7000], e = fs.map(() => 0);
  fs.forEach((f, k) => { let z1 = 0, z2 = 0; const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / 1.4, a0 = 1 + al; for (let i = 0; i < x.length; i++) { const o = (al / a0) * x[i] + z1; z1 = -(-2 * c / a0) * o + z2; z2 = -(al / a0) * x[i] - ((1 - al) / a0) * o; e[k] += o * o; } });
  const t = e.reduce((a, b) => a + b, 0) || 1; return e.map(v => Math.round(v / t * 9));
}
let bad = 0, total = 0, ms = 0, mem = 0;
console.log('name               takes   sec   peak    rms   bands 80..7k   ms');
for (const name of Object.keys(FOLEY)) {
  for (let v = 0; v < FOLEY[name].n; v++) {
    const t0 = performance.now(), x = render(name, v), dt = performance.now() - t0; ms += dt; total++;
    if (!x) { console.log(name, 'NOT RENDERED'); bad++; continue; }
    mem += x.length * 4;
    let peak = 0, sq = 0, nan = false; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a !== a) nan = true; if (a > peak) peak = a; sq += a * a; }
    const rms = Math.sqrt(sq / x.length), end = Math.abs(x[x.length - 1]);
    const why = nan ? 'NaN' : peak > 0.99 ? 'CLIPS' : peak < 0.02 ? 'SILENT' : end > 0.004 ? 'CLICK AT END' : dt > 120 ? 'SLOW' : '';
    if (why) bad++;
    if (v === 0 || why) console.log(name.padEnd(18), String(FOLEY[name].n).padStart(3), (x.length / SR).toFixed(2).padStart(7), peak.toFixed(2).padStart(6), rms.toFixed(3).padStart(6), '  ', bands(x).join(''), '      ', dt.toFixed(0).padStart(4), why);
    if (OUT) wav(`${OUT}/${name}_${v}.wav`, [x]);
  }
}
for (const k of ['open', 'hall', 'cave']) { const t0 = performance.now(), ir = impulse(k); ms += performance.now() - t0; if (OUT) wav(`${OUT}/room_${k}.wav`, ir.map(c => c.map(v => v * 20))); }
console.log(`${total} takes, ${(ms).toFixed(0)} ms to make them all, ${(mem / 1048576).toFixed(1)} MB held${bad ? `, ${bad} BAD` : ''}`);
process.exit(bad ? 1 : 0);
