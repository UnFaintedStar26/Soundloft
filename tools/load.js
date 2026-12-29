/* Loads Soundloft in Node. Usage: const SL = require('./load.js'); Nothing to install for making sounds and songs. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const all = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1]);
const engine = all.filter(f => !f.startsWith('js/ui/'));
for (const f of engine) { const file = path.join(root, f); if (fs.existsSync(file)) (0, eval)(fs.readFileSync(file, 'utf8') + '\n//# sourceURL=' + file); }
module.exports = globalThis.Soundloft;
module.exports.scripts = all;
