/* Music. Instruments turn one note into samples. A song is plain data: tracks full of notes.
   Styles write songs. Everything here runs without a browser. */
Soundloft.define('music', function (SL) {
  var D = SL.dsp;
  SL.KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  SL.SCALES = {
    major: { name: 'Major (happy)', steps: [0, 2, 4, 5, 7, 9, 11] }, minor: { name: 'Minor (sad)', steps: [0, 2, 3, 5, 7, 8, 10] },
    dorian: { name: 'Dorian (cool)', steps: [0, 2, 3, 5, 7, 9, 10] }, mixolydian: { name: 'Mixolydian (folk)', steps: [0, 2, 4, 5, 7, 9, 10] },
    lydian: { name: 'Lydian (dreamy)', steps: [0, 2, 4, 6, 7, 9, 11] }, phrygian: { name: 'Phrygian (tense)', steps: [0, 1, 3, 5, 7, 8, 10] },
    harmonic: { name: 'Harmonic minor (dramatic)', steps: [0, 2, 3, 5, 7, 8, 11] }, pentatonic: { name: 'Five notes, bright', steps: [0, 2, 4, 7, 9] },
    minorPentatonic: { name: 'Five notes, dark', steps: [0, 3, 5, 7, 10] }, whole: { name: 'Whole tone (floating)', steps: [0, 2, 4, 6, 8, 10] },
    hirajoshi: { name: 'Hirajoshi (Japanese)', steps: [0, 2, 3, 7, 8] }, blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10] }, chromatic: { name: 'Every note', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  };
  SL.noteName = function (p) { return typeof p === 'number' ? SL.KEYS[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1) : String(p); };

  /* SL.instrument({id, name, group, tip, settings, tail, note(s, x)})
     note gets cleaned settings s and x = {hz, midi, seconds (how long the key is held), vel 0 to 1, sr, rnd, n(seconds)}.
     It returns a Float32Array or [left, right], as long as it needs to ring out (keep tails under about 4 s). Aim for a peak near 0.5 at vel 1.
     Drum kits add rows: [{id: 'kick', name: 'Kick'}, ...]; then x.row is the row id and hz and midi are not set. */
  SL.instrument = function (m) { m.settings = m.settings || {}; SL.INSTRUMENTS[m.id] = m; return m; };
  /* SL.style({id, name, group, tip, bpm, key, scale, swing, sliders (optional extra settings), compose(c) -> tracks}) */
  SL.style = function (m) { SL.STYLES[m.id] = m; return m; };

  SL.renderNote = function (instrument, settings, note, o) {
    var m = SL.INSTRUMENTS[instrument], sr = o.sr || 44100, s, chs, i, drum, seed;
    if (!m) throw new Error('No instrument called "' + instrument + '"');
    drum = !!m.rows; s = SL.cleanSettings(m.settings, settings);
    seed = (o.seed || 1) * 31 + (drum ? m.rows.findIndex(function (r) { return r.id === note.p; }) : note.p) * 101;
    chs = m.note(s, { row: drum ? note.p : null, midi: drum ? null : note.p, hz: drum ? null : D.hz(note.p), seconds: SL.clamp(o.seconds, .02, 20), vel: SL.clamp(note.v === undefined ? .8 : note.v, .05, 1), sr: sr, rnd: SL.rng(seed), n: function (sec) { return Math.max(1, Math.round(SL.clamp(sec, .001, 26) * sr)); } });
    if (!Array.isArray(chs)) chs = [chs];
    chs = D.clean(chs.map(function (b) { return b.length ? b : D.buffer(1); }));
    D.fades(chs, sr, .0008, .012);
    D.limit(chs, sr, .8);
    return chs;
  };

  SL.TRACK = {
    volume: { label: 'Volume', tip: 'How loud this part is', value: .8, min: 0, max: 1.5, step: .01, unit: '%' },
    pan: { label: 'Left or right', tip: 'Where this part sits between your ears', value: 0, min: -1, max: 1, step: .01, unit: 'pan' },
    tone: { label: 'Brightness', tip: 'Dark and soft, or open and clear', value: 1, min: 0, max: 1, step: .01, unit: '%' },
    space: { label: 'Space', tip: 'How much room echo this part gets', value: .2, min: 0, max: 1, step: .01, unit: '%' },
    enter: { label: 'Joins at tension', tip: 'This part only plays once tension reaches this level. 0 means always', value: 0, min: 0, max: 1, step: .05, unit: '%' },
  };
  SL.toneHz = function (t) { return 160 * Math.pow(118, SL.clamp(t, 0, 1)); };

  /* Fills in anything missing so the rest of the code can trust a song. */
  SL.cleanSong = function (g) {
    g = g || {}; g.id = g.id || SL.uid('song'); g.name = g.name || 'New song'; g.bpm = SL.clamp(g.bpm || 100, 30, 240); g.bars = SL.clamp(Math.round(g.bars || 4), 1, 64); g.beats = SL.clamp(Math.round(g.beats || 4), 2, 12);
    g.key = (((g.key | 0) % 12) + 12) % 12; g.scale = SL.SCALES[g.scale] ? g.scale : 'minor'; g.swing = SL.clamp(g.swing || 0, 0, .6); g.volume = g.volume === undefined ? 1 : SL.clamp(g.volume, 0, 1.5); g.seed = g.seed || 1;
    g.tracks = (g.tracks || []).filter(function (t) { return SL.INSTRUMENTS[t.instrument]; }).map(function (t) {
      var c = SL.cleanSettings(SL.TRACK, t), k; for (k in c) t[k] = c[k];
      t.id = t.id || SL.uid('t'); t.name = t.name || SL.INSTRUMENTS[t.instrument].name; t.settings = SL.cleanSettings(SL.INSTRUMENTS[t.instrument].settings, t.settings);
      t.notes = (t.notes || []).filter(function (n) { return n && isFinite(n.t) && n.t >= 0; }).map(function (n) { return { t: +n.t, d: SL.clamp(n.d || .25, .02, 64), p: n.p, v: SL.clamp(n.v === undefined ? .8 : n.v, .05, 1) }; }).sort(function (a, b) { return a.t - b.t; });
      return t;
    });
    return g;
  };
  /* Swing pushes every second eighth note later. */
  SL.swung = function (t, swing) { if (!swing) return t; var b = Math.floor(t), f = t - b, h = .5 + swing * .33; return b + (f < .5 ? f / .5 * h : h + (f - .5) / .5 * (1 - h)); };
  /* Notes that sound the same share one key, so each is only made once. */
  SL.noteKey = function (track, note, bpm) {
    var m = SL.INSTRUMENTS[track.instrument], sec = m.rows ? 0 : Math.max(.05, Math.round(note.d * 60 / bpm * 20) / 20), v = Math.ceil(note.v * 4) / 4;
    return { key: track.instrument + '|' + JSON.stringify(track.settings || {}) + '|' + note.p + '|' + sec + '|' + v, instrument: track.instrument, settings: track.settings, note: { p: note.p, v: v }, seconds: sec || .2, gain: note.v / v };
  };

  /* Whole song to samples. o: {sr, tension 0 to 1, loop (tails wrap to the start), times (play it through this many times), only: trackId}. */
  SL.renderSong = function (g, o) {
    o = o || {}; g = SL.cleanSong(SL.clone(g));
    var sr = o.sr || 44100, spb = 60 / g.bpm, len = Math.max(1, Math.round(g.bars * g.beats * spb * sr)), times = o.loop ? 1 : Math.max(1, o.times || 1), n = o.loop ? len : len * times + Math.round(sr * 3), L = D.buffer(n), R = D.buffer(n), wet = D.buffer(n), cache = {}, tension = o.tension === undefined ? 1 : o.tension;
    /* For loops, run a filter over the end first so nothing clicks where the song starts again. */
    function around(b, fn) { if (!o.loop) return fn(b); var k = Math.min(n, sr), x = D.buffer(n + k); x.set(b.subarray(n - k), 0); x.set(b, k); return fn(x).slice(k); }
    g.tracks.forEach(function (t) {
      if (t.muted || (o.only && o.only !== t.id) || t.enter > tension) return;
      var buf = [D.buffer(n), D.buffer(n)], a = (t.pan + 1) * Math.PI / 4, gl = Math.cos(a) * 1.2, gr = Math.sin(a) * 1.2, r, i;
      for (r = 0; r < times; r++) t.notes.forEach(function (note) {
        if (note.t >= g.bars * g.beats) return;
        var k = SL.noteKey(t, note, g.bpm), c = cache[k.key] || (cache[k.key] = SL.renderNote(k.instrument, k.settings, k.note, { sr: sr, seconds: k.seconds, seed: 1 })), st = Math.round(SL.swung(note.t, g.swing) * spb * sr) + r * len;
        D.mix(buf[0], c[0], st, k.gain * t.volume * g.volume, o.loop); D.mix(buf[1], c[c.length - 1], st, k.gain * t.volume * g.volume, o.loop);
      });
      if (t.tone < 1) buf = buf.map(function (b) { return around(b, function (x) { return D.filter(x, sr, 'low', SL.toneHz(t.tone), .7); }); });
      for (i = 0; i < n; i++) { L[i] += buf[0][i] * gl; R[i] += buf[1][i] * gr; wet[i] += (buf[0][i] + buf[1][i]) * .5 * t.space; }
    });
    var room = D.room(wet, sr, 2.4, .4, SL.rng(g.seed)), c = [L, R], i;
    c.forEach(function (b, s) { D.mix(b, room[s], 0, .9, !!o.loop); for (i = 0; i < b.length; i++) b[i] *= SL.MUSIC_GAIN; });
    c = c.map(function (b) { return around(b, function (x) { return D.clean([x])[0]; }); }); if (!o.loop) D.fades(c, sr, .002, 1.2); D.limit(c, sr, SL.CEILING, !!o.loop);
    return { channels: c, sr: sr, loop: !!o.loop, seconds: n / sr };
  };
  SL.MUSIC_GAIN = .5;

  SL.instrument({
    id: 'soft-keys', name: 'Soft keys', group: 'Keys', tip: 'A gentle electric piano',
    settings: { bell: { label: 'Bell', tip: 'Adds a glassy ping to the start', value: .4, min: 0, max: 1, step: .01, unit: '%' }, ring: { label: 'Ring out', tip: 'How long notes keep sounding', value: .5, min: 0, max: 1, step: .01, unit: '%' } },
    note: function (s, x) {
      var len = Math.min(5, x.seconds + .3 + s.ring * 1.2), n = x.n(len), b = D.buffer(n), i, t, p, e, dec = .8 + s.ring * 3, rel;
      for (i = 0; i < n; i++) { t = i / x.sr; p = 6.28318 * x.hz * t; rel = t > x.seconds ? Math.exp(-(t - x.seconds) * (9 - s.ring * 6)) : 1; e = Math.min(1, t / .004) * Math.exp(-t * 2.2 / dec) * rel; b[i] = .34 * x.vel * e * (Math.sin(p + Math.sin(p) * (.4 + x.vel * 1.1) * Math.exp(-t * 3)) + s.bell * .35 * Math.sin(p * 4.01 + 1.2 * Math.sin(p * 7)) * Math.exp(-t * 9)); }
      return b;
    },
  });
});
