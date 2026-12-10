// scripts/volumecontrol.js and scripts/overlay/volume.js: the wheel's
// master, music and effects volumes during play, and their meters.
"use strict";
const H = require("./helpers");

global.window = global.window || {};
global.document = global.document || { body: { addEventListener() {} }, addEventListener() {}, hidden: false };
H.loadModule("scripts/lib/pixi.mjs");
const { VolumeControl, wheelNotches } = H.loadModule("scripts/volumecontrol.js");
const VolumeMenu = H.loadModule("scripts/overlay/volume.js").default;

test("volume: a wheel's turn in notches, whatever it counts in", () => {
  H.eq(wheelNotches({ deltaY: 100, deltaMode: 0 }), -1, "100 px down: a notch quieter");
  H.eq(wheelNotches({ deltaY: -3, deltaMode: 1 }), 1, "3 lines up: a notch louder");
  H.eq(wheelNotches({ deltaY: 1, deltaMode: 2 }), -1, "a page");
  H.eq(wheelNotches({ deltaY: undefined }), 0, "nothing");
});

test("volume: 5% a notch on the chosen volume, within 0 and 100, small steps adding up", () => {
  const game = { masterVolume: 0.6, musicVolume: 1, effectVolume: 0.03 };
  const v = new VolumeControl(game);
  H.eq(v.selected, "master", "the master first");
  H.eq(v.turn(1), true, "turned");
  H.near(game.masterVolume, 0.65, 1e-9, "louder");
  v.select("music");
  H.eq(v.turn(1), false, "the music at 100 already");
  H.eq(game.musicVolume, 1, "not past it");
  v.select("effects");
  v.turn(-1);
  H.eq(game.effectVolume, 0, "not under 0");
  for (let i = 0; i < 4; ++i) v.turn(0.1);
  H.eq(game.effectVolume, 0.02, "a fifth of a notch is a percent");
  v.turn(0.1);
  v.turn(-0.1);
  H.eq(game.effectVolume, 0.02, "half a percent back: the half forgotten, nothing changes");
  H.deepEq(v.settings(), { mastervolume: 65, musicvolume: 100, effectvolume: 2 }, "for the settings");
});

test("volume: the meters stack at the left, the master on top; hovering one picks it", () => {
  const menu = new VolumeMenu({ width: 1920, height: 1080 });
  const { master, music, effects } = menu.meters;
  H.assert(master.y < music.y && music.y < effects.y, "master, music, effects from the top");
  H.assert(master.r > music.r, "the master larger");
  H.near((master.y - master.r + effects.y + effects.r) / 2, 540, 1e-6, "centred up and down");
  H.assert(master.x - master.r > 0 && master.x - master.r < 30, "against the left edge");
  H.eq(master.x - master.r, music.x - music.r, "their left edges in line");
  H.eq(menu.meterAt(music.x, music.y), "music", "on the music meter");
  H.eq(menu.meterAt(music.x + music.r + 40, music.y), "music", "on its label");
  H.eq(menu.meterAt(effects.x, effects.y + effects.r), "effects", "the effects' edge");
  H.eq(menu.meterAt(900, music.y), null, "far to the right");
  H.eq(menu.meterAt(master.x, 20), null, "above them");

  const control = new VolumeControl({ masterVolume: 0.5, musicVolume: 0.8, effectVolume: 1 });
  menu.update(0, control, false);
  H.eq(menu.visible, false, "hidden until turned");
  menu.show();
  menu.update(100, control, false);
  H.eq(menu.visible, true, "shown");
  H.eq(music.number.text, "80", "each its volume");
  H.eq(master.scale.x > music.scale.x, true, "the chosen one stands out");
  control.select("music");
  menu.update(200, control, true);
  H.eq(music.scale.x > master.scale.x, true, "the choice follows");
  menu.update(1400, control, false);
  H.eq(menu.alpha, 1, "held");
  menu.update(1550, control, false);
  H.assert(menu.alpha < 1 && menu.alpha > 0, "fading");
  menu.update(1750, control, false);
  H.eq(menu.visible, false, "gone 1.5 s after the last turn or hover");

  const big = master.r;
  menu.resize({ width: 1280, height: 720 });
  H.assert(master.r < big && master.y < 400, "laid out for a new size");
});
