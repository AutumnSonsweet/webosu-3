<div align="center">

<img src="icons/logo.png" width="96" alt="">

# WebOsu 3

osu! in the browser (osu!standard)

[Play now](https://autumnsonsweet.github.io/webosu-3/) | [简体中文](README.zh-CN.md)

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu 3 playing Harumachi Clover (Swing Arrangement) [Extra] on autoplay, with the OWC skin">

</div>

## About

WebOsu 3 carries on from [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io), which grew out of [WebOsu](https://github.com/111116/webosu) by 111116. WebOsu-2 was discontinued in October 2026, when its maintainers moved on to [wosu!](https://github.com/Mostlime12195/wosu).

It is an unofficial implementation of [osu!](https://osu.ppy.sh). Only the standard mode is supported, and scoring and judgement differ from the official client.

## Features

### Beatmaps

- Search through SayoBot with advanced filters: status, genre and language, and ranges of stars, AR, OD, CS, HP, length and BPM. The search is kept in the URL, so you can bookmark it.
- Downloaded beatmaps are cached in the browser (256 MB by default) and open without downloading again.
- Batch download, into the cache or as `.osz` files.
- Play history with the grade, mods, pp and accuracy of every play. Filter it, sort it, or play a map again.

### Gameplay

- Mouse, tablet, keyboard and touch screens.
- A mods screen (F1) with the usual mods and McOsu-style fine control over speed, CS, AR, OD and HP.
- Live pp, star rating, unstable rate and more while you play, plus a key counter and a hit error meter.
- Two built-in skins: WebOsu's default and [OWC Skin Remake](https://skins.osuck.net/skins/3301).
- Tuned for performance: objects are created as they come and released once done; clicks are judged by when they happened, and slider sounds follow the music clock, so neither drifts when frames drop.

<p align="center"><img src="screenshots/mods-en.png" width="720" alt="The mods screen with DoubleTime and Hidden selected"></p>

### Phones

- Touch play as in osu!droid: every finger is a cursor of its own, so one hand can hold the objects while the other taps anywhere.
- Scrolling, zooming, long-press menus and other browser gestures are off during play.

### Other

- English and Simplified Chinese.
- Export your settings, favourites and history, and import them on another device.

## FAQ

**The game stutters.**

Right after the map that stuttered, generate a performance report under Settings > Display, copy it and paste it into an [issue](https://github.com/AutumnSonsweet/webosu-3/issues). It covers the browser, GPU and frame timings.

**Beatmaps won't load or download.**

They come from public mirrors. Pick another one under Settings > Beatmaps.

**Are pp and star rating accurate?**

They are computed with wosu!'s port of the osu! difficulty and performance formulas. They are estimates and can differ a little from the website.

## Running locally

The site is static files with no build step. Serve the repository root with any static file server, for example:

```sh
python -m http.server 8000
```

Then open http://127.0.0.1:8000/.

## Development

```sh
node tests/run.js                  # run the tests (Node.js only)
npx -p typescript@5.9.3 tsc -p .   # type-check
```

On every push to `master`, GitHub Actions runs the tests and checks and publishes a minified copy to the `gh-pages` branch.

## Credits

- Predecessors: [WebOsu](https://github.com/111116/webosu) by 111116, and the WebOsu-2 contributors
- Rendering: [PixiJS](https://pixijs.com) v8
- Star rating and pp: [wosu!](https://github.com/Mostlime12195/wosu) (MIT, see `scripts/pp/LICENSE-wosu.txt`)
- Built-in skin: [OWC Skin Remake](https://skins.osuck.net/skins/3301) by R1gel, a remake of the osu! World Cup skin (see [skins/README.md](skins/README.md))
- Beatmap mirrors: SayoBot, Mino (catboy.best) and NeriNyan
- Demo beatmap: Will Stetson - Harumachi Clover (Swing Arrangement), mapped by Le Mirai

## License

The code is released under the [MIT license](LICENSE). Some media files belong to [ppy](https://github.com/ppy/) and others; check their licenses before reusing them.
