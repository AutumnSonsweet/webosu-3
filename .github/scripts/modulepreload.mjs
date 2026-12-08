// Publishing step (minify.yml, after the cache-bust): lists every module the
// game entry imports, directly or not, as <link rel="modulepreload"> in
// index.html, so the browser fetches them all at once instead of finding
// them one import level at a time (five levels, a round trip each).
// usage: node modulepreload.mjs <version> [index.html] [scripts/initgame.js]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { posix } from "node:path";

const [version, html = "index.html", entry = "scripts/initgame.js"] = process.argv.slice(2);
if (!version) throw new Error("usage: modulepreload.mjs <version> [index.html] [entry]");

// static imports and re-exports only: import X from "./a.js", import "./a.js",
// export * from "./a.js" (dynamic import() loads later, on demand)
const IMPORT = /(?:\bimport|\bexport)\s*(?:[\w*{}\s,$]*?\bfrom\s*)?["'](\.{1,2}\/[^"']+)["']/g;

const seen = new Set();
const order = [];
function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    if (!existsSync(file)) { console.warn("skipped, no such module: " + file); return; }
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(IMPORT)) {
        const spec = m[1].replace(/\?.*$/, "");
        visit(posix.normalize(posix.join(posix.dirname(file), spec)));
    }
    if (file !== entry) order.push(file);
}
visit(entry);

const links = order.map((f) => `<link rel="modulepreload" href="${f}?v=${version}">`).join("");
const page = readFileSync(html, "utf8");
if (!page.includes("</head>")) throw new Error(html + " has no </head>");
if (page.includes('rel="modulepreload"')) throw new Error(html + " already has modulepreload links");
writeFileSync(html, page.replace("</head>", links + "</head>"));
console.log(order.length + " modules preloaded, e.g. " + order.slice(0, 3).join(", "));
