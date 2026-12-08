// Moving to another browser or device (Settings, Data): the settings, the
// favourites, the play history and the list of the maps kept in this
// browser go into one JSON file. The .osz files stay out. After an import
// the maps that were kept wait in Local, to be downloaded again with one
// tap (scripts/views.js reads "webosuLocalPending").
//
// Importing: the settings (and the Local and History view choices) are
// replaced; favourites, plays and the maps to download are added to what
// is here, without doubles. History keeps its newest 1000 plays.
//
// Classic script. window.webosuData:
//   collect() -> Promise<object>   what the file holds
//   download() -> Promise          saves it as webosu-data-YYYY-MM-DD.json
//   importText(text) -> Promise<string[]>  merges it in; the summary's
//                  sentences (English; scripts/i18n.js translates each)
//   parse(text), mergeFavourites(here, theirs), mergeHistory(here, theirs),
//   mergeToFetch(here, records, has): the steps, for the tests
(function () {
    "use strict";
    var KIND = "webosu-data";
    var VERSION = 1;
    var HISTORY_MAX = 1000;
    var TO_FETCH_KEY = "webosuLocalPending";
    var PREFS = ["webosuLocalSort", "webosuHistoryView"];

    function store() { return window.localforage || null; }
    function getItem(key) {
        var s = store();
        if (!s) return Promise.resolve(null);
        return Promise.resolve(s.getItem(key)).catch(function () { return null; });
    }
    function setItem(key, value) {
        var s = store();
        if (!s) return Promise.reject(new Error("no storage"));
        return Promise.resolve(s.setItem(key, value));
    }
    function local(key) {
        try { return window.localStorage.getItem(key); } catch (e) { return null; }
    }
    function setLocal(key, value) {
        try { window.localStorage.setItem(key, value); } catch (e) { console.debug("data not saved in this browser (blocked storage):", e); }
    }
    function isSid(x) { return (typeof x === "number" && isFinite(x) && x >= 0) || (typeof x === "string" && /^\d+$/.test(x)); }
    function plainObject(x) { return !!x && typeof x === "object" && !Array.isArray(x); }

    function favouritesOf(v) {
        if (typeof normalizeLikedList === "function") return normalizeLikedList(v);
        return Array.isArray(v) ? v.filter(isSid) : [];
    }

    function collect() {
        var settings = null;
        try { settings = JSON.parse(local("osugamesettings") || "null"); } catch (e) { settings = null; }
        var prefs = {};
        PREFS.forEach(function (k) { var v = local(k); if (v !== null) prefs[k] = v; });
        var cache = window.oszCache;
        var ready = cache ? Promise.resolve(cache.init()) : Promise.resolve(false);
        return Promise.all([getItem("likedsidset"), getItem("playhistory1000"), ready, getItem(TO_FETCH_KEY)]).then(function (r) {
            var kept = cache && cache.isReady() ? cache.entries().map(function (e) {
                return { sid: e.sid, meta: e.meta || null, size: e.size, added: e.added, time: e.time, video: e.video };
            }) : [];
            // maps from an earlier import still waiting: they go along too
            var have = {};
            kept.forEach(function (e) { have[e.sid] = true; });
            (Array.isArray(r[3]) ? r[3] : []).forEach(function (e) {
                if (e && isSid(e.sid) && !have[String(e.sid)]) { have[String(e.sid)] = true; kept.push(e); }
            });
            return {
                kind: KIND,
                version: VERSION,
                exported: new Date().toISOString(),
                settings: plainObject(settings) ? settings : null,
                prefs: prefs,
                favourites: favouritesOf(r[0]),
                history: Array.isArray(r[1]) ? r[1] : [],
                local: kept,
            };
        });
    }

    function fileName(d) {
        var p = function (n) { return (n < 10 ? "0" : "") + n; };
        return "webosu-data-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".json";
    }
    function download() {
        return collect().then(function (data) {
            var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = fileName(new Date());
            a.style.display = "none";
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
            return data;
        });
    }

    // the file's object, or an Error with what is wrong
    function parse(text) {
        var data;
        try { data = JSON.parse(text); } catch (e) { throw new Error("This is not a WebOsu data file."); }
        if (!plainObject(data) || data.kind !== KIND) throw new Error("This is not a WebOsu data file.");
        if (!(Number(data.version) >= 1)) throw new Error("This is not a WebOsu data file.");
        if (Number(data.version) > VERSION) throw new Error("This file comes from a newer WebOsu. Reload the page and try again.");
        return data;
    }

    // the favourites here, then theirs that are new, in their order
    function mergeFavourites(here, theirs) {
        var list = favouritesOf(here).slice();
        var seen = {};
        list.forEach(function (s) { seen[String(s)] = true; });
        var added = 0;
        favouritesOf(theirs).forEach(function (s) {
            if (seen[String(s)]) return;
            seen[String(s)] = true;
            list.push(s);
            added++;
        });
        return { list: list, added: added };
    }

    // both, oldest first, a play once (its time, difficulty and score), the
    // newest HISTORY_MAX
    function playKey(p) { return [p.time, p.bid, p.score].join("|"); }
    function mergeHistory(here, theirs) {
        var mine = (Array.isArray(here) ? here : []).filter(plainObject);
        var seen = {};
        mine.forEach(function (p) { seen[playKey(p)] = true; });
        var fresh = (Array.isArray(theirs) ? theirs : []).filter(function (p) {
            if (!plainObject(p) || !(typeof p.time === "number" && isFinite(p.time))) return false;
            var k = playKey(p);
            if (seen[k]) return false;
            seen[k] = true;
            return true;
        });
        var list = mine.concat(fresh);
        list.sort(function (a, b) { return (a.time || 0) - (b.time || 0); });
        var dropped = Math.max(0, list.length - HISTORY_MAX);
        list = list.slice(dropped);
        var kept = fresh.filter(function (p) { return list.indexOf(p) !== -1; }).length;
        return { list: list, added: kept };
    }

    // the maps to download: those waiting already, and theirs that are not
    // here (has(sid)) nor waiting
    function mergeToFetch(here, records, has) {
        var list = (Array.isArray(here) ? here : []).filter(function (r) { return r && isSid(r.sid); });
        var seen = {};
        list.forEach(function (r) { seen[String(r.sid)] = true; });
        var added = 0;
        (Array.isArray(records) ? records : []).forEach(function (r) {
            if (!plainObject(r) || !isSid(r.sid)) return;
            var sid = String(r.sid);
            if (seen[sid] || has(sid)) return;
            seen[sid] = true;
            var m = plainObject(r.meta) ? r.meta : {};
            var meta = {};
            ["title", "artist", "creator"].forEach(function (k) { if (typeof m[k] === "string" && m[k]) meta[k] = m[k].slice(0, 200); });
            list.push({ sid: sid, meta: meta, size: Number(r.size) > 0 ? Number(r.size) : 0 });
            added++;
        });
        return { list: list, added: added };
    }

    function importText(text) {
        var data;
        try { data = parse(text); } catch (e) { return Promise.reject(e); }
        var cache = window.oszCache;
        var ready = cache ? Promise.resolve(cache.init()) : Promise.resolve(false);
        return Promise.all([getItem("likedsidset"), getItem("playhistory1000"), getItem(TO_FETCH_KEY), ready]).then(function (r) {
            var out = ["Data imported."];
            var writes = [];
            if (plainObject(data.settings)) {
                setLocal("osugamesettings", JSON.stringify(data.settings));
                out.push("Settings replaced.");
            }
            if (plainObject(data.prefs)) PREFS.forEach(function (k) {
                if (typeof data.prefs[k] === "string") setLocal(k, data.prefs[k]);
            });
            var fav = mergeFavourites(r[0], data.favourites);
            if (fav.added) {
                writes.push(setItem("likedsidset", fav.list));
                window.liked_sid_set = fav.list;
            }
            out.push("Favourites: " + fav.added + " added.");
            var hist = mergeHistory(r[1], data.history);
            if (hist.added) {
                writes.push(setItem("playhistory1000", hist.list));
                if (Array.isArray(window.playHistory1000)) window.playHistory1000 = hist.list;
            }
            out.push("History: " + hist.added + (hist.added === 1 ? " play added." : " plays added."));
            var has = function (sid) { return !!(cache && cache.isReady() && cache.has(sid)); };
            var wait = mergeToFetch(r[2], data.local, has);
            if (wait.added) writes.push(setItem(TO_FETCH_KEY, wait.list));
            if (wait.list.length) out.push("Local: " + wait.list.length + (wait.list.length === 1 ? " beatmap to download again." : " beatmaps to download again."));
            return Promise.all(writes).then(function () { return out; });
        });
    }

    window.webosuData = {
        collect: collect,
        download: download,
        importText: importText,
        parse: parse,
        mergeFavourites: mergeFavourites,
        mergeHistory: mergeHistory,
        mergeToFetch: mergeToFetch,
        fileName: fileName,
    };
})();
