// SayoBot's advanced search, for the Search view (scripts/views.js).
//
// POST https://api.sayobot.cn/?post with the JSON body sent as text/plain
// (a JSON content type needs a preflight the server does not answer).
// Checked against the API in December 2026:
//   keyword   matched in the fields of `subtype` (bits below); may be empty,
//             which lists everything that passes the filters
//   mode 1    osu! standard; class: the statuses (bits below)
//   genre, language   bit = 1 << osu! id
//   stars ar od hp length bpm   [low, high], held by one difficulty (of any
//             mode); length in seconds, bpm per set. The cs range does not
//             filter by circle size, so it is left out and checked here,
//             with the others, against the osu! difficulties of each card
//             (matchesRanges).
//   no sort   results come in status groups (ranked/approved, qualified,
//             loved, then pending, WIP, graveyard), newest set first in
//             each. Other orders are made here (createSearchSource).
//   paging    the next offset is the response's endid (0 at the end): a
//             position in the server's scan, not a count of rows. At most
//             500 rows a request.
(function () {
    "use strict";
    var POST_URL = "https://api.sayobot.cn/?post";
    var MAX_ROWS = 500;

    var FIELDS = [
        { bit: 1, label: "Title" }, { bit: 2, label: "Artist" }, { bit: 4, label: "Mapper" },
        { bit: 8, label: "Difficulty name" }, { bit: 16, label: "Tags" }, { bit: 32, label: "Source" },
    ];
    // approved: the statuses of the rows each class returns (the server's
    // class 8 also lets some ranked rows through, so rows are checked)
    var STATUSES = [
        { bit: 1, label: "Ranked", approved: [1, 2] },
        { bit: 2, label: "Qualified", approved: [3] },
        { bit: 4, label: "Loved", approved: [4] },
        { bit: 8, label: "Pending", approved: [0, -1] },
        { bit: 16, label: "Graveyard", approved: [-2] },
    ];
    var GENRES = [
        { bit: 4, label: "Video Game" }, { bit: 8, label: "Anime" }, { bit: 16, label: "Rock" },
        { bit: 32, label: "Pop" }, { bit: 512, label: "Hip Hop" }, { bit: 1024, label: "Electronic" },
        { bit: 2048, label: "Metal" }, { bit: 4096, label: "Classical" }, { bit: 8192, label: "Folk" },
        { bit: 16384, label: "Jazz" }, { bit: 128, label: "Novelty" }, { bit: 64, label: "Other" },
        { bit: 2, label: "Unspecified" },
    ];
    var LANGUAGES = [
        { bit: 4, label: "English" }, { bit: 8, label: "Japanese" }, { bit: 16, label: "Chinese" },
        { bit: 64, label: "Korean" }, { bit: 32, label: "Instrumental" }, { bit: 128, label: "French" },
        { bit: 256, label: "German" }, { bit: 512, label: "Swedish" }, { bit: 1024, label: "Spanish" },
        { bit: 2048, label: "Italian" }, { bit: 4096, label: "Russian" }, { bit: 8192, label: "Polish" },
        { bit: 16384, label: "Other" }, { bit: 2, label: "Unspecified" },
    ];
    // key: the body's (and the address's) name; min/max: the inputs' bounds
    var RANGES = [
        { key: "stars", label: "Stars", min: 0, max: 15, step: 0.1 },
        { key: "ar", label: "AR", min: 0, max: 11, step: 0.1 },
        { key: "od", label: "OD", min: 0, max: 11, step: 0.1 },
        { key: "cs", label: "CS", min: 0, max: 10, step: 0.1 },
        { key: "hp", label: "HP", min: 0, max: 10, step: 0.1 },
        { key: "length", label: "Length", min: 0, max: 3600, step: 1 },
        { key: "bpm", label: "BPM", min: 0, max: 1000, step: 1 },
    ];
    var SORTS = [
        { id: "newest", label: "Newest" },
        { id: "plays", label: "Most played" },
        { id: "favourites", label: "Most favourited" },
        { id: "hardest", label: "Highest difficulty" },
        { id: "easiest", label: "Lowest difficulty" },
    ];
    // most played / favourited: sorted here from this many matches at most
    var SORT_WINDOW = 3000;
    // hardest / easiest: star ranges asked for one after another
    var STAR_STEP = 0.5, STAR_TOP = 10;
    // the ranges are widened this much on the server (its values are floats)
    var SLACK = 0.05;

    function sumBits(list) {
        var s = 0;
        for (var i = 0; i < (list || []).length; ++i) s += Number(list[i]) || 0;
        return s;
    }

    // The query as the view keeps it: {keyword, fields: [bits], statuses,
    // genres, languages, ranges: {stars: [lo, hi], ...}, sort}. A range side
    // left empty is null.
    function emptyQuery() {
        return { keyword: "", fields: [], statuses: [], genres: [], languages: [], ranges: {}, sort: "newest" };
    }

    // query <-> the address after #search? (q, in, st, g, l, sort, and a
    // "lo-hi" pair per range; a missing side is empty: "5-" is 5 and up)
    function bitsParam(list) { return (list || []).join("."); }
    function parseBits(v, allowed) {
        if (!v) return [];
        var ok = {};
        allowed.forEach(function (a) { ok[a.bit] = true; });
        return v.split(".").map(Number).filter(function (b, i, arr) { return ok[b] && arr.indexOf(b) === i; });
    }
    function num(v) {
        if (v === null || v === undefined || v === "") return null;
        var n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    function queryToParams(q) {
        var p = new URLSearchParams();
        if (q.keyword) p.set("q", q.keyword);
        if (q.fields && q.fields.length) p.set("in", bitsParam(q.fields));
        if (q.statuses && q.statuses.length) p.set("st", bitsParam(q.statuses));
        if (q.genres && q.genres.length) p.set("g", bitsParam(q.genres));
        if (q.languages && q.languages.length) p.set("l", bitsParam(q.languages));
        RANGES.forEach(function (r) {
            var v = q.ranges && q.ranges[r.key];
            if (!v || (v[0] === null && v[1] === null)) return;
            p.set(r.key, (v[0] === null ? "" : v[0]) + "-" + (v[1] === null ? "" : v[1]));
        });
        if (q.sort && q.sort !== "newest") p.set("sort", q.sort);
        return p;
    }
    function paramsToQuery(p) {
        var q = emptyQuery();
        q.keyword = (p.get("q") || "").trim();
        q.fields = parseBits(p.get("in"), FIELDS);
        q.statuses = parseBits(p.get("st"), STATUSES);
        q.genres = parseBits(p.get("g"), GENRES);
        q.languages = parseBits(p.get("l"), LANGUAGES);
        RANGES.forEach(function (r) {
            var v = p.get(r.key);
            if (!v || v.indexOf("-") === -1) return;
            var i = v.indexOf("-");
            var lo = num(v.slice(0, i)), hi = num(v.slice(i + 1));
            if (lo === null && hi === null) return;
            q.ranges[r.key] = [lo, hi];
        });
        var sort = p.get("sort");
        if (SORTS.some(function (s) { return s.id === sort; })) q.sort = sort;
        return q;
    }

    // [lo, hi] with the empty sides filled from the bounds, or null when the
    // range is the whole span (no filter)
    function rangeOf(q, key) {
        var v = q.ranges && q.ranges[key];
        if (!v) return null;
        var def = RANGES.filter(function (r) { return r.key === key; })[0];
        var lo = v[0] === null ? def.min : v[0];
        var hi = v[1] === null ? Infinity : v[1];
        if (lo > hi) { var t = lo; lo = hi; hi = t; }
        if (lo <= def.min && hi === Infinity) return null;
        return [lo, hi];
    }

    // The POST body for one request. starBand narrows the stars range (the
    // hardest/easiest orders); classBit asks for one status only (newest).
    function requestBody(q, offset, limit, opts) {
        opts = opts || {};
        var body = {
            cmd: "beatmaplist", type: "search", keyword: q.keyword || "",
            offset: offset || 0, limit: Math.min(MAX_ROWS, limit || 20), mode: 1,
        };
        var sub = sumBits(q.fields);
        if (sub) body.subtype = sub;
        var cls = opts.classBit || sumBits(q.statuses);
        if (cls) body["class"] = cls;
        var g = sumBits(q.genres), l = sumBits(q.languages);
        if (g) body.genre = g;
        if (l) body.language = l;
        ["stars", "ar", "od", "hp", "length", "bpm"].forEach(function (key) {
            var r = rangeOf(q, key);
            if (key === "stars" && opts.starBand) {
                var b = opts.starBand;
                r = r ? [Math.max(r[0], b[0]), Math.min(r[1], b[1])] : b;
            }
            if (!r) return;
            var hi = r[1] === Infinity ? 99999 : r[1];
            body[key] = [Math.max(0, r[0] - SLACK), hi + SLACK];
        });
        return body;
    }

    // Does one osu! difficulty of the set hold every range the user set?
    // diffs: the card's difficulties (star, AR, OD, CS, HP, length, BPM; a
    // value the provider did not give passes). setBpm: the set's BPM.
    function matchesRanges(q, diffs, setBpm) {
        var keys = [["stars", "star"], ["ar", "AR"], ["od", "OD"], ["cs", "CS"], ["hp", "HP"], ["length", "length"], ["bpm", "BPM"]];
        var active = keys.map(function (k) { return [k[1], rangeOf(q, k[0])]; }).filter(function (k) { return k[1]; });
        if (!active.length) return true;
        if (!diffs || !diffs.length) return true; // nothing to check against
        return diffs.some(function (d) {
            return active.every(function (k) {
                var v = d[k[0]];
                if (k[0] === "BPM" && (v === undefined || v === null)) v = setBpm;
                v = Number(v);
                if (!Number.isFinite(v)) return true;
                return v >= k[1][0] - SLACK && v <= k[1][1] + SLACK;
            });
        });
    }

    function statusAllowed(q, approved) {
        if (!q.statuses || !q.statuses.length) return true;
        return STATUSES.some(function (s) {
            return q.statuses.indexOf(s.bit) !== -1 && s.approved.indexOf(Number(approved)) !== -1;
        });
    }

    function post(body, fetchImpl) {
        var f = fetchImpl || window.fetch.bind(window);
        return f(POST_URL, { method: "POST", body: JSON.stringify(body) }).then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json();
        }).then(function (json) {
            var rows = (json && Array.isArray(json.data)) ? json.data : [];
            var endid = json ? Number(json.endid) || 0 : 0;
            return { rows: rows, next: endid > 0 && rows.length ? endid : 0 };
        });
    }

    // A page source for the query: next(size) -> Promise<{rows, done, note}>.
    // rows are SayoBot list rows, each set once, ready for the cards.
    //   newest      one cursor per status, merged by set id (newest first)
    //   plays, favourites   up to SORT_WINDOW matches, sorted here; note says
    //               so when there were more
    //   hardest, easiest    the stars range in steps of STAR_STEP, each set
    //               where it first comes
    function createSearchSource(q, fetchImpl) {
        var seen = {};
        function fresh(rows) {
            return rows.filter(function (r) {
                if (!r || r.sid === undefined || seen[r.sid]) return false;
                if (!(Number(r.modes) & 1) && r.modes !== undefined) return false;
                if (!statusAllowed(q, r.approved)) return false;
                seen[r.sid] = true;
                return true;
            });
        }
        var sort = q.sort || "newest";
        if (sort === "plays" || sort === "favourites") return windowSource(q, fetchImpl, sort, fresh);
        if (sort === "hardest" || sort === "easiest") return bandSource(q, fetchImpl, sort === "hardest", fresh);
        return mergeSource(q, fetchImpl, fresh);
    }

    function mergeSource(q, fetchImpl, fresh) {
        var bits = q.statuses && q.statuses.length ? q.statuses.slice() : STATUSES.map(function (s) { return s.bit; });
        // one status: the server's own order is already newest first
        var streams = bits.map(function (bit) { return { bit: bit, buf: [], next: 0, done: false }; });
        function fill(s, size) {
            if (s.done || s.buf.length) return Promise.resolve();
            var body = requestBody(q, s.next, size, { classBit: streams.length > 1 ? s.bit : 0 });
            return post(body, fetchImpl).then(function (r) {
                // rows of another status (the server's class 8 lets some
                // through) come with their own stream
                var mine = STATUSES.filter(function (x) { return x.bit === s.bit; })[0];
                s.buf = streams.length > 1 && mine
                    ? r.rows.filter(function (row) { return mine.approved.indexOf(Number(row.approved)) !== -1; })
                    : r.rows;
                s.next = r.next;
                if (!r.next) s.done = true;
                // a page that matched nothing but goes on: ask again later
            });
        }
        return {
            next: function (size) {
                var out = [];
                var rounds = 0;
                function step() {
                    var need = streams.filter(function (s) { return !s.buf.length && !s.done; });
                    return Promise.all(need.map(function (s) { return fill(s, size); })).then(function () {
                        rounds++;
                        while (out.length < size) {
                            var live = streams.filter(function (s) { return s.buf.length || !s.done; });
                            if (!live.length) break;
                            // a stream still to be asked could hold a newer set
                            if (live.some(function (s) { return !s.buf.length; })) break;
                            var best = live[0];
                            live.forEach(function (s) { if (Number(s.buf[0].sid) > Number(best.buf[0].sid)) best = s; });
                            out = out.concat(fresh([best.buf.shift()]));
                        }
                        var done = streams.every(function (s) { return s.done && !s.buf.length; });
                        if (out.length < size && !done && rounds < 6) return step();
                        return { rows: out, done: done };
                    });
                }
                return step();
            },
        };
    }

    function windowSource(q, fetchImpl, sort, fresh) {
        var all = null, pos = 0, more = false;
        var key = sort === "plays" ? "play_count" : "favourite_count";
        function load() {
            var rows = [], offset = 0;
            function more1() {
                return post(requestBody(q, offset, MAX_ROWS), fetchImpl).then(function (r) {
                    rows = rows.concat(fresh(r.rows));
                    offset = r.next;
                    if (offset && rows.length < SORT_WINDOW) return more1();
                    more = !!offset;
                });
            }
            return more1().then(function () {
                rows.sort(function (a, b) { return (Number(b[key]) || 0) - (Number(a[key]) || 0) || Number(b.sid) - Number(a.sid); });
                all = rows;
            });
        }
        return {
            next: function (size) {
                return (all ? Promise.resolve() : load()).then(function () {
                    var rows = all.slice(pos, pos + size);
                    pos += rows.length;
                    return {
                        rows: rows, done: pos >= all.length,
                        note: more ? "Sorted among the " + all.length + " newest matches. A keyword or filters narrow it down." : "",
                    };
                });
            },
        };
    }

    function bandSource(q, fetchImpl, down, fresh) {
        var user = rangeOf(q, "stars") || [0, Infinity];
        var bands = [];
        var top = Math.min(STAR_TOP, user[1] === Infinity ? STAR_TOP : Math.ceil(user[1] / STAR_STEP) * STAR_STEP);
        if (user[1] > STAR_TOP) bands.push([STAR_TOP, user[1] === Infinity ? Infinity : user[1]]);
        for (var hi = top; hi > user[0]; hi -= STAR_STEP) {
            bands.push([Math.max(user[0], hi - STAR_STEP), Math.min(hi, user[1])]);
        }
        if (!down) bands.reverse();
        var b = 0, offset = 0;
        return {
            next: function (size) {
                var out = [], asked = 0;
                function step() {
                    if (b >= bands.length || out.length >= size || asked >= 6) {
                        return Promise.resolve({ rows: out, done: b >= bands.length });
                    }
                    asked++;
                    var band = bands[b];
                    return post(requestBody(q, offset, size, { starBand: [band[0], band[1] === Infinity ? 99999 : band[1]] }), fetchImpl).then(function (r) {
                        out = out.concat(fresh(r.rows));
                        if (r.next) offset = r.next;
                        else { b++; offset = 0; }
                        return step();
                    });
                }
                return step();
            },
        };
    }

    window.sayoSearch = {
        FIELDS: FIELDS, STATUSES: STATUSES, GENRES: GENRES, LANGUAGES: LANGUAGES, RANGES: RANGES, SORTS: SORTS,
        emptyQuery: emptyQuery,
        queryToParams: queryToParams,
        paramsToQuery: paramsToQuery,
        requestBody: requestBody,
        matchesRanges: matchesRanges,
        rangeOf: rangeOf,
        createSource: createSearchSource,
    };
})();
