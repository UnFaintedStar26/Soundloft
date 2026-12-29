/* The Music area: pick a style, shape the song, mix the parts, place notes. The note grid itself is in notes.js. */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio, KEEP = ['volume', 'pan', 'tone', 'space', 'enter', 'muted', 'name', 'instrument', 'settings'];
  var root, grid, mode = 'new', solo = null, looping = false, moving = false, from = 0, waiting = false, parts = {}, V = {}, tidy = { rows: '', knobs: '', songs: '', styles: '' }, late = {}, lamps = {}, wasTension = -1;
  var ROLES = [['drums', 'Drums', 'A drum pattern that fits the song', 'kit-house'], ['bass', 'Bass', 'A low part that carries the song', 'bass-round'], ['chords', 'Chords', 'Several notes at once, the harmony', 'soft-keys'], ['lead', 'Tune', 'A melody on top', 'lead-soft'], ['pad', 'Pad', 'Long soft notes behind the rest', 'pad-warm'], ['extra', 'Sparkle', 'Quick little notes for decoration', 'music-box'], ['', 'Empty part', 'A part with no notes, for you to fill in', 'soft-keys']];

  function song() { return S.song(S.pick.song); }
  function track() { var g = song(); return g ? g.tracks.find(function (t) { return t.id === S.pick.track; }) || g.tracks[0] || null : null; }
  function part(g, id) { return g.tracks.find(function (t) { return t.id === id; }); }
  function isKit(t) { return !!SL.INSTRUMENTS[t.instrument].rows; }
  function dice() { return 1 + Math.floor(Math.random() * 999999); }
  function sounding() { var g = song(), L = S.live; return !!(S.playing && L.musicOn && L.player && g && L.player.id === g.id); }
  function beat() { return sounding() && S.live.player.time ? S.live.player.position() : null; }
  function touch(t, f) { t.changed = t.changed || []; if (t.changed.indexOf(f) < 0) t.changed.push(f); }

  /* ---- changing the song ---- */
  /* New sounds take a moment to make. While the music plays they are made first and swapped in after, so nothing drops out.
     fn(g) must give the same result each time, because it runs on a copy first. */
  function apply(label, key, fn, o) {
    var g = song(); if (!g) return; var id = g.id, turn = late[key] = (late[key] || 0) + 1; o = o || {};
    function now() { if (late[key] !== turn || !S.song(id)) return; S.change(label, function () { fn(S.song(id)); }, { key: key, what: 'music', from: o.from }); warm(S.song(id)); }
    if (!sounding() || o.now) return now();
    var copy = SL.clone(g); try { fn(copy); } catch (e) { return now(); }
    Promise.race([warm(copy, copy.bars * copy.beats), new Promise(function (y) { setTimeout(y, 600); })]).then(now, now);
  }
  /* Slider drags arrive many times a second. This waits for a short gap before rewriting the song. */
  var timers = {};
  function soon(key, ms, fn) { clearTimeout(timers[key]); timers[key] = setTimeout(function () { delete timers[key]; fn(); }, ms); }
  /* Makes note sounds ahead of time, earliest first. The promise covers the first `beats` beats. */
  function warm(g, beats) {
    var L = S.live, seen = {}, l = [], first = [], ten = L.values.tension; if (!L.running) return Promise.resolve();
    g.tracks.forEach(function (t) { if (!t.muted) t.notes.forEach(function (n) { if (n.t < g.bars * g.beats) l.push([(t.enter || 0) > ten + .001 ? n.t + 1000 : n.t, t, n]); }); });
    l.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (q) { var k = SL.noteKey(q[1], q[2], g.bpm), p; if (seen[k.key]) return; seen[k.key] = 1; p = L.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: L.rate(), seed: 1 }); if (q[0] < (beats || g.beats)) first.push(p); });
    return Promise.all(first);
  }
  function rewriteTrack(g, id, seed) { try { return SL.recomposeTrack(g, id, seed) || []; } catch (e) { console.error(e); return []; } }
  /* Writes the song again from its style, sliders and seed. Hand edited parts, added parts and the mix stay. */
  function rewrite(g, style) {
    if (!SL.compose || !(style || g.style)) return; var moved = {}; Object.keys(g.moved || {}).forEach(function (k) { moved[k] = g.sliders[k]; });
    if (style) g.tracks = g.tracks.filter(function (t) { return !t.own || t.notes.length; });
    var fixed = style ? {} : g.fixed || {}, own, q = { seed: g.seed, sliders: SL.clone(style ? moved : g.sliders || {}), keep: SL.clone(g) }, n, old = {}, gone = style ? [] : g.removed || [], out;
    own = g.tracks.filter(function (t) { return t.own; });
    ['key', 'scale', 'bars', 'bpm', 'swing'].forEach(function (k) { if (fixed[k]) q[k] = g[k]; }); if (own.length) { q.key = g.key; q.scale = g.scale; q.bars = g.bars; }
    n = SL.compose(style || g.style, q); if (!n) return; if (!style) Object.assign(old, g.parked || {}); g.tracks.forEach(function (t) { old[t.id] = t; });
    out = n.tracks.filter(function (t) { return gone.indexOf(t.id) < 0; }).map(function (t) { var w = old[t.id]; delete old[t.id]; if (!w) return t; if (w.own) return w; if (w.added) return w; if (!style) (w.changed || []).forEach(function (f) { if (KEEP.indexOf(f) >= 0 && !(f === 'settings' && w.instrument !== t.instrument && w.changed.indexOf('instrument') < 0)) t[f] = w[f]; }); if (w.changed && !style) t.changed = w.changed; if (w.seed && !style) t.seed = w.seed; return t; });
    g.tracks.forEach(function (t) { if (old[t.id] && (t.own || t.added)) { out.push(t); delete old[t.id]; } });
    /* Low energy can send a part away. Its mix is remembered for when it comes back. */
    g.parked = {}; if (!style) Object.keys(old).forEach(function (k) { var w = old[k]; if (gone.indexOf(k) < 0 && (w.changed || w.seed)) { w = g.parked[k] = SL.clone(w); w.notes = []; w.own = false; } });
    ['key', 'scale', 'bars', 'bpm', 'swing', 'beats'].forEach(function (k) { if (n[k] !== undefined) g[k] = n[k]; }); g.style = style || g.style; g.tracks = out; if (style) { delete g.removed; delete g.fixed; }
    g.tracks.forEach(function (t) { if (!t.own && (t.seed || t.added) && t.role) t.notes = rewriteTrack(g, t.id, t.seed || g.seed); });
    var c = SL.cleanSong(g); g.sliders = Object.assign({}, n.sliders || {}, style ? moved : g.sliders || {}); return c;
  }
  /* A new key or scale carries hand edited parts along, step for step. */
  function carry(g, key, scale) { var a = SL.SCALES[g.scale].steps, b = SL.SCALES[scale].steps, d = key - g.key; if (d > 6) d -= 12; if (d < -6) d += 12; g.tracks.forEach(function (t) { if (!t.own || isKit(t)) return; t.notes.forEach(function (n) { if (typeof n.p !== 'number') return; var r = n.p - g.key, o = Math.floor(r / 12), s = r - o * 12, i = a.indexOf(s), to = s; if (scale !== g.scale && i >= 0) to = a.length === b.length ? b[i] : b.reduce(function (x, y) { return Math.abs(y - s) < Math.abs(x - s) ? y : x; }); n.p = SL.clamp(g.key + d + o * 12 + to, 12, 115); }); }); g.key = key; g.scale = scale; }
  function setFixed(g, k, v) { g.fixed = g.fixed || {}; g.fixed[k] = true; if (k === 'key') carry(g, v, g.scale); else if (k === 'scale') carry(g, g.key, v); else if (k === 'bars') { var was = g.bars * g.beats, to = v * g.beats; g.tracks.forEach(function (t) { if (!t.own || t.notes.some(function (n) { return n.t >= was; })) return; var l = t.notes.slice(), i; for (i = was; i < to; i += was) l.forEach(function (n) { if (n.t + i < to) t.notes.push({ t: n.t + i, d: n.d, p: n.p, v: n.v }); }); }); g.bars = v; } else g[k] = v; }

  /* ---- styles ---- */
  function fromStyle(id) {
    var st = SL.STYLES[id], g = song(), seed = dice(), n;
    if (mode === 'change' && g) {
      var auto = !g.name || (g.style && SL.STYLES[g.style] && g.name.indexOf(SL.STYLES[g.style].name) === 0), nm = auto ? S.freeName(st.name, S.project.songs.filter(function (x) { return x !== g; })) : g.name;
      apply('Change style to ' + st.name, 'mu:style:' + g.id, function (q) { q.seed = seed; q.name = nm; rewrite(q, id); }); if (!sounding()) play(); if (g.tracks.some(function (t) { return t.own; })) ui.toast('The parts you edited stayed as they were'); return;
    }
    n = SL.compose(id, { seed: seed }); n.id = SL.uid('song'); n.name = S.freeName(st.name, S.project.songs); addSong(n, 'New song: ' + st.name); play(true);
  }
  function addSong(n, label) { n = SL.cleanSong(n); S.change(label, function (p) { p.songs.push(n); if (!p.song) p.song = n.id; }, { what: 'music' }); S.choose('song', n.id); return n; }
  function buildStyles() {
    var groups = {}, order = ['Calm', 'Electronic', 'Retro games', 'Beats', 'Action', 'Dark', 'Bright and fun', 'Around the world', 'Classic'], list = h('div.mu-list'); V.styles = {};
    Object.keys(SL.STYLES).forEach(function (k) { var s = SL.STYLES[k]; (groups[s.group] = groups[s.group] || []).push(s); });
    Object.keys(groups).sort(function (a, b) { var x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); }).forEach(function (g) { list.appendChild(h('h3', g)); list.appendChild(h('div.mu-group', groups[g].map(function (s) { return V.styles[s.id] = h('button.mu-style', { type: 'button', tip: s.tip, onclick: function () { fromStyle(s.id); } }, h('span', s.name), s.bpm && h('i', { 'aria-hidden': 'true' }, Math.round(s.bpm))); }))); });
    V.mode = ui.choice({ label: 'Tapping a style', bare: true, options: [['new', 'New song', 'Each style you tap starts another song'], ['change', 'Change this song', 'Turns the song you have open into the style you tap. Parts you edited stay']] }, mode, function (v) { mode = v; });
    return h('aside.mu-styles', { 'aria-label': 'Styles' }, h('div.mu-stylehead', h('h2', 'Styles'), V.mode), list);
  }

  /* ---- playing ---- */
  function play(fresh) {
    var g = song(); if (!g) return; if (fresh) from = 0; var L = S.live; waiting = true; paintPlay();
    return S.wake().then(function () { L = S.live; return Promise.race([warm(g), new Promise(function (y) { setTimeout(y, 1200); })]); }).then(function () { waiting = false; if (S.pick.song !== g.id && song()) g = song(); if (fresh && L.player) { L.player.stop(.05); L.player = null; } L.music(g.id); return S.playing === 'music' ? paintPlay() : S.play('music'); }).then(function () { if (from) cue(from); run(); }, function () { waiting = false; paintPlay(); });
  }
  /* A new player always begins at bar 1. This drops the few notes it lined up and begins at the chosen beat instead. */
  function cue(b) { S.live.tick(); var p = S.live.player; if (!p) return; p.playing.slice().forEach(function (s) { try { s.stop(); } catch (e) { } }); p.startAt = b; p.time = 0; p.marks = []; S.live.tick(); }
  function stop() { if (S.playing) S.pause(); else { from = 0; paintPlay(); if (grid) grid.redraw(); } }
  function seek(b) { from = b; var p = sounding() && S.live.player; if (p) { var g = song(), tot = g.bars * g.beats; p.beat = Math.floor(p.beat / tot) * tot + b; } paintPlay(); }
  function hear(n, live) {
    var g = song(), t = track(); if (!t || (live && !S.live.running)) return;
    S.wake().then(function () { var L = S.live, k = SL.noteKey(t, n, g.bpm); return L.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: L.rate(), seed: 1 }, true).then(function (b) { if (!b) return; L.stopSound('note'); L.voice(b, { volume: k.gain * t.volume * g.volume, tone: t.tone, space: 0, out: L.musicBus, tag: 'note' }); }); }).catch(function () { });
  }
  function open() { return root && S.tab === 'music' && !document.hidden; }
  /* Moves the playhead. Runs only while the music plays and this area is open. */
  function run() { if (looping || !open() || S.playing === false) return; looping = true; requestAnimationFrame(step); }
  function step() {
    looping = false; if (!open() || S.playing === false) { if (root && open()) { grid.redraw(); paintPlay(); } return; }
    var b = beat(), g = song(); if (S.live.player) S.live.player.solo = solo; if (g) { if (b !== null || moving) grid.frame(); moving = b !== null; if (b !== null) { paintBeat(b); flash(g, b); } } if (S.live.values.tension !== wasTension) paintTension(); looping = true; requestAnimationFrame(step);
  }
  function paintBeat(b) { var g = song(), n = Math.floor(b / g.beats) + 1, t = 'Bar ' + n + ' of ' + g.bars + ', beat ' + (Math.floor(b % g.beats) + 1); if (V.where.textContent !== t) V.where.textContent = t; }
  /* The lamp of each part lights while one of its notes starts. */
  function flash(g, b) { g.tracks.forEach(function (t) { var l = lamps[t.id], on; if (!l) return; on = heard(g, t) && t.notes.some(function (n) { return n.t <= b && b < n.t + Math.max(.18, Math.min(n.d, .5)); }); if (l._on !== on) { l._on = on; l.classList.toggle('on', on); } }); }
  function heard(g, t) { return !t.muted && (!solo || solo === t.id || !part(g, solo)) && (t.enter || 0) <= S.live.values.tension + .001; }

  /* ---- the top: songs, play, tension ---- */
  function buildTop() {
    V.tabs = h('div.mu-songs', { role: 'tablist', 'aria-label': 'Songs' });
    V.name = ui.text({ label: 'Song name', bare: true, tip: 'Type a new name for this song' }, '', function (v) { var g = song(); if (g && v) S.change('Rename song', function () { song().name = v; }, { key: 'mu:name', what: 'music' }); });
    V.dup = ui.iconButton('copy', 'Duplicate', { tip: 'Makes a copy of this song to try things on', on: function () { var g = song(), n = SL.clone(g); delete n.assetId; n.id = SL.uid('song'); n.name = S.freeName(g.name, S.project.songs); addSong(n, 'Duplicate ' + g.name); } });
    V.del = ui.iconButton('trash', 'Remove', { tip: 'Removes this song. Undo brings it back', on: function () { var g = song(), was = !!S.playing, i = S.project.songs.indexOf(g); S.change('Remove ' + g.name, function (p) { p.songs = p.songs.filter(function (x) { return x.id !== g.id; }); if (p.song === g.id) p.song = p.songs[0] ? p.songs[0].id : null; p.links.forEach(function (l) { if (l.songs) Object.keys(l.songs).forEach(function (k) { if (l.songs[k] === g.id) delete l.songs[k]; }); }); }, { what: 'music' }); var n = S.project.songs[Math.max(0, i - 1)]; if (was && !n) S.pause(); S.choose('song', n ? n.id : null); ui.toast('Removed ' + g.name + '. Undo brings it back'); } });
    V.scene = ui.button('Play this in the scene', { icon: 'pin', tip: 'Makes this the song you hear when the whole scene plays', on: function () { var g = song(); S.change(S.project.song === g.id ? 'No song in the scene' : 'Scene song', function (p) { p.song = p.song === g.id ? null : g.id; }, { what: 'music' }); } });
    V.play = ui.button('Play', { icon: 'play', kind: 'red', tip: 'Plays this song round and round. Tap the bar numbers to choose where it starts', on: function () { if (sounding()) seek(from); else play(); } }); V.stop = ui.button('Stop', { icon: 'stop', tip: 'Stops the music. Press again to go back to the start', on: stop }); V.where = h('span.mu-where', 'Bar 1');
    V.tension = ui.slider({ label: 'Tension', tip: 'From calm to danger. Parts join in as it rises, just as they do in a game', min: 0, max: 1, step: .01, unit: '%', value: .3 }, S.live.values.tension, function (v) { S.live.set('tension', v); paintTension(true); });
    V.joined = h('span.mu-joined');
    return h('div.mu-top', h('div.mu-row1', V.tabs, V.meta = h('div.mu-meta', V.name, V.dup, V.del, V.scene)), V.trans = h('div.mu-trans', V.play, V.stop, V.where, h('div.mu-tension', V.tension, V.joined)));
  }
  function paintPlay() { if (!root) return; var on = sounding() || S.playing === 'music'; V.play.setAttribute('aria-pressed', on); V.play.classList.toggle('busy', waiting); ui.fill(V.play, ui.icon('play'), h('span', waiting ? 'Loading' : on ? 'Playing' : 'Play')); if (!on) { var g = song(); V.where.textContent = g ? 'Bar ' + (Math.floor(from / g.beats) + 1) + ' of ' + g.bars + ', beat ' + (from % g.beats + 1) : ''; Object.keys(lamps).forEach(function (k) { lamps[k]._on = false; lamps[k].classList.remove('on'); }); } }
  function paintTension(mine) { var g = song(), v = S.live.values.tension, n; wasTension = v; if (!mine && !V.tension.querySelector('.on')) V.tension.set(v); if (!g) return; n = g.tracks.filter(function (t) { return (t.enter || 0) <= v + .001; }).length; V.joined.textContent = n === g.tracks.length ? 'All ' + n + ' parts have joined' : n + ' of ' + g.tracks.length + ' parts have joined. More join as it rises'; g.tracks.forEach(function (t) { var w = (t.enter || 0) > v + .001, tab = V.ptabs && V.ptabs[t.id], r = parts[t.id]; if (tab) { tab.classList.toggle('waits', w || !!t.muted); tab.querySelector('small').textContent = t.muted ? 'muted' : w ? 'waiting' : ''; } if (r) r.el.classList.toggle('waits', w || !!t.muted); }); }
  function paintSongs() {
    var l = S.project.songs, sig = JSON.stringify([l.map(function (g) { return [g.id, g.name]; }), S.project.song, S.pick.song]); if (sig === tidy.songs) return; tidy.songs = sig;
    ui.fill(V.tabs, l.map(function (g) { return h('button.mu-song', { type: 'button', role: 'tab', 'aria-selected': g.id === S.pick.song ? 'true' : 'false', tip: g.id === S.project.song ? 'Plays in the scene' : 'Opens this song', onclick: function () { S.choose('song', g.id); } }, g.id === S.project.song && ui.icon('pin'), h('span', g.name)); }), h('button.mu-song.new', { type: 'button', tip: 'Starts a song with one empty part, for you to fill in', onclick: function () { addSong({ id: SL.uid('song'), name: S.freeName('My song', S.project.songs), bpm: 100, bars: 4, scale: 'major', key: 0, sliders: {}, tracks: [{ id: SL.uid('t'), name: 'Tune', role: 'lead', instrument: 'soft-keys', added: true, own: true, notes: [] }] }, 'Empty song'); } }, ui.icon('plus'), h('span', 'Empty song')));
  }

  /* ---- shape ---- */
  function buildShape() {
    var box = h('div.mu-shape'), specs = SL.SONG_SLIDERS || {}; V.shape = {}; V.song = {};
    Object.keys(specs).forEach(function (k) { box.appendChild(V.shape[k] = ui.slider(specs[k], specs[k].value, function (v, end) { var id = song().id; soon('shape:' + k, end ? 0 : 90, function () { if (S.pick.song === id) apply(specs[k].label, 'mu:' + id + ':' + k, function (g) { g.sliders = g.sliders || {}; g.sliders[k] = v; g.moved = g.moved || {}; g.moved[k] = true; rewrite(g); }); }); })); });
    function own(k, d, again) { V.song[k] = ui.slider(d, d.value, function (v, end) { var id = song().id; if (again) soon('song:' + k, end ? 0 : 110, function () { if (S.pick.song === id) apply(d.label, 'mu:' + id + ':' + k, function (g) { setFixed(g, k, v); }); }); else S.change(d.label, function () { song()[k] = v; }, { key: 'mu:' + id + ':' + k, what: 'music' }); }); return V.song[k]; }
    function pickOne(k, d) { return V.song[k] = ui.select(d, d.options[0][0], function (v) { apply(d.label, 'mu:' + song().id + ':' + k, function (g) { setFixed(g, k, v); rewrite(g); }); }); }
    var lower = h('div.mu-shape.low', own('bpm', { label: 'Speed', tip: 'Beats per minute, from a slow walk to a sprint', min: 40, max: 220, step: 1, unit: 'bpm', value: 100 }, true), own('swing', { label: 'Swing', tip: 'Pushes every second note later for a bouncy feel', min: 0, max: .6, step: .01, unit: '%', value: 0 }, true), own('volume', { label: 'Volume', tip: 'Loudness of this whole song', min: 0, max: 1.5, step: .01, unit: '%', value: 1 }),
      pickOne('key', { label: 'Key', tip: 'The home note the song is built on', options: SL.KEYS.map(function (n, i) { return [i, n]; }) }), pickOne('scale', { label: 'Scale', tip: 'The set of notes the song uses. It sets the mood', options: Object.keys(SL.SCALES).map(function (k) { return [k, SL.SCALES[k].name]; }) }), pickOne('bars', { label: 'Bars', tip: 'How long the song is before it starts again', options: [1, 2, 3, 4, 6, 8, 12, 16, 24, 32].map(function (n) { return [n, String(n)]; }) }));
    V.idea = ui.button('New idea', { icon: 'dice', kind: 'main-act', tip: 'Writes new notes in the same style. Parts you edited stay', on: function () { var seed = dice(), g = song(); apply('New idea', 'mu:idea' + seed, function (q) { q.seed = seed; q.tracks.forEach(function (t) { if (!t.own) delete t.seed; }); rewrite(q); }); if (!sounding()) play(); if (g.tracks.some(function (t) { return t.own; })) ui.toast('New idea. The parts you edited stayed as they were'); } });
    V.small = ui.button('Small change', { tip: 'Rewrites one part and leaves the rest', on: function () { var g = song(), l = g.tracks.filter(function (t) { return !t.own && t.role && !t.muted; }), t; if (!l.length) { ui.toast('Every part is edited by you, so there is nothing to rewrite'); return; } V.turn = ((V.turn || 0) + 1) % l.length; t = l[V.turn]; idea(t.id); ui.toast('New idea for ' + t.name); } });
    V.noStyle = h('p.note', 'This song has no style yet. Choose "Change this song", then tap a style to use these sliders.');
    return h('section.box.mu-shapebox', { 'aria-label': 'Shape the song' }, V.noStyle, h('div.mu-shaping', h('div.mu-ideas', V.idea, V.small), h('div', box, lower)));
  }
  function idea(id) { var seed = dice(); apply('New idea for ' + part(song(), id).name, 'mu:idea' + seed, function (g) { var t = part(g, id), n = rewriteTrack(g, id, seed); if (!n.length) return; t.seed = seed; t.own = false; t.notes = n; SL.cleanSong(g); }); }
  function put(c, v) { if (c && !c.querySelector('.on')) c.set(v); }
  function paintShape() { var g = song(), k, s = SL.SONG_SLIDERS || {}, has = g && !!g.style; if (!g) return; for (k in V.shape) if (!timers['shape:' + k]) put(V.shape[k], (g.sliders || {})[k] === undefined ? s[k].value : g.sliders[k]); for (k in V.song) if (!timers['song:' + k]) put(V.song[k], g[k]); V.noStyle.hidden = has; for (k in V.shape) V.shape[k].classList.toggle('off', !has); V.idea.disabled = V.small.disabled = !has; }

  /* ---- parts ---- */
  function instruments(kit) { var out = {}; Object.keys(SL.INSTRUMENTS).forEach(function (k) { var m = SL.INSTRUMENTS[k]; if (!!m.rows === kit) (out[m.group] = out[m.group] || []).push(m); }); return out; }
  function setInstrument(id, ins) { apply('Instrument', 'mu:ins:' + id, function (g) { var t = part(g, id); if (t.instrument === ins) return; if (t.name === SL.INSTRUMENTS[t.instrument].name) t.name = SL.INSTRUMENTS[ins].name; t.instrument = ins; t.settings = SL.cleanSettings(SL.INSTRUMENTS[ins].settings, {}); t.changed = (t.changed || []).filter(function (f) { return f !== 'settings'; }); touch(t, 'instrument'); }); }
  function setField(id, k, label, v) { S.change(label, function () { var t = part(song(), id); t[k] = v; touch(t, k); }, { key: 'mu:' + id + ':' + k, what: 'music' }); if (k === 'enter' || k === 'muted') paintTension(true); }
  function rowOf(t) {
    var g = instruments(isKit(t)), sel = h('select', { 'aria-label': 'Instrument of ' + t.name, onchange: function () { S.choose('track', t.id); setInstrument(t.id, sel.value); } }, Object.keys(g).map(function (n) { return h('optgroup', { label: n }, g[n].map(function (m) { return h('option', { value: m.id }, m.name); })); })), r = { sliders: {} };
    r.lamp = h('i.mu-lamp'); r.label = h('b'); r.state = h('small'); r.name = h('button.mu-name', { type: 'button', tip: 'Opens this part in the note grid', onclick: function () { S.choose('track', t.id); } }, r.lamp, h('span', r.label, r.state));
    r.mute = h('button.btn.quiet.mu-b', { type: 'button', 'aria-label': 'Mute ' + t.name, tip: 'Silences this part', onclick: function () { setField(t.id, 'muted', 'Mute', !part(song(), t.id).muted); } }, ui.icon('mute'), h('span', 'Mute'));
    r.solo = h('button.btn.quiet.mu-b', { type: 'button', 'aria-label': 'Solo ' + t.name, tip: 'Plays only this part. Tap again to hear the rest', onclick: function () { solo = solo === t.id ? null : t.id; if (S.live.player) S.live.player.solo = solo; paintParts(); } }, ui.icon('solo'), h('span', 'Solo'));
    r.idea = h('button.btn.quiet.mu-b', { type: 'button', 'aria-label': 'New idea for ' + t.name, tip: 'Writes new notes for this part only', onclick: function () { S.choose('track', t.id); idea(t.id); } }, ui.icon('dice'), h('span', 'New idea'));
    r.gone = h('button.btn.quiet.mu-b', { type: 'button', 'aria-label': 'Remove ' + t.name, tip: 'Removes this part. Undo brings it back', onclick: function () { if (solo === t.id) solo = null; S.change('Remove ' + t.name, function () { var g = song(); g.tracks = g.tracks.filter(function (x) { return x.id !== t.id; }); if (!t.added) (g.removed = g.removed || []).push(t.id); }, { what: 'music' }); if (S.pick.track === t.id) S.choose('track', song().tracks[0] ? song().tracks[0].id : null); } }, ui.icon('trash'), h('span', 'Remove'));
    r.sel = sel; r.el = h('div.mu-part', r.name, h('div.mu-ins', sel), ['volume', 'pan', 'tone', 'space', 'enter'].map(function (k) { return r.sliders[k] = ui.slider(SL.TRACK[k], t[k], function (v) { setField(t.id, k, SL.TRACK[k].label, v); }); }), h('div.mu-flags', r.mute, r.solo, r.idea, r.gone)); return r;
  }
  function buildParts() {
    V.rows = h('div.mu-rows'); V.none = h('p.note', 'No parts yet. Add one below.');
    V.add = h('div.mu-add', h('span', 'Add a part'), ROLES.map(function (r) { return ui.button(r[1], { icon: 'plus', kind: 'quiet', tip: r[2], on: function () { addPart(r); } }); }));
    return h('section.box', h('div.mu-head', h('h2', 'Parts')), h('div.mu-part.mu-labels', { 'aria-hidden': 'true' }, h('span', 'Part'), h('span', 'Instrument'), ['volume', 'pan', 'tone', 'space', 'enter'].map(function (k) { return h('span', SL.TRACK[k].label); }), h('div.mu-flags', ['Mute', 'Solo', 'New idea', 'Remove'].map(function (n) { return h('span', n); }))), V.rows, V.none, V.add);
  }
  function addPart(r) {
    var ins = SL.INSTRUMENTS[r[3]] ? r[3] : Object.keys(SL.INSTRUMENTS).find(function (k) { return !!SL.INSTRUMENTS[k].rows === (r[0] === 'drums'); }), id = SL.uid('t'), seed = dice(), n = 0; if (!ins) { ui.toast('There is no drum kit here yet', true); return; }
    apply('Add ' + r[1], 'mu:add' + id, function (g) { var t = { id: id, name: S.freeName(r[0] ? r[1] : 'My part', g.tracks), role: r[0] || 'extra', instrument: ins, added: true, seed: seed, own: !r[0], notes: [], enter: 0 }; g.tracks.push(t); SL.cleanSong(g); if (r[0]) t.notes = rewriteTrack(g, id, seed); n = t.notes.length; SL.cleanSong(g); }, { now: true });
    S.choose('track', id); if (r[0] && !n) ui.toast('This part is empty. Draw some notes in the grid');
  }
  function paintParts() {
    var g = song(), sig; if (!g) return; sig = g.id + JSON.stringify(g.tracks.map(function (t) { return [t.id, isKit(t)]; }));
    if (sig !== tidy.rows) { tidy.rows = sig; parts = {}; ui.fill(V.rows, g.tracks.map(function (t) { return (parts[t.id] = rowOf(t)).el; })); }
    var now = track(); g.tracks.forEach(function (t) { var r = parts[t.id], k; if (r.label.textContent !== t.name) { r.label.textContent = t.name; r.sel.setAttribute('aria-label', 'Instrument of ' + t.name); [[r.mute, 'Mute '], [r.solo, 'Solo '], [r.idea, 'New idea for '], [r.gone, 'Remove ']].forEach(function (q) { q[0].setAttribute('aria-label', q[1] + t.name); }); } r.el.classList.toggle('picked', t === now); r.name.setAttribute('aria-pressed', t === now); r.sel.value = t.instrument; for (k in r.sliders) put(r.sliders[k], t[k]); r.mute.setAttribute('aria-pressed', !!t.muted); r.solo.setAttribute('aria-pressed', solo === t.id); r.idea.disabled = !t.role; r.state.textContent = t.own ? 'Edited by you' : t.notes.length + ' notes'; });
    V.none.hidden = g.tracks.length > 0; paintStage(); paintKnobs(); paintTension();
  }
  /* ---- the black stage: part tabs, then the grid ---- */
  function buildStage() {
    V.parts = h('div.mu-ptabs', { role: 'tablist', 'aria-label': 'Part shown in the grid' }); V.said = h('div.mu-said', { 'aria-live': 'polite' });
    V.own = h('div.mu-own', h('span', 'Edited by you'), V.again = ui.button('Let the style write it again', { tip: 'Drops your notes and follows the style and sliders again. Undo brings yours back', on: function () { var t = track(); apply('Let the style write ' + t.name, 'mu:again' + dice(), function (g) { var q = part(g, t.id), seed = q.seed || g.seed; q.own = false; if (g.style) rewrite(g); q = part(g, t.id); if (q && (q.added || !q.notes.length)) q.notes = rewriteTrack(g, q.id, seed); SL.cleanSong(g); }); } }));
    grid = ui.noteGrid({ song: song, track: track, hear: hear, seek: seek, start: function () { return from; }, beat: beat, toggle: function () { if (S.playing) S.pause(); else play(); }, say: function (t) { V.said.textContent = t; }, edit: function (label, fn, key) { var id = track().id; S.change(label, function () { var t = part(song(), id); fn(t); t.own = true; }, { key: key ? 'mu:' + id + ':' + key : null, what: 'music', from: 'notes' }); soon('warm', 60, function () { if (song()) warm(song()); }); } }); V.grid = grid;
    return h('section.stage.mu-stage', { 'aria-label': 'Notes' }, h('div.mu-bar', V.parts, V.own), grid.el, V.said);
  }
  function paintStage() {
    var g = song(), t = track(), sig = JSON.stringify([g.id, g.tracks.map(function (q) { return [q.id, q.name, !!q.own]; }), t && t.id]);
    if (sig !== tidy.tabs) { tidy.tabs = sig; V.ptabs = {}; lamps = {}; ui.fill(V.parts, g.tracks.map(function (q) { lamps[q.id] = h('i.mu-lamp'); return V.ptabs[q.id] = h('button', { type: 'button', role: 'tab', 'aria-selected': q === t ? 'true' : 'false', tip: SL.INSTRUMENTS[q.instrument].name + (q.own ? '. Edited by you' : ''), onclick: function () { S.choose('track', q.id); } }, lamps[q.id], h('span', q.name), h('small')); })); }
    V.own.hidden = !(t && t.own); V.again.hidden = !(t && t.own && (t.added ? t.role && g.style : g.style));
  }
  /* ---- the picked part: name, every instrument, its knobs ---- */
  function buildSound() { V.title = h('h2', 'Sound'); V.part = ui.text({ label: 'Part name', tip: 'Type a new name for this part' }, '', function (v) { var t = track(); if (t && v) { S.change('Rename part', function () { var q = track(); q.name = v; touch(q, 'name'); }, { key: 'mu:pname', what: 'music' }); } }); V.chips = h('div.mu-chips'); V.knobs = h('div.knobs.mu-knobs'); return V.sound = h('section.box.mu-sound', h('div.mu-head', V.title), h('div.mu-soundgrid', h('div.mu-left', V.part, h('h3', V.kname = document.createTextNode('')), V.knobs), V.chips)); }
  function paintKnobs() {
    var t = track(), sig, m, g; V.sound.hidden = !t; if (!t) return; m = SL.INSTRUMENTS[t.instrument]; V.title.textContent = 'Sound of ' + t.name; V.part.set(t.name); sig = song().id + t.id + '|' + t.instrument;
    if (sig !== tidy.knobs) {
      tidy.knobs = sig; V.k = {}; V.kname.data = m.name; g = instruments(isKit(t));
      ui.fill(V.chips, Object.keys(g).map(function (n) { return h('div.mu-chipset', h('h3', n), h('div.choice', { role: 'radiogroup', 'aria-label': n }, g[n].map(function (q) { return h('button', { type: 'button', role: 'radio', 'aria-checked': q.id === t.instrument ? 'true' : 'false', tip: q.tip, onclick: function () { setInstrument(t.id, q.id); if (!sounding()) { S.prime(); soon('try', 60, tryIt); } } }, q.name); }))); }));
      ui.fill(V.knobs, Object.keys(m.settings).map(function (k) { var d = m.settings[k]; return V.k[k] = ui.control(d, t.settings[k], function (v, end) { if (end && !sounding()) S.prime(); soon('knob:' + k, end ? 0 : 100, function () { apply(d.label, 'mu:' + t.id + ':set:' + k, function (g) { var q = part(g, t.id); q.settings[k] = v; touch(q, 'settings'); }); if (end && !sounding()) tryIt(); }); }, true); }));
      if (!Object.keys(m.settings).length) V.knobs.appendChild(h('p.note', 'This one has no settings.'));
    } else for (g in V.k) if (!timers['knob:' + g]) put(V.k[g], t.settings[g]);
  }
  /* Lets you hear an instrument after changing it while nothing plays: its first note, or a middle one. */
  function tryIt() { var t = track(); if (t) hear(t.notes[0] || { t: 0, d: .5, p: isKit(t) ? SL.INSTRUMENTS[t.instrument].rows[0].id : 60, v: .8 }); }

  function paint() {
    if (!root) return; var g = song(), t; if (!g && S.project.songs[0]) { S.pick.song = S.project.songs[0].id; g = song(); }
    paintSongs(); V.main.classList.toggle('none', !g); V.empty.hidden = !!g; [V.meta, V.trans, V.stage, V.shapeBox, V.partBox, V.sound].forEach(function (e) { e.hidden = !g; }); Object.keys(V.styles).forEach(function (k) { V.styles[k].setAttribute('aria-pressed', !!g && g.style === k); }); if (!g) return;
    t = track(); if (t && S.pick.track !== t.id) S.pick.track = t.id; if (from >= g.bars * g.beats) from = 0; if (solo && !part(g, solo)) solo = null;
    V.name.set(g.name); var on = S.project.song === g.id; V.scene.setAttribute('aria-pressed', on); V.scene.lastChild.textContent = on ? 'Plays in the scene' : 'Play this in the scene'; paintShape(); paintParts(); paintPlay(); grid.refresh();
  }
  function build(el) {
    V.main = h('div.mu-main', buildTop(), V.empty = h('div.empty.mu-empty', h('h2', 'No songs yet'), h('p', 'Tap a style to hear a new song at once.')), V.shapeBox = buildShape(), V.stage = buildStage(), V.partBox = buildParts(), buildSound()); el.appendChild(root = h('div.mu', buildStyles(), V.main)); paint();
  }
  S.on('project', function (e) { if (!root || ['all', 'music', 'project'].indexOf(e.what) < 0) return; if (open()) paint(); else tidy.old = true; });
  S.on('pick', function (k) { if (!root || (k !== 'song' && k !== 'track' && k !== 'all')) return; if (k === 'song') { from = 0; solo = null; if (S.playing === 'music') { if (song()) { S.live.music(S.pick.song); warm(song()); } else S.pause(); } } if (open()) paint(); else tidy.old = true; });
  /* The top bar plays the scene's own song. Only this area plays the open one. */
  S.on('playing', function (p) { if (p === 'music' && S.tab === 'music') S.live.music(S.pick.song || undefined); else if (p) S.live.music(undefined); paintPlay(); if (p) run(); });
  S.on('light', function () { if (S.playing === 'music') S.live.music(S.pick.song || undefined); });
  document.addEventListener('visibilitychange', run);
  S.addTab({ id: 'music', label: 'Music', tip: 'Pick a style, shape it, place notes', side: false, build: build, show: function () { if (tidy.old) tidy.old = false; paint(); paintTension(); run(); }, hide: function () { } });
  S.music = { grid: function () { return grid; }, play: play, beat: beat, from: function () { return from; } };
})();
