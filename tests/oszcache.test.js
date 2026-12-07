// Tests: beatmap cache (scripts/oszcache.js) over an in-memory localforage,
// and the Local badge on cards (scripts/addbeatmaplist.js).
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

const MB = 1024 * 1024;
const stores = {};
function fakeStore(name) {
  const data = stores[name] || (stores[name] = new Map());
  return {
    data,
    getItem: (k) => Promise.resolve(data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, v); return Promise.resolve(v); },
    removeItem: (k) => { data.delete(k); return Promise.resolve(); },
    keys: () => Promise.resolve(Array.from(data.keys())),
    clear: () => { data.clear(); return Promise.resolve(); },
  };
}
function blob(mb) { return { size: Math.round(mb * MB) }; }

let created = 0;
global.getCoverUrl = (sid) => "cover/" + sid;
global.window = { gamesettings: { oszCacheMB: "10" } };
global.document = H.createDom().document;
window.localforage = {
  createInstance(o) { created++; return fakeStore(o.name + "/" + o.storeName); },
};
eval(fs.readFileSync(global.ROOT + "/scripts/oszcache.js", "utf8"));
eval(fs.readFileSync(global.ROOT + "/scripts/addbeatmaplist.js", "utf8"));
const cache = window.oszCache;
const raw = () => stores["webosu-osz/osz"];
let tick = 1000;
Date.now = () => ++tick;

test("oszcache: keeps, finds and refuses a copy without video when one is wanted", async () => {
  await cache.init();
  H.eq(created, 1, "one store");
  H.assert(cache.isReady(), "index loaded");
  H.eq(cache.has(1), null, "empty at first");
  H.eq(await cache.put(1, blob(2), { video: false }), true, "kept");
  H.eq(cache.has(1).size, 2 * MB, "index entry");
  H.eq((await cache.get(1)).size, 2 * MB, "read back");
  H.eq(await cache.get(1, { needVideo: true }), null, "no video copy");
  H.eq(await cache.get(2), null, "unknown sid");
  H.deepEq(cache.usage(), { count: 1, bytes: 2 * MB }, "usage");
  H.eq(raw().get("index")[1].size, 2 * MB, "index saved");
});

test("oszcache: makes room by dropping the least recently played", async () => {
  await cache.clear();
  await cache.put(1, blob(4));
  await cache.put(2, blob(4));
  await cache.get(1); // 1 played after 2
  const seen = [];
  cache.onChange((sid) => seen.push(sid));
  H.eq(await cache.put(3, blob(4)), true, "third fits after a drop");
  H.eq(cache.has(2), null, "2 dropped");
  H.assert(cache.has(1) && cache.has(3), "1 and 3 kept");
  H.assert(!raw().has("osz:2"), "blob removed");
  H.assert(seen.map(String).includes("2") && seen.map(String).includes("3"), "listeners told: " + seen);
  H.eq(await cache.put(4, blob(11)), false, "bigger than the limit");
  H.assert(cache.has(1) && cache.has(3), "nothing dropped for it");
});

test("oszcache: a lower limit trims, 0 turns it off", async () => {
  window.gamesettings.oszCacheMB = "5";
  await cache.enforceLimit();
  H.eq(cache.usage().count, 1, "trimmed to one");
  H.assert(cache.has(3), "the most recent stays");
  window.gamesettings.oszCacheMB = "0";
  H.eq(await cache.put(5, blob(0.1)), false, "off");
  window.gamesettings.oszCacheMB = "junk";
  H.eq(cache.limitBytes(), 256 * MB, "default when unreadable");
  window.gamesettings.oszCacheMB = "10";
});

test("oszcache: a missing blob is forgotten; init drops orphans", async () => {
  raw().delete("osz:3");
  H.eq(await cache.get(3), null, "missing blob");
  await Promise.resolve();
  H.eq(cache.has(3), null, "forgotten");
  // a fresh page: an index entry without a blob and a blob without an entry
  raw().set("index", { 7: { size: MB, time: 1, video: false } });
  raw().set("osz:8", blob(1));
  const again = {};
  eval(fs.readFileSync(global.ROOT + "/scripts/oszcache.js", "utf8").replace("window.oszCache =", "again.c ="));
  await again.c.init();
  H.eq(again.c.has(7), null, "entry without blob dropped");
  H.assert(!raw().has("osz:8"), "orphan blob removed");
});

test("oszcache: cards show Cached and follow the cache", async () => {
  await cache.clear();
  const box = NSaddBeatmapList.addpreviewbox({ sid: 42, title: "T", artist: "A", creator: "C", approved: 1 }, null);
  H.eq(box.cachedBadge, undefined, "no badge yet");
  H.assert(!box.classList.contains("cached"), "not marked");
  await cache.put(42, blob(1));
  syncCachedBadge(box); // the page's listener does this for boxes in the document
  H.eq(box.cachedBadge.className, "beatmapcached", "badge");
  H.eq(box.cachedBadge.innerText, "Local", "text");
  H.eq(box.badges.children[0], box.cachedBadge, "first in the badge row");
  H.assert(box.classList.contains("cached"), "marked");
  await cache.remove(42);
  syncCachedBadge(box);
  H.eq(box.cachedBadge, null, "badge gone");
  H.eq(box.badges.children.length, 0, "row empty");
});

test("oszcache: keeps the title, artist and mapper, and when the map came", async () => {
  await cache.clear();
  await cache.put(7, blob(1), { meta: { title: "Song", artist: "Band", creator: "Mapper", junk: 1 } });
  const first = cache.entries().find((e) => e.sid === "7");
  H.deepEq(first.meta, { title: "Song", artist: "Band", creator: "Mapper" }, "meta, only the three");
  const added = first.added;
  H.assert(added > 0, "added");
  // played again (put without meta): the meta and when it came stay
  await cache.put(7, blob(1));
  const again = cache.entries().find((e) => e.sid === "7");
  H.deepEq(again.meta, first.meta, "meta kept");
  H.eq(again.added, added, "added kept");
  H.assert(again.time > first.time, "played later");
  // meta learned later (a map cached before), saved only when it changes
  await cache.put(8, blob(1));
  H.eq(cache.entries().find((e) => e.sid === "8").meta || null, null, "none yet");
  let saves = 0;
  const map = raw();
  map.set = function (k, v) { if (k === "index") saves++; return Map.prototype.set.call(this, k, v); };
  try {
    await cache.setMeta(8, { title: "T", artist: "A", creator: "C" });
    await cache.setMeta(8, { title: "T", artist: "A", creator: "C" });
    await cache.setMeta(99, { title: "gone" });
  } finally { delete map.set; }
  H.eq(cache.entries().find((e) => e.sid === "8").meta.title, "T", "meta set");
  H.eq(saves, 1, "the index saved once");
  H.eq(cache.has(99), null, "no entry made for an unknown set");
  H.eq(raw().get("index")[8].meta.artist, "A", "saved");
});

test("oszcache: a read for saving the file does not count as played; a change listener can stop", async () => {
  await cache.init();
  await cache.put(77, blob(0.1), {});
  const before = cache.has(77).time;
  await cache.get(77, { keepTime: true });
  H.eq(cache.has(77).time, before, "keepTime: the same time");
  await cache.get(77);
  H.assert(cache.has(77).time > before, "a play: later");
  const heard = [];
  const stop = cache.onChange((sid) => heard.push(sid));
  await cache.remove(77);
  stop();
  await cache.put(78, blob(0.1), {});
  H.deepEq(heard, [77], "heard until stopped");
  await cache.remove(78);
});
