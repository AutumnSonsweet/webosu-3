// Downloading many maps at once: the lists' Batch download, Local's
// Save .osz, and the maps an import listed (Settings, Data). Two at a time.
// "keep" puts each map in this browser, as playing it does (it shows in
// Local); "save" saves each as an .osz file and keeps nothing (a copy
// already here is saved as it is, without counting as played, unless the
// cache left files out of it: that one is downloaded whole). The cards
// on show fill their progress strip; a line in the download box (bottom
// left) counts them, with Stop; a notice says how it went.
//
// Classic script. window.batchDownload:
//   add(items, how)  items [{sid, setdata?, card?}]; how "keep" | "save".
//                    Returns how many were queued.
//   busy()           any queued or running
//   stop()
//   onDone(fn)       fn(sid, how) after each map that came
//   summary(counts)  the notice's text (for the tests)
(function () {
    "use strict";
    var AT_ONCE = 2;
    var queue = [];        // {sid, setdata, card, how}
    var running = 0;
    var counts = null;     // since the queue was last empty
    var line = null, lineText = null;
    var listeners = [];
    var NO_CLASSES = { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} };
    var NO_STYLE = { setProperty: function () {} };

    function fresh() {
        return {
            keep: { total: 0, done: 0, already: 0, failed: 0 },
            save: { total: 0, done: 0, already: 0, failed: 0 },
            stopped: false, full: false, kept: [],
        };
    }
    function queued(sid, how) {
        return queue.some(function (q) { return q.sid === sid && q.how === how; });
    }
    function wantVideo() {
        try { return typeof backgroundVideoEnabled === "function" && !!backgroundVideoEnabled(); } catch (e) { return false; }
    }

    function add(items, how) {
        if (how !== "keep" && how !== "save") return 0;
        var cache = window.oszCache;
        if (how === "keep" && (!cache || !(cache.limitBytes() > 0))) {
            say("The beatmap cache is off. Turn it on in Settings, under Beatmaps.");
            return 0;
        }
        if (!counts) counts = fresh();
        var c = counts[how], n = 0;
        (items || []).forEach(function (it) {
            var sid = it && it.sid !== undefined && it.sid !== null ? String(it.sid) : "";
            if (!/^\d+$/.test(sid) || queued(sid, how)) return;
            c.total++;
            if (how === "keep" && cache.has(sid) && (!wantVideo() || cache.has(sid).video)) { c.already++; return; }
            queue.push({ sid: sid, setdata: it.setdata || (it.card && it.card.setdata) || null, card: it.card || null, how: how });
            n++;
        });
        pump();
        return n;
    }

    function pump() {
        while (running < AT_ONCE && queue.length && !counts.stopped) start(queue.shift());
        paint();
        if (!running && (!queue.length || counts.stopped)) finish();
    }

    // a stand-in for the card: startdownload/fetchOsz keep the blob on it,
    // and it is let go afterwards (the card itself holds no blob)
    function standIn(item) {
        var card = item.card && item.card.isConnected ? item.card : null;
        var sd = item.setdata || {};
        return {
            sid: item.sid,
            setdata: { title: sd.title || "Set " + item.sid, artist: sd.artist, creator: sd.creator },
            classList: card ? card.classList : NO_CLASSES,
            style: card ? card.style : NO_STYLE,
            quiet: true,                  // one notice at the end, not one a map
            noCache: item.how === "save",
        };
    }

    function start(item) {
        running++;
        var cache = window.oszCache;
        var finished = false;
        var end = function (result) {
            if (finished) return;
            finished = true;
            running--;
            var c = counts[item.how];
            c[result]++;
            if (result === "done") listeners.forEach(function (fn) { try { fn(item.sid, item.how); } catch (e) { console.error(e); } });
            pump();
        };
        var box = standIn(item);
        box.onDownloadFailed = function () { end("failed"); };
        var fetchIt = function () {
            fetchOsz(box, wantVideo(), function (blob) {
                if (item.how === "save") {
                    if (!counts.stopped) saveFile(item, blob);
                    end("done");
                    return;
                }
                Promise.resolve(box.cached).then(function (ok) {
                    if (!ok) { end("failed"); return; }
                    // the cache let go of a map this run kept: no room for more
                    counts.kept.push(item.sid);
                    if (counts.kept.some(function (s) { return !cache.has(s); })) {
                        counts.full = true;
                        counts.stopped = true;
                    }
                    end("done");
                });
            });
        };
        // a kept copy saves as it is, unless it was trimmed (scripts/oszstrip.js)
        var kept = item.how === "save" && cache && cache.has(item.sid);
        if (kept && !kept.stripped) {
            cache.get(item.sid, { keepTime: true }).then(function (blob) {
                if (!blob) { fetchIt(); return; }
                if (!counts.stopped) saveFile(item, blob);
                end("already");
            });
        } else fetchIt();
    }

    function saveFile(item, blob) {
        var sd = item.setdata || {};
        var name = (item.sid + " " + (sd.artist || "") + " - " + (sd.title || "")).replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+-\s*$/, "").trim() + ".osz";
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }

    function stop() {
        if (!counts) return;
        counts.stopped = true;
        queue = [];
        pump();
    }

    // ---- the line in the download box ----
    function progressText() {
        var k = counts.keep, s = counts.save;
        var parts = [];
        if (k.total) parts.push("Downloading " + (k.done + k.already + k.failed) + " of " + k.total);
        if (s.total) parts.push("Saving " + (s.done + s.already + s.failed) + " of " + s.total);
        var failed = k.failed + s.failed;
        return parts.join(", ") + (failed ? ", " + failed + " failed" : "");
    }
    function paint() {
        var box = document.getElementById("statuslines");
        var on = !!counts && (running > 0 || queue.length > 0) && !!box;
        if (!on) {
            if (line && line.parentNode) {
                var parent = line.parentNode;
                parent.removeChild(line);
                if (typeof syncStatusBox === "function") syncStatusBox(parent);
            }
            return;
        }
        if (!line) {
            line = document.createElement("div");
            line.className = "download-progress batch-line";
            lineText = document.createElement("span");
            line.appendChild(lineText);
            var btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = "Stop";
            btn.addEventListener("click", stop);
            line.appendChild(btn);
        }
        if (line.parentNode !== box) {
            // first, above the maps downloading
            var first = box.querySelector(".download-progress");
            box.insertBefore(line, first || null);
            if (typeof syncStatusBox === "function") syncStatusBox(box);
        }
        var text = progressText();
        if (lineText.textContent !== text) lineText.textContent = text;
    }

    // "Downloaded 3 to Local, 2 were already there, 1 failed." and the like
    function summary(r) {
        var out = [];
        var k = r.keep, s = r.save;
        if (k.total) {
            var t = "Downloaded " + k.done + " to Local";
            if (k.already) t += ", " + k.already + (k.already === 1 ? " was already there" : " were already there");
            if (k.failed) t += ", " + k.failed + " failed";
            out.push(t + ".");
        }
        if (s.total) {
            var u = "Saved " + (s.done + s.already) + " .osz";
            if (s.failed) u += ", " + s.failed + " failed";
            out.push(u + ".");
        }
        if (r.full) out.push("Local is full: stopped. A larger limit is in Settings, under Beatmaps.");
        else if (r.stopped) out.push("Stopped.");
        return out;
    }
    function say(text) {
        if (window.webosuMenu) window.webosuMenu.notify(text, { ms: 6000 });
    }
    function finish() {
        if (!counts) return;
        var r = counts;
        counts = null;
        queue = []; // what a full Local left
        paint();
        var parts = summary(r).map(function (p) { return window.i18n ? window.i18n.t(p) : p; });
        if (parts.length) say(parts.join(window.i18n && window.i18n.lang === "zh" ? "" : " "));
    }

    window.batchDownload = {
        add: add,
        busy: function () { return running > 0 || queue.length > 0; },
        stop: stop,
        onDone: function (fn) { listeners.push(fn); },
        summary: summary,
    };
})();
