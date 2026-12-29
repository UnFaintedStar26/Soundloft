/* The studio's memory: the open project, undo, what is picked, and the live player. Every panel reads and changes things through here. */
(function () {
  var SL = window.Soundloft, ui = SL.ui, S = SL.studio = { project: SL.emptyProject(), files: {}, tab: 'make', pick: { sound: null, item: null, zone: null, link: null, song: null, track: null }, tabs: [] }, ears = {}, past = [], future = [], lastKey = null, lastAt = 0;
  S.on = function (names, fn) { names.split(' ').forEach(function (n) { (ears[n] = ears[n] || []).push(fn); }); return function () { names.split(' ').forEach(function (n) { ears[n] = ears[n].filter(function (f) { return f !== fn; }); }); }; };
  S.emit = function (name, a) { (ears[name] || []).slice().forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); };

  /* The only way to change the project. S.change('Volume of Rain', p => { p.... }, {key: 'vol:' + id, quiet: true})
     key: changes with the same key within a second and a half become one undo step (use for dragging).
     what: a word saying what changed ('sounds', 'map', 'links', 'music', 'steps', 'project'), so panels only redraw when they must. */
  S.change = function (label, fn, o) {
    o = o || {}; var t = Date.now(), before = null;
    if (!(o.key && o.key === lastKey && t - lastAt < 1500)) before = JSON.stringify(S.project);
    fn(S.project); lastKey = o.key || null; lastAt = t;
    if (before) { past.push([label, before]); if (past.length > 80) past.shift(); }
    future = []; S.live.setProject(S.project); S.emit('project', { what: o.what || 'project', key: o.key, from: o.from }); S.emit('undo');
  };
  function swap(from, to, word) { if (!from.length) return; var e = from.pop(); to.push([e[0], JSON.stringify(S.project)]); lastKey = null; S.load(JSON.parse(e[1]), true); ui.toast(word + ': ' + e[0]); }
  S.undo = function () { swap(past, future, 'Undone'); }; S.redo = function () { swap(future, past, 'Done again'); };
  S.canUndo = function () { return past.length ? past[past.length - 1][0] : null; }; S.canRedo = function () { return future.length ? future[future.length - 1][0] : null; };
  /* Open a whole project (already parsed). */
  S.load = function (p, keepHistory) {
    p = SL.cleanProject(p); S.project = p; if (!keepHistory) { past = []; future = []; S.live.at = SL.clone(p.map.listener); S.live.values = {}; }
    var k = S.pick; if (!S.sound(k.sound)) k.sound = p.sounds[0] ? p.sounds[0].id : null; if (!p.map.items.some(function (i) { return i.id === k.item; })) k.item = null; if (!p.map.zones.some(function (z) { return z.id === k.zone; })) k.zone = null; if (!p.links.some(function (l) { return l.id === k.link; })) k.link = null; if (!S.song(k.song)) k.song = p.song || (p.songs[0] ? p.songs[0].id : null); var g = S.song(k.song); if (!g || !g.tracks.some(function (t) { return t.id === k.track; })) k.track = g && g.tracks[0] ? g.tracks[0].id : null;
    S.live.setProject(p); S.emit('project', { what: 'all' }); S.emit('pick', 'all'); S.emit('undo');
  };
  S.sound = function (id) { return S.project.sounds.find(function (s) { return s.id === id; }) || null; };
  S.item = function (id) { return S.project.map.items.find(function (s) { return s.id === id; }) || null; };
  S.song = function (id) { return S.project.songs.find(function (s) { return s.id === id; }) || null; };
  /* S.choose('sound', id) picks something. Panels listen for 'pick'. */
  S.choose = function (kind, id) { if (S.pick[kind] === id) return; S.pick[kind] = id; if (kind === 'song') { var g = S.song(id); S.pick.track = g && g.tracks[0] ? g.tracks[0].id : null; } S.emit('pick', kind); };
  S.freeName = function (name, list) { var n = name, i = 2; while (list.some(function (x) { return x.name === n; })) n = name + ' ' + i++; return n; };
  /* Puts a ready sound or recipe in the project and returns its id. An identical one already there is reused. */
  S.addSound = function (r, o) {
    o = o || {}; var same = !o.copy && r.kind !== 'file' && S.project.sounds.find(function (s) { return s.from && s.from === r.id; }); if (same) { if (o.pick !== false) S.choose('sound', same.id); return same.id; }
    var id = SL.uid('s'), n = SL.clone(r); if (SL.LIBRARY.some(function (l) { return l.id === r.id; })) n.from = r.id; if (o.copy) delete n.from; ['group', 'tags', 'tip'].forEach(function (k) { delete n[k]; }); n.id = id; n.name = S.freeName(r.name || 'New sound', S.project.sounds); n.finish = n.finish || {};
    if (n.kind !== 'file') n.settings = SL.cleanSettings(SL.MAKERS[n.maker].settings, n.settings);
    S.change('Add ' + n.name, function (p) { p.sounds.push(n); }, { what: 'sounds', key: o.key }); if (o.pick !== false) S.choose('sound', id); return id;
  };
  S.removeSound = function (id) { var s = S.sound(id); if (!s) return; S.change('Remove ' + s.name, function (p) { p.sounds = p.sounds.filter(function (x) { return x.id !== id; }); var gone = p.map.items.filter(function (i) { return i.sound === id; }).map(function (i) { return i.id; }); p.map.items = p.map.items.filter(function (i) { return i.sound !== id; }); p.links = p.links.filter(function (l) { return !(l.target.kind === 'sound' && l.target.id === id) && !(l.target.kind === 'item' && gone.indexOf(l.target.id) >= 0); }); Object.keys(p.steps.surfaces).forEach(function (k) { if (p.steps.surfaces[k] === id) delete p.steps.surfaces[k]; }); }, { what: 'sounds' }); S.choose('sound', S.project.sounds[0] ? S.project.sounds[0].id : null); };

  /* ---- playing ---- */
  /* S.live is the whole scene. S.hear(recipe) plays one sound on its own, even while the scene is off. Both share one output with one limiter. */
  S.live = new SL.Live(S.project, { files: S.files, light: false }); S.live.sceneOn = false; S.live.musicOn = false; S.playing = false;
  /* After a minute with nothing to hear the player goes to sleep and saves the battery. The next sound wakes it. */
  var used = 0, REST = 60000;
  S.idle = function () { var L = S.live, t = performance.now(); if (!L.running) return; if (S.playing || L.missing || L.player || L.voices.length || L.values.speed > .03) used = t; else if (t - used > REST) L.stop(); };
  setInterval(function () { S.idle(); }, 5000);
  /* Must be called from a tap. Turns the sound on without starting the scene. */
  S.wake = function () { used = performance.now(); return S.live.start().catch(function (e) { ui.toast('Sound could not start: ' + e.message, true); throw e; }); };
  /* For taps that only make a sound a moment later. Tablets let sound begin inside the tap itself, so this turns it on ahead of time. */
  S.prime = function () { S.wake().catch(function () { }); };
  S.hear = function (r, o) { return S.listen(r, o); };   // S.listen lives in sounds.js: only the newest call is ever heard
  S.hush = function () { if (S.live.running) S.live.stopSound('hear'); };
  /* part: 'all' (map and music), 'map', 'music' */
  S.play = function (part) { part = part || 'all'; return S.wake().then(function () { S.hush(); S.live.sceneOn = part !== 'music'; S.live.musicOn = part !== 'map'; S.playing = part; S.live.edges = {}; S.emit('playing', part); }); };
  S.pause = function () { S.live.sceneOn = false; S.live.musicOn = false; S.playing = false; S.live.set('speed', 0); S.hush(); S.emit('playing', false); };
  /* Lighter sound for slow tablets, or full quality. Keeps everything else as it was. */
  S.setLight = function (on) { var old = S.live, was = S.playing, awake = old.running; if (old.light === !!on) return; var n = new SL.Live(S.project, { files: S.files, light: !!on }); n.values = old.values; n.manual = old.manual; n.at = old.at; n.listeners = old.listeners; n.sceneOn = old.sceneOn; n.musicOn = old.musicOn; old.listeners = {}; old.close(); S.live = n; S.emit('light', !!on); if (awake) n.start(); if (was) S.play(was); };

  /* ---- tabs ----  S.addTab({id, label, tip, side: true if it shows the sounds list, build(el), show(), hide()}) */
  S.addTab = function (t) { S.tabs.push(t); };
  S.go = function (id) { if (S.tab === id && S.shown) return; var was = S.tabs.find(function (t) { return t.id === S.tab; }); if (S.shown && was && was.hide) was.hide(); S.tab = id; S.emit('tab', id); };
})();
