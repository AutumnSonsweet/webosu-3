// touchmarks.js: a cursor and a trail under every finger, none the main
// one; a cursor pops as its finger lands and fades as it lifts, and a
// press pops the cursor of the finger it was judged at.
"use strict";
const H = require("./helpers");
const M = H.loadModule("scripts/touchmarks.js");
const { TouchMarks, markLook, kickScale, LAND_MS, LIFT_MS, KICK_MS, MARK_ALPHA, MARK_POP, KICK_POP,
  TRAIL_LOOKS, GLOW_PEAK } = M;

const sprite = () => ({ x: 0, y: 0, alpha: 1, scale: { x: 1, y: 1 } });
function rig(look) {
  const made = [], dropped = [], dots = [], droppedDots = [];
  const trail = look ? {
    look, width: 64,
    make: () => { const s = sprite(); dots.push(s); return s; },
    drop: (s) => droppedDots.push(s),
  } : null;
  const marks = new TouchMarks(() => { const s = sprite(); made.push(s); return s; }, (s) => dropped.push(s), trail);
  return { marks, made, dropped, dots, droppedDots };
}
const T = (id, x, y) => ({ id, x, y });
const shown = (dots) => dots.filter((d) => d.alpha > 0);

test("touchmarks: a cursor pops as it lands and fades as it lifts", () => {
  H.near(markLook(0, -1).scale, 1 + MARK_POP, 1e-9, "starts bigger");
  H.eq(markLook(0, -1).alpha, MARK_ALPHA);
  H.eq(MARK_ALPHA, 1, "as the game's cursor");
  H.near(markLook(LAND_MS, -1).scale, 1, 1e-9, "settles");
  H.near(markLook(LAND_MS * 5, -1).scale, 1, 1e-9, "stays");
  H.assert(markLook(LAND_MS / 2, -1).scale < 1 + MARK_POP && markLook(LAND_MS / 2, -1).scale > 1, "between");
  H.near(markLook(1000, LIFT_MS / 2).alpha, MARK_ALPHA / 2, 1e-9, "half faded");
  H.eq(markLook(1000, LIFT_MS), null, "gone");
  H.near(kickScale(0), 1 + KICK_POP, 1e-9);
  H.near(kickScale(KICK_MS), 1, 1e-9);
  H.near(kickScale(-5), 1 + KICK_POP, 1e-9, "a press later in the frame than its time");
});

test("touchmarks: every finger has a cursor of its own, following it, none left out", () => {
  const r = rig(null);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1000, 0.18);
  H.eq(r.made.length, 2, "both fingers");
  const [a, b] = r.made;
  H.deepEq([a.x, a.y, b.x, b.y], [500, 200, 60, 300]);
  H.near(b.scale.x, 0.18 * (1 + MARK_POP), 1e-9, "popping, at the cursor's size");
  r.marks.paint([T(1, 520, 210), T(2, 70, 310)], 1000 + LAND_MS, 0.18);
  H.deepEq([a.x, a.y, b.x, b.y], [520, 210, 70, 310], "each follows its finger");
  H.near(a.scale.x, 0.18, 1e-9, "settled");
  // finger 1 lifts: its cursor fades where it was, finger 2's stays put
  r.marks.paint([T(2, 70, 310)], 2000, 0.18);
  H.near(a.alpha, MARK_ALPHA, 1e-9, "fading starts");
  H.deepEq([b.x, b.y], [70, 310], "the other cursor does not move to it");
  r.marks.paint([T(2, 70, 310)], 2000 + LIFT_MS / 2, 0.18);
  H.near(a.alpha, MARK_ALPHA / 2, 1e-9, "half");
  r.marks.paint([T(2, 70, 310)], 2000 + LIFT_MS, 0.18);
  H.deepEq(r.dropped, [a], "gone");
  H.eq(r.marks.live.size, 1);
});

test("touchmarks: a touch id coming back is a new finger", () => {
  const r = rig(null);
  r.marks.paint([T(2, 60, 300)], 0, 1);
  r.marks.paint([], 1000, 1); // lifts
  r.marks.paint([T(2, 80, 250)], 1050, 1); // and lands again
  const s = r.made[0];
  H.eq(r.made.length, 1, "the same sprite");
  H.near(s.alpha, MARK_ALPHA, 1e-9, "not fading");
  H.near(s.scale.x, 1 + MARK_POP, 1e-9, "popping again");
});

test("touchmarks: a press judged at another finger pops that finger's cursor only", () => {
  const r = rig(null);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 0, 1);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], LAND_MS, 1);
  const [a, b] = r.made;
  r.marks.kick(1000, 1);
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1000, 1);
  H.near(a.scale.x, 1 + KICK_POP, 1e-9, "finger 1's cursor pops");
  H.near(b.scale.x, 1, 1e-9, "finger 2's does not");
  H.near(r.marks.cursorScale(1000), 1, 1e-9, "nor the game's cursor");
  r.marks.paint([T(1, 500, 200), T(2, 60, 300)], 1000 + KICK_MS, 1);
  H.near(a.scale.x, 1, 1e-9, "and settles");
  r.marks.kick(2000, 9);
  H.near(r.marks.cursorScale(2000), 1, 1e-9, "a finger with no cursor yet (just landing): nothing more");
  r.marks.kick(3000, null);
  H.near(r.marks.cursorScale(3000), 1 + KICK_POP, 1e-9, "null: the game's cursor (Autopilot)");
});

test("touchmarks: each finger lays its own glow trail, starting where it lands", () => {
  const r = rig("glow");
  r.marks.paint([T(1, 100, 100), T(2, 400, 100)], 0, 0.3);
  H.eq(r.dots.length, 0, "no trail from elsewhere on landing");
  r.marks.paint([T(1, 110, 100), T(2, 400, 102)], 16, 0.3);
  H.eq(r.dots.length, 1, "finger 1 moved 10 px: a dot; finger 2 moved 2: none");
  H.deepEq([r.dots[0].x, r.dots[0].y], [110, 100]);
  H.near(r.dots[0].alpha, GLOW_PEAK, 1e-9, "fresh");
  r.marks.paint([T(1, 120, 100), T(2, 420, 100)], 32, 0.3);
  H.eq(r.dots.length, 3, "both fingers lay dots, alike");
  r.marks.paint([T(1, 120, 100), T(2, 420, 100)], 32 + TRAIL_LOOKS.glow.fade / 2, 0.3);
  H.near(r.dots[0].alpha, GLOW_PEAK * (1 - (TRAIL_LOOKS.glow.fade / 2 + 16) / TRAIL_LOOKS.glow.fade), 1e-9, "fading");
  r.marks.paint([T(1, 120, 100), T(2, 420, 100)], 32 + TRAIL_LOOKS.glow.fade, 0.3);
  H.eq(shown(r.dots).length, 0, "all faded");
  H.eq(r.dots[0].x, -1e4, "off screen, kept for the next");
});

test("touchmarks: the long skin trail lays dots along each finger's way; a stalled frame draws no line", () => {
  const r = rig("long");
  const step = 64 * 0.5 / 2.5; // 12.8 px
  r.marks.paint([T(1, 0, 0)], 0, 0.5);
  r.marks.paint([T(1, 64, 0)], 16, 0.5);
  H.eq(r.dots.length, 5, "every 12.8 px over 64");
  H.near(r.dots[0].x, step, 1e-9);
  H.assert(r.dots[0].alpha < r.dots[4].alpha, "the older ones already fainter");
  r.marks.paint([T(1, 300, 0)], 16 + 500, 0.5);
  H.eq(r.dots.length, 5, "after a stall: no dots across the jump");
  r.marks.clear();
  H.eq(r.droppedDots.length, 5, "clear lets the dots go");
  H.eq(r.dropped.length, 1, "and the cursors");
});

test("touchmarks: the short skin trail lays a dot each frame at 60 a second, the ring reused", () => {
  const r = rig("short");
  for (let i = 0; i <= 200; i++) r.marks.paint([T(1, i, 0)], i * 1000 / 60, 0.3);
  H.eq(r.dots.length, TRAIL_LOOKS.short.cap, "no more sprites than the cap");
  H.eq(shown(r.dots).length, Math.ceil(TRAIL_LOOKS.short.fade / (1000 / 60)), "those of the last 150 ms show");
});
