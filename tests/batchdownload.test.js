// Batch download (scripts/batchdownload.js): two at a time, maps already
// here skipped, failures counted, a full Local stops it, Save .osz keeps
// nothing. fetchOsz is a stub the tests answer by hand.
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

global.window = {};
const dom = H.createDom();
global.document = dom.document;
const box = H.makeElement("div");
box.querySelector = () => null;
dom.byId.set("statuslines", box);
global.syncStatusBox = () => {};
global.backgroundVideoEnabled = () => false;
const notices = [];
window.webosuMenu = { notify: (t) => notices.push(t) };
let kept = {}, limit = 100;
const gets = [];
window.oszCache = {
  limitBytes: () => limit,
  has: (sid) => kept[sid] || null,
  get: (sid, o) => { gets.push([sid, o]); return Promise.resolve(kept[sid] ? { size: 1 } : null); },
};
let calls = [];
global.fetchOsz = (b, video, deliver) => { calls.push({ b, deliver }); };
const saves = [];
const append = dom.body.appendChild.bind(dom.body);
dom.body.appendChild = (c) => { if (c.download) saves.push(c.download); return append(c); };
URL.createObjectURL = () => "blob:x";
URL.revokeObjectURL = () => {};
eval(fs.readFileSync(global.ROOT + "/scripts/batchdownload.js", "utf8"));
const B = window.batchDownload;
const tick = () => new Promise((r) => setTimeout(r, 0));
// the download comes (and is kept, unless ok === false) or fails
async function answer(i, ok = true) {
  const c = calls[i];
  if (ok === "fail") { c.b.onDownloadFailed(new Error("x")); await tick(); return; }
  if (!c.b.noCache) {
    c.b.cached = Promise.resolve(ok);
    if (ok) kept[c.b.sid] = { size: 1 };
  }
  c.deliver({ size: 1 });
  await tick();
}
const lineText = () => (box.children[0] && box.children[0].children[0] ? box.children[0].children[0].textContent : null);
function reset() { kept = {}; calls = []; notices.length = 0; gets.length = 0; saves.length = 0; limit = 100; }

test("batch: two at a time, those already in Local skipped, one notice at the end", async () => {
  reset();
  kept["2"] = { size: 1 };
  const done = [];
  B.onDone((sid, how) => done.push(sid + ":" + how));
  const card = H.makeElement("div");
  H.eq(B.add([{ sid: 1, card, setdata: { title: "One" } }, { sid: "2" }, { sid: 3 }, { sid: 4 }, { sid: "bad" }, { sid: 1 }], "keep"), 3, "queued");
  H.eq(calls.length, 2, "two at once");
  H.assert(B.busy(), "busy");
  H.eq(calls[0].b.classList, card.classList, "the card shows the progress");
  H.eq(calls[0].b.setdata.title, "One");
  H.assert(calls[0].b.quiet && !calls[0].b.noCache, "quiet, and kept");
  H.eq(lineText(), "Downloading 1 of 4", "the line in the download box");
  await answer(0);
  H.eq(calls.length, 3, "the next starts");
  await answer(1, "fail");
  await answer(2);
  H.assert(!B.busy(), "finished");
  H.eq(box.children.length, 0, "the line goes");
  H.deepEq(notices, ["Downloaded 2 to Local, 1 was already there, 1 failed."]);
  H.deepEq(done, ["1:keep", "4:keep"]);
});

test("batch: when Local lets go of a map this batch kept, it is full: stop", async () => {
  reset();
  B.add([{ sid: 11 }, { sid: 12 }, { sid: 13 }, { sid: 14 }], "keep");
  await answer(0);
  delete kept["11"]; // the next one pushed it out
  await answer(1);
  H.eq(calls.length, 3, "the third had started");
  await answer(2);
  H.eq(calls.length, 3, "no fourth");
  H.assert(!B.busy());
  H.deepEq(notices, ["Downloaded 3 to Local. Local is full: stopped. A larger limit is in Settings, under Beatmaps."]);
});

test("batch: Stop lets the running ones end and starts no more", async () => {
  reset();
  B.add([{ sid: 21 }, { sid: 22 }, { sid: 23 }], "keep");
  B.stop();
  H.assert(B.busy(), "two still running");
  await answer(0);
  await answer(1);
  H.eq(calls.length, 2);
  H.deepEq(notices, ["Downloaded 2 to Local. Stopped."]);
});

test("batch: Save .osz saves files, keeps nothing, and a kept copy is not counted as played", async () => {
  reset();
  kept["31"] = { size: 1 };
  B.add([{ sid: 31, setdata: { artist: "A", title: "T/1" } }, { sid: 32, setdata: { artist: "B", title: "U" } }], "save");
  await tick();
  H.deepEq(gets, [["31", { keepTime: true }]], "read without touching its time");
  H.eq(calls.length, 1, "only the one not here is fetched");
  H.assert(calls[0].b.noCache, "not kept");
  await answer(0);
  H.deepEq(saves, ["31 A - T_1.osz", "32 B - U.osz"]);
  H.deepEq(notices, ["Saved 2 .osz."]);
});

test("batch: Save .osz downloads a trimmed kept copy again, whole", async () => {
  reset();
  kept["33"] = { size: 1, stripped: true };
  B.add([{ sid: 33, setdata: { artist: "C", title: "V" } }], "save");
  await tick();
  H.deepEq(gets, [], "the kept copy is not read");
  H.eq(calls.length, 1, "fetched");
  H.assert(calls[0].b.noCache, "and not kept");
  await answer(0);
  H.deepEq(saves, ["33 C - V.osz"]);
});

test("batch: with the cache off, nothing goes into Local", () => {
  reset();
  limit = 0;
  H.eq(B.add([{ sid: 41 }], "keep"), 0);
  H.eq(calls.length, 0);
  H.deepEq(notices, ["The beatmap cache is off. Turn it on in Settings, under Beatmaps."]);
});

test("batch: the summary's sentences", () => {
  const c = (o) => Object.assign({ total: 0, done: 0, already: 0, failed: 0 }, o);
  H.deepEq(B.summary({ keep: c({ total: 3, done: 3 }), save: c({}), stopped: false, full: false }), ["Downloaded 3 to Local."]);
  H.deepEq(B.summary({ keep: c({ total: 3, done: 0, already: 3 }), save: c({ total: 2, done: 1, failed: 1 }), stopped: true, full: false }),
    ["Downloaded 0 to Local, 3 were already there.", "Saved 1 .osz, 1 failed.", "Stopped."]);
});
