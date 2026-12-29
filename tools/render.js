/* Turns recipes and projects into WAV files, without a browser.
   node tools/render.js project.json out/              every sound and song in a project
   node tools/render.js --sound rain-light out.wav     one ready sound from the library
   node tools/render.js --style <style id> out.wav     a song in a style (--seed 5 for another one)
   node tools/render.js --maker scratch out.wav --set '{"note": 80}'   a maker with your own settings
   node tools/render.js --list sounds | makers | instruments | styles   what there is
   node tools/render.js --list rain                    every setting of one maker, instrument or library sound */
const fs = require('fs'), path = require('path'), SL = require('./load.js'); require('../js/ui/files.js');
const a = process.argv.slice(2), K = SL.pack, opt = n => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
function stop(t) { console.error(t); process.exit(1); }
function save(file, r) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.from(SL.dsp.wav(r.channels, r.sr, r.loop))); console.log(file + '  ' + r.seconds.toFixed(2) + ' s  peak ' + SL.dsp.peak(r.channels).toFixed(3) + (r.loop ? '  loop' : '')); }
function near(id, all) { const w = String(id).split('-')[0]; const l = all.filter(x => x.includes(w)).slice(0, 8); return l.length ? ' Close ones: ' + l.join(', ') : ' See --list.'; }
const say = (id, name, group) => console.log(id.padEnd(24) + String(name).padEnd(28) + (group || ''));
function settings(spec) { for (const k in spec) { const d = spec[k]; console.log('  ' + k.padEnd(14) + (d.options ? 'one of ' + d.options.map(o => JSON.stringify(o[0])).join(', ') : typeof d.value === 'boolean' ? 'true or false' : d.min + ' to ' + d.max) + '   starts at ' + JSON.stringify(d.value) + '   ' + d.label + ': ' + d.tip); } }

const what = opt('list');
if (a.includes('--list')) {
  if (what === 'sounds') SL.LIBRARY.forEach(s => say(s.id, s.name, s.group));
  else if (what === 'makers') Object.values(SL.MAKERS).forEach(m => say(m.id, m.name, m.group));
  else if (what === 'instruments') Object.values(SL.INSTRUMENTS).forEach(m => say(m.id, m.name, m.group));
  else if (what === 'styles') Object.values(SL.STYLES).forEach(m => say(m.id, m.name, m.group));
  else {
    const m = SL.MAKERS[what] || SL.INSTRUMENTS[what], s = SL.LIBRARY.find(x => x.id === what); if (!m && !s) stop('Nothing called "' + what + '".' + near(what, [...Object.keys(SL.MAKERS), ...Object.keys(SL.INSTRUMENTS), ...SL.LIBRARY.map(x => x.id)]));
    if (m) { console.log(m.name + ': ' + m.tip); settings(m.settings); if (m.rows) console.log('  notes: ' + m.rows.map(r => r.id).join(', ')); }
    if (s) console.log('Library sound:\n' + JSON.stringify(s, null, 1));
  }
} else if (a.includes('--sound')) {
  const s = SL.LIBRARY.find(x => x.id === opt('sound')); if (!s) stop('No library sound called "' + opt('sound') + '".' + near(opt('sound'), SL.LIBRARY.map(x => x.id))); save(a[a.indexOf('--sound') + 2] || s.id + '.wav', SL.renderSound(s));
} else if (a.includes('--maker')) {
  const id = opt('maker'); if (!SL.MAKERS[id]) stop('No maker called "' + id + '".' + near(id, Object.keys(SL.MAKERS))); save(a[a.indexOf('--maker') + 2] || id + '.wav', SL.renderSound({ maker: id, settings: JSON.parse(opt('set') || '{}'), seed: +opt('seed') || 1 }));
} else if (a.includes('--style')) {
  const id = opt('style'); if (!SL.STYLES[id]) stop('No style called "' + id + '".' + near(id, Object.keys(SL.STYLES))); save(a[a.indexOf('--style') + 2] || id + '.wav', SL.renderSong(SL.compose(id, { seed: +opt('seed') || 1 }), { loop: a.includes('--loop') }));
} else if (a[0] && a[0][0] !== '-') {
  const dir = a[1] || 'out', files = {}; let p; try { p = SL.cleanProject(K.unpack(JSON.parse(fs.readFileSync(a[0], 'utf8')), files)); } catch (e) { stop(a[0] + ' could not be opened: ' + e.message); }
  const seen = {}, name = (n, end) => { n = K.fileName(n); let f = n, i = 2; while (seen[f.toLowerCase()]) f = n + ' ' + i++; seen[f.toLowerCase()] = 1; return path.join(dir, f + end + '.wav'); };
  for (const s of p.sounds) { try { const r = K.render(s, files); save(name(s.name, r.loop ? ' loop' : ''), r); } catch (e) { console.error('Skipped ' + s.name + ': ' + e.message); process.exitCode = 1; } }
  for (const g of p.songs) save(name(g.name, a.includes('--loop') ? ' loop' : ''), SL.renderSong(g, { loop: a.includes('--loop') }));
} else console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\* ?/, ''));
