// scripts/localoffset.js: a difficulty's own offset, moved with + and -
// during play and kept in localStorage.
"use strict";
const H = require("./helpers");

const L = H.loadModule("scripts/localoffset.js");

function memoryStorage() {
  const s = {};
  return {
    getItem: (k) => (k in s ? s[k] : null),
    setItem: (k, v) => { s[k] = String(v); },
    raw: s,
  };
}

test("local offset: a difficulty by its beatmap id, else its names", () => {
  H.eq(L.offsetKey({ BeatmapID: "123", Title: "x" }), "b123", "the id");
  H.eq(L.offsetKey({ BeatmapID: 0, Artist: "A", Title: "T", Creator: "C", Version: "Hard" }), "m|A|T|C|Hard", "no id: the names");
  H.eq(L.offsetKey(undefined), "m||||", "nothing known");
});

test("local offset: kept per difficulty, 0 forgotten, within 300 ms", () => {
  const st = memoryStorage();
  H.eq(L.localOffset("b1", st), 0, "none yet");
  H.eq(L.setLocalOffset("b1", 15, st), 15, "kept");
  L.setLocalOffset("b2", -7.4, st);
  H.eq([L.localOffset("b1", st), L.localOffset("b2", st)].join(), "15,-7", "each its own, whole ms");
  H.eq(L.setLocalOffset("b1", 0, st), 0, "back to 0");
  H.deepEq(JSON.parse(st.raw.localoffsets), { b2: -7 }, "forgotten at 0");
  H.eq(L.setLocalOffset("b3", 900, st), 300, "at most 300 ms");
  st.raw.localoffsets = "{oops";
  H.eq(L.localOffset("b2", st), 0, "a broken store: nothing");
  H.eq(L.localOffset("b2", undefined), 0, "no storage: nothing");
  H.eq(L.setLocalOffset("b2", 5, undefined), 5, "and not kept, without failing");
});

test("local offset: + and - move it 5 ms, 1 with Alt; Ctrl leaves them to the browser's zoom", () => {
  H.eq(L.offsetStep({ code: "Equal", key: "=" }), 5, "the = key, + unshifted");
  H.eq(L.offsetStep({ code: "NumpadAdd", key: "+" }), 5, "the keypad's +");
  H.eq(L.offsetStep({ code: "Minus", key: "-", altKey: true }), -1, "Alt: 1 ms");
  H.eq(L.offsetStep({ code: "NumpadSubtract", key: "-" }), -5, "the keypad's -");
  H.eq(L.offsetStep({ code: "Equal", key: "=", ctrlKey: true }), 0, "Ctrl: zoom");
  H.eq(L.offsetStep({ code: "KeyX", key: "x" }), 0, "other keys");
  H.eq([L.offsetText(5), L.offsetText(-12), L.offsetText(0)].join(), "+5 ms,-12 ms,0 ms", "as shown");
});
