/* The composer. SL.compose(styleId, options) writes a whole song as plain data.
   A style (styles-1.js, styles-2.js) is a short recipe: chords to choose from, grooves, note rhythms, instruments.
   The helpers on c do the musical craft: harmony, voice leading, bass, motifs, grooves and fills.

   Chord text: '1 6 4 5' = steps of the scale, one per bar (or per st.each beats).
     After the number: 7 seventh, 9 seventh and ninth, a added ninth, 6 added sixth, s fourth instead of third, t second instead of third,
     p root and fifth only, M third raised to major, ! allow a diminished chord, /3 another scale step in the bass, *2 twice as long.
   Rhythm text: one letter per step, '|' between bars, '-' holds the note, '.' is silence. The bar is split evenly by the number of letters.
     Drums: X hard, x normal, o soft, g ghost. Bass: r root, R hard root, o octave, f fifth, t third, s seventh, a step into the next chord.
     Chords: x all, X hard, o soft, b lowest note, u all but the lowest. */
Soundloft.define('music/compose', function (SL) {
  function spec(label, tip, value) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%' }; }
  SL.SONG_SLIDERS = {
    energy: spec('Energy', 'More parts and harder playing', .5), busy: spec('Busy', 'More notes in every part', .5), bright: spec('Bright', 'From dark and soft to open and clear', .5),
    mood: spec('Mood', 'From dark to happy. It changes the scale and the chords', .5), space: spec('Space', 'From close and dry to a big echo', .5), variety: spec('Variety', 'How much the bars differ from each other', .5),
  };
  /* Five note scales borrow their chords from a fuller scale. */
  var PARENT = { pentatonic: 'major', minorPentatonic: 'minor', hirajoshi: 'minor', blues: 'dorian', chromatic: 'minor' };
  var HAPPY = { major: 1, lydian: 1, mixolydian: 1, pentatonic: 1, whole: 1 };
  var LEVEL = { lead: 1, bass: 1, chords: .62, pad: .5, arp: .5, extra: .55, drums: 1, drone: .5 };
  /* Instruments already come out equally loud. Only the few that do not are listed here. */
  var TRIM = { 'soft-keys': 1.03, 'lead-chip': 1.12 };

  function hash(a, s) { var h = (Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b)) | 0, i; s = String(s); for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h ^ (h >>> 13); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function near(list, p, dir) { var b = null, bd = 1e9, i, d; for (i = 0; i < list.length; i++) { d = Math.abs(list[i] - p) - ((list[i] - p) * (dir || 0) > 0 ? .4 : 0); if (d < bd) { bd = d; b = list[i]; } } return b; }
  function isDrum(ins) { return !!(SL.INSTRUMENTS[ins] && SL.INSTRUMENTS[ins].rows) || /^kit-/.test(ins); }
  function onsets(s) { return (s.match(/[^\-.|\s]/g) || []).length / s.split('|').length; }
  /* Two notes a semitone (or an octave and a semitone) apart sound sour. A major seventh is fine. */
  function sour(a, b) { return Math.abs(a - b) % 12 === 1; }
  /* The same for note names: beside() either way round, grinds() when low sits just under a chord note above it. */
  function beside(a, b) { var d = mod(a - b, 12); return d === 1 || d === 11; }
  function grinds(low, list) { return list.some(function (x) { return mod(x - low, 12) === 1; }); }

  /* ---- the toolbox a style composes with ---- */
  function context(st, o) {
    var sl = SL.cleanSettings(SL.SONG_SLIDERS, Object.assign({}, st.start, o.sliders)), seed = (o.seed | 0) || 1, first = SL.rng(hash(seed, 'song'));
    var beats = st.beats || 4, bars = SL.clamp(Math.round(o.bars || st.bars || 8), 1, 64), moods = st.moods || [st.scale], band = SL.clamp(sl.mood * moods.length, 0, moods.length - .001);
    var c = { style: st, seed: seed, sliders: sl, energy: sl.energy, busy: sl.busy, bright: sl.bright, mood: sl.mood, space: sl.space, variety: sl.variety, beats: beats, bars: bars, total: beats * bars, tracks: [], over: o.over || {}, force: !!o.force };
    var own, keys = st.keys || [st.key], k0 = keys[Math.floor(first() * keys.length)], b0 = st.bpm * (1 + (first() - .5) * .06);
    c.key = o.key === undefined || o.key === null ? k0 : mod(o.key | 0, 12); own = (o.own || []).filter(function (t) { return !isDrum(t.instrument); });
    c.scale = SL.SCALES[o.scale] ? o.scale : moods[Math.floor(band)];
    c.bpm = o.bpm ? SL.clamp(o.bpm, 30, 240) : Math.round(b0);
    c.swing = o.swing === undefined || o.swing === null ? st.swing || 0 : SL.clamp(o.swing, 0, .6);

    /* Every part has its own dice, so one part can be rolled again without touching the others. */
    /* also: a second track cut from the same part (hats from drums), so it can be rolled again too. */
    c.on = function (id, also) { c.part = id; var x = also && c.over[also] !== undefined ? also : id; c.rnd = SL.rng(c.over[x] === undefined ? hash(seed, id) : hash(c.over[x] | 0, x + '+')); return c; };
    c.chance = function (p) { return c.rnd() < p; };
    c.pick = function (list) { return list[Math.floor(c.rnd() * list.length)]; };
    c.between = function (a, b) { return a + (b - a) * c.rnd(); };
    /* Choose from a list sorted from sparse to dense, following the Busy slider. */
    c.byBusy = function (list, spread) { return list[SL.clamp(Math.round(c.busy * (list.length - 1) + (c.rnd() - .5) * (spread === undefined ? 1.4 : spread)), 0, list.length - 1)]; };

    /* ---- scale and harmony ---- */
    var steps = SL.SCALES[c.scale === 'chromatic' ? 'minor' : c.scale].steps, H = SL.SCALES[PARENT[c.scale] || c.scale].steps, strict = c.scale === 'hirajoshi';
    c.happy = !!HAPPY[c.scale];
    c.inScale = function (p) { return steps.indexOf(mod(p - c.key, 12)) >= 0; };
    function degree(d) { var n = H.length; return H[mod(d, n)]; }
    c.chord = function (tok) {
      var m = /^(\d)([^\/*]*)(?:\/(\d))?(?:\*([\d.]+))?$/.exec(tok), d = +m[1] - 1, f = m[2], i, n = H.length, tri, list, t3, t5, out, low;
      d = mod(d, n);
      if (steps.indexOf(H[d]) < 0) d = [d - 2, d + 2, 0].map(function (x) { return mod(x, n); }).find(function (x) { return steps.indexOf(H[x]) >= 0; });
      for (i = 0; i < 5 && n === 7 && f.indexOf('!') < 0; i++) { t3 = mod(degree(d + 2) - H[d], 12); t5 = mod(degree(d + 4) - H[d], 12); if (t5 !== 7 || steps.indexOf(H[d]) < 0) d = mod(d - 2, 7); else break; }
      tri = [0, 2, 4]; if (f.indexOf('s') >= 0) tri = [0, 3, 4]; if (f.indexOf('t') >= 0) tri = [0, 1, 4]; if (f.indexOf('p') >= 0) tri = [0, 4];
      list = tri.map(function (x) { return degree(d + x); });
      if (f.indexOf('M') >= 0) list[1] = mod(H[d] + 4, 12);
      if (/[79]/.test(f)) list.push(degree(d + 6)); if (/[9a]/.test(f)) list.push(degree(d + 1)); if (f.indexOf('6') >= 0) list.push(degree(d + 5));
      /* A ninth or sixth that sits a semitone from a chord note is left out. */
      list = list.filter(function (x, i) { return i < tri.length || (i === tri.length && /7|9/.test(f)) || !tri.some(function (y) { return beside(degree(d + y), x); }); });
      if (strict) { out = list.filter(function (x) { return steps.indexOf(x) >= 0; }); steps.forEach(function (x) { if (out.length < 3 && out.indexOf(x) < 0 && !out.some(function (y) { return beside(x, y); })) out.push(x); }); list = out; }
      low = m[3] ? degree(+m[3] - 1) : H[d]; if (steps.indexOf(low) < 0 || (low !== H[d] && grinds(low, list))) low = H[d]; var bare = list.some(function (x) { return mod(x - H[d], 12) === 11; });
      return { d: d, len: +(m[4] || 1), top: list.filter(function (x) { return !bare || x !== H[d]; }).map(function (x) { return mod(x + c.key, 12); }), pcs: list.map(function (x) { return mod(x + c.key, 12); }), tri: list.slice(0, 3).map(function (x) { return mod(x + c.key, 12); }), root: mod(H[d] + c.key, 12), low: mod(low + c.key, 12), raised: list.filter(function (x) { return H.indexOf(x) < 0; }).map(function (x) { return mod(x + c.key, 12); }) };
    };
    function harmony(rnd) {
      var fam = c.happy ? 'major' : 'minor', pool = (st.chords && (st.chords[c.scale] || st.chords[fam] || st.chords.major || st.chords.minor)) || ['1 6 4 5', '1 4 6 5'], P = st.phrase || 4, each = st.each || beats, n = Math.ceil(bars / P), v = c.variety, form, at, progs = {}, list = [], i, ph, t, end, tk, len, L;
      form = n === 1 ? 'A' : n === 2 ? (v > .7 || (v > .3 && rnd() < .55) ? 'AB' : 'AA') : n === 3 ? (v > .3 ? 'ABA' : 'AAA') : v < .25 ? 'AAAA' : v < .65 ? ['AABA', 'ABAB', 'AABA'][Math.floor(rnd() * 3)] : ['ABAC', 'ABCA', 'AABC'][Math.floor(rnd() * 3)];
      at = SL.clamp(Math.round((band % 1) * (pool.length - 1) + (rnd() - .5) * pool.length), 0, pool.length - 1);
      progs.A = pool[at]; progs.B = pool[(at + 1 + Math.floor(rnd() * (pool.length - 1))) % pool.length]; progs.C = pool[(at + 1 + Math.floor(rnd() * (pool.length - 1))) % pool.length];
      c.sections = [];
      for (i = 0; i < n; i++) {
        L = form[i % form.length]; t = i * P * beats; end = Math.min(c.total, t + P * beats); c.sections.push({ label: L, t: t, end: end, last: i === n - 1, i: i }); tk = progs[L].split(/\s+/); ph = 0;
        while (t < end - .01) { var ch = c.chord(tk[ph++ % tk.length]); len = Math.min(ch.len * each, end - t); list.push(Object.assign({}, ch, { t: t, len: len })); t += len; }
      }
      c.progression = n === 1 ? progs.A : progs.A + (form.indexOf('B') > 0 ? ' : ' + progs.B : '');
      return list;
    }
    var tries = own.length ? 48 : 1, best = -1e9, i, h, sc, kept;
    for (i = 0; i < tries; i++) { if (o.roll !== undefined) i = tries = o.roll; h = harmony(SL.rng(hash(seed + i * 977, 'chords'))); sc = 0; own.forEach(function (t) { t.notes.forEach(function (n) { var x = h.find(function (y) { return n.t >= y.t && n.t < y.t + y.len; }); if (x) sc += x.pcs.indexOf(mod(n.p, 12)) >= 0 ? n.d : x.pcs.some(function (q) { return beside(q, n.p); }) ? -n.d * 2 : 0; }); }); if (sc > best) { best = sc; kept = { chords: h, sections: c.sections, progression: c.progression, roll: i }; } }
    Object.assign(c, kept);
    if (o.harmony) c.chords = o.harmony(c);
    c.chordAt = function (t) { var a = c.chords, j; t = mod(t + 1e-6, c.total); for (j = a.length - 1; j > 0; j--) if (a[j].t <= t) return a[j]; return a[0]; };
    /* All scale notes between two pitches, as they are over the chord at time t. */
    c.notes = function (lo, hi, t) { var r = t === undefined ? [] : c.chordAt(t).raised, out = [], p, x; for (p = lo; p <= hi; p++) if (c.inScale(p)) { x = r.indexOf(mod(p + 1, 12)) >= 0 && !c.inScale(p + 1) ? p + 1 : p; out.push(x); } return out; };
    c.tones = function (lo, hi, t, triad) { var ch = c.chordAt(t), a = triad ? ch.tri.filter(function (x) { return ch.top.indexOf(x) >= 0; }) : ch.top, out = [], p; for (p = lo; p <= hi; p++) if (a.indexOf(mod(p, 12)) >= 0 && (c.inScale(p) || ch.raised.indexOf(mod(p, 12)) >= 0)) out.push(p); return out.length ? out : c.notes(lo, hi, t); };
    c.sectionAt = function (t) { return c.sections.find(function (s) { return t < s.end - 1e-6; }) || c.sections[c.sections.length - 1]; };

    /* ---- touch ---- */
    function accent(t) { var b = mod(t, beats); return b < .01 ? 1 : Math.abs(b - Math.round(b)) < .01 ? (beats === 4 && Math.round(b) === 2 ? .85 : .6) : Math.abs(b * 2 - Math.round(b * 2)) < .01 ? .35 : .15; }
    c.touch = function (v, t) { return SL.clamp(v * (.84 + .16 * accent(t)) * (.78 + .34 * c.energy) + (c.rnd() - .5) * .05, .1, 1); };
    /* Reads rhythm text over the whole song. pats: one text or a list (bar groups take turns by section letter). fn(event, t, d). */
    function parse(s) { var out = []; s.replace(/\s/g, '').split('|').forEach(function (bar, b) { var u = beats / bar.length, i, e = null; for (i = 0; i < bar.length; i++) { if (bar[i] === '-') { if (e || out.length) (e || out[out.length - 1]).d += u; } else if (bar[i] === '.') e = null; else { e = { t: b * beats + i * u, d: u, ch: bar[i] }; out.push(e); } } }); return { ev: out, len: s.split('|').length * beats }; }
    c.parse = parse;
    /* A held note is played again when the chord under it changes. */
    function pieces(t, d) { var out = [], end = Math.min(c.total, t + d), ch, e; while (t < end - .01) { ch = c.chordAt(t); e = Math.min(end, ch.t + ch.len); if (e - t < .24 && out.length) break; out.push([t, e - t, ch]); t = e; } return out; }
    c.eachStep = function (text, fn) { var p = parse(text), base, k; for (base = 0; base < c.total - .01; base += p.len) for (k = 0; k < p.ev.length; k++) if (base + p.ev[k].t < c.total - .01) fn(p.ev[k], base + p.ev[k].t, Math.min(p.ev[k].d, c.total - base - p.ev[k].t)); };

    /* ---- chords: each chord moves to the next with the smallest steps ---- */
    c.voice = function (o) {
      var n = Math.max(2, (o.n || 3) + (c.loose ? c.pick([-1, 0, 1]) : 0)), lo = o.lo, hi = o.hi, mid = (lo + hi) / 2 + (c.rnd() - .5) * Math.min(7, (hi - lo) / 3) * (c.loose ? 2.2 : 1), prev = null, firstV = null;
      return c.chords.map(function (ch, ci) {
        var pcs = ch.top.slice(), need = pcs.slice(), pool = [], best = null, bc = 1e9, p, pick = [];
        if (o.rootless && pcs.length > n) need = need.filter(function (x) { return x !== ch.root; });
        if (need.length > n) need = need.filter(function (x) { return x !== ch.pcs[2]; });
        for (p = lo; p <= hi; p++) if (pcs.indexOf(mod(p, 12)) >= 0) pool.push(p);
        function cost(v) {
          var s = 0, i, g, m = 0; for (i = 0; i < v.length; i++) m += v[i] / v.length;
          for (i = 1; i < v.length; i++) { g = v[i] - v[i - 1]; if (g === 1) s += 14; else if (g === 2) s += 3; if (v[i - 1] < 50 && g < 5) s += 5; if (g > 9) s += (g - 9) * 1.5; if (g % 12 === 1) s += 8; }
          for (i = 0; i < v.length; i++) for (g = i + 2; g < v.length; g++) if ((v[g] - v[i]) % 12 === 1) s += 9;
          need.forEach(function (x) { if (!v.some(function (q) { return mod(q, 12) === x; })) s += 7; });
          s += Math.abs(m - mid) * (prev ? .7 : 1.6);
          if (prev) for (i = 0; i < Math.min(v.length, prev.length); i++) { g = Math.abs(v[i] - prev[i]); s += g + (g > 4 ? (g - 4) * 2 : 0); }
          if (firstV && ci === c.chords.length - 1) for (i = 0; i < Math.min(v.length, firstV.length); i++) s += Math.abs(v[i] - firstV[i]) * .5;
          return s;
        }
        (function go(i, left) { if (!left) { var s = cost(pick); if (s < bc) { bc = s; best = pick.slice(); } return; } for (var j = i; j <= pool.length - left; j++) { pick.push(pool[j]); go(j + 1, left - 1); pick.pop(); } })(0, Math.min(n, pool.length));
        prev = best; if (!firstV) firstV = best; return { t: ch.t, len: ch.len, v: best };
      });
    };
    c.voicingAt = function (V, t) { var j; for (j = V.length - 1; j > 0; j--) if (V[j].t <= t + 1e-6) return V[j]; return V[0]; };
    /* Long held chords. tie: notes shared with the next chord keep sounding. */
    c.hold = function (V, o) {
      o = o || {}; var out = [], open = {};
      V.forEach(function (x) { var now = {}; x.v.forEach(function (p) { if (o.tie && open[p] && open[p].d + x.len <= o.tie * beats) { open[p].d += x.len; now[p] = open[p]; } else { now[p] = { t: x.t, d: x.len, p: p, v: c.touch(o.v || .7, x.t) }; out.push(now[p]); } }); open = now; });
      out.forEach(function (n) { n.d *= o.gate || 1; }); return out;
    };
    /* Chords played in a rhythm. strum: beats between strings. */
    c.comp = function (V, text, o) {
      o = o || {}; var out = [], loose = [], b; for (b = 0; b < bars; b++) loose.push(b % 2 === 1 && c.chance((c.variety - .1) * .7) ? c.pick([1, 2]) : 0);
      c.eachStep(text, function (e, t, d) { var l = loose[Math.floor((t + .01) / beats)], at = mod(t, beats); if (l === 1 && at > beats - 1.01 && at > 0) return; if (l === 2 && at > .1 && at < 1.01 && beats > 3) return; pieces(t, d).forEach(function (pc) {
        var v = c.voicingAt(V, pc[0]).v, list = e.ch === 'b' ? v.slice(0, 1) : e.ch === 'u' ? v.slice(1) : v, g = e.ch === 'X' ? 1.12 : e.ch === 'o' ? .72 : 1, down = mod(pc[0], 1) < .01;
        list.forEach(function (p, i) { var off = (o.strum || 0) * (down ? i : list.length - 1 - i); out.push({ t: pc[0] + off, d: Math.max(.1, pc[1] * (o.gate || .9) - off), p: p, v: c.touch((o.v || .72) * g, pc[0]) }); });
      }); }); return out;
    };
    /* Broken chords. shape: digits pointing at chord notes from low to high, going on into the next octave. rate: notes per beat. */
    c.arp = function (V, o) {
      var out = [], step = 1 / o.rate, t, i = 0, sh = String(o.shape), back = sh[0] + sh.slice(1).split('').reverse().join(''), turn = [], last = null, b; for (b = 0; b < bars; b++) turn.push(b > 0 && c.chance((c.variety - .15) * .6));
      for (t = 0; t < c.total - .01; t += step) {
        var x = c.voicingAt(V, t), k = Math.round((o.restart === false ? t : t - x.t) / step), ch = (turn[Math.floor((t + .01) / beats)] ? back : sh)[k % sh.length], n = x.v.length, p;
        if (ch === '.' || ch === undefined) { last = null; continue; } if (ch === '-') { if (last) last.d += step * (o.gate || .9); continue; }
        p = x.v[+ch % n] + 12 * Math.floor(+ch / n) + (o.up || 0); while (o.hi && p > o.hi) p -= 12;
        last = { t: t, d: step * (o.gate || .9), p: p, v: c.touch((o.v || .65) * (k % (o.accent || 4) === 0 ? 1.1 : .92), t) }; out.push(last); i++;
      } return out;
    };
    /* A slow line through the chords, one or more notes per chord, always the closest good note. */
    c.line = function (o) {
      var out = [], prev = c.between(o.lo + 2, o.hi - 2), text = o.text || Array(beats + 1).join('-').replace('-', 'x'), up = c.chance(.5) ? 1 : -1;
      c.eachStep(text, function (e, t, d) { pieces(t, d).forEach(function (pc) {
        var list = c.tones(o.lo, o.hi, pc[0], o.triad), same = near(list, prev), others = list.filter(function (p) { return p !== prev; }), p = c.chance(o.stay === undefined ? .25 : o.stay) || !others.length ? same : near(others, prev + up * 1.5, up);
        if (p > o.hi - 4) up = -1; if (p < o.lo + 4) up = 1; if (c.chance(.25)) up = -up; out.push({ t: pc[0], d: pc[1] * (o.gate || .96), p: p, v: c.touch(o.v || .65, pc[0]) }); prev = p;
      }); }); return out;
    };

    /* ---- bass ---- */
    c.roots = function (lo, hi) { var prev = lo + 5; return c.chords.map(function (ch) { var a = [], p; for (p = lo; p <= hi; p++) if (mod(p, 12) === ch.low) a.push(p); prev = near(a.length ? a : [lo + mod(ch.low - lo, 12)], prev * .6 + (lo + 5) * .4); return prev; }); };
    /* pats sorted from sparse to dense. kick: drum notes to lock with. */
    c.bass = function (o) {
      var lo = o.lo || 28, hi = o.hi || 47, R = c.roots(lo, Math.min(hi, lo + 14)), out = [], pats = o.pats.slice(), idx = Math.round(c.busy * (pats.length - 1)), text, kicks = {}, turn = {}; for (var b = 1; b < bars; b += 2) turn[b] = c.chance(c.variety * (b % 4 === 3 ? .9 : .3));
      if (o.kick && o.kick.length && pats.length > 1) {
        o.kick.forEach(function (n) { kicks[Math.round(mod(n.t, beats) * 4)] = (kicks[Math.round(mod(n.t, beats) * 4)] || 0) + 1; });
        text = pats.map(function (p, i) { var s = 0, e = parse(p).ev; e.forEach(function (x) { if (kicks[Math.round(mod(x.t, beats) * 4)]) s++; }); return { p: p, s: s / e.length - Math.abs(i - idx) * .45 + c.rnd() * .7 }; }).sort(function (a, b) { return b.s - a.s; })[0].p;
      } else text = c.byBusy(pats, o.spread);
      function tone(ch, k, root) { var pc = ch.pcs[k]; if (pc === undefined || !(c.inScale(pc) || ch.raised.indexOf(pc) >= 0)) return root; var p = root + mod(pc - root, 12); return p > hi ? p - 12 : p; }
      c.eachStep(text, function (e, t, d) { pieces(t, d).forEach(function (pc, i) {
        var ch = pc[2], j = c.chords.indexOf(ch), root = R[j], nx = R[(j + 1) % R.length], p = root, w = i ? 'r' : e.ch, s, end;
        if (w === 'o') p = root + 12 <= hi + 5 ? root + 12 : root; else if (w === 'f') p = tone(ch, 2, root); else if (w === 't') p = tone(ch, 1, root); else if (w === 's') p = ch.pcs[3] === undefined ? tone(ch, 2, root) : tone(ch, 3, root);
        else if (w === 'a') { end = ch.t + ch.len - pc[0]; if (end > 1.01 || nx === root) p = tone(ch, 2, root); else { s = c.notes(nx - 4, nx + 4, pc[0]).filter(function (q) { return q !== nx && (pc[1] < .45 || !grinds(q, ch.top)); }); p = near(s.filter(function (q) { return root > nx ? q > nx : q < nx; }), nx); if (p === null) p = near(s, nx); if (p === null) p = root; } }
        if (turn[Math.floor((pc[0] + .01) / beats)] && mod(pc[0], beats) >= beats - 1.01 && w === 'r') p = c.pick([tone(ch, 2, root), tone(ch, 1, root), root + 12 <= hi ? root + 12 : root]);
        out.push({ t: pc[0], d: Math.max(.1, pc[1] * (o.gate || .9)), p: p, v: c.touch((o.v || .85) * (e.ch === 'R' ? 1.1 : w === 'a' || w === 'o' ? .92 : 1), pc[0]) });
      }); }); return out;
    };
    /* A bass that walks one note per beat towards the next chord. */
    c.walk = function (o) {
      var lo = o.lo || 31, hi = o.hi || 50, R = c.roots(lo, lo + 13), out = [], prev = null;
      c.chords.forEach(function (ch, j) { var n = Math.round(ch.len), nx = R[(j + 1) % R.length], i, p, s, dir = nx > R[j] ? 1 : nx < R[j] ? -1 : c.chance(.5) ? 1 : -1;
        for (i = 0; i < n; i++) {
          if (i === 0) p = R[j]; else if (i === n - 1) { s = c.notes(nx - 3, nx + 3, ch.t + i).filter(function (q) { return q !== nx && q !== prev && !grinds(q, ch.top); }); p = near(s, (prev + nx) / 2); }
          else { s = (i % 2 ? c.notes(lo, hi, ch.t) : c.tones(lo, hi, ch.t, true)).filter(function (q) { return q !== prev && !grinds(q, ch.top); }); p = near(s, prev + dir * (i % 2 ? 2 : 3), dir); if (p > hi - 3) dir = -1; if (p < lo + 3) dir = 1; }
          if (p === null) p = R[j]; out.push({ t: ch.t + i, d: o.gate || .9, p: p, v: c.touch(o.v || .8, ch.t + i) }); prev = p;
        } }); return out;
    };

    /* ---- melody: a short motif, repeated and varied, with a question and an answer ---- */
    /* o: lo, hi, cells (rhythms sorted from sparse to dense), ends (rhythms for the closing bar), leap 0 to 1, gate, v, orn (little grace notes), arch (how far phrases rise) */
    c.melody = function (o) {
      var cells = o.cells.slice().sort(function (a, b) { return onsets(a) - onsets(b); }), ends = o.ends || ['x-x-x---'], leap = o.leap === undefined ? .22 : o.leap, unit = cells[0].split('|').length, U = unit * beats, themes = {}, out = [], prev = null, lo = o.lo, hi = o.hi, seen = {};
      function cell(not) { var i, s; for (i = 0; i < 6; i++) { s = c.byBusy(cells, 1.6); if (s !== not) break; } return s; }
      function contour(n) { var a = [0], cur = 0, dir = c.chance(.6) ? 1 : -1, jumped = false, i, s; for (i = 1; i < n; i++) { if (jumped) { dir = -dir; s = 1; jumped = false; } else if (c.chance(leap)) { s = c.pick([2, 2, 3, 4]); jumped = s > 2; } else s = c.chance(.12) ? 0 : 1; if (Math.abs(cur + dir * s) > 5) dir = -dir; cur += dir * s; a.push(cur); if (!jumped && c.chance(.28)) dir = -dir; } return a; }
      function idea(not) { var r = cell(not), ev = parse(r).ev; return { r: r, ev: ev, k: contour(ev.length) }; }
      function theme(L) { var a = idea(L === 'A' ? null : themes.A && themes.A.a.r), b = idea(a.r), plan = c.variety < .15 ? 'aaac' : c.pick(c.variety > .7 ? ['abdc', 'adbc', 'abac'] : ['aabc', 'abac', 'abac']); return { a: a, b: b, d: idea(b.r), plan: plan, arch: c.between(.4, 1) * (o.arch === undefined ? 5 : o.arch) * (c.chance(.75) ? 1 : -.7), base: (lo + hi) / 2 + c.between(-3, 2) + (L === 'A' ? 0 : c.between(1, 4)) }; }
      function vary(m, amount) {
        var ev = SL.clone(m.ev), k = m.k.slice(), i, x, what = c.rnd(); if (!c.chance(amount)) return m;
        if (what < .4) { for (i = Math.max(1, k.length - 2); i < k.length; i++) k[i] += c.pick([-1, 1, 1, 2]); }
        else if (what < .75) { x = 0; for (i = 0; i < ev.length; i++) if (ev[i].d > ev[x].d) x = i; if (ev[x].d >= 1) { ev.splice(x + 1, 0, { t: ev[x].t + ev[x].d / 2, d: ev[x].d / 2, ch: 'x' }); ev[x].d /= 2; k.splice(x + 1, 0, k[x] + (c.chance(.5) ? 1 : -1)); } }
        else if (ev.length > 3) { x = 1 + Math.floor(c.rnd() * (ev.length - 2)); ev[x - 1].d = ev[x].t + ev[x].d - ev[x - 1].t; ev.splice(x, 1); k.splice(x, 1); }
        return { ev: ev, k: k };
      }
      function put(t, d, p, soft, last) { d = Math.min(d, c.total - t); if (d <= 0) return; var g = d * (last ? Math.max(.9, o.gate || .92) : o.gate || .92), v = c.touch((o.v || .8) * (soft || 1), t); if (o.orn && !last && d >= .5 && c.chance(o.orn * (.5 + c.busy))) { var up = c.notes(p + 1, p + 4, t)[0]; if (up) { out.push({ t: t, d: .12, p: up, v: v * .85 }); t += .125; g -= .125; } } out.push({ t: t, d: g, p: p, v: v }); prev = p; }
      function say(m, t0, target) {
        var S, base = null;
        m.ev.forEach(function (e, i) {
          var t = t0 + e.t, strong = accent(t) > .7 || e.d >= 1.5 || (e.d >= .7 && c.chance(.35)), want, p, T; if (t >= c.total - .01) return; S = c.notes(lo, hi, t); T = c.tones(lo, hi, t, e.d >= 2);
          if (base === null) { p = near(T, prev === null ? target : target * .65 + prev * .35); base = S.indexOf(near(S, p)); }
          else { want = S[SL.clamp(base + m.k[i], 0, S.length - 1)]; p = strong ? near(T, want, m.k[i] - m.k[i - 1]) : want; if (p === prev && m.k[i] !== m.k[i - 1]) p = strong ? near(T.filter(function (q) { return q !== prev; }), want) : S[SL.clamp(S.indexOf(near(S, p)) + (m.k[i] > m.k[i - 1] ? 1 : -1), 0, S.length - 1)]; }
          if (p === null) p = prev; if (prev !== null && Math.abs(p - prev) > 9) p = near(T, prev + (p > prev ? 5 : -5)); put(t, e.d, p);
        });
      }
      function close(t0, final) {
        var ev = parse(c.byBusy(ends)).ev.filter(function (e) { return t0 + e.t < c.total - .3; }), last = ev[ev.length - 1], tl, T, goal, S, gi, sgn, ch; if (!last) return; tl = t0 + last.t; ch = c.chordAt(tl); T = c.tones(lo, hi, tl, true);
        if (final) { goal = T.filter(function (p) { return mod(p, 12) === c.key; }); if (!goal.length) goal = T.filter(function (p) { return mod(p, 12) === ch.root; }); } else goal = T.filter(function (p) { return mod(p, 12) !== c.key; });
        goal = near(goal.length ? goal : T, (prev === null ? (lo + hi) / 2 : prev) * .7 + (lo + hi) / 2 * .3 - 1); S = c.notes(lo, hi, tl); gi = S.indexOf(near(S, goal)); sgn = prev !== null && prev < goal - 2 ? -1 : 1;
        ev.forEach(function (e, i) { var left = ev.length - 1 - i, p; if (!left) p = goal; else { S = c.notes(lo, hi, t0 + e.t); p = S[SL.clamp(gi + sgn * left, 0, S.length - 1)]; if (left > 1 && Math.abs(e.t % 1) < .01) p = near(c.tones(lo, hi, t0 + e.t, true), p); if (prev !== null && Math.abs(p - prev) > 9) p = near(c.tones(lo, hi, t0 + e.t, true), (prev + goal) / 2); } put(t0 + e.t, e.d, p, left ? .95 : .9, !left); });
      }
      c.sections.forEach(function (s) {
        for (var a = s.t; a < s.end - .01; a += 4 * beats) {
          var stop = Math.min(s.end, a + 4 * beats), key = s.label + (a > s.t && c.variety > .65 ? '+' : ''), th = themes[key] || (themes[key] = theme(s.label)), n = Math.max(1, Math.ceil((stop - a) / U - .01)), u, L, again = seen[key] ? .35 : 0, m; seen[key] = 1;
          for (u = 0; u < n; u++) {
            L = u === n - 1 && n > 1 ? 'c' : th.plan[n === 4 ? u : u % 2 ? 1 : 0] || 'a';
            if (L === 'c' || (n === 1 && stop >= c.total - .01)) { m = stop - beats; if (a + u * U < m - .01) say(before(th.a, m - a - u * U), a + u * U, th.base); close(m, stop >= c.total - .01); }
            else { m = th[L]; if (L === 'a' && u > 0) m = vary(m, c.variety * .8); if (again) m = vary(m, c.variety * again * 2); say(m, a + u * U, th.base + th.arch * Math.sin(Math.PI * (u + .5) / n)); }
          }
        }
      });
      return out;
    };
    function before(m, t) { var ev = m.ev.filter(function (e) { return e.t < t - .01; }).map(function (e) { return { t: e.t, d: Math.min(e.d, t - e.t), ch: e.ch }; }); return { ev: ev, k: m.k.slice(0, ev.length) }; }

    /* A second voice under or over a melody that keeps to the chord. */
    c.shadow = function (lead, o) {
      var out = [], gap = c.pick([4, 4, 8]), low = c.pick([3, 5]); o = o || {}; lead.forEach(function (n) { if (n.d < (o.min || .4)) return; var T = c.tones(o.lo || 48, o.hi || 90, n.t).filter(function (p) { var g = o.above ? p - n.p : n.p - p; return g >= low && g <= 9; }), p = near(T, n.p + (o.above ? gap : -gap)); if (p !== null) out.push({ t: n.t, d: n.d, p: p, v: SL.clamp(n.v * (o.v || .75), .1, 1) }); }); return out;
    };
    /* Little answers in the places where a melody rests or holds. */
    c.answer = function (lead, o) {
      var out = [], L = lead.slice().sort(function (a, b) { return a.t - b.t; }), i, step = o.step || .5, k = [0].concat([1, 2, 3].map(function () { return c.pick([-1, 1, 1, 2]); })), g0, g1, t, S, p, j, n = 2 + Math.round(c.busy * 2);
      for (i = 0; i < L.length; i++) { g0 = Math.ceil((L[i].t + Math.min(L[i].d, 1)) / step) * step; g1 = i + 1 < L.length ? L[i + 1].t : c.total; if (g1 - g0 < step * n + .01) continue; t = g1 - step * n; if (t - g0 >= step) t -= step; p = near(c.tones(o.lo, o.hi, t, true), (o.lo + o.hi) / 2); j = 0;
        k.slice(0, n).reduce(function (sum, x) { sum += x; S = c.notes(o.lo, o.hi, t); var q = S[SL.clamp(S.indexOf(near(S, p)) + sum, 0, S.length - 1)]; if (j === 0 || j === n - 1) q = near(c.tones(o.lo, o.hi, t), q); out.push({ t: t, d: step * (o.gate || .9), p: q, v: c.touch(o.v || .6, t) }); t += step; j++; return sum; }, 0); }
      return out;
    };
    /* Sparse high notes from the chord, the same places in every phrase. */
    c.sparkle = function (o) {
      var spots = [], n = Math.max(1, Math.round((o.n || 6) * (.4 + 1.2 * c.busy))), span = 4 * beats, i, out = [], t0, grid = o.grid || .5, prev = null; for (i = 0; i < n; i++) spots.push([Math.floor(c.rnd() * span / grid) * grid, c.rnd()]);
      spots.sort(function (a, b) { return a[0] - b[0]; }); spots = spots.filter(function (s, i) { return !i || s[0] - spots[i - 1][0] >= grid; });
      for (t0 = 0; t0 < c.total - .01; t0 += span) spots.forEach(function (s) { var t = t0 + s[0], T, p; if (t >= c.total - .3 || (t0 && c.chance(c.variety * .3))) return; T = c.tones(o.lo, o.hi, t); p = near(T, prev === null ? o.lo + (o.hi - o.lo) * s[1] : prev * .5 + .5 * (o.lo + (o.hi - o.lo) * s[1])); prev = p; out.push({ t: t, d: Math.min(o.d || 1, c.total - t), p: p, v: c.touch((o.v || .55) * (.8 + .3 * s[1]), t) }); }); return out;
    };
    /* Root and fifth (or what intervals says) held for `bars` bars at a time. */
    c.drone = function (o) {
      var out = [], L = (o.bars || 4) * beats * c.pick([1, 1, .5]), t, set = (o.steps || [0]).slice(); if (c.chance(.3)) set.push(12); else if (c.chance(.3)) set = [set[0]];
      L = Math.max(beats, Math.min(L, Math.floor(18 * c.bpm / 60 / beats) * beats || beats));
      set.forEach(function (s) { var p = o.lo + mod(c.key - o.lo, 12) + s, last = null; for (t = 0; t < c.total - .01; t += L) c.chords.forEach(function (ch) {
        var a = Math.max(t, ch.t), e = Math.min(t + L, ch.t + ch.len, c.total), q = p; if (e - a < .01) return; if (!o.stubborn && ch.top.some(function (x) { return beside(x, p); })) q = near(c.tones(p - 7, p + 7, a, true), p);
        if (last && last.p === q && a > t + .01) last.d += e - a; else { last = { t: a, d: e - a, p: q, v: c.touch(o.v || .6, a) }; out.push(last); }
      }); }); return out;
    };

    /* ---- drums ---- */
    /* o.grooves: [{kick, snare, hat, ...}], one is picked. o.tops: a second list of rows, one is picked and added. o.alt: rows that replace the groove in every other bar when Variety is up.
       o.more: [{energy or busy: level it needs, rows...}] adds rows. o.less: rows left out when Energy is low. o.fills: [{rows...}] for phrase ends. */
    var HIT = { X: 1, x: .84, o: .62, g: .34 };
    c.drums = function (o) {
      var g = Object.assign({}, c.pick(o.grooves), o.tops ? c.pick(o.tops) : null), out = [], extra = [], fills = o.fills || [], altOn = o.alt && c.variety > .3 ? c.pick([].concat(o.alt)) : null, row;
      /* Small personal touches, different for every seed: a ghost snare, an extra soft kick. */
      if (o.touch !== false && g.snare && g.snare.length === 16 && c.chance(.6)) extra.push({ snare: dots(16, c.pick([7, 9, 15]), 'g') });
      if (o.touch !== false && g.kick && g.kick.length === 16 && onsets(g.kick) < 4 && c.chance(.55)) extra.push({ kick: dots(16) + '|' + dots(16, c.pick([3, 7, 10, 11, 14]), 'o') });
      function dots(n, at, ch) { var a = Array(n).fill('.'); if (ch) a[at] = ch; return a.join(''); }
      (o.more || []).forEach(function (m) { if ((m.energy || 0) <= c.energy && (m.busy || 0) <= c.busy) extra.push(m); });
      if (c.energy < .3) (o.less || []).forEach(function (r) { delete g[r]; });
      var fillBars = {}; c.sections.forEach(function (s) { for (var a = s.t; a < s.end; a += 4 * beats) { var b = Math.round(Math.min(s.end, a + 4 * beats) / beats) - 1; if (fills.length && (c.chance(.25 + c.variety) && c.variety > .08)) fillBars[b] = c.pick(fills); } });
      function add(row, text, bar, from, soft) { var bs = text.split('|'), s = bs[bar % bs.length].replace(/\s/g, ''), u = beats / s.length, i, h; for (i = 0; i < s.length; i++) { h = HIT[s[i]]; if (!h || i * u < from) continue; out.push({ t: bar * beats + i * u, d: .25, p: row, v: SL.clamp((h * (.8 + .26 * c.energy) + (h < .9 ? (c.rnd() - .5) * .08 : 0)) * (soft || 1), .08, 1) }); } }
      for (var bar = 0; bar < bars; bar++) {
        var f = fillBars[bar], cut = f ? f.from === undefined ? beats / 2 : f.from : beats, use = altOn && bar % 2 ? Object.assign({}, g, altOn) : g, start = out.length;
        for (row in use) add(row, use[row], bar, 0);
        extra.forEach(function (m) { for (row in m) if (row !== 'energy' && row !== 'busy') add(row, m[row], bar, 0); });
        if (f) { out = out.filter(function (n, i) { return i < start || n.t < bar * beats + cut - .01 || (f.keep && f.keep.indexOf(n.p) >= 0); }); for (row in f) if (row !== 'from' && row !== 'keep') add(row, f[row], bar, cut); }
        if (o.crash !== false && c.energy > .45 && (fillBars[bar - 1] || (bar === 0 && fillBars[bars - 1]))) out.push({ t: bar * beats, d: .25, p: o.crash || 'crash', v: .5 + .3 * c.energy });
      }
      var used = {}; return out.sort(function (a, b) { return a.t - b.t || b.v - a.v; }).filter(function (n) { var k = n.p + Math.round(n.t * 96); return used[k] ? false : (used[k] = 1); });
    };
    c.rows = function (list) { var a = [].slice.call(arguments, 1); return list.filter(function (n) { return a.indexOf(n.p) >= 0; }); };
    c.without = function (list) { var a = [].slice.call(arguments, 1); return list.filter(function (n) { return a.indexOf(n.p) < 0; }); };

    /* ---- parts ---- */
    /* o: ins, notes, role, name, vol, pan, tone, space, enter, need (energy it takes to join the band), set (instrument settings) */
    c.track = function (o) {
      var role = o.role || (isDrum(o.ins) ? 'drums' : 'extra'), s = c.space, base = o.space === undefined ? .25 : o.space, wet = SL.clamp(base * (s < .5 ? s * 2 : 1 + (s - .5) * 1.4) + Math.max(0, s - .5) * (role === 'bass' || role === 'drums' ? .15 : .35), 0, .85);
      if (!o.notes.length || (!c.force && (o.need || 0) > c.energy)) return null;
      var t = { id: o.id || c.part, name: o.name || c.part, role: role, instrument: o.ins, settings: o.set || {}, volume: +SL.clamp(LEVEL[role] * (o.vol || 1) * (TRIM[o.ins] || 1) * (1 - Math.max(0, wet - .4) * .6), 0, 1.5).toFixed(3), pan: o.pan || 0,
        tone: +SL.clamp((o.tone === undefined ? .82 : o.tone) + (c.bright - .5) * .55, .3, 1).toFixed(3), space: +wet.toFixed(3), enter: o.enter || 0, muted: false, notes: o.notes };
      c.tracks.push(t); return t;
    };
    if (o.loosen) { c.variety = 1; c.busy = SL.clamp(c.busy + (o.loosen % 2 ? .35 : -.35), 0, 1); c.loose = true; }
    c.on('style');
    return c;
  }

  /* ---- finishing: clean overlaps, no sour notes, few enough different notes to stay fast ---- */
  function finish(c, tracks, fixed) {
    var push = c.style.push || 0, lay = c.style.lay || {}, order = { bass: 0, drone: 0, chords: 1, pad: 1, lead: 2, arp: 3, extra: 4 }, done = (fixed || []).filter(function (t) { return !isDrum(t.instrument); }).map(function (t) { return t.notes; });
    tracks.forEach(function (t) {
      var last = {}; t.notes = t.notes.filter(function (n) { return n.t < c.total - .02 && n.p !== null && n.p !== undefined; }).sort(function (a, b) { return a.t - b.t; });
      if (!isDrum(t.instrument)) t.notes = t.notes.filter(function (n) { var l = last[n.p]; if (l && n.t - l.t < .05) return false; if (l && l.t + l.d > n.t) l.d = n.t - l.t; last[n.p] = n; return true; });
    });
    tracks.filter(function (t) { return !isDrum(t.instrument); }).sort(function (a, b) { return order[a.role] - order[b.role]; }).forEach(function (t) {
      if (order[t.role] >= 2) t.notes.forEach(function (n) {
        function rub(p) { var s = 0; done.forEach(function (list) { list.forEach(function (m) { var a = Math.max(m.t, n.t), b = Math.min(m.t + m.d, n.t + n.d); if (b - a > .2 && sour(m.p, p)) s += b - a; }); }); return s; }
        var now = rub(n.p), best = n.p, i, q, r, S; if (now < .4) return; S = c.notes(n.p - 5, n.p + 5, n.t);
        S.sort(function (a, b) { return Math.abs(a - n.p) - Math.abs(b - n.p); }); for (i = 0; i < S.length; i++) { q = S[i]; r = rub(q); if (r < now - .2) { now = r; best = q; if (r < .3) break; } } n.p = best;
      });
      done.push(t.notes);
    });
    tracks.forEach(function (t) {
      t.notes.forEach(function (n) { var s = n.t * 4, r = Math.round(s); if (push && Math.abs(s - r) < .02 && r % 2) n.t += push; if (lay[n.p]) n.t += lay[n.p]; if (n.t + n.d > c.total) n.d = c.total - n.t; n.t = +n.t.toFixed(4); n.d = +Math.max(.05, n.d).toFixed(4); n.v = +SL.clamp(n.v, .08, 1).toFixed(2); });
    });
    var level = 0; while (level < 4 && unique(tracks.concat(fixed || []), c.bpm) > 74) thin(tracks, level++, c.total);
    return tracks;
  }
  function unique(tracks, bpm) { var k = {}, n = 0; tracks.forEach(function (t) { if (SL.INSTRUMENTS[t.instrument]) t.notes.forEach(function (x) { var q = SL.noteKey(t, x, bpm).key; if (!k[q]) { k[q] = 1; n++; } }); }); return n; }
  function thin(tracks, level, total) {
    tracks.forEach(function (t) {
      if (isDrum(t.instrument) || !t.notes.length) return; var lo = 9, hi = 0, sum = 0, b;
      if (level === 0) { t.notes.forEach(function (n) { lo = Math.min(lo, n.v); hi = Math.max(hi, n.v); sum += n.v; }); b = Math.ceil(sum / t.notes.length * 4) / 4; t.notes.forEach(function (n) { n.v = +(b - .22 + .22 * (n.v - lo) / Math.max(.01, hi - lo)).toFixed(2); }); }
      else t.notes.forEach(function (n) { var set = level === 1 ? [.12, .22, .45, .7, .95, 1.4, 1.9, 2.8, 3.8, 5.8, 7.6, 11.5, 15.5] : level === 2 ? [.22, .45, .95, 1.9, 3.8, 7.6, 15.5] : [.4, 1.8, 7.6], i; for (i = set.length - 1; i > 0 && set[i] > n.d * 1.06; i--); n.d = +Math.min(set[i], total - n.t).toFixed(4); });
    });
  }
  SL.songNotes = unique;

  /* ---- public ---- */
  SL.compose = function (styleId, o) {
    var st = SL.STYLES[styleId], keep, own, c, tracks, g; o = o || {}; if (!st) throw new Error('No music style called "' + styleId + '"'); o = Object.assign({}, o);
    keep = o.keep || null; own = keep ? keep.tracks.filter(function (t) { return t.own; }).map(SL.clone) : [];
    /* New parts around hand made notes stay in the same key and scale. */
    if (own.some(function (t) { return !isDrum(t.instrument); })) { if (o.key === undefined) o.key = keep.key; if (!o.scale) o.scale = keep.scale; }
    c = context(st, Object.assign({}, o, { own: own })); st.compose(c);
    tracks = finish(c, c.tracks.filter(function (t) { return !own.some(function (x) { return x.id === t.id; }); }), own);
    if (keep) tracks.forEach(function (t) {
      var was = keep.tracks.find(function (x) { return x.id === t.id; }), ch = was && was.changed || [];
      ['volume', 'pan', 'muted', 'tone', 'space', 'enter', 'name'].forEach(function (k) { if (ch.indexOf(k) >= 0) t[k] = was[k]; });
      if (ch.indexOf('instrument') >= 0 && SL.INSTRUMENTS[was.instrument] && isDrum(was.instrument) === isDrum(t.instrument)) { t.instrument = was.instrument; t.settings = {}; }
      if (ch.indexOf('settings') >= 0 && was.instrument === t.instrument) t.settings = SL.clone(was.settings);
      if (ch.length) t.changed = ch.slice();
    });
    /* Hand made parts keep their place in the list. */
    own.forEach(function (t) { var at = keep.tracks.findIndex(function (x) { return x.id === t.id; }); tracks.splice(Math.min(at, tracks.length), 0, t); });
    g = { name: keep && keep.name && !(SL.STYLES[keep.style] && SL.STYLES[keep.style].name === keep.name) ? keep.name : st.name, style: st.id, seed: c.seed, sliders: c.sliders, bpm: c.bpm, bars: c.bars, beats: c.beats, key: c.key, scale: c.scale, swing: c.swing, chords: c.progression, roll: c.roll, tracks: tracks };
    if (keep) { g.id = keep.id; if (keep.volume !== undefined) g.volume = keep.volume; }
    return SL.cleanSong(g);
  };

  /* For songs written by hand: the chord that fits each bar best. */
  function listen(g) {
    return function (c) {
      var out = [], b; for (b = 0; b < g.bars; b++) {
        var w = {}, best = null, bs = -1, d; g.tracks.forEach(function (t) { if (!isDrum(t.instrument)) t.notes.forEach(function (n) { var a = Math.max(n.t, b * g.beats), e = Math.min(n.t + n.d, (b + 1) * g.beats); if (e > a) w[mod(n.p, 12)] = (w[mod(n.p, 12)] || 0) + (e - a) * (t.role === 'bass' ? 2 : 1); }); });
        for (d = 1; d <= 7; d++) { var ch = c.chord(String(d)), s = d === 1 ? .1 : 0; ch.pcs.forEach(function (x, i) { s += (w[x] || 0) * (i ? 1 : 1.3); }); if (s > bs) { bs = s; best = ch; } }
        out.push(Object.assign({}, best, { t: b * g.beats, len: g.beats }));
      } return out;
    };
  }
  /* A part for a track the style does not know, judged by its instrument. */
  function anyPart(c, t) {
    var grp = (SL.INSTRUMENTS[t.instrument] || {}).group || '', role = t.role, n = Array(c.beats + 1).join('x-'); c.on(t.id);
    if (isDrum(t.instrument)) return c.drums({ grooves: [{ kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }, { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'xoxoxoxoxoxoxoxo' }, { kick: 'x..x..x.....x...', snare: '....x.......x..g', shaker: 'x.x.x.x.x.x.x.x.' }], fills: [{ snare: '........o.xoxxXX' }] });
    if (role === 'bass' || grp === 'Bass') return c.bass({ pats: ['r-------', 'r---r-f-', 'r-r-f-o-', 'rrrorrfa'] });
    if (role === 'pad' || role === 'chords' || role === 'drone' || /Pads|Drones/.test(grp)) return c.hold(c.voice({ lo: 48, hi: 69, n: 3 }));
    return c.melody({ lo: 64, hi: 84, cells: [n.replace(/x-x-/g, 'x---'), n.replace('x-x-', 'x---'), n, n.replace('x-', 'xx')], ends: [n.slice(0, -4) + '..'] });
  }
  SL.recomposeTrack = function (song, trackId, seed) {
    var t = song.tracks.find(function (x) { return x.id === trackId; }), st = SL.STYLES[song.style], i, c, out, others, before; if (!t) throw new Error('No track called "' + trackId + '"');
    others = song.tracks.filter(function (x) { return x !== t; }); before = JSON.stringify(t.notes.map(function (n) { return [n.t, n.p]; }));
    for (i = 0; i < 8; i++) {
      var over = {}, o; over[trackId] = (seed | 0) + i * 7919; o = { seed: song.seed, sliders: song.sliders, key: song.key, scale: song.scale, bars: song.bars, bpm: song.bpm, swing: song.swing, roll: song.roll || 0, over: over, force: true, loosen: i > 3 ? i : 0 };
      if (!st) o.harmony = listen(song);
      c = context(st || { bars: song.bars, beats: song.beats, bpm: song.bpm, key: song.key, scale: song.scale }, o); out = null;
      if (st) { st.compose(c); out = c.tracks.find(function (x) { return x.id === trackId; }); }
      out = { id: t.id, role: (out || t).role || 'extra', instrument: t.instrument, settings: t.settings, notes: out && isDrum(out.instrument) === isDrum(t.instrument) ? out.notes : anyPart(c, t) };
      out = finish(c, [out], SL.clone(others))[0].notes; if (JSON.stringify(out.map(function (n) { return [n.t, n.p]; })) !== before) break;
    }
    return out.map(function (n) { return { t: n.t, d: n.d, p: n.p, v: n.v }; });
  };
});
