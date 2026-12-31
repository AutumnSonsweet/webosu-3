// Publishing step (minify.yml, after the others): writes sw-manifest.json,
// the build id and a short SHA-256 of every file of the site as deployed
// (minified, cache-busted). sw.js keeps a file only under the hash its
// build lists. The repository's own files (tests, docs, tools) are left out.
// usage: node swmanifest.mjs <version> [site dir]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SKIP_TOP = new Set([".git", ".github", "tests", "screenshots", "types", "node_modules",
    "sw.js", "sw-manifest.json", "404.html", "gradetest.html", "tsconfig.json", "LICENSE"]);
const SKIP_EXT = /\.(md|sh|py|yml|ts|txt)$|^\./;

export const hashOf = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 12);

export function buildManifest(root, version) {
    const files = {};
    (function walk(dir, rel) {
        const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
        for (const e of entries) {
            if (!rel && SKIP_TOP.has(e.name)) continue;
            const path = rel ? rel + "/" + e.name : e.name;
            if (e.isDirectory()) walk(join(dir, e.name), path);
            else if (e.isFile() && !SKIP_EXT.test(e.name)) files[path] = hashOf(readFileSync(join(dir, e.name)));
        }
    })(root, "");
    return { build: version, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [version, root = "."] = process.argv.slice(2);
    if (!version) throw new Error("usage: swmanifest.mjs <version> [site dir]");
    const m = buildManifest(root, version);
    writeFileSync(join(root, "sw-manifest.json"), JSON.stringify(m));
    const n = Object.keys(m.files).length;
    console.log("sw-manifest.json: " + n + " files, build " + version);
    if (!m.files["index.html"] || !m.files["scripts/initgame.js"] || n < 100) throw new Error("manifest looks incomplete");
}
