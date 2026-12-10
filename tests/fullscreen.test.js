// scripts/fullscreen.js: the navbar's Fullscreen button enters fullscreen,
// and a second click leaves it; its label follows. In the browser's own
// fullscreen (F11), which no script can leave, it says so.
"use strict";
const fs = require("fs");
const H = require("./helpers");

class Element {}
function load() {
  const handlers = {}, winHandlers = {}, mqHandlers = [], calls = [], notices = [];
  const button = {
    textContent: "Fullscreen", attrs: {}, dataset: {},
    setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
  };
  const target = Object.assign(new Element(), { closest: (sel) => (sel === ".fullscreen-button" ? button : null) });
  const doc = {
    fullscreenElement: null,
    documentElement: { requestFullscreen() { calls.push("enter"); return Promise.resolve(); } },
    exitFullscreen() { calls.push("exit"); return Promise.resolve(); },
    querySelectorAll: (sel) => (sel === ".fullscreen-button" ? [button] : []),
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  const mq = { media: "(display-mode: fullscreen)", matches: false, addEventListener: (t, fn) => mqHandlers.push(fn) };
  const win = {
    innerWidth: 1152, innerHeight: 650,
    matchMedia: () => mq,
    addEventListener: (type, fn) => { winHandlers[type] = fn; },
    webosuMenu: { notify: (text) => notices.push(text) },
  };
  const screen = { width: 1152, height: 768 };
  new Function("document", "window", "screen", "Element", "console", fs.readFileSync(global.ROOT + "/scripts/fullscreen.js", "utf8"))(doc, win, screen, Element, console);
  return { handlers, winHandlers, mqHandlers, calls, notices, button, target, doc, mq };
}

test("fullscreen: the button enters fullscreen, again leaves it, the label follows", async () => {
  const { handlers, calls, button, target, doc } = load();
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

test("fullscreen: in the browser's own fullscreen (F11) the button says how to leave it", () => {
  const { handlers, mqHandlers, calls, notices, button, target, mq } = load();
  mq.matches = true; // F11: display-mode fullscreen, no fullscreen element
  mqHandlers.forEach((fn) => fn());
  H.eq(button.textContent, "Exit fullscreen", "label in F11 fullscreen");
  H.eq(button.attrs["aria-pressed"], "true");
  H.eq(button.attrs.title, "Press F11 to leave fullscreen");
  handlers.click({ target });
  H.deepEq(calls, [], "no page fullscreen asked for over it");
  H.eq(notices.length, 1, "told how to leave it");
  H.assert(/F11/.test(notices[0]), notices[0]);
  mq.matches = false; // F11 again
  mqHandlers.forEach((fn) => fn());
  H.eq(button.textContent, "Fullscreen", "label back");
  H.assert(!("title" in button.attrs), "hint gone");
});
