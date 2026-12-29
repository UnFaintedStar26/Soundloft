/* Checks the composer and every style. node test/styles.js (quick: a few songs are made into sound), node test/styles.js all (every style is made into sound). */
const SL = require('../tools/load.js'), fs = require('fs'), path = require('path'), D = SL.dsp;
let bad = 0, info = {};
const ok = (name, list) => { list = list.filter(Boolean); if (list.length) bad++; console.log((list.length ? 'FAIL ' : 'PASS ') + name + (list.length ? ' (' + list.length + ')\n     ' + list.slice(0, 12).join('\n     ') : '')); };
const ids = Object.keys(SL.STYLES), S = SL.STYLES, isDrum = t => !!SL.INSTRUMENTS[t.instrument].rows, pitched = g => g.tracks.filter(t => !isDrum(t)), end = g => g.bars * g.beats;
const mod = (a, n) => ((a % n) + n) % n, inScale = (g, p) => SL.SCALES[g.scale].steps.includes(mod(p - g.key, 12));
const GROUPS = ['Calm', 'Electronic', 'Retro games', 'Beats', 'Action', 'Dark', 'Bright and fun', 'Around the world', 'Classic'];
const ROWS = ['kick', 'snare', 'clap', 'hat', 'open', 'tom1', 'tom2', 'crash', 'ride', 'shaker', 'perc'];
const bare = g => JSON.stringify(g.tracks.map(t => [t.id, t.instrument, t.volume, t.tone, t.space, t.notes]));
const all0 = {}, all1 = {}; for (const k in SL.SONG_SLIDERS) { all0[k] = 0; all1[k] = 1; }

function clash(g) { /* share of the song where two parts rub a semitone against each other for longer than a passing note */
  const T = pitched(g); let sum = 0, i, j;
  for (i = 0; i < T.length; i++) for (j = i + 1; j < T.length; j++) for (const a of T[i].notes) for (const b of T[j].notes) { if (b.t >= a.t + a.d) break; const o = Math.min(a.t + a.d, b.t + b.d) - Math.max(a.t, b.t); if (o > .4 && Math.abs(a.p - b.p) % 12 === 1) sum += o; }
  return sum / end(g);
}
function together(g) { const e = []; g.tracks.forEach(t => t.notes.forEach(n => { e.push([n.t, 1], [n.t + n.d, -1]); })); e.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let c = 0, m = 0; e.forEach(x => { c += x[1]; m = Math.max(m, c); }); return m; }
function check(g, name) {
  const out = [], total = end(g);
  if (!g.tracks.length) out.push(name + ': no tracks');
  g.tracks.forEach(t => {
    if (!t.notes.length) out.push(`${name} ${t.id}: empty`);
    t.notes.forEach(n => {
      if (!(n.t >= 0 && n.t < total && n.t + n.d <= total + .011)) out.push(`${name} ${t.id}: note outside the song at ${n.t} for ${n.d}`);
      if (isDrum(t) ? !ROWS.includes(n.p) : !(Number.isInteger(n.p) && n.p >= 24 && n.p <= 103)) out.push(`${name} ${t.id}: odd pitch ${n.p}`);
      if (!(n.v > 0 && n.v <= 1)) out.push(`${name} ${t.id}: odd strength ${n.v}`);
    });
    if ((t.role === 'lead' || t.role === 'bass') && t.notes.length) { const s = t.notes.filter(n => inScale(g, n.p)).length / t.notes.length; if (s < .9) out.push(`${name} ${t.id}: only ${(s * 100).toFixed(0)}% in scale ${g.scale}, ${g.chords}`); }
    if (t.role === 'lead') for (let i = 1; i < t.notes.length; i++) if (Math.abs(t.notes[i].p - t.notes[i - 1].p) > 12) out.push(`${name} ${t.id}: jump of ${t.notes[i].p - t.notes[i - 1].p}`);
  });
  const c = clash(g), u = SL.songNotes(g.tracks, g.bpm), m = together(g); info.clash = Math.max(info.clash || 0, c); info.unique = Math.max(info.unique || 0, u); info.together = Math.max(info.together || 0, m);
  if (c > (S[g.style] && S[g.style].uneasy ? 2.5 : .05)) out.push(`${name}: parts rub ${(c * 100).toFixed(0)}% of the time (${g.scale} ${g.chords})`); if (u >= 80) out.push(`${name}: ${u} different notes to make`); if (m > 24) out.push(`${name}: ${m} notes at once`);
  return out;
}

/* ---- the list of styles ---- */
ok('styles: ' + ids.length + ', all groups, clear labels', [ids.length < 36 && 'too few', ...GROUPS.map(gr => ids.filter(i => S[i].group === gr).length < 3 && gr + ' has too few'), ...ids.map(i => (!GROUPS.includes(S[i].group) && i + ' group') || (!S[i].tip && i + ' tip') || (S[i].bars < 4 || S[i].bars > 16) && i + ' bars'), ids.length !== new Set(ids.map(i => S[i].name)).size && 'names repeat']);
ok('plain text rules', ['compose', 'styles-1', 'styles-2'].map(f => /[\u2013\u2014]|Math\.random|Date\./.test(fs.readFileSync(path.join(__dirname, '../js/music/' + f + '.js'), 'utf8')) && f));
ok('a style starts in its own scale', ids.map(i => { const g = SL.compose(i, {}); return g.scale !== S[i].scale && `${i}: ${g.scale} instead of ${S[i].scale}`; }));

/* ---- songs ---- */
let r = [], perBar = {};
ids.forEach(i => { let n = 0; for (let s = 1; s <= 8; s++) { const g = SL.compose(i, { seed: s }); r.push(...check(g, i + ' seed ' + s)); n += g.tracks.reduce((a, t) => a + t.notes.length, 0) / g.bars / 8; } perBar[i] = Math.round(n); });
ok('8 seeds each: valid, in scale, no long clashes, light', r); r = [];
ids.forEach(i => { [all0, all1].forEach((sl, k) => { for (let s = 1; s <= 3; s++) r.push(...check(SL.compose(i, { seed: s, sliders: sl }), `${i} all ${k} seed ${s}`)); }); const rnd = SL.rng(ids.indexOf(i)); for (let s = 1; s <= 5; s++) { const sl = {}; for (const k in SL.SONG_SLIDERS) sl[k] = rnd() < .5 ? Math.round(rnd()) : rnd(); r.push(...check(SL.compose(i, { seed: s + 40, sliders: sl }), `${i} mixed ${s} ${JSON.stringify(sl)}`)); } });
ok('extreme and random sliders', r); r = [];
ids.forEach((i, k) => { const sc = Object.keys(SL.SCALES); [1, 3, 4, 7, 12, 16].forEach((b, j) => r.push(...check(SL.compose(i, { seed: 5, bars: b, scale: sc[(k + j) % sc.length], key: (k * 5 + j) % 12, bpm: 60 + j * 30 }), `${i} ${b} bars`))); });
ok('any length, key, scale and speed', r);

/* ---- seeds and sliders ---- */
ok('same seed, same song', ids.map(i => bare(SL.compose(i, { seed: 9 })) !== bare(SL.compose(i, { seed: 9 })) && i));
const near = (a, b) => { let s = 0; const k = t => new Set(t.notes.map(n => Math.round(n.t * 4) + '|' + n.p)); a.tracks.forEach(t => { const u = b.tracks.find(x => x.id === t.id); if (!u) return; const A = k(t), B = k(u); let c = 0; A.forEach(x => { if (B.has(x)) c++; }); s += c / Math.max(A.size, B.size); }); return s / a.tracks.length; };
ok('new seed, new song', ids.map(i => { let m = 0; for (let s = 1; s < 6; s++) { const n = near(SL.compose(i, { seed: s, key: 0 }), SL.compose(i, { seed: s + 1, key: 0 })); m += n / 5; } return m > .62 && `${i}: ${(m * 100).toFixed(0)}% the same`; }));
const mean = (g, f) => { let a = 0, n = 0; g.tracks.forEach(t => t.notes.forEach(x => { a += f(x, t); n++; })); return a / n; }, count = g => g.tracks.reduce((a, t) => a + t.notes.length, 0);
const pair = (i, k, s) => [0, 1].map(v => SL.compose(i, { seed: s, sliders: { [k]: v } }));
const avg = (i, k, f) => { let a = 0, b = 0; for (let s = 1; s <= 4; s++) { const p = pair(i, k, s); a += f(p[0]); b += f(p[1]); } return [a / 4, b / 4]; };
ok('energy adds parts and strength', ids.map(i => { const n = avg(i, 'energy', g => g.tracks.length), v = avg(i, 'energy', g => mean(g, x => x.v)); return (n[1] <= n[0] || v[1] < v[0] * 1.15) && `${i}: parts ${n}, strength ${v.map(x => x.toFixed(2))}`; }));
ok('busy adds notes', ids.map(i => { const n = avg(i, 'busy', count); return n[1] < n[0] * 1.25 && `${i}: ${n}`; }));
ok('bright opens the tone', ids.map(i => { const n = avg(i, 'bright', g => g.tracks.reduce((a, t) => a + t.tone, 0) / g.tracks.length); return n[1] < n[0] + .3 && `${i}: ${n}`; }));
ok('mood changes scale and chords', ids.map(i => { const p = pair(i, 'mood', 1); return (p[0].scale === p[1].scale || p[0].chords === p[1].chords) && i; }));
ok('space changes the echo', ids.map(i => { const n = avg(i, 'space', g => g.tracks.reduce((a, t) => a + t.space, 0) / g.tracks.length); return (n[0] > .03 || n[1] < .3) && `${i}: ${n}`; }));
const differ = g => { /* how much a bar differs from the one a phrase later. Where the song is one long phrase: rhythm only, half way on */
const B = {}, ph = S[g.style].phrase || 4, whole = ph >= g.bars, gap = whole ? Math.min(4, g.bars >> 1) : ph; g.tracks.forEach(t => t.notes.forEach(n => { const b = Math.floor(n.t / g.beats + 1e-6); (B[b] = B[b] || new Set()).add(t.id + (whole && !isDrum(t) ? '' : n.p) + '|' + Math.round((n.t - b * g.beats) * 12)); })); let s = 0, c = 0; for (let b = 0; b + gap < g.bars; b++) { const x = B[b] || new Set(), y = B[b + gap] || new Set(); let h = 0; x.forEach(q => { if (y.has(q)) h++; }); s += 1 - h / Math.max(x.size, y.size, 1); c++; } return s / c; };
ok('variety makes bars differ', ids.map(i => { const n = avg(i, 'variety', differ); return n[1] < n[0] + .05 && `${i}: ${n.map(x => x.toFixed(2))}`; }));

/* ---- musical sense ---- */
ok('complete at tension 0, fuller at 1', ids.map(i => { const g = SL.compose(i, { seed: 2 }), low = g.tracks.filter(t => t.enter === 0), hi = g.tracks.filter(t => t.enter >= .3); return (low.length < 2 || !hi.length || low.reduce((a, t) => a + t.notes.length, 0) < g.bars * 1.5 || !low.some(t => !isDrum(t))) && `${i}: ${g.tracks.map(t => t.id + t.enter)}`; }));
ok('melodies end in the last bar on the home note or a note of the last chord', ids.map(i => { let good = 0, n = 0; for (let s = 1; s <= 6; s++) { const g = SL.compose(i, { seed: s }), t = g.tracks.find(t => t.role === 'lead'); if (!t) continue; n++; const l = t.notes[t.notes.length - 1]; const near = pitched(g).filter(x => x !== t).flatMap(x => x.notes.filter(m => m.t < l.t + l.d && m.t + m.d > l.t - 1).map(m => mod(m.p, 12))); if (l.d >= .2 && l.t >= end(g) - g.beats * 1.01 && l.t + l.d <= end(g) + .01 && (mod(l.p, 12) === g.key || near.includes(mod(l.p, 12)))) good++; } return n && good < n * .8 && `${i}: ${good} of ${n}`; }));
ok('mostly small steps in melodies', ids.map(i => { let a = 0, n = 0; for (let s = 1; s <= 6; s++) SL.compose(i, { seed: s }).tracks.filter(t => t.role === 'lead').forEach(t => t.notes.forEach((x, k) => { if (k) { a += Math.abs(x.p - t.notes[k - 1].p) <= 5; n++; } })); return n && a / n < .75 && `${i}: ${(a / n * 100).toFixed(0)}%`; }));
ok('the bass stays under everything else', ids.map(i => { const g = SL.compose(i, { seed: 4 }), b = g.tracks.find(t => t.role === 'bass'); if (!b) return; const m = t => t.notes.reduce((a, n) => a + n.p, 0) / t.notes.length; return g.tracks.some(t => t !== b && !isDrum(t) && t.role !== 'drone' && m(t) < m(b) + 7) && `${i}`; }));
ok('no two styles share groove and chords', (() => { const seen = {}, out = []; ids.forEach(i => { for (let s = 1; s <= 6; s++) { const g = SL.compose(i, { seed: s }), d = g.tracks.filter(isDrum).flatMap(t => t.notes.filter(n => n.t < g.beats).map(n => n.p + Math.round(n.t * 12))).sort().join(), m = pitched(g).flatMap(t => t.notes.filter(n => n.t < g.beats).map(n => Math.round(n.t * 12))).join(), k = (d || m) + '#' + g.chords; if (seen[k] && seen[k] !== i) out.push(i + ' = ' + seen[k]); seen[k] = i; } }); return out; })());

/* ---- changing one part, keeping hand made parts ---- */
r = []; ids.forEach(i => { const g = SL.compose(i, { seed: 3 }); g.tracks.forEach(t => { const n = SL.recomposeTrack(g, t.id, 77), k = x => JSON.stringify(x.map(y => [y.t, y.p])); if (k(n) === k(t.notes)) { r.push(`${i} ${t.id}: same notes again`); return; } if (k(n) !== k(SL.recomposeTrack(g, t.id, 77))) r.push(`${i} ${t.id}: not repeatable`); const h = SL.clone(g); h.tracks.find(x => x.id === t.id).notes = n; r.push(...check(h, `${i} new ${t.id}`)); }); });
ok('a new take of any single part fits the song', r);
r = []; ids.forEach((i, k) => { const g = SL.compose(i, { seed: 3 }), a = g.tracks[0], b = g.tracks[1]; a.own = true; b.changed = ['volume', 'pan', 'instrument']; b.volume = .33; b.pan = -.77; const was = b.instrument; b.instrument = isDrum(b) ? 'kit-glitch' : 'kalimba'; const h = SL.compose(ids[(k + 1) % ids.length], { seed: 8, keep: g }), h2 = SL.compose(i, { seed: 8, keep: g }), b2 = h2.tracks.find(t => t.id === b.id); if (JSON.stringify(h.tracks.find(t => t.id === a.id)) !== JSON.stringify(a)) r.push(i + ': own part changed'); if (!b2 || b2.volume !== .33 || b2.pan !== -.77 || b2.instrument !== b.instrument) r.push(i + ': a changed knob was lost ' + was); if (h2.id !== g.id) r.push(i + ': id'); const c = clash(h2); if (c > .12 && !S[i].uneasy) r.push(`${i}: new parts rub ${(c * 100).toFixed(0)}% against the kept one`); });
ok('hand made parts and changed knobs are kept', r);
{ const g = SL.cleanSong({ name: 'By hand', bpm: 100, bars: 4, key: 0, scale: 'major', tracks: [{ id: 'a', instrument: 'piano', role: 'chords', notes: [0, 5, 7, 0].flatMap((x, b) => [0, 4, 7].map(y => ({ t: b * 4, d: 4, p: 60 + x + y, v: .7 }))) }, { id: 'b', instrument: 'flute', notes: [] }, { id: 'c', instrument: 'kit-rock', notes: [] }, { id: 'd', instrument: 'bass-round', notes: [] }] }); g.tracks[1].notes = SL.recomposeTrack(g, 'b', 5); g.tracks[2].notes = SL.recomposeTrack(g, 'c', 5); g.tracks[3].notes = SL.recomposeTrack(g, 'd', 5); ok('parts for a song without a style', [...check(g, 'by hand'), JSON.stringify(g.tracks[3].notes.filter(n => n.t % 4 === 0).map(n => mod(n.p, 12))) !== '[0,5,7,0]' && 'the bass misses the chords']); }

/* ---- sound ---- */
const sr = 22050, make = SL.renderNote, cache = {}; SL.renderNote = (a, b, c, o) => cache[[a, JSON.stringify(b), c.p, c.v, o.seconds]] || (cache[[a, JSON.stringify(b), c.p, c.v, o.seconds]] = make(a, b, c, o));
r = []; const table = [], list = process.argv[2] === 'all' ? ids : process.argv[2] ? ids.filter(i => process.argv.includes(i)) : ids.filter((_, k) => k % 6 === 0);
list.forEach(i => {
  const g = SL.compose(i, { seed: 1 }), t0 = Date.now(), full = SL.renderSong(g, { sr, loop: true }), ms = Date.now() - t0, pk = D.peak(full.channels), loud = D.loudness(full.channels, sr), calm = D.loudness(SL.renderSong(g, { sr, loop: true, tension: 0 }).channels, sr);
  SL.CEILING = 9; const raw = D.peak(SL.renderSong(g, { sr, loop: true }).channels), solo = {}; g.tracks.forEach(t => { solo[t.id] = +D.loudness(SL.renderSong(g, { sr, loop: true, only: t.id }).channels, sr).toFixed(3); }); SL.CEILING = .89; for (const k in cache) delete cache[k];
  if (!(pk <= .8901)) r.push(`${i}: peak ${pk}`); if (!(raw <= 1.6)) r.push(`${i}: limiter works too hard, ${raw.toFixed(2)} before it`); if (loud < .06) r.push(`${i}: too quiet ${loud.toFixed(3)}`); if (calm >= loud * .97 || calm < loud * .2) r.push(`${i}: calm ${calm.toFixed(3)} against full ${loud.toFixed(3)}`);
  const lead = g.tracks.find(t => t.role === 'lead'); g.tracks.forEach(t => { if (solo[t.id] < .012) r.push(`${i} ${t.id}: hardly heard ${solo[t.id]}`); if (lead && !isDrum(t) && t.role !== 'bass' && t !== lead && solo[t.id] > solo[lead.id] * 1.25) r.push(`${i} ${t.id}: ${solo[t.id]} covers the melody ${solo[lead.id]}`); });
  table.push(`${i.padEnd(20)} ${String(perBar[i]).padStart(3)} notes a bar, before limiter ${raw.toFixed(2)}, loud ${loud.toFixed(3)}, calm ${calm.toFixed(3)}, ${ms} ms  ${JSON.stringify(solo).replace(/["{}]/g, '')}`);
});
ok('sound: safe peak, calm to full, melody on top (' + list.length + ' songs)', r);
if (process.argv[2]) console.log(table.join('\n'));
console.log(`most different notes ${info.unique}, most at once ${info.together}, worst clash ${(info.clash * 100).toFixed(1)}%`);
process.exit(bad ? 1 : 0);
