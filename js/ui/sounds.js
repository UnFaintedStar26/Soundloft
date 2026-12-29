/* The left column: sounds in this project, and the library of ready sounds. Also S.listen, the preview player both this column and the Make area use. */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio;
  S.GROUPS = ['Weather', 'Nature', 'Water', 'Fire', 'Animals', 'Footsteps', 'Impacts', 'Doors and objects', 'Movement', 'Weapons', 'Magic', 'Pickups and rewards', 'Buttons and menus', 'Machines', 'Sci-fi', 'Creatures', 'Voices', 'Horror', 'Places', 'Retro'];

  /* ---- listening to one sound ----
     S.listen(recipe, {loop, from: seconds, soft: blend over from what is sounding}) plays one sound on its own. Only the newest call is ever heard.
     S.listenStop() ends it. S.listenAt() says what is sounding: {id, t: seconds into it, seconds, loop} or null. 'listen' is sent whenever any of that changes. */
  var turn = 0, making = null;
  function sounding() { return S.live.voices.filter(function (v) { return v.tag === 'hear' && !v.ended; }).pop() || null; }
  function start(r, b, o) {
    var L = S.live, c = L.ctx, t = L.now() + .01, src = c.createBufferSource(), g = c.createGain(), from = Math.max(0, o.from || 0) % b.duration, old = L.voices.filter(function (v) { return v.tag === 'hear' && !v.ended; }), v = { sound: r.id, tag: 'hear', loop: !!o.loop, src: src, g: g, at: t, from: from, seconds: b.duration };
    src.buffer = b; src.loop = v.loop; g.gain.value = 0; g.gain.setValueAtTime(0, t); if (o.soft) g.gain.setTargetAtTime(1, t, .06); else g.gain.linearRampToValueAtTime(1, t + (from ? .03 : .003)); src.connect(g); g.connect(L.soundBus); src.start(t, from);
    src.onended = function () { src.disconnect(); g.disconnect(); L.voices = L.voices.filter(function (x) { return x !== v; }); S.emit('heard', r.id); };
    old.forEach(function (x) { L.end(x, o.soft ? .22 : .05); }); L.voices.push(v); b.used = L.lastTick;
    S.emit('hearing', { id: r.id, seconds: b.duration, at: t, loop: v.loop }); return v;
  }
  S.listen = function (r, o) {
    var my = ++turn, slow; o = o || {}; making = null;
    slow = setTimeout(function () { if (my === turn) { making = r.id; S.emit('listen'); } }, 150);
    function over(b) { clearTimeout(slow); if (my !== turn) return null; making = null; var v = b ? start(r, b, o) : null; S.emit('listen'); return v; }
    return S.wake().then(function () { return S.live.withBuffer(r, 0, function (b) { return b; }); }).then(over, function () { return over(null); });
  };
  S.listenStop = function () { turn++; making = null; if (S.live.running) S.live.stopSound('hear'); S.emit('listen'); };
  S.listenAt = function () { var v = S.live.ctx && sounding(), t; if (!v || v.at === undefined || !v.seconds) return null; t = Math.max(0, S.live.now() - v.at) + v.from; return { id: v.sound, loop: v.loop, seconds: v.seconds, t: v.loop ? t % v.seconds : Math.min(t, v.seconds) }; };
  S.listening = function () { var v = S.live.ctx && sounding(); return v ? v.sound : null; };
  S.on('playing light', function () { turn++; making = null; S.emit('listen'); });
  function listenOrStop(r) { if (S.listening() === r.id || making === r.id) S.listenStop(); else S.listen(r, { loop: SL.isLoop(r) }); }

  /* ---- things done to a sound, also used by the Make area ---- */
  S.newSound = function (maker) { var m = SL.MAKERS[maker || 'scratch']; return S.addSound({ name: m.name === 'From scratch' ? 'New sound' : m.name, maker: m.id, settings: {}, seed: 1 }, { copy: true }); };
  S.copySound = function (id) { var s = S.sound(id), n; if (!s) return null; n = SL.clone(s); delete n.assetId; n.name = s.name.replace(/ \d+$/, ''); n = S.addSound(n, { copy: true }); ui.toast('Copied as ' + S.sound(n).name); return n; };
  S.deleteSound = function (id) {
    var l = S.project.sounds, i = l.findIndex(function (s) { return s.id === id; }), s = l[i], keep = S.pick.sound, next = l[i + 1] || l[i - 1], spots; if (!s) return;
    spots = S.project.map.items.filter(function (x) { return x.sound === id; }).length; if (S.listening() === id) S.listenStop();
    S.removeSound(id); S.choose('sound', keep !== id ? keep : next ? next.id : null);
    ui.toast('Deleted ' + s.name + (spots ? ', also from the map' : '') + '. Undo brings it back');
  };
  S.toMap = function (id) { if (!S.placeSound) return; S.placeSound(id); };

  /* ---- dragging a row onto the map ---- */
  function draggable(list, find) {
    var skip = false, dragging = false;
    list.addEventListener('pointerdown', function (e) {
      skip = false; var row = e.target.closest('.sd-row'), what = row && find(row), x = e.clientX, y = e.clientY, id = e.pointerId, touch = e.pointerType === 'touch', on = false, ghost;
      if (!what || e.button || S.tab !== 'place' || !S.placeSound || (dragging)) return;
      function tell(m, state) { S.emit('dragsound', { x: m.clientX, y: m.clientY, state: state }); }
      function move(m) {
        if (m.pointerId !== id) return; var dx = Math.abs(m.clientX - x), dy = Math.abs(m.clientY - y);
        if (!on) { if (touch ? dy > 10 && dy > dx : false) return off(); if (touch ? dx < 14 || dx < dy * 1.3 : dx + dy < 7) return; on = dragging = skip = true; ui.hideTip(); S.dragging = { sound: what.id !== undefined && S.sound(what.id) ? what.id : what, name: what.name }; ghost = h('div.sd-ghost', ui.icon('pin'), h('span', what.name)); document.body.appendChild(ghost); document.body.classList.add('sd-dragging'); }
        m.preventDefault(); ghost.style.transform = 'translate(' + (m.clientX + 12) + 'px,' + (m.clientY - 46) + 'px)'; tell(m, 'move');
      }
      function off() { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); document.removeEventListener('keydown', key, true); if (ghost) ghost.remove(); document.body.classList.remove('sd-dragging'); dragging = false; }
      function finish(m, state) { var was = on; off(); if (was) { tell(m, state); S.dragging = null; setTimeout(function () { skip = false; }, 300); } }
      function up(m) { if (m.pointerId === id) finish(m, 'drop'); } function stop(m) { if (m.pointerId === id) finish(m, 'cancel'); }
      function key(k) { if (on && k.key === 'Escape') { k.stopPropagation(); finish({ clientX: x, clientY: y }, 'cancel'); } }
      window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop); document.addEventListener('keydown', key, true);
    });
    list.addEventListener('touchmove', function (e) { if (dragging && e.cancelable) e.preventDefault(); }, { passive: false });
    list.addEventListener('dragstart', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) { if (skip) { skip = false; e.preventDefault(); e.stopPropagation(); } }, true);
  }

  /* ---- one row ---- */
  function mark(r) { var file = r.kind === 'file', loop = SL.isLoop(r); return h('span.sd-mark', file && ui.icon('mic'), !file && loop && ui.icon('loop'), file ? (loop ? 'Recording, loops' : 'Recording') : loop ? 'Loop' : 'One shot'); }
  function row(r, name, more) {
    var play = ui.iconButton('play', 'Play ' + r.name, { kind: 'sd-play', on: function () { listenOrStop(r); } });
    var el = h('div.sd-row', { 'data-id': r.id }, play, name, more);
    el.paint = function () { var on = S.listening() === r.id, busy = making === r.id, state = on ? 'on' : busy ? 'busy' : ''; if (el._s === state) return; el._s = state; ui.fill(play, ui.icon(on ? 'stop' : 'play')); play.classList.toggle('on', on); play.classList.toggle('busy', busy); play.setAttribute('aria-label', (on ? 'Stop ' : 'Play ') + r.name); play.setAttribute('data-tip', on ? 'Stop' : busy ? 'Making the sound' : 'Play'); };
    el.paint(); return el;
  }

  S.buildSounds = function (side) {
    var half = null, lib = null, sign = null, rows = [], libRows = {}, group = null, words = '', timer, showAll = false;

    /* the two halves */
    var pick = h('div.sd-halves', { role: 'tablist', 'aria-label': 'Which sounds to show' }), halves = {};
    [['project', 'In this project', 'The sounds you have collected and shaped'], ['library', 'Library', 'Ready sounds to listen to and add']].forEach(function (o) { pick.appendChild(halves[o[0]] = h('button', { type: 'button', role: 'tab', tip: o[2], onclick: function () { show(o[0]); } }, o[1])); });
    var search = h('input', { type: 'search', placeholder: 'Search sounds', 'aria-label': 'Search the library', autocomplete: 'off', oninput: function () { clearTimeout(timer); timer = setTimeout(function () { words = search.value.trim().toLowerCase(); showAll = false; paintLibrary(true); }, 120); } });
    var top = h('div.sd-top', pick, h('div.sd-search', search));

    /* project half */
    var list = h('div.sd-list', { role: 'list' }), own = h('div.sd-own',
      ui.button('New sound', { kind: 'main-act', icon: 'plus', tip: 'Starts a fresh sound you can shape from nothing', on: function () { S.newSound(); if (S.tab !== 'make') S.go('make'); } }),
      S.record && ui.button('Record', { icon: 'mic', tip: 'Records a sound with your microphone', on: function () { S.record(); } }),
      S.addFiles && ui.button('Add file', { icon: 'file', tip: 'Brings in sound files from this device', on: function () { S.addFiles(); } }));
    var mine = h('div.sd-half', own, list);
    function projectRow(s) {
      var name = h('button.sd-name', { type: 'button', tip: 'Opens this sound', onclick: function () { S.choose('sound', s.id); if (S.tab === 'make' && innerWidth <= 1000) window.scrollTo(0, 0); } }, h('b', s.name), mark(s));
      var el = row(s, name, [h('div.sd-more', ui.iconButton('copy', 'Duplicate ' + s.name, { tip: 'Makes a copy to change freely', on: function () { S.copySound(s.id); } }), ui.iconButton('trash', 'Delete ' + s.name, { tip: 'Removes it. Undo brings it back', on: function () { S.deleteSound(s.id); } })), ui.button('Add to map', { kind: 'sd-map', tip: 'Puts it on the map. You can also drag the row there', on: function () { S.toMap(s.id); } })]);
      el.setAttribute('role', 'listitem'); return el;
    }
    function paintProject(force) {
      var l = S.project.sounds, k = JSON.stringify(l.map(function (s) { return [s.id, s.name, SL.isLoop(s)]; }));
      if (k !== sign || force) { sign = k; rows = l.map(function (s) { return projectRow(fresh(s.id)); }); ui.fill(list, rows.length ? rows : h('div.empty', h('p', 'No sounds here yet.'), ui.button('Open the library', { on: function () { show('library'); } }))); }
      rows.forEach(function (r) { var on = r.getAttribute('data-id') === S.pick.sound; r.classList.toggle('picked', on); r.children[1].setAttribute('aria-current', on); });
    }
    /* Rows outlive edits to a sound, so they always look up its newest version. */
    function fresh(id) { var o = {}; ['name', 'kind', 'loop', 'maker', 'settings', 'seed', 'finish', 'audio', 'seconds'].forEach(function (k) { Object.defineProperty(o, k, { enumerable: true, get: function () { var s = S.sound(id); return s ? s[k] : undefined; } }); }); o.id = id; return o; }

    /* library half */
    var results = h('div.sd-list', { role: 'list' }), shelf = h('div.sd-half', results);
    function added(r) { return S.project.sounds.find(function (s) { return s.from === r.id; }); }
    function libraryRow(r) {
      if (libRows[r.id]) return libRows[r.id];
      var add = h('button.btn.sd-add', { type: 'button', onclick: function () { var had = added(r); S.addSound(r); if (!had) ui.toast('Added ' + S.sound(S.pick.sound).name + ' to this project'); } });
      var el = libRows[r.id] = row(r, h('button.sd-name', { type: 'button', tip: r.tip || 'Tap to listen', onclick: function () { listenOrStop(r); } }, h('b', r.name), mark(r)), [add, ui.button('Add to map', { kind: 'sd-map', tip: 'Adds it to this project and puts it on the map', on: function () { S.toMap(S.addSound(r)); } })]);
      el.setAttribute('role', 'listitem');
      el.mark = function () { var on = !!added(r); if (add._on === on) return; add._on = on; add.classList.toggle('in', on); add.setAttribute('aria-label', (on ? 'Open ' : 'Add ') + r.name); add.setAttribute('data-tip', on ? 'Already in this project. Tap to open it' : 'Adds it to this project'); ui.fill(add, on ? 'Added' : 'Add'); };
      return el;
    }
    function found() {
      var ws = words.split(/\s+/).filter(Boolean);
      return SL.LIBRARY.map(function (r, i) { var n = r.name.toLowerCase(), all = ' ' + [n, r.group, (r.tags || []).join(' '), (SL.MAKERS[r.maker] || {}).name, r.tip].join(' ').toLowerCase(), hit = ws.every(function (w) { return all.indexOf(w) >= 0; }); return hit ? { r: r, k: (n.indexOf(ws[0]) === 0 ? 0 : (' ' + n).indexOf(' ' + ws[0]) >= 0 ? 1 : n.indexOf(ws[0]) >= 0 ? 2 : 3) * 1e4 + i } : null; }).filter(Boolean).sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.r; });
    }
    function groups() { var n = {}, l; SL.LIBRARY.forEach(function (r) { n[r.group] = (n[r.group] || 0) + 1; }); l = S.GROUPS.filter(function (g) { return n[g]; }); Object.keys(n).forEach(function (g) { if (l.indexOf(g) < 0) l.push(g); }); return l.map(function (g) { return [g, n[g]]; }); }
    function paintLibrary(force) {
      var k = words ? '?' + words + showAll : group || '', l, all;
      if (force || lib !== k) {
        lib = k; side.scrollTop = 0;
        if (!words && !group) { l = []; ui.fill(results, h('div.sd-groups', groups().map(function (g) { return h('button', { type: 'button', tip: 'Shows the ' + g[1] + ' sounds in ' + g[0], onclick: function () { group = g[0]; paintLibrary(); } }, h('span', g[0]), h('i', String(g[1]))); }))); }
        else {
          all = words ? found() : SL.LIBRARY.filter(function (r) { return r.group === group; }); l = showAll ? all : all.slice(0, 60);
          ui.fill(results, h('div.sd-crumb', h('h3', words ? all.length + (all.length === 1 ? ' match' : ' matches') : group), ui.button('All groups', { kind: 'quiet', icon: 'left', tip: 'Back to the list of groups', on: function () { group = null; words = search.value = ''; paintLibrary(); } })),
            l.map(libraryRow), !all.length && h('div.empty', h('p', 'Nothing called that. Try a shorter word, or make it yourself.'), ui.button('New sound', { on: function () { S.newSound(); S.go('make'); } })), all.length > l.length && h('div.sd-crumb', ui.button('Show all ' + all.length, { on: function () { showAll = true; paintLibrary(); } })));
        }
        results._rows = l.map(libraryRow);
      }
      (results._rows || []).forEach(function (r) { r.mark(); r.paint(); });
    }

    function paintSound() { (half === 'project' ? rows : results._rows || []).forEach(function (r) { r.paint(); }); }
    function paint(force) { if (half === 'project') paintProject(force); else paintLibrary(force); paintSound(); }
    function show(w) { half = w; Object.keys(halves).forEach(function (k) { halves[k].setAttribute('aria-selected', k === w); }); mine.hidden = w !== 'project'; shelf.hidden = w !== 'library'; top.classList.toggle('lib', w === 'library'); side.scrollTop = 0; paint(); }
    S.showSounds = show;
    draggable(list, function (r) { return S.sound(r.getAttribute('data-id')); }); draggable(results, function (r) { var id = r.getAttribute('data-id'); return SL.LIBRARY.find(function (l) { return l.id === id; }); });

    side.classList.add('sd'); side.append(top, mine, shelf);
    S.on('project', function (e) { if (['sounds', 'all', 'project'].indexOf(e.what) >= 0) paint(); }); S.on('pick', function (k) { if (k === 'sound' || k === 'all') paint(); }); S.on('listen hearing heard light', paintSound);
    S.on('tab', function (t) { side.classList.toggle('sd-place', t === 'place' && !!S.placeSound); });
    S.on('ready', function () { show(S.project.sounds.length ? 'project' : 'library'); });
    show('project');
  };
})();
