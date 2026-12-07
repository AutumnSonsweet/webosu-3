// A difficulty picked while the game still loads (scripts/addbeatmaplist.js
// waitForGame): the loading lines show while it waits, it starts once the
// game is ready, the last pick wins, and one whose list closed does not.
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

const listeners = {};
global.window = {
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
  removeEventListener(t, f) { listeners[t] = (listeners[t] || []).filter((g) => g !== f); },
};
const fire = (t) => (listeners[t] || []).slice().forEach((f) => f());
const dom = H.createDom();
global.document = dom.document;
const box = H.makeElement("div");
dom.byId.set("statuslines", box);
const sideways = [];
window.webosuSideways = { begin: () => sideways.push("begin"), cancel: () => sideways.push("cancel") };
eval(fs.readFileSync(global.ROOT + "/scripts/addbeatmaplist.js", "utf8"));

function pick(name) {
  const el = H.makeElement("div");
  el.started = [];
  el.activate = (fromWait) => el.started.push(fromWait);
  el.name = name;
  return el;
}

test("pick while loading: waits with the loading lines shown, then starts", () => {
  const a = pick("a");
  waitForGame(a);
  H.assert(box.classList.contains("waiting"), "the loading lines show");
  H.assert(a.classList.contains("downloading"));
  H.deepEq(sideways, ["begin"], "fullscreen asked at the tap");
  H.deepEq(a.started, [], "not yet");
  fire("webosu-ready");
  H.deepEq(a.started, [true], "started once ready, from the wait");
  H.assert(!box.classList.contains("waiting") && !a.classList.contains("downloading"), "lines hidden again");
  H.eq((listeners["webosu-ready"] || []).length, 0, "listens no more");
});

test("pick while loading: the last pick wins; a closed list starts nothing", () => {
  sideways.length = 0;
  const a = pick("a"), b = pick("b");
  waitForGame(a);
  waitForGame(b);
  H.assert(!a.classList.contains("downloading") && b.classList.contains("downloading"), "only the last shows waiting");
  H.eq((listeners["webosu-ready"] || []).length, 1, "one wait");
  fire("webosu-ready");
  H.deepEq([a.started, b.started], [[], [true]]);
  const c = pick("c");
  waitForGame(c);
  c._removed = true; // the list closed
  sideways.length = 0;
  fire("webosu-ready");
  H.deepEq(c.started, [], "not started");
  H.deepEq(sideways, ["cancel"], "fullscreen let go");
});
