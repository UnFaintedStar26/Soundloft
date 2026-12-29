/* Calm, electronic, retro game and beat styles. How to read a style: see the top of compose.js.
   moods lists scales from dark to bright, start holds the slider positions the style likes best. */
Soundloft.define('music/styles-1', function (SL) {
  /* ---- Calm ---- */
  SL.style({
    id: 'calm-air', name: 'Calm air', group: 'Calm', tip: 'Slow warm chords with a few soft bells', bpm: 66, key: 2, keys: [2, 0, 5, 7], scale: 'major', moods: ['minor', 'dorian', 'major', 'lydian'], start: { mood: .6, energy: .3, busy: .35, space: .65 }, bars: 8, phrase: 8, each: 8,
    chords: { major: ['6 4 1 5s', '1a 5/7 6 4a', '4a 1/3 2 5s', '1a 3 4a 5s'], minor: ['1a 4 6 5', '6 3 4 1a', '1a 6 3 7s', '4 1a 6 7s'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Warm pad', ins: 'pad-warm', space: .45, tone: .72, vol: 1.15, notes: c.hold(c.voice({ lo: 50, hi: 70, n: 4 }), { tie: 4, v: .72 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Melody', ins: 'soft-keys', space: .5, vol: .85, notes: c.melody({ lo: 67, hi: 84, cells: ['x---x---|x-------', 'x---..x-|x---x---', 'x-x-x---|..x-x---', 'x-x-x-x-|x---x-x-'], ends: ['x-----..', 'x-x---..'], v: .62, gate: 1, leap: .3 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Bells', ins: 'bells', space: .6, pan: .35, vol: .7, notes: c.sparkle({ lo: 79, hi: 93, n: 4, d: 2, grid: 1 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low notes', ins: 'bass-round', space: .1, tone: .6, vol: .7, enter: .35, notes: c.bass({ lo: 33, hi: 48, pats: ['r---', 'r-f-'], v: .6, gate: 1 }) });
      c.on('air'); c.track({ role: 'drone', name: 'Air', ins: 'drone-air', space: .5, vol: .7, enter: .6, need: .15, notes: c.drone({ lo: 50, steps: [0, 7], bars: 4 }) });
    },
  });
  SL.style({
    id: 'ethereal-pads', name: 'Ethereal pads', group: 'Calm', tip: 'Glass and choir floating over a slow harp', bpm: 74, key: 4, keys: [4, 9, 2], scale: 'lydian', moods: ['dorian', 'major', 'lydian'], start: { mood: .8, energy: .35, busy: .4, space: .75 }, bars: 8, each: 4,
    chords: { major: ['1a 2/1 6 5', '1 5/7 6a 2', '6a 5 1a 2', '1a 3 6 2'], minor: ['1a 4/1 7 1t', '1a 7 4 4s', '3 4 1a 7'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Glass', ins: 'pad-glass', space: .55, tone: .75, pan: -.2, vol: 1, notes: c.hold(c.voice({ lo: 55, hi: 74, n: 4 }), { tie: 2, v: .7 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Harp', ins: 'harp', space: .5, pan: .25, vol: 1.31, notes: c.arp(c.voice({ lo: 57, hi: 72, n: 3 }), { rate: c.busy > .65 ? 4 : c.busy < .2 ? 1 : 2, shape: c.pick(['01234543', '02134231', '0123543.']), gate: 1.6, v: .6, accent: 8 }) });
      c.on('choir'); c.track({ role: 'lead', name: 'Choir line', ins: 'pad-choir', space: .6, vol: 1.06, enter: .3, notes: c.line({ lo: 69, hi: 83, text: c.byBusy(['x-------', 'x-----x-', 'x---x-x-']), v: .62, gate: 1 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low notes', ins: 'bass-round', tone: .55, space: .1, vol: 0.9, enter: .5, notes: c.bass({ lo: 33, hi: 47, pats: ['r---', 'r--f'], v: .6, gate: 1 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Sparkle', ins: 'music-box', space: .6, pan: -.4, vol: 1.19, enter: .6, need: .25, notes: c.sparkle({ lo: 81, hi: 95, n: 7, d: 1 }) });
    },
  });
  SL.style({
    id: 'underwater', name: 'Underwater drift', group: 'Calm', tip: 'Deep, muffled and slowly swaying', bpm: 58, key: 9, keys: [9, 4, 11], scale: 'dorian', moods: ['minor', 'dorian', 'mixolydian', 'lydian'], start: { mood: .4, energy: .3, busy: .4, bright: .3, space: .8 }, bars: 8, each: 4,
    chords: { major: ['1a*2 7*2', '1a*2 5*2', '4a 1a 7 1t'], minor: ['1a*2 4*2', '1a 7 4*2', '3 7 1a*2', '1a*2 7 5'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Swell', ins: 'pad-sweep', space: .55, tone: .6, vol: 1.19, notes: c.hold(c.voice({ lo: 45, hi: 65, n: 4 }), { tie: 4 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Bubbles', ins: 'kalimba', space: .6, pan: .3, vol: 1.5, tone: .7, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 3 }), { rate: c.busy > .7 ? 4 : 2, shape: c.pick(['0.12.0.3', '0..2.13.', '02.1.3.2', '0.2.31..']), gate: 1.8, v: .58, accent: 8 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Song', ins: 'flute', space: .7, vol: 0.75, tone: .65, enter: .3, notes: c.melody({ lo: 62, hi: 79, cells: ['..x---x-|x-------', 'x-----x-|x---....', '..x-x-x-|x-----x-'], ends: ['x-----..'], v: .55, gate: 1, leap: .15 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Deep', ins: 'bass-round', space: .2, tone: .45, vol: 1.06, enter: .15, notes: c.bass({ lo: 28, hi: 42, pats: ['r-------', 'r-----f-', 'r---..r-'], v: .65, gate: 1 }) });
      c.on('extra'); c.track({ role: 'drone', name: 'Current', ins: 'drone-deep', space: .5, vol: 1.17, enter: .6, need: .2, notes: c.drone({ lo: 33, bars: 4 }) });
    },
  });
  SL.style({
    id: 'sleepy-music-box', name: 'Sleepy music box', group: 'Calm', tip: 'A tiny lullaby in three', bpm: 80, beats: 3, key: 5, keys: [5, 0, 7, 10], scale: 'major', moods: ['minor', 'dorian', 'major'], start: { mood: .8, energy: .3, busy: .4 }, bars: 8,
    chords: { major: ['1 5/7 6 4', '1 4 1/3 5', '1 6 2 5', '4 1/3 2 5'], minor: ['1 7 6 5', '1 4 7 3', '6 3 4 1'] },
    compose: function (c) {
      c.on('lead'); c.track({ role: 'lead', name: 'Music box', ins: 'music-box', space: .4, vol: 1.1, notes: c.melody({ lo: 74, hi: 91, cells: ['x---x-', 'x-x-x-', 'x--xx-', 'x-xxx-', 'xxx-xx'], ends: ['x-----', 'x-x-..', 'x---..'], v: .7, gate: 1.1, leap: .25 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Low comb', ins: 'music-box', space: .4, pan: -.2, vol: 1.1, notes: c.arp(c.voice({ lo: 55, hi: 72, n: 3 }), { rate: c.busy > .55 ? 2 : 1, shape: c.busy > .55 ? c.pick(['012321', '021212', '012012']) : c.pick(['012', '021']), gate: 1.3, v: .55, accent: 6 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Blanket', ins: 'pad-warm', space: .5, tone: .6, enter: .3, vol: 0.88, notes: c.hold(c.voice({ lo: 48, hi: 65, n: 3 }), { tie: 2 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low notes', ins: 'bass-round', tone: .55, enter: .5, vol: 0.68, notes: c.bass({ lo: 36, hi: 50, pats: ['r--', 'r-f'], v: .55 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second voice', ins: 'bells', space: .5, pan: .35, vol: 1.08, enter: .65, need: .25, notes: c.sparkle({ lo: 79, hi: 91, n: 4, d: 1.5, grid: 1 }) });
    },
  });
  SL.style({
    id: 'gentle-piano', name: 'Gentle piano', group: 'Calm', tip: 'A tender piano tune over rolling chords', bpm: 72, key: 0, keys: [0, 7, 5, 2], scale: 'major', moods: ['harmonic', 'minor', 'major', 'lydian'], start: { mood: .6, energy: .4, busy: .45 }, bars: 8,
    chords: { major: ['1 5/7 6 3 4 1/3 2 5', '6 4 1 5', '1 6 4 5s', '4 5/4 3 6'], minor: ['1 6 3 7', '1 5/7 6 4', '1 4 7 3', '6 7 1 5'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 86, cells: ['x---x---', 'x-----x-', 'x---x-x-', 'x-x-x---', '..x-x-x-', 'x-xxx-x-'], ends: ['x-----..', 'x-x---..', 'xxx---..'], v: .74, gate: 1, leap: .3, arch: 6 });
      c.track({ role: 'lead', name: 'Right hand', ins: 'piano', space: .3, pan: .1, vol: 1, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Left hand', ins: 'piano', space: .3, pan: -.15, vol: 1, notes: c.arp(c.voice({ lo: 45, hi: 62, n: 3 }), { rate: c.busy > .75 ? 4 : c.busy < .2 ? 1 : 2, shape: c.pick(['01212121', '01232123', '01201212', '0212.212']), gate: 1.1, v: .55, accent: 8 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low piano', ins: 'piano', space: .2, vol: .6, notes: c.bass({ lo: 31, hi: 45, pats: ['r-------', 'r-----f-'], v: .58, gate: 1 }) });
      c.on('strings'); c.track({ role: 'pad', name: 'Strings', ins: 'strings', space: .45, tone: .65, enter: .35, need: .15, vol: .85, notes: c.hold(c.voice({ lo: 55, hi: 74, n: 3 }), { tie: 2, v: .6 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Cello line', ins: 'strings', space: .4, pan: -.35, enter: .65, need: .3, vol: 1, notes: c.line({ lo: 48, hi: 62, text: 'x---x---', v: .62, gate: 1 }) });
    },
  });
  SL.style({
    id: 'morning-guitar', name: 'Morning guitar', group: 'Calm', tip: 'Picked guitar, a whistle and light brushes', bpm: 96, key: 7, keys: [7, 2, 9, 4], scale: 'major', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .85, energy: .4, busy: .5 }, bars: 8,
    chords: { major: ['1 4a 1 5s', '1 5 4a 4', '1 6 4a 5', '4a 1 5 6'], minor: ['1 7 4 1', '1 3 7 4', '6 7 1t 1'] },
    compose: function (c) {
      c.on('chords'); var V = c.voice({ lo: 52, hi: 69, n: 4 }), arp = c.busy > .3; c.track({ role: 'chords', name: 'Guitar', ins: 'guitar', space: .2, pan: -.2, vol: 1.15, notes: arp ? c.arp(V, { rate: 2, shape: c.pick(['02132312', '01323123', '03213231']), gate: 1.8, v: .68 }) : c.comp(V, 'x---x-x-', { strum: .03, v: .6 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Whistle', ins: 'whistle', space: .35, pan: .15, vol: .8, notes: c.melody({ lo: 69, hi: 86, cells: ['x---x-x-', 'x-x-x---', '..xxx-x-', 'x--xx-x-', 'x-xxx-xx'], ends: ['x-----..', 'x-x---..'], v: .7, orn: .1 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-upright', vol: .85, enter: .2, notes: c.bass({ lo: 31, hi: 45, pats: ['r-------', 'r---f---', 'r--rf---', 'r--rf-a-'], v: .75 }) });
      c.on('drums'); c.track({ name: 'Brushes', ins: 'kit-brush', space: .15, vol: .7, enter: .4, notes: c.drums({ grooves: [{ kick: 'x.......x.o.....', snare: '....o.......o...', hat: 'o.o.x.o.o.o.x.o.' }, { kick: 'x.....o.x.......', snare: '....o..g....o...', shaker: 'x.o.x.o.x.o.x.o.' }], more: [{ energy: .6, perc: '......x.......x.' }, { busy: .7, shaker: 'xooxxooxxooxxoox' }], fills: [{ snare: '........o.oog.xx' }], crash: false }) });
      c.on('extra'); c.track({ role: 'pad', name: 'Soft strings', ins: 'strings', space: .4, enter: .6, need: .3, vol: .75, tone: .65, notes: c.hold(c.voice({ lo: 60, hi: 77, n: 3 }), { tie: 2, v: .55 }) });
    },
  });
  SL.style({
    id: 'slow-strings', name: 'Slow strings', group: 'Calm', tip: 'A small string group breathing together', bpm: 60, key: 7, keys: [7, 2, 0], scale: 'minor', moods: ['harmonic', 'minor', 'dorian', 'major'], start: { mood: .35, energy: .4, busy: .35 }, bars: 8,
    chords: { minor: ['1 6 4 5s', '1 5/7 6 3', '4 1/3 7 3', '1 3/7 6 5'], major: ['1 3 4 1/3', '6 3 4 5s', '1 5/7 6 5'] },
    compose: function (c) {
      c.on('pad'); c.track({ role: 'pad', name: 'Middle strings', ins: 'strings', space: .4, tone: .72, vol: 1.1, notes: c.hold(c.voice({ lo: 52, hi: 69, n: 3 }), { tie: 2, v: .62 }) });
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 84, cells: ['x-------', 'x-----x-', 'x---x---', 'x---x-x-', 'x-x-x-x-'], ends: ['x-------', 'x---x---', 'x-x-x---'], v: .7, gate: 1, leap: .3, arch: 7 }); c.track({ role: 'lead', name: 'Violin', ins: 'strings', space: .4, pan: .25, vol: .95, notes: lead });
      c.on('bass'); c.track({ role: 'bass', name: 'Cello', ins: 'strings', space: .3, pan: -.25, vol: .8, tone: .7, notes: c.bass({ lo: 36, hi: 50, pats: ['r-------', 'r---t---', 'r---t-a-'], v: .68, gate: 1 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second violin', ins: 'strings', space: .4, pan: -.1, vol: 1, enter: .45, need: .25, notes: c.shadow(lead, { lo: 57, hi: 79 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Harp', ins: 'harp', space: .45, pan: .35, vol: 1.1, enter: .7, notes: c.arp(c.voice({ lo: 55, hi: 72, n: 3 }), { rate: 2, shape: '0123432.', gate: 1.4 }) });
    },
  });

  /* ---- Electronic ---- */
  SL.style({
    id: 'synthwave', name: 'Night drive', group: 'Electronic', tip: 'Pulsing bass, wide pads and a big snare', bpm: 104, key: 9, keys: [9, 6, 4, 11], scale: 'minor', moods: ['phrygian', 'minor', 'dorian', 'major'], start: { mood: .35, energy: .6, busy: .5, space: .6 }, bars: 8,
    chords: { minor: ['1 6 3 7', '6 7 1 1', '1 3 7 4', '4 6 1 7'], major: ['4 5 6 1', '1 5 6 4', '6 4 1 5'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.......x.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.....x.x.......', snare: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo' }, { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.' }], alt: { kick: 'X.......x.x.....' }, more: [{ energy: .55, clap: '....x.......x...' }, { busy: .7, hat: 'xoxxxoxoxoxxxoxo' }, { energy: .8, open: '..............x.' }], fills: [{ from: 2, tom1: '........xx......', tom2: '..........xxXX..', snare: '..............XX' }, { from: 3, snare: '............XxXX', keep: ['kick'] }] });
      c.track({ name: 'Drums', ins: 'kit-deep', space: .22, enter: .3, vol: .95, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Pulse bass', ins: 'bass-synth', space: .05, tone: .62, vol: .9, notes: c.bass({ lo: 33, hi: 46, pats: ['r-r-r-r-r-r-r-r-', '..r-r-r-..r-r-r-', 'r-rrr-rrr-rrr-rr', 'rrorrrorrrorrror'], kick: d, gate: .8 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Wide pad', ins: 'pad-warm', space: .4, tone: .75, vol: 1.1, notes: c.hold(c.voice({ lo: 52, hi: 71, n: 4 }), { v: .68, gate: .98 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Lead', ins: 'lead-saw', space: .4, vol: .72, tone: .72, enter: .45, notes: c.melody({ lo: 67, hi: 84, cells: ['x-----x-x-------', 'x---x---x-----x-', 'x--x--x-x---....', 'x-x---x-x--x--x-', 'x-x-x-xxx--x--x-'], ends: ['x-----------....', 'x--x--x-----....'], v: .75, leap: .3, arch: 6 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Sparkling run', ins: 'pluck', space: .35, pan: .35, vol: 1, enter: .15, need: .25, notes: c.arp(c.voice({ lo: 64, hi: 79, n: 3 }), { rate: c.busy < .3 ? 2 : 4, shape: c.pick(['01230123', '02120313', '01321032']), v: .6, gate: .7 }) });
    },
  });
  SL.style({
    id: 'house', name: 'House party', group: 'Electronic', tip: 'Four on the floor with bouncing keys', bpm: 123, key: 5, keys: [5, 0, 7, 9], scale: 'dorian', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .4, energy: .6, busy: .5 }, swing: .08, bars: 8,
    chords: { minor: ['17 47 17 57', '17 37 47 47', '67 77 17 17', '27 57 17 17'], major: ['47 57 37 67', '17 67 27 57', '47 17 47 57'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'X...X...X...X...', clap: '....x.......x...', open: '..x...x...x...x.' }, { kick: 'X...X...X...X..g', clap: '....x.......x...', hat: '..x...x...x...x.', shaker: 'oxoooxoooxoooxoo' }, { kick: 'X...X...X..gX...', snare: '....x.......x..g', open: '..x...x...x...x.' }], alt: { perc: '...x..x....x..x.' }, more: [{ busy: .4, hat: 'o.oxo.oxo.oxo.ox' }, { energy: .7, shaker: 'xoxoxoxoxoxoxoxo' }, { energy: .85, ride: 'x...x...x...x...' }], less: ['shaker'], fills: [{ from: 3, clap: '............x.xx', kick: '............X...' }, { from: 2, kick: '........X.......', snare: '........o.oxoxXX' }] });
      c.track({ id: 'drums', name: 'Kick and clap', ins: 'kit-house', enter: .2, space: .08, vol: 1, notes: c.rows(d, 'kick', 'clap', 'snare', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Hats', ins: 'kit-house', enter: .45, space: .12, pan: .1, vol: .8, notes: c.without(d, 'kick', 'clap', 'snare', 'crash') });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-synth', tone: .6, vol: .95, notes: c.bass({ lo: 29, hi: 43, pats: ['..r-..r-..r-..r-', '..r-..r-..r-..o-', '..rr..r-..rr.of-', '.rr-.ro-.rr-.oa-'], gate: .8 }) });
      c.on('chords'); var V = c.voice({ lo: 55, hi: 73, n: 4, rootless: true }), pat = c.byBusy(['x-----......x-..', 'x--x--....x-....', '..x--x--..x-....', 'x--x--x-..x--x..']); c.track({ role: 'chords', name: 'Keys', ins: c.pick(['organ', 'soft-keys']), space: .25, vol: 0.7, notes: c.comp(V, pat, { gate: .7, v: .75 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Pad', ins: 'pad-sweep', space: .4, tone: .65, vol: .8, enter: .3, notes: c.hold(c.voice({ lo: 60, hi: 77, n: 3 }), { tie: 2 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Hook', ins: 'pluck', space: .35, pan: -.15, vol: 1.15, enter: .6, need: .3, notes: c.melody({ lo: 69, hi: 86, cells: ['x--x--x-........', '..x-..x-x-......', 'x--x--x-..x-x-..', 'x-xx..x-x--x--x-'], ends: ['x--x--x-........', 'x--x--..........'], v: .75, gate: .7 }) });
    },
  });
  SL.style({
    id: 'techno', name: 'Warehouse', group: 'Electronic', tip: 'Dark, steady and hypnotic', bpm: 132, key: 7, keys: [7, 5, 9, 3], scale: 'phrygian', moods: ['phrygian', 'minor', 'dorian'], start: { mood: .15, energy: .65, busy: .5, variety: .35 }, bars: 8,
    chords: { minor: ['1p*3 2p', '1p*2 7p*2', '1p*4', '1p*3 7p'], phrygian: ['1p*3 2p', '1p*2 2p*2', '1p*3 7p', '1p 1p 3p 2p'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'X...X...X...X...', open: '..x...x...x...x.', clap: '............o...' }, { kick: 'X...X...X...X.o.', hat: 'oxoxoxoxoxoxoxox', clap: '....o.......o...' }, { kick: 'X...X...X...X...', perc: '...x..x..x..x..x', open: '..x...x...x...x.' }], alt: { tom1: '.......x......x.' }, more: [{ busy: .55, hat: 'x.xxx.xxx.xxx.xx' }, { energy: .75, ride: '..x...x...x...x.' }, { busy: .8, shaker: 'xxxxxxxxxxxxxxxx' }], fills: [{ from: 3, kick: '................', perc: '............xxxx' }], crash: false });
      c.track({ id: 'drums', name: 'Kick', ins: 'kit-house', enter: .2, space: .1, notes: c.rows(d, 'kick') }); c.track({ id: 'tops', role: 'drums', name: 'Metal hats', ins: 'kit-glitch', enter: .4, space: .15, vol: .75, notes: c.without(d, 'kick') });
      c.on('bass'); c.track({ role: 'bass', name: 'Acid line', ins: 'bass-acid', tone: .62, space: .12, vol: .9, notes: c.bass({ lo: 31, hi: 43, pats: ['..r...r...r...r.', '..rr..rr..rr..ro', 'r.rr.or.r.rr.orf', 'rorrfrorrrorrofr'], gate: .75 }) });
      c.on('drone'); c.track({ role: 'drone', name: 'Hum', ins: 'drone-metal', space: .4, vol: 1.2, notes: c.drone({ lo: 43, steps: [0, 7], bars: 2 }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Stabs', ins: 'pad-dark', space: .55, vol: .9, enter: .5, need: .25, notes: c.comp(c.voice({ lo: 55, hi: 72, n: 3 }), c.byBusy(['..x---......|................', '...x--......x---', '...x--x-....x--.', '..x..x..x..x..x.']), { gate: .8 }) });
      c.on('lead'); c.track({ role: 'arp', name: 'Pulse', ins: 'pluck', space: .4, pan: .3, vol: .9, enter: .7, need: .4, notes: c.arp(c.voice({ lo: 67, hi: 82, n: 3 }), { rate: 4, shape: c.pick(['0.1.0.2.0.1', '01.02.01', '0..1..0.2.', '00100200']), restart: false, gate: .5 }) });
    },
  });
  SL.style({
    id: 'drum-and-bass', name: 'Drum and bass', group: 'Electronic', tip: 'Racing drums over deep, slow chords', bpm: 172, key: 4, keys: [4, 9, 5, 2], scale: 'minor', moods: ['phrygian', 'minor', 'dorian', 'major'], start: { mood: .4, energy: .65, busy: .5 }, bars: 16, each: 8, phrase: 8,
    chords: { minor: ['1a 6 3 7', '1a 7 6 4', '47 1a 6 7', '6 3a 1a 7'], major: ['4a 5 6 3', '1a 6 4a 5', '2 4a 1a 5'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.........x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X..x......x.....', snare: '....X..g.g..X..g', hat: 'x.xxx.x.x.xxx.x.' }, { kick: 'X.....x...x.....', snare: '....X....g..X...', ride: 'x.x.x.x.x.x.x.x.' }], alt: [{ kick: 'X.x.......x.....', snare: '....X..g.g..X.g.' }, { kick: 'X.........xx....', snare: '....X.......X..x' }], more: [{ busy: .55, shaker: 'oxoxoxoxoxoxoxox' }, { energy: .75, open: '......x.......x.' }], fills: [{ from: 2, snare: '........x.xxX.Xx', kick: '........X..x..x.' }, { from: 2, snare: '........XgxgXxXX' }] });
      c.track({ name: 'Drums', ins: 'kit-rock', enter: .3, space: .1, vol: .95, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Sub bass', ins: 'bass-synth', tone: .55, space: .04, vol: 1, notes: c.bass({ lo: 28, hi: 41, pats: ['r-------..r-----', 'r-----..r-r-....|r---..r---r-f-..', 'r--r--..r-r-..o-|r--r--..f-r-a---', 'r-rr..o-r-r-..f-|r-rr..r-o-r-a-a-'], kick: d, gate: .9 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Deep pad', ins: 'pad-sweep', space: .45, tone: .7, vol: 1.05, notes: c.hold(c.voice({ lo: 53, hi: 72, n: 4 }), { v: .66 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Melody', ins: 'lead-soft', space: .45, vol: .8, enter: .15, notes: c.melody({ lo: 67, hi: 84, cells: ['x-------x---....', 'x-----x-----x---', '....x---x---x---', 'x---x-x-x-----x-', 'x-x-x---x-x-x---'], ends: ['x-----------....'], v: .7, leap: .3 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Fast keys', ins: 'pluck', space: .35, pan: .3, vol: .85, enter: .6, need: .35, notes: c.arp(c.voice({ lo: 64, hi: 79, n: 3 }), { rate: c.busy > .6 ? 4 : 2, shape: c.pick(['0.12.1.2', '01.20.1.', '0.2.1.3.']), gate: .7 }) });
    },
  });
  SL.style({
    id: 'trance', name: 'Sunrise trance', group: 'Electronic', tip: 'Rolling bass under a soaring line', bpm: 136, key: 6, keys: [6, 9, 4, 1], scale: 'minor', moods: ['harmonic', 'minor', 'dorian', 'major'], start: { mood: .4, energy: .7, busy: .55, space: .6, bright: .6 }, bars: 8,
    chords: { minor: ['6 7 1 3', '1 6 7 5', '4 6 7 1', '1 3 6 7'], major: ['1 5 6 4', '6 5 4 5', '4 1 5 6'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X...X...X...X...', open: '..x...x...x...x.', clap: '....x.......x...' }, { kick: 'X...X...X...X...', open: '..x...x...x...x.', snare: '....x.......x...', hat: 'o.oo..ooo.oo..oo' }], more: [{ busy: .4, hat: 'oo.ooo.ooo.ooo.o' }, { energy: .7, ride: 'x.x.x.x.x.x.x.x.' }], fills: [{ from: 0, snare: 'o.o.o.o.xxxxXXXX', kick: 'X...X...X.......' }, { from: 2, snare: '........oxoxxxXX', keep: ['kick'] }] });
      c.track({ name: 'Drums', ins: 'kit-house', enter: .3, space: .1, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Rolling bass', ins: 'bass-synth', tone: .6, vol: .9, enter: .15, notes: c.bass({ lo: 30, hi: 43, pats: ['..r-..r-..r-..r-', '.rrr.rrr.rrr.rrr', '.rro.rro.rro.rro'], gate: .75 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Pad', ins: 'pad-sweep', space: .5, vol: 1, notes: c.hold(c.voice({ lo: 54, hi: 73, n: 4 }), {}) });
      c.on('arp'); c.track({ role: 'arp', name: 'Gated run', ins: 'pluck', space: .45, pan: .25, vol: 1.1, notes: c.arp(c.voice({ lo: 61, hi: 76, n: 3 }), { rate: c.busy < .25 ? 2 : 4, shape: c.pick(['0123.123', '30123.12', '012.3210', '02132.13']), gate: .7, v: .66 }) });
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 86, cells: ['x-------x-------', 'x-----x-----x---', 'x--x--x-----x---', 'x--x--x--x--x-x-', 'x-x--x-xx-x--x-x'], ends: ['x-----------....', 'x--x--x-----....'], v: .8, leap: .35, arch: 7 }); c.track({ role: 'lead', name: 'Lead', ins: 'lead-saw', space: .5, vol: .75, enter: .5, notes: lead });
      c.on('extra'); c.track({ role: 'extra', name: 'Lead harmony', ins: 'lead-saw', space: .5, pan: -.3, vol: .7, enter: .8, need: .5, notes: c.shadow(lead, { lo: 60, hi: 84, v: .8 }) });
    },
  });
  SL.style({
    id: 'downtempo', name: 'Late lounge', group: 'Electronic', tip: 'Slow dusty groove with jazzy chords', bpm: 88, key: 2, keys: [2, 7, 0, 10], scale: 'dorian', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .4, energy: .45, busy: .45 }, push: .04, bars: 8,
    chords: { minor: ['19 49 19 77', '19 67 47 57', '49 77 37 67', '19*2 49*2'], major: ['19 67 29 57', '49 37 29 17', '17 47 37 67'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.....x..x......', snare: '....x.......x...', hat: 'x.x.x.xox.x.x.xo' }, { kick: 'X..x......x.....', snare: '....x..g....x..g', hat: 'xoxoxoxoxoxoxoxo' }, { kick: 'X.......x.x.....', snare: '....x.......x.g.', shaker: 'oxoxoxoxoxoxoxox' }], alt: { kick: 'X.x....x..x.....' }, more: [{ busy: .55, perc: '...x......x..x..' }, { energy: .7, open: '......x.........' }], fills: [{ from: 3, snare: '............x.xx' }], crash: false });
      c.track({ name: 'Drums', ins: 'kit-lofi', enter: .2, space: .15, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-round', tone: .65, vol: 1, notes: c.bass({ lo: 29, hi: 44, pats: ['r-----r-........', 'r-----r--r--....', 'r--r--..r-r---a-', 'r-.r.of-..r-t-a-'], kick: d }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Electric keys', ins: 'soft-keys', space: .35, vol: 0.8, pan: -.1, notes: c.comp(c.voice({ lo: 53, hi: 72, n: 4, rootless: true }), c.byBusy(['x---------......', 'x-----..x---....', '..x---..x--x----', 'x--x--..x-x-..x-']), { v: .66 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Vibes', ins: 'bells', space: .4, pan: .2, vol: 1.2, enter: .25, notes: c.melody({ lo: 67, hi: 84, cells: ['....x-----x-....', 'x-----x---......', '..x-x-x---......', 'x--x--x---x-....', 'x-xxx--x..x-x-..'], ends: ['x-------........', 'x--x----........'], v: .68, leap: .3 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Haze', ins: 'pad-warm', space: .45, tone: .6, vol: .75, enter: .5, need: .2, notes: c.hold(c.voice({ lo: 60, hi: 76, n: 3 }), { tie: 2 }) });
    },
  });
  SL.style({
    id: 'dub', name: 'Echo dub', group: 'Electronic', tip: 'Heavy bass, off beat chords, lots of echo', bpm: 72, key: 9, keys: [9, 2, 7, 4], scale: 'minor', moods: ['phrygian', 'minor', 'dorian', 'mixolydian'], start: { mood: .4, energy: .5, busy: .45, space: .75 }, swing: .12, bars: 8,
    chords: { minor: ['1 1 4 1', '1 7 1 7', '1 4 1 5', '1 1 6 7'], major: ['1 7 1 4', '1 4 1 5', '1 1 4 7'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: '........X.......', snare: '........x.......', hat: 'x.o.x.o.x.o.x.o.' }, { kick: '........X.....o.', snare: '........x.......', hat: 'x.oox.o.x.o.x.oo' }, { kick: 'x...x...X...x...', snare: '........x.......', hat: '..x...x...x...x.' }], alt: { perc: '..............x.' }, more: [{ busy: .6, shaker: 'xoxoxoxoxoxoxoxo' }, { energy: .7, open: '......x.......x.' }], fills: [{ from: 3, tom1: '............x.x.', tom2: '.............x.x' }, { from: 3, snare: '............x.xx' }] });
      c.track({ name: 'Drums', ins: 'kit-deep', enter: .2, space: .35, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Heavy bass', ins: 'bass-round', tone: .5, space: .06, vol: 1.1, notes: c.bass({ lo: 28, hi: 43, pats: ['r---..r---......', 'r---r-..r---f---', 'r--rr-t-..f-r---', 'r-rr..t-f-..r-a-'], v: .9 }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Off beat keys', ins: 'organ', space: .55, pan: .2, vol: 1, notes: c.comp(c.voice({ lo: 57, hi: 73, n: 3 }), c.byBusy(['..x...x...x...x.', '..x...x...x...x.', '..xx..x...xx..x.'], .5), { gate: .55 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Reed line', ins: 'lead-triangle', space: .7, pan: -.2, vol: 0.55, enter: .3, notes: c.melody({ lo: 64, hi: 81, cells: ['x---x---........', 'x-x-x-----......', '....x-x-x---x---', 'x-xxx---..x-x---'], ends: ['x-------........'], v: .7 }) });
      c.on('extra'); c.track({ role: 'chords', name: 'Guitar ghosts', ins: 'guitar', space: .6, pan: -.4, vol: .75, enter: .6, need: .3, notes: c.comp(c.voice({ lo: 64, hi: 79, n: 3 }), '......xo......xo', { gate: .4, strum: .01 }) });
    },
  });

  /* ---- Retro games ---- */
  SL.style({
    id: 'chip-adventure', name: 'Pixel adventure', group: 'Retro games', tip: 'A bold tune for setting out', bpm: 148, key: 0, keys: [0, 7, 5, 2], scale: 'major', moods: ['minor', 'dorian', 'mixolydian', 'major'], start: { mood: .85, energy: .6, busy: .55, space: .3 }, bars: 16,
    chords: { major: ['1 5/7 6 4', '1 4 5 1', '4 5 3 6', '6 4 1 5', '2 5 1 6'], minor: ['1 7 6 7', '1 3 4 7', '6 7 1 1', '4 7 3 6'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 88, cells: ['x---x---', 'x--xx---', 'x-xxx-x-', 'x--xx-x-', 'xxx-x-xx', 'x-xxxxxx'], ends: ['x-----..', 'x-x-x-..', 'xxx---..'], v: .82, leap: .32, arch: 6, gate: .88 }); c.track({ role: 'lead', name: 'Hero tune', ins: 'lead-chip', space: .2, vol: .9, notes: lead });
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.' }, { kick: 'x..x..x.x..x....', snare: '....x.......x.x.', hat: '..x...x...x...x.' }], more: [{ busy: .65, hat: 'xoxoxoxoxoxoxoxo' }], fills: [{ from: 2, snare: '........x.xxx.xx' }, { from: 3, snare: '............xxxx' }] }); c.track({ name: 'Chip drums', ins: 'kit-chip', enter: .3, vol: .8, space: .05, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Chip bass', ins: 'bass-chip', space: .02, vol: .85, notes: c.bass({ lo: 36, hi: 50, pats: ['r---r---', 'r-r-f-r-', 'r-o-r-o-', 'r-rof-ra', 'rrorrrof'], kick: d, gate: .75 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Fast chords', ins: 'lead-triangle', space: .15, pan: .3, vol: .95, enter: .15, notes: c.arp(c.voice({ lo: 57, hi: 71, n: 3 }), { rate: c.busy > .6 ? 4 : 2, shape: c.pick(['01210121', '02120212', '01230123']), gate: .7 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Second hero', ins: 'lead-chip', space: .2, pan: -.35, vol: .95, enter: .6, need: .35, notes: c.shadow(lead, { lo: 57, hi: 84, v: .7 }) });
    },
  });
  SL.style({
    id: 'chip-boss', name: 'Pixel boss', group: 'Retro games', tip: 'Fast, tense and full of runs', bpm: 166, key: 4, keys: [4, 9, 2, 11], scale: 'harmonic', moods: ['phrygian', 'harmonic', 'minor', 'dorian'], start: { mood: .35, energy: .8, busy: .7, space: .2 }, bars: 8,
    chords: { minor: ['1 1 6 5', '1 4 1 5', '6 5 1 1', '4 5 6 5'], phrygian: ['1 2 1 7', '1 1 2 3', '6 7 1 2'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.x.X.x.X.x.X.x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X..xX..xX..xX...', snare: '....X.......X.x.', hat: 'xxxxxxxxxxxxxxxx' }, { kick: 'X.xx..x.X.xx..x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }], more: [{ energy: .85, open: '..x...x...x...x.' }], fills: [{ from: 2, snare: '........xxxxXXXX' }, { from: 2, tom1: '........xxx.....', tom2: '...........xxxXX', snare: '..............XX' }] }); c.track({ name: 'Chip drums', ins: 'kit-chip', enter: .35, vol: .85, space: .05, notes: d });
      c.on('bass'); c.track({ role: 'bass', name: 'Engine bass', ins: 'bass-chip', space: .02, vol: .95, notes: c.bass({ lo: 33, hi: 47, pats: ['r-r-r-r-r-r-r-r-', 'r-rrr-rrr-rrr-rr', 'rrorrrorrrorrrof', 'rrorrofrrrorfrta'], kick: d, gate: .75 }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Alarm run', ins: 'lead-chip', space: .12, pan: -.3, vol: .85, notes: c.arp(c.voice({ lo: 60, hi: 74, n: 3 }), { rate: c.busy < .35 ? 2 : 4, shape: c.pick(['0123210.', '02102313', '0102031.', '30201020']), gate: .7 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Boss tune', ins: 'lead-saw', space: .2, pan: .1, vol: .8, enter: .2, notes: c.melody({ lo: 69, hi: 88, cells: ['x-----x-x-------', 'x---x---x-x-x---', 'x--x--x-x--x--x-', 'x-xxx-x-x-xxx-x-', 'xxxxx-x-xxxxx-xx'], ends: ['x-----------....', 'xxxxx-------....'], v: .84, leap: .3 }) });
      c.on('extra'); c.track({ role: 'chords', name: 'Stabs', ins: 'lead-triangle', space: .15, pan: .35, vol: 0.85, enter: .65, need: .4, notes: c.comp(c.voice({ lo: 60, hi: 76, n: 3 }), c.byBusy(['x--.....x--.....', 'x--x--x.........', 'x..x..x.x..x..x.']), { gate: .7 }) });
    },
  });
  SL.style({
    id: 'chip-village', name: 'Pixel village', group: 'Retro games', tip: 'A friendly stroll through town', bpm: 108, key: 7, keys: [7, 5, 0, 10], scale: 'major', moods: ['minor', 'dorian', 'major', 'pentatonic'], start: { mood: .65, energy: .4, busy: .45, space: .3 }, swing: .15, bars: 8,
    chords: { major: ['1 3 4 5', '1 6 2 5', '4 1/3 2 1', '1/3 4 5 6'], minor: ['1 4 7 3', '1 3 6 5', '4 1 7 1'] },
    compose: function (c) {
      c.on('lead'); var lead = c.melody({ lo: 67, hi: 84, cells: ['x---x---', 'x-x-x---', 'x--xx-x-', 'x-xxx---', 'xxx-x-x-', 'x-xxxxx-'], ends: ['x-----..', 'x-x---..'], v: .75, orn: .15, gate: .85 }); c.track({ role: 'lead', name: 'Little tune', ins: 'lead-triangle', space: .25, vol: 1.05, notes: lead });
      c.on('chords'); c.track({ role: 'chords', name: 'Bouncy chords', ins: 'lead-chip', space: .15, pan: -.25, vol: .7, tone: .7, notes: c.comp(c.voice({ lo: 55, hi: 70, n: 3 }), c.byBusy(['b---u---', 'b-u-b-u-', 'b-u-b-uu']), { gate: .5, v: .6 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Chip bass', ins: 'bass-chip', vol: .8, tone: .65, enter: .2, notes: c.bass({ lo: 36, hi: 50, pats: ['r---f---', 'r--rf---', 'r-r-f-a-'], gate: .7 }) });
      c.on('drums'); c.track({ name: 'Tiny drums', ins: 'kit-chip', vol: .6, enter: .4, notes: c.drums({ grooves: [{ kick: 'x.......x.......', snare: '....o.......o...', hat: '..o...o...o...o.' }, { kick: 'x.......x..o....', shaker: 'x.o.x.o.x.o.x.o.', perc: '....x.......x...' }], more: [{ busy: .6, hat: 'o.o.o.o.o.o.o.o.' }], fills: [{ from: 3, perc: '............x.x.' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Answer', ins: 'music-box', space: .35, pan: .35, vol: .9, enter: .6, need: .2, notes: c.answer(lead, { lo: 79, hi: 93 }) });
    },
  });
  SL.style({
    id: 'handheld-puzzle', name: 'Block puzzle', group: 'Retro games', tip: 'A ticking little brain teaser', bpm: 126, key: 2, keys: [2, 9, 4, 0], scale: 'dorian', moods: ['minor', 'dorian', 'mixolydian', 'pentatonic'], start: { mood: .4, energy: .45, busy: .55, space: .2, variety: .55 }, bars: 8,
    chords: { minor: ['1 4 1 7', '1 3 4 5', '4 1 5 1', '1 7 3 4'], major: ['1 7 4 1', '1 2 4 5', '1 6 5 1'] },
    compose: function (c) {
      c.on('arp'); c.track({ role: 'arp', name: 'Ticking line', ins: 'pluck', space: .15, pan: -.25, vol: 1.2, notes: c.arp(c.voice({ lo: 57, hi: 71, n: 3 }), { rate: c.busy < .25 ? 2 : 4, shape: c.pick(['0.2.1.2.0.2.1.21', '0.1.2.10.1.2.1..', '02.12.0.02.1.21.']), gate: .6 }) });
      c.on('lead'); var lead = c.melody({ lo: 69, hi: 86, cells: ['x...x...', 'x.x.x...', 'x.xx..x.', '.x.xx.x.', 'xx.xx.x.', 'xxx.xxx.'], ends: ['x.x.x...', 'x.xxx...'], v: .75, gate: .6, leap: .4 }); c.track({ role: 'lead', name: 'Clever tune', ins: 'lead-chip', space: .2, pan: .1, vol: 0.95, notes: lead });
      c.on('bass'); c.track({ role: 'bass', name: 'Steps', ins: 'bass-chip', tone: .65, vol: .85, enter: .15, notes: c.bass({ lo: 36, hi: 50, pats: ['r...f...', 'r.r.f.f.', 'r.rfo.fa'], gate: .6 }) });
      c.on('drums'); c.track({ name: 'Clicks', ins: 'kit-chip', vol: .65, enter: .4, notes: c.drums({ grooves: [{ kick: 'x.....x...x.....', perc: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' }, { kick: 'x...x...x...x...', perc: '..x..x....x..x..', hat: '..o...o...o...o.' }], alt: { perc: '....x..x....x.xx' }, more: [{ energy: .6, snare: '....o.......o...' }], fills: [{ from: 3, perc: '............xxxx' }], crash: false }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Echo tune', ins: 'marimba', space: .3, pan: .4, vol: .9, enter: .65, need: .25, notes: c.answer(lead, { lo: 60, hi: 76, step: .25 }) });
    },
  });
  SL.style({
    id: 'chip-cave', name: 'Pixel cave', group: 'Retro games', tip: 'Careful steps in the dark, in old game sounds', bpm: 92, key: 11, keys: [11, 4, 9], scale: 'phrygian', moods: ['phrygian', 'minor', 'dorian'], start: { mood: .2, energy: .4, busy: .4, bright: .4, space: .6 }, bars: 8,
    chords: { phrygian: ['1 2 1 7', '1 3 2 1', '4 1 2 1'], minor: ['1 1 7 1', '1 4 6 7', '6 1 4 1'] },
    compose: function (c) {
      c.on('arp'); c.track({ role: 'arp', name: 'Drips', ins: 'lead-triangle', space: .55, pan: .3, vol: 1.05, notes: c.arp(c.voice({ lo: 64, hi: 80, n: 3 }), { rate: c.busy > .65 ? 4 : 2, shape: c.pick(['0..2..1.', '2..0.1..', '0.3..1..']), gate: .8 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low pulse', ins: 'bass-chip', tone: .5, vol: .95, notes: c.bass({ lo: 33, hi: 47, pats: ['r-......r-......', 'r-..r-..r-..f-..', 'r-.rr-..r-.rf-a-'], gate: .8 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Lost tune', ins: 'lead-chip', space: .45, vol: 0.95, tone: .7, enter: .15, notes: c.melody({ lo: 62, hi: 79, cells: ['x-------|x---....', 'x---x---|x-------', 'x-x-x---|..x-x---', 'x-xxx---|x-x-x-x-'], ends: ['x-----..'], v: .7, leap: .3 }) });
      c.on('drums'); c.track({ name: 'Cave drums', ins: 'kit-chip', space: .3, vol: .7, enter: .45, notes: c.drums({ grooves: [{ kick: 'x.........x.....', tom2: '......x.........', hat: '..o...o...o...o.' }, { kick: 'x..x............', tom1: '........x..x....', hat: 'o...o...o...o...' }], more: [{ energy: .5, snare: '............x...' }], fills: [{ from: 3, tom1: '............x.x.', tom2: '..............xx' }], crash: false }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Dark air', ins: 'pad-dark', space: .5, vol: .8, enter: .6, need: .2, notes: c.hold(c.voice({ lo: 50, hi: 66, n: 3 }), { tie: 2 }) });
    },
  });

  /* ---- Beats ---- */
  SL.style({
    id: 'lofi-beats', name: 'Lo-fi study', group: 'Beats', tip: 'Dusty drums and dreamy keys', bpm: 78, key: 3, keys: [3, 10, 5, 0], scale: 'major', moods: ['minor', 'dorian', 'major', 'lydian'], start: { mood: .6, energy: .4, busy: .45, bright: .38 }, push: .055, lay: { snare: .02 }, bars: 8,
    chords: { major: ['49 37 27 17', '29 57 17 67', '19 37 47 57', '47 37 67 57', '67 29 57 17'], minor: ['19 47 77 37', '67 57 19 19', '49 57 19 67', '19 77 67 57'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }, { kick: 'x..x......x.....', snare: '....x.......x..g', hat: 'x.oxx.o.x.oxx.o.' }, { kick: 'x.........xx....', snare: '....x..g....x...', hat: 'xooox.o.xooox.o.' }], alt: { kick: 'x......x..x..x..' }, more: [{ busy: .55, shaker: '..o...o...o...o.' }, { energy: .7, open: '..............o.' }], fills: [{ from: 3, snare: '............x.gx' }, { from: 2, kick: '........x..x....', hat: '................' }], crash: false }); c.track({ id: 'drums', name: 'Dusty drums', ins: 'kit-lofi', space: .12, vol: .95, enter: .3, notes: c.rows(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Soft hats', ins: 'kit-lofi', space: .12, vol: 0.85, notes: c.without(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') });
      c.on('chords'); c.track({ role: 'chords', name: 'Keys', ins: 'soft-keys', space: .3, vol: 0.85, tone: .75, notes: c.comp(c.voice({ lo: 51, hi: 70, n: 4, rootless: true }), c.byBusy(['x-------------..', 'x-----x-------..', 'x-----x---..x---', 'x--x--x---x-x-..']), { strum: .025, v: .68, gate: .98 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Round bass', ins: 'bass-round', tone: .6, vol: .95, notes: c.bass({ lo: 29, hi: 44, pats: ['r-------..r-....', 'r------r--r-....', 'r------r--r-f-a-', 'r--r---rr-f---a-'], kick: d }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Sleepy tune', ins: c.pick(['kalimba', 'music-box', 'guitar']), space: .4, pan: .2, vol: 1.3, tone: .75, enter: .25, notes: c.melody({ lo: 67, hi: 84, cells: ['....x---x---....', 'x---x-----......', '..x-x-x---......', 'x--xx-----x-x---', 'x-x-x--x..x-x-..'], ends: ['x-------........', 'x-x-----........'], v: .68, leap: .28 }) });
      c.on('extra'); c.track({ role: 'pad', name: 'Tape haze', ins: 'pad-warm', space: .4, tone: .5, vol: .7, enter: .5, need: .2, notes: c.hold(c.voice({ lo: 60, hi: 76, n: 3 }), { tie: 2 }) });
    },
  });
  SL.style({
    id: 'boom-bap', name: 'Street corner', group: 'Beats', tip: 'Hard kick, snappy snare and a jazzy loop', bpm: 91, key: 7, keys: [7, 0, 5, 2], scale: 'minor', moods: ['minor', 'blues', 'dorian'], start: { mood: .25, energy: .55, busy: .5, bright: .45, variety: .35 }, push: .05, bars: 8,
    chords: { minor: ['17*2 47*2', '17 67 47 57', '17*2 67 77', '47 17 47 17'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'X.x.......x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X......x.xx.....', snare: '....X..g....X..g', hat: 'x.x.x.xxx.x.x.x.' }, { kick: 'X..x...x..x.....', snare: '....X.......X...', hat: 'x.xox.xox.xox.xo' }], alt: [{ kick: 'X.x....x..x..x..' }, { snare: '....X..g.g..X...' }], more: [{ energy: .75, open: '......x.........' }, { busy: .75, perc: '..x..x....x..x..' }], fills: [{ from: 3, snare: '............X.xx' }, { from: 2, kick: '........X..x..x.', snare: '............X...' }], crash: false }); c.track({ id: 'drums', name: 'Drums', ins: 'kit-lofi', space: .08, vol: 1.05, enter: .3, notes: c.rows(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Hats', ins: 'kit-lofi', space: .08, vol: 0.95, notes: c.without(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') });
      c.on('bass'); c.track({ role: 'bass', name: 'Upright bass', ins: 'bass-upright', tone: .65, vol: 1, notes: c.bass({ lo: 28, hi: 45, pats: ['r-......r---....', 'r-r-....f-r-....', 'r-r-..o-f-r-..a-', 'r-rr..of..r-t-fa'], kick: d }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Piano loop', ins: 'piano', space: .25, pan: -.15, tone: .6, vol: 0.75, notes: c.comp(c.voice({ lo: 50, hi: 67, n: 4, rootless: true }), c.byBusy(['x-----..........', 'x--x--......x-..', 'x--x----..x-x-..', '..x-.x..x--x..x-']), { v: .72, gate: .85 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Muted horn', ins: 'brass', space: .3, pan: .2, vol: 1.05, tone: .55, enter: .3, notes: c.melody({ lo: 65, hi: 81, cells: ['....x-x---......', 'x-x-x-----......', 'x--x--x-........', '..xxx--x--x-....', 'x-xx..x-x-x---..'], ends: ['x--x----........'], v: .72, gate: .8 }) });
      c.on('extra'); c.track({ role: 'extra', name: 'Vibes', ins: 'bells', space: .4, pan: .4, vol: 1.0, enter: .6, need: .3, notes: c.sparkle({ lo: 74, hi: 88, n: 6, d: 1 }) });
    },
  });
  SL.style({
    id: 'trap-beat', name: 'Slow trap', group: 'Beats', tip: 'Deep booming bass and rattling hats', bpm: 140, key: 1, keys: [1, 6, 3, 8], scale: 'harmonic', moods: ['phrygian', 'harmonic', 'minor', 'dorian'], start: { mood: .35, energy: .6, busy: .5, space: .55 }, bars: 8, each: 8, phrase: 8,
    chords: { minor: ['1 6 4 5', '1 1 6 5', '1 4 6 5', '6 5 1 1'], phrygian: ['1 2 1 3', '1 6 2 1'] },
    compose: function (c) {
      var hats = c.on('drums', 'tops').pick(['x.x.x.x.x.xxx.x.|x.x.xxx.x.x.xxxx', 'x.x.x.xxx.x.x.x.|x.xxx.x.x.x.x.xx', 'x.x.x.x.x.x.xxxx|x.x.x.x.xxx.x.x.']);
      var d = c.drums({ grooves: [{ kick: 'X.....x.........|......x...x.....', clap: '........X.......', hat: hats }, { kick: 'X..x............|X.....x.....x...', clap: '........X.......', hat: hats }, { kick: 'X.........x.....|..x...x.........', snare: '........X.......', hat: hats }], more: [{ energy: .65, open: '..............x.|................' }, { busy: .7, perc: '...x.....x......|......x.....x..x' }, { busy: .85, hat: '................................|............xxxxxxxxxxxxxxxx....' }], fills: [{ from: 2, snare: '........x.xxxxXX' }, { from: 3, clap: '............x.x.' }], crash: false }); c.track({ id: 'drums', name: 'Drums', ins: 'kit-deep', space: .15, enter: .3, notes: c.rows(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Rattling hats', ins: 'kit-deep', space: .15, notes: c.without(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') });
      c.on('bass'); c.track({ role: 'bass', name: 'Boom bass', ins: 'bass-round', tone: .55, space: .08, vol: 1.15, notes: c.bass({ lo: 28, hi: 42, pats: ['r-----------....|................', 'r-----r---......|......r---r-....', 'r-----r---..f-..|......r---r---o-'], kick: d, v: .92, gate: 1 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Cold bells', ins: 'bells', space: .5, pan: .1, vol: 1, notes: c.melody({ lo: 69, hi: 85, cells: ['x-------x-------|x---x-----......', 'x-----x-----x---|x-------x---....', 'x---x---x---x---|x-----x-----x---', 'x-x-x---x-x-x---|x---x-x-x---x-x-'], ends: ['x-------........', 'x-----x---......'], v: .75, leap: .3, gate: 1 }) });
      c.on('pad'); c.track({ role: 'pad', name: 'Dark choir', ins: 'pad-choir', space: .5, vol: .8, tone: .6, enter: .3, notes: c.hold(c.voice({ lo: 52, hi: 69, n: 3 }), {}) });
      c.on('extra'); c.track({ role: 'arp', name: 'Plucks', ins: 'pluck', space: .45, pan: -.35, vol: .9, enter: .6, need: .3, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 3 }), { rate: 2, shape: c.pick(['0.12..1.', '02..1.3.']), gate: .7 }) });
    },
  });
  SL.style({
    id: 'funk-groove', name: 'Funky street', group: 'Beats', tip: 'Tight bass, chopped guitar and brass hits', bpm: 104, key: 4, keys: [4, 9, 2, 7], scale: 'dorian', moods: ['blues', 'dorian', 'mixolydian'], start: { mood: .5, energy: .65, busy: .6 }, push: .02, bars: 8,
    chords: { minor: ['17*3 47', '17*2 47*2', '17 17 77 47', '17 57 47 17'], major: ['17*2 47*2', '17 47 17 57', '17*3 77'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'X..x..x...x..x..', snare: '....X..g.g..X..g', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.x.....x.x..x..', snare: '....X..g....X.g.', hat: 'xoxoxoxoxoxoxoxo' }, { kick: 'X.....xx..x.....', snare: '....X.g..g..X..g', hat: 'xoxxxoxoxoxxxoxo' }], alt: { kick: 'X..x..x...xx....', open: '..............x.' }, more: [{ energy: .55, perc: 'x...x...x...x...' }, { busy: .7, shaker: 'xoxoxoxoxoxoxoxo' }], fills: [{ from: 2, snare: '........xgxxg.XX', kick: '........X.....x.' }, { from: 3, tom1: '............xx..', tom2: '..............xx' }] }); c.track({ id: 'drums', name: 'Drums', ins: 'kit-rock', space: .1, vol: .95, enter: .3, notes: c.rows(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Hats', ins: 'kit-rock', space: .1, vol: 0.85, notes: c.without(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') });
      c.on('bass'); c.track({ role: 'bass', name: 'Slap bass', ins: 'bass-round', tone: .8, vol: 1.05, notes: c.bass({ lo: 28, hi: 45, pats: ['R..r..r.........', 'R..r..o...r..s..', 'R..r..o.r.r..so.', 'R.rr.or..srr.fso'], kick: d, gate: .75, v: .9 }) });
      c.on('chords'); c.track({ role: 'chords', name: 'Chopped keys', ins: 'clav', space: .12, pan: -.3, vol: 1, notes: c.comp(c.voice({ lo: 55, hi: 70, n: 3, rootless: true }), c.byBusy(['..x.....|..x..x..', '..x..x....x..x..', '.xx..xo...x..xo.', '.xx.oxo..xx.oxo.']), { gate: .55 }) });
      c.on('guitar'); c.track({ role: 'chords', name: 'Guitar', ins: 'guitar', space: .12, pan: .35, vol: .85, enter: .3, notes: c.comp(c.voice({ lo: 62, hi: 77, n: 3, rootless: true }), c.byBusy(['....x.......x...', '..o.x.o...o.x.o.', 'oxo.xoxooxo.xoxo']), { gate: .4, strum: .008 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Organ riff', ins: 'organ', space: .2, pan: .1, vol: 1.0, enter: .45, notes: c.melody({ lo: 65, hi: 81, cells: ['....x-x-........', 'x--x..x-........', '..x-x--x..x-....', 'x-xx..x-..xx..x-'], ends: ['x--x..x-........'], v: .78, gate: .7 }) });
      c.on('brass'); c.track({ role: 'extra', name: 'Brass hits', ins: 'brass', space: .25, vol: 0.7, enter: .7, need: .45, notes: c.comp(c.voice({ lo: 60, hi: 77, n: 3 }), c.pick(['x..x............|................', 'x...............|..........x..x..', '..........x..x--|x...............']), { gate: .7, v: .85 }) });
    },
  });
  SL.style({
    id: 'drum-loop', name: 'Drum loop', group: 'Beats', tip: 'Mostly drums, with a plain bass under them', bpm: 100, key: 0, keys: [0, 5, 9, 4], scale: 'minorPentatonic', moods: ['phrygian', 'minorPentatonic', 'dorian', 'pentatonic'], start: { mood: .35, energy: .6, busy: .5, space: .3 }, bars: 4,
    chords: { minor: ['1p 1p 1p 7p', '1p 1p 4p 4p', '1p*2 3p 7p', '1p*4'], major: ['1p*3 5p', '1p*2 5p 6p', '1p*4'] },
    compose: function (c) {
      c.on('drums'); var d = c.drums({ grooves: [{ kick: 'X.....x.x.......', snare: '....X.......X..g' }, { kick: 'X..x....x..x....', snare: '....X..g....X...' }, { kick: 'X.x....x.x......', snare: '....X.......X.g.' }, { kick: 'X...x.....x.x...', snare: '....X.....g.X...' }, { kick: 'X.........x.....', snare: '........X.......' }, { kick: 'X...X...X...X...', snare: '....x.......x..x' }, { kick: 'X.x.......x..x..', snare: '....X..x.x..X...' }, { kick: 'x..x..x...x...x.', snare: '....X...g...X...' }], tops: [{ hat: 'x.x.x.x.x.x.x.x.' }, { hat: 'xoxoxoxoxoxoxoxo' }, { ride: 'x...x.x.x...x.x.' }, { hat: 'x..xx..xx..xx.x.' }, { hat: '..x...x...x...x.', open: '..............x.' }, { hat: 'xxx.xxx.xxx.xxx.' }, { ride: 'x.x.x.x.x.x.x.x.', perc: 'x..x..x...x.x...' }], alt: [{ kick: 'X.....x.x..x....' }, { snare: '....X..g.g..X..x' }], more: [{ energy: .5, clap: '....o.......o...' }], fills: [{ from: 2, snare: '........x.xxX.XX' }, { from: 2, tom1: '........xxx.....', tom2: '...........xxxX.', kick: '........X...X...' }, { from: 3, snare: '............XXXX' }, { from: 2, snare: '........XggXggXx' }] });
      c.track({ name: 'Drums', ins: c.pick(['kit-rock', 'kit-deep', 'kit-lofi']), space: .2, vol: 1.1, notes: d });
      c.on('extra'); c.track({ role: 'drums', name: 'Shaker', ins: 'kit-hand', space: .2, pan: .35, vol: .7, enter: .3, notes: c.drums({ grooves: [{ shaker: 'xoxoxoxoxoxoxoxo' }, { shaker: 'x.ox.ox.x.ox.ox.' }, { shaker: '..x...x...x...x.' }, { shaker: 'x..x..x..x..x.x.' }, { shaker: '.xx..xx..xx..xx.' }], more: [{ busy: .5, perc: '...x..x....x..x.' }], crash: false }) });
      c.on('toms'); c.track({ role: 'drums', name: 'Low toms', ins: 'kit-epic', space: .3, pan: -.2, vol: .65, enter: .65, need: .45, notes: c.drums({ grooves: [{ tom2: 'x.....x.......x.', tom1: '..........x.....' }, { tom2: 'x..x..x.........', tom1: '..........x..x..' }, { tom2: '...x.......x....', tom1: '......x.......xx' }, { tom2: 'x...............', tom1: '...x..x..x..x...' }], crash: false }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-synth', tone: .6, vol: .85, notes: c.bass({ lo: 28, hi: 42, pats: ['r-......r-......', 'r---......r-....', 'r-....r-r-......', 'r-.r....r-.r....', 'r-....r-r-..r-o-', 'r-r-..o-..r-r-f-', 'r-rr..r-r-o-r-ro'], spread: 3, kick: d, gate: .8 }) });
    },
  });
  SL.style({
    id: 'hand-percussion', name: 'Hand drums', group: 'Beats', tip: 'Rolling hand drums with a thumb piano', bpm: 104, key: 7, keys: [7, 2, 0, 9], scale: 'pentatonic', moods: ['minorPentatonic', 'dorian', 'mixolydian', 'pentatonic'], start: { mood: .8, energy: .5, busy: .5 }, bars: 8,
    chords: { major: ['1 1 5 5', '1 6 1 5', '1 2 5 1', '6 6 1 5'], minor: ['1 1 7 7', '1 3 7 1', '1 4 1 7'] },
    compose: function (c) {
      c.on('drums'); c.track({ name: 'Hand drums', ins: 'kit-hand', space: .2, vol: 1, notes: c.drums({ grooves: [{ kick: 'X.....x.....', tom1: '..x..xx.x..x', tom2: '...o.....o..', shaker: 'x.xx.xx.xx.x' }, { kick: 'X....x...x..', tom1: '..xx..x.x.x.', snare: '......x.....', shaker: 'xooxooxooxoo' }, { kick: 'X.......x...', tom1: '..x.xx....xx', tom2: '......x.....', shaker: 'x.ox.ox.ox.o' }], alt: { tom1: '..x..x..xxxx' }, more: [{ busy: .5, perc: 'x.x.xx.x.x.x' }, { energy: .6, clap: '...x.....x..' }], less: ['tom2'], fills: [{ from: 2, tom1: '......xxxx..', tom2: '..........xx', snare: '...........X' }], crash: false }) });
      c.on('arp'); c.track({ role: 'arp', name: 'Thumb piano', ins: 'kalimba', space: .3, pan: -.2, vol: 1.35, notes: c.arp(c.voice({ lo: 60, hi: 76, n: 3 }), { rate: 3, shape: c.busy > .4 ? c.pick(['0.12.10.12.3', '02.1.20.31.2', '0.21.30.2.12']) : c.pick(['0..2..1..2..', '0..1.2...3..']), gate: 1.4, accent: 6 }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Flute', ins: 'flute', space: .4, pan: .2, vol: .8, enter: .35, notes: c.melody({ lo: 67, hi: 84, cells: ['x-----x-----', 'x--x--x-----', 'x-xx--x--x--', 'x-xx-xx-----', 'x-xx-xx-xx--'], ends: ['x--------...', 'x-xx-----...'], v: .7, gate: 1 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Low plucks', ins: 'bass-round', tone: .6, vol: .85, enter: .25, notes: c.bass({ lo: 31, hi: 45, pats: ['r-----------', 'r-----f-----', 'r----rf--o--'], v: .75 }) });
      c.on('extra'); c.track({ role: 'drums', name: 'Big drums', ins: 'kit-epic', space: .3, vol: .7, enter: .7, need: .4, notes: c.drums({ grooves: [{ kick: 'X.....x..x..', tom2: '...x.......x' }, { kick: 'X..x..x.....', tom2: '.........x.x' }], crash: false }) });
    },
  });
  SL.style({
    id: 'slow-jam', name: 'Slow jam', group: 'Beats', tip: 'Smooth chords and a lazy pocket', bpm: 66, key: 8, keys: [8, 1, 10, 3], scale: 'major', moods: ['minor', 'dorian', 'major'], start: { mood: .75, energy: .45, busy: .5, space: .55 }, push: .03, bars: 8,
    chords: { major: ['47 37 67 29', '19 47 37 67', '29 37 47 57', '47 57 37 67'], minor: ['19 49 77 37', '67 77 19 57', '49 19 67 77'] },
    compose: function (c) {
      c.on('drums', 'tops'); var d = c.drums({ grooves: [{ kick: 'X.....x...x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }, { kick: 'X.....xx........', snare: '....x.......x...', hat: 'xoxoxoxxxoxoxoxo' }, { kick: 'X..x......x..x..', snare: '....x.......x..g', hat: 'x.oox.o.x.oox.oo' }], more: [{ energy: .5, clap: '....o.......o...' }, { busy: .65, perc: '..x..x.....x..x.' }], fills: [{ from: 3, snare: '............x.xx' }, { from: 3, tom1: '............xx..', tom2: '..............x.' }], crash: false }); c.track({ id: 'drums', name: 'Drums', ins: 'kit-deep', space: .22, vol: .85, enter: .3, notes: c.rows(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') }); c.track({ id: 'tops', role: 'drums', name: 'Hats', ins: 'kit-deep', space: .22, vol: 0.77, notes: c.without(d, 'kick', 'snare', 'clap', 'tom1', 'tom2', 'crash') });
      c.on('chords'); c.track({ role: 'chords', name: 'Silky keys', ins: 'soft-keys', space: .4, vol: 0.95, notes: c.comp(c.voice({ lo: 53, hi: 72, n: 4, rootless: true }), c.byBusy(['x---------------', 'x---------..x---', 'x-----x-----x-x-']), { strum: .03, v: .7, gate: .97 }) });
      c.on('bass'); c.track({ role: 'bass', name: 'Bass', ins: 'bass-round', tone: .6, vol: 1, notes: c.bass({ lo: 29, hi: 43, pats: ['r-------..r-....', 'r-----r---f---a-', 'r--..rr---o-f-a-'], kick: d }) });
      c.on('lead'); c.track({ role: 'lead', name: 'Smooth lead', ins: 'lead-soft', space: .45, vol: .8, enter: .25, notes: c.melody({ lo: 65, hi: 82, cells: ['x-------x---....', '..x-x-x-----....', 'x--x--x-----....', 'x-xxx---..x-x---', 'xxx-x--x..xxx---'], ends: ['x---------......', 'x-xx------......'], v: .72, gate: .97, orn: .25 }) });
      c.on('extra'); c.track({ role: 'pad', name: 'Voices', ins: 'pad-choir', space: .5, vol: .75, enter: .55, need: .25, notes: c.hold(c.voice({ lo: 60, hi: 77, n: 3 }), { tie: 2 }) });
    },
  });
});
