// Local leaderboards: the plays kept in History (window.playHistory1000)
// of one difficulty, best first: by pp, then score (plays saved before pp
// was kept come after those with it), the earlier of equal plays first.
// Autoplay and failed plays don't count.
//
// In the beatmap lists, a difficulty with plays shows the grade of its
// best at the right of its row (addbeatmaplist.js calls decorate). A click
// on the grade opens the difficulty's top plays under the row instead of
// starting it. The results screen tells where a play ranks
// (overlay/score.js calls rankOf).
(function () {
    "use strict";
    var TOP = 10;
    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    function num(x) {
        if (x === null || x === undefined || x === "") return null;
        var n = Number(x);
        return isFinite(n) ? n : null;
    }
    // plays saved before v 2 said DA whether or not it was on
    function modsOf(p) {
        var l = String(p.mods || "").split(/[+,\s]+/).filter(Boolean);
        return p.v ? l : l.filter(function (m) { return m !== "DA"; });
    }
    function counts(p) {
        return !!p && p.grade !== "F" && modsOf(p).indexOf("AT") === -1;
    }
    // the same difficulty: by beatmap ID when both have one, else by set
    // and difficulty name (maps opened from a file may have no IDs)
    function sameDifficulty(p, d) {
        if (num(d.bid) > 0 && num(p.bid) > 0) return String(p.bid) === String(d.bid);
        return String(p.sid) === String(d.sid) && String(p.version) === String(d.version);
    }
    function compare(a, b) {
        var pa = num(a.pp), pb = num(b.pp);
        pa = pa === null ? -1 : pa;
        pb = pb === null ? -1 : pb;
        return pb - pa || (num(b.score) || 0) - (num(a.score) || 0) || (a.time || 0) - (b.time || 0);
    }
    /**
     * The plays of a difficulty that count, best first.
     * @param {any[]} history
     * @param {{ bid?: any, sid?: any, version?: string }} d
     */
    function ranking(history, d) {
        if (!Array.isArray(history) || !d) return [];
        return history.filter(function (p) { return counts(p) && sameDifficulty(p, d); }).sort(compare);
    }
    /** where a kept play ranks: { rank, of }, or null when it doesn't count */
    function rankOf(history, play) {
        if (!counts(play)) return null;
        var r = ranking(history, play);
        var i = r.indexOf(play);
        return i < 0 ? null : { rank: i + 1, of: r.length };
    }

    // ---- the beatmap lists ----
    function make(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    function gradeClass(g) {
        return "grade-" + String(g || "").replace(/[^A-Za-z]/g, "");
    }
    function when(t) {
        var d = t ? new Date(t) : null;
        if (!d || isNaN(d.getTime())) return "-";
        var two = function (n) { return (n < 10 ? "0" : "") + n; };
        return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + " " + two(d.getHours()) + ":" + two(d.getMinutes());
    }
    function row(p, i) {
        var r = make("div", "lr-play");
        r.appendChild(make("span", "lr-rank", "#" + (i + 1)));
        var g = make("span", "lr-grade " + gradeClass(p.grade), String(p.grade || "-"));
        g.setAttribute("translate", "no");
        r.appendChild(g);
        var top = make("div", "lr-line");
        var score = num(p.score);
        top.appendChild(make("b", "lr-score", score === null ? "-" : score.toLocaleString("en-US")));
        if (p.combo !== undefined && p.combo !== null) top.appendChild(make("small", "lr-combo", p.combo + "x" + (p.fc ? " FC" : "")));
        top.appendChild(make("small", "lr-acc", p.acc || "-"));
        var pp = num(p.pp);
        top.appendChild(make("b", "lr-pp", pp === null ? "-" : Math.round(pp) + "pp"));
        r.appendChild(top);
        var sub = make("div", "lr-line lr-sub");
        modsOf(p).forEach(function (m) {
            var chip = make("span", "lr-mod", m);
            chip.setAttribute("translate", "no");
            sub.appendChild(chip);
        });
        sub.appendChild(make("time", "lr-time", when(p.time)));
        r.appendChild(sub);
        return r;
    }
    function panel(plays) {
        var box = make("div", "local-ranking");
        box.setAttribute("role", "region");
        box.setAttribute("aria-label", "Local ranking");
        plays.slice(0, TOP).forEach(function (p, i) { box.appendChild(row(p, i)); });
        if (plays.length > TOP) box.appendChild(make("div", "lr-more", plays.length - TOP + " more in History"));
        box.onclick = function (e) { e.stopPropagation(); };
        return box;
    }
    /**
     * Gives each difficulty row of an open list its best grade, a button
     * that opens its top plays under it.
     * @param {HTMLElement} list the .difficulty-box
     * @param {any[]} [history] window.playHistory1000 when left out
     */
    function decorate(list, history) {
        history = history || window.playHistory1000;
        if (!list || !Array.isArray(history) || !history.length) return;
        var items = Array.prototype.filter.call(list.children, function (el) { return el.classList.contains("difficulty-item"); });
        for (var i = 0; i < items.length; ++i) {
            (function (item) {
                var data = item.data || {};
                var card = item.box || {};
                var sid = card.sid !== undefined ? card.sid : card.setdata && card.setdata.sid;
                var plays = ranking(history, { bid: data.bid, sid: sid, version: data.version });
                if (!plays.length) return;
                var best = plays[0];
                var btn = make("button", "local-best " + gradeClass(best.grade), String(best.grade || "-"));
                btn.type = "button";
                btn.setAttribute("translate", "no");
                var label = "Local ranking, " + plays.length + (plays.length === 1 ? " play" : " plays");
                btn.title = label;
                btn.setAttribute("aria-label", label);
                btn.setAttribute("aria-expanded", "false");
                item.classList.add("ranked");
                var open = null;
                btn.onclick = function (e) {
                    e.stopPropagation();
                    if (open) {
                        if (open.parentNode) open.parentNode.removeChild(open);
                        open = null;
                        btn.setAttribute("aria-expanded", "false");
                        return;
                    }
                    open = panel(plays);
                    var at = Array.prototype.indexOf.call(list.children, item);
                    list.insertBefore(open, list.children[at + 1] || null);
                    btn.setAttribute("aria-expanded", "true");
                };
                // Enter and Space on the grade open it, not the map
                btn.onkeydown = function (e) {
                    if (e.key === "Enter" || e.key === " ") e.stopPropagation();
                };
                item.appendChild(btn);
            })(items[i]);
        }
    }

    window.webosuLeaderboard = { ranking: ranking, rankOf: rankOf, decorate: decorate, compare: compare };
})();
