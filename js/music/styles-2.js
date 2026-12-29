/* Action, dark, bright, around the world and classic styles. How to read a style: see the top of compose.js. */
Soundloft.define('music/styles-2', function (SL) {
  /* ---- Action ---- */
  SL.style({
    id: 'battle', name: 'Battle', group: 'Action', tip: 'Driving strings, drums and bold brass', bpm: 144, key: 2, keys: [2, 0, 4, 7], scale: 'minor', moods: ['phrygian', 'harmonic', 'minor', 'dorian'], start: { mood: .6, energy: .75, busy: .6 }, bars: 8,
    chords: { minor: ['1 6 7 1', '1 1 6 7', '1 3 7 6', '1 4 6 5'], phrygian: ['1 2 1 7', '1 6 2 1', '1 3 2 1'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X..x..x.X..x..x.', snare: '....X.......X...', tom2: '......x.......x.' }, { kick: 'X.....x.X.x.....', snare: '....X.......X..x', tom1: '..x..x....x..x..' }, { kick: 'X..x..x.x...x...', snare: '..g.X..g..g.X.g.', tom2: 'x.......x.......' }], alt: { tom1: '..........x.xx.x' }, more: [{ busy: .5, hat: 'x.x.x.x.x.x.x.x.' }, { energy: .8, crash: 'x...............|................' }], fills: [{ from: 2, tom1: '........xxxx....', tom2: '............xxXX', kick: '........X...X...' }, { from: 2, snare: '........xgxxxxXX' }] }); c.track({ name: 'Battle drums', ins: 'kit-epic', space: .25, enter: .35, vol: .95, notes: d });
      c.on('pulse'); c.track({ role: 'drums', name: 'War pulse', ins: 'kit-hand', space: .3, vol: .7, notes: c.drums({ grooves: [{ kick: 'x.......x.......', tom1: '......o.......o.' }, { kick: 'x.....o.x.......', tom2: '...........o....' }], crash: false }) });
      c.on('strings'); c.track({ role: 'arp', name: 'Racing strings', ins: 'strings', space: .2, pan: -.25, vol: 1.2, notes: c.arp(c.voice({ lo: 50, hi: 66, n: 3 }), { rate: c.busy < .35 ? 2 : 4, shape: c.pick(['0010201000102010', '0012001200120102', '0100201001002012']), gate: .7, v: .68 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low strings', ins: 'bass-synth', tone: .6, space: .1, vol: .85, notes: c.bass({ lo: 31, hi: 45, pats: ['r-------r-------', 'r-----r-r-------', 'r--r--r-r--r--r-', 'r-rr..r-r-rr..o-'], kick: d }) });
      c.on('lead'); var lead = c.melody({ lo: 62, hi: 81, cells: ['x-------x-------', 'x-----x-x-------', 'x-----x-x---x---', 'x--x--x-x-------', 'x--x--x-x---x-x-', 'x-xxx---x--x--x-'], ends: ['x-----------....', 'x--x--x-----....'], v: .84, leap: .4, arch: 6 }); c.track({ role: 'lead', name: 'Brass theme', ins: 'brass', space: .35, pan: .1, vol: .95, enter: .2, notes: lead });
      c.on('extra'); c.track({ role: 'pad', name: 'Choir', ins: 'pad-choir', space: .5, vol: .95, enter: .6, need: .4, notes: c.hold(c.voice({ lo: 58, hi: 76, n: 4 }), {}) });
      c.on('stabs'); c.track({ role: 'chords', name: 'Brass hits', ins: 'brass', space: .3, pan: -.3, vol: .8, enter: .8, need: .6, notes: c.comp(c.voice({ lo: 53, hi: 69, n: 3 }), c.byBusy(['X-..............', 'X-....x-........', 'X-.x-.x-....x-..']), { v: .85, gate: .8 }) });
    },
  });
  SL.style({
    id: 'chase', name: 'Chase', group: 'Action', tip: 'Breathless running music', bpm: 164, key: 9, keys: [9, 4, 7, 11], scale: 'minor', moods: ['phrygian', 'harmonic', 'minor', 'dorian'], start: { mood: .6, energy: .7, busy: .65, space: .35 }, bars: 8,
    chords: { minor: ['1p 1p 7p 6p', '1p 3 7 4', '1 1 4 5', '6 6 7 7'], phrygian: ['1 2 3 2', '1 1 2 2', '4 3 2 1'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X...x...X...x...', snare: '..x...x...x...x.', hat: 'xoxoxoxoxoxoxoxo' }, { kick: 'X..x..x.x..x..x.', snare: '....X.......X...', shaker: 'xoxoxoxoxoxoxoxo' }, { kick: 'X.x...x.X.x...x.', snare: '....X..g....X.gg', ride: 'x.x.x.x.x.x.x.x.' }], more: [{ energy: .65, tom2: '......x.......xx' }, { busy: .75, perc: 'x..x..x..x..x.x.' }], fills: [{ from: 3, snare: '............XXXX' }, { from: 2, tom1: '........x.x.x...', tom2: '.........x.x.xXX' }] }); c.track({ name: 'Running drums', ins: 'kit-rock', space: .12, enter: .35, vol: .85, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Running bass', ins: 'bass-synth', tone: .65, space: .05, vol: .95, notes: c.bass({ lo: 31, hi: 45, pats: ['r-r-r-r-r-r-r-r-', 'r-r-o-r-r-r-o-f-', 'rrorrorrorrorror', 'rrorrofrrrorrfta'], gate: .75 }) });
      c.on('ticks'); c.track({ role: 'arp', name: 'Ticking', ins: 'marimba', space: .2, pan: .3, vol: 1.05, notes: c.arp(c.voice({ lo: 62, hi: 78, n: 3 }), { rate: c.busy < .3 ? 2 : 4, shape: c.pick(['0.1.2.1.', '01.20.12', '0.21.02.1.2.']), restart: false, gate: .7 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Pursuit', ins: 'strings', space: .3, pan: -.15, vol: .95, enter: .2, notes: c.melody({ lo: 67, hi: 86, cells: ['x---------x-----', 'x-----x-----x---', 'x--x--x---------', 'x--x--x--x--x-x-', 'x-x-xxx-x-x-xxx-'], ends: ['x-----------....', 'xxx-x-------....'], v: .8, leap: .3 }) });
      c.on('extra'); c.track({ role: 'chords', name: 'Hits', ins: 'brass', space: .3, vol: .95, enter: .6, need: .4, notes: c.comp(c.voice({ lo: 55, hi: 72, n: 3 }), c.byBusy(['x...............|......x.........', 'x..x............|......x..x......', 'x..x..x...x.....|x.....x..x..x...']), { v: .85, gate: .8 }) });
    },
  });
  SL.style({
    id: 'boss-epic', name: 'Final boss', group: 'Action', tip: 'Huge drums, choir and low brass', bpm: 108, key: 0, keys: [0, 2, 5, 10], scale: 'harmonic', moods: ['phrygian', 'harmonic', 'minor'], start: { mood: .5, energy: .85, busy: .55, space: .6 }, bars: 8,
    chords: { minor: ['1 6 4 5', '1 5/7 1 6', '6 4 1 5', '1 1 4 6'], phrygian: ['1 2 1 2', '1 6 7 2', '1 3 4 2'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.....X..X..', tom2: '...x.x...x.x', tom1: '.......xx...', snare: '......X.....' }, { kick: 'X..x..X.....', tom2: '..x..x.xx.xx', snare: '......X.....' }, { kick: 'X.xX.....X..', tom1: '....xx...xxx', tom2: '......X.....', snare: '......x..g..' }], alt: { tom1: '....x..xx.xx' }, more: [{ energy: .6, perc: 'x..x..x..x..' }, { busy: .65, shaker: 'x.xx.xx.xx.x' }, { energy: .75, crash: 'x...........|............' }], fills: [{ from: 2, tom1: '......xxx...', tom2: '.........XXX', kick: '......X..X..' }, { from: 2, snare: '......xgxxxX', kick: '......X..X..' }] }); c.track({ name: 'Giant drums', ins: 'kit-epic', space: .35, enter: .3, vol: 1.05, notes: d });
      c.on('heart'); c.track({ role: 'drums', name: 'Heartbeat', ins: 'kit-deep', space: .4, vol: .7, notes: c.drums({ grooves: [{ kick: 'x.o.........' }, { kick: 'x.o...x.o...' }, { kick: 'x.....x.o...' }, { kick: 'x.o......o..' }], crash: false }) });
      c.on('choir'); c.track({ role: 'pad', name: 'Choir', ins: 'pad-choir', space: .55, vol: 1.25, notes: c.hold(c.voice({ lo: 55, hi: 74, n: 4 }), { v: .8 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low brass', ins: 'bass-synth', tone: .58, space: .15, vol: .95, notes: c.bass({ lo: 28, hi: 42, pats: ['r-----------', 'r--------r-r', 'r-----r--r--', 'r-rr--r-rr-a'], kick: d, v: .9 }) });
      c.on('strings'); c.track({ role: 'arp', name: 'Storm strings', ins: 'strings', space: .3, pan: -.3, vol: 1.2, enter: .35, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 3 }), { rate: 3, shape: c.pick(['012321', '021210', '012012321210']), gate: .75, accent: 3 }) });
      c.on('lead'); var lead = c.melody({ lo: 60, hi: 79, cells: ['x-----------', 'x-----x-----', 'x--------x--', 'x-----x--x--', 'x--x--x--x--', 'x--x-xx--x-x'], ends: ['x-----------', 'x--x--x-----'], v: .86, leap: .4, arch: 7, gate: .96 }); c.track({ role: 'lead', name: 'Horn theme', ins: 'brass', space: .4, pan: .15, vol: 1.05, enter: .2, notes: lead });
      c.on('extra'); c.track({ role: 'extra', name: 'High strings', ins: 'strings', space: .4, pan: .35, vol: 1.1, enter: .7, need: .5, notes: c.shadow(lead, { lo: 66, hi: 88, above: true, v: .85 }) });
    },
  });
  SL.style({
    id: 'stealth', name: 'Sneaking', group: 'Action', tip: 'Tiptoe bass and quiet clicks', bpm: 98, key: 4, keys: [4, 9, 11, 2], scale: 'minor', moods: ['phrygian', 'minor', 'dorian'], start: { mood: .45, energy: .4, busy: .4, bright: .4 }, swing: .2, bars: 8,
    chords: { minor: ['1 1 4 1', '1 6 1 5', '1 1 7 6', '1 4 1 7'], phrygian: ['1 2 1 1', '1 1 7 2'] },
    compose: function (c) {
      c.on('bass'); c.track({ role: 'bass', name: 'Tiptoe bass', ins: 'bass-upright', tone: .65, vol: 1.1, space: .15, notes: c.bass({ lo: 28, hi: 45, pats: ['r-..r-..', 'r-.r.f..', 'r-r..rf.', 'r-rt.f.a'], v: .78, gate: .7 }) });
      c.on('ticks'); c.track({ role: 'drums', name: 'Quiet clicks', ins: 'kit-brush', space: .25, pan: .2, vol: .7, notes: c.drums({ grooves: [{ hat: 'o...x...o...x...', perc: '..........o.....' }, { hat: '....x.......x.o.', kick: 'o...............' }, { ride: 'o...x.o.o...x.o.' }], more: [{ busy: .6, shaker: 'o.o.o.o.o.o.o.o.' }], crash: false }) });
      c.on('lead'); var lead = c.melody({ lo: 64, hi: 81, cells: ['..x-x...', 'x-..x-..', '..xxx...', 'x.x..xx.', '.xx.xxx.'], ends: ['x-......', 'x.x-....'], v: .68, gate: .6, leap: .35 }); c.track({ role: 'lead', name: 'Sly tune', ins: c.pick(['marimba', 'pluck', 'clav']), space: .35, pan: -.2, vol: .85, notes: lead });
      c.on('pad'); c.track({ role: 'pad', name: 'Shadow', ins: 'pad-dark', space: .45, tone: .6, vol: .95, enter: .2, notes: c.hold(c.voice({ lo: 50, hi: 67, n: 3 }), { tie: 2 }) });
      c.on('drums'); c.track({ name: 'Drums', ins: 'kit-deep', space: .25, vol: .75, enter: .5, notes: c.drums({ grooves: [{ kick: 'x.....x.........', snare: '............x...' }, { kick: 'x.........x.....', snare: '....o.......x...' }], more: [{ energy: .6, tom1: '..............xo' }], fills: [{ from: 3, tom1: '............x.x.', tom2: '..............xx' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Pizzicato', ins: 'pluck', space: .35, pan: .4, vol: .85, enter: .65, need: .2, notes: c.answer(lead, { lo: 72, hi: 88, gate: .5 }) });
    },
  });
  SL.style({
    id: 'heroic-march', name: 'Heroic march', group: 'Action', tip: 'Proud brass over a marching snare', bpm: 114, key: 10, keys: [10, 5, 3, 0], scale: 'major', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .85, energy: .7, busy: .5 }, bars: 8,
    chords: { major: ['1 4 1 5', '1 5/7 6 5', '4 1/3 2 5', '1 3 4 5'], minor: ['1 7 6 7', '1 4 7 3', '6 7 1 1'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.......x.......', snare: 'x..gx.g.x..gxxgg' }, { kick: 'X.......x.......', snare: '..xxx.xx..xxx.x.' }, { kick: 'X...x...x...x...', snare: 'xg.gx..gxg.gx.xx' }], more: [{ energy: .75, crash: 'x...............|................' }, { busy: .7, perc: 'x...x...x...x...' }], fills: [{ from: 2, snare: '........xxxxxxxX' }, { from: 2, snare: '........xgxgXXXX', tom2: '........x...x...' }] }); c.track({ name: 'March drums', ins: 'kit-epic', space: .2, enter: .3, vol: .8, notes: d });
      c.on('lead'); var lead = c.melody({ lo: 62, hi: 80, cells: ['x-------x-------', 'x-----x-x-------', 'x---x---x-------', 'x--xx---x---x---', 'x--xx--xx---x---', 'x--xx-x-x--xx-x-'], ends: ['x-----------....', 'x--xx-------....'], v: .85, leap: .5, arch: 7 }); c.track({ role: 'lead', name: 'Trumpets', ins: 'brass', space: .3, pan: .1, vol: 1.05, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Horns', ins: 'brass', space: .3, pan: -.25, vol: .95, tone: .65, notes: c.comp(c.voice({ lo: 50, hi: 67, n: 3 }), c.byBusy(['x---------------', 'x-------x-------', 'x-----x-x---x---']), { v: .66, gate: .9 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low brass', ins: 'bass-synth', tone: .52, space: .15, vol: .8, notes: c.bass({ lo: 32, hi: 46, pats: ['r-------f-------', 'r---..r-f---....', 'r-..f-..r-..f-a-'], gate: .8 }) });
      c.on('strings'); c.track({ role: 'pad', name: 'Strings', ins: 'strings', space: .35, vol: 1, enter: .45, need: .3, notes: c.hold(c.voice({ lo: 62, hi: 81, n: 3 }), {}) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second trumpet', ins: 'brass', space: .3, pan: .35, vol: 1.05, enter: .65, need: .45, notes: c.shadow(lead, { lo: 55, hi: 78 }) });
    },
  });

  /* ---- Dark ---- */
  SL.style({
    id: 'horror-drone', name: 'Something near', group: 'Dark', tip: 'Low drones and thin uneasy tones', bpm: 54, key: 1, keys: [1, 6, 8, 3], scale: 'phrygian', moods: ['phrygian', 'harmonic', 'minor'], uneasy: true, start: { mood: .15, energy: .4, busy: .3, bright: .3, space: .8 }, bars: 8, each: 8, phrase: 8,
    chords: { phrygian: ['1p 2 1p 5!', '1 2 1 7', '1p 1 2 1p'], minor: ['1p 2! 1 5', '1 1 6 1p', '1p 4 2! 1p'] },
    compose: function (c) {
      c.on('drone'); c.track({ role: 'drone', name: 'Deep drone', ins: 'drone-deep', space: .5, vol: 1.62, notes: c.drone({ lo: 28, steps: [0, 7], bars: 4, stubborn: true }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Dark air', ins: 'pad-dark', space: .6, tone: .6, vol: 1, notes: c.hold(c.voice({ lo: 45, hi: 63, n: 3 }), {}) });
      c.on('lead'); c.track({ role: 'lead', name: 'Thin voice', ins: c.pick(['whistle', 'pad-glass']), space: .8, pan: .3, vol: 0.94, tone: .65, notes: c.melody({ lo: 69, hi: 85, cells: ['....x-----------|x-------........', 'x-----------x---|x---------......', '....x-------x---|x---....x-------', 'x-----x-----x---|x-------x-------'], ends: ['x---------------', 'x-------........'], v: .55, gate: 1, leap: .15, arch: 3 }) });
      c.on('metal'); c.track({ role: 'drone', name: 'Metal groan', ins: 'drone-metal', space: .6, pan: -.3, vol: 1.12, enter: .35, need: .1, notes: c.drone({ lo: 44, bars: 2 }) });
      c.on('drums'); c.track({ name: 'Far thuds', ins: 'kit-epic', space: .8, vol: 1.25, enter: .5, notes: c.drums({ grooves: [{ kick: 'x...............|................' }, { kick: 'x.o.............|................' }, { kick: '................|........x.o.....' }], more: [{ energy: .5, tom2: '................|............x..o' }, { busy: .5, perc: '..........o.....|................' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Glass drops', ins: 'bells', space: .8, pan: -.45, vol: 1.22, enter: .7, notes: c.sparkle({ lo: 78, hi: 95, n: 4, d: 1.5, v: .5 }) });
    },
  });
  SL.style({
    id: 'haunted-music-box', name: 'Haunted music box', group: 'Dark', tip: 'A broken toy waltz in an empty house', bpm: 92, beats: 3, key: 4, keys: [4, 9, 11, 6], scale: 'harmonic', moods: ['phrygian', 'harmonic', 'minor'], start: { mood: .5, energy: .35, busy: .45, bright: .45, space: .75 }, bars: 16,
    chords: { minor: ['1 5/7 1 5', '1 4 5 1', '1 6 4 5', '4 1 2! 5'], phrygian: ['1 2 1 7', '1 4 2 1', '6 2 1 1'] },
    compose: function (c) {
      c.on('lead'); c.track({ role: 'lead', name: 'Broken box', ins: 'music-box', space: .55, pan: .1, vol: 1, notes: c.melody({ lo: 74, hi: 93, cells: ['x-----', 'x---x-', 'x-x-x-', 'x--xx-', 'xx-xx-', 'xxx-xx'], ends: ['x---..', 'x-x-..'], v: .7, gate: 1.1, leap: .45, orn: .1 }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Slow waltz', ins: 'music-box', space: .5, pan: -.2, vol: 1.15, notes: c.comp(c.voice({ lo: 55, hi: 73, n: 3 }), c.byBusy(['b-----', 'b-u-..', 'b-u-u-', 'b-u-uo'], .8), { v: .55, gate: 1 }) });
      c.on('drone'); c.track({ role: 'drone', name: 'Cellar', ins: 'drone-deep', space: .6, vol: 1, enter: .25, notes: c.drone({ lo: 33, bars: 4 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Ghost choir', ins: 'pad-choir', space: .7, vol: .85, tone: .6, enter: .4, need: .1, notes: c.hold(c.voice({ lo: 53, hi: 70, n: 3 }), { tie: 2 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'High strings', ins: 'strings', space: .6, pan: .35, vol: .75, enter: .65, notes: c.line({ lo: 76, hi: 90, text: 'x-----|------', stay: .4, v: .5 }) });
      c.on('drums'); c.track({ name: 'Creaks', ins: 'kit-hand', space: .6, vol: .6, enter: .8, need: .2, notes: c.drums({ grooves: [{ tom2: 'x.........o.|............', perc: '............|....o.......' }, { kick: 'x...........|......o.....' }], crash: false }) });
    },
  });
  SL.style({
    id: 'dungeon', name: 'Deep dungeon', group: 'Dark', tip: 'Heavy steps, low strings and far bells', bpm: 72, key: 2, keys: [2, 7, 0, 9], scale: 'phrygian', moods: ['phrygian', 'harmonic', 'minor', 'dorian'], start: { mood: .15, energy: .45, busy: .4, bright: .4, space: .7 }, bars: 8,
    chords: { phrygian: ['1 1 2 1', '1 7 2 1', '1 4 3 2', '1 6 2 2'], minor: ['1 1 6 5', '1 4 1 5', '1 7 6 6'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Low strings', ins: 'strings', space: .5, tone: .55, vol: 1.2, notes: c.hold(c.voice({ lo: 45, hi: 63, n: 3 }), { v: .66 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Heavy steps', ins: 'bass-synth', tone: .45, space: .25, vol: .85, notes: c.bass({ lo: 28, hi: 42, pats: ['r-------', 'r---..r-', 'r---r-a-', 'r--rr-f-'], v: .8 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Old flute', ins: 'flute', space: .65, pan: .2, vol: 0.5, enter: .15, notes: c.melody({ lo: 62, hi: 79, cells: ['x-----x-', 'x---x---', 'x-xxx---', 'x--xx-x-', 'x-xxxxx-'], ends: ['x-----..', 'xxx---..'], v: .66, gate: .98, orn: .35, leap: .2 }) });
      c.on('bells'); c.track({ role: 'extra', name: 'Far bells', ins: 'bells', space: .75, pan: -.35, vol: .85, notes: c.sparkle({ lo: 69, hi: 86, n: 3, d: 2, grid: 1 }) });
      c.on('drums'); c.track({ name: 'Dungeon drums', ins: 'kit-epic', space: .5, vol: .8, enter: .4, notes: c.drums({ grooves: [{ kick: 'X.........x.....', tom1: '............x...' }, { kick: 'X.....x.........', tom2: '........x....x..' }, { kick: 'X..x............', tom1: '........X.......' }], more: [{ busy: .5, perc: '....o.......o...' }], fills: [{ from: 3, tom1: '............xx..', tom2: '..............xx' }], crash: false }) });
      c.on('choir'); c.track({ role: 'pad', name: 'Monks', ins: 'pad-choir', space: .6, vol: .95, enter: .65, need: .25, notes: c.hold(c.voice({ lo: 55, hi: 70, n: 2 }), {}) });
    },
  });
  SL.style({
    id: 'sci-fi-tension', name: 'Signal lost', group: 'Dark', tip: 'Cold pulses in open space', bpm: 100, key: 6, keys: [6, 1, 11, 4], scale: 'whole', moods: ['phrygian', 'whole', 'dorian', 'lydian'], start: { mood: .4, energy: .5, busy: .5, space: .7 }, bars: 16, each: 8, phrase: 8,
    chords: { major: ['1 2 1 6', '1 4 3 2', '1 3 1 5'], minor: ['1a 2 1 7', '1 3 2 1', '4 1 7 1a'], lydian: ['1a 2 6 5', '1 7 2 1a'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Cold sweep', ins: 'pad-sweep', space: .6, vol: 1.1, notes: c.hold(c.voice({ lo: 50, hi: 69, n: 3 }), {}) });
      c.on('arp'); c.track({ role: 'arp', name: 'Signal', ins: 'pluck', space: .45, pan: .3, vol: 1.05, notes: c.arp(c.voice({ lo: 62, hi: 78, n: 3 }), { rate: c.busy < .3 ? 2 : 4, shape: c.pick(['0...1..2..', '0.3..1.', '01...2...']), restart: false, gate: .6 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Core', ins: 'bass-synth', tone: .5, space: .15, vol: .9, enter: .2, notes: c.bass({ lo: 28, hi: 42, pats: ['r---------------', 'r-..r-..r-..r-..', 'r-r.r-r.r-r.r-o.'], gate: .85 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Beacon', ins: 'lead-soft', space: .7, pan: -.2, vol: .7, enter: .3, notes: c.melody({ lo: 67, hi: 84, cells: ['x-------|--......', '....x---|x-----..', 'x---x---|x-----..', 'x-x---x-|x---x---'], ends: ['x-----..'], v: .65, gate: 1, leap: .45 }) });
      c.on('drums'); c.track({ name: 'Machines', ins: 'kit-glitch', space: .3, vol: .75, enter: .45, notes: c.drums({ grooves: [{ kick: 'x..x......x.....', hat: '..o...o.o...o.o.', perc: '.......x.....x..' }, { kick: 'x.........x..x..', hat: 'o.oo..o.o.oo..o.', snare: '............x...' }], alt: [{ perc: '..x....x.x...x..' }, { kick: 'x.....x..x......' }], more: [{ busy: .6, shaker: 'ooxoooxoooxoooxo' }, { energy: .6, snare: '....x...........' }], fills: [{ from: 3, perc: '............xxxx' }], crash: false }) });
      c.on('extra'); c.track({ role: 'drone', name: 'Hull', ins: 'drone-metal', space: .5, vol: .8, enter: .65, need: .2, notes: c.drone({ lo: 38, bars: 4 }) });
    },
  });

  /* ---- Bright and fun ---- */
  SL.style({
    id: 'happy-island', name: 'Happy island', group: 'Bright and fun', tip: 'Sunny marimba and hand drums', bpm: 112, key: 5, keys: [5, 0, 7, 2], scale: 'major', moods: ['dorian', 'mixolydian', 'major', 'pentatonic'], start: { mood: .65, energy: .55, busy: .55 }, bars: 8,
    chords: { major: ['1 4 5 1', '1 1 4 5', '4 5 1 6', '1 5 4 5'], minor: ['1 4 7 1', '1 7 4 1', '3 7 4 1'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.....x.x.....x.', tom1: '...x..x....x....', shaker: 'xoxoxoxoxoxoxoxo' }, { kick: 'X...x...X...x...', tom1: '..x..x....x..x.x', shaker: 'x.xxx.xxx.xxx.xx' }], alt: { tom2: '..........x..x..' }, more: [{ energy: .5, snare: '....o.......o...' }, { busy: .55, perc: 'x..x..x...x.x...' }], fills: [{ from: 2, tom1: '........xxx.x.x.', tom2: '..............xx' }], crash: false }); c.track({ name: 'Hand drums', ins: 'kit-hand', space: .15, vol: .9, enter: .15, notes: d });
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 88, cells: ['x---..x-x---....', 'x--x--x-x---....', 'x-x-x---..x-x---', 'x--x--x-..x-x-..', 'x--x--x-x-xxx-x-', 'x-xx.xx-x-xx.x..'], ends: ['x--x--x-........', 'x-----..........'], v: .78, gate: .9, leap: .3 }); c.track({ role: 'lead', name: 'Marimba', ins: 'marimba', space: .25, vol: 1.1, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Little guitar', ins: 'guitar', space: .15, pan: -.3, vol: 1, notes: c.comp(c.voice({ lo: 60, hi: 75, n: 3 }), c.byBusy(['..x-..x-..x-..x-', '..x-..xo..x-..xo', 'x-xo.oxox-xo.oxo']), { strum: .015, gate: .7 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-round', tone: .65, vol: .95, notes: c.bass({ lo: 33, hi: 48, pats: ['r-------f-------', 'r-----f-f---....', 'r--r--f-..t-f-a-'], kick: d, gate: .85 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Whistle', ins: 'whistle', space: .4, pan: .35, vol: .75, enter: .5, need: .3, notes: c.answer(lead, { lo: 76, hi: 91 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Sea breeze', ins: 'pad-warm', space: .4, vol: .75, enter: .7, need: .35, notes: c.hold(c.voice({ lo: 55, hi: 72, n: 3 }), { tie: 2 }) });
    },
  });
  SL.style({
    id: 'bouncy-cartoon', name: 'Bouncy cartoon', group: 'Bright and fun', tip: 'Silly, skipping and full of surprises', bpm: 138, key: 0, keys: [0, 5, 7, 10], scale: 'major', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .9, energy: .55, busy: .6, variety: .7, space: .25 }, swing: .45, bars: 8,
    chords: { major: ['1 6 2 5', '1 1 2 5', '1 4 1 5', '3 6 2 5'], minor: ['1 1 4 5', '1 6 4 5', '1 7 4 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 88, cells: ['x...x...', 'x.x.x...', 'x.xxx...', 'xxx.x.x.', '.xxxx.x.', 'xxxxx.xx'], ends: ['x.x.x...', 'xxx.x...'], v: .8, gate: .55, leap: .5, orn: .25 }); c.track({ role: 'lead', name: 'Silly tune', ins: c.pick(['marimba', 'clav', 'whistle']), space: .2, vol: 1, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Oompah', ins: 'pluck', space: .15, pan: -.25, vol: 1.1, notes: c.comp(c.voice({ lo: 55, hi: 72, n: 3 }), c.byBusy(['..x...x.', '..x...x.', '..x..xx.', '..xx..xx'], 1), { gate: .45 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Tuba-like bass', ins: 'bass-upright', tone: .6, vol: 1.05, notes: c.bass({ lo: 31, hi: 46, pats: ['r-..f-..', 'r-..f-.a', 'r-.rf-ta'], gate: .65 }) });
      c.on('drums'); c.track({ name: 'Toy drums', ins: 'kit-brush', space: .12, vol: .75, enter: .3, notes: c.drums({ grooves: [{ kick: 'x.......x.......', snare: '....x.......x...', hat: '..o...o...o...o.' }, { kick: 'x.......x.......', snare: '....x..g..g.x...', ride: 'x...x.o.x...x.o.' }], more: [{ energy: .6, perc: '..............x.' }, { busy: .7, perc: '..x...x...x.....' }], fills: [{ from: 2, perc: '........x.x.....', snare: '............x.x.' }, { from: 3, tom1: '............x.x.', tom2: '..............x.' }] }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Cheeky answer', ins: 'whistle', space: .3, pan: .35, vol: .65, enter: .55, need: .25, notes: c.answer(lead, { lo: 79, hi: 94, gate: .5 }) });
      c.on('bells'); c.track({ role: 'extra', name: 'Toy bells', ins: 'bells', space: .3, pan: -.4, vol: .8, enter: .75, need: .4, notes: c.shadow(lead, { lo: 81, hi: 100, above: true, min: .2 }) });
    },
  });
  SL.style({
    id: 'circus-waltz', name: 'Circus waltz', group: 'Bright and fun', tip: 'A dizzy organ turning in three', bpm: 176, beats: 3, key: 7, keys: [7, 0, 2, 5], scale: 'major', moods: ['harmonic', 'minor', 'major'], start: { mood: .8, energy: .6, busy: .55, space: .35 }, bars: 16,
    chords: { major: ['1 1 5 5', '1 6 2 5', '5 5 1 1', '4 1 2 5'], minor: ['1 1 5 5', '1 4 5 1', '6 1 4 5'] },
    compose: function (c) {
      c.on('chords'); c.track({ role: 'chords', name: 'Oom pah pah', ins: 'organ', space: .2, pan: -.2, vol: .95, notes: c.comp(c.voice({ lo: 57, hi: 73, n: 3 }), c.byBusy(['..x---', '..x-x-', '..x-x-', '..x-xo'], .6), { gate: .55 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low pipes', ins: 'bass-round', tone: .6, vol: .95, notes: c.bass({ lo: 33, hi: 48, pats: ['r-....|f-....', 'r-....|f-....|r-....|f-..a-', 'r-....|f-..f-|r-....|t-..a-'], gate: .8 }) });
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 89, cells: ['x-----', 'x---x-', 'x-x-x-', 'xxx-x-', 'xxxxx-', 'xxxxxx'], ends: ['x---..', 'x-x-x-'], v: .78, gate: .8, leap: .35, orn: .15, arch: 7 }); c.track({ role: 'lead', name: 'Fairground pipe', ins: 'organ', space: .25, pan: .1, vol: 1.1, notes: lead });
      c.on('drums'); c.track({ name: 'Circus drums', ins: 'kit-brush', space: .15, vol: .8, enter: .35, notes: c.drums({ grooves: [{ kick: 'x...........', snare: '....o...o...' }, { kick: 'x...........', hat: '....x...x...', snare: '........o...' }], more: [{ energy: .6, crash: 'o...........|............' }], fills: [{ from: 1, snare: '....x.xxx.xx' }] }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Glockenspiel', ins: 'bells', space: .35, pan: .35, vol: .85, enter: .5, need: .3, notes: c.shadow(lead, { lo: 76, hi: 98, above: true, min: .4 }) });
      c.on('brass'); c.track({ role: 'extra', name: 'Trombones', ins: 'brass', space: .25, pan: -.35, vol: .9, enter: .7, need: .45, notes: c.line({ lo: 52, hi: 66, text: 'x-----|x---x-', v: .7 }) });
    },
  });
  SL.style({
    id: 'cozy-shop', name: 'Cozy shop', group: 'Bright and fun', tip: 'Swinging keys for browsing shelves', bpm: 104, key: 5, keys: [5, 3, 10, 0], scale: 'major', moods: ['dorian', 'mixolydian', 'major', 'lydian'], start: { mood: .65, energy: .4, busy: .5, space: .35 }, swing: .42, bars: 8,
    chords: { major: ['17 67 27 57', '37 67 27 57', '47 37 27 17', '17*.5 67*.5 27*.5 57*.5'], minor: ['17 47 17 57', '27 57 17 17', '17 37 47 57'] },
    compose: function (c) {
      c.on('chords'); c.track({ role: 'chords', name: 'Shop keys', ins: 'soft-keys', space: .25, pan: -.15, vol: 0.8, notes: c.comp(c.voice({ lo: 53, hi: 70, n: 4, rootless: true }), c.byBusy(['x-----..', '.x--..x-', 'x--x--..', '.x.x-.x-']), { v: .64, gate: .8 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Walking bass', ins: 'bass-upright', tone: .65, vol: 1.05, notes: c.busy < .3 ? c.bass({ lo: 31, hi: 46, pats: ['r---f---', 'r---r-a-'] }) : c.walk({ lo: 31, hi: 48 }) });
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 86, cells: ['..x-x---', 'x--xx---', '.xx-x-x-', 'x-xx.xx-', 'xxx-.xxx'], ends: ['x-x---..', '.xx---..'], v: .74, leap: .35, orn: .2, gate: .9 }); c.track({ role: 'lead', name: 'Friendly tune', ins: c.pick(['bells', 'flute', 'piano']), space: .3, pan: .15, vol: 1.15, notes: lead });
      c.on('drums'); c.track({ name: 'Brushes', ins: 'kit-brush', space: .15, vol: .75, enter: .25, notes: c.drums({ grooves: [{ ride: 'x...x.o.x...x.o.', hat: '....x.......x...', kick: 'o.......o.......' }, { ride: 'x...x.o.x...x.o.', snare: '....o.g.....o...', kick: 'o.....o.........' }], more: [{ busy: .6, snare: '......g.......g.' }], fills: [{ from: 3, snare: '............x.o.' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Guitar answers', ins: 'guitar', space: .3, pan: .4, vol: .9, enter: .55, need: .2, notes: c.answer(lead, { lo: 60, hi: 77 }) });
    },
  });
  SL.style({
    id: 'victory', name: 'Victory', group: 'Bright and fun', tip: 'Trumpets and bells after a win', bpm: 128, key: 2, keys: [2, 7, 10, 0], scale: 'major', moods: ['dorian', 'mixolydian', 'major', 'lydian'], start: { mood: .65, energy: .75, busy: .55 }, bars: 4,
    chords: { major: ['1*.5 4*.5 5 6*.5 4*.5 5*.5 1*.5', '4 5 1*.5 5/7*.5 1', '1 4 5*.5 4*.5 1'], minor: ['1 7 4 1', '6 7 1 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 86, cells: ['x-----x-x-------', 'x-x-x---x-------', 'x--xx---x---x---', 'x-xxx-x-x-------', 'xxx-x-x-xxx-x-x-'], ends: ['x---x---x-----..', 'xxx-x---x-----..'], v: .88, leap: .5, arch: 8 }); c.track({ role: 'lead', name: 'Trumpets', ins: 'brass', space: .3, vol: 1.05, notes: lead });
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X...x...X...x...', snare: '....X.......X.xx', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.....x.X.......', snare: '....X..xx.x.X...', ride: 'x...x...x...x...' }], more: [{ energy: .6, crash: 'x...............|................' }], fills: [{ from: 2, snare: '........xxxxX...', kick: '........X...X...' }] }); c.track({ name: 'Drums', ins: 'kit-rock', space: .2, enter: .25, vol: .8, notes: d });
      c.on('chords'); c.track({ role: 'chords', name: 'Horns', ins: 'brass', space: .3, pan: -.3, vol: .9, tone: .7, notes: c.comp(c.voice({ lo: 53, hi: 69, n: 3 }), c.byBusy(['x-------x-------', 'x---x---x-------', 'x-x-x---x-x-x---']), { v: .7, gate: .85 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-synth', tone: .58, vol: .85, notes: c.bass({ lo: 33, hi: 47, pats: ['r-------r-------', 'r---r---r---f---', 'r-r-f-r-r-r-f-a-'], kick: d }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Bells', ins: 'bells', space: .4, pan: .35, vol: .95, enter: .4, need: .2, notes: c.shadow(lead, { lo: 76, hi: 98, above: true }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Harp runs', ins: 'harp', space: .4, pan: .2, vol: 1.1, enter: .6, need: .4, notes: c.arp(c.voice({ lo: 60, hi: 75, n: 3 }), { rate: c.busy < .3 ? 2 : 4, shape: '0123454321012345', restart: false, gate: 1 }) });
    },
  });

  /* ---- Around the world ---- */
  SL.style({
    id: 'japanese-garden', name: 'Japanese garden', group: 'Around the world', tip: 'Koto and breathy flute with plenty of silence', bpm: 68, key: 2, keys: [2, 9, 4, 7], scale: 'hirajoshi', moods: ['hirajoshi', 'minorPentatonic', 'pentatonic'], start: { mood: .2, energy: .35, busy: .45, space: .6 }, bars: 8,
    chords: { minor: ['1 6 5 1', '1 5 6 5', '6 1 3 5', '1 3 6 1'], major: ['1 6 5 1', '1 2 6 5', '6 5 1 1'] },
    compose: function (c) {
      c.on('koto'); c.track({ role: 'arp', name: 'Koto', ins: 'koto', space: .35, pan: -.2, vol: 1.3, notes: c.arp(c.voice({ lo: 50, hi: 69, n: 3 }), { rate: c.busy > .7 ? 4 : 2, shape: c.pick(['01234.3.', '0.123...', '02.31.2.', '0.2.4321']), gate: 1.8, v: .66 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Bamboo flute', ins: 'flute', space: .55, pan: .15, vol: .9, notes: c.melody({ lo: 66, hi: 85, cells: ['x-----..|x---x---', 'x---x-x-|x-----..', '..x-x-x-|x---x-..', 'x-xxx---|..x-x-x-', 'xxx-x---|x-xxx-x-'], ends: ['x-----..', 'x---....'], v: .7, gate: 1, leap: .3, orn: .45 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low koto', ins: 'koto', space: .35, tone: .65, vol: .85, enter: .2, notes: c.bass({ lo: 38, hi: 52, pats: ['r-------', 'r-----f-', 'r---f-o-'], v: .68, gate: 1.1 }) });
      c.on('drums'); c.track({ name: 'Temple drum', ins: 'kit-epic', space: .5, vol: .65, enter: .5, notes: c.drums({ grooves: [{ kick: 'x...............', tom2: '..........o.o...' }, { kick: 'x.......o.......', tom1: '............o.oo' }], more: [{ busy: .4, perc: '....o...........' }, { energy: .5, tom1: '......o.........' }], fills: [{ from: 2, tom1: '........o.o.oooo' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Garden bells', ins: 'bells', space: .65, pan: .4, vol: 1.0, enter: .35, notes: c.sparkle({ lo: 81, hi: 96, n: 3, d: 2, grid: 1 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Mist', ins: 'pad-glass', space: .6, vol: .85, tone: .6, enter: .65, need: .15, notes: c.hold(c.voice({ lo: 57, hi: 72, n: 2 }), { tie: 2 }) });
    },
  });
  SL.style({
    id: 'desert-caravan', name: 'Desert caravan', group: 'Around the world', tip: 'Winding tune over swaying drums', bpm: 94, key: 2, keys: [2, 7, 9, 4], scale: 'harmonic', moods: ['phrygian', 'harmonic', 'dorian'], start: { mood: .5, energy: .5, busy: .55, space: .5 }, bars: 8,
    chords: { minor: ['5 5 6 5', '1 1 4 5', '1 6 5 1', '4 1 5 5'], phrygian: ['1 1 2 1', '1 2 3 2', '1 7 1 2'] },
    compose: function (c) {
      c.on('drone'); c.track({ role: 'drone', name: 'Open strings', ins: 'drone-air', space: .3, vol: .85, notes: c.drone({ lo: 48, steps: [0, 7], bars: 4 }) });
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.....x.x.......', snare: '...x..o....xx.oo', shaker: 'x.o.x.o.x.o.x.o.' }, { kick: 'X.x.....x.......', snare: '...x..x.....x.oo', perc: '..x...x...x...x.' }, { kick: 'X..x....x..x....', snare: '......x..o....xo', shaker: 'xooxooxoxooxooxo' }], alt: { tom1: '..........o.oo..' }, more: [{ energy: .5, clap: '....o.......o...' }], fills: [{ from: 2, snare: '........xoxoxxxx' }, { from: 3, tom1: '............xxx.', tom2: '..............xX' }], crash: false }); c.track({ name: 'Hand drums', ins: 'kit-hand', space: .25, enter: .2, vol: 1, notes: d });
      c.on('lead'); var lead = c.melody({ lo: 64, hi: 82, cells: ['x-----x-x-------', 'x---x-x-x---x---', 'x-xxx---x-x-x---', 'xxx-x-xxx---x---', 'xxxxx-x-xxx-x-x-', 'x-xxxxxxx-x-xxx-'], ends: ['x-------x---....', 'xxxxx-------....'], v: .78, leap: .12, orn: .35, gate: .95 }); c.track({ role: 'lead', name: 'Winding tune', ins: c.pick(['flute', 'guitar', 'lead-soft']), space: .4, pan: .1, vol: 1, notes: lead });
      c.on('bass'); c.track({ role: 'bass', name: 'Low plucks', ins: 'bass-round', tone: .6, vol: .9, notes: c.bass({ lo: 31, hi: 46, pats: ['r-------r-------', 'r-----r-r---....', 'r-..r-r-r-..f-..', 'r-..r.r-o-..f-a-'], kick: d }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Plucked strings', ins: 'koto', space: .3, pan: -.35, vol: 1.05, enter: .4, need: .2, notes: c.arp(c.voice({ lo: 55, hi: 70, n: 3 }), { rate: c.busy < .35 ? 2 : 4, shape: c.pick(['0..1..2.0..1..2.', '0.12.0.1.2.10.1.']), gate: .9 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second voice', ins: 'strings', space: .4, pan: .35, vol: 1, enter: .65, need: .3, notes: c.shadow(lead, { lo: 55, hi: 76 }) });
    },
  });
  SL.style({
    id: 'celtic-dance', name: 'Highland dance', group: 'Around the world', tip: 'A quick jig for flute and harp', bpm: 116, key: 2, keys: [2, 7, 9, 4], scale: 'mixolydian', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .65, energy: .55, busy: .65 }, bars: 8,
    chords: { major: ['1 7 1 5', '1 4 1 7', '1 5 7 4', '6 7 1 1'], minor: ['1 7 1 7', '1 4 7 1', '1 7 3 4', '3 7 1 7'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 88, cells: ['x-----x-----', 'x-xx-xx-----', 'x-xx-xx-xx--', 'xxxx-xxxxx--', 'xxxx-xxxxx-x', 'xxxxxxxxxx-x'], ends: ['x-xx-x x--...', 'xxxx-- x--...'], v: .8, leap: .25, orn: .3, gate: .92 }); c.track({ role: 'lead', name: 'Fiddle and flute', ins: 'flute', space: .3, vol: 1.05, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Guitar', ins: 'guitar', space: .2, pan: -.3, vol: 0.75, notes: c.comp(c.voice({ lo: 52, hi: 70, n: 4 }), c.byBusy(['x-----x-----', 'x--o--x--o--', 'x-ox-ox-ox-o']), { strum: .015, gate: .85 }) });
      c.on('drums'); c.track({ name: 'Frame drum', ins: 'kit-hand', space: .25, vol: .9, enter: .25, notes: c.drums({ grooves: [{ kick: 'X.....x.....', tom1: '..ox.o..ox.o', shaker: 'xooxooxooxoo' }, { kick: 'X..x..X..x..', tom1: '.oo.oo.oo.oo' }], alt: { tom2: '.........x.x' }, more: [{ energy: .6, clap: '...x.....x..' }], fills: [{ from: 2, tom1: '......xxxxxx' }, { from: 2, tom1: '......x.xx.x', kick: '......X..X..' }], crash: false }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-upright', tone: .6, vol: .9, enter: .15, notes: c.bass({ lo: 31, hi: 45, pats: ['r-----r-----', 'r-----f-----', 'r--r--f--a--'] }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Harp', ins: 'harp', space: .35, pan: .35, vol: 1.05, enter: .45, need: .2, notes: c.arp(c.voice({ lo: 62, hi: 77, n: 3 }), { rate: 3, shape: c.pick(['012321', '0.120.', '021021']), gate: 1.1, accent: 3 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second fiddle', ins: 'strings', space: .3, pan: -.15, vol: 1, enter: .7, need: .35, notes: c.shadow(lead, { lo: 60, hi: 84, min: .3 }) });
    },
  });
  SL.style({
    id: 'latin-groove', name: 'Plaza night', group: 'Around the world', tip: 'Syncopated piano, congas and bright brass', bpm: 98, key: 9, keys: [9, 2, 7, 0], scale: 'harmonic', moods: ['harmonic', 'minor', 'dorian', 'major'], start: { mood: .15, energy: .65, busy: .6, space: .35 }, bars: 8,
    chords: { minor: ['1 4 5 1', '1 1 5 5', '4 1 5 1', '1 6 5 5'], major: ['1 4 5 4', '1 6 2 5', '4 5 1 1'] },
    compose: function (c) {
      c.on('drums'); c.track({ name: 'Congas', ins: 'kit-hand', space: .2, enter: .15, vol: 1, notes: c.drums({ grooves: [{ kick: 'x...............', tom1: '......x.......xx', snare: '....x.......x...', perc: 'x..x..x...x.x...', shaker: 'x.oxx.oxx.oxx.ox' }, { tom2: '......x.......x.', tom1: 'o.o.x.o.o.o.x.xx', perc: '..x.x...x..x..x.', shaker: 'xoxoxoxoxoxoxoxo' }], more: [{ energy: .6, clap: '....o.......o...' }], fills: [{ from: 2, tom1: '........xx.xx...', tom2: '..............xx' }, { from: 3, snare: '............xxxx' }], crash: false }) });
      c.on('chords'); var V = c.voice({ lo: 60, hi: 77, n: 3 }), sh = c.pick(['0.12.12.0.12.1.2', '02.12.0.12.10.2.', '0.21.20.2.12.1.0']); c.track({ role: 'arp', name: 'Rolling piano', ins: 'piano', space: .2, pan: -.15, vol: 1.5, notes: c.arp(V, { rate: 4, shape: c.busy < .3 ? '0..2..1.0...2...' : sh, gate: .85, v: .76 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-upright', tone: .7, vol: 1.1, notes: c.bass({ lo: 29, hi: 45, pats: ['r-----f-....r---', 'r-....f-----o---', 'r--r--f-....o-a-'], gate: .88 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Trumpet', ins: 'brass', space: .3, pan: .15, vol: .85, enter: .3, notes: c.melody({ lo: 65, hi: 83, cells: ['x-----x---......', '..x--x--x---....', 'x--x--x---x-x---', '..x-x-x--x--x-..', 'x-xx-xx-..xx-xx-'], ends: ['x--x--x-........', 'x-----x-........'], v: .8, leap: .35, gate: .85 }) });
      c.on('guitar'); c.track({ role: 'chords', name: 'Guitar', ins: 'guitar', space: .2, pan: .4, vol: .85, enter: .4, need: .3, notes: c.comp(c.voice({ lo: 55, hi: 71, n: 3 }), c.byBusy(['..x...x...x...x.', '..xx..xx..xx..xx', 'x.xxo.xxx.xxo.xx']), { gate: .5, strum: .012 }) });
      c.on('brass'); c.track({ role: 'extra', name: 'Horn section', ins: 'brass', space: .3, pan: -.35, vol: .85, enter: .7, need: .5, notes: c.comp(c.voice({ lo: 58, hi: 75, n: 3 }), c.pick(['................|..........x-x-..', 'x--x............|................', '......x-..x-....|................']), { v: .82 }) });
    },
  });
  SL.style({
    id: 'medieval-tavern', name: 'Medieval tavern', group: 'Around the world', tip: 'Stomping boots and a merry whistle', bpm: 126, key: 7, keys: [7, 2, 9, 0], scale: 'dorian', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .4, energy: .6, busy: .6, space: .4 }, bars: 8,
    chords: { minor: ['1 1 7 7', '1 7 4 1', '1p 4p 7p 1p', '3 7 1 1'], major: ['1 1 7 7', '1 4 7 1', '1 5 4 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 86, cells: ['x---x---', 'x-x-x---', 'x--xx-x-', 'x-xxx-x-', 'xxx-xxx-', 'xxxxx-xx'], ends: ['x-x-x---', 'xxx-x-..'], v: .8, leap: .2, orn: .3, gate: .85 }); c.track({ role: 'lead', name: 'Tin whistle', ins: 'whistle', space: .3, pan: .1, vol: .9, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Lute', ins: 'guitar', space: .2, pan: -.3, vol: 1.15, notes: c.comp(c.voice({ lo: 55, hi: 71, n: 3 }), c.byBusy(['x---u---', 'b-u-b-u-', 'b-uub-uu']), { strum: .02, gate: .8 }) });
      c.on('drone'); c.track({ role: 'drone', name: 'Bagpipe drone', ins: 'organ', space: .25, tone: .5, vol: .6, notes: c.drone({ lo: 43, steps: [0, 7], bars: 2 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-upright', tone: .55, vol: .9, enter: .25, notes: c.bass({ lo: 31, hi: 46, pats: ['r---r---', 'r---f---', 'r-r-f-a-'], gate: .7 }) });
      c.on('drums'); c.track({ name: 'Boots and claps', ins: 'kit-hand', space: .25, vol: .95, enter: .3, notes: c.drums({ grooves: [{ kick: 'X.......X.......', clap: '....x.......x...', perc: 'x.xxx.xxx.xxx.xx' }, { kick: 'X.....x.X.......', clap: '....x.......x.x.', perc: 'x...x...x...x...' }], more: [{ busy: .5, shaker: 'x.o.x.o.x.o.x.o.' }, { energy: .65, tom1: '......x..x....x.' }], fills: [{ from: 2, clap: '........x.x.xxx.' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Fiddle', ins: 'strings', space: .3, pan: .35, vol: 1.1, enter: .6, need: .3, notes: c.shadow(lead, { lo: 57, hi: 82, v: .85 }) });
    },
  });

  /* ---- Classic ---- */
  SL.style({
    id: 'waltz', name: 'Ballroom waltz', group: 'Classic', tip: 'Strings and piano turning in three', bpm: 158, beats: 3, key: 3, keys: [3, 10, 5, 8], scale: 'major', moods: ['harmonic', 'minor', 'major'], start: { mood: .8, energy: .5, busy: .45, space: .55 }, bars: 16,
    chords: { major: ['1 1 2 5', '1 5/7 6 4', '4 5 1 6', '1 1/3 4 5'], minor: ['1 5/7 1 4', '1 1 4 5', '6 4 5 1', '4 1 5 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 88, cells: ['x-----|x-----', 'x---x-|x-----', 'x---x-|x---x-', 'x-x-x-|x---x-', 'x-xxx-|x-x-x-'], ends: ['x-----', 'x---..'], v: .74, gate: .98, leap: .4, arch: 8 }); c.track({ role: 'lead', name: 'Violins', ins: 'strings', space: .35, pan: .15, vol: 1.1, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Piano', ins: 'piano', space: .25, pan: -.2, vol: 1.15, notes: c.comp(c.voice({ lo: 55, hi: 72, n: 3 }), c.byBusy(['..x---', '..x-x-', '..x-x-'], .6), { gate: .75, v: .6 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low piano', ins: 'piano', space: .2, vol: .85, notes: c.bass({ lo: 34, hi: 50, pats: ['r-----', 'r-----|f-----', 'r-----|f---a-'], v: .7 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Cellos', ins: 'strings', space: .35, pan: -.35, vol: 1.1, enter: .35, need: .2, notes: c.line({ lo: 50, hi: 64, text: 'x-----|x---x-', v: .62 }) });
      c.on('harp'); c.track({ role: 'arp', name: 'Harp', ins: 'harp', space: .4, pan: .4, vol: 1.05, enter: .55, need: .3, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 3 }), { rate: 2, shape: '012345', gate: 1.2, accent: 6 }) });
      c.on('drums'); c.track({ name: 'Triangle and drum', ins: 'kit-epic', space: .3, vol: .5, enter: .75, need: .45, notes: c.drums({ grooves: [{ kick: 'x...........', perc: '....o...o...' }], more: [{ energy: .6, crash: 'o...........|............|............|............' }], fills: [{ from: 1, snare: '....o.oooooo' }] }) });
    },
  });
  SL.style({
    id: 'baroque-harpsichord', name: 'Palace harpsichord', group: 'Classic', tip: 'Neat running notes that chase each other', bpm: 90, key: 7, keys: [7, 2, 0, 5], scale: 'major', moods: ['harmonic', 'minor', 'major'], start: { mood: .8, energy: .45, busy: .65, space: .35 }, bars: 8, each: 2,
    chords: { major: ['1 5/7 6 3 4 1/3 5 1', '1 4 7! 3 6 2 5 1', '1 5 1 4 2 5/7 1 5'], minor: ['1 4 7 3 6 4 5 1', '1 5/7 1 4 1/3 4 5 5', '1 6 4 5 1/3 4 5 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 88, cells: ['x---x---x---x---', 'x---x-x-x---x-x-', 'x-x-x-x-x---x-x-', 'x-xxx-x-x-xxx-x-', 'xxxxx-x-xxxxx-x-', 'xxxxxxxxxxxxx-x-'], ends: ['x-x-x---x-----..', 'xxxxx---x-----..'], v: .76, gate: .85, leap: .22, orn: .25 }); c.track({ role: 'lead', name: 'Right hand', ins: 'harpsichord', space: .25, pan: .15, vol: 1.05, notes: lead });
      c.on('bass'); c.track({ role: 'bass', name: 'Left hand', ins: 'harpsichord', space: .2, pan: -.2, vol: .95, notes: c.busy < .3 ? c.bass({ lo: 38, hi: 55, pats: ['r-------r-------'] }) : c.busy > .7 ? c.bass({ lo: 38, hi: 55, pats: ['r-t-f-t-r-t-f-a-', 'r-o-f-t-r-o-f-a-'] }) : c.walk({ lo: 38, hi: 57 }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Filled chords', ins: 'harpsichord', space: .25, vol: .9, enter: .25, notes: c.comp(c.voice({ lo: 55, hi: 69, n: 3 }), c.byBusy(['x-------x-------', '....x-......x-..', '..x-..x-..x-..x-']), { strum: .02, gate: .8, v: .6 }) });
      c.on('strings'); c.track({ role: 'pad', name: 'Strings', ins: 'strings', space: .4, vol: .95, enter: .45, need: .2, notes: c.hold(c.voice({ lo: 57, hi: 74, n: 3 }), { tie: 1 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second voice', ins: 'flute', space: .35, pan: .35, vol: .95, enter: .6, need: .3, notes: c.line({ lo: 64, hi: 79, text: c.byBusy(['x-------x-------', '..x---x---x---x-', '..x-x-x---x-x-x-']), v: .62, stay: .1 }) });
    },
  });
  SL.style({
    id: 'chorale', name: 'Evening choir', group: 'Classic', tip: 'Four voices moving as one', bpm: 74, key: 5, keys: [5, 7, 2, 3], scale: 'major', moods: ['harmonic', 'minor', 'dorian', 'major'], start: { mood: .85, energy: .35, busy: .45, space: .75 }, bars: 8, each: 2,
    chords: { major: ['1 5/7 6 1/3 4 2 5s 5', '1 4 1/3 4 5 6 2 5', '6 3 4 1 2 1/3 4 5'], minor: ['1 5/7 1 4 6 4 5s 5', '1 7 6 1/3 4 1 5 5', '1 4 7 3 6 2 5 1'] },
    compose: function (c) {
      c.on('chords'); var V = c.voice({ lo: 53, hi: 69, n: 2 }); c.track({ role: 'pad', name: 'Alto and tenor', ins: 'pad-choir', space: .55, vol: .95, notes: c.hold(V, { v: .68, gate: .97 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Soprano', ins: 'pad-choir', space: .55, pan: .15, vol: .9, notes: c.melody({ lo: 67, hi: 81, cells: ['x-------', 'x---x---', 'x---x---', 'x---x-x-', 'x-x-x-x-'], ends: ['x---x---', 'x-x-x---'], v: .74, gate: .98, leap: .08, arch: 5 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass voices', ins: 'pad-choir', space: .5, pan: -.15, vol: .95, notes: c.busy > .7 ? c.walk({ lo: 38, hi: 55, gate: .97, v: .72 }) : c.bass({ lo: 38, hi: 55, pats: ['r---r---'], v: .72, gate: .98 }) });
      c.on('organ'); c.track({ role: 'pad', name: 'Organ', ins: 'organ', space: .5, tone: .7, vol: 1.05, enter: .4, need: .15, notes: c.hold(c.voice({ lo: 55, hi: 74, n: 4 }), { tie: 1, v: .55 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Bells', ins: 'bells', space: .6, pan: .35, vol: 1.1, enter: .7, notes: c.sparkle({ lo: 72, hi: 89, n: 4, d: 2, grid: 1 }) });
    },
  });
  SL.style({
    id: 'minimal-piano', name: 'Patterns', group: 'Classic', tip: 'Small piano loops that slip past each other', bpm: 118, key: 9, keys: [9, 4, 2, 11], scale: 'dorian', moods: ['minor', 'dorian', 'major', 'lydian'], start: { mood: .4, energy: .45, busy: .55, variety: .4 }, bars: 16, each: 8, phrase: 8,
    chords: { minor: ['1a 7a 4 1a', '1a 3a 7 4', '4 1a 5 7a'], major: ['1a 6 4a 5', '4a 1 5 6', '1a 2 6 5'] },
    compose: function (c) {
      c.on('arp'); c.track({ role: 'arp', name: 'Pattern one', ins: 'piano', space: .3, pan: -.3, vol: 1.3, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 4 }), { rate: c.busy < .25 ? 1 : 2, shape: c.pick(['01213', '02132', '01323']), restart: false, gate: 1, v: .64, accent: 5 }) });
      c.on('arp2'); c.track({ role: 'arp', name: 'Pattern two', ins: 'piano', space: .3, pan: .3, vol: 1.25, enter: .2, notes: c.arp(c.voice({ lo: 64, hi: 80, n: 3 }), { rate: 2, shape: c.pick(['0.2', '01.2.1.', '2.0', '0..1.2.']), restart: false, gate: 1, v: .6 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low notes', ins: 'piano', space: .25, vol: .85, notes: c.bass({ lo: 33, hi: 48, pats: ['r-------|........', 'r-------', 'r-----f-', 'r--r--f-'], v: .66, gate: 1 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Slow tune', ins: c.pick(['strings', 'flute']), space: .45, vol: .85, enter: .35, need: .1, notes: c.melody({ lo: 69, hi: 86, cells: ['x-------|--------', 'x-------|x-------', 'x-----x-|x-------', 'x---x---|x-----x-'], ends: ['x-------', 'x---x---'], v: .62, gate: 1, leap: .25 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Marimba pulse', ins: 'marimba', space: .25, pan: .1, vol: .95, enter: .6, need: .25, notes: c.comp(c.voice({ lo: 55, hi: 70, n: 2 }), c.byBusy(['x-x-x-x-', 'xxxxxxxx', 'x-xxx-xxx-xxx-xx']), { gate: .6, v: .55 }) });
    },
  });
  SL.style({
    id: 'string-dance', name: 'String dance', group: 'Classic', tip: 'A quick, light piece for four strings', bpm: 132, key: 2, keys: [2, 7, 9, 0], scale: 'major', moods: ['harmonic', 'minor', 'mixolydian', 'major'], start: { mood: .85, energy: .55, busy: .55, space: .45 }, bars: 8,
    chords: { major: ['1 1 5 1', '1 4 5 1', '6 2 5 1', '1 2 5/7 1'], minor: ['1 5 1 5', '1 4 5 6', '4 1 5 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 90, cells: ['x---x---', 'x-x-x---', 'x--xx-x-', 'x-xxx-x-', 'xxxxx-x-', 'xxxxxxxx'], ends: ['x-x-x-..', 'xxx-x-..'], v: .8, gate: .75, leap: .3, orn: .12, arch: 7 }); c.track({ role: 'lead', name: 'First violin', ins: 'strings', space: .25, pan: .3, vol: 1.05, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Viola', ins: 'strings', space: .25, pan: -.1, vol: 1.15, notes: c.comp(c.voice({ lo: 55, hi: 71, n: 2 }), c.byBusy(['x---x---', '.x.x.x.x', 'xxxxxxxx']), { gate: .6, v: .6 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Cello', ins: 'strings', space: .2, pan: -.35, vol: 0.75, notes: c.bass({ lo: 38, hi: 53, pats: ['r---....', 'r---r---', 'r-r-f-a-', 'r-t-f-a-'], gate: .75 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second violin', ins: 'strings', space: .25, pan: .05, vol: 1.1, enter: .3, need: .2, notes: c.shadow(lead, { lo: 60, hi: 84, v: .8 }) });
      c.on('keys'); c.track({ role: 'arp', name: 'Harpsichord', ins: 'harpsichord', space: .25, pan: .15, vol: .95, enter: .5, need: .3, notes: c.arp(c.voice({ lo: 57, hi: 72, n: 3 }), { rate: 2, shape: '02120212', gate: .8 }) });
      c.on('drums'); c.track({ name: 'Kettledrums', ins: 'kit-epic', space: .35, vol: .55, enter: .75, need: .45, notes: c.drums({ grooves: [{ tom2: 'x.......x.......' }, { tom2: 'x...........x.x.' }], fills: [{ from: 2, tom2: '........x.xxxxxx' }] }) });
    },
  });
});
