<div align="center">

<img src="icons/icon-192.png" width="88" alt="">

# WebOsu 3

Play osu! standard beatmaps in your browser, on a computer or a phone. Nothing to install.

**[Play now](https://autumnsonsweet.github.io/webosu-3/)** · English · [简体中文](README.zh-CN.md)

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu 3 playing Harumachi Clover (Swing Arrangement) [Extra] on autoplay, with the OWC skin">

</div>

WebOsu 3 is an unofficial web client for the standard mode of [osu!](https://osu.ppy.sh). It carries on from [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io), itself based on [the original WebOsu](https://github.com/111116/webosu); WebOsu-2's maintainers moved on to [wosu!](https://github.com/Mostlime12195/wosu) in October 2026.

Only osu! standard is supported, and scoring and judgement can differ from the official game.

## Features

**Finding beatmaps**

- Browse new and popular maps, or search by title, artist, mapper, tags or source. Filter by status, genre and language, and by ranges of stars, AR, OD, CS, HP, length and BPM. A search lives in the address bar, so you can bookmark it.
- Maps you download stay in the browser (256 MB by default) and open straight away next time. When space runs out, the maps you played longest ago go first.
- Batch download: tick a few maps, then keep them in the browser or save them as `.osz` files.
- History keeps every play with its grade, mods, hit counts, pp and accuracy. Sort and filter it, or play a map again.

**Playing**

- Mouse, tablet, keyboard and touch screens. An optional high precision mode reads raw mouse movement, like osu!'s raw input.
- A mods screen (F1) with the usual mods, plus a speed slider (0.5x to 2x) and CS, AR, OD and HP overrides.
- Live pp, star rating, unstable rate and other stats on the left, as in McOsu, plus a key counter and a hit error meter.
- Two skins: WebOsu's default and [OWC Skin Remake](https://skins.osuck.net/skins/3301).

<p align="center"><img src="screenshots/mods-en.png" width="720" alt="The mods screen with DoubleTime and Hidden selected"></p>

**On phones**

- Touch play works like osu!droid: every finger is a cursor of its own. Rest one hand on the objects and tap anywhere with the other, or tap the objects with two fingers in turn.
- A map opens fullscreen and turns sideways where the browser allows it.
- Install it as an app to make Back pause the map (see the [FAQ](#faq)).

**Everything else**

- English and Simplified Chinese.
- Export your settings, favourites and history to a file, and import them on another device.
- A performance report (Settings > Display) for tracking down stutter.

## FAQ

**Back leaves fullscreen instead of pausing.**
In browser fullscreen, Android's Back (the key or the edge swipe) belongs to the browser, and a web page cannot intercept it. The map pauses, and a tap on the pause menu returns to fullscreen. To make Back only pause, install WebOsu as an app from the browser menu (Install app, or Add to Home screen) and open it from the home screen.

**My fingers stop responding when three are on the screen.**
That is the phone's own three-finger gesture, usually a three-finger screenshot (vivo and Xiaomi phones have one). The system takes the touches before the browser sees them, so the game cannot block it. Turn the gesture off in the system settings; searching them for "three finger" usually finds it.

**The game stutters.**
Open Settings > Display > Performance report right after the map that stuttered, copy the report and paste it into an [issue](https://github.com/AutumnSonsweet/webosu-3/issues). It covers the browser, GPU, frame timings and why the map paused.

**Beatmaps won't load or download.**
They come from public mirrors. Try another one under Settings > Beatmaps.

**Are pp and star rating the official values?**
They are estimates from wosu!'s port of the osu! difficulty and performance formulas, so they can differ a little from the website.

## Running locally

The site is plain static files with no build step. Serve the repository root with any web server:

```sh
python -m http.server 8000
```

Then open http://127.0.0.1:8000/.

## Development

```sh
node tests/run.js                     # tests: Node.js only, no packages to install
npx -p typescript@5.9.3 tsc -p .      # type-check the files marked // @ts-check
```

Three gameplay tests need the test map's song, which is not in the repository. Put it at `tests/fixtures/map1/audio.mp3`, or they are skipped.

Every push to `master` runs the tests, the type check, a syntax check and a minification check, then publishes a minified copy to the `gh-pages` branch, which serves the site.

## Credits

- [WebOsu](https://github.com/111116/webosu) by 111116, and WebOsu-2 by its contributors.
- [PixiJS](https://pixijs.com) v8 for rendering.
- [OWC Skin Remake](https://skins.osuck.net/skins/3301) by R1gel, a remake of the osu! World Cup skin (see [skins/README.md](skins/README.md)).
- Star rating and pp from [wosu!](https://github.com/Mostlime12195/wosu) (MIT, see `scripts/pp/LICENSE-wosu.txt`).
- The beatmap mirrors listed in Settings.
- The gameplay clip shows Will Stetson's Harumachi Clover (Swing Arrangement), mapped by Le Mirai.

## License

The code is under the [MIT license](LICENSE). Some media files belong to [ppy](https://github.com/ppy/) and others; check their licenses before reusing them.
