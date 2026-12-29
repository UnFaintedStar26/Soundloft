/* Packs Soundloft into single files. Plain Node, nothing to install:  node tools/build.js
   dist/soundloft.html       the whole studio in one page
   dist/soundloft-live.js    the player for games
   dist/example.html         a page that uses the player
   examples/example.html     the same page, for reading. Uses the player in dist
   Then it looks for em dashes, outside links and files that grew too big. Ends with code 1 when something is wrong. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), SL = require('./load.js');
require('../js/ui/files.js');
const K = SL.pack, read = f => fs.readFileSync(path.join(root, f), 'utf8'), out = (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); };
const css = [...read('index.html').matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"/g)].map(m => [m[1], read(m[1])]), js = SL.scripts.map(f => [f, read(f)]);
const first = fs.readdirSync(path.join(root, 'examples')).filter(f => f.endsWith('.json')).sort()[0];
const project = SL.cleanProject(first ? JSON.parse(read('examples/' + first)) : SL.emptyProject('Example'));
const made = {
  'dist/soundloft.html': K.onePage(css, js),
  'dist/soundloft-live.js': K.live(SL, { render: read('js/engine/render.js'), live: read('js/engine/live.js') }),
  'dist/example.html': K.example(project, 'soundloft-live.js'),
  'examples/example.html': K.example(project, '../dist/soundloft-live.js'),
};
let bad = 0; const LIMIT = { 'dist/soundloft.html': 1500, 'dist/soundloft-live.js': 700, 'dist/example.html': 400, 'examples/example.html': 400 };
for (const [f, t] of Object.entries(made)) { out(f, t); const kb = Math.round(Buffer.byteLength(t) / 1024); console.log(f + '  ' + kb + ' KB'); if (kb > LIMIT[f]) { bad++; console.log('  TOO BIG: the limit is ' + LIMIT[f] + ' KB'); } }

/* House rules, over everything a person can read. */
function walk(d) { return fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
const allowed = [/^https:\/\/fonts\.googleapis\.com\//, /^http:\/\/www\.w3\.org\/2000\/svg/];
for (const f of walk('.')) {
  if (!/\.(js|css|html|md|json)$/.test(f)) continue; const t = read(f);
  t.split('\n').forEach((l, i) => {
    if (/[\u2013\u2014]/.test(l)) { bad++; console.log('DASH  ' + f + ':' + (i + 1)); }
    if (!f.endsWith('.md')) for (const u of l.match(/https?:\/\/[^\s'"`)<>\\]+/g) || []) if (!allowed.some(a => a.test(u)) && !f.startsWith('test')) { bad++; console.log('LINK  ' + f + ':' + (i + 1) + '  ' + u.slice(0, 80)); }
  });
}
console.log(bad ? bad + ' to fix' : 'All good'); process.exitCode = bad ? 1 : 0;
