/* Finds the helpers the page and sound tests need. Empty when they are not installed, and then those tests are skipped. */
const fs = require('fs'), path = require('path'), has = n => fs.existsSync(path.join(__dirname, 'node_modules', n));
exports.page = process.env.PAGE_TOOL || (has('jsdom') ? path.join(__dirname, 'page.js') : '');
exports.audio = process.env.AUDIO_TOOL || (has('node-web-audio-api') ? path.join(__dirname, 'node_modules', 'node-web-audio-api') : '');
