/* Ready sounds for weather, water, fire, animals and places. */
Soundloft.define('library/nature', function (SL) {
  function add(group, list) { list.forEach(function (e) { SL.ready({ id: e[0], name: e[1], group: group, maker: e[2], settings: e[3], tags: e[4].split(' '), tip: e[5], seed: e[6] || 1, finish: e[7] }); }); }

  add('Weather', [
    ['wind-soft', 'Soft breeze', 'wind', { strength: .14, gusts: .55, pace: .2, deep: .2, trees: .12 }, 'wind calm air loop', 'A light breeze that comes and goes'],
    ['wind-gale', 'Gale', 'wind', { strength: .95, gusts: .6, pace: .55, deep: .8, whistle: .2, note: 82, trees: .15 }, 'wind storm strong loop', 'A roaring storm wind with heavy buffeting'],
    ['wind-whistle', 'Whistling wind', 'wind', { strength: .5, gusts: .75, pace: .35, deep: .3, whistle: .9, note: 91 }, 'wind lonely eerie loop', 'Wind whistling around wires and corners'],
    ['wind-trees', 'Wind in trees', 'wind', { strength: .35, gusts: .75, pace: .3, deep: .25, trees: .95 }, 'wind forest leaves loop', 'Big soft gusts hissing through a treetop'],
    ['wind-gap', 'Wind through a gap', 'wind', { strength: .4, gusts: .7, pace: .3, deep: .2, moan: 1, note: 82, whistle: .08 }, 'wind haunted house door loop', 'A hollow moan under an old door'],
    ['snow-wind', 'Snow wind', 'wind', { strength: .5, gusts: .7, pace: .4, deep: .4, grit: .85, whistle: .16, note: 92 }, 'snow cold winter loop', 'Cold wind blowing dry snow along the ground'],
    ['blizzard', 'Blizzard', 'wind', { strength: .9, gusts: .5, pace: .7, deep: .65, grit: .8, whistle: .4, moan: .25, note: 86 }, 'snow storm cold strong loop', 'A white-out with howling wind and driven snow'],
    ['sandstorm', 'Sandstorm', 'wind', { strength: .75, gusts: .45, pace: .6, deep: .75, grit: 1, note: 70, moan: .2 }, 'desert sand storm loop', 'Heavy wind loaded with hissing sand', 4],
    ['rain-drizzle', 'Drizzle', 'rain', { heavy: .16, drop: .1, near: .5, wash: .35, bright: .6, swell: .2 }, 'rain calm soft loop', 'Fine thin rain with small quiet drops'],
    ['rain-light', 'Light rain', 'rain', { heavy: .34, drop: .35, near: .6, wash: .45, bright: .5 }, 'rain calm loop', 'Gentle rain with single drops close to you'],
    ['rain-heavy', 'Heavy rain', 'rain', { heavy: .85, drop: .65, near: .5, wash: .8, bright: .45, swell: .35 }, 'rain storm strong loop', 'A thick downpour all around'],
    ['rain-roof', 'Rain on a roof', 'rain', { heavy: .5, drop: .5, surface: 'roof', near: .75, wash: .35, bright: .35, gutter: .2 }, 'rain indoors cozy loop', 'Drops drumming on the roof above you'],
    ['rain-tin', 'Rain on a tin roof', 'rain', { heavy: .42, drop: .55, surface: 'tin', near: .8, wash: .3, bright: .45 }, 'rain metal shed loop', 'Bright ringing drops on sheet metal'],
    ['rain-leaves', 'Rain on leaves', 'rain', { heavy: .45, drop: .55, surface: 'leaves', near: .8, wash: .45, bright: .4, gutter: .1 }, 'rain forest jungle loop', 'Soft pattering in a wet forest'],
    ['rain-tent', 'Rain on a tent', 'rain', { heavy: .42, drop: .5, surface: 'tent', near: .85, wash: .25, bright: .35 }, 'rain camping cozy loop', 'Drops thudding on stretched cloth over your head'],
    ['rain-puddles', 'Rain in puddles', 'rain', { heavy: .36, drop: .5, surface: 'puddles', near: .85, wash: .3, bright: .5 }, 'rain water street loop', 'Plinking drops landing in standing water'],
    ['rain-window', 'Rain on a window', 'rain', { heavy: .38, drop: .45, surface: 'window', near: .7, wash: .4, bright: .15, swell: .6 }, 'rain indoors calm loop', 'Rain tapping the glass, heard from inside'],
    ['rain-after', 'After the rain', 'rain', { heavy: .02, drop: .6, surface: 'puddles', near: .35, wash: .04, gutter: .9 }, 'rain drip calm loop', 'The last drips falling from the gutter'],
    ['hail-stones', 'Hailstorm', 'hail', { amount: .6, stone: .55, bounce: .6, surface: 'stone' }, 'ice storm loop', 'Ice bouncing hard off stone'],
    ['sleet', 'Sleet', 'hail', { amount: .7, stone: .05, bounce: .1, surface: 'grass', wash: .75, wet: .5 }, 'ice rain cold loop', 'Tiny ice grains mixed with rain'],
    ['thunder-far', 'Far thunder', 'thunder', { distance: .88, crack: .1, claps: .55, length: .75, deep: .8, echo: .55 }, 'storm rumble low', 'A long low roll from beyond the hills', 3],
    ['thunder-storm', 'Rolling thunder', 'thunder', { distance: .5, crack: .35, claps: .85, length: .7, deep: .6, echo: .5 }, 'storm rumble', 'A strike with several bangs inside the roll', 5],
    ['thunder-close', 'Close thunder', 'thunder', { distance: .06, crack: .95, claps: .6, length: .45, deep: .55, echo: .4 }, 'storm crack loud', 'A tearing crack right above you, then the boom', 2],
  ]);

  add('Nature', [
    ['leaves-rustle', 'Rustling leaves', 'leaves', { amount: .5, gusts: .7, pace: .35, dry: .3, hush: .55 }, 'tree wind calm loop', 'Green leaves stirring in a light wind'],
    ['leaves-dry', 'Dry autumn leaves', 'leaves', { amount: .4, gusts: .75, pace: .5, dry: .95, size: .5, hush: .2, twigs: .15 }, 'autumn crisp loop', 'Crisp dead leaves skittering over the ground'],
    ['grass-sway', 'Tall grass', 'leaves', { amount: .7, gusts: .7, pace: .2, dry: .15, size: .02, hush: .85, twigs: 0 }, 'meadow field wind loop', 'Fine grass hissing as it bends'],
    ['bush-brush', 'Through a bush', 'leaves', { steady: false, amount: .7, pace: .6, dry: .45, size: .5, hush: .4, twigs: .5 }, 'move hide stealth', 'Something pushes quickly through a bush'],
  ]);

  add('Water', [
    ['stream', 'Forest stream', 'stream', { flow: .45, size: .4, babble: .8, gulp: .35, rush: .25, splash: .25 }, 'river calm brook loop', 'Clear water babbling over stones'],
    ['trickle', 'Thin trickle', 'stream', { flow: .12, size: .15, babble: 1, gulp: .1, rush: .05, deep: 0, splash: .05 }, 'spring small calm loop', 'A little thread of water, high and tinkling'],
    ['fountain', 'Garden fountain', 'stream', { flow: .7, size: .22, babble: .75, gulp: .1, rush: .45, deep: 0, splash: .6 }, 'garden town plaza loop', 'Bright water splashing into a basin'],
    ['river', 'Wide river', 'stream', { flow: .8, size: .65, babble: .45, gulp: .45, rush: .55, deep: .6, splash: .3 }, 'water big loop', 'A broad river sliding past'],
    ['waterfall-small', 'Small waterfall', 'waterfall', { power: .25, deep: .12, spray: .4, splash: .7, pool: .7 }, 'water calm garden loop', 'A thin fall splashing into a pool'],
    ['waterfall-big', 'Great waterfall', 'waterfall', { power: .95, deep: .9, spray: .5, splash: .3, pool: .2 }, 'water roar cliff loop', 'A huge roaring curtain of water'],
    ['waves-lake', 'Lake shore', 'waves', { size: .12, pace: 1.9, breaking: .15, foam: .12, pebbles: .08, lap: .95, sea: .18 }, 'lake calm lapping loop', 'Small ripples lapping at the edge'],
    ['waves-beach', 'Sandy beach', 'waves', { size: .5, pace: 5.5, breaking: .5, foam: .7, pebbles: 0, lap: .12, sea: .3 }, 'sea calm summer loop', 'Easy waves rolling up the sand'],
    ['waves-storm', 'Stormy sea', 'waves', { size: 1, pace: 3.8, breaking: .95, foam: .8, pebbles: .15, lap: .1, sea: .85 }, 'sea storm strong loop', 'Big breakers crashing close together'],
    ['underwater', 'Underwater', 'bubbles', { amount: .35, size: .6, string: .6, fizz: .1, hum: .85, muffle: .75 }, 'sea dive deep loop', 'Deep pressure with bubbles drifting up'],
    ['bubble-pot', 'Bubbling pot', 'bubbles', { amount: 1, size: .55, string: .85, fizz: .25, hum: .1, muffle: .15 }, 'cauldron brew cook loop', 'A thick brew boiling and gulping'],
    ['cave-drips', 'Cave drips', 'drips', { rate: 1.1, spots: 5, note: 84, echo: .75, size: .75, air: .25 }, 'cave dark echo loop', 'Lonely drops ringing in a big cave'],
    ['tap-drip', 'Dripping tap', 'drips', { rate: 1, spots: 1, note: 88, uneven: .03, echo: .2, size: .15, air: 0 }, 'kitchen sink house loop', 'One steady drop into a sink'],
    ['sewer', 'Sewer tunnel', 'drips', { rate: 2.6, spots: 7, note: 76, echo: .85, size: .5, air: .5, trickle: .7 }, 'tunnel dark city loop', 'Drips and a dirty trickle in a long pipe'],
  ]);

  add('Fire', [
    ['campfire', 'Campfire', 'fire', { crackle: .5, snap: .4, pops: .3, sizzle: .2, roar: .28, flutter: .5, draft: .3 }, 'camp cozy calm loop', 'Wood snapping over small soft flames'],
    ['fireplace', 'Fireplace', 'fire', { crackle: .3, snap: .7, pops: .45, sizzle: .1, roar: .4, flutter: .3, draft: .15 }, 'indoors cozy calm loop', 'Thick logs popping now and then'],
    ['torch', 'Torch', 'fire', { crackle: .12, snap: .2, pops: 0, sizzle: .15, roar: .6, flutter: 1, draft: .6 }, 'dungeon wall light loop', 'A small flame flapping in the draft'],
    ['fire-big', 'Big blaze', 'fire', { crackle: .85, snap: .6, pops: .8, sizzle: .35, roar: 1, flutter: .5, draft: .8 }, 'burning house danger loop', 'A roaring fire eating through timber'],
  ]);

  add('Animals', [
    ['birds-morning', 'Morning chorus', 'birds', { count: 8, busy: .75, note: 100, lively: .55, distance: .35, echo: .4 }, 'birds forest dawn loop', 'Many birds greeting the day', 3],
    ['birds-garden', 'Garden birds', 'birds', { count: 4, busy: .4, note: 102, lively: .6, mix: 'small', distance: .15, echo: .15 }, 'birds calm day loop', 'A few little birds close by', 2],
    ['bird-chirp', 'Bird chirp', 'bird', { song: 'chirp', note: 101, notes: 2, speed: .6 }, 'bird small', 'Two quick chirps'],
    ['bird-whistle', 'Songbird phrase', 'bird', { song: 'whistle', note: 98, notes: 6, wide: .55, speed: .5, echo: .35 }, 'bird song calm', 'A clear whistled phrase with a twitter at the end', 4],
    ['dove', 'Dove', 'bird', { song: 'coo', note: 97, notes: 5, speed: .45, rough: .1, echo: .2 }, 'bird soft calm', 'Soft round cooing'],
    ['woodpecker', 'Woodpecker', 'bird', { song: 'peck', note: 97, notes: 5, speed: .5, echo: .45, distance: .25 }, 'bird forest wood', 'A fast drum roll on a hollow trunk'],
    ['seagull', 'Seagull', 'big-bird', { kind: 'gull', calls: 5, pace: .5, rough: .4 }, 'bird sea beach', 'Crying gull over the water, made in code'],
    ['crow', 'Crow', 'big-bird', { kind: 'crow', calls: 3, pace: .5, rough: .6 }, 'bird dark field', 'Three hoarse caws'],
    ['hawk', 'Hawk cry', 'big-bird', { kind: 'hawk', calls: 1, pace: .4, rough: .55, distance: .3, echo: .45 }, 'bird canyon desert', 'One long falling scream from high up'],
    ['duck', 'Duck', 'big-bird', { kind: 'duck', calls: 5, pace: .5, rough: .4 }, 'bird pond farm', 'Quacks that get softer'],
    ['rooster', 'Rooster', 'big-bird', { kind: 'rooster', calls: 1, pace: .5, rough: .45, echo: .25 }, 'bird farm morning', 'A morning crow from the farmyard'],
    ['owl', 'Owl', 'owl', { call: 'hoot', note: 65, hoots: 4, pace: .4, echo: .5, distance: .3 }, 'night bird forest', 'Four soft hoots in the dark'],
    ['owl-screech', 'Screech owl', 'owl', { call: 'screech', note: 73, hoots: 1, pace: .6, breath: .6, echo: .35 }, 'night bird scary', 'A harsh rasping scream'],
    ['wolf-howl', 'Wolf howl', 'howl', { note: 69, length: 3.4, bend: .5, waver: .35, distance: .4, echo: .6 }, 'night wild lonely', 'One long howl over the hills'],
    ['wolf-pack', 'Wolf pack', 'howl', { note: 68, length: 3.2, pack: 5, waver: .6, distance: .5, echo: .65 }, 'night wild danger', 'Several voices joining in one by one', 3],
    ['dog-bark', 'Dog bark', 'bark', { size: .55, count: 2, gap: .28, rough: .4 }, 'pet yard', 'Two barks from a middle-sized dog'],
    ['dog-small', 'Small dog', 'bark', { size: .1, count: 4, gap: .16, rough: .25 }, 'pet yappy', 'Quick yapping from a tiny dog'],
    ['dog-big', 'Guard dog', 'bark', { size: .95, count: 3, gap: .36, rough: .75, echo: .35 }, 'pet danger', 'Deep angry barks in a yard'],
    ['dog-growl', 'Dog growl', 'bark', { mode: 'growl', size: .8, rough: .7, count: 3 }, 'pet danger warn', 'A low warning growl'],
    ['cat-meow', 'Cat meow', 'meow', { mode: 'meow', length: .8, size: .45 }, 'pet house', 'A single meow, made in code'],
    ['cat-purr', 'Cat purr', 'meow', { mode: 'purr', length: 1.2, size: .5 }, 'pet cozy calm loop', 'A steady purr, breathing in and out'],
    ['cat-hiss', 'Cat hiss', 'meow', { mode: 'hiss', length: .7, size: .4, rough: .5 }, 'pet angry', 'A sharp warning hiss'],
    ['cow', 'Cow', 'farm', { kind: 'cow', length: .6 }, 'farm field', 'A long low moo'],
    ['sheep', 'Sheep', 'farm', { kind: 'sheep', length: .5, shake: .6 }, 'farm field', 'A trembling bleat'],
    ['horse', 'Horse', 'farm', { kind: 'horse', length: .55, shake: .6, rough: .35 }, 'farm ride', 'A whinny that shakes on the way down'],
    ['crickets-night', 'Night crickets', 'crickets', { count: 6, rate: 2.2, pulses: 3, field: .4, air: .3 }, 'night summer calm loop', 'Crickets chirping in the warm dark'],
    ['cricket-one', 'One cricket', 'crickets', { count: 1, rate: 1.4, pulses: 4, steady: .8, field: 0, air: .1 }, 'night quiet awkward loop', 'A single cricket in a silent room'],
    ['cicadas', 'Cicadas', 'cicadas', { count: 4, swell: .65, heat: .4 }, 'summer heat day loop', 'Buzzing that swells in the midday heat'],
    ['frogs-pond', 'Pond frogs', 'frogs', { kind: 'ribbit', count: 5, busy: .5 }, 'night swamp water loop', 'Frogs answering each other'],
    ['bullfrog', 'Bullfrog', 'frogs', { kind: 'bull', count: 2, busy: .35, shift: -1, rough: .5 }, 'swamp low loop', 'Deep slow croaks'],
    ['bees', 'Bee swarm', 'flyer', { count: 10, note: 57, bright: .45, wander: .5, pass: .35, pace: .5, rest: 0 }, 'hive garden danger loop', 'A busy cloud of bees'],
    ['flies', 'Flies', 'flyer', { count: 3, note: 55, bright: .7, wander: .8, pass: .8, pace: .75, rest: .4 }, 'swamp dirty loop', 'Restless flies around your head', 2],
    ['mosquito', 'Mosquito', 'flyer', { count: 1, note: 81, bright: .3, wander: .3, pass: .85, pace: .3, rest: .1 }, 'night swamp loop', 'A thin whine near your ear', 5],
  ]);

  add('Places', [
    ['forest-day', 'Forest by day', 'place', { wind: .3, leaves: .45, birds: .6, water: 0 }, 'forest birds calm loop', 'Birds and leaves in a bright forest', 2],
    ['forest-night', 'Forest by night', 'place', { wind: .18, leaves: .2, birds: 0, crickets: .85, frogs: .15, hollow: .08 }, 'forest dark crickets loop', 'Crickets and a slow wind in the dark', 3],
    ['swamp', 'Swamp', 'place', { wind: .1, leaves: 0, birds: 0, crickets: .3, frogs: .8, flies: .5, bubbles: .7, hollow: .2 }, 'frogs mud water loop', 'Frogs, flies and slow mud bubbles', 2],
    ['desert-day', 'Desert', 'place', { wind: .5, gusts: .75, sand: .5, leaves: 0, birds: 0, heat: .25 }, 'sand heat dry loop', 'Dry wind, drifting sand and a hint of insects'],
    ['meadow', 'Summer meadow', 'place', { wind: .2, leaves: .15, birds: .35, crickets: .2, heat: .3, flies: .35 }, 'field summer calm loop', 'Birds, bees and insects over warm grass', 4],
    ['jungle', 'Jungle', 'place', { wind: .1, leaves: .2, birds: .8, crickets: .45, heat: .45, frogs: .45, drips: .25 }, 'hot wild busy loop', 'Loud with insects, birds and frogs', 7],
    ['cave-air', 'Cave air', 'place', { wind: 0, leaves: 0, birds: 0, hollow: 1, drips: .18 }, 'cave dark low loop', 'A huge dark space breathing slowly'],
    ['town-murmur', 'Town square', 'town', { people: .5, murmur: .7, steps: .4, craft: .2, clatter: .2, birds: .2 }, 'people city market loop', 'Chatter, steps and a distant hammer'],
    ['tavern', 'Tavern next door', 'town', { people: .7, murmur: 1, cheer: .8, voice: .25, steps: .15, craft: 0, clatter: .8, birds: 0, muffle: .5, echo: .4 }, 'people inn indoors loop', 'Merry talk and cups through a wall', 3],
  ]);
});
