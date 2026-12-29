/* Checks every game sound maker and every ready game sound. Run: node test/game.js (under a minute),
   node test/game.js full (30 random settings each) or node test/game.js <maker id> (30 random settings for one). */
const SL = require('../tools/load.js'), D = SL.dsp, arg = process.argv[2], tries = arg ? 30 : 4;
const makers = new Set(), ids = [], owner = f => SL.modules.find(m => m[0] === f)[1];
owner('makers/game')(Object.assign({}, SL, { maker: m => makers.add(m.id) })); owner('library/game')({ ready: r => ids.push(r.id) });
let bad = 0; const say = (ok, text) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + text); };

function problems(r, needSound) {
  const o = SL.renderSound(r), pk = D.peak(o.channels), out = [], n = o.channels[0].length;
  if (!(pk <= .8901)) out.push('peak ' + pk);
  if (needSound && !(D.loudness(o.channels, o.sr) > .015)) out.push('silent');
  o.channels.forEach(b => {
    let m = 0; for (let i = 0; i < n; i++) m += b[i]; m /= Math.max(n, o.sr * .1); if (Math.abs(m) > .01) out.push('off center ' + m.toFixed(3));
    if (!o.loop) { if (Math.abs(b[0]) > .02 || Math.abs(b[n - 1]) > .02) out.push('hard edge'); return; }
    const bend = i => Math.abs(b[(i + 1) % n] - 2 * b[i % n] + b[(i + n - 1) % n]); let top = 0, gap = 0, run = 0;      // click where the loop joins
    for (let i = 2; i < n - 2; i++) { const v = bend(i); if (v > top) top = v; }
    if (Math.max(bend(0), bend(n - 1)) > top * 1.05 + .002) out.push('click at the join');
    for (let i = 0; i < n; i++) { run = b[i] === 0 ? run + 1 : 0; if (run > gap) gap = run; } if (needSound && gap > o.sr * 2) out.push('long gap');
  });
  return out;
}
const t0 = Date.now(), names = new Set();
for (const id of makers) {
  if (arg && arg !== 'full' && arg !== id) continue;
  const m = SL.MAKERS[id], all = pick => { const s = {}; for (const k in m.settings) { const d = m.settings[k]; if (d.options) s[k] = pick === 'min' ? d.options[0][0] : d.options[d.options.length - 1][0]; else if (typeof d.value === 'boolean') s[k] = pick === 'max'; else s[k] = d[pick]; } return s; };
  const found = [], rnd = SL.rng(5), tryIt = (s, label, need) => { try { problems({ maker: id, settings: s, seed: 3 }, need).forEach(p => found.push(label + ': ' + p)); } catch (e) { found.push(label + ': ' + e.message); } };
  tryIt({}, 'defaults', true); tryIt(all('min'), 'all lowest'); tryIt(all('max'), 'all highest');
  for (let i = 0; i < tries; i++) tryIt(SL.shuffleSettings(m.settings, {}, 1, rnd), 'random ' + i);
  for (const k in m.settings) { const d = m.settings[k]; if (!d.label || !d.tip || d.label.split(' ').length > 2 || /[\u2013\u2014]/.test(d.label + d.tip)) found.push('label or tip of ' + k); }
  say(!found.length, 'maker ' + id + (found.length ? ' ' + [...new Set(found)].slice(0, 6).join('; ') : ''));
}
for (const id of ids) {
  if (arg && arg !== 'full') { names.add(id); continue; }
  const r = SL.LIBRARY.find(l => l.id === id), found = [], m = SL.MAKERS[r.maker]; if (names.has(id)) found.push('used twice'); names.add(id);
  if (!m) found.push('no maker'); else { for (const k in r.settings) { const d = m.settings[k], v = r.settings[k]; if (!d) found.push('unknown setting ' + k); else if (SL.cleanSettings({ [k]: d }, { [k]: v })[k] !== v) found.push('out of range ' + k); } found.push(...problems(r, true)); }
  if (SL.LIBRARY.filter(l => l.id === id).length > 1) found.push('id used by another file');
  if (found.length) say(false, 'sound ' + id + ' ' + found.join('; '));
}
const a = SL.renderSound({ maker: 'explosion', seed: 9 }).channels[0], b = SL.renderSound({ maker: 'explosion', seed: 9 }).channels[0];
say(a.length === b.length && a.every((v, i) => v === b[i]), 'the same recipe gives the same samples');
say(['coin', 'portal', 'engine-idle', 'hum-soft'].every(i => names.has(i)), 'sounds the demo needs');
console.log((bad ? 'FAIL ' + bad + ' problems' : 'PASS all') + ', ' + makers.size + ' makers, ' + ids.length + ' ready sounds, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(bad ? 1 : 0);
