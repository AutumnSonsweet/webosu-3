// Static test: inline <script> blocks in every page must parse.
// (A duplicated `let` in genres.html once shipped exactly this way.)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

// index.html (the site's views) and the old pages, which forward to it
const PAGES = [
  "index.html", "favourites.html", "search.html", "latest.html",
  "popular.html", "genres.html", "history.html", "faq.html",
  // settings.html intentionally absent: it carries no inline scripts
  // (all logic lives in scripts/settings.js).
];

function inlineScripts(html) {
  const out = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    // Linked data is JSON, not executable JavaScript. Validate both formats.
    if (/^<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["']/i.test(m[0])) {
      JSON.parse(m[1]);
    } else if (m[1].trim()) out.push(m[1]);
  }
  return out;
}

test("html-inline: every page has parseable inline scripts", () => {
  const failures = [];
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(global.ROOT, page), "utf8");
    const blocks = inlineScripts(html);
    if (!blocks.length) throw new Error(page + ": no inline scripts found (regex broken?)");
    blocks.forEach((code, i) => {
      const tmp = path.join(os.tmpdir(), `inline-${process.pid}-${i}.js`);
      fs.writeFileSync(tmp, code);
      try {
        execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" });
      } catch (e) {
        failures.push(`${page} block #${i}: ${(e.stderr || e.message || "").toString().split("\n")[0]}`);
      } finally {
        try { fs.unlinkSync(tmp); } catch (_) {}
      }
    });
  }
  if (failures.length) throw new Error("inline syntax failures:\n" + failures.join("\n"));
});

test("html-inline: list pages load config before addbeatmaplist", () => {
  // favourites.html once missed scripts/config.js, so every box threw on
  // getCoverUrl/getInfoUrlV2 and the tab rendered empty.
  for (const page of ["index.html"]) {
    const html = fs.readFileSync(path.join(global.ROOT, page), "utf8");
    const tags = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
    const ci = tags.indexOf("scripts/config.js");
    const ai = tags.indexOf("scripts/addbeatmaplist.js");
    if (ai !== -1 && !(ci !== -1 && ci < ai)) {
      throw new Error(`${page}: scripts/config.js must load before scripts/addbeatmaplist.js`);
    }
  }
});

test("html-inline: the old pages forward to their view of index.html", () => {
  const VIEWS = { "latest.html": "#latest", "popular.html": "#popular", "genres.html": "#search",
    "search.html": "#search", "favourites.html": "#favourites", "history.html": "#history", "faq.html": "#faq" };
  for (const [page, hash] of Object.entries(VIEWS)) {
    const html = fs.readFileSync(path.join(global.ROOT, page), "utf8");
    const code = inlineScripts(html).join("\n");
    let to = null;
    const location = { search: page === "search.html" ? "?q=blue%20zenith" : "", replace(u) { to = u; } };
    new Function("location", "URLSearchParams", code)(location, URLSearchParams);
    const want = "index.html" + hash + (page === "search.html" ? "?q=blue%20zenith" : "");
    if (to !== want) throw new Error(page + ": forwards to " + to + ", expected " + want);
    if (!html.includes('href="index.html' + hash + '"')) throw new Error(page + ": no link for when scripts are off");
  }
});

test("html-inline: index.html loads localforage before the beatmap cache", () => {
  // oszcache.js reads its index as it loads, so the Local badges are there
  // with the first cards (they went missing when localforage came later)
  const html = fs.readFileSync(path.join(global.ROOT, "index.html"), "utf8");
  const tags = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
  const lf = tags.indexOf("scripts/lib/localforage.min.js"), oc = tags.indexOf("scripts/oszcache.js");
  if (!(lf !== -1 && oc !== -1 && lf < oc)) throw new Error("localforage at " + lf + ", oszcache at " + oc);
  for (const s of ["scripts/sayosearch.js", "scripts/views.js", "scripts/contextmenu.js"]) {
    if (tags.indexOf(s) === -1) throw new Error("index.html does not load " + s);
  }
  if (!html.includes('<div id="views">')) throw new Error("index.html has no #views");
});
