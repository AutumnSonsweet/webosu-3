// scripts/hitbuttons.js: the hit buttons and what holds them, the only
// writer of game.K1down ... and game.down.
"use strict";
const H = require("./helpers");
const { HitButtons, KEY, MOUSE, TOUCH, BUTTONS } = H.loadModule("scripts/hitbuttons.js");

test("hitbuttons: a button is down while anything holds it", () => {
  const g = { K1down: true, down: true }; // left over from a play before
  const b = new HitButtons(g);
  H.eq(g.K1down, false, "starts with nothing held");
  H.eq(g.down, false);
  H.eq(b.press("K1", KEY), true, "a new press");
  H.assert(g.K1down && g.down, "K1 down");
  H.eq(b.press("K1", KEY), false, "held already: no new press");
  H.eq(b.press("M1", TOUCH), true, "a finger on M1");
  H.eq(b.press("M1", MOUSE), false, "the mouse on M1 a finger holds: no second hit");
  H.eq(b.release("M1", MOUSE), false, "the mouse lets go, the finger still holds it");
  H.eq(g.M1down, true);
  H.eq(b.release("M1", TOUCH), true, "the last holder lets go");
  H.eq(g.M1down, false);
  H.eq(b.release("M1", TOUCH), false, "letting go twice does nothing");
  H.eq(b.release("K1", MOUSE), false, "the mouse never held K1");
  H.eq(g.K1down, true);
  H.assert(b.heldBy("K1", KEY) && !b.heldBy("K1", MOUSE) && b.held("K1") && !b.held("K2"), "who holds what");
  b.release("K1", KEY);
  H.eq(g.down, false, "nothing held");
});

test("hitbuttons: Autoplay and Relax hold through auto; a pause lets go of everything", () => {
  const g = {};
  const b = new HitButtons(g);
  b.setAuto(true);
  H.eq(g.down, true, "auto holds");
  H.eq(g.K1down || g.K2down || g.M1down || g.M2down, false, "with no button");
  b.press("K2", KEY);
  b.press("M2", MOUSE);
  b.press("M2", TOUCH);
  b.releaseAll();
  for (const k of BUTTONS) H.eq(g[k + "down"], false, k + " up");
  H.eq(g.down, false, "all up");
  H.eq(b.auto, false, "auto too");
  H.eq(b.release("M2", MOUSE), false, "a release after the pause finds nothing to let go");
  H.eq(b.press("M2", TOUCH), true, "and a new press hits again");
});

test("hitbuttons: a finger aiming holds (game.down) without a button; releaseAll ends it", () => {
  const game = {};
  const b = new HitButtons(game);
  b.setTouchHold(true);
  H.eq(game.down, true, "down");
  H.eq(game.M1down || game.M2down || game.K1down || game.K2down, false, "no button");
  b.releaseAll();
  H.eq(game.down, false, "pause lets go");
  b.setTouchHold(true);
  b.setTouchHold(false);
  H.eq(game.down, false);
});
