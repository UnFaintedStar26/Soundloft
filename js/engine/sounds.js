/* Sounds. A maker is a small sound machine with settings. A sound is saved as a recipe:
   {id, name, maker, settings, seed, finish}. Rendering a recipe always gives the same samples. */
Soundloft.define('sounds', function (SL) {
  var D = SL.dsp;
  /* Every sound has these, whatever made it. */
  SL.FINISH = {
    volume: { label: 'Volume', tip: 'How loud this sound is next to the others', value: 1, min: 0, max: 1.5, step: .01, unit: '%' },
    pitch: { label: 'Pitch', tip: 'Shifts the whole sound lower or higher, in piano keys', value: 0, min: -24, max: 24, step: 1, unit: 'keys' },
    low: { label: 'Cut lows', tip: 'Removes rumble from the bottom of the sound', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    high: { label: 'Cut highs', tip: 'Makes the sound duller, as if heard through a wall', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    room: { label: 'Room', tip: 'Adds the echo of a space around the sound', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    roomSize: { label: 'Room size', tip: 'From a small cupboard to a huge cave', value: .35, min: 0, max: 1, step: .01, unit: '%' },
    fadeIn: { label: 'Fade in', tip: 'How gently the sound begins', value: 0, min: 0, max: 3, step: .01, unit: 's' },
    fadeOut: { label: 'Fade out', tip: 'How gently the sound ends', value: 0, min: 0, max: 3, step: .01, unit: 's' },
    reverse: { label: 'Backwards', tip: 'Plays the sound from the end to the start', value: false },
  };
  SL.CEILING = .89;         // no rendered sound goes above this
  SL.LOUD = .16;            // loudness every sound is evened out to before its own volume

  /* SL.maker({id, name, group, tip, loop, settings, make(s, x)})
     make gets cleaned settings s and x = {sr, rnd, seed, n(seconds) -> samples}. It returns a Float32Array or [left, right].
     loop: true means it is a steady sound; make returns a stretch and it is blended into a seamless loop (skip with seamless: true).
     loud: relative loudness (1 normal, .5 for a soft thing, 1.4 for thunder). */
  SL.maker = function (m) { m.settings = m.settings || {}; SL.MAKERS[m.id] = m; return m; };
  /* SL.ready({id, name, group, maker, settings, seed, finish, tags, tip}) adds a ready sound to the library. */
  SL.ready = function (r) { r.seed = r.seed || 1; SL.LIBRARY.push(r); return r; };

  SL.isLoop = function (r) { if (!r) return false; if (r.kind === 'file') return !!r.loop; var m = SL.MAKERS[r.maker]; if (!m) return false; return typeof m.loop === 'function' ? !!m.loop(SL.cleanSettings(m.settings, r.settings)) : !!m.loop; };

  /* One place all samples pass through: cleans, shapes, loops, evens out loudness, fades and limits. */
  SL.finishSound = function (chs, sr, o) {
    var f = SL.cleanSettings(SL.FINISH, o.finish), loop = !!o.loop, rnd = SL.rng((o.seed || 1) + 77), k, wet, i, c, loud, pk;
    chs = D.clean(chs.map(function (b) { return b.length ? b : D.buffer(1); }));
    if (chs.length === 2 && chs[0].length !== chs[1].length) { k = Math.min(chs[0].length, chs[1].length); chs = [chs[0].slice(0, k), chs[1].slice(0, k)]; }
    if (f.reverse) chs.forEach(function (b) { b.reverse(); });
    if (f.pitch) chs = chs.map(function (b) { return D.resample(b, Math.pow(2, f.pitch / 12)); });
    /* Seamless loops are filtered with their own end in front, so the join stays smooth. */
    function cut(type, hz) { chs.forEach(function (b) { if (!loop || !o.seamless) return D.filter(b, sr, type, hz, .7); var c = Math.min(b.length, Math.round(sr * .2)), t = D.buffer(b.length + c); t.set(b.subarray(b.length - c)); t.set(b, c); D.filter(t, sr, type, hz, .7); b.set(t.subarray(c)); }); }
    if (f.low > 0) cut('high', 30 * Math.pow(50, f.low));
    if (f.high > 0) cut('low', 16000 * Math.pow(.02, f.high));
    if (f.room > 0) {
      wet = D.room(chs.length === 2 ? chs[0].map(function (v, i) { return (v + chs[1][i]) * .5; }) : chs[0], sr, .15 + f.roomSize * f.roomSize * 5, .35, rnd);
      k = wet[0].length;
      chs = [0, 1].map(function (s) { var d = chs[Math.min(s, chs.length - 1)], b = D.buffer(loop ? d.length : k); for (i = 0; i < d.length; i++) b[i] = d[i] * (1 - f.room * .5); D.mix(b, wet[s], 0, f.room * 1.1, loop); return b; });
    }
    if (loop && !o.seamless) chs = D.loopify(chs, sr, o.kind === 'file' ? Math.min(.25, chs[0].length / sr * .1) : Math.min(1.2, chs[0].length / sr * .25));
    loud = D.loudness(chs, sr); pk = D.peak(chs);
    if (loud > 1e-5 && o.level !== false) { k = Math.min(SL.LOUD * (o.loud || 1) / loud, .8 / pk * 1.6); chs.forEach(function (b) { for (i = 0; i < b.length; i++) b[i] *= k; }); }
    chs.forEach(function (b) { for (i = 0; i < b.length; i++) b[i] *= f.volume; });
    if (!loop) D.fades(chs, sr, Math.max(.0015, f.fadeIn), Math.max(.012, f.fadeOut));
    D.limit(chs, sr, SL.CEILING, loop);
    return chs;
  };

  /* Render a recipe. o: {sr, seedShift (another take of the same sound)}. Returns {channels, sr, loop, seconds}. */
  SL.renderSound = function (r, o) {
    o = o || {};
    var sr = o.sr || 44100, m = SL.MAKERS[r.maker], s, chs, seed = (r.seed || 1) + (o.seedShift || 0) * 7919, loop;
    if (!m) throw new Error('No sound maker called "' + r.maker + '"');
    s = SL.cleanSettings(m.settings, r.settings); loop = SL.isLoop(r);
    chs = m.make(s, { sr: sr, rnd: SL.rng(seed), seed: seed, n: function (sec) { return Math.max(1, Math.round(SL.clamp(sec, .001, 30) * sr)); } });
    if (!Array.isArray(chs)) chs = [chs];
    chs = SL.finishSound(chs, sr, { finish: r.finish, loop: loop, seamless: m.seamless, loud: typeof m.loud === 'function' ? m.loud(s) : m.loud, seed: seed });
    return { channels: chs, sr: sr, loop: loop, seconds: chs[0].length / sr };
  };

  /* The general sound maker: any short game sound from scratch. */
  var shapes = [['sine', 'Smooth'], ['triangle', 'Soft'], ['square', 'Hollow'], ['saw', 'Buzzy'], ['noise', 'Hiss'], ['metal', 'Metal']];
  SL.maker({
    id: 'scratch', name: 'From scratch', group: 'Game', tip: 'A small synthesizer for any short sound: coins, jumps, lasers, hits and things nobody has named yet',
    settings: {
      shape: { label: 'Wave', tip: 'The raw color of the sound', value: 'square', options: shapes, section: 'Sound' },
      width: { label: 'Thickness', tip: 'Thin and nasal, or full. Works on the Hollow wave', value: .5, min: .06, max: .94, step: .01, unit: '%', section: 'Sound' },
      second: { label: 'Second voice', tip: 'Adds a copy of the wave next to the first', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Sound' },
      secondKeys: { label: 'Second pitch', tip: 'How far the second voice sits from the first, in piano keys', value: 7, min: -24, max: 24, step: 1, unit: 'keys', section: 'Sound' },
      hiss: { label: 'Hiss', tip: 'Mixes in noise, for air and impact', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Sound' },
      note: { label: 'Pitch', tip: 'How high the sound starts', value: 69, min: 24, max: 108, step: 1, unit: 'note', section: 'Pitch' },
      slide: { label: 'Slide', tip: 'Moves the pitch down or up over the sound', value: 0, min: -48, max: 48, step: 1, unit: 'keys', section: 'Pitch' },
      bend: { label: 'Slide speed', tip: 'Even slide, or most of it right at the start', value: .3, min: 0, max: 1, step: .01, unit: '%', section: 'Pitch' },
      jump: { label: 'Jump', tip: 'A sudden step to another note, like a coin', value: 0, min: -24, max: 24, step: 1, unit: 'keys', section: 'Pitch' },
      jumpAt: { label: 'Jump time', tip: 'When the step happens', value: .3, min: .02, max: .95, step: .01, unit: '%', section: 'Pitch' },
      wobble: { label: 'Wobble', tip: 'Shakes the pitch up and down', value: 0, min: 0, max: 12, step: .1, unit: 'keys', section: 'Pitch' },
      wobbleRate: { label: 'Wobble speed', tip: 'How fast it shakes', value: 8, min: .5, max: 60, step: .5, unit: 'per s', section: 'Pitch' },
      attack: { label: 'Rise', tip: 'How long it takes to reach full volume', value: .002, min: .001, max: 1, step: .001, unit: 's', section: 'Shape in time' },
      hold: { label: 'Hold', tip: 'How long it stays at full volume', value: .05, min: 0, max: 1.5, step: .01, unit: 's', section: 'Shape in time' },
      fall: { label: 'Fall', tip: 'How long it takes to fade away', value: .25, min: .01, max: 3, step: .01, unit: 's', section: 'Shape in time' },
      punch: { label: 'Punch', tip: 'Extra loudness right at the start', value: .2, min: 0, max: 1, step: .01, unit: '%', section: 'Shape in time' },
      repeats: { label: 'Repeats', tip: 'Plays it several times in a row', value: 1, min: 1, max: 12, step: 1, unit: 'x', section: 'Shape in time' },
      gap: { label: 'Repeat gap', tip: 'Time between repeats', value: .08, min: .02, max: .6, step: .01, unit: 's', section: 'Shape in time' },
      bright: { label: 'Brightness', tip: 'Dark and muffled, or open and sharp', value: 1, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      sweep: { label: 'Brightness slide', tip: 'Gets darker or brighter as it plays', value: 0, min: -1, max: 1, step: .01, unit: '%', section: 'Tone' },
      ring: { label: 'Ring', tip: 'Makes the tone whistle at its edge', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      thin: { label: 'Thin out', tip: 'Removes the low part', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      grit: { label: 'Grit', tip: 'Rough, overloaded edge', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      retro: { label: 'Retro', tip: 'Old game console crunch', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      echo: { label: 'Echo', tip: 'Repeats that fade away', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      echoTime: { label: 'Echo gap', tip: 'Time between echoes', value: .14, min: .02, max: .6, step: .01, unit: 's', section: 'Tone' },
    },
    make: function (s, x) {
      var sr = x.sr, len = s.attack + s.hold + s.fall, n = x.n(len), i, t, u, b, b2, h, k, one;
      function pitch(t) { u = t / len; var e = s.bend > 0 ? 1 - Math.pow(1 - Math.min(1, u), 1 + s.bend * 8) : u; return s.note + s.slide * e + (u >= s.jumpAt ? s.jump : 0) + (s.wobble ? Math.sin(t * s.wobbleRate * 6.2832) * s.wobble : 0); }
      function hz(t) { return SL.clamp(D.hz(pitch(t)), 16, sr * .45); }
      function wave(mul) {
        if (s.shape === 'noise') return D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { return hz(t) * mul * 2; }, 1.2);
        if (s.shape === 'metal') { var o = D.buffer(n); [1, 1.483, 1.932, 2.546, 2.63, 3.9].forEach(function (r, j) { D.mix(o, D.osc(n, sr, 'square', function (t) { return hz(t) * r * mul; }, { phase: j * .17 }), 0, .22); }); return o; }
        return D.osc(n, sr, s.shape, function (t) { return hz(t) * mul; }, { width: s.width });
      }
      b = wave(1);
      if (s.second > 0) { b2 = wave(Math.pow(2, (s.secondKeys + .06) / 12)); for (i = 0; i < n; i++) b[i] = (b[i] + b2[i] * s.second) / (1 + s.second * .6); }
      if (s.hiss > 0) { h = D.noise(n, x.rnd); for (i = 0; i < n; i++) b[i] = b[i] * (1 - s.hiss * .7) + h[i] * s.hiss * .8; }
      D.drive(b, s.grit * s.grit);
      if (s.retro > 0) D.crush(b, 12 - s.retro * 9, 1 + s.retro * s.retro * 22 * sr / 44100);
      if (s.bright < 1 || s.sweep || s.ring > 0) D.filter(b, sr, 'low', function (t) { return 90 * Math.pow(220, SL.clamp(s.bright + s.sweep * t / len, 0, 1)); }, .7 + s.ring * s.ring * 14);
      if (s.thin > 0) D.filter(b, sr, 'high', 30 * Math.pow(120, s.thin), .7);
      for (i = 0; i < n; i++) { t = i / sr; k = t < s.attack ? t / s.attack : t < s.attack + s.hold ? 1 + s.punch * (1 - (t - s.attack) / Math.max(.001, s.hold)) : Math.pow(1 - (t - s.attack - s.hold) / s.fall, 2); b[i] *= Math.max(0, k); }
      if (s.repeats > 1) { one = b; b = D.buffer(Math.min(sr * 12, n + (s.repeats - 1) * s.gap * sr)); D.fades([one], sr, .001, .004); for (k = 0; k < s.repeats; k++) D.mix(b, one, k * s.gap * sr, Math.pow(.86, k)); }
      if (s.echo > 0) b = D.echo(b, sr, s.echoTime, s.echo * .7, s.echo * .8, Math.min(4, s.echoTime * (2 + s.echo * 9)));
      return b;
    },
  });
});
