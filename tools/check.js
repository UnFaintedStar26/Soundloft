/* Finds mistakes, in plain words.
   node tools/check.js project.json    is this project file right? What is misspelled, missing or too loud?
   node tools/check.js                 the whole library: every maker, ready sound, instrument and style (about a minute, uses several processes)
   node tools/check.js --part 1/4      only a quarter of the library
   WRONG means it will not work as written. LOOK means it works but may not be what you meant. Ends with code 1 when something is WRONG. */
const fs = require('fs'), { spawn } = require('child_process'), SL = require('./load.js'); require('../js/ui/files.js');
const K = SL.pack, D = SL.dsp, CEILING = .8901, a = process.argv.slice(2);
let wrong = 0, look = 0;
const WRONG = t => { wrong++; console.log('WRONG  ' + t); }, LOOK = t => { look++; console.log('LOOK   ' + t); };
function distance(x, y) { const m = [...Array(y.length + 1).keys()]; for (let i = 1; i <= x.length; i++) { let p = m[0]; m[0] = i; for (let j = 1; j <= y.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (x[i - 1] === y[j - 1] ? 0 : 1)); p = t; } } return m[y.length]; }
function hint(id, all) { id = String(id); const l = all.map(x => [distance(id, x), x]).sort((p, q) => p[0] - q[0]); return l[0] && l[0][0] <= Math.max(2, id.length / 2.5) ? ' Did you mean "' + l[0][1] + '"?' : all.length <= 14 ? ' It can be: ' + all.join(', ') + '.' : ''; }

/* A loop is fine when the step from its last sample to its first is no bigger than steps nearby. */
function joinClick(b) { const n = b.length, w = Math.min(2000, n >> 1), j = Math.abs(b[0] - b[n - 1]); let top = 0; for (let i = 1; i < w; i++) top = Math.max(top, Math.abs(b[i] - b[i - 1]), Math.abs(b[n - i] - b[n - i - 1])); return j > top * 1.6 + .02 ? j : 0; }
function measure(name, r, o = {}) {
  const p = D.peak(r.channels), l = D.loudness(r.channels, r.sr);
  if (p !== p) WRONG(name + ': the sound breaks (not a number)'); else if (p > CEILING) WRONG(name + ': too loud, peak ' + p.toFixed(3) + ', the limit is 0.89');
  else if (l < (o.quiet || .002)) (o.mayBeSilent ? LOOK : WRONG)(name + ': silent or nearly silent');
  if (r.loop) r.channels.forEach((c, i) => { const j = joinClick(c); if (j) WRONG(name + ': clicks where the loop starts again (a jump of ' + j.toFixed(2) + ')'); });
  return p;
}
function settings(where, spec, given) {
  for (const k in given || {}) {
    const d = spec[k], v = given[k]; if (!d) { LOOK(where + ' has no setting "' + k + '", so it is ignored.' + hint(k, Object.keys(spec))); continue; }
    if (d.options) { if (!d.options.some(o => o[0] === v)) WRONG(where + ': "' + k + '" cannot be ' + JSON.stringify(v) + '.' + hint(v, d.options.map(o => String(o[0])))); }
    else if (typeof d.value === 'boolean') { if (typeof v !== 'boolean') LOOK(where + ': "' + k + '" should be true or false'); }
    else if (typeof v !== 'number' || !isFinite(v)) WRONG(where + ': "' + k + '" must be a number, not ' + JSON.stringify(v)); else if (v < d.min || v > d.max) LOOK(where + ': "' + k + '" is ' + v + ' but goes from ' + d.min + ' to ' + d.max + ', so it is held at the limit');
  }
}

function project(file) {
  let p, text; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { WRONG('Cannot read ' + file); return; } try { p = JSON.parse(text); } catch (e) { WRONG('This is not valid JSON: ' + e.message); return; }
  if (!p || typeof p !== 'object' || Array.isArray(p)) { WRONG('A project is one JSON object'); return; }
  const e = SL.emptyProject(), list = (o, k) => Array.isArray(o && o[k]) ? o[k].filter(x => x && typeof x === 'object') : [], sounds = {}, songs = {}, items = {}, tracks = {}, zones = {};
  if (p.soundloft !== 1) WRONG('"soundloft": 1 is missing at the top. It says which file format this is');
  for (const k in p) if (!(k in e) && k !== 'recordings') LOOK('Nothing uses "' + k + '" at the top of the file.' + hint(k, Object.keys(e)));
  const surfaces = Object.keys(SL.SURFACES), places = Object.keys(SL.PLACES);

  list(p, 'sounds').forEach((s, i) => {
    const w = 'Sound "' + (s.name || s.id || i + 1) + '"'; if (!s.id) return WRONG(w + ' has no id'); if (sounds[s.id]) WRONG('Two sounds have the id "' + s.id + '"'); sounds[s.id] = s; if (!s.name) LOOK(w + ' has no name');
    if (s.kind === 'file') { if (!s.audio) WRONG(w + ' is a recording but says no "audio" key'); else if (!p.recordings || !p.recordings[s.audio]) LOOK(w + ' needs a recording that is not in this file. It only plays on the device that has it'); }
    else if (!SL.MAKERS[s.maker]) WRONG(w + ' uses a maker called "' + s.maker + '", which does not exist.' + hint(s.maker, Object.keys(SL.MAKERS))); else settings(w, SL.MAKERS[s.maker].settings, s.settings);
    settings(w + ' finish', SL.FINISH, s.finish);
  });
  list(p, 'songs').forEach((g, i) => {
    const w = 'Song "' + (g.name || g.id || i + 1) + '"', total = (g.bars || 4) * (g.beats || 4); if (!g.id) WRONG(w + ' has no id, so nothing can point at it'); if (songs[g.id]) WRONG('Two songs have the id "' + g.id + '"'); songs[g.id] = g;
    if (g.scale && !SL.SCALES[g.scale]) WRONG(w + ': no scale called "' + g.scale + '".' + hint(g.scale, Object.keys(SL.SCALES))); if (!list(g, 'tracks').length) LOOK(w + ' has no tracks, so it is silent');
    list(g, 'tracks').forEach(t => {
      const m = SL.INSTRUMENTS[t.instrument], v = w + ', track "' + (t.name || t.id) + '"'; if (t.id) tracks[t.id] = t; else LOOK(v + ' has no id, so links cannot reach it'); if (!m) return WRONG(v + ' uses an instrument called "' + t.instrument + '", which does not exist.' + hint(t.instrument, Object.keys(SL.INSTRUMENTS)));
      settings(v, m.settings, t.settings); const rows = m.rows && m.rows.map(r => r.id), notes = list(t, 'notes'); let late = 0; if (!notes.length) LOOK(v + ' has no notes');
      const odd = new Set(); notes.forEach(n => { if (!isFinite(n.t) || n.t < 0) odd.add('a note without a start "t"'); else if (n.t >= total) late++; if (rows ? !rows.includes(n.p) : typeof n.p !== 'number') odd.add('p: ' + JSON.stringify(n.p) + (rows ? ', but drums are named: ' + rows.join(', ') : ', but p must be a number, 60 is middle C')); else if (!rows && (n.p < 12 || n.p > 120)) odd.add('p: ' + n.p + ', far outside what ears can follow'); });
      odd.forEach(o => WRONG(v + ' has ' + o)); if (late) LOOK(v + ': ' + late + ' notes start after the song ends (' + total + ' beats), so they never play');
    });
  });
  if (p.song && !songs[p.song]) WRONG('"song" points at "' + p.song + '", which is not one of the songs.' + hint(p.song, Object.keys(songs)));
  const map = p.map || {}, half = (map.size || 60) / 2;
  list(map, 'items').forEach((i, n) => {
    const w = 'Map spot "' + (i.name || i.id || n + 1) + '"'; if (!i.id) LOOK(w + ' has no id, so links cannot reach it'); else { if (items[i.id]) WRONG('Two map spots have the id "' + i.id + '"'); items[i.id] = i; } if (!sounds[i.sound]) WRONG(w + ' plays the sound "' + i.sound + '", which is not in the project.' + hint(i.sound, Object.keys(sounds)));
    if (i.mode && !['loop', 'repeat', 'once'].includes(i.mode)) WRONG(w + ': mode is "' + i.mode + '". It can be loop, repeat or once'); if (i.far !== undefined && i.far <= (i.near === undefined ? 2 : i.near)) LOOK(w + ': far (' + i.far + ') should be bigger than near'); if (Math.abs(i.x) > half || Math.abs(i.y) > half) LOOK(w + ' sits outside the map, which goes from -' + half + ' to ' + half);
    if (i.mode === 'loop' && sounds[i.sound] && sounds[i.sound].kind !== 'file' && SL.MAKERS[sounds[i.sound].maker] && !SL.isLoop(sounds[i.sound])) LOOK(w + ' repeats a sound that is not a loop, so it may click. Try "mode": "repeat"');
  });
  list(map, 'zones').forEach((z, n) => {
    const w = 'Area "' + (z.name || z.id || n + 1) + '"'; if (!z.id) WRONG(w + ' has no id'); else zones[z.id] = z; if (z.place && !SL.PLACES[z.place]) WRONG(w + ': no place called "' + z.place + '".' + hint(z.place, places)); if (z.surface && !SL.SURFACES[z.surface]) WRONG(w + ': no ground called "' + z.surface + '".' + hint(z.surface, surfaces));
    if (z.shape === 'box' ? !(z.w > 0 && z.h > 0) : !(z.r > 0)) WRONG(w + (z.shape === 'box' ? ' is a box, so it needs w and h' : ' is a circle, so it needs r'));
  });
  const under = p.steps && p.steps.surfaces || {}; for (const k in under) { if (!SL.SURFACES[k]) WRONG('Footsteps: no ground called "' + k + '".' + hint(k, surfaces)); if (!sounds[under[k]]) WRONG('Footsteps on ' + k + ' use the sound "' + under[k] + '", which is not in the project.' + hint(under[k], Object.keys(sounds))); else if (sounds[under[k]].kind !== 'file' && SL.MAKERS[sounds[under[k]].maker] && SL.isLoop(sounds[under[k]])) LOOK('Footsteps on ' + k + ' use "' + sounds[under[k]].name + '", which is a long loop. A step should be short'); }
  const own = list(p, 'custom').map(c => c.id), drivers = [...Object.keys(SL.DRIVERS), ...own], words = { place: places, surface: surfaces, time: ['night', 'dawn', 'day', 'dusk'] };
  for (const k in p.drivers || {}) if (!SL.DRIVERS[k]) WRONG('Start value for "' + k + '", which does not exist.' + hint(k, drivers)); else if (words[k] && k !== 'time' && !words[k].includes(p.drivers[k])) WRONG('"' + k + '" starts as "' + p.drivers[k] + '".' + hint(p.drivers[k], words[k]));
  list(p, 'links').forEach((l, n) => {
    const w = 'Link ' + (n + 1) + (l.id ? ' ("' + l.id + '")' : ''), t = l.target || {}, pool = { item: items, track: tracks, sound: sounds }[t.kind];
    if (l.when !== 'distance' && !drivers.includes(l.when)) WRONG(w + ': "when" is "' + l.when + '".' + hint(l.when, [...drivers, 'distance'])); if (!SL.CHANGES[l.change] && l.change !== 'play' && l.change !== 'song') WRONG(w + ': "change" is "' + l.change + '".' + hint(l.change, [...Object.keys(SL.CHANGES), 'play', 'song']));
    if (!l.target) WRONG(w + ' has no target'); else if (!['item', 'track', 'music', 'steps', 'all', 'sound'].includes(t.kind)) WRONG(w + ': target kind "' + t.kind + '" does not exist. It can be item, track, music, steps, all or sound'); else if (pool && (t.id || l.change === 'play') && !pool[t.id]) WRONG(w + ' points at the ' + t.kind + ' "' + t.id + '", which is not in the project.' + hint(t.id, Object.keys(pool)));
    if (l.change === 'tempo' && t.kind !== 'music') LOOK(w + ' changes music speed, so its target should be {"kind": "music"}'); if (l.change === 'song') for (const k in l.songs || {}) if (!songs[l.songs[k]]) WRONG(w + ' switches to the song "' + l.songs[k] + '", which is not in the project.' + hint(l.songs[k], Object.keys(songs)));
    if (words[l.when]) { for (const k in l.levels || {}) if (k !== 'other' && !words[l.when].includes(k)) WRONG(w + ': "' + k + '" is not a ' + l.when + '.' + hint(k, words[l.when])); if (l.change === 'play' && !words[l.when].includes(l.is)) WRONG(w + ' starts a sound, so "is" must say when.' + hint(l.is, words[l.when])); }
    if (l.from !== undefined && l.to !== undefined && l.to <= l.from) LOOK(w + ': "to" should be bigger than "from"');
  });

  const files = {}; let clean; try { clean = SL.cleanProject(K.unpack(JSON.parse(text), files)); } catch (e) { WRONG(e.message); return; }
  console.log('\n' + clean.name + ': ' + clean.sounds.length + ' sounds, ' + clean.songs.length + ' songs, ' + clean.map.items.length + ' map spots, ' + clean.links.length + ' links\n');
  clean.sounds.forEach(s => { if (s.kind === 'file' && !files[s.audio]) return; const t = Date.now(), r = K.render(s, files); const pk = measure('Sound "' + s.name + '"', r, { mayBeSilent: true }); console.log('  ' + s.name.padEnd(28) + r.seconds.toFixed(1).padStart(6) + ' s   peak ' + pk.toFixed(2) + (r.loop ? '   loop' : '') + (Date.now() - t > 1500 ? '   slow to make' : '')); });
  clean.songs.forEach(g => { const r = SL.renderSong(g, { loop: true }), pk = measure('Song "' + g.name + '"', r, { mayBeSilent: true }); console.log('  ' + g.name.padEnd(28) + r.seconds.toFixed(1).padStart(6) + ' s   peak ' + pk.toFixed(2) + '   ' + g.tracks.length + ' tracks'); });
}

function library(part, of) {
  const jobs = [], ends = (spec, end) => Object.fromEntries(Object.entries(spec).map(([k, d]) => [k, d.options ? d.options[end ? d.options.length - 1 : 0][0] : typeof d.value === 'boolean' ? !!end : end ? d.max : d.min])), ids = {};
  Object.values(SL.MAKERS).forEach(m => {
    const go = (word, s, o) => jobs.push(() => measure('Maker ' + m.id + ', ' + word, SL.renderSound({ maker: m.id, settings: s, seed: 3 }), o));
    go('as it starts', {}); go('everything at its lowest', ends(m.settings, 0), { quiet: -1 }); go('everything at its highest', ends(m.settings, 1), { mayBeSilent: true, quiet: 1e-5 }); const rnd = SL.rng(m.id.length * 77 + 5); for (let i = 0; i < 2; i++) go('random settings ' + (i + 1), SL.shuffleSettings(m.settings, {}, 1, rnd), { mayBeSilent: true, quiet: 1e-5 });
  });
  SL.LIBRARY.forEach(r => jobs.push(() => { if (!SL.MAKERS[r.maker]) return WRONG('Library sound ' + r.id + ' uses the maker "' + r.maker + '", which does not exist'); settings('Library sound ' + r.id, SL.MAKERS[r.maker].settings, r.settings); measure('Library sound ' + r.id, SL.renderSound(r)); }));
  Object.values(SL.INSTRUMENTS).forEach(m => jobs.push(() => (m.rows ? m.rows.map(r => r.id) : [36, 60, 84]).forEach(p => { const c = SL.renderNote(m.id, {}, { p, v: 1 }, { seconds: .5 }), k = D.peak(c); if (k !== k || k > .81) WRONG('Instrument ' + m.id + ', note ' + p + ': peak ' + k); else if (k < .01) LOOK('Instrument ' + m.id + ', note ' + p + ': nearly silent'); })));
  Object.values(SL.STYLES).forEach(m => jobs.push(() => {
    const g = SL.compose(m.id, { seed: 4 }), raw = g.tracks.length; if (JSON.stringify(SL.compose(m.id, { seed: 4 }).tracks) !== JSON.stringify(g.tracks)) WRONG('Style ' + m.id + ': the same seed gives two different songs'); if (raw < 2) LOOK('Style ' + m.id + ' has only ' + raw + ' track');
    measure('Style ' + m.id, SL.renderSong(g, { sr: 22050, loop: true }));
  }));
  if (part === 1) SL.LIBRARY.forEach(r => { if (ids[r.id]) WRONG('Two library sounds have the id ' + r.id); ids[r.id] = 1; });
  let n = 0; jobs.forEach((j, i) => { if (i % of !== part - 1) return; n++; try { j(); } catch (e) { WRONG('Check ' + i + ' stopped: ' + (e.stack || e).split('\n').slice(0, 3).join(' ')); } }); return n;
}

if (a[0] && a[0] !== '--part') { project(a[0]); console.log('\n' + (wrong || look ? wrong + ' wrong, ' + look + ' to look at' : 'All good')); process.exitCode = wrong ? 1 : 0; }
else if (a[0] === '--part') { const [i, n] = a[1].split('/').map(Number), t = Date.now(), done = library(i, n); console.log('part ' + i + ' of ' + n + ': ' + done + ' checks in ' + Math.round((Date.now() - t) / 1000) + ' s, ' + wrong + ' wrong'); process.exitCode = wrong ? 1 : 0; }
else {
  const n = Math.max(2, Math.min(6, require('os').cpus().length)); let left = n, bad = 0; console.log('Checking ' + Object.keys(SL.MAKERS).length + ' makers, ' + SL.LIBRARY.length + ' ready sounds, ' + Object.keys(SL.INSTRUMENTS).length + ' instruments and ' + Object.keys(SL.STYLES).length + ' styles');
  for (let i = 1; i <= n; i++) spawn(process.execPath, [__filename, '--part', i + '/' + n], { stdio: 'inherit' }).on('exit', c => { if (c) bad++; if (!--left) { console.log(bad ? 'Something is wrong, see above' : 'All good'); process.exitCode = bad ? 1 : 0; } });
}
