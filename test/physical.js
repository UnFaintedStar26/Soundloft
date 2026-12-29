/* Checks every real-world sound maker and ready sound. Run: node test/physical.js */
const SL = require('../tools/load.js'), D = SL.dsp;
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + text); };
const makers = 'footstep landing struck shatter block thud creak door clicks clock pieces rustle zip whoosh bowshot blades blast bell tools ladder rolling'.split(' ');
const steps = 'grass dirt stone wood snow sand gravel leaves metal water mud'.split(' ').map(g => 'step-' + g);
const groups = 'Weather,Nature,Water,Fire,Animals,Footsteps,Impacts,Doors and objects,Movement,Weapons,Magic,Pickups and rewards,Buttons and menus,Machines,Sci-fi,Creatures,Voices,Horror,Places,Retro'.split(',');
const ready = SL.LIBRARY.filter(r => makers.includes(r.maker));
const render = r => { const t = Date.now(), o = SL.renderSound(r); return { o, ms: Date.now() - t, peak: D.peak(o.channels), loud: D.loudness(o.channels, o.sr) }; };
const edge = (m, pick) => Object.fromEntries(Object.entries(m.settings).map(([k, d]) => [k, d.options ? d.options[pick === 'min' ? 0 : d.options.length - 1][0] : typeof d.value === 'boolean' ? pick === 'max' : d[pick]]));

for (const id of makers) {
  const m = SL.MAKERS[id], rnd = SL.rng(11), notes = []; let slow = 0;
  if (!m) { say(false, id + ' exists'); continue; }
  const sets = [['default', {}], ['minimum', edge(m, 'min')], ['maximum', edge(m, 'max')]];
  for (let i = 0; i < 30; i++) sets.push(['random ' + i, SL.shuffleSettings(m.settings, {}, 1, rnd)]);
  for (const [name, settings] of sets) {
    const r = render({ maker: id, settings, seed: 1 + sets.length % 7 }); slow = Math.max(slow, r.ms);
    if (!(r.peak <= .8901)) notes.push(name + ' peak ' + r.peak);
    if (name === 'default' && r.loud < .03) notes.push('default is too quiet');
  }
  if (slow > 1200) notes.push('slow, ' + slow + ' ms');
  say(!notes.length, id + ', slowest ' + slow + ' ms ' + notes.join(', '));
}

say(steps.every(id => ready.some(r => r.id === id)), 'all eleven step ids are there');
say(['door-wood', 'chest-open'].every(id => ready.some(r => r.id === id)), 'ids the demo needs are there');
say(new Set(SL.LIBRARY.map(r => r.id)).size === SL.LIBRARY.length, 'every id is used once');
const wrong = ready.filter(r => !groups.includes(r.group) || !r.tip || Object.keys(r.settings).some(k => { const d = SL.MAKERS[r.maker].settings[k]; return !d || (d.options ? !d.options.some(o => o[0] === r.settings[k]) : r.settings[k] < d.min || r.settings[k] > d.max); }));
say(!wrong.length, ready.length + ' ready sounds use real groups and settings ' + wrong.map(r => r.id).join(' '));

/* Band levels over time, used to tell sounds apart. */
function shape(o) {
  const b = o.channels[0], out = [], bands = [60, 140, 300, 600, 1200, 2400, 4800, 9600];
  for (const f of bands) { const c = D.filter(b.slice(), o.sr, 'band', f, 1); for (let k = 0; k < 6; k++) { let e = 1e-9; for (let i = Math.floor(k * .06 * o.sr); i < (k + 1) * .06 * o.sr; i++) e += (c[i] || 0) ** 2; out.push(Math.max(-60, 10 * Math.log10(e))); } }
  return out;
}
const apart = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
const loudBad = [], quiet = []; let slowest = [0, ''];
for (const r of ready) { const t = render(r); if (!(t.peak <= .8901)) loudBad.push(r.id); if (t.loud < .03) quiet.push(r.id); if (t.ms > slowest[0]) slowest = [t.ms, r.id]; }
say(!loudBad.length && !quiet.length, 'every ready sound is safe and can be heard ' + loudBad.concat(quiet).join(' ') + ', slowest ' + slowest.join(' ms '));

const forms = steps.map(id => { const r = ready.find(x => x.id === id); return [0, 1, 2].map(k => shape(SL.renderSound(r, { seedShift: k }))); });
let near = [99, ''];
for (let a = 0; a < steps.length; a++) for (let b = a + 1; b < steps.length; b++) { const d = apart(forms[a][0], forms[b][0]); if (d < near[0]) near = [d, steps[a] + ' and ' + steps[b]]; }
say(near[0] > 5, 'closest two grounds differ by ' + near[0].toFixed(1) + ' dB: ' + near[1]);
const takes = forms.map((f, i) => [apart(f[0], f[1]), steps[i]]).sort((a, b) => a[0] - b[0])[0];
say(takes[0] > 1, 'another seed gives another take, least ' + takes[0].toFixed(1) + ' dB: ' + takes[1]);

for (const id of ['boulder-roll', 'cart-wheels', 'mine-cart', 'clock-tick']) {
  const o = SL.renderSound(ready.find(r => r.id === id)), b = o.channels[0], n = b.length; let top = 0;
  for (let i = 1; i < n; i++) top = Math.max(top, Math.abs(b[i] - b[i - 1]));
  say(o.loop && Math.abs(b[0] - b[n - 1]) <= top, id + ' loops without a click');
}
const same = SL.renderSound(ready[0]).channels[0], again = SL.renderSound(ready[0]).channels[0];
say(same.every((v, i) => v === again[i]), 'the same recipe gives the same samples');
process.exit(bad ? 1 : 0);
