/* Checks for the weather, water, fire, animal and place sounds. Run: node test/nature.js */
const SL = require('../tools/load.js'), D = SL.dsp;
const makers = ['wind', 'rain', 'hail', 'thunder', 'stream', 'waterfall', 'waves', 'bubbles', 'drips', 'fire', 'leaves', 'bird', 'birds', 'big-bird', 'owl', 'howl', 'bark', 'meow', 'farm', 'crickets', 'cicadas', 'frogs', 'flyer', 'place', 'town'];
const need = ['wind-soft', 'wind-gale', 'rain-light', 'rain-heavy', 'thunder-far', 'thunder-close', 'birds-morning', 'crickets-night', 'owl', 'campfire', 'stream', 'waves-lake', 'leaves-rustle', 'cave-drips', 'snow-wind'];
const only = process.argv[2], tries = +(process.argv[3] || 6);     // node test/nature.js wind 30 for a long look at one maker
let bad = 0;
function say(ok, text) { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + text); }
function problem(o) {
  const p = D.peak(o.channels), b = o.channels[0], n = b.length, dc = b.reduce((a, v) => a + v, 0) / n;
  if (!(p <= .8901)) return 'peak ' + p;
  if (Math.abs(dc) > .01) return 'off center ' + dc.toFixed(3);
  if (o.loop) for (const c of o.channels) {      // the step where the loop joins must look like any other step nearby
    let big = 0; for (let i = 1; i < 900; i++) big = Math.max(big, Math.abs(c[i] - c[i - 1]), Math.abs(c[n - i] - c[n - i - 1]));
    if (Math.abs(c[0] - c[n - 1]) > big * 1.6 + .004) return 'click at the loop join ' + Math.abs(c[0] - c[n - 1]).toFixed(3) + ' against ' + big.toFixed(3);
  }
  return '';
}
for (const id of makers) {
  if (only && only !== id) continue;
  const m = SL.MAKERS[id]; if (!m) { say(false, id + ' is missing'); continue; }
  const sets = [['default', {}]], rnd = SL.rng(9), low = {}, high = {}; let worst = '', slow = 0;
  for (const k in m.settings) { const d = m.settings[k]; low[k] = d.options ? d.options[0][0] : typeof d.value === 'boolean' ? false : d.min; high[k] = d.options ? d.options[d.options.length - 1][0] : typeof d.value === 'boolean' ? true : d.max; }
  sets.push(['lowest', low], ['highest', high]);
  for (const k in m.settings) if (m.settings[k].options && only) for (const o of m.settings[k].options) sets.push([o[0] + ' low', { ...low, [k]: o[0] }], [o[0] + ' high', { ...high, [k]: o[0] }]);
  for (let i = 0; i < tries; i++) sets.push(['random ' + i, SL.shuffleSettings(m.settings, {}, 1, rnd)]);
  for (const [name, settings] of sets) {
    const t = Date.now(), o = SL.renderSound({ maker: id, settings, seed: 3 }); slow = Math.max(slow, Date.now() - t);
    const e = problem(o) || (name === 'default' && D.loudness(o.channels, o.sr) < .02 ? 'silent' : ''); if (e) worst += ' [' + name + ': ' + e + ']';
  }
  say(!worst, id + ', ' + sets.length + ' settings, slowest ' + slow + ' ms' + worst);
}
if (!only) {
  const mine = SL.LIBRARY.filter(r => makers.includes(r.maker)), ids = new Set(); let e = '';
  for (const r of mine) {
    if (ids.has(r.id)) e += ' twice:' + r.id; ids.add(r.id);
    const spec = SL.MAKERS[r.maker].settings, clean = SL.cleanSettings(spec, r.settings);
    for (const k in r.settings) if (!spec[k] || clean[k] !== r.settings[k]) e += ' ' + r.id + '.' + k;
    if (/[\u2013\u2014]/.test(r.name + r.tip) || !r.tip) e += ' words:' + r.id;
    const o = SL.renderSound(r), p = problem(o); if (p) e += ' ' + r.id + ':' + p; if (D.loudness(o.channels, o.sr) < .02) e += ' silent:' + r.id;
  }
  say(!e, mine.length + ' ready sounds render, with real settings and unique ids' + e);
  say(need.every(id => ids.has(id)), 'the ids the demo needs are here ' + need.filter(id => !ids.has(id)));
  const a = SL.renderSound(mine[0]).channels[0], b = SL.renderSound(mine[0]).channels[0]; say(a.every((v, i) => v === b[i]), 'the same recipe gives the same samples');
}
process.exit(bad ? 1 : 0);
