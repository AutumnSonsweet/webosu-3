// Tests: the service worker (sw.js) over an in-memory Cache Storage and a
// made-up site, and the manifest the deploy writes for it
// (.github/scripts/swmanifest.mjs).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createHash } = require("crypto");
const { pathToFileURL } = require("url");
const H = require("./helpers");

const SCOPE = "https://example.test/webosu-3/";
const hashOf = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);

// ---- Cache Storage, kept in memory ----
class FakeCache {
  constructor() { this.map = new Map(); }
  key(req) { return typeof req === "string" ? req : req.url; }
  async match(req, opts) {
    const url = this.key(req);
    if (opts && opts.ignoreSearch) {
      for (const [k, v] of this.map) if (k.split("?")[0] === url.split("?")[0]) return v.clone();
      return undefined;
    }
    const r = this.map.get(url);
    return r ? r.clone() : undefined;
  }
  async put(req, res) {
    const body = await res.arrayBuffer();
    this.map.set(this.key(req), new Response(body, { status: res.status, headers: res.headers }));
  }
  async delete(req) { return this.map.delete(this.key(req)); }
  async keys() { return [...this.map.keys()].map((url) => ({ url })); }
}
function fakeCaches() {
  const all = new Map();
  return {
    all,
    open: async (name) => { if (!all.has(name)) all.set(name, new FakeCache()); return all.get(name); },
  };
}

// ---- the site: path -> body, and the requests that reached it ----
function fakeNetwork() {
  const net = { files: new Map(), log: [], down: false };
  net.fetch = async (req) => {
    const url = new URL(typeof req === "string" ? req : req.url);
    const p = url.pathname.replace("/webosu-3/", "") || "index.html";
    net.log.push(p + url.search);
    if (net.down) throw new TypeError("Failed to fetch");
    const body = net.files.get(p);
    const res = body === undefined ? new Response("not found", { status: 404 }) : new Response(body, { status: 200, headers: { "Content-Type": "text/plain" } });
    Object.defineProperty(res, "type", { value: "basic" });
    return res;
  };
  return net;
}
// a deploy: these files, and their manifest
function deploy(net, build, files) {
  net.files.clear();
  const hashes = {};
  for (const p in files) { net.files.set(p, files[p]); hashes[p] = hashOf(files[p]); }
  net.files.set("sw-manifest.json", JSON.stringify({ build, files: hashes }));
}
const html = (build) => `<script src="scripts/a.js?v=${build}"></script>`;

// a fresh worker
function startWorker() {
  const listeners = {};
  const caches = fakeCaches();
  const net = fakeNetwork();
  const self = {
    registration: { scope: SCOPE },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const src = fs.readFileSync(path.join(global.ROOT, "sw.js"), "utf8");
  new Function("self", "caches", "fetch", src)(self, caches, net.fetch);
  // dispatches an event and waits for it and everything it extended
  async function dispatch(type, init) {
    const waits = [];
    let response = null;
    const event = Object.assign({ waitUntil: (p) => waits.push(p), respondWith: (p) => { response = p; } }, init);
    listeners[type](event);
    const res = response ? await response : null;
    for (let i = 0; i < waits.length; i++) await waits[i];
    return res;
  }
  async function get(rel, mode = "cors", headers = {}) {
    const request = { url: new URL(rel, SCOPE).href, method: "GET", mode, headers: new Headers(headers) };
    const res = await dispatch("fetch", { request });
    return res && { status: res.status, text: await res.text() };
  }
  return { caches, net, dispatch, get };
}

test("sw: without a manifest (a local copy) everything comes from the network", async () => {
  const w = startWorker();
  w.net.files.set("scripts/a.js", "A1");
  H.eq((await w.get("scripts/a.js")).text, "A1");
  H.eq((await w.get("scripts/a.js")).text, "A1");
  H.eq(w.net.log.filter((p) => p === "scripts/a.js").length, 2, "both from the network");
  const files = await w.caches.open("webosu-sw-files");
  H.eq(files.map.size, 0, "nothing kept");
});

test("sw: a build's file is downloaded once, then served from the cache", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "index.html": html("aaaaaaa"), "scripts/a.js": "A1", "scripts/lib/pixi.mjs": "PIXI" });
  H.eq((await w.get("scripts/a.js?v=aaaaaaa")).text, "A1");
  w.net.log.length = 0;
  H.eq((await w.get("scripts/a.js?v=aaaaaaa")).text, "A1");
  H.eq(w.net.log.length, 0, "no request the second time");
});

test("sw: a copy whose hash is not the build's is served but not kept", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "scripts/a.js": "A1" });
  w.net.files.set("scripts/a.js", "A2 (a newer deploy)");
  H.eq((await w.get("scripts/a.js?v=aaaaaaa")).text, "A2 (a newer deploy)");
  const files = await w.caches.open("webosu-sw-files");
  H.eq(files.map.size, 0, "not kept under the old hash");
});

test("sw: a new deploy downloads only the files that changed", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "index.html": html("aaaaaaa"), "scripts/a.js": "A1", "scripts/lib/pixi.mjs": "PIXI", "skin/bg.webp": "BG" });
  await w.get("", "navigate");
  for (const p of ["scripts/a.js?v=aaaaaaa", "scripts/lib/pixi.mjs?v=aaaaaaa", "skin/bg.webp"]) await w.get(p);
  deploy(w.net, "bbbbbbb", { "index.html": html("bbbbbbb"), "scripts/a.js": "A2", "scripts/lib/pixi.mjs": "PIXI", "skin/bg.webp": "BG" });
  w.net.log.length = 0;
  H.eq((await w.get("", "navigate")).text, html("bbbbbbb"), "the new page, from the network");
  H.eq((await w.get("scripts/a.js?v=bbbbbbb")).text, "A2");
  H.eq((await w.get("scripts/lib/pixi.mjs?v=bbbbbbb")).text, "PIXI");
  H.eq((await w.get("skin/bg.webp")).text, "BG");
  H.eq(w.net.log.sort().join(" "), "index.html scripts/a.js?v=bbbbbbb sw-manifest.json?v=bbbbbbb", "only the page, the manifest and the changed file");
});

test("sw: files without ?v follow the newest build", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "index.html": html("aaaaaaa"), "skins/owc/skin.json": "{1}" });
  await w.get("", "navigate");
  H.eq((await w.get("skins/owc/skin.json")).text, "{1}");
  deploy(w.net, "bbbbbbb", { "index.html": html("bbbbbbb"), "skins/owc/skin.json": "{2}" });
  H.eq((await w.get("skins/owc/skin.json")).text, "{1}", "still the build the last page was");
  await w.get("", "navigate");
  H.eq((await w.get("skins/owc/skin.json")).text, "{2}", "the new build's");
});

test("sw: offline, the page and its files come from the cache", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "index.html": html("aaaaaaa"), "scripts/a.js": "A1", "style/x.woff2": "FONT" });
  await w.get("index.html?q=1", "navigate");
  await w.get("scripts/a.js?v=aaaaaaa");
  await w.get("style/x.woff2");
  w.net.down = true;
  H.eq((await w.get("index.html", "navigate")).text, html("aaaaaaa"));
  H.eq((await w.get("scripts/a.js?v=aaaaaaa")).text, "A1");
  H.eq((await w.get("style/x.woff2")).text, "FONT");
});

test("sw: the files of builds older than the last two are deleted", async () => {
  const w = startWorker();
  for (const [b, a] of [["aaaaaaa", "A1"], ["bbbbbbb", "A2"], ["ccccccc", "A3"]]) {
    deploy(w.net, b, { "index.html": html(b), "scripts/a.js": a, "sprites.png": "SPRITES" });
    await w.get("", "navigate");
    await w.get("scripts/a.js?v=" + b);
    await w.get("sprites.png");
  }
  const files = await w.caches.open("webosu-sw-files");
  const kept = [...files.map.keys()].map((k) => k.replace(SCOPE, "")).sort();
  H.eq(kept.join(" "), ["scripts/a.js?h=" + hashOf("A2"), "scripts/a.js?h=" + hashOf("A3"), "sprites.png?h=" + hashOf("SPRITES")].sort().join(" "));
  const meta = await w.caches.open("webosu-sw-meta");
  H.assert(![...meta.map.keys()].some((k) => k.includes("v=aaaaaaa")), "the oldest manifest is gone");
});

test("sw: the first visit's files are kept from what the page lists", async () => {
  const w = startWorker();
  deploy(w.net, "aaaaaaa", { "index.html": html("aaaaaaa"), "scripts/a.js": "A1", "sprites.png": "SPRITES" });
  const urls = [SCOPE + "scripts/a.js?v=aaaaaaa", SCOPE + "sprites.png", "https://other.test/x.png"];
  await w.dispatch("message", { data: { type: "warm", build: "aaaaaaa", page: SCOPE, urls } });
  w.net.log.length = 0;
  H.eq((await w.get("scripts/a.js?v=aaaaaaa")).text, "A1");
  H.eq((await w.get("sprites.png")).text, "SPRITES");
  H.eq(w.net.log.length, 0, "both kept");
  w.net.down = true;
  H.eq((await w.get("", "navigate")).text, html("aaaaaaa"), "the page kept too");
});

test("sw: leaves alone other hosts, other methods, ranges and itself", async () => {
  const w = startWorker();
  H.eq(await w.get("https://other.test/a.js"), null);
  H.eq(await w.get("https://example.test/elsewhere/a.js"), null);
  H.eq(await w.get("hitsounds/a.ogg", "cors", { Range: "bytes=0-" }), null);
  H.eq(await w.get("sw.js"), null);
  H.eq(await w.get("sw-manifest.json?v=aaaaaaa"), null);
  const request = { url: SCOPE + "x", method: "POST", mode: "cors", headers: new Headers() };
  H.eq(await w.dispatch("fetch", { request }), null);
});

test("swmanifest: hashes the site's files and leaves out the repository's own", async () => {
  const { buildManifest, hashOf: h } = await import(pathToFileURL(path.join(global.ROOT, ".github/scripts/swmanifest.mjs")).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "swm-"));
  const put = (p, s) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), s); };
  for (const p of ["index.html", "scripts/a.js", "skins/owc/x.webp", "sw.js", "tests/t.test.js", "README.md",
    "skins/bundle_skin.py", ".github/x.yml", ".htaccess", "404.html", "scripts/lib/osu-classes.LICENSE.txt"]) put(p, p);
  const m = buildManifest(dir, "abc1234");
  H.eq(m.build, "abc1234");
  H.eq(Object.keys(m.files).join(" "), "index.html scripts/a.js skins/owc/x.webp");
  H.eq(m.files["scripts/a.js"], h("scripts/a.js"));
  H.eq(h("scripts/a.js"), hashOf("scripts/a.js"), "the same hash sw.js computes");
  fs.rmSync(dir, { recursive: true, force: true });
});
