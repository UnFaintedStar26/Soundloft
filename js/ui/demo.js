/* Example projects, built from the library and the styles when they are opened. The first one is what a new person sees. */
(function () {
  'use strict';
  var SL = window.Soundloft, S = SL.studio;
  /* spots: [library id, x, y, near, far, more]. x = null means everywhere. Item ids are the library ids. */
  function build(o) {
    var p = SL.emptyProject(o.name), have = {};
    function use(id) { if (have[id]) return id; var r = SL.LIBRARY.find(function (l) { return l.id === id; }); if (!r) throw new Error('No library sound ' + id); have[id] = 1; p.sounds.push({ id: id, name: r.name, from: id, maker: r.maker, settings: SL.cleanSettings(SL.MAKERS[r.maker].settings, r.settings), seed: r.seed, finish: SL.clone(r.finish || {}) }); return id; }
    (o.spots || []).forEach(function (s) { var m = s[5] || {}, i = { id: m.id || s[0], sound: use(s[0]), name: m.name, x: s[1] || 0, y: s[2] || 0, near: s[3], far: s[4], everywhere: s[1] === null, mode: m.mode, every: m.every, volume: m.volume }; p.map.items.push(i); });
    (o.sounds || []).forEach(use); (o.grounds || []).forEach(function (g) { p.steps.surfaces[g] = use('step-' + g); });
    p.songs = (o.songs || []).map(function (s) { var g = SL.compose(s.style, { seed: s.seed || 1, sliders: s.sliders }); g.id = s.id; g.name = s.name; return g; }); p.song = o.songs ? o.songs[0].id : null;
    if (o.musicVolume) p.musicVolume = o.musicVolume;
    p.map.zones = o.zones || []; p.map.size = o.size || 60; p.drivers = o.drivers || {}; p.map.listener = o.start || { x: 0, y: 0, facing: 0 };
    p.links = (o.links || []).map(function (l, n) { l.id = 'link-' + (n + 1); if (l.smooth === undefined) l.smooth = .8; return l; });
    return SL.cleanProject(p);
  }
  function spot(id) { return { kind: 'item', id: id }; }
  function weather(l) { return l.concat([
    { when: 'rain', change: 'volume', target: spot('rain-light'), low: 0, high: 1.2 }, { when: 'wind', change: 'volume', target: spot('wind-trees'), low: .1, high: 1.4 }, { when: 'wind', change: 'pitch', target: spot('wind-trees'), low: .9, high: 1.2 },
    { when: 'storm', change: 'play', target: spot('thunder-close'), above: .5 }, { when: 'storm', change: 'volume', target: spot('thunder-far'), from: .2, to: .8, low: 0, high: 1.2 }]); }

  S.examples = [
    { name: 'Lakeside at dusk', tip: 'A camp by a lake with weather, a cave and calm music. Undo brings your project back', project: function () {
      return build({ name: 'Lakeside at dusk', size: 60, musicVolume: .5, drivers: { time: 19.5, wind: .3, tension: .4, surface: 'grass' }, start: { x: 0, y: 6, facing: 0 },
        spots: [['wind-trees', null, 0, 2, 20, { volume: .6 }], ['rain-light', null, 0, 2, 20, { volume: .8 }], ['campfire', 4, 1, 1.5, 14], ['waves-lake', -14, -2, 5, 26], ['owl', 12, -12, 3, 40, { mode: 'repeat', every: [7, 16] }], ['crickets-night', 9, 12, 3, 24, { volume: .7 }], ['birds-morning', 2, -16, 4, 34, { volume: .9 }], ['frogs-pond', -10, 12, 3, 24, { volume: .7 }], ['cave-drips', 21, -20, 3, 16], ['thunder-far', null, 0, 2, 20, { mode: 'repeat', every: [9, 20] }], ['thunder-close', null, 0, 2, 20, { mode: 'once' }]],
        zones: [{ id: 'cave', name: 'Cave', shape: 'circle', x: 21, y: -20, r: 7, place: 'cave', surface: 'stone' }, { id: 'jetty', name: 'Jetty', shape: 'box', x: -8, y: -2, w: 8, h: 4, place: null, surface: 'wood' }, { id: 'shore', name: 'Shallow water', shape: 'box', x: -20, y: -2, w: 14, h: 26, place: null, surface: 'water' }],
        grounds: ['grass', 'stone', 'wood', 'water'],
        links: weather([{ when: 'time', change: 'volume', target: spot('owl'), levels: { night: 1, dawn: .3, day: 0, dusk: .8 } }, { when: 'time', change: 'volume', target: spot('crickets-night'), levels: { night: 1, dawn: .2, day: 0, dusk: .8 } }, { when: 'time', change: 'volume', target: spot('birds-morning'), levels: { night: 0, dawn: 1, day: .8, dusk: .15 } }, { when: 'rain', change: 'volume', target: spot('campfire'), low: 1, high: .4 }, { when: 'time', change: 'tone', target: { kind: 'music' }, levels: { night: .7, dawn: .9, day: 1, dusk: .85 } }]),
        songs: [{ id: 'evening', name: 'Evening', style: 'calm-air', seed: 3 }] }); } },
    { name: 'Cave quest', tip: 'Drips, a portal and music that builds as tension rises. Undo brings your project back', project: function () {
      return build({ name: 'Cave quest', size: 50, drivers: { place: 'cave', surface: 'stone', wind: 0, tension: .2 }, start: { x: 0, y: 14, facing: 0 },
        spots: [['cave-air', null, 0, 2, 20, { volume: .6 }], ['cave-drips', -8, 4, 2, 18], ['stream', 12, 2, 3, 20], ['portal', 0, -16, 2, 18], ['torch', 4, 10, 1, 9], ['ghost-moan', -14, -12, 2, 24, { mode: 'repeat', every: [8, 18] }], ['growl-big', 14, -14, 3, 30, { mode: 'once' }], ['heartbeat', null, 0, 2, 20, { volume: .9 }]],
        zones: [{ id: 'pool', name: 'Pool', shape: 'circle', x: 12, y: 2, r: 5, place: null, surface: 'water' }, { id: 'hall', name: 'Portal hall', shape: 'circle', x: 0, y: -16, r: 7, place: 'hall', surface: 'metal' }], grounds: ['stone', 'water', 'metal'], sounds: ['chest-open', 'door-stone', 'key-found', 'secret-found'],
        links: [{ when: 'tension', change: 'volume', target: spot('heartbeat'), from: .5, to: 1, low: 0, high: 1.2 }, { when: 'tension', change: 'pitch', target: spot('heartbeat'), from: .5, to: 1, low: .9, high: 1.3 }, { when: 'tension', change: 'play', target: spot('growl-big'), above: .8 }, { when: 'tension', change: 'song', target: { kind: 'music' }, above: .75, songs: { low: 'dungeon', high: 'battle' } }, { when: 'distance', change: 'tone', target: spot('portal'), low: 1, high: .5 }],
        songs: [{ id: 'dungeon', name: 'Dungeon', style: 'dungeon', seed: 2 }, { id: 'battle', name: 'Battle', style: 'battle', seed: 4 }] }); } },
    { name: 'Stormy town', tip: 'Streets, a tavern and a clock, with weather you can turn up. Undo brings your project back', project: function () {
      return build({ name: 'Stormy town', size: 60, musicVolume: .55, drivers: { place: 'town', surface: 'stone', rain: .5, wind: .5, time: 21, tension: .4 },
        spots: [['wind-trees', null, 0, 2, 20, { volume: .6 }], ['rain-light', null, 0, 2, 20, { volume: .9 }], ['rain-roof', 10, -8, 4, 16, { volume: .8 }], ['tavern', 10, -8, 3, 20], ['fountain', -6, 4, 2, 18], ['bell-church', -18, -18, 6, 60, { mode: 'repeat', every: [14, 26] }], ['dog-bark', 18, 14, 2, 36, { mode: 'repeat', every: [9, 22] }], ['clock-tall', 11, -10, 1, 7], ['thunder-far', null, 0, 2, 20, { mode: 'repeat', every: [8, 18] }], ['thunder-close', null, 0, 2, 20, { mode: 'once' }]],
        zones: [{ id: 'inn', name: 'Tavern', shape: 'box', x: 10, y: -8, w: 12, h: 9, place: 'room', surface: 'wood' }], grounds: ['stone', 'wood'], sounds: ['door-wood', 'bell-shop'],
        links: weather([{ when: 'place', change: 'volume', target: spot('rain-light'), levels: { room: .25, other: 1 } }, { when: 'place', change: 'volume', target: spot('wind-trees'), levels: { room: .3, other: 1 } }, { when: 'place', change: 'song', target: { kind: 'music' }, songs: { room: 'inside' } }]),
        songs: [{ id: 'street', name: 'Street', style: 'sci-fi-tension', seed: 2, sliders: { energy: .3 } }, { id: 'inside', name: 'In the tavern', style: 'medieval-tavern', seed: 2 }] }); } },
    { name: 'Retro game kit', tip: 'Ready sounds for a small game, with three chip songs. Undo brings your project back', project: function () {
      return build({ name: 'Retro game kit', drivers: { tension: 1 }, sounds: ['retro-coin', 'retro-jump', 'retro-laser', 'retro-boom', 'retro-power', 'retro-hurt', 'retro-over', 'retro-select', 'coin', 'gem', 'level-up', 'ui-click', 'ui-error', 'double-jump', 'dash', 'critter-poof'],
        songs: [{ id: 'adventure', name: 'Adventure', style: 'chip-adventure', seed: 3 }, { id: 'village', name: 'Village', style: 'chip-village', seed: 2 }, { id: 'boss', name: 'Boss', style: 'chip-boss', seed: 5 }] }); } },
  ];
  S.demo = function () { return S.examples[0].project(); };
})();
