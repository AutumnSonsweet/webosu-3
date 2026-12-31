// Local leaderboards (scripts/leaderboard.js): a difficulty's plays from
// History, best first, its best grade in the difficulty list opening its
// top plays, and the place a new play takes on the results screen.
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

global.window = {};
const dom = H.createDom();
global.document = dom.document;
eval(fs.readFileSync(global.ROOT + "/scripts/leaderboard.js", "utf8"));
const LB = window.webosuLeaderboard;

const play = (o) => Object.assign({ sid: 10, bid: 100, version: "Hard", mods: "", v: 2, grade: "A", score: "1000", acc: "90.00%", combo: "50", time: 1 }, o);

test("local ranking: a difficulty's plays by pp, then score; Autoplay and fails left out", () => {
  const a = play({ pp: 50, score: "900", time: 3 });
  const b = play({ pp: 80, score: "800", time: 2 });
  const c = play({ pp: 50, score: "950", time: 4 });
  const old = play({ score: "999999", time: 0 }); // saved before pp was kept
  const tie = play({ pp: 50, score: "950", time: 5 });
  const auto = play({ pp: 200, mods: "HD+AT" });
  const fail = play({ pp: 300, grade: "F" });
  const other = play({ bid: 101, pp: 400 });
  const r = LB.ranking([a, b, c, old, tie, auto, fail, other], { bid: 100, sid: 10, version: "Hard" });
  H.deepEq(r, [b, c, tie, a, old], "pp first, then score, the earlier of equals first");
  H.deepEq(LB.rankOf([a, b, c], c), { rank: 2, of: 3 });
  H.eq(LB.rankOf([auto], auto), null, "Autoplay doesn't rank");
});

test("local ranking: maps without beatmap IDs match by set and difficulty name", () => {
  const p = play({ bid: 0, sid: -1, version: "Insane", pp: 10 });
  const q = play({ bid: undefined, sid: -1, version: "Normal", pp: 10 });
  H.deepEq(LB.ranking([p, q], { bid: 0, sid: -1, version: "Insane" }), [p]);
  H.deepEq(LB.ranking([play({ bid: 5 })], { bid: 6, sid: 10, version: "Hard" }), [], "both with IDs: by ID");
  H.deepEq(LB.ranking(null, { bid: 1 }), [], "no history");
});

function list(diffs, sid) {
  const box = H.makeElement("div");
  const card = { sid };
  for (const d of diffs) {
    const item = H.makeElement("div");
    item.classList.add("difficulty-item");
    item.data = d;
    item.box = card;
    box.appendChild(item);
  }
  return box;
}

test("local ranking: each difficulty played shows its best grade, which opens its top plays", () => {
  const history = [
    play({ grade: "S", pp: 120, mods: "HD+DT", fc: true }),
    play({ grade: "B", pp: 30 }),
    ...Array.from({ length: 11 }, (_, i) => play({ pp: i, grade: "C" })),
    play({ bid: 0, sid: 10, version: "Insane", grade: "A", pp: 1 }),
  ];
  const box = list([{ bid: 100, version: "Hard" }, { bid: 102, version: "Easy" }, { bid: 103, version: "Insane" }], 10);
  LB.decorate(box, history);
  const [hard, easy, insane] = box.children;
  const btn = hard.children.find((c) => /\blocal-best\b/.test(c.className));
  H.eq(btn.textContent, "S", "the best play's grade");
  H.assert(/\bgrade-S\b/.test(btn.className) && hard.classList.contains("ranked"), "in its colour, the row marked");
  H.eq(btn.title, "Local ranking, 13 plays");
  H.eq(easy.children.length, 0, "a difficulty not played: nothing");
  H.eq(insane.children[0].textContent, "A", "matched by name when a play has no ID");
  let stopped = 0;
  btn.onclick({ stopPropagation() { stopped++; } });
  H.eq(stopped, 1, "a click on the grade doesn't start the map");
  const panel = box.children[1];
  H.assert(panel.className === "local-ranking", "the ranking opens under the row");
  H.eq(btn.getAttribute("aria-expanded"), "true");
  const rows = panel.children.filter((c) => c.className === "lr-play");
  H.eq(rows.length, 10, "the top ten");
  const first = rows[0];
  H.eq(first.children[0].textContent, "#1");
  H.eq(first.children[1].textContent, "S");
  const line = first.children[2].children.map((c) => c.textContent);
  H.deepEq(line, ["1,000", "50x FC", "90.00%", "120pp"], "score, combo, accuracy and pp");
  const mods = first.children[3].children.filter((c) => c.className === "lr-mod").map((c) => c.textContent);
  H.deepEq(mods, ["HD", "DT"], "and its mods");
  H.eq(panel.children[panel.children.length - 1].textContent, "3 more in History");
  btn.onclick({ stopPropagation() {} });
  H.eq(box.children.length, 3, "a second click closes it");
  let keyStopped = 0;
  btn.onkeydown({ key: "Enter", stopPropagation() { keyStopped++; } });
  H.eq(keyStopped, 1, "Enter on the grade isn't Enter on the row");
  const none = list([{ bid: 100, version: "Hard" }], 10);
  LB.decorate(none, []);
  H.eq(none.children[0].children.length, 0, "no history: no grades");
});
