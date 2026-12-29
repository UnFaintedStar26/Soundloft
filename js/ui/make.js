/* The Make area: one sound at a time. Black stage with its waveform, quick ways to change it, every knob, and the kinds of sound to start from. */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio;
  var FIRST = '~first';                    // added to the id of the opened version, so its preview can be told apart
  var auto = true, loopOn = true, strength = .2;
  function bigSeed() { return 1 + Math.floor(Math.random() * 999999); }
  function sig(r) { return r ? JSON.stringify([r.maker, r.settings, r.seed, r.finish && SL.cleanSettings(SL.FINISH, r.finish), r.audio, !!r.loop]) : ''; }

  /* Makers in groups, "From scratch" first. */
  function kinds() {
    var by = {}, order = (S.GROUPS || []).slice(), out = [];
    Object.keys(SL.MAKERS).forEach(function (k) { var m = SL.MAKERS[k]; if (k === 'scratch') return; if (order.indexOf(m.group) < 0) order.push(m.group); (by[m.group] = by[m.group] || []).push(m); });
    order.forEach(function (g) { if (by[g]) out.push([g, by[g]]); }); return out;
  }
  function kindList(on) {
    function b(m) { return h('button.mk-kind', { type: 'button', 'data-maker': m.id, tip: m.tip, onclick: function () { on(m.id); } }, m.name); }
    return h('div.mk-kindlist', SL.MAKERS.scratch && h('div.mk-kindgroup.first', h('div.mk-kindset', b(SL.MAKERS.scratch))), kinds().map(function (g) { return h('div.mk-kindgroup', h('h4', g[0] || 'Other'), h('div.mk-kindset', g[1].map(b))); }));
  }

  S.addTab({
    id: 'make', label: 'Make', tip: 'Shape one sound at a time', side: true,
    build: function (el) {
      var id = null, d = null, first = null, built = null, controls = {}, finish = {}, seen = { now: null, first: null }, want = null, busy = false, later = 0, softAt = 0, turning = false, note = '', running = false;

      /* ---- changing the sound ---- */
      function here() { return S.tab === 'make' && !el.hidden; }
      /* Saves the draft into the project as one undo step. */
      function commit(label, key) {
        S.change(label, function (p) { var s = p.sounds.find(function (x) { return x.id === id; }); if (!s) return; if (sig(s) !== sig(d)) delete s.from; if (d.kind === 'file') s.loop = d.loop; else { s.maker = d.maker; s.settings = SL.clone(d.settings); s.seed = d.seed; } s.finish = SL.clone(d.finish); if (d.name) s.name = d.name; }, { key: key, what: 'sounds', from: 'make' });
        paintHead();
      }
      function turned(where, k, spec) { return function (v, done) { d[where][k] = v; turning = !done; if (done) { commit(spec.label + ' of ' + d.name, 'mk:' + id + ':' + k); soon(); } else if (d.kind !== 'file') look('drag'); }; }
      function all(label) { commit(label); paintKnobs(); soon(); }
      function soon() { if (auto && here()) S.prime(); clearTimeout(later); later = setTimeout(function () { look('done'); }, 130); }

      function surprise() { d.settings = SL.shuffleSettings(SL.MAKERS[d.maker].settings, d.settings, 1); d.seed = bigSeed(); all('Surprise for ' + d.name); }
      function nudge() { d.settings = SL.shuffleSettings(SL.MAKERS[d.maker].settings, d.settings, strength); all('Small change to ' + d.name); }
      function take() { d.seed = bigSeed(); all('New take of ' + d.name); }
      function reset() { d.finish = {}; if (d.kind !== 'file') d.settings = SL.cleanSettings(SL.MAKERS[d.maker].settings); all('Reset ' + d.name); }
      function restore() { d.maker = first.maker; d.settings = SL.clone(first.settings); d.seed = first.seed; d.finish = SL.clone(first.finish); d.loop = first.loop; all('Go back to the original ' + d.name); }
      /* Another kind of sound, in place. The name follows unless the person chose one. */
      function kind(maker) {
        var m = SL.MAKERS[maker], s = S.sound(id), old = s && SL.MAKERS[s.maker]; if (!s || s.kind === 'file') { S.newSound(maker); return; } if (s.maker === maker) return;
        var plain = s.name.replace(/ \d+$/, ''); if (s.from || plain === old.name || plain === 'New sound') d.name = S.freeName(m.name, S.project.sounds.filter(function (x) { return x.id !== id; }));
        d.maker = maker; d.settings = SL.cleanSettings(m.settings); commit('Make ' + d.name + ' from ' + m.name); load(true); soon();
      }

      /* ---- turning it into samples ----
         One render at a time, always the newest version, so a fast hand never piles up work. */
      function render(r) {
        var f, L = S.live;
        if (L.ctx) return L.withBuffer(r, 0, function (b) { return b; }).then(function (b) { if (!b) throw new Error('empty'); var c = [], i; for (i = 0; i < b.numberOfChannels; i++) c.push(b.getChannelData(i)); return { channels: c, seconds: b.duration, buffer: b }; });
        if (r.kind !== 'file') return SL.renderAsync({ type: 'sound', recipe: r, sr: 44100 }, true);
        f = S.files[r.audio]; if (!f) return Promise.reject(new Error('missing'));
        return new Promise(function (y) { setTimeout(function () { var c = SL.finishSound(f.channels.map(function (x) { return x.slice(); }), f.sr, { finish: r.finish, loop: !!r.loop, kind: 'file', seed: 1 }); y({ channels: c, seconds: c[0].length / f.sr }); }, 0); });
      }
      /* Knob turning makes many versions. Only the one on screen and the opened one are worth keeping in memory. */
      function forget(x) { if (!x || !x.buffer || (seen.first && seen.first.buffer === x.buffer)) return; var b = S.live.buffers, k; for (k in b) if (b[k] === x.buffer) delete b[k]; }
      function look(why) { if (!d) return; want = { r: SL.clone(d), why: why }; pump(); }
      function pump() {
        if (busy || !want) return; var w = want, slow; want = null; busy = true; slow = setTimeout(function () { say('Making the sound'); }, 150);
        function end() { clearTimeout(slow); busy = false; }
        render(w.r).then(function (b) { end(); if (w.r.id === id) { say(''); var old = seen.now; seen.now = b; clock(); if (sig(w.r) === sig(first)) seen.first = b; if (old && old.buffer !== b.buffer) forget(old); wave.redraw(); if (!want || w.why === 'drag') sound(w); } pump(); },
          function () { end(); if (w.r.id === id) { seen.now = null; say(w.r.kind === 'file' ? 'This recording is not on this device' : 'This sound could not be made'); wave.redraw(); } pump(); });
      }
      function sound(w) {
        var at = S.listenAt(), mine = at && at.id === id, t = performance.now();
        if (mine && at.loop && w.why !== 'look') { if (w.why === 'drag' && t - softAt < 260) return; softAt = t; S.listen(w.r, { loop: SL.isLoop(w.r), from: at.t, soft: true }); }
        else if (w.why === 'done' && auto && here()) S.listen(w.r, { loop: loops() });
      }
      function loops() { return SL.isLoop(d) && (d.kind === 'file' || loopOn); }
      function hearFirst() {
        if (S.listening() === id + FIRST) { S.listenStop(); return; } var at = S.listenAt(), r = SL.clone(first); r.id = id + FIRST;
        S.listen(r, { loop: SL.isLoop(r) && (r.kind === 'file' || loopOn), from: at && at.loop ? at.t : 0, soft: !!(at && at.loop) }); if (!seen.first) render(r).then(function (b) { seen.first = b; wave.redraw(); }, function () { });
      }
      function hear() { var r = SL.clone(d); S.listen(r, { loop: loops() }); }

      /* ---- the stage ---- */
      var name = h('input.mk-name', { type: 'text', maxlength: '60', 'aria-label': 'Name of this sound', tip: 'Tap to rename', oninput: function () { var v = name.value.trim(); if (v && v !== d.name) { d.name = v; commit('Rename to ' + v, 'name:' + id); } }, onchange: function () { var v = name.value.trim() || first.name; v = S.freeName(v, S.project.sounds.filter(function (x) { return x.id !== id; })); if (v !== d.name) { d.name = v; commit('Rename to ' + v, 'name:' + id); } name.value = d.name; }, onkeydown: function (e) { if (e.key === 'Enter') name.blur(); } });
      var peaks = { of: null };
      /* Loudest moment for every bar of the picture, worked out once per sound and width. */
      function bars(b, n) { if (peaks.of === b && peaks.n === n) return peaks.v; var v = new Float32Array(n), c = b.channels, len = c[0].length, i, a, z, s, k, p; for (i = 0; i < n; i++) { a = Math.floor(i / n * len); z = Math.max(a + 1, Math.floor((i + 1) / n * len)); s = Math.max(1, (z - a) / 160 | 0); p = 0; for (; a < z; a += s) for (k = 0; k < c.length; k++) p = Math.max(p, Math.abs(c[k][a])); v[i] = p; } peaks = { of: b, n: n, v: v }; return v; }
      var wave = ui.canvas(function (x, w, hh) {
        var at = S.listenAt(), old = at && at.id === id + FIRST, b = old && seen.first || seen.now, foot = 22, m = (hh - foot) / 2, i, v, n, p, step, t, f = at && (old || at.id === id) ? at.t / at.seconds : 0;
        x.fillStyle = '#333'; x.fillRect(0, m, w, 1); if (!b || note.indexOf('This') === 0) return;
        n = Math.floor(w / 4); v = bars(b, n); for (i = 0; i < n; i++) { p = Math.max(1, Math.sqrt(v[i]) * (hh - foot - 6)); x.fillStyle = f && i / n < f ? '#ce3029' : old ? '#8d8d8a' : '#fff'; x.fillRect(i * w / n, m + .5 - p / 2, 3, p); }
        /* seconds along the bottom */
        step = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 30, 60].find(function (s) { return s / b.seconds * w >= 72; }) || 120; x.font = '13px Inter, system-ui, sans-serif'; x.textBaseline = 'alphabetic';
        for (t = 0; t < b.seconds; t += step) { p = t / b.seconds * w; if (p > w - 34) break; x.fillStyle = '#4a4a4a'; x.fillRect(Math.round(p), hh - 17, 1, 17); x.fillStyle = '#a9a9a6'; x.fillText(+t.toFixed(2) + (t ? '' : ' s'), Math.round(p) + 6, hh - 3); }
      });
      var says = h('div.mk-says', { role: 'status', hidden: true });
      function say(t) { if (note === t) return; note = t; says.textContent = t; says.hidden = !t; }
      var play = ui.button('Play sound', { kind: 'red', icon: 'play', tip: 'Plays this sound from its start', on: hear }), stop = ui.button('Stop', { icon: 'stop', tip: 'Stops what you are listening to', on: function () { S.listenStop(); } });
      var loop = ui.toggle({ label: 'Loop', tip: 'Keeps the sound going round without a gap' }, true, function (v) { var at = S.listenAt(); if (d.kind === 'file') { d.loop = v; commit((v ? 'Loop ' : 'Play once: ') + d.name); look('look'); } else loopOn = v; if (at && at.id === id) hear(); });
      var time = h('span.mk-time'), hearOld = ui.button('Hear original', { tip: 'Plays the sound as it was when you opened it', on: hearFirst }), back = ui.button('Go back to original', { tip: 'Puts back the sound as it was when you opened it', on: function () { restore(); } });
      var stage = h('div.stage.mk-stage', h('div.mk-head', h('div.mk-title', name, ui.icon('edit')), ui.button('Duplicate', { icon: 'copy', tip: 'Makes a copy, so you can change one and keep the other', on: function () { S.copySound(id); } }), S.placeSound && ui.button('Add to map', { icon: 'pin', tip: 'Puts this sound on the map in the Place area', on: function () { S.toMap(id); } })),
        h('div.mk-wave', wave.el, says), h('div.mk-move', play, stop, loop, time, h('div.mk-ab', { role: 'group', 'aria-label': 'Compare' }, hearOld, back)));

      function clock() { var at = S.listenAt(), on = at && (at.id === id || at.id === id + FIRST), all = on ? at.seconds : seen.now ? seen.now.seconds : 0, n = all < 2 ? 2 : 1, t = (on ? at.t.toFixed(n) + ' / ' : '') + all.toFixed(n) + ' s'; if (time.textContent !== t) time.textContent = t; return on; }
      function frame() { if (!running) return; wave.paint(); if (!clock() || !here()) { running = false; paintPlay(); return; } requestAnimationFrame(frame); }
      function paintPlay() { var on = S.listening(), any = on === id || on === id + FIRST; stop.disabled = !any; hearOld.setAttribute('aria-pressed', on === id + FIRST); clock(); wave.redraw(); if (any && !running && here()) { running = true; requestAnimationFrame(frame); } }
      function paintHead() { if (!d) return; if (document.activeElement !== name) name.value = d.name; loop.hidden = !(d.kind === 'file' || SL.isLoop(d)); loop.set(d.kind === 'file' ? !!d.loop : loopOn); var same = sig(d) === sig(first); hearOld.disabled = back.disabled = same; }

      /* ---- quick changes ---- */
      var amount = ui.slider({ label: 'Strength', tip: 'How far Small change may move the knobs', value: .2, min: .02, max: .6, step: .01, unit: '%' }, strength, function (v) { strength = v; });
      var tools = h('div.mk-tools', ui.button('Surprise me', { kind: 'main-act', icon: 'dice', tip: 'Turns every knob to a random place', on: surprise }), ui.button('New take', { icon: 'loop', tip: 'Same knobs, but the random details fall differently', on: take }), ui.button('Small change', { tip: 'Moves the knobs a little, for a close cousin of this sound', on: nudge }), amount, ui.button('Reset', { icon: 'undo', tip: 'Puts every knob back to where this kind of sound starts', on: reset }));

      /* ---- knobs ---- */
      function section(title, spec, values, where, into) {
        var pick = [], turn = [], flip = [];
        Object.keys(spec).forEach(function (k) { var s = spec[k], c = into[k] = ui.control(s.options && s.label === title ? Object.assign({ bare: true }, s) : s, values[k], turned(where, k, s), true); (s.options ? pick : typeof s.value === 'boolean' ? flip : turn).push(c); });
        return h('section.mk-section', h('h3', title), h('div.mk-set', pick, turn.length ? h('div.knobs', turn) : null, flip.length ? h('div.mk-flips', flip) : null));
      }
      var title = h('h2'), own = h('div.mk-own'), done = h('div.mk-own');
      var switchAuto = ui.toggle({ label: 'Play after each change', tip: 'Plays the sound again when you let go of a knob' }, auto, function (v) { auto = v; });
      var change = ui.button('Change kind', { kind: 'mk-jump', icon: 'down', tip: 'Jumps to the list of kinds below', on: function () { side.scrollIntoView({ behavior: 'smooth' }); } });
      var list = kindList(kind), panelTitle = h('h3', 'Start from'), side = h('aside.mk-side', { 'aria-label': 'Kinds of sound' }, h('div.mk-kinds', panelTitle, list));
      function buildKnobs() {
        var m = SL.MAKERS[d.maker], file = d.kind === 'file', parts = {}, order = []; controls = {}; finish = {}; built = file ? 'file' : d.maker;
        title.textContent = file ? 'Your own recording' : m.name; tools.classList.toggle('file', file); panelTitle.textContent = file ? 'Start a new sound' : 'Start from';
        if (file) ui.fill(own, h('p.note.mk-file', 'This is a recording or a file you added, so it has no knobs of its own. Shape it with the finishing knobs.'));
        else { Object.keys(m.settings).forEach(function (k) { var s = m.settings[k].section || 'Sound'; if (!parts[s]) { parts[s] = {}; order.push(s); } parts[s][k] = m.settings[k]; }); ui.fill(own, order.map(function (s) { return section(s === m.name ? 'Main' : s, parts[s], d.settings, 'settings', controls); })); }
        ui.fill(done, section('Finishing', SL.FINISH, SL.cleanSettings(SL.FINISH, d.finish), 'finish', finish));
        list.querySelectorAll('.mk-kind').forEach(function (b) { b.setAttribute('aria-pressed', !file && b.getAttribute('data-maker') === d.maker); });
      }
      function paintKnobs() { if (built !== (d.kind === 'file' ? 'file' : d.maker)) { buildKnobs(); return; } var f = SL.cleanSettings(SL.FINISH, d.finish), k; for (k in controls) controls[k].set(d.settings[k]); for (k in finish) finish[k].set(f[k]); }

      /* ---- nothing to shape yet ---- */
      function fromKind(m) { S.newSound(m); soon(); }
      var none = h('div.mk-none', h('div.stage.mk-hello', h('h1', 'What do you want to hear?'), h('p.note', 'Pick a kind of sound to shape, or add a ready one from the library.'), h('div.mk-hellos',
        ui.button('Surprise me', { kind: 'red', icon: 'dice', tip: 'A random kind of sound with random knobs', on: function () { var ks = Object.keys(SL.MAKERS), m = SL.MAKERS[ks[Math.floor(Math.random() * ks.length)]]; S.addSound({ name: m.id === 'scratch' ? 'New sound' : m.name, maker: m.id, settings: SL.shuffleSettings(m.settings, {}, 1), seed: bigSeed() }, { copy: true }); soon(); } }),
        ui.button('Open the library', { tip: 'Ready sounds to listen to and add', on: function () { S.showSounds('library'); if (innerWidth <= 1000) document.querySelector('.side').scrollIntoView({ behavior: 'smooth' }); } }))), kindList(fromKind));
      var full = h('div.mk-full', stage, tools, h('div.mk-body', h('div.mk-main', h('div.mk-bar', title, change, switchAuto), own, done), side));
      el.classList.add('mk'); el.append(none, full);

      /* Shows whatever is picked, and catches up with changes made elsewhere (undo, the list, another panel). */
      function load(force) {
        var s = S.sound(S.pick.sound) || S.project.sounds[0], was = sig(d), other; none.hidden = !!s; full.hidden = !s; if (!s) { id = d = null; seen = { now: null, first: null }; return; }
        other = s.id !== id; if (other) { var on = S.listening(); if (on && id && on.indexOf(id) === 0) S.listenStop(); forget(seen.now); id = s.id; first = SL.clone(s); seen = { now: null, first: null }; say(''); } if (turning && !other) return;
        d = SL.clone(s); d.finish = d.finish || {}; if (other || force || built !== (d.kind === 'file' ? 'file' : d.maker)) buildKnobs(); else paintKnobs(); paintHead(); paintPlay(); if (other || was !== sig(d)) look(other ? 'look' : 'undo');
      }
      S.on('pick', function (k) { if (here() && (k === 'sound' || k === 'all')) { turning = false; load(); } }); S.on('project', function (e) { if (here() && e.from !== 'make' && ['sounds', 'all'].indexOf(e.what) >= 0) load(); }); S.on('listen hearing heard light', function () { if (d) paintPlay(); }); S.on('files', function () { if (here() && d && d.kind === 'file' && !seen.now) look('look'); });
      this.show = function () { load(); }; this.hide = function () { clearTimeout(later); S.listenStop(); };
    },
  });
})();
