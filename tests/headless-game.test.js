// Headless gameplay test: decode a REAL beatmap, boot a REAL Playback,
// advance a manual audio clock and assert the game clock stays finite,
// objects stream in, and nothing throws. The beatmap is a real one
// (tests/fixtures/map1); its song is two seconds of silence in its place
// (the real one is copyrighted), which is enough: decoding is stubbed
// (helpers.js makeAudioContextStub) and only the file's bytes are read.
"use strict";
const fs = require("fs");
const path = require("path");
const H = require("./helpers");

const FIXDIR = path.join(__dirname, "fixtures", "map1");

global.window = {
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener() {}, removeEventListener() {},
};
{
  const dom = H.createDom();
  dom.byId.set("game-area", H.makeElement("div"));
  dom.byId.set("pause-menu", H.makeElement("div"));
  global.document = dom.document;
}
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
// header parsing is covered elsewhere; empty tags => default offset
global.mp3Parser = { readTags: () => [] };
if (!global.__audioCtxStub) global.__audioCtxStub = H.makeAudioContextStub({ currentTime: 1000 });
const ctx = global.__audioCtxStub;
global.AudioContext = function () { return ctx; };
global.FileReader = class {
  readAsArrayBuffer(blob) {
    this.result = blob._buf;
    setTimeout(() => this.onload && this.onload({ target: this }), 0);
  }
};
global.URL.createObjectURL = () => "blob:stub";
global.URL.revokeObjectURL = () => {};
global.Skin = new Proxy({}, { get: () => new PIXI.Texture() });
global.game = null; // set per test (playerActions reads bare `game` too)

function snd() { return { volume: 1, play() {} }; }
function makeGame(over) {
  const game = {
    window: global.window, stage: new PIXI.Container(), scene: null,
    updatePlayerActions() {},
    backgroundDimRate: 0.6, backgroundBlurRate: 0, cursorSize: 1, showhwmouse: false,
    snakein: true, snakeout: true, autofullscreen: false,
    allowMouseButton: true, allowMouseScroll: false,
    K1keycode: 90, K2keycode: 88,
    masterVolume: 0.6, effectVolume: 1, musicVolume: 1, beatmapHitsound: true,
    globalOffset: 0, backgroundVideo: false,
    easy: false, daycore: false, hardrock: false, nightcore: false, hidden: false,
    doubletime: false, halftime: false,
    autoplay: false, autopilot: false, relax: false,
    hideNumbers: false, hideGreat: false, hideFollowPoints: false,
    mouseX: 256, mouseY: 192, mouse: null,
    K1down: false, K2down: false, M1down: false, M2down: false, down: false,
    paused: false, finished: false, cursor: null,
    sample: {
      1: { hitnormal: snd(), hitwhistle: snd(), hitfinish: snd(), hitclap: snd(), slidertick: snd() },
      2: { hitnormal: snd(), hitwhistle: snd(), hitfinish: snd(), hitclap: snd(), slidertick: snd() },
      3: { hitnormal: snd(), hitwhistle: snd(), hitfinish: snd(), hitclap: snd(), slidertick: snd() },
    },
    sampleSet: 1, sampleComboBreak: snd(),
  };
  Object.assign(game, over || {});
  global.game = game;
  return game;
}

function stubZip(extra) {
  const files = fs.readdirSync(FIXDIR);
  const children = files.map((name) => ({
    name,
    getText(cb) { cb(fs.readFileSync(path.join(FIXDIR, name), "utf8")); },
    getBlob(mime, cb) {
      const buf = fs.readFileSync(path.join(FIXDIR, name));
      cb({ _buf: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), type: mime });
    },
  }));
  if (extra) children.push(extra);
  return {
    children,
    getChildByName(name) {
      const f = children.find((c) => c.name === name);
      return f || null; // zip-fs returns null when missing
    },
  };
}

const Osu = H.loadModule("scripts/osu.js").default;
const Playback = H.loadModule("scripts/playback.js").default;

async function bootTrack(versionMatch, over) {
  const game = makeGame(over);
  game.stage = new PIXI.Container();
  const osu = new Osu(stubZip());
  await new Promise((resolve, reject) => {
    osu.ondecoded = () => resolve();
    osu.onerror = (e) => reject(new Error("osu error: " + e));
    osu.load();
    setTimeout(() => reject(new Error("decode timeout")), 5000);
  });
  osu.filterTracks();
  const track = osu.tracks.find((t) => (t.metadata.Version || "").includes("Normal")) || osu.tracks[0];
  const pb = new Playback(game, osu, track);
  await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error("audio decode timeout")), 5000);
    const prev = osu.onready;
    osu.onready = () => { clearTimeout(to); if (prev) prev(); resolve(); };
    pb.load();
  });
  return { game, osu, track, pb };
}

test("headless: real map boots, clock finite, objects stream", async () => {
  const { pb } = await bootTrack("Normal");
  pb.start();
  let nanFrames = 0, maxUpcoming = 0, lastTime = -Infinity, threw = null;
  for (let f = 0; f < 600; f++) {
    ctx.currentTime += 0.016; // 16ms of audio per frame
    try {
      pb.render(performance.now());
    } catch (e) { threw = threw || e; break; }
    const t = pb.osu.audio.getPosition() * 1000;
    if (!Number.isFinite(t)) nanFrames++;
    else lastTime = t;
    maxUpcoming = Math.max(maxUpcoming, pb.upcomingHits.length);
    if (pb.ended) break;
  }
  if (threw) throw threw;
  H.eq(nanFrames, 0, "no NaN clock frames");
  H.assert(lastTime > 0, "clock advances, got " + lastTime);
  H.assert(maxUpcoming > 0, "hit objects streamed into upcomingHits");
  // progress overlay texts never NaN
  for (const s of [pb.progressOverlay.remaining.text, pb.progressOverlay.past.text]) {
    H.assert(s.indexOf("NaN") === -1, "timer text clean, got " + s);
  }
  pb.destroy();
});

test("headless: enabled video becomes a texture sprite, canvas untouched", async () => {
  global.window.app = { view: { style: {} }, renderer: { background: { color: 0x111111, alpha: 1 } } };
  global.HTMLVideoElement = global.HTMLVideoElement || class HTMLVideoElement {};
  const createdVideos = [];
  const docCreate = document.createElement.bind(document);
  document.createElement = (tag) => {
    const el = docCreate(tag);
    if (String(tag).toLowerCase() === "video") {
      Object.setPrototypeOf(el, global.HTMLVideoElement.prototype);
      createdVideos.push(el);
    }
    return el;
  };
  try {
    const game = makeGame({ backgroundVideo: true });
    const mp4bytes = fs.readFileSync(path.join(FIXDIR, "audio.mp3"));
    const osu = new Osu(stubZip({
      name: "bg.mp4",
      getText(cb) { cb(""); },
      getBlob(mime, cb) { cb({ _buf: mp4bytes.buffer.slice(mp4bytes.byteOffset, mp4bytes.byteOffset + mp4bytes.byteLength), type: mime }); },
    }));
    await new Promise((resolve, reject) => {
      osu.ondecoded = () => resolve();
      osu.onerror = (e) => reject(new Error("osu error: " + e));
      osu.load();
      setTimeout(() => reject(new Error("decode timeout")), 5000);
    });
    osu.filterTracks();
    const track = osu.tracks.find((t) => (t.metadata.Version || "").includes("Normal")) || osu.tracks[0];
    track.video = { filename: "bg.mp4", offset: 0 };
    const createdVideos = [];
    const docCreate = document.createElement.bind(document);
  document.createElement = (tag) => {
    const el = docCreate(tag);
    if (String(tag).toLowerCase() === "video") {
      Object.setPrototypeOf(el, global.HTMLVideoElement.prototype);
      createdVideos.push(el);
    }
    return el;
  };
  global.HTMLVideoElement = global.HTMLVideoElement || class HTMLVideoElement {};
    const pb = new Playback(game, osu, track);
    H.eq(createdVideos.length, 1, "one video element created (detached, not DOM)");
    const area = document.getElementById("game-area");
    H.eq(area.children.filter((c) => c.className === "bg-video").length, 0, "no DOM overlay");
    createdVideos[0].dispatchEvent("canplay"); // metadata ready -> build sprite
    H.assert(pb.bgVideo && pb.bgVideo.el, "video layer registered");
    H.assert(pb.background && pb.background.visible !== false, "cover swapped for video sprite");
    H.eq(global.window.app.renderer.background.alpha, 1, "canvas stays opaque");
    await new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error("audio decode timeout")), 5000);
      const prev = osu.onready;
      osu.onready = () => { clearTimeout(to); if (prev) prev(); resolve(); };
      pb.load();
    });
    pb.start();
    for (let f = 0; f < 150; f++) {
      ctx.currentTime += 0.016;
      pb.render(performance.now());
    }
    // video clock follows audio (offset 0 here)
    const want = pb.osu.audio.getPosition();
    H.assert(want > 0, "past lead-in, got " + want);
    H.assert(Math.abs(createdVideos[0].currentTime - want) < 0.2,
      "video synced to audio, got " + createdVideos[0].currentTime + " vs " + want);
    pb.destroy();
  } finally {
    delete global.window.app;
    document.createElement = docCreate;
  }
});

test("headless: video element error toasts, cover stays, game plays on", async () => {
  global.window.app = { view: { style: {} }, renderer: { background: { color: 0x111111, alpha: 1 } } };
  const toasts = [];
  global.showErrorToast = (m) => toasts.push(m);
  const createdVideos = [];
  const docCreate = document.createElement.bind(document);
  document.createElement = (tag) => {
    const el = docCreate(tag);
    if (String(tag).toLowerCase() === "video") createdVideos.push(el);
    return el;
  };
  try {
    const game = makeGame({ backgroundVideo: true });
    const mp4bytes = fs.readFileSync(path.join(FIXDIR, "audio.mp3"));
    const osu = new Osu(stubZip({
      name: "bg.mp4",
      getText(cb) { cb(""); },
      getBlob(mime, cb) { cb({ _buf: mp4bytes.buffer.slice(mp4bytes.byteOffset, mp4bytes.byteOffset + mp4bytes.byteLength), type: mime }); },
    }));
    await new Promise((resolve, reject) => {
      osu.ondecoded = () => resolve();
      osu.onerror = (e) => reject(new Error("osu error: " + e));
      osu.load();
      setTimeout(() => reject(new Error("decode timeout")), 5000);
    });
    osu.filterTracks();
    const track = osu.tracks.find((t) => (t.metadata.Version || "").includes("Normal")) || osu.tracks[0];
    track.video = { filename: "bg.mp4", offset: 0 };
    const pb = new Playback(game, osu, track);
    H.eq(createdVideos.length, 1, "video element created");
    const vid = createdVideos[0];
    vid.dispatchEvent("error"); // unplayable file
    H.assert(toasts.some((m) => m.indexOf("failed to play") !== -1), "explains failure, got " + JSON.stringify(toasts));
    H.eq(pb.bgVideo, null, "dead layer unregistered");
    H.eq(global.window.app.renderer.background.alpha, 1, "canvas stays opaque");
    if (pb.background) H.eq(pb.background.visible, true, "cover intact");
    await new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error("audio decode timeout")), 5000);
      const prev = osu.onready;
      osu.onready = () => { clearTimeout(to); if (prev) prev(); resolve(); };
      pb.load();
    });
    pb.start();
    let maxUpcoming = 0, lastTime = -Infinity;
    for (let f = 0; f < 300; f++) {
      ctx.currentTime += 0.016;
      pb.render(performance.now());
      const t = pb.osu.audio.getPosition() * 1000;
      if (Number.isFinite(t)) lastTime = t;
      maxUpcoming = Math.max(maxUpcoming, pb.upcomingHits.length);
      if (pb.ended) break;
    }
    H.assert(lastTime > 0, "audio advances despite dead video");
    H.assert(maxUpcoming > 0, "objects stream despite dead video");
    pb.destroy();
  } finally {
    delete global.window.app;
    delete global.showErrorToast;
    document.createElement = docCreate;
  }
});

test("headless: legacy avi skips video, toasts, game plays as normal", async () => {
  const toasts = [];
  global.showErrorToast = (m) => toasts.push(m);
  try {
    const game = makeGame({ backgroundVideo: true });
    const osu = new Osu(stubZip());
    await new Promise((resolve, reject) => {
      osu.ondecoded = () => resolve();
      osu.onerror = (e) => reject(new Error("osu error: " + e));
      osu.load();
      setTimeout(() => reject(new Error("decode timeout")), 5000);
    });
    osu.filterTracks();
    const track = osu.tracks.find((t) => (t.metadata.Version || "").includes("Normal")) || osu.tracks[0];
    track.video = { filename: "old.avi", offset: 0 }; // legacy container
    const pb = new Playback(game, osu, track);
    const area = document.getElementById("game-area");
    H.eq(area.children.filter((c) => c.className === "bg-video").length, 0, "no video element for avi");
    H.assert(toasts.some((m) => m.indexOf(".avi") !== -1), "explains legacy format, got " + JSON.stringify(toasts));
    await new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error("audio decode timeout")), 5000);
      const prev = osu.onready;
      osu.onready = () => { clearTimeout(to); if (prev) prev(); resolve(); };
      pb.load();
    });
    pb.start();
    let maxUpcoming = 0, lastTime = -Infinity;
    for (let f = 0; f < 300; f++) {
      ctx.currentTime += 0.016;
      pb.render(performance.now());
      const t = pb.osu.audio.getPosition() * 1000;
      if (Number.isFinite(t)) lastTime = t;
      maxUpcoming = Math.max(maxUpcoming, pb.upcomingHits.length);
      if (pb.ended) break;
    }
    H.assert(lastTime > 0, "audio advances, got " + lastTime);
    H.assert(maxUpcoming > 0, "objects stream, avi is display-only");
    pb.destroy();
  } finally {
    delete global.showErrorToast;
  }
});

test("headless: rate mods keep song-time chart, set playback rate", async () => {
  // The song clock (audio position x rate) and the decoded chart are both
  // in song time at any rate, so hit times must NOT be rescaled (scaling
  // them once made daycore/nightcore unplayable). Each rate mod only sets
  // the audio rate; rate mods never stack.
  const { osu, track } = await bootTrack("Normal");
  const raw0 = track.hitObjects[0].time;
  H.assert(Number.isFinite(raw0), "fixture has timed objects");
  const cases = [
    [{}, 1.0, true, 1.0],
    [{ doubletime: true }, 1.5, true, 1.12],
    [{ nightcore: true }, 1.5, false, 1.12],
    [{ halftime: true }, 0.75, true, 0.30],
    [{ daycore: true }, 0.75, false, 0.30],
    [{ easy: true }, 1.0, true, 0.50],
    [{ hardrock: true }, 1.0, true, 1.06],
    [{ hidden: true }, 1.0, true, 1.06],
    [{ hardrock: true, doubletime: true }, 1.5, true, 1.06 * 1.12],
  ];
  for (const [flags, rate, preservePitch, scoreMultiplier] of cases) {
    const game = makeGame(flags);
    game.stage = new PIXI.Container();
    const pb = new Playback(game, osu, track);
    H.eq(pb.playbackRate, rate, `rate for ${JSON.stringify(flags)}`);
    H.eq(pb.mods.preservePitch, preservePitch, `pitch mode for ${JSON.stringify(flags)}`);
    H.eq(pb.scoreOverlay.scoreMultiplier, scoreMultiplier, `score multiplier for ${JSON.stringify(flags)}`);
    H.eq(pb.hits[0].time, raw0, `hits unscaled for ${JSON.stringify(flags)}`);
    H.eq(pb.hits[pb.hits.length - 1].time,
      track.hitObjects[track.hitObjects.length - 1].time, "tail unscaled");
    pb.destroy();
  }
});

test("headless: corrupt assisted-input modes resolve to autoplay", async () => {
  const { osu, track, pb: fixturePb } = await bootTrack("Normal");
  fixturePb.destroy();
  const game = makeGame({ autoplay: true, relax: true, autopilot: true });
  game.stage = new PIXI.Container();
  const pb = new Playback(game, osu, track);

  H.eq(game.autoplay, true, "AT remains enabled");
  H.eq(game.relax, false, "RL is cleared");
  H.eq(game.autopilot, false, "AP is cleared");
  H.eq(pb.autoplay, true);
  H.eq(pb.relax, false);
  H.eq(pb.autopilot, false);
  pb.destroy();
});

test("headless: rate-adjusted video stays on the song timeline", async () => {
  const { osu, track, pb: fixturePb } = await bootTrack("Normal");
  fixturePb.destroy();
  const game = makeGame({ doubletime: true });
  game.stage = new PIXI.Container();
  const pb = new Playback(game, osu, track);
  let playCalls = 0;
  pb.audioReady = true;
  osu.audio = { getPosition: () => 2 };
  pb.bgVideo = {
    offset: 500,
    el: {
      paused: true,
      currentTime: 0,
      playbackRate: 1,
      play() { playCalls++; return Promise.resolve(); },
    },
  };

  pb.syncVideoBG(true);
  H.eq(pb.bgVideo.offset, 500, "video offset is not divided by playback rate");
  H.eq(pb.bgVideo.el.currentTime, 1.5, "song position maps directly to video time");
  H.eq(playCalls, 1, "video starts");
  pb.destroyVideoBG();
  pb.destroy();
});

test("headless: Hard Rock reflects the real map across the X-axis", async () => {
  const { osu, track, pb: fixturePb } = await bootTrack("Normal");
  fixturePb.destroy();
  const sourceIndex = track.hitObjects.findIndex(hit => hit.type === "slider");
  const source = track.hitObjects[sourceIndex];
  const originalY = source.y;
  const originalKeyframeY = source.keyframes[0].y;
  const originalCurveY = source.curve.curve[0].y;
  const game = makeGame({ hardrock: true });
  game.stage = new PIXI.Container();
  const pb = new Playback(game, osu, track);
  const reflected = pb.hits[sourceIndex];

  H.eq(reflected.x, source.x, "Hard Rock preserves X");
  H.eq(reflected.y, 384 - source.y, "Hard Rock reflects hit Y");
  H.eq(reflected.keyframes[0].y, 384 - source.keyframes[0].y, "keyframe reflected");
  H.eq(reflected.curve.curve[0].y, 384 - source.curve.curve[0].y, "curve reflected");
  const t = 0.37;
  const points = reflected.curve.curve;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid; else hi = mid;
  }
  const span = points[hi].t - points[lo].t;
  const u = span > 1e-12 ? (t - points[lo].t) / span : 0;
  const expectedY = points[lo].y + (points[hi].y - points[lo].y) * u;
  H.eq(reflected.curve.pointAt(t).y, expectedY, "curve lookup follows rendered geometry");
  H.assert(reflected.curve !== source.curve, "gameplay curve is independent");
  H.eq(source.y, originalY, "decoded hit is not mutated");
  H.eq(source.keyframes[0].y, originalKeyframeY, "decoded keyframe is not mutated");
  H.eq(source.curve.curve[0].y, originalCurveY, "decoded curve is not mutated");

  H.eq(pb.CS, Math.min(track.difficulty.CircleSize * 1.3, 10), "HR CS");
  H.eq(pb.AR, Math.min(track.difficulty.ApproachRate * 1.4, 10), "HR AR");
  H.eq(pb.OD, Math.min(track.difficulty.OverallDifficulty * 1.4, 10), "HR OD");
  H.eq(pb.HP, Math.min(track.difficulty.HPDrainRate * 1.4, 10), "HR HP");
  pb.destroy();
});

test("headless: the HUD sits over the game field in its order, follows a resize, and goes with the play", async () => {
  const { game, pb } = await bootTrack("Normal");
  const at = (o) => game.stage.children.indexOf(o);
  const order = [pb.gamefield, pb.scoreOverlay, pb.errorMeter, pb.progressOverlay, pb.keyCounter,
    pb.breakOverlay, pb.volumeMenu, pb.loadingMenu];
  for (let i = 0; i < order.length; ++i) H.assert(at(order[i]) !== -1, "on the stage: #" + i);
  for (let i = 1; i < order.length; ++i) H.assert(at(order[i - 1]) < at(order[i]), "under the next one: #" + i);
  H.eq(pb.stableHud, null, "no osu! skin: WebOsu's own score line");
  H.eq(pb.scoreOverlay.renderable, true, "and it is drawn");

  // the keys held, for the key counter: the player's, or autoplay's one
  game.K1down = false; game.K2down = true; game.M1down = false; game.M2down = true;
  pb.updateKeyCounter();
  H.deepEq(pb.keyCounter.held, [false, true, false, true], "the player's keys");
  pb.autoplay = true;
  game.down = true;
  pb.keyCounter.autoAction = 0;
  pb.updateKeyCounter();
  H.deepEq(pb.keyCounter.held, [true, false, false, false], "autoplay presses its key alone");
  pb.autoplay = false;

  pb.resizeHud({ width: 800, height: 600 });
  H.eq(pb.scoreOverlay.field.width, 800, "the score line laid out for the new size");

  const overlays = order.slice(1);
  pb.destroy();
  for (let i = 0; i < overlays.length; ++i) H.assert(overlays[i].destroyed, "destroyed with the play: #" + i);
});

test("headless: judgements show in WebOsu's letters, fade, and a missed one counts its default score", async () => {
  const { pb } = await bootTrack("Normal");
  const scored = [];
  const hit = pb.scoreOverlay.hit.bind(pb.scoreOverlay);
  pb.scoreOverlay.hit = (score, max, time) => { scored.push([score, max, time]); return hit(score, max, time); };

  const good = pb.createJudgement(100, 100, 4, 5000, null);
  H.eq(good.visible, false, "hidden until judged");
  pb.invokeJudgement(good, 100, 1000);
  H.eq(good.text, "good");
  H.eq(good.tint, 0x88b300);
  pb.updateJudgement(good, 1050);
  H.assert(Math.abs(good.alpha - 0.5) < 1e-9, "fading in, got " + good.alpha);
  pb.updateJudgement(good, 1501);
  H.eq(good.visible, false, "gone after half a second");

  const late = pb.createJudgement(100, 100, 4, 2000, null);
  pb.updateJudgement(late, 1999);
  H.eq(late.visible, false, "not yet at its final time");
  pb.updateJudgement(late, 2000);
  H.eq(late.text, "miss", "unjudged at its final time: its default score, a miss");
  H.deepEq(scored, [[0, 300, 2000]], "and the score line hears of it once");

  const slider = pb.createJudgement(100, 100, 4, 3000, null);
  slider.defaultScore = 50;
  pb.updateJudgement(slider, 3000);
  H.eq(slider.text, "meh", "a slider whose head was hit: 50");

  pb.hideGreat = true;
  const great = pb.createJudgement(100, 100, 4, 5000, null);
  pb.invokeJudgement(great, 300, 1000);
  H.eq(great.text, "", "hidden greats show no word");
  H.eq(great.tint, 0x66ccff, "(but keep their colour)");
  pb.destroy();
});

test("headless: hitsounds pick the object's sounds and sample sets, at the timing point's volume and the play's rate", async () => {
  const { game, track, pb } = await bootTrack("Normal");
  const played = [];
  for (const set of [1, 2, 3]) {
    for (const name of Object.keys(game.sample[set])) {
      const s = game.sample[set][name];
      s.play = function () { played.push(set + ":" + name + "@" + Math.round(this.volume * 1000) / 1000 + "x" + this.playbackRate); };
    }
  }
  const tp = track.timingPoints[0];
  const vol = (v) => Math.round(game.masterVolume * game.effectVolume * v / 100 * 1000) / 1000;
  const set = tp.sampleSet || game.sampleSet;
  const circle = { type: "circle", hitSound: 2 | 8, hitSample: { normalSet: 0, additionSet: 3, volume: 0 } };
  pb.playHitsound(circle, 0, tp.offset);
  H.deepEq(played, [set + ":hitnormal@" + vol(tp.volume) + "x1", "3:hitwhistle@" + vol(tp.volume) + "x1", "3:hitclap@" + vol(tp.volume) + "x1"],
    "normal in the point's set, whistle and clap in the object's addition set");

  played.length = 0;
  const slider = { type: "slider", hitSample: { volume: 40 }, edgeHitsounds: [0, 4], edgeSets: [{ normalSet: 0, additionSet: 0 }, { normalSet: 2, additionSet: 0 }] };
  pb.playHitsound(slider, 1, tp.offset);
  H.deepEq(played, ["2:hitnormal@" + vol(40) + "x1", "2:hitfinish@" + vol(40) + "x1"], "a slider end's own sounds and set, the object's volume");

  played.length = 0;
  pb.playbackRate = 1.5;
  pb.playTicksound({ hitSample: { volume: 0 } }, tp.offset);
  H.deepEq(played, [set + ":slidertick@" + vol(tp.volume) + "x1.5"], "a tick, at the play's rate");
  pb.destroy();
});

test("headless: the map's own hitsound files replace the skin's where the map asks for them", async () => {
  const BS = H.loadModule("scripts/beatmapsamples.js");
  const { game, track, pb } = await bootTrack("Normal");
  const played = [];
  for (const set of [1, 2, 3]) {
    for (const name of Object.keys(game.sample[set])) {
      game.sample[set][name].play = function () { played.push("skin " + set + ":" + name); };
    }
  }
  const own = (label) => ({ volume: 1, playbackRate: 1, play() { played.push(label + "@" + Math.round(this.volume * 1000) / 1000); } });
  const samples = new BS.BeatmapSamples();
  samples.byName.set("soft-hitnormal", own("soft-hitnormal"));
  samples.byName.set("soft-hitclap2", own("soft-hitclap2"));
  samples.byName.set("normal-slidertick", own("normal-slidertick"));
  samples.byName.set("drum-hitnormal", BS.SILENT);
  samples.byName.set("kick", own("kick"));
  pb.beatmapSamples = samples;
  // the point in force at the first one's time (others may share it)
  const tps = track.timingPoints;
  let at = 0;
  while (at + 1 < tps.length && tps[at + 1].offset <= tps[0].offset) at++;
  const tp = Object.assign({}, tps[at], { sampleIndex: 1, sampleSet: 2, volume: 50 });
  tps.splice(at, 1, tp);
  pb.curtimingid = 0;
  const vol = Math.round(game.masterVolume * game.effectVolume * 50 / 100 * 1000) / 1000;

  pb.playHitsound({ type: "circle", hitSound: 8, hitSample: { normalSet: 0, additionSet: 0, index: 0, volume: 0 } }, 0, tp.offset);
  H.deepEq(played, ["soft-hitnormal@" + vol, "skin 2:hitclap"], "the point's index 1: the map's normal; the clap it lacks is the skin's");
  played.length = 0;
  pb.playHitsound({ type: "circle", hitSound: 8, hitSample: { normalSet: 0, additionSet: 0, index: 2, volume: 0 } }, 0, tp.offset);
  H.deepEq(played, ["skin 2:hitnormal", "soft-hitclap2@" + vol], "the object's own index wins");
  played.length = 0;
  pb.playHitsound({ type: "circle", hitSound: 8, hitSample: { normalSet: 0, additionSet: 0, index: 2, volume: 0, filename: "kick.wav" } }, 0, tp.offset);
  H.deepEq(played, ["kick@" + vol, "soft-hitclap2@" + vol], "a file the object names replaces the normal sound only");
  played.length = 0;
  pb.playHitsound({ type: "circle", hitSound: 0, hitSample: { normalSet: 3, additionSet: 0, index: 0, volume: 0 } }, 0, tp.offset);
  H.deepEq(played, [], "an empty file in the map: silence");
  played.length = 0;
  pb.playHitsound({ type: "slider", hitSample: { index: 0, volume: 0 }, edgeHitsounds: [0, 8], edgeSets: [{ normalSet: 0, additionSet: 0 }, { normalSet: 1, additionSet: 2 }] }, 1, tp.offset);
  H.deepEq(played, ["skin 1:hitnormal", "skin 2:hitclap"], "a slider end in a set the map lacks");
  played.length = 0;
  tp.sampleSet = 1;
  pb.playTicksound({ hitSample: { volume: 0 } }, tp.offset);
  H.deepEq(played, ["normal-slidertick@" + vol], "ticks too");
  played.length = 0;
  pb.playHitsound({ type: "circle", hitSound: 0, hitSample: { normalSet: 2, additionSet: 0, index: 0, volume: 0 } }, 0, tp.offset);
  tp.sampleIndex = 0;
  pb.playHitsound({ type: "circle", hitSound: 0, hitSample: { normalSet: 2, additionSet: 0, index: 0, volume: 0 } }, 0, tp.offset);
  H.deepEq(played, ["soft-hitnormal@" + vol, "skin 2:hitnormal"], "index 0 everywhere: the skin's");
  pb.destroy();

  // loaded at the start, unless turned off
  let asked = 0;
  const osuLoads = (on) => bootTrack("Normal", { beatmapHitsound: on }).then(({ pb: p }) => p);
  const proto = (await osuLoads(true));
  proto.osu.loadSamples = () => { asked++; return Promise.resolve(samples); };
  const again = proto.retry();
  await Promise.resolve(); await Promise.resolve();
  H.eq(asked, 1, "a play asks the map for its sounds");
  H.eq(again.beatmapSamples, samples, "and plays them once loaded");
  again.destroy();
  const off = await osuLoads(false);
  H.eq(off.beatmapSamples, null, "turned off in Settings: the skin's");
  off.destroy();
});

test("headless: the wheel turns the master volume, or the meter the cursor is on, and keeps them", async () => {
  const listeners = {};
  const add = window.addEventListener;
  window.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
  let saved = null;
  window.setVolumes = (v) => { saved = v; };
  try {
    const { game, pb } = await bootTrack("Normal", { allowMouseScroll: true, musicVolume: 0.5 });
    pb.start();
    const wheel = (dy) => listeners.wheel.forEach((f) => f({ deltaY: dy, deltaMode: 0 }));
    let now = 1000;
    const frame = (ms = 16) => { now += ms; ctx.currentTime += ms / 1000; pb.render(now); };
    wheel(100);
    H.near(game.masterVolume, 0.55, 1e-9, "a notch down: 5% off the master");
    H.near(pb.osu.audio.gain.gain.value, 0.5 * 0.55, 1e-9, "the music follows at once");
    frame();
    H.eq(pb.volumeMenu.visible, true, "the meters come up");
    H.eq(pb.volume.selected, "master", "the master chosen");

    // the cursor on the music meter
    const m = pb.volumeMenu.meters.music;
    pb.volumePointer = () => ({ x: m.x, y: m.y });
    frame();
    H.eq(pb.volume.selected, "music", "the meter under the cursor is chosen");
    wheel(-100);
    wheel(-100);
    H.near(game.musicVolume, 0.6, 1e-9, "two notches up: the music's");
    H.near(game.masterVolume, 0.55, 1e-9, "the master left alone");
    H.near(pb.osu.audio.gain.gain.value, 0.6 * 0.55, 1e-9, "applied");
    // a touchpad's small steps add up
    for (let i = 0; i < 10; ++i) wheel(-4);
    H.near(game.musicVolume, 0.62, 1e-9, "forty pixels: two percent");

    // they stay while the cursor is on them, and go once it leaves
    frame(3000);
    H.eq(pb.volumeMenu.visible, true, "kept up under the cursor");
    pb.volumePointer = () => ({ x: 10, y: 10 });
    frame(1000);
    H.eq(pb.volumeMenu.visible, true, "still up a second after");
    frame(600);
    H.eq(pb.volumeMenu.visible, false, "gone 1.5 s after");
    // shown again: the master first, wherever the cursor is
    pb.volumePointer = () => ({ x: m.x, y: m.y });
    wheel(100);
    H.near(game.masterVolume, 0.5, 1e-9, "the master again");
    H.near(game.musicVolume, 0.62, 1e-9, "not the music");

    H.eq(saved, null, "kept a moment after the turning stops");
    pb.destroy();
    H.deepEq(saved, { mastervolume: 50, musicvolume: 62, effectvolume: 100 }, "in the settings by the end of the play");
  } finally {
    window.addEventListener = add;
    delete window.setVolumes;
  }
});

test("headless: + and - move this difficulty's notes, kept for its next play, never added twice by a retry", async () => {
  const listeners = {};
  const add = window.addEventListener, remove = window.removeEventListener;
  window.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
  window.removeEventListener = (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); };
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  try {
    const { pb } = await bootTrack("Normal");
    pb.start();
    const audio = pb.osu.audio;
    const base = audio.posoffset;
    const key = (code, extra) => {
      let prevented = false;
      const e = Object.assign({ code, key: code === "Minus" ? "-" : "=", keyCode: code === "Minus" ? 189 : 187, repeat: false, preventDefault() { prevented = true; } }, extra);
      listeners.keydown.slice().forEach((f) => f(e));
      return prevented;
    };
    H.eq(key("Equal"), true, "taken by the game");
    H.eq(audio.posoffset, base + 5, "+: the notes 5 ms later (the game clock 5 ms behind)");
    key("Equal", { repeat: true });
    H.eq(pb.localOffset, 10, "held, it goes on");
    key("Minus", { altKey: true });
    H.eq(pb.localOffset, 9, "Alt: 1 ms");
    H.eq(pb.noticeOverlay.text.text, "Local offset +9 ms", "said over the play");
    H.deepEq(JSON.parse(store.localoffsets), { [pb.offsetKey]: 9 }, "kept for the difficulty");

    const next = pb.retry();
    H.eq(next.localOffset, 9, "the retry starts with it");
    H.eq(audio.posoffset, base + 9, "on the same song, not added again");
    H.eq(next.noticeOverlay.text.text, "Using local offset +9 ms", "and says so");
    key("Minus");
    key("Minus");
    H.eq(audio.posoffset, base - 1, "back past 0");
    next.destroy();
  } finally {
    window.addEventListener = add;
    window.removeEventListener = remove;
    delete global.localStorage;
  }
});

test("headless: McOsu's seek: the song jumps, the objects after it come afresh, those before are left out, the score starts again", async () => {
  const { game, pb } = await bootTrack("Normal", { autoplay: true });
  global.playback = pb; // playerActions reads the global
  window.game = game; // the results read the mods from it
  window.setTimeout = setTimeout;
  pb.start();
  let now = 1000;
  const clock = () => pb.osu.audio.getPosition() * 1000 + pb.offset;
  const frame = (ms = 16) => { now += ms; ctx.currentTime += ms / 1000; pb.render(now); };
  const playUntil = (t) => { let n = 0; while (clock() < t && n++ < 30000) frame(); };
  const early = pb.hits[Math.min(20, pb.hits.length - 1)];
  playUntil(early.time + 300);
  H.assert(pb.scoreOverlay.score > 0 && pb.hits[0].score >= 0, "Autoplay has scored");

  const mid = pb.hits[Math.floor(pb.hits.length / 2)];
  const to = mid.time - 1000;
  H.eq(pb.seekTo(to), true, "seeked forward");
  H.near(clock(), to, 2, "the clock is there");
  H.eq([pb.scoreOverlay.score, pb.scoreOverlay.combo, pb.scoreOverlay.HP, pb.errorMeter.record.length].join(), "0,0,1,0", "the score from nothing, HP full");
  H.eq(pb.upcomingHits.length, 0, "the field cleared");
  const k = pb.seekFrom;
  H.assert(k > 0 && pb.hits[k].time > to && pb.hits[k - 1].time <= to, "left out up to the time: " + k);
  playUntil(mid.time + 300);
  H.assert(pb.upcomingHits.length > 0 && pb.upcomingHits.every((h) => pb.hits.indexOf(h) >= k), "the objects come again from there");
  H.assert(pb.gamefield.children.every((c) => !c.destroyed), "nothing destroyed left on the field");
  H.assert(mid.score >= 0 && pb.scoreOverlay.score > 0, "and are played");
  H.eq(mid.hitIndex, pb.hits.indexOf(mid) + 1, "numbered (and drawn) in their order as before");
  if (pb.liveStats) H.assert(pb.liveStats.next > k, "live pp counts from there");

  // back to the start: every object comes again
  H.eq(pb.seekTo(0), true, "seeked back");
  H.eq(pb.seekFrom, 0, "nothing left out");
  H.eq(pb.hits[0].score, -1, "the first object afresh");
  playUntil(early.time + 300);
  H.assert(pb.hits[0].score >= 0 && pb.scoreOverlay.score > 0, "played again");
  H.eq(pb.gamefield.children.filter((c) => c.destroyed).length, 0, "no destroyed sprites");

  // seeked into the end: the results say it isn't kept, and History doesn't get it
  window.playHistory1000 = [];
  H.eq(pb.seekTo(pb.playableEnd - 3000), true, "near the end");
  frame();
  playUntil(pb.endTime + 100);
  frame();
  H.eq(pb.ended, true, "over");
  H.eq(window.playHistory1000.length, 0, "not kept");
  const grading = document.body.children.find((c) => c.className === "grading");
  const textOf = (el) => [el.innerText || "", ...(el.children || []).map(textOf)].join(" ");
  H.assert(grading && textOf(grading).includes("Seeked: not saved to History"), "the results say so");
  document.body.children.length = 0;
  pb.destroy();
  delete window.game;
  delete window.setTimeout;
});

test("headless: Shift with the left button scrubs to the cursor's place across the screen and never hits; Left and Right jump 5 s", async () => {
  const listeners = {};
  const add = window.addEventListener, remove = window.removeEventListener;
  window.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
  window.removeEventListener = (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); };
  try {
    const { game, pb } = await bootTrack("Normal");
    global.playback = pb;
    pb.start();
    let now = 1000;
    const clock = () => pb.osu.audio.getPosition() * 1000 + pb.offset;
    const frame = (ms = 16) => { now += ms; ctx.currentTime += ms / 1000; pb.render(now); };
    const ev = (o) => Object.assign({ prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, stopPropagation() {} }, o);
    const fire = (type, e) => { for (const f of (listeners[type] || []).slice()) { f(e); if (e.stopped) break; } return e; };
    for (let i = 0; i < 60; ++i) frame();

    fire("keydown", ev({ keyCode: 16, key: "Shift", code: "ShiftLeft" }));
    frame();
    H.eq(pb.scrubOverlay.visible, true, "Shift shows the timeline");
    pb.cursorOnScreen = () => ({ x: 0.75 * 1280, y: 300 });
    const down = fire("mousedown", ev({ button: 0, shiftKey: true, clientX: 960, clientY: 300 }));
    H.eq(down.stopped, true, "the button is the seek's, not a hit");
    H.eq(game.M1down, false, "the game never holds it");
    frame();
    H.near(clock(), 0.75 * pb.playableEnd, 40, "the play three quarters of the way to the last object's end");
    H.assert(pb.seekFrom > 0, "objects left out");
    // held still: kept at nothing
    pb.scoreOverlay.score = 1234;
    frame();
    H.eq(pb.scoreOverlay.score, 0, "held still, the score stays at nothing");
    pb.cursorOnScreen = () => ({ x: 0.25 * 1280, y: 300 });
    frame();
    H.near(clock(), 0.25 * pb.playableEnd, 40, "dragged back to a quarter");
    const up = fire("mouseup", ev({ button: 0 }));
    H.eq([up.stopped, pb.seekDragging].join(), "true,false", "let go");
    fire("keyup", ev({ keyCode: 16, key: "Shift" }));
    frame();
    H.eq(pb.scrubOverlay.visible, false, "the timeline goes with Shift");
    const hadGfx = global.gfx;
    global.gfx = { width: 1280, height: 960, xoffset: 0, yoffset: -120 };
    const plain = fire("mousedown", ev({ button: 0, shiftKey: false, clientX: 10, clientY: 10 }));
    global.gfx = hadGfx;
    H.eq(plain.stopped, false, "without Shift a click is the game's");

    const before = clock();
    fire("keydown", ev({ keyCode: 37, key: "ArrowLeft" }));
    H.near(clock(), before - 5000, 40, "Left: 5 s back");
    fire("keydown", ev({ keyCode: 39, key: "ArrowRight" }));
    H.near(clock(), before, 40, "Right: 5 s on");
    game.paused = true;
    const at = clock();
    fire("keydown", ev({ keyCode: 39, key: "ArrowRight" }));
    H.near(clock(), at, 1, "not while paused");
    game.paused = false;
    pb.destroy();
  } finally {
    window.addEventListener = add;
    window.removeEventListener = remove;
  }
});
