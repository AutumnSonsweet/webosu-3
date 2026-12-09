// @ts-check
// McOsu's seeking (Osu.cpp, OsuBeatmap::seekPercentPlayable): with Shift
// held, the left mouse button moves the play to where the cursor is across
// the screen, from 0 to the end of the last object; Left and Right jump
// 5 s. Each seek starts the score again (OsuBeatmap::resetScoreInt), and
// the objects after the new time afresh (OsuHitObject::onReset); those
// before it are left out, so the play is not complete and is not kept
// (OsuBeatmapStandard::onBeforeStop). playback.js does the seeking.

export const SEEK_STEP_MS = 5000;

/**
 * Where the objects end: the timeline runs from 0 to here.
 * @param {{time: number, endTime?: number}[]} hits
 */
export function playableEnd(hits) {
    let end = 0;
    for (const h of hits) end = Math.max(end, typeof h.endTime === "number" ? h.endTime : h.time);
    return end;
}

/**
 * The first object after t (hits in time order): from it on they start
 * afresh.
 * @param {{time: number}[]} hits
 * @param {number} t
 */
export function seekIndex(hits, t) {
    let lo = 0, hi = hits.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (hits[mid].time > t) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}

/** 83500 -> "1:23" @param {number} ms */
export function clockText(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

/**
 * The breaks on the timeline, as parts of it (those after the last object
 * left out).
 * @param {{start: number, end: number}[]} breaks
 * @param {number} end
 */
export function breakSpans(breaks, end) {
    if (!(end > 0)) return [];
    return breaks.filter((b) => b.start < end).map((b) => ({ from: b.start / end, to: Math.min(1, b.end / end) }));
}
