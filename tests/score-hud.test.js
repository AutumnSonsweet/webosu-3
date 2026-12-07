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
