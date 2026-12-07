# WebOsu 3

English | [简体中文](README.zh-CN.md)

Play osu! standard beatmaps in the browser, with nothing to install: **https://autumnsonsweet.github.io/webosu-3/**

WebOsu 3 continues [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io), which its maintainers discontinued in October 2026 in favour of [wosu!](https://github.com/Mostlime12195/wosu). WebOsu-2 itself continued [the original WebOsu](https://github.com/111116/webosu). It is an unofficial implementation of [osu!](https://osu.ppy.sh): only the osu! standard mode is supported, and scoring and judgement can differ from the official game.

![game in action](screenshots/clip3.gif)

## What WebOsu 3 adds

- **Interface in English or Simplified Chinese.** It follows the browser language by default; you can change it under Settings > Display.
- **A redesigned interface.** A slim top bar; beatmap cards four to a row on a laptop screen (each home page section fills two rows), with the status, difficulties, length and badges on the card and the download progress along its bottom edge; sliders and checkboxes in osu!stable's style.
- **One page for the whole site.** Home, Latest, Popular, Search, Favourites, Local, History and FAQ switch in place: the game, skin and hitsounds load once, and each list keeps its cards and scroll position.
  - Local lists the maps kept in the browser, with their sizes, sorted by when they were played or added, title, artist or size, and filtered by name. Each card has a tick box and a bin. Drag from a tick box across other cards to pick them all (on a touch screen too), or drag a box over them with the mouse from an empty spot; Shift picks a run and Ctrl+A all of them. Save .osz saves the picked maps as files. A delete can be undone for a few seconds.
  - History shows each play's grade, mods, 300/100/50/miss counts, pp, accuracy, score and combo. Filter it by name, grade and mods, keep only the best play of each difficulty, and sort by date, pp, score, accuracy, stars, combo or misses. Each play can be played again or located in Search, where its card lights up with the difficulty played marked.
  - Right-click a beatmap card (or long-press it on a touch screen) to open its difficulties, preview it, favourite it, save the .osz, select it for a batch download, delete it from Local, copy the set ID, open it on the osu! website, or search for more by its artist or mapper. A play in History has Play again (current mods), Play again (original mods), each showing the mods it uses, View beatmap and Delete record (which can be undone for a few seconds). Shift+right-click, selected text, text fields and links leaving the page keep the browser's own menu.
- **Advanced search** through SayoBot: search in the title, artist, mapper, difficulty name, tags or source; filter by status, genre and language, and by ranges of stars, AR, OD, CS, HP, length and BPM (a slider with two handles, or typed); sort by newest, most played, most favourited, highest or lowest difficulty. Most played and most favourited are sorted among the newest 3000 or so matches. The search is kept in the address, so it can be bookmarked.
- **Downloaded beatmaps are kept in the browser** (up to 256 MB by default, Settings > Beatmaps), so a map opens again without downloading, and its card says Local. When the space runs out, the maps played longest ago are deleted first.
- **Batch download.** Latest, Popular, Search and Favourites have a Batch download button: tick the maps (drag across the tick boxes, Select all, or Select in a card's right-click menu), then choose Download to Local or Save .osz. Two maps download at a time; a line in the download box counts them and has Stop, and a notice says how it went. Download to Local stops when Local is full.
- **Moving to another browser or device** (Settings > Data). Export saves the settings, favourites, play history and the list of maps kept in Local as one JSON file, without the beatmap files. Import replaces the settings, adds the favourites and plays that are new (History keeps the newest 1000), and lists the maps that were kept in Local, where Download all fetches them again.
- **Settings without leaving the page.** The Settings link opens them over the page you are on; close them (or press Esc) and you are back where you were in the beatmap list. The sections are listed at the side, with a search box.
- **Input**
  - Hit keys are read before browser extensions can take them.
  - Space skips the intro and resumes from the pause menu. The pause menu, laid out like osu!lazer's, shows the retries, how far into the song you are and the accuracy; the arrow keys choose a button.
  - Optional high precision mouse: pointer lock with raw movement and a sensitivity setting, like osu!'s raw input.
  - Touch screens, as in osu!droid: every finger is a cursor of its own, with no aiming hand and no tapping hand. A finger landing hits the earliest object that can be hit now, under it or under any other finger down at the time: rest or slide one hand on the objects and tap anywhere with the other (beside the playfield is out of the way), or tap the objects with two fingers in turn, either hand in any order. No tap takes the cursor from another finger. While any finger is down, sliders and spinners are held: a slider follows any finger in its follow circle, and a spinner turns with the finger turning most. Each press takes the first free button, M1 then M2, for the key counter, and each finger releases only its own. Every finger has a cursor and a trail of its own, none of them the main one; a cursor pops as its finger lands, and the one where a hit is judged pops then. While a map plays, the browser's own gestures are off: no scrolling, pull-to-refresh, zooming, selecting or long-press menu. The phone's own gestures a page cannot turn off: a three-finger screenshot (as on vivo and Xiaomi phones) takes every finger away as soon as three are down, so turn it off in the system settings; the game says so the first time it happens. Maps are played sideways: the map goes fullscreen at the tap that opens it wherever the browser allows, and turns sideways where it can lock the screen (as on Android); elsewhere a note asks to turn the phone, and the map stays paused while it is upright. If it does not go fullscreen, the performance report (Settings > Display) has a "phone:" line saying why. A tap on the pause button in the top right corner pauses, and so does Back. In browser fullscreen, Android's Back (the key or the edge swipe) belongs to the browser and leaves fullscreen: the map pauses, a notice says so once, and a tap on the pause menu goes back to fullscreen. Installed as an app (the browser's menu: Install app or Add to Home screen), WebOsu opens fullscreen by itself, and Back only pauses; Back again continues, and on the results it goes back to the list.
- **Mods screen.** Open it with Mods in the navigation bar or with F1. The mods are grouped by kind in osu!lazer's colours; beside them, sliders set a speed multiplier (0.5x to 2x) and circle size, approach rate, overall difficulty and HP drain values that replace the beatmap's. Approach rate and overall difficulty scale with the speed, or stay as set when locked. The screen shows the values the map plays at and the score multiplier. Hold Alt while dragging a slider (or with the arrow keys) for steps of 0.01, as in McOsu. The screen shrinks to fit the window instead of scrolling.
- **Downloads** show their progress on the card and in a small box at the bottom left, which hides again once they are done. The game itself (scripts, skin, hitsounds) loads silently as the page opens; a difficulty picked before it has loaded starts once it has, and the box shows what is still loading meanwhile, or what failed.
- **Sound.** Slider ticks and slider ends are timed on the music clock, so they stay on the beat when frames drop.
- **Display**
  - The hardware cursor is on by default.
  - A key counter at the right edge with K1, K2, M1 and M2, as in osu!, and the hit error meter at the bottom center.
  - Statistics at the left edge while you play, as in McOsu: live pp and the pp of a perfect play, star rating, BPM, AR, CS, OD, HP, unstable rate, misses and the 300 hit window. Choose the lines under Settings > Display. Star rating and pp are estimates from wosu!'s port of the osu! difficulty and performance formulas, so they can differ from the official values.
  - Render scale setting, native resolution by default.
  - Optional FPS counter.
  - Experimental low-latency rendering: frames are shown without waiting for the browser's compositor.
- **Performance report** (Settings > Display). It lists browser, GPU and display details, runs a 5-second smoothness test of the page, and adds the frame timings of the last map you played and its recent events (why it paused, fullscreen and focus changes, touches the system cancelled or never ended). Copy it and paste it when you report stutter or a touch problem.

Beatmaps come from public mirrors; you can choose the mirrors for browsing and for downloads in Settings.

## Running it locally

The site is static files with no build step. Serve the repository root with any web server, for example:

```
python -m http.server 8000
```

Then open http://127.0.0.1:8000/.

## Development

- `node tests/run.js` runs the test suite. It needs Node.js only, with no packages to install. Three gameplay tests also need the test map's song, which is not in the repository: put it at `tests/fixtures/map1/audio.mp3`; without it they skip.
- `npx -p typescript@5.9.3 tsc -p .` type-checks the scripts that start with `// @ts-check`.
- CI runs both, plus a syntax check and a minification smoke test, on every push to `master`.
- Each push to `master` publishes a minified copy to the `gh-pages` branch, which serves the site.

## Credits and license

- WebOsu by [111116](https://github.com/111116/webosu).
- WebOsu-2 by its contributors.
- Rendering by [PixiJS](https://pixijs.com) v8.
- [OWC Skin Remake](https://skins.osuck.net/skins/3301) by R1gel, a remake of the osu! World Cup tournament skin, bundled under `skins/owc/` (see [skins/README.md](skins/README.md)).
- Star rating and pp from [wosu!](https://github.com/Mostlime12195/wosu) (MIT license, see `scripts/pp/LICENSE-wosu.txt`).
- Beatmap mirrors as listed in Settings.

The code is under the MIT license (see [LICENSE](LICENSE)). Some media files are copyrighted by [ppy](https://github.com/ppy/) and others; check their licenses before you reuse them.
