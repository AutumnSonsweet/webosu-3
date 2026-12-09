/*
*   object layering:
*       assuming number of possible hits doesn't exceed 9998
*
* ES module entry for gameplay. `Skin` is a global from the classic
* scripts loaded before the game entry module.
*/
import Osu from './osu.js';
import * as PIXI from './lib/pixi.mjs';
import setPlayerActions from './playerActions.js';
import SliderMesh from './SliderMesh.js';
import { installBackground } from './playbackground.js';
import { installHud } from './playhud.js';
import { playSkinSound, startLoop, stopLoop, refreshLoopVolume } from './skinsounds.js';
import { VolumeControl, wheelNotches } from './volumecontrol.js';
import { offsetKey, localOffset, setLocalOffset, offsetStep, offsetText } from './localoffset.js';
import { playableEnd, seekIndex, SEEK_STEP_MS } from './seek.js';
import { installJudgement } from './playjudgement.js';
import { installSounds } from './playsounds.js';
import { SpmCalculator } from './spinnerspm.js';
import { LiveStats } from './pp/live.js';
import { resolveGameplayMods, resolveDifficulty, scoreMultiplier, cloneHitForMods } from './mods.js';
import { numberAnchors, NUMBER_SCALE, DEFAULT_COMBO_COLOURS, WEBOSU_COMBO_COLOURS } from './skin.js';
import {
    ComboJudge, StableSpinner, followPointDistances, followPointPreempt, FOLLOW_FRAME_MS,
} from './stableplay.js';
        function clamp01(a) {
            return Math.min(1, Math.max(0, a));
        }
        function colorLerp(rgb1, rgb2, t) {
            let r = (1 - t) * ((rgb1 >> 16) / 255) + t * ((rgb2 >> 16) / 255);
            let g = (1 - t) * (((rgb1 >> 8) & 255) / 255) + t * (((rgb2 >> 8) & 255) / 255);
            let b = (1 - t) * ((rgb1 & 255) / 255) + t * ((rgb2 & 255) / 255);
            return Math.round(r * 255) << 16 | Math.round(g * 255) << 8 | Math.round(b * 255);
        }
        function repeatclamp(a) {
            a %= 2;
            return a > 1 ? 2 - a : a;
        }
        const QUICK_RETRY_MS = 270; // McOsu's osu_quick_retry_delay
        function Playback(game, osu, track) {
            var self = this;
            window.playback = this;
            self.game = game;
            self.osu = osu;
            self.track = track;
            // the picture or video under the play (playbackground.js)
            installBackground(self);
            self.started = false;
            // Esc held down since it paused: its release must not resume.
            self.pausing = false;
            self.upcomingHits = [];
            // Let go of every hit button (pause, resume): a key or mouse
            // button held across the menu must not keep hitting or spinning.
            // self.buttons (hitbuttons.js) comes with the player actions.
            function releaseHeldInputs() {
                if (self.buttons) self.buttons.releaseAll();
                else {
                    game.K1down = game.K2down = game.M1down = game.M2down = false;
                    game.down = false;
                }
            }
            // Resolve gameplay mods before cloning chart objects.
            // Rate mods advance the song clock (audio position x playback
            // rate), so the decoded chart intentionally remains in song time.
            // Rescaling it as well applies the rate twice and was the source
            // of the old DT/NC drift.
            self.mods = resolveGameplayMods(game);
            self.playbackRate = self.mods.playbackRate;
            self.rateMod = self.mods.rateMod;
            self.modHardrock = self.mods.hardrock;
            self.modEasy = self.mods.easy;
            // Keep summaries/input modes consistent even if persisted settings
            // contain an invalid stale combination.
            game.easy = self.modEasy;
            game.hardrock = self.modHardrock;
            for (const flag of ['doubletime', 'nightcore', 'halftime', 'daycore'])
                game[flag] = self.rateMod === flag;
            self.hits = [];
            self.track.hitObjects.forEach(function (o) {
                self.hits.push(cloneHitForMods(o, self.mods));
            });
            if (!self.hits.length) {
                throw new Error("This difficulty has no playable hit objects.");
            }
            self.timeRate = self.playbackRate;
            game.playbackRate = self.playbackRate;
            game.preservePitch = self.mods.preservePitch;
            self.offset = 0;
            self.currentHitIndex = 0; // index for all hit objects
            self.ended = false;
            // mods
            self.autoplay = self.mods.inputMode === 'autoplay';
            self.autopilot = self.mods.inputMode === 'autopilot';
            self.relax = self.mods.inputMode === 'relax';
            game.autoplay = self.autoplay;
            game.autopilot = self.autopilot;
            game.relax = self.relax;
            self.modhidden = game.hidden;
            self.hideNumbers = game.hideNumbers;
            self.hideGreat = game.hideGreat;
            self.hideFollowPoints = game.hideFollowPoints;

            self.approachScale = 3;
            self.audioReady = false;
            self.endTime = self.hits[self.hits.length - 1].endTime + 1500;
            this.wait = Math.max(0, 1500 - this.hits[0].time);

            self.osu.onready = function () {
                self.loadingMenu.hide();
                self.audioReady = true;
                if (self.onload)
                    self.onload();
                self.start();
            }
            self.load = function () {
                return self.osu.load_mp3(self.track) !== false;
            }

            var gfx = window.gfx = {}; // game field area
            self.gamefield = new PIXI.Container();
            self.calcSize = function () {
                gfx.width = game.window.innerWidth;
                gfx.height = game.window.innerHeight;
                if (gfx.width / 512 > gfx.height / 384)
                    gfx.width = gfx.height / 384 * 512;
                else
                    gfx.height = gfx.width / 512 * 384;
                gfx.width *= 0.8;
                gfx.height *= 0.8;
                gfx.xoffset = (game.window.innerWidth - gfx.width) / 2;
                gfx.yoffset = (game.window.innerHeight - gfx.height) / 2;
                self.gamefield.x = gfx.xoffset;
                self.gamefield.y = gfx.yoffset;
                self.gamefield.scale.set(gfx.width / 512);
            };
            self.calcSize();
            game.mouseX = 512 / 2;
            game.mouseY = 384 / 2;
            game.trailSnap = true; // a jump, not a movement: no trail across it

            // The skip button (overlay/skip.js) while the first object is
            // far off: a click on it, a hit key with the cursor over it, a
            // tap on it, or Space skips.
            self.skipShown = false; // set each frame (render)
            // Jump to 2 s before the first object; false when there is
            // nothing to skip.
            self.skipIntro = function () {
                if (!self.audioReady || self.game.paused || self.ended) return false;
                var target = self.hits[0].time - 2000;
                if (!(target > 0 && self.osu && self.osu.audio && typeof self.osu.audio.skipTo === "function")) return false;
                self.osu.audio.skipTo(target);
                if (self.timedSounds) self.timedSounds.cancelAll(); // the music's timeline moved
                self.skipShown = false;
                playSkinSound("menuhit");
                return true;
            };
            // Where the player points, on the screen: the game's cursor
            // while the player moves it, else the system pointer (Autoplay
            // and Autopilot move the game's cursor themselves).
            self.pointerX = -1;
            self.pointerY = -1;
            self.cursorOnScreen = function () {
                if (!self.autoplay && !self.autopilot) {
                    return { x: gfx.xoffset + self.game.mouseX / 512 * gfx.width, y: gfx.yoffset + self.game.mouseY / 384 * gfx.height };
                }
                return { x: self.pointerX, y: self.pointerY };
            };
            self.overSkip = function (x, y) {
                return !!(self.skipShown && self.skipOverlay && self.skipOverlay.contains(x, y));
            };
            // the system pointer: where a locked pointer is held otherwise
            var pointerOf = function (e) {
                var lock = self.mouseLock;
                if (lock && lock.locked) return { x: lock.x, y: lock.y };
                return { x: e.clientX, y: e.clientY };
            };
            // Listening first (the capture phase, before playerActions.js):
            // what skips is not a hit.
            var skipPointerMove = function (e) {
                var p = pointerOf(e);
                self.pointerX = p.x;
                self.pointerY = p.y;
            };
            var skipMouseDown = function (e) {
                if (self.game.paused || self.ended || !self.skipShown) return;
                var p = pointerOf(e);
                if (!self.overSkip(p.x, p.y)) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                self.skipIntro();
            };
            // a hit key pressed with the cursor on it (playerActions.js
            // asks first, in every mode): true when it skipped
            self.skipByKey = function () {
                if (self.game.paused || self.ended || !self.skipShown) return false;
                var c = self.cursorOnScreen();
                return self.overSkip(c.x, c.y) && self.skipIntro();
            };
            // A finger landing on it skips; the game leaves that finger
            // alone until it lifts (playerActions.js asks skipTouches).
            self.skipTouches = new Set();
            var skipTouchStart = function (e) {
                if (self.game.paused || self.ended || !self.skipShown) return;
                var list = e.changedTouches || [];
                var hit = false;
                for (var i = 0; i < list.length; ++i) {
                    if (self.overSkip(list[i].clientX, list[i].clientY)) {
                        self.skipTouches.add(list[i].identifier);
                        hit = true;
                    }
                }
                if (hit) self.skipIntro();
            };
            var skipTouchEnd = function (e) {
                var list = e.changedTouches || [];
                for (var i = 0; i < list.length; ++i) self.skipTouches.delete(list[i].identifier);
            };
            window.addEventListener("mousemove", skipPointerMove, true);
            window.addEventListener("mousedown", skipMouseDown, true);
            window.addEventListener("touchstart", skipTouchStart, true);
            window.addEventListener("touchend", skipTouchEnd, true);
            window.addEventListener("touchcancel", skipTouchEnd, true);

            // McOsu's seeking (scripts/seek.js): Shift held shows the
            // timeline; the left button with it moves the play to the
            // cursor's place across the screen, and keeps the score at
            // nothing while held still (McOsu keeps the player safe there);
            // Left and Right jump 5 s. Not when Shift is a hit key.
            self.playableEnd = playableEnd(self.hits);
            self.seekFrom = 0; // the objects before it were left out by a seek
            self.seekKey = false;
            self.seekDragging = false;
            self.seekLastX = NaN;
            var shiftIsHitKey = function () { return self.game.K1keycode === 16 || self.game.K2keycode === 16; };
            self.canSeek = function () {
                return !!(self.started && self.audioReady && !self.game.paused && !self.ended);
            };
            var seekMouseDown = function (e) {
                if (e.button !== 0 || !(e.shiftKey || self.seekKey) || shiftIsHitKey() || !self.canSeek()) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                self.seekDragging = true;
                self.seekLastX = NaN;
            };
            var seekMouseUp = function (e) {
                if (e.button !== 0 || !self.seekDragging) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                self.seekDragging = false;
            };
            window.addEventListener("mousedown", seekMouseDown, true);
            window.addEventListener("mouseup", seekMouseUp, true);

            // what a hit picks up in play, dropped when it starts afresh
            var HIT_STATE = ["culled", "destroyed", "flashDone", "followPointsDone", "lastAngle", "clickTime",
                "resultShown", "spinSoundAt", "spinSoundProgress", "currentRepeat", "followLasttime"];
            var dropHitObjects = function (hit) {
                if (!hit.destroyed && hit.body && typeof hit.body.releaseTexture === "function") hit.body.releaseTexture();
                var all = (hit.objects || []).concat(hit.judgements || []);
                for (var i = 0; i < all.length; ++i) {
                    var o = all[i];
                    if (o.parent) o.parent.removeChild(o);
                    if (!o.destroyed) o.destroy();
                }
            };
            // the score from nothing, HP full (McOsu's resetScoreInt); the
            // objects before `from` no longer count
            self.resetScore = function (time, from) {
                self.scoreOverlay.reset(time);
                self.errorMeter.reset();
                if (self.liveStats) self.liveStats.seek(from);
                self.seekFrom = from;
            };
            // The play moves to t (ms): the song jumps there, what is on the
            // field goes, the objects after t start afresh and those before
            // it are left out unjudged, and the score starts again.
            self.seekTo = function (t) {
                if (!self.canSeek()) return false;
                var audio = self.osu.audio;
                if (!audio || typeof audio.skipTo !== "function") return false;
                t = Math.max(0, Math.min(t, self.playableEnd));
                // the game clock is the song's less its offsets
                if (audio.skipTo(Math.max(0, t + (audio.posoffset || 0) - self.offset)) === false) return false;
                if (self.timedSounds) self.timedSounds.cancelAll();
                if (self.stopSpinnerSound) self.stopSpinnerSound();
                var k = seekIndex(self.hits, t);
                for (var i = 0; i < self.upcomingHits.length; ++i) dropHitObjects(self.upcomingHits[i]);
                self.upcomingHits.length = 0; // playerActions.js holds this array
                for (var j = k; j <= self.populatedUpTo; ++j) dropHitObjects(self.hits[j]);
                for (var j = k; j < self.hits.length; ++j) {
                    var hit = self.hits[j];
                    for (var f = 0; f < HIT_STATE.length; ++f) delete hit[HIT_STATE[f]];
                    hit.objects = [];
                    hit.judgements = [];
                    hit.score = -1;
                }
                // made again from k as they come (hitIndex and depth as before)
                self.populatedUpTo = k - 1;
                self.currentHitIndex = k;
                self.restartUpcoming(k);
                if (self.auto) {
                    self.auto.curid = k;
                    self.auto.currentObject = null;
                    self.auto.lasttime = t;
                }
                self.resetScore(t, k);
                self.skipShown = false;
                if (self.syncVideoBG) self.syncVideoBG(true);
                return true;
            };
            // each frame the button is held: a move seeks, holding still
            // keeps the score at nothing
            self.scrubStep = function () {
                if (!self.canSeek()) return;
                var x = Math.round(self.cursorOnScreen().x);
                var w = self.game.window.innerWidth || 1;
                if (x !== self.seekLastX) {
                    self.seekLastX = x;
                    self.seekTo(Math.max(0, Math.min(1, x / w)) * self.playableEnd);
                } else {
                    var now = self.osu.audio.getPosition() * 1000 + self.offset;
                    self.resetScore(now, seekIndex(self.hits, now));
                }
            };

            // what happened in play, for the performance report
            var playNote = function (kind, detail) {
                if (window.perfReport && window.perfReport.note) window.perfReport.note(kind, detail);
            };
            self.playNote = playNote;
            window.onresize = function () {
                playNote("resize", window.innerWidth + "x" + window.innerHeight);
                window.app.renderer.resize(window.innerWidth, window.innerHeight);
                if (self.audioReady) self.pause("resize");
                self.calcSize();
                self.resizeHud({ width: window.innerWidth, height: window.innerHeight });

                self.fitBackground();

                if (self.sliderTransform) SliderMesh.prototype.resetTransform(self.sliderTransform(), self.sliderRadiusPx());
            }

            // Keys and buttons let go in another window send no release
            // here: everything lets go now, paused or not (a map already
            // paused, or one whose music is not playing, does not pause).
            var blurCallback = function (e) {
                playNote("blur", "the window lost focus");
                releaseHeldInputs();
                self.seekKey = false;
                self.seekDragging = false;
                self.quickRetryAt = 0;
                if (self.audioReady)
                    self.pause("blur");
            };
            window.addEventListener("blur", blurCallback);

            // deal with difficulties: Easy/Hard Rock, then the difficulty
            // adjust values and locks (mods.js)
            const df = track.difficulty;
            self.difficulty = resolveDifficulty(
                { cs: df.CircleSize, ar: df.ApproachRate, od: df.OverallDifficulty, hp: df.HPDrainRate },
                self.mods, game.adjust || {});
            this.OD = self.difficulty.od;
            this.CS = self.difficulty.cs;
            this.AR = self.difficulty.ar;
            this.HP = self.difficulty.hp;

            const scoreModMultiplier = scoreMultiplier(self.mods, game.hidden);

            self.circleRadius = (109 - 9 * this.CS) / 2; // unit: osu! pixel
            self.hitSpriteScale = self.circleRadius / 60;
            self.MehTime = self.difficulty.windows.meh;
            self.GoodTime = self.difficulty.windows.good;
            self.GreatTime = self.difficulty.windows.great;
            // the score line, the error meter, the statistics, the menus
            // over the play (playhud.js)
            installHud(self, game, track, scoreModMultiplier);
            self.approachTime = self.difficulty.approachTime; // time of sliders/hitcircles and approach circles approaching
            self.approachFadeInTime = Math.min(800, self.approachTime); // duration of approach circles fading in, at beginning of approaching
            for (let i = 0; i < self.hits.length; ++i) {
                let hit = self.hits[i];
                if (self.modhidden && (i > 0 && self.hits[i - 1].type != "spinner")) { // don't hide the first one
                    hit.objectFadeInTime = 0.4 * self.approachTime;
                    hit.objectFadeOutOffset = -0.6 * self.approachTime;
                    hit.circleFadeOutTime = 0.3 * self.approachTime;
                }
                else {
                    hit.enableflash = true;
                    hit.objectFadeInTime = Math.min(400, self.approachTime); // duration of sliders/hitcircles fading in, at beginning of approaching
                    hit.circleFadeOutTime = 100;
                    hit.objectFadeOutOffset = self.MehTime;
                }
            }

            for (let i = 0; i < self.hits.length; ++i) {
                if (self.hits[i].type == "slider") {
                    if (self.modhidden && (i > 0 && self.hits[i - 1].type != "spinner")) {
                        self.hits[i].fadeOutOffset = -0.6 * self.approachTime;
                        self.hits[i].fadeOutDuration = self.hits[i].sliderTimeTotal - self.hits[i].fadeOutOffset;
                    }
                    else {
                        self.hits[i].fadeOutOffset = self.hits[i].sliderTimeTotal;
                        self.hits[i].fadeOutDuration = 300;
                    }
                }
            }

            self.glowFadeOutTime = 350;
            self.glowMaxOpacity = 0.5;
            self.flashFadeInTime = 40;
            self.flashFadeOutTime = 120;
            self.flashMaxOpacity = 0.8;
            self.skinHitFadeTime = 240; // an osu! skin's circle fades out over this when hit
            self.scoreFadeOutTime = 500;
            self.followZoomInTime = 100;
            self.followFadeOutTime = 100;
            self.ballFadeOutTime = 100;
            self.objectDespawnTime = 1500;
            self.backgroundFadeTime = 800;
            self.spinnerAppearTime = self.approachTime;
            self.spinnerZoomInTime = 300;
            self.spinnerFadeOutTime = 150;

            // Spawn schedule. Objects used to enter the stage 3 s ahead of
            // time regardless of AR, so dozens of fully transparent sprites
            // were batched and rasterized every frame (v8 skips nothing by
            // alpha). Each hit now spawns shortly before its first visible
            // frame: its approach/fade-in, or the fade-in of the follow
            // points leading to it. spawnAt is a suffix minimum, so the
            // in-order spawn loop never starts a hit late. Pixi objects are
            // created lazily at spawn (ensurePopulated) instead of for the
            // whole map at load.
            self.spawnMargin = 250; // ms
            self.spawnAt = new Array(self.hits.length);
            for (let i = 0; i < self.hits.length; ++i) {
                const hit = self.hits[i];
                hit.score = -1;
                let lead = self.approachTime;
                if (hit.type == "spinner") {
                    hit.approachTime = self.spinnerAppearTime + self.spinnerZoomInTime;
                    lead = hit.approachTime;
                }
                let at = hit.time - lead;
                const prev = i > 0 ? self.hits[i - 1] : null;
                if (prev && prev.type != "spinner" && hit.type != "spinner" && prev.combo == hit.combo) {
                    // follow points from prev start fading in at prev's end
                    const t1 = prev.time + (prev.type == "slider" ? prev.sliderTimeTotal : 0);
                    at = Math.min(at, t1 - self.approachTime);
                }
                self.spawnAt[i] = at;
            }
            for (let i = self.hits.length - 2; i >= 0; --i)
                self.spawnAt[i] = Math.min(self.spawnAt[i], self.spawnAt[i + 1]);
            for (let i = 0; i < self.hits.length; ++i)
                self.hits[i].lastInCombo = i + 1 === self.hits.length || self.hits[i + 1].combo !== self.hits[i].combo;
            self.populatedUpTo = -1;

            setPlayerActions(self);


            self.game.paused = false;
            // why: what paused it, for the performance report
            this.pause = function (why) {
                if (self.game.paused || self.ended) return;
                if (this.osu.audio.pause()) { // pause music success
                    this.game.paused = true;
                    playNote("pause", why || "?");
                    // the pause menu takes real clicks (high precision mouse)
                    if (self.mouseLock) self.mouseLock.wanted = false;
                    self.timedSounds.cancelAll();
                    self.stopVideoBG();
                    // the skin's pause music (skinsounds.js), not the spinner
                    if (self.stopSpinnerSound) self.stopSpinnerSound();
                    startLoop("pause-loop");
                    // Clear held inputs: holding Z/X or mouse through pause
                    // must not keep spinning / hitting while in pause menu.
                    // (Fixes "spin the spinner while in the menu" exploit.)
                    releaseHeldInputs();
                    let menu = document.getElementById("pause-menu");
                    menu.removeAttribute("hidden");
                    let btn_continue = document.getElementById("pausebtn-continue");
                    let btn_retry = document.getElementById("pausebtn-retry");
                    let btn_quit = document.getElementById("pausebtn-quit");
                    // Keyboard operability for the (div-based) pause buttons.
                    [btn_continue, btn_retry, btn_quit].forEach(function (b) {
                        if (!b) return;
                        b.setAttribute("tabindex", "0");
                        b.setAttribute("role", "button");
                    });
                    function keyActivates(handler) {
                        return function (e) {
                            if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                // past the button the game's keys would
                                // take it too
                                e.stopPropagation();
                                handler();
                            }
                        };
                    }
                    function doContinue() {
                        playSkinSound("pause-continue-click");
                        self.resume();
                        btn_continue.onclick = null;
                        btn_retry.onclick = null;
                        btn_quit.onclick = null;
                        btn_continue.onkeydown = btn_retry.onkeydown = btn_quit.onkeydown = null;
                    }
                    function doRetry() {
                        stopLoop("pause-loop");
                        playSkinSound("pause-retry-click");
                        self.game.paused = false;
                        menu.setAttribute("hidden", "");
                        self.retry();
                    }
                    function doQuit() {
                        stopLoop("pause-loop");
                        playSkinSound("pause-back-click");
                        self.game.paused = false;
                        menu.setAttribute("hidden", "");
                        self.quit();
                    }
                    btn_continue.onclick = doContinue;
                    btn_retry.onclick = doRetry;
                    btn_quit.onclick = doQuit;
                    btn_continue.onkeydown = keyActivates(doContinue);
                    btn_retry.onkeydown = keyActivates(doRetry);
                    btn_quit.onkeydown = keyActivates(doQuit);
                    // up and down choose a button; the pointer over one
                    // chooses it too (style/main.css draws the chosen one)
                    var buttons = [btn_continue, btn_retry, btn_quit];
                    // the skin's pause-hover as another button is chosen
                    buttons.forEach(function (b) {
                        b.onmouseenter = function () {
                            if (document.activeElement !== b) playSkinSound("pause-hover");
                            try { b.focus({ preventScroll: true }); } catch (e) { console.debug("pause menu button not focused:", e); }
                        };
                    });
                    menu.onkeydown = function (e) {
                        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                        e.preventDefault();
                        var at = buttons.indexOf(document.activeElement);
                        var next = at === -1 ? 0 : (at + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length;
                        playSkinSound("pause-hover");
                        try { buttons[next].focus(); } catch (err) { console.debug("pause menu button not focused:", err); }
                    };
                    self.showPauseInfo();
                    try { btn_continue.focus(); } catch (e) { console.debug("pause menu button not focused:", e); }
                }
            };
            // under the pause menu's buttons: retries of this map, how far
            // into the song (from the first object to the last), accuracy
            this.showPauseInfo = function () {
                var info = document.getElementById("pause-info");
                if (!info) return;
                info.textContent = "";
                var line = function (label, value) {
                    var p = document.createElement("div");
                    p.appendChild(document.createTextNode(label));
                    var b = document.createElement("b");
                    b.textContent = value;
                    p.appendChild(b);
                    info.appendChild(p);
                };
                line("Retry count:", String(self.osu.retryCount || 0));
                var progress = 0;
                try {
                    var first = self.hits[0], last = self.hits[self.hits.length - 1];
                    var t = self.osu.audio.getPosition() * 1000;
                    var end = last.endTime || last.time;
                    if (end > first.time) progress = (t - first.time) / (end - first.time);
                } catch (e) { progress = 0; }
                line("Song progress:", Math.round(Math.max(0, Math.min(1, progress)) * 100) + "%");
                var so = self.scoreOverlay;
                var acc = so && so.maxJudgeTotal > 0 ? so.judgeTotal / so.maxJudgeTotal : 1;
                line("Accuracy:", (acc * 100).toFixed(2) + "%");
            };
            this.resume = function () {
                if (!self.game.paused) return;
                // Clear held inputs and reset spinner tracking so the
                // mouse angle held during pause doesn't cause a huge jump.
                releaseHeldInputs();
                try {
                    var t = self.osu.audio.getPosition() * 1000;
                    for (var i = 0; i < self.upcomingHits.length; ++i) {
                        var h = self.upcomingHits[i];
                        if (h && h.type === "spinner" && t >= h.time && t <= h.endTime) {
                            h.clicked = false;
                            h.fingerAngles = null;
                        }
                    }
                } catch (e) { console.debug("spinners not let go:", e); }
                this.osu.audio.play();
                this.game.paused = false;
                stopLoop("pause-loop");
                // resumed by a key or click: the press lets the lock back
                if (self.mouseLock) self.mouseLock.wanted = true;
                document.getElementById("pause-menu").setAttribute("hidden", "");
                self.syncVideoBG(true);
            };

            // The wheel turns the master volume, the music's or the effects'
            // (scripts/volumecontrol.js), kept in the settings.
            self.volume = new VolumeControl(self.game);
            var volumeSaveTimer = 0;
            var saveVolume = function () {
                clearTimeout(volumeSaveTimer);
                volumeSaveTimer = 0;
                if (typeof window.setVolumes === "function") window.setVolumes(self.volume.settings());
            };
            // where the cursor is: the pointer on the pause menu
            self.volumePointer = function () {
                return self.game.paused ? { x: self.pointerX, y: self.pointerY } : self.cursorOnScreen();
            };
            self.applyVolume = function () {
                self.osu.audio.gain.gain.value = self.game.musicVolume * self.game.masterVolume;
                refreshLoopVolume();
            };
            var wheelCallback;
            if (game.allowMouseScroll) {
                wheelCallback = function (e) {
                    // the master first; then the meter under the cursor
                    var over = null;
                    if (self.volumeMenu.visible) {
                        var c = self.volumePointer();
                        over = self.volumeMenu.meterAt(c.x, c.y);
                    } else {
                        self.volume.select("master");
                    }
                    if (over) self.volume.select(over);
                    if (self.volume.turn(wheelNotches(e))) {
                        self.applyVolume();
                        clearTimeout(volumeSaveTimer);
                        volumeSaveTimer = setTimeout(saveVolume, 500);
                    }
                    self.volumeMenu.show();
                };
                window.addEventListener('wheel', wheelCallback);
            }

            // + and - move this difficulty's notes 5 ms later or earlier
            // (1 ms with Alt), kept for the next time (scripts/localoffset.js)
            self.offsetKey = offsetKey(self.track.metadata);
            self.localOffset = localOffset(self.offsetKey);
            self.nudgeOffset = function (step) {
                self.localOffset = setLocalOffset(self.offsetKey, self.localOffset + step);
                if (self.osu.audio && self.osu.audio.setLocalOffset) self.osu.audio.setLocalOffset(self.localOffset);
                self.noticeOverlay.show("Local offset " + offsetText(self.localOffset));
            };

            var pauseKeyCallback = function (e) {
                // ` held for a moment starts again (osu!'s quick retry), paused or not
                if (isQuickRetryKey(e)) {
                    e.preventDefault();
                    if (!e.repeat && !self.quickRetryAt && !self.ended) self.quickRetryAt = performance.now() + QUICK_RETRY_MS;
                    return;
                }
                // held, it goes on moving (as osu!); not when it is a hit key
                var step = offsetStep(e);
                if (step && e.keyCode !== self.game.K1keycode && e.keyCode !== self.game.K2keycode) {
                    e.preventDefault();
                    self.nudgeOffset(step);
                    return;
                }
                if (e.keyCode === 16 && !shiftIsHitKey()) self.seekKey = true;
                // Left and Right jump 5 s (held, they go on)
                if ((e.keyCode === 37 || e.keyCode === 39) && !e.ctrlKey && !e.altKey && !e.metaKey && self.canSeek()) {
                    e.preventDefault();
                    var at = self.osu.audio.getPosition() * 1000 + self.offset;
                    self.seekTo(at + (e.keyCode === 39 ? SEEK_STEP_MS : -SEEK_STEP_MS));
                    return;
                }
                // a held key repeats: the press already paused or skipped
                if (e.repeat) return;
                // Space skips the intro while the skip button shows (as in
                // osu!), and does nothing else
                if (e.keyCode === 32 && self.skipShown && self.skipIntro()) {
                    e.preventDefault();
                    return;
                }
                // Esc pauses, as in osu!
                if (e.keyCode === 27 && !self.game.paused) {
                    self.pause("key");
                    self.pausing = true; // to prevent resuming at end of first key press
                }
            };
            var resumeKeyCallback = function (e) {
                if (e.keyCode === 16) self.seekKey = false;
                if (isQuickRetryKey(e)) self.quickRetryAt = 0;
                // The Esc that broke the pointer lock paused the game; its
                // release (if the browser passes it on) must not resume.
                if (e.keyCode === 27 && self.mouseLock && self.mouseLock.lostWithin(1000)) return;
                // Esc pressed and let go again resumes
                if (e.keyCode === 27 && self.game.paused) {
                    if (self.pausing)
                        self.pausing = false;
                    else
                        self.resume();
                }
            }
            window.addEventListener("keydown", pauseKeyCallback);
            window.addEventListener("keyup", resumeKeyCallback);

            // Quick retry: while ` is held the screen goes black over
            // QUICK_RETRY_MS, then the map starts again (McOsu's
            // osu_quick_retry_delay). Letting go before then stops it.
            self.quickRetryAt = 0;
            function isQuickRetryKey(e) {
                return (e.code === "Backquote" || e.keyCode === 192) && !e.ctrlKey && !e.altKey && !e.metaKey
                    && e.keyCode !== self.game.K1keycode && e.keyCode !== self.game.K2keycode;
            }
            // per frame; true when the map started again (this play is over)
            self.updateQuickRetry = function () {
                var shade = self.retryShade;
                if (!self.quickRetryAt || self.ended) {
                    if (shade && shade.visible) shade.visible = false;
                    return false;
                }
                var left = self.quickRetryAt - performance.now();
                if (left > 0) {
                    if (shade) {
                        shade.visible = true;
                        shade.alpha = 1 - left / QUICK_RETRY_MS;
                    }
                    return false;
                }
                self.quickRetryAt = 0;
                if (self.game.paused) {
                    stopLoop("pause-loop");
                    var menu = document.getElementById("pause-menu");
                    if (menu) menu.setAttribute("hidden", "");
                    self.game.paused = false;
                }
                self.retry();
                return true;
            };


            this.fadeOutEasing = function (t) { // [0..1] -> [1..0]
                if (t <= 0) return 1;
                if (t > 1) return 0;
                return 1 - Math.sin(t * Math.PI / 2);
            }


            // the judgements shown on the game field (playjudgement.js)
            installJudgement(self);

            // the background picture or video (playbackground.js)
            self.createBackground();
            self.setupVideoBG();

            // load combo colors
            function convertcolor(color) {
                return ((+color[0]) << 16) | ((+color[1]) << 8) | ((+color[2]) << 0);
            }
            var combos = [];
            for (var i = 0; i < track.colors.length; i++) {
                combos.push(convertcolor(track.colors[i]));
            }
            var SliderTrackOverride;
            var SliderBorder;
            // leave them undefined if they're undefined in the beatmap
            if (track.colors.SliderTrackOverride)
                SliderTrackOverride = convertcolor(track.colors.SliderTrackOverride);
            if (track.colors.SliderBorder)
                SliderBorder = convertcolor(track.colors.SliderBorder);

            self.game.stage.addChild(this.gamefield);
            self.addHud();

            // A bundled osu! skin (scripts/skin.js), fixed for this play: its
            // texture for a gameplay sprite, else WebOsu's.
            const stableSkin = window.SkinStable || null;
            this.stableSkin = stableSkin;
            const tex = (name) => (stableSkin && stableSkin.textures[name]) || Skin[name];
            // The skin's colours unless the player wants the map's (osu!lazer's
            // "Beatmap colours"); a map without colours takes the skin's too.
            // An osu! skin without colours has osu!'s default ones.
            if (!self.game.beatmapColours) {
                SliderBorder = SliderTrackOverride = undefined;
            }
            if (!self.game.beatmapColours || track.colorsDefaulted) {
                combos = (stableSkin ? stableSkin.combos || DEFAULT_COMBO_COLOURS : WEBOSU_COMBO_COLOURS).slice();
            }
            if (stableSkin) {
                if (SliderBorder === undefined && stableSkin.sliderBorder !== null)
                    SliderBorder = stableSkin.sliderBorder;
                if (SliderTrackOverride === undefined && stableSkin.sliderTrackOverride !== null)
                    SliderTrackOverride = stableSkin.sliderTrackOverride;
            }
            this.comboColours = combos;
            // the skin's judgements, keyed '0', '50', '100', '100k', '300'...
            self.skinJudgements = stableSkin && stableSkin.judgements[300] && stableSkin.judgements[0] ? stableSkin.judgements : null;
            self.comboJudge = new ComboJudge();

            // creating hit objects
            this.createHitCircle = function (hit) {

                function newHitSprite(spritename, depth, scalemul = 1, anchorx = 0.5, anchory = 0.5) {
                    let sprite = new PIXI.Sprite(spritename ? tex(spritename) : PIXI.Texture.EMPTY);
                    sprite.initialscale = self.hitSpriteScale * scalemul;
                    sprite.scale.x = sprite.scale.y = sprite.initialscale;
                    sprite.anchor.x = anchorx;
                    sprite.anchor.y = anchory;
                    sprite.x = hit.x;
                    sprite.y = hit.y;
                    sprite.depth = depth;
                    sprite.alpha = 0;
                    hit.objects.push(sprite);
                    return sprite;
                }
                let index = hit.index + 1;
                let basedep = 4.9999 - 0.0001 * hit.hitIndex;

                hit.base = newHitSprite("disc.png", basedep, 0.5);
                hit.base.tint = combos[hit.combo % combos.length];

                hit.circle = newHitSprite("hitcircleoverlay.png", basedep, 0.5);
                // WebOsu's glow and burst; an osu! skin has neither (its circles
                // grow and fade when hit)
                hit.glow = newHitSprite(stableSkin ? null : "ring-glow.png", basedep + 2, 0.46);
                hit.glow.tint = combos[hit.combo % combos.length];
                hit.glow.blendMode = 'add';
                hit.burst = newHitSprite(stableSkin ? null : "hitburst.png", 8.00005 + 0.0001 * hit.hitIndex);
                hit.burst.visible = false;
                // an osu! skin has neither: don't draw their empty quads (the
                // additive glow switched the blend mode for each one)
                if (stableSkin) hit.glow.renderable = hit.burst.renderable = false;

                hit.approach = newHitSprite("approachcircle.png", 8 + 0.0001 * hit.hitIndex);
                hit.approach.tint = combos[hit.combo % combos.length];

                hit.judgements.push(this.createJudgement(hit.x, hit.y, 10, hit.time + this.MehTime, hit));

                // create combo number
                hit.numbers = [];
                if (stableSkin && stableSkin.numbers) {
                    // the skin's digits, side by side as osu! lays them out
                    const digits = String(index).split('').map(Number);
                    const anchors = numberAnchors(digits.map((d) => stableSkin.numbers[d].width), stableSkin.numberOverlap);
                    digits.forEach((d, i) => {
                        const n = newHitSprite(null, basedep, NUMBER_SCALE, anchors[i], 0.5);
                        n.texture = stableSkin.numbers[d];
                        hit.numbers.push(n);
                    });
                } else if (index <= 9) {
                    hit.numbers.push(newHitSprite("score-" + index + ".png", basedep, 0.4, 0.5, 0.47));
                } else if (index <= 99) {
                    hit.numbers.push(newHitSprite("score-" + (index % 10) + ".png", basedep, 0.35, 0, 0.47));
                    hit.numbers.push(newHitSprite("score-" + ((index - (index % 10)) / 10) + ".png", basedep, 0.35, 1, 0.47));
		} else if (index <= 999) {
                    hit.numbers.push(newHitSprite("score-" + (index % 10) + ".png", basedep, 0.3, -0.5, 0.47));
	            hit.numbers.push(newHitSprite("score-" + (((index % 100) - (index % 10)) / 10) + ".png", basedep, 0.3, 0.5, 0.47));
	            hit.numbers.push(newHitSprite("score-" + ((index - (index % 100)) / 100) + ".png", basedep, 0.3, 1.5, 0.47));
                }
                // Note: combos > 999 hits are unsupported
            }

            this.createSlider = function (hit) {
                hit.lastrep = 0; // for current-repeat counting
                hit.nexttick = 0; // for tick hit counting

                // create slider body
                // manually set transform osupixel -> gl coordinate

                var body = hit.body = new SliderMesh(hit.curve, this.circleRadius, hit.combo % combos.length);
                body.alpha = 0;
                body.depth = 4.9999 - 0.0001 * hit.hitIndex;
                hit.objects.push(body);

                function newSprite(spritename, x, y, scalemul = 1, reverseArr) {
                    let sprite = new PIXI.Sprite(tex(spritename));
                    sprite.scale.set(self.hitSpriteScale * scalemul);
                    sprite.anchor.set(0.5);
                    sprite.x = x;
                    sprite.y = y;
                    sprite.depth = (reverseArr ? 9.9999 : 4.9999) - 0.0001 * hit.hitIndex;
                    sprite.alpha = 0;
                    hit.objects.push(sprite);
                    return sprite;
                }

                // add slider ticks
                hit.ticks = [];
                let tickDuration = hit.timing.trueMillisecondsPerBeat / this.track.difficulty.SliderTickRate;
                let nticks = Math.floor(hit.sliderTimeTotal / tickDuration) + 1;
                for (let i = 0; i < nticks; ++i) {
                    let t = hit.time + i * tickDuration;
                    // Question: are ticks offset to the slider start or its timing point?
                    let pos = repeatclamp(i * tickDuration / hit.sliderTime);
                    if (Math.min(pos, 1 - pos) * hit.sliderTime <= 10) // omit ticks near slider end (within 10ms)
                        continue;
                    let at = hit.curve.pointAt(pos);
                    hit.ticks.push(newSprite("sliderscorepoint.png", at.x, at.y));
                    hit.ticks[hit.ticks.length - 1].appeartime = t - 2 * tickDuration;
                    hit.ticks[hit.ticks.length - 1].time = t;
                    hit.ticks[hit.ticks.length - 1].result = false;
                }

                // add reverse symbol
                if (hit.repeat > 1) {
                    // curve points are of about-same distance, so these 2 points should be different
                    let p = hit.curve.curve[hit.curve.curve.length - 1];
                    let p2 = hit.curve.curve[hit.curve.curve.length - 2];
                    hit.reverse = newSprite("reversearrow.png", p.x, p.y, 0.36, true);
                    hit.reverse.rotation = Math.atan2(p2.y - p.y, p2.x - p.x);
                }
                if (hit.repeat > 2) {
                    // curve points are of about-same distance, so these 2 points should be different
                    let p = hit.curve.curve[0];
                    let p2 = hit.curve.curve[1];
                    hit.reverse_b = newSprite("reversearrow.png", p.x, p.y, 0.36, true);
                    hit.reverse_b.rotation = Math.atan2(p2.y - p.y, p2.x - p.x);
                    hit.reverse_b.visible = false; // Only visible when it's the next end to hit
                }

                // Add follow circle (above slider body)
                hit.follow = newSprite("sliderfollowcircle.png", hit.x, hit.y);
                hit.follow.visible = false;
                hit.follow.blendMode = 'add';
                hit.followSize = 1; // [1,2] current follow circle size relative to hitcircle

                // Add slider ball (above follow circle)
                hit.ball = newSprite("sliderb.png", hit.x, hit.y, 0.5);
                hit.ball.visible = false;

                // A slider contains a complete hit circle at its start, so we just make use of this
                self.createHitCircle(hit);

                // add judgement objects at edge
                let endPoint = hit.curve.curve[hit.curve.curve.length - 1];
                for (let i = 1; i <= hit.repeat; ++i) {
                    let x = (i % 2 == 1) ? endPoint.x : hit.x;
                    let y = (i % 2 == 1) ? endPoint.y : hit.y;
                    hit.judgements.push(this.createJudgement(x, y, 4, hit.time + i * hit.sliderTime, hit));
                }
            }

            this.createSpinner = function (hit) {
                hit.approachTime = self.spinnerAppearTime + self.spinnerZoomInTime;
                hit.x = 512 / 2;
                hit.y = 384 / 2;
                // absolute position
                hit.rotation = 0;
                hit.rotationProgress = 0;
                hit.clicked = false;
                hit.fingerAngles = null;
                let spinRequiredPerSec = this.OD < 5 ? 3 + 0.4 * this.OD : 2.5 + 0.5 * this.OD;
                spinRequiredPerSec *= 0.7; // make it easier
                hit.rotationRequired = 2 * Math.PI * spinRequiredPerSec * (hit.endTime - hit.time) / 1000;
                hit.spm = new SpmCalculator(); // spins per minute, shown under it

                if (stableSkin && stableSkin.spinner) {
                    hit.stable = new StableSpinner(stableSkin.spinner, hit.x, hit.y, 4.9999 - 0.0001 * (hit.hitIndex || 1), {
                        hidden: this.modhidden,
                        fadeIn: 400 * Math.min(1, this.approachTime / 450),
                        scoreFont: stableSkin.scoreFont, scoreOverlap: stableSkin.scoreOverlap,
                    });
                    for (const o of hit.stable.objects) hit.objects.push(o);
                    hit.judgements.push(this.createJudgement(hit.x, hit.y, 4, hit.endTime + 233, hit));
                    return;
                }
                function newsprite(spritename) {
                    var sprite = new PIXI.Sprite(Skin[spritename]);
                    sprite.anchor.set(0.5);
                    sprite.x = hit.x;
                    sprite.y = hit.y;
                    sprite.depth = 4.9999 - 0.0001 * (hit.hitIndex || 1);
                    sprite.alpha = 0;
                    hit.objects.push(sprite);
                    return sprite;
                }
                hit.base = newsprite("spinnerbase.png");
                hit.progress = newsprite("spinnerprogress.png");
                hit.top = newsprite("spinnertop.png");
                if (this.modhidden) {
                    hit.progress.visible = false;
                    hit.base.visible = false;
                }
                // the spins per minute at the bottom of the playfield
                hit.rpmText = new PIXI.BitmapText({ text: "0 RPM", style: { fontFamily: 'Venera', fontSize: 14 } });
                hit.rpmText.anchor.set(0.5, 1);
                hit.rpmText.tint = 0xddffff;
                hit.rpmText.x = 512 / 2;
                hit.rpmText.y = 384 - 4;
                hit.rpmText.depth = 4.9999 - 0.0001 * (hit.hitIndex || 1);
                hit.rpmText.alpha = 0;
                hit.objects.push(hit.rpmText);

                hit.judgements.push(this.createJudgement(hit.x, hit.y, 4, hit.endTime + 233, hit));
            }

            // create a follow point connection between two hit objects & store it in the latter object
            // this should be called after these hit objects be initialized, but before they're added to the stage
            this.createFollowPoint = function (hitBefore, hit) {
                var x1 = hitBefore.x;
                var y1 = hitBefore.y;
                var t1 = hitBefore.time;
                if (hitBefore.type == "slider") {
                    t1 += hitBefore.sliderTimeTotal;
                    if (hitBefore.repeat % 2 == 1) {
                        x1 = hitBefore.curve.curve[hitBefore.curve.curve.length - 1].x;
                        y1 = hitBefore.curve.curve[hitBefore.curve.curve.length - 1].y;
                    }
                }
                var container = new PIXI.Container();
                container.depth = 3;
                container.x1 = x1;
                container.y1 = y1;
                container.t1 = t1;
                container.dx = hit.x - x1;
                container.dy = hit.y - y1;
                container.dt = hit.time - t1;
                container.preempt = this.approachTime;
                container.hit = hit;
                hit.objects.push(container);
                hit.followPoints = container;

                const rotation = Math.atan2(container.dy, container.dx);
                const distance = Math.hypot(container.dx, container.dy);
                if (stableSkin && stableSkin.textures["followpoint.png"]) {
                    // osu!'s: every 32 osu! pixels, fully opaque, animated
                    container.stable = true;
                    container.preempt = followPointPreempt(this.approachTime);
                    container.frames = stableSkin.followpointFrames;
                    for (const d of followPointDistances(distance)) {
                        let p = new PIXI.Sprite(container.frames ? container.frames[0] : tex("followpoint.png"));
                        p.baseScale = this.hitSpriteScale * 0.3;
                        p.rotation = rotation;
                        p.anchor.set(0.5);
                        p.alpha = 0;
                        p.fraction = d / distance;
                        p.frame = 0;
                        container.addChild(p);
                    }
                    return;
                }
                const spacing = this.circleRadius * 0.7;
                for (let d = spacing * 2; d < distance - 1.5 * spacing; d += spacing) {
                    let p = new PIXI.Sprite(tex("followpoint.png"));
                    p.scale.set(this.hitSpriteScale * 0.3);
                    p.x = x1 + container.dx * d / distance;
                    p.y = y1 + container.dy * d / distance;
                    p.blendMode = 'add';
                    p.rotation = rotation;
                    p.anchor.set(0.5);
                    p.alpha = 0;
                    p.fraction = d / distance; // store for convenience
                    container.addChild(p);
                }
            }

            this.populateHit = function (hit) {
                // Creates PIXI objects for a given hit
                this.currentHitIndex += 1;
                hit.hitIndex = this.currentHitIndex;
                hit.objects = [];
                hit.judgements = [];
                hit.score = -1;
                switch (hit.type) {
                    case "circle":
                        self.createHitCircle(hit);
                        break;
                    case "slider":
                        self.createSlider(hit);
                        break;
                    case "spinner":
                        self.createSpinner(hit);
                        break;
                }
            }


            // osu! pixels to clip space for the slider pass, and the slider
            // radius in screen (backbuffer) pixels
            this.sliderTransform = function () {
                return {
                    dx: 2 * gfx.width / window.innerWidth / 512,
                    ox: -1 + 2 * gfx.xoffset / window.innerWidth,
                    dy: -2 * gfx.height / window.innerHeight / 384,
                    oy: 1 - 2 * gfx.yoffset / window.innerHeight,
                };
            };
            this.sliderRadiusPx = function () {
                const r = window.app && window.app.renderer;
                return self.circleRadius * gfx.width / 512 * ((r && r.resolution) || 1);
            };
            // an osu! skin's sliders look as osu! draws them, WebOsu's its own
            SliderMesh.prototype.initialize(combos, this.circleRadius, this.sliderTransform(), SliderTrackOverride, SliderBorder,
                { legacy: !!stableSkin, radiusPx: this.sliderRadiusPx() }); // prepare sliders

            // Create the Pixi objects of hits[0..index] (in order: hitIndex
            // and depth follow creation order) with the same per-hit setup
            // the old whole-map loops applied. Called at spawn time, and by
            // input modes that inspect a hit's judgements ahead of it.
            this.ensurePopulated = function (index) {
                const last = Math.min(index, self.hits.length - 1);
                const pc = globalThis.perfCount; // performance report
                while (self.populatedUpTo < last) {
                    const i = ++self.populatedUpTo;
                    if (pc) pc.spawn++;
                    const hit = self.hits[i];
                    self.populateHit(hit);
                    if (self.modhidden && hit.approach && (i > 0 && self.hits[i - 1].type != "spinner"))
                        hit.approach.visible = false;
                    if (self.hideNumbers && hit.numbers) {
                        for (let j = 0; j < hit.numbers.length; ++j)
                            hit.numbers[j].visible = false;
                    }
                    const prev = i > 0 ? self.hits[i - 1] : null;
                    if (prev && prev.type != "spinner" && hit.type != "spinner" && hit.combo == prev.combo)
                        self.createFollowPoint(prev, hit);
                    if (self.hideFollowPoints && hit.followPoints)
                        hit.followPoints.visible = false;
                }
            };

            // Shader warm-up: the slider programs and the MAX blend state are
            // otherwise compiled on the first slider's first frame (a
            // visible hitch, worst on ANGLE/D3D11). A tiny, effectively
            // transparent slider is drawn while the loading screen is up.
            self.warmup = null;
            self.warmupFrames = 0;
            try {
                if (window.app && window.app.renderer) {
                    const wc = { curve: [{ x: 256, y: 192, t: 0 }, { x: 262, y: 192, t: 1 }] };
                    const dummy = new SliderMesh(wc, this.circleRadius, 0);
                    dummy.alpha = 0.002;
                    dummy.sync();
                    self.warmup = dummy;
                    self.gamefield.addChildAt(dummy, 0);
                }
            } catch (e) { console.warn("slider warm-up skipped", e); self.warmup = null; }
            // Upload the skin's textures and WebOsu's atlas while the map
            // loads, not at their first draw in play: a mipmapped upload of
            // a 1321 px spinner image or 50 skin images is a hitch at the
            // first circle, slider, spinner and judgement.
            try {
                const r = window.app && window.app.renderer;
                if (r && r.prepare) {
                    const sources = new Set();
                    const add = (t) => {
                        if (!t) return;
                        if (Array.isArray(t)) { t.forEach(add); return; }
                        if (t.source && t.source !== PIXI.Texture.EMPTY.source) sources.add(t.source);
                    };
                    const addAll = (o) => { if (o) Object.values(o).forEach(add); };
                    if (stableSkin) {
                        addAll(stableSkin.textures);
                        add(stableSkin.numbers);
                        addAll(stableSkin.judgements);
                        addAll(stableSkin.spinner);
                        addAll(stableSkin.scoreFont);
                        addAll(stableSkin.comboFont);
                        addAll(stableSkin.scorebar);
                        if (stableSkin.inputOverlay) { add(stableSkin.inputOverlay.background); add(stableSkin.inputOverlay.key); }
                        add(stableSkin.followpointFrames);
                        add(stableSkin.cursorTrail);
                    }
                    add(Skin["disc.png"]);
                    r.prepare.upload([...sources]).catch(function (e) { console.debug("textures not uploaded ahead (drawn when first shown then):", e); });
                }
            } catch (e) { console.warn("texture upload skipped", e); }
            this.dropWarmup = function () {
                if (!self.warmup) return;
                try { self.gamefield.removeChild(self.warmup); } catch (e) { console.debug("warm-up sprite not removed:", e); }
                try { self.warmup.destroy(); } catch (e) { console.debug("warm-up sprite not destroyed:", e); }
                self.warmup = null;
            };

            // the hitsounds, and those of a followed slider started ahead
            // (playsounds.js)
            installSounds(self);

            this.hitSuccess = function hitSuccess(hit, points, time) {
                this.scoreOverlay.hit(points, 300, time);
                if (points > 0) {
                    if (hit.type == "spinner")
                        self.playHitsound(hit, 0, hit.endTime); // hit happen at end of spinner
                    else {
                        self.playHitsound(hit, 0, hit.time);
                        self.errorMeter.hit(time - hit.time, time);
                        if (self.liveStats) self.liveStats.hitError(time - hit.time);
                    }
                    if (hit.type == "slider") {
                        // special rule: only missing slider end will not result in a miss
                        hit.judgements[hit.judgements.length - 1].defaultScore = 50;
                    }
                }
                hit.score = points;
                hit.clickTime = time;
                self.invokeJudgement(hit.judgements[0], points, time);
            };

            // hit object updating
            var current = 0;
            var waitinghitid = 0; // the first object that's not ended
            // after a seek (self.seekTo): the objects come again from k
            self.restartUpcoming = function (k) {
                current = k;
                waitinghitid = k;
            };
            this.updateUpcoming = function (time) {
                while (waitinghitid < self.hits.length && self.hits[waitinghitid].endTime < time)
                    waitinghitid++;
                function findindex(i) { // returning smallest j satisfying (self.gamefield.children[j].depth || 0)>=i
                    let l = 0, r = self.gamefield.children.length;
                    while (l + 1 < r) {
                        let m = Math.floor((l + r) / 2) - 1;
                        if ((self.gamefield.children[m].depth || 0) < i)
                            l = m + 1;
                        else
                            r = m + 1;
                    }
                    return l;
                }
                // Spawn hits shortly before they first become visible
                // (see spawnAt); Pixi objects are created on demand.
                while (current < self.hits.length && self.spawnAt[current] <= time + self.spawnMargin) {
                    self.ensurePopulated(current);
                    var hit = self.hits[current++];
                    for (let i = hit.judgements.length - 1; i >= 0; i--) {
                        self.gamefield.addChildAt(hit.judgements[i], findindex(hit.judgements[i].depth || 0.0001));
                    }
                    for (let i = hit.objects.length - 1; i >= 0; i--) {
                        self.gamefield.addChildAt(hit.objects[i], findindex(hit.objects[i].depth || 0.0001));
                    }
                    self.upcomingHits.push(hit);
                }
                for (var i = 0; i < self.upcomingHits.length; i++) {
                    var hit = self.upcomingHits[i];
                    var diff = hit.time - time;
                    var despawn = -this.objectDespawnTime;
                    if (hit.type === "slider") {
                        despawn -= hit.sliderTimeTotal;
                    }
                    if (hit.type === "spinner") {
                        despawn -= hit.endTime - hit.time;
                    }
                    if (diff < despawn) {
                        self.upcomingHits.splice(i, 1);
                        i--;
                        hit.objects.forEach(function (o) { self.gamefield.removeChild(o); o.destroy(); });
                        hit.judgements.forEach(function (o) { self.gamefield.removeChild(o); o.destroy(); });
                        hit.destroyed = true;
                    }
                }
            }

            // this should be called on a follow point connection every frame when it's valid
            this.updateFollowPoints = function (f, time) {
                if (f.stable) {
                    const fadeIn = f.hit.objectFadeInTime;
                    for (let i = 0; i < f.children.length; ++i) {
                        const o = f.children[i];
                        const fadeOutTime = f.t1 + o.fraction * f.dt;
                        const fadeInTime = fadeOutTime - f.preempt;
                        let relpos = clamp01((time - fadeInTime) / fadeIn);
                        relpos *= 2 - relpos; // ease out
                        o.x = f.x1 + (o.fraction - 0.1 * (1 - relpos)) * f.dx;
                        o.y = f.y1 + (o.fraction - 0.1 * (1 - relpos)) * f.dy;
                        o.scale.set(o.baseScale * (1.5 - 0.5 * relpos));
                        o.alpha = time < fadeOutTime ? clamp01((time - fadeInTime) / fadeIn) : 1 - clamp01((time - fadeOutTime) / fadeIn);
                        if (f.frames && o.alpha > 0) {
                            // each point's animation runs from its fade-in
                            const n = f.frames.length;
                            const k = Math.floor(((time - fadeInTime) % FOLLOW_FRAME_MS + FOLLOW_FRAME_MS) % FOLLOW_FRAME_MS / (FOLLOW_FRAME_MS / n));
                            if (k !== o.frame) {
                                o.frame = k;
                                o.texture = f.frames[k];
                            }
                        }
                    }
                    return;
                }
                for (let i = 0; i < f.children.length; ++i) {
                    let o = f.children[i];
                    let startx = f.x1 + (o.fraction - 0.1) * f.dx;
                    let starty = f.y1 + (o.fraction - 0.1) * f.dy;
                    let endx = f.x1 + o.fraction * f.dx;
                    let endy = f.y1 + o.fraction * f.dy;
                    let fadeOutTime = f.t1 + o.fraction * f.dt;
                    let fadeInTime = fadeOutTime - f.preempt;
                    let relpos = clamp01((time - fadeInTime) / f.hit.objectFadeInTime);
                    relpos *= 2 - relpos; // ease out
                    o.x = startx + (endx - startx) * relpos;
                    o.y = starty + (endy - starty) * relpos;
                    o.alpha = 0.5 * ((time < fadeOutTime) ? clamp01((time - fadeInTime) / f.hit.objectFadeInTime) : 1 - clamp01((time - fadeOutTime) / f.hit.objectFadeInTime));
                }
            }

            this.updateHitCircle = function (hit, time) {
                if (hit.followPoints && !hit.followPointsDone) {
                    // the last point has faded out objectFadeInTime after
                    // this hit's time: stop updating and drawing them
                    if (time > hit.time + hit.objectFadeInTime) {
                        hit.followPoints.renderable = false;
                        hit.followPointsDone = true;
                    } else {
                        this.updateFollowPoints(hit.followPoints, time);
                    }
                }
                let diff = hit.time - time; // milliseconds before time of circle
                // update approach circle
                let approachFullAppear = this.approachTime - this.approachFadeInTime; // duration of opaque approach circle when approaching
                if (diff <= this.approachTime && diff > 0) { // approaching
                    let scalemul = diff / this.approachTime * this.approachScale + 1;
                    hit.approach.scale.set(0.5 * this.hitSpriteScale * scalemul);
                } else {
                    hit.approach.scale.set(0.5 * this.hitSpriteScale);
                }
                // osu! fades an approach circle in to 0.9
                const approachMax = stableSkin ? 0.9 : 1;
                if (diff <= this.approachTime && diff > approachFullAppear) { // approach circle fading in
                    hit.approach.alpha = approachMax * (this.approachTime - diff) / this.approachFadeInTime;
                }
                else if (diff <= approachFullAppear && hit.score < 0) { // approach circle opaque, just shrinking
                    hit.approach.alpha = approachMax;
                }
                // calculate opacity of circle
                let noteFullAppear = this.approachTime - hit.objectFadeInTime; // duration of opaque hit circle when approaching

                function setcircleAlpha(alpha) {
                    hit.base.alpha = alpha;
                    hit.circle.alpha = alpha;
                    for (let i = 0; i < hit.numbers.length; ++i)
                        hit.numbers[i].alpha = alpha;
                    hit.glow.alpha = alpha * self.glowMaxOpacity;
                }
                if (diff <= this.approachTime && diff > noteFullAppear) { // fading in
                    let alpha = (this.approachTime - diff) / hit.objectFadeInTime;
                    setcircleAlpha(alpha);
                }
                else if (diff <= noteFullAppear) {
                    if (-diff > hit.objectFadeOutOffset) { // fading out
                        let timeAfter = -diff - hit.objectFadeOutOffset;
                        setcircleAlpha(clamp01(1 - timeAfter / hit.circleFadeOutTime));
                        hit.approach.alpha = clamp01(1 - timeAfter / 50);
                    }
                    else {
                        setcircleAlpha(1);
                    }
                }
                // flash out if clicked
                if (hit.score > 0 && hit.enableflash && !hit.flashDone) {
                    hit.burst.visible = true;
                    let timeAfter = time - hit.clickTime;
                    let t = timeAfter / this.glowFadeOutTime;
                    let newscale = 1 + 0.5 * t * (2 - t);
                    hit.burst.scale.set(newscale * hit.burst.initialscale);
                    hit.glow.scale.set(newscale * hit.glow.initialscale);
                    hit.burst.alpha = this.flashMaxOpacity * clamp01((timeAfter < this.flashFadeInTime) ? (timeAfter / this.flashFadeInTime) : (1 - (timeAfter - this.flashFadeInTime) / this.flashFadeOutTime));
                    hit.glow.alpha = clamp01(1 - timeAfter / this.glowFadeOutTime) * this.glowMaxOpacity;

                    if (hit.base.visible && stableSkin) {
                        // osu!: the number goes at once, the circle grows to 1.4x and fades
                        for (let i = 0; i < hit.numbers.length; ++i)
                            hit.numbers[i].visible = false;
                        hit.approach.visible = false;
                        const f = timeAfter / this.skinHitFadeTime;
                        if (f < 1) {
                            const grow = 1 + 0.4 * (1 - (1 - f) * (1 - f));
                            hit.base.scale.set(grow * hit.base.initialscale);
                            hit.circle.scale.set(grow * hit.circle.initialscale);
                            hit.base.alpha = hit.circle.alpha = 1 - f;
                        } else {
                            hit.base.visible = false;
                            hit.circle.visible = false;
                        }
                    } else if (hit.base.visible) {
                        if (timeAfter < this.flashFadeInTime) {
                            hit.base.scale.set(newscale * hit.base.initialscale);
                            hit.circle.scale.set(newscale * hit.circle.initialscale);
                            for (let i = 0; i < hit.numbers.length; ++i)
                                hit.numbers[i].scale.set(newscale * hit.numbers[i].initialscale);
                        }
                        else {
                            // hide circle
                            hit.base.visible = false;
                            hit.circle.visible = false;
                            for (let i = 0; i < hit.numbers.length; ++i)
                                hit.numbers[i].visible = false;
                            hit.approach.visible = false;
                        }
                    }
                    // burst and glow are fully faded once the glow is: stop
                    // drawing them (sliders keep running long after)
                    if (timeAfter >= this.glowFadeOutTime && !hit.base.visible) {
                        hit.burst.renderable = false;
                        hit.glow.renderable = false;
                        hit.flashDone = true;
                    }
                }
                this.updateJudgement(hit.judgements[0], time);
            }

            this.updateSlider = function (hit, time) {
                // just make use of the duplicate part
                this.updateHitCircle(hit, time);

                let noteFullAppear = this.approachTime - hit.objectFadeInTime; // duration of opaque hit circle when approaching

                hit.body.startt = 0.0;
                hit.body.endt = 1.0;

                // set opacity of slider body
                function setbodyAlpha(alpha) {
                    hit.body.alpha = alpha;
                    for (let i = 0; i < hit.ticks.length; ++i)
                        hit.ticks[i].alpha = alpha;
                }
                let diff = hit.time - time; // milliseconds before hit.time
                if (diff <= this.approachTime && diff > noteFullAppear) {
                    // Fade in (before hit)
                    setbodyAlpha((this.approachTime - diff) / hit.objectFadeInTime);
                    if (hit.reverse) hit.reverse.alpha = hit.body.alpha;
                    if (hit.reverse_b) hit.reverse_b.alpha = hit.body.alpha;
                } else if (diff <= noteFullAppear) {
                    if (-diff > hit.fadeOutOffset) {
                        let t = clamp01((-diff - hit.fadeOutOffset) / hit.fadeOutDuration);
                        setbodyAlpha(1 - t * (2 - t));
                    }
                    else {
                        setbodyAlpha(1);
                        if (hit.reverse) hit.reverse.alpha = 1;
                        if (hit.reverse_b) hit.reverse_b.alpha = 1;
                    }
                }
                if (this.game.snakein) {
                    if (diff > 0) {
                        let t = clamp01((time - (hit.time - this.approachTime)) / (this.approachTime / 3));
                        hit.body.endt = t;
                        if (hit.reverse) {
                            let p = hit.curve.pointAt(t);
                            hit.reverse.x = p.x;
                            hit.reverse.y = p.y;
                            let p2;
                            if (t < 0.5) {
                                let p2 = hit.curve.pointAt(t + 0.005);
                                hit.reverse.rotation = Math.atan2(p.y - p2.y, p.x - p2.x);
                            } else {
                                let p2 = hit.curve.pointAt(t - 0.005);
                                hit.reverse.rotation = Math.atan2(p2.y - p.y, p2.x - p.x);
                            }
                        }
                    }
                }

                // set position of slider ball & follow circle
                // approach circle & hit circle moves along fading

                function resizeFollow(hit, time, dir) {
                    if (!hit.followLasttime) hit.followLasttime = time;
                    if (!hit.followLinearSize) hit.followLinearSize = 1;
                    let dt = time - hit.followLasttime;
                    hit.followLinearSize = Math.max(1, Math.min(2, hit.followLinearSize + dt * dir));
                    hit.followSize = hit.followLinearSize; // easing can happen here
                    hit.followLasttime = time;
                }

                if (-diff >= 0 && -diff <= hit.fadeOutDuration + hit.sliderTimeTotal) { // after hit.time & before slider disappears
                    // t: position relative to slider duration
                    let t = -diff / hit.sliderTime;
                    hit.currentRepeat = Math.min(Math.ceil(t), hit.repeat);
                    // check for slider edge hit
                    let atEnd = false;
                    if (Math.floor(t) > hit.lastrep) {
                        hit.lastrep = Math.floor(t);
                        if (hit.lastrep > 0 && hit.lastrep <= hit.repeat)
                            atEnd = true;
                    }
                    // clamp t
                    t = repeatclamp(Math.min(t, hit.repeat));

                    // Update ball and follow circle position
                    let at = hit.curve.pointAt(t);

                    hit.follow.x = at.x;
                    hit.follow.y = at.y;
                    hit.ball.x = at.x;
                    hit.ball.y = at.y;

                    if (hit.base.visible && hit.score <= 0) {
                        // the hit circle at start of slider will move if not hit
                        hit.base.x = at.x;
                        hit.base.y = at.y;
                        hit.circle.x = at.x;
                        hit.circle.y = at.y;
                        for (let i = 0; i < hit.numbers.length; ++i) {
                            hit.numbers[i].x = at.x;
                            hit.numbers[i].y = at.y;
                        }
                        hit.glow.x = at.x;
                        hit.glow.y = at.y;
                        hit.burst.x = at.x;
                        hit.burst.y = at.y;
                        hit.approach.x = at.x;
                        hit.approach.y = at.y;
                    }

                    let followPixelSize = hit.followSize * this.circleRadius;
                    let isfollowing = false;
                    const fingers = game.touchPoints ? game.touchPoints() : null;
                    if (fingers && fingers.length) {
                        // touch play: any finger in the follow circle, all
                        // alike, as osu!droid (playerActions.js lists them)
                        for (let i = 0; i < fingers.length && !isfollowing; ++i) {
                            const fx = fingers[i].x - at.x, fy = fingers[i].y - at.y;
                            isfollowing = fx * fx + fy * fy <= followPixelSize * followPixelSize;
                        }
                    } else {
                        let dx = game.mouseX - at.x;
                        let dy = game.mouseY - at.y;
                        isfollowing = dx * dx + dy * dy <= followPixelSize * followPixelSize;
                        let predict = game.mouse(this.realtime);
                        let dx1 = predict.x - at.x;
                        let dy1 = predict.y - at.y;
                        isfollowing = isfollowing || dx1 * dx1 + dy1 * dy1 <= (followPixelSize + predict.r) * (followPixelSize + predict.r);
                    }
                    let activated = this.game.down && isfollowing || hit.followSize > 1.01;


                    // sounds due in the next frames start now, on the music;
                    // letting go calls off those not started yet
                    if (activated) self.scheduleSliderSounds(hit, time);
                    else if (typeof actx !== "undefined" && actx) self.timedSounds.cancelAhead(hit, actx.currentTime);

                    // slider tick judgement (every tick due: a long frame
                    // may have passed more than one)
                    while (hit.nexttick < hit.ticks.length && time >= hit.ticks[hit.nexttick].time) {
                        if (activated) {
                            hit.ticks[hit.nexttick].result = true;
                            if (!self.timedSounds.take(hit, "t" + hit.nexttick))
                                self.playTicksound(hit, hit.ticks[hit.nexttick].time);
                            // special rule: only missing slider end will not result in a miss
                            hit.judgements[hit.judgements.length - 1].defaultScore = 50;
                        }
                        else self.timedSounds.cancel(hit, "t" + hit.nexttick);
                        self.scoreOverlay.hit(activated ? 10 : 0, 10, time, true);
                        hit.nexttick++;
                    }

                    // slider edge judgement
                    // Note: being tolerant if follow circle hasn't shrinked to minimum
                    if (atEnd && activated) {
                        self.invokeJudgement(hit.judgements[hit.lastrep], 300, time);
                        self.scoreOverlay.hit(300, 300, time);
                        if (!self.timedSounds.take(hit, "e" + hit.lastrep))
                            self.playHitsound(hit, hit.lastrep, hit.time + hit.lastrep * hit.sliderTime);
                    } else if (atEnd) {
                        self.timedSounds.cancel(hit, "e" + hit.lastrep);
                    }

                    // sliderball & follow circle Animation
                    if (-diff >= 0 && -diff <= hit.sliderTimeTotal) {
                        // slider ball immediately emerges
                        hit.ball.visible = true;
                        hit.ball.alpha = 1;
                        // follow circie immediately emerges and gradually enlarges
                        hit.follow.visible = true;
                        if (this.game.down && isfollowing)
                            resizeFollow(hit, time, 1 / this.followZoomInTime); // expand 
                        else
                            resizeFollow(hit, time, -1 / this.followZoomInTime); // shrink
                        let followscale = hit.followSize * 0.45 * this.hitSpriteScale;
                        hit.follow.scale.x = hit.follow.scale.y = followscale;
                        hit.follow.alpha = hit.followSize - 1;
                    }
                    let timeAfter = -diff - hit.sliderTimeTotal;
                    if (timeAfter > 0) {
                        self.timedSounds.forget(hit);
                        resizeFollow(hit, time, -1 / this.followZoomInTime); // shrink
                        let followscale = hit.followSize * 0.45 * this.hitSpriteScale;
                        hit.follow.scale.x = hit.follow.scale.y = followscale;
                        hit.follow.alpha = hit.followSize - 1;
                        hit.ball.alpha = this.fadeOutEasing(timeAfter / this.ballFadeOutTime);
                        let ballscale = (1 + 0.15 * timeAfter / this.ballFadeOutTime) * 0.5 * this.hitSpriteScale;
                        hit.ball.scale.x = hit.ball.scale.y = ballscale;
                    }

                    // reverse arrow
                    if (hit.repeat > 1) {
                        let finalrepfromA = hit.repeat - hit.repeat % 2; // even
                        let finalrepfromB = hit.repeat - 1 + hit.repeat % 2; // odd
                        hit.reverse.visible = (hit.currentRepeat < finalrepfromA);
                        if (hit.reverse_b)
                            hit.reverse_b.visible = (hit.currentRepeat < finalrepfromB);
                        // TODO reverse arrow fade out animation
                    }

                    // update snaking out portion
                    if (this.game.snakeout) {
                        if (hit.currentRepeat == hit.repeat) {
                            if (hit.repeat % 2 == 1) {
                                hit.body.startt = t;
                                hit.body.endt = 1.0;
                            }
                            else {
                                hit.body.startt = 0.0;
                                hit.body.endt = t;
                            }
                        }
                    }
                }

                // calculate ticks fade in/out
                for (let i = 0; i < hit.ticks.length; ++i) {
                    if (time < hit.ticks[i].appeartime) { // fade in
                        let dt = hit.ticks[i].appeartime - time;
                        hit.ticks[i].alpha *= clamp01(1 - dt / 500);
                        hit.ticks[i].scale.set(0.5 * this.hitSpriteScale * (0.5 + 0.5 * clamp01((1 - dt / 500) * (1 + dt / 500))));
                    }
                    else {
                        hit.ticks[i].scale.set(0.5 * this.hitSpriteScale);
                    }
                    if (time >= hit.ticks[i].time) {
                        let dt = time - hit.ticks[i].time;
                        if (hit.ticks[i].result) { // hit
                            hit.ticks[i].alpha *= clamp01(-Math.pow(dt / 150 - 1, 5));
                            hit.ticks[i].scale.set(0.5 * this.hitSpriteScale * (1 + 0.5 * (dt / 150) * (2 - dt / 150)));
                        }
                        else { // missed
                            hit.ticks[i].alpha *= clamp01(1 - dt / 150);
                            hit.ticks[i].tint = colorLerp(0xffffff, 0xff0000, clamp01(dt / 75));
                        }
                    }
                }

                // display hit score
                for (let i = 0; i < hit.judgements.length; ++i)
                    this.updateJudgement(hit.judgements[i], time);
                // push body/cap uniforms for this frame (v8: meshes render
                // through the pipe; no manual GL here)
                if (hit.body && typeof hit.body.sync === "function") {
                    try { hit.body.sync(); } catch (e) { console.error("slider sync failed", e); }
                }
            }

            // A spinner turned by fingers: each finger's angle since the last
            // frame, and the largest turn counts (two fingers on it do not
            // spin it twice as fast, a finger resting elsewhere does not
            // hold it back). A finger landing starts from where it is.
            this.spinWithFingers = function (hit, fingers) {
                const last = hit.fingerAngles || (hit.fingerAngles = new Map());
                let turn = 0;
                for (const id of last.keys()) {
                    if (!fingers.some(function (f) { return f.id === id; })) last.delete(id);
                }
                for (let i = 0; i < fingers.length; ++i) {
                    const f = fingers[i];
                    const angle = Math.atan2(f.y - hit.y, f.x - hit.x);
                    if (last.has(f.id)) {
                        let delta = angle - last.get(f.id);
                        if (delta > Math.PI) delta -= Math.PI * 2;
                        if (delta < -Math.PI) delta += Math.PI * 2;
                        if (Math.abs(delta) > Math.abs(turn)) turn = delta;
                    }
                    last.set(f.id, angle);
                }
                hit.clicked = false; // the mouse starts afresh after
                hit.rotation += turn;
                hit.rotationProgress += Math.abs(turn);
            };

            this.updateSpinner = function (hit, time) {
                // Never accumulate spinner progress while paused or ended.
                // (Fixes pause-menu spinner exploit: time is frozen while
                // paused, but mouse deltas would otherwise keep filling.)
                if (self.game.paused || self.ended) return;
                // update rotation
                if (time >= hit.time && time <= hit.endTime) {
                    // touch play: every finger turns it, the one turning
                    // most counts (playerActions.js lists the fingers)
                    const fingers = this.game.down && this.game.touchPoints ? this.game.touchPoints() : null;
                    if (fingers && fingers.length) {
                        this.spinWithFingers(hit, fingers);
                    }
                    else if (this.game.down) {
                        hit.fingerAngles = null;
                        let Xr = this.game.mouseX - hit.x;
                        let Yr = this.game.mouseY - hit.y;
                        let mouseAngle = Math.atan2(Yr, Xr);
                        if (!hit.clicked) {
                            hit.clicked = true;
                        }
                        else {
                            let delta = mouseAngle - hit.lastAngle;
                            if (delta > Math.PI) delta -= Math.PI * 2;
                            if (delta < -Math.PI) delta += Math.PI * 2;
                            hit.rotation += delta;
                            hit.rotationProgress += Math.abs(delta);
                        }
                        hit.lastAngle = mouseAngle;
                    }
                    else {
                        hit.clicked = false;
                        hit.fingerAngles = null;
                    }
                }

                // spins per minute in real time: the turn times the rate
                // against the map's clock
                if (time >= hit.time && time <= hit.endTime) hit.spm.set(hit.rotationProgress * self.playbackRate, time);
                self.updateSpinnerSound(hit, time);
                if (hit.stable) {
                    hit.stable.update(time, hit.time, hit.endTime, hit.rotation, hit.rotationProgress / hit.rotationRequired, self.spinnerFadeOutTime, hit.spm.result);
                    this.judgeSpinner(hit, time);
                    return;
                }
                // calculate opacity of spinner
                let alpha = 0;
                if (time >= hit.time - self.spinnerZoomInTime - self.spinnerAppearTime) {
                    if (time <= hit.endTime)
                        alpha = 1;
                    else
                        alpha = clamp01(1 - (time - hit.endTime) / self.spinnerFadeOutTime);
                }
                hit.top.alpha = alpha;
                hit.progress.alpha = alpha;
                hit.base.alpha = alpha;
                hit.rpmText.alpha = alpha;
                const rpm = Math.max(0, Math.trunc(hit.spm.result)) + " RPM";
                if (hit.rpmText.text !== rpm) hit.rpmText.text = rpm;

                // calculate scales of components
                if (time < hit.endTime) {
                    // top zoom in first
                    hit.top.scale.set(0.3 * clamp01((time - (hit.time - self.spinnerZoomInTime - self.spinnerAppearTime)) / self.spinnerZoomInTime));
                    hit.base.scale.set(0.6 * clamp01((time - (hit.time - self.spinnerZoomInTime)) / self.spinnerZoomInTime));
                }
                if (time < hit.time) {
                    let t = (hit.time - time) / (self.spinnerZoomInTime + self.spinnerAppearTime);
                    if (t <= 1)
                        hit.top.rotation = -t * t * 10;
                }
                let progress = hit.rotationProgress / hit.rotationRequired;
                if (time > hit.time) {
                    hit.base.rotation = hit.rotation / 2;
                    hit.top.rotation = hit.rotation / 2;
                    hit.progress.scale.set(0.6 * (0.13 + 0.87 * clamp01(progress)));
                }
                else {
                    hit.progress.scale.set(0);
                }

                this.judgeSpinner(hit, time);
            }

            // a spinner's result once it is over, by how much it was spun
            this.judgeSpinner = function (hit, time) {
                if (time >= hit.endTime && hit.score < 0) {
                    const progress = hit.rotationProgress / hit.rotationRequired;
                    let points = 0;
                    if (progress >= 1) points = 300; else
                        if (progress >= 0.9) points = 100; else
                            if (progress >= 0.75) points = 50;
                    this.hitSuccess(hit, points, hit.endTime);
                }
                this.updateJudgement(hit.judgements[0], time);
            }

            // True once nothing of the hit (except its judgement texts) can
            // become visible again and all of its gameplay logic has run.
            // Such hits linger ~1.5 s until despawn; they are no longer
            // updated or drawn (renderable = false), only their judgements
            // keep animating / resolving.
            this.isVisuallyDone = function (hit, time) {
                if (hit.type == "spinner")
                    return hit.score >= 0 && time > hit.endTime + self.spinnerFadeOutTime;
                // head circle: click window over (with slack for clicks
                // timestamped up to 250 ms before they are handled) and
                // faded out; flash and follow points finished
                if (time <= hit.time + self.MehTime + 250) return false;
                if (time <= hit.time + hit.objectFadeOutOffset + Math.max(hit.circleFadeOutTime, 50)) return false;
                if (hit.score > 0 && hit.enableflash && !hit.flashDone) return false;
                if (hit.followPoints && hit.followPoints.visible && !hit.followPointsDone) return false;
                if (hit.type == "slider") {
                    // every edge and tick has been judged...
                    if (hit.lastrep < hit.repeat || hit.nexttick < hit.ticks.length) return false;
                    // ...the body has faded out, ball/follow circle/ticks too
                    if (time <= hit.time + hit.fadeOutOffset + hit.fadeOutDuration) return false;
                    if (time <= hit.time + hit.sliderTimeTotal + Math.max(self.ballFadeOutTime, self.followZoomInTime, 150)) return false;
                }
                return true;
            };

            this.updateHitObjects = function (time) {
                self.updateUpcoming(time);
                for (var i = self.upcomingHits.length - 1; i >= 0; i--) {
                    var hit = self.upcomingHits[i];
                    if (hit.culled) {
                        for (let j = 0; j < hit.judgements.length; ++j)
                            self.updateJudgement(hit.judgements[j], time);
                        continue;
                    }
                    if (self.isVisuallyDone(hit, time)) {
                        hit.culled = true;
                        for (let j = 0; j < hit.objects.length; ++j)
                            hit.objects[j].renderable = false;
                        // its coverage texture goes back to the pool now
                        // rather than at despawn, 1.5 s later
                        if (hit.body && typeof hit.body.releaseTexture === "function")
                            hit.body.releaseTexture();
                        for (let j = 0; j < hit.judgements.length; ++j)
                            self.updateJudgement(hit.judgements[j], time);
                        continue;
                    }
                    switch (hit.type) {
                        case "circle":
                            self.updateHitCircle(hit, time);
                            break;
                        case "slider":
                            self.updateSlider(hit, time);
                            break;
                        case "spinner":
                            self.updateSpinner(hit, time);
                            break;
                    }
                }
            }

            this.render = function (timestamp) {
                this.realtime = new Date().getTime();
                // the warm-up slider has been drawn by now: drop it
                if (self.warmup && ++self.warmupFrames > 3) self.dropWarmup();
                if (window.lastPlaybackRenderTime) {
                    window.currentFrameInterval = this.realtime - window.lastPlaybackRenderTime;
                }
                window.lastPlaybackRenderTime = this.realtime;
                if (self.updateQuickRetry()) return;
                // seeking before the frame reads the clock
                if (self.seekDragging) self.scrubStep();

                var time;
                if (this.audioReady) {
                    time = osu.audio.getPosition() * 1000 + self.offset;
                }
                if (typeof time !== 'undefined') {
                    // While paused, freeze gameplay state (don't advance
                    // spinners/sliders/judgements on a frozen clock).
                    if (!self.game.paused) {
                        let nextapproachtime = (waitinghitid < this.hits.length && this.hits[waitinghitid].time - (this.hits[waitinghitid].approachTime || this.approachTime) > time) ? this.hits[waitinghitid].time - (this.hits[waitinghitid].approachTime || this.approachTime) : -1;
                        this.breakOverlay.countdown(nextapproachtime, time);
                        self.updateSections(time);
                        this.updateBackground(time);
                        this.updateHitObjects(time);
                        if (this.stableHud) this.stableHud.update(time);
                        else this.scoreOverlay.update(time);
                        this.game.updatePlayerActions(time);
                        if (!this.stableHud) this.progressOverlay.update(time);
                        this.errorMeter.update(time);
                        this.breakSignals.update(time);
                        // the break countdown gives way to section-pass or -fail
                        if (this.breakSignals.cover > 0 && this.breakOverlay.visible) this.breakOverlay.alpha *= 1 - this.breakSignals.cover;
                        self.updateKeyCounter();
                        // the statistics judge the objects for live pp; without them it's done here
                        if (this.statsOverlay) this.statsOverlay.update(time, this.scoreOverlay.maxcombo);
                        else if (this.liveStats) this.liveStats.advance(this.scoreOverlay.maxcombo);
                        if (this.ppCounter) this.ppCounter.update(time, this.liveStats, this.scoreOverlay);
                        self.syncVideoBG(false);
                    }
                    // the skip button while the first object is far away
                    self.skipShown = !!(self.audioReady && !self.game.paused && !self.ended &&
                        self.hits.length && (self.hits[0].time - time > 4000));
                    self.skipLeft = self.skipShown ? self.hits[0].time - 4000 - time : 0;
                }
                else {
                    this.updateBackground(-100000);
                }
                if (this.skipOverlay) {
                    var cursor = self.cursorOnScreen();
                    this.skipOverlay.update(timestamp, self.skipShown, self.overSkip(cursor.x, cursor.y), self.skipLeft || 0);
                }
                if (this.volumeMenu.visible) {
                    var vp = self.volumePointer();
                    var overVolume = this.volumeMenu.meterAt(vp.x, vp.y);
                    if (overVolume) self.volume.select(overVolume);
                    this.volumeMenu.update(timestamp, self.volume, !!overVolume);
                } else {
                    this.volumeMenu.update(timestamp, self.volume, false);
                }
                this.noticeOverlay.update(timestamp);
                var scrubAt = self.seekKey && typeof time === "number" && self.canSeek() ? self.cursorOnScreen() : null;
                this.scrubOverlay.update(!!scrubAt, scrubAt ? scrubAt.y : 0, time, self.hits[0].time, self.playableEnd, self.breaks);
                this.loadingMenu.update(timestamp);

                if (time > this.endTime) {
                    // game ends
                    if (!this.ended) {
                        this.ended = true;
                        this.pause = function () { };
                        if (self.touchPauseButton) self.touchPauseButton.setAttribute("hidden", "");
                        if (self.mouseLock) self.mouseLock.wanted = false; // results take real clicks
                        try { if (self.osu.audio && self.osu.audio.finish) self.osu.audio.finish(); } catch (e) { console.debug("song not finished:", e); }
                        this.scoreOverlay.visible = false;
                        if (this.stableHud) this.stableHud.visible = false;
                        // seeked into the middle, it isn't kept (as McOsu)
                        this.scoreOverlay.showSummary(this.track.metadata, this.errorMeter.record, this.retry, this.quit, this.finalStats(), self.seekFrom > 0);
                    }
                    self.undimBackground();
                }
            }

            // The play's pp and star rating, for the results and History
            // (the live numbers when they were shown, else worked out now
            // that the play is over); null when they cannot be had.
            this.finalStats = function () {
                try {
                    if (!self.ppSource || !self.ppSource.full) return null;
                    const live = self.liveStats || new LiveStats(self.liveStatsOpts);
                    live.advance(self.scoreOverlay.maxcombo);
                    return { pp: live.pp, stars: live.totalStars, ssPP: live.ssPP };
                } catch (e) {
                    console.warn("pp for the results unavailable:", e);
                    return null;
                }
            };

            this.destroy = function () {
                // clean up
                if (self.destroyed) return; // quitGame makes sure of it too
                self.destroyed = true; // for loads still on their way
                try { self.timedSounds.cancelAll(); } catch (e) { console.debug("scheduled sounds not cancelled:", e); }
                stopLoop("pause-loop");
                if (self.stopSpinnerSound) self.stopSpinnerSound();
                // Fully stop gameplay audio so a retry/quit without reload
                // can't leave a leaked source playing (the old "open a new
                // tab to fix desync/echo" workaround).
                try {
                    if (self.osu && self.osu.audio) {
                        if (typeof self.osu.audio.stop === "function") self.osu.audio.stop();
                        else if (typeof self.osu.audio.pause === "function") self.osu.audio.pause();
                    }
                } catch (e) { console.debug("song not stopped:", e); }
                self.dropWarmup();
                self.hits.forEach(function (hit) {
                    if (!hit.destroyed && hit.objects) { // unspawned hits own no Pixi objects
                        hit.objects.forEach(function (o) { self.gamefield.removeChild(o); o.destroy(); });
                        hit.judgements.forEach(function (o) { self.gamefield.removeChild(o); o.destroy(); });
                        hit.destroyed = true;
                    }
                });
                let opt = { children: true, texture: false }
                self.destroyHud(opt);
                self.gamefield.destroy(opt);
                self.destroyBackground();
                // clean up event listeners
                window.onresize = null;
                window.removeEventListener("mousemove", skipPointerMove, true);
                window.removeEventListener("mousedown", skipMouseDown, true);
                window.removeEventListener("mousedown", seekMouseDown, true);
                window.removeEventListener("mouseup", seekMouseUp, true);
                window.removeEventListener("touchstart", skipTouchStart, true);
                window.removeEventListener("touchend", skipTouchEnd, true);
                window.removeEventListener("touchcancel", skipTouchEnd, true);
                window.removeEventListener("blur", blurCallback);
                window.removeEventListener('wheel', wheelCallback);
                if (volumeSaveTimer) saveVolume();
                window.removeEventListener('keydown', pauseKeyCallback);
                window.removeEventListener('keyup', resumeKeyCallback);
                self.game.cleanupPlayerActions();
                self.render = function () { };
            };

            this.start = function () {
                self.started = true;
                if (self.osu.audio.setLocalOffset) self.osu.audio.setLocalOffset(self.localOffset);
                if (self.localOffset) self.noticeOverlay.show("Using local offset " + offsetText(self.localOffset));
                self.osu.audio.gain.gain.value = self.game.musicVolume * self.game.masterVolume;
                self.osu.audio.playbackRate = self.playbackRate;
                self.osu.audio.preservePitch = self.mods.preservePitch;
                const leadin = self.backgroundFadeTime + self.wait;
                self.osu.audio.play(leadin);
                self.startVideoAfter(leadin);
            };

            // A retry is a new Playback on the same map (its decoded audio
            // and objects come along in self.osu): nothing of this play
            // carries into the next. this.onretry(next) tells whoever kept
            // this one (launchgame.js) to keep the new one.
            this.retry = function () {
                if (!self.game.paused) {
                    self.osu.audio.pause();
                    self.game.paused = true;
                }
                self.osu.retryCount = (self.osu.retryCount || 0) + 1;
                self.destroy();
                var next = new Playback(self.game, self.osu, self.track);
                next.onload = self.onload;
                next.onretry = self.onretry;
                if (self.game.scene === self) self.game.scene = next;
                next.loadingMenu.hide();
                next.audioReady = true;
                next.start();
                if (typeof self.onretry === "function") self.onretry(next);
                return next;
            }

            this.quit = function () {
                if (!self.game.paused) {
                    self.osu.audio.pause();
                    self.game.paused = true;
                }
                self.destroy();
                try { if (self.osu.audio && self.osu.audio.dispose) self.osu.audio.dispose(); } catch (e) { console.debug("song not disposed:", e); }
                if (window.quitGame)
                    window.quitGame();
            }
        }

    export default Playback;
