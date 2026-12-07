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
    // cards for set ids, in this order (each comes when its details do);
    // opts.fallback(sid) makes a card for a set whose details do not come,
    // opts.onBox(box, sid) is told of each card put in. Resolves to whether
    // each set's details came.
    function addSidsInOrder(sids, list, opts) {
        opts = opts || {};
        return Promise.all(sids.map(function (sid) {
            var slot = make("div", "card-slot");
            list.appendChild(slot);
            var holder = document.createElement("div");
            return Promise.resolve(addBeatmapSid(sid, holder)).then(function (box) {
                var ok = !!box;
                if (!box && opts.fallback) box = opts.fallback(sid);
                if (box && slot.parentNode) {
                    slot.parentNode.replaceChild(box, slot);
                    if (opts.onBox) opts.onBox(box, String(sid));
                } else if (slot.parentNode) slot.parentNode.removeChild(slot);
                return ok;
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

    // Cached: the maps kept in this browser, last played first. Select picks
    // cards (Shift picks a run of them), Delete drops them from the cache.
    function renderCached(box) {
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", "Cached Beatmaps"));
        var usage = make("span", "view-sub");
        head.appendChild(usage);
        var selectBtn = make("button", "view-action", "Select");
        selectBtn.type = "button";
        selectBtn.hidden = true;
        head.appendChild(selectBtn);
        box.appendChild(head);
        var note = make("p", "view-note");
        box.appendChild(note);
        var bar = make("div", "select-bar");
        bar.hidden = true;
        bar.innerHTML =
            '<span class="select-count" aria-live="polite"></span>' +
            '<button type="button" data-act="all">Select all</button>' +
            '<button type="button" data-act="none">Select none</button>' +
            '<span class="select-gap"></span>' +
            '<button type="button" class="danger" data-act="delete">Delete</button>' +
            '<button type="button" data-act="done">Done</button>';
        box.appendChild(bar);
        var p = listAndMore(box);
        p.more.style.display = "none";
        var gone = false;
        var cache = window.oszCache;
        if (!cache) {
            p.list.appendChild(emptyState("The beatmap cache is not available in this browser."));
            return {};
        }
        function btn(act) { return bar.querySelector('[data-act="' + act + '"]'); }
        var countEl = bar.querySelector(".select-count");
        var entries = [], pos = 0;
        var selected = new Set(), selecting = false, anchor = null;
        var armed = false, armTimer = 0;

        function paintUsage() {
            var u = cache.usage();
            usage.textContent = u.count ? u.count + (u.count === 1 ? " beatmap, " : " beatmaps, ") + formatBytes(u.bytes) : "";
        }
        function cards() { return Array.prototype.slice.call(p.list.querySelectorAll(".beatmapbox")); }
        function paintCard(b) {
            var on = selecting && selected.has(String(b.sid));
            b.classList.toggle("selected", on);
            if (selecting) b.setAttribute("aria-selected", on ? "true" : "false");
            else b.removeAttribute("aria-selected");
        }
        function disarm() {
            armed = false;
            clearTimeout(armTimer);
            btn("delete").classList.remove("armed");
            btn("delete").textContent = "Delete";
        }
        function paintBar() {
            var bytes = 0;
            selected.forEach(function (sid) { var e = cache.has(sid); if (e) bytes += e.size || 0; });
            countEl.textContent = selected.size ? selected.size + " selected, " + formatBytes(bytes) : "None selected";
            btn("delete").disabled = !selected.size;
            btn("none").disabled = !selected.size;
            btn("all").disabled = selected.size >= entries.length;
            disarm();
        }
        function paintAll() { cards().forEach(paintCard); paintBar(); }
        function setSelecting(on) {
            selecting = on;
            box.classList.toggle("selecting", on);
            bar.hidden = !on;
            selectBtn.hidden = on || !entries.length;
            if (on && typeof closeDifficultyList === "function") closeDifficultyList();
            if (!on) { selected.clear(); anchor = null; }
            paintAll();
        }
        selectBtn.onclick = function () { setSelecting(true); };
        btn("done").onclick = function () { setSelecting(false); };
        btn("all").onclick = function () {
            entries.forEach(function (e) { selected.add(e.sid); });
            paintAll();
        };
        btn("none").onclick = function () { selected.clear(); anchor = null; paintAll(); };
        // two clicks: the first arms it for a few seconds
        btn("delete").onclick = function () {
            if (!selected.size) return;
            if (!armed) {
                armed = true;
                btn("delete").classList.add("armed");
                btn("delete").textContent = "Confirm delete";
                armTimer = setTimeout(disarm, 4000);
                return;
            }
            removeSelected();
        };

        // a click on a card while selecting picks it, and does not open it
        p.list.addEventListener("click", function (e) {
            if (!selecting) return;
            var card = e.target && e.target.closest ? e.target.closest(".beatmapbox") : null;
            if (!card || !p.list.contains(card)) return;
            e.preventDefault();
            e.stopPropagation();
            var sid = String(card.sid);
            var order = entries.map(function (x) { return x.sid; });
            if (e.shiftKey && anchor !== null && order.indexOf(anchor) !== -1 && order.indexOf(sid) !== -1) {
                var a = order.indexOf(anchor), b = order.indexOf(sid);
                var on = selected.has(anchor);
                order.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (s) {
                    if (on) selected.add(s); else selected.delete(s);
                });
            } else {
                if (selected.has(sid)) selected.delete(sid); else selected.add(sid);
                anchor = sid;
            }
            paintAll();
        }, true);
        function onKey(e) {
            if (!selecting || gone || box.hidden) return;
            var t = e.target;
            if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
            if (e.key === "Escape") { e.preventDefault(); setSelecting(false); }
            else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); btn("all").onclick(); }
        }
        document.addEventListener("keydown", onKey);

        function removeSelected() {
            var sids = Array.from(selected);
            disarm();
            btn("delete").disabled = true;
            Promise.all(sids.map(function (sid) { return cache.remove(sid); })).then(function () {
                if (gone) return;
                var drop = {};
                sids.forEach(function (s) { drop[s] = true; });
                pos -= entries.slice(0, pos).filter(function (e) { return drop[e.sid]; }).length;
                entries = entries.filter(function (e) { return !drop[e.sid]; });
                cards().forEach(function (b) {
                    if (!drop[String(b.sid)]) return;
                    b.classList.add("removing");
                    setTimeout(function () { b.remove(); }, 180);
                });
                selected.clear();
                anchor = null;
                paintUsage();
                if (!entries.length) {
                    setSelecting(false);
                    setTimeout(showEmpty, 200);
                    return;
                }
                paintBar();
                p.more.style.display = pos < entries.length ? "" : "none";
                // keep a page's worth on show
                if (pos < Math.min(PAGE, entries.length)) page();
            });
        }

        // a card for a set whose details could not be had (offline, or gone
        // from the beatmap source): still there to delete
        function missingCard(sid) {
            var b = make("div", "beatmapbox missing");
            b.sid = sid;
            b.appendChild(make("div", "beatmaptitle", "Set " + sid));
            b.appendChild(make("div", "beatmapcreator", "Details unavailable"));
            var foot = make("div", "beatmapfoot");
            b.badges = make("div", "beatmapbadges");
            foot.appendChild(b.badges);
            b.appendChild(foot);
            return b;
        }
        // each card: its size, and the mark that shows it is picked
        function dress(b, sid) {
            if (!cache.has(sid)) { b.remove(); return; } // deleted while it came
            var e = cache.has(sid);
            var size = make("span", "beatmapsize", formatBytes(e.size || 0));
            (b.badges || b).appendChild(size);
            var mark = make("span", "select-mark");
            mark.setAttribute("aria-hidden", "true");
            b.appendChild(mark);
            paintCard(b);
        }
        function page() {
            var batch = entries.slice(pos, pos + PAGE).map(function (e) { return e.sid; });
            pos += batch.length;
            p.more.style.display = pos < entries.length ? "" : "none";
            addSidsInOrder(batch, p.list, { fallback: missingCard, onBox: dress });
        }
        function showEmpty() {
            if (gone) return;
            p.list.textContent = "";
            p.more.style.display = "none";
            p.list.appendChild(emptyState("No cached beatmaps",
                "Beatmaps you play are kept in this browser, so they open again without downloading.",
                { href: "#latest", text: "Browse latest beatmaps" }));
        }

        cache.init().then(function () {
            if (gone) return;
            entries = cache.entries();
            var limit = cache.limitBytes();
            paintUsage();
            note.textContent = limit > 0
                ? "Last played first, up to " + formatBytes(limit) + " kept (Settings, Beatmaps)."
                : "The beatmap cache is off. Turn it on in Settings, under Beatmaps.";
            if (!entries.length) { showEmpty(); return; }
            selectBtn.hidden = false;
            p.more.onclick = page;
            page();
        });
        return {
            dispose: function () {
                gone = true;
                clearTimeout(armTimer);
                document.removeEventListener("keydown", onKey);
            },
        };
    }

    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    // "7 Dec 14:05" (scripts/i18n.js turns it into 12月7日 14:05)
    function playTime(t) {
        var d = t ? new Date(t) : null;
        if (!d || isNaN(d)) return "-";
        var two = function (n) { return (n < 10 ? "0" : "") + n; };
        return d.getDate() + " " + MONTHS[d.getMonth()] + " " + two(d.getHours()) + ":" + two(d.getMinutes());
    }
    function isCount(n) { return typeof n === "number" && isFinite(n); }
    // History: the plays in this browser, newest first, one row each: the
    // grade, the map, the mods and when, the hit counts, pp, accuracy,
    // score and combo. Plays saved before the counts and pp were kept show
    // a dash for them.
    function renderHistory(box) {
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", "History"));
        var sub = make("span", "view-sub");
        head.appendChild(sub);
        box.appendChild(head);
        var list = make("div", "play-list");
        list.id = "history-list";
        box.appendChild(list);
        var more = make("div", "button load-more", "Load more");
        more.setAttribute("role", "button");
        more.tabIndex = 0;
        more.style.display = "none";
        box.appendChild(more);
        var gone = false;

        function row(s) {
            s = s || {};
            var r = make("div", "play");
            var grade = String(s.grade || "-");
            var g = make("div", "play-grade grade-" + grade.replace(/[^A-Za-z]/g, ""), grade);
            g.setAttribute("translate", "no");
            r.appendChild(g);
            if (s.sid) {
                var cover = make("img", "play-cover");
                cover.alt = "";
                cover.loading = "lazy";
                cover.onerror = function () { cover.remove(); };
                cover.src = getCoverUrl(s.sid);
                r.insertBefore(cover, g);
            }

            var main = make("div", "play-main");
            var title = make("a", "play-title");
            title.href = "#search?q=" + encodeURIComponent(s.sid || s.title || "");
            title.appendChild(make("span", "", s.title || "Unknown"));
            title.appendChild(make("span", "play-version", " [" + (s.version || "?") + "]"));
            main.appendChild(title);
            if (s.artist || s.creator) {
                var by = make("div", "play-by");
                if (s.artist) { var art = make("span", "play-artist", s.artist); art.setAttribute("translate", "no"); by.appendChild(art); }
                if (s.creator) by.appendChild(make("span", "play-creator", "mapped by " + s.creator));
                main.appendChild(by);
            }
            var meta = make("div", "play-meta");
            String(s.mods || "").split(/[+,\s]+/).filter(Boolean).forEach(function (m) {
                var chip = make("span", "play-mod", m);
                chip.setAttribute("translate", "no");
                meta.appendChild(chip);
            });
            if (isCount(s.stars)) meta.appendChild(make("span", "play-stars", s.stars.toFixed(2) + "★"));
            meta.appendChild(make("time", "play-time", playTime(s.time)));
            main.appendChild(meta);
            r.appendChild(main);

            var hits = make("div", "play-hits");
            [["great", "300"], ["good", "100"], ["meh", "50"], ["miss", "Miss"]].forEach(function (h) {
                var cell = make("div", "hit hit-" + h[0]);
                cell.appendChild(make("span", "hit-name", h[1]));
                cell.appendChild(make("span", "hit-count", isCount(s[h[0]]) ? String(s[h[0]]) : "-"));
                hits.appendChild(cell);
            });
            r.appendChild(hits);

            var stats = make("div", "play-stats");
            var pp = make("div", "play-pp");
            if (isCount(s.pp)) {
                pp.appendChild(document.createTextNode(s.pp.toFixed(2)));
                pp.appendChild(make("small", "", "pp"));
            } else {
                pp.textContent = "-";
                pp.classList.add("missing");
            }
            stats.appendChild(pp);
            stats.appendChild(make("div", "play-acc", s.acc || "-"));
            var line = make("div", "play-score");
            var score = Number(s.score);
            line.appendChild(make("span", "", isFinite(score) && s.score !== undefined ? score.toLocaleString("en-US") : "-"));
            if (s.combo !== undefined && s.combo !== null) {
                line.appendChild(make("span", "play-combo", s.combo + "x"));
                if (s.fc) line.appendChild(make("span", "play-fc", "FC"));
            }
            stats.appendChild(line);
            r.appendChild(stats);
            list.appendChild(r);
        }

        if (!window.localforage) {
            list.appendChild(emptyState("Play history needs local storage support."));
            return {};
        }
        window.localforage.getItem("playhistory1000", function (err, items) {
            if (gone) return;
            if (err || !items || !items.length) {
                list.appendChild(err
                    ? emptyState("Could not load play history.")
                    : emptyState("No plays yet", "Your results show up here after you play a beatmap.",
                        { href: "#latest", text: "Browse latest beatmaps" }));
                return;
            }
            var plays = items.slice().reverse();
            sub.textContent = plays.length + (plays.length === 1 ? " play" : " plays");
            var pos = 0, SIZE = 50;
            function page() {
                plays.slice(pos, pos + SIZE).forEach(row);
                pos += SIZE;
                more.style.display = pos < plays.length ? "" : "none";
            }
            more.onclick = page;
            more.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); page(); } };
            page();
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
        // the ranges: two number boxes and a slider with two handles each.
        // The slider's ends mean "any" (stars, length and BPM stop short of
        // what the boxes take: 10+ stars, 10+ minutes, 400+ BPM).
        var SLIDER = { stars: { max: 10 }, length: { max: 600, step: 5 }, bpm: { max: 400 } };
        var rangesBox = box.querySelector(".filter-ranges");
        var ranges = {};
        var slideTimer = 0;
        function runSoon() { clearTimeout(slideTimer); slideTimer = setTimeout(run, 250); }
        function setRange(key, lo, hi) {
            if (lo !== null && hi !== null && lo > hi) { var t = lo; lo = hi; hi = t; }
            if (lo === null && hi === null) delete query.ranges[key];
            else query.ranges[key] = [lo, hi];
        }
        S.RANGES.forEach(function (r) {
            var sl = SLIDER[r.key] || {};
            var c = ranges[r.key] = {
                r: r, max: sl.max !== undefined ? sl.max : r.max, step: sl.step || r.step,
                cell: make("div", "range"), inputs: [], sliders: [], dual: make("div", "dual"),
            };
            var dec = c.step < 1 ? 1 : 0;
            c.cell.dataset.key = r.key;
            var top = make("div", "range-top");
            top.appendChild(make("span", "range-name", r.key === "length" ? "Length (s)" : r.label));
            var nums = make("span", "range-nums");
            [0, 1].forEach(function (i) {
                if (i) nums.appendChild(make("span", "range-dash", "–"));
                var inp = make("input");
                inp.type = "number";
                inp.min = r.min;
                inp.max = r.max;
                inp.step = r.step;
                inp.placeholder = i ? "max" : "min";
                inp.dataset.key = r.key;
                inp.dataset.side = i;
                inp.onchange = function () {
                    var v = (query.ranges[r.key] || [null, null]).slice();
                    var n = inp.value === "" ? null : Number(inp.value);
                    v[i] = Number.isFinite(n) ? n : null;
                    setRange(r.key, v[0], v[1]);
                    paint();
                    run();
                };
                nums.appendChild(inp);
                c.inputs.push(inp);
            });
            top.appendChild(nums);
            c.cell.appendChild(top);
            [0, 1].forEach(function (i) {
                var s = make("input", i ? "hi" : "lo");
                s.type = "range";
                s.min = r.min;
                s.max = c.max;
                s.step = c.step;
                s.dataset.key = r.key;
                s.oninput = function () { slide(i); };
                s.onchange = runSoon;
                c.dual.appendChild(s);
                c.sliders.push(s);
            });
            c.cell.appendChild(c.dual);
            rangesBox.appendChild(c.cell);
            // a handle moved: the thumbs do not cross; at an end it is "any"
            function slide(i) {
                var a = Number(c.sliders[0].value), b = Number(c.sliders[1].value);
                if (i === 0 && a > b) c.sliders[0].value = a = b;
                if (i === 1 && b < a) c.sliders[1].value = b = a;
                setRange(r.key, a <= r.min ? null : Number(a.toFixed(dec)), b >= c.max ? null : Number(b.toFixed(dec)));
                paint();
            }
            // a press on the line moves the nearer handle there, and drags it
            function valueAt(x) {
                var box2 = c.dual.getBoundingClientRect();
                var f = Math.min(1, Math.max(0, (x - box2.left - 7) / Math.max(1, box2.width - 14)));
                var v = r.min + Math.round(f * (c.max - r.min) / c.step) * c.step;
                return Number(v.toFixed(dec));
            }
            c.dual.addEventListener("pointerdown", function (e) {
                if (e.target !== c.dual || e.button !== 0) return;
                e.preventDefault();
                var v = valueAt(e.clientX);
                var lo = Number(c.sliders[0].value), hi = Number(c.sliders[1].value);
                var i = lo === hi ? (v < lo ? 0 : 1) : (Math.abs(v - lo) < Math.abs(v - hi) ? 0 : 1);
                c.sliders[i].value = v;
                slide(i);
                c.sliders[i].focus();
                try { c.dual.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
                function move(ev) { c.sliders[i].value = valueAt(ev.clientX); slide(i); }
                function up() {
                    c.dual.removeEventListener("pointermove", move);
                    c.dual.removeEventListener("pointerup", up);
                    c.dual.removeEventListener("pointercancel", up);
                    runSoon();
                }
                c.dual.addEventListener("pointermove", move);
                c.dual.addEventListener("pointerup", up);
                c.dual.addEventListener("pointercancel", up);
            });
        });
        var resetLink = make("a", "filter-reset", "Reset filters");
        resetLink.setAttribute("role", "button");
        resetLink.tabIndex = 0;
        rangesBox.appendChild(resetLink);
        function paintRanges() {
            Object.keys(ranges).forEach(function (key) {
                var c = ranges[key], r = c.r;
                var v = query.ranges[key] || [null, null];
                c.inputs.forEach(function (inp, i) {
                    var x = v[i];
                    inp.value = x === null || x === undefined ? "" : String(x);
                });
                var clamp = function (x) { return Math.max(r.min, Math.min(c.max, x)); };
                var lo = v[0] === null || v[0] === undefined ? r.min : clamp(v[0]);
                var hi = v[1] === null || v[1] === undefined ? c.max : clamp(v[1]);
                if (lo > hi) { var t = lo; lo = hi; hi = t; }
                c.sliders[0].value = lo;
                c.sliders[1].value = hi;
                var span = c.max - r.min;
                c.dual.style.setProperty("--a", ((lo - r.min) / span * 100).toFixed(2) + "%");
                c.dual.style.setProperty("--b", ((hi - r.min) / span * 100).toFixed(2) + "%");
                // both handles at the top end: the low one on top, to move down
                c.sliders[0].style.zIndex = lo > r.min + span / 2 ? "3" : "1";
                c.cell.classList.toggle("set", !!query.ranges[key]);
            });
        }
        function paint() {
            input.value = query.keyword;
            sortSel.value = query.sort;
            Object.keys(LISTS).forEach(function (key) {
                box.querySelectorAll('.chips[data-key="' + key + '"] .chip').forEach(function (b) {
                    b.setAttribute("aria-pressed", query[key].indexOf(Number(b.dataset.bit)) !== -1 ? "true" : "false");
                });
            });
            paintRanges();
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
            clearTimeout(slideTimer);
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
