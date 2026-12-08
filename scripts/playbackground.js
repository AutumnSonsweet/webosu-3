// The picture or video under a play: the map's background image (or the
// default one), dimmed during the play and blurred if the settings say so,
// or its background video, kept in step with the song. Part of Playback,
// set up on it: installBackground(playback) adds the methods below, and
// the state stays on the playback (background, backgroundRT,
// ownBackground, bgVideo, _videoTimer), where the game and its tests read
// it. Reads playback.game, .track, .osu, .playbackRate, .wait,
// .backgroundFadeTime, .audioReady, .ended, .destroyed.
import * as PIXI from './lib/pixi.mjs';
import { DEFAULT_BACKGROUND } from './skin.js';

/** rgb1 to rgb2 (0xRRGGBB) by t (0..1) */
function colorLerp(rgb1, rgb2, t) {
    let r = (1 - t) * ((rgb1 >> 16) / 255) + t * ((rgb2 >> 16) / 255);
    let g = (1 - t) * (((rgb1 >> 8) & 255) / 255) + t * (((rgb2 >> 8) & 255) / 255);
    let b = (1 - t) * ((rgb1 & 255) / 255) + t * ((rgb2 & 255) / 255);
    return Math.round(r * 255) << 16 | Math.round(g * 255) << 8 | Math.round(b * 255);
}

export function installBackground(self) {
    self.background = null;
    self.backgroundRT = null; // baked blurred background, if any
    self.bgVideo = null;
    self._videoTimer = null;

    // the map's background texture and its bitmap (loadOwnBackground)
    self.ownBackground = null;
    self.freeOwnBackground = function () {
        const own = self.ownBackground;
        self.ownBackground = null;
        if (!own) return;
        try { own.texture.destroy(true); } catch (e) { console.debug("background texture not destroyed:", e); }
        try { own.bitmap.close(); } catch (e) { console.debug("background bitmap not closed:", e); }
    };
    self.createBackground = function () {

        // Load background if possible (v8: one async path; the
        // promise resolves once the texture is ready to build)
        function loadBackground(uri) {
            PIXI.Assets.load(uri)
                .then(texture => buildBackground(texture))
                .catch(err => {
                    console.error("Error loading background:", err);
                    if (uri !== DEFAULT_BACKGROUND) {
                        loadBackground(DEFAULT_BACKGROUND); // fallback
                    }
                });
        }

        // Render the cover-scaled, blurred background once at the
        // current viewport size (same geometry and filter as the
        // live version, onto a transparent target so the result
        // composites identically). Returns null if unavailable.
        function bakeBlurredBackground(texture, strength) {
            let holder = null;
            try {
                const renderer = window.app && window.app.renderer;
                if (!renderer || typeof renderer.render !== "function") return null;
                const w = Math.max(1, Math.round(window.innerWidth));
                const h = Math.max(1, Math.round(window.innerHeight));
                const src = new PIXI.Sprite(texture);
                src.anchor.set(0.5);
                src.x = w / 2;
                src.y = h / 2;
                src.scale.set(Math.max(w / texture.width, h / texture.height));
                src.filters = [new PIXI.BlurFilter({ strength: strength })];
                holder = new PIXI.Container();
                holder.addChild(src);
                const rt = PIXI.RenderTexture.create({ width: w, height: h, resolution: renderer.resolution || 1 });
                renderer.render({ container: holder, target: rt, clear: true, clearColor: [0, 0, 0, 0] });
                return rt;
            } catch (e) {
                console.warn("background blur bake failed; using the live filter", e);
                return null;
            } finally {
                try { if (holder) holder.destroy({ children: true }); } catch (e) { console.debug("background holder not destroyed:", e); }
            }
        }

        function buildBackground(texture) {
            if (!texture || !(texture.width > 0) || !(texture.height > 0)) {
                console.error("Error: Loaded texture is invalid", texture);
                return;
            }
            // A video layer may have become active while this
            // texture was loading: it owns the background then.
            if (self.bgVideo) return;
            // Create the background sprite directly from the texture.
            let sprite = new PIXI.Sprite(texture);
            // Optionally apply blur if enabled. The blurred image
            // never changes, so it is rendered once into a texture
            // instead of running the multi-pass full-screen blur
            // filter every frame (the live filter stays as the
            // fallback).
            if (self.game.backgroundBlurRate > 0.0001) {
                const strength = self.game.backgroundBlurRate * 100;
                const baked = bakeBlurredBackground(texture, strength);
                if (baked) {
                    sprite.destroy();
                    sprite = new PIXI.Sprite(baked);
                    self.backgroundRT = baked;
                    self.freeOwnBackground();
                } else {
                    sprite.filters = [new PIXI.BlurFilter({ strength: strength })];
                }
            }
            self.background = sprite;
            self.background.anchor.set(0.5);
            self.background.x = window.innerWidth / 2;
            self.background.y = window.innerHeight / 2;
            // Scale the background to cover the viewport.
            self.background.scale.set(
                Math.max(window.innerWidth / texture.width, window.innerHeight / texture.height)
            );
            self.game.stage.addChildAt(self.background, 0);
        }
        // The map's own image, decoded off the main thread into a
        // texture this play owns and frees (destroy). It went through
        // a data URL into PIXI.Assets before, which cached each map's
        // texture under its multi-hundred-KB URL until the page
        // reloaded: one decoded background kept per map played.
        function loadOwnBackground(blob) {
            if (typeof createImageBitmap !== "function") {
                const reader = new FileReader();
                reader.onload = function (e) { loadBackground(e.target.result); };
                reader.readAsDataURL(blob);
                return;
            }
            createImageBitmap(blob).then(function (bitmap) {
                if (self.destroyed) { bitmap.close(); return; }
                const texture = new PIXI.Texture({ source: new PIXI.ImageSource({ resource: bitmap }) });
                self.ownBackground = { texture: texture, bitmap: bitmap };
                buildBackground(texture);
            }, function (err) {
                console.error("Error decoding background:", err);
                if (!self.destroyed) loadBackground(DEFAULT_BACKGROUND);
            });
        }
        if (self.track.events.length != 0) {
            var file = self.track.events[0][2];
            if (self.track.events[0][0] === "Video") {
                file = self.track.events[1][2];
            }
            file = file.substr(1, file.length - 2);
            var entry = self.osu.zip.getChildByName(file);
            if (entry) {
                entry.getBlob("image/jpeg", loadOwnBackground);
            } else {
                loadBackground(DEFAULT_BACKGROUND);
            }
        } else {
            loadBackground(DEFAULT_BACKGROUND);
        }
    };

    // Optional background video (off by default; needs a download
    // that includes the video file). Synced to the audio clock.
    // Containers browsers cannot play (most old maps ship .avi)
    // are skipped with an explanation instead of a black box.
    self.setupVideoBG = function () {
        self.bgVideo = null;
        self._videoTimer = null;
        if (!self.game.backgroundVideo) return;
        if (!self.track.video || !self.track.video.filename) return;
        if (!self.osu || typeof self.osu.getVideoFile !== "function") return;
        const ext = (function () {
            const n = String(self.track.video.filename).toLowerCase();
            const i = n.lastIndexOf(".");
            return i === -1 ? "" : n.substr(i);
        })();
        const PLAYABLE = [".mp4", ".m4v", ".mov", ".webm", ".ogv", ".ogg"];
        if (PLAYABLE.indexOf(ext) === -1) {
            console.info("background video skipped: " + ext + " is not browser-playable");
            if (typeof showErrorToast === "function") {
                showErrorToast("This map's video (" + ext + ") can't play in browsers. Only mp4/webm/ogv/mov work.");
            }
            return;
        }
        const my = self;
        try {
            self.osu.getVideoFile(self.track, function (blob) {
                if (!blob) {
                    // enabled but the osz has no video: it was
                    // downloaded stripped (default) or from a mirror
                    // without video. Tell the user how to fix it.
                    console.info("background video missing from download");
                    if (typeof showErrorToast === "function") {
                        showErrorToast("Background video is on, but this download has no video file. Re-pick the map with Background videos enabled (needs the Mino/NeriNyan mirror).");
                    }
                    return;
                }
                if (my.ended) return; // game already over/quitted
                // Render as a Pixi texture, not a DOM overlay: the
                // canvas clears opaque every frame, so a DOM video
                // underneath can never be seen reliably.
                try {
                    const url = URL.createObjectURL(blob);
                    const el = document.createElement("video");
                    el.muted = true;
                    el.playsInline = true;
                    el.playbackRate = self.playbackRate;
                    el.preload = "auto";
                    el.src = url;
                    const cleanup = function () {
                        try { el.pause(); } catch (e) { console.debug("video not paused:", e); }
                        try { URL.revokeObjectURL(url); } catch (e) { console.debug("video URL not revoked:", e); }
                    };
                    el.addEventListener("error", function () {
                        console.error("background video element error");
                        if (typeof showErrorToast === "function") {
                            showErrorToast("Background video failed to play (unsupported codec?).");
                        }
                        cleanup();
                    });
                    const build = function () {
                        if (my.ended) { cleanup(); return; }
                        try {
                            const tex = PIXI.Texture.from(el);
                            const sprite = new PIXI.Sprite(tex);
                            sprite.anchor.set(0.5);
                            sprite.x = window.innerWidth / 2;
                            sprite.y = window.innerHeight / 2;
                            const sw = tex.width || window.innerWidth;
                            const sh = tex.height || window.innerHeight;
                            sprite.scale.set(Math.max(window.innerWidth / sw, window.innerHeight / sh));
                            // swap the cover for the video (whichever
                            // finished loading first wins; the other
                            // path sees bgVideo and stands down)
                            if (my.background) {
                                try { my.game.stage.removeChild(my.background); } catch (e) { console.debug("background not removed:", e); }
                                try { my.background.destroy(); } catch (e) { console.debug("background not destroyed:", e); }
                            }
                            my.background = sprite;
                            my.game.stage.addChildAt(my.background, 0);
                            my.bgVideo = {
                                el: el,
                                url: url,
                                // Audio position and video currentTime
                                // both use the unscaled song timeline.
                                offset: self.track.video.offset || 0,
                            };
                            my.syncVideoBG(true);
                        } catch (e) {
                            console.error("video setup failed", e);
                            cleanup();
                        }
                    };
                    try {
                        const pr = el.play();
                        if (pr && pr.catch) pr.catch(function (e) { console.debug("video not started (autoplay policy?):", e); });
                    } catch (e) { console.debug("video not started:", e); }
                    if (el.readyState >= 2) {
                        build();
                    } else {
                        el.addEventListener("canplay", function h() {
                            try { el.removeEventListener("canplay", h); } catch (e) { console.debug("video canplay listener not removed:", e); }
                            build();
                        });
                    }
                } catch (e) { console.error("video setup failed", e); }
            });
        } catch (e) { console.error("video setup failed", e); }
    };
    // currentTime target (seconds) for the audio position, or null
    // while the video section hasn't started yet.
    self.videoTimeFor = function (audioMs) {
        if (!self.bgVideo) return null;
        const want = (audioMs - self.bgVideo.offset) / 1000;
        return want < 0 ? null : want;
    };
    self.syncVideoBG = function (force) {
        const v = self.bgVideo;
        if (!v || !v.el) return;
        if (!self.audioReady || self.game.paused || self.ended) return;
        let want = null;
        try { want = self.videoTimeFor(self.osu.audio.getPosition() * 1000); }
        catch (e) { return; }
        try {
            if (want === null) {
                if (!v.el.paused) v.el.pause();
                return;
            }
            if (v.el.paused || force) {
                try { v.el.currentTime = want; }
                catch (e) { if (!v.seekFailed) { v.seekFailed = true; console.debug("video not moved to the song's time:", e); } }
                const pr = v.el.play();
                if (pr && pr.catch) pr.catch(function (e) {
                    if (!v.playFailed) { v.playFailed = true; console.debug("video not playing (autoplay policy?):", e); }
                });
            } else if (Math.abs(v.el.currentTime - want) > 0.08) {
                try { v.el.currentTime = want; }
                catch (e) { if (!v.seekFailed) { v.seekFailed = true; console.debug("video not moved to the song's time:", e); } }
            }
        } catch (e) { if (!v.syncFailed) { v.syncFailed = true; console.debug("video not kept in time with the song:", e); } }
    };
    self.stopVideoBG = function () {
        try { if (self._videoTimer) clearTimeout(self._videoTimer); } catch (e) { console.debug("video timer not cleared:", e); }
        self._videoTimer = null;
        const v = self.bgVideo;
        if (!v || !v.el) return;
        try { v.el.pause(); } catch (e) { console.debug("video not paused:", e); }
    };
    self.destroyVideoBG = function () {
        self.stopVideoBG();
        const v = self.bgVideo;
        self.bgVideo = null;
        if (!v) return;
        try { if (v.url) URL.revokeObjectURL(v.url); } catch (e) { console.debug("video URL not revoked:", e); }
        try {
            if (v.el) {
                v.el.removeAttribute("src");
                if (v.el.parentNode) v.el.parentNode.removeChild(v.el);
            }
        } catch (e) { console.debug("video element not removed:", e); }
    };

    // dimmed while the play runs; fading in from full brightness during
    // the lead-in before the first object (time < -wait)
    self.updateBackground = function (time) {
        if (!self.background) return;
        let fade = self.game.backgroundDimRate;
        if (time < -self.wait)
            fade *= Math.max(0, 1 - (-self.wait - time) / self.backgroundFadeTime);
        self.background.tint = colorLerp(0xffffff, 0, fade);
    };
    // full brightness again (the results)
    self.undimBackground = function () {
        if (self.background) self.background.tint = 0xffffff;
    };
    // covers the window again after a resize
    self.fitBackground = function () {
        if (!self.background || !self.background.texture) return;
        self.background.x = window.innerWidth / 2;
        self.background.y = window.innerHeight / 2;
        self.background.scale.set(Math.max(window.innerWidth / self.background.texture.width, window.innerHeight / self.background.texture.height));
    };
    // the video starts with the song, after the lead-in (ms of song time);
    // the per-frame sync corrects drift
    self.startVideoAfter = function (leadin) {
        try { if (self._videoTimer) clearTimeout(self._videoTimer); } catch (e) { console.debug("video timer not cleared:", e); }
        if (self.bgVideo || self.game.backgroundVideo) {
            self._videoTimer = setTimeout(function () { self.syncVideoBG(true); },
                Math.max(0, leadin / self.playbackRate));
        }
    };
    self.destroyBackground = function () {
        try {
            if (self.background) self.background.destroy();
        } catch (e) { console.debug("background not destroyed (it may never have loaded):", e); }
        try {
            if (self.backgroundRT) self.backgroundRT.destroy(true);
        } catch (e) { console.debug("background render texture not destroyed:", e); }
        self.backgroundRT = null;
        self.freeOwnBackground();
        self.destroyVideoBG();
    };
}
