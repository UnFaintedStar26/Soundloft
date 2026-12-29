/* The live player. The studio and your games use this same code, so what you hear in the studio is what a game plays.
   const loft = new Soundloft.Live(project);  button.onclick = () => loft.start();  loft.set('rain', .8);  loft.walkTo(3, 5);  loft.play('Coin'); */
(function (root) {
  var SL = root.Soundloft, D = SL.dsp;

  function Live(project, o) {
    o = o || {};
    this.o = o; this.light = !!o.light; this.ctx = o.context || null; this.running = false; this.values = {}; this.manual = {}; this.buffers = {}; this.pending = {}; this.files = o.files || {};
    this.voices = []; this.items = {}; this.edges = {}; this.listeners = {}; this.stepAt = 0; this.stepSide = 1; this.solo = null; this.musicOn = o.music !== false; this.sceneOn = o.scene !== false; this.missing = 0; this.linkSmooth = {}; this.lastTick = 0;
    this.setProject(project || SL.emptyProject());
  }
  var P = Live.prototype;
  P.on = function (n, f) { (this.listeners[n] = this.listeners[n] || []).push(f); return this; };
  P.emit = function (n, a) { (this.listeners[n] || []).forEach(function (f) { f(a); }); };
  P.now = function () { return this.offline ? this.vt : this.ctx ? this.ctx.currentTime : 0; };

  /* Swap in an edited project while playing. Only what changed is touched. */
  P.setProject = function (p) {
    this.project = p; var v = this.values, k, self = this;
    for (k in SL.DRIVERS) if (v[k] === undefined) v[k] = p.drivers[k] === undefined ? SL.DRIVERS[k].value : p.drivers[k];
    p.custom.forEach(function (c) { if (v[c.id] === undefined) v[c.id] = c.value; });
    if (!this.at) this.at = SL.clone(p.map.listener);
    this.byId = {}; p.sounds.forEach(function (s) { self.byId[s.id] = s; });
    if (this.running) { glide(this.master.gain, this.loud(), this.now(), .03); this.sync(); }
  };

  /* The master volume, held between 0 and 1 whatever a project says. */
  P.loud = function () { return SL.clamp(this.project.volume === undefined ? .8 : this.project.volume, 0, 1); };

  /* ---- the safe output chain: mix > gentle limiter > hard ceiling > your volume > speakers ---- */
  function chain(o, c, to) {
    var n = 2049, curve = new Float32Array(n), i, x, a, top = SL.CEILING, knee = .6;
    for (i = 0; i < n; i++) { x = (i / (n - 1) * 2 - 1); a = Math.abs(x); a = a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)); curve[i] = x < 0 ? -Math.min(a, top) : Math.min(a, top); }
    o.bus = c.createGain(); o.comp = c.createDynamicsCompressor(); o.trim = c.createGain(); o.ceil = c.createWaveShaper(); o.master = c.createGain(); o.meter = c.createAnalyser();
    o.comp.threshold.value = -12; o.comp.knee.value = 9; o.comp.ratio.value = 14; o.comp.attack.value = .003; o.comp.release.value = .18; o.trim.gain.value = .55; o.ceil.curve = curve; o.master.gain.value = 0; o.meter.fftSize = 1024;
    o.bus.connect(o.comp); o.comp.connect(o.trim); o.trim.connect(o.ceil); o.ceil.connect(o.master); o.master.connect(o.meter); o.master.connect(to);
  }
  P.build = function () {
    var c = this.ctx;
    /* With a shared output, this player only mixes. The one limiter of the output takes care of all players together. */
    if (this.o.shared) { this.bus = c.createGain(); this.master = c.createGain(); this.meter = c.createAnalyser(); this.master.gain.value = 0; this.meter.fftSize = 1024; this.bus.connect(this.master); this.master.connect(this.meter); this.master.connect(this.o.shared.bus); } else chain(this, c, this.o.output || c.destination);
    this.soundBus = c.createGain(); this.musicBus = c.createGain(); this.musicTone = c.createBiquadFilter(); this.placeTone = c.createBiquadFilter(); this.send = c.createGain();
    this.musicTone.type = this.placeTone.type = 'lowpass'; this.musicTone.frequency.value = this.placeTone.frequency.value = Math.min(18880, c.sampleRate * .45);
    this.soundBus.connect(this.placeTone); this.placeTone.connect(this.bus); this.musicBus.connect(this.musicTone); this.musicTone.connect(this.bus);
    this.musicSend = c.createGain(); this.musicSend.gain.value = .9; this.musicRoom = this.room(2.4, .45, 5); this.musicSend.connect(this.musicRoom.input); this.musicRoom.output.connect(this.musicTone);
    this.rooms = {}; this.placeNow = null; this.musicBus.gain.value = this.project.musicVolume;
  };
  P.room = function (seconds, damp, seed) {
    var c = this.ctx, k = c.createConvolver(), g = c.createGain(), b, sr = c.sampleRate, imp;
    k.normalize = false; imp = D.impulse(sr, Math.min(seconds, this.light ? 1.2 : 4), damp, SL.rng(seed || 3)); b = c.createBuffer(2, imp[0].length, sr); b.copyToChannel(imp[0], 0); b.copyToChannel(imp[1], 1); k.buffer = b; k.connect(g);
    return { input: k, output: g };
  };

  /* Call this from a tap or click. Browsers stay silent until then. Returns a promise. */
  var WAKERS = ['pointerdown', 'pointerup', 'click', 'keydown'];
  P.start = function () {
    var self = this, C = root.AudioContext || root.webkitAudioContext;
    if (!this.ctx) { if (!C) return Promise.reject(new Error('This browser cannot play sound')); try { this.ctx = new C({ latencyHint: this.light ? 'balanced' : 'interactive' }); } catch (e) { this.ctx = new C(); } this.own = true; }
    if (!this.master) {
      this.build();
      /* A phone call, another app or a locked screen can pause the sound. The next look or tap brings it back. For touch only the end of a tap counts as one, so listen for that too. */
      if (root.document && !this.offline) { this._wake = function () { if (!self.running) return; if (root.document.visibilityState !== 'visible') { self.tick(); return; } if (self.ctx.state !== 'running') { self._h = null; self.ctx.resume().catch(function () { }); } }; root.document.addEventListener('visibilitychange', this._wake); WAKERS.forEach(function (n) { root.addEventListener(n, self._wake, true); }); }
    }
    clearTimeout(this.nap); var ready = this.offline || (this.ctx.state === 'running' && !this.asleep) ? Promise.resolve() : (this._h = null, this.ctx.resume()); this.asleep = false;
    if (!this.running) { this.master.gain._to = this.loud(); this.master.gain.setTargetAtTime(this.loud(), this.now(), .08); } this.running = true;
    if (!this.timer && !this.offline) this.timer = setInterval(function () { self.tick(); }, 33);
    this.sync(); this.emit('state', true);
    return Promise.resolve(ready).then(function () { return self; });
  };
  /* A second after stopping, the sound system itself goes to sleep, so a page left open costs no battery. start wakes it. */
  P.stop = function () { if (!this.running) return; var self = this; this.running = false; if (this.own) this.nap = setTimeout(function () { self.asleep = true; try { self.ctx.suspend().catch(function () { }); } catch (e) { } }, 1200); clearInterval(this.timer); this.timer = null; this.master.gain.setTargetAtTime(0, this.now(), .04); this.voices.slice().forEach(function (v) { self.end(v, .15); }); this.items = {}; if (this.player) { this.player.stop(.15); this.player = null; } this.emit('state', false); };
  /* Finished for good: stops, then frees every node, buffer, timer and listener. */
  P.close = function () { this.stop(); clearTimeout(this.nap); if (this._wake) { root.document.removeEventListener('visibilitychange', this._wake); WAKERS.forEach(function (n) { root.removeEventListener(n, this._wake, true); }, this); this._wake = null; } var c = this.ctx, own = this.own, old = [this.musicRoom, this.placeRoom].reduce(function (l, r) { return r ? l.concat(r.input, r.output) : l; }, []), self = this;
    ['bus', 'comp', 'trim', 'ceil', 'master', 'meter', 'soundBus', 'musicBus', 'musicTone', 'placeTone', 'send', 'musicSend'].forEach(function (n) { if (self[n]) old.push(self[n]); self[n] = null; });
    this.musicRoom = this.placeRoom = this.placeNow = null; this.buffers = {}; this.voices = []; this.listeners = {}; this.lastTime = 0; this._h = null; if (own) { this.ctx = null; this.own = false; this.asleep = false; }
    /* The fade out gets a moment to finish, then everything is unplugged. */
    function end() { old.forEach(function (n) { try { n.disconnect(); } catch (e) { } }); if (own && c) c.close().catch(function () { }); }
    if (this.offline) end(); else if (c) setTimeout(end, 350);
  };

  /* ---- getting samples ready ---- */
  function keyOf(s, take) { return s.kind === 'file' ? 'f|' + s.audio + '|' + !!s.loop + '|' + JSON.stringify(s.finish || {}) : s.maker + '|' + JSON.stringify(s.settings) + '|' + s.seed + '|' + JSON.stringify(s.finish || {}) + '|' + (take || 0); }
  P.rate = function () { return this.light ? 32000 : Math.min(48000, this.ctx ? this.ctx.sampleRate : 44100); };
  P.toBuffer = function (r) { var b = this.ctx.createBuffer(r.channels.length, r.channels[0].length, r.sr); r.channels.forEach(function (c, i) { b.copyToChannel(c, i); }); return b; };
  /* Give the samples of a recording or an added file. channels: [Float32Array, ...] */
  P.addFile = function (key, channels, sr) { this.files[key] = { channels: channels, sr: sr }; };
  P.load = function (key, job, first) {
    var self = this;
    if (this.buffers[key]) return Promise.resolve(this.buffers[key]); if (this.pending[key]) return this.pending[key];
    this.missing++; this.emit('loading', this.missing);
    var p = (typeof job === 'function' ? new Promise(function (y) { y(job()); }) : SL.renderAsync(job, first)).then(function (r) { if (!self.ctx) return null; var b = self.buffers[key] = self.toBuffer(r); b.used = self.lastTick; delete self.pending[key]; self.missing--; self.emit('loading', self.missing); self.tidy(); return b; }, function (e) { delete self.pending[key]; self.missing--; self.emit('loading', self.missing); self.emit('error', e); return null; });
    return this.pending[key] = p;
  };
  /* Forget samples nobody has used for a while, so memory stays small. */
  P.tidy = function () { var self = this, max = (this.light ? 90 : 260) * 1e6, all = 0, ks = Object.keys(this.buffers); function size(b) { return b.length * b.numberOfChannels * 4; } ks.forEach(function (k) { all += size(self.buffers[k]); }); if (all <= max) return; ks.sort(function (a, b) { return self.buffers[a].used - self.buffers[b].used; }).some(function (k) { if (all <= max * .8 || self.buffers[k].used > self.lastTick - 300) return true; all -= size(self.buffers[k]); delete self.buffers[k]; }); };
  P.soundBuffer = function (s, take, first) {
    var k = keyOf(s, take), self = this;
    if (s.kind === 'file') { var f = self.files[s.audio]; if (!f) return this.load(k, function () { throw new Error('The recording for "' + s.name + '" is not on this device'); }); return this.load(k, { type: 'file', channels: f.channels, sr: f.sr, loop: !!s.loop, finish: s.finish }, first); }
    return this.load(k, { type: 'sound', recipe: s, sr: this.rate(), seedShift: take || 0 }, first);
  };
  /* Run fn with the samples: at once when they are ready, otherwise as soon as they are. */
  P.withBuffer = function (s, take, fn) { var b = this.buffers[keyOf(s, take)]; if (b) return Promise.resolve(fn(b)); return this.soundBuffer(s, take, true).then(fn); };
  P.find = function (x) { var self = this; if (this.byId[x]) return this.byId[x]; return this.project.sounds.find(function (s) { return s.name.toLowerCase() === String(x).toLowerCase(); }) || (typeof x === 'object' ? x : null); };
  /* Prepares every sound, footstep and song note ahead of time. */
  P.preload = function () {
    var self = this, p = this.project, l = [];
    p.sounds.forEach(function (s) { l.push(self.soundBuffer(s)); });
    if (p.steps.on) Object.keys(p.steps.surfaces).forEach(function (k) { var s = self.byId[p.steps.surfaces[k]], i; if (s && s.kind !== 'file') for (i = 1; i < 4; i++) l.push(self.soundBuffer(s, i)); });
    p.songs.forEach(function (g) { l.push(self.loadSong(g)); });
    return Promise.all(l).then(function () { return self; });
  };

  /* ---- voices: every playing sound goes through one of these ---- */
  P.voice = function (buf, v) {
    var c = this.ctx, t = Math.max(this.now(), v.at || 0), src = c.createBufferSource(), tone = c.createBiquadFilter(), g = c.createGain(), pan = null, wet = c.createGain(), max = this.light ? 14 : 32, self = this, once = this.voices.filter(function (x) { return !x.loop && !x.ended; });
    if (once.length >= max && !v.loop) this.end(once[0], .03);
    src.buffer = buf; src.loop = !!v.loop; src.playbackRate.value = SL.clamp(v.rate || 1, .1, 8); tone.type = 'lowpass'; tone.Q.value = .5; tone.frequency.value = Math.min(c.sampleRate * .45, SL.toneHz(v.tone === undefined ? 1 : v.tone));
    v.gainNow = SL.clamp(v.volume === undefined ? 1 : v.volume, 0, 3); g.gain.value = 0; g.gain.setValueAtTime(0, t);
    /* Loops rise with a curve that later volume changes can take over halfway. A straight ramp would pull the volume back to where it started. */
    if (v.loop) { g.gain.setTargetAtTime(v.gainNow, t, .07); g.gain._to = v.gainNow; } else g.gain.linearRampToValueAtTime(v.gainNow, t + .003); src.connect(tone); tone.connect(g);
    if (v.pos) { pan = c.createPanner(); pan.panningModel = this.light ? 'equalpower' : 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; v.pan = pan; this.aim(v, v.pos, true); g.connect(pan); pan.connect(this.soundBus); pan.connect(wet); } else { g.connect(v.out || this.soundBus); g.connect(wet); }
    wet.gain.value = SL.clamp(v.space === undefined ? 1 : v.space, 0, 3); wet.connect(this.send);
    src.start(t, v.loop ? Math.random() * buf.duration * (this.offline ? 0 : 1) : 0); v.src = src; v.g = g; v.toneNode = tone; v.wet = wet; buf.used = this.lastTick;
    v.free = function () { [src, tone, g, wet].concat(pan ? [pan] : []).forEach(function (n) { try { n.disconnect(); } catch (e) { } }); self.voices = self.voices.filter(function (x) { return x !== v; }); if (v.done) v.done(); };
    src.onended = v.free; this.voices.push(v); return v;
  };
  P.end = function (v, fade) { if (v.ended) return; v.ended = true; var t = this.now(); fade = fade || .05; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 4); v.src.stop(t + fade * 1.6); } catch (e) { } };
  /* pos is {x, y} in meters on the map. Turned into left, right, front and back of the listener. */
  P.aim = function (v, pos, jump) {
    var L = this.at, dx = pos.x - L.x, dy = pos.y - L.y, a = L.facing * Math.PI / 180, x = dx * Math.cos(a) + dy * Math.sin(a), z = -dx * Math.sin(a) + dy * Math.cos(a), d = Math.hypot(x, z), k = 1 / Math.max(1, d), t = this.now(), near = SL.clamp(d / 1.5, 0, 1), px = x * k * near, pz = z * k * near - (1 - near) * .6, p = v.pan;
    if (!isFinite(px + pz)) return;
    if (p.positionX) [['positionX', px], ['positionY', .05], ['positionZ', pz]].forEach(function (q) { if (jump) { p[q[0]].value = q[1]; p[q[0]]._to = q[1]; } else glide(p[q[0]], q[1], t, .04); }); else p.setPosition(px, .05, pz);
  };

  /* Play a sound now, by name or id. o: {volume, pitch (piano keys), x, y, near, far, vary (small random change), at} */
  P.play = function (sound, o) {
    o = o || {}; var s = this.find(sound), self = this; if (!s || !this.running) return Promise.resolve(null);
    return this.withBuffer(s, o.take || 0, function (b) {
      if (!b || !self.running) return null;
      var pos = o.x === undefined ? null : { x: o.x, y: o.y || 0 }, d = pos ? Math.hypot(pos.x - self.at.x, pos.y - self.at.y) : 0, r = o.vary === false ? 0 : (o.vary === undefined ? 0 : o.vary === true ? 1 : o.vary), vol = (o.volume === undefined ? 1 : o.volume) * (pos ? SL.falloff(d, o.near === undefined ? 2 : o.near, o.far === undefined ? 25 : o.far) : 1);
      if (vol <= .001) return null;
      var m = self.effect('sound', s.id, pos ? d / (o.far || 25) : 0), loop = o.loop === undefined ? false : o.loop;
      return self.voice(b, { sound: s.id, loop: loop, volume: vol * m.volume * (1 - r * Math.random() * .3), rate: m.pitch * Math.pow(2, ((o.pitch || 0) + r * (Math.random() * 3 - 1.5)) / 12), tone: m.tone, space: m.space, pos: pos, at: o.at, tag: o.tag });
    });
  };
  P.stopSound = function (tagOrSound) { var self = this; this.voices.slice().forEach(function (v) { if (v.tag === tagOrSound || v.sound === tagOrSound) self.end(v, .06); }); };

  /* ---- the outside world ---- */
  /* loft.set('rain', .7)   loft.set('place', 'cave')   loft.set('time', 21.5)   loft.set('my own link', 1) */
  P.set = function (name, value) {
    var d = SL.DRIVERS[name], self = this;
    if (name === 'weather') { var w = SL.WEATHERS[value]; if (w) ['rain', 'wind', 'storm', 'snow'].forEach(function (k) { self.set(k, w[k]); }); return this; }
    if (!d) { var c = this.project.custom.find(function (c) { return c.id === name || c.name.toLowerCase() === String(name).toLowerCase(); }); if (c) name = c.id; }
    if (d && d.kind === 'choice') this.values[name] = String(value); else if (name === 'time') this.values.time = ((+value % 24) + 24) % 24 || 0; else this.values[name] = SL.clamp(value, 0, 1);
    this.emit('set', name); return this;
  };
  /* Move the listener. Meters, and degrees clockwise from the top of the map. */
  P.moveTo = function (x, y, facing) { if (isFinite(x)) this.at.x = +x; if (isFinite(y)) this.at.y = +y; if (facing !== undefined && isFinite(facing)) this.at.facing = +facing; return this; };
  P.moveItem = function (id, x, y) { var i = this.project.map.items.find(function (i) { return i.id === id || i.name === id; }); if (i) { if (isFinite(x)) i.x = +x; if (isFinite(y)) i.y = +y; } return this; };
  /* Everything the links do to one thing, multiplied together. */
  P.effect = function (kind, id, distance) {
    var o = { volume: 1, pitch: 1, tone: 1, space: 1, tempo: 1 }, self = this, soundId = kind === 'item' ? (this.project.map.items.find(function (i) { return i.id === id; }) || {}).sound : null;
    this.project.links.forEach(function (l) {
      if (!l.on || o[l.change] === undefined) return; var g = l.target;
      if (!(g.kind === kind && (g.id === undefined || g.id === null || g.id === id)) && !(kind === 'item' && g.kind === 'sound' && g.id === soundId)) return;
      var k = l.id + (l.when === 'distance' ? id : ''), want = SL.linkValue(l, self.values, distance || 0), s = self.linkSmooth[k], dt = Math.min(1, self.dt || .033), sm = l.smooth === undefined ? .4 : +l.smooth; if (!isFinite(want)) want = 1;
      if (!s) s = self.linkSmooth[k] = { v: want, t: -1 }; if (s.t !== self.lastTick) { s.v += (want - s.v) * (sm > 0 ? 1 - Math.exp(-dt / sm) : 1); s.t = self.lastTick; }
      o[l.change] *= SL.clamp(s.v, SL.CHANGES[l.change].min, SL.CHANGES[l.change].max);
    });
    return o;
  };
  /* One footstep on whatever is underfoot. */
  P.step = function (o) {
    o = o || {}; var p = this.project.steps, id = p.surfaces[this.values.surface], self = this; if (!id || !this.byId[id] || !this.running) return;
    var m = this.effect('steps', null, 0), hard = .55 + .45 * this.values.speed; this.stepSide *= -1; this.stepTake = ((this.stepTake || 0) + 1 + (Math.random() * 2 | 0)) % 4;
    var side = this.stepSide * .35, a = this.at.facing * Math.PI / 180;
    this.play(id, { take: this.byId[id].kind === 'file' ? 0 : this.stepTake, volume: p.volume * hard * m.volume * (.85 + Math.random() * .3) * (o.volume || 1), pitch: Math.random() * 2 - 1, x: this.at.x + Math.cos(a) * side, y: this.at.y + Math.sin(a) * side, near: 5, far: 30, tag: 'step' });
    this.emit('step', this.values.surface);
  };

  /* Move a control smoothly, and skip the work when nothing changed. */
  function glide(param, value, t, time) { if (!isFinite(value)) return; if (param._to !== undefined && Math.abs(param._to - value) <= Math.abs(value) * .004 + 1e-5) return; param._to = value; param.setTargetAtTime(value, t, time); }
  P.sync = function () { this.syncNow = true; };
  /* Runs about 30 times a second. Everything that changes over time happens here. */
  P.tick = function () {
    if (!this.running) return;
    var t = this.now(), self = this, p = this.project, v = this.values, z, pl, m, name;
    this.dt = Math.max(.001, t - (this.lastTime || t - .033)); this.lastTime = t; this.lastTick++;
    if (!this.offline && this.ctx.state !== 'running') return;
    if (p.followZones && p.map.zones.length) { z = SL.zoneAt(p.map.zones, this.at.x, this.at.y); if (z.zone !== this.zoneNow) { this.zoneNow = z.zone; if (z.place) this.set('place', z.place); else if (!z.zone) this.set('place', p.drivers.place || 'open'); if (z.surface) this.set('surface', z.surface); else if (!z.zone) this.set('surface', p.drivers.surface || 'grass'); this.emit('zone', z.zone); } }
    name = SL.PLACES[v.place] ? v.place : 'open'; pl = SL.PLACES[name]; m = this.effect('all', null, 0);
    if (name !== this.placeNow) {
      if (this.placeRoom) (function (r, s) { r.output.gain.setTargetAtTime(0, t, .15); if (self.offline) return; s.disconnect(r.input); setTimeout(function () { r.output.disconnect(); }, 5000); })(this.placeRoom, this.send);
      this.placeRoom = this.room(pl.seconds, pl.damp, 11); this.placeRoom.output.gain.setValueAtTime(0, t); this.send.connect(this.placeRoom.input); this.placeRoom.output.connect(this.placeTone); this.placeNow = name;
    }
    glide(this.placeRoom.output.gain, SL.clamp(pl.echo * m.space, 0, 1.2), t, .2); glide(this.placeTone.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(pl.tone * m.tone)), t, .15); glide(this.soundBus.gain, SL.clamp(m.volume, 0, 2), t, .05);
    if (this.sceneOn) p.map.items.forEach(function (i) { self.runItem(i, t, m); });
    Object.keys(this.items).forEach(function (id) { if (!self.sceneOn || !p.map.items.some(function (i) { return i.id === id; })) { if (self.items[id].voice) self.end(self.items[id].voice, .2); delete self.items[id]; } });
    if (p.steps.on && v.speed > .03) { if (this.stepAt < t - 1) this.stepAt = t; if (t >= this.stepAt) { this.step(); this.stepAt = Math.max(t, this.stepAt) + SL.lerp(.68, .27, v.speed); } }
    if (this.sceneOn) this.runTriggers(); this.runMusic(t, m); this.emit('tick', t);
  };
  P.runItem = function (i, t, all) {
    var st = this.items[i.id] || (this.items[i.id] = { next: 0 }), s = this.byId[i.sound], d = i.everywhere ? 0 : Math.hypot(i.x - this.at.x, i.y - this.at.y), rel = SL.clamp(d / i.far, 0, 1), quiet = i.muted || (this.solo && this.solo !== i.id), m, vol, self = this, k;
    if (!s) return;
    m = this.effect('item', i.id, rel); vol = quiet ? 0 : i.volume * m.volume * (i.everywhere ? 1 : SL.falloff(d, i.near, i.far)); st.level = vol; st.m = m; st.d = d;
    if (i.mode === 'loop') {
      k = keyOf(s); if (st.voice && (st.key !== k || st.voice.ended || st.every !== !!i.everywhere)) { this.end(st.voice, .15); st.voice = null; }
      if (vol > .002 && !st.voice && !st.wait && !(st.again > t)) { st.wait = true; this.withBuffer(s, 0, function (b) { st.wait = false; if (!b) st.again = self.now() + 3; if (!b || !self.running || self.items[i.id] !== st || st.voice) return; st.key = k; st.every = !!i.everywhere; st.voice = self.voice(b, { sound: s.id, loop: true, volume: Math.max(.0001, st.level), rate: st.m.pitch, tone: st.m.tone, space: st.m.space, pos: i.everywhere ? null : { x: i.x, y: i.y }, tag: 'item:' + i.id }); }); }
      if (st.voice) { var v = st.voice; if (vol <= .002) { st.idle = (st.idle || 0) + 1; if (st.idle > 40) { this.end(v, .2); st.voice = null; st.idle = 0; return; } } else st.idle = 0;
        glide(v.g.gain, vol, t, .07); glide(v.src.playbackRate, m.pitch, t, .08); glide(v.toneNode.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(m.tone * (1 - rel * .25))), t, .08); glide(v.wet.gain, SL.clamp(m.space * (.6 + rel * .8), 0, 3), t, .1); if (v.pan) this.aim(v, i); }
    } else {
      if (st.voice) { this.end(st.voice, .2); st.voice = null; }
      if (i.mode === 'repeat') { if (!st.next) st.next = t + Math.random() * i.every[0]; if (t >= st.next) { st.next = t + SL.lerp(i.every[0], i.every[1], Math.random()); if (vol > .002) this.playItem(i, .5); } }
    }
  };
  P.playItem = function (item, vary) {
    var i = typeof item === 'object' ? item : this.project.map.items.find(function (x) { return x.id === item || x.name === item; }), self = this, st, m, s; if (!i || !this.running) return;
    s = this.byId[i.sound]; st = this.items[i.id] || {}; m = st.m || this.effect('item', i.id, 0); var d = i.everywhere ? 0 : Math.hypot(i.x - this.at.x, i.y - this.at.y), vol = i.volume * m.volume * (i.everywhere ? 1 : SL.falloff(d, i.near, i.far)), r = vary || 0;
    this.withBuffer(s, s.kind === 'file' ? 0 : (r ? Math.random() * 4 | 0 : 0), function (b) { if (b && self.running && vol > .002) { self.voice(b, { sound: s.id, loop: false, volume: vol * (1 - r * .3 * Math.random()), rate: m.pitch * Math.pow(2, r * (Math.random() * 4 - 2) / 12), tone: m.tone, space: m.space, pos: i.everywhere ? null : { x: i.x, y: i.y }, tag: 'item:' + i.id }); self.emit('item', i.id); } });
  };
  /* Links that start a sound when something happens. */
  P.runTriggers = function () {
    var self = this;
    this.project.links.forEach(function (l) {
      if (!l.on || l.change !== 'play') return; var v = self.values[l.when], hit, was = self.edges[l.id];
      if (l.when === 'time') { var b = SL.timeBlend(v); hit = b[l.is || 'night'] > .5; } else hit = typeof v === 'string' ? v === l.is : (v || 0) >= (was ? (l.above === undefined ? .5 : l.above) - .03 : (l.above === undefined ? .5 : l.above));
      if (hit && was === false) { if (l.target.kind === 'item') self.playItem(l.target.id, 0); else self.play(l.target.id, { tag: 'link' }); self.emit('trigger', l.id); } self.edges[l.id] = !!hit;
    });
  };

  /* ---- music ---- */
  P.loadSong = function (g) { var self = this, seen = {}, l = []; g.tracks.forEach(function (t) { if (!SL.INSTRUMENTS[t.instrument]) return; t.notes.forEach(function (n) { var k = SL.noteKey(t, n, g.bpm); if (seen[k.key]) return; seen[k.key] = 1; l.push(self.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: self.rate(), seed: 1 })); }); }); return Promise.all(l); };
  /* loft.music('Battle') switches song with a crossfade. loft.music(null) fades it out. */
  P.music = function (x) { var g = x && this.project.songs.find(function (g) { return g.id === x || g.name.toLowerCase() === String(x).toLowerCase(); }); this.songPick = x === undefined ? undefined : g ? g.id : null; return this; };
  P.wantedSong = function () {
    if (!this.musicOn) return null; if (this.songPick !== undefined) return this.songPick; var self = this, id = this.project.song;
    this.project.links.forEach(function (l) { if (!l.on || l.change !== 'song' || !l.songs) return; var v = self.values[l.when], k = v, b; if (l.when === 'time') { b = SL.timeBlend(v); k = Object.keys(b).sort(function (a, c) { return b[c] - b[a]; })[0]; } else if (typeof v === 'number') k = v >= (l.above === undefined ? .5 : l.above) ? 'high' : 'low'; if (l.songs[k]) id = l.songs[k]; });
    return id;
  };
  P.runMusic = function (t, all) {
    var id = this.wantedSong(), g = this.project.songs.find(function (g) { return g.id === id; }), m = this.effect('music', null, 0), self = this;
    glide(this.musicBus.gain, SL.clamp(this.project.musicVolume * m.volume * SL.MUSIC_GAIN * 1.4, 0, 1.5), t, .08); glide(this.musicTone.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(m.tone * all.tone)), t, .1); glide(this.musicSend.gain, SL.clamp(.9 * m.space, 0, 2), t, .1);
    if (this.player && (!g || this.player.id !== g.id)) { this.player.stop(this.songPick === undefined && g ? 1.6 : .8); this.player = null; }
    if (g && !this.player) { this.player = new Player(this, g); this.loadSong(g); }
    if (this.player) { this.player.song = g; this.player.run(t, m.tempo); }
  };
  function Player(live, song) { this.live = live; this.id = song.id; this.song = song; this.out = live.ctx.createGain(); this.out.gain.setValueAtTime(0, live.now()); this.out.gain.linearRampToValueAtTime(1, live.now() + .05); this.out.connect(live.musicBus); this.wet = live.ctx.createGain(); this.wet.connect(live.musicSend); this.beat = 0; this.time = 0; this.tracks = {}; this.playing = []; }
  Player.prototype.track = function (t) {
    var k = this.tracks[t.id], c = this.live.ctx; if (k) return k; k = this.tracks[t.id] = { g: c.createGain(), f: c.createBiquadFilter(), p: c.createStereoPanner ? c.createStereoPanner() : c.createGain(), s: c.createGain() };
    k.f.type = 'lowpass'; k.g.gain.value = 0; k.f.connect(k.g); k.g.connect(k.p); k.p.connect(this.out); k.g.connect(k.s); k.s.connect(this.wet); return k;
  };
  /* Where the music is, in beats, for drawing a playhead. */
  Player.prototype.position = function () { var t = this.live.now(), h = this.marks || [], i; for (i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) { return (h[i][1] + (t - h[i][0]) * h[i][2]) % (this.song.bars * this.song.beats); } return 0; };
  Player.prototype.run = function (t, tempo) {
    var g = this.song, live = this.live, self = this, total = g.bars * g.beats, bps = g.bpm * tempo / 60, ahead = live.offline ? .3 : root.document && root.document.hidden ? 1.7 : .22, first = !this.time, end, from, solo = this.solo;
    if (first) { this.time = t + .06; this.beat = this.startAt || 0; } if (this.time < t - .3) { this.time = t + .03; }
    g.tracks.forEach(function (tr) { var k = self.track(tr), m = live.effect('track', tr.id, 0), on = !tr.muted && (!solo || solo === tr.id) && (tr.enter || 0) <= live.values.tension + .001; glide(k.g.gain, on ? SL.clamp(tr.volume * m.volume * g.volume, 0, 2.5) : 0, t, tr.enter ? .5 : .04); glide(k.f.frequency, Math.min(live.ctx.sampleRate * .45, SL.toneHz(tr.tone * m.tone)), t, .05); if (k.p.pan) glide(k.p.pan, tr.pan, t, .05); glide(k.s.gain, SL.clamp(tr.space * m.space, 0, 2), t, .05); });
    end = t + ahead; if (this.time >= end) return; from = this.beat; var to = from + (end - this.time) * bps, t0 = this.time;
    this.marks = (this.marks || []).slice(-60); this.marks.push([t0, from, bps]);
    g.tracks.forEach(function (tr) {
      tr.notes.forEach(function (n) {
        var b = SL.swung(n.t, g.swing), loop; if (n.t >= total) return;
        for (loop = Math.floor(from / total) * total; loop + b < to; loop += total) { if (loop + b < from) continue; self.hit(tr, n, t0 + (loop + b - from) / bps); }
      });
    });
    this.beat = to; this.time = end; if (this.beat > total * 1000) this.beat %= total;
  };
  Player.prototype.hit = function (tr, n, at) {
    var live = this.live, k = SL.noteKey(tr, n, this.song.bpm), b = live.buffers[k.key], src, g, c = live.ctx, self = this;
    if (!b) { live.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: live.rate(), seed: 1 }, true); return; }
    /* Too many at once: forget the ones that are over, then cut the oldest. While recording no 'ended' message comes, so the time decides. */
    if (this.playing.length > (live.light ? 40 : 96)) { var t = live.now(); this.playing = this.playing.filter(function (s) { return s._end > t; }); if (this.playing.length > (live.light ? 40 : 96)) try { this.playing.shift().stop(t); } catch (e) { } }
    b.used = live.lastTick; src = c.createBufferSource(); src.buffer = b; g = c.createGain(); g.gain.value = k.gain; src.connect(g); g.connect(this.track(tr).f); at = Math.max(at, live.now()); src.start(at); src._end = at + b.duration; this.playing.push(src); src.onended = function () { g.disconnect(); var i = self.playing.indexOf(src); if (i >= 0) self.playing.splice(i, 1); }; live.emit('note', { track: tr.id, p: n.p, at: at });
  };
  Player.prototype.stop = function (fade) { var t = this.live.now(), o = this.out, w = this.wet, p = this.playing; o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, fade / 4); w.gain.setTargetAtTime(0, t, fade / 4); p.forEach(function (s) { try { s.stop(t + fade * 1.5); } catch (e) { } }); if (this.live.offline) return; setTimeout(function () { o.disconnect(); w.disconnect(); }, fade * 2000 + 4000); };

  /* ---- how is it going ---- */
  /* peak 0 to 1, for a level meter */
  P.level = function () { if (!this.meter) return 0; var d = this._d || (this._d = new Float32Array(this.meter.fftSize)), p = 0, i; this.meter.getFloatTimeDomainData(d); for (i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; };
  /* {delay: seconds from tap to ear, behind: seconds of sound lost lately, voices}. behind above 0 means the device is struggling. */
  P.health = function () {
    var c = this.ctx, w = (root.performance ? performance.now() : Date.now()) / 1000, h = this._h; if (!c) return { delay: 0, behind: 0, voices: 0 };
    if (!h || c.state !== 'running' || w - h.w > 4) { if (c.state === 'running') { var gone = h ? Math.max(0, (w - h.w) - (c.currentTime - h.c)) : 0; this._lost = gone > .02 ? gone : 0; this._h = { w: w, c: c.currentTime }; } }
    return { delay: (c.baseLatency || 0) + (c.outputLatency || 0), behind: this._lost || 0, voices: this.voices.length + (this.player ? this.player.playing.length : 0) };
  };

  /* Record the scene to samples, faster than real time. Returns a promise of {channels, sr}. o: {seconds, light, script(live, t)} */
  Live.record = function (project, o) {
    o = o || {}; var sr = o.sr || 44100, sec = SL.clamp(o.seconds || 10, .5, 600), C = root.OfflineAudioContext || root.webkitOfflineAudioContext, c = new C(2, Math.round(sec * sr), sr), live = new Live(SL.clone(project), { context: c, files: o.files, light: o.light, music: o.music, scene: o.scene });
    if (o.values) Object.keys(o.values).forEach(function (k) { live.set(k, o.values[k]); }); if (o.at) live.at = SL.clone(o.at); live.offline = true; live.vt = 0;
    return live.preload().then(function () { return live.start(); }).then(function () {
      live.master.gain.cancelScheduledValues(0); live.master.gain.setValueAtTime(live.loud(), 0);
      function go() { var i = 0; for (; i < 60 && live.vt < sec; i++) { if (o.script) o.script(live, live.vt); live.tick(); live.vt += .033; } return new Promise(function (y) { setTimeout(y, 0); }).then(function () { if (o.progress) o.progress(live.vt / sec); return live.vt < sec ? go() : null; }); }
      return go();
    }).then(function () { return c.startRendering(); }).then(function (b) { var ch = [b.getChannelData(0), b.getChannelData(1)]; live.running = false; D.fades(ch, sr, .01, Math.min(1, sec * .1)); D.limit(ch, sr, SL.CEILING); return { channels: ch, sr: sr, seconds: sec }; });
  };
  /* ---- many players, one limiter ----
     const out = new Soundloft.Output();  const a = Soundloft.openAsset(file, {output: out});  button.onclick = () => { out.start(); a.start(); };
     The output owns the sound device, the limiter and the overall volume. However many assets play at once, the sum never passes the ceiling. */
  function Output(o) { o = o || {}; this.o = o; this.light = !!o.light; this.volume = SL.clamp(o.volume === undefined ? .8 : o.volume, 0, 1); this.ctx = o.context || null; this.players = []; if (this.ctx) this.build(); }
  Output.prototype.build = function () { if (!this.bus) { chain(this, this.ctx, this.o.to || this.ctx.destination); this.master.gain.value = this.volume; } };
  /* Call it from a tap. Safe to call again. */
  Output.prototype.start = function () { var C = root.AudioContext || root.webkitAudioContext, self = this; if (!this.ctx) { if (!C) return Promise.reject(new Error('This browser cannot play sound')); this.ctx = new C(); this.own = true; } this.build(); return (this.ctx.state === 'running' || !this.ctx.resume || !this.own ? Promise.resolve() : this.ctx.resume()).then(function () { return self; }); };
  Output.prototype.setVolume = function (v) { this.volume = SL.clamp(v, 0, 1); if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .03); };
  Output.prototype.level = function () { return P.level.call(this); };
  Output.prototype.voices = function () { return this.players.reduce(function (n, a) { return n + (a.live ? a.live.health().voices : 0); }, 0); };
  /* Frees everything, the assets on it too. */
  Output.prototype.free = function () { var self = this; this.players.slice().forEach(function (a) { a.free(); }); setTimeout(function () { ['bus', 'comp', 'trim', 'ceil', 'master', 'meter'].forEach(function (n) { if (self[n]) self[n].disconnect(); self[n] = null; }); if (self.own && self.ctx) self.ctx.close().catch(function () { }); self.ctx = null; }, 450); };
  SL.Output = Output;

  /* One shared asset in a world. Nothing here needs the studio, and any number can run side by side.
     asset: text or object of a .asset.json file, or what Soundloft.asset.read gave. o: {output, light, near, far, loudness, mode} */
  function Asset(asset, o) {
    o = o || {}; var a = asset && asset.project ? asset : SL.asset.read(asset), p = a.project, files = {}, k, s, b, i, sec = 0, snd = p.sounds[0]; this.kind = a.kind; this.id = a.id; this.name = a.name; this.cost = a.cost; this.output = o.output || new Output({ light: o.light }); this.mine = !o.output;
    p = SL.clone(p); for (k in p.recordings || {}) { try { s = atob(p.recordings[k]); } catch (e) { throw new Error('A recording in this file is damaged'); } b = new Uint8Array(s.length); for (i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); files[k] = D.readWav(b.buffer); sec += files[k].channels[0].length / files[k].sr; } delete p.recordings; if (sec > 1200) throw new Error('The recordings in this file are too long to open safely');
    if (a.kind !== 'soundscape') { p.map.zones = []; p.steps.on = false; p.map.listener = { x: 0, y: 0, facing: 0 }; }
    if (a.kind === 'sound') { p.songs = []; p.song = null; p.links = p.links.filter(function (l) { return l.change !== 'song'; }); p.map.items = [{ id: 'it', sound: snd.id, name: snd.name, x: 0, y: 0, volume: SL.clamp(o.loudness == null ? 1 : o.loudness, 0, 1.5), near: SL.clamp(o.near == null ? 1 : o.near, 0, 500), far: SL.clamp(o.far == null ? 12 : o.far, 1, 1000), mode: o.mode || (SL.isLoop(snd) ? 'loop' : 'once'), every: [3, 8] }]; p.links.forEach(function (l) { if (l.target.kind === 'item' || l.target.kind === 'sound') l.target = { kind: 'item', id: 'it' }; }); }
    if (a.kind === 'music') { p.sounds = []; p.map.items = []; p.links = p.links.filter(function (l) { return l.target.kind === 'music' || l.target.kind === 'track' || l.target.kind === 'all'; }); }
    this.project = SL.cleanProject(p); this.files = files; this.spot = { x: 0, z: 0, turn: 0 }; this.ear = null; this.live = null; this.wants = {}; this.output.players.push(this);
  }
  var Q = Asset.prototype;
  /* Starts it. The first start has to come from a tap, like all sound in a browser. */
  Q.start = function () { var self = this; if (this.gone) return Promise.reject(new Error('This asset was freed')); return this.output.start().then(function (out) { if (self.gone) return self; if (!self.live) { self.live = new Live(self.project, { context: out.ctx, shared: out, files: self.files, light: out.light }); self.live.offline = !!out.o.offline; if (self.live.offline) self.live.vt = 0; self.apply(); } return self.live.start(); }).then(function () { return self; }); };
  /* Tell it about the world, any part of it, any time: {rain, wind, storm, snow, time, place, surface, speed (m/s), distance (m), listener: {x, z, facing}, or your own link names} */
  Q.update = function (s, more) { if (typeof s === 'number') s = more; var k, g = SL.asset.signals(s || {}); for (k in g) if (!(k in {})) this.wants[k] = g[k]; if (s && s.listener) this.ear = { x: +s.listener.x || 0, z: +s.listener.z || 0, facing: +s.listener.facing || 0 }; else if (s && s.distance !== undefined) { this.ear = null; this.away = Math.max(0, +s.distance || 0); } if (this.live) this.apply(); return this; };
  Q.apply = function () {
    var L = this.live, k, w = this.wants, e = this.ear, t, dx, dz, a, known; for (k in w) { known = SL.DRIVERS[k] || k === 'weather' || this.project.custom.some(function (c) { return c.id === k || c.name.toLowerCase() === k.toLowerCase(); }); if (known) L.set(k, w[k]); } this.wants = {};
    if (e) { t = this.spot; a = t.turn * Math.PI / 180; dx = e.x - t.x; dz = e.z - t.z; L.moveTo(dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a), e.facing - t.turn); } else if (this.away !== undefined && this.kind === 'sound') L.moveTo(0, this.away, 0);
  };
  /* Where it stands in the world: meters on x and z, turned clockwise in degrees. */
  Q.place = function (x, z, turn) { this.spot = { x: +x || 0, z: +z || 0, turn: +turn || 0 }; if (this.live) this.apply(); return this; };
  /* Plays a one time sound now, for example when a door opens. name: a spot or sound inside a soundscape. */
  Q.play = function (name) { if (!this.live) return this; if (name === undefined) { if (this.project.map.items[0]) this.live.playItem(this.project.map.items[0], .3); } else if (this.project.map.items.some(function (i) { return i.id === name || i.name === name; })) this.live.playItem(name, .3); else this.live.play(name); return this; };
  Q.stop = function () { if (this.live) this.live.stop(); return this; };
  /* Stops and lets go of every node, buffer, timer and listener. It can not be started again. */
  Q.free = function () { var self = this; if (this.gone) return; this.gone = true; if (this.live) this.live.close(); this.live = null; this.files = {}; this.output.players = this.output.players.filter(function (x) { return x !== self; }); if (this.mine) this.output.free(); };
  Q.dispose = Q.free;
  SL.openAsset = function (asset, o) { return new Asset(asset, o); };
  SL.Live = Live;
  /* Shortest way in for a game: const loft = await Soundloft.play(project) inside a click. */
  SL.play = function (project, o) { var l = new Live(SL.cleanProject(SL.clone(project)), o); return l.start(); };
})(typeof globalThis !== 'undefined' ? globalThis : self);
