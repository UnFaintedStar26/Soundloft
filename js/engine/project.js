/* The project: one plain JSON object that holds everything. The studio edits it, the live player plays it, agents can write it. */
Soundloft.define('project', function (SL) {
  /* Things the outside world can change while sound plays. kind 'level' is 0 to 1. */
  SL.DRIVERS = {
    rain: { label: 'Rain', tip: 'From dry to a downpour', kind: 'level', value: 0, group: 'Weather' },
    wind: { label: 'Wind', tip: 'From still air to a gale', kind: 'level', value: .2, group: 'Weather' },
    storm: { label: 'Storm', tip: 'Thunder and heavy skies', kind: 'level', value: 0, group: 'Weather' },
    snow: { label: 'Snow', tip: 'From clear to thick snowfall', kind: 'level', value: 0, group: 'Weather' },
    time: { label: 'Time of day', tip: 'The hour on a 24 hour clock', kind: 'time', value: 12, group: 'Time', options: [['night', 'Night'], ['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk']] },
    place: { label: 'Place', tip: 'The kind of space you are in. It changes the echo', kind: 'choice', value: 'open', group: 'Place' },
    surface: { label: 'Ground', tip: 'What you walk on. It picks the footstep sound', kind: 'choice', value: 'grass', group: 'Footsteps' },
    speed: { label: 'Walking speed', tip: 'Standing still, walking or running', kind: 'level', value: 0, group: 'Footsteps' },
    tension: { label: 'Tension', tip: 'From calm to danger. Music parts can join as it rises', kind: 'level', value: .3, group: 'Mood' },
  };
  /* echo = how much, seconds = how long, damp = how soft, tone = 1 open to 0 muffled for everything you hear there. */
  SL.PLACES = {
    open: { name: 'Open field', echo: .05, seconds: .7, damp: .6, tone: 1 }, forest: { name: 'Forest', echo: .16, seconds: 1.1, damp: .72, tone: 1 }, town: { name: 'Town street', echo: .22, seconds: .9, damp: .35, tone: 1 },
    room: { name: 'Small room', echo: .28, seconds: .45, damp: .5, tone: 1 }, hall: { name: 'Great hall', echo: .5, seconds: 2.8, damp: .35, tone: 1 }, cave: { name: 'Cave', echo: .65, seconds: 3.6, damp: .5, tone: .92 },
    tunnel: { name: 'Tunnel', echo: .6, seconds: 1.7, damp: .2, tone: .95 }, water: { name: 'Underwater', echo: .5, seconds: 2, damp: .85, tone: .32 }, snowfield: { name: 'Snowfield', echo: .02, seconds: .3, damp: .85, tone: .88 },
  };
  SL.SURFACES = { grass: 'Grass', dirt: 'Dirt', stone: 'Stone', wood: 'Wood', snow: 'Snow', sand: 'Sand', gravel: 'Gravel', leaves: 'Dry leaves', metal: 'Metal', water: 'Shallow water', mud: 'Mud' };
  SL.WEATHERS = { clear: { name: 'Clear', rain: 0, wind: .1, storm: 0, snow: 0 }, breezy: { name: 'Breezy', rain: 0, wind: .5, storm: 0, snow: 0 }, drizzle: { name: 'Drizzle', rain: .35, wind: .25, storm: 0, snow: 0 }, downpour: { name: 'Downpour', rain: 1, wind: .5, storm: .2, snow: 0 }, storm: { name: 'Thunderstorm', rain: .9, wind: .85, storm: 1, snow: 0 }, snow: { name: 'Snowfall', rain: 0, wind: .3, storm: 0, snow: .7 }, blizzard: { name: 'Blizzard', rain: 0, wind: 1, storm: 0, snow: 1 } };

  /* What a link can change, and on what. */
  SL.CHANGES = {
    volume: { label: 'Volume', tip: 'Louder or quieter', min: 0, max: 2 }, pitch: { label: 'Pitch', tip: 'Higher or lower', min: .5, max: 2 }, tone: { label: 'Brightness', tip: 'Muffled or clear', min: 0, max: 1 },
    space: { label: 'Echo', tip: 'Dry or full of echo', min: 0, max: 3 }, tempo: { label: 'Music speed', tip: 'Slower or faster music', min: .5, max: 1.6, musicOnly: true },
  };

  SL.emptyProject = function (name) {
    return { soundloft: 1, name: name || 'My soundscape', volume: .8, sounds: [], songs: [], song: null, musicVolume: .7,
      map: { size: 60, items: [], zones: [], listener: { x: 0, y: 0, facing: 0 } },
      drivers: {}, custom: [], links: [], steps: { on: true, volume: .7, surfaces: {} }, followZones: true };
  };
  /* sounds: recipe {id, name, maker, settings, seed, finish} or file {id, name, kind:'file', loop, finish, audio: key of the samples, seconds}
     map item: {id, sound, name, x, y (meters, y grows downward on the map), volume, near, far, everywhere, mode: 'loop' | 'repeat' | 'once', every: [min, max] seconds, muted}
     zone: {id, name, shape: 'circle' | 'box', x, y (center), r | w, h, place, surface}   place or surface null = leave as is
     link: {id, on, when: driver id or 'distance', change: volume|pitch|tone|space|tempo|play|song, target: {kind: 'item'|'track'|'music'|'steps'|'all'|'sound', id},
            from, to (part of the driver that counts, 0 to 1), low, high (multiplier at each end), levels: {night: 1, ...} (for time, place, ground), smooth (seconds),
            above (for play: starts the sound when the driver passes this), is (for play on a choice), songs: {cave: songId} (for song)} */
  SL.cleanProject = function (p) {
    var e = SL.emptyProject(), k, ids = {};
    if (!p || typeof p !== 'object') throw new Error('This is not a Soundloft project');
    if (p.soundloft > 1) throw new Error('This project was made with a newer Soundloft');
    for (k in e) if (p[k] === undefined || (e[k] && typeof e[k] === 'object' && (typeof p[k] !== 'object' || !p[k] || Array.isArray(p[k]) !== Array.isArray(e[k])))) p[k] = e[k];
    for (k in e.map) if (p.map[k] === undefined) p.map[k] = e.map[k];
    for (k in e.steps) if (p.steps[k] === undefined) p.steps[k] = e.steps[k];
    p.volume = SL.clamp(p.volume, 0, 1); p.musicVolume = SL.clamp(p.musicVolume, 0, 1.5); p.map.size = SL.clamp(p.map.size, 10, 1000);
    p.map.listener = { x: +p.map.listener.x || 0, y: +p.map.listener.y || 0, facing: +p.map.listener.facing || 0 };
    p.sounds = p.sounds.filter(function (s) { return s && s.id && (s.kind === 'file' || SL.MAKERS[s.maker]); });
    p.sounds.forEach(function (s) { ids[s.id] = 1; s.finish = s.finish || {}; if (s.kind !== 'file') { s.settings = SL.cleanSettings(SL.MAKERS[s.maker].settings, s.settings); s.seed = s.seed || 1; } });
    p.songs = p.songs.filter(Boolean).map(SL.cleanSong);
    if (p.song && !p.songs.some(function (g) { return g.id === p.song; })) p.song = p.songs[0] ? p.songs[0].id : null;
    p.map.items = p.map.items.filter(function (i) { return i && ids[i.sound]; }).map(function (i) {
      var snd = p.sounds.find(function (s) { return s.id === i.sound; });
      i.id = i.id || SL.uid('i'); i.name = i.name || snd.name; i.x = +i.x || 0; i.y = +i.y || 0; i.volume = i.volume === undefined ? 1 : SL.clamp(i.volume, 0, 1.5); i.near = SL.clamp(i.near === undefined ? 2 : i.near, 0, 500); i.far = Math.max(i.near + .5, SL.clamp(i.far === undefined ? 20 : i.far, 1, 1000));
      if (['loop', 'repeat', 'once'].indexOf(i.mode) < 0) i.mode = SL.isLoop(snd) ? 'loop' : 'repeat';
      if (!Array.isArray(i.every)) i.every = [3, 8]; i.every = [SL.clamp(i.every[0], .1, 600), SL.clamp(i.every[1], .1, 600)]; if (i.every[1] < i.every[0]) i.every.reverse(); return i;
    });
    p.custom = p.custom.filter(function (c) { return c && c.id; }).map(function (c) { return { id: c.id, name: c.name || c.id, value: SL.clamp(c.value || 0, 0, 1) }; });
    p.links = p.links.filter(function (l) { return l && l.when && l.change && l.target; }).map(function (l) { l.id = l.id || SL.uid('l'); l.on = l.on !== false; return l; });
    return p;
  };
  /* Night 0, dawn 6, day 13, dusk 19: any hour becomes a blend of two of them. */
  SL.timeBlend = function (h) {
    var a = [[0, 'night'], [4.5, 'night'], [6.5, 'dawn'], [9, 'day'], [17, 'day'], [19.5, 'dusk'], [22, 'night'], [24, 'night']], i, f, o = { night: 0, dawn: 0, day: 0, dusk: 0 }; h = ((h % 24) + 24) % 24;
    for (i = 0; i < a.length - 1; i++) if (h >= a[i][0] && h <= a[i + 1][0]) { f = (h - a[i][0]) / (a[i + 1][0] - a[i][0]); o[a[i][1]] += 1 - f; o[a[i + 1][1]] += f; break; }
    return o;
  };
  /* The number a link gives right now. values = driver values, distance 0 (close) to 1 (at the edge of hearing). */
  SL.linkValue = function (l, values, distance) {
    var b, k, sum = 0, v = l.when === 'distance' ? distance : values[l.when], f, lv = l.levels || {};
    if (l.when === 'time') { b = SL.timeBlend(v); for (k in b) sum += b[k] * (lv[k] === undefined ? 1 : +lv[k]); return sum; }
    if (typeof v === 'string') return lv[v] === undefined ? (lv.other === undefined ? 1 : +lv.other) : +lv[v];
    f = SL.clamp(((v || 0) - (l.from || 0)) / Math.max(.001, (l.to === undefined ? 1 : l.to) - (l.from || 0)), 0, 1);
    return SL.lerp(l.low === undefined ? 0 : +l.low, l.high === undefined ? 1 : +l.high, f);
  };
  /* How loud something is at a distance: full until near, silent at far, smooth between. */
  SL.falloff = function (d, near, far) { if (d <= near) return 1; if (d >= far) return 0; var f = 1 - (d - near) / (far - near); return f * f * (1.6 - .6 * f); };
  SL.zoneAt = function (zones, x, y) {
    var out = { place: null, surface: null, zone: null };
    zones.forEach(function (z) { var inside = z.shape === 'box' ? Math.abs(x - z.x) <= z.w / 2 && Math.abs(y - z.y) <= z.h / 2 : Math.hypot(x - z.x, y - z.y) <= z.r; if (inside) { if (z.place) out.place = z.place; if (z.surface) out.surface = z.surface; out.zone = z.id; } });
    return out;
  };
});
