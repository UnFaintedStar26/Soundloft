/* Weather, water, fire, animals and places. Loops here are built in a circle from the start
   (events near the end ring on into the beginning), so every loop maker says seamless: true. */
Soundloft.define('makers/nature', function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2, clamp = SL.clamp;

  /* ---- small helpers ---- */
  function part(label, tip, value, section, o) { o = o || {}; return { label: label, tip: tip, value: value, min: o.min || 0, max: o.max === undefined ? 1 : o.max, step: o.step || .01, unit: o.unit || '%', section: section }; }
  function choice(label, tip, value, section, options) { return { label: label, tip: tip, value: value, options: options, section: section }; }
  function between(r, a, b) { return a + (b - a) * r(); }
  function spread(r, a, b) { return a * Math.pow(b / a, r()); }
  function pick(r, list) { return list[Math.floor(r() * list.length)]; }
  function size(x, seconds) { return x.size || x.n(seconds); }                   // a place bed asks its parts for one shared length
  function pair(n) { return [D.buffer(n), D.buffer(n)]; }
  /* Slow random curve from 0 to 1 that ends where it began. */
  function drift(n, sr, rate, r) {
    var k = Math.max(2, Math.round(rate * n / sr)), p = [], b = D.buffer(n), i, j, f, step = k / n, a, d, end;
    for (i = 0; i < k; i++) p.push(r());
    for (i = 0, j = 0; j < k; j++) { a = p[j]; d = p[(j + 1) % k] - a; end = j === k - 1 ? n : Math.ceil((j + 1) / step); for (; i < end; i++) { f = i * step - j; b[i] = a + d * f * f * (3 - 2 * f); } }
    return b;
  }
  /* Like drift, but it always goes up and down in turn, so no single gust gives the loop away. */
  function swells(n, sr, rate, r) {
    var k = Math.max(2, Math.round(rate * n / sr)) * 2, p = [], at = [], b = D.buffer(n), i, j = 0, q, z, f;
    for (i = 0; i < k; i++) { p.push(i % 2 ? between(r, .62, 1) : between(r, .02, .38)); at.push((i + (i ? between(r, -.28, .28) : 0)) / k * n); }
    p.push(p[0]); at.push(n);
    for (i = 0; i < n; i++) { while (i >= at[j + 1]) j++; q = at[j]; z = at[j + 1]; f = (i - q) / (z - q); b[i] = p[j] + (p[j + 1] - p[j]) * f * f * (3 - 2 * f); }
    return b;
  }
  /* Fresh noise is slow to make, so white and pink are made once per sound and then started from a new random place each time. */
  function hiss(x, m, color) {
    if (color === 'brown') return D.noise(m, x.rnd, color);
    var pool = x.pool = x.pool || {}, key = color + m, b, o; if (!pool[key]) return (pool[key] = D.noise(m, x.rnd, color)).slice();
    b = new Float32Array(m); o = Math.floor(m * (.05 + .9 * x.rnd())); b.set(pool[key].subarray(o)); b.set(pool[key].subarray(0, o), m - o); return b;
  }
  /* Looping noise. steps: [[filter type, cut, q], ...]. A cut may be a function of the place in the loop (samples). */
  function bed(x, n, color, steps) {
    var c = Math.min(Math.round(.4 * x.sr), n >> 2), b = hiss(x, n + c, color);
    steps.forEach(function (s) { var f = s[1]; D.filter(b, x.sr, s[0], typeof f === 'function' ? function (t) { return f(Math.round(t * x.sr) % n); } : f, s[2] || .6); });
    return D.loopify([b], x.sr, c / x.sr)[0];
  }
  function wide(x, n, color, steps, level) {
    return [0, 1].map(function (c) { var b = bed(x, n, color, typeof steps === 'function' ? steps(c) : steps), i; if (level) for (i = 0; i < n; i++) b[i] *= level(i, c); return b; });
  }
  function power(chs) { var s = 0, c, i, b; for (c = 0; c < chs.length; c++) { b = chs[c]; for (i = 0; i < b.length; i += 3) s += b[i] * b[i]; } return Math.sqrt(s * 3 / chs.length / chs[0].length); }
  /* Mix a layer in at a known level, whatever its own level was. */
  function blend(out, layer, level) {
    var g = level / Math.max(1e-6, power(layer)), c, i, a, b, mid;
    for (c = 0; c < 2; c++) { a = out[c]; b = layer[c]; mid = 0; for (i = 0; i < b.length; i++) mid += b[i]; mid /= b.length; for (i = 0; i < a.length; i++) a[i] += (b[i] - mid) * g; }
    return out;
  }
  /* Clicky layers: hold back the few tallest spikes so the rest is not drowned when the loudness is evened out. */
  function tame(chs, tall) { var k = 1 / Math.max(1e-6, power(chs) * tall); chs.forEach(function (b) { for (var i = 0; i < b.length; i++) if (b[i]) b[i] = Math.tanh(b[i] * k); }); return chs; }
  /* Cut the silence off the end of a one-shot. */
  function trim(out, sr) { var n = out[0].length, limit = D.peak(out) * .0018, i = n - 1; while (i > 400 && Math.abs(out[0][i]) < limit && Math.abs(out[1][i]) < limit) i--; i = Math.min(n, i + Math.round(sr * .03)); return out.map(function (b) { return b.slice(0, i); }); }
  /* Drop a small sound into a stereo pair, wrapping round the end. once = true cuts it off instead. */
  function put(out, g, at, level, pan, once) {
    var L = out[0], R = out[1], n = L.length, a = (clamp(pan || 0, -1, 1) + 1) * Math.PI / 4, l = Math.cos(a) * level, r = Math.sin(a) * level, j = Math.floor(at), i;
    j = once ? Math.max(0, j) : ((j % n) + n) % n;
    for (i = 0; i < g.length; i++) { if (j >= n) { if (once) return; j = 0; } L[j] += g[i] * l; R[j] += g[i] * r; j++; }
  }
  /* Scatter events at random, about perSec of them, thicker where the curve (0 to 1) is high. */
  function scatter(x, n, perSec, curve, fn) { var k = Math.round(perSec * n / x.sr), i, at; for (i = 0; i < k; i++) { at = x.rnd() * n; if (!curve || x.rnd() < curve[Math.floor(at)]) fn(at, i); } }
  /* The echo of a space, folded round for loops. */
  function space(out, x, seconds, damp, wet, once) {
    var n = out[0].length, m = D.buffer(n), i, w; for (i = 0; i < n; i++) m[i] = (out[0][i] + out[1][i]) * .5;
    if (once) D.filter(m, x.sr, 'high', 70, .6); else loopLow(m, x.sr, 70, 'high');           // keeps mud out, and the loop join clean
    w = D.room(m, x.sr, seconds, damp, x.rnd); D.mix(out[0], w[0], 0, wet, !once); D.mix(out[1], w[1], 0, wet, !once); return out;
  }
  function longer(out, extra) { return out.map(function (b) { var o = D.buffer(b.length + extra); o.set(b); return o; }); }
  /* Curve through points [[0 to 1, value], ...] with rounded corners. log = true for pitches. */
  function glide(n, pts, log) {
    var b = D.buffer(n), j = 0, i, u, p, q, f;
    for (i = 0; i < n; i++) {
      u = i / n; while (j < pts.length - 2 && u >= pts[j + 1][0]) j++;
      p = pts[j]; q = pts[j + 1] || p; f = clamp((u - p[0]) / Math.max(1e-6, q[0] - p[0]), 0, 1); f = f * f * (3 - 2 * f);
      b[i] = log ? p[1] * Math.pow(q[1] / p[1], f) : p[1] + (q[1] - p[1]) * f;
    }
    return b;
  }

  /* ---- grains: the tiny sounds that rain, fire and water are made of ---- */
  /* A ringing air bubble. Small ones are high and short, big ones low and long, and the pitch climbs as they reach the top. */
  function bubble(sr, f, rise) {
    var d = .043 * f + .0014 * Math.pow(f, 1.5), n = Math.round(Math.min(.45, 6 / d) * sr), b = D.buffer(n), a = Math.max(4, sr * .35 / f), p = 0, i, t;
    for (i = 0; i < n; i++) { t = i / sr * d; b[i] = Math.sin(p) * Math.exp(-t) * (i < a ? i / a : 1) * Math.min(1, (n - i) / 40); p += TAU * Math.min(.45, f * (1 + rise * t) / sr); }
    return b;
  }
  function tick(sr, r, hz, q, seconds) {
    var n = Math.round(seconds * sr * 1.3) + 40, b = D.noise(n, r), i, k = 5 / (seconds * sr);
    for (i = 0; i < n; i++) b[i] *= Math.exp(-k * i) * Math.min(1, (n - i) / 40);
    D.filter(b, sr, 'band', hz, q); return b;
  }
  function knock(sr, r, tones, seconds, click) {
    var n = Math.round(seconds * sr * 1.3), b = D.modes(n, sr, tones.map(function (f, i) { return { f: f * between(r, .97, 1.03), a: 1 / (1 + i * .5) * between(r, .5, 1), d: seconds / (1 + i * .35) }; })), c;
    if (click) { c = tick(sr, r, clamp(tones[0] * 5, 1500, 7000), .6, .003); D.mix(b, c, 0, click); }
    D.fades([b], sr, .0002, Math.min(.01, seconds * .2)); return b;
  }
  function bank(count, fn) { var a = [], i; for (i = 0; i < count; i++) a.push(fn((i + .5) / count, i)); return a; }

  /* ---- Wind ---- */
  SL.maker({
    id: 'wind', name: 'Wind', group: 'Weather', tip: 'Moving air, from a light breeze to a storm, with gusts, whistles, trees and blowing snow', loop: true, seamless: true,
    loud: function (s) { return .5 + s.strength * .65; },
    settings: {
      strength: part('Strength', 'From a light breeze to a storm', .4, 'Air'),
      gusts: part('Gusts', 'How much the wind swells and drops', .6, 'Air'),
      pace: part('Gust speed', 'Long slow swells, or quick restless ones', .3, 'Air'),
      deep: part('Low rumble', 'The deep push of heavy wind', .4, 'Air'),
      whistle: part('Whistle', 'Thin whistling around edges and wires', 0, 'Color'),
      note: part('Whistle pitch', 'How high the whistle and the moan sit', 84, 'Color', { min: 66, max: 102, step: 1, unit: 'note' }),
      moan: part('Moan', 'The hollow sound of wind through a gap or a doorway', 0, 'Color'),
      trees: part('Trees', 'Leaves and branches hissing in the gusts', 0, 'Color'),
      grit: part('Snow or sand', 'Fine dry grains blown along the ground', 0, 'Color'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, slow = swells(n, sr, .13 + s.pace * .75, r), quick = drift(n, sr, .9 + s.pace * 3, r), shake = drift(n, sr, 6 + s.strength * 10, r), g = D.buffer(n), i, e, out = pair(n), hz = D.hz(s.note), wander, tex;
      for (i = 0; i < n; i++) { e = slow[i] * .74 + quick[i] * .26; e = (1 - s.gusts) * .55 + s.gusts * e * e * 1.9; g[i] = e * (1 - (.15 + s.strength * .4) * shake[i] * s.gusts); }
      function at(i, c) { return g[(i + c * Math.round(sr * .17)) % n]; }
      blend(out, wide(x, n, 'pink', function (c) { return [['low', function (i) { return 170 + (260 + 2300 * s.strength) * at(i, c); }, .6], ['high', 55 + (1 - s.deep) * 120, .6]]; }, at), 1 - .4 * Math.max(s.moan, s.whistle * .7));
      if (s.deep > 0) blend(out, wide(x, n, 'brown', [['low', 150, .7], ['high', 35, .7]], function (i, c) { return at(i, c) * (.6 + shake[i]); }), s.deep * s.deep * 1.3);
      if (s.strength > .05) blend(out, wide(x, n, '', function (c) { return [['band', function (i) { return 500 + 1500 * at(i, c); }, .55]]; }, function (i, c) { var a = at(i, c); return a * Math.sqrt(a); }), s.strength * .32);
      if (s.whistle > 0) [[1, 34], [1.52, 26]].forEach(function (w, k) {
        wander = drift(n, sr, .7 + s.pace * 2, r);
        blend(out, wide(x, n, '', function (c) { return [['band', function (i) { return hz * w[0] * (.72 + .3 * at(i, c) + .16 * wander[i]); }, w[1]]]; }, function (i, c) { var a = at(i, c); return a * a * (.3 + wander[i]); }), s.whistle * (k ? .3 : .75));
      });
      if (s.moan > 0) [[.25, 16], [.508, 14], [.79, 12]].forEach(function (w, k) {
        wander = drift(n, sr, .5 + s.pace, r);
        blend(out, wide(x, n, 'pink', function (c) { return [['band', function (i) { return hz * w[0] * (.82 + .2 * at(i, c) + .1 * wander[i]); }, w[1]]]; }, function (i, c) { var a = at(i, c); return a * Math.sqrt(a) * (.4 + wander[i]); }), s.moan * [1.25, .8, .45][k]);
      });
      if (s.trees > 0) { tex = drift(n, sr, 38, r); blend(out, wide(x, n, '', [['band', 3300, .45], ['high', 900, .6]], function (i, c) { var a = at(i, c); return a * (.25 + a) * (.35 + tex[(i + c * 9000) % n]); }), s.trees * 1.1); }
      if (s.grit > 0) { tex = drift(n, sr, 3.2, r); wander = drift(n, sr, 70, r); blend(out, wide(x, n, '', [['high', 4200, .6], ['low', 9500, .6]], function (i, c) { var a = at(i, c), v = tex[(i + c * Math.round(sr * .3)) % n]; return a * (.15 + v * v * 1.3) * (.4 + wander[i]); }), s.grit * .75); }
      return out;
    },
  });

  /* ---- Rain ---- */
  var surfaces = [['ground', 'Open ground'], ['puddles', 'Puddles'], ['leaves', 'Leaves'], ['roof', 'Roof'], ['tin', 'Tin roof'], ['tent', 'Tent'], ['window', 'Window'], ['umbrella', 'Umbrella']];
  /* One drop landing. u from 0 (small) to 1 (big). */
  function dropOn(surface, sr, r, u, big) {
    var k = Math.pow(2, (.5 - big) * 1.4) * Math.pow(2, (.5 - u) * .9), b;
    if (surface === 'puddles') { b = bubble(sr, clamp(spread(r, 900, 4200) * k, 300, 9000), between(r, .05, .16)); D.mix(b, tick(sr, r, 5200, .6, .0016), 0, .5); return b; }
    if (surface === 'leaves') { b = tick(sr, r, between(r, 1300, 3600) * k, 1.1, between(r, .004, .012) / k); D.mix(b, knock(sr, r, [between(r, 420, 950) * k], .02, 0), 0, 1.2); return b; }
    if (surface === 'roof') return knock(sr, r, [between(r, 260, 520) * k, between(r, 640, 980) * k, between(r, 1300, 1900) * k], between(r, .022, .05), 1.6);
    if (surface === 'tin') return knock(sr, r, [between(r, 620, 1100) * k, between(r, 1500, 2300) * k, between(r, 2600, 3900) * k, between(r, 4300, 6200) * k], between(r, .05, .16), 1.2);
    if (surface === 'tent') { b = knock(sr, r, [between(r, 130, 260) * k, between(r, 300, 460) * k], between(r, .03, .06), 0); D.mix(b, tick(sr, r, 2300 * k, .8, .005), 0, 1.5); return b; }
    if (surface === 'umbrella') { b = knock(sr, r, [between(r, 300, 480) * k, between(r, 700, 900) * k], between(r, .014, .03), 0); D.mix(b, tick(sr, r, 3400 * k, 1, .004), 0, 2); return b; }
    if (surface === 'window') return knock(sr, r, [between(r, 1500, 2400) * k, between(r, 3100, 5200) * k], between(r, .008, .022), 1.1);
    b = tick(sr, r, between(r, 1800, 5200) * k, .8, between(r, .002, .006) / k); if (u > .7) D.mix(b, bubble(sr, spread(r, 1200, 3000) * k, .1), 0, .35); return b;
  }
  /* The even wash of all the drops too far away to hear one by one. */
  var washOf = { ground: [900, 7000], puddles: [1400, 9500], leaves: [600, 4200], roof: [220, 2600], tin: [700, 6000], tent: [150, 2400], window: [500, 3200], umbrella: [300, 3400] };
  SL.maker({
    id: 'rain', name: 'Rain', group: 'Weather', tip: 'Real falling drops on a surface you choose, over the wash of rain further away', loop: true, seamless: true,
    loud: function (s) { return .5 + s.heavy * .55; },
    settings: {
      heavy: part('Heaviness', 'From a few drops to a downpour', .4, 'Rain'),
      drop: part('Drop size', 'Fine drizzle, or fat heavy drops', .4, 'Rain'),
      swell: part('Swells', 'The rain comes and goes in waves', .3, 'Rain'),
      surface: choice('Falls on', 'What the drops near you land on', 'ground', 'Surface', surfaces),
      near: part('Near drops', 'How clearly you hear single drops', .55, 'Surface'),
      wash: part('Far rain', 'The steady hiss of rain all around', .55, 'Surface'),
      bright: part('Brightness', 'Dull and soft, or crisp and hissing', .5, 'Surface'),
      gutter: part('Gutter drips', 'Drips and trickles falling from an edge', 0, 'Surface'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), near = pair(n), w = washOf[s.surface], b2 = Math.pow(4, s.bright - .5), sw = drift(n, sr, .35, r), fine = drift(n, sr, 5, r), dens = D.buffer(n), rate = 14 * Math.pow(75, s.heavy) * Math.pow(2, .5 - s.drop), drops, i, spots, sp, k;
      for (i = 0; i < n; i++) { sw[i] = 1 - s.swell * .8 * (1 - sw[i]); dens[i] = sw[i] * (.6 + .4 * fine[i]); }
      if (s.wash > 0) {
        blend(out, wide(x, n, 'pink', [['high', w[0] * .5, .6], ['low', w[1] * b2, .6]], function (i, c) { return sw[(i + c * 4000) % n] * (.85 + .15 * fine[i]); }), s.wash * (.25 + s.heavy * .8) * .9);
        blend(out, wide(x, n, '', [['band', 6800 * Math.sqrt(b2), .5]], function (i) { return sw[i]; }), s.wash * (.1 + s.heavy * .5) * 1.4 * s.bright);
      }
      if (s.near > 0) {
        drops = bank(56, function (u) { return dropOn(s.surface, sr, r, u, s.drop); });
        scatter(x, n, Math.min(1100, rate), dens, function (at) { var v = r(); put(near, pick(r, drops), at, .12 + v * v * v * v * 1.6, between(r, -.95, .95)); });
        // Few drops stay loud one by one, many drops add up, so level them by how busy it is.
        blend(out, tame(near, 20), s.near * (1.15 - s.wash * .2));
      }
      if (s.gutter > 0) {
        near = pair(n); spots = 2 + Math.round(s.gutter * 3);
        for (sp = 0; sp < spots; sp++) (function (hz, pan, m) { for (k = 0; k < m; k++) { put(near, bubble(sr, hz * between(r, .9, 1.15), .14), (k + sp / spots + between(r, -.12, .12)) / m * n, between(r, .5, 1), pan); if (r() < .5) put(near, bubble(sr, hz * between(r, 1.4, 2.4), .1), (k + sp / spots) / m * n + sr * between(r, .02, .07), .4, pan); } })(spread(r, 650, 1700), between(r, -.7, .7), Math.round(n / sr * (1.1 + s.gutter * 3) * between(r, .7, 1.3)));
        blend(out, near, s.gutter * .55);
      }
      return out;
    },
  });

  /* ---- Hail and sleet ---- */
  SL.maker({
    id: 'hail', name: 'Hail', group: 'Weather', tip: 'Ice falling and bouncing, from soft sleet to big stones', loop: true, seamless: true, loud: function (s) { return .6 + s.amount * .4; },
    settings: {
      amount: part('Amount', 'How many pieces of ice fall', .5, 'Ice'),
      stone: part('Stone size', 'Tiny sleet, or heavy stones', .4, 'Ice'),
      bounce: part('Bounce', 'Each stone skips a few times after it lands', .5, 'Ice'),
      surface: choice('Falls on', 'What the ice hits', 'stone', 'Surface', [['stone', 'Stone'], ['roof', 'Roof'], ['tin', 'Metal'], ['grass', 'Grass'], ['window', 'Glass']]),
      wash: part('Far hail', 'The rattling hiss all around', .45, 'Surface'),
      wet: part('Wet', 'Mixes in rain', .15, 'Surface'),
      swell: part('Swells', 'The hail comes and goes in waves', .3, 'Surface'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 8), r = x.rnd, out = pair(n), near = pair(n), far = pair(n), k = Math.pow(2, (.4 - s.stone) * 2.2), sw = drift(n, sr, .5, r), i, hits, small;
      var tones = { stone: [1900, 3400, 5600], roof: [330, 760, 1500], tin: [560, 1370, 2380, 3900, 5600], grass: [210, 420], window: [1700, 3300, 4900] }[s.surface], ring = { stone: .012, roof: .045, tin: .2, grass: .02, window: .035 }[s.surface];
      for (i = 0; i < n; i++) sw[i] = 1 - s.swell * .85 * (1 - sw[i]);
      hits = bank(40, function () { return knock(sr, r, tones.map(function (f) { return Math.min(f * k * between(r, .8, 1.25), sr * .42); }), ring * between(r, .6, 1.3), s.surface === 'grass' ? .7 : 1.8); });
      small = bank(40, function () { return tick(sr, r, between(r, 2600, 7600) * Math.sqrt(k), 1.6, between(r, .0015, .004)); });
      scatter(x, n, 5 * Math.pow(28, s.amount) * (1.5 - s.stone), sw, function (at) {
        var v = r(), g = .15 + v * v * v * 1.3, pan = between(r, -.9, .9), gap = between(r, .05, .13) * (.6 + s.stone), h = Math.floor(s.bounce * 4.4 * (s.surface === 'grass' ? .4 : 1) * r() + s.bounce), j;
        for (j = 0; j <= h; j++) { put(near, pick(r, hits), at, g, pan); at += gap * sr; gap *= between(r, .5, .72); g *= .45; }
      });
      if (s.wash > 0) { scatter(x, n, 250 + s.amount * 1300, sw, function (at) { put(far, pick(r, small), at, .2 + r() * r(), between(r, -1, 1)); }); blend(out, far, s.wash * .55); blend(out, wide(x, n, 'pink', [['high', 900, .6], ['low', 8000, .6]], function (i) { return sw[i]; }), s.wash * .3); }
      if (s.wet > 0) blend(out, wide(x, n, 'pink', [['high', 500, .6], ['low', 5500, .6]], function (i) { return sw[i]; }), s.wet * .7);
      return blend(out, tame(near, 16), 1);
    },
  });

  /* ---- Thunder ---- Sound from every bend of a long crooked bolt arrives at a different moment: that is what makes the claps and the roll. */
  SL.maker({
    id: 'thunder', name: 'Thunder', group: 'Weather', tip: 'One strike of thunder, from right overhead to far over the hills', loud: function (s) { return 1.45 - s.distance * .45; },
    settings: {
      distance: part('Distance', 'Right on top of you, or miles away', .5, 'Strike'),
      crack: part('Crack', 'The sharp tearing snap at the start', .5, 'Strike'),
      claps: part('Claps', 'Extra bangs inside the roll', .5, 'Strike'),
      length: part('Length', 'How long it rolls on', .5, 'Roll'),
      deep: part('Depth', 'How much low rumble you feel', .5, 'Roll'),
      echo: part('Echo', 'Hills and walls sending it back', .4, 'Roll'),
    },
    make: function (s, x) {
      var sr = x.sr, r = x.rnd, far = s.distance, len = 2.4 + s.length * 6.5, n = x.n(len + .4), out = pair(n), dist = 60 * Math.pow(60, far), lead = .02 + far * .08, clap = D.drift(n, sr, 2.2 + 2 * r(), r), i, k, c, d, near, px = 0, py = 0, pts = [], u, g, w, env, a, low, b, t;
      for (i = 0; i < 620; i++) { px += (r() + r() - 1) * 46; py += (r() + r() - 1) * 46; pts.push([px, py, i * 5]); }
      near = Math.sqrt((dist + pts[0][0]) * (dist + pts[0][0]) + pts[0][1] * pts[0][1]); a = 0;
      pts.forEach(function (p) { p.push(Math.sqrt((dist + p[0]) * (dist + p[0]) + p[1] * p[1] + p[2] * p[2])); near = Math.min(near, p[3]); a = Math.max(a, p[3]); });
      function wave(w) { var m = Math.max(4, Math.round(w * sr)), o = D.buffer(m), j; for (j = 0; j < m; j++) o[j] = (1 - 2 * j / (m - 1)) * Math.min(1, j / 3, (m - 1 - j) / 3); return o; }
      w = bank(24, function (u) { return wave((.0016 + far * .005) * Math.pow(5, u)); });
      pts.forEach(function (p) {
        u = (p[3] - near) / Math.max(1, a - near); t = u * (len * .72); k = clap[Math.min(n - 1, Math.floor(t * sr))]; k = SL.lerp(1, k * k * k * 5, .25 + s.claps * .75);
        g = Math.exp(-u * (3.4 - far * 2)) * k * (u < .02 ? 1.6 : 1) * between(r, .3, 1);
        for (c = 0; c < 2; c++) D.mix(out[c], pick(r, w), (lead + t + between(r, 0, .012)) * sr, g * (r() < .85 ? 1 : -1));
      });
      env = D.buffer(n); d = Math.exp(-1 / (sr * (.05 + far * .12))); a = 0; for (i = 0; i < n; i++) { a = a * d + (Math.abs(out[0][i]) + Math.abs(out[1][i])) * (1 - d); env[i] = a; }
      for (c = 0; c < 2; c++) {
        // Air swallows the high part, more with distance and with time.
        D.filter(out[c], sr, 'high', 42, .7); D.filter(out[c], sr, 'low', function (t) { return (180 + 11000 * Math.pow(1 - far, 2.6)) * Math.exp(-Math.max(0, t - lead) * (1.1 - far * .7)) + 130 + 190 * (1 - far); }, .6);
      }
      blend(low = pair(n), out, 1); out = low;
      low = [0, 1].map(function () { b = D.noise(n, r, 'brown'); D.filter(b, sr, 'high', 38, .7); D.filter(b, sr, 'low', 95 + (1 - s.deep) * 260, .8); return D.multiply(b, env); });
      blend(out, low, .5 + s.deep * 1.1);
      if (s.crack > 0) {
        b = pair(n); k = tick(sr, r, 3800, .5, .004); t = (.05 + .16 * r()) * (1 + far);
        for (i = 0; i < 90; i++) { u = Math.sqrt(i / 90); put(b, w[i % 6], (lead + u * t) * sr, .15 + u * u * between(r, .2, 1), between(r, -.6, .6), true); put(b, k, (lead + u * t) * sr, between(r, 0, .5) * u, between(r, -.8, .8), true); }
        put(b, D.multiply(D.noise(sr * .5, r), D.decay(sr * .5, sr, .4, .002)), (lead + t) * sr, 1.1, 0, true);
        b.forEach(function (z) { D.filter(z, sr, 'high', 260, .6); D.filter(z, sr, 'low', 700 + 13000 * Math.pow(1 - far, 2), .6); });
        blend(out, b, s.crack * Math.pow(1 - far * .85, 1.5));
      }
      for (c = 0; c < 2; c++) { b = out[c]; k = .75 - far * .25; for (i = 0; i < n; i++) { u = i / n; b[i] = Math.tanh(b[i] * k) * Math.min(1, 1.6 * (1 - u)) * Math.min(1, i / sr / (.002 + far * far * .9)); } }
      return trim(s.echo > 0 ? space(longer(out, Math.round(s.echo * 1.6 * sr)), x, 1.2 + s.echo * 3.2, .82, s.echo * .8, true) : out, sr);
    },
  });

  /* ---- Streams and rivers ---- */
  SL.maker({
    id: 'stream', name: 'Stream', group: 'Water', tip: 'Running water made of thousands of tiny bubbles, from a trickle to a wide river', loop: true, seamless: true, loud: function (s) { return .55 + s.flow * .4; },
    settings: {
      flow: part('Flow', 'A trickle, or a lot of water', .45, 'Water'),
      size: part('Bubble size', 'High and tinkling, or low and gulping', .4, 'Water'),
      babble: part('Babble', 'How much the bubbles stand out', .7, 'Water'),
      gulp: part('Gurgle', 'Slow hollow gulps between the rocks', .3, 'Water'),
      rush: part('Rush', 'The smooth hiss of fast water', .3, 'Body'),
      deep: part('Deep body', 'The low weight of a big river', .15, 'Body'),
      splash: part('Splashes', 'Small splashes against stones', .25, 'Body'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), b = pair(n), clump = drift(n, sr, 7, r), slow = drift(n, sr, .7, r), i, base = 2600 * Math.pow(.2, s.size), hum = drift(n, sr, 16, r), set, spots = bank(7, function () { return [between(r, -.85, .85), between(r, .7, 1.4), Math.floor(r() * n)]; });
      for (i = 0; i < n; i++) clump[i] = clamp(clump[i] * 1.5 - .15, .06, 1) * (.65 + .35 * slow[i]);
      if (s.babble > 0) {
        // Big bubbles are rare and loud, small ones many and quiet. Each belongs to one of a few spots in the stream.
        set = bank(110, function (u) { var f = base * Math.pow(2, (u - .42) * 3.6); return [bubble(sr, clamp(f, 160, 11000), between(r, 0, .2) * (r() < .6 ? 1 : .2)), Math.pow(base / f, .55)]; });
        scatter(x, n, 45 + 520 * s.flow * s.flow + 90 * s.flow, 0, function (at) { var q = pick(r, spots), g, v = r(); if (r() > clump[(Math.floor(at) + q[2]) % n]) return; g = set[Math.min(109, Math.floor(Math.pow(r(), .8) * 110))]; put(b, g[0], at, g[1] * (.1 + v * v * v), q[0] + between(r, -.12, .12)); });
        blend(out, b, s.babble);
      }
      if (s.gulp > 0) { b = pair(n); scatter(x, n, 1.2 + s.gulp * 3.5, 0, function (at) { var f = base * between(r, .13, .32), m = 2 + Math.floor(r() * 5), j, pan = between(r, -.6, .6); for (j = 0; j < m; j++) { put(b, bubble(sr, clamp(f, 110, 1200), between(r, .1, .3)), at, between(r, .4, 1), pan); at += sr * between(r, .03, .09); f *= between(r, .9, 1.22); } }); blend(out, b, s.gulp * .75); }
      if (s.rush > 0) blend(out, wide(x, n, 'pink', [['high', 450, .6], ['low', 2200 + 4500 * s.flow, .5]], function (i, c) { return .7 + .5 * hum[(i + c * 5000) % n] + .3 * slow[i]; }), s.rush * .75);
      if (s.deep > 0) blend(out, wide(x, n, 'pink', [['low', 420, .6], ['high', 70, .6]], function (i, c) { return .7 + .6 * hum[(i + c * 7000) % n]; }), s.deep * 1.1);
      if (s.splash > 0) { b = pair(n); set = bank(16, function () { return tick(sr, r, between(r, 1100, 3600), .7, between(r, .02, .09)); }); scatter(x, n, 3 + s.splash * 26, clump, function (at) { put(b, pick(r, set), at, .15 + Math.pow(r(), 2), between(r, -.9, .9)); }); blend(out, b, s.splash * .45); }
      return out;
    },
  });

  /* ---- Waterfall ---- */
  SL.maker({
    id: 'waterfall', name: 'Waterfall', group: 'Water', tip: 'Water falling into a pool, from a garden spout to a roaring cliff', loop: true, seamless: true, loud: function (s) { return .6 + s.power * .5; },
    settings: {
      power: part('Power', 'How much water comes down', .55, 'Fall'),
      deep: part('Thunder', 'The deep shaking roar at the bottom', .5, 'Fall'),
      spray: part('Spray', 'Fine hissing mist', .45, 'Fall'),
      splash: part('Splashes', 'Clear splashes in front of the roar', .4, 'Pool'),
      pool: part('Pool bubbles', 'Bubbling where the water lands', .35, 'Pool'),
      distance: part('Distance', 'Standing next to it, or hearing it far off', .1, 'Pool'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 8), r = x.rnd, out = pair(n), b, set, shake = drift(n, sr, 11, r), roll = drift(n, sr, 2.5, r), k = 1 - s.distance * .85;
      blend(out, wide(x, n, 'pink', [['low', 900 + 3800 * s.power, .5], ['high', 190, .5]], function (i, c) { return .8 + .3 * shake[(i + c * 6000) % n]; }), .45 + s.power * .5);
      if (s.deep > 0) blend(out, wide(x, n, 'brown', [['low', 240, .6], ['high', 38, .7]], function (i, c) { return .45 + .7 * shake[(i + c * 3000) % n] + .4 * roll[i]; }), s.deep * 1.2);
      if (s.spray > 0) blend(out, wide(x, n, '', [['high', 3800, .5], ['low', 12500, .6]], function (i, c) { return .75 + .4 * roll[(i + c * 20000) % n]; }), s.spray * .5 * k);
      if (s.splash > 0) { b = pair(n); set = bank(44, function (u) { return tick(sr, r, spread(r, 700, 4200), .7, between(r, .012, .08)); }); scatter(x, n, 30 + 200 * s.power, 0, function (at) { var v = r(); put(b, pick(r, set), at, .1 + v * v * v * 1.3, between(r, -.9, .9)); }); blend(out, b, s.splash * .8 * k); }
      if (s.pool > 0) { b = pair(n); set = bank(60, function (u) { return bubble(sr, 230 * Math.pow(9, u), between(r, .03, .2)); }); scatter(x, n, 60 + 280 * s.power, 0, function (at) { var v = r(), q = Math.floor(r() * 60); put(b, set[q], at, (.1 + v * v * v) / (1 + q * .025), between(r, -.8, .8)); }); blend(out, b, s.pool * .7 * k); }
      if (s.distance > 0) out.forEach(function (z) { loopLow(z, sr, 15000 * Math.pow(.045, s.distance)); });
      return out;
    },
  });
  /* Filter that is already settled when the loop starts. */
  function loopLow(b, sr, hz, type) { var c = Math.min(b.length, Math.round(sr * .15)), t = D.buffer(b.length + c); t.set(b.subarray(b.length - c)); t.set(b, c); D.filter(t, sr, type || 'low', hz, .6); b.set(t.subarray(c)); return b; }

  /* ---- Waves ---- */
  function hump(curve, at, rise, fall, level) {
    var n = curve.length, i, j = Math.floor(at - rise), a = Math.floor(rise), z = Math.floor(fall), u; j = ((j % n) + n) % n;
    for (i = 0; i < a + z && i < n; i++) { u = i < a ? i / a : 1 - (i - a) / z; curve[j] += level * (i < a ? u * u * (3 - 2 * u) : Math.pow(u, 1.8)); if (++j === n) j = 0; }
  }
  SL.maker({
    id: 'waves', name: 'Waves', group: 'Water', tip: 'Water meeting a shore, from a still lake lapping to a heavy sea', loop: true, seamless: true, loud: function (s) { return .5 + s.size * .55; },
    settings: {
      size: part('Wave size', 'Ripples on a pond, or tall breakers', .5, 'Waves'),
      pace: part('Time between', 'Seconds from one wave to the next', 5, 'Waves', { min: 1, max: 9, step: .1, unit: 's' }),
      breaking: part('Break', 'The crash as a wave falls over', .5, 'Waves'),
      foam: part('Foam', 'The long fizzing slide up the beach', .5, 'Shore'),
      pebbles: part('Pebbles', 'Small stones dragged back by the water', .1, 'Shore'),
      lap: part('Lapping', 'Little slaps and gulps against the edge', .3, 'Shore'),
      sea: part('Open water', 'The steady murmur further out', .3, 'Shore'),
    },
    make: function (s, x) {
      var sr = x.sr, r = x.rnd, T = x.size ? x.size / sr : clamp(Math.round(11 / s.pace), 1, 12) * s.pace, n = x.size || x.n(T), many = Math.max(1, Math.round(T / s.pace)), P = n / many, out = pair(n), low = pair(n), crash = pair(n), wash = pair(n), drag = D.buffer(n), b = pair(n), k, c, at, a, set, stones, slap, rough = drift(n, sr, 14, r);
      slap = bank(8, function () { return tick(sr, r, between(r, 350, 1100), .7, between(r, .03, .09)); }); set = bank(40, function (u) { return bubble(sr, 210 * Math.pow(6.5, u) * (1.25 - s.size * .4), between(r, .05, .25)); });
      for (k = 0; k < many; k++) {
        at = (k + .4 + between(r, -.16, .16)) * P; a = many > 1 ? between(r, .55, 1) : 1;
        for (c = 0; c < 2; c++) {
          var o = at + between(r, -.03, .03) * P; hump(low[c], o, .4 * P, .35 * P, a); hump(crash[c], o + .02 * P, .07 * P + sr * .04, .34 * P, a);
          hump(crash[c], o + between(r, .1, .2) * P, .05 * P, .2 * P, a * between(r, .2, .6)); hump(wash[c], o + .16 * P, .17 * P, .62 * P, a);
        }
        hump(drag, at + .52 * P, .16 * P, .22 * P, a);
        for (c = 0; c < 5 + s.lap * 16; c++) { var q = at + (Math.pow(r(), 1.5) * .7 - .08) * P, pan = between(r, -.8, .8); put(b, pick(r, set), q, a * between(r, .15, 1), pan); if (r() < .3) put(b, pick(r, slap), q - sr * .01, a * between(r, .2, .8), pan); }
      }
      if (s.size > 0) blend(out, wide(x, n, 'brown', [['low', 130 + 240 * s.size, .6], ['high', 40, .6]], function (i, c) { return .08 + low[c][i]; }), s.size * .9);
      if (s.breaking > 0) blend(out, wide(x, n, 'pink', function (c) { return [['low', function (i) { return 350 + (1500 + 4500 * s.size) * crash[c][i]; }, .55], ['high', 140, .6]]; }, function (i, c) { return crash[c][i] * (.75 + .5 * rough[i]); }), s.breaking * 1.1);
      if (s.foam > 0) blend(out, wide(x, n, '', function (c) { return [['high', function (i) { return 1500 + 2300 * (1 - Math.min(1, wash[c][i])); }, .5], ['low', 9000, .5]]; }, function (i, c) { return wash[c][i] * (.6 + .7 * rough[(i + 9000 * c) % n]); }), s.foam * .5);
      if (s.lap > 0) blend(out, b, s.lap * .75);
      if (s.pebbles > 0) { stones = bank(40, function () { return knock(sr, r, [spread(r, 1300, 3600), spread(r, 3600, 6500)], between(r, .005, .016), .5); }); b = pair(n); scatter(x, n, 60 + 420 * s.pebbles, drag, function (at) { var v = r(); put(b, pick(r, stones), at, .1 + v * v * v, between(r, -.8, .8)); }); blend(out, b, s.pebbles * .55); }
      if (s.sea > 0) blend(out, wide(x, n, 'pink', [['low', 700, .5], ['high', 70, .5]], function (i, c) { return .8 + .3 * rough[(i + 4000 * c) % n]; }), s.sea * .4);
      return out;
    },
  });

  /* ---- Underwater ---- */
  SL.maker({
    id: 'bubbles', name: 'Bubbles', group: 'Water', tip: 'Strings of bubbles rising, heard from under the water or from above', loop: true, seamless: true, loud: .75,
    settings: {
      amount: part('Amount', 'How many strings of bubbles rise', .4, 'Bubbles'),
      size: part('Bubble size', 'Tiny fizz, or big slow gulps', .5, 'Bubbles'),
      string: part('String length', 'Single bubbles, or long rising strings', .5, 'Bubbles'),
      fizz: part('Fizz', 'A cloud of very small bubbles', .2, 'Bubbles'),
      hum: part('Water hum', 'The deep pressure of being under', .5, 'Water'),
      muffle: part('Muffled', 'Clear at the surface, or dull and deep', .5, 'Water'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), b = pair(n), base = 1500 * Math.pow(.13, s.size), groups = Math.max(2, Math.round((.5 + 4.5 * s.amount) * n / sr * .6)), g, m, j, at, f, pan, step, slow = drift(n, sr, .5, r), set;
      for (g = 0; g < groups; g++) {
        at = (g + r() * .8) / groups * n; m = 1 + Math.floor((1 + s.string * 26) * between(r, .4, 1)); f = base * between(r, .65, 1.4); pan = between(r, -.7, .7); step = between(r, .035, .09) * (.6 + s.size);
        for (j = 0; j < m; j++) { put(b, bubble(sr, clamp(f * between(r, .82, 1.25), 90, 7000), between(r, .15, .45)), at, (.35 + .65 * r()) * (1 - .6 * j / m), pan + between(r, -.1, .1)); at += step * sr * between(r, .4, 1.6); f *= 1 + between(r, -.01, .05); }
      }
      blend(out, b, 1);
      if (s.fizz > 0) { b = pair(n); set = bank(40, function () { return bubble(sr, spread(r, 1500, 6000), .1); }); scatter(x, n, 40 + 400 * s.fizz, slow, function (at) { put(b, pick(r, set), at, .1 + Math.pow(r(), 3), between(r, -.9, .9)); }); blend(out, b, s.fizz * .5); }
      if (s.muffle > 0) out.forEach(function (z) { loopLow(z, sr, 9000 * Math.pow(.06, s.muffle)); });
      if (s.hum > 0) { blend(out, wide(x, n, 'brown', [['low', 190, .8], ['high', 40, .7]], function (i) { return .7 + .6 * slow[i]; }), s.hum * .9); blend(out, wide(x, n, 'pink', [['band', function (i) { return 260 + 200 * slow[i]; }, 2]], 0), s.hum * .3); }
      return out;
    },
  });

  /* ---- Drips ---- */
  SL.maker({
    id: 'drips', name: 'Drips', group: 'Water', tip: 'Single drops falling into water or on stone, with the echo of the space around them', loop: true, seamless: true, loud: .6,
    settings: {
      rate: part('How often', 'Drops per second, all together', 1.2, 'Drops', { min: .2, max: 8, step: .1, unit: 'per s' }),
      spots: part('Places', 'How many different spots drip', 4, 'Drops', { min: 1, max: 8, step: 1, unit: 'x' }),
      note: part('Pitch', 'Deep pool, or thin puddle', 84, 'Drops', { min: 66, max: 102, step: 1, unit: 'note' }),
      uneven: part('Uneven', 'Steady like a tap, or loose and random', .5, 'Drops'),
      hard: part('Hard ground', 'Drops hit stone instead of water', .15, 'Drops'),
      echo: part('Echo', 'How strongly the space answers', .6, 'Space'),
      size: part('Space size', 'A small room, or a huge cave', .6, 'Space'),
      air: part('Cave air', 'A low breath of air behind the drops', .25, 'Space'),
      trickle: part('Trickle', 'A thin run of water somewhere near', 0, 'Space'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, out = pair(n), dry = pair(n), T = n / sr, hz = D.hz(s.note), i, k, m, spot, at, g, f, slow, set;
      for (i = 0; i < s.spots; i++) {
        spot = { f: hz * Math.pow(2, between(r, -.75, .75)), pan: between(r, -.85, .85), g: i ? between(r, .3, .9) : 1, at: r() * n }; m = Math.max(1, Math.round(s.rate * T / s.spots * between(r, .6, 1.4)));
        for (k = 0; k < m; k++) {
          at = spot.at + (k + between(r, -.45, .45) * s.uneven) / m * n; g = spot.g * between(r, .6, 1); f = spot.f * between(r, .96, 1.05);
          if (r() < s.hard) { put(dry, knock(sr, r, [Math.min(9000, f * 1.7), Math.min(12000, f * 2.9)], .012, 1.5), at, g * .8, spot.pan); continue; }
          put(dry, tick(sr, r, Math.min(9000, f * 4), .7, .002), at, g * .35, spot.pan); put(dry, bubble(sr, f, between(r, .1, .22)), at + sr * between(r, .004, .016), g, spot.pan);
          if (r() < .45) put(dry, bubble(sr, f * between(r, 1.3, 2.1), .15), at + sr * between(r, .03, .11), g * .4, spot.pan);
        }
      }
      if (s.trickle > 0) { set = bank(40, function (u) { return bubble(sr, clamp(hz * .7 * Math.pow(4, u), 300, 7000), .1); }); g = pair(n); slow = drift(n, sr, 5, r); scatter(x, n, 30 + 120 * s.trickle, slow, function (at) { put(g, pick(r, set), at, .1 + Math.pow(r(), 3), between(r, .1, .5)); }); blend(dry, g, power(dry) * (.3 + s.trickle)); }
      D.mix(out[0], dry[0]); D.mix(out[1], dry[1]);
      if (s.echo > 0) space(out, x, .25 + s.size * s.size * 6.5, .45, s.echo * s.echo * 1.5);
      if (s.air > 0) { slow = drift(n, sr, .4, r); g = D.peak(out) * .16 * s.air; blend(out, wide(x, n, 'brown', [['low', 210, .8], ['high', 45, .7]], function (i, c) { return .6 + .6 * slow[(i + c * 9000) % n]; }), g); blend(out, wide(x, n, 'pink', [['band', function (i) { return 300 + 260 * slow[i]; }, 3]], function (i) { return .4 + slow[i]; }), g * .4); }
      return out;
    },
  });

  /* ---- Fire ---- */
  SL.maker({
    id: 'fire', name: 'Fire', group: 'Fire', tip: 'Snaps, pops and breathing flames, from a candle to a burning building', loop: true, seamless: true, loud: function (s) { return .55 + s.roar * .5; },
    settings: {
      crackle: part('Crackle', 'How many small snaps', .5, 'Wood'),
      snap: part('Snap size', 'Thin twigs, or thick logs', .4, 'Wood'),
      pops: part('Big pops', 'Loud knots bursting now and then', .3, 'Wood'),
      sizzle: part('Sizzle', 'Fine hissing from damp wood and embers', .2, 'Wood'),
      roar: part('Roar', 'The deep breath of large flames', .3, 'Flames'),
      flutter: part('Flutter', 'How restlessly the flames flap', .5, 'Flames'),
      draft: part('Air', 'The soft rush of air being pulled in', .3, 'Flames'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), b = pair(n), k = Math.pow(2, (.4 - s.snap) * 2.2), flap = drift(n, sr, 5 + s.flutter * 9, r), slow = drift(n, sr, .8, r), busy = drift(n, sr, 1.6, r), set, big, i;
      for (i = 0; i < n; i++) { flap[i] = 1 - s.flutter * .8 + s.flutter * 1.6 * flap[i] * flap[i]; busy[i] = .12 + .88 * busy[i] * busy[i]; }
      if (s.crackle > 0) {
        // A snap is a very short click with a hint of woody tone. They come in little runs.
        set = bank(60, function (u) { var f = clamp(spread(r, 1500, 7500) * k, 500, 12000), c = tick(sr, r, f, between(r, .7, 2), between(r, .0008, .004) / Math.sqrt(k)); if (u > .5) D.mix(c, knock(sr, r, [clamp(f * .32, 200, 4000)], between(r, .004, .012), 0), 0, .9); return c; });
        scatter(x, n, 4 + 40 * s.crackle * s.crackle + 18 * s.crackle, busy, function (at) { var m = r() < .4 ? 1 : 2 + Math.floor(Math.pow(r(), 2) * 12), g = .08 + Math.pow(r(), 5) * 1.7, pan = between(r, -.7, .7), gap = between(r, .006, .05), j; for (j = 0; j < m; j++) { put(b, pick(r, set), at, g * (.08 + Math.pow(r(), 2.2)), pan + between(r, -.1, .1)); at += sr * gap * spread(r, .15, 4); } });
        blend(out, tame(b, 26), .5 + s.crackle * .35);
      }
      if (s.pops > 0) { big = pair(n); scatter(x, n, .25 + 1.5 * s.pops, 0, function (at) { var f = between(r, 260, 620) * k, p = knock(sr, r, [f, f * 1.9, f * 3.3], between(r, .025, .06), 2.4), pan = between(r, -.5, .5), j; put(big, p, at, between(r, .5, 1), pan); if (set) for (j = 0; j < 7; j++) { at += sr * between(r, .006, .05); put(big, pick(r, set), at, between(r, .05, .4), pan + between(r, -.3, .3)); } }); blend(out, tame(big, 30), .12 + s.pops * .4); }
      if (s.roar > 0) { blend(out, wide(x, n, 'brown', function (c) { return [['low', function (i) { return 130 + 330 * s.roar * flap[(i + c * 2500) % n] * (.6 + slow[i]); }, .7], ['high', 42, .6]]; }, function (i, c) { return (.5 + .6 * slow[i]) * flap[(i + c * 2500) % n]; }), s.roar * 1.3); }
      if (s.draft > 0) blend(out, wide(x, n, 'pink', [['band', 750 + 500 * s.roar, .45]], function (i, c) { return (.45 + .8 * slow[i]) * (.5 + .5 * flap[(i + c * 4000) % n]); }), s.draft * (.3 + s.roar * .4));
      if (s.sizzle > 0) { big = drift(n, sr, 55, r); blend(out, wide(x, n, '', [['high', 4800, .6], ['low', 12000, .5]], function (i, c) { var v = big[(i + c * 11000) % n]; return busy[(i + c * 30000) % n] * (.1 + v * v * v); }), s.sizzle * .4); }
      return out;
    },
  });

  /* ---- Leaves ---- */
  SL.maker({
    id: 'leaves', name: 'Leaves', group: 'Nature', tip: 'Leaves, grass and bushes moving, in the wind or when something pushes through', loop: function (s) { return s.steady; }, seamless: true, loud: function (s) { return .5 + s.amount * .3; },
    settings: {
      steady: { label: 'Keep going', tip: 'On: rustles on and on. Off: one single brush', value: true, section: 'Movement' },
      amount: part('Amount', 'A twig or two, or a whole tree', .5, 'Movement'),
      gusts: part('Gusts', 'How much the rustling comes and goes', .6, 'Movement'),
      pace: part('Speed', 'Slow swaying, or quick shaking', .35, 'Movement'),
      dry: part('Dryness', 'Soft green leaves, or crisp dead ones', .4, 'Leaves'),
      size: part('Leaf size', 'Fine grass, or big broad leaves', .4, 'Leaves'),
      hush: part('Soft hush', 'The smooth hiss under the single leaves', .5, 'Leaves'),
      twigs: part('Twigs', 'Small wooden ticks and cracks', .1, 'Leaves'),
    },
    make: function (s, x) {
      var sr = x.sr, n = s.steady ? size(x, 9) : x.n(.35 + 1.1 * (1 - s.pace)), r = x.rnd, out = pair(n), b = pair(n), slow, quick = drift(n, sr, 7 + s.pace * 12, r), g = D.buffer(n), i, set, k = Math.pow(2, (.4 - s.size) * 1.8), u, once = !s.steady;
      if (once) { for (i = 0; i < n; i++) { u = i / n; g[i] = Math.pow(Math.sin(Math.PI * Math.pow(u, .6)), 1.3) * (.35 + .65 * quick[i]); } }
      else { slow = swells(n, sr, .24 + s.pace, r); for (i = 0; i < n; i++) { u = slow[i] * .8 + quick[i] * .2; g[i] = clamp((1 - s.gusts) * .6 + s.gusts * u * u * 1.5, .02, 1); } }
      set = bank(64, function () { var f = clamp(spread(r, 1700, 6500) * k * (1 + s.dry * .3), 500, 13000), t = tick(sr, r, f, .8 + s.dry * 1.5, between(r, .004, .02) * (1.5 - s.dry)); if (r() < .3 * s.dry) D.mix(t, tick(sr, r, f * .5, 2, .003), sr * .004, 1.4); return t; });
      scatter(x, n, (90 + 900 * s.amount) * (1.2 - s.dry * .6), g, function (at) { var v = r(); put(b, pick(r, set), at, (.12 + v * v * v * (1 + s.dry)) * (.3 + g[Math.floor(at)]), between(r, -.85, .85), once); });
      blend(out, b, 1);
      if (s.hush > 0) blend(out, wide(x, n, 'pink', [['high', 1100 * k, .5], ['low', 7500, .5]], function (i, c) { return g[i] * (.6 + .5 * quick[(i + c * 3000) % n]); }), s.hush * .8);
      if (s.twigs > 0) { b = pair(n); scatter(x, n, (once ? 5 : 1) + 7 * s.twigs, g, function (at) { var f = between(r, 700, 1900); put(b, knock(sr, r, [f, f * 2.3, f * 3.9], between(r, .008, .02), 2), at, between(r, .2, 1), between(r, -.6, .6), once); }); blend(out, b, s.twigs * .4); }
      return out;
    },
  });

  /* ---- Birds ---- */
  /* One whistled syllable. pts: pitch points. o: {h: overtone, buzz, buzzRate, breath} */
  function peep(x, seconds, pts, o) {
    o = o || {}; var sr = x.sr, n = Math.max(8, Math.round(seconds * sr)), f = glide(n, pts, true), b = D.buffer(n), p = 0, i, u, e, h = o.h || 0, top = sr * .45, v, a = Math.min(.35, .008 / seconds), z = o.hold || .45;
    for (i = 0; i < n; i++) {
      u = i / n; e = Math.min(1, u / a) * (u > z ? Math.pow(Math.cos((u - z) / (1 - z) * Math.PI / 2), 1.3) : 1);
      v = Math.sin(p); if (h) v += (f[i] * 2 < top ? h * Math.sin(2 * p) : 0) + (f[i] * 3 < top ? h * .45 * Math.sin(3 * p) : 0);
      if (o.buzz) v *= 1 - o.buzz * (.5 + .5 * Math.sin(TAU * o.buzzRate * i / sr)); if (o.breath) v += (x.rnd() - .5) * o.breath;
      b[i] = v * e; p += TAU * Math.min(top, f[i]) / sr; if (p > 6e4) p -= TAU * 9000;
    }
    return b;
  }
  var songs = [['chirp', 'Chirps'], ['trill', 'Trill'], ['whistle', 'Whistled phrase'], ['warble', 'Warble'], ['two', 'Two notes'], ['peep', 'Tiny peeps'], ['coo', 'Dove coo'], ['peck', 'Woodpecker']];
  /* A whole phrase in one buffer. hz is the middle of the voice, wide how far it jumps, speed 0 to 1, notes how many. */
  function birdSong(x, kind, hz, wide, speed, notes, rough) {
    var r = x.rnd, q = Math.pow(2, 1.2 - speed * 2.4), list = [], t = 0, i, j, a, d, m, shape, o = { h: .04 + rough * .5, buzz: rough * .7, buzzRate: between(r, 60, 130) }, end = 0, out;
    function add(seconds, pts, g, gap) { list.push([t, peep(x, seconds, pts, o), g]); t += seconds + gap; }
    function sp(v) { return Math.pow(2, v * wide); }
    if (kind === 'trill') { d = between(r, .035, .05) * q; shape = [[0, hz * sp(.55)], [.5, hz * sp(between(r, -.1, .3))], [1, hz * sp(-.5)]]; m = Math.max(5, Math.round(notes * 4.5)); for (i = 0; i < m; i++) add(d * between(r, .95, 1.05), shape.map(function (p) { return [p[0], p[1] * (1 - .05 * i / m)]; }), Math.min(1, .35 + i / 5) * (1 - .3 * i / m), d * .55); }
    else if (kind === 'whistle') {
      a = between(r, -.4, .2); for (i = 0; i < notes; i++) { if (r() < .8) a = between(r, -.9, .7); d = between(r, .1, .3) * q; j = clamp(a + between(r, -.7, .7), -1, .8); add(d, [[0, hz * .72 * sp(a)], [.3, hz * .72 * sp(a + between(r, -.05, .05))], [.8, hz * .72 * sp(j)], [1, hz * .72 * sp(j + between(r, -.12, .05))]], between(r, .75, 1), between(r, .03, .1) * q); a = j; }
      m = Math.round(notes * .9); for (i = 0; i < m; i++) { d = between(r, .025, .05) * q; a = hz * 1.35 * sp(between(r, -.3, .5)); add(d, [[0, a * 1.2], [.5, a * .85], [1, a * 1.25]], .28, d * .4); }
    } else if (kind === 'warble') {
      m = 0; while (m < notes * 4) { a = hz * sp(between(r, -.55, .65)); d = between(r, .032, .085) * q; shape = pick(r, [[[0, .8], [.5, 1.25], [1, .85]], [[0, 1.3], [1, .75]], [[0, .8], [1, 1.3]], [[0, 1.2], [.35, .8], [.7, 1.15], [1, .8]]]); for (i = 1 + Math.floor(r() * 4); i > 0; i--, m++) add(d, shape.map(function (p) { return [p[0], a * Math.pow(p[1], .3 + wide)]; }), between(r, .55, 1), d * between(r, .15, .35)); }
    } else if (kind === 'two') { for (i = 0; i < Math.max(1, Math.round(notes / 2)); i++) { a = hz * .85 * sp(.25); add(.3 * q, [[0, a * .97], [.15, a], [1, a * .985]], 1, .07 * q); a = hz * .85 * sp(-.2); add(.38 * q, [[0, a * 1.02], [.2, a], [1, a * .97]], .85, .35 * q); } }
    else if (kind === 'peep') { for (i = 0; i < notes; i++) { d = between(r, .03, .055) * q; add(d, [[0, hz * 1.45], [.6, hz * 1.45 * sp(.35)], [1, hz * 1.45 * sp(.2)]], between(r, .5, 1), between(r, .06, .3) * q); } }
    else if (kind === 'coo') { o = { h: .1 + rough * .3, breath: .1, hold: .55, buzz: rough * .5, buzzRate: 24 }; a = clamp(hz * .16, 260, 900); for (i = 0; i < notes; i++) { d = [.28, .62, .34, .34, .4][i % 5] * q; add(d, [[0, a * .88], [.3, a * (i % 5 === 1 ? 1.13 : 1)], [1, a * .9]], i % 5 === 1 ? 1 : .75, [.1, .22, .12, .12, .5][i % 5] * q); } }
    else if (kind === 'peck') { m = Math.round(8 + notes * 2.2); a = clamp(hz * .28, 350, 1700); for (i = 0; i < m; i++) { list.push([t, knock(x.sr, r, [a, a * 1.62, a * 2.7], .045, 1.3), Math.min(1, .5 + i * .15) * (1 - .55 * i / m)]); t += q * (.052 - .012 * i / m); } }
    else { for (i = 0; i < notes; i++) { d = between(r, .06, .1) * q; a = hz * sp(between(r, -.12, .12)); add(d, [[0, a * 1.15], [.22, a * sp(.6)], [.65, a * sp(-.35)], [1, a * sp(-.1)]], between(r, .7, 1), between(r, .1, .24) * q); } }
    list.forEach(function (l) { end = Math.max(end, l[0] * x.sr + l[1].length); }); out = D.buffer(Math.ceil(end) + 2); list.forEach(function (l) { D.mix(out, l[1], l[0] * x.sr, l[2]); }); return kind === 'coo' ? D.filter(out, x.sr, 'low', 1300, .6) : out;
  }
  function outdoors(out, x, amount, distance, once) { if (distance > .02) out.forEach(function (b) { if (once) D.filter(b, x.sr, 'low', 14000 * Math.pow(.12, distance), .6); else loopLow(b, x.sr, 14000 * Math.pow(.12, distance)); }); return amount > 0 ? space(out, x, .5 + 2.2 * amount, .6, amount * 1.1, once) : out; }

  function finish(out, x, amount, distance, once) { out = outdoors(out, x, amount, distance, once); return once ? trim(out, x.sr) : out; }

  SL.maker({
    id: 'bird', name: 'One bird', group: 'Animals', tip: 'A single bird call you can shape: chirps, trills, whistles, coos and pecking', loud: .7,
    settings: {
      song: choice('Song', 'The kind of call', 'chirp', 'Call', songs),
      note: part('Pitch', 'Small birds are high, big ones low', 100, 'Call', { min: 82, max: 112, step: 1, unit: 'note' }),
      wide: part('Jumps', 'How far the voice leaps up and down', .45, 'Call'),
      speed: part('Speed', 'Slow and lazy, or quick and lively', .5, 'Call'),
      notes: part('Notes', 'How long the call goes on', 4, 'Call', { min: 1, max: 12, step: 1, unit: 'x' }),
      rough: part('Roughness', 'Clear whistle, or buzzy and rasping', .1, 'Call'),
      distance: part('Distance', 'Next to you, or across the field', .1, 'Space'),
      echo: part('Woodland echo', 'The call ringing between trees', .25, 'Space'),
    },
    make: function (s, x) {
      var b = birdSong(x, s.song, D.hz(s.note), s.wide, s.speed, s.notes, s.rough), out = D.pan(b, 0); if (out[0].length > x.sr * 9) out = out.map(function (z) { return z.slice(0, x.sr * 9); });
      return s.echo > 0 || s.distance > 0 ? finish(longer(out, Math.round(x.sr * (.05 + s.echo * .7))), x, s.echo + s.distance * .3, s.distance, true) : out;
    },
  });

  SL.maker({
    id: 'birds', name: 'Bird chorus', group: 'Animals', tip: 'Several different birds singing near and far', loop: true, seamless: true, loud: .7,
    settings: {
      count: part('Birds', 'How many birds sing', 5, 'Birds', { min: 1, max: 9, step: 1, unit: 'x' }),
      busy: part('Busy', 'A call now and then, or no rest at all', .5, 'Birds'),
      note: part('Pitch', 'Low and mellow, or high and tiny', 100, 'Birds', { min: 88, max: 108, step: 1, unit: 'note' }),
      lively: part('Lively', 'Slow calm calls, or quick excited ones', .5, 'Birds'),
      mix: choice('Mix', 'Which kinds of birds are in the chorus', 'all', 'Birds', [['all', 'All kinds'], ['song', 'Singers'], ['small', 'Little birds'], ['calm', 'Calm calls']]),
      distance: part('Distance', 'In the tree above you, or far away', .35, 'Space'),
      echo: part('Woodland echo', 'The calls ringing between trees', .35, 'Space'),
      air: part('Outdoor air', 'A soft bed of open air', .2, 'Space'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 12), r = x.rnd, out = pair(n), i, j, m, kinds = { all: ['whistle', 'chirp', 'trill', 'warble', 'two', 'peep', 'coo', 'chirp', 'whistle'], song: ['whistle', 'warble', 'whistle', 'trill', 'warble'], small: ['peep', 'chirp', 'trill', 'chirp', 'peep'], calm: ['two', 'coo', 'whistle', 'two', 'chirp'] }[s.mix], off = Math.floor(r() * kinds.length);
      for (i = 0; i < s.count; i++) {
        var kind = kinds[(i + off) % kinds.length], hz = D.hz(s.note + between(r, -7, 6)), takes = bank(2, function () { return birdSong(x, kind, hz, between(r, .3, .65), clamp(s.lively + between(r, -.2, .2), 0, 1), Math.round(between(r, 2.5, 5)), r() < .25 ? .35 : .05); }), pan = between(r, -.9, .9), g = i ? Math.pow(between(r, .3, 1), 1 + s.distance) : 1, longest = Math.max(takes[0].length, takes[1].length), start = r() * n;
        m = clamp(Math.round(n / longest * (.12 + .75 * s.busy) * between(r, .7, 1.2)), 1, Math.floor(n / longest) || 1);
        for (j = 0; j < m; j++) put(out, takes[j % 2], start + (j + between(r, -.5, .5) * (1 - longest * m / n)) / m * n, g * between(r, .75, 1), pan);
      }
      outdoors(out, x, s.echo, s.distance); m = D.peak(out) || 1;
      if (s.air > 0) blend(out, wide(x, n, 'pink', [['low', 1300, .5], ['high', 160, .5]], 0), m * .05 * s.air * (1 + s.distance));
      return out;
    },
  });

  /* ---- Voices with a throat: a buzzing source pushed through mouth shapes that move ---- */
  /* o: {seconds, pitch: points, env: points, mouth: [[Hz or points, q, level], ...], rough, growl: [Hz, depth], breath, body, vib: [per second, depth], hiss: Hz} */
  function throat(x, o) {
    var sr = x.sr, r = x.rnd, n = Math.round(o.seconds * sr), f = glide(n, o.pitch, true), e = glide(n, o.env), jit = D.drift(n, sr, 55, r), out = D.buffer(n), b, i, a, w, q;
    for (i = 0; i < n; i++) { f[i] *= 1 + (jit[i] - .5) * (o.rough || 0) * .22 + (o.vib ? o.vib[1] * Math.sin(TAU * o.vib[0] * i / sr) : 0); }
    b = D.osc(n, sr, 'saw', f); a = o.breath || 0;
    for (i = 0, w = 0; i < n; i++) {
      q = b[i]; if (o.growl) { w += o.growl[0] * (.85 + .3 * jit[i]) / sr; w -= Math.floor(w); q *= 1 - o.growl[1] * (w < .5 ? w * 2 : 2 - w * 2); }
      if (a) q = q * (1 - a) + (r() * 2 - 1) * a * (.35 + .65 * Math.abs(b[i])) * 1.6; b[i] = q * e[i];
    }
    o.mouth.forEach(function (m) { var z = b.slice(), g = typeof m[0] === 'number' ? m[0] : glide(n, m[0], true); D.filter(z, sr, 'band', g, m[1]); D.mix(out, z, 0, m[2]); });
    if (o.body) { a = b.slice(); D.filter(a, sr, 'low', o.body[0], .7); D.mix(out, a, 0, o.body[1]); }
    D.fades([out], sr, .003, Math.min(.03, o.seconds * .2)); return out;
  }
  /* Lay calls out one after another, in stereo, with room to ring. calls: [[seconds, buffer, level, pan], ...] */
  function lay(x, calls, tail) { var end = 0, out; calls.forEach(function (c) { end = Math.max(end, c[0] * x.sr + c[1].length); }); out = pair(Math.min(14 * x.sr, Math.ceil(end + tail * x.sr))); calls.forEach(function (c) { put(out, c[1], c[0] * x.sr, c[2], c[3] || 0, true); }); return out; }
  function scale(pts, k) { return pts.map(function (p) { return [p[0], p[1] * k]; }); }

  SL.maker({
    id: 'big-bird', name: 'Big bird', group: 'Animals', tip: 'Harsh calls of larger birds: gull, crow, hawk, duck, goose and rooster', loud: .9,
    settings: {
      kind: choice('Bird', 'Which kind of call', 'gull', 'Call', [['gull', 'Gull'], ['crow', 'Crow'], ['hawk', 'Hawk'], ['duck', 'Duck'], ['goose', 'Goose'], ['rooster', 'Rooster']]),
      shift: part('Pitch', 'Smaller bird, or bigger bird', 0, 'Call', { min: -12, max: 12, step: 1, unit: 'keys' }),
      calls: part('Calls', 'How many cries in a row', 3, 'Call', { min: 1, max: 8, step: 1, unit: 'x' }),
      pace: part('Speed', 'Slow and lazy, or hurried', .5, 'Call'),
      rough: part('Roughness', 'Clean voice, or hoarse', .5, 'Call'),
      distance: part('Distance', 'Near, or high up and far away', .15, 'Space'),
      echo: part('Echo', 'Cliffs and walls answering', .2, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, k = Math.pow(2, s.shift / 12), q = Math.pow(2, .7 - s.pace * 1.4), t = 0, i, u, d, calls = [], R = s.rough, v, seq;
      for (i = 0; i < s.calls; i++) {
        u = s.calls > 1 ? i / (s.calls - 1) : 0; v = k * between(r, .96, 1.04);
        if (s.kind === 'crow') { d = between(r, .27, .36) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 400], [.2, 560], [.7, 520], [1, 380]], v), env: [[0, 0], [.08, 1], [.6, .85], [1, 0]], mouth: [[scale([[0, 1050], [.3, 1500], [1, 1150]], Math.sqrt(k)), 3, 1.2], [2500 * Math.sqrt(k), 3.5, .8], [3900, 4, .3]], rough: .3 + R, growl: [78 * v, .3 + R * .65], breath: .12 + R * .35, body: [700, .12] }), 1, 0]); t += d + between(r, .16, .3) * q; }
        else if (s.kind === 'hawk') { d = between(r, 1, 1.25) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 2100], [.08, 3300], [.3, 3000], [1, 1900]], v), env: [[0, 0], [.05, 1], [.4, .8], [1, 0]], mouth: [[3000 * k, 1.1, 1], [6000 * Math.sqrt(k), 2, .35]], rough: .06 + R * .2, growl: [140, .15 + R * .6], breath: .06 + R * .3, vib: [24, .008] }), 1, 0]); t += d + between(r, .4, .8) * q; }
        else if (s.kind === 'duck') { d = between(r, .13, .18) * q * (i ? 1 : 1.35); calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 260], [.25, 330], [1, 225]], v), env: [[0, 0], [.1, 1], [.55, .8], [1, 0]], mouth: [[scale([[0, 900], [.35, 1450], [1, 1050]], Math.sqrt(k)), 4, 1.3], [2350 * Math.sqrt(k), 5, .9], [3500, 5, .4]], rough: .1 + R * .4, growl: [65, R * .5], breath: .05 + R * .2 }), 1 - .5 * u, 0]); t += d + between(r, .09, .14) * q; }
        else if (s.kind === 'goose') { d = between(r, .24, .34) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 330], [.28, 370], [.36, 590], [.8, 560], [1, 430]], v), env: [[0, 0], [.08, .7], [.4, 1], [.8, .7], [1, 0]], mouth: [[1150 * Math.sqrt(k), 3, 1.1], [1900 * Math.sqrt(k), 4, .7], [3100, 4, .35]], rough: .08 + R * .3, growl: [90, R * .4], breath: .04 + R * .15, body: [800, .2] }), i % 2 ? .75 : 1, 0]); t += d + between(r, .15, .35) * q; }
        else if (s.kind === 'rooster') {
          if (i > 2) break; seq = [[.13, [[0, 520], [.5, 640], [1, 560]], .05], [.12, [[0, 620], [.5, 760], [1, 680]], .04], [.3, [[0, 640], [.4, 900], [1, 820]], .05], [.85, [[0, 700], [.15, 960], [.6, 900], [1, 520]], .9]];
          seq.forEach(function (c) { calls.push([t, throat(x, { seconds: c[0] * q, pitch: scale(c[1], v), env: [[0, 0], [.08, 1], [.7, .85], [1, 0]], mouth: [[scale([[0, 1200], [.4, 1900], [1, 1300]], Math.sqrt(k)), 2.5, 1], [3000 * Math.sqrt(k), 3, .7]], rough: .1 + R * .35, growl: [70, R * .45], breath: .05 + R * .2, body: [1000, .3] }), 1, 0]); t += (c[0] + c[2]) * q; });
        } else { d = (i === 0 ? .62 : .42 - .16 * u) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 720], [.16, 1420], [.45, 1300], [1, 760]], v * (i ? 1.03 : .92)), env: [[0, 0], [.1, .9], [.4, 1], [1, 0]], mouth: [[scale([[0, 1500], [.25, 2700], [1, 1700]], Math.sqrt(k)), 1.6, 1], [4200, 2.5, .5]], rough: .05 + R * .16, growl: [95, R * .4], breath: .03 + R * .12, body: [1500 * k, .35] }), 1 - .35 * u, 0]); t += d + between(r, .05, .1) * q; }
      }
      return finish(lay(x, calls, .1 + s.echo + s.distance * .5), x, s.echo + s.distance * .35, s.distance, true);
    },
  });

  SL.maker({
    id: 'owl', name: 'Owl', group: 'Animals', tip: 'Soft hoots, quavering calls and night screeches', loud: .7,
    settings: {
      call: choice('Call', 'Which kind of owl', 'hoot', 'Call', [['hoot', 'Hoots'], ['quaver', 'Quavering'], ['screech', 'Screech']]),
      note: part('Pitch', 'A big deep owl, or a small high one', 66, 'Call', { min: 52, max: 84, step: 1, unit: 'note' }),
      hoots: part('Hoots', 'How many hoots in the call', 4, 'Call', { min: 1, max: 8, step: 1, unit: 'x' }),
      pace: part('Speed', 'Slow and solemn, or quick', .4, 'Call'),
      breath: part('Breath', 'Airy softness in the voice', .3, 'Call'),
      distance: part('Distance', 'On the next branch, or across the valley', .3, 'Space'),
      echo: part('Night echo', 'The call hanging in the still air', .5, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, hz = D.hz(s.note), q = Math.pow(2, .6 - s.pace * 1.5), t = 0, i, d, last, calls = [], sr = x.sr, b;
      if (s.call === 'screech') { for (i = 0; i < Math.min(3, s.hoots); i++) { d = between(r, .9, 1.2) * q; b = throat(x, { seconds: d, pitch: scale([[0, 3], [.15, 4.4], [.7, 4.8], [1, 3.6]], hz), env: [[0, 0], [.2, .7], [.8, 1], [1, 0]], mouth: [[hz * 5.2, 1.4, 1], [hz * 10, 2, .5]], rough: .5, growl: [170, .7], breath: .35 + s.breath * .4 }); calls.push([t, b, 1, 0]); t += d + .7 * q; } }
      else for (i = 0; i < s.hoots; i++) {
        last = i === s.hoots - 1; d = (i === 0 ? .42 : last ? .75 : .2) * q; if (s.call === 'quaver') d = (last ? 1.5 : .3) * q;
        b = peep(x, d, [[0, hz * .9], [.22, hz * (last ? 1.02 : 1)], [.6, hz], [1, hz * .86]], { h: .1, hold: .35, buzz: s.call === 'quaver' ? .75 : .06, buzzRate: s.call === 'quaver' ? 13 : 7 });
        // A slow swell and a little shaped air make it a hoot and not a flute.
        var n = b.length, e = glide(n, [[0, 0], [.3, 1], [.6, .9], [1, 0]]), a = D.filter(D.noise(n, r), sr, 'band', hz * 1.2, 5); D.mix(b, a, 0, s.breath * .8); D.multiply(b, e);
        calls.push([t, b, last ? 1 : i === 0 ? .8 : .65, 0]); t += d + (i === 0 ? .42 : last ? 0 : .11) * q;
      }
      return finish(lay(x, calls, .1 + s.echo * 1.3), x, s.echo, s.distance, true);
    },
  });

  SL.maker({
    id: 'howl', name: 'Howl', group: 'Animals', tip: 'A long rising howl, from one animal or a whole pack', loud: .9,
    settings: {
      note: part('Pitch', 'A huge deep beast, or a young thin voice', 70, 'Voice', { min: 48, max: 84, step: 1, unit: 'note' }),
      length: part('Length', 'How long the voice holds', 3, 'Voice', { min: 1, max: 6, step: .1, unit: 's' }),
      bend: part('Rise', 'How far it slides up at the start', .5, 'Voice'),
      waver: part('Waver', 'How much the held note drifts and shakes', .35, 'Voice'),
      rough: part('Roughness', 'Smooth and lonely, or hoarse and wild', .25, 'Voice'),
      pack: part('Pack', 'How many voices join in', 1, 'Pack', { min: 1, max: 6, step: 1, unit: 'x' }),
      distance: part('Distance', 'Close by, or over the hills', .4, 'Pack'),
      echo: part('Echo', 'The valley sending it back', .55, 'Pack'),
    },
    make: function (s, x) {
      var r = x.rnd, calls = [], i, hz, d, pts, j, u, sr = x.sr;
      for (i = 0; i < s.pack; i++) {
        hz = D.hz(s.note + (i ? between(r, -6, 5) : 0)); d = s.length * (i ? between(r, .65, 1.05) : 1); u = Math.pow(2, -.25 - s.bend * 1.1);
        pts = [[0, hz * u], [.1, hz * u * 1.12], [.24, hz * 1.03]]; for (j = 0; j < 5; j++) pts.push([.34 + j * .1, hz * (1 + between(r, -.09, .07) * s.waver)]); pts.push([.87, hz * .93], [1, hz * (.6 + .15 * r())]);
        calls.push([i ? between(r, .3, 1.1) * i * .8 : 0, throat(x, { seconds: d, pitch: pts, env: [[0, 0], [.07, .45], [.26, 1], [.6, .9], [.85, .55], [1, 0]], mouth: [[scale([[0, .95], [.3, 1.35], [.8, 1.25], [1, 1]], hz), 1.6, 1.2], [hz * 2.3, 2.2, .4], [2600, 3, .12]], rough: .05 + s.rough * .35, growl: [hz * .25, s.rough * .6], breath: .04 + s.rough * .2, vib: [between(r, 4.5, 6), .012 * s.waver], body: [hz * 1.4, .4] }), i ? between(r, .4, .8) : 1, i ? between(r, -.8, .8) : 0]);
      }
      return finish(lay(x, calls, .1 + s.echo * 1.6), x, s.echo, s.distance, true);
    },
  });

  SL.maker({
    id: 'bark', name: 'Bark', group: 'Animals', tip: 'Barks and growls, from a tiny dog to a guard hound', loud: 1,
    settings: {
      mode: choice('Sound', 'Bark or warn', 'bark', 'Voice', [['bark', 'Bark'], ['growl', 'Growl'], ['whine', 'Whine']]),
      size: part('Dog size', 'Tiny and yappy, or huge and deep', .55, 'Voice'),
      rough: part('Roughness', 'Friendly, or fierce', .4, 'Voice'),
      count: part('How many', 'Barks in a row', 2, 'Voice', { min: 1, max: 8, step: 1, unit: 'x' }),
      gap: part('Gap', 'Time between barks', .3, 'Voice', { min: .08, max: 1.2, step: .01, unit: 's' }),
      distance: part('Distance', 'At your feet, or down the street', .05, 'Space'),
      echo: part('Echo', 'Walls around the yard', .15, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, calls = [], t = 0, i, hz = 620 * Math.pow(.2, s.size), m = Math.pow(1.75, .55 - s.size), d, v, R = s.rough, u;
      if (s.mode === 'growl') { d = 1 + s.count * .3; calls.push([0, throat(x, { seconds: d, pitch: scale([[0, .5], [.3, .62], [.7, .56], [1, .48]], hz), env: [[0, 0], [.18, .8], [.5, 1], [.75, .75], [1, 0]], mouth: [[520 * m, 2.5, 1], [1250 * m, 3, .55], [2500 * m, 3, .22]], rough: .5 + R, growl: [27 + 12 * (1 - s.size), .6 + R * .35], breath: .2 + R * .3, body: [300, .5] }), 1, 0]); }
      else for (i = 0; i < s.count; i++) {
        v = hz * between(r, .93, 1.07); u = between(r, .9, 1.1);
        if (s.mode === 'whine') { d = between(r, .45, .8); calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 1.7], [.3, 2.5], [.7, 2.3], [1, 1.5]], v), env: [[0, 0], [.2, .8], [.7, .7], [1, 0]], mouth: [[v * 2.4, 1.5, 1], [2900 * m, 3, .3]], rough: .05 + R * .1, breath: .08, vib: [9, .02], growl: [40, R * .3] }), 1, 0]); }
        else { d = (.13 + .09 * s.size) * u; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, .7], [.22, 1.35], [.5, 1.1], [1, .55]], v), env: [[0, 0], [.07, 1], [.35, .9], [1, 0]], mouth: [[scale([[0, 480], [.25, 850], [1, 500]], m), 2.2, 1.3], [scale([[0, 1200], [.3, 1650], [1, 1150]], m), 3, .9], [2900 * m, 3, .4]], rough: .2 + R * .6, growl: [55, R * .5], breath: .12 + R * .3, body: [v * 1.6, .35] }), between(r, .8, 1), 0]); }
        t += d + s.gap * between(r, .85, 1.15);
      }
      return finish(lay(x, calls, .06 + s.echo * .7 + s.distance * .4), x, s.echo + s.distance * .3, s.distance, true);
    },
  });

  SL.maker({
    id: 'meow', name: 'Cat', group: 'Animals', tip: 'Meows, hisses and a steady purr', loop: function (s) { return s.mode === 'purr'; }, seamless: true, loud: function (s) { return s.mode === 'purr' ? .5 : .8; },
    settings: {
      mode: choice('Sound', 'What the cat does. Purr keeps going', 'meow', 'Voice', [['meow', 'Meow'], ['purr', 'Purr'], ['hiss', 'Hiss']]),
      size: part('Cat size', 'Tiny kitten, or big old tom', .45, 'Voice'),
      length: part('Length', 'A short mew, or a long complaint', .8, 'Voice', { min: .2, max: 2, step: .05, unit: 's' }),
      open: part('Mouth', 'Mostly closed and soft, or wide open', .6, 'Voice'),
      bend: part('Bend', 'How much the voice slides', .5, 'Voice'),
      rough: part('Roughness', 'Sweet, or cross', .2, 'Voice'),
      count: part('How many', 'Meows in a row', 1, 'Voice', { min: 1, max: 5, step: 1, unit: 'x' }),
    },
    make: function (s, x) {
      var r = x.rnd, sr = x.sr, hz = 900 * Math.pow(.36, s.size), m = Math.pow(1.45, .45 - s.size), calls = [], t = 0, i, d, o = s.open, v, b, n, out, k, at, g, T, cyc, j, f;
      if (s.mode === 'hiss') { n = x.n(s.length + .1); b = D.noise(n, r); f = D.filter(b.slice(), sr, 'band', glide(n, [[0, 2600 * m], [.2, 4300 * m], [1, 3300 * m]], true), 1.1); D.filter(b, sr, 'band', 7200, .8); D.mix(f, b, 0, .5); D.multiply(f, D.points(n, sr, [[0, 0], [.03, 1], [s.length * .5, .7], [s.length, 0]])); g = D.drift(n, sr, 60, r); for (i = 0; i < n; i++) f[i] *= 1 - s.rough * .8 * g[i]; return f; }
      if (s.mode === 'purr') {
        // Short soft knocks about 25 times a second, a little stronger and higher on the way out than on the way in.
        n = size(x, 3 + s.length * 4); T = n / sr; cyc = Math.max(1, Math.round(T / 2.6)); out = pair(n); k = Math.round(T * (31 - s.size * 9)); var inn = bank(12, function () { return knock(sr, r, [95 * m, 210 * m, 430 * m], .04, .12); }), ex = bank(12, function () { return knock(sr, r, [120 * m, 290 * m, 610 * m, 1150 * m], .035, .22); });
        for (j = 0; j < k; j++) { v = (j / k * cyc) % 1; g = v < .55 ? Math.sin(Math.PI * v / .55) : .75 * Math.sin(Math.PI * (v - .55) / .45); at = (j + between(r, -.1, .1)) / k * n; put(out, pick(r, v < .55 ? ex : inn), at, (.12 + .88 * g) * between(r, .75, 1), 0); }
        g = D.buffer(n); for (i = 0; i < n; i++) { v = (i / n * cyc) % 1; g[i] = v < .55 ? Math.sin(Math.PI * v / .55) : .6 * Math.sin(Math.PI * (v - .55) / .45); }
        return blend(out, wide(x, n, 'pink', [['band', 900 * m, .6]], function (i) { return g[i]; }), power(out) * (.12 + s.rough * .5));
      }
      for (i = 0; i < s.count; i++) {
        d = s.length * (i ? between(r, .6, 1) : 1); v = hz * between(r, .95, 1.06);
        calls.push([t, throat(x, {
          seconds: d, pitch: scale([[0, 1 - .22 * s.bend], [.28, 1 + .28 * s.bend], [.6, 1 + .12 * s.bend], [1, 1 - .4 * s.bend]], v), env: [[0, 0], [.1, .45], [.32, 1], [.65, .75], [1, 0]],
          mouth: [[scale([[0, 380], [.3, 600 + 750 * o], [.65, 550 + 500 * o], [1, 450]], m), 2.5, 1], [scale([[0, 1500], [.22, 2300 + 300 * o], [.6, 1500 + 200 * o], [1, 950]], m), 3.5, 1.5 * (.35 + o)], [scale([[0, 2900], [.3, 3700], [1, 3100]], m), 4, .9 * (.3 + o)]],
          rough: .04 + s.rough * .3, growl: [45, s.rough * .6], breath: .03 + s.rough * .12, vib: [6, .008], body: [v * 1.3, .1],
        }), 1, 0]); t += d + between(r, .25, .5);
      }
      return space(lay(x, calls, .15), x, .3, .5, .12, true);
    },
  });

  SL.maker({
    id: 'farm', name: 'Farm animal', group: 'Animals', tip: 'Cow, sheep, goat and horse calls', loud: .9,
    settings: {
      kind: choice('Animal', 'Who is calling', 'cow', 'Voice', [['cow', 'Cow'], ['sheep', 'Sheep'], ['goat', 'Goat'], ['horse', 'Horse']]),
      shift: part('Pitch', 'A big old animal, or a young one', 0, 'Voice', { min: -12, max: 12, step: 1, unit: 'keys' }),
      length: part('Length', 'Short call, or a long one', .5, 'Voice'),
      shake: part('Shake', 'The bleating tremble in the voice', .5, 'Voice'),
      rough: part('Roughness', 'Smooth, or hoarse', .3, 'Voice'),
      count: part('How many', 'Calls in a row', 1, 'Voice', { min: 1, max: 4, step: 1, unit: 'x' }),
      distance: part('Distance', 'Right here, or in the far field', .1, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, k = Math.pow(2, s.shift / 12), m = Math.sqrt(k), R = s.rough, q = Math.pow(2, s.length * 1.6 - .8), calls = [], t = 0, i, d, v, sh = s.shake;
      for (i = 0; i < s.count; i++) {
        v = k * between(r, .95, 1.05);
        if (s.kind === 'cow') { d = 1.5 * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 95], [.25, 130], [.6, 165], [.85, 150], [1, 105]], v), env: [[0, 0], [.12, .6], [.5, 1], [.85, .8], [1, 0]], mouth: [[scale([[0, 230], [.3, 330], [.6, 560], [1, 420]], m), 3, 1.3], [scale([[0, 750], [.35, 850], [.65, 1050], [1, 800]], m), 4, .7], [2300 * m, 4, .22]], rough: .05 + R * .4, growl: [32, R * .5], vib: [5, .01 * sh], breath: .03 + R * .1, body: [260 * m, .5] }), 1, 0]); }
        else if (s.kind === 'horse') { d = 1.5 * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 620], [.08, 1050], [.3, 900], [.7, 560], [1, 300]], v), env: [[0, 0], [.06, 1], [.45, .9], [.75, .6], [1, 0]], mouth: [[1100 * m, 1.8, 1], [2200 * m, 2.5, .7], [3600, 3, .3]], rough: .15 + R * .4, growl: [11, .35 + sh * .5], vib: [11, .03 + .09 * sh], breath: .1 + R * .25, body: [800 * m, .25] }), 1, 0]); }
        else { d = (s.kind === 'goat' ? .75 : .95) * q; calls.push([t, throat(x, { seconds: d, pitch: scale(s.kind === 'goat' ? [[0, 330], [.15, 440], [.7, 420], [1, 330]] : [[0, 210], [.15, 285], [.7, 265], [1, 215]], v), env: [[0, 0], [.1, 1], [.6, .85], [1, 0]], mouth: [[scale([[0, 480], [.2, 800], [1, 650]], m), 3.5, 1], [scale([[0, 1300], [.2, 1700], [1, 1500]], m), 5, 1], [2700 * m, 5, .5]], rough: .08 + R * .4, growl: [s.kind === 'goat' ? 11 : 8.5, .25 + sh * .6], vib: [s.kind === 'goat' ? 11 : 8.5, .05 * sh], breath: .05 + R * .15 }), 1, 0]); }
        t += d + between(r, .3, .7);
      }
      return finish(lay(x, calls, .1 + s.distance * .6), x, .08 + s.distance * .5, s.distance, true);
    },
  });

  /* ---- Insects and frogs ---- */
  SL.maker({
    id: 'crickets', name: 'Crickets', group: 'Animals', tip: 'Night crickets, each with its own pitch and rhythm', loop: true, seamless: true, loud: .5,
    settings: {
      count: part('Crickets', 'How many you can pick out', 5, 'Crickets', { min: 1, max: 12, step: 1, unit: 'x' }),
      note: part('Pitch', 'Deep chirps, or thin high ones', 108, 'Crickets', { min: 94, max: 117, step: 1, unit: 'note' }),
      rate: part('Chirp speed', 'Chirps per second. Warm nights are faster', 2.2, 'Crickets', { min: .4, max: 6, step: .1, unit: 'per s' }),
      pulses: part('Pulses', 'Short clicks inside each chirp. Many turn it into a trill', 3, 'Crickets', { min: 1, max: 14, step: 1, unit: 'x' }),
      steady: part('Steady', 'Loose and natural, or like a clock', .6, 'Crickets'),
      field: part('Far field', 'The shimmer of hundreds more in the distance', .4, 'Night'),
      air: part('Night air', 'A soft low breath of open air', .25, 'Night'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, T = n / sr, out = pair(n), i, j, k, m, hz, one, pulse, gap, pan, g, start, pd, b, sh = drift(n, sr, 6, r);
      for (i = 0; i < s.count; i++) {
        hz = Math.min(sr * .42, D.hz(s.note + between(r, -2.5, 2.5))); pd = between(r, .011, .017); gap = Math.min(between(r, .028, .036), .8 / s.rate / Math.max(1, s.pulses)); pd = Math.min(pd, gap * .7); one = D.buffer((gap * s.pulses + .01) * sr);
        pulse = peep(x, pd, [[0, hz * .99], [.5, hz], [1, hz * .985]], { hold: .3, h: .02 }); for (j = 0; j < s.pulses; j++) D.mix(one, pulse, j * gap * sr, .55 + .45 * Math.min(1, j / Math.max(1, Math.min(4, s.pulses - 1))));
        m = Math.max(1, Math.round(s.rate * T * between(r, .75, 1.25))); pan = between(r, -.9, .9); g = i ? Math.pow(r(), 1.5) * .7 + .08 : 1; start = r() * n;
        k = r() < .5 && s.steady < .95 ? Math.floor(between(r, .2, .5) * m) : 0;   // some take a rest once per loop
        for (j = 0; j < m; j++) if (j >= k * (1 - s.steady)) put(out, one, start + (j + between(r, -.4, .4) * (1 - s.steady)) / m * n, g * between(r, .85, 1), pan);
      }
      m = D.peak(out) || 1;
      if (s.field > 0) { hz = Math.min(sr * .4, D.hz(s.note)); b = drift(n, sr, 28, r); blend(out, wide(x, n, '', [['band', hz * .97, 14]], function (i, c) { return .4 + .5 * sh[(i + c * 9000) % n] + .5 * b[i]; }), m * .085 * s.field); blend(out, wide(x, n, '', [['band', hz * .8, 18]], function (i, c) { return .3 + sh[(i + 50000 + c * 9000) % n]; }), m * .04 * s.field); }
      if (s.air > 0) blend(out, wide(x, n, 'pink', [['low', 600, .5], ['high', 90, .5]], 0), m * .07 * s.air);
      return out;
    },
  });

  SL.maker({
    id: 'cicadas', name: 'Cicadas', group: 'Animals', tip: 'The dry buzzing of insects in summer heat', loop: true, seamless: true, loud: .55,
    settings: {
      count: part('Insects', 'How many buzz at once', 4, 'Buzz', { min: 1, max: 8, step: 1, unit: 'x' }),
      note: part('Pitch', 'The color of the buzz', 110, 'Buzz', { min: 98, max: 117, step: 1, unit: 'note' }),
      rattle: part('Rattle speed', 'Separate clicks, or a smooth buzz', 120, 'Buzz', { min: 15, max: 260, step: 1, unit: 'per s' }),
      swell: part('Swells', 'How much each one rises and dies away', .6, 'Buzz'),
      pulse: part('Throb', 'A slower pulsing inside the buzz', .3, 'Buzz'),
      dry: part('Dryness', 'Ringing tone, or a papery rattle', .4, 'Buzz'),
      heat: part('Haze', 'The constant hiss of many more far away', .4, 'Buzz'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, T = n / sr, out = pair(n), i, j, m, hz, set, env, pan, g, u, w, th, v;
      for (i = 0; i < s.count; i++) {
        hz = Math.min(sr * .4, D.hz(s.note + between(r, -4, 3))); w = Math.min(.03, 1.6 / s.rattle);
        set = bank(5, function () { return tick(sr, r, hz * between(r, .985, 1.015), 9 - 7 * s.dry, w); }); set.forEach(function (b) { D.mix(b, D.modes(b.length, sr, [{ f: hz, a: .8, d: w }]), 0, 1 - s.dry * .8); });
        env = D.buffer(n); m = Math.max(1, Math.round(T / between(r, 4, 7))); for (j = 0; j < m; j++) hump(env, (j + r() * .8) / m * n, between(r, .45, .7) * n / m, between(r, .3, .5) * n / m, 1);
        m = Math.round(s.rattle * T * between(r, .9, 1.1)); th = Math.max(1, Math.round(between(r, 5, 9) * T)); pan = between(r, -.9, .9); g = i ? between(r, .25, .8) : 1;
        for (j = 0; j < m; j++) { u = Math.floor(j / m * n); v = 1 - s.swell + s.swell * Math.min(1.2, env[u]); v *= 1 - s.pulse * .8 * (.5 + .5 * Math.sin(TAU * th * j / m)); if (v > .01) put(out, set[j % 5], u, v * g * (j % 2 ? 1 : .75), pan); }
      }
      m = power(out); if (s.heat > 0) { th = drift(n, sr, 1.2, r); hz = D.hz(s.note); blend(out, wide(x, n, '', [['band', Math.min(sr * .4, hz * .9), 2.2]], function (i, c) { return .6 + .5 * th[(i + c * 20000) % n]; }), m * s.heat * .6); }
      return out;
    },
  });

  SL.maker({
    id: 'frogs', name: 'Frogs', group: 'Animals', tip: 'Frogs calling to each other around the water', loop: true, seamless: true, loud: .7,
    settings: {
      kind: choice('Call', 'Which kind of frog', 'ribbit', 'Frogs', [['ribbit', 'Ribbit'], ['bull', 'Deep croak'], ['peeper', 'Peepers'], ['toad', 'Toad trill'], ['mixed', 'Mixed']]),
      count: part('Frogs', 'How many call', 4, 'Frogs', { min: 1, max: 9, step: 1, unit: 'x' }),
      shift: part('Pitch', 'Big low frogs, or small high ones', 0, 'Frogs', { min: -12, max: 12, step: 1, unit: 'keys' }),
      busy: part('Busy', 'A lone croak, or all talking at once', .45, 'Frogs'),
      rough: part('Croakiness', 'Round and smooth, or rattling', .5, 'Frogs'),
      distance: part('Distance', 'At the edge of the pond, or beyond it', .2, 'Pond'),
      echo: part('Pond echo', 'The calls ringing over the water', .3, 'Pond'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), i, j, m, kinds = ['ribbit', 'bull', 'peeper', 'ribbit', 'toad'], R = s.rough;
      /* A croak is a run of quick clicks, each ringing in the frog's throat. */
      function pulses(seconds, rate, f1, f2, rise, env) {
        var b = D.buffer((seconds + .06) * sr), t = 0, u, set = bank(8, function (u) { var z = 1 + rise * u, d = Math.min(.05, 1.7 / rate), g = D.modes(Math.round(sr * d * 1.4), sr, [{ f: f1 * z, a: 1, d: d }, { f: f1 * z * 1.09, a: .5, d: d * .8 }, { f: f2 * z, a: .55, d: d * .6 }, { f: f2 * 1.55 * z, a: .2, d: d * .4 }]); D.mix(g, tick(sr, r, f2 * z, 1.5, .003), 0, R * .5); return g; });
        while (t < seconds) { u = t / seconds; D.mix(b, set[Math.min(7, Math.floor(u * 8))], t * sr, env(u) * between(r, .85, 1)); t += between(r, .96, 1.04) / rate; } D.filter(b, sr, 'high', f1 * .35, .7); return D.fades([b], sr, .001, .02)[0];
      }
      function call(kind, k) {
        var b, c;
        if (kind === 'ribbit') { b = pulses(.13, (70 + 50 * (1 - R)) * Math.sqrt(k), 640 * k, 1700 * k, .12, function (u) { return Math.min(1, .3 + u * 2) * (u > .85 ? .6 : 1); }); c = pulses(.17, (62 + 50 * (1 - R)) * Math.sqrt(k), 820 * k, 2150 * k, .22, function (u) { return Math.min(1, .4 + u * 2) * Math.min(1, (1 - u) * 5); }); m = D.buffer(sr * .36 + c.length); D.mix(m, b); D.mix(m, c, sr * .19, 1.1); return m; }
        if (kind === 'bull') return throat(x, { seconds: between(r, .55, .8), pitch: scale([[0, 88], [.3, 104], [.8, 98], [1, 78]], k), env: [[0, 0], [.25, 1], [.7, .9], [1, 0]], mouth: [[scale([[0, 210], [.4, 330], [1, 240]], k), 2.5, 1.2], [900 * Math.sqrt(k), 3, .35]], rough: .05 + R * .25, growl: [26, .2 + R * .7], breath: .03, body: [260 * k, .4] });
        if (kind === 'peeper') return peep(x, between(r, .1, .16), [[0, 2500 * k], [.6, 2850 * k], [1, 2950 * k]], { hold: .6, h: .03, buzz: R * .3, buzzRate: 60 });
        c = 1450 * k * between(r, .96, 1.04); return pulses(between(r, 1.3, 2.2), 26 + 14 * (1 - R), c, c * 1.9, .03, function (u) { return Math.min(1, u * 4, (1 - u) * 6); });
      }
      for (i = 0; i < s.count; i++) {
        var kind = s.kind === 'mixed' ? kinds[i % 5] : s.kind, k = Math.pow(2, (s.shift + between(r, -2.5, 2.5)) / 12), takes = bank(kind === 'peeper' ? 3 : 2, function () { var c = call(kind, k), g = .5 / Math.max(.02, D.loudness([c], sr)); return D.gain(c, g * .3); }), long = takes[0].length * 1.25, pan = between(r, -.85, .85), g = i ? between(r, .2, .8) : 1, start = r() * n;
        m = Math.max(1, Math.round(n / long * (.06 + .6 * s.busy * s.busy + .12 * s.busy) * between(r, .7, 1.2) * (kind === 'peeper' ? .5 : 1)));
        for (j = 0; j < m; j++) put(out, pick(r, takes), start + (j + between(r, -.4, .4) * (1 - Math.min(1, long * m / n))) / m * n, g * between(r, .7, 1), pan);
      }
      return finish(out, x, s.echo * .8, s.distance);
    },
  });

  SL.maker({
    id: 'flyer', name: 'Buzzing insects', group: 'Animals', tip: 'Bees, flies and mosquitoes circling around you', loop: true, seamless: true, loud: .6,
    settings: {
      count: part('Insects', 'One fly, or a whole swarm', 2, 'Buzz', { min: 1, max: 12, step: 1, unit: 'x' }),
      note: part('Pitch', 'Fat bumblebee, busy fly, or thin mosquito', 57, 'Buzz', { min: 43, max: 84, step: 1, unit: 'note' }),
      bright: part('Rasp', 'Soft hum, or a sharp buzz', .5, 'Buzz'),
      wander: part('Restless', 'How much the pitch darts about', .4, 'Flight'),
      pass: part('Fly past', 'How much they come close and leave again', .6, 'Flight'),
      pace: part('Speed', 'Slow circling, or quick darting', .4, 'Flight'),
      rest: part('Landings', 'They stop now and then', .1, 'Flight'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), i, j, k, near, side, fast, stop, f = D.buffer(n), sum, hz, b, p, a, v, L = out[0], R = out[1], swarm = s.count > 6;
      for (k = 0; k < s.count; k++) {
        hz = D.hz(s.note + between(r, -2, 2)); near = drift(n, sr, .3 + s.pace * 1.4, r); side = drift(n, sr, .25 + s.pace, r); fast = drift(n, sr, 3 + s.pace * 7, r); stop = drift(n, sr, .9, r); sum = 0;
        for (i = 0; i < n; i++) { j = i + 400 < n ? i + 400 : i + 400 - n; f[i] = hz * (1 + s.wander * (.16 * (fast[i] - .5) + .22 * (near[i] - .5)) + (near[j] - near[i]) * s.pass * 1.5); sum += f[i] / sr; }
        j = Math.max(1, Math.round(sum)) / sum; for (i = 0; i < n; i++) f[i] *= j;                // whole number of wing beats, so the loop joins
        b = D.osc(n, sr, 'saw', f, { phase: r() }); loopLow(b, sr, Math.min(sr * .4, hz * (3 + 22 * s.bright * s.bright) + 500)); loopLow(b, sr, hz * 1.4, 'high'); 
        for (i = 0; i < n; i++) { v = near[i]; a = (1 - s.pass) * .5 + s.pass * v * v * v * 1.4 + .03; if (s.rest > 0) a *= clamp((stop[i] - s.rest * .62) * 14, 0, 1); a *= (.8 + .3 * fast[i]) * (k ? .7 : 1); p = (side[i] * .9 + .05); L[i] += b[i] * a * (1 - p); R[i] += b[i] * a * p; }
      }
      return swarm ? blend(out, wide(x, n, 'pink', [['band', D.hz(s.note) * 3, .8]], 0), power(out) * .3) : out;
    },
  });

  /* ---- Places ---- a bed mixed from the makers above, so every layer stays a slider. */
  function layer(out, x, id, settings, level) {
    if (level <= 0) return; x.pool = x.pool || {}; var m = SL.MAKERS[id], y = { sr: x.sr, rnd: x.rnd, seed: x.seed, n: x.n, pool: x.pool, size: out[0].length }; blend2(out, m.make(SL.cleanSettings(m.settings, settings), y), level, x.sr);
  }
  /* Mixes by how loud the loudest moment sounds, which suits layers with silence between calls. */
  function blend2(out, chs, level, sr) { var g = level * .16 / Math.max(1e-5, D.loudness(chs, sr)); blend(out, chs, g * power(chs)); }
  SL.maker({
    id: 'place', name: 'Outdoor place', group: 'Places', tip: 'A whole place in one sound: turn up what lives and moves there', loop: true, seamless: true, loud: .6,
    settings: {
      wind: part('Wind', 'Moving air over the land', .4, 'Air'),
      gusts: part('Gusts', 'How much the wind comes and goes', .5, 'Air'),
      sand: part('Sand or snow', 'Dry grains in the wind', 0, 'Air'),
      hollow: part('Deep air', 'The low breath of a cave or a canyon', 0, 'Air'),
      leaves: part('Leaves', 'Trees and bushes stirring', .3, 'Life'),
      birds: part('Birds', 'Birds near and far', .4, 'Life'),
      crickets: part('Crickets', 'Chirping insects', 0, 'Life'),
      heat: part('Summer buzz', 'Dry insect buzzing in the heat', 0, 'Life'),
      frogs: part('Frogs', 'Frogs around the water', 0, 'Life'),
      flies: part('Flies', 'Flies passing your ear', 0, 'Life'),
      water: part('Running water', 'A stream close by', 0, 'Water'),
      bubbles: part('Bubbling', 'Slow bubbles coming up through mud', 0, 'Water'),
      drips: part('Drips', 'Echoing drops', 0, 'Water'),
    },
    make: function (s, x) {
      var n = x.n(10), out = pair(n), far = pair(n), slow, g;
      layer(out, x, 'wind', { strength: .15 + s.wind * .55, gusts: s.gusts, pace: .3, deep: .3, grit: s.sand, trees: 0 }, Math.max(s.wind, s.sand) * .6);
      layer(out, x, 'leaves', { amount: .5, gusts: s.gusts, pace: .3, dry: .35, hush: .7, twigs: .05 }, s.leaves * .38);
      layer(far, x, 'birds', { count: Math.round(2 + s.birds * 6), busy: .15 + s.birds * .5, distance: .5, echo: 0, air: 0 }, s.birds * .85);
      layer(out, x, 'crickets', { count: Math.round(2 + s.crickets * 6), field: .5, air: 0, steady: .55 }, s.crickets * .6);
      layer(out, x, 'cicadas', { count: 2, heat: .7, swell: .7 }, s.heat * .4);
      layer(far, x, 'frogs', { kind: 'mixed', count: Math.round(2 + s.frogs * 4), busy: .2 + s.frogs * .35, distance: .4, echo: 0 }, s.frogs * .7);
      if (s.birds > 0 || s.frogs > 0) { space(far, x, 1.5, .6, .45); D.mix(out[0], far[0]); D.mix(out[1], far[1]); }
      layer(out, x, 'flyer', { count: 1, note: 56, pass: .95, rest: .5, bright: .4 }, s.flies * .4);
      layer(out, x, 'stream', { flow: .35, size: .4, babble: .7, rush: .3 }, s.water * .55);
      layer(out, x, 'bubbles', { amount: .2, size: .8, string: .15, fizz: 0, hum: 0, muffle: .4 }, s.bubbles * .7);
      layer(out, x, 'drips', { rate: .7, spots: 4, note: 82, echo: .75, size: .75, air: 0 }, s.drips * .7);
      if (s.hollow > 0) { slow = drift(n, x.sr, .35, x.rnd); g = pair(n); blend(g, wide(x, n, 'brown', [['low', 170, .9], ['high', 38, .7]], function (i, c) { return .55 + .7 * slow[(i + c * 15000) % n]; }), 1); blend(g, wide(x, n, 'pink', [['band', function (i) { return 215 + 90 * slow[i]; }, 7]], function (i) { return .3 + slow[i]; }), .5); blend(g, wide(x, n, 'pink', [['band', function (i) { return 480 + 160 * slow[i]; }, 5]], function (i) { return .2 + slow[i]; }), .2); blend2(out, g, s.hollow * .7, x.sr); }
      return out;
    },
  });

  SL.maker({
    id: 'town', name: 'Town', group: 'Places', tip: 'People talking all around, with steps, work and doors. No real words', loop: true, seamless: true, loud: .65,
    settings: {
      people: part('People', 'A few voices, or a packed square', .5, 'Voices'),
      murmur: part('Murmur', 'How much the voices stand out', .7, 'Voices'),
      voice: part('Voice pitch', 'Mostly deep voices, or mostly light ones', .4, 'Voices'),
      cheer: part('Lively', 'Quiet talk, or excited chatter', .4, 'Voices'),
      steps: part('Footsteps', 'People walking on stone', .35, 'Work'),
      craft: part('Workshop', 'A hammer ringing somewhere', .2, 'Work'),
      clatter: part('Clatter', 'Cups, crates and doors', .25, 'Work'),
      birds: part('Birds', 'A few birds on the roofs', .15, 'Place'),
      muffle: part('Distance', 'In the middle of it, or behind a wall', .2, 'Place'),
      echo: part('Echo', 'Open square, or a stone hall', .3, 'Place'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, T = n / sr, out = pair(n), b, i, j, k, talkers = Math.round(3 + s.people * 17), vowels = [[700, 1200], [400, 1900], [320, 2300], [450, 850], [350, 700], [580, 1500], [480, 1150]], set, t, at, d, pan, g, hz, stop, f;
      if (s.murmur > 0) {
        b = pair(n);
        // Eight throats, each with its own few sounds. Talkers borrow one and speak in phrases with pauses.
        set = bank(8, function (u) { var base = 95 * Math.pow(2.3, clamp(s.voice + between(r, -.35, .35), 0, 1)); return bank(7, function () { var v = pick(r, vowels), w = pick(r, vowels), m = Math.pow(base / 120, .3), p = base * between(r, .88, 1.15 + s.cheer * .45); return throat(x, { seconds: between(r, .11, .24), pitch: [[0, p * 1.05], [.4, p * between(r, 1, 1.12 + s.cheer * .15)], [1, p * .9]], env: [[0, 0], [.2, 1], [.6, .8], [1, 0]], mouth: [[[[0, v[0] * m], [1, w[0] * m]], 5, 1], [[[0, v[1] * m], [1, w[1] * m]], 7, .45], [2700 * m, 6, .12]], rough: .08, breath: .06, body: [260, .15] }); }); });
        for (i = 0; i < talkers; i++) {
          k = set[i % 8]; pan = between(r, -.9, .9); g = i < 2 ? 1 : between(r, .25, .8); t = r() * T; stop = t + T - .4; d = between(r, .85, 1.2) * (1.15 - s.cheer * .35);
          while (t < stop) { j = 3 + Math.floor(r() * 9); f = between(r, .7, 1); while (j-- > 0 && t < stop) { put(b, pick(r, k), t * sr, g * f * between(r, .5, 1), pan); if (r() < .3) put(b, tick(sr, r, between(r, 2800, 5000), 1, .03), (t - .03) * sr, g * .12, pan); t += between(r, .12, .24) * d; f *= .95; } t += between(r, .25, 1.3) * (1.3 - s.cheer * .6); }
        }
        blend2(out, b, s.murmur, sr);
      }
      if (s.steps > 0) { b = pair(n); for (i = 0; i < 2 + s.steps * 6; i++) { k = Math.round(T * between(r, 1.5, 2.1)); at = r() * n; pan = between(r, -.9, .9); d = between(r, -.5, .5); g = between(r, .25, 1); hz = between(r, 280, 620); set = bank(3, function () { var z = knock(sr, r, [hz, hz * 2.4], .025, 1.6); D.mix(z, tick(sr, r, 1700, .7, .02), 0, .5); return z; }); for (j = 0; j < k; j++) { t = j / k; put(b, pick(r, set), at + (j + between(r, -.05, .05)) / k * n, g * Math.pow(Math.sin(Math.PI * t), 2) * between(r, .6, 1), pan + d * t); } } blend2(out, b, s.steps * .5, sr); }
      if (s.craft > 0) { b = pair(n); hz = between(r, 900, 1300); for (i = 0; i < 2; i++) { at = (i / 2 + r() * .2) * n; for (j = 0; j < 4 + Math.floor(r() * 4); j++) { put(b, D.modes(Math.round(sr * .6), sr, [{ f: hz, a: 1, d: .45 }, { f: hz * 2.32, a: .7, d: .3 }, { f: hz * 3.85, a: .5, d: .2 }, { f: hz * 5.4, a: .3, d: .1 }]), at, between(r, .6, 1), .5); at += sr * between(r, .42, .5); } } outdoors(b, x, .4, .5); blend2(out, b, s.craft * .45, sr); }
      if (s.clatter > 0) { b = pair(n); scatter(x, n, .4 + 2.2 * s.clatter, 0, function (at) { var z = r(), pan = between(r, -.8, .8), f = z < .5 ? between(r, 2200, 4200) : between(r, 150, 420), m = z < .5 ? 1 + Math.floor(r() * 3) : 1, j; for (j = 0; j < m; j++) put(b, knock(sr, r, [f * between(r, .95, 1.05), f * 2.2, f * 3.7], z < .5 ? .09 : .07, z < .5 ? .4 : 1), at + j * sr * between(r, .07, .16), between(r, .3, 1), pan); }); blend2(out, b, s.clatter * .5, sr); }
      layer(out, x, 'birds', { count: 3, busy: .25, mix: 'small', distance: .5, air: 0 }, s.birds * .5);
      blend(out, wide(x, n, 'pink', [['low', 520, .5], ['high', 70, .5]], 0), .012 + .01 * s.people);
      if (s.muffle > 0) out.forEach(function (z) { loopLow(z, sr, 13000 * Math.pow(.045, s.muffle)); });
      return s.echo > 0 ? space(out, x, .4 + s.echo * 2.2, .55, s.echo * .9) : out;
    },
  });
});
