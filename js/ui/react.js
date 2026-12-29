/* The React area. On top: the world right now, every control live. Below: links, written as sentences,
   that say which sound follows which control. Several links on one thing multiply together. */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio;
  Object.assign(ui.ICONS, { sun: '<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>' });
  function pairs(o, f) { return Object.keys(o).map(function (k) { return [k, f(o[k])]; }); }
  var PLACES = pairs(SL.PLACES, function (p) { return p.name; }), GROUNDS = pairs(SL.SURFACES, function (s) { return s; });
  /* What the player really changes for each kind of target. */
  var FITS = { item: ['volume', 'pitch', 'tone', 'space', 'play'], track: ['volume', 'tone', 'space'], music: ['volume', 'tone', 'space', 'tempo', 'song'], steps: ['volume'], all: ['volume', 'tone', 'space'], sound: ['play'] };
  var CHANGES = pairs(SL.CHANGES, function (c) { return c.label; }).concat([['play', 'Play a sound'], ['song', 'Switch song']]);
  var UNIT = { volume: '%', pitch: 'x', tone: '%', space: '%', tempo: '%' }, FIRST = { volume: [0, 1], pitch: [1, 1.3], tone: [.35, 1], space: [.5, 2], tempo: [1, 1.25] };

  function choicesOf(when) { return when === 'time' ? SL.DRIVERS.time.options : when === 'place' ? PLACES : when === 'surface' ? GROUNDS : null; }
  function whens() { return pairs(SL.DRIVERS, function (d) { return d.label; }).concat(S.project.custom.map(function (c) { return [c.id, c.name]; }), [['distance', 'Distance to you']]); }
  function nameOf(when) { var w = whens().find(function (x) { return x[0] === when; }); return w ? w[1] : 'A removed control'; }
  /* Everything this change can work on. The value is 'kind:id'. */
  function targets(change, when) {
    var p = S.project, l = [], seen = {}; function ok(k) { return FITS[k].indexOf(change) >= 0; } var spots = p.map.items.filter(function (i) { return when !== 'distance' || !i.everywhere; });
    if (ok('item')) { spots.forEach(function (i) { l.push(['item:' + i.id, i.name]); }); if (change !== 'play' && spots.length) l.push(['item:', 'Every map sound']); }
    if (when === 'distance') return l;
    if (ok('sound')) p.sounds.forEach(function (s) { l.push(['sound:' + s.id, s.name + ' (from the list)']); });
    if (ok('track')) p.songs.forEach(function (g) { g.tracks.forEach(function (t) { if (!seen[t.id]) { seen[t.id] = 1; l.push(['track:' + t.id, 'Music: ' + t.name]); } }); });
    if (ok('music')) l.push(['music:', 'All music']); if (ok('steps')) l.push(['steps:', 'Footsteps']); if (ok('all')) l.push(['all:', 'Everything']); return l;
  }
  function changes(when) { return CHANGES.filter(function (c) { return !(when === 'distance' && (c[0] === 'play' || c[0] === 'song' || c[0] === 'tempo')) && !(c[0] === 'song' && !S.project.songs.length) && targets(c[0], when).length; }); }
  function code(t) { return t.kind + ':' + (t.id || ''); }
  function target(s) { var i = s.indexOf(':'), id = s.slice(i + 1); return id ? { kind: s.slice(0, i), id: id } : { kind: s.slice(0, i) }; }
  /* Gives a link the fields its kind needs and drops the rest. */
  function shape(l) {
    var opts = choicesOf(l.when), n = { id: l.id, on: l.on !== false, when: l.when, change: l.change, target: l.target, smooth: l.smooth === undefined ? .4 : l.smooth }, c, ts, f; if (l.ready) n.ready = l.ready;
    if (!changes(n.when).some(function (x) { return x[0] === n.change; })) n.change = 'volume';
    ts = targets(n.change, n.when); if (ts.length && !ts.some(function (t) { return t[0] === code(n.target); })) n.target = target(ts[0][0]); c = n.change;
    if (c === 'play') { delete n.smooth; if (opts) n.is = opts.some(function (o) { return o[0] === l.is; }) ? l.is : opts[0][0]; else n.above = l.above === undefined ? .6 : l.above; }
    else if (c === 'song') { delete n.smooth; n.songs = l.songs || {}; if (!opts) n.above = l.above === undefined ? .5 : l.above; }
    else if (opts) { n.levels = {}; opts.forEach(function (o) { n.levels[o[0]] = l.levels && l.levels[o[0]] !== undefined ? l.levels[o[0]] : 1; }); }
    else { f = n.when === 'distance' && c === 'tone' ? [1, .3] : n.when === 'distance' && c === 'volume' ? [1, .3] : FIRST[c]; n.from = l.from === undefined ? 0 : l.from; n.to = l.to === undefined ? 1 : l.to; n.low = l.low !== undefined ? l.low : f[0]; n.high = l.high !== undefined ? l.high : f[1]; }
    return n;
  }
  function linkBy(id) { return S.project.links.find(function (l) { return l.id === id; }) || null; }
  function edit(id, label, fn, key) { S.change(label, function (p) { var i = p.links.findIndex(function (l) { return l.id === id; }); if (i >= 0) p.links[i] = fn(p.links[i]) || p.links[i]; }, { key: key && key + id, what: 'links', from: 'react' }); }
  function addLinks(list, label, key) { list = list.map(function (l) { var ready = l.ready; l.id = SL.uid('l'); l = shape(l); if (ready) l.ready = ready; return l; }); S.change(label, function (p) { p.links = p.links.concat(list); }, { key: key, what: 'links' }); S.choose('link', list[0].id); var c = cards[list[0].id]; if (c && c.el.scrollIntoView) c.el.scrollIntoView({ block: 'nearest' }); return list[0].id; }

  /* ---- the world ---- */
  var LIVE = [], visible = false, raf = 0, passing = false, day = 60, clock = null, seen = {}, sky, cards = {}, listEl, readyEl, quickEl, filterEl, ownEl, ownKey = '', ready = {}, only = false, note;
  function value(k) { var v = S.live.values[k]; return v === undefined ? (SL.DRIVERS[k] || { value: 0 }).value : v; }
  /* Sets the world now and remembers it as the way the scene starts. Walking speed is only for now, or every scene would start with footsteps. */
  function set(k, v) { S.live.set(k, v); if (k !== 'speed') S.change((SL.DRIVERS[k] || {}).label || nameOf(k), function (p) { var c = p.custom.find(function (c) { return c.id === k; }); if (c) c.value = S.live.values[k]; else p.drivers[k] = S.live.values[k]; }, { key: 'world:' + k, what: 'drivers', from: 'react' }); }
  function snapshot() { var o = SL.clone(S.project.drivers); S.project.custom.forEach(function (c) { o[c.id] = c.value; }); return o; }
  /* Undo brings back old start values: let the live world follow. */
  S.on('project', function (e) { var now = snapshot(), k; if (e.what === 'all') for (k in Object.assign({}, seen, now)) if (now[k] !== seen[k] && (SL.DRIVERS[k] || now[k] !== undefined)) S.live.set(k, now[k] === undefined ? SL.DRIVERS[k].value : now[k]); seen = now; });
  function wire() { S.live.on('set', mark); S.live.on('trigger', function (id) { var c = cards[id]; if (!c || !visible) return; c.el.classList.add('fired'); setTimeout(function () { c.el.classList.remove('fired'); }, 700); }); }
  function mark() { if (visible && !raf) raf = requestAnimationFrame(function () { raf = 0; if (!visible) return; LIVE.forEach(function (f) { f(); }); Object.keys(cards).forEach(function (id) { cards[id].paint(); }); }); }
  function live(make, d, k) { var el = make(d, value(k), function (v) { set(k, v); }); LIVE.push(function () { var v = value(k); if (el._v !== v) { el._v = v; el.set(v); } }); return el; }
  function level(k) { var d = SL.DRIVERS[k]; return live(ui.slider, { label: d.label, tip: d.tip, min: 0, max: 1, step: .01, unit: '%', value: d.value }, k); }
  function pass(on) {
    clearInterval(clock); clock = null; passing = on; var was = performance.now(); if (!on) return;
    clock = setInterval(function () { var t = performance.now(), dt = Math.min(1, (t - was) / 1000); was = t; S.live.set('time', value('time') + dt * 24 / day); }, 100);
  }
  function drawSky(x, w, hh) {
    var g = x.createLinearGradient(0, 0, w, 0), i, b, t = value('time'), px = t / 24 * w, l = hh - 24, up = Math.sin((t - 6) / 12 * Math.PI), dayNow = up > 0, y; x.save(); x.beginPath(); x.rect(0, 0, w, l); x.clip();
    for (i = 0; i <= 24; i++) { b = SL.timeBlend(i); y = Math.round(b.night * 22 + b.dawn * 120 + b.day * 214 + b.dusk * 96); g.addColorStop(i / 24, 'rgb(' + y + ',' + y + ',' + y + ')'); } x.fillStyle = g; x.fillRect(0, 0, w, l);
    for (i = 0; i < 26; i++) { y = (i * 73 % 100) / 100; b = SL.timeBlend(y * 24).night; x.fillStyle = 'rgba(255,255,255,' + b * .8 + ')'; x.fillRect(y * w, (i * 37 % 100) / 100 * l * .75 + 4, 1.5, 1.5); }
    y = l * (.78 - Math.abs(up) * .5); x.fillStyle = '#ce3029'; x.fillRect(px - 1, 0, 2, l); x.beginPath(); x.arc(SL.clamp(px, 12, w - 12), y, 10, 0, 7); x.fillStyle = dayNow ? '#fff' : '#e8e8e6'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#ce3029'; x.stroke(); if (!dayNow) { x.beginPath(); x.arc(SL.clamp(px, 12, w - 12) + 5, y - 3, 7.5, 0, 7); x.fillStyle = '#1a1a1a'; x.fill(); } x.restore();
    x.font = '500 13px Inter,sans-serif'; x.textAlign = 'center'; b = SL.timeBlend(t); [['Night', 1.9, 'night'], ['Dawn', 6.5, 'dawn'], ['Day', 13, 'day'], ['Dusk', 19.4, 'dusk'], ['Night', 22.8, 'night']].forEach(function (q) { x.fillStyle = b[q[2]] > .5 ? '#fff' : '#8e8e8b'; x.fillText(q[0], q[1] / 24 * w, hh - 5); });
  }
  function weatherNow() { return Object.keys(SL.WEATHERS).find(function (k) { return ['rain', 'wind', 'storm', 'snow'].every(function (d) { return Math.abs(value(d) - SL.WEATHERS[k][d]) < .005; }); }) || null; }
  function stage() {
    var weather = ui.choice({ label: 'Weather', bare: true, tip: 'Sets rain, wind, storm and snow in one tap', options: pairs(SL.WEATHERS, function (w) { return w.name; }) }, weatherNow(), function (v) { S.live.set('weather', v); S.change('Weather', function (p) { ['rain', 'wind', 'storm', 'snow'].forEach(function (k) { p.drivers[k] = SL.WEATHERS[v][k]; }); }, { what: 'drivers', from: 'react' }); }); LIVE.push(function () { weather.set(weatherNow()); });
    sky = ui.canvas(drawSky); LIVE.push(sky.redraw); sky.el.style.touchAction = 'none'; sky.el.addEventListener('pointerdown', function (e) { if (e.button) return; var id = e.pointerId; function at(m) { if (m.pointerId !== id) return; var b = sky.el.getBoundingClientRect(); set('time', Math.min(23.99, SL.clamp((m.clientX - b.left) / (b.width || 1), 0, 1) * 24)); } function off(m) { if (m.pointerId !== id) return; window.removeEventListener('pointermove', at); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); } window.addEventListener('pointermove', at); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off); at(e); });
    note = h('span.note'); ownEl = h('div.re-own');
    var name = h('input', { type: 'text', maxlength: '30', placeholder: 'Name, like Magic', 'aria-label': 'Name of your new control' }); function addOwn() { var n = S.freeName(name.value.trim() || 'My control', S.project.custom), c = { id: SL.uid('c'), name: n, value: 0 }; S.change('Add control ' + n, function (p) { p.custom.push(c); }, { what: 'drivers' }); name.value = ''; } name.onkeydown = function (e) { if (e.key === 'Enter') addOwn(); };
    function block(title, tip) { return h('div.re-block', [h('h3', { tip: tip }, title)].concat([].slice.call(arguments, 2))); }
    return h('div.re-stage.stage', h('div.re-title', h('h2', 'The world right now'), note),
      h('div.re-world',
        block('Weather', 'What the sky does. Sounds with weather links follow it', weather, h('div.re-pair', level('rain'), level('wind'), level('storm'), level('snow'))),
        block('Time of day', 'Sounds with time links follow the clock', h('div.re-sky', sky.el), live(ui.slider, { label: 'Hour', tip: 'The time in your scene', min: 0, max: 23.916667, step: 1 / 12, unit: 'clock', value: 12 }, 'time'),
          h('div.re-pair', ui.toggle({ label: 'Let time pass', tip: 'The clock runs by itself, so you can hear a whole day go by' }, false, function (v) { pass(v); }), ui.slider({ label: 'One day lasts', tip: 'Seconds from midnight to midnight', min: 10, max: 600, step: 10, value: 60, format: function (v) { return v < 60 ? v + ' s' : (v / 60).toFixed(v % 60 ? 1 : 0) + ' min'; } }, day, function (v) { day = v; }))),
        block('Place', SL.DRIVERS.place.tip, live(ui.choice, { label: 'Place', bare: true, options: PLACES }, 'place')),
        block('Ground', SL.DRIVERS.surface.tip, live(ui.choice, { label: 'Ground', bare: true, options: GROUNDS }, 'surface')),
        block('Movement and mood', 'How fast you walk, and how much danger is in the air', h('div.re-pair', level('speed'), level('tension'))),
        block('Your own controls', 'Anything your game knows: health, magic, how close the boss is', ownEl, h('div.re-add', name, ui.button('Add control', { icon: 'plus', tip: 'Makes a new slider that links can follow', on: addOwn })))));
  }
  function own() {
    var k = S.project.custom.map(function (c) { return c.id; }).join(); if (k !== ownKey) {
      ownKey = k; LIVE = LIVE.filter(function (f) { return !f.own; }); ui.fill(ownEl, S.project.custom.map(function (c) {
        var id = c.id, box, d = { label: 'Level', tip: 'Your own control. In a game: loft.set("' + c.name + '", 0.5)', min: 0, max: 1, step: .01, unit: '%', value: 0 }, sl = ui.slider(d, value(id), function (v) { set(id, v); });
        function C() { return S.project.custom.find(function (x) { return x.id === id; }) || c; } function f() { sl.set(value(id)); } f.own = true; LIVE.push(f);
        var t = ui.text({ label: 'Name of this control', bare: true, tip: 'Tap to rename it' }, c.name, function (v, done) { if (v || done) S.change('Rename control', function () { C().name = v || C().name; }, { key: 'own' + id, what: 'drivers', from: 'react' }); });
        box = h('div.re-mine', t, sl, ui.iconButton('trash', 'Remove ' + c.name, { tip: 'Removes this control and its links', on: function () { S.change('Remove control ' + C().name, function (p) { p.custom = p.custom.filter(function (x) { return x.id !== id; }); p.links = p.links.filter(function (l) { return l.when !== id; }); }, { what: 'links' }); } })); box.sync = function () { t.set(C().name); sl.querySelector('.track').setAttribute('aria-label', C().name); }; return box;
      }));
    } [].forEach.call(ownEl.children, function (b) { if (b.sync) b.sync(); });
  }

  /* ---- one link ---- */
  function pct(v) { return Math.round(v * 100) + '%'; }
  function driverText(l, v) { return l.when === 'distance' ? (v <= .005 ? 'close to you' : v >= .995 ? 'the edge of hearing' : pct(v) + ' of the way out') : pct(v); }
  function changeSpec(c, label, tip) { var d = SL.CHANGES[c]; return { label: label, tip: tip, min: d.min, max: d.max, step: .01, unit: UNIT[c], value: 1, format: UNIT[c] === '%' ? null : function (v) { return v.toFixed(2) + 'x'; } }; }
  function distanceNow(l) { var i = l.target.kind === 'item' && S.item(l.target.id), L = S.live.at; return i ? (i.everywhere ? 0 : SL.clamp(Math.hypot(i.x - L.x, i.y - L.y) / i.far, 0, 1)) : 0; }
  function card(id) {
    function L() { return linkBy(id) || l0; } var l0 = linkBy(id), l = l0, opts = choicesOf(l.when), c = l.change, sync = [], word = (SL.CHANGES[c] || {}).label, line, ctrls = h('div.re-ctrls'), cv, el, now = h('span.re-now'), pick = {};
    function bind(make, d, get, on) { var e = make(d, get(), on); sync.push(function () { e.set(get()); }); return e; }
    function field(k, d, get) { d.value = d.value === undefined ? get() : d.value; ctrls.appendChild(bind(ui.slider, d, get, function (v) { edit(id, 'Link: ' + d.label, function (q) { if (d.put) d.put(q, v); else q[k] = v; }, k); })); }
    function bold(get) { var b = h('b'); sync.push(function () { b.textContent = get(); }); return b; }
    function sel(k, label, tip, options, get, on) { var s = pick[k] = bind(ui.select, { label: label, tip: tip, options: options, bare: true }, get, on); s.classList.add('re-' + k); s.querySelector('select').setAttribute('data-f', k); return s; }
    function remake(label, fn) { edit(id, label, function (q) { q = SL.clone(q); delete q.ready; fn(q); return shape(q); }); }
    var when = sel('when', 'What to follow', 'The control this link listens to', whens(), function () { return L().when; }, function (v) { remake('Link follows ' + nameOf(v), function (q) { if (v === 'distance' || q.when === 'distance') { delete q.low; delete q.high; } q.when = v; delete q.from; delete q.to; }); }),
      what = sel('what', 'What changes', 'What the link does to the sound', changes(l.when), function () { return L().change; }, function (v) { remake('Link changes something else', function (q) { q.change = v; delete q.low; delete q.high; delete q.levels; }); }),
      who = c === 'song' ? null : sel('who', 'Which sound', 'The sound, music part or group that is changed', targets(c, l.when), function () { return code(L().target); }, function (v) { edit(id, 'Link works on something else', function (q) { q.target = target(v); delete q.ready; }); });
    if (c === 'play') {
      line = ['When', when, opts ? 'becomes' : 'goes above', bold(function () { return opts ? label(L().is) : driverText(L(), L().above); }), ',', what, 'called', who, '.'];
      if (opts) ctrls.appendChild(bind(ui.choice, { label: 'Becomes', bare: true, options: opts }, function () { return L().is; }, function (v) { edit(id, 'Link: when it starts', function (q) { q.is = v; }); })); else field('above', { label: 'Goes above', tip: 'The sound plays once each time the control passes this level', min: .05, max: 1, step: .01, unit: '%', value: .6 }, function () { return L().above; });
    } else if (c === 'song') {
      var songs = [[null, 'No change']].concat(S.project.songs.map(function (g) { return [g.id, g.name]; })), slot = function (k, name) { ctrls.appendChild(bind(ui.select, { label: name, tip: 'The song that plays then', options: songs }, function () { return L().songs[k] || null; }, function (v) { edit(id, 'Link: song', function (q) { if (v) q.songs[k] = v; else delete q.songs[k]; }); })); };
      line = opts ? ['When', when, 'changes,', what, 'to the one picked here.'] : ['When', when, 'passes', bold(function () { return pct(L().above); }), ',', what, 'to the one picked here.'];
      if (opts) opts.forEach(function (o) { slot(o[0], o[1]); }); else { field('above', { label: 'Switches at', tip: 'The level where the song changes', min: .05, max: 1, step: .01, unit: '%', value: .5 }, function () { return L().above; }); slot('low', 'Below it'); slot('high', 'Above it'); }
    } else if (opts) {
      line = ['When', when, 'changes,', what, 'of', who, 'follows these levels.'];
      opts.forEach(function (o) { var d = changeSpec(c, o[1], word + ' when it is ' + o[1].toLowerCase()); d.put = function (q, v) { q.levels[o[0]] = v; }; field('lv' + o[0], d, function () { return L().levels[o[0]] === undefined ? 1 : +L().levels[o[0]]; }); ctrls.lastChild.setAttribute('data-o', o[0]); });
      smooth();
    } else {
      line = ['When', when, 'goes from', bold(function () { return driverText(L(), L().from || 0); }), 'to', bold(function () { return driverText(L(), L().to === undefined ? 1 : L().to); }), ',', what, 'of', who, 'goes from', bold(function () { return ui.format(+L().low, changeSpec(c)); }), 'to', bold(function () { return ui.format(+L().high, changeSpec(c)); }), '.'];
      field('low', changeSpec(c, word + ' from', word + ' while the control is at or below its start'), function () { return L().low === undefined ? 0 : +L().low; }); field('high', changeSpec(c, word + ' to', word + ' once the control has reached its end'), function () { return L().high === undefined ? 1 : +L().high; });
      field('from', { label: 'Starts at', tip: 'The change begins when the control passes this', min: 0, max: .95, step: .01, unit: '%', value: 0, put: function (q, v) { q.from = v; if (q.to < v + .05) q.to = Math.min(1, v + .05); } }, function () { return L().from || 0; }); field('to', { label: 'Done at', tip: 'The change is complete when the control reaches this', min: .05, max: 1, step: .01, unit: '%', value: 1, put: function (q, v) { q.to = v; if (q.from > v - .05) q.from = Math.max(0, v - .05); } }, function () { return L().to === undefined ? 1 : L().to; });
      smooth();
    }
    function smooth() { field('smooth', { label: 'Smoothness', tip: 'How long the sound takes to follow. Zero reacts at once', min: 0, max: 5, step: .1, unit: 's', value: .4 }, function () { return L().smooth === undefined ? .4 : +L().smooth; }); }
    function label(k) { var o = (opts || []).find(function (o) { return o[0] === k; }); return o ? o[1] : k; }
    /* Punctuation sticks to the word before it. */
    var bits = []; line.forEach(function (b) { if (b === ',' || b === '.') bits.push(h('span.re-dot', b)); else bits.push(typeof b === 'string' ? h('span', b) : b); });
    cv = ui.canvas(function (x, w, hh) { curve(x, w, hh, L()); });
    var on = ui.toggle({ label: 'On', tip: 'Switch this link off without losing it' }, l.on, function (v) { edit(id, v ? 'Link on' : 'Link off', function (q) { q.on = v; }); }); sync.push(function () { on.set(L().on); el.classList.toggle('off', !L().on); });
    el = h('div.re-card', { 'data-id': id, onpointerdown: function () { S.pick.link = id; } }, h('div.re-side', h('div.re-curve', cv.el), now),
      h('div.re-line', bits),
      h('div.re-acts', on, ui.iconButton('copy', 'Duplicate link', { tip: 'Makes a second link like this one', on: function () { var n = SL.clone(L()); n.id = SL.uid('l'); delete n.ready; S.change('Duplicate link', function (p) { p.links.splice(p.links.findIndex(function (q) { return q.id === id; }) + 1, 0, n); }, { what: 'links' }); } }), ui.iconButton('trash', 'Remove link', { tip: 'Removes this link. The sound stays', on: function () { S.change('Remove link', function (p) { p.links = p.links.filter(function (q) { return q.id !== id; }); }, { what: 'links' }); } })), ctrls);
    function paint() {
      var q = L(), v = q.when === 'distance' ? distanceNow(q) : value(q.when), t, b; cv.redraw();
      if (q.change === 'play') t = opts ? (is(q, v) ? 'Now' : 'Waiting') : 'Now ' + pct(v); else if (q.change === 'song') t = 'Now ' + (opts ? label(q.when === 'time' ? top(v) : v) : pct(v)); else t = 'Now ' + ui.format(SL.linkValue(q, S.live.values, distanceNow(q)), changeSpec(q.change));
      if (now.textContent !== t) now.textContent = t; if (opts) { b = q.when === 'time' ? SL.timeBlend(v) : null;[].forEach.call(ctrls.children, function (e) { var k = e.getAttribute('data-o'); if (k) e.classList.toggle('now', b ? b[k] > .5 : k === v); }); }
    }
    return { el: el, sync: function () { sync.forEach(function (f) { f(); }); paint(); }, paint: paint };
  }
  function top(h) { var b = SL.timeBlend(h); return Object.keys(b).sort(function (a, c) { return b[c] - b[a]; })[0]; }
  function is(l, v) { return l.when === 'time' ? SL.timeBlend(v)[l.is] > .5 : v === l.is; }
  /* The small picture of a link, with a red mark where the world is now. */
  function curve(x, w, hh, l) {
    var opts = choicesOf(l.when), c = SL.CHANGES[l.change], v = l.when === 'distance' ? distanceNow(l) : value(l.when), p = 10, W = w - p * 2, H = hh - p * 2, i, y, a, vals, max;
    function Y(q) { return p + H - SL.clamp((q - c.min) / (max - c.min), 0, 1) * H; } function dot(px, py) { x.fillStyle = 'rgba(206,48,41,.35)'; x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill(); x.fillStyle = '#ce3029'; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); } function base(yy) { x.strokeStyle = '#3a3a3a'; x.lineWidth = 1; x.beginPath(); x.moveTo(p, yy); x.lineTo(w - p, yy); x.stroke(); }
    x.lineJoin = 'round';
    if (!c) {
      if (opts && l.when !== 'time') { opts.forEach(function (o, i) { var bw = W / opts.length, on = o[0] === v, used = l.change === 'song' ? l.songs[o[0]] : o[0] === l.is; x.fillStyle = on ? '#ce3029' : used ? '#fff' : '#3a3a3a'; x.fillRect(p + i * bw + 1, used ? p + 4 : p + H * .7, bw - 2, used ? H - 4 : H * .3); }); return; }
      if (opts) { base(p + H); for (i = 0; i <= W; i++) { a = i / W * 24; if (l.change === 'song' ? l.songs[top(a)] : SL.timeBlend(a)[l.is] > .5) { x.fillStyle = '#fff'; x.fillRect(p + i, p + 8, 1, H - 8); } } a = p + v / 24 * W; x.fillStyle = '#ce3029'; x.fillRect(a - 1, p, 2, H); dot(a, p + H); return; }
      a = p + l.above * W; x.fillStyle = '#2c2c2c'; x.fillRect(a, p, w - p - a, H); x.fillStyle = '#fff'; x.fillRect(a - 1, p, 2, H); base(p + H); i = SL.clamp(v, 0, 1); if (i >= l.above) { x.fillStyle = 'rgba(206,48,41,.45)'; x.fillRect(a, p, i * W + p - a, H); } dot(p + i * W, p + H * .5); return;
    }
    vals = opts ? opts.map(function (o) { return l.levels && l.levels[o[0]] !== undefined ? +l.levels[o[0]] : 1; }) : [l.low, l.high]; max = Math.max(Math.min(c.max, l.change === 'tone' ? 1 : 1.2), Math.max.apply(null, vals)); base(Y(1)); base(p + H);
    if (opts && l.when !== 'time') { opts.forEach(function (o, i) { var bw = W / opts.length, on = o[0] === v; y = Math.min(Y(vals[i]), p + H - 2); x.fillStyle = on ? '#ce3029' : '#cfcfcd'; x.fillRect(p + i * bw + 1, y, bw - 2, p + H - y); }); return; }
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); for (i = 0; i <= W; i += 2) { a = {}; a[l.when] = i / W * (opts ? 24 : 1); y = Y(SL.linkValue(l, a, i / W)); if (i) x.lineTo(p + i, y); else x.moveTo(p, y); } x.stroke();
    a = opts ? v / 24 : SL.clamp(v, 0, 1); dot(p + a * W, Y(SL.linkValue(l, S.live.values, v)));
  }

  /* ---- links made in one tap ---- */
  function lv(night, dawn, day, dusk) { return { night: night, dawn: dawn, day: day, dusk: dusk }; }
  var READY = [
    { id: 'rain', name: 'Louder with rain', tip: 'Rain is silent in dry weather and grows to a downpour', need: { ids: ['rain-light', 'rain-heavy'], add: 'rain-heavy', re: /\brain\b/i }, links: [{ when: 'rain', change: 'volume', low: 0, high: 1.2 }] },
    { id: 'wind', name: 'Wind rises', tip: 'Wind gets louder and higher as it blows harder', need: { ids: ['wind-soft', 'wind-gale'], add: 'wind-soft', re: /\bwind\b/i }, links: [{ when: 'wind', change: 'volume', low: .1, high: 1.3 }, { when: 'wind', change: 'pitch', low: .85, high: 1.3 }] },
    { id: 'thunder', name: 'Thunder in storms', tip: 'A thunderclap when a storm starts', need: { ids: ['thunder-close', 'thunder-far'], add: 'thunder-close', re: /thunder/i, o: { mode: 'once' } }, links: [{ when: 'storm', change: 'play', above: .5 }] },
    { id: 'snow', name: 'Snow wind', tip: 'A cold wind that comes with the snow', need: { ids: ['snow-wind'], re: /snow.*wind|blizzard/i }, links: [{ when: 'snow', change: 'volume', low: 0, high: 1.1 }] },
    { id: 'crickets', name: 'Crickets at night', tip: 'Crickets sing at night and are silent by day', need: { ids: ['crickets-night'], re: /cricket/i }, links: [{ when: 'time', change: 'volume', levels: lv(1, .15, 0, .6), smooth: 1 }] },
    { id: 'birds', name: 'Birds by day', tip: 'Birds sing most at dawn and sleep at night', need: { ids: ['birds-morning'], re: /\bbirds?\b/i }, links: [{ when: 'time', change: 'volume', levels: lv(0, 1.1, .7, .25), smooth: 1 }] },
    { id: 'owl', name: 'Owl at night', tip: 'The owl only calls after dark', need: { ids: ['owl'], re: /\bowl\b/i }, links: [{ when: 'time', change: 'volume', levels: lv(1, 0, 0, .4) }] },
    { id: 'leaves', name: 'Leaves in wind', tip: 'Leaves rustle more as the wind picks up', need: { ids: ['leaves-rustle'], re: /rustl/i }, links: [{ when: 'wind', change: 'volume', low: .1, high: 1.2 }] },
    { id: 'drips', name: 'Drips in caves', tip: 'Water drips, only heard inside a cave', need: { ids: ['cave-drips'], re: /drip/i }, links: [{ when: 'place', change: 'volume', levels: Object.keys(SL.PLACES).reduce(function (o, k) { o[k] = k === 'cave' ? 1 : k === 'tunnel' ? .5 : 0; return o; }, {}) }] },
    { id: 'far', name: 'Muffled when far', tip: 'Every sound on the map gets duller with distance', when: function () { return S.project.map.items.some(function (i) { return !i.everywhere; }); }, links: [{ when: 'distance', change: 'tone', low: 1, high: .45, target: { kind: 'item' } }] },
    { id: 'night', name: 'Darker night music', tip: 'Music sounds softer and darker at night', when: hasMusic, links: [{ when: 'time', change: 'tone', levels: lv(.5, .85, 1, .75), smooth: 2, target: { kind: 'music' } }] },
    { id: 'drums', name: 'Drums join tension', tip: 'Drums fade in as tension rises', when: function () { return !!drums(); }, links: [{ when: 'tension', change: 'volume', from: .3, to: .7, low: 0, high: 1, target: function () { return { kind: 'track', id: drums().id }; } }] },
    { id: 'fast', name: 'Faster in danger', tip: 'Music speeds up a little as tension rises', when: hasMusic, links: [{ when: 'tension', change: 'tempo', from: .5, to: 1, low: 1, high: 1.2, target: { kind: 'music' } }] },
    { id: 'steps', name: 'Heavier running steps', tip: 'Footsteps get louder the faster you go', when: function () { return Object.keys(S.project.steps.surfaces).length > 0; }, links: [{ when: 'speed', change: 'volume', low: .6, high: 1.3, target: { kind: 'steps' } }] },
    { id: 'hush', name: 'Snow hushes all', tip: 'Thick snow makes the whole world softer', links: [{ when: 'snow', change: 'tone', low: 1, high: .7, target: { kind: 'all' } }] },
  ];
  function hasMusic() { return S.project.songs.length > 0; }
  function drums() { var t = null; S.project.songs.some(function (g) { return (t = g.tracks.find(function (t) { return t.role === 'drums' || t.id === 'drums' || (SL.INSTRUMENTS[t.instrument] || {}).rows; })); }); return t; }
  /* Finds the sound a ready link needs: on the map, in the project, or in the library. */
  function fitting(n) {
    function ok(s) { return s && (n.ids.indexOf(s.from) >= 0 || n.re.test(s.name)); } var i = S.project.map.items.find(function (i) { return ok(S.sound(i.sound)) || n.re.test(i.name); }), s, r; if (i) return { item: i.id };
    s = S.project.sounds.find(ok); if (s) return { sound: s.id, name: s.name }; r = SL.LIBRARY.find(function (l) { return l.id === (n.add || n.ids[0]); }) || SL.LIBRARY.find(function (l) { return n.ids.indexOf(l.id) >= 0; }); return r ? { sound: r.id, name: r.name } : null;
  }
  function useReady(r) {
    var key = 'ready:' + SL.uid(), f = r.need && fitting(r.need), id = f && (f.item || S.placeSound(f.sound, null, null, Object.assign({ key: key }, r.need.o))); if (r.need && !id) return;
    addLinks(r.links.map(function (l) { l = SL.clone(l); l.target = id ? { kind: 'item', id: id } : typeof r.links[0].target === 'function' ? r.links[0].target() : r.links[0].target; l.ready = r.id; return l; }), 'Link: ' + r.name, key);
    ui.toast(r.name + (f && !f.item ? '. ' + f.name + ' was added to the map' : ' is ready. Try the controls above'));
  }
  var QUICK = [['Louder in rain', { when: 'rain', change: 'volume', low: 0, high: 1 }], ['Louder in wind', { when: 'wind', change: 'volume', low: .1, high: 1.2 }], ['Only at night', { when: 'time', change: 'volume', levels: lv(1, 0, 0, .3) }], ['Only by day', { when: 'time', change: 'volume', levels: lv(0, .6, 1, .4) }], ['Muffled when far', { when: 'distance', change: 'tone', low: 1, high: .4 }, 1], ['Quiet in storms', { when: 'storm', change: 'volume', low: 1, high: .1 }], ['Starts in storms', { when: 'storm', change: 'play', above: .5 }, 2]];

  function rows() {
    if (!visible) return; var p = S.project, it = S.item(S.pick.item), list = p.links.filter(function (l) { return !only || !it || l.target.kind === 'item' && (l.target.id === it.id || !l.target.id); }), sig = JSON.stringify([p.map.items.map(function (i) { return [i.id, i.name, i.everywhere]; }), p.sounds.map(function (s) { return [s.id, s.name]; }), p.songs.map(function (g) { return [g.id, g.name, g.tracks.map(function (t) { return [t.id, t.name]; })]; }), p.custom.map(function (c) { return [c.id, c.name]; })]), keep = {}, act = document.activeElement, back = act && act.closest && act.closest('.re-card') && act.getAttribute('data-f') && [act.closest('.re-card').getAttribute('data-id'), act.getAttribute('data-f')], prev = null;
    if (only && !it) only = false; own();
    note.textContent = S.playing ? 'Playing. Move anything and listen' : 'Press Play to hear it change';
    list.forEach(function (l) { var k = [l.when, l.change, sig].join('|'), c = cards[l.id]; if (!c || c.key !== k) { var n = card(l.id); n.key = k; if (c) c.el.replaceWith(n.el); c = cards[l.id] = n; } keep[l.id] = 1; if (prev ? prev.nextSibling !== c.el : listEl.firstChild !== c.el) listEl.insertBefore(c.el, prev ? prev.nextSibling : listEl.firstChild); prev = c.el; c.sync(); });
    Object.keys(cards).forEach(function (id) { if (!keep[id]) { cards[id].el.remove(); delete cards[id]; } }); if (back && cards[back[0]] && !act.isConnected) { act = cards[back[0]].el.querySelector('[data-f=' + back[1] + ']'); if (act) act.focus(); }
    ready.none.hidden = list.length > 0; ready.none.textContent = only && it ? it.name + ' has no links yet. Pick a quick link or press Add link' : 'No links yet. Pick a ready link or press Add link';
    var n = it ? p.links.filter(function (l) { return l.target.kind === 'item' && (l.target.id === it.id || !l.target.id); }).length : 0;
    ui.fill(filterEl, h('div.choice', { role: 'radiogroup', 'aria-label': 'Which links to show' }, tab('All links (' + p.links.length + ')', !only, false), it && tab('Only ' + it.name + ' (' + n + ')', only, true)));
    function tab(text, on, v) { return h('button', { type: 'button', role: 'radio', 'aria-checked': String(!!on), onclick: function () { only = v; rows(); } }, text); }
    quickEl.hidden = !(only && it); if (only && it) ui.fill(quickEl, h('h3', 'Quick links for ' + it.name), h('div.re-chips', QUICK.filter(function (q) { return !(q[2] === 1 && it.everywhere); }).map(function (q) { return h('button.re-chip', { type: 'button', onclick: function () { var l = SL.clone(q[1]); l.target = { kind: 'item', id: it.id }; addLinks([l], 'Link: ' + q[0]); } }, ui.icon('plus'), h('span', q[0])); })));
    ui.fill(readyEl, READY.map(function (r) {
      var made = p.links.some(function (l) { return l.ready === r.id; }), f = r.need && fitting(r.need); if (!made && (r.need ? !f : r.when && !r.when())) return null;
      return h('button.re-chip', { type: 'button', disabled: made, 'data-ready': r.id, tip: made ? 'You already have this link' : r.tip + (f && !f.item ? '. Adds ' + f.name + ' to the map' : ''), onclick: function () { useReady(r); } }, ui.icon(made ? 'check' : f && !f.item ? 'plus' : 'link'), h('span', r.name));
    }));
  }
  function firstTarget() { var it = S.item(S.pick.item) || S.project.map.items[0]; return it ? { kind: 'item', id: it.id } : S.project.songs.length ? { kind: 'music' } : { kind: 'all' }; }

  function build(el) {
    listEl = h('div.re-list'); readyEl = h('div.re-chips'); quickEl = h('div.re-quick'); filterEl = h('div'); ready.none = h('div.empty');
    el.appendChild(stage());
    el.appendChild(h('div.re-links', h('h3', { tip: 'Common links in one tap. A plus means the sound is added too' }, 'Ready links'), readyEl,
      h('div.re-top', h('h2', { tip: 'Several links on the same sound multiply together, so one at 0% silences it' }, 'Links'), filterEl, ui.button('Add link', { icon: 'plus', kind: 'main-act', tip: 'Makes a new link that you can change to anything', on: function () { addLinks([{ when: 'rain', change: 'volume', target: firstTarget() }], 'Add link'); } })), quickEl, listEl, ready.none));
    wire(); S.on('project', function (e) { if (!e.key || e.key.indexOf('world:') !== 0) rows(); }); S.on('pick', function (k) { if (k === 'item' || k === 'all') rows(); }); S.on('playing light', rows); S.on('project', function () { mark(); }); window.addEventListener('resize', mark);
  }
  seen = snapshot();
  S.addTab({ id: 'react', label: 'React', tip: 'Link sounds to weather, time, distance and movement', side: true, build: build, show: function () { visible = true; only = !!S.reactFor; S.reactFor = null; rows(); mark(); }, hide: function () { visible = false; } });
})();
