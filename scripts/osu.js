// @ts-check
import OsuAudio from './osu-audio.js';
import LinearBezier from './curves/LinearBezier.js';
import CircumscribedCircle from './curves/CircumscribedCircle.js';
import { loadBeatmapSamples } from './beatmapsamples.js';

// What decode() makes of a .osu file. The types describe a decoded track:
// while it parses, an object lacks what the later passes add (each says).

/**
 * [General]: each value as read, a number when it reads as one. decode
 * fills in PreviewTime (-1 when absent), StackLeniency and Mode.
 * @typedef {{ [key: string]: string | number | undefined,
 *   PreviewTime: number, StackLeniency: number, Mode: number }} General
 */
/**
 * [Difficulty]: each value as read, a number when it reads as one. decode
 * fills in SliderMultiplier and SliderTickRate, and HP, CS and AR from OD
 * when they are missing; Osu.requestStar adds `star`.
 * @typedef {{ [key: string]: string | number | undefined,
 *   SliderMultiplier: number, SliderTickRate: number }} Difficulty
 */
/**
 * [Colours]: the combo colours as "r,g,b" split into strings, or WebOsu's
 * own (numbers) when the map has none; the two slider colours ride along.
 * @typedef {Array<string[] | number[]> &
 *   { SliderTrackOverride?: string[], SliderBorder?: string[] }} Colours
 */
/**
 * @typedef {object} TimingPoint
 * @property {number} offset  ms
 * @property {number} millisecondsPerBeat  the beat length that sets the
 *   slider speed: decode applies an inherited point's multiplier
 * @property {number} meter
 * @property {number} sampleSet  0 to 3 (an illegal set reads as 0)
 * @property {number} sampleIndex
 * @property {number} volume
 * @property {number} uninherited  1 once decoded
 * @property {number} kaiMode
 * @property {number} [trueMillisecondsPerBeat]  the song's beat length, for
 *   slider ticks (missing only when the first point is an inherited one)
 */
/**
 * normalSet:additionSet:index:volume:filename, at the end of an object's line
 * @typedef {object} HitSample
 * @property {number} normalSet  0 to 3 (an illegal set reads as 0)
 * @property {number} additionSet  0 to 3 (an illegal set reads as 0)
 * @property {number} index
 * @property {number} volume
 * @property {string | undefined} filename
 */
/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ x: number, y: number, t?: number }} CurvePoint */
/**
 * A slider's path (curves/): points along it, and the point at t in 0..1.
 * @typedef {object} SliderCurve
 * @property {CurvePoint[]} curve
 * @property {(t: number) => CurvePoint} pointAt
 */
/**
 * What every object has. x and y are osu! pixels, moved by stacking.
 * @typedef {object} HitHead
 * @property {number} x
 * @property {number} y
 * @property {number} time  ms
 * @property {number} hitSound
 * @property {number} combo  the combo's number (it picks the colour)
 * @property {number} index  the object's place in its combo, from 0
 * @property {HitSample} hitSample
 * @property {TimingPoint} timing  the point in force at `time` (decode)
 * @property {number} endTime  ms (decode, for circles and sliders)
 */
/** @typedef {HitHead & { type: "circle" }} CircleHit */
/** @typedef {HitHead & { type: "spinner" }} SpinnerHit */
/**
 * @typedef {HitHead & {
 *   type: "slider",
 *   sliderType: string,
 *   keyframes: Point[],
 *   repeat: number,
 *   pixelLength: number,
 *   edgeHitsounds: number[],
 *   edgeSets: Array<{ normalSet: number, additionSet: number }>,
 *   sliderTime: number,
 *   sliderTimeTotal: number,
 *   curve: SliderCurve,
 * }} SliderHit
 * sliderTime is one pass in ms, sliderTimeTotal all of them, and curve the
 * path (decode adds the three).
 */
/** @typedef {CircleHit | SliderHit | SpinnerHit} HitObject */
    var HIT_TYPE_CIRCLE = 1,
        HIT_TYPE_SLIDER = 2,
        HIT_TYPE_NEWCOMBO = 4,
        HIT_TYPE_SPINNER = 8;

    /**
     * A difficulty: one .osu file. decode() parses it, then calls ondecoded.
     * @constructor
     * @param {ZipFsEntry} zip  the .osz it came in
     * @param {string} track  the .osu file's text
     */
    function Track(zip, track) {
        var self = this;
        this.track = track;
        this.zip = zip;

        /** @type {((track: Track) => void) | null} */
        this.ondecoded = null;

        this.general = /** @type {General} */ ({});
        /** @type {Record<string, string>} */
        this.metadata = {};
        this.difficulty = /** @type {Difficulty} */ ({});
        this.colors = /** @type {Colours} */ ([]);
        /** @type {string[][]} */
        this.events = [];
        /** @type {TimingPoint[]} */
        this.timingPoints = [];
        /** @type {HitObject[]} */
        this.hitObjects = [];
        // set by decode
        /** @type {{ filename: string, offset: number } | null} the first Video event */
        this.video;
        /** @type {boolean} the map has no combo colours: these are WebOsu's */
        this.colorsDefaulted;
        /** @type {number} an estimate in seconds (Osu.requestStar may replace it) */
        this.length;

        this.decode = function decode() {
            // Decodes a .osu file
            var lines = self.track.replace("\r", "").split("\n");
            if (lines[0] != "osu file format v14") {
                // TODO: Do we care?
            }
            var section = null;
            var combo = 0, index = 0;
            var forceNewCombo = false;
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                if (line === "") continue;
                if (line.indexOf("//") === 0) continue;
                if (line.indexOf("[") === 0) {
                    section = line;
                    continue;
                }
                switch (section) {
                    case "[General]":
                        var key = line.substr(0, line.indexOf(":"));
                        var value = line.substr(line.indexOf(":") + 1).trim();
                        if (isNaN(+value)) {
                            self.general[key] = value;
                        } else {
                            self.general[key] = (+value);
                        }
                        break;
                    case "[Metadata]":
                        var key = line.substr(0, line.indexOf(":"));
                        var value = line.substr(line.indexOf(":") + 1).trim();
                        self.metadata[key] = value;
                        break;
                    case "[Events]":
                        self.events.push(line.split(","));
                        break;
                    case "[Difficulty]":
                        var parts = line.split(":");
                        var value = parts[1].trim();
                        if (isNaN(+value)) {
                            self.difficulty[parts[0]] = value;
                        } else {
                            self.difficulty[parts[0]] = (+value);
                        }
                        break;
                    case "[TimingPoints]":
                        var parts = line.split(",");
                        /** @type {TimingPoint} */
                        var t = {
                            offset: +parts[0],
                            millisecondsPerBeat: +parts[1],
                            meter: +parts[2],
                            sampleSet: +parts[3],
                            sampleIndex: +parts[4],
                            volume: +parts[5],
                            uninherited: +parts[6],
                            kaiMode: +parts[7]
                        };
                        // fallback to default set if sampleset is illegal
                        if (t.sampleSet>3) t.sampleSet = 0;
                        if (t.millisecondsPerBeat < 0) {
                            t.uninherited = 0;
                        }
                        self.timingPoints.push(t);
                        break;
                    case "[Colours]":
                        var parts = line.split(":");
                        var key = parts[0].trim();
                        var value = parts[1].trim();
                        if (key == "SliderTrackOverride")
                            self.colors.SliderTrackOverride = value.split(',');
                        else if (key == "SliderBorder")
                            self.colors.SliderBorder = value.split(',');
                        else self.colors.push(value.split(','));
                        break;
                    case "[HitObjects]":
                        var parts = line.split(",");
                        var bits = +parts[3];
                        // Handle combos
                        if ((bits & HIT_TYPE_NEWCOMBO) > 0 || forceNewCombo) {
                            combo++;
                            combo += (bits>>4)&7; // combo skip
                            index = 0;
                        }
                        forceNewCombo = false;
                        // what every type has (the passes after parsing add
                        // timing and endTime, and a slider's times and curve)
                        var head = {
                            x: +parts[0],
                            y: +parts[1],
                            time: +parts[2],
                            hitSound: +parts[4],
                            combo: combo,
                            index: index++
                        };
                        /** @type {HitObject} */
                        var hit;

                        // Decode specific hit object type
                        if ((bits & HIT_TYPE_CIRCLE) > 0) {
                            hit = /** @type {CircleHit} */ ({ ...head, type: "circle", hitSample: hitSampleOf(parts, 5) });
                        } else if ((bits & HIT_TYPE_SLIDER) > 0) {
                            var slider = /** @type {SliderHit} */ ({ ...head, type: "slider" });
                            var sliderKeys = parts[5].split("|");
                            slider.sliderType = sliderKeys[0];
                            slider.keyframes = [];
                            for (var j = 1; j < sliderKeys.length; j++) {
                                var p = sliderKeys[j].split(":");
                                slider.keyframes.push({ x: +p[0], y: +p[1] });
                            }
                            slider.repeat = +parts[6];
                            slider.pixelLength = +parts[7];

                            if (parts.length > 8) {
                                slider.edgeHitsounds = parts[8].split("|").map(Number);
                            }
                            else {
                                slider.edgeHitsounds = new Array();
                                for (var wdnmd=0; wdnmd<slider.repeat+1; wdnmd++)
                                    slider.edgeHitsounds.push(0);
                            }

                            slider.edgeSets = new Array();
                            for (var wdnmd=0; wdnmd<slider.repeat+1; wdnmd++)
                                slider.edgeSets.push({
                                    normalSet: 0,
                                    additionSet: 0
                                });
                            if (parts.length > 9) {
                                var additions = parts[9].split("|");
                                for (var wdnmd=0; wdnmd<additions.length; wdnmd++) {
                                    var sets = additions[wdnmd].split(":");
                                    slider.edgeSets[wdnmd].normalSet = +sets[0];
                                    slider.edgeSets[wdnmd].additionSet = +sets[1]
                                }
                            }
                            slider.hitSample = hitSampleOf(parts, 10);
                            hit = slider;
                        } else if ((bits & HIT_TYPE_SPINNER) > 0) {
                            var spinner = /** @type {SpinnerHit} */ ({ ...head, type: "spinner" });
                            if (bits & HIT_TYPE_NEWCOMBO)
                                combo--;
                            spinner.combo = combo - ((bits>>4)&7); // force in same combo
                            forceNewCombo = true; // force next object in new combo
                            spinner.endTime = +parts[5];
                            if (spinner.endTime < spinner.time)
                                spinner.endTime = spinner.time + 1;
                            spinner.hitSample = hitSampleOf(parts, 6);
                            hit = spinner;
                        } else {
                            // Not a circle, slider or spinner: lazer skips the
                            // line too. Kept, it had no end time, and as the
                            // last object it left the game without an end.
                            console.warn("[preproc]", "dropping hit object of unknown type " + bits + ":", line);
                            break;
                        }
                        // A single NaN coordinate/time poisons the whole game
                        // clock (NaN timers, frozen objects). Drop it loudly.
                        if (!Number.isFinite(hit.x) || !Number.isFinite(hit.y) || !Number.isFinite(hit.time)) {
                            console.warn("[preproc]", "dropping hit object with non-finite x/y/time:", line);
                            break;
                        }
                        if (hit.type === "slider") {
                            if (!Number.isFinite(hit.repeat) || hit.repeat < 1) {
                                console.warn("[preproc]", "clamping bad slider repeat:", line);
                                hit.repeat = 1;
                            }
                            if (!Number.isFinite(hit.pixelLength) || hit.pixelLength < 0) {
                                console.warn("[preproc]", "clamping bad slider length:", line);
                                hit.pixelLength = 0;
                            }
                        }
                        if (hit.type === "spinner" && !Number.isFinite(hit.endTime)) {
                            console.warn("[preproc]", "dropping spinner with bad endTime:", line);
                            break;
                        }
                        self.hitObjects.push(hit);
                        break;
                }
            }
            // Make some corrections
            if (typeof self.general.PreviewTime === "number") {
                self.general.PreviewTime /= 10;
                if (self.hitObjects.length && self.general.PreviewTime > self.hitObjects[0].time) {
                    self.general.PreviewTime = 0;
                }
            } else {
                self.general.PreviewTime = -1;
            }
            // osu! defaults for missing fields (old/partial maps)
            if (typeof self.general.StackLeniency !== "number" || isNaN(self.general.StackLeniency))
                self.general.StackLeniency = 0.7;
            if (typeof self.general.Mode !== "number")
                self.general.Mode = 0;
            if (!self.difficulty.SliderMultiplier || !(self.difficulty.SliderMultiplier > 0))
                self.difficulty.SliderMultiplier = 1.4;
            if (!self.difficulty.SliderTickRate || !(self.difficulty.SliderTickRate > 0))
                self.difficulty.SliderTickRate = 1;
            if (self.timingPoints.length === 0) {
                console.warn("[preproc]", "no timing points, injecting 120bpm default");
                self.timingPoints.push({
                    offset: 0,
                    millisecondsPerBeat: 500,
                    meter: 4,
                    sampleSet: 0,
                    sampleIndex: 0,
                    volume: 100,
                    uninherited: 1,
                    kaiMode: 0,
                    trueMillisecondsPerBeat: 500
                });
            }

            // complete with default values: WebOsu's skin colours
            // (WEBOSU_COMBO_COLOURS in scripts/skin.js; a skin may replace
            // these: scripts/playback.js)
            self.colorsDefaulted = self.colors.length === 0;
            if (self.colors.length === 0) {
                self.colors = [
                    [96,159,159],
                    [192,192,192],
                    [128,255,255],
                    [139,191,222]
                ];
            }
            // background video (first Video event, if any)
            self.video = null;
            for (let vi = 0; vi < self.events.length; ++vi) {
                const ev = self.events[vi];
                if (!ev || !ev.length) continue;
                const etype = String(ev[0]).trim().toLowerCase();
                if (etype === "video" || etype === "1") {
                    let file = String(ev[2] || "").trim();
                    if (file.length >= 2 && file[0] === '"' && file[file.length - 1] === '"') {
                        file = file.slice(1, -1);
                    }
                    if (file) {
                        self.video = { filename: file, offset: +(ev[1] || 0) || 0 };
                    }
                    break;
                }
            }
            if (self.difficulty.OverallDifficulty) {
                self.difficulty.HPDrainRate = self.difficulty.HPDrainRate || self.difficulty.OverallDifficulty;
                self.difficulty.CircleSize = self.difficulty.CircleSize || self.difficulty.OverallDifficulty;
                self.difficulty.ApproachRate = self.difficulty.ApproachRate || self.difficulty.OverallDifficulty;
            } else {
                console.warn("[preproc]","Overall Difficulty undefined");
            }

            // calculate inherited timing points
            // trueMillisecondsPerBeat represents BPM for song, which affects tick rate
            // millisecondsPerBeat, which affects slider velocity
            var last = self.timingPoints[0];
            for (var i = 0; i < self.timingPoints.length; i++) {
                var point = self.timingPoints[i];
                if (point.uninherited === 0) {
                    point.uninherited = 1;
                    point.millisecondsPerBeat *= -0.01 * last.millisecondsPerBeat;
                    point.trueMillisecondsPerBeat = last.trueMillisecondsPerBeat;
                } else {
                    last = point;
                    point.trueMillisecondsPerBeat = point.millisecondsPerBeat;
                }
            }
            preallocateTiming(self);
            // calculate end time of each hit object
            for (let i = 0; i < self.hitObjects.length; i++) {
                let hit = self.hitObjects[i];
                if (hit.type == "circle") hit.endTime = hit.time;
                if (hit.type == "slider") {
                    hit.sliderTime = hit.timing.millisecondsPerBeat * (hit.pixelLength / self.difficulty.SliderMultiplier) / 100;
                    hit.sliderTimeTotal = hit.sliderTime * hit.repeat;
                    hit.endTime = hit.time + hit.sliderTimeTotal;
                }
                // spinners already have an endTime
            }
            if (self.hitObjects.length === 0) {
                console.error("[preproc]", "track has no hit objects");
                self.length = 0;
            } else {
                // just give an estimated track length
                self.length = Math.round((self.hitObjects[self.hitObjects.length-1].endTime)/1000+1.5);
            }

            calculateCurve(self);
            // stack hitobjects
            stackHitObjects(self);

            // callback
            if (self.ondecoded !== null) {
                self.ondecoded(self);
            }
        };
    }

    /**
     * An opened .osz: load() decodes its .osu files into tracks.
     * @constructor
     * @param {ZipFsEntry} zip  the root folder of the opened .osz (zip.fs)
     */
    function Osu(zip) {
        var self = this;
        this.zip = zip;
        this.song = null;
        /** @type {((track: Track) => void) | null} once every track is decoded, with the last one */
        this.ondecoded = null;
        // the map's own hitsounds of a difficulty (beatmapsamples.js),
        // loaded once: a retry plays the same
        /** @type {Map<Track, Promise<import('./beatmapsamples.js').BeatmapSamples>>} */
        const sampleLoads = new Map();
        /** @param {Track} track */
        this.loadSamples = function (track) {
            let p = sampleLoads.get(track);
            if (!p) {
                // @ts-ignore sound.js's audio context, a global
                p = loadBeatmapSamples(self.zip, track, typeof actx !== "undefined" ? actx : null);
                sampleLoads.set(track, p);
            }
            return p;
        };
        /** @type {(() => void) | null} once the audio is decoded (load_mp3) */
        this.onready = null;
        /** @type {Track[]} */
        this.tracks = [];
        /** @type {(message: string) => void} set by the page: the .osz has no .osu file */
        this.onerror;
        /** @type {ZipFsEntry[]} the .osu files (load) */
        this.raw_tracks;
        /** @type {OsuAudio | undefined} the song (load_mp3) */
        this.audio;

        var count = 0;
        /** @this {Track} (it becomes each track's ondecoded) */
        this.track_decoded = function() {
            count++;
            if (count == self.raw_tracks.length) {
                if (self.ondecoded !== null) {
                    self.ondecoded(this);
                }
            }
        };

        this.load = function load() {
            self.raw_tracks = (this.zip.children || []).filter(function(c) {
                return c.name.length >= 4 && c.name.indexOf(".osu") === c.name.length - 4;
            });

            if (self.raw_tracks.length === 0) {
                self.onerror("No .osu files found!");
            } else {
                self.raw_tracks.forEach(function (t) {
                    t.getText(function (text) {
                        // NOTE: use self.zip, not this.zip: zip-fs invokes
                        // this callback unbound, and under ES-module strict
                        // mode `this` stays undefined (sloppy mode used to
                        // coerce it to window, hiding the bug).
                        var track = new Track(self.zip, text);
                        self.tracks.push(track);
                        track.ondecoded = self.track_decoded;
                        track.decode();
                    })
                });
            }
        };

        /** @param {HTMLImageElement} img */
        this.getCoverSrc = function(img) {
            /** @type {ZipFsEntry | null | undefined} */
            let fileentry = null;
            try {
                var file = this.tracks[0].events[0][2];
                if (this.tracks[0].events[0][0] === "Video") {
                    file = this.tracks[0].events[1][2];
                }
                file = file.substr(1, file.length - 2);
                fileentry = this.zip.getChildByName(file);
            }
            catch (error) {
                console.error(error);
                fileentry = null;
            }
            if (fileentry) {
                fileentry.getBlob("image/jpeg", function (blob) {
                    img.src = URL.createObjectURL(blob);
                });
            } else {
                img.src = "skin/defaultbg.webp";
            }
        };

        // Fetch a background video blob for a track with parsed video info.
        // cb(blob|null): null when absent/unreadable. Lookup is
        // case-insensitive (zips disagree with .osu casing all the time).
        /**
         * @param {Track} track
         * @param {(blob: Blob | null) => void} cb
         */
        this.getVideoFile = function (track, cb) {
            try {
                if (!track || !track.video || !track.video.filename) {
                    if (typeof cb === "function") cb(null);
                    return;
                }
                /** @type {Record<string, string>} */
                const VIDEO_MIME = {
                    ".mp4": "video/mp4", ".m4v": "video/x-m4v",
                    ".mov": "video/quicktime", ".webm": "video/webm",
                    ".ogv": "video/ogg", ".ogg": "video/ogg",
                    ".avi": "video/x-msvideo", ".mkv": "video/x-matroska",
                };
                const want = track.video.filename.toLowerCase();
                /** @type {ZipFsEntry | null | undefined} */
                let entry = null;
                try { entry = this.zip.getChildByName(track.video.filename); } catch (e) { entry = null; }
                if (!entry && this.zip && this.zip.children) {
                    for (let i = 0; i < this.zip.children.length; ++i) {
                        const c = this.zip.children[i];
                        if (c && c.name && c.name.toLowerCase() === want) { entry = c; break; }
                    }
                }
                if (!entry && this.zip && this.zip.children) {
                    // basename fallback (subfolders, mirrors renaming paths)
                    const base = want.split(/[\\/]/).pop();
                    for (let i = 0; i < this.zip.children.length; ++i) {
                        const c = this.zip.children[i];
                        if (c && c.name && c.name.toLowerCase().split(/[\\/]/).pop() === base) { entry = c; break; }
                    }
                }
                if (!entry) {
                    if (typeof cb === "function") cb(null);
                    return;
                }
                const dot = want.lastIndexOf(".");
                const mime = (dot !== -1 && VIDEO_MIME[want.substr(dot)]) || "video/mp4";
                entry.getBlob(mime, function (blob) {
                    if (typeof cb === "function") cb(blob || null);
                });
            } catch (e) {
                console.error("getVideoFile failed", e);
                if (typeof cb === "function") cb(null);
            }
        };

        this.requestStar = function() {
            let xhr = new XMLHttpRequest();
            xhr.open("GET", getInfoUrl(this.tracks[0].metadata.BeatmapSetID));
            xhr.responseType = 'text';
            let self = this;
            xhr.onload = function() {
                let info = JSON.parse(xhr.response);
                if (info.status == 0) {
                    for (let i=0; i<info.data.length; ++i) {
                        for (let j=0; j<self.tracks.length; ++j) {
                            if (self.tracks[j].metadata.BeatmapID == info.data[i].bid) {
                                self.tracks[j].difficulty.star = info.data[i].star;
                                self.tracks[j].length = info.data[i].length;
                            }
                        }
                    }
                }
            }
            xhr.send();
        }

        this.filterTracks = function() {
            self.tracks = self.tracks.filter(function(t){ return t.general.Mode == 0; });
        }
        this.sortTracks = function() {
            self.tracks.sort(function(a,b){
                return Number(a.difficulty.OverallDifficulty) - Number(b.difficulty.OverallDifficulty);
            });
        }

        // Find the audio entry for a track, tolerating the naming drift
        // seen in the wild (case, subfolders, re-encoded extensions).
        // Returns the entry or null (never throws).
        /**
         * @param {Track} [track]  the first one when left out
         * @returns {ZipFsEntry | null}
         */
        this.findAudioEntry = function (track) {
            try {
                track = track || self.tracks[0];
                if (!track || !self.zip || !self.zip.children) return null;
                const want = String(track.general.AudioFilename || "").toLowerCase();
                if (!want) return null;
                const base = want.split(/[\\/]/).pop();
                const isAudio = (/** @type {string} */ n) => /\.(mp3|ogg|oga|wav|flac|m4a|opus)$/.test(n);
                return self.zip.children.find((c) => c.name.toLowerCase() === want)
                    || self.zip.children.find((c) => c.name.toLowerCase().split(/[\\/]/).pop() === base)
                    || self.zip.children.find((c) => isAudio(c.name.toLowerCase()))
                    || null;
            } catch (e) {
                console.error("findAudioEntry failed", e);
                return null;
            }
        };

        /** @param {Track} [track]  the first one when left out */
        this.load_mp3 = function load_mp3(track) {
            track = track || self.tracks[0];
            /** @param {string | number} why */
            const audioFailed = (why) => {
                console.error("audio load failed:", why);
                if (typeof showErrorToast === "function") {
                    showErrorToast("This download has no playable audio (" + why + "). Try re-downloading the map.");
                }
                // abort cleanly instead of a frozen black game view with
                // cascading input errors (osu.audio stays undefined there)
                try { if (window.quitGame) window.quitGame(); } catch (e) { console.debug("quitting after the audio failure failed:", e); }
            };
            const mp3_raw = self.findAudioEntry(track);
            if (!mp3_raw) {
                audioFailed(track.general.AudioFilename || "missing filename");
                return false;
            }
            mp3_raw.getBlob("audio/mpeg", function(blob) {
                if (!blob) {
                    audioFailed("unreadable audio blob");
                    return;
                }
                var reader = new FileReader();
                reader.onload = function() {
                    var buffer = /** @type {ArrayBuffer | null} */ (reader.result);
                    if (!buffer) {
                        audioFailed("empty audio data");
                        return;
                    }
                    self.audio = new OsuAudio(mp3_raw.name.toLowerCase(), buffer, function() {
                        if (self.onready) {
                            self.onready();
                        }
                    });
                };
                try {
                    reader.readAsArrayBuffer(blob);
                } catch (e) {
                    audioFailed("unreadable audio blob");
                }
            });
            return true;
        }
    }

    export default Osu;
    export { Track };

    /**
     * The hitSample field at parts[at] ("0:0:0:0:" when the line stops
     * before it), an illegal sample set read as the default one (0).
     * @param {string[]} parts
     * @param {number} at
     * @returns {HitSample}
     */
    function hitSampleOf(parts, at) {
        const hitSample = (parts.length > at? parts[at]: '0:0:0:0:').split(":");
        const sample = {
            normalSet: +hitSample[0],
            additionSet: +hitSample[1],
            index: +hitSample[2],
            volume: +hitSample[3],
            filename: hitSample[4]
        };
        if (sample.normalSet > 3) sample.normalSet = 0;
        if (sample.additionSet > 3) sample.additionSet = 0;
        return sample;
    }

    /**
     * Gives each object the timing point in force at its time: the last one
     * at or before it (the first one for objects before every point).
     * @param {Track} track
     */
    function preallocateTiming(track) {
        let currentTimingIndex = 0;
        for (let i=0; i<track.hitObjects.length; ++i) {
            while (currentTimingIndex + 1 < track.timingPoints.length && track.timingPoints[currentTimingIndex + 1].offset <= track.hitObjects[i].time) {
                currentTimingIndex += 1;
            }
            track.hitObjects[i].timing = track.timingPoints[currentTimingIndex];
        }
    }

    /** @param {Track} track */
    function calculateCurve(track) {
        for (let i=0; i<track.hitObjects.length; ++i) {
            let hit = track.hitObjects[i];
            if (hit.type == "slider") {
                if (hit.sliderType === "P" && hit.keyframes.length == 2) {
                    // handle straight P slider
                    // Vec2f nora = new Vec2f(sliderX[0] - x, sliderY[0] - y).nor();
                    // Vec2f norb = new Vec2f(sliderX[0] - sliderX[1], sliderY[0] - sliderY[1]).nor();
                    // if (Math.abs(norb.x * nora.y - norb.y * nora.x) < 0.00001)
                    //     return new LinearBezier(this, false, scaled);  // vectors parallel, use linear bezier instead
                    // else
                    // (CircumscribedCircle returns its curve, or [] when the
                    // three points lie on a line: then fall back)
                    const arc = CircumscribedCircle(hit);
                    hit.curve = Array.isArray(arc) ? new LinearBezier(hit, false) : arc;
                }
                else {
                    if (hit.sliderType == "C")
                        console.warn("[curve]",track.metadata.BeatmapID || track.metadata.Title + '/' + track.metadata.Version, "Catmull curve unsupported. fallback to bezier");
                    hit.curve = new LinearBezier(hit, hit.sliderType === "L");
                }
                if (hit.curve.curve.length < 2)
                    console.error("[curve] slider curve calculation failed");
            }
        }
    }


    /** @param {Track} track */
    function stackHitObjects(track) {
        // stack coinciding objects to make them easier to see.
        // stacked objects form chains (probably not with consecutive index)
        const AR = Number(track.difficulty.ApproachRate);
        const approachTime = AR<5? 1800-120*AR: 1950-150*AR;
        const stackDistance = 3;
        const stackThreshold = approachTime * track.general.StackLeniency;

        // time interval between hitobject A and hitobject B
        // (it's guaranteed that A and B are not spinners)
        /** @param {HitObject} A @param {HitObject} B */
        function getintv(A, B) {
            let endTime = A.time;
            if (A.type == "slider") {
                // add slider duration
                endTime += A.repeat * A.timing.millisecondsPerBeat * (A.pixelLength / track.difficulty.SliderMultiplier) / 100;
            }
            return B.time - endTime;
        }
        // distance (in osu! pixels) between hitobject A and hitobject B
        // (it's guaranteed that A and B are not spinners)
        /** @param {HitObject} A @param {HitObject} B */
        function getdist(A, B) {
            let x = A.x;
            let y = A.y;
            if (A.type == "slider" && (A.repeat%2==1)) {
                x = A.curve.curve[A.curve.curve.length-1].x;
                y = A.curve.curve[A.curve.curve.length-1].y;
            }
            return Math.hypot(x-B.x, y-B.y);
        }

        /** @type {HitObject[][]} */
        let chains = new Array(); // array of chains represented by array of index
        /** @type {boolean[]} */
        let stacked = new Array(track.hitObjects.length); // whether a hitobject has been added to chains
        stacked.fill(false);
        for (let i=0; i<track.hitObjects.length; ++i)
        {
            if (stacked[i]) continue;
            let hitI = track.hitObjects[i];
            if (hitI.type == "spinner") continue;
            // start a new chain
            stacked[i] = true;
            let newchain = [hitI];
            // finding chain starting from hitI
            for (let j=i+1; j<track.hitObjects.length; ++j)
            {
                let hitJ = track.hitObjects[j];
                if (hitJ.type == "spinner") break;
                if (getintv(newchain[newchain.length-1], hitJ) > stackThreshold) break;
                // append hitJ to the chain if it's close in space & time
                if (getdist(newchain[newchain.length-1], hitJ) <= stackDistance) {
                    // first check if hitJ is already stacked
                    if (stacked[j]) {
                        // intersecting with a previous chain.
                        // this shouldn't happen in a usual beatmap.
                        console.warn("[preproc]",track.metadata.BeatmapID || track.metadata.Title + '/' + track.metadata.Version, "object stacks intersecting", i, j);
                        // quit stacking
                        break;
                    }
                    stacked[j] = true;
                    newchain.push(hitJ);
                }
            }
            if (newchain.length > 1) { // just ignoring one-element chains
                chains.push(newchain);
            }
        }
        // stack offset
        const stackScale = (1.0 - 0.7 * (Number(track.difficulty.CircleSize) - 5) / 5) / 2;
        const scaleX = stackScale * 6.4;
        const scaleY = stackScale * 6.4;
        /** @param {HitObject} hit @param {number} dep */
        function movehit(hit, dep) {
            hit.x += scaleX * dep;
            hit.y += scaleY * dep;
            if (hit.type == "slider") {
                for (let j=0; j<hit.keyframes.length; ++j) {
                    hit.keyframes[j].x += scaleX * dep;
                    hit.keyframes[j].y += scaleY * dep;
                }
                for (let j=0; j<hit.curve.curve.length; ++j) {
                    hit.curve.curve[j].x += scaleX * dep;
                    hit.curve.curve[j].y += scaleY * dep;
                }
            }
        }
        for (let i=0; i<chains.length; ++i) {
            if (chains[i][0].type == "slider") {
                // fix this slider and move objects below
                for (let j=0, dep=0; j<chains[i].length; ++j) {
                    const hit = chains[i][j];
                    movehit(hit, dep);
                    if (hit.type != "slider" || hit.repeat%2==0)
                        dep++;
                }
            }
            else {
                // fix object at bottom
                for (let j=0, dep=0; j<chains[i].length; ++j) {
                    const hit = chains[i][chains[i].length-1-j];
                    if (j>0 && (hit.type == "slider" && hit.repeat%2==1))
                        dep--;
                    movehit(hit, -dep);
                    dep++;
                }
            }
        }
    }
