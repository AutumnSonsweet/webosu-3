// scripts/sayosearch.js: the Search view's query, its address and the POST
// body for SayoBot, the ranges checked on the cards, and the three orders
// (newest, most played/favourited, hardest/easiest) against a stand-in
// server that answers the way SayoBot's advanced search does.
"use strict";
const fs = require("fs");
const H = require("./helpers");

global.window = {};
eval(fs.readFileSync(global.ROOT + "/scripts/sayosearch.js", "utf8"));
const S = window.sayoSearch;

// ---- a stand-in for POST https://api.sayobot.cn/?post ----
// sets: {sid, approved, modes, play_count, favourite_count, stars: [...]}
// Answers in status groups, newest set first in each; class 8 also lets
// through some ranked sets (as the real one does); endid pages on.
const GROUP = { 1: 0, 2: 0, 3: 1, 4: 2, 0: 3, "-1": 3, "-2": 4 };
const CLASS = { 1: [1, 2], 2: [3], 4: [4], 8: [0, -1], 16: [-2] };
function makeServer(sets) {
  const bodies = [];
  const fetchImpl = async (url, init) => {
    H.eq(url, "https://api.sayobot.cn/?post", "endpoint");
    H.eq(init.method, "POST", "method");
    H.eq(init.headers, undefined, "no content type: no preflight");
    const b = JSON.parse(init.body);
    bodies.push(b);
    let rows = sets.filter((s) => {
      if (b["class"]) {
        const ok = Object.keys(CLASS).some((bit) => (b["class"] & bit) && CLASS[bit].includes(s.approved));
        const leak = (b["class"] & 8) && s.approved === 1 && s.sid % 7 === 0;
        if (!ok && !leak) return false;
      }
      if (b.stars && !s.stars.some((x) => x >= b.stars[0] && x <= b.stars[1])) return false;
      return true;
    });
    rows.sort((a, c) => GROUP[a.approved] - GROUP[c.approved] || c.sid - a.sid);
    const page = rows.slice(b.offset, b.offset + b.limit);
    const endid = b.offset + b.limit < rows.length ? b.offset + b.limit : 0;
    return { ok: true, json: async () => ({ status: 0, data: page, endid, results: rows.length }) };
  };
  return { fetchImpl, bodies };
}
const STATUS_CYCLE = [1, 3, 4, 0, -2, 2, -1];
function dataset(n, start) {
  return Array.from({ length: n }, (_, i) => {
    const sid = (start || 1000) + i;
    return {
      sid, approved: STATUS_CYCLE[i % STATUS_CYCLE.length], modes: i % 11 === 10 ? 2 : 1,
      play_count: (sid * 7919) % 100003, favourite_count: (sid * 104729) % 1009,
      stars: [1 + (sid % 9) * 0.37, 2 + (sid % 13) * 0.61],
    };
  });
}
async function drain(src, size, max) {
  const out = [];
  for (let i = 0; i < (max || 100); i++) {
    const r = await src.next(size);
    out.push(...r.rows);
    if (r.done) return { rows: out, note: r.note };
  }
  throw new Error("source never ended");
}

// ---- the query and the address ----
test("sayosearch: the query round-trips through the address", () => {
  const q = S.emptyQuery();
  q.keyword = "blue zenith";
  q.fields = [1, 2];
  q.statuses = [1, 4];
  q.genres = [8];
  q.languages = [8, 16];
  q.ranges = { stars: [5, null], cs: [null, 4], length: [60, 180] };
  q.sort = "plays";
  const p = S.queryToParams(q);
  H.eq(p.toString(), "q=blue+zenith&in=1.2&st=1.4&g=8&l=8.16&stars=5-&cs=-4&length=60-180&sort=plays", "address");
  H.deepEq(S.paramsToQuery(new URLSearchParams(p.toString())), q, "back");
  // the defaults leave the address empty; junk is dropped
  H.eq(S.queryToParams(S.emptyQuery()).toString(), "", "empty query, empty address");
  const junk = S.paramsToQuery(new URLSearchParams("st=1.3.1&g=x&stars=abc&ar=-&sort=loudest&q=%20hi%20"));
  H.deepEq(junk.statuses, [1], "unknown and repeated bits dropped");
  H.deepEq(junk.genres, [], "not a number");
  H.deepEq(junk.ranges, {}, "ranges without numbers dropped");
  H.eq(junk.sort, "newest", "unknown order");
  H.eq(junk.keyword, "hi", "keyword trimmed");
});

test("sayosearch: the POST body carries the filters; CS stays here", () => {
  const q = S.emptyQuery();
  q.keyword = "camellia";
  q.fields = [1, 4];
  q.statuses = [1, 2];
  q.genres = [8, 1024];
  q.languages = [32];
  q.ranges = { stars: [6, null], bpm: [170, 200], length: [null, 120], cs: [4, 5], ar: [9.5, 9.5] };
  const b = S.requestBody(q, 40, 20);
  H.eq(b.cmd, "beatmaplist");
  H.eq(b.type, "search");
  H.eq(b.keyword, "camellia");
  H.eq(b.offset, 40);
  H.eq(b.limit, 20);
  H.eq(b.mode, 1, "osu! standard");
  H.eq(b.subtype, 5, "title + mapper");
  H.eq(b["class"], 3, "ranked + qualified");
  H.eq(b.genre, 1032);
  H.eq(b.language, 32);
  H.deepEq(b.stars, [5.95, 99999.05], "open top");
  H.deepEq(b.bpm, [169.95, 200.05]);
  H.deepEq(b.length, [0, 120.05], "open bottom from 0");
  H.eq(b.ar[0].toFixed(2) + " " + b.ar[1].toFixed(2), "9.45 9.55", "a single value gets the slack both ways");
  H.eq(b.cs, undefined, "the server's cs range does not filter: checked on the cards");
  H.eq(b.od, undefined, "unset range absent");
  H.eq(S.requestBody(q, 0, 5000).limit, 500, "at most 500 rows a request");
  const plain = S.requestBody(S.emptyQuery(), 0, 20);
  H.deepEq(Object.keys(plain).sort(), ["cmd", "keyword", "limit", "mode", "offset", "type"], "no filters, nothing extra");
  H.eq(S.requestBody(q, 0, 20, { classBit: 4 })["class"], 4, "one status at a time (newest)");
  H.deepEq(S.requestBody(q, 0, 20, { starBand: [7, 7.5] }).stars, [6.95, 7.55], "a band inside the user's stars");
});

test("sayosearch: a card passes when one osu! difficulty holds every range", () => {
  const q = S.emptyQuery();
  q.ranges = { cs: [4, 4.5], stars: [5, 6] };
  const diffs = [
    { star: 5.5, CS: 5, AR: 9 },  // stars yes, CS no
    { star: 4.2, CS: 4, AR: 8 },  // CS yes, stars no
  ];
  H.eq(S.matchesRanges(q, diffs), false, "the ranges must hold on the same difficulty");
  diffs.push({ star: 5.9, CS: 4.2, AR: 9.3 });
  H.eq(S.matchesRanges(q, diffs), true, "one that holds both");
  H.eq(S.matchesRanges(q, []), true, "nothing to check against");
  H.eq(S.matchesRanges(S.emptyQuery(), diffs), true, "no ranges");
  const b = S.emptyQuery();
  b.ranges = { bpm: [170, null] };
  H.eq(S.matchesRanges(b, [{ star: 3 }], 180), true, "the set's BPM when a difficulty has none");
  H.eq(S.matchesRanges(b, [{ star: 3, BPM: 120 }], 180), false, "a difficulty's own BPM first");
  const whole = S.emptyQuery();
  whole.ranges = { stars: [0, null] };
  H.eq(S.rangeOf(whole, "stars"), null, "the whole span is no filter");
  whole.ranges = { stars: [7, 3] };
  H.deepEq(S.rangeOf(whole, "stars"), [3, 7], "sides in either order");
});

// ---- the orders ----
test("sayosearch: newest merges the status groups by set id, each set once", async () => {
  const sets = dataset(230);
  const srv = makeServer(sets);
  const got = await drain(S.createSource(S.emptyQuery(), srv.fetchImpl), 20);
  const want = sets.filter((s) => s.modes & 1).map((s) => s.sid).sort((a, b) => b - a);
  H.deepEq(got.rows.map((r) => r.sid), want, "every osu! set, newest first");
  H.assert(srv.bodies.every((b) => [1, 2, 4, 8, 16].includes(b["class"])), "one status a request");
  // two statuses picked; the server's class 8 lets ranked sets through
  const q = S.emptyQuery();
  q.statuses = [8, 16];
  const srv2 = makeServer(sets);
  const got2 = await drain(S.createSource(q, srv2.fetchImpl), 20);
  const want2 = sets.filter((s) => (s.modes & 1) && [0, -1, -2].includes(s.approved)).map((s) => s.sid).sort((a, b) => b - a);
  H.deepEq(got2.rows.map((r) => r.sid), want2, "pending, WIP and graveyard only, newest first");
  // one status: the server's own order
  const q3 = S.emptyQuery();
  q3.statuses = [4];
  const srv3 = makeServer(sets);
  const got3 = await drain(S.createSource(q3, srv3.fetchImpl), 20);
  H.assert(got3.rows.length > 20 && got3.rows.every((r) => r.approved === 4), "loved only");
  H.assert(srv3.bodies.every((b) => b["class"] === 4), "asked as one status");
});

test("sayosearch: most played and most favourited sort the matches here", async () => {
  const sets = dataset(700);
  for (const [sort, key] of [["plays", "play_count"], ["favourites", "favourite_count"]]) {
    const q = S.emptyQuery();
    q.sort = sort;
    const srv = makeServer(sets);
    const got = await drain(S.createSource(q, srv.fetchImpl), 20);
    const want = sets.filter((s) => s.modes & 1).sort((a, b) => b[key] - a[key] || b.sid - a.sid).map((s) => s.sid);
    H.deepEq(got.rows.map((r) => r.sid), want, sort);
    H.eq(got.note, "", "all matches sorted: no note");
    H.assert(srv.bodies.every((b) => b.limit === 500), "fetched 500 at a time");
  }
  // more than the window: the newest 3000 or so, and a note saying so
  const big = dataset(4000);
  const q = S.emptyQuery();
  q.sort = "plays";
  const srv = makeServer(big);
  const src = S.createSource(q, srv.fetchImpl);
  const first = await src.next(20);
  H.eq(srv.bodies.length, 7, "stopped asking past the window");
  H.assert(/^Sorted among the \d+ newest matches\./.test(first.note), first.note);
  H.assert(first.rows.length === 20 && !first.done, "a page");
  const rest = await src.next(20);
  H.eq(srv.bodies.length, 7, "the next pages come from what was sorted");
  H.assert(Number(first.rows[19].play_count) >= Number(rest.rows[0].play_count), "in order across pages");
});

test("sayosearch: hardest and easiest go through the star ranges in steps", async () => {
  const sets = dataset(260);
  for (const [sort, down] of [["hardest", true], ["easiest", false]]) {
    const q = S.emptyQuery();
    q.sort = sort;
    const srv = makeServer(sets);
    const got = await drain(S.createSource(q, srv.fetchImpl), 20, 400);
    const osu = sets.filter((s) => s.modes & 1);
    H.eq(got.rows.length, osu.length, sort + ": every set once");
    // each set in the band of its top (bottom) difficulty, in the server's
    // order within a band, and the bands never go back. The server's ranges are 0.05
    // wider, so a set that close to the next band comes with that band.
    const band = (r) => {
      const s = sets.find((x) => x.sid === r.sid);
      return Math.floor((down ? Math.max(...s.stars) + 0.05 : Math.min(...s.stars) - 0.05) / 0.5);
    };
    for (let i = 1; i < got.rows.length; i++) {
      const a = band(got.rows[i - 1]), b = band(got.rows[i]);
      const p = got.rows[i - 1], c = got.rows[i];
      if (a === b) H.assert(GROUP[p.approved] < GROUP[c.approved] || (GROUP[p.approved] === GROUP[c.approved] && p.sid > c.sid), sort + ": the server's order in a band");
      H.assert(down ? a >= b : a <= b, sort + ": bands out of order at " + i + " (" + a + ", " + b + ")");
    }
  }
  // the user's stars limit the bands
  const q = S.emptyQuery();
  q.sort = "hardest";
  q.ranges = { stars: [3, 4] };
  const srv = makeServer(sets);
  await drain(S.createSource(q, srv.fetchImpl), 20, 400);
  H.assert(srv.bodies.every((b) => b.stars[0] >= 2.95 && b.stars[1] <= 4.05), "inside 3-4 stars");
  H.deepEq(srv.bodies.map((b) => b.stars[0].toFixed(2)).filter((v, i, a) => a.indexOf(v) === i), ["3.45", "2.95"], "4-3.5, then 3.5-3");
});
