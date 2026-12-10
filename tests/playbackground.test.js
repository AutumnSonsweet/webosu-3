// scripts/playbackground.js: the picture or video under a play, set up on
// a Playback (here a stand-in with the fields it reads).
"use strict";
const H = require("./helpers");

global.window = global.window || { innerWidth: 1000, innerHeight: 500, devicePixelRatio: 1 };
global.window.innerWidth = 1000;
global.window.innerHeight = 500;
const { installBackground } = H.loadModule("scripts/playbackground.js");

function play(over) {
  const pb = Object.assign({
    game: { backgroundDimRate: 0.6, backgroundVideo: false, stage: { addChildAt() {}, removeChild() {} } },
    wait: 1000, backgroundFadeTime: 800, playbackRate: 1.5,
  }, over || {});
  installBackground(pb);
  return pb;
}
function sprite(w, h) {
  return { tint: 0, x: 0, y: 0, texture: { width: w, height: h }, scale: { v: 0, set(v) { this.v = v; } } };
}

test("playbackground: dimmed in the play, fading in during the lead-in; full again for the results", () => {
  const pb = play();
  pb.updateBackground(0); // nothing loaded yet
  pb.undimBackground();
  H.eq(pb.background, null, "no background: nothing to do, nothing thrown");
  pb.background = sprite(100, 100);
  pb.updateBackground(0);
  const dim = Math.round(255 * 0.4);
  H.eq(pb.background.tint, (dim << 16) | (dim << 8) | dim, "dimmed by the setting");
  pb.updateBackground(-1000 - 800);
  H.eq(pb.background.tint, 0xffffff, "a lead-in before the fade: full brightness");
  pb.updateBackground(-1000 - 400);
  const half = Math.round(255 * 0.7);
  H.eq(pb.background.tint, (half << 16) | (half << 8) | half, "halfway through the fade");
  pb.undimBackground();
  H.eq(pb.background.tint, 0xffffff);
});

test("playbackground: covers the window after a resize", () => {
  const pb = play();
  pb.fitBackground(); // none yet
  pb.background = sprite(400, 400);
  pb.fitBackground();
  H.eq(pb.background.x, 500);
  H.eq(pb.background.y, 250);
  H.eq(pb.background.scale.v, 2.5, "the wider side covers");
});

test("playbackground: the video's time follows the song past its offset; it starts after the lead-in", async () => {
  const pb = play();
  H.eq(pb.videoTimeFor(5000), null, "no video");
  pb.bgVideo = { el: null, offset: 2000 };
  H.eq(pb.videoTimeFor(1000), null, "before the video starts");
  H.eq(pb.videoTimeFor(3500), 1.5, "seconds into the video");
  let synced = 0;
  pb.syncVideoBG = () => { synced++; };
  pb.startVideoAfter(30); // 30 ms of song at 1.5x: 20 ms
  await new Promise((r) => setTimeout(r, 60));
  H.eq(synced, 1, "synced once the lead-in is over");
  pb.bgVideo = null;
  pb.startVideoAfter(0);
  await new Promise((r) => setTimeout(r, 20));
  H.eq(synced, 1, "videos off: no timer");
  pb.destroyBackground();
  H.eq(pb.bgVideo, null);
  H.eq(pb.backgroundRT, null);
});
