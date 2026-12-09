// scripts/releaseguess.js: a hit key whose releases go missing counts as
// let go when its auto-repeats say so.
"use strict";
const H = require("./helpers");
const { ReleaseGuess } = H.loadModule("scripts/releaseguess.js");

// X held for a while: pressed at t, repeats from t + 500 every 33 ms, let go
function hold(g, code, t, repeats) {
  g.down(code, false, t);
  for (let i = 0; i < repeats; i++) g.down(code, true, t + 500 + 33 * i);
}

test("releaseguess: a key whose releases come is never let go", () => {
  const g = new ReleaseGuess();
  hold(g, "KeyX", 0, 5);
  g.up("KeyX");
  g.down("KeyX", false, 1000); // its release missing, but never marked lost
  H.eq(g.due(5000), "", "not marked lost: held until its release or next press");
  g.down("KeyZ", false, 1100);
  H.eq(g.due(5000), "", "another key's press does not let it go either");
});

test("releaseguess: learns the delay and the rate; a quiet lost key is let go once", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  g.down("KeyX", false, 0);
  H.eq(g.due(1200), "", "nothing learned yet: the longest Windows delay stands in");
  H.eq(g.due(1201), "KeyX", "no auto-repeat by then: a tap");
  hold(g, "KeyX", 2000, 4);
  H.eq(g.delay, 500, "press to first repeat");
  H.eq(g.gap, 33, "between repeats");
  H.eq(g.due(2000 + 500 + 99 + 2 * 33 + 150 - 1), "", "still repeating (just in time)");
  H.eq(g.due(2000 + 500 + 99 + 2 * 33 + 150 + 1), "KeyX", "stopped repeating: let go");
  H.eq(g.due(9000), "", "told once");
  // a tap: no repeat at all
  g.down("KeyX", false, 10000);
  H.eq(g.due(10000 + 500 + 200), "", "within the delay");
  H.eq(g.due(10000 + 500 + 201), "KeyX", "past the delay with no repeat: let go");
});

test("releaseguess: before the rate is known, the slowest Windows rate stands in", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  g.down("KeyX", false, 0);
  g.down("KeyX", true, 500); // one repeat: the delay, not yet the rate
  H.eq(g.due(500 + 2 * 400 + 150), "", "may still be repeating");
  H.eq(g.due(500 + 2 * 400 + 151), "KeyX");
});

test("releaseguess: another key pressed before a lost key repeated lets it go; while it repeated, not", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  // a stream: Z X Z X, each a tap whose X release never comes
  g.down("KeyZ", false, 0);
  g.up("KeyZ");
  g.down("KeyX", false, 75);
  H.eq(g.due(100), "", "X pressed last, within the delay: may be held");
  g.down("KeyZ", false, 150);
  H.eq(g.due(150), "KeyX", "Z pressed before X repeated: X was a tap");
  H.eq(g.due(150), "", "told once");
  g.up("KeyZ");
  // X held for a slider (repeating), Z tapped under it
  hold(g, "KeyX", 1000, 3);
  g.down("KeyZ", false, 1000 + 500 + 66 + 20);
  H.eq(g.due(1600), "", "X was repeating: held");
  g.up("KeyZ");
  H.eq(g.due(9000), "", "and nothing more is known about X");
  // X repeated, then went quiet, then Z: X had been let go already
  hold(g, "KeyX", 10000, 3);
  g.down("KeyZ", false, 10000 + 500 + 66 + 2 * 33 + 151);
  H.eq(g.due(10800), "KeyX", "quiet before Z's press");
});

test("releaseguess: a key let go by another press, then pressed or released, is not told", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  g.down("KeyX", false, 0);
  g.down("KeyZ", false, 50); // X let go, not asked yet
  g.down("KeyX", false, 60); // X again: this press is held
  H.eq(g.due(70), "", "the new press is not let go");
  g.markLost("KeyZ");
  g.down("KeyZ", false, 100); // Z lost too; X let go by it
  g.up("KeyX"); // and then its release does come
  H.eq(g.due(110), "", "nothing left to tell");
});

test("releaseguess: a repeat of another key proves nothing; a key without a code is not tracked", () => {
  const g = new ReleaseGuess();
  hold(g, "KeyZ", 0, 3);
  g.up("KeyZ");
  g.markLost("KeyX");
  g.down("KeyX", false, 10000);
  g.down("KeyZ", true, 10500); // a stray repeat of a key that is not the last one
  H.eq(g.last && g.last.code, "KeyX", "X still the last one");
  H.eq(g.last.repeatAt, 0, "not counted as X repeating");
  H.eq(g.due(10000 + 500 + 200), "", "Z taught the delay: within it");
  H.eq(g.due(10000 + 500 + 201), "KeyX");
  g.down("", false, 11000); // a key without a code
  H.eq(g.last, null, "unknown key: nothing tracked");
});
