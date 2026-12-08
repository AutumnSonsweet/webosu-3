// The site as one page (index.html). Home, Latest, Popular, Search,
// Favourites, Local, History and FAQ are views switched in place, so the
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
    // a view's head: its name, and a button on the right
    function viewHead(box, title, action) {
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", title));
        var btn = make("button", "view-action", action);
        btn.type = "button";
        head.appendChild(btn);
        box.appendChild(head);
        return btn;
    }
    // The lists' Batch download: the button turns picking on (makePicker):
    // each card gets a tick box, a click picks it, and a bar at the bottom
    // of the screen downloads the cards picked into Local or saves them as
    // .osz files (scripts/batchdownload.js). The cards' menu has Select.
    function batchPicking(box, list, startBtn) {
        list.classList.add("pickable-list");
        startBtn.setAttribute("aria-pressed", "false");
        var on = false;
        var bar = make("div", "pick-bar");
        bar.hidden = true;
        bar.innerHTML =
            '<label class="local-all"><input type="checkbox" aria-label="Select all" /><span></span>Select all</label>' +
            '<span class="local-picked" aria-live="polite"></span>' +
            '<button type="button" class="pick-keep primary">Download to Local</button>' +
            '<button type="button" class="pick-save">Save .osz</button>' +
            '<button type="button" class="pick-cancel">Cancel</button>';
        box.appendChild(bar);
        var allBox = bar.querySelector("input");
        var countEl = bar.querySelector(".local-picked");
        var keepBtn = bar.querySelector(".pick-keep");
        var saveBtn = bar.querySelector(".pick-save");
        var byId = {};
        // the cards in the list, in order (a set listed twice once)
        function order() {
            byId = {};
            var out = [];
            for (var c = list.firstElementChild; c; c = c.nextElementSibling) {
                if (!c.classList.contains("beatmapbox") || c.sid === undefined || c.sid === null) continue;
                var sid = String(c.sid);
                if (byId[sid]) continue;
                byId[sid] = c;
                out.push(sid);
            }
            return out;
        }
        var picker = makePicker(box, list, {
            order: order,
            card: function (sid) { return byId[sid]; },
            mode: function () { return on; },
            onPaint: paintBar,
            cancel: stop,
        });
        var picked = picker.picked;
        function paintBar() {
            var shown = order();
            // picks whose cards went (a new search)
            picked.forEach(function (sid) { if (!byId[sid]) picked.delete(sid); });
            var n = picked.size;
            countEl.textContent = n ? n + " selected" : "Pick the beatmaps to download";
            allBox.checked = shown.length > 0 && n === shown.length;
            allBox.indeterminate = n > 0 && n < shown.length;
            keepBtn.disabled = saveBtn.disabled = !n;
        }
        // cards that come while picking (Load more) get their tick boxes
        var watch = new MutationObserver(function () { if (on) picker.paint(); });
        watch.observe(list, { childList: true });
        function begin() {
            if (on) return;
            on = true;
            bar.hidden = false;
            startBtn.setAttribute("aria-pressed", "true");
            box.classList.add("batch-on");
        }
        function stop() {
            on = false;
            picked.clear();
            bar.hidden = true;
            startBtn.setAttribute("aria-pressed", "false");
            box.classList.remove("batch-on");
            picker.paint();
        }
        startBtn.onclick = function () {
            if (on) stop();
            else { begin(); picker.paint(); }
        };
        // the menu's Select turns it on with that card picked
        var pickCard = list.pickCard;
        list.pickCard = function (card) { begin(); pickCard(card); };
        function chosen() {
            var shown = order();
            return shown.filter(function (s) { return picked.has(s); }).map(function (sid) {
                return { sid: sid, card: byId[sid], setdata: byId[sid].setdata || null };
            });
        }
        function go(how) {
            var items = chosen();
            if (!items.length || !window.batchDownload) return;
            stop();
            window.batchDownload.add(items, how);
        }
        keepBtn.onclick = function () { go("keep"); };
        saveBtn.onclick = function () { go("save"); };
        allBox.onchange = function () { if (allBox.checked) picker.all(); else picker.clear(); };
        bar.querySelector(".pick-cancel").onclick = stop;
        return {
            dispose: function () {
                watch.disconnect();
                picker.dispose();
                bar.remove();
            },
        };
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
        local: { title: "Local Beatmaps", keep: false, render: renderLocal },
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
        var btn = viewHead(box, kind === "latest" ? "Latest Beatmaps" : "Popular Beatmaps", "Batch download");
        var p = listAndMore(box);
        var pager = createBeatmapPager(p.list, p.more, function (off) { return buildListUrl(kind, off, { limit: PAGE }); });
        pager.loadMore();
        var batch = batchPicking(box, p.list, btn);
        return { dispose: function () { pager.dispose(); batch.dispose(); } };
    }

    function renderFavourites(box) {
        var btn = viewHead(box, "Favourites", "Batch download");
        var p = listAndMore(box);
        var batch = batchPicking(box, p.list, btn);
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
        return { dispose: function () { gone = true; batch.dispose(); } };
    }

    // ---- picking cards (Local, and the lists' Batch download) ----
    // A tick box at each card's top left. Drag from a tick box across other
    // cards to pick every card between the first and the one under the
    // pointer (a finger too), or with the mouse drag a box over them from
    // an empty spot; Shift picks a run, Ctrl+A all, Esc lets go. While
    // picking, a click on a card picks it.
    //   o.order()      the sids on show, in order
    //   o.card(sid)    its card (or the slot it comes into)
    //   o.mode()       picking is on with nothing picked yet (the lists'
    //                  Batch download): a click on a card picks it
    //   o.anytime      a box dragged, or Ctrl+A, starts picking (Local)
    //   o.onPaint()    after each change
    //   o.onClick(e, card) a click the view takes first (Local's bin)
    //   o.cancel()     Esc (else it lets go of the picks)
    //   o.onKey(e)     more keys (Local's Delete)
    function makePicker(box, list, o) {
        var picked = new Set(), anchor = null;
        function sidOf(card) { return String(card.sid); }
        function engaged() { return picked.size > 0 || !!(o.mode && o.mode()); }
        function dress(c) {
            if (c.pickEl) return;
            var pick = make("span", "pick");
            pick.setAttribute("role", "checkbox");
            pick.setAttribute("aria-checked", "false");
            pick.setAttribute("aria-label", "Select");
            pick.tabIndex = 0;
            c.appendChild(pick);
            c.pickEl = pick;
        }
        function paint() {
            var on = engaged();
            if (on && !box.classList.contains("picking") && typeof closeDifficultyList === "function") closeDifficultyList();
            box.classList.toggle("picking", on);
            o.order().forEach(function (sid) {
                var c = o.card(sid);
                if (!c || !c.classList.contains("beatmapbox")) return;
                if (on) dress(c);
                var p = picked.has(sid);
                c.classList.toggle("picked", p);
                if (c.pickEl) c.pickEl.setAttribute("aria-checked", p ? "true" : "false");
            });
            if (o.onPaint) o.onPaint();
        }
        function setPick(sid, on) { if (on) picked.add(sid); else picked.delete(sid); }
        function pickRange(a, b, on) {
            var order = o.order();
            var i = order.indexOf(a), j = order.indexOf(b);
            if (i === -1 || j === -1) return false;
            order.slice(Math.min(i, j), Math.max(i, j) + 1).forEach(function (s) { setPick(s, on); });
            return true;
        }
        function toggle(sid, shift) {
            if (shift && anchor !== null && pickRange(anchor, sid, picked.has(anchor))) { paint(); return; }
            setPick(sid, !picked.has(sid));
            anchor = sid;
            paint();
        }
        function cardAt(x, y) {
            var el = document.elementFromPoint(x, y);
            var c = el && el.closest ? el.closest(".beatmapbox") : null;
            return c && list.contains(c) && !c.classList.contains("filtered-out") ? c : null;
        }
        var drag = null, swallowClick = false, lastPoint = null, scrollRaf = 0;
        var marquee = make("div", "marquee");
        function scrollTopNow() { return Math.max(window.scrollY || 0, document.body.scrollTop || 0); }
        function dragTo(x, y) {
            if (!drag) return;
            if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) drag.moved = true;
            picked.clear();
            drag.base.forEach(function (s) { picked.add(s); });
            if (drag.mode === "paint") {
                var c = cardAt(x, y);
                if (c) drag.last = sidOf(c);
                pickRange(drag.first, drag.last, drag.state);
            } else if (drag.moved) {
                var top = scrollTopNow();
                var x0 = Math.min(drag.x, x), x1 = Math.max(drag.x, x);
                var y0 = Math.min(drag.y + drag.top - top, y), y1 = Math.max(drag.y + drag.top - top, y);
                if (!marquee.parentNode) document.body.appendChild(marquee);
                marquee.style.cssText = "left:" + x0 + "px;top:" + y0 + "px;width:" + (x1 - x0) + "px;height:" + (y1 - y0) + "px";
                o.order().forEach(function (sid) {
                    var c = o.card(sid);
                    if (!c || !c.classList.contains("beatmapbox")) return;
                    var r = c.getBoundingClientRect();
                    if (r.right > x0 && r.left < x1 && r.bottom > y0 && r.top < y1) picked.add(sid);
                });
            }
            paint();
        }
        // near the top or bottom while dragging: the page scrolls
        function autoScroll() {
            scrollRaf = 0;
            if (!drag || !lastPoint) return;
            var nav = document.getElementById("main-nav");
            var topEdge = nav && getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().bottom : 0;
            var dy = 0;
            if (lastPoint.y < topEdge + 40) dy = -Math.min(24, topEdge + 40 - lastPoint.y);
            else if (lastPoint.y > window.innerHeight - 40) dy = Math.min(24, lastPoint.y - window.innerHeight + 40);
            if (dy) {
                window.scrollBy(0, dy);
                document.body.scrollTop += dy; // where <body> scrolls
                dragTo(lastPoint.x, lastPoint.y);
                scrollRaf = requestAnimationFrame(autoScroll);
            }
        }
        function onMove(e) {
            if (!drag || e.pointerId !== drag.id) return;
            lastPoint = { x: e.clientX, y: e.clientY };
            dragTo(e.clientX, e.clientY);
            if (!scrollRaf) scrollRaf = requestAnimationFrame(autoScroll);
        }
        function onUp(e) {
            if (!drag || e.pointerId !== drag.id) return;
            var d = drag;
            drag = null;
            lastPoint = null;
            if (marquee.parentNode) marquee.remove();
            // a click on an empty spot lets go of the picks
            if (d.mode === "box" && !d.moved && !d.keep) { picked.clear(); paint(); }
        }
        box.addEventListener("pointerdown", function (e) {
            swallowClick = false;
            if (e.button !== 0) return;
            var t = e.target;
            if (!t.closest || t.closest("input, select, textarea, a, button, form, .beatmaplike, .local-bar, .pick-bar, .undo-toast, .difficulty-box, .search-filters")) return;
            var card = t.closest(".beatmapbox");
            if (card && !list.contains(card)) return;
            if (card) {
                var onPick = !!t.closest(".pick");
                // on a card's body, a press opens it until picking is on;
                // a finger there scrolls the page (it picks on the tap)
                if (!onPick && (!engaged() || e.pointerType !== "mouse")) return;
                var sid = sidOf(card);
                e.preventDefault();
                swallowClick = true;
                if (e.shiftKey && anchor !== null && pickRange(anchor, sid, picked.has(anchor))) { paint(); return; }
                var on = !picked.has(sid);
                setPick(sid, on);
                anchor = sid;
                drag = { mode: "paint", id: e.pointerId, x: e.clientX, y: e.clientY, first: sid, last: sid, state: on, base: new Set(picked) };
                paint();
            } else if (e.pointerType === "mouse" && (t === list || t === box) && (o.anytime || engaged())) {
                // from a gap between the cards or the space under them
                e.preventDefault();
                var keep = e.ctrlKey || e.metaKey || e.shiftKey;
                drag = { mode: "box", id: e.pointerId, x: e.clientX, y: e.clientY, top: scrollTopNow(), keep: keep, base: keep ? new Set(picked) : new Set() };
            }
        });
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        // clicks: what the view takes; a tick box; any card while picking
        list.addEventListener("click", function (e) {
            var t = e.target;
            if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); return; }
            var card = t.closest ? t.closest(".beatmapbox") : null;
            if (!card || !list.contains(card) || t.closest(".beatmaplike, .difficulty-box")) return;
            if (o.onClick && o.onClick(e, card)) return;
            if (t.closest(".pick") || engaged()) {
                e.preventDefault();
                e.stopPropagation();
                toggle(sidOf(card), e.shiftKey);
            }
        }, true);
        list.addEventListener("keydown", function (e) {
            var pick = e.target.closest && e.target.closest(".pick");
            if (!pick || (e.key !== " " && e.key !== "Enter")) return;
            e.preventDefault();
            e.stopPropagation();
            toggle(sidOf(pick.closest(".beatmapbox")), false);
        });
        function all() { o.order().forEach(function (s) { picked.add(s); }); paint(); }
        function onKey(e) {
            if (box.hidden) return;
            var t = e.target;
            var typing = t && (t.tagName === "INPUT" && t.type !== "checkbox" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
            if (typing) return;
            if (e.key === "Escape" && engaged()) {
                e.preventDefault();
                if (o.cancel) o.cancel(); else { picked.clear(); paint(); }
            } else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey) && (o.anytime || engaged())) {
                e.preventDefault();
                all();
            } else if (o.onKey) o.onKey(e);
        }
        document.addEventListener("keydown", onKey);
        // the cards' menu: Select or Deselect
        list.isPicked = function (card) { return picked.has(sidOf(card)); };
        list.pickCard = function (card) { toggle(sidOf(card), false); };
        return {
            picked: picked,
            paint: paint,
            engaged: engaged,
            all: all,
            clear: function () { picked.clear(); paint(); },
            pick: function (sid) { setPick(String(sid), true); anchor = String(sid); paint(); },
            dispose: function () {
                if (scrollRaf) cancelAnimationFrame(scrollRaf);
                if (marquee.parentNode) marquee.remove();
                document.removeEventListener("keydown", onKey);
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                window.removeEventListener("pointercancel", onUp);
            },
        };
    }

    // The maps an import listed that are not here yet: Settings, Data
    // (scripts/userdata.js) writes them, Local offers to download them, and
    // each goes from the list once it is kept.
    var TO_FETCH_KEY = "webosuLocalPending";
    var toFetch = null;
    function toFetchList() {
        if (toFetch) return toFetch;
        toFetch = new Promise(function (resolve) {
            if (!window.localforage) { resolve([]); return; }
            window.localforage.getItem(TO_FETCH_KEY, function (err, v) { resolve(!err && Array.isArray(v) ? v : []); });
        });
        return toFetch;
    }
    function setToFetch(list) {
        toFetch = Promise.resolve(list);
        if (!window.localforage) return;
        if (list.length) window.localforage.setItem(TO_FETCH_KEY, list, function (err) { if (err) console.debug("list of maps to fetch not saved:", err); });
        else window.localforage.removeItem(TO_FETCH_KEY, function (err) { if (err) console.debug("list of maps to fetch not cleared:", err); });
    }
    if (window.batchDownload) window.batchDownload.onDone(function (sid, how) {
        if (how !== "keep") return;
        toFetchList().then(function (list) {
            var rest = list.filter(function (r) { return String(r.sid) !== sid; });
            if (rest.length !== list.length) setToFetch(rest);
        });
    });

    // Local: the maps kept in this browser (scripts/oszcache.js), sorted and
    // filtered here without the network. Each card has a tick box at its
    // top left and a bin. Pick several by dragging from a tick box across
    // others (every card between the first and the one under the pointer),
    // or with the mouse by dragging a box over them from an empty spot;
    // Shift picks a run, Ctrl+A all. Once some are picked, a click on a card
    // picks it too. Deleting waits a few seconds, with Undo.
    var LOCAL_SORTS = [
        { id: "played", label: "Last played" }, { id: "added", label: "Recently added" },
        { id: "title", label: "Title" }, { id: "artist", label: "Artist" }, { id: "size", label: "Largest first" },
    ];
    var BIN_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6 2.5h4M3 4.5h10M4.5 4.5l.7 9h5.6l.7-9M7 7v4.5M9 7v4.5" ' +
        'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    function renderLocal(box) {
        toFetch = null; // read again: another tab may have imported
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", "Local Beatmaps"));
        var usage = make("span", "view-sub");
        head.appendChild(usage);
        box.appendChild(head);
        var note = make("p", "view-note");
        box.appendChild(note);
        var bar = make("div", "local-bar");
        bar.innerHTML =
            '<label class="local-all"><input type="checkbox" aria-label="Select all" /><span></span>Select all</label>' +
            '<input type="search" class="local-filter" placeholder="Filter by title, artist or mapper" autocomplete="off" />' +
            '<label class="search-sort"><span>Sort</span><select></select></label>' +
            '<span class="local-picked" aria-live="polite"></span>' +
            '<button type="button" class="local-save">Save .osz</button>' +
            '<button type="button" class="local-delete danger">Delete</button>' +
            '<button type="button" class="local-cancel">Cancel</button>';
        box.appendChild(bar);
        // the maps an import listed, not downloaded yet (Settings, Data)
        var waitingNote = make("div", "local-waiting");
        waitingNote.hidden = true;
        box.appendChild(waitingNote);
        var list = make("div", "beatmap-list local-list");
        box.appendChild(list);
        var toast = make("div", "undo-toast");
        toast.hidden = true;
        toast.innerHTML = '<span class="undo-text"></span><button type="button">Undo</button>';
        box.appendChild(toast);
        var cache = window.oszCache;
        var gone = false;
        if (!cache) {
            bar.hidden = true;
            list.appendChild(emptyState("The beatmap cache is not available in this browser."));
            return {};
        }
        var allBox = bar.querySelector(".local-all input");
        var filterIn = bar.querySelector(".local-filter");
        var sortSel = bar.querySelector("select");
        var pickedEl = bar.querySelector(".local-picked");
        var delBtn = bar.querySelector(".local-delete");
        var saveBtn = bar.querySelector(".local-save");
        var cancelBtn = bar.querySelector(".local-cancel");
        LOCAL_SORTS.forEach(function (s) {
            var o = make("option", "", s.label);
            o.value = s.id;
            sortSel.appendChild(o);
        });
        var sortKey = "played";
        try { var saved = localStorage.getItem("webosuLocalSort"); if (LOCAL_SORTS.some(function (s) { return s.id === saved; })) sortKey = saved; } catch (e) { console.debug("local list order not read:", e); }
        sortSel.value = sortKey;

        var entries = [];       // cache.entries(), less what was deleted
        var cards = {};         // sid -> card (or the slot it comes into)
        var order = [];         // the sids on show, in order
        var pending = null;     // a delete waiting for its Undo time

        function sidOf(card) { return String(card.sid); }
        function metaOf(e) {
            var c = cards[e.sid];
            var sd = c && c.setdata;
            return e.meta || (sd ? { title: sd.title, artist: sd.artist, creator: sd.creator } : {});
        }
        function waiting(sid) { return !!(pending && pending.drop[sid]); }
        function paintUsage() {
            var count = 0, bytes = 0;
            entries.forEach(function (e) { if (!waiting(e.sid)) { count++; bytes += e.size; } });
            usage.textContent = count ? count + (count === 1 ? " beatmap, " : " beatmaps, ") + formatBytes(bytes) : "";
        }
        function paint() { picker.paint(); }
        function paintBar() {
            var n = 0, bytes = 0;
            entries.forEach(function (e) { if (picked.has(e.sid)) { n++; bytes += e.size; } });
            pickedEl.textContent = n ? n + " selected, " + formatBytes(bytes) : "";
            var shownPicked = order.filter(function (s) { return picked.has(s); }).length;
            allBox.checked = order.length > 0 && shownPicked === order.length;
            allBox.indeterminate = shownPicked > 0 && shownPicked < order.length;
        }
        // the cards in the order chosen, without those filtered out
        function layout() {
            var f = filterIn.value.trim().toLowerCase();
            var shown = entries.filter(function (e) {
                if (waiting(e.sid)) return false;
                if (!f) return true;
                var m = metaOf(e);
                return [m.title, m.artist, m.creator, e.sid].some(function (x) { return x && String(x).toLowerCase().indexOf(f) !== -1; });
            });
            var text = function (e, k) { return (metaOf(e)[k] || "").toLowerCase(); };
            var by = {
                played: function (a, b) { return b.time - a.time; },
                added: function (a, b) { return b.added - a.added || b.time - a.time; },
                size: function (a, b) { return b.size - a.size; },
                title: function (a, b) { return (text(a, "title") || "￿").localeCompare(text(b, "title") || "￿") || b.time - a.time; },
                artist: function (a, b) { return (text(a, "artist") || "￿").localeCompare(text(b, "artist") || "￿") || b.time - a.time; },
            }[sortKey];
            shown.sort(by);
            order = shown.map(function (e) { return e.sid; });
            var on = {};
            order.forEach(function (sid) { on[sid] = true; if (cards[sid]) list.appendChild(cards[sid]); });
            Object.keys(cards).forEach(function (sid) { cards[sid].classList.toggle("filtered-out", !on[sid]); });
            var none = list.querySelector(".local-none");
            if (!order.length && entries.some(function (e) { return !waiting(e.sid); })) {
                if (!none) { none = emptyState("No local beatmaps match.", "Try another filter."); none.classList.add("local-none"); list.appendChild(none); }
            } else if (none) none.remove();
            // picks that went out of sight stay picked only while shown
            picked.forEach(function (sid) { if (!on[sid]) picked.delete(sid); });
            paint();
        }
        var relayout = 0;
        function layoutSoon() { clearTimeout(relayout); relayout = setTimeout(layout, 120); }

        // ---- the cards ----
        function missingCard(sid, meta) {
            var b = make("div", "beatmapbox missing");
            b.sid = sid;
            b.appendChild(make("div", "beatmaptitle", (meta && meta.title) || "Set " + sid));
            b.appendChild(make("div", "beatmapcreator", "Details unavailable"));
            var foot = make("div", "beatmapfoot");
            b.badges = make("div", "beatmapbadges");
            foot.appendChild(b.badges);
            b.foot = foot;
            b.appendChild(foot);
            return b;
        }
        function dress(b, e) {
            b.badges.appendChild(make("span", "beatmapsize", formatBytes(e.size)));
            var pick = make("span", "pick");
            pick.setAttribute("role", "checkbox");
            pick.setAttribute("aria-checked", "false");
            pick.setAttribute("aria-label", "Select");
            pick.tabIndex = 0;
            b.appendChild(pick); // always here, so a press on it starts picking
            b.pickEl = pick;
            var bin = make("button", "card-delete");
            bin.type = "button";
            bin.title = "Delete from this browser";
            bin.setAttribute("aria-label", "Delete from this browser");
            bin.innerHTML = BIN_SVG;
            (b.foot || b).appendChild(bin);
            // the right-click menu's delete is this view's, with its Undo
            b.localDelete = function () { softDelete([sidOf(b)]); };
            if (!b.menuItems && typeof beatmapMenuItems === "function") b.menuItems = function () { return beatmapMenuItems(b); };
        }
        // a few at a time, the first on show first
        var queue = [], running = 0;
        function pump() {
            while (running < 8 && queue.length) {
                var e = queue.shift();
                running++;
                load(e).then(function () { running--; if (!gone) pump(); });
            }
        }
        function load(e) {
            var holder = document.createElement("div");
            return Promise.resolve(addBeatmapSid(e.sid, holder)).then(function (b) {
                if (gone) return;
                if (!cache.has(e.sid)) return; // deleted meanwhile
                var named = false; // its title and artist known only now
                if (!b) b = missingCard(e.sid, e.meta);
                else if (!e.meta && b.setdata) {
                    e.meta = { title: b.setdata.title, artist: b.setdata.artist, creator: b.setdata.creator };
                    cache.setMeta(e.sid, e.meta);
                    named = true;
                }
                dress(b, e);
                var slot = cards[e.sid];
                cards[e.sid] = b;
                if (slot && slot.parentNode) slot.parentNode.replaceChild(b, slot);
                b.classList.toggle("filtered-out", !!(slot && slot.classList.contains("filtered-out")));
                paint();
                if (named && (sortKey === "title" || sortKey === "artist" || filterIn.value)) layoutSoon();
            });
        }

        // ---- picking (makePicker), Delete and Save .osz ----
        var picker = makePicker(box, list, {
            order: function () { return order; },
            card: function (sid) { return cards[sid]; },
            anytime: true,
            onPaint: paintBar,
            onClick: function (e, card) {
                if (!e.target.closest(".card-delete")) return false;
                e.preventDefault();
                e.stopPropagation();
                softDelete([sidOf(card)]);
                return true;
            },
            onKey: function (e) {
                if (e.key === "Delete" && picked.size) { e.preventDefault(); delBtn.onclick(); }
            },
        });
        var picked = picker.picked;
        allBox.onchange = function () {
            if (allBox.checked) picker.all(); else picker.clear();
        };
        cancelBtn.onclick = function () { picker.clear(); };
        delBtn.onclick = function () { softDelete(order.filter(function (s) { return picked.has(s); })); };
        // the .osz files of the maps picked, saved as they are
        saveBtn.onclick = function () {
            var items = order.filter(function (s) { return picked.has(s); }).map(function (sid) {
                var c = cards[sid], e = entries.filter(function (x) { return x.sid === sid; })[0];
                return { sid: sid, card: c && c.classList.contains("beatmapbox") ? c : null, setdata: (c && c.setdata) || (e && e.meta) || null };
            });
            if (!items.length || !window.batchDownload) return;
            picker.clear();
            window.batchDownload.add(items, "save");
        };

        // ---- deleting, with a few seconds to undo ----
        function softDelete(sids) {
            commit();
            sids = sids.filter(function (s) { return cache.has(s); });
            if (!sids.length) return;
            if (typeof closeDifficultyList === "function") closeDifficultyList();
            var drop = {};
            sids.forEach(function (s) { drop[s] = true; picked.delete(s); });
            pending = { drop: drop, sids: sids, timer: setTimeout(commit, 6000) };
            toast.querySelector(".undo-text").textContent = "Deleted " + sids.length + (sids.length === 1 ? " beatmap." : " beatmaps.");
            toast.hidden = false;
            paintUsage();
            layout();
        }
        function commit() {
            if (!pending) return;
            var p = pending;
            pending = null;
            clearTimeout(p.timer);
            toast.hidden = true;
            entries = entries.filter(function (e) { return !p.drop[e.sid]; });
            p.sids.forEach(function (s) { if (cards[s]) cards[s].remove(); delete cards[s]; });
            Promise.all(p.sids.map(function (s) { return cache.remove(s); })).then(function () {
                if (gone) return;
                paintUsage();
                if (!entries.length) showEmpty();
            });
        }
        toast.querySelector("button").onclick = function () {
            if (!pending) return;
            clearTimeout(pending.timer);
            pending = null;
            toast.hidden = true;
            paintUsage();
            layout();
        };
        function showEmpty() {
            bar.hidden = true;
            list.textContent = "";
            var empty = emptyState("No local beatmaps",
                "Beatmaps you play are kept in this browser, so they open again without downloading.",
                { href: "#latest", text: "Browse latest beatmaps" });
            empty.classList.add("local-empty");
            list.appendChild(empty);
        }
        // the maps an import listed that are not here yet
        function paintToFetch() {
            toFetchList().then(function (all) {
                if (gone) return;
                var left = all.filter(function (r) { return r && /^\d+$/.test(String(r.sid)) && !cache.has(String(r.sid)); });
                if (left.length !== all.length) setToFetch(left);
                waitingNote.hidden = !left.length;
                waitingNote.textContent = "";
                if (!left.length) return;
                waitingNote.appendChild(make("span", "", left.length +
                    (left.length === 1 ? " beatmap from imported data is not downloaded yet." : " beatmaps from imported data are not downloaded yet.")));
                var get = make("button", "primary", "Download all");
                get.type = "button";
                get.onclick = function () {
                    if (window.batchDownload) window.batchDownload.add(left.map(function (r) {
                        return { sid: String(r.sid), setdata: r.meta || null };
                    }), "keep");
                };
                var drop = make("button", "", "Dismiss");
                drop.type = "button";
                drop.onclick = function () { setToFetch([]); paintToFetch(); };
                waitingNote.appendChild(get);
                waitingNote.appendChild(drop);
            });
        }
        // maps kept or dropped meanwhile (a batch download, another tab)
        function indexOfEntry(sid) {
            for (var i = 0; i < entries.length; ++i) if (entries[i].sid === sid) return i;
            return -1;
        }
        var stopWatch = cache.onChange(function (sid) {
            if (gone || sid === null || sid === undefined || !cache.isReady()) return;
            sid = String(sid);
            var e = cache.has(sid), at = indexOfEntry(sid);
            if (e && at === -1) {
                var entry = cache.entries().filter(function (x) { return x.sid === sid; })[0];
                if (!entry) return;
                if (list.querySelector(".local-empty")) { list.textContent = ""; bar.hidden = false; }
                entries.push(entry);
                cards[sid] = make("div", "card-slot");
                list.appendChild(cards[sid]);
                paintUsage();
                layout();
                queue.push(entry);
                pump();
                paintToFetch();
            } else if (!e && at !== -1 && !waiting(sid)) {
                entries.splice(at, 1);
                if (cards[sid]) cards[sid].remove();
                delete cards[sid];
                picked.delete(sid);
                paintUsage();
                layout();
                if (!entries.length) showEmpty();
            }
        });

        filterIn.oninput = layoutSoon;
        sortSel.onchange = function () {
            sortKey = sortSel.value;
            try { localStorage.setItem("webosuLocalSort", sortKey); } catch (e) { console.debug("local list order not saved:", e); }
            layout();
        };
        cache.init().then(function () {
            if (gone) return;
            entries = cache.entries();
            var limit = cache.limitBytes();
            paintUsage();
            note.textContent = limit > 0
                ? "Kept in this browser, up to " + formatBytes(limit) + " (Settings, Beatmaps). When space runs out, those played longest ago are deleted first."
                : "The beatmap cache is off. Turn it on in Settings, under Beatmaps.";
            paintToFetch();
            if (!entries.length) { showEmpty(); return; }
            entries.forEach(function (e) { cards[e.sid] = make("div", "card-slot"); });
            layout();
            queue = order.map(function (sid) { return entries.filter(function (e) { return e.sid === sid; })[0]; });
            pump();
        });
        function flush() { commit(); }
        window.addEventListener("pagehide", flush);
        return {
            dispose: function () {
                commit();
                gone = true;
                clearTimeout(relayout);
                picker.dispose();
                if (typeof stopWatch === "function") stopWatch();
                window.removeEventListener("pagehide", flush);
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
    // History: the plays in this browser, one row each: the grade, the map,
    // the mods and when, the hit counts, pp, accuracy, score and combo, and
    // two buttons: play the difficulty again, or locate the map in Search.
    // A right-click adds playing it with the play's mods, and deleting the
    // record. Above them: a filter, the grades and mods to show, the best
    // play of each difficulty only, and the order. Plays saved before the
    // counts and pp were kept show a dash for them.
    var HISTORY_SORTS = [
        { id: "newest", label: "Newest" }, { id: "pp", label: "Highest pp" }, { id: "score", label: "Highest score" },
        { id: "acc", label: "Best accuracy" }, { id: "stars", label: "Highest stars" }, { id: "combo", label: "Highest combo" },
        { id: "miss", label: "Fewest misses" },
    ];
    var HISTORY_GRADES = ["SS", "S", "A", "B", "C", "D", "F"];
    // a chip and the mods it stands for (NC is DT too, DC is HT too)
    var HISTORY_MODS = [
        { id: "NM", any: [] }, { id: "HD", any: ["HD"] }, { id: "HR", any: ["HR"] }, { id: "DT", any: ["DT", "NC"] },
        { id: "EZ", any: ["EZ"] }, { id: "HT", any: ["HT", "DC"] },
    ];
    var PLAY_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3.2v9.6L12.6 8z" fill="currentColor"/></svg>';
    var RESET_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M4.4 1.9v2.9h2.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var LOCATE_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
        '<path d="M10.2 10.2l3.4 3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    function locateHash(s) {
        return "#search?q=" + encodeURIComponent(s.sid || s.title || "") + (s.sid && s.bid ? "&bid=" + encodeURIComponent(s.bid) : "");
    }
    // run fn once the game can start (the skin, the sounds and the scripts)
    function whenGameReady(fn) {
        if (window.scriptReady && window.soundReady && window.skinReady) { fn(); return; }
        window.addEventListener("webosu-ready", function once() {
            window.removeEventListener("webosu-ready", once);
            fn();
        });
    }
    function renderHistory(box) {
        var head = make("div", "section-head view-head");
        head.appendChild(make("h2", "", "History"));
        var sub = make("span", "view-sub");
        head.appendChild(sub);
        box.appendChild(head);
        var bar = make("div", "history-bar");
        bar.hidden = true;
        bar.innerHTML =
            '<input type="search" class="local-filter" placeholder="Filter by title, artist, mapper or difficulty" autocomplete="off" />' +
            '<div class="chips history-grades" role="group" aria-label="Grades"></div>' +
            '<div class="chips history-mods" role="group" aria-label="Mods"></div>' +
            '<label class="history-best"><input type="checkbox" /><span></span>Best per difficulty</label>' +
            '<label class="search-sort"><span>Sort</span><select></select></label>';
        box.appendChild(bar);
        var list = make("div", "play-list");
        list.id = "history-list";
        box.appendChild(list);
        var more = make("div", "button load-more", "Load more");
        more.setAttribute("role", "button");
        more.tabIndex = 0;
        more.style.display = "none";
        box.appendChild(more);
        var gone = false;

        var filterIn = bar.querySelector(".local-filter");
        var sortSel = bar.querySelector("select");
        var bestBox = bar.querySelector(".history-best input");
        bar.querySelector(".history-best").title = "Only the best play of each difficulty, and how many times it was played";
        var grades = {}, mods = {};
        HISTORY_SORTS.forEach(function (s) {
            var o = make("option", "", s.label);
            o.value = s.id;
            sortSel.appendChild(o);
        });
        function chips(row, items, on) {
            items.forEach(function (id) {
                var b = make("button", "chip", id);
                b.type = "button";
                b.setAttribute("translate", "no");
                b.setAttribute("aria-pressed", "false");
                b.onclick = function () {
                    on[id] = !on[id];
                    b.setAttribute("aria-pressed", on[id] ? "true" : "false");
                    show();
                };
                row.appendChild(b);
            });
        }
        chips(bar.querySelector(".history-grades"), HISTORY_GRADES, grades);
        chips(bar.querySelector(".history-mods"), HISTORY_MODS.map(function (m) { return m.id; }), mods);
        var pref = {};
        try { pref = JSON.parse(localStorage.getItem("webosuHistoryView") || "{}") || {}; } catch (e) { pref = {}; }
        sortSel.value = HISTORY_SORTS.some(function (s) { return s.id === pref.sort; }) ? pref.sort : "newest";
        bestBox.checked = !!pref.best;
        function savePref() {
            try { localStorage.setItem("webosuHistoryView", JSON.stringify({ sort: sortSel.value, best: bestBox.checked })); } catch (e) { console.debug("history view not saved:", e); }
        }

        function num(x) { var n = Number(x); return isFinite(n) && x !== null && x !== undefined && x !== "" ? n : null; }
        function accOf(s) { return num(String(s.acc || "").replace("%", "")); }
        // a play's mods; plays saved before records had v said DA whether
        // or not it was on (scripts/overlay/score.js), so theirs goes
        function modsOf(s) {
            var l = String(s.mods || "").split(/[+,\s]+/).filter(Boolean);
            return s.v ? l : l.filter(function (m) { return m !== "DA"; });
        }

        // opts.mods: the play's own mods (the right-click's "original mods")
        function playAgain(s, r, opts) {
            if (r.classList.contains("busy")) return;
            var btn = r.querySelector(".play-again");
            r.classList.add("busy");
            if (btn) btn.disabled = true;
            // the row stands in for a card (scripts/downloader.js): the
            // download's progress runs along its bottom
            r.sid = s.sid;
            r.setdata = { title: s.title, artist: s.artist, creator: s.creator };
            function done() { r.classList.remove("busy"); if (btn) btn.disabled = false; }
            // phones: fullscreen and sideways while this tap allows it
            // (scripts/launchgame.js), undone if the map does not open
            var sideways = window.webosuSideways;
            if (sideways) sideways.begin();
            var notOpened = function () { if (sideways) sideways.cancel(); };
            r.onDownloadFailed = function () { done(); notOpened(); };
            whenGameReady(function () {
                if (gone) { notOpened(); return; }
                startdownload(r, function (blob) {
                    done();
                    if (gone || box.hidden) { notOpened(); return; }
                    launchGame(blob, s.bid, s.version, opts);
                });
            });
        }

        // ---- deleting records, with a few seconds to undo ----
        function samePlay(a, b) {
            return a && b && a.time === b.time && String(a.bid) === String(b.bid) && String(a.score) === String(b.score);
        }
        // the list again, as far down as it was
        function reshow() {
            var se = document.scrollingElement || document.documentElement;
            var y = se.scrollTop, yb = document.body.scrollTop, n = pos;
            show();
            while (pos < Math.min(n, shown.length)) page();
            se.scrollTop = y;
            document.body.scrollTop = yb;
        }
        // the record goes from storage when the notice does; the game keeps
        // its own copy of the list (window.playHistory1000) and saves it
        // after each play, so it goes from that too
        function forget(s) {
            var drop = function (list) {
                for (var i = list.length - 1; i >= 0; --i) if (samePlay(list[i], s)) { list.splice(i, 1); return true; }
                return false;
            };
            var mem = window.playHistory1000;
            if (Array.isArray(mem)) {
                drop(mem);
                window.localforage.setItem("playhistory1000", mem, function (err) { if (err) console.error("Error saving play history"); });
                return;
            }
            window.localforage.getItem("playhistory1000", function (err, items) {
                if (err || !Array.isArray(items) || !drop(items)) return;
                window.localforage.setItem("playhistory1000", items, function (e) { if (e) console.error("Error saving play history"); });
            });
        }
        function deleteRecord(s) {
            var at = -1;
            plays.some(function (p, i) { if (samePlay(p, s)) { at = i; return true; } return false; });
            if (at === -1) return;
            var p = plays.splice(at, 1)[0];
            reshow();
            var undone = false;
            window.webosuMenu.notify("Record deleted.", {
                undo: function () {
                    undone = true;
                    if (gone) return;
                    plays.splice(Math.min(at, plays.length), 0, p);
                    reshow();
                },
                done: function () { if (!undone) forget(p); },
            });
        }
        // Play again with the mods chosen now, or with the play's; each
        // shows which (one item when they are the same)
        function menuItems(s, r) {
            var gs = window.gamesettings;
            if (gs && typeof gs.refresh === "function") gs.refresh(); // as the game will read them
            var now = gs && typeof modsTextOf === "function" ? modsTextOf(gs) : "";
            var then = modsOf(s).join("+");
            var same = function (a, b) { return a.split("+").sort().join("+") === b.split("+").sort().join("+"); };
            var shown = function (t) { return t || "None"; };
            var items = same(now, then)
                ? [{ label: "Play again", hint: shown(then), disabled: !s.sid, action: function () { playAgain(s, r); } }]
                : [
                    { label: "Play again (current mods)", hint: shown(now), disabled: !s.sid, action: function () { playAgain(s, r); } },
                    { label: "Play again (original mods)", hint: shown(then), disabled: !s.sid, action: function () { playAgain(s, r, { mods: then }); } },
                ];
            items.push({ label: "View beatmap", disabled: !s.sid && !s.title, action: function () { location.hash = locateHash(s); } });
            if (window.webosuMenu) items.push("-", { label: "Delete record", danger: true, action: function () { deleteRecord(s); } });
            return items;
        }

        function row(s) {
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
            title.href = locateHash(s);
            title.title = "View beatmap";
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
            modsOf(s).forEach(function (m) {
                var chip = make("span", "play-mod", m);
                chip.setAttribute("translate", "no");
                meta.appendChild(chip);
            });
            if (isCount(s.stars)) meta.appendChild(make("span", "play-stars", s.stars.toFixed(2) + "★"));
            meta.appendChild(make("time", "play-time", playTime(s.time)));
            if (s.plays > 1) meta.appendChild(make("span", "play-count", s.plays + " plays"));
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

            var acts = make("div", "play-acts");
            if (s.sid) {
                var again = make("button", "play-act play-again");
                again.type = "button";
                again.innerHTML = PLAY_SVG;
                again.title = "Play again";
                again.setAttribute("aria-label", "Play again");
                again.onclick = function () { playAgain(s, r); };
                acts.appendChild(again);
                var find = make("button", "play-act play-locate");
                find.type = "button";
                find.innerHTML = LOCATE_SVG;
                find.title = "View beatmap";
                find.setAttribute("aria-label", "View beatmap");
                find.onclick = function () { location.hash = locateHash(s); };
                acts.appendChild(find);
            }
            r.appendChild(acts);
            r.menuItems = function () { return menuItems(s, r); };
            list.appendChild(r);
        }

        var plays = [], shown = [], pos = 0, SIZE = 50;
        // the plays chosen above, in the order chosen
        function pick() {
            var f = filterIn.value.trim().toLowerCase();
            var gOn = HISTORY_GRADES.filter(function (x) { return grades[x]; });
            var mOn = HISTORY_MODS.filter(function (m) { return mods[m.id]; });
            var out = plays.filter(function (s) {
                if (gOn.length && gOn.indexOf(String(s.grade)) === -1) return false;
                if (mOn.length) {
                    var have = modsOf(s);
                    var ok = mOn.every(function (m) {
                        return m.any.length ? m.any.some(function (x) { return have.indexOf(x) !== -1; }) : !have.length;
                    });
                    if (!ok) return false;
                }
                if (f && ![s.title, s.artist, s.creator, s.version, s.sid].some(function (x) {
                    return x !== undefined && x !== null && String(x).toLowerCase().indexOf(f) !== -1;
                })) return false;
                return true;
            });
            // the best of each difficulty (by pp, then score), with how
            // often it was played
            var better = function (a, b) {
                var pa = num(a.pp), pb = num(b.pp);
                if (pa !== null && pb !== null && pa !== pb) return pa > pb;
                return (num(a.score) || 0) > (num(b.score) || 0);
            };
            if (bestBox.checked) {
                var best = {}, keys = [];
                out.forEach(function (s) {
                    var k = s.bid ? "b" + s.bid : "v" + s.sid + "/" + s.version;
                    var cur = best[k];
                    if (!cur) { keys.push(k); best[k] = Object.assign({}, s, { plays: 1 }); return; }
                    var n = cur.plays + 1;
                    if (better(s, cur)) best[k] = Object.assign({}, s, { plays: n });
                    else cur.plays = n;
                });
                out = keys.map(function (k) { return best[k]; });
            }
            var down = function (get) {
                return function (a, b) {
                    var x = get(a), y = get(b);
                    if (x === null && y === null) return (b.time || 0) - (a.time || 0);
                    if (x === null) return 1;
                    if (y === null) return -1;
                    return y - x || (b.time || 0) - (a.time || 0);
                };
            };
            var by = {
                newest: function (a, b) { return (b.time || 0) - (a.time || 0); },
                pp: down(function (s) { return num(s.pp); }),
                score: down(function (s) { return num(s.score); }),
                acc: down(accOf),
                stars: down(function (s) { return num(s.stars); }),
                combo: down(function (s) { return num(s.combo); }),
                miss: down(function (s) { var m = num(s.miss); return m === null ? null : -m; }),
            }[sortSel.value] || null;
            if (by) out.sort(by);
            return out;
        }
        function page() {
            shown.slice(pos, pos + SIZE).forEach(row);
            pos += SIZE;
            more.style.display = pos < shown.length ? "" : "none";
        }
        function show() {
            shown = pick();
            list.textContent = "";
            pos = 0;
            var all = plays.length;
            var count = all + (all === 1 ? " play" : " plays");
            sub.textContent = shown.length === all && !bestBox.checked ? count : shown.length + " of " + count;
            if (!shown.length) {
                list.appendChild(emptyState("No plays match.", "Try fewer filters."));
                more.style.display = "none";
                return;
            }
            page();
        }
        var typing = 0;
        filterIn.oninput = function () { clearTimeout(typing); typing = setTimeout(show, 150); };
        sortSel.onchange = function () { savePref(); show(); };
        bestBox.onchange = function () { savePref(); show(); };
        more.onclick = page;
        more.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); page(); } };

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
            plays = items.filter(Boolean).slice().reverse();
            bar.hidden = false;
            show();
        });
        return {
            dispose: function () {
                gone = true;
                clearTimeout(typing);
                // a record deleted just now goes now: coming back shows it gone
                if (window.webosuMenu) window.webosuMenu.settle();
            },
        };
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
            '<button type="button" class="search-batch">Batch download</button>' +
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
                try { c.dual.setPointerCapture(e.pointerId); } catch (err) { console.debug("pointer not captured:", err); }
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
        // the set's ranges on the first line, the difficulty settings
        // together on the second
        ["stars", "length", "bpm", "ar", "od", "cs", "hp"].forEach(function (k) { if (ranges[k]) rangesBox.appendChild(ranges[k].cell); });
        // Reset: in the panel's top right corner, while a filter is on
        var resetBtn = make("button", "filter-reset");
        resetBtn.type = "button";
        resetBtn.hidden = true;
        resetBtn.innerHTML = RESET_SVG + "<span>Reset filters</span>";
        var firstRow = box.querySelector(".search-filters .filter-row");
        firstRow.parentNode.insertBefore(resetBtn, firstRow.nextSibling);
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
            resetBtn.hidden = !n;
        }

        var source = null, sid = null, sidShown = null;
        // History's Locate (#search?q=<set>&bid=<difficulty>): the
        // set's card is shown, lit up, with its difficulties open and the
        // one played marked
        var locate = null;
        function readLocate(params) {
            var q = (params.get("q") || "").trim(), bid = params.get("bid");
            locate = bid && /^\d{1,9}$/.test(q) ? { sid: q, bid: bid } : null;
        }
        readLocate(params);
        function spot(card) {
            if (!locate || !card || String(card.sid) !== locate.sid) return;
            var bid = locate.bid;
            locate = null;
            setTimeout(function () {
                if (!card.isConnected || box.hidden) return;
                card.scrollIntoView({ block: "center", behavior: "smooth" });
                card.classList.remove("located");
                void card.offsetWidth; // the flash again, if it is lit already
                card.classList.add("located");
                setTimeout(function () { card.classList.remove("located"); }, 2400);
            }, 60);
            function open() {
                if (!card.isConnected || box.hidden || typeof createDifficultyList !== "function") return;
                if (!card.classList.contains("open")) createDifficultyList(card);
                var items = card.querySelectorAll(".difficulty-item");
                for (var i = 0; i < items.length; ++i) {
                    if (items[i].data && String(items[i].data.bid) === String(bid)) items[i].classList.add("played");
                }
            }
            if (card.data) setTimeout(open, 80);
            else {
                var prev = card.onDetails;
                card.onDetails = function (d) {
                    if (prev) prev(d);
                    card.onDetails = prev;
                    setTimeout(open, 0);
                };
            }
        }
        var pager = createBeatmapPager(p.list, p.more, null, PAGE, function (isCancelled) {
            // a number: the set with that id first, then the sets that have
            // the number in their names
            var first = Promise.resolve(null);
            if (sid !== null) {
                var one = sid;
                sid = null;
                first = Promise.resolve(addBeatmapSid(one, p.list)).then(function (b) {
                    if (b && isCancelled()) b.remove();
                    else if (b) { sidShown = String(one); checkCard(b); spot(b); }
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
        resetBtn.onclick = function () {
            var keep = { keyword: query.keyword, sort: query.sort };
            var hadFocus = document.activeElement === resetBtn;
            query = S.emptyQuery();
            query.keyword = keep.keyword;
            query.sort = keep.sort;
            paint();
            run();
            // it hides now: focus goes on in the panel, not off the page
            if (hadFocus) { var chip = box.querySelector(".search-filters .chip"); if (chip) chip.focus({ preventScroll: true }); }
        };
        paint();
        run();
        var batch = batchPicking(box, p.list, box.querySelector(".search-batch"));
        return {
            // the Search link (#search) comes back to the search as it was;
            // a link with a query (#search?q=..., from History) runs that
            show: function (params2) {
                if (!Array.from(params2.keys()).length) { syncHash(); return; }
                readLocate(params2);
                var q2 = S.paramsToQuery(params2);
                if (S.queryToParams(q2).toString() === S.queryToParams(query).toString()) {
                    // the same search: its card is there already (or coming)
                    syncHash();
                    var cards = p.list.querySelectorAll(".beatmapbox");
                    for (var i = 0; i < cards.length; ++i) if (locate && String(cards[i].sid) === locate.sid) { spot(cards[i]); break; }
                    return;
                }
                query = q2;
                paint();
                run();
            },
            dispose: function () { pager.dispose(); batch.dispose(); },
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

    // The page scrolls in the window (style/main.css); <body> did once,
    // and setting both costs nothing.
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
        if (name === "cached") name = "local"; // its name before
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
    // just after an import (Settings, Data): how it went
    (function () {
        var done = null;
        try { done = sessionStorage.getItem("webosuImported"); sessionStorage.removeItem("webosuImported"); } catch (e) { done = null; }
        if (!done) return;
        var tell = function () {
            if (!window.webosuMenu) return;
            try {
                var t = window.i18n ? window.i18n.t : function (x) { return x; };
                window.webosuMenu.notify(JSON.parse(done).map(t).join(window.i18n && window.i18n.lang === "zh" ? "" : " "), { ms: 9000 });
            } catch (e) { console.debug("import result not shown:", e); }
        };
        if (document.readyState === "complete") setTimeout(tell, 300);
        else window.addEventListener("load", function () { setTimeout(tell, 300); });
    })();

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
