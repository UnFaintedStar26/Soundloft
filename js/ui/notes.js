/* The note grid: a piano roll for tunes and a drum grid for kits. music.js owns the song, this file owns the black stage.
   ui.noteGrid({song(), track(), edit(label, fn), hear(note), seek(beat), start(), beat(), say(text)}) gives {el, refresh(), frame(), fit()} */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, EPS = 1e-4;
  ui.ICONS.box = '<path d="M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8" />';
  var RULER = 28, LOUD = 58, RED = '#e0362e', SNAPS = [[1, '1/4', 'Notes line up with whole beats'], [.5, '1/8', 'Notes line up with half beats'], [.25, '1/16', 'Notes line up with quarter beats'], [1 / 3, 'Triplet', 'Three notes share each beat']];
  var TOOLS = [['draw', 'Draw', 'Tap an empty spot to add a note. Tap a note to pick it, drag it to move it, drag its end to change its length'], ['pick', 'Pick', 'Tap notes to pick them. Drag an empty spot to move around the grid'], ['box', 'Box', 'Drag a box around several notes to pick them all'], ['erase', 'Erase', 'Tap or rub notes to remove them']];
  var clip = null;                                  // copied notes: {drums, span in bars, notes}

  function round(v) { return Math.round(v * 1e6) / 1e6; }
  function whole(v, s) { return round(Math.round(v / s) * s); }
  function box(x, l, t, w, hh, r) { r = Math.max(0, Math.min(r, w / 2, hh / 2)); x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + hh, r); x.arcTo(l + w, t + hh, l, t + hh, r); x.arcTo(l, t + hh, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }

  ui.noteGrid = function (o) {
    var tool = 'draw', snap = .25, inScale = true, follow = true, away = false, len = .5, vel = .8, sel = [], cur = { t: 0, r: 60 }, bar = 0, keys = false;
    var v = { x: 0, top: 84, ppb: 60, row: 18 }, shape = '', drag = null, fingers = {}, pinch = null, W = 0, H = 0, lastKey = null;

    /* ---- the song as rows and beats ---- */
    function rows() { var t = o.track(); return t ? SL.INSTRUMENTS[t.instrument].rows || null : null; }
    function total() { var g = o.song(); return g ? g.bars * g.beats : 16; }
    function beats() { var g = o.song(); return g ? g.beats : 4; }
    function rowOf(p) { var k = rows(); return k ? k.findIndex(function (r) { return r.id === p; }) : p; }
    function pitch(r) { var k = rows(); return k ? k[SL.clamp(r, 0, k.length - 1)].id : SL.clamp(r, 12, 115); }
    function name(r) { var k = rows(); return k ? k[SL.clamp(r, 0, k.length - 1)].name : SL.noteName(r); }
    function fits(p) { var g = o.song(); return typeof p !== 'number' || !g || SL.SCALES[g.scale].steps.indexOf((((p - g.key) % 12) + 12) % 12) >= 0; }
    function near(p, dir) { var i; if (!inScale || typeof p !== 'number') return p; for (i = 0; i < 7; i++) { if (dir !== 1 && fits(p - i)) return p - i; if (dir !== -1 && fits(p + i)) return p + i; } return p; }
    function when(t) { var b = beats(), n = Math.floor(t / b + EPS); return 'bar ' + (n + 1) + ', beat ' + String(+(t - n * b + 1).toFixed(2)); }
    function at(n) { return drag && drag.map && drag.map.get(n) || n; }
    function side() { return rows() ? 92 : 58; }
    function gw() { return Math.max(1, W - side()); }
    function gh() { return Math.max(1, H - RULER - LOUD); }
    function X(t) { return side() + (t - v.x) * v.ppb; }
    function Y(r) { return RULER + (v.top - r) * v.row; }
    function T(x) { return (x - side()) / v.ppb + v.x; }
    function R(y) { return Math.ceil(v.top - (y - RULER) / v.row); }
    function wide(n) { return rows() ? Math.max(9, Math.min(.25, snap) * v.ppb - 2) : Math.max(5, n.d * v.ppb - 1); }
    function clampView() {
      var k = rows(), see;
      v.ppb = SL.clamp(v.ppb, Math.min(24, gw() / total()), 320); v.x = SL.clamp(v.x, 0, Math.max(0, total() - gw() / v.ppb));
      if (k) { v.row = gh() / k.length; v.top = k.length - 1; return; }
      v.row = SL.clamp(v.row, 9, 36); see = gh() / v.row; v.top = SL.clamp(v.top, 11 + see, 115);
    }
    function fit(all) {
      var t = o.track(), lo = 127, hi = 0; if (!W || !t) return;
      v.ppb = all ? gw() / total() : Math.max(gw() / total(), W < 560 ? 40 : 58); if (all) v.x = 0;
      if (!rows()) { t.notes.forEach(function (n) { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); }); if (hi < lo) { lo = 57; hi = 72; } v.row = SL.clamp(gh() / (hi - lo + 5), W < 560 ? 15 : 10, 24); v.top = (hi + lo) / 2 + gh() / v.row / 2 - .5; }
      clampView(); redraw();
    }
    function zoom(f, x) { var a = x === undefined ? side() + gw() / 2 : x, t = T(a), c = v.top - gh() / v.row / 2; v.ppb *= f; if (!rows()) { v.row *= Math.sqrt(f); v.row = SL.clamp(v.row, 9, 36); v.top = c + gh() / v.row / 2; } v.ppb = SL.clamp(v.ppb, Math.min(24, gw() / total()), 320); v.x = t - (a - side()) / v.ppb; clampView(); redraw(); }

    /* ---- drawing. The base canvas is only drawn when something changed, the top one holds the playhead ---- */
    function drawNote(x, n, on) {
      var r = rowOf(n.p), l = X(n.t), t = Y(r) + 1, w = wide(n), hh = v.row - 2; if (r < 0 || l > W || l + w < side() || t > H - LOUD || t + hh < RULER) return;
      box(x, l + .5, t, w, hh, rows() ? 4 : 3); x.fillStyle = on ? '#fff' : 'rgba(255,255,255,' + (.42 + n.v * .5).toFixed(2) + ')'; x.fill();
      if (on) { x.lineWidth = 2.5; x.strokeStyle = RED; x.stroke(); if (!rows()) { x.fillStyle = RED; x.fillRect(l + w - Math.min(7, w * .4), t, Math.min(7, w * .4), hh); } }
    }
    var base = ui.canvas(function (x, w, hh) {
      if (W !== w || H !== hh) { var first = !W; W = w; H = hh; if (first || shape === '') fit(); clampView(); }
      var g = o.song(), t = o.track(), k = rows(), S0 = side(), b, i, r, y, step, n, lo, hi, end = H - LOUD; x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, w, hh); if (!g || !t) return;
      var bb = beats(), tot = total();
      x.save(); x.beginPath(); x.rect(S0, RULER, w - S0, end - RULER); x.clip();
      lo = Math.floor(v.top - gh() / v.row); hi = Math.ceil(v.top) + 1;
      for (r = lo; r <= hi; r++) { y = Y(r); if (k) { x.fillStyle = r % 2 ? '#141414' : '#1b1b1b'; x.fillRect(S0, y, w, v.row); } else { x.fillStyle = (r - g.key) % 12 === 0 ? '#2b2b2b' : fits(r) ? '#1b1b1b' : '#0c0c0c'; x.fillRect(S0, y, w, v.row); x.fillStyle = '#000'; x.fillRect(S0, y + v.row - .5, w, .5); } }
      x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(X(bar * bb), RULER, bb * v.ppb, gh());
      step = snap * v.ppb < 7 ? (v.ppb < 7 ? bb : 1) : snap;
      for (i = Math.max(0, Math.floor(v.x / step)); i * step <= Math.min(tot, v.x + w / v.ppb) + EPS; i++) { b = i * step; n = Math.abs(b / bb - Math.round(b / bb)) < EPS ? 2 : Math.abs(b - Math.round(b)) < EPS ? 1 : 0; x.fillStyle = ['#262626', '#393939', '#777'][n]; x.fillRect(Math.round(X(b)) - (n > 1 ? .5 : 0), RULER, 1, gh()); }
      g.tracks.forEach(function (q) { if (q === t || !!SL.INSTRUMENTS[q.instrument].rows !== !!k || q.muted) return; x.fillStyle = 'rgba(255,255,255,.13)'; q.notes.forEach(function (n) { if (n.t >= tot) return; var r = rowOf(n.p), l = X(n.t), ww = wide(n); if (r < lo || r > hi || l > w || l + ww < S0) return; x.fillRect(l + .5, Y(r) + v.row * .3, ww, v.row * .4); }); });
      t.notes.forEach(function (n) { if (sel.indexOf(n) < 0 && !(drag && drag.gone && drag.gone.has(n))) { x.globalAlpha = n.t >= tot ? .3 : 1; drawNote(x, at(n), false); } }); x.globalAlpha = 1;
      sel.forEach(function (n) { if (!(drag && drag.gone && drag.gone.has(n))) drawNote(x, at(n), true); }); if (drag && drag.fresh) drag.fresh.forEach(function (n) { drawNote(x, n, true); });
      if (keys && !sel.length) { x.lineWidth = 2; x.strokeStyle = RED; x.strokeRect(X(cur.t) + 1, Y(cur.r) + 1, Math.max(8, snap * v.ppb) - 2, v.row - 2); }
      if (tot * v.ppb < gw()) { x.fillStyle = '#0b0b0b'; x.fillRect(X(tot) + 1, RULER, w, gh()); }
      if (drag && drag.rect) { x.fillStyle = 'rgba(255,255,255,.1)'; x.strokeStyle = '#fff'; x.lineWidth = 1.5; var q = drag.rect; x.fillRect(q[0], q[1], q[2], q[3]); x.strokeRect(q[0], q[1], q[2], q[3]); }
      x.restore();
      /* loudness bars */
      x.save(); x.beginPath(); x.rect(S0, end, w - S0, LOUD); x.clip(); x.fillStyle = '#111'; x.fillRect(S0, end, w, LOUD);
      for (i = Math.floor(v.x / bb); i * bb <= tot; i++) { x.fillStyle = '#333'; x.fillRect(Math.round(X(i * bb)), end, 1, LOUD); }
      t.notes.concat(drag && drag.fresh || []).forEach(function (n) { if (drag && drag.gone && drag.gone.has(n)) return; var q = at(n), l = X(q.t), a = q.v * (LOUD - 14), on = sel.indexOf(n) >= 0; if (l < S0 - 8 || l > w || q.t >= tot) return; x.fillStyle = on ? RED : 'rgba(255,255,255,.75)'; x.fillRect(l + 1, end + LOUD - 4 - a, 2.5, a); x.fillRect(l + 1, end + LOUD - 4 - a, 8, 3.5); });
      x.restore(); x.fillStyle = '#333'; x.fillRect(0, end, w, 1);
      /* bar numbers */
      x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, w, RULER); x.textBaseline = 'middle'; x.textAlign = 'left'; x.save(); x.beginPath(); x.rect(S0, 0, w - S0, RULER); x.clip();
      x.fillStyle = '#383838'; x.fillRect(X(bar * bb), 0, bb * v.ppb, RULER);
      for (i = Math.floor(v.x / bb); i < g.bars; i++) { x.fillStyle = '#777'; x.fillRect(Math.round(X(i * bb)), 0, 1, RULER); x.fillStyle = '#fff'; x.font = '600 14px Inter, sans-serif'; if (bb * v.ppb > 24 || i % 4 === 0) x.fillText(i + 1, X(i * bb) + 7, RULER / 2 + 1); if (v.ppb > 44) for (r = 1; r < bb; r++) { x.fillStyle = '#a9a9a6'; x.font = '500 13px Inter, sans-serif'; x.fillText((i + 1) + '.' + (r + 1), X(i * bb + r) + 5, RULER / 2 + 1); } }
      x.restore();
      /* keys or drum names */
      x.save(); x.beginPath(); x.rect(0, RULER, S0, end - RULER); x.clip(); x.fillStyle = '#1a1a1a'; x.fillRect(0, RULER, S0, gh());
      for (r = lo; r <= hi; r++) {
        y = Y(r); if (k) { if (!k[r]) continue; x.fillStyle = '#e4e4e2'; x.font = '500 14px Inter, sans-serif'; x.fillText(k[r].name, 10, y + v.row / 2 + 1); x.fillStyle = '#0b0b0b'; x.fillRect(0, y + v.row - 1, S0, 1); continue; }
        i = [1, 3, 6, 8, 10].indexOf(((r % 12) + 12) % 12) >= 0; x.fillStyle = '#e9e9e7'; x.fillRect(0, y, S0 - 2, v.row); if (i) { x.fillStyle = '#0b0b0b'; x.fillRect(0, y, S0 * .56, v.row); x.fillStyle = '#b5b5b2'; x.fillRect(S0 * .56, y + v.row / 2 - .5, S0, 1); } else if (r % 12 === 0 || r % 12 === 5) { x.fillStyle = '#b5b5b2'; x.fillRect(0, y + v.row - .75, S0 - 2, 1); }
        n = (((r - g.key) % 12) + 12) % 12 === 0; if (n) { x.fillStyle = '#5f5f5d'; x.fillRect(S0 - 6, y + 1, 4, v.row - 2); }
        if (!i && (r % 12 === 0 || n || v.row >= 17)) { x.fillStyle = r % 12 === 0 || n ? '#0b0b0b' : '#6d6d6a'; x.font = (r % 12 === 0 || n ? '600 ' : '500 ') + '13px Inter, sans-serif'; x.textAlign = 'right'; x.fillText(SL.noteName(r), S0 - 9, y + v.row / 2 + 1); x.textAlign = 'left'; }
      }
      x.restore(); x.fillStyle = '#111'; x.fillRect(0, end + 1, S0, LOUD); x.fillStyle = '#d6d6d4'; x.font = '500 13px Inter, sans-serif'; x.fillText(k ? 'Loudness' : 'Loud', 10, end + LOUD / 2);
      x.fillStyle = '#444'; x.fillRect(S0 - 1, 0, 1, hh);
    });
    /* Beats as heard to beats as drawn: takes the swing back out. */
    function straight(t) { var g = o.song(), b = Math.floor(t), f = t - b, q = .5 + (g.swing || 0) * .33; return b + (f < q ? f / q * .5 : .5 + (f - q) / (1 - q) * .5); }
    var over = ui.canvas(function (x) {
      var g = o.song(), t = o.track(), b = o.beat(), k = rows(), l, i, n; if (!g || !t || !W) return; var live = b !== null; b = live ? straight(b) : o.start(); l = X(b);
      if (live) { x.save(); x.beginPath(); x.rect(side(), RULER, W, gh()); x.clip(); x.fillStyle = RED; for (i = 0; i < t.notes.length; i++) { n = at(t.notes[i]); if (n.t <= b && n.t + (k ? .2 : n.d) > b && n.t < total()) { var r = rowOf(n.p); box(x, X(n.t) + .5, Y(r) + 1, wide(n), v.row - 2, k ? 4 : 3); x.fill(); } } x.restore(); }
      if (l < side() - 1 || l > W) return; x.fillStyle = live ? RED : '#a9a9a6'; if (live) x.fillRect(l - 1, RULER, 2, H - RULER); x.beginPath(); x.moveTo(l - 7, RULER - 11); x.lineTo(l + 7, RULER - 11); x.lineTo(l, RULER); x.fill();
    });
    /* the whole song in one strip */
    var mini = ui.canvas(function (x, w, hh) {
      var g = o.song(), t = o.track(), k = rows(), lo = 127, hi = 0, tot = total(), r, y; x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, w, hh); if (!g || !t) return;
      for (r = 0; r <= g.bars; r++) { x.fillStyle = '#3a3a3a'; x.fillRect(Math.round(r / g.bars * w), 0, 1, hh); }
      g.tracks.forEach(function (q) { if (!SL.INSTRUMENTS[q.instrument].rows) q.notes.forEach(function (n) { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); }); }); if (k) { lo = 0; hi = k.length - 1; } if (hi < lo) { lo = 48; hi = 72; } lo -= 1; hi += 1;
      g.tracks.slice().sort(function (a, b) { return (a === t) - (b === t); }).forEach(function (q) { if (!!SL.INSTRUMENTS[q.instrument].rows !== !!k) return; x.fillStyle = q === t ? '#fff' : '#5a5a58'; q.notes.forEach(function (n) { if (n.t >= tot) return; y = (hi - rowOf(n.p)) / (hi - lo + 1) * (hh - 6) + 3; x.fillRect(n.t / tot * w, y, Math.max(2, (k ? .15 : n.d) / tot * w - 1), 2); }); });
      var l = v.x / tot * w, ww = Math.min(w, gw() / v.ppb / tot * w); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, l, hh); x.fillRect(l + ww, 0, w, hh); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(l + 1, 1, ww - 2, hh - 2);
    });
    function redraw() { base.redraw(); over.redraw(); mini.redraw(); }

    /* ---- changing notes. A drag only shows a preview; letting go makes one change, so one drag is one undo step ---- */
    function edit(label, fn) { o.edit(label, fn); paintTools(); redraw(); }
    function pick(list, say) { sel = list; if (list.length) { bar = Math.floor(Math.min.apply(null, list.map(function (n) { return n.t; })) / beats() + EPS); vel = list[0].v; if (!rows()) len = list[0].d; } paintTools(); redraw(); if (say !== false) o.say(list.length === 1 ? name(rowOf(list[0].p)) + ', ' + when(list[0].t) + ' picked' : list.length + ' notes picked'); }
    function found(px, py, touch) {
      var t = o.track(), i, n, r, l, w, best = null, bd = touch && tool !== 'draw' ? 11 : 1, d, end;
      for (i = t.notes.length - 1; i >= 0; i--) {
        n = t.notes[i]; if (n.t >= total()) continue; r = rowOf(n.p); if (r < 0) continue; l = X(n.t); w = wide(n); var on = sel.indexOf(n) >= 0; end = rows() ? 0 : Math.min(touch ? 14 : 9, w * .4);
        d = Math.max(l - px, px - (l + w + (on && !rows() ? (touch ? 14 : 5) : 0)), Y(r) - py, py - (Y(r) + v.row), 0); if (on) d -= .5;
        if (d < bd) { bd = d; best = { n: n, end: !rows() && px > l + w - end }; }
      }
      return best;
    }
    function add(t, p, d) { var n = { t: round(t), d: round(d || len), p: p, v: vel }; edit('Add note', function (tr) { tr.notes.push(n); }); pick([n], false); o.hear(n); o.say('Added ' + name(rowOf(p)) + ', ' + when(t)); return n; }
    function change(label, fn) { if (!sel.length) return; edit(label, function () { sel.forEach(fn); }); }
    function shift(dt, dr) {
      if (!sel.length) return; var lo = Math.min.apply(null, sel.map(function (n) { return n.t; })), hi = Math.max.apply(null, sel.map(function (n) { return n.t; })); dt = SL.clamp(dt, -lo, Math.max(0, total() - .05 - hi)); if (dt && Math.abs(dt) < EPS) dt = 0;
      change(dr ? 'Move notes up or down' : 'Move notes', function (n) { n.t = round(n.t + dt); if (dr) n.p = move(n.p, dr); }); bar = Math.floor((lo + dt) / beats() + EPS); show(sel[0]); if (dr) o.hear(sel[0]); o.say(name(rowOf(sel[0].p)) + ', ' + when(sel[0].t));
    }
    /* One row up or down. With the scale switch on, one step means the next note of the scale. */
    function move(p, dr) { if (rows()) return pitch(rowOf(p) + dr); if (inScale && Math.abs(dr) === 1) return SL.clamp(near(p + dr, dr), 12, 115); return SL.clamp(near(p + dr), 12, 115); }
    function show(n) { var a = X(n.t), y = Y(rowOf(n.p)); if (a < side() || a > W - 20) v.x = n.t - gw() / v.ppb / 3; if (!rows() && (y < RULER || y + v.row > H - LOUD)) v.top = rowOf(n.p) + gh() / v.row / 2; clampView(); redraw(); }
    function stretch(d) { change('Note length', function (n) { n.d = round(SL.clamp(n.d + d, Math.min(snap, n.d, .25), total() - n.t)); }); if (sel[0]) { len = sel[0].d; o.say('Length ' + +len.toFixed(2) + ' beats'); } }
    function erase() { var s = sel; if (!s.length) return; edit(s.length > 1 ? 'Remove notes' : 'Remove note', function (t) { t.notes = t.notes.filter(function (n) { return s.indexOf(n) < 0; }); }); cur = { t: s[0].t, r: rowOf(s[0].p) }; pick([], false); o.say('Removed'); }
    function copy() { if (!sel.length) return; var b = beats(), a = Math.floor(Math.min.apply(null, sel.map(function (n) { return n.t; })) / b + EPS), z = Math.max.apply(null, sel.map(function (n) { return n.t; })); clip = { drums: !!rows(), from: a, span: Math.floor(z / b + EPS) - a + 1, beats: b, notes: sel.map(function (n) { return { t: n.t - a * b, d: n.d, p: n.p, v: n.v }; }) }; paintTools(); o.say('Copied ' + sel.length); ui.toast(sel.length === 1 ? 'Copied 1 note' : 'Copied ' + sel.length + ' notes'); }
    function paste() {
      if (!clip) return; if (clip.drums !== !!rows()) { ui.toast(clip.drums ? 'Drum hits only fit in a drum part' : 'These notes do not fit in a drum part'); return; }
      var b = beats(), to = sel.length ? bar + clip.span : bar, l; if (to * b >= total()) { ui.toast('No room after this bar. Add more bars first'); return; }
      l = clip.notes.map(function (n) { return { t: round(n.t + to * b), d: n.d, p: n.p, v: n.v }; }).filter(function (n) { return n.t < total() - EPS; }); edit('Paste notes', function (t) { t.notes = t.notes.concat(l); }); pick(l); bar = to; if (l[0]) show(l[0]);
    }
    function twice() { var b = beats(), a = bar * b, l; if ((bar + 1) * b >= total()) { ui.toast('This is the last bar. Add more bars first'); return; } edit('Duplicate bar', function (t) { l = t.notes.filter(function (n) { return n.t >= a - EPS && n.t < a + b - EPS; }).map(function (n) { return { t: round(n.t + b), d: n.d, p: n.p, v: n.v }; }); t.notes = t.notes.filter(function (n) { return n.t < a + b - EPS || n.t >= a + 2 * b - EPS; }).concat(l); }); bar++; pick(l); show({ t: bar * b, p: l[0] ? l[0].p : pitch(cur.r) }); }

    /* ---- fingers and mouse ---- */
    function start(e, px, py) {
      var touch = e.pointerType === 'touch', x = T(px), r = R(py), k = rows(), f, n, p; drag = { px: px, py: py, touch: touch, moved: false, kind: '' };
      if (py < RULER) { drag.kind = 'seek'; seek(px); return; }
      if (py > H - LOUD) { if (px > side()) { drag.kind = 'loud'; drag.map = new Map(); loud(px, py, px); } return; }
      if (px < side()) { drag.kind = 'keys'; keysAt(py); return; }
      f = found(px, py, touch); bar = SL.clamp(Math.floor(x / beats()), 0, Math.ceil(total() / beats()) - 1); cur = { t: Math.min(total() - snap, Math.max(0, Math.floor(x / snap + EPS) * snap)), r: k ? SL.clamp(r, 0, k.length - 1) : r };
      if (tool === 'erase') { drag.kind = 'erase'; drag.gone = new Set(); if (f) drag.gone.add(f.n); }
      else if (tool === 'box' || (e.shiftKey && !f)) { drag.kind = 'box'; drag.rect = [px, py, 0, 0]; drag.was = e.shiftKey ? sel.slice() : []; }
      else if (f) { if (e.shiftKey || e.ctrlKey || e.metaKey) { drag.kind = 'none'; pick(sel.indexOf(f.n) < 0 ? sel.concat(f.n) : sel.filter(function (n) { return n !== f.n; })); return; } drag.fine = sel.indexOf(f.n) >= 0 && sel.length > 1; if (!drag.fine) pick([f.n]); drag.kind = f.end ? 'end' : 'move'; drag.n = f.n; drag.map = new Map(); drag.p = f.n.p; if (!touch) o.hear(f.n); }
      else if (tool === 'pick') { drag.kind = 'pan'; drag.v = { x: v.x, top: v.top }; }
      else if (x >= 0 && x < total()) { p = k ? pitch(cur.r) : near(cur.r); n = { t: round(cur.t), d: Math.min(k ? .25 : len, total() - cur.t), p: p, v: vel }; sel = []; drag.kind = 'add'; drag.fresh = [n]; drag.p = p; if (!touch) o.hear(n); }
      base.redraw(); over.redraw();
    }
    function go(px, py) {
      var d = drag, dx = px - d.px, dy = py - d.py, k = rows(), dt, dr, f, n, a, b, i, last; if (!d.moved && Math.hypot(dx, dy) < (d.touch ? 7 : 3)) return; last = d.at || [d.px, d.py]; d.moved = true; d.at = [px, py];
      if (d.kind === 'seek') seek(px); else if (d.kind === 'loud') loud(px, py, last[0]); else if (d.kind === 'keys') keysAt(py);
      else if (d.kind === 'pan') { v.x = d.v.x - dx / v.ppb; if (!k) v.top = d.v.top + dy / v.row; away = true; clampView(); redraw(); return; }
      else if (d.kind === 'erase') { for (i = 0; i <= 8; i++) { f = found(last[0] + (px - last[0]) * i / 8, last[1] + (py - last[1]) * i / 8, false); if (f) d.gone.add(f.n); } }
      else if (d.kind === 'box') { a = Math.max(side(), px); b = SL.clamp(py, RULER, H - LOUD); d.rect = [Math.min(a, d.px), Math.min(b, d.py), Math.abs(a - d.px), Math.abs(b - d.py)]; sel = d.was.concat(o.track().notes.filter(function (n) { var q = d.rect, y = Y(rowOf(n.p)), l = X(n.t); return d.was.indexOf(n) < 0 && n.t < total() && l < q[0] + q[2] && l + wide(n) > q[0] && y < q[1] + q[3] && y + v.row > q[1]; })); }
      else if (d.kind === 'move') {
        dt = whole(d.n.t + dx / v.ppb, snap) - d.n.t; if (Math.abs(dx) < snap * v.ppb / 2) dt = 0; dr = -Math.round(dy / v.row); if (!k && dr && inScale) dr = near(d.n.p + dr) - d.n.p;
        a = Math.min.apply(null, sel.map(function (n) { return n.t; })); b = Math.max.apply(null, sel.map(function (n) { return n.t; })); dt = SL.clamp(dt, -a, Math.max(0, total() - Math.min(snap, .25) - b));
        sel.forEach(function (n) { d.map.set(n, { t: round(n.t + dt), d: n.d, v: n.v, p: k ? pitch(rowOf(n.p) + dr) : dr ? near(SL.clamp(n.p + dr, 12, 115)) : n.p }); }); n = d.map.get(d.n); if (n.p !== d.p) { d.p = n.p; o.hear(n, true); }
      } else if (d.kind === 'end') { a = Math.max(whole(d.n.t + d.n.d + dx / v.ppb, snap), d.n.t + Math.min(snap, .25)) - d.n.t - d.n.d; sel.forEach(function (n) { d.map.set(n, { t: n.t, p: n.p, v: n.v, d: round(SL.clamp(n.d + a, Math.min(.125, n.d), total() - n.t)) }); }); }
      else if (d.kind === 'add') {
        if (k) { a = Math.floor(T(px) / snap + EPS) * snap; for (b = Math.min(a, d.fresh[0].t); b <= Math.max(a, d.fresh[0].t) + EPS; b += snap) { b = round(b); if (b >= 0 && b < total() - EPS && !d.fresh.concat(o.track().notes).some(function (n) { return n.p === d.p && Math.abs(n.t - b) < EPS; })) d.fresh.push({ t: b, d: .25, p: d.p, v: vel }); } }
        else { n = d.fresh[0]; if (Math.abs(dx) > 5) n.d = round(SL.clamp((Math.floor(T(px) / snap + EPS) + 1) * snap - n.t, snap, total() - n.t)); a = near(R(py)); if (Math.abs(dy) > v.row * .6 && a !== n.p && Math.abs(dx) < snap * v.ppb) { n.p = a; o.hear(n, true); } }
      }
      base.redraw(); over.redraw();
    }
    function done(ok) {
      var d = drag, m = d && d.map, l; drag = null; if (!d) return; if (!ok) { redraw(); return; }
      if (d.kind === 'add') { l = d.fresh; edit(l.length > 1 ? 'Add hits' : 'Add note', function (t) { t.notes = t.notes.concat(l); }); if (!rows()) len = l[0].d; pick(rows() ? [l[0]] : l, false); if (d.touch) o.hear(l[0]); o.say('Added ' + name(rowOf(l[0].p)) + ', ' + when(l[0].t)); }
      else if (d.kind === 'move' || d.kind === 'end' || d.kind === 'loud') { if (m.size && (d.moved || d.kind === 'loud')) { edit({ move: 'Move notes', end: 'Note length', loud: 'Note loudness' }[d.kind], function () { m.forEach(function (q, n) { n.t = q.t; n.d = q.d; n.p = q.p; n.v = q.v; }); }); if (d.kind === 'end') len = d.n.d; if (d.kind !== 'loud') pick(sel); else paintTools(); } else if (d.touch && d.n) o.hear(d.n); if (d.fine && !d.moved) pick([d.n]); }
      else if (d.kind === 'erase' && d.gone.size) { edit(d.gone.size > 1 ? 'Erase notes' : 'Erase note', function (t) { t.notes = t.notes.filter(function (n) { return !d.gone.has(n); }); }); sel = sel.filter(function (n) { return !d.gone.has(n); }); paintTools(); o.say(d.gone.size + ' removed'); }
      else if (d.kind === 'box') { if (!d.moved) { var f = found(d.px, d.py, d.touch); pick(f ? [f.n] : []); } else pick(sel); }
      else if (d.kind === 'pan' && !d.moved) pick([], false);
      redraw();
    }
    function seek(px) { o.seek(SL.clamp(Math.round(T(px)), 0, total() - 1)); bar = Math.floor(SL.clamp(T(px), 0, total() - EPS) / beats()); redraw(); }
    function keysAt(py) { var r = R(py), k = rows(); if (k) r = SL.clamp(r, 0, k.length - 1); if (lastKey === r && drag.at) return; lastKey = r; o.hear({ t: 0, d: .5, p: pitch(r), v: vel }); cur.r = r; o.say(name(r)); }
    /* Drag across the bars at the bottom. With notes picked, only those change. */
    function loud(px, py, from) { var a = Math.min(px, from) - 9, b = Math.max(px, from) + 9, val = SL.clamp((H - 4 - py) / (LOUD - 14), .05, 1); val = Math.round(val * 100) / 100; o.track().notes.forEach(function (n) { var l = X(n.t) + 3; if (l >= a && l <= b && (!sel.length || sel.indexOf(n) >= 0)) drag.map.set(n, { t: n.t, d: n.d, p: n.p, v: val }); }); if (drag.map.size) vel = val; base.redraw(); }

    var view = h('div.mu-view', { tabindex: '0', role: 'application', 'aria-label': 'Note grid' }, base.el, over.el), strip = h('div.mu-mini', { tabindex: '0', role: 'slider', 'aria-label': 'Where you are in the song', 'aria-valuemin': '0', 'aria-valuemax': '100', tip: 'The whole song. Drag the white frame to move around' }, mini.el);
    function spot(e) { var b = view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
    view.addEventListener('pointerdown', function (e) {
      if (e.button || !o.track()) return; var p = spot(e), ids; if (e.isPrimary) { done(false); fingers = {}; pinch = null; } fingers[e.pointerId] = p; ids = Object.keys(fingers); keys = false; view.focus({ preventScroll: true });
      if (ids.length === 2) { done(false); var a = fingers[ids[0]], b = fingers[ids[1]]; pinch = { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), t: T((a[0] + b[0]) / 2), r: v.top - ((a[1] + b[1]) / 2 - RULER) / v.row, ppb: v.ppb, row: v.row }; }
      else if (ids.length === 1) start(e, p[0], p[1]);
      if (ids.length === 1) { window.addEventListener('pointermove', moved, { passive: false }); window.addEventListener('pointerup', ended); window.addEventListener('pointercancel', ended); }
    });
    function moved(e) {
      if (!fingers[e.pointerId]) return; var p = spot(e); fingers[e.pointerId] = p;
      if (pinch) { var l = Object.keys(fingers); if (l.length < 2) return; var a = fingers[l[0]], b = fingers[l[1]], f = Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; v.ppb = SL.clamp(pinch.ppb * f, Math.min(24, gw() / total()), 320); if (!rows()) { v.row = SL.clamp(pinch.row * Math.sqrt(f), 9, 36); v.top = pinch.r + (my - RULER) / v.row; } v.x = pinch.t - (mx - side()) / v.ppb; away = true; clampView(); redraw(); return; }
      if (drag) { e.preventDefault(); go(p[0], p[1]); }
    }
    function ended(e) { if (!fingers[e.pointerId]) return; delete fingers[e.pointerId]; if (!pinch && drag) done(e.type === 'pointerup'); if (!Object.keys(fingers).length) { pinch = null; window.removeEventListener('pointermove', moved); window.removeEventListener('pointerup', ended); window.removeEventListener('pointercancel', ended); } }
    view.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch' || drag || !o.track()) return; var p = spot(e), f = p[0] > side() && p[1] > RULER && p[1] < H - LOUD ? found(p[0], p[1], false) : null; view.style.cursor = p[1] < RULER || p[0] < side() ? 'pointer' : p[1] > H - LOUD ? 'ns-resize' : tool === 'erase' ? 'cell' : f ? (f.end ? 'ew-resize' : 'grab') : tool === 'pick' ? 'move' : 'crosshair'; });
    /* The wheel only moves the grid once you have clicked in it, so the page still scrolls past. */
    view.addEventListener('wheel', function (e) { if (document.activeElement !== view) return; if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, spot(e)[0]); return; } var a = v.x, b = v.top, dx = e.shiftKey ? e.deltaY : e.deltaX, dy = e.shiftKey ? 0 : e.deltaY; if (rows() && !dx) return; v.x += dx / v.ppb; if (!rows()) v.top -= dy / v.row; away = true; clampView(); if (a !== v.x || Math.abs(b - v.top) > .01) { e.preventDefault(); redraw(); } }, { passive: false });
    view.addEventListener('focus', function () { try { keys = view.matches(':focus-visible'); } catch (x) { } base.redraw(); }); view.addEventListener('blur', function () { keys = false; base.redraw(); });
    view.addEventListener('keydown', function (e) {
      if (!o.track()) return; var c = e.ctrlKey || e.metaKey, k = e.key, dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, dy = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0, n = rows(), hit; keys = true;
      if (c) { k = k.toLowerCase(); if (k === 'c') copy(); else if (k === 'v') paste(); else if (k === 'd') twice(); else if (k === 'a') pick(playable()); else return; }
      else if (sel.length && (dx || dy)) { if (e.shiftKey && dx) { if (!n) stretch(dx * snap); } else shift(dx * snap, dy * (e.shiftKey && !n ? 12 : 1)); }
      else if (dx || dy) { cur.t = round(SL.clamp(whole(cur.t, snap) + dx * snap * (e.shiftKey ? Math.round(beats() / snap) : 1), 0, total() - snap)); cur.r = n ? SL.clamp(cur.r + dy, 0, n.length - 1) : SL.clamp(e.shiftKey ? cur.r + dy * 12 : near(cur.r + dy, dy), 12, 115); bar = Math.floor(cur.t / beats() + EPS); show({ t: cur.t, p: pitch(cur.r) }); hit = under(); o.say(name(cur.r) + ', ' + when(cur.t) + (hit ? ', note here' : ', empty')); }
      else if (k === 'Enter') { if (sel.length) { cur = { t: sel[0].t, r: rowOf(sel[0].p) }; pick([], false); o.say('Nothing picked'); } else { hit = under(); if (hit) pick([hit]); else add(cur.t, pitch(cur.r), Math.min(len, total() - cur.t)); } }
      else if (k === 'Escape') { if (!sel.length) return; cur = { t: sel[0].t, r: rowOf(sel[0].p) }; pick([], false); o.say('Nothing picked'); }
      else if (k === 'Delete' || k === 'Backspace') { if (!sel.length) { hit = under(); if (hit) sel = [hit]; } erase(); }
      else if (e.code === 'Space') o.toggle(); else return;
      e.preventDefault(); e.stopPropagation(); base.redraw();
    });
    function under() { return o.track().notes.find(function (n) { return rowOf(n.p) === cur.r && n.t <= cur.t + EPS && n.t + (rows() ? .05 : n.d) > cur.t + EPS; }); }
    function playable() { return o.track().notes.filter(function (n) { return n.t < total(); }); }
    function slide(e) { var b = strip.getBoundingClientRect(); v.x = (e.clientX - b.left) / (b.width || 1) * total() - gw() / v.ppb / 2; away = true; clampView(); redraw(); }
    strip.addEventListener('pointerdown', function (e) { if (e.button) return; slide(e); function m(q) { if (q.pointerId === e.pointerId) slide(q); } function u(q) { if (q.pointerId !== e.pointerId) return; window.removeEventListener('pointermove', m); window.removeEventListener('pointerup', u); window.removeEventListener('pointercancel', u); } window.addEventListener('pointermove', m); window.addEventListener('pointerup', u); window.addEventListener('pointercancel', u); });
    strip.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); v.x += d * beats(); away = true; clampView(); redraw(); });

    /* ---- buttons ---- */
    function group(label, list, now, on) { var g = h('div.mu-seg', { role: 'radiogroup', 'aria-label': label }); g.set = function (q) { list.forEach(function (l, i) { g.children[i].setAttribute('aria-checked', l[0] === q); }); }; list.forEach(function (l) { g.appendChild(h('button', { type: 'button', role: 'radio', tip: l[2], onclick: function () { g.set(l[0]); on(l[0]); } }, l[1])); }); g.set(now); return g; }
    function act(text, tip, on, kind) { var b = ui.button(text, { tip: tip, on: on, kind: kind }); return b; }
    function pair(text, a, b) { return h('div.mu-pair', h('span', text), a, b); }
    var loudness = ui.slider({ label: 'Loudness', tip: 'How hard the picked notes are played. With none picked, it sets the next notes you add', min: .05, max: 1, step: .01, unit: '%', value: .8 }, vel, function (q, end) { vel = q; if (!sel.length) return; o.edit('Note loudness', function () { sel.forEach(function (n) { n.v = q; }); }, 'loud'); base.redraw(); if (end) o.hear(sel[0]); });
    var count = h('span.mu-count', { 'aria-hidden': 'true' }), scaleOn = ui.toggle({ label: 'Only notes in the scale', tip: 'Notes you add or move jump to the nearest note that fits the song' }, inScale, function (q) { inScale = q; }), followOn = ui.toggle({ label: 'Follow', tip: 'The grid turns the page to keep up with the music' }, follow, function (q) { follow = q; });
    var needs = [
      ui.iconButton('up', 'One step up', { tip: 'Moves the picked notes one step higher', on: function () { shift(0, 1); } }), ui.iconButton('down', 'One step down', { tip: 'Moves the picked notes one step lower', on: function () { shift(0, -1); } }),
      ui.iconButton('up', 'One octave up', { tip: 'Moves the picked notes twelve keys higher', on: function () { shift(0, 12); } }), ui.iconButton('down', 'One octave down', { tip: 'Moves the picked notes twelve keys lower', on: function () { shift(0, -12); } }),
      ui.iconButton('minus', 'Shorter', { tip: 'Makes the picked notes shorter', on: function () { stretch(-snap); } }), ui.iconButton('plus', 'Longer', { tip: 'Makes the picked notes longer', on: function () { stretch(snap); } }),
      act('Copy', 'Copies the picked notes', copy), act('Delete', 'Removes the picked notes', erase)];
    var octave = pair('Octave', needs[2], needs[3]), size = pair('Length', needs[4], needs[5]), pasteB = act('Paste', 'Puts the copied notes in the next bar, or in the bar you tapped last', paste), twiceB = act('Duplicate bar', 'Copies the lit bar over the one after it', twice), allB = act('Pick all', 'Picks every note of this part', function () { pick(playable()); }), clearB = act('Clear part', 'Removes every note of this part. Undo brings them back', function () { sel = []; edit('Clear part', function (t) { t.notes = []; }); });
    function paintTools() { var t = o.track(), k = rows(); needs.forEach(function (b) { b.disabled = !sel.length; }); octave.hidden = size.hidden = scaleOn.hidden = !!k; pasteB.disabled = !clip; allB.disabled = clearB.disabled = !t || !t.notes.length; count.textContent = sel.length ? sel.length + (sel.length === 1 ? ' note picked' : ' notes picked') : 'No notes picked'; if (!loudness.querySelector('.on')) loudness.set(sel[0] ? sel[0].v : vel); view.setAttribute('aria-label', 'Note grid. Arrows move, Enter adds or picks a note, Shift with arrows changes octave or length, Delete removes, Space plays'); }
    var el = h('div.mu-grid', h('div.mu-tools', group('Tool', TOOLS, tool, function (q) { tool = q; }), group('Note steps', SNAPS, snap, function (q) { snap = q; if (!rows() && !sel.length) len = Math.max(q, .25); redraw(); }), h('div.mu-zoom', ui.iconButton('zoomout', 'Zoom out', { tip: 'Shows more of the song at once', on: function () { zoom(1 / 1.35); } }), ui.iconButton('zoomin', 'Zoom in', { tip: 'Makes notes bigger and easier to tap', on: function () { zoom(1.35); } }), act('Fit', 'Shows every note of this part', function () { fit(true); })), scaleOn, followOn),
      strip, view, h('div.mu-acts', h('div.mu-loud', loudness), pair('Step', needs[0], needs[1]), octave, size, h('div.mu-btns', needs[6], pasteB, twiceB, allB, needs[7], clearB)), count);

    /* Song or part may have been swapped by undo or a new idea: find the picked notes again by time and pitch. */
    function refresh() {
      var g = o.song(), t = o.track(), s = g && t ? g.id + '|' + t.id + '|' + g.bars + '|' + !!rows() : ''; if (drag && drag.kind !== 'pan') done(false);
      if (sel.length && t) sel = sel.map(function (n) { return t.notes.indexOf(n) >= 0 ? n : t.notes.find(function (q) { return q.p === n.p && Math.abs(q.t - n.t) < EPS; }); }).filter(Boolean);
      if (s !== shape) { shape = s; sel = []; if (t && !rows()) cur.r = t.notes[0] ? t.notes[0].p : 60; else cur.r = 0; bar = Math.min(bar, g ? g.bars - 1 : 0); cur.t = Math.min(cur.t, total() - 1); fit(); }
      paintTools(); redraw();
    }
    /* Follow lets go when you move the grid yourself, and picks up again once the music is back in view. */
    function frame() { var b = o.beat(); if (b !== null && follow && !drag && !pinch) { b = straight(b); var see = gw() / v.ppb; if (b >= v.x && b <= v.x + see * .96) away = false; if (!away && see < total() - EPS && (b < v.x || b > v.x + see * .96)) { v.x = b < v.x && b < see * .9 ? 0 : b - see * .04; clampView(); base.redraw(); mini.redraw(); } } over.paint(); }
    return { el: el, refresh: refresh, frame: frame, redraw: redraw, fit: fit, tool: function (q) { el.querySelectorAll('.mu-seg')[0].children[TOOLS.findIndex(function (t) { return t[0] === q; })].click(); }, at: function (n) { return [X(n.t), Y(rowOf(n.p)) + v.row / 2, wide(n), v.row]; }, spot: function (t, p) { return [X(t), Y(rowOf(p)) + v.row / 2]; }, picked: function () { return sel.slice(); }, view: v };
  };
})();
