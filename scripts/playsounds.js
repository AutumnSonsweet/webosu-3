// The hitsounds: a circle's or a slider end's normal, whistle, finish and
// clap in the sample sets of the object or of the timing point in force,
// slider ticks, all at the play's rate. While the player follows a
// slider, the sounds of its ticks, repeats and end are started ahead on
// the audio clock (timedsounds.js), so they land on the music; judgement
// takes them when the moment comes, or plays them then if they could not
// be started ahead. Part of Playback, set up on it: installSounds(playback)
// adds the methods below and the state (timedSounds, curtimingid).
// Reads playback.track, .game, .osu, .offset, .playbackRate; `actx` is
// sound.js's audio context, a global.
//
// The map's own hitsound files (beatmapsamples.js) replace the skin's
// where the map asks for them, unless Settings turns them off.
//
// Also the skin's sounds of the play (skinsounds.js): sectionpass or
// sectionfail halfway through each break (with its image,
// overlay/breaksignals.js), and spinnerspin while a spinner turns.
import { TimedSounds, lookaheadMs, fxTimeFor, startSampleAt } from './timedsounds.js';
import { playSkinSound, startLoop, setLoopRate, stopLoop } from './skinsounds.js';

/**
 * The map's breaks ([Events]: "2,start,end" or "Break,start,end"), in
 * time order. events: the event lines split at commas (osu.js).
 * @param {string[][]} events
 * @returns {{start: number, end: number}[]}
 */
export function breaksOf(events) {
    const out = [];
    for (const ev of events || []) {
        if (!ev || ev.length < 3) continue;
        const type = String(ev[0]).trim().toLowerCase();
        if (type !== "2" && type !== "break") continue;
        const start = +ev[1], end = +ev[2];
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) out.push({ start, end });
    }
    return out.sort((a, b) => a.start - b.start);
}

export function installSounds(self) {
    // use separate timing for hitsounds, since volume may change inside a slider or spinner
    // note: time is expected time of object hit, not real time
    self.curtimingid = 0;

    // the map's own hitsounds, once loaded (the skin's until then)
    self.beatmapSamples = null;
    if (self.game.beatmapHitsound !== false && self.osu && typeof self.osu.loadSamples === "function") {
        self.osu.loadSamples(self.track).then(function (s) {
            if (!self.destroyed && s && s.size) self.beatmapSamples = s;
        }, function (e) { console.debug("map hitsounds not loaded:", e); });
    }
    // set 1 normal, 2 soft, 3 drum; index the custom sample index
    function sampleOf(set, name, index) {
        const own = self.beatmapSamples && self.beatmapSamples.get(set, name, index);
        return own || self.game.sample[set][name];
    }

    // Halfway through a break, sectionpass with at least half the HP
    // left, else sectionfail (as osu!stable). Each frame of play; a break
    // whose middle the clock jumped over (a skip, a seek) stays quiet.
    self.breaks = breaksOf(self.track.events);
    let nextBreak = 0;
    let sectionsFrom = null;
    self.updateSections = function (time) {
        if (sectionsFrom === null || time < sectionsFrom) {
            // the first frame, or the clock went back: start from here
            nextBreak = 0;
            while (nextBreak < self.breaks.length && (self.breaks[nextBreak].start + self.breaks[nextBreak].end) / 2 < time) nextBreak++;
        }
        sectionsFrom = time;
        let due = null;
        while (nextBreak < self.breaks.length) {
            const b = self.breaks[nextBreak];
            const middle = (b.start + b.end) / 2;
            if (time < middle) break;
            // just past it; further on, the clock jumped over it
            due = time - middle < 500 ? middle : null;
            nextBreak++;
        }
        if (due === null) return;
        const hp = self.scoreOverlay ? self.scoreOverlay.HP : 1;
        playSkinSound(hp >= 0.5 ? "sectionpass" : "sectionfail");
        // and its image (overlay/breaksignals.js)
        if (self.breakSignals) self.breakSignals.showSection(due, hp >= 0.5);
    };

    // spinnerspin while a spinner turns, from half speed up to 1.5x as it
    // fills (osu!lazer's DrawableSpinner); quiet once it stops turning for
    // a tenth of a second, at its end, and while paused.
    let spinSoundOf = null;
    self.updateSpinnerSound = function (hit, time) {
        const turned = hit.rotationProgress > (hit.spinSoundProgress || 0);
        hit.spinSoundProgress = hit.rotationProgress;
        if (turned && time >= hit.time && time <= hit.endTime) hit.spinSoundAt = time;
        const on = time <= hit.endTime && hit.spinSoundAt !== undefined && time - hit.spinSoundAt < 100;
        if (on) {
            const rate = 0.5 + Math.min(1, hit.rotationProgress / hit.rotationRequired);
            if (startLoop("spinnerspin", rate)) setLoopRate("spinnerspin", rate);
            spinSoundOf = hit;
        } else if (spinSoundOf === hit) {
            self.stopSpinnerSound();
        }
    };
    self.stopSpinnerSound = function () {
        stopLoop("spinnerspin");
        spinSoundOf = null;
    };
    // Slider ticks, repeats and ends started ahead on the audio clock
    // (timedsounds.js, scheduleSliderSounds below).
    self.timedSounds = new TimedSounds();
    let scheduleAt = null; // effects-context time while scheduling
    let scheduled = null; // the handles started meanwhile
    function playRateAdjustedSample(sample) {
        if (!sample || sample.silent) return;
        if (scheduleAt !== null) {
            const h = startSampleAt(typeof actx !== "undefined" ? actx : null, sample, scheduleAt, self.playbackRate);
            if (h) scheduled.push(h);
            else scheduled.failed = true;
            return;
        }
        sample.playbackRate = self.playbackRate;
        sample.play();
    }
    // Runs play() with its samples started at effects-context time
    // `at` instead of now. Null if any could not be scheduled (none
    // then plays: judgement plays them when the moment comes).
    function scheduleSounds(at, play) {
        scheduleAt = at;
        scheduled = [];
        try { play(); } finally { scheduleAt = null; }
        const out = scheduled;
        scheduled = null;
        if (out.failed) {
            for (const h of out) h.cancel();
            return null;
        }
        return out;
    }
    // While the player follows a slider: start the sounds of its
    // ticks, repeats and end due within the next frames, at the audio
    // time the music reaches them (the music's own position: without
    // the output latency and the player's offset the game clock adds).
    self.scheduleSliderSounds = function (hit, time) {
        if (typeof actx === "undefined" || !actx) return;
        const audio = self.osu && self.osu.audio;
        if (!audio || typeof audio.contextTimeAt !== "function" || !audio.audio) return;
        const musicNow = audio.audio.currentTime;
        const fxNow = actx.currentTime;
        const horizon = fxNow + lookaheadMs(window.currentFrameInterval) / 1000;
        // false once `at` is beyond the look-ahead window
        const plan = function (key, at, play) {
            const when = fxTimeFor(audio.contextTimeAt(at - self.offset), musicNow, fxNow);
            if (!(when <= horizon)) return false;
            // already due: judgement plays it at once
            if (when > fxNow && !self.timedSounds.has(hit, key)) {
                const handles = scheduleSounds(when, play);
                if (handles) self.timedSounds.add(hit, key, handles);
            }
            return true;
        };
        for (let i = hit.nexttick; i < hit.ticks.length; ++i) {
            const at = hit.ticks[i].time;
            if (!plan("t" + i, at, function () { self.playTicksound(hit, at); })) break;
        }
        for (let rep = hit.lastrep + 1; rep <= hit.repeat; ++rep) {
            const at = hit.time + rep * hit.sliderTime;
            if (!plan("e" + rep, at, function () { self.playHitsound(hit, rep, at); })) break;
        }
    };
    self.playTicksound = function playTicksound(hit, time) {
        while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time)
            self.curtimingid++;
        while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time)
            self.curtimingid--;
        let timing = self.track.timingPoints[self.curtimingid];
        let volume = self.game.masterVolume * self.game.effectVolume * (hit.hitSample.volume || timing.volume) / 100;
        let defaultSet = timing.sampleSet || self.game.sampleSet;
        playAt(sampleOf(defaultSet, "slidertick", hit.hitSample.index || timing.sampleIndex), volume);
    };
    function playAt(sample, volume) {
        if (!sample || sample.silent) return;
        sample.volume = volume;
        playRateAdjustedSample(sample);
    }
    self.playHitsound = function playHitsound(hit, id, time) {
        while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time)
            self.curtimingid++;
        while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time)
            self.curtimingid--;
        let timing = self.track.timingPoints[self.curtimingid];
        let volume = self.game.masterVolume * self.game.effectVolume * (hit.hitSample.volume || timing.volume) / 100;
        let defaultSet = timing.sampleSet || self.game.sampleSet;
        // the object's custom sample index, else the timing point's; a
        // file the object names replaces its normal sound
        const index = hit.hitSample.index || timing.sampleIndex;
        const file = self.beatmapSamples && hit.hitSample.filename ? self.beatmapSamples.file(hit.hitSample.filename) : undefined;
        function playHit(bitmask, normalSet, additionSet) {
            // The normal sound is always played
            playAt(file || sampleOf(normalSet, "hitnormal", index), volume);
            if (bitmask & 2) playAt(sampleOf(additionSet, "hitwhistle", index), volume);
            if (bitmask & 4) playAt(sampleOf(additionSet, "hitfinish", index), volume);
            if (bitmask & 8) playAt(sampleOf(additionSet, "hitclap", index), volume);
        }
        if (hit.type == 'circle' || hit.type == 'spinner') {
            let toplay = hit.hitSound;
            let normalSet = hit.hitSample.normalSet || defaultSet;
            let additionSet = hit.hitSample.additionSet || normalSet;
            playHit(toplay, normalSet, additionSet);
        }
        if (hit.type == 'slider') {
            let toplay = hit.edgeHitsounds[id];
            let normalSet = hit.edgeSets[id].normalSet || defaultSet;
            let additionSet = hit.edgeSets[id].additionSet || normalSet;
            playHit(toplay, normalSet, additionSet);
        }
    };
}
