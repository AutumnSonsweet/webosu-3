<div align="center">

<img src="icons/logo.png" width="96" alt="">

# WebOsu-3

Play a round of osu! anytime, anywhere, on your phone or computer

[Play now](https://autumnsonsweet.github.io/webosu-3/) | [简体中文](README.zh-CN.md)

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/checks.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu-3 playing Harumachi Clover (Swing Arrangement) [Extra] on autoplay, with the OWC skin">

</div>

## About

WebOsu-3 carries on from [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io), which grew out of [WebOsu](https://github.com/111116/webosu) by 111116. WebOsu-2 was discontinued in October 2026, when its maintainers moved on to [wosu!](https://github.com/Mostlime12195/wosu).

It is an unofficial implementation of [osu!](https://osu.ppy.sh). Only the standard mode is supported, and scoring and judgement differ from the official client.

## Features

### Beatmaps

- Search through SayoBot with advanced filters: status, genre and language, and ranges of stars, AR, OD, CS, HP, length and BPM.
- Downloaded beatmaps are cached in the browser (256 MB by default).
- Batch download, into the cache or as `.osz` files.
- Play history with the grade, mods, pp and accuracy of every play. Filter it, sort it, or play a map again.
- A local ranking for each difficulty: its best grade shows in the difficulty list, and a click shows the top plays.

### Gameplay

- Mouse, tablet, keyboard and touch screens.
- On a laptop it goes well with [Pad2Tab](https://github.com/AutumnSonsweet/Pad2Tab), which turns the touchpad into a pen tablet.
- A mods screen (F1) with the usual mods and McOsu-style fine control over speed, CS, AR, OD and HP.
- A pp counter at the bottom right (grade, pp, 100s, 50s, misses and slider breaks), key bars with each key's count and BPM, and the unstable rate over the hit error meter.
- McOsu's statistics at the left edge: SS pp, star rating, BPM, AR, CS, OD and HP by default, chosen under Settings > Display.
- The map's own hitsounds. Hold `` ` `` to retry quickly.
- Two built-in skins: WebOsu's default and [OWC Skin Remake](https://skins.osuck.net/skins/3301).
- Tuned for performance.

<p align="center"><img src="screenshots/mods-en.png" width="720" alt="The mods screen with DoubleTime and Hidden selected"></p>

### Phones

- Multi-finger touch play modelled on osu!droid.
- Scrolling, zooming, long-press menus and other browser gestures are off during play.

### Other

- English and Simplified Chinese.
- Export your settings, favourites and history, and import them on another device.

## FAQ

**The game stutters.**

Right after the map that stuttered, generate a performance report under Settings > Display, copy it and paste it into an [issue](https://github.com/AutumnSonsweet/webosu-3/issues). It covers the browser, GPU and frame timings.

**Beatmaps won't load or download.**

They come from public mirrors. Pick another one under Settings > Beatmaps.

**A key stays held after I let go.**

Sliders keep following and the key's count stays lit: a browser extension is taking the key's release before the game gets it. Play in an incognito window, where extensions are off unless you allowed them, or turn your extensions off one at a time to find it.

**Are pp and star rating accurate?**

They are computed from the .osu file with [osu-pp-standard](https://github.com/dotremilie/osu-pp-standard), a JavaScript port of osu!lazer's osu!standard difficulty and performance code (the July 2026 algorithm); its author reports results within 0.04 pp of osu!'s own. The pp of a play can still differ a little from osu!, because WebOsu judges the play itself.

## Running locally

The site is static files with no build step. Serve the repository root with any static file server, for example:

```sh
python -m http.server 8000
```

Then open http://127.0.0.1:8000/.

## Credits

- Predecessors: [WebOsu](https://github.com/111116/webosu) by 111116, and the WebOsu-2 contributors
- Rendering: [PixiJS](https://pixijs.com) v8
- Star rating and pp: [osu-pp-standard](https://github.com/dotremilie/osu-pp-standard), with [osu-classes](https://github.com/kionell/osu-classes) and [osu-parsers](https://github.com/kionell/osu-parsers) by Kionell (MIT, see `scripts/lib/osu-*.LICENSE.txt`)
- Built-in skin: [OWC Skin Remake](https://skins.osuck.net/skins/3301) by R1gel, a remake of the osu! World Cup skin (see [skins/README.md](skins/README.md))
- Beatmap mirrors: SayoBot, Mino (catboy.best) and NeriNyan
- Demo beatmap: Will Stetson - Harumachi Clover (Swing Arrangement), mapped by Le Mirai

## License

The code is released under the [MIT license](LICENSE). Some media files belong to [ppy](https://github.com/ppy/) and others; check their licenses before reusing them.
