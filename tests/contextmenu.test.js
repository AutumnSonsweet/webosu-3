// scripts/contextmenu.js: where a menu goes, and the notices (their Undo,
// and what waits for them). Opening menus on the page is checked in the
// browser (navprobe).
"use strict";
const fs = require("fs");
const H = require("./helpers");

function boot() {
  const timers = [];
  const listeners = {};
  const body = H.makeElement("body");
  const doc = {
    body,
    documentElement: { clientWidth: 1000 },
    createElement: (t) => H.makeElement(t),
    addEventListener: (type, fn) => { (listeners["d:" + type] = listeners["d:" + type] || []).push(fn); },
  };
  const win = {
    innerWidth: 1000, innerHeight: 700,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    addEventListener: (type, fn) => { (listeners["w:" + type] = listeners["w:" + type] || []).push(fn); },
  };
  class Element {}
  class Node {}
  new Function("window", "document", "Element", "Node", "performance", "console",
    fs.readFileSync(global.ROOT + "/scripts/contextmenu.js", "utf8"))(win, doc, Element, Node, { now: () => 0 }, console);
  // fires the latest timer (the notice's), as its time ending would
  const fire = () => { const t = timers.pop(); t.fn(); return t.ms; };
  return { menu: win.webosuMenu, body, listeners, fire, timers };
}

test("contextmenu: a menu opens right of and below the point, else where there is room", () => {
  const { menu } = boot();
  const at = (x, y) => menu._place(200, 150, x, y, 1000, 700);
  H.deepEq(at(100, 100), { left: 100, top: 100 }, "room: at the point");
  H.deepEq(at(900, 100), { left: 700, top: 100 }, "right edge: left of the point");
  H.deepEq(at(100, 650), { left: 100, top: 500 }, "bottom: above the point");
  H.deepEq(at(900, 650), { left: 700, top: 500 }, "corner: both");
  // no room either way (a phone): on screen, from the edge
  H.deepEq(menu._place(200, 600, 50, 400, 230, 640), { left: 26, top: 36 }, "kept on screen");
  H.deepEq(menu._place(300, 100, 10, 10, 230, 640), { left: 4, top: 10 }, "wider than the screen: from its left");
});

test("contextmenu: a notice with Undo; what waits for it happens when it goes", () => {
  const { menu, body, listeners, fire } = boot();
  const told = [];
  menu.notify("Record deleted.", { undo: () => told.push("undo"), done: () => told.push("done") });
  const el = body.children[0];
  H.eq(el.children[0].textContent, "Record deleted.", "the text");
  const undo = el.children[1];
  H.eq(undo.textContent, "Undo", "an Undo button");
  H.eq(fire(), 6000, "six seconds to undo");
  H.deepEq(told, ["done"], "time up: done");
  H.assert(el._removed, "and gone");

  // Undo: done never runs
  told.length = 0;
  menu.notify("Deleted from Local.", { undo: () => told.push("undo"), done: () => told.push("done") });
  const el2 = body.children[1];
  el2.children[1]._listeners.click[0]({});
  H.deepEq(told, ["undo"], "undone");
  H.assert(el2._removed, "gone at once");
  menu.settle();
  H.deepEq(told, ["undo"], "nothing waits any more");

  // the next notice, or leaving the page, settles the one before
  told.length = 0;
  menu.notify("A", { undo: () => {}, done: () => told.push("A") });
  menu.notify("B", { done: () => told.push("B") });
  H.deepEq(told, ["A"], "A done when B comes");
  H.eq(body.children[3].children.length, 1, "B has no Undo");
  H.eq(fire(), 2500, "a plain notice is short");
  H.deepEq(told, ["A", "B"]);
  menu.notify("C", { undo: () => {}, done: () => told.push("C") });
  listeners["w:pagehide"].forEach((f) => f());
  H.deepEq(told, ["A", "B", "C"], "page gone: C done");
});
