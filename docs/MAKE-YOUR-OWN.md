# Make your own

Three things can be added: a **maker** (a machine for one kind of sound), an **instrument** and a music **style**. Each is a few lines in a file that `index.html` loads. New things show up in the studio by themselves.

One rule for all three: put the code inside `Soundloft.define`, and use only `SL` and plain JavaScript in it. It also runs in a background worker, where there is no page. Use `x.rnd()` for chance, never `Math.random`, so that a saved sound always comes back the same.

`SL.dsp` holds the building blocks: `noise`, `osc`, `modes` (struck objects), `filter`, `decay`, `points` (shapes over time), `drift` (slow wandering), `drive`, `crush`, `mix`, `echo`, `room`, `pan`. They are short and explained in `js/engine/dsp.js`.

## A new maker

```js
Soundloft.define('makers/my-own', function (SL) {
  var D = SL.dsp;
  SL.maker({
    id: 'water-glass', name: 'Water glass', group: 'Doors and objects', tip: 'A finger flick against a glass', loop: false,
    settings: {
      size: { label: 'Size', tip: 'Small and high, or big and low', value: .4, min: 0, max: 1, step: .01, unit: '%' },
      ring: { label: 'Ring out', tip: 'How long the glass keeps singing', value: 1.2, min: .1, max: 3, step: .05, unit: 's' },
      flick: { label: 'Flick', tip: 'How hard the tap at the start is', value: .3, min: 0, max: 1, step: .01, unit: '%' },
    },
    make: function (s, x) {
      var n = x.n(s.ring + .1), base = 2600 * Math.pow(.35, s.size);
      var glass = D.modes(n, x.sr, [{ f: base, a: 1, d: s.ring }, { f: base * 2.32, a: .5, d: s.ring * .6 }, { f: base * 4.25, a: .25, d: s.ring * .3 }]);
      var tap = D.multiply(D.noise(n, x.rnd), D.decay(n, x.sr, .02, .001));
      return D.mix(glass, tap, 0, s.flick);
    },
  });
  SL.ready({ id: 'glass-small', name: 'Small glass', group: 'Doors and objects', maker: 'water-glass', settings: { size: .1 }, seed: 1, tags: ['glass'], tip: 'A bright little ping' });
});
```

- `make` gets the settings and `x`: `x.sr` samples a second, `x.n(seconds)` gives a number of samples, `x.rnd()` gives chance from 0 to 1, `x.seed`.
- Return one `Float32Array`, or `[left, right]`.
- Volume, fades, cutting lows and highs, room and the limiter are added for you.
- For a steady sound set `loop: true` and return 6 to 12 seconds. It is blended into a loop for you.
- A setting is a slider (`min`, `max`, `step`, `unit`), a switch (`value: true`) or a choice (`options: [['a', 'Label'], ...]`). `section` puts it under a heading.

## A new instrument

```js
Soundloft.define('music/my-instrument', function (SL) {
  var D = SL.dsp;
  SL.instrument({
    id: 'soft-reed', name: 'Soft reed', group: 'Leads', tip: 'A small hollow pipe',
    settings: { breath: { label: 'Breath', tip: 'Adds air to the tone', value: .2, min: 0, max: 1, step: .01, unit: '%' } },
    note: function (s, x) {
      var n = x.n(x.seconds + .15), tone = D.osc(n, x.sr, 'square', x.hz, { width: .3 }), air = D.noise(n, x.rnd);
      D.filter(tone, x.sr, 'low', x.hz * 5, .7); D.filter(air, x.sr, 'band', x.hz * 2, 2); D.mix(tone, air, 0, s.breath);
      return D.gain(D.multiply(tone, D.points(n, x.sr, [[0, 0], [.03, 1], [x.seconds, .8], [x.seconds + .14, 0]])), .4 * x.vel);
    },
  });
});
```

`x.hz` is the pitch, `x.midi` the note number, `x.seconds` how long the key is held and `x.vel` how hard, 0 to 1. Aim for a peak near 0.5. A drum kit lists `rows: [{id: 'kick', name: 'Kick'}, ...]` and looks at `x.row` instead of the pitch.

## A new style

A style is a recipe for writing songs: chords to choose from, rhythms, and which instruments play. The helpers on `c` do the musical work, so parts fit together in any key and for any slider position.

```js
Soundloft.define('music/my-style', function (SL) {
  SL.style({
    id: 'porch-song', name: 'Porch song', group: 'Calm', tip: 'A guitar, a round bass and a small tune',
    bpm: 88, key: 7, keys: [7, 0, 2], scale: 'major', moods: ['minor', 'dorian', 'major'], bars: 8,
    chords: { major: ['1 4 1 5', '1 6 4 5'], minor: ['1 7 6 7', '1 4 7 1'] },
    compose: function (c) {
      c.on('chords'); c.track({ role: 'chords', name: 'Guitar', ins: 'guitar', space: .2, notes: c.comp(c.voice({ lo: 50, hi: 69, n: 4 }), c.byBusy(['b---u---', 'b-u-b-u-', 'b-u-bxu-'])) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-round', space: .05, enter: .2, notes: c.bass({ lo: 31, hi: 45, pats: ['r---', 'r-f-', 'r-fo'] }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Tune', ins: 'flute', space: .35, notes: c.melody({ lo: 67, hi: 83, cells: ['x---x---', 'x-x-x---', 'x-xxx-x-'], ends: ['x-------'] }) });
      c.on('drums'); c.track({ role: 'drums', name: 'Brushes', ins: 'kit-brush', enter: .5, notes: c.drums({ grooves: [{ kick: 'x...x...', snare: '..x...x.', hat: 'xoxoxoxo' }] }) });
    },
  });
});
```

- Chords are written as steps of the scale, one per bar: `1 4 5` works in every key. `moods` lists scales from dark to happy for the Mood slider.
- Rhythm text has one letter per step: `-` holds the note and `.` is silence. Lists go from few notes to many, and the Busy slider picks.
- `enter` is the tension from which a part joins.
- Call `c.on('part id')` before each part, so it has its own dice and can be rolled again without changing the others.

All the letters and helpers are explained at the top of `js/music/compose.js`. The other styles are good examples.

## Try it

Add your file to `index.html`, next to the others of its kind. Then:

```bash
node tools/render.js --maker scratch out/test.wav      # put your own maker's id here
node tools/check.js                                    # finds sounds that click, break or are too loud
node tools/build.js                                    # new files in dist
```

Listen to it with your own ears too. The check only finds faults, not beauty.
