// @ts-check
// A difficulty's own offset, osu!stable's local offset: + and - during play
// move its notes 5 ms later or earlier (1 ms with Alt), and it is kept for
// the next time in localStorage. Positive: the notes later against the
// music, as in osu! (McOsu's OsuBeatmap::update takes it off the music's
// time), the same way round as WebOsu's own audio offset.

const STORE = "localoffsets";
const LIMIT = 300;

/**
 * Which difficulty: its beatmap id, else its names.
 * @param {Record<string, any>} metadata
 */
export function offsetKey(metadata) {
    const m = metadata || {};
    const id = Number(m.BeatmapID);
    if (id > 0) return "b" + id;
    return ["m", m.Artist, m.Title, m.Creator, m.Version].join("|");
}

/** @param {Storage | undefined} storage */
function load(storage) {
    try {
        const v = JSON.parse((storage && storage.getItem(STORE)) || "{}");
        return v && typeof v === "object" ? v : {};
    } catch (e) {
        return {};
    }
}

/** @returns {Storage | undefined} */
function defaultStorage() {
    try {
        return typeof localStorage !== "undefined" ? localStorage : undefined;
    } catch (e) {
        return undefined; // storage refused (a sandboxed page)
    }
}

/**
 * The offset kept for a difficulty, in ms.
 * @param {string} key
 * @param {Storage} [storage]
 */
export function localOffset(key, storage = defaultStorage()) {
    const v = Number(load(storage)[key]);
    return Number.isFinite(v) ? Math.max(-LIMIT, Math.min(LIMIT, Math.round(v))) : 0;
}

/**
 * Keeps a difficulty's offset (0: forgotten). Returns it as kept.
 * @param {string} key
 * @param {number} ms
 * @param {Storage} [storage]
 */
export function setLocalOffset(key, ms, storage = defaultStorage()) {
    const v = Math.max(-LIMIT, Math.min(LIMIT, Math.round(ms) || 0));
    const all = load(storage);
    if (v) all[key] = v;
    else delete all[key];
    try {
        if (storage) storage.setItem(STORE, JSON.stringify(all));
    } catch (e) {
        console.debug("local offset not kept:", e);
    }
    return v;
}

/**
 * How far a key moves the offset: +-5 ms, +-1 with Alt; 0 for other keys
 * and for Ctrl/Cmd with them (the browser's zoom).
 * @param {{code?: string, key?: string, altKey?: boolean, ctrlKey?: boolean, metaKey?: boolean}} e
 */
export function offsetStep(e) {
    if (e.ctrlKey || e.metaKey) return 0;
    const up = e.code === "Equal" || e.code === "NumpadAdd" || e.key === "+";
    const down = e.code === "Minus" || e.code === "NumpadSubtract" || e.key === "-";
    if (!up && !down) return 0;
    return (up ? 1 : -1) * (e.altKey ? 1 : 5);
}

/** "+5 ms", "-12 ms", "0 ms" @param {number} ms */
export function offsetText(ms) {
    return (ms > 0 ? "+" : "") + ms + " ms";
}
