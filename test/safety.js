/* Loudness safety of everything mixed together, through the real live chain. Needs a Web Audio for Node:
   node test/safety.js [part 0 to 3] */
const SL = require('../tools/load.js'), D = SL.dsp; if (!require('./page/find.js').audio) { console.log('SKIP set up the helpers, see test/README.md'); process.exit(0); }
Object.assign(globalThis, { OfflineAudioContext: require(require('./page/find.js').audio).OfflineAudioContext });
const part = process.argv[2] === undefined ? null : +process.argv[2]; let bad = 0; const top = SL.CEILING + 1e-4;
function ok(name, yes, more) { if (!yes) bad++; console.log((yes ? 'PASS  ' : 'FAIL  ') + name + (more ? '  ' + more : '')); }
/* the biggest jump between two samples next to each other, away from the start */
function look(r) { let p = D.peak(r.channels), nan = !(p === p), rms = 0; r.channels[0].forEach(v => rms += v * v); return { p, nan, rms: Math.sqrt(rms / r.channels[0].length) }; }
/* examples live in the page code, so give that file a tiny stand-in */
globalThis.window = { Soundloft: SL }; SL.studio = {}; (0, eval)(require('fs').readFileSync(__dirname + '/../js/ui/demo.js', 'utf8'));
const rnd = SL.rng(42), pick = l => l[Math.floor(rnd() * l.length)];
function wild(seed) { // a scene no sane person would make: everything as loud as it goes, on top of you
  const r = SL.rng(seed), any = l => l[Math.floor(r() * l.length)], p = SL.emptyProject('wild ' + seed); p.volume = 1; p.musicVolume = 1.5;
  for (let i = 0; i < 14; i++) { const l = any(SL.LIBRARY), m = SL.MAKERS[l.maker]; p.sounds.push({ id: 's' + i, name: l.name, maker: l.maker, seed: i + 1, settings: SL.shuffleSettings(m.settings, l.settings, 1, r), finish: { volume: 1.5, pitch: Math.round(r() * 24 - 12), room: r() } }); p.map.items.push({ id: 'i' + i, sound: 's' + i, x: r() * 4 - 2, y: r() * 4 - 2, near: 50, far: 100, volume: 1.5, everywhere: r() < .3, mode: any(['loop', 'repeat']), every: [.1, .3] }); }
  ['volume', 'pitch', 'space', 'tone'].forEach(c => p.links.push({ id: c, when: 'rain', change: c, target: { kind: 'all' }, low: SL.CHANGES[c].max, high: SL.CHANGES[c].max, smooth: 0 }, { id: c + 'm', when: 'rain', change: c, target: { kind: 'music' }, low: SL.CHANGES[c].max, high: SL.CHANGES[c].max, smooth: 0 }));
  p.steps.surfaces.grass = 's0'; p.drivers = { speed: 1, tension: 1, place: any(Object.keys(SL.PLACES)) }; const g = SL.compose(any(Object.keys(SL.STYLES)), { seed, sliders: { energy: 1, busy: 1, bright: 1, space: 1 } }); g.volume = 1.5; g.tracks.forEach(t => { t.volume = 1.5; t.space = 1; }); g.id = 'g'; p.songs = [g]; p.song = 'g'; return SL.cleanProject(p);
}
(async () => {
  const jobs = [];
  SL.studio.examples.forEach((e, i) => jobs.push([i % 4, async () => { const p = e.project(); for (const light of [false, true]) { const r = look(await SL.Live.record(p, { seconds: 14, light, script: (l, t) => { l.set('rain', t > 4 ? 1 : 0); l.set('storm', t > 7 ? 1 : 0); l.set('wind', t / 14); l.set('tension', t / 12); l.set('speed', t > 3 ? .7 : 0); l.set('time', 12 + t); l.moveTo(p.map.listener.x + Math.sin(t) * 8, p.map.listener.y - t); if (p.sounds.length && !p.map.items.length && Math.random() < .15) l.play(p.sounds[Math.floor(Math.random() * p.sounds.length)].name); } })); ok('example: ' + e.name + (light ? ', lighter' : ''), !r.nan && r.p <= top && r.rms > .004, 'peak ' + r.p.toFixed(3) + ' average ' + r.rms.toFixed(3)); } }]));
  for (let s = 1; s <= 12; s++) jobs.push([s % 4, async () => { const r = look(await SL.Live.record(wild(s), { seconds: 5, light: s % 3 === 0, sr: s % 2 ? 44100 : 48000 })); ok('worst case scene ' + s, !r.nan && r.p <= top && r.rms > .02, 'peak ' + r.p.toFixed(3) + ' average ' + r.rms.toFixed(3)); }]);
  jobs.push([0, async () => { const p = SL.emptyProject('long'), g = SL.compose('chip-adventure', { seed: 1, sliders: { energy: .9, busy: .9 } }); g.id = 'g'; p.songs = [g]; p.song = 'g'; p.drivers = { tension: 1 }; const c = (await SL.Live.record(SL.cleanProject(p), { seconds: 16, scene: false })).channels[0], n = c.length >> 2, l = [0, 1, 2, 3].map(i => look({ channels: [c.subarray(i * n, i * n + n)] }).rms); ok('a recorded scene keeps its music from start to end', Math.min(...l) > .02, l.map(v => v.toFixed(3)).join(' ')); }]);
  for (const [n, f] of jobs) if (part === null || n === part) await f().catch(e => ok('error', false, e.stack));
  console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
