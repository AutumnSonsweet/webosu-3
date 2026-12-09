// ---- Liked (favourites) storage helpers ----
// Historically likedsidset was stored as a Set. Set does not survive JSON
// localStorage fallbacks (becomes {}), which silently wiped favourites.
// We now store a plain Array of sids and transparently migrate old values.
function normalizeLikedList(val) {
    if (!val) return [];
    // legacy in-memory Set (or IndexedDB structured-clone Set)
    if (typeof Set !== "undefined" && val instanceof Set) return Array.from(val).filter(function (x) { return x || x === 0; });
    if (Array.isArray(val)) {
        // dedupe, drop falsy
        var seen = {};
        var out = [];
        for (var i = 0; i < val.length; ++i) {
            var sid = val[i];
            if (!sid && sid !== 0) continue;
            var k = String(sid);
            if (!seen[k]) { seen[k] = true; out.push(sid); }
        }
        return out;
    }
    // corrupted JSON-serialized Set looks like {} — unrecoverable, start fresh
    // (previously this caused "favourites deleted sometimes" / empty tab)
    if (typeof val === "object") {
        // last resort: if it looks array-like with numeric keys, collect values
        var vals = [];
        try {
            var keys = Object.keys(val);
            // plain {} from JSON Set has no useful keys — return []
            if (keys.length && keys.every(function (k) { return String(parseInt(k, 10)) === k; })) {
                for (var j = 0; j < keys.length; ++j) vals.push(val[keys[j]]);
                return normalizeLikedList(vals);
            }
        } catch (e) { console.debug("liked list not read from its object form:", e); }
        return [];
    }
    return [];
}
function likedHas(sid) {
    var list = window.liked_sid_set;
    if (!list) return false;
    if (typeof Set !== "undefined" && list instanceof Set) return list.has(sid);
    if (Array.isArray(list)) return list.indexOf(sid) !== -1;
    return false;
}
function saveLikedList() {
    var store = (window.localforage) || ((typeof localforage !== "undefined") ? localforage : null);
    if (!store) return;
    try {
        // always persist as Array (JSON-safe)
        var arr = normalizeLikedList(window.liked_sid_set);
        window.liked_sid_set = arr;
        store.setItem("likedsidset", arr, function (err) {
            if (err) console.error("Error saving liked beatmap list");
        });
    } catch (e) {
        console.error("Error saving liked beatmap list", e);
    }
}
function likedAdd(sid) {
    if (!window.liked_sid_set) window.liked_sid_set = [];
    // migrate legacy Set in place
    if (typeof Set !== "undefined" && window.liked_sid_set instanceof Set) {
        window.liked_sid_set = normalizeLikedList(window.liked_sid_set);
    }
    if (!Array.isArray(window.liked_sid_set)) window.liked_sid_set = normalizeLikedList(window.liked_sid_set);
    if (window.liked_sid_set.indexOf(sid) === -1) window.liked_sid_set.push(sid);
    saveLikedList();
}
function likedDelete(sid) {
    if (!window.liked_sid_set) return;
    if (typeof Set !== "undefined" && window.liked_sid_set instanceof Set) {
        window.liked_sid_set.delete(sid);
        // migrate to Array on next save
        saveLikedList();
        return;
    }
    if (Array.isArray(window.liked_sid_set)) {
        var i = window.liked_sid_set.indexOf(sid);
        if (i !== -1) window.liked_sid_set.splice(i, 1);
        saveLikedList();
    }
}
if (!window.liked_sid_set_callbacks) window.liked_sid_set_callbacks = [];
if (!window.video_sid_set_callbacks) window.video_sid_set_callbacks = [];

// ---- Known-video registry ----
// SayoBot never flags video maps, so remember ground truth locally: any
// downloaded set containing a video file gets the VIDEO badge from then
// on, regardless of provider. Stored as a plain Array (see liked note).
function normalizeSidList(val) {
    if (!val) return [];
    if (typeof Set !== "undefined" && val instanceof Set) return Array.from(val);
    if (Array.isArray(val)) return val.filter(function (x) { return x || x === 0; });
    return [];
}
function sidKey(sid) { return String(sid); }
function hasKnownVideo(sid) {    const list = window.video_sid_set;
    if (!Array.isArray(list) || sid === undefined || sid === null) return false;
    const k = sidKey(sid);
    for (let i = 0; i < list.length; ++i) {
        if (sidKey(list[i]) === k) return true;
    }
    return false;
}
function recordKnownVideo(sid) {
    if (sid === undefined || sid === null || sid === "") return;
    if (!Array.isArray(window.video_sid_set)) {
        window.video_sid_set = normalizeSidList(window.video_sid_set);
    }
    if (!hasKnownVideo(sid)) {
        window.video_sid_set.push(typeof sid === "number" ? sid : (Number(sid) || sid));
        try {
            const store = window.localforage || ((typeof localforage !== "undefined") ? localforage : null);
            if (store) store.setItem("videosidset", window.video_sid_set, function (err) { if (err) console.debug("video set list not saved:", err); });
        } catch (e) { console.debug("video set list not saved:", e); }
    }
}
function boxHasVideoBadge(box, map) {
    if (!box || !map) return;
    // Badges stay hidden while background videos are disabled.
    let videoOn = false;
    try { videoOn = !!(window.gamesettings && window.gamesettings.backgroundVideo); } catch (e) { console.debug("background video setting not read:", e); }
    if (!videoOn) return;
    function add() {
        if (box.querySelector && box.querySelector(".beatmapvideo")) return;
        // querySelector may not exist on stub/minimal DOM; fall back to scan
        if (!box.querySelector) {
            const kids = box.children || box.childNodes || [];
            for (let i = 0; i < kids.length; ++i) {
                if (kids[i] && kids[i].className === "beatmapvideo") return;
            }
        }
        let el = document.createElement("div");
        el.className = "beatmapvideo";
        el.innerText = "VIDEO";
        el.title = "This beatmap has a background video";
        (box.badges || box).appendChild(el);
    }
    if (map.video || hasKnownVideo(map.sid) || (box.sid !== undefined && hasKnownVideo(box.sid))) {
        add();
        return;
    }
    // video registry may load after the box; re-check once ready
    if (!window.video_sid_set) {
        window.video_sid_set_callbacks.push(function () { boxHasVideoBadge(box, map); });
    }
}

// "Local" on the cards of maps kept in this browser (scripts/oszcache.js),
// kept in step as maps are downloaded or dropped.
function syncCachedBadge(box) {
    const cache = window.oszCache;
    const on = !!(cache && box.sid !== undefined && cache.has(box.sid));
    let el = box.cachedBadge;
    if (on && !el) {
        el = document.createElement("div");
        el.className = "beatmapcached";
        el.innerText = "Local";
        el.title = "Kept in this browser: plays without downloading again";
        const row = box.badges || box;
        row.insertBefore(el, row.firstChild);
        box.cachedBadge = el;
    } else if (!on && el) {
        if (el.parentNode) el.parentNode.removeChild(el);
        box.cachedBadge = null;
    }
    if (box.classList) box.classList.toggle("cached", on);
}
let cacheListening = false;
function listenToCache() {
    if (cacheListening || !window.oszCache || !document.querySelectorAll) return;
    cacheListening = true;
    window.oszCache.onChange(function (sid) {
        const boxes = document.querySelectorAll(".beatmapbox");
        for (let i = 0; i < boxes.length; ++i) {
            if (sid === null || String(boxes[i].sid) === String(sid)) syncCachedBadge(boxes[i]);
        }
    });
}

function starname(star) {
    if (typeof (star) == "null") return "unknown";
    if (typeof (star) == "undefined") return "unknown";
    if (star < 2) return "easy";
    if (star < 2.7) return "normal";
    if (star < 4) return "hard";
    if (star < 5.3) return "insane";
    if (star < 6.5) return "expert";
    return "expert-plus";
}

// star: number; numerical representation of star rating
// returns an html element used in difficulty selection menu
function createStarRow(star) {
    let row = document.createElement("div");
    row.className = "star-row";
    for (let i = 0; i < 10; ++i) {
        let container = document.createElement("div");
        container.className = "imgcontainer";
        let img = document.createElement("img");
        container.appendChild(img);
        row.appendChild(container);
        img.src = "star.png";
        let value = Math.min(Math.max(star - i, 0), 1);
        let size = 8 + value * 10;
        let pad = (1 - value) * 5;
        let style = "width:" + size + "px;";
        style += "bottom:" + pad + "px;";
        style += "left:" + pad + "px;";
        if (value == 0) {
            style += "opacity:0.4;";
        }
        img.setAttribute("style", style);
    }
    return row;
}
// Closes the open difficulty list, if any; returns the card it was on.
// The list folds away (style/main.css: .difficulty-box.closing) and goes
// when that ends; at once when the system asks for less motion.
function closeDifficultyList() {
    const list = window.currentDifficultyList;
    if (!list) return null;
    window.currentDifficultyList = null;
    window.removeEventListener("click", list.clicklistener, false);
    if (list.keylistener) document.removeEventListener("keydown", list.keylistener, true);
    const owner = list.parentElement;
    if (!owner) return null;
    let done = false;
    const finish = function () {
        if (done) return;
        done = true;
        if (list.parentElement) list.parentElement.removeChild(list);
        // the card stays over the cards after it while its list folds
        if (owner.classList && !owner.querySelector(".difficulty-box")) owner.classList.remove("open");
    };
    let still = false;
    try { still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { console.debug("reduced motion preference not read:", e); }
    if (still || !list.classList || !list.addEventListener) {
        finish();
        return owner;
    }
    list.classList.add("closing");
    list.addEventListener("animationend", function (e) { if (e.target === list) finish(); });
    setTimeout(finish, 260); // no animationend when hidden
    return owner;
}
// The difficulties of a card, in a list that opens under it (over it when
// only that has room), so the card stays in sight. One list at a time: a
// click outside, Esc or a second click on the card closes it. Returns false
// when the click closed the card's list.
// A difficulty picked while the game is still loading (silently: the
// loading lines at the bottom left show while a pick waits for them,
// style/main.css) starts once it has loaded. The last pick wins; one
// whose list was closed meanwhile does not start.
let pickWaiting = null;
function waitForGame(item) {
    const first = !pickWaiting;
    if (pickWaiting && pickWaiting !== item) pickWaiting.classList.remove("downloading");
    pickWaiting = item;
    item.classList.add("downloading");
    const box = document.getElementById("statuslines");
    if (box) box.classList.add("waiting");
    // phones: fullscreen and sideways while this tap allows it
    // (scripts/launchgame.js), undone if the map does not open
    if (window.webosuSideways) window.webosuSideways.begin();
    if (!first) return;
    window.addEventListener("webosu-ready", function once() {
        window.removeEventListener("webosu-ready", once);
        const it = pickWaiting;
        pickWaiting = null;
        if (box) box.classList.remove("waiting");
        if (it) it.classList.remove("downloading");
        if (it && it.isConnected) it.activate(true);
        else if (window.webosuSideways) window.webosuSideways.cancel();
    });
}

function createDifficultyList(boxclicked, event) {
    if (event && event.stopPropagation) event.stopPropagation();
    if (closeDifficultyList() === boxclicked) return false;
    // one still folding away on this card goes now
    const folding = boxclicked.querySelectorAll ? boxclicked.querySelectorAll(".difficulty-box.closing") : [];
    for (let i = 0; i < folding.length; ++i) folding[i].remove();
    let rect = boxclicked.getBoundingClientRect();
    // create list
    let difficultyBox = document.createElement("div");
    window.currentDifficultyList = difficultyBox;
    difficultyBox.className = "difficulty-box";
    boxclicked.appendChild(difficultyBox);
    var closeOutside = function () { closeDifficultyList(); };
    window.addEventListener("click", closeOutside, false);
    difficultyBox.clicklistener = closeOutside;
    var closeOnEsc = function (e) {
        if (e.key !== "Escape" || window.currentDifficultyList !== difficultyBox) return;
        e.stopPropagation();
        closeDifficultyList();
    };
    document.addEventListener("keydown", closeOnEsc, true);
    difficultyBox.keylistener = closeOnEsc;
    // fill list
    for (let i = 0; i < boxclicked.data.length; ++i) {
        // add a row
        let difficultyItem = document.createElement("div");
        difficultyItem.className = "difficulty-item";
        difficultyBox.appendChild(difficultyItem);
        difficultyItem.data = boxclicked.data[i];
        difficultyItem.box = boxclicked;
        // add ring icon representing star
        let ringbase = document.createElement("div");
        let ring = document.createElement("div");
        ringbase.className = "bigringbase";
        ring.className = "bigring";
        ring.classList.add(starname(boxclicked.data[i].star));
        difficultyItem.appendChild(ringbase);
        difficultyItem.appendChild(ring);
        // add version name & mapper
        let line = document.createElement("div");
        let version = document.createElement("div");
        let mapper = document.createElement("div");
        line.className = "versionline";
        version.className = "version";
        mapper.className = "mapper";
        line.appendChild(version);
        line.appendChild(mapper);
        difficultyItem.appendChild(line);
        version.innerText = boxclicked.data[i].version;
        // a difficulty without its own mapper takes the set's
        let creator = boxclicked.data[i].creator || (boxclicked.setdata && boxclicked.setdata.creator);
        mapper.innerText = creator ? "mapped by " + creator : "";
        // add row of stars
        difficultyItem.appendChild(createStarRow(boxclicked.data[i].star));
        // add callbacks
        difficultyItem.onhover = function () {

        }
        difficultyItem.setAttribute("tabindex", "0");
        difficultyItem.setAttribute("role", "button");
        difficultyItem.setAttribute("aria-label", "Play " + boxclicked.data[i].version);
        // fromWait: picked while the game loaded, now ready (waitForGame)
        difficultyItem.activate = function (fromWait) {
            // the game loading still: this map starts once it is ready
            if (!window.scriptReady || !window.soundReady || !window.skinReady) {
                waitForGame(this);
                return;
            }
            var box = this.box;
            var bid = this.data.bid;
            var version = this.data.version;
            // lazy: fetch full .osz only when a difficulty is picked
            if (!box.oszblob) {
                var self = this;
                if (!box.downloading) {
                    try { self.classList.add("downloading"); } catch (e) { console.debug("download mark not shown:", e); }
                }
                // phones: fullscreen and sideways while this tap allows it
                // (scripts/launchgame.js; waitForGame asked at the tap),
                // undone if the download fails
                if (window.webosuSideways) {
                    if (!fromWait) window.webosuSideways.begin();
                    box.onDownloadFailed = function () {
                        try { self.classList.remove("downloading"); } catch (e) { console.debug("download mark not cleared:", e); }
                        window.webosuSideways.cancel();
                    };
                }
                startdownload(box, function () {
                    try { self.classList.remove("downloading"); } catch (e) { console.debug("download mark not cleared:", e); }
                    self.activate();
                });
                return;
            }
            closeDifficultyList();
            launchGame(box.oszblob, bid, version);
        };
        difficultyItem.onclick = function (e) {
            this.activate();
        };
        difficultyItem.onkeydown = function (e) {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                this.activate();
            }
        };
    }
    difficultyBox.onclick = function (e) {
        e.stopPropagation();
    }
    // the best grade of each difficulty played, opening its local ranking
    // (scripts/leaderboard.js)
    if (window.webosuLeaderboard) {
        try { window.webosuLeaderboard.decorate(difficultyBox); } catch (e) { console.debug("local ranking not shown:", e); }
    }
    // over the cards after it (style/main.css: .beatmapbox.open), on screen
    // sideways: a card near the right edge opens it leftwards
    boxclicked.classList.add("open");
    try { fitDifficultyList(difficultyBox, rect); } catch (e) { console.debug("difficulty list not fitted to the window:", e); }
    return true;
}
// The list in the window, so its own scrolling reaches its last row (the
// page does not scroll on with it: overscroll-behavior contain). Below the
// card, or above when only that has room, cut to the room there; when not
// even a few rows fit either way (a phone held sideways), below, and the
// page scrolls to show it once it has unfolded: until then its scaleY
// leaves the page no room to scroll into.
const LIST_MIN = 150; // px: two rows and a half
function fitDifficultyList(list, rect) {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const nav = document.getElementById("main-nav");
    const top = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
    const GAP = 6 + 8; // from the card (.difficulty-box top), to the edge
    const below = vh - rect.bottom - GAP, above = rect.top - top - GAP;
    const h = list.offsetHeight, least = Math.min(h, LIST_MIN);
    const up = h > below && above > below && above >= least;
    if (up) list.classList.add("up");
    const room = up ? above : below;
    if (h > room) {
        list.style.maxHeight = Math.max(room, least) + "px";
        if (room < least) {
            const show = function () {
                if (window.currentDifficultyList !== list) return;
                const over = list.getBoundingClientRect().bottom + 8 - vh;
                if (over > 0) window.scrollBy({ top: over, behavior: "smooth" });
            };
            if (getComputedStyle(list).animationName === "none") show();
            else list.addEventListener("animationend", show, { once: true });
        }
    }
    const right = vw - 8 - rect.left - list.offsetWidth;
    if (right < 0) list.style.left = Math.max(8 - rect.left, right) + "px";
}
// A card's click: its difficulties and its preview (not again when the
// click closes the list).
function onBeatmapBoxClick(box, e) {
    if (createDifficultyList(box, e) === false) return;
    try { startpreview(box); } catch (err) { console.error(err); }
}

// A card's right-click menu (scripts/contextmenu.js): its difficulties and
// preview; favourite, save the .osz, delete the copy kept here; the set's
// ID, its page on osu!, more by the artist or the mapper. Cards without
// details (Local's "Details unavailable") get what needs only the ID.
function beatmapMenuItems(box) {
    var sid = box.sid, sd = box.setdata || null;
    var items = [];
    if (sd) {
        var open = !!window.currentDifficultyList && window.currentDifficultyList.parentElement === box;
        items.push({
            label: open ? "Hide difficulties" : "Show difficulties",
            disabled: !box.data, // the details are still coming
            action: function () { createDifficultyList(box); },
        });
        items.push({ label: "Preview", action: function () { startpreview(box); } });
        items.push("-");
        if (typeof box.like === "function" && window.liked_sid_set) {
            var liked = likedHas(sid);
            items.push({
                label: liked ? "Remove from favourites" : "Add to favourites",
                action: function () { (liked ? box.undolike : box.like)({ stopPropagation: function () {} }); },
            });
        }
        items.push({ label: "Save .osz", action: function () { saveOsz(box); } });
    }
    // Local and the lists with Batch download (scripts/views.js)
    var list = box.parentNode;
    if (list && typeof list.pickCard === "function") {
        var picked = typeof list.isPicked === "function" && list.isPicked(box);
        items.push({ label: picked ? "Deselect" : "Select", action: function () { list.pickCard(box); } });
    }
    var cache = window.oszCache;
    if (cache && cache.has(sid)) items.push({ label: "Delete from Local", danger: true, action: function () { deleteFromLocal(box); } });
    items.push("-");
    items.push({ label: "Copy beatmap set ID", hint: String(sid), action: function () { copySetId(sid); } });
    items.push({
        label: "Open on the osu! website",
        action: function () { window.open("https://osu.ppy.sh/beatmapsets/" + encodeURIComponent(sid), "_blank", "noopener"); },
    });
    // Search's fields: 2 is the artist, 4 the mapper (scripts/sayosearch.js)
    if (sd && sd.artist) items.push({
        label: "Search this artist", hint: sd.artist,
        action: function () { location.hash = "#search?q=" + encodeURIComponent(sd.artist) + "&in=2"; },
    });
    if (sd && sd.creator) items.push({
        label: "Search this mapper", hint: sd.creator,
        action: function () { location.hash = "#search?q=" + encodeURIComponent(sd.creator) + "&in=4"; },
    });
    return items;
}
// The set's .osz as a file, named as osu! names them ("123 Artist - Title.osz")
function saveOsz(box) {
    startdownload(box, function (blob) {
        var sd = box.setdata || {};
        var name = (box.sid + " " + (sd.artist || "") + " - " + (sd.title || "")).replace(/[\\/:*?"<>|]+/g, "_").trim() + ".osz";
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    });
}
function copySetId(sid) {
    var text = String(sid);
    var say = function (msg) { if (window.webosuMenu) window.webosuMenu.notify(msg); };
    var fallback = function () {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;left:-9999px;top:0";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { console.debug("copy command failed:", e); }
        ta.remove();
        say(ok ? "Copied set ID " + text + "." : "Could not copy.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { say("Copied set ID " + text + "."); }, fallback);
    } else fallback();
}
// The copy kept here goes when the notice does, so Undo can keep it. On
// the Local view the card's own delete does it (box.localDelete).
function deleteFromLocal(box) {
    if (typeof box.localDelete === "function") { box.localDelete(); return; }
    var cache = window.oszCache, sid = box.sid;
    if (!cache || !cache.has(sid)) return;
    var badge = box.cachedBadge;
    if (badge) badge.style.display = "none";
    var forget = function () { cache.remove(sid); }; // its badges go then (listenToCache)
    if (!window.webosuMenu) { forget(); return; }
    window.webosuMenu.notify("Deleted from Local.", {
        undo: function () { if (badge) badge.style.display = ""; },
        done: forget,
    });
}


var NSaddBeatmapList = {

    addlikeicon: function (box) {
        let icon = document.createElement("div");
        icon.className = "beatmaplike";
        icon.setAttribute("hidden", "");
        icon.setAttribute("tabindex", "0");
        icon.setAttribute("role", "button");
        icon.setAttribute("aria-label", "Favourite beatmap");
        (box.foot || box).appendChild(icon);
        // keyboard activation mirrors click
        icon.onkeydown = function (e) {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                if (typeof icon.onclick === "function") icon.onclick(e);
            }
        };
        box.initlike = function () {
            if (!window.liked_sid_set || !box.sid) {
                return;
            }
            // migrate legacy Set to Array once loaded
            if (typeof Set !== "undefined" && window.liked_sid_set instanceof Set) {
                window.liked_sid_set = normalizeLikedList(window.liked_sid_set);
            }
            if (likedHas(box.sid)) {
                icon.classList.add("icon-heart");
                icon.setAttribute("aria-pressed", "true");
                icon.onclick = box.undolike;
            }
            else {
                icon.classList.add("icon-heart-empty");
                icon.setAttribute("aria-pressed", "false");
                icon.onclick = box.like;
            }
            icon.removeAttribute("hidden");
        }
        box.like = function (e) {
            e.stopPropagation();
            likedAdd(box.sid);
            icon.classList.add("hint-liked");
            icon.setAttribute("aria-pressed", "true");
            icon.onclick = box.undolike;
            icon.classList.remove("icon-heart-empty");
            icon.classList.add("icon-heart");
        }
        box.undolike = function (e) {
            e.stopPropagation();
            likedDelete(box.sid);
            icon.onclick = box.like;
            icon.classList.remove("icon-heart");
            icon.classList.add("icon-heart-empty");
            icon.classList.remove("hint-liked");
            icon.setAttribute("aria-pressed", "false");
        }
        if (window.liked_sid_set) {
            box.initlike();
        }
        else {
            if (!window.liked_sid_set_callbacks)
                window.liked_sid_set_callbacks = [];
            window.liked_sid_set_callbacks.push(box.initlike);
        }
    },

    // map contains key: sid, title, artist, creator
    addpreviewbox: function (map, list) {
        function approvedText(status) {
            if (status == 4) return "LOVED";
            if (status == 3) return "QUALIFIED";
            if (status == 2) return "APPROVED";
            if (status == 1) return "RANKED";
            if (status == 0) return "PENDING";
            if (status == -1) return "WIP";
            if (status == -2) return "GRAVEYARD";
            return "UNKNOWN";
        }
        // create container of beatmap on web page
        let pBeatmapBox = document.createElement("div");
        pBeatmapBox.setdata = map;
        pBeatmapBox.sid = map.sid;
        let pBeatmapCover = document.createElement("img");
        let pBeatmapCoverOverlay = document.createElement("div");
        let pBeatmapTitle = document.createElement("div");
        let pBeatmapArtist = document.createElement("div");
        let pBeatmapCreator = document.createElement("div");
        let pBeatmapApproved = document.createElement("div");
        pBeatmapBox.className = "beatmapbox";
        pBeatmapCover.className = "beatmapcover";
        pBeatmapCoverOverlay.className = "beatmapcover-overlay";
        pBeatmapTitle.className = "beatmaptitle";
        pBeatmapArtist.className = "beatmapartist";
        pBeatmapCreator.className = "beatmapcreator";
        pBeatmapApproved.className = "beatmapapproved";
        pBeatmapBox.appendChild(pBeatmapCover);
        pBeatmapBox.appendChild(pBeatmapCoverOverlay);
        pBeatmapBox.appendChild(pBeatmapTitle);
        pBeatmapBox.appendChild(pBeatmapArtist);
        pBeatmapBox.appendChild(pBeatmapCreator);
        pBeatmapBox.appendChild(pBeatmapApproved);
        // the bottom row: difficulties and length (they come with the
        // details, addMoreInfo), badges, favourite
        let pBeatmapFoot = document.createElement("div");
        pBeatmapFoot.className = "beatmapfoot";
        let pBeatmapBadges = document.createElement("div");
        pBeatmapBadges.className = "beatmapbadges";
        pBeatmapFoot.appendChild(pBeatmapBadges);
        pBeatmapBox.appendChild(pBeatmapFoot);
        pBeatmapBox.foot = pBeatmapFoot;
        pBeatmapBox.badges = pBeatmapBadges;
        // download progress along the bottom edge (downloader.js)
        let pBeatmapProgress = document.createElement("div");
        pBeatmapProgress.className = "beatmapprogress";
        pBeatmapBox.appendChild(pBeatmapProgress);
        NSaddBeatmapList.addlikeicon(pBeatmapBox);
        pBeatmapBox.menuItems = function () { return beatmapMenuItems(pBeatmapBox); };
        // set beatmap title & artist display (prefer ascii title)
        pBeatmapTitle.innerText = map.title;
        pBeatmapArtist.innerText = map.artist;
        pBeatmapCreator.innerText = "mapped by " + map.creator;
        pBeatmapCover.alt = "cover" + map.sid;
        pBeatmapCover.src = getCoverUrl(map.sid);
        pBeatmapCover.loading = "lazy";
        pBeatmapCover.width = 130;
        pBeatmapCover.height = 130;
        pBeatmapApproved.innerText = approvedText(map.approved);
        pBeatmapApproved.setAttribute("data-status", String(map.approved));
        // little "VIDEO" label for beatmaps shipping a background video.
        // map.video comes from providers exposing the flag (e.g. Mino);
        // hasKnownVideo() covers sets confirmed from a previous download.
        boxHasVideoBadge(pBeatmapBox, map);
        listenToCache();
        syncCachedBadge(pBeatmapBox);
        if (list) {
            list.appendChild(pBeatmapBox);
        }
        return pBeatmapBox;
    },

    addStarRings: function (box, data) {
        // get star ratings
        let stars = [];
        for (let i = 0; i < data.length; ++i) {
            stars.push(data[i].star);
        }
        let row = document.createElement("div");
        row.className = "beatmap-difficulties";
        (box.foot || box).appendChild(row);
        // show all of them if can be fit in
        if (stars.length <= 8) {
            for (let i = 0; i < stars.length; ++i) {
                let difficultyRing = document.createElement("div");
                difficultyRing.className = "difficulty-ring";
                let s = starname(stars[i]);
                if (s.length > 0)
                    difficultyRing.classList.add(s);
                row.appendChild(difficultyRing);
            }
        }
        // show only highest star and count otherwise
        else {
            let difficultyRing = document.createElement("div");
            difficultyRing.className = "difficulty-ring";
            let s = starname(stars[stars.length - 1]);
            if (s.length > 0)
                difficultyRing.classList.add(s);
            row.appendChild(difficultyRing);
            let cnt = document.createElement("span");
            cnt.className = "difficulty-count";
            cnt.innerText = stars.length;
            row.appendChild(cnt);
        }
        if (data.length == 0) {
            let cnt = document.createElement("span");
            cnt.className = "difficulty-count";
            cnt.innerText = "no std map";
            row.appendChild(cnt);
        }
    },

    addLength: function (box, data) {
        // show length & bpm
        let length = 0;
        let bpm = 0;
        for (let i = 0; i < data.length; ++i) {
            length = Math.max(length, data[i].length);
            bpm = Math.max(bpm, data[i].BPM);
        }
        // let pBeatmapBPM = document.createElement("div");
        // pBeatmapBPM.className = "beatmapbpm";
        // box.appendChild(pBeatmapBPM);
        // pBeatmapBPM.innerText = Math.round(bpm) + "♪";
        let pBeatmapLength = document.createElement("div");
        pBeatmapLength.className = "beatmaplength";
        (box.foot || box).appendChild(pBeatmapLength);
        pBeatmapLength.innerText = Math.floor(length / 60) + ":" + (length % 60 < 10 ? "0" : "") + (length % 60);
    },

    addMoreInfo: function (box, data) {
        // remove all but osu std mode
        data = data.filter(function (o) { return o.mode == 0; });
        data = data.sort(function (a, b) { return Math.sign(a.star - b.star); });
        box.data = data;
        NSaddBeatmapList.addStarRings(box, data);
        NSaddBeatmapList.addLength(box, data);
        // the Search view checks the ranges against them (scripts/views.js)
        if (typeof box.onDetails === "function") {
            try { box.onDetails(data); } catch (e) { console.error(e); }
        }
    },

    // async
    requestMoreInfo: async function (box) {
        const url = getInfoUrl(box.sid);

        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error("HTTP " + response.status);
            const res = await response.json();
            NSaddBeatmapList.addMoreInfo(box, currentProviders().browse.normalizeDetails(res));
        } catch (error) {
            console.error("Error fetching additional info for beatmap:", error);
        }
    }
}

// Parses genre/lang selector values like "2+64+256" into bitmask sums.
// (The old code eval()'d these attributes; Number() alone returns NaN.)
function parseMaskSum(v) {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    let sum = 0, any = false;
    const parts = String(v).split("+");
    for (let i = 0; i < parts.length; ++i) {
        const p = parts[i].trim();
        if (!p) continue;
        const n = Number(p);
        if (!Number.isFinite(n)) return null;
        sum += n;
        any = true;
    }
    return any ? sum : null;
}

// async
// adds symbols of these beatmap packs to webpage
// listurl: url of api request that returns a list of beatmap packs
// list: DOM element to insert beatmaps into
// filter, maxsize: does't apply if not specified
// isCancelled: optional () => bool; when true after the list fetch, nothing
//   is appended and {count:0, end:false, cancelled:true} is returned
// listOpts: optional { kind, offset, limit, fetchSize, genre, lang } describing
//   the request for provider normalization (Mino sorts/filters client-side).
// returns: { count, end } — boxes appended, and whether the provider reports
//   end-of-data. On transport error appends a note and returns {count:-1}.
// Note that some beatmaps may not contain std mode, so we request more maps than we need
async function addBeatmapList(listurl, list, filter, maxsize, isCancelled, listOpts) {
    if (!list) list = document.getElementById("beatmap-list");
    if (!list) {
        console.error("addBeatmapList: no target list element");
        return { count: -1, end: false };
    }
    const browse = currentProviders().browse;
    const opts = listOpts || {};
    // the rows asked for; maxsize caps what is shown after the filter, so a
    // filtered list (std only) is not cut to maxsize before filtering
    const limit = opts.limit || maxsize || 20;
    try {
        console.info("[beatmaps]", browse.id, opts.kind || "custom", "offset", opts.offset || 0);
    } catch (e) { console.debug("beatmap list request not logged:", e); }

    // request beatmap pack list
    let res;
    try {
        const response = await fetch(listurl);
        if (!response.ok) throw new Error("HTTP " + response.status);
        res = await response.json();
    } catch (error) {
        console.error("Error fetching beatmap list:", error);
        let note = document.createElement("div");
        note.innerText = "Could not load beatmaps (network error). Please retry.";
        list.appendChild(note);
        return { count: -1, end: false };
    }
    let sets;
    try {
        sets = browse.normalizeList(res, {
            offset: opts.offset || 0,
            limit: limit,
            fetchSize: opts.fetchSize || limit,
            kind: opts.kind,
            genre: opts.genre,
            lang: opts.lang,
        });
    } catch (error) {
        console.error("Error normalizing beatmap list:", error);
        return { count: -1, end: false };
    }
    if (!Array.isArray(sets)) sets = [];
    const end = browse.rawCount(res) < (opts.fetchSize || limit);
    if (isCancelled && isCancelled()) return { count: 0, end: end, cancelled: true };
    let rows = sets;

    if (filter) {
        rows = rows.filter(filter);
    }
    if (maxsize) {
        rows = rows.slice(0, maxsize);
    }

    const count = await renderBeatmapRows(rows, list);
    return { count: count, end: end };
}

// Cards for list rows (SayoBot-shaped), shown at once, then their details
// (difficulties, length) five at a time, after which a click opens the
// difficulty list. decorate(box, row) runs on each new card first.
// Resolves the number of cards added.
async function renderBeatmapRows(rows, list, decorate) {
    // One malformed entry must not kill the whole page (per-box guard).
    const items = [];
    for (let i = 0; i < rows.length; ++i) {
        try {
            const box = NSaddBeatmapList.addpreviewbox(rows[i], list);
            if (decorate) decorate(box, rows[i]);
            items.push({ data: rows[i], box: box });
        } catch (e) {
            console.error("Skipping malformed beatmap entry:", e);
        }
    }

    // fetch extra info concurrently with a small pool.
    // (Previously serial: one slow round-trip per beatmap.)
    let next = 0;
    const CONCURRENCY = 5;
    async function worker() {
        while (next < items.length) {
            const idx = next++;
            const b = items[idx].box;
            b.sid = items[idx].data.sid;
            try {
                await NSaddBeatmapList.requestMoreInfo(b);
            } catch (e) {
                console.error(e);
            }
            // bind after info arrives (difficulty menu needs box.data);
            // IIFE avoids the classic loop-closure bug.
            // Click = preview audio only. Full .osz downloads on difficulty pick.
            b.onclick = (function (bb) {
                return function (e) { onBeatmapBoxClick(bb, e); };
            })(b);
        }
    }
    const workers = [];
    for (let w = 0; w < Math.min(CONCURRENCY, items.length); ++w) workers.push(worker());
    await Promise.all(workers);

    if (window.beatmaplistLoadedCallback) {
        window.beatmaplistLoadedCallback();
        window.beatmaplistLoadedCallback = null;
        // to make sure it's called only once
    }
    return items.length;
}

// Convenience: build the provider URL for a list kind and fetch it.
// kind: latest | popular | search | genre | random
// o: { limit, offset, keyword, genre, lang, filter, maxsize, isCancelled, list }
function addBeatmapKind(kind, list, o) {
    o = o || {};
    if (!list) list = document.getElementById("beatmap-list");
    const r = buildListUrl(kind, o.offset || 0, {
        limit: o.limit || 20,
        keyword: o.keyword,
        genre: o.genre,
        lang: o.lang,
    });
    return addBeatmapList(r.url, list, o.filter, o.maxsize, o.isCancelled, {
        kind: kind,
        offset: o.offset || 0,
        limit: o.limit || 20,
        fetchSize: r.fetchSize,
        genre: o.genre,
        lang: o.lang,
    });
}

// List predicates shared by search/genre pages (pure, unit-tested).
// Status codes match both SayoBot `approved` and osu!api-v2 `ranked`.
function statusFilter(code) {
    if (code === "any" || code === "" || code === null || code === undefined) return null;
    const n = Number(code);
    if (!Number.isFinite(n)) return null;
    return function (t) { return t && t.approved === n; };
}

// ---- Shared paginated list helper ----
// Replaces the copy-pasted `var cur / btnmore.onclick` blocks on every list
// page. Handles loading/disabled states, end-of-list, errors ("Retry"),
// double-click storms and stale responses after reset (genre switches).
// buildRequest(offset) must return { url, opts } where opts carries
// { kind, limit, fetchSize, genre, lang } for provider normalization,
// plus an optional `filter` predicate forwarded to addBeatmapList
// (a plain url string is also accepted for back-compat: opts={offset}).
// Returns { loadMore, reset, dispose } where loadMore resolves { count, end }.
// loadPage(isCancelled), when given, replaces the URL request: it adds the
// next page's cards itself and resolves { count, end } ({count: -1} on a
// network error); only its `end` ends the list.
function createBeatmapPager(listEl, moreBtn, buildRequest, pageSize, loadPage) {
    pageSize = pageSize || 20;
    if (!listEl) listEl = document.getElementById("beatmap-list");
    let offset = 0;
    let loading = false;
    let ended = false;
    let epoch = 0;
    let observer = null;
    function paintBtn() {
        if (!moreBtn) return;
        if (ended) {
            // hide via display only: never drop the inline width style
            moreBtn.style.display = "none";
            return;
        }
        moreBtn.style.display = "";
        if (loading) {
            moreBtn.innerText = "Loading…";
            moreBtn.classList.add("disabled");
        } else {
            moreBtn.classList.remove("disabled");
            moreBtn.innerText = (moreBtn.dataset && moreBtn.dataset.error === "1") ? "Retry" : "Load more";
        }
    }
    function setError(on) {
        if (moreBtn && moreBtn.dataset) moreBtn.dataset.error = on ? "1" : "";
    }
    async function loadMore() {
        if (loading || ended || !listEl) return { count: 0, end: ended };
        loading = true;
        setError(false);
        paintBtn();
        const my = epoch;
        if (loadPage) {
            let pr;
            try { pr = await loadPage(function () { return my !== epoch; }); }
            catch (e) { console.error(e); pr = { count: -1, end: false }; }
            if (my !== epoch) return { count: 0, end: false };
            loading = false;
            if (!pr || pr.count < 0) { setError(true); paintBtn(); return { count: -1, end: false }; }
            if (pr.end) ended = true;
            paintBtn();
            return { count: pr.count, end: ended };
        }
        let req = buildRequest(offset);
        if (typeof req === "string") req = { url: req, opts: {} };
        req.opts = req.opts || {};
        if (req.opts.offset === undefined) req.opts.offset = offset;
        if (req.opts.limit === undefined) req.opts.limit = pageSize;
        // fetchSize may exceed the page (Mino popular fetches 100-row
        // batches and slices 20); buildListUrl reports it via req.fetchSize.
        if (req.opts.fetchSize === undefined) {
            req.opts.fetchSize = (req.fetchSize !== undefined) ? req.fetchSize : pageSize;
        }
        const hasFilter = !!req.filter;
        let r;
        try {
            r = await addBeatmapList(req.url, listEl, req.filter || null, null, function () { return my !== epoch; }, req.opts);
        } catch (e) {
            console.error(e);
            r = { count: -1, end: false };
        }
        if (my !== epoch) return { count: 0, end: false }; // superseded by reset()
        loading = false;
        if (r && r.cancelled) return { count: 0, end: false };
        const n = (r && typeof r.count === "number") ? r.count : 0;
        const end = !!(r && r.end);
        if (n < 0) {
            // transport error: stay on the same offset so Retry re-requests it
            setError(true);
            paintBtn();
            return { count: n, end: false };
        }
        offset += pageSize;
        // With a filter active, short pages mean "nothing matched here",
        // not end-of-data: only the provider flag may end the list.
        if (end || (!hasFilter && n < pageSize)) ended = true;
        paintBtn();
        return { count: n, end: ended };
    }
    function reset() {
        epoch++; // invalidate in-flight loads
        offset = 0;
        loading = false;
        ended = false;
        setError(false);
        if (listEl) listEl.innerHTML = "";
        paintBtn();
        return loadMore();
    }
    if (moreBtn) {
        moreBtn.onclick = loadMore;
        moreBtn.onkeydown = function (e) {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                loadMore();
            }
        };
        // The next page as the button comes into view. Only when it
        // arrives: a page that leaves it in view waits for the next scroll
        // or a click, so a filter that matches little cannot run through
        // the whole list; after an error it waits for Retry.
        if (typeof IntersectionObserver !== "undefined") {
            observer = new IntersectionObserver(function (records) {
                for (let i = 0; i < records.length; ++i) {
                    if (!records[i].isIntersecting) continue;
                    if (moreBtn.dataset && moreBtn.dataset.error === "1") continue;
                    loadMore();
                }
            }, { rootMargin: "0px 0px 320px 0px" });
            observer.observe(moreBtn);
        }
    }
    paintBtn();
    // the view is gone: no more pages, no answers still on their way
    function dispose() {
        epoch++;
        if (observer) observer.disconnect();
        observer = null;
    }
    return { loadMore: loadMore, reset: reset, dispose: dispose };
}

function addBeatmapSid(sid, list) {
    if (!list) list = document.getElementById("beatmap-list");
    if (sid === undefined || sid === null || sid === "") {
        console.warn("addBeatmapSid: invalid sid", sid);
        return Promise.resolve(null);
    }
    const url = getInfoUrlV2(sid);

    return fetch(url)
        .then(function (response) {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
        })
        .then(res => {
            const set = currentProviders().browse.normalizeSet(res);
            if (!set || set.status === -1 || !set.data) {
                console.warn("Beatmap not found with sid", sid);
                return null;
            }
            // use data of first track as set data
            const box = NSaddBeatmapList.addpreviewbox(res.data, list);
            box.sid = res.data.sid;
            NSaddBeatmapList.requestMoreInfo(box);
            // Click = preview audio only. Full .osz downloads on difficulty pick.
            box.onclick = function (e) { onBeatmapBoxClick(box, e); };
            if (window.beatmaplistLoadedCallback) {
                window.beatmaplistLoadedCallback();
                window.beatmaplistLoadedCallback = null;
                // to make sure it's called only once
            }
            return box;
        })
        .catch(function (error) {
            console.error("addBeatmapSid failed for sid " + sid + ":", error);
            return null;
        });
}
