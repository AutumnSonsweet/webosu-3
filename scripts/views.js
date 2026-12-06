// The site as one page (index.html). Home, Latest, Popular, Search,
// Favourites, Cached, History and FAQ are views switched in place, so the
// game scripts, skin and hitsounds load once, and Home, the lists and the
// search keep their cards and scroll position when you come back to them.
// The view is in the address (#latest, #search?q=...): Back, Forward and
// links work, and the old pages (latest.html...) forward here.
(function () {
    "use strict";
    var root = document.getElementById("views");
    if (!root) return;
    var HOME_CARDS = 8; // two rows of the four a row holds at most
    var PAGE = 20;

    // ---- small helpers ----
    function make(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    // an empty list: a heading, a line of help and maybe a link
    function emptyState(title, text, link) {
        var box = make("div", "empty-state");
        box.appendChild(make("strong", "", title));
        if (text) box.appendChild(make("p", "", text));
        if (link) {
            var a = make("a", "", link.text);
            a.href = link.href;
            box.appendChild(a);
        }
        return box;
    }
    function listAndMore(box) {
        var list = make("div", "beatmap-list");
        var more = make("div", "button load-more", "Load more");
        more.setAttribute("role", "button");
        more.tabIndex = 0;
        box.appendChild(list);
        box.appendChild(more);
        return { list: list, more: more };
    }
    // cards for set ids, in this order (each comes when its details do)
    function addSidsInOrder(sids, list) {
        return Promise.all(sids.map(function (sid) {
            var slot = make("div", "card-slot");
            list.appendChild(slot);
            var holder = document.createElement("div");
            return Promise.resolve(addBeatmapSid(sid, holder)).then(function (box) {
                if (box && slot.parentNode) slot.parentNode.replaceChild(box, slot);
                else if (slot.parentNode) slot.parentNode.removeChild(slot);
                return !!box;
            });
        }));
    }
    function readLiked(cb) {
        if (Array.isArray(window.liked_sid_set)) { cb(null, window.liked_sid_set.slice()); return; }
        if (!window.localforage) { cb(new Error("no storage")); return; }
        window.localforage.getItem("likedsidset", function (err, val) {
            if (err) { cb(err); return; }
            cb(null, normalizeLikedList(val));
        });
    }

    // ---- the views ----
    // render(box, params) builds the view in box and may return
    //   { show(params), dispose() }: show runs each time it comes back
    //   (kept views), dispose when it goes (views built afresh each time)
    var VIEWS = {
        home: { title: "WebOsu 3.0!", keep: true, render: renderHome },
        latest: { title: "Latest Beatmaps", keep: true, render: function (box) { return renderKind(box, "latest"); } },
        popular: { title: "Popular Beatmaps", keep: true, render: function (box) { return renderKind(box, "popular"); } },
        search: { title: "Search beatmaps", keep: true, render: renderSearch },
        favourites: { title: "Favourites", keep: false, render: renderFavourites },
        cached: { title: "Cached Beatmaps", keep: false, render: renderCached },
        history: { title: "History", keep: false, render: renderHistory },
        faq: { title: "FAQ", keep: true, render: renderFaq },
    };

    function renderHome(box) {
        function section(title, more, key) {
            return '<div class="index-area"><div class="section-head"><h2>' + title + "</h2>" + more +
                '</div><hr /><div class="beatmap-list" data-list="' + key + '"></div></div>';
        }
        box.innerHTML =
            section("Random Beatmaps", '<a class="more" role="button" tabindex="0" data-act="shuffle">Shuffle ⟳</a>', "random") +
            section("Latest Beatmaps", '<a href="#latest" class="more">View more →</a>', "new") +
            section("Popular Beatmaps", '<a href="#popular" class="more">View more →</a>', "hot") +
            section("Favourited Beatmaps", '<a href="#favourites" class="more">View more →</a>', "liked");
        function list(key) { return box.querySelector('[data-list="' + key + '"]'); }
        function stdOnly(t) { return (t.modes & 1) != 0; }
        addBeatmapKind("latest", list("new"), { limit: 30, filter: stdOnly, maxsize: HOME_CARDS });
        function shuffle() {
            var l = list("random");
            var randstart = Math.floor(Math.random() * 20000);
            addBeatmapKind("random", l, {
                limit: 20, offset: randstart, maxsize: HOME_CARDS,
                // the old cards go when the new list has come
                filter: function (t) { while (l.firstChild) l.removeChild(l.firstChild); return stdOnly(t); },
            });
        }
        var shuffleBtn = box.querySelector('[data-act="shuffle"]');
        shuffleBtn.onclick = shuffle;
        shuffleBtn.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); shuffle(); } };
        shuffle();
        addBeatmapKind("popular", list("hot"), { limit: HOME_CARDS });
        // favourites: again when they changed since
        var likedShown = null;
        function liked() {
            readLiked(function (err, sids) {
                var l = list("liked");
                if (err) { l.textContent = "Could not get liked beatmaps."; return; }
                sids = sids.filter(function (x) { return x || x === 0; }).reverse().slice(0, HOME_CARDS);
                var key = sids.join(",");
                if (key === likedShown) return;
                likedShown = key;
                l.textContent = "";
                if (!sids.length) { l.textContent = "Heart any beatmap to add them here."; return; }
                addSidsInOrder(sids, l);
            });
        }
        liked();
        return { show: liked };
    }

    function renderKind(box, kind) {
        var p = listAndMore(box);
        var pager = createBeatmapPager(p.list, p.more, function (off) { return buildListUrl(kind, off, { limit: PAGE }); });
        pager.loadMore();
        return { dispose: pager.dispose };
    }

    function renderFavourites(box) {
        var p = listAndMore(box);
        var gone = false;
        p.more.style.display = "none";
        readLiked(function (err, sids) {
            if (gone) return;
            if (err) { p.list.textContent = "Error loading liked beatmap list. Please reload."; return; }
            var seen = {};
            sids = sids.filter(function (sid) {
                if (!sid && sid !== 0) return false;
                var k = String(sid);
                if (seen[k]) return false;
                seen[k] = true;
                return true;
            }).reverse(); // newest favourites first
            if (!sids.length) {
                p.list.appendChild(emptyState("No favourites yet", "Tap the heart on a beatmap card to keep it here.",
                    { href: "#latest", text: "Browse latest beatmaps" }));
                return;
            }
            var pos = 0, failed = 0;
            function page() {
                var batch = sids.slice(pos, pos + PAGE);
                pos += batch.length;
                p.more.style.display = pos < sids.length ? "" : "none";
                addSidsInOrder(batch, p.list).then(function (oks) {
                    failed += oks.filter(function (ok) { return !ok; }).length;
                    if (pos >= sids.length && failed && !gone) {
                        p.list.appendChild(make("div", "", failed + " favourited map(s) could not be loaded (deleted or network error)."));
                    }
                });
            }
            p.more.onclick = page;
            page();
        });
        return { dispose: function () { gone = true; } };
    }

    function renderCached(box) {
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", "Cached Beatmaps"));
        var usage = make("span", "view-sub");
        head.appendChild(usage);
        box.appendChild(head);
        var note = make("p", "view-note");
        box.appendChild(note);
        var p = listAndMore(box);
        p.more.style.display = "none";
        var gone = false;
        var cache = window.oszCache;
        if (!cache) {
            p.list.appendChild(emptyState("The beatmap cache is not available in this browser."));
            return {};
        }
        cache.init().then(function () {
            if (gone) return;
            var entries = cache.entries();
            var limit = cache.limitBytes();
            var u = cache.usage();
            usage.textContent = u.count ? u.count + (u.count === 1 ? " beatmap, " : " beatmaps, ") + formatBytes(u.bytes) : "";
            note.textContent = limit > 0
                ? "Last played first, up to " + formatBytes(limit) + " kept (Settings, Beatmaps)."
                : "The beatmap cache is off. Turn it on in Settings, under Beatmaps.";
            if (!entries.length) {
                p.list.appendChild(emptyState("No cached beatmaps",
                    "Beatmaps you play are kept in this browser, so they open again without downloading.",
                    { href: "#latest", text: "Browse latest beatmaps" }));
                return;
            }
            var pos = 0;
            function page() {
                var batch = entries.slice(pos, pos + PAGE).map(function (e) { return e.sid; });
                pos += batch.length;
                p.more.style.display = pos < entries.length ? "" : "none";
                addSidsInOrder(batch, p.list);
            }
            p.more.onclick = page;
            page();
        });
        return { dispose: function () { gone = true; } };
    }

    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    // "7 Dec 14:05" (scripts/i18n.js turns it into 12月7日 14:05)
    function playTime(t) {
        var d = t ? new Date(t) : null;
        if (!d || isNaN(d)) return "-";
        var two = function (n) { return (n < 10 ? "0" : "") + n; };
        return d.getDate() + " " + MONTHS[d.getMonth()] + " " + two(d.getHours()) + ":" + two(d.getMinutes());
    }
    function renderHistory(box) {
        var wrap = make("div", "table-scroll");
        wrap.innerHTML = "<table><thead><tr><td>Player</td><td>Beatmap</td><td>Combo</td><td>Score</td>" +
            "<td>Accuracy</td><td>Mods</td><td>Time</td></tr></thead><tbody id=\"history-list\"></tbody></table>";
        box.appendChild(wrap);
        var tbody = wrap.querySelector("tbody");
        var gone = false;
        function row(summary) {
            summary = summary || {};
            var tr = make("tr");
            function td(content) {
                var cell = make("td");
                if (content && content.tagName) cell.appendChild(content);
                else cell.textContent = (content === undefined || content === null) ? "-" : content;
                tr.appendChild(cell);
            }
            td("You");
            var title = make("a", "", (summary.title || "Unknown") + " [" + (summary.version || "?") + "]");
            title.href = "#search?q=" + encodeURIComponent(summary.sid || summary.title || "");
            td(title);
            td(summary.combo);
            td(summary.score);
            td(summary.acc ? (summary.acc + (summary.grade ? " (" + summary.grade + ")" : "")) : (summary.grade || "-"));
            td(summary.mods);
            td(playTime(summary.time));
            tbody.appendChild(tr);
        }
        if (!window.localforage) {
            tbody.textContent = "Play history needs local storage support.";
            return {};
        }
        window.localforage.getItem("playhistory1000", function (err, items) {
            if (gone) return;
            if (err || !items || !items.length) {
                // the column names alone, over no rows, look broken
                wrap.hidden = true;
                box.appendChild(err
                    ? emptyState("Could not load play history.")
                    : emptyState("No plays yet", "Your results show up here after you play a beatmap.",
                        { href: "#latest", text: "Browse latest beatmaps" }));
                return;
            }
            items.slice().reverse().forEach(row);
        });
        return { dispose: function () { gone = true; } };
    }

    function renderFaq(box) {
        var t = document.getElementById("faq-template");
        if (t && t.content) box.appendChild(document.importNode(t.content, true));
        return {};
    }

    // ---- search (SayoBot's advanced search, scripts/sayosearch.js) ----
    function renderSearch(box, params) {
        var S = window.sayoSearch;
        var query = S.paramsToQuery(params);
        box.innerHTML =
            '<form class="search-bar" role="search">' +
            '<input type="search" class="search-q" name="q" placeholder="Title, artist, mapper, tags or set ID" autocomplete="off" />' +
            '<button type="submit" class="search-go">Search</button>' +
            '<label class="search-sort"><span>Sort</span><select></select></label>' +
            // phones: the filters fold away under this
            '<button type="button" class="filters-toggle" aria-expanded="false"><span>Filters</span>' +
            '<span class="filter-count" translate="no"></span></button>' +
            "</form>" +
            '<div class="search-filters">' +
            '<div class="filter-row"><span class="filter-name">Search in</span><div class="chips" data-key="fields"></div></div>' +
            '<div class="filter-row"><span class="filter-name">Status</span><div class="chips" data-key="statuses"></div></div>' +
            '<div class="filter-row"><span class="filter-name">Genre</span><div class="chips" data-key="genres"></div></div>' +
            '<div class="filter-row"><span class="filter-name">Language</span><div class="chips" data-key="languages"></div></div>' +
            '<div class="filter-ranges"></div>' +
            '<a class="filter-reset" role="button" tabindex="0">Reset filters</a>' +
            "</div>" +
            '<p class="search-note" hidden></p>';
        var p = listAndMore(box);
        box.classList.add("filters-folded");
        var toggle = box.querySelector(".filters-toggle");
        toggle.onclick = function () {
            var folded = box.classList.toggle("filters-folded");
            toggle.setAttribute("aria-expanded", folded ? "false" : "true");
        };
        var input = box.querySelector(".search-q");
        var sortSel = box.querySelector(".search-sort select");
        var note = box.querySelector(".search-note");
        S.SORTS.forEach(function (s) {
            var o = make("option", "", s.label);
            o.value = s.id;
            sortSel.appendChild(o);
        });
        // the chip rows: none pressed is "any"
        var LISTS = { fields: S.FIELDS, statuses: S.STATUSES, genres: S.GENRES, languages: S.LANGUAGES };
        Object.keys(LISTS).forEach(function (key) {
            var row = box.querySelector('.chips[data-key="' + key + '"]');
            LISTS[key].forEach(function (item) {
                var b = make("button", "chip", item.label);
                b.type = "button";
                b.dataset.bit = item.bit;
                // the statuses are osu!'s words
                if (key === "statuses") b.setAttribute("translate", "no");
                b.onclick = function () {
                    var list = query[key];
                    var i = list.indexOf(item.bit);
                    if (i === -1) list.push(item.bit); else list.splice(i, 1);
                    paint();
                    run();
                };
                row.appendChild(b);
            });
        });
        var rangesBox = box.querySelector(".filter-ranges");
        S.RANGES.forEach(function (r) {
            var lab = make("label", "range");
            lab.appendChild(make("span", "range-name", r.key === "length" ? "Length (s)" : r.label));
            ["lo", "hi"].forEach(function (side, i) {
                if (i) lab.appendChild(make("span", "range-dash", "–"));
                var inp = make("input");
                inp.type = "number";
                inp.min = r.min;
                inp.max = r.max;
                inp.step = r.step;
                inp.placeholder = i ? "max" : "min";
                inp.dataset.key = r.key;
                inp.dataset.side = i;
                inp.onchange = function () {
                    var v = query.ranges[r.key] || [null, null];
                    var n = inp.value === "" ? null : Number(inp.value);
                    v[i] = Number.isFinite(n) ? n : null;
                    if (v[0] === null && v[1] === null) delete query.ranges[r.key];
                    else query.ranges[r.key] = v;
                    paint();
                    run();
                };
                lab.appendChild(inp);
            });
            rangesBox.appendChild(lab);
        });
        function paint() {
            input.value = query.keyword;
            sortSel.value = query.sort;
            Object.keys(LISTS).forEach(function (key) {
                box.querySelectorAll('.chips[data-key="' + key + '"] .chip').forEach(function (b) {
                    b.setAttribute("aria-pressed", query[key].indexOf(Number(b.dataset.bit)) !== -1 ? "true" : "false");
                });
            });
            rangesBox.querySelectorAll("input").forEach(function (inp) {
                var v = query.ranges[inp.dataset.key];
                var x = v ? v[Number(inp.dataset.side)] : null;
                inp.value = x === null || x === undefined ? "" : String(x);
            });
            var n = query.fields.length + query.statuses.length + query.genres.length + query.languages.length +
                Object.keys(query.ranges).length;
            box.querySelector(".filter-count").textContent = n ? " " + n : "";
        }

        var source = null, sid = null, sidShown = null;
        var pager = createBeatmapPager(p.list, p.more, null, PAGE, function (isCancelled) {
            // a number: the set with that id first, then the sets that have
            // the number in their names
            var first = Promise.resolve(null);
            if (sid !== null) {
                var one = sid;
                sid = null;
                first = Promise.resolve(addBeatmapSid(one, p.list)).then(function (b) {
                    if (b && isCancelled()) b.remove();
                    else if (b) { sidShown = String(one); checkCard(b); }
                    return b;
                });
            }
            var src = source;
            return first.then(function () { return src.next(PAGE); }).then(function (r) {
                if (isCancelled()) return { count: 0, end: false };
                if (r.note) { note.textContent = r.note; note.hidden = false; }
                var rows = sidShown === null ? r.rows : r.rows.filter(function (row) { return String(row.sid) !== sidShown; });
                return renderBeatmapRows(rows, p.list, checkCard).then(function (n) {
                    if (r.done && !p.list.querySelector(".beatmapbox") && !isCancelled()) {
                        p.list.appendChild(emptyState("No beatmaps match.", "Try fewer filters or another keyword."));
                    }
                    return { count: n, end: r.done };
                });
            }, function (e) {
                console.error("search failed:", e);
                return { count: -1, end: false };
            });
        });
        // A card waits (dimmed) for its difficulties when ranges are set, and
        // goes if no osu! difficulty holds them all.
        var RANGE_KEYS = S.RANGES.map(function (r) { return r.key; });
        function checkCard(box) {
            var q = query;
            if (!RANGE_KEYS.some(function (k) { return S.rangeOf(q, k); })) return;
            box.classList.add("checking");
            box.onDetails = function (diffs) {
                box.classList.remove("checking");
                if (!S.matchesRanges(q, diffs)) box.remove();
            };
        }

        var timer = 0;
        // the query in the address, without a new history entry
        function syncHash() {
            var params = S.queryToParams(query).toString();
            var hash = "#search" + (params ? "?" + params : "");
            if (location.hash !== hash) history.replaceState(history.state, "", hash);
        }
        function run() {
            clearTimeout(timer);
            syncHash();
            note.hidden = true;
            sid = /^\d{1,9}$/.test(query.keyword) ? query.keyword : null;
            sidShown = null;
            source = S.createSource(query);
            pager.reset();
        }
        box.querySelector(".search-bar").onsubmit = function (e) {
            e.preventDefault();
            query.keyword = input.value.trim();
            run();
        };
        input.oninput = function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
                var k = input.value.trim();
                if (k !== query.keyword) { query.keyword = k; run(); }
            }, 600);
        };
        sortSel.onchange = function () { query.sort = sortSel.value; run(); };
        var reset = box.querySelector(".filter-reset");
        reset.onclick = function () {
            var keep = { keyword: query.keyword, sort: query.sort };
            query = S.emptyQuery();
            query.keyword = keep.keyword;
            query.sort = keep.sort;
            paint();
            run();
        };
        reset.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reset.onclick(); } };
        paint();
        run();
        return {
            // the Search link (#search) comes back to the search as it was;
            // a link with a query (#search?q=..., from History) runs that
            show: function (params2) {
                if (!Array.from(params2.keys()).length) { syncHash(); return; }
                var q2 = S.paramsToQuery(params2);
                if (S.queryToParams(q2).toString() === S.queryToParams(query).toString()) return;
                query = q2;
                paint();
                run();
            },
            dispose: pager.dispose,
            focus: function () { input.focus(); },
        };
    }

    // ---- the router ----
    var OLD_PAGES = {
        "latest.html": "latest", "popular.html": "popular", "genres.html": "search", "search.html": "search",
        "favourites.html": "favourites", "history.html": "history", "faq.html": "faq",
    };
    var states = {}; // name -> { box, api, scroll }
    var current = null;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";

    // The page scrolls in <body> (style/main.css gives html and body the
    // window's height), or in the window where that changes.
    function getScroll() {
        return Math.max(window.scrollY || 0, document.body.scrollTop || 0);
    }
    function setScroll(y) {
        document.body.scrollTop = y;
        window.scrollTo(0, y);
    }

    function parse(hash) {
        var h = (hash || "").replace(/^#\/?/, "");
        var i = h.indexOf("?");
        var name = (i === -1 ? h : h.slice(0, i)) || "home";
        if (!VIEWS[name]) name = "home";
        return { name: name, params: new URLSearchParams(i === -1 ? "" : h.slice(i + 1)) };
    }

    function markNav(name) {
        var links = document.querySelectorAll("#main-nav .topbar-links a");
        for (var i = 0; i < links.length; ++i) {
            var href = links[i].getAttribute("href") || "";
            var target = href.indexOf("#") === -1 ? "home" : parse(href.slice(href.indexOf("#"))).name;
            if (target === name) links[i].setAttribute("aria-current", "page");
            else links[i].removeAttribute("aria-current");
        }
    }

    function show() {
        var r = parse(location.hash);
        var def = VIEWS[r.name];
        if (current && current.name === r.name) {
            // same view, new address (a search from History)
            if (current.api && current.api.show) current.api.show(r.params);
            return;
        }
        if (typeof closeDifficultyList === "function") closeDifficultyList();
        if (current) {
            current.scroll = getScroll();
            if (VIEWS[current.name].keep) current.box.hidden = true;
            else {
                if (current.api && current.api.dispose) current.api.dispose();
                current.box.remove();
                delete states[current.name];
            }
        }
        var st = states[r.name];
        if (st) {
            st.box.hidden = false;
            if (st.api && st.api.show) st.api.show(r.params);
        } else {
            var box = make("section", "view view-" + r.name);
            box.dataset.view = r.name;
            root.appendChild(box);
            st = states[r.name] = { name: r.name, box: box, api: null, scroll: 0 };
            try { st.api = def.render(box, r.params) || {}; } catch (e) { console.error("view " + r.name + ":", e); st.api = {}; }
        }
        current = st;
        markNav(r.name);
        document.title = r.name === "home" ? "WebOsu 3.0!" : def.title + " - WebOsu 3.0!";
        setScroll(st.scroll || 0);
    }

    // The address of a link, as a view of this page (index.html#x, the old
    // pages, or #x), or null for anything else.
    function viewHash(url) {
        if (url.origin !== location.origin) return null;
        var dir = function (p) { return p.slice(0, p.lastIndexOf("/") + 1); };
        if (dir(url.pathname) !== dir(location.pathname)) return null;
        var file = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
        if (file === "" || file === "index.html") {
            if (url.pathname === location.pathname || url.hash) return url.hash || "#home";
            return "#home";
        }
        var view = OLD_PAGES[file];
        if (!view) return null;
        var q = url.searchParams.get("q");
        return "#" + view + (view === "search" && q ? "?q=" + encodeURIComponent(q) : "");
    }
    document.addEventListener("click", function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
        if (!a || (a.target && a.target !== "_self")) return;
        var hash;
        try { hash = viewHash(new URL(a.getAttribute("href"), location.href)); } catch (err) { return; }
        if (hash === null) return;
        e.preventDefault();
        var target = parse(hash);
        if (target.name === "home") hash = "#home";
        // the view on show, without a query of its own: back to its top
        if (current && current.name === target.name && !Array.from(target.params.keys()).length) {
            setScroll(0);
            return;
        }
        if (location.hash === hash || (!location.hash && hash === "#home")) show();
        else location.hash = hash;
    });
    window.addEventListener("hashchange", show);

    // every view built again (the beatmap source changed in Settings)
    function refresh() {
        Object.keys(states).forEach(function (name) {
            var st = states[name];
            if (st.api && st.api.dispose) st.api.dispose();
            st.box.remove();
        });
        states = {};
        current = null;
        show();
    }

    window.webosuViews = {
        current: function () { return current ? current.name : null; },
        refresh: refresh,
    };
    show();
})();
