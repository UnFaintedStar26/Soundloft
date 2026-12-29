# Shared assets, and using Soundloft in a bigger world

A shared asset is one `.asset.json` file that Paintloop, Propbench and Soundloft all understand. In the Save area, "Save as shared asset" makes one from the whole soundscape, one sound or one song. "Open shared asset" opens one. Soundloft's own project file stays as it is and sits whole in `data`.

| Kind | What is in it |
| --- | --- |
| `sound` | One sound, the links on it and the controls those links use |
| `music` | One song, with its links |
| `soundscape` | The whole project: sounds, map, areas, links, footsteps and songs |

The file states its `cost` as `{ "voices" }`, about the most that can sound at once. Fields it does not know are kept and passed on. Every added recording has a line in `licence`.

## Playing assets in a world

`soundloft-live.js` is all you need. No studio page, no global state, any number at once. All of them share one `Output`, which owns the sound device, the limiter and the overall volume.

```js
const out = new Soundloft.Output({ volume: 0.8 });          // add light: true for slow devices
const fire = Soundloft.openAsset(fireFile, { output: out, near: 1, far: 12 });   // text or object. Throws a plain message when it can not be used
const forest = Soundloft.openAsset(forestFile, { output: out });

startButton.onclick = async () => {        // browsers need a tap before any sound
  await fire.start();
  await forest.start();
};

fire.place(4, -2);                         // meters on x and z, and a turn in degrees if you like
```

Then tell each asset about the world, as often as you like. Send any part of it:

```js
let signals = {};
function frame() {
  signals = {
    rain: 0.4, wind: 0.2, storm: 0, snow: 0, time: 21.5,           // time is the hour
    place: 'cave', surface: 'stone', speed: 1.4,                  // speed in meters per second
    listener: { x: camera.x, z: camera.z, facing: facing },       // meters, degrees
  };
  fire.update(signals);
  forest.update(signals);
}
```

- World units are meters with y up. Soundloft's map is seen from above: its x is world x, and its y is world z.
- `facing` is clockwise from above, 0 looks toward negative z. From a look direction: `Math.atan2(look.x, -look.z) * 180 / Math.PI`.
- No positions? Send `distance` in meters instead of `listener`.
- Place names Soundloft does not know go to the nearest one it has, or to an open field. Unknown grounds are ignored. `fog` does nothing unless the project has a control called fog.
- Your own links listen to their own names: `forest.update({ magic: 1 })`.

One time sounds, and the end:

```js
door.play();             // a sound asset that does not loop
forest.play('Owl');      // one spot or sound inside a soundscape
fire.stop();             // fades out, start() goes on again
fire.free();             // gone for good: nodes, buffers, timers and listeners. dispose() is the same
out.free();              // everything on this output, and the sound device
```

`fire.cost` is `{voices, sounds, notes}`, `out.voices()` how many are sounding now, `out.level()` how loud it is.

## Sounds attached to a prop

Propbench's world module loads a prop with its attached sounds in `sounds`. Hand each one to Soundloft. `chest` is what `loadProp` gave back:

```js
const parts = chest.sounds.map(s => ({
  when: s.when,
  spot: s.place,                 // moves with its part of the prop
  player: Soundloft.openAsset(s.asset, { output: out, near: s.near, far: s.far, loudness: s.loudness }),
}));

parts.filter(p => p.when === 'always').forEach(p => p.player.start());
const happens = name => parts.filter(p => p.when === name).forEach(p => p.player.start().then(() => p.player.play()));

function followProp(v) {         // every frame, v is a spare THREE.Vector3
  parts.forEach(p => { p.spot.getWorldPosition(v); p.player.place(v.x, v.z); p.player.update(signals); });
}
```

Call `happens('open')`, `happens('touch')` or any name the person made. When the prop leaves the world, call `free()` on each player. Height is not used: hearing works on the flat map.

## Safety

Every opened file is copied field by field into a fresh project. Numbers are held in their range, names stay text, unknown makers and instruments are dropped, and files that are damaged, too deep, too full or over 25 MB are refused with a plain message. Files hold data only, never code, and nothing is loaded from the network. Whatever a file asks for, the sum of everything on an output stays under the ceiling of 0.89.
