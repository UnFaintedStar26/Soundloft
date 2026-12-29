/* The Place area: a map seen from above. Drag sounds and areas around, walk through them, and hear what changes.
   Also gives the rest of the studio S.placeSound(soundIdOrRecipe, x, y). */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio, WALK = 2.6, RUN = 6;
  Object.assign(ui.ICONS, {
    turnleft: '<path d="M5 4v6h6M5.500 10a8 8 0 1 1-1 6"/>', turnright: '<path d="M19 4v6h-6M18.500 10a8 8 0 1 0 1 6"/>', round: '<circle cx="12" cy="12" r="8" stroke-dasharray="3.500 2.800"/>', boxed: '<path d="M4 5h16v14H4z" stroke-dasharray="3.500 2.800"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', walkto: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', flag: '<path d="M6 21V4M6 4h12l-3 4 3 4H6"/>',
  });

  /* ---- putting a sound on the map ---- */
  /* How sounds of each library group start out: [near, far, seconds between plays, or 0 to wait for a trigger] */
  var START = {
    Weather: [4, 40, [12, 30]], Places: [4, 40, [10, 25]], Nature: [3, 26, [5, 14]], Water: [3, 24, [4, 10]], Fire: [1.5, 14, [3, 8]], Animals: [2, 28, [4, 12]], Creatures: [2, 26, [8, 20]], Voices: [2, 18, [8, 20]], Horror: [2, 26, [12, 30]],
    Machines: [2, 20, [5, 12]], 'Sci-fi': [2, 20, [6, 15]], Weapons: [4, 45, 0], Impacts: [2, 28, 0], Magic: [2, 22, 0], Movement: [1.5, 18, 0], Footsteps: [1.5, 16, 0], 'Doors and objects': [1.5, 18, 0], 'Pickups and rewards': [1.5, 14, 0], 'Buttons and menus': [1, 10, 0], Retro: [1.5, 16, 0],
  };
  S.groupOf = function (s) { var l = s && SL.LIBRARY.find(function (r) { return r.id === (s.from || s.id); }), m = s && SL.MAKERS[s.maker]; return l ? l.group : m ? m.group : ''; };
  function edge() { return S.project.map.size / 2; }
  function clampMap(v) { return SL.clamp(v, -edge(), edge()); }
  function tidy(v) { return Math.round(v * 10) / 10; }
  function freeSpot() {
    var L = S.live.at, n, a, r, x, y;
    for (n = 0; n < 40; n++) {
      a = (L.facing + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 40) * Math.PI / 180; r = 5 + Math.floor(n / 9) * 3; x = clampMap(L.x + Math.sin(a) * r); y = clampMap(L.y - Math.cos(a) * r);
      if (S.project.map.items.every(function (i) { return i.everywhere || Math.hypot(i.x - x, i.y - y) > 2.5; })) break;
    }
    return { x: tidy(x), y: tidy(y) };
  }
  /* Adds a sound to the map and returns the id of the new map item. No x and y: next to the listener.
     o: {everywhere, mode, volume, key (joins other changes with the same key into one undo step)} */
  S.placeSound = function (r, x, y, o) {
    o = o || {}; var key = o.key || 'place:' + SL.uid(), id, s, g, at, item, loop;
    if (typeof r === 'string') r = S.sound(r) || SL.LIBRARY.find(function (l) { return l.id === r; });
    if (!r) return null;
    id = S.sound(r.id) ? r.id : S.addSound(r, { pick: false, key: key }); s = S.sound(id); g = START[S.groupOf(s)] || [2, 20, [5, 14]]; loop = SL.isLoop(s);
    at = x === undefined || x === null ? freeSpot() : { x: tidy(clampMap(x)), y: tidy(clampMap(y)) };
    item = { id: SL.uid('i'), sound: id, name: S.freeName(s.name, S.project.map.items), x: at.x, y: at.y, volume: o.volume === undefined ? 1 : o.volume, near: g[0], far: g[1], everywhere: o.everywhere === undefined ? /^(Weather|Places)$/.test(S.groupOf(s)) : !!o.everywhere, mode: o.mode || (loop ? 'loop' : g[2] ? 'repeat' : 'once'), every: (g[2] || [5, 14]).slice(), muted: false };
    S.change('Place ' + item.name, function (p) { p.map.items.push(item); }, { key: key, what: 'map' });
    choose('item', item.id); return item.id;
  };
  /* Takes an item off the map, with the links that belong only to it. */
  function removeItem(id) { var i = S.item(id); if (!i) return; if (S.live.solo === id) S.live.solo = null; choose(null); S.change('Remove ' + i.name + ' from the map', function (p) { p.map.items = p.map.items.filter(function (x) { return x.id !== id; }); p.links = p.links.filter(function (l) { return !(l.target.kind === 'item' && l.target.id === id); }); }, { what: 'map' }); }
  function removeZone(id) { var z = zoneBy(id); if (!z) return; choose(null); S.change('Remove ' + z.name, function (p) { p.map.zones = p.map.zones.filter(function (x) { return x.id !== id; }); }, { what: 'map' }); recheckZone(); }
  function duplicate(id) {
    var i = S.item(id), n = SL.clone(i); n.id = SL.uid('i'); n.name = S.freeName(i.name, S.project.map.items); n.x = tidy(clampMap(i.x + 3)); n.y = tidy(clampMap(i.y + 2));
    S.change('Duplicate ' + i.name, function (p) { p.map.items.push(n); p.links.slice().forEach(function (l) { if (l.target.kind === 'item' && l.target.id === id) { l = SL.clone(l); l.id = SL.uid('l'); l.target.id = n.id; p.links.push(l); } }); }, { what: 'map' }); choose('item', n.id);
  }
  function zoneBy(id) { return S.project.map.zones.find(function (z) { return z.id === id; }) || null; }
  function choose(kind, id) { if (kind !== 'zone') S.choose('zone', null); if (kind !== 'item') S.choose('item', null); if (kind) S.choose(kind, id); if (kind === 'item' && S.item(id)) S.choose('sound', S.item(id).sound); }
  function picked() { var i = S.item(S.pick.item), z = zoneBy(S.pick.zone); return i ? { kind: 'item', it: i } : z ? { kind: 'zone', it: z } : { kind: 'you', it: S.live.at }; }
  /* The player only looks at areas when you cross into one. This makes it look again after an edit. */
  function recheckZone() { S.live.zoneNow = undefined; }
  function here() { var v = S.live.values, L = S.live.at, z = SL.zoneAt(S.project.map.zones, L.x, L.y), d = S.project.drivers; return S.live.running ? { place: v.place, surface: v.surface } : { place: z.place || d.place || v.place, surface: z.surface || d.surface || v.surface }; }
  function placeName(k) { return (SL.PLACES[k] || SL.PLACES.open).name; }

  /* ---- the map ---- */
  var view = { x: 0, y: 0, k: 0 }, W = 0, H = 0, map, box, strip, chips, panelEl, status, walkBtn, playBtn, addBtn, hint, visible = false, raf = 0, last = 0, drawn = 0, slow = 0;
  var pts = {}, drag = null, pinch = null, ghost = null, held = {}, pad = {}, target = null, walkHere = false, run = false, wasSpeed = 0, dragNo = 0, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function sx(x) { return W / 2 + (x - view.x) * view.k; } function sy(y) { return H / 2 + (y - view.y) * view.k; }
  function wx(px) { return (px - W / 2) / view.k + view.x; } function wy(py) { return (py - H / 2) / view.k + view.y; }
  function fit() {
    if (!W) { view.k = 0; return; } var p = S.project.map, a = [], L = S.live.at, x0, x1, y0, y1;
    function add(x, y, r, q) { a.push([x - r, x + r, y - (q || r), y + (q || r)]); }
    p.items.forEach(function (i) { if (!i.everywhere) add(i.x, i.y, Math.max(2, i.near)); }); p.zones.forEach(function (z) { if (z.shape === 'box') add(z.x, z.y, z.w / 2, z.h / 2); else add(z.x, z.y, z.r); });
    if (a.length) { add(L.x, L.y, 2); } else add(0, 0, Math.min(p.size / 2, 30));
    x0 = Math.min.apply(null, a.map(function (b) { return b[0]; })); x1 = Math.max.apply(null, a.map(function (b) { return b[1]; })); y0 = Math.min.apply(null, a.map(function (b) { return b[2]; })); y1 = Math.max.apply(null, a.map(function (b) { return b[3]; }));
    view.x = (x0 + x1) / 2; view.y = (y0 + y1) / 2; view.k = SL.clamp(Math.min((W - 96) / Math.max(16, x1 - x0), (H - 96) / Math.max(16, y1 - y0)), .3, 60); redraw();
  }
  function zoom(f, px, py) { if (px === undefined) { px = W / 2; py = H / 2; } var x = wx(px), y = wy(py); view.k = SL.clamp(view.k * f, Math.min(W, H) / (S.project.map.size * 1.8) || .3, 90); view.x = x - (px - W / 2) / view.k; view.y = y - (py - H / 2) / view.k; redraw(); }
  function redraw() { if (visible && !raf) raf = requestAnimationFrame(frame); }
  /* Runs only while something moves or plays. Otherwise a change asks for one picture. */
  function frame(ms) {
    raf = 0; if (!visible) return; var dt = SL.clamp((ms - last) / 1000, 0, .06), moving; last = ms; moving = walk(dt);
    if (moving || drag || pinch || !S.playing || ms - drawn > 45) { drawn = ms; map.paint(); }
    if (ms - slow > 110 || !S.playing && !moving) { slow = ms; paintLive(); }
    if (moving || S.playing || drag || S.live.voices.some(function (v) { return !v.ended && /^item:/.test(v.tag); })) redraw();
  }

  function draw(x, w, hh) {
    W = w; H = hh; if (!view.k) { fit(); if (!view.k) return; }
    var p = S.project.map, e = p.size / 2, k = view.k, pk = picked(), L = S.live.at, t = still ? 0 : performance.now() / 1000, step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(function (s) { return s * k >= 34; }) || 500, boxes = [], i, a, b, big;
    function line(x0, y0, x1, y1, c, l) { x.strokeStyle = c; x.lineWidth = l || 1; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); }
    function ring(px, py, r, c, l, dash) { if (r <= 0) return; x.strokeStyle = c; x.lineWidth = l || 1; x.setLineDash(dash || []); x.beginPath(); x.arc(px, py, r, 0, 7); x.stroke(); x.setLineDash([]); }
    x.fillStyle = '#131313'; x.fillRect(sx(-e), sy(-e), p.size * k, p.size * k);
    for (i = Math.max(-Math.floor(e / step), Math.ceil(wx(0) / step)); i <= e / step && sx(i * step) < w; i++) { a = Math.round(sx(i * step)) + .5; big = i % 5 === 0; line(a, Math.max(0, sy(-e)), a, Math.min(hh, sy(e)), big ? '#333' : '#212121'); }
    for (i = Math.max(-Math.floor(e / step), Math.ceil(wy(0) / step)); i <= e / step && sy(i * step) < hh; i++) { a = Math.round(sy(i * step)) + .5; big = i % 5 === 0; line(Math.max(0, sx(-e)), a, Math.min(w, sx(e)), a, big ? '#333' : '#212121'); }
    x.strokeStyle = '#555'; x.lineWidth = 1; x.strokeRect(sx(-e), sy(-e), p.size * k, p.size * k);

    /* areas */
    p.zones.forEach(function (z) {
      var on = pk.it === z, cx = sx(z.x), cy = sy(z.y), rw = (z.shape === 'box' ? z.w / 2 : z.r) * k, rh = (z.shape === 'box' ? z.h / 2 : z.r) * k, R = Math.hypot(rw, rh), n = Math.max(0, Object.keys(SL.PLACES).indexOf(z.place)), q, sub;
      x.save(); x.beginPath(); if (z.shape === 'box') x.rect(cx - rw, cy - rh, rw * 2, rh * 2); else x.arc(cx, cy, rw, 0, 7); x.fillStyle = 'rgba(255,255,255,' + (on ? .1 : .055) + ')'; x.fill(); x.clip();
      x.translate(cx, cy); x.rotate(.4 + n * .36); x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 1; x.beginPath(); for (q = -Math.ceil(R / 13) * 13; q <= R; q += 13) { x.moveTo(q, -R); x.lineTo(q, R); } x.stroke(); x.restore();
      x.beginPath(); if (z.shape === 'box') x.rect(cx - rw, cy - rh, rw * 2, rh * 2); else x.arc(cx, cy, rw, 0, 7); x.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.42)'; x.lineWidth = on ? 2 : 1; x.stroke();
      if (rw > 24) { x.textAlign = 'center'; x.fillStyle = on ? '#fff' : '#cfcfcd'; x.font = '700 14px "Space Grotesk",Inter,sans-serif'; a = cy - rh + Math.min(26, rh); x.fillText(clip(x, z.name, rw * 1.8), cx, a); x.font = '400 13px Inter,sans-serif'; x.fillStyle = '#a9a9a6'; sub = [z.place && placeName(z.place) !== z.name && placeName(z.place), z.surface && SL.SURFACES[z.surface]].filter(Boolean).join(', '); if (sub && rh > 34) x.fillText(clip(x, sub, rw * 1.7), cx, a + 18); }
    });

    /* where the listener starts */
    var st = p.listener; if (Math.hypot(st.x - L.x, st.y - L.y) > .4) { x.save(); x.translate(sx(st.x), sy(st.y)); x.rotate(st.facing * Math.PI / 180); arrow(x, 11); x.strokeStyle = '#a9a9a6'; x.lineWidth = 1.5; x.setLineDash([3, 3]); x.stroke(); x.restore(); label('Start', sx(st.x), sy(st.y), '#a9a9a6', 12); }

    /* sounds */
    var list = p.items.filter(function (i) { return !i.everywhere; }), live = S.live;
    list.forEach(function (i) {
      var on = pk.it === i, quiet = i.muted || live.solo && live.solo !== i.id, cx = sx(i.x), cy = sy(i.y), n = i.near * k, f = i.far * k, g;
      if (cx + f < 0 || cx - f > w || cy + f < 0 || cy - f > hh) return;
      if (!quiet) { g = x.createRadialGradient(cx, cy, Math.max(1, n), cx, cy, f); a = on ? .17 : .06; g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(.5, 'rgba(255,255,255,' + a * .35 + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, f, 0, 7); x.fill(); }
      ring(cx, cy, f, on ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.13)', on ? 1.5 : 1, [4, 5]); ring(cx, cy, n, on ? '#fff' : 'rgba(255,255,255,.32)', on ? 2 : 1);
    });
    boxes.push([sx(L.x) - 16, sy(L.y) - 16, 32, 32]); list.forEach(function (i) { boxes.push([sx(i.x) - 11, sy(i.y) - 11, 22, 22]); });
    list.forEach(function (i) {
      var on = pk.it === i, quiet = i.muted || live.solo && live.solo !== i.id, cx = sx(i.x), cy = sy(i.y), v = heard(i), r = on ? 13 : 11;
      if (cx < -80 || cx > w + 80 || cy < -30 || cy > hh + 30) return;
      if (v > 0) { x.fillStyle = 'rgba(206,48,41,.38)'; x.beginPath(); x.arc(cx, cy, r + 5 + v * (11 + 5 * Math.sin(t * 5 + i.x)), 0, 7); x.fill(); x.fillStyle = 'rgba(206,48,41,.9)'; x.beginPath(); x.arc(cx, cy, r + 4, 0, 7); x.fill(); }
      x.fillStyle = quiet ? '#131313' : '#fff'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); if (quiet) ring(cx, cy, r, '#a9a9a6', 1.5); if (on) ring(cx, cy, r + 4, '#fff', 2);
      glyph(x, i.mode, cx, cy, quiet ? '#a9a9a6' : '#0b0b0b');
      label(i.name, cx, cy, quiet ? '#a9a9a6' : '#fff', r + 6, on);
    });

    /* the listener */
    if (target) { a = sx(target.x); b = sy(target.y); ring(a, b, 9, '#ce3029', 2); ring(a, b, 2, '#ce3029', 3); line(sx(L.x), sy(L.y), a, b, 'rgba(206,48,41,.55)'); }
    x.save(); x.translate(sx(L.x), sy(L.y)); x.rotate(L.facing * Math.PI / 180);
    b = x.createRadialGradient(0, 0, 8, 0, 0, 78); b.addColorStop(0, 'rgba(206,48,41,.5)'); b.addColorStop(1, 'rgba(206,48,41,0)'); x.fillStyle = b; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 78, -Math.PI / 2 - .6, -Math.PI / 2 + .6); x.closePath(); x.fill();
    if (pk.kind === 'you') { line(0, -14, 0, -TURN, '#fff', 1.5); x.fillStyle = '#ce3029'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(0, -TURN, 7, 0, 7); x.fill(); x.stroke(); }
    arrow(x, 15); x.fillStyle = '#ce3029'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); x.restore();

    /* handles of the picked thing */
    handles().forEach(function (q) { x.fillStyle = '#fff'; x.beginPath(); x.arc(q.px, q.py, 7, 0, 7); x.fill(); ring(q.px, q.py, 7, '#0b0b0b', 2); if (q.text) { x.font = '500 13px Inter,sans-serif'; x.textAlign = 'left'; b = x.measureText(q.text).width; a = q.px + 14 + b > w ? q.px - 14 - b : q.px + 14; x.fillStyle = 'rgba(11,11,11,.82)'; x.fillRect(a - 5, q.py - 11, b + 10, 22); x.fillStyle = '#fff'; x.fillText(q.text, a, q.py + 4.5); } });
    if (ghost) { ring(ghost.px, ghost.py, ghost.far * k, 'rgba(255,255,255,.5)', 1.5, [4, 5]); x.fillStyle = '#ce3029'; x.beginPath(); x.arc(ghost.px, ghost.py, 12, 0, 7); x.fill(); label(ghost.name, ghost.px, ghost.py, '#fff', 18, true); }

    /* scale */
    i = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(function (s) { return s * k >= 60; }) || 500; a = w - 18; b = 22; x.font = '500 13px Inter,sans-serif'; x.textAlign = 'right'; x.fillStyle = 'rgba(11,11,11,.8)'; x.fillRect(a - i * k - 8, 6, i * k + 16, 38); line(a - i * k, b + 12, a, b + 12, '#fff', 2); line(a - i * k, b + 7, a - i * k, b + 17, '#fff', 2); line(a, b + 7, a, b + 17, '#fff', 2); x.fillStyle = '#fff'; x.fillText(i + ' m', a, b);

    /* A name next to its dot, on the first side with room. */
    function label(text, cx, cy, c, off, on) {
      x.font = (on ? '700' : '500') + ' 13px Inter,sans-serif'; text = clip(x, text, 170); var tw = x.measureText(text).width, spots = [[cx + off + 2, cy - 10], [cx - off - 2 - tw, cy - 10], [cx - tw / 2, cy + off], [cx - tw / 2, cy - off - 20]], s = spots.find(function (q) { return q[0] > 2 && q[0] + tw < w - 2 && !boxes.some(function (o) { return q[0] < o[0] + o[2] && q[0] + tw > o[0] && q[1] < o[1] + o[3] && q[1] + 20 > o[1]; }); });
      if (!s) { if (!on) return; s = spots[0]; } boxes.push([s[0], s[1], tw, 20]); x.textAlign = 'left';
      if (on) { x.fillStyle = '#fff'; x.fillRect(s[0] - 5, s[1] - 1, tw + 10, 22); x.fillStyle = '#0b0b0b'; } else { x.lineWidth = 3; x.strokeStyle = 'rgba(11,11,11,.85)'; x.lineJoin = 'round'; x.strokeText(text, s[0], s[1] + 14.5); x.fillStyle = c; } x.fillText(text, s[0], s[1] + 14.5);
    }
  }
  var TURN = 44;
  function arrow(x, r) { x.beginPath(); x.moveTo(0, -r); x.lineTo(r * .78, r * .85); x.lineTo(0, r * .42); x.lineTo(-r * .78, r * .85); x.closePath(); }
  function clip(x, s, w) { if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + '...').width > w) s = s.slice(0, -1); return s + '...'; }
  /* Inside each dot: a ring for loops, three dots for now and then, a play mark for triggered. */
  function glyph(x, mode, cx, cy, c) { x.fillStyle = x.strokeStyle = c; x.beginPath(); if (mode === 'loop') { x.lineWidth = 2; x.arc(cx, cy, 4.5, 0, 7); x.stroke(); } else if (mode === 'repeat') { [-5, 0, 5].forEach(function (d) { x.moveTo(cx + d + 1.7, cy); x.arc(cx + d, cy, 1.7, 0, 7); }); x.fill(); } else { x.moveTo(cx - 3, cy - 5); x.lineTo(cx + 5, cy); x.lineTo(cx - 3, cy + 5); x.closePath(); x.fill(); } }
  /* How strongly an item can be heard right now, 0 to 1. */
  function heard(i) { var l = S.live, st = l.items[i.id]; if (!l.running || !l.voices.some(function (v) { return v.tag === 'item:' + i.id && !v.ended; })) return 0; return SL.clamp(st && st.level !== undefined ? st.level : i.volume * (i.everywhere ? 1 : SL.falloff(Math.hypot(i.x - l.at.x, i.y - l.at.y), i.near, i.far)), .05, 1); }
  /* Round grips for sizes. They never sit on top of the dot, so small rings can still be grabbed. */
  function handles() {
    var pk = picked(), i = pk.it, k = view.k, cx, cy, r, a = -Math.PI / 4;
    if (pk.kind === 'you' || walkHere) return []; cx = sx(i.x); cy = sy(i.y);
    if (pk.kind === 'item') { if (i.everywhere) return []; r = Math.max(i.near * k, 30); return [{ what: 'far', px: Math.min(cx + i.far * k, Math.max(cx + r + 30, W - 14)), py: cy, text: drag && drag.what === 'far' ? 'Heard until ' + i.far + ' m' : '' }, { what: 'near', px: cx + Math.cos(a) * r, py: cy + Math.sin(a) * r, text: drag && drag.what === 'near' ? 'Full volume within ' + i.near + ' m' : '' }]; }
    if (i.shape === 'box') return [{ what: 'corner', px: cx + i.w / 2 * k, py: cy + i.h / 2 * k, text: drag && drag.what === 'corner' ? i.w + ' by ' + i.h + ' m' : '' }];
    return [{ what: 'r', px: cx + i.r * k, py: cy, text: drag && drag.what === 'r' ? i.r + ' m to the edge' : '' }];
  }

  /* ---- pressing and dragging on the map ---- */
  function find(px, py, touch) {
    var R = touch ? 24 : 16, L = S.live.at, a = L.facing * Math.PI / 180, best = null, bd = 1e9, pk = picked(), d, hit = handles().filter(function (q) { return Math.hypot(q.px - px, q.py - py) < R; })[0];
    if (hit) return { kind: 'size', what: hit.what };
    if (pk.kind === 'you' && Math.hypot(sx(L.x) + Math.sin(a) * TURN - px, sy(L.y) - Math.cos(a) * TURN - py) < R - 2) return { kind: 'turn' };
    S.project.map.items.forEach(function (i) { if (i.everywhere) return; d = Math.hypot(sx(i.x) - px, sy(i.y) - py); if (d < R + 2 && d < bd) { bd = d; best = { kind: 'item', id: i.id }; } });
    d = Math.hypot(sx(L.x) - px, sy(L.y) - py); if (d < R + 4 && d < bd) best = { kind: 'you' }; if (best) return best;
    if (pk.kind === 'item' && !pk.it.everywhere) { d = Math.hypot(sx(pk.it.x) - px, sy(pk.it.y) - py); if (Math.abs(d - pk.it.near * view.k) < 7) return { kind: 'size', what: 'near' }; if (Math.abs(d - pk.it.far * view.k) < 7) return { kind: 'size', what: 'far' }; }
    S.project.map.zones.forEach(function (z) { if (SL.zoneAt([z], wx(px), wy(py)).zone) best = { kind: 'zone', id: z.id, ready: pk.it === z }; }); return best;
  }
  function spot(e) { var b = map.el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  function down(e) {
    if (e.button || !W) return; var q = spot(e), L = S.live.at, hit, i; if (e.isPrimary) { pts = {}; pinch = null; } pts[e.pointerId] = q; map.el.focus({ preventScroll: true }); try { map.el.setPointerCapture(e.pointerId); } catch (x) { }
    if (Object.keys(pts).length === 2) { drag = null; target = walkHere ? null : target; pinch = grip(); redraw(); return; } if (Object.keys(pts).length > 2) return;
    if (walkHere) { drag = { kind: 'walk' }; walkTo(q); return; }
    hit = find(q.x, q.y, e.pointerType === 'touch'); if (!hit || hit.kind === 'zone' && !hit.ready) { drag = { kind: 'pan', x: view.x, y: view.y, tap: hit }; }
    else { if (hit.kind === 'item') choose('item', hit.id); if (hit.kind === 'you') { choose(null); target = null; } drag = hit; i = picked().it; drag.id = i.id; drag.v = SL.clone(i); drag.v.x = i.x; drag.at = { x: L.x, y: L.y }; }
    drag.px = q.x; drag.py = q.y; drag.n = ++dragNo; drag.slack = e.pointerType === 'touch' ? 8 : 3; redraw();
  }
  function grip() { var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; }
  function move(e) {
    var q = spot(e), g, dx, dy, v, d0, d1; if (!pts[e.pointerId]) { if (e.pointerType !== 'touch') { g = walkHere ? { kind: 'walk' } : find(q.x, q.y); map.el.style.cursor = !g ? 'grab' : g.kind === 'walk' ? 'crosshair' : g.kind === 'zone' && !g.ready ? 'pointer' : g.kind === 'size' ? 'nwse-resize' : 'move'; } return; }
    pts[e.pointerId] = q; if (pinch) { g = grip(); zoom(g.d / pinch.d, g.x, g.y); view.x -= (g.x - pinch.x) / view.k; view.y -= (g.y - pinch.y) / view.k; pinch = g; return; }
    if (!drag) return; if (drag.kind === 'walk') { walkTo(q); return; } if (!drag.moved && Math.hypot(q.x - drag.px, q.y - drag.py) < drag.slack) return; drag.moved = true; dx = (q.x - drag.px) / view.k; dy = (q.y - drag.py) / view.k; v = drag.v;
    if (drag.kind === 'pan') { map.el.style.cursor = 'grabbing'; view.x = drag.x - dx; view.y = drag.y - dy; }
    else if (drag.kind === 'you') { S.live.moveTo(clampMap(drag.at.x + dx), clampMap(drag.at.y + dy)); }
    else if (drag.kind === 'turn') turnTo(Math.atan2(q.x - sx(S.live.at.x), -(q.y - sy(S.live.at.y))) * 180 / Math.PI);
    else if (drag.kind === 'item' || drag.kind === 'zone') edit(drag.kind, drag.id, 'Move ' + v.name, function (i) { i.x = tidy(clampMap(v.x + dx)); i.y = tidy(clampMap(v.y + dy)); }, 'drag' + drag.n);
    else { d0 = Math.hypot(drag.px - sx(v.x), drag.py - sy(v.y)); d1 = Math.hypot(q.x - sx(v.x), q.y - sy(v.y)); g = (d1 - d0) / view.k;
      edit(picked().kind, drag.id, 'Size of ' + v.name, function (i) { if (drag.what === 'far') setFar(i, v.far + g); else if (drag.what === 'near') setNear(i, v.near + g); else if (drag.what === 'r') i.r = size(v.r + g); else { i.w = size(v.w + dx * 2); i.h = size(v.h + dy * 2); } }, 'drag' + drag.n); }
    redraw();
  }
  function up(e) {
    if (!pts[e.pointerId]) return; delete pts[e.pointerId]; if (pinch) { if (Object.keys(pts).length < 2) pinch = null; return; } var d = drag; drag = null; map.el.style.cursor = '';
    if (d && d.kind === 'pan' && !d.moved && e.type === 'pointerup') { if (d.tap) choose('zone', d.tap.id); else choose(null); } redraw();
  }
  function size(v) { return SL.clamp(Math.round(v * 2) / 2, 1, S.project.map.size); }
  function setNear(i, v) { i.near = SL.clamp(Math.round(v * 2) / 2, 0, 200); if (i.far < i.near + 1) i.far = i.near + 1; }
  function setFar(i, v) { i.far = SL.clamp(Math.round(v * 2) / 2, 1, 400); if (i.near > i.far - 1) i.near = Math.max(0, i.far - 1); }
  function edit(kind, id, label, fn, key) { S.change(label, function (p) { var l = kind === 'zone' ? p.map.zones : p.map.items, i = l.find(function (q) { return q.id === id; }); if (i) fn(i); }, { key: key && key + ':' + id, what: 'map', from: 'place' }); if (kind === 'zone') recheckZone(); }

  /* ---- walking ---- */
  function awake() { if (!S.live.running || S.live.ctx.state !== 'running') S.wake().catch(function () { }); }
  function walkTo(q) { target = { x: clampMap(wx(q.x)), y: clampMap(wy(q.y)) }; awake(); redraw(); }
  function turnTo(a) { S.live.moveTo(undefined, undefined, Math.round(((a % 360) + 360) % 360)); redraw(); }
  function halt() { held = {}; pad = {}; target = null; setSpeed(0); }
  function setSpeed(v) { if (v !== wasSpeed) { wasSpeed = v; S.live.set('speed', v); } }
  /* One step of movement. Up is always the top of the map, and you turn to face the way you go. */
  function walk(dt) {
    function on(n) { return held[n] || pad[n]; } var L = S.live.at, dx = (on('right') ? 1 : 0) - (on('left') ? 1 : 0), dy = (on('down') ? 1 : 0) - (on('up') ? 1 : 0), turn = (on('turnright') ? 1 : 0) - (on('turnleft') ? 1 : 0), fast = run || held.run, v = (fast ? RUN : WALK) * dt, d, want, x, y;
    if (dx || dy) { target = null; d = Math.hypot(dx, dy); dx /= d; dy /= d; } else if (target) { dx = target.x - L.x; dy = target.y - L.y; d = Math.hypot(dx, dy); if (d < .08) { target = null; dx = dy = 0; } else { dx /= d; dy /= d; v = Math.min(v, d); } }
    if (turn) S.live.moveTo(undefined, undefined, (L.facing + turn * 130 * dt + 360) % 360);
    if (!dx && !dy) { setSpeed(0); return !!turn; }
    if (!turn) { want = Math.atan2(dx, -dy) * 180 / Math.PI; d = ((want - L.facing) % 360 + 540) % 360 - 180; S.live.moveTo(undefined, undefined, (L.facing + d * Math.min(1, dt * 12) + 360) % 360); }
    x = clampMap(L.x + dx * v); y = clampMap(L.y + dy * v); setSpeed(x === L.x && y === L.y && dt ? 0 : fast ? 1 : .5); S.live.moveTo(x, y); follow(); return true;
  }
  /* Keeps the walker on the screen. */
  function follow() { if (drag && drag.kind !== 'walk') return; var L = S.live.at, m = Math.min(90, W * .2, H * .2), px = sx(L.x), py = sy(L.y); if (px < m) view.x -= (m - px) / view.k; if (px > W - m) view.x += (px - W + m) / view.k; if (py < m) view.y -= (m - py) / view.k; if (py > H - m) view.y += (py - H + m) / view.k; }

  var KEYS = { w: 'up', a: 'left', s: 'down', d: 'right', q: 'turnleft', e: 'turnright', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', shift: 'run' };
  function keydown(e) {
    if (!visible || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.veil')) return; var t = e.target, k = (e.key || '').toLowerCase(), n = KEYS[k], arrow = k.slice(0, 5) === 'arrow', mine = t === document.body || t.closest && t.closest('.pl-left'), pk = picked(), m;
    if (t.matches && t.matches('input,textarea,select')) return; if (arrow && (!mine || t.closest('[role=slider],[role=radiogroup]'))) return;
    if (n === 'run') { held.run = true; return; }
    if (arrow && pk.kind !== 'you') { if (pk.kind === 'item' && pk.it.everywhere) return; e.preventDefault(); m = e.shiftKey ? 2 : .5; edit(pk.kind, pk.it.id, 'Move ' + pk.it.name, function (i) { i.x = tidy(clampMap(i.x + (n === 'right' ? m : n === 'left' ? -m : 0))); i.y = tidy(clampMap(i.y + (n === 'down' ? m : n === 'up' ? -m : 0))); }, 'nudge'); return; }
    if (n) { e.preventDefault(); if (!held[n]) { held[n] = true; awake(); } redraw(); return; }
    if (mine && (k === 'delete' || k === 'backspace') && pk.kind !== 'you') { e.preventDefault(); if (pk.kind === 'item') removeItem(pk.it.id); else removeZone(pk.it.id); map.el.focus(); }
    if (mine && k === 'escape') { if (walkHere) setWalkHere(false); target = null; choose(null); }
  }
  function keyup(e) { var n = KEYS[(e.key || '').toLowerCase()]; if (n) { delete held[n]; redraw(); } }
  function setWalkHere(v) { walkHere = v; walkBtn.setAttribute('aria-pressed', v); if (!v) target = null; redraw(); }
  function padButton(name, icon, label) {
    var used = 0, b = h('button.icon', { type: 'button', 'aria-label': label, oncontextmenu: function (e) { e.preventDefault(); } }, ui.icon(icon));
    b.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); used = Date.now(); pad[name] = true; b.classList.add('on'); awake(); redraw(); function off(u) { if (u.pointerId !== e.pointerId) return; used = Date.now(); delete pad[name]; b.classList.remove('on'); awake(); redraw(); ['pointerup', 'pointercancel'].forEach(function (n) { window.removeEventListener(n, off); }); } ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, off); }); });
    b.onclick = function () { if (Date.now() - used < 600) return; pad[name] = true; awake(); redraw(); setTimeout(function () { delete pad[name]; redraw(); }, 350); }; return b;
  }

  /* ---- areas ---- */
  function addZone(shape) {
    var L = S.live.at, a = L.facing * Math.PI / 180, box = shape === 'box', place = box ? 'hall' : 'cave', z = { id: SL.uid('z'), name: S.freeName(placeName(place), S.project.map.zones), shape: shape, x: tidy(clampMap(L.x + Math.sin(a) * 9)), y: tidy(clampMap(L.y - Math.cos(a) * 9)), place: place, surface: box ? 'wood' : 'stone' };
    if (box) { z.w = 12; z.h = 8; } else z.r = 5; S.change('Add ' + z.name, function (p) { p.map.zones.push(z); }, { what: 'map' }); recheckZone(); choose('zone', z.id);
    if (sx(z.x) < 40 || sx(z.x) > W - 40 || sy(z.y) < 40 || sy(z.y) > H - 40) fit();
  }

  /* ---- the panel for the picked thing ---- */
  var panelKey = '', syncs = [];
  function bind(make, d, get, set) { var el = make(d, get(), set); syncs.push(function () { el.set(get()); }); return el; }
  function num(label, tip, get, set) { var i = h('input', { type: 'number', step: '0.5', inputmode: 'decimal', 'aria-label': label + ', meters', onchange: function () { var v = parseFloat(i.value); if (isFinite(v)) set(v); else i.value = get(); } }); syncs.push(function () { if (document.activeElement !== i || drag) i.value = get(); }); return h('label.field', { tip: tip }, h('span.name', label), i); }
  function press(text, o, get) { var b = ui.button(text, o); syncs.push(function () { b.setAttribute('aria-pressed', !!get()); }); return b; }
  function panel() { var pk = picked(), k = pk.kind + (pk.it.id || '') + (pk.kind === 'you' ? S.project.sounds.map(function (s) { return s.id + s.name; }).join() : ''); if (k !== panelKey) { panelKey = k; syncs = []; ui.fill(panelEl, pk.kind === 'item' ? itemPanel(pk.it.id) : pk.kind === 'zone' ? zonePanel(pk.it.id) : youPanel()); } syncs.forEach(function (f) { f(); }); }
  function head(kind, text) { return h('div.pl-head', h('span.pl-kind', kind), text); }
  function part(title) { return h('h3.pl-part', title); }

  function itemPanel(id) {
    function I() { return S.item(id) || {}; } function ch(label, fn, key) { edit('item', id, label + ' of ' + I().name, fn, key); }
    var where = h('span.note'), D = { min: 0, max: 40, step: .5, unit: 'm', label: 'Full volume within', tip: 'Inside this ring it is as loud as it gets', value: 2 }, F = { min: 1, max: 60, step: .5, unit: 'm', label: 'Heard until', tip: 'It fades with distance and is silent past this ring', value: 20 }, spots, gaps;
    syncs.push(function () { D.max = Math.max(20, S.project.map.size / 2, I().near); F.max = Math.max(40, S.project.map.size, I().far); var on = !!I().everywhere; spots.forEach(function (e) { e.hidden = on; }); gaps.hidden = I().mode !== 'repeat'; where.textContent = whereIs(I()); }); syncs.where = function () { where.textContent = whereIs(I()); };
    var el = [head('Sound', where),
      bind(ui.text, { label: 'Name', tip: 'What this spot on the map is called', bare: true }, function () { return I().name; }, function (v, done) { if (v || done) ch('Name', function (i) { i.name = v || i.name; }, 'name'); }),
      h('div.pl-three', press('Mute', { icon: 'mute', tip: 'Silences only this one', on: function () { ch(I().muted ? 'Unmute' : 'Mute', function (i) { i.muted = !i.muted; }); } }, function () { return I().muted; }), press('Solo', { icon: 'solo', tip: 'Hear only this one. The others wait silently', on: function () { S.live.solo = S.live.solo === id ? null : id; refresh(); } }, function () { return S.live.solo === id; }), ui.button('Play once', { tip: 'Plays it now, from where it stands', on: playOnce })),
      bind(ui.slider, { label: 'Volume', tip: 'How loud this one is on the map', min: 0, max: 1.5, step: .01, unit: '%', value: 1 }, function () { return I().volume; }, function (v) { ch('Volume', function (i) { i.volume = v; }, 'vol'); }),
      bind(ui.choice, { label: 'Plays', tip: 'All the time, every so often, or only when a link or your game asks', options: [['loop', 'Loop', 'Plays all the time without a gap'], ['repeat', 'Now and then', 'Plays, waits a while, and plays again'], ['once', 'Only when triggered', 'Stays silent until a link, a game or Play once starts it']] }, function () { return I().mode; }, function (v) { ch('Play mode', function (i) { i.mode = v; }); }),
      gaps = h('div.pl-two', bind(ui.slider, { label: 'Wait from', tip: 'The shortest pause between two plays', min: .5, max: 60, step: .5, unit: 's', value: 5 }, function () { return I().every[0]; }, function (v) { ch('Pause', function (i) { i.every[0] = v; if (i.every[1] < v) i.every[1] = v; }, 'every'); }), bind(ui.slider, { label: 'to', tip: 'The longest pause between two plays', min: .5, max: 60, step: .5, unit: 's', value: 14 }, function () { return I().every[1]; }, function (v) { ch('Pause', function (i) { i.every[1] = v; if (i.every[0] > v) i.every[0] = v; }, 'every'); })),
      bind(ui.toggle, { label: 'Everywhere', tip: 'Heard the same all over the map, like rain or wind' }, function () { return !!I().everywhere; }, function (v) { ch('Everywhere', function (i) { i.everywhere = v; }); })];
    spots = [bind(ui.slider, D, function () { return I().near; }, function (v) { ch('Near ring', function (i) { setNear(i, v); }, 'near'); }), bind(ui.slider, F, function () { return I().far; }, function (v) { ch('Far ring', function (i) { setFar(i, v); }, 'far'); }), h('div.pl-two', xy('x', ch, I), xy('y', ch, I))];
    function playOnce() { var i = I(), L = S.live.at; if (!i.everywhere && Math.hypot(i.x - L.x, i.y - L.y) >= i.far) ui.toast('Too far away to hear. Walk closer or move Heard until up'); S.wake().then(function () { S.live.playItem(id, 0); redraw(); setTimeout(redraw, 120); }); }
    return el.concat(spots, [ui.button('React to weather or time', { icon: 'link', kind: 'main-act', tip: 'Make links for this sound, like louder in rain or only at night', on: function () { S.choose('item', id); S.reactFor = id; S.go('react'); } }), h('div.pl-two', ui.button('Duplicate', { icon: 'copy', tip: 'Puts a second one next to it, with the same links', on: function () { duplicate(id); } }), ui.button('Remove', { icon: 'trash', tip: 'Takes it off the map. The sound stays in your list', on: function () { removeItem(id); map.el.focus({ preventScroll: true }); } }))]);
  }
  function xy(k, ch, I) { return num(k === 'x' ? 'Meters across' : 'Meters down', k === 'x' ? 'Distance from the middle. Minus is left' : 'Distance from the middle. Minus is up', function () { return I()[k]; }, function (v) { ch('Position', function (i) { i[k] = tidy(clampMap(v)); }, 'pos'); }); }
  function whereIs(i) { if (!i.id) return ''; if (i.everywhere) return 'All around you'; var L = S.live.at, d = Math.hypot(i.x - L.x, i.y - L.y), a = ((Math.atan2(i.x - L.x, L.y - i.y) * 180 / Math.PI - L.facing) % 360 + 540) % 360 - 180; return d < .7 ? 'Right where you stand' : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m, ' + (Math.abs(a) < 30 ? 'in front' : Math.abs(a) > 150 ? 'behind you' : a < 0 ? 'to your left' : 'to your right') + (d > i.far ? ', too far' : ''); }

  var PLACES = Object.keys(SL.PLACES).map(function (k) { return [k, SL.PLACES[k].name]; }), GROUNDS = Object.keys(SL.SURFACES).map(function (k) { return [k, SL.SURFACES[k]]; });
  function zonePanel(id) {
    function Z() { return zoneBy(id) || {}; } function ch(label, fn, key) { edit('zone', id, label + ' of ' + Z().name, fn, key); } var box = Z().shape === 'box', S1 = { min: 1, max: 60, step: .5, unit: 'm', value: 10 };
    function dim(k, label, tip) { var d = Object.assign({}, S1, { label: label, tip: tip }); syncs.push(function () { d.max = Math.max(30, S.project.map.size / (k === 'r' ? 2 : 1), Z()[k] || 0); }); return bind(ui.slider, d, function () { return Z()[k]; }, function (v) { ch('Size', function (z) { z[k] = v; }, 'size' + k); }); }
    return [head('Area', h('span.note', box ? 'Box' : 'Round')),
      bind(ui.text, { label: 'Name', tip: 'What this area is called on the map', bare: true }, function () { return Z().name; }, function (v, done) { if (v || done) ch('Name', function (z) { z.name = v || z.name; }, 'name'); }),
      box ? h('div.pl-two', dim('w', 'Width', 'From the left side to the right side'), dim('h', 'Height', 'From the top side to the bottom side')) : dim('r', 'Size', 'From the middle to the edge'),
      bind(ui.choice, { label: 'Place inside', tip: 'The echo you hear while you stand in it', options: [[null, 'No change', 'Keeps the echo from outside']].concat(PLACES) }, function () { return Z().place || null; }, function (v) { ch('Place', function (z) { var auto = PLACES.some(function (p) { return z.name === p[1] || z.name.replace(/ \d+$/, '') === p[1]; }); z.place = v; if (v && auto) z.name = S.freeName(placeName(v), S.project.map.zones.filter(function (q) { return q !== z; })); }); }),
      bind(ui.choice, { label: 'Ground inside', tip: 'What your footsteps sound like in it', options: [[null, 'No change', 'Keeps the ground from outside']].concat(GROUNDS) }, function () { return Z().surface || null; }, function (v) { ch('Ground', function (z) { z.surface = v; }); }),
      h('div.pl-two', num('Meters across', 'Distance from the middle. Minus is left', function () { return Z().x; }, function (v) { ch('Position', function (z) { z.x = tidy(clampMap(v)); }, 'pos'); }), num('Meters down', 'Distance from the middle. Minus is up', function () { return Z().y; }, function (v) { ch('Position', function (z) { z.y = tidy(clampMap(v)); }, 'pos'); })),
      ui.button('Remove', { icon: 'trash', tip: 'Takes this area off the map', on: function () { removeZone(id); map.el.focus({ preventScroll: true }); } })];
  }

  function youPanel() {
    var sounds = [[null, 'No sound']].concat(S.project.sounds.map(function (s) { return [s.id, s.name]; })), place = h('span.note'), facing;
    function steps(label, fn, key) { S.change(label, function (p) { fn(p.steps); }, { key: key, what: 'steps', from: 'place' }); }
    function outside(k, v) { S.change(k === 'place' ? 'Place outside areas' : 'Ground outside areas', function (p) { p.drivers[k] = v; }, { what: 'drivers', from: 'place' }); recheckZone(); if (!SL.zoneAt(S.project.map.zones, S.live.at.x, S.live.at.y)[k]) S.live.set(k, v); }
    facing = bind(ui.slider, { label: 'Facing', tip: 'Which way you look. Sounds move between your ears as you turn', min: 0, max: 359, step: 1, value: 0, format: function (v) { return ['Up', 'Up right', 'Right', 'Down right', 'Down', 'Down left', 'Left', 'Up left'][Math.round(v / 45) % 8]; } }, function () { return Math.round(S.live.at.facing) % 360; }, function (v) { turnTo(v); });
    syncs.where = function () { var L = S.live.at; place.textContent = tidy(L.x) + ' m across, ' + tidy(L.y) + ' m down'; if (!facing.contains(document.activeElement) || drag || wasSpeed) facing.set(Math.round(L.facing) % 360); }; syncs.push(syncs.where);
    return [head('You', place), facing,
      h('div.pl-two', ui.button('Back to start', { icon: 'you', tip: 'Puts you back where the scene begins', on: function () { var l = S.project.map.listener; halt(); S.live.moveTo(l.x, l.y, l.facing); fitYou(); refresh(); } }), ui.button('Set as start', { icon: 'flag', tip: 'The scene will begin where you stand now', on: function () { var L = S.live.at; S.change('Set the start', function (p) { p.map.listener = { x: tidy(L.x), y: tidy(L.y), facing: Math.round(L.facing) }; }, { what: 'map', from: 'place' }); ui.toast('The scene now starts here'); } })),
      part('Footsteps'),
      bind(ui.toggle, { label: 'Play steps', tip: 'Hear your own feet while you walk' }, function () { return S.project.steps.on; }, function (v) { steps(v ? 'Footsteps on' : 'Footsteps off', function (s) { s.on = v; }); }),
      bind(ui.slider, { label: 'Step volume', tip: 'How loud your own steps are', min: 0, max: 1, step: .01, unit: '%', value: .7 }, function () { return S.project.steps.volume; }, function (v) { steps('Step volume', function (s) { s.volume = v; }, 'stepvol'); }),
      ui.button('Fill in all grounds', { icon: 'steps', tip: 'Adds a ready footstep sound for every ground that has none', on: fillGrounds }),
      h('div.pl-grounds', GROUNDS.map(function (g) { return h('div.pl-ground', bind(ui.select, { label: g[1], tip: 'The step sound on ' + g[1].toLowerCase(), options: sounds }, function () { return S.project.steps.surfaces[g[0]] || null; }, function (v) { steps('Steps on ' + g[1].toLowerCase(), function (s) { if (v) s.surfaces[g[0]] = v; else delete s.surfaces[g[0]]; }); }), ui.iconButton('play', 'Hear a step on ' + g[1].toLowerCase(), { on: function () { var s = S.sound(S.project.steps.surfaces[g[0]]); if (s) S.hear(s, { take: Math.random() * 4 | 0 }); else ui.toast('Pick a sound for ' + g[1].toLowerCase() + ' first'); } })); })),
      part('Outside the areas'),
      bind(ui.choice, { label: 'Place', tip: 'The echo where no area says otherwise', options: PLACES }, function () { return S.project.drivers.place || 'open'; }, function (v) { outside('place', v); }),
      bind(ui.choice, { label: 'Ground', tip: 'What you walk on where no area says otherwise', options: GROUNDS }, function () { return S.project.drivers.surface || 'grass'; }, function (v) { outside('surface', v); }),
      part('Map'),
      bind(ui.slider, { label: 'Map size', tip: 'How far the map reaches from side to side', min: 20, max: 300, step: 10, unit: 'm', value: 60 }, function () { return S.project.map.size; }, function (v) { S.change('Map size', function (p) { p.map.size = v; }, { key: 'mapsize', what: 'map', from: 'place' }); })];
  }
  function fitYou() { var L = S.live.at; if (sx(L.x) < 30 || sx(L.x) > W - 30 || sy(L.y) < 30 || sy(L.y) > H - 30) { view.x = L.x; view.y = L.y; } redraw(); }
  function fillGrounds() {
    var key = 'fill:' + SL.uid(), n = 0, want = GROUNDS.filter(function (g) { return !S.project.steps.surfaces[g[0]]; }), ids = {};
    want.forEach(function (g) { var r = SL.LIBRARY.find(function (l) { return l.id === 'step-' + g[0]; }); if (r) { ids[g[0]] = S.addSound(r, { pick: false, key: key }); n++; } });
    if (n) S.change('Fill in all grounds', function (p) { Object.keys(ids).forEach(function (k) { p.steps.surfaces[k] = ids[k]; }); p.steps.on = true; }, { key: key, what: 'steps' });
    ui.toast(n ? n + ' step sounds added. Walk around to hear them' : want.length ? 'There are no ready step sounds to add' : 'Every ground already has a sound');
  }

  /* ---- the rows of names above the map ---- */
  var chipFor = {}, chipKey = '';
  function rows() {
    var p = S.project.map, pk = picked(), all = p.items.map(function (i) { return [i.id, i.name, i.everywhere, i.muted]; }).concat(p.zones.map(function (z) { return [z.id, z.name, 'z' + z.shape]; })), k = JSON.stringify(all), was = document.activeElement && document.activeElement.getAttribute('data-id');
    if (k !== chipKey) {
      chipKey = k; chipFor = {}; var sky = [], land = [chip('you', 'You', 'you', function () { choose(null); fitYou(); })];
      p.items.forEach(function (i) { (i.everywhere ? sky : land).push(chip(i.id, i.name, i.muted ? 'mute' : null, function () { choose('item', i.id); show(S.item(i.id)); })); }); p.zones.forEach(function (z) { land.push(chip(z.id, z.name, z.shape === 'box' ? 'boxed' : 'round', function () { choose('zone', z.id); show(zoneBy(z.id)); })); });
      ui.fill(strip, sky.length ? sky : h('span.note', 'Rain, wind and other sounds with no fixed spot go here')); ui.fill(chips, land); if (was && chipFor[was]) chipFor[was].focus(); hint.hidden = p.items.length > 0;
    }
    Object.keys(chipFor).forEach(function (id) { chipFor[id].setAttribute('aria-pressed', id === (pk.kind === 'you' ? 'you' : pk.it.id)); });
  }
  function chip(id, text, icon, on) { return chipFor[id] = h('button.pl-chip', { type: 'button', 'data-id': id, onclick: on }, icon ? ui.icon(icon) : h('i'), h('span', text)); }
  function show(i) { if (i && !i.everywhere && (sx(i.x) < 20 || sx(i.x) > W - 20 || sy(i.y) < 20 || sy(i.y) > H - 20)) { view.x = i.x; view.y = i.y; } redraw(); }
  /* The small texts that follow the sound: about ten times a second while playing. */
  function paintLive() {
    var a = here(), t = placeName(a.place) + ', ' + (SL.SURFACES[a.surface] || 'Grass').toLowerCase(); if (status.textContent !== t) status.textContent = t; if (syncs.where) syncs.where();
    S.project.map.items.forEach(function (i) { var c = chipFor[i.id]; if (c) c.classList.toggle('live', heard(i) > 0); });
  }
  function refresh() { if (!visible) return; rows(); panel(); addBtn.disabled = !S.sound(S.pick.sound); paintLive(); redraw(); }
  function paintPlay() { var on = S.playing && S.playing !== 'music'; ui.fill(playBtn, ui.icon(on ? 'stop' : 'play'), h('span', on ? 'Stop map' : 'Play map')); playBtn.classList.toggle('red', !!on); }

  function build(el) {
    map = ui.canvas(draw); var c = map.el; c.tabIndex = 0; c.className = 'pl-canvas'; c.setAttribute('role', 'application'); c.setAttribute('aria-label', 'Map. Arrow keys move what is picked, or walk when you are picked. W A S D always walk.');
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', function (e) { e.preventDefault(); var q = spot(e); zoom(Math.exp(-SL.clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .008 : .002)), q.x, q.y); }, { passive: false }); c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    playBtn = h('button.btn', { type: 'button', tip: 'Plays everything on the map without the music', onclick: function () { if (S.playing && S.playing !== 'music') S.pause(); else S.play('map'); } });
    addBtn = ui.button('Add sound', { icon: 'plus', tip: 'Puts the sound picked in your list next to you', on: function () { S.placeSound(S.pick.sound); } }); walkBtn = ui.button('Walk here', { icon: 'walkto', tip: 'While this is on, tap the map and you walk there', on: function () { setWalkHere(!walkHere); } }); walkBtn.setAttribute('aria-pressed', false);
    var runBtn = h('button.pl-run', { type: 'button', 'aria-pressed': 'false', tip: 'Run instead of walk. Holding Shift does the same', onclick: function () { run = !run; runBtn.setAttribute('aria-pressed', run); } }, 'Run');
    strip = h('div.pl-chips', { role: 'group', 'aria-label': 'Sounds heard everywhere' }); chips = h('div.pl-chips', { role: 'group', 'aria-label': 'Things on the map' }); status = h('div.pl-status', { tip: 'The echo and the ground where you stand' }); hint = h('div.pl-hint', h('strong', 'Nothing on the map yet'), h('span', 'Drag a sound here from the list, or pick one and press Add sound'));
    box = h('div.pl-map', c, status, hint);
    panelEl = h('div.pl-panel', { 'aria-label': 'What is picked' });
    el.appendChild(h('div.pl', h('div.pl-left.stage',
      h('div.pl-bar', playBtn, addBtn, ui.button('Add round area', { icon: 'round', tip: 'A round spot with its own echo and ground, like a cave or a pond', on: function () { addZone('circle'); } }), ui.button('Add box area', { icon: 'boxed', tip: 'A room or a street with its own echo and ground', on: function () { addZone('box'); } }), walkBtn),
      h('div.pl-row', h('span.pl-label', { tip: 'These sound the same wherever you stand' }, 'Everywhere'), strip), h('div.pl-row', h('span.pl-label', { tip: 'Pick one to change it. Arrow keys move it, Delete removes it' }, 'On the map'), chips),
      h('div.pl-field', box,
        h('div.pl-pad', { role: 'group', 'aria-label': 'Walk' }, padButton('turnleft', 'turnleft', 'Turn left'), padButton('up', 'up', 'Walk up'), padButton('turnright', 'turnright', 'Turn right'), padButton('left', 'left', 'Walk left'), runBtn, padButton('right', 'right', 'Walk right'), h('span'), padButton('down', 'down', 'Walk down'), h('span')),
        h('div.pl-zoom', ui.iconButton('minus', 'Zoom out', { tip: 'See more of the map', on: function () { zoom(1 / 1.35); } }), ui.iconButton('plus', 'Zoom in', { tip: 'Look closer', on: function () { zoom(1.35); } }), ui.button('Show everything', { icon: 'fit', tip: 'Fits all sounds and areas in the picture', on: fit })))), panelEl));
    document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup); window.addEventListener('blur', halt); window.addEventListener('resize', redraw); document.addEventListener('visibilitychange', function () { if (document.hidden) halt(); });
    S.on('project', function (e) { if (e.what === 'all' && !S.canUndo() && !S.canRedo()) view.k = 0; if (e.what === 'all') recheckZone(); refresh(); }); S.on('pick', refresh); S.on('playing', function (on) { if (!on) halt(); paintPlay(); refresh(); }); S.on('light', refresh); S.on('dragsound', dropping); paintPlay();
  }
  /* A sound being dragged in from the list. */
  function dropping(e) {
    if (!visible || !S.dragging) { ghost = null; return; } var s = typeof S.dragging.sound === 'string' ? S.sound(S.dragging.sound) || SL.LIBRARY.find(function (l) { return l.id === S.dragging.sound; }) : S.dragging.sound; if (!s) return;
    function over(el) { var b = el.getBoundingClientRect(); return e.x >= b.left && e.x <= b.right && e.y >= b.top && e.y <= b.bottom && { px: e.x - b.left, py: e.y - b.top }; }
    var on = over(map.el), sky = !on && over(strip.parentNode); strip.parentNode.classList.toggle('drop', !!sky && e.state === 'move'); box.classList.toggle('drop', !!on && e.state === 'move'); ghost = null;
    if (e.state === 'move' && on) { on.name = S.dragging.name || s.name; on.far = (START[S.groupOf(s)] || [2, 20])[1]; ghost = on; }
    if (e.state === 'drop' && (on || sky)) { var id = on ? S.placeSound(s, wx(on.px), wy(on.py)) : S.placeSound(s, null, null, { everywhere: true }), i = S.item(id); map.el.focus({ preventScroll: true }); if (on && i && i.everywhere) ui.toast(i.name + ' is heard everywhere. Switch Everywhere off to give it a spot'); }
    redraw();
  }

  S.addTab({ id: 'place', label: 'Place', tip: 'Put sounds on a map around you, then walk through it', side: true, build: build, show: function () { visible = true; refresh(); }, hide: function () { halt(); setWalkHere(false); visible = false; ghost = drag = pinch = null; pts = {}; } });
})();
