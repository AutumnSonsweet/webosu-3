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
import { TimedSounds, lookaheadMs, fxTimeFor, startSampleAt } from './timedsounds.js';

export function installSounds(self) {
    // use separate timing for hitsounds, since volume may change inside a slider or spinner
    // note: time is expected time of object hit, not real time
    self.curtimingid = 0;
    // Slider ticks, repeats and ends started ahead on the audio clock
    // (timedsounds.js, scheduleSliderSounds below).
    self.timedSounds = new TimedSounds();
    let scheduleAt = null; // effects-context time while scheduling
    let scheduled = null; // the handles started meanwhile
    function playRateAdjustedSample(sample) {
        if (!sample) return;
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
        self.game.sample[defaultSet].slidertick.volume = volume;
        playRateAdjustedSample(self.game.sample[defaultSet].slidertick);
    };
    self.playHitsound = function playHitsound(hit, id, time) {
        while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time)
            self.curtimingid++;
        while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time)
            self.curtimingid--;
        let timing = self.track.timingPoints[self.curtimingid];
        let volume = self.game.masterVolume * self.game.effectVolume * (hit.hitSample.volume || timing.volume) / 100;
        let defaultSet = timing.sampleSet || self.game.sampleSet;
        function playHit(bitmask, normalSet, additionSet) {
            // The normal sound is always played
            self.game.sample[normalSet].hitnormal.volume = volume;
            playRateAdjustedSample(self.game.sample[normalSet].hitnormal);
            if (bitmask & 2) {
                self.game.sample[additionSet].hitwhistle.volume = volume;
                playRateAdjustedSample(self.game.sample[additionSet].hitwhistle);
            }
            if (bitmask & 4) {
                self.game.sample[additionSet].hitfinish.volume = volume;
                playRateAdjustedSample(self.game.sample[additionSet].hitfinish);
            }
            if (bitmask & 8) {
                self.game.sample[additionSet].hitclap.volume = volume;
                playRateAdjustedSample(self.game.sample[additionSet].hitclap);
            }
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
