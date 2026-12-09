// What is drawn over a play: the score line, the hit error meter with the
// unstable rate, the progress, the key counter (osu!'s, or bars with BPM),
// the statistics with live pp, the pp counter, the break
// countdown, the volume and loading menus, notices, and an osu! skin's own
// HUD.
// Part of Playback, set up on it: installHud(playback, ...) makes the
// overlays and adds the methods below; the overlays stay on the playback
// (scoreOverlay, errorMeter, progressOverlay, keyCounter, liveStats,
// statsOverlay, ppCounter, breakOverlay, skipOverlay, scrubOverlay, volumeMenu,
// noticeOverlay, loadingMenu, stableHud), where
// the play, the input and the tests use them. Their per-frame updates stay
// in Playback.render, in its order: the score line drains HP as it
// updates, so its place against the judging matters.
// Reads playback.hits, .wait, .difficulty, .playbackRate, .relax,
// .autopilot, .autoplay, .HP, .CS, .GreatTime, .GoodTime, .MehTime, .game.
import * as PIXI from './lib/pixi.mjs';
import ScoreOverlay from './overlay/score.js';
import BreakSignals from './overlay/breaksignals.js';
import VolumeMenu from './overlay/volume.js';
import LoadingMenu from './overlay/loading.js';
import BreakOverlay from './overlay/break.js';
import ProgressOverlay from './overlay/progress.js';
import KeyCounterOverlay from './overlay/keycounter.js';
import KeyBarsOverlay from './overlay/keybars.js';
import PpCounter from './overlay/ppcounter.js';
import ErrorMeterOverlay from './overlay/hiterrormeter.js';
import StatsOverlay, { LIVE_STATS } from './overlay/stats.js';
import { LiveStats } from './pp/live.js';
import { PpSource } from './pp/source.js';
import { ppInput } from './pp/engine.js';
import StableHud from './overlay/stablehud.js';
import SkipButton from './overlay/skip.js';
import NoticeOverlay from './overlay/notice.js';
import ScrubTimeline from './overlay/scrub.js';

/**
 * Makes the overlays, once the difficulty and the timing windows are known.
 * scoreModMultiplier: the mods' score multiplier (mods.js scoreMultiplier).
 */
export function installHud(self, game, track, scoreModMultiplier) {
    const size = () => ({ width: game.window.innerWidth, height: game.window.innerHeight });
    self.loadingMenu = new LoadingMenu(size(), track);
    self.volumeMenu = new VolumeMenu(size());
    self.noticeOverlay = new NoticeOverlay(size());
    self.scrubOverlay = new ScrubTimeline(size());
    self.breakOverlay = new BreakOverlay(size());
    // warning arrows before play resumes, section-pass or -fail in breaks
    self.breakSignals = new BreakSignals(size(), window.SkinStable || null, self.hits);
    self.skipOverlay = new SkipButton(size(), window.SkinStable || null);
    self.progressOverlay = new ProgressOverlay(size(), self.hits[0].time - 1500, self.hits[self.hits.length - 1].endTime);
    self.keyCounter = game.showKeyCounter === false ? null
        : game.keyStyle === 'skin' ? new KeyCounterOverlay(size(), window.SkinStable || null)
        : new KeyBarsOverlay(size());
    self.scoreOverlay = new ScoreOverlay(size(), self.HP, scoreModMultiplier);
    self.errorMeter = new ErrorMeterOverlay(size(), self.GreatTime, self.GoodTime, self.MehTime,
        { ur: game.showUR !== false, rate: self.playbackRate });
    // McOsu's statistics at the left edge, with live pp
    // (overlay/stats.js, pp/live.js). The map's difficulty is worked out
    // in the background from now on (pp/source.js): the whole map's for
    // the results and History, and the map up to each object when a live
    // counter shows it.
    self.liveStats = null;
    self.statsOverlay = null;
    self.ppCounter = game.ppCounter === false ? null : new PpCounter(size());
    const statItems = Array.isArray(game.hudStats) ? game.hudStats : [];
    const liveShown = !!self.ppCounter || statItems.some((id) => LIVE_STATS.indexOf(id) !== -1);
    self.ppSource = null;
    try {
        self.ppSource = new PpSource(ppInput(track.track, self.difficulty, self.playbackRate, {
            hidden: !!game.hidden, hardrock: !!(self.mods && self.mods.hardrock),
            relax: self.relax, autopilot: self.autopilot,
        }), liveShown);
    } catch (e) { console.warn("pp unavailable:", e); }
    // also at the end of a play without the pp lines, for History
    self.liveStatsOpts = {
        hits: self.hits, source: self.ppSource, rate: self.playbackRate,
        sliderTickRate: track.difficulty.SliderTickRate || 1,
    };
    if (liveShown && self.ppSource) self.liveStats = new LiveStats(self.liveStatsOpts);
    if (statItems.length) {
        self.statsOverlay = new StatsOverlay(size(), {
            items: statItems,
            live: self.liveStats,
            ar: self.difficulty.effectiveAR, od: self.difficulty.effectiveOD,
            cs: self.CS, hp: self.HP,
            window300: self.GreatTime / self.playbackRate,
            timing: track.timingPoints.map((t) => ({ time: t.offset, bpm: 60000 / t.trueMillisecondsPerBeat })),
            rate: self.playbackRate,
        });
    }
    self.stableHud = null;
    // black over everything while ` is held for a quick retry (playback.js)
    self.retryShade = new PIXI.Graphics();
    self.retryShade.eventMode = 'none';
    self.retryShade.visible = false;
    const drawShade = (f) => { self.retryShade.clear().rect(0, 0, f.width, f.height).fill({ color: 0x000000 }); };
    drawShade(size());

    // onto the stage, over the game field (added just before); an osu!
    // skin with a score font shows its HUD in place of WebOsu's score line
    // and timer
    self.addHud = function () {
        const stage = self.game.stage;
        stage.addChild(self.breakSignals);
        stage.addChild(self.scoreOverlay);
        stage.addChild(self.errorMeter);
        stage.addChild(self.progressOverlay);
        if (self.keyCounter) stage.addChild(self.keyCounter);
        if (self.statsOverlay) stage.addChild(self.statsOverlay);
        if (self.ppCounter) stage.addChild(self.ppCounter);
        stage.addChild(self.breakOverlay);
        stage.addChild(self.skipOverlay);
        stage.addChild(self.scrubOverlay);
        stage.addChild(self.volumeMenu);
        stage.addChild(self.noticeOverlay);
        stage.addChild(self.loadingMenu);
        stage.addChild(self.retryShade);
        const stableSkin = window.SkinStable || null;
        if (stableSkin && stableSkin.scoreFont && stableSkin.scoreFont['0']) {
            self.stableHud = new StableHud(size(), stableSkin, self.scoreOverlay, {
                start: -self.wait, first: self.hits[0].time, end: self.hits[self.hits.length - 1].endTime,
            });
            self.scoreOverlay.renderable = false;
            self.progressOverlay.renderable = false;
            stage.addChildAt(self.stableHud, stage.getChildIndex(self.scoreOverlay) + 1);
        }
    };

    self.resizeHud = function (windowfield) {
        self.scoreOverlay.resize(windowfield);
        self.errorMeter.resize(windowfield);
        self.breakSignals.resize(windowfield);
        self.loadingMenu.resize(windowfield);
        self.volumeMenu.resize(windowfield);
        self.noticeOverlay.resize(windowfield);
        self.scrubOverlay.resize(windowfield);
        self.breakOverlay.resize(windowfield);
        self.skipOverlay.resize(windowfield);
        self.progressOverlay.resize(windowfield);
        if (self.keyCounter) self.keyCounter.resize(windowfield);
        if (self.statsOverlay) self.statsOverlay.resize(windowfield);
        if (self.ppCounter) self.ppCounter.resize(windowfield);
        if (self.stableHud) self.stableHud.resize(windowfield);
        drawShade(windowfield);
    };

    // each frame of play: the keys held, for the key counter
    self.updateKeyCounter = function () {
        const kc = self.keyCounter;
        if (!kc) return;
        const g = self.game;
        // Autoplay presses through game.down alone
        const held = kc.held || (kc.held = [false, false, false, false]);
        if (self.autoplay) {
            held[0] = g.down && kc.autoAction === 0;
            held[1] = g.down && kc.autoAction === 1;
            held[2] = held[3] = false;
        } else {
            held[0] = g.K1down; held[1] = g.K2down; held[2] = g.M1down; held[3] = g.M2down;
        }
        kc.update(held);
    };

    self.destroyHud = function (opt) {
        self.scoreOverlay.destroy(opt);
        self.errorMeter.destroy(opt);
        self.breakSignals.destroy(opt);
        self.loadingMenu.destroy(opt);
        self.volumeMenu.destroy(opt);
        self.noticeOverlay.destroy(opt);
        self.scrubOverlay.destroy(opt);
        self.breakOverlay.destroy(opt);
        self.skipOverlay.destroy(opt);
        self.progressOverlay.destroy(opt);
        if (self.keyCounter) self.keyCounter.destroy(opt);
        if (self.stableHud) self.stableHud.destroy(opt);
        if (self.statsOverlay) self.statsOverlay.destroy(opt);
        if (self.ppCounter) self.ppCounter.destroy(opt);
        self.retryShade.destroy(opt);
        if (self.ppSource) self.ppSource.destroy();
    };
}
