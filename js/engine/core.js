/* Soundloft core: the registry every other engine file adds itself to.
   Engine files call Soundloft.define(name, fn). Their code is also copied into a
   background worker, so fn may use ONLY its argument (SL) and plain JavaScript:
   no window, no document, no variables from outside fn. */
(function (root) {
  var SL = root.Soundloft = root.Soundloft || {};
  SL.version = '0.1.0';
  SL.modules = SL.modules || [];
  SL.define = function (name, build) { SL.modules.push([name, build]); build(SL); };
  if (typeof module !== 'undefined' && module.exports) module.exports = SL;
})(typeof globalThis !== 'undefined' ? globalThis : self);

Soundloft.define('core', function (SL) {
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
