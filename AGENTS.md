# Guide for AI agents

This works for any AI model that can read files and run commands. You can make a whole soundscape by writing one JSON file. No browser needed.

## Make a project

1. Look up what exists:

```bash
node tools/render.js --list sounds        # ready sounds, by group
node tools/render.js --list makers        # sound makers
node tools/render.js --list instruments
node tools/render.js --list styles
node tools/render.js --list rain          # every setting of one maker, instrument or ready sound
```

2. Copy the closest file in `examples` and change it. Every field is explained in `docs/PROJECT-FILE.md`. You may leave out anything optional. Missing settings use their starting values.

3. Check it, and fix every line that says WRONG:

```bash
node tools/check.js examples/cave-quest.json
```

4. Make sound files, to measure or hand over:

```bash
node tools/render.js examples/cave-quest.json out
node tools/render.js --sound rain-light out/rain.wav
node tools/render.js --maker scratch out/blip.wav --set '{"note": 80, "fall": 0.1}'
```

The person opens the project in Soundloft: Save area, "Open project file".

## Good to know

- Sounds are recipes: a maker, its settings and a seed. The same recipe always gives the same samples. Change the seed for another version.
- Map positions are meters. x grows to the right, y grows DOWNWARD. Facing is in degrees, clockwise from up.
- Music time is in beats. `t` is the start, `d` the length. Notes are numbers, 60 is middle C. Drum notes are words like "kick".
- You cannot hear the result. Say so. Measure length, peak and loudness, and let the person judge the sound.

## Rules

- Only sounds made in code, or free sounds whose license allows it. Write every added sound in `SOURCES.md`, with its license and where it came from.
- Never copy a melody from a real song or game.
- Do not put big audio files in this repository. Recordings belong in the person's own project file.
- Volume safety: never remove or go around the limiter. No sound may peak above 0.89.
- Browsers play nothing until the person taps. Start sound only inside a click handler.
- Do not upload, publish or push anything unless the person asks.
- Write plain English. No em dashes.

## Change Soundloft itself

- Engine, maker, instrument and style files use `Soundloft.define(name, function (SL) { ... })`. That code also runs in a background worker, so inside it use only `SL` and plain JavaScript: no `window`, no `document`, nothing from outside the function.
- Never use `Math.random` or the date to make a sound. Use `x.rnd`.
- Shared assets for Paintloop, Propbench and a world editor: `docs/WORLD.md`. Never change the shared format alone.
- Recipes for new makers, instruments and styles: `docs/MAKE-YOUR-OWN.md`.
- Afterwards run:

```bash
node tools/check.js        # every sound, instrument and style, about a minute
node tools/build.js        # new files in dist
node test/all.js           # every test, see test/README.md
```
