# The project file

A project is one JSON object. The studio saves it, the live player plays it, and people and AI agents can write it by hand. Check a file with `node tools/check.js project.json`.

Only `soundloft` is required. Anything left out gets a sensible value.

## A full small example

```json
{
  "soundloft": 1,
  "name": "Rainy camp",
  "volume": 0.8,
  "sounds": [
    { "id": "fire", "name": "Campfire", "maker": "fire", "settings": {}, "seed": 1, "finish": { "volume": 0.9 } },
    { "id": "rain", "name": "Rain", "maker": "rain", "seed": 2 },
    { "id": "blip", "name": "Blip", "maker": "scratch", "settings": { "shape": "square", "note": 76, "jump": 7, "fall": 0.2 }, "seed": 1 },
    { "id": "step", "name": "Step", "maker": "footstep", "seed": 4 }
  ],
  "songs": [
    {
      "id": "calm", "name": "Calm song", "bpm": 90, "bars": 2, "beats": 4, "key": 0, "scale": "major", "swing": 0, "volume": 1,
      "tracks": [
        { "id": "keys", "name": "Keys", "instrument": "soft-keys", "volume": 0.8, "pan": 0, "tone": 1, "space": 0.3, "enter": 0,
          "notes": [ { "t": 0, "d": 2, "p": 60, "v": 0.7 }, { "t": 2, "d": 2, "p": 64 }, { "t": 4, "d": 4, "p": 67 } ] },
        { "id": "drums", "name": "Drums", "instrument": "kit-lofi", "enter": 0.5,
          "notes": [ { "t": 0, "p": "kick" }, { "t": 2, "p": "snare" }, { "t": 4, "p": "kick" }, { "t": 6, "p": "snare" } ] }
      ]
    }
  ],
  "song": "calm",
  "musicVolume": 0.7,
  "map": {
    "size": 40,
    "items": [
      { "id": "fire-spot", "sound": "fire", "name": "Campfire", "x": 0, "y": -4, "volume": 1, "near": 2, "far": 18, "mode": "loop" },
      { "id": "rain-all", "sound": "rain", "name": "Rain", "everywhere": true, "mode": "loop" },
      { "id": "blip-spot", "sound": "blip", "name": "Beacon", "x": 8, "y": 6, "mode": "repeat", "every": [4, 9] }
    ],
    "zones": [ { "id": "tent", "name": "Tent", "shape": "circle", "x": 10, "y": 0, "r": 4, "place": "room", "surface": "dirt" } ],
    "listener": { "x": 0, "y": 2, "facing": 0 }
  },
  "drivers": { "rain": 0.3, "time": 20, "place": "forest", "surface": "grass" },
  "custom": [ { "id": "fuel", "name": "Firewood", "value": 1 } ],
  "links": [
    { "id": "l1", "when": "rain", "change": "volume", "target": { "kind": "item", "id": "rain-all" }, "low": 0, "high": 1.2, "smooth": 1 },
    { "id": "l2", "when": "fuel", "change": "volume", "target": { "kind": "item", "id": "fire-spot" }, "low": 0.1, "high": 1 },
    { "id": "l3", "when": "storm", "change": "play", "target": { "kind": "sound", "id": "blip" }, "above": 0.5 }
  ],
  "steps": { "on": true, "volume": 0.7, "surfaces": { "grass": "step", "dirt": "step" } },
  "followZones": true
}
```

## Top level

| Field | Meaning |
| --- | --- |
| `soundloft` | Always 1. The version of this format |
| `name` | Name of the project |
| `volume` | Loudness of everything, 0 to 1 |
| `sounds`, `songs` | The lists below |
| `song` | Id of the song that plays, or null |
| `musicVolume` | Loudness of the music, 0 to 1.5 |
| `map` | Spots, areas and where the listener starts |
| `drivers` | Start values for the outside world |
| `custom` | Your own dials: `{id, name, value}`, 0 to 1 |
| `links` | What changes what |
| `steps` | Footsteps |
| `followZones` | true: areas on the map set the place and the ground |
| `recordings` | Recorded sounds: `{key: 16-bit WAV as base64}`. The studio adds this |

## Sounds

| Field | Meaning |
| --- | --- |
| `id`, `name` | The id is used everywhere else in the file |
| `maker` | Which machine makes it. `node tools/render.js --list makers` |
| `settings` | Settings of that maker. `node tools/render.js --list rain` shows them all |
| `seed` | Any whole number. Another seed is another version of the same sound |
| `finish` | `volume` 0 to 1.5, `pitch` in piano keys -24 to 24, `low` and `high` 0 to 1 (cut lows, cut highs), `room` and `roomSize` 0 to 1, `fadeIn` and `fadeOut` in seconds, `reverse` true or false |
| `from` | Optional. The ready sound it started as |

To use a ready sound, copy its recipe: `node tools/render.js --list rain-light`.

A recording is different: `{"id", "name", "kind": "file", "audio": key in recordings, "seconds", "loop": true or false, "finish"}`.

## Songs

`bpm` 30 to 240, `bars` 1 to 64, `beats` in a bar 2 to 12, `key` 0 (C) to 11 (B), `scale` (major, minor, dorian, mixolydian, lydian, phrygian, harmonic, pentatonic, minorPentatonic, whole, hirajoshi, blues, chromatic), `swing` 0 to 0.6, `volume` 0 to 1.5.

Tracks: `id`, `name`, `instrument`, `settings`, `volume` 0 to 1.5, `pan` -1 left to 1 right, `tone` 0 dark to 1 clear, `space` 0 to 1 echo, `muted`, and `enter`: the tension from which this part joins, 0 means always.

Notes: `t` start in beats, `d` length in beats, `p` note number (60 is middle C, each key is one more) or a drum name (kick, snare, clap, hat, open, tom1, tom2, crash, ride, shaker, perc), `v` loudness 0.05 to 1. Notes that start after `bars` times `beats` never play.

## Map

Meters, seen from above, 0, 0 in the middle. x grows to the right and y grows downward. `size` is the width of the map, 10 to 1000.

| Field of a spot in `items` | Meaning |
| --- | --- |
| `sound` | Id of the sound |
| `x`, `y` | Where it is |
| `everywhere` | true: heard the same all over the map, like rain |
| `near`, `far` | Full volume up to near, silent from far, in meters |
| `volume` | 0 to 1.5 |
| `mode` | `loop` never stops, `repeat` plays now and then, `once` waits for a link or a game |
| `every` | For repeat: shortest and longest pause in seconds |
| `muted` | true: silent |

An area in `zones` has `shape` "circle" with `r`, or "box" with `w` and `h`. x and y are its center. `place` and `surface` are optional. Where areas overlap, the last one wins.

`listener` is where you start. `facing` is in degrees, clockwise from up.

## Start values in `drivers`

`rain`, `wind`, `storm`, `snow`, `speed` and `tension` go from 0 to 1. `time` is the hour, 0 to 24. `place`: open, forest, town, room, hall, cave, tunnel, water, snowfield. `surface`: grass, dirt, stone, wood, snow, sand, gravel, leaves, metal, water, mud.

## Links

Read a link as a sentence: when RAIN goes up, change the VOLUME of the RAIN SPOT.

| Field | Meaning |
| --- | --- |
| `when` | A name from `drivers`, the id of your own dial, or `distance` |
| `change` | `volume`, `pitch`, `tone`, `space`, `tempo` (music only), `play` or `song` |
| `target` | `{"kind", "id"}`. Kind is item (a spot), sound (every spot with that sound), track, music, steps or all |
| `low`, `high` | What to multiply by at the bottom and at the top. 1 changes nothing |
| `from`, `to` | Which part of the dial counts, 0 to 1 |
| `levels` | For time, place and surface instead of low and high, like `{"night": 1, "dawn": 0.3, "day": 0, "dusk": 0.6}`. `other` covers the rest |
| `smooth` | Seconds it takes to follow, 0.4 when left out |
| `above` | For play: start the sound when the dial passes this |
| `is` | For play with time, place or surface: the word that starts it |
| `songs` | For song: `{"cave": "song id"}`, or `{"low": ..., "high": ...}` with `above` |
| `on` | false switches the link off |

## Footsteps

`steps.surfaces` says which sound each ground uses. `volume` is 0 to 1.5 and `on` switches them all.
