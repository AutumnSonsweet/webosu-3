// The map's own hitsounds: files in the .osz named like the skin's
// (soft-hitclap.wav, drum-hitnormal2.ogg...) that replace the skin's for
// the objects and timing points that ask for them, and files an object
// names itself. As osu!stable and lazer (ConvertHitObjectParser,
// LegacyBeatmapSkin):
//
// - a custom sample index of 0 means the skin's sounds; 1, the map's
//   bank-name file; 2 and up, bank-nameN. An object's index of 0 takes
//   the timing point's.
// - a file the object names (the last part of its hitSample) is played
//   instead of its normal sound; its whistle, finish and clap still play.
// - a sound the map lacks, or can't be decoded, is the skin's. An empty
//   file is silence (mappers use them to mute a sound).
//
// Only the indices the difficulty uses are loaded, and each file once.

/** the skin's sound names a map can replace */
export const SAMPLE_FILE = /^(normal|soft|drum)-(hitnormal|hitwhistle|hitfinish|hitclap|slidertick)(\d*)\.(wav|ogg|mp3)$/i;
export const BANKS = ["", "normal", "soft", "drum"];
/** an empty file, or one too short to hold a sound (a bare WAV header) */
const SILENT_BYTES = 100;

/** A sample that plays nothing (playsounds.js skips it). */
export const SILENT = { silent: true, buffer: null, volume: 0, playbackRate: 1, play() {} };

/**
 * The lookup name of a skin sound in the map, or null for the skin's
 * own (index 0).
 * @param {number} bank 1 normal, 2 soft, 3 drum
 * @param {string} name hitnormal, hitwhistle, hitfinish, hitclap or slidertick
 * @param {number} index
 */
export function sampleKey(bank, name, index) {
    if (!(index > 0) || !BANKS[bank]) return null;
    return BANKS[bank] + "-" + name + (index > 1 ? String(index) : "");
}

/** a file name without its folder and extension, lower case */
function plainName(file) {
    return String(file).trim().replace(/^"|"$/g, "").split(/[\\/]/).pop().replace(/\.[^.]*$/, "").toLowerCase();
}

/**
 * The files of the zip's top folder the difficulty can play: skin sound
 * names at the indices it uses, and the files its objects name.
 * @param {{ name: string, directory?: boolean }[]} entries
 * @param {{ timingPoints: { sampleIndex: number }[], hitObjects: { hitSample?: { index: number, filename?: string } }[] }} track
 * @returns {Map<string, any>} lookup name to entry
 */
export function wantedFiles(entries, track) {
    const indices = new Set();
    const named = new Set();
    for (const t of track.timingPoints || []) if (t.sampleIndex > 0) indices.add(t.sampleIndex);
    for (const h of track.hitObjects || []) {
        const s = h.hitSample;
        if (!s) continue;
        if (s.index > 0) indices.add(s.index);
        if (s.filename && s.filename.trim()) named.add(plainName(s.filename));
    }
    const out = new Map();
    for (const e of entries || []) {
        if (!e || e.directory || !e.name) continue;
        const m = SAMPLE_FILE.exec(e.name);
        const key = e.name.replace(/\.[^.]*$/, "").toLowerCase();
        // index 1 is the plain name, 2 and up carry their number
        const want = (m && (m[3] === "" ? indices.has(1) : +m[3] >= 2 && indices.has(+m[3]) && String(+m[3]) === m[3]))
            || named.has(key);
        // the first of a name wins (soft-hitclap.wav before soft-hitclap.ogg)
        if (want && !out.has(key)) out.set(key, e);
    }
    return out;
}

/**
 * Plays a decoded buffer like sound.js's sounds: .volume and
 * .playbackRate are read at play().
 * @param {AudioContext} ctx
 * @param {AudioBuffer} buffer
 */
export function bufferSample(ctx, buffer) {
    return {
        buffer,
        volume: 1,
        playbackRate: 1,
        play() {
            const src = ctx.createBufferSource();
            src.buffer = this.buffer;
            src.playbackRate.value = this.playbackRate > 0 ? this.playbackRate : 1;
            const gain = ctx.createGain();
            gain.gain.value = Number(this.volume) || 0;
            src.connect(gain);
            gain.connect(ctx.destination);
            src.start();
        },
    };
}

/** The map's sounds of one difficulty, by lookup name. */
export class BeatmapSamples {
    constructor() {
        /** @type {Map<string, any>} */
        this.byName = new Map();
    }
    get size() { return this.byName.size; }
    /**
     * The map's sound for a skin sound, or undefined for the skin's.
     * @param {number} bank @param {string} name @param {number} index
     */
    get(bank, name, index) {
        const key = sampleKey(bank, name, index);
        return key ? this.byName.get(key) : undefined;
    }
    /** the file an object names, or undefined */
    file(filename) {
        return filename ? this.byName.get(plainName(filename)) : undefined;
    }
}

/** @param {any} entry @returns {Promise<ArrayBuffer>} */
function readEntry(entry) {
    return new Promise((resolve, reject) => {
        try {
            entry.getBlob("application/octet-stream", (blob) => {
                if (!blob) { reject(new Error("unreadable")); return; }
                if (typeof blob.arrayBuffer === "function") { blob.arrayBuffer().then(resolve, reject); return; }
                const reader = new FileReader();
                reader.onload = () => resolve(/** @type {ArrayBuffer} */ (reader.result));
                reader.onerror = () => reject(reader.error);
                reader.readAsArrayBuffer(blob);
            });
        } catch (e) { reject(e); }
    });
}

/** decodeAudioData in its callback form (older Safari has no promise) */
function decode(ctx, data) {
    return new Promise((resolve, reject) => {
        try {
            const p = ctx.decodeAudioData(data, resolve, reject);
            if (p && typeof p.catch === "function") p.catch(reject);
        } catch (e) { reject(e); }
    });
}

/**
 * Loads the map's sounds for a difficulty. Never rejects: a file that
 * can't be read or decoded is left out (the skin's plays).
 * @param {{ children?: any[] }} zip the .osz's top folder (zip.fs)
 * @param {any} track
 * @param {AudioContext | null} ctx
 * @returns {Promise<BeatmapSamples>}
 */
export function loadBeatmapSamples(zip, track, ctx) {
    const out = new BeatmapSamples();
    if (!ctx || !zip || !zip.children) return Promise.resolve(out);
    const files = wantedFiles(zip.children, track);
    return Promise.all([...files].map(([key, entry]) => readEntry(entry).then((data) => {
        if (!data || data.byteLength < SILENT_BYTES) {
            out.byName.set(key, SILENT);
            return;
        }
        return decode(ctx, data).then((buffer) => {
            out.byName.set(key, buffer && buffer.length > 0 ? bufferSample(ctx, /** @type {AudioBuffer} */ (buffer)) : SILENT);
        });
    }).catch((e) => { console.debug("map hitsound " + entry.name + " left out:", e); }))).then(() => out);
}
