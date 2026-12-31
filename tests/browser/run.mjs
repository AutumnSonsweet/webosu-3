// Browser tests: the real page in headless Chrome, against this checkout.
//
//   node tests/browser/run.mjs            (Node 22+; Chrome from CHROME or the usual places)
//
// No dependencies: Node drives Chrome over the DevTools protocol, through a
// pipe. The checkout is served on 127.0.0.1; the beatmap sites are made
// up here (one set, the map in tests/fixtures/map1, packed as an .osz), and
// every other request off this machine is refused, so the tests never reach
// a real service. Each test runs in order in one fresh profile:
//   1. the page gets ready (scripts, skin, sounds, the beatmap list)
//   2. a map picked from the list downloads, opens and plays
//   3. after a reload, the same map opens from the copy kept in the cache,
//      without a second download
//   4. in a browser without WebGL, the launch says so and the list stays
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURE = join(ROOT, "tests", "fixtures", "map1");
const SID = 1510388, BID = 3097691, VERSION = "Erisu's Normal";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const trace = process.env.TRACE ? (...a) => console.log("#", ...a) : () => {};

// ---- the .osz: the fixture files in a zip (stored, not compressed) ----
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files) {
  const parts = [], dir = [];
  let offset = 0;
  for (const { name, data } of files) {
    const n = Buffer.from(name, "utf8"), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(n.length, 28); central.writeUInt32LE(offset, 42);
    parts.push(local, n, data);
    dir.push(central, n);
    offset += 30 + n.length + data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...dir, end]);
}
const OSZ = zip(readdirSync(FIXTURE).map((name) => ({ name, data: readFileSync(join(FIXTURE, name)) })));

// ---- the made-up beatmap site (SayoBot's API, the default) ----
function setOf(sid, title) {
  return { sid, title, artist: "CHiCO with HoneyWorks", creator: "sanairrt", approved: 1, modes: 1,
    favourite_count: 10, play_count: 1000, lastupdate: 1700000000, order: 1, titleU: "", artistU: "" };
}
const SETS = [setOf(SID, "Gamushara (TV Size)"), setOf(SID + 1, "Another Set"), setOf(SID + 2, "Third Set")];
function diffsOf(sid) {
  const d = { bid: sid === SID ? BID : sid * 10, sid, version: sid === SID ? VERSION : "Normal", creator: "sanairrt",
    star: 2.1, CS: 3.5, AR: 6, OD: 5, HP: 4, mode: 0, BPM: 160, length: 89, title: "", artist: "" };
  return [d];
}
// a download of the test set from any of the mirrors (scripts/config.js)
const DOWNLOAD = new RegExp(`^(txy1\.sayobot\.cn/beatmaps/download/mini|catboy\.best/d|api\.nerinyan\.moe/d)/${SID}n?$`);
function sayobot(url) {
  const q = url.searchParams;
  if (url.pathname === "/beatmaplist") {
    const off = +q.get("1") || 0;
    return { status: off ? -1 : 0, data: off ? [] : SETS, endid: 0, results: SETS.length };
  }
  if (url.pathname === "/beatmapinfo") return { status: 0, data: diffsOf(+q.get("1")) };
  if (url.pathname === "/v2/beatmapinfo") {
    const sid = +q.get("0");
    return { status: 0, data: Object.assign(setOf(sid, "?"), { bid_data: diffsOf(sid), bpm: 160 }) };
  }
  return { status: -1, data: [] };
}

// ---- this checkout over HTTP ----
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".ogg": "audio/ogg",
  ".wav": "audio/wav", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = normalize(join(ROOT, path.endsWith("/") ? path + "index.html" : path));
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

// ---- Chrome ----
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const places = process.platform === "win32"
    ? [process.env["PROGRAMFILES"], process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
        .filter(Boolean).map((p) => join(p, "Google", "Chrome", "Application", "chrome.exe"))
    : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return places.find((p) => existsSync(p));
}
const chrome = findChrome();
if (!chrome) {
  console.log("no Chrome found: set CHROME to its path");
  process.exit(1);
}
const profile = mkdtempSync(join(tmpdir(), "webosu-browser-"));
// a stuck test (or Chrome) ends the run rather than hanging it
const watchdog = setTimeout(() => { console.log("not ok - the run took over 5 minutes"); try { proc.kill(); } catch { /* gone */ } process.exit(1); }, 300000);
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
  "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=1280,800",
  // WebGL in software where there is no GPU (GitHub's runners): Chrome 159 no longer falls back to it by itself
  "--enable-unsafe-swiftshader",
  // GitHub's Ubuntu runners have no user namespaces for Chrome's sandbox
  ...(process.env.CI ? ["--no-sandbox"] : []), "about:blank"],
  // the DevTools protocol over a pipe: commands to fd 3, messages from fd 4,
  // each JSON message ended by a NUL byte
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
trace("chrome", chrome, profile);
const toChrome = /** @type {import("node:stream").Writable} */ (proc.stdio[3]);
const fromChrome = /** @type {import("node:stream").Readable} */ (proc.stdio[4]);
proc.on("exit", (code) => trace("chrome exited", code));

let seq = 0;
const waiting = new Map();
const errors = [];
/** requests off this machine: the downloads among them, the refused ones */
const net = { downloads: 0, refused: [] };
/** the page's session (Target.attachToTarget, flat): commands carry it */
let session = "";
function sendTo(sessionId, method, params = {}) {
  return new Promise((r, j) => {
    const id = ++seq;
    waiting.set(id, (m) => (m.error ? j(new Error(method + ": " + m.error.message)) : r(m.result)));
    toChrome.write(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }) + "\0");
  });
}
const send = (method, params) => sendTo(session, method, params);
function reply(requestId, body, type) {
  send("Fetch.fulfillRequest", { requestId, responseCode: 200, body: Buffer.from(body).toString("base64"),
    responseHeaders: [{ name: "Content-Type", value: type }, { name: "Access-Control-Allow-Origin", value: "*" },
      { name: "Content-Length", value: String(Buffer.byteLength(body)) }] }).catch(() => {});
}
let pending = Buffer.alloc(0);
fromChrome.on("data", (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  for (let end; (end = pending.indexOf(0)) >= 0;) {
    const text = pending.subarray(0, end).toString("utf8");
    pending = pending.subarray(end + 1);
    onMessage(JSON.parse(text));
  }
});
function onMessage(m) {
  if (m.id) { const done = waiting.get(m.id); waiting.delete(m.id); if (done) done(m); return; }
  if (m.method === "Runtime.exceptionThrown") {
    const d = m.params.exceptionDetails;
    errors.push((d.exception && d.exception.description || d.text || "?").split("\n")[0]);
  } else if (m.method === "Fetch.requestPaused") {
    const { requestId, request } = m.params;
    const url = new URL(request.url);
    if (url.origin === ORIGIN) send("Fetch.continueRequest", { requestId }).catch(() => {});
    else if (url.hostname === "api.sayobot.cn") reply(requestId, JSON.stringify(sayobot(url)), "application/json");
    else if (DOWNLOAD.test(url.hostname + url.pathname)) {
      net.downloads++;
      reply(requestId, OSZ, "application/octet-stream");
    } else {
      net.refused.push(url.host + url.pathname);
      send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
    }
  }
}
const { targetInfos } = await sendTo("", "Target.getTargets");
const page = targetInfos.find((t) => t.type === "page");
if (!page) {
  console.log("Chrome has no page");
  proc.kill();
  process.exit(1);
}
session = (await sendTo("", "Target.attachToTarget", { targetId: page.targetId, flatten: true })).sessionId;
trace("attached", session);
await send("Page.enable");
await send("Runtime.enable");
await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });

/** evaluates in the page; returns the value, or throws the page's error */
async function js(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
/** waits until the expression is true in the page */
async function until(expression, what, ms = 30000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { if (await js(expression) === true) return; } catch (e) { last = e; }
    await sleep(100);
  }
  throw new Error("timed out: " + what + (last ? " (" + last.message.split("\n")[0] + ")" : ""));
}
async function open() {
  await send("Page.navigate", { url: ORIGIN + "/index.html" });
  await until(`document.readyState === "complete"`, "the page loads");
}
const TEST_SET_LISTED = `[...document.querySelectorAll(".beatmapbox")].some((b) => b.sid === ${SID})`;
/** picks the test map's difficulty in the list, as a click would */
async function openTheDifficulty() {
  await until(TEST_SET_LISTED, "the test set in the beatmap list");
  await js(`(() => {
    const box = [...document.querySelectorAll(".beatmapbox")].find((b) => b.sid === ${SID});
    if (!box) throw new Error("the test set is not in the list");
    box.click();
  })()`);
  await until(`!!document.querySelector(".difficulty-item")`, "its difficulty list");
  await js(`document.querySelector(".difficulty-item").click()`);
}
async function pickTheMap() {
  await openTheDifficulty();
  await until(`!!(window.playback && window.playback.audioReady)`, "the map starts", 45000);
}
/** the song plays: its clock moves */
async function songPlays() {
  const t0 = await js(`playback.osu.audio.getPosition()`);
  await sleep(1200);
  const t1 = await js(`playback.osu.audio.getPosition()`);
  if (!(t1 - t0 > 0.5)) throw new Error(`the song clock did not move (${t0} -> ${t1})`);
}

const tests = [
  ["the page gets ready: scripts, skin, sounds, the beatmap list", async () => {
    await open();
    await until(`!!(window.scriptReady && window.skinReady && window.soundReady)`, "the game is ready", 45000);
    await until(TEST_SET_LISTED, "the test set in the beatmap list");
  }],
  ["a map picked from the list downloads, opens and plays", async () => {
    await pickTheMap();
    if (net.downloads !== 1) throw new Error("downloads: " + net.downloads);
    await songPlays();
    await until(`!!(window.oszCache && oszCache.has(${SID}))`, "the copy is kept");
  }],
  ["after a reload the same map opens from the cache, without a second download", async () => {
    await open();
    await until(`!!(window.scriptReady && window.skinReady && window.soundReady && window.oszCache && oszCache.isReady())`, "ready again", 45000);
    await pickTheMap();
    if (net.downloads !== 1) throw new Error("downloaded again: " + net.downloads);
    await songPlays();
  }],
  ["without WebGL the launch says so, and the list stays", async () => {
    const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `for (const C of [HTMLCanvasElement, OffscreenCanvas]) {
      const get = C.prototype.getContext;
      C.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
    }` });
    await open();
    await until(`!!(window.scriptReady && window.skinReady && window.soundReady && window.oszCache && oszCache.isReady())`, "ready again", 45000);
    await openTheDifficulty();
    await until(`[...document.querySelectorAll("[role=alert]")].some((n) => n.innerText.includes("WebGL"))`, "the notice", 45000);
    await sleep(500);
    if (await js(`!!window.app || !!window.playback`)) throw new Error("a game was started");
    if (!await js(TEST_SET_LISTED)) throw new Error("the list is gone");
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }],
];

let failed = 0;
for (const [name, fn] of tests) {
  const before = errors.length;
  try {
    await fn();
    if (errors.length > before) throw new Error("page errors: " + errors.slice(before).join(" | "));
    console.log("ok - " + name);
  } catch (e) {
    failed++;
    console.log("not ok - " + name + "\n  " + String(e && e.message || e).split("\n").join("\n  "));
  }
}
if (net.refused.length) console.log("refused (outside requests): " + [...new Set(net.refused)].slice(0, 12).join(", "));
console.log(`${tests.length - failed} passed, ${failed} failed`);
clearTimeout(watchdog);
proc.kill();
server.close();
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
process.exit(failed ? 1 : 0);
