/* Shared assets: one small wrapper file that Paintloop, Propbench and Soundloft all understand (kind sound, music or soundscape here).
   Every opened file is treated as untrusted: it is copied field by field into a fresh project, and anything odd is dropped or held in range. */
Soundloft.define('asset', function (SL) {
  var A = SL.asset = { VERSION: 1, KINDS: { sound: 'sound', music: 'music', soundscape: 'soundscape' }, WARN: 5e6, MAX: 25e6 };
  A.LIMITS = { sounds: 500, songs: 60, items: 500, zones: 200, links: 300, custom: 60, tracks: 24, notes: 4000, unique: 400, recordings: 60, seconds: 180, depth: 40, values: 600000 };
  var L = A.LIMITS, own = Object.prototype.hasOwnProperty;
  function has(o, k) { return typeof k === 'string' && own.call(o, k); }
  function safe(k) { return typeof k === 'string' && /^[\w][\w .:-]{0,79}$/.test(k) && !(k in {}); }
  function text(v, max, fallback) { v = typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max || 60) : ''; return v || fallback || ''; }
  function num(v, a, b, d) { return typeof v === 'number' && isFinite(v) ? SL.clamp(v, a, b) : d; }
  function list(v, max, what) { if (!Array.isArray(v)) return []; if (v.length > max) throw new Error('This file has more than ' + max + ' ' + what + ', so it was not opened'); return v.filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); }); }
  function put(o, k, v) { if (v !== undefined) o[k] = v; }

  /* A copy of plain data without tricks: no odd keys, not too deep, not too much of it. */
  A.copy = function (v) {
    var left = L.values;
    function go(x, d) {
      var o, k; if (--left < 0) throw new Error('This file holds too much to open safely'); if (d > L.depth) throw new Error('This file is built too deep to open safely');
      if (x === null || typeof x === 'string' || typeof x === 'boolean') return x; if (typeof x === 'number') return isFinite(x) ? x : 0;
      if (Array.isArray(x)) return x.map(function (y) { return go(y, d + 1); }); if (typeof x !== 'object') return null;
      o = {}; for (k in x) if (own.call(x, k) && !(k in o) && k !== '__proto__') o[k] = go(x[k], d + 1); return o;
    }
    return go(v, 0);
  };

  /* Builds a fresh project from one that may come from anywhere. Throws a plain message when it can not be used. */
  A.strict = function (raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.soundloft) throw new Error('This is not a Soundloft project');
    if (!(raw.soundloft <= 1)) throw new Error('This project was made with a newer Soundloft');
    var p = SL.emptyProject(text(raw.name, 60, 'My soundscape')), ids = {}, map = raw.map && typeof raw.map === 'object' ? raw.map : {}, steps = raw.steps && typeof raw.steps === 'object' ? raw.steps : {}, rec = raw.recordings && typeof raw.recordings === 'object' ? raw.recordings : {}, used = {}, n = 0;
    /* ids are only used as they are when they are harmless and new. Otherwise they get a fresh one, and what pointed at them follows. */
    function id(kind, v) { var s = ids[kind] || (ids[kind] = { map: {}, taken: {} }), k = String(v), nu = safe(k) && !has(s.taken, k) ? k : SL.uid(kind.slice(0, 2)); if (!has(s.map, 'i' + k)) s.map['i' + k] = nu; s.taken[nu] = 1; return nu; }
    function ref(kind, v) { var s = ids[kind]; return s && has(s.map, 'i' + v) ? s.map['i' + v] : null; }
    function finish(f) { var o = {}, c = SL.cleanSettings(SL.FINISH, f && typeof f === 'object' ? f : {}), k; for (k in c) if (f && has(f, k)) o[k] = c[k]; return o; }
    function source(s, to) { if (s.source && typeof s.source === 'object') to.source = { from: text(s.source.from, 200), licence: text(s.source.licence, 200) }; if (safe(s.assetId)) to.assetId = s.assetId; }

    p.volume = num(raw.volume, 0, 1, .8); p.musicVolume = num(raw.musicVolume, 0, 1.5, .7); p.followZones = raw.followZones !== false; if (safe(raw.assetId)) p.assetId = raw.assetId;
    list(raw.sounds, L.sounds, 'sounds').forEach(function (s) {
      var o, m; if (s.kind === 'file') { if (typeof s.audio !== 'string' || !safe(s.audio)) return; used[s.audio] = 1; o = { id: id('sound', s.id), name: text(s.name, 60, 'Recording'), kind: 'file', audio: s.audio, seconds: num(s.seconds, 0, L.seconds, 0), loop: !!s.loop, finish: finish(s.finish) }; }
      else { if (!has(SL.MAKERS, s.maker)) return; m = SL.MAKERS[s.maker]; o = { id: id('sound', s.id), name: text(s.name, 60, m.name), maker: s.maker, settings: SL.cleanSettings(m.settings, s.settings && typeof s.settings === 'object' ? s.settings : {}), seed: Math.round(num(s.seed, -2e9, 2e9, 1)) || 1, finish: finish(s.finish) }; if (safe(s.from)) o.from = s.from; }
      source(s, o); p.sounds.push(o);
    });
    list(raw.songs, L.songs, 'songs').forEach(function (g) {
      var o = { id: id('song', g.id), name: text(g.name, 60, 'Song'), seed: Math.round(num(g.seed, -2e9, 2e9, 1)) || 1, bpm: num(g.bpm, 30, 240, 100), bars: Math.round(num(g.bars, 1, 64, 4)), beats: Math.round(num(g.beats, 2, 12, 4)), key: Math.round(num(g.key, 0, 11, 0)), scale: has(SL.SCALES, g.scale) ? g.scale : 'minor', swing: num(g.swing, 0, .6, 0), volume: num(g.volume, 0, 1.5, 1) }, seen = {}, count = 0, tracks = { map: {}, taken: {} }, k;
      if (safe(g.style)) o.style = g.style; if (typeof g.chords === 'string') o.chords = text(g.chords, 200); put(o, 'roll', num(g.roll, 0, 1000)); source(g, o);
      if (g.sliders && typeof g.sliders === 'object') { o.sliders = {}; Object.keys(g.sliders).slice(0, 20).forEach(function (k) { if (safe(k) && typeof g.sliders[k] === 'number') o.sliders[k] = num(g.sliders[k], 0, 1, .5); }); }
      ids['track:' + o.id] = tracks;
      o.tracks = list(g.tracks, L.tracks, 'parts in one song').filter(function (t) { return has(SL.INSTRUMENTS, t.instrument); }).map(function (t) {
        var m = SL.INSTRUMENTS[t.instrument], c = SL.cleanSettings(SL.TRACK, t), r = { id: id('track:' + o.id, t.id), name: text(t.name, 60, m.name), instrument: t.instrument, settings: SL.cleanSettings(m.settings, t.settings && typeof t.settings === 'object' ? t.settings : {}), muted: !!t.muted };
        for (k in c) r[k] = c[k]; if (safe(t.role)) r.role = t.role; if (t.own) r.own = true; if (Array.isArray(t.changed)) r.changed = t.changed.filter(safe).slice(0, 12);
        r.notes = list(t.notes, L.notes, 'notes in one part').map(function (x) { return { t: num(x.t, 0, 768, 0), d: num(x.d, .02, 64, .25), p: x.p, v: num(x.v, .05, 1, .8) }; }).filter(function (x) { return m.rows ? m.rows.some(function (y) { return y.id === x.p; }) : typeof x.p === 'number' && x.p >= 0 && x.p <= 127 && (x.p = Math.round(x.p), true); });
        r.notes.forEach(function (x) { var k = SL.noteKey(r, x, o.bpm).key; if (!has(seen, k)) { seen[k] = 1; count++; } }); return r;
      });
      if (count > L.unique) throw new Error('A song in this file needs too many different notes to play safely');
      p.songs.push(o);
    });
    p.song = ref('song', raw.song) || (p.songs[0] ? p.songs[0].id : null); if (raw.song === null) p.song = null;
    p.map.size = num(map.size, 10, 1000, 60); var me = map.listener && typeof map.listener === 'object' ? map.listener : {}; p.map.listener = { x: num(me.x, -2000, 2000, 0), y: num(me.y, -2000, 2000, 0), facing: num(me.facing, -3600, 3600, 0) };
    list(map.items, L.items, 'spots on the map').forEach(function (i) {
      var s = ref('sound', i.sound); if (!s) return; var o = { id: id('item', i.id), sound: s, name: text(i.name, 60), x: num(i.x, -2000, 2000, 0), y: num(i.y, -2000, 2000, 0), volume: num(i.volume, 0, 1.5, 1), near: num(i.near, 0, 500, 2), far: num(i.far, 1, 1000, 20), everywhere: !!i.everywhere, muted: !!i.muted };
      if (['loop', 'repeat', 'once'].indexOf(i.mode) >= 0) o.mode = i.mode; if (Array.isArray(i.every)) o.every = [num(i.every[0], .1, 600, 3), num(i.every[1], .1, 600, 8)]; p.map.items.push(o);
    });
    list(map.zones, L.zones, 'areas').forEach(function (z) { p.map.zones.push({ id: id('zone', z.id), name: text(z.name, 60, 'Area'), shape: z.shape === 'box' ? 'box' : 'circle', x: num(z.x, -2000, 2000, 0), y: num(z.y, -2000, 2000, 0), r: num(z.r, .5, 1000, 5), w: num(z.w, .5, 2000, 10), h: num(z.h, .5, 2000, 10), place: has(SL.PLACES, z.place) ? z.place : null, surface: has(SL.SURFACES, z.surface) ? z.surface : null }); });
    list(raw.custom, L.custom, 'controls').forEach(function (c) { var k = has(SL.DRIVERS, c.id) || c.id === 'weather' || c.id === 'distance' ? 'own ' + c.id : c.id, nu = id('custom', k); ids.custom.map['i' + c.id] = nu; p.custom.push({ id: nu, name: text(c.name, 60, 'Control'), value: num(c.value, 0, 1, 0) }); });
    var dr = raw.drivers && typeof raw.drivers === 'object' ? raw.drivers : {}, k, d; for (k in SL.DRIVERS) if (has(dr, k)) { d = SL.DRIVERS[k]; if (k === 'place') { if (has(SL.PLACES, dr[k])) p.drivers[k] = dr[k]; } else if (k === 'surface') { if (has(SL.SURFACES, dr[k])) p.drivers[k] = dr[k]; } else put(p.drivers, k, num(dr[k], 0, k === 'time' ? 24 : 1)); }
    p.steps.on = steps.on !== false; p.steps.volume = num(steps.volume, 0, 1.5, .7); if (steps.surfaces && typeof steps.surfaces === 'object') for (k in SL.SURFACES) if (has(steps.surfaces, k) && (d = ref('sound', steps.surfaces[k]))) p.steps.surfaces[k] = d;
    list(raw.links, L.links, 'links').forEach(function (l) {
      var o = { id: id('link', l.id), on: l.on !== false }, g = l.target && typeof l.target === 'object' ? l.target : {}, t = { kind: g.kind }, any = l.when === 'distance' || has(SL.DRIVERS, l.when) ? l.when : ref('custom', l.when), opts = l.when === 'time' ? { night: 1, dawn: 1, day: 1, dusk: 1 } : l.when === 'place' ? SL.PLACES : l.when === 'surface' ? SL.SURFACES : { low: 1, high: 1 };
      if (!any || !(has(SL.CHANGES, l.change) || l.change === 'play' || l.change === 'song') || ['item', 'track', 'music', 'steps', 'all', 'sound'].indexOf(g.kind) < 0) return;
      if (g.id !== undefined && g.id !== null) { if (g.kind === 'track') p.songs.some(function (s) { return t.id = ref('track:' + s.id, g.id); }); else if (g.kind === 'item' || g.kind === 'sound') t.id = ref(g.kind, g.id); if (!t.id) { if (g.kind === 'item' || g.kind === 'track' || g.kind === 'sound') return; delete t.id; } }
      o.when = any; o.change = l.change; o.target = t; put(o, 'from', num(l.from, 0, 1)); put(o, 'to', num(l.to, 0, 1)); put(o, 'low', num(l.low, 0, 3)); put(o, 'high', num(l.high, 0, 3)); put(o, 'smooth', num(l.smooth, 0, 30)); put(o, 'above', num(l.above, 0, 1)); if (has(opts, l.is)) o.is = l.is;
      if (l.levels && typeof l.levels === 'object') { o.levels = {}; for (var a in opts) if (has(l.levels, a)) put(o.levels, a, num(l.levels[a], 0, 3)); if (has(l.levels, 'other')) put(o.levels, 'other', num(l.levels.other, 0, 3)); }
      if (l.songs && typeof l.songs === 'object') { o.songs = {}; for (var b in opts) if (has(l.songs, b) && ref('song', l.songs[b])) o.songs[b] = ref('song', l.songs[b]); }
      p.links.push(o);
    });
    for (k in used) if (has(rec, k) && typeof rec[k] === 'string') { if (++n > L.recordings) throw new Error('This file has more than ' + L.recordings + ' recordings, so it was not opened'); (p.recordings = p.recordings || {})[k] = rec[k]; }
    if (raw.shared && typeof raw.shared === 'object') { p.shared = {}; Object.keys(raw.shared).slice(0, 300).forEach(function (k) { if (safe(k)) p.shared[k] = A.copy(raw.shared[k]); }); }
    return SL.cleanProject(p);
  };

  /* Wraps a Soundloft project. o: {id, name, licence: [...], extra: fields from an earlier open that must be passed on} */
  A.wrap = function (kind, project, o) {
    o = o || {}; var f = { asset: 1, kind: kind, id: o.id || SL.uid('asset-') + Math.random().toString(36).slice(2, 10), name: text(o.name || project.name, 60, 'Sound'), from: { studio: 'soundloft', version: SL.version }, data: project }, k, x = o.extra || {};
    if (kind === 'soundscape') f.size = [project.map.size, 0, project.map.size]; if (o.licence && o.licence.length) f.licence = o.licence; if (o.preview) f.preview = o.preview; f.cost = { voices: A.cost(project).voices };
    for (k in x) if (!has(f, k)) f[k] = x[k]; return f;
  };
  /* What it takes to play: voices = the most that can sound at once, samples = seconds of sound held in memory (about), notes = different notes to make. */
  A.cost = function (p) {
    var seen = {}, top = 0, notes = 0; p.songs.forEach(function (g) { var e = []; g.tracks.forEach(function (t) { t.notes.forEach(function (n) { var k = SL.noteKey(t, n, g.bpm).key; if (!has(seen, k)) { seen[k] = 1; notes++; } e.push([n.t, 1], [n.t + n.d, -1]); }); }); e.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var c = 0; e.forEach(function (x) { c += x[1]; top = Math.max(top, c); }); });
    return { voices: Math.max(p.map.items.length, p.songs.length ? 0 : 1) + top + (Object.keys(p.steps.surfaces).length ? 2 : 0), sounds: p.sounds.length, notes: notes };
  };
  /* Opens a shared asset from text or an object. Returns {kind, id, name, project, licence, extra, big}. Throws a plain message when it can not be opened. */
  A.read = function (file) {
    var f = file, size = 0, p, extra = {}, k; if (typeof f === 'string') { size = f.length; if (size > A.MAX) throw new Error('This file is over 25 MB, which is too big to open safely'); try { f = JSON.parse(f); } catch (e) { throw new Error('This is not a shared asset file. It may be damaged'); } }
    if (!f || typeof f !== 'object' || Array.isArray(f) || f.asset === undefined) throw new Error('This is not a shared asset file');
    if (typeof f.asset === 'number' && f.asset > 1) throw new Error('This asset was made with a newer version, so it can not be opened here yet'); if (f.asset !== 1) throw new Error('This is not a shared asset file');
    if (!has(A.KINDS, f.kind)) throw new Error(f.kind === 'prop' ? 'This is a prop. Open it in Propbench. Soundloft opens sounds, music and soundscapes' : f.kind === 'scene' ? 'This is a scene. Open it in Paintloop. Soundloft opens sounds, music and soundscapes' : 'Soundloft can not use this kind of asset. It opens sounds, music and soundscapes');
    if (!f.from || typeof f.from !== 'object' || f.from.studio !== 'soundloft') throw new Error('This ' + A.KINDS[f.kind] + ' was made in another studio, and Soundloft can not read it');
    p = A.strict(f.data); if (f.kind === 'sound' && !p.sounds.length) throw new Error('There is no sound in this file that Soundloft can play'); if (f.kind === 'music' && !p.songs.length) throw new Error('There is no song in this file that Soundloft can play');
    for (k in f) if (own.call(f, k) && ['asset', 'kind', 'id', 'name', 'from', 'data', 'size', 'licence', 'cost', 'preview'].indexOf(k) < 0 && k !== '__proto__') extra[k] = A.copy(f[k]);
    if (typeof f.preview === 'string' && f.preview.length < 400000 && /^data:image\/(png|webp);base64,[A-Za-z0-9+\/=]+$/.test(f.preview)) extra.preview = f.preview;
    return { kind: f.kind, id: safe(f.id) ? f.id : SL.uid('asset-'), name: text(f.name, 60, p.name), project: p, licence: list(f.licence, 300, 'license notes').map(function (l) { return { file: text(l.file, 60), from: text(l.from, 200), licence: text(l.licence, 200) }; }), extra: extra, cost: A.cost(p), big: size > A.WARN };
  };

  /* World signals in their shared units, turned into what the live player listens to. */
  A.signals = function (s) {
    var o = {}, k, v; for (k in s) { v = s[k]; if (k === 'speed') { v = Math.max(0, +v || 0); o.speed = v <= 1.4 ? v / 1.4 * .5 : Math.min(1, .5 + (v - 1.4) / 3.6 * .5); } else if (k === 'place') o.place = A.place(v); else if (k === 'surface') { if (has(SL.SURFACES, v)) o.surface = v; } else if (k !== 'distance' && k !== 'listener') o[k] = v; } return o;
  };
  /* Any place name to the nearest one Soundloft has an echo for. */
  A.place = function (name) {
    var n = String(name).toLowerCase(), k, w = { cave: 'cave|cavern|mine|grotto', tunnel: 'tunnel|pipe|sewer|corridor', hall: 'hall|church|temple|castle|hangar|station', room: 'room|house|shop|cabin|indoor|inside|home|office', water: 'water|reef|sea floor|ocean floor|lake bed', snowfield: 'snow|ice|arctic', forest: 'forest|wood|jungle|garden', town: 'town|city|street|village|alley' }; if (has(SL.PLACES, n)) return n;
    for (k in w) if (new RegExp(w[k]).test(n)) return k; return 'open';
  };
});
