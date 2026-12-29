# Use Soundloft in a game

The live version plays a project inside any web page. It is one file, `soundloft-live.js`, with nothing else to load. In the studio, press "Save live version" in the Save area. You get a zip with the player, your project and a page that works by double click.

Browsers stay silent until the person taps or presses a key. Always start inside a click handler.

## A plain page

```html
<button id="start">Start</button>
<script src="soundloft-live.js"></script>
<script>
  let loft;
  document.getElementById('start').onclick = async () => {
    const project = await (await fetch('project.json')).json();
    loft = await Soundloft.play(project);
  };
</script>
```

`fetch` only works from a web server. To open a page by double click, put the project inside the page as `const project = { ... }`, the way `example.html` does.

In the examples below, `project` is your project and `loft` is the running player.

## Get ready first

Sounds are made on the device, which takes a moment. This makes all of them before the game begins:

```js
const player = new Soundloft.Live(project);
startButton.onclick = async () => {
  await player.start();
  await player.preload();
  player.play('Coin');
};
```

## In a game loop

Works the same for a canvas, a 3D scene or anything else that draws every frame.

```js
function frame() {
  loft.moveTo(player.x, player.y, player.facing);
  loft.set('speed', player.running ? 1 : player.walking ? 0.5 : 0);
  requestAnimationFrame(frame);
}
frame();
```

Positions are meters on a map seen from above. x grows to the right and **y grows downward**. `facing` is in degrees, clockwise: 0 is up, 90 is right, 180 is down.

For a 3D scene seen from above, where x is right and z comes toward the viewer, map z is Soundloft's y. This turns a camera direction into degrees:

```js
const look = { x: 1, z: 0 };                       // the direction the camera looks
const facing = Math.atan2(look.x, -look.z) * 180 / Math.PI;
loft.moveTo(camera.x, camera.z, facing);
```

## Weather, time and place

```js
loft.set('rain', 0.8);          // rain, wind, storm and snow go from 0 to 1
loft.set('weather', 'storm');   // or all four at once: clear, breezy, drizzle, downpour, storm, snow, blizzard
loft.set('time', 21.5);         // the hour, 0 to 24
loft.set('place', 'cave');      // open, forest, town, room, hall, cave, tunnel, water, snowfield
```

What each one does is up to the links in the project. Areas on the map can set the place and the ground by themselves when the player walks in.

## Your own dials

A dial you added in the studio works by its name or its id:

```js
loft.set('Firewood', 0.2);
```

## Footsteps

```js
loft.set('surface', 'stone');   // grass, dirt, stone, wood, snow, sand, gravel, leaves, metal, water, mud
loft.set('speed', 0.5);         // above 0, steps come by themselves. 0 stops them
```

To match the feet of an animated character, leave the speed at 0 and call this each time a foot lands:

```js
loft.step({ volume: 0.8 });
```

## Playing sounds

```js
loft.play('Coin');                                          // by name or id
loft.play('Coin', { x: 4, y: -2, near: 1, far: 20 });       // at a spot on the map
loft.play('Coin', { volume: 0.6, pitch: 3, vary: 1 });      // pitch in piano keys, vary makes each one a little different
loft.play('Campfire', { loop: true, tag: 'torch' });        // keeps going
loft.stopSound('torch');                                    // stops it, by tag or by sound id
```

A moving thing, like a boat or an enemy, can be a spot on the map:

```js
loft.moveItem('Campfire', 6, 2);
loft.playItem('Old chest');     // plays a spot that is set to "once"
```

## Music and tension

```js
loft.set('tension', 1);              // parts of the song join as tension rises
loft.music('Evening by the fire');   // change song with a soft crossfade
loft.music(null);                    // fade out
```

## Pausing and stopping

```js
loft.stop();     // fades out. loft.start() goes on again
await loft.start();
loft.close();    // finished: frees the sound device
```

## Knowing what happens

```js
loft.on('step', ground => console.log('step on', ground));
loft.on('zone', id => console.log('walked into', id));
loft.on('error', e => console.warn(e.message));
```

Also: `item` (a spot played), `trigger` (a link started a sound), `note` (a music note, `{track, p, at}`), `loading` (how many sounds are still being made) and `state` (true or false).

## Slow devices

```js
const small = new Soundloft.Live(project, { light: true });   // simpler echo, fewer sounds at once
console.log(loft.health());                                   // {delay, behind, voices}. behind above 0 means sound is being lost
console.log(loft.level());                                    // 0 to 1, for a level meter
```

## Making a sound file from code

```js
const clip = await Soundloft.Live.record(project, { seconds: 5, values: { rain: 1 }, script: (l, t) => l.moveTo(t, 0) });
const wav = Soundloft.dsp.wav(clip.channels, clip.sr);   // an ArrayBuffer with a 16-bit WAV file
```

## Safety

Everything goes through a limiter, so many sounds at once can not hurt ears or speakers. The volume you hear is the project's own `volume`, 0 to 1.
