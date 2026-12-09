// Tests: score/combo/acc HUD digits render at finite positions.
// Regression: charspacing was lost in the v7 rewrite, NaN-ing every digit
// position so score, combo and accuracy were invisible in game.
"use strict";
const H = require("./helpers");

global.window = {};
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
// every score-*.png lookup resolves to a real (empty) texture
global.Skin = new Proxy({}, { get: () => new PIXI.Texture() });
const ScoreOverlay = H.loadModule("scripts/overlay/score.js").default;

function makeOverlay() {
  return new ScoreOverlay({ width: 1280, height: 720 }, 5, 1);
}

test("score-hud: hit + update lays out finite digit sprites", () => {
  const o = makeOverlay();
  o.hit(300, 300, 1000);
  o.hit(100, 300, 1100);
  o.update(1200);
  for (const [name, arr] of [["score", o.scoreDigits], ["combo", o.comboDigits], ["acc", o.accuracyDigits]]) {
    H.assert(arr.useLength > 0, name + " has text");
    for (let i = 0; i < arr.useLength; ++i) {
      H.assert(Number.isFinite(arr[i].x), `${name}[${i}].x finite`);
      H.assert(arr[i].visible, `${name}[${i}] visible`);
      H.assert(arr[i].texture, `${name}[${i}] textured`);
    }
  }
  H.eq(o.combo, 2, "combo counts");
});

test("score-hud: accuracy math incl. empty state", () => {
  const o = makeOverlay();
  o.update(100); // no hits yet: must not throw, digits hidden or zeroed
  o.hit(0, 300, 200);
  H.eq(o.combo, 0, "miss resets combo");
  H.eq(o.maxcombo, 0, "maxcombo untouched without hits");
  o.update(300);
});

test("score-hud: a play's mods as its record keeps them; DA only when something is adjusted", () => {
  const { modsText } = H.loadModule("scripts/overlay/score.js");
  // what loadToGame gives with nothing adjusted (scripts/settings.js)
  const off = { cs: null, ar: null, od: null, hp: null, arLock: false, odLock: false };
  H.eq(modsText({ adjust: off }), "", "no mods (every play used to say DA)");
  H.eq(modsText({ hidden: true, doubletime: true, adjust: off }), "HD+DT");
  H.eq(modsText({ halftime: true, speedOverride: 0.6, adjust: { ...off, ar: 9 } }), "HT+0.60x+DA", "speed, a value");
  H.eq(modsText({ adjust: { ...off, cs: 0 } }), "DA", "CS 0 is a value");
  H.eq(modsText({ adjust: { ...off, odLock: true } }), "DA", "a lock alone");
  H.eq(modsText({ easy: true, nightcore: true, relax: true }), "EZ+NC+RL", "no adjust at all");
});

test("score-hud: a seek starts the score from nothing at once; a clock going back eases nothing", () => {
  const o = makeOverlay();
  for (let t = 1000; t < 3000; t += 100) o.hit(t % 300 ? 300 : 0, 300, t);
  o.update(3000);
  H.assert(o.score > 0 && o.judgecnt.great > 0 && o.judgecnt.miss > 0, "played");
  o.reset(500);
  H.eq([o.score, o.combo, o.maxcombo, o.HP, o.fullcombo, o.judgecnt.great, o.judgecnt.miss].join(), "0,0,0,1,true,0,0", "from nothing, HP full");
  o.update(516);
  H.eq(o.scoreDigits.useLength, 6, "000000");
  H.eq(Math.round(o.score4display.value), 0, "shown at once, not rolled down");
  // the song's clock falls back after its end: the shown score stays put
  o.hit(300, 300, 9000);
  o.update(9300);
  const shown = o.score4display.value;
  o.update(4700);
  H.eq(o.score4display.value, shown, "4.6 s back: unchanged");
  H.assert(o.scoreDigits.useLength <= o.scoreDigits.length, "within its digits");
});
