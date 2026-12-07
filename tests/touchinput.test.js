// touchinput.js: touch play. Aim touches in the playfield, taps in the
// zone beside it hitting at the cursor, the two buttons shared out.
"use strict";
const H = require("./helpers");
const { TouchInput, tapZone, inTapZone, MIN_ZONE_WIDTH } = H.loadModule("scripts/touchinput.js");

// A game: the two buttons, the cursor, and what happened in order.
function rig(opts = {}) {
  const log = [];
  const down = { M1: false, M2: false };
  const cursor = { x: 0, y: 0 };
  const env = {
    held: (b) => down[b],
    press: (b) => { down[b] = true; log.push(`press ${b} @${cursor.x},${cursor.y}`); },
    release: (b) => { down[b] = false; log.push(`release ${b}`); },
    moveCursor: (x, y, jump) => { cursor.x = x; cursor.y = y; log.push(`${jump ? "jump" : "move"} ${x},${y}`); },
    zone: () => ("zone" in opts ? opts.zone : { side: "left", edge: 100 }),
    aims: opts.aims !== false,
    hits: opts.hits !== false,
  };
  const t = new TouchInput(env);
  const take = () => log.splice(0);
  return { t, env, log, down, cursor, take };
}
const P = (id, x, y) => ({ id, x, y });

test("tapZone: the strip beside the playfield that circles never reach", () => {
  // a phone held sideways: 844 wide, playfield 416 wide from 214, radius 30
  const left = tapZone("left", 844, 214, 416, 30);
  H.eq(left.side, "left");
  H.near(left.edge, 214 - 34.5, 1e-9, "left edge");
  const right = tapZone("right", 844, 214, 416, 30);
  H.near(right.edge, 214 + 416 + 34.5, 1e-9, "right edge");
  H.eq(tapZone("off", 844, 214, 416, 30), null, "off");
  H.eq(tapZone("junk", 844, 214, 416, 30), null, "unknown side");
  // held upright: 39 px beside the playfield, less than a fingertip
  H.eq(tapZone("left", 390, 39, 312, 25), null, "too narrow");
  H.assert(tapZone("left", 1000, MIN_ZONE_WIDTH + 23, 800, 20) !== null, "just wide enough");
  H.assert(inTapZone(left, 100) && !inTapZone(left, 200), "left side");
  H.assert(inTapZone(right, 700) && !inTapZone(right, 600), "right side");
  H.assert(!inTapZone(null, 0), "no zone");
});

test("touch: an aim touch puts the cursor where it lands and hits there", () => {
  const r = rig();
  H.eq(r.t.start([P(1, 300, 200)]), 1, "taken");
  H.deepEq(r.take(), ["jump 300,200", "press M1 @300,200"]);
  r.t.move([P(1, 320, 210)]);
  H.deepEq(r.take(), ["move 320,210"], "slides");
  r.t.end([P(1, 320, 210)]);
  H.deepEq(r.take(), ["release M1"], "lift");
  H.eq(r.cursor.x, 320, "the cursor stays");
});

test("touch: two aim fingers hit where each lands, the newest drives, a third finger does not hit", () => {
  const r = rig({ zone: null });
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 500, 300)]);
  r.t.start([P(3, 600, 100)]);
  H.deepEq(r.take(), ["jump 300,200", "press M1 @300,200", "jump 500,300", "press M2 @500,300", "jump 600,100"],
    "both buttons held: the third only aims");
  r.t.move([P(1, 310, 200), P(2, 510, 300)]);
  H.deepEq(r.take(), [], "only the newest finger drives the cursor");
  r.t.end([P(3, 600, 100)]);
  H.deepEq(r.take(), ["jump 510,300"], "back to finger 2, where it is now");
  r.t.end([P(2, 510, 300)]);
  H.deepEq(r.take(), ["release M2", "jump 310,200"], "back to finger 1, still holding the slider");
  r.t.start([P(4, 400, 400)]);
  H.deepEq(r.take(), ["jump 400,400", "press M2 @400,400"], "M2 free again");
});

test("touch: a tap in the zone hits at the cursor, the aim finger gives its button back after", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.take();
  r.t.start([P(2, 40, 300)]);
  H.deepEq(r.take(), ["press M2 @300,200", "release M1"], "press first, then the aim hand lets go");
  r.t.move([P(2, 400, 300)]);
  H.deepEq(r.take(), [], "a tap finger never moves the cursor, even out of the zone");
  r.t.move([P(1, 50, 210)]);
  H.deepEq(r.take(), ["move 50,210"], "an aim finger keeps aiming inside the zone");
  r.t.end([P(1, 50, 210)]);
  H.deepEq(r.take(), [], "the aim finger holds nothing now");
  r.t.end([P(2, 400, 300)]);
  H.deepEq(r.take(), ["release M2"]);
});

test("touch: two fingers in the zone alternate the two buttons while the aim hand slides", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]); // aims and hits
  r.t.start([P(2, 30, 300)]); // takes M2, aim lets M1 go
  r.take();
  r.t.move([P(1, 350, 220)]);
  r.t.start([P(3, 60, 320)]);
  H.deepEq(r.take(), ["move 350,220", "press M1 @350,220"], "the next finger gets M1, at the new cursor");
  r.t.end([P(2, 30, 300)]);
  r.t.start([P(4, 30, 300)]);
  H.deepEq(r.take(), ["release M2", "press M2 @350,220"], "and back to M2");
  r.t.start([P(5, 50, 500)]);
  H.deepEq(r.take(), [], "a third finger with both held does not hit");
});

test("touch: with no free button the tap takes the aim finger's", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 320, 220)]); // both held by aim fingers
  r.take();
  r.t.start([P(3, 20, 300)]);
  H.deepEq(r.take(), ["release M2", "press M2 @320,220", "release M1"],
    "the newest aim finger's button changes hands, the other is given back");
  r.t.end([P(2, 320, 220)]);
  H.deepEq(r.take(), ["jump 300,200"], "the aim finger holds nothing; the cursor goes back to finger 1");
  r.t.end([P(3, 20, 300)]);
  H.deepEq(r.take(), ["release M2"]);
});

test("touch: in one event the aim finger moves the cursor before the tap hits", () => {
  const r = rig();
  r.t.start([P(1, 200, 200)]);
  r.t.end([P(1, 200, 200)]);
  r.take();
  // the tap listed first, as a browser may
  H.eq(r.t.start([P(2, 30, 300), P(3, 450, 120)]), 2);
  H.deepEq(r.take(), ["jump 450,120", "press M1 @450,120", "press M2 @450,120", "release M1"],
    "both hit at the aim finger's point");
});

test("touch: a button let go elsewhere (pause) is not let go again by its old finger", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.take();
  r.down.M1 = false; // the pause menu let every button go
  r.t.start([P(2, 400, 250)]);
  H.deepEq(r.take(), ["jump 400,250", "press M1 @400,250"], "M1 free: the new finger takes it");
  r.t.end([P(1, 300, 200)]);
  H.deepEq(r.take(), [], "finger 1 lifting leaves finger 2's M1 down (and the cursor with finger 2)");
  H.eq(r.down.M1, true);
  r.t.end([P(9, 0, 0)]);
  H.deepEq(r.take(), [], "an unknown touch is ignored");
});

test("touch: Autopilot aims, every touch hits at the cursor; Relax hits, touches only aim", () => {
  const ap = rig({ aims: false });
  ap.cursor.x = 256;
  ap.t.start([P(1, 300, 200)]);
  ap.t.move([P(1, 320, 200)]);
  ap.t.start([P(2, 40, 200)]);
  H.deepEq(ap.take(), ["press M1 @256,0", "press M2 @256,0"], "no cursor movement");
  ap.t.end([P(1, 320, 200), P(2, 40, 200)]);
  H.deepEq(ap.take(), ["release M1", "release M2"]);

  const rx = rig({ hits: false });
  rx.t.start([P(1, 300, 200)]);
  rx.t.start([P(2, 40, 200)]);
  rx.t.move([P(1, 310, 200)]);
  rx.t.end([P(1, 310, 200), P(2, 40, 200)]);
  H.deepEq(rx.take(), ["jump 300,200", "move 310,200"], "no presses");
});

test("touch: zone off (or too narrow), every finger hits where it lands", () => {
  const r = rig({ zone: null });
  r.t.start([P(1, 40, 300)]);
  r.t.end([P(1, 40, 300)]);
  r.t.start([P(2, 600, 100)]);
  H.deepEq(r.take(), ["jump 40,300", "press M1 @40,300", "release M1", "jump 600,100", "press M1 @600,100"]);
});

test("touch: a cancelled touch lets go; reset forgets every touch", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 30, 200)]);
  r.take();
  r.t.end([P(2, 30, 200)]); // touchcancel uses the same path
  H.deepEq(r.take(), ["release M2"]);
  r.t.start([P(3, 30, 200)]);
  r.take();
  r.t.reset();
  H.deepEq(r.take(), ["release M1"], "the tap finger's button");
  H.eq(r.t.contacts.size, 0);
  r.t.move([P(1, 0, 0)]);
  H.deepEq(r.take(), [], "old touches are gone");
});

test("touch: once the aim finger has dragged, other fingers in the playfield only tap, unless on an object", () => {
  const r = rig({ zone: null });
  r.env.lockDistance = () => 40;
  r.env.onObject = (x, y) => x === 600 && y === 100;
  r.t.start([P(1, 300, 200)]);
  r.t.move([P(1, 320, 200)]);
  r.take();
  // 20 px so far: a new finger still aims (two fingers tapping the objects)
  r.t.start([P(2, 500, 300)]);
  H.deepEq(r.take(), ["jump 500,300", "press M2 @500,300"], "not dragged far yet: aims");
  r.t.end([P(2, 500, 300)]);
  H.deepEq(r.take(), ["release M2", "jump 320,200"], "back to the dragging finger");
  r.t.move([P(1, 350, 200)]);
  r.take();
  // 50 px: the other hand taps anywhere, at the cursor
  r.t.start([P(3, 500, 300)]);
  H.deepEq(r.take(), ["press M2 @350,200", "release M1"], "a tap: no jump, the aim finger gives its button back");
  r.t.start([P(4, 700, 250)]);
  H.deepEq(r.take(), ["press M1 @350,200"], "a second tap finger takes the other button");
  r.t.move([P(3, 520, 310), P(1, 380, 210)]);
  H.deepEq(r.take(), ["move 380,210"], "only the aim finger moves the cursor");
  r.t.end([P(3, 520, 310), P(4, 700, 250)]);
  r.take();
  // a finger landing on an object aims there
  r.t.start([P(5, 600, 100)]);
  H.deepEq(r.take(), ["jump 600,100", "press M1 @600,100"], "on an object: aims");
  r.t.start([P(6, 450, 350)]);
  H.deepEq(r.take(), ["press M2 @600,100", "release M1"],
    "the finger on the object keeps the cursor though it has not dragged: the next only taps");
});

test("touch: the aim finger holding an object keeps the cursor while the other hand taps", () => {
  // the right hand lands on a circle (a slider) and barely moves; the left
  // hand taps in the playfield, beside it
  const r = rig({ zone: null });
  r.env.lockDistance = () => 40;
  let objectAt = { x: 600, y: 200 };
  r.env.onObject = (x, y) => Math.hypot(x - objectAt.x, y - objectAt.y) < 30;
  r.t.start([P(1, 600, 200)]);
  H.deepEq(r.take(), ["jump 600,200", "press M1 @600,200"]);
  objectAt = { x: 610, y: 205 }; // the head is judged; the slider moves on
  r.t.move([P(1, 610, 205)]);
  r.take();
  for (let i = 0; i < 4; ++i) {
    const id = 10 + i;
    r.t.start([P(id, 200 + i * 10, 300)]);
    r.t.move([P(1, 612 + i, 206)]);
    r.t.end([P(id, 200 + i * 10, 300)]);
  }
  const log = r.take();
  H.assert(!log.some((l) => l.startsWith("jump")), "the cursor never jumps to the left hand: " + log.join("; "));
  H.eq(r.cursor.x, 615, "the right hand still drives");
  H.deepEq(log.filter((l) => l.startsWith("press")), ["press M2 @610,205", "press M1 @612,206", "press M1 @613,206", "press M1 @614,206"],
    "each tap hits at the right hand's cursor (the first free button: the right hand gave M1 back)");
  // a tap that lands on an object that can be hit now still aims there
  objectAt = { x: 300, y: 100 };
  r.t.start([P(20, 300, 100)]);
  H.deepEq(r.take(), ["jump 300,100", "press M1 @300,100"], "on an object: aims");
});

test("touch: a tap finger's place follows it (its mark), without moving the cursor", () => {
  const r = rig();
  r.t.start([P(1, 300, 200)]);
  r.t.start([P(2, 50, 300)]);
  r.t.move([P(2, 60, 310)]);
  const tapC = r.t.contacts.get(2);
  H.eq(tapC.role, "tap");
  H.deepEq([tapC.x, tapC.y], [60, 310], "the tap finger's place");
  H.eq(r.cursor.x, 300, "it does not move the cursor");
});

test("touch: without lockDistance every finger in the playfield aims", () => {
  const r = rig({ zone: null });
  r.t.start([P(1, 300, 200)]);
  r.t.move([P(1, 500, 200)]);
  r.take();
  r.t.start([P(2, 100, 100)]);
  H.deepEq(r.take(), ["jump 100,100", "press M2 @100,100"]);
});

test("touch: a finger aiming holds sliders without a button; the hold ends when it lifts", () => {
  const r = rig();
  const holds = [];
  r.env.hold = (on) => holds.push(on);
  r.t.start([P(1, 300, 200)]);
  H.deepEq(holds, [true], "the aim finger lands: holding");
  r.t.start([P(2, 50, 300)]);
  r.t.end([P(2, 50, 300)]);
  H.eq(r.down.M1, false, "it gave its button to the tap");
  H.deepEq(holds, [true], "still holding (sliders follow it) though no button is down");
  r.t.end([P(1, 300, 200)]);
  H.deepEq(holds, [true, false], "lifted");
  // taps alone hold nothing; under Relax (no hits) touches never hold
  r.t.start([P(3, 50, 300)]);
  r.t.end([P(3, 50, 300)]);
  H.deepEq(holds, [true, false], "a tap in the zone: no hold");
  const relax = rig({ hits: false });
  const rh = [];
  relax.env.hold = (on) => rh.push(on);
  relax.t.start([P(1, 300, 200)]);
  H.deepEq(rh, [], "Relax: auto holds");
  r.t.start([P(4, 300, 200)]);
  r.t.reset();
  H.deepEq(holds, [true, false, true, false], "reset lets go");
});

test("touch: once the zone has been tapped, the finger aiming keeps the cursor until it lifts", () => {
  const r = rig();
  r.env.lockDistance = () => 40;
  r.env.onObject = (x, y) => x === 600 && y === 100;
  r.t.start([P(1, 300, 200)]); // in empty space, not moving
  r.t.start([P(2, 50, 300)]); // the left hand taps the zone
  r.t.end([P(2, 50, 300)]);
  r.take();
  r.t.start([P(3, 450, 350)]); // a left finger strays into the playfield
  H.deepEq(r.take(), ["press M1 @300,200"], "a tap at the cursor, no jump");
  r.t.end([P(3, 450, 350)]);
  r.take();
  r.t.start([P(4, 600, 100)]);
  H.deepEq(r.take(), ["jump 600,100", "press M1 @600,100"], "on an object: still aims there");
  r.t.end([P(4, 600, 100), P(1, 300, 200)]);
  r.take();
  // a new aim finger is not paired until the zone is tapped again
  r.t.start([P(5, 300, 200)]);
  r.t.start([P(6, 450, 350)]);
  H.deepEq(r.take(), ["jump 300,200", "press M1 @300,200", "jump 450,350", "press M2 @450,350"], "fresh: the next finger aims");
});
