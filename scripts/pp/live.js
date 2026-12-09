// Live pp and star rating for a play (shown by overlay/stats.js and
// overlay/ppcounter.js), as lazer's pp counter works them out: the pp of
// the judgements so far against the difficulty of the map up to the last
// of them. The difficulty comes from a PpSource (source.js, engine.js).
//
// WebOsu scores a slider's head, ticks and ends one by one; pp wants one
// judgement per object, so each object is judged here as osu!stable
// judges it: a circle or spinner by its own result, a slider by the share
// of its head, ticks, repeats and tail that were hit (all: 300, at least
// half: 100, any: 50, none: a miss). Combo is WebOsu's, which counts the
// same parts; where it counts a part more or less than osu! (a tick close
// to an end), the play's best combo is scaled to osu!'s count.
import { performance, perfectPerformance } from './engine.js';

function repeatclamp(a) {
    a %= 2;
    return a > 1 ? 2 - a : a;
}

// The ticks WebOsu places on a slider (playback.js, "add slider ticks"):
// every beat / tick rate from the head over the whole slider, none within
// 10 ms of an end.
export function sliderTickTimes(hit, sliderTickRate) {
    const out = [];
    const tickDuration = hit.timing.trueMillisecondsPerBeat / sliderTickRate;
    if (!(tickDuration > 0) || !(hit.sliderTime > 0)) return out;
    const nticks = Math.floor(hit.sliderTimeTotal / tickDuration) + 1;
    for (let i = 0; i < nticks; ++i) {
        const pos = repeatclamp(i * tickDuration / hit.sliderTime);
        if (Math.min(pos, 1 - pos) * hit.sliderTime <= 10) continue;
        out.push(hit.time + i * tickDuration);
    }
    return out;
}

// WebOsu's combo for an object: the head, ticks and repeats of a slider
// and its tail, or 1.
export function comboOf(hit, sliderTickRate) {
    if (hit.type !== 'slider') return 1;
    return 1 + sliderTickTimes(hit, sliderTickRate).length + hit.repeat;
}

// osu!stable's judgement of a whole object from WebOsu's parts, or null
// while it isn't over (or hasn't been built yet).
export function objectResult(hit) {
    const j = hit.judgements;
    if (!j || !j.length) return null;
    for (let i = 0; i < j.length; ++i) if (!(j[i].points >= 0)) return null;
    if (hit.type !== 'slider') return j[0].points;
    // a tick due in the same frame as the end may be judged just after it
    if (hit.ticks && hit.nexttick < hit.ticks.length) return null;
    let total = 1 + (hit.ticks ? hit.ticks.length : 0) + hit.repeat;
    let got = j[0].points > 0 ? 1 : 0;
    if (hit.ticks) for (const t of hit.ticks) if (t.result) got++;
    // an end shows 300 when hit; a missed one shows its default (0 or 50)
    for (let i = 1; i < j.length; ++i) if (j[i].points === 300) got++;
    if (got >= total) return 300;
    if (got * 2 >= total) return 100;
    return got > 0 ? 50 : 0;
}

export class LiveStats {
    // opts: { hits, source (PpSource), rate, sliderTickRate }
    constructor(opts) {
        this.hits = opts.hits;
        this.source = opts.source;
        this.rate = opts.rate > 0 ? opts.rate : 1;
        this.mods = this.source.input.mods;
        // WebOsu's combo up to each object
        this.comboUpTo = [];
        let combo = 0;
        for (const h of this.hits) {
            combo += comboOf(h, opts.sliderTickRate || 1);
            this.comboUpTo.push(combo);
        }
        // objects judged so far, in order
        this.next = 0;
        this.great = 0;
        this.ok = 0;
        this.meh = 0;
        this.miss = 0;
        this.maxCombo = 0;
        this.pp = 0;
        // the attributes the pp is against (null: none yet)
        this.attr = null;
        this.seen = -1;
        this.ss = null;
        // hit errors (ms of map time) for the unstable rate
        this.errSum = 0;
        this.errSq = 0;
        this.errN = 0;
    }

    get judged() { return this.great + this.ok + this.meh + this.miss; }

    /** The whole map's attributes, once known. */
    get full() { return this.source.full; }

    // stars of the map up to the last judged object, and of all of it
    get liveStars() { return this.judged > 0 && this.attr ? this.attr.starRating : 0; }
    get totalStars() { return this.full ? this.full.starRating : 0; }

    /** pp of a perfect play of the whole map (0 until known). */
    get ssPP() {
        if (this.ss === null && this.full) this.ss = perfectPerformance(this.full, this.mods);
        return this.ss === null ? 0 : this.ss;
    }

    // Unstable rate: 10 x the standard deviation of the hit errors, in
    // real time (as lazer shows it).
    get unstableRate() {
        if (this.errN < 2) return 0;
        const mean = this.errSum / this.errN;
        const v = Math.max(0, this.errSq / this.errN - mean * mean);
        return 10 * Math.sqrt(v) / this.rate;
    }

    hitError(ms) {
        this.errSum += ms;
        this.errSq += ms * ms;
        this.errN++;
    }

    // A seek (playback.js): counted again from nothing, from object k on.
    seek(k) {
        this.next = k;
        this.great = this.ok = this.meh = this.miss = 0;
        this.maxCombo = 0;
        this.pp = 0;
        this.attr = null;
        this.errSum = this.errSq = this.errN = 0;
    }

    // Judge the objects that have ended since the last call; true when
    // something shown may have changed (a judgement, the combo, new
    // attributes). maxCombo: the play's best combo so far.
    advance(maxCombo) {
        let changed = false;
        this.source.pump();
        while (this.next < this.hits.length) {
            const r = objectResult(this.hits[this.next]);
            if (r === null) break;
            if (r >= 300) this.great++;
            else if (r >= 100) this.ok++;
            else if (r >= 50) this.meh++;
            else this.miss++;
            this.next++;
            changed = true;
        }
        if (maxCombo !== this.maxCombo) {
            this.maxCombo = maxCombo;
            changed = true;
        }
        if (this.seen !== this.source.version) {
            this.seen = this.source.version;
            changed = true;
        }
        if (changed) this.pp = this.value();
        return changed;
    }

    // pp of the judgements so far against the map up to the last of them
    // (after a seek, those since it: as McOsu counts them); while those
    // attributes aren't known yet, the last pp stays
    value() {
        const n = this.judged;
        if (!n) {
            this.attr = null;
            return 0;
        }
        const attr = this.next >= this.hits.length ? this.full
            : this.source.attributesAt(this.hits[this.next - 1].endTime);
        if (!attr) return this.pp;
        this.attr = attr;
        const scale = attr.maxCombo / this.comboUpTo[this.next - 1];
        const combo = Math.min(attr.maxCombo, Math.round(this.maxCombo * scale));
        return performance(attr, { great: this.great, ok: this.ok, meh: this.meh, miss: this.miss }, combo, this.mods);
    }
}
