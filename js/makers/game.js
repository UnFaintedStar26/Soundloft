/* Sound makers for games: rewards, buttons, jumps, weapons, magic, machines, sci-fi, creatures, voices and horror.
   Loops here repeat exactly: every wave and wobble fits a whole number of times into the loop (see ring). */
Soundloft.define('makers/game', function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2, lerp = SL.lerp, clamp = SL.clamp, hz = D.hz;

  /* ---- short ways to write settings ---- */
  function pct(label, tip, value) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%' }; }
  function knob(label, tip, value, min, max, unit, step) { return { label: label, tip: tip, value: value, min: min, max: max, step: step || (unit === 's' ? .01 : 1), unit: unit }; }
  function pick(label, tip, value, options) { return { label: label, tip: tip, value: value, options: options }; }
  function flag(label, tip, value) { return { label: label, tip: tip, value: value }; }
  function note(value, min, max) { return knob('Pitch', 'How low or high it sounds', value, min, max, 'note'); }
  /* parts('Heading', {...}, 'Heading', {...}) joins settings and puts each group under its heading */
  function parts() { var o = {}, i, k; for (i = 0; i < arguments.length; i += 2) for (k in arguments[i + 1]) { o[k] = arguments[i + 1][k]; o[k].section = arguments[i]; } return o; }
  function steady(s) { return s.steady; }
  /* Adds a maker. A sound that plays once loses the silence at its end. A loop is prepared so that the
     rumble filter in finishSound (D.clean) meets the same signal at the start as at the end, with no click. */
  function maker(m) {
    var inner = m.make;
    m.make = function (s, x) {
      var out = inner(s, x), loop = typeof m.loop === 'function' ? m.loop(s) : m.loop, chs = Array.isArray(out) ? out : [out], top, i, c, end = 0;
      if (loop) return chs.map(function (b) { var n = b.length, o = D.buffer(n), mean = 0, sum = 0, i; for (i = 0; i < n; i++) mean += b[i]; mean /= n; for (i = 0; i < n; i++) { o[i] = b[i] - mean + sum * .0005; sum += b[i] - mean; } return o; });
      top = D.peak(chs) * .0025; for (c = 0; c < chs.length; c++) for (i = chs[c].length - 1; i > end; i--) if (Math.abs(chs[c][i]) > top) end = i;
      end = Math.min(chs[0].length, end + Math.round(.02 * x.sr)); return chs.map(function (b) { return b.slice(0, end); });
    };
    return SL.maker(m);
  }
  var KEEP = 'Loops without a gap, or plays once and fades';

  /* ---- shared sound tools ---- */
  /* A stretch of time that repeats exactly. It renders a little extra in front so filters settle, and cut() removes it. */
  function ring(x, seconds, pre) {
    var sr = x.sr, n = x.n(seconds), P = Math.round((pre === undefined ? .3 : pre) * sr), N = n + P, T = n / sr, g = { n: n, N: N, P: P, T: T };
    g.whole = function (f) { return Math.max(1, Math.round(f * T)) / T; };
    g.tile = function (b) { var o = D.buffer(N), i, j = (n - P % n) % n; for (i = 0; i < N; i++) { o[i] = b[j]; if (++j >= n) j = 0; } return o; };
    g.noise = function (color) {
      var w = g.tile(D.noise(n, x.rnd)), i, l = 0, p0 = 0, p1 = 0, p2 = 0, v;
      if (color === 'pink') for (i = 0; i < N; i++) { v = w[i]; p0 = .99765 * p0 + v * .099046; p1 = .963 * p1 + v * .2965164; p2 = .57 * p2 + v * 1.0526913; w[i] = (p0 + p1 + p2 + v * .1848) * .22; }
      if (color === 'brown') for (i = 0; i < N; i++) { l = l * .996 + w[i] * .06; w[i] = l * 1.6; }
      return w;
    };
    /* slow random curve 0 to 1 */
    g.drift = function (rate) {
      var k = Math.max(2, Math.round(rate * T)), v = [], b = D.buffer(n), i, f, a; for (i = 0; i < k; i++) v.push(x.rnd());
      for (i = 0; i < n; i++) { f = i / n * k; a = Math.floor(f); f -= a; f = f * f * (3 - 2 * f); b[i] = v[a % k] + (v[(a + 1) % k] - v[a % k]) * f; }
      return g.tile(b);
    };
    g.lfo = function (rate, phase) { var f = g.whole(rate) * TAU, p = (phase || 0) * TAU; return function (t) { return Math.sin((t - P / sr) * f + p); }; };
    /* wave; freq is Hz or an array that repeats with the loop */
    g.tone = function (shape, freq, o) {
      var c = 0, i, k, a;
      if (typeof freq === 'number') return D.osc(N, sr, shape, g.whole(freq), o);
      for (i = P; i < N; i++) c += freq[i]; c /= sr; k = Math.max(1, Math.round(c)) / c; a = D.buffer(N);
      for (i = 0; i < N; i++) a[i] = freq[i] * k;
      return D.osc(N, sr, shape, a, o);
    };
    g.cut = function (b) { return b.slice(P); };
    return g;
  }
  function add(dst, src, gain) { for (var i = 0; i < dst.length; i++) dst[i] += src[i] * gain; return dst; }
  /* Rise, stay, fall. All in seconds. */
  function swell(b, sr, rise, fall, bend) {
    var n = b.length, a = Math.max(1, Math.min(n, rise * sr)), z = Math.max(1, Math.min(n, fall * sr)), i, k;
    for (i = 0; i < n; i++) { k = Math.min(1, i / a); if (n - i < z) k *= Math.pow((n - i) / z, bend || 1.6); b[i] *= k; }
    return b;
  }
  /* A tone whose pitch slides from f0 to f1 Hz (most of it early when quick is high) and dies away. */
  function drop(sr, f0, f1, seconds, quick, attack) {
    var n = Math.max(8, Math.round(seconds * sr)), b = D.buffer(n), p = 0, i, u, k = 6.9 / n, a = Math.max(1, (attack || .002) * sr), r = Math.log(f1 / f0);
    for (i = 0; i < n; i++) { u = i / n; b[i] = Math.sin(p) * Math.min(1, i / a) * Math.exp(-k * i) * (n - i < 60 ? (n - i) / 60 : 1); p += TAU * f0 * Math.exp(r * (1 - Math.exp(-u * (quick || 4)))) / sr; }
    return b;
  }
  /* Short puff of filtered noise. */
  function puff(x, seconds, cut, q, attack, type) { var n = Math.max(8, Math.round(seconds * x.sr)); return D.multiply(D.filter(D.noise(n, x.rnd), x.sr, type || 'band', cut, q || 1), D.decay(n, x.sr, seconds, attack || .001)); }
  /* Several ringing bands side by side that can move: mouths, throats and metal.
     shape(i, F) fills F with [Hz, width Hz, level] for each band. */
  function bands(src, sr, count, shape) {
    var n = src.length, o = D.buffer(n), F = new Float64Array(count * 3), a = new Float64Array(count), c = new Float64Array(count), l = new Float64Array(count), i, j, k, e, g, r, d, e1, f1, v3, v1, v2, s1, s2, lv, st;
    for (i = 0; i < n; i += 32) {
      e = Math.min(n, i + 32); shape(i, F);
      for (k = 0; k < count; k++) {
        g = Math.tan(Math.PI * clamp(F[k * 3], 20, sr * .45) / sr); r = clamp(F[k * 3 + 1] / Math.max(20, F[k * 3]), .004, 2); d = 1 / (1 + g * (g + r)); e1 = g * d; f1 = g * e1;
        s1 = a[k]; s2 = c[k]; lv = i ? l[k] : F[k * 3 + 2]; st = (F[k * 3 + 2] - lv) / 32;
        for (j = i; j < e; j++) { v3 = src[j] - s2; v1 = d * s1 + e1 * v3; v2 = s2 + e1 * s1 + f1 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; lv += st; o[j] += v1 * r * lv; }
        a[k] = s1; c[k] = s2; l[k] = F[k * 3 + 2];
      }
    }
    return o;
  }
  /* Mouth shapes: [Hz, width, level] four times. */
  var VOWELS = {
    ah: [730, 90, 1, 1090, 110, .65, 2440, 160, .14, 3400, 250, .08], eh: [530, 80, .85, 1840, 120, .5, 2480, 160, .3, 3500, 250, .12],
    ee: [280, 60, .75, 2290, 130, .5, 3010, 180, .4, 3600, 260, .2], oh: [500, 80, 1, 840, 100, .6, 2410, 160, .08, 3300, 250, .04],
    oo: [310, 65, .8, 870, 100, .28, 2240, 160, .05, 3200, 250, .03], mm: [250, 70, .9, 1080, 160, .07, 2150, 200, .035, 3000, 300, .015]
  }, VOWEL_LIST = ['ah', 'eh', 'ee', 'oh', 'oo'];
  var MOUTHS = [['ah', 'Ah'], ['eh', 'Eh'], ['ee', 'Ee'], ['oh', 'Oh'], ['oo', 'Oo'], ['mm', 'Mm']];
  function blend(F, a, b, t, size, count) { for (var k = 0; k < count * 3; k += 3) { F[k] = (a[k] + (b[k] - a[k]) * t) * size; F[k + 1] = (a[k + 1] + (b[k + 1] - a[k + 1]) * t) * size; F[k + 2] = a[k + 2] + (b[k + 2] - a[k + 2]) * t; } }
  /* Like an old tape: the pitch drifts. wave(t) gives a delay in seconds. */
  function warble(b, sr, wave) { var n = b.length, o = D.buffer(n), i, p, k; for (i = 0; i < n; i++) { p = i - wave(i / sr) * sr; if (p < 0) p = 0; k = Math.floor(p); p -= k; o[i] = (b[k] || 0) * (1 - p) + (b[k + 1] || 0) * p; } return o; }

  /* Loops without much treble are made at half the sample rate, twice as quick. double() brings one back to full rate. */
  function halfRate(x) { var y = { sr: x.sr / 2, rnd: x.rnd, seed: x.seed }; y.n = function (sec) { return Math.max(1, Math.round(sec * y.sr)); }; return y; }
  function double(b) { var n = b.length, o = D.buffer(n * 2), i; for (i = 0; i < n; i++) { o[i * 2] = b[i]; o[i * 2 + 1] = (9 * (b[i] + b[(i + 1) % n]) - b[(i + n - 1) % n] - b[(i + 2) % n]) / 16; } return o; }

  /* ---- note figures made from rules ---- */
  var SCALES = { bright: [0, 2, 4, 7, 9], dark: [0, 3, 5, 7, 10], dreamy: [0, 4, 6, 7, 11], mystery: [0, 2, 4, 6, 8, 10], clash: [0, 1, 6, 7], major: [0, 4, 7], minor: [0, 3, 7] };
  var SCALE_MENU = [['bright', 'Bright'], ['dark', 'Dark'], ['dreamy', 'Dreamy'], ['mystery', 'Mystery'], ['major', 'Happy chord'], ['minor', 'Sad chord'], ['clash', 'Clashing']];
  var FIGURES = [['hold', 'Same note'], ['rise', 'Climb'], ['fall', 'Come down'], ['arch', 'Up and back'], ['leap', 'Zigzag'], ['spring', 'Dip then up'], ['trill', 'Two notes'], ['wander', 'Wander']];
  function key(scale, step) { var l = SCALES[scale], o = Math.floor(step / l.length); return l[step - o * l.length] + 12 * o; }
  function figure(kind, count, scale, rnd) {
    var o = [], i, p = 0, top = Math.ceil((count - 1) / 2);
    for (i = 0; i < count; i++) {
      if (kind === 'rise') p = i; else if (kind === 'fall') p = -i; else if (kind === 'arch') p = i <= top ? i : 2 * top - i;
      else if (kind === 'leap') p = (i >> 1) + (i & 1 ? 3 : 0); else if (kind === 'spring') p = i === 0 ? 0 : i === 1 ? -2 : i - 1 + (i >> 1);
      else if (kind === 'trill') p = i & 1 ? 2 : 0; else if (kind === 'wander') { if (i) p += [-2, -1, 1, 1, 2, 3][Math.floor(rnd() * 6)]; if (p > 6) p -= 5; if (p < -4) p += 4; if (i === count - 1 && count > 2) p = 0; }
      o.push(key(scale, p));
    }
    return o;
  }

  /* ================= Pickups and rewards ================= */
  /* Struck tones: [how many times the note, loudness, share of the ring time] */
  var TONES = {
    bell: [[1, 1, 1], [2, .42, .7], [3.01, .3, .45], [4.17, .2, .3], [6.79, .13, .14]], coin: [[1, .8, 1], [1.004, .5, .8], [2.71, .7, .7], [2.717, .4, .6], [4.86, .5, .4], [7.4, .35, .22]],
    glass: [[1, 1, 1], [2.32, .5, .6], [4.25, .32, .35], [6.63, .2, .2]], soft: [[1, 1, 1], [2, .16, .5], [3, .05, .3]],
    box: [[1, 1, 1], [2.003, .16, .6], [3.02, .1, .4], [6.27, .28, .09], [11.4, .12, .04]], pluck: [[1, 1, 1], [2, .6, .6], [3, .42, .42], [4, .3, .3], [5, .22, .22], [6, .15, .16], [8, .1, .1]]
  };
  var TONE_MENU = [['bell', 'Bell'], ['coin', 'Metal'], ['glass', 'Glass'], ['soft', 'Soft'], ['box', 'Music box'], ['pluck', 'Pluck'], ['chip', 'Console'], ['glow', 'Glow']];
  function strike(tone, f, seconds, sr) {
    var n = Math.round(Math.min(7, seconds * (tone === 'glow' ? 1 : 1.25) + .03) * sr), b, c;
    if (tone === 'chip') return D.multiply(D.osc(n, sr, 'pulse', f, { width: .25 }), D.points(n, sr, [[0, .5], [.004, .55], [seconds * .3, .34], [seconds, 0]], 1.4));
    if (tone === 'glow') { b = D.osc(n, sr, 'saw', f); add(b, D.osc(n, sr, 'saw', f * 1.006), .8); D.filter(b, sr, 'low', function (t) { return Math.min(9000, f * (1.2 + 7 * Math.exp(-t * 5 / seconds))); }, 1); return D.multiply(D.gain(b, .5), D.points(n, sr, [[0, 0], [.012, 1], [seconds * .4, .6], [seconds, 0]], 1.5)); }
    c = TONES[tone].map(function (m) { return { f: f * m[0], a: m[1] / (1 + f * m[0] / 9000), d: seconds * m[2] }; });
    b = D.modes(n, sr, c); return D.fades([b], sr, tone === 'soft' ? .008 : .0008, .01)[0];
  }
  maker({
    id: 'chime', name: 'Note chime', group: 'Pickups and rewards', tip: 'Short figures of notes for coins, gems, level ups, secrets and music boxes',
    settings: parts('Tune', {
      figure: pick('Shape', 'The path the notes take', 'rise', FIGURES),
      notes: knob('Notes', 'How many notes are played', 3, 1, 16, 'x'),
      note: note(76, 40, 100),
      scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU),
      gap: knob('Note gap', 'Time between one note and the next', .08, .02, .8, 's'),
      chord: pct('Last chord', 'Adds more notes to the last one for a grand end', 0)
    }, 'Tone', {
      tone: pick('Tone', 'What the notes are played on', 'bell', TONE_MENU),
      ring: knob('Ring', 'How long each note keeps ringing', .6, .04, 4, 's'),
      glitter: pct('Glitter', 'Tiny high sparkles around the notes', 0),
      thump: pct('Thump', 'A soft low push under the first note', 0),
      wobble: pct('Wobble', 'Drifts out of tune like an old toy', 0),
      echo: pct('Echo', 'Repeats that fade away', 0),
      retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, f = figure(s.figure, s.notes, s.scale, x.rnd), last = f.length - 1, long = s.ring * (last ? 1.5 : 1), len = Math.min(12, last * s.gap + long * 1.25 + .05), b = D.buffer(x.n(len)), slack = s.wobble * .012, i, k, t;
      f.forEach(function (v, i) {
        var at = (i * s.gap + (s.wobble ? x.rnd() * slack * 4 : 0)) * sr, d = i === last ? long : s.ring;
        D.mix(b, strike(s.tone, hz(s.note + v), d, sr), at, i === last ? 1 : .8);
        if (i === last && s.chord > 0) [2, 4, SCALES[s.scale].length].forEach(function (up, j) { var top = 0; while (key(s.scale, top) < v) top++; D.mix(b, strike(s.tone, hz(s.note + (SCALES[s.scale].length < 5 ? key(s.scale, top + 1 + j) : key(s.scale, top + up))), d, sr), at + (j + 1) * .012 * sr, s.chord * .6); });
      });
      if (s.thump > 0) D.mix(b, drop(sr, 190, 70, .22, 5), 0, s.thump * 1.2);
      for (i = 0, k = Math.round(s.glitter * (6 + len * 14)); i < k; i++) { t = x.rnd(); D.mix(b, strike('glass', hz(s.note + 24 + key(s.scale, Math.floor(x.rnd() * 8))), .12 + x.rnd() * .2, sr), t * (last * s.gap + long * .5) * sr, .22 * (1 - t * .6)); }
      if (s.wobble > 0) b = warble(b, sr, function (t) { return s.wobble * (.0016 * (1 + Math.sin(t * 5.1)) + .004 * (1 + Math.sin(t * 1.3 + 1))); });
      if (s.retro > 0) D.crush(b, 11 - s.retro * 7, 1 + s.retro * 9);
      return s.echo > 0 ? D.echo(b, sr, .19, s.echo * .6, s.echo * .7, .2 + s.echo * 1.6) : b;
    }
  });
  maker({
    id: 'sparkle', name: 'Sparkle', group: 'Pickups and rewards', tip: 'A shower of tiny bells, for gems, fairies, stars and magic dust', loop: steady, seamless: true, loud: .75,
    settings: parts('Shower', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long the shower lasts when it plays once', 1.4, .2, 6, 's'),
      busy: knob('Sparkles', 'How many tiny bells each second', 24, 2, 70, 'per s'), climb: knob('Climb', 'The sparkles float up or fall down', 12, -30, 30, 'keys'),
      even: pct('Evenness', 'Scattered by chance, or in a steady row', .2)
    }, 'Tone', {
      note: note(88, 60, 106), spread: knob('Spread', 'How far apart the highest and lowest sparkles are', 14, 0, 30, 'keys'), scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU),
      ring: knob('Ring', 'How long each sparkle rings', .3, .03, 1.5, 's'), glass: pct('Glassiness', 'Soft and round, or sharp and glassy', .5), air: pct('Air', 'A breath of soft hiss around it', .15)
    }),
    make: function (s, x) {
      var sr = x.sr, T = s.steady ? 7 : s.length, n = x.n(s.steady ? T : T + s.ring), L = D.buffer(n), R = D.buffer(n), count = Math.max(1, Math.round(T * s.busy)), i, u, v, f, b, a, p, g, k;
      for (i = 0; i < count; i++) {
        u = lerp(x.rnd(), i / count, s.even); v = s.note + x.rnd() * s.spread + (s.steady ? 0 : s.climb * u); k = 0; while (key(s.scale, k) < v - 48) k++; f = hz(48 + key(s.scale, k)); if (f > 15000) f /= 2;
        a = (.35 + x.rnd() * .65) * (s.steady ? 1 : Math.min(1, u * 12 + .3) * Math.pow(1 - u * .85, 1.2)); p = x.rnd() * 1.4 - .7;
        b = D.modes(Math.round((s.ring * 1.2 + .01) * sr), sr, [{ f: f, a: 1, d: s.ring }, { f: f * 2.32, a: s.glass * .5, d: s.ring * .5 }, { f: f * 4.25, a: s.glass * .35, d: s.ring * .25 }]);
        D.fades([b], sr, .0006 + (1 - s.glass) * .006, .01); D.mix(L, b, u * T * sr, a * (1 - p) * .7, s.steady); D.mix(R, b, u * T * sr, a * (1 + p) * .7, s.steady);
      }
      if (s.air > 0) { g = ring(x, n / sr); b = D.filter(g.noise(), sr, 'high', Math.min(9000, hz(s.note) * 2.5), .7); u = g.drift(3); for (i = 0; i < g.N; i++) b[i] *= .3 + u[i]; b = g.cut(b); if (!s.steady) swell(b, sr, T * .2, T * .8); add(L, b, s.air * .35); add(R, b, s.air * .35); }
      return [L, R];
    }
  });

  /* ================= Buttons and menus ================= */
  maker({
    id: 'button', name: 'Button', group: 'Buttons and menus', tip: 'Clicks, taps, pops and beeps for menus, keyboards and switches', loud: .6,
    settings: parts('Press', {
      feel: pick('Feel', 'What the button seems to be made of', 'plastic', [['plastic', 'Plastic'], ['wood', 'Wood'], ['soft', 'Soft'], ['glass', 'Glass'], ['pop', 'Bubble'], ['beep', 'Beep']]),
      note: note(80, 40, 104), length: knob('Length', 'How long each tap rings', .07, .01, .5, 's'), click: pct('Click', 'The hard tick when it makes contact', .4), body: pct('Body', 'A low knock under the tap', .2)
    }, 'More taps', {
      taps: knob('Taps', 'How many taps are played', 1, 1, 24, 'x'), gap: knob('Tap gap', 'Time between taps', .09, .02, .4, 's'), step: knob('Step', 'Each tap moves lower or higher', 0, -12, 12, 'keys'), uneven: pct('Unevenness', 'Steady like a machine, or loose like fingers', 0)
    }, 'Finish', { retro: pct('Retro', 'Old game console crunch', 0) }),
    make: function (s, x) {
      var sr = x.sr, b = D.buffer(x.n(Math.min(10, (s.taps - 1) * s.gap * 1.25 + s.length * 1.3 + .04))), i, t = 0, f, d = s.length, v, n = Math.round((d * 1.2 + .01) * sr), a;
      for (i = 0; i < s.taps; i++) {
        f = hz(s.note + s.step * i + (x.rnd() - .5) * 7 * s.uneven); a = 1 - x.rnd() * .55 * s.uneven;
        if (s.feel === 'plastic') { v = D.modes(n, sr, [{ f: f, a: .6, d: d * .5 }, { f: f * 1.83, a: .5, d: d * .35 }, { f: f * 3.1, a: .4, d: d * .2 }, { f: f * 4.7, a: .25, d: d * .12 }]); add(v, D.multiply(D.filter(D.noise(n, x.rnd), sr, 'band', Math.min(9000, f * 2.4), 1.5), D.decay(n, sr, d * .25)), .7); }
        else if (s.feel === 'wood') v = D.modes(n, sr, [{ f: f * .5, a: 1, d: d }, { f: f * 1.37, a: .5, d: d * .4 }, { f: f * 2.71, a: .25, d: d * .15 }]);
        else if (s.feel === 'glass') v = D.modes(n, sr, [{ f: f, a: 1, d: d }, { f: f * 2.32, a: .5, d: d * .6 }, { f: f * 4.25, a: .3, d: d * .3 }]);
        else if (s.feel === 'pop') v = drop(sr, f * .45, f * 1.1, d, 3, .003);
        else if (s.feel === 'beep') v = D.multiply(D.osc(n, sr, 'square', f), D.points(n, sr, [[0, 0], [.002, .5], [d * .75, .4], [d, 0]]));
        else v = D.multiply(D.osc(n, sr, 'sine', f), D.decay(n, sr, d, .005));
        D.mix(b, v, t * sr, a);
        if (s.click > 0) D.mix(b, puff(x, .006 + .006 * x.rnd(), 3800 + x.rnd() * 2500 * s.uneven, .8), t * sr, a * s.click * 4);
        if (s.body > 0) D.mix(b, drop(sr, 260, 120, .05, 3), t * sr, a * s.body);
        t += s.gap * (1 + (x.rnd() * 1.1 - .55) * s.uneven);
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 10);
      return b;
    }
  });

  /* ================= Movement ================= */
  maker({
    id: 'hop', name: 'Jump and dash', group: 'Movement', tip: 'Cartoon jumps, bounces, springs, dashes and landings',
    settings: parts('Movement', {
      note: note(57, 30, 90), height: knob('Height', 'How far the pitch rises or falls', 14, -30, 36, 'keys'), length: knob('Length', 'How long the move takes', .28, .06, 1.5, 's'),
      kicks: knob('Kicks', 'One jump, or more in a row', 1, 1, 5, 'x'), gap: knob('Kick gap', 'Time between kicks', .13, .04, .6, 's')
    }, 'Sound', {
      tone: pct('Tone', 'The sung part of the jump', .8), buzz: pct('Buzz', 'Round and soft, or buzzy like a toy', .15), spring: pct('Spring', 'Boings like a coil', 0),
      air: pct('Air', 'The rush of wind', .3), airTone: pct('Air tone', 'Low and heavy wind, or thin and quick', .5), push: pct('Push', 'A soft thump as the feet leave the ground', .3), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, one = s.length * (1 + s.spring * .8), b = D.buffer(x.n(one + (s.kicks - 1) * s.gap + .06)), n = Math.round(one * sr), k, base = 220 * Math.pow(12, s.airTone);
      function pitch(up) { return function (t) { var u = t / one, w = s.spring * Math.sin(TAU * (9 * t + 26 * t * t / one)) * Math.exp(-u * 2.4) * 5; return clamp(hz(s.note + up + s.height * (1 - Math.pow(1 - Math.min(1, u * (1 + s.spring)), 1.8)) + w), 20, 9000); }; }
      for (k = 0; k < s.kicks; k++) {
        var f = pitch(k * 3), g = Math.pow(.92, k), v = D.osc(n, sr, 'triangle', f), at = k * s.gap * sr, w;
        if (s.buzz > 0) { w = D.osc(n, sr, 'pulse', f, { width: .3 }); D.filter(w, sr, 'low', function (t) { return f(t) * (2 + s.buzz * 9); }, .8); for (var i = 0; i < n; i++) v[i] = v[i] * (1 - s.buzz * .7) + w[i] * s.buzz * .6; }
        D.multiply(v, D.points(n, sr, [[0, 0], [.006, 1], [one * .35, .8], [one, 0]], 1.3)); D.mix(b, v, at, s.tone * g);
        if (s.air > 0) { w = D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { var u = t / one; return base * (.6 + 1.9 * Math.sin(Math.PI * Math.pow(u, .7)) * (s.height < 0 ? .7 : 1)); }, 1.1); D.multiply(w, D.points(n, sr, [[0, 0], [one * .22, 1], [one, 0]], 1.8)); D.mix(b, w, at, s.air * g * 2.2); }
        if (s.push > 0) { D.mix(b, drop(sr, 150, 60, .1, 4), at, s.push * 1.3 * g); D.mix(b, puff(x, .03, 900, .8), at, s.push * .7 * g); }
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 12);
      return b;
    }
  });
  maker({
    id: 'jet', name: 'Air and steam', group: 'Movement', tip: 'Gliding air, steam, gas leaks, thrusters and whispering wind', loop: steady, seamless: true, loud: .8,
    settings: parts('Flow', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it lasts when it plays once', 1.2, .1, 6, 's'), burst: pct('Burst', 'Starts softly, or with a sudden rush', .4),
      gusts: pct('Gusts', 'Swells up and down by itself', .4), gustRate: knob('Gust speed', 'How often it swells', .8, .1, 8, 'per s', .1), puffs: knob('Puffs', 'Chops the air into puffs, 0 for none', 0, 0, 16, 'per s', .5)
    }, 'Tone', {
      tone: pct('Tone', 'Deep and wide, or thin and sharp', .5), focus: pct('Focus', 'Open air, or squeezed through a gap', .25), whistle: pct('Whistle', 'A singing edge in the air', 0),
      rumble: pct('Rumble', 'Low roar under the air', .15), hiss: pct('Hiss', 'Fine high spray on top', .2), flutter: pct('Flutter', 'Flaps like cloth or wings', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), d2 = g.drift(s.gustRate * 2), base = 160 * Math.pow(38, s.tone), i, fl = g.lfo(s.puffs || 1, .75), fw = g.drift(26);
      function cut(k) { return function (t) { i = Math.min(g.N - 1, Math.round(t * sr)); return clamp(base * k * Math.pow(2, (d2[i] - .5) * (.2 + s.gusts * 2.2)), 60, 14000); }; }
      var b = D.filter(g.noise('pink'), sr, 'band', cut(1), .5 + s.focus * s.focus * 9), w;
      D.gain(b, 1.6 + s.focus * 2);
      if (s.whistle > 0) { w = D.filter(g.noise(), sr, 'band', cut(1.5), 34); D.filter(w, sr, 'band', cut(1.5), 14); add(b, w, s.whistle * 5); }
      if (s.rumble > 0) add(b, D.filter(D.filter(g.noise('brown'), sr, 'low', 210, .8), sr, 'high', 55, .7), s.rumble * 1.5);
      if (s.hiss > 0) add(b, D.filter(g.noise(), sr, 'high', 5200, .7), s.hiss * .45);
      for (i = 0; i < g.N; i++) { w = 1 - s.gusts * .9 * (1 - d2[i] * d2[i]); if (s.flutter) w *= 1 - s.flutter * .85 * (1 - fw[i]); if (s.puffs) w *= Math.pow(.5 + .5 * fl(i / sr), 1.5) * .95 + .05; b[i] *= w; }
      b = g.cut(b);
      if (!s.steady) { w = s.length; D.multiply(b, D.points(b.length, sr, [[0, 0], [Math.min(w * .4, .003 + (1 - s.burst) * w * .4), 1], [w, 0]], 1 + s.burst * 2.2)); }
      return b;
    }
  });

  /* ================= Weapons ================= */
  maker({
    id: 'laser', name: 'Laser', group: 'Weapons', tip: 'Zaps, blasters and plasma shots, from a tiny toy to a heavy cannon',
    settings: parts('Shot', {
      note: note(88, 45, 106), drop: knob('Drop', 'How far the pitch falls during the shot', 34, -24, 60, 'keys'), snap: pct('Snap', 'Falls evenly, or all at once', .5), length: knob('Length', 'How long one shot rings', .22, .04, 1.5, 's'),
      shots: knob('Shots', 'How many shots are fired', 1, 1, 12, 'x'), gap: knob('Shot gap', 'Time between shots', .11, .03, .5, 's')
    }, 'Tone', {
      buzz: pct('Buzz', 'Clean whistle, or a harsh electric edge', .4), body: pct('Body', 'A thicker second beam below', .3), fizz: pct('Fizz', 'Hissing plasma around the beam', .15), punch: pct('Punch', 'Kick at the start of each shot', .35),
      echo: pct('Echo', 'Bounces between far walls', 0), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, n = Math.round(s.length * sr), b = D.buffer(x.n((s.shots - 1) * s.gap + s.length + .12)), k, i, t, q = lerp(1.2, 14, s.snap * s.snap), full = 1 - Math.exp(-q);
      for (k = 0; k < s.shots; k++) {
        var p = 0, m = 0, p2 = 0, v = D.buffer(n), off = (x.rnd() - .5) * (s.shots > 1 ? 1.4 : 0), f, w, e, lp = 0, h, hy = 0, idx, fold;
        for (i = 0; i < n; i++) {
          t = i / n; f = Math.min(12000, hz(s.note + off - s.drop * (1 - Math.exp(-q * t)) / full)); e = Math.min(1, i / 40) * Math.pow(1 - t, 1.5);
          p += f / sr; m += f * 1.503 / sr; p2 += f * .4985 / sr; fold = clamp(6000 / f, .15, 1); idx = s.buzz * 5 * (1 - t * .5) * fold;
          w = Math.sin(TAU * p + idx * Math.sin(TAU * m)); if (s.body > 0) w = (w + s.body * Math.sin(TAU * p2 + idx * .6 * Math.sin(TAU * p))) / (1 + s.body * .5);
          h = x.rnd() * 2 - 1; hy = h - lp; lp += (h - lp) * .35;
          v[i] = (w * (1 - s.fizz * .45) + hy * s.fizz * (.5 + .5 * w)) * e;
        }
        D.mix(b, v, k * s.gap * sr, .8); if (s.punch > 0) { D.mix(b, drop(sr, 320, 55, .1, 6), k * s.gap * sr, s.punch * 1.2); D.mix(b, puff(x, .018, 2600, .7), k * s.gap * sr, s.punch); }
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 12);
      return s.echo > 0 ? D.echo(b, sr, .13, s.echo * .65, s.echo * .7, .2 + s.echo * 1.2) : b;
    }
  });
  maker({
    id: 'explosion', name: 'Explosion', group: 'Weapons', tip: 'Blasts from a small pop to a huge bomb, near or far away', loud: function (s) { return 1.05 + s.size * .35; },
    settings: parts('Blast', {
      size: pct('Size', 'A small charge, or a giant bomb', .55), crack: pct('Crack', 'The sharp snap at the very start', .5), body: pct('Boom', 'The deep push you feel in your chest', .6), fire: pct('Fire', 'Roaring flames after the blast', .35),
      blasts: knob('Blasts', 'One bang, or several close together', 1, 1, 8, 'x'), grit: pct('Grit', 'Clean, or torn and overloaded', .35)
    }, 'After', {
      rumble: pct('Rumble', 'How long the ground keeps shaking', .5), debris: pct('Debris', 'Stones and bits that rain down', .3), distance: pct('Distance', 'Right here, or far over the hills', 0), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, big = lerp(.3, 1, s.size), body = .22 + s.size * 1.1, tail = body + s.rumble * (.6 + s.size * 3), len = tail + .15 + (s.blasts > 1 ? .5 : 0), n = x.n(len), L = D.buffer(n), R, k, i, t, near = 1 - s.distance, open = near * near;
      for (k = 0; k < s.blasts; k++) {
        var at = k ? (.06 + x.rnd() * .5) * sr : 0, a = k ? .45 + x.rnd() * .4 : 1, m = Math.min(n, Math.round(body * 1.3 * sr)), hi = lerp(9000, 4200, s.size) * (.12 + .88 * open), lo = lerp(420, 110, s.size), b = D.noise(m, x.rnd);
        D.filter(b, sr, 'low', function (t) { return lo + hi * Math.exp(-t * 9 / body); }, .9); D.multiply(b, D.decay(m, sr, body * 1.25, .001 + s.distance * .05)); D.gain(b, 1.7); D.drive(b, s.grit * .5); D.mix(L, b, at, a);
        if (s.crack > 0) { D.mix(L, puff(x, .02 + s.size * .03, 1500, .5, .0004, 'high'), at, a * s.crack * 1.6 * open); D.mix(L, puff(x, .008, 5000, .6, .0003), at, a * s.crack * 2 * open); }
        if (s.body > 0) { b = drop(sr, lerp(210, 105, s.size), lerp(62, 31, s.size), .25 + s.size * 1.1, 6, .002 + s.distance * .02); D.drive(b, .06 + s.grit * .15); D.mix(L, b, at, a * s.body * 1.25); }
      }
      R = L.slice();
      [L, R].forEach(function (ch) {
        var b, d, i, j, c;
        if (s.rumble > 0) { b = D.filter(D.noise(n, x.rnd, 'brown'), sr, 'low', function (t) { return 90 + 420 * near * Math.exp(-t * 2.2 / tail); }, .8); d = D.drift(n, sr, 7, x.rnd); for (i = 0; i < n; i++) { t = i / sr; b[i] *= (.35 + d[i]) * Math.min(1, t * 25) * Math.exp(-t * 4.2 / tail); } add(ch, b, s.rumble * 1.9); }
        if (s.fire > 0) { b = D.filter(D.noise(n, x.rnd, 'pink'), sr, 'band', function (t) { return (380 + 900 * Math.exp(-t * 3 / tail)) * (.5 + near * .7); }, .6); d = D.drift(n, sr, 15, x.rnd); for (i = 0; i < n; i++) { t = i / sr; b[i] *= (.2 + d[i] * d[i] * 1.3) * Math.min(1, t * 14) * Math.exp(-t * 5 / (body * .6 + tail * .4)); } add(ch, b, s.fire * 1.3 * (.35 + near * .65)); }
        if (s.debris > 0) for (j = 0, c = Math.round(s.debris * (14 + 46 * s.size)); j < c; j++) { t = Math.pow(x.rnd(), 1.4); i = (.1 + t * Math.max(.2, tail * .85)) * sr; d = 500 + x.rnd() * x.rnd() * 5200; b = puff(x, .012 + x.rnd() * .05, d, 2.5); if (x.rnd() < .5) add(b, D.modes(b.length, sr, [{ f: d * .55, a: .6, d: .03 }, { f: d * 1.21, a: .3, d: .02 }]), 1); D.mix(ch, b, i, s.debris * (1 - t * .8) * (.1 + x.rnd() * .5) * (.25 + near * .75)); }
        if (s.distance > 0) D.filter(ch, sr, 'low', 11000 * Math.pow(.045, s.distance), .6);
        if (s.retro > 0) D.crush(ch, 9 - s.retro * 6, 1 + s.retro * 16);
        swell(ch, sr, 0, len * .25, 1.2);
      });
      return [L, R];
    }
  });
  maker({
    id: 'bubble-blaster', name: 'Bubble blaster', group: 'Weapons', tip: 'A toy gun that spits wobbly bubbles which pop',
    settings: parts('Shot', {
      bubbles: knob('Bubbles', 'How many bubbles come out', 6, 1, 24, 'x'), pace: knob('Pace', 'How quickly they follow each other', 18, 3, 40, 'per s'), size: pct('Size', 'Tiny beads, or big wobbly balls', .45), spread: pct('Variety', 'All the same, or every size', .5)
    }, 'Sound', {
      rise: knob('Rise', 'How far each bubble slides up', 12, 0, 30, 'keys'), puff: pct('Puff', 'The push of air that blows them out', .4), pops: pct('Pops', 'Bubbles bursting afterwards', .5), wet: pct('Wetness', 'Dry toy, or dripping soap', .4)
    }),
    make: function (s, x) {
      var sr = x.sr, span = s.bubbles / s.pace, b = D.buffer(x.n(span + .55)), i, f, d, t, base = 1500 * Math.pow(.13, s.size);
      for (i = 0; i < s.bubbles; i++) {
        t = i / s.pace * (1 + (x.rnd() - .5) * .3); f = base * Math.pow(2, (x.rnd() - .4) * 2 * s.spread); d = .05 + 34 / f + s.wet * .03; D.mix(b, drop(sr, f, f * Math.pow(2, s.rise / 12), d, 1.3, .004), t * sr, .6 + x.rnd() * .4);
        if (s.wet > 0) D.mix(b, drop(sr, f * 2.1, f * 3.4, d * .5, 1.2, .002), (t + .012) * sr, s.wet * .4);
        if (x.rnd() < s.pops * 1.2) { t += .12 + x.rnd() * .3; D.mix(b, puff(x, .012, Math.min(8000, f * 4.5), 1.4), t * sr, s.pops * 1.3); D.mix(b, drop(sr, f * 3.2, f * 1.8, .025, 3, .0008), t * sr, s.pops * .5); }
      }
      if (s.puff > 0) { d = D.filter(D.noise(x.n(span * .6 + .16), x.rnd), sr, 'band', function (t) { return 500 + 1100 * Math.exp(-t * 9); }, .9); D.mix(b, D.multiply(d, D.decay(d.length, sr, d.length / sr, .006)), 0, s.puff * 1.1); }
      return b;
    }
  });
  maker({
    id: 'poof', name: 'Poof', group: 'Creatures', tip: 'Soft clouds of smoke, spores or powder, and critters that vanish',
    settings: parts('Cloud', {
      size: pct('Size', 'A pinch of dust, or a big cloud', .45), length: knob('Length', 'How long the cloud hangs in the air', .5, .08, 2.5, 's'), soft: pct('Softness', 'A sudden puff, or a slow breath', .35), powder: pct('Powder', 'Grainy specks inside the cloud', .4)
    }, 'Extras', {
      pop: pct('Pop', 'A round pop at the start', .4), twinkle: pct('Twinkle', 'Little stars left behind', 0), daze: pct('Daze', 'A dizzy wobble that hangs in the cloud', 0), puffs: knob('Puffs', 'How many clouds follow each other', 1, 1, 6, 'x')
    }),
    make: function (s, x) {
      var sr = x.sr, gap = Math.min(.16, s.length * .4), n = x.n(s.length + (s.puffs - 1) * gap + (s.twinkle > 0 ? .35 : 0) + .03), b = D.buffer(n), m = Math.round(s.length * sr), k, i, v, g, w, top = 5200 * Math.pow(.2, s.size);
      for (k = 0; k < s.puffs; k++) {
        v = D.noise(m, x.rnd, 'pink'); D.filter(v, sr, 'low', function (t) { return top * (.18 + Math.exp(-t * 5 / s.length)); }, .7); D.filter(v, sr, 'high', 90 + 250 * (1 - s.size), .7);
        D.multiply(v, D.points(m, sr, [[0, 0], [.004 + s.soft * s.length * .3, 1], [s.length, 0]], 2.6)); D.mix(b, v, k * gap * sr, 1.6 * Math.pow(.8, k));
        if (s.pop > 0) D.mix(b, drop(sr, lerp(700, 260, s.size), lerp(260, 80, s.size), .09 + s.size * .07, 3, .002), k * gap * sr, s.pop * .9 * Math.pow(.8, k));
      }
      for (i = 0, g = Math.round(s.powder * s.length * 260); i < g; i++) { w = Math.pow(x.rnd(), 1.5); D.mix(b, puff(x, .003 + x.rnd() * .006, 2500 + x.rnd() * 5500, 1.5), w * s.length * sr, s.powder * .4 * (1 - w)); }
      for (i = 0, g = Math.round(s.twinkle * 9); i < g; i++) D.mix(b, strike('glass', hz(88 + key('bright', Math.floor(x.rnd() * 9))), .25, sr), (.05 + i / g * s.length * .8) * sr, s.twinkle * .22);
      if (s.daze > 0) { v = D.osc(m, sr, 'sine', function (t) { return 520 * (1 - .35 * t / s.length) * (1 + .09 * Math.sin(TAU * 6.5 * t)); }); add(v, D.osc(m, sr, 'sine', function (t) { return 737 * (1 - .35 * t / s.length) * (1 + .09 * Math.sin(TAU * 5.1 * t)); }), .7); swell(v, sr, s.length * .2, s.length * .7); D.mix(b, v, 0, s.daze * .4); }
      return b;
    }
  });
  /* Electric arcs written into b between two times. rate is the hum of the current. */
  function arcs(b, x, from, to, count, rate, wrap, level, thin) {
    var sr = x.sr, k, t, d, p, v, m, i;
    for (k = 0; k < count; k++) {
      t = from + (to - from) * (thin ? Math.pow(x.rnd(), 1 + thin) : x.rnd()); d = .012 + x.rnd() * x.rnd() * .16; v = (.25 + x.rnd() * .75) * level * (thin ? 1 - .7 * (t - from) / (to - from) : 1);
      for (p = 0; p < d; p += (1 / rate) * (.7 + x.rnd() * .6)) { m = Math.round((.0012 + x.rnd() * .003) * sr); var a = (x.rnd() < .5 ? -1 : 1) * v * (.4 + .6 * x.rnd()), g = D.buffer(m); for (i = 0; i < m; i++) g[i] = (x.rnd() * 1.4 - .7 + (i < 6 ? 1 : 0)) * Math.exp(-5 * i / m); D.mix(b, g, (t + p) * sr, a, wrap); }
    }
  }
  maker({
    id: 'zap', name: 'Electricity', group: 'Magic', tip: 'Crackling arcs, shocks and buzzing wires', loop: steady, seamless: true,
    settings: parts('Spark', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long it lasts when it plays once', .7, .08, 4, 's'), arcs: knob('Arcs', 'How many crackles each second', 26, 1, 80, 'per s'), buzz: pct('Buzz', 'The hum of the current between crackles', .35), rate: knob('Buzz speed', 'Slow rough current, or a fast whine', 110, 40, 400, 'Hz')
    }, 'Tone', { bright: pct('Brightness', 'Dull sparks, or razor sharp', .6), snap: pct('Snap', 'One loud crack at the start', .7), boom: pct('Boom', 'Thunder under the crack', .3) }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 7 : s.length + .1), b = D.buffer(g.n), T = s.steady ? g.T : s.length, w, i, d, c = 700 * Math.pow(7, s.bright);
      arcs(b, x, 0, T, Math.max(1, Math.round(s.arcs * T)), s.rate, s.steady, 1, s.steady ? 0 : .8);
      if (!s.steady && s.snap > 0) { D.mix(b, puff(x, .05, 1200, .5, .0003, 'high'), 0, s.snap * 2.4); arcs(b, x, 0, .06, 8, s.rate * 2, false, s.snap * 1.6); }
      b = g.tile(b); w = b.slice(); D.filter(b, sr, 'band', c, .6); D.filter(w, sr, 'high', 2500 + 3500 * s.bright, .7); for (i = 0; i < g.N; i++) b[i] = b[i] * 1.8 + w[i] * (.25 + s.bright * .6);
      if (s.buzz > 0) { d = g.drift(18); w = g.tone('saw', s.rate); add(w, g.tone('saw', s.rate * 2.01), .6); D.filter(w, sr, 'band', c * .55, .8); for (i = 0; i < g.N; i++) b[i] += w[i] * s.buzz * (.15 + d[i] * d[i]) * 1.3; }
      b = g.cut(b); if (!s.steady) { for (i = 0; i < b.length; i++) b[i] *= Math.pow(Math.max(0, 1 - i / b.length), 1.1); D.mix(b, drop(sr, 160, 42, Math.min(.5, s.length + .05), 5), 0, s.boom * 1.6 * s.snap + s.boom * .3); }
      return b;
    }
  });

  /* ================= Magic ================= */
  maker({
    id: 'spell', name: 'Spell', group: 'Magic', tip: 'Magic that gathers, strikes and fades: light, fire, ice, storm, shadow or wind',
    settings: parts('Magic', {
      kind: pick('Element', 'What the magic is made of', 'light', [['light', 'Light'], ['fire', 'Fire'], ['ice', 'Ice'], ['storm', 'Storm'], ['shadow', 'Shadow'], ['wind', 'Wind']]),
      note: note(64, 36, 88), charge: knob('Charge', 'How long the magic gathers before it strikes', .35, 0, 2.5, 's'), tail: knob('Tail', 'How long it glows afterwards', 1, .1, 4, 's')
    }, 'Feel', {
      power: pct('Power', 'How hard it strikes', .5), weight: pct('Weight', 'Adds low, heavy force', .3), glow: pct('Glow', 'A soft singing chord inside', .5), dust: pct('Details', 'Sparks, crackles or splinters around it', .5), swirl: pct('Swirl', 'Turns and flutters in the air', .35)
    }),
    make: function (s, x) {
      var sr = x.sr, c = s.charge, len = c + s.tail + .12, n = x.n(len), b = D.buffer(n), at = c * sr, m = x.n(s.tail + .1), T = m / sr, k = s.kind, f = hz(s.note), i, t, v, w, d, q, rate = 3 + s.swirl * 9;
      var scale = { light: 'major', fire: 'minor', ice: 'dreamy', storm: 'mystery', shadow: 'clash', wind: 'bright' }[k];
      if (c > .02) {                                             // gathering
        q = Math.round(at); w = D.filter(D.noise(q, x.rnd), sr, 'band', function (t) { return clamp(f * (1 + 7 * Math.pow(t / c, 2)), 100, 11000); }, k === 'fire' || k === 'shadow' ? 1 : 2.5);
        v = D.osc(q, sr, k === 'shadow' ? 'saw' : 'sine', function (t) { return f * Math.pow(2, (k === 'shadow' ? 1 - t / c : t / c) - 1); }); add(v, D.osc(q, sr, 'sine', function (t) { return f * 1.503 * Math.pow(2, t / c - 1); }), .7);
        if (k === 'shadow') D.filter(v, sr, 'low', f * 2.5, 1);
        for (i = 0; i < q; i++) { t = i / q; b[i] = (w[i] * .9 + v[i] * s.glow * .5) * Math.pow(t, 1.7) * (1 - s.swirl * .6 * (.5 + .5 * Math.sin(TAU * rate * t * c * (1 + t * 1.5)))) * Math.min(1, (q - i) / 200) * .8; }
      }
      if (s.power > 0) { D.mix(b, puff(x, .1 + s.power * .15, k === 'fire' || k === 'shadow' ? 650 : 1900, .6, .002), at, s.power * 1.5); D.mix(b, drop(sr, 260, 60, .16 + s.weight * .3, 5), at, s.power * (.4 + s.weight)); }
      if (s.weight > 0) { v = D.osc(m, sr, 'sine', function (t) { return hz(s.note - 24) * (1 - .15 * t / T); }); D.multiply(v, D.decay(m, sr, T * 1.1, .015)); D.mix(b, v, at, s.weight * .8); }
      if (s.glow > 0) {                                          // chord
        w = D.buffer(m); SCALES[scale].slice(0, 4).concat(12).forEach(function (st, j) { var sh = k === 'shadow' ? 'saw' : k === 'fire' ? 'triangle' : 'sine', r = Math.pow(2, st / 12), bend = k === 'shadow' ? -.12 : k === 'light' ? .012 : 0; add(w, D.osc(m, sr, sh, function (t) { return f * r * (1 + bend * t / T + .004 * Math.sin(TAU * (4.5 + j * .4) * t)); }, { phase: j * .23 }), .3); });
        if (k === 'shadow') D.filter(w, sr, 'low', function (t) { return f * (1.2 + 5 * Math.exp(-t * 3 / T)); }, 2); D.multiply(w, D.decay(m, sr, T * 1.15, k === 'light' || k === 'wind' ? .05 + T * .08 : .012)); D.mix(b, w, at, s.glow * (k === 'fire' ? .5 : .9));
      }
      if (k === 'fire') { w = D.noise(m, x.rnd, 'pink'); d = D.drift(m, sr, 14, x.rnd); D.filter(w, sr, 'low', function (t) { return 350 + 4200 * Math.exp(-t * 3.5 / T); }, 1); for (i = 0; i < m; i++) { t = i / m; w[i] *= (.35 + d[i] * d[i]) * Math.min(1, i / 300) * Math.pow(1 - t, 1.6); } D.mix(b, w, at, 2.4); }
      if (k === 'wind' || k === 'shadow' || k === 'light') { w = D.noise(m, x.rnd); q = k === 'wind' ? 3 : 1.4; D.filter(w, sr, 'band', function (t) { return clamp(f * (k === 'wind' ? 2.6 : k === 'light' ? 9 : 1.6) * (1 + .55 * Math.sin(TAU * rate * .35 * t)), 80, 12000); }, q); D.multiply(w, D.points(m, sr, [[0, 0], [T * .12, 1], [T, 0]], 1.8)); D.mix(b, w, at, k === 'wind' ? 2.4 : k === 'light' ? .16 : .8); }
      if (s.dust > 0) {
        if (k === 'storm') { v = D.buffer(m); arcs(v, x, 0, T * .85, Math.round(8 + s.dust * 40 * Math.min(2, T)), 130, false, 1, .9); D.filter(v, sr, 'high', 900, .7); D.mix(b, v, at, .5 + s.dust); D.mix(b, puff(x, .04, 1500, .5, .0004, 'high'), at, s.dust * 1.6); }
        else for (i = 0, q = Math.round(s.dust * ({ light: 16, ice: 40, fire: 50, shadow: 12, wind: 8 }[k]) * Math.min(3, .5 + T)); i < q; i++) {
          t = Math.pow(x.rnd(), k === 'ice' ? 2 : 1.3); d = at + t * T * .85 * sr; v = (1 - t * .75) * s.dust;
          if (k === 'fire') D.mix(b, puff(x, .003 + x.rnd() * .01, 900 + x.rnd() * 4500, 1.2), d, v * (.3 + x.rnd()) * .9);
          else if (k === 'shadow') D.mix(b, puff(x, .08 + x.rnd() * .15, 900 + x.rnd() * 1600, 5, .03), d, v * 1.1);
          else if (k === 'ice') { w = 1900 * Math.pow(4.5, x.rnd()); D.mix(b, D.modes(Math.round(.22 * sr), sr, [{ f: w, a: .5, d: .05 + x.rnd() * .15 }, { f: w * 1.73, a: .35, d: .06 }]), d, v * .5); if (i & 1) D.mix(b, puff(x, .004, 6000, 1), d, v * .9); }
          else D.mix(b, strike(k === 'wind' ? 'soft' : 'glass', f * Math.pow(2, 2 + key(scale, Math.floor(i / q * 7 + x.rnd() * 3)) / 12) % 12000, .3 + x.rnd() * .3, sr), at + (i + x.rnd()) / q * T * .75 * sr, v * .28);
        }
      }
      if (s.swirl > 0) for (i = Math.round(at); i < n; i++) b[i] *= 1 - s.swirl * .5 * (.5 + .5 * Math.sin(TAU * rate * (i - at) / sr));
      return swell(b, sr, .001, Math.min(.2, s.tail * .5));
    }
  });
  maker({
    id: 'portal', name: 'Portal', group: 'Magic', tip: 'A swirling gateway that hums and turns without end', loop: true, seamless: true,
    settings: parts('Gate', {
      note: note(40, 26, 64), swirl: knob('Swirl speed', 'How fast the magic turns', .5, .1, 6, 'per s', .1), depth: pct('Swirl depth', 'A gentle sway, or a strong whirl', .6), pull: pct('Pull', 'A slow breath that draws you in', .3)
    }, 'Tone', { hum: pct('Hum', 'The deep singing core', .7), glow: pct('Glow', 'High shimmering notes', .4), air: pct('Air', 'Wind rushing round the edge', .45), unease: pct('Unease', 'Pure and safe, or sour and wrong', .1), edge: pct('Edge', 'Smooth, or sharp and whistling', .35) }),
    make: function (s, x) {
      var g = ring(x, 9), sr = x.sr, f = hz(s.note), sp = s.swirl, pull = g.lfo(.22), core = D.buffer(g.N), i;
      [[1, .8], [1.0045, .7], [2.003, .45], [lerp(1.5, 1.42, s.unease), .5], [3 * lerp(1, 1.06, s.unease), .25]].forEach(function (p, j) { add(core, g.tone(j < 2 ? 'saw' : 'triangle', f * p[0], { phase: j * .31 }), p[1] * .5); });
      var glow = [4, 6, 8, 9, 12].map(function (r, j) { return { b: g.tone('sine', Math.min(6000, f * r * (1 + (j - 2) * .004 * (1 + s.unease * 9)))), l: g.lfo(.15 + j * .11 + sp * .3, j * .2) }; }), sub = g.tone('sine', f * .5);
      return [0, .27].map(function (ph) {
        var turn = g.lfo(sp, ph), o = D.filter(core.slice(), sr, 'low', function (t) { return f * (2.6 + 6 * s.edge) * Math.pow(2, turn(t) * s.depth * 1.5); }, .8 + s.edge * 7), w = D.filter(g.noise('pink'), sr, 'band', function (t) { return 700 * Math.pow(2, turn(t + .1) * s.depth * 1.7 + s.edge); }, 1 + s.edge * 3), t, v, l = 1;
        for (i = 0; i < g.N; i++) {
          t = i / sr; if ((i & 31) === 0) { l = 1 - s.pull * .75 * (.5 + .5 * pull(t)); }
          v = (o[i] + sub[i] * .4) * s.hum + w[i] * s.air * 1.9 * (1 - s.depth * .4 + s.depth * .4 * turn(t)); o[i] = v * l;
        }
        if (s.glow > 0) glow.forEach(function (q, j) { for (i = 0; i < g.N; i++) { v = .5 + .5 * q.l(i / sr + ph); o[i] += q.b[i] * v * v * s.glow * .13; } });
        return g.cut(o);
      });
    }
  });
  maker({
    id: 'warp', name: 'Teleport', group: 'Magic', tip: 'A swarm of tones that rushes up or down, for teleports, power ups and slow motion',
    settings: parts('Journey', {
      note: note(50, 30, 90), travel: knob('Travel', 'How far the tones rush down or up', 36, -60, 60, 'keys'), length: knob('Length', 'How long the journey takes', .9, .1, 5, 's'), curve: pct('Speeding up', 'Steady, or faster and faster', .5), arrive: pct('Arrival', 'A thump and flash at the end', .5)
    }, 'Tone', {
      swarm: knob('Swarm', 'How many tones travel together', 7, 1, 14, 'x'), spread: pct('Spread', 'Tones close together, or far apart', .5), flutter: pct('Flutter', 'Chops the tones into quick bits', .5), rate: knob('Flutter speed', 'How quick the chopping is', 22, 3, 60, 'per s'), air: pct('Air', 'Rushing wind around you', .35), buzz: pct('Buzz', 'Pure tones, or bright and electric', .2)
    }),
    make: function (s, x) {
      var sr = x.sr, n = x.n(s.length), b = D.buffer(x.n(s.length + .1 + s.arrive * .55)), body = D.buffer(n), j, i, u, c = 1 + s.curve * 2.2, w, p = 0;
      function go(t) { return s.travel * Math.pow(Math.min(1, t / s.length), c); }
      for (j = 0; j < s.swarm; j++) { var off = j * (.15 + s.spread * 6.85) + x.rnd() * .2, late = x.rnd() * .12 * s.length; add(body, D.osc(n, sr, s.buzz > .5 ? 'saw' : 'sine', (function (off, late) { return function (t) { return clamp(hz(s.note + off + go(Math.max(0, t - late))), 40, 13000); }; })(off, late), { phase: x.rnd() }), 1 / (1 + j * .25)); if (s.buzz > 0 && s.buzz <= .5) add(body, D.osc(n, sr, 'saw', (function (off) { return function (t) { return clamp(hz(s.note + off + go(t)), 40, 13000); }; })(off)), s.buzz * .6 / (1 + j * .3)); }
      D.gain(body, 1.2 / Math.sqrt(s.swarm));
      for (i = 0; i < n; i++) { u = i / n; p += s.rate * (1 + u * s.curve) / sr; w = .5 + .5 * Math.sin(TAU * p); body[i] *= 1 - s.flutter * (1 - w * w); }
      if (s.air > 0) add(body, D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { return clamp(hz(s.note + 28 + go(t) * .8), 100, 12000); }, 1.6), s.air * 1.3);
      for (i = 0; i < n; i++) { u = i / n; body[i] *= Math.min(1, u * 8) * (s.travel >= 0 ? .35 + .65 * u : 1 - .6 * u) * Math.min(1, (1 - u) * 12); }
      D.mix(b, body, 0, 1);
      if (s.arrive > 0) { D.mix(b, drop(sr, 240, 55, .3, 5), n * .985, s.arrive * 1.1); D.mix(b, puff(x, .3, 2600, .6, .002), n * .985, s.arrive * .9); D.mix(b, strike('glass', clamp(hz(s.note + s.travel), 300, 3000), .5, sr), n * .985, s.arrive * .4); }
      return b;
    }
  });

  /* ================= Machines ================= */
  maker({
    id: 'hum', name: 'Hum', group: 'Machines', tip: 'Steady electric hums: fridges, lamps, power boxes, ships and force fields', loop: true, seamless: true, loud: .7,
    settings: parts('Hum', {
      note: note(35, 24, 72), buzz: pct('Buzz', 'A round hum, or a harsh electric buzz', .3), thick: pct('Thickness', 'One voice, or several that slowly beat', .4), whine: pct('Whine', 'A thin high tone from old electronics', .05), air: pct('Air', 'Soft fan noise around it', .2)
    }, 'Movement', {
      throb: pct('Throb', 'Swells in and out', .1), rate: knob('Throb speed', 'How often it swells', 1, .1, 16, 'per s', .1), sweep: pct('Sweep', 'A moving shine that passes through the hum', 0), rattle: pct('Rattle', 'Loose parts that shiver', 0)
    }),
    make: function (s, x) {
      var g = ring(x, 8), sr = x.sr, f = hz(s.note), b = g.tone('sine', f), i, w, th = g.lfo(s.rate), sw = g.lfo(.25), sw2 = g.lfo(.375, .3), v, t, l = 1, d;
      add(b, g.tone('sine', f * 2), .55); add(b, g.tone('triangle', f * 3), .3); add(b, g.tone('sine', f * 4), .2); add(b, g.tone('sine', f * 6), .1); if (s.thick > 0) { add(b, g.tone('sine', f * 2 + .5), s.thick * .5); add(b, g.tone('sine', f * 1.0 + .25), s.thick * .5); }
      w = g.tone('saw', f * 2); if (s.thick > 0) add(w, g.tone('saw', f * 2 + .375), s.thick * .8); D.filter(w, sr, 'low', 250 + 5200 * s.buzz * s.buzz, .7); add(b, w, .1 + s.buzz * .75);
      if (s.sweep > 0) { v = g.tone('saw', f * 2 + .25); add(v, g.tone('pulse', f * 4, { width: .2 }), .5); D.filter(v, sr, 'band', function (t) { return clamp(f * 9 * Math.pow(2, sw(t) * 1.1 + sw2(t) * .7), 200, 9000); }, 4); add(b, v, s.sweep * 1.6); }
      if (s.rattle > 0) { d = g.drift(9); w = g.noise(); v = g.tone('saw', f); for (i = 0; i < g.N; i++) w[i] *= Math.pow(Math.max(0, v[i]), 6) * d[i] * d[i]; add(b, bands(w, sr, 3, function (i, F) { F[0] = 900; F[1] = 90; F[2] = 1; F[3] = 2300; F[4] = 160; F[5] = .8; F[6] = 4100; F[7] = 300; F[8] = .5; }), s.rattle * 6); }
      if (s.air > 0) add(b, D.filter(g.noise('pink'), sr, 'band', 520 + f * 4, .5), s.air * .8);
      if (s.whine > 0) { add(b, g.tone('sine', clamp(f * 58, 2200, 7800)), s.whine * .12); add(b, g.tone('sine', clamp(f * 37, 1500, 5200)), s.whine * .08); }
      for (i = 0; i < g.N; i++) { if ((i & 15) === 0) l = 1 - s.throb * .85 * (.5 - .5 * th(i / sr)); b[i] *= l; }
      return g.cut(b);
    }
  });
  maker({
    id: 'engine', name: 'Engine', group: 'Machines', tip: 'Motors with cylinders: cars, tractors, bikes and boats, from idle to full speed', loop: true, seamless: true,
    settings: parts('Engine', {
      speed: pct('Engine speed', 'Ticking over, or racing', .12), cylinders: knob('Cylinders', 'A single thumping piston, or a smooth big engine', 4, 1, 12, 'x'), size: pct('Size', 'A small buzzing motor, or a heavy truck', .5), rev: pct('Revving', 'The driver keeps pressing and letting go', 0)
    }, 'Sound', {
      rough: pct('Roughness', 'Runs evenly, or coughs and stumbles', .3), open: pct('Loud exhaust', 'Quiet pipe, or wide open and barking', .4), metal: pct('Clatter', 'Ticking metal parts', .3), air: pct('Breath', 'Air sucked into the engine', .25), whine: pct('Whine', 'Spinning gears that sing', .1), grit: pct('Strain', 'Pulls a heavy load', .2)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, 8, .4), rpm = lerp(900, 620, s.size) * Math.pow(lerp(9.5, 5, s.size), s.speed), n = g.n, sp = D.buffer(n), cyc = 0, i, wob = g.drift(3), P = g.P, k, total = 0, cy = s.cylinders;
      for (i = 0; i < n; i++) { var u = i / n * 3; u -= Math.floor(u); k = u < .3 ? Math.pow(u / .3, 1.5) : u < .42 ? 1 : Math.pow(1 - (u - .42) / .58, 2.2); sp[i] = rpm / 120 / sr * (1 + s.rev * 2.2 * k) * (1 + (wob[(i + P)] - .5) * (.02 + s.rough * .16) * (1 - s.speed * .7)); total += sp[i]; }
      cyc = Math.max(1, Math.round(total)) / total; for (i = 0; i < n; i++) sp[i] *= cyc; total = Math.round(total * cyc);
      var fires = total * cy, amp = [], late = [], j, b = D.buffer(n), tick = D.buffer(n), cylA = [], cylT = []; for (j = 0; j < cy; j++) { cylA.push(1 - x.rnd() * (.15 + s.rough * .45)); cylT.push((x.rnd() - .5) * (.05 + s.rough * .3)); }
      for (j = 0; j < fires; j++) { amp.push(cylA[j % cy] * (1 - x.rnd() * s.rough * .5) * (x.rnd() < s.rough * s.rough * .12 ? .15 : 1)); late.push(cylT[j % cy]); }
      var ph = 0, a, p, e, nz, lp = 0, soft = lerp(5, 11, s.open), load = 1;
      for (i = 0; i < n; i++) {
        p = ph * cy; j = Math.floor(p); p -= j; j %= fires; p -= .15 + late[j]; k = amp[j]; if (p < 0) { p += 1; k = amp[(j + fires - 1) % fires]; }
        a = Math.exp(-soft * p) * Math.sin(Math.PI * Math.min(1, p * 9)) - .35 * Math.exp(-soft * .5 * p) * Math.sin(TAU * Math.min(1, p * 1.6)); nz = x.rnd() * 2 - 1; lp += (nz - lp) * .3;
        b[i] = k * (a + lp * Math.exp(-soft * 1.3 * p) * (.35 + s.open * .5)); tick[i] = nz * (Math.exp(-60 * p) * .9 + Math.exp(-70 * ((p + .43) % 1)) * .5) * (.5 + .5 * k); ph += sp[i];
      }
      b = g.tile(b); var r = lerp(1.7, .72, s.size), fire = rpm / 120 * cy, dry = b.slice();
      b = bands(b, sr, 4, function (i, F) { F[0] = 74 * r; F[1] = 60; F[2] = 1; F[3] = 165 * r; F[4] = 90; F[5] = .95; F[6] = 390 * r; F[7] = 220; F[8] = .85 + s.open * .6; F[9] = 1150 * r; F[10] = 700; F[11] = .25 + s.open * .8 + s.speed * .3; });
      add(b, D.filter(dry, sr, 'low', 500 + 5200 * s.open * (.5 + s.speed), .7), .22 + s.open * .4); D.gain(b, 1.2); D.drive(b, .03 + s.grit * .7);
      D.filter(b, sr, 'low', 900 + 9000 * s.open * (.4 + s.grit * .6) + 2200 * s.speed, .7);
      if (s.metal > 0) add(b, bands(g.tile(tick), sr, 3, function (i, F) { F[0] = 2100 * r; F[1] = 260; F[2] = 1; F[3] = 3700 * r; F[4] = 400; F[5] = .8; F[6] = 6100; F[7] = 900; F[8] = .6; }), s.metal * 3);
      if (s.air > 0) { a = D.filter(g.noise('pink'), sr, 'band', 420 + 1500 * s.speed, .8); for (i = 0; i < g.N; i++) a[i] *= .5 + Math.abs(dry[i]); add(b, a, s.air * (.7 + s.speed)); }
      if (s.whine > 0) { a = D.buffer(n); for (i = 0; i < n; i++) a[i] = Math.min(9000, sp[i] * sr * 2 * lerp(23, 11, s.size)); a = g.tile(a); e = g.tone('sine', a); for (i = 0; i < g.N; i++) a[i] *= 1.52; add(e, g.tone('triangle', a), .35); add(b, e, s.whine * .5 * (.4 + s.speed)); }
      return g.cut(b);
    }
  });
  maker({
    id: 'rotor', name: 'Rotor', group: 'Machines', tip: 'Spinning blades: ceiling fans, propellers, drones and helicopters', loop: true, seamless: true,
    settings: parts('Blades', {
      rate: knob('Blade speed', 'How many blades pass each second', 11, 2, 120, 'per s', .5), chop: pct('Chop', 'A soft wash, or hard slaps', .6), thump: pct('Thump', 'Low push of every blade', .5), air: pct('Air', 'The wind that is moved', .5), uneven: pct('Unevenness', 'One blade sounds different from the rest', .15)
    }, 'Motor', { motor: pct('Motor', 'The engine that turns the blades', .3), note: note(62, 36, 96), turbine: pct('Turbine', 'A rushing jet whine', .2), distance: pct('Distance', 'Close by, or up in the sky', .1) }),
    make: function (s, x) {
      var g = ring(x, 8), sr = x.sr, f = g.whole(s.rate), n = g.n, i, p, k, a, b = g.noise('pink'), w = D.buffer(g.N), sharp = 1.2 + s.chop * s.chop * 14, d = g.drift(.6), sway = [], blades = Math.min(4, Math.max(2, Math.round(s.rate / 5))), total = Math.round(f * g.T), v, thud = D.buffer(g.N), h = g.noise(), lp = 0;
      while (total % blades) blades--; for (i = 0; i < blades; i++) sway.push(i ? 1 - x.rnd() * .3 * s.uneven : 1 - s.uneven * .7);
      D.filter(b, sr, 'low', 900 + 2600 * s.chop + 10 * s.rate, .6);
      for (i = 0; i < g.N; i++) { p = (i - g.P) / sr * f; k = Math.floor(p); p -= k; a = sway[((k % blades) + blades) % blades]; v = Math.pow(.5 + .5 * Math.cos(TAU * (p - .3 + .06 * Math.sin(TAU * p))), sharp); lp += (h[i] - lp) * .5; w[i] = b[i] * ((1 - s.chop * .85) + v * (.4 + s.chop * 1.9)) * a * (.8 + d[i] * .4); thud[i] = a * (Math.exp(-Math.pow((p - .3) * 11, 2)) - .8 * Math.exp(-Math.pow((p - .42) * 9, 2))) + lp * v * .25 * s.chop; }
      D.gain(w, s.air * 1.8); D.filter(thud, sr, 'low', 130 + 700 * s.chop, 1); add(w, thud, s.thump * 1.6);
      if (s.motor > 0) { a = hz(s.note); v = g.tone('saw', a); add(v, g.tone('saw', a * 1.498), .5); add(v, g.tone('triangle', a * 3.02), .4); D.filter(v, sr, 'low', Math.min(9000, a * 6), .8); D.filter(v, sr, 'high', a * .7, .7); add(w, v, s.motor * .28); }
      if (s.turbine > 0) { v = D.filter(g.noise(), sr, 'band', 2600, 1.6); add(v, g.tone('sine', 3150), .1); add(v, g.tone('sine', 4730), .06); add(w, v, s.turbine * .6); }
      if (s.distance > 0) D.filter(w, sr, 'low', 13000 * Math.pow(.04, s.distance), .6);
      return g.cut(w);
    }
  });
  maker({
    id: 'motor', name: 'Electric motor', group: 'Machines', tip: 'Drills, lifts, pumps, robot arms and anything with a plug', loop: steady, seamless: true, loud: .85,
    settings: parts('Motor', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it runs when it plays once', 1.2, .15, 6, 's'), spin: pct('Spin up', 'Starts at once, or winds up slowly', .3), note: note(52, 28, 88), load: pct('Load', 'Runs free, or struggles and sags', .2)
    }, 'Sound', {
      buzz: pct('Buzz', 'The electric edge of the motor', .5), gears: pct('Gears', 'High singing cogs', .4), grind: pct('Grind', 'Bites into something hard', 0), rush: pct('Rush', 'Air blown by the motor', .25), muffle: pct('Muffled', 'Out in the open, or behind a wall', .2), stop: pct('Clunk', 'A knock when it stops', .3)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), f = hz(s.note), d = g.drift(2.2), d2 = g.drift(11), q = D.buffer(g.N), env = D.buffer(g.N), i, u, b, w, up = .02 + s.spin * .45, v, k, bite;
      for (i = 0; i < g.N; i++) { u = (i - g.P) / g.n; k = s.steady ? 1 : u < 0 ? 0 : clamp(Math.min(1, Math.pow(u / up, .6)) * Math.min(1, Math.pow((1 - u) / (.03 + s.spin * .3), .7)), 0, 1); env[i] = Math.min(1, k * 1.4); q[i] = f * (.25 + .75 * k) * (1 - s.load * (.05 + .14 * d[i]) - s.grind * .05 * d2[i]); }
      function wave(shape, r, o) { if (s.steady) { var a = D.buffer(g.N); for (var i = 0; i < g.N; i++) a[i] = Math.min(12000, q[i] * r); return g.tone(shape, a, o); } return D.osc(g.N, sr, shape, function (t) { return Math.min(12000, q[Math.min(g.N - 1, Math.round(t * sr))] * r); }, o); }
      b = wave('saw', 1); add(b, wave('pulse', 2, { width: .3 }), .5); D.filter(b, sr, 'low', clamp(f * (2 + s.buzz * 16), 200, 9000), .8); D.gain(b, .35 + s.buzz * .5);
      if (s.gears > 0) { w = wave('triangle', 6.93); add(w, wave('sine', 11.1), .6); add(w, wave('sine', 14.02), .3); add(b, w, s.gears * .22); }
      if (s.grind > 0) { w = g.noise(); v = wave('saw', 1); bite = g.drift(24); for (i = 0; i < g.N; i++) w[i] *= (.25 + .75 * Math.max(0, v[i])) * (.3 + bite[i] * 1.2); w = bands(w, sr, 4, function (i, F) { F[0] = 780; F[1] = 260; F[2] = 1; F[3] = 1900; F[4] = 420; F[5] = 1; F[6] = 3400; F[7] = 700; F[8] = .8; F[9] = 6200; F[10] = 1500; F[11] = .5; }); D.drive(w, .15); add(b, w, s.grind * 1.8); }
      if (s.rush > 0) add(b, D.filter(g.noise('pink'), sr, 'band', clamp(f * 7, 400, 3000), .5), s.rush);
      if (s.muffle > 0) D.filter(b, sr, 'low', 14000 * Math.pow(.035, s.muffle), .7);
      if (!s.steady) D.multiply(b, env); b = g.cut(b);
      if (!s.steady && s.stop > 0) { D.mix(b, D.modes(x.n(.12), sr, [{ f: 210, a: 1, d: .07 }, { f: 570, a: .6, d: .05 }, { f: 1330, a: .4, d: .03 }]), b.length - x.n(.13), s.stop); }
      return b;
    }
  });
  maker({
    id: 'machine', name: 'Working machine', group: 'Machines', tip: 'Machines that repeat a job: printers, conveyor belts, presses and clockwork', loop: true, seamless: true, loud: .9,
    settings: parts('Rhythm', {
      pace: knob('Pace', 'How many times it repeats its job each second', 1, .2, 6, 'per s', .1), strokes: knob('Strokes', 'How many knocks belong to one round', 4, 1, 12, 'x'), loose: pct('Looseness', 'Exact, or worn out and shaky', .15)
    }, 'Parts', {
      knock: pct('Knocks', 'Metal parts that hit each other', .6), note: note(64, 36, 96), ringy: pct('Ringing', 'Dull parts, or ringing metal', .35), whir: pct('Whir', 'Little motors that slide back and forth', .4), whirNote: knob('Whir pitch', 'How high the little motors sing', 72, 48, 100, 'note'), hiss: pct('Steam', 'A puff at the end of every round', .15), belt: pct('Rolling', 'A belt or wheels that keep moving', .3)
    }),
    make: function (s, x) {
      var g = ring(x, Math.max(6, Math.min(10, Math.ceil(7 * s.pace) / s.pace))), sr = x.sr, rounds = Math.max(1, Math.round(g.T * s.pace)), R = g.T / rounds, b = D.buffer(g.n), k, j, plan = [], t, w, v, i, f = hz(s.note);
      for (j = 0; j < s.strokes; j++) plan.push([(j + (j ? (x.rnd() - .5) * .5 : 0)) / s.strokes, .35 + x.rnd() * .65, [1, 1.33, .75, 1.12][Math.floor(x.rnd() * 4)]]);
      for (k = 0; k < rounds; k++) {
        if (s.knock > 0) plan.forEach(function (p, j) { t = (k + p[0]) * R + (x.rnd() - .5) * .16 * R / s.strokes * 2 * s.loose; v = f * p[2] * (1 + (x.rnd() - .5) * .06 * s.loose); w = D.modes(x.n(.06 + s.ringy * .4), sr, [{ f: v, a: .8, d: .03 + s.ringy * .22 }, { f: v * 2.41, a: .55, d: .02 + s.ringy * .3 }, { f: v * 3.93, a: .4, d: .015 + s.ringy * .2 }, { f: v * 6.2, a: .25, d: .01 + s.ringy * .1 }]); D.mix(b, w, t * sr, p[1] * s.knock * (1 - x.rnd() * .7 * s.loose), true); D.mix(b, puff(x, .012, 2300, .7), t * sr, p[1] * s.knock * .9, true); if (!j) D.mix(b, drop(sr, 180, 80, .09, 3), t * sr, s.knock * .8, true); });
        if (s.whir > 0) { i = x.n(R * .84); v = hz(s.whirNote + (k & 1 ? -3 : 0)); w = D.osc(i, sr, 'pulse', function (t) { var u = t / (R * .84); return v * (1 + .5 * Math.min(1, u * 7) - .5 * Math.max(0, u * 7 - 6)) * .67; }, { width: .3 }); add(w, D.osc(i, sr, 'triangle', v * 2.02), .3); D.filter(w, sr, 'band', Math.min(9000, v * 3), .7); for (j = 0; j < i; j++) w[j] *= .7 + .3 * Math.sin(TAU * 47 * j / sr); swell(w, sr, .03, .04); D.mix(b, w, k * R * sr + .06 * R * sr, s.whir * .6, true); }
        if (s.hiss > 0) D.mix(b, puff(x, Math.min(.5, R * .6), 4200, .5, .01), (k + .82) * R * sr, s.hiss * .9, true);
      }
      if (s.belt > 0) { w = D.filter(g.noise('pink'), sr, 'band', 330, .8); v = g.lfo(s.pace * s.strokes * 2); for (i = 0; i < g.N; i++) w[i] *= .6 + .4 * v(i / sr); add(b, g.cut(w), s.belt * 1.3); add(b, g.cut(g.tone('triangle', 58)), s.belt * .2); }
      return b;
    }
  });

  /* ================= Sci-fi ================= */
  maker({
    id: 'alarm', name: 'Alarm', group: 'Sci-fi', tip: 'Sirens, warning horns and beepers that keep calling', loop: true, seamless: true, loud: .85,
    settings: parts('Call', {
      pattern: pick('Pattern', 'How the alarm calls', 'two', [['two', 'Two notes'], ['whoop', 'Rising whoop'], ['fall', 'Falling'], ['wail', 'Slow wail'], ['beep', 'Beeps'], ['triple', 'Three beeps']]),
      note: note(74, 40, 100), jump: knob('Reach', 'How far the pitch moves', 5, 0, 24, 'keys'), rate: knob('Speed', 'How many calls each second', 1, .2, 8, 'per s', .1), pause: pct('Pause', 'Silence between the calls', .1)
    }, 'Tone', { harsh: pct('Harshness', 'A polite tone, or a painful one', .45), horn: pct('Speaker', 'Clean, or out of a small tin speaker', .5), panic: pct('Panic', 'A fast shiver inside the call', 0), hall: pct('Hallway', 'Bounces through empty corridors', .2) }),
    make: function (s, x) {
      var g = ring(x, Math.ceil(7 * s.rate) / s.rate), sr = x.sr, calls = Math.max(1, Math.round(g.T * s.rate)), n = g.n, f = D.buffer(n), a = D.buffer(n), i, u, on = 1 - s.pause * .8, b, w, p = s.pattern, m, wet, C = g.T / calls, e = Math.min(.12, .008 / C), pan = g.whole(17);
      for (i = 0; i < n; i++) {
        u = i / n * calls; u -= Math.floor(u); m = u / on; w = u < on ? Math.min(1, u / e, (on - u) / e) : 0;
        if (p === 'two') { m = m < .5 ? s.jump : 0; } else if (p === 'whoop') m = s.jump * m * m; else if (p === 'fall') m = s.jump * (1 - m); else if (p === 'wail') m = s.jump * (.5 - .5 * Math.cos(TAU * m)); else if (p === 'beep') { if (m > .5) w = 0; else w = Math.min(w, (.5 - m) / e); m = 0; } else { m *= 5; if (m > 3 || m % 1 > .6) w = 0; else w = Math.min(w, (m % 1) / e / 5 * 5, (.6 - m % 1) / e); m = Math.floor(m) === 2 ? s.jump : 0; }
        f[i] = Math.min(9000, hz(s.note + m) * (1 + s.panic * .05 * Math.sin(TAU * pan * i / sr))); a[i] = clamp(w, 0, 1);
      }
      f = g.tile(f); a = g.tile(a); b = g.tone('pulse', f, { width: .5 - s.harsh * .25 }); w = g.tone('triangle', f); for (i = 0; i < g.N; i++) b[i] = (b[i] * (.12 + s.harsh * .7) + w[i] * (1 - s.harsh * .7)); if (s.harsh > .3) { for (i = 0; i < g.N; i++) f[i] *= 1.012; add(b, g.tone('saw', f), (s.harsh - .3) * .8); }
      D.multiply(b, a); if (s.horn > 0) { w = b.slice(); D.filter(b, sr, 'band', 1500, .7 + s.horn * 1.5); D.drive(b, s.horn * .35); for (i = 0; i < g.N; i++) b[i] = b[i] * s.horn + w[i] * (1 - s.horn); }
      b = g.cut(b); if (s.hall > 0) { wet = D.room(b, sr, .4 + s.hall * 2, .4, x.rnd); w = b.slice(); D.gain(w, 1 - s.hall * .4); w = [w, w.slice()]; D.mix(w[0], wet[0], 0, s.hall, true); D.mix(w[1], wet[1], 0, s.hall, true); return w; }
      return b;
    }
  });
  maker({
    id: 'computer', name: 'Computer talk', group: 'Sci-fi', tip: 'Beeps, data chatter and little robots that whistle to each other', loop: steady, seamless: true, loud: .65,
    settings: parts('Beeps', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it talks when it plays once', 1.2, .1, 5, 's'), pace: knob('Pace', 'How many beeps each second', 8, 1, 40, 'per s'), rests: pct('Rests', 'Thinking pauses between beeps', .35), repeat: pct('Repeats', 'Always new, or the same phrase again', .4)
    }, 'Tone', {
      note: note(79, 45, 103), range: knob('Range', 'How far the beeps jump around', 14, 0, 36, 'keys'), glide: pct('Slides', 'Straight beeps, or whistling slides', .1), hold: pct('Hold', 'Short dots, or long beeps', .45), buzz: pct('Buzz', 'Clean, or like an old machine', .15), hum: pct('Hum', 'The quiet computer behind it', .15)
    }),
    make: function (s, x) {
      var sr = x.sr, T0 = s.steady ? 7 : s.length, count = Math.max(1, Math.round(T0 * s.pace)), T = s.steady ? count / s.pace : T0 + .05, g = ring(x, T), b = D.buffer(g.n), step = 1 / s.pace, phrase = [], i, e, d, n, v, f0, f1, w;
      for (i = 0; i < count; i++) {
        e = i >= 6 && x.rnd() < s.repeat ? phrase[i - 6] : { on: x.rnd() >= s.rests * .85 || i === 0, a: Math.round((x.rnd() - .5) * s.range), z: Math.round((x.rnd() - .5) * s.range * 1.6), l: x.rnd() < .18 && s.hold > .3 ? 2 : 1, v: .7 + x.rnd() * .3 }; phrase.push(e); if (!e.on) continue;
        d = Math.max(.012, step * (.12 + s.hold * .85) * e.l); if (!s.steady && i * step + d > T) d = Math.max(.01, T - i * step); n = Math.round(d * sr); f0 = hz(s.note + e.a); f1 = hz(s.note + lerp(e.a, e.z, s.glide)); if (f1 > 9000) f1 = 9000;
        v = D.osc(n, sr, 'sine', (function (f0, f1, d) { return function (t) { var u = t / d; return f0 * Math.pow(f1 / f0, u * u * (3 - 2 * u)); }; })(f0, f1, d));
        if (s.buzz > 0) { w = D.osc(n, sr, 'square', (function (f0, f1, d) { return function (t) { var u = t / d; return f0 * Math.pow(f1 / f0, u * u * (3 - 2 * u)); }; })(f0, f1, d)); for (var j = 0; j < n; j++) v[j] = v[j] * (1 - s.buzz) + w[j] * s.buzz * .6; }
        D.fades([v], sr, .003, .006); D.mix(b, v, i * step * sr, e.v * .7, s.steady);
      }
      if (s.hum > 0) { w = g.tone('triangle', 120); add(w, g.tone('sine', 241), .5); add(w, D.filter(g.noise('pink'), sr, 'band', 1200, .5), .5); w = g.cut(w); if (!s.steady) swell(w, sr, .05, .1); add(b, w, s.hum * .28); }
      return b;
    }
  });
  maker({
    id: 'scanner', name: 'Scanner', group: 'Sci-fi', tip: 'Beams that sweep, radar pings and flickering holograms', loop: true, seamless: true, loud: .8,
    settings: parts('Beam', {
      rate: knob('Sweeps', 'How many sweeps each second', .6, .1, 6, 'per s', .1), note: note(60, 36, 92), reach: knob('Reach', 'How far each sweep travels', 19, -36, 36, 'keys'), back: flag('Both ways', 'Sweeps back again instead of starting over', false)
    }, 'Tone', { beam: pct('Beam', 'The moving tone itself', .7), shine: pct('Shine', 'Thin and pure, or bright and wide', .45), grain: pct('Grain', 'Breaks the beam into fast dots', .3), ping: pct('Ping', 'A bell when the sweep arrives', .3), flicker: pct('Flicker', 'Drops out like a bad picture', 0), hum: pct('Hum', 'Power running underneath', .3) }),
    make: function (s, x) {
      var g = ring(x, Math.ceil(7 * s.rate) / s.rate), sr = x.sr, n = g.n, count = Math.max(1, Math.round(g.T * s.rate)), f = D.buffer(n), a = D.buffer(n), i, u, b, w, C = g.T / count, dots = Math.max(2, Math.round(26 * C)), fl = g.drift(17), fl2 = g.drift(2.5), l = 1, k;
      for (i = 0; i < n; i++) { u = i / n * count; u -= Math.floor(u); k = u * dots; k -= Math.floor(k); a[i] = (s.back ? 1 : Math.min(1, u * 30, (1 - u) * 14) * (.55 + .45 * u)) * (1 - s.grain * (k < .5 ? Math.max(0, 1 - Math.min(k, .5 - k) * 25) : 1)); f[i] = Math.min(9000, hz(s.note + s.reach * (s.back ? .5 - .5 * Math.cos(TAU * u) : u))); }
      f = g.tile(f); b = g.tone('triangle', f); w = g.tone('saw', f); D.filter(w, sr, 'band', function (t) { return clamp(f[Math.min(g.N - 1, Math.round(t * sr))] * (2 + s.shine * 6), 100, 11000); }, 2.5); add(b, w, s.shine * 1.6); for (i = 0; i < g.N; i++) f[i] *= 1.007; add(b, g.tone('triangle', f), .6); D.multiply(b, g.tile(a)); D.gain(b, s.beam * .6);
      if (s.hum > 0) { k = hz(s.note - 24); add(b, g.tone('triangle', k), s.hum * .4); add(b, g.tone('sine', k * 2.01), s.hum * .25); w = g.tone('saw', k); D.filter(w, sr, 'low', 700, .8); add(b, w, s.hum * .22); }
      if (s.flicker > 0) for (i = 0; i < g.N; i++) { k = fl[i] * .7 + fl2[i] * .6 < s.flicker * .75 ? 1 - s.flicker : 1; l += (k - l) * .012; b[i] *= l; }
      b = g.cut(b); if (s.ping > 0) for (k = 0; k < count; k++) D.mix(b, strike('glass', clamp(hz(s.note + Math.max(12, s.reach + 5)), 200, 5000), Math.min(1.6, .35 + C * .7), sr), (k + (s.back ? .5 : .965)) * C * sr, s.ping * .7, true);
      return b;
    }
  });
  maker({
    id: 'space-door', name: 'Space door', group: 'Sci-fi', tip: 'Airlocks and sliding doors with hiss, motor and lock',
    settings: parts('Door', {
      length: knob('Length', 'How long the door takes to move', .8, .15, 4, 's'), closing: flag('Closing', 'Slides shut instead of open', false), size: pct('Size', 'A small hatch, or a hangar gate', .45), lock: pct('Lock', 'Heavy bolts that click', .6)
    }, 'Sound', { hiss: pct('Hiss', 'Air that escapes', .6), motor: pct('Motor', 'The drive that pulls the door', .5), note: note(55, 34, 84), slide: pct('Sliding', 'Metal gliding on rails', .4), beep: pct('Beep', 'A friendly signal first', 0) }),
    make: function (s, x) {
      var sr = x.sr, wait = s.beep > 0 ? .2 : 0, a = .07 + s.size * .07, n = x.n(wait + a + s.length + .3 + s.size * .3), b = D.buffer(n), m = x.n(s.length), f = hz(s.note), dir = s.closing ? -1 : 1, w, i, u, T = s.length;
      function bolt(t, g) { var r = lerp(1.5, .55, s.size); D.mix(b, D.modes(x.n(.35), sr, [{ f: 170 * r, a: 1, d: .12 + s.size * .1 }, { f: 432 * r, a: .7, d: .1 }, { f: 1130 * r, a: .5, d: .07 }, { f: 2570 * r, a: .35, d: .04 }]), t * sr, g); D.mix(b, puff(x, .02, 2200 * r, .6), t * sr, g * 1.2); D.mix(b, drop(sr, 130, 48, .12 + s.size * .2, 4), t * sr, g * s.size * 1.4); }
      if (wait) { D.mix(b, strike('soft', hz(84), .09, sr), 0, s.beep * .8); D.mix(b, strike('soft', hz(84 + 5 * dir), .12, sr), .09 * sr, s.beep * .8); }
      if (s.lock > 0) { bolt(wait, s.lock * .55); if (s.size > .4) bolt(wait + a * .6, s.lock * .4); bolt(wait + a + T, s.lock); }
      if (s.hiss > 0) { w = D.noise(m, x.rnd); D.filter(w, sr, 'band', function (t) { return lerp(6500, 3200, s.size) * (1 - .45 * t / T); }, .7); D.multiply(w, D.points(m, sr, [[0, 0], [.01, 1], [T * .25, .45], [T, 0]], 1.6)); D.mix(b, w, (wait + a * .7) * sr, s.hiss * 1.3); }
      if (s.motor > 0) { w = D.osc(m, sr, 'saw', function (t) { u = t / T; return f * Math.pow(2, dir * .6 * u) * (1 + .25 * Math.min(1, u * 8)); }); add(w, D.osc(m, sr, 'triangle', function (t) { return f * 5.02 * Math.pow(2, dir * .6 * t / T); }), .4); D.filter(w, sr, 'low', f * 7, 1); swell(w, sr, T * .12, T * .2, 1); D.mix(b, w, (wait + a) * sr, s.motor * .45); }
      if (s.slide > 0) { w = D.noise(m, x.rnd); var d = D.drift(m, sr, 30, x.rnd); w = bands(w, sr, 3, function (i, F) { u = i / m; F[0] = 420 * (1 + .3 * u * dir); F[1] = 90; F[2] = 1; F[3] = 1240 * (1 + .3 * u * dir); F[4] = 160; F[5] = .7; F[6] = 2900; F[7] = 500; F[8] = .4; }); for (i = 0; i < m; i++) w[i] *= .4 + d[i]; swell(w, sr, T * .15, T * .1, 1); D.mix(b, w, (wait + a) * sr, s.slide * 3); }
      return b;
    }
  });

  /* ================= Creatures ================= */
  maker({
    id: 'creature', name: 'Creature', group: 'Creatures', tip: 'Growls, squeaks, snarls and roars from a mouse to a dragon', loud: function (s) { return .75 + s.size * .55; },
    settings: parts('Beast', {
      size: pct('Size', 'A tiny critter, or a giant', .6), tune: knob('Voice pitch', 'Lower or higher than its size suggests', 0, -18, 24, 'keys'), length: knob('Length', 'How long one call lasts', .9, .05, 5, 's'), calls: knob('Calls', 'How many times it calls', 1, 1, 10, 'x'), gap: knob('Call gap', 'The breath between calls', .1, .01, .8, 's')
    }, 'Throat', {
      rough: pct('Roughness', 'A clear voice, or a torn one', .6), growl: pct('Growl', 'Slow rattling deep in the throat', .5), breath: pct('Breath', 'Air that rushes through its teeth', .3), mouth: pct('Mouth', 'Closed jaws, or wide open', .5), bend: knob('Bend', 'The voice falls or rises towards the end', -5, -24, 24, 'keys'), arch: knob('Swell', 'The voice climbs in the middle', 4, 0, 24, 'keys')
    }),
    make: function (s, x) {
      var sr = x.sr, f0 = 1500 * Math.pow(38 / 1500, s.size) * Math.pow(2, s.tune / 12), fs = 3 * Math.pow(.42 / 3, s.size), n = Math.round(s.length * sr), b = D.buffer(x.n(Math.min(14, s.calls * (s.length + s.gap) + .05))), k, big = s.size;
      for (k = 0; k < s.calls && k * (s.length + s.gap) < 13; k++) {
        var fr = D.buffer(n), j1 = D.drift(n, sr, 9 + 20 * (1 - big), x.rnd), j2 = D.drift(n, sr, Math.min(200, f0 * .8), x.rnd), i, u, a, off = (x.rnd() - .5) * 2.5, src, sub, br, g = lerp(24, 13, big) * (.9 + x.rnd() * .2), p = 0, gr, lp = 0, open, v;
        for (i = 0; i < n; i++) { u = i / n; fr[i] = clamp(f0 * Math.pow(2, (off + s.bend * u * u + s.arch * Math.sin(Math.PI * Math.pow(u, .7)) + (j1[i] - .5) * (1 + 3 * s.rough) + (j2[i] - .5) * 5 * s.rough * s.rough) / 12), 18, 7000); }
        src = D.osc(n, sr, 'saw', fr); for (i = 0; i < n; i++) fr[i] *= .5; sub = D.osc(n, sr, 'pulse', fr, { width: .22 }); for (i = 0; i < n; i++) fr[i] *= 1.34; v = D.osc(n, sr, 'saw', fr); br = D.noise(n, x.rnd);
        for (i = 0; i < n; i++) {
          u = i / n; p += g * (1 - .25 * u + .5 * j1[i]) / sr; gr = p - Math.floor(p); gr = 1 - s.growl * .9 * (1 - Math.exp(-gr * 3.2) * Math.min(1, gr * 12)); lp += (br[i] - lp) * .5;
          a = src[i] * (1 - .35 * s.rough) + sub[i] * s.rough * (.25 + big * .55) + v[i] * s.rough * s.rough * .5 * big; a *= 1 - s.rough * .5 * j2[i];
          src[i] = (a * (1 - s.breath * .5) + (br[i] * .6 + lp) * s.breath * (.35 + .65 * Math.max(0, a)) * 1.5) * gr;
        }
        D.drive(src, .03 + s.rough * .22);
        a = bands(src, sr, 4, function (i, F) { u = i / n; open = s.mouth * (.25 + .75 * Math.sin(Math.PI * Math.pow(u, .6))); F[0] = lerp(270, 830, open) * fs; F[1] = (90 + 60 * open) * fs; F[2] = 1; F[3] = lerp(720, 1350, open) * fs; F[4] = 170 * fs; F[5] = .45 + open * .6; F[6] = 2550 * fs; F[7] = 420 * fs; F[8] = .15 + open * .4 + s.breath * .25; F[9] = 4600 * Math.sqrt(fs); F[10] = 2600; F[11] = (.05 + s.breath * .5) * (.4 + open); });
        if (big > .4) { sub = src; D.filter(sub, sr, 'low', 190, .8); add(a, sub, (big - .4) * .45); }
        for (i = 0; i < n; i++) { u = i / n; a[i] *= Math.min(1, u / .07 * (.35 + (1 - big) * .9)) * Math.pow(1 - u, .55) * (n - i < 300 ? (n - i) / 300 : 1); }
        D.mix(b, a, k * (s.length + s.gap) * sr, .75 + .25 * x.rnd());
      }
      return b;
    }
  });
  maker({
    id: 'slime', name: 'Slime', group: 'Creatures', tip: 'Squishes, gloops, gulps and sticky steps',
    settings: parts('Squish', {
      size: pct('Size', 'A small drop, or a big blob', .45), length: knob('Length', 'How long the squish lasts', .4, .08, 2.5, 's'), wet: pct('Wetness', 'Rubbery, or dripping wet', .6), stretch: knob('Stretch', 'Squashes down, or pulls up', 10, -24, 24, 'keys')
    }, 'Details', { bubbles: pct('Bubbles', 'Air that gurgles inside', .5), sticky: pct('Stickiness', 'Little snaps as it lets go', .4), slap: pct('Slap', 'A wet smack at the start', .4), body: pct('Body', 'A round low wobble', .5) }),
    make: function (s, x) {
      var sr = x.sr, T = s.length, n = x.n(T + .15), m = x.n(T), b = D.buffer(n), base = lerp(1050, 260, s.size), w = D.noise(m, x.rnd), d = D.drift(m, sr, 28, x.rnd), d2 = D.drift(m, sr, 9, x.rnd), i, u, k, t, f;
      w = bands(w, sr, 3, function (i, F) { u = i / m; f = base * Math.pow(2, s.stretch / 12 * u + (d2[i] - .5) * 1.4); F[0] = f; F[1] = f * .16; F[2] = 1; F[3] = f * 2.35; F[4] = f * .3; F[5] = .4 + s.wet * .4; F[6] = Math.min(9000, f * 5.2); F[7] = f; F[8] = s.wet * .5; });
      for (i = 0; i < m; i++) { u = i / m; w[i] *= Math.pow(d[i], 1.6) * Math.min(1, u * 14) * Math.pow(1 - u, .8); } D.mix(b, w, 0, 1.2 + 4.2 * s.wet);
      if (s.body > 0) { w = D.osc(m, sr, 'sine', function (t) { return base * .42 * Math.pow(2, s.stretch / 12 * t / T + .22 * Math.sin(TAU * 11 * t) * (1 - t / T)); }); for (i = 0; i < m; i++) w[i] *= Math.min(1, i / 250) * Math.pow(1 - i / m, 1.5) * (.55 + .45 * d2[i]); D.mix(b, w, 0, s.body * .9); }
      for (k = 0, i = Math.round(s.bubbles * (4 + T * 22)); k < i; k++) { t = x.rnd(); f = base * (.6 + x.rnd() * 1.9); D.mix(b, drop(sr, f, f * (1.5 + x.rnd()), .025 + 12 / f, 1.2, .003), t * T * sr, s.bubbles * (.25 + x.rnd() * .5) * (1 - t * .5)); }
      for (k = 0, i = Math.round(s.sticky * (4 + T * 30)); k < i; k++) { t = .25 + x.rnd() * .75; D.mix(b, puff(x, .004 + x.rnd() * .007, base * (3 + x.rnd() * 6), 2), t * T * sr, s.sticky * (.3 + x.rnd()) * 1.1); }
      if (s.slap > 0) { D.mix(b, puff(x, .045, base * 2.2, .7, .0008), 0, s.slap * 2); D.mix(b, drop(sr, base * .6, base * .25, .08, 3), 0, s.slap); }
      return b;
    }
  });
  maker({
    id: 'scurry', name: 'Tiny feet', group: 'Creatures', tip: 'Small animals or bugs that dash about on quick little feet', loop: steady, seamless: true, loud: .65,
    settings: parts('Run', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long the dash lasts when it plays once', 1, .2, 5, 's'), pace: knob('Steps', 'How many little steps each second', 18, 4, 60, 'per s'), stops: pct('Stops', 'Freezes and dashes on again', .2), away: pct('Runs off', 'Gets quieter as it escapes', .5)
    }, 'Feet', { weight: pct('Weight', 'Light as a bug, or heavy as a rat', .35), claws: pct('Claws', 'Soft paws, or clicking nails', .55), ground: pct('Ground', 'Soft leaves, or a hollow wooden floor', .4), squeaks: pct('Squeaks', 'Nervous little voices', .15) }),
    make: function (s, x) {
      var sr = x.sr, T = s.steady ? 7 : s.length, n = x.n(s.steady ? T : T + .12), L = D.buffer(n), R = D.buffer(n), t = 0, run = 1, i = 0, f, a, b, p, side = 0;
      while (t < T - .5 / s.pace) {
        if (x.rnd() < s.stops * .13) t += .08 + x.rnd() * .45 * s.stops; if (t >= T) break; a = (.5 + x.rnd() * .5) * (i & 1 ? .8 : 1) * (s.steady ? 1 : 1 - s.away * .85 * t / T); f = lerp(1500, 420, s.weight) * [1, 1.13, .9, 1.22][i & 3];
        b = puff(x, .012 + (1 - s.claws) * .025, f * (1.3 + s.claws * 2.2), .8 + s.claws, .0008); if (s.claws > 0) add(b, puff(x, b.length / sr, 5200 + x.rnd() * 1500, 2, .0004), s.claws * .8);
        p = Math.sin(i * .6) * .25 + (i & 1 ? .15 : -.15) + (s.steady ? 0 : s.away * .7 * t / T); D.mix(L, b, t * sr, a * (1 - p), s.steady); D.mix(R, b, t * sr, a * (1 + p), s.steady);
        if (s.ground > 0) { b = D.modes(x.n(.06), sr, [{ f: f * .55, a: 1, d: .045 }, { f: f * 1.27, a: .4, d: .025 }]); D.mix(L, b, t * sr, a * s.ground * (1 - p) * .8, s.steady); D.mix(R, b, t * sr, a * s.ground * (1 + p) * .8, s.steady); }
        if (x.rnd() < s.squeaks * .16) { f = 2300 + x.rnd() * 1500; b = drop(sr, f, f * (1.1 + x.rnd() * .5), .05 + x.rnd() * .06, 1.5, .008); D.mix(L, b, t * sr, a * .5, s.steady); D.mix(R, b, t * sr, a * .5, s.steady); }
        t += (1 / s.pace) * (.8 + x.rnd() * .4); i++;
      }
      return [L, R];
    }
  });
  maker({
    id: 'insect', name: 'Giant insect', group: 'Creatures', tip: 'Buzzing wings, clicking jaws and chittering shells', loop: steady, seamless: true,
    settings: parts('Wings', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it lasts when it plays once', 1.4, .2, 5, 's'), wings: pct('Wings', 'How loud the wings buzz', .7), note: note(42, 24, 84), flutter: pct('Restless', 'Hovers calmly, or darts about', .4), rasp: pct('Rasp', 'Soft wings, or dry and papery', .5)
    }, 'Shell', { clicks: pct('Jaws', 'Hard clicks from its jaws', .4), rate: knob('Click speed', 'How fast the jaws work', 14, 2, 50, 'per s'), chitter: pct('Chitter', 'A shivering, scraping voice', .3), size: pct('Size', 'A fly, or a monster', .7) }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), d = g.drift(1.6), d2 = g.drift(7), f = D.buffer(g.N), i, b, w, v, base = hz(s.note), r = lerp(1.8, .6, s.size), k, t, c, q;
      for (i = 0; i < g.N; i++) f[i] = base * Math.pow(2, ((d[i] - .5) * 10 + (d2[i] - .5) * 3) * s.flutter / 12);
      b = g.tone('saw', f); w = g.noise(); v = b.slice(); for (i = 0; i < g.N; i++) b[i] = (b[i] + w[i] * s.rasp * Math.max(0, v[i])) * (1 - s.flutter * .6 * (1 - d[i])); for (i = 0; i < g.N; i++) f[i] *= 1.07 + .05 * d2[i]; add(b, g.tone('pulse', f, { width: .3 }), .5);
      b = bands(b, sr, 4, function (i, F) { F[0] = 260 * r; F[1] = 160; F[2] = .5; F[3] = 780 * r; F[4] = 300; F[5] = 1; F[6] = 2100 * r; F[7] = 700; F[8] = .5 + s.rasp * .5; F[9] = 5200 * r; F[10] = 2200; F[11] = s.rasp * .7; }); D.gain(b, s.wings * 1.5);
      if (s.chitter > 0) { w = g.noise(); v = g.lfo(33); q = g.drift(1.4); k = g.lfo(5.5); for (i = 0; i < g.N; i++) { t = i / sr; w[i] *= Math.pow(.5 + .5 * v(t), 3) * Math.max(0, q[i] * 2 - .7) * (.4 + .6 * Math.max(0, k(t))); } add(b, bands(w, sr, 3, function (i, F) { t = 1 + .4 * (d2[i] - .5); F[0] = 1700 * r * t; F[1] = 130; F[2] = 1; F[3] = 3300 * r * t; F[4] = 240; F[5] = .9; F[6] = 6400 * r; F[7] = 700; F[8] = .5; }), s.chitter * 14); }
      b = g.cut(b);
      if (s.clicks > 0) for (t = 0; t < g.T - .05;) { c = 2 + Math.floor(x.rnd() * 6); for (k = 0; k < c && t < g.T - .02; k++) { w = D.modes(x.n(.05), sr, [{ f: 850 * r * (1 + x.rnd() * .15), a: 1, d: .025 }, { f: 2150 * r, a: .8, d: .018 }, { f: 4900 * r, a: .5, d: .01 }]); D.mix(b, w, t * sr, s.clicks * (.9 + x.rnd()), s.steady); D.mix(b, puff(x, .005, 4200, 1), t * sr, s.clicks * 1.8, s.steady); t += (1 / s.rate) * (.85 + x.rnd() * .3); } t += (.1 + x.rnd() * .7) * (1.2 - s.clicks * .6); }
      return s.steady ? b : swell(b, sr, s.length * .12, s.length * .35);
    }
  });

  /* ================= Voices ================= */
  maker({
    id: 'voice', name: 'Voice', group: 'Voices', tip: 'Humming, singing, choirs, babble and robot voices without real words', loop: steady, seamless: true, loud: .9,
    settings: parts('Tune', {
      steady: flag('Keep going', KEEP, false), figure: pick('Melody', 'The path the voice takes', 'arch', FIGURES), notes: knob('Notes', 'How many notes or syllables', 5, 1, 24, 'x'), note: note(57, 33, 84), scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU), gap: knob('Note length', 'How long each note is held', .5, .06, 4, 's'), slide: pct('Slide', 'Clean steps, or gliding between notes', .3)
    }, 'Mouth', { vowel: pick('Vowel', 'The shape of the mouth', 'ah', MOUTHS), babble: pct('Babble', 'Changes the vowel on every note', 0), split: pct('Syllables', 'One long breath, or separate notes', .4), laugh: pct('Laughing', 'Turns every note into a ha', 0), size: pct('Voice size', 'A child, a grown up or a giant', .5) },
      'Color', { breath: pct('Breath', 'Airy whisper in the voice', .15), vibrato: pct('Vibrato', 'The singer shakes the note', .3), singers: knob('Singers', 'One voice, or a whole choir', 1, 1, 14, 'x'), robot: pct('Robot', 'Turns the singer into a machine', 0) }),
    make: function (s, x0) {
      var half = s.steady && s.singers > 2, x = half ? halfRate(x0) : x0, sr = x.sr, fig = figure(s.figure, s.notes, s.scale, x.rnd), base = fig.slice(), seq = fig, one = s.gap, T, g, n, i, j, k, u, c, ph, out;
      if (s.steady) { while (seq.length * one < 6 && seq.length < 90) seq = seq.concat(base); if (seq.length * one > 14) seq = seq.slice(0, Math.max(1, Math.floor(14 / one))); } else if (seq.length * one > 13) seq = seq.slice(0, Math.max(1, Math.floor(13 / one)));
      c = seq.length; T = c * one; g = ring(x, T + (s.steady ? 0 : .12), .25); n = g.n;
      var N = s.steady ? n : x.n(T), vows = [], st = lerp(1.45, .72, s.size), gl = .012 + s.slide * one * .75, flat = s.robot > .3, amp = D.buffer(n), shut = D.buffer(n), key0 = D.buffer(n), huff = D.buffer(n), loud = [], sep = s.split;
      for (j = 0; j < c; j++) { vows.push(x.rnd() < s.babble ? VOWEL_LIST[Math.floor(x.rnd() * 5)] : s.vowel); loud.push(.75 + .25 * x.rnd()); if (s.babble > .3 && !flat) seq[j] += (x.rnd() - .5) * 1.2; }
      for (i = 0; i < n; i++) {
        u = Math.min(c - 1e-6, i / N * c); j = Math.floor(u); u -= j; k = u * one; ph = j ? j - 1 : s.steady ? c - 1 : 0; key0[i] = k < gl ? lerp(seq[ph], seq[j], .5 - .5 * Math.cos(Math.PI * k / gl)) : seq[j];
        var on = Math.min(1, k / (.025 + one * .08)), off = Math.min(1, (one - k) / (.03 + one * .16)); on = on * on * (3 - 2 * on); off = off * off * (3 - 2 * off); amp[i] = (1 - sep * (1 - on * off)) * lerp(loud[ph], loud[j], Math.min(1, k / .04)); on = .03 + one * .1; shut[i] = Math.max(clamp(1 - k / on, 0, 1), j < c - 1 || s.steady ? clamp(1 - (one - k) / (on * .7), 0, 1) : 0) * Math.min(1, sep * 1.4) * (1 - s.laugh);
        if (s.laugh > 0) { on = k / one; huff[i] = s.laugh * Math.exp(-Math.pow((on - .16) * 6, 2)); amp[i] *= 1 - s.laugh * (1 - Math.pow(Math.sin(Math.PI * clamp((on - .16) / .8, 0, 1)), .8)); key0[i] += s.laugh * (2.5 - 5 * on) * Math.min(1, on * 12); }
        if (!s.steady) { k = i / sr; amp[i] *= Math.min(1, k / Math.min(.1, T * .3)) * clamp((T + .1 - k) / Math.min(.4, T * .4), 0, 1); }
      }
      var chans = s.singers > 1 ? 2 : 1, mix = [D.buffer(g.N), D.buffer(g.N)], m = Math.round(s.singers), src, d, v, q, a;
      amp = g.tile(amp); shut = g.tile(shut); huff = g.tile(huff); key0 = g.tile(key0);
      for (j = 0; j < m; j++) {
        d = flat ? null : g.drift(3 + x.rnd() * 2); v = g.lfo(4.7 + x.rnd() * 1.3, x.rnd()); q = m > 1 ? (x.rnd() - .5) * .35 : 0; var oct = m > 3 && j % 4 === 3 ? 12 : m > 3 && j % 4 === 2 ? (SCALES[s.scale].indexOf(7) >= 0 ? 7 : 12) : 0, lag = m > 1 ? Math.round(x.rnd() * .06 * sr) : 0; a = D.buffer(g.N);
        for (i = 0; i < g.N; i++) { if ((i & 7) === 0) u = flat ? hz(s.note + Math.round(key0[i])) : hz(s.note + oct + q + key0[i < lag ? i + g.n - lag < g.N ? i + g.n - lag : i : i - lag] + (d[i] - .5) * .5 + v(i / sr) * s.vibrato * .55 * (m > 1 ? .6 : 1)); a[i] = u; }
        src = g.tone('saw', a, { phase: x.rnd() }); add(mix[j % chans], src, 1 / Math.sqrt(m)); if (m > 1 && j === m - 1 && !(j & 1)) add(mix[1], src, .5 / Math.sqrt(m));
      }
      out = []; for (k = 0; k < chans; k++) {
        src = mix[k]; D.filter(src, sr, 'low', 2600 - 1500 * s.breath, .6); if (s.breath > 0) { a = D.filter(g.noise(), sr, 'high', 350, .7); for (i = 0; i < g.N; i++) src[i] = src[i] * (1 - s.breath * .98) + a[i] * s.breath * .33 * (.6 + .4 * Math.max(0, src[i])); }
        D.multiply(src, amp); var P = g.P; if (s.laugh > 0) { a = D.filter(g.noise(), sr, 'high', 500, .7); for (i = 0; i < g.N; i++) src[i] += a[i] * huff[i] * .35; }
        v = bands(src, sr, 4, function (i, F) { var z = ((i - P) % n + n) % n, w = Math.min(c - 1e-6, z / N * c), jj = Math.floor(w), mid = (w - jj) * one, prev = VOWELS[vows[jj ? jj - 1 : s.steady ? c - 1 : 0]], now = VOWELS[vows[jj]]; blend(F, prev, now, clamp(mid / Math.min(.12, one * .4), 0, 1), st, 4); if (shut[i] > 0) for (var y = 0; y < 12; y += 3) { F[y + 2] = lerp(F[y + 2], VOWELS.mm[y + 2] * .5, shut[i] * .85); F[y] = lerp(F[y], VOWELS.mm[y] * st, shut[i] * .5); } });
        if (s.breath > 0) add(v, D.filter(src, sr, 'high', 3000, .7), s.breath * .1);
        if (s.robot > 0) { d = g.lfo(52); q = Math.round(sr / hz(s.note + 12)); a = D.buffer(g.N); for (i = 0; i < g.N; i++) { a[i] = v[i] + (i >= q ? a[i - q] * .55 * s.robot : 0); } for (i = 0; i < g.N; i++) v[i] = a[i] * (1 - s.robot * .55 * (.5 + .5 * d(i / sr))); D.crush(v, 13 - s.robot * 6, 1 + s.robot * 5); }
        out.push(half ? double(g.cut(v)) : g.cut(v));
      }
      return out;
    }
  });
  maker({
    id: 'crowd', name: 'Crowd', group: 'Voices', tip: 'People talking together, from a quiet table to a full market', loop: true, seamless: true, loud: .8,
    settings: parts('People', {
      people: knob('People', 'How many voices you can pick out', 9, 2, 18, 'x'), wash: pct('Far voices', 'A blur of many more behind them', .5), mood: pct('Excitement', 'Sleepy mumbling, or loud and lively', .35), pace: knob('Talking speed', 'Syllables each second', 4.5, 2, 9, 'per s', .1)
    }, 'Sound', { pauses: pct('Pauses', 'How often people stop to listen', .4), size: pct('Voice size', 'Children, grown ups or giants', .5), clear: pct('Closeness', 'Through a wall, or at your table', .5) }),
    make: function (s, x) {
      var y = halfRate(x), g = ring(y, 9, .2), sr = y.sr, L = D.buffer(g.N), R = D.buffer(g.N), p, i, st = lerp(1.4, .75, s.size), w, d;
      function talk(gain, pan) {
        var count = Math.max(3, Math.round(g.T * s.pace * (.8 + x.rnd() * .4))), f0 = (x.rnd() < .5 ? 105 : 195) * (1 + s.mood * .5) * lerp(1.5, .7, s.size) * (.85 + x.rnd() * .3), size = st * (f0 > 165 ? 1.12 : .97), syl = [], talking = x.rnd() > s.pauses, j, f = D.buffer(g.n), a = D.buffer(g.n), u, e;
        for (j = 0; j < count; j++) { if (x.rnd() < (talking ? .06 + s.pauses * .16 : .3 - s.pauses * .16)) talking = !talking; syl.push([talking ? .4 + x.rnd() * .6 : 0, VOWELS[VOWEL_LIST[Math.floor(x.rnd() * 5)]], (x.rnd() - .45) * (4 + s.mood * 8)]); }
        for (i = 0; i < g.n; i++) { u = i / g.n * count; j = Math.floor(u); u -= j; e = syl[j]; a[i] = e[0] * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), .7) || 0; f[i] = f0 * Math.pow(2, lerp(e[2], syl[(j + 1) % count][2], u) / 12); }
        a = g.tile(a); w = g.tone('saw', g.tile(f)); D.filter(w, sr, 'low', 1300 + 1500 * s.mood, .6); D.multiply(w, a);
        w = bands(w, sr, 3, function (i, F) { var u = (((i - g.P) % g.n + g.n) % g.n) / g.n * count, j = Math.floor(u); blend(F, syl[(j + count - 1) % count][1], syl[j][1], Math.min(1, (u - j) * 2.5), size, 3); });
        add(L, w, gain * (1 - pan)); add(R, w, gain * (1 + pan));
      }
      for (p = 0; p < s.people; p++) talk(.35 + .65 * x.rnd(), x.rnd() * 1.5 - .75);
      if (s.wash > 0) [L, R].forEach(function (ch) { var a = g.drift(s.pace * 1.5), c = g.drift(s.pace); w = bands(g.noise('pink'), sr, 3, function (i, F) { F[0] = 430 * st * (.8 + .5 * a[i]); F[1] = 170; F[2] = 1; F[3] = 1250 * st * (.8 + .5 * c[i]); F[4] = 420; F[5] = .55 + s.mood * .4; F[6] = 2600 * st; F[7] = 700; F[8] = .25; }); for (i = 0; i < g.N; i++) w[i] *= .35 + .65 * a[i]; add(ch, w, s.wash * 1.5 * Math.sqrt(s.people / 6)); });
      return [L, R].map(function (b) { D.filter(b, sr, 'low', 700 + 6500 * s.clear * s.clear, .7); return double(g.cut(b)); });
    }
  });

  /* ================= Horror ================= */
  maker({
    id: 'dread', name: 'Dread', group: 'Horror', tip: 'Dark endless drones that make a room feel wrong', loop: true, seamless: true, loud: .85,
    settings: parts('Drone', {
      note: note(33, 22, 58), clash: pct('Clash', 'Empty and calm, or painfully out of tune', .5), depth: pct('Depth', 'Shaking low end', .5), move: pct('Movement', 'Stands still, or crawls around you', .5)
    }, 'Things inside', { metal: pct('Metal', 'Far away bowed metal', .4), breath: pct('Breathing', 'Something breathes in the dark', .2), voices: pct('Voices', 'A wordless choir behind the walls', .2), knocks: pct('Knocks', 'Dull hits from somewhere below', .15) }),
    make: function (s, x) {
      var g = ring(halfRate(x), 11), sr = x.sr / 2, f = hz(s.note), tones = [0, .11, 12.07, 7 - s.clash, 13 * s.clash + 12 * (1 - s.clash), 18.1].map(function (k, j) { return { b: g.tone(j < 2 ? 'saw' : j < 4 ? 'triangle' : 'sine', f * Math.pow(2, k / 12), { phase: j * .19 }), a: [.8, .7, .5, .35, .3 + s.clash * .3, s.clash * .4][j] }; }), noise = g.noise('pink'), low = D.filter(g.noise('brown'), sr, 'low', 95, 1.2), i;
      var breathe = g.lfo(.28), out = [0, 1].map(function (side) {
        var o = D.buffer(g.N), dr = g.drift(.5), w, d;
        tones.forEach(function (t, j) { d = g.drift(.35 + j * .1); for (i = 0; i < g.N; i++) o[i] += t.b[i] * t.a * (1 - s.move * .95 * (1 - d[i])); });
        D.filter(o, sr, 'low', function (t) { return f * 3 + 1500 * (.12 + s.move * dr[Math.min(g.N - 1, Math.round(t * sr))]); }, 1.6); D.gain(o, .55);
        add(o, low, s.depth * 1.2);
        if (s.metal > 0) { var ds = [0, 1, 2, 3, 4].map(function () { return g.drift(.45); }), M = [311, 523, 887, 1409, 2093]; add(o, bands(noise, sr, 5, function (i, F) { for (var k = 0; k < 5; k++) { var q = ds[k][i]; F[k * 3] = M[k] * (1 + side * .004) * (1 + .03 * s.move * (q - .5)); F[k * 3 + 1] = 5 + k * 3; F[k * 3 + 2] = Math.max(0, q * 1.7 - .6) / (1 + k * .3); } }), s.metal * 9); }
        if (s.breath > 0) { w = D.filter(noise.slice(), sr, 'band', function (t) { return 620 + 380 * breathe(t); }, 1.6); for (i = 0; i < g.N; i++) { d = breathe(i / sr); w[i] *= d * d * (d > 0 ? 1 : .55); } add(o, w, s.breath * 1.5); }
        if (s.voices > 0) { d = g.drift(.3); w = tones[2].b.slice(); add(w, g.tone('saw', f * 4 * (1 + side * .004)), .6); add(w, g.tone('saw', f * 4 * Math.pow(2, (3 - s.clash * 2) / 12)), .5); w = bands(w, sr, 4, function (i, F) { blend(F, VOWELS.oo, VOWELS.ah, d[i], 1.05, 4); }); for (i = 0; i < g.N; i++) w[i] *= Math.max(0, d[i] * 1.5 - .35); add(o, w, s.voices * 2.4); }
        return double(g.cut(o));
      });
      sr = x.sr;
      if (s.knocks > 0) for (i = 0; i < Math.round(2 + s.knocks * 9); i++) { var t = x.rnd() * g.T * sr, b = drop(sr, 95 + x.rnd() * 50, 42, .35, 5), a = (.4 + s.knocks) * (.5 + x.rnd()) * 1.5, p = x.rnd(); D.mix(b, puff(x, .06, 260, 1), 0, 1.2); D.mix(out[0], b, t, a * p, true); D.mix(out[1], b, t, a * (1 - p), true); }
      return out;
    }
  });
  maker({
    id: 'heartbeat', name: 'Heartbeat', group: 'Horror', tip: 'A beating heart, calm or terrified', loop: true, seamless: true, loud: .9,
    settings: parts('Heart', {
      rate: knob('Heart rate', 'Beats each second, 1 is calm and 2.5 is panic', 1.1, .4, 3.5, 'per s', .05), heavy: pct('Heaviness', 'A small animal, or your own chest', .6), second: pct('Second beat', 'How loud the answer after each beat is', .65), skip: pct('Stumble', 'Beats come early or late', .05)
    }, 'Around it', { close: pct('Closeness', 'Deep under the skin, or right at the ear', .4), blood: pct('Blood rush', 'A soft whoosh with every beat', .25), breath: pct('Breathing', 'Scared breaths over the top', 0) }),
    make: function (s, x) {
      var beats = Math.max(3, Math.round(8 * s.rate)), g = ring(x, beats / s.rate), sr = x.sr, b = D.buffer(g.n), k, t, C = g.T / beats, f = lerp(105, 50, s.heavy), w, q, m, d;
      function thump(t, a, f, d) { var v = drop(sr, f * 1.7, f * .9, d, 6, .006); D.drive(v, .05 + s.close * .1); D.mix(b, v, t * sr, a, true); D.mix(b, puff(x, d * .5, f * 3.2 + 380 * s.close, .8, .005), t * sr, a * (.35 + s.close * 1.1), true); D.mix(b, drop(sr, f * 3.1, f * 2.2, d * .4, 3, .004), t * sr, a * (.2 + s.close * .3), true); }
      for (k = 0; k < beats; k++) {
        t = (k + (x.rnd() - .5) * s.skip * .6) * C; q = 1 - x.rnd() * .15; d = Math.min(.2, C * .45); thump(t, q, f, .16 + s.heavy * .16); if (s.second > 0) thump(t + Math.min(.3, C * .34), q * s.second, f * 1.28, .11 + s.heavy * .1);
        if (s.blood > 0) { m = x.n(C * .8); w = D.filter(D.noise(m, x.rnd, 'pink'), sr, 'band', 260 + 300 * s.close, .8); D.multiply(w, D.points(m, sr, [[0, 0], [C * .12, 1], [C * .8, 0]], 2)); D.mix(b, w, t * sr, s.blood * .8, true); }
      }
      if (s.breath > 0) { q = Math.max(2, Math.round(g.T * .45 * Math.sqrt(s.rate))); for (k = 0; k < q * 2; k++) { m = x.n(g.T / q * (k & 1 ? .5 : .36)); w = D.noise(m, x.rnd); w = bands(w, sr, 3, function (i, F) { t = i / m; F[0] = (k & 1 ? 700 - 200 * t : 900 + 500 * t); F[1] = 350; F[2] = 1; F[3] = (k & 1 ? 1500 : 2100); F[4] = 500; F[5] = .7; F[6] = 4200; F[7] = 1500; F[8] = .3; }); swell(w, sr, m / sr * .4, m / sr * .55, 1.3); D.mix(b, w, k * g.T / q / 2 * sr, s.breath * .9, true); } }
      return b;
    }
  });
  maker({
    id: 'stinger', name: 'Scare stinger', group: 'Horror', tip: 'A sudden shock: shrieking strings, a slam and a long shiver', loud: 1.25,
    settings: parts('Shock', {
      rise: knob('Build up', 'How long it creeps up before the shock', 0, 0, 3, 's'), note: note(69, 45, 90), tail: knob('Tail', 'How long the shock hangs in the air', 1.6, .2, 5, 's'), slam: pct('Slam', 'A huge low hit', .6)
    }, 'Strings', { voices: knob('Players', 'How many strings scream together', 8, 2, 14, 'x'), clash: pct('Clash', 'How badly the notes fight', .8), shake: pct('Shaking', 'Bows that tremble fast', .5), slide: knob('Slide', 'The strings climb or sink', 1, -12, 12, 'keys'), shriek: pct('Shriek', 'Glassy edge on top', .4) }),
    make: function (s, x) {
      var sr = x.sr, T = s.rise + s.tail, n = x.n(T + .02), L = D.buffer(n), R = D.buffer(n), j, i, u, t, k;
      for (j = 0; j < s.voices; j++) {
        k = s.note - 12 + Math.floor(j * 24 / s.voices); k = lerp(Math.round(k / 12) * 12 + (j % 2 ? 7 : 0), k + (j % 3) * .43, s.clash); var ph = x.rnd(), sh = 11 + x.rnd() * 5, w = D.osc(n, sr, 'saw', (function (k, sh, ph) { return function (t) { var a = t < s.rise ? -7 * (1 - t / s.rise) : 0; return clamp(hz(k + a + s.slide * clamp((t - s.rise) / s.tail, 0, 1) + .18 * Math.sin(TAU * (5.5 * t + ph))), 30, 9000); }; })(k, sh, ph), { phase: ph });
        for (i = 0; i < n; i++) { t = i / sr; w[i] *= 1 - s.shake * .7 * (.5 + .5 * Math.sin(TAU * (sh * t + ph))); } add(j & 1 ? L : R, w, .8 / Math.sqrt(s.voices)); add(j & 1 ? R : L, w, .3 / Math.sqrt(s.voices));
      }
      [L, R].forEach(function (b) {
        D.filter(b, sr, 'low', function (t) { return t < s.rise ? 300 + 1500 * Math.pow(t / s.rise, 2) : 900 + 8500 * (.35 + s.shriek * .65) * Math.exp(-(t - s.rise) * 2.2 / s.tail); }, .9); D.filter(b, sr, 'high', 160, .7);
        if (s.shriek > 0) { var h = bands(D.noise(n, x.rnd), sr, 3, function (i, F) { u = 1 + .02 * s.slide * i / n; F[0] = 2350 * u; F[1] = 26; F[2] = 1; F[3] = 3170 * u; F[4] = 34; F[5] = .8; F[6] = 5230 * u; F[7] = 60; F[8] = .5; }); add(b, h, s.shriek * 5); }
        for (i = 0; i < n; i++) { t = i / sr; b[i] *= t < s.rise ? .5 * Math.pow(t / s.rise, 1.6) : Math.min(1, (s.rise ? .5 : 0) + (t - s.rise) * 160) * Math.pow(1 - clamp((t - s.rise) / s.tail, 0, 1), 1.9); }
      });
      if (s.slam > 0) { u = drop(sr, 120, 34, Math.min(1.4, s.tail), 6, .001); D.drive(u, .1); var p = puff(x, .12, 700, .5, .0006); [L, R].forEach(function (b) { D.mix(b, u, s.rise * sr, s.slam * .8); D.mix(b, p, s.rise * sr, s.slam * 1.5); }); }
      return [L, R];
    }
  });
  maker({
    id: 'metal-scrape', name: 'Scraping metal', group: 'Horror', tip: 'Rusty hinges, claws on steel and ship hulls that groan',
    settings: parts('Scrape', {
      length: knob('Length', 'How long the scrape lasts', 1.6, .15, 6, 's'), note: note(64, 30, 90), move: knob('Drift', 'The tone sinks or climbs as it moves', 4, -18, 18, 'keys'), chatter: pct('Chatter', 'Glides smoothly, or skips and judders', .5), rate: knob('Chatter speed', 'How fast it skips', 28, 3, 90, 'per s')
    }, 'Metal', { ringy: pct('Ringing', 'Dull and dry, or singing steel', .6), rust: pct('Rust', 'Grainy dirt in the scrape', .4), squeal: pct('Squeal', 'A thin scream on top', .4), weight: pct('Weight', 'Thin sheet, or a huge hull', .3) }),
    make: function (s, x) {
      var sr = x.sr, T = s.length, n = x.n(T + .25 * s.ringy + .02), m = x.n(T), src = D.buffer(n), nz = D.noise(m, x.rnd), d = D.drift(m, sr, 3.5, x.rnd), d2 = D.drift(m, sr, 14, x.rnd), p = 0, i, u, e, hit, f = hz(s.note), w;
      for (i = 0; i < m; i++) { u = i / m; p += s.rate * (.6 + .9 * d[i]) / sr; if (p >= 1) p -= 1; hit = Math.exp(-p * 7); e = Math.min(1, u * 14) * Math.pow(1 - u, .5) * (.35 + .65 * d2[i]); src[i] = nz[i] * e * (1 - s.chatter + s.chatter * 2.4 * hit); }
      var R = [1, 1.47, 2.09, 2.76, 3.91, 5.62], out = bands(src, sr, 6, function (i, F) { u = Math.min(1, i / m); var q = f * Math.pow(2, (s.move * u + (d[Math.min(m - 1, i)] - .5) * 3) / 12); for (var k = 0; k < 6; k++) { F[k * 3] = Math.min(15000, q * R[k]); F[k * 3 + 1] = lerp(300, 9, Math.pow(s.ringy, .5)) * (1 + k * .5); F[k * 3 + 2] = (k ? 1 : .5 + s.weight * 1.2) / (1 + k * .25 * (.4 + s.weight * 2)); } });
      D.gain(out, 2 + s.ringy * 6);
      if (s.squeal > 0) { w = D.osc(m, sr, 'triangle', function (t) { i = Math.min(m - 1, Math.round(t * sr)); return clamp(f * 4.3 * Math.pow(2, (s.move * t / T + (d[i] - .5) * 7 + (d2[i] - .5) * .8) / 12), 60, 9000); }); for (i = 0; i < m; i++) w[i] *= Math.abs(src[i]) * .6 + Math.max(0, d[i] * 1.6 - .5) * .5 * Math.min(1, i / m * 10, (1 - i / m) * 8); D.mix(out, w, 0, s.squeal); }
      if (s.rust > 0) { w = src.slice(); D.filter(w, sr, 'high', 2400, .7); for (i = 0; i < m; i++) if (x.rnd() < .985) w[i] *= .35; add(out, w, s.rust * 2.2); }
      if (s.weight > 0) { w = D.osc(m, sr, 'saw', function (t) { i = Math.min(m - 1, Math.round(t * sr)); return f * .25 * Math.pow(2, (s.move * t / T + (d[i] - .5) * 5) / 12); }); D.filter(w, sr, 'low', f * 1.6, 2); for (i = 0; i < m; i++) w[i] *= Math.min(1, i / m * 8) * Math.pow(1 - i / m, .7) * d2[i]; D.mix(out, w, 0, s.weight * .9); }
      return out;
    }
  });
});
