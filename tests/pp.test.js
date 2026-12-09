// scripts/pp/: star rating and pp from osu-pp-standard (engine.js), the
// attributes as they arrive (source.js), and the live counter's
// per-object judgements (live.js). The reference numbers are the library's
// on the fixture map (the July 2026 algorithm); when a new copy of the
// library moves them, the algorithm changed.
"use strict";
const fs = require("fs");
const path = require("path");
const H = require("./helpers");

global.window = {};
global.document = { body: { addEventListener() {} }, addEventListener() {}, hidden: false };
global.game = { globalOffset: 0 };
if (!global.__audioCtxStub) global.__audioCtxStub = H.makeAudioContextStub({ currentTime: 0 });
global.AudioContext = function () { return global.__audioCtxStub; };
const { Track } = H.loadModule("scripts/osu.js");
const M = H.loadModule("scripts/mods.js");
const L = H.loadModule("scripts/pp/live.js");
const E = H.loadModule("scripts/pp/engine.js");
const S = H.loadModule("scripts/pp/source.js");
const { BeatmapDecoder } = H.loadModule("scripts/lib/osu-parsers.js");
const { StandardRuleset } = H.loadModule("scripts/lib/osu-pp-standard.js");

const FIXDIR = path.join(global.ROOT, "tests/fixtures/map1");
const OSU = fs.readFileSync(path.join(FIXDIR, fs.readdirSync(FIXDIR).find((f) => f.endsWith(".osu"))), "utf8");

function decode(text) {
  const t = new Track({}, text);
  let done = null;
  t.ondecoded = (s) => { done = s; };
  t.decode();
  return done;
}
function input(flags, adjust) {
  const track = decode(OSU);
  const gm = M.resolveGameplayMods(flags || {});
  const df = track.difficulty;
  const diff = M.resolveDifficulty({ cs: df.CircleSize, ar: df.ApproachRate, od: df.OverallDifficulty, hp: df.HPDrainRate }, gm, adjust || {});
  return { track, gm, input: E.ppInput(OSU, diff, gm.playbackRate, flags || {}) };
}
function stats(flags, adjust) {
  const { track, gm, input: inp } = input(flags, adjust);
  const hits = track.hitObjects.map((o) => M.cloneHitForMods(o, gm));
  const source = new S.PpSource(inp);
  source.finish();
  return new L.LiveStats({ hits, source, rate: gm.playbackRate, sliderTickRate: track.difficulty.SliderTickRate });
}
// osu-pp-standard 2026.706.0 on the fixture (Hidden counts for Reading now)
const NM_SS = 23.031, DT_SS = 71.982, HDDT_SS = 89.564;
const near = (a, b, tol, msg) => H.assert(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("pp: star rating and SS pp of the fixture map (osu-pp-standard)", () => {
  const nm = stats();
  near(nm.totalStars, 2.4913, 0.00005, "NM stars");
  near(nm.ssPP, NM_SS, 0.005, "NM SS pp");
  const dt = stats({ doubletime: true });
  near(dt.totalStars, 3.4959, 0.00005, "DT stars");
  near(dt.ssPP, DT_SS, 0.005, "DT SS pp");
  near(dt.full.approachRate, 8, 1e-6, "DT AR 8 (AR 5.5 at 1.5x)");
  const hddt = stats({ doubletime: true, hidden: true });
  near(hddt.ssPP, HDDT_SS, 0.005, "HDDT SS pp");
  H.eq(nm.full.maxCombo, 336, "osu!'s combo: one tick fewer than WebOsu places");
  H.eq(nm.comboUpTo[nm.comboUpTo.length - 1], 337, "WebOsu's own");
});

test("pp: a speed or difficulty given as numbers equals the library's mods", () => {
  const plain = (inp, extra) => {
    const calc = E.prepare(Object.assign({}, inp, extra));
    return E.fullAttributes(calc, Object.assign({}, inp, extra));
  };
  // the library on its own, with its mods
  const library = (mods) => {
    const r = new StandardRuleset();
    const parsed = new BeatmapDecoder().decodeFromString(OSU, { parseStoryboard: false });
    const a = r.createDifficultyCalculator(r.applyToBeatmapWithMods(parsed, r.createModCombination(mods))).calculate();
    delete a.mods;
    return a;
  };
  const nm = input().input;
  near(plain(nm, { rate: 1.5 }).starRating, library("DTCL").starRating, 1e-9, "1.5x = Double Time");
  near(plain(input({ halftime: true }).input, {}).starRating, library("HTCL").starRating, 1e-9, "0.75x = Half Time");
  const hr = input({ hardrock: true }).input;
  H.eq(hr.mods, "HRCL", "Hard Rock named, for its flip");
  const hrNumbers = plain(hr, {});
  const hrMod = library("HRCL");
  near(hrNumbers.starRating, hrMod.starRating, 1e-6, "Hard Rock's values and flip = Hard Rock");
  near(E.perfectPerformance(hrNumbers, "HRCL"), E.perfectPerformance(hrMod, "HRCL"), 1e-6, "and its pp");
  H.assert(Math.abs(plain(hr, { mods: "CL" }).starRating - hrMod.starRating) > 1e-3,
    "the flip matters: stacks sit differently");
  near(plain(input({ easy: true }).input, {}).starRating, library("EZCL").starRating, 1e-6, "Easy's values = Easy");
  // the Mods screen's values replace the result, even past 10
  const da = input({}, { ar: 10.5, od: 9 }).input;
  near(da.ar, 10.5, 1e-9, "AR as set");
  near(da.od, 9, 1e-9, "OD as set");
  near(plain(da, {}).approachRate, 10.5, 1e-4, "reaches the calculation");
  // a locked AR keeps its feel at 1.5x (the beatmap would need AR 7)
  const locked = input({ doubletime: true }, { ar: 9, arLock: true }).input;
  near(plain(locked, {}).approachRate, 9, 1e-4, "a locked AR 9 stays AR 9 at 1.5x");
  H.eq(input({ hidden: true, relax: true }).input.mods, "HDRXCL", "mods the formula reads");
});

test("pp: attributes arrive in time order and are found by an object's end", () => {
  const { input: inp } = input();
  const src = new S.PpSource(inp);
  H.assert(src.full && src.full.starRating > 0, "the whole map at once, without a worker");
  H.eq(src.timed.length, 0, "the rest as asked for");
  src.pump(0);
  H.eq(src.timed.length, 1, "a little per pump");
  const first = src.timed[0];
  H.assert(src.attributesAt(first.time - 500) === first.attr, "before the second object: the first two objects'");
  H.eq(src.attributesAt(first.time + 100000), null, "not known yet");
  src.finish();
  H.assert(src.done, "done");
  const t = src.timed;
  H.assert(src.attributesAt(t[5].time) === t[5].attr, "at an object's end");
  H.assert(src.attributesAt((t[5].time + t[6].time) / 2) === t[5].attr, "between two");
  H.assert(src.attributesAt(1e9) === t[t.length - 1].attr, "past the last");
  const again = new S.PpSource(inp);
  H.assert(again.done && again.timed === t, "a retry reuses the work");
  const other = new S.PpSource(input({ doubletime: true }).input, false);
  H.assert(other.done && other.timed.length === 0 && other.full, "only the whole map when no counter shows it");
});

test("pp: the counter keeps its last pp while the attributes are on their way", () => {
  const { track, gm, input: inp } = input();
  const hits = track.hitObjects.map((o) => M.cloneHitForMods(o, gm));
  const src = new S.PpSource(inp, false);
  src.timed = []; src.done = false; src.gen = null;
  const live = new L.LiveStats({ hits, source: src, rate: 1, sliderTickRate: 1 });
  for (const hit of hits.slice(0, 2)) {
    hit.judgements = [{ points: 300 }];
    if (hit.type === "slider") {
      hit.ticks = L.sliderTickTimes(hit, 1).map(() => ({ result: true }));
      for (let k = 0; k < hit.repeat; ++k) hit.judgements.push({ points: 300 });
    }
  }
  live.advance(live.comboUpTo[1]);
  H.eq(live.pp, 0, "nothing known: 0");
  H.eq(live.judged, 2, "judged anyway");
  const real = new S.PpSource(inp);
  real.finish();
  src.timed = real.timed.slice(0, 1);
  src.version++;
  H.assert(live.advance(live.comboUpTo[1]), "new attributes count as a change");
  H.assert(live.pp > 0, "then the pp: " + live.pp);
});

test("pp: slider ticks are the ones playback places", () => {
  const hit = { time: 1000, sliderTime: 400, sliderTimeTotal: 800, repeat: 2, timing: { trueMillisecondsPerBeat: 200 } };
  // every 200 ms from the head; 1000 (head), 1400 (repeat) and 1800 (tail) are ends
  H.eq(L.sliderTickTimes(hit, 1).join(), "1200,1600", "between the ends only");
  H.eq(L.sliderTickTimes(hit, 2).join(), "1100,1200,1300,1500,1600,1700", "tick rate 2");
});

test("pp: objects are judged as osu!stable judges them", () => {
  const j = (points) => ({ points });
  H.eq(L.objectResult({ type: "circle", judgements: [j(-1)] }), null, "not over yet");
  H.eq(L.objectResult({ type: "circle", judgements: [j(100)] }), 100, "a circle: its own result");
  H.eq(L.objectResult({ type: "circle" }), null, "not built yet");
  const slider = (head, ticks, ends) => ({
    type: "slider", repeat: ends.length,
    ticks: ticks.map((r) => ({ result: r })),
    judgements: [j(head)].concat(ends.map(j)),
  });
  H.eq(L.objectResult(slider(100, [true, true], [300, 300])), 300, "every part hit: 300, whatever the head's timing");
  H.eq(L.objectResult(slider(300, [true, false], [300, 50])), 100, "half or more: 100 (a dropped end shows 50)");
  H.eq(L.objectResult(slider(300, [false, false, false], [0])), 50, "one part: 50");
  H.eq(L.objectResult(slider(0, [false], [0])), 0, "nothing: a miss");
  H.eq(L.objectResult(slider(300, [true], [300, -1])), null, "until its last end");
});

test("pp: the live counter follows the judgements to SS pp", () => {
  const s = stats();
  H.eq(s.pp, 0, "nothing judged: 0");
  H.eq(s.liveStars, 0, "no stars yet");
  // a perfect play, object by object
  let combo = 0;
  let last = 0;
  let rising = true;
  for (const hit of s.hits) {
    if (hit.type === "slider") {
      const ticks = L.sliderTickTimes(hit, 1).map(() => ({ result: true }));
      hit.ticks = ticks;
      hit.judgements = [{ points: 300 }];
      for (let k = 0; k < hit.repeat; ++k) hit.judgements.push({ points: 300 });
      combo += 1 + ticks.length + hit.repeat;
    } else {
      hit.judgements = [{ points: 300 }];
      combo += 1;
    }
    s.advance(combo);
    if (s.pp + 1e-9 < last) rising = false;
    last = s.pp;
  }
  H.assert(rising, "a perfect play's pp never drops");
  H.eq(s.great, s.hits.length, "every object a 300");
  near(s.pp, s.ssPP, 1e-6, "the full perfect play is worth SS pp");
  near(s.liveStars, s.totalStars, 1e-9, "and the live stars reach the map's");
});

test("pp: misses and 100s cost pp; the unstable rate is in real time", () => {
  const good = stats(), bad = stats();
  let combo = 0;
  bad.hits.forEach((hit, i) => {
    for (const s of [good, bad]) {
      const h = s.hits[i];
      const miss = s === bad && i % 10 === 5;
      const ok = s === bad && i % 10 === 7;
      const pts = miss ? 0 : ok ? 100 : 300;
      if (h.type === "slider") {
        h.ticks = L.sliderTickTimes(h, 1).map(() => ({ result: !miss }));
        h.judgements = [{ points: pts }];
        for (let k = 0; k < h.repeat; ++k) h.judgements.push({ points: miss ? 0 : 300 });
      } else h.judgements = [{ points: pts }];
    }
    combo++;
    good.advance(combo);
    bad.advance(Math.min(combo, 40));
  });
  H.assert(bad.miss > 0 && bad.ok > 0, "the bad play has misses and 100s");
  H.assert(bad.pp < good.pp * 0.9, "they cost pp: " + bad.pp + " vs " + good.pp);
  const u = stats({ doubletime: true });
  for (const e of [-15, 15, -15, 15]) u.hitError(e);
  near(u.unstableRate, 100, 1e-9, "10 x 15 ms of map time at 1.5x is UR 100");
});
