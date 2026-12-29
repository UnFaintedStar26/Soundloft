/* Checks every instrument: pitch, loudness, peaks, fades, repeatability and speed. node test/instruments.js [--table] */
const SL = require('../tools/load.js'), D = SL.dsp, sr = 44100, show = process.argv.includes('--table');
let bad = 0; const say = (ok, t) => { if (!ok) bad++; if (!ok || show) console.log((ok ? 'PASS ' : 'FAIL ') + t); };
const NEED = 'soft-keys piano organ harpsichord clav music-box bells marimba kalimba pluck guitar harp koto bass-round bass-synth bass-acid bass-chip bass-upright lead-saw lead-soft lead-chip lead-triangle whistle flute pad-warm pad-glass pad-choir pad-dark pad-sweep strings brass drone-deep drone-metal drone-air kit-deep kit-house kit-lofi kit-chip kit-rock kit-brush kit-hand kit-epic kit-glitch'.split(' ');
const ROWS = 'kick snare clap hat open tom1 tom2 crash ride shaker perc'.split(' ');
const mono = c => { const b = new Float32Array(c[0].length); c.forEach(x => { for (let i = 0; i < b.length; i++) b[i] += x[i] / c.length; }); return b; };
/* Cents away from the wanted pitch. Follows the phase of the first overtones, which stays exact on beating or stretched strings. */
function cents(chs, hz, from) {
  const b = mono(chs); let best = null, k, top = 0; const res = [];
  for (k = 1; k <= 4; k++) {
    const f = hz * k, hop = Math.round(sr * .04), win = Math.round(Math.min(sr * .3, Math.max(sr * .06, sr / hz * 14))), ph = []; let mag = 0;
    for (let s = Math.round(from * sr); s + win < b.length && ph.length < 90; s += hop) { let re = 0, im = 0; for (let i = 0; i < win; i++) { const w = .5 - .5 * Math.cos(2 * Math.PI * i / win), a = 2 * Math.PI * f * (s + i) / sr; re += b[s + i] * w * Math.cos(a); im -= b[s + i] * w * Math.sin(a); } ph.push(Math.atan2(im, re)); mag += Math.hypot(re, im); }
    if (ph.length < 3) continue; let tot = 0; for (let i = 1; i < ph.length; i++) { let d = ph[i] - ph[i - 1]; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); tot += d; }
    mag /= ph.length; if (mag > top) top = mag; res.push([mag, 1200 * Math.log2(1 + tot / (ph.length - 1) / (2 * Math.PI) * sr / hop / f)]);
  }
  for (const r of res) if (r[0] > top * .4) { best = r[1]; break; } return best;
}
const flat = m => { const o = {}; for (const k of ['click', 'wobble', 'worn', 'bend', 'slide', 'scoop', 'drop', 'unease', 'spin', 'move', 'punch', 'beat', 'thick', 'wide', 'size', 'crunch', 'grit', 'chaos']) if (m.settings[k] && !m.settings[k].options) o[k] = 0; return o; };
const extreme = (m, w) => { const o = {}; for (const k in m.settings) { const d = m.settings[k]; o[k] = d.options ? d.options[w ? d.options.length - 1 : 0][0] : typeof d.value === 'boolean' ? !!w : w ? d.max : d.min; } return o; };
/* cumulative busy time, not wall time, so other programs do not disturb it */
const cpu = f => { let best = 1e9, r; for (let i = 0; i < 2; i++) { const t = process.cpuUsage(); r = f(); best = Math.min(best, (process.cpuUsage(t).user) / 1000); } return [r, best]; };
/* many players a little apart: the group is measured over 4 seconds and may drift a little further */
const GROUP = /^(pad|strings|brass|drone|lead-soft|lead-saw|pluck)/;
let slowest = ['', 0], lines = [];
for (const id of NEED) {
  const m = SL.INSTRUMENTS[id]; if (!m) { say(false, id + ' is missing'); continue; }
  const count = Object.keys(m.settings).length; say(count >= 2 && count <= 6, id + ' has ' + count + ' settings');
  for (const k in m.settings) say(m.settings[k].label.split(' ').length < 3 && !/[\u2013\u2014]/.test(m.settings[k].label + m.settings[k].tip), id + ' label ' + k);
  const notes = m.rows ? ROWS : [24, 36, 48, 60, 72, 84, 96], loud = [], tune = [], len = [], ms = [];
  if (m.rows) say(ROWS.every(r => m.rows.some(q => q.id === r)), id + ' has every row');
  for (const p of notes) {
    const blunt = /chip|glitch/.test(id); const [c, t] = cpu(() => SL.renderNote(id, {}, { p, v: 1 }, { sr, seconds: m.rows ? .2 : 1 })), l = D.loudness(c, sr), pk = D.peak(c), n = c[0].length;
    loud.push(l); len.push(n / sr); ms.push(t); if (t > slowest[1]) slowest = [id + ' ' + p, t];
    say(pk <= .8001 && pk > .02, id + ' ' + p + ' peak ' + pk.toFixed(3));
    let end = 0; for (const b of c) for (let i = Math.max(0, n - Math.round(sr * .02)); i < n - Math.round(sr * .012); i++) end = Math.max(end, Math.abs(b[i])); say(blunt || end < pk * .06, id + ' ' + p + ' fades to nothing, level left ' + (end / pk).toFixed(3));
    say(n / sr < (m.rows ? 6 : 5.3), id + ' ' + p + ' length ' + (n / sr).toFixed(2));
    if (!m.rows) { let flatC = SL.renderNote(id, flat(m), { p, v: .8 }, { sr, seconds: GROUP.test(id) ? 4 : 1 }), c2 = cents(flatC, D.hz(p), .12); tune.push(c2); say(c2 === null ? p > 84 : Math.abs(c2) <= (GROUP.test(id) ? 9 : 5), id + ' ' + SL.noteName(p) + ' tuning ' + (c2 === null ? 'too short to measure' : c2.toFixed(1) + ' cents')); if (p >= 36 && p <= 84 && id !== 'soft-keys') say(l > .1 && l < .2, id + ' ' + SL.noteName(p) + ' loudness ' + l.toFixed(3)); }
  }
  /* soft notes must be duller, not only quieter */
  const zc = v => { const b = mono(SL.renderNote(id, {}, { p: m.rows ? 'snare' : 48, v }, { sr, seconds: .4 })); let a = 0, d = 0; for (let i = 1; i < Math.min(b.length, sr * .3); i++) { a += b[i] * b[i]; d += (b[i] - b[i - 1]) ** 2; } return Math.sqrt(d / a); }, r = zc(.25) / zc(1); if (id !== 'soft-keys') say(r < .985, id + ' soft notes are duller, ratio ' + r.toFixed(2));
  /* every knob position stays safe */
  const rnd = SL.rng(4), tries = [extreme(m, 0), extreme(m, 1)]; for (let i = 0; i < 30; i++) tries.push(SL.shuffleSettings(m.settings, {}, 1, rnd));
  let worst = [9, 0, 0, '']; tries.forEach((s, i) => { const p = m.rows ? ROWS[i % 11] : [24, 36, 48, 60, 72, 84, 96, 108][i % 8], c = SL.renderNote(id, s, { p, v: i % 3 ? 1 : .3 }, { sr, seconds: [.05, .3, .8][i % 3] }), k = D.peak(c); if (!(k > .0008 && k <= .8001)) worst = [0, k, i, JSON.stringify(s) + p]; }); say(worst[0] === 9, id + ' all settings safe ' + worst.slice(1).join(' '));
  const a = SL.renderNote(id, {}, { p: notes[1], v: .8 }, { sr, seconds: .3 }), b = SL.renderNote(id, {}, { p: notes[1], v: .8 }, { sr, seconds: .3 }); say(a[0].every((v, i) => v === b[0][i]), id + ' same every time');
  /* a held note and a short one: no jump at the moment the key is let go */
  if (!m.rows) { const q = mono(SL.renderNote(id, flat(m), { p: 60, v: 1 }, { sr, seconds: .5 })), jump = (s, e) => { let j = 0; for (let i = Math.round(s * sr); i < Math.min(q.length - 2, Math.round(e * sr)); i++) j = Math.max(j, Math.abs(q[i + 1] - 2 * q[i] + q[i - 1])); return j; }; const j = jump(.495, .52) / Math.max(1e-4, jump(.3, .49)); say(j < 3, id + ' no click on let go, ' + j.toFixed(2)); }
  const f = (a, d) => a.map(v => (v === null ? '-' : v.toFixed(d)).padStart(6)).join('');
  lines.push(id.padEnd(14) + ' loud ' + f(loud, 3) + '\n' + (m.rows ? '' : ''.padEnd(14) + ' cents' + f(tune, 1) + '\n') + ''.padEnd(14) + ' secs ' + f(len, 2) + '\n' + ''.padEnd(14) + ' ms   ' + f(ms, 0));
}
if (show || process.argv.includes('--numbers')) console.log('Columns: C1 C2 C3 C4 C5 C6 C7, or ' + ROWS.join(' ') + '\n' + lines.join('\n'));
say(slowest[1] < 120, 'slowest note ' + slowest[0] + ' ' + slowest[1].toFixed(0) + ' ms');
console.log(bad ? bad + ' checks failed' : 'PASS instruments: ' + NEED.length + ' checked, slowest note ' + slowest[0] + ' ' + slowest[1].toFixed(0) + ' ms');
process.exit(bad ? 1 : 0);
