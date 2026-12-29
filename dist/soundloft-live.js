/* Soundloft live 0.1.0. Plays a Soundloft project in any web page. Made entirely in code, no other files needed.
   button.onclick = async function () { var loft = await Soundloft.play(project); loft.set('rain', 0.8); }; */
(function (root) { var SL = root.Soundloft = { version: "0.1.0", modules: [] }; SL.define = function (name, build) { SL.modules.push([name, build]); build(SL); }; })(typeof globalThis !== 'undefined' ? globalThis : self);
Soundloft.define("core", function (SL) {
  SL.MAKERS = {}; SL.LIBRARY = []; SL.INSTRUMENTS = {}; SL.STYLES = {};
  SL.uid = function (prefix) { return (prefix || 'x') + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7); };
  SL.clone = function (o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); };
  SL.clamp = function (v, a, b) { v = +v; return v !== v ? a : v < a ? a : v > b ? b : v; };
  SL.lerp = function (a, b, t) { return a + (b - a) * t; };

  /* A setting is {label, tip, value, min, max, step, unit} (slider),
     {label, tip, value: true} (switch) or {label, tip, value, options: [[value, 'Label'], ...]} (choice). */
  SL.cleanSettings = function (spec, given) {
    var out = {}, k, d, v;
    given = given || {};
    for (k in spec) {
      d = spec[k]; v = given[k];
      if (d.options) out[k] = d.options.some(function (o) { return o[0] === v; }) ? v : d.value;
      else if (typeof d.value === 'boolean') out[k] = v === undefined ? d.value : !!v;
      else out[k] = v === undefined || v === null || !isFinite(v) ? d.value : SL.clamp(v, d.min, d.max);
    }
    return out;
  };
  /* New random settings. amount 1 = anywhere in range, 0.15 = a small nudge. */
  SL.shuffleSettings = function (spec, given, amount, rnd) {
    var now = SL.cleanSettings(spec, given), out = {}, k, d, v;
    rnd = rnd || Math.random;
    for (k in spec) {
      d = spec[k];
      if (d.fixed) { out[k] = now[k]; continue; }
      if (d.options) out[k] = rnd() < amount ? d.options[Math.floor(rnd() * d.options.length)][0] : now[k];
      else if (typeof d.value === 'boolean') out[k] = rnd() < amount * 0.5 ? !now[k] : now[k];
      else {
        v = amount >= 1 ? d.min + (d.max - d.min) * rnd() : now[k] + (d.max - d.min) * (rnd() * 2 - 1) * amount;
        if (d.step) v = Math.round((v - d.min) / d.step) * d.step + d.min;
        out[k] = +SL.clamp(v, d.min, d.max).toFixed(6);
      }
    }
    return out;
  };
});
Soundloft.define("dsp", function (SL) {
  var D = SL.dsp = {}, TAU = Math.PI * 2;

  SL.rng = function (seed) {
    var a = (Math.imul((seed | 0) + 0x9e3779b9, 0x85ebca6b) ^ 0x5bf03635) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  D.buffer = function (n) { return new Float32Array(Math.max(1, Math.round(n))); };
  D.hz = function (midi) { return 440 * Math.pow(2, (midi - 69) / 12); };
  D.midi = function (hz) { return 69 + 12 * Math.log2(hz / 440); };
  D.db = function (x) { return Math.pow(10, x / 20); };
  function at(v, i, sr) { return typeof v === 'function' ? v(i / sr) : typeof v === 'number' ? v : v[i < v.length ? i : v.length - 1]; }
  D.at = at;

  /* ---- sources ---- */
  D.noise = function (n, rnd, color) {
    var b = D.buffer(n), i, w, p0 = 0, p1 = 0, p2 = 0, l = 0;
    for (i = 0; i < b.length; i++) {
      w = rnd() * 2 - 1;
      if (color === 'pink') { p0 = .99765 * p0 + w * .099046; p1 = .963 * p1 + w * .2965164; p2 = .57 * p2 + w * 1.0526913; b[i] = (p0 + p1 + p2 + w * .1848) * .22; }
      else if (color === 'brown') { l = l * .996 + w * .06; b[i] = l * 1.6; }
      else b[i] = w;
    }
    return b;
  };
  /* Slow random curve between 0 and 1, about `rate` new values per second. For gusts, wobble, drift. */
  D.drift = function (n, sr, rate, rnd) {
    var b = D.buffer(n), a = rnd(), c = rnd(), f = 0, step = rate / sr, i;
    for (i = 0; i < b.length; i++) { b[i] = a + (c - a) * f * f * (3 - 2 * f); f += step; if (f >= 1) { f -= Math.floor(f); a = c; c = rnd(); } }
    return b;
  };
  function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }
  /* Oscillator. shape: sine, triangle, square, saw, pulse. freq: number, function(seconds) or array.
     o: {width (pulse 0.05 to 0.95), phase 0 to 1, detune cents, fm: array of Hz to add} */
  D.osc = function (n, sr, shape, freq, o) {
    o = o || {};
    var b = D.buffer(n), p = o.phase || 0, w = SL.clamp(o.width === undefined ? .5 : o.width, .03, .97), mul = Math.pow(2, (o.detune || 0) / 1200), i, f, dt, q, v;
    for (i = 0; i < b.length; i++) {
      f = at(freq, i, sr) * mul + (o.fm ? o.fm[i] : 0);
      dt = SL.clamp(Math.abs(f) / sr, 0, .49);
      if (shape === 'sine') v = Math.sin(p * TAU);
      else if (shape === 'triangle') v = 1 - 4 * Math.abs(p - .5);
      else if (shape === 'saw') v = 2 * p - 1 - blep(p, dt || 1e-6);
      else { q = (p + 1 - w) % 1; v = (p < w ? 1 : -1) + blep(p, dt || 1e-6) - blep(q, dt || 1e-6); if (w !== .5) v -= 2 * w - 1; }
      b[i] = v; p += f < 0 ? -dt : dt; p -= Math.floor(p);
    }
    return b;
  };
  /* Struck object: list of ringing tones [{f, a, d}] (Hz, loudness, seconds until quiet). */
  D.modes = function (n, sr, list) {
    var b = D.buffer(n), k, m, i, r, c, y1, y2, y, len;
    for (k = 0; k < list.length; k++) {
      m = list[k]; if (!(m.f > 0) || m.f > sr * .47) continue;
      r = Math.exp(-6.9 / (Math.max(.004, m.d) * sr)); c = 2 * r * Math.cos(TAU * m.f / sr); y1 = 0; y2 = 0;
      len = Math.min(b.length, Math.ceil(m.d * sr * 1.4));
      y = m.a * Math.sin(TAU * m.f / sr);
      for (i = 0; i < len; i++) { b[i] += y1; var t = c * y1 - r * r * y2 + (i === 0 ? y : 0); y2 = y1; y1 = t; }
    }
    return b;
  };

  /* ---- shaping, all in place unless said ---- */
  /* Filter. type: low, high, band, notch. cut: Hz (number, function(seconds) or array). q: 0.5 soft to 20 ringing. Always stable. */
  D.filter = function (b, sr, type, cut, q) {
    var a = 0, c = 0, fixed = typeof cut === 'number', k = 1 / SL.clamp(q || .707, .3, 40), g, d, e, f, v1, v2, v3, i, hz;
    function set(h) { g = Math.tan(Math.PI * SL.clamp(h, 12, sr * .46) / sr); d = 1 / (1 + g * (g + k)); e = g * d; f = g * e; }
    set(at(cut, 0, sr));
    for (i = 0; i < b.length; i++) {
      if (!fixed && (i & 15) === 0) { hz = at(cut, i, sr); set(hz); }
      v3 = b[i] - c; v1 = d * a + e * v3; v2 = c + e * a + f * v3; a = 2 * v1 - a; c = 2 * v2 - c;
      b[i] = type === 'low' ? v2 : type === 'high' ? b[i] - k * v1 - v2 : type === 'band' ? v1 * k : b[i] - k * v1;
    }
    return b;
  };
  D.gain = function (b, g, sr) { for (var i = 0; i < b.length; i++) b[i] *= at(g, i, sr || 1); return b; };
  /* Envelope made of points [[seconds, level], ...], straight lines between them. bend above 1 makes falls quicker at first. */
  D.points = function (n, sr, pts, bend) {
    var b = D.buffer(n), j = 0, i, t, p, q, f, v;
    for (i = 0; i < b.length; i++) {
      t = i / sr; while (j < pts.length - 1 && t >= pts[j + 1][0]) j++;
      p = pts[j]; q = pts[j + 1];
      if (!q) v = p[1]; else if (t < p[0]) v = p[1];
      else { f = (t - p[0]) / Math.max(1e-6, q[0] - p[0]); if (bend && bend !== 1) f = q[1] < p[1] ? 1 - Math.pow(1 - f, bend) : f; v = p[1] + (q[1] - p[1]) * f; }
      b[i] = v;
    }
    return b;
  };
  /* Natural fade: quick start then exponential fall. seconds = time until nearly silent. */
  D.decay = function (n, sr, seconds, attack) {
    var b = D.buffer(n), a = Math.max(1, (attack || .001) * sr), k = 6.9 / (Math.max(.003, seconds) * sr), i;
    for (i = 0; i < b.length; i++) b[i] = (i < a ? i / a : 1) * Math.exp(-k * i);
    return b;
  };
  D.multiply = function (b, e) { for (var i = 0; i < b.length; i++) b[i] *= i < e.length ? e[i] : 0; return b; };
  D.drive = function (b, amount) { var g = 1 + Math.max(0, amount) * 12, m = 1 / Math.tanh(Math.min(g, 3)); if (amount > 0) for (var i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * g) * m; return b; };
  /* Old computer grit. bits 2 to 16, hold = how many samples each value is held for. */
  D.crush = function (b, bits, hold) {
    var s = Math.pow(2, SL.clamp(bits, 1, 16) - 1), h = 0, v = 0, i; hold = Math.max(1, hold || 1);
    for (i = 0; i < b.length; i++) { if (h <= 0) { v = Math.round(b[i] * s) / s; h += hold; } h--; b[i] = v; }
    return b;
  };
  /* Add src into dst starting at `start` samples. wrap = true folds the end round to the beginning, for loops. */
  D.mix = function (dst, src, start, gain, wrap) {
    var n = dst.length, i, j; start = Math.round(start || 0); gain = gain === undefined ? 1 : gain;
    for (i = 0; i < src.length; i++) { j = start + i; if (wrap) j = ((j % n) + n) % n; else if (j < 0) continue; else if (j >= n) break; dst[j] += src[i] * gain; }
    return dst;
  };
  /* Play back faster or slower. Returns a new buffer. */
  D.resample = function (b, rate) {
    var n = Math.max(1, Math.floor((b.length - 1) / rate)), o = D.buffer(n), i, x, k, f;
    for (i = 0; i < n; i++) { x = i * rate; k = Math.floor(x); f = x - k; o[i] = b[k] + ((b[k + 1] || 0) - b[k]) * f; }
    return o;
  };
  /* Echo. Returns a new buffer, longer by the tail. feedback is held at 0.85 or less. */
  D.echo = function (b, sr, time, feedback, mix, tail) {
    var d = Math.max(1, Math.round(SL.clamp(time, .002, 2) * sr)), fb = SL.clamp(feedback, 0, .85), o = D.buffer(b.length + (tail || 0) * sr), w = D.buffer(o.length), i, x;
    for (i = 0; i < o.length; i++) { x = i < b.length ? b[i] : 0; w[i] = x + (i >= d ? w[i - d] * fb : 0); o[i] = x + (i >= d ? w[i - d] : 0) * mix; }
    return o;
  };
  /* Room. b mono in, returns [left, right] with the room only (no dry sound), longer by `seconds`. */
  D.room = function (b, sr, seconds, damp, rnd) {
    var combs = [.0297, .0371, .0411, .0437], alls = [.005, .0017], n = b.length + Math.round(seconds * sr), out = [], s, c, i, L, buf, p, lp, g, y, x, o, acc;
    seconds = SL.clamp(seconds, .05, 12); damp = SL.clamp(damp, 0, .95);
    for (s = 0; s < 2; s++) {
      acc = D.buffer(n);
      for (c = 0; c < 4; c++) {
        L = Math.round((combs[c] + s * .00053 + (rnd ? rnd() * .0006 : 0)) * sr); g = Math.pow(.001, (L / sr) / seconds); buf = D.buffer(L); p = 0; lp = 0;
        for (i = 0; i < n; i++) { y = buf[p]; lp = y * (1 - damp) + lp * damp; buf[p] = (i < b.length ? b[i] : 0) + lp * g; if (++p >= L) p = 0; acc[i] += y * .25; }
      }
      for (c = 0; c < 2; c++) {
        L = Math.round((alls[c] + s * .0002) * sr); buf = D.buffer(L); p = 0;
        for (i = 0; i < n; i++) { x = acc[i]; o = buf[p]; y = -x * .6 + o; buf[p] = x + o * .6; if (++p >= L) p = 0; acc[i] = y; }
      }
      out.push(acc);
    }
    return out;
  };
  /* Room fingerprint for a live reverb. Returns [left, right], loudness already evened out. */
  D.impulse = function (sr, seconds, damp, rnd) {
    var n = Math.max(64, Math.round(seconds * sr)), out = [], s, b, i, lp, e, k, t;
    for (s = 0; s < 2; s++) {
      b = D.buffer(n); lp = 0; e = 0;
      for (i = 0; i < n; i++) { t = i / n; k = SL.clamp(damp * (.3 + t * .7), 0, .97); lp = lp * k + (rnd() * 2 - 1) * (1 - k); b[i] = lp * Math.pow(1 - t, 2) * Math.exp(-3.5 * t) * Math.min(1, i / (sr * .004)); e += b[i] * b[i]; }
      e = 1 / Math.sqrt(e || 1); for (i = 0; i < n; i++) b[i] *= e; out.push(b);
    }
    return out;
  };
  /* Mono to stereo. pan -1 left to 1 right. */
  D.pan = function (b, pan) {
    var a = (SL.clamp(pan, -1, 1) + 1) * Math.PI / 4, l = Math.cos(a), r = Math.sin(a), L = D.buffer(b.length), R = D.buffer(b.length), i;
    for (i = 0; i < b.length; i++) { L[i] = b[i] * l; R[i] = b[i] * r; }
    return [L, R];
  };

  /* ---- finishing: what makes every sound safe ---- */
  D.peak = function (chs) { var p = 0, c, i, v; for (c = 0; c < chs.length; c++) for (i = 0; i < chs[c].length; i++) { v = Math.abs(chs[c][i]); if (v > p || v !== v) p = v; if (v !== v) return NaN; } return p; };
  /* Loudness: the level of the loudest 50 ms stretch, with rumble and hiss counting less, like our ears. */
  D.loudness = function (chs, sr) {
    var w = Math.max(1, Math.round(sr * .05)), best = 0, c, i, sum = 0, m, y = 0, x1 = 0, hp = 0, a = Math.exp(-TAU * 180 / sr), n = chs[0].length, e;
    for (i = 0; i < n; i++) {
      m = 0; for (c = 0; c < chs.length; c++) m += chs[c][i]; m /= chs.length;
      hp = a * (hp + m - x1); x1 = m; y = y * .35 + (hp * .8 + m * .2) * .65; sum += y * y;
      if ((i + 1) % w === 0 || i === n - 1) { e = Math.sqrt(sum / w); if (e > best) best = e; sum = 0; }
    }
    return best;
  };
  D.clean = function (chs) {
    var c, i, b, x1, y; for (c = 0; c < chs.length; c++) { b = chs[c]; x1 = 0; y = 0; for (i = 0; i < b.length; i++) { var x = b[i]; if (!(x > -1e6 && x < 1e6)) x = 0; y = x - x1 + .9995 * y; x1 = x; b[i] = y; } } return chs;
  };
  D.fades = function (chs, sr, fadeIn, fadeOut) {
    chs.forEach(function (b) { var a = Math.min(b.length >> 1, Math.round(fadeIn * sr)), z = Math.min(b.length >> 1, Math.round(fadeOut * sr)), i, n = b.length;
      for (i = 0; i < a; i++) b[i] *= .5 - .5 * Math.cos(Math.PI * i / a); for (i = 0; i < z; i++) b[n - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / z); }); return chs;
  };
  /* Seamless loop: the last `cross` seconds are blended over the first. Returns new, shorter buffers. */
  D.loopify = function (chs, sr, cross) {
    var n = chs[0].length, x = Math.min(Math.round(cross * sr), Math.floor(n / 2));
    return chs.map(function (b) { var o = b.slice(0, n - x), i, t; for (i = 0; i < x; i++) { t = (i + .5) / x * Math.PI / 2; o[i] = b[i] * Math.sin(t) + b[n - x + i] * Math.cos(t); } return o; });
  };
  /* Look-ahead limiter: no sample leaves above `ceiling`. In place. loop = true lets it wrap round. */
  D.limit = function (chs, sr, ceiling, loop) {
    var n = chs[0].length, look = Math.max(1, Math.round(sr * .004)), rel = Math.exp(-1 / (sr * .08)), need = new Float32Array(n), i, c, p, v, g, hot = false;
    ceiling = ceiling || .89;
    for (i = 0; i < n; i++) { p = 0; for (c = 0; c < chs.length; c++) { v = Math.abs(chs[c][i]); if (v > p) p = v; } need[i] = p > ceiling ? ceiling / p : 1; if (need[i] < 1) hot = true; }
    if (!hot) return chs;
    var env = new Float32Array(n), s = 1 / look, k, pass;
    for (pass = 0, g = 1; pass < (loop ? 2 : 1); pass++) for (i = 0; i < n; i++) { g = Math.min(need[i], 1 - (1 - g) * rel); env[i] = g; }
    for (pass = 0, g = 1; pass < (loop ? 2 : 1); pass++) for (i = n - 1; i >= 0; i--) { g = Math.min(env[i], g + s); env[i] = g; }
    for (c = 0; c < chs.length; c++) for (i = 0; i < n; i++) { v = chs[c][i] * env[i]; chs[c][i] = v > ceiling ? ceiling : v < -ceiling ? -ceiling : v; }
    return chs;
  };

  /* ---- files ---- */
  /* 16-bit WAV as an ArrayBuffer. loop adds loop marks that game engines read. */
  D.wav = function (chs, sr, loop) {
    var n = chs[0].length, nc = chs.length, data = n * nc * 2, extra = loop ? 68 : 0, buf = new ArrayBuffer(44 + data + extra), v = new DataView(buf), i, c, o = 44, x;
    function s(p, t) { for (var j = 0; j < t.length; j++) v.setUint8(p + j, t.charCodeAt(j)); }
    s(0, 'RIFF'); v.setUint32(4, 36 + data + extra, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true); v.setUint32(24, sr, true); v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, data, true);
    for (i = 0; i < n; i++) for (c = 0; c < nc; c++) { x = SL.clamp(chs[c][i], -1, 1); v.setInt16(o, Math.round(x * 32767), true); o += 2; }
    if (loop) { s(o, 'smpl'); v.setUint32(o + 4, 60, true); v.setUint32(o + 16, Math.round(1e9 / sr), true); v.setUint32(o + 20, 60, true); v.setUint32(o + 36, 1, true); v.setUint32(o + 56, n - 1, true); }
    return buf;
  };
  /* Read a plain 16-bit PCM WAV (the kind D.wav writes). Returns {channels, sr}. */
  D.readWav = function (ab) {
    var v = new DataView(ab), p = 12, nc = 1, sr = 44100, id, len, chs = null, i, c, n;
    if (v.byteLength < 44 || v.getUint32(0) !== 0x52494646) throw new Error('This is not a WAV file');
    while (p + 8 <= v.byteLength) {
      id = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)); len = v.getUint32(p + 4, true); p += 8;
      if (id === 'fmt ') { if (v.getUint16(p, true) !== 1 || v.getUint16(p + 14, true) !== 16) throw new Error('Only plain 16-bit WAV can be read here'); nc = v.getUint16(p + 2, true); sr = v.getUint32(p + 4, true); if (nc < 1 || nc > 2 || sr < 4000 || sr > 192000) throw new Error('This WAV file has a channel count or speed that can not be used'); }
      if (id === 'data') { len = Math.min(len, v.byteLength - p); n = Math.floor(len / 2 / nc); if (n > sr * 600) throw new Error('This recording is too long to open safely'); chs = []; for (c = 0; c < nc; c++) chs.push(new Float32Array(n)); for (i = 0; i < n; i++) for (c = 0; c < nc; c++) chs[c][i] = v.getInt16(p + (i * nc + c) * 2, true) / 32768; }
      p += len + (len & 1);
    }
    if (!chs) throw new Error('No sound found in this WAV file');
    return { channels: chs, sr: sr };
  };
});
Soundloft.define("sounds", function (SL) {
  var D = SL.dsp;
  /* Every sound has these, whatever made it. */
  SL.FINISH = {
    volume: { label: 'Volume', tip: 'How loud this sound is next to the others', value: 1, min: 0, max: 1.5, step: .01, unit: '%' },
    pitch: { label: 'Pitch', tip: 'Shifts the whole sound lower or higher, in piano keys', value: 0, min: -24, max: 24, step: 1, unit: 'keys' },
    low: { label: 'Cut lows', tip: 'Removes rumble from the bottom of the sound', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    high: { label: 'Cut highs', tip: 'Makes the sound duller, as if heard through a wall', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    room: { label: 'Room', tip: 'Adds the echo of a space around the sound', value: 0, min: 0, max: 1, step: .01, unit: '%' },
    roomSize: { label: 'Room size', tip: 'From a small cupboard to a huge cave', value: .35, min: 0, max: 1, step: .01, unit: '%' },
    fadeIn: { label: 'Fade in', tip: 'How gently the sound begins', value: 0, min: 0, max: 3, step: .01, unit: 's' },
    fadeOut: { label: 'Fade out', tip: 'How gently the sound ends', value: 0, min: 0, max: 3, step: .01, unit: 's' },
    reverse: { label: 'Backwards', tip: 'Plays the sound from the end to the start', value: false },
  };
  SL.CEILING = .89;         // no rendered sound goes above this
  SL.LOUD = .16;            // loudness every sound is evened out to before its own volume

  /* SL.maker({id, name, group, tip, loop, settings, make(s, x)})
     make gets cleaned settings s and x = {sr, rnd, seed, n(seconds) -> samples}. It returns a Float32Array or [left, right].
     loop: true means it is a steady sound; make returns a stretch and it is blended into a seamless loop (skip with seamless: true).
     loud: relative loudness (1 normal, .5 for a soft thing, 1.4 for thunder). */
  SL.maker = function (m) { m.settings = m.settings || {}; SL.MAKERS[m.id] = m; return m; };
  /* SL.ready({id, name, group, maker, settings, seed, finish, tags, tip}) adds a ready sound to the library. */
  SL.ready = function (r) { r.seed = r.seed || 1; SL.LIBRARY.push(r); return r; };

  SL.isLoop = function (r) { if (!r) return false; if (r.kind === 'file') return !!r.loop; var m = SL.MAKERS[r.maker]; if (!m) return false; return typeof m.loop === 'function' ? !!m.loop(SL.cleanSettings(m.settings, r.settings)) : !!m.loop; };

  /* One place all samples pass through: cleans, shapes, loops, evens out loudness, fades and limits. */
  SL.finishSound = function (chs, sr, o) {
    var f = SL.cleanSettings(SL.FINISH, o.finish), loop = !!o.loop, rnd = SL.rng((o.seed || 1) + 77), k, wet, i, c, loud, pk;
    chs = D.clean(chs.map(function (b) { return b.length ? b : D.buffer(1); }));
    if (chs.length === 2 && chs[0].length !== chs[1].length) { k = Math.min(chs[0].length, chs[1].length); chs = [chs[0].slice(0, k), chs[1].slice(0, k)]; }
    if (f.reverse) chs.forEach(function (b) { b.reverse(); });
    if (f.pitch) chs = chs.map(function (b) { return D.resample(b, Math.pow(2, f.pitch / 12)); });
    /* Seamless loops are filtered with their own end in front, so the join stays smooth. */
    function cut(type, hz) { chs.forEach(function (b) { if (!loop || !o.seamless) return D.filter(b, sr, type, hz, .7); var c = Math.min(b.length, Math.round(sr * .2)), t = D.buffer(b.length + c); t.set(b.subarray(b.length - c)); t.set(b, c); D.filter(t, sr, type, hz, .7); b.set(t.subarray(c)); }); }
    if (f.low > 0) cut('high', 30 * Math.pow(50, f.low));
    if (f.high > 0) cut('low', 16000 * Math.pow(.02, f.high));
    if (f.room > 0) {
      wet = D.room(chs.length === 2 ? chs[0].map(function (v, i) { return (v + chs[1][i]) * .5; }) : chs[0], sr, .15 + f.roomSize * f.roomSize * 5, .35, rnd);
      k = wet[0].length;
      chs = [0, 1].map(function (s) { var d = chs[Math.min(s, chs.length - 1)], b = D.buffer(loop ? d.length : k); for (i = 0; i < d.length; i++) b[i] = d[i] * (1 - f.room * .5); D.mix(b, wet[s], 0, f.room * 1.1, loop); return b; });
    }
    if (loop && !o.seamless) chs = D.loopify(chs, sr, o.kind === 'file' ? Math.min(.25, chs[0].length / sr * .1) : Math.min(1.2, chs[0].length / sr * .25));
    loud = D.loudness(chs, sr); pk = D.peak(chs);
    if (loud > 1e-5 && o.level !== false) { k = Math.min(SL.LOUD * (o.loud || 1) / loud, .8 / pk * 1.6); chs.forEach(function (b) { for (i = 0; i < b.length; i++) b[i] *= k; }); }
    chs.forEach(function (b) { for (i = 0; i < b.length; i++) b[i] *= f.volume; });
    if (!loop) D.fades(chs, sr, Math.max(.0015, f.fadeIn), Math.max(.012, f.fadeOut));
    D.limit(chs, sr, SL.CEILING, loop);
    return chs;
  };

  /* Render a recipe. o: {sr, seedShift (another take of the same sound)}. Returns {channels, sr, loop, seconds}. */
  SL.renderSound = function (r, o) {
    o = o || {};
    var sr = o.sr || 44100, m = SL.MAKERS[r.maker], s, chs, seed = (r.seed || 1) + (o.seedShift || 0) * 7919, loop;
    if (!m) throw new Error('No sound maker called "' + r.maker + '"');
    s = SL.cleanSettings(m.settings, r.settings); loop = SL.isLoop(r);
    chs = m.make(s, { sr: sr, rnd: SL.rng(seed), seed: seed, n: function (sec) { return Math.max(1, Math.round(SL.clamp(sec, .001, 30) * sr)); } });
    if (!Array.isArray(chs)) chs = [chs];
    chs = SL.finishSound(chs, sr, { finish: r.finish, loop: loop, seamless: m.seamless, loud: typeof m.loud === 'function' ? m.loud(s) : m.loud, seed: seed });
    return { channels: chs, sr: sr, loop: loop, seconds: chs[0].length / sr };
  };

  /* The general sound maker: any short game sound from scratch. */
  var shapes = [['sine', 'Smooth'], ['triangle', 'Soft'], ['square', 'Hollow'], ['saw', 'Buzzy'], ['noise', 'Hiss'], ['metal', 'Metal']];
  SL.maker({
    id: 'scratch', name: 'From scratch', group: 'Game', tip: 'A small synthesizer for any short sound: coins, jumps, lasers, hits and things nobody has named yet',
    settings: {
      shape: { label: 'Wave', tip: 'The raw color of the sound', value: 'square', options: shapes, section: 'Sound' },
      width: { label: 'Thickness', tip: 'Thin and nasal, or full. Works on the Hollow wave', value: .5, min: .06, max: .94, step: .01, unit: '%', section: 'Sound' },
      second: { label: 'Second voice', tip: 'Adds a copy of the wave next to the first', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Sound' },
      secondKeys: { label: 'Second pitch', tip: 'How far the second voice sits from the first, in piano keys', value: 7, min: -24, max: 24, step: 1, unit: 'keys', section: 'Sound' },
      hiss: { label: 'Hiss', tip: 'Mixes in noise, for air and impact', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Sound' },
      note: { label: 'Pitch', tip: 'How high the sound starts', value: 69, min: 24, max: 108, step: 1, unit: 'note', section: 'Pitch' },
      slide: { label: 'Slide', tip: 'Moves the pitch down or up over the sound', value: 0, min: -48, max: 48, step: 1, unit: 'keys', section: 'Pitch' },
      bend: { label: 'Slide speed', tip: 'Even slide, or most of it right at the start', value: .3, min: 0, max: 1, step: .01, unit: '%', section: 'Pitch' },
      jump: { label: 'Jump', tip: 'A sudden step to another note, like a coin', value: 0, min: -24, max: 24, step: 1, unit: 'keys', section: 'Pitch' },
      jumpAt: { label: 'Jump time', tip: 'When the step happens', value: .3, min: .02, max: .95, step: .01, unit: '%', section: 'Pitch' },
      wobble: { label: 'Wobble', tip: 'Shakes the pitch up and down', value: 0, min: 0, max: 12, step: .1, unit: 'keys', section: 'Pitch' },
      wobbleRate: { label: 'Wobble speed', tip: 'How fast it shakes', value: 8, min: .5, max: 60, step: .5, unit: 'per s', section: 'Pitch' },
      attack: { label: 'Rise', tip: 'How long it takes to reach full volume', value: .002, min: .001, max: 1, step: .001, unit: 's', section: 'Shape in time' },
      hold: { label: 'Hold', tip: 'How long it stays at full volume', value: .05, min: 0, max: 1.5, step: .01, unit: 's', section: 'Shape in time' },
      fall: { label: 'Fall', tip: 'How long it takes to fade away', value: .25, min: .01, max: 3, step: .01, unit: 's', section: 'Shape in time' },
      punch: { label: 'Punch', tip: 'Extra loudness right at the start', value: .2, min: 0, max: 1, step: .01, unit: '%', section: 'Shape in time' },
      repeats: { label: 'Repeats', tip: 'Plays it several times in a row', value: 1, min: 1, max: 12, step: 1, unit: 'x', section: 'Shape in time' },
      gap: { label: 'Repeat gap', tip: 'Time between repeats', value: .08, min: .02, max: .6, step: .01, unit: 's', section: 'Shape in time' },
      bright: { label: 'Brightness', tip: 'Dark and muffled, or open and sharp', value: 1, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      sweep: { label: 'Brightness slide', tip: 'Gets darker or brighter as it plays', value: 0, min: -1, max: 1, step: .01, unit: '%', section: 'Tone' },
      ring: { label: 'Ring', tip: 'Makes the tone whistle at its edge', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      thin: { label: 'Thin out', tip: 'Removes the low part', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      grit: { label: 'Grit', tip: 'Rough, overloaded edge', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      retro: { label: 'Retro', tip: 'Old game console crunch', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      echo: { label: 'Echo', tip: 'Repeats that fade away', value: 0, min: 0, max: 1, step: .01, unit: '%', section: 'Tone' },
      echoTime: { label: 'Echo gap', tip: 'Time between echoes', value: .14, min: .02, max: .6, step: .01, unit: 's', section: 'Tone' },
    },
    make: function (s, x) {
      var sr = x.sr, len = s.attack + s.hold + s.fall, n = x.n(len), i, t, u, b, b2, h, k, one;
      function pitch(t) { u = t / len; var e = s.bend > 0 ? 1 - Math.pow(1 - Math.min(1, u), 1 + s.bend * 8) : u; return s.note + s.slide * e + (u >= s.jumpAt ? s.jump : 0) + (s.wobble ? Math.sin(t * s.wobbleRate * 6.2832) * s.wobble : 0); }
      function hz(t) { return SL.clamp(D.hz(pitch(t)), 16, sr * .45); }
      function wave(mul) {
        if (s.shape === 'noise') return D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { return hz(t) * mul * 2; }, 1.2);
        if (s.shape === 'metal') { var o = D.buffer(n); [1, 1.483, 1.932, 2.546, 2.63, 3.9].forEach(function (r, j) { D.mix(o, D.osc(n, sr, 'square', function (t) { return hz(t) * r * mul; }, { phase: j * .17 }), 0, .22); }); return o; }
        return D.osc(n, sr, s.shape, function (t) { return hz(t) * mul; }, { width: s.width });
      }
      b = wave(1);
      if (s.second > 0) { b2 = wave(Math.pow(2, (s.secondKeys + .06) / 12)); for (i = 0; i < n; i++) b[i] = (b[i] + b2[i] * s.second) / (1 + s.second * .6); }
      if (s.hiss > 0) { h = D.noise(n, x.rnd); for (i = 0; i < n; i++) b[i] = b[i] * (1 - s.hiss * .7) + h[i] * s.hiss * .8; }
      D.drive(b, s.grit * s.grit);
      if (s.retro > 0) D.crush(b, 12 - s.retro * 9, 1 + s.retro * s.retro * 22 * sr / 44100);
      if (s.bright < 1 || s.sweep || s.ring > 0) D.filter(b, sr, 'low', function (t) { return 90 * Math.pow(220, SL.clamp(s.bright + s.sweep * t / len, 0, 1)); }, .7 + s.ring * s.ring * 14);
      if (s.thin > 0) D.filter(b, sr, 'high', 30 * Math.pow(120, s.thin), .7);
      for (i = 0; i < n; i++) { t = i / sr; k = t < s.attack ? t / s.attack : t < s.attack + s.hold ? 1 + s.punch * (1 - (t - s.attack) / Math.max(.001, s.hold)) : Math.pow(1 - (t - s.attack - s.hold) / s.fall, 2); b[i] *= Math.max(0, k); }
      if (s.repeats > 1) { one = b; b = D.buffer(Math.min(sr * 12, n + (s.repeats - 1) * s.gap * sr)); D.fades([one], sr, .001, .004); for (k = 0; k < s.repeats; k++) D.mix(b, one, k * s.gap * sr, Math.pow(.86, k)); }
      if (s.echo > 0) b = D.echo(b, sr, s.echoTime, s.echo * .7, s.echo * .8, Math.min(4, s.echoTime * (2 + s.echo * 9)));
      return b;
    },
  });
});
Soundloft.define("music", function (SL) {
  var D = SL.dsp;
  SL.KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  SL.SCALES = {
    major: { name: 'Major (happy)', steps: [0, 2, 4, 5, 7, 9, 11] }, minor: { name: 'Minor (sad)', steps: [0, 2, 3, 5, 7, 8, 10] },
    dorian: { name: 'Dorian (cool)', steps: [0, 2, 3, 5, 7, 9, 10] }, mixolydian: { name: 'Mixolydian (folk)', steps: [0, 2, 4, 5, 7, 9, 10] },
    lydian: { name: 'Lydian (dreamy)', steps: [0, 2, 4, 6, 7, 9, 11] }, phrygian: { name: 'Phrygian (tense)', steps: [0, 1, 3, 5, 7, 8, 10] },
    harmonic: { name: 'Harmonic minor (dramatic)', steps: [0, 2, 3, 5, 7, 8, 11] }, pentatonic: { name: 'Five notes, bright', steps: [0, 2, 4, 7, 9] },
    minorPentatonic: { name: 'Five notes, dark', steps: [0, 3, 5, 7, 10] }, whole: { name: 'Whole tone (floating)', steps: [0, 2, 4, 6, 8, 10] },
    hirajoshi: { name: 'Hirajoshi (Japanese)', steps: [0, 2, 3, 7, 8] }, blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10] }, chromatic: { name: 'Every note', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  };
  SL.noteName = function (p) { return typeof p === 'number' ? SL.KEYS[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1) : String(p); };

  /* SL.instrument({id, name, group, tip, settings, tail, note(s, x)})
     note gets cleaned settings s and x = {hz, midi, seconds (how long the key is held), vel 0 to 1, sr, rnd, n(seconds)}.
     It returns a Float32Array or [left, right], as long as it needs to ring out (keep tails under about 4 s). Aim for a peak near 0.5 at vel 1.
     Drum kits add rows: [{id: 'kick', name: 'Kick'}, ...]; then x.row is the row id and hz and midi are not set. */
  SL.instrument = function (m) { m.settings = m.settings || {}; SL.INSTRUMENTS[m.id] = m; return m; };
  /* SL.style({id, name, group, tip, bpm, key, scale, swing, sliders (optional extra settings), compose(c) -> tracks}) */
  SL.style = function (m) { SL.STYLES[m.id] = m; return m; };

  SL.renderNote = function (instrument, settings, note, o) {
    var m = SL.INSTRUMENTS[instrument], sr = o.sr || 44100, s, chs, i, drum, seed;
    if (!m) throw new Error('No instrument called "' + instrument + '"');
    drum = !!m.rows; s = SL.cleanSettings(m.settings, settings);
    seed = (o.seed || 1) * 31 + (drum ? m.rows.findIndex(function (r) { return r.id === note.p; }) : note.p) * 101;
    chs = m.note(s, { row: drum ? note.p : null, midi: drum ? null : note.p, hz: drum ? null : D.hz(note.p), seconds: SL.clamp(o.seconds, .02, 20), vel: SL.clamp(note.v === undefined ? .8 : note.v, .05, 1), sr: sr, rnd: SL.rng(seed), n: function (sec) { return Math.max(1, Math.round(SL.clamp(sec, .001, 26) * sr)); } });
    if (!Array.isArray(chs)) chs = [chs];
    chs = D.clean(chs.map(function (b) { return b.length ? b : D.buffer(1); }));
    D.fades(chs, sr, .0008, .012);
    D.limit(chs, sr, .8);
    return chs;
  };

  SL.TRACK = {
    volume: { label: 'Volume', tip: 'How loud this part is', value: .8, min: 0, max: 1.5, step: .01, unit: '%' },
    pan: { label: 'Left or right', tip: 'Where this part sits between your ears', value: 0, min: -1, max: 1, step: .01, unit: 'pan' },
    tone: { label: 'Brightness', tip: 'Dark and soft, or open and clear', value: 1, min: 0, max: 1, step: .01, unit: '%' },
    space: { label: 'Space', tip: 'How much room echo this part gets', value: .2, min: 0, max: 1, step: .01, unit: '%' },
    enter: { label: 'Joins at tension', tip: 'This part only plays once tension reaches this level. 0 means always', value: 0, min: 0, max: 1, step: .05, unit: '%' },
  };
  SL.toneHz = function (t) { return 160 * Math.pow(118, SL.clamp(t, 0, 1)); };

  /* Fills in anything missing so the rest of the code can trust a song. */
  SL.cleanSong = function (g) {
    g = g || {}; g.id = g.id || SL.uid('song'); g.name = g.name || 'New song'; g.bpm = SL.clamp(g.bpm || 100, 30, 240); g.bars = SL.clamp(Math.round(g.bars || 4), 1, 64); g.beats = SL.clamp(Math.round(g.beats || 4), 2, 12);
    g.key = (((g.key | 0) % 12) + 12) % 12; g.scale = SL.SCALES[g.scale] ? g.scale : 'minor'; g.swing = SL.clamp(g.swing || 0, 0, .6); g.volume = g.volume === undefined ? 1 : SL.clamp(g.volume, 0, 1.5); g.seed = g.seed || 1;
    g.tracks = (g.tracks || []).filter(function (t) { return SL.INSTRUMENTS[t.instrument]; }).map(function (t) {
      var c = SL.cleanSettings(SL.TRACK, t), k; for (k in c) t[k] = c[k];
      t.id = t.id || SL.uid('t'); t.name = t.name || SL.INSTRUMENTS[t.instrument].name; t.settings = SL.cleanSettings(SL.INSTRUMENTS[t.instrument].settings, t.settings);
      t.notes = (t.notes || []).filter(function (n) { return n && isFinite(n.t) && n.t >= 0; }).map(function (n) { return { t: +n.t, d: SL.clamp(n.d || .25, .02, 64), p: n.p, v: SL.clamp(n.v === undefined ? .8 : n.v, .05, 1) }; }).sort(function (a, b) { return a.t - b.t; });
      return t;
    });
    return g;
  };
  /* Swing pushes every second eighth note later. */
  SL.swung = function (t, swing) { if (!swing) return t; var b = Math.floor(t), f = t - b, h = .5 + swing * .33; return b + (f < .5 ? f / .5 * h : h + (f - .5) / .5 * (1 - h)); };
  /* Notes that sound the same share one key, so each is only made once. */
  SL.noteKey = function (track, note, bpm) {
    var m = SL.INSTRUMENTS[track.instrument], sec = m.rows ? 0 : Math.max(.05, Math.round(note.d * 60 / bpm * 20) / 20), v = Math.ceil(note.v * 4) / 4;
    return { key: track.instrument + '|' + JSON.stringify(track.settings || {}) + '|' + note.p + '|' + sec + '|' + v, instrument: track.instrument, settings: track.settings, note: { p: note.p, v: v }, seconds: sec || .2, gain: note.v / v };
  };

  /* Whole song to samples. o: {sr, tension 0 to 1, loop (tails wrap to the start), times (play it through this many times), only: trackId}. */
  SL.renderSong = function (g, o) {
    o = o || {}; g = SL.cleanSong(SL.clone(g));
    var sr = o.sr || 44100, spb = 60 / g.bpm, len = Math.max(1, Math.round(g.bars * g.beats * spb * sr)), times = o.loop ? 1 : Math.max(1, o.times || 1), n = o.loop ? len : len * times + Math.round(sr * 3), L = D.buffer(n), R = D.buffer(n), wet = D.buffer(n), cache = {}, tension = o.tension === undefined ? 1 : o.tension;
    /* For loops, run a filter over the end first so nothing clicks where the song starts again. */
    function around(b, fn) { if (!o.loop) return fn(b); var k = Math.min(n, sr), x = D.buffer(n + k); x.set(b.subarray(n - k), 0); x.set(b, k); return fn(x).slice(k); }
    g.tracks.forEach(function (t) {
      if (t.muted || (o.only && o.only !== t.id) || t.enter > tension) return;
      var buf = [D.buffer(n), D.buffer(n)], a = (t.pan + 1) * Math.PI / 4, gl = Math.cos(a) * 1.2, gr = Math.sin(a) * 1.2, r, i;
      for (r = 0; r < times; r++) t.notes.forEach(function (note) {
        if (note.t >= g.bars * g.beats) return;
        var k = SL.noteKey(t, note, g.bpm), c = cache[k.key] || (cache[k.key] = SL.renderNote(k.instrument, k.settings, k.note, { sr: sr, seconds: k.seconds, seed: 1 })), st = Math.round(SL.swung(note.t, g.swing) * spb * sr) + r * len;
        D.mix(buf[0], c[0], st, k.gain * t.volume * g.volume, o.loop); D.mix(buf[1], c[c.length - 1], st, k.gain * t.volume * g.volume, o.loop);
      });
      if (t.tone < 1) buf = buf.map(function (b) { return around(b, function (x) { return D.filter(x, sr, 'low', SL.toneHz(t.tone), .7); }); });
      for (i = 0; i < n; i++) { L[i] += buf[0][i] * gl; R[i] += buf[1][i] * gr; wet[i] += (buf[0][i] + buf[1][i]) * .5 * t.space; }
    });
    var room = D.room(wet, sr, 2.4, .4, SL.rng(g.seed)), c = [L, R], i;
    c.forEach(function (b, s) { D.mix(b, room[s], 0, .9, !!o.loop); for (i = 0; i < b.length; i++) b[i] *= SL.MUSIC_GAIN; });
    c = c.map(function (b) { return around(b, function (x) { return D.clean([x])[0]; }); }); if (!o.loop) D.fades(c, sr, .002, 1.2); D.limit(c, sr, SL.CEILING, !!o.loop);
    return { channels: c, sr: sr, loop: !!o.loop, seconds: n / sr };
  };
  SL.MUSIC_GAIN = .5;

  SL.instrument({
    id: 'soft-keys', name: 'Soft keys', group: 'Keys', tip: 'A gentle electric piano',
    settings: { bell: { label: 'Bell', tip: 'Adds a glassy ping to the start', value: .4, min: 0, max: 1, step: .01, unit: '%' }, ring: { label: 'Ring out', tip: 'How long notes keep sounding', value: .5, min: 0, max: 1, step: .01, unit: '%' } },
    note: function (s, x) {
      var len = Math.min(5, x.seconds + .3 + s.ring * 1.2), n = x.n(len), b = D.buffer(n), i, t, p, e, dec = .8 + s.ring * 3, rel;
      for (i = 0; i < n; i++) { t = i / x.sr; p = 6.28318 * x.hz * t; rel = t > x.seconds ? Math.exp(-(t - x.seconds) * (9 - s.ring * 6)) : 1; e = Math.min(1, t / .004) * Math.exp(-t * 2.2 / dec) * rel; b[i] = .34 * x.vel * e * (Math.sin(p + Math.sin(p) * (.4 + x.vel * 1.1) * Math.exp(-t * 3)) + s.bell * .35 * Math.sin(p * 4.01 + 1.2 * Math.sin(p * 7)) * Math.exp(-t * 9)); }
      return b;
    },
  });
});
Soundloft.define("makers/nature", function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2, clamp = SL.clamp;

  /* ---- small helpers ---- */
  function part(label, tip, value, section, o) { o = o || {}; return { label: label, tip: tip, value: value, min: o.min || 0, max: o.max === undefined ? 1 : o.max, step: o.step || .01, unit: o.unit || '%', section: section }; }
  function choice(label, tip, value, section, options) { return { label: label, tip: tip, value: value, options: options, section: section }; }
  function between(r, a, b) { return a + (b - a) * r(); }
  function spread(r, a, b) { return a * Math.pow(b / a, r()); }
  function pick(r, list) { return list[Math.floor(r() * list.length)]; }
  function size(x, seconds) { return x.size || x.n(seconds); }                   // a place bed asks its parts for one shared length
  function pair(n) { return [D.buffer(n), D.buffer(n)]; }
  /* Slow random curve from 0 to 1 that ends where it began. */
  function drift(n, sr, rate, r) {
    var k = Math.max(2, Math.round(rate * n / sr)), p = [], b = D.buffer(n), i, j, f, step = k / n, a, d, end;
    for (i = 0; i < k; i++) p.push(r());
    for (i = 0, j = 0; j < k; j++) { a = p[j]; d = p[(j + 1) % k] - a; end = j === k - 1 ? n : Math.ceil((j + 1) / step); for (; i < end; i++) { f = i * step - j; b[i] = a + d * f * f * (3 - 2 * f); } }
    return b;
  }
  /* Like drift, but it always goes up and down in turn, so no single gust gives the loop away. */
  function swells(n, sr, rate, r) {
    var k = Math.max(2, Math.round(rate * n / sr)) * 2, p = [], at = [], b = D.buffer(n), i, j = 0, q, z, f;
    for (i = 0; i < k; i++) { p.push(i % 2 ? between(r, .62, 1) : between(r, .02, .38)); at.push((i + (i ? between(r, -.28, .28) : 0)) / k * n); }
    p.push(p[0]); at.push(n);
    for (i = 0; i < n; i++) { while (i >= at[j + 1]) j++; q = at[j]; z = at[j + 1]; f = (i - q) / (z - q); b[i] = p[j] + (p[j + 1] - p[j]) * f * f * (3 - 2 * f); }
    return b;
  }
  /* Fresh noise is slow to make, so white and pink are made once per sound and then started from a new random place each time. */
  function hiss(x, m, color) {
    if (color === 'brown') return D.noise(m, x.rnd, color);
    var pool = x.pool = x.pool || {}, key = color + m, b, o; if (!pool[key]) return (pool[key] = D.noise(m, x.rnd, color)).slice();
    b = new Float32Array(m); o = Math.floor(m * (.05 + .9 * x.rnd())); b.set(pool[key].subarray(o)); b.set(pool[key].subarray(0, o), m - o); return b;
  }
  /* Looping noise. steps: [[filter type, cut, q], ...]. A cut may be a function of the place in the loop (samples). */
  function bed(x, n, color, steps) {
    var c = Math.min(Math.round(.4 * x.sr), n >> 2), b = hiss(x, n + c, color);
    steps.forEach(function (s) { var f = s[1]; D.filter(b, x.sr, s[0], typeof f === 'function' ? function (t) { return f(Math.round(t * x.sr) % n); } : f, s[2] || .6); });
    return D.loopify([b], x.sr, c / x.sr)[0];
  }
  function wide(x, n, color, steps, level) {
    return [0, 1].map(function (c) { var b = bed(x, n, color, typeof steps === 'function' ? steps(c) : steps), i; if (level) for (i = 0; i < n; i++) b[i] *= level(i, c); return b; });
  }
  function power(chs) { var s = 0, c, i, b; for (c = 0; c < chs.length; c++) { b = chs[c]; for (i = 0; i < b.length; i += 3) s += b[i] * b[i]; } return Math.sqrt(s * 3 / chs.length / chs[0].length); }
  /* Mix a layer in at a known level, whatever its own level was. */
  function blend(out, layer, level) {
    var g = level / Math.max(1e-6, power(layer)), c, i, a, b, mid;
    for (c = 0; c < 2; c++) { a = out[c]; b = layer[c]; mid = 0; for (i = 0; i < b.length; i++) mid += b[i]; mid /= b.length; for (i = 0; i < a.length; i++) a[i] += (b[i] - mid) * g; }
    return out;
  }
  /* Clicky layers: hold back the few tallest spikes so the rest is not drowned when the loudness is evened out. */
  function tame(chs, tall) { var k = 1 / Math.max(1e-6, power(chs) * tall); chs.forEach(function (b) { for (var i = 0; i < b.length; i++) if (b[i]) b[i] = Math.tanh(b[i] * k); }); return chs; }
  /* Cut the silence off the end of a one-shot. */
  function trim(out, sr) { var n = out[0].length, limit = D.peak(out) * .0018, i = n - 1; while (i > 400 && Math.abs(out[0][i]) < limit && Math.abs(out[1][i]) < limit) i--; i = Math.min(n, i + Math.round(sr * .03)); return out.map(function (b) { return b.slice(0, i); }); }
  /* Drop a small sound into a stereo pair, wrapping round the end. once = true cuts it off instead. */
  function put(out, g, at, level, pan, once) {
    var L = out[0], R = out[1], n = L.length, a = (clamp(pan || 0, -1, 1) + 1) * Math.PI / 4, l = Math.cos(a) * level, r = Math.sin(a) * level, j = Math.floor(at), i;
    j = once ? Math.max(0, j) : ((j % n) + n) % n;
    for (i = 0; i < g.length; i++) { if (j >= n) { if (once) return; j = 0; } L[j] += g[i] * l; R[j] += g[i] * r; j++; }
  }
  /* Scatter events at random, about perSec of them, thicker where the curve (0 to 1) is high. */
  function scatter(x, n, perSec, curve, fn) { var k = Math.round(perSec * n / x.sr), i, at; for (i = 0; i < k; i++) { at = x.rnd() * n; if (!curve || x.rnd() < curve[Math.floor(at)]) fn(at, i); } }
  /* The echo of a space, folded round for loops. */
  function space(out, x, seconds, damp, wet, once) {
    var n = out[0].length, m = D.buffer(n), i, w; for (i = 0; i < n; i++) m[i] = (out[0][i] + out[1][i]) * .5;
    if (once) D.filter(m, x.sr, 'high', 70, .6); else loopLow(m, x.sr, 70, 'high');           // keeps mud out, and the loop join clean
    w = D.room(m, x.sr, seconds, damp, x.rnd); D.mix(out[0], w[0], 0, wet, !once); D.mix(out[1], w[1], 0, wet, !once); return out;
  }
  function longer(out, extra) { return out.map(function (b) { var o = D.buffer(b.length + extra); o.set(b); return o; }); }
  /* Curve through points [[0 to 1, value], ...] with rounded corners. log = true for pitches. */
  function glide(n, pts, log) {
    var b = D.buffer(n), j = 0, i, u, p, q, f;
    for (i = 0; i < n; i++) {
      u = i / n; while (j < pts.length - 2 && u >= pts[j + 1][0]) j++;
      p = pts[j]; q = pts[j + 1] || p; f = clamp((u - p[0]) / Math.max(1e-6, q[0] - p[0]), 0, 1); f = f * f * (3 - 2 * f);
      b[i] = log ? p[1] * Math.pow(q[1] / p[1], f) : p[1] + (q[1] - p[1]) * f;
    }
    return b;
  }

  /* ---- grains: the tiny sounds that rain, fire and water are made of ---- */
  /* A ringing air bubble. Small ones are high and short, big ones low and long, and the pitch climbs as they reach the top. */
  function bubble(sr, f, rise) {
    var d = .043 * f + .0014 * Math.pow(f, 1.5), n = Math.round(Math.min(.45, 6 / d) * sr), b = D.buffer(n), a = Math.max(4, sr * .35 / f), p = 0, i, t;
    for (i = 0; i < n; i++) { t = i / sr * d; b[i] = Math.sin(p) * Math.exp(-t) * (i < a ? i / a : 1) * Math.min(1, (n - i) / 40); p += TAU * Math.min(.45, f * (1 + rise * t) / sr); }
    return b;
  }
  function tick(sr, r, hz, q, seconds) {
    var n = Math.round(seconds * sr * 1.3) + 40, b = D.noise(n, r), i, k = 5 / (seconds * sr);
    for (i = 0; i < n; i++) b[i] *= Math.exp(-k * i) * Math.min(1, (n - i) / 40);
    D.filter(b, sr, 'band', hz, q); return b;
  }
  function knock(sr, r, tones, seconds, click) {
    var n = Math.round(seconds * sr * 1.3), b = D.modes(n, sr, tones.map(function (f, i) { return { f: f * between(r, .97, 1.03), a: 1 / (1 + i * .5) * between(r, .5, 1), d: seconds / (1 + i * .35) }; })), c;
    if (click) { c = tick(sr, r, clamp(tones[0] * 5, 1500, 7000), .6, .003); D.mix(b, c, 0, click); }
    D.fades([b], sr, .0002, Math.min(.01, seconds * .2)); return b;
  }
  function bank(count, fn) { var a = [], i; for (i = 0; i < count; i++) a.push(fn((i + .5) / count, i)); return a; }

  /* ---- Wind ---- */
  SL.maker({
    id: 'wind', name: 'Wind', group: 'Weather', tip: 'Moving air, from a light breeze to a storm, with gusts, whistles, trees and blowing snow', loop: true, seamless: true,
    loud: function (s) { return .5 + s.strength * .65; },
    settings: {
      strength: part('Strength', 'From a light breeze to a storm', .4, 'Air'),
      gusts: part('Gusts', 'How much the wind swells and drops', .6, 'Air'),
      pace: part('Gust speed', 'Long slow swells, or quick restless ones', .3, 'Air'),
      deep: part('Low rumble', 'The deep push of heavy wind', .4, 'Air'),
      whistle: part('Whistle', 'Thin whistling around edges and wires', 0, 'Color'),
      note: part('Whistle pitch', 'How high the whistle and the moan sit', 84, 'Color', { min: 66, max: 102, step: 1, unit: 'note' }),
      moan: part('Moan', 'The hollow sound of wind through a gap or a doorway', 0, 'Color'),
      trees: part('Trees', 'Leaves and branches hissing in the gusts', 0, 'Color'),
      grit: part('Snow or sand', 'Fine dry grains blown along the ground', 0, 'Color'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, slow = swells(n, sr, .13 + s.pace * .75, r), quick = drift(n, sr, .9 + s.pace * 3, r), shake = drift(n, sr, 6 + s.strength * 10, r), g = D.buffer(n), i, e, out = pair(n), hz = D.hz(s.note), wander, tex;
      for (i = 0; i < n; i++) { e = slow[i] * .74 + quick[i] * .26; e = (1 - s.gusts) * .55 + s.gusts * e * e * 1.9; g[i] = e * (1 - (.15 + s.strength * .4) * shake[i] * s.gusts); }
      function at(i, c) { return g[(i + c * Math.round(sr * .17)) % n]; }
      blend(out, wide(x, n, 'pink', function (c) { return [['low', function (i) { return 170 + (260 + 2300 * s.strength) * at(i, c); }, .6], ['high', 55 + (1 - s.deep) * 120, .6]]; }, at), 1 - .4 * Math.max(s.moan, s.whistle * .7));
      if (s.deep > 0) blend(out, wide(x, n, 'brown', [['low', 150, .7], ['high', 35, .7]], function (i, c) { return at(i, c) * (.6 + shake[i]); }), s.deep * s.deep * 1.3);
      if (s.strength > .05) blend(out, wide(x, n, '', function (c) { return [['band', function (i) { return 500 + 1500 * at(i, c); }, .55]]; }, function (i, c) { var a = at(i, c); return a * Math.sqrt(a); }), s.strength * .32);
      if (s.whistle > 0) [[1, 34], [1.52, 26]].forEach(function (w, k) {
        wander = drift(n, sr, .7 + s.pace * 2, r);
        blend(out, wide(x, n, '', function (c) { return [['band', function (i) { return hz * w[0] * (.72 + .3 * at(i, c) + .16 * wander[i]); }, w[1]]]; }, function (i, c) { var a = at(i, c); return a * a * (.3 + wander[i]); }), s.whistle * (k ? .3 : .75));
      });
      if (s.moan > 0) [[.25, 16], [.508, 14], [.79, 12]].forEach(function (w, k) {
        wander = drift(n, sr, .5 + s.pace, r);
        blend(out, wide(x, n, 'pink', function (c) { return [['band', function (i) { return hz * w[0] * (.82 + .2 * at(i, c) + .1 * wander[i]); }, w[1]]]; }, function (i, c) { var a = at(i, c); return a * Math.sqrt(a) * (.4 + wander[i]); }), s.moan * [1.25, .8, .45][k]);
      });
      if (s.trees > 0) { tex = drift(n, sr, 38, r); blend(out, wide(x, n, '', [['band', 3300, .45], ['high', 900, .6]], function (i, c) { var a = at(i, c); return a * (.25 + a) * (.35 + tex[(i + c * 9000) % n]); }), s.trees * 1.1); }
      if (s.grit > 0) { tex = drift(n, sr, 3.2, r); wander = drift(n, sr, 70, r); blend(out, wide(x, n, '', [['high', 4200, .6], ['low', 9500, .6]], function (i, c) { var a = at(i, c), v = tex[(i + c * Math.round(sr * .3)) % n]; return a * (.15 + v * v * 1.3) * (.4 + wander[i]); }), s.grit * .75); }
      return out;
    },
  });

  /* ---- Rain ---- */
  var surfaces = [['ground', 'Open ground'], ['puddles', 'Puddles'], ['leaves', 'Leaves'], ['roof', 'Roof'], ['tin', 'Tin roof'], ['tent', 'Tent'], ['window', 'Window'], ['umbrella', 'Umbrella']];
  /* One drop landing. u from 0 (small) to 1 (big). */
  function dropOn(surface, sr, r, u, big) {
    var k = Math.pow(2, (.5 - big) * 1.4) * Math.pow(2, (.5 - u) * .9), b;
    if (surface === 'puddles') { b = bubble(sr, clamp(spread(r, 900, 4200) * k, 300, 9000), between(r, .05, .16)); D.mix(b, tick(sr, r, 5200, .6, .0016), 0, .5); return b; }
    if (surface === 'leaves') { b = tick(sr, r, between(r, 1300, 3600) * k, 1.1, between(r, .004, .012) / k); D.mix(b, knock(sr, r, [between(r, 420, 950) * k], .02, 0), 0, 1.2); return b; }
    if (surface === 'roof') return knock(sr, r, [between(r, 260, 520) * k, between(r, 640, 980) * k, between(r, 1300, 1900) * k], between(r, .022, .05), 1.6);
    if (surface === 'tin') return knock(sr, r, [between(r, 620, 1100) * k, between(r, 1500, 2300) * k, between(r, 2600, 3900) * k, between(r, 4300, 6200) * k], between(r, .05, .16), 1.2);
    if (surface === 'tent') { b = knock(sr, r, [between(r, 130, 260) * k, between(r, 300, 460) * k], between(r, .03, .06), 0); D.mix(b, tick(sr, r, 2300 * k, .8, .005), 0, 1.5); return b; }
    if (surface === 'umbrella') { b = knock(sr, r, [between(r, 300, 480) * k, between(r, 700, 900) * k], between(r, .014, .03), 0); D.mix(b, tick(sr, r, 3400 * k, 1, .004), 0, 2); return b; }
    if (surface === 'window') return knock(sr, r, [between(r, 1500, 2400) * k, between(r, 3100, 5200) * k], between(r, .008, .022), 1.1);
    b = tick(sr, r, between(r, 1800, 5200) * k, .8, between(r, .002, .006) / k); if (u > .7) D.mix(b, bubble(sr, spread(r, 1200, 3000) * k, .1), 0, .35); return b;
  }
  /* The even wash of all the drops too far away to hear one by one. */
  var washOf = { ground: [900, 7000], puddles: [1400, 9500], leaves: [600, 4200], roof: [220, 2600], tin: [700, 6000], tent: [150, 2400], window: [500, 3200], umbrella: [300, 3400] };
  SL.maker({
    id: 'rain', name: 'Rain', group: 'Weather', tip: 'Real falling drops on a surface you choose, over the wash of rain further away', loop: true, seamless: true,
    loud: function (s) { return .5 + s.heavy * .55; },
    settings: {
      heavy: part('Heaviness', 'From a few drops to a downpour', .4, 'Rain'),
      drop: part('Drop size', 'Fine drizzle, or fat heavy drops', .4, 'Rain'),
      swell: part('Swells', 'The rain comes and goes in waves', .3, 'Rain'),
      surface: choice('Falls on', 'What the drops near you land on', 'ground', 'Surface', surfaces),
      near: part('Near drops', 'How clearly you hear single drops', .55, 'Surface'),
      wash: part('Far rain', 'The steady hiss of rain all around', .55, 'Surface'),
      bright: part('Brightness', 'Dull and soft, or crisp and hissing', .5, 'Surface'),
      gutter: part('Gutter drips', 'Drips and trickles falling from an edge', 0, 'Surface'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), near = pair(n), w = washOf[s.surface], b2 = Math.pow(4, s.bright - .5), sw = drift(n, sr, .35, r), fine = drift(n, sr, 5, r), dens = D.buffer(n), rate = 14 * Math.pow(75, s.heavy) * Math.pow(2, .5 - s.drop), drops, i, spots, sp, k;
      for (i = 0; i < n; i++) { sw[i] = 1 - s.swell * .8 * (1 - sw[i]); dens[i] = sw[i] * (.6 + .4 * fine[i]); }
      if (s.wash > 0) {
        blend(out, wide(x, n, 'pink', [['high', w[0] * .5, .6], ['low', w[1] * b2, .6]], function (i, c) { return sw[(i + c * 4000) % n] * (.85 + .15 * fine[i]); }), s.wash * (.25 + s.heavy * .8) * .9);
        blend(out, wide(x, n, '', [['band', 6800 * Math.sqrt(b2), .5]], function (i) { return sw[i]; }), s.wash * (.1 + s.heavy * .5) * 1.4 * s.bright);
      }
      if (s.near > 0) {
        drops = bank(56, function (u) { return dropOn(s.surface, sr, r, u, s.drop); });
        scatter(x, n, Math.min(1100, rate), dens, function (at) { var v = r(); put(near, pick(r, drops), at, .12 + v * v * v * v * 1.6, between(r, -.95, .95)); });
        // Few drops stay loud one by one, many drops add up, so level them by how busy it is.
        blend(out, tame(near, 20), s.near * (1.15 - s.wash * .2));
      }
      if (s.gutter > 0) {
        near = pair(n); spots = 2 + Math.round(s.gutter * 3);
        for (sp = 0; sp < spots; sp++) (function (hz, pan, m) { for (k = 0; k < m; k++) { put(near, bubble(sr, hz * between(r, .9, 1.15), .14), (k + sp / spots + between(r, -.12, .12)) / m * n, between(r, .5, 1), pan); if (r() < .5) put(near, bubble(sr, hz * between(r, 1.4, 2.4), .1), (k + sp / spots) / m * n + sr * between(r, .02, .07), .4, pan); } })(spread(r, 650, 1700), between(r, -.7, .7), Math.round(n / sr * (1.1 + s.gutter * 3) * between(r, .7, 1.3)));
        blend(out, near, s.gutter * .55);
      }
      return out;
    },
  });

  /* ---- Hail and sleet ---- */
  SL.maker({
    id: 'hail', name: 'Hail', group: 'Weather', tip: 'Ice falling and bouncing, from soft sleet to big stones', loop: true, seamless: true, loud: function (s) { return .6 + s.amount * .4; },
    settings: {
      amount: part('Amount', 'How many pieces of ice fall', .5, 'Ice'),
      stone: part('Stone size', 'Tiny sleet, or heavy stones', .4, 'Ice'),
      bounce: part('Bounce', 'Each stone skips a few times after it lands', .5, 'Ice'),
      surface: choice('Falls on', 'What the ice hits', 'stone', 'Surface', [['stone', 'Stone'], ['roof', 'Roof'], ['tin', 'Metal'], ['grass', 'Grass'], ['window', 'Glass']]),
      wash: part('Far hail', 'The rattling hiss all around', .45, 'Surface'),
      wet: part('Wet', 'Mixes in rain', .15, 'Surface'),
      swell: part('Swells', 'The hail comes and goes in waves', .3, 'Surface'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 8), r = x.rnd, out = pair(n), near = pair(n), far = pair(n), k = Math.pow(2, (.4 - s.stone) * 2.2), sw = drift(n, sr, .5, r), i, hits, small;
      var tones = { stone: [1900, 3400, 5600], roof: [330, 760, 1500], tin: [560, 1370, 2380, 3900, 5600], grass: [210, 420], window: [1700, 3300, 4900] }[s.surface], ring = { stone: .012, roof: .045, tin: .2, grass: .02, window: .035 }[s.surface];
      for (i = 0; i < n; i++) sw[i] = 1 - s.swell * .85 * (1 - sw[i]);
      hits = bank(40, function () { return knock(sr, r, tones.map(function (f) { return Math.min(f * k * between(r, .8, 1.25), sr * .42); }), ring * between(r, .6, 1.3), s.surface === 'grass' ? .7 : 1.8); });
      small = bank(40, function () { return tick(sr, r, between(r, 2600, 7600) * Math.sqrt(k), 1.6, between(r, .0015, .004)); });
      scatter(x, n, 5 * Math.pow(28, s.amount) * (1.5 - s.stone), sw, function (at) {
        var v = r(), g = .15 + v * v * v * 1.3, pan = between(r, -.9, .9), gap = between(r, .05, .13) * (.6 + s.stone), h = Math.floor(s.bounce * 4.4 * (s.surface === 'grass' ? .4 : 1) * r() + s.bounce), j;
        for (j = 0; j <= h; j++) { put(near, pick(r, hits), at, g, pan); at += gap * sr; gap *= between(r, .5, .72); g *= .45; }
      });
      if (s.wash > 0) { scatter(x, n, 250 + s.amount * 1300, sw, function (at) { put(far, pick(r, small), at, .2 + r() * r(), between(r, -1, 1)); }); blend(out, far, s.wash * .55); blend(out, wide(x, n, 'pink', [['high', 900, .6], ['low', 8000, .6]], function (i) { return sw[i]; }), s.wash * .3); }
      if (s.wet > 0) blend(out, wide(x, n, 'pink', [['high', 500, .6], ['low', 5500, .6]], function (i) { return sw[i]; }), s.wet * .7);
      return blend(out, tame(near, 16), 1);
    },
  });

  /* ---- Thunder ---- Sound from every bend of a long crooked bolt arrives at a different moment: that is what makes the claps and the roll. */
  SL.maker({
    id: 'thunder', name: 'Thunder', group: 'Weather', tip: 'One strike of thunder, from right overhead to far over the hills', loud: function (s) { return 1.45 - s.distance * .45; },
    settings: {
      distance: part('Distance', 'Right on top of you, or miles away', .5, 'Strike'),
      crack: part('Crack', 'The sharp tearing snap at the start', .5, 'Strike'),
      claps: part('Claps', 'Extra bangs inside the roll', .5, 'Strike'),
      length: part('Length', 'How long it rolls on', .5, 'Roll'),
      deep: part('Depth', 'How much low rumble you feel', .5, 'Roll'),
      echo: part('Echo', 'Hills and walls sending it back', .4, 'Roll'),
    },
    make: function (s, x) {
      var sr = x.sr, r = x.rnd, far = s.distance, len = 2.4 + s.length * 6.5, n = x.n(len + .4), out = pair(n), dist = 60 * Math.pow(60, far), lead = .02 + far * .08, clap = D.drift(n, sr, 2.2 + 2 * r(), r), i, k, c, d, near, px = 0, py = 0, pts = [], u, g, w, env, a, low, b, t;
      for (i = 0; i < 620; i++) { px += (r() + r() - 1) * 46; py += (r() + r() - 1) * 46; pts.push([px, py, i * 5]); }
      near = Math.sqrt((dist + pts[0][0]) * (dist + pts[0][0]) + pts[0][1] * pts[0][1]); a = 0;
      pts.forEach(function (p) { p.push(Math.sqrt((dist + p[0]) * (dist + p[0]) + p[1] * p[1] + p[2] * p[2])); near = Math.min(near, p[3]); a = Math.max(a, p[3]); });
      function wave(w) { var m = Math.max(4, Math.round(w * sr)), o = D.buffer(m), j; for (j = 0; j < m; j++) o[j] = (1 - 2 * j / (m - 1)) * Math.min(1, j / 3, (m - 1 - j) / 3); return o; }
      w = bank(24, function (u) { return wave((.0016 + far * .005) * Math.pow(5, u)); });
      pts.forEach(function (p) {
        u = (p[3] - near) / Math.max(1, a - near); t = u * (len * .72); k = clap[Math.min(n - 1, Math.floor(t * sr))]; k = SL.lerp(1, k * k * k * 5, .25 + s.claps * .75);
        g = Math.exp(-u * (3.4 - far * 2)) * k * (u < .02 ? 1.6 : 1) * between(r, .3, 1);
        for (c = 0; c < 2; c++) D.mix(out[c], pick(r, w), (lead + t + between(r, 0, .012)) * sr, g * (r() < .85 ? 1 : -1));
      });
      env = D.buffer(n); d = Math.exp(-1 / (sr * (.05 + far * .12))); a = 0; for (i = 0; i < n; i++) { a = a * d + (Math.abs(out[0][i]) + Math.abs(out[1][i])) * (1 - d); env[i] = a; }
      for (c = 0; c < 2; c++) {
        // Air swallows the high part, more with distance and with time.
        D.filter(out[c], sr, 'high', 42, .7); D.filter(out[c], sr, 'low', function (t) { return (180 + 11000 * Math.pow(1 - far, 2.6)) * Math.exp(-Math.max(0, t - lead) * (1.1 - far * .7)) + 130 + 190 * (1 - far); }, .6);
      }
      blend(low = pair(n), out, 1); out = low;
      low = [0, 1].map(function () { b = D.noise(n, r, 'brown'); D.filter(b, sr, 'high', 38, .7); D.filter(b, sr, 'low', 95 + (1 - s.deep) * 260, .8); return D.multiply(b, env); });
      blend(out, low, .5 + s.deep * 1.1);
      if (s.crack > 0) {
        b = pair(n); k = tick(sr, r, 3800, .5, .004); t = (.05 + .16 * r()) * (1 + far);
        for (i = 0; i < 90; i++) { u = Math.sqrt(i / 90); put(b, w[i % 6], (lead + u * t) * sr, .15 + u * u * between(r, .2, 1), between(r, -.6, .6), true); put(b, k, (lead + u * t) * sr, between(r, 0, .5) * u, between(r, -.8, .8), true); }
        put(b, D.multiply(D.noise(sr * .5, r), D.decay(sr * .5, sr, .4, .002)), (lead + t) * sr, 1.1, 0, true);
        b.forEach(function (z) { D.filter(z, sr, 'high', 260, .6); D.filter(z, sr, 'low', 700 + 13000 * Math.pow(1 - far, 2), .6); });
        blend(out, b, s.crack * Math.pow(1 - far * .85, 1.5));
      }
      for (c = 0; c < 2; c++) { b = out[c]; k = .75 - far * .25; for (i = 0; i < n; i++) { u = i / n; b[i] = Math.tanh(b[i] * k) * Math.min(1, 1.6 * (1 - u)) * Math.min(1, i / sr / (.002 + far * far * .9)); } }
      return trim(s.echo > 0 ? space(longer(out, Math.round(s.echo * 1.6 * sr)), x, 1.2 + s.echo * 3.2, .82, s.echo * .8, true) : out, sr);
    },
  });

  /* ---- Streams and rivers ---- */
  SL.maker({
    id: 'stream', name: 'Stream', group: 'Water', tip: 'Running water made of thousands of tiny bubbles, from a trickle to a wide river', loop: true, seamless: true, loud: function (s) { return .55 + s.flow * .4; },
    settings: {
      flow: part('Flow', 'A trickle, or a lot of water', .45, 'Water'),
      size: part('Bubble size', 'High and tinkling, or low and gulping', .4, 'Water'),
      babble: part('Babble', 'How much the bubbles stand out', .7, 'Water'),
      gulp: part('Gurgle', 'Slow hollow gulps between the rocks', .3, 'Water'),
      rush: part('Rush', 'The smooth hiss of fast water', .3, 'Body'),
      deep: part('Deep body', 'The low weight of a big river', .15, 'Body'),
      splash: part('Splashes', 'Small splashes against stones', .25, 'Body'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), b = pair(n), clump = drift(n, sr, 7, r), slow = drift(n, sr, .7, r), i, base = 2600 * Math.pow(.2, s.size), hum = drift(n, sr, 16, r), set, spots = bank(7, function () { return [between(r, -.85, .85), between(r, .7, 1.4), Math.floor(r() * n)]; });
      for (i = 0; i < n; i++) clump[i] = clamp(clump[i] * 1.5 - .15, .06, 1) * (.65 + .35 * slow[i]);
      if (s.babble > 0) {
        // Big bubbles are rare and loud, small ones many and quiet. Each belongs to one of a few spots in the stream.
        set = bank(110, function (u) { var f = base * Math.pow(2, (u - .42) * 3.6); return [bubble(sr, clamp(f, 160, 11000), between(r, 0, .2) * (r() < .6 ? 1 : .2)), Math.pow(base / f, .55)]; });
        scatter(x, n, 45 + 520 * s.flow * s.flow + 90 * s.flow, 0, function (at) { var q = pick(r, spots), g, v = r(); if (r() > clump[(Math.floor(at) + q[2]) % n]) return; g = set[Math.min(109, Math.floor(Math.pow(r(), .8) * 110))]; put(b, g[0], at, g[1] * (.1 + v * v * v), q[0] + between(r, -.12, .12)); });
        blend(out, b, s.babble);
      }
      if (s.gulp > 0) { b = pair(n); scatter(x, n, 1.2 + s.gulp * 3.5, 0, function (at) { var f = base * between(r, .13, .32), m = 2 + Math.floor(r() * 5), j, pan = between(r, -.6, .6); for (j = 0; j < m; j++) { put(b, bubble(sr, clamp(f, 110, 1200), between(r, .1, .3)), at, between(r, .4, 1), pan); at += sr * between(r, .03, .09); f *= between(r, .9, 1.22); } }); blend(out, b, s.gulp * .75); }
      if (s.rush > 0) blend(out, wide(x, n, 'pink', [['high', 450, .6], ['low', 2200 + 4500 * s.flow, .5]], function (i, c) { return .7 + .5 * hum[(i + c * 5000) % n] + .3 * slow[i]; }), s.rush * .75);
      if (s.deep > 0) blend(out, wide(x, n, 'pink', [['low', 420, .6], ['high', 70, .6]], function (i, c) { return .7 + .6 * hum[(i + c * 7000) % n]; }), s.deep * 1.1);
      if (s.splash > 0) { b = pair(n); set = bank(16, function () { return tick(sr, r, between(r, 1100, 3600), .7, between(r, .02, .09)); }); scatter(x, n, 3 + s.splash * 26, clump, function (at) { put(b, pick(r, set), at, .15 + Math.pow(r(), 2), between(r, -.9, .9)); }); blend(out, b, s.splash * .45); }
      return out;
    },
  });

  /* ---- Waterfall ---- */
  SL.maker({
    id: 'waterfall', name: 'Waterfall', group: 'Water', tip: 'Water falling into a pool, from a garden spout to a roaring cliff', loop: true, seamless: true, loud: function (s) { return .6 + s.power * .5; },
    settings: {
      power: part('Power', 'How much water comes down', .55, 'Fall'),
      deep: part('Thunder', 'The deep shaking roar at the bottom', .5, 'Fall'),
      spray: part('Spray', 'Fine hissing mist', .45, 'Fall'),
      splash: part('Splashes', 'Clear splashes in front of the roar', .4, 'Pool'),
      pool: part('Pool bubbles', 'Bubbling where the water lands', .35, 'Pool'),
      distance: part('Distance', 'Standing next to it, or hearing it far off', .1, 'Pool'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 8), r = x.rnd, out = pair(n), b, set, shake = drift(n, sr, 11, r), roll = drift(n, sr, 2.5, r), k = 1 - s.distance * .85;
      blend(out, wide(x, n, 'pink', [['low', 900 + 3800 * s.power, .5], ['high', 190, .5]], function (i, c) { return .8 + .3 * shake[(i + c * 6000) % n]; }), .45 + s.power * .5);
      if (s.deep > 0) blend(out, wide(x, n, 'brown', [['low', 240, .6], ['high', 38, .7]], function (i, c) { return .45 + .7 * shake[(i + c * 3000) % n] + .4 * roll[i]; }), s.deep * 1.2);
      if (s.spray > 0) blend(out, wide(x, n, '', [['high', 3800, .5], ['low', 12500, .6]], function (i, c) { return .75 + .4 * roll[(i + c * 20000) % n]; }), s.spray * .5 * k);
      if (s.splash > 0) { b = pair(n); set = bank(44, function (u) { return tick(sr, r, spread(r, 700, 4200), .7, between(r, .012, .08)); }); scatter(x, n, 30 + 200 * s.power, 0, function (at) { var v = r(); put(b, pick(r, set), at, .1 + v * v * v * 1.3, between(r, -.9, .9)); }); blend(out, b, s.splash * .8 * k); }
      if (s.pool > 0) { b = pair(n); set = bank(60, function (u) { return bubble(sr, 230 * Math.pow(9, u), between(r, .03, .2)); }); scatter(x, n, 60 + 280 * s.power, 0, function (at) { var v = r(), q = Math.floor(r() * 60); put(b, set[q], at, (.1 + v * v * v) / (1 + q * .025), between(r, -.8, .8)); }); blend(out, b, s.pool * .7 * k); }
      if (s.distance > 0) out.forEach(function (z) { loopLow(z, sr, 15000 * Math.pow(.045, s.distance)); });
      return out;
    },
  });
  /* Filter that is already settled when the loop starts. */
  function loopLow(b, sr, hz, type) { var c = Math.min(b.length, Math.round(sr * .15)), t = D.buffer(b.length + c); t.set(b.subarray(b.length - c)); t.set(b, c); D.filter(t, sr, type || 'low', hz, .6); b.set(t.subarray(c)); return b; }

  /* ---- Waves ---- */
  function hump(curve, at, rise, fall, level) {
    var n = curve.length, i, j = Math.floor(at - rise), a = Math.floor(rise), z = Math.floor(fall), u; j = ((j % n) + n) % n;
    for (i = 0; i < a + z && i < n; i++) { u = i < a ? i / a : 1 - (i - a) / z; curve[j] += level * (i < a ? u * u * (3 - 2 * u) : Math.pow(u, 1.8)); if (++j === n) j = 0; }
  }
  SL.maker({
    id: 'waves', name: 'Waves', group: 'Water', tip: 'Water meeting a shore, from a still lake lapping to a heavy sea', loop: true, seamless: true, loud: function (s) { return .5 + s.size * .55; },
    settings: {
      size: part('Wave size', 'Ripples on a pond, or tall breakers', .5, 'Waves'),
      pace: part('Time between', 'Seconds from one wave to the next', 5, 'Waves', { min: 1, max: 9, step: .1, unit: 's' }),
      breaking: part('Break', 'The crash as a wave falls over', .5, 'Waves'),
      foam: part('Foam', 'The long fizzing slide up the beach', .5, 'Shore'),
      pebbles: part('Pebbles', 'Small stones dragged back by the water', .1, 'Shore'),
      lap: part('Lapping', 'Little slaps and gulps against the edge', .3, 'Shore'),
      sea: part('Open water', 'The steady murmur further out', .3, 'Shore'),
    },
    make: function (s, x) {
      var sr = x.sr, r = x.rnd, T = x.size ? x.size / sr : clamp(Math.round(11 / s.pace), 1, 12) * s.pace, n = x.size || x.n(T), many = Math.max(1, Math.round(T / s.pace)), P = n / many, out = pair(n), low = pair(n), crash = pair(n), wash = pair(n), drag = D.buffer(n), b = pair(n), k, c, at, a, set, stones, slap, rough = drift(n, sr, 14, r);
      slap = bank(8, function () { return tick(sr, r, between(r, 350, 1100), .7, between(r, .03, .09)); }); set = bank(40, function (u) { return bubble(sr, 210 * Math.pow(6.5, u) * (1.25 - s.size * .4), between(r, .05, .25)); });
      for (k = 0; k < many; k++) {
        at = (k + .4 + between(r, -.16, .16)) * P; a = many > 1 ? between(r, .55, 1) : 1;
        for (c = 0; c < 2; c++) {
          var o = at + between(r, -.03, .03) * P; hump(low[c], o, .4 * P, .35 * P, a); hump(crash[c], o + .02 * P, .07 * P + sr * .04, .34 * P, a);
          hump(crash[c], o + between(r, .1, .2) * P, .05 * P, .2 * P, a * between(r, .2, .6)); hump(wash[c], o + .16 * P, .17 * P, .62 * P, a);
        }
        hump(drag, at + .52 * P, .16 * P, .22 * P, a);
        for (c = 0; c < 5 + s.lap * 16; c++) { var q = at + (Math.pow(r(), 1.5) * .7 - .08) * P, pan = between(r, -.8, .8); put(b, pick(r, set), q, a * between(r, .15, 1), pan); if (r() < .3) put(b, pick(r, slap), q - sr * .01, a * between(r, .2, .8), pan); }
      }
      if (s.size > 0) blend(out, wide(x, n, 'brown', [['low', 130 + 240 * s.size, .6], ['high', 40, .6]], function (i, c) { return .08 + low[c][i]; }), s.size * .9);
      if (s.breaking > 0) blend(out, wide(x, n, 'pink', function (c) { return [['low', function (i) { return 350 + (1500 + 4500 * s.size) * crash[c][i]; }, .55], ['high', 140, .6]]; }, function (i, c) { return crash[c][i] * (.75 + .5 * rough[i]); }), s.breaking * 1.1);
      if (s.foam > 0) blend(out, wide(x, n, '', function (c) { return [['high', function (i) { return 1500 + 2300 * (1 - Math.min(1, wash[c][i])); }, .5], ['low', 9000, .5]]; }, function (i, c) { return wash[c][i] * (.6 + .7 * rough[(i + 9000 * c) % n]); }), s.foam * .5);
      if (s.lap > 0) blend(out, b, s.lap * .75);
      if (s.pebbles > 0) { stones = bank(40, function () { return knock(sr, r, [spread(r, 1300, 3600), spread(r, 3600, 6500)], between(r, .005, .016), .5); }); b = pair(n); scatter(x, n, 60 + 420 * s.pebbles, drag, function (at) { var v = r(); put(b, pick(r, stones), at, .1 + v * v * v, between(r, -.8, .8)); }); blend(out, b, s.pebbles * .55); }
      if (s.sea > 0) blend(out, wide(x, n, 'pink', [['low', 700, .5], ['high', 70, .5]], function (i, c) { return .8 + .3 * rough[(i + 4000 * c) % n]; }), s.sea * .4);
      return out;
    },
  });

  /* ---- Underwater ---- */
  SL.maker({
    id: 'bubbles', name: 'Bubbles', group: 'Water', tip: 'Strings of bubbles rising, heard from under the water or from above', loop: true, seamless: true, loud: .75,
    settings: {
      amount: part('Amount', 'How many strings of bubbles rise', .4, 'Bubbles'),
      size: part('Bubble size', 'Tiny fizz, or big slow gulps', .5, 'Bubbles'),
      string: part('String length', 'Single bubbles, or long rising strings', .5, 'Bubbles'),
      fizz: part('Fizz', 'A cloud of very small bubbles', .2, 'Bubbles'),
      hum: part('Water hum', 'The deep pressure of being under', .5, 'Water'),
      muffle: part('Muffled', 'Clear at the surface, or dull and deep', .5, 'Water'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), b = pair(n), base = 1500 * Math.pow(.13, s.size), groups = Math.max(2, Math.round((.5 + 4.5 * s.amount) * n / sr * .6)), g, m, j, at, f, pan, step, slow = drift(n, sr, .5, r), set;
      for (g = 0; g < groups; g++) {
        at = (g + r() * .8) / groups * n; m = 1 + Math.floor((1 + s.string * 26) * between(r, .4, 1)); f = base * between(r, .65, 1.4); pan = between(r, -.7, .7); step = between(r, .035, .09) * (.6 + s.size);
        for (j = 0; j < m; j++) { put(b, bubble(sr, clamp(f * between(r, .82, 1.25), 90, 7000), between(r, .15, .45)), at, (.35 + .65 * r()) * (1 - .6 * j / m), pan + between(r, -.1, .1)); at += step * sr * between(r, .4, 1.6); f *= 1 + between(r, -.01, .05); }
      }
      blend(out, b, 1);
      if (s.fizz > 0) { b = pair(n); set = bank(40, function () { return bubble(sr, spread(r, 1500, 6000), .1); }); scatter(x, n, 40 + 400 * s.fizz, slow, function (at) { put(b, pick(r, set), at, .1 + Math.pow(r(), 3), between(r, -.9, .9)); }); blend(out, b, s.fizz * .5); }
      if (s.muffle > 0) out.forEach(function (z) { loopLow(z, sr, 9000 * Math.pow(.06, s.muffle)); });
      if (s.hum > 0) { blend(out, wide(x, n, 'brown', [['low', 190, .8], ['high', 40, .7]], function (i) { return .7 + .6 * slow[i]; }), s.hum * .9); blend(out, wide(x, n, 'pink', [['band', function (i) { return 260 + 200 * slow[i]; }, 2]], 0), s.hum * .3); }
      return out;
    },
  });

  /* ---- Drips ---- */
  SL.maker({
    id: 'drips', name: 'Drips', group: 'Water', tip: 'Single drops falling into water or on stone, with the echo of the space around them', loop: true, seamless: true, loud: .6,
    settings: {
      rate: part('How often', 'Drops per second, all together', 1.2, 'Drops', { min: .2, max: 8, step: .1, unit: 'per s' }),
      spots: part('Places', 'How many different spots drip', 4, 'Drops', { min: 1, max: 8, step: 1, unit: 'x' }),
      note: part('Pitch', 'Deep pool, or thin puddle', 84, 'Drops', { min: 66, max: 102, step: 1, unit: 'note' }),
      uneven: part('Uneven', 'Steady like a tap, or loose and random', .5, 'Drops'),
      hard: part('Hard ground', 'Drops hit stone instead of water', .15, 'Drops'),
      echo: part('Echo', 'How strongly the space answers', .6, 'Space'),
      size: part('Space size', 'A small room, or a huge cave', .6, 'Space'),
      air: part('Cave air', 'A low breath of air behind the drops', .25, 'Space'),
      trickle: part('Trickle', 'A thin run of water somewhere near', 0, 'Space'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, out = pair(n), dry = pair(n), T = n / sr, hz = D.hz(s.note), i, k, m, spot, at, g, f, slow, set;
      for (i = 0; i < s.spots; i++) {
        spot = { f: hz * Math.pow(2, between(r, -.75, .75)), pan: between(r, -.85, .85), g: i ? between(r, .3, .9) : 1, at: r() * n }; m = Math.max(1, Math.round(s.rate * T / s.spots * between(r, .6, 1.4)));
        for (k = 0; k < m; k++) {
          at = spot.at + (k + between(r, -.45, .45) * s.uneven) / m * n; g = spot.g * between(r, .6, 1); f = spot.f * between(r, .96, 1.05);
          if (r() < s.hard) { put(dry, knock(sr, r, [Math.min(9000, f * 1.7), Math.min(12000, f * 2.9)], .012, 1.5), at, g * .8, spot.pan); continue; }
          put(dry, tick(sr, r, Math.min(9000, f * 4), .7, .002), at, g * .35, spot.pan); put(dry, bubble(sr, f, between(r, .1, .22)), at + sr * between(r, .004, .016), g, spot.pan);
          if (r() < .45) put(dry, bubble(sr, f * between(r, 1.3, 2.1), .15), at + sr * between(r, .03, .11), g * .4, spot.pan);
        }
      }
      if (s.trickle > 0) { set = bank(40, function (u) { return bubble(sr, clamp(hz * .7 * Math.pow(4, u), 300, 7000), .1); }); g = pair(n); slow = drift(n, sr, 5, r); scatter(x, n, 30 + 120 * s.trickle, slow, function (at) { put(g, pick(r, set), at, .1 + Math.pow(r(), 3), between(r, .1, .5)); }); blend(dry, g, power(dry) * (.3 + s.trickle)); }
      D.mix(out[0], dry[0]); D.mix(out[1], dry[1]);
      if (s.echo > 0) space(out, x, .25 + s.size * s.size * 6.5, .45, s.echo * s.echo * 1.5);
      if (s.air > 0) { slow = drift(n, sr, .4, r); g = D.peak(out) * .16 * s.air; blend(out, wide(x, n, 'brown', [['low', 210, .8], ['high', 45, .7]], function (i, c) { return .6 + .6 * slow[(i + c * 9000) % n]; }), g); blend(out, wide(x, n, 'pink', [['band', function (i) { return 300 + 260 * slow[i]; }, 3]], function (i) { return .4 + slow[i]; }), g * .4); }
      return out;
    },
  });

  /* ---- Fire ---- */
  SL.maker({
    id: 'fire', name: 'Fire', group: 'Fire', tip: 'Snaps, pops and breathing flames, from a candle to a burning building', loop: true, seamless: true, loud: function (s) { return .55 + s.roar * .5; },
    settings: {
      crackle: part('Crackle', 'How many small snaps', .5, 'Wood'),
      snap: part('Snap size', 'Thin twigs, or thick logs', .4, 'Wood'),
      pops: part('Big pops', 'Loud knots bursting now and then', .3, 'Wood'),
      sizzle: part('Sizzle', 'Fine hissing from damp wood and embers', .2, 'Wood'),
      roar: part('Roar', 'The deep breath of large flames', .3, 'Flames'),
      flutter: part('Flutter', 'How restlessly the flames flap', .5, 'Flames'),
      draft: part('Air', 'The soft rush of air being pulled in', .3, 'Flames'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), b = pair(n), k = Math.pow(2, (.4 - s.snap) * 2.2), flap = drift(n, sr, 5 + s.flutter * 9, r), slow = drift(n, sr, .8, r), busy = drift(n, sr, 1.6, r), set, big, i;
      for (i = 0; i < n; i++) { flap[i] = 1 - s.flutter * .8 + s.flutter * 1.6 * flap[i] * flap[i]; busy[i] = .12 + .88 * busy[i] * busy[i]; }
      if (s.crackle > 0) {
        // A snap is a very short click with a hint of woody tone. They come in little runs.
        set = bank(60, function (u) { var f = clamp(spread(r, 1500, 7500) * k, 500, 12000), c = tick(sr, r, f, between(r, .7, 2), between(r, .0008, .004) / Math.sqrt(k)); if (u > .5) D.mix(c, knock(sr, r, [clamp(f * .32, 200, 4000)], between(r, .004, .012), 0), 0, .9); return c; });
        scatter(x, n, 4 + 40 * s.crackle * s.crackle + 18 * s.crackle, busy, function (at) { var m = r() < .4 ? 1 : 2 + Math.floor(Math.pow(r(), 2) * 12), g = .08 + Math.pow(r(), 5) * 1.7, pan = between(r, -.7, .7), gap = between(r, .006, .05), j; for (j = 0; j < m; j++) { put(b, pick(r, set), at, g * (.08 + Math.pow(r(), 2.2)), pan + between(r, -.1, .1)); at += sr * gap * spread(r, .15, 4); } });
        blend(out, tame(b, 26), .5 + s.crackle * .35);
      }
      if (s.pops > 0) { big = pair(n); scatter(x, n, .25 + 1.5 * s.pops, 0, function (at) { var f = between(r, 260, 620) * k, p = knock(sr, r, [f, f * 1.9, f * 3.3], between(r, .025, .06), 2.4), pan = between(r, -.5, .5), j; put(big, p, at, between(r, .5, 1), pan); if (set) for (j = 0; j < 7; j++) { at += sr * between(r, .006, .05); put(big, pick(r, set), at, between(r, .05, .4), pan + between(r, -.3, .3)); } }); blend(out, tame(big, 30), .12 + s.pops * .4); }
      if (s.roar > 0) { blend(out, wide(x, n, 'brown', function (c) { return [['low', function (i) { return 130 + 330 * s.roar * flap[(i + c * 2500) % n] * (.6 + slow[i]); }, .7], ['high', 42, .6]]; }, function (i, c) { return (.5 + .6 * slow[i]) * flap[(i + c * 2500) % n]; }), s.roar * 1.3); }
      if (s.draft > 0) blend(out, wide(x, n, 'pink', [['band', 750 + 500 * s.roar, .45]], function (i, c) { return (.45 + .8 * slow[i]) * (.5 + .5 * flap[(i + c * 4000) % n]); }), s.draft * (.3 + s.roar * .4));
      if (s.sizzle > 0) { big = drift(n, sr, 55, r); blend(out, wide(x, n, '', [['high', 4800, .6], ['low', 12000, .5]], function (i, c) { var v = big[(i + c * 11000) % n]; return busy[(i + c * 30000) % n] * (.1 + v * v * v); }), s.sizzle * .4); }
      return out;
    },
  });

  /* ---- Leaves ---- */
  SL.maker({
    id: 'leaves', name: 'Leaves', group: 'Nature', tip: 'Leaves, grass and bushes moving, in the wind or when something pushes through', loop: function (s) { return s.steady; }, seamless: true, loud: function (s) { return .5 + s.amount * .3; },
    settings: {
      steady: { label: 'Keep going', tip: 'On: rustles on and on. Off: one single brush', value: true, section: 'Movement' },
      amount: part('Amount', 'A twig or two, or a whole tree', .5, 'Movement'),
      gusts: part('Gusts', 'How much the rustling comes and goes', .6, 'Movement'),
      pace: part('Speed', 'Slow swaying, or quick shaking', .35, 'Movement'),
      dry: part('Dryness', 'Soft green leaves, or crisp dead ones', .4, 'Leaves'),
      size: part('Leaf size', 'Fine grass, or big broad leaves', .4, 'Leaves'),
      hush: part('Soft hush', 'The smooth hiss under the single leaves', .5, 'Leaves'),
      twigs: part('Twigs', 'Small wooden ticks and cracks', .1, 'Leaves'),
    },
    make: function (s, x) {
      var sr = x.sr, n = s.steady ? size(x, 9) : x.n(.35 + 1.1 * (1 - s.pace)), r = x.rnd, out = pair(n), b = pair(n), slow, quick = drift(n, sr, 7 + s.pace * 12, r), g = D.buffer(n), i, set, k = Math.pow(2, (.4 - s.size) * 1.8), u, once = !s.steady;
      if (once) { for (i = 0; i < n; i++) { u = i / n; g[i] = Math.pow(Math.sin(Math.PI * Math.pow(u, .6)), 1.3) * (.35 + .65 * quick[i]); } }
      else { slow = swells(n, sr, .24 + s.pace, r); for (i = 0; i < n; i++) { u = slow[i] * .8 + quick[i] * .2; g[i] = clamp((1 - s.gusts) * .6 + s.gusts * u * u * 1.5, .02, 1); } }
      set = bank(64, function () { var f = clamp(spread(r, 1700, 6500) * k * (1 + s.dry * .3), 500, 13000), t = tick(sr, r, f, .8 + s.dry * 1.5, between(r, .004, .02) * (1.5 - s.dry)); if (r() < .3 * s.dry) D.mix(t, tick(sr, r, f * .5, 2, .003), sr * .004, 1.4); return t; });
      scatter(x, n, (90 + 900 * s.amount) * (1.2 - s.dry * .6), g, function (at) { var v = r(); put(b, pick(r, set), at, (.12 + v * v * v * (1 + s.dry)) * (.3 + g[Math.floor(at)]), between(r, -.85, .85), once); });
      blend(out, b, 1);
      if (s.hush > 0) blend(out, wide(x, n, 'pink', [['high', 1100 * k, .5], ['low', 7500, .5]], function (i, c) { return g[i] * (.6 + .5 * quick[(i + c * 3000) % n]); }), s.hush * .8);
      if (s.twigs > 0) { b = pair(n); scatter(x, n, (once ? 5 : 1) + 7 * s.twigs, g, function (at) { var f = between(r, 700, 1900); put(b, knock(sr, r, [f, f * 2.3, f * 3.9], between(r, .008, .02), 2), at, between(r, .2, 1), between(r, -.6, .6), once); }); blend(out, b, s.twigs * .4); }
      return out;
    },
  });

  /* ---- Birds ---- */
  /* One whistled syllable. pts: pitch points. o: {h: overtone, buzz, buzzRate, breath} */
  function peep(x, seconds, pts, o) {
    o = o || {}; var sr = x.sr, n = Math.max(8, Math.round(seconds * sr)), f = glide(n, pts, true), b = D.buffer(n), p = 0, i, u, e, h = o.h || 0, top = sr * .45, v, a = Math.min(.35, .008 / seconds), z = o.hold || .45;
    for (i = 0; i < n; i++) {
      u = i / n; e = Math.min(1, u / a) * (u > z ? Math.pow(Math.cos((u - z) / (1 - z) * Math.PI / 2), 1.3) : 1);
      v = Math.sin(p); if (h) v += (f[i] * 2 < top ? h * Math.sin(2 * p) : 0) + (f[i] * 3 < top ? h * .45 * Math.sin(3 * p) : 0);
      if (o.buzz) v *= 1 - o.buzz * (.5 + .5 * Math.sin(TAU * o.buzzRate * i / sr)); if (o.breath) v += (x.rnd() - .5) * o.breath;
      b[i] = v * e; p += TAU * Math.min(top, f[i]) / sr; if (p > 6e4) p -= TAU * 9000;
    }
    return b;
  }
  var songs = [['chirp', 'Chirps'], ['trill', 'Trill'], ['whistle', 'Whistled phrase'], ['warble', 'Warble'], ['two', 'Two notes'], ['peep', 'Tiny peeps'], ['coo', 'Dove coo'], ['peck', 'Woodpecker']];
  /* A whole phrase in one buffer. hz is the middle of the voice, wide how far it jumps, speed 0 to 1, notes how many. */
  function birdSong(x, kind, hz, wide, speed, notes, rough) {
    var r = x.rnd, q = Math.pow(2, 1.2 - speed * 2.4), list = [], t = 0, i, j, a, d, m, shape, o = { h: .04 + rough * .5, buzz: rough * .7, buzzRate: between(r, 60, 130) }, end = 0, out;
    function add(seconds, pts, g, gap) { list.push([t, peep(x, seconds, pts, o), g]); t += seconds + gap; }
    function sp(v) { return Math.pow(2, v * wide); }
    if (kind === 'trill') { d = between(r, .035, .05) * q; shape = [[0, hz * sp(.55)], [.5, hz * sp(between(r, -.1, .3))], [1, hz * sp(-.5)]]; m = Math.max(5, Math.round(notes * 4.5)); for (i = 0; i < m; i++) add(d * between(r, .95, 1.05), shape.map(function (p) { return [p[0], p[1] * (1 - .05 * i / m)]; }), Math.min(1, .35 + i / 5) * (1 - .3 * i / m), d * .55); }
    else if (kind === 'whistle') {
      a = between(r, -.4, .2); for (i = 0; i < notes; i++) { if (r() < .8) a = between(r, -.9, .7); d = between(r, .1, .3) * q; j = clamp(a + between(r, -.7, .7), -1, .8); add(d, [[0, hz * .72 * sp(a)], [.3, hz * .72 * sp(a + between(r, -.05, .05))], [.8, hz * .72 * sp(j)], [1, hz * .72 * sp(j + between(r, -.12, .05))]], between(r, .75, 1), between(r, .03, .1) * q); a = j; }
      m = Math.round(notes * .9); for (i = 0; i < m; i++) { d = between(r, .025, .05) * q; a = hz * 1.35 * sp(between(r, -.3, .5)); add(d, [[0, a * 1.2], [.5, a * .85], [1, a * 1.25]], .28, d * .4); }
    } else if (kind === 'warble') {
      m = 0; while (m < notes * 4) { a = hz * sp(between(r, -.55, .65)); d = between(r, .032, .085) * q; shape = pick(r, [[[0, .8], [.5, 1.25], [1, .85]], [[0, 1.3], [1, .75]], [[0, .8], [1, 1.3]], [[0, 1.2], [.35, .8], [.7, 1.15], [1, .8]]]); for (i = 1 + Math.floor(r() * 4); i > 0; i--, m++) add(d, shape.map(function (p) { return [p[0], a * Math.pow(p[1], .3 + wide)]; }), between(r, .55, 1), d * between(r, .15, .35)); }
    } else if (kind === 'two') { for (i = 0; i < Math.max(1, Math.round(notes / 2)); i++) { a = hz * .85 * sp(.25); add(.3 * q, [[0, a * .97], [.15, a], [1, a * .985]], 1, .07 * q); a = hz * .85 * sp(-.2); add(.38 * q, [[0, a * 1.02], [.2, a], [1, a * .97]], .85, .35 * q); } }
    else if (kind === 'peep') { for (i = 0; i < notes; i++) { d = between(r, .03, .055) * q; add(d, [[0, hz * 1.45], [.6, hz * 1.45 * sp(.35)], [1, hz * 1.45 * sp(.2)]], between(r, .5, 1), between(r, .06, .3) * q); } }
    else if (kind === 'coo') { o = { h: .1 + rough * .3, breath: .1, hold: .55, buzz: rough * .5, buzzRate: 24 }; a = clamp(hz * .16, 260, 900); for (i = 0; i < notes; i++) { d = [.28, .62, .34, .34, .4][i % 5] * q; add(d, [[0, a * .88], [.3, a * (i % 5 === 1 ? 1.13 : 1)], [1, a * .9]], i % 5 === 1 ? 1 : .75, [.1, .22, .12, .12, .5][i % 5] * q); } }
    else if (kind === 'peck') { m = Math.round(8 + notes * 2.2); a = clamp(hz * .28, 350, 1700); for (i = 0; i < m; i++) { list.push([t, knock(x.sr, r, [a, a * 1.62, a * 2.7], .045, 1.3), Math.min(1, .5 + i * .15) * (1 - .55 * i / m)]); t += q * (.052 - .012 * i / m); } }
    else { for (i = 0; i < notes; i++) { d = between(r, .06, .1) * q; a = hz * sp(between(r, -.12, .12)); add(d, [[0, a * 1.15], [.22, a * sp(.6)], [.65, a * sp(-.35)], [1, a * sp(-.1)]], between(r, .7, 1), between(r, .1, .24) * q); } }
    list.forEach(function (l) { end = Math.max(end, l[0] * x.sr + l[1].length); }); out = D.buffer(Math.ceil(end) + 2); list.forEach(function (l) { D.mix(out, l[1], l[0] * x.sr, l[2]); }); return kind === 'coo' ? D.filter(out, x.sr, 'low', 1300, .6) : out;
  }
  function outdoors(out, x, amount, distance, once) { if (distance > .02) out.forEach(function (b) { if (once) D.filter(b, x.sr, 'low', 14000 * Math.pow(.12, distance), .6); else loopLow(b, x.sr, 14000 * Math.pow(.12, distance)); }); return amount > 0 ? space(out, x, .5 + 2.2 * amount, .6, amount * 1.1, once) : out; }

  function finish(out, x, amount, distance, once) { out = outdoors(out, x, amount, distance, once); return once ? trim(out, x.sr) : out; }

  SL.maker({
    id: 'bird', name: 'One bird', group: 'Animals', tip: 'A single bird call you can shape: chirps, trills, whistles, coos and pecking', loud: .7,
    settings: {
      song: choice('Song', 'The kind of call', 'chirp', 'Call', songs),
      note: part('Pitch', 'Small birds are high, big ones low', 100, 'Call', { min: 82, max: 112, step: 1, unit: 'note' }),
      wide: part('Jumps', 'How far the voice leaps up and down', .45, 'Call'),
      speed: part('Speed', 'Slow and lazy, or quick and lively', .5, 'Call'),
      notes: part('Notes', 'How long the call goes on', 4, 'Call', { min: 1, max: 12, step: 1, unit: 'x' }),
      rough: part('Roughness', 'Clear whistle, or buzzy and rasping', .1, 'Call'),
      distance: part('Distance', 'Next to you, or across the field', .1, 'Space'),
      echo: part('Woodland echo', 'The call ringing between trees', .25, 'Space'),
    },
    make: function (s, x) {
      var b = birdSong(x, s.song, D.hz(s.note), s.wide, s.speed, s.notes, s.rough), out = D.pan(b, 0); if (out[0].length > x.sr * 9) out = out.map(function (z) { return z.slice(0, x.sr * 9); });
      return s.echo > 0 || s.distance > 0 ? finish(longer(out, Math.round(x.sr * (.05 + s.echo * .7))), x, s.echo + s.distance * .3, s.distance, true) : out;
    },
  });

  SL.maker({
    id: 'birds', name: 'Bird chorus', group: 'Animals', tip: 'Several different birds singing near and far', loop: true, seamless: true, loud: .7,
    settings: {
      count: part('Birds', 'How many birds sing', 5, 'Birds', { min: 1, max: 9, step: 1, unit: 'x' }),
      busy: part('Busy', 'A call now and then, or no rest at all', .5, 'Birds'),
      note: part('Pitch', 'Low and mellow, or high and tiny', 100, 'Birds', { min: 88, max: 108, step: 1, unit: 'note' }),
      lively: part('Lively', 'Slow calm calls, or quick excited ones', .5, 'Birds'),
      mix: choice('Mix', 'Which kinds of birds are in the chorus', 'all', 'Birds', [['all', 'All kinds'], ['song', 'Singers'], ['small', 'Little birds'], ['calm', 'Calm calls']]),
      distance: part('Distance', 'In the tree above you, or far away', .35, 'Space'),
      echo: part('Woodland echo', 'The calls ringing between trees', .35, 'Space'),
      air: part('Outdoor air', 'A soft bed of open air', .2, 'Space'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 12), r = x.rnd, out = pair(n), i, j, m, kinds = { all: ['whistle', 'chirp', 'trill', 'warble', 'two', 'peep', 'coo', 'chirp', 'whistle'], song: ['whistle', 'warble', 'whistle', 'trill', 'warble'], small: ['peep', 'chirp', 'trill', 'chirp', 'peep'], calm: ['two', 'coo', 'whistle', 'two', 'chirp'] }[s.mix], off = Math.floor(r() * kinds.length);
      for (i = 0; i < s.count; i++) {
        var kind = kinds[(i + off) % kinds.length], hz = D.hz(s.note + between(r, -7, 6)), takes = bank(2, function () { return birdSong(x, kind, hz, between(r, .3, .65), clamp(s.lively + between(r, -.2, .2), 0, 1), Math.round(between(r, 2.5, 5)), r() < .25 ? .35 : .05); }), pan = between(r, -.9, .9), g = i ? Math.pow(between(r, .3, 1), 1 + s.distance) : 1, longest = Math.max(takes[0].length, takes[1].length), start = r() * n;
        m = clamp(Math.round(n / longest * (.12 + .75 * s.busy) * between(r, .7, 1.2)), 1, Math.floor(n / longest) || 1);
        for (j = 0; j < m; j++) put(out, takes[j % 2], start + (j + between(r, -.5, .5) * (1 - longest * m / n)) / m * n, g * between(r, .75, 1), pan);
      }
      outdoors(out, x, s.echo, s.distance); m = D.peak(out) || 1;
      if (s.air > 0) blend(out, wide(x, n, 'pink', [['low', 1300, .5], ['high', 160, .5]], 0), m * .05 * s.air * (1 + s.distance));
      return out;
    },
  });

  /* ---- Voices with a throat: a buzzing source pushed through mouth shapes that move ---- */
  /* o: {seconds, pitch: points, env: points, mouth: [[Hz or points, q, level], ...], rough, growl: [Hz, depth], breath, body, vib: [per second, depth], hiss: Hz} */
  function throat(x, o) {
    var sr = x.sr, r = x.rnd, n = Math.round(o.seconds * sr), f = glide(n, o.pitch, true), e = glide(n, o.env), jit = D.drift(n, sr, 55, r), out = D.buffer(n), b, i, a, w, q;
    for (i = 0; i < n; i++) { f[i] *= 1 + (jit[i] - .5) * (o.rough || 0) * .22 + (o.vib ? o.vib[1] * Math.sin(TAU * o.vib[0] * i / sr) : 0); }
    b = D.osc(n, sr, 'saw', f); a = o.breath || 0;
    for (i = 0, w = 0; i < n; i++) {
      q = b[i]; if (o.growl) { w += o.growl[0] * (.85 + .3 * jit[i]) / sr; w -= Math.floor(w); q *= 1 - o.growl[1] * (w < .5 ? w * 2 : 2 - w * 2); }
      if (a) q = q * (1 - a) + (r() * 2 - 1) * a * (.35 + .65 * Math.abs(b[i])) * 1.6; b[i] = q * e[i];
    }
    o.mouth.forEach(function (m) { var z = b.slice(), g = typeof m[0] === 'number' ? m[0] : glide(n, m[0], true); D.filter(z, sr, 'band', g, m[1]); D.mix(out, z, 0, m[2]); });
    if (o.body) { a = b.slice(); D.filter(a, sr, 'low', o.body[0], .7); D.mix(out, a, 0, o.body[1]); }
    D.fades([out], sr, .003, Math.min(.03, o.seconds * .2)); return out;
  }
  /* Lay calls out one after another, in stereo, with room to ring. calls: [[seconds, buffer, level, pan], ...] */
  function lay(x, calls, tail) { var end = 0, out; calls.forEach(function (c) { end = Math.max(end, c[0] * x.sr + c[1].length); }); out = pair(Math.min(14 * x.sr, Math.ceil(end + tail * x.sr))); calls.forEach(function (c) { put(out, c[1], c[0] * x.sr, c[2], c[3] || 0, true); }); return out; }
  function scale(pts, k) { return pts.map(function (p) { return [p[0], p[1] * k]; }); }

  SL.maker({
    id: 'big-bird', name: 'Big bird', group: 'Animals', tip: 'Harsh calls of larger birds: gull, crow, hawk, duck, goose and rooster', loud: .9,
    settings: {
      kind: choice('Bird', 'Which kind of call', 'gull', 'Call', [['gull', 'Gull'], ['crow', 'Crow'], ['hawk', 'Hawk'], ['duck', 'Duck'], ['goose', 'Goose'], ['rooster', 'Rooster']]),
      shift: part('Pitch', 'Smaller bird, or bigger bird', 0, 'Call', { min: -12, max: 12, step: 1, unit: 'keys' }),
      calls: part('Calls', 'How many cries in a row', 3, 'Call', { min: 1, max: 8, step: 1, unit: 'x' }),
      pace: part('Speed', 'Slow and lazy, or hurried', .5, 'Call'),
      rough: part('Roughness', 'Clean voice, or hoarse', .5, 'Call'),
      distance: part('Distance', 'Near, or high up and far away', .15, 'Space'),
      echo: part('Echo', 'Cliffs and walls answering', .2, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, k = Math.pow(2, s.shift / 12), q = Math.pow(2, .7 - s.pace * 1.4), t = 0, i, u, d, calls = [], R = s.rough, v, seq;
      for (i = 0; i < s.calls; i++) {
        u = s.calls > 1 ? i / (s.calls - 1) : 0; v = k * between(r, .96, 1.04);
        if (s.kind === 'crow') { d = between(r, .27, .36) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 400], [.2, 560], [.7, 520], [1, 380]], v), env: [[0, 0], [.08, 1], [.6, .85], [1, 0]], mouth: [[scale([[0, 1050], [.3, 1500], [1, 1150]], Math.sqrt(k)), 3, 1.2], [2500 * Math.sqrt(k), 3.5, .8], [3900, 4, .3]], rough: .3 + R, growl: [78 * v, .3 + R * .65], breath: .12 + R * .35, body: [700, .12] }), 1, 0]); t += d + between(r, .16, .3) * q; }
        else if (s.kind === 'hawk') { d = between(r, 1, 1.25) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 2100], [.08, 3300], [.3, 3000], [1, 1900]], v), env: [[0, 0], [.05, 1], [.4, .8], [1, 0]], mouth: [[3000 * k, 1.1, 1], [6000 * Math.sqrt(k), 2, .35]], rough: .06 + R * .2, growl: [140, .15 + R * .6], breath: .06 + R * .3, vib: [24, .008] }), 1, 0]); t += d + between(r, .4, .8) * q; }
        else if (s.kind === 'duck') { d = between(r, .13, .18) * q * (i ? 1 : 1.35); calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 260], [.25, 330], [1, 225]], v), env: [[0, 0], [.1, 1], [.55, .8], [1, 0]], mouth: [[scale([[0, 900], [.35, 1450], [1, 1050]], Math.sqrt(k)), 4, 1.3], [2350 * Math.sqrt(k), 5, .9], [3500, 5, .4]], rough: .1 + R * .4, growl: [65, R * .5], breath: .05 + R * .2 }), 1 - .5 * u, 0]); t += d + between(r, .09, .14) * q; }
        else if (s.kind === 'goose') { d = between(r, .24, .34) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 330], [.28, 370], [.36, 590], [.8, 560], [1, 430]], v), env: [[0, 0], [.08, .7], [.4, 1], [.8, .7], [1, 0]], mouth: [[1150 * Math.sqrt(k), 3, 1.1], [1900 * Math.sqrt(k), 4, .7], [3100, 4, .35]], rough: .08 + R * .3, growl: [90, R * .4], breath: .04 + R * .15, body: [800, .2] }), i % 2 ? .75 : 1, 0]); t += d + between(r, .15, .35) * q; }
        else if (s.kind === 'rooster') {
          if (i > 2) break; seq = [[.13, [[0, 520], [.5, 640], [1, 560]], .05], [.12, [[0, 620], [.5, 760], [1, 680]], .04], [.3, [[0, 640], [.4, 900], [1, 820]], .05], [.85, [[0, 700], [.15, 960], [.6, 900], [1, 520]], .9]];
          seq.forEach(function (c) { calls.push([t, throat(x, { seconds: c[0] * q, pitch: scale(c[1], v), env: [[0, 0], [.08, 1], [.7, .85], [1, 0]], mouth: [[scale([[0, 1200], [.4, 1900], [1, 1300]], Math.sqrt(k)), 2.5, 1], [3000 * Math.sqrt(k), 3, .7]], rough: .1 + R * .35, growl: [70, R * .45], breath: .05 + R * .2, body: [1000, .3] }), 1, 0]); t += (c[0] + c[2]) * q; });
        } else { d = (i === 0 ? .62 : .42 - .16 * u) * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 720], [.16, 1420], [.45, 1300], [1, 760]], v * (i ? 1.03 : .92)), env: [[0, 0], [.1, .9], [.4, 1], [1, 0]], mouth: [[scale([[0, 1500], [.25, 2700], [1, 1700]], Math.sqrt(k)), 1.6, 1], [4200, 2.5, .5]], rough: .05 + R * .16, growl: [95, R * .4], breath: .03 + R * .12, body: [1500 * k, .35] }), 1 - .35 * u, 0]); t += d + between(r, .05, .1) * q; }
      }
      return finish(lay(x, calls, .1 + s.echo + s.distance * .5), x, s.echo + s.distance * .35, s.distance, true);
    },
  });

  SL.maker({
    id: 'owl', name: 'Owl', group: 'Animals', tip: 'Soft hoots, quavering calls and night screeches', loud: .7,
    settings: {
      call: choice('Call', 'Which kind of owl', 'hoot', 'Call', [['hoot', 'Hoots'], ['quaver', 'Quavering'], ['screech', 'Screech']]),
      note: part('Pitch', 'A big deep owl, or a small high one', 66, 'Call', { min: 52, max: 84, step: 1, unit: 'note' }),
      hoots: part('Hoots', 'How many hoots in the call', 4, 'Call', { min: 1, max: 8, step: 1, unit: 'x' }),
      pace: part('Speed', 'Slow and solemn, or quick', .4, 'Call'),
      breath: part('Breath', 'Airy softness in the voice', .3, 'Call'),
      distance: part('Distance', 'On the next branch, or across the valley', .3, 'Space'),
      echo: part('Night echo', 'The call hanging in the still air', .5, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, hz = D.hz(s.note), q = Math.pow(2, .6 - s.pace * 1.5), t = 0, i, d, last, calls = [], sr = x.sr, b;
      if (s.call === 'screech') { for (i = 0; i < Math.min(3, s.hoots); i++) { d = between(r, .9, 1.2) * q; b = throat(x, { seconds: d, pitch: scale([[0, 3], [.15, 4.4], [.7, 4.8], [1, 3.6]], hz), env: [[0, 0], [.2, .7], [.8, 1], [1, 0]], mouth: [[hz * 5.2, 1.4, 1], [hz * 10, 2, .5]], rough: .5, growl: [170, .7], breath: .35 + s.breath * .4 }); calls.push([t, b, 1, 0]); t += d + .7 * q; } }
      else for (i = 0; i < s.hoots; i++) {
        last = i === s.hoots - 1; d = (i === 0 ? .42 : last ? .75 : .2) * q; if (s.call === 'quaver') d = (last ? 1.5 : .3) * q;
        b = peep(x, d, [[0, hz * .9], [.22, hz * (last ? 1.02 : 1)], [.6, hz], [1, hz * .86]], { h: .1, hold: .35, buzz: s.call === 'quaver' ? .75 : .06, buzzRate: s.call === 'quaver' ? 13 : 7 });
        // A slow swell and a little shaped air make it a hoot and not a flute.
        var n = b.length, e = glide(n, [[0, 0], [.3, 1], [.6, .9], [1, 0]]), a = D.filter(D.noise(n, r), sr, 'band', hz * 1.2, 5); D.mix(b, a, 0, s.breath * .8); D.multiply(b, e);
        calls.push([t, b, last ? 1 : i === 0 ? .8 : .65, 0]); t += d + (i === 0 ? .42 : last ? 0 : .11) * q;
      }
      return finish(lay(x, calls, .1 + s.echo * 1.3), x, s.echo, s.distance, true);
    },
  });

  SL.maker({
    id: 'howl', name: 'Howl', group: 'Animals', tip: 'A long rising howl, from one animal or a whole pack', loud: .9,
    settings: {
      note: part('Pitch', 'A huge deep beast, or a young thin voice', 70, 'Voice', { min: 48, max: 84, step: 1, unit: 'note' }),
      length: part('Length', 'How long the voice holds', 3, 'Voice', { min: 1, max: 6, step: .1, unit: 's' }),
      bend: part('Rise', 'How far it slides up at the start', .5, 'Voice'),
      waver: part('Waver', 'How much the held note drifts and shakes', .35, 'Voice'),
      rough: part('Roughness', 'Smooth and lonely, or hoarse and wild', .25, 'Voice'),
      pack: part('Pack', 'How many voices join in', 1, 'Pack', { min: 1, max: 6, step: 1, unit: 'x' }),
      distance: part('Distance', 'Close by, or over the hills', .4, 'Pack'),
      echo: part('Echo', 'The valley sending it back', .55, 'Pack'),
    },
    make: function (s, x) {
      var r = x.rnd, calls = [], i, hz, d, pts, j, u, sr = x.sr;
      for (i = 0; i < s.pack; i++) {
        hz = D.hz(s.note + (i ? between(r, -6, 5) : 0)); d = s.length * (i ? between(r, .65, 1.05) : 1); u = Math.pow(2, -.25 - s.bend * 1.1);
        pts = [[0, hz * u], [.1, hz * u * 1.12], [.24, hz * 1.03]]; for (j = 0; j < 5; j++) pts.push([.34 + j * .1, hz * (1 + between(r, -.09, .07) * s.waver)]); pts.push([.87, hz * .93], [1, hz * (.6 + .15 * r())]);
        calls.push([i ? between(r, .3, 1.1) * i * .8 : 0, throat(x, { seconds: d, pitch: pts, env: [[0, 0], [.07, .45], [.26, 1], [.6, .9], [.85, .55], [1, 0]], mouth: [[scale([[0, .95], [.3, 1.35], [.8, 1.25], [1, 1]], hz), 1.6, 1.2], [hz * 2.3, 2.2, .4], [2600, 3, .12]], rough: .05 + s.rough * .35, growl: [hz * .25, s.rough * .6], breath: .04 + s.rough * .2, vib: [between(r, 4.5, 6), .012 * s.waver], body: [hz * 1.4, .4] }), i ? between(r, .4, .8) : 1, i ? between(r, -.8, .8) : 0]);
      }
      return finish(lay(x, calls, .1 + s.echo * 1.6), x, s.echo, s.distance, true);
    },
  });

  SL.maker({
    id: 'bark', name: 'Bark', group: 'Animals', tip: 'Barks and growls, from a tiny dog to a guard hound', loud: 1,
    settings: {
      mode: choice('Sound', 'Bark or warn', 'bark', 'Voice', [['bark', 'Bark'], ['growl', 'Growl'], ['whine', 'Whine']]),
      size: part('Dog size', 'Tiny and yappy, or huge and deep', .55, 'Voice'),
      rough: part('Roughness', 'Friendly, or fierce', .4, 'Voice'),
      count: part('How many', 'Barks in a row', 2, 'Voice', { min: 1, max: 8, step: 1, unit: 'x' }),
      gap: part('Gap', 'Time between barks', .3, 'Voice', { min: .08, max: 1.2, step: .01, unit: 's' }),
      distance: part('Distance', 'At your feet, or down the street', .05, 'Space'),
      echo: part('Echo', 'Walls around the yard', .15, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, calls = [], t = 0, i, hz = 620 * Math.pow(.2, s.size), m = Math.pow(1.75, .55 - s.size), d, v, R = s.rough, u;
      if (s.mode === 'growl') { d = 1 + s.count * .3; calls.push([0, throat(x, { seconds: d, pitch: scale([[0, .5], [.3, .62], [.7, .56], [1, .48]], hz), env: [[0, 0], [.18, .8], [.5, 1], [.75, .75], [1, 0]], mouth: [[520 * m, 2.5, 1], [1250 * m, 3, .55], [2500 * m, 3, .22]], rough: .5 + R, growl: [27 + 12 * (1 - s.size), .6 + R * .35], breath: .2 + R * .3, body: [300, .5] }), 1, 0]); }
      else for (i = 0; i < s.count; i++) {
        v = hz * between(r, .93, 1.07); u = between(r, .9, 1.1);
        if (s.mode === 'whine') { d = between(r, .45, .8); calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 1.7], [.3, 2.5], [.7, 2.3], [1, 1.5]], v), env: [[0, 0], [.2, .8], [.7, .7], [1, 0]], mouth: [[v * 2.4, 1.5, 1], [2900 * m, 3, .3]], rough: .05 + R * .1, breath: .08, vib: [9, .02], growl: [40, R * .3] }), 1, 0]); }
        else { d = (.13 + .09 * s.size) * u; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, .7], [.22, 1.35], [.5, 1.1], [1, .55]], v), env: [[0, 0], [.07, 1], [.35, .9], [1, 0]], mouth: [[scale([[0, 480], [.25, 850], [1, 500]], m), 2.2, 1.3], [scale([[0, 1200], [.3, 1650], [1, 1150]], m), 3, .9], [2900 * m, 3, .4]], rough: .2 + R * .6, growl: [55, R * .5], breath: .12 + R * .3, body: [v * 1.6, .35] }), between(r, .8, 1), 0]); }
        t += d + s.gap * between(r, .85, 1.15);
      }
      return finish(lay(x, calls, .06 + s.echo * .7 + s.distance * .4), x, s.echo + s.distance * .3, s.distance, true);
    },
  });

  SL.maker({
    id: 'meow', name: 'Cat', group: 'Animals', tip: 'Meows, hisses and a steady purr', loop: function (s) { return s.mode === 'purr'; }, seamless: true, loud: function (s) { return s.mode === 'purr' ? .5 : .8; },
    settings: {
      mode: choice('Sound', 'What the cat does. Purr keeps going', 'meow', 'Voice', [['meow', 'Meow'], ['purr', 'Purr'], ['hiss', 'Hiss']]),
      size: part('Cat size', 'Tiny kitten, or big old tom', .45, 'Voice'),
      length: part('Length', 'A short mew, or a long complaint', .8, 'Voice', { min: .2, max: 2, step: .05, unit: 's' }),
      open: part('Mouth', 'Mostly closed and soft, or wide open', .6, 'Voice'),
      bend: part('Bend', 'How much the voice slides', .5, 'Voice'),
      rough: part('Roughness', 'Sweet, or cross', .2, 'Voice'),
      count: part('How many', 'Meows in a row', 1, 'Voice', { min: 1, max: 5, step: 1, unit: 'x' }),
    },
    make: function (s, x) {
      var r = x.rnd, sr = x.sr, hz = 900 * Math.pow(.36, s.size), m = Math.pow(1.45, .45 - s.size), calls = [], t = 0, i, d, o = s.open, v, b, n, out, k, at, g, T, cyc, j, f;
      if (s.mode === 'hiss') { n = x.n(s.length + .1); b = D.noise(n, r); f = D.filter(b.slice(), sr, 'band', glide(n, [[0, 2600 * m], [.2, 4300 * m], [1, 3300 * m]], true), 1.1); D.filter(b, sr, 'band', 7200, .8); D.mix(f, b, 0, .5); D.multiply(f, D.points(n, sr, [[0, 0], [.03, 1], [s.length * .5, .7], [s.length, 0]])); g = D.drift(n, sr, 60, r); for (i = 0; i < n; i++) f[i] *= 1 - s.rough * .8 * g[i]; return f; }
      if (s.mode === 'purr') {
        // Short soft knocks about 25 times a second, a little stronger and higher on the way out than on the way in.
        n = size(x, 3 + s.length * 4); T = n / sr; cyc = Math.max(1, Math.round(T / 2.6)); out = pair(n); k = Math.round(T * (31 - s.size * 9)); var inn = bank(12, function () { return knock(sr, r, [95 * m, 210 * m, 430 * m], .04, .12); }), ex = bank(12, function () { return knock(sr, r, [120 * m, 290 * m, 610 * m, 1150 * m], .035, .22); });
        for (j = 0; j < k; j++) { v = (j / k * cyc) % 1; g = v < .55 ? Math.sin(Math.PI * v / .55) : .75 * Math.sin(Math.PI * (v - .55) / .45); at = (j + between(r, -.1, .1)) / k * n; put(out, pick(r, v < .55 ? ex : inn), at, (.12 + .88 * g) * between(r, .75, 1), 0); }
        g = D.buffer(n); for (i = 0; i < n; i++) { v = (i / n * cyc) % 1; g[i] = v < .55 ? Math.sin(Math.PI * v / .55) : .6 * Math.sin(Math.PI * (v - .55) / .45); }
        return blend(out, wide(x, n, 'pink', [['band', 900 * m, .6]], function (i) { return g[i]; }), power(out) * (.12 + s.rough * .5));
      }
      for (i = 0; i < s.count; i++) {
        d = s.length * (i ? between(r, .6, 1) : 1); v = hz * between(r, .95, 1.06);
        calls.push([t, throat(x, {
          seconds: d, pitch: scale([[0, 1 - .22 * s.bend], [.28, 1 + .28 * s.bend], [.6, 1 + .12 * s.bend], [1, 1 - .4 * s.bend]], v), env: [[0, 0], [.1, .45], [.32, 1], [.65, .75], [1, 0]],
          mouth: [[scale([[0, 380], [.3, 600 + 750 * o], [.65, 550 + 500 * o], [1, 450]], m), 2.5, 1], [scale([[0, 1500], [.22, 2300 + 300 * o], [.6, 1500 + 200 * o], [1, 950]], m), 3.5, 1.5 * (.35 + o)], [scale([[0, 2900], [.3, 3700], [1, 3100]], m), 4, .9 * (.3 + o)]],
          rough: .04 + s.rough * .3, growl: [45, s.rough * .6], breath: .03 + s.rough * .12, vib: [6, .008], body: [v * 1.3, .1],
        }), 1, 0]); t += d + between(r, .25, .5);
      }
      return space(lay(x, calls, .15), x, .3, .5, .12, true);
    },
  });

  SL.maker({
    id: 'farm', name: 'Farm animal', group: 'Animals', tip: 'Cow, sheep, goat and horse calls', loud: .9,
    settings: {
      kind: choice('Animal', 'Who is calling', 'cow', 'Voice', [['cow', 'Cow'], ['sheep', 'Sheep'], ['goat', 'Goat'], ['horse', 'Horse']]),
      shift: part('Pitch', 'A big old animal, or a young one', 0, 'Voice', { min: -12, max: 12, step: 1, unit: 'keys' }),
      length: part('Length', 'Short call, or a long one', .5, 'Voice'),
      shake: part('Shake', 'The bleating tremble in the voice', .5, 'Voice'),
      rough: part('Roughness', 'Smooth, or hoarse', .3, 'Voice'),
      count: part('How many', 'Calls in a row', 1, 'Voice', { min: 1, max: 4, step: 1, unit: 'x' }),
      distance: part('Distance', 'Right here, or in the far field', .1, 'Space'),
    },
    make: function (s, x) {
      var r = x.rnd, k = Math.pow(2, s.shift / 12), m = Math.sqrt(k), R = s.rough, q = Math.pow(2, s.length * 1.6 - .8), calls = [], t = 0, i, d, v, sh = s.shake;
      for (i = 0; i < s.count; i++) {
        v = k * between(r, .95, 1.05);
        if (s.kind === 'cow') { d = 1.5 * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 95], [.25, 130], [.6, 165], [.85, 150], [1, 105]], v), env: [[0, 0], [.12, .6], [.5, 1], [.85, .8], [1, 0]], mouth: [[scale([[0, 230], [.3, 330], [.6, 560], [1, 420]], m), 3, 1.3], [scale([[0, 750], [.35, 850], [.65, 1050], [1, 800]], m), 4, .7], [2300 * m, 4, .22]], rough: .05 + R * .4, growl: [32, R * .5], vib: [5, .01 * sh], breath: .03 + R * .1, body: [260 * m, .5] }), 1, 0]); }
        else if (s.kind === 'horse') { d = 1.5 * q; calls.push([t, throat(x, { seconds: d, pitch: scale([[0, 620], [.08, 1050], [.3, 900], [.7, 560], [1, 300]], v), env: [[0, 0], [.06, 1], [.45, .9], [.75, .6], [1, 0]], mouth: [[1100 * m, 1.8, 1], [2200 * m, 2.5, .7], [3600, 3, .3]], rough: .15 + R * .4, growl: [11, .35 + sh * .5], vib: [11, .03 + .09 * sh], breath: .1 + R * .25, body: [800 * m, .25] }), 1, 0]); }
        else { d = (s.kind === 'goat' ? .75 : .95) * q; calls.push([t, throat(x, { seconds: d, pitch: scale(s.kind === 'goat' ? [[0, 330], [.15, 440], [.7, 420], [1, 330]] : [[0, 210], [.15, 285], [.7, 265], [1, 215]], v), env: [[0, 0], [.1, 1], [.6, .85], [1, 0]], mouth: [[scale([[0, 480], [.2, 800], [1, 650]], m), 3.5, 1], [scale([[0, 1300], [.2, 1700], [1, 1500]], m), 5, 1], [2700 * m, 5, .5]], rough: .08 + R * .4, growl: [s.kind === 'goat' ? 11 : 8.5, .25 + sh * .6], vib: [s.kind === 'goat' ? 11 : 8.5, .05 * sh], breath: .05 + R * .15 }), 1, 0]); }
        t += d + between(r, .3, .7);
      }
      return finish(lay(x, calls, .1 + s.distance * .6), x, .08 + s.distance * .5, s.distance, true);
    },
  });

  /* ---- Insects and frogs ---- */
  SL.maker({
    id: 'crickets', name: 'Crickets', group: 'Animals', tip: 'Night crickets, each with its own pitch and rhythm', loop: true, seamless: true, loud: .5,
    settings: {
      count: part('Crickets', 'How many you can pick out', 5, 'Crickets', { min: 1, max: 12, step: 1, unit: 'x' }),
      note: part('Pitch', 'Deep chirps, or thin high ones', 108, 'Crickets', { min: 94, max: 117, step: 1, unit: 'note' }),
      rate: part('Chirp speed', 'Chirps per second. Warm nights are faster', 2.2, 'Crickets', { min: .4, max: 6, step: .1, unit: 'per s' }),
      pulses: part('Pulses', 'Short clicks inside each chirp. Many turn it into a trill', 3, 'Crickets', { min: 1, max: 14, step: 1, unit: 'x' }),
      steady: part('Steady', 'Loose and natural, or like a clock', .6, 'Crickets'),
      field: part('Far field', 'The shimmer of hundreds more in the distance', .4, 'Night'),
      air: part('Night air', 'A soft low breath of open air', .25, 'Night'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, T = n / sr, out = pair(n), i, j, k, m, hz, one, pulse, gap, pan, g, start, pd, b, sh = drift(n, sr, 6, r);
      for (i = 0; i < s.count; i++) {
        hz = Math.min(sr * .42, D.hz(s.note + between(r, -2.5, 2.5))); pd = between(r, .011, .017); gap = Math.min(between(r, .028, .036), .8 / s.rate / Math.max(1, s.pulses)); pd = Math.min(pd, gap * .7); one = D.buffer((gap * s.pulses + .01) * sr);
        pulse = peep(x, pd, [[0, hz * .99], [.5, hz], [1, hz * .985]], { hold: .3, h: .02 }); for (j = 0; j < s.pulses; j++) D.mix(one, pulse, j * gap * sr, .55 + .45 * Math.min(1, j / Math.max(1, Math.min(4, s.pulses - 1))));
        m = Math.max(1, Math.round(s.rate * T * between(r, .75, 1.25))); pan = between(r, -.9, .9); g = i ? Math.pow(r(), 1.5) * .7 + .08 : 1; start = r() * n;
        k = r() < .5 && s.steady < .95 ? Math.floor(between(r, .2, .5) * m) : 0;   // some take a rest once per loop
        for (j = 0; j < m; j++) if (j >= k * (1 - s.steady)) put(out, one, start + (j + between(r, -.4, .4) * (1 - s.steady)) / m * n, g * between(r, .85, 1), pan);
      }
      m = D.peak(out) || 1;
      if (s.field > 0) { hz = Math.min(sr * .4, D.hz(s.note)); b = drift(n, sr, 28, r); blend(out, wide(x, n, '', [['band', hz * .97, 14]], function (i, c) { return .4 + .5 * sh[(i + c * 9000) % n] + .5 * b[i]; }), m * .085 * s.field); blend(out, wide(x, n, '', [['band', hz * .8, 18]], function (i, c) { return .3 + sh[(i + 50000 + c * 9000) % n]; }), m * .04 * s.field); }
      if (s.air > 0) blend(out, wide(x, n, 'pink', [['low', 600, .5], ['high', 90, .5]], 0), m * .07 * s.air);
      return out;
    },
  });

  SL.maker({
    id: 'cicadas', name: 'Cicadas', group: 'Animals', tip: 'The dry buzzing of insects in summer heat', loop: true, seamless: true, loud: .55,
    settings: {
      count: part('Insects', 'How many buzz at once', 4, 'Buzz', { min: 1, max: 8, step: 1, unit: 'x' }),
      note: part('Pitch', 'The color of the buzz', 110, 'Buzz', { min: 98, max: 117, step: 1, unit: 'note' }),
      rattle: part('Rattle speed', 'Separate clicks, or a smooth buzz', 120, 'Buzz', { min: 15, max: 260, step: 1, unit: 'per s' }),
      swell: part('Swells', 'How much each one rises and dies away', .6, 'Buzz'),
      pulse: part('Throb', 'A slower pulsing inside the buzz', .3, 'Buzz'),
      dry: part('Dryness', 'Ringing tone, or a papery rattle', .4, 'Buzz'),
      heat: part('Haze', 'The constant hiss of many more far away', .4, 'Buzz'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, T = n / sr, out = pair(n), i, j, m, hz, set, env, pan, g, u, w, th, v;
      for (i = 0; i < s.count; i++) {
        hz = Math.min(sr * .4, D.hz(s.note + between(r, -4, 3))); w = Math.min(.03, 1.6 / s.rattle);
        set = bank(5, function () { return tick(sr, r, hz * between(r, .985, 1.015), 9 - 7 * s.dry, w); }); set.forEach(function (b) { D.mix(b, D.modes(b.length, sr, [{ f: hz, a: .8, d: w }]), 0, 1 - s.dry * .8); });
        env = D.buffer(n); m = Math.max(1, Math.round(T / between(r, 4, 7))); for (j = 0; j < m; j++) hump(env, (j + r() * .8) / m * n, between(r, .45, .7) * n / m, between(r, .3, .5) * n / m, 1);
        m = Math.round(s.rattle * T * between(r, .9, 1.1)); th = Math.max(1, Math.round(between(r, 5, 9) * T)); pan = between(r, -.9, .9); g = i ? between(r, .25, .8) : 1;
        for (j = 0; j < m; j++) { u = Math.floor(j / m * n); v = 1 - s.swell + s.swell * Math.min(1.2, env[u]); v *= 1 - s.pulse * .8 * (.5 + .5 * Math.sin(TAU * th * j / m)); if (v > .01) put(out, set[j % 5], u, v * g * (j % 2 ? 1 : .75), pan); }
      }
      m = power(out); if (s.heat > 0) { th = drift(n, sr, 1.2, r); hz = D.hz(s.note); blend(out, wide(x, n, '', [['band', Math.min(sr * .4, hz * .9), 2.2]], function (i, c) { return .6 + .5 * th[(i + c * 20000) % n]; }), m * s.heat * .6); }
      return out;
    },
  });

  SL.maker({
    id: 'frogs', name: 'Frogs', group: 'Animals', tip: 'Frogs calling to each other around the water', loop: true, seamless: true, loud: .7,
    settings: {
      kind: choice('Call', 'Which kind of frog', 'ribbit', 'Frogs', [['ribbit', 'Ribbit'], ['bull', 'Deep croak'], ['peeper', 'Peepers'], ['toad', 'Toad trill'], ['mixed', 'Mixed']]),
      count: part('Frogs', 'How many call', 4, 'Frogs', { min: 1, max: 9, step: 1, unit: 'x' }),
      shift: part('Pitch', 'Big low frogs, or small high ones', 0, 'Frogs', { min: -12, max: 12, step: 1, unit: 'keys' }),
      busy: part('Busy', 'A lone croak, or all talking at once', .45, 'Frogs'),
      rough: part('Croakiness', 'Round and smooth, or rattling', .5, 'Frogs'),
      distance: part('Distance', 'At the edge of the pond, or beyond it', .2, 'Pond'),
      echo: part('Pond echo', 'The calls ringing over the water', .3, 'Pond'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 10), r = x.rnd, out = pair(n), i, j, m, kinds = ['ribbit', 'bull', 'peeper', 'ribbit', 'toad'], R = s.rough;
      /* A croak is a run of quick clicks, each ringing in the frog's throat. */
      function pulses(seconds, rate, f1, f2, rise, env) {
        var b = D.buffer((seconds + .06) * sr), t = 0, u, set = bank(8, function (u) { var z = 1 + rise * u, d = Math.min(.05, 1.7 / rate), g = D.modes(Math.round(sr * d * 1.4), sr, [{ f: f1 * z, a: 1, d: d }, { f: f1 * z * 1.09, a: .5, d: d * .8 }, { f: f2 * z, a: .55, d: d * .6 }, { f: f2 * 1.55 * z, a: .2, d: d * .4 }]); D.mix(g, tick(sr, r, f2 * z, 1.5, .003), 0, R * .5); return g; });
        while (t < seconds) { u = t / seconds; D.mix(b, set[Math.min(7, Math.floor(u * 8))], t * sr, env(u) * between(r, .85, 1)); t += between(r, .96, 1.04) / rate; } D.filter(b, sr, 'high', f1 * .35, .7); return D.fades([b], sr, .001, .02)[0];
      }
      function call(kind, k) {
        var b, c;
        if (kind === 'ribbit') { b = pulses(.13, (70 + 50 * (1 - R)) * Math.sqrt(k), 640 * k, 1700 * k, .12, function (u) { return Math.min(1, .3 + u * 2) * (u > .85 ? .6 : 1); }); c = pulses(.17, (62 + 50 * (1 - R)) * Math.sqrt(k), 820 * k, 2150 * k, .22, function (u) { return Math.min(1, .4 + u * 2) * Math.min(1, (1 - u) * 5); }); m = D.buffer(sr * .36 + c.length); D.mix(m, b); D.mix(m, c, sr * .19, 1.1); return m; }
        if (kind === 'bull') return throat(x, { seconds: between(r, .55, .8), pitch: scale([[0, 88], [.3, 104], [.8, 98], [1, 78]], k), env: [[0, 0], [.25, 1], [.7, .9], [1, 0]], mouth: [[scale([[0, 210], [.4, 330], [1, 240]], k), 2.5, 1.2], [900 * Math.sqrt(k), 3, .35]], rough: .05 + R * .25, growl: [26, .2 + R * .7], breath: .03, body: [260 * k, .4] });
        if (kind === 'peeper') return peep(x, between(r, .1, .16), [[0, 2500 * k], [.6, 2850 * k], [1, 2950 * k]], { hold: .6, h: .03, buzz: R * .3, buzzRate: 60 });
        c = 1450 * k * between(r, .96, 1.04); return pulses(between(r, 1.3, 2.2), 26 + 14 * (1 - R), c, c * 1.9, .03, function (u) { return Math.min(1, u * 4, (1 - u) * 6); });
      }
      for (i = 0; i < s.count; i++) {
        var kind = s.kind === 'mixed' ? kinds[i % 5] : s.kind, k = Math.pow(2, (s.shift + between(r, -2.5, 2.5)) / 12), takes = bank(kind === 'peeper' ? 3 : 2, function () { var c = call(kind, k), g = .5 / Math.max(.02, D.loudness([c], sr)); return D.gain(c, g * .3); }), long = takes[0].length * 1.25, pan = between(r, -.85, .85), g = i ? between(r, .2, .8) : 1, start = r() * n;
        m = Math.max(1, Math.round(n / long * (.06 + .6 * s.busy * s.busy + .12 * s.busy) * between(r, .7, 1.2) * (kind === 'peeper' ? .5 : 1)));
        for (j = 0; j < m; j++) put(out, pick(r, takes), start + (j + between(r, -.4, .4) * (1 - Math.min(1, long * m / n))) / m * n, g * between(r, .7, 1), pan);
      }
      return finish(out, x, s.echo * .8, s.distance);
    },
  });

  SL.maker({
    id: 'flyer', name: 'Buzzing insects', group: 'Animals', tip: 'Bees, flies and mosquitoes circling around you', loop: true, seamless: true, loud: .6,
    settings: {
      count: part('Insects', 'One fly, or a whole swarm', 2, 'Buzz', { min: 1, max: 12, step: 1, unit: 'x' }),
      note: part('Pitch', 'Fat bumblebee, busy fly, or thin mosquito', 57, 'Buzz', { min: 43, max: 84, step: 1, unit: 'note' }),
      bright: part('Rasp', 'Soft hum, or a sharp buzz', .5, 'Buzz'),
      wander: part('Restless', 'How much the pitch darts about', .4, 'Flight'),
      pass: part('Fly past', 'How much they come close and leave again', .6, 'Flight'),
      pace: part('Speed', 'Slow circling, or quick darting', .4, 'Flight'),
      rest: part('Landings', 'They stop now and then', .1, 'Flight'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 9), r = x.rnd, out = pair(n), i, j, k, near, side, fast, stop, f = D.buffer(n), sum, hz, b, p, a, v, L = out[0], R = out[1], swarm = s.count > 6;
      for (k = 0; k < s.count; k++) {
        hz = D.hz(s.note + between(r, -2, 2)); near = drift(n, sr, .3 + s.pace * 1.4, r); side = drift(n, sr, .25 + s.pace, r); fast = drift(n, sr, 3 + s.pace * 7, r); stop = drift(n, sr, .9, r); sum = 0;
        for (i = 0; i < n; i++) { j = i + 400 < n ? i + 400 : i + 400 - n; f[i] = hz * (1 + s.wander * (.16 * (fast[i] - .5) + .22 * (near[i] - .5)) + (near[j] - near[i]) * s.pass * 1.5); sum += f[i] / sr; }
        j = Math.max(1, Math.round(sum)) / sum; for (i = 0; i < n; i++) f[i] *= j;                // whole number of wing beats, so the loop joins
        b = D.osc(n, sr, 'saw', f, { phase: r() }); loopLow(b, sr, Math.min(sr * .4, hz * (3 + 22 * s.bright * s.bright) + 500)); loopLow(b, sr, hz * 1.4, 'high'); 
        for (i = 0; i < n; i++) { v = near[i]; a = (1 - s.pass) * .5 + s.pass * v * v * v * 1.4 + .03; if (s.rest > 0) a *= clamp((stop[i] - s.rest * .62) * 14, 0, 1); a *= (.8 + .3 * fast[i]) * (k ? .7 : 1); p = (side[i] * .9 + .05); L[i] += b[i] * a * (1 - p); R[i] += b[i] * a * p; }
      }
      return swarm ? blend(out, wide(x, n, 'pink', [['band', D.hz(s.note) * 3, .8]], 0), power(out) * .3) : out;
    },
  });

  /* ---- Places ---- a bed mixed from the makers above, so every layer stays a slider. */
  function layer(out, x, id, settings, level) {
    if (level <= 0) return; x.pool = x.pool || {}; var m = SL.MAKERS[id], y = { sr: x.sr, rnd: x.rnd, seed: x.seed, n: x.n, pool: x.pool, size: out[0].length }; blend2(out, m.make(SL.cleanSettings(m.settings, settings), y), level, x.sr);
  }
  /* Mixes by how loud the loudest moment sounds, which suits layers with silence between calls. */
  function blend2(out, chs, level, sr) { var g = level * .16 / Math.max(1e-5, D.loudness(chs, sr)); blend(out, chs, g * power(chs)); }
  SL.maker({
    id: 'place', name: 'Outdoor place', group: 'Places', tip: 'A whole place in one sound: turn up what lives and moves there', loop: true, seamless: true, loud: .6,
    settings: {
      wind: part('Wind', 'Moving air over the land', .4, 'Air'),
      gusts: part('Gusts', 'How much the wind comes and goes', .5, 'Air'),
      sand: part('Sand or snow', 'Dry grains in the wind', 0, 'Air'),
      hollow: part('Deep air', 'The low breath of a cave or a canyon', 0, 'Air'),
      leaves: part('Leaves', 'Trees and bushes stirring', .3, 'Life'),
      birds: part('Birds', 'Birds near and far', .4, 'Life'),
      crickets: part('Crickets', 'Chirping insects', 0, 'Life'),
      heat: part('Summer buzz', 'Dry insect buzzing in the heat', 0, 'Life'),
      frogs: part('Frogs', 'Frogs around the water', 0, 'Life'),
      flies: part('Flies', 'Flies passing your ear', 0, 'Life'),
      water: part('Running water', 'A stream close by', 0, 'Water'),
      bubbles: part('Bubbling', 'Slow bubbles coming up through mud', 0, 'Water'),
      drips: part('Drips', 'Echoing drops', 0, 'Water'),
    },
    make: function (s, x) {
      var n = x.n(10), out = pair(n), far = pair(n), slow, g;
      layer(out, x, 'wind', { strength: .15 + s.wind * .55, gusts: s.gusts, pace: .3, deep: .3, grit: s.sand, trees: 0 }, Math.max(s.wind, s.sand) * .6);
      layer(out, x, 'leaves', { amount: .5, gusts: s.gusts, pace: .3, dry: .35, hush: .7, twigs: .05 }, s.leaves * .38);
      layer(far, x, 'birds', { count: Math.round(2 + s.birds * 6), busy: .15 + s.birds * .5, distance: .5, echo: 0, air: 0 }, s.birds * .85);
      layer(out, x, 'crickets', { count: Math.round(2 + s.crickets * 6), field: .5, air: 0, steady: .55 }, s.crickets * .6);
      layer(out, x, 'cicadas', { count: 2, heat: .7, swell: .7 }, s.heat * .4);
      layer(far, x, 'frogs', { kind: 'mixed', count: Math.round(2 + s.frogs * 4), busy: .2 + s.frogs * .35, distance: .4, echo: 0 }, s.frogs * .7);
      if (s.birds > 0 || s.frogs > 0) { space(far, x, 1.5, .6, .45); D.mix(out[0], far[0]); D.mix(out[1], far[1]); }
      layer(out, x, 'flyer', { count: 1, note: 56, pass: .95, rest: .5, bright: .4 }, s.flies * .4);
      layer(out, x, 'stream', { flow: .35, size: .4, babble: .7, rush: .3 }, s.water * .55);
      layer(out, x, 'bubbles', { amount: .2, size: .8, string: .15, fizz: 0, hum: 0, muffle: .4 }, s.bubbles * .7);
      layer(out, x, 'drips', { rate: .7, spots: 4, note: 82, echo: .75, size: .75, air: 0 }, s.drips * .7);
      if (s.hollow > 0) { slow = drift(n, x.sr, .35, x.rnd); g = pair(n); blend(g, wide(x, n, 'brown', [['low', 170, .9], ['high', 38, .7]], function (i, c) { return .55 + .7 * slow[(i + c * 15000) % n]; }), 1); blend(g, wide(x, n, 'pink', [['band', function (i) { return 215 + 90 * slow[i]; }, 7]], function (i) { return .3 + slow[i]; }), .5); blend(g, wide(x, n, 'pink', [['band', function (i) { return 480 + 160 * slow[i]; }, 5]], function (i) { return .2 + slow[i]; }), .2); blend2(out, g, s.hollow * .7, x.sr); }
      return out;
    },
  });

  SL.maker({
    id: 'town', name: 'Town', group: 'Places', tip: 'People talking all around, with steps, work and doors. No real words', loop: true, seamless: true, loud: .65,
    settings: {
      people: part('People', 'A few voices, or a packed square', .5, 'Voices'),
      murmur: part('Murmur', 'How much the voices stand out', .7, 'Voices'),
      voice: part('Voice pitch', 'Mostly deep voices, or mostly light ones', .4, 'Voices'),
      cheer: part('Lively', 'Quiet talk, or excited chatter', .4, 'Voices'),
      steps: part('Footsteps', 'People walking on stone', .35, 'Work'),
      craft: part('Workshop', 'A hammer ringing somewhere', .2, 'Work'),
      clatter: part('Clatter', 'Cups, crates and doors', .25, 'Work'),
      birds: part('Birds', 'A few birds on the roofs', .15, 'Place'),
      muffle: part('Distance', 'In the middle of it, or behind a wall', .2, 'Place'),
      echo: part('Echo', 'Open square, or a stone hall', .3, 'Place'),
    },
    make: function (s, x) {
      var sr = x.sr, n = size(x, 11), r = x.rnd, T = n / sr, out = pair(n), b, i, j, k, talkers = Math.round(3 + s.people * 17), vowels = [[700, 1200], [400, 1900], [320, 2300], [450, 850], [350, 700], [580, 1500], [480, 1150]], set, t, at, d, pan, g, hz, stop, f;
      if (s.murmur > 0) {
        b = pair(n);
        // Eight throats, each with its own few sounds. Talkers borrow one and speak in phrases with pauses.
        set = bank(8, function (u) { var base = 95 * Math.pow(2.3, clamp(s.voice + between(r, -.35, .35), 0, 1)); return bank(7, function () { var v = pick(r, vowels), w = pick(r, vowels), m = Math.pow(base / 120, .3), p = base * between(r, .88, 1.15 + s.cheer * .45); return throat(x, { seconds: between(r, .11, .24), pitch: [[0, p * 1.05], [.4, p * between(r, 1, 1.12 + s.cheer * .15)], [1, p * .9]], env: [[0, 0], [.2, 1], [.6, .8], [1, 0]], mouth: [[[[0, v[0] * m], [1, w[0] * m]], 5, 1], [[[0, v[1] * m], [1, w[1] * m]], 7, .45], [2700 * m, 6, .12]], rough: .08, breath: .06, body: [260, .15] }); }); });
        for (i = 0; i < talkers; i++) {
          k = set[i % 8]; pan = between(r, -.9, .9); g = i < 2 ? 1 : between(r, .25, .8); t = r() * T; stop = t + T - .4; d = between(r, .85, 1.2) * (1.15 - s.cheer * .35);
          while (t < stop) { j = 3 + Math.floor(r() * 9); f = between(r, .7, 1); while (j-- > 0 && t < stop) { put(b, pick(r, k), t * sr, g * f * between(r, .5, 1), pan); if (r() < .3) put(b, tick(sr, r, between(r, 2800, 5000), 1, .03), (t - .03) * sr, g * .12, pan); t += between(r, .12, .24) * d; f *= .95; } t += between(r, .25, 1.3) * (1.3 - s.cheer * .6); }
        }
        blend2(out, b, s.murmur, sr);
      }
      if (s.steps > 0) { b = pair(n); for (i = 0; i < 2 + s.steps * 6; i++) { k = Math.round(T * between(r, 1.5, 2.1)); at = r() * n; pan = between(r, -.9, .9); d = between(r, -.5, .5); g = between(r, .25, 1); hz = between(r, 280, 620); set = bank(3, function () { var z = knock(sr, r, [hz, hz * 2.4], .025, 1.6); D.mix(z, tick(sr, r, 1700, .7, .02), 0, .5); return z; }); for (j = 0; j < k; j++) { t = j / k; put(b, pick(r, set), at + (j + between(r, -.05, .05)) / k * n, g * Math.pow(Math.sin(Math.PI * t), 2) * between(r, .6, 1), pan + d * t); } } blend2(out, b, s.steps * .5, sr); }
      if (s.craft > 0) { b = pair(n); hz = between(r, 900, 1300); for (i = 0; i < 2; i++) { at = (i / 2 + r() * .2) * n; for (j = 0; j < 4 + Math.floor(r() * 4); j++) { put(b, D.modes(Math.round(sr * .6), sr, [{ f: hz, a: 1, d: .45 }, { f: hz * 2.32, a: .7, d: .3 }, { f: hz * 3.85, a: .5, d: .2 }, { f: hz * 5.4, a: .3, d: .1 }]), at, between(r, .6, 1), .5); at += sr * between(r, .42, .5); } } outdoors(b, x, .4, .5); blend2(out, b, s.craft * .45, sr); }
      if (s.clatter > 0) { b = pair(n); scatter(x, n, .4 + 2.2 * s.clatter, 0, function (at) { var z = r(), pan = between(r, -.8, .8), f = z < .5 ? between(r, 2200, 4200) : between(r, 150, 420), m = z < .5 ? 1 + Math.floor(r() * 3) : 1, j; for (j = 0; j < m; j++) put(b, knock(sr, r, [f * between(r, .95, 1.05), f * 2.2, f * 3.7], z < .5 ? .09 : .07, z < .5 ? .4 : 1), at + j * sr * between(r, .07, .16), between(r, .3, 1), pan); }); blend2(out, b, s.clatter * .5, sr); }
      layer(out, x, 'birds', { count: 3, busy: .25, mix: 'small', distance: .5, air: 0 }, s.birds * .5);
      blend(out, wide(x, n, 'pink', [['low', 520, .5], ['high', 70, .5]], 0), .012 + .01 * s.people);
      if (s.muffle > 0) out.forEach(function (z) { loopLow(z, sr, 13000 * Math.pow(.045, s.muffle)); });
      return s.echo > 0 ? space(out, x, .4 + s.echo * 2.2, .55, s.echo * .9) : out;
    },
  });
});
Soundloft.define("makers/physical", function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2;

  /* ---- setting shortcuts ---- */
  function pct(label, tip, value, section) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%', section: section }; }
  function num(label, tip, value, min, max, step, unit, section) { return { label: label, tip: tip, value: value, min: min, max: max, step: step, unit: unit, section: section }; }
  function pick(label, tip, value, options, section) { return { label: label, tip: tip, value: value, options: options, section: section }; }

  /* ---- parts ---- */
  function sheet(x, seconds) { return { b: D.buffer(x.n(seconds)), sr: x.sr, rnd: x.rnd }; }
  /* Every maker here goes through this: one-shots lose their silent end, so files stay short. */
  function maker(m) {
    var make = m.make;
    if (!m.loop) m.make = function (s, x) {
      var out = make(s, x), chs = Array.isArray(out) ? out : [out], top = D.peak(chs) * .0012, end = 0;
      chs.forEach(function (b) { var i = b.length - 1; while (i > end && Math.abs(b[i]) < top) i--; end = i; });
      end = Math.min(chs[0].length, end + Math.round(.02 * x.sr)); chs = chs.map(function (b) { return b.slice(0, end); });
      return chs.length > 1 ? chs : chs[0];
    };
    SL.maker(m);
  }
  function span(c, a, b) { return a + (b - a) * c.rnd(); }
  function near(c, v, amount) { return v * (1 + (c.rnd() * 2 - 1) * amount); }
  function pow2(v) { return Math.pow(2, v); }

  /* One ringing mode: Hz, level, seconds until quiet. */
  function tone(c, at, f, g, d) {
    var sr = c.sr, b = c.b, i = Math.max(0, Math.round(at * sr)), r, k, r2, y1 = 0, y, t, end;
    if (!(f > 18) || f > sr * .45 || !g) return;
    d = Math.max(.002, d); r = Math.exp(-6.9 / (d * sr)); k = 2 * r * Math.cos(TAU * f / sr); r2 = r * r; y = g * r * Math.sin(TAU * f / sr);
    end = Math.min(b.length, i + Math.ceil(d * sr * 1.1));
    for (; i < end; i++) { b[i] += y1; t = k * y - r2 * y1; y1 = y; y = t; }
  }
  /* Low thump whose pitch falls from f0 to f1. */
  function thump(c, at, f0, f1, d, g, fall) {
    var sr = c.sr, b = c.b, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(b.length - i0, Math.ceil(d * sr)), p = 0, i, t, k = 5.5 / d, q = 1 / (fall || d * .2), a = .002 * sr;
    for (i = 0; i < n; i++) { t = i / sr; p += (f1 + (f0 - f1) * Math.exp(-t * q)) / sr; b[i0 + i] += Math.sin(p * TAU) * g * Math.min(1, i / a) * Math.exp(-t * k) * (1 - i / n); }
  }
  /* Short breath of noise between lo and hi Hz. a = rise, d = fall, both seconds. */
  function puff(c, at, lo, hi, a, d, g, color) {
    if (g <= 0) return;
    var sr = c.sr, n = D.noise((a + d) * sr, c.rnd, color), i, an = Math.max(1, a * sr), k = 5 / (d * sr), v;
    D.filter(n, sr, 'high', lo, .7); D.filter(n, sr, 'low', hi, .7);
    for (i = 0; i < n.length; i++) { v = i < an ? Math.sin(i / an * Math.PI / 2) : Math.exp(-(i - an) * k); n[i] *= v * v * (i < an ? 1 : 1 / v); }
    D.mix(c.b, n, at * sr, g);
  }
  /* Many tiny ticks, like loose stones or dry leaves. o: {n, len, lo, hi, d, g, uneven (big = a few loud ones), skew (above 1 = early, 0 = swell)} */
  function grains(c, at, o) {
    var i, u, g;
    for (i = 0; i < o.n; i++) {
      u = o.skew === 0 ? (c.rnd() + c.rnd()) / 2 : Math.pow(c.rnd(), o.skew || 1);
      g = Math.pow(c.rnd(), o.uneven === undefined ? 2 : o.uneven) * (o.skew === 0 ? .25 + .75 * hump(u) : 1 - u * .8);
      tone(c, at + u * o.len, o.lo * Math.pow(o.hi / o.lo, c.rnd()), g * o.g * (c.rnd() < .5 ? -1 : 1), o.d * span(c, .5, 1.6));
    }
  }
  /* Hz, ratios of the modes, ring seconds, how much sooner high modes die, contact noise [lo, hi, seconds, level],
     pair = small detune that makes thin things shimmer, bits = [lo, hi, seconds] of the crumbs it breaks into. */
  var MAT = {
    wood: { f: 250, r: [1, 1.71, 2.43, 3.38, 4.21, 5.6, 7.3], d: .12, damp: .8, n: [350, 3200, .016, .55], bits: [700, 4200, .007] },
    hollow: { f: 125, r: [1, 1.52, 2.33, 3.12, 3.9, 5.25, 6.8, 9.1], d: .24, damp: .8, n: [250, 2400, .02, .5], bits: [600, 3600, .008] },
    stone: { f: 780, r: [1, 1.37, 1.83, 2.41, 2.96, 3.7, 4.6, 6.1], d: .05, damp: .45, n: [500, 7000, .022, 1.1], bits: [1300, 6500, .005] },
    metal: { f: 290, r: [1, 1.59, 2.14, 2.3, 2.92, 3.6, 4.06, 5.13, 6.2, 7.9, 9.6, 12.4, 15.3, 19.6, 24.1], d: 1.3, damp: .5, pair: .004, n: [1500, 9000, .008, .5], bits: [2500, 9000, .03] },
    sheet: { f: 128, r: [1, 1.41, 1.87, 2.23, 2.9, 3.35, 4.1, 5.2, 6.6, 8.3, 11.2, 15.1, 19, 25.7, 34, 43], d: .75, damp: .35, pair: .009, n: [900, 7000, .02, .8], bits: [1800, 7500, .03] },
    glass: { f: 1450, r: [1, 1.73, 2.32, 3.1, 4.25, 5.4, 6.63, 8.8], d: .42, damp: .55, pair: .0025, n: [2500, 12000, .006, .6], bits: [3000, 12000, .03] },
    pottery: { f: 610, r: [1, 1.47, 2.09, 2.56, 3.39, 4.5, 6.2, 8.1], d: .13, damp: .5, n: [900, 7000, .012, .8], bits: [1200, 6500, .012] },
    plastic: { f: 520, r: [1, 1.6, 2.7, 3.9, 5.3, 7.4], d: .045, damp: .4, n: [900, 6000, .008, .6], bits: [1500, 6000, .006] },
    ice: { f: 1750, r: [1, 1.52, 1.97, 2.8, 3.6, 4.7, 6.1], d: .11, damp: .5, pair: .003, n: [1800, 10000, .012, .9], bits: [2500, 9500, .01] },
    soft: { f: 82, r: [1, 1.63, 2.4, 3.5], d: .09, damp: .7, n: [120, 900, .035, .9], bits: [300, 1600, .006] },
    dirt: { f: 115, r: [1, 1.7, 2.6, 3.7], d: .06, damp: .6, n: [180, 1500, .035, 1.2], bits: [600, 3200, .004] },
  };
  /* A struck object. o: {size 0 to 1, hard 0 to 1 (what hits it), ring 0 to 1, g, noise} */
  function strike(c, at, m, o) {
    var f0 = m.f * pow2((.5 - o.size) * 3.2), cut = 260 * pow2((o.hard === undefined ? .6 : o.hard) * 6), ring = pow2((o.ring === undefined ? .5 : o.ring) * 4 - 2) * pow2((o.size - .5) * 1.2), g = o.g === undefined ? 1 : o.g, noise = o.noise === undefined ? 1 : o.noise, i, f, a, d, s = pow2((.5 - o.size) * 1.4);
    for (i = 0; i < m.r.length; i++) {
      f = f0 * m.r[i] * near(c, 1, .035); a = g * span(c, .35, 1) * Math.pow(m.r[i], -.35) / (1 + f * f / (cut * cut)); d = m.d * ring * Math.pow(m.r[i], -m.damp) * near(c, 1, .2);
      if (m.pair) { tone(c, at, f, a * .6, d); tone(c, at, f * (1 + m.pair * span(c, .4, 1.4)), a * .5, d * .8); } else tone(c, at, f, a, d);
    }
    if (noise) puff(c, at, m.n[0] * s, Math.min(m.n[1] * s, cut * 2.2), .0006, m.n[2] * (.7 + o.size * .6), g * m.n[3] * noise * (.5 + (o.hard === undefined ? .6 : o.hard)));
  }
  /* Ring a list of modes [[Hz, level, seconds]] with any input. Adds to the sheet. */
  function body(c, at, input, modes) {
    var sr = c.sr, b = c.b, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(input.length + Math.ceil(sr * Math.max.apply(null, modes.map(function (m) { return m[2]; }))), b.length - i0), m0 = input.length;
    modes.forEach(function (m) {
      if (m[0] > sr * .45) return;
      var r = Math.exp(-6.9 / (m[2] * sr)), k = 2 * r * Math.cos(TAU * m[0] / sr), r2 = r * r, g = m[1] * Math.sin(TAU * m[0] / sr), y1 = 0, y2 = 0, y, i;
      for (i = 0; i < n; i++) { y = (i < m0 ? input[i] * g : 0) + k * y1 - r2 * y2; y2 = y1; y1 = y; b[i0 + i] += y; }
    });
  }
  /* Friction that sticks and slips: a train of uneven clicks ringing a body. rate(u) in slips per second, level(u), u from 0 to 1. */
  function rub(c, at, o) {
    var sr = c.sr, n = Math.round(o.len * sr), e = D.buffer(n), i, t = Math.min(o.len * .4, .4 / Math.max(4, o.rate(0))), u, g, w, k;
    while (t < o.len) {
      u = t / o.len; i = Math.floor(t * sr); g = o.level(u) * o.g * (1 - (o.rough || 0) * c.rnd()); w = Math.max(1, sr * .00011 * (o.wide || 1));
      if (c.rnd() > (o.skip || 0)) for (k = 0; k < w * 5 && i + k < n; k++) e[i + k] += Math.exp(-k / w) * (.4 + 1.2 * c.rnd()) * g / Math.sqrt(w);
      t += Math.max(1 / 3000, near(c, 1, o.uneven || .05) / Math.max(4, o.rate(u)));
    }
    D.filter(e, sr, 'high', o.wide > 2 ? 50 : 260, .7);
    body(c, at, e, o.modes);
  }
  /* A creak broken into two or three uneven parts, like a real hinge. */
  function creaks(c, at, kind, o) {
    var k = o.len > .35 ? 2 + (c.rnd() < .5 ? 1 : 0) : 1, i, t = at, l, left = o.len, p = o.pitch, q = {};
    for (i in o) q[i] = o[i];
    for (i = 0; i < k; i++) { l = i === k - 1 ? left : left / (k - i) * span(c, .6, 1.25); q.len = l * (k > 1 ? span(c, .68, .9) : 1); q.pitch = p * span(c, .8, 1.3); q.g = o.g * (i ? span(c, .45, 1) : .9); creak(c, t, kind, q); t += l; left -= l; }
  }
  function hump(u) { return Math.sin(Math.PI * SL.clamp(u, 0, 1)); }
  var CREAK = {
    wood: [[310, .5, .03], [520, .8, .025], [870, 1, .02], [1330, .8, .015], [1900, .6, .01], [2900, .45, .008], [4400, .3, .005]],
    metal: [[640, .5, .09], [1120, .8, .11], [1730, 1, .09], [2480, .8, .07], [3650, .5, .05], [5200, .3, .04]],
    rope: [[190, .7, .02], [340, 1, .016], [610, .8, .012], [1050, .5, .008], [1900, .3, .005]],
    leather: [[260, .6, .02], [470, 1, .014], [900, .9, .01], [1700, .6, .007], [2700, .3, .005]],
  };
  /* Creak with a wandering pitch. o: {len, pitch (slips per second), tension, rough, g, size} */
  function creak(c, at, kind, o) {
    var a = span(c, .55, .9), b = span(c, 1.25, 1.9), z = span(c, .6, 1.1), wob = span(c, 2, 4.5), ph = c.rnd() * 6, k = pow2((.5 - (o.size === undefined ? .5 : o.size)) * 1.6);
    rub(c, at, {
      len: o.len, g: o.g, rough: .25 + o.rough * .7, uneven: .02 + o.rough * .22, skip: o.rough * .25, wide: 1.4 - o.tension * .8,
      rate: function (u) { return o.pitch * (u < .55 ? a + (b - a) * u / .55 : b + (z - b) * (u - .55) / .45) * (1 + .1 * Math.sin(u * wob * 6.3 + ph)); },
      level: function (u) { return Math.pow(hump(Math.pow(u, .8)), .6) * (.65 + .35 * Math.sin(u * wob * 9 + ph)); },
      modes: CREAK[kind].map(function (m) { return [m[0] * k * near(c, 1, .08) * (.8 + o.tension * .4), m[1], m[2] * (.6 + o.tension * .9)]; }),
    });
    if (kind === 'rope') { grains(c, at, { n: Math.round(o.len * 260), len: o.len, lo: 700, hi: 4200, d: .003, g: .45 * o.g, uneven: 4, skew: 0 }); swish(c, at, { len: o.len, lo: 500, hi: 3000, g: .3 * o.g, flick: 40, crisp: .7 }); }
  }
  /* Cloth, paper and leather moving: noise whose level flickers. o: {len, lo, hi, g, flick (per s), crisp, swells} */
  function swish(c, at, o) {
    var sr = c.sr, n = D.noise(o.len * sr, c.rnd, 'pink'), f = D.drift(n.length, sr, o.flick, c.rnd), f2 = D.drift(n.length, sr, o.flick * 4.3, c.rnd), i, u, v, p = 1 + o.crisp * 3;
    D.filter(n, sr, 'high', o.lo, .7); D.filter(n, sr, 'low', o.hi, .7);
    for (i = 0; i < n.length; i++) { u = i / n.length; v = o.level ? o.level(u) : Math.pow(hump(Math.pow(u, .7)), 1.3); n[i] *= v * Math.pow(f[i] * .7 + f2[i] * .3, p) * (1 + p * .5); }
    D.mix(c.b, n, at * sr, o.g);
  }
  /* Moving air. o: {len, lo, hi (Hz at rest and at top speed), g, q, peak (where it is fastest, 0 to 1), flutter} */
  function air(c, at, o) {
    var sr = c.sr, n = D.noise(o.len * sr, c.rnd), fl = D.drift(n.length, sr, 26, c.rnd), i, u, v, pk = o.peak || .55;
    function speed(u) { return u < pk ? Math.pow(Math.sin(u / pk * Math.PI / 2), 1.6) : Math.pow(Math.cos((u - pk) / (1 - pk) * Math.PI / 2), 1.3); }
    D.filter(n, sr, 'band', function (t) { return o.lo * Math.pow(o.hi / o.lo, speed(t / o.len)); }, o.q || 1);
    for (i = 0; i < n.length; i++) { u = i / n.length; v = speed(u); n[i] *= v * v * (1 - (o.flutter || 0) * fl[i]); }
    D.mix(c.b, n, at * sr, o.g * 2);
  }
  /* A water drop bubble: a short tone that rises. */
  function bubble(c, at, f, g, d, rise) {
    var sr = c.sr, i0 = Math.round(at * sr), n = Math.min(c.b.length - i0, Math.ceil(d * sr)), p = 0, i, u;
    for (i = 0; i < n; i++) { u = i / n; p += f * (1 + rise * u) / sr; c.b[i0 + i] += Math.sin(p * TAU) * g * Math.min(1, i / 40) * Math.pow(1 - u, 2.2); }
  }

  /* ---- feet ---- */
  /* thump [Hz, seconds, level], air = noise puffs [lo, hi, rise, fall, level], bits = loose crumbs, hit = struck surface [material, size, ring, level] */
  var GROUND = {
    grass: { name: 'Grass', thump: [92, .07, .42], air: [[700, 3400, .014, .06, .34], [200, 800, .006, .045, .4]], bits: { n: 42, len: .13, lo: 1300, hi: 4800, d: .006, g: .26, uneven: 2.6, skew: 0 } },
    dirt: { name: 'Dirt', thump: [105, .085, .95], air: [[180, 1300, .003, .05, .7]], bits: { n: 32, len: .12, lo: 700, hi: 3200, d: .0045, g: .35, uneven: 3.5, skew: 1.6 } },
    stone: { name: 'Stone', thump: [150, .05, .35], air: [[900, 5200, .001, .018, .55]], hit: ['stone', .42, .25, .5], bits: { n: 9, len: .06, lo: 2000, hi: 6500, d: .003, g: .22, uneven: 2, skew: 1.5 } },
    wood: { name: 'Wood', thump: [112, .1, .5], air: [[500, 3200, .001, .012, .55]], hit: ['hollow', .36, .5, .8], bits: null },
    snow: { name: 'Snow', thump: [90, .07, .28], air: [[500, 2800, .02, .09, .12]], bits: { n: 0 }, crunch: 1 },
    sand: { name: 'Sand', thump: [82, .06, .16], air: [[2300, 8500, .035, .15, .5], [300, 1100, .012, .06, .08]], bits: { n: 150, len: .2, lo: 3000, hi: 9000, d: .0016, g: .16, uneven: 2, skew: 0 } },
    gravel: { name: 'Gravel', thump: [100, .06, .3], air: [[1200, 6000, .006, .06, .16]], bits: { n: 80, len: .17, lo: 1100, hi: 6800, d: .009, g: .62, uneven: 2.4, skew: 1.25 } },
    leaves: { name: 'Leaves', thump: [90, .06, .2], air: [[2200, 9000, .012, .1, .2]], bits: { n: 170, len: .24, lo: 1500, hi: 10500, d: .0028, g: .55, uneven: 4, skew: 1.1 }, crackle: 1 },
    metal: { name: 'Metal', thump: [130, .08, .3], air: [[1500, 6500, .001, .012, .35]], hit: ['sheet', .46, .42, .5], bits: null, rattle: 1 },
    water: { name: 'Shallow water', thump: [110, .06, .25], air: [[320, 2400, .008, .13, .6], [2500, 8000, .03, .18, .1]], bits: null, splash: 1 },
    mud: { name: 'Mud', thump: [78, .1, .7], air: [[160, 900, .012, .08, .5]], bits: null, squelch: 1 },
  };
  var GROUNDS = Object.keys(GROUND).map(function (k) { return [k, GROUND[k].name]; });

  /* One contact with the ground. o: {force, soft, loose, toe} */
  function contact(c, at, kind, o) {
    var G = GROUND[kind], F = o.force, toe = o.toe, hard = 1 - o.soft, i, j, k, t, m, B;
    thump(c, at, near(c, G.thump[0], .08) * (1.9 - o.soft * .4) * (toe ? 1.25 : 1) * pow2(.4 - o.weight * .8), near(c, G.thump[0], .08) * (toe ? 1.2 : 1) * pow2(.4 - o.weight * .8), G.thump[1] * (.8 + o.weight * .6), G.thump[2] * F * (toe ? .5 : 1) * (.35 + o.weight * 1.3));
    G.air.forEach(function (a) { puff(c, at, a[0], a[1] * (1 - o.soft * .35), a[2] * (1 + o.soft) * (toe ? 1.2 : 1), near(c, a[3], .2) * (toe ? 1.3 : 1), a[4] * F * (toe ? .8 : 1) * near(c, 1, .2) * (a[2] < .004 ? .3 + hard : 1)); });
    if (G.hit) strike(c, at, MAT[G.hit[0]], { size: G.hit[1] + (toe ? -.09 : 0) + (o.weight - .5) * .12, hard: .25 + hard * .62, ring: G.hit[2], g: G.hit[3] * F * (toe ? .6 : 1), noise: hard });
    B = G.bits; if (B && B.n) grains(c, at, { n: Math.round(B.n * (.25 + o.loose * 1.5) * (toe ? .8 : 1)), len: B.len * (toe ? 1.25 : 1), lo: B.lo, hi: B.hi * (1 - o.soft * .3), d: B.d, g: B.g * F, uneven: B.uneven, skew: B.skew });
    if (G.crunch) { // packed snow: slips of ice that speed up as the foot sinks, over a bed of tiny ticks
      k = span(c, 62, 90) * (toe ? 1.3 : 1); m = .1 + .05 * o.loose;
      rub(c, at + .004, { len: m, g: 1.5 * F, rough: .85, uneven: .65, skip: .1, wide: .55, rate: function (u) { return k * (1 + u * 2.2); }, level: function (u) { return Math.pow(hump(Math.pow(u, .75)), .8); }, modes: [[520, .3, .01], [980, .55, .009], [1550, .8, .007], [2350, .8, .006], [3500, .7, .005], [5200, .5, .004]] });
      grains(c, at + .004, { n: Math.round(150 * (.3 + o.loose * 1.4)), len: m * 1.25, lo: 1400, hi: 7500, d: .0022, g: .55 * F, uneven: 2, skew: 0 });
    }
    if (G.crackle) for (j = 0, k = 3 + Math.round(o.loose * 9); j < k; j++) { // bigger dry leaves snapping
      t = at + Math.pow(c.rnd(), 1.2) * .2; puff(c, t, 1800, 9000, .0004, span(c, .003, .012), span(c, .2, .75) * F); tone(c, t, span(c, 900, 2600), .12 * F, .012);
    }
    if (G.rattle) for (j = 0; j < 2 + o.loose * 4; j++) strike(c, at + span(c, .012, .09), MAT.sheet, { size: span(c, .22, .34), hard: .8, ring: .15, g: span(c, .03, .13) * F * o.loose * 1.6, noise: .4 });
    if (G.splash) {
      puff(c, at, 180, 1000, .004, .1, .95 * F);
      grains(c, at + .02, { n: Math.round(70 * (.3 + o.loose * 1.4)), len: .3, lo: 1800, hi: 8500, d: .006, g: .2 * F, uneven: 3, skew: 1.4 });
      for (j = 0, k = 9 + Math.round(o.loose * 26); j < k; j++) { t = Math.pow(c.rnd(), 1.5); bubble(c, at + .015 + t * .32, 480 * pow2(c.rnd() * 2.4), span(c, .06, .22) * F * (1 - t * .7), span(c, .008, .026), span(c, .05, .5)); }
    }
    if (G.squelch) {
      for (i = 0, k = toe ? 5 : 3; i < k; i++) { t = at + .02 + i * span(c, .018, .04); bubble(c, t, span(c, 170, 430) * (1 + i * .16), span(c, .16, .32) * F * (1 - i * .12), span(c, .022, .045), toe ? span(c, .5, 1.3) : -span(c, .2, .5)); }
      m = D.noise(.16 * c.sr, c.rnd); D.filter(m, c.sr, 'band', toe ? function (t) { return 320 * pow2(t * 13); } : function (t) { return 1100 * pow2(-t * 11); }, 3.2);
      j = D.drift(m.length, c.sr, 55, c.rnd); for (i = 0; i < m.length; i++) m[i] *= hump(i / m.length) * j[i] * j[i];
      D.mix(c.b, m, (at + .012) * c.sr, 3.6 * F * (.5 + o.loose * .8));
    }
  }
  /* Foot or knee sliding: noise and crumbs that suit the ground. */
  function scuff(c, at, kind, len, g) {
    var B = GROUND[kind].bits, wet = kind === 'water' || kind === 'mud', lo = wet ? 250 : kind === 'wood' ? 500 : 1100, hi = wet ? 2600 : kind === 'dirt' ? 3200 : kind === 'wood' ? 3500 : 6500;
    swish(c, at, { len: len, lo: lo, hi: hi, g: g * .8, flick: 45, crisp: .3 });
    grains(c, at, { n: Math.round(len * 420), len: len, lo: lo * 1.2, hi: hi * 1.2, d: B && B.n ? B.d : .003, g: g * .28, uneven: 3, skew: 0 });
    if (kind === 'metal') { var n = D.noise(len * c.sr, c.rnd); for (var i = 0; i < n.length; i++) n[i] *= hump(i / n.length) * .06 * g; body(c, at, n, [[310, .6, .2], [720, .8, .2], [1340, 1, .15], [2210, .7, .1], [3700, .5, .1]]); }
  }
  function gear(c, at, len, g) {
    if (g <= 0) return;
    swish(c, at, { len: len, lo: 500, hi: 4200, g: g * .3, flick: 22, crisp: .5 });
    for (var i = 0; i < 1 + g * 8; i++) strike(c, at + c.rnd() * len, MAT.metal, { size: span(c, -.35, -.1), hard: .95, ring: .02, g: g * span(c, .04, .13), noise: .3 });
  }

  maker({
    id: 'footstep', name: 'Footstep', group: 'Footsteps', tip: 'One step, heel then toe, on eleven kinds of ground',
    loud: function (s) { return .45 + s.weight * .45; },
    settings: {
      ground: pick('Ground', 'What the foot lands on', 'grass', GROUNDS, 'Ground'),
      loose: pct('Loose bits', 'More crunch, crumbs or splash', .5, 'Ground'),
      weight: pct('Weight', 'Light child or heavy giant', .45, 'Foot'),
      soft: pct('Softness', 'Hard boot or bare foot', .35, 'Foot'),
      pace: num('Heel to toe', 'Time between the heel and the toe', .12, .03, .35, .01, 's', 'Foot'),
      toe: pct('Toe push', 'How strongly the toe pushes off', .6, 'Foot'),
      scrape: pct('Scrape', 'Foot drags across the ground', .08, 'Extras'),
      gear: pct('Gear', 'Cloth and buckles moving with the step', 0, 'Extras'),
    },
    make: function (s, x) {
      var G = GROUND[s.ground], c = sheet(x, s.pace * 1.2 + (s.ground === 'metal' ? .75 : s.ground === 'water' ? .5 : .36) + s.scrape * .15), pace = near(c, s.pace, .18), o = { force: near(c, 1, .12), soft: s.soft, loose: s.loose, weight: s.weight };
      contact(c, .006, s.ground, o);
      if (!G.hit) swish(c, .02, { len: pace + .08, lo: 700, hi: 4200, g: .1 + s.loose * .12, flick: 40, crisp: .3 });
      if (s.toe > 0) { o.toe = true; o.force = near(c, .35 + s.toe * .75, .15); contact(c, .006 + pace, s.ground, o); }
      if (s.scrape > 0) scuff(c, .006 + pace * span(c, .2, .5), s.ground, .1 + s.scrape * .28, s.scrape * near(c, 1, .2) * 1.5);
      gear(c, .01, c.b.length / c.sr * .7, s.gear);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.09, s.soft), .7);
      return c.b;
    },
  });

  maker({
    id: 'landing', name: 'Landing', group: 'Movement', tip: 'Both feet hitting the ground after a jump',
    loud: function (s) { return .65 + s.height * .5; },
    settings: {
      ground: pick('Ground', 'What you land on', 'dirt', GROUNDS, 'Ground'),
      loose: pct('Loose bits', 'How much gets kicked up', .6, 'Ground'),
      height: pct('Height', 'Small hop or a long fall', .5, 'Fall'),
      weight: pct('Weight', 'Light body or a heavy one', .55, 'Fall'),
      soft: pct('Softness', 'Hard boots or bare feet', .35, 'Fall'),
      gap: num('Foot gap', 'Time between the two feet', .035, 0, .15, .005, 's', 'Fall'),
      slide: pct('Slide', 'Feet skid after landing', .15, 'Extras'),
      gear: pct('Gear', 'Clothes and bags settling', .25, 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, .55 + s.height * .5 + s.slide * .3 + (s.ground === 'metal' ? .5 : 0)), F = .8 + s.height * .7, o = { force: F, soft: s.soft, loose: SL.clamp(s.loose * (.8 + s.height * .5), 0, 1), weight: SL.clamp(s.weight + s.height * .3, 0, 1) }, g = near(c, s.gap, .2);
      contact(c, .006, s.ground, o); o.force = F * near(c, .8, .15); contact(c, .006 + g, s.ground, o); o.toe = true; o.force = F * .5; contact(c, .03 + g, s.ground, o);
      thump(c, .008, 130 - s.weight * 40, 62 - s.weight * 24, .16 + s.height * .22, (.3 + s.weight * .8) * (.4 + s.height * .9), .03);
      if (s.height > .3 && !GROUND[s.ground].hit) grains(c, .1, { n: Math.round(s.height * s.loose * 90), len: .35, lo: 900, hi: s.ground === 'mud' ? 1800 : 6000, d: .004, g: .14, uneven: 3, skew: 1.3 });
      if (s.slide > 0) scuff(c, .04 + g, s.ground, .15 + s.slide * .4, s.slide * 1.5);
      gear(c, .03, .3 + s.height * .2, s.gear);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.12, s.soft), .7);
      return c.b;
    },
  });

  /* ---- hits and breaks ---- */
  var MATS = [['wood', 'Solid wood'], ['hollow', 'Hollow wood'], ['stone', 'Stone'], ['metal', 'Solid metal'], ['sheet', 'Thin metal'], ['glass', 'Glass'], ['pottery', 'Pottery'], ['ice', 'Ice'], ['plastic', 'Plastic'], ['dirt', 'Earth'], ['soft', 'Soft']];
  maker({
    id: 'struck', name: 'Hit', group: 'Impacts', tip: 'Something hits an object of wood, stone, metal, glass or clay', loud: function (s) { return .7 + s.force * .4; },
    settings: {
      material: pick('Material', 'What gets hit', 'wood', MATS, 'Object'),
      size: pct('Size', 'Small and high or big and deep', .5, 'Object'),
      ring: pct('Ring', 'Dead knock or a long ring', .5, 'Object'),
      hard: pct('Hardness', 'Hit with a soft glove or a steel hammer', .65, 'Hit'),
      force: pct('Force', 'Light tap or a hard blow', .6, 'Hit'),
      thud: pct('Thud', 'Low weight under the hit', .3, 'Hit'),
      bounces: num('Bounces', 'Extra knocks after the first', 0, 0, 8, 1, 'x', 'After'),
      gap: num('Bounce gap', 'Time to the first bounce, when there are bounces', .16, .03, .5, .01, 's', 'After'),
      crumbs: pct('Crumbs', 'Small bits falling off', .15, 'After'),
    },
    make: function (s, x) {
      var m = MAT[s.material], ring = Math.min(3.2, m.d * pow2(s.ring * 4 - 2) * pow2((s.size - .5) * 1.2) * 1.05), i, t = .004, g = 1, gap = s.gap, tail = 0;
      for (i = 0; i < s.bounces; i++) tail += s.gap * Math.pow(.72, i);
      var c = sheet(x, Math.max(.2, ring + tail + .06, s.crumbs * .5));
      for (i = 0; i <= s.bounces; i++) { strike(c, t, m, { size: s.size, hard: s.hard * (.75 + .25 * g), ring: s.ring, g: g * near(c, 1, .1), noise: .4 + s.force }); if (s.thud > 0) thump(c, t, 190 - s.size * 70, 85 - s.size * 40, .07 + s.size * .16, s.thud * 1.3 * g, .02); t += gap * near(c, 1, .08); gap *= .72; g *= .58; }
      if (s.force > .6) puff(c, .004, 300, 9000 * (.3 + s.hard * .7), .0005, .012 + s.force * .02, (s.force - .6) * 2);
      if (s.crumbs > 0) grains(c, .02, { n: Math.round(s.crumbs * 60), len: .12 + s.crumbs * .3, lo: m.bits[0], hi: m.bits[1], d: m.bits[2], g: .3 * s.crumbs, uneven: 3, skew: 1.6 });
      return c.b;
    },
  });

  /* An object coming apart. Shared by Break and Block. */
  function breakUp(c, at, key, o) {
    var m = MAT[key], i, u, t, g;
    puff(c, at, m.n[0] * .6, m.n[1] * 1.2, .0005, .012 + o.crack * .05, .5 + o.crack);
    for (i = 0; i < 2 + o.crack * 4; i++) strike(c, at + (i ? c.rnd() * .035 : 0), m, { size: o.size + span(c, -.12, .06), hard: .85, ring: .3, g: (i ? .45 : .9) * (.4 + o.crack * .6), noise: .8 });
    for (i = 0; i < o.pieces; i++) {
      u = Math.pow(c.rnd(), 1.7); t = at + .015 + u * o.spread; g = (1 - u * .75) * span(c, .12, .55);
      strike(c, t, m, { size: o.size - span(c, .12, .55), hard: span(c, .55, .95), ring: o.ring * span(c, .5, 1), g: g, noise: .5 });
      if (c.rnd() < .45) strike(c, t + span(c, .04, .11), m, { size: o.size - span(c, .3, .55), hard: .8, ring: o.ring * .7, g: g * .4, noise: .4 });
    }
    if (o.dust > 0) { grains(c, at, { n: Math.round(o.dust * 240 * (.4 + o.spread)), len: o.spread * 1.05 + .08, lo: m.bits[0], hi: m.bits[1], d: m.bits[2], g: .2 + o.dust * .3, uneven: 2.2, skew: 1.5 }); puff(c, at + .01, m.bits[0] * .5, m.bits[1], .01, .1 + o.spread * .5, o.dust * .45); }
    if (o.low > 0) thump(c, at, 165 - o.size * 50, 72 - o.size * 30, .13 + o.size * .2, o.low * 1.5, .03);
  }
  maker({
    id: 'shatter', name: 'Break apart', group: 'Impacts', tip: 'Glass, crates, pots and rocks smashing into pieces', loud: function (s) { return .85 + s.low * .3; },
    settings: {
      material: pick('Material', 'What gets smashed', 'glass', MATS.slice(0, 9), 'Object'),
      size: pct('Size', 'Small cup or a huge window', .5, 'Object'),
      ring: pct('Ring', 'Dull pieces or bright, singing ones', .45, 'Object'),
      crack: pct('First crack', 'How sharp the first smash is', .7, 'Break'),
      low: pct('Weight', 'Deep thump under the smash', .3, 'Break'),
      splinter: pct('Splinter', 'Long tearing crack, as in wood', 0, 'Break'),
      pieces: num('Pieces', 'How many bits fall', 24, 0, 70, 1, 'x', 'Pieces'),
      spread: num('Fall time', 'How long the bits keep falling', .6, .05, 2, .05, 's', 'Pieces'),
      dust: pct('Dust', 'Fine crumbs and powder', .4, 'Pieces'),
    },
    make: function (s, x) {
      var c = sheet(x, s.spread + .35 + (s.material === 'metal' || s.material === 'sheet' ? .5 : 0));
      breakUp(c, .004, s.material, { size: s.size, crack: s.crack, pieces: s.pieces, spread: s.spread, ring: s.ring, dust: s.dust, low: s.low });
      if (s.splinter > 0) rub(c, .004, { len: .08 + s.splinter * .25, g: s.splinter, rough: .95, uneven: .85, skip: .1, rate: function (u) { return 330 - u * 250; }, level: function (u) { return Math.pow(1 - u, .8); }, modes: [[340, .7, .03], [620, 1, .025], [1150, .9, .016], [2100, .8, .01], [3700, .5, .006]] });
      return c.b;
    },
  });

  /* Blocks: hit is one tap while mining, place sets it down, break pops it out. */
  var BLOCK = { stone: 'Stone', wood: 'Wood', dirt: 'Dirt', grass: 'Grass', sand: 'Sand', gravel: 'Gravel', snow: 'Snow', leaves: 'Leaves', glass: 'Glass', metal: 'Metal', wool: 'Wool', clay: 'Clay', crystal: 'Crystal' };
  var HARDBLOCK = { stone: 'stone', wood: 'wood', glass: 'glass', metal: 'metal', clay: 'pottery', crystal: 'glass' };
  function blockTouch(c, at, kind, g, size, soft) {
    var h = HARDBLOCK[kind], f = pow2((.5 - size) * 1.6);
    if (h) {
      strike(c, at, MAT[h], { size: size + (kind === 'wood' ? .08 : kind === 'crystal' ? .12 : kind === 'glass' ? .2 : 0), hard: kind === 'clay' ? .4 : .75 - soft * .5, ring: kind === 'crystal' ? .75 : kind === 'metal' ? .05 : kind === 'glass' ? .08 : .3, g: g * .8, noise: 1 });
      if (kind === 'crystal') tone(c, at, 2100 * f * near(c, 1, .06), g * .3, .5);
    } else if (kind === 'wool') { puff(c, at, 180 * f, 1500 * f, .006, .07, g * 1.1); swish(c, at, { len: .13, lo: 700, hi: 3500, g: g * .4, flick: 40, crisp: .2 }); }
    else contact(c, at, kind, { force: g * .95, soft: .15 + soft * .5, loose: .55, weight: .3 + size * .3 });
  }
  maker({
    id: 'block', name: 'Building block', group: 'Impacts', tip: 'Tapping, placing or breaking a block in a building game', loud: .75,
    settings: {
      material: pick('Material', 'What the block is made of', 'stone', Object.keys(BLOCK).map(function (k) { return [k, BLOCK[k]]; }), 'Block'),
      action: pick('Action', 'Tap it, place it or break it', 'place', [['hit', 'Tap'], ['place', 'Place'], ['break', 'Break']], 'Block'),
      size: pct('Size', 'Pebble high or boulder deep', .5, 'Block'),
      weight: pct('Weight', 'Deep thump under the block', .5, 'Feel'),
      soft: pct('Softness', 'Crisp click or a muffled pat', .25, 'Feel'),
      crumbs: pct('Crumbs', 'Bits that scatter afterwards', .5, 'Feel'),
      pop: pct('Pop', 'A small playful pop on top', .2, 'Feel'),
    },
    make: function (s, x) {
      var big = s.action === 'break', c = sheet(x, (big ? .5 : .28) + (s.material === 'crystal' ? .35 : 0) + (big ? s.crumbs * .25 : 0)), key = HARDBLOCK[s.material], i, t;
      if (s.action === 'hit') { blockTouch(c, .004, s.material, .8, s.size - .08, s.soft); thump(c, .004, 170, 95, .06, s.weight * .5, .015); }
      else if (s.action === 'place') { // the block meets the ground, then settles
        blockTouch(c, .004, s.material, 1, s.size, s.soft); blockTouch(c, .004 + near(c, .032, .25), s.material, .42, s.size - .1, s.soft);
        thump(c, .004, 270 - s.size * 100, 125 - s.size * 50, .08 + s.size * .06, s.weight * 1.4, .018);
        if (s.crumbs > 0) { t = key ? { lo: MAT[key].bits[0], hi: MAT[key].bits[1], d: MAT[key].bits[2] } : GROUND[s.material] && GROUND[s.material].bits || {}; grains(c, .03, { n: Math.round(s.crumbs * 45), len: .06 + s.crumbs * .16, lo: t.lo || 900, hi: t.hi || 5000, d: t.d || .003, g: s.crumbs * .4, uneven: 3, skew: 1.6 }); }
      } else {
        if (key) breakUp(c, .004, key, { size: s.size + .05, crack: .55, pieces: Math.round(4 + s.crumbs * 12), spread: .16 + s.crumbs * .22, ring: s.material === 'crystal' ? .6 : .18, dust: s.crumbs, low: s.weight * .8 });
        for (i = 0, t = .004; i < 3; i++) { blockTouch(c, t, s.material, .9 - i * .25, s.size - i * .07, s.soft); t += span(c, .035, .06); }
        if (!key) { thump(c, .004, 180, 75, .13, s.weight, .025); var m = GROUND[s.material]; if (m && m.bits && m.bits.n) grains(c, .05, { n: Math.round(s.crumbs * 110), len: .3, lo: m.bits.lo, hi: m.bits.hi, d: m.bits.d, g: m.bits.g * .7, uneven: 2.8, skew: 1.3 }); }
      }
      if (s.pop > 0) thump(c, .003, 300, big ? 780 : 560, .055, s.pop * 1.3, .02);
      if (s.soft > .02) D.filter(c.b, c.sr, 'low', 17000 * Math.pow(.1, s.soft), .7);
      return c.b;
    },
  });

  maker({
    id: 'thud', name: 'Punch and thud', group: 'Impacts', tip: 'Punches, body falls and heavy soft drops', loud: function (s) { return .8 + s.weight * .4; },
    settings: {
      weight: pct('Weight', 'Light jab or a giant fist', .5, 'Body'),
      depth: pct('Depth', 'How low the thud goes', .5, 'Body'),
      length: num('Length', 'Tight hit or a long boom', .16, .05, .6, .01, 's', 'Body'),
      slap: pct('Slap', 'Sharp smack on top', .5, 'Surface'),
      cloth: pct('Cloth', 'Fabric moving with the hit', .3, 'Surface'),
      crunch: pct('Crunch', 'Gritty crackle inside the hit', .1, 'Surface'),
      swing: pct('Swing', 'Air rushing before the hit', 0, 'Timing'),
      bounce: pct('Bounce', 'A second, softer drop', 0, 'Timing'),
      punch: pct('Punchiness', 'Pushes it harder, like in an action film', .3, 'Surface'),
    },
    make: function (s, x) {
      var pre = s.swing > 0 ? .11 + s.swing * .08 : .005, bt = pre + .13 + s.length * .6, c = sheet(x, pre + s.length + .12 + (s.bounce > 0 ? .2 + s.length * .6 : 0)), f = 120 * pow2(-s.depth * 1.3);
      function hit(at, g) {
        thump(c, at, f * 3.1, f, s.length, g * (.6 + s.weight * .7), .012 + s.length * .06); puff(c, at, 90, 700, .002, .03 + s.weight * .05, g * (.5 + s.weight * .5));
        puff(c, at, 700, 2600 + s.slap * 4500, .0007, .012 + s.slap * .02, g * s.slap * 1.1); puff(c, at + .006, 1300, 4200, .0006, .012, g * s.slap * .5);
        if (s.crunch > 0) grains(c, at, { n: Math.round(s.crunch * 60), len: .07, lo: 700, hi: 4200, d: .005, g: g * .5, uneven: 2, skew: 1.3 });
        if (s.cloth > 0) swish(c, at + .004, { len: .12 + s.length * .5, lo: 500, hi: 3600, g: g * s.cloth * .6, flick: 34, crisp: .5, level: function (u) { return Math.pow(1 - u, 2); } });
      }
      if (s.swing > 0) air(c, 0, { len: pre + .03, lo: 250, hi: 1500, g: s.swing * .5, q: 1.1, peak: .8 });
      hit(pre, 1); if (s.bounce > 0) hit(bt, s.bounce * .55);
      if (s.punch > 0) D.drive(c.b, s.punch * .28);
      return c.b;
    },
  });

  /* ---- doors, creaks and small mechanisms ---- */
  maker({
    id: 'creak', name: 'Creak', group: 'Doors and objects', tip: 'Old wood, rusty hinges, tight rope or leather under strain', loud: .6,
    settings: {
      kind: pick('Made of', 'What is being bent or turned', 'wood', [['wood', 'Wood'], ['metal', 'Rusty metal'], ['rope', 'Rope'], ['leather', 'Leather']], 'Object'),
      size: pct('Size', 'Small lid or a huge gate', .5, 'Object'),
      length: num('Length', 'How long it creaks', 1.1, .15, 4, .05, 's', 'Movement'),
      speed: num('Creak speed', 'Slow ticking or a squeal', 85, 8, 700, 1, 'per s', 'Movement'),
      parts: num('Creaks', 'How many separate creaks', 1, 1, 6, 1, 'x', 'Movement'),
      tension: pct('Tension', 'Loose and dull or tight and singing', .5, 'Feel'),
      rough: pct('Roughness', 'Smooth squeak or broken crackle', .4, 'Feel'),
      groan: pct('Groan', 'Deep strain under the creak', .2, 'Feel'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .12), i, t = .01, one = s.length / s.parts, l;
      for (i = 0; i < s.parts; i++) {
        l = one * (s.parts > 1 ? span(c, .55, .9) : 1);
        creak(c, t, s.kind, { len: l, pitch: s.speed * (s.parts > 1 ? span(c, .75, 1.35) : near(c, 1, .08)), tension: s.tension, rough: s.rough, g: span(c, .7, 1), size: s.size });
        if (s.groan > 0) rub(c, t, { len: l, g: s.groan * 1.6, rough: .5, uneven: .3, wide: 4, rate: function (u) { return 26 + s.speed * .12 + 12 * hump(u); }, level: hump, modes: [[95, 1, .06], [170, .9, .05], [280, .6, .04]].map(function (m) { return [m[0] * pow2(.6 - s.size * 1.2), m[1], m[2]]; }) });
        t += one;
      }
      return c.b;
    },
  });

  /* Heavy stone sliding on stone. */
  function grind(c, at, len, g, size) {
    var sr = c.sr, n = D.noise(len * sr, c.rnd, 'brown'), f = D.drift(n.length, sr, 24, c.rnd), i, lo = 330 * pow2(.5 - size);
    D.filter(n, sr, 'low', lo * 3, .7); for (i = 0; i < n.length; i++) n[i] *= Math.pow(hump(i / n.length), .4) * (.25 + f[i] * f[i] * 1.4);
    body(c, at, n, [[lo * .5, .012 * g, .04], [lo * .9, .016 * g, .035], [lo * 1.7, .02 * g, .02]]); D.mix(c.b, n, at * sr, g * .16);
    rub(c, at, { len: len, g: g * .9, rough: .9, uneven: .6, rate: function () { return 75; }, level: function (u) { return Math.pow(hump(u), .4); }, modes: [[lo * 1.4, .8, .02], [lo * 2.7, .7, .014], [lo * 5.1, .4, .008]] });
    grains(c, at, { n: Math.round(len * 210), len: len, lo: 900, hi: 5200, d: .004, g: g * .32, uneven: 3 });
  }
  function latch(c, at, g, size) {
    strike(c, at, MAT.metal, { size: size - .22, hard: .9, ring: -.32, g: g * .5, noise: 1 }); strike(c, at + near(c, .028, .3), MAT.metal, { size: size - .1, hard: .75, ring: -.35, g: g * .65, noise: 1 });
    thump(c, at + .028, 260, 150, .05, g * .35, .02);
  }
  maker({
    id: 'door', name: 'Door and lid', group: 'Doors and objects', tip: 'Doors, gates, cupboards and chests opening or shutting', loud: function (s) { return .6 + (s.action === 'close' ? s.slam * .45 : .1) + s.size * .15; },
    settings: {
      action: pick('Action', 'Open it or shut it', 'open', [['open', 'Open'], ['close', 'Shut']], 'Door'),
      material: pick('Material', 'What the door is made of', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['stone', 'Stone']], 'Door'),
      size: pct('Size', 'Small box lid or castle gate', .5, 'Door'),
      time: num('Swing time', 'How long the door moves', .8, .1, 3, .05, 's', 'Movement'),
      creak: pct('Creak', 'How much the hinges complain', .5, 'Movement'),
      pitch: num('Creak speed', 'Low groan or high squeak', 90, 15, 500, 1, 'per s', 'Movement'),
      slam: pct('Slam', 'How hard it stops', .35, 'Ends'),
      latch: pct('Latch', 'Click of the handle or lock', .6, 'Ends'),
      rattle: pct('Rattle', 'Loose parts shaking at the end', .25, 'Ends'),
    },
    make: function (s, x) {
      var open = s.action === 'open', t0 = open && s.latch > 0 ? .11 : .01, end = t0 + s.time, tail = .3 + s.size * .35 + s.slam * .3 + (s.material === 'metal' ? .7 : 0), c = sheet(x, end + tail), m = MAT[s.material === 'wood' ? 'hollow' : s.material === 'metal' ? 'sheet' : 'stone'], i, g = (open ? .6 : 1.1) * (.15 + s.slam * 1.2), big = s.size, sz = .3 + big * .45;
      if (open && s.latch > 0) latch(c, .008, s.latch, .3 + big * .4);
      if (s.material === 'stone') grind(c, t0, s.time, .12 + s.creak * .3, big);
      else if (s.creak > 0) creaks(c, t0, s.material === 'metal' ? 'metal' : 'wood', { len: s.time * (open ? .97 : .92), pitch: near(c, s.pitch, .1) * pow2(.5 - big), tension: .45 + s.creak * .3, rough: .4, g: s.creak * (.25 + s.creak * .35), size: big });
      air(c, t0, { len: s.time + .02, lo: 120, hi: 500 + s.slam * 500, g: .05 + s.slam * (open ? .06 : .14), q: .8, peak: open ? .45 : .85 });
      strike(c, end, m, { size: s.material === 'stone' ? sz + .35 : sz, hard: .35 + s.slam * .3, ring: s.material === 'metal' ? .35 : .35 + big * .15, g: g, noise: 1 });
      strike(c, end + near(c, .014, .4), m, { size: sz - .12, hard: .5, ring: .3, g: g * .5, noise: .7 });
      thump(c, end, 150 - big * 60, 78 - big * 40, .1 + big * .28, g * (.7 + big * .7), .025); puff(c, end, 100, 900, .001, .05 + big * .08, g * .6);
      if (s.rattle > 0) for (i = 0; i < 2 + s.rattle * 9; i++) strike(c, end + .02 + Math.pow(c.rnd(), 1.5) * (.08 + s.rattle * .22), MAT[s.material === 'wood' ? (i % 2 ? 'wood' : 'metal') : s.material], { size: span(c, .02, .3), hard: .7, ring: -.2, g: g * span(c, .05, .3) * s.rattle, noise: .8 });
      if (!open && s.latch > 0) latch(c, end + .035, s.latch * (.4 + g * .5), .3 + big * .4);
      return c.b;
    },
  });

  maker({
    id: 'clicks', name: 'Clicks and latches', group: 'Doors and objects', tip: 'Locks, levers, switches, keys and other small mechanisms', loud: function (s) { return .5 + s.size * .4; },
    settings: {
      clicks: num('Clicks', 'How many clicks', 3, 1, 12, 1, 'x', 'Timing'),
      gap: num('Gap', 'Time between clicks', .08, .01, .5, .005, 's', 'Timing'),
      hurry: pct('Hurry', 'Even clicks, or closer and closer', .2, 'Timing'),
      size: pct('Size', 'Tiny switch or a big iron lever', .35, 'Parts'),
      metal: pct('Metal', 'From plastic and wood to steel', .7, 'Parts'),
      ring: pct('Ring', 'Dead click or a short ping', .2, 'Parts'),
      slide: pct('Slide', 'Parts scraping between clicks', .2, 'Extras'),
      spring: pct('Spring', 'A twangy spring inside', .1, 'Extras'),
      thunk: pct('End thunk', 'Solid stop on the last click', .4, 'Extras'),
    },
    make: function (s, x) {
      var times = [.004], g = s.gap, i, c, last, ms = [];
      for (i = 1; i < s.clicks; i++) { times.push(times[i - 1] + g * (1 + (x.rnd() * 2 - 1) * .1)); g = Math.max(.008, g * (1 - s.hurry * .3)); }
      last = times[times.length - 1]; c = sheet(x, last + .14 + s.size * .15 + s.ring * .35 + s.spring * .35);
      times.forEach(function (t, k) {
        var end = k === times.length - 1 && times.length > 1, a = (end ? 1 : span(c, .5, .8)), sz = s.size * .6 - .12 + span(c, -.06, .06) + (end ? .08 : 0);
        if (s.metal > 0) strike(c, t, MAT.metal, { size: sz, hard: .92, ring: -.45 + s.ring * .8, g: a * s.metal * .8, noise: 1.4 });
        if (s.metal < 1) strike(c, t, MAT[s.size > .55 ? 'wood' : 'plastic'], { size: sz + .15, hard: .8, ring: .3 + s.ring * .3, g: a * (1 - s.metal), noise: 1 });
        puff(c, t, 1800 - s.size * 1200, 11000 - s.size * 5000, .0003, .004 + s.size * .008, a * .5);
      });
      if (s.thunk > 0) { thump(c, last, 330 - s.size * 180, 170 - s.size * 100, .05 + s.size * .12, s.thunk * 1.1, .015); puff(c, last, 200, 1500, .0008, .02 + s.size * .03, s.thunk * .8); }
      if (s.slide > 0 && times.length > 1) { i = D.noise((last - .004) * c.sr, c.rnd); D.filter(i, c.sr, 'band', 2600 - s.size * 1500, .8); for (g = 0; g < i.length; g++) i[g] *= hump(g / i.length); D.mix(c.b, i, .004 * c.sr, s.slide * .45); body(c, .004, i, [[900 - s.size * 500, s.slide * .06, .03], [2300 - s.size * 1100, s.slide * .06, .03], [4100 - s.size * 1500, s.slide * .05, .02]]); }
      if (s.spring > 0) for (i = 1; i < 7; i++) tone(c, last + .002, near(c, (230 - s.size * 110) * (i + i * i * .045), .01), s.spring * .28 / Math.sqrt(i), .4 / Math.sqrt(i));
      return c.b;
    },
  });

  maker({
    id: 'clock', name: 'Clock', group: 'Machines', tip: 'A clock that keeps ticking, tick then tock', loop: true, seamless: true, loud: .4,
    settings: {
      speed: num('Ticks', 'How fast it ticks', 2, 1, 6, .5, 'per s', 'Time'),
      size: pct('Size', 'Wrist watch or a tall wall clock', .5, 'Clock'),
      wood: pct('Wooden case', 'Warm knock of a wooden box', .5, 'Clock'),
      tock: pct('Tick and tock', 'How different the two ticks are', .5, 'Clock'),
      ring: pct('Ring', 'A thin metal ping after each tick', .15, 'Clock'),
      uneven: pct('Old and uneven', 'Ticks wander like a tired clock', .05, 'Time'),
    },
    make: function (s, x) {
      var n = s.speed * 8, c = sheet(x, 8), one = { sr: x.sr, rnd: x.rnd }, i, odd, f = pow2((.5 - s.size) * 1.8), t;
      for (i = 0; i < n; i++) {
        odd = i % 2 ? 1 - s.tock * .4 : 1; one.b = D.buffer(.32 * x.sr); t = .004;
        strike(one, t, MAT.metal, { size: .12 + s.size * .2 + (i % 2 ? s.tock * .16 : 0), hard: .95, ring: -.6 + s.ring, g: .3, noise: 1.6 });
        puff(one, t, 1800 * f, 9000, .0003, .005, .5); puff(one, t + .011 * odd, 1500 * f * odd, 7000, .0003, .004, .28);
        if (s.wood > 0) { strike(one, t, MAT.wood, { size: .22 + s.size * .4 + (i % 2 ? s.tock * .3 : 0), hard: .7, ring: .35, g: s.wood * .7, noise: .3 }); thump(one, t, 210 * f * odd, 150 * f * odd, .07, s.wood * s.size * .6, .02); }
        D.mix(c.b, one.b, (i / s.speed + (x.rnd() - .5) * s.uneven * .25 / s.speed) * x.sr, i % 2 ? 1 - s.tock * .25 : 1, true);
      }
      return c.b;
    },
  });

  /* ---- small things: coins, chains, cutlery, dice ---- */
  maker({
    id: 'pieces', name: 'Small pieces', group: 'Doors and objects', tip: 'Coins, chains, keys, cutlery and dice falling or jingling', loud: .65,
    settings: {
      material: pick('Material', 'What the pieces are made of', 'metal', [['metal', 'Metal'], ['glass', 'Glass'], ['pottery', 'Pottery'], ['wood', 'Wood'], ['stone', 'Stone'], ['plastic', 'Plastic']], 'Pieces'),
      count: num('Pieces', 'How many there are', 5, 1, 40, 1, 'x', 'Pieces'),
      size: pct('Size', 'Tiny coin or a big link', .3, 'Pieces'),
      ring: pct('Ring', 'Dull clink or a clear ping', .5, 'Pieces'),
      spread: num('Spread', 'Time between the first and the last', .35, 0, 3, .05, 's', 'Movement'),
      bounce: pct('Bounce', 'How long each one keeps bouncing', .5, 'Movement'),
      spin: pct('Spin', 'A coin spinning down faster and faster', 0, 'Movement'),
      table: pct('Table', 'Wooden knock under each landing', .4, 'Surface'),
      drag: pct('Drag', 'Pieces sliding along the surface', 0, 'Surface'),
    },
    make: function (s, x) {
      var ring = Math.min(1.2, MAT[s.material].d * pow2(s.ring * 4 - 2) * .6), spin = s.spin > 0 ? .5 + s.spin * .7 : 0, c = sheet(x, .15 + s.spread + s.bounce * .75 + Math.max(ring, .15) + spin), m = MAT[s.material], i, k, t, g, gap, sz, f;
      for (i = 0; i < s.count; i++) {
        t = .004 + (i ? s.spread * (s.bounce > .2 ? Math.pow(c.rnd(), 1.2) : (i + c.rnd() * .9) / s.count) : 0); g = i ? span(c, .3, 1) : 1; gap = (.05 + s.bounce * .15) * span(c, .7, 1.2); sz = s.size * 1.1 - .75 + span(c, -.09, .09) + (s.material === 'metal' ? 0 : .55);
        for (k = 0; k < 1 + s.bounce * 9 && g > .03; k++) {
          strike(c, t, m, { size: sz, hard: .93, ring: s.ring - .1 + span(c, -.1, .1), g: g * .55, noise: .7 });
          if (s.table > 0) { strike(c, t, MAT.wood, { size: .42 + s.size * .2, hard: .55, ring: .3, g: g * s.table * .6, noise: .6 }); }
          t += gap; gap *= .5 + s.bounce * .24; g *= .42 + s.bounce * .28;
        }
      }
      if (spin) { // flat coin wobbling: the taps speed up and fade, the ring climbs
        t = .1 + s.spread * .5 + s.bounce * .2; gap = .085; f = m.f * pow2((1.25 - s.size * 1.1 - (s.material === 'metal' ? 0 : .55)) * 3.2) * .8; k = 1 - .088 / spin;
        while (gap > .004) { g = .3 + .35 * gap / .085; tone(c, t, near(c, f, .01), g * .4, .06); tone(c, t, near(c, f * 1.62, .01), g * .3, .04); puff(c, t, 2500, 9000, .0004, .004, g * .4); if (s.table) thump(c, t, 420, 260, .02, g * s.table * .5, .01); t += gap; gap *= k; }
      }
      if (s.drag > 0) { k = D.noise((s.spread + .15) * c.sr, c.rnd); f = D.drift(k.length, c.sr, 30, c.rnd); for (i = 0; i < k.length; i++) k[i] *= hump(i / k.length) * f[i] * f[i] * .12; body(c, .01, k, [[700, s.drag * .5, .02], [1900, s.drag * .7, .05], [3300, s.drag * .8, .05], [5200, s.drag * .7, .04], [7600, s.drag * .5, .03]]); }
      return c.b;
    },
  });

  /* ---- cloth, paper, zips ---- */
  var SHEETS = { cloth: [350, 3800, 24, .25], silk: [1200, 7500, 16, .1], leather: [220, 2400, 20, .5], paper: [900, 9000, 55, .9], bag: [500, 5000, 30, .5], foliage: [1800, 9500, 60, .8] };
  maker({
    id: 'rustle', name: 'Cloth and paper', group: 'Movement', tip: 'Clothes, capes, pages and bags moving', loud: .5,
    settings: {
      kind: pick('Material', 'What is moving', 'cloth', [['cloth', 'Cloth'], ['silk', 'Silk'], ['leather', 'Leather'], ['paper', 'Paper'], ['bag', 'Canvas bag'], ['foliage', 'Leafy twig']], 'Material'),
      thick: pct('Thickness', 'Thin and bright or thick and dull', .4, 'Material'),
      crackle: pct('Crackle', 'Tiny folds snapping', .2, 'Material'),
      length: num('Length', 'How long it moves', .45, .08, 3, .01, 's', 'Movement'),
      moves: num('Moves', 'How many separate rustles', 1, 1, 8, 1, 'x', 'Movement'),
      flap: pct('Flap', 'A soft flap at the end', .2, 'Movement'),
      lift: pct('Lift', 'Gets brighter as it moves', .2, 'Movement'),
    },
    make: function (s, x) {
      var k = SHEETS[s.kind], c = sheet(x, s.length + .14), i, t, l, v = pow2(.8 - s.thick * 2);
      for (i = 0; i < s.moves; i++) {
        l = s.length / s.moves * (s.moves > 1 ? span(c, .8, 1.3) : 1); t = s.length * i / s.moves; if (t + l > s.length) l = s.length - t;
        swish(c, t, { len: l, lo: k[0] * v, hi: Math.min(15000, k[1] * v), g: span(c, .7, 1), flick: k[2], crisp: k[3], level: s.lift > 0 ? function (u) { return Math.pow(hump(Math.pow(u, .7 + s.lift)), 1.2); } : null });
        if (s.lift > 0) swish(c, t + l * .3, { len: l * .7, lo: k[1] * v * .5, hi: 13000, g: s.lift * .5, flick: k[2] * 1.4, crisp: k[3] });
        if (s.crackle > 0) { grains(c, t, { n: Math.round(s.crackle * l * 420), len: l, lo: k[0] * v * 1.6, hi: Math.min(14000, k[1] * v * 1.3), d: s.kind === 'paper' ? .003 : .0045, g: .4 + s.crackle * .5, uneven: 4, skew: 0 }); for (var j = 0; j < s.crackle * l * 26; j++) puff(c, t + (c.rnd() + c.rnd()) / 2 * l, k[0] * v * 1.5, Math.min(14000, k[1] * v * 1.4), .0004, span(c, .002, .009), span(c, .2, .8) * (.5 + s.crackle * .7)); }
        if (s.kind === 'leather') creak(c, t, 'leather', { len: l, pitch: 55, tension: .4, rough: .6, g: .3, size: s.thick });
      }
      if (s.flap > 0) { t = s.length * .9; i = s.kind === 'paper' || s.kind === 'foliage' ? .3 : 1; puff(c, t, 130 * v, 1700 * v, .003, .05, s.flap * 1.3 * i); puff(c, t, k[0] * v, Math.min(14000, k[1] * v), .002, .03, s.flap * .6); thump(c, t, 170, 95, .06, s.flap * .4 * i * i, .02); }
      return c.b;
    },
  });

  maker({
    id: 'zip', name: 'Zip and ratchet', group: 'Doors and objects', tip: 'Zips, winding handles and anything with teeth', loud: .55,
    settings: {
      length: num('Length', 'How long it runs', .45, .08, 3, .01, 's', 'Movement'),
      from: num('Start speed', 'Teeth per second at the start', 45, 4, 300, 1, 'per s', 'Movement'),
      to: num('End speed', 'Teeth per second at the end', 170, 4, 300, 1, 'per s', 'Movement'),
      size: pct('Teeth size', 'Fine jacket zip or big gear teeth', .2, 'Teeth'),
      metal: pct('Metal', 'Plastic teeth or ringing metal', .5, 'Teeth'),
      cloth: pct('Cloth', 'Fabric hiss around the teeth', .5, 'Extras'),
      stop: pct('Stop', 'Click when it reaches the end', .5, 'Extras'),
      jingle: pct('Jingle', 'The little handle tinkling', .2, 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .16), v = pow2(-s.size * 2.6), lev = function (u) { return (.55 + .45 * u) * Math.min(1, u * 14, (1 - u) * 20 + .1); }, i, n;
      rub(c, .01, { len: s.length, g: 1, rough: .45, uneven: .05, rate: function (u) { return s.from + (s.to - s.from) * u * (.6 + u * .4); }, level: lev, modes: [[1500 * v, .5, .004], [2700 * v, .8, .005 + s.metal * .012], [4300 * v, 1, .004 + s.metal * .016], [6300 * v, .7, .003 + s.metal * .014], [9100 * v, .5, .002 + s.metal * .01]] });
      D.filter(c.b, c.sr, 'high', 1100 * v, .7);
      if (s.cloth > 0) { n = D.noise(s.length * c.sr, c.rnd); D.filter(n, c.sr, 'band', function (t) { return 1800 + 3600 * t / s.length; }, .8); for (i = 0; i < n.length; i++) n[i] *= lev(i / n.length); D.mix(c.b, n, .01 * c.sr, s.cloth * .7); }
      if (s.stop > 0) { strike(c, s.length + .012, MAT[s.metal > .3 ? 'metal' : 'plastic'], { size: -.15 + s.size * .5, hard: .9, ring: -.3, g: s.stop * .6, noise: 1 }); puff(c, s.length + .012, 500 * v, 5000, .0005, .012, s.stop * .5); }
      for (i = 0; i < s.jingle * 9; i++) strike(c, (s.jingle > .5 ? c.rnd() : Math.pow(c.rnd(), 3)) * s.length, MAT.metal, { size: span(c, -.5, -.3), hard: .95, ring: .02, g: s.jingle * span(c, .15, .5), noise: .3 });
      return c.b;
    },
  });

  /* ---- movement through the air ---- */
  maker({
    id: 'whoosh', name: 'Whoosh', group: 'Movement', tip: 'Something moving fast through the air', loud: function (s) { return .55 + s.size * .4; },
    settings: {
      size: pct('Size', 'Thin stick or a giant club', .4, 'Object'),
      edge: pct('Edge', 'Soft rush or a whistling blade', .3, 'Object'),
      ring: pct('Blade ring', 'Steel singing as it moves', 0, 'Object'),
      length: num('Length', 'Quick flick or a slow swing', .3, .08, 2, .01, 's', 'Swing'),
      speed: pct('Speed', 'How far the pitch climbs', .5, 'Swing'),
      peak: num('Fastest point', 'Early or late in the swing', .55, .15, .9, .01, '%', 'Swing'),
      flutter: pct('Flutter', 'Rough, flapping air', .2, 'Extras'),
      rumble: pct('Rumble', 'Low air pushed aside', .2, 'Extras'),
      across: num('Side to side', 'Moves from one ear to the other', 0, -1, 1, .05, 'pan', 'Extras'),
    },
    make: function (s, x) {
      var c = sheet(x, s.length + .03), f = 1500 * pow2(-s.size * 3), hi = f * (1.4 + s.speed * 3.4), i, u, l = s.length, L, R, a, e;
      air(c, .005, { len: l, lo: f * .55, hi: hi, g: 1 - s.edge * .55, q: .8 + s.edge * .7, peak: s.peak, flutter: s.flutter });
      air(c, .005, { len: l, lo: f * 1.5, hi: Math.min(12000, hi * 2.2), g: .16 + s.edge * .4, q: 1, peak: Math.min(.92, s.peak + .04), flutter: s.flutter * .5 });
      if (s.edge > 0) air(c, .005, { len: l, lo: f * .8, hi: hi * 1.25, g: s.edge * 1.6, q: 4 + s.edge * 12, peak: s.peak });
      if (s.rumble > 0) air(c, .005, { len: l, lo: 55, hi: 130 + s.speed * 130, g: s.rumble * 1.6, q: 1.2, peak: s.peak, flutter: s.flutter * .6 });
      if (s.ring > 0) { e = D.noise(l * c.sr, c.rnd); for (i = 0; i < e.length; i++) { u = i / e.length; e[i] *= s.ring * .02 * Math.pow(hump(Math.pow(u, Math.log(.5) / Math.log(s.peak))), 2); } a = 900 - s.size * 500; body(c, .005, e, [1, 2.76, 5.4, 6.1, 8.9].map(function (r, j) { return [near(c, a * r, .02), 1 / (1 + j * .25), .25]; })); }
      if (!s.across) return c.b;
      L = c.b; R = D.buffer(L.length);
      for (i = 0; i < L.length; i++) { u = SL.clamp(i / c.sr / l, 0, 1); a = (1 + s.across * (2 * u * u * (3 - 2 * u) - 1) * .9) * Math.PI / 4; u = L[i]; L[i] = u * Math.cos(a) * 1.3; R[i] = u * Math.sin(a) * 1.3; }
      return [L, R];
    },
  });

  /* ---- weapons ---- */
  maker({
    id: 'bowshot', name: 'Bow and sling', group: 'Weapons', tip: 'Pull back, let go, fly and hit', loud: .8,
    settings: {
      draw: pct('Pull back', 'Creak of the bow being pulled', .3, 'Pull'),
      drawTime: num('Pull time', 'How long the pull takes', .5, .1, 2, .05, 's', 'Pull'),
      rubber: pct('Stretch', 'Wooden bow or a rubber sling', 0, 'Pull'),
      snap: pct('Snap', 'Crack of the string', .6, 'Shot'),
      twang: pct('Twang', 'String shaking after the shot', .5, 'Shot'),
      pitch: num('String pitch', 'Long bow low, small bow high', 115, 50, 400, 1, 'Hz', 'Shot'),
      flight: pct('Flight', 'Air rushing past the shot', .5, 'Flight'),
      hit: pct('Hit', 'Thunk when it lands', .6, 'Flight'),
      far: num('Distance', 'Time until it lands', .25, .05, 1.2, .01, 's', 'Flight'),
      target: pick('Target', 'What it lands in', 'wood', [['wood', 'Wood'], ['dirt', 'Earth'], ['stone', 'Stone'], ['soft', 'Straw']], 'Flight'),
    },
    make: function (s, x) {
      var shot = s.snap + s.twang + s.flight > 0, t = s.draw > 0 ? s.drawTime + .06 : .005, fly = s.hit > 0 ? s.far : .15 + s.flight * .3, c = sheet(x, t + (shot || s.hit ? fly : 0) + .12 + (s.hit > 0 ? .4 : s.twang * .3)), i, h, w;
      if (s.draw > 0) {
        if (s.rubber < 1) creak(c, .01, 'wood', { len: s.drawTime, pitch: 38, tension: .6, rough: .65, g: s.draw * .8 * (1 - s.rubber), size: .45 });
        if (s.rubber > 0) rub(c, .01, { len: s.drawTime, g: s.draw * s.rubber * .8, rough: .4, uneven: .12, wide: 2, rate: function (u) { return 70 + 190 * u; }, level: function (u) { return .3 + .7 * hump(u); }, modes: [[290, 1, .02], [560, .8, .015], [1150, .4, .01]] });
        swish(c, .01, { len: s.drawTime, lo: 400, hi: 3500, g: s.draw * .22, flick: 14, crisp: .5 });
      }
      if (s.snap > 0) { puff(c, t, 700, 8500, .0004, .009, s.snap * 1.2); puff(c, t, 150, 900, .001, .03, s.snap * .8); strike(c, t, MAT.wood, { size: .45, hard: .6, ring: .25, g: s.snap * .6 * (1 - s.rubber * .6), noise: .5 }); thump(c, t, 210, 100, .08, s.snap * .7, .02); }
      if (s.twang > 0) for (i = 1; i < 11; i++) { h = s.pitch * i * Math.sqrt(1 + .0016 * i * i) * near(c, 1, .004); w = (i === 1 ? .45 : .9) * s.twang * Math.abs(Math.sin(i * 1.05)) / Math.pow(i, .8 + s.rubber * .5); tone(c, t + .001, h, w * .7, (.38 - s.rubber * .2) / Math.pow(i, .55)); tone(c, t + .001, h * 1.011, w * .5, .26 / Math.pow(i, .5)); }
      if (s.flight > 0) air(c, t, { len: fly + .02, lo: 700, hi: 4200, g: s.flight * .55, q: 1.6, peak: s.hit > 0 ? .3 : .22, flutter: .75 });
      if (s.hit > 0) {
        h = (shot ? t + fly : t); strike(c, h, MAT[s.target], { size: s.target === 'stone' ? .4 : .5, hard: .75, ring: .4, g: s.hit * 1.1, noise: 1.3 }); thump(c, h, 230, 90, .09, s.hit * .9, .015); puff(c, h, 1500, 8000, .0004, .008, s.hit * .7);
        if (s.target === 'wood' || s.target === 'dirt') for (i = 0; i < 9; i++) { w = h + .012 + i * .021; tone(c, w, near(c, 330, .03), s.hit * .26 * Math.exp(-i * .4), .03); tone(c, w, near(c, 870, .03), s.hit * .12 * Math.exp(-i * .45), .02); } // shaft wagging
        if (s.target !== 'wood') grains(c, h, { n: 40, len: .16, lo: MAT[s.target].bits[0], hi: MAT[s.target].bits[1], d: .004, g: s.hit * .3, uneven: 3, skew: 1.6 });
      }
      return c.b;
    },
  });

  maker({
    id: 'blades', name: 'Blades and shields', group: 'Weapons', tip: 'Sword clashes, blocks and steel being drawn', loud: .95,
    settings: {
      length: pct('Blade length', 'Small knife or a huge sword', .5, 'Steel'),
      ring: pct('Ring', 'Short clank or a long shimmer', .5, 'Steel'),
      bright: pct('Brightness', 'Dull iron or sharp, bright steel', .6, 'Steel'),
      force: pct('Force', 'Light touch or a hard clash', .7, 'Hit'),
      chatter: pct('Chatter', 'Blades knocking several times', .3, 'Hit'),
      scrape: pct('Scrape', 'Steel sliding along steel', .2, 'Slide'),
      scrapeTime: num('Slide time', 'How long the blades slide', .35, .05, 1.5, .01, 's', 'Slide'),
      shield: pct('Shield', 'Wooden shield taking the blow', 0, 'Shield'),
      thud: pct('Thud', 'Low weight behind the hit', .2, 'Shield'),
    },
    make: function (s, x) {
      var d = .35 * pow2(s.ring * 2.6), c = sheet(x, Math.min(2.6, Math.max(s.force > 0 ? d * .95 : 0, s.scrape > 0 ? s.scrapeTime + d * .5 : 0, .3) + .05)), f = 620 * pow2(.8 - s.length * 1.8), cut = 1600 * pow2(s.bright * 3.2), R = [1, 1.18, 2.76, 3.1, 4.3, 5.4, 6.3, 7.7, 8.93, 10.6, 13.3, 16.1], all = [], n, i, u, k;
      [1, 1.137].forEach(function (b, j) { R.forEach(function (r) { var h = f * b * near(c, r, .025); if (h < 15000) all.push([h, span(c, .4, 1) * Math.min(1.6, .3 * Math.pow(r, .7)) / (1 + h * h / (cut * cut)), d * Math.pow(r, -.42) * near(c, 1, .2)]); }); });
      function clash(t, g) { all.forEach(function (m) { var w = g * span(c, .3, 1) * .42; tone(c, t, m[0], m[1] * w, m[2]); tone(c, t, m[0] * 1.0035, m[1] * w * .7, m[2] * .75); }); puff(c, t, 1200, 4000 + s.bright * 9000, .0004, .014, g * 1.2); }
      if (s.force > 0) { clash(.004, s.force); for (i = 0, u = .004; i < Math.round(s.chatter * 6); i++) { u += span(c, .012, .05); clash(u, s.force * span(c, .15, .5)); } }
      if (s.scrape > 0) { n = D.noise(s.scrapeTime * c.sr, c.rnd); k = D.drift(n.length, c.sr, 90, c.rnd); for (i = 0; i < n.length; i++) { u = i / n.length; n[i] *= (.3 + k[i]) * Math.pow(hump(Math.pow(u, 1.4)), 1.5) * s.scrape; } D.filter(n, c.sr, 'high', 900, .7); i = n.slice(); D.filter(i, c.sr, 'high', 2500 + s.bright * 1500, .7); D.mix(c.b, i, .006 * c.sr, .3); body(c, .006, n, all.map(function (m) { return [m[0], m[1] * .07, m[2] * .6]; })); }
      if (s.shield > 0) { strike(c, .004, MAT.hollow, { size: .5, hard: .6, ring: .45, g: s.shield * 1.9, noise: 1.2 }); strike(c, .02, MAT.sheet, { size: .3, hard: .6, ring: .1, g: s.shield * .4, noise: .5 }); }
      if (s.thud > 0) { thump(c, .004, 190, 72, .15, s.thud * 1.5, .025); puff(c, .004, 120, 900, .001, .04, s.thud); }
      return c.b;
    },
  });

  maker({
    id: 'blast', name: 'Cannon and fireworks', group: 'Weapons', tip: 'Gunpowder bangs, near or far, with whistles and sparks', loud: function (s) { return 1.5 - s.far * .5; },
    settings: {
      size: pct('Size', 'Small cracker or a giant cannon', .6, 'Bang'),
      crack: pct('Crack', 'Sharp snap at the start', .6, 'Bang'),
      punch: pct('Punch', 'Thick, overloaded bang', .4, 'Bang'),
      tail: num('Tail', 'How long it rumbles away', 1.6, .2, 5, .1, 's', 'After'),
      rumble: pct('Rumble', 'Rolling echo from far hills', .5, 'After'),
      far: pct('Distance', 'Close and sharp or far and dull', .15, 'After'),
      rise: num('Rocket time', 'Whistling climb before the bang', 0, 0, 2.5, .05, 's', 'Firework'),
      sparks: pct('Sparks', 'Crackling stars after the bang', 0, 'Firework'),
      bang: pct('Bang', 'How loud the bang is next to the rest', 1, 'Bang'),
    },
    make: function (s, x) {
      var c = sheet(x, s.rise + s.tail + .1 + s.sparks * .5), sr = c.sr, t0 = s.rise + .005, n, m, i, t, k, g, p, top = 9000 * Math.pow(.07, s.far), f = 150 * pow2(-s.size * 2.2), len = s.tail;
      if (s.rise > 0) { // rocket: hiss and a wavering whistle that climbs, then a tiny pause
        n = D.noise(s.rise * sr, c.rnd); D.filter(n, sr, 'band', function (t) { return 1200 + 1700 * t / s.rise; }, .8); p = 0;
        for (i = 0; i < n.length; i++) { t = i / n.length; g = Math.pow(1 - t, .7) * Math.min(1, i / 300) * Math.min(1, (1 - t) * 8); p += (1500 + 1500 * Math.pow(t, .7) + 60 * Math.sin(t * s.rise * 170)) / sr; n[i] = n[i] * g * .32 + Math.sin(p * TAU + n[i] * .8) * g * .07 * hump(Math.pow(t, .6)); }
        D.mix(c.b, n, 0, 1); puff(c, .002, 250, 2500, .001, .05, .5);
      }
      if (s.bang > 0) {
        n = D.noise((len + .05) * sr, c.rnd); m = D.drift(n.length, sr, 7, c.rnd); k = 5 / (.12 + s.size * .35);
        D.filter(n, sr, 'low', function (t) { return 60 + top * Math.exp(-t * (13 - s.size * 7)) + 260 * Math.exp(-t * 2.2 / len); }, .6);
        for (i = 0; i < n.length; i++) { t = i / sr; n[i] *= (Math.exp(-t * k) + s.rumble * .75 * Math.exp(-t * 3.2 / len) * (.25 + m[i])) * Math.min(1, i / (20 + s.far * 900)) * (1 - t / (len + .05)); }
        i = { b: n, sr: sr, rnd: c.rnd }; thump(i, 0, f * 4, f, Math.min(len, .25 + s.size * .6), 1, .03 + s.size * .03); puff(i, 0, 160, 1400, .001, .05 + s.size * .12, 1.6);
        if (s.punch > 0) D.drive(n, s.punch * .5); D.mix(c.b, n, t0 * sr, s.bang);
        puff(c, t0, 900, 1500 + top, .0003, .014 + s.crack * .03, s.crack * 2.6 * (1 - s.far * .8) * s.bang); puff(c, t0 + .02, 500, 1000 + top * .5, .002, .05 + s.size * .12, s.crack * .9 * s.bang);
        if (s.rumble > 0) for (i = 0; i < 3; i++) puff(c, t0 + (.16 + i * .19) * (1 + s.far) * span(c, .8, 1.2), 70, 500 * (1 - i * .2), .03, .16, s.rumble * .5 * s.bang / (1 + i), 'pink');
      }
      if (s.sparks > 0) for (i = 0, k = Math.round(s.sparks * 130); i < k; i++) { t = t0 + .12 + Math.pow((c.rnd() + c.rnd()) / 2, 1.1) * (len * .8 + .3); g = Math.pow(c.rnd(), 2.2) * s.sparks; puff(c, t, 900 + c.rnd() * 1800, 3000 + top, .0002, span(c, .003, .014), g * 1.2); tone(c, t, span(c, 500, 1400), g * .25, .012); }
      return c.b;
    },
  });

  /* ---- bells ---- */
  var BELLS = {
    church: [[.5, .9, 1.4], [1, 1, 1], [1.2, .95, .8], [1.5, .5, .6], [2, 1.4, .62], [2.52, .5, .42], [2.67, .5, .4], [3.01, 1, .4], [4.1, .95, .3], [5.4, .75, .22], [6.8, .6, .16], [8.3, .45, .12], [9.9, .3, .1]],
    hand: [[1, .8, 1], [2.02, .4, .7], [2.58, .6, .6], [3.01, .95, .55], [4.6, .6, .4], [5.8, .65, .3], [8.4, .5, .2], [11.2, .35, .14]],
    gong: [[1, 1, 1], [1.27, .5, .9], [1.55, .7, .9], [1.98, .8, .8], [2.31, .6, .75], [2.74, .7, .7], [3.18, .6, .65], [3.67, .6, .6], [4.21, .6, .55], [4.9, .55, .5], [5.66, .5, .45], [6.5, .5, .42], [7.7, .45, .38], [9.1, .4, .34], [10.8, .35, .3], [13.1, .3, .26]],
    bowl: [[1, 1, 1], [2.71, .8, .6], [5.03, .4, .35], [7.9, .22, .2], [11.3, .1, .14]],
  };
  for (var gi = 0, gr = 14.6; gi < 18; gi++, gr *= 1.093 + (gi % 3) * .012) BELLS.gong.push([gr, .5 - gi * .015, .34 - gi * .012]); // the wash of a wide gong
  maker({
    id: 'bell', name: 'Bell and gong', group: 'Doors and objects', tip: 'Church bells, hand bells, shop bells and gongs', loud: .8,
    settings: {
      kind: pick('Kind', 'Which sort of bell', 'church', [['church', 'Church bell'], ['hand', 'Small bell'], ['gong', 'Gong'], ['bowl', 'Singing bowl']], 'Bell'),
      note: num('Note', 'How low or high the bell is', 60, 30, 96, 1, 'note', 'Bell'),
      ring: num('Ring time', 'How long it keeps sounding', 4, .2, 9, .1, 's', 'Bell'),
      hard: pct('Clapper', 'Soft mallet or a hard metal clapper', .65, 'Strike'),
      shimmer: pct('Shimmer', 'Slow wavering in the ring', .4, 'Strike'),
      bloom: pct('Bloom', 'The brightness swells after the hit', 0, 'Strike'),
      strikes: num('Strikes', 'How many times it is hit', 1, 1, 12, 1, 'x', 'Repeats'),
      gap: num('Strike gap', 'Time between strikes, when there are several', .5, .05, 2, .05, 's', 'Repeats'),
    },
    make: function (s, x) {
      var c = sheet(x, Math.min(12, s.ring + (s.strikes - 1) * s.gap + .05)), f = D.hz(s.note), cut = 500 * pow2(s.hard * 5), k, t, tuned = BELLS[s.kind].map(function (m) { return [f * m[0] * near(c, 1, .004), m[1], m[2]]; });
      for (k = 0; k < s.strikes; k++) {
        t = .003 + k * s.gap * near(c, 1, .02); if (t > c.b.length / c.sr) break;
        tuned.forEach(function (m) {
          var g = m[1] * span(c, .75, 1) / (1 + m[0] * m[0] / (cut * cut)) * .3, d = Math.max(.05, s.ring * Math.min(1, m[2])), beat = 1 + (.0006 + 1.1 / m[0] * s.shimmer * .7), n, i, a;
          if (s.bloom > 0 && m[0] > f * 1.4) { n = { b: D.buffer(Math.min(c.b.length - t * c.sr, d * c.sr)), sr: c.sr }; tone(n, 0, m[0], g * 1.6, d * 1.2); tone(n, 0, m[0] * beat, g * 1.1, d); a = s.bloom * .5 * c.sr * Math.min(1, m[0] / f / 9); for (i = 0; i < a && i < n.b.length; i++) n.b[i] *= .12 + .88 * i / a; D.mix(c.b, n.b, t * c.sr, 1); }
          else { tone(c, t, m[0], g, d); tone(c, t, m[0] * beat, g * (.3 + s.shimmer * .6), d * .9); }
        });
        puff(c, t, 800, 2000 + s.hard * 8000, .0005, .008 + (1 - s.hard) * .02, s.hard * .35);
      }
      return c.b;
    },
  });

  /* ---- work and climbing ---- */
  maker({
    id: 'tools', name: 'Dig and chop', group: 'Impacts', tip: 'Shovels, axes, pickaxes, saws and hammers at work', loud: .8,
    settings: {
      tool: pick('Tool', 'What you are using', 'shovel', [['shovel', 'Shovel'], ['axe', 'Axe'], ['pick', 'Pickaxe'], ['hammer', 'Hammer'], ['saw', 'Saw']], 'Work'),
      on: pick('Working on', 'What you dig, chop or hit', 'dirt', [['dirt', 'Dirt'], ['sand', 'Sand'], ['gravel', 'Gravel'], ['snow', 'Snow'], ['wood', 'Wood'], ['stone', 'Stone']], 'Work'),
      force: pct('Force', 'Gentle or with full strength', .6, 'Work'),
      size: pct('Size', 'Small hand tool or a big one', .5, 'Work'),
      steel: pct('Steel ring', 'How much the metal sings', .35, 'Details'),
      bits: pct('Bits', 'Chips and crumbs that fly off', .5, 'Details'),
      follow: pct('Follow-through', 'Throwing the dirt or pulling the tool out', .5, 'Details'),
      strokes: num('Strokes', 'How many times in a row', 2, 1, 6, 1, 'x', 'Timing'),
      gap: num('Stroke gap', 'Time between strokes', .5, .15, 1.5, .01, 's', 'Timing'),
    },
    make: function (s, x) {
      var c = sheet(x, (s.strokes - 1) * s.gap + (s.tool === 'shovel' ? .55 + s.follow * .75 : s.tool === 'saw' ? s.gap + .1 : .5 + s.steel * .4)), G = GROUND[s.on], hardOn = s.on === 'stone' || s.on === 'wood', k, t, i, n, d, F = .5 + s.force * .7, m = MAT[s.on === 'stone' ? 'stone' : s.on === 'wood' ? 'wood' : 'dirt'], bt = hardOn ? { lo: m.bits[0], hi: m.bits[1], d: m.bits[2] } : s.on === 'snow' ? { lo: 1000, hi: 6000, d: .003 } : G.bits;
      function steel(at, g, len) { [1, 2.3, 2.9, 4.6, 5.7, 7.9].forEach(function (r) { tone(c, at, near(c, (780 - s.size * 420) * r, .03), g * s.steel * span(c, .15, .4), len / Math.sqrt(r)); }); }
      for (k = 0; k < s.strokes; k++) {
        t = .005 + k * s.gap * near(c, 1, k ? .04 : 0);
        if (s.tool === 'shovel') { // push in, lever, throw
          d = .16 + s.size * .12; n = D.noise(d * c.sr, c.rnd); for (i = 0; i < n.length; i++) n[i] *= Math.pow(1 - i / n.length, 1.5) * Math.min(1, i / 200) * .05 * s.steel; body(c, t, n, [[near(c, 1300 - s.size * 500, .05), .5, .05], [near(c, 2900 - s.size * 900, .05), .8, .05], [near(c, 4300, .05), .8, .04], [near(c, 6100, .05), .6, .03], [near(c, 7900, .05), .4, .03]]);
          thump(c, t, 180, 85, .1, F * .7, .02); steel(t, .5, .12);
          swish(c, t, { len: d, lo: s.on === 'sand' ? 1200 : 500, hi: s.on === 'dirt' ? 3500 : 7000, g: F * .8, flick: 55, crisp: .3, level: function (u) { return Math.pow(1 - u, 1.2) * Math.min(1, u * 12); } });
          grains(c, t, { n: Math.round((80 + s.bits * 220) * d / .2), len: d, lo: bt.lo, hi: bt.hi, d: bt.d, g: .4 * F, uneven: 2.4, skew: 1.1 });
          if (s.follow > 0) { i = t + d + .12; grains(c, i, { n: Math.round(s.follow * (60 + s.bits * 200)), len: .42, lo: bt.lo * .8, hi: bt.hi * .9, d: bt.d * 1.2, g: .5 * s.follow, uneven: 2.6, skew: 0 }); swish(c, i, { len: .42, lo: 350, hi: 2800, g: s.follow * .75, flick: 40, crisp: .4 }); for (n = 0; n < 5; n++) thump(c, i + .12 + c.rnd() * .24, span(c, 140, 230), 90, .05, s.follow * .22, .015); }
        } else if (s.tool === 'saw') {
          d = s.gap * .8; i = (k % 2 ? 1.18 : 1) * (680 - s.size * 280);
          rub(c, t, { len: d, g: F, rough: .6, uneven: .2, rate: function (u) { return 90 + 190 * hump(u); }, level: function (u) { return Math.pow(hump(u), .7); }, modes: [[i, .7, .012], [i * 2.3, 1, .01], [i * 4.4, .9, .007], [i * 8.2, .7, .004], [i * 14, .4, .003]] });
          swish(c, t, { len: d, lo: 1100, hi: 8500, g: F * 1.1, flick: 90, crisp: .3 }); if (s.bits) grains(c, t, { n: Math.round(s.bits * 60), len: d, lo: 2500, hi: 8000, d: .002, g: .12, uneven: 2 });
          if (s.steel) { n = D.noise(d * c.sr, c.rnd); for (var j = 0; j < n.length; j++) n[j] *= hump(j / n.length) * .02 * s.steel; body(c, t, n, [[820, 1, .15], [1390, .8, .15], [2260, .7, .1]]); }
        } else {
          if (hardOn) strike(c, t, m, { size: s.on === 'wood' ? .5 + s.size * .15 : .45 + s.size * .1, hard: s.tool === 'hammer' ? .7 : .85, ring: s.tool === 'axe' ? .3 : .45, g: F * 1.4, noise: 1.4 }); else contact(c, t, s.on, { force: F, soft: .1, loose: s.bits, weight: .6 });
          thump(c, t, 210 - s.size * 60, 95 - s.size * 30, .09 + s.size * .07, F * (s.tool === 'pick' ? .4 : .7), .018); steel(t, s.tool === 'axe' ? .5 : s.tool === 'pick' ? 1.9 : 1.2, s.tool === 'pick' ? .9 : s.tool === 'hammer' ? .28 : .12); puff(c, t, 1200, 9000, .0003, .009, F * .6);
          if (s.tool === 'axe') { puff(c, t + .004, 300, 2600, .001, .05, F * .7); if (s.follow > 0) creak(c, t + .13, 'wood', { len: .12, pitch: 70, tension: .5, rough: .8, g: s.follow * .35, size: .5 }); }
          if (s.tool === 'pick' && s.follow > 0) for (i = 0; i < 4; i++) strike(c, t + .05 + c.rnd() * .22, m, { size: span(c, .05, .3), hard: .8, ring: .3, g: s.follow * span(c, .08, .25), noise: .7 });
          grains(c, t + .008, { n: Math.round(s.bits * 80), len: .22, lo: bt.lo, hi: bt.hi, d: bt.d, g: .4 * F, uneven: 3, skew: 1.7 });
          if (s.on === 'wood' && s.bits > 0) for (i = 0; i < s.bits * 5; i++) strike(c, t + .09 + c.rnd() * .25, MAT.wood, { size: span(c, .05, .28), hard: .7, ring: .25, g: s.bits * span(c, .08, .22), noise: .5 });
        }
      }
      return c.b;
    },
  });

  maker({
    id: 'ladder', name: 'Ladder climb', group: 'Movement', tip: 'Hands and feet going up a ladder', loud: .6,
    settings: {
      kind: pick('Ladder', 'What the ladder is made of', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['rope', 'Rope']], 'Ladder'),
      size: pct('Size', 'Thin rungs or thick ones', .45, 'Ladder'),
      creak: pct('Creak', 'How much it complains', .4, 'Ladder'),
      rungs: num('Rungs', 'How many rungs in one go', 2, 1, 8, 1, 'x', 'Climb'),
      gap: num('Rung gap', 'Time between rungs', .32, .12, .8, .01, 's', 'Climb'),
      weight: pct('Weight', 'Light or heavy climber', .45, 'Climb'),
      cloth: pct('Cloth', 'Clothes moving with each pull', .35, 'Climb'),
    },
    make: function (s, x) {
      var c = sheet(x, (s.rungs - 1) * s.gap + .42 + (s.kind === 'metal' ? .4 : 0)), i, t, m = s.kind === 'metal' ? MAT.metal : MAT.wood, rope = s.kind === 'rope', o = function (z, h, g) { return { size: s.size * .6 + z + span(c, -.05, .05), hard: h, ring: s.kind === 'metal' ? .1 : .4, g: g * (rope ? .5 : 1), noise: .8 }; };
      for (i = 0; i < s.rungs; i++) {
        t = .005 + i * s.gap * near(c, 1, i ? .07 : 0);
        puff(c, t, 400, 2600, .002, .02, .5); strike(c, t, m, o(.12, .4, .4)); // hand
        strike(c, t + s.gap * .33, m, o(.1 + s.weight * .2, .45 + s.weight * .25, .9)); thump(c, t + s.gap * .33, 190, 100, .08 + s.weight * .06, .1 + s.weight * 1.3, .02); puff(c, t + s.gap * .33, 500, 3500, .001, .02, .5); // foot
        if (s.creak > 0) creak(c, t + s.gap * .36, rope ? 'rope' : s.kind === 'metal' ? 'metal' : 'wood', { len: Math.min(.4, s.gap * .8), pitch: rope ? 48 : 80, tension: .5, rough: .55, g: s.creak * .6, size: .5 });
        if (s.cloth > 0) swish(c, t + .03, { len: s.gap * .85, lo: 450, hi: 3600, g: s.cloth * .9, flick: 22, crisp: .35 });
      }
      return c.b;
    },
  });

  /* ---- rolling loops ---- */
  maker({
    id: 'rolling', name: 'Rolling', group: 'Movement', tip: 'Boulders, barrels, carts and mine wagons that keep rolling', loop: true, loud: function (s) { return .6 + s.size * .5; },
    settings: {
      kind: pick('What rolls', 'The thing that is rolling', 'stone', [['stone', 'Boulder'], ['barrel', 'Barrel'], ['cart', 'Wooden cart'], ['rail', 'Mine wagon']], 'Object'),
      size: pct('Size', 'Small and light or huge and deep', .6, 'Object'),
      speed: num('Speed', 'Turns per second', 1.1, .25, 5, .05, 'per s', 'Movement'),
      bumps: pct('Bumps', 'Knocks from uneven ground', .5, 'Ground'),
      grit: pct('Grit', 'Small stones crushed underneath', .5, 'Ground'),
      rumble: pct('Rumble', 'Deep steady roar', .5, 'Object'),
      rattle: pct('Rattle', 'Loose parts shaking', .2, 'Object'),
      squeak: pct('Squeak', 'A dry wheel complaining each turn', 0, 'Object'),
      wobble: pct('Wobble', 'Gets louder and softer each turn', .4, 'Movement'),
    },
    make: function (s, x) {
      var L = 9.2, turns = Math.max(1, Math.round(s.speed * 8)), rot = turns / 8, c = sheet(x, L), sr = c.sr, n = D.noise(L * sr, c.rnd, 'brown'), f = pow2(.6 - s.size * 1.9), i, k, t, g, m, dr, ph = c.rnd() * TAU, per = 1 / rot, e;
      m = { stone: MAT.stone, barrel: MAT.hollow, cart: MAT.wood, rail: MAT.sheet }[s.kind];
      function turn(t) { return 1 - s.wobble * .75 * (.5 + .5 * Math.sin(t * rot * TAU + ph)) * (.8 + .2 * Math.sin(t * rot * 3 * TAU)); }
      dr = D.drift(n.length, sr, 5 + rot * 6, c.rnd); D.filter(n, sr, 'low', (s.kind === 'rail' ? 420 : 240) * f, .8);
      for (i = 0; i < n.length; i++) n[i] *= (.35 + dr[i]) * turn(i / sr) * s.rumble * .75;
      D.mix(c.b, n, 0, 1);
      // uneven contact: a random train of knocks ringing the object
      e = D.buffer(L * sr); k = (6 + s.bumps * 26) * (.5 + rot * .6);
      for (t = 0; t < L; t += -Math.log(1 - c.rnd() * .999) / k) { g = Math.pow(c.rnd(), 2.2) * turn(t) * (.25 + s.bumps); i = Math.floor(t * sr); e[i] += g; if (i + 9 < e.length) e[i + 9] -= g * .6; }
      body(c, 0, e, s.kind === 'stone' ? [[62 * f, 1.6, .16], [105 * f, 1.4, .12], [178 * f, 1.1, .08], [330 * f, 1, .05], [720 * f, .8, .03], [1500 * f, .5, .015]] : s.kind === 'barrel' ? [[95 * f, 1.4, .2], [160 * f, 1.2, .16], [262 * f, 1, .12], [430 * f, .8, .08], [810 * f, .4, .04]] : s.kind === 'cart' ? [[110 * f, 1.2, .1], [235 * f, 1.2, .08], [410 * f, .9, .06], [760 * f, .6, .04], [1500 * f, .3, .02]] : [[120 * f, 1, .2], [290 * f, 1, .25], [640 * f, 1, .16], [1250 * f, .9, .1], [2300 * f, .6, .07]]);
      if (s.kind === 'cart' || s.kind === 'rail') for (t = c.rnd() * .1; t < L; t += per / (s.kind === 'cart' ? 6 : 1)) { // spokes, or rail joints with two axles
        g = s.kind === 'cart' ? span(c, .05, .2) : .5; strike(c, t, m, { size: .35 + s.size * .3, hard: .55, ring: .2, g: g * (.3 + s.bumps), noise: .8 });
        if (s.kind === 'rail') { strike(c, t + per * .19, m, { size: .3 + s.size * .3, hard: .6, ring: .2, g: g * .8 * (.3 + s.bumps), noise: .8 }); }
      }
      if (s.rattle > 0) for (i = 0, k = s.rattle * L * (8 + rot * 5); i < k; i++) strike(c, c.rnd() * L, MAT[s.kind === 'stone' ? 'stone' : i % 3 || s.kind === 'barrel' ? 'wood' : 'metal'], { size: span(c, .08, .38), hard: .7, ring: -.05, g: s.rattle * Math.pow(c.rnd(), 2) * .45, noise: .7 });
      if (s.grit > 0) for (t = 0; t < L; t += .1) grains(c, t, { n: Math.round(s.grit * (6 + rot * 7) * turn(t) * span(c, .5, 1.5)), len: .1, lo: 800 * Math.sqrt(f), hi: s.kind === 'rail' ? 7000 : 4500, d: s.kind === 'rail' ? .012 : .005, g: .32 * s.grit, uneven: 3 });
      if (s.squeak > 0) for (t = c.rnd() * per; t < L - .1; t += per) creak(c, t, 'metal', { len: Math.min(.5, per * .55), pitch: 430, tension: .7, rough: .12, g: s.squeak * near(c, .32, .25), size: .65 });
      return c.b;
    },
  });
});
Soundloft.define("makers/game", function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2, lerp = SL.lerp, clamp = SL.clamp, hz = D.hz;

  /* ---- short ways to write settings ---- */
  function pct(label, tip, value) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%' }; }
  function knob(label, tip, value, min, max, unit, step) { return { label: label, tip: tip, value: value, min: min, max: max, step: step || (unit === 's' ? .01 : 1), unit: unit }; }
  function pick(label, tip, value, options) { return { label: label, tip: tip, value: value, options: options }; }
  function flag(label, tip, value) { return { label: label, tip: tip, value: value }; }
  function note(value, min, max) { return knob('Pitch', 'How low or high it sounds', value, min, max, 'note'); }
  /* parts('Heading', {...}, 'Heading', {...}) joins settings and puts each group under its heading */
  function parts() { var o = {}, i, k; for (i = 0; i < arguments.length; i += 2) for (k in arguments[i + 1]) { o[k] = arguments[i + 1][k]; o[k].section = arguments[i]; } return o; }
  function steady(s) { return s.steady; }
  /* Adds a maker. A sound that plays once loses the silence at its end. A loop is prepared so that the
     rumble filter in finishSound (D.clean) meets the same signal at the start as at the end, with no click. */
  function maker(m) {
    var inner = m.make;
    m.make = function (s, x) {
      var out = inner(s, x), loop = typeof m.loop === 'function' ? m.loop(s) : m.loop, chs = Array.isArray(out) ? out : [out], top, i, c, end = 0;
      if (loop) return chs.map(function (b) { var n = b.length, o = D.buffer(n), mean = 0, sum = 0, i; for (i = 0; i < n; i++) mean += b[i]; mean /= n; for (i = 0; i < n; i++) { o[i] = b[i] - mean + sum * .0005; sum += b[i] - mean; } return o; });
      top = D.peak(chs) * .0025; for (c = 0; c < chs.length; c++) for (i = chs[c].length - 1; i > end; i--) if (Math.abs(chs[c][i]) > top) end = i;
      end = Math.min(chs[0].length, end + Math.round(.02 * x.sr)); return chs.map(function (b) { return b.slice(0, end); });
    };
    return SL.maker(m);
  }
  var KEEP = 'Loops without a gap, or plays once and fades';

  /* ---- shared sound tools ---- */
  /* A stretch of time that repeats exactly. It renders a little extra in front so filters settle, and cut() removes it. */
  function ring(x, seconds, pre) {
    var sr = x.sr, n = x.n(seconds), P = Math.round((pre === undefined ? .3 : pre) * sr), N = n + P, T = n / sr, g = { n: n, N: N, P: P, T: T };
    g.whole = function (f) { return Math.max(1, Math.round(f * T)) / T; };
    g.tile = function (b) { var o = D.buffer(N), i, j = (n - P % n) % n; for (i = 0; i < N; i++) { o[i] = b[j]; if (++j >= n) j = 0; } return o; };
    g.noise = function (color) {
      var w = g.tile(D.noise(n, x.rnd)), i, l = 0, p0 = 0, p1 = 0, p2 = 0, v;
      if (color === 'pink') for (i = 0; i < N; i++) { v = w[i]; p0 = .99765 * p0 + v * .099046; p1 = .963 * p1 + v * .2965164; p2 = .57 * p2 + v * 1.0526913; w[i] = (p0 + p1 + p2 + v * .1848) * .22; }
      if (color === 'brown') for (i = 0; i < N; i++) { l = l * .996 + w[i] * .06; w[i] = l * 1.6; }
      return w;
    };
    /* slow random curve 0 to 1 */
    g.drift = function (rate) {
      var k = Math.max(2, Math.round(rate * T)), v = [], b = D.buffer(n), i, f, a; for (i = 0; i < k; i++) v.push(x.rnd());
      for (i = 0; i < n; i++) { f = i / n * k; a = Math.floor(f); f -= a; f = f * f * (3 - 2 * f); b[i] = v[a % k] + (v[(a + 1) % k] - v[a % k]) * f; }
      return g.tile(b);
    };
    g.lfo = function (rate, phase) { var f = g.whole(rate) * TAU, p = (phase || 0) * TAU; return function (t) { return Math.sin((t - P / sr) * f + p); }; };
    /* wave; freq is Hz or an array that repeats with the loop */
    g.tone = function (shape, freq, o) {
      var c = 0, i, k, a;
      if (typeof freq === 'number') return D.osc(N, sr, shape, g.whole(freq), o);
      for (i = P; i < N; i++) c += freq[i]; c /= sr; k = Math.max(1, Math.round(c)) / c; a = D.buffer(N);
      for (i = 0; i < N; i++) a[i] = freq[i] * k;
      return D.osc(N, sr, shape, a, o);
    };
    g.cut = function (b) { return b.slice(P); };
    return g;
  }
  function add(dst, src, gain) { for (var i = 0; i < dst.length; i++) dst[i] += src[i] * gain; return dst; }
  /* Rise, stay, fall. All in seconds. */
  function swell(b, sr, rise, fall, bend) {
    var n = b.length, a = Math.max(1, Math.min(n, rise * sr)), z = Math.max(1, Math.min(n, fall * sr)), i, k;
    for (i = 0; i < n; i++) { k = Math.min(1, i / a); if (n - i < z) k *= Math.pow((n - i) / z, bend || 1.6); b[i] *= k; }
    return b;
  }
  /* A tone whose pitch slides from f0 to f1 Hz (most of it early when quick is high) and dies away. */
  function drop(sr, f0, f1, seconds, quick, attack) {
    var n = Math.max(8, Math.round(seconds * sr)), b = D.buffer(n), p = 0, i, u, k = 6.9 / n, a = Math.max(1, (attack || .002) * sr), r = Math.log(f1 / f0);
    for (i = 0; i < n; i++) { u = i / n; b[i] = Math.sin(p) * Math.min(1, i / a) * Math.exp(-k * i) * (n - i < 60 ? (n - i) / 60 : 1); p += TAU * f0 * Math.exp(r * (1 - Math.exp(-u * (quick || 4)))) / sr; }
    return b;
  }
  /* Short puff of filtered noise. */
  function puff(x, seconds, cut, q, attack, type) { var n = Math.max(8, Math.round(seconds * x.sr)); return D.multiply(D.filter(D.noise(n, x.rnd), x.sr, type || 'band', cut, q || 1), D.decay(n, x.sr, seconds, attack || .001)); }
  /* Several ringing bands side by side that can move: mouths, throats and metal.
     shape(i, F) fills F with [Hz, width Hz, level] for each band. */
  function bands(src, sr, count, shape) {
    var n = src.length, o = D.buffer(n), F = new Float64Array(count * 3), a = new Float64Array(count), c = new Float64Array(count), l = new Float64Array(count), i, j, k, e, g, r, d, e1, f1, v3, v1, v2, s1, s2, lv, st;
    for (i = 0; i < n; i += 32) {
      e = Math.min(n, i + 32); shape(i, F);
      for (k = 0; k < count; k++) {
        g = Math.tan(Math.PI * clamp(F[k * 3], 20, sr * .45) / sr); r = clamp(F[k * 3 + 1] / Math.max(20, F[k * 3]), .004, 2); d = 1 / (1 + g * (g + r)); e1 = g * d; f1 = g * e1;
        s1 = a[k]; s2 = c[k]; lv = i ? l[k] : F[k * 3 + 2]; st = (F[k * 3 + 2] - lv) / 32;
        for (j = i; j < e; j++) { v3 = src[j] - s2; v1 = d * s1 + e1 * v3; v2 = s2 + e1 * s1 + f1 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; lv += st; o[j] += v1 * r * lv; }
        a[k] = s1; c[k] = s2; l[k] = F[k * 3 + 2];
      }
    }
    return o;
  }
  /* Mouth shapes: [Hz, width, level] four times. */
  var VOWELS = {
    ah: [730, 90, 1, 1090, 110, .65, 2440, 160, .14, 3400, 250, .08], eh: [530, 80, .85, 1840, 120, .5, 2480, 160, .3, 3500, 250, .12],
    ee: [280, 60, .75, 2290, 130, .5, 3010, 180, .4, 3600, 260, .2], oh: [500, 80, 1, 840, 100, .6, 2410, 160, .08, 3300, 250, .04],
    oo: [310, 65, .8, 870, 100, .28, 2240, 160, .05, 3200, 250, .03], mm: [250, 70, .9, 1080, 160, .07, 2150, 200, .035, 3000, 300, .015]
  }, VOWEL_LIST = ['ah', 'eh', 'ee', 'oh', 'oo'];
  var MOUTHS = [['ah', 'Ah'], ['eh', 'Eh'], ['ee', 'Ee'], ['oh', 'Oh'], ['oo', 'Oo'], ['mm', 'Mm']];
  function blend(F, a, b, t, size, count) { for (var k = 0; k < count * 3; k += 3) { F[k] = (a[k] + (b[k] - a[k]) * t) * size; F[k + 1] = (a[k + 1] + (b[k + 1] - a[k + 1]) * t) * size; F[k + 2] = a[k + 2] + (b[k + 2] - a[k + 2]) * t; } }
  /* Like an old tape: the pitch drifts. wave(t) gives a delay in seconds. */
  function warble(b, sr, wave) { var n = b.length, o = D.buffer(n), i, p, k; for (i = 0; i < n; i++) { p = i - wave(i / sr) * sr; if (p < 0) p = 0; k = Math.floor(p); p -= k; o[i] = (b[k] || 0) * (1 - p) + (b[k + 1] || 0) * p; } return o; }

  /* Loops without much treble are made at half the sample rate, twice as quick. double() brings one back to full rate. */
  function halfRate(x) { var y = { sr: x.sr / 2, rnd: x.rnd, seed: x.seed }; y.n = function (sec) { return Math.max(1, Math.round(sec * y.sr)); }; return y; }
  function double(b) { var n = b.length, o = D.buffer(n * 2), i; for (i = 0; i < n; i++) { o[i * 2] = b[i]; o[i * 2 + 1] = (9 * (b[i] + b[(i + 1) % n]) - b[(i + n - 1) % n] - b[(i + 2) % n]) / 16; } return o; }

  /* ---- note figures made from rules ---- */
  var SCALES = { bright: [0, 2, 4, 7, 9], dark: [0, 3, 5, 7, 10], dreamy: [0, 4, 6, 7, 11], mystery: [0, 2, 4, 6, 8, 10], clash: [0, 1, 6, 7], major: [0, 4, 7], minor: [0, 3, 7] };
  var SCALE_MENU = [['bright', 'Bright'], ['dark', 'Dark'], ['dreamy', 'Dreamy'], ['mystery', 'Mystery'], ['major', 'Happy chord'], ['minor', 'Sad chord'], ['clash', 'Clashing']];
  var FIGURES = [['hold', 'Same note'], ['rise', 'Climb'], ['fall', 'Come down'], ['arch', 'Up and back'], ['leap', 'Zigzag'], ['spring', 'Dip then up'], ['trill', 'Two notes'], ['wander', 'Wander']];
  function key(scale, step) { var l = SCALES[scale], o = Math.floor(step / l.length); return l[step - o * l.length] + 12 * o; }
  function figure(kind, count, scale, rnd) {
    var o = [], i, p = 0, top = Math.ceil((count - 1) / 2);
    for (i = 0; i < count; i++) {
      if (kind === 'rise') p = i; else if (kind === 'fall') p = -i; else if (kind === 'arch') p = i <= top ? i : 2 * top - i;
      else if (kind === 'leap') p = (i >> 1) + (i & 1 ? 3 : 0); else if (kind === 'spring') p = i === 0 ? 0 : i === 1 ? -2 : i - 1 + (i >> 1);
      else if (kind === 'trill') p = i & 1 ? 2 : 0; else if (kind === 'wander') { if (i) p += [-2, -1, 1, 1, 2, 3][Math.floor(rnd() * 6)]; if (p > 6) p -= 5; if (p < -4) p += 4; if (i === count - 1 && count > 2) p = 0; }
      o.push(key(scale, p));
    }
    return o;
  }

  /* ================= Pickups and rewards ================= */
  /* Struck tones: [how many times the note, loudness, share of the ring time] */
  var TONES = {
    bell: [[1, 1, 1], [2, .42, .7], [3.01, .3, .45], [4.17, .2, .3], [6.79, .13, .14]], coin: [[1, .8, 1], [1.004, .5, .8], [2.71, .7, .7], [2.717, .4, .6], [4.86, .5, .4], [7.4, .35, .22]],
    glass: [[1, 1, 1], [2.32, .5, .6], [4.25, .32, .35], [6.63, .2, .2]], soft: [[1, 1, 1], [2, .16, .5], [3, .05, .3]],
    box: [[1, 1, 1], [2.003, .16, .6], [3.02, .1, .4], [6.27, .28, .09], [11.4, .12, .04]], pluck: [[1, 1, 1], [2, .6, .6], [3, .42, .42], [4, .3, .3], [5, .22, .22], [6, .15, .16], [8, .1, .1]]
  };
  var TONE_MENU = [['bell', 'Bell'], ['coin', 'Metal'], ['glass', 'Glass'], ['soft', 'Soft'], ['box', 'Music box'], ['pluck', 'Pluck'], ['chip', 'Console'], ['glow', 'Glow']];
  function strike(tone, f, seconds, sr) {
    var n = Math.round(Math.min(7, seconds * (tone === 'glow' ? 1 : 1.25) + .03) * sr), b, c;
    if (tone === 'chip') return D.multiply(D.osc(n, sr, 'pulse', f, { width: .25 }), D.points(n, sr, [[0, .5], [.004, .55], [seconds * .3, .34], [seconds, 0]], 1.4));
    if (tone === 'glow') { b = D.osc(n, sr, 'saw', f); add(b, D.osc(n, sr, 'saw', f * 1.006), .8); D.filter(b, sr, 'low', function (t) { return Math.min(9000, f * (1.2 + 7 * Math.exp(-t * 5 / seconds))); }, 1); return D.multiply(D.gain(b, .5), D.points(n, sr, [[0, 0], [.012, 1], [seconds * .4, .6], [seconds, 0]], 1.5)); }
    c = TONES[tone].map(function (m) { return { f: f * m[0], a: m[1] / (1 + f * m[0] / 9000), d: seconds * m[2] }; });
    b = D.modes(n, sr, c); return D.fades([b], sr, tone === 'soft' ? .008 : .0008, .01)[0];
  }
  maker({
    id: 'chime', name: 'Note chime', group: 'Pickups and rewards', tip: 'Short figures of notes for coins, gems, level ups, secrets and music boxes',
    settings: parts('Tune', {
      figure: pick('Shape', 'The path the notes take', 'rise', FIGURES),
      notes: knob('Notes', 'How many notes are played', 3, 1, 16, 'x'),
      note: note(76, 40, 100),
      scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU),
      gap: knob('Note gap', 'Time between one note and the next', .08, .02, .8, 's'),
      chord: pct('Last chord', 'Adds more notes to the last one for a grand end', 0)
    }, 'Tone', {
      tone: pick('Tone', 'What the notes are played on', 'bell', TONE_MENU),
      ring: knob('Ring', 'How long each note keeps ringing', .6, .04, 4, 's'),
      glitter: pct('Glitter', 'Tiny high sparkles around the notes', 0),
      thump: pct('Thump', 'A soft low push under the first note', 0),
      wobble: pct('Wobble', 'Drifts out of tune like an old toy', 0),
      echo: pct('Echo', 'Repeats that fade away', 0),
      retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, f = figure(s.figure, s.notes, s.scale, x.rnd), last = f.length - 1, long = s.ring * (last ? 1.5 : 1), len = Math.min(12, last * s.gap + long * 1.25 + .05), b = D.buffer(x.n(len)), slack = s.wobble * .012, i, k, t;
      f.forEach(function (v, i) {
        var at = (i * s.gap + (s.wobble ? x.rnd() * slack * 4 : 0)) * sr, d = i === last ? long : s.ring;
        D.mix(b, strike(s.tone, hz(s.note + v), d, sr), at, i === last ? 1 : .8);
        if (i === last && s.chord > 0) [2, 4, SCALES[s.scale].length].forEach(function (up, j) { var top = 0; while (key(s.scale, top) < v) top++; D.mix(b, strike(s.tone, hz(s.note + (SCALES[s.scale].length < 5 ? key(s.scale, top + 1 + j) : key(s.scale, top + up))), d, sr), at + (j + 1) * .012 * sr, s.chord * .6); });
      });
      if (s.thump > 0) D.mix(b, drop(sr, 190, 70, .22, 5), 0, s.thump * 1.2);
      for (i = 0, k = Math.round(s.glitter * (6 + len * 14)); i < k; i++) { t = x.rnd(); D.mix(b, strike('glass', hz(s.note + 24 + key(s.scale, Math.floor(x.rnd() * 8))), .12 + x.rnd() * .2, sr), t * (last * s.gap + long * .5) * sr, .22 * (1 - t * .6)); }
      if (s.wobble > 0) b = warble(b, sr, function (t) { return s.wobble * (.0016 * (1 + Math.sin(t * 5.1)) + .004 * (1 + Math.sin(t * 1.3 + 1))); });
      if (s.retro > 0) D.crush(b, 11 - s.retro * 7, 1 + s.retro * 9);
      return s.echo > 0 ? D.echo(b, sr, .19, s.echo * .6, s.echo * .7, .2 + s.echo * 1.6) : b;
    }
  });
  maker({
    id: 'sparkle', name: 'Sparkle', group: 'Pickups and rewards', tip: 'A shower of tiny bells, for gems, fairies, stars and magic dust', loop: steady, seamless: true, loud: .75,
    settings: parts('Shower', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long the shower lasts when it plays once', 1.4, .2, 6, 's'),
      busy: knob('Sparkles', 'How many tiny bells each second', 24, 2, 70, 'per s'), climb: knob('Climb', 'The sparkles float up or fall down', 12, -30, 30, 'keys'),
      even: pct('Evenness', 'Scattered by chance, or in a steady row', .2)
    }, 'Tone', {
      note: note(88, 60, 106), spread: knob('Spread', 'How far apart the highest and lowest sparkles are', 14, 0, 30, 'keys'), scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU),
      ring: knob('Ring', 'How long each sparkle rings', .3, .03, 1.5, 's'), glass: pct('Glassiness', 'Soft and round, or sharp and glassy', .5), air: pct('Air', 'A breath of soft hiss around it', .15)
    }),
    make: function (s, x) {
      var sr = x.sr, T = s.steady ? 7 : s.length, n = x.n(s.steady ? T : T + s.ring), L = D.buffer(n), R = D.buffer(n), count = Math.max(1, Math.round(T * s.busy)), i, u, v, f, b, a, p, g, k;
      for (i = 0; i < count; i++) {
        u = lerp(x.rnd(), i / count, s.even); v = s.note + x.rnd() * s.spread + (s.steady ? 0 : s.climb * u); k = 0; while (key(s.scale, k) < v - 48) k++; f = hz(48 + key(s.scale, k)); if (f > 15000) f /= 2;
        a = (.35 + x.rnd() * .65) * (s.steady ? 1 : Math.min(1, u * 12 + .3) * Math.pow(1 - u * .85, 1.2)); p = x.rnd() * 1.4 - .7;
        b = D.modes(Math.round((s.ring * 1.2 + .01) * sr), sr, [{ f: f, a: 1, d: s.ring }, { f: f * 2.32, a: s.glass * .5, d: s.ring * .5 }, { f: f * 4.25, a: s.glass * .35, d: s.ring * .25 }]);
        D.fades([b], sr, .0006 + (1 - s.glass) * .006, .01); D.mix(L, b, u * T * sr, a * (1 - p) * .7, s.steady); D.mix(R, b, u * T * sr, a * (1 + p) * .7, s.steady);
      }
      if (s.air > 0) { g = ring(x, n / sr); b = D.filter(g.noise(), sr, 'high', Math.min(9000, hz(s.note) * 2.5), .7); u = g.drift(3); for (i = 0; i < g.N; i++) b[i] *= .3 + u[i]; b = g.cut(b); if (!s.steady) swell(b, sr, T * .2, T * .8); add(L, b, s.air * .35); add(R, b, s.air * .35); }
      return [L, R];
    }
  });

  /* ================= Buttons and menus ================= */
  maker({
    id: 'button', name: 'Button', group: 'Buttons and menus', tip: 'Clicks, taps, pops and beeps for menus, keyboards and switches', loud: .6,
    settings: parts('Press', {
      feel: pick('Feel', 'What the button seems to be made of', 'plastic', [['plastic', 'Plastic'], ['wood', 'Wood'], ['soft', 'Soft'], ['glass', 'Glass'], ['pop', 'Bubble'], ['beep', 'Beep']]),
      note: note(80, 40, 104), length: knob('Length', 'How long each tap rings', .07, .01, .5, 's'), click: pct('Click', 'The hard tick when it makes contact', .4), body: pct('Body', 'A low knock under the tap', .2)
    }, 'More taps', {
      taps: knob('Taps', 'How many taps are played', 1, 1, 24, 'x'), gap: knob('Tap gap', 'Time between taps', .09, .02, .4, 's'), step: knob('Step', 'Each tap moves lower or higher', 0, -12, 12, 'keys'), uneven: pct('Unevenness', 'Steady like a machine, or loose like fingers', 0)
    }, 'Finish', { retro: pct('Retro', 'Old game console crunch', 0) }),
    make: function (s, x) {
      var sr = x.sr, b = D.buffer(x.n(Math.min(10, (s.taps - 1) * s.gap * 1.25 + s.length * 1.3 + .04))), i, t = 0, f, d = s.length, v, n = Math.round((d * 1.2 + .01) * sr), a;
      for (i = 0; i < s.taps; i++) {
        f = hz(s.note + s.step * i + (x.rnd() - .5) * 7 * s.uneven); a = 1 - x.rnd() * .55 * s.uneven;
        if (s.feel === 'plastic') { v = D.modes(n, sr, [{ f: f, a: .6, d: d * .5 }, { f: f * 1.83, a: .5, d: d * .35 }, { f: f * 3.1, a: .4, d: d * .2 }, { f: f * 4.7, a: .25, d: d * .12 }]); add(v, D.multiply(D.filter(D.noise(n, x.rnd), sr, 'band', Math.min(9000, f * 2.4), 1.5), D.decay(n, sr, d * .25)), .7); }
        else if (s.feel === 'wood') v = D.modes(n, sr, [{ f: f * .5, a: 1, d: d }, { f: f * 1.37, a: .5, d: d * .4 }, { f: f * 2.71, a: .25, d: d * .15 }]);
        else if (s.feel === 'glass') v = D.modes(n, sr, [{ f: f, a: 1, d: d }, { f: f * 2.32, a: .5, d: d * .6 }, { f: f * 4.25, a: .3, d: d * .3 }]);
        else if (s.feel === 'pop') v = drop(sr, f * .45, f * 1.1, d, 3, .003);
        else if (s.feel === 'beep') v = D.multiply(D.osc(n, sr, 'square', f), D.points(n, sr, [[0, 0], [.002, .5], [d * .75, .4], [d, 0]]));
        else v = D.multiply(D.osc(n, sr, 'sine', f), D.decay(n, sr, d, .005));
        D.mix(b, v, t * sr, a);
        if (s.click > 0) D.mix(b, puff(x, .006 + .006 * x.rnd(), 3800 + x.rnd() * 2500 * s.uneven, .8), t * sr, a * s.click * 4);
        if (s.body > 0) D.mix(b, drop(sr, 260, 120, .05, 3), t * sr, a * s.body);
        t += s.gap * (1 + (x.rnd() * 1.1 - .55) * s.uneven);
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 10);
      return b;
    }
  });

  /* ================= Movement ================= */
  maker({
    id: 'hop', name: 'Jump and dash', group: 'Movement', tip: 'Cartoon jumps, bounces, springs, dashes and landings',
    settings: parts('Movement', {
      note: note(57, 30, 90), height: knob('Height', 'How far the pitch rises or falls', 14, -30, 36, 'keys'), length: knob('Length', 'How long the move takes', .28, .06, 1.5, 's'),
      kicks: knob('Kicks', 'One jump, or more in a row', 1, 1, 5, 'x'), gap: knob('Kick gap', 'Time between kicks', .13, .04, .6, 's')
    }, 'Sound', {
      tone: pct('Tone', 'The sung part of the jump', .8), buzz: pct('Buzz', 'Round and soft, or buzzy like a toy', .15), spring: pct('Spring', 'Boings like a coil', 0),
      air: pct('Air', 'The rush of wind', .3), airTone: pct('Air tone', 'Low and heavy wind, or thin and quick', .5), push: pct('Push', 'A soft thump as the feet leave the ground', .3), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, one = s.length * (1 + s.spring * .8), b = D.buffer(x.n(one + (s.kicks - 1) * s.gap + .06)), n = Math.round(one * sr), k, base = 220 * Math.pow(12, s.airTone);
      function pitch(up) { return function (t) { var u = t / one, w = s.spring * Math.sin(TAU * (9 * t + 26 * t * t / one)) * Math.exp(-u * 2.4) * 5; return clamp(hz(s.note + up + s.height * (1 - Math.pow(1 - Math.min(1, u * (1 + s.spring)), 1.8)) + w), 20, 9000); }; }
      for (k = 0; k < s.kicks; k++) {
        var f = pitch(k * 3), g = Math.pow(.92, k), v = D.osc(n, sr, 'triangle', f), at = k * s.gap * sr, w;
        if (s.buzz > 0) { w = D.osc(n, sr, 'pulse', f, { width: .3 }); D.filter(w, sr, 'low', function (t) { return f(t) * (2 + s.buzz * 9); }, .8); for (var i = 0; i < n; i++) v[i] = v[i] * (1 - s.buzz * .7) + w[i] * s.buzz * .6; }
        D.multiply(v, D.points(n, sr, [[0, 0], [.006, 1], [one * .35, .8], [one, 0]], 1.3)); D.mix(b, v, at, s.tone * g);
        if (s.air > 0) { w = D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { var u = t / one; return base * (.6 + 1.9 * Math.sin(Math.PI * Math.pow(u, .7)) * (s.height < 0 ? .7 : 1)); }, 1.1); D.multiply(w, D.points(n, sr, [[0, 0], [one * .22, 1], [one, 0]], 1.8)); D.mix(b, w, at, s.air * g * 2.2); }
        if (s.push > 0) { D.mix(b, drop(sr, 150, 60, .1, 4), at, s.push * 1.3 * g); D.mix(b, puff(x, .03, 900, .8), at, s.push * .7 * g); }
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 12);
      return b;
    }
  });
  maker({
    id: 'jet', name: 'Air and steam', group: 'Movement', tip: 'Gliding air, steam, gas leaks, thrusters and whispering wind', loop: steady, seamless: true, loud: .8,
    settings: parts('Flow', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it lasts when it plays once', 1.2, .1, 6, 's'), burst: pct('Burst', 'Starts softly, or with a sudden rush', .4),
      gusts: pct('Gusts', 'Swells up and down by itself', .4), gustRate: knob('Gust speed', 'How often it swells', .8, .1, 8, 'per s', .1), puffs: knob('Puffs', 'Chops the air into puffs, 0 for none', 0, 0, 16, 'per s', .5)
    }, 'Tone', {
      tone: pct('Tone', 'Deep and wide, or thin and sharp', .5), focus: pct('Focus', 'Open air, or squeezed through a gap', .25), whistle: pct('Whistle', 'A singing edge in the air', 0),
      rumble: pct('Rumble', 'Low roar under the air', .15), hiss: pct('Hiss', 'Fine high spray on top', .2), flutter: pct('Flutter', 'Flaps like cloth or wings', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), d2 = g.drift(s.gustRate * 2), base = 160 * Math.pow(38, s.tone), i, fl = g.lfo(s.puffs || 1, .75), fw = g.drift(26);
      function cut(k) { return function (t) { i = Math.min(g.N - 1, Math.round(t * sr)); return clamp(base * k * Math.pow(2, (d2[i] - .5) * (.2 + s.gusts * 2.2)), 60, 14000); }; }
      var b = D.filter(g.noise('pink'), sr, 'band', cut(1), .5 + s.focus * s.focus * 9), w;
      D.gain(b, 1.6 + s.focus * 2);
      if (s.whistle > 0) { w = D.filter(g.noise(), sr, 'band', cut(1.5), 34); D.filter(w, sr, 'band', cut(1.5), 14); add(b, w, s.whistle * 5); }
      if (s.rumble > 0) add(b, D.filter(D.filter(g.noise('brown'), sr, 'low', 210, .8), sr, 'high', 55, .7), s.rumble * 1.5);
      if (s.hiss > 0) add(b, D.filter(g.noise(), sr, 'high', 5200, .7), s.hiss * .45);
      for (i = 0; i < g.N; i++) { w = 1 - s.gusts * .9 * (1 - d2[i] * d2[i]); if (s.flutter) w *= 1 - s.flutter * .85 * (1 - fw[i]); if (s.puffs) w *= Math.pow(.5 + .5 * fl(i / sr), 1.5) * .95 + .05; b[i] *= w; }
      b = g.cut(b);
      if (!s.steady) { w = s.length; D.multiply(b, D.points(b.length, sr, [[0, 0], [Math.min(w * .4, .003 + (1 - s.burst) * w * .4), 1], [w, 0]], 1 + s.burst * 2.2)); }
      return b;
    }
  });

  /* ================= Weapons ================= */
  maker({
    id: 'laser', name: 'Laser', group: 'Weapons', tip: 'Zaps, blasters and plasma shots, from a tiny toy to a heavy cannon',
    settings: parts('Shot', {
      note: note(88, 45, 106), drop: knob('Drop', 'How far the pitch falls during the shot', 34, -24, 60, 'keys'), snap: pct('Snap', 'Falls evenly, or all at once', .5), length: knob('Length', 'How long one shot rings', .22, .04, 1.5, 's'),
      shots: knob('Shots', 'How many shots are fired', 1, 1, 12, 'x'), gap: knob('Shot gap', 'Time between shots', .11, .03, .5, 's')
    }, 'Tone', {
      buzz: pct('Buzz', 'Clean whistle, or a harsh electric edge', .4), body: pct('Body', 'A thicker second beam below', .3), fizz: pct('Fizz', 'Hissing plasma around the beam', .15), punch: pct('Punch', 'Kick at the start of each shot', .35),
      echo: pct('Echo', 'Bounces between far walls', 0), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, n = Math.round(s.length * sr), b = D.buffer(x.n((s.shots - 1) * s.gap + s.length + .12)), k, i, t, q = lerp(1.2, 14, s.snap * s.snap), full = 1 - Math.exp(-q);
      for (k = 0; k < s.shots; k++) {
        var p = 0, m = 0, p2 = 0, v = D.buffer(n), off = (x.rnd() - .5) * (s.shots > 1 ? 1.4 : 0), f, w, e, lp = 0, h, hy = 0, idx, fold;
        for (i = 0; i < n; i++) {
          t = i / n; f = Math.min(12000, hz(s.note + off - s.drop * (1 - Math.exp(-q * t)) / full)); e = Math.min(1, i / 40) * Math.pow(1 - t, 1.5);
          p += f / sr; m += f * 1.503 / sr; p2 += f * .4985 / sr; fold = clamp(6000 / f, .15, 1); idx = s.buzz * 5 * (1 - t * .5) * fold;
          w = Math.sin(TAU * p + idx * Math.sin(TAU * m)); if (s.body > 0) w = (w + s.body * Math.sin(TAU * p2 + idx * .6 * Math.sin(TAU * p))) / (1 + s.body * .5);
          h = x.rnd() * 2 - 1; hy = h - lp; lp += (h - lp) * .35;
          v[i] = (w * (1 - s.fizz * .45) + hy * s.fizz * (.5 + .5 * w)) * e;
        }
        D.mix(b, v, k * s.gap * sr, .8); if (s.punch > 0) { D.mix(b, drop(sr, 320, 55, .1, 6), k * s.gap * sr, s.punch * 1.2); D.mix(b, puff(x, .018, 2600, .7), k * s.gap * sr, s.punch); }
      }
      if (s.retro > 0) D.crush(b, 10 - s.retro * 7, 1 + s.retro * 12);
      return s.echo > 0 ? D.echo(b, sr, .13, s.echo * .65, s.echo * .7, .2 + s.echo * 1.2) : b;
    }
  });
  maker({
    id: 'explosion', name: 'Explosion', group: 'Weapons', tip: 'Blasts from a small pop to a huge bomb, near or far away', loud: function (s) { return 1.05 + s.size * .35; },
    settings: parts('Blast', {
      size: pct('Size', 'A small charge, or a giant bomb', .55), crack: pct('Crack', 'The sharp snap at the very start', .5), body: pct('Boom', 'The deep push you feel in your chest', .6), fire: pct('Fire', 'Roaring flames after the blast', .35),
      blasts: knob('Blasts', 'One bang, or several close together', 1, 1, 8, 'x'), grit: pct('Grit', 'Clean, or torn and overloaded', .35)
    }, 'After', {
      rumble: pct('Rumble', 'How long the ground keeps shaking', .5), debris: pct('Debris', 'Stones and bits that rain down', .3), distance: pct('Distance', 'Right here, or far over the hills', 0), retro: pct('Retro', 'Old game console crunch', 0)
    }),
    make: function (s, x) {
      var sr = x.sr, big = lerp(.3, 1, s.size), body = .22 + s.size * 1.1, tail = body + s.rumble * (.6 + s.size * 3), len = tail + .15 + (s.blasts > 1 ? .5 : 0), n = x.n(len), L = D.buffer(n), R, k, i, t, near = 1 - s.distance, open = near * near;
      for (k = 0; k < s.blasts; k++) {
        var at = k ? (.06 + x.rnd() * .5) * sr : 0, a = k ? .45 + x.rnd() * .4 : 1, m = Math.min(n, Math.round(body * 1.3 * sr)), hi = lerp(9000, 4200, s.size) * (.12 + .88 * open), lo = lerp(420, 110, s.size), b = D.noise(m, x.rnd);
        D.filter(b, sr, 'low', function (t) { return lo + hi * Math.exp(-t * 9 / body); }, .9); D.multiply(b, D.decay(m, sr, body * 1.25, .001 + s.distance * .05)); D.gain(b, 1.7); D.drive(b, s.grit * .5); D.mix(L, b, at, a);
        if (s.crack > 0) { D.mix(L, puff(x, .02 + s.size * .03, 1500, .5, .0004, 'high'), at, a * s.crack * 1.6 * open); D.mix(L, puff(x, .008, 5000, .6, .0003), at, a * s.crack * 2 * open); }
        if (s.body > 0) { b = drop(sr, lerp(210, 105, s.size), lerp(62, 31, s.size), .25 + s.size * 1.1, 6, .002 + s.distance * .02); D.drive(b, .06 + s.grit * .15); D.mix(L, b, at, a * s.body * 1.25); }
      }
      R = L.slice();
      [L, R].forEach(function (ch) {
        var b, d, i, j, c;
        if (s.rumble > 0) { b = D.filter(D.noise(n, x.rnd, 'brown'), sr, 'low', function (t) { return 90 + 420 * near * Math.exp(-t * 2.2 / tail); }, .8); d = D.drift(n, sr, 7, x.rnd); for (i = 0; i < n; i++) { t = i / sr; b[i] *= (.35 + d[i]) * Math.min(1, t * 25) * Math.exp(-t * 4.2 / tail); } add(ch, b, s.rumble * 1.9); }
        if (s.fire > 0) { b = D.filter(D.noise(n, x.rnd, 'pink'), sr, 'band', function (t) { return (380 + 900 * Math.exp(-t * 3 / tail)) * (.5 + near * .7); }, .6); d = D.drift(n, sr, 15, x.rnd); for (i = 0; i < n; i++) { t = i / sr; b[i] *= (.2 + d[i] * d[i] * 1.3) * Math.min(1, t * 14) * Math.exp(-t * 5 / (body * .6 + tail * .4)); } add(ch, b, s.fire * 1.3 * (.35 + near * .65)); }
        if (s.debris > 0) for (j = 0, c = Math.round(s.debris * (14 + 46 * s.size)); j < c; j++) { t = Math.pow(x.rnd(), 1.4); i = (.1 + t * Math.max(.2, tail * .85)) * sr; d = 500 + x.rnd() * x.rnd() * 5200; b = puff(x, .012 + x.rnd() * .05, d, 2.5); if (x.rnd() < .5) add(b, D.modes(b.length, sr, [{ f: d * .55, a: .6, d: .03 }, { f: d * 1.21, a: .3, d: .02 }]), 1); D.mix(ch, b, i, s.debris * (1 - t * .8) * (.1 + x.rnd() * .5) * (.25 + near * .75)); }
        if (s.distance > 0) D.filter(ch, sr, 'low', 11000 * Math.pow(.045, s.distance), .6);
        if (s.retro > 0) D.crush(ch, 9 - s.retro * 6, 1 + s.retro * 16);
        swell(ch, sr, 0, len * .25, 1.2);
      });
      return [L, R];
    }
  });
  maker({
    id: 'bubble-blaster', name: 'Bubble blaster', group: 'Weapons', tip: 'A toy gun that spits wobbly bubbles which pop',
    settings: parts('Shot', {
      bubbles: knob('Bubbles', 'How many bubbles come out', 6, 1, 24, 'x'), pace: knob('Pace', 'How quickly they follow each other', 18, 3, 40, 'per s'), size: pct('Size', 'Tiny beads, or big wobbly balls', .45), spread: pct('Variety', 'All the same, or every size', .5)
    }, 'Sound', {
      rise: knob('Rise', 'How far each bubble slides up', 12, 0, 30, 'keys'), puff: pct('Puff', 'The push of air that blows them out', .4), pops: pct('Pops', 'Bubbles bursting afterwards', .5), wet: pct('Wetness', 'Dry toy, or dripping soap', .4)
    }),
    make: function (s, x) {
      var sr = x.sr, span = s.bubbles / s.pace, b = D.buffer(x.n(span + .55)), i, f, d, t, base = 1500 * Math.pow(.13, s.size);
      for (i = 0; i < s.bubbles; i++) {
        t = i / s.pace * (1 + (x.rnd() - .5) * .3); f = base * Math.pow(2, (x.rnd() - .4) * 2 * s.spread); d = .05 + 34 / f + s.wet * .03; D.mix(b, drop(sr, f, f * Math.pow(2, s.rise / 12), d, 1.3, .004), t * sr, .6 + x.rnd() * .4);
        if (s.wet > 0) D.mix(b, drop(sr, f * 2.1, f * 3.4, d * .5, 1.2, .002), (t + .012) * sr, s.wet * .4);
        if (x.rnd() < s.pops * 1.2) { t += .12 + x.rnd() * .3; D.mix(b, puff(x, .012, Math.min(8000, f * 4.5), 1.4), t * sr, s.pops * 1.3); D.mix(b, drop(sr, f * 3.2, f * 1.8, .025, 3, .0008), t * sr, s.pops * .5); }
      }
      if (s.puff > 0) { d = D.filter(D.noise(x.n(span * .6 + .16), x.rnd), sr, 'band', function (t) { return 500 + 1100 * Math.exp(-t * 9); }, .9); D.mix(b, D.multiply(d, D.decay(d.length, sr, d.length / sr, .006)), 0, s.puff * 1.1); }
      return b;
    }
  });
  maker({
    id: 'poof', name: 'Poof', group: 'Creatures', tip: 'Soft clouds of smoke, spores or powder, and critters that vanish',
    settings: parts('Cloud', {
      size: pct('Size', 'A pinch of dust, or a big cloud', .45), length: knob('Length', 'How long the cloud hangs in the air', .5, .08, 2.5, 's'), soft: pct('Softness', 'A sudden puff, or a slow breath', .35), powder: pct('Powder', 'Grainy specks inside the cloud', .4)
    }, 'Extras', {
      pop: pct('Pop', 'A round pop at the start', .4), twinkle: pct('Twinkle', 'Little stars left behind', 0), daze: pct('Daze', 'A dizzy wobble that hangs in the cloud', 0), puffs: knob('Puffs', 'How many clouds follow each other', 1, 1, 6, 'x')
    }),
    make: function (s, x) {
      var sr = x.sr, gap = Math.min(.16, s.length * .4), n = x.n(s.length + (s.puffs - 1) * gap + (s.twinkle > 0 ? .35 : 0) + .03), b = D.buffer(n), m = Math.round(s.length * sr), k, i, v, g, w, top = 5200 * Math.pow(.2, s.size);
      for (k = 0; k < s.puffs; k++) {
        v = D.noise(m, x.rnd, 'pink'); D.filter(v, sr, 'low', function (t) { return top * (.18 + Math.exp(-t * 5 / s.length)); }, .7); D.filter(v, sr, 'high', 90 + 250 * (1 - s.size), .7);
        D.multiply(v, D.points(m, sr, [[0, 0], [.004 + s.soft * s.length * .3, 1], [s.length, 0]], 2.6)); D.mix(b, v, k * gap * sr, 1.6 * Math.pow(.8, k));
        if (s.pop > 0) D.mix(b, drop(sr, lerp(700, 260, s.size), lerp(260, 80, s.size), .09 + s.size * .07, 3, .002), k * gap * sr, s.pop * .9 * Math.pow(.8, k));
      }
      for (i = 0, g = Math.round(s.powder * s.length * 260); i < g; i++) { w = Math.pow(x.rnd(), 1.5); D.mix(b, puff(x, .003 + x.rnd() * .006, 2500 + x.rnd() * 5500, 1.5), w * s.length * sr, s.powder * .4 * (1 - w)); }
      for (i = 0, g = Math.round(s.twinkle * 9); i < g; i++) D.mix(b, strike('glass', hz(88 + key('bright', Math.floor(x.rnd() * 9))), .25, sr), (.05 + i / g * s.length * .8) * sr, s.twinkle * .22);
      if (s.daze > 0) { v = D.osc(m, sr, 'sine', function (t) { return 520 * (1 - .35 * t / s.length) * (1 + .09 * Math.sin(TAU * 6.5 * t)); }); add(v, D.osc(m, sr, 'sine', function (t) { return 737 * (1 - .35 * t / s.length) * (1 + .09 * Math.sin(TAU * 5.1 * t)); }), .7); swell(v, sr, s.length * .2, s.length * .7); D.mix(b, v, 0, s.daze * .4); }
      return b;
    }
  });
  /* Electric arcs written into b between two times. rate is the hum of the current. */
  function arcs(b, x, from, to, count, rate, wrap, level, thin) {
    var sr = x.sr, k, t, d, p, v, m, i;
    for (k = 0; k < count; k++) {
      t = from + (to - from) * (thin ? Math.pow(x.rnd(), 1 + thin) : x.rnd()); d = .012 + x.rnd() * x.rnd() * .16; v = (.25 + x.rnd() * .75) * level * (thin ? 1 - .7 * (t - from) / (to - from) : 1);
      for (p = 0; p < d; p += (1 / rate) * (.7 + x.rnd() * .6)) { m = Math.round((.0012 + x.rnd() * .003) * sr); var a = (x.rnd() < .5 ? -1 : 1) * v * (.4 + .6 * x.rnd()), g = D.buffer(m); for (i = 0; i < m; i++) g[i] = (x.rnd() * 1.4 - .7 + (i < 6 ? 1 : 0)) * Math.exp(-5 * i / m); D.mix(b, g, (t + p) * sr, a, wrap); }
    }
  }
  maker({
    id: 'zap', name: 'Electricity', group: 'Magic', tip: 'Crackling arcs, shocks and buzzing wires', loop: steady, seamless: true,
    settings: parts('Spark', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long it lasts when it plays once', .7, .08, 4, 's'), arcs: knob('Arcs', 'How many crackles each second', 26, 1, 80, 'per s'), buzz: pct('Buzz', 'The hum of the current between crackles', .35), rate: knob('Buzz speed', 'Slow rough current, or a fast whine', 110, 40, 400, 'Hz')
    }, 'Tone', { bright: pct('Brightness', 'Dull sparks, or razor sharp', .6), snap: pct('Snap', 'One loud crack at the start', .7), boom: pct('Boom', 'Thunder under the crack', .3) }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 7 : s.length + .1), b = D.buffer(g.n), T = s.steady ? g.T : s.length, w, i, d, c = 700 * Math.pow(7, s.bright);
      arcs(b, x, 0, T, Math.max(1, Math.round(s.arcs * T)), s.rate, s.steady, 1, s.steady ? 0 : .8);
      if (!s.steady && s.snap > 0) { D.mix(b, puff(x, .05, 1200, .5, .0003, 'high'), 0, s.snap * 2.4); arcs(b, x, 0, .06, 8, s.rate * 2, false, s.snap * 1.6); }
      b = g.tile(b); w = b.slice(); D.filter(b, sr, 'band', c, .6); D.filter(w, sr, 'high', 2500 + 3500 * s.bright, .7); for (i = 0; i < g.N; i++) b[i] = b[i] * 1.8 + w[i] * (.25 + s.bright * .6);
      if (s.buzz > 0) { d = g.drift(18); w = g.tone('saw', s.rate); add(w, g.tone('saw', s.rate * 2.01), .6); D.filter(w, sr, 'band', c * .55, .8); for (i = 0; i < g.N; i++) b[i] += w[i] * s.buzz * (.15 + d[i] * d[i]) * 1.3; }
      b = g.cut(b); if (!s.steady) { for (i = 0; i < b.length; i++) b[i] *= Math.pow(Math.max(0, 1 - i / b.length), 1.1); D.mix(b, drop(sr, 160, 42, Math.min(.5, s.length + .05), 5), 0, s.boom * 1.6 * s.snap + s.boom * .3); }
      return b;
    }
  });

  /* ================= Magic ================= */
  maker({
    id: 'spell', name: 'Spell', group: 'Magic', tip: 'Magic that gathers, strikes and fades: light, fire, ice, storm, shadow or wind',
    settings: parts('Magic', {
      kind: pick('Element', 'What the magic is made of', 'light', [['light', 'Light'], ['fire', 'Fire'], ['ice', 'Ice'], ['storm', 'Storm'], ['shadow', 'Shadow'], ['wind', 'Wind']]),
      note: note(64, 36, 88), charge: knob('Charge', 'How long the magic gathers before it strikes', .35, 0, 2.5, 's'), tail: knob('Tail', 'How long it glows afterwards', 1, .1, 4, 's')
    }, 'Feel', {
      power: pct('Power', 'How hard it strikes', .5), weight: pct('Weight', 'Adds low, heavy force', .3), glow: pct('Glow', 'A soft singing chord inside', .5), dust: pct('Details', 'Sparks, crackles or splinters around it', .5), swirl: pct('Swirl', 'Turns and flutters in the air', .35)
    }),
    make: function (s, x) {
      var sr = x.sr, c = s.charge, len = c + s.tail + .12, n = x.n(len), b = D.buffer(n), at = c * sr, m = x.n(s.tail + .1), T = m / sr, k = s.kind, f = hz(s.note), i, t, v, w, d, q, rate = 3 + s.swirl * 9;
      var scale = { light: 'major', fire: 'minor', ice: 'dreamy', storm: 'mystery', shadow: 'clash', wind: 'bright' }[k];
      if (c > .02) {                                             // gathering
        q = Math.round(at); w = D.filter(D.noise(q, x.rnd), sr, 'band', function (t) { return clamp(f * (1 + 7 * Math.pow(t / c, 2)), 100, 11000); }, k === 'fire' || k === 'shadow' ? 1 : 2.5);
        v = D.osc(q, sr, k === 'shadow' ? 'saw' : 'sine', function (t) { return f * Math.pow(2, (k === 'shadow' ? 1 - t / c : t / c) - 1); }); add(v, D.osc(q, sr, 'sine', function (t) { return f * 1.503 * Math.pow(2, t / c - 1); }), .7);
        if (k === 'shadow') D.filter(v, sr, 'low', f * 2.5, 1);
        for (i = 0; i < q; i++) { t = i / q; b[i] = (w[i] * .9 + v[i] * s.glow * .5) * Math.pow(t, 1.7) * (1 - s.swirl * .6 * (.5 + .5 * Math.sin(TAU * rate * t * c * (1 + t * 1.5)))) * Math.min(1, (q - i) / 200) * .8; }
      }
      if (s.power > 0) { D.mix(b, puff(x, .1 + s.power * .15, k === 'fire' || k === 'shadow' ? 650 : 1900, .6, .002), at, s.power * 1.5); D.mix(b, drop(sr, 260, 60, .16 + s.weight * .3, 5), at, s.power * (.4 + s.weight)); }
      if (s.weight > 0) { v = D.osc(m, sr, 'sine', function (t) { return hz(s.note - 24) * (1 - .15 * t / T); }); D.multiply(v, D.decay(m, sr, T * 1.1, .015)); D.mix(b, v, at, s.weight * .8); }
      if (s.glow > 0) {                                          // chord
        w = D.buffer(m); SCALES[scale].slice(0, 4).concat(12).forEach(function (st, j) { var sh = k === 'shadow' ? 'saw' : k === 'fire' ? 'triangle' : 'sine', r = Math.pow(2, st / 12), bend = k === 'shadow' ? -.12 : k === 'light' ? .012 : 0; add(w, D.osc(m, sr, sh, function (t) { return f * r * (1 + bend * t / T + .004 * Math.sin(TAU * (4.5 + j * .4) * t)); }, { phase: j * .23 }), .3); });
        if (k === 'shadow') D.filter(w, sr, 'low', function (t) { return f * (1.2 + 5 * Math.exp(-t * 3 / T)); }, 2); D.multiply(w, D.decay(m, sr, T * 1.15, k === 'light' || k === 'wind' ? .05 + T * .08 : .012)); D.mix(b, w, at, s.glow * (k === 'fire' ? .5 : .9));
      }
      if (k === 'fire') { w = D.noise(m, x.rnd, 'pink'); d = D.drift(m, sr, 14, x.rnd); D.filter(w, sr, 'low', function (t) { return 350 + 4200 * Math.exp(-t * 3.5 / T); }, 1); for (i = 0; i < m; i++) { t = i / m; w[i] *= (.35 + d[i] * d[i]) * Math.min(1, i / 300) * Math.pow(1 - t, 1.6); } D.mix(b, w, at, 2.4); }
      if (k === 'wind' || k === 'shadow' || k === 'light') { w = D.noise(m, x.rnd); q = k === 'wind' ? 3 : 1.4; D.filter(w, sr, 'band', function (t) { return clamp(f * (k === 'wind' ? 2.6 : k === 'light' ? 9 : 1.6) * (1 + .55 * Math.sin(TAU * rate * .35 * t)), 80, 12000); }, q); D.multiply(w, D.points(m, sr, [[0, 0], [T * .12, 1], [T, 0]], 1.8)); D.mix(b, w, at, k === 'wind' ? 2.4 : k === 'light' ? .16 : .8); }
      if (s.dust > 0) {
        if (k === 'storm') { v = D.buffer(m); arcs(v, x, 0, T * .85, Math.round(8 + s.dust * 40 * Math.min(2, T)), 130, false, 1, .9); D.filter(v, sr, 'high', 900, .7); D.mix(b, v, at, .5 + s.dust); D.mix(b, puff(x, .04, 1500, .5, .0004, 'high'), at, s.dust * 1.6); }
        else for (i = 0, q = Math.round(s.dust * ({ light: 16, ice: 40, fire: 50, shadow: 12, wind: 8 }[k]) * Math.min(3, .5 + T)); i < q; i++) {
          t = Math.pow(x.rnd(), k === 'ice' ? 2 : 1.3); d = at + t * T * .85 * sr; v = (1 - t * .75) * s.dust;
          if (k === 'fire') D.mix(b, puff(x, .003 + x.rnd() * .01, 900 + x.rnd() * 4500, 1.2), d, v * (.3 + x.rnd()) * .9);
          else if (k === 'shadow') D.mix(b, puff(x, .08 + x.rnd() * .15, 900 + x.rnd() * 1600, 5, .03), d, v * 1.1);
          else if (k === 'ice') { w = 1900 * Math.pow(4.5, x.rnd()); D.mix(b, D.modes(Math.round(.22 * sr), sr, [{ f: w, a: .5, d: .05 + x.rnd() * .15 }, { f: w * 1.73, a: .35, d: .06 }]), d, v * .5); if (i & 1) D.mix(b, puff(x, .004, 6000, 1), d, v * .9); }
          else D.mix(b, strike(k === 'wind' ? 'soft' : 'glass', f * Math.pow(2, 2 + key(scale, Math.floor(i / q * 7 + x.rnd() * 3)) / 12) % 12000, .3 + x.rnd() * .3, sr), at + (i + x.rnd()) / q * T * .75 * sr, v * .28);
        }
      }
      if (s.swirl > 0) for (i = Math.round(at); i < n; i++) b[i] *= 1 - s.swirl * .5 * (.5 + .5 * Math.sin(TAU * rate * (i - at) / sr));
      return swell(b, sr, .001, Math.min(.2, s.tail * .5));
    }
  });
  maker({
    id: 'portal', name: 'Portal', group: 'Magic', tip: 'A swirling gateway that hums and turns without end', loop: true, seamless: true,
    settings: parts('Gate', {
      note: note(40, 26, 64), swirl: knob('Swirl speed', 'How fast the magic turns', .5, .1, 6, 'per s', .1), depth: pct('Swirl depth', 'A gentle sway, or a strong whirl', .6), pull: pct('Pull', 'A slow breath that draws you in', .3)
    }, 'Tone', { hum: pct('Hum', 'The deep singing core', .7), glow: pct('Glow', 'High shimmering notes', .4), air: pct('Air', 'Wind rushing round the edge', .45), unease: pct('Unease', 'Pure and safe, or sour and wrong', .1), edge: pct('Edge', 'Smooth, or sharp and whistling', .35) }),
    make: function (s, x) {
      var g = ring(x, 9), sr = x.sr, f = hz(s.note), sp = s.swirl, pull = g.lfo(.22), core = D.buffer(g.N), i;
      [[1, .8], [1.0045, .7], [2.003, .45], [lerp(1.5, 1.42, s.unease), .5], [3 * lerp(1, 1.06, s.unease), .25]].forEach(function (p, j) { add(core, g.tone(j < 2 ? 'saw' : 'triangle', f * p[0], { phase: j * .31 }), p[1] * .5); });
      var glow = [4, 6, 8, 9, 12].map(function (r, j) { return { b: g.tone('sine', Math.min(6000, f * r * (1 + (j - 2) * .004 * (1 + s.unease * 9)))), l: g.lfo(.15 + j * .11 + sp * .3, j * .2) }; }), sub = g.tone('sine', f * .5);
      return [0, .27].map(function (ph) {
        var turn = g.lfo(sp, ph), o = D.filter(core.slice(), sr, 'low', function (t) { return f * (2.6 + 6 * s.edge) * Math.pow(2, turn(t) * s.depth * 1.5); }, .8 + s.edge * 7), w = D.filter(g.noise('pink'), sr, 'band', function (t) { return 700 * Math.pow(2, turn(t + .1) * s.depth * 1.7 + s.edge); }, 1 + s.edge * 3), t, v, l = 1;
        for (i = 0; i < g.N; i++) {
          t = i / sr; if ((i & 31) === 0) { l = 1 - s.pull * .75 * (.5 + .5 * pull(t)); }
          v = (o[i] + sub[i] * .4) * s.hum + w[i] * s.air * 1.9 * (1 - s.depth * .4 + s.depth * .4 * turn(t)); o[i] = v * l;
        }
        if (s.glow > 0) glow.forEach(function (q, j) { for (i = 0; i < g.N; i++) { v = .5 + .5 * q.l(i / sr + ph); o[i] += q.b[i] * v * v * s.glow * .13; } });
        return g.cut(o);
      });
    }
  });
  maker({
    id: 'warp', name: 'Teleport', group: 'Magic', tip: 'A swarm of tones that rushes up or down, for teleports, power ups and slow motion',
    settings: parts('Journey', {
      note: note(50, 30, 90), travel: knob('Travel', 'How far the tones rush down or up', 36, -60, 60, 'keys'), length: knob('Length', 'How long the journey takes', .9, .1, 5, 's'), curve: pct('Speeding up', 'Steady, or faster and faster', .5), arrive: pct('Arrival', 'A thump and flash at the end', .5)
    }, 'Tone', {
      swarm: knob('Swarm', 'How many tones travel together', 7, 1, 14, 'x'), spread: pct('Spread', 'Tones close together, or far apart', .5), flutter: pct('Flutter', 'Chops the tones into quick bits', .5), rate: knob('Flutter speed', 'How quick the chopping is', 22, 3, 60, 'per s'), air: pct('Air', 'Rushing wind around you', .35), buzz: pct('Buzz', 'Pure tones, or bright and electric', .2)
    }),
    make: function (s, x) {
      var sr = x.sr, n = x.n(s.length), b = D.buffer(x.n(s.length + .1 + s.arrive * .55)), body = D.buffer(n), j, i, u, c = 1 + s.curve * 2.2, w, p = 0;
      function go(t) { return s.travel * Math.pow(Math.min(1, t / s.length), c); }
      for (j = 0; j < s.swarm; j++) { var off = j * (.15 + s.spread * 6.85) + x.rnd() * .2, late = x.rnd() * .12 * s.length; add(body, D.osc(n, sr, s.buzz > .5 ? 'saw' : 'sine', (function (off, late) { return function (t) { return clamp(hz(s.note + off + go(Math.max(0, t - late))), 40, 13000); }; })(off, late), { phase: x.rnd() }), 1 / (1 + j * .25)); if (s.buzz > 0 && s.buzz <= .5) add(body, D.osc(n, sr, 'saw', (function (off) { return function (t) { return clamp(hz(s.note + off + go(t)), 40, 13000); }; })(off)), s.buzz * .6 / (1 + j * .3)); }
      D.gain(body, 1.2 / Math.sqrt(s.swarm));
      for (i = 0; i < n; i++) { u = i / n; p += s.rate * (1 + u * s.curve) / sr; w = .5 + .5 * Math.sin(TAU * p); body[i] *= 1 - s.flutter * (1 - w * w); }
      if (s.air > 0) add(body, D.filter(D.noise(n, x.rnd), sr, 'band', function (t) { return clamp(hz(s.note + 28 + go(t) * .8), 100, 12000); }, 1.6), s.air * 1.3);
      for (i = 0; i < n; i++) { u = i / n; body[i] *= Math.min(1, u * 8) * (s.travel >= 0 ? .35 + .65 * u : 1 - .6 * u) * Math.min(1, (1 - u) * 12); }
      D.mix(b, body, 0, 1);
      if (s.arrive > 0) { D.mix(b, drop(sr, 240, 55, .3, 5), n * .985, s.arrive * 1.1); D.mix(b, puff(x, .3, 2600, .6, .002), n * .985, s.arrive * .9); D.mix(b, strike('glass', clamp(hz(s.note + s.travel), 300, 3000), .5, sr), n * .985, s.arrive * .4); }
      return b;
    }
  });

  /* ================= Machines ================= */
  maker({
    id: 'hum', name: 'Hum', group: 'Machines', tip: 'Steady electric hums: fridges, lamps, power boxes, ships and force fields', loop: true, seamless: true, loud: .7,
    settings: parts('Hum', {
      note: note(35, 24, 72), buzz: pct('Buzz', 'A round hum, or a harsh electric buzz', .3), thick: pct('Thickness', 'One voice, or several that slowly beat', .4), whine: pct('Whine', 'A thin high tone from old electronics', .05), air: pct('Air', 'Soft fan noise around it', .2)
    }, 'Movement', {
      throb: pct('Throb', 'Swells in and out', .1), rate: knob('Throb speed', 'How often it swells', 1, .1, 16, 'per s', .1), sweep: pct('Sweep', 'A moving shine that passes through the hum', 0), rattle: pct('Rattle', 'Loose parts that shiver', 0)
    }),
    make: function (s, x) {
      var g = ring(x, 8), sr = x.sr, f = hz(s.note), b = g.tone('sine', f), i, w, th = g.lfo(s.rate), sw = g.lfo(.25), sw2 = g.lfo(.375, .3), v, t, l = 1, d;
      add(b, g.tone('sine', f * 2), .55); add(b, g.tone('triangle', f * 3), .3); add(b, g.tone('sine', f * 4), .2); add(b, g.tone('sine', f * 6), .1); if (s.thick > 0) { add(b, g.tone('sine', f * 2 + .5), s.thick * .5); add(b, g.tone('sine', f * 1.0 + .25), s.thick * .5); }
      w = g.tone('saw', f * 2); if (s.thick > 0) add(w, g.tone('saw', f * 2 + .375), s.thick * .8); D.filter(w, sr, 'low', 250 + 5200 * s.buzz * s.buzz, .7); add(b, w, .1 + s.buzz * .75);
      if (s.sweep > 0) { v = g.tone('saw', f * 2 + .25); add(v, g.tone('pulse', f * 4, { width: .2 }), .5); D.filter(v, sr, 'band', function (t) { return clamp(f * 9 * Math.pow(2, sw(t) * 1.1 + sw2(t) * .7), 200, 9000); }, 4); add(b, v, s.sweep * 1.6); }
      if (s.rattle > 0) { d = g.drift(9); w = g.noise(); v = g.tone('saw', f); for (i = 0; i < g.N; i++) w[i] *= Math.pow(Math.max(0, v[i]), 6) * d[i] * d[i]; add(b, bands(w, sr, 3, function (i, F) { F[0] = 900; F[1] = 90; F[2] = 1; F[3] = 2300; F[4] = 160; F[5] = .8; F[6] = 4100; F[7] = 300; F[8] = .5; }), s.rattle * 6); }
      if (s.air > 0) add(b, D.filter(g.noise('pink'), sr, 'band', 520 + f * 4, .5), s.air * .8);
      if (s.whine > 0) { add(b, g.tone('sine', clamp(f * 58, 2200, 7800)), s.whine * .12); add(b, g.tone('sine', clamp(f * 37, 1500, 5200)), s.whine * .08); }
      for (i = 0; i < g.N; i++) { if ((i & 15) === 0) l = 1 - s.throb * .85 * (.5 - .5 * th(i / sr)); b[i] *= l; }
      return g.cut(b);
    }
  });
  maker({
    id: 'engine', name: 'Engine', group: 'Machines', tip: 'Motors with cylinders: cars, tractors, bikes and boats, from idle to full speed', loop: true, seamless: true,
    settings: parts('Engine', {
      speed: pct('Engine speed', 'Ticking over, or racing', .12), cylinders: knob('Cylinders', 'A single thumping piston, or a smooth big engine', 4, 1, 12, 'x'), size: pct('Size', 'A small buzzing motor, or a heavy truck', .5), rev: pct('Revving', 'The driver keeps pressing and letting go', 0)
    }, 'Sound', {
      rough: pct('Roughness', 'Runs evenly, or coughs and stumbles', .3), open: pct('Loud exhaust', 'Quiet pipe, or wide open and barking', .4), metal: pct('Clatter', 'Ticking metal parts', .3), air: pct('Breath', 'Air sucked into the engine', .25), whine: pct('Whine', 'Spinning gears that sing', .1), grit: pct('Strain', 'Pulls a heavy load', .2)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, 8, .4), rpm = lerp(900, 620, s.size) * Math.pow(lerp(9.5, 5, s.size), s.speed), n = g.n, sp = D.buffer(n), cyc = 0, i, wob = g.drift(3), P = g.P, k, total = 0, cy = s.cylinders;
      for (i = 0; i < n; i++) { var u = i / n * 3; u -= Math.floor(u); k = u < .3 ? Math.pow(u / .3, 1.5) : u < .42 ? 1 : Math.pow(1 - (u - .42) / .58, 2.2); sp[i] = rpm / 120 / sr * (1 + s.rev * 2.2 * k) * (1 + (wob[(i + P)] - .5) * (.02 + s.rough * .16) * (1 - s.speed * .7)); total += sp[i]; }
      cyc = Math.max(1, Math.round(total)) / total; for (i = 0; i < n; i++) sp[i] *= cyc; total = Math.round(total * cyc);
      var fires = total * cy, amp = [], late = [], j, b = D.buffer(n), tick = D.buffer(n), cylA = [], cylT = []; for (j = 0; j < cy; j++) { cylA.push(1 - x.rnd() * (.15 + s.rough * .45)); cylT.push((x.rnd() - .5) * (.05 + s.rough * .3)); }
      for (j = 0; j < fires; j++) { amp.push(cylA[j % cy] * (1 - x.rnd() * s.rough * .5) * (x.rnd() < s.rough * s.rough * .12 ? .15 : 1)); late.push(cylT[j % cy]); }
      var ph = 0, a, p, e, nz, lp = 0, soft = lerp(5, 11, s.open), load = 1;
      for (i = 0; i < n; i++) {
        p = ph * cy; j = Math.floor(p); p -= j; j %= fires; p -= .15 + late[j]; k = amp[j]; if (p < 0) { p += 1; k = amp[(j + fires - 1) % fires]; }
        a = Math.exp(-soft * p) * Math.sin(Math.PI * Math.min(1, p * 9)) - .35 * Math.exp(-soft * .5 * p) * Math.sin(TAU * Math.min(1, p * 1.6)); nz = x.rnd() * 2 - 1; lp += (nz - lp) * .3;
        b[i] = k * (a + lp * Math.exp(-soft * 1.3 * p) * (.35 + s.open * .5)); tick[i] = nz * (Math.exp(-60 * p) * .9 + Math.exp(-70 * ((p + .43) % 1)) * .5) * (.5 + .5 * k); ph += sp[i];
      }
      b = g.tile(b); var r = lerp(1.7, .72, s.size), fire = rpm / 120 * cy, dry = b.slice();
      b = bands(b, sr, 4, function (i, F) { F[0] = 74 * r; F[1] = 60; F[2] = 1; F[3] = 165 * r; F[4] = 90; F[5] = .95; F[6] = 390 * r; F[7] = 220; F[8] = .85 + s.open * .6; F[9] = 1150 * r; F[10] = 700; F[11] = .25 + s.open * .8 + s.speed * .3; });
      add(b, D.filter(dry, sr, 'low', 500 + 5200 * s.open * (.5 + s.speed), .7), .22 + s.open * .4); D.gain(b, 1.2); D.drive(b, .03 + s.grit * .7);
      D.filter(b, sr, 'low', 900 + 9000 * s.open * (.4 + s.grit * .6) + 2200 * s.speed, .7);
      if (s.metal > 0) add(b, bands(g.tile(tick), sr, 3, function (i, F) { F[0] = 2100 * r; F[1] = 260; F[2] = 1; F[3] = 3700 * r; F[4] = 400; F[5] = .8; F[6] = 6100; F[7] = 900; F[8] = .6; }), s.metal * 3);
      if (s.air > 0) { a = D.filter(g.noise('pink'), sr, 'band', 420 + 1500 * s.speed, .8); for (i = 0; i < g.N; i++) a[i] *= .5 + Math.abs(dry[i]); add(b, a, s.air * (.7 + s.speed)); }
      if (s.whine > 0) { a = D.buffer(n); for (i = 0; i < n; i++) a[i] = Math.min(9000, sp[i] * sr * 2 * lerp(23, 11, s.size)); a = g.tile(a); e = g.tone('sine', a); for (i = 0; i < g.N; i++) a[i] *= 1.52; add(e, g.tone('triangle', a), .35); add(b, e, s.whine * .5 * (.4 + s.speed)); }
      return g.cut(b);
    }
  });
  maker({
    id: 'rotor', name: 'Rotor', group: 'Machines', tip: 'Spinning blades: ceiling fans, propellers, drones and helicopters', loop: true, seamless: true,
    settings: parts('Blades', {
      rate: knob('Blade speed', 'How many blades pass each second', 11, 2, 120, 'per s', .5), chop: pct('Chop', 'A soft wash, or hard slaps', .6), thump: pct('Thump', 'Low push of every blade', .5), air: pct('Air', 'The wind that is moved', .5), uneven: pct('Unevenness', 'One blade sounds different from the rest', .15)
    }, 'Motor', { motor: pct('Motor', 'The engine that turns the blades', .3), note: note(62, 36, 96), turbine: pct('Turbine', 'A rushing jet whine', .2), distance: pct('Distance', 'Close by, or up in the sky', .1) }),
    make: function (s, x) {
      var g = ring(x, 8), sr = x.sr, f = g.whole(s.rate), n = g.n, i, p, k, a, b = g.noise('pink'), w = D.buffer(g.N), sharp = 1.2 + s.chop * s.chop * 14, d = g.drift(.6), sway = [], blades = Math.min(4, Math.max(2, Math.round(s.rate / 5))), total = Math.round(f * g.T), v, thud = D.buffer(g.N), h = g.noise(), lp = 0;
      while (total % blades) blades--; for (i = 0; i < blades; i++) sway.push(i ? 1 - x.rnd() * .3 * s.uneven : 1 - s.uneven * .7);
      D.filter(b, sr, 'low', 900 + 2600 * s.chop + 10 * s.rate, .6);
      for (i = 0; i < g.N; i++) { p = (i - g.P) / sr * f; k = Math.floor(p); p -= k; a = sway[((k % blades) + blades) % blades]; v = Math.pow(.5 + .5 * Math.cos(TAU * (p - .3 + .06 * Math.sin(TAU * p))), sharp); lp += (h[i] - lp) * .5; w[i] = b[i] * ((1 - s.chop * .85) + v * (.4 + s.chop * 1.9)) * a * (.8 + d[i] * .4); thud[i] = a * (Math.exp(-Math.pow((p - .3) * 11, 2)) - .8 * Math.exp(-Math.pow((p - .42) * 9, 2))) + lp * v * .25 * s.chop; }
      D.gain(w, s.air * 1.8); D.filter(thud, sr, 'low', 130 + 700 * s.chop, 1); add(w, thud, s.thump * 1.6);
      if (s.motor > 0) { a = hz(s.note); v = g.tone('saw', a); add(v, g.tone('saw', a * 1.498), .5); add(v, g.tone('triangle', a * 3.02), .4); D.filter(v, sr, 'low', Math.min(9000, a * 6), .8); D.filter(v, sr, 'high', a * .7, .7); add(w, v, s.motor * .28); }
      if (s.turbine > 0) { v = D.filter(g.noise(), sr, 'band', 2600, 1.6); add(v, g.tone('sine', 3150), .1); add(v, g.tone('sine', 4730), .06); add(w, v, s.turbine * .6); }
      if (s.distance > 0) D.filter(w, sr, 'low', 13000 * Math.pow(.04, s.distance), .6);
      return g.cut(w);
    }
  });
  maker({
    id: 'motor', name: 'Electric motor', group: 'Machines', tip: 'Drills, lifts, pumps, robot arms and anything with a plug', loop: steady, seamless: true, loud: .85,
    settings: parts('Motor', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it runs when it plays once', 1.2, .15, 6, 's'), spin: pct('Spin up', 'Starts at once, or winds up slowly', .3), note: note(52, 28, 88), load: pct('Load', 'Runs free, or struggles and sags', .2)
    }, 'Sound', {
      buzz: pct('Buzz', 'The electric edge of the motor', .5), gears: pct('Gears', 'High singing cogs', .4), grind: pct('Grind', 'Bites into something hard', 0), rush: pct('Rush', 'Air blown by the motor', .25), muffle: pct('Muffled', 'Out in the open, or behind a wall', .2), stop: pct('Clunk', 'A knock when it stops', .3)
    }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), f = hz(s.note), d = g.drift(2.2), d2 = g.drift(11), q = D.buffer(g.N), env = D.buffer(g.N), i, u, b, w, up = .02 + s.spin * .45, v, k, bite;
      for (i = 0; i < g.N; i++) { u = (i - g.P) / g.n; k = s.steady ? 1 : u < 0 ? 0 : clamp(Math.min(1, Math.pow(u / up, .6)) * Math.min(1, Math.pow((1 - u) / (.03 + s.spin * .3), .7)), 0, 1); env[i] = Math.min(1, k * 1.4); q[i] = f * (.25 + .75 * k) * (1 - s.load * (.05 + .14 * d[i]) - s.grind * .05 * d2[i]); }
      function wave(shape, r, o) { if (s.steady) { var a = D.buffer(g.N); for (var i = 0; i < g.N; i++) a[i] = Math.min(12000, q[i] * r); return g.tone(shape, a, o); } return D.osc(g.N, sr, shape, function (t) { return Math.min(12000, q[Math.min(g.N - 1, Math.round(t * sr))] * r); }, o); }
      b = wave('saw', 1); add(b, wave('pulse', 2, { width: .3 }), .5); D.filter(b, sr, 'low', clamp(f * (2 + s.buzz * 16), 200, 9000), .8); D.gain(b, .35 + s.buzz * .5);
      if (s.gears > 0) { w = wave('triangle', 6.93); add(w, wave('sine', 11.1), .6); add(w, wave('sine', 14.02), .3); add(b, w, s.gears * .22); }
      if (s.grind > 0) { w = g.noise(); v = wave('saw', 1); bite = g.drift(24); for (i = 0; i < g.N; i++) w[i] *= (.25 + .75 * Math.max(0, v[i])) * (.3 + bite[i] * 1.2); w = bands(w, sr, 4, function (i, F) { F[0] = 780; F[1] = 260; F[2] = 1; F[3] = 1900; F[4] = 420; F[5] = 1; F[6] = 3400; F[7] = 700; F[8] = .8; F[9] = 6200; F[10] = 1500; F[11] = .5; }); D.drive(w, .15); add(b, w, s.grind * 1.8); }
      if (s.rush > 0) add(b, D.filter(g.noise('pink'), sr, 'band', clamp(f * 7, 400, 3000), .5), s.rush);
      if (s.muffle > 0) D.filter(b, sr, 'low', 14000 * Math.pow(.035, s.muffle), .7);
      if (!s.steady) D.multiply(b, env); b = g.cut(b);
      if (!s.steady && s.stop > 0) { D.mix(b, D.modes(x.n(.12), sr, [{ f: 210, a: 1, d: .07 }, { f: 570, a: .6, d: .05 }, { f: 1330, a: .4, d: .03 }]), b.length - x.n(.13), s.stop); }
      return b;
    }
  });
  maker({
    id: 'machine', name: 'Working machine', group: 'Machines', tip: 'Machines that repeat a job: printers, conveyor belts, presses and clockwork', loop: true, seamless: true, loud: .9,
    settings: parts('Rhythm', {
      pace: knob('Pace', 'How many times it repeats its job each second', 1, .2, 6, 'per s', .1), strokes: knob('Strokes', 'How many knocks belong to one round', 4, 1, 12, 'x'), loose: pct('Looseness', 'Exact, or worn out and shaky', .15)
    }, 'Parts', {
      knock: pct('Knocks', 'Metal parts that hit each other', .6), note: note(64, 36, 96), ringy: pct('Ringing', 'Dull parts, or ringing metal', .35), whir: pct('Whir', 'Little motors that slide back and forth', .4), whirNote: knob('Whir pitch', 'How high the little motors sing', 72, 48, 100, 'note'), hiss: pct('Steam', 'A puff at the end of every round', .15), belt: pct('Rolling', 'A belt or wheels that keep moving', .3)
    }),
    make: function (s, x) {
      var g = ring(x, Math.max(6, Math.min(10, Math.ceil(7 * s.pace) / s.pace))), sr = x.sr, rounds = Math.max(1, Math.round(g.T * s.pace)), R = g.T / rounds, b = D.buffer(g.n), k, j, plan = [], t, w, v, i, f = hz(s.note);
      for (j = 0; j < s.strokes; j++) plan.push([(j + (j ? (x.rnd() - .5) * .5 : 0)) / s.strokes, .35 + x.rnd() * .65, [1, 1.33, .75, 1.12][Math.floor(x.rnd() * 4)]]);
      for (k = 0; k < rounds; k++) {
        if (s.knock > 0) plan.forEach(function (p, j) { t = (k + p[0]) * R + (x.rnd() - .5) * .16 * R / s.strokes * 2 * s.loose; v = f * p[2] * (1 + (x.rnd() - .5) * .06 * s.loose); w = D.modes(x.n(.06 + s.ringy * .4), sr, [{ f: v, a: .8, d: .03 + s.ringy * .22 }, { f: v * 2.41, a: .55, d: .02 + s.ringy * .3 }, { f: v * 3.93, a: .4, d: .015 + s.ringy * .2 }, { f: v * 6.2, a: .25, d: .01 + s.ringy * .1 }]); D.mix(b, w, t * sr, p[1] * s.knock * (1 - x.rnd() * .7 * s.loose), true); D.mix(b, puff(x, .012, 2300, .7), t * sr, p[1] * s.knock * .9, true); if (!j) D.mix(b, drop(sr, 180, 80, .09, 3), t * sr, s.knock * .8, true); });
        if (s.whir > 0) { i = x.n(R * .84); v = hz(s.whirNote + (k & 1 ? -3 : 0)); w = D.osc(i, sr, 'pulse', function (t) { var u = t / (R * .84); return v * (1 + .5 * Math.min(1, u * 7) - .5 * Math.max(0, u * 7 - 6)) * .67; }, { width: .3 }); add(w, D.osc(i, sr, 'triangle', v * 2.02), .3); D.filter(w, sr, 'band', Math.min(9000, v * 3), .7); for (j = 0; j < i; j++) w[j] *= .7 + .3 * Math.sin(TAU * 47 * j / sr); swell(w, sr, .03, .04); D.mix(b, w, k * R * sr + .06 * R * sr, s.whir * .6, true); }
        if (s.hiss > 0) D.mix(b, puff(x, Math.min(.5, R * .6), 4200, .5, .01), (k + .82) * R * sr, s.hiss * .9, true);
      }
      if (s.belt > 0) { w = D.filter(g.noise('pink'), sr, 'band', 330, .8); v = g.lfo(s.pace * s.strokes * 2); for (i = 0; i < g.N; i++) w[i] *= .6 + .4 * v(i / sr); add(b, g.cut(w), s.belt * 1.3); add(b, g.cut(g.tone('triangle', 58)), s.belt * .2); }
      return b;
    }
  });

  /* ================= Sci-fi ================= */
  maker({
    id: 'alarm', name: 'Alarm', group: 'Sci-fi', tip: 'Sirens, warning horns and beepers that keep calling', loop: true, seamless: true, loud: .85,
    settings: parts('Call', {
      pattern: pick('Pattern', 'How the alarm calls', 'two', [['two', 'Two notes'], ['whoop', 'Rising whoop'], ['fall', 'Falling'], ['wail', 'Slow wail'], ['beep', 'Beeps'], ['triple', 'Three beeps']]),
      note: note(74, 40, 100), jump: knob('Reach', 'How far the pitch moves', 5, 0, 24, 'keys'), rate: knob('Speed', 'How many calls each second', 1, .2, 8, 'per s', .1), pause: pct('Pause', 'Silence between the calls', .1)
    }, 'Tone', { harsh: pct('Harshness', 'A polite tone, or a painful one', .45), horn: pct('Speaker', 'Clean, or out of a small tin speaker', .5), panic: pct('Panic', 'A fast shiver inside the call', 0), hall: pct('Hallway', 'Bounces through empty corridors', .2) }),
    make: function (s, x) {
      var g = ring(x, Math.ceil(7 * s.rate) / s.rate), sr = x.sr, calls = Math.max(1, Math.round(g.T * s.rate)), n = g.n, f = D.buffer(n), a = D.buffer(n), i, u, on = 1 - s.pause * .8, b, w, p = s.pattern, m, wet, C = g.T / calls, e = Math.min(.12, .008 / C), pan = g.whole(17);
      for (i = 0; i < n; i++) {
        u = i / n * calls; u -= Math.floor(u); m = u / on; w = u < on ? Math.min(1, u / e, (on - u) / e) : 0;
        if (p === 'two') { m = m < .5 ? s.jump : 0; } else if (p === 'whoop') m = s.jump * m * m; else if (p === 'fall') m = s.jump * (1 - m); else if (p === 'wail') m = s.jump * (.5 - .5 * Math.cos(TAU * m)); else if (p === 'beep') { if (m > .5) w = 0; else w = Math.min(w, (.5 - m) / e); m = 0; } else { m *= 5; if (m > 3 || m % 1 > .6) w = 0; else w = Math.min(w, (m % 1) / e / 5 * 5, (.6 - m % 1) / e); m = Math.floor(m) === 2 ? s.jump : 0; }
        f[i] = Math.min(9000, hz(s.note + m) * (1 + s.panic * .05 * Math.sin(TAU * pan * i / sr))); a[i] = clamp(w, 0, 1);
      }
      f = g.tile(f); a = g.tile(a); b = g.tone('pulse', f, { width: .5 - s.harsh * .25 }); w = g.tone('triangle', f); for (i = 0; i < g.N; i++) b[i] = (b[i] * (.12 + s.harsh * .7) + w[i] * (1 - s.harsh * .7)); if (s.harsh > .3) { for (i = 0; i < g.N; i++) f[i] *= 1.012; add(b, g.tone('saw', f), (s.harsh - .3) * .8); }
      D.multiply(b, a); if (s.horn > 0) { w = b.slice(); D.filter(b, sr, 'band', 1500, .7 + s.horn * 1.5); D.drive(b, s.horn * .35); for (i = 0; i < g.N; i++) b[i] = b[i] * s.horn + w[i] * (1 - s.horn); }
      b = g.cut(b); if (s.hall > 0) { wet = D.room(b, sr, .4 + s.hall * 2, .4, x.rnd); w = b.slice(); D.gain(w, 1 - s.hall * .4); w = [w, w.slice()]; D.mix(w[0], wet[0], 0, s.hall, true); D.mix(w[1], wet[1], 0, s.hall, true); return w; }
      return b;
    }
  });
  maker({
    id: 'computer', name: 'Computer talk', group: 'Sci-fi', tip: 'Beeps, data chatter and little robots that whistle to each other', loop: steady, seamless: true, loud: .65,
    settings: parts('Beeps', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it talks when it plays once', 1.2, .1, 5, 's'), pace: knob('Pace', 'How many beeps each second', 8, 1, 40, 'per s'), rests: pct('Rests', 'Thinking pauses between beeps', .35), repeat: pct('Repeats', 'Always new, or the same phrase again', .4)
    }, 'Tone', {
      note: note(79, 45, 103), range: knob('Range', 'How far the beeps jump around', 14, 0, 36, 'keys'), glide: pct('Slides', 'Straight beeps, or whistling slides', .1), hold: pct('Hold', 'Short dots, or long beeps', .45), buzz: pct('Buzz', 'Clean, or like an old machine', .15), hum: pct('Hum', 'The quiet computer behind it', .15)
    }),
    make: function (s, x) {
      var sr = x.sr, T0 = s.steady ? 7 : s.length, count = Math.max(1, Math.round(T0 * s.pace)), T = s.steady ? count / s.pace : T0 + .05, g = ring(x, T), b = D.buffer(g.n), step = 1 / s.pace, phrase = [], i, e, d, n, v, f0, f1, w;
      for (i = 0; i < count; i++) {
        e = i >= 6 && x.rnd() < s.repeat ? phrase[i - 6] : { on: x.rnd() >= s.rests * .85 || i === 0, a: Math.round((x.rnd() - .5) * s.range), z: Math.round((x.rnd() - .5) * s.range * 1.6), l: x.rnd() < .18 && s.hold > .3 ? 2 : 1, v: .7 + x.rnd() * .3 }; phrase.push(e); if (!e.on) continue;
        d = Math.max(.012, step * (.12 + s.hold * .85) * e.l); if (!s.steady && i * step + d > T) d = Math.max(.01, T - i * step); n = Math.round(d * sr); f0 = hz(s.note + e.a); f1 = hz(s.note + lerp(e.a, e.z, s.glide)); if (f1 > 9000) f1 = 9000;
        v = D.osc(n, sr, 'sine', (function (f0, f1, d) { return function (t) { var u = t / d; return f0 * Math.pow(f1 / f0, u * u * (3 - 2 * u)); }; })(f0, f1, d));
        if (s.buzz > 0) { w = D.osc(n, sr, 'square', (function (f0, f1, d) { return function (t) { var u = t / d; return f0 * Math.pow(f1 / f0, u * u * (3 - 2 * u)); }; })(f0, f1, d)); for (var j = 0; j < n; j++) v[j] = v[j] * (1 - s.buzz) + w[j] * s.buzz * .6; }
        D.fades([v], sr, .003, .006); D.mix(b, v, i * step * sr, e.v * .7, s.steady);
      }
      if (s.hum > 0) { w = g.tone('triangle', 120); add(w, g.tone('sine', 241), .5); add(w, D.filter(g.noise('pink'), sr, 'band', 1200, .5), .5); w = g.cut(w); if (!s.steady) swell(w, sr, .05, .1); add(b, w, s.hum * .28); }
      return b;
    }
  });
  maker({
    id: 'scanner', name: 'Scanner', group: 'Sci-fi', tip: 'Beams that sweep, radar pings and flickering holograms', loop: true, seamless: true, loud: .8,
    settings: parts('Beam', {
      rate: knob('Sweeps', 'How many sweeps each second', .6, .1, 6, 'per s', .1), note: note(60, 36, 92), reach: knob('Reach', 'How far each sweep travels', 19, -36, 36, 'keys'), back: flag('Both ways', 'Sweeps back again instead of starting over', false)
    }, 'Tone', { beam: pct('Beam', 'The moving tone itself', .7), shine: pct('Shine', 'Thin and pure, or bright and wide', .45), grain: pct('Grain', 'Breaks the beam into fast dots', .3), ping: pct('Ping', 'A bell when the sweep arrives', .3), flicker: pct('Flicker', 'Drops out like a bad picture', 0), hum: pct('Hum', 'Power running underneath', .3) }),
    make: function (s, x) {
      var g = ring(x, Math.ceil(7 * s.rate) / s.rate), sr = x.sr, n = g.n, count = Math.max(1, Math.round(g.T * s.rate)), f = D.buffer(n), a = D.buffer(n), i, u, b, w, C = g.T / count, dots = Math.max(2, Math.round(26 * C)), fl = g.drift(17), fl2 = g.drift(2.5), l = 1, k;
      for (i = 0; i < n; i++) { u = i / n * count; u -= Math.floor(u); k = u * dots; k -= Math.floor(k); a[i] = (s.back ? 1 : Math.min(1, u * 30, (1 - u) * 14) * (.55 + .45 * u)) * (1 - s.grain * (k < .5 ? Math.max(0, 1 - Math.min(k, .5 - k) * 25) : 1)); f[i] = Math.min(9000, hz(s.note + s.reach * (s.back ? .5 - .5 * Math.cos(TAU * u) : u))); }
      f = g.tile(f); b = g.tone('triangle', f); w = g.tone('saw', f); D.filter(w, sr, 'band', function (t) { return clamp(f[Math.min(g.N - 1, Math.round(t * sr))] * (2 + s.shine * 6), 100, 11000); }, 2.5); add(b, w, s.shine * 1.6); for (i = 0; i < g.N; i++) f[i] *= 1.007; add(b, g.tone('triangle', f), .6); D.multiply(b, g.tile(a)); D.gain(b, s.beam * .6);
      if (s.hum > 0) { k = hz(s.note - 24); add(b, g.tone('triangle', k), s.hum * .4); add(b, g.tone('sine', k * 2.01), s.hum * .25); w = g.tone('saw', k); D.filter(w, sr, 'low', 700, .8); add(b, w, s.hum * .22); }
      if (s.flicker > 0) for (i = 0; i < g.N; i++) { k = fl[i] * .7 + fl2[i] * .6 < s.flicker * .75 ? 1 - s.flicker : 1; l += (k - l) * .012; b[i] *= l; }
      b = g.cut(b); if (s.ping > 0) for (k = 0; k < count; k++) D.mix(b, strike('glass', clamp(hz(s.note + Math.max(12, s.reach + 5)), 200, 5000), Math.min(1.6, .35 + C * .7), sr), (k + (s.back ? .5 : .965)) * C * sr, s.ping * .7, true);
      return b;
    }
  });
  maker({
    id: 'space-door', name: 'Space door', group: 'Sci-fi', tip: 'Airlocks and sliding doors with hiss, motor and lock',
    settings: parts('Door', {
      length: knob('Length', 'How long the door takes to move', .8, .15, 4, 's'), closing: flag('Closing', 'Slides shut instead of open', false), size: pct('Size', 'A small hatch, or a hangar gate', .45), lock: pct('Lock', 'Heavy bolts that click', .6)
    }, 'Sound', { hiss: pct('Hiss', 'Air that escapes', .6), motor: pct('Motor', 'The drive that pulls the door', .5), note: note(55, 34, 84), slide: pct('Sliding', 'Metal gliding on rails', .4), beep: pct('Beep', 'A friendly signal first', 0) }),
    make: function (s, x) {
      var sr = x.sr, wait = s.beep > 0 ? .2 : 0, a = .07 + s.size * .07, n = x.n(wait + a + s.length + .3 + s.size * .3), b = D.buffer(n), m = x.n(s.length), f = hz(s.note), dir = s.closing ? -1 : 1, w, i, u, T = s.length;
      function bolt(t, g) { var r = lerp(1.5, .55, s.size); D.mix(b, D.modes(x.n(.35), sr, [{ f: 170 * r, a: 1, d: .12 + s.size * .1 }, { f: 432 * r, a: .7, d: .1 }, { f: 1130 * r, a: .5, d: .07 }, { f: 2570 * r, a: .35, d: .04 }]), t * sr, g); D.mix(b, puff(x, .02, 2200 * r, .6), t * sr, g * 1.2); D.mix(b, drop(sr, 130, 48, .12 + s.size * .2, 4), t * sr, g * s.size * 1.4); }
      if (wait) { D.mix(b, strike('soft', hz(84), .09, sr), 0, s.beep * .8); D.mix(b, strike('soft', hz(84 + 5 * dir), .12, sr), .09 * sr, s.beep * .8); }
      if (s.lock > 0) { bolt(wait, s.lock * .55); if (s.size > .4) bolt(wait + a * .6, s.lock * .4); bolt(wait + a + T, s.lock); }
      if (s.hiss > 0) { w = D.noise(m, x.rnd); D.filter(w, sr, 'band', function (t) { return lerp(6500, 3200, s.size) * (1 - .45 * t / T); }, .7); D.multiply(w, D.points(m, sr, [[0, 0], [.01, 1], [T * .25, .45], [T, 0]], 1.6)); D.mix(b, w, (wait + a * .7) * sr, s.hiss * 1.3); }
      if (s.motor > 0) { w = D.osc(m, sr, 'saw', function (t) { u = t / T; return f * Math.pow(2, dir * .6 * u) * (1 + .25 * Math.min(1, u * 8)); }); add(w, D.osc(m, sr, 'triangle', function (t) { return f * 5.02 * Math.pow(2, dir * .6 * t / T); }), .4); D.filter(w, sr, 'low', f * 7, 1); swell(w, sr, T * .12, T * .2, 1); D.mix(b, w, (wait + a) * sr, s.motor * .45); }
      if (s.slide > 0) { w = D.noise(m, x.rnd); var d = D.drift(m, sr, 30, x.rnd); w = bands(w, sr, 3, function (i, F) { u = i / m; F[0] = 420 * (1 + .3 * u * dir); F[1] = 90; F[2] = 1; F[3] = 1240 * (1 + .3 * u * dir); F[4] = 160; F[5] = .7; F[6] = 2900; F[7] = 500; F[8] = .4; }); for (i = 0; i < m; i++) w[i] *= .4 + d[i]; swell(w, sr, T * .15, T * .1, 1); D.mix(b, w, (wait + a) * sr, s.slide * 3); }
      return b;
    }
  });

  /* ================= Creatures ================= */
  maker({
    id: 'creature', name: 'Creature', group: 'Creatures', tip: 'Growls, squeaks, snarls and roars from a mouse to a dragon', loud: function (s) { return .75 + s.size * .55; },
    settings: parts('Beast', {
      size: pct('Size', 'A tiny critter, or a giant', .6), tune: knob('Voice pitch', 'Lower or higher than its size suggests', 0, -18, 24, 'keys'), length: knob('Length', 'How long one call lasts', .9, .05, 5, 's'), calls: knob('Calls', 'How many times it calls', 1, 1, 10, 'x'), gap: knob('Call gap', 'The breath between calls', .1, .01, .8, 's')
    }, 'Throat', {
      rough: pct('Roughness', 'A clear voice, or a torn one', .6), growl: pct('Growl', 'Slow rattling deep in the throat', .5), breath: pct('Breath', 'Air that rushes through its teeth', .3), mouth: pct('Mouth', 'Closed jaws, or wide open', .5), bend: knob('Bend', 'The voice falls or rises towards the end', -5, -24, 24, 'keys'), arch: knob('Swell', 'The voice climbs in the middle', 4, 0, 24, 'keys')
    }),
    make: function (s, x) {
      var sr = x.sr, f0 = 1500 * Math.pow(38 / 1500, s.size) * Math.pow(2, s.tune / 12), fs = 3 * Math.pow(.42 / 3, s.size), n = Math.round(s.length * sr), b = D.buffer(x.n(Math.min(14, s.calls * (s.length + s.gap) + .05))), k, big = s.size;
      for (k = 0; k < s.calls && k * (s.length + s.gap) < 13; k++) {
        var fr = D.buffer(n), j1 = D.drift(n, sr, 9 + 20 * (1 - big), x.rnd), j2 = D.drift(n, sr, Math.min(200, f0 * .8), x.rnd), i, u, a, off = (x.rnd() - .5) * 2.5, src, sub, br, g = lerp(24, 13, big) * (.9 + x.rnd() * .2), p = 0, gr, lp = 0, open, v;
        for (i = 0; i < n; i++) { u = i / n; fr[i] = clamp(f0 * Math.pow(2, (off + s.bend * u * u + s.arch * Math.sin(Math.PI * Math.pow(u, .7)) + (j1[i] - .5) * (1 + 3 * s.rough) + (j2[i] - .5) * 5 * s.rough * s.rough) / 12), 18, 7000); }
        src = D.osc(n, sr, 'saw', fr); for (i = 0; i < n; i++) fr[i] *= .5; sub = D.osc(n, sr, 'pulse', fr, { width: .22 }); for (i = 0; i < n; i++) fr[i] *= 1.34; v = D.osc(n, sr, 'saw', fr); br = D.noise(n, x.rnd);
        for (i = 0; i < n; i++) {
          u = i / n; p += g * (1 - .25 * u + .5 * j1[i]) / sr; gr = p - Math.floor(p); gr = 1 - s.growl * .9 * (1 - Math.exp(-gr * 3.2) * Math.min(1, gr * 12)); lp += (br[i] - lp) * .5;
          a = src[i] * (1 - .35 * s.rough) + sub[i] * s.rough * (.25 + big * .55) + v[i] * s.rough * s.rough * .5 * big; a *= 1 - s.rough * .5 * j2[i];
          src[i] = (a * (1 - s.breath * .5) + (br[i] * .6 + lp) * s.breath * (.35 + .65 * Math.max(0, a)) * 1.5) * gr;
        }
        D.drive(src, .03 + s.rough * .22);
        a = bands(src, sr, 4, function (i, F) { u = i / n; open = s.mouth * (.25 + .75 * Math.sin(Math.PI * Math.pow(u, .6))); F[0] = lerp(270, 830, open) * fs; F[1] = (90 + 60 * open) * fs; F[2] = 1; F[3] = lerp(720, 1350, open) * fs; F[4] = 170 * fs; F[5] = .45 + open * .6; F[6] = 2550 * fs; F[7] = 420 * fs; F[8] = .15 + open * .4 + s.breath * .25; F[9] = 4600 * Math.sqrt(fs); F[10] = 2600; F[11] = (.05 + s.breath * .5) * (.4 + open); });
        if (big > .4) { sub = src; D.filter(sub, sr, 'low', 190, .8); add(a, sub, (big - .4) * .45); }
        for (i = 0; i < n; i++) { u = i / n; a[i] *= Math.min(1, u / .07 * (.35 + (1 - big) * .9)) * Math.pow(1 - u, .55) * (n - i < 300 ? (n - i) / 300 : 1); }
        D.mix(b, a, k * (s.length + s.gap) * sr, .75 + .25 * x.rnd());
      }
      return b;
    }
  });
  maker({
    id: 'slime', name: 'Slime', group: 'Creatures', tip: 'Squishes, gloops, gulps and sticky steps',
    settings: parts('Squish', {
      size: pct('Size', 'A small drop, or a big blob', .45), length: knob('Length', 'How long the squish lasts', .4, .08, 2.5, 's'), wet: pct('Wetness', 'Rubbery, or dripping wet', .6), stretch: knob('Stretch', 'Squashes down, or pulls up', 10, -24, 24, 'keys')
    }, 'Details', { bubbles: pct('Bubbles', 'Air that gurgles inside', .5), sticky: pct('Stickiness', 'Little snaps as it lets go', .4), slap: pct('Slap', 'A wet smack at the start', .4), body: pct('Body', 'A round low wobble', .5) }),
    make: function (s, x) {
      var sr = x.sr, T = s.length, n = x.n(T + .15), m = x.n(T), b = D.buffer(n), base = lerp(1050, 260, s.size), w = D.noise(m, x.rnd), d = D.drift(m, sr, 28, x.rnd), d2 = D.drift(m, sr, 9, x.rnd), i, u, k, t, f;
      w = bands(w, sr, 3, function (i, F) { u = i / m; f = base * Math.pow(2, s.stretch / 12 * u + (d2[i] - .5) * 1.4); F[0] = f; F[1] = f * .16; F[2] = 1; F[3] = f * 2.35; F[4] = f * .3; F[5] = .4 + s.wet * .4; F[6] = Math.min(9000, f * 5.2); F[7] = f; F[8] = s.wet * .5; });
      for (i = 0; i < m; i++) { u = i / m; w[i] *= Math.pow(d[i], 1.6) * Math.min(1, u * 14) * Math.pow(1 - u, .8); } D.mix(b, w, 0, 1.2 + 4.2 * s.wet);
      if (s.body > 0) { w = D.osc(m, sr, 'sine', function (t) { return base * .42 * Math.pow(2, s.stretch / 12 * t / T + .22 * Math.sin(TAU * 11 * t) * (1 - t / T)); }); for (i = 0; i < m; i++) w[i] *= Math.min(1, i / 250) * Math.pow(1 - i / m, 1.5) * (.55 + .45 * d2[i]); D.mix(b, w, 0, s.body * .9); }
      for (k = 0, i = Math.round(s.bubbles * (4 + T * 22)); k < i; k++) { t = x.rnd(); f = base * (.6 + x.rnd() * 1.9); D.mix(b, drop(sr, f, f * (1.5 + x.rnd()), .025 + 12 / f, 1.2, .003), t * T * sr, s.bubbles * (.25 + x.rnd() * .5) * (1 - t * .5)); }
      for (k = 0, i = Math.round(s.sticky * (4 + T * 30)); k < i; k++) { t = .25 + x.rnd() * .75; D.mix(b, puff(x, .004 + x.rnd() * .007, base * (3 + x.rnd() * 6), 2), t * T * sr, s.sticky * (.3 + x.rnd()) * 1.1); }
      if (s.slap > 0) { D.mix(b, puff(x, .045, base * 2.2, .7, .0008), 0, s.slap * 2); D.mix(b, drop(sr, base * .6, base * .25, .08, 3), 0, s.slap); }
      return b;
    }
  });
  maker({
    id: 'scurry', name: 'Tiny feet', group: 'Creatures', tip: 'Small animals or bugs that dash about on quick little feet', loop: steady, seamless: true, loud: .65,
    settings: parts('Run', {
      steady: flag('Keep going', KEEP, false), length: knob('Length', 'How long the dash lasts when it plays once', 1, .2, 5, 's'), pace: knob('Steps', 'How many little steps each second', 18, 4, 60, 'per s'), stops: pct('Stops', 'Freezes and dashes on again', .2), away: pct('Runs off', 'Gets quieter as it escapes', .5)
    }, 'Feet', { weight: pct('Weight', 'Light as a bug, or heavy as a rat', .35), claws: pct('Claws', 'Soft paws, or clicking nails', .55), ground: pct('Ground', 'Soft leaves, or a hollow wooden floor', .4), squeaks: pct('Squeaks', 'Nervous little voices', .15) }),
    make: function (s, x) {
      var sr = x.sr, T = s.steady ? 7 : s.length, n = x.n(s.steady ? T : T + .12), L = D.buffer(n), R = D.buffer(n), t = 0, run = 1, i = 0, f, a, b, p, side = 0;
      while (t < T - .5 / s.pace) {
        if (x.rnd() < s.stops * .13) t += .08 + x.rnd() * .45 * s.stops; if (t >= T) break; a = (.5 + x.rnd() * .5) * (i & 1 ? .8 : 1) * (s.steady ? 1 : 1 - s.away * .85 * t / T); f = lerp(1500, 420, s.weight) * [1, 1.13, .9, 1.22][i & 3];
        b = puff(x, .012 + (1 - s.claws) * .025, f * (1.3 + s.claws * 2.2), .8 + s.claws, .0008); if (s.claws > 0) add(b, puff(x, b.length / sr, 5200 + x.rnd() * 1500, 2, .0004), s.claws * .8);
        p = Math.sin(i * .6) * .25 + (i & 1 ? .15 : -.15) + (s.steady ? 0 : s.away * .7 * t / T); D.mix(L, b, t * sr, a * (1 - p), s.steady); D.mix(R, b, t * sr, a * (1 + p), s.steady);
        if (s.ground > 0) { b = D.modes(x.n(.06), sr, [{ f: f * .55, a: 1, d: .045 }, { f: f * 1.27, a: .4, d: .025 }]); D.mix(L, b, t * sr, a * s.ground * (1 - p) * .8, s.steady); D.mix(R, b, t * sr, a * s.ground * (1 + p) * .8, s.steady); }
        if (x.rnd() < s.squeaks * .16) { f = 2300 + x.rnd() * 1500; b = drop(sr, f, f * (1.1 + x.rnd() * .5), .05 + x.rnd() * .06, 1.5, .008); D.mix(L, b, t * sr, a * .5, s.steady); D.mix(R, b, t * sr, a * .5, s.steady); }
        t += (1 / s.pace) * (.8 + x.rnd() * .4); i++;
      }
      return [L, R];
    }
  });
  maker({
    id: 'insect', name: 'Giant insect', group: 'Creatures', tip: 'Buzzing wings, clicking jaws and chittering shells', loop: steady, seamless: true,
    settings: parts('Wings', {
      steady: flag('Keep going', KEEP, true), length: knob('Length', 'How long it lasts when it plays once', 1.4, .2, 5, 's'), wings: pct('Wings', 'How loud the wings buzz', .7), note: note(42, 24, 84), flutter: pct('Restless', 'Hovers calmly, or darts about', .4), rasp: pct('Rasp', 'Soft wings, or dry and papery', .5)
    }, 'Shell', { clicks: pct('Jaws', 'Hard clicks from its jaws', .4), rate: knob('Click speed', 'How fast the jaws work', 14, 2, 50, 'per s'), chitter: pct('Chitter', 'A shivering, scraping voice', .3), size: pct('Size', 'A fly, or a monster', .7) }),
    make: function (s, x) {
      var sr = x.sr, g = ring(x, s.steady ? 8 : s.length), d = g.drift(1.6), d2 = g.drift(7), f = D.buffer(g.N), i, b, w, v, base = hz(s.note), r = lerp(1.8, .6, s.size), k, t, c, q;
      for (i = 0; i < g.N; i++) f[i] = base * Math.pow(2, ((d[i] - .5) * 10 + (d2[i] - .5) * 3) * s.flutter / 12);
      b = g.tone('saw', f); w = g.noise(); v = b.slice(); for (i = 0; i < g.N; i++) b[i] = (b[i] + w[i] * s.rasp * Math.max(0, v[i])) * (1 - s.flutter * .6 * (1 - d[i])); for (i = 0; i < g.N; i++) f[i] *= 1.07 + .05 * d2[i]; add(b, g.tone('pulse', f, { width: .3 }), .5);
      b = bands(b, sr, 4, function (i, F) { F[0] = 260 * r; F[1] = 160; F[2] = .5; F[3] = 780 * r; F[4] = 300; F[5] = 1; F[6] = 2100 * r; F[7] = 700; F[8] = .5 + s.rasp * .5; F[9] = 5200 * r; F[10] = 2200; F[11] = s.rasp * .7; }); D.gain(b, s.wings * 1.5);
      if (s.chitter > 0) { w = g.noise(); v = g.lfo(33); q = g.drift(1.4); k = g.lfo(5.5); for (i = 0; i < g.N; i++) { t = i / sr; w[i] *= Math.pow(.5 + .5 * v(t), 3) * Math.max(0, q[i] * 2 - .7) * (.4 + .6 * Math.max(0, k(t))); } add(b, bands(w, sr, 3, function (i, F) { t = 1 + .4 * (d2[i] - .5); F[0] = 1700 * r * t; F[1] = 130; F[2] = 1; F[3] = 3300 * r * t; F[4] = 240; F[5] = .9; F[6] = 6400 * r; F[7] = 700; F[8] = .5; }), s.chitter * 14); }
      b = g.cut(b);
      if (s.clicks > 0) for (t = 0; t < g.T - .05;) { c = 2 + Math.floor(x.rnd() * 6); for (k = 0; k < c && t < g.T - .02; k++) { w = D.modes(x.n(.05), sr, [{ f: 850 * r * (1 + x.rnd() * .15), a: 1, d: .025 }, { f: 2150 * r, a: .8, d: .018 }, { f: 4900 * r, a: .5, d: .01 }]); D.mix(b, w, t * sr, s.clicks * (.9 + x.rnd()), s.steady); D.mix(b, puff(x, .005, 4200, 1), t * sr, s.clicks * 1.8, s.steady); t += (1 / s.rate) * (.85 + x.rnd() * .3); } t += (.1 + x.rnd() * .7) * (1.2 - s.clicks * .6); }
      return s.steady ? b : swell(b, sr, s.length * .12, s.length * .35);
    }
  });

  /* ================= Voices ================= */
  maker({
    id: 'voice', name: 'Voice', group: 'Voices', tip: 'Humming, singing, choirs, babble and robot voices without real words', loop: steady, seamless: true, loud: .9,
    settings: parts('Tune', {
      steady: flag('Keep going', KEEP, false), figure: pick('Melody', 'The path the voice takes', 'arch', FIGURES), notes: knob('Notes', 'How many notes or syllables', 5, 1, 24, 'x'), note: note(57, 33, 84), scale: pick('Mood', 'Which notes belong together', 'bright', SCALE_MENU), gap: knob('Note length', 'How long each note is held', .5, .06, 4, 's'), slide: pct('Slide', 'Clean steps, or gliding between notes', .3)
    }, 'Mouth', { vowel: pick('Vowel', 'The shape of the mouth', 'ah', MOUTHS), babble: pct('Babble', 'Changes the vowel on every note', 0), split: pct('Syllables', 'One long breath, or separate notes', .4), laugh: pct('Laughing', 'Turns every note into a ha', 0), size: pct('Voice size', 'A child, a grown up or a giant', .5) },
      'Color', { breath: pct('Breath', 'Airy whisper in the voice', .15), vibrato: pct('Vibrato', 'The singer shakes the note', .3), singers: knob('Singers', 'One voice, or a whole choir', 1, 1, 14, 'x'), robot: pct('Robot', 'Turns the singer into a machine', 0) }),
    make: function (s, x0) {
      var half = s.steady && s.singers > 2, x = half ? halfRate(x0) : x0, sr = x.sr, fig = figure(s.figure, s.notes, s.scale, x.rnd), base = fig.slice(), seq = fig, one = s.gap, T, g, n, i, j, k, u, c, ph, out;
      if (s.steady) { while (seq.length * one < 6 && seq.length < 90) seq = seq.concat(base); if (seq.length * one > 14) seq = seq.slice(0, Math.max(1, Math.floor(14 / one))); } else if (seq.length * one > 13) seq = seq.slice(0, Math.max(1, Math.floor(13 / one)));
      c = seq.length; T = c * one; g = ring(x, T + (s.steady ? 0 : .12), .25); n = g.n;
      var N = s.steady ? n : x.n(T), vows = [], st = lerp(1.45, .72, s.size), gl = .012 + s.slide * one * .75, flat = s.robot > .3, amp = D.buffer(n), shut = D.buffer(n), key0 = D.buffer(n), huff = D.buffer(n), loud = [], sep = s.split;
      for (j = 0; j < c; j++) { vows.push(x.rnd() < s.babble ? VOWEL_LIST[Math.floor(x.rnd() * 5)] : s.vowel); loud.push(.75 + .25 * x.rnd()); if (s.babble > .3 && !flat) seq[j] += (x.rnd() - .5) * 1.2; }
      for (i = 0; i < n; i++) {
        u = Math.min(c - 1e-6, i / N * c); j = Math.floor(u); u -= j; k = u * one; ph = j ? j - 1 : s.steady ? c - 1 : 0; key0[i] = k < gl ? lerp(seq[ph], seq[j], .5 - .5 * Math.cos(Math.PI * k / gl)) : seq[j];
        var on = Math.min(1, k / (.025 + one * .08)), off = Math.min(1, (one - k) / (.03 + one * .16)); on = on * on * (3 - 2 * on); off = off * off * (3 - 2 * off); amp[i] = (1 - sep * (1 - on * off)) * lerp(loud[ph], loud[j], Math.min(1, k / .04)); on = .03 + one * .1; shut[i] = Math.max(clamp(1 - k / on, 0, 1), j < c - 1 || s.steady ? clamp(1 - (one - k) / (on * .7), 0, 1) : 0) * Math.min(1, sep * 1.4) * (1 - s.laugh);
        if (s.laugh > 0) { on = k / one; huff[i] = s.laugh * Math.exp(-Math.pow((on - .16) * 6, 2)); amp[i] *= 1 - s.laugh * (1 - Math.pow(Math.sin(Math.PI * clamp((on - .16) / .8, 0, 1)), .8)); key0[i] += s.laugh * (2.5 - 5 * on) * Math.min(1, on * 12); }
        if (!s.steady) { k = i / sr; amp[i] *= Math.min(1, k / Math.min(.1, T * .3)) * clamp((T + .1 - k) / Math.min(.4, T * .4), 0, 1); }
      }
      var chans = s.singers > 1 ? 2 : 1, mix = [D.buffer(g.N), D.buffer(g.N)], m = Math.round(s.singers), src, d, v, q, a;
      amp = g.tile(amp); shut = g.tile(shut); huff = g.tile(huff); key0 = g.tile(key0);
      for (j = 0; j < m; j++) {
        d = flat ? null : g.drift(3 + x.rnd() * 2); v = g.lfo(4.7 + x.rnd() * 1.3, x.rnd()); q = m > 1 ? (x.rnd() - .5) * .35 : 0; var oct = m > 3 && j % 4 === 3 ? 12 : m > 3 && j % 4 === 2 ? (SCALES[s.scale].indexOf(7) >= 0 ? 7 : 12) : 0, lag = m > 1 ? Math.round(x.rnd() * .06 * sr) : 0; a = D.buffer(g.N);
        for (i = 0; i < g.N; i++) { if ((i & 7) === 0) u = flat ? hz(s.note + Math.round(key0[i])) : hz(s.note + oct + q + key0[i < lag ? i + g.n - lag < g.N ? i + g.n - lag : i : i - lag] + (d[i] - .5) * .5 + v(i / sr) * s.vibrato * .55 * (m > 1 ? .6 : 1)); a[i] = u; }
        src = g.tone('saw', a, { phase: x.rnd() }); add(mix[j % chans], src, 1 / Math.sqrt(m)); if (m > 1 && j === m - 1 && !(j & 1)) add(mix[1], src, .5 / Math.sqrt(m));
      }
      out = []; for (k = 0; k < chans; k++) {
        src = mix[k]; D.filter(src, sr, 'low', 2600 - 1500 * s.breath, .6); if (s.breath > 0) { a = D.filter(g.noise(), sr, 'high', 350, .7); for (i = 0; i < g.N; i++) src[i] = src[i] * (1 - s.breath * .98) + a[i] * s.breath * .33 * (.6 + .4 * Math.max(0, src[i])); }
        D.multiply(src, amp); var P = g.P; if (s.laugh > 0) { a = D.filter(g.noise(), sr, 'high', 500, .7); for (i = 0; i < g.N; i++) src[i] += a[i] * huff[i] * .35; }
        v = bands(src, sr, 4, function (i, F) { var z = ((i - P) % n + n) % n, w = Math.min(c - 1e-6, z / N * c), jj = Math.floor(w), mid = (w - jj) * one, prev = VOWELS[vows[jj ? jj - 1 : s.steady ? c - 1 : 0]], now = VOWELS[vows[jj]]; blend(F, prev, now, clamp(mid / Math.min(.12, one * .4), 0, 1), st, 4); if (shut[i] > 0) for (var y = 0; y < 12; y += 3) { F[y + 2] = lerp(F[y + 2], VOWELS.mm[y + 2] * .5, shut[i] * .85); F[y] = lerp(F[y], VOWELS.mm[y] * st, shut[i] * .5); } });
        if (s.breath > 0) add(v, D.filter(src, sr, 'high', 3000, .7), s.breath * .1);
        if (s.robot > 0) { d = g.lfo(52); q = Math.round(sr / hz(s.note + 12)); a = D.buffer(g.N); for (i = 0; i < g.N; i++) { a[i] = v[i] + (i >= q ? a[i - q] * .55 * s.robot : 0); } for (i = 0; i < g.N; i++) v[i] = a[i] * (1 - s.robot * .55 * (.5 + .5 * d(i / sr))); D.crush(v, 13 - s.robot * 6, 1 + s.robot * 5); }
        out.push(half ? double(g.cut(v)) : g.cut(v));
      }
      return out;
    }
  });
  maker({
    id: 'crowd', name: 'Crowd', group: 'Voices', tip: 'People talking together, from a quiet table to a full market', loop: true, seamless: true, loud: .8,
    settings: parts('People', {
      people: knob('People', 'How many voices you can pick out', 9, 2, 18, 'x'), wash: pct('Far voices', 'A blur of many more behind them', .5), mood: pct('Excitement', 'Sleepy mumbling, or loud and lively', .35), pace: knob('Talking speed', 'Syllables each second', 4.5, 2, 9, 'per s', .1)
    }, 'Sound', { pauses: pct('Pauses', 'How often people stop to listen', .4), size: pct('Voice size', 'Children, grown ups or giants', .5), clear: pct('Closeness', 'Through a wall, or at your table', .5) }),
    make: function (s, x) {
      var y = halfRate(x), g = ring(y, 9, .2), sr = y.sr, L = D.buffer(g.N), R = D.buffer(g.N), p, i, st = lerp(1.4, .75, s.size), w, d;
      function talk(gain, pan) {
        var count = Math.max(3, Math.round(g.T * s.pace * (.8 + x.rnd() * .4))), f0 = (x.rnd() < .5 ? 105 : 195) * (1 + s.mood * .5) * lerp(1.5, .7, s.size) * (.85 + x.rnd() * .3), size = st * (f0 > 165 ? 1.12 : .97), syl = [], talking = x.rnd() > s.pauses, j, f = D.buffer(g.n), a = D.buffer(g.n), u, e;
        for (j = 0; j < count; j++) { if (x.rnd() < (talking ? .06 + s.pauses * .16 : .3 - s.pauses * .16)) talking = !talking; syl.push([talking ? .4 + x.rnd() * .6 : 0, VOWELS[VOWEL_LIST[Math.floor(x.rnd() * 5)]], (x.rnd() - .45) * (4 + s.mood * 8)]); }
        for (i = 0; i < g.n; i++) { u = i / g.n * count; j = Math.floor(u); u -= j; e = syl[j]; a[i] = e[0] * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), .7) || 0; f[i] = f0 * Math.pow(2, lerp(e[2], syl[(j + 1) % count][2], u) / 12); }
        a = g.tile(a); w = g.tone('saw', g.tile(f)); D.filter(w, sr, 'low', 1300 + 1500 * s.mood, .6); D.multiply(w, a);
        w = bands(w, sr, 3, function (i, F) { var u = (((i - g.P) % g.n + g.n) % g.n) / g.n * count, j = Math.floor(u); blend(F, syl[(j + count - 1) % count][1], syl[j][1], Math.min(1, (u - j) * 2.5), size, 3); });
        add(L, w, gain * (1 - pan)); add(R, w, gain * (1 + pan));
      }
      for (p = 0; p < s.people; p++) talk(.35 + .65 * x.rnd(), x.rnd() * 1.5 - .75);
      if (s.wash > 0) [L, R].forEach(function (ch) { var a = g.drift(s.pace * 1.5), c = g.drift(s.pace); w = bands(g.noise('pink'), sr, 3, function (i, F) { F[0] = 430 * st * (.8 + .5 * a[i]); F[1] = 170; F[2] = 1; F[3] = 1250 * st * (.8 + .5 * c[i]); F[4] = 420; F[5] = .55 + s.mood * .4; F[6] = 2600 * st; F[7] = 700; F[8] = .25; }); for (i = 0; i < g.N; i++) w[i] *= .35 + .65 * a[i]; add(ch, w, s.wash * 1.5 * Math.sqrt(s.people / 6)); });
      return [L, R].map(function (b) { D.filter(b, sr, 'low', 700 + 6500 * s.clear * s.clear, .7); return double(g.cut(b)); });
    }
  });

  /* ================= Horror ================= */
  maker({
    id: 'dread', name: 'Dread', group: 'Horror', tip: 'Dark endless drones that make a room feel wrong', loop: true, seamless: true, loud: .85,
    settings: parts('Drone', {
      note: note(33, 22, 58), clash: pct('Clash', 'Empty and calm, or painfully out of tune', .5), depth: pct('Depth', 'Shaking low end', .5), move: pct('Movement', 'Stands still, or crawls around you', .5)
    }, 'Things inside', { metal: pct('Metal', 'Far away bowed metal', .4), breath: pct('Breathing', 'Something breathes in the dark', .2), voices: pct('Voices', 'A wordless choir behind the walls', .2), knocks: pct('Knocks', 'Dull hits from somewhere below', .15) }),
    make: function (s, x) {
      var g = ring(halfRate(x), 11), sr = x.sr / 2, f = hz(s.note), tones = [0, .11, 12.07, 7 - s.clash, 13 * s.clash + 12 * (1 - s.clash), 18.1].map(function (k, j) { return { b: g.tone(j < 2 ? 'saw' : j < 4 ? 'triangle' : 'sine', f * Math.pow(2, k / 12), { phase: j * .19 }), a: [.8, .7, .5, .35, .3 + s.clash * .3, s.clash * .4][j] }; }), noise = g.noise('pink'), low = D.filter(g.noise('brown'), sr, 'low', 95, 1.2), i;
      var breathe = g.lfo(.28), out = [0, 1].map(function (side) {
        var o = D.buffer(g.N), dr = g.drift(.5), w, d;
        tones.forEach(function (t, j) { d = g.drift(.35 + j * .1); for (i = 0; i < g.N; i++) o[i] += t.b[i] * t.a * (1 - s.move * .95 * (1 - d[i])); });
        D.filter(o, sr, 'low', function (t) { return f * 3 + 1500 * (.12 + s.move * dr[Math.min(g.N - 1, Math.round(t * sr))]); }, 1.6); D.gain(o, .55);
        add(o, low, s.depth * 1.2);
        if (s.metal > 0) { var ds = [0, 1, 2, 3, 4].map(function () { return g.drift(.45); }), M = [311, 523, 887, 1409, 2093]; add(o, bands(noise, sr, 5, function (i, F) { for (var k = 0; k < 5; k++) { var q = ds[k][i]; F[k * 3] = M[k] * (1 + side * .004) * (1 + .03 * s.move * (q - .5)); F[k * 3 + 1] = 5 + k * 3; F[k * 3 + 2] = Math.max(0, q * 1.7 - .6) / (1 + k * .3); } }), s.metal * 9); }
        if (s.breath > 0) { w = D.filter(noise.slice(), sr, 'band', function (t) { return 620 + 380 * breathe(t); }, 1.6); for (i = 0; i < g.N; i++) { d = breathe(i / sr); w[i] *= d * d * (d > 0 ? 1 : .55); } add(o, w, s.breath * 1.5); }
        if (s.voices > 0) { d = g.drift(.3); w = tones[2].b.slice(); add(w, g.tone('saw', f * 4 * (1 + side * .004)), .6); add(w, g.tone('saw', f * 4 * Math.pow(2, (3 - s.clash * 2) / 12)), .5); w = bands(w, sr, 4, function (i, F) { blend(F, VOWELS.oo, VOWELS.ah, d[i], 1.05, 4); }); for (i = 0; i < g.N; i++) w[i] *= Math.max(0, d[i] * 1.5 - .35); add(o, w, s.voices * 2.4); }
        return double(g.cut(o));
      });
      sr = x.sr;
      if (s.knocks > 0) for (i = 0; i < Math.round(2 + s.knocks * 9); i++) { var t = x.rnd() * g.T * sr, b = drop(sr, 95 + x.rnd() * 50, 42, .35, 5), a = (.4 + s.knocks) * (.5 + x.rnd()) * 1.5, p = x.rnd(); D.mix(b, puff(x, .06, 260, 1), 0, 1.2); D.mix(out[0], b, t, a * p, true); D.mix(out[1], b, t, a * (1 - p), true); }
      return out;
    }
  });
  maker({
    id: 'heartbeat', name: 'Heartbeat', group: 'Horror', tip: 'A beating heart, calm or terrified', loop: true, seamless: true, loud: .9,
    settings: parts('Heart', {
      rate: knob('Heart rate', 'Beats each second, 1 is calm and 2.5 is panic', 1.1, .4, 3.5, 'per s', .05), heavy: pct('Heaviness', 'A small animal, or your own chest', .6), second: pct('Second beat', 'How loud the answer after each beat is', .65), skip: pct('Stumble', 'Beats come early or late', .05)
    }, 'Around it', { close: pct('Closeness', 'Deep under the skin, or right at the ear', .4), blood: pct('Blood rush', 'A soft whoosh with every beat', .25), breath: pct('Breathing', 'Scared breaths over the top', 0) }),
    make: function (s, x) {
      var beats = Math.max(3, Math.round(8 * s.rate)), g = ring(x, beats / s.rate), sr = x.sr, b = D.buffer(g.n), k, t, C = g.T / beats, f = lerp(105, 50, s.heavy), w, q, m, d;
      function thump(t, a, f, d) { var v = drop(sr, f * 1.7, f * .9, d, 6, .006); D.drive(v, .05 + s.close * .1); D.mix(b, v, t * sr, a, true); D.mix(b, puff(x, d * .5, f * 3.2 + 380 * s.close, .8, .005), t * sr, a * (.35 + s.close * 1.1), true); D.mix(b, drop(sr, f * 3.1, f * 2.2, d * .4, 3, .004), t * sr, a * (.2 + s.close * .3), true); }
      for (k = 0; k < beats; k++) {
        t = (k + (x.rnd() - .5) * s.skip * .6) * C; q = 1 - x.rnd() * .15; d = Math.min(.2, C * .45); thump(t, q, f, .16 + s.heavy * .16); if (s.second > 0) thump(t + Math.min(.3, C * .34), q * s.second, f * 1.28, .11 + s.heavy * .1);
        if (s.blood > 0) { m = x.n(C * .8); w = D.filter(D.noise(m, x.rnd, 'pink'), sr, 'band', 260 + 300 * s.close, .8); D.multiply(w, D.points(m, sr, [[0, 0], [C * .12, 1], [C * .8, 0]], 2)); D.mix(b, w, t * sr, s.blood * .8, true); }
      }
      if (s.breath > 0) { q = Math.max(2, Math.round(g.T * .45 * Math.sqrt(s.rate))); for (k = 0; k < q * 2; k++) { m = x.n(g.T / q * (k & 1 ? .5 : .36)); w = D.noise(m, x.rnd); w = bands(w, sr, 3, function (i, F) { t = i / m; F[0] = (k & 1 ? 700 - 200 * t : 900 + 500 * t); F[1] = 350; F[2] = 1; F[3] = (k & 1 ? 1500 : 2100); F[4] = 500; F[5] = .7; F[6] = 4200; F[7] = 1500; F[8] = .3; }); swell(w, sr, m / sr * .4, m / sr * .55, 1.3); D.mix(b, w, k * g.T / q / 2 * sr, s.breath * .9, true); } }
      return b;
    }
  });
  maker({
    id: 'stinger', name: 'Scare stinger', group: 'Horror', tip: 'A sudden shock: shrieking strings, a slam and a long shiver', loud: 1.25,
    settings: parts('Shock', {
      rise: knob('Build up', 'How long it creeps up before the shock', 0, 0, 3, 's'), note: note(69, 45, 90), tail: knob('Tail', 'How long the shock hangs in the air', 1.6, .2, 5, 's'), slam: pct('Slam', 'A huge low hit', .6)
    }, 'Strings', { voices: knob('Players', 'How many strings scream together', 8, 2, 14, 'x'), clash: pct('Clash', 'How badly the notes fight', .8), shake: pct('Shaking', 'Bows that tremble fast', .5), slide: knob('Slide', 'The strings climb or sink', 1, -12, 12, 'keys'), shriek: pct('Shriek', 'Glassy edge on top', .4) }),
    make: function (s, x) {
      var sr = x.sr, T = s.rise + s.tail, n = x.n(T + .02), L = D.buffer(n), R = D.buffer(n), j, i, u, t, k;
      for (j = 0; j < s.voices; j++) {
        k = s.note - 12 + Math.floor(j * 24 / s.voices); k = lerp(Math.round(k / 12) * 12 + (j % 2 ? 7 : 0), k + (j % 3) * .43, s.clash); var ph = x.rnd(), sh = 11 + x.rnd() * 5, w = D.osc(n, sr, 'saw', (function (k, sh, ph) { return function (t) { var a = t < s.rise ? -7 * (1 - t / s.rise) : 0; return clamp(hz(k + a + s.slide * clamp((t - s.rise) / s.tail, 0, 1) + .18 * Math.sin(TAU * (5.5 * t + ph))), 30, 9000); }; })(k, sh, ph), { phase: ph });
        for (i = 0; i < n; i++) { t = i / sr; w[i] *= 1 - s.shake * .7 * (.5 + .5 * Math.sin(TAU * (sh * t + ph))); } add(j & 1 ? L : R, w, .8 / Math.sqrt(s.voices)); add(j & 1 ? R : L, w, .3 / Math.sqrt(s.voices));
      }
      [L, R].forEach(function (b) {
        D.filter(b, sr, 'low', function (t) { return t < s.rise ? 300 + 1500 * Math.pow(t / s.rise, 2) : 900 + 8500 * (.35 + s.shriek * .65) * Math.exp(-(t - s.rise) * 2.2 / s.tail); }, .9); D.filter(b, sr, 'high', 160, .7);
        if (s.shriek > 0) { var h = bands(D.noise(n, x.rnd), sr, 3, function (i, F) { u = 1 + .02 * s.slide * i / n; F[0] = 2350 * u; F[1] = 26; F[2] = 1; F[3] = 3170 * u; F[4] = 34; F[5] = .8; F[6] = 5230 * u; F[7] = 60; F[8] = .5; }); add(b, h, s.shriek * 5); }
        for (i = 0; i < n; i++) { t = i / sr; b[i] *= t < s.rise ? .5 * Math.pow(t / s.rise, 1.6) : Math.min(1, (s.rise ? .5 : 0) + (t - s.rise) * 160) * Math.pow(1 - clamp((t - s.rise) / s.tail, 0, 1), 1.9); }
      });
      if (s.slam > 0) { u = drop(sr, 120, 34, Math.min(1.4, s.tail), 6, .001); D.drive(u, .1); var p = puff(x, .12, 700, .5, .0006); [L, R].forEach(function (b) { D.mix(b, u, s.rise * sr, s.slam * .8); D.mix(b, p, s.rise * sr, s.slam * 1.5); }); }
      return [L, R];
    }
  });
  maker({
    id: 'metal-scrape', name: 'Scraping metal', group: 'Horror', tip: 'Rusty hinges, claws on steel and ship hulls that groan',
    settings: parts('Scrape', {
      length: knob('Length', 'How long the scrape lasts', 1.6, .15, 6, 's'), note: note(64, 30, 90), move: knob('Drift', 'The tone sinks or climbs as it moves', 4, -18, 18, 'keys'), chatter: pct('Chatter', 'Glides smoothly, or skips and judders', .5), rate: knob('Chatter speed', 'How fast it skips', 28, 3, 90, 'per s')
    }, 'Metal', { ringy: pct('Ringing', 'Dull and dry, or singing steel', .6), rust: pct('Rust', 'Grainy dirt in the scrape', .4), squeal: pct('Squeal', 'A thin scream on top', .4), weight: pct('Weight', 'Thin sheet, or a huge hull', .3) }),
    make: function (s, x) {
      var sr = x.sr, T = s.length, n = x.n(T + .25 * s.ringy + .02), m = x.n(T), src = D.buffer(n), nz = D.noise(m, x.rnd), d = D.drift(m, sr, 3.5, x.rnd), d2 = D.drift(m, sr, 14, x.rnd), p = 0, i, u, e, hit, f = hz(s.note), w;
      for (i = 0; i < m; i++) { u = i / m; p += s.rate * (.6 + .9 * d[i]) / sr; if (p >= 1) p -= 1; hit = Math.exp(-p * 7); e = Math.min(1, u * 14) * Math.pow(1 - u, .5) * (.35 + .65 * d2[i]); src[i] = nz[i] * e * (1 - s.chatter + s.chatter * 2.4 * hit); }
      var R = [1, 1.47, 2.09, 2.76, 3.91, 5.62], out = bands(src, sr, 6, function (i, F) { u = Math.min(1, i / m); var q = f * Math.pow(2, (s.move * u + (d[Math.min(m - 1, i)] - .5) * 3) / 12); for (var k = 0; k < 6; k++) { F[k * 3] = Math.min(15000, q * R[k]); F[k * 3 + 1] = lerp(300, 9, Math.pow(s.ringy, .5)) * (1 + k * .5); F[k * 3 + 2] = (k ? 1 : .5 + s.weight * 1.2) / (1 + k * .25 * (.4 + s.weight * 2)); } });
      D.gain(out, 2 + s.ringy * 6);
      if (s.squeal > 0) { w = D.osc(m, sr, 'triangle', function (t) { i = Math.min(m - 1, Math.round(t * sr)); return clamp(f * 4.3 * Math.pow(2, (s.move * t / T + (d[i] - .5) * 7 + (d2[i] - .5) * .8) / 12), 60, 9000); }); for (i = 0; i < m; i++) w[i] *= Math.abs(src[i]) * .6 + Math.max(0, d[i] * 1.6 - .5) * .5 * Math.min(1, i / m * 10, (1 - i / m) * 8); D.mix(out, w, 0, s.squeal); }
      if (s.rust > 0) { w = src.slice(); D.filter(w, sr, 'high', 2400, .7); for (i = 0; i < m; i++) if (x.rnd() < .985) w[i] *= .35; add(out, w, s.rust * 2.2); }
      if (s.weight > 0) { w = D.osc(m, sr, 'saw', function (t) { i = Math.min(m - 1, Math.round(t * sr)); return f * .25 * Math.pow(2, (s.move * t / T + (d[i] - .5) * 5) / 12); }); D.filter(w, sr, 'low', f * 1.6, 2); for (i = 0; i < m; i++) w[i] *= Math.min(1, i / m * 8) * Math.pow(1 - i / m, .7) * d2[i]; D.mix(out, w, 0, s.weight * .9); }
      return out;
    }
  });
});
Soundloft.define("music/instruments", function (SL) {
  var D = SL.dsp, TAU = Math.PI * 2;

  /* ---- shared tools ---- */
  function pct(label, tip, value) { return { label: label, tip: tip, value: value, min: 0, max: 1, step: .01, unit: '%' }; }
  function pick(label, tip, value, options) { return { label: label, tip: tip, value: value, options: options }; }
  /* Slider position to a value between lo and hi, in even steps for the ear. */
  function expo(v, lo, hi) { return lo * Math.pow(hi / lo, v); }
  /* Seconds a string or bar rings, shorter for higher notes. `at` is the time at C3, halving every `per` keys. */
  function ringTime(x, at, per) { return SL.clamp(at * Math.pow(2, (48 - x.midi) / (per || 24)), .12, 9); }

  /* Evens out the loudness, so any setting and any key lands at the same level. vel sets the level in a straight line.
     reached: how far the envelope got (short notes on slow pads stay soft).
     Struck sounds leave it out: the engine's limiter may round off their first peaks, held sounds must never reach it. */
  function done(chs, x, loud, reached) {
    var list = Array.isArray(chs) ? chs : [chs], now, g, p;
    now = D.loudness(list, x.sr); p = D.peak(list);
    g = Math.min((loud || .16) * (reached || 1) / Math.max(1e-5, now), (reached ? .76 * reached : 1.25) / Math.max(1e-5, p)) * x.vel;
    list.forEach(function (b) { for (var i = 0; i < b.length; i++) b[i] *= g; });
    return chs;
  }
  /* Held-note envelope: soft rise, fall to `sus` over `fall` seconds, natural fade after the key is let go. */
  function hold(x, rise, fall, sus, rel) {
    var sr = x.sr, n = x.n(x.seconds + rel), e = D.buffer(n), a = Math.max(1, rise * sr), off = Math.round(x.seconds * sr), kd = Math.exp(-4 / (Math.max(.005, fall) * sr)), kr = Math.exp(-5 / (rel * sr)), q = 1, r = 1, i, v, top = 0;
    for (i = 0; i < n; i++) {
      v = i < a ? .5 - .5 * Math.cos(Math.PI * i / a) : sus + (1 - sus) * (q *= kd);
      if (i >= off) { r *= kr; v *= r * Math.min(1, (n - i) / (n - off) * 3); }
      e[i] = v; if (v > top) top = v;
    }
    e.top = top; return e;
  }
  /* Fade for things that ring on their own: does nothing until the key is let go. */
  function letGo(b, x, rel) {
    var off = Math.round(x.seconds * x.sr), k = Math.exp(-6.9 / (rel * x.sr)), r = 1, i;
    for (i = off; i < b.length; i++) b[i] *= (r *= k);
    return b;
  }
  function tailOff(b, sr, sec) { var z = Math.min(b.length, Math.round(sec * sr)), i, n = b.length; for (i = 0; i < z; i++) b[n - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / z); return b; }

  /* One cycle of a wave made from its overtones, so nothing folds back as harsh noise.
     coef(k) gives the strength of overtone k: a number, or [sine, cosine]. */
  var saved = {};
  function table(count, coef, key) {
    var H = Math.max(1, Math.floor(count)), N, t, k, i, c, s0, s1, c0, c1, w, m, v, u;
    if (key) { if (H > 8) H = Math.floor(Math.pow(2, Math.floor(Math.log2(H) * 4) / 4)); key += '|' + H; if (saved[key]) return saved[key]; }
    N = H > 200 ? 4096 : H > 40 ? 2048 : 1024; t = new Float32Array(N + 1);
    for (k = 1; k <= H; k++) {
      c = coef(k); if (typeof c === 'number') c = [c, 0]; if (!c[0] && !c[1]) continue;
      w = TAU * k / N; m = 2 * Math.cos(w); s0 = -Math.sin(w); s1 = 0; c0 = Math.cos(w); c1 = 1;
      for (i = 0; i < N; i++) { t[i] += c[0] * s1 + c[1] * c1; v = m * s1 - s0; s0 = s1; s1 = v; u = m * c1 - c0; c0 = c1; c1 = u; }
    }
    t[N] = t[0]; if (key) saved[key] = t; return t;
  }
  function room4(x, mul) { return Math.min(15500, x.sr * .42) / (x.hz * (mul || 1)); } /* how many overtones fit */
  function sawTable(x, mul) { return table(room4(x, mul), function (k) { return .64 / k; }, 'saw'); }
  function pulseTable(x, w, mul) { return table(room4(x, mul), function (k) { return [0, 1.27 * Math.sin(Math.PI * k * w) / k]; }, 'pulse' + w); }
  function sineTable() { return table(1, function () { return 1; }, 'sine'); }
  function triTable(x, mul) { return table(room4(x, mul), function (k) { return k & 1 ? [0, .81 / (k * k)] : 0; }, 'tri'); }
  /* A wave drawn as flat steps, like old game chips. */
  function stepTable(x, steps, key) {
    var S = steps.length;
    return table(room4(x), function (k) {
      var a = 0, b = 0, j, p = TAU * k / S;
      for (j = 0; j < S; j++) { a += steps[j] * (Math.cos(p * j) - Math.cos(p * (j + 1))); b += steps[j] * (Math.sin(p * (j + 1)) - Math.sin(p * j)); }
      return [a / (Math.PI * k), b / (Math.PI * k)];
    }, key);
  }
  /* Plays waves together into left and right. Each voice: {t table, m times the pitch, c cents, g gain, pan, vib cents, rate, late (vibrato delay),
     drift cents, am (slow level change 0 to 1), amRate}. bend(seconds) adds cents to all. */
  function play(x, n, voices, bend) {
    var L = D.buffer(n), R = D.buffer(n), sr = x.sr, B = 64, nb = Math.ceil(n / B) + 1, bends = null, k;
    if (bend) { bends = new Float32Array(nb); for (k = 0; k < nb; k++) bends[k] = bend(k * B / sr); }
    voices.forEach(function (v) {
      var t = v.t, N = t.length - 1, hz = x.hz * (v.m || 1), p = (v.ph === undefined ? x.rnd() : v.ph) * N, a = ((v.pan || 0) + 1) * Math.PI / 4, gl = Math.cos(a) * 1.414 * v.g, gr = Math.sin(a) * 1.414 * v.g, dr = v.drift ? D.drift(nb, sr / B, 3.5, x.rnd) : null, am = v.am ? D.drift(nb, sr / B, v.amRate || 1, x.rnd) : null,
        lfo = x.rnd() * (v.vib ? .15 : 1), late = v.late || 0, j, i, end, ce, inc, sec, g0 = 1, g1 = 1, gg, dg, q, f, y;
      if (hz * 1 > sr * .45 || !v.g) return;
      if (am) g1 = 1 - v.am + v.am * am[0];
      for (j = 0; j * B < n; j++) {
        sec = j * B / sr; ce = (v.c || 0) + (bends ? bends[j] : 0) + (dr ? (dr[j] - .5) * 2 * v.drift : 0);
        if (v.vib) ce += v.vib * Math.sin(TAU * (lfo + sec * v.rate)) * (late ? SL.clamp((sec - late * .5) / late, 0, 1) : 1);
        inc = hz * Math.pow(2, ce / 1200) / sr * N; end = Math.min(n, (j + 1) * B);
        g0 = g1; if (am) g1 = 1 - v.am + v.am * am[j]; gg = g0; dg = (g1 - g0) / B;
        for (i = j * B; i < end; i++) { q = p | 0; f = p - q; y = (t[q] + (t[q + 1] - t[q]) * f) * gg; L[i] += y * gl; R[i] += y * gr; gg += dg; p += inc; while (p >= N) p -= N; }
      }
    });
    return [L, R];
  }
  /* Several players of the same wave, spread in tuning and from left to right. */
  function crowd(x, t, count, cents, wide, more) {
    var out = [], i, u, v, k, off = 0;
    for (i = 0; i < count; i++) { u = count > 1 ? i / (count - 1) * 2 - 1 : 0; v = { t: t, c: u * cents + (count > 2 ? (x.rnd() - .5) * cents * .3 : 0), g: (count & 1 && !u ? (count < 4 ? 2.4 : 1.7) : 1) / Math.sqrt(count), pan: (i & 1 ? 1 : -1) * Math.abs(u) * wide }; for (k in more) v[k] = more[k]; if (v.rate) v.rate *= .92 + x.rnd() * .16; off += v.c / count; out.push(v); }
    out.forEach(function (q) { q.c -= off; }); /* the group as a whole stays in tune */
    return out;
  }
  function both(chs, fn) { chs.forEach(fn); return chs; }
  function low(chs, sr, cut, q, twice) { return both(chs, function (b) { D.filter(b, sr, 'low', cut, q); if (twice) D.filter(b, sr, 'low', cut, .6); }); }
  function shape(chs, e) { return both(chs, function (b) { D.multiply(b, e); }); }
  function addTo(chs, b, g) { return both(chs, function (c) { D.mix(c, b, 0, g); }); }
  /* Noise through a filter, as long as n. */
  function air(x, n, type, cut, q, color) { return D.filter(D.noise(n, x.rnd, color), x.sr, type, cut, q); }
  /* Changes speed over time: rate(seconds) in cents. Used for slides and bends on struck strings. */
  function bendTape(b, sr, cents) {
    var n = b.length, o = D.buffer(n), p = 0, r = 1, i, k, f, a, c, d, e;
    for (i = 0; i < n; i++) { if ((i & 31) === 0) r = Math.pow(2, cents(i / sr) / 1200); k = p | 0; f = p - k; if (k + 2 >= n) break; a = k ? b[k - 1] : 0; c = b[k]; d = b[k + 1]; e = b[k + 2]; o[i] = c + .5 * f * (d - a + f * (2 * a - 5 * c + 4 * d - e + f * (3 * (c - d) + e - a))); p += r; }
    return o;
  }
  /* Adds the ring of a wooden or metal body: list of [Hz, sharpness, gain]. */
  function body(b, sr, list, amount) {
    var dry = b.slice(); if (!(amount > 0)) return b;
    list.forEach(function (m) { var c = D.filter(dry.slice(), sr, 'band', m[0], m[1]), i, g = m[2] * amount; for (i = 0; i < b.length; i++) b[i] += c[i] * g; });
    return b;
  }

  /* Plucked string: a pulse runs round a delay line the length of one wave and loses a little each lap.
     The delay of the damping filter is worked out and taken off, and a small all-pass filter tunes the last fraction of a sample.
     o: {t60 seconds to silence, high (same for the treble), pos where it is plucked 0 to .5, bright Hz, noise 0 to 1, rel seconds after let go} */
  function string(x, n, hz, o) {
    var sr = x.sr, P = sr / hz, w = TAU / P, hx = Math.min(TAU * Math.max(3500, hz * 4) / sr, 2.6), out = D.buffer(n), lo = 0, hi = .97, a, k, want, g, delay, len, frac, c, line, p = 0, lp = 0, z = 0, i, y, u, off = Math.round(x.seconds * sr), g2;
    function mag(a, w) { return (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a); }
    want = Math.pow(10, -3 / hz * (1 / Math.min(o.high, o.t60 * .98) - 1 / o.t60));
    for (k = 0; k < 24; k++) { a = (lo + hi) / 2; if (mag(a, hx) / mag(a, w) > want) lo = a; else hi = a; }
    g = Math.min(.99995, Math.pow(10, -3 / hz / o.t60) / mag(a, w)); g2 = g * Math.pow(10, -3 / hz / Math.max(.02, o.rel || 9));
    delay = P - Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
    len = Math.max(2, Math.floor(delay - .4)); frac = delay - len; c = Math.sin((1 - frac) * w / 2) / Math.sin((1 + frac) * w / 2);
    line = new Float64Array(len);
    /* the pluck: a short push, and its opposite a little later, which removes some overtones just like a real finger position */
    var wide = SL.clamp(sr / Math.min(o.bright, 14000) * .7, 1.5, P * .45), gap = (o.pos || .2) * P, m = Math.ceil(gap + wide) + 1, nm = Math.ceil(P * 1.5), ex = D.buffer(Math.max(m, nm)), s = 0, kk = 1 - Math.exp(-TAU * o.bright / sr);
    for (i = 0; i < m; i++) { u = i / wide; if (u < 1) ex[i] += .5 - .5 * Math.cos(TAU * u); u = (i - gap) / wide; if (u > 0 && u < 1) ex[i] -= .5 - .5 * Math.cos(TAU * u); }
    if (o.noise) for (i = 0; i < nm; i++) ex[i] += (x.rnd() - .5) * o.noise * Math.sin(Math.PI * i / nm) * 1.2;
    for (i = 0; i < ex.length; i++) { s += (ex[i] - s) * kk; ex[i] = s; }
    for (i = 0; i < n; i++) {
      y = line[p]; lp = (1 - a) * y * (i < off ? g : g2) + a * lp; u = c * lp + z; z = lp - c * u;
      if (i < ex.length) u += ex[i];
      line[p] = u; out[i] = u; if (++p >= len) p = 0;
    }
    return out;
  }
  /* Two strings slightly apart, which gives the slow shimmer real strings have. */
  function pair(x, n, o, cents, share) {
    var b = string(x, n, x.hz, o), k, q = {}; for (k in o) q[k] = o[k]; q.t60 *= 1.35; q.pos = (o.pos || .2) * 1.12;
    return D.mix(b, string(x, n, x.hz * Math.pow(2, cents / 1200), q), 0, share || .5);
  }
  /* Two tiny echoes that keep every tone at the same level but blur the hard edge of the string, as a wooden box does. */
  function smear(b, sr, g) {
    [.0031, .0019, .00083].forEach(function (sec) { var L = Math.round(sec * sr), z = new Float32Array(L), p = 0, i, y, q; for (i = 0; i < b.length; i++) { q = z[p]; y = q - g * b[i]; z[p] = b[i] + g * y; b[i] = y; if (++p >= L) p = 0; } });
    return b;
  }
  /* Adds a knock, click or bed of noise at a level measured against the note: amount 1 is as tall as the note's own peak. */
  function lay(chs, h, amount, at) {
    var list = Array.isArray(chs) ? chs : [chs], g; if (!(amount > 0)) return chs;
    g = amount * D.peak(list) / Math.max(1e-6, D.peak([h])); list.forEach(function (c) { D.mix(c, h, at || 0, g); }); return chs;
  }
  function ticks(x, sec, type, cut, q) { return D.multiply(air(x, x.n(sec), type, cut, q), D.decay(x.n(sec), x.sr, sec * .9, .0006)); }

  /* ---- keys ---- */
  SL.instrument({
    id: 'piano', name: 'Piano', group: 'Keys', tip: 'A grand piano with hammers and ringing strings',
    settings: { bright: pct('Hammer hardness', 'Soft felt, or hard and bright', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), knock: pct('Hammer knock', 'The wooden thump at the start of each note', .35), worn: pct('Old tuning', 'From freshly tuned to an old saloon piano', .08) },
    note: function (s, x) {
      var t60 = SL.clamp(10 * Math.pow(2, (40 - x.midi) / 24) * (.35 + s.ring * 1.3), .35, 11), rel = .16 + s.ring * .5 + Math.max(0, 60 - x.midi) * .006, n = x.n(Math.min(x.seconds + rel, t60 * 1.05, 9)), A = [], B = [], k, f, a, d, stiff = .00012 * Math.pow(2, Math.abs(x.midi - 45) / 11), f0 = x.hz / Math.sqrt(1 + stiff),
        edge = 260 + x.hz * (.7 + s.bright) + 4200 * Math.pow(x.vel, 1.4) * (.12 + s.bright * 1.3), cents = .5 + s.worn * 16, up = Math.pow(2, cents / 1200), L, R, i, l, r, e, kr, off, knock;
      for (k = 1; k < 64; k++) {
        f = k * f0 * Math.sqrt(1 + stiff * k * k); if (f > 12000 || f > x.sr * .45) break;
        a = (Math.abs(Math.sin(k * Math.PI / 8.4)) + .06) * Math.exp(-f / edge) * Math.pow(k, -.35) * f / (f + 90) / (1 + Math.pow(f / 8500, 4)) * (.8 + .4 * x.rnd()); if (a < .0006) continue;
        d = t60 / (1 + .16 * (k - 1) + f / 5000);
        A.push({ f: f, a: a, d: d * .62 }); if (k < 20) B.push({ f: f * up, a: a * .42, d: d * 1.25 });
      }
      L = D.modes(n, x.sr, A); R = D.modes(n, x.sr, B);
      knock = air(x, x.n(.16), 'low', 170 + x.hz * .25, .9); D.multiply(knock, D.decay(knock.length, x.sr, .13, .001));
      D.mix(knock, ticks(x, .035, 'band', 1300 + x.hz, 1), 0, .3 + s.bright * .5);
      off = Math.round(x.seconds * x.sr); kr = Math.exp(-6.9 / (rel * x.sr)); r = 1;
      for (i = 0; i < n; i++) { e = 1 - Math.exp(-i / (x.sr * (.0004 + (1 - x.vel * s.bright) * .0011))); if (i > 600) e = 1; if (i >= off) r *= kr; l = L[i]; k = R[i]; L[i] = (l + k * .55) * e * r; R[i] = (l * .82 + k) * e * r; }
      lay([L, R], knock, s.knock * (.3 + x.vel * .7) * .7);
      return done([tailOff(L, x.sr, .03), tailOff(R, x.sr, .03)], x);
    },
  });
  SL.instrument({
    id: 'organ', name: 'Organ', group: 'Keys', tip: 'A club organ with a spinning speaker, or church pipes',
    settings: { kind: pick('Organ type', 'Electric club organ or big church pipes', 'club', [['club', 'Club'], ['church', 'Church']]), full: pct('Fullness', 'Pulls out more of the high pipes', .45), deep: pct('Deep pipes', 'Adds notes an octave below', .4), spin: pct('Spin', 'Speed and depth of the turning speaker', .45), grit: pct('Grit', 'Pushes the sound until it growls', .12) },
    note: function (s, x) {
      var church = s.kind === 'church', f = s.full * (.75 + x.vel * .25), bars = church ? { 1: s.deep * .8, 2: 1, 4: .25 + f * .7, 6: f * .35, 8: f * .6, 12: f * .4, 16: f * .35, 3: s.deep * .2, 10: f * .15 } : { 1: s.deep, 2: 1, 3: .3 + s.deep * .5, 4: .15 + f * .8, 6: f * .7, 8: f * .75, 10: f * .3, 12: f * .35, 16: f * .55 }, t = table(Math.min(16, room4(x, .5)), function (k) { return bars[k] || 0; }), e = hold(x, church ? .05 : .004, 1, 1, church ? .4 : .07), rate = .8 + s.spin * 6, depth = s.spin * 9, chs, i, n = e.length, w, c;
      chs = play(x, n, church ? [{ t: t, m: .5, c: -3 - s.spin * 4, g: .6, pan: -.6 }, { t: t, m: .5, c: 3 + s.spin * 4, g: .6, pan: .6 }, { t: t, m: .5, g: .6 }] : [{ t: t, m: .5, g: 1, vib: depth, rate: rate, ph: 0 }]);
      if (!church) for (i = 0; i < n; i++) { w = Math.sin(TAU * rate * i / x.sr); chs[0][i] *= 1 + w * .3 * s.spin; chs[1][i] *= 1 - w * .3 * s.spin; }
      if (s.grit) both(chs, function (b) { D.gain(b, .4); D.drive(b, s.grit * s.grit * .8 * (.4 + x.vel * .6)); D.filter(b, x.sr, 'low', 5500, .6); });
      shape(chs, e);
      c = church ? D.gain(D.multiply(air(x, x.n(.12), 'band', x.hz * 3, 2), D.decay(x.n(.12), x.sr, .1, .02)), .8) : ticks(x, .012, 'high', 1800, .7);
      lay(chs, c, (church ? .2 : .35) * (.3 + x.vel * .7));
      return done(chs, x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'harpsichord', name: 'Harpsichord', group: 'Keys', tip: 'Bright old keyboard with plucked metal strings',
    settings: { bright: pct('Brightness', 'Warm wood, or sharp and glittering', .55), octave: pct('Octave string', 'Adds a second string one octave up', .4), ring: pct('Ring out', 'How long notes keep sounding', .5), click: pct('Key click', 'The small wooden clicks of the keys', .4) },
    note: function (s, x) {
      var t = ringTime(x, 3.2, 26) * (.35 + s.ring * 1.3), rel = .1 + s.ring * .25, n = x.n(Math.min(x.seconds + rel, t)), o = { t60: t, high: t * (.12 + s.bright * .4), pos: .13, bright: expo(s.bright, 1800, 13000) * (.6 + x.vel * .4), noise: .15, rel: rel }, b = pair(x, n, o, .7, .4), off = Math.round(x.seconds * x.sr);
      if (s.octave && x.hz < 3500) D.mix(b, string(x, n, x.hz * 2.001, o), 0, s.octave * .7);
      smear(D.filter(b, x.sr, 'high', 80, .7), x.sr, .55); body(b, x.sr, [[240, 3, .5], [520, 3, .4], [1500, 1.5, .5]], .8);
      lay(b, ticks(x, .018, 'band', 2600, 1), s.click * .8); if (off + 900 < n) lay(b, ticks(x, .022, 'band', 1500, 1.4), s.click * .2, off);
      return done(tailOff(b, x.sr, .02), x);
    },
  });
  SL.instrument({
    id: 'clav', name: 'Clav', group: 'Keys', tip: 'Funky electric keyboard with a rubbery snap',
    settings: { bright: pct('Bite', 'Round and dull, or sharp and nasal', .55), wah: pct('Wah', 'A filter that says wow on every note', .3), mute: pct('Mute', 'Shorter, tighter notes', .3), grit: pct('Grit', 'Pushes the sound until it growls', .2) },
    note: function (s, x) {
      var t = ringTime(x, 2.6, 28) * (1.2 - s.mute * 1.05), rel = .06, n = x.n(Math.min(x.seconds + rel, t)), b = string(x, n, x.hz, { t60: t, high: t * .3, pos: .09 + (1 - s.bright) * .2, bright: expo(s.bright, 1200, 9000) * (.45 + x.vel * .55), noise: .1, rel: rel }), P = x.sr / x.hz * .23, o = b.slice(), i, k, f, d = s.wah;
      for (i = Math.ceil(P) + 1; i < n; i++) { k = i - P; f = k - Math.floor(k); k = Math.floor(k); b[i] = o[i] - .75 * (o[k] + (o[k + 1] - o[k]) * f); }
      if (d) { var wet = D.filter(b.slice(), x.sr, 'band', function (q) { return expo(Math.min(1, .15 + x.vel * .75 * Math.exp(-q * 7) * Math.min(1, q / .02)), 350, 3200); }, 2.5); for (i = 0; i < n; i++) b[i] = b[i] * (1 - d * .8) + wet[i] * d * 3; }
      if (s.grit) { D.gain(b, .5 / Math.max(.05, D.peak([b]))); D.drive(b, s.grit * .5 * (.4 + x.vel * .6)); }
      lay(b, ticks(x, .008, 'high', 2000, .7), .15 + s.bright * .25);
      return done(tailOff(b, x.sr, .02), x);
    },
  });

  /* ---- mallets: bars and bells, each a short list of ringing tones ---- */
  function struck(x, list, sec, hard, cents) {
    var n = x.n(Math.min(4, sec)), m = [], up = Math.pow(2, (cents || 0) / 1200);
    list.forEach(function (q) { var f = x.hz * q[0]; m.push({ f: f, a: q[1], d: Math.min(4, sec * q[2]) }); if (cents && q[1] > .08) m.push({ f: f * up, a: q[1] * .5, d: Math.min(4, sec * q[2]) }); });
    var b = D.modes(n, x.sr, m); if (hard < 6000) D.filter(b, x.sr, 'low', hard, .6);
    return tailOff(b, x.sr, Math.min(.4, sec * .25));
  }
  SL.instrument({
    id: 'music-box', name: 'Music box', group: 'Mallets', tip: 'Tiny metal teeth plucked by a turning drum',
    settings: { sparkle: pct('Sparkle', 'Adds high glassy ringing', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), tick: pct('Clockwork', 'Small ticks from the machinery', .3), worn: pct('Worn out', 'Old and slightly off pitch', .15) },
    note: function (s, x) {
      var sec = ringTime(x, 3.2, 30) * (.3 + s.ring * 1.1), k = s.sparkle * (.4 + x.vel * .8), b = struck(x, [[1, 1, 1], [2.003, .12 + k * .12, .6], [3.01, .05, .4], [6.27, k * .3, .28], [11.2, k * .14, .12], [17.55, k * .08, .07]], sec, 1500 + x.hz * 3 + s.sparkle * 5000, .6 + s.worn * 9), off = (x.rnd() - .5) * s.worn * 22, ph = x.rnd() * 6;
      if (s.worn) b = bendTape(b, x.sr, function (t) { return off * .4 + s.worn * 9 * Math.sin(ph + t * 4.4); });
      lay(b, ticks(x, .012, 'band', 4200, 2), s.tick * .7); lay(b, ticks(x, .03, 'band', 900, 3), s.tick * .45); if (b.length > x.n(.4)) lay(b, ticks(x, .014, 'band', 3300, 2.5), s.tick * .12, x.n(.17));
      return done(b, x);
    },
  });
  SL.instrument({
    id: 'bells', name: 'Bells', group: 'Mallets', tip: 'From small bright bells to a big tower bell',
    settings: { size: pct('Bell size', 'Small and clear, or huge with a deep hum', .3), bright: pct('Brightness', 'Struck with wood, or with metal', .5), ring: pct('Ring out', 'How long notes keep sounding', .6), beat: pct('Shimmer', 'Slow beating as the bell rings', .35) },
    note: function (s, x) {
      var z = s.size, v = 1 - z, h = (.25 + s.bright) * (.35 + x.vel * .75), sec = ringTime(x, 4.6, 34) * (.3 + s.ring);
      return done(struck(x, [[.5, z * .55, 1.3], [1, 1, 1], [1.19, z * .42, .7], [1.5, z * .3, .6], [2, .16 + z * .4, .65], [2.52, z * .22 * h, .4], [2.76, v * .5 * h, .5], [3.01, z * .25 * h, .35], [4.17, z * .25 * h, .25], [5.4, .32 * h, .26], [6.8, z * .15 * h, .16], [8.93, .2 * h, .13], [13.3, .1 * h, .07]], sec, 900 + x.hz * 2 + expo(s.bright, 800, 9000), .4 + s.beat * 5), x, .15);
    },
  });
  SL.instrument({
    id: 'marimba', name: 'Marimba', group: 'Mallets', tip: 'Warm wooden bars, or metal ones that shimmer',
    settings: { hard: pct('Mallet hardness', 'Soft yarn, or hard and clicky', .4), metal: pct('Metal bars', 'Turns the wooden bars into long ringing metal ones', 0), ring: pct('Ring out', 'How long notes keep sounding', .5), wobble: pct('Tremolo', 'The level gently pulses up and down', 0) },
    note: function (s, x) {
      var m = s.metal, h = (.15 + s.hard) * (.3 + x.vel), sec = SL.lerp(ringTime(x, 1.5, 20), ringTime(x, 4.5, 30), m) * (.35 + s.ring * 1.3), b = struck(x, [[1, 1, 1], [3.98, .32 * h + m * .1, .3 + m * .3], [9.9, .22 * h, .1 + m * .1], [17, .1 * h, .05]], sec, 700 + x.hz * 2.2 + expo(s.hard, 500, 9000) * x.vel, m * 1.2), n = b.length, i;
      lay(b, ticks(x, .025, 'band', 700 + s.hard * 1600, 1.2), (.15 + s.hard * .5) * (1 - m * .7) * (.4 + x.vel * .6));
      if (s.wobble) for (i = 0; i < n; i++) b[i] *= 1 - s.wobble * .45 * (1 - Math.cos(TAU * 5.4 * i / x.sr));
      return done(b, x);
    },
  });
  SL.instrument({
    id: 'kalimba', name: 'Kalimba', group: 'Mallets', tip: 'Metal tongues on a wooden box, played with thumbs',
    settings: { bright: pct('Brightness', 'Played with skin, or with a nail', .45), ring: pct('Ring out', 'How long notes keep sounding', .5), buzz: pct('Buzz', 'Loose rings rattling on the metal', .1), wobble: pct('Wobble', 'A hand opening and closing the sound hole', .15) },
    note: function (s, x) {
      var h = (.2 + s.bright) * (.3 + x.vel), sec = ringTime(x, 2.6, 26) * (.35 + s.ring * 1.2), b = struck(x, [[1, 1, 1], [2.01, .1, .4], [5.42, .26 * h, .16], [6.1, .16 * h, .12], [14.2, .1 * h, .05]], sec, 800 + x.hz * 2 + 7000 * x.vel * (.4 + s.bright), .5), n = b.length, i, t, r;
      if (s.buzz) for (i = 0; i < n; i++) { t = b[i]; r = Math.max(0, Math.abs(t) - .18) * Math.exp(-i / x.sr * 3); b[i] += (x.rnd() - .5) * r * s.buzz * x.vel * 3 + (t > .3 ? (t - .3) * s.buzz : 0); }
      D.mix(b, D.modes(x.n(.12), x.sr, [{ f: 190, a: .5, d: .09 }, { f: 410, a: .3, d: .05 }]), 0, .55 * (.5 + x.vel * .5)); lay(b, ticks(x, .01, 'band', 3000, 1), .1 + s.bright * .4);
      if (s.wobble) for (i = 0; i < n; i++) b[i] *= 1 - s.wobble * .4 * (1 - Math.cos(TAU * 4.6 * i / x.sr));
      return done(b, x);
    },
  });

  /* ---- plucked ---- */
  SL.instrument({
    id: 'pluck', name: 'Synth pluck', group: 'Plucked', tip: 'Short electronic notes that open and snap shut',
    settings: { bright: pct('Brightness', 'How far each note opens up', .5), length: pct('Length', 'A tiny blip, or a longer fall', .4), wide: pct('Width', 'One thin voice, or many spread out', .4), snap: pct('Snap', 'A sharp tick at the start', .3) },
    note: function (s, x) {
      var len = expo(s.length, .12, 1.8), rel = Math.min(.5, .08 + len * .4), n = x.n(Math.min(x.seconds + rel, len * 2.2 + .05)), chs = play(x, n, crowd(x, sawTable(x), 3, 2 + s.wide * 18, s.wide).concat([{ t: pulseTable(x, .5), g: .35 }])), base = x.hz * 1.1 + 90, top = expo(s.bright, 700, 11000) * (.35 + x.vel * .65) + x.hz * 2, i, e, k = 1 / (len * .16 + .01);
      low(chs, x.sr, function (t) { return base + (top - base) * Math.exp(-t * k); }, 1 + s.snap * 1.8, true);
      e = D.decay(n, x.sr, len * 2.1, .0015); chs.forEach(function (b) { D.multiply(b, e); letGo(b, x, rel); tailOff(b, x.sr, .02); });
      lay(chs, ticks(x, .006, 'high', 2500, .7), s.snap * .5);
      return done(chs, x);
    },
  });
  SL.instrument({
    id: 'guitar', name: 'Guitar', group: 'Plucked', tip: 'Acoustic guitar, from soft nylon to bright steel',
    settings: { steel: pct('Steel strings', 'Soft nylon, or bright steel', .4), ring: pct('Ring out', 'How long notes keep sounding', .5), body: pct('Body', 'How much the wooden box booms', .5), mute: pct('Palm mute', 'A hand resting on the strings', 0), noise: pct('Finger noise', 'Scratch of the finger or pick', .3) },
    note: function (s, x) {
      var t = ringTime(x, 4.2, 24) * (.35 + s.ring * 1.3) * Math.pow(.09, s.mute), rel = .12 + s.ring * .2, n = x.n(Math.min(x.seconds + rel, t * 1.02 + .03)), b = pair(x, n, { t60: t, high: t * (.05 + s.steel * .28) * (1 - s.mute * .6), pos: .19, bright: expo(s.steel, 900, 8000) * (.35 + x.vel * .65) * (1 - s.mute * .6) + x.hz * .6, noise: .1 + s.noise * .35, rel: rel }, .9, .45);
      smear(b, x.sr, .5); body(b, x.sr, [[104, 7, 1.1], [205, 6, .9], [410, 4, .5], [2600, 1.2, .5 * s.steel]], s.body * 3); D.filter(b, x.sr, 'high', 55, .7);
      lay(b, D.modes(x.n(.12), x.sr, [{ f: 118, a: 1, d: .1 }, { f: 220, a: .6, d: .06 }]), s.body * .4 * (.3 + x.vel * .7)); lay(b, ticks(x, .035, 'band', 1800 + s.steel * 2200, .9), s.noise * .5 * (.3 + x.vel * .7));
      return done(tailOff(b, x.sr, .02), x);
    },
  });
  SL.instrument({
    id: 'harp', name: 'Harp', group: 'Plucked', tip: 'Soft plucked strings that ring on',
    settings: { bright: pct('Brightness', 'Played with the fingertip, or with the nail', .4), ring: pct('Ring out', 'How long notes keep sounding', .6), body: pct('Body', 'How much the wooden body adds', .5), halo: pct('Halo', 'Other strings humming along', .25) },
    note: function (s, x) {
      var t = ringTime(x, 5.5, 24) * (.3 + s.ring), rel = .3 + s.ring * 1.6, n = x.n(Math.min(x.seconds + rel, t, 6)), b = pair(x, n, { t60: t, high: t * (.05 + s.bright * .16), pos: .42, bright: expo(s.bright, 500, 4500) * (.4 + x.vel * .6) + x.hz, noise: .05, rel: rel }, .6, .4), h;
      if (s.halo) { h = string(x, n, x.hz * 2, { t60: t, high: t * .1, pos: .3, bright: 1500, rel: rel * 1.5 }); if (x.hz * 1.5 < 4000) D.mix(h, string(x, n, x.hz * 1.4983, { t60: t, high: t * .1, pos: .3, bright: 900, rel: rel * 1.5 }), 0, .6); D.multiply(h, D.points(n, x.sr, [[0, 0], [.35, 1]])); D.mix(b, h, 0, s.halo * .55); }
      smear(b, x.sr, .45); body(b, x.sr, [[160, 3, .7], [340, 3, .6], [780, 2, .4]], s.body * 3); lay(b, ticks(x, .025, 'low', 700, .7), .12 + s.body * .2);
      return done(tailOff(b, x.sr, .08), x);
    },
  });
  SL.instrument({
    id: 'koto', name: 'Koto', group: 'Plucked', tip: 'Long wooden zither with a sharp pick and bending notes',
    settings: { bright: pct('Brightness', 'Soft finger, or hard ivory pick', .55), bend: pct('Bend', 'The note starts sharp and settles down', .25), wobble: pct('Wobble', 'Pressing the string behind the bridge', .15), ring: pct('Ring out', 'How long notes keep sounding', .5), body: pct('Body', 'How much the hollow wood adds', .5) },
    note: function (s, x) {
      var t = ringTime(x, 3, 24) * (.35 + s.ring * 1.3), rel = .2 + s.ring * .5, n = x.n(Math.min(x.seconds + rel, t)), b = pair(x, n, { t60: t, high: t * (.08 + s.bright * .22), pos: .08, bright: expo(s.bright, 1300, 9500) * (.4 + x.vel * .6), noise: .3, rel: rel }, .8, .35), B = s.bend * (.4 + x.vel * .6) * 130;
      if (B || s.wobble) b = bendTape(b, x.sr, function (q) { return B * Math.exp(-q * 14) + s.wobble * 45 * Math.sin(TAU * 5.2 * q) * SL.clamp((q - .18) / .25, 0, 1); });
      smear(D.filter(b, x.sr, 'high', 70, .7), x.sr, .5); body(b, x.sr, [[290, 5, .8], [620, 4, .8], [1350, 3, .5]], s.body * 3);
      lay(b, ticks(x, .02, 'band', 3400, .8), .12 + s.bright * .4 * x.vel);
      return done(tailOff(b, x.sr, .03), x);
    },
  });

  /* ---- bass ---- */
  SL.instrument({
    id: 'bass-round', name: 'Round bass', group: 'Bass', tip: 'Smooth and deep, sits under everything',
    settings: { warm: pct('Warmth', 'Adds soft overtones so small speakers can hear it', .4), punch: pct('Punch', 'A firm push at the start', .35), fade: pct('Fade', 'Holds steady, or dies away', .3), grit: pct('Grit', 'Pushes the sound until it growls', .1) },
    note: function (s, x) {
      var w = (.25 + s.warm * .9) * (.6 + x.vel * .4), e = hold(x, .005, .25 + (1 - s.fade) * 3, 1 - s.fade * .85, .09), t = table(Math.min(8, room4(x)), function (k) { return k === 1 ? 1 : w * Math.pow(k, -1.7); }), b = play(x, e.length, [{ t: t, g: .7, ph: 0 }], function (q) { return s.punch * 1500 * Math.exp(-q * 55); })[0];
      if (s.grit) D.drive(b, s.grit * .35 * (.4 + x.vel * .6));
      D.multiply(b, e); lay(b, ticks(x, .014, 'low', 1400, .7), s.punch * .6 * x.vel);
      return done(b, x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'bass-synth', name: 'Synth bass', group: 'Bass', tip: 'Fat electronic bass with an opening filter',
    settings: { bright: pct('Brightness', 'Dark and round, or buzzing and open', .4), punch: pct('Punch', 'How much each note opens at the start', .5), thick: pct('Thickness', 'One voice, or several slightly apart', .35), sub: pct('Deep layer', 'A pure tone one octave below', .4), grit: pct('Grit', 'Pushes the sound until it growls', .15) },
    note: function (s, x) {
      var e = hold(x, .003, .5, .75, .08), n = e.length, saw = sawTable(x), chs = play(x, n, [{ t: saw, g: .6, ph: 0 }, { t: saw, g: .55 * (.3 + s.thick), c: 3 + s.thick * 14, pan: .5 * s.thick, ph: .37 }, { t: saw, g: .55 * (.3 + s.thick), c: -3 - s.thick * 14, pan: -.5 * s.thick, ph: .71 }]), base = expo(s.bright, 130, 5000) * (.5 + x.vel * .5) + x.hz * .8, up = s.punch * 3 * (.4 + x.vel * .6);
      low(chs, x.sr, function (t) { return base * Math.pow(2, up * Math.exp(-t * 9)); }, 1.3, true);
      if (s.sub) addTo(chs, play(x, n, [{ t: sineTable(), m: .5, g: 1, ph: 0 }])[0], s.sub * .6);
      if (s.grit) both(chs, function (b) { D.drive(b, s.grit * .4 * (.4 + x.vel * .6)); });
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'bass-acid', name: 'Acid bass', group: 'Bass', tip: 'Squelchy bass whose filter chirps on every note',
    settings: { wave: pick('Wave', 'The raw sound before the filter', 'saw', [['saw', 'Buzzy'], ['square', 'Hollow']]), squelch: pct('Squelch', 'How much the filter rings and whistles', .65), bright: pct('Brightness', 'Where the filter rests', .3), sweep: pct('Sweep', 'How far the filter jumps on each note', .55), length: pct('Length', 'How quickly the filter falls back', .4), grit: pct('Grit', 'Pushes the sound until it screams', .3) },
    note: function (s, x) {
      var e = hold(x, .002, 1.2, .55, .05), n = e.length, b = play(x, n, [{ t: s.wave === 'saw' ? sawTable(x) : pulseTable(x, .5), g: .5, ph: 0 }])[0], base = expo(s.bright, 110, 2200) + x.hz * .5, oct = s.sweep * 5 * (.35 + x.vel * .65), k = 3.2 / expo(s.length, .06, .9), Q = .9 + s.squelch * s.squelch * 15 * (.55 + x.vel * .45), f = function (t) { return Math.min(9000, base * Math.pow(2, oct * Math.exp(-t * k))); };
      D.filter(b, x.sr, 'low', f, Q); D.filter(b, x.sr, 'low', function (t) { return f(t) * 1.25; }, .9);
      D.gain(b, 1 / (1 + s.squelch * 1.6)); D.multiply(b, e); D.drive(b, .05 + s.grit * .7);
      D.multiply(b, hold(x, .001, 1, 1, .05));
      return done(b, x, .16, 1);
    },
  });
  function nesTriangle() { var o = [], i; for (i = 0; i < 32; i++) o.push(((i < 16 ? i : 31 - i) - 7.5) / 7.5); return o; }
  function frames(b, sr, level) { /* old chips change volume 60 times a second in 15 steps */
    var i, v = 0, to = 0, k = 1 - Math.exp(-1 / (sr * .0011)), f = sr / 60;
    for (i = 0; i < b.length; i++) { if (i % Math.round(f) === 0) to = Math.round(SL.clamp(level(i / sr), 0, 1) * 15) / 15; v += (to - v) * k; b[i] *= v; } return b;
  }
  SL.instrument({
    id: 'bass-chip', name: 'Chip bass', group: 'Bass', tip: 'Old game console bass',
    settings: { wave: pick('Wave', 'Which old sound channel plays', 'triangle', [['triangle', 'Soft'], ['square', 'Hollow'], ['thin', 'Thin']]), drop: pct('Drop in', 'The note falls quickly into place', .15), fade: pct('Fade', 'Holds steady, or steps down in volume', .2), crunch: pct('Crunch', 'Rougher, like a worn out speaker', .1) },
    note: function (s, x) {
      var n = x.n(x.seconds + .07), t = s.wave === 'triangle' ? stepTable(x, nesTriangle(), 'nes') : pulseTable(x, s.wave === 'thin' ? .125 : .5), b = play(x, n, [{ t: t, g: .7, ph: 0 }], function (q) { return s.drop * 2400 * Math.max(0, 1 - q / .06); })[0];
      if (s.crunch) { D.crush(b, 8 - s.crunch * 5.5, 1 + s.crunch * 7); D.filter(b, x.sr, 'low', 9000 - s.crunch * 3000, .7); } if (x.vel < .95) D.filter(b, x.sr, 'low', 900 + x.vel * 8000, .6);
      return done(tailOff(frames(b, x.sr, function (q) { return Math.exp(-q * s.fade * s.fade * 14) * (q < x.seconds ? 1 : Math.max(0, .5 - (q - x.seconds) * 14)); }), x.sr, .004), x, .16, 1);
    },
  });
  SL.instrument({
    id: 'bass-upright', name: 'Upright bass', group: 'Bass', tip: 'Big wooden bass plucked with a finger',
    settings: { bright: pct('Brightness', 'Soft flesh, or snapping string', .35), ring: pct('Ring out', 'How long notes keep sounding', .45), body: pct('Body', 'How much the big wooden box booms', .55), finger: pct('Finger noise', 'The thump and slap of the hand', .35), slide: pct('Slide in', 'Leans into the note from below', .15) },
    note: function (s, x) {
      var t = ringTime(x, 2.1, 30) * (.3 + s.ring * 1.4), rel = .13, n = x.n(Math.min(x.seconds + rel, t)), b = pair(x, n, { t60: t, high: t * (.05 + s.bright * .16), pos: .28, bright: expo(s.bright, 350, 3800) * (.45 + x.vel * .55) + x.hz, noise: .15 + s.finger * .3, rel: rel }, 1.2, .35);
      b = bendTape(b, x.sr, function (q) { return 9 * x.vel * Math.exp(-q * 9) - s.slide * 260 * Math.exp(-q * 26); });
      smear(b, x.sr, .4); body(b, x.sr, [[98, 4, 1], [196, 4, .8], [430, 3, .5], [900, 2, .35]], s.body * 3);
      lay(b, D.multiply(air(x, x.n(.09), 'low', 420, 1), D.decay(x.n(.09), x.sr, .08, .001)), s.finger * .7); lay(b, ticks(x, .02, 'band', 1900, .9), s.finger * (.25 + s.bright * .5) * x.vel);
      return done(tailOff(b, x.sr, .03), x);
    },
  });

  /* ---- leads ---- */
  var wobbleTip = 'The pitch gently shakes', attackTip = 'Starts at once, or swells in slowly';
  SL.instrument({
    id: 'lead-saw', name: 'Saw lead', group: 'Leads', tip: 'Big buzzing synth for tunes that cut through',
    settings: { bright: pct('Brightness', 'Dark and soft, or open and clear', .55), thick: pct('Thickness', 'One voice, or many slightly apart', .45), attack: pct('Attack softness', attackTip, .05), wobble: pct('Wobble', wobbleTip, .25), scoop: pct('Slide in', 'Leans into the note from below', .1) },
    note: function (s, x) {
      var a = expo(s.attack, .004, .8), e = hold(x, a, .6, .8, .16), chs = play(x, e.length, crowd(x, sawTable(x), 5, 2 + s.thick * s.thick * 32, .25 + s.thick * .7, { vib: s.wobble * 28, rate: 5.4, late: .25 }).concat([{ t: pulseTable(x, .5), g: .3, vib: s.wobble * 28, rate: 5.4, late: .25 }]), s.scoop ? function (q) { return -s.scoop * 500 * Math.exp(-q * 22); } : null), cut = expo(s.bright, 450, 11000) * (.45 + x.vel * .55) + x.hz * 1.5;
      low(chs, x.sr, function (t) { return cut * (1 + .8 * Math.exp(-t * 7) * x.vel); }, 1.1, true);
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'lead-soft', name: 'Soft lead', group: 'Leads', tip: 'Smooth singing tone, easy on the ears',
    settings: { bright: pct('Brightness', 'Dark and soft, or open and clear', .35), attack: pct('Attack softness', attackTip, .3), wobble: pct('Wobble', wobbleTip, .35), air: pct('Air', 'A little breath around the note', .15) },
    note: function (s, x) {
      var a = expo(s.attack, .006, .9), e = hold(x, a, 1, .85, .25), n = e.length, v = { vib: s.wobble * 32, rate: 5, late: .35 }, chs = play(x, n, [{ t: triTable(x), g: 1.1, vib: v.vib, rate: v.rate, late: v.late, ph: 0 }].concat(crowd(x, sawTable(x), 2, 7, .7, v).map(function (q) { q.g *= .1 + s.bright * .5 * (.5 + x.vel * .5); return q; }))), cut = expo(s.bright, 500, 6000) * (.5 + x.vel * .5) + x.hz;
      low(chs, x.sr, function (t) { return cut * (.6 + .4 * Math.min(1, t / (a + .05))); }, .8);
      if (s.air) lay(chs, air(x, n, 'band', x.hz * 2 + 1500, .8), s.air * .35);
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'lead-chip', name: 'Chip lead', group: 'Leads', tip: 'Old game console melody sound',
    settings: { wave: pick('Wave', 'How hollow or thin the beep is', 'quarter', [['half', 'Hollow'], ['quarter', 'Bright'], ['thin', 'Thin']]), fade: pct('Fade', 'Holds steady, or steps down in volume', .35), wobble: pct('Wobble', 'The pitch shakes once the note is held', .3), slide: pct('Slide in', 'Jumps up into the note', .1), echo: pct('Echo', 'A quiet copy after the note ends', .3) },
    note: function (s, x) {
      var tail = .03 + (s.echo ? .28 : 0), n = x.n(x.seconds + tail), w = { half: .5, quarter: .25, thin: .125 }[s.wave], b = play(x, n, [{ t: pulseTable(x, w), g: .5, ph: 0, vib: s.wobble * 35, rate: 6, late: .22 }], function (q) { return q < .067 ? -Math.ceil((1 - q / .067) * 3) * s.slide * 170 : 0; })[0], end = Math.exp(-x.seconds * s.fade * s.fade * 9);
      if (x.vel < .95) D.filter(b, x.sr, 'low', 1500 + x.vel * 9000 + x.hz, .6);
      return done(tailOff(frames(b, x.sr, function (q) { var o = q - x.seconds; return o < 0 ? Math.exp(-q * s.fade * s.fade * 9) : o < .03 ? 0 : s.echo * .5 * Math.max(end, .4) * Math.max(0, 1 - (o - .03) / (tail - .04)); }), x.sr, .004), x, .14);
    },
  });
  SL.instrument({
    id: 'lead-triangle', name: 'Triangle lead', group: 'Leads', tip: 'Round, pure beep, softer than the chip lead',
    settings: { steps: pct('Roughness', 'Smooth, or stepped like an old game console', .3), attack: pct('Attack softness', attackTip, .05), fade: pct('Fade', 'Holds steady, or dies away', .3), wobble: pct('Wobble', wobbleTip, .25) },
    note: function (s, x) {
      var e = hold(x, expo(s.attack, .003, .6), .1 + (1 - s.fade) * 2, 1 - s.fade * .9, .1), v = { vib: s.wobble * 32, rate: 5.6, late: .25, ph: 0 }, g = s.steps, p = play(x, e.length, [Object.assign({ t: triTable(x), g: 1 - g }, v), Object.assign({ t: pulseTable(x, .5), g: g * .12 * x.vel }, v)]), b = p[0], q;
      if (g) { q = table(room4(x), function (k) { return k === 1 ? [0, .8] : k & 1 && k > 13 ? [0, .9 / k] : k & 1 ? [0, .81 / (k * k)] : 0; }, 'rough'); D.mix(b, play(x, e.length, [Object.assign({ t: q, g: g }, v)])[0], 0, 1); }
      if (x.vel < .95) D.filter(b, x.sr, 'low', 600 + x.vel * 8000 + x.hz, .6);
      return done(D.multiply(b, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'whistle', name: 'Whistle', group: 'Leads', tip: 'Someone whistling a tune',
    settings: { breath: pct('Breath', 'Air around the note', .35), wobble: pct('Wobble', wobbleTip, .4), scoop: pct('Slide in', 'Leans into the note from below', .35), attack: pct('Attack softness', attackTip, .25) },
    note: function (s, x) {
      var e = hold(x, expo(s.attack, .015, .5), 1, .9, .09), n = e.length, b = play(x, n, [{ t: table(Math.min(3, room4(x)), function (k) { return [1, .01 + x.vel * .1, .02 * x.vel][k - 1]; }), g: .7, vib: s.wobble * 45, rate: 5.6, late: .22, drift: 7, am: .12, amRate: 6 }], function (q) { return -s.scoop * 420 * Math.exp(-q * 26); })[0], h = air(x, n, 'band', Math.min(9000, x.hz * 1.02), 9), g = air(x, n, 'high', 2500, .6);
      lay(b, h, s.breath * .35); lay(b, g, s.breath * .16 * (.4 + x.vel * .6));
      D.multiply(b, e); lay(b, ticks(x, .05, 'band', x.hz * 1.6 + 800, 1.2), s.breath * .3);
      return done(b, x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'flute', name: 'Flute', group: 'Leads', tip: 'Wooden or silver flute with real breath',
    settings: { bright: pct('Brightness', 'Dark wood, or bright silver', .45), breath: pct('Breath', 'Air around the note', .35), wobble: pct('Wobble', 'The gentle shake a player adds', .4), attack: pct('Attack softness', attackTip, .25), puff: pct('Puff', 'The little burst of air at the start', .4) },
    note: function (s, x) {
      var a = expo(s.attack, .02, .6), e = hold(x, a, 1, .92, .13), n = e.length, lowEnd = SL.clamp((72 - x.midi) / 24, 0, 1), br = (.35 + s.bright * 1.1) * (.45 + x.vel * .55), amp = [1, .35 + lowEnd * .5, .16 + lowEnd * .3, .1, .05, .03, .02], sr = x.sr, r = 5.1, i, w, late,
        b = play(x, n, [{ t: table(Math.min(7, room4(x)), function (k) { return k === 1 ? 1 : amp[k - 1] * br; }), g: .7, vib: s.wobble * 14, rate: r, late: .3, drift: 4, ph: 0 }], function (q) { return -25 * Math.exp(-q * 30); })[0], cut = x.hz * 2 + expo(s.bright, 1200, 9000) * (.4 + x.vel * .6);
      D.filter(b, sr, 'low', function (t) { return cut * (1 + .5 * s.wobble * Math.sin(TAU * r * t) * SL.clamp((t - .15) / .3, 0, 1)) * (.4 + .6 * Math.min(1, t / (a * 1.3))); }, .7);
      lay(b, D.filter(D.noise(n, x.rnd, 'pink'), sr, 'band', x.hz * 1.9 + 900, .8), s.breath * .42); lay(b, air(x, n, 'high', 4000, .6), s.breath * .07);
      for (i = 0; i < n; i++) { late = SL.clamp((i / sr - .15) / .3, 0, 1); w = Math.sin(TAU * r * i / sr + .5); b[i] *= 1 + w * .2 * s.wobble * late; }
      D.multiply(b, e); w = x.n(.09);
      lay(b, D.multiply(air(x, w, 'band', x.hz * 2.02, 5), D.decay(w, sr, .085, .012)), s.puff * .75); lay(b, D.multiply(air(x, w, 'band', 2800, .7), D.decay(w, sr, .06, .008)), s.puff * .4);
      return done(b, x, .16, e.top);
    },
  });

  /* ---- pads ---- */
  var ringTip = 'How long the sound lingers after the note ends', moveTip = 'How much the sound slowly shifts', sizeTip = 'A few players, or a whole room of them';
  function slow(x, n, rate) { var d = D.drift(Math.ceil(n / 256) + 2, x.sr / 256, rate, x.rnd); return function (t) { return d[Math.min(d.length - 1, Math.floor(t * x.sr / 256))]; }; }
  function swell(s, x, lo, hi, rel) { return hold(x, expo(s.attack, lo, hi), 2, .92, rel); }
  SL.instrument({
    id: 'pad-warm', name: 'Warm pad', group: 'Pads', tip: 'Soft wide blanket of sound',
    settings: { attack: pct('Attack softness', attackTip, .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .4), move: pct('Movement', moveTip, .4), wide: pct('Width', 'Narrow and close, or wide around you', .7), ring: pct('Ring out', ringTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .02, 2.2, .25 + s.ring * 2), n = e.length, chs = play(x, n, crowd(x, sawTable(x), 6, 9 + s.move * 7, s.wide, { drift: 1 + s.move * 5, am: s.move * .4, amRate: .7 }).concat([{ t: triTable(x), m: .5, g: .35 }])), cut = expo(s.bright, 260, 5000) * (.5 + x.vel * .5) + x.hz * .9, m = slow(x, n, .5);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 2.2 * s.move); }, .9, true);
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-glass', name: 'Glass pad', group: 'Pads', tip: 'Clear, icy tones that glint in and out',
    settings: { attack: pct('Attack softness', attackTip, .4), sparkle: pct('Sparkle', 'Adds high glinting tones', .5), move: pct('Shimmer', 'Tones fade in and out on their own', .5), ring: pct('Ring out', ringTip, .6) },
    note: function (s, x) {
      var e = swell(s, x, .008, 1.8, .4 + s.ring * 2.2), n = e.length, v = [], k = (.2 + s.sparkle * 1.1) * (.4 + x.vel * .6), t = sineTable(), c = s.move * 5 + 1, chs;
      [[1, 1, .15], [2, .4, .5], [3, .3 * k, .7], [4.02, .3 * k, .8], [5.03, .2 * k, .9], [6.79, .16 * k, 1], [8.05, .16 * k, 1], [12.1, .08 * k, 1]].forEach(function (q, i) { var w = i ? .7 : .25; if (x.hz * q[0] > 9000) return; v.push({ t: t, m: q[0], c: c * .4, g: q[1] * (i ? .5 : .7), pan: -w * (i ? 1 : .3), am: q[2] * s.move, amRate: 1 + i * .3 }, { t: t, m: q[0], c: -c, g: q[1] * (i ? .5 : .3), pan: w, am: q[2] * s.move, amRate: 1.2 + i * .3 }); });
      chs = play(x, n, v); shape(chs, e);
      lay(chs, struck(x, [[2.76, .5, .5], [5.4, .4, .3], [8.9, .3, .15]], .8, 9000), s.sparkle * .4 * x.vel * (1 - s.attack));
      return done(both(chs, function (b) { tailOff(b, x.sr, .05); }), x, .15, e.top);
    },
  });
  var VOWELS = { ooh: [[320, 90, 1], [780, 110, .22], [2400, 200, .02], [3300, 250, .01]], ohh: [[460, 90, 1], [820, 110, .4], [2600, 200, .04], [3400, 250, .02]], aah: [[740, 120, 1], [1150, 130, .6], [2700, 220, .16], [3500, 300, .1]], ehh: [[560, 100, 1], [1750, 150, .3], [2550, 200, .2], [3500, 300, .08]], mmm: [[250, 80, 1], [1000, 150, .04], [2200, 200, .02], [3000, 300, .005]] };
  SL.instrument({
    id: 'pad-choir', name: 'Choir', group: 'Pads', tip: 'A group of voices holding one vowel',
    settings: { vowel: pick('Vowel', 'What the voices sing', 'aah', [['mmm', 'Mmm'], ['ooh', 'Ooh'], ['ohh', 'Ohh'], ['aah', 'Aah'], ['ehh', 'Ehh']]), size: pct('Choir size', sizeTip, .5), attack: pct('Attack softness', attackTip, .4), wobble: pct('Wobble', 'How much the singers shake each note', .4), breath: pct('Breath', 'Air around the voices', .25), ring: pct('Ring out', ringTip, .4) },
    note: function (s, x) {
      var e = swell(s, x, .03, 1.6, .2 + s.ring * 1.6), n = e.length, V = VOWELS[s.vowel], big = 1 + SL.clamp((x.midi - 55) / 24, 0, 1) * .16, ph = SL.rng(5), tab = table(Math.min(140, room4(x)), function (k) { var f = k * x.hz, g = 0, p = ph() * TAU; V.forEach(function (m, i) { var u = (f - Math.max(m[0] * big, i ? 0 : x.hz)) / (m[1] * 1.1); g += m[2] * (i > 1 ? .4 + x.vel * .8 : 1) / (1 + u * u); }); g = (g + .012) * Math.pow(k, -.35); return [g * Math.sin(p), g * Math.cos(p)]; }), count = 3 + Math.round(s.size * 6), chs, b, w;
      chs = play(x, n, crowd(x, tab, count, 6 + s.size * 9, .85, { vib: 4 + s.wobble * 34, rate: 5.1, late: .3, drift: 9, am: .35, amRate: 2.5 }), function (q) { return -30 * Math.exp(-q * 14); });
      if (s.breath) { b = D.noise(n, x.rnd); w = D.filter(b.slice(), x.sr, 'band', V[0][0] * 1.5, 1.5); D.mix(w, D.filter(b, x.sr, 'band', 3200, .9), 0, .5); lay(chs, w, s.breath * .45); }
      low(chs, x.sr, function (t) { return 1500 + 9000 * Math.min(1, t / (expo(s.attack, .03, 1.6) + .05)) * (.4 + x.vel * .6); }, .6);
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-dark', name: 'Dark pad', group: 'Pads', tip: 'Low, brooding cloud for caves and danger',
    settings: { attack: pct('Attack softness', attackTip, .55), bright: pct('Brightness', 'Almost buried, or growling', .3), unease: pct('Unease', 'A second note that clashes with the first', .1), rumble: pct('Rumble', 'Deep noise underneath', .3), ring: pct('Ring out', ringTip, .6) },
    note: function (s, x) {
      var e = swell(s, x, .03, 2.8, .3 + s.ring * 2.4), n = e.length, saw = sawTable(x), sq = pulseTable(x, .5), chs = play(x, n, [{ t: saw, c: -9, g: .5, pan: -.7, drift: 6 }, { t: saw, c: 8, g: .5, pan: .7, drift: 6 }, { t: sq, m: .5, c: 3, g: .4, drift: 3, pan: -.2 }, { t: sq, c: -2, g: .35, drift: 4, pan: .2 }, { t: saw, c: 104, g: s.unease * .8, pan: .5, drift: 8, am: .6, amRate: .8 }]), cut = expo(s.bright, 170, 2200) * (.5 + x.vel * .5) + x.hz * .6, m = slow(x, n, .35);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 1.8); }, 1.6, true);
      if (s.rumble) both(chs, function (b) { lay(b, D.filter(D.noise(n, x.rnd, 'brown'), x.sr, 'low', 220, .7), s.rumble * .9); });
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'pad-sweep', name: 'Sweep pad', group: 'Pads', tip: 'A filter slowly opens and closes across the sound',
    settings: { time: { label: 'Sweep time', tip: 'Seconds for one full rise and fall', value: 4, min: .5, max: 12, step: .1, unit: 's' }, height: pct('Sweep height', 'How far the filter travels', .6), sharp: pct('Sharpness', 'Gentle, or a whistling edge', .4), attack: pct('Attack softness', attackTip, .4), ring: pct('Ring out', ringTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .02, 2, .25 + s.ring * 2), n = e.length, chs = play(x, n, crowd(x, sawTable(x), 5, 13, .8, { drift: 3 }).concat(crowd(x, pulseTable(x, .3), 2, 5, .5))), base = (140 + x.hz * .8) * (.6 + x.vel * .6), oct = s.height * 5 * (.6 + x.vel * .4), Q = .8 + s.sharp * s.sharp * 8;
      chs.forEach(function (b, c) { D.filter(b, x.sr, 'low', function (t) { return Math.min(14000, base * Math.pow(2, oct * (.5 - .5 * Math.cos(TAU * (t / s.time + c * .05))))); }, Q); D.filter(b, x.sr, 'low', function (t) { return Math.min(15000, 1.6 * base * Math.pow(2, oct * (.5 - .5 * Math.cos(TAU * (t / s.time + c * .05))))); }, .6); });
      return done(shape(chs, e), x, .15, e.top);
    },
  });
  SL.instrument({
    id: 'strings', name: 'Strings', group: 'Pads', tip: 'A section of violins, violas and cellos',
    settings: { attack: pct('Attack softness', 'Short bow strokes, or slow swells', .35), bright: pct('Brightness', 'Dark and soft, or open and clear', .45), wobble: pct('Wobble', 'How much the players shake each note', .45), bow: pct('Bow noise', 'The scrape of hair on string', .25), size: pct('Section size', sizeTip, .6), ring: pct('Ring out', ringTip, .25) },
    note: function (s, x) {
      var a = expo(s.attack, .025, 1.6), e = swell(s, x, .025, 1.6, .16 + s.ring * 1.4), n = e.length, ph = SL.rng(9), box = [[280, 90, .8], [460, 120, .7], [1050, 350, .5], [2500, 800, .7], [3400, 900, .4]], count = 2 + Math.round(s.size * 7), chs, h, bow,
        tab = table(room4(x), function (k) { var f = k * x.hz, g = .35, j, u; for (j = 0; j < box.length; j++) { u = (f - box[j][0]) / box[j][1]; g += box[j][2] / (1 + u * u); } g *= Math.pow(k, -1.05) * f / (f + 120); u = (ph() - .5) * 2; return [g * Math.cos(u), g * Math.sin(u)]; });
      chs = play(x, n, crowd(x, tab, count, 5 + s.size * 8, .85, { vib: s.wobble * 26, rate: 5.6, late: .18 + a * .2, drift: 5, am: .3, amRate: 4 }), function (q) { return -18 * Math.exp(-q * 18); });
      h = expo(s.bright, 900, 9500) * (.4 + x.vel * .6) + x.hz; low(chs, x.sr, function (t) { return h * (.35 + .65 * Math.min(1, t / (a * 1.2))); }, .7);
      if (s.bow) { bow = D.filter(D.noise(n, x.rnd, 'pink'), x.sr, 'band', 2600 + x.hz, .7); D.multiply(bow, D.points(n, x.sr, [[0, 2.4], [.09, 1], [30, 1]])); lay(chs, bow, s.bow * .55); }
      return done(shape(chs, e), x, .16, e.top);
    },
  });
  SL.instrument({
    id: 'brass', name: 'Brass', group: 'Pads', tip: 'Trumpets and horns, soft or blaring',
    settings: { bright: pct('Boldness', 'Mellow horns, or blaring trumpets', .5), attack: pct('Attack softness', 'A quick stab, or a slow swell', .2), wobble: pct('Wobble', 'How much the players shake each note', .2), growl: pct('Growl', 'A rough buzz in the lips', .08), size: pct('Section size', sizeTip, .4) },
    note: function (s, x) {
      var a = expo(s.attack, .02, 1.2), e = hold(x, a, .5, .82, .14), n = e.length, count = 1 + Math.round(s.size * 5), chs, top = expo(s.bright, 500, 8500) * Math.pow(x.vel, .9) + x.hz * .5, ph = SL.rng(3), i, g, w,
        tab = table(room4(x), function (k) { var f = k * x.hz, u = (f - 1100) / 900, y = (f - 520) / 300, q = (.5 + .7 / (1 + u * u) + .5 / (1 + y * y)) * Math.pow(k, -.75), p = (ph() - .5) * .8; return [q * Math.cos(p), q * Math.sin(p)]; });
      chs = play(x, n, crowd(x, tab, count, 3 + s.size * 9, .7, { vib: s.wobble * 26, rate: 5.3, late: .35, drift: 4, am: .15, amRate: 5 }), function (q) { return -70 * Math.exp(-q / (.012 + a * .25)) + 14 * Math.exp(-Math.pow((q - a * 1.6) / (.03 + a * .3), 2)); });
      low(chs, x.sr, function (t) { var u = Math.min(1, t / (a * 1.15)); return x.hz * 1.2 + 120 + top * u * u * (.75 + .5 * Math.exp(-Math.max(0, t - a) * 5)) * (t > x.seconds ? Math.exp(-(t - x.seconds) * 14) : 1); }, .8, true);
      if (s.growl) for (i = 0; i < n; i++) { w = Math.sin(TAU * 31 * i / x.sr + Math.sin(i / x.sr * 23)); g = 1 - s.growl * .5 * (1 + w); chs[0][i] *= g; chs[1][i] *= g; }
      return done(shape(chs, e), x, .16, e.top);
    },
  });

  /* ---- drones: long beds that never sit still ---- */
  SL.instrument({
    id: 'drone-deep', name: 'Deep drone', group: 'Drones', tip: 'A huge low hum that slowly breathes',
    settings: { bright: pct('Brightness', 'Almost buried, or growling', .35), move: pct('Movement', moveTip, .5), fifth: pct('Second note', 'Adds a steady note five steps above', .3), rumble: pct('Rumble', 'Deep noise underneath', .35), attack: pct('Attack softness', attackTip, .5) },
    note: function (s, x) {
      var e = swell(s, x, .1, 5, 2.4), n = e.length, saw = sawTable(x), tri = triTable(x), m = slow(x, n, .1 + s.move * .5), cut = expo(s.bright, 140, 2600) * (.5 + x.vel * .5) + x.hz, chs = play(x, n, [{ t: saw, c: -5 - s.move * 5, g: .5, pan: -.8, am: s.move * .6, amRate: .3 }, { t: saw, c: 5 + s.move * 5, g: .5, pan: .8, am: s.move * .6, amRate: .35 }, { t: tri, m: .5, g: .7 }, { t: tri, g: .5 }, { t: saw, m: 1.4983, g: s.fifth * .75, pan: .3, am: .4, amRate: .25 }, { t: saw, m: 2.003, g: .18, pan: -.3, am: .9, amRate: .3 }]);
      low(chs, x.sr, function (t) { return cut * Math.pow(2, (m(t) - .5) * 3 * s.move); }, 1.3, true);
      if (s.rumble) both(chs, function (b) { lay(b, D.filter(D.noise(n, x.rnd, 'brown'), x.sr, 'low', 160, .7), s.rumble * .9); });
      return done(shape(chs, e), x, .14, e.top);
    },
  });
  SL.instrument({
    id: 'drone-metal', name: 'Metal drone', group: 'Drones', tip: 'Bowed metal plates, uneasy and cold',
    settings: { harsh: pct('Harshness', 'Smooth hum, or scraping overtones', .4), move: pct('Movement', moveTip, .6), strange: pct('Strangeness', 'Moves the overtones further out of tune', .5), scrape: pct('Scrape', 'Noise of metal rubbing on metal', .3), attack: pct('Attack softness', attackTip, .45) },
    note: function (s, x) {
      var e = swell(s, x, .1, 5, 2.6), n = e.length, t = sineTable(), v = [], k = (.25 + s.harsh) * (.5 + x.vel * .5), q = s.strange, chs, w, A;
      [[1, 0, 1], [2, .09, .5], [3, -.24, .5], [4, .32, .42], [5, .63, .36], [7, -.38, .28], [9, .52, .22], [12, .9, .16], [16, -.8, .1]].forEach(function (p, i) { var f = p[0] + p[1] * q, g = p[2] * (i ? k : 1) * .4, w = i ? .8 : .3; if (x.hz * f > 9500) return; v.push({ t: t, m: f, c: 1.5 + i, g: g * (i ? 1 : 1.3), pan: -w, am: i ? s.move : s.move * .3, amRate: .5 + i * .12 }, { t: t, m: f, c: -3 - i, g: g * (i ? 1 : .5), pan: w, am: i ? s.move : s.move * .3, amRate: .6 + i * .1 }); });
      chs = play(x, n, v);
      if (s.scrape) { w = D.noise(n, x.rnd); A = D.filter(w.slice(), x.sr, 'band', Math.min(9000, x.hz * (5 + .63 * q)), 25); D.mix(A, D.filter(w, x.sr, 'band', Math.min(10000, x.hz * (9 + .52 * q) + 400), 8), 0, .4); w = slow(x, n, 1.5); D.gain(A, function (z) { return w(z) * w(z); }, x.sr); lay(chs, A, s.scrape * .8); }
      return done(shape(chs, e), x, .14, e.top);
    },
  });
  SL.instrument({
    id: 'drone-air', name: 'Air drone', group: 'Drones', tip: 'Wind singing one note through a pipe',
    settings: { tone: pct('Tone', 'Mostly wind, or mostly note', .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .4), move: pct('Movement', 'How much the wind comes and goes', .5), attack: pct('Attack softness', attackTip, .45) },
    note: function (s, x) {
      var e = swell(s, x, .08, 4.5, 2.2), n = e.length, chs = [0, 1].map(function () {
        var w = D.noise(n, x.rnd), o = D.buffer(n), Q = 6 + s.tone * 40, b = (.15 + s.bright) * (.5 + x.vel * .5) * (1 + 2 * SL.clamp((150 - x.hz) / 90, 0, 1));
        [[1, 1], [2, .5 * b], [3, .5 * b], [5, .35 * b]].forEach(function (p, i) { if (x.hz * p[0] > 12000) return; var g = slow(x, n, .5 + i * .3), c = D.filter(w.slice(), x.sr, 'band', x.hz * p[0], Q), j, u, G = p[1] * Math.sqrt(Q) * .5; for (j = 0; j < n; j++) { if ((j & 255) === 0) u = G * (1 - s.move * .85 * g(j / x.sr)); o[j] += c[j] * u; } });
        D.mix(o, D.filter(w, x.sr, 'band', expo(s.bright, 500, 4500), .6), 0, .16 * (1 - s.tone * .7)); return o;
      });
      var hum = play(x, n, [{ t: triTable(x), g: s.tone * .28, c: 2, drift: 4, am: .4, amRate: .6, pan: -.4 }, { t: triTable(x), g: s.tone * .28, c: -2, drift: 4, am: .4, amRate: .6, pan: .4 }]);
      D.mix(chs[0], hum[0], 0, 1); D.mix(chs[1], hum[1], 0, 1);
      return done(shape(chs, e), x, .14, e.top);
    },
  });

  /* ---- drums ---- */
  var ROWS = [['kick', 'Kick'], ['snare', 'Snare'], ['clap', 'Clap'], ['hat', 'Closed hat'], ['open', 'Open hat'], ['tom1', 'High tom'], ['tom2', 'Low tom'], ['crash', 'Crash'], ['ride', 'Ride'], ['shaker', 'Shaker'], ['perc', 'Extra hit']];
  var LEVEL = { kick: .21, snare: .2, clap: .17, hat: .085, open: .1, tom1: .18, tom2: .18, crash: .15, ride: .095, shaker: .07, perc: .13 };
  function tune() { return { label: 'Tuning', tip: 'Every drum lower or higher', value: 0, min: -12, max: 12, step: 1, unit: 'keys' }; }

  /* Drum building blocks. T.f follows Tuning, T.r follows Ring out. */
  function drumTools(s, x) {
    var sr = x.sr, T = { f: Math.pow(2, s.tune / 12), r: Math.pow(2, (s.ring - .5) * 2.6), v: x.vel, sr: sr, x: x };
    T.sum = function (parts) { var n = 1; parts.forEach(function (p) { n = Math.max(n, p[0].length + Math.round((p[2] || 0) * sr)); }); var o = D.buffer(n); parts.forEach(function (p) { if (p[1]) D.mix(o, p[0], Math.round((p[2] || 0) * sr), p[1]); }); return o; };
    /* A drum skin: a tone falling from f0 to f1 (Hz). fall: seconds of the drop, sat: warm push, flat: seconds it holds before fading. */
    T.skin = function (sec, f0, f1, fall, o) {
      o = o || {}; var n = x.n(sec * 1.05), b = D.buffer(n), p = o.ph || 0, k = Math.exp(-1 / (fall * sr)), g = 1, d = Math.exp(-6.9 / (sec * sr)), a = Math.max(1, (o.at || .0008) * sr), e = 1, fl = (o.flat || 0) * sr, i, v;
      for (i = 0; i < n; i++) { p += TAU * (f1 + (f0 - f1) * g) * T.f / sr; g *= k; if (i > fl) e *= d; v = Math.sin(p); if (o.fm) v = Math.sin(p + o.fm * e * Math.sin(p * 1.41)); b[i] = v * e * (i < a ? i / a : 1); }
      if (o.sat) { for (i = 0; i < n; i++) b[i] = Math.tanh(b[i] * (1 + o.sat * 4)) / Math.tanh(1 + o.sat * 4); }
      return b;
    };
    T.hiss = function (sec, type, cut, q, o) { o = o || {}; var n = x.n(sec * 1.05), b = D.filter(D.noise(n, x.rnd, o.color), sr, type, cut, q); return D.multiply(b, D.decay(n, sr, sec, o.at || .0006)); };
    T.bars = function (sec, list) { return D.modes(x.n(sec * 1.4), sr, list.map(function (m) { return { f: m[0] * T.f, a: m[1], d: m[2] * sec }; })); };
    /* Six clashing square waves, the classic drum machine metal. */
    T.metal = function (sec, base, cut, o) {
      var n = x.n(sec * 1.05), b = D.buffer(n); [1, 1.483, 1.8, 2.546, 2.63, 3.897].forEach(function (m) { D.mix(b, D.osc(n, sr, 'square', base * m * T.f, { phase: x.rnd() }), 0, .2); });
      D.filter(b, sr, 'high', cut, .9); D.filter(b, sr, 'band', cut * 1.35, .6); return D.multiply(b, D.decay(n, sr, sec, (o && o.at) || .0008));
    };
    /* A real cymbal: dozens of unrelated tones and a wash of noise, the treble dying first. */
    T.plate = function (sec, lo, hi, count, o) {
      o = o || {}; var list = [], i, f, n = x.n(sec * 1.1), b, w, r = SL.rng(o.seed || 7), h;
      for (i = 0; i < count; i++) { f = lo * Math.pow(hi / lo, (i + r()) / count); list.push({ f: f * T.f, a: (.3 + r()) * Math.pow(f / lo, o.tilt === undefined ? .25 : o.tilt) / Math.sqrt(count), d: sec * (.35 + .8 * r()) * Math.pow(lo / f, .3) }); }
      b = D.modes(n, sr, list); w = D.filter(D.noise(n, x.rnd), sr, 'high', o.air || 5000, .6); h = D.decay(n, sr, sec * .8, o.at || .002);
      for (i = 0; i < n; i++) b[i] = b[i] * Math.min(1, i / ((o.at || .0015) * sr)) + w[i] * h[i] * (o.wash === undefined ? .25 : o.wash);
      return tailOff(b, sr, sec * .3);
    };
    /* Hands: several quick bursts, then the room. */
    T.clap = function (gaps, cut, q, sec) { var p = gaps.map(function (g, i) { return [T.hiss(.018 + i * .002, 'band', cut * T.f * (.94 + x.rnd() * .12), q), .75, g]; }), last = gaps[gaps.length - 1]; p.push([T.hiss(sec, 'band', cut * T.f, q, { at: .002 }), .9, last + .009]); return T.sum(p); };
    T.click = function (sec, cut, q) { return T.hiss(sec, 'band', cut, q || .8); };
    T.room = function (b, sec, damp, mix, from) { var r = D.room(D.filter(b.slice(), sr, 'high', from || 260, .6), sr, sec, damp, x.rnd), n = Math.min(r[0].length, b.length + x.n(sec * .8)); return r.map(function (c) { c = c.slice(0, n); for (var i = 0; i < n; i++) c[i] = c[i] * mix * 1.6 + (i < b.length ? b[i] : 0); return tailOff(c, sr, sec * .3); }); };
    return T;
  }
  function kit(id, name, tip, extra, voices, after) {
    var settings = { tune: tune(), punch: pct('Punch', 'Softer hits, or a harder smack at the start', .5), ring: pct('Ring out', 'Short and tight, or long and loose', .5), bright: pct('Brightness', 'Dark and soft, or open and clear', .5) }, k;
    for (k in extra) settings[k] = extra[k];
    SL.instrument({
      id: id, name: name, group: 'Drums', tip: tip, settings: settings, rows: ROWS.map(function (r) { return { id: r[0], name: r[1] }; }),
      note: function (s, x) {
        var T = drumTools(s, x), chs = voices[x.row](T, s, x), top = 20000 * Math.pow(.32 + .68 * x.vel, 1.3);
        if (!Array.isArray(chs)) chs = [chs];
        if (after) chs = after(chs, T, s, x) || chs;
        if (s.bright < .5) top = Math.min(top, expo(s.bright * 2, 900, 18000));
        chs.forEach(function (b) {
          var i, h; if (top < 17000) D.filter(b, x.sr, 'low', top, .6);
          if (s.bright > .5) { h = D.filter(b.slice(), x.sr, 'high', 3000, .6); for (i = 0; i < b.length; i++) b[i] += h[i] * (s.bright - .5) * 4; }
          tailOff(b, x.sr, .01);
        });
        return done(chs, x, LEVEL[x.row]);
      },
    });
  }

  kit('kit-deep', 'Deep kit', 'Booming electronic drums with a very long kick', { boom: pct('Boom', 'How long and heavy the kick is', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin((.35 + s.boom * 1.9) * T.r, 90 + s.punch * 190, 47, .028, { sat: .12 + s.boom * .35, flat: s.boom * .12 }), 1], [T.click(.008, 2200), s.punch * .5 * T.v]]); },
    snare: function (T, s) { return T.sum([[T.skin(.13 * T.r, 280, 178, .012), .7], [T.skin(.09 * T.r, 400, 331, .01), .4], [T.hiss(.22 * T.r, 'high', 1700, .7), .3 + s.punch * .35]]); },
    clap: function (T, s) { return T.clap([0, .01, .021], 1050, 1.6, .22 * T.r); },
    hat: function (T) { return T.metal(.055 * T.r, 205, 7000); }, open: function (T) { return T.metal(.5 * T.r, 205, 6500); },
    tom1: function (T, s) { return T.sum([[T.skin(.42 * T.r, 175 + s.punch * 60, 158, .04), 1], [T.hiss(.06, 'low', 900, .7), .12]]); },
    tom2: function (T, s) { return T.sum([[T.skin(.55 * T.r, 108 + s.punch * 50, 92, .05), 1], [T.hiss(.07, 'low', 700, .7), .12]]); },
    crash: function (T) { return T.sum([[T.metal(1.6 * T.r, 260, 4200), 1], [T.hiss(1.2 * T.r, 'high', 5500, .6), .18]]); },
    ride: function (T) { return T.sum([[T.metal(.9 * T.r, 330, 5200), .7], [T.metal(.12, 420, 3000), .5]]); },
    shaker: function (T) { return T.hiss(.05 * T.r, 'high', 6000, .8, { at: .008 }); },
    perc: function (T) { var n = T.x.n(.34 * T.r), b = D.osc(n, T.sr, 'square', 540 * T.f); D.mix(b, D.osc(n, T.sr, 'square', 800 * T.f), 0, 1); D.filter(b, T.sr, 'band', 900 * T.f, 1.4); var e = D.decay(n, T.sr, .3 * T.r, .001), i; for (i = 0; i < n; i++) b[i] *= e[i] * (.45 + .55 * Math.exp(-i / T.sr * 60)); return b; },
  });
  kit('kit-house', 'House kit', 'Tight, punchy dance drums', { grit: pct('Grit', 'Pushes the drums until they crunch', .2) }, {
    kick: function (T, s) { return T.sum([[T.skin(.42 * T.r, 170 + s.punch * 260, 51, .024, { sat: .3 + s.punch * .3, flat: .04 }), 1], [T.click(.006, 3800), s.punch * .7 * T.v], [T.hiss(.02, 'low', 900, .8), .25]]); },
    snare: function (T, s) { return T.sum([[T.skin(.11 * T.r, 330, 205, .012, { sat: .2 }), .8], [T.skin(.08 * T.r, 480, 355, .01), .45], [T.hiss(.17 * T.r, 'high', 900, .7), .45], [T.hiss(.09 * T.r, 'high', 4500, .7), .25 + s.punch * .3]]); },
    clap: function (T) { return T.room(T.clap([0, .009, .018, .028], 1350, 1.1, .16 * T.r), .35 * T.r, .3, .28); },
    hat: function (T) { return T.sum([[T.plate(.07 * T.r, 3500, 14000, 26, { air: 8000, wash: .9 }), 1]]); },
    open: function (T) { return T.plate(.42 * T.r, 3200, 14000, 34, { air: 7500, wash: .8, at: .001 }); },
    tom1: function (T, s) { return T.sum([[T.skin(.3 * T.r, 260 + s.punch * 120, 150, .035, { sat: .2 }), 1], [T.hiss(.09, 'band', 1200, .7), .22]]); },
    tom2: function (T, s) { return T.sum([[T.skin(.38 * T.r, 170 + s.punch * 90, 88, .04, { sat: .2 }), 1], [T.hiss(.1, 'band', 900, .7), .22]]); },
    crash: function (T) { return [3, 4].map(function (q) { return T.plate(1.7 * T.r, 900, 14000, 46, { seed: q, air: 5000, wash: .45 }); }); },
    ride: function (T) { return T.sum([[T.plate(1.1 * T.r, 2600, 12000, 30, { seed: 12, air: 8000, wash: .15 }), .8], [T.bars(.5 * T.r, [[3150, .5, 1], [4420, .35, .7], [5830, .3, .5]]), .6]]); },
    shaker: function (T) { return T.sum([[T.hiss(.03, 'band', 7500, 1, { at: .008 }), .5], [T.hiss(.07 * T.r, 'band', 8500, 1, { at: .004 }), 1, .014]]); },
    perc: function (T) { return T.sum([[T.bars(.06 * T.r, [[485, 1, 1], [1690, .8, .6], [2630, .3, .4]]), 1], [T.click(.006, 4000), .4]]); },
  }, function (chs, T, s) { if (s.grit) both(chs, function (b) { D.gain(b, .7 / Math.max(.05, D.peak([b]))); D.drive(b, s.grit * s.grit * .6); }); });

  kit('kit-lofi', 'Dusty kit', 'Muffled drums from an old worn record', { dust: pct('Dust', 'Crackle and wear on the record', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin(.3 * T.r, 110 + s.punch * 70, 58, .03, { sat: .5 }), 1], [T.hiss(.025, 'low', 700, .8), .35 + s.punch * .3], [T.hiss(.2 * T.r, 'low', 260, .7), .12]]); },
    snare: function (T, s) { return T.sum([[T.bars(.16 * T.r, [[176, .8, 1], [287, .5, .7], [410, .3, .5]]), 1], [T.hiss(.16 * T.r, 'band', 1900, .5), .6], [T.click(.01, 1500), s.punch * .6]]); },
    clap: function (T) { return T.clap([0, .013, .024], 900, 1.2, .12 * T.r); },
    hat: function (T) { return T.plate(.06 * T.r, 2200, 8000, 20, { air: 4500, wash: .7, seed: 5 }); }, open: function (T) { return T.plate(.3 * T.r, 2000, 8000, 26, { air: 4000, wash: .6, seed: 5 }); },
    tom1: function (T) { return T.sum([[T.bars(.32 * T.r, [[142, 1, 1], [226, .5, .5], [304, .25, .4]]), 1], [T.hiss(.03, 'low', 1400, .7), .4]]); },
    tom2: function (T) { return T.sum([[T.bars(.38 * T.r, [[94, 1, 1], [150, .5, .5], [201, .25, .4]]), 1], [T.hiss(.03, 'low', 1000, .7), .4]]); },
    crash: function (T) { return T.plate(1.2 * T.r, 500, 8000, 40, { seed: 21, air: 3000, wash: .35, tilt: 0 }); }, ride: function (T) { return T.plate(.8 * T.r, 1700, 7000, 24, { seed: 22, air: 4000, wash: .12, tilt: -.1 }); },
    shaker: function (T) { return T.hiss(.07 * T.r, 'band', 4500, .9, { at: .018 }); }, perc: function (T) { return T.sum([[T.bars(.09 * T.r, [[620, 1, 1], [1290, .4, .5], [2100, .15, .3]]), 1], [T.click(.005, 2000), .4]]); },
  }, function (chs, T, s) {
    chs.forEach(function (b) {
      var i, n = b.length, g = .8 / Math.max(.05, D.peak([b])), e = 0, c = 0, rnd = T.x.rnd; for (i = 0; i < n; i++) b[i] = Math.tanh(b[i] * g * 1.3);
      D.crush(b, 11 - s.dust * 4.5, 1 + s.dust * 3);
      for (i = 0; i < n; i++) { e = Math.max(Math.abs(b[i]), e * .9996); if (rnd() < .0007 * s.dust) c = (rnd() - .5) * 1.4; c *= .7; b[i] += (c * .25 + (rnd() - .5) * .05 * s.dust) * Math.min(1, e * 1.5); }
      D.filter(b, T.sr, 'low', 11000 - s.dust * 6500, .9);
    });
  });

  /* Old console noise: a shift register clicking between two values. */
  function chipNoise(T, sec, clock, tinny, level) {
    var n = T.x.n(sec), b = D.buffer(n), r = 1 + Math.floor(T.x.rnd() * 32766), p = 0, i, v = 1, hz; for (i = 0; i < n; i++) { hz = typeof clock === 'function' ? clock(i / T.sr) : clock; p += hz * T.f / T.sr; if (p >= 1) { var sum = 0, c = 0; while (p >= 1) { p--; r = (r >> 1) | (((r ^ (r >> (tinny ? 6 : 1))) & 1) << 14); sum += r & 1 ? 1 : -1; c++; } v = sum / c; } b[i] = v * .6; }
    return frames(b, T.sr, level || function (t) { return Math.exp(-t * 5 / sec); });
  }
  function chipTone(T, sec, wave, from, to, speed, level) { var n = T.x.n(sec), b = D.osc(n, T.sr, wave, function (t) { t = Math.floor(t * 60) / 60; return (to + (from - to) * Math.exp(-t * speed)) * T.f; }, { width: .25 }); return frames(b, T.sr, level || function (t) { return Math.exp(-t * 4 / sec); }); }
  kit('kit-chip', 'Chip kit', 'Drums from an old game console', { crunch: pct('Crunch', 'Fewer steps in the sound, rougher and noisier', .25) }, {
    kick: function (T, s) { return T.sum([[chipTone(T, .22 * T.r, 'triangle', 260 + s.punch * 300, 45, 22), 1], [chipNoise(T, .03, 7000), s.punch * .4]]); }, snare: function (T, s) { return T.sum([[chipNoise(T, .17 * T.r, 11000), .8], [chipTone(T, .07, 'triangle', 380, 150, 25), .3 + s.punch * .6]]); },
    clap: function (T) { return T.sum([[chipNoise(T, .03, 6500), .7], [chipNoise(T, .03, 6500), .7, .034], [chipNoise(T, .13 * T.r, 6500), .8, .067]]); }, hat: function (T) { return chipNoise(T, .05 * T.r, 34000); }, open: function (T) { return chipNoise(T, .24 * T.r, 34000); },
    tom1: function (T, s) { return T.sum([[chipTone(T, .24 * T.r, 'triangle', 420 + s.punch * 200, 130, 11), 1], [chipNoise(T, .02, 5000), .2]]); }, tom2: function (T, s) { return T.sum([[chipTone(T, .28 * T.r, 'triangle', 260 + s.punch * 140, 75, 10), 1], [chipNoise(T, .02, 4000), .2]]); },
    crash: function (T) { return chipNoise(T, 1.1 * T.r, function (t) { return 26000 * Math.exp(-t * 1.2) + 5000; }); }, ride: function (T) { return T.sum([[chipNoise(T, .3 * T.r, 30000, true), .8], [chipNoise(T, .3 * T.r, 40000), .25]]); }, shaker: function (T) { return chipNoise(T, .067 * T.r, 44000, false, function (t) { return t < .017 ? .4 : t < .034 ? .9 : .5 * Math.exp(-(t - .034) * 60); }); },
    perc: function (T) { return T.sum([[chipTone(T, .05, 'pulse', 880, 880, 1), 1], [chipTone(T, .12 * T.r, 'pulse', 1320, 1320, 1), 1, .05]]); },
  }, function (chs, T, s) { chs.forEach(function (b) { D.gain(b, .8 / Math.max(.05, D.peak([b]))); if (s.crunch) D.crush(b, 7 - s.crunch * 4.8, 1 + s.crunch * 5); }); });

  function snareShell(T, s, wires) { return T.sum([[T.skin(.16 * T.r, 255, 186, .01), .7], [T.bars(.13 * T.r, [[331, .5, 1], [472, .3, .8], [618, .22, .6], [905, .12, .4]]), .9], [T.hiss(.24 * T.r, 'band', 3200, .45, { at: .0015 }), wires], [T.hiss(.15 * T.r, 'high', 6000, .6), wires * .45], [T.click(.007, 2600), .3 + s.punch * .8 * T.v]]); }
  function tomShell(T, s, f, sec) { return T.sum([[T.skin(sec * T.r, f * (1.25 + s.punch * .35), f, .035), 1], [T.bars(sec * T.r, [[f * 1.59, .35, .45], [f * 2.14, .22, .3], [f * 2.65, .12, .2]]), 1], [T.click(.01, 2400), s.punch * .5 * T.v], [T.hiss(.08, 'low', f * 5, .7), .2]]); }
  kit('kit-rock', 'Rock kit', 'Real wooden drums and metal cymbals in a room', { room: pct('Room', 'How much of the room you hear', .35) }, {
    kick: function (T, s) { return T.sum([[T.skin(.32 * T.r, 120 + s.punch * 60, 60, .018, { flat: .015 }), 1], [T.bars(.16 * T.r, [[104, .5, 1], [168, .25, .7], [290, .12, .4]]), 1], [T.click(.009, 3300, 1), .3 + s.punch * 1.1 * T.v], [T.hiss(.03, 'low', 800, .8), .3]]); },
    snare: function (T, s) { return snareShell(T, s, .7); }, clap: function (T) { return T.clap([0, .006, .015, .026], 1600, .9, .1 * T.r); },
    hat: function (T) { return T.sum([[T.plate(.08 * T.r, 2800, 13000, 30, { seed: 31, air: 7000, wash: .5 }), 1], [T.click(.005, 5000), .25 * T.v]]); }, open: function (T) { return T.plate(.7 * T.r, 2300, 13000, 40, { seed: 31, air: 6000, wash: .5 }); },
    tom1: function (T, s) { return tomShell(T, s, 158, .5); }, tom2: function (T, s) { return tomShell(T, s, 86, .7); },
    crash: function (T) { return [41, 42].map(function (q) { return T.plate(2.4 * T.r, 420, 13000, 52, { seed: q, air: 4500, wash: .35, tilt: .15, at: .003 }); }); },
    ride: function (T) { return T.sum([[T.plate(1.9 * T.r, 700, 11000, 40, { seed: 51, air: 7000, wash: .07, tilt: .05 }), .6], [T.bars(.7 * T.r, [[2870, .5, 1], [3710, .4, .8], [5140, .4, .5], [7320, .3, .3]]), .7], [T.click(.005, 5500), .4]]); },
    shaker: function (T) { return T.sum([[T.hiss(.03, 'band', 6000, .9, { at: .008 }), .5], [T.hiss(.08 * T.r, 'band', 6800, .9, { at: .008 }), 1, .014], [T.hiss(.05 * T.r, 'band', 5600, .9, { at: .015 }), .3, .07]]); }, perc: function (T) { return T.sum([[T.bars(.35 * T.r, [[562, 1, 1], [845, .8, .8], [1540, .3, .4], [2280, .25, .3], [3110, .15, .2]]), 1], [T.click(.006, 3000), .5]]); },
  }, function (chs, T, s, x) { var long = { crash: 1, ride: 1 }[x.row]; if (s.room && !long) return T.room(chs[0], .25 + s.room * .7, .35, s.room * (x.row === 'kick' ? .3 : .5)); });

  /* A brush drawn across the skin: noise that swells and fades. */
  function swish(T, sec, cut, peakAt) { var n = T.x.n(sec), b = D.filter(D.noise(n, T.x.rnd), T.sr, 'band', cut, .55), w = D.drift(n, T.sr, 45, T.x.rnd); D.multiply(b, w); return D.multiply(b, D.points(n, T.sr, [[0, 0], [sec * peakAt, 1], [sec, 0]], 1.8)); }
  kit('kit-brush', 'Brush kit', 'Soft jazz drums played with wire brushes', { swish: pct('Swish', 'How much the brushes sweep across the skin', .5) }, {
    kick: function (T, s) { return T.sum([[T.skin(.28 * T.r, 90, 64, .03, { at: .003 }), 1], [T.bars(.14 * T.r, [[118, .4, 1], [190, .2, .6]]), 1], [T.hiss(.03, 'low', 420 + s.punch * 900, .8), .3 + s.punch * .3]]); },
    snare: function (T, s) { return T.sum([[T.hiss(.09 * T.r, 'band', 3400, .5, { at: .003 }), .7 + s.punch * .4], [swish(T, .3 * T.r, 4200, .22), s.swish * .95], [T.bars(.09 * T.r, [[205, .35, 1], [340, .2, .7]]), .5]]); },
    clap: function (T, s) { return T.sum([[T.hiss(.05 * T.r, 'band', 2300, .7), 1], [T.hiss(.05 * T.r, 'band', 2600, .7), .6, .012], [T.bars(.07 * T.r, [[230, .4, 1], [390, .3, .7]]), .8]]); },
    hat: function (T) { return T.plate(.055 * T.r, 1900, 9000, 26, { seed: 61, air: 5000, wash: .3, at: .004 }); }, open: function (T) { return T.plate(.5 * T.r, 1700, 10000, 34, { seed: 61, air: 5000, wash: .35, at: .008 }); },
    tom1: function (T, s) { return T.sum([[T.skin(.42 * T.r, 150, 138, .05, { at: .002 }), 1], [T.bars(.3 * T.r, [[219, .2, .5]]), 1], [T.hiss(.05, 'band', 2600, .5, { at: .003 }), .25 + s.swish * .4]]); }, tom2: function (T, s) { return T.sum([[T.skin(.5 * T.r, 92, 82, .05, { at: .002 }), 1], [T.bars(.35 * T.r, [[131, .2, .5]]), 1], [T.hiss(.05, 'band', 2200, .5, { at: .003 }), .25 + s.swish * .4]]); },
    crash: function (T) { return [71, 72].map(function (q) { return T.plate(2.2 * T.r, 350, 9000, 46, { seed: q, air: 5000, wash: .3, tilt: -.05, at: .05 }); }); }, ride: function (T, s) { return T.sum([[T.plate(1.7 * T.r, 600, 9000, 36, { seed: 73, air: 6000, wash: .1, tilt: -.05, at: .003 }), 1], [T.bars(.5 * T.r, [[2510, .3, 1], [3370, .2, .7]]), .6], [T.hiss(.04, 'high', 5000, .6), s.swish * .3]]); },
    shaker: function (T, s) { return swish(T, (.1 + s.swish * .22) * T.r, 4800, .22); }, perc: function (T) { return T.sum([[T.bars(.07 * T.r, [[830, 1, 1], [1720, .6, .7], [2540, .3, .5]]), 1], [T.bars(.09, [[210, .4, 1]]), 1], [T.click(.004, 3000), .4]]); },
  });

  function handDrum(T, f, sec, slap, tap) { return T.sum([[T.skin(sec * T.r, f * 1.12, f, .02, { at: .0015 }), 1.1 - slap * .5], [T.bars(sec * T.r, [[f * 1.59, .35, .45], [f * 2.14, .25, .35], [f * 2.92, .15, .25]]), 1 + slap * 2], [T.hiss(.035, 'band', 1500 + slap * 1800, .8), tap + slap * .4]]); }
  function jingles(T, sec, n) { var p = [], i; for (i = 0; i < n; i++) p.push([T.plate(sec * T.r * (.6 + .4 * T.x.rnd()), 4200, 12500, 12, { seed: 80 + i, air: 8000, wash: .12 }), .9 - i * .12, i * .013 + T.x.rnd() * .006]); return T.sum(p); }
  kit('kit-hand', 'Hand drums', 'Congas, bongos, wood and jingles played by hand', { slap: pct('Slap', 'Gentle palms, or sharp slaps', .45) }, {
    kick: function (T, s) { return T.sum([[T.skin(.36 * T.r, 100, 72, .025, { at: .002 }), 1], [T.bars(.18 * T.r, [[128, .4, 1], [236, .25, .6], [410, .12, .4]]), 1], [T.hiss(.04, 'low', 600 + s.punch * 2500, .8), .15 + s.punch * .9]]); }, snare: function (T, s) { return T.sum([[T.bars(.17 * T.r, [[345, .5, 1], [548, .6, .8], [790, .5, .6], [1160, .35, .45], [1630, .2, .35]]), .8 + s.slap * .5], [T.hiss(.05 * T.r, 'band', 2400, .6), .5 + s.slap * .7]]); },
    clap: function (T) { return T.clap([0, .004], 1250, 1.7, .07 * T.r); }, hat: function (T) { return T.sum([[T.bars(.045 * T.r, [[1900, .5, 1], [3100, .5, .8], [4700, .4, .6]]), .8], [T.hiss(.03 * T.r, 'high', 5500, .7), .6]]); }, open: function (T) { return jingles(T, .3, 3); },
    tom1: function (T, s) { return handDrum(T, 345, .22, s.slap, .1 + s.punch * .6); }, tom2: function (T, s) { return handDrum(T, 196, .4, s.slap * .7, .1 + s.punch * .6); },
    crash: function (T) { var p = [], i; for (i = 0; i < 16; i++) p.push([T.bars(1.1 * T.r, [[5200 * Math.pow(.945, i), .4, 1], [5200 * Math.pow(.945, i) * 2.7, .12, .4]]), .5 + T.x.rnd() * .4, i * .045 + T.x.rnd() * .012]); return T.sum(p); }, ride: function (T) { return T.sum([[T.bars(1.5 * T.r, [[2480, .5, 1], [4130, .35, .7], [6890, .3, .5], [9350, .15, .3]]), 1], [T.click(.003, 6000), .3]]); },
    shaker: function (T) { return T.sum([[T.hiss(.09 * T.r, 'band', 5200, .8, { at: .016 }), 1], [T.hiss(.07 * T.r, 'band', 6200, .8, { at: .012 }), .45, .075]]); }, perc: function (T) { return T.sum([[T.bars(.11 * T.r, [[985, 1, 1], [1530, .3, .5], [2720, .25, .3]]), 1], [T.click(.004, 2500), .4]]); },
  });

  function bigDrum(T, s, f, sec) { return T.sum([[T.skin(sec * T.r, f * (1.5 + s.punch * .5), f, .03, { at: .0015, flat: .03, sat: .15 }), 1], [T.bars(sec * T.r, [[f * 1.59, .5, .55], [f * 2.14, .35, .4], [f * 2.65, .25, .3], [f * 3.5, .16, .2]]), 1], [T.hiss(.12, 'low', f * 9, .7), .35], [T.click(.012, 1700), s.punch * 1.1 * T.v]]); }
  kit('kit-epic', 'Epic drums', 'Giant war drums in a huge hall', { hall: pct('Hall', 'How big and far the hall sounds', .5) }, {
    kick: function (T, s) { return bigDrum(T, s, 52, .95); }, snare: function (T, s) { return T.sum([[snareShell(T, s, .75), 1], [snareShell(T, s, .75), .6, .011], [snareShell(T, s, .7), .45, .019]]); }, clap: function (T, s) { return T.sum([0, .007, .016, .022].map(function (g, i) { return [T.bars(.06, [[1150 + i * 140, 1, 1], [2300 + i * 210, .6, .6], [3900, .3, .4]]), .8, g]; }).concat([[T.click(.02, 2600), .5]])); },
    hat: function (T) { return T.sum([[T.bars(.03, [[2100, .6, 1], [3650, .5, .8]]), .7], [T.hiss(.035 * T.r, 'high', 5000, .7), .5]]); }, open: function (T) { return T.plate(.9 * T.r, 1500, 11000, 34, { seed: 91, air: 5000, wash: .4 }); }, tom1: function (T, s) { return bigDrum(T, s, 128, .6); }, tom2: function (T, s) { return bigDrum(T, s, 78, .8); },
    crash: function (T) { return T.sum([[T.plate(3 * T.r, 180, 11000, 60, { seed: 95, air: 3500, wash: .4, tilt: .05, at: .012 }), 1], [T.skin(.8, 80, 48, .05), .5]]); }, ride: function (T) { return T.plate(2.6 * T.r, 95, 3800, 44, { seed: 97, air: 4000, wash: .02, tilt: -.25, at: .02 }); },
    shaker: function (T) { return T.sum([[T.hiss(.13 * T.r, 'band', 4500, .7, { at: .018 }), 1], [T.hiss(.11 * T.r, 'band', 5400, .7, { at: .02 }), .5, .1]]); }, perc: function (T) { return T.sum([[T.bars(.6 * T.r, [[740, .7, .7], [1210, .8, 1], [2050, .6, .7], [3180, .5, .5], [4630, .35, .35], [6900, .2, .2]]), 1], [T.click(.005, 4000), .7]]); },
  }, function (chs, T, s, x) { if (s.hall) return T.room(chs[0], .6 + s.hall * 2, .45, s.hall * ({ kick: .5, tom1: .5, tom2: .5, crash: .25, ride: .3, perc: .3 }[x.row] || .55), 110); });

  function stutter(T, b, gaps, fade) { var g = 1, t = 0; return T.sum(gaps.map(function (d) { var p = [b, g, t]; t += d; g *= fade; return p; })); }
  kit('kit-glitch', 'Glitch kit', 'Broken digital clicks, zaps and stutters', { chaos: pct('Stutter', 'Hits repeat and trip over themselves', .4), crush: pct('Data loss', 'Fewer steps in the sound, rough and broken', .35) }, {
    kick: function (T, s) { return T.sum([[T.skin(.3 * T.r, 900 + s.punch * 2400, 48, .011, { sat: .6, fm: .8 }), 1], [T.click(.003, 7000), .6]]); }, snare: function (T, s) { return T.sum([[T.skin(.1 * T.r, 1400, 230, .012, { fm: 3 }), .7], [stutter(T, T.hiss(.05 * T.r, 'high', 2500, .8), [.022, .022, .022], .55 + s.chaos * .3), .4 + s.punch * .3]]); },
    clap: function (T, s) { var k = Math.round(2 + s.chaos * 7), g = [], i; for (i = 0; i < k; i++) g.push(.03 * Math.pow(.8, i)); return stutter(T, T.hiss(.025 * T.r, 'band', 1900, 1.4), g, .93); }, hat: function (T) { return T.sum([[T.skin(.02 * T.r, 9000, 5200, .004, { fm: 2 }), .6], [T.hiss(.014 * T.r, 'high', 8000, .7), .8]]); },
    open: function (T, s) { var g = [], i, k = 4 + Math.round(s.chaos * 6); for (i = 0; i < k; i++) g.push(.026); return stutter(T, T.hiss(.024, 'high', 6000, 1), g, .82 + Math.min(.1, T.r * .05)); }, tom1: function (T) { return T.skin(.2 * T.r, 1500, 260, .03, { fm: 2.4 }); }, tom2: function (T) { return T.skin(.26 * T.r, 800, 120, .035, { fm: 2.4 }); },
    crash: function (T, s) { var n = T.x.n(.95 * T.r), b = D.filter(D.noise(n, T.x.rnd), T.sr, 'high', function (t) { return 1200 + 7000 * t / (.95 * T.r); }, 1), i, gate = Math.round(T.sr * .045); for (i = 0; i < n; i++) b[i] *= Math.pow(1 - i / n, 2) * (Math.floor(i / gate) % 3 === 2 ? 1 - s.chaos * .85 : 1); return tailOff(b, T.sr, .02); },
    ride: function (T) { return T.sum([[T.skin(.5 * T.r, 3100, 3100, 1, { fm: 2.2 }), .7], [T.skin(.3 * T.r, 4650, 4650, 1, { fm: 1.4 }), .4]]); }, shaker: function (T, s) { var p = [], i, k = 4 + Math.round(s.chaos * 6); for (i = 0; i < k; i++) p.push([T.click(.004, 4000 + T.x.rnd() * 7000, 2), .4 + T.x.rnd() * .6, .09 * T.x.rnd() * T.r]); return T.sum(p); },
    perc: function (T, s) { var p = [], i, k = 2 + Math.round(s.chaos * 4), f; for (i = 0; i < k; i++) { f = 500 * Math.pow(2, Math.floor(T.x.rnd() * 9) / 3); p.push([T.skin(.05 * T.r, f * 1.02, f, .01, { fm: 1.5 }), .8, i * .032]); } return T.sum(p); },
  }, function (chs, T, s) { chs.forEach(function (b) { D.gain(b, .85 / Math.max(.05, D.peak([b]))); if (s.crush) D.crush(b, 9 - s.crush * 6.5, 1 + s.crush * 9); }); });
});
Soundloft.define("project", function (SL) {
  /* Things the outside world can change while sound plays. kind 'level' is 0 to 1. */
  SL.DRIVERS = {
    rain: { label: 'Rain', tip: 'From dry to a downpour', kind: 'level', value: 0, group: 'Weather' },
    wind: { label: 'Wind', tip: 'From still air to a gale', kind: 'level', value: .2, group: 'Weather' },
    storm: { label: 'Storm', tip: 'Thunder and heavy skies', kind: 'level', value: 0, group: 'Weather' },
    snow: { label: 'Snow', tip: 'From clear to thick snowfall', kind: 'level', value: 0, group: 'Weather' },
    time: { label: 'Time of day', tip: 'The hour on a 24 hour clock', kind: 'time', value: 12, group: 'Time', options: [['night', 'Night'], ['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk']] },
    place: { label: 'Place', tip: 'The kind of space you are in. It changes the echo', kind: 'choice', value: 'open', group: 'Place' },
    surface: { label: 'Ground', tip: 'What you walk on. It picks the footstep sound', kind: 'choice', value: 'grass', group: 'Footsteps' },
    speed: { label: 'Walking speed', tip: 'Standing still, walking or running', kind: 'level', value: 0, group: 'Footsteps' },
    tension: { label: 'Tension', tip: 'From calm to danger. Music parts can join as it rises', kind: 'level', value: .3, group: 'Mood' },
  };
  /* echo = how much, seconds = how long, damp = how soft, tone = 1 open to 0 muffled for everything you hear there. */
  SL.PLACES = {
    open: { name: 'Open field', echo: .05, seconds: .7, damp: .6, tone: 1 }, forest: { name: 'Forest', echo: .16, seconds: 1.1, damp: .72, tone: 1 }, town: { name: 'Town street', echo: .22, seconds: .9, damp: .35, tone: 1 },
    room: { name: 'Small room', echo: .28, seconds: .45, damp: .5, tone: 1 }, hall: { name: 'Great hall', echo: .5, seconds: 2.8, damp: .35, tone: 1 }, cave: { name: 'Cave', echo: .65, seconds: 3.6, damp: .5, tone: .92 },
    tunnel: { name: 'Tunnel', echo: .6, seconds: 1.7, damp: .2, tone: .95 }, water: { name: 'Underwater', echo: .5, seconds: 2, damp: .85, tone: .32 }, snowfield: { name: 'Snowfield', echo: .02, seconds: .3, damp: .85, tone: .88 },
  };
  SL.SURFACES = { grass: 'Grass', dirt: 'Dirt', stone: 'Stone', wood: 'Wood', snow: 'Snow', sand: 'Sand', gravel: 'Gravel', leaves: 'Dry leaves', metal: 'Metal', water: 'Shallow water', mud: 'Mud' };
  SL.WEATHERS = { clear: { name: 'Clear', rain: 0, wind: .1, storm: 0, snow: 0 }, breezy: { name: 'Breezy', rain: 0, wind: .5, storm: 0, snow: 0 }, drizzle: { name: 'Drizzle', rain: .35, wind: .25, storm: 0, snow: 0 }, downpour: { name: 'Downpour', rain: 1, wind: .5, storm: .2, snow: 0 }, storm: { name: 'Thunderstorm', rain: .9, wind: .85, storm: 1, snow: 0 }, snow: { name: 'Snowfall', rain: 0, wind: .3, storm: 0, snow: .7 }, blizzard: { name: 'Blizzard', rain: 0, wind: 1, storm: 0, snow: 1 } };

  /* What a link can change, and on what. */
  SL.CHANGES = {
    volume: { label: 'Volume', tip: 'Louder or quieter', min: 0, max: 2 }, pitch: { label: 'Pitch', tip: 'Higher or lower', min: .5, max: 2 }, tone: { label: 'Brightness', tip: 'Muffled or clear', min: 0, max: 1 },
    space: { label: 'Echo', tip: 'Dry or full of echo', min: 0, max: 3 }, tempo: { label: 'Music speed', tip: 'Slower or faster music', min: .5, max: 1.6, musicOnly: true },
  };

  SL.emptyProject = function (name) {
    return { soundloft: 1, name: name || 'My soundscape', volume: .8, sounds: [], songs: [], song: null, musicVolume: .7,
      map: { size: 60, items: [], zones: [], listener: { x: 0, y: 0, facing: 0 } },
      drivers: {}, custom: [], links: [], steps: { on: true, volume: .7, surfaces: {} }, followZones: true };
  };
  /* sounds: recipe {id, name, maker, settings, seed, finish} or file {id, name, kind:'file', loop, finish, audio: key of the samples, seconds}
     map item: {id, sound, name, x, y (meters, y grows downward on the map), volume, near, far, everywhere, mode: 'loop' | 'repeat' | 'once', every: [min, max] seconds, muted}
     zone: {id, name, shape: 'circle' | 'box', x, y (center), r | w, h, place, surface}   place or surface null = leave as is
     link: {id, on, when: driver id or 'distance', change: volume|pitch|tone|space|tempo|play|song, target: {kind: 'item'|'track'|'music'|'steps'|'all'|'sound', id},
            from, to (part of the driver that counts, 0 to 1), low, high (multiplier at each end), levels: {night: 1, ...} (for time, place, ground), smooth (seconds),
            above (for play: starts the sound when the driver passes this), is (for play on a choice), songs: {cave: songId} (for song)} */
  SL.cleanProject = function (p) {
    var e = SL.emptyProject(), k, ids = {};
    if (!p || typeof p !== 'object') throw new Error('This is not a Soundloft project');
    if (p.soundloft > 1) throw new Error('This project was made with a newer Soundloft');
    for (k in e) if (p[k] === undefined || (e[k] && typeof e[k] === 'object' && (typeof p[k] !== 'object' || !p[k] || Array.isArray(p[k]) !== Array.isArray(e[k])))) p[k] = e[k];
    for (k in e.map) if (p.map[k] === undefined) p.map[k] = e.map[k];
    for (k in e.steps) if (p.steps[k] === undefined) p.steps[k] = e.steps[k];
    p.volume = SL.clamp(p.volume, 0, 1); p.musicVolume = SL.clamp(p.musicVolume, 0, 1.5); p.map.size = SL.clamp(p.map.size, 10, 1000);
    p.map.listener = { x: +p.map.listener.x || 0, y: +p.map.listener.y || 0, facing: +p.map.listener.facing || 0 };
    p.sounds = p.sounds.filter(function (s) { return s && s.id && (s.kind === 'file' || SL.MAKERS[s.maker]); });
    p.sounds.forEach(function (s) { ids[s.id] = 1; s.finish = s.finish || {}; if (s.kind !== 'file') { s.settings = SL.cleanSettings(SL.MAKERS[s.maker].settings, s.settings); s.seed = s.seed || 1; } });
    p.songs = p.songs.filter(Boolean).map(SL.cleanSong);
    if (p.song && !p.songs.some(function (g) { return g.id === p.song; })) p.song = p.songs[0] ? p.songs[0].id : null;
    p.map.items = p.map.items.filter(function (i) { return i && ids[i.sound]; }).map(function (i) {
      var snd = p.sounds.find(function (s) { return s.id === i.sound; });
      i.id = i.id || SL.uid('i'); i.name = i.name || snd.name; i.x = +i.x || 0; i.y = +i.y || 0; i.volume = i.volume === undefined ? 1 : SL.clamp(i.volume, 0, 1.5); i.near = SL.clamp(i.near === undefined ? 2 : i.near, 0, 500); i.far = Math.max(i.near + .5, SL.clamp(i.far === undefined ? 20 : i.far, 1, 1000));
      if (['loop', 'repeat', 'once'].indexOf(i.mode) < 0) i.mode = SL.isLoop(snd) ? 'loop' : 'repeat';
      if (!Array.isArray(i.every)) i.every = [3, 8]; i.every = [SL.clamp(i.every[0], .1, 600), SL.clamp(i.every[1], .1, 600)]; if (i.every[1] < i.every[0]) i.every.reverse(); return i;
    });
    p.custom = p.custom.filter(function (c) { return c && c.id; }).map(function (c) { return { id: c.id, name: c.name || c.id, value: SL.clamp(c.value || 0, 0, 1) }; });
    p.links = p.links.filter(function (l) { return l && l.when && l.change && l.target; }).map(function (l) { l.id = l.id || SL.uid('l'); l.on = l.on !== false; return l; });
    return p;
  };
  /* Night 0, dawn 6, day 13, dusk 19: any hour becomes a blend of two of them. */
  SL.timeBlend = function (h) {
    var a = [[0, 'night'], [4.5, 'night'], [6.5, 'dawn'], [9, 'day'], [17, 'day'], [19.5, 'dusk'], [22, 'night'], [24, 'night']], i, f, o = { night: 0, dawn: 0, day: 0, dusk: 0 }; h = ((h % 24) + 24) % 24;
    for (i = 0; i < a.length - 1; i++) if (h >= a[i][0] && h <= a[i + 1][0]) { f = (h - a[i][0]) / (a[i + 1][0] - a[i][0]); o[a[i][1]] += 1 - f; o[a[i + 1][1]] += f; break; }
    return o;
  };
  /* The number a link gives right now. values = driver values, distance 0 (close) to 1 (at the edge of hearing). */
  SL.linkValue = function (l, values, distance) {
    var b, k, sum = 0, v = l.when === 'distance' ? distance : values[l.when], f, lv = l.levels || {};
    if (l.when === 'time') { b = SL.timeBlend(v); for (k in b) sum += b[k] * (lv[k] === undefined ? 1 : +lv[k]); return sum; }
    if (typeof v === 'string') return lv[v] === undefined ? (lv.other === undefined ? 1 : +lv.other) : +lv[v];
    f = SL.clamp(((v || 0) - (l.from || 0)) / Math.max(.001, (l.to === undefined ? 1 : l.to) - (l.from || 0)), 0, 1);
    return SL.lerp(l.low === undefined ? 0 : +l.low, l.high === undefined ? 1 : +l.high, f);
  };
  /* How loud something is at a distance: full until near, silent at far, smooth between. */
  SL.falloff = function (d, near, far) { if (d <= near) return 1; if (d >= far) return 0; var f = 1 - (d - near) / (far - near); return f * f * (1.6 - .6 * f); };
  SL.zoneAt = function (zones, x, y) {
    var out = { place: null, surface: null, zone: null };
    zones.forEach(function (z) { var inside = z.shape === 'box' ? Math.abs(x - z.x) <= z.w / 2 && Math.abs(y - z.y) <= z.h / 2 : Math.hypot(x - z.x, y - z.y) <= z.r; if (inside) { if (z.place) out.place = z.place; if (z.surface) out.surface = z.surface; out.zone = z.id; } });
    return out;
  };
});
Soundloft.define("asset", function (SL) {
  var A = SL.asset = { VERSION: 1, KINDS: { sound: 'sound', music: 'music', soundscape: 'soundscape' }, WARN: 5e6, MAX: 25e6 };
  A.LIMITS = { sounds: 500, songs: 60, items: 500, zones: 200, links: 300, custom: 60, tracks: 24, notes: 4000, unique: 400, recordings: 60, seconds: 180, depth: 40, values: 600000 };
  var L = A.LIMITS, own = Object.prototype.hasOwnProperty;
  function has(o, k) { return typeof k === 'string' && own.call(o, k); }
  function safe(k) { return typeof k === 'string' && /^[\w][\w .:-]{0,79}$/.test(k) && !(k in {}); }
  function text(v, max, fallback) { v = typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max || 60) : ''; return v || fallback || ''; }
  function num(v, a, b, d) { return typeof v === 'number' && isFinite(v) ? SL.clamp(v, a, b) : d; }
  function list(v, max, what) { if (!Array.isArray(v)) return []; if (v.length > max) throw new Error('This file has more than ' + max + ' ' + what + ', so it was not opened'); return v.filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); }); }
  function put(o, k, v) { if (v !== undefined) o[k] = v; }

  /* A copy of plain data without tricks: no odd keys, not too deep, not too much of it. */
  A.copy = function (v) {
    var left = L.values;
    function go(x, d) {
      var o, k; if (--left < 0) throw new Error('This file holds too much to open safely'); if (d > L.depth) throw new Error('This file is built too deep to open safely');
      if (x === null || typeof x === 'string' || typeof x === 'boolean') return x; if (typeof x === 'number') return isFinite(x) ? x : 0;
      if (Array.isArray(x)) return x.map(function (y) { return go(y, d + 1); }); if (typeof x !== 'object') return null;
      o = {}; for (k in x) if (own.call(x, k) && !(k in o) && k !== '__proto__') o[k] = go(x[k], d + 1); return o;
    }
    return go(v, 0);
  };

  /* Builds a fresh project from one that may come from anywhere. Throws a plain message when it can not be used. */
  A.strict = function (raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.soundloft) throw new Error('This is not a Soundloft project');
    if (!(raw.soundloft <= 1)) throw new Error('This project was made with a newer Soundloft');
    var p = SL.emptyProject(text(raw.name, 60, 'My soundscape')), ids = {}, map = raw.map && typeof raw.map === 'object' ? raw.map : {}, steps = raw.steps && typeof raw.steps === 'object' ? raw.steps : {}, rec = raw.recordings && typeof raw.recordings === 'object' ? raw.recordings : {}, used = {}, n = 0;
    /* ids are only used as they are when they are harmless and new. Otherwise they get a fresh one, and what pointed at them follows. */
    function id(kind, v) { var s = ids[kind] || (ids[kind] = { map: {}, taken: {} }), k = String(v), nu = safe(k) && !has(s.taken, k) ? k : SL.uid(kind.slice(0, 2)); if (!has(s.map, 'i' + k)) s.map['i' + k] = nu; s.taken[nu] = 1; return nu; }
    function ref(kind, v) { var s = ids[kind]; return s && has(s.map, 'i' + v) ? s.map['i' + v] : null; }
    function finish(f) { var o = {}, c = SL.cleanSettings(SL.FINISH, f && typeof f === 'object' ? f : {}), k; for (k in c) if (f && has(f, k)) o[k] = c[k]; return o; }
    function source(s, to) { if (s.source && typeof s.source === 'object') to.source = { from: text(s.source.from, 200), licence: text(s.source.licence, 200) }; if (safe(s.assetId)) to.assetId = s.assetId; }

    p.volume = num(raw.volume, 0, 1, .8); p.musicVolume = num(raw.musicVolume, 0, 1.5, .7); p.followZones = raw.followZones !== false; if (safe(raw.assetId)) p.assetId = raw.assetId;
    list(raw.sounds, L.sounds, 'sounds').forEach(function (s) {
      var o, m; if (s.kind === 'file') { if (typeof s.audio !== 'string' || !safe(s.audio)) return; used[s.audio] = 1; o = { id: id('sound', s.id), name: text(s.name, 60, 'Recording'), kind: 'file', audio: s.audio, seconds: num(s.seconds, 0, L.seconds, 0), loop: !!s.loop, finish: finish(s.finish) }; }
      else { if (!has(SL.MAKERS, s.maker)) return; m = SL.MAKERS[s.maker]; o = { id: id('sound', s.id), name: text(s.name, 60, m.name), maker: s.maker, settings: SL.cleanSettings(m.settings, s.settings && typeof s.settings === 'object' ? s.settings : {}), seed: Math.round(num(s.seed, -2e9, 2e9, 1)) || 1, finish: finish(s.finish) }; if (safe(s.from)) o.from = s.from; }
      source(s, o); p.sounds.push(o);
    });
    list(raw.songs, L.songs, 'songs').forEach(function (g) {
      var o = { id: id('song', g.id), name: text(g.name, 60, 'Song'), seed: Math.round(num(g.seed, -2e9, 2e9, 1)) || 1, bpm: num(g.bpm, 30, 240, 100), bars: Math.round(num(g.bars, 1, 64, 4)), beats: Math.round(num(g.beats, 2, 12, 4)), key: Math.round(num(g.key, 0, 11, 0)), scale: has(SL.SCALES, g.scale) ? g.scale : 'minor', swing: num(g.swing, 0, .6, 0), volume: num(g.volume, 0, 1.5, 1) }, seen = {}, count = 0, tracks = { map: {}, taken: {} }, k;
      if (safe(g.style)) o.style = g.style; if (typeof g.chords === 'string') o.chords = text(g.chords, 200); put(o, 'roll', num(g.roll, 0, 1000)); source(g, o);
      if (g.sliders && typeof g.sliders === 'object') { o.sliders = {}; Object.keys(g.sliders).slice(0, 20).forEach(function (k) { if (safe(k) && typeof g.sliders[k] === 'number') o.sliders[k] = num(g.sliders[k], 0, 1, .5); }); }
      ids['track:' + o.id] = tracks;
      o.tracks = list(g.tracks, L.tracks, 'parts in one song').filter(function (t) { return has(SL.INSTRUMENTS, t.instrument); }).map(function (t) {
        var m = SL.INSTRUMENTS[t.instrument], c = SL.cleanSettings(SL.TRACK, t), r = { id: id('track:' + o.id, t.id), name: text(t.name, 60, m.name), instrument: t.instrument, settings: SL.cleanSettings(m.settings, t.settings && typeof t.settings === 'object' ? t.settings : {}), muted: !!t.muted };
        for (k in c) r[k] = c[k]; if (safe(t.role)) r.role = t.role; if (t.own) r.own = true; if (Array.isArray(t.changed)) r.changed = t.changed.filter(safe).slice(0, 12);
        r.notes = list(t.notes, L.notes, 'notes in one part').map(function (x) { return { t: num(x.t, 0, 768, 0), d: num(x.d, .02, 64, .25), p: x.p, v: num(x.v, .05, 1, .8) }; }).filter(function (x) { return m.rows ? m.rows.some(function (y) { return y.id === x.p; }) : typeof x.p === 'number' && x.p >= 0 && x.p <= 127 && (x.p = Math.round(x.p), true); });
        r.notes.forEach(function (x) { var k = SL.noteKey(r, x, o.bpm).key; if (!has(seen, k)) { seen[k] = 1; count++; } }); return r;
      });
      if (count > L.unique) throw new Error('A song in this file needs too many different notes to play safely');
      p.songs.push(o);
    });
    p.song = ref('song', raw.song) || (p.songs[0] ? p.songs[0].id : null); if (raw.song === null) p.song = null;
    p.map.size = num(map.size, 10, 1000, 60); var me = map.listener && typeof map.listener === 'object' ? map.listener : {}; p.map.listener = { x: num(me.x, -2000, 2000, 0), y: num(me.y, -2000, 2000, 0), facing: num(me.facing, -3600, 3600, 0) };
    list(map.items, L.items, 'spots on the map').forEach(function (i) {
      var s = ref('sound', i.sound); if (!s) return; var o = { id: id('item', i.id), sound: s, name: text(i.name, 60), x: num(i.x, -2000, 2000, 0), y: num(i.y, -2000, 2000, 0), volume: num(i.volume, 0, 1.5, 1), near: num(i.near, 0, 500, 2), far: num(i.far, 1, 1000, 20), everywhere: !!i.everywhere, muted: !!i.muted };
      if (['loop', 'repeat', 'once'].indexOf(i.mode) >= 0) o.mode = i.mode; if (Array.isArray(i.every)) o.every = [num(i.every[0], .1, 600, 3), num(i.every[1], .1, 600, 8)]; p.map.items.push(o);
    });
    list(map.zones, L.zones, 'areas').forEach(function (z) { p.map.zones.push({ id: id('zone', z.id), name: text(z.name, 60, 'Area'), shape: z.shape === 'box' ? 'box' : 'circle', x: num(z.x, -2000, 2000, 0), y: num(z.y, -2000, 2000, 0), r: num(z.r, .5, 1000, 5), w: num(z.w, .5, 2000, 10), h: num(z.h, .5, 2000, 10), place: has(SL.PLACES, z.place) ? z.place : null, surface: has(SL.SURFACES, z.surface) ? z.surface : null }); });
    list(raw.custom, L.custom, 'controls').forEach(function (c) { var k = has(SL.DRIVERS, c.id) || c.id === 'weather' || c.id === 'distance' ? 'own ' + c.id : c.id, nu = id('custom', k); ids.custom.map['i' + c.id] = nu; p.custom.push({ id: nu, name: text(c.name, 60, 'Control'), value: num(c.value, 0, 1, 0) }); });
    var dr = raw.drivers && typeof raw.drivers === 'object' ? raw.drivers : {}, k, d; for (k in SL.DRIVERS) if (has(dr, k)) { d = SL.DRIVERS[k]; if (k === 'place') { if (has(SL.PLACES, dr[k])) p.drivers[k] = dr[k]; } else if (k === 'surface') { if (has(SL.SURFACES, dr[k])) p.drivers[k] = dr[k]; } else put(p.drivers, k, num(dr[k], 0, k === 'time' ? 24 : 1)); }
    p.steps.on = steps.on !== false; p.steps.volume = num(steps.volume, 0, 1.5, .7); if (steps.surfaces && typeof steps.surfaces === 'object') for (k in SL.SURFACES) if (has(steps.surfaces, k) && (d = ref('sound', steps.surfaces[k]))) p.steps.surfaces[k] = d;
    list(raw.links, L.links, 'links').forEach(function (l) {
      var o = { id: id('link', l.id), on: l.on !== false }, g = l.target && typeof l.target === 'object' ? l.target : {}, t = { kind: g.kind }, any = l.when === 'distance' || has(SL.DRIVERS, l.when) ? l.when : ref('custom', l.when), opts = l.when === 'time' ? { night: 1, dawn: 1, day: 1, dusk: 1 } : l.when === 'place' ? SL.PLACES : l.when === 'surface' ? SL.SURFACES : { low: 1, high: 1 };
      if (!any || !(has(SL.CHANGES, l.change) || l.change === 'play' || l.change === 'song') || ['item', 'track', 'music', 'steps', 'all', 'sound'].indexOf(g.kind) < 0) return;
      if (g.id !== undefined && g.id !== null) { if (g.kind === 'track') p.songs.some(function (s) { return t.id = ref('track:' + s.id, g.id); }); else if (g.kind === 'item' || g.kind === 'sound') t.id = ref(g.kind, g.id); if (!t.id) { if (g.kind === 'item' || g.kind === 'track' || g.kind === 'sound') return; delete t.id; } }
      o.when = any; o.change = l.change; o.target = t; put(o, 'from', num(l.from, 0, 1)); put(o, 'to', num(l.to, 0, 1)); put(o, 'low', num(l.low, 0, 3)); put(o, 'high', num(l.high, 0, 3)); put(o, 'smooth', num(l.smooth, 0, 30)); put(o, 'above', num(l.above, 0, 1)); if (has(opts, l.is)) o.is = l.is;
      if (l.levels && typeof l.levels === 'object') { o.levels = {}; for (var a in opts) if (has(l.levels, a)) put(o.levels, a, num(l.levels[a], 0, 3)); if (has(l.levels, 'other')) put(o.levels, 'other', num(l.levels.other, 0, 3)); }
      if (l.songs && typeof l.songs === 'object') { o.songs = {}; for (var b in opts) if (has(l.songs, b) && ref('song', l.songs[b])) o.songs[b] = ref('song', l.songs[b]); }
      p.links.push(o);
    });
    for (k in used) if (has(rec, k) && typeof rec[k] === 'string') { if (++n > L.recordings) throw new Error('This file has more than ' + L.recordings + ' recordings, so it was not opened'); (p.recordings = p.recordings || {})[k] = rec[k]; }
    if (raw.shared && typeof raw.shared === 'object') { p.shared = {}; Object.keys(raw.shared).slice(0, 300).forEach(function (k) { if (safe(k)) p.shared[k] = A.copy(raw.shared[k]); }); }
    return SL.cleanProject(p);
  };

  /* Wraps a Soundloft project. o: {id, name, licence: [...], extra: fields from an earlier open that must be passed on} */
  A.wrap = function (kind, project, o) {
    o = o || {}; var f = { asset: 1, kind: kind, id: o.id || SL.uid('asset-') + Math.random().toString(36).slice(2, 10), name: text(o.name || project.name, 60, 'Sound'), from: { studio: 'soundloft', version: SL.version }, data: project }, k, x = o.extra || {};
    if (kind === 'soundscape') f.size = [project.map.size, 0, project.map.size]; if (o.licence && o.licence.length) f.licence = o.licence; if (o.preview) f.preview = o.preview; f.cost = { voices: A.cost(project).voices };
    for (k in x) if (!has(f, k)) f[k] = x[k]; return f;
  };
  /* What it takes to play: voices = the most that can sound at once, samples = seconds of sound held in memory (about), notes = different notes to make. */
  A.cost = function (p) {
    var seen = {}, top = 0, notes = 0; p.songs.forEach(function (g) { var e = []; g.tracks.forEach(function (t) { t.notes.forEach(function (n) { var k = SL.noteKey(t, n, g.bpm).key; if (!has(seen, k)) { seen[k] = 1; notes++; } e.push([n.t, 1], [n.t + n.d, -1]); }); }); e.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var c = 0; e.forEach(function (x) { c += x[1]; top = Math.max(top, c); }); });
    return { voices: Math.max(p.map.items.length, p.songs.length ? 0 : 1) + top + (Object.keys(p.steps.surfaces).length ? 2 : 0), sounds: p.sounds.length, notes: notes };
  };
  /* Opens a shared asset from text or an object. Returns {kind, id, name, project, licence, extra, big}. Throws a plain message when it can not be opened. */
  A.read = function (file) {
    var f = file, size = 0, p, extra = {}, k; if (typeof f === 'string') { size = f.length; if (size > A.MAX) throw new Error('This file is over 25 MB, which is too big to open safely'); try { f = JSON.parse(f); } catch (e) { throw new Error('This is not a shared asset file. It may be damaged'); } }
    if (!f || typeof f !== 'object' || Array.isArray(f) || f.asset === undefined) throw new Error('This is not a shared asset file');
    if (typeof f.asset === 'number' && f.asset > 1) throw new Error('This asset was made with a newer version, so it can not be opened here yet'); if (f.asset !== 1) throw new Error('This is not a shared asset file');
    if (!has(A.KINDS, f.kind)) throw new Error(f.kind === 'prop' ? 'This is a prop. Open it in Propbench. Soundloft opens sounds, music and soundscapes' : f.kind === 'scene' ? 'This is a scene. Open it in Paintloop. Soundloft opens sounds, music and soundscapes' : 'Soundloft can not use this kind of asset. It opens sounds, music and soundscapes');
    if (!f.from || typeof f.from !== 'object' || f.from.studio !== 'soundloft') throw new Error('This ' + A.KINDS[f.kind] + ' was made in another studio, and Soundloft can not read it');
    p = A.strict(f.data); if (f.kind === 'sound' && !p.sounds.length) throw new Error('There is no sound in this file that Soundloft can play'); if (f.kind === 'music' && !p.songs.length) throw new Error('There is no song in this file that Soundloft can play');
    for (k in f) if (own.call(f, k) && ['asset', 'kind', 'id', 'name', 'from', 'data', 'size', 'licence', 'cost', 'preview'].indexOf(k) < 0 && k !== '__proto__') extra[k] = A.copy(f[k]);
    if (typeof f.preview === 'string' && f.preview.length < 400000 && /^data:image\/(png|webp);base64,[A-Za-z0-9+\/=]+$/.test(f.preview)) extra.preview = f.preview;
    return { kind: f.kind, id: safe(f.id) ? f.id : SL.uid('asset-'), name: text(f.name, 60, p.name), project: p, licence: list(f.licence, 300, 'license notes').map(function (l) { return { file: text(l.file, 60), from: text(l.from, 200), licence: text(l.licence, 200) }; }), extra: extra, cost: A.cost(p), big: size > A.WARN };
  };

  /* World signals in their shared units, turned into what the live player listens to. */
  A.signals = function (s) {
    var o = {}, k, v; for (k in s) { v = s[k]; if (k === 'speed') { v = Math.max(0, +v || 0); o.speed = v <= 1.4 ? v / 1.4 * .5 : Math.min(1, .5 + (v - 1.4) / 3.6 * .5); } else if (k === 'place') o.place = A.place(v); else if (k === 'surface') { if (has(SL.SURFACES, v)) o.surface = v; } else if (k !== 'distance' && k !== 'listener') o[k] = v; } return o;
  };
  /* Any place name to the nearest one Soundloft has an echo for. */
  A.place = function (name) {
    var n = String(name).toLowerCase(), k, w = { cave: 'cave|cavern|mine|grotto', tunnel: 'tunnel|pipe|sewer|corridor', hall: 'hall|church|temple|castle|hangar|station', room: 'room|house|shop|cabin|indoor|inside|home|office', water: 'water|reef|sea floor|ocean floor|lake bed', snowfield: 'snow|ice|arctic', forest: 'forest|wood|jungle|garden', town: 'town|city|street|village|alley' }; if (has(SL.PLACES, n)) return n;
    for (k in w) if (new RegExp(w[k]).test(n)) return k; return 'open';
  };
});
/* Turns recipes and notes into samples without freezing the page: work goes to background workers
   when the browser has them, and falls back to the page itself when not. */
(function (root) {
  var SL = root.Soundloft, jobs = {}, next = 1, pool = null, queue = [], failed = false, link = null, rest = 0, hello = false;
  function run(job) { return job.type === 'file' ? { channels: SL.finishSound(job.channels.map(function (c) { return c.slice(); }), job.sr, { finish: job.finish, loop: job.loop, kind: 'file', seed: 1 }), sr: job.sr } : job.type === 'sound' ? SL.renderSound(job.recipe, job) : job.type === 'note' ? { channels: SL.renderNote(job.instrument, job.settings, job.note, job), sr: job.sr } : SL.renderSong(job.song, job); }
  function source() {
    return 'self.Soundloft={modules:[],define:function(n,b){b(self.Soundloft)}};' + SL.modules.map(function (m) { return 'Soundloft.define(' + JSON.stringify(m[0]) + ',' + m[1].toString() + ');'; }).join('\n') +
      ';var run=' + run.toString() + ',SL=self.Soundloft;self.onmessage=function(e){var j=e.data;try{var r=run(j),t=[];r.channels.forEach(function(c){if(t.indexOf(c.buffer)<0)t.push(c.buffer)});self.postMessage({id:j.id,ok:r},t)}catch(x){self.postMessage({id:j.id,error:String(x&&x.message||x)})}};self.postMessage({hello:1});';
  }
  function start() {
    if (pool || failed) return;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) { failed = true; return; }
    try {
      link = link || URL.createObjectURL(new Blob([source()], { type: 'text/javascript' })); var url = link, mine, n = Math.max(1, Math.min(3, ((root.navigator && navigator.hardwareConcurrency) || 2) - 1)), i;
      pool = mine = [];
      for (i = 0; i < n; i++) (function () { var w = { w: new Worker(url), busy: null }; w.w.onmessage = function (e) { if (e.data.hello) { hello = true; return; } done(w, e.data); }; w.w.onerror = w.w.onmessageerror = function (e) { if (e && e.preventDefault) e.preventDefault(); giveUp(); }; pool.push(w); })();
      /* Some blocked workers neither start nor complain. Every worker says hello first, so silence means the page has to do the work. */
      setTimeout(function () { setTimeout(function () { if (!hello && pool === mine) giveUp(); }, 50); }, 6000);
    } catch (e) { (pool || []).forEach(function (w) { w.w.terminate(); }); failed = true; pool = null; }
  }
  /* Nothing to do for 20 seconds: let the workers go, so a game or a world editor gets its memory back. They start again when needed. */
  function sleep() { if (!pool || Object.keys(jobs).length) return; pool.forEach(function (w) { try { w.w.terminate(); } catch (e) { } }); pool = null; }
  function giveUp() { if (failed) return; failed = true; (pool || []).forEach(function (w) { try { w.w.terminate(); } catch (e) { } if (w.busy) queue.unshift(w.busy); }); pool = null; pump(); }
  function done(w, m) { var j = jobs[m.id]; delete jobs[m.id]; w.busy = null; if (j) { if (m.error) j.no(new Error(m.error)); else j.yes(m.ok); } pump(); }
  function pump() {
    clearTimeout(rest); if (!queue.length) { if (pool && !Object.keys(jobs).length) rest = setTimeout(sleep, 20000); return; }
    if (failed) { var j = queue.shift(); setTimeout(function () { var p = jobs[j.id]; delete jobs[j.id]; try { p.yes(run(j)); } catch (e) { p.no(e); } pump(); }, 0); return; }
    pool.forEach(function (w) { if (!w.busy && queue.length) { w.busy = queue.shift(); w.w.postMessage(w.busy); } });
  }
  /* job: {type:'sound', recipe, sr, seedShift} or {type:'note', instrument, settings, note, seconds, sr, seed} or {type:'song', song, sr, tension, loop, times}, or {type:'file', channels, sr, loop, finish}. first = jump the queue. */
  SL.renderAsync = function (job, first) {
    start();
    return new Promise(function (yes, no) { var chs = job.channels; job = Object.assign({}, job); delete job.channels; job = SL.clone(job); if (chs) job.channels = chs; job.id = next++; jobs[job.id] = { yes: yes, no: no }; queue[first ? 'unshift' : 'push'](job); if (failed) { if (queue.length === 1) pump(); } else pump(); });
  };
  SL.workerSource = source;
  SL.usesWorkers = function () { return !!pool && !failed; };
})(typeof globalThis !== 'undefined' ? globalThis : self);

/* The live player. The studio and your games use this same code, so what you hear in the studio is what a game plays.
   const loft = new Soundloft.Live(project);  button.onclick = () => loft.start();  loft.set('rain', .8);  loft.walkTo(3, 5);  loft.play('Coin'); */
(function (root) {
  var SL = root.Soundloft, D = SL.dsp;

  function Live(project, o) {
    o = o || {};
    this.o = o; this.light = !!o.light; this.ctx = o.context || null; this.running = false; this.values = {}; this.manual = {}; this.buffers = {}; this.pending = {}; this.files = o.files || {};
    this.voices = []; this.items = {}; this.edges = {}; this.listeners = {}; this.stepAt = 0; this.stepSide = 1; this.solo = null; this.musicOn = o.music !== false; this.sceneOn = o.scene !== false; this.missing = 0; this.linkSmooth = {}; this.lastTick = 0;
    this.setProject(project || SL.emptyProject());
  }
  var P = Live.prototype;
  P.on = function (n, f) { (this.listeners[n] = this.listeners[n] || []).push(f); return this; };
  P.emit = function (n, a) { (this.listeners[n] || []).forEach(function (f) { f(a); }); };
  P.now = function () { return this.offline ? this.vt : this.ctx ? this.ctx.currentTime : 0; };

  /* Swap in an edited project while playing. Only what changed is touched. */
  P.setProject = function (p) {
    this.project = p; var v = this.values, k, self = this;
    for (k in SL.DRIVERS) if (v[k] === undefined) v[k] = p.drivers[k] === undefined ? SL.DRIVERS[k].value : p.drivers[k];
    p.custom.forEach(function (c) { if (v[c.id] === undefined) v[c.id] = c.value; });
    if (!this.at) this.at = SL.clone(p.map.listener);
    this.byId = {}; p.sounds.forEach(function (s) { self.byId[s.id] = s; });
    if (this.running) { glide(this.master.gain, this.loud(), this.now(), .03); this.sync(); }
  };

  /* The master volume, held between 0 and 1 whatever a project says. */
  P.loud = function () { return SL.clamp(this.project.volume === undefined ? .8 : this.project.volume, 0, 1); };

  /* ---- the safe output chain: mix > gentle limiter > hard ceiling > your volume > speakers ---- */
  function chain(o, c, to) {
    var n = 2049, curve = new Float32Array(n), i, x, a, top = SL.CEILING, knee = .6;
    for (i = 0; i < n; i++) { x = (i / (n - 1) * 2 - 1); a = Math.abs(x); a = a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)); curve[i] = x < 0 ? -Math.min(a, top) : Math.min(a, top); }
    o.bus = c.createGain(); o.comp = c.createDynamicsCompressor(); o.trim = c.createGain(); o.ceil = c.createWaveShaper(); o.master = c.createGain(); o.meter = c.createAnalyser();
    o.comp.threshold.value = -12; o.comp.knee.value = 9; o.comp.ratio.value = 14; o.comp.attack.value = .003; o.comp.release.value = .18; o.trim.gain.value = .55; o.ceil.curve = curve; o.master.gain.value = 0; o.meter.fftSize = 1024;
    o.bus.connect(o.comp); o.comp.connect(o.trim); o.trim.connect(o.ceil); o.ceil.connect(o.master); o.master.connect(o.meter); o.master.connect(to);
  }
  P.build = function () {
    var c = this.ctx;
    /* With a shared output, this player only mixes. The one limiter of the output takes care of all players together. */
    if (this.o.shared) { this.bus = c.createGain(); this.master = c.createGain(); this.meter = c.createAnalyser(); this.master.gain.value = 0; this.meter.fftSize = 1024; this.bus.connect(this.master); this.master.connect(this.meter); this.master.connect(this.o.shared.bus); } else chain(this, c, this.o.output || c.destination);
    this.soundBus = c.createGain(); this.musicBus = c.createGain(); this.musicTone = c.createBiquadFilter(); this.placeTone = c.createBiquadFilter(); this.send = c.createGain();
    this.musicTone.type = this.placeTone.type = 'lowpass'; this.musicTone.frequency.value = this.placeTone.frequency.value = Math.min(18880, c.sampleRate * .45);
    this.soundBus.connect(this.placeTone); this.placeTone.connect(this.bus); this.musicBus.connect(this.musicTone); this.musicTone.connect(this.bus);
    this.musicSend = c.createGain(); this.musicSend.gain.value = .9; this.musicRoom = this.room(2.4, .45, 5); this.musicSend.connect(this.musicRoom.input); this.musicRoom.output.connect(this.musicTone);
    this.rooms = {}; this.placeNow = null; this.musicBus.gain.value = this.project.musicVolume;
  };
  P.room = function (seconds, damp, seed) {
    var c = this.ctx, k = c.createConvolver(), g = c.createGain(), b, sr = c.sampleRate, imp;
    k.normalize = false; imp = D.impulse(sr, Math.min(seconds, this.light ? 1.2 : 4), damp, SL.rng(seed || 3)); b = c.createBuffer(2, imp[0].length, sr); b.copyToChannel(imp[0], 0); b.copyToChannel(imp[1], 1); k.buffer = b; k.connect(g);
    return { input: k, output: g };
  };

  /* Call this from a tap or click. Browsers stay silent until then. Returns a promise. */
  var WAKERS = ['pointerdown', 'pointerup', 'click', 'keydown'];
  P.start = function () {
    var self = this, C = root.AudioContext || root.webkitAudioContext;
    if (!this.ctx) { if (!C) return Promise.reject(new Error('This browser cannot play sound')); try { this.ctx = new C({ latencyHint: this.light ? 'balanced' : 'interactive' }); } catch (e) { this.ctx = new C(); } this.own = true; }
    if (!this.master) {
      this.build();
      /* A phone call, another app or a locked screen can pause the sound. The next look or tap brings it back. For touch only the end of a tap counts as one, so listen for that too. */
      if (root.document && !this.offline) { this._wake = function () { if (!self.running) return; if (root.document.visibilityState !== 'visible') { self.tick(); return; } if (self.ctx.state !== 'running') { self._h = null; self.ctx.resume().catch(function () { }); } }; root.document.addEventListener('visibilitychange', this._wake); WAKERS.forEach(function (n) { root.addEventListener(n, self._wake, true); }); }
    }
    clearTimeout(this.nap); var ready = this.offline || (this.ctx.state === 'running' && !this.asleep) ? Promise.resolve() : (this._h = null, this.ctx.resume()); this.asleep = false;
    if (!this.running) { this.master.gain._to = this.loud(); this.master.gain.setTargetAtTime(this.loud(), this.now(), .08); } this.running = true;
    if (!this.timer && !this.offline) this.timer = setInterval(function () { self.tick(); }, 33);
    this.sync(); this.emit('state', true);
    return Promise.resolve(ready).then(function () { return self; });
  };
  /* A second after stopping, the sound system itself goes to sleep, so a page left open costs no battery. start wakes it. */
  P.stop = function () { if (!this.running) return; var self = this; this.running = false; if (this.own) this.nap = setTimeout(function () { self.asleep = true; try { self.ctx.suspend().catch(function () { }); } catch (e) { } }, 1200); clearInterval(this.timer); this.timer = null; this.master.gain.setTargetAtTime(0, this.now(), .04); this.voices.slice().forEach(function (v) { self.end(v, .15); }); this.items = {}; if (this.player) { this.player.stop(.15); this.player = null; } this.emit('state', false); };
  /* Finished for good: stops, then frees every node, buffer, timer and listener. */
  P.close = function () { this.stop(); clearTimeout(this.nap); if (this._wake) { root.document.removeEventListener('visibilitychange', this._wake); WAKERS.forEach(function (n) { root.removeEventListener(n, this._wake, true); }, this); this._wake = null; } var c = this.ctx, own = this.own, old = [this.musicRoom, this.placeRoom].reduce(function (l, r) { return r ? l.concat(r.input, r.output) : l; }, []), self = this;
    ['bus', 'comp', 'trim', 'ceil', 'master', 'meter', 'soundBus', 'musicBus', 'musicTone', 'placeTone', 'send', 'musicSend'].forEach(function (n) { if (self[n]) old.push(self[n]); self[n] = null; });
    this.musicRoom = this.placeRoom = this.placeNow = null; this.buffers = {}; this.voices = []; this.listeners = {}; this.lastTime = 0; this._h = null; if (own) { this.ctx = null; this.own = false; this.asleep = false; }
    /* The fade out gets a moment to finish, then everything is unplugged. */
    function end() { old.forEach(function (n) { try { n.disconnect(); } catch (e) { } }); if (own && c) c.close().catch(function () { }); }
    if (this.offline) end(); else if (c) setTimeout(end, 350);
  };

  /* ---- getting samples ready ---- */
  function keyOf(s, take) { return s.kind === 'file' ? 'f|' + s.audio + '|' + !!s.loop + '|' + JSON.stringify(s.finish || {}) : s.maker + '|' + JSON.stringify(s.settings) + '|' + s.seed + '|' + JSON.stringify(s.finish || {}) + '|' + (take || 0); }
  P.rate = function () { return this.light ? 32000 : Math.min(48000, this.ctx ? this.ctx.sampleRate : 44100); };
  P.toBuffer = function (r) { var b = this.ctx.createBuffer(r.channels.length, r.channels[0].length, r.sr); r.channels.forEach(function (c, i) { b.copyToChannel(c, i); }); return b; };
  /* Give the samples of a recording or an added file. channels: [Float32Array, ...] */
  P.addFile = function (key, channels, sr) { this.files[key] = { channels: channels, sr: sr }; };
  P.load = function (key, job, first) {
    var self = this;
    if (this.buffers[key]) return Promise.resolve(this.buffers[key]); if (this.pending[key]) return this.pending[key];
    this.missing++; this.emit('loading', this.missing);
    var p = (typeof job === 'function' ? new Promise(function (y) { y(job()); }) : SL.renderAsync(job, first)).then(function (r) { if (!self.ctx) return null; var b = self.buffers[key] = self.toBuffer(r); b.used = self.lastTick; delete self.pending[key]; self.missing--; self.emit('loading', self.missing); self.tidy(); return b; }, function (e) { delete self.pending[key]; self.missing--; self.emit('loading', self.missing); self.emit('error', e); return null; });
    return this.pending[key] = p;
  };
  /* Forget samples nobody has used for a while, so memory stays small. */
  P.tidy = function () { var self = this, max = (this.light ? 90 : 260) * 1e6, all = 0, ks = Object.keys(this.buffers); function size(b) { return b.length * b.numberOfChannels * 4; } ks.forEach(function (k) { all += size(self.buffers[k]); }); if (all <= max) return; ks.sort(function (a, b) { return self.buffers[a].used - self.buffers[b].used; }).some(function (k) { if (all <= max * .8 || self.buffers[k].used > self.lastTick - 300) return true; all -= size(self.buffers[k]); delete self.buffers[k]; }); };
  P.soundBuffer = function (s, take, first) {
    var k = keyOf(s, take), self = this;
    if (s.kind === 'file') { var f = self.files[s.audio]; if (!f) return this.load(k, function () { throw new Error('The recording for "' + s.name + '" is not on this device'); }); return this.load(k, { type: 'file', channels: f.channels, sr: f.sr, loop: !!s.loop, finish: s.finish }, first); }
    return this.load(k, { type: 'sound', recipe: s, sr: this.rate(), seedShift: take || 0 }, first);
  };
  /* Run fn with the samples: at once when they are ready, otherwise as soon as they are. */
  P.withBuffer = function (s, take, fn) { var b = this.buffers[keyOf(s, take)]; if (b) return Promise.resolve(fn(b)); return this.soundBuffer(s, take, true).then(fn); };
  P.find = function (x) { var self = this; if (this.byId[x]) return this.byId[x]; return this.project.sounds.find(function (s) { return s.name.toLowerCase() === String(x).toLowerCase(); }) || (typeof x === 'object' ? x : null); };
  /* Prepares every sound, footstep and song note ahead of time. */
  P.preload = function () {
    var self = this, p = this.project, l = [];
    p.sounds.forEach(function (s) { l.push(self.soundBuffer(s)); });
    if (p.steps.on) Object.keys(p.steps.surfaces).forEach(function (k) { var s = self.byId[p.steps.surfaces[k]], i; if (s && s.kind !== 'file') for (i = 1; i < 4; i++) l.push(self.soundBuffer(s, i)); });
    p.songs.forEach(function (g) { l.push(self.loadSong(g)); });
    return Promise.all(l).then(function () { return self; });
  };

  /* ---- voices: every playing sound goes through one of these ---- */
  P.voice = function (buf, v) {
    var c = this.ctx, t = Math.max(this.now(), v.at || 0), src = c.createBufferSource(), tone = c.createBiquadFilter(), g = c.createGain(), pan = null, wet = c.createGain(), max = this.light ? 14 : 32, self = this, once = this.voices.filter(function (x) { return !x.loop && !x.ended; });
    if (once.length >= max && !v.loop) this.end(once[0], .03);
    src.buffer = buf; src.loop = !!v.loop; src.playbackRate.value = SL.clamp(v.rate || 1, .1, 8); tone.type = 'lowpass'; tone.Q.value = .5; tone.frequency.value = Math.min(c.sampleRate * .45, SL.toneHz(v.tone === undefined ? 1 : v.tone));
    v.gainNow = SL.clamp(v.volume === undefined ? 1 : v.volume, 0, 3); g.gain.value = 0; g.gain.setValueAtTime(0, t);
    /* Loops rise with a curve that later volume changes can take over halfway. A straight ramp would pull the volume back to where it started. */
    if (v.loop) { g.gain.setTargetAtTime(v.gainNow, t, .07); g.gain._to = v.gainNow; } else g.gain.linearRampToValueAtTime(v.gainNow, t + .003); src.connect(tone); tone.connect(g);
    if (v.pos) { pan = c.createPanner(); pan.panningModel = this.light ? 'equalpower' : 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; v.pan = pan; this.aim(v, v.pos, true); g.connect(pan); pan.connect(this.soundBus); pan.connect(wet); } else { g.connect(v.out || this.soundBus); g.connect(wet); }
    wet.gain.value = SL.clamp(v.space === undefined ? 1 : v.space, 0, 3); wet.connect(this.send);
    src.start(t, v.loop ? Math.random() * buf.duration * (this.offline ? 0 : 1) : 0); v.src = src; v.g = g; v.toneNode = tone; v.wet = wet; buf.used = this.lastTick;
    v.free = function () { [src, tone, g, wet].concat(pan ? [pan] : []).forEach(function (n) { try { n.disconnect(); } catch (e) { } }); self.voices = self.voices.filter(function (x) { return x !== v; }); if (v.done) v.done(); };
    src.onended = v.free; this.voices.push(v); return v;
  };
  P.end = function (v, fade) { if (v.ended) return; v.ended = true; var t = this.now(); fade = fade || .05; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 4); v.src.stop(t + fade * 1.6); } catch (e) { } };
  /* pos is {x, y} in meters on the map. Turned into left, right, front and back of the listener. */
  P.aim = function (v, pos, jump) {
    var L = this.at, dx = pos.x - L.x, dy = pos.y - L.y, a = L.facing * Math.PI / 180, x = dx * Math.cos(a) + dy * Math.sin(a), z = -dx * Math.sin(a) + dy * Math.cos(a), d = Math.hypot(x, z), k = 1 / Math.max(1, d), t = this.now(), near = SL.clamp(d / 1.5, 0, 1), px = x * k * near, pz = z * k * near - (1 - near) * .6, p = v.pan;
    if (!isFinite(px + pz)) return;
    if (p.positionX) [['positionX', px], ['positionY', .05], ['positionZ', pz]].forEach(function (q) { if (jump) { p[q[0]].value = q[1]; p[q[0]]._to = q[1]; } else glide(p[q[0]], q[1], t, .04); }); else p.setPosition(px, .05, pz);
  };

  /* Play a sound now, by name or id. o: {volume, pitch (piano keys), x, y, near, far, vary (small random change), at} */
  P.play = function (sound, o) {
    o = o || {}; var s = this.find(sound), self = this; if (!s || !this.running) return Promise.resolve(null);
    return this.withBuffer(s, o.take || 0, function (b) {
      if (!b || !self.running) return null;
      var pos = o.x === undefined ? null : { x: o.x, y: o.y || 0 }, d = pos ? Math.hypot(pos.x - self.at.x, pos.y - self.at.y) : 0, r = o.vary === false ? 0 : (o.vary === undefined ? 0 : o.vary === true ? 1 : o.vary), vol = (o.volume === undefined ? 1 : o.volume) * (pos ? SL.falloff(d, o.near === undefined ? 2 : o.near, o.far === undefined ? 25 : o.far) : 1);
      if (vol <= .001) return null;
      var m = self.effect('sound', s.id, pos ? d / (o.far || 25) : 0), loop = o.loop === undefined ? false : o.loop;
      return self.voice(b, { sound: s.id, loop: loop, volume: vol * m.volume * (1 - r * Math.random() * .3), rate: m.pitch * Math.pow(2, ((o.pitch || 0) + r * (Math.random() * 3 - 1.5)) / 12), tone: m.tone, space: m.space, pos: pos, at: o.at, tag: o.tag });
    });
  };
  P.stopSound = function (tagOrSound) { var self = this; this.voices.slice().forEach(function (v) { if (v.tag === tagOrSound || v.sound === tagOrSound) self.end(v, .06); }); };

  /* ---- the outside world ---- */
  /* loft.set('rain', .7)   loft.set('place', 'cave')   loft.set('time', 21.5)   loft.set('my own link', 1) */
  P.set = function (name, value) {
    var d = SL.DRIVERS[name], self = this;
    if (name === 'weather') { var w = SL.WEATHERS[value]; if (w) ['rain', 'wind', 'storm', 'snow'].forEach(function (k) { self.set(k, w[k]); }); return this; }
    if (!d) { var c = this.project.custom.find(function (c) { return c.id === name || c.name.toLowerCase() === String(name).toLowerCase(); }); if (c) name = c.id; }
    if (d && d.kind === 'choice') this.values[name] = String(value); else if (name === 'time') this.values.time = ((+value % 24) + 24) % 24 || 0; else this.values[name] = SL.clamp(value, 0, 1);
    this.emit('set', name); return this;
  };
  /* Move the listener. Meters, and degrees clockwise from the top of the map. */
  P.moveTo = function (x, y, facing) { if (isFinite(x)) this.at.x = +x; if (isFinite(y)) this.at.y = +y; if (facing !== undefined && isFinite(facing)) this.at.facing = +facing; return this; };
  P.moveItem = function (id, x, y) { var i = this.project.map.items.find(function (i) { return i.id === id || i.name === id; }); if (i) { if (isFinite(x)) i.x = +x; if (isFinite(y)) i.y = +y; } return this; };
  /* Everything the links do to one thing, multiplied together. */
  P.effect = function (kind, id, distance) {
    var o = { volume: 1, pitch: 1, tone: 1, space: 1, tempo: 1 }, self = this, soundId = kind === 'item' ? (this.project.map.items.find(function (i) { return i.id === id; }) || {}).sound : null;
    this.project.links.forEach(function (l) {
      if (!l.on || o[l.change] === undefined) return; var g = l.target;
      if (!(g.kind === kind && (g.id === undefined || g.id === null || g.id === id)) && !(kind === 'item' && g.kind === 'sound' && g.id === soundId)) return;
      var k = l.id + (l.when === 'distance' ? id : ''), want = SL.linkValue(l, self.values, distance || 0), s = self.linkSmooth[k], dt = Math.min(1, self.dt || .033), sm = l.smooth === undefined ? .4 : +l.smooth; if (!isFinite(want)) want = 1;
      if (!s) s = self.linkSmooth[k] = { v: want, t: -1 }; if (s.t !== self.lastTick) { s.v += (want - s.v) * (sm > 0 ? 1 - Math.exp(-dt / sm) : 1); s.t = self.lastTick; }
      o[l.change] *= SL.clamp(s.v, SL.CHANGES[l.change].min, SL.CHANGES[l.change].max);
    });
    return o;
  };
  /* One footstep on whatever is underfoot. */
  P.step = function (o) {
    o = o || {}; var p = this.project.steps, id = p.surfaces[this.values.surface], self = this; if (!id || !this.byId[id] || !this.running) return;
    var m = this.effect('steps', null, 0), hard = .55 + .45 * this.values.speed; this.stepSide *= -1; this.stepTake = ((this.stepTake || 0) + 1 + (Math.random() * 2 | 0)) % 4;
    var side = this.stepSide * .35, a = this.at.facing * Math.PI / 180;
    this.play(id, { take: this.byId[id].kind === 'file' ? 0 : this.stepTake, volume: p.volume * hard * m.volume * (.85 + Math.random() * .3) * (o.volume || 1), pitch: Math.random() * 2 - 1, x: this.at.x + Math.cos(a) * side, y: this.at.y + Math.sin(a) * side, near: 5, far: 30, tag: 'step' });
    this.emit('step', this.values.surface);
  };

  /* Move a control smoothly, and skip the work when nothing changed. */
  function glide(param, value, t, time) { if (!isFinite(value)) return; if (param._to !== undefined && Math.abs(param._to - value) <= Math.abs(value) * .004 + 1e-5) return; param._to = value; param.setTargetAtTime(value, t, time); }
  P.sync = function () { this.syncNow = true; };
  /* Runs about 30 times a second. Everything that changes over time happens here. */
  P.tick = function () {
    if (!this.running) return;
    var t = this.now(), self = this, p = this.project, v = this.values, z, pl, m, name;
    this.dt = Math.max(.001, t - (this.lastTime || t - .033)); this.lastTime = t; this.lastTick++;
    if (!this.offline && this.ctx.state !== 'running') return;
    if (p.followZones && p.map.zones.length) { z = SL.zoneAt(p.map.zones, this.at.x, this.at.y); if (z.zone !== this.zoneNow) { this.zoneNow = z.zone; if (z.place) this.set('place', z.place); else if (!z.zone) this.set('place', p.drivers.place || 'open'); if (z.surface) this.set('surface', z.surface); else if (!z.zone) this.set('surface', p.drivers.surface || 'grass'); this.emit('zone', z.zone); } }
    name = SL.PLACES[v.place] ? v.place : 'open'; pl = SL.PLACES[name]; m = this.effect('all', null, 0);
    if (name !== this.placeNow) {
      if (this.placeRoom) (function (r, s) { r.output.gain.setTargetAtTime(0, t, .15); if (self.offline) return; s.disconnect(r.input); setTimeout(function () { r.output.disconnect(); }, 5000); })(this.placeRoom, this.send);
      this.placeRoom = this.room(pl.seconds, pl.damp, 11); this.placeRoom.output.gain.setValueAtTime(0, t); this.send.connect(this.placeRoom.input); this.placeRoom.output.connect(this.placeTone); this.placeNow = name;
    }
    glide(this.placeRoom.output.gain, SL.clamp(pl.echo * m.space, 0, 1.2), t, .2); glide(this.placeTone.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(pl.tone * m.tone)), t, .15); glide(this.soundBus.gain, SL.clamp(m.volume, 0, 2), t, .05);
    if (this.sceneOn) p.map.items.forEach(function (i) { self.runItem(i, t, m); });
    Object.keys(this.items).forEach(function (id) { if (!self.sceneOn || !p.map.items.some(function (i) { return i.id === id; })) { if (self.items[id].voice) self.end(self.items[id].voice, .2); delete self.items[id]; } });
    if (p.steps.on && v.speed > .03) { if (this.stepAt < t - 1) this.stepAt = t; if (t >= this.stepAt) { this.step(); this.stepAt = Math.max(t, this.stepAt) + SL.lerp(.68, .27, v.speed); } }
    if (this.sceneOn) this.runTriggers(); this.runMusic(t, m); this.emit('tick', t);
  };
  P.runItem = function (i, t, all) {
    var st = this.items[i.id] || (this.items[i.id] = { next: 0 }), s = this.byId[i.sound], d = i.everywhere ? 0 : Math.hypot(i.x - this.at.x, i.y - this.at.y), rel = SL.clamp(d / i.far, 0, 1), quiet = i.muted || (this.solo && this.solo !== i.id), m, vol, self = this, k;
    if (!s) return;
    m = this.effect('item', i.id, rel); vol = quiet ? 0 : i.volume * m.volume * (i.everywhere ? 1 : SL.falloff(d, i.near, i.far)); st.level = vol; st.m = m; st.d = d;
    if (i.mode === 'loop') {
      k = keyOf(s); if (st.voice && (st.key !== k || st.voice.ended || st.every !== !!i.everywhere)) { this.end(st.voice, .15); st.voice = null; }
      if (vol > .002 && !st.voice && !st.wait && !(st.again > t)) { st.wait = true; this.withBuffer(s, 0, function (b) { st.wait = false; if (!b) st.again = self.now() + 3; if (!b || !self.running || self.items[i.id] !== st || st.voice) return; st.key = k; st.every = !!i.everywhere; st.voice = self.voice(b, { sound: s.id, loop: true, volume: Math.max(.0001, st.level), rate: st.m.pitch, tone: st.m.tone, space: st.m.space, pos: i.everywhere ? null : { x: i.x, y: i.y }, tag: 'item:' + i.id }); }); }
      if (st.voice) { var v = st.voice; if (vol <= .002) { st.idle = (st.idle || 0) + 1; if (st.idle > 40) { this.end(v, .2); st.voice = null; st.idle = 0; return; } } else st.idle = 0;
        glide(v.g.gain, vol, t, .07); glide(v.src.playbackRate, m.pitch, t, .08); glide(v.toneNode.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(m.tone * (1 - rel * .25))), t, .08); glide(v.wet.gain, SL.clamp(m.space * (.6 + rel * .8), 0, 3), t, .1); if (v.pan) this.aim(v, i); }
    } else {
      if (st.voice) { this.end(st.voice, .2); st.voice = null; }
      if (i.mode === 'repeat') { if (!st.next) st.next = t + Math.random() * i.every[0]; if (t >= st.next) { st.next = t + SL.lerp(i.every[0], i.every[1], Math.random()); if (vol > .002) this.playItem(i, .5); } }
    }
  };
  P.playItem = function (item, vary) {
    var i = typeof item === 'object' ? item : this.project.map.items.find(function (x) { return x.id === item || x.name === item; }), self = this, st, m, s; if (!i || !this.running) return;
    s = this.byId[i.sound]; st = this.items[i.id] || {}; m = st.m || this.effect('item', i.id, 0); var d = i.everywhere ? 0 : Math.hypot(i.x - this.at.x, i.y - this.at.y), vol = i.volume * m.volume * (i.everywhere ? 1 : SL.falloff(d, i.near, i.far)), r = vary || 0;
    this.withBuffer(s, s.kind === 'file' ? 0 : (r ? Math.random() * 4 | 0 : 0), function (b) { if (b && self.running && vol > .002) { self.voice(b, { sound: s.id, loop: false, volume: vol * (1 - r * .3 * Math.random()), rate: m.pitch * Math.pow(2, r * (Math.random() * 4 - 2) / 12), tone: m.tone, space: m.space, pos: i.everywhere ? null : { x: i.x, y: i.y }, tag: 'item:' + i.id }); self.emit('item', i.id); } });
  };
  /* Links that start a sound when something happens. */
  P.runTriggers = function () {
    var self = this;
    this.project.links.forEach(function (l) {
      if (!l.on || l.change !== 'play') return; var v = self.values[l.when], hit, was = self.edges[l.id];
      if (l.when === 'time') { var b = SL.timeBlend(v); hit = b[l.is || 'night'] > .5; } else hit = typeof v === 'string' ? v === l.is : (v || 0) >= (was ? (l.above === undefined ? .5 : l.above) - .03 : (l.above === undefined ? .5 : l.above));
      if (hit && was === false) { if (l.target.kind === 'item') self.playItem(l.target.id, 0); else self.play(l.target.id, { tag: 'link' }); self.emit('trigger', l.id); } self.edges[l.id] = !!hit;
    });
  };

  /* ---- music ---- */
  P.loadSong = function (g) { var self = this, seen = {}, l = []; g.tracks.forEach(function (t) { if (!SL.INSTRUMENTS[t.instrument]) return; t.notes.forEach(function (n) { var k = SL.noteKey(t, n, g.bpm); if (seen[k.key]) return; seen[k.key] = 1; l.push(self.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: self.rate(), seed: 1 })); }); }); return Promise.all(l); };
  /* loft.music('Battle') switches song with a crossfade. loft.music(null) fades it out. */
  P.music = function (x) { var g = x && this.project.songs.find(function (g) { return g.id === x || g.name.toLowerCase() === String(x).toLowerCase(); }); this.songPick = x === undefined ? undefined : g ? g.id : null; return this; };
  P.wantedSong = function () {
    if (!this.musicOn) return null; if (this.songPick !== undefined) return this.songPick; var self = this, id = this.project.song;
    this.project.links.forEach(function (l) { if (!l.on || l.change !== 'song' || !l.songs) return; var v = self.values[l.when], k = v, b; if (l.when === 'time') { b = SL.timeBlend(v); k = Object.keys(b).sort(function (a, c) { return b[c] - b[a]; })[0]; } else if (typeof v === 'number') k = v >= (l.above === undefined ? .5 : l.above) ? 'high' : 'low'; if (l.songs[k]) id = l.songs[k]; });
    return id;
  };
  P.runMusic = function (t, all) {
    var id = this.wantedSong(), g = this.project.songs.find(function (g) { return g.id === id; }), m = this.effect('music', null, 0), self = this;
    glide(this.musicBus.gain, SL.clamp(this.project.musicVolume * m.volume * SL.MUSIC_GAIN * 1.4, 0, 1.5), t, .08); glide(this.musicTone.frequency, Math.min(this.ctx.sampleRate * .45, SL.toneHz(m.tone * all.tone)), t, .1); glide(this.musicSend.gain, SL.clamp(.9 * m.space, 0, 2), t, .1);
    if (this.player && (!g || this.player.id !== g.id)) { this.player.stop(this.songPick === undefined && g ? 1.6 : .8); this.player = null; }
    if (g && !this.player) { this.player = new Player(this, g); this.loadSong(g); }
    if (this.player) { this.player.song = g; this.player.run(t, m.tempo); }
  };
  function Player(live, song) { this.live = live; this.id = song.id; this.song = song; this.out = live.ctx.createGain(); this.out.gain.setValueAtTime(0, live.now()); this.out.gain.linearRampToValueAtTime(1, live.now() + .05); this.out.connect(live.musicBus); this.wet = live.ctx.createGain(); this.wet.connect(live.musicSend); this.beat = 0; this.time = 0; this.tracks = {}; this.playing = []; }
  Player.prototype.track = function (t) {
    var k = this.tracks[t.id], c = this.live.ctx; if (k) return k; k = this.tracks[t.id] = { g: c.createGain(), f: c.createBiquadFilter(), p: c.createStereoPanner ? c.createStereoPanner() : c.createGain(), s: c.createGain() };
    k.f.type = 'lowpass'; k.g.gain.value = 0; k.f.connect(k.g); k.g.connect(k.p); k.p.connect(this.out); k.g.connect(k.s); k.s.connect(this.wet); return k;
  };
  /* Where the music is, in beats, for drawing a playhead. */
  Player.prototype.position = function () { var t = this.live.now(), h = this.marks || [], i; for (i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) { return (h[i][1] + (t - h[i][0]) * h[i][2]) % (this.song.bars * this.song.beats); } return 0; };
  Player.prototype.run = function (t, tempo) {
    var g = this.song, live = this.live, self = this, total = g.bars * g.beats, bps = g.bpm * tempo / 60, ahead = live.offline ? .3 : root.document && root.document.hidden ? 1.7 : .22, first = !this.time, end, from, solo = this.solo;
    if (first) { this.time = t + .06; this.beat = this.startAt || 0; } if (this.time < t - .3) { this.time = t + .03; }
    g.tracks.forEach(function (tr) { var k = self.track(tr), m = live.effect('track', tr.id, 0), on = !tr.muted && (!solo || solo === tr.id) && (tr.enter || 0) <= live.values.tension + .001; glide(k.g.gain, on ? SL.clamp(tr.volume * m.volume * g.volume, 0, 2.5) : 0, t, tr.enter ? .5 : .04); glide(k.f.frequency, Math.min(live.ctx.sampleRate * .45, SL.toneHz(tr.tone * m.tone)), t, .05); if (k.p.pan) glide(k.p.pan, tr.pan, t, .05); glide(k.s.gain, SL.clamp(tr.space * m.space, 0, 2), t, .05); });
    end = t + ahead; if (this.time >= end) return; from = this.beat; var to = from + (end - this.time) * bps, t0 = this.time;
    this.marks = (this.marks || []).slice(-60); this.marks.push([t0, from, bps]);
    g.tracks.forEach(function (tr) {
      tr.notes.forEach(function (n) {
        var b = SL.swung(n.t, g.swing), loop; if (n.t >= total) return;
        for (loop = Math.floor(from / total) * total; loop + b < to; loop += total) { if (loop + b < from) continue; self.hit(tr, n, t0 + (loop + b - from) / bps); }
      });
    });
    this.beat = to; this.time = end; if (this.beat > total * 1000) this.beat %= total;
  };
  Player.prototype.hit = function (tr, n, at) {
    var live = this.live, k = SL.noteKey(tr, n, this.song.bpm), b = live.buffers[k.key], src, g, c = live.ctx, self = this;
    if (!b) { live.load(k.key, { type: 'note', instrument: k.instrument, settings: k.settings, note: k.note, seconds: k.seconds, sr: live.rate(), seed: 1 }, true); return; }
    /* Too many at once: forget the ones that are over, then cut the oldest. While recording no 'ended' message comes, so the time decides. */
    if (this.playing.length > (live.light ? 40 : 96)) { var t = live.now(); this.playing = this.playing.filter(function (s) { return s._end > t; }); if (this.playing.length > (live.light ? 40 : 96)) try { this.playing.shift().stop(t); } catch (e) { } }
    b.used = live.lastTick; src = c.createBufferSource(); src.buffer = b; g = c.createGain(); g.gain.value = k.gain; src.connect(g); g.connect(this.track(tr).f); at = Math.max(at, live.now()); src.start(at); src._end = at + b.duration; this.playing.push(src); src.onended = function () { g.disconnect(); var i = self.playing.indexOf(src); if (i >= 0) self.playing.splice(i, 1); }; live.emit('note', { track: tr.id, p: n.p, at: at });
  };
  Player.prototype.stop = function (fade) { var t = this.live.now(), o = this.out, w = this.wet, p = this.playing; o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, fade / 4); w.gain.setTargetAtTime(0, t, fade / 4); p.forEach(function (s) { try { s.stop(t + fade * 1.5); } catch (e) { } }); if (this.live.offline) return; setTimeout(function () { o.disconnect(); w.disconnect(); }, fade * 2000 + 4000); };

  /* ---- how is it going ---- */
  /* peak 0 to 1, for a level meter */
  P.level = function () { if (!this.meter) return 0; var d = this._d || (this._d = new Float32Array(this.meter.fftSize)), p = 0, i; this.meter.getFloatTimeDomainData(d); for (i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; };
  /* {delay: seconds from tap to ear, behind: seconds of sound lost lately, voices}. behind above 0 means the device is struggling. */
  P.health = function () {
    var c = this.ctx, w = (root.performance ? performance.now() : Date.now()) / 1000, h = this._h; if (!c) return { delay: 0, behind: 0, voices: 0 };
    if (!h || c.state !== 'running' || w - h.w > 4) { if (c.state === 'running') { var gone = h ? Math.max(0, (w - h.w) - (c.currentTime - h.c)) : 0; this._lost = gone > .02 ? gone : 0; this._h = { w: w, c: c.currentTime }; } }
    return { delay: (c.baseLatency || 0) + (c.outputLatency || 0), behind: this._lost || 0, voices: this.voices.length + (this.player ? this.player.playing.length : 0) };
  };

  /* Record the scene to samples, faster than real time. Returns a promise of {channels, sr}. o: {seconds, light, script(live, t)} */
  Live.record = function (project, o) {
    o = o || {}; var sr = o.sr || 44100, sec = SL.clamp(o.seconds || 10, .5, 600), C = root.OfflineAudioContext || root.webkitOfflineAudioContext, c = new C(2, Math.round(sec * sr), sr), live = new Live(SL.clone(project), { context: c, files: o.files, light: o.light, music: o.music, scene: o.scene });
    if (o.values) Object.keys(o.values).forEach(function (k) { live.set(k, o.values[k]); }); if (o.at) live.at = SL.clone(o.at); live.offline = true; live.vt = 0;
    return live.preload().then(function () { return live.start(); }).then(function () {
      live.master.gain.cancelScheduledValues(0); live.master.gain.setValueAtTime(live.loud(), 0);
      function go() { var i = 0; for (; i < 60 && live.vt < sec; i++) { if (o.script) o.script(live, live.vt); live.tick(); live.vt += .033; } return new Promise(function (y) { setTimeout(y, 0); }).then(function () { if (o.progress) o.progress(live.vt / sec); return live.vt < sec ? go() : null; }); }
      return go();
    }).then(function () { return c.startRendering(); }).then(function (b) { var ch = [b.getChannelData(0), b.getChannelData(1)]; live.running = false; D.fades(ch, sr, .01, Math.min(1, sec * .1)); D.limit(ch, sr, SL.CEILING); return { channels: ch, sr: sr, seconds: sec }; });
  };
  /* ---- many players, one limiter ----
     const out = new Soundloft.Output();  const a = Soundloft.openAsset(file, {output: out});  button.onclick = () => { out.start(); a.start(); };
     The output owns the sound device, the limiter and the overall volume. However many assets play at once, the sum never passes the ceiling. */
  function Output(o) { o = o || {}; this.o = o; this.light = !!o.light; this.volume = SL.clamp(o.volume === undefined ? .8 : o.volume, 0, 1); this.ctx = o.context || null; this.players = []; if (this.ctx) this.build(); }
  Output.prototype.build = function () { if (!this.bus) { chain(this, this.ctx, this.o.to || this.ctx.destination); this.master.gain.value = this.volume; } };
  /* Call it from a tap. Safe to call again. */
  Output.prototype.start = function () { var C = root.AudioContext || root.webkitAudioContext, self = this; if (!this.ctx) { if (!C) return Promise.reject(new Error('This browser cannot play sound')); this.ctx = new C(); this.own = true; } this.build(); return (this.ctx.state === 'running' || !this.ctx.resume || !this.own ? Promise.resolve() : this.ctx.resume()).then(function () { return self; }); };
  Output.prototype.setVolume = function (v) { this.volume = SL.clamp(v, 0, 1); if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .03); };
  Output.prototype.level = function () { return P.level.call(this); };
  Output.prototype.voices = function () { return this.players.reduce(function (n, a) { return n + (a.live ? a.live.health().voices : 0); }, 0); };
  /* Frees everything, the assets on it too. */
  Output.prototype.free = function () { var self = this; this.players.slice().forEach(function (a) { a.free(); }); setTimeout(function () { ['bus', 'comp', 'trim', 'ceil', 'master', 'meter'].forEach(function (n) { if (self[n]) self[n].disconnect(); self[n] = null; }); if (self.own && self.ctx) self.ctx.close().catch(function () { }); self.ctx = null; }, 450); };
  SL.Output = Output;

  /* One shared asset in a world. Nothing here needs the studio, and any number can run side by side.
     asset: text or object of a .asset.json file, or what Soundloft.asset.read gave. o: {output, light, near, far, loudness, mode} */
  function Asset(asset, o) {
    o = o || {}; var a = asset && asset.project ? asset : SL.asset.read(asset), p = a.project, files = {}, k, s, b, i, sec = 0, snd = p.sounds[0]; this.kind = a.kind; this.id = a.id; this.name = a.name; this.cost = a.cost; this.output = o.output || new Output({ light: o.light }); this.mine = !o.output;
    p = SL.clone(p); for (k in p.recordings || {}) { try { s = atob(p.recordings[k]); } catch (e) { throw new Error('A recording in this file is damaged'); } b = new Uint8Array(s.length); for (i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); files[k] = D.readWav(b.buffer); sec += files[k].channels[0].length / files[k].sr; } delete p.recordings; if (sec > 1200) throw new Error('The recordings in this file are too long to open safely');
    if (a.kind !== 'soundscape') { p.map.zones = []; p.steps.on = false; p.map.listener = { x: 0, y: 0, facing: 0 }; }
    if (a.kind === 'sound') { p.songs = []; p.song = null; p.links = p.links.filter(function (l) { return l.change !== 'song'; }); p.map.items = [{ id: 'it', sound: snd.id, name: snd.name, x: 0, y: 0, volume: SL.clamp(o.loudness == null ? 1 : o.loudness, 0, 1.5), near: SL.clamp(o.near == null ? 1 : o.near, 0, 500), far: SL.clamp(o.far == null ? 12 : o.far, 1, 1000), mode: o.mode || (SL.isLoop(snd) ? 'loop' : 'once'), every: [3, 8] }]; p.links.forEach(function (l) { if (l.target.kind === 'item' || l.target.kind === 'sound') l.target = { kind: 'item', id: 'it' }; }); }
    if (a.kind === 'music') { p.sounds = []; p.map.items = []; p.links = p.links.filter(function (l) { return l.target.kind === 'music' || l.target.kind === 'track' || l.target.kind === 'all'; }); }
    this.project = SL.cleanProject(p); this.files = files; this.spot = { x: 0, z: 0, turn: 0 }; this.ear = null; this.live = null; this.wants = {}; this.output.players.push(this);
  }
  var Q = Asset.prototype;
  /* Starts it. The first start has to come from a tap, like all sound in a browser. */
  Q.start = function () { var self = this; if (this.gone) return Promise.reject(new Error('This asset was freed')); return this.output.start().then(function (out) { if (self.gone) return self; if (!self.live) { self.live = new Live(self.project, { context: out.ctx, shared: out, files: self.files, light: out.light }); self.live.offline = !!out.o.offline; if (self.live.offline) self.live.vt = 0; self.apply(); } return self.live.start(); }).then(function () { return self; }); };
  /* Tell it about the world, any part of it, any time: {rain, wind, storm, snow, time, place, surface, speed (m/s), distance (m), listener: {x, z, facing}, or your own link names} */
  Q.update = function (s, more) { if (typeof s === 'number') s = more; var k, g = SL.asset.signals(s || {}); for (k in g) if (!(k in {})) this.wants[k] = g[k]; if (s && s.listener) this.ear = { x: +s.listener.x || 0, z: +s.listener.z || 0, facing: +s.listener.facing || 0 }; else if (s && s.distance !== undefined) { this.ear = null; this.away = Math.max(0, +s.distance || 0); } if (this.live) this.apply(); return this; };
  Q.apply = function () {
    var L = this.live, k, w = this.wants, e = this.ear, t, dx, dz, a, known; for (k in w) { known = SL.DRIVERS[k] || k === 'weather' || this.project.custom.some(function (c) { return c.id === k || c.name.toLowerCase() === k.toLowerCase(); }); if (known) L.set(k, w[k]); } this.wants = {};
    if (e) { t = this.spot; a = t.turn * Math.PI / 180; dx = e.x - t.x; dz = e.z - t.z; L.moveTo(dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a), e.facing - t.turn); } else if (this.away !== undefined && this.kind === 'sound') L.moveTo(0, this.away, 0);
  };
  /* Where it stands in the world: meters on x and z, turned clockwise in degrees. */
  Q.place = function (x, z, turn) { this.spot = { x: +x || 0, z: +z || 0, turn: +turn || 0 }; if (this.live) this.apply(); return this; };
  /* Plays a one time sound now, for example when a door opens. name: a spot or sound inside a soundscape. */
  Q.play = function (name) { if (!this.live) return this; if (name === undefined) { if (this.project.map.items[0]) this.live.playItem(this.project.map.items[0], .3); } else if (this.project.map.items.some(function (i) { return i.id === name || i.name === name; })) this.live.playItem(name, .3); else this.live.play(name); return this; };
  Q.stop = function () { if (this.live) this.live.stop(); return this; };
  /* Stops and lets go of every node, buffer, timer and listener. It can not be started again. */
  Q.free = function () { var self = this; if (this.gone) return; this.gone = true; if (this.live) this.live.close(); this.live = null; this.files = {}; this.output.players = this.output.players.filter(function (x) { return x !== self; }); if (this.mine) this.output.free(); };
  Q.dispose = Q.free;
  SL.openAsset = function (asset, o) { return new Asset(asset, o); };
  SL.Live = Live;
  /* Shortest way in for a game: const loft = await Soundloft.play(project) inside a click. */
  SL.play = function (project, o) { var l = new Live(SL.cleanProject(SL.clone(project)), o); return l.start(); };
})(typeof globalThis !== 'undefined' ? globalThis : self);

(function withRecordings(root) {
    var SL = root.Soundloft, P = SL.Live.prototype, set = P.setProject;
    P.setProject = function (p) {
      var r = p.recordings, k, s, b, i;
      for (k in r) if (!this.files[k]) { s = atob(r[k]); b = new Uint8Array(s.length); for (i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); this.files[k] = SL.dsp.readWav(b.buffer); }
      set.call(this, p);
    };
  })(typeof globalThis !== 'undefined' ? globalThis : self);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.Soundloft;
