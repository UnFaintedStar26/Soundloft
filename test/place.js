/* Checks the Place area in a simulated page. Skipped until the page helper is set up: test/README.md. */
const fs = require('fs'), tool = require('./page/find.js').page;
if (!fs.existsSync(tool)) { console.log('SKIP place: no page tool on this machine'); process.exit(0); }
const { open } = require(tool); let bad = 0;
function ok(name, v, extra) { if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + name + (extra === undefined ? '' : '  (' + extra + ')')); }
async function run(touch) {
  const who = touch ? 'touch: ' : 'mouse: ', p = await open({ width: touch ? 1024 : 1280, height: touch ? 768 : 800, touch }), { S, SL, window: w, document: d } = p;
  const key = (k, type = 'keydown', el = d.body, o = {}) => el.dispatchEvent(new w.KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, ...o })), items = () => S.project.map.items, el = q => d.querySelector(q), txt = t => p.byText(t);
  /* Stand-ins so this check does not depend on the library. */
  SL.maker({ id: 'test-hiss', name: 'Test hiss', group: 'Nature', tip: '', loop: true, settings: {}, make: (s, x) => { const b = new Float32Array(x.n(1)); for (let i = 0; i < b.length; i++) b[i] = x.rnd() * 2 - 1; return b; } });
  [['t-rain', 'Test rain', 'Weather', 'test-hiss'], ['t-fire', 'Test fire', 'Fire', 'test-hiss'], ['t-coin', 'Test coin', 'Pickups and rewards', 'scratch'], ['t-owl', 'Test owl', 'Animals', 'scratch']].forEach(q => SL.ready({ id: q[0], name: q[1], group: q[2], maker: q[3], settings: {} }));
  Object.keys(SL.SURFACES).forEach(k => { if (!SL.LIBRARY.some(l => l.id === 'step-' + k)) SL.ready({ id: 'step-' + k, name: 'Step ' + k, group: 'Footsteps', maker: 'scratch', settings: {} }); });
  S.load(SL.emptyProject()); S.go('place'); await p.layout();

  const rain = S.item(S.placeSound('t-rain')), coin = S.item(S.placeSound('t-coin')), owl = S.item(S.placeSound('t-owl')); await p.sleep(60);
  ok(who + 'weather goes in as everywhere, looping', rain.everywhere && rain.mode === 'loop'); ok(who + 'pickup waits for a trigger, animal plays now and then', coin.mode === 'once' && owl.mode === 'repeat' && !coin.everywhere);
  ok(who + 'new sounds land near you, apart', Math.hypot(coin.x, coin.y) < 9 && Math.hypot(coin.x - owl.x, coin.y - owl.y) > 2.4); const n0 = S.project.sounds.length; S.placeSound('t-owl'); ok(who + 'a library sound is only added once', S.project.sounds.length === n0 && items().length === 4); S.undo(); ok(who + 'undo a placed sound', items().length === 3);

  /* The map tells where things are drawn only through behaviour, so work out the scale by dropping two sounds. */
  const c = el('.pl-canvas'), b = () => c.getBoundingClientRect(), drop = (px, py, id = 't-fire') => { S.dragging = { sound: SL.LIBRARY.find(l => l.id === id), name: 'x' }; S.emit('dragsound', { x: b().left + px, y: b().top + py, state: 'move' }); S.emit('dragsound', { x: b().left + px, y: b().top + py, state: 'drop' }); S.dragging = null; return items()[items().length - 1]; };
  txt('Show everything').click(); await p.sleep(60); const a1 = drop(300, 260), a2 = drop(420, 260), k = 120 / (a2.x - a1.x), at = i => ({ px: 300 + (i.x - a1.x) * k, py: 260 + (i.y - a1.y) * k });
  ok(who + 'dropping lands at the pointer', items().length === 5 && Math.abs(a1.y - a2.y) < .01 && k > 2, k.toFixed(1) + ' px per meter');
  const g = el('.pl-chips').getBoundingClientRect(); S.dragging = { sound: 't-coin', name: 'x' }; S.emit('dragsound', { x: g.left + 10, y: g.top + 10, state: 'drop' }); S.dragging = null; ok(who + 'dropping on the strip makes it everywhere', items().length === 6 && items()[5].everywhere); S.undo();
  const press = (from, to) => { p.fire(c, 'pointerdown', 0, 0, from); if (to) for (let i = 1; i <= 5; i++) p.fire(c, 'pointermove', 0, 0, { px: from.px + (to.px - from.px) * i / 5, py: from.py + (to.py - from.py) * i / 5 }); p.fire(c, 'pointerup', 0, 0, to || from); };
  let q = at(a1), id = a1.id, x0 = a1.x; press(q); ok(who + 'tap picks a sound', S.pick.item === id); press(q, { px: q.px + 40, py: q.py + 40 }); let i = S.item(id); ok(who + 'drag moves a sound', Math.abs(i.x - x0 - 40 / k) < .15); S.undo(); i = S.item(id); ok(who + 'one undo takes the drag back', Math.abs(i.x - x0) < .01);
  q = at(i); let f0 = i.far, hx = Math.min(q.px + f0 * k, Math.max(q.px + 60, b().width - 14)); press({ px: hx, py: q.py }, { px: hx - 50, py: q.py }); i = S.item(id); ok(who + 'dragging the outer ring changes heard until', Math.abs(f0 - i.far - 50 / k) < .6, f0 + ' to ' + i.far);
  let v = Math.max(i.near * k, 30) * Math.SQRT1_2, n1 = i.near; press({ px: q.px + v, py: q.py - v }, { px: q.px + v + 40, py: q.py - v - 40 }); i = S.item(id); ok(who + 'dragging the inner ring changes full volume', i.near > n1, n1 + ' to ' + i.near);

  x0 = i.x; key('ArrowRight', 'keydown', c); ok(who + 'arrows nudge the picked sound', Math.abs(S.item(id).x - x0 - .5) < .11); key('Delete', 'keydown', c); ok(who + 'Delete removes it', !S.item(id)); S.undo(); ok(who + 'and undo brings it back', !!S.item(id));
  S.choose('item', id); txt('Mute').click(); ok(who + 'mute', S.item(id).muted); txt('Solo').click(); ok(who + 'solo', S.live.solo === id); txt('Solo').click(); ok(who + 'solo off', S.live.solo === null);
  txt('Now and then').click(); ok(who + 'play mode', S.item(id).mode === 'repeat' && !el('.pl-panel').textContent.includes('undefined')); txt('Everywhere').click(); ok(who + 'everywhere switch', S.item(id).everywhere); txt('Everywhere').click(); txt('Duplicate').click(); ok(who + 'duplicate', items().length === 6 && S.pick.item !== id); txt('Remove').click(); ok(who + 'remove', items().length === 5);

  /* Areas */
  S.live.moveTo(0, 0, 0); txt('Add round area').click(); let z = S.project.map.zones[0]; ok(who + 'round area', z.shape === 'circle' && z.place === 'cave' && S.pick.zone === z.id); txt('Forest').click(); z = S.project.map.zones[0]; ok(who + 'area place and its name', z.place === 'forest' && z.name === 'Forest'); txt('Dry leaves').click(); ok(who + 'area ground', S.project.map.zones[0].surface === 'leaves');
  txt('Add box area').click(); ok(who + 'box area', S.project.map.zones[1].shape === 'box'); txt('Remove').click(); ok(who + 'remove area', S.project.map.zones.length === 1);

  /* Walking */
  await p.layout(); el('.pl-chip[data-id=you]').click(); txt('Fill in all grounds').click(); ok(who + 'fill in all grounds', Object.keys(S.project.steps.surfaces).length === Object.keys(SL.SURFACES).length); let steps = 0; S.live.on('step', () => steps++);
  S.live.moveTo(0, 0, 90); const up = el('[aria-label="Walk up"]'); p.fire(up, 'pointerdown'); await p.sleep(1500); ok(who + 'the pad walks', S.live.at.y < -1.5 && S.live.values.speed === .5, 'y ' + S.live.at.y.toFixed(1)); ok(who + 'you face the way you go', Math.min(S.live.at.facing, 360 - S.live.at.facing) < 5); p.fire(w.document.body, 'pointerup'); await p.sleep(80); ok(who + 'letting go stops', S.live.values.speed === 0); ok(who + 'footsteps play', steps > 0, steps + ' steps');
  txt('Run').click(); key('d'); await p.sleep(200); ok(who + 'D runs right', S.live.at.x > .4 && S.live.values.speed === 1, S.live.at.x.toFixed(1)); w.dispatchEvent(new w.Event('blur')); await p.sleep(60); ok(who + 'losing focus stops', S.live.values.speed === 0); key('d', 'keyup');
  key('ArrowLeft', 'keydown', c); await p.sleep(100); ok(who + 'arrows walk when you are picked', S.live.values.speed === 1); S.go('make'); ok(who + 'leaving the tab stops', S.live.values.speed === 0); key('ArrowLeft', 'keyup', c); S.go('place');
  txt('Walk here').click(); const from = { ...S.live.at }; press({ px: b().width / 2 + 120, py: b().height / 2 }); await p.sleep(400); ok(who + 'tap to walk', Math.hypot(S.live.at.x - from.x, S.live.at.y - from.y) > 1); txt('Walk here').click(); await p.sleep(60); ok(who + 'and it stops when switched off', S.live.values.speed === 0);
  S.live.moveTo(z.x, z.y); await p.sleep(200); ok(who + 'walking into an area changes place and ground', S.live.values.place === 'forest' && S.live.values.surface === 'leaves'); S.live.moveTo(z.x + 25, z.y); await p.sleep(200); ok(who + 'and back outside', S.live.values.place === 'open' && S.live.values.surface === 'grass');
  txt('Set as start').click(); ok(who + 'set as start', Math.abs(S.project.map.listener.x - S.live.at.x) < .1); S.live.moveTo(0, 0); txt('Back to start').click(); ok(who + 'back to start', Math.abs(S.project.map.listener.x - S.live.at.x) < .01);

  /* Playing */
  txt('Play map').click(); await p.sleep(700); ok(who + 'play map', S.playing === 'map' && S.live.voices.length > 0 && el('.pl-chip.live')); txt('Stop map').click(); ok(who + 'stop map', !S.playing);
  if (touch) { const two = (id, px, py, t) => p.fire(c, t, 0, 0, { px, py, pointerId: id }), d1 = () => { const u = drop(200, 200), r = drop(300, 200), z = 100 / (r.x - u.x); S.undo(); S.undo(); return z; }; const z0 = d1(); two(1, 200, 200, 'pointerdown'); two(2, 300, 200, 'pointerdown'); two(2, 400, 200, 'pointermove'); two(1, 200, 200, 'pointerup'); two(2, 400, 200, 'pointerup'); const z1 = d1(); ok(who + 'pinch zooms', z1 / z0 > 1.8 && z1 / z0 < 2.2, (z1 / z0).toFixed(2)); }
  txt('Show everything').click(); S.choose('item', id); txt('React to weather or time').click(); ok(who + 'shortcut to React', S.tab === 'react' && S.pick.item === id); ok(who + 'no page errors', p.errors.length === 0); const e = p.errors.length; p.errors.length = 0; p.window.close(); return e;
}
(async () => { await run(false); await run(true); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
