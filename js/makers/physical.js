/* Real-world sounds: steps, hits, breaks, doors, tools, cloth, weapons.
   Nearly all of it is built from five small parts that add themselves to a sheet {b, sr, rnd}:
   tone (one ringing mode), strike (a struck object), puff (short noise), grains (many tiny ticks)
   and rub (stick and slip friction ringing a body). */
Soundloft.define('makers/physical', function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2;

  /* ---- setting shortcuts ---- */
  function pct(label, tip, value, section) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%', section: section }; }
  function num(label, tip, value, min, max, step, unit, section) { return { label: label, tip: tip, value: value, min: min, max: max, step: step, unit: unit, section: section }; }
  function pick(label, tip, value, options, section) { return { label: label, tip: tip, value: value, options: options, section: section }; }

  /* ---- parts ---- */
  function sheet(x, seconds) { return { b: D.buffer(x.n(seconds)), sr: x.sr, rnd: x.rnd }; }
  /* Every maker here goes through this: one-shots lose their silent end, so files stay short. */
  function maker(m) {
    var make = m.make;
    if (!m.loop) m.make = function (s, x) {
      var out = make(s, x), chs = Array.isArray(out) ? out : [out], top = D.peak(chs) * .0012, end = 0;
      chs.forEach(function (b) { var i = b.length - 1; while (i > end && Math.abs(b[i]) < top) i--; end = i; });
      end = Math.min(chs[0].length, end + Math.round(.02 * x.sr)); chs = chs.map(function (b) { return b.slice(0, end); });
      return chs.length > 1 ? chs : chs[0];
    };
    SL.maker(m);
  }
  function span(c, a, b) { return a + (b - a) * c.rnd(); }
  function near(c, v, amount) { return v * (1 + (c.rnd() * 2 - 1) * amount); }
  function pow2(v) { return Math.pow(2, v); }

  /* One ringing mode: Hz, level, seconds until quiet. */
  function tone(c, at, f, g, d) {
    var sr = c.sr, b = c.b, i = Math.max(0, Math.round(at * sr)), r, k, r2, y1 = 0, y, t, end;
    if (!(f > 18) || f > sr * .45 || !g) return;
    d = Math.max(.002, d); r = Math.exp(-6.9 / (d * sr)); k = 2 * r * Math.cos(TAU * f / sr); r2 = r * r; y = g * r * Math.sin(TAU * f / sr);
    end = Math.min(b.length, i + Math.ceil(d * sr * 1.1));
    for (; i < end; i++) { b[i] += y1; t = k * y - r2 * y1; y1 = y; y = t; }
  }
  /* Low thump whose pitch falls from f0 to f1. */
  function thump(c, at, f0, f1, d, g, fall) {
    var sr = c.sr, b = c.b, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(b.length - i0, Math.ceil(d * sr)), p = 0, i, t, k = 5.5 / d, q = 1 / (fall || d * .2), a = .002 * sr;
    for (i = 0; i < n; i++) { t = i / sr; p += (f1 + (f0 - f1) * Math.exp(-t * q)) / sr; b[i0 + i] += Math.sin(p * TAU) * g * Math.min(1, i / a) * Math.exp(-t * k) * (1 - i / n); }
  }
  /* Short breath of noise between lo and hi Hz. a = rise, d = fall, both seconds. */
  function puff(c, at, lo, hi, a, d, g, color) {
    if (g <= 0) return;
    var sr = c.sr, n = D.noise((a + d) * sr, c.rnd, color), i, an = Math.max(1, a * sr), k = 5 / (d * sr), v;
    D.filter(n, sr, 'high', lo, .7); D.filter(n, sr, 'low', hi, .7);
    for (i = 0; i < n.length; i++) { v = i < an ? Math.sin(i / an * Math.PI / 2) : Math.exp(-(i - an) * k); n[i] *= v * v * (i < an ? 1 : 1 / v); }
    D.mix(c.b, n, at * sr, g);
  }
  /* Many tiny ticks, like loose stones or dry leaves. o: {n, len, lo, hi, d, g, uneven (big = a few loud ones), skew (above 1 = early, 0 = swell)} */
  function grains(c, at, o) {
    var i, u, g;
    for (i = 0; i < o.n; i++) {
      u = o.skew === 0 ? (c.rnd() + c.rnd()) / 2 : Math.pow(c.rnd(), o.skew || 1);
      g = Math.pow(c.rnd(), o.uneven === undefined ? 2 : o.uneven) * (o.skew === 0 ? .25 + .75 * hump(u) : 1 - u * .8);
      tone(c, at + u * o.len, o.lo * Math.pow(o.hi / o.lo, c.rnd()), g * o.g * (c.rnd() < .5 ? -1 : 1), o.d * span(c, .5, 1.6));
    }
  }
  /* Hz, ratios of the modes, ring seconds, how much sooner high modes die, contact noise [lo, hi, seconds, level],
     pair = small detune that makes thin things shimmer, bits = [lo, hi, seconds] of the crumbs it breaks into. */
  var MAT = {
    wood: { f: 250, r: [1, 1.71, 2.43, 3.38, 4.21, 5.6, 7.3], d: .12, damp: .8, n: [350, 3200, .016, .55], bits: [700, 4200, .007] },
    hollow: { f: 125, r: [1, 1.52, 2.33, 3.12, 3.9, 5.25, 6.8, 9.1], d: .24, damp: .8, n: [250, 2400, .02, .5], bits: [600, 3600, .008] },
    stone: { f: 780, r: [1, 1.37, 1.83, 2.41, 2.96, 3.7, 4.6, 6.1], d: .05, damp: .45, n: [500, 7000, .022, 1.1], bits: [1300, 6500, .005] },
    metal: { f: 290, r: [1, 1.59, 2.14, 2.3, 2.92, 3.6, 4.06, 5.13, 6.2, 7.9, 9.6, 12.4, 15.3, 19.6, 24.1], d: 1.3, damp: .5, pair: .004, n: [1500, 9000, .008, .5], bits: [2500, 9000, .03] },
    sheet: { f: 128, r: [1, 1.41, 1.87, 2.23, 2.9, 3.35, 4.1, 5.2, 6.6, 8.3, 11.2, 15.1, 19, 25.7, 34, 43], d: .75, damp: .35, pair: .009, n: [900, 7000, .02, .8], bits: [1800, 7500, .03] },
    glass: { f: 1450, r: [1, 1.73, 2.32, 3.1, 4.25, 5.4, 6.63, 8.8], d: .42, damp: .55, pair: .0025, n: [2500, 12000, .006, .6], bits: [3000, 12000, .03] },
    pottery: { f: 610, r: [1, 1.47, 2.09, 2.56, 3.39, 4.5, 6.2, 8.1], d: .13, damp: .5, n: [900, 7000, .012, .8], bits: [1200, 6500, .012] },
    plastic: { f: 520, r: [1, 1.6, 2.7, 3.9, 5.3, 7.4], d: .045, damp: .4, n: [900, 6000, .008, .6], bits: [1500, 6000, .006] },
    ice: { f: 1750, r: [1, 1.52, 1.97, 2.8, 3.6, 4.7, 6.1], d: .11, damp: .5, pair: .003, n: [1800, 10000, .012, .9], bits: [2500, 9500, .01] },
    soft: { f: 82, r: [1, 1.63, 2.4, 3.5], d: .09, damp: .7, n: [120, 900, .035, .9], bits: [300, 1600, .006] },
    dirt: { f: 115, r: [1, 1.7, 2.6, 3.7], d: .06, damp: .6, n: [180, 1500, .035, 1.2], bits: [600, 3200, .004] },
  };
  /* A struck object. o: {size 0 to 1, hard 0 to 1 (what hits it), ring 0 to 1, g, noise} */
  function strike(c, at, m, o) {
    var f0 = m.f * pow2((.5 - o.size) * 3.2), cut = 260 * pow2((o.hard === undefined ? .6 : o.hard) * 6), ring = pow2((o.ring === undefined ? .5 : o.ring) * 4 - 2) * pow2((o.size - .5) * 1.2), g = o.g === undefined ? 1 : o.g, noise = o.noise === undefined ? 1 : o.noise, i, f, a, d, s = pow2((.5 - o.size) * 1.4);
    for (i = 0; i < m.r.length; i++) {
      f = f0 * m.r[i] * near(c, 1, .035); a = g * span(c, .35, 1) * Math.pow(m.r[i], -.35) / (1 + f * f / (cut * cut)); d = m.d * ring * Math.pow(m.r[i], -m.damp) * near(c, 1, .2);
      if (m.pair) { tone(c, at, f, a * .6, d); tone(c, at, f * (1 + m.pair * span(c, .4, 1.4)), a * .5, d * .8); } else tone(c, at, f, a, d);
    }
    if (noise) puff(c, at, m.n[0] * s, Math.min(m.n[1] * s, cut * 2.2), .0006, m.n[2] * (.7 + o.size * .6), g * m.n[3] * noise * (.5 + (o.hard === undefined ? .6 : o.hard)));
  }
  /* Ring a list of modes [[Hz, level, seconds]] with any input. Adds to the sheet. */
  function body(c, at, input, modes) {
    var sr = c.sr, b = c.b, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(input.length + Math.ceil(sr * Math.max.apply(null, modes.map(function (m) { return m[2]; }))), b.length - i0), m0 = input.length;
    modes.forEach(function (m) {
      if (m[0] > sr * .45) return;
      var r = Math.exp(-6.9 / (m[2] * sr)), k = 2 * r * Math.cos(TAU * m[0] / sr), r2 = r * r, g = m[1] * Math.sin(TAU * m[0] / sr), y1 = 0, y2 = 0, y, i;
      for (i = 0; i < n; i++) { y = (i < m0 ? input[i] * g : 0) + k * y1 - r2 * y2; y2 = y1; y1 = y; b[i0 + i] += y; }
    });
  }
  /* Friction that sticks and slips: a train of uneven clicks ringing a body. rate(u) in slips per second, level(u), u from 0 to 1. */
  function rub(c, at, o) {
    var sr = c.sr, n = Math.round(o.len * sr), e = D.buffer(n), i, t = Math.min(o.len * .4, .4 / Math.max(4, o.rate(0))), u, g, w, k;
    while (t < o.len) {
      u = t / o.len; i = Math.floor(t * sr); g = o.level(u) * o.g * (1 - (o.rough || 0) * c.rnd()); w = Math.max(1, sr * .00011 * (o.wide || 1));
      if (c.rnd() > (o.skip || 0)) for (k = 0; k < w * 5 && i + k < n; k++) e[i + k] += Math.exp(-k / w) * (.4 + 1.2 * c.rnd()) * g / Math.sqrt(w);
      t += Math.max(1 / 3000, near(c, 1, o.uneven || .05) / Math.max(4, o.rate(u)));
    }
    D.filter(e, sr, 'high', o.wide > 2 ? 50 : 260, .7);
    body(c, at, e, o.modes);
  }
  /* A creak broken into two or three uneven parts, like a real hinge. */
  function creaks(c, at, kind, o) {
    var k = o.len > .35 ? 2 + (c.rnd() < .5 ? 1 : 0) : 1, i, t = at, l, left = o.len, p = o.pitch, q = {};
    for (i in o) q[i] = o[i];
    for (i = 0; i < k; i++) { l = i === k - 1 ? left : left / (k - i) * span(c, .6, 1.25); q.len = l * (k > 1 ? span(c, .68, .9) : 1); q.pitch = p * span(c, .8, 1.3); q.g = o.g * (i ? span(c, .45, 1) : .9); creak(c, t, kind, q); t += l; left -= l; }
  }
  function hump(u) { return Math.sin(Math.PI * SL.clamp(u, 0, 1)); }
  var CREAK = {
    wood: [[310, .5, .03], [520, .8, .025], [870, 1, .02], [1330, .8, .015], [1900, .6, .01], [2900, .45, .008], [4400, .3, .005]],
    metal: [[640, .5, .09], [1120, .8, .11], [1730, 1, .09], [2480, .8, .07], [3650, .5, .05], [5200, .3, .04]],
    rope: [[190, .7, .02], [340, 1, .016], [610, .8, .012], [1050, .5, .008], [1900, .3, .005]],
    leather: [[260, .6, .02], [470, 1, .014], [900, .9, .01], [1700, .6, .007], [2700, .3, .005]],
  };
  /* Creak with a wandering pitch. o: {len, pitch (slips per second), tension, rough, g, size} */
  function creak(c, at, kind, o) {
    var a = span(c, .55, .9), b = span(c, 1.25, 1.9), z = span(c, .6, 1.1), wob = span(c, 2, 4.5), ph = c.rnd() * 6, k = pow2((.5 - (o.size === undefined ? .5 : o.size)) * 1.6);
    rub(c, at, {
      len: o.len, g: o.g, rough: .25 + o.rough * .7, uneven: .02 + o.rough * .22, skip: o.rough * .25, wide: 1.4 - o.tension * .8,
      rate: function (u) { return o.pitch * (u < .55 ? a + (b - a) * u / .55 : b + (z - b) * (u - .55) / .45) * (1 + .1 * Math.sin(u * wob * 6.3 + ph)); },
      level: function (u) { return Math.pow(hump(Math.pow(u, .8)), .6) * (.65 + .35 * Math.sin(u * wob * 9 + ph)); },
      modes: CREAK[kind].map(function (m) { return [m[0] * k * near(c, 1, .08) * (.8 + o.tension * .4), m[1], m[2] * (.6 + o.tension * .9)]; }),
    });
    if (kind === 'rope') { grains(c, at, { n: Math.round(o.len * 260), len: o.len, lo: 700, hi: 4200, d: .003, g: .45 * o.g, uneven: 4, skew: 0 }); swish(c, at, { len: o.len, lo: 500, hi: 3000, g: .3 * o.g, flick: 40, crisp: .7 }); }
  }
  /* Cloth, paper and leather moving: noise whose level flickers. o: {len, lo, hi, g, flick (per s), crisp, swells} */
  function swish(c, at, o) {
    var sr = c.sr, n = D.noise(o.len * sr, c.rnd, 'pink'), f = D.drift(n.length, sr, o.flick, c.rnd), f2 = D.drift(n.length, sr, o.flick * 4.3, c.rnd), i, u, v, p = 1 + o.crisp * 3;
    D.filter(n, sr, 'high', o.lo, .7); D.filter(n, sr, 'low', o.hi, .7);
    for (i = 0; i < n.length; i++) { u = i / n.length; v = o.level ? o.level(u) : Math.pow(hump(Math.pow(u, .7)), 1.3); n[i] *= v * Math.pow(f[i] * .7 + f2[i] * .3, p) * (1 + p * .5); }
    D.mix(c.b, n, at * sr, o.g);
  }
  /* Moving air. o: {len, lo, hi (Hz at rest and at top speed), g, q, peak (where it is fastest, 0 to 1), flutter} */
  function air(c, at, o) {
    var sr = c.sr, n = D.noise(o.len * sr, c.rnd), fl = D.drift(n.length, sr, 26, c.rnd), i, u, v, pk = o.peak || .55;
    function speed(u) { return u < pk ? Math.pow(Math.sin(u / pk * Math.PI / 2), 1.6) : Math.pow(Math.cos((u - pk) / (1 - pk) * Math.PI / 2), 1.3); }
    D.filter(n, sr, 'band', function (t) { return o.lo * Math.pow(o.hi / o.lo, speed(t / o.len)); }, o.q || 1);
    for (i = 0; i < n.length; i++) { u = i / n.length; v = speed(u); n[i] *= v * v * (1 - (o.flutter || 0) * fl[i]); }
    D.mix(c.b, n, at * sr, o.g * 2);
  }
  /* A water drop bubble: a short tone that rises. */
  function bubble(c, at, f, g, d, rise) {
    var sr = c.sr, i0 = Math.round(at * sr), n = Math.min(c.b.length - i0, Math.ceil(d * sr)), p = 0, i, u;
    for (i = 0; i < n; i++) { u = i / n; p += f * (1 + rise * u) / sr; c.b[i0 + i] += Math.sin(p * TAU) * g * Math.min(1, i / 40) * Math.pow(1 - u, 2.2); }
  }

  /* ---- feet ---- */
  /* thump [Hz, seconds, level], air = noise puffs [lo, hi, rise, fall, level], bits = loose crumbs, hit = struck surface [material, size, ring, level] */
  var GROUND = {
    grass: { name: 'Grass', thump: [92, .07, .42], air: [[700, 3400, .014, .06, .34], [200, 800, .006, .045, .4]], bits: { n: 42, len: .13, lo: 1300, hi: 4800, d: .006, g: .26, uneven: 2.6, skew: 0 } },
    dirt: { name: 'Dirt', thump: [105, .085, .95], air: [[180, 1300, .003, .05, .7]], bits: { n: 32, len: .12, lo: 700, hi: 3200, d: .0045, g: .35, uneven: 3.5, skew: 1.6 } },
    stone: { name: 'Stone', thump: [150, .05, .35], air: [[900, 5200, .001, .018, .55]], hit: ['stone', .42, .25, .5], bits: { n: 9, len: .06, lo: 2000, hi: 6500, d: .003, g: .22, uneven: 2, skew: 1.5 } },
    wood: { name: 'Wood', thump: [112, .1, .5], air: [[500, 3200, .001, .012, .55]], hit: ['hollow', .36, .5, .8], bits: null },
    snow: { name: 'Snow', thump: [90, .07, .28], air: [[500, 2800, .02, .09, .12]], bits: { n: 0 }, crunch: 1 },
    sand: { name: 'Sand', thump: [82, .06, .16], air: [[2300, 8500, .035, .15, .5], [300, 1100, .012, .06, .08]], bits: { n: 150, len: .2, lo: 3000, hi: 9000, d: .0016, g: .16, uneven: 2, skew: 0 } },
    gravel: { name: 'Gravel', thump: [100, .06, .3], air: [[1200, 6000, .006, .06, .16]], bits: { n: 80, len: .17, lo: 1100, hi: 6800, d: .009, g: .62, uneven: 2.4, skew: 1.25 } },
    leaves: { name: 'Leaves', thump: [90, .06, .2], air: [[2200, 9000, .012, .1, .2]], bits: { n: 170, len: .24, lo: 1500, hi: 10500, d: .0028, g: .55, uneven: 4, skew: 1.1 }, crackle: 1 },
    metal: { name: 'Metal', thump: [130, .08, .3], air: [[1500, 6500, .001, .012, .35]], hit: ['sheet', .46, .42, .5], bits: null, rattle: 1 },
    water: { name: 'Shallow water', thump: [110, .06, .25], air: [[320, 2400, .008, .13, .6], [2500, 8000, .03, .18, .1]], bits: null, splash: 1 },
    mud: { name: 'Mud', thump: [78, .1, .7], air: [[160, 900, .012, .08, .5]], bits: null, squelch: 1 },
  };
  var GROUNDS = Object.keys(GROUND).map(function (k) { return [k, GROUND[k].name]; });

  /* One contact with the ground. o: {force, soft, loose, toe} */
  function contact(c, at, kind, o) {
    var G = GROUND[kind], F = o.force, toe = o.toe, hard = 1 - o.soft, i, j, k, t, m, B;
    thump(c, at, near(c, G.thump[0], .08) * (1.9 - o.soft * .4) * (toe ? 1.25 : 1) * pow2(.4 - o.weight * .8), near(c, G.thump[0], .08) * (toe ? 1.2 : 1) * pow2(.4 - o.weight * .8), G.thump[1] * (.8 + o.weight * .6), G.thump[2] * F * (toe ? .5 : 1) * (.35 + o.weight * 1.3));
    G.air.forEach(function (a) { puff(c, at, a[0], a[1] * (1 - o.soft * .35), a[2] * (1 + o.soft) * (toe ? 1.2 : 1), near(c, a[3], .2) * (toe ? 1.3 : 1), a[4] * F * (toe ? .8 : 1) * near(c, 1, .2) * (a[2] < .004 ? .3 + hard : 1)); });
    if (G.hit) strike(c, at, MAT[G.hit[0]], { size: G.hit[1] + (toe ? -.09 : 0) + (o.weight - .5) * .12, hard: .25 + hard * .62, ring: G.hit[2], g: G.hit[3] * F * (toe ? .6 : 1), noise: hard });
    B = G.bits; if (B && B.n) grains(c, at, { n: Math.round(B.n * (.25 + o.loose * 1.5) * (toe ? .8 : 1)), len: B.len * (toe ? 1.25 : 1), lo: B.lo, hi: B.hi * (1 - o.soft * .3), d: B.d, g: B.g * F, uneven: B.uneven, skew: B.skew });
    if (G.crunch) { // packed snow: slips of ice that speed up as the foot sinks, over a bed of tiny ticks
      k = span(c, 62, 90) * (toe ? 1.3 : 1); m = .1 + .05 * o.loose;
      rub(c, at + .004, { len: m, g: 1.5 * F, rough: .85, uneven: .65, skip: .1, wide: .55, rate: function (u) { return k * (1 + u * 2.2); }, level: function (u) { return Math.pow(hump(Math.pow(u, .75)), .8); }, modes: [[520, .3, .01], [980, .55, .009], [1550, .8, .007], [2350, .8, .006], [3500, .7, .005], [5200, .5, .004]] });
      grains(c, at + .004, { n: Math.round(150 * (.3 + o.loose * 1.4)), len: m * 1.25, lo: 1400, hi: 7500, d: .0022, g: .55 * F, uneven: 2, skew: 0 });
    }
    if (G.crackle) for (j = 0, k = 3 + Math.round(o.loose * 9); j < k; j++) { // bigger dry leaves snapping
      t = at + Math.pow(c.rnd(), 1.2) * .2; puff(c, t, 1800, 9000, .0004, span(c, .003, .012), span(c, .2, .75) * F); tone(c, t, span(c, 900, 2600), .12 * F, .012);
    }
    if (G.rattle) for (j = 0; j < 2 + o.loose * 4; j++) strike(c, at + span(c, .012, .09), MAT.sheet, { size: span(c, .22, .34), hard: .8, ring: .15, g: span(c, .03, .13) * F * o.loose * 1.6, noise: .4 });
    if (G.splash) {
      puff(c, at, 180, 1000, .004, .1, .95 * F);
      grains(c, at + .02, { n: Math.round(70 * (.3 + o.loose * 1.4)), len: .3, lo: 1800, hi: 8500, d: .006, g: .2 * F, uneven: 3, skew: 1.4 });
      for (j = 0, k = 9 + Math.round(o.loose * 26); j < k; j++) { t = Math.pow(c.rnd(), 1.5); bubble(c, at + .015 + t * .32, 480 * pow2(c.rnd() * 2.4), span(c, .06, .22) * F * (1 - t * .7), span(c, .008, .026), span(c, .05, .5)); }
    }
    if (G.squelch) {
      for (i = 0, k = toe ? 5 : 3; i < k; i++) { t = at + .02 + i * span(c, .018, .04); bubble(c, t, span(c, 170, 430) * (1 + i * .16), span(c, .16, .32) * F * (1 - i * .12), span(c, .022, .045), toe ? span(c, .5, 1.3) : -span(c, .2, .5)); }
      m = D.noise(.16 * c.sr, c.rnd); D.filter(m, c.sr, 'band', toe ? function (t) { return 320 * pow2(t * 13); } : function (t) { return 1100 * pow2(-t * 11); }, 3.2);
      j = D.drift(m.length, c.sr, 55, c.rnd); for (i = 0; i < m.length; i++) m[i] *= hump(i / m.length) * j[i] * j[i];
      D.mix(c.b, m, (at + .012) * c.sr, 3.6 * F * (.5 + o.loose * .8));
    }
  }
  /* Foot or knee sliding: noise and crumbs that suit the ground. */
  function scuff(c, at, kind, len, g) {
    var B = GROUND[kind].bits, wet = kind === 'water' || kind === 'mud', lo = wet ? 250 : kind === 'wood' ? 500 : 1100, hi = wet ? 2600 : kind === 'dirt' ? 3200 : kind === 'wood' ? 3500 : 6500;
    swish(c, at, { len: len, lo: lo, hi: hi, g: g * .8, flick: 45, crisp: .3 });
    grains(c, at, { n: Math.round(len * 420), len: len, lo: lo * 1.2, hi: hi * 1.2, d: B && B.n ? B.d : .003, g: g * .28, uneven: 3, skew: 0 });
    if (kind === 'metal') { var n = D.noise(len * c.sr, c.rnd); for (var i = 0; i < n.length; i++) n[i] *= hump(i / n.length) * .06 * g; body(c, at, n, [[310, .6, .2], [720, .8, .2], [1340, 1, .15], [2210, .7, .1], [3700, .5, .1]]); }
  }
  function gear(c, at, len, g) {
    if (g <= 0) return;
    swish(c, at, { len: len, lo: 500, hi: 4200, g: g * .3, flick: 22, crisp: .5 });
    for (var i = 0; i < 1 + g * 8; i++) strike(c, at + c.rnd() * len, MAT.metal, { size: span(c, -.35, -.1), hard: .95, ring: .02, g: g * span(c, .04, .13), noise: .3 });
  }

  maker({
    id: 'footstep', name: 'Footstep', group: 'Footsteps', tip: 'One step, heel then toe, on eleven kinds of ground',
    loud: function (s) { return .45 + s.weight * .45; },
    settings: {
      ground: pick('Ground', 'What the foot lands on', 'grass', GROUNDS, 'Ground'),
      loose: pct('Loose bits', 'More crunch, crumbs or splash', .5, 'Ground'),
      weight: pct('Weight', 'Light child or heavy giant', .45, 'Foot'),
      soft: pct('Softness', 'Hard boot or bare foot', .35, 'Foot'),
      pace: num('Heel to toe', 'Time between the heel and the toe', .12, .03, .35, .01, 's', 'Foot'),
      toe: pct('Toe push', 'How strongly the toe pushes off', .6, 'Foot'),
      scrape: pct('Scrape', 'Foot drags across the ground', .08, 'Extras'),
      gear: pct('Gear', 'Cloth and buckles moving with the step', 0, 'Extras'),
    },
    make: function (s, x) {
      var G = GROUND[s.ground], c = sheet(x, s.pace * 1.2 + (s.ground === 'metal' ? .75 : s.ground === 'water' ? .5 : .36) + s.scrape * .15), pace = near(c, s.pace, .18), o = { force: near(c, 1, .12), soft: s.soft, loose: s.loose, weight: s.weight };
      contact(c, .006, s.ground, o);
      if (!G.hit) swish(c, .02, { len: pace + .08, lo: 700, hi: 4200, g: .1 + s.loose * .12, flick: 40, crisp: .3 });
      if (s.toe > 0) { o.toe = true; o.force = near(c, .35 + s.toe * .75, .15); contact(c, .006 + pace, s.ground, o); }
      if (s.scrape > 0) scuff(c, .006 + pace * span(c, .2, .5), s.ground, .1 + s.scrape * .28, s.scrape * near(c, 1, .2) * 1.5);
      gear(c, .01, c.b.length / c.sr * .7, s.gear);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.09, s.soft), .7);
      return c.b;
    },
  });

  maker({
    id: 'landing', name: 'Landing', group: 'Movement', tip: 'Both feet hitting the ground after a jump',
    loud: function (s) { return .65 + s.height * .5; },
    settings: {
      ground: pick('Ground', 'What you land on', 'dirt', GROUNDS, 'Ground'),
      loose: pct('Loose bits', 'How much gets kicked up', .6, 'Ground'),
      height: pct('Height', 'Small hop or a long fall', .5, 'Fall'),
      weight: pct('Weight', 'Light body or a heavy one', .55, 'Fall'),
      soft: pct('Softness', 'Hard boots or bare feet', .35, 'Fall'),
      gap: num('Foot gap', 'Time between the two feet', .035, 0, .15, .005, 's', 'Fall'),
      slide: pct('Slide', 'Feet skid after landing', .15, 'Extras'),
      gear: pct('Gear', 'Clothes and bags settling', .25, 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, .55 + s.height * .5 + s.slide * .3 + (s.ground === 'metal' ? .5 : 0)), F = .8 + s.height * .7, o = { force: F, soft: s.soft, loose: SL.clamp(s.loose * (.8 + s.height * .5), 0, 1), weight: SL.clamp(s.weight + s.height * .3, 0, 1) }, g = near(c, s.gap, .2);
      contact(c, .006, s.ground, o); o.force = F * near(c, .8, .15); contact(c, .006 + g, s.ground, o); o.toe = true; o.force = F * .5; contact(c, .03 + g, s.ground, o);
      thump(c, .008, 130 - s.weight * 40, 62 - s.weight * 24, .16 + s.height * .22, (.3 + s.weight * .8) * (.4 + s.height * .9), .03);
      if (s.height > .3 && !GROUND[s.ground].hit) grains(c, .1, { n: Math.round(s.height * s.loose * 90), len: .35, lo: 900, hi: s.ground === 'mud' ? 1800 : 6000, d: .004, g: .14, uneven: 3, skew: 1.3 });
      if (s.slide > 0) scuff(c, .04 + g, s.ground, .15 + s.slide * .4, s.slide * 1.5);
      gear(c, .03, .3 + s.height * .2, s.gear);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.12, s.soft), .7);
      return c.b;
    },
  });

  /* ---- hits and breaks ---- */
  var MATS = [['wood', 'Solid wood'], ['hollow', 'Hollow wood'], ['stone', 'Stone'], ['metal', 'Solid metal'], ['sheet', 'Thin metal'], ['glass', 'Glass'], ['pottery', 'Pottery'], ['ice', 'Ice'], ['plastic', 'Plastic'], ['dirt', 'Earth'], ['soft', 'Soft']];
  maker({
    id: 'struck', name: 'Hit', group: 'Impacts', tip: 'Something hits an object of wood, stone, metal, glass or clay', loud: function (s) { return .7 + s.force * .4; },
    settings: {
      material: pick('Material', 'What gets hit', 'wood', MATS, 'Object'),
      size: pct('Size', 'Small and high or big and deep', .5, 'Object'),
      ring: pct('Ring', 'Dead knock or a long ring', .5, 'Object'),
      hard: pct('Hardness', 'Hit with a soft glove or a steel hammer', .65, 'Hit'),
      force: pct('Force', 'Light tap or a hard blow', .6, 'Hit'),
      thud: pct('Thud', 'Low weight under the hit', .3, 'Hit'),
      bounces: num('Bounces', 'Extra knocks after the first', 0, 0, 8, 1, 'x', 'After'),
      gap: num('Bounce gap', 'Time to the first bounce, when there are bounces', .16, .03, .5, .01, 's', 'After'),
      crumbs: pct('Crumbs', 'Small bits falling off', .15, 'After'),
    },
    make: function (s, x) {
      var m = MAT[s.material], ring = Math.min(3.2, m.d * pow2(s.ring * 4 - 2) * pow2((s.size - .5) * 1.2) * 1.05), i, t = .004, g = 1, gap = s.gap, tail = 0;
      for (i = 0; i < s.bounces; i++) tail += s.gap * Math.pow(.72, i);
      var c = sheet(x, Math.max(.2, ring + tail + .06, s.crumbs * .5));
      for (i = 0; i <= s.bounces; i++) { strike(c, t, m, { size: s.size, hard: s.hard * (.75 + .25 * g), ring: s.ring, g: g * near(c, 1, .1), noise: .4 + s.force }); if (s.thud > 0) thump(c, t, 190 - s.size * 70, 85 - s.size * 40, .07 + s.size * .16, s.thud * 1.3 * g, .02); t += gap * near(c, 1, .08); gap *= .72; g *= .58; }
      if (s.force > .6) puff(c, .004, 300, 9000 * (.3 + s.hard * .7), .0005, .012 + s.force * .02, (s.force - .6) * 2);
      if (s.crumbs > 0) grains(c, .02, { n: Math.round(s.crumbs * 60), len: .12 + s.crumbs * .3, lo: m.bits[0], hi: m.bits[1], d: m.bits[2], g: .3 * s.crumbs, uneven: 3, skew: 1.6 });
      return c.b;
    },
  });

  /* An object coming apart. Shared by Break and Block. */
  function breakUp(c, at, key, o) {
    var m = MAT[key], i, u, t, g;
    puff(c, at, m.n[0] * .6, m.n[1] * 1.2, .0005, .012 + o.crack * .05, .5 + o.crack);
    for (i = 0; i < 2 + o.crack * 4; i++) strike(c, at + (i ? c.rnd() * .035 : 0), m, { size: o.size + span(c, -.12, .06), hard: .85, ring: .3, g: (i ? .45 : .9) * (.4 + o.crack * .6), noise: .8 });
    for (i = 0; i < o.pieces; i++) {
      u = Math.pow(c.rnd(), 1.7); t = at + .015 + u * o.spread; g = (1 - u * .75) * span(c, .12, .55);
      strike(c, t, m, { size: o.size - span(c, .12, .55), hard: span(c, .55, .95), ring: o.ring * span(c, .5, 1), g: g, noise: .5 });
      if (c.rnd() < .45) strike(c, t + span(c, .04, .11), m, { size: o.size - span(c, .3, .55), hard: .8, ring: o.ring * .7, g: g * .4, noise: .4 });
    }
    if (o.dust > 0) { grains(c, at, { n: Math.round(o.dust * 240 * (.4 + o.spread)), len: o.spread * 1.05 + .08, lo: m.bits[0], hi: m.bits[1], d: m.bits[2], g: .2 + o.dust * .3, uneven: 2.2, skew: 1.5 }); puff(c, at + .01, m.bits[0] * .5, m.bits[1], .01, .1 + o.spread * .5, o.dust * .45); }
    if (o.low > 0) thump(c, at, 165 - o.size * 50, 72 - o.size * 30, .13 + o.size * .2, o.low * 1.5, .03);
  }
  maker({
    id: 'shatter', name: 'Break apart', group: 'Impacts', tip: 'Glass, crates, pots and rocks smashing into pieces', loud: function (s) { return .85 + s.low * .3; },
    settings: {
      material: pick('Material', 'What gets smashed', 'glass', MATS.slice(0, 9), 'Object'),
      size: pct('Size', 'Small cup or a huge window', .5, 'Object'),
      ring: pct('Ring', 'Dull pieces or bright, singing ones', .45, 'Object'),
      crack: pct('First crack', 'How sharp the first smash is', .7, 'Break'),
      low: pct('Weight', 'Deep thump under the smash', .3, 'Break'),
      splinter: pct('Splinter', 'Long tearing crack, as in wood', 0, 'Break'),
      pieces: num('Pieces', 'How many bits fall', 24, 0, 70, 1, 'x', 'Pieces'),
      spread: num('Fall time', 'How long the bits keep falling', .6, .05, 2, .05, 's', 'Pieces'),
      dust: pct('Dust', 'Fine crumbs and powder', .4, 'Pieces'),
    },
    make: function (s, x) {
      var c = sheet(x, s.spread + .35 + (s.material === 'metal' || s.material === 'sheet' ? .5 : 0));
      breakUp(c, .004, s.material, { size: s.size, crack: s.crack, pieces: s.pieces, spread: s.spread, ring: s.ring, dust: s.dust, low: s.low });
      if (s.splinter > 0) rub(c, .004, { len: .08 + s.splinter * .25, g: s.splinter, rough: .95, uneven: .85, skip: .1, rate: function (u) { return 330 - u * 250; }, level: function (u) { return Math.pow(1 - u, .8); }, modes: [[340, .7, .03], [620, 1, .025], [1150, .9, .016], [2100, .8, .01], [3700, .5, .006]] });
      return c.b;
    },
  });

  /* Blocks: hit is one tap while mining, place sets it down, break pops it out. */
  var BLOCK = { stone: 'Stone', wood: 'Wood', dirt: 'Dirt', grass: 'Grass', sand: 'Sand', gravel: 'Gravel', snow: 'Snow', leaves: 'Leaves', glass: 'Glass', metal: 'Metal', wool: 'Wool', clay: 'Clay', crystal: 'Crystal' };
  var HARDBLOCK = { stone: 'stone', wood: 'wood', glass: 'glass', metal: 'metal', clay: 'pottery', crystal: 'glass' };
  function blockTouch(c, at, kind, g, size, soft) {
    var h = HARDBLOCK[kind], f = pow2((.5 - size) * 1.6);
    if (h) {
      strike(c, at, MAT[h], { size: size + (kind === 'wood' ? .08 : kind === 'crystal' ? .12 : kind === 'glass' ? .2 : 0), hard: kind === 'clay' ? .4 : .75 - soft * .5, ring: kind === 'crystal' ? .75 : kind === 'metal' ? .05 : kind === 'glass' ? .08 : .3, g: g * .8, noise: 1 });
      if (kind === 'crystal') tone(c, at, 2100 * f * near(c, 1, .06), g * .3, .5);
    } else if (kind === 'wool') { puff(c, at, 180 * f, 1500 * f, .006, .07, g * 1.1); swish(c, at, { len: .13, lo: 700, hi: 3500, g: g * .4, flick: 40, crisp: .2 }); }
    else contact(c, at, kind, { force: g * .95, soft: .15 + soft * .5, loose: .55, weight: .3 + size * .3 });
  }
  maker({
    id: 'block', name: 'Building block', group: 'Impacts', tip: 'Tapping, placing or breaking a block in a building game', loud: .75,
    settings: {
      material: pick('Material', 'What the block is made of', 'stone', Object.keys(BLOCK).map(function (k) { return [k, BLOCK[k]]; }), 'Block'),
      action: pick('Action', 'Tap it, place it or break it', 'place', [['hit', 'Tap'], ['place', 'Place'], ['break', 'Break']], 'Block'),
      size: pct('Size', 'Pebble high or boulder deep', .5, 'Block'),
      weight: pct('Weight', 'Deep thump under the block', .5, 'Feel'),
      soft: pct('Softness', 'Crisp click or a muffled pat', .25, 'Feel'),
      crumbs: pct('Crumbs', 'Bits that scatter afterwards', .5, 'Feel'),
      pop: pct('Pop', 'A small playful pop on top', .2, 'Feel'),
    },
    make: function (s, x) {
      var big = s.action === 'break', c = sheet(x, (big ? .5 : .28) + (s.material === 'crystal' ? .35 : 0) + (big ? s.crumbs * .25 : 0)), key = HARDBLOCK[s.material], i, t;
      if (s.action === 'hit') { blockTouch(c, .004, s.material, .8, s.size - .08, s.soft); thump(c, .004, 170, 95, .06, s.weight * .5, .015); }
      else if (s.action === 'place') { // the block meets the ground, then settles
        blockTouch(c, .004, s.material, 1, s.size, s.soft); blockTouch(c, .004 + near(c, .032, .25), s.material, .42, s.size - .1, s.soft);
        thump(c, .004, 270 - s.size * 100, 125 - s.size * 50, .08 + s.size * .06, s.weight * 1.4, .018);
        if (s.crumbs > 0) { t = key ? { lo: MAT[key].bits[0], hi: MAT[key].bits[1], d: MAT[key].bits[2] } : GROUND[s.material] && GROUND[s.material].bits || {}; grains(c, .03, { n: Math.round(s.crumbs * 45), len: .06 + s.crumbs * .16, lo: t.lo || 900, hi: t.hi || 5000, d: t.d || .003, g: s.crumbs * .4, uneven: 3, skew: 1.6 }); }
      } else {
        if (key) breakUp(c, .004, key, { size: s.size + .05, crack: .55, pieces: Math.round(4 + s.crumbs * 12), spread: .16 + s.crumbs * .22, ring: s.material === 'crystal' ? .6 : .18, dust: s.crumbs, low: s.weight * .8 });
        for (i = 0, t = .004; i < 3; i++) { blockTouch(c, t, s.material, .9 - i * .25, s.size - i * .07, s.soft); t += span(c, .035, .06); }
        if (!key) { thump(c, .004, 180, 75, .13, s.weight, .025); var m = GROUND[s.material]; if (m && m.bits && m.bits.n) grains(c, .05, { n: Math.round(s.crumbs * 110), len: .3, lo: m.bits.lo, hi: m.bits.hi, d: m.bits.d, g: m.bits.g * .7, uneven: 2.8, skew: 1.3 }); }
      }
      if (s.pop > 0) thump(c, .003, 300, big ? 780 : 560, .055, s.pop * 1.3, .02);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.1, s.soft), .7);
      return c.b;
    },
  });

  maker({
    id: 'thud', name: 'Punch and thud', group: 'Impacts', tip: 'Punches, body falls and heavy soft drops', loud: function (s) { return .8 + s.weight * .4; },
    settings: {
      weight: pct('Weight', 'Light jab or a giant fist', .5, 'Body'),
      depth: pct('Depth', 'How low the thud goes', .5, 'Body'),
      length: num('Length', 'Tight hit or a long boom', .16, .05, .6, .01, 's', 'Body'),
      slap: pct('Slap', 'Sharp smack on top', .5, 'Surface'),
      cloth: pct('Cloth', 'Fabric moving with the hit', .3, 'Surface'),
      crunch: pct('Crunch', 'Gritty crackle inside the hit', .1, 'Surface'),
      swing: pct('Swing', 'Air rushing before the hit', 0, 'Timing'),
      bounce: pct('Bounce', 'A second, softer drop', 0, 'Timing'),
      punch: pct('Punchiness', 'Pushes it harder, like in an action film', .3, 'Surface'),
    },
    make: function (s, x) {
      var pre = s.swing > 0 ? .11 + s.swing * .08 : .005, bt = pre + .13 + s.length * .6, c = sheet(x, pre + s.length + .12 + (s.bounce > 0 ? .2 + s.length * .6 : 0)), f = 120 * pow2(-s.depth * 1.3);
      function hit(at, g) {
        thump(c, at, f * 3.1, f, s.length, g * (.6 + s.weight * .7), .012 + s.length * .06); puff(c, at, 90, 700, .002, .03 + s.weight * .05, g * (.5 + s.weight * .5));
        puff(c, at, 700, 2600 + s.slap * 4500, .0007, .012 + s.slap * .02, g * s.slap * 1.1); puff(c, at + .006, 1300, 4200, .0006, .012, g * s.slap * .5);
        if (s.crunch > 0) grains(c, at, { n: Math.round(s.crunch * 60), len: .07, lo: 700, hi: 4200, d: .005, g: g * .5, uneven: 2, skew: 1.3 });
        if (s.cloth > 0) swish(c, at + .004, { len: .12 + s.length * .5, lo: 500, hi: 3600, g: g * s.cloth * .6, flick: 34, crisp: .5, level: function (u) { return Math.pow(1 - u, 2); } });
      }
      if (s.swing > 0) air(c, 0, { len: pre + .03, lo: 250, hi: 1500, g: s.swing * .5, q: 1.1, peak: .8 });
      hit(pre, 1); if (s.bounce > 0) hit(bt, s.bounce * .55);
      if (s.punch > 0) D.drive(c.b, s.punch * .28);
      return c.b;
    },
  });

  /* ---- doors, creaks and small mechanisms ---- */
  maker({
    id: 'creak', name: 'Creak', group: 'Doors and objects', tip: 'Old wood, rusty hinges, tight rope or leather under strain', loud: .6,
    settings: {
      kind: pick('Made of', 'What is being bent or turned', 'wood', [['wood', 'Wood'], ['metal', 'Rusty metal'], ['rope', 'Rope'], ['leather', 'Leather']], 'Object'),
      size: pct('Size', 'Small lid or a huge gate', .5, 'Object'),
      length: num('Length', 'How long it creaks', 1.1, .15, 4, .05, 's', 'Movement'),
      speed: num('Creak speed', 'Slow ticking or a squeal', 85, 8, 700, 1, 'per s', 'Movement'),
      parts: num('Creaks', 'How many separate creaks', 1, 1, 6, 1, 'x', 'Movement'),
      tension: pct('Tension', 'Loose and dull or tight and singing', .5, 'Feel'),
      rough: pct('Roughness', 'Smooth squeak or broken crackle', .4, 'Feel'),
      groan: pct('Groan', 'Deep strain under the creak', .2, 'Feel'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .12), i, t = .01, one = s.length / s.parts, l;
      for (i = 0; i < s.parts; i++) {
        l = one * (s.parts > 1 ? span(c, .55, .9) : 1);
        creak(c, t, s.kind, { len: l, pitch: s.speed * (s.parts > 1 ? span(c, .75, 1.35) : near(c, 1, .08)), tension: s.tension, rough: s.rough, g: span(c, .7, 1), size: s.size });
        if (s.groan > 0) rub(c, t, { len: l, g: s.groan * 1.6, rough: .5, uneven: .3, wide: 4, rate: function (u) { return 26 + s.speed * .12 + 12 * hump(u); }, level: hump, modes: [[95, 1, .06], [170, .9, .05], [280, .6, .04]].map(function (m) { return [m[0] * pow2(.6 - s.size * 1.2), m[1], m[2]]; }) });
        t += one;
      }
      return c.b;
    },
  });

  /* Heavy stone sliding on stone. */
  function grind(c, at, len, g, size) {
    var sr = c.sr, n = D.noise(len * sr, c.rnd, 'brown'), f = D.drift(n.length, sr, 24, c.rnd), i, lo = 330 * pow2(.5 - size);
    D.filter(n, sr, 'low', lo * 3, .7); for (i = 0; i < n.length; i++) n[i] *= Math.pow(hump(i / n.length), .4) * (.25 + f[i] * f[i] * 1.4);
    body(c, at, n, [[lo * .5, .012 * g, .04], [lo * .9, .016 * g, .035], [lo * 1.7, .02 * g, .02]]); D.mix(c.b, n, at * sr, g * .16);
    rub(c, at, { len: len, g: g * .9, rough: .9, uneven: .6, rate: function () { return 75; }, level: function (u) { return Math.pow(hump(u), .4); }, modes: [[lo * 1.4, .8, .02], [lo * 2.7, .7, .014], [lo * 5.1, .4, .008]] });
    grains(c, at, { n: Math.round(len * 210), len: len, lo: 900, hi: 5200, d: .004, g: g * .32, uneven: 3 });
  }
  function latch(c, at, g, size) {
    strike(c, at, MAT.metal, { size: size - .22, hard: .9, ring: -.32, g: g * .5, noise: 1 }); strike(c, at + near(c, .028, .3), MAT.metal, { size: size - .1, hard: .75, ring: -.35, g: g * .65, noise: 1 });
    thump(c, at + .028, 260, 150, .05, g * .35, .02);
  }
  maker({
    id: 'door', name: 'Door and lid', group: 'Doors and objects', tip: 'Doors, gates, cupboards and chests opening or shutting', loud: function (s) { return .6 + (s.action === 'close' ? s.slam * .45 : .1) + s.size * .15; },
    settings: {
      action: pick('Action', 'Open it or shut it', 'open', [['open', 'Open'], ['close', 'Shut']], 'Door'),
      material: pick('Material', 'What the door is made of', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['stone', 'Stone']], 'Door'),
      size: pct('Size', 'Small box lid or castle gate', .5, 'Door'),
      time: num('Swing time', 'How long the door moves', .8, .1, 3, .05, 's', 'Movement'),
      creak: pct('Creak', 'How much the hinges complain', .5, 'Movement'),
      pitch: num('Creak speed', 'Low groan or high squeak', 90, 15, 500, 1, 'per s', 'Movement'),
      slam: pct('Slam', 'How hard it stops', .35, 'Ends'),
      latch: pct('Latch', 'Click of the handle or lock', .6, 'Ends'),
      rattle: pct('Rattle', 'Loose parts shaking at the end', .25, 'Ends'),
    },
    make: function (s, x) {
      var open = s.action === 'open', t0 = open && s.latch > 0 ? .11 : .01, end = t0 + s.time, tail = .3 + s.size * .35 + s.slam * .3 + (s.material === 'metal' ? .7 : 0), c = sheet(x, end + tail), m = MAT[s.material === 'wood' ? 'hollow' : s.material === 'metal' ? 'sheet' : 'stone'], i, g = (open ? .6 : 1.1) * (.15 + s.slam * 1.2), big = s.size, sz = .3 + big * .45;
      if (open && s.latch > 0) latch(c, .008, s.latch, .3 + big * .4);
      if (s.material === 'stone') grind(c, t0, s.time, .12 + s.creak * .3, big);
      else if (s.creak > 0) creaks(c, t0, s.material === 'metal' ? 'metal' : 'wood', { len: s.time * (open ? .97 : .92), pitch: near(c, s.pitch, .1) * pow2(.5 - big), tension: .45 + s.creak * .3, rough: .4, g: s.creak * (.25 + s.creak * .35), size: big });
      air(c, t0, { len: s.time + .02, lo: 120, hi: 500 + s.slam * 500, g: .05 + s.slam * (open ? .06 : .14), q: .8, peak: open ? .45 : .85 });
      strike(c, end, m, { size: s.material === 'stone' ? sz + .35 : sz, hard: .35 + s.slam * .3, ring: s.material === 'metal' ? .35 : .35 + big * .15, g: g, noise: 1 });
      strike(c, end + near(c, .014, .4), m, { size: sz - .12, hard: .5, ring: .3, g: g * .5, noise: .7 });
      thump(c, end, 150 - big * 60, 78 - big * 40, .1 + big * .28, g * (.7 + big * .7), .025); puff(c, end, 100, 900, .001, .05 + big * .08, g * .6);
      if (s.rattle > 0) for (i = 0; i < 2 + s.rattle * 9; i++) strike(c, end + .02 + Math.pow(c.rnd(), 1.5) * (.08 + s.rattle * .22), MAT[s.material === 'wood' ? (i % 2 ? 'wood' : 'metal') : s.material], { size: span(c, .02, .3), hard: .7, ring: -.2, g: g * span(c, .05, .3) * s.rattle, noise: .8 });
      if (!open && s.latch > 0) latch(c, end + .035, s.latch * (.4 + g * .5), .3 + big * .4);
      return c.b;
    },
  });

  maker({
    id: 'clicks', name: 'Clicks and latches', group: 'Doors and objects', tip: 'Locks, levers, switches, keys and other small mechanisms', loud: function (s) { return .5 + s.size * .4; },
    settings: {
      clicks: num('Clicks', 'How many clicks', 3, 1, 12, 1, 'x', 'Timing'),
      gap: num('Gap', 'Time between clicks', .08, .01, .5, .005, 's', 'Timing'),
      hurry: pct('Hurry', 'Even clicks, or closer and closer', .2, 'Timing'),
      size: pct('Size', 'Tiny switch or a big iron lever', .35, 'Parts'),
      metal: pct('Metal', 'From plastic and wood to steel', .7, 'Parts'),
      ring: pct('Ring', 'Dead click or a short ping', .2, 'Parts'),
      slide: pct('Slide', 'Parts scraping between clicks', .2, 'Extras'),
      spring: pct('Spring', 'A twangy spring inside', .1, 'Extras'),
      thunk: pct('End thunk', 'Solid stop on the last click', .4, 'Extras'),
    },
    make: function (s, x) {
      var times = [.004], g = s.gap, i, c, last, ms = [];
      for (i = 1; i < s.clicks; i++) { times.push(times[i - 1] + g * (1 + (x.rnd() * 2 - 1) * .1)); g = Math.max(.008, g * (1 - s.hurry * .3)); }
      last = times[times.length - 1]; c = sheet(x, last + .14 + s.size * .15 + s.ring * .35 + s.spring * .35);
      times.forEach(function (t, k) {
        var end = k === times.length - 1 && times.length > 1, a = (end ? 1 : span(c, .5, .8)), sz = s.size * .6 - .12 + span(c, -.06, .06) + (end ? .08 : 0);
        if (s.metal > 0) strike(c, t, MAT.metal, { size: sz, hard: .92, ring: -.45 + s.ring * .8, g: a * s.metal * .8, noise: 1.4 });
        if (s.metal < 1) strike(c, t, MAT[s.size > .55 ? 'wood' : 'plastic'], { size: sz + .15, hard: .8, ring: .3 + s.ring * .3, g: a * (1 - s.metal), noise: 1 });
        puff(c, t, 1800 - s.size * 1200, 11000 - s.size * 5000, .0003, .004 + s.size * .008, a * .5);
      });
      if (s.thunk > 0) { thump(c, last, 330 - s.size * 180, 170 - s.size * 100, .05 + s.size * .12, s.thunk * 1.1, .015); puff(c, last, 200, 1500, .0008, .02 + s.size * .03, s.thunk * .8); }
      if (s.slide > 0 && times.length > 1) { i = D.noise((last - .004) * c.sr, c.rnd); D.filter(i, c.sr, 'band', 2600 - s.size * 1500, .8); for (g = 0; g < i.length; g++) i[g] *= hump(g / i.length); D.mix(c.b, i, .004 * c.sr, s.slide * .45); body(c, .004, i, [[900 - s.size * 500, s.slide * .06, .03], [2300 - s.size * 1100, s.slide * .06, .03], [4100 - s.size * 1500, s.slide * .05, .02]]); }
      if (s.spring > 0) for (i = 1; i < 7; i++) tone(c, last + .002, near(c, (230 - s.size * 110) * (i + i * i * .045), .01), s.spring * .28 / Math.sqrt(i), .4 / Math.sqrt(i));
      return c.b;
    },
  });

  maker({
    id: 'clock', name: 'Clock', group: 'Machines', tip: 'A clock that keeps ticking, tick then tock', loop: true, seamless: true, loud: .4,
    settings: {
      speed: num('Ticks', 'How fast it ticks', 2, 1, 6, .5, 'per s', 'Time'),
      size: pct('Size', 'Wrist watch or a tall wall clock', .5, 'Clock'),
      wood: pct('Wooden case', 'Warm knock of a wooden box', .5, 'Clock'),
      tock: pct('Tick and tock', 'How different the two ticks are', .5, 'Clock'),
      ring: pct('Ring', 'A thin metal ping after each tick', .15, 'Clock'),
      uneven: pct('Old and uneven', 'Ticks wander like a tired clock', .05, 'Time'),
    },
    make: function (s, x) {
      var n = s.speed * 8, c = sheet(x, 8), one = { sr: x.sr, rnd: x.rnd }, i, odd, f = pow2((.5 - s.size) * 1.8), t;
      for (i = 0; i < n; i++) {
        odd = i % 2 ? 1 - s.tock * .4 : 1; one.b = D.buffer(.32 * x.sr); t = .004;
        strike(one, t, MAT.metal, { size: .12 + s.size * .2 + (i % 2 ? s.tock * .16 : 0), hard: .95, ring: -.6 + s.ring, g: .3, noise: 1.6 });
        puff(one, t, 1800 * f, 9000, .0003, .005, .5); puff(one, t + .011 * odd, 1500 * f * odd, 7000, .0003, .004, .28);
        if (s.wood > 0) { strike(one, t, MAT.wood, { size: .22 + s.size * .4 + (i % 2 ? s.tock * .3 : 0), hard: .7, ring: .35, g: s.wood * .7, noise: .3 }); thump(one, t, 210 * f * odd, 150 * f * odd, .07, s.wood * s.size * .6, .02); }
        D.mix(c.b, one.b, (i / s.speed + (x.rnd() - .5) * s.uneven * .25 / s.speed) * x.sr, i % 2 ? 1 - s.tock * .25 : 1, true);
      }
      return c.b;
    },
  });

  /* ---- small things: coins, chains, cutlery, dice ---- */
  maker({
    id: 'pieces', name: 'Small pieces', group: 'Doors and objects', tip: 'Coins, chains, keys, cutlery and dice falling or jingling', loud: .65,
    settings: {
      material: pick('Material', 'What the pieces are made of', 'metal', [['metal', 'Metal'], ['glass', 'Glass'], ['pottery', 'Pottery'], ['wood', 'Wood'], ['stone', 'Stone'], ['plastic', 'Plastic']], 'Pieces'),
      count: num('Pieces', 'How many there are', 5, 1, 40, 1, 'x', 'Pieces'),
      size: pct('Size', 'Tiny coin or a big link', .3, 'Pieces'),
      ring: pct('Ring', 'Dull clink or a clear ping', .5, 'Pieces'),
      spread: num('Spread', 'Time between the first and the last', .35, 0, 3, .05, 's', 'Movement'),
      bounce: pct('Bounce', 'How long each one keeps bouncing', .5, 'Movement'),
      spin: pct('Spin', 'A coin spinning down faster and faster', 0, 'Movement'),
      table: pct('Table', 'Wooden knock under each landing', .4, 'Surface'),
      drag: pct('Drag', 'Pieces sliding along the surface', 0, 'Surface'),
    },
    make: function (s, x) {
      var ring = Math.min(1.2, MAT[s.material].d * pow2(s.ring * 4 - 2) * .6), spin = s.spin > 0 ? .5 + s.spin * .7 : 0, c = sheet(x, .15 + s.spread + s.bounce * .75 + Math.max(ring, .15) + spin), m = MAT[s.material], i, k, t, g, gap, sz, f;
      for (i = 0; i < s.count; i++) {
        t = .004 + (i ? s.spread * (s.bounce > .2 ? Math.pow(c.rnd(), 1.2) : (i + c.rnd() * .9) / s.count) : 0); g = i ? span(c, .3, 1) : 1; gap = (.05 + s.bounce * .15) * span(c, .7, 1.2); sz = s.size * 1.1 - .75 + span(c, -.09, .09) + (s.material === 'metal' ? 0 : .55);
        for (k = 0; k < 1 + s.bounce * 9 && g > .03; k++) {
          strike(c, t, m, { size: sz, hard: .93, ring: s.ring - .1 + span(c, -.1, .1), g: g * .55, noise: .7 });
          if (s.table > 0) { strike(c, t, MAT.wood, { size: .42 + s.size * .2, hard: .55, ring: .3, g: g * s.table * .6, noise: .6 }); }
          t += gap; gap *= .5 + s.bounce * .24; g *= .42 + s.bounce * .28;
        }
      }
      if (spin) { // flat coin wobbling: the taps speed up and fade, the ring climbs
        t = .1 + s.spread * .5 + s.bounce * .2; gap = .085; f = m.f * pow2((1.25 - s.size * 1.1 - (s.material === 'metal' ? 0 : .55)) * 3.2) * .8; k = 1 - .088 / spin;
        while (gap > .004) { g = .3 + .35 * gap / .085; tone(c, t, near(c, f, .01), g * .4, .06); tone(c, t, near(c, f * 1.62, .01), g * .3, .04); puff(c, t, 2500, 9000, .0004, .004, g * .4); if (s.table) thump(c, t, 420, 260, .02, g * s.table * .5, .01); t += gap; gap *= k; }
      }
      if (s.drag > 0) { k = D.noise((s.spread + .15) * c.sr, c.rnd); f = D.drift(k.length, c.sr, 30, c.rnd); for (i = 0; i < k.length; i++) k[i] *= hump(i / k.length) * f[i] * f[i] * .12; body(c, .01, k, [[700, s.drag * .5, .02], [1900, s.drag * .7, .05], [3300, s.drag * .8, .05], [5200, s.drag * .7, .04], [7600, s.drag * .5, .03]]); }
      return c.b;
    },
  });

  /* ---- cloth, paper, zips ---- */
  var SHEETS = { cloth: [350, 3800, 24, .25], silk: [1200, 7500, 16, .1], leather: [220, 2400, 20, .5], paper: [900, 9000, 55, .9], bag: [500, 5000, 30, .5], foliage: [1800, 9500, 60, .8] };
  maker({
    id: 'rustle', name: 'Cloth and paper', group: 'Movement', tip: 'Clothes, capes, pages and bags moving', loud: .5,
    settings: {
      kind: pick('Material', 'What is moving', 'cloth', [['cloth', 'Cloth'], ['silk', 'Silk'], ['leather', 'Leather'], ['paper', 'Paper'], ['bag', 'Canvas bag'], ['foliage', 'Leafy twig']], 'Material'),
      thick: pct('Thickness', 'Thin and bright or thick and dull', .4, 'Material'),
      crackle: pct('Crackle', 'Tiny folds snapping', .2, 'Material'),
      length: num('Length', 'How long it moves', .45, .08, 3, .01, 's', 'Movement'),
      moves: num('Moves', 'How many separate rustles', 1, 1, 8, 1, 'x', 'Movement'),
      flap: pct('Flap', 'A soft flap at the end', .2, 'Movement'),
      lift: pct('Lift', 'Gets brighter as it moves', .2, 'Movement'),
    },
    make: function (s, x) {
      var k = SHEETS[s.kind], c = sheet(x, s.length + .14), i, t, l, v = pow2(.8 - s.thick * 2);
      for (i = 0; i < s.moves; i++) {
        l = s.length / s.moves * (s.moves > 1 ? span(c, .8, 1.3) : 1); t = s.length * i / s.moves; if (t + l > s.length) l = s.length - t;
        swish(c, t, { len: l, lo: k[0] * v, hi: Math.min(15000, k[1] * v), g: span(c, .7, 1), flick: k[2], crisp: k[3], level: s.lift > 0 ? function (u) { return Math.pow(hump(Math.pow(u, .7 + s.lift)), 1.2); } : null });
        if (s.lift > 0) swish(c, t + l * .3, { len: l * .7, lo: k[1] * v * .5, hi: 13000, g: s.lift * .5, flick: k[2] * 1.4, crisp: k[3] });
        if (s.crackle > 0) { grains(c, t, { n: Math.round(s.crackle * l * 420), len: l, lo: k[0] * v * 1.6, hi: Math.min(14000, k[1] * v * 1.3), d: s.kind === 'paper' ? .003 : .0045, g: .4 + s.crackle * .5, uneven: 4, skew: 0 }); for (var j = 0; j < s.crackle * l * 26; j++) puff(c, t + (c.rnd() + c.rnd()) / 2 * l, k[0] * v * 1.5, Math.min(14000, k[1] * v * 1.4), .0004, span(c, .002, .009), span(c, .2, .8) * (.5 + s.crackle * .7)); }
        if (s.kind === 'leather') creak(c, t, 'leather', { len: l, pitch: 55, tension: .4, rough: .6, g: .3, size: s.thick });
      }
      if (s.flap > 0) { t = s.length * .9; i = s.kind === 'paper' || s.kind === 'foliage' ? .3 : 1; puff(c, t, 130 * v, 1700 * v, .003, .05, s.flap * 1.3 * i); puff(c, t, k[0] * v, Math.min(14000, k[1] * v), .002, .03, s.flap * .6); thump(c, t, 170, 95, .06, s.flap * .4 * i * i, .02); }
      return c.b;
    },
  });

  maker({
    id: 'zip', name: 'Zip and ratchet', group: 'Doors and objects', tip: 'Zips, winding handles and anything with teeth', loud: .55,
    settings: {
      length: num('Length', 'How long it runs', .45, .08, 3, .01, 's', 'Movement'),
      from: num('Start speed', 'Teeth per second at the start', 45, 4, 300, 1, 'per s', 'Movement'),
      to: num('End speed', 'Teeth per second at the end', 170, 4, 300, 1, 'per s', 'Movement'),
      size: pct('Teeth size', 'Fine jacket zip or big gear teeth', .2, 'Teeth'),
      metal: pct('Metal', 'Plastic teeth or ringing metal', .5, 'Teeth'),
      cloth: pct('Cloth', 'Fabric hiss around the teeth', .5, 'Extras'),
      stop: pct('Stop', 'Click when it reaches the end', .5, 'Extras'),
      jingle: pct('Jingle', 'The little handle tinkling', .2, 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .16), v = pow2(-s.size * 2.6), lev = function (u) { return (.55 + .45 * u) * Math.min(1, u * 14, (1 - u) * 20 + .1); }, i, n;
      rub(c, .01, { len: s.length, g: 1, rough: .45, uneven: .05, rate: function (u) { return s.from + (s.to - s.from) * u * (.6 + u * .4); }, level: lev, modes: [[1500 * v, .5, .004], [2700 * v, .8, .005 + s.metal * .012], [4300 * v, 1, .004 + s.metal * .016], [6300 * v, .7, .003 + s.metal * .014], [9100 * v, .5, .002 + s.metal * .01]] });
      D.filter(c.b, c.sr, 'high', 1100 * v, .7);
      if (s.cloth > 0) { n = D.noise(s.length * c.sr, c.rnd); D.filter(n, c.sr, 'band', function (t) { return 1800 + 3600 * t / s.length; }, .8); for (i = 0; i < n.length; i++) n[i] *= lev(i / n.length); D.mix(c.b, n, .01 * c.sr, s.cloth * .7); }
      if (s.stop > 0) { strike(c, s.length + .012, MAT[s.metal > .3 ? 'metal' : 'plastic'], { size: -.15 + s.size * .5, hard: .9, ring: -.3, g: s.stop * .6, noise: 1 }); puff(c, s.length + .012, 500 * v, 5000, .0005, .012, s.stop * .5); }
      for (i = 0; i < s.jingle * 9; i++) strike(c, (s.jingle > .5 ? c.rnd() : Math.pow(c.rnd(), 3)) * s.length, MAT.metal, { size: span(c, -.5, -.3), hard: .95, ring: .02, g: s.jingle * span(c, .15, .5), noise: .3 });
      return c.b;
    },
  });

  /* ---- movement through the air ---- */
  maker({
    id: 'whoosh', name: 'Whoosh', group: 'Movement', tip: 'Something moving fast through the air', loud: function (s) { return .55 + s.size * .4; },
    settings: {
      size: pct('Size', 'Thin stick or a giant club', .4, 'Object'),
      edge: pct('Edge', 'Soft rush or a whistling blade', .3, 'Object'),
      ring: pct('Blade ring', 'Steel singing as it moves', 0, 'Object'),
      length: num('Length', 'Quick flick or a slow swing', .3, .08, 2, .01, 's', 'Swing'),
      speed: pct('Speed', 'How far the pitch climbs', .5, 'Swing'),
      peak: num('Fastest point', 'Early or late in the swing', .55, .15, .9, .01, '%', 'Swing'),
      flutter: pct('Flutter', 'Rough, flapping air', .2, 'Extras'),
      rumble: pct('Rumble', 'Low air pushed aside', .2, 'Extras'),
      across: num('Side to side', 'Moves from one ear to the other', 0, -1, 1, .05, 'pan', 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .03), f = 1500 * pow2(-s.size * 3), hi = f * (1.4 + s.speed * 3.4), i, u, l = s.length, L, R, a, e;
      air(c, .005, { len: l, lo: f * .55, hi: hi, g: 1 - s.edge * .55, q: .8 + s.edge * .7, peak: s.peak, flutter: s.flutter });
      air(c, .005, { len: l, lo: f * 1.5, hi: Math.min(12000, hi * 2.2), g: .16 + s.edge * .4, q: 1, peak: Math.min(.92, s.peak + .04), flutter: s.flutter * .5 });
      if (s.edge > 0) air(c, .005, { len: l, lo: f * .8, hi: hi * 1.25, g: s.edge * 1.6, q: 4 + s.edge * 12, peak: s.peak });
      if (s.rumble > 0) air(c, .005, { len: l, lo: 55, hi: 130 + s.speed * 130, g: s.rumble * 1.6, q: 1.2, peak: s.peak, flutter: s.flutter * .6 });
      if (s.ring > 0) { e = D.noise(l * c.sr, c.rnd); for (i = 0; i < e.length; i++) { u = i / e.length; e[i] *= s.ring * .02 * Math.pow(hump(Math.pow(u, Math.log(.5) / Math.log(s.peak))), 2); } a = 900 - s.size * 500; body(c, .005, e, [1, 2.76, 5.4, 6.1, 8.9].map(function (r, j) { return [near(c, a * r, .02), 1 / (1 + j * .25), .25]; })); }
      if (!s.across) return c.b;
      L = c.b; R = D.buffer(L.length);
      for (i = 0; i < L.length; i++) { u = SL.clamp(i / c.sr / l, 0, 1); a = (1 + s.across * (2 * u * u * (3 - 2 * u) - 1) * .9) * Math.PI / 4; u = L[i]; L[i] = u * Math.cos(a) * 1.3; R[i] = u * Math.sin(a) * 1.3; }
      return [L, R];
    },
  });

  /* ---- weapons ---- */
  maker({
    id: 'bowshot', name: 'Bow and sling', group: 'Weapons', tip: 'Pull back, let go, fly and hit', loud: .8,
    settings: {
      draw: pct('Pull back', 'Creak of the bow being pulled', .3, 'Pull'),
      drawTime: num('Pull time', 'How long the pull takes', .5, .1, 2, .05, 's', 'Pull'),
      rubber: pct('Stretch', 'Wooden bow or a rubber sling', 0, 'Pull'),
      snap: pct('Snap', 'Crack of the string', .6, 'Shot'),
      twang: pct('Twang', 'String shaking after the shot', .5, 'Shot'),
      pitch: num('String pitch', 'Long bow low, small bow high', 115, 50, 400, 1, 'Hz', 'Shot'),
      flight: pct('Flight', 'Air rushing past the shot', .5, 'Flight'),
      hit: pct('Hit', 'Thunk when it lands', .6, 'Flight'),
      far: num('Distance', 'Time until it lands', .25, .05, 1.2, .01, 's', 'Flight'),
      target: pick('Target', 'What it lands in', 'wood', [['wood', 'Wood'], ['dirt', 'Earth'], ['stone', 'Stone'], ['soft', 'Straw']], 'Flight'),
    },
    make: function (s, x) {
      var shot = s.snap + s.twang + s.flight > 0, t = s.draw > 0 ? s.drawTime + .06 : .005, fly = s.hit > 0 ? s.far : .15 + s.flight * .3, c = sheet(x, t + (shot || s.hit ? fly : 0) + .12 + (s.hit > 0 ? .4 : s.twang * .3)), i, h, w;
      if (s.draw > 0) {
        if (s.rubber < 1) creak(c, .01, 'wood', { len: s.drawTime, pitch: 38, tension: .6, rough: .65, g: s.draw * .8 * (1 - s.rubber), size: .45 });
        if (s.rubber > 0) rub(c, .01, { len: s.drawTime, g: s.draw * s.rubber * .8, rough: .4, uneven: .12, wide: 2, rate: function (u) { return 70 + 190 * u; }, level: function (u) { return .3 + .7 * hump(u); }, modes: [[290, 1, .02], [560, .8, .015], [1150, .4, .01]] });
        swish(c, .01, { len: s.drawTime, lo: 400, hi: 3500, g: s.draw * .22, flick: 14, crisp: .5 });
      }
      if (s.snap > 0) { puff(c, t, 700, 8500, .0004, .009, s.snap * 1.2); puff(c, t, 150, 900, .001, .03, s.snap * .8); strike(c, t, MAT.wood, { size: .45, hard: .6, ring: .25, g: s.snap * .6 * (1 - s.rubber * .6), noise: .5 }); thump(c, t, 210, 100, .08, s.snap * .7, .02); }
      if (s.twang > 0) for (i = 1; i < 11; i++) { h = s.pitch * i * Math.sqrt(1 + .0016 * i * i) * near(c, 1, .004); w = (i === 1 ? .45 : .9) * s.twang * Math.abs(Math.sin(i * 1.05)) / Math.pow(i, .8 + s.rubber * .5); tone(c, t + .001, h, w * .7, (.38 - s.rubber * .2) / Math.pow(i, .55)); tone(c, t + .001, h * 1.011, w * .5, .26 / Math.pow(i, .5)); }
      if (s.flight > 0) air(c, t, { len: fly + .02, lo: 700, hi: 4200, g: s.flight * .55, q: 1.6, peak: s.hit > 0 ? .3 : .22, flutter: .75 });
      if (s.hit > 0) {
        h = (shot ? t + fly : t); strike(c, h, MAT[s.target], { size: s.target === 'stone' ? .4 : .5, hard: .75, ring: .4, g: s.hit * 1.1, noise: 1.3 }); thump(c, h, 230, 90, .09, s.hit * .9, .015); puff(c, h, 1500, 8000, .0004, .008, s.hit * .7);
        if (s.target === 'wood' || s.target === 'dirt') for (i = 0; i < 9; i++) { w = h + .012 + i * .021; tone(c, w, near(c, 330, .03), s.hit * .26 * Math.exp(-i * .4), .03); tone(c, w, near(c, 870, .03), s.hit * .12 * Math.exp(-i * .45), .02); } // shaft wagging
        if (s.target !== 'wood') grains(c, h, { n: 40, len: .16, lo: MAT[s.target].bits[0], hi: MAT[s.target].bits[1], d: .004, g: s.hit * .3, uneven: 3, skew: 1.6 });
      }
      return c.b;
    },
  });

  maker({
    id: 'blades', name: 'Blades and shields', group: 'Weapons', tip: 'Sword clashes, blocks and steel being drawn', loud: .95,
    settings: {
      length: pct('Blade length', 'Small knife or a huge sword', .5, 'Steel'),
      ring: pct('Ring', 'Short clank or a long shimmer', .5, 'Steel'),
      bright: pct('Brightness', 'Dull iron or sharp, bright steel', .6, 'Steel'),
      force: pct('Force', 'Light touch or a hard clash', .7, 'Hit'),
      chatter: pct('Chatter', 'Blades knocking several times', .3, 'Hit'),
      scrape: pct('Scrape', 'Steel sliding along steel', .2, 'Slide'),
      scrapeTime: num('Slide time', 'How long the blades slide', .35, .05, 1.5, .01, 's', 'Slide'),
      shield: pct('Shield', 'Wooden shield taking the blow', 0, 'Shield'),
      thud: pct('Thud', 'Low weight behind the hit', .2, 'Shield'),
    },
    make: function (s, x) {
      var d = .35 * pow2(s.ring * 2.6), c = sheet(x, Math.min(2.6, Math.max(s.force > 0 ? d * .95 : 0, s.scrape > 0 ? s.scrapeTime + d * .5 : 0, .3) + .05)), f = 620 * pow2(.8 - s.length * 1.8), cut = 1600 * pow2(s.bright * 3.2), R = [1, 1.18, 2.76, 3.1, 4.3, 5.4, 6.3, 7.7, 8.93, 10.6, 13.3, 16.1], all = [], n, i, u, k;
      [1, 1.137].forEach(function (b, j) { R.forEach(function (r) { var h = f * b * near(c, r, .025); if (h < 15000) all.push([h, span(c, .4, 1) * Math.min(1.6, .3 * Math.pow(r, .7)) / (1 + h * h / (cut * cut)), d * Math.pow(r, -.42) * near(c, 1, .2)]); }); });
      function clash(t, g) { all.forEach(function (m) { var w = g * span(c, .3, 1) * .42; tone(c, t, m[0], m[1] * w, m[2]); tone(c, t, m[0] * 1.0035, m[1] * w * .7, m[2] * .75); }); puff(c, t, 1200, 4000 + s.bright * 9000, .0004, .014, g * 1.2); }
      if (s.force > 0) { clash(.004, s.force); for (i = 0, u = .004; i < Math.round(s.chatter * 6); i++) { u += span(c, .012, .05); clash(u, s.force * span(c, .15, .5)); } }
      if (s.scrape > 0) { n = D.noise(s.scrapeTime * c.sr, c.rnd); k = D.drift(n.length, c.sr, 90, c.rnd); for (i = 0; i < n.length; i++) { u = i / n.length; n[i] *= (.3 + k[i]) * Math.pow(hump(Math.pow(u, 1.4)), 1.5) * s.scrape; } D.filter(n, c.sr, 'high', 900, .7); i = n.slice(); D.filter(i, c.sr, 'high', 2500 + s.bright * 1500, .7); D.mix(c.b, i, .006 * c.sr, .3); body(c, .006, n, all.map(function (m) { return [m[0], m[1] * .07, m[2] * .6]; })); }
      if (s.shield > 0) { strike(c, .004, MAT.hollow, { size: .5, hard: .6, ring: .45, g: s.shield * 1.9, noise: 1.2 }); strike(c, .02, MAT.sheet, { size: .3, hard: .6, ring: .1, g: s.shield * .4, noise: .5 }); }
      if (s.thud > 0) { thump(c, .004, 190, 72, .15, s.thud * 1.5, .025); puff(c, .004, 120, 900, .001, .04, s.thud); }
      return c.b;
    },
  });

  maker({
    id: 'blast', name: 'Cannon and fireworks', group: 'Weapons', tip: 'Gunpowder bangs, near or far, with whistles and sparks', loud: function (s) { return 1.5 - s.far * .5; },
    settings: {
      size: pct('Size', 'Small cracker or a giant cannon', .6, 'Bang'),
      crack: pct('Crack', 'Sharp snap at the start', .6, 'Bang'),
      punch: pct('Punch', 'Thick, overloaded bang', .4, 'Bang'),
      tail: num('Tail', 'How long it rumbles away', 1.6, .2, 5, .1, 's', 'After'),
      rumble: pct('Rumble', 'Rolling echo from far hills', .5, 'After'),
      far: pct('Distance', 'Close and sharp or far and dull', .15, 'After'),
      rise: num('Rocket time', 'Whistling climb before the bang', 0, 0, 2.5, .05, 's', 'Firework'),
      sparks: pct('Sparks', 'Crackling stars after the bang', 0, 'Firework'),
      bang: pct('Bang', 'How loud the bang is next to the rest', 1, 'Bang'),
    },
    make: function (s, x) {
      var c = sheet(x, s.rise + s.tail + .1 + s.sparks * .5), sr = c.sr, t0 = s.rise + .005, n, m, i, t, k, g, p, top = 9000 * Math.pow(.07, s.far), f = 150 * pow2(-s.size * 2.2), len = s.tail;
      if (s.rise > 0) { // rocket: hiss and a wavering whistle that climbs, then a tiny pause
        n = D.noise(s.rise * sr, c.rnd); D.filter(n, sr, 'band', function (t) { return 1200 + 1700 * t / s.rise; }, .8); p = 0;
        for (i = 0; i < n.length; i++) { t = i / n.length; g = Math.pow(1 - t, .7) * Math.min(1, i / 300) * Math.min(1, (1 - t) * 8); p += (1500 + 1500 * Math.pow(t, .7) + 60 * Math.sin(t * s.rise * 170)) / sr; n[i] = n[i] * g * .32 + Math.sin(p * TAU + n[i] * .8) * g * .07 * hump(Math.pow(t, .6)); }
        D.mix(c.b, n, 0, 1); puff(c, .002, 250, 2500, .001, .05, .5);
      }
      if (s.bang > 0) {
        n = D.noise((len + .05) * sr, c.rnd); m = D.drift(n.length, sr, 7, c.rnd); k = 5 / (.12 + s.size * .35);
        D.filter(n, sr, 'low', function (t) { return 60 + top * Math.exp(-t * (13 - s.size * 7)) + 260 * Math.exp(-t * 2.2 / len); }, .6);
        for (i = 0; i < n.length; i++) { t = i / sr; n[i] *= (Math.exp(-t * k) + s.rumble * .75 * Math.exp(-t * 3.2 / len) * (.25 + m[i])) * Math.min(1, i / (20 + s.far * 900)) * (1 - t / (len + .05)); }
        i = { b: n, sr: sr, rnd: c.rnd }; thump(i, 0, f * 4, f, Math.min(len, .25 + s.size * .6), 1, .03 + s.size * .03); puff(i, 0, 160, 1400, .001, .05 + s.size * .12, 1.6);
        if (s.punch > 0) D.drive(n, s.punch * .5); D.mix(c.b, n, t0 * sr, s.bang);
        puff(c, t0, 900, 1500 + top, .0003, .014 + s.crack * .03, s.crack * 2.6 * (1 - s.far * .8) * s.bang); puff(c, t0 + .02, 500, 1000 + top * .5, .002, .05 + s.size * .12, s.crack * .9 * s.bang);
        if (s.rumble > 0) for (i = 0; i < 3; i++) puff(c, t0 + (.16 + i * .19) * (1 + s.far) * span(c, .8, 1.2), 70, 500 * (1 - i * .2), .03, .16, s.rumble * .5 * s.bang / (1 + i), 'pink');
      }
      if (s.sparks > 0) for (i = 0, k = Math.round(s.sparks * 130); i < k; i++) { t = t0 + .12 + Math.pow((c.rnd() + c.rnd()) / 2, 1.1) * (len * .8 + .3); g = Math.pow(c.rnd(), 2.2) * s.sparks; puff(c, t, 900 + c.rnd() * 1800, 3000 + top, .0002, span(c, .003, .014), g * 1.2); tone(c, t, span(c, 500, 1400), g * .25, .012); }
      return c.b;
    },
  });

  /* ---- bells ---- */
  var BELLS = {
    church: [[.5, .9, 1.4], [1, 1, 1], [1.2, .95, .8], [1.5, .5, .6], [2, 1.4, .62], [2.52, .5, .42], [2.67, .5, .4], [3.01, 1, .4], [4.1, .95, .3], [5.4, .75, .22], [6.8, .6, .16], [8.3, .45, .12], [9.9, .3, .1]],
    hand: [[1, .8, 1], [2.02, .4, .7], [2.58, .6, .6], [3.01, .95, .55], [4.6, .6, .4], [5.8, .65, .3], [8.4, .5, .2], [11.2, .35, .14]],
    gong: [[1, 1, 1], [1.27, .5, .9], [1.55, .7, .9], [1.98, .8, .8], [2.31, .6, .75], [2.74, .7, .7], [3.18, .6, .65], [3.67, .6, .6], [4.21, .6, .55], [4.9, .55, .5], [5.66, .5, .45], [6.5, .5, .42], [7.7, .45, .38], [9.1, .4, .34], [10.8, .35, .3], [13.1, .3, .26]],
    bowl: [[1, 1, 1], [2.71, .8, .6], [5.03, .4, .35], [7.9, .22, .2], [11.3, .1, .14]],
  };
  for (var gi = 0, gr = 14.6; gi < 18; gi++, gr *= 1.093 + (gi % 3) * .012) BELLS.gong.push([gr, .5 - gi * .015, .34 - gi * .012]); // the wash of a wide gong
  maker({
    id: 'bell', name: 'Bell and gong', group: 'Doors and objects', tip: 'Church bells, hand bells, shop bells and gongs', loud: .8,
    settings: {
      kind: pick('Kind', 'Which sort of bell', 'church', [['church', 'Church bell'], ['hand', 'Small bell'], ['gong', 'Gong'], ['bowl', 'Singing bowl']], 'Bell'),
      note: num('Note', 'How low or high the bell is', 60, 30, 96, 1, 'note', 'Bell'),
      ring: num('Ring time', 'How long it keeps sounding', 4, .2, 9, .1, 's', 'Bell'),
      hard: pct('Clapper', 'Soft mallet or a hard metal clapper', .65, 'Strike'),
      shimmer: pct('Shimmer', 'Slow wavering in the ring', .4, 'Strike'),
      bloom: pct('Bloom', 'The brightness swells after the hit', 0, 'Strike'),
      strikes: num('Strikes', 'How many times it is hit', 1, 1, 12, 1, 'x', 'Repeats'),
      gap: num('Strike gap', 'Time between strikes, when there are several', .5, .05, 2, .05, 's', 'Repeats'),
    },
    make: function (s, x) {
      var c = sheet(x, Math.min(12, s.ring + (s.strikes - 1) * s.gap + .05)), f = D.hz(s.note), cut = 500 * pow2(s.hard * 5), k, t, tuned = BELLS[s.kind].map(function (m) { return [f * m[0] * near(c, 1, .004), m[1], m[2]]; });
      for (k = 0; k < s.strikes; k++) {
        t = .003 + k * s.gap * near(c, 1, .02); if (t > c.b.length / c.sr) break;
        tuned.forEach(function (m) {
          var g = m[1] * span(c, .75, 1) / (1 + m[0] * m[0] / (cut * cut)) * .3, d = Math.max(.05, s.ring * Math.min(1, m[2])), beat = 1 + (.0006 + 1.1 / m[0] * s.shimmer * .7), n, i, a;
          if (s.bloom > 0 && m[0] > f * 1.4) { n = { b: D.buffer(Math.min(c.b.length - t * c.sr, d * c.sr)), sr: c.sr }; tone(n, 0, m[0], g * 1.6, d * 1.2); tone(n, 0, m[0] * beat, g * 1.1, d); a = s.bloom * .5 * c.sr * Math.min(1, m[0] / f / 9); for (i = 0; i < a && i < n.b.length; i++) n.b[i] *= .12 + .88 * i / a; D.mix(c.b, n.b, t * c.sr, 1); }
          else { tone(c, t, m[0], g, d); tone(c, t, m[0] * beat, g * (.3 + s.shimmer * .6), d * .9); }
        });
        puff(c, t, 800, 2000 + s.hard * 8000, .0005, .008 + (1 - s.hard) * .02, s.hard * .35);
      }
      return c.b;
    },
  });

  /* ---- work and climbing ---- */
  maker({
    id: 'tools', name: 'Dig and chop', group: 'Impacts', tip: 'Shovels, axes, pickaxes, saws and hammers at work', loud: .8,
    settings: {
      tool: pick('Tool', 'What you are using', 'shovel', [['shovel', 'Shovel'], ['axe', 'Axe'], ['pick', 'Pickaxe'], ['hammer', 'Hammer'], ['saw', 'Saw']], 'Work'),
      on: pick('Working on', 'What you dig, chop or hit', 'dirt', [['dirt', 'Dirt'], ['sand', 'Sand'], ['gravel', 'Gravel'], ['snow', 'Snow'], ['wood', 'Wood'], ['stone', 'Stone']], 'Work'),
      force: pct('Force', 'Gentle or with full strength', .6, 'Work'),
      size: pct('Size', 'Small hand tool or a big one', .5, 'Work'),
      steel: pct('Steel ring', 'How much the metal sings', .35, 'Details'),
      bits: pct('Bits', 'Chips and crumbs that fly off', .5, 'Details'),
      follow: pct('Follow-through', 'Throwing the dirt or pulling the tool out', .5, 'Details'),
      strokes: num('Strokes', 'How many times in a row', 2, 1, 6, 1, 'x', 'Timing'),
      gap: num('Stroke gap', 'Time between strokes', .5, .15, 1.5, .01, 's', 'Timing'),
    },
    make: function (s, x) {
      var c = sheet(x, (s.strokes - 1) * s.gap + (s.tool === 'shovel' ? .55 + s.follow * .75 : s.tool === 'saw' ? s.gap + .1 : .5 + s.steel * .4)), G = GROUND[s.on], hardOn = s.on === 'stone' || s.on === 'wood', k, t, i, n, d, F = .5 + s.force * .7, m = MAT[s.on === 'stone' ? 'stone' : s.on === 'wood' ? 'wood' : 'dirt'], bt = hardOn ? { lo: m.bits[0], hi: m.bits[1], d: m.bits[2] } : s.on === 'snow' ? { lo: 1000, hi: 6000, d: .003 } : G.bits;
      function steel(at, g, len) { [1, 2.3, 2.9, 4.6, 5.7, 7.9].forEach(function (r) { tone(c, at, near(c, (780 - s.size * 420) * r, .03), g * s.steel * span(c, .15, .4), len / Math.sqrt(r)); }); }
      for (k = 0; k < s.strokes; k++) {
        t = .005 + k * s.gap * near(c, 1, k ? .04 : 0);
        if (s.tool === 'shovel') { // push in, lever, throw
          d = .16 + s.size * .12; n = D.noise(d * c.sr, c.rnd); for (i = 0; i < n.length; i++) n[i] *= Math.pow(1 - i / n.length, 1.5) * Math.min(1, i / 200) * .05 * s.steel; body(c, t, n, [[near(c, 1300 - s.size * 500, .05), .5, .05], [near(c, 2900 - s.size * 900, .05), .8, .05], [near(c, 4300, .05), .8, .04], [near(c, 6100, .05), .6, .03], [near(c, 7900, .05), .4, .03]]);
          thump(c, t, 180, 85, .1, F * .7, .02); steel(t, .5, .12);
          swish(c, t, { len: d, lo: s.on === 'sand' ? 1200 : 500, hi: s.on === 'dirt' ? 3500 : 7000, g: F * .8, flick: 55, crisp: .3, level: function (u) { return Math.pow(1 - u, 1.2) * Math.min(1, u * 12); } });
          grains(c, t, { n: Math.round((80 + s.bits * 220) * d / .2), len: d, lo: bt.lo, hi: bt.hi, d: bt.d, g: .4 * F, uneven: 2.4, skew: 1.1 });
          if (s.follow > 0) { i = t + d + .12; grains(c, i, { n: Math.round(s.follow * (60 + s.bits * 200)), len: .42, lo: bt.lo * .8, hi: bt.hi * .9, d: bt.d * 1.2, g: .5 * s.follow, uneven: 2.6, skew: 0 }); swish(c, i, { len: .42, lo: 350, hi: 2800, g: s.follow * .75, flick: 40, crisp: .4 }); for (n = 0; n < 5; n++) thump(c, i + .12 + c.rnd() * .24, span(c, 140, 230), 90, .05, s.follow * .22, .015); }
        } else if (s.tool === 'saw') {
          d = s.gap * .8; i = (k % 2 ? 1.18 : 1) * (680 - s.size * 280);
          rub(c, t, { len: d, g: F, rough: .6, uneven: .2, rate: function (u) { return 90 + 190 * hump(u); }, level: function (u) { return Math.pow(hump(u), .7); }, modes: [[i, .7, .012], [i * 2.3, 1, .01], [i * 4.4, .9, .007], [i * 8.2, .7, .004], [i * 14, .4, .003]] });
          swish(c, t, { len: d, lo: 1100, hi: 8500, g: F * 1.1, flick: 90, crisp: .3 }); if (s.bits) grains(c, t, { n: Math.round(s.bits * 60), len: d, lo: 2500, hi: 8000, d: .002, g: .12, uneven: 2 });
          if (s.steel) { n = D.noise(d * c.sr, c.rnd); for (var j = 0; j < n.length; j++) n[j] *= hump(j / n.length) * .02 * s.steel; body(c, t, n, [[820, 1, .15], [1390, .8, .15], [2260, .7, .1]]); }
        } else {
          if (hardOn) strike(c, t, m, { size: s.on === 'wood' ? .5 + s.size * .15 : .45 + s.size * .1, hard: s.tool === 'hammer' ? .7 : .85, ring: s.tool === 'axe' ? .3 : .45, g: F * 1.4, noise: 1.4 }); else contact(c, t, s.on, { force: F, soft: .1, loose: s.bits, weight: .6 });
          thump(c, t, 210 - s.size * 60, 95 - s.size * 30, .09 + s.size * .07, F * (s.tool === 'pick' ? .4 : .7), .018); steel(t, s.tool === 'axe' ? .5 : s.tool === 'pick' ? 1.9 : 1.2, s.tool === 'pick' ? .9 : s.tool === 'hammer' ? .28 : .12); puff(c, t, 1200, 9000, .0003, .009, F * .6);
          if (s.tool === 'axe') { puff(c, t + .004, 300, 2600, .001, .05, F * .7); if (s.follow > 0) creak(c, t + .13, 'wood', { len: .12, pitch: 70, tension: .5, rough: .8, g: s.follow * .35, size: .5 }); }
          if (s.tool === 'pick' && s.follow > 0) for (i = 0; i < 4; i++) strike(c, t + .05 + c.rnd() * .22, m, { size: span(c, .05, .3), hard: .8, ring: .3, g: s.follow * span(c, .08, .25), noise: .7 });
          grains(c, t + .008, { n: Math.round(s.bits * 80), len: .22, lo: bt.lo, hi: bt.hi, d: bt.d, g: .4 * F, uneven: 3, skew: 1.7 });
          if (s.on === 'wood' && s.bits > 0) for (i = 0; i < s.bits * 5; i++) strike(c, t + .09 + c.rnd() * .25, MAT.wood, { size: span(c, .05, .28), hard: .7, ring: .25, g: s.bits * span(c, .08, .22), noise: .5 });
        }
      }
      return c.b;
    },
  });

  maker({
    id: 'ladder', name: 'Ladder climb', group: 'Movement', tip: 'Hands and feet going up a ladder', loud: .6,
    settings: {
      kind: pick('Ladder', 'What the ladder is made of', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['rope', 'Rope']], 'Ladder'),
      size: pct('Size', 'Thin rungs or thick ones', .45, 'Ladder'),
      creak: pct('Creak', 'How much it complains', .4, 'Ladder'),
      rungs: num('Rungs', 'How many rungs in one go', 2, 1, 8, 1, 'x', 'Climb'),
      gap: num('Rung gap', 'Time between rungs', .32, .12, .8, .01, 's', 'Climb'),
      weight: pct('Weight', 'Light or heavy climber', .45, 'Climb'),
      cloth: pct('Cloth', 'Clothes moving with each pull', .35, 'Climb'),
    },
    make: function (s, x) {
      var c = sheet(x, (s.rungs - 1) * s.gap + .42 + (s.kind === 'metal' ? .4 : 0)), i, t, m = s.kind === 'metal' ? MAT.metal : MAT.wood, rope = s.kind === 'rope', o = function (z, h, g) { return { size: s.size * .6 + z + span(c, -.05, .05), hard: h, ring: s.kind === 'metal' ? .1 : .4, g: g * (rope ? .5 : 1), noise: .8 }; };
      for (i = 0; i < s.rungs; i++) {
        t = .005 + i * s.gap * near(c, 1, i ? .07 : 0);
        puff(c, t, 400, 2600, .002, .02, .5); strike(c, t, m, o(.12, .4, .4)); // hand
        strike(c, t + s.gap * .33, m, o(.1 + s.weight * .2, .45 + s.weight * .25, .9)); thump(c, t + s.gap * .33, 190, 100, .08 + s.weight * .06, .1 + s.weight * 1.3, .02); puff(c, t + s.gap * .33, 500, 3500, .001, .02, .5); // foot
        if (s.creak > 0) creak(c, t + s.gap * .36, rope ? 'rope' : s.kind === 'metal' ? 'metal' : 'wood', { len: Math.min(.4, s.gap * .8), pitch: rope ? 48 : 80, tension: .5, rough: .55, g: s.creak * .6, size: .5 });
        if (s.cloth > 0) swish(c, t + .03, { len: s.gap * .85, lo: 450, hi: 3600, g: s.cloth * .9, flick: 22, crisp: .35 });
      }
      return c.b;
    },
  });

  /* ---- rolling loops ---- */
  maker({
    id: 'rolling', name: 'Rolling', group: 'Movement', tip: 'Boulders, barrels, carts and mine wagons that keep rolling', loop: true, loud: function (s) { return .6 + s.size * .5; },
    settings: {
      kind: pick('What rolls', 'The thing that is rolling', 'stone', [['stone', 'Boulder'], ['barrel', 'Barrel'], ['cart', 'Wooden cart'], ['rail', 'Mine wagon']], 'Object'),
      size: pct('Size', 'Small and light or huge and deep', .6, 'Object'),
      speed: num('Speed', 'Turns per second', 1.1, .25, 5, .05, 'per s', 'Movement'),
      bumps: pct('Bumps', 'Knocks from uneven ground', .5, 'Ground'),
      grit: pct('Grit', 'Small stones crushed underneath', .5, 'Ground'),
      rumble: pct('Rumble', 'Deep steady roar', .5, 'Object'),
      rattle: pct('Rattle', 'Loose parts shaking', .2, 'Object'),
      squeak: pct('Squeak', 'A dry wheel complaining each turn', 0, 'Object'),
      wobble: pct('Wobble', 'Gets louder and softer each turn', .4, 'Movement'),
    },
    make: function (s, x) {
      var L = 9.2, turns = Math.max(1, Math.round(s.speed * 8)), rot = turns / 8, c = sheet(x, L), sr = c.sr, n = D.noise(L * sr, c.rnd, 'brown'), f = pow2(.6 - s.size * 1.9), i, k, t, g, m, dr, ph = c.rnd() * TAU, per = 1 / rot, e;
      m = { stone: MAT.stone, barrel: MAT.hollow, cart: MAT.wood, rail: MAT.sheet }[s.kind];
      function turn(t) { return 1 - s.wobble * .75 * (.5 + .5 * Math.sin(t * rot * TAU + ph)) * (.8 + .2 * Math.sin(t * rot * 3 * TAU)); }
      dr = D.drift(n.length, sr, 5 + rot * 6, c.rnd); D.filter(n, sr, 'low', (s.kind === 'rail' ? 420 : 240) * f, .8);
      for (i = 0; i < n.length; i++) n[i] *= (.35 + dr[i]) * turn(i / sr) * s.rumble * .75;
      D.mix(c.b, n, 0, 1);
      // uneven contact: a random train of knocks ringing the object
      e = D.buffer(L * sr); k = (6 + s.bumps * 26) * (.5 + rot * .6);
      for (t = 0; t < L; t += -Math.log(1 - c.rnd() * .999) / k) { g = Math.pow(c.rnd(), 2.2) * turn(t) * (.25 + s.bumps); i = Math.floor(t * sr); e[i] += g; if (i + 9 < e.length) e[i + 9] -= g * .6; }
      body(c, 0, e, s.kind === 'stone' ? [[62 * f, 1.6, .16], [105 * f, 1.4, .12], [178 * f, 1.1, .08], [330 * f, 1, .05], [720 * f, .8, .03], [1500 * f, .5, .015]] : s.kind === 'barrel' ? [[95 * f, 1.4, .2], [160 * f, 1.2, .16], [262 * f, 1, .12], [430 * f, .8, .08], [810 * f, .4, .04]] : s.kind === 'cart' ? [[110 * f, 1.2, .1], [235 * f, 1.2, .08], [410 * f, .9, .06], [760 * f, .6, .04], [1500 * f, .3, .02]] : [[120 * f, 1, .2], [290 * f, 1, .25], [640 * f, 1, .16], [1250 * f, .9, .1], [2300 * f, .6, .07]]);
      if (s.kind === 'cart' || s.kind === 'rail') for (t = c.rnd() * .1; t < L; t += per / (s.kind === 'cart' ? 6 : 1)) { // spokes, or rail joints with two axles
        g = s.kind === 'cart' ? span(c, .05, .2) : .5; strike(c, t, m, { size: .35 + s.size * .3, hard: .55, ring: .2, g: g * (.3 + s.bumps), noise: .8 });
        if (s.kind === 'rail') { strike(c, t + per * .19, m, { size: .3 + s.size * .3, hard: .6, ring: .2, g: g * .8 * (.3 + s.bumps), noise: .8 }); }
      }
      if (s.rattle > 0) for (i = 0, k = s.rattle * L * (8 + rot * 5); i < k; i++) strike(c, c.rnd() * L, MAT[s.kind === 'stone' ? 'stone' : i % 3 || s.kind === 'barrel' ? 'wood' : 'metal'], { size: span(c, .08, .38), hard: .7, ring: -.05, g: s.rattle * Math.pow(c.rnd(), 2) * .45, noise: .7 });
      if (s.grit > 0) for (t = 0; t < L; t += .1) grains(c, t, { n: Math.round(s.grit * (6 + rot * 7) * turn(t) * span(c, .5, 1.5)), len: .1, lo: 800 * Math.sqrt(f), hi: s.kind === 'rail' ? 7000 : 4500, d: s.kind === 'rail' ? .012 : .005, g: .32 * s.grit, uneven: 3 });
      if (s.squeak > 0) for (t = c.rnd() * per; t < L - .1; t += per) creak(c, t, 'metal', { len: Math.min(.5, per * .55), pitch: 430, tension: .7, rough: .12, g: s.squeak * near(c, .32, .25), size: .65 });
      return c.b;
    },
  });
});
