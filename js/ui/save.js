/* The Save area: your project, sound files, songs, the live version for games, and how this device is coping. */
(function () {
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio, K = SL.pack, D = SL.dsp;
  var picked = {}, opts = { inside: true, takes: 1, song: 'once', seconds: 30, music: true, scene: true }, busy = null, el = {}, showing = false;

  function size(n) { return n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB'; }
  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function songSeconds(g) { return g.bars * g.beats * 60 / g.bpm; }
  function isPicked(s) { return picked[s.id] !== false; }
  function chosen() { return S.project.sounds.filter(isPicked); }
  function isStep(s) { var m = S.project.steps.surfaces, k; for (k in m) if (m[k] === s.id) return true; return /step/i.test(s.maker || '') || /^step-/.test(s.from || ''); }
  function wav(r) { return D.wav(r.channels, r.sr, r.loop); }
  function render(s, take) { return s.kind === 'file' ? new Promise(function (y) { y(K.render(s, S.files)); }) : SL.renderAsync({ type: 'sound', recipe: s, sr: 44100, seedShift: take || 0 }, true); }

  /* One long job at a time, with a bar and a way out. fn(step) gives a promise of [file name, data].
     When it took long the browser may no longer accept a save it was not just asked for, so a Save button appears instead. */
  function job(host, text, fn) {
    if (busy) { ui.toast('One thing at a time. ' + busy.text + ' is still going'); return; }
    var me = busy = { text: text, off: false }, t0 = Date.now(), fill = h('i'), label = h('span', text), cancel = ui.button('Cancel', { kind: 'quiet', on: function () { me.off = true; end(); ui.toast('Stopped'); } });
    function end() { if (busy === me) busy = null; host.textContent = ''; paintBusy(); }
    function step(f, words) { if (me.off) throw new Error('stopped'); fill.style.transform = 'scaleX(' + SL.clamp(f, 0, 1).toFixed(3) + ')'; if (words) label.textContent = words; }
    ui.fill(host, h('div.sv-job', { role: 'status' }, h('div.sv-job-text', label, h('div.sv-bar', fill)), cancel)); paintBusy(); step(.02);
    return Promise.resolve().then(function () { return fn(step); }).then(function (out) {
      if (me.off || !out) return; if (Date.now() - t0 < 3500) { end(); return S.saveFile(out[0], out[1]); }
      busy = null; paintBusy(); var n = out[1].byteLength || out[1].length || 0;
      ui.fill(host, h('div.sv-job.ready', h('div.sv-job-text', h('span', h('b', out[0]), ' is ready, ' + size(n))), ui.button('Save it', { kind: 'main-act', icon: 'save', tip: 'Puts the finished file on this device', on: function () { S.saveFile(out[0], out[1]).then(function (ok) { if (ok) host.textContent = ''; }); } }), ui.iconButton('close', 'Dismiss', { on: function () { host.textContent = ''; } })));
    }).catch(function (e) { if (me.off) return; end(); console.warn(e); ui.toast('That did not work: ' + (e && e.message || 'no reason given'), true); });
  }
  function paintBusy() { if (el.root) el.root.classList.toggle('sv-busy', !!busy); [].forEach.call(el.root ? el.root.querySelectorAll('[data-job]') : [], function (b) { b.disabled = !!busy || b._empty; }); }
  function jobButton(text, o) { var b = ui.button(text, o); b.setAttribute('data-job', ''); return b; }
  function inTurn(list, fn) { return list.reduce(function (p, x, i) { return p.then(function (out) { return fn(x, i).then(function (r) { return out.concat(r); }); }); }, Promise.resolve([])); }

  /* ---- 1 project ---- */
  function projectBox() {
    el.name = h('input.sv-name', { type: 'text', maxlength: '60', 'aria-label': 'Project name', oninput: function () { S.change('Project name', function (p) { p.name = el.name.value || 'My soundscape'; }, { key: 'name', what: 'name', from: 'save' }); } });
    el.sum = h('p.sv-sum'); el.saved = h('p.sv-state', { 'aria-live': 'polite' }, h('i'), h('span'));
    var inside = ui.toggle({ label: 'Recordings inside', tip: 'Puts your recordings in the project file, so it works on another device. Makes the file bigger' }, opts.inside, function (v) { opts.inside = v; });
    var ex = examples();
    return h('section.stage.sv-top', h('div.sv-top-grid',
      h('div', h('label.sv-label', { tip: 'The name of this project, also used for the file' }, h('span', 'Project name'), el.name), el.sum, el.saved),
      h('div.sv-acts', ui.button('Save project file', { icon: 'save', kind: 'sv-white', tip: 'One small file with everything in it. Open it here again, on any device, or hand it to an AI agent', on: function () { S.saveFile(K.fileName(S.project.name, 'soundscape') + '.json', JSON.stringify(opts.inside ? K.embed(S.project, S.files) : S.project, null, 1)); } }),
        ui.button('Open project file', { icon: 'open', tip: 'Opens a project file from this device. Undo brings the current one back', on: function () { S.openFile(); } }),
        ui.button('New project', { icon: 'plus', tip: 'Starts with an empty map and no sounds. Undo brings the current one back', on: function () { S.replace(SL.emptyProject(), 'New project'); ui.toast('New project. Undo brings the last one back'); } }), inside,
        ui.button('Save as shared asset', { icon: 'save', tip: 'A file that Paintloop and Propbench can use too: this soundscape, one sound or one song', on: function () { S.saveShared(); } }),
        ui.button('Open shared asset', { icon: 'open', tip: 'Opens a sound, a song or a soundscape saved as a shared asset', on: function () { S.openShared(); } }))),
      ex.length ? h('div.sv-ex', h('span.sv-label', 'Examples'), ex.map(function (e) { return ui.button(e.name, { tip: e.tip || 'Opens this example. Undo brings your project back', on: function () { var p = e.project || e.make || e.build; S.replace(SL.clone(typeof p === 'function' ? p() : p), 'Open ' + e.name); ui.toast('Opened ' + e.name + '. Undo brings your project back'); } }); })) : null);
  }
  function examples() { var l = (S.examples || []).slice(); if (S.demo && !l.length) l.push({ name: 'Demo scene', tip: 'The scene Soundloft starts with. Undo brings your project back', project: S.demo }); return l; }
  function paintProject() {
    var p = S.project, n = K.usedAudio(p).length; if (document.activeElement !== el.name) el.name.value = p.name;
    el.sum.textContent = [count(p.sounds.length, 'sound'), count(p.songs.length, 'song'), count(p.map.items.length, 'spot') + ' on the map', count(p.links.length, 'link')].concat(n ? [count(n, 'recording')] : []).join('  /  '); paintSaved();
  }
  function paintSaved() { if (!el.saved) return; el.saved.className = 'sv-state ' + S.saved.state; el.saved.lastChild.textContent = S.saved.text; }

  /* ---- 2 sound files ---- */
  var ZIPPED = S.inFrame ? ' (WAV in a zip)' : '';
  function soundsBox() {
    el.list = h('div.sv-list'); el.soundJob = h('div'); el.picked = h('span.note');
    el.all = jobButton('Save all as a zip', { icon: 'save', kind: 'main-act', tip: 'Every ticked sound as a WAV file, in one zip', on: saveSounds });
    el.takes = ui.choice({ label: 'Footstep takes', tip: 'Several versions of each footstep, so walking does not sound like a machine', options: [[1, '1'], [2, '2'], [4, '4'], [8, '8']] }, opts.takes, function (v) { opts.takes = v; });
    return panel('Sound files', 'WAV files work in every game engine and video editor. Loops carry loop marks', h('div.sv-bar-row', ui.button('All', { kind: 'quiet', tip: 'Tick every sound', on: function () { tick(true); } }), ui.button('None', { kind: 'quiet', tip: 'Untick every sound', on: function () { tick(false); } }), el.picked), el.list, h('div.sv-foot', el.takes, el.all), el.soundJob);
  }
  function tick(v) { S.project.sounds.forEach(function (s) { picked[s.id] = v; }); paintSounds(); }
  function soundRow(s) {
    var on = isPicked(s), loop = SL.isLoop(s), secs = s.kind === 'file' ? s.seconds : null;
    return h('div.sv-row', h('button.sv-tick', { type: 'button', role: 'checkbox', 'aria-checked': String(on), 'aria-label': 'Include ' + s.name, tip: 'Include this sound in the zip', onclick: function (e) { picked[s.id] = !isPicked(s); e.currentTarget.setAttribute('aria-checked', String(isPicked(s))); paintPicked(); } }, h('i', ui.icon('check'))),
      h('div.sv-what', h('b', s.name), h('span', loop ? 'Loop' : s.kind === 'file' ? 'Recording, ' + (secs || 0).toFixed(1) + ' s' : 'One time')),
      ui.iconButton('play', 'Hear ' + s.name, { tip: 'Plays this sound', on: function () { S.hear(s); } }), saveOne(s));
  }
  function saveOne(s) { var b = jobButton('Save', { icon: 'save', kind: 'quiet', tip: S.inFrame ? 'Saves this sound as a WAV file inside a zip' : 'Saves this sound as a WAV file', on: function () { job(el.soundJob, 'Making ' + s.name, function () { return takes(s).then(function (l) { return l.length > 1 ? [K.fileName(s.name) + '.zip', K.zip(l)] : S.inFrame ? [K.fileName(s.name) + '.zip', K.zip(l)] : [l[0][0], l[0][1]]; }); }); } }); b.setAttribute('aria-label', 'Save ' + s.name); return b; }
  function takes(s) { var n = isStep(s) && s.kind !== 'file' && !SL.isLoop(s) ? opts.takes : 1, l = [], i; for (i = 0; i < n; i++) l.push(i); return inTurn(l, function (i) { return render(s, i).then(function (r) { return [[K.fileName(s.name) + (n > 1 ? ' ' + (i + 1) : '') + (r.loop ? ' loop' : '') + '.wav', wav(r)]]; }); }); }
  function saveSounds() { var l = chosen(); job(el.soundJob, 'Making ' + count(l.length, 'sound'), function (step) { return inTurn(l, function (s, i) { step(i / l.length, 'Making ' + s.name + ', ' + (i + 1) + ' of ' + l.length); return takes(s); }).then(function (f) { step(.97, 'Packing the zip'); return [K.fileName(S.project.name) + ' sounds.zip', K.zip(f)]; }); }); }
  function paintPicked() { var n = chosen().length, t = S.project.sounds.length; el.picked.textContent = t ? n + ' of ' + t + ' ticked' : ''; el.all.lastChild.textContent = n === t || !n ? 'Save all as a zip' : 'Save ' + n + ' as a zip'; el.all._empty = !n; el.all.disabled = !n || !!busy; }
  function paintSounds() { ui.fill(el.list, S.project.sounds.length ? S.project.sounds.map(soundRow) : h('p.empty', 'No sounds yet. Add some in the Make area.')); paintPicked(); paintBusy(); }

  /* ---- songs ---- */
  function songsBox() {
    el.songs = h('div.sv-list'); el.songJob = h('div');
    var how = ui.choice({ label: 'Save songs as', tip: 'How each song is written to a file', options: [['once', 'Whole song once', 'Plays through and rings out at the end'], ['loop', 'Seamless loop', 'Starts again without a gap. Carries loop marks'], ['parts', 'Each part on its own', 'One loop per instrument, so a game can bring them in one by one']] }, opts.song, function (v) { opts.song = v; });
    return panel('Songs', 'Music as WAV files, for anywhere that cannot play the live version', how, el.songs, el.songJob);
  }
  function songRow(g) {
    var save = jobButton('Save', { icon: 'save', kind: 'quiet', tip: 'Saves this song the way chosen above' + ZIPPED, on: function () { saveSong(g); } }); save.setAttribute('aria-label', 'Save ' + g.name);
    return h('div.sv-row.song', h('div.sv-what', h('b', g.name), h('span', S.clock(songSeconds(g)) + ', ' + count(g.tracks.length, 'part'))), save);
  }
  function saveSong(g) {
    var how = opts.song, base = K.fileName(g.name, 'song');
    job(el.songJob, 'Making ' + g.name, function (step) {
      var tr = g.tracks.filter(function (t) { return !t.muted; }), l = how === 'parts' ? tr : [null];
      return inTurn(l, function (t, i) { step(.05 + .9 * i / l.length, t ? 'Making ' + t.name + ', ' + (i + 1) + ' of ' + l.length : 'Making ' + g.name); return SL.renderAsync({ type: 'song', song: g, sr: 44100, loop: how !== 'once', only: t ? t.id : undefined }, true).then(function (r) { return [[base + (t ? ' ' + K.fileName(t.name) : '') + (how === 'once' ? '' : ' loop') + '.wav', wav(r)]]; }); })
        .then(function (f) { return f.length > 1 || S.inFrame ? [base + (how === 'parts' ? ' parts' : '') + '.zip', K.zip(f)] : f[0]; });
    });
  }
  function paintSongs() { ui.fill(el.songs, S.project.songs.length ? S.project.songs.map(songRow) : h('p.empty', 'No songs yet. Make one in the Music area.')); paintBusy(); }

  /* ---- record the scene ---- */
  function sceneBox() {
    el.sceneJob = h('div');
    return panel('Record the scene', 'Everything you hear on the map with its music, as one sound file. Uses the weather, time and place you have set now',
      ui.slider({ label: 'Length', tip: 'How long the recording lasts', min: 5, max: 180, step: 5, unit: 's', value: 30 }, opts.seconds, function (v) { opts.seconds = v; }),
      h('div.sv-two', ui.toggle({ label: 'Map sounds', tip: 'Includes the sounds on the map' }, opts.scene, function (v) { opts.scene = v; }), ui.toggle({ label: 'Music', tip: 'Includes the song that is playing' }, opts.music, function (v) { opts.music = v; })),
      h('div.sv-foot', jobButton('Record the scene', { icon: 'sound', kind: 'main-act', tip: 'Makes the file faster than listening to it' + ZIPPED, on: saveScene })), el.sceneJob);
  }
  function saveScene() {
    if (!opts.scene && !opts.music) { ui.toast('Switch on the map sounds or the music first'); return; } var sec = opts.seconds;
    job(el.sceneJob, 'Setting up the scene', function (step) {
      return SL.Live.record(S.project, { seconds: sec, files: S.files, music: opts.music, scene: opts.scene, values: S.live.values, at: S.live.at, progress: function (f) { step(.1 + f * .5, f < 1 ? 'Playing the scene' : 'Mixing it down'); } })
        .then(function (r) { step(.95, 'Writing the file'); var n = K.fileName(S.project.name) + ' scene', w = D.wav(r.channels, r.sr); return S.inFrame ? [n + '.zip', K.zip([[n + '.wav', w]])] : [n + '.wav', w]; });
    });
  }

  /* ---- 3 for games ---- */
  function gamesBox() {
    el.code = h('div.sv-codes'); el.gameJob = h('div');
    return panel('For your games', 'The live version plays your project inside a web page or browser game. It reacts to weather, time, place and movement, just like here',
      h('div.sv-foot.first', S.canSaveLive() ? jobButton('Save live version', { icon: 'save', kind: 'main-act', tip: 'A zip with the player, your project, a working example page and a short guide', on: function () { job(el.gameJob, 'Packing the live version', liveZip); } }) : h('p.note', 'Open soundloft.html from the dist folder to save the live version.')), el.gameJob, el.code);
  }
  function liveZip() {
    return S.engineParts().then(function (parts) { var p = K.embed(S.project, S.files), n = K.fileName(p.name, 'soundscape'); return [n + ' live.zip', K.zip([['soundloft-live.js', K.live(SL, parts)], ['project.json', JSON.stringify(p, null, 1)], ['example.html', K.example(p)], ['README.md', K.readme(p)]])]; });
  }
  function copy(text) {
    function old() { var t = h('textarea'); t.value = text; t.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(t); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); return ok; }
    function done(ok) { ui.toast(ok ? 'Copied' : 'Copying is blocked here. Select the code and copy it by hand', !ok); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(old()); }); else done(old());
  }
  function paintCode() { ui.fill(el.code, K.snippets(S.project).map(function (c) { return h('div.stage.sv-code', h('div.sv-code-top', h('b', c[0]), ui.button('Copy', { icon: 'copy', tip: c[1], on: function () { copy(c[2]); } })), h('pre', { tabindex: '0', 'aria-label': 'Code: ' + c[0] }, c[2])); })); }

  /* ---- 4 this device ---- */
  var beat = null, clickBuffer = null, flash = 0;
  function click() {
    var L = S.live, c = L.ctx, sr = c.sampleRate, i, b; if (!clickBuffer || clickBuffer.sampleRate !== sr) { clickBuffer = c.createBuffer(1, Math.round(sr * .04), sr); b = clickBuffer.getChannelData(0); for (i = 0; i < b.length; i++) b[i] = .7 * Math.sin(i / sr * 6.2832 * 1500) * Math.exp(-i / sr * 140); }
    var s = c.createBufferSource(); s.buffer = clickBuffer; s.connect(L.bus); s.start();
  }
  function awake() { return S.live.running && S.live.ctx && S.live.ctx.state === 'running'; }
  function deviceBox() {
    el.pad = h('button.sv-pad', { type: 'button', tip: 'A click plays the moment you press. If you hear it late, this device adds a delay' }, h('b', 'Tap and listen'), h('span', 'The click should land with your finger')); el.delay = h('b'); el.ok = h('b'); el.voices = h('b');
    var now = 0; el.pad.addEventListener('pointerdown', function () { if (!awake()) return; now = Date.now(); click(); lit(); });
    el.pad.addEventListener('click', function () { if (Date.now() - now < 1000 && now) { now = 0; return; } S.wake().then(function () { click(); lit(); paintHealth(); }); });
    el.light = ui.toggle({ label: 'Lighter sound', tip: 'Simpler echo, fewer sounds at once. Try it when sound crackles or stops' }, S.live.light, function (v) { S.setLight(v); paintHealth(); });
    return panel('On this device', 'Tablets and wireless headphones add a delay between a tap and its sound', el.pad,
      h('div.sv-health', h('div', { tip: 'What the browser reports. Wireless headphones can add more than it knows about' }, h('span', 'Tap to sound'), el.delay), h('div', { tip: 'Whether this device makes the sound in time, or loses pieces of it' }, h('span', 'Keeping up'), el.ok), h('div', { tip: 'Sounds and music notes you can hear right now' }, h('span', 'Playing now'), el.voices)),
      el.light, h('p.note', 'These numbers are the browser\'s own guess. Only your ears can judge the delay.'));
  }
  function lit() { el.pad.classList.add('lit'); clearTimeout(flash); flash = setTimeout(function () { el.pad.classList.remove('lit'); }, 110); }
  function paintHealth() {
    if (!el.delay) return; var a = awake(), x = a ? S.live.health() : null, ms = x && Math.round(x.delay * 1000); el.delay.textContent = !a ? 'Tap first' : ms ? ms + ' ms' : 'Not told'; el.ok.textContent = !a ? 'Tap first' : x.behind > .02 ? 'No' : 'Yes'; el.ok.className = a && x.behind > .02 ? 'bad' : ''; el.voices.textContent = a ? String(x.voices) : '0'; el.light.set(S.live.light);
  }

  /* ---- 5 one file ---- */
  function selfBox() {
    if (!S.canCopySelf()) return null; el.selfJob = h('div');
    return panel('Soundloft to keep', 'The whole studio as one web page. Open it in a browser on any computer, with or without the internet', h('div.sv-foot.first', jobButton('Save Soundloft as one file', { icon: 'save', tip: 'One html file. Save your project file too, because the copy starts with its own memory', on: function () { job(el.selfJob, 'Packing Soundloft', function () { return S.ownPage().then(function (t) { return ['soundloft.html', t]; }); }); } })), el.selfJob);
  }

  function panel(title, tip) { var s = h('section.sv-panel', h('h2', { tip: tip }, title)); for (var i = 2; i < arguments.length; i++) if (arguments[i]) s.appendChild(arguments[i]); return s; }
  function paintAll() { if (!el.root) return; paintProject(); paintSounds(); paintSongs(); paintCode(); paintHealth(); }

  S.addTab({
    id: 'save', label: 'Save', tip: 'Sound files, your project, and a version for games', side: false,
    build: function (root) { el.root = root; root.classList.add('sv'); root.append(projectBox(), h('div.sv-cols', h('div.sv-col', soundsBox(), songsBox(), sceneBox()), h('div.sv-col', gamesBox(), deviceBox(), selfBox()))); },
    show: function () { showing = true; paintAll(); clearInterval(beat); beat = setInterval(paintHealth, 500); },
    hide: function () { showing = false; clearInterval(beat); },
  });
  S.on('project', function (e) { if (!showing || !el.root) return; if (e.from === 'save') { paintProject(); return; } if (e.what === 'volume' || e.key && /^vol/.test(e.key)) return; paintAll(); });
  S.on('saved', paintSaved); S.on('light', paintHealth);
})();
