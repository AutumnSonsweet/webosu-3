// The signals around breaks (scripts/overlay/breaksignals.js): warning
// arrows blinking before play resumes, section-pass or -fail halfway
// through a break; the skin's images, hidden when blank, else WebOsu's.
"use strict";
const H = require("./helpers");

global.window = {};
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
const BS = H.loadModule("scripts/overlay/breaksignals.js");

test("break signals: the arrows blink seven times, the last ending 0.4 s before the object", () => {
  const on = [];
  for (let d = 2000; d >= 0; d -= 50) if (BS.arrowsOn(d)) on.push(d);
  H.deepEq(on, [1700, 1650, 1500, 1450, 1300, 1250, 1100, 1050, 900, 850, 700, 650, 500, 450], "100 ms on, 100 ms off");
  H.eq(BS.arrowsOn(400), false, "gone at 0.4 s");
  H.eq(BS.arrowsOn(1701), false, "not before 1.7 s");
});

test("break signals: section-pass flashes three times, section-fail twice, then both hold and fade", () => {
  const seen = (pass) => [0, 20, 101, 160, 240, 280, 1000, 1380, 1480, 1500].map((d) => Math.round(BS.sectionAlpha(d, pass) * 100) / 100);
  H.deepEq(seen(true), [0, 1, 0, 1, 0, 1, 1, 0.5, 0, 0]);
  H.deepEq(seen(false), [0, 0, 0, 1, 0, 1, 1, 0.5, 0, 0]);
});

test("break signals: arrows only before an object after a gap of over a second past the last one's end", () => {
  const hits = [{ time: 3000, endTime: 3000 }, { time: 3500, endTime: 8000 }, { time: 9500, endTime: 9500 }, { time: 12000, endTime: 12000 }];
  const g = new BS.GapTracker(hits);
  H.eq(g.nextDelta(1000), 2000, "the first object, from the start");
  H.eq(g.nextDelta(3200), null, "half a second after the last: no gap");
  H.eq(g.nextDelta(9000), null, "1.5 s after a slider's end, counting a second past it: too short");
  H.eq(g.nextDelta(10000), 2000, "2.5 s: arrows due");
  H.eq(g.nextDelta(13000), null, "after the last object");
  H.eq(g.nextDelta(1000), 2000, "the clock went back: from the start again");
});

function sizes(c) { return c.children.length; }

test("break signals: the skin's images, a blank one hidden, WebOsu's drawings for the rest", () => {
  const tex = new PIXI.Texture();
  const field = { width: 1920, height: 1080 };
  const hits = [{ time: 5000, endTime: 5000 }];
  const own = new BS.default(field, null, hits);
  H.eq(own.arrows.length, 4, "four arrows");
  H.assert(own.arrows[0] instanceof PIXI.Graphics && own.passSign instanceof PIXI.Graphics, "WebOsu's own without a skin");
  H.near(own.arrows[0].x, 28 * 1080 / 768, 1e-9, "at the left edge");
  H.eq(own.arrows[2].scale.x < 0 && own.arrows[2].x > 1800, true, "flipped at the right");
  const pf = 1080 * 0.8, top = (1080 - pf) / 2;
  H.near(own.arrows[0].y, top + pf / 18 * 2, 1e-9, "near the playfield's top");
  H.near(own.arrows[1].y, top + pf / 18 * 15, 1e-9, "and its bottom");
  own.update(5000 - 1700);
  H.eq(own.arrows.every((a) => a.visible), true, "blinking on");
  own.update(5000 - 1600);
  H.eq(own.arrows.some((a) => a.visible), false, "and off");
  own.showSection(2000, false);
  own.update(2300);
  H.eq([own.passSign.visible, own.failSign.visible].join(), "false,true", "section-fail");
  H.eq(own.cover, 1, "covering the middle");
  own.update(2000 + 1380);
  H.near(own.cover, 0.5, 1e-9, "giving it back as it fades");
  own.update(3600);
  H.eq(own.failSign.visible, false, "gone after 1.48 s");
  H.eq(own.flash, null);

  const skin = { breakImages: { warningArrow: tex, sectionPass: "blank", sectionFail: tex } };
  const s = new BS.default(field, skin, hits);
  H.assert(s.arrows[0] instanceof PIXI.Sprite && s.arrows[0].texture === tex, "the skin's arrow");
  H.near(s.arrows[0].scale.y, 1080 / 480, 1e-9, "in its 1x pixels");
  H.eq(s.passSign, null, "a blank section-pass: none");
  H.assert(s.failSign instanceof PIXI.Sprite, "its section-fail");
  s.showSection(0, true);
  s.update(500);
  H.eq(sizes(s), 5, "nothing to show for a pass");
  H.eq(s.cover, 0, "and nothing covered");
  s.resize({ width: 1280, height: 720 });
  H.near(s.failSign.x, 640, 1e-9, "centred");
  const hidden = new BS.default(field, { breakImages: { warningArrow: "blank" } }, hits);
  H.eq(hidden.arrows.length, 0, "a blank arrow: none");
  hidden.update(3300);
});
