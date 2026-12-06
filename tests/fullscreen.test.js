// scripts/fullscreen.js: the navbar's Fullscreen button enters fullscreen,
// and a second click leaves it; its label follows.
"use strict";
const fs = require("fs");
const H = require("./helpers");

test("fullscreen: the button enters fullscreen, again leaves it, the label follows", async () => {
  const handlers = {};
  const calls = [];
  const button = { textContent: "Fullscreen", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  class Element {}
  const target = Object.assign(new Element(), { closest: (sel) => (sel === ".fullscreen-button" ? button : null) });
  const doc = {
    fullscreenElement: null,
    documentElement: { requestFullscreen() { calls.push("enter"); return Promise.resolve(); } },
    exitFullscreen() { calls.push("exit"); return Promise.resolve(); },
    querySelectorAll: (sel) => (sel === ".fullscreen-button" ? [button] : []),
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  new Function("document", "Element", "console", fs.readFileSync(global.ROOT + "/scripts/fullscreen.js", "utf8"))(doc, Element, console);
  H.eq(button.textContent, "Fullscreen", "label at load");
  H.eq(button.attrs["aria-pressed"], "false");

  handlers.click({ target });
  H.deepEq(calls, ["enter"], "first click enters");
  doc.fullscreenElement = doc.documentElement;
  handlers.fullscreenchange();
  H.eq(button.textContent, "Exit fullscreen", "label while fullscreen");
  H.eq(button.attrs["aria-pressed"], "true");

  handlers.click({ target });
  H.deepEq(calls, ["enter", "exit"], "second click leaves");
  doc.fullscreenElement = null;
  handlers.fullscreenchange(); // also after Esc
  H.eq(button.textContent, "Fullscreen", "label back");

  // a click elsewhere does nothing; a refused request is only logged
  handlers.click({ target: Object.assign(new Element(), { closest: () => null }) });
  H.deepEq(calls, ["enter", "exit"], "other clicks ignored");
  doc.documentElement.requestFullscreen = () => Promise.reject(new Error("not granted"));
  const warned = [];
  const orig = console.warn;
  console.warn = (...a) => warned.push(a.join(" "));
  try {
    handlers.click({ target });
    await new Promise((r) => setTimeout(r, 0));
  } finally { console.warn = orig; }
  H.assert(warned.length === 1 && /not granted/.test(warned[0]), "refusal logged: " + warned);
});
