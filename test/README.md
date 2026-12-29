# Tests

```bash
node test/all.js          # every test
node test/place.js        # one of them
node tools/check.js       # the whole sound library, about a minute
```

The sound tests need only Node. The tests for the page and the volume limiter need a few helpers. Without them those tests say SKIP.

## Set up the helpers

```bash
cd test/page
npm install
python3 -m pip install weasyprint pypdfium2
```

On Debian or Ubuntu the sound helper also needs PipeWire: `sudo apt install libpipewire-0.3-0t64` (`libpipewire-0.3-0` on older versions).

## What the tests cannot tell you

- They use a stand-in page, not a real browser. Pictures it makes only come close to the real layout.
- They measure loudness and clicks. They cannot say whether a sound is nice.
- The microphone, sound lag on a tablet and real downloads need a person and a real device.
