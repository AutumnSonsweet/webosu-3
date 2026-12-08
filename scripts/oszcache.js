// @ts-check
// Beatmap cache: the .osz files of the maps played, kept in this browser
// (IndexedDB through localforage) so a map opens again without being
// downloaded again, and the lists can mark what is already here.
//
// Classic script. window.oszCache:
//   init()            starts once localforage is there (jsloader.js calls
//                     it after loading it; safe to call more than once)
//   has(sid)          the entry {size, time, added, video, stripped, meta}
//                     or null (null until the index has loaded)
//   get(sid, {needVideo, keepTime}) -> Promise<Blob | null>: null when
//                     absent, or when a copy with video is wanted and the
//                     one kept was downloaded without. It counts as played
//                     (last to go), unless keepTime (saving it as a file)
//   put(sid, blob, {video, stripped, meta}) -> Promise<boolean>: keeps
//                     it, first letting go of the least recently played maps
//                     to stay under the size limit; false when it does not
//                     fit or the cache is off. stripped: the files the game
//                     never opens were left out (scripts/oszstrip.js), so
//                     it is no copy to save as an .osz. meta: {title, artist,
//                     creator}, so the Local view can sort and filter
//                     without the network
//   setMeta(sid, meta) the same for a map kept before meta was saved
//   entries()         [{sid, size, time, added, video, stripped, meta}], last played
//                     first (time: last played; added: first kept)
//   remove(sid), clear(), usage() -> {count, bytes}, limitBytes(),
//   enforceLimit()    after the limit setting changes
//   onChange(fn)      fn(sid) after a map is kept or dropped, fn(null)
//                     after the index loads or the cache is cleared;
//                     returns a function that stops it
//
// Size limit: gamesettings.oszCacheMB (scripts/settings.js); 0 turns the
// cache off. Blobs are stored under "osz:<sid>", the index under "index".
(function () {
    "use strict";
    var INDEX_KEY = "index";
    var PREFIX = "osz:";
    var DEFAULT_MB = 256;
    /** @type {LocalForageStore | null} */
    var inst = null;
    /** @type {Record<string, OszEntry> | null} sid -> its entry */
    var index = null;
    /** @type {Promise<boolean> | null} */
    var initing = null;
    /** @type {Array<(sid: string | number | null) => void>} */
    var listeners = [];
    /** @type {Promise<unknown>} */
    var writes = Promise.resolve();

    function store() {
        if (inst) return inst;
        var lf = window.localforage;
        if (!lf || typeof lf.createInstance !== "function") return null;
        inst = lf.createInstance({ name: "webosu-osz", storeName: "osz" });
        return inst;
    }

    /** @param {string | number} sid */
    function key(sid) { return PREFIX + sid; }

    /** @param {string | number | null} sid */
    function notify(sid) {
        for (var i = 0; i < listeners.length; ++i) {
            try { listeners[i](sid); } catch (e) { console.error(e); }
        }
    }

    // writes one after another, each with the index as it is by then
    function saveIndex() {
        var s = /** @type {LocalForageStore} */ (store());
        writes = writes.then(function () { return s.setItem(INDEX_KEY, index); })
            .catch(function (e) { console.warn("beatmap cache index not saved:", e); });
        return writes;
    }

    function limitBytes() {
        var mb = window.gamesettings ? Number(window.gamesettings.oszCacheMB) : NaN;
        if (!(mb >= 0)) mb = DEFAULT_MB;
        return mb * 1024 * 1024;
    }

    function usage() {
        var count = 0, bytes = 0;
        if (index) for (var sid in index) { count++; bytes += index[sid].size || 0; }
        return { count: count, bytes: bytes };
    }

    function init() {
        if (initing) return initing;
        var s = store();
        if (!s) return Promise.resolve(false); // localforage not loaded yet
        initing = s.getItem(INDEX_KEY).then(function (/** @type {unknown} */ v) {
            /** @type {Record<string, OszEntry>} */
            var idx = v && typeof v === "object" && !Array.isArray(v) ? /** @type {Record<string, OszEntry>} */ (v) : {};
            index = idx;
            // Another tab may have written blobs this index never heard of,
            // or a blob may be gone: keep the two in step.
            var st = /** @type {LocalForageStore} */ (s);
            return st.keys().then(function (keys) {
                /** @type {Record<string, boolean>} */
                var have = {};
                /** @type {string[]} */
                var orphans = [];
                var changed = false;
                keys.forEach(function (k) {
                    if (k.indexOf(PREFIX) !== 0) return;
                    var sid = k.slice(PREFIX.length);
                    have[sid] = true;
                    if (!idx[sid]) orphans.push(k);
                });
                Object.keys(idx).forEach(function (sid) {
                    if (!have[sid]) { delete idx[sid]; changed = true; }
                });
                return Promise.all(orphans.map(function (k) { return st.removeItem(k); }))
                    .then(function () { if (changed) return saveIndex(); });
            });
        }).catch(function (/** @type {unknown} */ e) {
            console.warn("beatmap cache unavailable:", e);
            index = index || {};
        }).then(function () {
            notify(null);
            return true;
        });
        return initing;
    }

    /** @param {string | number} sid */
    function has(sid) {
        return (index && index[sid]) || null;
    }

    /** @param {string | number} sid */
    function forget(sid) {
        if (!index || !index[sid]) return Promise.resolve();
        delete index[sid];
        var s = /** @type {LocalForageStore} */ (store());
        return Promise.all([s.removeItem(key(sid)).catch(function (e) { console.debug("cached beatmap not removed:", e); }), saveIndex()])
            .then(function () { notify(sid); });
    }

    /**
     * @param {string | number} sid
     * @param {{ needVideo?: boolean, keepTime?: boolean }} [opts]
     * @returns {Promise<Blob | null>}
     */
    function get(sid, opts) {
        return init().then(function () {
            var e = has(sid);
            if (!e || (opts && opts.needVideo && !e.video)) return null;
            var entry = e;
            var read = /** @type {Promise<Blob | null>} */ (/** @type {LocalForageStore} */ (store()).getItem(key(sid)));
            return read.then(function (blob) {
                if (!blob || !(blob.size > 0)) {
                    forget(sid);
                    return null;
                }
                if (!(opts && opts.keepTime)) {
                    entry.time = Date.now(); // played: last to go
                    saveIndex();
                }
                return blob;
            });
        }).catch(function (/** @type {unknown} */ e) {
            console.warn("beatmap cache read failed:", e);
            return null;
        });
    }

    /**
     * drops the least recently played until `extra` more bytes fit
     * @param {number} extra
     * @param {string | number | null} keepSid
     * @returns {Promise<unknown>}
     */
    function makeRoom(extra, keepSid) {
        var limit = limitBytes();
        var used = usage().bytes;
        if (!index || used + extra <= limit) return Promise.resolve();
        /** @type {Record<string, OszEntry>} */
        var idx = index;
        var order = Object.keys(idx).filter(function (sid) { return sid !== String(keepSid); })
            .sort(function (a, b) { return (idx[a].time || 0) - (idx[b].time || 0); });
        /** @type {string[]} */
        var drops = [];
        for (var i = 0; i < order.length && used + extra > limit; ++i) {
            used -= idx[order[i]].size || 0;
            drops.push(order[i]);
        }
        return Promise.all(drops.map(forget));
    }

    /**
     * @param {string | number} sid
     * @param {Blob} blob
     * @param {{ video?: boolean, stripped?: boolean, meta?: unknown }} [opts]
     * @returns {Promise<boolean>}
     */
    function put(sid, blob, opts) {
        if (!blob || !(blob.size > 0)) return Promise.resolve(false);
        return init().then(function (ok) {
            if (!ok || !index) return false;
            var limit = limitBytes();
            if (blob.size > limit) return false; // off, or too big to keep
            var old = index[sid];
            var extra = blob.size - (old ? old.size || 0 : 0);
            return makeRoom(extra, sid).then(function () {
                return /** @type {LocalForageStore} */ (store()).setItem(key(sid), blob);
            }).then(function () {
                var now = Date.now();
                /** @type {OszEntry} */
                var entry = { size: blob.size, time: now, added: (old && old.added) || now, video: !!(opts && opts.video) };
                if (opts && opts.stripped) entry.stripped = true;
                var meta = cleanMeta(opts && opts.meta) || (old && old.meta);
                if (meta) entry.meta = meta;
                if (index) index[sid] = entry;
                return saveIndex();
            }).then(function () {
                notify(sid);
                return true;
            });
        }).catch(function (/** @type {unknown} */ e) {
            console.warn("beatmap not cached:", e);
            return false;
        });
    }

    /**
     * {title, artist, creator} as short strings, or null
     * @param {unknown} m
     * @returns {OszMeta | null}
     */
    function cleanMeta(m) {
        if (!m || typeof m !== "object") return null;
        var from = /** @type {Record<string, unknown>} */ (m);
        /** @type {Record<string, string>} */
        var out = {};
        var any = false;
        ["title", "artist", "creator"].forEach(function (k) {
            var v = from[k];
            if (typeof v === "string" && v) { out[k] = v.slice(0, 200); any = true; }
        });
        return any ? out : null;
    }

    /**
     * @param {string | number} sid
     * @param {unknown} m
     */
    function setMeta(sid, m) {
        var e = index && index[sid];
        var meta = cleanMeta(m);
        if (!e || !meta) return Promise.resolve(false);
        if (e.meta && e.meta.title === meta.title && e.meta.artist === meta.artist && e.meta.creator === meta.creator)
            return Promise.resolve(false);
        e.meta = meta;
        return saveIndex().then(function () { return true; });
    }

    function clear() {
        return init().then(function (ok) {
            if (!ok) return;
            index = {};
            return /** @type {LocalForageStore} */ (store()).clear().then(function () { notify(null); });
        }).catch(function (/** @type {unknown} */ e) { console.warn("beatmap cache not cleared:", e); });
    }

    function enforceLimit() {
        return init().then(function (ok) { if (ok && index) return makeRoom(0, null); })
            .then(function () { notify(null); });
    }

    /** @type {OszCache} */
    var api = {
        init: init,
        has: has,
        get: get,
        put: put,
        setMeta: setMeta,
        remove: forget,
        clear: clear,
        usage: usage,
        limitBytes: limitBytes,
        enforceLimit: enforceLimit,
        isReady: function () { return !!index; },
        // [{sid, size, time, added, video, stripped, meta}], the most recently played first
        entries: function () {
            if (!index) return [];
            /** @type {Record<string, OszEntry>} */
            var idx = index;
            return Object.keys(idx).map(function (sid) {
                var e = idx[sid];
                return { sid: sid, size: e.size || 0, time: e.time || 0, added: e.added || e.time || 0, video: !!e.video, stripped: !!e.stripped,
                    meta: e.meta ? { title: e.meta.title, artist: e.meta.artist, creator: e.meta.creator } : null };
            }).sort(function (a, b) { return b.time - a.time; });
        },
        onChange: function (fn) {
            listeners.push(fn);
            return function () {
                var i = listeners.indexOf(fn);
                if (i !== -1) listeners.splice(i, 1);
            };
        },
    };
    window.oszCache = api;
    // pages that load localforage before this script
    init();
})();
