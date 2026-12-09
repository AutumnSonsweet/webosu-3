// The counters over a play: the pp counter at the bottom right
// (overlay/ppcounter.js), the key bars with each key's BPM
// (overlay/keybars.js), the unstable rate over the hit error meter
// (overlay/hiterrormeter.js), the slider breaks the score counts, and the
// skip button above the pp counter (overlay/skip.js).
"use strict";
const H = require("./helpers");

global.window = {};
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
global.Skin = new Proxy({}, { get: () => new PIXI.Texture() });
global.window.game = { sampleComboBreak: { play() {} }, masterVolume: 1, effectVolume: 1 };
const ScoreOverlay = H.loadModule("scripts/overlay/score.js").default;
const PpCounter = H.loadModule("scripts/overlay/ppcounter.js").default;
const { GRADE_COLOURS, lighten } = H.loadModule("scripts/overlay/ppcounter.js");
const KB = H.loadModule("scripts/overlay/keybars.js");
const ErrorMeterOverlay = H.loadModule("scripts/overlay/hiterrormeter.js").default;
const Skip = H.loadModule("scripts/overlay/skip.js");

const field = { width: 1920, height: 1080 };

test("counters: a key's BPM is 30000 / the median of its last four gaps, gone after 1.5 s", () => {
  H.eq(KB.keyBpm([0], 0), 0, "one press: none");
  H.eq(KB.keyBpm([0, 150, 300, 450], 450), 200, "150 ms apart: 200 (quarter notes on two keys)");
  H.eq(KB.keyBpm([0, 150, 300, 600, 750], 750), 200, "one late press doesn't swing it");
  H.eq(KB.keyBpm([0, 100, 200, 300, 400], 400), 300, "100 ms apart: 300");
  H.eq(KB.keyBpm([0, 150, 300], 300 + 1501), 0, "idle for 1.5 s: gone");
  H.eq(KB.keyBpm([0, 2000], 2000), 0, "a pause between two presses is no speed");
});

test("counters: key bars count each key, show M1 and M2 once used, and slide bars away", () => {
  const kb = new KB.default(field);
  const u = 1;
  H.eq(kb.shownKeys.map((k) => k.name).join(), "K1,K2", "the hit keys to start with");
  H.near(kb.x + kb.boxX + kb.boxW, 1920 - 12 * u, 1e-6, "at the right edge");
  const y0 = kb.y;
  kb.press(0);
  kb.update([true, false, false, false]);
  H.eq(kb.keys[0].count, 1, "counted at the press");
  H.eq(kb.keys[0].countText.text, "1", "and shown");
  H.assert(kb.bars.context.instructions.length > 0, "a bar drawn while held");
  kb.update([false, false, false, false]);
  H.eq(kb.keys[0].presses.length, 1, "the bar slides on");
  H.assert(kb.keys[0].presses[0].end !== null, "ended at the release");
  kb.press(2);
  H.eq(kb.shownKeys.map((k) => k.name).join(), "K1,K2,M1", "M1 joins when used");
  H.assert(kb.y < y0, "the lanes stay centred");
  kb.autoPress();
  kb.autoPress();
  H.eq(kb.keys[0].count + kb.keys[1].count, 3, "Autoplay presses K1 and K2 in turn");
  // a bar leaves after a second
  const p = kb.keys[2].presses[0];
  p.start -= 5000; p.end = p.start + 10;
  kb.keys[2].down = false;
  kb.update([false, false, false, false]);
  H.eq(kb.keys[2].presses.length, 0, "gone once it crossed the lane");
  kb.resize({ width: 1280, height: 720 });
  H.near(kb.laneH, 40 * 720 / 1080, 1e-9, "sized to the screen");
  kb.destroy();
});

test("counters: the unstable rate over the hit error meter, in real time, from the second hit", () => {
  const m = new ErrorMeterOverlay(field, 30, 80, 130, { ur: true, rate: 1.5 });
  H.eq(m.urNumber.visible, false, "nothing hit: no number");
  m.hit(-15, 1000);
  H.eq(m.urNumber.visible, false, "one hit: no spread yet");
  m.hit(15, 1100);
  m.hit(-15, 1200);
  m.hit(15, 1300);
  H.near(m.unstableRate, 100, 1e-9, "10 x 15 ms of map time at 1.5x");
  H.eq(m.urNumber.text, "100", "shown rounded");
  H.assert(m.urNumber.visible && m.urLabel.text === "UR", "with its label");
  H.assert(m.urNumber.y < m.bar.y - 30, "above the ticks");
  m.reset();
  H.eq(m.urNumber.visible, false, "a seek clears it");
  H.eq(m.unstableRate, 0, "and the errors");
  const plain = new ErrorMeterOverlay(field, 30, 80, 130);
  H.eq(plain.urNumber, null, "off: not made");
  plain.hit(5, 1);
});

test("counters: a slider break is a combo broken on a slider after its head", () => {
  const o = new ScoreOverlay(field, 5, 1);
  o.hit(300, 300, 0);
  o.hit(0, 10, 10, true);
  H.eq(o.sliderBreaks, 1, "a tick missed with combo");
  o.hit(0, 10, 20, true);
  H.eq(o.sliderBreaks, 1, "not again with no combo left");
  o.hit(300, 300, 30);
  o.hit(0, 300, 40);
  H.eq(o.sliderBreaks, 1, "a plain miss isn't one");
  o.hit(300, 300, 50);
  o.hit(0, 300, 60, true);
  H.eq(o.sliderBreaks, 2, "a repeat or tail missed is");
  o.reset(70);
  H.eq(o.sliderBreaks, 0, "a seek starts over");
});

test("counters: the pp counter shows grade, pp and the counts, rolling the pp", () => {
  const c = new PpCounter(field);
  const score = { judgeTotal: 0, maxJudgeTotal: 0, sliderBreaks: 0 };
  const live = { pp: 0, ok: 0, meh: 0, miss: 0 };
  c.update(0, live, score);
  H.eq(c.gradeText.text, "SS", "nothing judged: SS");
  H.eq(c.ppText.text, "0", "0pp");
  H.near(c.x + c.w, 1920 - 22, 1e-6, "ends a margin from the right edge");
  H.near(c.y + c.h, 1080 - 30, 1e-6, "and from the bottom");
  live.pp = 100;
  c.update(16, live, score);
  const mid = Number(c.ppText.text);
  H.assert(mid > 0 && mid < 100, "rolls toward the new pp: " + mid);
  c.update(1000, live, score);
  H.eq(c.ppText.text, "100", "and gets there");
  score.judgeTotal = 270; score.maxJudgeTotal = 300; score.sliderBreaks = 2;
  Object.assign(live, { ok: 3, meh: 1, miss: 4 });
  c.update(1016, live, score);
  H.eq(c.gradeText.text, "A", "90%: A");
  H.eq(c.badge.tint, GRADE_COLOURS.A, "on a badge of its colour");
  H.eq(c.counts.map((k) => k.l.text + "=" + k.n.text).join(), "100=3,50=1,Miss=4,SB=2", "the counts over their labels");
  const w = c.w;
  live.pp = 12345; c.update(5000, live, score);
  H.eq(c.ppText.text, "12345", "a long number");
  H.assert(c.w > w, "widens the strip");
  H.near(c.x + c.w, 1920 - 22, 1e-6, "still at the edge");
  c.update(5016, null, score);
  H.eq(c.ppText.text !== "", true, "without live pp it still draws");
  c.destroy();
});

test("counters: the pp counter dims a count at 0, makes each grade once, and pops a new one", () => {
  const c = new PpCounter(field);
  const score = { judgeTotal: 0, maxJudgeTotal: 0, sliderBreaks: 0 };
  const live = { pp: 0, ok: 0, meh: 0, miss: 0 };
  c.update(0, live, score);
  const ss = c.gradeText;
  H.eq(ss.scale.x, 1, "the grade a play starts on doesn't pop");
  H.assert(c.counts.every((k) => k.n.alpha < 1 && k.l.alpha < 1), "the counts at 0 are dimmed");
  live.miss = 1; score.judgeTotal = 270; score.maxJudgeTotal = 300;
  c.update(16, live, score);
  const miss = c.counts.find((k) => k.id === "miss");
  H.eq(miss.n.alpha, 1, "a miss shows");
  H.eq(miss.l.alpha, 1, "with its label");
  H.assert(c.counts.filter((k) => k.id !== "miss").every((k) => k.n.alpha < 1), "the others stay dimmed");
  H.eq(c.gradeText.text, "A", "90%: A");
  H.eq(ss.visible, false, "the old grade hides");
  const a = c.gradeText;
  c.update(16 + 60, live, score);
  H.assert(a.scale.x > 1.01, "the new grade pops: " + a.scale.x);
  c.update(16 + 400, live, score);
  H.eq(a.scale.x, 1, "and settles");
  score.judgeTotal = 300; c.update(500, live, score);
  score.judgeTotal = 270; c.update(520, live, score);
  H.eq(c.gradeText, a, "a grade seen before is the same letter");
  H.eq(c.letters.children.length, 2, "one letter per grade seen");
  score.judgeTotal = 240; c.update(5000, live, score); // a seek
  H.eq(c.gradeText.text, "B", "80%: B");
  H.eq(c.gradeText.scale.x, 1, "what a seek lands on doesn't pop");
  H.eq(lighten(0x000000, 0.5), 0x808080, "lighten: half way to white");
  H.eq(lighten(0xff0000, 1), 0xffffff, "all the way");
  c.destroy({ children: true, texture: false });
});

test("counters: the results screen tells where the play ranks in this browser", () => {
  const fs = require("fs");
  global.document = H.createDom().document;
  window.setTimeout = () => 0;
  eval(fs.readFileSync(global.ROOT + "/scripts/leaderboard.js", "utf8"));
  const meta = { BeatmapSetID: 10, BeatmapID: 100, Title: "T", Artist: "A", Creator: "C", Version: "Hard" };
  const old = { sid: 10, bid: 100, version: "Hard", mods: "", v: 2, grade: "A", score: "1", pp: 50, time: 1 };
  const shown = (o) => {
    document.body.children.length = 0;
    o.showSummary(meta, [0], () => {}, () => {}, o.stats, false);
    const info = document.body.children[0].children[0].children[0];
    return info.children.map((c) => c.innerText).filter((t) => /local/i.test(t));
  };
  const o = new ScoreOverlay(field, 5, 1);
  o.hit(300, 300, 0);
  window.playHistory1000 = [old];
  o.stats = { pp: 80, stars: 3 };
  H.deepEq(shown(o), ["New local best!"], "better than the play before");
  o.stats = { pp: 10, stars: 3 };
  H.deepEq(shown(o), ["Local ranking #3 of 3"], "below both");
  window.game.autoplay = true;
  H.deepEq(shown(o), [], "Autoplay doesn't rank");
  window.game.autoplay = false;
  H.eq(window.playHistory1000.length, 4, "each kept");
});

test("counters: the skip button sits above the pp counter, right-aligned with it, the same with every skin", () => {
  const c = new PpCounter(field);
  const skip = new Skip.default(field);
  const r = skip.rect;
  H.assert(r.bottom < c.y - 10, "clear of the pp counter: " + r.bottom + " < " + c.y);
  H.assert(Math.abs(r.right - (c.x + c.w)) < 1, "right edges in line");
  H.assert(r.right - r.left > 150 && r.bottom - r.top > 40, "big enough to click");
  H.assert(skip.contains((r.left + r.right) / 2, (r.top + r.bottom) / 2) && !skip.contains(r.left - 1, r.top), "clicked on it only");
  skip.resize({ width: 1280, height: 720 });
  H.assert(skip.rect.right < 1280 && skip.rect.bottom < 720 - 60, "follows a resize");
  skip.resize(field);
});

test("counters: the skip button fades, turns pink and grows with the cursor, and its bar runs down", () => {
  const skip = new Skip.default(field);
  skip.update(0, true, false, 8000);
  skip.update(100, true, false, 7900);
  H.eq(skip.alpha, 0.5, "fades in over 200 ms");
  skip.update(300, true, false, 7700);
  H.eq(skip.alpha, 1);
  const w = (g) => g.bounds.width;
  H.assert(Math.abs(w(skip.bar) / w(skip.track) - 7700 / 8000) < 0.01, "the bar: the time left of the time it had");
  H.eq(skip.hover, false);
  const before = skip.panel.scale.x;
  skip.update(360, true, true, 7640);
  skip.update(480, true, true, 7520);
  H.eq(skip.hover, true, "pink with the cursor on it");
  H.assert(skip.panel.scale.x > before * 1.04, "and a little bigger");
  skip.update(500, true, false, 7500);
  H.eq(skip.hover, false, "dark again");
  skip.update(600, false, false, 0);
  skip.update(900, false, false, 0);
  H.eq(skip.visible, false, "gone 200 ms after it hides");
  // the chevrons light up in turn, left to right
  const peak = (i) => { let best = 0, at = 0; for (let t = 0; t < 1100; t += 5) { const a = Skip.chevronAlpha(i, t); if (a > best) { best = a; at = t; } } return at; };
  H.assert(peak(0) < peak(1) && peak(1) < peak(2), "each after the one to its left");
  H.assert(Skip.chevronAlpha(0, 0) >= 0.35 && Skip.chevronAlpha(0, 330) <= 1, "between dim and full");
});
