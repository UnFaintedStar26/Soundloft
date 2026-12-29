# Soundloft

A sound studio that runs in a web browser. Make sounds for games and animated scenes, place them on a map, let them react to weather, time, distance and footsteps, make music in many styles, and save it all as sound files or as a live version for your own games.

Everything you hear is made in code. There are no sound samples, no accounts and nothing to install.

## Status

First version, 0.1.0. The code checks pass, but nobody has judged the sounds by ear yet, and it has not been tried on a real tablet. See [what is in this version](CHANGELOG.md). No license has been chosen yet.

## Open it

- Easiest: open `dist/soundloft.html` in a browser. It is the whole studio in one file.
- For working on the code: open `index.html`. It is a plain web page, there is no build step.

Browsers stay silent until you press something. That is normal.

## The five areas

| Area | What you do there |
| --- | --- |
| Make | Pick a ready sound or record your own, then shape it with knobs and sliders |
| Place | Put sounds on a map seen from above and walk around to hear them |
| React | Link sounds to rain, wind, time of day, place, tension and footsteps |
| Music | Pick a style, move a few sliders, change any note |
| Save | Sound files, songs, your project, a live version for games, and a check of this device |

Point at anything with the mouse, or press and hold on a tablet, to see what it does.

## Your work

The open project is remembered on your own device, in your own browser. Nothing is uploaded. Clearing the browser's data removes it, so save a project file for anything you care about. A project file is small, readable JSON.

The microphone needs your permission. In some apps it is switched off. Then use "Add a sound file", or open `dist/soundloft.html` in a normal browser.

## Where things are

| Folder | What is in it |
| --- | --- |
| `js/engine` | Sound math, sounds, music, the project format, the live player |
| `js/makers` | The sound makers: small machines with settings |
| `js/library` | Ready sounds: names and settings for the makers |
| `js/music` | Instruments, the composer and the styles |
| `js/ui`, `css` | The studio you see |
| `tools` | Commands for building, saving sounds and finding mistakes |
| `examples` | Two small projects and a page that plays one |
| `docs` | Guides |
| `test` | Repeatable checks, with [how to run them](test/README.md) |

## Commands

They need Node (version 18 or newer) and nothing else.

```bash
node tools/render.js examples/camp-by-the-lake.json out     # every sound and song as WAV
node tools/check.js examples/camp-by-the-lake.json          # find mistakes in a project
node tools/build.js                                         # make the files in dist again
```

## Read more

- [Use it in a game](docs/LIVE.md)
- [Shared assets and bigger worlds](docs/WORLD.md)
- [The project file](docs/PROJECT-FILE.md)
- [Make your own sound maker, instrument or style](docs/MAKE-YOUR-OWN.md)
- [Guide for AI agents](AGENTS.md)
- [Where the sounds come from](SOURCES.md)
