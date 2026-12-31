// Interface translation (scripts/i18n.js): dictionary coverage of every
// page and every literal UI string in the scripts, the variable-text
// rules, and the DOM swapping on a small fake DOM (no browser here).
"use strict";
const fs = require("fs");
const path = require("path");
const H = require("./helpers");

const SRC = fs.readFileSync(path.join(global.ROOT, "scripts/i18n.js"), "utf8");

// ---------- a tiny DOM: just what i18n.js touches ----------
class Node_ {
  constructor(type) { this.nodeType = type; this.parentNode = null; this.childNodes = []; }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
}
class Text_ extends Node_ { constructor(d) { super(3); this.data = d; } }
function matchCompound(el, comp) {
  const m = /^([a-z]*)((?:[#.][\w-]+)*)(?:\[([\w-]+)="([^"]*)"\])?$/i.exec(comp);
  if (!m) throw new Error("selector not supported by the fake DOM: " + comp);
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  for (const part of (m[2].match(/[#.][\w-]+/g) || [])) {
    if (part[0] === "#" && el.getAttribute("id") !== part.slice(1)) return false;
    if (part[0] === "." && !(el.getAttribute("class") || "").split(/\s+/).includes(part.slice(1))) return false;
  }
  if (m[3] && el.getAttribute(m[3]) !== m[4]) return false;
  return true;
}
function matchesOne(el, sel) {
  const parts = sel.trim().split(/\s+/);
  if (!matchCompound(el, parts[parts.length - 1])) return false;
  let i = parts.length - 2, cur = el.parentNode;
  while (i >= 0 && cur && cur.nodeType === 1) {
    if (matchCompound(cur, parts[i])) i--;
    cur = cur.parentNode;
  }
  return i < 0;
}
class Element_ extends Node_ {
  constructor(tag, attrs) {
    super(1);
    this.tagName = tag.toUpperCase();
    this.attrs = Object.assign({}, attrs || {});
    if (this.tagName === "INPUT") { this.type = this.attrs.type; this.value = this.attrs.value; }
  }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  getAttribute(k) { return this.hasAttribute(k) ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  matches(sel) { return sel.split(",").some((s) => matchesOne(this, s)); }
  closest(sel) { for (let e = this; e && e.nodeType === 1; e = e.parentNode) if (e.matches(sel)) return e; return null; }
}
function el(tag, attrs, ...kids) {
  const e = new Element_(tag, attrs);
  for (const k of kids) e.appendChild(typeof k === "string" ? new Text_(k) : k);
  return e;
}
function makeWalker(root, what, filter) {
  const out = [];
  (function visit(n) {
    for (const c of n.childNodes) {
      const ok = (c.nodeType === 1 && (what & 1)) || (c.nodeType === 3 && (what & 4));
      const verdict = ok ? filter.acceptNode(c) : 3;
      if (verdict === 1) out.push(c);
      if (verdict !== 2 && c.nodeType === 1) visit(c); // 2 = FILTER_REJECT: skip subtree
    }
  })(root);
  let i = 0;
  return { nextNode: () => (i < out.length ? out[i++] : null) };
}

// Boot the script in a fresh global environment
function boot({ lang, stored, href = "https://osu.test/", session = {} }) {
  const observers = [];
  const html = el("html", {});
  const store = {};
  if (stored) store.osugamesettings = JSON.stringify(stored);
  const win = {
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    sessionStorage: {
      getItem: (k) => (k in session ? session[k] : null),
      setItem: (k, v) => { session[k] = v; },
      removeItem: (k) => { delete session[k]; },
    },
    location: new URL(href),
    history: { state: null, replaceState(state, title, url) { win.location = new URL(url); } },
  };
  const doc = {
    documentElement: html,
    readyState: "complete",
    createTreeWalker: makeWalker,
    addEventListener() {},
  };
  class MO { constructor(cb) { this.cb = cb; this.on = false; observers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } }
  const fn = new Function("window", "document", "navigator", "MutationObserver", SRC);
  fn(win, doc, { languages: [lang], language: lang }, MO);
  const mutate = (records) => { for (const o of observers) if (o.on) o.cb(records); };
  return { i18n: win.i18n, html, doc, observers, mutate, win };
}

// ---------- coverage: every page string has a translation ----------
// Proper nouns, sample data and test pages stay as they are.
const KEEP = new Set([
  "WebOsu 3.0!", "SayoBot", "GitHub", "Pad2Tab", "bemuse sync", "M1", "M2", "oops",
  "Language / 语言",
  "R1gel", // a skin author's name
]);
const PAGES = fs.readdirSync(global.ROOT).filter((f) => f.endsWith(".html") &&
  !/^google|^gradetest/.test(f)); // gradetest.html: a static layout test page

function pageStrings(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style[\s\S]*?<\/style\s*>/gi, "");
  const out = [];
  const tagRe = /<[^>]+>/g;
  let last = 0, m;
  const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'");
  while ((m = tagRe.exec(html))) {
    out.push(html.slice(last, m.index));
    const tag = m[0];
    for (const a of ["placeholder", "title", "aria-label"]) {
      const am = new RegExp("\\s" + a + "=\"([^\"]*)\"").exec(tag);
      if (am) out.push(am[1]);
    }
    if (/^<input\b/i.test(tag) && /type="(button|submit)"/.test(tag)) {
      const vm = /\svalue="([^"]*)"/.exec(tag);
      if (vm) out.push(vm[1]);
    }
    last = m.index + m[0].length;
  }
  return out.map((s) => decode(s).replace(/\s+/g, " ").trim()).filter((s) => /[A-Za-z]/.test(s));
}

test("i18n: every string on every page has a Chinese translation", () => {
  const { i18n } = boot({ lang: "en-US" });
  const missing = [];
  for (const page of PAGES) {
    for (const s of pageStrings(fs.readFileSync(path.join(global.ROOT, page), "utf8"))) {
      if (KEEP.has(s)) continue;
      if (i18n.translateTo("zh", s) === null) missing.push(page + ": " + JSON.stringify(s));
    }
  }
  H.assert(!missing.length, "untranslated:\n  " + [...new Set(missing)].join("\n  "));
});

test("i18n: literal UI strings in the scripts are translated", () => {
  const { i18n } = boot({ lang: "en-US" });
  const files = fs.readdirSync(path.join(global.ROOT, "scripts")).filter((f) => f.endsWith(".js") && f !== "i18n.js")
    .map((f) => path.join("scripts", f))
    .concat(fs.readdirSync(path.join(global.ROOT, "scripts/overlay")).map((f) => path.join("scripts/overlay", f)))
    .concat(PAGES);
  // literal-only call sites (concatenated strings are covered by rules below)
  const sites = [
    /showErrorToast\(\s*"([^"]+)"\s*\)/g,
    /\.(?:innerText|textContent)\s*=\s*"([^"]*[A-Za-z][^"]*)"\s*;/g,
    /\.(?:innerText|textContent)\s*=\s*'([^']*[A-Za-z][^']*)'\s*;/g,
    /\.title\s*=\s*"([^"]+)"\s*;/g,
    /setAttribute\("aria-label",\s*"([^"]+)"\)/g,
    /Hint\s*=\s*(?:[\w.]+\s*\|\|\s*)?"([^"]+)"/g,
    /newdiv\([^,]+,\s*"[^"]*",\s*"([^"]+)"\)/g,
    /\bnotify\(\s*"([^"]+)"/g,                                  // scripts/contextmenu.js notices
  ];
  const IGNORE = new Set(["commit "]);
  const missing = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(global.ROOT, f), "utf8");
    for (const re of sites) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src))) {
        for (const s of m.slice(1)) {
          if (s === undefined || IGNORE.has(s) || i18n.translateTo("zh", s) !== null) continue;
          missing.push(f + ": " + JSON.stringify(s));
        }
      }
    }
  }
  // the cards' right-click menu (two words for an item that switches)
  const cards = fs.readFileSync(path.join(global.ROOT, "scripts/addbeatmaplist.js"), "utf8");
  const items = [...cards.matchAll(/\blabel: (?:\w+ \? "([^"]+)" : )?"([^"]+)"/g)].flatMap((m) => m.slice(1)).filter(Boolean);
  H.assert(items.length >= 10, "menu items found: " + items.length);
  for (const s of items) if (i18n.translateTo("zh", s) === null) missing.push("addbeatmaplist.js: " + JSON.stringify(s));
  H.assert(!missing.length, "untranslated:\n  " + missing.join("\n  "));
  // strings with variable parts
  const cases = [
    ["mapped by Monstrata", "谱师：Monstrata"],
    ["Play Insane", "开始游玩 Insane"],
    ["Could not start this difficulty (empty track).", "无法开始这个难度（empty track）。"],
    ["The browser did not allow fullscreen (NotAllowedError: Permissions check failed).", "浏览器没有允许全屏（NotAllowedError: Permissions check failed）。"],
    ["This map's video (.avi) can't play in browsers. Only mp4/webm/ogv/mov work.",
      "这张谱面的视频（.avi）无法在浏览器中播放，只支持 mp4/webm/ogv/mov。"],
    ["This download has no playable audio (missing file). Try re-downloading the map.",
      "下载的文件中没有可播放的音频（missing file）。请尝试重新下载谱面。"],
    ["3 favourited map(s) could not be loaded (deleted or network error).", "有 3 张收藏的谱面无法加载（已删除或网络错误）。"],
    ["4 Dec 14:05", "12月4日 14:05"],
    ["Copied set ID 1510388.", "已复制谱面集 ID 1510388。"],
    ["3 selected", "已选 3 张"],
    ["Downloading 2 of 5", "正在下载 2/5"],
    ["Downloading 2 of 5, Saving 0 of 3, 1 failed", "正在下载 2/5，正在保存 0/3，失败 1 张"],
    ["Saving 1 of 2", "正在保存 1/2"],
    ["Downloaded 3 to Local.", "已下载 3 张到本地。"],
    ["Downloaded 3 to Local, 2 were already there, 1 failed.", "已下载 3 张到本地，2 张本来就在，1 张失败。"],
    ["Downloaded 0 to Local, 4 were already there.", "已下载 0 张到本地，4 张本来就在。"],
    ["Saved 5 .osz, 1 failed.", "已保存 5 个 .osz，1 个失败。"],
    ["12 beatmaps from imported data are not downloaded yet.", "导入的数据里还有 12 张谱面没有下载。"],
    ["1 beatmap from imported data is not downloaded yet.", "导入的数据里还有 1 张谱面没有下载。"],
    ["Favourites: 5 added.", "收藏新增 5 张。"],
    ["History: 1 play added.", "历史记录新增 1 次游玩。"],
    ["Local: 12 beatmaps to download again.", "本地有 12 张谱面待重新下载。"],
  ];
  for (const [en, zh] of cases) H.eq(i18n.translateTo("zh", en), zh, en);
  // the beatmap statuses stay osu!'s words
  for (const s of ["RANKED", "LOVED", "Qualified", "Graveyard", "Pending"]) H.eq(i18n.translateTo("zh", s), null, s);
  // English mode and untranslatable text pass through
  H.eq(i18n.translateTo("en", "Retry"), null, "English is the source");
  H.eq(i18n.translateTo("zh", "123456"), null, "numbers untouched");
  H.eq(i18n.translateTo("zh", "Some song title"), null, "unknown text untouched");
  H.eq(i18n.translateTo("zh", "  \n Retry \n "), "重试", "whitespace-insensitive");
});

test("i18n: language follows the setting, else the browser", () => {
  H.eq(boot({ lang: "zh-CN" }).i18n.lang, "zh", "Chinese browser: Chinese");
  H.eq(boot({ lang: "zh-TW" }).i18n.lang, "zh", "any zh-* locale");
  H.eq(boot({ lang: "en-US" }).i18n.lang, "en", "English browser: English");
  H.eq(boot({ lang: "en-US", stored: { language: "zh" } }).i18n.lang, "zh", "explicit Chinese wins");
  H.eq(boot({ lang: "zh-CN", stored: { language: "en" } }).i18n.lang, "en", "explicit English wins");
  H.eq(boot({ lang: "zh-CN", stored: { language: "auto" } }).i18n.lang, "zh", "auto");
  const en = boot({ lang: "en-US" });
  H.eq(en.observers.length, 0, "English: nothing observed");
});

test("i18n: pages, inserted nodes and attributes swap; user content is skipped; switching back restores", () => {
  const { i18n, html, mutate, observers } = boot({ lang: "zh-CN" });
  H.eq(html.lang, "zh-CN", "<html lang> marked");
  H.eq(observers.length, 1, "observer started");
  // content inserted later (e.g. the fetched navbar, a beatmap box)
  const nav = el("nav", {},
    el("a", {}, "Home"),
    el("input", { type: "text", placeholder: "Beatmap name or Set ID" }));
  const box = el("div", { class: "beatmapbox" },
    el("div", { class: "beatmaptitle" }, "Retry"),            // a song called "Retry"
    el("div", { class: "beatmapcreator" }, "mapped by Home"),
    el("div", { class: "beatmapapproved" }, "RANKED"));
  const btn = el("input", { type: "button", value: "Restore to default settings" });
  const sel = el("select", { translate: "no" }, el("option", {}, "English"));
  const footer = el("p", {}, "\n    The beatmap source (", el("a", {}, "SayoBot"), " by default) may be having\n    problems. Choose another source in Settings, under Beatmaps, or try again later.");
  html.appendChild(nav); html.appendChild(box); html.appendChild(btn); html.appendChild(sel); html.appendChild(footer);
  mutate([{ type: "childList", addedNodes: [nav, box, btn, sel, footer] }]);
  const text = (e) => e.childNodes.map((c) => (c.nodeType === 3 ? c.data : text(c))).join("");
  H.eq(text(nav.childNodes[0]), "首页", "nav link");
  H.eq(nav.childNodes[1].getAttribute("placeholder"), "谱面名称或谱面集 ID", "placeholder");
  H.eq(text(box.childNodes[0]), "Retry", "song title left alone");
  H.eq(text(box.childNodes[1]), "谱师：Home", "mapper line, name kept");
  H.eq(text(box.childNodes[2]), "RANKED", "status badge, osu!'s word");
  H.eq(btn.value, "恢复默认设置", "button label");
  H.eq(text(sel), "English", "translate=no subtree untouched");
  H.eq(text(footer), "可能是谱面来源（默认 SayoBot）出了问题。可以在设置的「谱面」中换一个来源，或稍后再试。", "inline fragments");
  // a script replaces a text node later
  const toast = el("div", {});
  toast.appendChild(new Text_("Beatmap download failed. Please retry later."));
  html.appendChild(toast);
  mutate([{ type: "childList", addedNodes: [toast] }]);
  H.eq(text(toast), "谱面下载失败，请稍后重试。", "toast");
  // an attribute set by script after insertion
  box.setAttribute("title", "This beatmap has a background video");
  mutate([{ type: "attributes", target: box, attributeName: "title" }]);
  H.eq(box.getAttribute("title"), "这张谱面带有背景视频", "late attribute");
  // back to English: every source restored, observer off
  i18n.setLanguage("en");
  H.eq(html.lang, "en", "<html lang> back");
  H.eq(text(nav.childNodes[0]), "Home", "restored text");
  H.eq(nav.childNodes[1].getAttribute("placeholder"), "Beatmap name or Set ID", "restored placeholder");
  H.eq(text(box.childNodes[1]), "mapped by Home", "restored rule text");
  H.eq(btn.value, "Restore to default settings", "restored button");
  H.eq(box.getAttribute("title"), "This beatmap has a background video", "restored attribute");
  H.assert(footer.childNodes[0].data.indexOf("\n    The beatmap source") === 0, "restored with original spacing");
  H.eq(observers[0].on, false, "observer stopped");
  // and Chinese again
  i18n.setLanguage("zh");
  H.eq(text(nav.childNodes[0]), "首页", "re-translated");
  H.eq(i18n.t("Quit"), "退出", "t() for script use");
});

test("i18n: a link's ?lang= holds for the visit, until the setting is changed", () => {
  const session = {}, zh = { lang: "zh-CN", stored: { language: "zh" }, session };
  H.eq(boot({ ...zh, href: "https://osu.test/?lang=xx" }).i18n.lang, "zh", "an unknown one is ignored");
  const first = boot({ ...zh, href: "https://osu.test/?lang=en&q=a" });
  H.eq(first.i18n.lang, "en", "the link goes before the setting");
  const next = boot({ ...zh, href: "https://osu.test/latest.html" });
  H.eq(next.i18n.lang, "en", "and holds on the next page");
  first.i18n.setLanguage("zh");
  H.eq(first.i18n.lang, "zh", "the setting takes over");
  H.eq(first.win.location.href, "https://osu.test/?q=a", "and the address no longer asks");
  H.eq(boot({ ...zh, href: "https://osu.test/latest.html" }).i18n.lang, "zh", "nor the visit");
});

test("i18n: the views of index.html and the search filters are translated", () => {
  const { i18n } = boot({ lang: "en-US" });
  const views = fs.readFileSync(path.join(global.ROOT, "scripts/views.js"), "utf8");
  const search = fs.readFileSync(path.join(global.ROOT, "scripts/sayosearch.js"), "utf8");
  const found = new Set();
  const grab = (src, re) => { for (const m of src.matchAll(re)) for (const g of m.slice(1)) if (g && /[A-Za-z]/.test(g)) found.add(g); };
  grab(views, /make\([^,()]+,\s*"[^"]*",\s*"([^"]+)"\)/g);                 // make(tag, cls, "text")
  grab(views, /emptyState\("([^"]+)"(?:,\s*"([^"]*)")?/g);                 // emptyState("title", "text")
  grab(views, /\btext: "([^"]+)"/g);                                       // links in empty states
  grab(views, /\btitle: "([^"]+)"/g);                                      // view titles
  grab(views, /section\("([^"]+)"/g);                                      // home sections
  grab(views, />([A-Za-z][^<>"]*?)</g);                                     // text in the HTML strings
  grab(views, /placeholder="([^"]+)"/g);
  grab(views, /aria-label="([^"]+)"/g);
  grab(views, /setAttribute\("aria-label", "([^"]+)"\)/g);
  grab(views, /\.title = "([^"]+)"/g);                                     // tooltips
  grab(views, /label: "([^"]+)"/g);                                        // Local's and History's orders
  // the statuses keep osu!'s words (translate="no"); AR, OD... are KEEP,
  // and so are pp and FC (History)
  const statuses = search.slice(search.indexOf("var STATUSES"), search.indexOf("var GENRES"));
  grab(search.replace(statuses, ""), /label: "([^"]+)"/g);
  const missing = [...found].filter((s) => !KEEP.has(s) && !["AR", "OD", "CS", "HP", "BPM", "pp", "FC", "WebOsu 3.0!", "–"].includes(s) &&
    i18n.translateTo("zh", s) === null);
  H.assert(found.size > 60, "strings found: " + found.size);
  H.assert(!missing.length, "untranslated:\n  " + missing.join("\n  "));
  // made at run time
  for (const s of ["3 beatmaps, 120 MB", "1 beatmap, 4.2 MB",
    "Kept in this browser, up to 256 MB (Settings, Beatmaps). When space runs out, those played longest ago are deleted first.",
    "Sorted among the 3000 newest matches. A keyword or filters narrow it down.",
    "The beatmap cache is off. Turn it on in Settings, under Beatmaps.",
    "3 selected, 45 MB", "Deleted 3 beatmaps.", "Deleted 1 beatmap.", "12 plays", "1 play", "40 of 340 plays",
    "mapped by Someone", "Retry count:", "Song progress:", "Accuracy:", "Could not copy.", "Seeked: not saved to History"]) {
    H.assert(i18n.translateTo("zh", s) !== null, "untranslated: " + s);
  }
  H.eq(i18n.translateTo("zh", "Local Beatmaps - WebOsu 3.0!"), "本地谱面 - WebOsu 3.0!", "tab title");
});
