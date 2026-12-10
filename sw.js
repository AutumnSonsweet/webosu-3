// Service worker: keeps the site's own files (scripts, styles, skins,
// hitsounds, fonts) in Cache Storage, so the page opens without downloading
// them again, and opens offline. Beatmaps come from other hosts and are not
// its business (scripts/oszcache.js keeps those).
//
// The deploy (.github/workflows/minify.yml) writes sw-manifest.json: the
// build id and a short SHA-256 of every file. Pages ask for their scripts
// as file?v=<build>; a file in that build's manifest is served from the
// cache under its path and hash, so a file that did not change between two
// deploys (pixi.mjs, images, sounds) is downloaded once. A file asked for
// without ?v follows the newest build a page was opened with. What comes
// from the network is kept only if its hash matches the manifest. A local
// copy of the repository has no manifest, so nothing is cached there (and
// scripts/offline.js registers this only on a deployed copy).
//
// The page itself (index.html) comes from the network first, so a deploy
// shows on the next load; the copy kept from the last load opens the site
// when the network is down or slower than NAV_TIMEOUT_MS. Files kept are
// those of the newest build and the one before; the rest are deleted when
// a new build first opens.
//
// To switch it off for everyone, deploy a sw.js that only removes itself:
//   self.addEventListener("install", () => self.skipWaiting());
//   self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
//     .then((k) => Promise.all(k.filter((n) => n.startsWith("webosu-sw-")).map((n) => caches.delete(n))))
//     .then(() => self.registration.unregister())));
"use strict";

const FILES = "webosu-sw-files"; // site files, under path?h=<hash>
const PAGES = "webosu-sw-pages"; // the last copy of each page, for offline
const META = "webosu-sw-meta";   // the manifests, and which build is newest
const NAV_TIMEOUT_MS = 3000;
const SCOPE = new URL(self.registration.scope);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// A URL's path inside the site ("scripts/osu.js"), or null outside it.
function sitePath(url) {
    if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return null;
    let path;
    try { path = decodeURIComponent(url.pathname.slice(SCOPE.pathname.length)); }
    catch (e) { return null; }
    if (path === "" || path.endsWith("/")) path += "index.html";
    return path;
}
const siteUrl = (path) => new URL(path, SCOPE).href;
const fileKey = (path, hash) => siteUrl(path + "?h=" + hash);
// the build a page was deployed as: its scripts end in ?v=<build>
const buildOf = (html) => { const m = /\?v=([0-9a-f]{7,40})\b/.exec(html); return m ? m[1] : null; };

// A build's manifest ({ build, files: { path: hash } }), or null when
// there is none (or it can't be had now; asked again next time).
const manifests = new Map();
function manifest(build) {
    if (!build) return Promise.resolve(null);
    let job = manifests.get(build);
    if (!job) {
        const url = siteUrl("sw-manifest.json?v=" + build);
        job = caches.open(META).then(async (meta) => {
            let res = await meta.match(url);
            if (!res) {
                res = await fetch(url).catch(() => null);
                if (!res || !res.ok) return null;
                await meta.put(url, res.clone());
            }
            const m = await res.json();
            return m && m.build === build && m.files ? m : null;
        }).catch(() => null);
        manifests.set(build, job);
        job.then((m) => { if (!m) manifests.delete(build); });
    }
    return job;
}

// The newest build a page was opened with.
let newest = null;
function newestBuild() {
    if (!newest) {
        newest = caches.open(META).then((meta) => meta.match(siteUrl("sw-newest")))
            .then((res) => (res ? res.text() : null)).catch(() => null);
    }
    return newest;
}
async function setNewest(build) {
    const before = await newestBuild();
    if (!build || build === before) return;
    newest = Promise.resolve(build);
    await (await caches.open(META)).put(siteUrl("sw-newest"), new Response(build));
    await prune(build, before);
}

// Deletes the files and manifests of builds other than these two.
async function prune(build, before) {
    const m = await manifest(build);
    if (!m) return; // can't tell what the new build needs
    const prev = await manifest(before);
    const keep = new Set();
    for (const one of [m, prev]) {
        if (one) for (const path in one.files) keep.add(fileKey(path, one.files[path]));
    }
    const files = await caches.open(FILES);
    for (const req of await files.keys()) if (!keep.has(req.url)) await files.delete(req);
    const meta = await caches.open(META);
    for (const req of await meta.keys()) {
        const v = new URL(req.url).searchParams.get("v");
        if (v && v !== build && v !== before) { await meta.delete(req); manifests.delete(v); }
    }
}

async function digest(buf) {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
    let s = "";
    for (let i = 0; i < 6; i++) s += d[i].toString(16).padStart(2, "0");
    return s;
}
// Keeps a response under its path and hash, if it is that file.
async function keep(files, path, hash, res) {
    const body = await res.arrayBuffer();
    if (await digest(body) !== hash) return false; // another build's copy
    const type = res.headers.get("Content-Type");
    await files.put(fileKey(path, hash), new Response(body, { headers: type ? { "Content-Type": type } : {} }));
    return true;
}
const keepable = (res) => res && res.ok && res.type === "basic" && !res.redirected;

// The network, or offline any copy of the file kept.
async function network(req, path) {
    try {
        return await fetch(req);
    } catch (e) {
        const any = await (await caches.open(FILES)).match(siteUrl(path), { ignoreSearch: true });
        if (any) return any;
        throw e;
    }
}

async function file(event, req, url, path) {
    const m = await manifest(url.searchParams.get("v") || await newestBuild());
    const hash = m && m.files[path];
    if (!hash) return network(req, path);
    const files = await caches.open(FILES);
    const hit = await files.match(fileKey(path, hash));
    if (hit) return hit;
    const res = await network(req, path);
    if (keepable(res)) event.waitUntil(keep(files, path, hash, res.clone()).catch(() => {}));
    return res;
}

// Keeps a page as it came from the network; a new build becomes the newest.
async function remember(pages, key, res) {
    const html = await res.clone().text();
    await pages.put(key, res);
    await setNewest(buildOf(html));
}

async function page(event, path) {
    const pages = await caches.open(PAGES);
    const key = siteUrl(path);
    const net = fetch(event.request).then((res) => {
        if (keepable(res)) event.waitUntil(remember(pages, key, res.clone()).catch(() => {}));
        return res;
    });
    const kept = await pages.match(key);
    if (!kept) return net;
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, NAV_TIMEOUT_MS, null); });
    const res = await Promise.race([net.catch(() => null), late]);
    clearTimeout(timer);
    if (res) return res;
    // slow or offline: the copy from last time, whose files are kept
    event.waitUntil(net.catch(() => {}));
    return kept;
}

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET" || req.headers.has("range")) return;
    const url = new URL(req.url);
    const path = sitePath(url);
    if (path === null || path === "sw.js" || path === "sw-manifest.json") return;
    if (req.mode === "navigate") {
        const job = page(event, path);
        event.waitUntil(job.catch(() => {}));
        event.respondWith(job);
    } else {
        event.respondWith(file(event, req, url, path));
    }
});

// The first visit loads everything before this worker runs: the page then
// lists what it loaded, and the copies come from the HTTP cache.
async function warm(build, pageUrl, urls) {
    if (!(await newestBuild())) await setNewest(build);
    const files = await caches.open(FILES);
    for (const u of urls) {
        const url = new URL(u);
        const path = sitePath(url);
        if (path === null) continue;
        const m = await manifest(url.searchParams.get("v") || build);
        const hash = m && m.files[path];
        if (!hash || await files.match(fileKey(path, hash))) continue;
        const res = await fetch(u).catch(() => null);
        if (keepable(res)) await keep(files, path, hash, res).catch(() => {});
    }
    const path = sitePath(new URL(pageUrl));
    if (path !== null) {
        const res = await fetch(pageUrl).catch(() => null);
        if (keepable(res)) await (await caches.open(PAGES)).put(siteUrl(path), res);
    }
}
self.addEventListener("message", (event) => {
    const d = event.data;
    if (d && d.type === "warm" && Array.isArray(d.urls)) {
        event.waitUntil(warm(d.build, String(d.page), d.urls.map(String)).catch(() => {}));
    }
});
