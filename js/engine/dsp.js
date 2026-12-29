/* Soundloft sound math. Pure functions on Float32Array, no browser needed.
   Everything is deterministic: pass rnd (from SL.rng(seed)), never Math.random. */
Soundloft.define('dsp', function (SL) {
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
