/* Files, part one: packing things into files. Plain functions with no page needed, so the tools in Node use them too.
   SL.pack.zip([[name, data], ...])   SL.pack.embed(project, files)   SL.pack.unpack(project, files)   SL.pack.live(SL, parts)   SL.pack.onePage(css, js) */
(function (root) {
  var SL = root.Soundloft, D = SL.dsp, K = SL.pack = {};

  /* Text, ArrayBuffer or typed array to bytes. */
  K.bytes = function (x) {
    if (typeof x === 'string') { var t = unescape(encodeURIComponent(x)), b = new Uint8Array(t.length), i; for (i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; }
    return x.buffer ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x);
  };
  K.text = function (x) { var b = K.bytes(x), s = '', i; for (i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return decodeURIComponent(escape(s)); };
  K.base64 = function (x) { var b = K.bytes(x), s = '', i; for (i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
  K.fromBase64 = function (t) { var s, b, i; try { s = atob(String(t).replace(/^data:[^,]*,/, '').replace(/\s/g, '')); } catch (e) { throw new Error('A recording in this file is damaged'); } b = new Uint8Array(s.length); for (i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; };
  /* A name every computer accepts as a file name. */
  K.fileName = function (name, fallback) { return String(name || '').replace(/[\\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60).trim() || fallback || 'sound'; };

  var table = null;
  K.crc = function (b) {
    var i, c, k; if (!table) { table = new Uint32Array(256); for (i = 0; i < 256; i++) { c = i; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[i] = c >>> 0; } }
    c = 0xffffffff; for (i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
  };
  /* Store-only zip with a fixed date, so the same files always give the same zip. Two files with one name get a number. */
  K.zip = function (list) {
    var DAY = (46 << 9) | (1 << 5) | 1, seen = {}, files, size = 22, out, v, p = 0, dir;
    files = list.map(function (f) {
      var name = f[0], n = 2, dot = name.lastIndexOf('.'); while (seen[name.toLowerCase()]) name = f[0].slice(0, dot) + ' ' + n++ + f[0].slice(dot); seen[name.toLowerCase()] = 1;
      var r = { name: K.bytes(name), data: K.bytes(f[1]) }; r.crc = K.crc(r.data); size += 76 + r.name.length * 2 + r.data.length; return r;
    });
    out = new Uint8Array(size); v = new DataView(out.buffer);
    function w(n, x) { if (n === 2) v.setUint16(p, x, true); else v.setUint32(p, x, true); p += n; }
    function put(b) { out.set(b, p); p += b.length; }
    function common(f) { w(2, 20); w(2, 0x800); w(2, 0); w(2, 0); w(2, DAY); w(4, f.crc); w(4, f.data.length); w(4, f.data.length); w(2, f.name.length); w(2, 0); }
    files.forEach(function (f) { f.at = p; w(4, 0x04034b50); common(f); put(f.name); put(f.data); });
    dir = p;
    files.forEach(function (f) { w(4, 0x02014b50); w(2, 20); common(f); w(2, 0); w(2, 0); w(2, 0); w(4, 0); w(4, f.at); put(f.name); });
    size = p - dir; w(4, 0x06054b50); w(2, 0); w(2, 0); w(2, files.length); w(2, files.length); w(4, size); w(4, dir); w(2, 0);
    return out;
  };

  /* ---- projects with recordings inside ----  project.recordings = {key: 16-bit WAV as base64} */
  K.usedAudio = function (p) { var o = {}; (p.sounds || []).forEach(function (s) { if (s && s.kind === 'file' && s.audio) o[s.audio] = 1; }); return Object.keys(o); };
  K.embed = function (p, files) {
    p = SL.clone(p); delete p.recordings; var got = {}, any = false;
    K.usedAudio(p).forEach(function (k) { var f = files && files[k]; if (f) { got[k] = K.base64(D.wav(f.channels, f.sr)); any = true; } });
    if (any) p.recordings = got; return p;
  };
  /* Takes the recordings out of a project and puts their samples in files. Changes p. */
  K.unpack = function (p, files) {
    var r = p && p.recordings; if (!r || typeof r !== 'object') return p; delete p.recordings;
    Object.keys(r).forEach(function (k) {
      var f = D.readWav(K.fromBase64(r[k]).buffer), old = files[k], key = k, i, same;
      if (old) { same = old.channels[0].length === f.channels[0].length; for (i = 0; same && i < f.channels[0].length; i += 97) same = Math.abs(old.channels[0][i] - f.channels[0][i]) < .001; if (same) return; key = SL.uid('a'); (p.sounds || []).forEach(function (s) { if (s && s.audio === k) s.audio = key; }); }
      files[key] = f;
    });
    return p;
  };
  /* Samples of any sound in a project, recordings too. */
  K.render = function (s, files, o) {
    if (s.kind !== 'file') return SL.renderSound(s, o);
    var f = files[s.audio]; if (!f) throw new Error('The recording for "' + s.name + '" is not on this device');
    var c = SL.finishSound(f.channels.map(function (b) { return b.slice(); }), f.sr, { finish: s.finish, loop: !!s.loop, kind: 'file', seed: 1 }); return { channels: c, sr: f.sr, loop: !!s.loop, seconds: c[0].length / f.sr };
  };

  /* ---- the live version for games ---- */
  /* parts = {render: code of render.js, live: code of live.js}. Everything else comes from SL.modules. */
  K.live = function (lib, parts) {
    var skip = /^(library|music\/(styles|compose))/, mods = lib.modules.filter(function (m) { return !skip.test(m[0]); });
    return '/* Soundloft live ' + lib.version + '. Plays a Soundloft project in any web page. Made entirely in code, no other files needed.\n   button.onclick = async function () { var loft = await Soundloft.play(project); loft.set(\'rain\', 0.8); }; */\n' +
      '(function (root) { var SL = root.Soundloft = { version: ' + JSON.stringify(lib.version) + ', modules: [] }; SL.define = function (name, build) { SL.modules.push([name, build]); build(SL); }; })(typeof globalThis !== \'undefined\' ? globalThis : self);\n' +
      mods.map(function (m) { return 'Soundloft.define(' + JSON.stringify(m[0]) + ', ' + m[1].toString() + ');'; }).join('\n') + '\n' + parts.render + '\n' + parts.live + '\n' +
      '(' + withRecordings.toString() + ')(typeof globalThis !== \'undefined\' ? globalThis : self);\nif (typeof module !== \'undefined\' && module.exports) module.exports = globalThis.Soundloft;\n';
  };
  /* Lets the live player open projects that carry their recordings inside. */
  function withRecordings(root) {
    var SL = root.Soundloft, P = SL.Live.prototype, set = P.setProject;
    P.setProject = function (p) {
      var r = p.recordings, k, s, b, i;
      for (k in r) if (!this.files[k]) { s = atob(r[k]); b = new Uint8Array(s.length); for (i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); this.files[k] = SL.dsp.readWav(b.buffer); }
      set.call(this, p);
    };
  }

  function tag(name, attrs, text) { return '<' + name + attrs + '>' + text + '<' + '/' + name + '>'; }
  function safeJs(t) { return t.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'); }
  function safeJson(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' '); }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  K.FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap';
  /* The whole studio as one web page. css and js: [[file name, text], ...]. The fonts are the only thing it asks the internet for, and it works without them. */
  K.onePage = function (css, js) {
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Soundloft</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<link rel="stylesheet" href="' + esc(K.FONTS) + '">\n' +
      css.map(function (f) { return tag('style', ' data-file="' + f[0] + '"', '\n' + f[1].trim() + '\n'); }).join('\n') + '\n</head>\n<body>\n<div id="app"></div>\n' +
      js.map(function (f) { return tag('script', ' data-file="' + f[0] + '"', '\n' + safeJs(f[1].trim()) + '\n'); }).join('\n') + '\n</body>\n</html>\n';
  };

  /* The three lines a game needs, written for this project. */
  K.snippets = function (p) {
    var s = p.sounds.find(function (x) { return !SL.isLoop(x); }) || p.sounds[0], g = p.songs[0];
    return [
      ['Start', 'Browsers stay silent until a tap, so start inside a click', 'let loft;\nstartButton.onclick = async () => {\n  loft = await Soundloft.play(project);\n};'],
      ['Every frame', 'Tell it where the player is. Meters, y grows downward, facing in degrees clockwise from up', 'loft.moveTo(player.x, player.y, player.facing);\nloft.set(\'speed\', player.running ? 1 : player.walking ? 0.5 : 0);'],
      ['When things happen', 'Play a sound, change the weather, raise the tension', 'loft.play(' + JSON.stringify(s ? s.name : 'Coin') + (s && !SL.isLoop(s) ? ', { x: 4, y: -2 }' : '') + ');\nloft.set(\'rain\', 0.8);\nloft.set(\'tension\', 1);' + (g ? '\nloft.music(' + JSON.stringify(g.name) + ');' : '')],
    ];
  };

  /* A page that plays any project: walk on the map, change the weather, press the sounds. src = path to soundloft-live.js */
  K.example = function (p, src) {
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>' + esc(p.name) + '</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' + tag('style', '', '\n' + EXAMPLE_CSS + '\n') + '\n</head>\n<body>\n' + EXAMPLE_BODY.replace('NAME', function () { return esc(p.name); }) + '\n' +
      tag('script', ' src="' + esc(src || 'soundloft-live.js') + '"', '') + '\n' + tag('script', '', '\nvar project = ' + safeJson(p) + ';\n') + '\n' + tag('script', '', '\n(' + example.toString() + ')();\n') + '\n</body>\n</html>\n';
  };
  var EXAMPLE_CSS = [
    'body{margin:0;background:#0b0b0b;color:#fff;font:15px/1.45 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:20px}h1{font-size:24px;margin:0}header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}',
    'button{font:inherit;color:#fff;background:#1f1f1f;border:1px solid #3a3a3a;border-radius:8px;min-height:44px;padding:0 14px;cursor:pointer;touch-action:manipulation}button:hover{border-color:#fff}#start{background:#ce3029;border-color:#ce3029;font-weight:700;min-width:104px}',
    'canvas{width:100%;height:420px;display:block;background:#151515;border-radius:10px;touch-action:manipulation}.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;align-items:center}.row b{width:84px;font-weight:600}input{flex:1;max-width:320px;height:32px;accent-color:#ce3029}p{color:#a9a9a6;margin:10px 0 0}:focus-visible{outline:3px solid #ce3029;outline-offset:2px}',
  ].join('\n');
  var EXAMPLE_BODY = '<main>\n<header><h1>NAME</h1><button id="start">Start</button></header>\n<canvas id="map" tabindex="0" aria-label="Map. Tap to walk, or use the arrow keys"></canvas>\n<p>Press Start, then tap the map to walk there, or use the arrow keys.</p>\n<div class="row" id="weather"><b>Weather</b></div>\n<div class="row"><b>Time</b><input id="time" type="range" min="0" max="24" step="0.1" aria-label="Time of day"></div>\n<div class="row"><b>Tension</b><input id="tension" type="range" min="0" max="1" step="0.01" aria-label="Tension"></div>\n<div class="row" id="sounds"><b>Sounds</b></div>\n<div class="row" id="songs"><b>Music</b></div>\n</main>';
  /* This function is copied into the page as it is. */
  function example() {
    var loft = null, me = { x: project.map.listener.x, y: project.map.listener.y, facing: project.map.listener.facing }, goal = null, keys = {}, last = 0;
    var map = document.getElementById('map'), pen = map.getContext('2d'), start = document.getElementById('start');

    // Sound may only begin inside a click or tap.
    var starting = false;
    start.onclick = async function () {
      if (starting) return;                        // two quick taps must not start two players
      if (loft) { loft.close(); loft = null; start.textContent = 'Start'; return; }
      starting = true; try { loft = await Soundloft.play(project); } finally { starting = false; }
      loft.set('time', time.value); loft.set('tension', tension.value); start.textContent = 'Stop';
    };

    // Buttons for the weather, every sound and every song.
    function button(row, text, act) { var b = document.createElement('button'); b.textContent = text; b.onclick = function () { if (loft) act(); }; document.getElementById(row).appendChild(b); }
    Object.keys(Soundloft.WEATHERS).forEach(function (id) { button('weather', Soundloft.WEATHERS[id].name, function () { loft.set('weather', id); }); });
    project.sounds.forEach(function (s) { button('sounds', s.name, function () { loft.play(s.id); }); });
    project.songs.forEach(function (g) { button('songs', g.name, function () { loft.music(g.name); }); });
    button('songs', 'No music', function () { loft.music(null); });
    var time = document.getElementById('time'), tension = document.getElementById('tension');
    time.value = project.drivers.time === undefined ? 12 : project.drivers.time; tension.value = project.drivers.tension === undefined ? 0.3 : project.drivers.tension;
    time.oninput = function () { if (loft) loft.set('time', time.value); };
    tension.oninput = function () { if (loft) loft.set('tension', tension.value); };

    // Walking: tap the map or hold the arrow keys.
    function scale() { return Math.min(map.clientWidth, map.clientHeight) / project.map.size; }
    map.onclick = function (e) { var b = map.getBoundingClientRect(); goal = { x: (e.clientX - b.left - b.width / 2) / scale(), y: (e.clientY - b.top - b.height / 2) / scale() }; };
    onkeydown = function (e) { if (/^Arrow/.test(e.key) && !/INPUT/.test(e.target.tagName)) { keys[e.key] = true; goal = null; e.preventDefault(); } };
    onkeyup = function (e) { keys[e.key] = false; };
    onblur = function () { keys = {}; };

    function frame(now) {
      var dt = Math.min(0.1, (now - last) / 1000), dx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), dy = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0), far; last = now;
      if (goal) { dx = goal.x - me.x; dy = goal.y - me.y; if (Math.hypot(dx, dy) < 0.3) { goal = null; dx = dy = 0; } }
      far = Math.hypot(dx, dy);
      if (far) { me.x += dx / far * 4 * dt; me.y += dy / far * 4 * dt; me.facing = Math.atan2(dx, -dy) * 180 / Math.PI; }
      if (loft) { loft.moveTo(me.x, me.y, me.facing); loft.set('speed', far ? 0.5 : 0); }
      draw(); requestAnimationFrame(frame);
    }
    function draw() {
      var k = scale(), w = map.clientWidth, h = map.clientHeight, r = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * r), H = Math.round(h * r); if (map.width !== W || map.height !== H) { map.width = W; map.height = H; }
      pen.setTransform(r, 0, 0, r, 0, 0); pen.clearRect(0, 0, w, h); pen.translate(w / 2, h / 2); pen.font = '13px system-ui,sans-serif'; pen.textAlign = 'center';
      project.map.zones.forEach(function (z) { pen.beginPath(); if (z.shape === 'box') pen.rect((z.x - z.w / 2) * k, (z.y - z.h / 2) * k, z.w * k, z.h * k); else pen.arc(z.x * k, z.y * k, z.r * k, 0, 7); pen.fillStyle = '#222'; pen.fill(); pen.strokeStyle = '#444'; pen.stroke(); pen.fillStyle = '#a9a9a6'; pen.fillText(z.name || '', z.x * k, z.y * k); });
      project.map.items.forEach(function (i) { if (i.everywhere) return; pen.beginPath(); pen.arc(i.x * k, i.y * k, 7, 0, 7); pen.fillStyle = '#fff'; pen.fill(); pen.fillText(i.name, i.x * k, i.y * k + 22); });
      pen.translate(me.x * k, me.y * k); pen.rotate(me.facing * Math.PI / 180); pen.beginPath(); pen.moveTo(0, -13); pen.lineTo(9, 10); pen.lineTo(0, 5); pen.lineTo(-9, 10); pen.closePath(); pen.fillStyle = '#ce3029'; pen.fill();
    }
    requestAnimationFrame(frame);
  }

  K.readme = function (p) {
    return ['# ' + p.name + ': live sound', '', 'Open example.html to hear it. Nothing to install, and it works without the internet.', '', '- soundloft-live.js: the player. Load it with a script tag.', '- project.json: your sounds, map, links and music.', '- example.html: a small page that uses both.', '', '## Use it in a game', '', '    <script src="soundloft-live.js"></' + 'script>', '',
      '    const project = await (await fetch(\'project.json\')).json();   // from a web server; example.html shows how to put it inside the page', '    button.onclick = async () => { loft = await Soundloft.play(project); };   // must be inside a click or tap', '',
      '- loft.moveTo(x, y, facing): where the player is. Meters. y grows downward on the map. facing is in degrees, clockwise from up.', '- loft.set(name, value): rain, wind, storm, snow, tension and speed go from 0 to 1. time is the hour, 0 to 24. place and surface take a word, like \'cave\' or \'stone\'. weather takes a word, like \'storm\'.', '- loft.play(name, {x, y, volume, pitch}): one sound now. Leave x and y out to play it without a position.', '- loft.step(): one footstep. Or set speed above 0 and steps come by themselves.', '- loft.music(name): change song. loft.music(null) stops the music.', '- loft.preload(): get every sound ready before it is needed.', '- loft.moveItem(name, x, y): move something that makes sound.', '- loft.stop(), loft.start() and loft.close(): pause, go on, finish.', '',
      'Sounds in this project: ' + (p.sounds.map(function (s) { return s.name; }).join(', ') || 'none yet') + '.', 'Songs: ' + (p.songs.map(function (g) { return g.name; }).join(', ') || 'none yet') + '.', '', 'Slow device? Use Soundloft.play(project, {light: true}).', ''].join('\n');
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

/* Files, part two: saving, opening, recording and remembering, inside the studio. */
(function () {
  if (typeof document === 'undefined' || !window.Soundloft.studio) return;
  var SL = window.Soundloft, ui = SL.ui, h = ui.h, S = SL.studio, K = SL.pack, D = SL.dsp, RATE = 44100, MAX_RECORD = 60, MAX_FILE = 180;
  var claude = window.claude && typeof window.claude.use === 'function' ? window.claude : null, downloads, asking = null;
  /* True inside the page on claude.ai, where files are saved through the app and WAV files have to travel in a zip. */
  S.inFrame = !!claude;
  if (claude) { try { asking = Promise.resolve(claude.use('downloads')).then(function (d) { downloads = d || null; }, function () { downloads = null; }); } catch (e) { downloads = null; } }

  function wait(ms) { return new Promise(function (y) { setTimeout(y, ms); }); }
  function clock(s) { s = Math.max(0, s); return Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2); }
  S.clock = clock;

  /* ---- saving ---- */
  /* data: text, ArrayBuffer, typed array or Blob. Gives a promise of true when it was saved. Call it straight from a click when you can. */
  S.saveFile = function (name, data) {
    if (data && data.buffer && data.byteLength !== undefined) data = data.byteLength === data.buffer.byteLength ? data.buffer : data.slice().buffer;
    if (claude && /\.wav$/i.test(name) && !(window.Blob && data instanceof Blob)) { data = K.zip([[name, data]]).buffer; name = name.replace(/\.wav$/i, '.zip'); }
    if (!claude) return Promise.resolve(plain(name, data));
    if (downloads === undefined) return Promise.race([asking, wait(8000)]).then(function () { return inFrame(name, data); });
    return inFrame(name, data);
  };
  function plain(name, data) {
    try {
      var kind = /\.html$/i.test(name) ? 'text/html' : /\.json$/i.test(name) ? 'application/json' : /\.zip$/i.test(name) ? 'application/zip' : /\.wav$/i.test(name) ? 'audio/wav' : 'application/octet-stream';
      var url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: kind })), a = h('a', { href: url, download: name }); a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      ui.toast('Saved ' + name); return true;
    } catch (e) { ui.toast('This browser could not save the file: ' + e.message, true); return false; }
  }
  var WHY = {
    rate_limited: 'That was a lot of files at once. Wait a moment, then press save again', too_large: 'That file is too big to save from here. Pick fewer sounds, or leave the recordings out',
    host_unavailable: 'Files cannot be saved in this app. Open this page in a browser, or on a computer', unavailable: 'Saving files does not work in this view. Open this page in a browser, or on a computer',
  };
  function inFrame(name, data) {
    if (!downloads) { ui.toast(WHY.unavailable, true); return Promise.resolve(false); }
    var p; try { p = Promise.resolve(downloads.save({ filename: name, data: data })); } catch (e) { p = Promise.reject(e); }
    return p.then(function () { ui.toast('Saved ' + name); return true; }, function (e) { var c = e && e.code; if (c === 'declined') ui.toast('Nothing was saved'); else ui.toast(WHY[c] || 'The file could not be saved: ' + (e && e.message || 'no reason given'), true); return false; });
  }

  /* ---- what the page needs to copy itself ---- */
  function readFile(file) { return fetch(file).then(function (r) { if (!r.ok) throw new Error(file + ' could not be read'); return r.text(); }); }
  function ownFiles(kind) { return kind === 'js' ? [].slice.call(document.querySelectorAll('script[data-file],script[src^="js/"]')) : [].slice.call(document.querySelectorAll('style[data-file],link[rel=stylesheet][href^="css/"]')); }
  function own(el) { var n = el.getAttribute('data-file'); if (n) return Promise.resolve([n, el.textContent]); n = el.getAttribute('src') || el.getAttribute('href'); return readFile(n).then(function (t) { return [n, t]; }); }
  function onWeb() { return /^https?:$/.test(location.protocol); }
  /* Can this page hand out a copy of itself? Yes when everything is inside it or when it can read its own files. */
  S.canCopySelf = function () { return !!document.querySelector('script[data-file]') || onWeb(); };
  S.canSaveLive = S.canCopySelf;
  S.ownPage = function () { return Promise.all([Promise.all(ownFiles('css').map(own)), Promise.all(ownFiles('js').map(own))]).then(function (r) { if (!r[1].length) throw new Error('The page could not read its own files'); return K.onePage(r[0], r[1]); }); };
  S.saveSelf = function () { return S.ownPage().then(function (t) { return S.saveFile('soundloft.html', t); }, function (e) { ui.toast('Soundloft could not copy itself here: ' + e.message, true); return false; }); };
  /* Code of render.js and live.js, from whichever place has it. */
  S.engineParts = function () {
    function part(name) {
      var el = document.querySelector('script[data-file="js/engine/' + name + '.js"]'); if (el) return Promise.resolve(el.textContent);
      return readFile('js/engine/' + name + '.js').then(function (t) { if (t.indexOf(name === 'live' ? 'SL.Live' : 'SL.renderAsync') < 0) throw new Error('The player code could not be read'); return t; });
    }
    return Promise.all([part('render'), part('live')]).then(function (r) { return { render: r[0], live: r[1] }; });
  };

  /* ---- remembering, on this device only ---- */
  var LAST = 'soundloft:last', db = null, opened, stored = {}, ready = false, timer = null, warned = false;
  S.saved = { state: 'none', text: 'Nothing to save yet' };
  function state(s, text) { S.saved = { state: s, text: text }; S.emit('saved', S.saved); if (s === 'failed' && !warned) { warned = true; ui.toast(text, true); } if (s === 'ok') warned = false; }
  function limit(p, ms, other) { return Promise.race([p, wait(ms).then(function () { return other; })]); }
  /* The browser's own database, or null when there is none. It can take long to answer, so callers set their own limit. Tablets drop the connection now and then: it is opened again when needed. */
  function openDb() {
    return opened || (opened = new Promise(function (yes) {
      function lost() { db = null; opened = null; }
      try { var r = window.indexedDB.open('soundloft', 1); r.onupgradeneeded = function () { r.result.createObjectStore('audio'); r.result.createObjectStore('project'); }; r.onsuccess = function () { db = r.result; db.onclose = lost; db.onversionchange = function () { db.close(); lost(); }; yes(); }; r.onerror = function () { yes(); }; } catch (e) { yes(); }
    }));
  }
  function inDb(store, mode, fn, again) {
    return openDb().then(function () { return new Promise(function (yes, no) {
      if (!db) return no(new Error('no storage')); var t, r; try { t = db.transaction(store, mode); } catch (e) { db = null; opened = null; return again ? no(e) : yes(inDb(store, mode, fn, true)); }
      r = fn(t.objectStore(store)); t.oncomplete = function () { yes(r && r.result); }; t.onerror = t.onabort = function () { no(t.error || new Error('storage failed')); };
    }); });
  }
  /* Writes that never finish count as failed, so nobody waits forever for 'Saved'. */
  function write(store, fn) { return limit(inDb(store, 'readwrite', fn).then(function () { return true; }), 15000).then(function (ok) { if (!ok) throw new Error('storage is stuck'); }); }
  function pack(f) { return { sr: f.sr, at: Date.now(), channels: f.channels.map(function (c) { var o = new Int16Array(c.length), i; for (i = 0; i < c.length; i++) o[i] = Math.round(SL.clamp(c[i], -1, 1) * 32767); return o.buffer; }) }; }
  function unpack(f) { return { sr: f.sr, channels: f.channels.map(function (b) { var c = new Int16Array(b), o = new Float32Array(c.length), i; for (i = 0; i < c.length; i++) o[i] = c[i] / 32767; return o; }) }; }
  function storeAudio() {
    return Promise.all(K.usedAudio(S.project).filter(function (k) { return S.files[k] && !stored[k]; }).map(function (k) { stored[k] = 1; return write('audio', function (s) { return s.put(pack(S.files[k]), k); }).catch(function (e) { delete stored[k]; throw e; }); }));
  }
  function record() { return { at: Date.now(), tab: S.tab, project: S.project }; }
  /* What was kept before must never be written over by accident. unsure: the big store has not told yet whether it holds a project. stuck: the kept project did not open, and the person has not said what to do with it. */
  var unsure = true, stuck = false, since = Date.now();
  /* Writes the open project now. localStorage first because it is instant, the bigger store when that is full. */
  S.saveNow = function () {
    clearTimeout(timer); timer = null; if (!ready) return Promise.resolve(false);
    if (stuck) { state('failed', 'Your last project is still waiting, so nothing new is kept yet. Save a project file'); return Promise.resolve(false); }
    var o = record(), text, p; if (unsure) o.unsure = true; text = JSON.stringify(o);
    try { window.localStorage.setItem(LAST, text); p = Promise.resolve(); } catch (e) {
      if (unsure && Date.now() - since < 20000) { state('busy', 'Looking for your last project'); timer = setTimeout(S.saveNow, 3000); return Promise.resolve(false); }
      p = unsure ? Promise.reject(e) : write('project', function (s) { return s.put(text, 'last'); }).then(function () { try { window.localStorage.removeItem(LAST); } catch (x) { } });
    }
    return p.then(function () { return storeAudio().then(function () { state('ok', 'Saved on this device'); return true; }, function () { state('failed', 'No room on this device for your recordings. Save a project file to keep them'); return false; }); },
      function () { state('failed', 'This browser does not keep your work. Save a project file before you leave'); return false; });
  };
  S.on('project', function () { if (!ready) return; if (S.saved.state !== 'failed') state('busy', 'Saving'); clearTimeout(timer); timer = setTimeout(S.saveNow, 1000); });
  function leaving() { if (timer) S.saveNow(); }
  window.addEventListener('pagehide', leaving); document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leaving(); });

  function parse(t) { try { var r = typeof t === 'string' ? JSON.parse(t) : t; return r && r.project && r.project.sounds ? r : null; } catch (e) { return null; } }
  function newer(a, b) { return (b.at || 0) - (a.at || 0); }
  /* Brings the recordings of a project back from the big store. Waits a moment for them; slow ones still arrive later. */
  function fetchAudio(p) {
    var l = K.usedAudio(p).filter(function (k) { return !S.files[k]; }), left = l.length, slow = false; if (!left) { count(p); return Promise.resolve(); }
    var all = Promise.all(l.map(function (k) { return inDb('audio', 'readonly', function (s) { return s.get(k); }).then(function (f) { if (f) { S.files[k] = unpack(f); stored[k] = 1; } }, function () { }); })).then(function () { if (slow) S.emit('files'); count(p); return true; });
    return limit(all, 1200).then(function (ok) { slow = !ok; });
  }
  var lost = 0, told = false; function count(p) { lost = K.usedAudio(p).filter(function (k) { return !S.files[k]; }).length; if (ready) tellLost(); }
  function tellLost() { if (lost && !told) { told = true; ui.toast((lost === 1 ? 'One recording is' : lost + ' recordings are') + ' not on this device. Open the project file that has them inside', true); } }
  /* An earlier project turned up after this one was open. Untouched work makes room, otherwise the person decides. */
  function another(r) {
    function go(how) { return fetchAudio(r.project).then(function () { try { how(SL.cleanProject(r.project)); } catch (e) { console.error(e); } }); }
    if (!S.canUndo() && !S.canRedo() && !S.playing) return go(function (p) { S.load(p); });
    return ui.ask({ title: 'Your last project has loaded', text: 'It took a while to load ' + (r.project.name || 'it') + ' from this device. If you open it, Undo brings back what you have now.', buttons: [['Open it', 'open', 'main-act'], ['Stay here', 'stay']] }).then(function (a) { if (a === 'open') return go(function (p) { S.replace(p); }); });
  }
  function sure() { unsure = false; if (ready) S.saveNow(); }
  /* The kept project could not be opened. Nothing is written over it until the person has answered. */
  var broken = null;
  S.notOpened = function (p) { broken = typeof p === 'string' ? p : JSON.stringify(p); stuck = true; };
  function askBroken() { if (broken) ui.ask({ title: 'Your last project did not open', text: 'It is still on this device. Save it as a file first, so nothing is lost.', buttons: [['Save it as a file', 'save', 'main-act'], ['Leave it behind', 'no', 'quiet']] }).then(function (a) { if (a === null) return; var t = broken; return Promise.resolve(a === 'save' ? S.saveFile('last project.json', t) : true).then(function (ok) { if (ok) { stuck = false; broken = null; S.saveNow(); } else askBroken(); }); }); }
  /* The last project from this device, or null. start.js opens it. Always answers within about four seconds. */
  S.boot = function () {
    var found = [], hot = claude && claude.hot || window.claude && window.claude.hot, text = null, mine, LATE = {};
    try { if (hot && hot.data) found.push(parse(hot.data)); } catch (e) { }
    try { text = window.localStorage.getItem(LAST); } catch (e) { } mine = parse(text); if (text && !mine) S.notOpened(text); found.push(mine);
    var asked = inDb('project', 'readonly', function (s) { return s.get('last'); }).then(parse, function () { return null; });
    return limit(asked, 2600, LATE).then(function (r) {
      var last, other; if (r !== LATE) { unsure = false; found.push(r); }
      found = found.filter(Boolean).sort(newer); last = found[0] || null;
      if (r === LATE) asked.then(function (r) { if (r && (!last || newer(r, last) < 0)) another(r).then(sure, sure); else sure(); });
      /* Saved in a session that never got to see the big store: ask about what is in there. */
      else if (last && last.unsure && r && r !== last) { other = r; unsure = true; S.on('ready', function () { another(other).then(sure, sure); }); }
      if (!last) return null;
      if (Date.now() - last.at < 600000 && S.tabs.some(function (t) { return t.id === last.tab; })) S.tab = last.tab;
      return fetchAudio(last.project).then(function () { return last.project; });
    });
  };
  S.on('ready', function () {
    ready = true; var hot = window.claude && window.claude.hot; try { if (hot && hot.snapshot) hot.snapshot(record); } catch (e) { }
    tellLost(); askBroken();
    try { var asked = +window.sessionStorage.getItem('soundloft:mic'); window.sessionStorage.removeItem('soundloft:mic'); if (asked && Date.now() - asked < 120000) ui.toast('If you just allowed the microphone, press Record again'); } catch (e) { }
    if (!unsure) { S.saveNow(); setTimeout(clean, 4000); }
  });
  /* Throws away recordings nothing uses. Only once, at the start, when there is no undo history yet, and only when they are over a day old, in case another tab still needs them. */
  function clean() {
    if (S.canUndo() || S.canRedo() || unsure || stuck) return; var keep = {}; K.usedAudio(S.project).forEach(function (k) { keep[k] = 1; });
    inDb('audio', 'readwrite', function (s) { var r = s.openCursor(); r.onsuccess = function () { var c = r.result; if (!c) return; if (!keep[c.key] && Date.now() - (c.value.at || 0) > 86400000) c.delete(); c.continue(); }; }).catch(function () { });
  }

  /* ---- opening projects ---- */
  /* Puts a whole project in place of the open one, as one step that Undo can take back. */
  S.replace = function (p, label) {
    p = SL.cleanProject(K.unpack(p, S.files)); S.pause(); S.live.at = SL.clone(p.map.listener); S.live.values = {}; S.live.zoneNow = undefined;
    S.change(label || 'Open ' + p.name, function (now) { Object.keys(now).forEach(function (k) { delete now[k]; }); Object.assign(now, p); }, { what: 'all' }); S.load(S.project, true);
  };
  S.openText = function (text) {
    var p; try { p = JSON.parse(text); } catch (e) { ui.toast('This is not a Soundloft project file', true); return false; }
    if (p && p.asset !== undefined) return S.openAssetText(text);
    /* A project file may come from anyone, so only the parts Soundloft knows are taken over, each held in its range. */
    try { if (!p || !p.soundloft) throw new Error('This is not a Soundloft project file'); S.replace(SL.asset.strict(p)); } catch (e) { ui.toast(e.message, true); return false; }
    ui.toast('Opened ' + S.project.name + '. Undo brings the last one back'); return true;
  };
  function read(file, how) { return new Promise(function (yes, no) { var r = new FileReader(); r.onload = function () { yes(r.result); }; r.onerror = function () { no(r.error); }; r[how](file); }); }
  function pickFiles(accept, many) { return new Promise(function (yes) { var i = h('input', { type: 'file', accept: accept, multiple: !!many, 'aria-hidden': 'true', tabindex: '-1' }); i.style.cssText = 'position:fixed;left:-999px;opacity:0'; i.onchange = function () { yes([].slice.call(i.files)); i.remove(); }; i.addEventListener('cancel', function () { yes([]); i.remove(); }); document.body.appendChild(i); i.click(); }); }
  S.openFile = function (file) { return (file ? Promise.resolve([file]) : pickFiles('.json,application/json')).then(function (l) { return l[0] ? read(l[0], 'readAsText').then(S.openText, function () { ui.toast('That file could not be read', true); return false; }) : false; }); };

  /* ---- shared assets: one file format for Paintloop, Propbench and Soundloft ---- */
  /* The part of the project that one sound or one song needs: itself, the links on it and the controls those use. */
  function only(kind, id) {
    var now = S.project, p = SL.emptyProject(now.name), it, tracks = {};
    if (kind === 'sound') { p.sounds = [SL.clone(S.sound(id))]; it = now.map.items.find(function (i) { return i.sound === id; }); if (it) { it = SL.clone(it); it.x = it.y = 0; p.map.items = [it]; } p.links = now.links.filter(function (l) { return (l.target.kind === 'sound' && l.target.id === id) || (it && l.target.kind === 'item' && l.target.id === it.id); }); p.name = p.sounds[0].name; }
    else { p.songs = [SL.clone(S.song(id))]; p.song = id; p.name = p.songs[0].name; p.songs[0].tracks.forEach(function (t) { tracks[t.id] = 1; }); p.links = now.links.filter(function (l) { return l.change !== 'song' && (l.target.kind === 'music' || (l.target.kind === 'track' && tracks[l.target.id])); }); }
    p.links = SL.clone(p.links); p.custom = SL.clone(now.custom.filter(function (c) { return p.links.some(function (l) { return l.when === c.id; }); })); return p;
  }
  function picture(kind, p) {
    try { var c = document.createElement('canvas'), x, s = p.sounds[0], d, i; c.width = 256; c.height = 128; x = c.getContext('2d'); x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, 256, 128);
      if (kind === 'sound') { d = K.render(s, S.files, { sr: 22050 }); ui.wave(x, 256, 128, d.channels, { bar: 4 }); }
      else if (kind === 'music') p.songs[0].tracks.forEach(function (t) { t.notes.forEach(function (n) { i = typeof n.p === 'number' ? n.p : 30; x.fillStyle = typeof n.p === 'number' ? '#fff' : '#ce3029'; x.fillRect(n.t / (p.songs[0].bars * p.songs[0].beats) * 256, 122 - (i - 24) * 1.4, Math.max(2, n.d / (p.songs[0].bars * p.songs[0].beats) * 256 - 1), 2); }); });
      else p.map.items.forEach(function (i) { x.fillStyle = i.everywhere ? '#777' : '#fff'; x.beginPath(); x.arc(128 + i.x / p.map.size * 120, 64 + i.y / p.map.size * 120, 4, 0, 7); x.fill(); });
      d = c.toDataURL('image/webp', .8); return /^data:image\/(webp|png)/.test(d) ? d : undefined; } catch (e) { return undefined; }
  }
  /* Every added file needs a note on where it came from before it is shared. Own microphone recordings already have one. */
  function askSources(l) {
    if (!l.length) return Promise.resolve(true); var rows = l.map(function (s) { var r = { kind: 'own', note: '' }; r.el = h('div.stack', { style: { gap: '6px' } }, h('b', s.name), ui.choice({ label: 'Who made ' + s.name, bare: true, options: [['own', 'I made it'], ['free', 'Free to use'], ['unsure', 'Not sure']] }, 'own', function (v) { r.kind = v; }), ui.text({ label: 'Where ' + s.name + ' is from, and its license', bare: true, tip: 'For example the website and the license name' }, '', function (v) { r.note = v; })); r.el.querySelector('input').placeholder = 'Where it is from, and its license'; return r; });
    return ui.ask({ title: 'Where are these files from?', text: 'The shared asset keeps this note, so nobody uses a sound they may not use.', body: h('div.stack', rows.map(function (r) { return r.el; })), buttons: [['Save', 'yes', 'main-act'], ['Not now', null]] }).then(function (v) { if (!v) return false; rows.forEach(function (r, i) { l[i].source = { from: r.note || (r.kind === 'own' ? 'Made by the person who saved this' : 'Not noted'), licence: r.kind === 'own' ? 'Own work' : r.kind === 'free' ? 'Free to use, as noted by the person who saved this' : 'Unknown, check before use' }; }); return true; });
  }
  /* The file as text. what: 'soundscape', 'sound' or 'music'. */
  S.assetText = function (what, id) {
    var p = what === 'soundscape' ? SL.clone(S.project) : only(what, id), owner = what === 'soundscape' ? S.project : what === 'sound' ? S.sound(id) : S.song(id), all = S.project.shared || {}, notes; if (!owner.assetId) owner.assetId = SL.uid('asset-') + Math.random().toString(36).slice(2, 10);
    if (what === 'soundscape') delete p.shared; p = K.embed(p, S.files); notes = p.sounds.filter(function (s) { return s.kind === 'file'; }).map(function (s) { var o = s.source || {}; return { file: s.name, from: o.from || 'Not noted', licence: o.licence || 'Unknown, check before use' }; });
    var extra = SL.clone(all[owner.assetId] || {}); delete extra.preview; return JSON.stringify(SL.asset.wrap(what, p, { id: owner.assetId, name: p.name, licence: notes, preview: picture(what, p), extra: extra }));
  };
  S.saveShared = function () {
    var p = S.project, what = 'soundscape', sound = S.pick.sound || (p.sounds[0] || {}).id, song = S.pick.song || (p.songs[0] || {}).id, a, b, body, kinds = [['soundscape', 'Whole soundscape']]; if (p.sounds.length) kinds.push(['sound', 'One sound']); if (p.songs.length) kinds.push(['music', 'One song']);
    function pairs(l) { return l.map(function (x) { return [x.id, x.name]; }); } a = p.sounds.length ? ui.select({ label: 'Which sound', options: pairs(p.sounds) }, sound, function (v) { sound = v; }) : h('div'); b = p.songs.length ? ui.select({ label: 'Which song', options: pairs(p.songs) }, song, function (v) { song = v; }) : h('div'); a.hidden = b.hidden = true;
    body = h('div.stack', ui.choice({ label: 'What to save', options: kinds }, what, function (v) { what = v; a.hidden = v !== 'sound'; b.hidden = v !== 'music'; }), a, b);
    return ui.ask({ title: 'Save as shared asset', text: 'One file that Paintloop, Propbench and Soundloft all understand.', body: body, buttons: [['Save', 'yes', 'main-act'], ['Not now', null]] }).then(function (v) {
      if (!v) return false; var need = p.sounds.filter(function (s) { return s.kind === 'file' && !s.source && (what === 'soundscape' || (what === 'sound' && s.id === sound)); });
      return askSources(need).then(function (ok) { if (!ok) return false; var t = S.assetText(what, what === 'sound' ? sound : song), name = JSON.parse(t).name; if (t.length > SL.asset.MAX) { ui.toast('This would be over 25 MB, which is too big for a shared asset. Take out or shorten a recording', true); return false; }
        function go() { return S.saveFile(K.fileName(name, 'sound') + '.asset.json', t); } if (t.length <= SL.asset.WARN) return go(); return ui.ask({ title: 'This is a big file', text: 'It is ' + (t.length / 1e6).toFixed(1) + ' MB because of the recordings inside. Other studios may take a while to open it.', buttons: [['Save anyway', 'yes', 'main-act'], ['Not now', null]] }).then(function (v) { return v ? go() : false; }); });
    });
  };
  S.openAssetText = function (text) {
    var a, id, it; try { a = SL.asset.read(text); K.unpack(a.project, S.files); } catch (e) { ui.toast(e.message, true); return false; }
    var key = 'asset:' + SL.uid(); function keepExtra(p) { if (Object.keys(a.extra).length) (p.shared = p.shared || {})[a.id] = a.extra; }
    if (a.kind === 'soundscape') { a.project.assetId = a.id; a.project.name = a.name; keepExtra(a.project); S.replace(a.project, 'Open ' + a.name); }
    else if (a.kind === 'sound') {
      var r = a.project.sounds[0], links = a.project.links; r.assetId = a.id; r.name = a.name; id = S.addSound(r, { copy: true, key: key }); if (links.length && S.placeSound) it = S.placeSound(id, null, null, { key: key });
      S.change('Open ' + a.name, function (p) { keepExtra(p); if (it) { addControls(p, a.project); links.forEach(function (l) { l.id = SL.uid('l'); l.target = { kind: 'item', id: it }; p.links.push(l); }); } }, { key: key, what: 'all' }); if (S.showSounds) S.showSounds('project');
    } else {
      var g = a.project.songs[0]; g.id = SL.uid('song'); g.assetId = a.id; S.change('Open ' + a.name, function (p) { g.name = S.freeName(a.name, p.songs); p.songs.push(g); if (!p.song) p.song = g.id; keepExtra(p); addControls(p, a.project); a.project.links.filter(function (l) { return l.target.kind === 'track'; }).forEach(function (l) { l.id = SL.uid('l'); p.links.push(l); }); }, { key: key, what: 'all' }); S.choose('song', g.id);
    }
    ui.toast((a.kind === 'soundscape' ? 'Opened ' : 'Added ') + a.name + (a.big ? '. It is a big file, so it may take a moment' : '') + '. Undo takes it back'); return true;
  };
  function addControls(p, from) { from.custom.forEach(function (c) { if (!p.custom.some(function (x) { return x.id === c.id; })) p.custom.push(c); }); }
  S.openShared = function () { return pickFiles('.json,application/json').then(function (l) { if (!l[0]) return false; if (l[0].size > SL.asset.MAX) { ui.toast('This file is over 25 MB, which is too big to open safely', true); return false; } return read(l[0], 'readAsText').then(S.openAssetText, function () { ui.toast('That file could not be read', true); return false; }); }); };

  /* ---- adding sound files ---- */
  function decode(ab) {
    var C = window.OfflineAudioContext || window.webkitOfflineAudioContext, copy = ab.slice(0);
    return new Promise(function (yes, no) { var c = new C(2, 1, RATE), p = c.decodeAudioData(ab, yes, no); if (p && p.then) p.then(yes, no); }).then(function (b) { var l = [], i; for (i = 0; i < Math.min(2, b.numberOfChannels); i++) l.push(new Float32Array(b.getChannelData(i))); return { channels: l, sr: b.sampleRate }; }, function () { return D.readWav(copy); });
  }
  /* Changes the sample rate properly, through the browser. */
  function resample(chs, sr) {
    if (sr === RATE) return Promise.resolve(chs); var C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return Promise.resolve().then(function () { var c = new C(chs.length, Math.ceil(chs[0].length * RATE / sr), RATE), b = c.createBuffer(chs.length, chs[0].length, sr), s = c.createBufferSource(); chs.forEach(function (x, i) { b.copyToChannel(x, i); }); s.buffer = b; s.connect(c.destination); s.start(); return c.startRendering(); }).then(function (b) { return chs.map(function (_, i) { return new Float32Array(b.getChannelData(i)); }); }, function () { return chs.map(function (x) { return D.resample(x, sr / RATE); }); });
  }
  function tidyChannels(chs) {
    var i, same = chs.length === 2, p = D.peak(chs); for (i = 0; same && i < chs[0].length; i++) if (Math.abs(chs[0][i] - chs[1][i]) > 1e-4) same = false; if (same) chs = [chs[0]];
    if (p > 1) chs.forEach(function (c) { for (var j = 0; j < c.length; j++) c[j] /= p; }); return chs;
  }
  function keep(chs, name, source) { var key = SL.uid('a'); S.live.addFile(key, chs, RATE); S.files[key] = { channels: chs, sr: RATE }; return S.addSound({ id: SL.uid('f'), name: name, kind: 'file', audio: key, seconds: +(chs[0].length / RATE).toFixed(3), loop: false, finish: {}, source: source }); }
  S.keepSamples = keep;
  function length(file) { return Promise.race([new Promise(function (yes) { try { var a = new Audio(), u = URL.createObjectURL(file); a.preload = 'metadata'; a.onloadedmetadata = function () { yes(a.duration); URL.revokeObjectURL(u); }; a.onerror = function () { yes(0); URL.revokeObjectURL(u); }; a.src = u; } catch (e) { yes(0); } }), wait(1500).then(function () { return 0; })]); }
  function addOne(file) {
    var name = K.fileName(file.name.replace(/\.[^.]+$/, ''), 'Added sound');
    if (file.size > 150e6) { ui.toast(file.name + ' is too big. Cut it to 3 minutes or less first', true); return Promise.resolve(null); }
    return length(file).then(function (sec) {
      if (isFinite(sec) && sec > 1200) { ui.toast(file.name + ' is ' + clock(sec) + ' long. Cut it to 3 minutes or less first', true); return null; }
      return read(file, 'readAsArrayBuffer').then(decode).then(function (f) { return resample(f.channels, f.sr); }).then(function (chs) {
        var s = chs[0].length / RATE; if (s < .005) throw new Error('empty'); if (s <= MAX_FILE + .05) return keep(tidyChannels(chs), name);
        return ui.ask({ title: name + ' is ' + clock(s) + ' long', text: 'Soundloft keeps sounds of up to 3 minutes, so the page stays quick.', buttons: [['Keep the first 3 minutes', 'cut', 'main-act'], ['Leave it out', 'no']] }).then(function (a) { if (a !== 'cut') return null; chs = chs.map(function (c) { return c.slice(0, MAX_FILE * RATE); }); D.fades(chs, RATE, 0, .5); return keep(tidyChannels(chs), name); });
      }).catch(function () { ui.toast(file.name + ' could not be opened. Try a WAV or MP3 file', true); return null; });
    });
  }
  /* Opens the file picker, or takes a list of files. Gives a promise of the new sound ids. */
  S.addFiles = function (files) {
    return (files ? Promise.resolve([].slice.call(files)) : pickFiles('audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aac', true)).then(function (l) { var ids = []; return l.reduce(function (p, f) { return p.then(function () { return addOne(f); }).then(function (id) { if (id) ids.push(id); }); }, Promise.resolve()).then(function () { if (ids.length) ui.toast(ids.length === 1 ? 'Added ' + S.sound(ids[0]).name : 'Added ' + ids.length + ' sounds'); return ids; }); });
  };
  /* Drop files anywhere on the page. */
  var veil = null, deep = 0; function hasFiles(e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
  function hide() { deep = 0; if (veil) { veil.remove(); veil = null; } }
  window.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); deep++; if (!veil) document.body.appendChild(veil = h('div.sv-drop', h('div', ui.icon('open'), h('h2', 'Drop to add'), h('p', 'Sound files, or a Soundloft project')))); });
  window.addEventListener('dragleave', function (e) { if (hasFiles(e) && --deep <= 0) hide(); });
  window.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  window.addEventListener('drop', function (e) { if (!hasFiles(e)) return; e.preventDefault(); hide(); var l = [].slice.call(e.dataTransfer.files), p = l.find(function (f) { return /\.json$/i.test(f.name); }); if (p) S.openFile(p); else if (l.length) S.addFiles(l); });

  /* ---- recording ---- */
  /* Cuts the silence off both ends but leaves a breath before and a tail after. */
  S.trimSilence = function (b, sr) {
    var w = Math.max(1, Math.round(sr * .01)), n = Math.floor(b.length / w), lv = [], i, j, s, top = 0, floor, t, a, z; if (n < 3) return b;
    for (i = 0; i < n; i++) { s = 0; for (j = 0; j < w; j++) s += b[i * w + j] * b[i * w + j]; lv.push(Math.sqrt(s / w)); top = Math.max(top, lv[i]); }
    floor = lv.slice().sort(function (x, y) { return x - y; })[Math.floor(n * .1)]; t = Math.max(.0006, Math.min(top * .25, Math.max(top * .025, floor * 2.2)));
    for (a = 0; a < n && lv[a] < t; a++); for (z = n - 1; z > a && lv[z] < t; z--); if (a >= n) return b;
    return b.slice(Math.max(0, a * w - Math.round(sr * .03)), Math.min(b.length, (z + 1) * w + Math.round(sr * .15)));
  };
  /* Raw samples from the microphone. Nothing is ever sent to the speakers. Gives {stop(): {samples, sr}, level: 0 to 1, count} */
  function listen(stream) {
    var C = window.AudioContext || window.webkitAudioContext, c = new C(), src = c.createMediaStreamSource(stream), parts = [], me = { level: 0, count: 0, sr: c.sampleRate, peaks: [] }, node, mute = c.createGain(), over = false; mute.gain.value = 0; mute.connect(c.destination);
    function take(b) { if (over) return; var p = 0, i; for (i = 0; i < b.length; i++) p = Math.max(p, Math.abs(b[i])); parts.push(b); me.count += b.length; me.level = Math.max(p, me.level * .7); me.peaks.push(p); }
    function old() { node = c.createScriptProcessor(2048, 1, 1); node.onaudioprocess = function (e) { take(new Float32Array(e.inputBuffer.getChannelData(0))); }; src.connect(node); node.connect(mute); }
    me.stop = function () { over = true; try { src.disconnect(); node.disconnect(); mute.disconnect(); } catch (e) { } stream.getTracks().forEach(function (t) { t.stop(); }); c.close().catch(function () { }); var o = new Float32Array(me.count), at = 0; parts.forEach(function (b) { o.set(b, at); at += b.length; }); return { samples: o, sr: me.sr }; };
    var code = 'registerProcessor("soundloft-mic",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){var x=i[0][0];if(x)for(var k=0;k<x.length;k++){this.b[this.n++]=x[k];if(this.n===2048){this.port.postMessage(this.b);this.b=new Float32Array(2048);this.n=0}}return true}})', url;
    return Promise.race([c.resume(), wait(1500)]).then(function () {
      if (!c.audioWorklet || !window.AudioWorkletNode) return old();
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); return Promise.race([c.audioWorklet.addModule(url), wait(1500).then(function () { throw new Error('slow'); })]).then(function () { node = new AudioWorkletNode(c, 'soundloft-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = function (e) { take(e.data); }; src.connect(node); node.connect(mute); }).catch(old).then(function () { URL.revokeObjectURL(url); });
    }).then(function () { return me; });
  }
  function reason(e) {
    var n = e && e.name; if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No microphone was found on this device.'; if (n === 'NotReadableError') return 'Another app is using the microphone. Close it, then try again.';
    if (n === 'NotAllowedError' || n === 'SecurityError') return S.inFrame ? 'The microphone is not allowed here yet. If you just said yes, press Record again. In the phone and tablet apps it is always switched off.' : 'The microphone was not allowed. You can change that next to the address of this page, then try again.';
    return 'This browser does not let the page use a microphone.';
  }
  var panel = null;
  /* Opens the recording panel. Gives a promise of the new sound's id, or null. */
  S.record = function () {
    if (panel) return panel;
    return panel = new Promise(function (finish) {
      var was = document.activeElement, mic = null, take = null, key = null, listening = false, raf = 0, dead = false, starting = false;
      var time = h('div.sv-time', '0:00'), say = h('p.sv-say', { 'aria-live': 'polite' }, 'Press Record, then make your sound'), row = h('div.row'), level = h('i'), view = ui.canvas(draw), name = ui.text({ label: 'Name', tip: 'What this sound is called in your list' }, 'Recording', function () { }), more = h('div.sv-more'); name.hidden = true;
      var box = h('div.ask.sv-rec', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Record a sound' }, h('h2', 'Record a sound'), h('div.stage.sv-scope', h('div.sv-wave', view.el), h('div.sv-under', time, h('div.sv-level', { tip: 'How loud the microphone hears you. Aim for the middle' }, level))), say, name, row, more), cover = h('div.veil', box);
      function draw(x, w, hh) { if (take) return ui.wave(x, w, hh, [take], { bar: 4 }); var n = Math.floor(w / 4), l = mic ? mic.peaks.slice(-n) : [], i, p; x.fillStyle = '#333'; x.fillRect(0, hh / 2 - .5, w, 1); x.fillStyle = '#ce3029'; for (i = 0; i < l.length; i++) { p = Math.max(1, Math.pow(l[i], .6) * (hh - 8)); x.fillRect(i * 4, hh / 2 - p / 2, 3, p); } }
      function button(t, kind, icon, on, tip) { return ui.button(t, { kind: kind, icon: icon, on: on, tip: tip }); }
      function show(mode) {
        name.hidden = mode !== 'done'; more.textContent = ''; time.classList.toggle('on', mode === 'on');
        if (mode === 'on') ui.fill(row, button('Stop', 'red', 'stop', stop, 'Ends the recording'), button('Cancel', 'quiet', null, close));
        else if (mode === 'done') ui.fill(row, button(listening ? 'Stop' : 'Listen', '', listening ? 'stop' : 'play', hear, 'Plays what you recorded'), button('Use it', 'main-act', 'check', use, 'Adds it to your sounds'), button('Again', '', 'mic', begin, 'Throws this one away and records a new one'), button('Cancel', 'quiet', null, close));
        else ui.fill(row, button('Record', 'red', 'mic', begin, 'Starts recording, up to 60 seconds'), button('Cancel', 'quiet', null, close));
        var f = row.querySelector('button'); if (f) f.focus();
      }
      function refused(e) {
        show('idle'); say.textContent = reason(e); say.classList.add('bad');
        ui.fill(more, h('p.note', 'Other ways to get your own sound in:'), h('div.row', button('Add a sound file', '', 'file', function () { close(); S.addFiles(); }, 'Pick a sound from this device. On a tablet this can also open its own recorder'), S.canCopySelf() && !document.querySelector('script[data-file]') && button('Save Soundloft as a file', '', 'save', function () { S.saveSelf(); }, 'A copy you open yourself in a browser. The microphone can work there')));
      }
      function begin() {
        if (starting) return; drop(); S.pause(); S.live.stopSound('hear'); take = null; say.classList.remove('bad'); say.textContent = 'Waiting for the microphone'; view.redraw(); starting = true;
        var md = navigator.mediaDevices, ask; S.saveNow(); try { window.sessionStorage.setItem('soundloft:mic', Date.now()); } catch (e) { }
        try { ask = md && md.getUserMedia ? md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }) : Promise.reject(new Error('none')); } catch (e) { ask = Promise.reject(e); }
        ask.then(function (stream) { if (dead) { stream.getTracks().forEach(function (t) { t.stop(); }); return null; } return listen(stream).catch(function (e) { stream.getTracks().forEach(function (t) { t.stop(); }); throw e; }); }).then(function (m) { starting = false; if (!m) return; try { window.sessionStorage.removeItem('soundloft:mic'); } catch (e) { } if (dead) { m.stop(); return; } mic = m; say.textContent = 'Recording. Make your sound'; show('on'); run(); }, function (e) { starting = false; try { window.sessionStorage.removeItem('soundloft:mic'); } catch (x) { } if (!dead) refused(e); });
      }
      function run() { if (!mic) return; var s = mic.count / mic.sr, v = Math.pow(mic.level, .6); time.textContent = clock(s) + ' of 1:00'; level.style.transform = 'scaleX(' + v.toFixed(3) + ')'; level.className = mic.level > .97 ? 'hot' : ''; if (mic.level > .97) say.textContent = 'Too loud. Move back a little'; view.redraw(); if (s >= MAX_RECORD) return stop(); raf = requestAnimationFrame(run); }
      function stop() {
        if (!mic) return; cancelAnimationFrame(raf); var r = mic.stop(); mic = null; level.style.transform = 'scaleX(0)'; say.textContent = 'One moment';
        var b = r.samples.slice(0, MAX_RECORD * r.sr); if (!b.length || D.peak([b]) < .002) { show('idle'); time.textContent = '0:00'; say.textContent = 'Nothing was heard. Check that the microphone is not muted, then try again'; say.classList.add('bad'); return; }
        D.clean([b]); resample([S.trimSilence(b, r.sr)], r.sr).then(function (chs) { if (dead) return; take = chs[0]; key = SL.uid('a'); S.live.addFile(key, [take], RATE); time.textContent = (take.length / RATE).toFixed(1) + ' seconds'; say.textContent = 'Listen, then keep it or try again'; view.redraw(); show('done'); });
      }
      function hear() { if (listening) { listening = false; S.listenStop(); show('done'); return; } listening = true; show('done'); S.hear({ id: 'recording', name: 'Recording', kind: 'file', audio: key, loop: false, finish: {} }); }
      var off = S.on('heard', function (id) { if (id === 'recording' && listening) { listening = false; if (take && !dead) show('done'); } });
      function drop() { if (listening) { listening = false; S.listenStop(); } if (key) { delete S.files[key]; key = null; } }
      function use() { var t = take, n = name.input.value.trim() || 'Recording'; close(true); var id = keep([t], S.freeName(n, S.project.sounds), { from: 'Recorded in Soundloft', licence: 'Own recording' }); S.saveNow(); ui.toast('Added ' + S.sound(id).name); finish(id); }
      function close(kept) { if (dead) return; drop(); dead = true; off(); cancelAnimationFrame(raf); if (mic) { mic.stop(); mic = null; } cover.remove(); document.removeEventListener('keydown', esc, true); panel = null; if (was && was.focus) was.focus(); if (kept !== true) finish(null); }
      function esc(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } if (e.key === 'Tab') { var l = [].slice.call(box.querySelectorAll('button,input')).filter(function (b) { return !b.closest('[hidden]'); }), i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); } } }
      document.body.appendChild(cover); document.addEventListener('keydown', esc, true); show('idle'); view.redraw();
    });
  };
})();
