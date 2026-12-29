/* Runs every test, one after another:  node test/all.js   Ends with code 1 when something failed. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'); let bad = [];
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'all.js').sort()) {
  const t = Date.now(), r = spawnSync(process.execPath, [path.join(__dirname, f)], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1e9 }), text = r.stdout + r.stderr;
  const failed = r.status !== 0 || /^FAIL/m.test(text), skipped = /^SKIP/m.test(text); if (failed) bad.push(f);
  console.log((failed ? 'FAILED   ' : skipped ? 'SKIPPED  ' : 'OK       ') + f + '  ' + Math.round((Date.now() - t) / 1000) + ' s' + (skipped && !failed ? '  (some or all of it, see test/README.md)' : ''));
  if (failed) console.log(text.split('\n').filter(l => /FAIL|Error|at /.test(l)).slice(0, 15).join('\n') || 'It ended with code ' + r.status);
}
console.log(bad.length ? bad.length + ' failed: ' + bad.join(', ') : 'Nothing failed'); process.exit(bad.length ? 1 : 0);
