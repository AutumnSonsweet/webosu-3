// touchinput.js: touch play as osu!droid. Every finger a cursor of its
// own: each press judged at every finger down, the cursor staying with one
// finger, the two buttons shared out.
"use strict";
const H = require("./helpers");
const { TouchInput } = H.loadModule("scripts/touchinput.js");

// A game: the two buttons, the cursor, and what happened in order.
function rig(opts = {}) {
  const log = [];
  const down = { M1: false, M2: false };
  const cursor = { x: 0, y: 0 };
  const holds = [];
  const env = {
    held: (b) => down[b] || !!(opts.heldElsewhere && opts.heldElsewhere[b]),
    press: (b, e, at) => {
      if (b) down[b] = true;
      log.push(`press ${b || "none"} at ${at.map((p) => p.id).join(",")}`);
    },
    release: (b) => { down[b] = false; log.push(`release ${b}`); },
    moveCursor: (x, y, jump) => { cursor.x = x; cursor.y = y; log.push(`${jump ? "jump" : "move"} ${x},${y}`); },
    hold: (on) => holds.push(on),
    aims: opts.aims !== false,
    hits: opts.hits !== false,
  };
  const t = new TouchInput(env);
  const take = () => log.splice(0);
  return { t, env, log, down, cursor, holds, take };
}
const P = (id, x, y) => ({ id, x, y });

test("touch: a finger puts the cursor where it lands and hits there", () => {
  const r = rig();
  H.eq(r.t.start([P(1, 300, 200)]), 1, "taken");
  H.deepEq(r.take(), ["jump 300,200", "press M1 at 1"]);
  r.t.move([P(1, 320, 210)]);
  H.deepEq(r.take(), ["move 320,210"], "slides");
  r.t.end([P(1, 320, 210)]);
  H.deepEq(r.take(), ["release M1"], "lift");
  H.eq(r.cursor.x, 320, "the cursor stays");
});

test("touch: a second finger hits too, judged where it lands and where the first rests; the cursor stays", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.take();
  r.t.start([P(2, 40, 300)]);
  H.deepEq(r.take(), ["press M2 at 2,1"], "its own place first, then the finger with the cursor");
  r.t.move([P(2, 45, 305)]);
  H.deepEq(r.take(), [], "the second finger moving does not move the cursor");
  r.t.end([P(2, 45, 305)]);
  r.t.start([P(3, 600, 100)]);
  H.deepEq(r.take(), ["release M2", "press M2 at 3,1"], "and again: no tap takes the cursor");
  H.deepEq([r.cursor.x, r.cursor.y], [300, 200]);
});

test("touch: one hand drags along the objects while the other taps anywhere, alternating the buttons", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.move([P(1, 340, 220)]);
  r.take();
  for (let i = 0; i < 3; ++i) {
    r.t.start([P(10 + i, 50, 300)]);
    r.t.move([P(1, 360 + i * 10, 230)]);
    r.t.end([P(10 + i, 50, 300)]);
  }
  H.deepEq(r.take(), [
    "press M2 at 10,1", "move 360,230", "release M2",
    "press M2 at 11,1", "move 370,230", "release M2",
    "press M2 at 12,1", "move 380,230", "release M2",
  ], "the dragging finger keeps the cursor all along");
  // two tap fingers overlapping: the third press takes the button held
  // longest (the dragging finger's), which goes on holding sliders
  r.t.start([P(20, 50, 300)]);
  r.t.start([P(21, 60, 320)]);
  H.deepEq(r.take(), ["press M2 at 20,1", "release M1", "press M1 at 21,1,20"]);
});

test("touch: the cursor stays with its finger until it lifts, then goes to the newest finger still down", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 500, 300)]);
  r.t.start([P(3, 100, 100)]);
  H.deepEq(r.take(), ["jump 300,200", "press M1 at 1", "press M2 at 2,1", "release M1", "press M1 at 3,1,2"],
    "the third press takes the button held longest");
  H.eq(r.t.driver().id, 1);
  r.t.end([P(1, 300, 200)]);
  H.deepEq(r.take(), ["jump 100,100"], "to finger 3, the newest (finger 1 had given its button)");
  H.eq(r.t.driver().id, 3);
  r.t.end([P(2, 500, 300)]);
  H.deepEq(r.take(), ["release M2"], "another finger lifting: the cursor stays");
  r.t.end([P(3, 100, 100)]);
  H.deepEq(r.take(), ["release M1"]);
  H.eq(r.t.driver(), undefined);
  r.t.start([P(4, 250, 250)]);
  H.deepEq(r.take(), ["jump 250,250", "press M1 at 4"], "no finger down: the next one takes the cursor");
});

test("touch: fingers landing in one event are all down before any press is judged", () => {
  const r = rig();
  r.t.start([P(1, 40, 300), P(2, 300, 200)]);
  H.deepEq(r.take(), ["jump 300,200", "press M1 at 1,2", "press M2 at 2,1"],
    "the cursor with the newest; a tap reported first still sees the finger on the object");
});

test("touch: a button let go elsewhere (pause) is not let go again by its old finger", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.take();
  r.down.M1 = false; // the pause let go of everything
  r.t.start([P(2, 400, 200)]);
  H.deepEq(r.take(), ["press M1 at 2,1"], "M1 is free again: the new finger takes it");
  r.t.end([P(1, 300, 200)]);
  H.deepEq(r.take(), ["jump 400,200"], "finger 1 no longer owns M1: nothing let go");
  r.t.end([P(2, 400, 200)]);
  H.deepEq(r.take(), ["release M1"]);
});

test("touch: with the keys or the mouse holding both buttons, a finger still hits, without one", () => {
  const r = rig({ heldElsewhere: { M1: true, M2: true } });
  r.t.start([P(1, 300, 200)]);
  H.deepEq(r.take(), ["jump 300,200", "press none at 1"]);
  r.t.end([P(1, 300, 200)]);
  H.deepEq(r.take(), [], "nothing to let go");
});

test("touch: Autopilot aims, every finger only hits; Relax hits, fingers only aim", () => {
  const ap = rig({ aims: false });
  ap.t.start([P(1, 300, 200)]);
  ap.t.move([P(1, 320, 200)]);
  ap.t.start([P(2, 50, 300)]);
  H.deepEq(ap.take(), ["press M1 at 1", "press M2 at 2,1"], "no cursor movement");
  const rx = rig({ hits: false });
  rx.t.start([P(1, 300, 200)]);
  rx.t.move([P(1, 320, 200)]);
  rx.t.start([P(2, 50, 300)]);
  H.deepEq(rx.take(), ["jump 300,200", "move 320,200"], "no presses; the second finger does not take the cursor");
  H.deepEq(rx.holds.filter(Boolean), [], "Relax holds by itself");
});

test("touch: any finger down holds sliders and spinners, told again at every change", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 50, 300)]);
  r.t.end([P(1, 300, 200)]);
  H.deepEq(r.holds, [true, true, true], "a finger is still down after each");
  r.t.end([P(2, 50, 300)]);
  H.eq(r.holds[r.holds.length - 1], false, "none down");
  H.eq(r.t.holding, false);
});

test("touch: a cancelled touch lets go; reset forgets every touch", () => {
  const r = rig();
  r.t.start([P(1, 300, 200), P(2, 50, 300)]);
  r.take();
  r.t.end([P(2, 50, 300)]); // touchcancel takes the same path
  H.deepEq(r.take(), ["release M2", "jump 300,200"], "only its button; the cursor back to the finger still down");
  r.t.reset();
  H.deepEq(r.take(), ["release M1"]);
  H.eq(r.t.contacts.size, 0);
  H.eq(r.t.driver(), undefined);
  H.eq(r.holds[r.holds.length - 1], false);
  H.eq(r.t.start([P(1, 10, 10)]), 1, "a reused id is a new touch");
  H.eq(r.t.end([P(9, 0, 0)]), 0, "an unknown touch is not taken");
});

test("touch: a touch whose end never came does not stay down: its id landing again ends it first", () => {
  const r = rig();
  r.t.start([P(0, 300, 200), P(1, 50, 300), P(2, 60, 320)]);
  r.take();
  // the system took the three fingers for a gesture: no touchend; the
  // next taps come with the same ids
  for (let round = 0; round < 3; ++round) {
    r.t.start([P(0, 310, 210)]);
    r.t.start([P(1, 55, 300)]);
    r.t.start([P(2, 65, 320)]);
  }
  H.eq(r.t.contacts.size, 3, "three down, not more");
  const log = r.take();
  H.eq(log.filter((l) => l.startsWith("press M")).length, 9, "every tap pressed with a button");
  r.t.end([P(0, 0, 0), P(1, 0, 0), P(2, 0, 0)]);
  H.eq(r.t.contacts.size, 0);
  H.deepEq([r.down.M1, r.down.M2], [false, false], "nothing left held");
});

test("touch: touches no longer on the screen are ended (lost), the others stay", () => {
  const r = rig();
  r.t.start([P(1, 300, 200), P(2, 50, 300), P(3, 60, 320)]);
  r.take();
  H.deepEq(r.t.lost([2, 7]), [1, 3], "1 and 3 are gone from the screen; 7 is not the game's");
  H.deepEq(r.take(), ["release M1", "jump 50,300"], "their buttons let go, the cursor to the finger still down");
  H.deepEq([...r.t.contacts.keys()], [2]);
  H.deepEq(r.t.lost([2]), [], "nothing more");
  H.deepEq(r.take(), []);
});

test("touch: a release that throws does not leave its touch down", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.env.release = () => { throw new Error("boom"); };
  let threw = false;
  try { r.t.end([P(1, 300, 200)]); } catch (e) { threw = true; }
  H.assert(threw, "it threw");
  H.eq(r.t.contacts.size, 0, "gone all the same");
});
