/* Ready sounds for games, made with the makers in js/makers/game.js and the general maker "scratch". */
Soundloft.define('library/game', function (SL) {
  var group = '';
  function add(id, name, maker, settings, tags, tip, o) {
    o = o || {}; SL.ready({ id: id, name: name, group: group, maker: maker, settings: settings, seed: o.seed || 1, finish: o.finish, tags: tags, tip: tip });
  }
  function room(amount, size, more) { var f = { room: amount, roomSize: size }, k; for (k in more) f[k] = more[k]; return { finish: f }; }

  group = 'Pickups and rewards';
  add('coin', 'Coin', 'chime', { figure: 'rise', notes: 2, scale: 'major', note: 90, gap: .06, tone: 'coin', ring: .4 }, ['money', 'short'], 'Two quick rings of a bright metal coin');
  add('coin-pile', 'Pile of coins', 'chime', { figure: 'wander', notes: 11, scale: 'bright', note: 88, gap: .05, tone: 'coin', ring: .28, wobble: .1, glitter: .3 }, ['money'], 'A handful of coins that tumble together', { seed: 4 });
  add('gem', 'Gem', 'chime', { figure: 'arch', notes: 3, scale: 'dreamy', note: 83, gap: .07, tone: 'glass', ring: .8, glitter: .35 }, ['treasure'], 'Clear glassy notes with a small glitter');
  add('key-found', 'Key', 'chime', { figure: 'trill', notes: 3, scale: 'dark', note: 86, gap: .11, tone: 'coin', ring: .5, echo: .25 }, ['item'], 'A small metal key that jingles');
  add('heart', 'Heart', 'chime', { figure: 'rise', notes: 2, scale: 'major', note: 64, gap: .13, tone: 'soft', ring: .7, thump: .5, chord: .4 }, ['health', 'soft'], 'Warm and round, like getting your health back');
  add('power-up', 'Power up', 'warp', { note: 55, travel: 24, length: .7, curve: .1, arrive: .25, swarm: 3, spread: .55, flutter: .75, rate: 15, air: .1, buzz: .35 }, ['boost'], 'Bouncing tones that race upwards');
  add('level-up', 'Level up', 'chime', { figure: 'rise', notes: 6, scale: 'major', note: 60, gap: .075, tone: 'glow', ring: .5, chord: .9, glitter: .4, thump: .4 }, ['win'], 'A bright climb with a wide last chord', room(.25, .4));
  add('quest-done', 'Quest done', 'chime', { figure: 'spring', notes: 5, scale: 'bright', note: 67, gap: .16, tone: 'bell', ring: 1.6, chord: 1, glitter: .3, thump: .5, echo: .2 }, ['win', 'long'], 'Proud bells that end on a full chord', room(.3, .5));
  add('secret-found', 'Secret found', 'chime', { figure: 'leap', notes: 6, scale: 'mystery', note: 70, gap: .12, tone: 'glass', ring: .9, echo: .5 }, ['mystery'], 'Curious notes that hint at something hidden', room(.35, .6));
  add('gem-shower', 'Star shower', 'sparkle', { length: 1.6, busy: 32, climb: -14, note: 90, ring: .35, glass: .6 }, ['magic', 'treasure'], 'Tiny bells that rain down');
  add('not-enough', 'Not enough', 'chime', { figure: 'fall', notes: 3, scale: 'minor', note: 62, gap: .13, tone: 'pluck', ring: .3 }, ['fail'], 'A short, disappointed step down');

  group = 'Buttons and menus';
  add('ui-click', 'Click', 'button', { feel: 'plastic', note: 84, length: .04, click: .6, body: .25 }, ['button'], 'A crisp plastic button');
  add('ui-hover', 'Hover', 'button', { feel: 'soft', note: 86, length: .05, click: 0, body: 0 }, ['button', 'soft'], 'A light touch when passing over a button', { finish: { volume: .6 } });
  add('ui-open', 'Menu open', 'button', { feel: 'soft', note: 69, length: .13, click: .15, body: .3, taps: 3, gap: .05, step: 5 }, ['menu'], 'Three soft notes that open upwards');
  add('ui-close', 'Menu close', 'button', { feel: 'soft', note: 79, length: .11, click: .15, body: .4, taps: 3, gap: .05, step: -5 }, ['menu'], 'Three soft notes that fold back down');
  add('ui-error', 'Error', 'scratch', { shape: 'square', width: .35, note: 45, second: .8, secondKeys: 1, hold: .09, fall: .06, repeats: 2, gap: .16, bright: .55 }, ['no'], 'Two low buzzes that say no', { finish: { volume: .8 } });
  add('ui-confirm', 'Confirm', 'chime', { figure: 'rise', notes: 2, scale: 'major', note: 76, gap: .08, tone: 'soft', ring: .35, thump: .15 }, ['yes'], 'Two friendly notes that say yes', { finish: { volume: .75 } });
  add('ui-typing', 'Typing', 'button', { feel: 'plastic', note: 74, length: .035, click: .7, body: .35, taps: 12, gap: .12, uneven: .65 }, ['keyboard'], 'Quick fingers on a keyboard');
  add('ui-notice', 'Notification', 'chime', { figure: 'trill', notes: 2, scale: 'dreamy', note: 81, gap: .11, tone: 'bell', ring: .7 }, ['message'], 'A gentle two note message bell', { finish: { volume: .8 } });
  add('ui-slider', 'Slider tick', 'button', { feel: 'wood', note: 88, length: .02, click: .35, body: 0 }, ['tick'], 'One tiny notch of a slider', { finish: { volume: .6 } });
  add('ui-pop', 'Bubble tap', 'button', { feel: 'pop', note: 82, length: .07, click: .1, body: 0 }, ['button', 'fun'], 'A round little pop');

  group = 'Movement';
  add('jump', 'Jump', 'hop', {}, ['hero'], 'A quick springy hop with a bit of air');
  add('double-jump', 'Double jump', 'hop', { note: 60, height: 15, length: .24, kicks: 2, gap: .15, buzz: .25, air: .45, airTone: .65 }, ['hero'], 'Two hops, the second one higher');
  add('dash', 'Dash', 'hop', { tone: .12, note: 50, height: 18, length: .32, air: 1, airTone: .6, push: .6 }, ['hero', 'air'], 'A sharp rush of air');
  add('bounce', 'Bounce', 'hop', { note: 45, height: 12, length: .5, spring: .8, air: .05, push: .7, buzz: .1 }, ['spring', 'fun'], 'A springy boing');
  add('fall-down', 'Long fall', 'hop', { note: 84, height: -30, length: 1.3, tone: .8, buzz: .05, air: .35, airTone: .5, push: 0 }, ['fail', 'fun'], 'A whistle that drops and drops');
  add('glide-loop', 'Gliding', 'jet', { tone: .45, focus: .2, gusts: .45, gustRate: .7, rumble: .2, hiss: .15, flutter: .3 }, ['air', 'loop'], 'Air that streams past open wings');

  group = 'Weapons';
  add('laser-shot', 'Laser', 'laser', {}, ['shot'], 'A bright beam that falls fast');
  add('laser-burst', 'Laser burst', 'laser', { note: 92, drop: 30, length: .12, shots: 5, gap: .085, buzz: .3, punch: .3, snap: .4 }, ['shot', 'fast'], 'Five quick shots in a row');
  add('laser-cannon', 'Laser cannon', 'laser', { note: 74, drop: 46, snap: .6, length: .95, buzz: .75, body: .9, fizz: .35, punch: 1, echo: .3 }, ['shot', 'heavy'], 'A heavy beam with a deep kick');
  add('plasma-shot', 'Plasma', 'laser', { note: 66, drop: 20, snap: .25, length: .45, buzz: .55, body: .7, fizz: .85, punch: .6 }, ['shot'], 'A hot, hissing ball of plasma');
  add('explosion-small', 'Small explosion', 'explosion', { size: .18, rumble: .25, debris: .4, fire: .15, crack: .7, body: .5 }, ['blast', 'short'], 'A quick bang with bits flying');
  add('explosion-big', 'Big explosion', 'explosion', { size: .95, rumble: .75, debris: .5, fire: .6, crack: .6, body: .9, grit: .5 }, ['blast', 'heavy'], 'A huge blast that shakes the ground');
  add('explosion-far', 'Far explosion', 'explosion', { size: .85, rumble: .8, debris: .1, fire: .2, distance: .75, body: .8 }, ['blast', 'far'], 'A dull boom behind the hills');
  add('bubble-blaster', 'Bubble blaster', 'bubble-blaster', {}, ['fun'], 'Wobbly bubbles that pop');
  add('stun-spores', 'Stun spores', 'poof', { size: .5, length: .9, soft: .3, powder: .7, pop: .5, daze: .55, twinkle: .3 }, ['fun', 'cloud'], 'A soft puff of dizzy powder', { seed: 3 });

  group = 'Magic';
  add('spell-cast', 'Cast spell', 'spell', { kind: 'light', charge: .35, tail: .9, power: .55, note: 67 }, ['cast'], 'Light that gathers and bursts free', room(.2, .4));
  add('spell-heal', 'Heal', 'spell', { kind: 'light', charge: .1, tail: 1.8, power: 0, weight: .15, glow: .9, dust: .7, swirl: .15, note: 60 }, ['health', 'soft'], 'A warm chord with rising sparkles', room(.3, .5));
  add('spell-shield', 'Shield', 'spell', { kind: 'wind', charge: .15, tail: 1.3, power: .5, weight: .8, glow: .8, dust: .3, swirl: .6, note: 52 }, ['guard'], 'A humming dome that closes around you', room(.2, .3));
  add('spell-freeze', 'Freeze', 'spell', { kind: 'ice', charge: .2, tail: 1.5, power: .35, weight: .15, glow: .35, dust: .9, swirl: .1, note: 74 }, ['ice'], 'Ice that cracks and spreads', room(.25, .4));
  add('spell-fire', 'Fire spell', 'spell', { kind: 'fire', charge: .4, tail: 1.3, power: .8, weight: .6, glow: .2, dust: .7, swirl: .2, note: 50 }, ['fire'], 'Flames that roar out of your hands');
  add('spell-curse', 'Curse', 'spell', { kind: 'shadow', charge: .9, tail: 1.8, power: .5, weight: .6, glow: .8, dust: .6, swirl: .6, note: 47 }, ['dark'], 'Sour voices that sink into the ground', room(.35, .6));
  add('lightning-zap', 'Lightning zap', 'zap', {}, ['storm', 'short'], 'One sharp crack and sparks');
  add('portal', 'Portal', 'portal', {}, ['loop', 'gate'], 'A swirling gate that hums');
  add('portal-dark', 'Dark portal', 'portal', { note: 33, swirl: .3, depth: .8, pull: .6, unease: .9, edge: .6, glow: .25, air: .6 }, ['loop', 'dark'], 'A sour gate that breathes', { seed: 5 });
  add('fairy-dust', 'Fairy dust', 'sparkle', { steady: true, busy: 9, note: 86, spread: 20, scale: 'dreamy', ring: .7, glass: .35, air: .2 }, ['loop', 'soft'], 'Little stars that never stop twinkling');
  add('teleport', 'Teleport', 'warp', {}, ['travel'], 'You dissolve, rush upwards and land');
  add('time-slow', 'Slow time', 'warp', { note: 74, travel: -40, length: 1.7, curve: 0, arrive: .3, swarm: 5, spread: .35, flutter: .35, rate: 8, air: .3, buzz: .3 }, ['time'], 'The whole world winds down');

  group = 'Machines';
  add('engine-idle', 'Engine idle', 'engine', {}, ['loop', 'car'], 'A car that waits with its engine on');
  add('engine-fast', 'Engine at speed', 'engine', { speed: .68, cylinders: 4, size: .4, rough: .12, open: .6, metal: .15, air: .4, whine: .25, grit: .45 }, ['loop', 'car', 'race'], 'Full speed on an open road');
  add('engine-truck', 'Truck', 'engine', { speed: .1, cylinders: 6, size: 1, rough: .4, open: .35, metal: .55, air: .3, whine: .1, grit: .35 }, ['loop', 'heavy'], 'A heavy, rattling truck', { seed: 3 });
  add('engine-rev', 'Revving engine', 'engine', { speed: .2, cylinders: 2, size: .35, rough: .3, open: .85, rev: .8, metal: .2, grit: .4 }, ['loop', 'bike'], 'A motorbike that wants to go');
  add('hum-soft', 'Soft hum', 'hum', { note: 38, buzz: .08, thick: .5, whine: 0, air: .15, throb: .12, rate: .3 }, ['loop', 'calm'], 'A quiet, round hum');
  add('hum-power', 'Power box', 'hum', { note: 35, buzz: .75, thick: .5, whine: .1, air: .05, rattle: .35 }, ['loop', 'electric'], 'An electric box that buzzes');
  add('fridge', 'Fridge', 'hum', { note: 34, buzz: .22, thick: .25, whine: .02, air: .45, throb: .06, rate: 2, rattle: .15 }, ['loop', 'home'], 'A kitchen fridge at night');
  add('fan', 'Fan', 'rotor', { rate: 24, chop: .18, thump: .12, air: .8, uneven: .2, motor: .1, note: 47, turbine: 0, distance: .25 }, ['loop', 'home'], 'A desk fan that turns');
  add('helicopter', 'Helicopter', 'rotor', { rate: 12, chop: .75, thump: .9, air: .6, uneven: .1, motor: .12, note: 60, turbine: .35, distance: .12 }, ['loop', 'flying'], 'Blades that slap the air overhead');
  add('drone-small', 'Small drone', 'rotor', { rate: 105, chop: .45, thump: .25, air: .3, uneven: .25, motor: .6, note: 81, turbine: .05, distance: 0 }, ['loop', 'flying'], 'A toy drone that hovers');
  add('elevator', 'Elevator', 'motor', { steady: true, note: 40, load: .08, buzz: .2, gears: .3, rush: .35, muffle: .5 }, ['loop', 'ride'], 'A lift that glides between floors');
  add('drill', 'Drill', 'motor', { steady: false, length: 1.8, spin: .2, note: 57, load: .45, buzz: .75, gears: .6, grind: .85, rush: .3, muffle: 0, stop: .3 }, ['tool'], 'A drill that bites into a wall');
  add('steam-vent', 'Steam', 'jet', { steady: false, length: 1.6, burst: .9, gusts: .15, tone: .78, focus: .15, hiss: .7, rumble: .15, whistle: .1 }, ['hiss'], 'Hot steam let out all at once');
  add('conveyor', 'Conveyor belt', 'machine', { pace: 1.2, strokes: 6, loose: .5, knock: .6, note: 62, ringy: .25, whir: .05, whirNote: 55, hiss: 0, belt: .7 }, ['loop', 'factory'], 'Rollers that carry boxes along', { seed: 3 });
  add('generator', 'Generator', 'engine', { speed: .28, cylinders: 1, size: .55, rough: .2, open: .25, metal: .6, air: .2, whine: .3, grit: .3 }, ['loop', 'power'], 'A small generator that thumps away');
  add('printer', 'Printer', 'machine', { pace: 1.4, strokes: 3, loose: .1, knock: .35, note: 76, ringy: .1, whir: .9, whirNote: 76, hiss: .05, belt: .25 }, ['loop', 'office'], 'A printer sliding back and forth');
  add('factory-press', 'Factory press', 'machine', { pace: .7, strokes: 2, loose: .05, knock: 1, note: 48, ringy: .7, whir: .25, whirNote: 57, hiss: .7, belt: .3 }, ['loop', 'factory'], 'Heavy steel, then a sigh of steam', room(.2, .5));

  group = 'Sci-fi';
  add('computer-beeps', 'Computer beeps', 'computer', {}, ['loop', 'computer'], 'A thinking machine from the future');
  add('scanner', 'Scanner', 'scanner', {}, ['loop', 'beam'], 'A beam that sweeps and pings');
  add('radar', 'Radar', 'scanner', { rate: .4, note: 74, reach: 0, beam: .06, shine: .1, grain: 0, ping: 1, hum: .35 }, ['loop', 'ship'], 'Lonely pings in the deep', room(.35, .7));
  add('ship-hum', 'Spaceship hum', 'hum', { note: 29, buzz: .28, thick: .9, whine: .06, air: .5, throb: .25, rate: .4, sweep: .25 }, ['loop', 'ship'], 'The inside of a ship in deep space');
  add('forcefield', 'Force field', 'hum', { note: 45, buzz: .45, thick: .8, whine: .25, air: .1, throb: .35, rate: 5, sweep: .85 }, ['loop', 'electric'], 'A shimmering wall of energy');
  add('alarm-red', 'Red alert', 'alarm', { pattern: 'whoop', note: 62, jump: 12, rate: 1.1, harsh: .6, horn: .6, hall: .4 }, ['loop', 'danger'], 'A rising siren in an empty corridor');
  add('alarm-beep', 'Warning beeps', 'alarm', { pattern: 'triple', note: 84, jump: 0, rate: 1, harsh: .35, horn: .3, hall: .1, pause: .2 }, ['loop', 'danger'], 'Three beeps, again and again');
  add('robot-talk', 'Robot talk', 'computer', { steady: false, length: 1.5, pace: 9, rests: .2, repeat: .1, note: 82, range: 20, glide: .95, hold: .75, buzz: .1, hum: 0 }, ['robot', 'fun'], 'A little robot that whistles its answer', { seed: 6 });
  add('hologram', 'Hologram', 'scanner', { rate: 3, note: 76, reach: 7, back: true, beam: .7, shine: .6, grain: .15, ping: 0, flicker: .7, hum: .4 }, ['loop', 'light'], 'A flickering picture made of light');
  add('airlock', 'Airlock', 'space-door', { length: 1.4, size: .8, lock: .8, hiss: .9, motor: .5, note: 43, slide: .35 }, ['door', 'ship'], 'Bolts, hiss, and a heavy door', room(.2, .4));
  add('door-slide', 'Sliding door', 'space-door', { length: .35, size: .15, lock: .25, hiss: .7, motor: .35, note: 64, slide: .3, beep: .5 }, ['door'], 'A quick automatic door');

  group = 'Creatures';
  add('slime-squish', 'Slime', 'slime', {}, ['wet', 'fun'], 'A wobbly blob that squishes');
  add('slime-gulp', 'Gulp', 'slime', { size: .6, length: .45, wet: .3, stretch: -14, bubbles: .8, sticky: .1, slap: .15, body: .9 }, ['wet', 'fun'], 'Something swallowed in one go', { seed: 2 });
  add('critter-squeak', 'Critter squeak', 'creature', { size: .06, length: .11, calls: 2, gap: .05, rough: .05, growl: 0, breath: .08, bend: 5, arch: 6, mouth: .6 }, ['small', 'cute'], 'Two tiny surprised squeaks');
  add('growl-big', 'Big growl', 'creature', { size: .82, length: 1.9, rough: .6, growl: .85, breath: .35, mouth: .3, bend: -4, arch: 2 }, ['danger'], 'A low warning from something large', room(.15, .4));
  add('roar-dragon', 'Dragon roar', 'creature', { size: .9, tune: 7, length: 2.6, rough: .85, growl: .35, breath: .6, mouth: 1, bend: -9, arch: 8 }, ['danger', 'boss'], 'A giant throat, wide open', room(.3, .7, { seed: 2 }));
  add('critter-poof', 'Critter poof', 'poof', { size: .3, length: .35, pop: .7, powder: .3, twinkle: .5, soft: .15 }, ['cute', 'cloud'], 'A small creature vanishes in smoke');
  add('critter-scurry', 'Scurry away', 'scurry', { length: 1.1, squeaks: .35 }, ['small', 'cute'], 'Little feet that run off', { seed: 2 });
  add('ghost-moan', 'Ghost', 'voice', { figure: 'arch', notes: 7, note: 57, scale: 'minor', gap: .4, slide: 1, split: 0, vowel: 'oo', breath: .6, vibrato: .8, size: .55 }, ['spirit'], 'A lost spirit that slides through the air', room(.5, .7));
  add('insect-boss', 'Insect boss', 'insect', {}, ['loop', 'boss'], 'Huge wings and hungry jaws');

  group = 'Voices';
  add('humming', 'Humming', 'voice', { figure: 'wander', notes: 9, note: 60, gap: .42, vowel: 'mm', split: .35, slide: .35, vibrato: .35, breath: .1, size: .4 }, ['calm'], 'Somebody hums a little made up tune', { seed: 7, finish: { room: .15, roomSize: .3 } });
  add('choir-ah', 'Choir ah', 'voice', { steady: true, figure: 'arch', notes: 3, note: 53, scale: 'major', gap: 3, vowel: 'ah', singers: 10, split: 0, slide: .25, breath: .25, vibrato: .4 }, ['loop', 'choir'], 'Many singers on one open vowel', room(.35, .7));
  add('crowd-murmur', 'Crowd murmur', 'crowd', {}, ['loop', 'people'], 'People chatting all around you');
  add('babble-giggle', 'Giggly babble', 'voice', { figure: 'wander', notes: 11, note: 72, gap: .15, babble: .4, split: .9, laugh: .85, slide: .3, size: .08, breath: .15, vibrato: 0 }, ['cute', 'talk'], 'A tiny happy voice with no real words', { seed: 3 });
  add('whisper-wind', 'Whispering wind', 'voice', { steady: true, figure: 'wander', notes: 8, note: 57, scale: 'dark', gap: 1.1, babble: 1, split: .7, slide: .6, breath: 1, size: .5, singers: 3 }, ['loop', 'spirit'], 'Breath that almost says something', room(.35, .6));
  add('robot-babble', 'Robot babble', 'voice', { figure: 'leap', notes: 9, note: 45, scale: 'minor', gap: .15, babble: 1, split: .7, slide: 0, robot: .9, breath: 0, vibrato: 0 }, ['robot', 'talk'], 'A flat metal voice with no real words', { seed: 2 });
  add('character-talk', 'Character talk', 'voice', { figure: 'wander', notes: 9, note: 57, scale: 'dark', gap: .16, babble: 1, split: .75, slide: .5, size: .55, breath: .15, vibrato: 0 }, ['talk'], 'A friendly mumble for speech bubbles', { seed: 9 });

  group = 'Horror';
  add('dread-drone', 'Creepy drone', 'dread', {}, ['loop', 'dark'], 'A room that feels wrong');
  add('heartbeat', 'Heartbeat', 'heartbeat', {}, ['loop', 'body'], 'Your own heart in the dark');
  add('heartbeat-panic', 'Panic heartbeat', 'heartbeat', { rate: 2.3, heavy: .5, close: .6, blood: .4, breath: .55, skip: .2 }, ['loop', 'body'], 'A racing heart and quick breaths');
  add('stinger-scare', 'Scare stinger', 'stinger', {}, ['shock'], 'Shrieking strings and a slam', room(.3, .6));
  add('stinger-creep', 'Creeping shock', 'stinger', { rise: 1.8, tail: 2, note: 64, voices: 11, clash: 1, shake: .8, slide: 3, slam: .8 }, ['shock', 'long'], 'It crawls closer, then strikes', room(.3, .7));
  add('scrape-metal', 'Scraping metal', 'metal-scrape', {}, ['rust'], 'Claws dragged over steel', room(.3, .6));
  add('hull-groan', 'Groaning hull', 'metal-scrape', { length: 3, note: 50, move: -5, chatter: .7, rate: 9, ringy: .8, rust: .1, squeal: .15, weight: .7 }, ['ship', 'heavy'], 'An old ship under too much weight', room(.45, .8));
  add('ghost-box', 'Ghost music box', 'chime', { figure: 'wander', notes: 12, scale: 'dark', note: 81, gap: .42, tone: 'box', ring: 1.8, wobble: .75, echo: .2 }, ['toy', 'long'], 'A broken toy that plays by itself', { seed: 11, finish: { room: .4, roomSize: .55 } });

  group = 'Retro';
  add('retro-coin', 'Retro coin', 'scratch', { shape: 'square', width: .25, note: 79, jump: 9, jumpAt: .18, hold: .06, fall: .3, retro: .1 }, ['money', 'console'], 'A square little ding in two steps');
  add('retro-jump', 'Retro jump', 'scratch', { shape: 'square', width: .3, note: 52, slide: 20, bend: .1, hold: .08, fall: .14, retro: .15 }, ['hero', 'console'], 'A buzzy hop from an old console');
  add('retro-laser', 'Retro laser', 'scratch', { shape: 'square', width: .2, note: 96, slide: -42, bend: .35, hold: .02, fall: .2, retro: .2 }, ['shot', 'console'], 'A chirp that falls to the floor');
  add('retro-boom', 'Retro explosion', 'scratch', { shape: 'noise', note: 88, slide: -40, bend: .4, hold: .08, fall: .7, punch: .6, retro: .55, bright: .9 }, ['blast', 'console'], 'Crunchy noise that tumbles down');
  add('retro-power', 'Retro power up', 'chime', { figure: 'leap', notes: 10, scale: 'major', note: 60, gap: .055, tone: 'chip', ring: .12, retro: .15 }, ['boost', 'console'], 'Square notes that climb in zigzags');
  add('retro-hurt', 'Retro hurt', 'scratch', { shape: 'saw', note: 62, slide: -22, bend: .1, hiss: .35, hold: .05, fall: .16, wobble: 3, wobbleRate: 34, retro: .4 }, ['hit', 'console'], 'A rough, painful buzz');
  add('retro-over', 'Retro game over', 'chime', { figure: 'fall', notes: 6, scale: 'dark', note: 69, gap: .19, tone: 'chip', ring: .4, retro: .15, wobble: .15 }, ['fail', 'console'], 'Square notes that walk down the stairs');
  add('retro-select', 'Retro select', 'scratch', { shape: 'square', width: .5, note: 76, jump: 5, jumpAt: .5, hold: .05, fall: .04, retro: .1 }, ['menu', 'console'], 'A tiny two step blip', { finish: { volume: .7 } });
});
