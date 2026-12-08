// Beatmap cache trimming: before a downloaded .osz is kept (scripts/
// oszcache.js), the files the game never opens are left out: storyboards
// (the .osb and their images), difficulties of other modes, the video
// unless videos are on, and the map's own hitsound samples (the game plays
// its skin's; should it ever play a map's, a copy the cache marks stripped
// has to be downloaded again). What stays: the osu!standard .osu files, the
// audio and backgrounds they name, and the video when wanted, copied into
// a new zip as they are, still compressed. Any doubt (a named audio file
// not found, zip64, encryption, no DecompressionStream) keeps the download
// whole, and so does a saving under MIN_SAVING.
//
// Classic script. window.stripOsz(blob, { video }) -> Promise<Blob | null>:
// the trimmed copy, or null to keep the original.
(function () {
    "use strict";
    var MIN_SAVING = 256 * 1024;

    function bytes(blob) {
        return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }

    // zip names: UTF-8 when flagged, and often unflagged UTF-8 too
    function decodeName(raw, utf8) {
        if (!utf8) {
            try { return new TextDecoder("utf-8", { fatal: true }).decode(raw); }
            catch (e) { return new TextDecoder("latin1").decode(raw); }
        }
        return new TextDecoder("utf-8").decode(raw);
    }

    // The central directory's entries, or null for a zip this does not
    // handle (zip64, split, encrypted, damaged).
    async function readEntries(blob) {
        var tail = await bytes(blob.slice(Math.max(0, blob.size - 65557)));
        var e = -1;
        for (var i = tail.length - 22; i >= 0; --i) {
            if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { e = i; break; }
        }
        if (e < 0) return null;
        var tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
        var count = tv.getUint16(e + 10, true), cdSize = tv.getUint32(e + 12, true), cdOff = tv.getUint32(e + 16, true);
        if (tv.getUint16(e + 4, true) !== 0 || count === 0xffff || cdOff + cdSize > blob.size) return null;
        var cd = await bytes(blob.slice(cdOff, cdOff + cdSize));
        var cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
        var list = [];
        for (var p = 0, n = 0; n < count; ++n) {
            if (p + 46 > cd.length || cv.getUint32(p, true) !== 0x02014b50) return null;
            var flag = cv.getUint16(p + 8, true);
            var nameLen = cv.getUint16(p + 28, true);
            var en = {
                flag: flag, method: cv.getUint16(p + 10, true), time: cv.getUint32(p + 12, true),
                crc: cv.getUint32(p + 16, true), csize: cv.getUint32(p + 20, true), usize: cv.getUint32(p + 24, true),
                extAttr: cv.getUint32(p + 38, true), off: cv.getUint32(p + 42, true),
                nameBytes: cd.slice(p + 46, p + 46 + nameLen),
            };
            if ((flag & 1) || en.csize === 0xffffffff || en.usize === 0xffffffff || en.off === 0xffffffff) return null;
            en.name = decodeName(en.nameBytes, flag & 0x800).replace(/\\/g, "/");
            list.push(en);
            p += 46 + nameLen + cv.getUint16(p + 30, true) + cv.getUint16(p + 32, true);
        }
        return list;
    }

    // an entry's compressed bytes (after its local header)
    async function dataOf(blob, en) {
        var h = await bytes(blob.slice(en.off, en.off + 30));
        var hv = new DataView(h.buffer, h.byteOffset, h.byteLength);
        if (h.length < 30 || hv.getUint32(0, true) !== 0x04034b50) throw new Error("bad local header: " + en.name);
        var start = en.off + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
        if (start + en.csize > blob.size) throw new Error("truncated: " + en.name);
        return blob.slice(start, start + en.csize);
    }

    async function textOf(blob, en) {
        var data = await dataOf(blob, en);
        if (en.method === 0) return new TextDecoder("utf-8").decode(await bytes(data));
        if (en.method !== 8) throw new Error("compression " + en.method + ": " + en.name);
        return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }

    // What a difficulty needs: its mode, audio, backgrounds and videos.
    function readOsu(text) {
        var mode = /^[ \t]*Mode[ \t]*:[ \t]*(\d+)/m.exec(text);
        var audio = /^[ \t]*AudioFilename[ \t]*:[ \t]*(.*?)[ \t]*$/m.exec(text);
        var info = { std: !mode || mode[1] === "0", audio: audio ? audio[1] : "", images: [], videos: [] };
        var at = text.search(/^\[Events\]/m);
        if (at < 0) return info;
        var rest = text.slice(at + 8);
        var end = rest.search(/^\[/m);
        (end >= 0 ? rest.slice(0, end) : rest).split(/\r?\n/).forEach(function (line) {
            // 0,0,"bg.jpg",0,0 (background); Video,0,"v.mp4" or 1,0,"v.mp4"
            var m = /^(0|1|Video)\s*,\s*-?\d+\s*,\s*(?:"([^"]*)"|([^,]*))/.exec(line);
            if (m) (m[1] === "0" ? info.images : info.videos).push(m[2] !== undefined ? m[2] : m[3]);
        });
        return info;
    }

    function zipOf(parts, central, size) {
        var cdLen = central.reduce(function (s, c) { return s + c.length; }, 0);
        var eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
        ev.setUint32(0, 0x06054b50, true);
        ev.setUint16(8, central.length, true);
        ev.setUint16(10, central.length, true);
        ev.setUint32(12, cdLen, true);
        ev.setUint32(16, size, true);
        return new Blob(parts.concat(central, [eocd]), { type: "application/octet-stream" });
    }

    async function stripOsz(blob, opts) {
        if (!blob || typeof blob.stream !== "function" || typeof DecompressionStream !== "function") return null;
        try {
            var entries = await readEntries(blob);
            if (!entries || !entries.length) return null;
            // found as the game finds them: any case, else by the bare name
            var byName = new Map(), byBase = new Map();
            entries.forEach(function (en) {
                var low = en.name.toLowerCase();
                if (!byName.has(low)) byName.set(low, en);
                var base = low.split("/").pop();
                if (!byBase.has(base)) byBase.set(base, en);
            });
            var find = function (name) {
                var low = String(name || "").trim().replace(/\\/g, "/").toLowerCase();
                return low ? byName.get(low) || byBase.get(low.split("/").pop()) || null : null;
            };
            var keep = new Set();
            for (var i = 0; i < entries.length; ++i) {
                var en = entries[i];
                if (!/\.osu$/i.test(en.name)) continue;
                var info = readOsu(await textOf(blob, en));
                if (!info.std) continue;
                var audio = find(info.audio);
                if (!audio) return null; // the game would look further
                keep.add(en);
                keep.add(audio);
                info.images.forEach(function (n) { var f = find(n); if (f) keep.add(f); });
                if (opts && opts.video) info.videos.forEach(function (n) { var f = find(n); if (f) keep.add(f); });
            }
            if (!keep.size) return null; // no osu!standard difficulty

            var parts = [], central = [], off = 0;
            for (var k = 0; k < entries.length; ++k) {
                var e = entries[k];
                if (!keep.has(e)) continue;
                var flag = e.flag & ~8; // sizes in the local header, no data descriptor
                var lh = new Uint8Array(30 + e.nameBytes.length), lv = new DataView(lh.buffer);
                lv.setUint32(0, 0x04034b50, true);
                lv.setUint16(4, 20, true);
                lv.setUint16(6, flag, true);
                lv.setUint16(8, e.method, true);
                lv.setUint32(10, e.time, true);
                lv.setUint32(14, e.crc, true);
                lv.setUint32(18, e.csize, true);
                lv.setUint32(22, e.usize, true);
                lv.setUint16(26, e.nameBytes.length, true);
                lh.set(e.nameBytes, 30);
                var ch = new Uint8Array(46 + e.nameBytes.length), cv = new DataView(ch.buffer);
                cv.setUint32(0, 0x02014b50, true);
                cv.setUint16(4, 20, true);
                cv.setUint16(6, 20, true);
                cv.setUint16(8, flag, true);
                cv.setUint16(10, e.method, true);
                cv.setUint32(12, e.time, true);
                cv.setUint32(16, e.crc, true);
                cv.setUint32(20, e.csize, true);
                cv.setUint32(24, e.usize, true);
                cv.setUint16(28, e.nameBytes.length, true);
                cv.setUint32(38, e.extAttr, true);
                cv.setUint32(42, off, true);
                ch.set(e.nameBytes, 46);
                parts.push(lh, await dataOf(blob, e));
                central.push(ch);
                off += lh.length + e.csize;
            }
            var out = zipOf(parts, central, off);
            return blob.size - out.size >= MIN_SAVING ? out : null;
        } catch (err) {
            console.warn("beatmap kept whole:", err);
            return null;
        }
    }

    window.stripOsz = stripOsz;
})();
