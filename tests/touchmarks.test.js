// touchmarks.js: the cursor under each finger but the one with the cursor,
// popping as it lands and fading as it lifts; a press pops the cursor of
// the finger it was judged at.
"use strict";
const H = require("./helpers");
const M = H.loadModule("scripts/touchmarks.js");
const { TouchMarks, markLook, kickScale, LAND_MS, LIFT_MS, KICK_MS, MARK_ALPHA, MARK_POP, KICK_POP } = M;

function rig() {
  const made = [], dropped = [];
  const marks = new TouchMarks(() => {
    const s = { x: 0, y: 0, alpha: 1, scale: { x: 1, y: 1 } };
    made.push(s);
    return s;
  }, (s) => dropped.push(s));
  return { marks, made, dropped };
}
const T = (id, x, y) => ({ id, x, y });

test("touchmarks: a mark pops as it lands and fades as it lifts", () => {
  H.near(markLook(0, -1).scale, 1 + MARK_POP, 1e-9, "starts bigger");
  H.eq(markLook(0, -1).alpha, MARK_ALPHA);
  H.near(markLook(LAND_MS, -1).scale, 1, 1e-9, "settles");
  H.near(markLook(LAND_MS * 5, -1).scale, 1, 1e-9, "stays");
  H.assert(markLook(LAND_MS / 2, -1).scale < 1 + MARK_POP && markLook(LAND_MS / 2, -1).scale > 1, "between");
  H.near(markLook(1000, LIFT_MS / 2).alpha, MARK_ALPHA / 2, 1e-9, "half faded");
  H.eq(markLook(1000, LIFT_MS), null, "gone");
  H.near(kickScale(0), 1 + KICK_POP, 1e-9);
  H.near(kickScale(KICK_MS), 1, 1e-9);
  H.near(kickScale(-5), 1 + KICK_POP, 1e-9, "a press later in the frame than its time");
});

test("touchmarks: every finger but the driving one has a mark, following it", () => {
  const r = rig();
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, 1000, 0.18);
  H.eq(r.made.length, 1, "only the tap finger");
  const s = r.made[0];
  H.deepEq([s.x, s.y], [60, 300]);
  H.near(s.scale.x, 0.18 * (1 + MARK_POP), 1e-9, "popping, at the cursor's size");
  r.marks.paint([T(1, 500, 200), T(2, 70, 310)], 1, 1000 + LAND_MS, 0.18);
  H.deepEq([s.x, s.y], [70, 310], "follows");
  H.near(s.scale.x, 0.18, 1e-9, "settled");
  // the finger lifts: it fades, then goes
  r.marks.paint([T(1, 500, 200)], 1, 2000, 0.18);
  H.near(s.alpha, MARK_ALPHA, 1e-9, "fading starts");
  r.marks.paint([T(1, 500, 200)], 1, 2000 + LIFT_MS / 2, 0.18);
  H.near(s.alpha, MARK_ALPHA / 2, 1e-9, "half");
  r.marks.paint([T(1, 500, 200)], 1, 2000 + LIFT_MS, 0.18);
  H.deepEq(r.dropped, [s], "gone");
  H.eq(r.marks.live.size, 0);
});

test("touchmarks: a touch id coming back is a new finger; one becoming the driver gives way to the cursor", () => {
  const r = rig();
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, 0, 1);
  r.marks.paint([T(1, 500, 200)], 1, 1000, 1); // 2 lifts
  r.marks.paint([T(1, 500, 200), T(2, 80, 250)], 1, 1050, 1); // and lands again
  const s = r.made[0];
  H.eq(r.made.length, 1, "the same sprite");
  H.near(s.alpha, MARK_ALPHA, 1e-9, "not fading");
  H.near(s.scale.x, 1 + MARK_POP, 1e-9, "popping again");
  // two aim fingers: the driver lifts, the cursor goes back to the other
  r.marks.paint([T(2, 80, 250)], 2, 1100, 1);
  H.deepEq(r.dropped, [s], "the cursor is there now: no mark");
});

test("touchmarks: a press judged at another finger pops that finger's cursor, not the cursor", () => {
  const r = rig();
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, 0, 1);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, LAND_MS, 1);
  const s = r.made[0];
  H.near(s.scale.x, 1, 1e-9, "settled");
  r.marks.kick(1000, 2);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, 1000, 1);
  H.near(s.scale.x, 1 + KICK_POP, 1e-9, "finger 2's cursor pops");
  H.near(r.marks.cursorScale(1000), 1, 1e-9, "the cursor does not");
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1, 1000 + KICK_MS, 1);
  H.near(s.scale.x, 1, 1e-9, "and settles");
  r.marks.kick(2000, 9);
  H.near(r.marks.cursorScale(2000), 1, 1e-9, "a finger with no mark yet (just landing): nothing more");
});

test("touchmarks: the cursor pops at a press; clear lets every mark go", () => {
  const r = rig();
  H.near(r.marks.cursorScale(0), 1, 1e-9, "no press yet");
  r.marks.kick(500);
  H.near(r.marks.cursorScale(500), 1 + KICK_POP, 1e-9);
  H.near(r.marks.cursorScale(500 + KICK_MS), 1, 1e-9);
  r.marks.paint([T(3, 1, 1), T(4, 2, 2)], null, 0, 1);
  H.eq(r.made.length, 2, "no driver (Autopilot): every finger");
  r.marks.clear();
  H.eq(r.dropped.length, 2);
  H.near(r.marks.cursorScale(500), 1, 1e-9, "the pop forgotten");
});
