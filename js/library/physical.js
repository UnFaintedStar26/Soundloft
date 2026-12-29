/* Ready sounds for real-world things. Seeds are other takes; settings left out use the maker's own. */
Soundloft.define('library/physical', function (SL) {
  function add(group, list) {
    list.forEach(function (r) { SL.ready({ id: r[0], name: r[1], group: group, maker: r[2], settings: r[3], tags: r[4], tip: r[5], finish: r[6], seed: r[7] }); });
  }

  add('Footsteps', [
    ['step-grass', 'Step on grass', 'footstep', { ground: 'grass', weight: .4, soft: .35, loose: .5 }, ['soft', 'outside'], 'One soft step with blades brushing the shoe'],
    ['step-dirt', 'Step on dirt', 'footstep', { ground: 'dirt', weight: .5, soft: .3, loose: .45 }, ['dull', 'outside'], 'One dull step on a dry path'],
    ['step-stone', 'Step on stone', 'footstep', { ground: 'stone', weight: .4, soft: .12, loose: .35, pace: .11 }, ['hard', 'indoors'], 'One sharp heel and toe on stone'],
    ['step-wood', 'Step on wood', 'footstep', { ground: 'wood', weight: .5, soft: .18, pace: .12 }, ['hollow', 'indoors'], 'One hollow step on floorboards'],
    ['step-snow', 'Step on snow', 'footstep', { ground: 'snow', weight: .45, soft: .15, loose: .6, pace: .15, scrape: 0 }, ['crunchy', 'winter'], 'One squeaky crunch in packed snow'],
    ['step-sand', 'Step on sand', 'footstep', { ground: 'sand', weight: .35, soft: .3, loose: .6, pace: .15, toe: .75 }, ['soft', 'beach'], 'One slow hiss of shifting sand'],
    ['step-gravel', 'Step on gravel', 'footstep', { ground: 'gravel', weight: .5, soft: .1, loose: .6, pace: .13 }, ['crunchy', 'outside'], 'One crunch of small stones'],
    ['step-leaves', 'Step on dry leaves', 'footstep', { ground: 'leaves', weight: .35, soft: .1, loose: .6, pace: .14 }, ['crisp', 'forest'], 'One crisp crackle of dry leaves'],
    ['step-metal', 'Step on metal', 'footstep', { ground: 'metal', weight: .45, soft: .15, loose: .5, pace: .12 }, ['ringing', 'factory'], 'One clanging step on a metal grate'],
    ['step-water', 'Step in water', 'footstep', { ground: 'water', weight: .45, soft: .2, loose: .6, pace: .15 }, ['wet', 'splash'], 'One splash in a shallow puddle'],
    ['step-mud', 'Step in mud', 'footstep', { ground: 'mud', weight: .55, soft: .3, loose: .7, pace: .17, toe: .85 }, ['wet', 'sticky'], 'One sticky squelch as the foot sinks and pulls out'],
    ['step-giant', 'Giant step', 'landing', { ground: 'dirt', height: .8, weight: 1, soft: .5, gap: .07, loose: .7, slide: .1, gear: 0 }, ['heavy', 'boss'], 'One huge foot that shakes the ground', { room: .15, roomSize: .5 }],
    ['step-armor', 'Armored step', 'footstep', { ground: 'stone', weight: .8, soft: .05, loose: .4, gear: .9, pace: .15 }, ['knight', 'metal'], 'One heavy boot with buckles and plates jingling'],
  ]);

  add('Movement', [
    ['land-grass', 'Land on grass', 'landing', { ground: 'grass', height: .4, weight: .45 }, ['jump', 'soft'], 'Two feet landing softly in the grass'],
    ['land-stone', 'Land on stone', 'landing', { ground: 'stone', height: .5, weight: .5, soft: .15, gap: .03, gear: .3 }, ['jump', 'hard'], 'Two boots smacking onto stone'],
    ['land-wood', 'Land on wood', 'landing', { ground: 'wood', height: .55, weight: .55, soft: .2, gap: .025 }, ['jump', 'hollow'], 'A jump ending on hollow boards'],
    ['land-heavy', 'Heavy landing', 'landing', { ground: 'gravel', height: 1, weight: .95, soft: .15, gap: .02, slide: .35, gear: .5 }, ['jump', 'hero'], 'A long fall that ends with a crunch and a boom'],
    ['jump-cloth', 'Jump', 'rustle', { kind: 'cloth', thick: .45, length: .24, crackle: .08, lift: .55, flap: .3 }, ['jump', 'clothes'], 'Clothes swishing as someone jumps'],
    ['cape-swirl', 'Cape swirl', 'rustle', { kind: 'cloth', thick: .7, length: .85, moves: 2, crackle: .05, lift: .3, flap: .7 }, ['clothes', 'hero'], 'A heavy cape turning in the air'],
    ['clothes-move', 'Clothes moving', 'rustle', { kind: 'cloth', thick: .35, length: .6, moves: 3, crackle: .15, lift: 0, flap: 0 }, ['clothes', 'quiet'], 'Small shuffles of a jacket'],
    ['whoosh-small', 'Small whoosh', 'whoosh', { size: .2, length: .18, edge: .2, speed: .5, rumble: 0, flutter: .1 }, ['fast', 'air'], 'A quick, light flick through the air'],
    ['whoosh-heavy', 'Heavy whoosh', 'whoosh', { size: .85, length: .6, edge: .1, speed: .55, rumble: .7, flutter: .45, peak: .6 }, ['slow', 'air'], 'A giant club swinging past'],
    ['whoosh-by', 'Flying past', 'whoosh', { size: .55, length: .9, edge: .25, speed: .7, rumble: .5, flutter: .25, peak: .5, across: .9 }, ['fast', 'air'], 'Something rushing from left to right'],
    ['ladder-wood', 'Wooden ladder', 'ladder', { kind: 'wood', rungs: 2, creak: .45 }, ['climb'], 'Hands and feet on creaky rungs'],
    ['ladder-metal', 'Metal ladder', 'ladder', { kind: 'metal', rungs: 2, creak: .1, cloth: .25 }, ['climb'], 'Boots ringing on metal rungs'],
    ['boulder-roll', 'Rolling boulder', 'rolling', { kind: 'stone', size: .8, speed: .9, bumps: .6, grit: .6, rumble: .65, rattle: .1, wobble: .45 }, ['loop', 'danger'], 'A huge rock rolling on and on'],
    ['cart-wheels', 'Cart wheels', 'rolling', { kind: 'cart', size: .5, speed: 1, bumps: .5, grit: .45, rumble: .3, rattle: .45, squeak: .3, wobble: .25 }, ['loop', 'wood'], 'A wooden cart rattling along a path'],
    ['mine-cart', 'Mine wagon', 'rolling', { kind: 'rail', size: .55, speed: 1.6, bumps: .5, grit: .25, rumble: .5, rattle: .3, squeak: .2, wobble: .15 }, ['loop', 'metal'], 'An iron wagon clacking along rails'],
  ]);

  add('Impacts', [
    ['hit-wood', 'Hit wood', 'struck', { material: 'wood', size: .5, hard: .65, force: .65, thud: .35 }, ['knock'], 'A solid knock on wood'],
    ['hit-stone', 'Hit stone', 'struck', { material: 'stone', size: .5, hard: .85, force: .7, thud: .35, crumbs: .4 }, ['knock'], 'A hard crack on rock with crumbs falling'],
    ['hit-metal', 'Hit metal', 'struck', { material: 'metal', size: .55, hard: .8, ring: .5, force: .7, thud: .15, crumbs: 0 }, ['clang'], 'A clang that rings and fades'],
    ['hit-barrel', 'Hit metal barrel', 'struck', { material: 'sheet', size: .5, hard: .6, ring: .5, force: .7, thud: .45, crumbs: 0 }, ['clang', 'hollow'], 'A hollow boom on thin metal'],
    ['hit-glass', 'Tap glass', 'struck', { material: 'glass', size: .55, hard: .75, ring: .5, force: .35, thud: 0, crumbs: 0 }, ['clink'], 'A clear clink on a glass'],
    ['hit-pottery', 'Hit a clay pot', 'struck', { material: 'pottery', size: .6, hard: .7, ring: .55, force: .5, thud: .15, crumbs: .1 }, ['knock'], 'A hollow clay knock'],
    ['thud-soft', 'Soft thud', 'thud', { weight: .5, depth: .6, length: .2, slap: .08, cloth: .3, crunch: 0, punch: .1, bounce: .25 }, ['drop', 'quiet'], 'Something heavy and soft dropping on the floor'],
    ['punch', 'Punch', 'thud', { weight: .55, depth: .45, length: .13, slap: .7, cloth: .35, crunch: .2, punch: .5, swing: .25 }, ['fight'], 'A film style punch with a short swing'],
    ['punch-heavy', 'Heavy punch', 'thud', { weight: 1, depth: .8, length: .32, slap: .6, cloth: .3, crunch: .45, punch: .8, swing: .5 }, ['fight', 'boss'], 'A giant fist with a deep boom'],
    ['glass-break', 'Breaking glass', 'shatter', { material: 'glass', size: .5, ring: .45, crack: .8, low: .15, pieces: 34, spread: .75, dust: .4 }, ['smash'], 'A window smashing and tinkling down'],
    ['crate-break', 'Breaking crate', 'shatter', { material: 'wood', size: .6, ring: .35, crack: .8, low: .55, splinter: .6, pieces: 16, spread: .45, dust: .35 }, ['smash', 'wood'], 'A wooden crate splintering into planks'],
    ['pot-break', 'Breaking pot', 'shatter', { material: 'pottery', size: .55, ring: .4, crack: .7, low: .25, pieces: 20, spread: .4, dust: .3 }, ['smash', 'loot'], 'A clay pot cracking into shards'],
    ['rock-break', 'Breaking rock', 'shatter', { material: 'stone', size: .75, ring: .4, crack: 1, low: .8, pieces: 34, spread: .8, dust: .8 }, ['smash', 'mining'], 'A boulder splitting and crumbling'],
    ['ice-break', 'Breaking ice', 'shatter', { material: 'ice', size: .6, ring: .55, crack: .9, low: .3, pieces: 26, spread: .5, dust: .55 }, ['smash', 'winter'], 'A sheet of ice cracking apart'],
    ['place-stone', 'Place stone block', 'block', { material: 'stone', action: 'place' }, ['blocks', 'build'], 'A stone block set down firmly'],
    ['place-wood', 'Place wood block', 'block', { material: 'wood', action: 'place', size: .55 }, ['blocks', 'build'], 'A wooden block set down'],
    ['place-dirt', 'Place dirt block', 'block', { material: 'dirt', action: 'place' }, ['blocks', 'build'], 'A soft block of earth patted down'],
    ['place-glass', 'Place glass block', 'block', { material: 'glass', action: 'place', weight: .25, soft: .05 }, ['blocks', 'build'], 'A glass block clinking into place'],
    ['break-stone', 'Break stone block', 'block', { material: 'stone', action: 'break', size: .55, weight: .7, crumbs: .6 }, ['blocks', 'mining'], 'A stone block crumbling away'],
    ['break-wood', 'Break wood block', 'block', { material: 'wood', action: 'break', size: .5, weight: .6 }, ['blocks', 'mining'], 'A wooden block popping apart'],
    ['break-dirt', 'Break dirt block', 'block', { material: 'dirt', action: 'break', weight: .6, crumbs: .7 }, ['blocks', 'mining'], 'Earth coming loose and scattering'],
    ['break-glass', 'Break glass block', 'block', { material: 'glass', action: 'break', soft: 0, weight: .2, crumbs: .7 }, ['blocks', 'mining'], 'A glass block bursting into bits'],
    ['break-leaves', 'Break leaf block', 'block', { material: 'leaves', action: 'break', weight: .15, soft: .05, crumbs: .6 }, ['blocks', 'forest'], 'A leafy block rustling apart'],
    ['break-crystal', 'Break crystal block', 'block', { material: 'crystal', action: 'break', soft: 0, weight: .3, size: .4, crumbs: .7, pop: .35 }, ['blocks', 'mining'], 'A crystal block bursting with a bright ring'],
    ['dig-dirt', 'Digging dirt', 'tools', { tool: 'shovel', on: 'dirt', force: .6, bits: .6, follow: .6, strokes: 1 }, ['work', 'mining'], 'A shovel pushed in, then dirt thrown aside'],
    ['dig-gravel', 'Digging gravel', 'tools', { tool: 'shovel', on: 'gravel', force: .7, steel: .6, bits: .7, follow: .6, strokes: 1 }, ['work', 'mining'], 'A shovel grinding into small stones'],
    ['chop-wood', 'Chopping wood', 'tools', { tool: 'axe', on: 'wood', force: .85, size: .6, steel: .2, bits: .55, follow: .5, strokes: 1 }, ['work', 'forest'], 'An axe biting into a log, chips falling'],
    ['pickaxe', 'Pickaxe on rock', 'tools', { tool: 'pick', on: 'stone', force: .8, steel: .6, bits: .6, follow: .6, strokes: 1 }, ['work', 'mining'], 'A steel pick ringing on rock'],
    ['hammer-nail', 'Hammering a nail', 'tools', { tool: 'hammer', on: 'wood', force: .7, size: .25, steel: .7, bits: 0, follow: 0, strokes: 3, gap: .32 }, ['work', 'build'], 'Three hammer hits driving in a nail'],
    ['saw-wood', 'Sawing wood', 'tools', { tool: 'saw', on: 'wood', strokes: 3, gap: .36, force: .7, steel: .3 }, ['work', 'build'], 'A hand saw going back and forth'],
  ]);

  add('Doors and objects', [
    ['door-wood', 'Wooden door', 'door', { action: 'open', material: 'wood', size: .5, time: .9, creak: .55, pitch: 85, latch: .7, slam: .3 }, ['creak', 'house'], 'A handle clicks and an old door creaks open'],
    ['door-close', 'Door shutting', 'door', { action: 'close', material: 'wood', size: .55, time: .35, creak: .2, slam: .6, latch: .6, rattle: .4 }, ['house', 'slam'], 'A wooden door swings shut and clicks'],
    ['door-stone', 'Stone door', 'door', { action: 'close', material: 'stone', size: .9, time: 1.6, creak: .7, slam: .7, latch: 0, rattle: .3 }, ['temple', 'heavy'], 'A slab of stone grinding along, then a boom', { room: .18, roomSize: .45 }],
    ['gate-iron', 'Iron gate', 'door', { action: 'open', material: 'metal', size: .75, time: 1.4, creak: .8, pitch: 150, slam: .4, latch: .8, rattle: .5 }, ['creak', 'castle'], 'Rusty hinges squealing and a clang'],
    ['chest-open', 'Chest opening', 'door', { action: 'open', material: 'wood', size: .22, time: .5, creak: .5, pitch: 130, latch: 1, slam: .5, rattle: .35 }, ['treasure', 'loot'], 'A clasp clicks and a small lid creaks back'],
    ['creak-wood', 'Creaking wood', 'creak', { kind: 'wood', length: 1.1, speed: 62, rough: .45, tension: .5, groan: .3 }, ['old', 'spooky'], 'An old floorboard bending slowly'],
    ['rope-stretch', 'Rope stretching', 'creak', { kind: 'rope', length: 1.2, speed: 34, parts: 2, rough: .5, tension: .4, groan: .35 }, ['ship', 'climb'], 'A thick rope pulled tight'],
    ['lock-turn', 'Key in a lock', 'clicks', { clicks: 4, gap: .11, hurry: .15, size: .2, metal: .9, slide: .45, spring: .05, thunk: .6 }, ['key', 'house'], 'A key turns and the bolt slides home'],
    ['lever-pull', 'Lever', 'clicks', { clicks: 3, gap: .13, hurry: .1, size: .85, metal: .75, ring: .3, slide: .5, spring: .25, thunk: 1 }, ['puzzle', 'metal'], 'A big iron lever clanking over'],
    ['camera-click', 'Camera click', 'clicks', { clicks: 3, gap: .045, hurry: .3, size: .05, metal: .45, ring: 0, slide: .4, spring: 0, thunk: .2 }, ['photo'], 'A quick camera shutter'],
    ['typewriter-key', 'Typewriter key', 'clicks', { clicks: 2, gap: .03, size: .3, metal: .8, ring: .35, slide: 0, spring: .12, thunk: .75, hurry: 0 }, ['office', 'text'], 'One key striking the paper'],
    ['chain-rattle', 'Chain', 'pieces', { material: 'metal', count: 22, size: .62, ring: .32, spread: .8, bounce: .05, table: 0, drag: .35 }, ['metal', 'dungeon'], 'Heavy chain links shaking and sliding'],
    ['coins-drop', 'Coins on a table', 'pieces', { material: 'metal', count: 5, size: .22, ring: .6, spread: .45, bounce: .55, table: .5, spin: .4 }, ['money', 'loot'], 'A few coins bouncing, the last one spinning down'],
    ['keys-jingle', 'Keys jingling', 'pieces', { material: 'metal', count: 14, size: .3, ring: .5, spread: .45, bounce: 0, table: 0, drag: .08 }, ['key', 'small'], 'A bunch of keys shaken once'],
    ['cutlery', 'Cutlery', 'pieces', { material: 'metal', count: 4, size: .55, ring: .48, spread: .25, bounce: .3, table: .5, drag: .15 }, ['kitchen'], 'A knife and fork put down on a table'],
    ['cup-down', 'Cup on a saucer', 'pieces', { material: 'pottery', count: 3, size: .3, ring: .62, spread: .09, bounce: .18, table: .35 }, ['kitchen'], 'A china cup set down with a clink'],
    ['dice-roll', 'Rolling dice', 'pieces', { material: 'plastic', count: 2, size: .4, ring: .4, spread: .06, bounce: .75, table: .9 }, ['board game'], 'Two dice tumbling on a wooden table'],
    ['page-turn', 'Page turn', 'rustle', { kind: 'paper', thick: .4, length: .42, crackle: .22, lift: .5, flap: .45 }, ['book', 'menu'], 'One page lifting, sliding and falling flat'],
    ['paper-crumple', 'Crumpled paper', 'rustle', { kind: 'paper', thick: .5, length: .8, moves: 4, crackle: .95, lift: .1, flap: 0 }, ['paper'], 'A sheet squashed into a ball'],
    ['backpack-zip', 'Backpack zip', 'zip', { length: .5, from: 50, to: 190, size: .25, metal: .55, cloth: .6, jingle: .3 }, ['bag', 'menu'], 'A bag zipped open in one pull'],
    ['ratchet-wind', 'Winding handle', 'zip', { length: 1, from: 9, to: 18, size: .75, metal: .8, cloth: 0, jingle: 0, stop: .7 }, ['machine', 'puzzle'], 'A big gear clicking round tooth by tooth'],
    ['bell-church', 'Church bell', 'bell', { kind: 'church', note: 60, ring: 6, hard: .65, shimmer: .45 }, ['town', 'time'], 'One deep bell across the rooftops'],
    ['bell-shop', 'Shop door bell', 'bell', { kind: 'hand', note: 88, ring: .9, hard: .85, strikes: 4, gap: .1, shimmer: .3 }, ['shop', 'small'], 'A small bell shaking as the shop door opens'],
    ['gong', 'Gong', 'bell', { kind: 'gong', note: 41, ring: 6, hard: .55, shimmer: .7, bloom: .7 }, ['temple', 'big'], 'A wide gong that swells and glows'],
  ]);

  add('Weapons', [
    ['sword-swing', 'Sword swing', 'whoosh', { size: .22, edge: .7, ring: .45, length: .32, speed: .7, rumble: .05, flutter: .05, peak: .5 }, ['blade', 'air'], 'A thin blade slicing the air'],
    ['sword-clash', 'Sword clash', 'blades', { length: .5, ring: .55, bright: .7, force: .9, chatter: .25, scrape: .3, scrapeTime: .3 }, ['blade', 'fight'], 'Two swords meeting and sliding apart'],
    ['sword-draw', 'Drawing a sword', 'blades', { length: .55, ring: .5, bright: .75, force: 0, chatter: 0, scrape: .9, scrapeTime: .5, thud: 0 }, ['blade'], 'Steel sliding out and ringing'],
    ['shield-block', 'Shield block', 'blades', { length: .55, ring: .12, bright: .35, force: .5, chatter: .1, scrape: 0, shield: 1, thud: .9 }, ['fight', 'defend'], 'A blade stopped by a wooden shield'],
    ['bow-draw', 'Pulling a bow', 'bowshot', { draw: 1, drawTime: .8, snap: 0, twang: 0, flight: 0, hit: 0 }, ['bow'], 'Wood and string straining'],
    ['bow-shot', 'Bow shot', 'bowshot', { draw: 0, snap: .7, twang: .6, pitch: 105, flight: .6, hit: 0 }, ['bow'], 'The string snaps and the arrow flies'],
    ['arrow-hit', 'Arrow hit', 'bowshot', { draw: 0, snap: 0, twang: 0, flight: 0, hit: 1, far: .05, target: 'wood' }, ['bow', 'target'], 'An arrow thunks into wood and shivers'],
    ['slingshot', 'Slingshot', 'bowshot', { draw: .6, drawTime: .35, rubber: 1, snap: .65, twang: .35, pitch: 210, flight: .45, hit: 0 }, ['toy'], 'Rubber stretches, snaps and sends a pebble off'],
    ['reload-click', 'Reload', 'clicks', { clicks: 3, gap: .16, hurry: .35, size: .4, metal: 1, ring: .12, slide: .8, spring: .15, thunk: .7 }, ['gun', 'metal'], 'A slide pulled back and snapped home'],
    ['cannon', 'Cannon', 'blast', { size: .9, crack: .7, punch: .6, tail: 2.4, rumble: .6, far: .1 }, ['loud', 'ship'], 'A deep blast with a long rumble'],
    ['firework-burst', 'Firework burst', 'blast', { size: .5, crack: .5, punch: .3, tail: 1.8, rumble: .5, far: .35, rise: .9, sparks: .6 }, ['party', 'sky'], 'A rocket climbs, bangs and crackles'],
    ['firecracker', 'Firecrackers', 'blast', { size: .1, crack: .9, punch: .4, tail: 1, rumble: .15, far: .05, rise: 0, sparks: .95, bang: .7 }, ['party', 'small'], 'A string of small snaps'],
  ]);

  add('Machines', [
    ['clock-tick', 'Ticking clock', 'clock', { speed: 2, size: .45, wood: .5, tock: .5, ring: .15 }, ['loop', 'time'], 'A wall clock ticking steadily'],
    ['clock-tall', 'Tall old clock', 'clock', { speed: 1, size: 1, wood: .95, tock: .7, ring: .3, uneven: .1 }, ['loop', 'spooky'], 'Slow, deep ticks from a wooden case', { room: .15, roomSize: .4 }],
  ]);
});
