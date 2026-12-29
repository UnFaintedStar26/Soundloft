/* Checks the Music area in a simulated page: node test/music.js [folder for pictures]. Skips when the page tool is not here. */
var fs = require('fs'), path = require('path'), tool = require('./page/find.js').page, shots = process.argv[2];
if (!fs.existsSync(tool)) { console.log('SKIP  the page tool is not on this computer'); process.exit(0); }
process.env.SOUNDLOFT = process.env.SOUNDLOFT || path.join(__dirname, '..');
var open = require(tool).open, bad = 0;
function ok(name, pass, more) { if (!pass) bad++; console.log((pass ? 'PASS  ' : 'FAIL  ') + name + (more === undefined ? '' : '  (' + more + ')')); }
/* A few small styles, used only while the real ones are missing. */
function standIn(SL) {
  if (Object.keys(SL.STYLES).length > 3) return;
  [['Calm', 'Quiet lake', 72, 'pentatonic'], ['Calm', 'Soft morning', 80, 'major'], ['Beats', 'Slow beats', 84, 'dorian'], ['Electronic', 'Night drive', 122, 'minor'], ['Dark', 'Empty halls', 64, 'phrygian'], ['Retro games', 'Pocket quest', 140, 'major']].forEach(function (a) {
    SL.style({ id: a[1].toLowerCase().replace(' ', '-'), name: a[1], group: a[0], tip: 'A test style', bpm: a[2], key: 0, scale: a[3], bars: 8, swing: 0, chords: ['1 6 4 5'], compose: function (c) {
      var V; c.on('drums'); c.track({ id: 'drums', name: 'Drums', role: 'drums', ins: 'kit-house', enter: .35, notes: c.drums({ grooves: [{ kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }] }) });
      c.on('bass'); c.track({ id: 'bass', name: 'Bass', role: 'bass', ins: 'bass-round', enter: .2, notes: c.bass({ pats: ['r---r-f-'] }) });
      c.on('chords'); V = c.voice({ lo: 52, hi: 72, n: 3 }); c.track({ id: 'chords', name: 'Chords', role: 'chords', ins: 'soft-keys', notes: c.hold(V) });
      c.on('lead'); c.track({ id: 'lead', name: 'Melody', role: 'lead', ins: 'lead-soft', enter: .5, notes: c.melody({ lo: 64, hi: 84, cells: ['x---x-x-', 'x-x-x---'], ends: ['x---....'] }) });
    } });
  });
}
/* The picture tool gives buttons in a row their full width, so write in the width a browser would give them. */
async function settle(p) {
  var pen = p.document.createElement('canvas').getContext('2d'), W = p.window.innerWidth;
  [['.mu-song', 26, 600, 15], ['.mu-ptabs button', 41, 600, 15], ['.mu-seg button', 27, 600, 14], ['.mu-stage .btn', 24, 600, 14], ['.mu-add .btn', 26, 600, 15], ['.mu-chips button', 26, 500, 14], ['.mu-knobs button', 26, 500, 14], ['.mu-stage .switch', 54, 500, 14], ['.mu-pair', 96, 500, 14], ['.mu-own > span', 1, 500, 14]].forEach(function (r) {
    p.document.querySelectorAll(r[0]).forEach(function (e) { if (W < 560 && /seg|zoom/.test(e.parentNode.className)) return; pen.font = r[2] + ' ' + r[3] + 'px Inter'; var small = e.querySelector('small'); e.style.width = Math.ceil(pen.measureText(e.textContent).width + r[1] + (e.querySelector('svg') && r[0] !== '.mu-pair' ? 25 : 0) + (small && small.textContent ? 6 : 0)) + 'px'; });
  });
  p.document.querySelectorAll('.mu-seg').forEach(function (e) { if (W >= 560) e.style.width = [].reduce.call(e.children, function (a, b) { return a + parseFloat(b.style.width); }, 2) + 'px'; });
  if (W >= 560) p.document.querySelectorAll('.mu-btns').forEach(function (e) { e.style.width = Math.min(W - (W > 1200 ? 288 : W > 820 ? 252 : 24), [].reduce.call(e.children, function (a, b) { return a + parseFloat(b.style.width) + 6; }, 0)) + 'px'; }); p.document.querySelectorAll('.mu-zoom').forEach(function (e) { if (W >= 560) e.style.width = '140px'; }); p.document.querySelectorAll('.mu-own').forEach(function (e) { e.style.width = e.lastChild.hidden ? '100px' : '315px'; }); p.document.querySelectorAll('.mu-ptabs').forEach(function (e) { var o = e.nextSibling, w = W - (W > 1200 ? 288 : W > 820 ? 252 : 24); e.style.flex = 'none'; e.style.width = (o.hidden || w < 700 ? w : w - 330) + 'px'; });
  p.document.querySelectorAll('.mu .slider .line').forEach(function (e) { if (W > 1200 && e.closest('.mu-rows')) return; e.style.cssText = 'display:block;position:relative;height:20px'; e.lastChild.style.cssText = 'position:absolute;right:0;top:0'; }); p.document.querySelectorAll('.mu-chips button').forEach(function (e) { e.style.height = '40px'; });
  await p.layout(); if (p.S.music.grid()) p.S.music.grid().redraw(); await p.sleep(80);
}
async function picture(p, file) { await settle(p); await p.shot(file); }
/* SIZES=1280x800,1024x768,400x800 node test/music.js folder   only takes pictures of one song at those sizes */
async function sizes() {
  for (var z of process.env.SIZES.split(',')) { var a = z.split('x').map(Number), q = await open({ width: a[0], height: a[1], touch: a[0] < 1100 }), S = q.S; q.window.Math.random = q.SL.rng(+process.env.SEED || 5); standIn(q.SL); S.go('music'); await q.sleep(60); var b = [].find.call(q.document.querySelectorAll('.mu-style'), function (e) { return e.textContent.indexOf(process.env.STYLE || 'House party') === 0; }) || q.document.querySelector('.mu-style'); b.click(); await q.sleep(1500); if (process.env.PART) S.choose('track', S.song(S.pick.song).tracks[+process.env.PART].id); await settle(q); S.music.grid().fit(process.env.FIT); await q.sleep(300); await q.shot(path.join(shots, z + '.png')); }
  process.exit(0);
}
(async function () {
  if (process.env.SIZES) return sizes();
  var p = await open({ width: 1280, height: 2000 }), S = p.S, SL = p.SL, d = p.document, w = p.window; standIn(SL); w.Math.random = SL.rng(11); S.load(SL.emptyProject()); S.go('music'); await p.sleep(80);
  function song() { return S.song(S.pick.song); } function track() { return song().tracks.find(function (t) { return t.id === S.pick.track; }); }
  function notes(t) { return JSON.stringify((t || track()).notes.map(function (n) { return [n.t, n.p, n.d].join(' '); }).sort()); }
  var pics = async function (n) { if (shots) await picture(p, path.join(shots, n + '.png')); };
  await pics('empty');
  var styles = [].slice.call(d.querySelectorAll('.mu-style')); ok('every style is on the menu', styles.length === Object.keys(SL.STYLES).length, styles.length);
  styles[3].click(); await p.sleep(1600); ok('tapping a style makes a song', S.project.songs.length === 1 && song().tracks.length > 1, song().name); ok('the first song plays in the scene', S.project.song === song().id);
  ok('it plays at once', S.playing === 'music' && S.live.player && S.live.player.id === song().id); await p.sleep(400); ok('the playhead moves', S.music.beat() > 0, S.music.beat()); ok('the bar is shown', /beat/.test(d.querySelector('.mu-where').textContent), d.querySelector('.mu-where').textContent);
  await settle(p); await pics('playing');
  var past = function () { return S.canUndo(); };

  /* notes by mouse */
  S.pause();   var g = S.music.grid(), view = d.querySelector('.mu-view'); S.choose('track', song().tracks.find(function (t) { return !SL.INSTRUMENTS[t.instrument].rows; }).id); await p.sleep(60); S.change('Room', function () { track().notes = track().notes.filter(function (n) { return n.t < 16; }); }, { what: 'music' }); g.fit(true); await p.sleep(40);
  function free() { var t = track(), steps = SL.SCALES[song().scale].steps, b, r, s; for (b = 1; b < 32; b++) for (r = 36; r < 100; r++) { if (steps.indexOf((r - song().key + 120) % 12) < 0) continue; s = g.spot(b, r); if (s[0] > 80 && s[0] < 900 && s[1] > 60 && s[1] < 240 && !t.notes.some(function (n) { return Math.abs(n.p - r) < 3 && n.t < b + 2.6 && n.t + n.d > b - .1; })) return [b, r]; } }
  function ev(type, x, y, more) { p.fire(view, type, 0, 0, Object.assign({ px: x, py: y }, more)); }
  function pull(x0, y0, x1, y1, more) { ev('pointerdown', x0, y0, more); for (var i = 1; i <= 5; i++) ev('pointermove', x0 + (x1 - x0) * i / 5, y0 + (y1 - y0) * i / 5, more); ev('pointerup', x1, y1, more); }
  var spot = free(), at = g.spot(spot[0], spot[1]), count = track().notes.length; ev('pointerdown', at[0] + 3, at[1]); ev('pointerup', at[0] + 3, at[1]); var n = g.picked()[0];
  ok('tap adds a note', track().notes.length === count + 1 && n && n.t === spot[0] && n.p === spot[1], n && n.t + ' ' + SL.noteName(n.p)); ok('the part is marked as edited', track().own === true && !d.querySelector('.mu-own').hidden);
  var one = past(), t0 = n.t, box = g.at(n); pull(box[0] + 2, box[1], box[0] + 2 + g.view.ppb, box[1]); ok('drag moves it one beat', n.t === t0 + 1, n.t); S.undo(); ok('one drag is one undo step', track().notes.some(function (q) { return q.p === spot[1] && q.t === t0; })); S.redo();
  n = track().notes.find(function (q) { return q.p === spot[1] && q.t === t0 + 1; }); box = g.at(n); var d0 = n.d; ev('pointerdown', box[0] + 3, box[1]); ev('pointerup', box[0] + 3, box[1]); box = g.at(n); pull(box[0] + box[2] - 2, box[1], box[0] + box[2] - 2 + g.view.ppb, box[1]); ok('dragging the end makes it longer', n.d === d0 + 1, n.d);
  g.tool('erase'); count = track().notes.length; box = g.at(n); ev('pointerdown', box[0] + 4, box[1]); ev('pointerup', box[0] + 4, box[1]); ok('erase removes it', track().notes.length === count - 1); S.undo(); ok('undo brings it back', track().notes.length === count);
  /* touch */
  var T = { pointerType: 'touch' }; g.tool('draw'); g.fit(); await p.sleep(40); spot = free(); at = g.spot(spot[0], spot[1]); count = track().notes.length; ev('pointerdown', at[0] + 3, at[1], T); ok('a finger down adds nothing yet', track().notes.length === count); ev('pointerup', at[0] + 3, at[1], T); ok('a tap by finger adds a note', track().notes.length === count + 1);
  var view0 = g.view.x, ppb = g.view.ppb; ev('pointerdown', 300, 120, T); ev('pointerdown', 500, 120, Object.assign({ pointerId: 2 }, T)); ev('pointermove', 100, 120, T); ev('pointermove', 600, 120, Object.assign({ pointerId: 2 }, T)); ev('pointerup', 100, 120, T); ev('pointerup', 600, 120, Object.assign({ pointerId: 2 }, T)); ok('two fingers zoom and add nothing', g.view.ppb > ppb * 1.5 && track().notes.length === count + 1, (g.view.ppb / ppb).toFixed(2) + 'x');
  g.tool('pick'); view0 = g.view.x; at = [600, 45]; pull(view0 > 1 ? 500 : 700, 45, 600, 45, T); ok('dragging in Pick scrolls', g.view.x !== view0); g.fit(true); g.tool('box'); pull(62, 30, 1000, 268); ok('a box picks several', g.picked().length > 3, g.picked().length);
  /* tools */
  var btn = function (t) { return p.byText(t, '.mu-stage button'); }; g.tool('pick'); btn('Pick all').click(); count = track().notes.length; var was = notes(); d.querySelector('[aria-label="One octave up"]').click(); ok('octave up moves the picked notes', track().notes.every(function (q) { return q.p <= 115; }) && notes() !== was); S.undo(); ok('and undoes', notes() === was);
  btn('Duplicate bar').click(); ok('duplicate bar', past() === 'Duplicate bar'); S.undo(); btn('Clear part').click(); ok('clear part', track().notes.length === 0); S.undo(); ok('clear undone', track().notes.length === count);
  function key(k, m) { view.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, m))); }
  view.focus(); key('Escape'); key('ArrowRight'); key('ArrowUp'); count = track().notes.length; key('Enter'); var kp = g.picked()[0]; ok('Enter adds or picks at the cursor', !!kp); t0 = kp.t; key('ArrowRight'); ok('arrows move it', kp.t === t0 + .25, d.querySelector('.mu-said').textContent); d0 = kp.d; key('ArrowRight', { shiftKey: true }); ok('Shift and arrow changes length', kp.d > d0); count = track().notes.length; key('Delete'); ok('Delete removes it', track().notes.length === count - 1);
  /* sliders keep hand edits */
  await S.music.play(); await p.sleep(200);   await settle(p); await pics('edited'); var mine = notes(), mineId = track().id, others = JSON.stringify(song().tracks.filter(function (t) { return t.id !== mineId; }).map(notes)); var sl = [].slice.call(d.querySelectorAll('.mu-shape .slider')); p.drag(sl[1].querySelector('.track'), .5, .5, 1, .5); p.drag(sl[0].querySelector('.track'), .5, .5, .95, .5); await p.sleep(1200);
  ok('sliders change the other parts', JSON.stringify(song().tracks.filter(function (t) { return t.id !== mineId; }).map(notes)) !== others, JSON.stringify(song().sliders).slice(0, 60)); ok('hand edits stay as they were', notes(song().tracks.find(function (t) { return t.id === mineId; })) === mine); ok('still playing', !!S.live.player && S.music.beat() !== null);
  p.byText('New idea', '.mu-shapebox button').click(); await p.sleep(900); ok('new idea keeps hand edits', notes(song().tracks.find(function (t) { return t.id === mineId; })) === mine);
  S.pause(); await p.sleep(80); ev('pointerdown', g.spot(8, 60)[0] + 2, 10); ev('pointerup', g.spot(8, 60)[0] + 2, 10); var begin = S.music.from(); await S.music.play(); await p.sleep(250); ok('play starts at the chosen beat', begin > 0 && S.music.beat() >= begin && S.music.beat() < begin + 3, begin + ' then ' + S.music.beat());
  /* the mix */
  var row = d.querySelector('.mu-rows .mu-part'), first = song().tracks[0]; row.querySelector('[aria-label^=Mute]').click(); ok('mute', song().tracks[0].muted === true); row.querySelector('[aria-label^=Mute]').click(); row.querySelector('[aria-label^=Solo]').click(); await p.sleep(60); ok('solo', S.live.player.solo === first.id); row.querySelector('[aria-label^=Solo]').click(); await p.sleep(60); ok('solo off', !S.live.player.solo);
  S.choose('track', mineId); await p.sleep(40); p.byText('Piano', '.mu-chips button').click(); await p.sleep(900); ok('instrument change', track().instrument === 'piano'); p.drag(d.querySelectorAll('.mu-shape')[1].querySelector('.track'), .5, .5, .2, .5); await p.sleep(900); ok('speed is heard and kept', song().bpm < 90 && song().fixed.bpm, song().bpm); p.byText('Small change', '.mu-shapebox button').click(); await p.sleep(900); ok('instrument stays after a rewrite', track().instrument === 'piano');
  p.byText('Let the style write it again').click(); await p.sleep(900); ok('the style can write it again', !track().own && notes() !== mine && track().notes.length > 0);
  var parts = song().tracks.length; p.byText('Pad', '.mu-add button').click(); await p.sleep(300); ok('add a part', song().tracks.length === parts + 1 && track().notes.length > 0, track().name + ' ' + track().notes.length + ' notes'); d.querySelector('.mu-rows [aria-label^=Remove]').click(); p.byText('Small change', '.mu-shapebox button').click(); await p.sleep(900); ok('a removed part stays away', song().tracks.length === parts && !song().tracks.some(function (t) { return t.id === first.id; }));
  /* a drum grid */
  if (!song().tracks.some(function (t) { return SL.INSTRUMENTS[t.instrument].rows; })) p.byText('Drums', '.mu-add button').click(); await p.sleep(200); var kit = song().tracks.find(function (t) { return SL.INSTRUMENTS[t.instrument].rows; }); S.choose('track', kit.id); await p.sleep(60); g.fit(true); await p.sleep(40); g.tool('draw'); var free2 = null; for (var b = 0; b < 16 && !free2; b += .25) if (!track().notes.some(function (q) { return q.p === 'tom1' && Math.abs(q.t - b) < .6; })) free2 = b; at = g.spot(free2, 'tom1'); count = track().notes.length; ev('pointerdown', at[0] + 2, at[1]); ev('pointerup', at[0] + 2, at[1]); await p.sleep(20); ok('drum hit added on its row', track().notes.length === count + 1 && g.picked()[0].p === 'tom1'); ok('drum parts only offer kits', [].every.call(d.querySelectorAll('.mu-chips button'), function (q) { return /kit/i.test(q.textContent) || Object.keys(SL.INSTRUMENTS).some(function (k) { return SL.INSTRUMENTS[k].rows && SL.INSTRUMENTS[k].name === q.textContent; }); }));
  await settle(p); await pics('drums');
  /* a full song stays quick */
  mineId = song().tracks.find(function (t) { return !SL.INSTRUMENTS[t.instrument].rows; }).id;
  S.change('Big', function () { var q = song().tracks.find(function (t) { return t.id === mineId; }), i; song().bars = 16; q.notes = []; for (i = 0; i < 400; i++) q.notes.push({ t: i * .16 % 64, d: .3, p: 48 + i * 7 % 36, v: .7 }); }, { what: 'music' }); S.choose('track', mineId); g.fit(true); await p.sleep(80); var a = performance.now(); for (var i = 0; i < 100; i++) g.frame(); a = (performance.now() - a) / 100; ok('a frame of a 400 note song is quick', a < 6, a.toFixed(2) + ' ms here'); await pics('big');
  d.querySelector('.mu-trans').children[1].click(); ok('stop', S.playing === false); S.play('all'); await p.sleep(120); ok('the top Play uses the scene song again', S.live.songPick === undefined); S.pause();
  /* change style, key and bars with an edited part */
  S.choose('song', song().id); S.choose('track', song().tracks.find(function (t) { return !SL.INSTRUMENTS[t.instrument].rows; }).id); S.change('Mine', function () { var q = track(); song().bars = 4; q.own = true; q.notes = [{ t: 0, d: 1, p: 60 + song().key, v: .8 }, { t: 9, d: 1, p: 67 + song().key, v: .8 }]; }, { what: 'music' }); mineId = track().id; var k0 = song().key, scale = song().scale;
  function choose(label, i) { var e = d.querySelector('.mu-shape select[aria-label=' + label + ']'); e.selectedIndex = i; e.dispatchEvent(new w.Event('change')); return p.sleep(80); }
  function mineNow() { return song().tracks.find(function (t) { return t.id === mineId; }); }
  await choose('Key', (k0 + 2) % 12); ok('a new key carries edited notes along', mineNow().notes[0].p === 62 + k0 && song().key === (k0 + 2) % 12); await choose('Bars', 5); ok('more bars repeat edited notes', song().bars === 8 && mineNow().notes.length === 4, mineNow().notes.map(function (n) { return n.t; }).join(' '));
  mine = notes(mineNow()); count = S.project.songs.length; p.byText('Change this song', '.mu-styles button').click(); styles = [].slice.call(d.querySelectorAll('.mu-style')); var to = styles.find(function (e) { return e.getAttribute('aria-pressed') !== 'true'; }), old = song().style; to.click(); await p.sleep(1500); ok('Change this song restyles it and keeps edits', S.project.songs.length === count && song().style !== old && notes(mineNow()) === mine, old + ' to ' + song().style);
  S.pause(); p.byText('Empty song').click(); await p.sleep(60); ok('empty song opens with one empty part', song().tracks.length === 1 && !song().tracks[0].notes.length); d.querySelector('.mu-meta [aria-label=Duplicate]').click(); d.querySelector('.mu-meta [aria-label=Remove]').click(); ok('duplicate and remove a song', S.project.songs.length === count + 1);
  while (S.project.songs.length) d.querySelector('.mu-meta [aria-label=Remove]').click(); ok('no songs left shows the empty page', !d.querySelector('.mu-empty').hidden && S.project.song === null); S.undo(); ok('undo brings the song back', !!song() && d.querySelector('.mu-empty').hidden);
  ok('no page errors', !p.errors.length, p.errors.length); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
