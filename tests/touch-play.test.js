// Touch play wired into a REAL Playback (playerActions.js + touchinput.js):
// a phone held sideways, touch events dispatched on the game window (and
// the hit keys, at the end). The
// state machine itself is covered in touchinput.test.js. The beatmap
// fixture: see headless-game.test.js.
"use strict";
const fs = require("fs");
const path = require("path");
const H = require("./helpers");

const FIXDIR = path.join(__dirname, "fixtures", "map1");

// the window of a touch screen: "ontouchstart" in window, listeners kept
const listeners = {};
global.window = {
  innerWidth: 844, innerHeight: 390, devicePixelRatio: 1,
  ontouchstart: null,
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
};
const dom = H.createDom();
dom.byId.set("game-area", H.makeElement("div"));
dom.byId.set("pause-menu", H.makeElement("div"));
for (const id of ["pausebtn-continue", "pausebtn-retry", "pausebtn-quit"]) dom.byId.set(id, H.makeElement("div"));
global.document = dom.document;
// the scripts read these as globals (the browser's window properties)
Object.defineProperty(global, "gfx", { get: () => global.window.gfx, configurable: true });
Object.defineProperty(global, "playback", { get: () => global.window.playback, configurable: true });
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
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
global.game = null;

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
    showKeyCounter: false,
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

function stubZip() {
  const files = fs.readdirSync(FIXDIR);
  const children = files.map((name) => ({
    name,
    getText(cb) { cb(fs.readFileSync(path.join(FIXDIR, name), "utf8")); },
    getBlob(mime, cb) {
      const buf = fs.readFileSync(path.join(FIXDIR, name));
      cb({ _buf: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), type: mime });
    },
  }));
  return { children, getChildByName: (name) => children.find((c) => c.name === name) || null };
}

const Osu = H.loadModule("scripts/osu.js").default;
const Playback = H.loadModule("scripts/playback.js").default;

async function boot(over) {
  const game = makeGame(over);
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
  pb.start();
  for (let f = 0; f < 5; f++) { ctx.currentTime += 0.016; pb.render(performance.now()); }
  return { game, pb };
}

// a touch event on the game window
function fire(type, touches) {
  const e = {
    type, timeStamp: 0, prevented: false,
    changedTouches: touches.map(([id, x, y, target]) => ({ identifier: id, clientX: x, clientY: y, target: target || null })),
    preventDefault() { this.prevented = true; },
  };
  (listeners[type] || []).slice().forEach((fn) => fn(e));
  return e;
}

test("touch play: every finger hits, the cursor stays with its finger, the pause button", async () => {
  const { game, pb } = await boot();
  // the game's, and the skip button's (not touchmove)
  for (const t of ["touchstart", "touchmove", "touchend", "touchcancel"])
    H.eq((listeners[t] || []).length, t === "touchmove" ? 1 : 2, t + " listened to");
  // 844 x 390 sideways: the playfield is 416 x 312 from (214, 39)
  H.near(gfx.xoffset, 214, 1e-9, "playfield left");
  const sx = (x) => 214 + x * 416 / 512, sy = (y) => 39 + y * 312 / 384;
  const presses = [];
  const counter = pb.keyCounter;
  pb.keyCounter = { press: (i) => presses.push(i) };

  let e = fire("touchstart", [[1, sx(100), sy(300)]]);
  H.assert(e.prevented, "the page does not scroll");
  H.near(game.mouseX, 100, 1e-9, "the cursor where the finger landed");
  H.near(game.mouseY, 300, 1e-9);
  H.assert(game.M1down && !game.M2down && game.down, "M1 down");
  H.assert(game.trailSnap, "no trail across the jump");

  // a second finger, left of the playfield: hits too; the cursor stays
  e = fire("touchstart", [[2, 30, 200]]);
  H.assert(e.prevented, "taken");
  H.near(game.mouseX, 100, 1e-9, "the cursor stays with the first finger");
  H.assert(game.M1down && game.M2down, "M2 down too");
  H.deepEq(presses, [2, 3], "key counter: M1 then M2");

  fire("touchmove", [[1, sx(200), sy(150)], [2, 60, 100]]);
  H.near(game.mouseX, 200, 1e-9, "the first finger slides the cursor");
  H.near(game.mouseY, 150, 1e-9, "the second does not");
  const places = game.touchPoints().map((p) => [p.id, Math.round(p.x), Math.round(p.y)]);
  H.deepEq(places, [[1, 200, 150], [2, Math.round((60 - 214) * 512 / 416), Math.round((100 - 39) * 384 / 312)]],
    "every finger listed for sliders and spinners, in osu! pixels");

  fire("touchstart", [[3, 50, 300]]);
  H.assert(game.M1down && game.M2down, "a third finger takes the button held longest");
  H.deepEq(presses, [2, 3, 2], "M1 again");
  fire("touchend", [[2, 60, 100]]);
  H.assert(game.M1down && !game.M2down, "each finger lets go of its own button");
  fire("touchcancel", [[3, 50, 300]]);
  H.assert(!game.M1down && !game.M2down, "cancelled: both buttons up");
  H.assert(game.down, "the first finger, still down, holds sliders without a button");
  fire("touchend", [[1, sx(200), sy(150)]]);
  H.assert(!game.down, "every finger up: nothing held");

  // a mouse on a touch screen: the mouse letting go of M1 does not let go
  // of a finger holding it, nor the finger of the mouse's
  const mouse = (type, buttons) => {
    const evt = { type, button: 0, buttons, clientX: sx(200), clientY: sy(150), timeStamp: 0, preventDefault() {}, stopPropagation() {} };
    for (const fn of (listeners[type] || []).slice()) fn(evt);
  };
  fire("touchstart", [[6, sx(300), sy(100)]]);
  H.assert(game.M1down, "a finger holds M1");
  const n = presses.length;
  mouse("mousedown", 1);
  H.eq(presses.length, n, "the mouse on M1 held: no second hit");
  mouse("mouseup", 0);
  H.assert(game.M1down, "the mouse lets go: the finger still holds it");
  fire("touchend", [[6, sx(300), sy(100)]]);
  H.assert(!game.down, "the finger lets go: up");
  mouse("mousedown", 1);
  H.assert(game.M1down, "the mouse holds M1");
  fire("touchstart", [[7, sx(300), sy(100)]]);
  H.assert(game.M1down && game.M2down, "a finger takes the free M2");
  fire("touchend", [[7, sx(300), sy(100)]]);
  H.assert(game.M1down && !game.M2down, "the finger lets go of its own");
  mouse("mouseup", 0);
  H.assert(!game.down, "all up");

  // a tap on the skip button skips, and the finger is no hit until it lifts
  let skipped = 0;
  const skipIntro = pb.skipIntro;
  pb.skipIntro = () => { skipped++; pb.skipShown = false; return true; };
  pb.skipShown = true;
  pb.skipOverlay.rect = { left: 650, top: 250, right: 844, bottom: 390 };
  e = fire("touchstart", [[4, 700, 300]]);
  H.assert(skipped === 1 && !game.down, "skipped, not a hit");
  fire("touchmove", [[4, 710, 300]]);
  H.assert(!game.down, "the finger stays out of the game");
  fire("touchend", [[4, 710, 300]]);
  H.eq(pb.skipTouches.size, 0, "let go of once it lifts");
  pb.skipIntro = skipIntro;

  // the pause button, top right: a tap pauses
  const btn = dom.body.children.find((c) => c.className === "touch-pause");
  H.assert(btn, "pause button on a touch screen");
  H.eq(pb.touchPauseButton, btn);
  const ev = { stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
  const at = (id, x, y) => Object.assign({}, ev, { changedTouches: [{ identifier: id, clientX: x, clientY: y }] });
  // a finger landing on it and sliding away (a jump passing over it)
  const slide = at(7, 800, 100);
  btn._listeners.touchstart[0](slide);
  H.assert(slide.stopped && slide.prevented, "not a touch for the game, no click after");
  H.assert(btn.classList.contains("pressed"), "pressed");
  btn._listeners.touchmove[0](at(7, 810, 110));
  H.assert(btn.classList.contains("pressed"), "a wobble is still a tap");
  btn._listeners.touchmove[0](at(7, 760, 120));
  H.assert(!btn.classList.contains("pressed"), "slid away");
  btn._listeners.touchend[0](at(7, 760, 120));
  H.assert(!game.paused, "and it does not pause");
  // a tap
  btn._listeners.touchstart[0](at(8, 800, 100));
  H.assert(!game.paused, "not on landing");
  btn._listeners.touchend[0](at(8, 802, 101));
  H.assert(game.paused, "a tap pauses");
  H.assert(!btn.classList.contains("pressed"), "let go");

  // paused: touches belong to the pause menu
  e = fire("touchstart", [[5, sx(256), sy(192)]]);
  H.assert(!e.prevented && !game.down, "no hit while paused");

  pb.keyCounter = counter;
  pb.destroy();
  H.assert(!btn.parentNode, "the button goes with the map");
  H.eq(game.touchPoints, null, "the fingers' list goes with it");
  for (const t of ["touchstart", "touchmove", "touchend", "touchcancel"])
    H.eq((listeners[t] || []).length, 0, t + " listener removed");
});

test("touch play: Autoplay keeps the pause button; touches do not play", async () => {
  const { pb, game } = await boot({ autoplay: true });
  const btn = pb.touchPauseButton;
  H.assert(btn && dom.body.children.includes(btn), "pause button");
  H.eq((listeners.touchstart || []).length, 1, "Autoplay: only the skip button listens");
  fire("touchstart", [[1, 400, 200]]);
  H.assert(!game.M1down && !game.M2down, "Autoplay: touches do not play");
  fire("touchend", [[1, 400, 200]]);
  // the skip button still takes a tap
  let skipped = 0;
  pb.skipIntro = () => { skipped++; return true; };
  pb.skipShown = true;
  pb.skipOverlay.rect = { left: 650, top: 250, right: 844, bottom: 390 };
  fire("touchstart", [[2, 700, 300]]);
  H.eq(skipped, 1, "Autoplay: a tap on the skip button skips");
  pb.destroy();
  for (const t of ["touchstart", "touchend", "touchcancel"])
    H.eq((listeners[t] || []).length, 0, t + " listener removed");
});

// play on until song time t (ms)
function playTo(pb, t, each) {
  for (let i = 0; i < 100000 && pb.osu.audio.getPosition() * 1000 < t; i++) {
    ctx.currentTime += 0.008;
    if (each) each();
    pb.render(performance.now());
  }
}

test("touch play: a tap anywhere hits the circle another finger rests on; that finger keeps the cursor", async () => {
  const { game, pb } = await boot();
  const sx = (x) => gfx.xoffset + x * gfx.width / 512, sy = (y) => gfx.yoffset + y * gfx.height / 384;
  const circle = pb.hits.find((h) => h.type === "circle");
  H.assert(circle, "a circle in the map");
  // the right hand lands early, away from it, then slides onto it
  const away = { x: circle.x > 256 ? 40 : 470, y: circle.y > 192 ? 40 : 340 };
  fire("touchstart", [[1, sx(away.x), sy(away.y)]]);
  playTo(pb, circle.time - 400);
  fire("touchmove", [[1, sx(circle.x), sy(circle.y)]]);
  playTo(pb, circle.time);
  H.eq(circle.score, -1, "not hit yet: resting is not a press");
  // the left hand taps beside the playfield
  fire("touchstart", [[2, 20, 200]]);
  H.assert(circle.score > 0, "hit, at the resting finger: " + circle.score);
  H.near(game.mouseX, circle.x, 1e-9, "the cursor stays with the resting finger");
  fire("touchend", [[2, 20, 200]]);
  fire("touchend", [[1, sx(circle.x), sy(circle.y)]]);
  pb.destroy();
});

test("touch play: a slider follows any finger in its follow circle, not only the cursor's", async () => {
  const { game, pb } = await boot();
  const sx = (x) => gfx.xoffset + x * gfx.width / 512, sy = (y) => gfx.yoffset + y * gfx.height / 384;
  const slider = pb.hits.find((h) => h.type === "slider" && h.sliderTimeTotal >= 300);
  H.assert(slider, "a long slider in the map");
  // a finger resting beside the playfield has the cursor
  fire("touchstart", [[1, 20, 200]]);
  playTo(pb, slider.time);
  // another lands on the head and follows the ball
  fire("touchstart", [[2, sx(slider.x), sy(slider.y)]]);
  H.assert(slider.score > 0 || (slider.judgements[0] && slider.judgements[0].points > 0), "the head hit");
  H.near(game.mouseX, (20 - gfx.xoffset) * 512 / gfx.width, 1e-6, "the cursor stays with the first finger");
  playTo(pb, slider.time + slider.sliderTimeTotal / 2, () => {
    fire("touchmove", [[2, sx(slider.ball.x), sy(slider.ball.y)]]);
  });
  H.assert(slider.followSize > 1.01, "followed by the second finger: the follow circle grows");
  playTo(pb, slider.time + slider.sliderTimeTotal + 30, () => {
    fire("touchmove", [[2, sx(slider.ball.x), sy(slider.ball.y)]]);
  });
  const end = slider.judgements[slider.judgements.length - 1];
  H.eq(end.points, 300, "the end reached");
  H.assert(slider.ticks.every((t) => t.result), "every tick followed");
  fire("touchend", [[2, 0, 0]]);
  fire("touchend", [[1, 20, 200]]);
  pb.destroy();
});

test("touch play: a spinner turns with the finger turning most", async () => {
  const { pb } = await boot();
  const hit = { x: 256, y: 192, rotation: 0, rotationProgress: 0 };
  const at = (id, deg, r) => ({ id, x: 256 + r * Math.cos(deg * Math.PI / 180), y: 192 + r * Math.sin(deg * Math.PI / 180) });
  pb.spinWithFingers(hit, [at(1, 0, 80), at(2, 180, 200)]);
  H.eq(hit.rotation, 0, "fingers landing start from where they are");
  pb.spinWithFingers(hit, [at(1, 30, 80), at(2, 181, 200)]);
  H.near(hit.rotation, Math.PI / 6, 1e-9, "the finger turning most counts, once");
  pb.spinWithFingers(hit, [at(2, 150, 200)]);
  H.near(hit.rotation, Math.PI / 6 - 31 * Math.PI / 180, 1e-9, "a finger lifting: the other turns it back");
  pb.spinWithFingers(hit, [at(2, 150, 200), at(3, 90, 50)]);
  H.near(hit.rotationProgress, Math.PI / 6 + 31 * Math.PI / 180, 1e-9, "a finger landing adds nothing");
  pb.destroy();
});

// a key event on the game window (no keygate.js here: the game listens there)
function key(type, keyCode, repeat, code, at) {
  const e = { type, keyCode, code: code || "", repeat: !!repeat, timeStamp: at || 0, preventDefault() {}, stopPropagation() {} };
  (listeners[type] || []).slice().forEach((fn) => fn(e));
}

test("keys: a fresh press of a key whose release never came hits again; losing focus lets go", async () => {
  const { game, pb } = await boot();
  const presses = [];
  const counter = pb.keyCounter;
  pb.keyCounter = { press: (i) => presses.push(i) };
  key("keydown", 88);
  key("keydown", 88, true);
  H.eq(presses.join(","), "1", "an auto-repeat is the same press");
  key("keydown", 88); // the release before it was lost
  H.eq(presses.join(","), "1,1", "a new press, not one ignored as held already");
  key("keyup", 88);
  H.eq(game.K2down, false, "and its release lets go");
  key("keydown", 90);
  H.eq(game.K1down, true);
  pb.osu.audio.pause(); // the music stopped: the window losing focus cannot pause
  (listeners.blur || []).slice().forEach((fn) => fn({ type: "blur" }));
  H.assert(!game.paused, "not paused");
  H.eq(game.K1down, false, "Z let go all the same: its release would go to another window");
  pb.keyCounter = counter;
  pb.destroy();
});

test("keys: a release that comes as another keyCode (an input method's 229) still lets go", async () => {
  const { game, pb } = await boot();
  key("keydown", 88, false, "KeyX");
  H.eq(game.K2down, true);
  key("keyup", 229, false, "KeyX");
  H.eq(game.K2down, false, "the same physical key let go");
  key("keydown", 90, false, "KeyZ");
  key("keyup", 229, false, "KeyQ");
  H.eq(game.K1down, true, "another key's release does not");
  key("keyup", 90, false, "KeyZ");
  pb.destroy();
});

test("keys: once a key's release went missing, it lets go when it stops auto-repeating", async () => {
  const { game, pb } = await boot();
  const frame = () => { ctx.currentTime += 0.008; pb.render(performance.now()); };
  const now = performance.now();
  // X held for a slider: this system repeats after 500 ms, every 33 ms
  key("keydown", 88, false, "KeyX", now - 9000);
  key("keydown", 88, true, "KeyX", now - 8500);
  key("keydown", 88, true, "KeyX", now - 8467);
  key("keyup", 88, false, "KeyX", now - 8400);
  frame();
  H.eq(game.K2down, false);
  // a tap whose release never came, then the next press
  key("keydown", 88, false, "KeyX", now - 3000);
  key("keydown", 88, false, "KeyX", now - 2000);
  H.eq(game.K2down, true, "the new press holds");
  frame();
  H.eq(game.K2down, false, "no auto-repeat since its press: let go");
  // held for real: the repeats keep it down
  const t = performance.now();
  key("keydown", 88, false, "KeyX", t - 600);
  key("keydown", 88, true, "KeyX", t - 100);
  key("keydown", 88, true, "KeyX", t - 67);
  frame();
  H.eq(game.K2down, true, "still repeating: held");
  // a repeat after a guess holds again without a hit
  const presses = [];
  const counter = pb.keyCounter;
  pb.keyCounter = { press: (i) => presses.push(i) };
  key("keyup", 88, false, "KeyX", t);
  key("keydown", 88, true, "KeyX", t + 1);
  H.eq(game.K2down, true, "held again");
  H.eq(presses.length, 0, "not a new hit");
  key("keyup", 88, false, "KeyX", t + 2);
  pb.keyCounter = counter;
  pb.destroy();
});

test("keys: in a stream, the other key's press lets go of a key whose releases go missing", async () => {
  const { game, pb } = await boot();
  const t = performance.now();
  key("keydown", 88, false, "KeyX", t - 5000);
  key("keydown", 88, false, "KeyX", t - 4900); // the release before it was lost
  key("keyup", 88, false, "KeyX", t - 4800);
  // Z X Z, X's release taken before the game
  key("keydown", 90, false, "KeyZ", t - 300);
  key("keyup", 90, false, "KeyZ", t - 260);
  key("keydown", 88, false, "KeyX", t - 225);
  H.eq(game.K2down, true, "X pressed");
  key("keydown", 90, false, "KeyZ", t - 150);
  H.eq([game.K1down, game.K2down].join(), "true,false", "Z's press: X let go, before the frame");
  key("keyup", 90, false, "KeyZ", t - 110);
  H.eq(game.K1down, false);
  pb.destroy();
});

test("keys: a map gets its own per-frame updater; one left from a map before (Autoplay) does not run", async () => {
  let stale = 0;
  const { game, pb } = await boot({ updatePlayerActions() { stale++; } });
  for (let f = 0; f < 3; f++) { ctx.currentTime += 0.008; pb.render(performance.now()); }
  H.eq(stale, 0, "the leftover updater stays off");
  pb.destroy();
  const a = await boot({ autoplay: true });
  const auto = a.game.updatePlayerActions;
  a.pb.destroy();
  H.assert(a.game.updatePlayerActions !== auto, "ending a map stops its updater");
});
