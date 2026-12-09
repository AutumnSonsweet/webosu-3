// scripts/seek.js, scripts/overlay/scrub.js, and the parts a seek resets:
// the hit error meter and live pp (McOsu's seeking).
"use strict";
const H = require("./helpers");

global.window = global.window || {};
global.document = global.document || { body: { addEventListener() {} }, addEventListener() {}, hidden: false };
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
global.Skin = new Proxy({}, { get: () => new PIXI.Texture() });
const S = H.loadModule("scripts/seek.js");
const ScrubTimeline = H.loadModule("scripts/overlay/scrub.js").default;
const ErrorMeterOverlay = H.loadModule("scripts/overlay/hiterrormeter.js").default;
const { LiveStats } = H.loadModule("scripts/pp/live.js");

test("seek: the timeline runs to the last object's end; a seek starts afresh from the first object after it", () => {
  const hits = [{ time: 1000, endTime: 1000 }, { time: 2000, endTime: 3500 }, { time: 4000, endTime: 9000 }, { time: 9500, endTime: 9500 }];
  H.eq(S.playableEnd(hits), 9500, "the last end");
  H.eq(S.playableEnd([{ time: 1000, endTime: 8000 }, { time: 2000, endTime: 2000 }]), 8000, "a long spinner before the last object");
  H.eq(S.seekIndex(hits, 0), 0, "before them all");
  H.eq(S.seekIndex(hits, 1000), 1, "at an object's time: it is past");
  H.eq(S.seekIndex(hits, 4500), 3, "in a spinner: left out");
  H.eq(S.seekIndex(hits, 99999), 4, "after the end: none");
  H.eq([S.clockText(0), S.clockText(83500), S.clockText(-5)].join(), "0:00,1:23,0:00", "m:ss");
  H.deepEq(S.breakSpans([{ start: 2000, end: 4000 }, { start: 10500, end: 12000 }], 10000), [{ from: 0.2, to: 0.4 }], "parts of the line, the one after the end left out");
  H.eq(S.SEEK_STEP_MS, 5000, "arrows: 5 s");
});

test("seek: the timeline across the screen at the cursor's height, the marker where the play is", () => {
  const t = new ScrubTimeline({ width: 1000, height: 768 });
  t.update(false, 300, 5000, 1000, 10000, []);
  H.eq(t.visible, false, "hidden without Shift");
  t.update(true, 300.4, 5000, 1000, 10000, [{ start: 2000, end: 3000 }]);
  H.eq(t.visible, true, "shown");
  const b = t.marker.getLocalBounds();
  H.near((b.minX + b.maxX - 1) / 2, 500, 1, "the marker halfway");
  H.near(b.maxY, 301, 1e-6, "its tip on the line");
  H.eq([t.now.text, t.start.text, t.end.text].join(), "0:05,(0:01),0:10", "the times");
  const m = t.marks.getLocalBounds();
  H.eq([m.minX, m.maxX].join(), "0,1000", "the line across the screen");
  H.near(m.maxY, 301 + 15, 1e-6, "the breaks under it");
  t.update(true, 300, 20000, 1000, 10000, []);
  H.near(t.marker.getLocalBounds().maxX, 1000 + 9, 1.5, "kept on the screen past the end");
});

test("seek: the hit error meter and live pp start again", () => {
  const meter = new ErrorMeterOverlay({ width: 800, height: 600 }, 30, 80, 130);
  meter.hit(12, 1000);
  meter.hit(-20, 1100);
  meter.reset();
  H.eq(meter.record.length, 0, "no errors kept");
  H.eq(meter.bar.ticks.every((t) => t.alpha === 0 && t.faded), true, "no ticks shown");
  H.eq(meter.bar.avgmarker.y, 0, "the average marker in the middle");

  const live = Object.create(LiveStats.prototype);
  const judged = (p) => ({ type: "circle", judgements: [{ points: p }] });
  Object.assign(live, {
    hits: [judged(300), judged(100), {}, judged(300), judged(300)],
    source: { pump() {}, version: 0 },
    next: 0, great: 0, ok: 0, meh: 0, miss: 0, maxCombo: 0, pp: 0, errSum: 0, errSq: 0, errN: 0,
  });
  // the attributes up to the last judged object (pp.test.js looks them up)
  live.value = function () { this.attr = { starRating: this.next }; return 0; };
  live.advance(2);
  H.eq([live.next, live.great, live.ok].join(), "2,1,1", "judged up to the unbuilt one");
  live.hitError(10);
  live.seek(3);
  H.eq([live.next, live.judged, live.maxCombo, live.errN].join(), "3,0,0,0", "from object 3, nothing counted");
  live.advance(1);
  H.eq([live.next, live.great].join(), "5,2", "the objects after it");
  H.eq(live.liveStars, 5, "stars of the map up to the last judged one");
});
