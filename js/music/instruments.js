/* Soundloft instruments. Each one turns a note into samples, made from scratch.
   Shared tools first, then melodic instruments by family, then the drum kits. */
Soundloft.define('music/instruments', function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2;

  /* ---- shared tools ---- */
  function pct(label, tip, value) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%' }; }
  function pick(label, tip, value, options) { return { label: label, tip: tip, value: value, options: options }; }
  /* Slider position to a value between lo and hi, in even steps for the ear. */
  function expo(v, lo, hi) { return lo * Math.pow(hi / lo, v); }
  /* Seconds a string or bar rings, shorter for higher notes. `at` is the time at C3, halving every `per` keys. */
  function ringTime(x, at, per) { return SL.clamp(at * Math.pow(2, (48 - x.midi) / (per || 24)), .12, 9); }

  /* Evens out the loudness, so any setting and any key lands at the same level. vel sets the level in a straight line.
     reached: how far the envelope got (short notes on slow pads stay soft).
     Struck sounds leave it out: the engine's limiter may round off their first peaks, held sounds must never reach it. */
  function done(chs, x, loud, reached) {
    var list = Array.isArray(chs) ? chs : [chs], now, g, p;
    now = D.loudness(list, x.sr); p = D.peak(list);
    g = Math.min((loud || .16) * (reached || 1) / Math.max(1e-5, now), (reached ? .76 * reached : 1.25) / Math.max(1e-5, p)) * x.vel;
    list.forEach(function (b) { for (var i = 0; i < b.length; i++) b[i] *= g; });
    return chs;
  }
  /* Held-note envelope: soft rise, fall to `sus` over `fall` seconds, natural fade after the key is let go. */
  function hold(x, rise, fall, sus, rel) {
    var sr = x.sr, n = x.n(x.seconds + rel), e = D.buffer(n), a = Math.max(1, rise * sr), off = Math.round(x.seconds * sr), kd = Math.exp(-4 / (Math.max(.005, fall) * sr)), kr = Math.exp(-5 / (rel * sr)), q = 1, r = 1, i, v, top = 0;
    for (i = 0; i < n; i++) {
      v = i < a ? .5 - .5 * Math.cos(Math.PI * i / a) : sus + (1 - sus) * (q *= kd);
      if (i >= off) { r *= kr; v *= r * Math.min(1, (n - i) / (n - off) * 3); }
      e[i] = v; if (v > top) top = v;
    }
    e.top = top; return e;
  }
  /* Fade for things that ring on their own: does nothing until the key is let go. */
  function letGo(b, x, rel) {
    var off = Math.round(x.seconds * x.sr), k = Math.exp(-6.9 / (rel * x.sr)), r = 1, i;
    for (i = off; i < b.length; i++) b[i] *= (r *= k);
    return b;
  }
  function tailOff(b, sr, sec) { var z = Math.min(b.length, Math.round(sec * sr)), i, n = b.length; for (i = 0; i < z; i++) b[n - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / z); return b; }

  /* One cycle of a wave made from its overtones, so nothing folds back as harsh noise.
     coef(k) gives the strength of overtone k: a number, or [sine, cosine]. */
  var saved = {};
  function table(count, coef, key) {
    var H = Math.max(1, Math.floor(count)), N, t, k, i, c, s0, s1, c0, c1, w, m, v, u;
    if (key) { if (H > 8) H = Math.floor(Math.pow(2, Math.floor(Math.log2(H) * 4) / 4)); key += '|' + H; if (saved[key]) return saved[key]; }
    N = H > 200 ? 4096 : H > 40 ? 2048 : 1024; t = new Float32Array(N + 1);
    for (k = 1; k <= H; k++) {
      c = coef(k); if (typeof c === 'number') c = [c, 0]; if (!c[0] && !c[1]) continue;
      w = TAU * k / N; m = 2 * Math.cos(w); s0 = -Math.sin(w); s1 = 0; c0 = Math.cos(w); c1 = 1;
      for (i = 0; i < N; i++) { t[i] += c[0] * s1 + c[1] * c1; v = m * s1 - s0; s0 = s1; s1 = v; u = m * c1 - c0; c0 = c1; c1 = u; }
    }
    t[N] = t[0]; if (key) saved[key] = t; return t;
  }
  function room4(x, mul) { return Math.min(15500, x.sr * .42) / (x.hz * (mul || 1)); } /* how many overtones fit */
  function sawTable(x, mul) { return table(room4(x, mul), function (k) { return .64 / k; }, 'saw'); }
  function pulseTable(x, w, mul) { return table(room4(x, mul), function (k) { return [0, 1.27 * Math.sin(Math.PI * k * w) / k]; }, 'pulse' + w); }
  function sineTable() { return table(1, function () { return 1; }, 'sine'); }
  function triTable(x, mul) { return table(room4(x, mul), function (k) { return k & 1 ? [0, .81 / (k * k)] : 0; }, 'tri'); }
  /* A wave drawn as flat steps, like old game chips. */
  function stepTable(x, steps, key) {
    var S = steps.length;
    return table(room4(x), function (k) {
      var a = 0, b = 0, j, p = TAU * k / S;
      for (j = 0; j < S; j++) { a += steps[j] * (Math.cos(p * j) - Math.cos(p * (j + 1))); b += steps[j] * (Math.sin(p * (j + 1)) - Math.sin(p * j)); }
      return [a / (Math.PI * k), b / (Math.PI * k)];
    }, key);
  }
  /* Plays waves together into left and right. Each voice: {t table, m times the pitch, c cents, g gain, pan, vib cents, rate, late (vibrato delay),
     drift cents, am (slow level change 0 to 1), amRate}. bend(seconds) adds cents to all. */
  function play(x, n, voices, bend) {
    var L = D.buffer(n), R = D.buffer(n), sr = x.sr, B = 64, nb = Math.ceil(n / B) + 1, bends = null, k;
    if (bend) { bends = new Float32Array(nb); for (k = 0; k < nb; k++) bends[k] = bend(k * B / sr); }
    voices.forEach(function (v) {
      var t = v.t, N = t.length - 1, hz = x.hz * (v.m || 1), p = (v.ph === undefined ? x.rnd() : v.ph) * N, a = ((v.pan || 0) + 1) * Math.PI / 4, gl = Math.cos(a) * 1.414 * v.g, gr = Math.sin(a) * 1.414 * v.g, dr = v.drift ? D.drift(nb, sr / B, 3.5, x.rnd) : null, am = v.am ? D.drift(nb, sr / B, v.amRate || 1, x.rnd) : null,
        lfo = x.rnd() * (v.vib ? .15 : 1), late = v.late || 0, j, i, end, ce, inc, sec, g0 = 1, g1 = 1, gg, dg, q, f, y;
      if (hz * 1 > sr * .45 || !v.g) return;
      if (am) g1 = 1 - v.am + v.am * am[0];
      for (j = 0; j * B < n; j++) {
        sec = j * B / sr; ce = (v.c || 0) + (bends ? bends[j] : 0) + (dr ? (dr[j] - .5) * 2 * v.drift : 0);
        if (v.vib) ce += v.vib * Math.sin(TAU * (lfo + sec * v.rate)) * (late ? SL.clamp((sec - late * .5) / late, 0, 1) : 1);
        inc = hz * Math.pow(2, ce / 1200) / sr * N; end = Math.min(n, (j + 1) * B);
        g0 = g1; if (am) g1 = 1 - v.am + v.am * am[j]; gg = g0; dg = (g1 - g0) / B;
        for (i = j * B; i < end; i++) { q = p | 0; f = p - q; y = (t[q] + (t[q + 1] - t[q]) * f) * gg; L[i] += y * gl; R[i] += y * gr; gg += dg; p += inc; while (p >= N) p -= N; }
      }
    });
    return [L, R];
  }
  /* Several players of the same wave, spread in tuning and from left to right. */
  function crowd(x, t, count, cents, wide, more) {
    var out = [], i, u, v, k, off = 0;
    for (i = 0; i < count; i++) { u = count > 1 ? i / (count - 1) * 2 - 1 : 0; v = { t: t, c: u * cents + (count > 2 ? (x.rnd() - .5) * cents * .3 : 0), g: (count & 1 && !u ? (count < 4 ? 2.4 : 1.7) : 1) / Math.sqrt(count), pan: (i & 1 ? 1 : -1) * Math.abs(u) * wide }; for (k in more) v[k] = more[k]; if (v.rate) v.rate *= .92 + x.rnd() * .16; off += v.c / count; out.push(v); }
    out.forEach(function (q) { q.c -= off; }); /* the group as a whole stays in tune */
    return out;
  }
  function both(chs, fn) { chs.forEach(fn); return chs; }
  function low(chs, sr, cut, q, twice) { return both(chs, function (b) { D.filter(b, sr, 'low', cut, q); if (twice) D.filter(b, sr, 'low', cut, .6); }); }
  function shape(chs, e) { return both(chs, function (b) { D.multiply(b, e); }); }
  function addTo(chs, b, g) { return both(chs, function (c) { D.mix(c, b, 0, g); }); }
  /* Noise through a filter, as long as n. */
  function air(x, n, type, cut, q, color) { return D.filter(D.noise(n, x.rnd, color), x.sr, type, cut, q); }
  /* Changes speed over time: rate(seconds) in cents. Used for slides and bends on struck strings. */
  function bendTape(b, sr, cents) {
    var n = b.length, o = D.buffer(n), p = 0, r = 1, i, k, f, a, c, d, e;
    for (i = 0; i < n; i++) { if ((i & 31) === 0) r = Math.pow(2, cents(i / sr) / 1200); k = p | 0; f = p - k; if (k + 2 >= n) break; a = k ? b[k - 1] : 0; c = b[k]; d = b[k + 1]; e = b[k + 2]; o[i] = c + .5 * f * (d - a + f * (2 * a - 5 * c + 4 * d - e + f * (3 * (c - d) + e - a))); p += r; }
    return o;
  }
  /* Adds the ring of a wooden or metal body: list of [Hz, sharpness, gain]. */
  function body(b, sr, list, amount) {
    var dry = b.slice(); if (!(amount > 0)) return b;
    list.forEach(function (m) { var c = D.filter(dry.slice(), sr, 'band', m[0], m[1]), i, g = m[2] * amount; for (i = 0; i < b.length; i++) b[i] += c[i] * g; });
    return b;
  }

  /* Plucked string: a pulse runs round a delay line the length of one wave and loses a little each lap.
     The delay of the damping filter is worked out and taken off, and a small all-pass filter tunes the last fraction of a sample.
     o: {t60 seconds to silence, high (same for the treble), pos where it is plucked 0 to .5, bright Hz, noise 0 to 1, rel seconds after let go} */
  function string(x, n, hz, o) {
    var sr = x.sr, P = sr / hz, w = TAU / P, hx = Math.min(TAU * Math.max(3500, hz * 4) / sr, 2.6), out = D.buffer(n), lo = 0, hi = .97, a, k, want, g, delay, len, frac, c, line, p = 0, lp = 0, z = 0, i, y, u, off = Math.round(x.seconds * sr), g2;
    function mag(a, w) { return (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a); }
    want = Math.pow(10, -3 / hz * (1 / Math.min(o.high, o.t60 * .98) - 1 / o.t60));
    for (k = 0; k < 24; k++) { a = (lo + hi) / 2; if (mag(a, hx) / mag(a, w) > want) lo = a; else hi = a; }
    g = Math.min(.99995, Math.pow(10, -3 / hz / o.t60) / mag(a, w)); g2 = g * Math.pow(10, -3 / hz / Math.max(.02, o.rel || 9));
    delay = P - Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
    len = Math.max(2, Math.floor(delay - .4)); frac = delay - len; c = Math.sin((1 - frac) * w / 2) / Math.sin((1 + frac) * w / 2);
    line = new Float64Array(len);
    /* the pluck: a short push, and its opposite a little later, which removes some overtones just like a real finger position */
    var wide = SL.clamp(sr / Math.min(o.bright, 14000) * .7, 1.5, P * .45), gap = (o.pos || .2) * P, m = Math.ceil(gap + wide) + 1, nm = Math.ceil(P * 1.5), ex = D.buffer(Math.max(m, nm)), s = 0, kk = 1 - Math.exp(-TAU * o.bright / sr);
    for (i = 0; i < m; i++) { u = i / wide; if (u < 1) ex[i] += .5 - .5 * Math.cos(TAU * u); u = (i - gap) / wide; if (u > 0 && u < 1) ex[i] -= .5 - .5 * Math.cos(TAU * u); }
    if (o.noise) for (i = 0; i < nm; i++) ex[i] += (x.rnd() - .5) * o.noise * Math.sin(Math.PI * i / nm) * 1.2;
    for (i = 0; i < ex.length; i++) { s += (ex[i] - s) * kk; ex[i] = s; }
    for (i = 0; i < n; i++) {
      y = line[p]; lp = (1 - a) * y * (i < off ? g : g2) + a * lp; u = c * lp + z; z = lp - c * u;
      if (i < ex.length) u += ex[i];
      line[p] = u; out[i] = u; if (++p >= len) p = 0;
    }
    return out;
  }
  /* Two strings slightly apart, which gives the slow shimmer real strings have. */
  function pair(x, n, o, cents, share) {
    var b = string(x, n, x.hz, o), k, q = {}; for (k in o) q[k] = o[k]; q.t60 *= 1.35; q.pos = (o.pos || .2) * 1.12;
    return D.mix(b, string(x, n, x.hz * Math.pow(2, cents / 1200), q), 0, share || .5);
  }
  /* Two tiny echoes that keep every tone at the same level but blur the hard edge of the string, as a wooden box does. */
  function smear(b, sr, g) {
    [.0031, .0019, .00083].forEach(function (sec) { var L = Math.round(sec * sr), z = new Float32Array(L), p = 0, i, y, q; for (i = 0; i < b.length; i++) { q = z[p]; y = q - g * b[i]; z[p] = b[i] + g * y; b[i] = y; if (++p >= L) p = 0; } });
    return b;
  }
  /* Adds a knock, click or bed of noise at a level measured against the note: amount 1 is as tall as the note's own peak. */
  function lay(chs, h, amount, at) {
    var list = Array.isArray(chs) ? chs : [chs], g; if (!(amount > 0)) return chs;
    g = amount * D.peak(list) / Math.max(1e-6, D.peak([h])); list.forEach(function (c) { D.mix(c, h, at || 0, g); }); return chs;
  }
  function ticks(x, sec, type, cut, q) { return D.multiply(air(x, x.n(sec), type, cut, q), D.decay(x.n(sec), x.sr, sec * .9, .0006)); }

  /* ---- keys ---- */
  SL.instrument({
    id: 'piano', name: 'Piano', group: 'Keys', tip: 'A grand piano with hammers and ringing strings',
    settings: { bright: pct('Hammer hardness', 'Soft felt, or hard and bright', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), knock: pct('Hammer knock', 'The wooden thump at the start of each note', .35), worn: pct('Old tuning', 'From freshly tuned to an old saloon piano', .08) },
    note: function (s, x) {
      var t60 = SL.clamp(10 * Math.pow(2, (40 - x.midi) / 24) * (.35 + s.ring * 1.3), .35, 11), rel = .16 + s.ring * .5 + Math.max(0, 60 - x.midi) * .006, n = x.n(Math.min(x.seconds + rel, t60 * 1.05, 9)), A = [], B = [], k, f, a, d, stiff = .00012 * Math.pow(2, Math.abs(x.midi - 45) / 11), f0 = x.hz / Math.sqrt(1 + stiff),
        edge = 260 + x.hz * (.7 + s.bright) + 4200 * Math.pow(x.vel, 1.4) * (.12 + s.bright * 1.3), cents = .5 + s.worn * 16, up = Math.pow(2, cents / 1200), L, R, i, l, r, e, kr, off, knock;
      for (k = 1; k < 64; k++) {
        f = k * f0 * Math.sqrt(1 + stiff * k * k); if (f > 12000 || f > x.sr * .45) break;
        a = (Math.abs(Math.sin(k * Math.PI / 8.4)) + .06) * Math.exp(-f / edge) * Math.pow(k, -.35) * f / (f + 90) / (1 + Math.pow(f / 8500, 4)) * (.8 + .4 * x.rnd()); if (a < .0006) continue;
        d = t60 / (1 + .16 * (k - 1) + f / 5000);
        A.push({ f: f, a: a, d: d * .62 }); if (k < 20) B.push({ f: f * up, a: a * .42, d: d * 1.25 });
      }
      L = D.modes(n, x.sr, A); R = D.modes(n, x.sr, B);
      knock = air(x, x.n(.16), 'low', 170 + x.hz * .25, .9); D.multiply(knock, D.decay(knock.length, x.sr, .13, .001));
      D.mix(knock, ticks(x, .035, 'band', 1300 + x.hz, 1), 0, .3 + s.bright * .5);
      off = Math.round(x.seconds * x.sr); kr = Math.exp(-6.9 / (rel * x.sr)); r = 1;
      for (i = 0; i < n; i++) { e = 1 - Math.exp(-i / (x.sr * (.0004 + (1 - x.vel * s.bright) * .0011))); if (i > 600) e = 1; if (i >= off) r *= kr; l = L[i]; k = R[i]; L[i] = (l + k * .55) * e * r; R[i] = (l * .82 + k) * e * r; }
      lay([L, R], knock, s.knock * (.3 + x.vel * .7) * .7);
      return done([tailOff(L, x.sr, .03), tailOff(R, x.sr, .03)], x);
    },
  });
  SL.instrument({
    id: 'organ', name: 'Organ', group: 'Keys', tip: 'A club organ with a spinning speaker, or church pipes',
    settings: { kind: pick('Organ type', 'Electric club organ or big church pipes', 'club', [['club', 'Club'], ['church', 'Church']]), full: pct('Fullness', 'Pulls out more of the high pipes', .45), deep: pct('Deep pipes', 'Adds notes an octave below', .4), spin: pct('Spin', 'Speed and depth of the turning speaker', .45), grit: pct('Grit', 'Pushes the sound until it growls', .12) },
    note: function (s, x) {
      var church = s.kind === 'church', f = s.full * (.75 + x.vel * .25), bars = church ? { 1: s.deep * .8, 2: 1, 4: .25 + f * .7, 6: f * .35, 8: f * .6, 12: f * .4, 16: f * .35, 3: s.deep * .2, 10: f * .15 } : { 1: s.deep, 2: 1, 3: .3 + s.deep * .5, 4: .15 + f * .8, 6: f * .7, 8: f * .75, 10: f * .3, 12: f * .35, 16: f * .55 }, t = table(Math.min(16, room4(x, .5)), function (k) { return bars[k] || 0; }), e = hold(x, church ? .05 : .004, 1, 1, church ? .4 : .07), rate = .8 + s.spin * 6, depth = s.spin * 9, chs, i, n = e.length, w, c;
      chs = play(x, n, church ? [{ t: t, m: .5, c: -3 - s.spin * 4, g: .6, pan: -.6 }, { t: t, m: .5, c: 3 + s.spin * 4, g: .6, pan: .6 }, { t: t, m: .5, g: .6 }] : [{ t: t, m: .5, g: 1, vib: depth, rate: rate, ph: 0 }]);
      if (!church) for (i = 0; i < n; i++) { w = Math.sin(TAU * rate * i / x.sr); chs[0][i] *= 1 + w * .3 * s.spin; chs[1][i] *= 1 - w * .3 * s.spin; }
      if (s.grit) both(chs, function (b) { D.gain(b, .4); D.drive(b, s.grit * s.grit * .8 * (.4 + x.vel * .6)); D.filter(b, x.sr, 'low', 5500, .6); });
      shape(chs, e);
      c = church ? D.gain(D.multiply(air(x, x.n(.12), 'band', x.hz * 3, 2), D.decay(x.n(.12), x.sr, .1, .02)), .8) : ticks(x, .012, 'high', 1800, .7);
      lay(chs, c, (church ? .2 : .35) * (.3 + x.vel * .7));
      return done(chs, x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'harpsichord', name: 'Harpsichord', group: 'Keys', tip: 'Bright old keyboard with plucked metal strings',
    settings: { bright: pct('Brightness', 'Warm wood, or sharp and glittering', .55), octave: pct('Octave string', 'Adds a second string one octave up', .4), ring: pct('Ring out', 'How long notes keep sounding', .5), click: pct('Key click', 'The small wooden clicks of the keys', .4) },
    note: function (s, x) {
      var t = ringTime(x, 3.2, 26) * (.35 + s.ring * 1.3), rel = .1 + s.ring * .25, n = x.n(Math.min(x.seconds + rel, t)), o = { t60: t, high: t * (.12 + s.bright * .4), pos: .13, bright: expo(s.bright, 1800, 13000) * (.6 + x.vel * .4), noise: .15, rel: rel }, b = pair(x, n, o, .7, .4), off = Math.round(x.seconds * x.sr);
      if (s.octave && x.hz < 3500) D.mix(b, string(x, n, x.hz * 2.001, o), 0, s.octave * .7);
      smear(D.filter(b, x.sr, 'high', 80, .7), x.sr, .55); body(b, x.sr, [[240, 3, .5], [520, 3, .4], [1500, 1.5, .5]], .8);
      lay(b, ticks(x, .018, 'band', 2600, 1), s.click * .8); if (off + 900 < n) lay(b, ticks(x, .022, 'band', 1500, 1.4), s.click * .2, off);
      return done(tailOff(b, x.sr, .02), x);
    },
  });
  SL.instrument({
    id: 'clav', name: 'Clav', group: 'Keys', tip: 'Funky electric keyboard with a rubbery snap',
    settings: { bright: pct('Bite', 'Round and dull, or sharp and nasal', .55), wah: pct('Wah', 'A filter that says wow on every note', .3), mute: pct('Mute', 'Shorter, tighter notes', .3), grit: pct('Grit', 'Pushes the sound until it growls', .2) },
    note: function (s, x) {
      var t = ringTime(x, 2.6, 28) * (1.2 - s.mute * 1.05), rel = .06, n = x.n(Math.min(x.seconds + rel, t)), b = string(x, n, x.hz, { t60: t, high: t * .3, pos: .09 + (1 - s.bright) * .2, bright: expo(s.bright, 1200, 9000) * (.45 + x.vel * .55), noise: .1, rel: rel }), P = x.sr / x.hz * .23, o = b.slice(), i, k, f, d = s.wah;
      for (i = Math.ceil(P) + 1; i < n; i++) { k = i - P; f = k - Math.floor(k); k = Math.floor(k); b[i] = o[i] - .75 * (o[k] + (o[k + 1] - o[k]) * f); }
      if (d) { var wet = D.filter(b.slice(), x.sr, 'band', function (q) { return expo(Math.min(1, .15 + x.vel * .75 * Math.exp(-q * 7) * Math.min(1, q / .02)), 350, 3200); }, 2.5); for (i = 0; i < n; i++) b[i] = b[i] * (1 - d * .8) + wet[i] * d * 3; }
      if (s.grit) { D.gain(b, .5 / Math.max(.05, D.peak([b]))); D.drive(b, s.grit * .5 * (.4 + x.vel * .6)); }
      lay(b, ticks(x, .008, 'high', 2000, .7), .15 + s.bright * .25);
      return done(tailOff(b, x.sr, .02), x);
    },
  });

  /* ---- mallets: bars and bells, each a short list of ringing tones ---- */
  function struck(x, list, sec, hard, cents) {
    var n = x.n(Math.min(4, sec)), m = [], up = Math.pow(2, (cents || 0) / 1200);
    list.forEach(function (q) { var f = x.hz * q[0]; m.push({ f: f, a: q[1], d: Math.min(4, sec * q[2]) }); if (cents && q[1] > .08) m.push({ f: f * up, a: q[1] * .5, d: Math.min(4, sec * q[2]) }); });
    var b = D.modes(n, x.sr, m); if (hard < 6000) D.filter(b, x.sr, 'low', hard, .6);
    return tailOff(b, x.sr, Math.min(.4, sec * .25));
  }
  SL.instrument({
    id: 'music-box', name: 'Music box', group: 'Mallets', tip: 'Tiny metal teeth plucked by a turning drum',
    settings: { sparkle: pct('Sparkle', 'Adds high glassy ringing', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), tick: pct('Clockwork', 'Small ticks from the machinery', .3), worn: pct('Worn out', 'Old and slightly off pitch', .15) },
    note: function (s, x) {
      var sec = ringTime(x, 3.2, 30) * (.3 + s.ring * 1.1), k = s.sparkle * (.4 + x.vel * .8), b = struck(x, [[1, 1, 1], [2.003, .12 + k * .12, .6], [3.01, .05, .4], [6.27, k * .3, .28], [11.2, k * .14, .12], [17.55, k * .08, .07]], sec, 1500 + x.hz * 3 + s.sparkle * 5000, .6 + s.worn * 9), off = (x.rnd() - .5) * s.worn * 22, ph = x.rnd() * 6;
      if (s.worn) b = bendTape(b, x.sr, function (t) { return off * .4 + s.worn * 9 * Math.sin(ph + t * 4.4); });
      lay(b, ticks(x, .012, 'band', 4200, 2), s.tick * .7); lay(b, ticks(x, .03, 'band', 900, 3), s.tick * .45); if (b.length > x.n(.4)) lay(b, ticks(x, .014, 'band', 3300, 2.5), s.tick * .12, x.n(.17));
      return done(b, x);
    },
  });
  SL.instrument({
    id: 'bells', name: 'Bells', group: 'Mallets', tip: 'From small bright bells to a big tower bell',
    settings: { size: pct('Bell size', 'Small and clear, or huge with a deep hum', .3), bright: pct('Brightness', 'Struck with wood, or with metal', .5), ring: pct('Ring out', 'How long notes keep sounding', .6), beat: pct('Shimmer', 'Slow beating as the bell rings', .35) },
    note: function (s, x) {
      var z = s.size, v = 1 - z, h = (.25 + s.bright) * (.35 + x.vel * .75), sec = ringTime(x, 4.6, 34) * (.3 + s.ring);
      return done(struck(x, [[.5, z * .55, 1.3], [1, 1, 1], [1.19, z * .42, .7], [1.5, z * .3, .6], [2, .16 + z * .4, .65], [2.52, z * .22 * h, .4], [2.76, v * .5 * h, .5], [3.01, z * .25 * h, .35], [4.17, z * .25 * h, .25], [5.4, .32 * h, .26], [6.8, z * .15 * h, .16], [8.93, .2 * h, .13], [13.3, .1 * h, .07]], sec, 900 + x.hz * 2 + expo(s.bright, 800, 9000), .4 + s.beat * 5), x, .15);
    },
  });
  SL.instrument({
    id: 'marimba', name: 'Marimba', group: 'Mallets', tip: 'Warm wooden bars, or metal ones that shimmer',
    settings: { hard: pct('Mallet hardness', 'Soft yarn, or hard and clicky', .4), metal: pct('Metal bars', 'Turns the wooden bars into long ringing metal ones', 0), ring: pct('Ring out', 'How long notes keep sounding', .5), wobble: pct('Tremolo', 'The level gently pulses up and down', 0) },
    note: function (s, x) {
      var m = s.metal, h = (.15 + s.hard) * (.3 + x.vel), sec = SL.lerp(ringTime(x, 1.5, 20), ringTime(x, 4.5, 30), m) * (.35 + s.ring * 1.3), b = struck(x, [[1, 1, 1], [3.98, .32 * h + m * .1, .3 + m * .3], [9.9, .22 * h, .1 + m * .1], [17, .1 * h, .05]], sec, 700 + x.hz * 2.2 + expo(s.hard, 500, 9000) * x.vel, m * 1.2), n = b.length, i;
      lay(b, ticks(x, .025, 'band', 700 + s.hard * 1600, 1.2), (.15 + s.hard * .5) * (1 - m * .7) * (.4 + x.vel * .6));
      if (s.wobble) for (i = 0; i < n; i++) b[i] *= 1 - s.wobble * .45 * (1 - Math.cos(TAU * 5.4 * i / x.sr));
      return done(b, x);
    },
  });
  SL.instrument({
    id: 'kalimba', name: 'Kalimba', group: 'Mallets', tip: 'Metal tongues on a wooden box, played with thumbs',
    settings: { bright: pct('Brightness', 'Played with skin, or with a nail', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), buzz: pct('Buzz', 'Loose rings rattling on the metal', .1), wobble: pct('Wobble', 'A hand opening and closing the sound hole', .15) },
    note: function (s, x) {
      var h = (.2 + s.bright) * (.3 + x.vel), sec = ringTime(x, 2.6, 26) * (.35 + s.ring * 1.2), b = struck(x, [[1, 1, 1], [2.01, .1, .4], [5.42, .26 * h, .16], [6.1, .16 * h, .12], [14.2, .1 * h, .05]], sec, 800 + x.hz * 2 + 7000 * x.vel * (.4 + s.bright), .5), n = b.length, i, t, r;
      if (s.buzz) for (i = 0; i < n; i++) { t = b[i]; r = Math.max(0, Math.abs(t) - .18) * Math.exp(-i / x.sr * 3); b[i] += (x.rnd() - .5) * r * s.buzz * x.vel * 3 + (t > .3 ? (t - .3) * s.buzz : 0); }
      D.mix(b, D.modes(x.n(.12), x.sr, [{ f: 190, a: .5, d: .09 }, { f: 410, a: .3, d: .05 }]), 0, .55 * (.5 + x.vel * .5)); lay(b, ticks(x, .01, 'band', 3000, 1), .1 + s.bright * .4);
      if (s.wobble) for (i = 0; i < n; i++) b[i] *= 1 - s.wobble * .4 * (1 - Math.cos(TAU * 4.6 * i / x.sr));
      return done(b, x);
    },
  });

  /* ---- plucked ---- */
  SL.instrument({
    id: 'pluck', name: 'Synth pluck', group: 'Plucked', tip: 'Short electronic notes that open and snap shut',
    settings: { bright: pct('Brightness', 'How far each note opens up', .5), length: pct('Length', 'A tiny blip, or a longer fall', .4), wide: pct('Width', 'One thin voice, or many spread out', .4), snap: pct('Snap', 'A sharp tick at the start', .3) },
    note: function (s, x) {
      var len = expo(s.length, .12, 1.8), rel = Math.min(.5, .08 + len * .4), n = x.n(Math.min(x.seconds + rel, len * 2.2 + .05)), chs = play(x, n, crowd(x, sawTable(x), 3, 2 + s.wide * 18, s.wide).concat([{ t: pulseTable(x, .5), g: .35 }])), base = x.hz * 1.1 + 90, top = expo(s.bright, 700, 11000) * (.35 + x.vel * .65) + x.hz * 2, i, e, k = 1 / (len * .16 + .01);
      low(chs, x.sr, function (t) { return base + (top - base) * Math.exp(-t * k); }, 1 + s.snap * 1.8, true);
      e = D.decay(n, x.sr, len * 2.1, .0015); chs.forEach(function (b) { D.multiply(b, e); letGo(b, x, rel); tailOff(b, x.sr, .02); });
      lay(chs, ticks(x, .006, 'high', 2500, .7), s.snap * .5);
      return done(chs, x);
    },
  });
  SL.instrument({
    id: 'guitar', name: 'Guitar', group: 'Plucked', tip: 'Acoustic guitar, from soft nylon to bright steel',
    settings: { steel: pct('Steel strings', 'Soft nylon, or bright steel', .4), ring: pct('Ring out', 'How long notes keep sounding', .5), body: pct('Body', 'How much the wooden box booms', .5), mute: pct('Palm mute', 'A hand resting on the strings', 0), noise: pct('Finger noise', 'Scratch of the finger or pick', .3) },
    note: function (s, x) {
      var t = ringTime(x, 4.2, 24) * (.35 + s.ring * 1.3) * Math.pow(.09, s.mute), rel = .12 + s.ring * .2, n = x.n(Math.min(x.seconds + rel, t * 1.02 + .03)), b = pair(x, n, { t60: t, high: t * (.05 + s.steel * .28) * (1 - s.mute * .6), pos: .19, bright: expo(s.steel, 900, 8000) * (.35 + x.vel * .65) * (1 - s.mute * .6) + x.hz * .6, noise: .1 + s.noise * .35, rel: rel }, .9, .45);
      smear(b, x.sr, .5); body(b, x.sr, [[104, 7, 1.1], [205, 6, .9], [410, 4, .5], [2600, 1.2, .5 * s.steel]], s.body * 3); D.filter(b, x.sr, 'high', 55, .7);
      lay(b, D.modes(x.n(.12), x.sr, [{ f: 118, a: 1, d: .1 }, { f: 220, a: .6, d: .06 }]), s.body * .4 * (.3 + x.vel * .7)); lay(b, ticks(x, .035, 'band', 1800 + s.steel * 2200, .9), s.noise * .5 * (.3 + x.vel * .7));
      return done(tailOff(b, x.sr, .02), x);
    },
  });
  SL.instrument({
    id: 'harp', name: 'Harp', group: 'Plucked', tip: 'Soft plucked strings that ring on',
    settings: { bright: pct('Brightness', 'Played with the fingertip, or with the nail', .4), ring: pct('Ring out', 'How long notes keep sounding', .6), body: pct('Body', 'How much the wooden body adds', .5), halo: pct('Halo', 'Other strings humming along', .25) },
    note: function (s, x) {
      var t = ringTime(x, 5.5, 24) * (.3 + s.ring), rel = .3 + s.ring * 1.6, n = x.n(Math.min(x.seconds + rel, t, 6)), b = pair(x, n, { t60: t, high: t * (.05 + s.bright * .16), pos: .42, bright: expo(s.bright, 500, 4500) * (.4 + x.vel * .6) + x.hz, noise: .05, rel: rel }, .6, .4), h;
      if (s.halo) { h = string(x, n, x.hz * 2, { t60: t, high: t * .1, pos: .3, bright: 1500, rel: rel * 1.5 }); if (x.hz * 1.5 < 4000) D.mix(h, string(x, n, x.hz * 1.4983, { t60: t, high: t * .1, pos: .3, bright: 900, rel: rel * 1.5 }), 0, .6); D.multiply(h, D.points(n, x.sr, [[0, 0], [.35, 1]])); D.mix(b, h, 0, s.halo * .55); }
      smear(b, x.sr, .45); body(b, x.sr, [[160, 3, .7], [340, 3, .6], [780, 2, .4]], s.body * 3); lay(b, ticks(x, .025, 'low', 700, .7), .12 + s.body * .2);
      return done(tailOff(b, x.sr, .08), x);
    },
  });
  SL.instrument({
    id: 'koto', name: 'Koto', group: 'Plucked', tip: 'Long wooden zither with a sharp pick and bending notes',
    settings: { bright: pct('Brightness', 'Soft finger, or hard ivory pick', .55), bend: pct('Bend', 'The note starts sharp and settles down', .25), wobble: pct('Wobble', 'Pressing the string behind the bridge', .15), ring: pct('Ring out', 'How long notes keep sounding', .5), body: pct('Body', 'How much the hollow wood adds', .5) },
    note: function (s, x) {
      var t = ringTime(x, 3, 24) * (.35 + s.ring * 1.3), rel = .2 + s.ring * .5, n = x.n(Math.min(x.seconds + rel, t)), b = pair(x, n, { t60: t, high: t * (.08 + s.bright * .22), pos: .08, bright: expo(s.bright, 1300, 9500) * (.4 + x.vel * .6), noise: .3, rel: rel }, .8, .35), B = s.bend * (.4 + x.vel * .6) * 130;
      if (B || s.wobble) b = bendTape(b, x.sr, function (q) { return B * Math.exp(-q * 14) + s.wobble * 45 * Math.sin(TAU * 5.2 * q) * SL.clamp((q - .18) / .25, 0, 1); });
      smear(D.filter(b, x.sr, 'high', 70, .7), x.sr, .5); body(b, x.sr, [[290, 5, .8], [620, 4, .8], [1350, 3, .5]], s.body * 3);
      lay(b, ticks(x, .02, 'band', 3400, .8), .12 + s.bright * .4 * x.vel);
      return done(tailOff(b, x.sr, .03), x);
    },
  });

  /* ---- bass ---- */
  SL.instrument({
    id: 'bass-round', name: 'Round bass', group: 'Bass', tip: 'Smooth and deep, sits under everything',
    settings: { warm: pct('Warmth', 'Adds soft overtones so small speakers can hear it', .4), punch: pct('Punch', 'A firm push at the start', .35), fade: pct('Fade', 'Holds steady, or dies away', .3), grit: pct('Grit', 'Pushes the sound until it growls', .1) },
    note: function (s, x) {
      var w = (.25 + s.warm * .9) * (.6 + x.vel * .4), e = hold(x, .005, .25 + (1 - s.fade) * 3, 1 - s.fade * .85, .09), t = table(Math.min(8, room4(x)), function (k) { return k === 1 ? 1 : w * Math.pow(k, -1.7); }), b = play(x, e.length, [{ t: t, g: .7, ph: 0 }], function (q) { return s.punch * 1500 * Math.exp(-q * 55); })[0];
      if (s.grit) D.drive(b, s.grit * .35 * (.4 + x.vel * .6));
      D.multiply(b, e); lay(b, ticks(x, .014, 'low', 1400, .7), s.punch * .6 * x.vel);
      return done(b, x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'bass-synth', name: 'Synth bass', group: 'Bass', tip: 'Fat electronic bass with an opening filter',
    settings: { bright: pct('Brightness', 'Dark and round, or buzzing and open', .4), punch: pct('Punch', 'How much each note opens at the start', .5), thick: pct('Thickness', 'One voice, or several slightly apart', .35), sub: pct('Deep layer', 'A pure tone one octave below', .4), grit: pct('Grit', 'Pushes the sound until it growls', .15) },
    note: function (s, x) {
      var e = hold(x, .003, .5, .75, .08), n = e.length, saw = sawTable(x), chs = play(x, n, [{ t: saw, g: .6, ph: 0 }, { t: saw, g: .55 * (.3 + s.thick), c: 3 + s.thick * 14, pan: .5 * s.thick, ph: .37 }, { t: saw, g: .55 * (.3 + s.thick), c: -3 - s.thick * 14, pan: -.5 * s.thick, ph: .71 }]), base = expo(s.bright, 130, 5000) * (.5 + x.vel * .5) + x.hz * .8, up = s.punch * 3 * (.4 + x.vel * .6);
      low(chs, x.sr, function (t) { return base * Math.pow(2, up * Math.exp(-t * 9)); }, 1.3, true);
      if (s.sub) addTo(chs, play(x, n, [{ t: sineTable(), m: .5, g: 1, ph: 0 }])[0], s.sub * .6);
      if (s.grit) both(chs, function (b) { D.drive(b, s.grit * .4 * (.4 + x.vel * .6)); });
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'bass-acid', name: 'Acid bass', group: 'Bass', tip: 'Squelchy bass whose filter chirps on every note',
    settings: { wave: pick('Wave', 'The raw sound before the filter', 'saw', [['saw', 'Buzzy'], ['square', 'Hollow']]), squelch: pct('Squelch', 'How much the filter rings and whistles', .65), bright: pct('Brightness', 'Where the filter rests', .3), sweep: pct('Sweep', 'How far the filter jumps on each note', .55), length: pct('Length', 'How quickly the filter falls back', .4), grit: pct('Grit', 'Pushes the sound until it screams', .3) },
    note: function (s, x) {
      var e = hold(x, .002, 1.2, .55, .05), n = e.length, b = play(x, n, [{ t: s.wave === 'saw' ? sawTable(x) : pulseTable(x, .5), g: .5, ph: 0 }])[0], base = expo(s.bright, 110, 2200) + x.hz * .5, oct = s.sweep * 5 * (.35 + x.vel * .65), k = 3.2 / expo(s.length, .06, .9), Q = .9 + s.squelch * s.squelch * 15 * (.55 + x.vel * .45), f = function (t) { return Math.min(9000, base * Math.pow(2, oct * Math.exp(-t * k))); };
      D.filter(b, x.sr, 'low', f, Q); D.filter(b, x.sr, 'low', function (t) { return f(t) * 1.25; }, .9);
      D.gain(b, 1 / (1 + s.squelch * 1.6)); D.multiply(b, e); D.drive(b, .05 + s.grit * .7);
      D.multiply(b, hold(x, .001, 1, 1, .05));
      return done(b, x, .16, 1);
    },
  });
  function nesTriangle() { var o = [], i; for (i = 0; i < 32; i++) o.push(((i < 16 ? i : 31 - i) - 7.5) / 7.5); return o; }
  function frames(b, sr, level) { /* old chips change volume 60 times a second in 15 steps */
    var i, v = 0, to = 0, k = 1 - Math.exp(-1 / (sr * .0011)), f = sr / 60;
    for (i = 0; i < b.length; i++) { if (i % Math.round(f) === 0) to = Math.round(SL.clamp(level(i / sr), 0, 1) * 15) / 15; v += (to - v) * k; b[i] *= v; } return b;
  }
  SL.instrument({
    id: 'bass-chip', name: 'Chip bass', group: 'Bass', tip: 'Old game console bass',
    settings: { wave: pick('Wave', 'Which old sound channel plays', 'triangle', [['triangle', 'Soft'], ['square', 'Hollow'], ['thin', 'Thin']]), drop: pct('Drop in', 'The note falls quickly into place', .15), fade: pct('Fade', 'Holds steady, or steps down in volume', .2), crunch: pct('Crunch', 'Rougher, like a worn out speaker', .1) },
    note: function (s, x) {
      var n = x.n(x.seconds + .07), t = s.wave === 'triangle' ? stepTable(x, nesTriangle(), 'nes') : pulseTable(x, s.wave === 'thin' ? .125 : .5), b = play(x, n, [{ t: t, g: .7, ph: 0 }], function (q) { return s.drop * 2400 * Math.max(0, 1 - q / .06); })[0];
      if (s.crunch) { D.crush(b, 8 - s.crunch * 5.5, 1 + s.crunch * 7); D.filter(b, x.sr, 'low', 9000 - s.crunch * 3000, .7); } if (x.vel < .95) D.filter(b, x.sr, 'low', 900 + x.vel * 8000, .6);
      return done(tailOff(frames(b, x.sr, function (q) { return Math.exp(-q * s.fade * s.fade * 14) * (q < x.seconds ? 1 : Math.max(0, .5 - (q - x.seconds) * 14)); }), x.sr, .004), x, .16, 1);
    },
  });
  SL.instrument({
    id: 'bass-upright', name: 'Upright bass', group: 'Bass', tip: 'Big wooden bass plucked with a finger',
    settings: { bright: pct('Brightness', 'Soft flesh, or snapping string', .35), ring: pct('Ring out', 'How long notes keep sounding', .45), body: pct('Body', 'How much the big wooden box booms', .55), finger: pct('Finger noise', 'The thump and slap of the hand', .35), slide: pct('Slide in', 'Leans into the note from below', .15) },
    note: function (s, x) {
      var t = ringTime(x, 2.1, 30) * (.3 + s.ring * 1.4), rel = .13, n = x.n(Math.min(x.seconds + rel, t)), b = pair(x, n, { t60: t, high: t * (.05 + s.bright * .16), pos: .28, bright: expo(s.bright, 350, 3800) * (.45 + x.vel * .55) + x.hz, noise: .15 + s.finger * .3, rel: rel }, 1.2, .35);
      b = bendTape(b, x.sr, function (q) { return 9 * x.vel * Math.exp(-q * 9) - s.slide * 260 * Math.exp(-q * 26); });
      smear(b, x.sr, .4); body(b, x.sr, [[98, 4, 1], [196, 4, .8], [430, 3, .5], [900, 2, .35]], s.body * 3);
      lay(b, D.multiply(air(x, x.n(.09), 'low', 420, 1), D.decay(x.n(.09), x.sr, .08, .001)), s.finger * .7); lay(b, ticks(x, .02, 'band', 1900, .9), s.finger * (.25 + s.bright * .5) * x.vel);
      return done(tailOff(b, x.sr, .03), x);
    },
  });

  /* ---- leads ---- */
  var wobbleTip = 'The pitch gently shakes', attackTip = 'Starts at once, or swells in slowly';
  SL.instrument({
    id: 'lead-saw', name: 'Saw lead', group: 'Leads', tip: 'Big buzzing synth for tunes that cut through',
    settings: { bright: pct('Brightness', 'Dark and soft, or open and clear', .55), thick: pct('Thickness', 'One voice, or many slightly apart', .45), attack: pct('Attack softness', attackTip, .05), wobble: pct('Wobble', wobbleTip, .25), scoop: pct('Slide in', 'Leans into the note from below', .1) },
    note: function (s, x) {
      var a = expo(s.attack, .004, .8), e = hold(x, a, .6, .8, .16), chs = play(x, e.length, crowd(x, sawTable(x), 5, 2 + s.thick * s.thick * 32, .25 + s.thick * .7, { vib: s.wobble * 28, rate: 5.4, late: .25 }).concat([{ t: pulseTable(x, .5), g: .3, vib: s.wobble * 28, rate: 5.4, late: .25 }]), s.scoop ? function (q) { return -s.scoop * 500 * Math.exp(-q * 22); } : null), cut = expo(s.bright, 450, 11000) * (.45 + x.vel * .55) + x.hz * 1.5;
      low(chs, x.sr, function (t) { return cut * (1 + .8 * Math.exp(-t * 7) * x.vel); }, 1.1, true);
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'lead-soft', name: 'Soft lead', group: 'Leads', tip: 'Smooth singing tone, easy on the ears',
    settings: { bright: pct('Brightness', 'Dark and soft, or open and clear', .35), attack: pct('Attack softness', attackTip, .3), wobble: pct('Wobble', wobbleTip, .35), air: pct('Air', 'A little breath around the note', .15) },
    note: function (s, x) {
      var a = expo(s.attack, .006, .9), e = hold(x, a, 1, .85, .25), n = e.length, v = { vib: s.wobble * 32, rate: 5, late: .35 }, chs = play(x, n, [{ t: triTable(x), g: 1.1, vib: v.vib, rate: v.rate, late: v.late, ph: 0 }].concat(crowd(x, sawTable(x), 2, 7, .7, v).map(function (q) { q.g *= .1 + s.bright * .5 * (.5 + x.vel * .5); return q; }))), cut = expo(s.bright, 500, 6000) * (.5 + x.vel * .5) + x.hz;
      low(chs, x.sr, function (t) { return cut * (.6 + .4 * Math.min(1, t / (a + .05))); }, .8);
      if (s.air) lay(chs, air(x, n, 'band', x.hz * 2 + 1500, .8), s.air * .35);
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'lead-chip', name: 'Chip lead', group: 'Leads', tip: 'Old game console melody sound',
    settings: { wave: pick('Wave', 'How hollow or thin the beep is', 'quarter', [['half', 'Hollow'], ['quarter', 'Bright'], ['thin', 'Thin']]), fade: pct('Fade', 'Holds steady, or steps down in volume', .35), wobble: pct('Wobble', 'The pitch shakes once the note is held', .3), slide: pct('Slide in', 'Jumps up into the note', .1), echo: pct('Echo', 'A quiet copy after the note ends', .3) },
    note: function (s, x) {
      var tail = .03 + (s.echo ? .28 : 0), n = x.n(x.seconds + tail), w = { half: .5, quarter: .25, thin: .125 }[s.wave], b = play(x, n, [{ t: pulseTable(x, w), g: .5, ph: 0, vib: s.wobble * 35, rate: 6, late: .22 }], function (q) { return q < .067 ? -Math.ceil((1 - q / .067) * 3) * s.slide * 170 : 0; })[0], end = Math.exp(-x.seconds * s.fade * s.fade * 9);
      if (x.vel < .95) D.filter(b, x.sr, 'low', 1500 + x.vel * 9000 + x.hz, .6);
      return done(tailOff(frames(b, x.sr, function (q) { var o = q - x.seconds; return o < 0 ? Math.exp(-q * s.fade * s.fade * 9) : o < .03 ? 0 : s.echo * .5 * Math.max(end, .4) * Math.max(0, 1 - (o - .03) / (tail - .04)); }), x.sr, .004), x, .14);
    },
  });
  SL.instrument({
    id: 'lead-triangle', name: 'Triangle lead', group: 'Leads', tip: 'Round, pure beep, softer than the chip lead',
    settings: { steps: pct('Roughness', 'Smooth, or stepped like an old game console', .3), attack: pct('Attack softness', attackTip, .05), fade: pct('Fade', 'Holds steady, or dies away', .3), wobble: pct('Wobble', wobbleTip, .25) },
    note: function (s, x) {
      var e = hold(x, expo(s.attack, .003, .6), .1 + (1 - s.fade) * 2, 1 - s.fade * .9, .1), v = { vib: s.wobble * 32, rate: 5.6, late: .25, ph: 0 }, g = s.steps, p = play(x, e.length, [Object.assign({ t: triTable(x), g: 1 - g }, v), Object.assign({ t: pulseTable(x, .5), g: g * .12 * x.vel }, v)]), b = p[0], q;
      if (g) { q = table(room4(x), function (k) { return k === 1 ? [0, .8] : k & 1 && k > 13 ? [0, .9 / k] : k & 1 ? [0, .81 / (k * k)] : 0; }, 'rough'); D.mix(b, play(x, e.length, [Object.assign({ t: q, g: g }, v)])[0], 0, 1); }
      if (x.vel < .95) D.filter(b, x.sr, 'low', 600 + x.vel * 8000 + x.hz, .6);
      return done(D.multiply(b, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'whistle', name: 'Whistle', group: 'Leads', tip: 'Someone whistling a tune',
    settings: { breath: pct('Breath', 'Air around the note', .35), wobble: pct('Wobble', wobbleTip, .4), scoop: pct('Slide in', 'Leans into the note from below', .35), attack: pct('Attack softness', attackTip, .25) },
    note: function (s, x) {
      var e = hold(x, expo(s.attack, .015, .5), 1, .9, .09), n = e.length, b = play(x, n, [{ t: table(Math.min(3, room4(x)), function (k) { return [1, .01 + x.vel * .1, .02 * x.vel][k - 1]; }), g: .7, vib: s.wobble * 45, rate: 5.6, late: .22, drift: 7, am: .12, amRate: 6 }], function (q) { return -s.scoop * 420 * Math.exp(-q * 26); })[0], h = air(x, n, 'band', Math.min(9000, x.hz * 1.02), 9), g = air(x, n, 'high', 2500, .6);
      lay(b, h, s.breath * .35); lay(b, g, s.breath * .16 * (.4 + x.vel * .6));
      D.multiply(b, e); lay(b, ticks(x, .05, 'band', x.hz * 1.6 + 800, 1.2), s.breath * .3);
      return done(b, x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'flute', name: 'Flute', group: 'Leads', tip: 'Wooden or silver flute with real breath',
    settings: { bright: pct('Brightness', 'Dark wood, or bright silver', .45), breath: pct('Breath', 'Air around the note', .35), wobble: pct('Wobble', 'The gentle shake a player adds', .4), attack: pct('Attack softness', attackTip, .25), puff: pct('Puff', 'The little burst of air at the start', .4) },
    note: function (s, x) {
      var a = expo(s.attack, .02, .6), e = hold(x, a, 1, .92, .13), n = e.length, lowEnd = SL.clamp((72 - x.midi) / 24, 0, 1), br = (.35 + s.bright * 1.1) * (.45 + x.vel * .55), amp = [1, .35 + lowEnd * .5, .16 + lowEnd * .3, .1, .05, .03, .02], sr = x.sr, r = 5.1, i, w, late,
        b = play(x, n, [{ t: table(Math.min(7, room4(x)), function (k) { return k === 1 ? 1 : amp[k - 1] * br; }), g: .7, vib: s.wobble * 14, rate: r, late: .3, drift: 4, ph: 0 }], function (q) { return -25 * Math.exp(-q * 30); })[0], cut = x.hz * 2 + expo(s.bright, 1200, 9000) * (.4 + x.vel * .6);
      D.filter(b, sr, 'low', function (t) { return cut * (1 + .5 * s.wobble * Math.sin(TAU * r * t) * SL.clamp((t - .15) / .3, 0, 1)) * (.4 + .6 * Math.min(1, t / (a * 1.3))); }, .7);
      lay(b, D.filter(D.noise(n, x.rnd, 'pink'), sr, 'band', x.hz * 1.9 + 900, .8), s.breath * .42); lay(b, air(x, n, 'high', 4000, .6), s.breath * .07);
      for (i = 0; i < n; i++) { late = SL.clamp((i / sr - .15) / .3, 0, 1); w = Math.sin(TAU * r * i / sr + .5); b[i] *= 1 + w * .2 * s.wobble * late; }
      D.multiply(b, e); w = x.n(.09);
      lay(b, D.multiply(air(x, w, 'band', x.hz * 2.02, 5), D.decay(w, sr, .085, .012)), s.puff * .75); lay(b, D.multiply(air(x, w, 'band', 2800, .7), D.decay(w, sr, .06, .008)), s.puff * .4);
      return done(b, x, .16, e.top);
    },
  });

  /* ---- pads ---- */
  var ringTip = 'How long the sound lingers after the note ends', moveTip = 'How much the sound slowly shifts', sizeTip = 'A few players, or a whole room of them';
  function slow(x, n, rate) { var d = D.drift(Math.ceil(n / 256) + 2, x.sr / 256, rate, x.rnd); return function (t) { return d[Math.min(d.length - 1, Math.floor(t * x.sr / 256))]; }; }
  function swell(s, x, lo, hi, rel) { return hold(x, expo(s.attack, lo, hi), 2, .92, rel); }
  SL.instrument({
    id: 'pad-warm', name: 'Warm pad', group: 'Pads', tip: 'Soft wide blanket of sound',
    settings: { attack: pct('Attack softness', attackTip, .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .4), move: pct('Movement', moveTip, .4), wide: pct('Width', 'Narrow and close, or wide around you', .7), ring: pct('Ring out', ringTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .02, 2.2, .25 + s.ring * 2), n = e.length, chs = play(x, n, crowd(x, sawTable(x), 6, 9 + s.move * 7, s.wide, { drift: 1 + s.move * 5, am: s.move * .4, amRate: .7 }).concat([{ t: triTable(x), m: .5, g: .35 }])), cut = expo(s.bright, 260, 5000) * (.5 + x.vel * .5) + x.hz * .9, m = slow(x, n, .5);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 2.2 * s.move); }, .9, true);
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-glass', name: 'Glass pad', group: 'Pads', tip: 'Clear, icy tones that glint in and out',
    settings: { attack: pct('Attack softness', attackTip, .4), sparkle: pct('Sparkle', 'Adds high glinting tones', .5), move: pct('Shimmer', 'Tones fade in and out on their own', .5), ring: pct('Ring out', ringTip, .6) },
    note: function (s, x) {
      var e = swell(s, x, .008, 1.8, .4 + s.ring * 2.2), n = e.length, v = [], k = (.2 + s.sparkle * 1.1) * (.4 + x.vel * .6), t = sineTable(), c = s.move * 5 + 1, chs;
      [[1, 1, .15], [2, .4, .5], [3, .3 * k, .7], [4.02, .3 * k, .8], [5.03, .2 * k, .9], [6.79, .16 * k, 1], [8.05, .16 * k, 1], [12.1, .08 * k, 1]].forEach(function (q, i) { var w = i ? .7 : .25; if (x.hz * q[0] > 9000) return; v.push({ t: t, m: q[0], c: c * .4, g: q[1] * (i ? .5 : .7), pan: -w * (i ? 1 : .3), am: q[2] * s.move, amRate: 1 + i * .3 }, { t: t, m: q[0], c: -c, g: q[1] * (i ? .5 : .3), pan: w, am: q[2] * s.move, amRate: 1.2 + i * .3 }); });
      chs = play(x, n, v); shape(chs, e);
      lay(chs, struck(x, [[2.76, .5, .5], [5.4, .4, .3], [8.9, .3, .15]], .8, 9000), s.sparkle * .4 * x.vel * (1 - s.attack));
      return done(both(chs, function (b) { tailOff(b, x.sr, .05); }), x, .15, e.top);
    },
  });
  var VOWELS = { ooh: [[320, 90, 1], [780, 110, .22], [2400, 200, .02], [3300, 250, .01]], ohh: [[460, 90, 1], [820, 110, .4], [2600, 200, .04], [3400, 250, .02]], aah: [[740, 120, 1], [1150, 130, .6], [2700, 220, .16], [3500, 300, .1]], ehh: [[560, 100, 1], [1750, 150, .3], [2550, 200, .2], [3500, 300, .08]], mmm: [[250, 80, 1], [1000, 150, .04], [2200, 200, .02], [3000, 300, .005]] };
  SL.instrument({
    id: 'pad-choir', name: 'Choir', group: 'Pads', tip: 'A group of voices holding one vowel',
    settings: { vowel: pick('Vowel', 'What the voices sing', 'aah', [['mmm', 'Mmm'], ['ooh', 'Ooh'], ['ohh', 'Ohh'], ['aah', 'Aah'], ['ehh', 'Ehh']]), size: pct('Choir size', sizeTip, .5), attack: pct('Attack softness', attackTip, .4), wobble: pct('Wobble', 'How much the singers shake each note', .4), breath: pct('Breath', 'Air around the voices', .25), ring: pct('Ring out', ringTip, .4) },
    note: function (s, x) {
      var e = swell(s, x, .03, 1.6, .2 + s.ring * 1.6), n = e.length, V = VOWELS[s.vowel], big = 1 + SL.clamp((x.midi - 55) / 24, 0, 1) * .16, ph = SL.rng(5), tab = table(Math.min(140, room4(x)), function (k) { var f = k * x.hz, g = 0, p = ph() * TAU; V.forEach(function (m, i) { var u = (f - Math.max(m[0] * big, i ? 0 : x.hz)) / (m[1] * 1.1); g += m[2] * (i > 1 ? .4 + x.vel * .8 : 1) / (1 + u * u); }); g = (g + .012) * Math.pow(k, -.35); return [g * Math.sin(p), g * Math.cos(p)]; }), count = 3 + Math.round(s.size * 6), chs, b, w;
      chs = play(x, n, crowd(x, tab, count, 6 + s.size * 9, .85, { vib: 4 + s.wobble * 34, rate: 5.1, late: .3, drift: 9, am: .35, amRate: 2.5 }), function (q) { return -30 * Math.exp(-q * 14); });
      if (s.breath) { b = D.noise(n, x.rnd); w = D.filter(b.slice(), x.sr, 'band', V[0][0] * 1.5, 1.5); D.mix(w, D.filter(b, x.sr, 'band', 3200, .9), 0, .5); lay(chs, w, s.breath * .45); }
      low(chs, x.sr, function (t) { return 1500 + 9000 * Math.min(1, t / (expo(s.attack, .03, 1.6) + .05)) * (.4 + x.vel * .6); }, .6);
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-dark', name: 'Dark pad', group: 'Pads', tip: 'Low, brooding cloud for caves and danger',
    settings: { attack: pct('Attack softness', attackTip, .55), bright: pct('Brightness', 'Almost buried, or growling', .3), unease: pct('Unease', 'A second note that clashes with the first', .1), rumble: pct('Rumble', 'Deep noise underneath', .3), ring: pct('Ring out', ringTip, .6) },
    note: function (s, x) {
      var e = swell(s, x, .03, 2.8, .3 + s.ring * 2.4), n = e.length, saw = sawTable(x), sq = pulseTable(x, .5), chs = play(x, n, [{ t: saw, c: -9, g: .5, pan: -.7, drift: 6 }, { t: saw, c: 8, g: .5, pan: .7, drift: 6 }, { t: sq, m: .5, c: 3, g: .4, drift: 3, pan: -.2 }, { t: sq, c: -2, g: .35, drift: 4, pan: .2 }, { t: saw, c: 104, g: s.unease * .8, pan: .5, drift: 8, am: .6, amRate: .8 }]), cut = expo(s.bright, 170, 2200) * (.5 + x.vel * .5) + x.hz * .6, m = slow(x, n, .35);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 1.8); }, 1.6, true);
      if (s.rumble) both(chs, function (b) { lay(b, D.filter(D.noise(n, x.rnd, 'brown'), x.sr, 'low', 220, .7), s.rumble * .9); });
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-sweep', name: 'Sweep pad', group: 'Pads', tip: 'A filter slowly opens and closes across the sound',
    settings: { time: { label: 'Sweep time', tip: 'Seconds for one full rise and fall', value: 4, min: .5, max: 12, step: .1, unit: 's' }, height: pct('Sweep height', 'How far the filter travels', .6), sharp: pct('Sharpness', 'Gentle, or a whistling edge', .4), attack: pct('Attack softness', attackTip, .4), ring: pct('Ring out', ringTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .02, 2, .25 + s.ring * 2), n = e.length, chs = play(x, n, crowd(x, sawTable(x), 5, 13, .8, { drift: 3 }).concat(crowd(x, pulseTable(x, .3), 2, 5, .5))), base = (140 + x.hz * .8) * (.6 + x.vel * .6), oct = s.height * 5 * (.6 + x.vel * .4), Q = .8 + s.sharp * s.sharp * 8;
      chs.forEach(function (b, c) { D.filter(b, x.sr, 'low', function (t) { return Math.min(14000, base * Math.pow(2, oct * (.5 - .5 * Math.cos(TAU * (t / s.time + c * .05))))); }, Q); D.filter(b, x.sr, 'low', function (t) { return Math.min(15000, 1.6 * base * Math.pow(2, oct * (.5 - .5 * Math.cos(TAU * (t / s.time + c * .05))))); }, .6); });
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'strings', name: 'Strings', group: 'Pads', tip: 'A section of violins, violas and cellos',
    settings: { attack: pct('Attack softness', 'Short bow strokes, or slow swells', .35), bright: pct('Brightness', 'Dark and soft, or open and clear', .45), wobble: pct('Wobble', 'How much the players shake each note', .45), bow: pct('Bow noise', 'The scrape of hair on string', .25), size: pct('Section size', sizeTip, .6), ring: pct('Ring out', ringTip, .25) },
    note: function (s, x) {
      var a = expo(s.attack, .025, 1.6), e = swell(s, x, .025, 1.6, .16 + s.ring * 1.4), n = e.length, ph = SL.rng(9), box = [[280, 90, .8], [460, 120, .7], [1050, 350, .5], [2500, 800, .7], [3400, 900, .4]], count = 2 + Math.round(s.size * 7), chs, h, bow,
        tab = table(room4(x), function (k) { var f = k * x.hz, g = .35, j, u; for (j = 0; j < box.length; j++) { u = (f - box[j][0]) / box[j][1]; g += box[j][2] / (1 + u * u); } g *= Math.pow(k, -1.05) * f / (f + 120); u = (ph() - .5) * 2; return [g * Math.cos(u), g * Math.sin(u)]; });
      chs = play(x, n, crowd(x, tab, count, 5 + s.size * 8, .85, { vib: s.wobble * 26, rate: 5.6, late: .18 + a * .2, drift: 5, am: .3, amRate: 4 }), function (q) { return -18 * Math.exp(-q * 18); });
      h = expo(s.bright, 900, 9500) * (.4 + x.vel * .6) + x.hz; low(chs, x.sr, function (t) { return h * (.35 + .65 * Math.min(1, t / (a * 1.2))); }, .7);
      if (s.bow) { bow = D.filter(D.noise(n, x.rnd, 'pink'), x.sr, 'band', 2600 + x.hz, .7); D.multiply(bow, D.points(n, x.sr, [[0, 2.4], [.09, 1], [30, 1]])); lay(chs, bow, s.bow * .55); }
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'brass', name: 'Brass', group: 'Pads', tip: 'Trumpets and horns, soft or blaring',
    settings: { bright: pct('Boldness', 'Mellow horns, or blaring trumpets', .5), attack: pct('Attack softness', 'A quick stab, or a slow swell', .2), wobble: pct('Wobble', 'How much the players shake each note', .2), growl: pct('Growl', 'A rough buzz in the lips', .08), size: pct('Section size', sizeTip, .4) },
    note: function (s, x) {
      var a = expo(s.attack, .02, 1.2), e = hold(x, a, .5, .82, .14), n = e.length, count = 1 + Math.round(s.size * 5), chs, top = expo(s.bright, 500, 8500) * Math.pow(x.vel, .9) + x.hz * .5, ph = SL.rng(3), i, g, w,
        tab = table(room4(x), function (k) { var f = k * x.hz, u = (f - 1100) / 900, y = (f - 520) / 300, q = (.5 + .7 / (1 + u * u) + .5 / (1 + y * y)) * Math.pow(k, -.75), p = (ph() - .5) * .8; return [q * Math.cos(p), q * Math.sin(p)]; });
      chs = play(x, n, crowd(x, tab, count, 3 + s.size * 9, .7, { vib: s.wobble * 26, rate: 5.3, late: .35, drift: 4, am: .15, amRate: 5 }), function (q) { return -70 * Math.exp(-q / (.012 + a * .25)) + 14 * Math.exp(-Math.pow((q - a * 1.6) / (.03 + a * .3), 2)); });
      low(chs, x.sr, function (t) { var u = Math.min(1, t / (a * 1.15)); return x.hz * 1.2 + 120 + top * u * u * (.75 + .5 * Math.exp(-Math.max(0, t - a) * 5)) * (t > x.seconds ? Math.exp(-(t - x.seconds) * 14) : 1); }, .8, true);
      if (s.growl) for (i = 0; i < n; i++) { w = Math.sin(TAU * 31 * i / x.sr + Math.sin(i / x.sr * 23)); g = 1 - s.growl * .5 * (1 + w); chs[0][i] *= g; chs[1][i] *= g; }
      return done(shape(chs, e), x, .16, e.top);
    },
  });

  /* ---- drones: long beds that never sit still ---- */
  SL.instrument({
    id: 'drone-deep', name: 'Deep drone', group: 'Drones', tip: 'A huge low hum that slowly breathes',
    settings: { bright: pct('Brightness', 'Almost buried, or growling', .35), move: pct('Movement', moveTip, .5), fifth: pct('Second note', 'Adds a steady note five steps above', .3), rumble: pct('Rumble', 'Deep noise underneath', .35), attack: pct('Attack softness', attackTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .1, 5, 2.4), n = e.length, saw = sawTable(x), tri = triTable(x), m = slow(x, n, .1 + s.move * .5), cut = expo(s.bright, 140, 2600) * (.5 + x.vel * .5) + x.hz, chs = play(x, n, [{ t: saw, c: -5 - s.move * 5, g: .5, pan: -.8, am: s.move * .6, amRate: .3 }, { t: saw, c: 5 + s.move * 5, g: .5, pan: .8, am: s.move * .6, amRate: .35 }, { t: tri, m: .5, g: .7 }, { t: tri, g: .5 }, { t: saw, m: 1.4983, g: s.fifth * .75, pan: .3, am: .4, amRate: .25 }, { t: saw, m: 2.003, g: .18, pan: -.3, am: .9, amRate: .3 }]);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 3 * s.move); }, 1.3, true);
      if (s.rumble) both(chs, function (b) { lay(b, D.filter(D.noise(n, x.rnd, 'brown'), x.sr, 'low', 160, .7), s.rumble * .9); });
      return done(shape(chs, e), x, .14, e.top);
    },
  });
  SL.instrument({
    id: 'drone-metal', name: 'Metal drone', group: 'Drones', tip: 'Bowed metal plates, uneasy and cold',
    settings: { harsh: pct('Harshness', 'Smooth hum, or scraping overtones', .4), move: pct('Movement', moveTip, .6), strange: pct('Strangeness', 'Moves the overtones further out of tune', .5), scrape: pct('Scrape', 'Noise of metal rubbing on metal', .3), attack: pct('Attack softness', attackTip, .45) },
    note: function (s, x) {
      var e = swell(s, x, .1, 5, 2.6), n = e.length, t = sineTable(), v = [], k = (.25 + s.harsh) * (.5 + x.vel * .5), q = s.strange, chs, w, A;
      [[1, 0, 1], [2, .09, .5], [3, -.24, .5], [4, .32, .42], [5, .63, .36], [7, -.38, .28], [9, .52, .22], [12, .9, .16], [16, -.8, .1]].forEach(function (p, i) { var f = p[0] + p[1] * q, g = p[2] * (i ? k : 1) * .4, w = i ? .8 : .3; if (x.hz * f > 9500) return; v.push({ t: t, m: f, c: 1.5 + i, g: g * (i ? 1 : 1.3), pan: -w, am: i ? s.move : s.move * .3, amRate: .5 + i * .12 }, { t: t, m: f, c: -3 - i, g: g * (i ? 1 : .5), pan: w, am: i ? s.move : s.move * .3, amRate: .6 + i * .1 }); });
      chs = play(x, n, v);
      if (s.scrape) { w = D.noise(n, x.rnd); A = D.filter(w.slice(), x.sr, 'band', Math.min(9000, x.hz * (5 + .63 * q)), 25); D.mix(A, D.filter(w, x.sr, 'band', Math.min(10000, x.hz * (9 + .52 * q) + 400), 8), 0, .4); w = slow(x, n, 1.5); D.gain(A, function (z) { return w(z) * w(z); }, x.sr); lay(chs, A, s.scrape * .8); }
      return done(shape(chs, e), x, .14, e.top);
    },
  });
  SL.instrument({
    id: 'drone-air', name: 'Air drone', group: 'Drones', tip: 'Wind singing one note through a pipe',
    settings: { tone: pct('Tone', 'Mostly wind, or mostly note', .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .4), move: pct('Movement', 'How much the wind comes and goes', .5), attack: pct('Attack softness', attackTip, .45) },
    note: function (s, x) {
      var e = swell(s, x, .08, 4.5, 2.2), n = e.length, chs = [0, 1].map(function () {
        var w = D.noise(n, x.rnd), o = D.buffer(n), Q = 6 + s.tone * 40, b = (.15 + s.bright) * (.5 + x.vel * .5) * (1 + 2 * SL.clamp((150 - x.hz) / 90, 0, 1));
        [[1, 1], [2, .5 * b], [3, .5 * b], [5, .35 * b]].forEach(function (p, i) { if (x.hz * p[0] > 12000) return; var g = slow(x, n, .5 + i * .3), c = D.filter(w.slice(), x.sr, 'band', x.hz * p[0], Q), j, u, G = p[1] * Math.sqrt(Q) * .5; for (j = 0; j < n; j++) { if ((j & 255) === 0) u = G * (1 - s.move * .85 * g(j / x.sr)); o[j] += c[j] * u; } });
        D.mix(o, D.filter(w, x.sr, 'band', expo(s.bright, 500, 4500), .6), 0, .16 * (1 - s.tone * .7)); return o;
      });
      var hum = play(x, n, [{ t: triTable(x), g: s.tone * .28, c: 2, drift: 4, am: .4, amRate: .6, pan: -.4 }, { t: triTable(x), g: s.tone * .28, c: -2, drift: 4, am: .4, amRate: .6, pan: .4 }]);
      D.mix(chs[0], hum[0], 0, 1); D.mix(chs[1], hum[1], 0, 1);
      return done(shape(chs, e), x, .14, e.top);
    },
  });

  /* ---- drums ---- */
  var ROWS = [['kick', 'Kick'], ['snare', 'Snare'], ['clap', 'Clap'], ['hat', 'Closed hat'], ['open', 'Open hat'], ['tom1', 'High tom'], ['tom2', 'Low tom'], ['crash', 'Crash'], ['ride', 'Ride'], ['shaker', 'Shaker'], ['perc', 'Extra hit']];
  var LEVEL = { kick: .21, snare: .2, clap: .17, hat: .085, open: .1, tom1: .18, tom2: .18, crash: .15, ride: .095, shaker: .07, perc: .13 };
  function tune() { return { label: 'Tuning', tip: 'Every drum lower or higher', value: 0, min: -12, max: 12, step: 1, unit: 'keys' }; }

  /* Drum building blocks. T.f follows Tuning, T.r follows Ring out. */
  function drumTools(s, x) {
    var sr = x.sr, T = { f: Math.pow(2, s.tune / 12), r: Math.pow(2, (s.ring - .5) * 2.6), v: x.vel, sr: sr, x: x };
    T.sum = function (parts) { var n = 1; parts.forEach(function (p) { n = Math.max(n, p[0].length + Math.round((p[2] || 0) * sr)); }); var o = D.buffer(n); parts.forEach(function (p) { if (p[1]) D.mix(o, p[0], Math.round((p[2] || 0) * sr), p[1]); }); return o; };
    /* A drum skin: a tone falling from f0 to f1 (Hz). fall: seconds of the drop, sat: warm push, flat: seconds it holds before fading. */
    T.skin = function (sec, f0, f1, fall, o) {
      o = o || {}; var n = x.n(sec * 1.05), b = D.buffer(n), p = o.ph || 0, k = Math.exp(-1 / (fall * sr)), g = 1, d = Math.exp(-6.9 / (sec * sr)), a = Math.max(1, (o.at || .0008) * sr), e = 1, fl = (o.flat || 0) * sr, i, v;
      for (i = 0; i < n; i++) { p += TAU * (f1 + (f0 - f1) * g) * T.f / sr; g *= k; if (i > fl) e *= d; v = Math.sin(p); if (o.fm) v = Math.sin(p + o.fm * e * Math.sin(p * 1.41)); b[i] = v * e * (i < a ? i / a : 1); }
      if (o.sat) { for (i = 0; i < n; i++) b[i] = Math.tanh(b[i] * (1 + o.sat * 4)) / Math.tanh(1 + o.sat * 4); }
      return b;
    };
    T.hiss = function (sec, type, cut, q, o) { o = o || {}; var n = x.n(sec * 1.05), b = D.filter(D.noise(n, x.rnd, o.color), sr, type, cut, q); return D.multiply(b, D.decay(n, sr, sec, o.at || .0006)); };
    T.bars = function (sec, list) { return D.modes(x.n(sec * 1.4), sr, list.map(function (m) { return { f: m[0] * T.f, a: m[1], d: m[2] * sec }; })); };
    /* Six clashing square waves, the classic drum machine metal. */
    T.metal = function (sec, base, cut, o) {
      var n = x.n(sec * 1.05), b = D.buffer(n); [1, 1.483, 1.8, 2.546, 2.63, 3.897].forEach(function (m) { D.mix(b, D.osc(n, sr, 'square', base * m * T.f, { phase: x.rnd() }), 0, .2); });
      D.filter(b, sr, 'high', cut, .9); D.filter(b, sr, 'band', cut * 1.35, .6); return D.multiply(b, D.decay(n, sr, sec, (o && o.at) || .0008));
    };
    /* A real cymbal: dozens of unrelated tones and a wash of noise, the treble dying first. */
    T.plate = function (sec, lo, hi, count, o) {
      o = o || {}; var list = [], i, f, n = x.n(sec * 1.1), b, w, r = SL.rng(o.seed || 7), h;
      for (i = 0; i < count; i++) { f = lo * Math.pow(hi / lo, (i + r()) / count); list.push({ f: f * T.f, a: (.3 + r()) * Math.pow(f / lo, o.tilt === undefined ? .25 : o.tilt) / Math.sqrt(count), d: sec * (.35 + .8 * r()) * Math.pow(lo / f, .3) }); }
      b = D.modes(n, sr, list); w = D.filter(D.noise(n, x.rnd), sr, 'high', o.air || 5000, .6); h = D.decay(n, sr, sec * .8, o.at || .002);
      for (i = 0; i < n; i++) b[i] = b[i] * Math.min(1, i / ((o.at || .0015) * sr)) + w[i] * h[i] * (o.wash === undefined ? .25 : o.wash);
      return tailOff(b, sr, sec * .3);
    };
    /* Hands: several quick bursts, then the room. */
    T.clap = function (gaps, cut, q, sec) { var p = gaps.map(function (g, i) { return [T.hiss(.018 + i * .002, 'band', cut * T.f * (.94 + x.rnd() * .12), q), .75, g]; }), last = gaps[gaps.length - 1]; p.push([T.hiss(sec, 'band', cut * T.f, q, { at: .002 }), .9, last + .009]); return T.sum(p); };
    T.click = function (sec, cut, q) { return T.hiss(sec, 'band', cut, q || .8); };
    T.room = function (b, sec, damp, mix, from) { var r = D.room(D.filter(b.slice(), sr, 'high', from || 260, .6), sr, sec, damp, x.rnd), n = Math.min(r[0].length, b.length + x.n(sec * .8)); return r.map(function (c) { c = c.slice(0, n); for (var i = 0; i < n; i++) c[i] = c[i] * mix * 1.6 + (i < b.length ? b[i] : 0); return tailOff(c, sr, sec * .3); }); };
    return T;
  }
  function kit(id, name, tip, extra, voices, after) {
    var settings = { tune: tune(), punch: pct('Punch', 'Softer hits, or a harder smack at the start', .5), ring: pct('Ring out', 'Short and tight, or long and loose', .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .5) }, k;
    for (k in extra) settings[k] = extra[k];
    SL.instrument({
      id: id, name: name, group: 'Drums', tip: tip, settings: settings, rows: ROWS.map(function (r) { return { id: r[0], name: r[1] }; }),
      note: function (s, x) {
        var T = drumTools(s, x), chs = voices[x.row](T, s, x), top = 20000 * Math.pow(.32 + .68 * x.vel, 1.3);
        if (!Array.isArray(chs)) chs = [chs];
        if (after) chs = after(chs, T, s, x) || chs;
        if (s.bright < .5) top = Math.min(top, expo(s.bright * 2, 900, 18000));
        chs.forEach(function (b) {
          var i, h; if (top < 17000) D.filter(b, x.sr, 'low', top, .6);
          if (s.bright > .5) { h = D.filter(b.slice(), x.sr, 'high', 3000, .6); for (i = 0; i < b.length; i++) b[i] += h[i] * (s.bright - .5) * 4; }
          tailOff(b, x.sr, .01);
        });
        return done(chs, x, LEVEL[x.row]);
      },
    });
  }

  kit('kit-deep', 'Deep kit', 'Booming electronic drums with a very long kick', { boom: pct('Boom', 'How long and heavy the kick is', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin((.35 + s.boom * 1.9) * T.r, 90 + s.punch * 190, 47, .028, { sat: .12 + s.boom * .35, flat: s.boom * .12 }), 1], [T.click(.008, 2200), s.punch * .5 * T.v]]); },
    snare: function (T, s) { return T.sum([[T.skin(.13 * T.r, 280, 178, .012), .7], [T.skin(.09 * T.r, 400, 331, .01), .4], [T.hiss(.22 * T.r, 'high', 1700, .7), .3 + s.punch * .35]]); },
    clap: function (T, s) { return T.clap([0, .01, .021], 1050, 1.6, .22 * T.r); },
    hat: function (T) { return T.metal(.055 * T.r, 205, 7000); }, open: function (T) { return T.metal(.5 * T.r, 205, 6500); },
    tom1: function (T, s) { return T.sum([[T.skin(.42 * T.r, 175 + s.punch * 60, 158, .04), 1], [T.hiss(.06, 'low', 900, .7), .12]]); },
    tom2: function (T, s) { return T.sum([[T.skin(.55 * T.r, 108 + s.punch * 50, 92, .05), 1], [T.hiss(.07, 'low', 700, .7), .12]]); },
    crash: function (T) { return T.sum([[T.metal(1.6 * T.r, 260, 4200), 1], [T.hiss(1.2 * T.r, 'high', 5500, .6), .18]]); },
    ride: function (T) { return T.sum([[T.metal(.9 * T.r, 330, 5200), .7], [T.metal(.12, 420, 3000), .5]]); },
    shaker: function (T) { return T.hiss(.05 * T.r, 'high', 6000, .8, { at: .008 }); },
    perc: function (T) { var n = T.x.n(.34 * T.r), b = D.osc(n, T.sr, 'square', 540 * T.f); D.mix(b, D.osc(n, T.sr, 'square', 800 * T.f), 0, 1); D.filter(b, T.sr, 'band', 900 * T.f, 1.4); var e = D.decay(n, T.sr, .3 * T.r, .001), i; for (i = 0; i < n; i++) b[i] *= e[i] * (.45 + .55 * Math.exp(-i / T.sr * 60)); return b; },
  });
  kit('kit-house', 'House kit', 'Tight, punchy dance drums', { grit: pct('Grit', 'Pushes the drums until they crunch', .2) }, {
    kick: function (T, s) { return T.sum([[T.skin(.42 * T.r, 170 + s.punch * 260, 51, .024, { sat: .3 + s.punch * .3, flat: .04 }), 1], [T.click(.006, 3800), s.punch * .7 * T.v], [T.hiss(.02, 'low', 900, .8), .25]]); },
    snare: function (T, s) { return T.sum([[T.skin(.11 * T.r, 330, 205, .012, { sat: .2 }), .8], [T.skin(.08 * T.r, 480, 355, .01), .45], [T.hiss(.17 * T.r, 'high', 900, .7), .45], [T.hiss(.09 * T.r, 'high', 4500, .7), .25 + s.punch * .3]]); },
    clap: function (T) { return T.room(T.clap([0, .009, .018, .028], 1350, 1.1, .16 * T.r), .35 * T.r, .3, .28); },
    hat: function (T) { return T.sum([[T.plate(.07 * T.r, 3500, 14000, 26, { air: 8000, wash: .9 }), 1]]); },
    open: function (T) { return T.plate(.42 * T.r, 3200, 14000, 34, { air: 7500, wash: .8, at: .001 }); },
    tom1: function (T, s) { return T.sum([[T.skin(.3 * T.r, 260 + s.punch * 120, 150, .035, { sat: .2 }), 1], [T.hiss(.09, 'band', 1200, .7), .22]]); },
    tom2: function (T, s) { return T.sum([[T.skin(.38 * T.r, 170 + s.punch * 90, 88, .04, { sat: .2 }), 1], [T.hiss(.1, 'band', 900, .7), .22]]); },
    crash: function (T) { return [3, 4].map(function (q) { return T.plate(1.7 * T.r, 900, 14000, 46, { seed: q, air: 5000, wash: .45 }); }); },
    ride: function (T) { return T.sum([[T.plate(1.1 * T.r, 2600, 12000, 30, { seed: 12, air: 8000, wash: .15 }), .8], [T.bars(.5 * T.r, [[3150, .5, 1], [4420, .35, .7], [5830, .3, .5]]), .6]]); },
    shaker: function (T) { return T.sum([[T.hiss(.03, 'band', 7500, 1, { at: .008 }), .5], [T.hiss(.07 * T.r, 'band', 8500, 1, { at: .004 }), 1, .014]]); },
    perc: function (T) { return T.sum([[T.bars(.06 * T.r, [[485, 1, 1], [1690, .8, .6], [2630, .3, .4]]), 1], [T.click(.006, 4000), .4]]); },
  }, function (chs, T, s) { if (s.grit) both(chs, function (b) { D.gain(b, .7 / Math.max(.05, D.peak([b]))); D.drive(b, s.grit * s.grit * .6); }); });

  kit('kit-lofi', 'Dusty kit', 'Muffled drums from an old worn record', { dust: pct('Dust', 'Crackle and wear on the record', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin(.3 * T.r, 110 + s.punch * 70, 58, .03, { sat: .5 }), 1], [T.hiss(.025, 'low', 700, .8), .35 + s.punch * .3], [T.hiss(.2 * T.r, 'low', 260, .7), .12]]); },
    snare: function (T, s) { return T.sum([[T.bars(.16 * T.r, [[176, .8, 1], [287, .5, .7], [410, .3, .5]]), 1], [T.hiss(.16 * T.r, 'band', 1900, .5), .6], [T.click(.01, 1500), s.punch * .6]]); },
    clap: function (T) { return T.clap([0, .013, .024], 900, 1.2, .12 * T.r); },
    hat: function (T) { return T.plate(.06 * T.r, 2200, 8000, 20, { air: 4500, wash: .7, seed: 5 }); }, open: function (T) { return T.plate(.3 * T.r, 2000, 8000, 26, { air: 4000, wash: .6, seed: 5 }); },
    tom1: function (T) { return T.sum([[T.bars(.32 * T.r, [[142, 1, 1], [226, .5, .5], [304, .25, .4]]), 1], [T.hiss(.03, 'low', 1400, .7), .4]]); },
    tom2: function (T) { return T.sum([[T.bars(.38 * T.r, [[94, 1, 1], [150, .5, .5], [201, .25, .4]]), 1], [T.hiss(.03, 'low', 1000, .7), .4]]); },
    crash: function (T) { return T.plate(1.2 * T.r, 500, 8000, 40, { seed: 21, air: 3000, wash: .35, tilt: 0 }); }, ride: function (T) { return T.plate(.8 * T.r, 1700, 7000, 24, { seed: 22, air: 4000, wash: .12, tilt: -.1 }); },
    shaker: function (T) { return T.hiss(.07 * T.r, 'band', 4500, .9, { at: .018 }); }, perc: function (T) { return T.sum([[T.bars(.09 * T.r, [[620, 1, 1], [1290, .4, .5], [2100, .15, .3]]), 1], [T.click(.005, 2000), .4]]); },
  }, function (chs, T, s) {
    chs.forEach(function (b) {
      var i, n = b.length, g = .8 / Math.max(.05, D.peak([b])), e = 0, c = 0, rnd = T.x.rnd; for (i = 0; i < n; i++) b[i] = Math.tanh(b[i] * g * 1.3);
      D.crush(b, 11 - s.dust * 4.5, 1 + s.dust * 3);
      for (i = 0; i < n; i++) { e = Math.max(Math.abs(b[i]), e * .9996); if (rnd() < .0007 * s.dust) c = (rnd() - .5) * 1.4; c *= .7; b[i] += (c * .25 + (rnd() - .5) * .05 * s.dust) * Math.min(1, e * 1.5); }
      D.filter(b, T.sr, 'low', 11000 - s.dust * 6500, .9);
    });
  });

  /* Old console noise: a shift register clicking between two values. */
  function chipNoise(T, sec, clock, tinny, level) {
    var n = T.x.n(sec), b = D.buffer(n), r = 1 + Math.floor(T.x.rnd() * 32766), p = 0, i, v = 1, hz; for (i = 0; i < n; i++) { hz = typeof clock === 'function' ? clock(i / T.sr) : clock; p += hz * T.f / T.sr; if (p >= 1) { var sum = 0, c = 0; while (p >= 1) { p--; r = (r >> 1) | (((r ^ (r >> (tinny ? 6 : 1))) & 1) << 14); sum += r & 1 ? 1 : -1; c++; } v = sum / c; } b[i] = v * .6; }
    return frames(b, T.sr, level || function (t) { return Math.exp(-t * 5 / sec); });
  }
  function chipTone(T, sec, wave, from, to, speed, level) { var n = T.x.n(sec), b = D.osc(n, T.sr, wave, function (t) { t = Math.floor(t * 60) / 60; return (to + (from - to) * Math.exp(-t * speed)) * T.f; }, { width: .25 }); return frames(b, T.sr, level || function (t) { return Math.exp(-t * 4 / sec); }); }
  kit('kit-chip', 'Chip kit', 'Drums from an old game console', { crunch: pct('Crunch', 'Fewer steps in the sound, rougher and noisier', .25) }, {
    kick: function (T, s) { return T.sum([[chipTone(T, .22 * T.r, 'triangle', 260 + s.punch * 300, 45, 22), 1], [chipNoise(T, .03, 7000), s.punch * .4]]); }, snare: function (T, s) { return T.sum([[chipNoise(T, .17 * T.r, 11000), .8], [chipTone(T, .07, 'triangle', 380, 150, 25), .3 + s.punch * .6]]); },
    clap: function (T) { return T.sum([[chipNoise(T, .03, 6500), .7], [chipNoise(T, .03, 6500), .7, .034], [chipNoise(T, .13 * T.r, 6500), .8, .067]]); }, hat: function (T) { return chipNoise(T, .05 * T.r, 34000); }, open: function (T) { return chipNoise(T, .24 * T.r, 34000); },
    tom1: function (T, s) { return T.sum([[chipTone(T, .24 * T.r, 'triangle', 420 + s.punch * 200, 130, 11), 1], [chipNoise(T, .02, 5000), .2]]); }, tom2: function (T, s) { return T.sum([[chipTone(T, .28 * T.r, 'triangle', 260 + s.punch * 140, 75, 10), 1], [chipNoise(T, .02, 4000), .2]]); },
    crash: function (T) { return chipNoise(T, 1.1 * T.r, function (t) { return 26000 * Math.exp(-t * 1.2) + 5000; }); }, ride: function (T) { return T.sum([[chipNoise(T, .3 * T.r, 30000, true), .8], [chipNoise(T, .3 * T.r, 40000), .25]]); }, shaker: function (T) { return chipNoise(T, .067 * T.r, 44000, false, function (t) { return t < .017 ? .4 : t < .034 ? .9 : .5 * Math.exp(-(t - .034) * 60); }); },
    perc: function (T) { return T.sum([[chipTone(T, .05, 'pulse', 880, 880, 1), 1], [chipTone(T, .12 * T.r, 'pulse', 1320, 1320, 1), 1, .05]]); },
  }, function (chs, T, s) { chs.forEach(function (b) { D.gain(b, .8 / Math.max(.05, D.peak([b]))); if (s.crunch) D.crush(b, 7 - s.crunch * 4.8, 1 + s.crunch * 5); }); });

  function snareShell(T, s, wires) { return T.sum([[T.skin(.16 * T.r, 255, 186, .01), .7], [T.bars(.13 * T.r, [[331, .5, 1], [472, .3, .8], [618, .22, .6], [905, .12, .4]]), .9], [T.hiss(.24 * T.r, 'band', 3200, .45, { at: .0015 }), wires], [T.hiss(.15 * T.r, 'high', 6000, .6), wires * .45], [T.click(.007, 2600), .3 + s.punch * .8 * T.v]]); }
  function tomShell(T, s, f, sec) { return T.sum([[T.skin(sec * T.r, f * (1.25 + s.punch * .35), f, .035), 1], [T.bars(sec * T.r, [[f * 1.59, .35, .45], [f * 2.14, .22, .3], [f * 2.65, .12, .2]]), 1], [T.click(.01, 2400), s.punch * .5 * T.v], [T.hiss(.08, 'low', f * 5, .7), .2]]); }
  kit('kit-rock', 'Rock kit', 'Real wooden drums and metal cymbals in a room', { room: pct('Room', 'How much of the room you hear', .35) }, {
    kick: function (T, s) { return T.sum([[T.skin(.32 * T.r, 120 + s.punch * 60, 60, .018, { flat: .015 }), 1], [T.bars(.16 * T.r, [[104, .5, 1], [168, .25, .7], [290, .12, .4]]), 1], [T.click(.009, 3300, 1), .3 + s.punch * 1.1 * T.v], [T.hiss(.03, 'low', 800, .8), .3]]); },
    snare: function (T, s) { return snareShell(T, s, .7); }, clap: function (T) { return T.clap([0, .006, .015, .026], 1600, .9, .1 * T.r); },
    hat: function (T) { return T.sum([[T.plate(.08 * T.r, 2800, 13000, 30, { seed: 31, air: 7000, wash: .5 }), 1], [T.click(.005, 5000), .25 * T.v]]); }, open: function (T) { return T.plate(.7 * T.r, 2300, 13000, 40, { seed: 31, air: 6000, wash: .5 }); },
    tom1: function (T, s) { return tomShell(T, s, 158, .5); }, tom2: function (T, s) { return tomShell(T, s, 86, .7); },
    crash: function (T) { return [41, 42].map(function (q) { return T.plate(2.4 * T.r, 420, 13000, 52, { seed: q, air: 4500, wash: .35, tilt: .15, at: .003 }); }); },
    ride: function (T) { return T.sum([[T.plate(1.9 * T.r, 700, 11000, 40, { seed: 51, air: 7000, wash: .07, tilt: .05 }), .6], [T.bars(.7 * T.r, [[2870, .5, 1], [3710, .4, .8], [5140, .4, .5], [7320, .3, .3]]), .7], [T.click(.005, 5500), .4]]); },
    shaker: function (T) { return T.sum([[T.hiss(.03, 'band', 6000, .9, { at: .008 }), .5], [T.hiss(.08 * T.r, 'band', 6800, .9, { at: .008 }), 1, .014], [T.hiss(.05 * T.r, 'band', 5600, .9, { at: .015 }), .3, .07]]); }, perc: function (T) { return T.sum([[T.bars(.35 * T.r, [[562, 1, 1], [845, .8, .8], [1540, .3, .4], [2280, .25, .3], [3110, .15, .2]]), 1], [T.click(.006, 3000), .5]]); },
  }, function (chs, T, s, x) { var long = { crash: 1, ride: 1 }[x.row]; if (s.room && !long) return T.room(chs[0], .25 + s.room * .7, .35, s.room * (x.row === 'kick' ? .3 : .5)); });

  /* A brush drawn across the skin: noise that swells and fades. */
  function swish(T, sec, cut, peakAt) { var n = T.x.n(sec), b = D.filter(D.noise(n, T.x.rnd), T.sr, 'band', cut, .55), w = D.drift(n, T.sr, 45, T.x.rnd); D.multiply(b, w); return D.multiply(b, D.points(n, T.sr, [[0, 0], [sec * peakAt, 1], [sec, 0]], 1.8)); }
  kit('kit-brush', 'Brush kit', 'Soft jazz drums played with wire brushes', { swish: pct('Swish', 'How much the brushes sweep across the skin', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin(.28 * T.r, 90, 64, .03, { at: .003 }), 1], [T.bars(.14 * T.r, [[118, .4, 1], [190, .2, .6]]), 1], [T.hiss(.03, 'low', 420 + s.punch * 900, .8), .3 + s.punch * .3]]); },
    snare: function (T, s) { return T.sum([[T.hiss(.09 * T.r, 'band', 3400, .5, { at: .003 }), .7 + s.punch * .4], [swish(T, .3 * T.r, 4200, .22), s.swish * .95], [T.bars(.09 * T.r, [[205, .35, 1], [340, .2, .7]]), .5]]); },
    clap: function (T, s) { return T.sum([[T.hiss(.05 * T.r, 'band', 2300, .7), 1], [T.hiss(.05 * T.r, 'band', 2600, .7), .6, .012], [T.bars(.07 * T.r, [[230, .4, 1], [390, .3, .7]]), .8]]); },
    hat: function (T) { return T.plate(.055 * T.r, 1900, 9000, 26, { seed: 61, air: 5000, wash: .3, at: .004 }); }, open: function (T) { return T.plate(.5 * T.r, 1700, 10000, 34, { seed: 61, air: 5000, wash: .35, at: .008 }); },
    tom1: function (T, s) { return T.sum([[T.skin(.42 * T.r, 150, 138, .05, { at: .002 }), 1], [T.bars(.3 * T.r, [[219, .2, .5]]), 1], [T.hiss(.05, 'band', 2600, .5, { at: .003 }), .25 + s.swish * .4]]); }, tom2: function (T, s) { return T.sum([[T.skin(.5 * T.r, 92, 82, .05, { at: .002 }), 1], [T.bars(.35 * T.r, [[131, .2, .5]]), 1], [T.hiss(.05, 'band', 2200, .5, { at: .003 }), .25 + s.swish * .4]]); },
    crash: function (T) { return [71, 72].map(function (q) { return T.plate(2.2 * T.r, 350, 9000, 46, { seed: q, air: 5000, wash: .3, tilt: -.05, at: .05 }); }); }, ride: function (T, s) { return T.sum([[T.plate(1.7 * T.r, 600, 9000, 36, { seed: 73, air: 6000, wash: .1, tilt: -.05, at: .003 }), 1], [T.bars(.5 * T.r, [[2510, .3, 1], [3370, .2, .7]]), .6], [T.hiss(.04, 'high', 5000, .6), s.swish * .3]]); },
    shaker: function (T, s) { return swish(T, (.1 + s.swish * .22) * T.r, 4800, .22); }, perc: function (T) { return T.sum([[T.bars(.07 * T.r, [[830, 1, 1], [1720, .6, .7], [2540, .3, .5]]), 1], [T.bars(.09, [[210, .4, 1]]), 1], [T.click(.004, 3000), .4]]); },
  });

  function handDrum(T, f, sec, slap, tap) { return T.sum([[T.skin(sec * T.r, f * 1.12, f, .02, { at: .0015 }), 1.1 - slap * .5], [T.bars(sec * T.r, [[f * 1.59, .35, .45], [f * 2.14, .25, .35], [f * 2.92, .15, .25]]), 1 + slap * 2], [T.hiss(.035, 'band', 1500 + slap * 1800, .8), tap + slap * .4]]); }
  function jingles(T, sec, n) { var p = [], i; for (i = 0; i < n; i++) p.push([T.plate(sec * T.r * (.6 + .4 * T.x.rnd()), 4200, 12500, 12, { seed: 80 + i, air: 8000, wash: .12 }), .9 - i * .12, i * .013 + T.x.rnd() * .006]); return T.sum(p); }
  kit('kit-hand', 'Hand drums', 'Congas, bongos, wood and jingles played by hand', { slap: pct('Slap', 'Gentle palms, or sharp slaps', .45) }, {
    kick: function (T, s) { return T.sum([[T.skin(.36 * T.r, 100, 72, .025, { at: .002 }), 1], [T.bars(.18 * T.r, [[128, .4, 1], [236, .25, .6], [410, .12, .4]]), 1], [T.hiss(.04, 'low', 600 + s.punch * 2500, .8), .15 + s.punch * .9]]); }, snare: function (T, s) { return T.sum([[T.bars(.17 * T.r, [[345, .5, 1], [548, .6, .8], [790, .5, .6], [1160, .35, .45], [1630, .2, .35]]), .8 + s.slap * .5], [T.hiss(.05 * T.r, 'band', 2400, .6), .5 + s.slap * .7]]); },
    clap: function (T) { return T.clap([0, .004], 1250, 1.7, .07 * T.r); }, hat: function (T) { return T.sum([[T.bars(.045 * T.r, [[1900, .5, 1], [3100, .5, .8], [4700, .4, .6]]), .8], [T.hiss(.03 * T.r, 'high', 5500, .7), .6]]); }, open: function (T) { return jingles(T, .3, 3); },
    tom1: function (T, s) { return handDrum(T, 345, .22, s.slap, .1 + s.punch * .6); }, tom2: function (T, s) { return handDrum(T, 196, .4, s.slap * .7, .1 + s.punch * .6); },
    crash: function (T) { var p = [], i; for (i = 0; i < 16; i++) p.push([T.bars(1.1 * T.r, [[5200 * Math.pow(.945, i), .4, 1], [5200 * Math.pow(.945, i) * 2.7, .12, .4]]), .5 + T.x.rnd() * .4, i * .045 + T.x.rnd() * .012]); return T.sum(p); }, ride: function (T) { return T.sum([[T.bars(1.5 * T.r, [[2480, .5, 1], [4130, .35, .7], [6890, .3, .5], [9350, .15, .3]]), 1], [T.click(.003, 6000), .3]]); },
    shaker: function (T) { return T.sum([[T.hiss(.09 * T.r, 'band', 5200, .8, { at: .016 }), 1], [T.hiss(.07 * T.r, 'band', 6200, .8, { at: .012 }), .45, .075]]); }, perc: function (T) { return T.sum([[T.bars(.11 * T.r, [[985, 1, 1], [1530, .3, .5], [2720, .25, .3]]), 1], [T.click(.004, 2500), .4]]); },
  });

  function bigDrum(T, s, f, sec) { return T.sum([[T.skin(sec * T.r, f * (1.5 + s.punch * .5), f, .03, { at: .0015, flat: .03, sat: .15 }), 1], [T.bars(sec * T.r, [[f * 1.59, .5, .55], [f * 2.14, .35, .4], [f * 2.65, .25, .3], [f * 3.5, .16, .2]]), 1], [T.hiss(.12, 'low', f * 9, .7), .35], [T.click(.012, 1700), s.punch * 1.1 * T.v]]); }
  kit('kit-epic', 'Epic drums', 'Giant war drums in a huge hall', { hall: pct('Hall', 'How big and far the hall sounds', .5) }, {
    kick: function (T, s) { return bigDrum(T, s, 52, .95); }, snare: function (T, s) { return T.sum([[snareShell(T, s, .75), 1], [snareShell(T, s, .75), .6, .011], [snareShell(T, s, .7), .45, .019]]); }, clap: function (T, s) { return T.sum([0, .007, .016, .022].map(function (g, i) { return [T.bars(.06, [[1150 + i * 140, 1, 1], [2300 + i * 210, .6, .6], [3900, .3, .4]]), .8, g]; }).concat([[T.click(.02, 2600), .5]])); },
    hat: function (T) { return T.sum([[T.bars(.03, [[2100, .6, 1], [3650, .5, .8]]), .7], [T.hiss(.035 * T.r, 'high', 5000, .7), .5]]); }, open: function (T) { return T.plate(.9 * T.r, 1500, 11000, 34, { seed: 91, air: 5000, wash: .4 }); }, tom1: function (T, s) { return bigDrum(T, s, 128, .6); }, tom2: function (T, s) { return bigDrum(T, s, 78, .8); },
    crash: function (T) { return T.sum([[T.plate(3 * T.r, 180, 11000, 60, { seed: 95, air: 3500, wash: .4, tilt: .05, at: .012 }), 1], [T.skin(.8, 80, 48, .05), .5]]); }, ride: function (T) { return T.plate(2.6 * T.r, 95, 3800, 44, { seed: 97, air: 4000, wash: .02, tilt: -.25, at: .02 }); },
    shaker: function (T) { return T.sum([[T.hiss(.13 * T.r, 'band', 4500, .7, { at: .018 }), 1], [T.hiss(.11 * T.r, 'band', 5400, .7, { at: .02 }), .5, .1]]); }, perc: function (T) { return T.sum([[T.bars(.6 * T.r, [[740, .7, .7], [1210, .8, 1], [2050, .6, .7], [3180, .5, .5], [4630, .35, .35], [6900, .2, .2]]), 1], [T.click(.005, 4000), .7]]); },
  }, function (chs, T, s, x) { if (s.hall) return T.room(chs[0], .6 + s.hall * 2, .45, s.hall * ({ kick: .5, tom1: .5, tom2: .5, crash: .25, ride: .3, perc: .3 }[x.row] || .55), 110); });

  function stutter(T, b, gaps, fade) { var g = 1, t = 0; return T.sum(gaps.map(function (d) { var p = [b, g, t]; t += d; g *= fade; return p; })); }
  kit('kit-glitch', 'Glitch kit', 'Broken digital clicks, zaps and stutters', { chaos: pct('Stutter', 'Hits repeat and trip over themselves', .4), crush: pct('Data loss', 'Fewer steps in the sound, rough and broken', .35) }, {
    kick: function (T, s) { return T.sum([[T.skin(.3 * T.r, 900 + s.punch * 2400, 48, .011, { sat: .6, fm: .8 }), 1], [T.click(.003, 7000), .6]]); }, snare: function (T, s) { return T.sum([[T.skin(.1 * T.r, 1400, 230, .012, { fm: 3 }), .7], [stutter(T, T.hiss(.05 * T.r, 'high', 2500, .8), [.022, .022, .022], .55 + s.chaos * .3), .4 + s.punch * .3]]); },
    clap: function (T, s) { var k = Math.round(2 + s.chaos * 7), g = [], i; for (i = 0; i < k; i++) g.push(.03 * Math.pow(.8, i)); return stutter(T, T.hiss(.025 * T.r, 'band', 1900, 1.4), g, .93); }, hat: function (T) { return T.sum([[T.skin(.02 * T.r, 9000, 5200, .004, { fm: 2 }), .6], [T.hiss(.014 * T.r, 'high', 8000, .7), .8]]); },
    open: function (T, s) { var g = [], i, k = 4 + Math.round(s.chaos * 6); for (i = 0; i < k; i++) g.push(.026); return stutter(T, T.hiss(.024, 'high', 6000, 1), g, .82 + Math.min(.1, T.r * .05)); }, tom1: function (T) { return T.skin(.2 * T.r, 1500, 260, .03, { fm: 2.4 }); }, tom2: function (T) { return T.skin(.26 * T.r, 800, 120, .035, { fm: 2.4 }); },
    crash: function (T, s) { var n = T.x.n(.95 * T.r), b = D.filter(D.noise(n, T.x.rnd), T.sr, 'high', function (t) { return 1200 + 7000 * t / (.95 * T.r); }, 1), i, gate = Math.round(T.sr * .045); for (i = 0; i < n; i++) b[i] *= Math.pow(1 - i / n, 2) * (Math.floor(i / gate) % 3 === 2 ? 1 - s.chaos * .85 : 1); return tailOff(b, T.sr, .02); },
    ride: function (T) { return T.sum([[T.skin(.5 * T.r, 3100, 3100, 1, { fm: 2.2 }), .7], [T.skin(.3 * T.r, 4650, 4650, 1, { fm: 1.4 }), .4]]); }, shaker: function (T, s) { var p = [], i, k = 4 + Math.round(s.chaos * 6); for (i = 0; i < k; i++) p.push([T.click(.004, 4000 + T.x.rnd() * 7000, 2), .4 + T.x.rnd() * .6, .09 * T.x.rnd() * T.r]); return T.sum(p); },
    perc: function (T, s) { var p = [], i, k = 2 + Math.round(s.chaos * 4), f; for (i = 0; i < k; i++) { f = 500 * Math.pow(2, Math.floor(T.x.rnd() * 9) / 3); p.push([T.skin(.05 * T.r, f * 1.02, f, .01, { fm: 1.5 }), .8, i * .032]); } return T.sum(p); },
  }, function (chs, T, s) { chs.forEach(function (b) { D.gain(b, .85 / Math.max(.05, D.peak([b]))); if (s.crush) D.crush(b, 9 - s.crush * 6.5, 1 + s.crush * 9); }); });
});
