/* Interface parts. Every control has a label, a value you can type, and a tip on hover or press and hold. */
(function () {
  'use strict';
  var SL = window.Soundloft, ui = SL.ui = {}, SVG = 'http://www.w3.org/2000/svg';

  /* h('button.btn.red', {onclick: fn, tip: 'What it does'}, 'Text', child, [more]) */
  function h(tag, props) {
    var parts = tag.split('.'), el = document.createElement(parts[0] || 'div'), k, v, i;
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    props = props || {};
    if (typeof props === 'string' || typeof props === 'number' || props.nodeType || Array.isArray(props)) { i = 1; props = {}; } else i = 2;
    for (k in props) { v = props[k]; if (v === undefined || v === null) continue;
      if (k === 'tip') el.setAttribute('data-tip', v); else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v); else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v; else if (k in el && k !== 'list' && k !== 'role' && typeof v !== 'string') el[k] = v; else el.setAttribute(k, v); }
    for (; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) { if (c === undefined || c === null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(el, x); }); else el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }
  ui.h = h; ui.fill = function (el) { el.textContent = ''; for (var i = 1; i < arguments.length; i++) add(el, arguments[i]); return el; };

  var ICONS = {
    play: '<path d="M7 4v16l13-8z" fill="currentColor"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/>', stop: '<path d="M5 5h14v14H5z" fill="currentColor"/>', undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12" transform="translate(0 -2.5)"/>', redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12" transform="translate(0 -2.5)"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', copy: '<path d="M8 8h12v12H8zM16 8V4H4v12h4"/>', edit: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>',
    dice: '<path d="M4 4h16v16H4z"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="3" stroke-linecap="round"/>', mic: '<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3"/>', file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>', save: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>', open: '<path d="M12 16V5M7 9l5-5 5 5M4 20h16"/>',
    pin: '<path d="M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>', loop: '<path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>', sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>', solo: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z"/>',
    steps: '<path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM6 15h4v2a2 2 0 0 1-4 0zM16 7c2 0 3 2 3 5s-1 5-3 5M14 19h4v1a2 2 0 0 1-4 0z"/>', music: '<path d="M9 18V6l11-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>', check: '<path d="M5 13l4 4L19 7"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M5 15l7-7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', zoomin: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5M11 8.500v5M8.500 11h5"/>', zoomout: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5M8.500 11h5"/>', you: '<path d="M12 3l7 17-7-4-7 4z" fill="currentColor"/>', eraser: '<path d="M8 20h12M5 15L15 5l5 5-9 10H8z"/>',
  };
  ui.icon = function (name) { var s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s; };
  ui.ICONS = ICONS;
  /* button('Play', {icon: 'play', tip, kind: 'red' | 'main-act' | 'quiet', on: fn}) */
  ui.button = function (text, o) { o = o || {}; return h('button.btn', { type: 'button', 'class': o.kind || '', tip: o.tip, onclick: o.on, id: o.id }, o.icon && ui.icon(o.icon), h('span', text)); };
  ui.iconButton = function (icon, label, o) { o = o || {}; return h('button.icon', { type: 'button', 'aria-label': label, tip: o.tip || label, onclick: o.on, 'class': o.kind || '' }, ui.icon(icon)); };

  /* How a value reads. unit '%' shows 0 to 1 as 0% to 100%. */
  ui.format = function (v, d) {
    if (typeof v !== 'number') return String(v);
    if (d.format) return d.format(v);
    if (d.unit === '%') return Math.round(v * 100) + '%'; if (d.unit === 'note') return SL.noteName(Math.round(v)); if (d.unit === 'pan') return Math.abs(v) < .01 ? 'Middle' : Math.round(Math.abs(v) * 100) + (v < 0 ? ' left' : ' right');
    if (d.unit === 'clock') { var m = Math.round(v * 60) % 1440; return ((m / 60 | 0) % 12 || 12) + ':' + ('0' + m % 60).slice(-2) + (m < 720 ? ' AM' : ' PM'); }
    var s = d.step || .01, n = s >= 1 ? 0 : s >= .1 ? 1 : s >= .01 ? 2 : 3; return (d.unit === 'keys' && v > 0 ? '+' : '') + v.toFixed(n) + (d.unit ? (d.unit === 'x' ? 'x' : ' ' + d.unit) : '');
  };
  ui.parse = function (text, d) { var t = String(text).trim(), m, k, v; if (d.unit === 'note' && (m = /^([A-Ga-g])(#|b)?(-?\d)$/.exec(t))) { k = SL.KEYS.indexOf(m[1].toUpperCase()); return k + (m[2] === '#' ? 1 : m[2] ? -1 : 0) + (+m[3] + 1) * 12; }
    if (d.unit === 'clock' && (m = /^(\d+)(?::(\d+))?\s*(am|pm)?$/i.exec(t))) { v = +m[1] + (m[2] || 0) / 60; if (/pm/i.test(m[3] || '') && v < 12) v += 12; if (/am/i.test(m[3] || '') && v >= 12) v -= 12; return v; } v = parseFloat(t.replace(',', '.')); if (d.unit === '%') v /= 100; if (d.unit === 'pan') { v /= 100; if (/l/i.test(t)) v = -Math.abs(v); } return v; };
  function snap(v, d) { if (d.step) v = Math.round((v - d.min) / d.step) * d.step + d.min; return +SL.clamp(v, d.min, d.max).toFixed(6); }

  var held = false;           // a tip was opened by press and hold, so letting go must not press or move anything
  /* Shared behaviour of sliders and knobs. on(value, done): done is false while dragging and true when let go. */
  function ranged(el, d, value, on, paint, drag) {
    var now = value, start = d.value !== undefined ? d.value : value;
    el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', d.label); el.setAttribute('aria-valuemin', d.min); el.setAttribute('aria-valuemax', d.max);
    function show(v) { now = v; el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', ui.format(v, d)); paint(v); }
    var open = false;       // true after a value that was sent as 'still dragging', so the end is always sent too
    function go(v, done) { v = snap(v, d); var same = v === now; show(v); if (!same || done) { open = !done; on(v, !!done); } }
    el.addEventListener('pointerdown', function (e) { if (e.button) return; var id = e.pointerId, sx = e.clientX, sy = e.clientY, v0 = now, moved = e.pointerType !== 'touch';
      function move(m) { if (m.pointerId !== id) return; if (m.pointerType === 'mouse' && m.buttons === 0) { up(m); return; } if (!moved) { var dx = Math.abs(m.clientX - sx), dy = Math.abs(m.clientY - sy); if (dx + dy < 5) return; if (drag.axis === 'x' && dy > dx) { up(m); return; } moved = true; } el.classList.add('on'); ui.hideTip(); m.preventDefault(); go(drag.value(m, sx, sy, v0), false); }
      function up(m) { if (m.pointerId !== id) return; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.classList.remove('on'); if (!moved && m.type === 'pointerup' && drag.tap && !held) go(drag.value(m, sx, sy, v0), false); if (open) { open = false; on(now, true); } }
      window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); if (moved && drag.tap) { el.classList.add('on'); go(drag.value(e, sx, sy, v0), false); } });
    el.addEventListener('dblclick', function () { go(start, true); });
    el.addEventListener('keydown', function (e) { var s = d.step && (d.max - d.min) / d.step < 60 ? d.step : (d.max - d.min) / 50, k = { ArrowUp: s, ArrowRight: s, ArrowDown: -s, ArrowLeft: -s, PageUp: s * 5, PageDown: -s * 5 }[e.key]; if (e.key === 'Home') k = d.min - now; if (e.key === 'End') k = d.max - now; if (k === undefined) return; e.preventDefault(); e.stopPropagation(); go(now + k, true); });
    return { show: show, go: go, get: function () { return now; } };
  }
  function valueBox(d, get, go) {
    var b = h('button.val', { type: 'button', 'aria-label': 'Type a value for ' + d.label });
    b.onclick = function () { var i = h('input.val-edit', { type: 'text', value: ui.format(get(), d), 'aria-label': d.label }), done = false; b.hidden = true; b.after(i); i.focus(); i.select();
      function end(ok) { if (done) return; done = true; var v = ui.parse(i.value, d); i.remove(); b.hidden = false; if (ok && isFinite(v)) go(v, true); } i.onblur = function () { end(true); }; i.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') { end(false); b.focus(); } }; };
    return b;
  }
  /* slider({label, tip, min, max, step, unit, value}, currentValue, on(value, done)) returns an element with .set(value) */
  ui.slider = function (d, value, on) {
    var fill = h('div.fill'), grip = h('div.grip'), track = h('div.track', fill, grip), val, r, root;
    function paint(v) { var f = (v - d.min) / (d.max - d.min), z = d.min < 0 && d.max > 0 ? -d.min / (d.max - d.min) : 0; grip.style.left = f * 100 + '%'; fill.style.left = Math.min(f, z) * 100 + '%'; fill.style.width = Math.abs(f - z) * 100 + '%'; val.textContent = ui.format(v, d); }
    val = valueBox(d, function () { return r.get(); }, function (v, x) { r.go(v, x); });
    r = ranged(track, d, value, on, paint, { axis: 'x', tap: true, value: function (e) { var b = track.getBoundingClientRect(); return d.min + (d.max - d.min) * SL.clamp((e.clientX - b.left) / (b.width || 1), 0, 1); } });
    root = h('div.slider', { tip: d.tip }, h('div.line', h('span.name', d.label), val), track); r.show(value); root.set = r.show; return root;
  };
  /* knob: same arguments as slider. Drag up or down. */
  ui.knob = function (d, value, on) {
    var dial = h('div.dial'), val, r, root, arc, tick; function pt(a, q) { a = (a - 90) * Math.PI / 180; return (28 + Math.cos(a) * q).toFixed(2) + ' ' + (28 + Math.sin(a) * q).toFixed(2); }
    function path(a, b) { if (b < a) { var t = a; a = b; b = t; } return 'M' + pt(a, 25) + 'A25 25 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + pt(b, 25); }
    dial.innerHTML = '<svg viewBox="0 0 56 56" aria-hidden="true"><path class="ring" d="' + path(-135, 135) + '"/><path class="arc"/><circle class="face" cx="28" cy="28" r="18"/><path class="tick"/></svg>'; arc = dial.querySelector('.arc'); tick = dial.querySelector('.tick');
    function paint(v) { var f = (v - d.min) / (d.max - d.min), a = -135 + 270 * f, z = d.min < 0 && d.max > 0 ? -135 + 270 * -d.min / (d.max - d.min) : -135; arc.setAttribute('d', Math.abs(a - z) < .5 ? '' : path(z, a)); tick.setAttribute('d', 'M' + pt(a, 9) + 'L' + pt(a, 15)); val.textContent = ui.format(v, d); }
    val = valueBox(d, function () { return r.get(); }, function (v, x) { r.go(v, x); });
    r = ranged(dial, d, value, on, paint, { axis: 'any', value: function (e, sx, sy, v0) { return v0 + (sy - e.clientY + (e.clientX - sx) * .6) / 170 * (d.max - d.min); } });
    root = h('div.knob', { tip: d.tip }, dial, h('span.name', d.label), val); r.show(value); root.set = r.show; return root;
  };
  ui.toggle = function (d, value, on) { var b = h('button.switch', { type: 'button', role: 'switch', tip: d.tip }, h('span.name', d.label), h('i')); b.set = function (v) { b.setAttribute('aria-checked', !!v); }; b.set(value); b.onclick = function () { var v = b.getAttribute('aria-checked') !== 'true'; b.set(v); on(v, true); }; return b; };
  /* options: [[value, 'Label', 'tip'], ...] */
  ui.choice = function (d, value, on) { var g = h('div.choice', { role: 'radiogroup', 'aria-label': d.label }), root; d.options.forEach(function (o) { g.appendChild(h('button', { type: 'button', role: 'radio', tip: o[2], onclick: function () { root.set(o[0]); on(o[0], true); } }, o[1])); }); root = h('div.choice-field', { tip: d.tip }, d.bare ? null : h('span.name', d.label), g); root.set = function (v) { d.options.forEach(function (o, i) { g.children[i].setAttribute('aria-checked', o[0] === v); }); }; root.set(value); return root; };
  ui.select = function (d, value, on) { var s = h('select', { 'aria-label': d.label, onchange: function () { on(d.options[s.selectedIndex][0], true); } }, d.options.map(function (o) { return h('option', o[1]); })), root = h('label.field', { tip: d.tip }, d.bare ? null : h('span.name', d.label), s); root.set = function (v) { s.selectedIndex = d.options.findIndex(function (o) { return o[0] === v; }); }; root.set(value); return root; };
  ui.text = function (d, value, on) { var i = h('input', { type: 'text', maxlength: '60', 'aria-label': d.label, oninput: function () { on(i.value, false); }, onchange: function () { on(i.value.trim() || value, true); } }), root = h('label.field', { tip: d.tip }, d.bare ? null : h('span.name', d.label), i); root.set = function (v) { if (document.activeElement !== i) i.value = v; }; i.value = value; root.input = i; return root; };
  /* Picks the right control for a setting. knobs = true gives knobs instead of sliders. */
  ui.control = function (d, value, on, knobs) { return d.options ? ui.choice(d, value, on) : typeof d.value === 'boolean' ? ui.toggle(d, value, on) : (knobs ? ui.knob : ui.slider)(d, value, on); };

  /* A canvas that fills its parent and stays sharp. draw(ctx, width, height). Returns {el, redraw()} */
  ui.canvas = function (draw) { var c = h('canvas'), busy = false, w = 0, hh = 0; c.style.cssText = 'width:100%;height:100%;position:absolute;inset:0';
    function paint() { busy = false; var r = Math.min(2, window.devicePixelRatio || 1), box = c.parentNode && c.parentNode.getBoundingClientRect(); if (!box || !box.width) return; if (w !== box.width || hh !== box.height || c.width !== Math.round(box.width * r)) { w = box.width; hh = box.height; c.width = Math.round(w * r); c.height = Math.round(hh * r); } var x = c.getContext('2d'); if (!x) return; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, hh); draw(x, w, hh); }
    function redraw() { if (!busy) { busy = true; requestAnimationFrame(paint); } } if (window.ResizeObserver) { var sizes = new ResizeObserver(redraw); setTimeout(function () { if (c.parentNode) sizes.observe(c.parentNode); }, 0); } return { el: c, redraw: redraw, paint: paint }; };
  /* Draws samples as a waveform. played 0 to 1 colors the part already heard. */
  ui.wave = function (x, w, hh, chs, o) { o = o || {}; var b = chs && chs[0], n = b ? b.length : 0, i, k, p, a, m = hh / 2, bar = o.bar || 3; x.fillStyle = o.line || '#333'; x.fillRect(0, m - .5, w, 1); if (!n) return; for (i = 0; i < w; i += bar) { a = Math.floor(i / w * n); k = Math.min(n, Math.floor((i + bar) / w * n) + 1); p = 0; for (var s = Math.max(1, (k - a) / 60 | 0); a < k; a += s) p = Math.max(p, Math.abs(b[a])); p = Math.max(1, Math.pow(p, .7) * (hh - 8)); x.fillStyle = o.played !== undefined && i / w < o.played ? (o.hot || '#ce3029') : (o.color || '#fff'); x.fillRect(i, m - p / 2, bar - 1, p); } };

  /* ---- tips ---- */
  var tip, wait, pressing = false;
  ui.hideTip = function () { clearTimeout(wait); if (tip) { tip.remove(); tip = null; } };
  function showTip(el, touch) { ui.hideTip(); var t = el.getAttribute('data-tip'); if (!t || !el.isConnected) return; tip = h('div.tip', { role: 'tooltip' }, t); document.body.appendChild(tip); var b = el.getBoundingClientRect(), r = tip.getBoundingClientRect(), x = SL.clamp(b.left + b.width / 2 - r.width / 2, 8, Math.max(8, innerWidth - r.width - 8)), y = touch || b.bottom + r.height + 16 > innerHeight ? b.top - r.height - 10 : b.bottom + 8; if (y < 4) y = Math.min(innerHeight - r.height - 4, b.bottom + 10); tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
  document.addEventListener('pointerover', function (e) { if (e.pointerType === 'touch' || e.buttons) return; var el = e.target.closest && e.target.closest('[data-tip]'); ui.hideTip(); if (el) wait = setTimeout(function () { showTip(el); }, 450); });
  document.addEventListener('pointerdown', function (e) { ui.hideTip(); held = pressing = false; if (e.pointerType !== 'touch') return; var el = e.target.closest && e.target.closest('[data-tip]'), x = e.clientX, y = e.clientY; if (!el) return; pressing = true; wait = setTimeout(function () { held = true; showTip(el, true); }, 450); function off(m) { if (m.type === 'pointermove' && Math.hypot(m.clientX - x, m.clientY - y) < 8) return; clearTimeout(wait); if (m.type !== 'pointermove') { pressing = false; if (tip) setTimeout(ui.hideTip, 1400); ['pointermove', 'pointerup', 'pointercancel'].forEach(function (n) { document.removeEventListener(n, off, true); }); } } ['pointermove', 'pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, off, true); }); }, true);
  document.addEventListener('click', function (e) { if (held && e.target.closest && e.target.closest('[data-tip]')) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', function (e) { if ((held || pressing) && !(e.target.matches && e.target.matches('input,textarea'))) e.preventDefault(); });
  document.addEventListener('focusin', function (e) { try { if (e.target.matches('[data-tip]:focus-visible')) { clearTimeout(wait); wait = setTimeout(function () { showTip(e.target); }, 700); } } catch (x) { } });
  document.addEventListener('scroll', ui.hideTip, true); document.addEventListener('keydown', ui.hideTip);

  /* ---- messages and questions ---- */
  var toasts;
  ui.toast = function (text, bad) { if (!toasts) document.body.appendChild(toasts = h('div.toasts', { 'aria-live': 'polite' })); var t = h('div.toast', { 'class': bad ? 'bad' : '' }, text); while (toasts.children.length > 2) toasts.firstChild.remove(); toasts.appendChild(t); setTimeout(function () { t.remove(); }, bad ? 7000 : 3200); return t; };
  /* ask({title, text, body: element, buttons: [['Delete', 'yes', 'red'], ['Keep it', 'no']]}) gives a promise of the chosen value, or null */
  ui.ask = function (o) { return new Promise(function (yes) { var was = document.activeElement, box, veil; function end(v) { veil.remove(); document.removeEventListener('keydown', key, true); if (was && was.focus) was.focus(); yes(v); } function key(e) { if (e.key === 'Escape') { e.stopPropagation(); end(null); } }
    box = h('div.ask', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, h('h2', o.title), o.text && h('p', o.text), o.body, h('div.row', o.buttons.map(function (b) { return ui.button(b[0], { kind: b[2] || '', on: function () { end(b[1]); } }); }))); veil = h('div.veil', { onclick: function (e) { if (e.target === veil) end(null); } }, box); document.body.appendChild(veil); document.addEventListener('keydown', key, true); var f = box.querySelector('input,button'); if (f) f.focus(); }); };
})();
