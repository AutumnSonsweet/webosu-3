// Settings, Data: export and import (scripts/userdata.js) over in-memory
// storage. NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

const forage = new Map();
const ls = new Map();
global.window = {
  localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)) },
  localforage: {
    getItem: (k) => Promise.resolve(forage.has(k) ? JSON.parse(JSON.stringify(forage.get(k))) : null),
    setItem: (k, v) => { forage.set(k, JSON.parse(JSON.stringify(v))); return Promise.resolve(v); },
  },
};
global.document = H.createDom().document;
const cached = { 101: { size: 5, time: 20, added: 10, video: false, meta: { title: "Kept" } } };
window.oszCache = {
  init: () => Promise.resolve(true),
  isReady: () => true,
  has: (sid) => cached[sid] || null,
  entries: () => Object.keys(cached).map((sid) => Object.assign({ sid }, cached[sid])),
};
eval(fs.readFileSync(global.ROOT + "/scripts/addbeatmaplist.js", "utf8"));
eval(fs.readFileSync(global.ROOT + "/scripts/userdata.js", "utf8"));
const D = window.webosuData;

test("userdata: a file that is not WebOsu data is refused", () => {
  const refused = (text) => { try { D.parse(text); return null; } catch (e) { return e.message; } };
  H.eq(refused("not json"), "This is not a WebOsu data file.");
  H.eq(refused(JSON.stringify({ kind: "other", version: 1 })), "This is not a WebOsu data file.");
  H.eq(refused(JSON.stringify([1, 2])), "This is not a WebOsu data file.");
  H.eq(refused(JSON.stringify({ kind: "webosu-data", version: 99 })), "This file comes from a newer WebOsu. Reload the page and try again.");
  H.eq(refused(JSON.stringify({ kind: "webosu-data", version: 1 })), null, "a good one");
  H.eq(D.fileName(new Date(2026, 0, 5)), "webosu-data-2026-01-05.json");
});

test("userdata: favourites are added to, in order, without doubles", () => {
  const r = D.mergeFavourites([3, 1], [1, "7", 3, 9, 9]);
  H.deepEq(r.list, [3, 1, "7", 9]);
  H.eq(r.added, 2);
  H.deepEq(D.mergeFavourites(null, null), { list: [], added: 0 }, "nothing either side");
});

test("userdata: plays are merged oldest first, once each, the newest 1000", () => {
  const p = (time, bid, score) => ({ time, bid, score: String(score) });
  const r = D.mergeHistory([p(10, 1, 100), p(30, 1, 300)], [p(20, 2, 200), p(30, 1, 300), { time: "x" }, null, p(40, 3, 400)]);
  H.deepEq(r.list.map((x) => x.time), [10, 20, 30, 40], "sorted, the double and the broken ones dropped");
  H.eq(r.added, 2);
  const many = Array.from({ length: 1000 }, (_, i) => p(1000 + i, 1, i));
  const r2 = D.mergeHistory(many, [p(1, 9, 9), p(5000, 9, 9)]);
  H.eq(r2.list.length, 1000, "capped");
  H.eq(r2.list[999].time, 5000, "the newest kept");
  H.eq(r2.added, 1, "the old one fell off");
});

test("userdata: the maps to download are those not here nor waiting", () => {
  const r = D.mergeToFetch([{ sid: "5", meta: {} }], [
    { sid: 5, meta: { title: "dup" } }, { sid: "101" }, { sid: 7, meta: { title: "Seven", artist: 3 }, size: 1234 }, { sid: "x" }, null,
  ], (sid) => sid === "101");
  H.deepEq(r.list, [{ sid: "5", meta: {} }, { sid: "7", meta: { title: "Seven" }, size: 1234 }]);
  H.eq(r.added, 1);
});

test("userdata: export holds the settings, favourites, history and kept maps; import merges them back", async () => {
  ls.set("osugamesettings", JSON.stringify({ dim: 50, language: "zh" }));
  ls.set("webosuLocalSort", "title");
  forage.set("likedsidset", [1, 2]);
  forage.set("playhistory1000", [{ time: 5, bid: 1, score: "9" }]);
  forage.set("webosuLocalPending", [{ sid: "300", meta: { title: "Waiting" } }]);
  const data = await D.collect();
  H.eq(data.kind, "webosu-data");
  H.eq(data.version, 1);
  H.deepEq(data.settings, { dim: 50, language: "zh" });
  H.deepEq(data.prefs, { webosuLocalSort: "title" });
  H.deepEq(data.favourites, [1, 2]);
  H.eq(data.history.length, 1);
  H.deepEq(data.local.map((e) => e.sid), ["101", "300"], "kept, and still waiting from before");
  H.eq(data.local[0].meta.title, "Kept");
  H.assert(!("blob" in data.local[0]), "no files");

  // another browser: some of its own, nothing kept
  ls.clear();
  ls.set("osugamesettings", JSON.stringify({ dim: 80 }));
  forage.clear();
  forage.set("likedsidset", [2, 8]);
  forage.set("playhistory1000", [{ time: 1, bid: 4, score: "1" }]);
  delete cached[101];
  const parts = await D.importText(JSON.stringify(data));
  H.deepEq(parts, ["Data imported.", "Settings replaced.", "Favourites: 1 added.", "History: 1 play added.",
    "Local: 2 beatmaps to download again."]);
  H.deepEq(JSON.parse(ls.get("osugamesettings")), { dim: 50, language: "zh" }, "settings replaced");
  H.eq(ls.get("webosuLocalSort"), "title");
  H.deepEq(forage.get("likedsidset"), [2, 8, 1]);
  H.deepEq(forage.get("playhistory1000").map((p) => p.time), [1, 5]);
  H.deepEq(forage.get("webosuLocalPending").map((r) => r.sid), ["101", "300"]);
  // again: nothing new
  const again = await D.importText(JSON.stringify(data));
  H.deepEq(again, ["Data imported.", "Settings replaced.", "Favourites: 0 added.", "History: 0 plays added.",
    "Local: 2 beatmaps to download again."]);
  let err = null;
  await D.importText("{}").catch((e) => { err = e.message; });
  H.eq(err, "This is not a WebOsu data file.");
});
