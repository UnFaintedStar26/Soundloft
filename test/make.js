/* Checks the sounds column and the Make area in a stand-in page. Run: node test/make.js. Set-up: test/README.md */
const tool = require('./page/find.js').page;
if (!require('fs').existsSync(tool)) { console.log('SKIP no page tool here'); process.exit(0); }
const { open } = require(tool);
let bad = 0; const ok = (name, yes, more) => { if (!yes) bad++; console.log((yes ? 'PASS ' : 'FAIL ') + name + (yes || more === undefined ? '' : ' (' + more + ')')); };
(async () => {
  const p = await open({ width: 1280, height: 800 }), { S, SL, window: w, document: doc } = p, $ = (q) => doc.querySelector(q), $$ = (q) => [...doc.querySelectorAll(q)], snd = () => S.sound(S.pick.sound), until = async (f, ms = 6000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await p.sleep(30); return !!f(); };
  /* Stand-ins so the check does not depend on what the library holds. */
  SL.maker({ id: 'tt-hum', name: 'Test hum', group: 'Machines', tip: 'Test', loop: true, settings: { size: { label: 'Size', tip: 'Test', value: .5, min: 0, max: 1, step: .01, unit: '%', section: 'Body' } }, make: (s, x) => { const n = x.n(2), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = Math.sin(i * (.01 + s.size * .02)) * .4; return b; } });
  SL.ready({ id: 'tt-one', name: 'Zebra hum', group: 'Machines', maker: 'tt-hum', settings: { size: .3 }, tags: ['stripy'] });
  for (let i = 0; i < 80; i++) SL.ready({ id: 'tt-' + i, name: 'Filler ' + i, group: 'Retro', maker: 'scratch', settings: { note: 40 + i % 40 }, tags: ['fillword'] });
  const heard = [], drags = []; S.on('hearing', (e) => heard.push(e)); S.on('dragsound', (e) => drags.push([e.state, S.dragging && S.dragging.name, e.x])); const placed = []; const realPlace = S.placeSound; S.placeSound = (id) => placed.push(id);
  S.load(SL.emptyProject()); S.go('make'); S.showSounds('library'); await p.sleep(50);
  ok('empty project shows the big choice', !$('.mk-none').hidden && $('.mk-full').hidden);
  ok('group buttons with counts', $$('.sd-groups button').length > 1 && $$('.sd-groups i').every((e) => +e.textContent > 0));

  /* library */
  const box = $('.sd-search input'), type = async (v) => { box.value = v; box.dispatchEvent(new w.Event('input', { bubbles: true })); await p.sleep(180); };
  await type('zeb'); ok('search finds by name', $$('.sd-half:not([hidden]) .sd-row').length === 1);
  await type('stripy hum'); ok('search finds by tag and name', $$('.sd-half:not([hidden]) .sd-row').length === 1);
  await type('qqqq'); ok('search with no match says so', /Nothing called that/.test($('.sd-half:not([hidden])').textContent));
  let t = performance.now(); await type('fillword'); ok('80 matches shows 60 and a button for the rest', $$('.sd-half:not([hidden]) .sd-row').length === 60 && !!p.byText('Show all 80')); p.byText('Show all 80').click(); ok('show all', $$('.sd-half:not([hidden]) .sd-row').length === 80);
  await type('zeb'); await p.layout(); p.tap($('.sd-half:not([hidden]) .sd-name')); ok('tapping a library name plays it as a loop', await until(() => heard.length === 1) && heard[0].loop); ok('its button turns to stop', $('.sd-half:not([hidden]) .sd-play').getAttribute('aria-label') === 'Stop Zebra hum'); $('.sd-half:not([hidden]) .sd-play').click(); ok('and stops', S.listening() === null);
  $('.sd-add').click(); ok('add from library', S.project.sounds.length === 1 && snd().name === 'Zebra hum' && $('.sd-add').textContent === 'Added'); ok('make area opens it', $('.mk-name').value === 'Zebra hum' && !$('.mk-full').hidden);

  /* knobs */
  await p.sleep(300); await p.layout(); const knob = (label) => $(`.mk .dial[aria-label="${label}"]`); let k = knob('Size');
  heard.length = 0; p.drag(k, .5, .9, .5, -.6); ok('dragging a knob changes the sound', snd().settings.size > .4, snd().settings.size); ok('and it plays afterwards', await until(() => heard.length)); const n = heard.length;
  p.drag(k, .5, .9, .5, .2); ok('a running loop is updated, not left behind', await until(() => heard.length > n)); ok('only one version keeps sounding', S.live.voices.filter((v) => v.tag === 'hear' && !v.ended).length === 1); p.byText('Stop').click();
  let v = snd().settings.size; k.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); ok('arrow key turns a knob', snd().settings.size < v);
  const val = k.parentNode.querySelector('.val'); val.click(); const inp = k.parentNode.querySelector('.val-edit'); inp.value = '12%'; inp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); ok('typing a value', Math.abs(snd().settings.size - .12) < .001 && k.getAttribute('aria-valuenow') === '0.12');
  ok('finishing knobs are there', !!knob('Cut highs')); knob('Cut highs').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true })); ok('finishing knob is saved', snd().finish.high > .1);
  S.undo(); ok('undo puts sound and knob back', !snd().finish.high && knob('Cut highs').getAttribute('aria-valuenow') === '0'); S.redo(); ok('redo', snd().finish.high > .1 && +knob('Cut highs').getAttribute('aria-valuenow') > .1);

  /* quick changes and compare */
  let was = JSON.stringify(snd().settings); p.byText('Surprise me').click(); ok('surprise me', JSON.stringify(snd().settings) !== was); was = snd().settings.size; p.byText('Small change').click(); ok('small change stays close', Math.abs(snd().settings.size - was) <= .201); was = snd().seed; p.byText('New take').click(); ok('new take', snd().seed !== was);
  heard.length = 0; p.byText('Hear original').click(); ok('hear original', await until(() => heard.some((e) => /~first$/.test(e.id)))); p.byText('Go back to original').click(); ok('go back to original', Math.abs(snd().settings.size - .3) < 1e-6 && !snd().finish.high && p.byText('Go back to original').disabled);
  p.byText('Surprise me').click(); p.byText('Reset').click(); ok('reset', snd().settings.size === .5);
  const name = $('.mk-name'); name.value = 'My hum'; name.dispatchEvent(new w.Event('input', { bubbles: true })); name.dispatchEvent(new w.Event('change', { bubbles: true })); ok('rename reaches the list', (S.showSounds('project'), $('.sd-row b').textContent === 'My hum'));
  $('.mk-side .mk-kind[data-maker=scratch]').click(); ok('start from another kind keeps a chosen name', snd().maker === 'scratch' && snd().name === 'My hum' && !!knob('Slide')); S.undo(); ok('undo the kind', snd().maker === 'tt-hum' && !!knob('Size'));
  heard.length = 0; const sw = $$('.mk .switch').find((b) => b.textContent === 'Play after each change'); await p.sleep(400); S.listenStop(); await p.sleep(200); heard.length = 0; sw.click(); p.byText('Surprise me').click(); await p.sleep(600); ok('play after each change can be off', heard.length === 0); sw.click();

  /* list */
  p.byText('Duplicate').click(); ok('duplicate', S.project.sounds.length === 2 && snd().name === 'My hum 2'); S.choose('sound', S.project.sounds[0].id);
  $('.sd-row.picked .sd-more .icon:last-child').click(); ok('delete picks the neighbour and says how to undo', S.project.sounds.length === 1 && snd().name === 'My hum 2' && /Undo brings it back/.test(doc.body.textContent)); S.undo(); ok('undo brings it back', S.project.sounds.length === 2 && $$('.sd-half:not([hidden]) .sd-row').length === 2);

  /* recordings */
  S.files.rec = { channels: [new Float32Array(44100).map((x, i) => Math.sin(i / 20) * .3)], sr: 44100 }; const rid = S.addSound({ name: 'My door', kind: 'file', audio: 'rec', loop: false, seconds: 1 }, { copy: true }); await p.sleep(200);
  ok('a recording shows finishing only', !knob('Size') && !!knob('Fade in') && /recording/i.test($('.mk-file').textContent)); $$('.mk-move .switch')[0].click(); ok('loop on a recording is saved', S.sound(rid).loop === true); heard.length = 0; p.byText('Play sound').click(); ok('a recording plays', await until(() => heard.length)); S.listenStop();

  /* dragging to the map */
  S.go('place'); await p.sleep(50); $('.work').hidden = true; await p.layout(); ok('add to map shows in Place', $('.side').classList.contains('sd-place')); $('.sd-half:not([hidden]) .sd-map').click(); ok('add to map', placed.length === 1);
  let row = $('.sd-half:not([hidden]) .sd-row'); p.fire(row, 'pointerdown', .4, .5); for (let i = 1; i < 8; i++) p.fire(row, 'pointermove', .4 + i * .3, .5); ok('ghost follows the pointer', !!$('.sd-ghost')); p.fire(row, 'pointerup', 2.5, .5);
  ok('drag sends move then drop', drags.length > 3 && drags[0][0] === 'move' && drags[drags.length - 1][0] === 'drop' && drags[0][1] === 'My hum'); ok('and tidies up', !$('.sd-ghost') && !S.dragging);
  drags.length = 0; const touch = { pointerType: 'touch' }; p.fire(row, 'pointerdown', .4, .5, touch); for (let i = 1; i < 8; i++) p.fire(row, 'pointermove', .4, .5 + i * .4, touch); p.fire(row, 'pointermove', 2, 3, touch); p.fire(row, 'pointerup', 2, 3, touch); ok('scrolling by touch does not drag', drags.length === 0);
  p.fire(row, 'pointerdown', .4, .5, touch); for (let i = 1; i < 6; i++) p.fire(row, 'pointermove', .4 + i * .1, .5, touch); doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); ok('a sideways pull drags, Escape cancels', drags.length > 0 && drags[drags.length - 1][0] === 'cancel');

  /* every kind opens */
  $('.work').hidden = false;
  S.placeSound = realPlace; S.go('make'); let broke = []; for (const id of Object.keys(SL.MAKERS)) { try { S.newSound(id); if (!$('.mk-main .dial')) broke.push(id); } catch (e) { broke.push(id + ' ' + e.message); } } ok('every kind of sound opens', !broke.length, broke.join(', ')); S.load(SL.emptyProject()); ok('back to the big choice', !$('.mk-none').hidden);
  t = performance.now(); for (let i = 0; i < 200; i++) S.project.sounds.push({ id: 'z' + i, name: 'Sound ' + i, maker: 'scratch', settings: SL.cleanSettings(SL.MAKERS.scratch.settings), seed: 1, finish: {} }); S.showSounds('project'); t = performance.now() - t; ok('200 rows appear quickly (' + Math.round(t) + ' ms here)', t < 1500); t = performance.now(); S.choose('sound', 'z9'); t = performance.now() - t; ok('picking among 200 (' + Math.round(t) + ' ms here)', t < 400);
  ok('no page errors', !p.errors.length, p.errors[0]); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); if (bad) p.errors.push('x'); await p.sleep(200); p.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
