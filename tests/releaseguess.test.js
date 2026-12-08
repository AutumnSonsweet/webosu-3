// scripts/releaseguess.js: a hit key whose releases go missing counts as
// let go once it stops auto-repeating.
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
});

test("releaseguess: learns the delay and the rate; a quiet lost key is let go once", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  g.down("KeyX", false, 0);
  H.eq(g.due(5000), "", "no auto-repeat seen yet: nothing is known");
  hold(g, "KeyX", 1000, 4);
  H.eq(g.delay, 500, "press to first repeat");
  H.eq(g.gap, 33, "between repeats");
  H.eq(g.due(1000 + 500 + 99 + 2 * 33 + 150 - 1), "", "still repeating (just in time)");
  H.eq(g.due(1000 + 500 + 99 + 2 * 33 + 150 + 1), "KeyX", "stopped repeating: let go");
  H.eq(g.due(9000), "", "told once");
  // a tap: no repeat at all
  g.down("KeyX", false, 10000);
  H.eq(g.due(10000 + 500 + 200), "", "within the delay");
  H.eq(g.due(10000 + 500 + 201), "KeyX", "past the delay with no repeat: let go");
});

test("releaseguess: a key that is not the last one pressed stays held", () => {
  const g = new ReleaseGuess();
  g.markLost("KeyX");
  hold(g, "KeyX", 0, 3);
  g.down("KeyX", false, 1000); // X held again (a slider)
  g.down("KeyZ", false, 1100); // Z tapped: X stops repeating though still held
  H.eq(g.due(5000), "", "Z is not lost; X cannot be told");
  g.up("KeyZ");
  H.eq(g.due(6000), "", "Z let go: nothing known about X");
  g.markLost("KeyZ");
  g.down("KeyZ", false, 7000);
  g.down("KeyZ", true, 7500);
  H.eq(g.repeating.has("KeyZ"), true);
  H.eq(g.due(8000), "KeyZ", "Z is lost too, and it stopped repeating");
});

test("releaseguess: keys that never auto-repeat, or a repeat of another key, prove nothing", () => {
  const g = new ReleaseGuess();
  hold(g, "KeyZ", 0, 3); // the system repeats (seen on Z)
  g.markLost("KeyX");
  g.down("KeyX", false, 1000);
  H.eq(g.due(9000), "", "X never seen repeating: its repeats may be lost too");
  g.down("KeyX", false, 10000);
  g.down("KeyZ", true, 10500); // a stray repeat of a key that is not the last one
  H.eq(g.repeating.has("KeyX"), false, "not counted for X");
  H.eq(g.last && g.last.code, "KeyX");
  g.down("", false, 11000); // a key without a code
  H.eq(g.last, null, "unknown key: nothing tracked");
});
