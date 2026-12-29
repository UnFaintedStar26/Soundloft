/* Builds the frame: top bar, tabs, sounds list and the work area. Loaded last. */
(function () {
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio, app = document.getElementById('app');
  var LOGO = '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M1 12.500L13 2l12 10.500V24H1z" fill="#fff"/><path d="M6 14v5M10 11v11M14 13.500v6M18 10.500v12" transform="translate(1 -1.500)" stroke="#ce3029" stroke-width="2.600" stroke-linecap="round"/></svg>';
  var brand = h('div.brand'); brand.innerHTML = LOGO; brand.appendChild(h('span', 'Soundloft'));
  var tabs = h('nav.tabs', { role: 'tablist', 'aria-label': 'Work areas' }), go = h('button.go', { type: 'button', id: 'go' }), bar = h('i'), meter = h('div.meter', { tip: 'How loud the sound going to your speakers is. Red means the safety limiter is holding it down' }, bar);
  var undo = ui.iconButton('undo', 'Undo', { on: function () { S.undo(); } }), redo = ui.iconButton('redo', 'Do it again', { on: function () { S.redo(); } });
  var volume = ui.slider({ label: 'Volume', tip: 'Loudness of everything. A limiter keeps it safe at any setting', min: 0, max: 1, step: .01, unit: '%', value: .8 }, S.project.volume, function (v) { S.change('Volume', function (p) { p.volume = v; }, { key: 'volume', what: 'volume' }); });
  go.onclick = function () { if (S.playing) S.pause(); else S.play('all'); };
  function paintGo() { ui.fill(go, ui.icon(S.playing ? 'pause' : 'play'), S.playing ? 'Stop' : 'Play'); go.setAttribute('data-tip', S.playing ? 'Stop the scene and the music' : 'Play your whole scene: map, links and music. Browsers stay silent until you press something'); }
  function paintUndo() { var u = S.canUndo(), r = S.canRedo(); undo.disabled = !u; redo.disabled = !r; undo.setAttribute('data-tip', u ? 'Undo: ' + u : 'Nothing to undo'); redo.setAttribute('data-tip', r ? 'Do again: ' + r : 'Nothing to do again'); }
  var top = h('header.top', brand, tabs, h('div.transport', undo, redo, go, h('div.loud', meter, volume))), side = h('aside.side', { 'aria-label': 'Sounds' }), work = h('main.work'), main = h('div.main', side, work);
  app.append(top, main);
  S.tabs.forEach(function (t) { t.button = h('button', { type: 'button', role: 'tab', tip: t.tip, id: 'tab-' + t.id, onclick: function () { S.go(t.id); } }, t.label); tabs.appendChild(t.button); });
  function showTab() { S.tabs.forEach(function (t) { var on = t.id === S.tab; t.button.setAttribute('aria-selected', on); if (on && !t.el) { t.el = h('section.pane', { 'aria-label': t.label }); work.appendChild(t.el); t.build(t.el); } if (t.el) t.el.hidden = !on; if (on) { main.classList.toggle('wide', !t.side); side.hidden = !t.side; if (t.show) t.show(); } }); S.shown = true; work.scrollTop = 0; if (innerWidth <= 1000) document.documentElement.scrollTop = 0; }
  S.on('tab', showTab); S.on('playing', paintGo); S.on('undo', paintUndo); S.on('project', function (e) { if (e.what === 'all' || e.from !== 'top') volume.set(S.project.volume); });
  if (S.buildSounds) S.buildSounds(side);
  /* Level meter: only while something can be heard, about 20 times a second. */
  var shown = 0; setInterval(function () { if (!S.live.running) return; var v = S.live.level(); shown = Math.max(v, shown * .82); if (shown < .003) shown = 0; if (bar._v !== shown) { bar._v = shown; bar.style.transform = 'scaleY(' + Math.pow(shown, .6).toFixed(3) + ')'; meter.classList.toggle('hot', shown > .8); } }, 50);
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t.matches && t.matches('input,textarea,select'), key = (e.key || '').toLowerCase(); if (typing || document.querySelector('.veil')) return; var z = (e.ctrlKey || e.metaKey) && key === 'z';
    if (z) { e.preventDefault(); if (e.shiftKey) S.redo(); else S.undo(); } else if ((e.ctrlKey || e.metaKey) && key === 'y') { e.preventDefault(); S.redo(); } else if (e.code === 'Space' && !(t.matches && t.matches('button,[role=slider],[role=button]'))) { e.preventDefault(); if (!e.repeat) go.click(); }
  });
  paintGo(); paintUndo();
  /* S.boot is set by files.js: it finds the last project on this device. The demo is used the first time. A project that does not open is kept, not written over. */
  var begun = false;
  function open(p) {
    if (begun) return; begun = true;
    try { S.load(p || S.demo()); } catch (e) { console.error(e); if (p && S.notOpened) S.notOpened(p); try { S.load(S.demo()); } catch (x) { S.load(SL.emptyProject()); } }
    showTab(); S.emit('ready');
  }
  if (S.boot) S.boot().then(open, function () { open(); }); else open(S.demo ? null : SL.emptyProject());
})();
